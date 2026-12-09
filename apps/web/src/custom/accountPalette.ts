export type AccountKey = "work" | "claudia" | "personal" | "gemini" | "opencode";

export interface AccountMeta {
  readonly key: AccountKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly tintBorder: string;
  readonly tintGlow: string;
}

// Account accents synced with ~/.t3/userdata/settings.json
export const ACCOUNT_PALETTE: Record<AccountKey, AccountMeta> = {
  work: {
    key: "work",
    label: "Work",
    shortLabel: "W",
    color: "#ff6f00",
    tintBorder: "rgba(255, 111, 0, 0.44)",
    tintGlow: "rgba(255, 111, 0, 0.16)",
  },
  personal: {
    key: "personal",
    label: "Personal",
    shortLabel: "P",
    color: "#dc2626",
    tintBorder: "rgba(220, 38, 38, 0.46)",
    tintGlow: "rgba(220, 38, 38, 0.16)",
  },
  claudia: {
    key: "claudia",
    label: "Claudia",
    shortLabel: "C",
    color: "#009c3d",
    tintBorder: "rgba(0, 156, 61, 0.46)",
    tintGlow: "rgba(0, 156, 61, 0.16)",
  },
  gemini: {
    key: "gemini",
    label: "Gemini",
    shortLabel: "G",
    color: "#38bdf8",
    tintBorder: "rgba(56, 189, 248, 0.44)",
    tintGlow: "rgba(56, 189, 248, 0.16)",
  },
  opencode: {
    key: "opencode",
    label: "OpenCode",
    shortLabel: "O",
    color: "#a1a1aa",
    tintBorder: "rgba(161, 161, 170, 0.42)",
    tintGlow: "rgba(161, 161, 170, 0.14)",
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
