import { createClient } from "@supabase/supabase-js";
import { coverTones, genreIcons, genreTones, httpsUrl, readingStoreKeys, readingStores, readingUrl, withBookLinkScheme, type CatalogBook, type Genre, type ReadingLinks } from "./catalog";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && publicKey ? createClient(url, publicKey) : null;

const coverBucket = "book-covers";
const bookColumns = "id,title,author,genre,tone,rating,featured,cover_image,editorial_key,synopsis,rating_source_url,reading_links";
const genreColumns = "id,name,icon,tone,default_cover_tone";
const pageSize = 100;

export const coverExtensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export const maxCoverSize = 5 * 1024 * 1024;

export function coverExtension(type: string) {
  return Object.hasOwn(coverExtensions, type) ? coverExtensions[type as keyof typeof coverExtensions] : undefined;
}

function client() {
  if (!supabase) throw new Error("Falta configurar la conexión con Supabase.");
  return supabase;
}

type BookRow = Pick<CatalogBook, "id" | "title" | "author" | "genre" | "tone"> & {
  rating: number | null;
  featured: boolean;
  cover_image: string | null;
  editorial_key: string | null;
  synopsis?: string | null;
  rating_source_url?: string | null;
  reading_links?: ReadingLinks;
};

function toBook(row: BookRow): CatalogBook {
  const { cover_image, editorial_key, rating, synopsis, rating_source_url, reading_links, ...book } = row;
  return {
    ...book,
    synopsis: synopsis ?? undefined,
    rating: rating ?? undefined,
    ratingSourceUrl: rating_source_url ?? undefined,
    readingLinks: reading_links,
    editorialKey: editorial_key ?? undefined,
    coverPath: cover_image ?? undefined,
    coverImage: cover_image ? client().storage.from(coverBucket).getPublicUrl(cover_image).data.publicUrl : undefined,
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

export async function findGenre(id: string) {
  const { data, error } = await client().from("genres").select(genreColumns)
    .eq("id", id).abortSignal(AbortSignal.timeout(6000)).maybeSingle();
  if (error) throw error;
  return data ? toGenre(data) : null;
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
  const books: CatalogBook[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client().from("books").select(bookColumns)
      .order("title").order("id").range(offset, offset + pageSize - 1).abortSignal(signal);
    if (error) throw error;
    books.push(...data.map(toBook));
    if (data.length < pageSize) return books;
  }
}

export async function findPublicBook(id: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null;
  const { data, error } = await client().from("books").select(bookColumns)
    .eq("id", id).abortSignal(AbortSignal.timeout(6000)).maybeSingle();
  if (error) throw error;
  return data ? toBook(data) : null;
}

export async function persistBook(book: CatalogBook, coverFile: File | null) {
  const db = client();
  await requireEditor(db);

  const synopsis = book.synopsis?.trim();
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

  const id = book.id || crypto.randomUUID();
  let coverPath = book.coverPath ?? null;
  if (coverFile) {
    const extension = coverExtension(coverFile.type);
    if (!extension || coverFile.size === 0 || coverFile.size > maxCoverSize) {
      throw new Error("Elige una imagen JPG, PNG o WebP de hasta 5 MB.");
    }
    coverPath = `${id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await db.storage.from(coverBucket).upload(coverPath, coverFile, { contentType: coverFile.type });
    if (error) throw new Error("No se pudo subir la portada. Comprueba la conexión e inténtalo de nuevo.");
  }

  const values = {
    title: book.title,
    author: book.author,
    genre: book.genre,
    tone: book.tone,
    featured: !!book.featured,
    synopsis: synopsis || null,
    rating: book.rating ?? null,
    rating_source_url: source || null,
    reading_links: links,
    cover_image: coverPath,
  };
  const table = db.from("books");
  const query = book.id ? table.update(values).eq("id", id) : table.insert({ id, ...values });
  const { data, error } = await query.select(bookColumns).single();
  if (error) throw new Error("No se pudo guardar el libro. Comprueba la conexión y que tu cuenta siga autorizada.");
  return toBook(data);
}

export async function removeBook(id: string) {
  const { error } = await client().from("books").delete().eq("id", id).select("id").single();
  if (error) throw new Error("No se pudo eliminar el libro. Comprueba que siga en el catálogo y que tu cuenta siga autorizada.");
}
