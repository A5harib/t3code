/* oxlint-disable t3code/no-untranslated-copy -- personal custom UI layer */
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { FlameIcon, RotateCcwIcon, ShieldCheckIcon, ZapIcon } from "lucide-react";
import { use, useEffect, useState } from "react";

import { useComposerDraftStore, type ComposerThreadTarget } from "~/composerDraftStore";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import type { ChatComposerProps } from "~/components/chat/ChatComposer";
import { useApplyThreadModelPick } from "~/components/chat/useApplyThreadModelPick";
import { Button } from "~/components/ui/button";
import { Popover, PopoverPopup } from "~/components/ui/popover";
import { useEnvironmentModelPreferences } from "~/hooks/useSettings";
import { useStableCallback } from "~/hooks/useStableCallback";
import { isHTMLElementOfAnyWindow, useOwnerWindow } from "~/lib/ownerWindow";
import { isInSideChatPane } from "~/lib/sideChatPane";
import { cn } from "~/lib/utils";
import type { AppModelOption } from "~/modelSelection";
import type { ProviderInstanceEntry } from "~/providerInstances";

import { Tip } from "./icons";
import {
  collectEligibleModels,
  doesSelectionMatchPreset,
  getSelectedReasoningValue,
  matchModelPresetHotkey,
  mergeReasoningOption,
  nextFavoriteModel,
  resolveModelPreset,
  updateModelPresetSlot,
  useModelPresetsPreferences,
  type EligibleModelCandidate,
  type ModelPresetSlot,
  type ResolvedModelPreset,
} from "./modelPresets";

export interface QuickModelPresetsProps {
  readonly environmentId: EnvironmentId;
  readonly routeKind: "server" | "draft";
  readonly routeThreadRef: ComposerThreadTarget;
  readonly draftId?: ChatComposerProps["draftId"];
  readonly selectedModelSelection: ModelSelection;
  readonly providerInstanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  readonly onProviderModelSelect: (
    instanceId: ProviderInstanceId,
    model: string,
    options?: { focusComposer?: boolean },
  ) => void;
  readonly getModelDisabledReason?: (
    instanceId: ProviderInstanceId,
    model: string,
  ) => string | null;
  readonly disabled?: boolean | undefined;
  readonly compact?: boolean | undefined;
}

function formatPresetSummary(preset: ResolvedModelPreset | null): string {
  if (!preset) return "Unavailable";
  const effort = preset.optionLabel ? ` · ${preset.optionLabel}` : "";
  return `${preset.candidate.shortName}${effort}`;
}

function isEditableNonComposerTarget(target: EventTarget | null): boolean {
  if (!isHTMLElementOfAnyWindow(target)) return false;
  if (target.tagName === "SELECT") return true;
  if (target.closest("[data-shortcut-recorder='true']")) return true;
  return false;
}

