import { bookGoodreadsLink, goodreadsBookUrl, httpsUrl, readingStores, readingUrl, type CatalogBook, type ReadingLinks } from "./catalog";
import { normalizeIsbn } from "./isbn";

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
export type EditionMetadata = Metadata & { coverId?: number; goodreads?: string };
export type CompletionIdentity = Pick<CatalogBook, "title" | "author" | "isbn">;
export type CompletionEdition = EditionMetadata & CompletionIdentity & {
  id: string; source: "Open Library" | "Google Books"; url: string; workId?: string; editionId?: string;
};
export type CompletionSearch = { candidates: CompletionEdition[]; suggestedId?: string; warnings: string[] };
export type CompletionDetails = { metadata: EditionMetadata; warnings: string[] };

export function normalizeCompletionText(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function identityMatches(book: CompletionIdentity, edition: CompletionEdition) {
  return normalizeCompletionText(book.title) === normalizeCompletionText(edition.title)
    && normalizeCompletionText(book.author) === normalizeCompletionText(edition.author);
}

export function rankCompletionEditions(book: CompletionIdentity, candidates: CompletionEdition[]) {
  const isbn = normalizeIsbn(book.isbn ?? "");
  const matches = candidates.filter((candidate) => isbn ? candidate.isbn === isbn : true);
  const locale = (edition: CompletionEdition) => /^(es|spa|ca|cat)(?:$|-)/i.test(edition.language ?? "") ? 1 : 0;
  const ordered = matches.sort((a, b) => Number(identityMatches(book, b)) - Number(identityMatches(book, a))
    || locale(b) - locale(a) || Number(!!b.editionId) - Number(!!a.editionId));
  const first = ordered[0];
  // Even an exact ISBN with conflicting title/author needs a human decision.
  const suggestedId = ordered.length === 1 && first && identityMatches(book, first)
    && (first.editionId || first.source === "Google Books") ? first.id : undefined;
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
  pendingReview?: boolean; coverId?: number; automaticCover?: string; warnings?: readonly string[];
};
export type CompletionOutcome = { id: string; status: "saved" | "unchanged" | "no-data" | "not-found" | "error"; book?: CatalogBook; errors: string[]; notFound: boolean };

export async function applyCompletionBatch(jobs: readonly CompletionJob[], overwrite: boolean, services: {
  download: (url: string, coverId?: number) => Promise<File>;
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
        try { cover = await services.download(coverUrl, coverUrl === job.automaticCover ? job.coverId : undefined); }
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
