import { providerModelKey } from "@t3tools/client-runtime/model-ordering";
import { isReasoningControl } from "@t3tools/client-runtime/model-traits";
import type {
  ProviderOptionDescriptor,
  ProviderOptionSelection,
  SelectProviderOptionDescriptor,
} from "@t3tools/contracts/model";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { useSyncExternalStore } from "react";

import type { AppModelOption } from "~/modelSelection";
import { isProviderInstancePickerReady, type ProviderInstanceEntry } from "~/providerInstances";

export type ModelPresetSlot = "fast" | "heavy";

export interface PinnedModelPreset {
  readonly mode: "pinned";
  readonly instanceId: ProviderInstanceId;
  readonly model: string;
  readonly optionId?: string | undefined;
  readonly optionValue?: string | undefined;
}

export interface AutoModelPreset {
  readonly mode: "auto";
}

export type ModelPresetConfig = AutoModelPreset | PinnedModelPreset;

export interface ModelPresetsPreferences {
  readonly fast: ModelPresetConfig;
  readonly heavy: ModelPresetConfig;
}

export interface CandidateReasoningOption {
  readonly optionId: string;
  readonly label: string;
  readonly choices: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly isDefault?: boolean | undefined;
  }>;
}

export interface EligibleModelCandidate {
  readonly instanceId: ProviderInstanceId;
  readonly driverKind: ProviderDriverKind;
  readonly instanceName: string;
  readonly family: "gemini" | "claude";
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
  readonly isLegacy: boolean;
  readonly reasoning: CandidateReasoningOption | null;
}

export interface ResolvedModelPreset {
  readonly slot: ModelPresetSlot;
  readonly mode: "auto" | "pinned";
  readonly candidate: EligibleModelCandidate;
  readonly optionId: string | null;
  readonly optionValue: string | null;
  readonly optionLabel: string | null;
}

export const MODEL_PRESETS_STORAGE_KEY = "t3-custom-model-presets-v1";

const DEFAULT_PREFERENCES: ModelPresetsPreferences = {
  fast: { mode: "auto" },
  heavy: { mode: "auto" },
};

let currentPreferences: ModelPresetsPreferences = readStoredPreferences();
const listeners = new Set<() => void>();

function normalizeSlotConfig(raw: unknown): ModelPresetConfig {
  if (!raw || typeof raw !== "object") return { mode: "auto" };
  const record = raw as Record<string, unknown>;
  if (
    record.mode === "pinned" &&
    typeof record.instanceId === "string" &&
    record.instanceId.trim().length > 0 &&
    typeof record.model === "string" &&
    record.model.trim().length > 0
  ) {
    const optionId =
      typeof record.optionId === "string" && record.optionId.trim().length > 0
        ? record.optionId.trim()
        : undefined;
    const optionValue =
      typeof record.optionValue === "string" && record.optionValue.trim().length > 0
        ? record.optionValue.trim()
        : undefined;
    return {
      mode: "pinned",
      instanceId: record.instanceId.trim() as ProviderInstanceId,
      model: record.model.trim(),
      ...(optionId ? { optionId } : {}),
      ...(optionValue ? { optionValue } : {}),
    };
  }
  return { mode: "auto" };
}