function PresetSlotEditor({
  slot,
  title,
  shortcutLabel,
  preset,
  candidates,
  currentSelection,
  onApplyPreset,
}: {
  readonly slot: ModelPresetSlot;
  readonly title: string;
  readonly shortcutLabel: string;
  readonly preset: ResolvedModelPreset | null;
  readonly candidates: ReadonlyArray<EligibleModelCandidate>;
  readonly currentSelection: ModelSelection;
  readonly onApplyPreset: (next: ResolvedModelPreset) => void;
}) {
  const isAuto = preset?.mode !== "pinned";
  const activeCandidate = preset?.candidate ?? candidates[0] ?? null;
  const selectedKey = activeCandidate
    ? `${activeCandidate.instanceId}::${activeCandidate.slug}`
    : "";

  const currentCandidate =
    candidates.find(
      (candidate) =>
        candidate.instanceId === currentSelection.instanceId &&
        candidate.slug === currentSelection.model,
    ) ?? null;

  const handleModelChange = (value: string) => {
    const [instanceId, slug] = value.split("::");
    const picked = candidates.find(
      (candidate) => candidate.instanceId === instanceId && candidate.slug === slug,
    );
    if (!picked) return;
    const defaultChoice =
      picked.reasoning?.choices.find(
        (choice) => choice.id.toLowerCase() === (slot === "fast" ? "low" : "high"),
      ) ?? picked.reasoning?.choices[0];
    const nextConfig = {
      mode: "pinned" as const,
      instanceId: picked.instanceId,
      model: picked.slug,
      ...(picked.reasoning && defaultChoice
        ? { optionId: picked.reasoning.optionId, optionValue: defaultChoice.id }
        : {}),
    };
    updateModelPresetSlot(slot, nextConfig);
    const resolved = resolveModelPreset(slot, nextConfig, candidates);
    if (resolved) onApplyPreset(resolved);
  };

  const handleEffortChange = (optionValue: string) => {
    if (!activeCandidate?.reasoning) return;
    const nextConfig = {
      mode: "pinned" as const,
      instanceId: activeCandidate.instanceId,
      model: activeCandidate.slug,
      optionId: activeCandidate.reasoning.optionId,
      optionValue,
    };
    updateModelPresetSlot(slot, nextConfig);
    const resolved = resolveModelPreset(slot, nextConfig, candidates);
    if (resolved) onApplyPreset(resolved);
  };

  const handlePinCurrent = () => {
    if (!currentCandidate) return;
    const currentEffort = getSelectedReasoningValue(currentSelection, currentCandidate.reasoning);
    const nextConfig = {
      mode: "pinned" as const,
      instanceId: currentCandidate.instanceId,
      model: currentCandidate.slug,
      ...(currentCandidate.reasoning && currentEffort
        ? { optionId: currentCandidate.reasoning.optionId, optionValue: currentEffort }
        : {}),
    };
    updateModelPresetSlot(slot, nextConfig);
  };

  const handleResetAuto = () => {
    updateModelPresetSlot(slot, { mode: "auto" });
  };

  const geminiCandidates = candidates.filter((candidate) => candidate.family === "gemini");
  const claudeCandidates = candidates.filter((candidate) => candidate.family === "claude");

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          {slot === "fast" ? (
            <ZapIcon className="size-3.5 text-muted-foreground" />
          ) : (
            <FlameIcon className="size-3.5 text-muted-foreground" />
          )}
          <span>{title}</span>
          <kbd className="rounded border border-border/80 bg-background px-1 py-0.5 font-mono text-3xs text-muted-foreground">
            {shortcutLabel}
          </kbd>
        </div>
        <div className="flex items-center gap-1">
          {currentCandidate ? (
            <Button type="button" variant="ghost-muted" size="micro" onClick={handlePinCurrent}>
              Use current
            </Button>
          ) : null}
          {!isAuto ? (
            <Button type="button" variant="ghost-muted" size="micro" onClick={handleResetAuto}>
              <RotateCcwIcon className="size-2.5" />
              Auto
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-accent/70 px-1.5 py-0.5 text-3xs text-muted-foreground">
              <ShieldCheckIcon className="size-2.5" />
              Auto
            </span>
          )}
        </div>
      </div>

      <select
        aria-label={`${title} model`}
        value={selectedKey}
        onChange={(event) => handleModelChange(event.target.value)}
        className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {geminiCandidates.length > 0 ? (
          <optgroup label="Gemini">
            {geminiCandidates.map((candidate) => (
              <option
                key={`${candidate.instanceId}::${candidate.slug}`}
                value={`${candidate.instanceId}::${candidate.slug}`}
              >
                {candidate.name} ({candidate.instanceName})
              </option>
            ))}
          </optgroup>
        ) : null}
        {claudeCandidates.length > 0 ? (
          <optgroup label="Claude">
            {claudeCandidates.map((candidate) => (
              <option
                key={`${candidate.instanceId}::${candidate.slug}`}
                value={`${candidate.instanceId}::${candidate.slug}`}
              >
                {candidate.name} ({candidate.instanceName})
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>

      {activeCandidate?.reasoning && activeCandidate.reasoning.choices.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          {activeCandidate.reasoning.choices.map((choice) => {
            const active = preset?.optionValue?.toLowerCase() === choice.id.toLowerCase();
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => handleEffortChange(choice.id)}
                className={cn(
                  "rounded-md border px-2 py-0.5 text-2xs transition-colors",
                  active
                    ? "border-foreground/30 bg-accent font-medium text-foreground"
                    : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                )}
              >
                {choice.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function QuickModelPresets(props: QuickModelPresetsProps) {
  const {
    environmentId,
    routeKind,
    routeThreadRef,
    draftId,
    selectedModelSelection,
    providerInstanceEntries,
    modelOptionsByInstance,
    onProviderModelSelect,
    getModelDisabledReason,
    disabled,
    compact,
  } = props;

  const [open, setOpen] = useState(false);
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null);
  const preferences = useModelPresetsPreferences();
  const applyThreadModelPick = useApplyThreadModelPick();
  const { favorites } = useEnvironmentModelPreferences(environmentId);
  const backgroundThread = use(BackgroundThreadContext);
  const view = useOwnerWindow();

  const candidates = collectEligibleModels(
    providerInstanceEntries,
    modelOptionsByInstance,
    getModelDisabledReason,
  );

  const fastPreset = resolveModelPreset("fast", preferences.fast, candidates);
  const heavyPreset = resolveModelPreset("heavy", preferences.heavy, candidates);

  const isFastActive = doesSelectionMatchPreset(selectedModelSelection, fastPreset);
  const isHeavyActive = doesSelectionMatchPreset(selectedModelSelection, heavyPreset);

  const applyPreset = useStableCallback((preset: ResolvedModelPreset | null) => {
    if (!preset || disabled) return;
    const { candidate, optionId, optionValue } = preset;

    // 1. Select the provider instance + model through T3 Code's own handler.
    onProviderModelSelect(candidate.instanceId, candidate.slug, { focusComposer: true });

    // 2. Apply the reasoning / effort level on the draft or thread.
    if (optionId && optionValue) {
      const target: ComposerThreadTarget =
        routeKind === "draft" && draftId ? draftId : routeThreadRef;
      const store = useComposerDraftStore.getState();
      const existingOptions =
        selectedModelSelection.instanceId === candidate.instanceId &&
        selectedModelSelection.model === candidate.slug
          ? selectedModelSelection.options
          : undefined;
      store.setProviderModelOptions(
        target,
        candidate.driverKind,
        mergeReasoningOption(existingOptions, optionId, optionValue),
        {
          instanceId: candidate.instanceId,
          model: candidate.slug,
          persistSticky: true,
        },
      );
      if (routeKind === "server") {
        void applyThreadModelPick(routeThreadRef);
      }
    }
  });

  const handleHotkey = useStableCallback((event: KeyboardEvent) => {
    if (disabled) return;
    // A side chat answers only while it has focus, and a thread hidden under Settings never does.
    if (backgroundThread !== isInSideChatPane(event.target)) return;
    if (isEditableNonComposerTarget(event.target)) return;
    const action = matchModelPresetHotkey(event);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (action === "cycle-favorites") {
      const next = nextFavoriteModel({
        favorites,
        providerInstanceEntries,
        modelOptionsByInstance,
        selection: selectedModelSelection,
        getModelDisabledReason,
      });
      // The picker's own handler, so each model comes back with the thinking level it last had.
      if (next) onProviderModelSelect(next.instanceId, next.model, { focusComposer: true });
      return;
    }
    if (action === "fast") {
      applyPreset(fastPreset);
    } else if (action === "heavy") {
      applyPreset(heavyPreset);
    } else {
      applyPreset(isFastActive ? heavyPreset : fastPreset);
    }
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds the window keydown listener for the Alt+1, Alt+2, Alt+Q and Alt+M model shortcuts
  useEffect(() => {
    view.addEventListener("keydown", handleHotkey, true);
    return () => {
      view.removeEventListener("keydown", handleHotkey, true);
    };
  }, [handleHotkey, view]);

  if (candidates.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        ref={setPanelEl}
        data-custom-ui="quick-model-presets"
        onContextMenu={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
        className="inline-flex shrink-0 items-center rounded-md border border-border/60 bg-background/40 p-0.5"
      >
        <Tip
          label={`Fast: ${formatPresetSummary(fastPreset)} (Alt+1, Alt+Q to toggle, right-click to configure)`}
        >
          <button
            type="button"
            aria-label={`Fast model: ${formatPresetSummary(fastPreset)}`}
            disabled={disabled || !fastPreset}
            onClick={() => applyPreset(fastPreset)}
            className={cn(
              "inline-flex items-center justify-center rounded px-1.5 transition-colors disabled:opacity-50",
              compact ? "h-5" : "h-6",
              isFastActive
                ? "bg-accent font-medium text-foreground"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
            )}
          >
            <ZapIcon className="size-3.5 shrink-0" />
          </button>
        </Tip>

        <Tip
          label={`Heavy: ${formatPresetSummary(heavyPreset)} (Alt+2, Alt+Q to toggle, right-click to configure)`}
        >
          <button
            type="button"
            aria-label={`Heavy model: ${formatPresetSummary(heavyPreset)}`}
            disabled={disabled || !heavyPreset}
            onClick={() => applyPreset(heavyPreset)}
            className={cn(
              "inline-flex items-center justify-center rounded px-1.5 transition-colors disabled:opacity-50",
              compact ? "h-5" : "h-6",
              isHeavyActive
                ? "bg-accent font-medium text-foreground"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
            )}
          >
            <FlameIcon className="size-3.5 shrink-0" />
          </button>
        </Tip>
      </div>

      <PopoverPopup anchor={panelEl} side="top" align="end" className="w-80">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-foreground">Quick model presets</div>
              <div className="text-2xs text-muted-foreground">
                Gemini and Claude models, updated live from your catalog.
              </div>
            </div>
            <kbd className="shrink-0 rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 font-mono text-3xs text-muted-foreground">
              Alt+Q
            </kbd>
          </div>

          <PresetSlotEditor
            slot="fast"
            title="Fast"
            shortcutLabel="Alt+1"
            preset={fastPreset}
            candidates={candidates}
            currentSelection={selectedModelSelection}
            onApplyPreset={applyPreset}
          />

          <PresetSlotEditor
            slot="heavy"
            title="Heavy"
            shortcutLabel="Alt+2"
            preset={heavyPreset}
            candidates={candidates}
            currentSelection={selectedModelSelection}
            onApplyPreset={applyPreset}
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
}
