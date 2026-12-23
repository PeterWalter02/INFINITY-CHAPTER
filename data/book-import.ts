import { additionalGenreIds, coverTones, httpsUrl, isReleaseDate, readingStores, readingUrl, withBookLinkScheme, type CatalogBook, type CoverTone, type Genre, type GenreId, type ReadingLinks, type ReadingStore } from "./catalog";
import { normalizeIsbn } from "./isbn";

export const maxImportBytes = 512 * 1024;
export const maxImportRows = 100;

export const importFields = {
  title: { label: "Título", header: "titulo" },
  author: { label: "Autoría", header: "autoria" },
  genre: { label: "Género principal", header: "genero" },
  additionalGenres: { label: "Géneros adicionales (separados por |)", header: "generos_adicionales" },
  subgenre: { label: "Subgénero", header: "subgenero" },
  isbn: { label: "ISBN", header: "isbn" },
  publisher: { label: "Editorial", header: "editorial" },
  publicationYear: { label: "Año de publicación", header: "anio" },
  releaseDate: { label: "Fecha para Novedades (AAAA-MM-DD)", header: "fecha_novedad" },
  pageCount: { label: "Páginas", header: "paginas" },
  language: { label: "Idioma", header: "idioma" },
  synopsis: { label: "Sinopsis", header: "sinopsis" },
  coverUrl: { label: "URL o ruta de la portada", header: "cover_image" },
  rating: { label: "Puntuación", header: "rating" },
  ratingSourceUrl: { label: "Enlace a la fuente (Goodreads)", header: "rating_source_url" },
  readingLinks: { label: "Enlaces de lectura (JSON)", header: "reading_links" },
  tone: { label: "Color de la base", header: "tone" },
  featured: { label: "Destacado (sí/no)", header: "featured" },
} as const;

export type ImportField = keyof typeof importFields;
export const importFieldKeys = Object.keys(importFields) as ImportField[];
export type ImportRow = { line: number; values: Partial<Record<ImportField, string>> };
export type ImportPreview = { rows: ImportRow[]; ignoredColumns: string[] };

export function normalizeImportLabel(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/gu, " ");
}

export function resolveImportGenre(value: string, genres: readonly Genre[]) {
  return genres.find((genre) => genre.id === value.trim())
    ?? genres.find((genre) => normalizeImportLabel(genre.name) === normalizeImportLabel(value));
}

function parseReadingLinks(value: string, issues: string[]): ReadingLinks | undefined {
  const raw = value.trim();
  if (!raw) return;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { /* Report the invalid cell below. */ }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    issues.push('Enlaces de lectura: usa un objeto JSON, por ejemplo {"goodreads":"https://www.goodreads.com/book/show/123"}.');
    return;
  }
  const links: ReadingLinks = {};
  for (const [key, link] of Object.entries(parsed)) {
    if (!Object.hasOwn(readingStores, key)) {
      issues.push(`Enlaces de lectura: «${key}» no es una plataforma admitida.`);
      continue;
    }
    const store = key as ReadingStore;
    const normalized = typeof link === "string" ? withBookLinkScheme(link) : "";
    if (!readingUrl(store, normalized)) {
      issues.push(`Enlaces de lectura: introduce una URL HTTPS válida de ${readingStores[store].name}.`);
      continue;
    }
    links[store] = normalized;
  }
  return links;
}

const storedCoverPath = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.(?:jpg|png|webp)$/;

function parseImportReleaseDate(value: string, issues: string[]) {
  if (!value) return;
  const spanishDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const date = spanishDate ? `${spanishDate[3]}-${spanishDate[2].padStart(2, "0")}-${spanishDate[1].padStart(2, "0")}` : value;
  if (isReleaseDate(date)) return date;
  issues.push("Fecha para Novedades: indica una fecha válida en formato AAAA-MM-DD o DD/MM/AAAA.");
}

