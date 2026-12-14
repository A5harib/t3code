/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { useState, type ReactNode } from "react";

import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { refreshMoxelStats, useLinkedInQuota, useMoxelStatus } from "./bridgeClient";
import {
  ClickIcon,
  ClockIcon,
  CommentIcon,
  LockIcon,
  PenIcon,
  PersonAddIcon,
  SkipIcon,
  Tip,
  type Icon,
} from "./icons";

const HIGH_SKIP_PCT = 40;

export function detectProjectTickerKind(
  projectName?: string | null,
  workspaceRoot?: string | null,
): "linkedin" | "moxel" | null {
  const haystack = `${projectName || ""} ${workspaceRoot || ""}`.toLowerCase();
  if (haystack.includes("ashariblinkedin")) return "linkedin";
  if (haystack.includes("five-times") || haystack.includes("moxel")) return "moxel";
  return null;
}

const TICKER_CLASS_NAME =
  "hidden shrink-0 items-center gap-3 px-1 text-xs text-muted-foreground tabular-nums md:inline-flex";

function Stat({
  icon: StatIcon,
  label,
  warn = false,
  children,
}: {
  readonly icon: Icon;
  readonly label: string;
  readonly warn?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <Tip label={label} side="bottom">
      <span
        role="img"
        aria-label={label}
        className={cn("inline-flex items-center gap-1", warn && "text-warning-foreground")}
      >
        <StatIcon className="size-3.5" />
        {children}
      </span>
    </Tip>
  );
}

function LinkedInTicker() {
  const { data } = useLinkedInQuota();
  if (!data) return null;
  const quotas = [
    { icon: PenIcon, label: "Posts", used: data.posts, max: data.maxPosts },
    { icon: PersonAddIcon, label: "Connects", used: data.connects, max: data.maxConnects },
    { icon: CommentIcon, label: "Comments", used: data.comments, max: data.maxComments },
  ];
  return (
    <div
      data-custom-project-ticker="linkedin"
      data-custom-privacy-redact="true"
      className={TICKER_CLASS_NAME}
    >
      {quotas.map(({ icon, label, used, max }) => (
        <Stat
          key={label}
          icon={icon}
          warn={used >= max}
          label={`${label} in the last 24 hours: ${used} of ${max}`}
        >
          {used}/{max}
        </Stat>
      ))}
      <Stat icon={ClockIcon} label={`Next slot: ${data.slotLabel}, for ${data.nextAud}`}>
        {data.slotLabel}
      </Stat>
    </div>
  );
}

function MoxelTicker() {
  const { data } = useMoxelStatus();
  const [refreshing, setRefreshing] = useState(false);
  if (!data) return null;

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshMoxelStats();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      data-custom-project-ticker="moxel"
      data-custom-privacy-redact="true"
      className={TICKER_CLASS_NAME}
    >
      <Tip
        side="bottom"
        label={`Skip rate${data.skipReel ? ` of ${data.skipReel}` : ""}. Click to refresh.`}
      >
        <button
          type="button"
          onClick={() => void refresh()}
          aria-label="Refresh the reel skip rate"
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
            (data.skipRate ?? 0) >= HIGH_SKIP_PCT && "text-warning-foreground",
          )}
        >
          {refreshing ? <Spinner size="sm" /> : <SkipIcon className="size-3.5" />}
          {data.skipRate === null ? "?" : `${data.skipRate}%`}
        </button>
      </Tip>
      <Stat
        icon={ClickIcon}
        label={`Website clicks${data.latestClicksDate ? ` on ${data.latestClicksDate}` : ""}`}
      >
        {data.latestClicks ?? "?"}
      </Stat>
      {data.igCommentLocked ? (
        <Stat icon={LockIcon} warn label="Instagram comments are locked" />
      ) : null}
    </div>
  );
}

export function ProjectHeaderTicker({
  projectName,
  workspaceRoot,
}: {
  readonly projectName?: string | null;
  readonly workspaceRoot?: string | null;
}) {
  const kind = detectProjectTickerKind(projectName, workspaceRoot);
  if (kind === "linkedin") return <LinkedInTicker />;
  if (kind === "moxel") return <MoxelTicker />;
  return null;
}
