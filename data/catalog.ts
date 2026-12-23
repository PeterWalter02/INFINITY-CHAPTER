import { promotedGenreIds, promotedGenres, type PromotedGenreId } from "./promoted-genres";

export const genreIcons = ["sparkles", "heart", "key", "orbit", "waves", "bolt", "moon", "sun", "arch", "leaf", "book", "comedia", "teatral", "poetico", "rainbow",
  "compass", "community", "masks", "bookmark", "columns", "brain", "rocket", ...promotedGenreIds] as const;
export type GenreIcon = (typeof genreIcons)[number];

const promotedToneLabels = Object.fromEntries(promotedGenreIds.map((id) => [id, `Paleta: ${promotedGenres[id].name}`])) as Record<PromotedGenreId, string>;

export const literaryToneLabels = {
  terracotta: "Terracota",
  heather: "Malva rosado",
  petrol: "Azul petróleo",
  carmine: "Carmín",
  denim: "Azul tinta",
  periwinkle: "Bígaro",
  vellum: "Pergamino",
  ...promotedToneLabels,
} as const;

export const genreTones = ["sage", "rose", "slate", "lilac", "blue", "sand", "wine", "sunshine", "clay", "mint", "lime",
  ...Object.keys(literaryToneLabels) as (keyof typeof literaryToneLabels)[]] as const;
export type GenreTone = (typeof genreTones)[number];

export const genres: readonly Genre[] = [
  { id: "fantasia", name: "Fantasía", icon: "sparkles", tone: "sage", defaultCoverTone: "sage" },
  { id: "romance", name: "Romance", icon: "heart", tone: "rose", defaultCoverTone: "coral" },
  { id: "misterio", name: "Misterio", icon: "key", tone: "slate", defaultCoverTone: "ink" },
  { id: "ciencia-ficcion", name: "Ciencia ficción", icon: "orbit", tone: "lilac", defaultCoverTone: "violet" },
  { id: "drama", name: "Drama", icon: "waves", tone: "blue", defaultCoverTone: "ocean" },
  { id: "thriller", name: "Thriller", icon: "bolt", tone: "sand", defaultCoverTone: "amber" },
  { id: "terror", name: "Terror", icon: "moon", tone: "wine", defaultCoverTone: "burgundy" },
  { id: "juvenil", name: "Juvenil", icon: "sun", tone: "sunshine", defaultCoverTone: "gold" },
  { id: "historica", name: "Novela histórica", icon: "arch", tone: "clay", defaultCoverTone: "sepia" },
  { id: "no-ficcion", name: "No ficción", icon: "leaf", tone: "mint", defaultCoverTone: "teal" },
  { id: "infantil", name: "Infantil", icon: "rocket", tone: "lime", defaultCoverTone: "lime" },
];

export type GenreId = string;
export const prideGenreId = "lgbtiq";

export const coverTones = {
  sage: "Verde salvia claro",
  forest: "Verde bosque",
  coral: "Coral",
  ink: "Tinta",
  violet: "Violeta",
  ocean: "Azul océano",
  amber: "Ámbar",
  burgundy: "Granate",
  gold: "Dorado",
  sepia: "Sepia",
  teal: "Verde petróleo",
  lime: "Verde lima",
  ...literaryToneLabels,
};

export type CoverTone = keyof typeof coverTones;

export type Genre = {
  id: string;
  name: string;
  icon: GenreIcon;
  tone: GenreTone;
  defaultCoverTone: CoverTone;
};

export function getGenre(genreId: GenreId, available: readonly Genre[] = genres): Genre {
  return available.find((genre) => genre.id === genreId) ?? {
    id: genreId,
    name: "Sin clasificar",
    icon: "book",
    tone: "slate",
    defaultCoverTone: "ink",
  };
}

export const readingStores = {
  goodreads: { name: "Goodreads", domain: "goodreads.com", format: "Reseñas", searchPath: "/search" },
  fnac: { name: "Fnac", domain: "fnac.es", format: "Papel", searchPath: "/SearchResult/ResultList.aspx" },
  casa_del_libro: { name: "Casa del Libro", domain: "casadellibro.com", format: "Papel", searchPath: "/libros" },
  amazon: { name: "Amazon", domain: "amazon.es", format: "Papel", searchPath: "/s" },
  kindle: { name: "Kindle", domain: "amazon.es", format: "Digital", searchPath: "/s" },
} as const;

export type ReadingStore = keyof typeof readingStores;
export type ReadingLinks = Partial<Record<ReadingStore, string>>;
export const readingStoreKeys = Object.keys(readingStores) as ReadingStore[];

