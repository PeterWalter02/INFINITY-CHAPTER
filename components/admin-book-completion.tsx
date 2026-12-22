"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { applyCompletionBatch, assessCompletion, completionDraft, completionFields, completionLabels, completionStores, currentCompletionValue, missingCompletionFields, movableGoodreadsSource, normalizeCompletionText, offersExternalMetadata, pageCountDraft, purchaseLinks,
  type CompletionDetails, type CompletionDiagnostic, type CompletionEdition, type CompletionJob, type CompletionOutcome, type CompletionSearch, type ConfidenceBand } from "../data/book-completion";
import { downloadImportCover } from "../data/book-cover-files";
import { copyCoverCandidates, copyOpenLibraryCover, openLibraryCover } from "../data/book-lookup";
import { httpsUrl, readingUrl, type CatalogBook } from "../data/catalog";
import { persistBookCompletion } from "../data/supabase-catalog";
import { BookCover } from "./book-cover";

type Preview = CompletionJob & { candidates: CompletionEdition[]; edition: string; warnings: string[]; searchWarnings: string[];
  diagnostic?: CompletionDiagnostic; decision?: string; confidence?: number; band?: ConfidenceBand;
  fieldSources?: Record<string, string>; synopsisLanguage?: string; reviewLinks?: { goodreads: string };
  otherEdition?: boolean; pagesOnly?: boolean; outcome?: CompletionOutcome };
type Filter = "all" | "incomplete" | "cover" | "synopsis" | "pageCount" | "rating" | "links";
type Activity = { label: string; done: number; total: number };

const filterOptions: Record<Filter, string> = {
  all: "Todos", incomplete: "Solo incompletos", cover: "Sin portada", synopsis: "Sin sinopsis", pageCount: "Sin páginas", rating: "Sin puntuación", links: "Falta algún enlace",
};
const outcomeLabels: Record<CompletionOutcome["status"], string> = {
  saved: "Actualizado", unchanged: "Sin cambios", "no-data": "Sin datos nuevos", "not-found": "No encontrado", error: "Con errores",
};
const bandLabels: Record<ConfidenceBand, string> = { alta: "Alta", media: "Media", baja: "Baja" };
const manual = "manual";
const batchSize = 3;

