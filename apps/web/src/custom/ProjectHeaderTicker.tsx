import { AlertTriangleIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import {
  refreshMoxelStats,
  useLinkedInQuota,
  useMoxelStatus,
  type LinkedInQuotaResponse,
  type MoxelStatusResponse,
} from "./bridgeClient";

export function detectProjectTickerKind(
  projectName?: string | null,
  workspaceRoot?: string | null,
): "linkedin" | "moxel" | null {
  const haystack = `${projectName || ""} ${workspaceRoot || ""}`.toLowerCase();
  if (haystack.includes("ashariblinkedin")) return "linkedin";
  if (haystack.includes("five-times") || haystack.includes("moxel")) return "moxel";
  return null;
}

export function ProjectHeaderTicker({
  projectName,
  workspaceRoot,
  previewLinkedIn,
  previewMoxel,
}: {
  readonly projectName?: string | null;
  readonly workspaceRoot?: string | null;
  readonly previewLinkedIn?: LinkedInQuotaResponse;
  readonly previewMoxel?: MoxelStatusResponse;
}) {
  const kind = detectProjectTickerKind(projectName, workspaceRoot);
  const li = useLinkedInQuota(kind === "linkedin" && previewLinkedIn === undefined);
  const moxel = useMoxelStatus(kind === "moxel" && previewMoxel === undefined);
  const [refreshingMoxel, setRefreshingMoxel] = useState(false);

  if (kind === "linkedin") {
    const data = previewLinkedIn ?? li.data;
    if (!data) return null;

    const hoverTitle = [
      data.followers !== null ? `Followers: ${data.followers.toLocaleString()}` : null,
      data.impressions7d !== null ? `7d impressions: ${data.impressions7d.toLocaleString()}` : null,
      data.profileViewers90d !== null ? `90d viewers: ${data.profileViewers90d}` : null,
      `24h DMs: ${data.dms}`,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <div
        data-custom-project-ticker="linkedin"
        data-custom-privacy-redact="true"
        title={hoverTitle || "LinkedIn 24h quotas & next PKT slot"}
        className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-foreground/90 tabular-nums md:inline-flex"
      >
        <span className={data.posts >= data.maxPosts ? "text-amber-300" : undefined}>
          Posts {data.posts}/{data.maxPosts}
        </span>
        <span className="text-white/25">·</span>
        <span className={data.connects >= data.maxConnects ? "text-amber-300" : undefined}>
          Connects {data.connects}/{data.maxConnects}
        </span>
        <span className="text-white/25">·</span>
        <span className={data.comments >= data.maxComments ? "text-amber-300" : undefined}>
          Comments {data.comments}/{data.maxComments}
        </span>
        <span className="text-white/25">·</span>
        <span className="text-blue-300">
          Next: {data.slotLabel} ({data.nextAud})
        </span>
      </div>
    );
  }

  if (kind === "moxel") {
    const data = previewMoxel ?? moxel.data;
    if (!data) return null;

    const highSkip = data.skipRate !== null && data.skipRate >= 40;
    const handleRefresh = async () => {
      if (refreshingMoxel || previewMoxel) return;
      setRefreshingMoxel(true);
      try {
        await refreshMoxelStats();
      } finally {
        setRefreshingMoxel(false);
      }
    };

    const tooltip = [
      data.skipReel ? `Reel: ${data.skipReel}` : null,
      data.skipReach !== null ? `Reel reach: ${data.skipReach.toLocaleString()}` : null,
      data.followers !== null ? `IG followers: ${data.followers.toLocaleString()}` : null,
      data.latestClicksDate ? `Clicks date: ${data.latestClicksDate}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    return (
      <div
        data-custom-project-ticker="moxel"
        data-custom-privacy-redact="true"
        title={tooltip}
        className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] tabular-nums md:inline-flex"
      >
        <span
          className={
            data.skipRate === null
              ? "text-muted-foreground"
              : highSkip
                ? "font-medium text-red-400"
                : "font-medium text-emerald-400"
          }
        >
          Skip {data.skipRate === null ? "--" : `${data.skipRate}%`}
        </span>
        <span className="text-white/25">·</span>
        <span className="text-foreground/85">
          {data.latestClicks === null ? "-- clicks" : `${data.latestClicks} clicks`}
        </span>
        {data.igCommentLocked ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium leading-none text-red-300">
            <AlertTriangleIcon className="size-2.5" />
            IG comment lock
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => void handleRefresh()}
          title="Refresh IG reel stats"
          className="cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
        >
          <RefreshCwIcon className={refreshingMoxel ? "size-3 animate-spin" : "size-3"} />
        </button>
      </div>
    );
  }

  return null;
}