function prepareRow(row: ImportRow, genres: readonly Genre[]) {
  const { values } = row;
  const issues: string[] = [];

  function text(field: ImportField, maxLength: number, required = false) {
    const value = values[field]?.trim() ?? "";
    if (required && !value) issues.push(`${importFields[field].label}: es obligatorio.`);
    if (value.length > maxLength) issues.push(`${importFields[field].label}: máximo ${maxLength} caracteres.`);
    return value;
  }

  function number(field: "publicationYear" | "pageCount", max: number) {
    const value = values[field]?.trim();
    if (!value) return;
    const parsed = Number(value);
    if (!/^\d+$/.test(value) || !Number.isInteger(parsed) || parsed < 1 || parsed > max) {
      issues.push(`${importFields[field].label}: usa un número entero entre 1 y ${max}.`);
      return;
    }
    return parsed;
  }

  const title = text("title", 140, true);
  const author = text("author", 100, true);
  const genreValue = values.genre?.trim() ?? "";
  const genre = resolveImportGenre(genreValue, genres);
  if (!genre) issues.push(genreValue ? `Género «${genreValue}»: no existe en el catálogo.` : "Elige un género.");
  const additionalIds = values.additionalGenres?.split("|").map((value) => value.trim()).filter(Boolean).flatMap((value) => {
    const additional = resolveImportGenre(value, genres);
    if (additional) return [additional.id];
    issues.push(`Género adicional «${value}»: no existe en el catálogo.`);
    return [];
  });
  const rawIsbn = text("isbn", 32);
  const isbn = rawIsbn ? normalizeIsbn(rawIsbn) : undefined;
  if (rawIsbn && !isbn) issues.push("ISBN: introduce un ISBN-10 o ISBN-13 válido, o déjalo vacío.");
  const publisher = text("publisher", 200) || undefined;
  const publicationYear = number("publicationYear", 9999);
  const releaseDate = parseImportReleaseDate(values.releaseDate?.trim() ?? "", issues);
  const subgenre = text("subgenre", 60) || undefined;
  const pageCount = number("pageCount", 1000000);
  const language = text("language", 60) || undefined;
  const synopsis = text("synopsis", 2500) || undefined;
  const rawCover = values.coverUrl?.trim();
  const coverUrl = rawCover ? httpsUrl(rawCover)?.href : undefined;
  const coverPath = rawCover && storedCoverPath.test(rawCover) ? rawCover : undefined;
  if (rawCover && !coverUrl && !coverPath) issues.push("Portada: introduce la URL HTTPS de la imagen o su ruta en el almacén de portadas.");
  const rawRating = values.rating?.trim();
  const rating = rawRating ? Number(rawRating.replace(",", ".")) : undefined;
  if (rawRating && (rating === undefined || !/^\d+(?:[.,]\d{1,2})?$/.test(rawRating) || rating < 1 || rating > 5)) {
    issues.push("Puntuación: usa un valor del 1 al 5, con hasta dos decimales.");
  }
  const ratingSourceUrl = withBookLinkScheme(values.ratingSourceUrl ?? "") || undefined;
  if (ratingSourceUrl && !httpsUrl(ratingSourceUrl)) issues.push("Enlace a la fuente: introduce una URL HTTPS válida.");
  const readingLinks = parseReadingLinks(values.readingLinks ?? "", issues);
  const rawTone = normalizeImportLabel(values.tone ?? "");
  const tone = (Object.keys(coverTones) as CoverTone[]).find((key) => key === rawTone || normalizeImportLabel(coverTones[key]) === rawTone);
  if (rawTone && !tone) issues.push("Color de la base: elige un color de la paleta del catálogo.");
  const rawFeatured = normalizeImportLabel(values.featured ?? "");
  const featured = ["si", "true", "t", "1", "verdadero"].includes(rawFeatured);
  if (rawFeatured && !featured && !["no", "false", "f", "0", "falso"].includes(rawFeatured)) issues.push("Destacado: usa sí/no, true/false o 1/0.");
  const book: CatalogBook | undefined = !issues.length && genre ? {
    id: "", title, author, genre: genre.id, tone: tone ?? genre.defaultCoverTone, featured,
    additionalGenreIds: additionalGenreIds(genre.id, additionalIds),
    isbn, publisher, publicationYear, releaseDate, subgenre, pageCount, language, synopsis, rating, ratingSourceUrl, readingLinks,
  } : undefined;
  return { book, coverUrl, coverPath, issues };
}

