import { createClient } from "@supabase/supabase-js";
import { additionalGenreIds, bookGenreIds, coverTones, genreIcons, genreTones, httpsUrl, isReleaseDate, readingStoreKeys, readingStores, readingUrl, withBookLinkScheme, type CatalogBook, type CoverTone, type Genre, type ReadingLinks } from "./catalog";
import { normalizeIsbn } from "./isbn";
import { coverExtension, maxCoverSize } from "./book-cover-files";
import type { CompletionPatch } from "./book-completion";
import type { ImportUpdate } from "./book-import";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && publicKey ? createClient(url, publicKey) : null;

const coverBucket = "book-covers";
// Select the public row so pre-migration deployments omit the new nullable fields.
const bookColumns = "*,book_genres(genre_id)";
const genreColumns = "id,name,icon,tone,default_cover_tone";
const pageSize = 100;

function client() {
  if (!supabase) throw new Error("Falta configurar la conexión con Supabase.");
  return supabase;
}

export function publicBookCoverUrl(path: string) {
  return client().storage.from(coverBucket).getPublicUrl(path).data.publicUrl;
}

type BookRow = Pick<CatalogBook, "id" | "title" | "author" | "genre" | "tone"> & {
  rating: number | null;
  featured: boolean;
  cover_image: string | null;
  editorial_key: string | null;
  synopsis?: string | null;
  rating_source_url?: string | null;
  reading_links?: ReadingLinks;
  isbn?: string | null;
  publisher?: string | null;
  publication_year?: number | null;
  release_date?: string | null;
  subgenre?: string | null;
  page_count?: number | null;
  language?: string | null;
  book_genres: { genre_id: string }[];
};

function toBook(row: BookRow): CatalogBook {
  const { id, title, author, genre, tone, featured, cover_image, editorial_key, rating, synopsis, rating_source_url, reading_links, isbn, publisher, publication_year, page_count, language, book_genres } = row;
  return {
    id, title, author, genre, tone, featured,
    additionalGenreIds: additionalGenreIds(genre, book_genres.map(({ genre_id }) => genre_id)),
    synopsis: synopsis ?? undefined,
    isbn: isbn ?? undefined,
    publisher: publisher ?? undefined,
    publicationYear: publication_year ?? undefined,
    releaseDate: row.release_date ?? undefined,
    subgenre: row.subgenre ?? undefined,
    pageCount: page_count ?? undefined,
    language: language ?? undefined,
    rating: rating ?? undefined,
    ratingSourceUrl: rating_source_url ?? undefined,
    readingLinks: reading_links,
    editorialKey: editorial_key ?? undefined,
    coverPath: cover_image ?? undefined,
    coverImage: cover_image ? publicBookCoverUrl(cover_image) : undefined,
  };
}

type GenreRow = {
  id: string;
  name: string;
  icon: Genre["icon"];
  tone: Genre["tone"];
  default_cover_tone: Genre["defaultCoverTone"];
};

function toGenre(row: GenreRow): Genre {
  return { id: row.id, name: row.name, icon: row.icon, tone: row.tone, defaultCoverTone: row.default_cover_tone };
}

async function requireEditor(db: ReturnType<typeof client>) {
  const { data: canEdit, error: permissionError } = await db.rpc("can_edit_catalog");
  if (permissionError || !canEdit) throw new Error("Tu cuenta no tiene permiso para editar el catálogo. Comprueba tu sesión.");
}

export async function listGenres(signal: AbortSignal) {
  const { data, error } = await client().from("genres").select(genreColumns).order("name").abortSignal(signal);
  if (error) throw error;
  return data.map(toGenre);
}

export async function findGenres(ids: readonly string[]) {
  const { data, error } = await client().from("genres").select(genreColumns)
    .in("id", ids).abortSignal(AbortSignal.timeout(6000));
  if (error) throw error;
  return data.map(toGenre);
}

