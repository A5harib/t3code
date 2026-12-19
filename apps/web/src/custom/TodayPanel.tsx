/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { useState } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";

import { cn } from "~/lib/utils";
import { useVisibleThreadShells } from "~/state/entities";
import { useTodayDiskStats } from "./bridgeClient";
import {
  BriefcaseIcon,
  CameraIcon,
  CaretIcon,
  MailIcon,
  PenIcon,
  ReelIcon,
  ReplyIcon,
  RunIcon,
  SendIcon,
  TargetIcon,
  Tip,
  UpvoteIcon,
  type Icon,
} from "./icons";
import { formatSince } from "./timeLabels";

export interface TodayJobDef {
  readonly id: string;
  readonly label: string;
  readonly icon: Icon;
  readonly diskKey?: string;
  readonly pattern: RegExp;
  /** Prompt a fresh thread starts with when the job is launched from the panel. */
  readonly command?: string;
}

export const TODAY_JOBS: ReadonlyArray<TodayJobDef> = [
  {
    id: "reel",
    label: "Reel",
    icon: ReelIcon,
    diskKey: "reel",
    pattern: /\breel\b|blinked|ig-reel|moxel.*reel/i,
    command: "/reel",
  },
  {
    id: "replies",
    label: "Replies",
    icon: ReplyIcon,
    diskKey: "replies",
    pattern: /\brepl(y|ies)\b|comment.*repl/i,
    command: "/x-replies",
  },
  {
    id: "dms",
    label: "DMs",
    icon: SendIcon,
    diskKey: "dms",
    pattern: /\bdms?\b|outreach|cold.?dm/i,
  },
  { id: "email", label: "Email", icon: MailIcon, pattern: /\bemail\b|inbox|newsletter|gmail/i },
  {
    id: "ig_comments",
    label: "IG comments",
    icon: CameraIcon,
    pattern: /ig.?comment|instagram.?comment/i,
    command: "/ig-comments",
  },
  {
    id: "reddit",
    label: "Reddit",
    icon: UpvoteIcon,
    pattern: /\breddit\b/i,
    command: "/reddit-comments",
  },
  {
    id: "lead_hunt",
    label: "Lead hunt",
    icon: TargetIcon,
    pattern: /lead.?hunt|prospect|\bleads?\b/i,
    command: "/lead-hunt",
  },
  {
    id: "linkedin_posts",
    label: "LinkedIn posts",
    icon: PenIcon,
    diskKey: "linkedin_posts",
    pattern: /linkedin.?post|posts?\/log|slot\s*[ab]/i,
  },
  {
    id: "job_apps",
    label: "Job apps",
    icon: BriefcaseIcon,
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

/** Every thread update redraws the sidebar, so a title is matched against the jobs only once. */
const jobsByTitle = new Map<string, ReadonlyArray<string>>();

function jobIdsForTitle(title: string): ReadonlyArray<string> {
  let ids = jobsByTitle.get(title);
  if (ids === undefined) {
    if (jobsByTitle.size > 5_000) jobsByTitle.clear();
    ids = TODAY_JOBS.filter((job) => job.pattern.test(title)).map((job) => job.id);
    jobsByTitle.set(title, ids);
  }
  return ids;
}

const EXPANDED_KEY = "t3c.today.expanded";

function readExpanded(): boolean {
  try {
    return window.localStorage.getItem(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}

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
}: {
  readonly onOpenThread: (thread: {
    readonly environmentId: EnvironmentId;
    readonly id: ThreadId;
  }) => void;
  readonly onStartJob: (request: TodayStartRequest) => void;
}) {
  const [expanded, setExpandedState] = useState(readExpanded);
  const threads = useVisibleThreadShells();
  const disk = useTodayDiskStats().data;
  const today = disk?.today ?? pktTodayDateString();

  const setExpanded = (next: boolean) => {
    setExpandedState(next);
    try {
      window.localStorage.setItem(EXPANDED_KEY, next ? "1" : "0");
    } catch {
      // The toggle still works for this window.
    }
  };

  const latestByJob = new Map<string, { thread: EnvironmentThreadShell; at: number }>();
  for (const thread of threads) {
    for (const id of jobIdsForTitle(thread.title)) {
      const at = Date.parse(thread.updatedAt);
      if (at > (latestByJob.get(id)?.at ?? 0)) latestByJob.set(id, { thread, at });
    }
  }

  const items = TODAY_JOBS.map((job) => {
    const latest = latestByJob.get(job.id);
    const onDisk = job.diskKey ? disk?.jobs?.[job.diskKey] : undefined;
    const lastAt = Math.max(latest?.at ?? 0, onDisk?.lastAt ?? 0) || null;
    return {
      job,
      thread: latest?.thread ?? null,
      lastAt,
      ran: (onDisk?.countToday ?? 0) > 0 || isTimestampPktToday(lastAt, today),
    };
  });
  // What has waited longest comes first; what ran today drops to the end.
  const byDue = [...items].sort(
    (a, b) => Number(a.ran) - Number(b.ran) || (a.lastAt ?? 0) - (b.lastAt ?? 0),
  );
  const doneCount = items.filter((item) => item.ran).length;

  const open = (thread: EnvironmentThreadShell | null) => {
    if (thread) onOpenThread({ environmentId: thread.environmentId, id: thread.id });
  };
  const start = ({ job, thread }: (typeof items)[number]) => {
    if (!job.command) return;
    onStartJob({
      job,
      command: job.command,
      lastThread: thread
        ? { environmentId: thread.environmentId, projectId: thread.projectId }
        : null,
    });
  };

  return (
    <div data-custom-today-panel="true" className="mb-1.5 flex flex-col">
      <div className="flex h-7 items-center gap-0.5 px-1">
        {expanded ? (
          <span className="flex-1 ps-1 text-xs text-muted-foreground tabular-nums">
            {doneCount} of {items.length} ran today
          </span>
        ) : (
          <div className="flex min-w-0 flex-1 items-center justify-between">
            {items.map((item) => {
              const label = `${item.job.label}: ${item.ran ? "ran today" : item.lastAt ? `last ran ${formatSince(item.lastAt)} ago` : "no runs yet"}`;
              return (
                <Tip key={item.job.id} label={label} side="bottom">
                  <button
                    type="button"
                    aria-label={label}
                    onClick={() =>
                      item.ran || !item.job.command ? open(item.thread) : start(item)
                    }
                    className={cn(
                      "inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                      item.ran ? "text-muted-foreground/40" : "text-foreground",
                    )}
                  >
                    <item.job.icon />
                  </button>
                </Tip>
              );
            })}
          </div>
        )}
        <button
          type="button"
          data-custom-today-toggle="true"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse today's jobs" : "Show today's jobs"}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
        >
          <CaretIcon className={cn(expanded && "rotate-180")} />
        </button>
      </div>

      {expanded
        ? byDue.map((item) => (
            <div
              key={item.job.id}
              data-custom-today-job={item.job.id}
              className={cn(
                "flex h-7 items-center rounded-md transition-colors hover:bg-sidebar-row-hover",
                item.ran ? "text-muted-foreground/60" : "text-foreground",
              )}
            >
              <Tip
                label={item.thread ? `Open "${item.thread.title}"` : "No thread yet"}
                side="right"
              >
                <button
                  type="button"
                  disabled={item.thread === null}
                  onClick={() => open(item.thread)}
                  className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md ps-2 text-left text-sm enabled:cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                >
                  <item.job.icon className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.job.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatSince(item.lastAt)}
                  </span>
                </button>
              </Tip>
              {item.job.command ? (
                <Tip label={`Start ${item.job.command}`} side="right">
                  <button
                    type="button"
                    onClick={() => start(item)}
                    aria-label={`Start ${item.job.label}`}
                    className="mx-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                  >
                    <RunIcon className="size-3" />
                  </button>
                </Tip>
              ) : (
                <span className="mx-1 size-6 shrink-0" />
              )}
            </div>
          ))
        : null}
    </div>
  );
}
