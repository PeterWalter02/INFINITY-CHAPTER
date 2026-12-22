import { openLibraryCover, type BookLookupResult, type LookupMetadata } from "./book-lookup";
import { normalizeCompletionText, stripTitleExtras, type CompletionDetails, type CompletionEdition, type CompletionIdentity, type SearchQuery } from "./book-completion";
import { legacyIsbn, normalizeIsbn } from "./isbn";
import { cached, cacheKey, remember } from "./search-cache";
import { fetchWithRetry, SourceError } from "./search-http";

const origin = "https://openlibrary.org";
const contact = process.env.OPEN_LIBRARY_CONTACT_EMAIL;
const headers = { "User-Agent": `Infinity-Chapter${contact ? ` (${contact})` : ""}`, Accept: "application/json" };
const limit = 12;
type JsonRecord = Record<string, unknown>;
const source = "Open Library" as const;

function record(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
}
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function text(value: unknown, length: number) {
  return typeof value === "string" ? value.trim().slice(0, length).trimEnd() || undefined : undefined;
}
function positiveInt(value: unknown, max = 2147483647) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max ? value : undefined;
}
function year(value: unknown) {
  if (typeof value !== "string") return positiveInt(value, 9999);
  const found = value.match(/\b(1[5-9]\d{2}|20\d{2})\b/g);
  return found?.length === 1 ? Number(found[0]) : found ? Number(found[0]) : undefined;
}
function isbnFrom(...values: unknown[]) {
  return values.flatMap(list).map((value) => typeof value === "string" ? normalizeIsbn(value) : undefined).find(Boolean);
}
function equivalents(isbn: string) {
  return new Set([isbn, legacyIsbn(isbn) ?? "", normalizeIsbn(legacyIsbn(isbn) ?? "") ?? ""]);
}
function matchesIsbn(isbn: string, candidate?: string) {
  if (!candidate) return false;
  if (normalizeIsbn(candidate) === isbn) return true;
  const normalized = normalizeIsbn(candidate);
  return !!normalized && equivalents(isbn).has(normalized);
}

export function validWorkId(raw: string) { return /^OL\d{1,12}W$/.test(raw); }
export function validEditionId(raw: string) { return /^OL\d{1,12}M$/.test(raw); }
function key(value: unknown, type: "works" | "books") {
  const raw = typeof value === "string" ? value.replace(new RegExp(`^/${type}/`), "") : "";
  return (type === "works" ? validWorkId(raw) : validEditionId(raw)) ? raw : undefined;
}

let nextOpenLibraryRequest = 0;
let openLibraryQueue = Promise.resolve();
function openLibraryInterval() {
  const configured = Number(process.env.OPEN_LIBRARY_MIN_INTERVAL_MS);
  return Number.isFinite(configured) && configured >= 0 ? Math.min(3000, configured) : 300;
}

async function waitForOpenLibrary(signal?: AbortSignal) {
  if (process.env.NODE_ENV === "test") return;
  const queued = openLibraryQueue.then(async () => {
    let wait = nextOpenLibraryRequest - Date.now();
    while (wait > 0) {
      if (wait > 5000) throw new SourceError(source, "Open Library ha limitado temporalmente las consultas.");
      if (signal?.aborted) throw new SourceError(source, "Búsqueda cancelada.");
      await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 100)));
      wait = nextOpenLibraryRequest - Date.now();
    }
    nextOpenLibraryRequest = Date.now() + openLibraryInterval();
  });
  openLibraryQueue = queued.catch(() => {});
  return queued;
}

async function openLibraryJson(path: string, options: { paced?: boolean; cache?: boolean; signal?: AbortSignal } = {}) {
  if (options.paced) await waitForOpenLibrary(options.signal);
  const cache = cacheKey("ol", path);
  const hit = options.cache ? cached<JsonRecord>(cache) : undefined;
  if (hit) return hit;
  let response: Response;
  try {
    response = await fetchWithRetry(new URL(path, origin), source, { headers }, { signal: options.signal, timeout: 7000, retries: 1 });
  } catch (error) {
    if (error instanceof SourceError && error.message.includes("limitado")) {
      nextOpenLibraryRequest = Math.max(nextOpenLibraryRequest, Date.now() + 60000);
    }
    throw error;
  }
  if (response.status === 404) return;
  const value = record(await response.json());
  if (options.cache) remember(cache, value);
  return value;
}

