/* oxlint-disable t3code/no-untranslated-copy -- a personal layer that stays English, so upstream catalogs never conflict on a rebase */
export interface AccountMeta {
  readonly label: string;
  readonly color: string;
}

const WORK: AccountMeta = { label: "Work", color: "#ff6f00" };

/** The same account colors T3 uses in ~/.t3/userdata/settings.json. */
const ACCOUNTS: Readonly<Record<string, AccountMeta>> = {
  work: WORK,
  personal: { label: "Personal", color: "#dc2626" },
  claudia: { label: "Claudia", color: "#009c3d" },
  gemini: { label: "Gemini", color: "#38bdf8" },
  opencode: { label: "OpenCode", color: "#a1a1aa" },
};

export function resolveAccountMeta(accountId: string): AccountMeta {
  return ACCOUNTS[accountId.trim().toLowerCase()] ?? WORK;
}
