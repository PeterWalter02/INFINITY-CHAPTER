import { bookGoodreadsLink, goodreadsBookUrl, httpsUrl, readingStores, readingUrl, type CatalogBook, type ReadingLinks } from "./catalog";
import { legacyIsbn, normalizeIsbn } from "./isbn";

export const completionLabels = {
  cover: "Portada", synopsis: "Sinopsis", publisher: "Editorial", publicationYear: "Año de publicación",
  pageCount: "Páginas", language: "Idioma", rating: "Puntuación", ratingSourceUrl: "Fuente de la puntuación",
  goodreads: "Goodreads", casa_del_libro: "Casa del Libro", fnac: "Fnac", amazon: "Amazon",
} as const;
export type CompletionField = keyof typeof completionLabels;
export const completionFields = Object.keys(completionLabels) as CompletionField[];
export const completionStores = ["goodreads", "casa_del_libro", "fnac", "amazon"] as const;
export type CompletionDraft = Partial<Record<CompletionField, string>>;
type Metadata = Pick<CatalogBook, "synopsis" | "publisher" | "publicationYear" | "pageCount" | "language" | "rating" | "ratingSourceUrl">;
export type CompletionPatch = Metadata & { readingLinks?: ReadingLinks };
export type CompletionSource = "Open Library" | "Google Books" | "BNE";
export type ConfidenceBand = "alta" | "media" | "baja";
export type CoverCandidate = { url: string; source: CompletionSource | "Manual"; coverId?: number; size?: "S" | "M" | "L" };
export type EditionMetadata = Metadata & { coverId?: number; goodreads?: string };
export type CompletionIdentity = Pick<CatalogBook, "title" | "author" | "isbn">
  & Partial<Pick<CatalogBook, "language" | "publisher" | "publicationYear" | "pageCount">>;
export type SearchQuery = CompletionIdentity & {
  strategy?: string; titleOnly?: boolean; wide?: boolean;
  alternateTitles?: string[];
};
export type CompletionEdition = EditionMetadata & CompletionIdentity & {
  id: string; source: CompletionSource; url: string; workId?: string; editionId?: string;
  subtitle?: string; alternateTitles?: string[]; synopsisLanguage?: string;
  coverCandidates?: CoverCandidate[]; coverValidated?: boolean; fieldSources?: Partial<Record<CompletionField | "cover", string>>;
  confidence?: number; band?: ConfidenceBand; reasons?: string[]; warnings?: string[];
  otherEdition?: boolean; titleOnly?: boolean; strategy?: string;
};
export type SearchStep = {
  strategy: string; description: string; source: CompletionSource; query: string;
  status: "ok" | "empty" | "error" | "limit" | "cache"; count: number; durationMs?: number; detail?: string;
};
export type SourceResponse = { source: CompletionSource; status: "ok" | "empty" | "error" | "limit"; count: number; error?: string };
export type CandidateAssessment = {
  id: string; title: string; author: string; isbn?: string; source: CompletionSource;
  confidence: number; band: ConfidenceBand; accepted: boolean; reason: string;
};
export type CompletionDiagnostic = {
  book: CompletionIdentity; steps: SearchStep[]; sourceResponses: SourceResponse[];
  candidates: CandidateAssessment[]; decision: string; warnings: string[];
};
export type CompletionSearch = {
  candidates: CompletionEdition[]; suggestedId?: string; warnings: string[];
  diagnostic: CompletionDiagnostic; confidence?: number; band?: ConfidenceBand;
  reviewLinks?: { goodreads: string }; otherEdition?: boolean;
};
export type CompletionDetails = { metadata: EditionMetadata; warnings: string[] };

const articles = new Set(["el", "la", "los", "las", "the", "un", "una", "le", "il"]);

