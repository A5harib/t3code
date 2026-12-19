import { useSyncExternalStore } from "react";

export const CUSTOM_BRIDGE_URL = "http://127.0.0.1:47391";

export interface ClaudeAccountUsage {
  readonly id: string;
  readonly label?: string;
  /** The profile's accent color from T3's settings. */
  readonly color?: string | null;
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
  readonly tabCount: number;
  readonly url: string;
}

/** The bridge sends these most used first. */
export interface SurfProfileInfo {
  readonly name: string;
  readonly running: boolean;
  readonly launches: number;
  readonly lastUsedAt: number | null;
}

export interface SurfCooldownInfo {
  readonly profile: string;
  readonly domain: string;
  readonly until: number;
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
  readonly profiles: ReadonlyArray<SurfProfileInfo>;
  readonly agents: ReadonlyArray<SurfAgentInfo>;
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
  readonly offline: boolean;
}

interface PolledStore<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => BridgeStoreSnapshot<T>;
  refresh: () => Promise<void>;
  setData: (nextData: T) => void;
}

/** How long to wait before trying again while the bridge is not running. */
const OFFLINE_RETRY_MS = 60_000;

/**
 * One poller per endpoint, shared by every component that reads it. It sleeps while the window is
 * hidden, slows down while the bridge is off, and wakes React only when the answer changed.
 */
export function createPolledStore<T>(path: string, intervalMs: number): PolledStore<T> {
  let state: BridgeStoreSnapshot<T> = { data: null, offline: false };
  let lastBody: string | null = null;
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> | null = null;

  const publish = (next: BridgeStoreSnapshot<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const load = async (): Promise<void> => {
    try {
      const res = await fetch(`${CUSTOM_BRIDGE_URL}${path}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      if (body === lastBody && !state.offline) return;
      const data = JSON.parse(body) as T;
      lastBody = body;
      publish({ data, offline: false });
    } catch {
      if (!state.offline) publish({ ...state, offline: true });
    }
  };

  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (listeners.size === 0 || document.hidden) return;
    const delay = state.offline ? Math.max(intervalMs, OFFLINE_RETRY_MS) : intervalMs;
    timer = setTimeout(() => void refresh(), delay);
  };

  const refresh = (): Promise<void> => {
    inFlight ??= load().finally(() => {
      inFlight = null;
      schedule();
    });
    return inFlight;
  };

  const onVisibilityChange = () => {
    if (document.hidden) schedule();
    else void refresh();
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        document.addEventListener("visibilitychange", onVisibilityChange);
        void refresh();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          document.removeEventListener("visibilitychange", onVisibilityChange);
          schedule();
        }
      };
    },
    getSnapshot: () => state,
    refresh,
    setData: (data) => {
      lastBody = null;
      publish({ data, offline: false });
    },
  };
}

const limitsStore = createPolledStore<ClaudeLimitsResponse>("/api/limits", 30_000);
const surfStore = createPolledStore<SurfStateResponse>("/api/surf/state", 10_000);
const linkedinStore = createPolledStore<LinkedInQuotaResponse>(
  "/api/projects/linkedin-quota",
  60_000,
);
const moxelStore = createPolledStore<MoxelStatusResponse>("/api/projects/moxel-status", 60_000);
const todayStore = createPolledStore<TodayDiskStatsResponse>("/api/today", 60_000);
const syncStore = createPolledStore<CustomUiSyncStatus>("/api/custom-ui/sync", 15_000);

const EMPTY_SNAPSHOT: BridgeStoreSnapshot<never> = { data: null, offline: false };
const getEmptySnapshot = () => EMPTY_SNAPSHOT;
const subscribeToNothing = () => () => undefined;

function usePolledStore<T>(store: PolledStore<T>, enabled: boolean): BridgeStoreSnapshot<T> {
  return useSyncExternalStore<BridgeStoreSnapshot<T>>(
    enabled ? store.subscribe : subscribeToNothing,
    enabled ? store.getSnapshot : getEmptySnapshot,
    getEmptySnapshot,
  );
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

/** What scripts/sync-custom-ui.mjs last wrote to ~/.t3/custom-ui-sync.json. */
export interface CustomUiSyncStatus {
  readonly state: "running" | "current" | "failed" | "unknown";
  readonly step?: "rebase" | "overlay" | "install" | "checks" | "build";
  readonly to?: string;
  readonly version?: string;
  /** Upstream files whose custom hook no longer applied, so the release was built without it. */
  readonly skipped?: ReadonlyArray<string>;
  readonly error?: string;
  readonly log?: string;
}

export function useCustomUiSync(enabled = true) {
  return usePolledStore(syncStore, enabled);
}

/** Asks the bridge to start the sync task now instead of at its next half hour. */
export async function startCustomUiSync(): Promise<boolean> {
  try {
    const res = await fetch(`${CUSTOM_BRIDGE_URL}/api/custom-ui/sync`, { method: "POST" });
    await syncStore.refresh();
    return res.ok;
  } catch {
    return false;
  }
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
  } catch {
    // Nothing answered on the bridge's port, or it stopped mid-request.
    // oxlint-disable-next-line t3code/no-untranslated-copy -- the personal layer stays English
    return { ok: false, error: "The Surf helper is not running. Start scripts/start-bridge.vbs." };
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