function readStoredPreferences(): ModelPresetsPreferences {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return DEFAULT_PREFERENCES;
    }
    const raw = window.localStorage.getItem(MODEL_PRESETS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      fast: normalizeSlotConfig(parsed?.fast),
      heavy: normalizeSlotConfig(parsed?.heavy),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function getModelPresetsPreferences(): ModelPresetsPreferences {
  return currentPreferences;
}

export function setModelPresetsPreferences(next: ModelPresetsPreferences): void {
  currentPreferences = next;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(MODEL_PRESETS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
  for (const listener of listeners) {
    listener();
  }
}

export function updateModelPresetSlot(slot: ModelPresetSlot, config: ModelPresetConfig): void {
  setModelPresetsPreferences({
    ...currentPreferences,
    [slot]: config,
  });
}

export function subscribeModelPresets(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useModelPresetsPreferences(): ModelPresetsPreferences {
  return useSyncExternalStore(
    subscribeModelPresets,
    getModelPresetsPreferences,
    () => DEFAULT_PREFERENCES,
  );
}

/** Classifies a model into Gemini or Claude dynamically from its slug, name, or provider. */
export function detectModelFamily(
  slug: string,
  name: string,
  driverKind: ProviderDriverKind,
): "gemini" | "claude" | null {
  const text = `${slug} ${name}`.toLowerCase();
  if (/\b(claude|opus|sonnet|haiku|fable)\b/.test(text)) {
    return "claude";
  }
  if (/\b(gemini|helium|neon|carbon|hydrogen|argon|flash)\b/.test(text)) {
    return "gemini";
  }
  if (driverKind === "claudeAgent") return "claude";
  if (driverKind === "antigravity") return "gemini";
  return null;
}

function findReasoningDescriptor(
  descriptors: ReadonlyArray<ProviderOptionDescriptor> | undefined,
): SelectProviderOptionDescriptor | null {
  if (!descriptors) return null;
  for (const descriptor of descriptors) {
    if (descriptor.type === "select" && isReasoningControl(descriptor)) {
      return descriptor;
    }
  }
  for (const descriptor of descriptors) {
    if (
      descriptor.type === "select" &&
      /^(effort|thought_level|reasoning_effort|reasoning)$/i.test(descriptor.id)
    ) {
      return descriptor;
    }
  }
  return null;
}

function extractReasoningOption(
  model: ServerProviderModel | undefined,
): CandidateReasoningOption | null {
  const descriptor = findReasoningDescriptor(model?.capabilities?.optionDescriptors);
  if (!descriptor || descriptor.options.length === 0) return null;
  return {
    optionId: descriptor.id,
    label: descriptor.label,
    choices: descriptor.options.map((choice) => ({
      id: choice.id,
      label: choice.label,
      ...(choice.isDefault ? { isDefault: true } : {}),
    })),
  };
}

/** True when a provider instance is enabled, installed, and ready to run models. */
function isEntryUsable(entry: ProviderInstanceEntry): boolean {
  if (!entry.enabled || !entry.installed || !entry.isAvailable) return false;
  if (entry.status === "error" || entry.status === "disabled") return false;
  return true;
}

/**
 * Collects all currently available Gemini and Claude models from live provider entries.
 * Never hardcodes model slugs: new models appear automatically when providers report them.
 */
export function collectEligibleModels(
  providerInstanceEntries: ReadonlyArray<ProviderInstanceEntry>,
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>,
  getModelDisabledReason?: (instanceId: ProviderInstanceId, model: string) => string | null,
): ReadonlyArray<EligibleModelCandidate> {
  const candidates: EligibleModelCandidate[] = [];

  for (const entry of providerInstanceEntries) {
    if (!isEntryUsable(entry)) continue;
    const rawBySlug = new Map(entry.models.map((model) => [model.slug, model]));
    const visibleOptions = modelOptionsByInstance.get(entry.instanceId);
    const sourceModels: ReadonlyArray<{
      readonly slug: string;
      readonly name: string;
      readonly shortName?: string | undefined;
      readonly isLegacy?: boolean | undefined;
      readonly isUnavailable?: boolean | undefined;
    }> = visibleOptions && visibleOptions.length > 0 ? visibleOptions : entry.models;

    for (const option of sourceModels) {
      if (option.isUnavailable) continue;
      if (getModelDisabledReason?.(entry.instanceId, option.slug)) continue;
      const family = detectModelFamily(option.slug, option.name, entry.driverKind);
      if (!family) continue;
      const raw = rawBySlug.get(option.slug);
      candidates.push({
        instanceId: entry.instanceId,
        driverKind: entry.driverKind,
        instanceName: entry.displayName,
        family,
        slug: option.slug,
        name: option.name,
        shortName: option.shortName ?? option.name,
        isLegacy: Boolean(option.isLegacy),
        reasoning: extractReasoningOption(raw),
      });
    }
  }

  return candidates;
}

/** Parses major.minor version numbers dynamically from a model slug or display name. */
export function parseModelVersionScore(slug: string, name: string): number {
  const text = `${slug} ${name}`.toLowerCase();
  const match = text.match(/\b(\d+)[.-](\d+)\b/);
  if (match) {
    return Number(match[1]) * 100 + Number(match[2]);
  }
  const single = text.match(/(?:gemini|claude|opus|sonnet|haiku|v)[-\s]?(\d+)\b/);
  if (single) {
    return Number(single[1]) * 100;
  }
  return 0;
}

/** Higher score = faster / lighter model tier among Gemini & Claude models. */
export function scoreFastCandidate(candidate: EligibleModelCandidate): number {
  const text = `${candidate.slug} ${candidate.name}`.toLowerCase();
  let score = 0;

  // Exclude orchestrator / multi-agent meta wrappers from fast single-turn defaults.
  if (/\borchestrator\b/.test(text)) score -= 500;
  if (candidate.isLegacy) score -= 200;

  // Lightweight / fast tiers across Gemini and Claude families.
  if (/\bhelium\b/.test(text)) score += 420;
  else if (/\bflash[- ]?lite\b/.test(text)) score += 410;
  else if (/\bhaiku\b/.test(text)) score += 390;
  else if (/\bflash\b|\blite\b|\bmini\b|\bfast\b|\blightning\b/.test(text)) score += 380;
  else if (/\bcarbon\b/.test(text)) score += 260;
  else if (/\bsonnet\b/.test(text)) score += 240;
  else if (/\bneon\b/.test(text)) score += 180;
  else if (/\bhydrogen\b|\bpro\b/.test(text)) score += 120;
  else if (/\bopus\b|\bfable\b/.test(text)) score += 60;
  else score += 150;

  // Prefer native provider for each family over proxied copies.
  if (candidate.family === "gemini" && candidate.driverKind === "antigravity") score += 25;
  if (candidate.family === "claude" && candidate.driverKind === "claudeAgent") score += 25;

  // Prefer newer generation within the same speed tier.
  score += Math.min(parseModelVersionScore(candidate.slug, candidate.name) / 20, 40);
  return score;
}

/** Higher score = stronger / heavier reasoning model tier among Gemini & Claude models. */
export function scoreHeavyCandidate(candidate: EligibleModelCandidate): number {
  const text = `${candidate.slug} ${candidate.name}`.toLowerCase();
  let score = 0;

  if (/\borchestrator\b/.test(text)) score -= 500;
  if (candidate.isLegacy) score -= 200;

  if (/\bopus\b/.test(text)) score += 450;
  else if (/\bhydrogen\b/.test(text)) score += 380;
  else if (/\bneon\b|\bpro\b/.test(text)) score += 350;
  else if (/\bsonnet\b/.test(text)) score += 300;
  else if (/\bcarbon\b/.test(text)) score += 260;
  else if (/\bfable\b/.test(text)) score += 240;
  else if (/\bhelium\b|\bflash\b|\bhaiku\b/.test(text)) score += 140;
  else score += 180;

  // Prefer native provider for each family.
  if (candidate.family === "claude" && candidate.driverKind === "claudeAgent") score += 40;
  if (candidate.family === "gemini" && candidate.driverKind === "antigravity") score += 30;

  // Strongly favor the latest version within the heavy tier (e.g. Opus 5.6 > Opus 5.5).
  score += parseModelVersionScore(candidate.slug, candidate.name) / 5;
  return score;
}

const FAST_EFFORT_ORDER = ["low", "minimal", "none", "medium", "high", "xhigh", "max"];
const HEAVY_EFFORT_ORDER = ["high", "xhigh", "max", "medium", "low"];

export function pickAutoReasoningValue(
  reasoning: CandidateReasoningOption | null,
  slot: ModelPresetSlot,
): {
  readonly optionId: string;
  readonly optionValue: string;
  readonly optionLabel: string;
} | null {
  if (!reasoning || reasoning.choices.length === 0) return null;
  const order = slot === "fast" ? FAST_EFFORT_ORDER : HEAVY_EFFORT_ORDER;
  for (const preferred of order) {
    const found = reasoning.choices.find((choice) => choice.id.toLowerCase() === preferred);
    if (found) {
      return {
        optionId: reasoning.optionId,
        optionValue: found.id,
        optionLabel: found.label,
      };
    }
  }
  const fallback =
    slot === "fast" ? reasoning.choices[0]! : reasoning.choices[reasoning.choices.length - 1]!;
  return {
    optionId: reasoning.optionId,
    optionValue: fallback.id,
    optionLabel: fallback.label,
  };
}

export function resolveModelPreset(
  slot: ModelPresetSlot,
  config: ModelPresetConfig,
  candidates: ReadonlyArray<EligibleModelCandidate>,
): ResolvedModelPreset | null {
  if (candidates.length === 0) return null;

  if (config.mode === "pinned") {
    const exact = candidates.find(
      (candidate) => candidate.instanceId === config.instanceId && candidate.slug === config.model,
    );
    if (exact) {
      const reasoning = exact.reasoning;
      if (reasoning && config.optionValue) {
        const matchedChoice = reasoning.choices.find(
          (choice) => choice.id.toLowerCase() === config.optionValue?.toLowerCase(),
        );
        if (matchedChoice) {
          return {
            slot,
            mode: "pinned",
            candidate: exact,
            optionId: config.optionId ?? reasoning.optionId,
            optionValue: matchedChoice.id,
            optionLabel: matchedChoice.label,
          };
        }
      }
      const autoEffort = pickAutoReasoningValue(reasoning, slot);
      return {
        slot,
        mode: "pinned",
        candidate: exact,
        optionId: autoEffort?.optionId ?? null,
        optionValue: autoEffort?.optionValue ?? null,
        optionLabel: autoEffort?.optionLabel ?? null,
      };
    }
  }

  const scorer = slot === "fast" ? scoreFastCandidate : scoreHeavyCandidate;
  let best = candidates[0]!;
  let bestScore = scorer(best);
  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i]!;
    const score = scorer(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  const effort = pickAutoReasoningValue(best.reasoning, slot);
  return {
    slot,
    mode: "auto",
    candidate: best,
    optionId: effort?.optionId ?? null,
    optionValue: effort?.optionValue ?? null,
    optionLabel: effort?.optionLabel ?? null,
  };
}

export function getSelectedReasoningValue(
  selection: ModelSelection | null | undefined,
  reasoning: CandidateReasoningOption | null,
): string | null {
  if (!reasoning) return null;
  const fromSelection = selection?.options?.find((opt) => opt.id === reasoning.optionId);
  if (fromSelection && typeof fromSelection.value === "string") {
    return fromSelection.value;
  }
  const defaultChoice = reasoning.choices.find((choice) => choice.isDefault);
  return defaultChoice?.id ?? null;
}

export function doesSelectionMatchPreset(
  selection: ModelSelection | null | undefined,
  preset: ResolvedModelPreset | null,
): boolean {
  if (!selection || !preset) return false;
  if (selection.instanceId !== preset.candidate.instanceId) return false;
  if (selection.model !== preset.candidate.slug) return false;
  if (!preset.optionId || !preset.optionValue) return true;
  const currentValue = getSelectedReasoningValue(selection, preset.candidate.reasoning);
  return currentValue?.toLowerCase() === preset.optionValue.toLowerCase();
}

export function mergeReasoningOption(
  existing: ReadonlyArray<ProviderOptionSelection> | undefined,
  optionId: string,
  optionValue: string,
): ReadonlyArray<ProviderOptionSelection> {
  const rest = (existing ?? []).filter((entry) => entry.id !== optionId);
  return [...rest, { id: optionId, value: optionValue }];
}

/**
 * The favorite after the selected model, in the order the picker's Favorites tab lists them.
 * Skips favorites that can't be picked now. Null when there is nothing else to switch to.
 */
export function nextFavoriteModel(input: {
  readonly favorites: ReadonlyArray<{
    readonly provider: ProviderInstanceId;
    readonly model: string;
  }>;
  readonly providerInstanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  readonly selection: Pick<ModelSelection, "instanceId" | "model">;
  readonly getModelDisabledReason?:
    | ((instanceId: ProviderInstanceId, model: string) => string | null)
    | undefined;
}): { readonly instanceId: ProviderInstanceId; readonly model: string } | null {
  const favoriteKeys = new Set(
    input.favorites.map((favorite) => providerModelKey(favorite.provider, favorite.model)),
  );
  const models = input.providerInstanceEntries
    .filter(isProviderInstancePickerReady)
    .flatMap(({ instanceId }) =>
      (input.modelOptionsByInstance.get(instanceId) ?? [])
        .filter(
          (option) =>
            favoriteKeys.has(providerModelKey(instanceId, option.slug)) &&
            !option.isUnavailable &&
            !input.getModelDisabledReason?.(instanceId, option.slug),
        )
        .map((option) => ({ instanceId, model: option.slug })),
    );
  const current = models.findIndex(
    (model) =>
      model.instanceId === input.selection.instanceId && model.model === input.selection.model,
  );
  if (models.length === 0 || (current === 0 && models.length === 1)) return null;
  return models[(current + 1) % models.length]!;
}

export type PresetHotkeyAction = "fast" | "heavy" | "toggle" | "cycle-favorites";

/** Alt+1 Fast, Alt+2 Heavy, Alt+Q toggles the two, Alt+M cycles the models starred in the picker. */
export function matchModelPresetHotkey(event: {
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly code: string;
  readonly key: string;
}): PresetHotkeyAction | null {
  if (!event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) {
    return null;
  }
  if (event.code === "Digit1" || event.key === "1") return "fast";
  if (event.code === "Digit2" || event.key === "2") return "heavy";
  if (event.code === "KeyQ" || event.key.toLowerCase() === "q") return "toggle";
  if (event.code === "KeyM" || event.key.toLowerCase() === "m") return "cycle-favorites";
  return null;
}
