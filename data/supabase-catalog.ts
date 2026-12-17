import { createClient } from "@supabase/supabase-js";
import type { CatalogBook } from "./catalog";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && publicKey ? createClient(url, publicKey) : null;

const coverBucket = "book-covers";
const bookColumns = "id,title,author,genre,tone,sample_rating,featured,cover_image,editorial_key";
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
  sample_rating: number | null;
  featured: boolean;
  cover_image: string | null;
  editorial_key: string | null;
};

function toBook(row: BookRow): CatalogBook {
  const { sample_rating, cover_image, editorial_key, ...book } = row;
  return {
    ...book,
    sampleRating: sample_rating ?? undefined,
    editorialKey: editorial_key ?? undefined,
    coverPath: cover_image ?? undefined,
    coverImage: cover_image ? client().storage.from(coverBucket).getPublicUrl(cover_image).data.publicUrl : undefined,
  };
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

export async function persistBook(book: CatalogBook, coverFile: File | null) {
  const db = client();
  const { data: canEdit, error: permissionError } = await db.rpc("can_edit_catalog");
  if (permissionError || !canEdit) throw new Error("Tu cuenta no tiene permiso para editar el catálogo. Comprueba tu sesión.");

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
    sample_rating: book.sampleRating ?? null,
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
