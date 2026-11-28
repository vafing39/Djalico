// Brand gradient per category title, used for "À la une" cards and for the
// default cover shown when a video / course / parcours has no image.
export const CATEGORY_GRADIENTS: Record<string, [string, string]> = {
  Guitare: ["#0E2B45", "#1A5F9A"],
  Piano: ["#2E4A1E", "#5A8A3C"],
  Saxophone: ["#1a3d5c", "#2A7FA5"],
  Trompette: ["#7B4F2E", "#C4813D"],
  Basse: ["#0D3348", "#1E6B8A"],
  Balafon: ["#5C2E00", "#A0522D"],
};

export const DEFAULT_GRADIENT: [string, string] = ["#0E2B45", "#1A5F9A"];

export function getCategoryGradient(categoryTitle?: string | null): [string, string] {
  return (categoryTitle && CATEGORY_GRADIENTS[categoryTitle]) || DEFAULT_GRADIENT;
}

/** Lowercase, accent-free key for a category title ("Théorie" → "theorie"). */
export function categoryKey(title?: string | null): string {
  return (title ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

// Accent color per category, used for its icon.
export const CATEGORY_COLORS: Record<string, string> = {
  guitare: "#E07A2E",
  basse: "#8E44AD",
  piano: "#2E8B57",
  saxophone: "#D4A017",
  trompette: "#C0392B",
  balafon: "#A0522D",
  percussions: "#D35400",
  theorie: "#2A7FA5",
};

export const DEFAULT_CATEGORY_COLOR = "#0E2B45";

export function getCategoryColor(title?: string | null): string {
  return CATEGORY_COLORS[categoryKey(title)] ?? DEFAULT_CATEGORY_COLOR;
}
