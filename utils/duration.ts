// Formats a duration (video, course, parcours…) exactly as "Xh Ymin Zs", with no rounding.
// Zero parts are omitted ("1h 30s", "45s", "2h"); empty/zero durations show "—".
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}min`);
  if (s > 0) parts.push(`${s}s`);
  return parts.join(" ");
}
