/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { compareSemverVersions, parseSemver } from "@t3tools/shared/semver";

import { useEffect } from "react";

import { APP_VERSION } from "~/branding";
import { openCommandPalette } from "~/commandPaletteBus";
import { Button } from "~/components/ui/button";
import { useHandleNewThread } from "~/hooks/useHandleNewThread";
import { useDesktopUpdateState } from "~/state/desktopUpdate";
import { useProjects } from "~/state/entities";
import { startCustomUiSync, useCustomUiSync, type CustomUiSyncStatus } from "./bridgeClient";
import { SyncIcon, Tip } from "./icons";

const REPO = "~/Desktop/html/t3code-custom";

/** True once T3 Code is newer than the release this frontend was built from. */
export function isCustomUiBehind(builtFor: string, installed: string | null | undefined): boolean {
  if (!installed || !parseSemver(installed) || !parseSemver(builtFor)) return false;
  return compareSemverVersions(installed, builtFor) > 0;
}

export function buildHooksPrompt(installed: string, skipped: ReadonlyArray<string>): string {
  return [
    `My custom T3 Code frontend is live on ${installed}, but these upstream hooks no longer applied, so their panels are hidden: ${skipped.join(", ")}.`,
    `The repo is ${REPO}. Rebase the custom-ui branch onto v${installed}, keep each hook in those files to a line or two that renders a component from apps/web/src/custom/slots.tsx, then run \`node scripts/sync-custom-ui.mjs --retry\`.`,
  ].join("\n");
}

export function buildUpdatePrompt(builtFor: string, installed: string, error?: string): string {
  return [
    `The automatic update of my custom T3 Code frontend from ${builtFor} to ${installed} failed.`,
    error ? `It said: ${error}` : null,
    `The repo is ${REPO}. The log is ~/.t3/custom-ui-sync.log, and the half-done work is in ~/.t3/custom-ui-build.`,
    "Fix the cause on the custom-ui branch, then run `node scripts/sync-custom-ui.mjs --retry` to rebase, test and publish.",
  ]
    .filter(Boolean)
    .join("\n");
}

const STEP_LABELS: Record<NonNullable<CustomUiSyncStatus["step"]>, string> = {
  rebase: "Rebasing onto the new release",
  overlay: "Adding the custom files to the new release",
  install: "Installing packages",
  checks: "Running the checks",
  build: "Building",
};

function shortVersion(version: string): string {
  return version.replace(/-nightly\.\d+\./, " build ");
}

function UpdateButton({
  installed,
  error,
  prompt,
}: {
  readonly installed: string;
  readonly error?: string | undefined;
  readonly prompt?: string;
}) {
  const { handleNewThread, defaultProjectRef } = useHandleNewThread();
  const repoProject = useProjects().find((project) =>
    project.workspaceRoot.toLowerCase().endsWith("t3code-custom"),
  );
  const projectRef = repoProject
    ? scopeProjectRef(repoProject.environmentId, repoProject.id)
    : defaultProjectRef;

  return (
    <Button
      variant="outline"
      size="xs"
      onClick={() => {
        if (!projectRef) {
          openCommandPalette({ open: "new-thread-in" });
          return;
        }
        void handleNewThread(projectRef, {
          prompt: prompt ?? buildUpdatePrompt(APP_VERSION, installed, error),
        });
      }}
    >
      Update
    </Button>
  );
}

let syncRequested = false;

export function CustomUiUpdateNotice() {
  const installed = useDesktopUpdateState()?.currentVersion;
  const behind = Boolean(installed && isCustomUiBehind(APP_VERSION, installed));
  const sync = useCustomUiSync();
  const status = sync.data;
  const failed = status?.state === "failed" && status.to === installed;

  // The scheduled task would get there within half an hour. This starts it right after an update.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the sync task outside the app once, when this window first sees it is behind
  useEffect(() => {
    if (!behind || syncRequested || !status || status.state === "running" || failed) return;
    syncRequested = true;
    void startCustomUiSync();
  }, [behind, status, failed]);

  const skipped = status?.state === "current" && status.version === installed ? status.skipped : [];
  if (installed && !behind && skipped && skipped.length > 0) {
    return (
      <Tip
        label={`These hooks didn't apply to this release, so their panels are hidden: ${skipped.join(", ")}`}
      >
        <div
          role="status"
          data-custom-ui-update="partial"
          className="flex h-7 items-center gap-2 ps-2 text-sm text-muted-foreground"
        >
          <SyncIcon className="shrink-0 text-warning-foreground" />
          <span className="min-w-0 flex-1 truncate">Some custom panels are off</span>
          <UpdateButton installed={installed} prompt={buildHooksPrompt(installed, skipped)} />
        </div>
      </Tip>
    );
  }

  if (!installed || !behind) return null;

  // Without the bridge nothing can update on its own, so offer the chat.
  if (failed || sync.offline) {
    const why = failed
      ? (status?.error ?? "The update failed.")
      : "The bridge is not running, so the custom UI can't update itself.";
    return (
      <Tip label={why}>
        <div
          role="status"
          data-custom-ui-update="failed"
          className="flex h-7 items-center gap-2 ps-2 text-sm text-foreground"
        >
          <SyncIcon className="shrink-0 text-warning-foreground" />
          <span className="min-w-0 flex-1 truncate">Custom UI update failed</span>
          <UpdateButton installed={installed} error={failed ? status?.error : why} />
        </div>
      </Tip>
    );
  }

  const step = status?.state === "running" && status.step ? STEP_LABELS[status.step] : "Starting";
  return (
    <Tip label={`${step} for ${shortVersion(installed)}. T3 Code reloads once when it's done.`}>
      <div
        role="status"
        data-custom-ui-update="running"
        className="flex h-7 items-center gap-2 ps-2 text-sm text-muted-foreground"
      >
        <SyncIcon className="shrink-0 animate-spin" />
        <span className="min-w-0 flex-1 truncate">Updating custom UI</span>
      </div>
    </Tip>
  );
}
