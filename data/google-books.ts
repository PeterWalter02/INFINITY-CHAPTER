import type { CompletionEdition, CompletionIdentity } from "./book-completion";
import { normalizeCompletionText } from "./book-completion";
import { normalizeIsbn } from "./isbn";

export async function searchGoogleBooks(book: CompletionIdentity): Promise<CompletionEdition[]> {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (!key) return [];
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  const query = book.isbn ? `isbn:${book.isbn}`
    : `intitle:"${normalizeCompletionText(book.title)}" inauthor:"${normalizeCompletionText(book.author)}"`;
  url.search = new URLSearchParams({ q: query, printType: "books", maxResults: "8",
    fields: "totalItems,items(id,volumeInfo(title,authors,industryIdentifiers,publisher,publishedDate,pageCount,language))" }).toString();
  const response = await fetch(url, { headers: { "x-goog-api-key": key }, redirect: "error", signal: AbortSignal.timeout(6000), next: { revalidate: 3600 } });
  if (!response.ok) throw new Error("Google Books no está disponible. Comprueba la clave, la API habilitada y la cuota.");
  const payload: { totalItems?: number; items?: { id?: string; volumeInfo?: {
    title?: string; authors?: string[]; industryIdentifiers?: { type: string; identifier: string }[];
    publisher?: string; publishedDate?: string; pageCount?: number; language?: string;
  } }[] } = await response.json();
  if (typeof payload.totalItems !== "number") throw new Error("Google Books devolvió una respuesta inesperada.");
  const text = (value: unknown, length: number) => typeof value === "string" ? value.trim().slice(0, length).trimEnd() || undefined : undefined;
  return (payload.items ?? []).flatMap(({ id, volumeInfo: info }): CompletionEdition[] => {
    const title = text(info?.title, 140);
    if (!info || !title || typeof id !== "string" || !/^[\w-]{1,40}$/.test(id)) return [];
    const isbns = (info.industryIdentifiers ?? []).flatMap(({ type, identifier }) =>
      (type === "ISBN_10" || type === "ISBN_13") && typeof identifier === "string" ? normalizeIsbn(identifier) ?? [] : []);
    if (book.isbn && !isbns.includes(book.isbn)) return [];
    const year = /^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/.exec(info.publishedDate ?? "")?.[1];
    const pageCount = info.pageCount;
    return [{ id: `google:${id}`, source: "Google Books", url: `https://books.google.com/books?id=${id}`,
      title, author: text(info.authors?.join(", "), 100) ?? "", isbn: book.isbn ?? isbns[0],
      publisher: text(info.publisher, 200), publicationYear: Number(year) || undefined, language: text(info.language, 60),
      pageCount: pageCount && Number.isInteger(pageCount) && pageCount > 0 && pageCount <= 1000000 ? pageCount : undefined }];
  });
}
