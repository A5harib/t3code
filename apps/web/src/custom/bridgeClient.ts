import { useEffect, useSyncExternalStore } from "react";

export const CUSTOM_BRIDGE_URL = "http://127.0.0.1:47391";

export interface ClaudeAccountUsage {
  readonly id: string;
  readonly label?: string;
  readonly plan?: string;
  readonly sessionPct: number | null;
  readonly resetsAt?: string | null;
  readonly weeklyPct: number | null;
  readonly weeklyResetsAt?: string | null;
  readonly fetchedAt?: number | null;
  readonly fetchError?: string | null;
}

export interface ClaudeLimitsResponse {
  readonly accounts: ReadonlyArray<ClaudeAccountUsage>;
  readonly fileMtime: number | null;
  readonly stale: boolean;
}

export interface SurfAgentInfo {
  readonly id: string;
  readonly profile: string;
  readonly state: string;
  readonly tabCount: number;
  readonly url: string;
  readonly running: boolean;
}

export interface SurfCooldownInfo {
  readonly profile: string;
  readonly domain: string;
  readonly until: number;
  readonly remainingMs: number;
  readonly agent: string;
  readonly kind: string;
  readonly reason: string;
}

export interface SurfViewerInfo {
  readonly profile: string;
  readonly url: string;
  readonly origin: string;
  readonly msg: string;
  readonly agent: string;
  readonly mode: string;
  readonly t: number;
}

export interface SurfGateFormField {
  readonly label?: string;
  readonly name?: string;
  readonly id?: string;
  readonly type?: string;
  readonly value?: string;
  readonly redacted?: boolean;
}

export interface SurfGateInfo {
  readonly id: string;
  readonly profile: string;
  readonly level: "confirm" | "human";
  readonly status: string;
  readonly cmd: string;
  readonly target: string;
  readonly targetText: string;
  readonly note: string;
  readonly url: string;
  readonly title: string;
  readonly formSummary: ReadonlyArray<SurfGateFormField>;
  readonly agent: string;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly hasPreview: boolean;
  readonly previewSrc?: string;
}

export interface SurfStateResponse {
  readonly available: boolean;
  readonly currentProfile: string;
  readonly profiles: ReadonlyArray<string>;
  readonly activeDaemonProfiles: ReadonlyArray<string>;
  readonly daemonRunning: boolean;
  readonly agents: ReadonlyArray<SurfAgentInfo>;
  readonly totalTabs: number;
  readonly cooldowns: ReadonlyArray<SurfCooldownInfo>;
  readonly viewers: ReadonlyArray<SurfViewerInfo>;
  readonly gates: ReadonlyArray<SurfGateInfo>;
}

export interface LinkedInQuotaResponse {
  readonly posts: number;
  readonly maxPosts: number;
  readonly connects: number;
  readonly maxConnects: number;
  readonly comments: number;
  readonly maxComments: number;
  readonly dms: number;
  readonly slot: "A" | "B";
  readonly slotLabel: string;
  readonly nextAud: string;
  readonly candidates: ReadonlyArray<string>;
  readonly followers: number | null;
  readonly impressions7d: number | null;
  readonly profileViewers90d: number | null;
  readonly lastActionAt: number | null;
}

export interface MoxelStatusResponse {
  readonly skipRate: number | null;
  readonly skipReel: string | null;
  readonly skipReach: number | null;
  readonly skipSource: string | null;
  readonly latestClicks: number | null;
  readonly latestClicksDate: string | null;
  readonly latestReach: number | null;
  readonly followers: number | null;
  readonly igCommentLocked: boolean;
}

export interface TodayJobDiskStat {
  readonly countToday: number;
  readonly lastAt: number | null;
}

export interface TodayDiskStatsResponse {
  readonly today: string;
  readonly jobs: Record<string, TodayJobDiskStat>;
}

export interface BridgeStoreSnapshot<T> {
  readonly data: T | null;
  readonly loading: boolean;
  readonly offline: boolean;
  readonly lastUpdatedAt: number | null;
}

interface PolledStore<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => BridgeStoreSnapshot<T>;
  refresh: () => Promise<void>;
  setData: (nextData: T) => void;
}

