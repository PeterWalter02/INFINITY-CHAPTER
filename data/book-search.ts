import { searchBne } from "./bne";
import { authorVariants, confidenceBand, normalizeForMatch, rankCompletionEditions, scoreCompletionCandidate, stripTitleExtras, titleVariants,
  goodreadsSearchLink, type CandidateAssessment, type CompletionDiagnostic, type CompletionEdition, type CompletionIdentity,
  type CompletionSearch, type CompletionSource, type CoverCandidate, type SearchQuery, type SearchStep, type SourceResponse } from "./book-completion";
import { validateCoverUrl } from "./cover-validation";
import { searchGoogleBooks } from "./google-books";
import { compactIsbn, legacyIsbn, normalizeIsbn } from "./isbn";
import { openLibraryCompletionDetails, searchOpenLibrary } from "./open-library";
import { cached, cacheKey, remember } from "./search-cache";
import { SourceError } from "./search-http";

export type SearchOptions = { wide?: boolean; refresh?: boolean; signal?: AbortSignal };

type Strategy = { id: string; description: string; query: SearchQuery; sources: CompletionSource[] };
type RunContext = { steps: SearchStep[]; warnings: string[]; signal?: AbortSignal };

const allSources: CompletionSource[] = ["Open Library", "Google Books", "BNE"];
const reviewFields = ["synopsis", "publisher", "publicationYear", "pageCount", "language", "rating", "ratingSourceUrl", "goodreads"] as const;

const sourceSearch = (source: CompletionSource) => {
  if (source === "Google Books") return searchGoogleBooks;
  if (source === "BNE") return searchBne;
  return searchOpenLibrary;
};

function unique<T>(values: readonly T[]) { return [...new Set(values)]; }

function strategies(book: CompletionIdentity, wide: boolean): Strategy[] {
  const list: Strategy[] = [];
  const push = (id: string, description: string, query: SearchQuery, sources: CompletionSource[] = allSources) => {
    list.push({ id, description, query: { ...query, strategy: id }, sources });
  };
  const isbn = normalizeIsbn(book.isbn ?? "");
  const rawIsbn = compactIsbn(book.isbn ?? "");
  const legacy = isbn ? legacyIsbn(isbn) : undefined;
  if (isbn) push("isbn13", "ISBN-13 exacto", { ...book, isbn });
  if (legacy && legacy !== isbn) push("isbn10", "ISBN-10 convertido a ISBN-13", { ...book, isbn: legacy });
  if (rawIsbn && rawIsbn !== isbn && rawIsbn !== legacy) push("isbn-limpio", "ISBN sin guiones ni espacios", { ...book, isbn: rawIsbn });
  const base = { title: book.title, author: book.author, isbn: undefined };
  push("titulo-autor", "Título y autoría exactos", base);
  const cleanTitle = stripTitleExtras(book.title);
  if (cleanTitle && cleanTitle !== book.title) push("titulo-limpio", "Título sin subtítulo, serie ni volumen", { ...base, title: cleanTitle });
  const normalized = normalizeForMatch(book.title, true);
  if (normalized && normalized !== normalizeForMatch(book.title)) {
    push("titulo-normalizado", "Título y autoría sin acentos ni artículos", { ...base, title: normalized, author: normalizeForMatch(book.author) });
  }
  push("obra-general", "Obra general para portada y sinopsis de otra edición", { ...base, title: cleanTitle || book.title }, ["Open Library", "Google Books"]);
  const secondary: CompletionSource[] = ["Open Library", "Google Books"];
  for (const author of authorVariants(book.author).slice(0, 3)) {
    if (normalizeForMatch(author) === normalizeForMatch(book.author)) continue;
    push("autoria-variante", `Autoría alternativa: ${author}`, { ...base, title: normalized || cleanTitle || book.title, author }, secondary);
  }
  for (const title of titleVariants(book.title).slice(1, 3)) {
    if (normalizeForMatch(title) === normalizeForMatch(book.title)) continue;
    push("titulo-alternativo", `Título original o traducido: ${title}`, { ...base, title }, secondary);
  }
  if (wide) push("titulo-solo", "Solo título, exige coincidencia alta", { ...base, author: "", titleOnly: true }, secondary);
  return list;
}

