// Every place the custom UI hooks into an upstream file renders one of these. Each takes only a
// few plain props and does its own wiring, so a hook stays one or two lines in the upstream file.
// The less upstream code a hook names, the less a T3 Code update can break it.
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useRouter } from "@tanstack/react-router";
import { Component, type ComponentProps, type ReactNode, type RefObject } from "react";

import { openCommandPalette } from "~/commandPaletteBus";
import { useHandleNewThread } from "~/hooks/useHandleNewThread";

import { CustomUiUpdateNotice } from "./CustomUiUpdateNotice";
import { FanOutBoardPanel, FanOutHeaderPill } from "./FanOutBoard";
import { LimitsStrip } from "./LimitsStrip";
import { LinkTriageChips } from "./LinkTriageChips";
import { QuickModelPresets, type QuickModelPresetsProps } from "./QuickModelPresets";
import { StarDrift } from "./StarDrift";
import { SurfInlineDock } from "./SurfInlineDock";
import { ProjectHeaderTicker } from "./ProjectHeaderTicker";
import { computeStallMinutes, StallBadge, useMinuteTick } from "./SidebarThreadEnhancements";
import { SurfFooterPill } from "./SurfFooterPill";
import { ThreadLimits } from "./ThreadLimits";
import { TodayPanel } from "./TodayPanel";

/** A custom panel that throws hides itself instead of taking the upstream screen down with it. */
export class CustomSlot extends Component<{ readonly children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn("[custom-ui] a panel failed and is hidden", error);
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function useOpenThread() {
  const router = useRouter();
  return (thread: { readonly environmentId: EnvironmentId; readonly id: ThreadId }) =>
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: thread.environmentId, threadId: thread.id },
    } as never);
}

/** Sets the composer text. Uses the composer's handle when it has one, else types into it. */
export function fillComposer(
  text: string,
  composer?: { readonly replacePrompt?: (text: string) => void } | null,
): void {
  if (composer?.replacePrompt) {
    composer.replacePrompt(text);
    return;
  }
  const editor = document.querySelector<HTMLElement>(
    '[data-testid="composer-editor"], [contenteditable="true"][role="textbox"], [contenteditable="true"]',
  );
  if (!editor) return;
  editor.focus();
  document.execCommand("selectAll");
  document.execCommand("insertText", false, text);
}

export function SidebarFooterSlot() {
  return (
    <CustomSlot>
      <CustomUiUpdateNotice />
      <SurfFooterPill />
      <LimitsStrip />
    </CustomSlot>
  );
}

function SidebarToday() {
  const openThread = useOpenThread();
  const { handleNewThread, defaultProjectRef } = useHandleNewThread();
  return (
    <TodayPanel
      onOpenThread={openThread}
      onStartJob={({ command, lastThread }) => {
        const projectRef =
          lastThread?.projectId !== undefined
            ? scopeProjectRef(lastThread.environmentId, lastThread.projectId)
            : defaultProjectRef;
        if (!projectRef) {
          openCommandPalette({ open: "new-thread-in" });
          return;
        }
        void handleNewThread(projectRef, { prompt: command });
      }}
    />
  );
}

export function SidebarTodaySlot({ hidden }: { readonly hidden?: boolean }) {
  if (hidden) return null;
  return (
    <CustomSlot>
      <SidebarToday />
    </CustomSlot>
  );
}

type ActivityThread = Parameters<typeof resolveThreadActivityTimestamp>[0];

function ThreadStall({ thread, status }: { readonly thread: unknown; readonly status: unknown }) {
  const working = status === "preparing" || status === "working";
  const now = useMinuteTick(working);
  const iso = working ? resolveThreadActivityTimestamp(thread as ActivityThread) : null;
  const ms = iso ? Date.parse(iso) : null;
  const minutes = computeStallMinutes(working, ms !== null && Number.isFinite(ms) ? ms : null, now);
  return minutes === null ? null : <StallBadge minutes={minutes} />;
}

/** Clock badge on a running thread row that has been quiet for 5 minutes. */
export function ThreadStallSlot(props: { readonly thread: unknown; readonly status: unknown }) {
  return (
    <CustomSlot>
      <ThreadStall {...props} />
    </CustomSlot>
  );
}

export function ChatHeaderSlot(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly projectName?: string | null | undefined;
  readonly workspaceRoot?: string | null | undefined;
}) {
  return (
    <CustomSlot>
      <ProjectHeaderTicker
        projectName={props.projectName ?? null}
        workspaceRoot={props.workspaceRoot ?? null}
      />
      <FanOutHeaderPill environmentId={props.environmentId} threadId={props.threadId} />
    </CustomSlot>
  );
}

function FanOutBoard(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly composerRef?: RefObject<{ readonly replacePrompt?: (text: string) => void } | null>;
}) {
  const openThread = useOpenThread();
  return (
    <FanOutBoardPanel
      environmentId={props.environmentId}
      threadId={props.threadId}
      onOpenThread={(id) => openThread({ environmentId: props.environmentId, id })}
      onCollectResults={(text) => fillComposer(text, props.composerRef?.current)}
    />
  );
}

export function FanOutBoardSlot(props: Parameters<typeof FanOutBoard>[0]) {
  return (
    <CustomSlot>
      <FanOutBoard {...props} />
    </CustomSlot>
  );
}

/** Session and weekly limits as plain bars in the thread details card, instead of a dropdown. */
export function ThreadLimitsSlot(props: ComponentProps<typeof ThreadLimits>) {
  return (
    <CustomSlot>
      <ThreadLimits {...props} />
    </CustomSlot>
  );
}

export function StarDriftSlot() {
  return (
    <CustomSlot>
      <StarDrift />
    </CustomSlot>
  );
}

/** Surf live view and approval cards above the composer. */
export function SurfDockSlot(props: {
  readonly messages: ReadonlyArray<{ readonly text: string }>;
}) {
  return (
    <CustomSlot>
      <SurfInlineDock messages={props.messages} />
    </CustomSlot>
  );
}

/** Quick prompts when the composer text has an X or GitHub link. */
export function LinkTriageSlot(props: {
  readonly prompt: string;
  readonly hidden?: boolean;
  readonly onApplyPrompt: (text: string) => void;
}) {
  if (props.hidden) return null;
  return (
    <CustomSlot>
      <LinkTriageChips prompt={props.prompt} onApplyPrompt={props.onApplyPrompt} />
    </CustomSlot>
  );
}

/** Fast and Heavy model quick-switcher pills and preset popover beside the model picker. */
export function ModelPresetsSlot(props: QuickModelPresetsProps) {
  return (
    <CustomSlot>
      <QuickModelPresets {...props} />
    </CustomSlot>
  );
}
