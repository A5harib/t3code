import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, MessageId, ProjectId, ThreadId } from "@t3tools/contracts";
import type { TimelineJumpRailItem } from "~/components/chat/timelineMinimapItems";
import { ACCOUNT_PALETTE, type AccountKey } from "./accountPalette";
import { useSurfState, type SurfStateResponse } from "./bridgeClient";
import { FanOutBoardPanel, FanOutHeaderPill, setFanOutBoardOpen } from "./FanOutBoard";
import { LimitsStrip } from "./LimitsStrip";
import { LinkTriageChips } from "./LinkTriageChips";
import { setPrivacyMode, usePrivacyMode } from "./privacyMode";
import { ProjectHeaderTicker } from "./ProjectHeaderTicker";
import { AccountDot, StallBadge } from "./SidebarThreadEnhancements";
import { SurfFooterPill } from "./SurfFooterPill";
import { SurfInlineDock } from "./SurfInlineDock";
import { TimelineJumpRail } from "./TimelineJumpRail";
import { TodayPanel, pktTodayDateString, type TodayThreadLike } from "./TodayPanel";

const ENV_ID = EnvironmentId.make("env-local");
const PARENT_ID = ThreadId.make("thread-parent");

function makeMockThread(
  id: string,
  title: string,
  instanceId: string,
  model: string,
  status: "idle" | "running",
  latestRunStatus: "completed" | "running" | null,
  minutesAgo: number,
): EnvironmentThreadShell {
  const iso = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  return {
    environmentId: ENV_ID,
    id: ThreadId.make(id),
    projectId: ProjectId.make("proj-1"),
    title,
    providerInstanceId: instanceId,
    modelSelection: { provider: "claudeAgent", instanceId, model },
    runtimeMode: "full-access",
    interactionMode: "default",
    branch: id.includes("worktree") ? `feat/${id}` : "main",
    worktreePath: null,
    pullRequests: [],
    linkedPullRequest: null,
    branchPullRequest: null,
    issues: [],
    lineage: {
      parentThreadId: PARENT_ID,
      relationshipToParent: "subagent",
    } as EnvironmentThreadShell["lineage"],
    forkedFrom: null,
    linkOrigin: null,
    delegatedFrom: null,
    handoff: null,
    workflowRun: null,
    activeProviderThreadId: null,
    latestRun: latestRunStatus
      ? {
          runId: `${id}-run` as never,
          status: latestRunStatus as never,
          requestedAt: iso,
          startedAt: iso,
          completedAt: latestRunStatus === "completed" ? iso : null,
          assistantMessageId: null,
        }
      : null,
    runtime: {
      status,
      activeRunId: status === "running" ? (`${id}-run` as never) : null,
      activityStartedAt: iso,
      providerInstanceId: instanceId,
      providerName: null,
      lastError: null,
      lastErrorClass: null,
      lastErrorCode: null,
      usageLimitResetAt: null,
      updatedAt: iso,
    },
    blockedOnThreadWait: false,
    latestUserMessageAt: iso,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingUserInputAt: null,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    hasActionableProposedPlan: false,
    pendingBackgroundTasks: [],
    runningSubagentCount: 0,
    providerInstanceHistory: [instanceId],
    goal: null,
    itemCount: 8,
    visibleItemCount: 8,
    createdAt: iso,
    updatedAt: iso,
    archivedAt: null,
    settledOverride: null,
    settledAt: null,
    unsettledAt: null,
    snoozedUntil: null,
    snoozedAt: null,
    pinnedAt: null,
    pinOrderKey: null,
    activeOrderKey: null,
    pullRequestDismissedAt: undefined,
    opens: null,
    titleRegeneration: null,
    deletedAt: null,
    source: {} as never,
  } as unknown as EnvironmentThreadShell;
}

