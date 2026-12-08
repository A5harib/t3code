import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  MonitorIcon,
  ShieldAlertIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  runSurfAction,
  surfGateImageUrl,
  useSurfState,
  type SurfGateInfo,
  type SurfStateResponse,
  type SurfViewerInfo,
} from "./bridgeClient";

const APPROVAL_URL_RE = /http:\/\/127\.0\.0\.1:\d+\/approve\/(gate_[A-Za-z0-9]+)\?[^\s)"'>]+/g;

export function extractApprovalUrlsFromText(texts: ReadonlyArray<string>): Map<string, string> {
  const found = new Map<string, string>();
  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(APPROVAL_URL_RE)) {
      const gateId = match[1];
      const fullUrl = match[0].replace(/[.,;:!?)]+$/, "");
      if (gateId && fullUrl) {
        found.set(gateId, fullUrl);
      }
    }
  }
  return found;
}

function formatTtl(expiresAt: number, nowMs: number): string {
  const diff = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function SurfViewerCard({ viewer }: { readonly viewer: SurfViewerInfo }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      data-custom-surf-liveview="true"
      className="overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#0b0d14]/90 shadow-xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/8 px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-cyan-400" />
          <MonitorIcon className="size-3.5 shrink-0 text-cyan-300" />
          <span className="font-medium text-foreground">Surf handoff · {viewer.profile}</span>
          {viewer.msg ? <span className="truncate text-muted-foreground">{viewer.msg}</span> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <a
            href={viewer.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-foreground/85 hover:bg-white/10"
          >
            Pop out
            <ExternalLinkIcon className="size-3" />
          </a>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground"
            aria-label={collapsed ? "Expand live view" : "Collapse live view"}
          >
            {collapsed ? (
              <ChevronUpIcon className="size-3.5" />
            ) : (
              <ChevronDownIcon className="size-3.5" />
            )}
          </button>
        </div>
      </div>
      {!collapsed ? (
        <iframe
          src={viewer.url}
          title={`Surf live view (${viewer.profile})`}
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
          className="h-[min(440px,38vh)] w-full border-0 bg-black"
        />
      ) : null}
    </div>
  );
}

function SurfGateCard({
  gate,
  nowMs,
  approvalUrl,
  previewOnly,
}: {
  readonly gate: SurfGateInfo;
  readonly nowMs: number;
  readonly approvalUrl?: string | undefined;
  readonly previewOnly: boolean;
}) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imgSrc =
    gate.previewSrc || (gate.hasPreview ? surfGateImageUrl(gate.profile, gate.id) : null);

  const handleAction = async (action: "gate-approve" | "gate-reject") => {
    if (previewOnly || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await runSurfAction({
        action,
        profile: gate.profile,
        id: gate.id,
        ...(action === "gate-approve" && gate.level === "human" && pin ? { pin } : {}),
      });
      if (!res.ok) {
        setError(res.error || "Action failed");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-custom-surf-gate={gate.level}
      className="overflow-hidden rounded-2xl border border-amber-400/30 bg-[#0d0f17]/95 p-3 shadow-xl backdrop-blur-xl"
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldAlertIcon className="size-3.5 shrink-0 text-amber-400" />
          <span className="font-medium text-foreground">
            {gate.level === "human" ? "Human approval required" : "Confirm surf action"}
          </span>
          <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {gate.profile}
            {gate.agent ? ` · ${gate.agent}` : ""}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-amber-300 tabular-nums">
          TTL {formatTtl(gate.expiresAt, nowMs)}
        </span>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={gate.targetText || gate.target || "Surf action preview"}
            className="h-24 w-40 shrink-0 rounded-lg border border-white/10 bg-black object-cover"
          />
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <code className="rounded bg-white/8 px-1.5 py-0.5 text-[11px] text-blue-200">
              {gate.cmd}
            </code>
            {gate.targetText ? (
              <span className="truncate font-medium text-foreground">"{gate.targetText}"</span>
            ) : null}
            {gate.target ? (
              <span className="truncate font-mono text-[10.5px] text-muted-foreground">
                {gate.target}
              </span>
            ) : null}
          </div>

          {gate.note ? <div className="text-[11px] text-amber-200/90">{gate.note}</div> : null}

          {gate.url ? (
            <div className="truncate font-mono text-[10.5px] text-muted-foreground">{gate.url}</div>
          ) : null}

          {gate.formSummary.length > 0 ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {gate.formSummary.slice(0, 6).map((field, idx) => (
                <span
                  key={`${field.name || field.label || idx}`}
                  className="inline-flex items-center gap-1 rounded-md border border-white/8 bg-white/[0.04] px-1.5 py-0.5 text-[10.5px]"
                >
                  <span className="text-muted-foreground">
                    {field.label || field.name || field.id || "field"}:
                  </span>
                  <span className="text-foreground/90">
                    {field.redacted ? "••••" : field.value || "(empty)"}
                  </span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2 border-t border-white/6 pt-2">
        {gate.level === "human" ? (
          <>
            <div className="relative mr-auto flex min-w-44 flex-1 items-center gap-1.5">
              <KeyRoundIcon className="size-3.5 shrink-0 text-amber-300" />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Approval PIN / secret"
                className="h-7 w-full max-w-52 rounded-md border border-white/12 bg-black/40 px-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-blue-400/60 focus:outline-none"
              />
            </div>
            {approvalUrl ? (
              <a
                href={approvalUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-blue-400/40 bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25"
              >
                Open approval link
                <ExternalLinkIcon className="size-3" />
              </a>
            ) : null}
          </>
        ) : null}

        {error ? <span className="mr-auto text-[11px] text-red-400">{error}</span> : null}

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAction("gate-reject")}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-red-500/35 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-50"
        >
          <XIcon className="size-3" />
          Reject
        </button>
        <button
          type="button"
          disabled={busy || (gate.level === "human" && !pin.trim())}
          onClick={() => void handleAction("gate-approve")}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/20 px-3 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckIcon className="size-3" />
          Approve
        </button>
      </div>
    </div>
  );
}

export function SurfInlineDock({
  detectedApprovalUrls,
  previewState,
}: {
  readonly detectedApprovalUrls?: ReadonlyMap<string, string>;
  readonly previewState?: SurfStateResponse;
}) {
  const polled = useSurfState(previewState === undefined);
  const state = previewState ?? polled.data;
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeGatesCount = state?.gates?.length ?? 0;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- 1s timer keeps Surf gate TTL countdown synced with wall clock
  useEffect(() => {
    if (activeGatesCount === 0 || previewState) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [activeGatesCount, previewState]);

  const viewers = state?.viewers ?? [];
  const gates = (state?.gates ?? []).filter(
    (g) => g.status === "pending" && (previewState ? true : g.expiresAt > nowMs),
  );

  if (viewers.length === 0 && gates.length === 0) return null;

  return (
    <div data-custom-surf-dock="true" className="mb-2 flex flex-col gap-2">
      {viewers.map((viewer) => (
        <SurfViewerCard key={`${viewer.profile}:${viewer.url}`} viewer={viewer} />
      ))}
      {gates.map((gate) => (
        <SurfGateCard
          key={`${gate.profile}:${gate.id}`}
          gate={gate}
          nowMs={nowMs}
          approvalUrl={detectedApprovalUrls?.get(gate.id)}
          previewOnly={previewState !== undefined}
        />
      ))}
    </div>
  );
}
