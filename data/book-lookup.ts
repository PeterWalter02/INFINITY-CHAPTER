import type { CatalogBook } from "./catalog";
import { validateCover } from "./book-cover-files";

export type LookupMetadata = Pick<CatalogBook, "isbn" | "publisher" | "publicationYear" | "pageCount" | "language" | "synopsis">
  & { title?: string; author?: string; coverId?: number };

export type BookLookupResult = LookupMetadata & { workId: string; editionId?: string; firstPublished?: number };

export function openLibraryCover(id: number) {
  return `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`;
}

export async function copyOpenLibraryCover(id: number, token?: string) {
  const response = await fetch(`/api/admin/book-cover?id=${id}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "No se pudo copiar la portada. Puedes reintentar o subir otra imagen.");
  }
  const blob = await response.blob();
  const file = new File([blob], `open-library-${id}`, { type: blob.type });
  await validateCover(file);
  return file;
}

export async function requestBookLookup<T>(params: URLSearchParams, token: string | undefined): Promise<T> {
  const response = await fetch(`/api/admin/book-lookup?${params}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "No se pudo consultar Open Library. Puedes añadir el libro a mano.");
  }
  return response.json();
}
