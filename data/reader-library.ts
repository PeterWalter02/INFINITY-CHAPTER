import { supabase } from "./supabase-catalog";

export const readingShelves = { "to-read": "Para leer", reading: "Leyendo", read: "Leídos" } as const;
export type ReadingStatus = keyof typeof readingShelves;
export type LibraryEntry = {
  book_id: string;
  status: ReadingStatus;
  rating: number | null;
  review: string | null;
  reviewed_at: string | null;
};
export type ReviewInput = { rating: number | null; review: string | null };

const columns = "book_id,status,rating,review,reviewed_at";
const baseColumns = "book_id,status";
type BaseLibraryEntry = Pick<LibraryEntry, "book_id" | "status">;
let reviewsSupported = true;
export function libraryReviewsSupported() { return reviewsSupported; }

function library() {
  if (!supabase) throw new Error("La conexión con Supabase todavía no está configurada.");
  return supabase.from("reader_library");
}

function missingReviewColumns(error: { code: string; message: string }) {
  return error.code === "42703" || error.code === "PGRST204" || /rating|review|reviewed_at/i.test(error.message);
}

function withEmptyReview(entry: BaseLibraryEntry): LibraryEntry {
  reviewsSupported = false;
  return { ...entry, rating: null, review: null, reviewed_at: null };
}

function libraryError(error: { code: string; message: string }, fallback: string) {
  if (error.code === "PGRST205" || error.code === "42P01") return new Error("Mi biblioteca todavía no está habilitada en Supabase.");
  if (missingReviewColumns(error)) {
    reviewsSupported = false;
    return new Error("Las puntuaciones y reseñas no están disponibles todavía. Hay que aplicar la migración 2026122205_reader_reviews.sql en Supabase.");
  }
  if (error.code === "23503") return new Error("El libro ya no está disponible en el catálogo.");
  return new Error(fallback);
}

export async function listLibrary(userId: string, signal: AbortSignal): Promise<LibraryEntry[]> {
  reviewsSupported = true;
  const entries: LibraryEntry[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const query = library().select(columns).eq("user_id", userId).order("book_id")
      .range(offset, offset + pageSize - 1).abortSignal(signal);
    const { data, error } = await query;
    if (error && missingReviewColumns(error)) {
      const fallback = await library().select(baseColumns).eq("user_id", userId).order("book_id")
        .range(offset, offset + pageSize - 1).abortSignal(signal);
      if (fallback.error) throw libraryError(fallback.error, "No se pudo cargar tu biblioteca. Inténtalo de nuevo.");
      entries.push(...fallback.data.map(withEmptyReview));
      if (fallback.data.length < pageSize) return entries;
      continue;
    }
    if (error) throw libraryError(error, "No se pudo cargar tu biblioteca. Inténtalo de nuevo.");
    entries.push(...data);
    if (data.length < pageSize) return entries;
  }
}

export async function getLibraryEntry(userId: string, bookId: string, signal?: AbortSignal): Promise<LibraryEntry | null> {
  const query = library().select(columns).eq("user_id", userId).eq("book_id", bookId);
  const { data, error } = await (signal ? query.abortSignal(signal) : query).maybeSingle();
  if (error && missingReviewColumns(error)) {
    const fallbackQuery = library().select(baseColumns).eq("user_id", userId).eq("book_id", bookId);
    const fallback = await (signal ? fallbackQuery.abortSignal(signal) : fallbackQuery).maybeSingle();
    if (fallback.error) throw libraryError(fallback.error, "No se pudo comprobar si el libro está en tu biblioteca.");
    return fallback.data ? withEmptyReview(fallback.data) : null;
  }
  if (error) throw libraryError(error, "No se pudo comprobar si el libro está en tu biblioteca.");
  return data;
}

export async function saveBookToRead(userId: string, bookId: string): Promise<LibraryEntry> {
  // Saving an already shelved book must not reset its reading progress in another tab.
  const { data, error } = await library().upsert({ user_id: userId, book_id: bookId, status: "to-read" }, {
    onConflict: "user_id,book_id", ignoreDuplicates: true,
  }).select(columns).maybeSingle();
  if (error && missingReviewColumns(error)) {
    const fallback = await library().upsert({ user_id: userId, book_id: bookId, status: "to-read" }, {
      onConflict: "user_id,book_id", ignoreDuplicates: true,
    }).select(baseColumns).maybeSingle();
    if (fallback.error) throw libraryError(fallback.error, "No se pudo guardar el libro. Inténtalo de nuevo.");
    const entry = fallback.data ? withEmptyReview(fallback.data) : await getLibraryEntry(userId, bookId);
    if (!entry) throw new Error("No se pudo confirmar el guardado. Inténtalo de nuevo.");
    return entry;
  }
  if (error) throw libraryError(error, "No se pudo guardar el libro. Inténtalo de nuevo.");
  const entry = data ?? await getLibraryEntry(userId, bookId);
  if (!entry) throw new Error("No se pudo confirmar el guardado. Inténtalo de nuevo.");
  return entry;
}

export async function moveLibraryEntry(userId: string, bookId: string, status: ReadingStatus): Promise<LibraryEntry> {
  const { data, error } = await library().update({ status }).eq("user_id", userId).eq("book_id", bookId)
    .select(columns).maybeSingle();
  if (error && missingReviewColumns(error)) {
    const fallback = await library().update({ status }).eq("user_id", userId).eq("book_id", bookId)
      .select(baseColumns).maybeSingle();
    if (fallback.error) throw libraryError(fallback.error, "No se pudo mover el libro. Inténtalo de nuevo.");
    if (!fallback.data) throw new Error("El libro ya no está en esta biblioteca. Actualiza la página.");
    return withEmptyReview(fallback.data);
  }
  if (error) throw libraryError(error, "No se pudo mover el libro. Inténtalo de nuevo.");
  if (!data) throw new Error("El libro ya no está en esta biblioteca. Actualiza la página.");
  return data;
}

export async function removeLibraryEntry(userId: string, bookId: string) {
  const { error } = await library().delete().eq("user_id", userId).eq("book_id", bookId);
  if (error) throw libraryError(error, "No se pudo quitar el libro. Inténtalo de nuevo.");
}

export function validateReview(input: ReviewInput): string | null {
  if (input.rating !== null && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)) {
    return "La puntuación debe estar entre 1 y 5 estrellas.";
  }
  if ((input.review?.trim().length ?? 0) > 2000) {
    return "La reseña no puede superar los 2000 caracteres.";
  }
  return null;
}

export async function saveLibraryReview(userId: string, bookId: string, input: ReviewInput): Promise<LibraryEntry> {
  const validationError = validateReview(input);
  if (validationError) throw new Error(validationError);
  const review = input.review?.trim() || null;
  const { data, error } = await library().update({ rating: input.rating, review })
    .eq("user_id", userId).eq("book_id", bookId).eq("status", "read")
    .select(columns).maybeSingle();
  if (error) throw libraryError(error, "No se pudo guardar tu reseña. Inténtalo de nuevo.");
  if (!data) throw new Error("Mueve el libro a Leídos antes de puntuarlo o reseñarlo.");
  return data;
}