const SHOWCASE_THREADS: ReadonlyArray<{
  readonly id: string;
  readonly title: string;
  readonly project: string;
  readonly instanceId: string;
  readonly statusLabel?: string;
  readonly statusColor?: string;
  readonly stallMinutes?: number;
  readonly time: string;
}> = [
  {
    id: "t1",
    title: "LinkedIn Slot A store post + comments",
    project: "ashariblinkedin",
    instanceId: "claudeAgent",
    statusLabel: "Working",
    statusColor: "text-sky-300",
    stallMinutes: 14,
    time: "14m",
  },
  {
    id: "t2",
    title: "Moxel reel hook skip-rate audit",
    project: "five-times",
    instanceId: "claudeAgent_personal",
    statusLabel: "Working",
    statusColor: "text-sky-300",
    time: "2m",
  },
  {
    id: "t3",
    title: "IG DM outreach + client follow-ups",
    project: "outreach",
    instanceId: "claudeAgent_claudia",
    statusLabel: "Done",
    statusColor: "text-emerald-300",
    time: "28m",
  },
  {
    id: "t4",
    title: "Custom UI component architecture",
    project: "t3code",
    instanceId: "antigravity",
    time: "1h",
  },
  {
    id: "t5",
    title: "Inbox email triage & lead scoring",
    project: "ops",
    instanceId: "opencode",
    statusLabel: "Done",
    statusColor: "text-emerald-300",
    time: "3h",
  },
];

const SHOWCASE_TODAY_THREADS: ReadonlyArray<TodayThreadLike> = [
  {
    environmentId: ENV_ID,
    id: ThreadId.make("td-1"),
    title: "Moxel daily reel stats",
    updatedAt: new Date().toISOString(),
  },
  {
    environmentId: ENV_ID,
    id: ThreadId.make("td-2"),
    title: "LinkedIn DMs & outreach",
    updatedAt: new Date().toISOString(),
  },
  {
    environmentId: ENV_ID,
    id: ThreadId.make("td-3"),
    title: "Inbox email triage",
    updatedAt: new Date().toISOString(),
  },
  {
    environmentId: ENV_ID,
    id: ThreadId.make("td-4"),
    title: "IG comments batch reply",
    updatedAt: new Date().toISOString(),
  },
  {
    environmentId: ENV_ID,
    id: ThreadId.make("td-5"),
    title: "LinkedIn Slot A post",
    updatedAt: new Date().toISOString(),
  },
];

const SHOWCASE_CHILDREN: ReadonlyArray<EnvironmentThreadShell> = [
  makeMockThread(
    "lane-1",
    "Bridge API & file watchers",
    "claudeAgent",
    "claude-sonnet-4-6",
    "running",
    "running",
    2,
  ),
  makeMockThread(
    "lane-2",
    "Surf gate card & live iframe",
    "claudeAgent_personal",
    "claude-opus-4-6",
    "idle",
    "completed",
    8,
  ),
  makeMockThread(
    "lane-3",
    "t3-lifted CSS tint & privacy",
    "claudeAgent_claudia",
    "claude-sonnet-4-6",
    "idle",
    "completed",
    15,
  ),
  makeMockThread(
    "lane-4",
    "Right-edge jump rail ticks",
    "antigravity",
    "gemini-3.1-pro",
    "idle",
    null,
    22,
  ),
];

const SHOWCASE_JUMP_ITEMS: ReadonlyArray<TimelineJumpRailItem> = [
  { id: "j1", rowIndex: 0, kind: "user", preview: "Inspect custom UI layout in t3code" },
  { id: "j2", rowIndex: 3, kind: "media", preview: "Uploaded design reference.png" },
  {
    id: "j3",
    rowIndex: 6,
    kind: "assistant_final",
    preview: "Mapped 14 hooks cleanly to existing slots",
  },
  { id: "j4", rowIndex: 9, kind: "user", preview: "Check Surf gate preview & TTL countdown" },
  { id: "j5", rowIndex: 12, kind: "media", preview: "HTML preview: Live handoff dock" },
  {
    id: "j6",
    rowIndex: 15,
    kind: "assistant_final",
    preview: "Verified bridge security and pin handling",
  },
  { id: "j7", rowIndex: 19, kind: "user", preview: "Build production apps/web/dist bundle" },
  { id: "j8", rowIndex: 23, kind: "media", preview: "2 viewed screenshots from headless Chrome" },
  {
    id: "j9",
    rowIndex: 28,
    kind: "assistant_final",
    preview: "Build clean, zero warnings, ready for push",
  },
];

function getQueryParam(key: string): string | null {
  const fromSearch = new URLSearchParams(window.location.search).get(key);
  if (fromSearch) return fromSearch;
  const hash = window.location.hash;
  const qIndex = hash.indexOf("?");
  if (qIndex === -1) return null;
  const params = new URLSearchParams(hash.slice(qIndex + 1));
  return params.get(key);
}

