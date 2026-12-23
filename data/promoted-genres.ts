import type { CSSProperties } from "react";

export const promotedGenres = {
  manga: { name: "Manga", emoji: "🌸", color: "#f6afd1" },
  "novela-grafica": { name: "Novela gráfica", emoji: "💬", color: "#9ed0f6" },
  "comedia-romantica": { name: "Comedia romántica", emoji: "💌", color: "#ffb8a8" },
  "crimen-real": { name: "Crimen real", emoji: "🔎", color: "#acb8c5" },
  "divulgacion-cientifica": { name: "Divulgación científica", emoji: "🔬", color: "#7ce0d4" },
  ensayo: { name: "Ensayo", emoji: "🖋️", color: "#e9d39f" },
  espionaje: { name: "Espionaje", emoji: "🕵️", color: "#a5b88a" },
  "espionaje-historico": { name: "Espionaje histórico", emoji: "📜", color: "#d8b27f" },
  "fantasia-epica": { name: "Fantasía épica", emoji: "🐉", color: "#b0d889" },
  "fantasia-metaficcional": { name: "Fantasía metaficcional", emoji: "🪞", color: "#c2bbf6" },
  "fantasia-romantica": { name: "Fantasía romántica", emoji: "💗", color: "#f1a9bc" },
  "ficcion-contemporanea": { name: "Ficción contemporánea", emoji: "🏙️", color: "#b7d7ac" },
  "ficcion-historica": { name: "Ficción histórica", emoji: "⌛", color: "#f0bf80" },
  "ficcion-historica-romana": { name: "Ficción histórica romana", emoji: "🏛️", color: "#f0a285" },
  "ficcion-psicologica": { name: "Ficción psicológica", emoji: "🧩", color: "#aab0ed" },
  "folk-horror": { name: "Folk horror", emoji: "🌾", color: "#c3bc7d" },
  "historia-del-arte": { name: "Historia del arte", emoji: "🎨", color: "#f4cb70" },
  litrpg: { name: "LitRPG", emoji: "🎮", color: "#a3d8ef" },
  memorias: { name: "Memorias", emoji: "📸", color: "#eddab3" },
  "misterio-familiar": { name: "Misterio familiar", emoji: "🔐", color: "#c4c6a9" },
  "misterio-historico": { name: "Misterio histórico", emoji: "🗝️", color: "#d9c6a6" },
  mitologia: { name: "Mitología", emoji: "🏺", color: "#f1dd62" },
  "narrativa-contemporanea": { name: "Narrativa contemporánea", emoji: "☕", color: "#f3d9b2" },
  neurociencia: { name: "Neurociencia", emoji: "🧠", color: "#92e2b2" },
  "novela-historica-romana": { name: "Novela histórica romana", emoji: "🛡️", color: "#daaa91" },
  "novela-negra": { name: "Novela negra", emoji: "🌃", color: "#9daabd" },
  "poesia-contemporanea": { name: "Poesía contemporánea", emoji: "🪶", color: "#e4b7f4" },
  "romance-historico": { name: "Romance histórico", emoji: "🌹", color: "#ebb2a9" },
  romantasy: { name: "Romantasy", emoji: "🦋", color: "#d9abec" },
  "romantasy-gotico": { name: "Romantasy gótico", emoji: "🥀", color: "#c0a3cd" },
  "romantasy-mitologico": { name: "Romantasy mitológico", emoji: "🦢", color: "#ead0a2" },
  "saga-familiar": { name: "Saga familiar", emoji: "🌳", color: "#b9d1a2" },
  slasher: { name: "Slasher", emoji: "🎬", color: "#ef989e" },
  "teatro-contemporaneo": { name: "Teatro contemporáneo", emoji: "🎭", color: "#e4a4b9" },
  "terror-gotico": { name: "Terror gótico", emoji: "🕯️", color: "#b2a1c9" },
  "terror-sobrenatural": { name: "Terror sobrenatural", emoji: "👻", color: "#a9bbee" },
  "thriller-atmosferico": { name: "Thriller atmosférico", emoji: "🌫️", color: "#a9c7ce" },
  "thriller-psicologico": { name: "Thriller psicológico", emoji: "👁️", color: "#b2afd6" },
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
