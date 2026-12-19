import { openLibraryCover, type BookLookupResult, type LookupMetadata } from "./book-lookup";
import { normalizeCompletionText, type CompletionDetails, type CompletionEdition, type CompletionIdentity } from "./book-completion";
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

async function openLibraryJson(path: string, paced = false) {
  if (paced) await waitForOpenLibrary();
  const response = await fetch(new URL(path, origin), {
    headers, signal: AbortSignal.timeout(6000), redirect: "error", next: { revalidate: cacheDuration },
  });
  if (response.status === 404) return;
  if (paced && response.status === 429) {
    const retry = response.headers.get("retry-after") ?? "";
    const delay = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
    nextOpenLibraryRequest = Math.max(nextOpenLibraryRequest, Date.now() + Math.max(1000, Number.isFinite(delay) ? delay : 60000));
    await response.body?.cancel();
    throw new Error("Open Library ha limitado temporalmente las consultas. Reintenta más tarde.");
  }
  if (!response.ok) throw new Error("Open Library no está disponible ahora.");
  return record(await response.json());
}

let nextOpenLibraryRequest = 0;
let openLibraryQueue = Promise.resolve();
function waitForOpenLibrary() {
  const queued = openLibraryQueue.then(async () => {
    let wait = nextOpenLibraryRequest - Date.now();
    while (wait > 0) {
      if (wait > 5000) throw new Error("Open Library ha limitado temporalmente las consultas. Reintenta más tarde.");
      await new Promise((resolve) => setTimeout(resolve, wait));
      wait = nextOpenLibraryRequest - Date.now();
    }
    nextOpenLibraryRequest = Date.now() + 1050;
  });
  openLibraryQueue = queued.catch(() => {});
  return queued;
}

async function findResults(query: string, author: string, isbn?: string, isbnQuery = isbn, paced = false): Promise<BookLookupResult[]> {
  const params = new URLSearchParams({
    fields: "key,title,author_name,first_publish_year,cover_i,editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_date,editions.cover_i,editions.language",
    limit: String(limit), lang: "es",
  });
  if (isbnQuery) params.set("isbn", isbnQuery);
  else {
    params.set("title", query);
    if (author) params.set("author", author);
  }

  const result = await openLibraryJson(`/search.json?${params}`, paced);
  if (result && !Array.isArray(result.docs)) throw new Error("Respuesta de búsqueda inesperada.");
  return list(result?.docs).slice(0, limit).flatMap((raw): BookLookupResult[] => {
    const work = record(raw);
    const workId = key(work.key, "works");
    if (!workId) return [];
    const editions = list(record(work.editions).docs);
    return (editions.length ? (paced ? editions : editions.slice(0, 1)) : [{}]).flatMap((rawEdition): BookLookupResult[] => {
      const edition = record(rawEdition);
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
        publicationYear: year(list(edition.publish_date)[0]) ?? (!editionId && !paced ? year(work.first_publish_year) : undefined),
        firstPublished: year(work.first_publish_year),
        language: text(list(edition.language)[0], 60),
        coverId: positiveInt(edition.cover_i) ?? (!editionId ? positiveInt(work.cover_i) : undefined),
      }];
    });
  });
}

export async function searchOpenLibrary(query: string, author: string, isbn?: string) {
  const results = await findResults(query, author, isbn);
  const alternate = isbn && legacyIsbn(isbn);
  return results.length || !alternate ? results : findResults(query, author, isbn, alternate);
}