export function normalizeCompletionText(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function normalizeForMatch(value: string, dropArticles = false) {
  const tokens = normalizeCompletionText(value).split(" ").filter(Boolean);
  return (dropArticles && tokens.length > 1 && articles.has(tokens[0]) ? tokens.slice(1) : tokens).join(" ");
}

export function stripTitleExtras(value: string) {
  return value
    .replace(/\s*\([^)]*\)/g, " ")
    .replace(/\s*\[[^\]]*\]/g, " ")
    .replace(/\s*\/\s*.+$/, "")
    .replace(/\s+\d+\s*$/, "")
    .replace(/\s*[.:]\s+(?=[\p{Lu}\p{N}])/u, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleVariants(value: string) {
  const cleaned = value.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const variants = new Set([value, cleaned, stripTitleExtras(value)]);
  for (const part of value.split(/\s*(?:\/|:|\.\s+(?=[\p{Lu}])|-)\s*/u)) {
    const candidate = part.trim();
    if (candidate.length > 1) variants.add(candidate);
  }
  return [...variants].filter(Boolean).slice(0, 5);
}

export function authorVariants(value: string) {
  const cleaned = value.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const variants = new Set([cleaned, normalizeCompletionText(cleaned)]);
  const parts = cleaned.split(/\s*,\s*/).filter(Boolean);
  if (parts.length === 2) {
    variants.add(`${parts[1]}, ${parts[0]}`);
    variants.add(`${parts[0]} ${parts[1]}`);
  } else {
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const surname = tokens.at(-1);
    const given = tokens.slice(0, -1).join(" ");
    if (surname && given) {
      variants.add(`${surname}, ${given}`);
      const initials = given.split(/\s+/).map((token) => token.replace(/\./g, "")).filter(Boolean)
        .map((token) => /^\p{Lu}$/u.test(token) ? `${token}.` : `${token[0]?.toUpperCase() ?? ""}.`).join(" ");
      if (initials) {
        variants.add(`${surname}, ${initials}`);
        variants.add(`${initials} ${surname}`);
      }
    }
  }
  return [...variants].filter(Boolean).slice(0, 6);
}

export function textSimilarity(a: string, b: string) {
  const left = normalizeForMatch(a, true);
  const right = normalizeForMatch(b, true);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const leftTokens = new Set(left.split(" "));
  const rightTokens = new Set(right.split(" "));
  const shared = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  const inclusion = left.includes(right) || right.includes(left) ? 0.1 : 0;
  return Math.min(1, shared / union + inclusion);
}

function isSpanishLanguage(language?: string) {
  return /^(es|spa|ca|cat)(?:$|-)/i.test(language ?? "");
}

function equivalentIsbn(expected?: string, found?: string) {
  if (!expected || !found) return false;
  return normalizeIsbn(found) === expected || normalizeIsbn(legacyIsbn(expected) ?? "") === normalizeIsbn(found)
    || normalizeIsbn(legacyIsbn(found) ?? "") === expected;
}

export function scoreCompletionCandidate(book: CompletionIdentity, candidate: CompletionEdition) {
  const reasons: string[] = [];
  let score = 0;
  const expectedIsbn = normalizeIsbn(book.isbn ?? "");
  const foundIsbn = candidate.isbn ? normalizeIsbn(candidate.isbn) : undefined;
  if (expectedIsbn && foundIsbn === expectedIsbn) { score += 40; reasons.push("ISBN-13 exacto"); }
  else if (equivalentIsbn(expectedIsbn, foundIsbn)) { score += 18; reasons.push("ISBN equivalente (10/13)"); }
  else if (expectedIsbn && foundIsbn) reasons.push("ISBN de otra edición");
  else if (!expectedIsbn && !foundIsbn) reasons.push("Catálogo y fuente sin ISBN");
  else reasons.push("La fuente no aporta ISBN");

  const titles = [candidate.title, ...(candidate.alternateTitles ?? []), candidate.subtitle].filter((value): value is string => !!value);
  const titleScore = Math.max(0, ...titles.map((title) => textSimilarity(book.title, title)));
  if (titleScore >= 0.99) { score += 30; reasons.push("Título idéntico"); }
  else if (titleScore >= 0.8) { score += 24; reasons.push("Título muy parecido"); }
  else if (titleScore >= 0.6) { score += 16; reasons.push("Título similar"); }
  else { score += Math.round(titleScore * 14); reasons.push("Título poco similar"); }

  const authorScore = textSimilarity(book.author, candidate.author);
  if (authorScore >= 0.99) { score += 20; reasons.push("Autoría idéntica"); }
  else if (authorScore >= 0.8) { score += 15; reasons.push("Autoría muy parecida"); }
  else if (authorScore >= 0.5) { score += 10; reasons.push("Autoría similar"); }
  else { score += Math.round(authorScore * 8); reasons.push("Autoría dudosa"); }

  if (isSpanishLanguage(candidate.language)) { score += 4; reasons.push("Idioma español o catalán"); }
  else if (candidate.language) { score += 2; reasons.push("Idioma distinto"); }
  if (book.language && candidate.language && normalizeForMatch(book.language) === normalizeForMatch(candidate.language)) score += 2;
  if (book.publisher && candidate.publisher && normalizeForMatch(book.publisher) === normalizeForMatch(candidate.publisher)) { score += 2; reasons.push("Editorial coincidente"); }
  if (book.publicationYear && candidate.publicationYear === book.publicationYear) score += 2;
  if (book.pageCount && candidate.pageCount === book.pageCount) score += 2;
  score += candidate.source === "BNE" ? 3 : 4;
  if (candidate.editionId) score += 2;
  if (candidate.otherEdition) { score -= 8; reasons.push("Datos de otra edición u obra"); }
  if (candidate.titleOnly) { score -= 20; reasons.push("Búsqueda solo por título"); }
  const confidence = Math.max(0, Math.min(100, score));
  return { confidence, reasons, band: confidenceBand(confidence) };
}

export function confidenceBand(confidence: number): ConfidenceBand {
  return confidence >= 58 ? "alta" : confidence >= 35 ? "media" : "baja";
}

function identityMatches(book: CompletionIdentity, edition: CompletionEdition) {
  return normalizeForMatch(stripTitleExtras(book.title), true) === normalizeForMatch(stripTitleExtras(edition.title), true)
    && normalizeForMatch(book.author, true) === normalizeForMatch(edition.author, true);
}

export function rankCompletionEditions(book: CompletionIdentity, candidates: CompletionEdition[]) {
  const isbn = normalizeIsbn(book.isbn ?? "");
  const matches = candidates.filter((candidate) => !isbn || candidate.isbn === isbn || candidate.otherEdition);
  const scored = matches.map((candidate) => ({ candidate, ...scoreCompletionCandidate(book, candidate) }));
  const ordered = scored.sort((a, b) => b.confidence - a.confidence
    || Number(identityMatches(book, b.candidate)) - Number(identityMatches(book, a.candidate))
    || Number(isSpanishLanguage(b.candidate.language)) - Number(isSpanishLanguage(a.candidate.language))
    || Number(!!b.candidate.editionId) - Number(!!a.candidate.editionId))
    .map(({ candidate, confidence, band, reasons }) => ({ ...candidate, confidence, band, reasons }));
  const first = ordered[0];
  const second = ordered[1];
  const automatic = first && first.band === "alta" && !first.otherEdition && !first.titleOnly
    && (first.editionId || first.source !== "Open Library") && (!second || second.band !== "alta" || first.confidence - second.confidence >= 6);
  // Conflicting evidence still needs a human decision even when an ISBN matches.
  const suggestedId = automatic && identityMatches(book, first) ? first.id : undefined;
  return { candidates: ordered, suggestedId };
}

export function currentCompletionValue(book: CatalogBook, field: CompletionField) {
  switch (field) {
    case "cover": return book.coverImage ?? book.coverPath ?? "";
    case "goodreads": return bookGoodreadsLink(book)?.href ?? "";
    case "casa_del_libro": case "fnac": case "amazon": return readingUrl(field, book.readingLinks?.[field] ?? "")?.href ?? "";
    default: return String(book[field] ?? "").trim();
  }
}

export function missingCompletionFields(book: CatalogBook) {
  return completionFields.filter((field) => field !== "ratingSourceUrl" && !currentCompletionValue(book, field));
}

export function purchaseLinks(book: CompletionIdentity) {
  const query = normalizeIsbn(book.isbn ?? "") ?? `${book.title.trim()} ${book.author.trim()}`.trim();
  const parameters = { casa_del_libro: "q", fnac: "Search", amazon: "k" } as const;
  return Object.fromEntries(Object.entries(parameters).map(([store, parameter]) => {
    const key = store as keyof typeof parameters;
    const { domain, searchPath } = readingStores[key];
    const url = new URL(searchPath, `https://www.${domain}`);
    url.searchParams.set(parameter, query);
    if (key === "amazon") url.searchParams.set("i", "stripbooks");
    return [key, url.href];
  })) as Pick<CompletionDraft, keyof typeof parameters>;
}

export function goodreadsSearchLink(book: CompletionIdentity) {
  const url = new URL("https://www.goodreads.com/search");
  url.searchParams.set("q", normalizeIsbn(book.isbn ?? "") ?? `${book.title.trim()} ${book.author.trim()}`.trim());
  return url.href;
}

export function offersExternalMetadata(book: CatalogBook, overwrite: boolean) {
  return overwrite || missingCompletionFields(book).some((field) => !["casa_del_libro", "fnac", "amazon"].includes(field));
}

export function movableGoodreadsSource(book: CatalogBook) {
  const legacy = goodreadsBookUrl(book.ratingSourceUrl ?? "");
  const currentLink = bookGoodreadsLink(book);
  return book.rating === undefined && legacy && currentLink?.href === legacy.href ? legacy : undefined;
}

export function completionDraft(book: CatalogBook, metadata: EditionMetadata, overwrite: boolean, coverUrl?: string): CompletionDraft {
  const eligible = (field: CompletionField) => overwrite || !currentCompletionValue(book, field);
  const draft: CompletionDraft = {};
  const proposals = { ...purchaseLinks(book), ...metadata, cover: coverUrl };
  const currentSource = currentCompletionValue(book, "ratingSourceUrl");
  const canUseRating = metadata.rating !== undefined && !!metadata.ratingSourceUrl && eligible("rating")
    && (eligible("ratingSourceUrl") || currentSource === metadata.ratingSourceUrl || !!movableGoodreadsSource(book));
  for (const field of completionFields) {
    if (field === "rating" || field === "ratingSourceUrl" ? !canUseRating : !eligible(field)) continue;
    const value = proposals[field];
    if (value !== undefined && String(value) !== currentCompletionValue(book, field)) draft[field] = String(value);
  }
  return draft;
}

export function pageCountDraft(book: CatalogBook, metadata: EditionMetadata): CompletionDraft {
  return book.pageCount === undefined && metadata.pageCount !== undefined ? { pageCount: String(metadata.pageCount) } : {};
}

export function assessCompletion(book: CatalogBook, draft: CompletionDraft, overwrite: boolean) {
  const fields: CompletionField[] = [];
  const issues: string[] = [];
  const patch: CompletionPatch = {};
  let coverUrl: string | undefined;
  for (const field of completionFields) {
    const current = currentCompletionValue(book, field);
    const value = draft[field]?.trim();
    const keepLegacyLink = field === "ratingSourceUrl" && patch.rating !== undefined && movableGoodreadsSource(book);
    if (!value || value === current || (current && !overwrite && !keepLegacyLink)) continue;
    const invalid = (message: string) => issues.push(`${completionLabels[field]}: ${message}`);
    switch (field) {
      case "cover": case "ratingSourceUrl": {
        const url = httpsUrl(value);
        if (!url) { invalid("introduce un enlace HTTPS válido."); continue; }
        if (field === "cover") coverUrl = url.href;
        else patch.ratingSourceUrl = url.href;
        break;
      }
      case "goodreads": case "casa_del_libro": case "fnac": case "amazon": {
        const url = field === "goodreads" ? goodreadsBookUrl(value) : readingUrl(field, value);
        if (!url) { invalid(`introduce un enlace HTTPS ${field === "goodreads" ? "a una ficha de Goodreads" : `de ${completionLabels[field]}`}.`); continue; }
        (patch.readingLinks ??= {})[field] = url.href;
        break;
      }
      case "rating": {
        const number = Number(value.replace(",", "."));
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(value) || number < 1 || number > 5) { invalid("usa un valor del 1 al 5, con hasta dos decimales."); continue; }
        if (number === book.rating) continue;
        patch[field] = number;
        break;
      }
      case "publicationYear": case "pageCount": {
        const number = Number(value);
        const max = field === "publicationYear" ? 9999 : 1000000;
        if (!/^\d+$/.test(value) || number < 1 || number > max) { invalid(`usa un entero entre 1 y ${max}.`); continue; }
        if (number === book[field]) continue;
        patch[field] = number;
        break;
      }
      default: {
        const max = field === "synopsis" ? 2500 : field === "publisher" ? 200 : 60;
        if (value.length > max) { invalid(`máximo ${max} caracteres.`); continue; }
        patch[field] = value;
      }
    }
    fields.push(field);
  }
  if (patch.ratingSourceUrl && !book.readingLinks?.goodreads && !patch.readingLinks?.goodreads) {
    const legacy = goodreadsBookUrl(book.ratingSourceUrl ?? "");
    if (legacy && legacy.href !== patch.ratingSourceUrl) (patch.readingLinks ??= {}).goodreads = legacy.href;
  }
  return { fields, issues, patch, coverUrl };
}