async function runSource(source: CompletionSource, query: SearchQuery, step: Strategy, context: RunContext) {
  const started = Date.now();
  const recordStep = (status: SearchStep["status"], count: number, detail?: string) => {
    context.steps.push({ strategy: step.id, description: step.description, source, query: query.isbn ?? query.title,
      status, count, durationMs: Date.now() - started, detail });
  };
  try {
    const candidates = await sourceSearch(source)(query, context.signal);
    recordStep(candidates.length ? "ok" : "empty", candidates.length);
    return candidates;
  } catch (error) {
    const limit = error instanceof SourceError && error.limit;
    const message = error instanceof Error ? error.message : "Error inesperado.";
    recordStep(limit ? "limit" : "error", 0, message);
    context.warnings.push(message);
    return [];
  }
}

async function validateCovers(candidates: CompletionEdition[], context: RunContext, signal?: AbortSignal) {
  let checked = 0;
  for (const candidate of candidates.slice(0, 6)) {
    if (candidate.coverValidated) continue;
    const urls = unique((candidate.coverCandidates ?? []).map((entry) => entry.url)).slice(0, 2);
    const valid: CoverCandidate[] = [];
    for (const url of urls) {
      if (checked >= 10 || signal?.aborted) break;
      checked++;
      const result = await validateCoverUrl(url, signal);
      const original = (candidate.coverCandidates ?? []).find((entry) => entry.url === url);
      if (result.error || !result.url) {
        (candidate.warnings ??= []).push(`Portada descartada (${candidate.source}): ${result.error ?? "URL no válida."}`);
        context.steps.push({ strategy: "portada", description: "Validación de portada", source: candidate.source,
          query: url.split("?")[0], status: "error", count: 0, detail: result.error ?? "URL no válida." });
        continue;
      }
      const validatedUrl = result.url;
      const base = original ?? { url: validatedUrl, source: candidate.source };
      valid.push({ ...base, url: validatedUrl });
      context.steps.push({ strategy: "portada", description: "Validación de portada", source: candidate.source,
        query: validatedUrl.split("?")[0], status: "ok", count: 1, detail: `${result.width}×${result.height}` });
      break;
    }
    if (valid.length) candidate.coverCandidates = valid;
    else candidate.coverCandidates = [];
    candidate.coverValidated = true;
  }
}

function sameWork(a: CompletionEdition, b: CompletionEdition) {
  if (a.workId && b.workId) return a.workId === b.workId;
  if (a.isbn && b.isbn && normalizeIsbn(a.isbn) === normalizeIsbn(b.isbn)) return true;
  return normalizeForMatch(a.title) === normalizeForMatch(b.title) && normalizeForMatch(a.author) === normalizeForMatch(b.author);
}

function sameEdition(a: CompletionEdition, b: CompletionEdition) {
  if (a.editionId && b.editionId && a.editionId === b.editionId) return true;
  const isbn = normalizeIsbn(a.isbn ?? "");
  return isbn !== undefined && isbn === normalizeIsbn(b.isbn ?? "");
}

async function enrich(candidates: CompletionEdition[], book: CompletionIdentity, context: RunContext) {
  for (const candidate of candidates.slice(0, 2)) {
    if (!candidate.workId || context.signal?.aborted) continue;
    const isbn = candidate.isbn && normalizeIsbn(candidate.isbn) === normalizeIsbn(book.isbn ?? "") ? book.isbn : undefined;
    try {
      const details = await openLibraryCompletionDetails(candidate.workId, candidate.editionId, isbn, true, book, context.signal);
      const defined = Object.entries(details.metadata).filter(([, value]) => value !== undefined && value !== null) as [keyof typeof details.metadata, unknown][];
      for (const [field, value] of defined) (candidate as Record<string, unknown>)[field] = value;
      candidate.fieldSources = { ...candidate.fieldSources,
        ...Object.fromEntries(defined.map(([field]) => [field, candidate.source])) };
      if (details.metadata.coverId) {
        candidate.coverId = details.metadata.coverId;
        candidate.coverCandidates = (["L", "M", "S"] as const).map((size) => ({
          url: `https://covers.openlibrary.org/b/id/${details.metadata.coverId}-${size}.jpg?default=false`, source: candidate.source, coverId: details.metadata.coverId, size,
        }));
      }
      context.warnings.push(...details.warnings);
    } catch (error) {
      context.warnings.push(error instanceof Error ? error.message : "No se pudieron ampliar los datos de la edición.");
    }
  }
}