function libraryMetadata(workId: string, work?: JsonRecord, editionId?: string, edition?: JsonRecord): LookupMetadata & { goodreads?: string } {
  const matchingWorks = list(edition?.works).flatMap((value) => key(record(value).key, "works") ?? []);
  if (matchingWorks.length && !matchingWorks.includes(workId)) throw new Error("La edición no coincide con la obra.");
  const description = edition?.description ?? work?.description;
  const languageKey = text(record(list(edition?.languages)[0]).key, 80);
  const goodreadsIds = new Set(list(record(edition?.identifiers).goodreads).filter((value): value is string =>
    typeof value === "string" && /^[1-9]\d{0,14}$/.test(value)));
  return {
    isbn: isbnFrom(edition?.isbn_13, edition?.isbn_10),
    publisher: text(list(edition?.publishers)[0], 200),
    publicationYear: year(edition?.publish_date),
    pageCount: positiveInt(edition?.number_of_pages, 1000000),
    language: text(languageKey?.replace(/^\/languages\//, ""), 60),
    synopsis: text(typeof description === "string" ? description : record(description).value, 2500),
    coverId: list(edition?.covers ?? (!editionId ? work?.covers : undefined)).map((value) => positiveInt(value)).find(Boolean),
    goodreads: goodreadsIds.size === 1 ? `https://www.goodreads.com/book/show/${[...goodreadsIds][0]}` : undefined,
  };
}

export async function openLibraryDetails(workId: string, editionId?: string): Promise<LookupMetadata> {
  const [work, edition] = await Promise.all([
    openLibraryJson(`/works/${workId}.json`),
    editionId ? openLibraryJson(`/books/${editionId}.json`) : undefined,
  ]);
  return libraryMetadata(workId, work, editionId, edition);
}

export async function searchOpenLibraryEditions(book: CompletionIdentity): Promise<CompletionEdition[]> {
  const results = await findResults(book.title, book.author, book.isbn, book.isbn, true);
  const alternate = !results.length && book.isbn && legacyIsbn(book.isbn);
  if (alternate) results.push(...await findResults(book.title, book.author, book.isbn, alternate, true));
  const closest = !book.isbn && results.find((result) => normalizeCompletionText(result.title ?? "") === normalizeCompletionText(book.title)
    && normalizeCompletionText(result.author ?? "") === normalizeCompletionText(book.author));
  if (closest) {
    // The search API typically includes only one edition per work. Load a bounded set
    // so the reviewer can distinguish editions even when the catalog has no ISBN.
    const editions = await openLibraryJson(`/works/${closest.workId}/editions.json?limit=20`, true).catch(() => undefined);
    for (const raw of list(editions?.entries)) {
      const edition = record(raw);
      const editionId = key(edition.key, "books");
      const title = text(edition.title, 140);
      if (!editionId || !title) continue;
      results.push({ ...libraryMetadata(closest.workId, undefined, editionId, edition), title, author: closest.author, editionId, workId: closest.workId });
    }
  }
  const byId = new Map<string, CompletionEdition>();
  for (const result of results) {
    const { workId, editionId } = result;
    const id = editionId ?? workId;
    byId.set(id, { ...result, id, workId, editionId, title: result.title ?? "", author: result.author ?? "",
      source: "Open Library", url: `${origin}/${editionId ? `books/${editionId}` : `works/${workId}`}` });
  }
  return [...byId.values()];
}

function communityRating(scores: JsonRecord | undefined, workId: string) {
  const { average, count } = record(scores?.summary);
  if (typeof average !== "number" || !Number.isFinite(average) || average < 1 || average > 5 || !positiveInt(count)) return;
  return { rating: Math.round(average * 100) / 100, ratingSourceUrl: `${origin}/works/${workId}` };
}

async function mainWorkRating(workId: string, book: CompletionIdentity) {
  const params = new URLSearchParams({ title: book.title, author: book.author, fields: "key,title,author_name,edition_count", limit: String(limit), lang: "es" });
  const search = await openLibraryJson(`/search.json?${params}`, true);
  const matches = list(search?.docs).flatMap((raw) => {
    const work = record(raw);
    const id = key(work.key, "works");
    const editions = positiveInt(work.edition_count);
    const authors = list(work.author_name).filter((entry): entry is string => typeof entry === "string").join(", ");
    return id && editions && normalizeCompletionText(text(work.title, 140) ?? "") === normalizeCompletionText(book.title)
      && normalizeCompletionText(authors) === normalizeCompletionText(book.author) ? [{ id, editions }] : [];
  }).sort((a, b) => b.editions - a.editions);
  // Open Library sometimes lists a title under several work IDs. Only use the
  // best-supported exact match, and leave the rating empty if there is a tie.
  const [main, next] = matches;
  if (!main || main.id === workId || next?.editions === main.editions || !matches.some(({ id }) => id === workId)) return;
  return communityRating(await openLibraryJson(`/works/${main.id}/ratings.json`, true), main.id);
}

export async function openLibraryCompletionDetails(workId: string, editionId: string | undefined, isbn: string | undefined, rating: boolean,
  ratingBook?: CompletionIdentity): Promise<CompletionDetails> {
  const warnings: string[] = [];
  const get = async (path: string, label: string) => {
    try { return await openLibraryJson(path, true); }
    catch (error) { warnings.push(error instanceof Error ? `${label}: ${error.message}` : `No se pudo consultar ${label}.`); }
  };
  const [edition, work, scores] = await Promise.all([
    editionId ? get(`/books/${editionId}.json`, "Edición") : undefined,
    get(`/works/${workId}.json`, "Obra"),
    rating ? get(`/works/${workId}/ratings.json`, "Puntuación") : undefined,
  ]);
  if (!work && !edition) throw new Error("No se pudo recuperar la ficha de Open Library.");
  if (editionId && !edition) warnings.push("No se pudo verificar el registro detallado de la edición.");
  const editionIsbns = [edition?.isbn_13, edition?.isbn_10].flatMap(list).map((value) => typeof value === "string" ? normalizeIsbn(value) : undefined);
  if (isbn && edition && !editionIsbns.includes(isbn)) throw new Error("El ISBN no coincide con el registro detallado de la edición.");
  const metadata = libraryMetadata(workId, work, editionId, edition);
  let score = communityRating(scores, workId);
  if (ratingBook && record(scores?.summary).count === 0 && !score
    && normalizeCompletionText(text(work?.title, 140) ?? "") === normalizeCompletionText(ratingBook.title)) {
    try { score = await mainWorkRating(workId, ratingBook); }
    catch { warnings.push("No se pudo consultar la puntuación de la ficha principal de la obra."); }
  }
  return { metadata: { ...metadata, ...score }, warnings };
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