async function lookup<T>(params: URLSearchParams, token: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/admin/book-completion?${params}`, { headers: { authorization: `Bearer ${token}` }, signal });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "No se pudo hacer la búsqueda.");
  }
  return response.json();
}

function message(error: unknown) { return error instanceof Error ? error.message : "Ha ocurrido un error inesperado."; }
function unique(values: readonly string[]) { return [...new Set(values.filter(Boolean))]; }

async function chooseEdition(row: Preview, id: string, overwrite: boolean, token: string, signal: AbortSignal): Promise<Preview> {
  const candidate = row.candidates.find((entry) => entry.id === id);
  if (!candidate) return { ...row, edition: id, pendingReview: id !== manual, draft: row.pagesOnly ? {} : completionDraft(row.book, {}, overwrite),
    coverId: undefined, automaticCover: undefined, coverCandidates: undefined, fieldSources: undefined, warnings: row.searchWarnings };
  let metadata = candidate;
  let warnings = row.searchWarnings;
  if (candidate.workId) {
    const params = new URLSearchParams({ work: candidate.workId });
    if (candidate.editionId) params.set("edition", candidate.editionId);
    if (row.book.isbn && candidate.editionId) params.set("isbn", row.book.isbn);
    if (!row.pagesOnly && (overwrite || row.book.rating === undefined)) {
      params.set("rating", "1");
      params.set("title", candidate.title);
      params.set("author", candidate.author);
    }
    const details = await lookup<CompletionDetails>(params, token, signal);
    const defined = Object.fromEntries(Object.entries(details.metadata).filter(([, value]) => value != null));
    metadata = { ...candidate, ...defined };
    if (details.metadata.pageCount !== undefined) metadata.fieldSources = { ...candidate.fieldSources, pageCount: candidate.source };
    warnings = [...warnings, ...details.warnings];
  }
  const automaticCover = metadata.coverCandidates?.[0]?.url ?? (metadata.coverId ? openLibraryCover(metadata.coverId) : undefined);
  return { ...row, edition: id, pendingReview: false, warnings, confidence: metadata.confidence, band: metadata.band,
    fieldSources: metadata.fieldSources, synopsisLanguage: metadata.synopsisLanguage,
    otherEdition: metadata.otherEdition, coverId: metadata.coverId, automaticCover, coverCandidates: metadata.coverCandidates,
    draft: row.pagesOnly ? pageCountDraft(row.book, metadata) : completionDraft(row.book, metadata, overwrite, automaticCover) };
}

async function previewBook(book: CatalogBook, overwrite: boolean, token: string, signal: AbortSignal, options: { wide?: boolean; refresh?: boolean; pagesOnly?: boolean } = {}): Promise<Preview> {
  const { pagesOnly } = options;
  const base: Preview = { book, pagesOnly, include: true, draft: pagesOnly ? {} : completionDraft(book, {}, overwrite), candidates: [], edition: manual,
    warnings: [], searchWarnings: [], lookup: "not-needed", reviewLinks: { goodreads: "" } };
  if (pagesOnly ? book.pageCount !== undefined : !offersExternalMetadata(book, overwrite)) return base;
  const params = new URLSearchParams({ title: book.title, author: book.author });
  if (book.isbn) params.set("isbn", book.isbn);
  if (options.wide) params.set("wide", "1");
  if (options.refresh) params.set("refresh", "1");
  let row = base;
  try {
    const result = await lookup<CompletionSearch>(params, token, signal);
    const { candidates, suggestedId, warnings, diagnostic } = result;
    const responded = diagnostic?.sourceResponses.some((source) => source.status === "ok" && source.count > 0);
    const top = candidates[0];
    row = { ...base, candidates, edition: candidates.length ? suggestedId ?? "" : manual,
      pendingReview: candidates.length ? !suggestedId : !!responded,
      lookup: candidates.length || responded ? "found" : warnings.length ? "error" : "not-found",
      warnings, searchWarnings: warnings, diagnostic, decision: diagnostic?.decision,
      confidence: result.confidence ?? top?.confidence, band: result.band ?? top?.band,
      fieldSources: top?.fieldSources, synopsisLanguage: top?.synopsisLanguage,
      otherEdition: result.otherEdition, reviewLinks: result.reviewLinks };
    if (suggestedId) return await chooseEdition(row, suggestedId, overwrite, token, signal);
    return row;
  } catch (error) {
    const warnings = [...row.warnings, message(error)];
    return { ...row, lookup: "error", warnings, searchWarnings: warnings };
  }
}

function FoundCover({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p className="admin-help">No se pudo previsualizar. Puedes corregir el enlace u omitirlo.</p>
    : <div className="admin-lookup-cover"><Image src={url} alt="Portada encontrada" fill unoptimized sizes="90px" onError={() => setFailed(true)} /></div>;
}

function SelectAllCheckbox({ label, selected, total, onChange }: { label: string; selected: number; total: number;
  onChange: (checked: boolean) => void }) {
  return <label className="admin-checkbox admin-completion-check">
    <input type="checkbox" checked={total > 0 && selected === total} disabled={!total}
      ref={(input) => { if (input) input.indeterminate = selected > 0 && selected < total; }}
      onChange={(event) => onChange(event.target.checked)} /> {label}
  </label>;
}

function Diagnostics({ diagnostic }: { diagnostic: CompletionDiagnostic }) {
  return <details className="admin-completion-diagnostic">
    <summary>Registro de diagnóstico</summary>
    <p className="admin-help">{diagnostic.decision}</p>
    {diagnostic.sourceResponses.map((source) => <p key={source.source} className="admin-help">
      {source.source}: {source.status === "ok" ? `${source.count} candidatos` : source.status === "empty" ? "sin resultados"
        : source.status === "limit" ? "límite de API" : "error"}{source.error ? ` · ${source.error}` : ""}
    </p>)}
    {diagnostic.steps.length > 0 && <ul className="admin-completion-trace">
      {diagnostic.steps.map((step, index) => <li key={`${step.strategy}-${step.source}-${index}`}>
        <strong>{step.description}</strong> · {step.source} · {step.status === "ok" ? `${step.count} resultados`
          : step.status === "empty" ? "vacío" : step.status === "limit" ? "límite" : step.status === "cache" ? "caché" : "error"}
        {step.detail ? ` · ${step.detail}` : ""}
      </li>)}
    </ul>}
    {diagnostic.candidates.length > 0 && <ul className="admin-completion-trace">
      {diagnostic.candidates.map((candidate) => <li key={candidate.id}>
        <strong>{candidate.title}</strong> · {candidate.author || "sin autoría"} · {candidate.source} ·
        confianza {candidate.confidence} ({bandLabels[candidate.band]}) · {candidate.accepted ? "mostrado" : "rechazado"}: {candidate.reason}
      </li>)}
    </ul>}
  </details>;
}

function PreviewRow({ row, overwrite, onEdit, onEdition, onRetry }: { row: Preview; overwrite: boolean;
  onEdit: (changes: Partial<Preview>) => void; onEdition: (id: string) => void; onRetry: () => void }) {
  const { book, draft, candidates, edition, outcome, pagesOnly } = row;
  const assessment = assessCompletion(book, draft, overwrite && !pagesOnly);
  const unavailable = missingCompletionFields(outcome?.book ?? book).filter((field) =>
    (!pagesOnly || field === "pageCount") && (outcome || !assessment.fields.includes(field)));
  const selectedEdition = candidates.find(({ id }) => id === edition);
  const proposedCover = httpsUrl(draft.cover ?? "");
  const state = outcome ? outcomeLabels[outcome.status]
    : row.lookup === "not-found" ? "No encontrado" : row.lookup === "error" ? "Error de búsqueda"
      : row.pendingReview ? "Dudoso" : assessment.fields.length ? (row.band === "alta" ? "Encontrado" : "Incompleto")
        : unavailable.length ? "Sin datos nuevos" : "Sin cambios";
  const issues = [...row.warnings, ...(outcome?.errors ?? assessment.issues)];
  const links = purchaseLinks(book);
  const sources = Object.entries(row.fieldSources ?? {}).filter(([field]) => !pagesOnly || field === "pageCount");
  return (
    <li className="admin-import-row">
      <details className="admin-completion-row">
        <summary><strong>{book.title}</strong> · {book.author}
          <span className={row.pendingReview || issues.length ? "admin-import-issue" : "admin-import-ok"}>{state}</span>
          {row.band && <span className="admin-completion-confidence">Confianza {bandLabels[row.band]}{row.confidence !== undefined ? ` (${row.confidence})` : ""}</span>}
        </summary>
        {book.isbn && <p className="admin-help">ISBN del catálogo: {book.isbn}</p>}
        {row.decision && <p className="admin-help">{row.decision}</p>}
        {row.pendingReview && <p className="admin-help">No hay una coincidencia inequívoca. Compara las opciones o introduce los datos a mano.</p>}
        {!pagesOnly && row.synopsisLanguage && !/^(es|spa|ca|cat)/i.test(row.synopsisLanguage) && <p className="admin-help">La sinopsis encontrada está en {row.synopsisLanguage}: puedes aceptarla o borrarla.</p>}
        {row.otherEdition && <p className="admin-help">Los datos proceden de otra edición u obra; revisa la ficha antes de guardar.</p>}
        {candidates.length > 0 && <div className="admin-fields admin-import-edit">
          <label>Edición propuesta
            <select value={edition} disabled={!!outcome} onChange={(event) => onEdition(event.target.value)}>
              <option value="" disabled>Elige una edición</option>
              <option value={manual}>{pagesOnly ? "Introducir páginas manualmente" : "Solo datos manuales y enlaces"}</option>
              {candidates.map((entry) => <option key={entry.id} value={entry.id}>
                {[entry.title, entry.author, entry.language, entry.publisher, entry.publicationYear, entry.isbn && `ISBN ${entry.isbn}`, entry.pageCount && `${entry.pageCount} págs.`,
                  entry.confidence !== undefined && `confianza ${entry.confidence}`, entry.otherEdition && "otra edición", entry.source].filter(Boolean).join(" · ")}
              </option>)}
            </select>
          </label>
          {selectedEdition && <p className="admin-help">Comprobar edición en <a href={selectedEdition.url} target="_blank" rel="noreferrer">{selectedEdition.source} ↗</a></p>}
        </div>}
        {!pagesOnly && <div className="admin-completion-covers">
          <figure><figcaption>Portada actual</figcaption><BookCover book={book} />{!book.coverImage && <small>Sin imagen guardada</small>}</figure>
          <figure><figcaption>Portada propuesta</figcaption>
            {proposedCover && proposedCover.href === row.automaticCover ? <FoundCover key={proposedCover.href} url={proposedCover.href} />
              : proposedCover ? <a href={proposedCover.href} target="_blank" rel="noreferrer">Abrir imagen ↗</a> : <small>Sin propuesta</small>}
          </figure>
        </div>}
        {sources.length > 0 && <p className="admin-help">Fuentes: {sources.map(([field, source]) => `${completionLabels[field as keyof typeof completionLabels] ?? field}: ${source}`).join(" · ")}</p>}
        {!pagesOnly && links && <p className="admin-help">Comprar: {(["casa_del_libro", "fnac", "amazon"] as const).map((store) =>
          <a key={store} className="admin-completion-link" href={links[store]} target="_blank" rel="noreferrer">{completionLabels[store]} ↗ </a>)}</p>}
        {!pagesOnly && row.reviewLinks?.goodreads && <p className="admin-help"><a className="admin-completion-link" href={row.reviewLinks.goodreads} target="_blank" rel="noreferrer">Buscar en Goodreads ↗</a> (sin enlace directo verificado)</p>}
        {issues.length > 0 && <ul className="admin-import-errors">{unique(issues).map((issue) => <li key={issue}>{issue}</li>)}</ul>}
        <p className="admin-help">{outcome?.status === "saved" ? "Propuesta revisada" : "Cambios previstos"}: {assessment.fields.map((field) => completionLabels[field]).join(", ") || "ninguno"}.</p>
        {unavailable.length > 0 && <p className="admin-help">{outcome ? "Sigue faltando" : "Sin datos propuestos"}: {unavailable.map((field) => completionLabels[field]).join(", ")}.</p>}
        <div className="admin-fields admin-import-fields">
          {(pagesOnly ? ["pageCount"] as const : completionFields).map((field) => {
            const current = currentCompletionValue(book, field);
            const value = draft[field] ?? "";
            const canMoveSource = field === "ratingSourceUrl" && assessment.patch.rating !== undefined && movableGoodreadsSource(book);
            const input = { value, disabled: !!outcome || (!!current && !overwrite && !canMoveSource), placeholder: current || "Sin propuesta",
              onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onEdit({ draft: { ...draft, [field]: event.target.value } }) };
            const store = completionStores.find((name) => name === field);
            const link = store ? readingUrl(store, value || current) : field === "ratingSourceUrl" ? httpsUrl(value || current) : undefined;
            const wide = field === "synopsis" || field === "cover";
            return <label key={field} className={wide ? "admin-import-wide-field" : undefined}>{completionLabels[field]}
              {field === "synopsis" ? <textarea {...input} rows={4} maxLength={2500} />
                : <input {...input} inputMode={field === "rating" ? "decimal" : field === "pageCount" || field === "publicationYear" ? "numeric" : field === "cover" || field === "ratingSourceUrl" || store ? "url" : "text"}
                  maxLength={field === "publisher" ? 200 : field === "language" ? 60 : 2048} />}
              {current && <small>{canMoveSource && value && value !== current ? "El enlace a Goodreads se conservará en Dónde leer."
                : value ? `Actual: ${current}` : "Se conserva el valor actual."}</small>}
              {link && <a className="admin-completion-link" href={link.href} target="_blank" rel="noreferrer">Abrir {completionLabels[field]} ↗</a>}
            </label>;
          })}
        </div>
        <div className="admin-import-actions">
          <button type="button" className="text-action" disabled={!!outcome} onClick={onRetry}>Volver a buscar con más opciones</button>
        </div>
        {row.diagnostic && <Diagnostics diagnostic={row.diagnostic} />}
      </details>
      <label className="admin-checkbox admin-completion-check"><input type="checkbox" checked={row.include} disabled={!!outcome} onChange={(event) => onEdit({ include: event.target.checked })} /> Incluir «{book.title}»</label>
    </li>
  );
}

export function AdminBookCompletion({ books, token, onSaved }: { books: readonly CatalogBook[]; token: string; onSaved: (saved: readonly CatalogBook[]) => void }) {
  const [filter, setFilter] = useState<Filter>("incomplete");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectionQuantity, setSelectionQuantity] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [rows, setRows] = useState<Preview[]>([]);
  const [activity, setActivity] = useState<Activity>();
  const [outcomes, setOutcomes] = useState<CompletionOutcome[]>();
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => request.current?.abort(), []);

  const withMissing = books.map((book) => ({ book, missing: missingCompletionFields(book) }));
  const incomplete = withMissing.filter(({ missing }) => missing.length > 0);
  const pagesOnly = filter === "pageCount";
  const selectable = pagesOnly ? withMissing.filter(({ missing }) => missing.includes("pageCount")) : withMissing;
  const terms = normalizeCompletionText(search).split(" ").filter(Boolean);
  const visible = withMissing.filter(({ book, missing }) => {
    const text = normalizeCompletionText(`${book.title} ${book.author} ${book.isbn ?? ""}`);
    return terms.every((term) => text.includes(term)) && (filter === "all" || (filter === "incomplete" ? missing.length
      : filter === "links" ? completionStores.some((key) => missing.includes(key)) : missing.includes(filter)));
  });
  const quantity = Number(selectionQuantity);
  const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= visible.length;
  const pendingRows = rows.filter((row) => !row.outcome);
  const includedRows = pendingRows.filter((row) => row.include);
  const assessedRows = includedRows.filter((row) => !row.pendingReview).map((row) => ({ row, assessment: assessCompletion(row.book, row.draft, overwrite && !row.pagesOnly) }));
  const readyRows = assessedRows.filter(({ assessment }) => !assessment.issues.length);
  const applicableRows = readyRows.map(({ row }) => row);
  const hasChanges = readyRows.some(({ assessment }) => assessment.fields.length > 0);
  const reviewCount = includedRows.length - applicableRows.length;

  function editRow(id: string, changes: Partial<Preview>) {
    setRows((current) => current.map((row) => row.book.id === id ? { ...row, ...changes } : row));
  }

  function selectBook(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function searchSelected() {
    if (request.current || (rows.length && !outcomes && !window.confirm("¿Sustituir la vista previa y sus correcciones?"))) return;
    const targets = selectable.map(({ book }) => book).filter(({ id }) => selected.has(id));
    if (!targets.length) return;
    const controller = new AbortController();
    request.current = controller;
    setRows([]);
    setOutcomes(undefined);
    setNotice("");
    setActivity({ label: "Consultados", done: 0, total: targets.length });
    let done = 0;
    try {
      for (let index = 0; index < targets.length; index += batchSize) {
        if (controller.signal.aborted) break;
        const batch = targets.slice(index, index + batchSize);
        const completed = await Promise.all(batch.map((book) => previewBook(book, overwrite && !pagesOnly, token, controller.signal, { pagesOnly })));
        if (completed.length) {
          setRows((current) => [...current, ...completed.filter((row) => !controller.signal.aborted || row.lookup !== "error")]);
        }
        done = Math.min(targets.length, index + batch.length);
        setActivity({ label: "Consultados", done, total: targets.length });
      }
      if (controller.signal.aborted) setNotice(`Búsqueda detenida. ${done} de ${targets.length} consultados.`);
      if (done) requestAnimationFrame(() => previewHeading.current?.focus());
    } finally { request.current = null; setActivity(undefined); }
  }

  async function retryRow(row: Preview) {
    if (request.current || !!row.outcome) return;
    const controller = new AbortController();
    request.current = controller;
    setActivity({ label: "Reconsultando", done: 0, total: 1 });
    try {
      const updated = await previewBook(row.book, overwrite && !row.pagesOnly, token, controller.signal, { wide: true, refresh: true, pagesOnly: row.pagesOnly });
      editRow(row.book.id, { ...updated, include: row.include, outcome: undefined });
    } catch (error) { editRow(row.book.id, { warnings: unique([...row.warnings, message(error)]) }); }
    finally { request.current = null; setActivity(undefined); }
  }

  async function changeEdition(row: Preview, id: string) {
    if (request.current || (row.edition && row.edition !== id && !window.confirm("¿Sustituir los valores propuestos y las correcciones de este libro?"))) return;
    const controller = new AbortController();
    request.current = controller;
    setActivity({ label: "Consultando edición", done: 0, total: 1 });
    try { editRow(row.book.id, await chooseEdition(row, id, overwrite, token, controller.signal)); }
    catch (error) { editRow(row.book.id, { warnings: unique([...row.searchWarnings, message(error)]) }); }
    finally { request.current = null; setActivity(undefined); }
  }

  async function applySelected() {
    const total = applicableRows.length;
    if (request.current || !hasChanges || !window.confirm(`¿Aplicar los cambios disponibles de ${total} libros seleccionados?`)) return;
    const controller = new AbortController();
    request.current = controller;
    setActivity({ label: "Procesados", done: 0, total });
    setNotice("");
    try {
      const results = await applyCompletionBatch(applicableRows, overwrite && !applicableRows.some((row) => row.pagesOnly), {
        signal: controller.signal,
        download: (target, coverId) => {
          if (typeof target !== "string") return copyCoverCandidates(target, token);
          if (coverId) return copyOpenLibraryCover(coverId, token);
          return downloadImportCover(target);
        },
        persist: persistBookCompletion,
        progress(outcome, done) {
          editRow(outcome.id, { outcome, include: false });
          setActivity({ label: "Procesados", done, total });
        },
      });
      setOutcomes((current) => [...(current ?? []), ...results]);
      onSaved(results.flatMap((outcome) => outcome.book ? [outcome.book] : []));
      if (controller.signal.aborted) setNotice(`Guardado detenido. ${results.length} de ${total} procesados.`);
    } finally { request.current = null; setActivity(undefined); }
  }

  function downloadIncomplete() {
    const escape = (value: string) => `"${(/^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
    const lines = incomplete.map(({ book, missing }) => [book.title, book.author, book.isbn ?? "", missing.map((field) => completionLabels[field]).join(", ")].map(escape).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFFTítulo;Autoría;ISBN;Campos pendientes\r\n", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "libros-incompletos.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const selectedCount = selectable.filter(({ book }) => selected.has(book.id)).length;
  return (
    <details className="admin-panel admin-import admin-completion">
      <summary>Completar libros automáticamente</summary>
      <p className="admin-lookup-intro">{incomplete.length} de {books.length} libros tienen campos pendientes. Revisa las propuestas antes de aplicarlas al catálogo.</p>
      <fieldset className="admin-fields" disabled={!!activity}>
        <div className="admin-field-row">
          <label>Filtrar por estado
            <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
              {Object.entries(filterOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Buscar en el catálogo<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Título, autoría o ISBN" /></label>
        </div>
        {pagesOnly && <p className="admin-help">Este lote solo propone y guarda el número de páginas. Comprueba que corresponda a la edición del libro.</p>}
        <div className="admin-import-actions">
          <SelectAllCheckbox label={pagesOnly ? "Seleccionar todos los libros sin páginas" : "Seleccionar todos los libros"} total={selectable.length} selected={selectedCount}
            onChange={(checked) => setSelected(new Set(checked ? selectable.map(({ book }) => book.id) : []))} />
          {!pagesOnly && <button type="button" className="text-action" onClick={() => setSelected(new Set(incomplete.map(({ book }) => book.id)))}>Seleccionar incompletos</button>}
          <button type="button" className="text-action" onClick={() => setSelected(new Set(visible.map(({ book }) => book.id)))}>Seleccionar filtrados</button>
          <button type="button" className="text-action" onClick={() => setSelected(new Set())}>Limpiar selección</button>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!validQuantity || activity) return;
          setSelected(new Set(visible.slice(0, quantity).map(({ book }) => book.id)));
        }}>
          <div className="admin-completion-quantity">
            <label>Cantidad de libros
              <input type="number" min="1" max={visible.length} step="1" inputMode="numeric" required
                value={selectionQuantity} disabled={!visible.length} onChange={(event) => setSelectionQuantity(event.target.value)}
                aria-describedby="admin-completion-quantity-help" aria-invalid={Boolean(visible.length && selectionQuantity && !validQuantity)} />
            </label>
            <button type="submit" className="text-action" disabled={!validQuantity}>Seleccionar cantidad</button>
          </div>
          <p className="admin-help" id="admin-completion-quantity-help">{visible.length
            ? `Elige un número del 1 al ${visible.length}. Se seleccionarán los primeros libros de la lista filtrada.`
            : "No hay libros disponibles con los filtros actuales."}</p>
        </form>
        <p className="admin-help" role="status">{selectedCount} seleccionados {pagesOnly ? "sin páginas" : "en todo el catálogo"} · {visible.length} visibles</p>
        {visible.length ? <ul className="admin-completion-selection" aria-label="Libros para buscar">
          {visible.map(({ book, missing }) => <li key={book.id}><label className="admin-checkbox">
            <input type="checkbox" checked={selected.has(book.id)} onChange={(event) => selectBook(book.id, event.target.checked)} />
            <span>{book.title} · {book.author} <small>{missing.length ? `(${missing.length} pendientes)` : "(completo)"}</small></span>
          </label></li>)}
        </ul> : <p>No hay libros que coincidan con el filtro.</p>}
        {!pagesOnly && <label className="admin-checkbox">
          <input type="checkbox" checked={overwrite} onChange={(event) => {
            if (rows.length && !window.confirm("Cambiar esta opción descarta la vista previa. ¿Continuar?")) return;
            setOverwrite(event.target.checked); setRows([]); setOutcomes(undefined); setNotice("");
          }} /> Permitir reemplazar campos que ya tienen datos en este lote
        </label>}
        <button type="button" className="primary-button" disabled={!selectedCount} onClick={() => void searchSelected()}>Buscar información</button>
      </fieldset>
      {activity && <div className="admin-completion-progress">
        <p role="status">{activity.label} {activity.done} de {activity.total}</p>
        <progress value={activity.done} max={activity.total} aria-label={activity.label} />
        <button type="button" className="text-action" onClick={() => request.current?.abort()}>Detener</button>
      </div>}
      {notice && <p className="admin-import-status" role="status">{notice}</p>}
      {!!rows.length && <section className="admin-completion-preview" aria-labelledby="admin-completion-heading">
        <h2 id="admin-completion-heading" tabIndex={-1} ref={previewHeading}>Vista previa de la actualización</h2>
        <p className="admin-help">{rows[0].pagesOnly ? "Abre cada fila para comprobar la edición y revisar o introducir el número de páginas."
          : "Abre cada fila para revisar sus datos, fuentes y enlaces. Si falta algún dato, se guardarán los demás cambios disponibles."}</p>
        {reviewCount > 0 && <p className="admin-help" role="status">{reviewCount === 1 ? "1 libro quedará pendiente" : `${reviewCount} libros quedarán pendientes`} por una edición dudosa o un campo no válido. Puedes guardar los que estén listos y corregir los pendientes después.</p>}
        {applicableRows.length > 0 && !hasChanges && <p className="admin-help" role="status">No hay datos nuevos que guardar para los libros listos. Puedes abrir una ficha e introducir los datos manualmente.</p>}
        <fieldset disabled={!!activity}>
          <SelectAllCheckbox label="Incluir todos los libros de la vista previa" total={pendingRows.length} selected={includedRows.length}
            onChange={(include) => setRows((current) => current.map((row) => row.outcome ? row : { ...row, include }))} />
          <ul className="admin-import-rows">
            {rows.map((row) => <PreviewRow key={row.book.id} row={row} overwrite={overwrite}
              onEdit={(changes) => editRow(row.book.id, changes)} onEdition={(id) => void changeEdition(row, id)}
              onRetry={() => void retryRow(row)} />)}
          </ul>
          <div className="admin-import-actions">
            <button type="button" className="primary-button" disabled={!hasChanges} onClick={() => void applySelected()}>Confirmar y aplicar a {applicableRows.length} {applicableRows.length === 1 ? "libro" : "libros"}</button>
          </div>
        </fieldset>
      </section>}
      {outcomes && <div className="admin-completion-report" role="status">
        <strong>Resumen del lote</strong>
        <p>{outcomes.filter(({ status }) => status === "saved").length} actualizados · {outcomes.filter(({ status }) => status === "unchanged").length} sin cambios · {outcomes.filter(({ status }) => status === "no-data").length} sin datos nuevos · {outcomes.filter(({ notFound }) => notFound).length} no encontrados en las fuentes · {outcomes.filter(({ errors }) => errors.length).length} con errores.</p>
        <p className="admin-help">Un libro actualizado puede seguir incompleto o tener un aviso de portada o de búsqueda. Abre su fila para ver el detalle.</p>
      </div>}
      <button type="button" className="text-action" disabled={!incomplete.length || !!activity} onClick={downloadIncomplete}>Descargar {incomplete.length} libros pendientes (CSV)</button>
    </details>
  );
}
