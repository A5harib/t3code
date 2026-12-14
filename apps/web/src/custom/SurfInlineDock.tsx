/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { ChevronDownIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import {
  runSurfAction,
  surfGateImageUrl,
  useSurfState,
  type SurfGateInfo,
  type SurfViewerInfo,
} from "./bridgeClient";
import { LockIcon, OpenIcon, SurfIcon, Tip } from "./icons";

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

const CARD_CLASS_NAME = "overflow-hidden rounded-xl border border-border/60 bg-card";

function SurfViewerCard({ viewer }: { readonly viewer: SurfViewerInfo }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div data-custom-surf-liveview="true" className={CARD_CLASS_NAME}>
      <div className="flex h-9 items-center gap-2 ps-3 pe-1.5 text-sm">
        <SurfIcon className="shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-foreground">
          {viewer.msg || `${viewer.profile} needs you`}
        </span>
        <Tip label="Open in your browser">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label="Open in your browser"
            render={<a href={viewer.url} target="_blank" rel="noreferrer" />}
          >
            <OpenIcon />
          </Button>
        </Tip>
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={collapsed ? "Show the page" : "Hide the page"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          <ChevronDownIcon className={cn(collapsed && "rotate-180")} />
        </Button>
      </div>
      {!collapsed ? (
        <iframe
          src={viewer.url}
          title={`Surf live view (${viewer.profile})`}
          // oxlint-disable-next-line react/iframe-missing-sandbox -- Surf's own loopback page, a different origin from the app, and it needs that origin to reach its server
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
          className="h-[min(440px,36vh)] w-full border-0 border-t border-border/60 bg-background"
        />
      ) : null}
    </div>
  );
}

/** Ticks on its own, so the countdown does not redraw the preview image or the form. */
function Countdown({ expiresAt }: { readonly expiresAt: number }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the gate countdown in step with the wall clock
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
      {formatTtl(expiresAt, nowMs)}
    </span>
  );
}

function SurfGateCard({
  gate,
  approvalUrl,
}: {
  readonly gate: SurfGateInfo;
  readonly approvalUrl: string | undefined;
}) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsPin = gate.level === "human";
  const image = gate.hasPreview ? surfGateImageUrl(gate.profile, gate.id) : null;

  const answer = async (action: "gate-approve" | "gate-reject") => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await runSurfAction({
        action,
        profile: gate.profile,
        id: gate.id,
        ...(action === "gate-approve" && needsPin && pin ? { pin } : {}),
      });
      if (!result.ok) setError(result.error || "Surf did not answer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-custom-surf-gate={gate.level} className={cn(CARD_CLASS_NAME, "p-3")}>
      <div className="flex gap-3">
        {image ? (
          <img
            src={image}
            alt="The page Surf is about to act on"
            className="h-20 w-32 shrink-0 rounded-md border border-border/60 object-cover"
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">
              {gate.cmd} {gate.targetText ? `"${gate.targetText}"` : gate.target}
            </span>
            <Countdown expiresAt={gate.expiresAt} />
          </div>
          {gate.note ? <p className="text-foreground">{gate.note}</p> : null}
          <p className="truncate text-xs text-muted-foreground">
            {gate.profile}, {gate.url}
          </p>
          {gate.formSummary.length > 0 ? (
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
              {gate.formSummary.slice(0, 6).map((field, index) => (
                <div key={field.name || field.label || index} className="contents">
                  <dt className="text-muted-foreground">
                    {field.label || field.name || field.id || "Field"}
                  </dt>
                  <dd className="truncate text-foreground">
                    {field.redacted ? "Hidden" : field.value || "Empty"}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        {error ? (
          <span
            role="alert"
            className="me-auto min-w-0 truncate text-xs text-destructive-foreground"
          >
            {error}
          </span>
        ) : null}
        {needsPin ? (
          <div className="flex items-center gap-1.5">
            <LockIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              type="password"
              size="sm"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              aria-label="Approval PIN"
              placeholder="PIN"
              className="w-28"
            />
          </div>
        ) : null}
        {approvalUrl ? (
          <Tip label="Approve in your browser">
            <Button
              variant="ghost-muted"
              size="icon-sm"
              aria-label="Approve in your browser"
              render={<a href={approvalUrl} target="_blank" rel="noreferrer" />}
            >
              <OpenIcon />
            </Button>
          </Tip>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void answer("gate-reject")}
        >
          Reject
        </Button>
        <Button
          size="sm"
          disabled={busy || (needsPin && !pin.trim())}
          onClick={() => void answer("gate-approve")}
        >
          {busy ? <Spinner /> : null}
          Approve
        </Button>
      </div>
    </div>
  );
}

export function SurfInlineDock({
  messages,
}: {
  readonly messages: ReadonlyArray<{ readonly text: string }>;
}) {
  const { data, offline } = useSurfState();
  if (!data || offline) return null;

  const viewers = data.viewers;
  const gates = data.gates.filter((gate) => gate.status === "pending");
  if (viewers.length === 0 && gates.length === 0) return null;

  // Scanning the whole thread is only worth it while an approval waits on a link from it.
  const approvalUrls = gates.some((gate) => gate.level === "human")
    ? extractApprovalUrlsFromText(messages.map((message) => message.text))
    : null;

  return (
    <div data-custom-surf-dock="true" className="mb-2 flex flex-col gap-2">
      {viewers.map((viewer) => (
        <SurfViewerCard key={`${viewer.profile}:${viewer.url}`} viewer={viewer} />
      ))}
      {gates.map((gate) => (
        <SurfGateCard
          key={`${gate.profile}:${gate.id}`}
          gate={gate}
          approvalUrl={approvalUrls?.get(gate.id)}
        />
      ))}
    </div>
  );
}