export type ImportStatus = "create" | "update" | "review";

export type ImportUpdate = {
  isbn?: string;
  publisher?: string;
  publicationYear?: number;
  releaseDate?: string;
  subgenre?: string;
  pageCount?: number;
  language?: string;
  synopsis?: string;
  rating?: number;
  ratingSourceUrl?: string;
  coverUrl?: string;
  coverPath?: string;
  additionalGenreIds?: readonly GenreId[];
  readingLinks?: ReadingLinks;
};

export type ImportAssessment = {
  row: ImportRow;
  issues: string[];
  status: ImportStatus;
  book?: CatalogBook;
  existing?: CatalogBook;
  update?: ImportUpdate;
  coverUrl?: string;
  coverPath?: string;
};

export function buildImportUpdate(existing: CatalogBook, draft: CatalogBook, coverUrl?: string, coverPath?: string): ImportUpdate {
  const update: ImportUpdate = {};
  if (!existing.isbn?.trim() && draft.isbn) update.isbn = draft.isbn;
  if (!existing.publisher?.trim() && draft.publisher) update.publisher = draft.publisher;
  if (existing.publicationYear === undefined && draft.publicationYear !== undefined) update.publicationYear = draft.publicationYear;
  if (!existing.releaseDate && draft.releaseDate) update.releaseDate = draft.releaseDate;
  if (!existing.subgenre?.trim() && draft.subgenre) update.subgenre = draft.subgenre;
  if (existing.pageCount === undefined && draft.pageCount !== undefined) update.pageCount = draft.pageCount;
  if (!existing.language?.trim() && draft.language) update.language = draft.language;
  if (!existing.synopsis?.trim() && draft.synopsis) update.synopsis = draft.synopsis;
  if (existing.rating === undefined && draft.rating !== undefined) update.rating = draft.rating;
  if (!existing.ratingSourceUrl?.trim() && draft.ratingSourceUrl && (existing.rating !== undefined || update.rating !== undefined)) {
    update.ratingSourceUrl = draft.ratingSourceUrl;
  }
  if (!existing.coverPath && !existing.coverImage && (coverUrl || coverPath)) {
    if (coverUrl) update.coverUrl = coverUrl;
    if (coverPath) update.coverPath = coverPath;
  }
  const mergedGenres = additionalGenreIds(existing.genre, [...(existing.additionalGenreIds ?? []), ...(draft.additionalGenreIds ?? [])]);
  if (mergedGenres.length) update.additionalGenreIds = mergedGenres;
  const mergedLinks: ReadingLinks = { ...draft.readingLinks, ...existing.readingLinks };
  if (Object.keys(mergedLinks).length) update.readingLinks = mergedLinks;
  return update;
}

export function previewImportUpdate(existing: CatalogBook, update: ImportUpdate): CatalogBook {
  return {
    ...existing,
    isbn: update.isbn ?? existing.isbn,
    publisher: update.publisher ?? existing.publisher,
    publicationYear: update.publicationYear ?? existing.publicationYear,
    releaseDate: update.releaseDate ?? existing.releaseDate,
    subgenre: update.subgenre ?? existing.subgenre,
    pageCount: update.pageCount ?? existing.pageCount,
    language: update.language ?? existing.language,
    synopsis: update.synopsis ?? existing.synopsis,
    rating: update.rating ?? existing.rating,
    ratingSourceUrl: update.ratingSourceUrl ?? existing.ratingSourceUrl,
    additionalGenreIds: update.additionalGenreIds ?? existing.additionalGenreIds,
    readingLinks: update.readingLinks ?? existing.readingLinks,
  };
}

