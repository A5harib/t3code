import { EyeIcon, EyeOffIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { runSurfAction, useSurfState, type SurfStateResponse } from "./bridgeClient";
import { togglePrivacyMode, usePrivacyMode } from "./privacyMode";

function formatCooldownMins(remainingMs: number): string {
  const mins = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `${mins}m`;
}

export function SurfFooterPill({
  previewState,
  initialOpen = false,
}: {
  readonly previewState?: SurfStateResponse;
  readonly initialOpen?: boolean;
}) {
  const polled = useSurfState(previewState === undefined);
  const privacyMode = usePrivacyMode();
  const [open, setOpen] = useState(initialOpen);
  const [selectedProfile, setSelectedProfile] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const state = previewState ?? polled.data;
  const activeProfile = selectedProfile ?? state?.currentProfile ?? "default";
  const profiles = state?.profiles?.length ? state.profiles : [activeProfile];
  const soonestCooldown = state?.cooldowns?.[0] ?? null;

  const triggerSurfAction = async (label: string, payload: Parameters<typeof runSurfAction>[0]) => {
    if (previewState) return;
    setBusyAction(label);
    setFeedback(null);
    try {
      const res = await runSurfAction(payload);
      setFeedback(res.ok ? res.output || `${label} ok` : res.error || `${label} failed`);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="relative flex w-full items-center gap-1.5" data-custom-surf-footer="true">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-custom-surf-pill="true"
        className="t3c-sidebar-card flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[11px] text-neutral-200 transition-colors hover:border-white/16"
        title="Surf browser status & controls"
      >
        <span
          className={
            state?.daemonRunning
              ? "size-[5px] shrink-0 rounded-full bg-emerald-400"
              : "size-[5px] shrink-0 rounded-full bg-neutral-600"
          }
        />
        <span className="min-w-0 flex-1 truncate text-left font-medium text-neutral-200">
          surf <span className="font-normal text-neutral-400">/ {activeProfile}</span>
        </span>
        <span className="shrink-0 font-mono text-[10px] text-neutral-400 tabular-nums">
          {state?.daemonRunning ? `${state.totalTabs}t` : polled.offline ? "off" : "idle"}
        </span>
        {soonestCooldown ? (
          <span
            title={`Cooldown on ${soonestCooldown.domain}: ${soonestCooldown.reason || "rate limit"}`}
            className="shrink-0 font-mono text-[10px] text-amber-400/90 tabular-nums"
          >
            · {soonestCooldown.domain.replace(/^www\./, "").split(".")[0]}{" "}
            {formatCooldownMins(soonestCooldown.remainingMs)}
          </span>
        ) : null}
      </button>

      <button
        type="button"
        onClick={() => togglePrivacyMode()}
        data-custom-privacy-toggle="true"
        aria-pressed={privacyMode === "on"}
        title={
          privacyMode === "on"
            ? "Privacy mode ON (Alt+Shift+P to disable)"
            : "Privacy mode OFF (Alt+Shift+P to enable)"
        }
        className={
          privacyMode === "on"
            ? "inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/25 bg-white/[0.11] px-2 text-[11px] font-medium text-white transition-colors hover:bg-white/[0.15]"
            : "t3c-sidebar-card inline-flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] px-2 text-[11px] text-neutral-400 transition-colors hover:border-white/16 hover:text-neutral-200"
        }
      >
        {privacyMode === "on" ? (
          <EyeOffIcon className="size-3 shrink-0" />
        ) : (
          <EyeIcon className="size-3 shrink-0" />
        )}
        <span className="text-[10.5px]">{privacyMode === "on" ? "Hidden" : "Priv"}</span>
      </button>

      {open ? (
        <div
          data-custom-surf-popover="true"
          className="t3c-glass absolute bottom-full left-0 z-50 mb-2 w-[272px] rounded-[14px] p-3 text-xs"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={
                  state?.daemonRunning
                    ? "size-[5px] rounded-full bg-emerald-400"
                    : "size-[5px] rounded-full bg-neutral-600"
                }
              />
              <span className="font-medium text-neutral-100">Surf</span>
              <span className="font-mono text-[10.5px] text-neutral-400">{activeProfile}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded-md p-1 text-neutral-400 transition-colors hover:bg-white/[0.08] hover:text-neutral-100"
              aria-label="Close Surf popover"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>

          <div className="mb-3 grid grid-cols-3 divide-x divide-white/[0.08] overflow-hidden rounded-[9px] border border-white/[0.09] bg-white/[0.03]">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("show", { action: "show", profile: activeProfile })
              }
              className="cursor-pointer py-1.5 text-[11px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              Show
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("hide", { action: "hide", profile: activeProfile })
              }
              className="cursor-pointer py-1.5 text-[11px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("sync", { action: "sync", profile: activeProfile })
              }
              className="inline-flex cursor-pointer items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-neutral-200 transition-colors hover:bg-white/[0.07] disabled:opacity-50"
            >
              {busyAction === "sync" ? <RefreshCwIcon className="size-3 animate-spin" /> : null}
              Sync
            </button>
          </div>

          <div className="mb-3">
            <div className="mb-1.5 text-[10px] font-medium tracking-wider text-neutral-500 uppercase">
              Profile
            </div>
            <div className="flex flex-wrap gap-1">
              {profiles.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedProfile(p)}
                  className={
                    p === activeProfile
                      ? "cursor-pointer rounded-[7px] border border-white/25 bg-white/[0.12] px-2 py-0.5 text-[10.5px] font-medium text-white"
                      : "cursor-pointer rounded-[7px] border border-white/[0.07] bg-white/[0.02] px-2 py-0.5 text-[10.5px] text-neutral-400 transition-colors hover:border-white/14 hover:text-neutral-200"
                  }
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {state?.agents && state.agents.length > 0 ? (
            <div className="mb-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium tracking-wider text-neutral-500 uppercase">
                <span>Agents</span>
                <span className="font-mono">{state.agents.length}</span>
              </div>
              <div className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                {state.agents.map((ag) => (
                  <div
                    key={`${ag.profile}:${ag.id}`}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-white/[0.07] bg-white/[0.025] px-2 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-neutral-200">
                        {ag.id}{" "}
                        <span className="font-mono text-[10px] font-normal text-neutral-400">
                          {ag.tabCount}t
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-neutral-500">
                        {ag.url || ag.state}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void triggerSurfAction("kill-agent", {
                          action: "kill-agent",
                          profile: ag.profile,
                          agentId: ag.id,
                        })
                      }
                      className="shrink-0 cursor-pointer rounded-[6px] border border-white/[0.09] px-1.5 py-0.5 text-[10px] font-medium text-neutral-400 transition-colors hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-50"
                    >
                      Kill
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mb-2 text-[11px] text-neutral-500">
              {state?.daemonRunning ? "No active agents" : "Daemon idle"}
            </div>
          )}

          {state?.cooldowns && state.cooldowns.length > 0 ? (
            <div className="border-t border-white/[0.07] pt-2">
              <div className="mb-1 text-[10px] font-medium tracking-wider text-neutral-500 uppercase">
                Cooldowns
              </div>
              <div className="flex flex-col gap-1">
                {state.cooldowns.map((cd) => (
                  <div
                    key={`${cd.profile}:${cd.domain}`}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate text-neutral-300">{cd.domain}</span>
                    <span className="shrink-0 font-mono text-[10.5px] text-amber-400 tabular-nums">
                      {formatCooldownMins(cd.remainingMs)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {feedback ? (
            <div className="mt-2 truncate border-t border-white/[0.07] pt-1.5 font-mono text-[10px] text-neutral-400">
              {feedback}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
