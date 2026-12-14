import { ChevronDownIcon, ChevronRightIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { useTodayDiskStats, type TodayDiskStatsResponse } from "./bridgeClient";
import { useThreadShells } from "~/state/entities";

export interface TodayThreadLike {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly projectId?: ProjectId;
  readonly title: string;
  readonly updatedAt: string;
  readonly createdAt?: string;
}

export interface TodayJobDef {
  readonly id: string;
  readonly label: string;
  readonly diskKey?: string;
  readonly pattern: RegExp;
  /** Prompt a fresh thread starts with when the job is launched from the panel. */
  readonly command?: string;
}

export const TODAY_JOBS: ReadonlyArray<TodayJobDef> = [
  {
    id: "reel",
    label: "Reel",
    diskKey: "reel",
    pattern: /\breel\b|blinked|ig-reel|moxel.*reel/i,
    command: "/reel",
  },
  {
    id: "replies",
    label: "Replies",
    diskKey: "replies",
    pattern: /\brepl(y|ies)\b|comment.*repl/i,
    command: "/x-replies",
  },
  { id: "dms", label: "DMs", diskKey: "dms", pattern: /\bdms?\b|outreach|cold.?dm/i },
  { id: "email", label: "Email", pattern: /\bemail\b|inbox|newsletter|gmail/i },
  {
    id: "ig_comments",
    label: "IG comments",
    pattern: /ig.?comment|instagram.?comment/i,
    command: "/ig-comments",
  },
  { id: "reddit", label: "Reddit", pattern: /\breddit\b/i, command: "/reddit-comments" },
  {
    id: "lead_hunt",
    label: "Lead hunt",
    pattern: /lead.?hunt|prospect|\bleads?\b/i,
    command: "/lead-hunt",
  },
  {
    id: "linkedin_posts",
    label: "LinkedIn posts",
    diskKey: "linkedin_posts",
    pattern: /linkedin.?post|posts?\/log|slot\s*[ab]/i,
  },
  {
    id: "job_apps",
    label: "Job apps",
    diskKey: "job_apps",
    pattern: /job.?app|apply|indeed|upwork/i,
    command: "/indeed-apply",
  },
];

export function pktTodayDateString(ms = Date.now()): string {
  const pkt = new Date(ms + 5 * 60 * 60 * 1000);
  return pkt.toISOString().slice(0, 10);
}

function isTimestampPktToday(ts: number | string | null | undefined, todayPkt: string): boolean {
  if (ts === null || ts === undefined) return false;
  const ms = typeof ts === "number" ? ts : Date.parse(ts);
  if (!Number.isFinite(ms)) return false;
  return pktTodayDateString(ms) === todayPkt;
}

function formatShortTime(ts: number | null): string | null {
  if (!ts) return null;
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** "3d", "5h", "never": how long a pending job has been left. */
export function formatSince(ts: number | null, now = Date.now()): string {
  if (!ts) return "never";
  const mins = Math.max(0, Math.floor((now - ts) / 60_000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

const EXPANDED_KEY = "t3c.today.expanded";

function readExpanded(fallback: boolean): boolean {
  try {
    const v = window.localStorage.getItem(EXPANDED_KEY);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

type ThreadRow = TodayThreadLike | EnvironmentThreadShell;

export interface TodayStartRequest {
  readonly job: TodayJobDef;
  readonly command: string;
  /** Where the job last ran, so the new thread lands in the same project. */
  readonly lastThread: {
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId | undefined;
  } | null;
}

export function TodayPanel({
  onOpenThread,
  onStartJob,
  previewDiskStats,
  previewThreads,
  initialExpanded = true,
}: {
  readonly onOpenThread?: (thread: {
    readonly environmentId: EnvironmentId;
    readonly id: ThreadId;
  }) => void;
  readonly onStartJob?: (request: TodayStartRequest) => void;
  readonly previewDiskStats?: TodayDiskStatsResponse;
  readonly previewThreads?: ReadonlyArray<TodayThreadLike>;
  readonly initialExpanded?: boolean;
}) {
  const [expanded, setExpandedState] = useState(() => readExpanded(initialExpanded));
  const setExpanded = (next: boolean) => {
    setExpandedState(next);
    try {
      window.localStorage.setItem(EXPANDED_KEY, next ? "1" : "0");
    } catch {
      // Storage can be unavailable; the toggle still works for this session.
    }
  };
  const storeThreads = useThreadShells(previewThreads === undefined);
  const disk = useTodayDiskStats(previewDiskStats === undefined);

  const threads: ReadonlyArray<ThreadRow> = previewThreads ?? storeThreads;
  const diskStats = previewDiskStats ?? disk.data;
  const todayPkt = diskStats?.today ?? pktTodayDateString();

  const items = TODAY_JOBS.map((job) => {
    let latestThread: ThreadRow | null = null;
    let latestThreadMs = 0;
    for (const thread of threads) {
      if (!job.pattern.test(thread.title)) continue;
      const ms = Date.parse(thread.updatedAt);
      if (Number.isFinite(ms) && ms > latestThreadMs) {
        latestThread = thread;
        latestThreadMs = ms;
      }
    }
    const threadRanToday =
      latestThread !== null && isTimestampPktToday(latestThread.updatedAt, todayPkt);
    const diskInfo = job.diskKey ? diskStats?.jobs?.[job.diskKey] : undefined;
    const diskRanToday = Boolean(
      diskInfo && (diskInfo.countToday > 0 || isTimestampPktToday(diskInfo.lastAt, todayPkt)),
    );
    return {
      job,
      ran: threadRanToday || diskRanToday,
      countToday: diskInfo?.countToday ?? (threadRanToday ? 1 : 0),
      lastAt: Math.max(latestThreadMs, diskInfo?.lastAt ?? 0) || null,
      latestThread,
    };
  });

  // Pending work first, stalest at the top: that is the next thing to do.
  const pending = items
    .filter((i) => !i.ran)
    .sort((a, b) => (a.lastAt ?? 0) - (b.lastAt ?? 0));
  const done = items.filter((i) => i.ran);
  const next = pending[0];
  const pct = Math.round((done.length / items.length) * 100);

  const openThread = (thread: ThreadRow | null) => {
    if (thread && onOpenThread) onOpenThread({ environmentId: thread.environmentId, id: thread.id });
  };
  const startJob = (item: (typeof items)[number]) => {
    if (!item.job.command || !onStartJob) return;
    onStartJob({
      job: item.job,
      command: item.job.command,
      lastThread: item.latestThread
        ? {
            environmentId: item.latestThread.environmentId,
            projectId: item.latestThread.projectId,
          }
        : null,
    });
  };

  return (
    <div data-custom-today-panel="true" className="t3c-sidebar-card mx-1.5 mb-2 rounded-[10px] text-xs">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        data-custom-today-toggle="true"
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {expanded ? (
            <ChevronDownIcon className="size-3 shrink-0 text-neutral-500" />
          ) : (
            <ChevronRightIcon className="size-3 shrink-0 text-neutral-500" />
          )}
          <span className="text-[11.5px] font-medium text-neutral-200">Today</span>
          <span className="font-mono text-[10.5px] text-neutral-400 tabular-nums">
            {done.length}/{items.length}
          </span>
          {!expanded && next ? (
            <span className="truncate text-[11px] text-neutral-500">
              next: <span className="text-neutral-300">{next.job.label}</span>
            </span>
          ) : null}
        </div>
        <div className="h-[2.5px] w-11 shrink-0 overflow-hidden rounded-full bg-white/[0.09]">
          <div
            className="h-full rounded-full bg-neutral-200/85 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </button>

      {expanded ? (
        <div className="border-t border-white/[0.06] px-1.5 py-1">
          {pending.length === 0 ? (
            <div className="px-1.5 py-1 text-[11px] text-neutral-400">Everything ran today.</div>
          ) : (
            pending.map((item) => {
              const canStart = Boolean(item.job.command && onStartJob);
              const canOpen = Boolean(item.latestThread && onOpenThread);
              return (
                <div
                  key={item.job.id}
                  data-custom-today-pending={item.job.id}
                  className="group flex items-center gap-2 rounded-[7px] px-1.5 py-[3px] text-[11px] hover:bg-white/[0.05]"
                >
                  <button
                    type="button"
                    disabled={!canOpen}
                    onClick={() => openThread(item.latestThread)}
                    title={canOpen ? "Open the last run" : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left enabled:cursor-pointer disabled:cursor-default"
                  >
                    <span className="size-[5px] shrink-0 rounded-full border border-neutral-500" />
                    <span data-custom-privacy-redact="true" className="truncate text-neutral-200">
                      {item.job.label}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-neutral-500 tabular-nums">
                      {formatSince(item.lastAt)}
                    </span>
                  </button>
                  {canStart ? (
                    <button
                      type="button"
                      onClick={() => startJob(item)}
                      title={`Start a thread with ${item.job.command}`}
                      aria-label={`Run ${item.job.label}`}
                      className="flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] text-neutral-500 transition-colors hover:bg-[#346BF1] hover:text-white"
                    >
                      <PlayIcon className="size-[9px] fill-current" />
                    </button>
                  ) : (
                    <span className="size-[18px] shrink-0" />
                  )}
                </div>
              );
            })
          )}

          {done.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 border-t border-white/[0.05] px-1.5 pt-1.5 pb-0.5">
              {done.map((item) => (
                <button
                  key={item.job.id}
                  type="button"
                  disabled={!item.latestThread || !onOpenThread}
                  onClick={() => openThread(item.latestThread)}
                  title={
                    item.lastAt ? `Last ran ${formatShortTime(item.lastAt) ?? ""}` : undefined
                  }
                  className="flex items-center gap-1 text-[10.5px] text-neutral-500 enabled:cursor-pointer enabled:hover:text-neutral-200"
                >
                  <span className="size-[4px] rounded-full bg-neutral-500" />
                  <span data-custom-privacy-redact="true">{item.job.label}</span>
                  {item.countToday > 1 ? (
                    <span className="font-mono tabular-nums">{item.countToday}</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
