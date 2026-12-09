import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useTodayDiskStats, type TodayDiskStatsResponse } from "./bridgeClient";
import { useThreadShells } from "~/state/entities";

export interface TodayThreadLike {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly title: string;
  readonly updatedAt: string;
  readonly createdAt?: string;
}

export interface TodayJobDef {
  readonly id: string;
  readonly label: string;
  readonly diskKey?: string;
  readonly pattern: RegExp;
}

export const TODAY_JOBS: ReadonlyArray<TodayJobDef> = [
  { id: "reel", label: "Reel", diskKey: "reel", pattern: /\breel\b|blinked|ig-reel|moxel.*reel/i },
  {
    id: "replies",
    label: "Replies",
    diskKey: "replies",
    pattern: /\brepl(y|ies)\b|comment.*repl/i,
  },
  { id: "dms", label: "DMs", diskKey: "dms", pattern: /\bdms?\b|outreach|cold.?dm/i },
  { id: "email", label: "Email", pattern: /\bemail\b|inbox|newsletter|gmail/i },
  { id: "ig_comments", label: "IG comments", pattern: /ig.?comment|instagram.?comment/i },
  { id: "reddit", label: "Reddit", pattern: /\breddit\b/i },
  { id: "lead_hunt", label: "Lead hunt", pattern: /lead.?hunt|prospect|\bleads?\b/i },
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
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function TodayPanel({
  onOpenThread,
  previewDiskStats,
  previewThreads,
  initialExpanded = false,
}: {
  readonly onOpenThread?: (thread: {
    readonly environmentId: EnvironmentId;
    readonly id: ThreadId;
  }) => void;
  readonly previewDiskStats?: TodayDiskStatsResponse;
  readonly previewThreads?: ReadonlyArray<TodayThreadLike>;
  readonly initialExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const storeThreads = useThreadShells(previewThreads === undefined);
  const disk = useTodayDiskStats(previewDiskStats === undefined);

  const threads: ReadonlyArray<TodayThreadLike | EnvironmentThreadShell> =
    previewThreads ?? storeThreads;
  const diskStats = previewDiskStats ?? disk.data;
  const todayPkt = diskStats?.today ?? pktTodayDateString();

  const items = TODAY_JOBS.map((job) => {
    let latestThread: (TodayThreadLike | EnvironmentThreadShell) | null = null;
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

    const ran = threadRanToday || diskRanToday;
    const lastAt = Math.max(latestThreadMs, diskInfo?.lastAt ?? 0) || null;
    const countToday = diskInfo?.countToday ?? (threadRanToday ? 1 : 0);

    return {
      job,
      ran,
      countToday,
      lastAt,
      latestThread,
    };
  });

  const completedCount = items.filter((i) => i.ran).length;
  const totalCount = items.length;
  const pct = Math.round((completedCount / totalCount) * 100);

  return (
    <div
      data-custom-today-panel="true"
      className="t3c-sidebar-card mx-1.5 mb-2 rounded-[10px] text-xs"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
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
            {completedCount}/{totalCount}
          </span>
        </div>
        <div className="h-[2.5px] w-11 overflow-hidden rounded-full bg-white/[0.09]">
          <div
            className="h-full rounded-full bg-neutral-200/85 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </button>

      {expanded ? (
        <div className="border-t border-white/[0.06] px-1.5 py-1">
          {items.map(({ job, ran, countToday, lastAt, latestThread }) => (
            <button
              key={job.id}
              type="button"
              disabled={!latestThread || !onOpenThread}
              onClick={() => {
                if (latestThread && onOpenThread) {
                  onOpenThread({
                    environmentId: latestThread.environmentId,
                    id: latestThread.id,
                  });
                }
              }}
              className="flex w-full items-center justify-between gap-2 rounded-[7px] px-1.5 py-1 text-left text-[11px] transition-colors enabled:cursor-pointer enabled:hover:bg-white/[0.06] disabled:cursor-default"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={
                    ran
                      ? "size-[5px] shrink-0 rounded-full bg-neutral-200"
                      : "size-[5px] shrink-0 rounded-full border border-neutral-600"
                  }
                />
                <span
                  data-custom-privacy-redact="true"
                  className={ran ? "truncate text-neutral-200" : "truncate text-neutral-500"}
                >
                  {job.label}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[10px] text-neutral-500 tabular-nums">
                {countToday > 1
                  ? `${countToday}x`
                  : ran && lastAt
                    ? formatShortTime(lastAt) || "ran"
                    : "·"}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
