import type { CSSProperties } from "react";

export const promotedGenres = {
  manga: { name: "Manga", emoji: "🌸", color: "#f6afd1" },
} as const;

export type PromotedGenreId = keyof typeof promotedGenres;
export const promotedGenreIds = Object.keys(promotedGenres) as PromotedGenreId[];

export function isPromotedGenre(id: string): id is PromotedGenreId {
  return Object.hasOwn(promotedGenres, id);
}

export function promotedGenreStyle(tone: string): CSSProperties | undefined {
  if (!isPromotedGenre(tone)) return;
  const { color } = promotedGenres[tone];
  return {
    "--tone": color,
    "--tone-ink": "var(--ink)",
    "--cover-color": color,
    "--cover-shadow": `color-mix(in srgb, ${color} 86%, var(--ink))`,
    "--cover-ink": "var(--ink)",
  } as CSSProperties;
}