async function findResults(query: SearchQuery, signal?: AbortSignal): Promise<BookLookupResult[]> {
  const params = new URLSearchParams({
    fields: "key,title,subtitle,author_name,first_publish_year,cover_i,edition_count,editions,editions.key,editions.title,editions.subtitle,editions.isbn,editions.publisher,editions.publish_date,editions.cover_i,editions.language,editions.languages,editions.number_of_pages",
    limit: String(limit),
  });
  if (query.isbn) params.set("isbn", query.isbn);
  else {
    params.set("title", query.title);
    if (!query.titleOnly && query.author) params.set("author", query.author);
  }
  const result = await openLibraryJson(`/search.json?${params}`, { paced: true, cache: true, signal });
  if (result && !Array.isArray(result.docs)) throw new SourceError(source, "Respuesta de búsqueda inesperada.");
  return list(result?.docs).slice(0, limit).flatMap((raw): BookLookupResult[] => {
    const work = record(raw);
    const workId = key(work.key, "works");
    if (!workId) return [];
    const editions = list(record(work.editions).docs);
    return (editions.length ? editions : [{}]).flatMap((rawEdition): BookLookupResult[] => {
      const edition = record(rawEdition);
      const editionId = key(edition.key, "books");
      const editionIsbns = list(edition.isbn).flatMap((value) => typeof value === "string" ? normalizeIsbn(value) ?? [] : []);
      if (query.isbn && editionId && !editionIsbns.some((value) => matchesIsbn(query.isbn!, value))) return [];
      const title = text(edition.title, 140) ?? text(work.title, 140);
      if (!title) return [];
      const coverId = positiveInt(edition.cover_i) ?? (!editionId ? positiveInt(work.cover_i) : undefined);
      const language = text(list(edition.language)[0], 60);
      return [{
        workId, editionId, title,
        author: text(list(work.author_name).filter((value) => typeof value === "string").join(", "), 100),
        isbn: query.isbn ?? editionIsbns[0],
        subtitle: text(edition.subtitle, 140) ?? text(work.subtitle, 140),
        publisher: text(list(edition.publisher)[0], 200),
        publicationYear: year(list(edition.publish_date)[0]) ?? (!editionId ? year(work.first_publish_year) : undefined),
        pageCount: editionId ? positiveInt(edition.number_of_pages, 1000000) : undefined,
        firstPublished: year(work.first_publish_year),
        language,
        coverId,
      }];
    });
  });
}

function toEdition(result: BookLookupResult, query: SearchQuery): CompletionEdition {
  const id = result.editionId ?? result.workId;
  const core = stripTitleExtras(result.title);
  const sources = {
    ...(result.publisher ? { publisher: source } : {}),
    ...(result.publicationYear ? { publicationYear: source } : {}),
    ...(result.pageCount ? { pageCount: source } : {}),
    ...(result.language ? { language: source } : {}),
    ...(result.coverId ? { cover: source } : {}),
  };
  return { ...result, id, source, url: `${origin}/${result.editionId ? `books/${result.editionId}` : `works/${result.workId}`}`,
    title: result.title, author: result.author ?? "", alternateTitles: core && core !== result.title ? [core] : [],
    coverCandidates: result.coverId ? (["L", "M", "S"] as const).map((size) => ({ url: openLibraryCover(result.coverId!, size), source, coverId: result.coverId, size })) : [],
    fieldSources: sources, strategy: query.strategy, titleOnly: query.titleOnly };
}

