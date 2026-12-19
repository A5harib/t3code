import { useSyncExternalStore } from "react";

import { ClockIcon, Tip } from "./icons";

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

export function StallBadge({ minutes }: { readonly minutes: number }) {
  const label = `No activity for ${minutes} minutes`;
  return (
    <Tip label={label}>
      <span
        data-custom-stall-badge="true"
        aria-label={label}
        className="inline-flex shrink-0 items-center gap-0.5 text-xs leading-none text-warning-foreground tabular-nums"
      >
        <ClockIcon className="size-3" />
        {minutes}m
      </span>
    </Tip>
  );
}
