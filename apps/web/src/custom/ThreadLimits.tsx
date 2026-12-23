/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { useAtomValue } from "@effect/atom-react";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import {
  paceOf,
  paceRemainingPercent,
  remainingPercent,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatDuration, limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { useMessages } from "gt-react";
import type { ComponentProps } from "react";

import { ThreadDetailsSection } from "~/components/chat/ThreadDetailsSection";
import { ThreadDetailsUsage, UsageRow } from "~/components/chat/ThreadDetailsUsage";
import {
  resolveThreadDetailsLimits,
  resolveThreadHttpQuotas,
} from "~/components/chat/ThreadDetailsUsage.logic";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useClientSettings, usePrimarySettings } from "~/hooks/useSettings";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "~/state/server";
import { formatUpcomingTimestamp } from "~/timestampFormat";

const PACE_LABEL = { ahead: "Ahead of pace", on: "On pace", under: "Under pace" } as const;
const CLAUDE_MAIN_WINDOWS = new Set(["five_hour", "seven_day"]);

/** Claude also reports weekly limits per model. The card keeps to the session and the week. */
export function mainLimitWindows<T extends { readonly id: string }>(
  driver: string,
  windows: readonly T[],
): readonly T[] {
  if (driver !== "claudeAgent") return windows;
  const main = windows.filter((window) => CLAUDE_MAIN_WINDOWS.has(window.id));
  return main.length > 0 ? main : windows;
}

function LimitBar({
  window,
  now,
}: {
  readonly window: ServerProviderUsageWindow;
  readonly now: number;
}) {
  const m = useMessages();
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const left = remainingPercent(window);
  const displayed = usageLimitDisplayPercent(left, showUsed);
  const pace = paceOf(window, now);
  const timeLeft = paceRemainingPercent(window, now);
  const resetAt = window.resetsAt ? Date.parse(window.resetsAt) : Number.NaN;
  const amount = `${displayed}% ${showUsed ? "used" : "left"}`;
  const details = [
    pace && timeLeft !== null ? `${PACE_LABEL[pace]} · ${timeLeft}% of the window left` : null,
    window.resetsAt && resetAt > now
      ? `Resets in ${formatDuration(resetAt - now, m)} · ${formatUpcomingTimestamp(window.resetsAt, timestampFormat, now, undefined, m)}`
      : null,
  ].filter((detail) => detail !== null);
  return (
    <UsageRow
      label={window.label}
      fill={displayed}
      tone={left <= 10 ? "error" : left <= 20 ? "warning" : null}
      tick={timeLeft === null ? null : usageLimitDisplayPercent(timeLeft, showUsed)}
      value={`${displayed}%`}
      ariaValue={amount}
      description={details}
      opensUsage
      tooltip={
        <>
          <span className="text-foreground">{`${window.label}: ${amount}`}</span>
          {details.map((detail) => (
            <span key={detail} className="text-muted-foreground">
              {detail}
            </span>
          ))}
        </>
      }
    />
  );
}

/**
 * The limits as always-visible bars, the way they were before T3 Code folded them into a dropdown.
 * The marker on a bar is where an even pace would be. Anything that isn't a plain list of limits
 * (sign-in needed, unavailable, pooled accounts, HTTP quotas) stays with the upstream section.
 */
export function ThreadLimits(props: ComponentProps<typeof ThreadDetailsUsage>) {
  const { environmentId, providerInstanceId, model, sources, cwd } = props;
  const providers = resolveProvidersForCwd(
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS,
    cwd,
  );
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const resolved = resolveThreadDetailsLimits(providerInstanceId, model, providers, sources, now);
  const driver = providers.find((entry) => entry.instanceId === providerInstanceId)?.driver;
  if (
    !driver ||
    resolved?.kind !== "instance" ||
    resolved.limits.needsUsageAccess ||
    limitsNotice(resolved.limits) !== null ||
    resolveThreadHttpQuotas(providerInstanceId, sources).length > 0
  ) {
    return <ThreadDetailsUsage {...props} />;
  }
  return (
    <ThreadDetailsSection
      headingId="thread-details-usage-heading"
      title="Usage limits"
      showHeading={false}
      data-thread-details-compact-rows
    >
      <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
        {mainLimitWindows(driver, resolved.limits.windows).map((window) => (
          <LimitBar key={window.id} window={window} now={now} />
        ))}
      </div>
    </ThreadDetailsSection>
  );
}
