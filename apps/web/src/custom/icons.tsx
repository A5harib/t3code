import type { ReactNode, SVGProps } from "react";

import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";

export type IconProps = SVGProps<SVGSVGElement>;
export type Icon = (props: IconProps) => ReactNode;

/** One 16px grid and one stroke weight, so the whole custom layer reads as a single set. */
function icon(paths: ReactNode): Icon {
  return function CustomIcon(props: IconProps) {
    return (
      <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {paths}
      </svg>
    );
  };
}

export const SurfIcon = icon(
  <>
    <path d="M1.5 6.2c1.6 0 1.6-2.2 3.25-2.2S6.4 6.2 8 6.2 9.6 4 11.25 4s1.65 2.2 3.25 2.2" />
    <path d="M1.5 11.6c1.6 0 1.6-2.2 3.25-2.2S6.4 11.6 8 11.6s1.6-2.2 3.25-2.2 1.65 2.2 3.25 2.2" />
  </>,
);
export const CaretIcon = icon(<path d="m4.75 6.5 3.25 3.25 3.25-3.25" />);
export const HideWindowIcon = icon(
  <>
    <rect x="2" y="3" width="12" height="10" rx="1.8" />
    <path d="M5.5 10h5" />
  </>,
);
export const SyncIcon = icon(
  <>
    <path d="M13.2 7A5.3 5.3 0 0 0 3.6 5.1M3.2 2.6v2.7h2.7" />
    <path d="M2.8 9a5.3 5.3 0 0 0 9.6 1.9M12.8 13.4v-2.7h-2.7" />
  </>,
);
export const StopIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <rect x="6" y="6" width="4" height="4" rx="0.6" fill="currentColor" stroke="none" />
  </>,
);
export const AgentIcon = icon(
  <>
    <rect x="2.8" y="5.4" width="10.4" height="7.6" rx="2" />
    <path d="M8 5.4V2.8M6 8.6v1.2M10 8.6v1.2" />
  </>,
);
export const CooldownIcon = icon(
  <path d="M4.2 2.2h7.6M4.2 13.8h7.6M5.3 2.2v2.1L8 8l2.7-3.7V2.2M5.3 13.8v-2.1L8 8l2.7 3.7v2.1" />,
);
export const EyeIcon = icon(
  <>
    <path d="M1.6 8S4 3.9 8 3.9 14.4 8 14.4 8 12 12.1 8 12.1 1.6 8 1.6 8Z" />
    <circle cx="8" cy="8" r="1.9" />
  </>,
);
export const EyeOffIcon = icon(
  <>
    <path d="M5.9 4.2A6.6 6.6 0 0 1 8 3.9c4 0 6.4 4.1 6.4 4.1a11 11 0 0 1-1.8 2.2M10.2 11.7a6.3 6.3 0 0 1-2.2.4C4 12.1 1.6 8 1.6 8a11 11 0 0 1 2.2-2.5" />
    <path d="m2.8 2.8 10.4 10.4" />
  </>,
);
export const ClockIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.7V8l2.2 1.5" />
  </>,
);

export const ReelIcon = icon(
  <>
    <rect x="3.6" y="1.8" width="8.8" height="12.4" rx="2" />
    <path d="M6.9 6v4l3-2z" fill="currentColor" />
  </>,
);
export const ReplyIcon = icon(
  <path d="M6.4 3.4 2.2 7.3l4.2 3.9V8.9c3.5 0 5.8.9 7.4 3.7-.3-4-2.8-6.8-7.4-7z" />,
);
export const SendIcon = icon(<path d="M14 2.2 1.9 6.9l4.7 2.3 2.4 4.8zM6.6 9.2 14 2.2" />);
export const MailIcon = icon(
  <>
    <rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.8" />
    <path d="m2.3 4.6 5.7 4.3 5.7-4.3" />
  </>,
);
export const CameraIcon = icon(
  <>
    <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3.4" />
    <circle cx="8" cy="8" r="2.7" />
    <path d="M11.3 4.7h.01" />
  </>,
);
export const UpvoteIcon = icon(<path d="M8 2.2 2.8 8h2.9v5.6h4.6V8h2.9z" />);
export const TargetIcon = icon(
  <>
    <circle cx="8" cy="8" r="4.6" />
    <path d="M8 1.5v3.2M8 11.3v3.2M1.5 8h3.2M11.3 8h3.2" />
  </>,
);
export const PenIcon = icon(<path d="m10.6 2.6 2.8 2.8-7.6 7.6-3.6.8.8-3.6zM8.9 4.3l2.8 2.8" />);
export const BriefcaseIcon = icon(
  <>
    <rect x="1.8" y="5" width="12.4" height="8.4" rx="1.8" />
    <path d="M5.6 5V3.6c0-.7.5-1.2 1.2-1.2h2.4c.7 0 1.2.5 1.2 1.2V5M1.8 8.6h12.4" />
  </>,
);

