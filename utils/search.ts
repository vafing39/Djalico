// Lowercases and strips accents so "Débutant" and "debutant" compare equal.
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// True when every word of `query` appears in at least one of `fields`, in any order
// (e.g. "guitare debutant" matches title "Guitare" + category "Débutant").
// An empty query matches everything.
export function matchesSearch(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fields.filter(Boolean).map((f) => normalize(f as string));
  return words.every((word) => haystack.some((field) => field.includes(word)));
}