function SidebarRowSample({
  row,
  active,
}: {
  readonly row: (typeof SHOWCASE_THREADS)[number];
  readonly active: boolean;
}) {
  return (
    <div data-thread-item="true" className="px-1.5 py-0.5">
      <div
        data-sidebar-row={row.id}
        data-custom-stalled={row.stallMinutes ? "true" : undefined}
        aria-current={active ? "page" : undefined}
        className={
          active
            ? "flex items-center gap-2 rounded-[9px] bg-white/[0.09] px-2.5 py-1.5 text-xs shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
            : "flex items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-xs hover:bg-white/[0.05]"
        }
      >
        <span
          data-slot="project-monogram"
          className="inline-flex size-4 shrink-0 items-center justify-center rounded bg-white/10 text-[9px] font-semibold text-foreground/80"
        >
          {row.project[0]?.toUpperCase()}
        </span>
        <AccountDot providerInstanceId={row.instanceId} />
        <span className="truncate flex-1 font-medium text-foreground/95">{row.title}</span>
        {row.stallMinutes ? <StallBadge minutes={row.stallMinutes} /> : null}
        {row.statusLabel ? (
          <span
            className={`shrink-0 text-[11px] font-medium ${row.statusColor || "text-muted-foreground"}`}
          >
            {row.statusLabel}
          </span>
        ) : (
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
            {row.time}
          </span>
        )}
      </div>
    </div>
  );
}