export type CompletionJob = {
  book: CatalogBook; draft: CompletionDraft; include: boolean;
  lookup: "found" | "not-found" | "error" | "not-needed";
  pendingReview?: boolean; coverId?: number; automaticCover?: string; coverCandidates?: readonly CoverCandidate[];
  warnings?: readonly string[]; confidence?: number; band?: ConfidenceBand;
};
export type CompletionOutcome = { id: string; status: "saved" | "unchanged" | "no-data" | "not-found" | "error"; book?: CatalogBook; errors: string[]; notFound: boolean };

export async function applyCompletionBatch(jobs: readonly CompletionJob[], overwrite: boolean, services: {
  download: (target: string | readonly CoverCandidate[], coverId?: number) => Promise<File>;
  persist: (book: CatalogBook, patch: CompletionPatch, cover: File | null) => Promise<{ book: CatalogBook; coverError?: string }>;
  progress: (outcome: CompletionOutcome, processed: number) => void;
  signal?: AbortSignal;
}) {
  const outcomes: CompletionOutcome[] = [];
  const seen = new Set<string>();
  for (const job of jobs) {
    if (services.signal?.aborted) break;
    if (!job.include || seen.has(job.book.id)) continue;
    seen.add(job.book.id);
    const result: CompletionOutcome = { id: job.book.id, status: "unchanged", errors: [], notFound: job.lookup === "not-found" };
    try {
      const { fields, issues, patch, coverUrl } = assessCompletion(job.book, job.draft, overwrite);
      if (job.pendingReview) throw new Error("Elige una edición o selecciona «Solo datos manuales y enlaces».");
      if (issues.length) throw new Error(issues.join(" "));
      let cover = null;
      if (coverUrl) {
        try { cover = await services.download(job.coverCandidates?.length ? job.coverCandidates : coverUrl, job.coverId); }
        catch (error) { result.errors.push(error instanceof Error ? error.message : "No se pudo descargar la portada."); }
      }
      if (cover || fields.some((field) => field !== "cover")) {
        const saved = await services.persist(job.book, patch, cover);
        if (saved.coverError) result.errors.push(saved.coverError);
        result.book = saved.book;
        if (cover && !saved.coverError || fields.some((field) => field !== "cover")) result.status = "saved";
      }
      if (job.warnings?.length) result.errors.push(...job.warnings);
      else if (job.lookup === "error") result.errors.push("No se pudo completar la búsqueda en las fuentes.");
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : "No se pudo actualizar este libro.");
    }
    if (result.status !== "saved") result.status = result.errors.length ? "error" : result.notFound ? "not-found"
      : missingCompletionFields(job.book).length ? "no-data" : "unchanged";
    outcomes.push(result);
    services.progress(result, outcomes.length);
  }
  return outcomes;
}
