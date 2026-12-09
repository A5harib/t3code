import { useState } from "react";
import type {
  TimelineJumpKind,
  TimelineJumpRailItem,
} from "~/components/chat/timelineMinimapItems";

const MAX_BUCKETS = 72;

const KIND_PRIORITY: Record<TimelineJumpKind, number> = {
  assistant_final: 1,
  user: 2,
  media: 3,
};

const KIND_META: Record<
  TimelineJumpKind,
  { readonly label: string; readonly color: string; readonly widthPx: number }
> = {
  user: { label: "Prompt", color: "#93c5fd", widthPx: 10 },
  media: { label: "Media", color: "#f59e0b", widthPx: 12 },
  assistant_final: { label: "Reply", color: "#e5e5e5", widthPx: 7 },
};

function bucketJumpItems(items: ReadonlyArray<TimelineJumpRailItem>): TimelineJumpRailItem[] {
  if (items.length <= MAX_BUCKETS) return [...items];
  const buckets = new Array<TimelineJumpRailItem | null>(MAX_BUCKETS).fill(null);
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    const bucketIdx = Math.min(MAX_BUCKETS - 1, Math.floor((i / items.length) * MAX_BUCKETS));
    const prev = buckets[bucketIdx];
    if (!prev || KIND_PRIORITY[item.kind] >= KIND_PRIORITY[prev.kind]) {
      buckets[bucketIdx] = item;
    }
  }
  return buckets.filter((item): item is TimelineJumpRailItem => item !== null);
}

export function TimelineJumpRail({
  items,
  activeRowIndex,
  onSelect,
  onWheel,
  forceShow = false,
}: {
  readonly items: ReadonlyArray<TimelineJumpRailItem>;
  readonly activeRowIndex?: number | null;
  readonly onSelect: (item: TimelineJumpRailItem) => void;
  readonly onWheel?: (event: WheelEvent) => void;
  readonly forceShow?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!forceShow && items.length < 4) return null;

  const ticks = bucketJumpItems(items);
  const hoveredItem = hoveredIdx !== null ? (ticks[hoveredIdx] ?? null) : null;

  return (
    <div
      data-custom-jump-rail="true"
      className="pointer-events-auto absolute top-1/2 right-2 z-30 flex h-[min(68%,420px)] w-4 -translate-y-1/2 flex-col items-end justify-between py-2 select-none"
      onWheel={(event) => {
        if (onWheel) onWheel(event.nativeEvent);
      }}
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {hoveredItem && hoveredIdx !== null ? (
        <div
          className="t3c-glass pointer-events-none absolute right-6 z-40 w-56 -translate-y-1/2 rounded-[10px] px-2.5 py-1.5 text-[11px]"
          style={{
            top: `${ticks.length <= 1 ? 50 : (hoveredIdx / (ticks.length - 1)) * 100}%`,
          }}
        >
          <div className="mb-0.5 flex items-center gap-1.5">
            <span
              className="size-[5px] shrink-0 rounded-full"
              style={{ backgroundColor: KIND_META[hoveredItem.kind].color }}
            />
            <span className="font-medium text-neutral-100">
              {KIND_META[hoveredItem.kind].label}
            </span>
          </div>
          <div className="truncate text-neutral-400">{hoveredItem.preview}</div>
        </div>
      ) : null}

      {ticks.map((item, idx) => {
        const meta = KIND_META[item.kind];
        const isActive = activeRowIndex !== null && activeRowIndex === item.rowIndex;
        const isHovered = hoveredIdx === idx;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={`Jump to ${meta.label}: ${item.preview}`}
            onMouseEnter={() => setHoveredIdx(idx)}
            onClick={() => onSelect(item)}
            className="group/tick flex h-2 w-4 cursor-pointer items-center justify-end bg-transparent p-0 focus:outline-none"
          >
            <span
              className="block rounded-full transition-all duration-150"
              style={{
                height: isHovered || isActive ? "2.5px" : "1.5px",
                width: `${isHovered || isActive ? meta.widthPx + 4 : meta.widthPx}px`,
                backgroundColor: meta.color,
                opacity: isHovered || isActive ? 1 : 0.45,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