function ShowcaseApp() {
  const [view, setView] = useState(() => getQueryParam("view") || "1");
  const mockOrigin = window.location.origin;
  const [composerText, setComposerText] = useState(
    "https://x.com/jullerino/status/1899999999999999 check if useful",
  );
  const [tintAccount, setTintAccount] = useState<AccountKey>("work");
  const liveSurf = useSurfState(true);
  const privacy = usePrivacyMode();

  useEffect(() => {
    const syncView = () => setView(getQueryParam("view") || "1");
    window.addEventListener("hashchange", syncView);
    return () => window.removeEventListener("hashchange", syncView);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    setPrivacyMode(view === "5" ? "on" : "off");
    setFanOutBoardOpen(`${ENV_ID}:${PARENT_ID}`, true);
  }, [view]);

  const baseSurf = liveSurf.data ?? {
    available: true,
    currentProfile: "hilcrest",
    profiles: ["default", "a5harib", "hilcrest", "moxel", "personal"],
    activeDaemonProfiles: ["hilcrest"],
    daemonRunning: true,
    agents: [
      {
        id: "linkedin-slot-a",
        profile: "hilcrest",
        state: "running (2m)",
        tabCount: 3,
        url: "https://www.linkedin.com/feed/",
        running: true,
      },
    ],
    totalTabs: 3,
    cooldowns: [
      {
        profile: "hilcrest",
        domain: "indeed.com",
        until: Date.now() + 6 * 60_000,
        remainingMs: 6 * 60_000,
        agent: "job-apply-1",
        kind: "rate-limit",
        reason: "Cloudflare cooldown active",
      },
    ],
    viewers: [],
    gates: [],
  };

  const mergedSurfWithCooldown: SurfStateResponse = {
    ...baseSurf,
    daemonRunning: baseSurf.daemonRunning || true,
    totalTabs: baseSurf.totalTabs || 3,
    cooldowns:
      baseSurf.cooldowns.length > 0
        ? baseSurf.cooldowns
        : [
            {
              profile: baseSurf.currentProfile || "hilcrest",
              domain: "indeed.com",
              until: Date.now() + 6 * 60_000,
              remainingMs: 6 * 60_000,
              agent: "job-apply-1",
              kind: "rate-limit",
              reason: "Cloudflare cooldown active",
            },
          ],
    agents:
      baseSurf.agents.length > 0
        ? baseSurf.agents
        : [
            {
              id: "linkedin-slot-a",
              profile: baseSurf.currentProfile || "hilcrest",
              state: "running (2m)",
              tabCount: 3,
              url: "https://www.linkedin.com/feed/",
              running: true,
            },
          ],
  };

  const dockPreviewSurf: SurfStateResponse = {
    ...mergedSurfWithCooldown,
    viewers: [
      {
        profile: "hilcrest",
        url: `${mockOrigin}/__mock-handoff.html`,
        origin: mockOrigin,
        msg: "Complete email OTP verification, then close or click Done",
        agent: "job-apply-1",
        mode: "url",
        t: Date.now(),
      },
    ],
    gates: [
      {
        id: "gate_a91f3b",
        profile: "hilcrest",
        level: "confirm",
        status: "pending",
        cmd: "click",
        target: "@e14",
        targetText: "Submit application",
        note: "Confirm submitting seniority form to Senior Engineer role",
        url: "https://www.linkedin.com/jobs/view/4129883100/",
        title: "Senior Full-Stack Engineer Application",
        formSummary: [
          { label: "Full name", value: "Asharib", redacted: false },
          { label: "Email", value: "a***@gmail.com", redacted: true },
          { label: "Resume", value: "Asharib_CV_2026.pdf", redacted: false },
        ],
        agent: "job-apply-1",
        createdAt: Date.now() - 12_000,
        expiresAt: Date.now() + 95_000,
        hasPreview: true,
        previewSrc: `${mockOrigin}/__mock-gate.png`,
      },
      {
        id: "gate_h44e20",
        profile: "moxel",
        level: "human",
        status: "pending",
        cmd: "fill+submit",
        target: "@e22",
        targetText: "Publish Scheduled Post",
        note: "Human approval required for outbound public post",
        url: "https://www.linkedin.com/feed/",
        title: "Publish post",
        formSummary: [{ label: "Audience", value: "Anyone", redacted: false }],
        agent: "linkedin-slot-a",
        createdAt: Date.now() - 8_000,
        expiresAt: Date.now() + 180_000,
        hasPreview: false,
      },
    ],
  };

  const approvalUrls = new Map<string, string>([
    ["gate_h44e20", "http://127.0.0.1:52190/approve/gate_h44e20?n=demo91c4"],
  ]);

  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[#05060a] text-[#f5f5f5]"
      style={{
        backgroundImage:
          "radial-gradient(60% 50% at 15% 0%, rgba(52,107,241,0.16), transparent 70%), radial-gradient(50% 45% at 88% 10%, rgba(168,85,247,0.12), transparent 70%)",
      }}
    >
      {/* Left Sidebar (Live bridge data for Limits, Surf, Today + Stall/Account rows) */}
      <aside
        data-slot="sidebar-inner"
        className="flex h-full w-[310px] shrink-0 flex-col border-r border-white/10 bg-[#07080c]/90 p-2"
      >
        <div className="mb-2 flex items-center justify-between px-2 py-1 text-xs font-semibold text-foreground/90">
          <span>T3 Code Nightly</span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-muted-foreground">
            Privacy: {privacy.toUpperCase()}
          </span>
        </div>

        <TodayPanel
          initialExpanded={view === "1"}
          previewThreads={SHOWCASE_TODAY_THREADS}
          onOpenThread={() => undefined}
        />

        <div className="px-2 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
          Threads
        </div>
        <div className="flex-1 overflow-y-auto">
          {SHOWCASE_THREADS.map((row, idx) => (
            <SidebarRowSample key={row.id} row={row} active={idx === 0} />
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-2">
          <SurfFooterPill previewState={mergedSurfWithCooldown} initialOpen={view === "1"} />
          <LimitsStrip />
        </div>
      </aside>

      {/* Main Conversation Column */}
      <main
        data-chat-column="true"
        data-workspace-area="conversation"
        className="relative flex min-w-0 flex-1 flex-col"
      >
        {/* Chat Header */}
        <header
          data-chat-header="true"
          className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0a0a0e]/70 px-5 backdrop-blur-xl"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              data-slot="project-monogram"
              className="inline-flex size-5 items-center justify-center rounded bg-blue-500/20 text-[11px] font-semibold text-blue-300"
            >
              A
            </span>
            <span
              data-custom-privacy-redact="true"
              className="truncate text-xs text-muted-foreground"
            >
              {view === "4" ? "ashariblinkedin" : "t3code-custom"}
            </span>
            <span data-custom-privacy-redact="true" className="text-white/25">
              /
            </span>
            <h2 className="truncate text-sm font-medium text-foreground">
              {view === "4"
                ? "Daily LinkedIn & Moxel Automation Coordinator"
                : view === "3"
                  ? "Job App + Surf Inline Approval Flow"
                  : view === "2"
                    ? "Deep Implementation Thread (248 turns)"
                    : "Custom UI Bridge & Privacy Inspection"}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ProjectHeaderTicker
              projectName={view === "4" ? "ashariblinkedin" : "ashariblinkedin"}
            />
            <FanOutHeaderPill
              environmentId={ENV_ID}
              threadId={PARENT_ID}
              previewChildren={SHOWCASE_CHILDREN}
            />
          </div>
        </header>

        {/* View 4 includes both Project Tickers and Expanded Fan-out Board */}
        {view === "4" ? (
          <div className="space-y-2 border-b border-white/8 bg-white/[0.015] py-2">
            <div className="mx-auto flex w-full max-w-(--chat-content-max-width) items-center justify-between px-5 text-xs">
              <span className="text-muted-foreground">five-times / moxel active header state:</span>
              <ProjectHeaderTicker projectName="five-times" />
            </div>
            <FanOutBoardPanel
              environmentId={ENV_ID}
              threadId={PARENT_ID}
              previewChildren={SHOWCASE_CHILDREN}
              forceOpen
              onOpenThread={() => undefined}
              onCollectResults={(txt) => setComposerText(txt)}
            />
          </div>
        ) : null}

        {/* Messages Area */}
        <div className="relative min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <div className="mx-auto flex max-w-(--chat-content-max-width) flex-col gap-3">
            {view !== "3" ? (
              <div className="ml-auto max-w-[80%] rounded-2xl border border-white/12 bg-white/[0.06] px-4 py-2.5 text-sm text-foreground">
                Check if `custom-ui-bridge.mjs` is serving live Limits, Surf state, LinkedIn quota,
                Moxel skip rate, and `Alt+Shift+P` privacy toggle.
              </div>
            ) : null}
            <div className="max-w-[85%] space-y-2 text-sm text-foreground/90">
              <p>
                Bridge listening on <code className="text-blue-300">127.0.0.1:47391</code>. All 5
                account border tints, triage chips, inline Surf handoff/gates, and jump rail markers
                are active.
              </p>
              {view === "2" ? (
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {(Object.keys(ACCOUNT_PALETTE) as AccountKey[]).map((key) => {
                    const m = ACCOUNT_PALETTE[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTintAccount(key)}
                        className="cursor-pointer rounded-xl border bg-[#0e1017]/80 px-2.5 py-2 text-left text-xs transition-all"
                        style={{
                          borderColor: tintAccount === key ? m.color : m.tintBorder,
                          boxShadow:
                            tintAccount === key
                              ? `0 0 0 2px ${m.tintGlow}`
                              : `0 0 0 1px ${m.tintGlow}`,
                        }}
                      >
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: m.color }}
                          />
                          {m.label}
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">Border tint</div>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <TimelineJumpRail
            items={SHOWCASE_JUMP_ITEMS}
            activeRowIndex={6}
            forceShow
            onSelect={() => undefined}
          />
        </div>

        {/* Bottom Dock + Account-Tinted Composer */}
        <div className="mx-auto w-full max-w-(--chat-content-max-width) px-5 pb-5">
          {view === "3" ? (
            <SurfInlineDock previewState={dockPreviewSurf} detectedApprovalUrls={approvalUrls} />
          ) : null}

          <div data-slot="composer-shell" className="relative w-full rounded-2xl">
            <div data-slot="composer-host" className="relative rounded-2xl">
              <div
                data-chat-composer-main-surface="true"
                data-custom-account-tint={tintAccount}
                className="rounded-2xl bg-[#10121b]/85 p-3.5"
              >
                <LinkTriageChips
                  prompt={composerText}
                  onApplyPrompt={(next) => setComposerText(next)}
                />
                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  rows={2}
                  aria-label="Composer showcase preview"
                  className="w-full resize-none bg-transparent text-sm text-foreground outline-none"
                />
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Active account tint:{" "}
                    <strong className="text-foreground">
                      {ACCOUNT_PALETTE[tintAccount].label}
                    </strong>
                  </span>
                  <span>Today PKT {pktTodayDateString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function mountCustomShowcase(): void {
  const rootEl = document.getElementById("root");
  if (!rootEl) return;
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <ShowcaseApp />
    </React.StrictMode>,
  );
}
