/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { XIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { formatModelSlugName } from "@t3tools/shared/model";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { useVisibleThreadShells } from "~/state/entities";
import { AlertIcon, ClockIcon, CollectIcon, DoneIcon, DotsIcon, LanesIcon, Tip } from "./icons";

const openBoardKeys = new Set<string>();
const boardListeners = new Set<() => void>();

function notifyBoardListeners(): void {
  for (const listener of boardListeners) {
    listener();
  }
}

export function setFanOutBoardOpen(threadKey: string, open: boolean): void {
  const has = openBoardKeys.has(threadKey);
  if (has === open) return;
  if (open) openBoardKeys.add(threadKey);
  else openBoardKeys.delete(threadKey);
  notifyBoardListeners();
}

export function toggleFanOutBoard(threadKey: string): void {
  setFanOutBoardOpen(threadKey, !openBoardKeys.has(threadKey));
}

export function useFanOutBoardOpen(threadKey: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      boardListeners.add(listener);
      return () => {
        boardListeners.delete(listener);
      };
    },
    () => openBoardKeys.has(threadKey),
    () => false,
  );
}

export function useChildThreads(
  environmentId: EnvironmentId,
  parentThreadId: ThreadId,
): ReadonlyArray<EnvironmentThreadShell> {
  return useVisibleThreadShells().filter(
    (thread) =>
      thread.environmentId === environmentId &&
      thread.id !== parentThreadId &&
      thread.deletedAt === null &&
      thread.archivedAt === null &&
      (thread.lineage?.parentThreadId === parentThreadId ||
        thread.delegatedFrom?.threadId === parentThreadId),
  );
}

export function formatLaneStatusLabel(thread: EnvironmentThreadShell): {
  readonly label: string;
  readonly tone: "working" | "done" | "warn" | "idle";
} {
  const status = resolveThreadListRowStatus({
    ...thread,
    lastVisitedAt: thread.lastVisitedAt ?? null,
  });
  if (status === "preparing" || status === "working") {
    return { label: "Working", tone: "working" };
  }
  if (status === "failed" || status === "limited") {
    return { label: status === "failed" ? "Failed" : "Limited", tone: "warn" };
  }
  if (status === "approval" || status === "input") {
    return { label: status === "approval" ? "Approval" : "Input", tone: "warn" };
  }
  if (thread.latestRun?.status === "completed") {
    return { label: "Done", tone: "done" };
  }
  return { label: "Waiting", tone: "idle" };
}

export function buildCollectResultsPrompt(children: ReadonlyArray<EnvironmentThreadShell>): string {
  const lines = children.map((child) => {
    const status = formatLaneStatusLabel(child).label;
    const model = formatModelSlugName(child.modelSelection.model);
    const title = child.title.replaceAll("[", "").replaceAll("]", "");
    return `- [${title}](t3-thread://${child.environmentId}/${child.id}) (${model}, ${status})`;
  });

  return [
    "Review and synthesize the outputs across these child lanes:",
    ...lines,
    "",
    "Summarize key findings, resolve any disagreements between lanes, and recommend concrete next actions.",
  ].join("\n");
}

const TONE_CLASS_NAME: Record<ReturnType<typeof formatLaneStatusLabel>["tone"], string> = {
  working: "text-foreground",
  done: "text-success-foreground",
  warn: "text-warning-foreground",
  idle: "text-muted-foreground",
};

const TONE_ICON: Record<ReturnType<typeof formatLaneStatusLabel>["tone"], typeof DoneIcon> = {
  working: DotsIcon,
  done: DoneIcon,
  warn: AlertIcon,
  idle: ClockIcon,
};

export function FanOutHeaderPill({
  environmentId,
  threadId,
}: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const children = useChildThreads(environmentId, threadId);
  const threadKey = `${environmentId}:${threadId}`;
  const isOpen = useFanOutBoardOpen(threadKey);

  if (children.length === 0) return null;

  const working = children.filter((c) => formatLaneStatusLabel(c).tone === "working").length;
  const label = `${children.length} child ${children.length === 1 ? "thread" : "threads"}, ${working} working`;

  return (
    <Tip label={label} side="bottom">
      <Button
        variant="ghost-muted"
        size="xs"
        onClick={() => toggleFanOutBoard(threadKey)}
        data-custom-fanout-pill="true"
        data-pressed={isOpen ? "" : undefined}
        aria-expanded={isOpen}
        aria-label={label}
      >
        <LanesIcon />
        <span className="tabular-nums">
          {working > 0 ? `${working}/${children.length}` : children.length}
        </span>
      </Button>
    </Tip>
  );
}

export function FanOutBoardPanel(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly onOpenThread: (threadId: ThreadId) => void;
  readonly onCollectResults: (promptText: string) => void;
}) {
  // Reading every thread is left to the open board, so a closed one costs nothing.
  const isOpen = useFanOutBoardOpen(`${props.environmentId}:${props.threadId}`);
  return isOpen ? <FanOutBoard {...props} /> : null;
}

function FanOutBoard({
  environmentId,
  threadId,
  onOpenThread,
  onCollectResults,
}: Parameters<typeof FanOutBoardPanel>[0]) {
  const children = useChildThreads(environmentId, threadId);
  if (children.length === 0) return null;

  return (
    <section
      data-custom-fanout-board="true"
      className="flex w-full items-start gap-1 px-3 pb-2 sm:px-5"
    >
      <div className="-ml-2 flex max-h-32 min-w-0 flex-1 flex-wrap gap-x-1 overflow-y-auto">
        {children.map((child) => {
          const status = formatLaneStatusLabel(child);
          const StatusIcon = TONE_ICON[status.tone];
          return (
            <Tip
              key={child.id}
              side="bottom"
              label={`${status.label}, ${formatModelSlugName(child.modelSelection.model)}`}
            >
              <button
                type="button"
                onClick={() => onOpenThread(child.id)}
                className="flex h-7 max-w-64 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
              >
                <StatusIcon className={cn("size-3.5 shrink-0", TONE_CLASS_NAME[status.tone])} />
                <span className="sr-only">{status.label}</span>
                <span
                  data-custom-privacy-redact="true"
                  className="min-w-0 truncate text-foreground"
                >
                  {child.title}
                </span>
              </button>
            </Tip>
          );
        })}
      </div>
      <Tip label="Ask this thread to sum up every child" side="bottom">
        <Button
          variant="ghost-muted"
          size="icon-xs"
          data-custom-fanout-collect="true"
          aria-label="Ask this thread to sum up every child"
          onClick={() => onCollectResults(buildCollectResultsPrompt(children))}
        >
          <CollectIcon />
        </Button>
      </Tip>
      <Button
        variant="ghost-muted"
        size="icon-xs"
        aria-label="Close"
        onClick={() => setFanOutBoardOpen(`${environmentId}:${threadId}`, false)}
      >
        <XIcon />
      </Button>
    </section>
  );
}
