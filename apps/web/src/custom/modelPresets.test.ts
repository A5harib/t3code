import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { describe, expect, it } from "vite-plus/test";

import type { ProviderInstanceEntry } from "~/providerInstances";

import {
  collectEligibleModels,
  doesSelectionMatchPreset,
  matchModelPresetHotkey,
  nextFavoriteModel,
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

  describe("nextFavoriteModel", () => {
    const options = new Map(
      entries.map((entry) => [
        entry.instanceId,
        entry.models.map(({ slug, name }) => ({ slug, name, isCustom: false })),
      ]),
    );
    const favorite = (provider: string, model: string) => ({
      provider: provider as ProviderInstanceId,
      model,
    });
    const next = (
      favorites: ReadonlyArray<ReturnType<typeof favorite>>,
      current: readonly [string, string],
      getModelDisabledReason?: (instanceId: ProviderInstanceId, model: string) => string | null,
    ) =>
      nextFavoriteModel({
        favorites,
        providerInstanceEntries: entries,
        modelOptionsByInstance: options,
        selection: { instanceId: current[0] as ProviderInstanceId, model: current[1] },
        getModelDisabledReason,
      });
    const starred = [
      favorite("opencode", "opencode/nemotron-3.5-lightning-free"),
      favorite("claudeAgent", "claude-opus-5-6"),
      favorite("claudeAgent_claudia", "claude-opus-5-6"),
      favorite("antigravity", "gemini-helium"),
      favorite("antigravity", "removed-model"),
    ];

    it("goes round every usable favorite in picker order, whatever the provider", () => {
      const seen: string[] = [];
      let current: readonly [string, string] = ["antigravity", "gemini-helium"];
      for (let i = 0; i < 3; i += 1) {
        const picked = next(starred, current)!;
        current = [picked.instanceId, picked.model];
        seen.push(picked.model);
      }
      expect(seen).toEqual([
        "claude-opus-5-6",
        "opencode/nemotron-3.5-lightning-free",
        "gemini-helium",
      ]);
    });

    it("starts at the first favorite when the current model is not one", () => {
      expect(next(starred, ["claudeAgent", "claude-haiku-5-5"])?.model).toBe("gemini-helium");
    });

    it("skips a favorite this thread can't use", () => {
      const picked = next(starred, ["antigravity", "gemini-helium"], (instanceId) =>
        instanceId === "claudeAgent" ? "Locked" : null,
      );
      expect(picked?.instanceId).toBe("opencode");
    });

    it("does nothing without another favorite", () => {
      expect(next([], ["antigravity", "gemini-helium"])).toBeNull();
      expect(
        next([favorite("antigravity", "gemini-helium")], ["antigravity", "gemini-helium"]),
      ).toBeNull();
    });
  });

  it("matches Alt+M for favorites and leaves Ctrl+Shift+M to the model picker", () => {
    const key = { shiftKey: false, ctrlKey: false, metaKey: false, code: "KeyM", key: "m" };
    expect(matchModelPresetHotkey({ ...key, altKey: true })).toBe("cycle-favorites");
    expect(
      matchModelPresetHotkey({ ...key, altKey: false, ctrlKey: true, shiftKey: true }),
    ).toBeNull();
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
