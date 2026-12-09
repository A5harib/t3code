import { RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import { resolveAccountMetaFromLimitId } from "./accountPalette";
import {
  refreshClaudeLimits,
  useClaudeLimits,
  type ClaudeAccountUsage,
  type ClaudeLimitsResponse,
} from "./bridgeClient";

function formatResetTime(isoOrText: string | null | undefined): string {
  if (!isoOrText) return "reset unknown";
  const parsed = Date.parse(isoOrText);
  if (!Number.isFinite(parsed)) return isoOrText;
  const diffMs = parsed - Date.now();
  if (diffMs <= 0) return "resetting soon";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return `in ${hrs}h ${remMins}m`;
  const days = Math.floor(hrs / 24);
  return `in ${days}d ${hrs % 24}h`;
}

function pctBarColor(pct: number | null, fallbackColor: string): string {
  if (pct === null) return "rgba(255,255,255,0.2)";
  if (pct >= 85) return "#ef4444";
  return fallbackColor;
}

function formatTooltip(account: ClaudeAccountUsage): string {
  const name = account.label || account.id;
  const plan = account.plan ? ` (${account.plan})` : "";
  const s = account.sessionPct ?? "?";
  const w = account.weeklyPct ?? "?";
  const lines = [
    `${name}${plan}`,
    `5h session: ${s}% (resets ${formatResetTime(account.resetsAt)})`,
    `Weekly: ${w}% (resets ${formatResetTime(account.weeklyResetsAt)})`,
  ];
  if (account.fetchError) {
    lines.push(`Last error: ${account.fetchError}`);
  }
  lines.push("Click to refresh usage");
  return lines.join("\n");
}

export function LimitsStrip({ previewData }: { readonly previewData?: ClaudeLimitsResponse }) {
  const polled = useClaudeLimits(previewData === undefined);
  const [refreshing, setRefreshing] = useState(false);

  const data = previewData ?? polled.data;
  const accounts = data?.accounts ?? [];

  const handleRefresh = async () => {
    if (refreshing || previewData) return;
    setRefreshing(true);
    try {
      await refreshClaudeLimits();
    } finally {
      setRefreshing(false);
    }
  };

  if (accounts.length === 0) {
    return (
      <button
        type="button"
        onClick={() => void handleRefresh()}
        title="Local custom-ui bridge offline (127.0.0.1:47391). Click to retry."
        data-custom-limits-strip="offline"
        className="t3c-sidebar-card flex w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 py-1.5 text-[11px] text-neutral-400 transition-colors hover:border-white/15 hover:text-neutral-200"
      >
        <span>Claude limits</span>
        <span className="inline-flex items-center gap-1.5 text-[10px] text-neutral-500">
          {polled.offline ? "offline" : "syncing"}
          <RefreshCwIcon className={refreshing ? "size-3 animate-spin" : "size-3"} />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleRefresh()}
      data-custom-limits-strip="ready"
      title={
        data?.stale
          ? "Claude usage data is older than 15m. Click to refresh."
          : "Claude 5h (top) & 7d (bottom) usage. Click to refresh."
      }
      className="t3c-sidebar-card group/limits flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left transition-colors hover:border-white/16"
    >
      <div className="grid min-w-0 flex-1 grid-cols-3 gap-2.5">
        {accounts.slice(0, 3).map((acc) => {
          const meta = resolveAccountMetaFromLimitId(acc.id);
          const sessionPct = acc.sessionPct ?? 0;
          const weeklyPct = acc.weeklyPct ?? 0;
          const isHigh =
            (acc.sessionPct !== null && acc.sessionPct >= 85) ||
            (acc.weeklyPct !== null && acc.weeklyPct >= 85);

          return (
            <div key={acc.id} title={formatTooltip(acc)} className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[10px] leading-none">
                <span className="inline-flex items-center gap-1 font-medium text-neutral-300">
                  <span
                    className="size-[5px] shrink-0 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.shortLabel}</span>
                </span>
                <span
                  className={
                    isHigh
                      ? "font-mono text-[10px] font-medium text-red-400 tabular-nums"
                      : "font-mono text-[10px] text-neutral-400 tabular-nums"
                  }
                >
                  {acc.sessionPct === null ? "--" : `${Math.round(sessionPct)}%`}
                </span>
              </div>
              <div className="flex flex-col gap-[2px]">
                <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, sessionPct))}%`,
                      backgroundColor: pctBarColor(acc.sessionPct, meta.color),
                    }}
                  />
                </div>
                <div className="h-[1.5px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full opacity-75 transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, weeklyPct))}%`,
                      backgroundColor: pctBarColor(acc.weeklyPct, meta.color),
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <RefreshCwIcon
        aria-hidden
        className={
          refreshing
            ? "size-3 shrink-0 animate-spin text-neutral-300"
            : "size-3 shrink-0 text-neutral-500 transition-colors group-hover/limits:text-neutral-200"
        }
      />
    </button>
  );
}
