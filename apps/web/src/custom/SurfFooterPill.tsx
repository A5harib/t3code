import { EyeIcon, EyeOffIcon, GlobeIcon, RefreshCwIcon, XIcon } from "lucide-react";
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
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 text-[11px] text-foreground/90 transition-colors hover:border-white/15 hover:bg-white/[0.06]"
        title="Surf browser status & controls"
      >
        <span
          className={
            state?.daemonRunning
              ? "size-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]"
              : "size-1.5 shrink-0 rounded-full bg-white/25"
          }
        />
        <span className="min-w-0 flex-1 truncate text-left font-medium">surf: {activeProfile}</span>
        <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
          {state?.daemonRunning ? `${state.totalTabs}t` : polled.offline ? "off" : "idle"}
        </span>
        {soonestCooldown ? (
          <span
            title={`Cooldown on ${soonestCooldown.domain}: ${soonestCooldown.reason || "rate limit"}`}
            className="shrink-0 rounded-full border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] leading-none font-medium text-amber-300 tabular-nums"
          >
            {soonestCooldown.domain.replace(/^www\./, "").split(".")[0]}{" "}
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
            ? "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-blue-400/40 bg-blue-500/20 px-2 py-1 text-[11px] font-medium text-blue-200 transition-colors hover:bg-blue-500/30"
            : "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-white/15 hover:text-foreground"
        }
      >
        {privacyMode === "on" ? (
          <EyeOffIcon className="size-3 shrink-0" />
        ) : (
          <EyeIcon className="size-3 shrink-0" />
        )}
        <span className="text-[10px]">{privacyMode === "on" ? "Blur" : "Priv"}</span>
      </button>

      {open ? (
        <div
          data-custom-surf-popover="true"
          className="absolute bottom-full left-0 z-50 mb-1.5 w-64 rounded-xl border border-white/12 bg-[#0e1017]/95 p-2.5 text-xs shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <GlobeIcon className="size-3.5 text-blue-400" />
              Surf ({activeProfile})
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
              aria-label="Close Surf popover"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>

          <div className="mb-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("show", { action: "show", profile: activeProfile })
              }
              className="cursor-pointer rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] font-medium text-foreground hover:bg-white/10 disabled:opacity-50"
            >
              Show
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("hide", { action: "hide", profile: activeProfile })
              }
              className="cursor-pointer rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] font-medium text-foreground hover:bg-white/10 disabled:opacity-50"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void triggerSurfAction("sync", { action: "sync", profile: activeProfile })
              }
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] font-medium text-foreground hover:bg-white/10 disabled:opacity-50"
            >
              {busyAction === "sync" ? <RefreshCwIcon className="size-3 animate-spin" /> : null}
              Sync
            </button>
          </div>

          <div className="mb-2">
            <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              Profiles
            </div>
            <div className="flex flex-wrap gap-1">
              {profiles.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedProfile(p)}
                  className={
                    p === activeProfile
                      ? "cursor-pointer rounded-md border border-blue-400/50 bg-blue-500/20 px-1.5 py-0.5 text-[10.5px] font-medium text-blue-200"
                      : "cursor-pointer rounded-md border border-white/8 bg-white/[0.03] px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                  }
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {state?.agents && state.agents.length > 0 ? (
            <div className="mb-2">
              <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                Active agents ({state.agents.length})
              </div>
              <div className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                {state.agents.map((ag) => (
                  <div
                    key={`${ag.profile}:${ag.id}`}
                    className="flex items-center justify-between gap-1.5 rounded-md border border-white/6 bg-white/[0.03] px-2 py-1"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-foreground">
                        {ag.id} · {ag.tabCount}t
                      </div>
                      <div className="truncate text-[10px] text-muted-foreground">
                        {ag.profile} · {ag.url || ag.state}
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
                      className="shrink-0 cursor-pointer rounded border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 text-[10px] font-medium text-red-300 hover:bg-red-500/25 disabled:opacity-50"
                    >
                      Kill
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mb-1 text-[11px] text-muted-foreground">
              {state?.daemonRunning ? "No active surf agents" : "Daemon not running"}
            </div>
          )}

          {state?.cooldowns && state.cooldowns.length > 0 ? (
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-amber-300/80">
                Domain cooldowns
              </div>
              <div className="flex flex-col gap-1">
                {state.cooldowns.map((cd) => (
                  <div
                    key={`${cd.profile}:${cd.domain}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10.5px] text-amber-200"
                  >
                    <span className="truncate">{cd.domain}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatCooldownMins(cd.remainingMs)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {feedback ? (
            <div className="mt-2 truncate rounded bg-white/5 px-1.5 py-1 text-[10px] text-muted-foreground">
              {feedback}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
