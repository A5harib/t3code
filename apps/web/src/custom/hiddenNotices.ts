/**
 * "MCP server X needs a sign-in" shows once per plugin server on every new session. A sign-in an
 * agent asked for on the user's behalf still shows.
 */
export function isHiddenNotice(item: {
  readonly type: string;
  readonly mcpSignIn?: { readonly requested?: boolean } | undefined;
}): boolean {
  return item.type === "system_notice" && item.mcpSignIn !== undefined && !item.mcpSignIn.requested;
}