export async function searchOpenLibrary(query: SearchQuery, signal?: AbortSignal): Promise<CompletionEdition[]> {
  const results = await findResults(query, signal);
  if (!results.length && query.isbn) {
    const alternate = legacyIsbn(query.isbn);
    if (alternate && alternate !== query.isbn) results.push(...await findResults({ ...query, isbn: alternate }, signal));
  }
  const closest = !query.isbn && !query.titleOnly
    ? results.find((result) => normalizeCompletionText(result.title) === normalizeCompletionText(stripTitleExtras(query.title))
      && normalizeCompletionText(result.author ?? "") === normalizeCompletionText(query.author)) : undefined;
  if (closest) {
    const editions = await openLibraryJson(`/works/${closest.workId}/editions.json?limit=20`, { paced: true, cache: true, signal }).catch(() => undefined);
    const byId = new Map(results.map((result) => [result.editionId ?? result.workId, result]));
    for (const raw of list(editions?.entries)) {
      const edition = record(raw);
      const editionId = key(edition.key, "books");
      const title = text(edition.title, 140);
      if (!editionId || !title) continue;
      const pageCount = positiveInt(edition.number_of_pages, 1000000);
      const previous = byId.get(editionId);
      if (previous) {
        if (previous.pageCount === undefined && pageCount !== undefined) byId.set(editionId, { ...previous, pageCount });
        continue;
      }
      byId.set(editionId, {
        workId: closest.workId, editionId, title, author: closest.author,
        subtitle: text(edition.subtitle, 140),
        publisher: text(list(edition.publishers)[0], 200),
        publicationYear: year(edition.publish_date),
        pageCount,
        language: text(record(list(edition.languages)[0]).key?.toString().replace(/^\/languages\//, ""), 60),
        coverId: list(edition.covers).map((value) => positiveInt(value)).find(Boolean),
      });
    }
    results.splice(0, results.length, ...byId.values());
  }
  const byId = new Map<string, CompletionEdition>();
  for (const result of results) {
    const edition = toEdition(result, query);
    const previous = byId.get(edition.id);
    byId.set(edition.id, previous && !previous.coverCandidates?.length && edition.coverCandidates?.length
      ? { ...edition, fieldSources: { ...edition.fieldSources, cover: source } } : edition);
  }
  return [...byId.values()];
}

export async function searchOpenLibraryEditions(book: CompletionIdentity, signal?: AbortSignal) {
  return searchOpenLibrary({ ...book, strategy: "legacy" }, signal);
}

function libraryMetadata(workId: string, work?: JsonRecord, editionId?: string, edition?: JsonRecord): LookupMetadata & { goodreads?: string } {
  const matchingWorks = list(edition?.works).flatMap((value) => key(record(value).key, "works") ?? []);
  if (matchingWorks.length && !matchingWorks.includes(workId)) throw new Error("La edición no coincide con la obra.");
  const description = edition?.description ?? work?.description;
  const languageKey = text(record(list(edition?.languages)[0]).key, 80);
  const goodreadsIds = new Set(list(record(edition?.identifiers).goodreads).filter((value): value is string =>
    typeof value === "string" && /^[1-9]\d{0,14}$/.test(value)));
  const language = text(languageKey?.replace(/^\/languages\//, ""), 60);
  const synopsis = text(typeof description === "string" ? description : record(description).value, 2500);
  return {
    isbn: isbnFrom(edition?.isbn_13, edition?.isbn_10),
    publisher: text(list(edition?.publishers)[0], 200),
    publicationYear: year(edition?.publish_date),
    pageCount: positiveInt(edition?.number_of_pages, 1000000),
    language,
    synopsis,
    coverId: list(edition?.covers ?? (!editionId ? work?.covers : undefined)).map((value) => positiveInt(value)).find(Boolean),
    goodreads: goodreadsIds.size === 1 ? `https://www.goodreads.com/book/show/${[...goodreadsIds][0]}` : undefined,
  };
}

export async function openLibraryDetails(workId: string, editionId?: string, signal?: AbortSignal): Promise<LookupMetadata> {
  const [work, edition] = await Promise.all([
    openLibraryJson(`/works/${workId}.json`, { paced: true, signal }),
    editionId ? openLibraryJson(`/books/${editionId}.json`, { paced: true, signal }) : undefined,
  ]);
  return libraryMetadata(workId, work, editionId, edition);
}

function communityRating(scores: JsonRecord | undefined, workId: string) {
  const { average, count } = record(scores?.summary);
  if (typeof average !== "number" || !Number.isFinite(average) || average < 1 || average > 5 || !positiveInt(count)) return;
  return { rating: Math.round(average * 100) / 100, ratingSourceUrl: `${origin}/works/${workId}` };
}

async function mainWorkRating(workId: string, book: CompletionIdentity, signal?: AbortSignal) {
  const params = new URLSearchParams({ title: book.title, author: book.author, fields: "key,title,author_name,edition_count", limit: String(limit) });
  const search = await openLibraryJson(`/search.json?${params}`, { paced: true, cache: false, signal });
  const matches = list(search?.docs).flatMap((raw) => {
    const work = record(raw);
    const id = key(work.key, "works");
    const editions = positiveInt(work.edition_count);
    const authors = list(work.author_name).filter((entry): entry is string => typeof entry === "string").join(", ");
    return id && editions && normalizeCompletionText(text(work.title, 140) ?? "") === normalizeCompletionText(book.title)
      && normalizeCompletionText(authors) === normalizeCompletionText(book.author) ? [{ id, editions }] : [];
  }).sort((a, b) => b.editions - a.editions);
  const [main, next] = matches;
  if (!main || main.id === workId || next?.editions === main.editions || !matches.some(({ id }) => id === workId)) return;
  return communityRating(await openLibraryJson(`/works/${main.id}/ratings.json`, { paced: true, cache: false, signal }), main.id);
}

export async function openLibraryCompletionDetails(workId: string, editionId: string | undefined, isbn: string | undefined, rating: boolean,
  ratingBook?: CompletionIdentity, signal?: AbortSignal): Promise<CompletionDetails> {
  const warnings: string[] = [];
  const get = async (path: string, label: string, cache = false) => {
    try { return await openLibraryJson(path, { paced: true, cache, signal }); }
    catch (error) { warnings.push(error instanceof Error ? `${label}: ${error.message}` : `No se pudo consultar ${label}.`); }
  };
  const [edition, work, scores] = await Promise.all([
    editionId ? get(`/books/${editionId}.json`, "Edición", true) : undefined,
    get(`/works/${workId}.json`, "Obra", true),
    rating ? get(`/works/${workId}/ratings.json`, "Puntuación") : undefined,
  ]);
  if (!work && !edition) throw new Error("No se pudo recuperar la ficha de Open Library.");
  if (editionId && !edition) warnings.push("No se pudo verificar el registro detallado de la edición.");
  const editionIsbns = [edition?.isbn_13, edition?.isbn_10].flatMap(list)
    .map((value) => typeof value === "string" ? normalizeIsbn(value) : undefined);
  if (isbn && edition && !editionIsbns.some((value) => value && matchesIsbn(isbn, value))) throw new Error("El ISBN no coincide con el registro detallado de la edición.");
  const metadata = libraryMetadata(workId, work, editionId, edition);
  let score = communityRating(scores, workId);
  if (ratingBook && record(scores?.summary).count === 0 && !score
    && normalizeCompletionText(text(work?.title, 140) ?? "") === normalizeCompletionText(ratingBook.title)) {
    try { score = await mainWorkRating(workId, ratingBook, signal); }
    catch { warnings.push("No se pudo consultar la puntuación de la ficha principal de la obra."); }
  }
  return { metadata: { ...metadata, ...score }, warnings };
}

export async function downloadOpenLibraryCover(id: number, size: "S" | "M" | "L" = "M") {
  const signal = AbortSignal.timeout(9000);
  let url = new URL(openLibraryCover(id, size));
  const file = `${String(id).padStart(10, "0")}-${size}.jpg`;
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
