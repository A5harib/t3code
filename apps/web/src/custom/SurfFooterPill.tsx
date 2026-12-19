/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { useState } from "react";

import {
  Menu,
  MenuGroup,
  MenuItem,
  MenuItemLabel,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/menu";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { cn } from "~/lib/utils";
import {
  runSurfAction,
  useSurfState,
  type SurfProfileInfo,
  type SurfStateResponse,
} from "./bridgeClient";
import {
  AgentIcon,
  CaretIcon,
  CooldownIcon,
  EyeIcon,
  EyeOffIcon,
  HideWindowIcon,
  StopIcon,
  SurfIcon,
  SyncIcon,
  Tip,
} from "./icons";
import { togglePrivacyMode, usePrivacyMode } from "./privacyMode";
import { useMinuteTick } from "./SidebarThreadEnhancements";
import { formatSince } from "./timeLabels";

const LAST_PROFILE_KEY = "t3c.surf.profile";

function readLastProfile(): string | null {
  try {
    return window.localStorage.getItem(LAST_PROFILE_KEY);
  } catch {
    return null;
  }
}

/** The button reopens your last pick; before any pick, or once it is deleted, the most used. */
export function resolveSurfProfile(
  profiles: ReadonlyArray<SurfProfileInfo>,
  lastPicked: string | null,
): string | null {
  if (lastPicked !== null && profiles.some((profile) => profile.name === lastPicked)) {
    return lastPicked;
  }
  return profiles[0]?.name ?? null;
}

const ICON_BUTTON =
  "inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset";

export function SurfFooterPill({
  previewState,
  initialOpen = false,
}: {
  readonly previewState?: SurfStateResponse;
  readonly initialOpen?: boolean;
}) {
  const polled = useSurfState(previewState === undefined);
  const privacyOn = usePrivacyMode() === "on";
  const [menuOpen, setMenuOpen] = useState(initialOpen);
  const [lastPicked, setLastPicked] = useState(readLastProfile);
  const [busy, setBusy] = useState(false);
  const nowMs = useMinuteTick(menuOpen);

  const state = previewState ?? polled.data;
  const profiles = state?.profiles ?? [];
  const profile = resolveSurfProfile(profiles, lastPicked);
  const ready = profile !== null && !(previewState === undefined && polled.offline);

  const run = async (payload: Parameters<typeof runSurfAction>[0]) => {
    if (previewState || busy) return;
    setBusy(true);
    try {
      const result = await runSurfAction(payload);
      if (!result.ok) {
        toastManager.add({
          type: "error",
          title: `Surf: ${payload.profile}`,
          description: result.error ?? "Surf did not answer",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const open = (name: string) => {
    setLastPicked(name);
    try {
      window.localStorage.setItem(LAST_PROFILE_KEY, name);
    } catch {
      // The pick still applies to this window.
    }
    void run({ action: "show", profile: name });
  };

  const running = profiles.some((entry) => entry.name === profile && entry.running);
  const agents = state?.agents ?? [];
  const cooldowns = state?.cooldowns ?? [];

  return (
    <div className="flex w-full items-center gap-0.5" data-custom-surf-footer="true">
      <div className="flex min-w-0 flex-1 items-center rounded-md transition-colors hover:bg-sidebar-row-hover">
        <Tip
          label={
            ready ? `Open Surf as ${profile}` : "Surf is offline. Run scripts/start-bridge.vbs"
          }
        >
          <button
            type="button"
            aria-label={profile ? `Open Surf as ${profile}` : "Open Surf"}
            data-custom-surf-pill="true"
            disabled={!ready || busy}
            onClick={() => {
              if (profile) open(profile);
            }}
            className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md ps-2 text-left text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset disabled:cursor-default disabled:text-muted-foreground"
          >
            {busy ? (
              <Spinner size="sm" />
            ) : (
              <SurfIcon className={running ? "text-success" : "text-muted-foreground"} />
            )}
            <span className="truncate">{profile ?? "Surf"}</span>
          </button>
        </Tip>

        <Menu open={menuOpen} onOpenChange={setMenuOpen}>
          <MenuTrigger
            aria-label="Choose a Surf profile"
            disabled={profiles.length === 0}
            render={
              <button
                type="button"
                className={cn(ICON_BUTTON, "hover:bg-transparent disabled:opacity-40")}
              />
            }
          >
            <CaretIcon className="rotate-180" />
          </MenuTrigger>
          <MenuPopup side="top" align="end" className="w-60">
            <MenuGroup className="max-h-72 overflow-y-auto">
              {profiles.map((entry) => {
                const agentCount = agents.filter((agent) => agent.profile === entry.name).length;
                return (
                  <MenuItem
                    key={entry.name}
                    data-custom-surf-profile={entry.name}
                    onClick={() => open(entry.name)}
                    aria-label={`Open ${entry.name}`}
                  >
                    <MenuItemLabel className="flex-1">
                      <span className={cn(entry.name === profile && "font-medium")}>
                        {entry.name}
                      </span>
                    </MenuItemLabel>
                    {agentCount > 0 ? (
                      <Tip label={`${agentCount} agent${agentCount === 1 ? "" : "s"} working here`}>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                          <AgentIcon className="size-3.5" />
                          {agentCount}
                        </span>
                      </Tip>
                    ) : null}
                    {entry.running ? (
                      <SurfIcon aria-label="Running" className="size-3.5 text-success" />
                    ) : (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatSince(entry.lastUsedAt)}
                      </span>
                    )}
                  </MenuItem>
                );
              })}
            </MenuGroup>

            {agents.length > 0 || cooldowns.length > 0 ? <MenuSeparator /> : null}
            {agents.map((agent) => (
              <MenuItem
                key={`${agent.profile}:${agent.id}`}
                aria-label={`Stop agent ${agent.id}`}
                title={`Stop ${agent.id}\n${agent.url}`}
                onClick={() =>
                  void run({ action: "kill-agent", profile: agent.profile, agentId: agent.id })
                }
              >
                <AgentIcon />
                <MenuItemLabel className="flex-1">{agent.id}</MenuItemLabel>
                <StopIcon />
              </MenuItem>
            ))}
            {cooldowns.map((cooldown) => (
              <Tip
                key={`${cooldown.profile}:${cooldown.domain}`}
                label={cooldown.reason || "Surf is waiting before it uses this site again"}
              >
                <div className="flex min-h-7 items-center gap-2 px-2 text-sm text-muted-foreground">
                  <CooldownIcon className="-mx-0.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{cooldown.domain}</span>
                  <span className="text-xs tabular-nums">
                    {Math.max(1, Math.ceil((cooldown.until - nowMs) / 60_000))}m
                  </span>
                </div>
              </Tip>
            ))}

            {profile && running ? (
              <>
                <MenuSeparator />
                <div className="flex gap-1">
                  <MenuItem
                    aria-label={`Hide the ${profile} window`}
                    title={`Hide the ${profile} window`}
                    className="flex-1 justify-center"
                    onClick={() => void run({ action: "hide", profile })}
                  >
                    <HideWindowIcon />
                  </MenuItem>
                  <MenuItem
                    aria-label={`Sync logins for ${profile}`}
                    title={`Sync logins for ${profile}`}
                    className="flex-1 justify-center"
                    onClick={() => void run({ action: "sync", profile })}
                  >
                    <SyncIcon />
                  </MenuItem>
                </div>
              </>
            ) : null}
          </MenuPopup>
        </Menu>
      </div>

      <Tip label={privacyOn ? "Show names (Alt+Shift+P)" : "Hide names (Alt+Shift+P)"}>
        <button
          type="button"
          onClick={() => togglePrivacyMode()}
          data-custom-privacy-toggle="true"
          aria-label="Hide project and thread names"
          aria-pressed={privacyOn}
          className={cn(ICON_BUTTON, privacyOn && "text-foreground")}
        >
          {privacyOn ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </Tip>
    </div>
  );
}
