export type AccountKey = "work" | "claudia" | "personal" | "gemini" | "opencode";

export interface AccountMeta {
  readonly key: AccountKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly tintBorder: string;
  readonly tintGlow: string;
}

export const ACCOUNT_PALETTE: Record<AccountKey, AccountMeta> = {
  work: {
    key: "work",
    label: "Work",
    shortLabel: "W",
    color: "#f97316",
    tintBorder: "rgba(249, 115, 22, 0.56)",
    tintGlow: "rgba(249, 115, 22, 0.22)",
  },
  claudia: {
    key: "claudia",
    label: "Claudia",
    shortLabel: "C",
    color: "#a855f7",
    tintBorder: "rgba(168, 85, 247, 0.56)",
    tintGlow: "rgba(168, 85, 247, 0.22)",
  },
  personal: {
    key: "personal",
    label: "Personal",
    shortLabel: "P",
    color: "#3b82f6",
    tintBorder: "rgba(59, 130, 246, 0.56)",
    tintGlow: "rgba(59, 130, 246, 0.22)",
  },
  gemini: {
    key: "gemini",
    label: "Gemini",
    shortLabel: "G",
    color: "#10b981",
    tintBorder: "rgba(16, 185, 129, 0.56)",
    tintGlow: "rgba(16, 185, 129, 0.22)",
  },
  opencode: {
    key: "opencode",
    label: "OpenCode",
    shortLabel: "O",
    color: "#ec4899",
    tintBorder: "rgba(236, 72, 153, 0.56)",
    tintGlow: "rgba(236, 72, 153, 0.22)",
  },
};

export function resolveAccountMeta(
  providerInstanceId: string | null | undefined,
): AccountMeta | null {
  if (!providerInstanceId) return null;
  const raw = providerInstanceId.trim().toLowerCase();
  if (!raw) return null;

  if (raw === "claudeagent_claudia" || raw.includes("claudia")) {
    return ACCOUNT_PALETTE.claudia;
  }
  if (raw === "claudeagent_personal" || raw.includes("personal")) {
    return ACCOUNT_PALETTE.personal;
  }
  if (raw === "claudeagent" || raw.startsWith("claude")) {
    return ACCOUNT_PALETTE.work;
  }
  if (raw === "antigravity" || raw.includes("gemini")) {
    return ACCOUNT_PALETTE.gemini;
  }
  if (raw === "opencode" || raw.startsWith("opencode")) {
    return ACCOUNT_PALETTE.opencode;
  }
  return null;
}

export function resolveAccountMetaFromLimitId(accountId: string | null | undefined): AccountMeta {
  const raw = String(accountId || "")
    .trim()
    .toLowerCase();
  if (raw === "personal") return ACCOUNT_PALETTE.personal;
  if (raw === "claudia") return ACCOUNT_PALETTE.claudia;
  if (raw === "gemini") return ACCOUNT_PALETTE.gemini;
  if (raw === "opencode") return ACCOUNT_PALETTE.opencode;
  return ACCOUNT_PALETTE.work;
}