export const PersonAddIcon = icon(
  <>
    <circle cx="6.3" cy="5.2" r="2.6" />
    <path d="M1.7 13.4c.4-2.6 2.2-4 4.6-4s4.2 1.4 4.6 4M12.7 5.6v4M10.7 7.6h4" />
  </>,
);
export const CommentIcon = icon(
  <path d="M3.6 2.8h8.8c1 0 1.8.8 1.8 1.8v4.8c0 1-.8 1.8-1.8 1.8H7.6l-3.2 2.6v-2.6h-.8c-1 0-1.8-.8-1.8-1.8V4.6c0-1 .8-1.8 1.8-1.8Z" />,
);
export const SkipIcon = icon(
  <path d="m2.6 3.6 4.6 4.4-4.6 4.4zM7.8 3.6l4.6 4.4-4.6 4.4zM13.6 3.6v8.8" />,
);
export const ClickIcon = icon(
  <path d="m6.4 6.4 7.4 2.7-3.2 1.5-1.5 3.2zM5.8 1.8v1.9M1.8 5.8h1.9M3 3l1.3 1.3M8.7 3 7.6 4.1" />,
);
export const LockIcon = icon(
  <>
    <rect x="3" y="7" width="10" height="7" rx="1.6" />
    <path d="M5.2 7V4.9a2.8 2.8 0 0 1 5.6 0V7" />
  </>,
);

export const FolderIcon = icon(
  <path d="M1.8 4.6c0-.9.7-1.6 1.6-1.6h2.7l1.6 1.8h4.9c.9 0 1.6.7 1.6 1.6v5c0 .9-.7 1.6-1.6 1.6H3.4c-.9 0-1.6-.7-1.6-1.6z" />,
);
export const ShieldIcon = icon(
  <path d="M8 1.7 2.9 3.6v4c0 3.2 2.1 5.5 5.1 6.7 3-1.2 5.1-3.5 5.1-6.7v-4zM5.8 8l1.6 1.6 2.9-3.2" />,
);
export const RepoIcon = icon(
  <>
    <circle cx="4.4" cy="3.6" r="1.6" />
    <circle cx="4.4" cy="12.4" r="1.6" />
    <circle cx="11.6" cy="5.2" r="1.6" />
    <path d="M4.4 5.2v5.6M11.6 6.8c0 2.4-3 2.2-7.2 3" />
  </>,
);
export const SkillIcon = icon(
  <path d="M3 3.6c0-.9.7-1.6 1.6-1.6H13v9.4H4.6c-.9 0-1.6.7-1.6 1.5zM3 12.9c0 .7.7 1.3 1.6 1.3H13v-2.8M6 5h4M6 7.4h2.6" />,
);
export const LanesIcon = icon(
  <path d="M2 8h3.4M14 3.4h-3.2C7.6 3.4 8 8 5.4 8M14 12.6h-3.2C7.6 12.6 8 8 5.4 8M14 8H5.4" />,
);
export const DoneIcon = icon(<path d="m3.2 8.4 3.1 3.1 6.5-7" />);
export const AlertIcon = icon(<path d="M8 3v6M8 12.6v.1" />);
export const DotsIcon = icon(<path d="M3.6 8v.1M8 8v.1M12.4 8v.1" strokeWidth="2" />);
export const CollectIcon = icon(
  <path d="M3.2 2.2c0 4 4.8 3 4.8 7.2M12.8 2.2c0 4-4.8 3-4.8 7.2M8 2.2v8.4M5.8 8.6 8 10.8l2.2-2.2M3 13.8h10" />,
);

export const OpenIcon = icon(
  <path d="M9.4 2.6h4v4M13.2 2.8 7.8 8.2M6.6 3.4H4.2c-.9 0-1.6.7-1.6 1.6v6.8c0 .9.7 1.6 1.6 1.6H11c.9 0 1.6-.7 1.6-1.6V9.4" />,
);
export const RunIcon = icon(<path d="M5 3.2v9.6L12.6 8z" fill="currentColor" />);

/** Names an icon-only control on hover. The control still needs its own `aria-label`. */
export function Tip({
  label,
  side = "top",
  children,
}: {
  readonly label: ReactNode;
  readonly side?: "top" | "bottom" | "left" | "right";
  readonly children: React.ReactElement<Record<string, unknown>>;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipPopup side={side}>{label}</TooltipPopup>
    </Tooltip>
  );
}