function merge(candidates: CompletionEdition[]) {
  const primary = candidates[0];
  if (!primary) return;
  for (const other of candidates.slice(1, 8)) {
    const otherScore = other.confidence ?? scoreCompletionCandidate({ title: primary.title, author: primary.author, isbn: primary.isbn }, other).confidence;
    if (otherScore < 35 || !sameWork(primary, other)) continue;
    let merged = false;
    if (!primary.coverCandidates?.length && other.coverCandidates?.length) {
      primary.coverCandidates = other.coverCandidates;
      primary.coverId = other.coverId;
      primary.fieldSources = { ...primary.fieldSources, cover: other.source };
      merged = true;
    }
    for (const field of reviewFields) {
      if (primary[field] !== undefined || other[field] === undefined) continue;
      // Pagination cannot be inferred from another edition of the same work.
      if (field === "pageCount" && !sameEdition(primary, other)) continue;
      (primary as unknown as Record<string, unknown>)[field] = other[field];
      primary.fieldSources = { ...primary.fieldSources, [field]: `${other.source}${other.title !== primary.title ? ` · ${other.title}` : ""}` };
      merged = true;
    }
    if (merged) {
      primary.warnings = unique([...(primary.warnings ?? []), `Datos combinados con ${other.source}; revisa que pertenezcan a la misma edición.`]);
      if (other.isbn && primary.isbn && normalizeIsbn(other.isbn) !== normalizeIsbn(primary.isbn)) primary.otherEdition = true;
    }
  }
}

function diagnostic(book: CompletionIdentity, context: RunContext, all: CompletionEdition[], chosen: CompletionEdition[], suggestedId?: string, decision?: string): CompletionDiagnostic {
  const responses = new Map<CompletionSource, SourceResponse>();
  for (const source of allSources) responses.set(source, { source, status: "empty", count: 0 });
  for (const step of context.steps) {
    if (step.strategy === "portada") continue;
    const current = responses.get(step.source);
    if (!current) continue;
    current.count += step.count;
    if (step.status === "ok") current.status = "ok";
    else if (step.status === "limit") current.status = "limit";
    else if (step.status === "error" && current.status !== "ok" && current.status !== "limit") current.status = "error";
  }
  const accepted = new Set([suggestedId, ...chosen.map((entry) => entry.id)].filter(Boolean));
  const candidates: CandidateAssessment[] = all.slice(0, 12).map((candidate) => {
    const score = scoreCompletionCandidate(book, candidate);
    const reason = [...score.reasons, candidate.otherEdition ? "Procede de otra edición" : "", candidate.titleOnly ? "Sin autoría" : "",
      accepted.has(candidate.id) ? "Mostrado para revisión" : "No seleccionado"].filter(Boolean).join(" · ");
    return { id: candidate.id, title: candidate.title, author: candidate.author, isbn: candidate.isbn, source: candidate.source,
      confidence: score.confidence, band: score.band, accepted: accepted.has(candidate.id), reason };
  });
  return { book, steps: context.steps.slice(0, 80), sourceResponses: [...responses.values()], candidates,
    decision: decision ?? (suggestedId ? "Coincidencia alta aceptada automáticamente." : chosen.length ? "Coincidencia media: revisa las opciones." : "Sin resultados utilizables."),
    warnings: unique(context.warnings).slice(0, 20) };
}

