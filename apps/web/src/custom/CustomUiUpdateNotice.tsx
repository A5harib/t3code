/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { compareSemverVersions, parseSemver } from "@t3tools/shared/semver";

import { APP_VERSION } from "~/branding";
import { openCommandPalette } from "~/commandPaletteBus";
import { Button } from "~/components/ui/button";
import { useHandleNewThread } from "~/hooks/useHandleNewThread";
import { useDesktopUpdateState } from "~/state/desktopUpdate";
import { useProjects } from "~/state/entities";
import { SyncIcon, Tip } from "./icons";

const REPO = "C:\\Users\\WorkHorizon\\Desktop\\html\\t3code-custom";

/** True once T3 Code is newer than the release this frontend was built from. */
export function isCustomUiBehind(builtFor: string, installed: string | null | undefined): boolean {
  if (!installed || !parseSemver(installed) || !parseSemver(builtFor)) return false;
  return compareSemverVersions(installed, builtFor) > 0;
}

export function buildUpdatePrompt(builtFor: string, installed: string): string {
  return [
    `Update my custom T3 Code frontend from ${builtFor} to ${installed}.`,
    `The repo is ${REPO}. Follow "After a T3 Code update" in its CUSTOM_UI.md.`,
    "Ask me before you publish, because publishing reloads T3 Code once.",
  ].join("\n");
}

function shortVersion(version: string): string {
  return version.replace(/-nightly\.\d+\./, " build ");
}

function UpdateButton({ installed }: { readonly installed: string }) {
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
        void handleNewThread(projectRef, { prompt: buildUpdatePrompt(APP_VERSION, installed) });
      }}
    >
      Update
    </Button>
  );
}

export function CustomUiUpdateNotice() {
  const installed = useDesktopUpdateState()?.currentVersion;
  if (!installed || !isCustomUiBehind(APP_VERSION, installed)) return null;

  return (
    <Tip
      label={`Custom UI is for ${shortVersion(APP_VERSION)}. T3 Code is on ${shortVersion(installed)}.`}
    >
      <div
        role="status"
        data-custom-ui-update="true"
        className="flex h-7 items-center gap-2 ps-2 text-sm text-foreground"
      >
        <SyncIcon className="shrink-0 text-warning-foreground" />
        <span className="min-w-0 flex-1 truncate">Custom UI is behind</span>
        <UpdateButton installed={installed} />
      </div>
    </Tip>
  );
}
