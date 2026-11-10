// Formats a total duration (course, parcours…) as "—", "X min", "Xh" or "Xh Ymin".
// Leftover seconds round up to the next minute so short content never shows "0 min".
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const totalMin = Math.ceil(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}h ${m}min`;
  if (h > 0) return `${h}h`;
  return `${m} min`;
}
