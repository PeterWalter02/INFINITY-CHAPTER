import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeCompletionText, type CompletionEdition, type CompletionIdentity } from "./book-completion";
import { coverExtension, maxCoverSize } from "./book-cover-files";
import { searchGoogleBooks } from "./google-books";
import { normalizeIsbn } from "./isbn";
import { openLibraryCompletionDetails, searchOpenLibraryEditions } from "./open-library";

export const minCoverBytes = 2048;
export const minCoverWidth = 120;
export const minCoverHeight = 160;
export const minCoverAspectRatio = 1.15;
export const maxCoverAspectRatio = 2.2;

export type MissingCoverBook = {
  id: string;
  title: string;
  author: string;
  isbn?: string;
  language?: string;
  publisher?: string;
  coverImage?: string;
};

export type ValidatedCoverImage = {
  bytes: Uint8Array;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
  size: number;
  sourceUrl: string;
};

export type BackfillBookResult = {
  id: string;
  title: string;
  author: string;
  status: "updated" | "dry-run" | "not-found" | "skipped-existing" | "error";
  source?: string;
  coverId?: number;
  coverPath?: string;
  publicUrl?: string;
  width?: number;
  height?: number;
  reason?: string;
};

export type BackfillSummary = {
  dryRun: boolean;
  totalMissing: number;
  updated: number;
  dryRunReady: number;
  notFound: number;
  skippedExisting: number;
  errors: number;
  results: BackfillBookResult[];
};

const spanishTokens = new Set(["es", "spa", "esp", "es es", "es 419", "espanol", "castellano", "spanish"]);
const englishTokens = new Set(["en", "eng", "en us", "en gb", "ingles", "english"]);

export function isSpanishLanguage(value?: string) {
  const normalized = normalizeCompletionText(value ?? "");
  return !!normalized && (spanishTokens.has(normalized) || normalized.startsWith("es ") || normalized.startsWith("spa "));
}

function sameLanguageFamily(bookLanguage: string | undefined, editionLanguage: string | undefined) {
  if (!bookLanguage || !editionLanguage) return false;
  if (isSpanishLanguage(bookLanguage)) return isSpanishLanguage(editionLanguage);
  const a = normalizeCompletionText(bookLanguage);
  const b = normalizeCompletionText(editionLanguage);
  if (englishTokens.has(a) && englishTokens.has(b)) return true;
  return a === b;
}

function collapseInitials(value: string) {
  return normalizeCompletionText(value).replace(/\b([a-z])\s+(?=[a-z]\b)/g, "$1");
}

function authorTokens(value: string) {
  return normalizeCompletionText(value).split(/\s+/).filter((token) => token.length > 1);
}

function titleBase(value: string) {
  return normalizeCompletionText(value.split(/[:(\[]/)[0] ?? value);
}

const missingCoverFilter = "cover_image.is.null,cover_image.eq.";

export function matchesBookIdentity(book: Pick<MissingCoverBook, "title" | "author" | "isbn">, candidate: Pick<CompletionEdition, "title" | "author" | "isbn">) {
  const normalizedBookTitle = normalizeCompletionText(book.title);
  const normalizedCandidateTitle = normalizeCompletionText(candidate.title);
  if (!normalizedBookTitle || !normalizedCandidateTitle) return false;

  const titleMatch = normalizedBookTitle === normalizedCandidateTitle
    || titleBase(book.title) === titleBase(candidate.title)
    || normalizedCandidateTitle.startsWith(`${normalizedBookTitle} `)
    || normalizedBookTitle.startsWith(`${normalizedCandidateTitle} `);
  if (!titleMatch) return false;

  const normalizedBookAuthor = normalizeCompletionText(book.author);
  const normalizedCandidateAuthor = normalizeCompletionText(candidate.author);
  if (!normalizedBookAuthor || !normalizedCandidateAuthor) return false;

  const collapsedMatch = collapseInitials(book.author) === collapseInitials(candidate.author);
  const bookTokens = authorTokens(book.author);
  const candidateTokens = authorTokens(candidate.author);
  const tokenMatch = bookTokens.length > 0 && candidateTokens.length > 0 && (
    bookTokens.every((token) => candidateTokens.includes(token))
    || candidateTokens.every((token) => bookTokens.includes(token))
  );
  if (!collapsedMatch && !tokenMatch) return false;

  const bookIsbn = book.isbn ? normalizeIsbn(book.isbn) : undefined;
  const candidateIsbn = candidate.isbn ? normalizeIsbn(candidate.isbn) : undefined;
  if (bookIsbn && candidate.isbn && candidateIsbn !== bookIsbn) return false;

  return true;
}

function readUint16BE(bytes: Uint8Array, offset: number) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number) {
  return ((bytes[offset] << 24) >>> 0) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return;
  let offset = 2;
  while (offset + 1 < bytes.length) {
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0x00 || marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > bytes.length) break;
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof && segmentLength >= 7) {
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      return width > 0 && height > 0 ? { width, height } : undefined;
    }
    offset += segmentLength;
  }
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | undefined {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((byte, index) => bytes[index] !== byte)) return;
  const chunkType = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunkType !== "IHDR") return;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

