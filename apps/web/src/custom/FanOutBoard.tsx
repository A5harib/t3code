import { GitBranchIcon, LayersIcon, SparklesIcon, XIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { formatModelSlugName } from "@t3tools/shared/model";
import { useThreadShells } from "~/state/entities";
import { AccountDot } from "./SidebarThreadEnhancements";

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
  enabled = true,
): ReadonlyArray<EnvironmentThreadShell> {
  const shells = useThreadShells(enabled);
  if (!enabled) return [];
  return shells.filter(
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

export function FanOutHeaderPill({
  environmentId,
  threadId,
  previewChildren,
}: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly previewChildren?: ReadonlyArray<EnvironmentThreadShell>;
}) {
  const liveChildren = useChildThreads(environmentId, threadId, previewChildren === undefined);
  const children = previewChildren ?? liveChildren;
  const threadKey = `${environmentId}:${threadId}`;
  const isOpen = useFanOutBoardOpen(threadKey);

  if (children.length === 0) return null;

  const activeCount = children.filter((c) => formatLaneStatusLabel(c).tone === "working").length;

  return (
    <button
      type="button"
      onClick={() => toggleFanOutBoard(threadKey)}
      data-custom-fanout-pill="true"
      aria-expanded={isOpen}
      title="Toggle fan-out lanes grid"
      className={
        isOpen
          ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-blue-400/45 bg-blue-500/20 px-2.5 py-1 text-[11px] font-medium text-blue-200 tabular-nums transition-colors"
          : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-foreground/85 tabular-nums transition-colors hover:border-white/20 hover:bg-white/[0.08]"
      }
    >
      <LayersIcon className="size-3 text-blue-300" />
      <span>{children.length} lanes</span>
      {activeCount > 0 ? (
        <span className="rounded-full bg-blue-400/20 px-1.5 py-0.2 text-[10px] text-blue-200">
          {activeCount} live
        </span>
      ) : null}
    </button>
  );
}

export function FanOutBoardPanel({
  environmentId,
  threadId,
  onOpenThread,
  onCollectResults,
  previewChildren,
  forceOpen = false,
}: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly onOpenThread: (threadId: ThreadId) => void;
  readonly onCollectResults: (promptText: string) => void;
  readonly previewChildren?: ReadonlyArray<EnvironmentThreadShell>;
  readonly forceOpen?: boolean;
}) {
  const liveChildren = useChildThreads(environmentId, threadId, previewChildren === undefined);
  const children = previewChildren ?? liveChildren;
  const threadKey = `${environmentId}:${threadId}`;
  const isOpen = useFanOutBoardOpen(threadKey) || forceOpen;

  if (!isOpen || children.length === 0) return null;

  return (
    <section
      data-custom-fanout-board="true"
      className="mx-auto w-full max-w-(--chat-content-max-width) px-3 pb-2 pt-2 sm:px-5"
    >
      <div className="rounded-2xl border border-white/10 bg-[#0d0f16]/90 p-3 shadow-xl backdrop-blur-xl">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <GitBranchIcon className="size-3.5 text-blue-400" />
            <span>Fan-out lanes ({children.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCollectResults(buildCollectResultsPrompt(children))}
              data-custom-fanout-collect="true"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-blue-400/40 bg-blue-500/20 px-2.5 py-1 text-[11px] font-medium text-blue-100 transition-colors hover:bg-blue-500/30"
            >
              <SparklesIcon className="size-3" />
              Collect results
            </button>
            <button
              type="button"
              onClick={() => setFanOutBoardOpen(threadKey, false)}
              className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground"
              aria-label="Close fan-out lanes"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {children.map((child) => {
            const st = formatLaneStatusLabel(child);
            const instanceId = child.runtime?.providerInstanceId ?? child.modelSelection.instanceId;
            const modelName = formatModelSlugName(child.modelSelection.model);

            return (
              <button
                key={child.id}
                type="button"
                onClick={() => onOpenThread(child.id)}
                data-custom-privacy-redact="true"
                className="flex cursor-pointer flex-col gap-1.5 rounded-xl border border-white/8 bg-white/[0.03] p-2.5 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <AccountDot providerInstanceId={instanceId} />
                    <span className="truncate text-xs font-medium text-foreground">
                      {child.title}
                    </span>
                  </div>
                  <span
                    className={
                      st.tone === "working"
                        ? "shrink-0 rounded-full bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-300"
                        : st.tone === "done"
                          ? "shrink-0 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300"
                          : st.tone === "warn"
                            ? "shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                            : "shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                    }
                  >
                    {st.label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                  <span className="truncate">{modelName}</span>
                  {child.branch ? (
                    <span className="truncate opacity-75">{child.branch}</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
