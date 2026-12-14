/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
import { Button } from "~/components/ui/button";
import { FolderIcon, RepoIcon, ShieldIcon, SkillIcon, Tip, type Icon } from "./icons";

export type TriageKind = "project" | "safety" | "repos" | "skill";

export interface TriageChipDef {
  readonly kind: TriageKind;
  readonly label: string;
  readonly icon: Icon;
}

export const TRIAGE_CHIPS: ReadonlyArray<TriageChipDef> = [
  { kind: "project", label: "Useful for which project?", icon: FolderIcon },
  { kind: "safety", label: "Safety check", icon: ShieldIcon },
  { kind: "repos", label: "Extract repos", icon: RepoIcon },
  { kind: "skill", label: "Turn into skill", icon: SkillIcon },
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
    <div data-custom-link-triage="true" className="-ms-1 mb-1 flex items-center gap-0.5">
      {TRIAGE_CHIPS.map((chip) => (
        <Tip key={chip.kind} label={chip.label}>
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={chip.label}
            // Keeps the caret in the composer.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => onApplyPrompt(buildTriagePrompt(chip.kind, prompt, urls))}
          >
            <chip.icon />
          </Button>
        </Tip>
      ))}
    </div>
  );
}
