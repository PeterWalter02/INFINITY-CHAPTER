import type { CatalogBook } from "./catalog";

export type LookupMetadata = Pick<CatalogBook, "isbn" | "publisher" | "publicationYear" | "pageCount" | "language" | "synopsis">
  & { title?: string; author?: string; coverId?: number };

export type BookLookupResult = LookupMetadata & { workId: string; editionId?: string; firstPublished?: number };

export function openLibraryCover(id: number) {
  return `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`;
}

export async function requestBookLookup<T>(params: URLSearchParams, token: string | undefined): Promise<T> {
  const response = await fetch(`/api/admin/book-lookup?${params}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "No se pudo consultar Open Library. Puedes añadir el libro a mano.");
  }
  return response.json();
}