function parseWebpDimensions(bytes: Uint8Array): { width: number; height: number } | undefined {
  if (bytes.length < 30) return;
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== "RIFF" || webp !== "WEBP") return;
  const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunk === "VP8X") {
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  if (chunk === "VP8L" && bytes[20] === 0x2f) {
    const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
    const width = 1 + (bits & 0x3fff);
    const height = 1 + ((bits >> 14) & 0x3fff);
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
}

export function inspectCoverImage(bytes: Uint8Array, rawContentType: string):
  | { ok: true; contentType: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp"; width: number; height: number }
  | { ok: false; reason: string } {
  const contentType = rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = coverExtension(contentType);
  if (!extension) return { ok: false, reason: `Tipo MIME no compatible: ${contentType || "desconocido"}.` };
  if (bytes.byteLength < minCoverBytes) return { ok: false, reason: `Imagen demasiado pequeña (${bytes.byteLength} bytes), posible marcador de posición.` };
  if (bytes.byteLength > maxCoverSize) return { ok: false, reason: "La imagen supera el límite de 5 MB." };

  const dimensions = extension === "jpg"
    ? parseJpegDimensions(bytes)
    : extension === "png"
      ? parsePngDimensions(bytes)
      : parseWebpDimensions(bytes);
  if (!dimensions) return { ok: false, reason: "El contenido no corresponde a una imagen válida o está corrupto." };

  const { width, height } = dimensions;
  if (width < minCoverWidth || height < minCoverHeight) {
    return { ok: false, reason: `Resolución insuficiente (${width}x${height} px).` };
  }
  const ratio = height / width;
  if (ratio < minCoverAspectRatio || ratio > maxCoverAspectRatio) {
    return { ok: false, reason: `Proporción no vertical para portada (${width}x${height} px).` };
  }
  return {
    ok: true,
    contentType: contentType as "image/jpeg" | "image/png" | "image/webp",
    extension,
    width,
    height,
  };
}

function isAllowedCoverRedirect(target: URL, fileName: string) {
  if (target.protocol !== "https:" || target.port || target.username || target.password) return false;
  if (target.hostname === "covers.openlibrary.org") return true;
  if (target.hostname === "archive.org") {
    return /^\/download\/[ml]_covers_\d+\/[ml]_covers_\d+_\d+\.zip\//.test(target.pathname)
      && target.pathname.endsWith(`/${fileName}`);
  }
  if (/^ia\d+(?:\.[a-z]{2})?\.archive\.org$/.test(target.hostname) && target.pathname === "/view_archive.php") {
    return target.searchParams.get("file") === fileName
      && /^\/\d+\/items\/[ml]_covers_\d+\/[ml]_covers_\d+_\d+\.zip$/.test(target.searchParams.get("archive") ?? "");
  }
  return false;
}

async function readBoundedBytes(body: ReadableStream<Uint8Array>, maxBytes: number) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("La imagen supera el límite de 5 MB.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function downloadValidatedOpenLibraryCover(
  coverId: number,
  fetchImpl: typeof fetch = fetch,
): Promise<ValidatedCoverImage | null> {
  if (!Number.isInteger(coverId) || coverId <= 0 || coverId > 2147483647) return null;
  const contact = process.env.OPEN_LIBRARY_CONTACT_EMAIL;
  const headers = { "User-Agent": `Infinity-Chapter${contact ? ` (${contact})` : ""}` };
  let bestFallback: ValidatedCoverImage | null = null;
  let unavailable = false;

  for (const size of ["L", "M"] as const) {
    const fileName = `${String(coverId).padStart(10, "0")}-${size}.jpg`;
    let currentUrl = new URL(`https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg?default=false`);
    let response: Response | undefined;
    try {
      for (let hop = 0; hop < 4; hop++) {
        const next = await fetchImpl(currentUrl, {
          headers,
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
          cache: "no-store",
        }).catch(() => {
          unavailable = true;
          return undefined;
        });
        if (!next) break;
        if (![301, 302, 303, 307, 308].includes(next.status)) {
          response = next;
          break;
        }
        const location = next.headers.get("location");
        await next.body?.cancel();
        if (!location) break;
        const resolved = new URL(location, currentUrl);
        if (!isAllowedCoverRedirect(resolved, fileName)) break;
        currentUrl = resolved;
      }
      if (!response || !response.ok || !response.body) {
        if (response && ([401, 403, 429].includes(response.status) || response.status >= 500)) unavailable = true;
        await response?.body?.cancel();
        continue;
      }
      const contentLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(contentLength) && contentLength > maxCoverSize) {
        await response.body.cancel();
        continue;
      }
      const contentType = response.headers.get("content-type") ?? "";
      const bytes = await readBoundedBytes(response.body, maxCoverSize);
      const inspection = inspectCoverImage(bytes, contentType);
      if (!inspection.ok) continue;

      const validated: ValidatedCoverImage = {
        bytes,
        contentType: inspection.contentType,
        extension: inspection.extension,
        width: inspection.width,
        height: inspection.height,
        size: bytes.byteLength,
        sourceUrl: `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg?default=false`,
      };
      if (size === "L" && inspection.width >= 200) return validated;
      if (!bestFallback || validated.width * validated.height > bestFallback.width * bestFallback.height) {
        bestFallback = validated;
      }
    } catch (error) {
      if (error instanceof TypeError || error instanceof DOMException) unavailable = true;
    }
  }
  if (!bestFallback && unavailable) throw new Error("El servidor de portadas de Open Library no respondió correctamente.");
  return bestFallback;
}

function candidateScore(book: MissingCoverBook, candidate: CompletionEdition) {
  let score = 0;
  const bookIsbn = book.isbn ? normalizeIsbn(book.isbn) : undefined;
  if (bookIsbn && candidate.isbn === bookIsbn) score += 100;
  if (sameLanguageFamily(book.language, candidate.language)) score += 40;
  else if ((!book.language || isSpanishLanguage(book.language)) && isSpanishLanguage(candidate.language)) score += 35;
  if (book.publisher && candidate.publisher) {
    const a = normalizeCompletionText(book.publisher);
    const b = normalizeCompletionText(candidate.publisher);
    if (a && b && (a === b || a.includes(b) || b.includes(a))) score += 20;
  }
  if (candidate.editionId) score += 10;
  if (candidate.coverId) score += 5;
  return score;
}

export type CoverLookupServices = {
  searchOpenLibrary: (book: CompletionIdentity) => Promise<CompletionEdition[]>;
  getOpenLibraryDetails: (workId: string, editionId: string | undefined, isbn: string | undefined) => Promise<{ coverId?: number }>;
  searchGoogleBooks: (book: CompletionIdentity) => Promise<CompletionEdition[]>;
  downloadCover: (coverId: number) => Promise<ValidatedCoverImage | null>;
};

const defaultLookupServices: CoverLookupServices = {
  searchOpenLibrary: searchOpenLibraryEditions,
  getOpenLibraryDetails: async (workId, editionId, isbn) => {
    const { metadata, warnings } = await openLibraryCompletionDetails(workId, editionId, isbn, false);
    if (!metadata.coverId && warnings.length) throw new Error("No se pudo comprobar el registro de Open Library.");
    return { coverId: metadata.coverId };
  },
  searchGoogleBooks,
  downloadCover: (coverId) => downloadValidatedOpenLibraryCover(coverId),
};

type CoverLookupOutcome = { status: "found"; cover: ValidatedCoverImage; coverId: number; source: string }
  | { status: "not-found" | "error"; reason: string };

async function lookupBookCover(
  book: MissingCoverBook,
  services: CoverLookupServices = defaultLookupServices,
): Promise<CoverLookupOutcome> {
  const normalizedIsbn = book.isbn ? normalizeIsbn(book.isbn) : undefined;
  const identity: CompletionIdentity = { title: book.title, author: book.author, isbn: normalizedIsbn };
  const collected: CompletionEdition[] = [];
  let lookupError: string | undefined;
  async function attempt<T>(query: () => Promise<T>, reason: string) {
    try { return await query(); }
    catch { lookupError ??= reason; }
  }
  const searchLibrary = (query: CompletionIdentity) => attempt(() => services.searchOpenLibrary(query),
    "No se pudo completar la consulta a Open Library. Puedes reintentarlo más tarde.");

  // 1. Open Library by ISBN (if present), otherwise by title + author.
  collected.push(...(await searchLibrary(identity) ?? []));

  // 2. If ISBN yielded nothing in Open Library, retry by title + author.
  if (normalizedIsbn && !collected.some((candidate) => matchesBookIdentity(book, candidate) && candidate.coverId)) {
    collected.push(...(await searchLibrary({ title: book.title, author: book.author }) ?? []));
  }

  // 3. Google Books bibliographic metadata fallback (only metadata/ISBNs, never downloading Google images).
  const hasMatchingWithCover = collected.some((candidate) => matchesBookIdentity(book, candidate) && candidate.coverId);
  if (!hasMatchingWithCover && process.env.GOOGLE_BOOKS_API_KEY) {
    const googleCandidates = await attempt(() => services.searchGoogleBooks(identity),
      "No se pudo completar la consulta de apoyo a Google Books. Puedes reintentarlo más tarde.") ?? [];
    const matchingGoogle = googleCandidates.filter((candidate) => matchesBookIdentity(book, candidate));
    const discoveredIsbns = [...new Set(matchingGoogle.map((candidate) => candidate.isbn).filter((value): value is string => !!value))];
    for (const candidateIsbn of discoveredIsbns.slice(0, 3)) {
      if (candidateIsbn === normalizedIsbn) continue;
      collected.push(...(await searchLibrary({ title: book.title, author: book.author, isbn: candidateIsbn }) ?? []));
    }
  }

  // Deduplicate and rank matching editions, prioritizing Spanish and matching publisher/ISBN.
  const deduped = new Map<string, CompletionEdition>();
  for (const candidate of collected) {
    if (!matchesBookIdentity(book, candidate)) continue;
    const existing = deduped.get(candidate.id);
    if (!existing || (!existing.coverId && candidate.coverId)) deduped.set(candidate.id, candidate);
  }
  const ranked = [...deduped.values()].sort((a, b) => candidateScore(book, b) - candidateScore(book, a));

  // If top matching editions do not expose coverId in the search payload, inspect up to 3 edition records.
  let inspectedDetails = 0;
  for (const candidate of ranked) {
    if (!candidate.coverId && candidate.workId && inspectedDetails < 3) {
      inspectedDetails++;
      const { workId, editionId, isbn } = candidate;
      const details = await attempt(() => services.getOpenLibraryDetails(workId, editionId, isbn),
        "No se pudo comprobar una ficha de Open Library. Puedes reintentarlo más tarde.");
      if (details?.coverId) candidate.coverId = details.coverId;
    }
  }

  const triedCoverIds = new Set<number>();
  for (const candidate of ranked) {
    if (!candidate.coverId || triedCoverIds.has(candidate.coverId)) continue;
    triedCoverIds.add(candidate.coverId);
    const { coverId } = candidate;
    const cover = await attempt(() => services.downloadCover(coverId),
      "No se pudo consultar el servidor de imágenes de Open Library. Puedes reintentarlo más tarde.");
    if (cover) {
      return { status: "found", cover, coverId, source: candidate.url };
    }
  }

  if (lookupError) return { status: "error", reason: lookupError };
  const otherEdition = normalizedIsbn && collected.some((candidate) => candidate.isbn
    && normalizeIsbn(candidate.isbn) !== normalizedIsbn && matchesBookIdentity({ ...book, isbn: undefined }, candidate));
  const reason = triedCoverIds.size ? "Las imágenes de la edición no estaban disponibles o no cumplían los requisitos de portada."
    : otherEdition ? "Se encontraron ediciones con otro ISBN, pero ninguna portada para la edición del catálogo."
    : ranked.length ? "Se encontró el libro, pero Open Library no proporciona una imagen de portada para esa edición."
    : collected.length ? "Los resultados no coincidían con el título y la autoría del libro."
    : "Open Library no devolvió resultados para este libro.";
  return { status: "not-found", reason };
}

export async function findAndValidateBookCover(book: MissingCoverBook, services?: CoverLookupServices) {
  const result = await lookupBookCover(book, services);
  if (result.status !== "found") return null;
  const { cover, coverId, source } = result;
  return { cover, coverId, source };
}

export async function verifyPublicCoverUrl(url: string, fetchImpl: typeof fetch = fetch) {
  try {
    const response = await fetchImpl(url, { method: "GET", signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return false;
    }
    const contentType = response.headers.get("content-type") ?? "";
    const bytes = await readBoundedBytes(response.body, maxCoverSize);
    return inspectCoverImage(bytes, contentType).ok;
  } catch {
    return false;
  }
}

export async function fetchBooksMissingCovers(
  db: SupabaseClient,
  options: { limit?: number; bookId?: string } = {},
): Promise<MissingCoverBook[]> {
  const missing: MissingCoverBook[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    let query = db.from("books")
      .select("id,title,author,isbn,language,publisher,cover_image")
      .or(missingCoverFilter)
      .order("title")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (options.bookId) query = query.eq("id", options.bookId);

    const { data, error } = await query;
    if (error) throw new Error(`No se pudo consultar la tabla books: ${error.message}`);
    for (const row of data ?? []) {
      if (typeof row.cover_image === "string" && row.cover_image.trim()) continue;
      missing.push({
        id: row.id,
        title: row.title,
        author: row.author,
        isbn: row.isbn ?? undefined,
        language: row.language ?? undefined,
        publisher: row.publisher ?? undefined,
        coverImage: row.cover_image ?? undefined,
      });
      if (options.limit && missing.length >= options.limit) return missing;
    }
    if (!data || data.length < pageSize || options.bookId) return missing;
  }
}

export type BackfillPersistence = {
  fetchMissingBooks: (options: { limit?: number; bookId?: string }) => Promise<MissingCoverBook[]>;
  uploadCover: (path: string, cover: ValidatedCoverImage) => Promise<string>;
  verifyPublicUrl: (publicUrl: string) => Promise<boolean>;
  updateBookCoverPath: (bookId: string, coverPath: string) => Promise<"updated" | "already-has-cover">;
};

export function createSupabaseBackfillPersistence(db: SupabaseClient): BackfillPersistence {
  const bucket = "book-covers";
  return {
    fetchMissingBooks: (options) => fetchBooksMissingCovers(db, options),
    uploadCover: async (path, cover) => {
      const { error } = await db.storage.from(bucket).upload(path, cover.bytes, { contentType: cover.contentType });
      if (error) throw new Error(`Error al subir portada a Storage: ${error.message}`);
      const { data } = db.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },
    verifyPublicUrl: (publicUrl) => verifyPublicCoverUrl(publicUrl),
    updateBookCoverPath: async (bookId, coverPath) => {
      const { data, error } = await db.from("books")
        .update({ cover_image: coverPath })
        .eq("id", bookId)
        .or(missingCoverFilter)
        .select("id,cover_image")
        .maybeSingle();
      if (error) throw new Error(`Error al actualizar books: ${error.message}`);
      return data ? "updated" : "already-has-cover";
    },
  };
}

export async function runCoverBackfill(
  options: { dryRun: boolean; limit?: number; bookId?: string; log?: (message: string) => void },
  deps: {
    persistence: BackfillPersistence;
    lookup?: CoverLookupServices;
    randomUuid?: () => string;
  },
): Promise<BackfillSummary> {
  const log = options.log ?? (() => {});
  const randomUuid = deps.randomUuid ?? (() => crypto.randomUUID());
  const books = await deps.persistence.fetchMissingBooks({ limit: options.limit, bookId: options.bookId });
  const results: BackfillBookResult[] = [];
  let updated = 0;
  let dryRunReady = 0;
  let notFound = 0;
  let skippedExisting = 0;
  let errors = 0;

  for (const book of books) {
    if (book.coverImage?.trim()) {
      skippedExisting++;
      results.push({ id: book.id, title: book.title, author: book.author, status: "skipped-existing", reason: "Ya tiene portada." });
      continue;
    }

    try {
      const match = await lookupBookCover(book, deps.lookup);
      if (match.status !== "found") {
        if (match.status === "error") errors++;
        else notFound++;
        log(`[${match.status === "error" ? "ERROR" : "SIN PORTADA"}] ${book.title}: ${match.reason}`);
        results.push({ id: book.id, title: book.title, author: book.author, status: match.status, reason: match.reason });
        continue;
      }

      const coverPath = `${book.id}/${randomUuid()}.${match.cover.extension}`;
      if (options.dryRun) {
        dryRunReady++;
        log(`[SIMULACIÓN] ${book.title} -> ${coverPath} (${match.cover.width}x${match.cover.height}, ${match.source})`);
        results.push({
          id: book.id,
          title: book.title,
          author: book.author,
          status: "dry-run",
          source: match.source,
          coverId: match.coverId,
          coverPath,
          width: match.cover.width,
          height: match.cover.height,
        });
        continue;
      }

      const publicUrl = await deps.persistence.uploadCover(coverPath, match.cover);
      const accessible = await deps.persistence.verifyPublicUrl(publicUrl);
      if (!accessible) {
        errors++;
        log(`[ERROR] ${book.title}: la portada subida no respondió correctamente desde Storage (${publicUrl}).`);
        results.push({
          id: book.id,
          title: book.title,
          author: book.author,
          status: "error",
          reason: "La portada subida no pudo verificarse desde su URL pública.",
        });
        continue;
      }

      const outcome = await deps.persistence.updateBookCoverPath(book.id, coverPath);
      if (outcome === "already-has-cover") {
        skippedExisting++;
        log(`[OMITIDO] ${book.title}: ya tenía portada en la base de datos.`);
        results.push({ id: book.id, title: book.title, author: book.author, status: "skipped-existing", reason: "Ya tenía portada." });
        continue;
      }

      updated++;
      log(`[ACTUALIZADO] ${book.title} -> ${coverPath} (${match.cover.width}x${match.cover.height})`);
      results.push({
        id: book.id,
        title: book.title,
        author: book.author,
        status: "updated",
        source: match.source,
        coverId: match.coverId,
        coverPath,
        publicUrl,
        width: match.cover.width,
        height: match.cover.height,
      });
    } catch (reason) {
      errors++;
      const message = reason instanceof Error ? reason.message : "Error inesperado procesando el libro.";
      log(`[ERROR] ${book.title}: ${message}`);
      results.push({ id: book.id, title: book.title, author: book.author, status: "error", reason: "No se pudo guardar la portada de este libro." });
    }
  }

  return {
    dryRun: options.dryRun,
    totalMissing: books.length,
    updated,
    dryRunReady,
    notFound,
    skippedExisting,
    errors,
    results,
  };
}