type Duplicate = { isbn?: string; title: string; line?: number; id?: string };

export function assessImportRows(rows: readonly ImportRow[], genres: readonly Genre[], existing: readonly CatalogBook[]): ImportAssessment[] {
  const byIsbn = new Map<string, Duplicate>();
  const byTitleAuthor = new Map<string, Duplicate[]>();
  const byExistingIdentity = new Map<string, CatalogBook[]>();
  const seenExisting = new Map<string, number>();

  function key(book: Pick<CatalogBook, "title" | "author">) {
    return JSON.stringify([normalizeImportLabel(book.title), normalizeImportLabel(book.author)]);
  }

  function add(book: CatalogBook, line?: number) {
    const isbn = book.isbn ? normalizeIsbn(book.isbn) : undefined;
    const entry: Duplicate = { isbn, title: book.title, line, id: line ? undefined : book.id };
    if (isbn) byIsbn.set(isbn, entry);
    const pair = key(book);
    const matches = byTitleAuthor.get(pair);
    if (matches) matches.push(entry);
    else byTitleAuthor.set(pair, [entry]);
  }

  existing.forEach((book) => {
    add(book);
    const pair = key(book);
    const matches = byExistingIdentity.get(pair);
    if (matches) matches.push(book);
    else byExistingIdentity.set(pair, [book]);
  });

  return rows.map((row) => {
    const { book, coverUrl, coverPath, issues } = prepareRow(row, genres);
    if (!book || issues.length) {
      return { row, status: "review" as const, issues: issues.length ? issues : ["No se pudo preparar la fila."] };
    }
    const pair = key(book);
    const candidates = byExistingIdentity.get(pair) ?? [];
    if (candidates.length > 1) {
      return { row, status: "review" as const, issues: ["Hay varios libros con ese título y autoría en el catálogo; revisa cuál actualizar."] };
    }
    const matched = candidates[0];
    if (matched) {
      const previousLine = seenExisting.get(matched.id);
      if (previousLine !== undefined) {
        return { row, status: "review" as const, issues: [`Duplicado por título y autoría de la fila ${previousLine} del archivo (${matched.title}).`] };
      }
      const isbnConflict = book.isbn ? byIsbn.get(book.isbn) : undefined;
      if (isbnConflict && isbnConflict.id !== matched.id) {
        const message = isbnConflict.line
          ? `El ISBN coincide con la fila ${isbnConflict.line} del archivo, que no es el mismo libro.`
          : `El ISBN ya pertenece a «${isbnConflict.title}» en el catálogo.`;
        return { row, status: "review" as const, issues: [message] };
      }
      seenExisting.set(matched.id, row.line);
      if (book.isbn) add({ ...matched, isbn: book.isbn }, row.line);
      const update = buildImportUpdate(matched, book, coverUrl, coverPath);
      return { row, issues, status: "update" as const, existing: matched, update, coverUrl, coverPath };
    }
    const match = (book.isbn ? byIsbn.get(book.isbn) : undefined)
      ?? byTitleAuthor.get(pair)?.find((other) => !book.isbn || !other.isbn);
    if (match) {
      const method = match.isbn && book.isbn && match.isbn === book.isbn ? "ISBN" : "título y autoría";
      return { row, status: "review" as const, issues: [match.line
        ? `Duplicado por ${method} de la fila ${match.line} del archivo.`
        : `Ya existe «${match.title}» en el catálogo (coincidencia por ${method}).`] };
    }
    add(book, row.line);
    return { row, issues, status: "create" as const, book, coverUrl, coverPath };
  });
}