export function withBookLinkScheme(value: string) {
  const text = value.trim();
  return text ? `https://${text.replace(/^(?:https:)?\/\//i, "")}` : "";
}

export function httpsUrl(value: string) {
  const text = value.trim();
  if (text.length > 2048 || !/^https:\/\/[a-zA-Z\d][a-zA-Z\d.-]*\.[a-zA-Z]{2,}(?:[/?#][^\s\\]*)?$/.test(text)) return;
  return URL.canParse(text) ? new URL(text) : undefined;
}

export function readingUrl(store: ReadingStore, value: string) {
  const url = httpsUrl(value);
  const { domain } = readingStores[store];
  return url && (url.hostname === domain || url.hostname === `www.${domain}`) ? url : undefined;
}

export function goodreadsBookUrl(value: string) {
  const url = readingUrl("goodreads", value);
  return url && /^\/book\/show\/[1-9]\d*(?:[.-][^/]+)?\/?$/.test(url.pathname) ? url : undefined;
}

export function bookGoodreadsLink(book: Pick<CatalogBook, "readingLinks" | "ratingSourceUrl">) {
  return readingUrl("goodreads", book.readingLinks?.goodreads ?? "") ?? goodreadsBookUrl(book.ratingSourceUrl ?? "");
}

export function bookHref(id: string) {
  return `/libros/${id}`;
}

export function isReleaseDate(value: string) {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

export const ratingFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

export type CatalogBook = {
  id: string;
  title: string;
  author: string;
  genre: GenreId;
  additionalGenreIds?: readonly GenreId[];
  synopsis?: string;
  isbn?: string;
  publisher?: string;
  publicationYear?: number;
  releaseDate?: string | null;
  subgenre?: string | null;
  pageCount?: number;
  language?: string;
  rating?: number;
  ratingSourceUrl?: string;
  readingLinks?: ReadingLinks;
  tone: CoverTone;
  featured?: boolean;
  coverImage?: string;
  coverPath?: string;
  editorialKey?: string;
};

type BookGenres = Pick<CatalogBook, "genre" | "additionalGenreIds">;

export function additionalGenreIds(primary: GenreId, ids: readonly GenreId[] = []) {
  return [...new Set(ids)].filter((id) => id !== primary).sort();
}

export function bookGenreIds(book: BookGenres) {
  return [book.genre, ...additionalGenreIds(book.genre, book.additionalGenreIds)];
}

export function hasBookGenre(book: BookGenres, id: GenreId) {
  return book.genre === id || (book.additionalGenreIds?.includes(id) ?? false);
}

export function countBooksByGenre(books: readonly BookGenres[]) {
  const counts = new Map<GenreId, number>();
  for (const book of books) {
    for (const id of bookGenreIds(book)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

// Obras publicadas con portadas ilustradas propias y sin puntuaciones iniciales.
export const initialBooks: readonly CatalogBook[] = [
  { id: "el-hobbit", title: "El hobbit", author: "J. R. R. Tolkien", genre: "fantasia", tone: "sage", featured: true },
  { id: "orgullo-y-prejuicio", title: "Orgullo y prejuicio", author: "Jane Austen", genre: "romance", tone: "coral", featured: true },
  { id: "el-sabueso-de-los-baskerville", title: "El sabueso de los Baskerville", author: "Arthur Conan Doyle", genre: "misterio", tone: "ink", featured: true },
  { id: "dune", title: "Dune", author: "Frank Herbert", genre: "ciencia-ficcion", tone: "violet", featured: true },
  { id: "la-casa-de-bernarda-alba", title: "La casa de Bernarda Alba", author: "Federico García Lorca", genre: "drama", tone: "ocean", featured: true },
  { id: "la-chica-del-tren", title: "La chica del tren", author: "Paula Hawkins", genre: "thriller", tone: "amber" },
  { id: "dracula", title: "Drácula", author: "Bram Stoker", genre: "terror", tone: "burgundy" },
  { id: "los-juegos-del-hambre", title: "Los juegos del hambre", author: "Suzanne Collins", genre: "juvenil", tone: "gold" },
  { id: "los-pilares-de-la-tierra", title: "Los pilares de la Tierra", author: "Ken Follett", genre: "historica", tone: "sepia" },
  { id: "el-infinito-en-un-junco", title: "El infinito en un junco", author: "Irene Vallejo", genre: "no-ficcion", tone: "teal" },
];
