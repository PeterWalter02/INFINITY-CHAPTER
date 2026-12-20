import { additionalGenreIds, httpsUrl, withBookLinkScheme, type CatalogBook, type Genre } from "./catalog";
import { normalizeIsbn } from "./isbn";

export const maxImportBytes = 512 * 1024;
export const maxImportRows = 100;

export const importFields = {
  title: { label: "Título", header: "titulo" },
  author: { label: "Autoría", header: "autoria" },
  genre: { label: "Género principal", header: "genero" },
  additionalGenres: { label: "Géneros adicionales (separados por |)", header: "generos_adicionales" },
  isbn: { label: "ISBN", header: "isbn" },
  publisher: { label: "Editorial", header: "editorial" },
  publicationYear: { label: "Año de publicación", header: "anio" },
  pageCount: { label: "Páginas", header: "paginas" },
  language: { label: "Idioma", header: "idioma" },
  synopsis: { label: "Sinopsis", header: "sinopsis" },
  coverUrl: { label: "URL de la portada", header: "cover_image" },
  rating: { label: "Puntuación", header: "rating" },
  ratingSourceUrl: { label: "Enlace a la fuente (Goodreads)", header: "rating_source_url" },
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
  const pageCount = number("pageCount", 1000000);
  const language = text("language", 60) || undefined;
  const synopsis = text("synopsis", 2500) || undefined;
  const rawCover = values.coverUrl?.trim();
  const coverUrl = rawCover ? httpsUrl(rawCover)?.href : undefined;
  if (rawCover && !coverUrl) issues.push("Portada: introduce una URL HTTPS directa a la imagen.");
  const rawRating = values.rating?.trim();
  const rating = rawRating ? Number(rawRating.replace(",", ".")) : undefined;
  if (rawRating && (rating === undefined || !/^\d+(?:[.,]\d{1,2})?$/.test(rawRating) || rating < 1 || rating > 5)) {
    issues.push("Puntuación: usa un valor del 1 al 5, con hasta dos decimales.");
  }
  const ratingSourceUrl = withBookLinkScheme(values.ratingSourceUrl ?? "") || undefined;
  if (ratingSourceUrl && !httpsUrl(ratingSourceUrl)) issues.push("Enlace a la fuente: introduce una URL HTTPS válida.");
  const book: CatalogBook | undefined = !issues.length && genre ? {
    id: "", title, author, genre: genre.id, tone: genre.defaultCoverTone,
    additionalGenreIds: additionalGenreIds(genre.id, additionalIds),
    isbn, publisher, publicationYear, pageCount, language, synopsis, rating, ratingSourceUrl,
  } : undefined;
  return { book, coverUrl, issues };
}

type Duplicate = { isbn?: string; title: string; line?: number };

type ImportAssessment = { row: ImportRow; issues: string[]; book?: CatalogBook; coverUrl?: string };

export function assessImportRows(rows: readonly ImportRow[], genres: readonly Genre[], existing: readonly CatalogBook[]): ImportAssessment[] {
  const byIsbn = new Map<string, Duplicate>();
  const byTitleAuthor = new Map<string, Duplicate[]>();

  function key(book: CatalogBook) {
    return JSON.stringify([normalizeImportLabel(book.title), normalizeImportLabel(book.author)]);
  }

  function add(book: CatalogBook, line?: number) {
    const isbn = book.isbn ? normalizeIsbn(book.isbn) : undefined;
    const entry = { isbn, title: book.title, line };
    if (isbn) byIsbn.set(isbn, entry);
    const pair = key(book);
    const matches = byTitleAuthor.get(pair);
    if (matches) matches.push(entry);
    else byTitleAuthor.set(pair, [entry]);
  }

  existing.forEach((book) => add(book));
  return rows.map((row) => {
    const { book, coverUrl, issues } = prepareRow(row, genres);
    if (!book) return { row, issues, book: undefined };
    const match = (book.isbn ? byIsbn.get(book.isbn) : undefined)
      ?? byTitleAuthor.get(key(book))?.find((other) => !book.isbn || !other.isbn);
    if (match) {
      const method = match.isbn && match.isbn === book.isbn ? "ISBN" : "título y autoría";
      return { row, book: undefined, issues: [match.line
        ? `Duplicado por ${method} de la fila ${match.line} del archivo.`
        : `Ya existe «${match.title}» en el catálogo (coincidencia por ${method}).`] };
    }
    add(book, row.line);
    return { row, issues, book, coverUrl };
  });
}
