/** "3d", "5h", "never": how long ago something last happened. */
export function formatSince(ts: number | null, now = Date.now()): string {
  if (!ts) return "never";
  const mins = Math.max(0, Math.floor((now - ts) / 60_000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** "in 3h 12m": when a usage window resets. */
export function formatReset(value: string | null | undefined, now = Date.now()): string {
  const at = value ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(at)) return "at an unknown time";
  const mins = Math.floor((at - now) / 60_000);
  if (mins <= 0) return "now";
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `in ${hours}h ${mins % 60}m`;
  return `in ${Math.floor(hours / 24)}d ${hours % 24}h`;
}
