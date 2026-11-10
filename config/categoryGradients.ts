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