export async function persistGenre(genre: Genre, originalId?: string) {
  const db = client();
  await requireEditor(db);

  const id = genre.id.trim();
  const name = genre.name.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 40) {
    throw new Error("El identificador solo permite letras minúsculas, números y guiones, con 40 caracteres como máximo.");
  }
  if (!name || name.length > 40) throw new Error("El nombre del género debe tener entre 1 y 40 caracteres.");
  if (!genreIcons.includes(genre.icon)) throw new Error("Elige un icono de la lista.");
  if (!genreTones.includes(genre.tone)) throw new Error("Elige un color de la lista.");
  if (!Object.hasOwn(coverTones, genre.defaultCoverTone)) throw new Error("Elige un color de portada de la lista.");

  const values = { name, icon: genre.icon, tone: genre.tone, default_cover_tone: genre.defaultCoverTone };
  const table = db.from("genres");
  const query = originalId ? table.update(values).eq("id", originalId) : table.insert({ id, ...values });
  const { data, error } = await query.select(genreColumns).single();
  if (error) {
    if (error.code === "23505") throw new Error("Ya existe un género con ese identificador.");
    throw new Error("No se pudo guardar el género. Comprueba la conexión y que tu cuenta siga autorizada.");
  }
  return toGenre(data);
}

export async function removeGenre(id: string) {
  const db = client();
  await requireEditor(db);
  const { error } = await db.from("genres").delete().eq("id", id).select("id").single();
  if (error?.code === "23503") throw new Error("No se puede borrar: este género todavía tiene libros. Reasígnalos primero.");
  if (error) throw new Error("No se pudo eliminar el género. Comprueba la conexión y que tu cuenta siga autorizada.");
}

export async function listBooks(signal: AbortSignal) {
  const books = new Map<string, CatalogBook>();
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client().from("books").select(bookColumns)
      .order("title").order("id").range(offset, offset + pageSize - 1).abortSignal(signal);
    if (error) throw error;
    for (const row of data) books.set(row.id, toBook(row));
    if (data.length < pageSize) return [...books.values()];
  }
}

export async function findPublicBook(id: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null;
  const { data, error } = await client().from("books").select(bookColumns)
    .eq("id", id).abortSignal(AbortSignal.timeout(6000)).maybeSingle();
  if (error) throw error;
  return data ? toBook(data) : null;
}

function missingReleaseFields(error: { code: string; message: string }) {
  return error.code === "42703" && error.message.includes("release_date");
}

// `undefined` means the previous schema is still in use, not an empty selection.
export async function listReleaseBooks(today: string) {
  if (!supabase) return;
  const books = new Map<string, CatalogBook>();
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("books").select(bookColumns)
      .not("release_date", "is", null).lte("release_date", today)
      .order("release_date", { ascending: false }).order("id")
      .range(offset, offset + pageSize - 1).abortSignal(AbortSignal.timeout(6000));
    if (error && offset === 0 && missingReleaseFields(error)) return;
    if (error) throw error;
    for (const row of data) books.set(row.id, toBook(row as BookRow));
    if (data.length < pageSize) return [...books.values()];
  }
}

export async function findReleaseBookId(editorialKey: string, isbn: string): Promise<string | null | undefined> {
  if (!supabase) return;
  const { data, error } = await supabase.from("books").select("id,editorial_key,release_date")
    .or(`editorial_key.eq.${editorialKey},isbn.eq.${isbn}`).limit(2).abortSignal(AbortSignal.timeout(6000));
  if (error && missingReleaseFields(error)) return;
  if (error) throw error;
  return (data.find((row) => row.editorial_key === editorialKey) ?? data[0])?.id ?? null;
}

export class DuplicateBookIsbnError extends Error {
  readonly book: CatalogBook;
  constructor(book: CatalogBook) {
    super(`El ISBN ya pertenece a «${book.title}». Puedes abrir esa ficha para editarla.`);
    this.book = book;
  }
}

export type BookCoverUpload = File | (() => Promise<File>) | null;

