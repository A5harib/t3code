import { Link2Icon } from "lucide-react";

export type TriageKind = "project" | "safety" | "repos" | "skill";

export interface TriageChipDef {
  readonly kind: TriageKind;
  readonly label: string;
}

export const TRIAGE_CHIPS: ReadonlyArray<TriageChipDef> = [
  { kind: "project", label: "Useful for which project?" },
  { kind: "safety", label: "Safety check" },
  { kind: "repos", label: "Extract repos" },
  { kind: "skill", label: "Turn into skill" },
];

const TRIAGE_URL_RE = /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|github\.com)\/[^\s<>()]+/gi;

const TRIAGE_TEMPLATES: Record<TriageKind, (urlBlock: string, note: string) => string> = {
  project: (urlBlock, note) =>
    `Analyze this link and tell me which of my local projects or active workflows could benefit from it, and why (concrete changes only):\n${urlBlock}${note ? `\n\nNotes: ${note}` : ""}`,
  safety: (urlBlock, note) =>
    `Do a security & safety audit of this link/repo before I run anything locally (check dependencies, postinstall scripts, obfuscated code, permissions, network calls):\n${urlBlock}${note ? `\n\nNotes: ${note}` : ""}`,
  repos: (urlBlock, note) =>
    `Open this link (with surf if needed) and extract all referenced GitHub repositories, tools, and packages as a concise bulleted list with one-line summaries:\n${urlBlock}${note ? `\n\nNotes: ${note}` : ""}`,
  skill: (urlBlock, note) =>
    `Read this link and turn its core workflow/pattern into a reusable local agent SKILL.md (with clear trigger conditions, exact commands, and pitfalls):\n${urlBlock}${note ? `\n\nNotes: ${note}` : ""}`,
};

const KNOWN_PREFIXES = [
  "Analyze this link and tell me which of my local projects or active workflows could benefit from it, and why (concrete changes only):",
  "Do a security & safety audit of this link/repo before I run anything locally (check dependencies, postinstall scripts, obfuscated code, permissions, network calls):",
  "Open this link (with surf if needed) and extract all referenced GitHub repositories, tools, and packages as a concise bulleted list with one-line summaries:",
  "Read this link and turn its core workflow/pattern into a reusable local agent SKILL.md (with clear trigger conditions, exact commands, and pitfalls):",
];

export function detectTriageLinks(text: string): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const matches = text.match(TRIAGE_URL_RE) ?? [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?)]+$/, "");
    if (cleaned) seen.add(cleaned);
  }
  return Array.from(seen);
}

export function buildTriagePrompt(
  kind: TriageKind,
  originalText: string,
  urls: ReadonlyArray<string>,
): string {
  const urlBlock = urls.join("\n");
  let stripped = originalText;
  for (const prefix of KNOWN_PREFIXES) {
    stripped = stripped.replace(prefix, "");
  }
  for (const u of urls) {
    stripped = stripped.replaceAll(u, "");
  }
  stripped = stripped.replace(/\n*Notes:\s*/gi, "\n").trim();
  return TRIAGE_TEMPLATES[kind](urlBlock, stripped);
}

export function LinkTriageChips({
  prompt,
  onApplyPrompt,
}: {
  readonly prompt: string;
  readonly onApplyPrompt: (nextText: string) => void;
}) {
  const urls = detectTriageLinks(prompt);
  if (urls.length === 0) return null;

  return (
    <div
      data-custom-link-triage="true"
      className="mb-2.5 flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-2"
    >
      <Link2Icon aria-hidden className="mr-0.5 size-3 text-neutral-500" />
      {TRIAGE_CHIPS.map((chip) => (
        <button
          key={chip.kind}
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onApplyPrompt(buildTriagePrompt(chip.kind, prompt, urls))}
          className="cursor-pointer rounded-[7px] border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-neutral-300 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
