import { useSyncExternalStore } from "react";
import { resolveAccountMeta } from "./accountPalette";

export const STALL_THRESHOLD_MS = 5 * 60 * 1000;

let currentNowMs = Date.now();
const minuteListeners = new Set<() => void>();
let minuteTimer: ReturnType<typeof setInterval> | null = null;

function subscribeMinuteTick(listener: () => void): () => void {
  minuteListeners.add(listener);
  if (minuteListeners.size === 1 && typeof window !== "undefined") {
    currentNowMs = Date.now();
    minuteTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      currentNowMs = Date.now();
      for (const fn of minuteListeners) {
        fn();
      }
    }, 30_000);
  }
  return () => {
    minuteListeners.delete(listener);
    if (minuteListeners.size === 0 && minuteTimer !== null) {
      clearInterval(minuteTimer);
      minuteTimer = null;
    }
  };
}

export function useMinuteTick(enabled: boolean): number {
  return useSyncExternalStore(
    enabled ? subscribeMinuteTick : () => () => undefined,
    () => currentNowMs,
    () => currentNowMs,
  );
}

export function computeStallMinutes(
  isWorking: boolean,
  lastActivityMs: number | null,
  nowMs = Date.now(),
): number | null {
  if (!isWorking || lastActivityMs === null || !Number.isFinite(lastActivityMs)) {
    return null;
  }
  const diff = nowMs - lastActivityMs;
  if (diff < STALL_THRESHOLD_MS) {
    return null;
  }
  return Math.floor(diff / 60_000);
}

export function AccountDot({
  providerInstanceId,
}: {
  readonly providerInstanceId: string | null | undefined;
}) {
  const meta = resolveAccountMeta(providerInstanceId);
  if (!meta) return null;

  return (
    <span
      data-custom-account-dot="true"
      data-custom-account={meta.key}
      title={`${meta.label} (${providerInstanceId})`}
      aria-label={meta.label}
      className="inline-block size-[7px] shrink-0 rounded-full ring-1 ring-black/40"
      style={{ backgroundColor: meta.color }}
    />
  );
}

export function StallBadge({ minutes }: { readonly minutes: number }) {
  return (
    <span
      data-custom-stall-badge="true"
      title={`Running thread has been quiet for ${minutes}m`}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-300 tabular-nums"
    >
      quiet {minutes}m
    </span>
  );
}
