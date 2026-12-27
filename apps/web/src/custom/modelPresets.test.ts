import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import type { ProviderInstanceEntry } from "~/providerInstances";

import {
  collectEligibleModels,
  doesSelectionMatchPreset,
  matchModelPresetHotkey,
  resolveModelPreset,
} from "./modelPresets";

function makeModel(
  slug: string,
  name: string,
  effortId: string,
  efforts: ReadonlyArray<string>,
  defaultEffort?: string,
): ServerProviderModel {
  return {
    slug,
    name,
    isCustom: false,
    capabilities: {
      optionDescriptors: [
        {
          id: effortId,
          label: "Effort",
          type: "select",
          role: "reasoning",
          options: efforts.map((id) => ({
            id,
            label: id[0]!.toUpperCase() + id.slice(1),
            ...(id === defaultEffort ? { isDefault: true } : {}),
          })),
        },
      ],
    },
  };
}

function makeEntry(
  instanceId: string,
  driverKind: string,
  displayName: string,
  models: ReadonlyArray<ServerProviderModel>,
  overrides: Partial<ProviderInstanceEntry> = {},
): ProviderInstanceEntry {
  return {
    instanceId: instanceId as ProviderInstanceId,
    driverKind: driverKind as ProviderInstanceEntry["driverKind"],
    displayName,
    enabled: true,
    installed: true,
    status: "ready",
    isDefault: true,
    isAvailable: true,
    snapshot: {} as ProviderInstanceEntry["snapshot"],
    models,
    ...overrides,
  };
}

describe("modelPresets", () => {
  const entries: ReadonlyArray<ProviderInstanceEntry> = [
    makeEntry("antigravity", "antigravity", "Antigravity", [
      makeModel(
        "gemini-4-neon",
        "Gemini Neon",
        "thought_level",
        ["low", "medium", "high", "xhigh"],
        "high",
      ),
      makeModel(
        "gemini-helium",
        "Gemini Helium",
        "thought_level",
        ["low", "medium", "high", "xhigh"],
        "high",
      ),
      makeModel(
        "gemini-4-carbon",
        "Gemini Carbon",
        "thought_level",
        ["low", "medium", "high"],
        "high",
      ),
      makeModel("gemini-pro-orchestrator-neon", "Orchestrator (Neon)", "thought_level", [
        "low",
        "medium",
        "high",
      ]),
    ]),
    makeEntry("claudeAgent", "claudeAgent", "Claude", [
      makeModel(
        "claude-opus-5-6",
        "Claude Opus 5.6",
        "effort",
        ["low", "medium", "high", "xhigh", "max"],
        "medium",
      ),
      makeModel(
        "claude-sonnet-5-6",
        "Claude Sonnet 5.6",
        "effort",
        ["low", "medium", "high"],
        "medium",
      ),
      makeModel(
        "claude-haiku-5-5",
        "Claude Haiku 5.5",
        "effort",
        ["low", "medium", "high"],
        "medium",
      ),
    ]),
    makeEntry(
      "claudeAgent_claudia",
      "claudeAgent",
      "Claudia",
      [
        makeModel(
          "claude-opus-5-6",
          "Claude Opus 5.6",
          "effort",
          ["low", "medium", "high"],
          "medium",
        ),
      ],
      { status: "error" },
    ),
    makeEntry("opencode", "opencode", "OpenCode", [
      makeModel("opencode/nemotron-3.5-lightning-free", "Nemotron Lightning", "variant", [
        "low",
        "high",
      ]),
    ]),
  ];

  it("collects only ready Gemini and Claude models", () => {
    const candidates = collectEligibleModels(entries, new Map());
    expect(candidates.every((c) => c.family === "gemini" || c.family === "claude")).toBe(true);
    expect(candidates.some((c) => c.instanceId === "opencode")).toBe(false);
    expect(candidates.some((c) => c.instanceId === "claudeAgent_claudia")).toBe(false);
  });

  it("dynamically picks Helium on low for Fast and Opus 5.6 on high for Heavy", () => {
    const candidates = collectEligibleModels(entries, new Map());
    const fast = resolveModelPreset("fast", { mode: "auto" }, candidates);
    const heavy = resolveModelPreset("heavy", { mode: "auto" }, candidates);

    expect(fast?.candidate.slug).toBe("gemini-helium");
    expect(fast?.optionId).toBe("thought_level");
    expect(fast?.optionValue).toBe("low");

    expect(heavy?.candidate.slug).toBe("claude-opus-5-6");
    expect(heavy?.optionId).toBe("effort");
    expect(heavy?.optionValue).toBe("high");
  });

  it("automatically adapts when a newer heavy model arrives without hardcoding", () => {
    const updated = [
      ...entries,
      makeEntry("claudeAgent", "claudeAgent", "Claude", [
        makeModel(
          "claude-opus-6-0",
          "Claude Opus 6.0",
          "effort",
          ["low", "medium", "high", "max"],
          "medium",
        ),
      ]),
    ];
    const candidates = collectEligibleModels(updated, new Map());
    const heavy = resolveModelPreset("heavy", { mode: "auto" }, candidates);
    expect(heavy?.candidate.slug).toBe("claude-opus-6-0");
    expect(heavy?.optionValue).toBe("high");
  });

  it("respects manual pinned preferences and matches current selection", () => {
    const candidates = collectEligibleModels(entries, new Map());
    const pinned = resolveModelPreset(
      "fast",
      {
        mode: "pinned",
        instanceId: "claudeAgent" as ProviderInstanceId,
        model: "claude-haiku-5-5",
        optionId: "effort",
        optionValue: "low",
      },
      candidates,
    );
    expect(pinned?.mode).toBe("pinned");
    expect(pinned?.candidate.slug).toBe("claude-haiku-5-5");
    expect(pinned?.optionValue).toBe("low");

    expect(
      doesSelectionMatchPreset(
        {
          instanceId: "claudeAgent" as ProviderInstanceId,
          model: "claude-haiku-5-5",
          options: [{ id: "effort", value: "low" }],
        },
        pinned,
      ),
    ).toBe(true);
  });

  it("matches Alt+1, Alt+2, and Alt+Q without overlapping other modifiers", () => {
    expect(
      matchModelPresetHotkey({
        altKey: true,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        code: "Digit1",
        key: "1",
      }),
    ).toBe("fast");
    expect(
      matchModelPresetHotkey({
        altKey: true,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        code: "Digit2",
        key: "2",
      }),
    ).toBe("heavy");
    expect(
      matchModelPresetHotkey({
        altKey: true,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        code: "KeyQ",
        key: "q",
      }),
    ).toBe("toggle");
    expect(
      matchModelPresetHotkey({
        altKey: true,
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
        code: "Digit1",
        key: "1",
      }),
    ).toBeNull();
  });
});
