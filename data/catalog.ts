export const genres = [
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
] as const;

export type GenreId = (typeof genres)[number]["id"];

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
};

export function getGenre(genreId: GenreId) {
  return genres.find((genre) => genre.id === genreId)!;
}

export const readingStores = {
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

export function bookHref(id: string) {
  return `/libros/${id}`;
}

export const ratingFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

export type CatalogBook = {
  id: string;
  title: string;
  author: string;
  genre: GenreId;
  synopsis?: string;
  rating?: number;
  ratingSourceUrl?: string;
  readingLinks?: ReadingLinks;
  tone: keyof typeof coverTones;
  featured?: boolean;
  coverImage?: string;
  coverPath?: string;
  editorialKey?: string;
};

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
