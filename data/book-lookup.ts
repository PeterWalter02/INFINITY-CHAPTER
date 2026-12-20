import type { CatalogBook } from "./catalog";
import type { CoverCandidate } from "./book-completion";
import { validateCover } from "./book-cover-files";

export type LookupMetadata = Pick<CatalogBook, "isbn" | "publisher" | "publicationYear" | "pageCount" | "language" | "synopsis">
  & { title?: string; author?: string; subtitle?: string; coverId?: number };

export type BookLookupResult = LookupMetadata & { title: string; workId: string; editionId?: string; firstPublished?: number };

export function openLibraryCover(id: number, size: "S" | "M" | "L" = "M") {
  return `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`;
}

export async function copyOpenLibraryCover(id: number, token?: string, size?: "S" | "M" | "L") {
  const query = new URLSearchParams({ id: String(id) });
  if (size) query.set("size", size);
  const response = await fetch(`/api/admin/book-cover?${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "No se pudo copiar la portada. Puedes reintentar o subir otra imagen.");
  }
  const blob = await response.blob();
  const file = new File([blob], `open-library-${id}`, { type: blob.type });
  await validateCover(file);
  return file;
}

export async function copyCoverCandidates(candidates: readonly CoverCandidate[], token?: string) {
  const errors: string[] = [];
  for (const candidate of candidates) {
    const params = new URLSearchParams();
    if (candidate.coverId) {
      params.set("id", String(candidate.coverId));
      if (candidate.size) params.set("size", candidate.size);
    } else params.set("url", candidate.url);
    try {
      const response = await fetch(`/api/admin/book-cover?${params}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        errors.push(body.error ?? "Portada no disponible.");
        continue;
      }
      const blob = await response.blob();
      const file = new File([blob], `portada-${candidate.coverId ?? "url"}.${blob.type.split("/")[1] ?? "jpg"}`, { type: blob.type });
      await validateCover(file);
      return file;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "No se pudo copiar la portada.");
    }
  }
  throw new Error(errors[0] ?? "No se pudo descargar ninguna portada.");
}

export async function requestBookLookup<T>(params: URLSearchParams, token: string | undefined): Promise<T> {
  const response = await fetch(`/api/admin/book-lookup?${params}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(error || "No se pudo consultar Open Library. Puedes añadir el libro a mano.");
  }
  return response.json();
}
