/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { useState } from "react";

import { cn } from "~/lib/utils";
import { resolveAccountMeta } from "./accountPalette";
import {
  refreshClaudeLimits,
  useClaudeLimits,
  type ClaudeAccountUsage,
  type ClaudeLimitsResponse,
} from "./bridgeClient";
import { Tip } from "./icons";
import { formatReset } from "./timeLabels";

const LOW_PCT = 15;

/** Claude reports what is used; the strip shows what is left. */
export function percentLeft(usedPct: number | null): number | null {
  return usedPct === null ? null : Math.round(100 - Math.max(0, Math.min(100, usedPct)));
}

function Arc({
  radius,
  pct,
  color,
}: {
  readonly radius: number;
  readonly pct: number | null;
  readonly color: string;
}) {
  const length = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(100, pct ?? 0)) / 100;
  return (
    <>
      <circle cx="10" cy="10" r={radius} stroke="currentColor" strokeOpacity="0.16" />
      {filled > 0 ? (
        <circle
          cx="10"
          cy="10"
          r={radius}
          stroke={color}
          strokeDasharray={`${length * filled} ${length}`}
          transform="rotate(-90 10 10)"
        />
      ) : null}
    </>
  );
}

/** Outer ring is what is left of the 5-hour session, inner ring of the week. */
function UsageRings({ account, color }: { account: ClaudeAccountUsage; color: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" strokeWidth="2.2" aria-hidden className="size-5 shrink-0">
      <Arc radius={8.4} pct={percentLeft(account.sessionPct)} color={color} />
      <Arc radius={4.9} pct={percentLeft(account.weeklyPct)} color={color} />
    </svg>
  );
}

function leftLabel(usedPct: number | null): string {
  const left = percentLeft(usedPct);
  return left === null ? "unknown" : `${left}% left`;
}

export function LimitsStrip({ previewData }: { readonly previewData?: ClaudeLimitsResponse }) {
  const polled = useClaudeLimits(previewData === undefined);
  const [refreshing, setRefreshing] = useState(false);

  const data = previewData ?? polled.data;
  // The bridge sends only the Claude profiles T3 has enabled and that are signed in.
  const accounts = data?.accounts ?? [];
  if (accounts.length === 0) return null;

  const refresh = async () => {
    if (refreshing || previewData) return;
    setRefreshing(true);
    try {
      await refreshClaudeLimits();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      data-custom-limits-strip="ready"
      className="grid w-full"
      // Three slots at minimum, so one or two accounts keep the same spacing as three.
      style={{ gridTemplateColumns: `repeat(${Math.max(3, accounts.length)}, minmax(0, 1fr))` }}
    >
      {accounts.map((account) => {
        const meta = resolveAccountMeta(account.id);
        const name = account.label || meta.label;
        const color = account.color || meta.color;
        // The number is the 5-hour session. The week is the inner ring and the tooltip.
        const left = percentLeft(account.sessionPct);
        const low = left !== null && left <= LOW_PCT;
        return (
          <Tip
            key={account.id}
            label={
              <span className="flex flex-col tabular-nums">
                <span className="font-medium">{name}</span>
                <span>
                  5h {leftLabel(account.sessionPct)}, resets {formatReset(account.resetsAt)}
                </span>
                <span>
                  Week {leftLabel(account.weeklyPct)}, resets {formatReset(account.weeklyResetsAt)}
                </span>
                {data?.stale ? <span>Over 15 minutes old. Click to refresh.</span> : null}
              </span>
            }
          >
            <button
              type="button"
              onClick={() => void refresh()}
              aria-label={`${name}: 5 hour ${leftLabel(account.sessionPct)}, week ${leftLabel(account.weeklyPct)}. Refresh.`}
              className={cn(
                "flex h-7 cursor-pointer items-center gap-1.5 rounded-md ps-1.5 text-xs text-muted-foreground tabular-nums transition-[color,background-color,opacity] hover:bg-sidebar-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                low && "text-foreground",
                (refreshing || data?.stale) && "opacity-60",
              )}
            >
              <UsageRings account={account} color={color} />
              {left === null ? "?" : `${left}%`}
            </button>
          </Tip>
        );
      })}
    </div>
  );
}