async function uploadBookCover(db: ReturnType<typeof client>, id: string, coverFile: File) {
  const extension = coverExtension(coverFile.type);
  if (!extension || coverFile.size === 0 || coverFile.size > maxCoverSize) {
    throw new Error("Elige una imagen JPG, PNG o WebP de hasta 5 MB.");
  }
  const path = `${id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await db.storage.from(coverBucket).upload(path, coverFile, { contentType: coverFile.type });
  if (error) throw new Error("No se pudo subir la portada. Comprueba la conexión e inténtalo de nuevo.");
  return path;
}

async function checkDuplicateIsbn(isbn: string, currentId: string) {
  const { data, error } = await client().from("books").select(bookColumns).eq("isbn", isbn).maybeSingle();
  if (error) throw new Error("No se pudo comprobar el ISBN. Comprueba la conexión e inténtalo de nuevo.");
  if (data && data.id !== currentId) throw new DuplicateBookIsbnError(toBook(data));
}

export async function persistBook(book: CatalogBook, cover: BookCoverUpload, removeCover = false) {
  const db = client();
  await requireEditor(db);

  const synopsis = book.synopsis?.trim();
  const rawIsbn = book.isbn?.trim();
  const isbn = rawIsbn ? normalizeIsbn(rawIsbn) : undefined;
  if (rawIsbn && !isbn) throw new Error("Introduce un ISBN-10 o ISBN-13 válido, o deja el campo vacío.");
  const publisher = book.publisher?.trim();
  const language = book.language?.trim();
  const subgenre = book.subgenre?.trim();
  const releaseDate = book.releaseDate;
  if (subgenre && subgenre.length > 60) throw new Error("El subgénero no puede superar los 60 caracteres.");
  if (releaseDate && !isReleaseDate(releaseDate)) {
    throw new Error("Elige una fecha de publicación válida para Novedades.");
  }
  if (publisher && publisher.length > 200) throw new Error("La editorial no puede superar los 200 caracteres.");
  if (language && language.length > 60) throw new Error("El idioma no puede superar los 60 caracteres.");
  if (book.publicationYear !== undefined && (!Number.isInteger(book.publicationYear) || book.publicationYear < 1 || book.publicationYear > 9999)) {
    throw new Error("Introduce un año de publicación entre 1 y 9999.");
  }
  if (book.pageCount !== undefined && (!Number.isInteger(book.pageCount) || book.pageCount < 1 || book.pageCount > 1000000)) {
    throw new Error("Introduce un número de páginas válido.");
  }
  if (synopsis && synopsis.length > 2500) throw new Error("La sinopsis no puede superar los 2500 caracteres.");
  if (book.rating !== undefined && (!Number.isFinite(book.rating) || book.rating < 1 || book.rating > 5)) {
    throw new Error("Introduce una puntuación entre 1 y 5.");
  }
  const source = withBookLinkScheme(book.ratingSourceUrl ?? "");
  if (source && !httpsUrl(source)) {
    throw new Error("Introduce un enlace HTTPS válido en «Enlace a la fuente».");
  }
  const links: ReadingLinks = {};
  for (const key of readingStoreKeys) {
    const value = withBookLinkScheme(book.readingLinks?.[key] ?? "");
    if (!value) continue;
    if (!readingUrl(key, value)) throw new Error(`El enlace de ${readingStores[key].name} debe usar HTTPS y apuntar a ${readingStores[key].domain}.`);
    links[key] = value;
  }

  if (isbn) await checkDuplicateIsbn(isbn, book.id);
  const id = book.id || crypto.randomUUID();
  const coverFile = typeof cover === "function" ? await cover() : cover;
  const coverPath = coverFile ? await uploadBookCover(db, id, coverFile) : null;

  const values = {
    title: book.title,
    author: book.author,
    genre: book.genre,
    tone: book.tone,
    featured: !!book.featured,
    synopsis: synopsis || null,
    isbn: isbn ?? null,
    publisher: publisher || null,
    publication_year: book.publicationYear ?? null,
    page_count: book.pageCount ?? null,
    language: language || null,
    rating: book.rating ?? null,
    rating_source_url: source || null,
    reading_links: links,
    ...(book.releaseDate !== undefined ? { release_date: releaseDate || null } : {}),
    ...(book.subgenre !== undefined ? { subgenre: subgenre || null } : {}),
    // Saving other fields must not undo a cover added while the editor was open.
    ...(!book.id || coverFile || removeCover ? { cover_image: coverPath } : {}),
  };
  const requestedGenres = book.additionalGenreIds === undefined ? null : additionalGenreIds(book.genre, book.additionalGenreIds);
  const saveRelease = book.releaseDate !== undefined || book.subgenre !== undefined;
  let { data, error } = await db.rpc(saveRelease ? "save_catalog_release" : "save_catalog_book", {
    p_id: id,
    p_is_new: !book.id,
    p_values: values,
    p_genres: requestedGenres,
  });
  // Keep normal catalog edits working during rollout, without dropping any requested association changes.
  if (error?.code === "PGRST202") {
    if (saveRelease) throw new Error("Para guardar la fecha de Novedades o el subgénero, aplica primero la migración de Novedades en Supabase.");
    if (requestedGenres !== null && (book.id || requestedGenres.length > 0)) {
      throw new Error("Para guardar géneros adicionales, aplica primero la migración de géneros múltiples en Supabase.");
    }
    const table = db.from("books");
    const query = book.id ? table.update(values).eq("id", id) : table.insert({ id, ...values });
    ({ data, error } = await query.select(bookColumns).single());
  }
  if (error?.code === "23505" && isbn) await checkDuplicateIsbn(isbn, book.id);
  if (error?.code === "23503") throw new Error("Algún género ya no está disponible. Actualiza el catálogo y revisa la selección.");
  if (error) throw new Error("No se pudo guardar el libro. Comprueba la conexión y que tu cuenta siga autorizada.");
  return toBook(data);
}

export async function persistBookCoverTone(id: string, tone: CoverTone) {
  if (!Object.hasOwn(coverTones, tone)) throw new Error("Elige un color de portada de la lista.");
  const db = client();
  await requireEditor(db);

  const { data, error } = await db.from("books").update({ tone }).eq("id", id).select(bookColumns).maybeSingle();
  if (error || !data) throw new Error("No se pudo guardar el fondo. Comprueba que el libro siga en el catálogo y vuelve a intentarlo.");
  return toBook(data);
}

const completionColumns = {
  synopsis: "synopsis", publisher: "publisher", publicationYear: "publication_year", pageCount: "page_count",
  language: "language", rating: "rating", ratingSourceUrl: "rating_source_url",
} as const;

export async function persistBookCompletion(original: CatalogBook, patch: CompletionPatch, cover: File | null) {
  const db = client();
  await requireEditor(db);
  const table = () => db.from("books");
  const { data: row, error: loadError } = await table().select(bookColumns).eq("id", original.id).maybeSingle();
  if (loadError || !row) throw new Error("No se pudo leer el libro o ya no existe en el catálogo.");
  const book = toBook(row);
  const changed = () => new Error("El libro cambió después de la vista previa. Vuelve a buscarlo antes de guardar.");
  const values: Record<string, string | number | ReadingLinks> = {};
  const guards = new Set(["title", "author", "isbn"] as (keyof BookRow)[]);
  if (book.title !== original.title || book.author !== original.author || book.isbn !== original.isbn) throw changed();
  for (const field of Object.keys(completionColumns) as (keyof typeof completionColumns)[]) {
    const value = patch[field];
    if (value === undefined) continue;
    const column = completionColumns[field];
    if (book[field] !== original[field]) throw changed();
    guards.add(column);
    values[column] = value;
  }
  if (patch.rating !== undefined || patch.ratingSourceUrl !== undefined) {
    if (book.rating !== original.rating || book.ratingSourceUrl !== original.ratingSourceUrl) throw changed();
    guards.add("rating");
    guards.add("rating_source_url");
  }
  if (patch.readingLinks) {
    for (const key of readingStoreKeys) {
      if (patch.readingLinks[key] !== undefined && book.readingLinks?.[key] !== original.readingLinks?.[key]) throw changed();
    }
    if (patch.readingLinks.goodreads) {
      if (book.ratingSourceUrl !== original.ratingSourceUrl) throw changed();
      guards.add("rating_source_url");
    }
    values.reading_links = { ...row.reading_links, ...patch.readingLinks };
    guards.add("reading_links");
  }
  let coverError: string | undefined;
  if (cover) {
    if (book.coverPath !== original.coverPath) throw changed();
    try { values.cover_image = await uploadBookCover(db, original.id, cover); guards.add("cover_image"); }
    catch (error) { coverError = error instanceof Error ? error.message : "No se pudo subir la portada."; }
  }
  if (!Object.keys(values).length) return { book, coverError };

  // Only update the proposed columns. Compare the raw values again in UPDATE so
  // a concurrent manual edit cannot be lost between the read and the write.
  let query = table().update(values).eq("id", original.id);
  for (const column of guards) {
    const value = row[column];
    query = value == null ? query.is(column, null) : query.eq(column, column === "reading_links" ? JSON.stringify(value) : value);
  }
  const { data, error } = await query.select(bookColumns).maybeSingle();
  if (error) throw new Error("No se pudo guardar el libro. Comprueba la conexión y las migraciones del catálogo.");
  if (!data) throw changed();
  return { book: toBook(data), coverError };
}

const importUpdateColumns = {
  isbn: "isbn", publisher: "publisher", publicationYear: "publication_year", pageCount: "page_count",
  releaseDate: "release_date", subgenre: "subgenre",
  language: "language", synopsis: "synopsis", rating: "rating", ratingSourceUrl: "rating_source_url",
} as const;

export async function persistImportUpdate(original: CatalogBook, update: ImportUpdate, cover: BookCoverUpload) {
  const db = client();
  await requireEditor(db);
  const table = () => db.from("books");
  const { data: row, error: loadError } = await table().select(bookColumns).eq("id", original.id).maybeSingle();
  if (loadError || !row) throw new Error("No se pudo leer el libro o ya no existe en el catálogo.");
  let book = toBook(row);
  const changed = () => new Error("El libro cambió después de la vista previa. Vuelve a subir el CSV antes de actualizarlo.");
  if (book.title !== original.title || book.author !== original.author || book.genre !== original.genre) throw changed();

  const values: Record<string, string | number | ReadingLinks> = {};
  const guards = new Set<string>(["title", "author", "genre"]);
  for (const field of Object.keys(importUpdateColumns) as (keyof typeof importUpdateColumns)[]) {
    const value = update[field];
    if (value === undefined) continue;
    const current = book[field];
    if (current !== undefined && current !== null && current !== "") throw changed();
    guards.add(importUpdateColumns[field]);
    values[importUpdateColumns[field]] = value;
  }
  if (update.readingLinks) {
    const mergedLinks: ReadingLinks = { ...update.readingLinks, ...row.reading_links };
    if (JSON.stringify(mergedLinks) !== JSON.stringify(row.reading_links ?? {})) {
      values.reading_links = mergedLinks;
      guards.add("reading_links");
    }
  }
  const currentGenres = bookGenreIds(book);
  const newGenres = (update.additionalGenreIds ?? []).filter((id) => !currentGenres.includes(id));
  let coverError: string | undefined;
  if (!book.coverPath && !book.coverImage && (update.coverUrl || update.coverPath)) {
    try {
      const coverFile = typeof cover === "function" ? await cover() : cover;
      if (coverFile) {
        values.cover_image = await uploadBookCover(db, original.id, coverFile);
        guards.add("cover_image");
      }
    } catch (error) {
      coverError = error instanceof Error ? error.message : "No se pudo subir la portada.";
    }
  }
  if (!Object.keys(values).length && !newGenres.length) return { book, coverError };

  if (Object.keys(values).length) {
    let query = table().update(values).eq("id", original.id);
    for (const column of guards) {
      const value = row[column];
      query = value == null ? query.is(column, null) : query.eq(column, column === "reading_links" ? JSON.stringify(value) : value);
    }
    const { data, error } = await query.select(bookColumns).maybeSingle();
    if (error?.code === "23505" && update.isbn) await checkDuplicateIsbn(update.isbn, original.id);
    if (error) throw new Error("No se pudo actualizar el libro. Comprueba la conexión y las migraciones del catálogo.");
    if (!data) throw changed();
    book = toBook(data);
  }
  if (newGenres.length) {
    const { error } = await db.from("book_genres").upsert(
      newGenres.map((genre_id) => ({ book_id: original.id, genre_id })),
      { onConflict: "book_id,genre_id", ignoreDuplicates: true },
    );
    if (error) throw new Error("No se pudieron añadir los géneros adicionales. Comprueba la conexión y las migraciones del catálogo.");
    const { data, error: reloadError } = await table().select(bookColumns).eq("id", original.id).maybeSingle();
    if (reloadError || !data) throw new Error("No se pudo comprobar el libro actualizado.");
    book = toBook(data);
  }
  return { book, coverError };
}

export async function removeBook(id: string) {
  const db = client();
  await requireEditor(db);
  const { data, error } = await db.from("books").delete().eq("id", id).select("id").maybeSingle();
  if (error?.code === "42501") throw new Error("Supabase rechazó el borrado aunque tu cuenta es administradora. Revisa la migración de permisos de borrado.");
  if (error?.code === "23503") throw new Error("No se puede eliminar el libro porque otros datos del catálogo todavía lo usan.");
  if (error) throw new Error("No se pudo eliminar el libro. Comprueba la conexión e inténtalo de nuevo.");
  if (!data) throw new Error("El libro ya no está disponible para eliminar. Actualiza el catálogo y vuelve a comprobarlo.");
}
