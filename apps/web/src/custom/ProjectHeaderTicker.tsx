import { RefreshCwIcon } from "lucide-react";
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
        className="t3c-header-pill hidden shrink-0 items-center gap-2 rounded-[8px] px-2.5 py-1 text-[11px] text-neutral-400 tabular-nums md:inline-flex"
      >
        <span>
          Posts{" "}
          <span
            className={
              data.posts >= data.maxPosts
                ? "font-mono text-amber-300"
                : "font-mono text-neutral-100"
            }
          >
            {data.posts}/{data.maxPosts}
          </span>
        </span>
        <span className="text-white/15">·</span>
        <span>
          Connects{" "}
          <span
            className={
              data.connects >= data.maxConnects
                ? "font-mono text-amber-300"
                : "font-mono text-neutral-100"
            }
          >
            {data.connects}/{data.maxConnects}
          </span>
        </span>
        <span className="text-white/15">·</span>
        <span>
          Comments{" "}
          <span
            className={
              data.comments >= data.maxComments
                ? "font-mono text-amber-300"
                : "font-mono text-neutral-100"
            }
          >
            {data.comments}/{data.maxComments}
          </span>
        </span>
        <span className="text-white/15">·</span>
        <span>
          Next{" "}
          <span className="font-mono text-neutral-100">
            {data.slotLabel} ({data.nextAud})
          </span>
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
        className="t3c-header-pill hidden shrink-0 items-center gap-2 rounded-[8px] px-2.5 py-1 text-[11px] text-neutral-400 tabular-nums md:inline-flex"
      >
        <span>
          Skip{" "}
          <span
            className={
              data.skipRate === null
                ? "font-mono text-neutral-400"
                : highSkip
                  ? "font-mono font-medium text-red-400"
                  : "font-mono font-medium text-emerald-400"
            }
          >
            {data.skipRate === null ? "--" : `${data.skipRate}%`}
          </span>
        </span>
        <span className="text-white/15">·</span>
        <span className="font-mono text-neutral-200">
          {data.latestClicks === null ? "-- clicks" : `${data.latestClicks} clicks`}
        </span>
        {data.igCommentLocked ? (
          <>
            <span className="text-white/15">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
              <span className="size-[5px] rounded-full bg-red-500" />
              IG comment lock
            </span>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => void handleRefresh()}
          title="Refresh IG reel stats"
          className="ml-0.5 cursor-pointer rounded p-0.5 text-neutral-500 transition-colors hover:bg-white/[0.08] hover:text-neutral-200"
        >
          <RefreshCwIcon className={refreshingMoxel ? "size-3 animate-spin" : "size-3"} />
        </button>
      </div>
    );
  }

  return null;
}