export async function searchCompletion(book: CompletionIdentity, options: SearchOptions = {}): Promise<CompletionSearch> {
  const key = cacheKey("completion", book.title, book.author, book.isbn ?? "", options.wide ? "wide" : "normal");
  if (!options.refresh) {
    const hit = cached<CompletionSearch>(key);
    if (hit) return { ...hit, reviewLinks: { goodreads: goodreadsSearchLink(book) } };
  }
  const context: RunContext = { steps: [], warnings: [] };
  const found = new Map<string, CompletionEdition>();
  let suggestedId: string | undefined;
  let decision: string | undefined;

  const plan = strategies(book, !!options.wide);
  for (const step of plan) {
    if (options.signal?.aborted) break;
    const batches = await Promise.all(step.sources.map((source) => runSource(source, step.query, step, context)));
    for (const batch of batches) {
      for (const candidate of batch) {
        if (step.id === "obra-general" && (!book.isbn || normalizeIsbn(candidate.isbn ?? "") !== normalizeIsbn(book.isbn))) {
          candidate.otherEdition = true;
          candidate.warnings = unique([...(candidate.warnings ?? []), "Portada o sinopsis proceden de otra edición de la obra."]);
        }
        if (!found.has(candidate.id)) found.set(candidate.id, candidate);
      }
    }
    const ranked = rankCompletionEditions(book, [...found.values()]).candidates.slice(0, 8);
    await enrich(ranked, book, context);
    await validateCovers(ranked, context, options.signal);
    merge(ranked);
    for (const candidate of ranked) found.set(candidate.id, candidate);
    const final = rankCompletionEditions(book, [...found.values()]);
    suggestedId = final.suggestedId;
    if (suggestedId) { decision = `Estrategia «${step.description}»: coincidencia alta aceptada.`; break; }
    if (step.id === "titulo-solo" && final.candidates.some((candidate) => candidate.band === "alta")) {
      decision = "Solo título con coincidencia alta: revisa el candidato antes de guardar.";
      break;
    }
  }

  const final = rankCompletionEditions(book, [...found.values()]);
  const ranked = final.candidates;
  const high = ranked.filter((candidate) => candidate.band === "alta" && !candidate.otherEdition && !candidate.titleOnly);
  const medium = ranked.filter((candidate) => candidate.band === "media" || candidate.otherEdition || candidate.titleOnly);
  const chosen = suggestedId ? high.slice(0, 5) : medium.slice(0, 5);
  if (!suggestedId && !decision) {
    decision = chosen.length ? "Coincidencia media o edición alternativa: selecciona una opción."
      : found.size ? "Los candidatos tienen coincidencia baja; no se guarda nada automáticamente."
        : "Ninguna fuente devolvió resultados para las búsquedas realizadas.";
  }
  const otherEdition = chosen.some((candidate) => candidate.otherEdition);
  const hasCover = chosen.some((candidate) => candidate.coverCandidates?.length);
  const hasSynopsis = chosen.some((candidate) => candidate.synopsis);
  if (chosen.length && !hasCover && !hasSynopsis) context.warnings.push("No se encontró portada ni sinopsis verificadas en las fuentes consultadas.");
  if (chosen.some((candidate) => candidate.synopsis && candidate.synopsisLanguage && !/^(es|spa|ca|cat)/i.test(candidate.synopsisLanguage))) {
    context.warnings.push("La sinopsis propuesta está en otro idioma: acéptala solo si quieres conservarla.");
  }
  const result: CompletionSearch = {
    candidates: chosen, suggestedId: suggestedId && chosen.some((candidate) => candidate.id === suggestedId) ? suggestedId : undefined,
    warnings: unique(context.warnings), diagnostic: diagnostic(book, context, [...found.values()], chosen, suggestedId, decision),
    band: chosen[0]?.band ?? confidenceBand(0), confidence: chosen[0]?.confidence, otherEdition,
    reviewLinks: { goodreads: goodreadsSearchLink(book) },
  };
  if (result.candidates.length || result.warnings.length) remember(key, result);
  return result;
}