function createPolledStore<T>(path: string, intervalMs: number): PolledStore<T> {
  let state: BridgeStoreSnapshot<T> = {
    data: null,
    loading: false,
    offline: false,
    lastUpdatedAt: null,
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let inFlight: Promise<void> | null = null;
  let visibilityBound = false;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const fetchOnce = async (): Promise<void> => {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const res = await fetch(`${CUSTOM_BRIDGE_URL}${path}`, {
          method: "GET",
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = (await res.json()) as T;
        state = {
          data: json,
          loading: false,
          offline: false,
          lastUpdatedAt: Date.now(),
        };
      } catch {
        state = {
          ...state,
          loading: false,
          offline: true,
        };
      } finally {
        inFlight = null;
        notify();
      }
    })();
    return inFlight;
  };

  const onVisibilityChange = () => {
    if (typeof document !== "undefined" && !document.hidden && listeners.size > 0) {
      void fetchOnce();
    }
  };

  const startPolling = () => {
    if (typeof window === "undefined") return;
    if (!state.data && !inFlight) {
      state = { ...state, loading: true };
    }
    void fetchOnce();
    if (!timer) {
      timer = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        void fetchOnce();
      }, intervalMs);
    }
    if (!visibilityBound && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
      visibilityBound = true;
    }
  };

  const stopPolling = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (visibilityBound && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      visibilityBound = false;
    }
  };

  return {
    subscribe: (listener) => {
      const wasEmpty = listeners.size === 0;
      listeners.add(listener);
      if (wasEmpty) {
        startPolling();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopPolling();
        }
      };
    },
    getSnapshot: () => state,
    refresh: () => fetchOnce(),
    setData: (nextData) => {
      state = {
        data: nextData,
        loading: false,
        offline: false,
        lastUpdatedAt: Date.now(),
      };
      notify();
    },
  };
}

const limitsStore = createPolledStore<ClaudeLimitsResponse>("/api/limits", 30_000);
const surfStore = createPolledStore<SurfStateResponse>("/api/surf/state", 4_000);
const linkedinStore = createPolledStore<LinkedInQuotaResponse>(
  "/api/projects/linkedin-quota",
  60_000,
);
const moxelStore = createPolledStore<MoxelStatusResponse>("/api/projects/moxel-status", 60_000);
const todayStore = createPolledStore<TodayDiskStatsResponse>("/api/today", 60_000);

const EMPTY_SNAPSHOT: BridgeStoreSnapshot<never> = {
  data: null,
  loading: false,
  offline: false,
  lastUpdatedAt: null,
};

function usePolledStore<T>(
  store: PolledStore<T>,
  enabled = true,
): BridgeStoreSnapshot<T> & { readonly refresh: () => Promise<void> } {
  const snapshot = useSyncExternalStore(
    enabled ? store.subscribe : () => () => undefined,
    enabled ? store.getSnapshot : () => EMPTY_SNAPSHOT as BridgeStoreSnapshot<T>,
    () => EMPTY_SNAPSHOT as BridgeStoreSnapshot<T>,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Triggers initial HTTP fetch from external local bridge when enabled
  useEffect(() => {
    if (enabled && snapshot.data === null && !snapshot.loading) {
      void store.refresh();
    }
  }, [enabled, snapshot.data, snapshot.loading, store]);

  return {
    ...snapshot,
    refresh: store.refresh,
  };
}

export function useClaudeLimits(enabled = true) {
  return usePolledStore(limitsStore, enabled);
}

export function useSurfState(enabled = true) {
  return usePolledStore(surfStore, enabled);
}

export function useLinkedInQuota(enabled = true) {
  return usePolledStore(linkedinStore, enabled);
}

export function useMoxelStatus(enabled = true) {
  return usePolledStore(moxelStore, enabled);
}

export function useTodayDiskStats(enabled = true) {
  return usePolledStore(todayStore, enabled);
}

export async function refreshClaudeLimits(): Promise<boolean> {
  try {
    const res = await fetch(`${CUSTOM_BRIDGE_URL}/api/limits/refresh`, {
      method: "POST",
    });
    if (!res.ok) return false;
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    await limitsStore.refresh();
    return true;
  } catch {
    return false;
  }
}

export async function runSurfAction(body: {
  readonly action: "show" | "hide" | "sync" | "kill-agent" | "gate-approve" | "gate-reject";
  readonly profile: string;
  readonly agentId?: string;
  readonly id?: string;
  readonly pin?: string;
  readonly reason?: string;
}): Promise<{
  readonly ok: boolean;
  readonly output?: string | undefined;
  readonly error?: string | undefined;
}> {
  try {
    const res = await fetch(`${CUSTOM_BRIDGE_URL}/api/surf/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok?: boolean; output?: string; error?: string };
    await surfStore.refresh();
    if (!res.ok || json.error) {
      return { ok: false, error: json.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      ...(json.output !== undefined ? { output: json.output } : {}),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function refreshMoxelStats(): Promise<MoxelStatusResponse | null> {
  try {
    const res = await fetch(`${CUSTOM_BRIDGE_URL}/api/projects/moxel-refresh`, {
      method: "POST",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as MoxelStatusResponse;
    moxelStore.setData(json);
    return json;
  } catch {
    return null;
  }
}

export function surfGateImageUrl(profile: string, id: string): string {
  return `${CUSTOM_BRIDGE_URL}/api/surf/gate-image?profile=${encodeURIComponent(profile)}&id=${encodeURIComponent(id)}`;
}
