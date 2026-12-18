import { openLibraryCover, type BookLookupResult, type LookupMetadata } from "./book-lookup";
import { legacyIsbn, normalizeIsbn } from "./isbn";

const origin = "https://openlibrary.org";
const contact = process.env.OPEN_LIBRARY_CONTACT_EMAIL;
const headers = { "User-Agent": `Infinity-Chapter${contact ? ` (${contact})` : ""}` };
const cacheDuration = 3600;
const limit = 8;
type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown, length: number) {
  return typeof value === "string" ? value.trim().slice(0, length).trimEnd() || undefined : undefined;
}

function positiveInt(value: unknown, max = 2147483647) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max ? value : undefined;
}

function year(value: unknown) {
  if (typeof value !== "string") return positiveInt(value, 9999);
  const y = value.match(/\b\d{4}\b/g);
  return y?.length === 1 ? positiveInt(Number(y[0]), 9999) : undefined;
}

function isbnFrom(...values: unknown[]) {
  return values.flatMap(list).map((value) => typeof value === "string" ? normalizeIsbn(value) : undefined).find(Boolean);
}

export function validWorkId(raw: string) { return /^OL\d{1,12}W$/.test(raw); }
export function validEditionId(raw: string) { return /^OL\d{1,12}M$/.test(raw); }

function key(value: unknown, type: "works" | "books") {
  const raw = typeof value === "string" ? value.replace(new RegExp(`^/${type}/`), "") : "";
  return (type === "works" ? validWorkId(raw) : validEditionId(raw)) ? raw : undefined;
}

async function openLibraryJson(path: string) {
  const response = await fetch(new URL(path, origin), {
    headers, signal: AbortSignal.timeout(6000), redirect: "error", next: { revalidate: cacheDuration },
  });
  if (response.status === 404) return;
  if (!response.ok) throw new Error("Open Library no está disponible ahora.");
  return record(await response.json());
}

async function findResults(query: string, author: string, isbn?: string, isbnQuery = isbn): Promise<BookLookupResult[]> {
  const params = new URLSearchParams({
    fields: "key,title,author_name,first_publish_year,cover_i,editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_date,editions.cover_i,editions.language",
    limit: String(limit), lang: "es",
  });
  if (isbnQuery) params.set("isbn", isbnQuery);
  else {
    params.set("title", query);
    if (author) params.set("author", author);
  }

  const result = await openLibraryJson(`/search.json?${params}`);
  if (result && !Array.isArray(result.docs)) throw new Error("Respuesta de búsqueda inesperada.");
  return list(result?.docs).slice(0, limit).flatMap((raw): BookLookupResult[] => {
    const work = record(raw);
    const workId = key(work.key, "works");
    if (!workId) return [];
    const edition = record(list(record(work.editions).docs)[0]);
    const editionId = key(edition.key, "books");
    // Do not attribute an ISBN from a work-wide list to an unrelated edition.
    const editionIsbns = list(edition.isbn).flatMap((value) => typeof value === "string" ? normalizeIsbn(value) ?? [] : []);
    if (isbn && (!editionId || !editionIsbns.includes(isbn))) return [];
    const title = text(edition.title, 140) ?? text(work.title, 140);
    if (!title) return [];
    return [{
      workId, editionId, title,
      author: text(list(work.author_name).filter((value) => typeof value === "string").join(", "), 100),
      isbn: isbn ?? editionIsbns[0],
      publisher: text(list(edition.publisher)[0], 200),
      publicationYear: year(list(edition.publish_date)[0]) ?? (!editionId ? year(work.first_publish_year) : undefined),
      firstPublished: year(work.first_publish_year),
      language: text(list(edition.language)[0], 60),
      coverId: positiveInt(edition.cover_i) ?? (!editionId ? positiveInt(work.cover_i) : undefined),
    }];
  });
}

export async function searchOpenLibrary(query: string, author: string, isbn?: string) {
  const results = await findResults(query, author, isbn);
  const alternate = isbn && legacyIsbn(isbn);
  return results.length || !alternate ? results : findResults(query, author, isbn, alternate);
}

export async function openLibraryDetails(workId: string, editionId?: string): Promise<LookupMetadata> {
  const [work, edition] = await Promise.all([
    openLibraryJson(`/works/${workId}.json`),
    editionId ? openLibraryJson(`/books/${editionId}.json`) : undefined,
  ]);
  const matchingWorks = list(edition?.works).flatMap((value) => key(record(value).key, "works") ?? []);
  if (matchingWorks.length && !matchingWorks.includes(workId)) throw new Error("La edición no coincide con la obra.");
  const description = edition?.description ?? work?.description;
  const languageKey = text(record(list(edition?.languages)[0]).key, 80);
  return {
    isbn: isbnFrom(edition?.isbn_13, edition?.isbn_10),
    publisher: text(list(edition?.publishers)[0], 200),
    publicationYear: year(edition?.publish_date),
    pageCount: positiveInt(edition?.number_of_pages, 1000000),
    language: text(languageKey?.replace(/^\/languages\//, ""), 60),
    synopsis: text(typeof description === "string" ? description : record(description).value, 2500),
    coverId: list(edition?.covers ?? (!editionId ? work?.covers : undefined)).map((value) => positiveInt(value)).find(Boolean),
  };
}

export async function downloadOpenLibraryCover(id: number) {
  const signal = AbortSignal.timeout(9000);
  let url = new URL(openLibraryCover(id));
  const file = `${String(id).padStart(10, "0")}-M.jpg`;
  // Open Library hosts its Covers API images in Internet Archive ZIP files.
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(url, { headers, signal, redirect: "manual", cache: "no-store" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location) break;
    const next = new URL(location, url);
    const isArchiveFile = next.hostname === "archive.org" && /^\/download\/m_covers_\d+\/m_covers_\d+_\d+\.zip\//.test(next.pathname) && next.pathname.endsWith(`/${file}`);
    const isArchiveMirror = /^ia\d+(?:\.[a-z]{2})?\.archive\.org$/.test(next.hostname) && next.pathname === "/view_archive.php"
      && next.searchParams.get("file") === file && /^\/\d+\/items\/m_covers_\d+\/m_covers_\d+_\d+\.zip$/.test(next.searchParams.get("archive") ?? "");
    if (next.protocol !== "https:" || next.port || next.username || next.password || (!isArchiveFile && !isArchiveMirror)) break;
    url = next;
  }
  throw new Error("Redirección de portada inesperada.");
}
