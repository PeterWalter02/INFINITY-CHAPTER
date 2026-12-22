"use client";

import { useEffect, useMemo, useState } from "react";
import { downloadImportCover } from "../data/book-cover-files";
import { assessImportRows, importFieldKeys, importFields, maxImportBytes, maxImportRows, resolveImportGenre, type ImportField, type ImportPreview } from "../data/book-import";
import { bookGenreIds, getGenre, readingStoreKeys, readingStores, type CatalogBook } from "../data/catalog";
import { listBooks, persistBook, publicBookCoverUrl } from "../data/supabase-catalog";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${importFieldKeys.map((key) => importFields[key].header).join(";")}\r\n`)}`;

export function AdminBookImport({ token, onEdit }: { token?: string; onEdit: (book: CatalogBook) => void }) {
  const { books, genres, refresh } = useCatalog();
  const [preview, setPreview] = useState<ImportPreview>();
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [saved, setSaved] = useState<Record<number, CatalogBook>>({});
  const [saveErrors, setSaveErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const saving = !!progress;
  const busy = uploading || saving;

  const assessment = useMemo(() => {
    const savedBooks = Object.values(saved);
    const known = new Map([...books, ...savedBooks].map((book) => [book.id, book]));
    const pending = preview?.rows.filter(({ line }) => !saved[line]) ?? [];
    return new Map(assessImportRows(pending, genres, [...known.values()]).map((result) => [result.row.line, result]));
  }, [books, genres, preview, saved]);
  const ready = [...assessment.values()].filter((result) => result.book);
  const withheld = assessment.size - ready.length;

  useEffect(() => {
    if (!saving) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [saving]);

  async function loadFile(file: File) {
    if (busy) return;
    setError("");
    setNotice("");
    if (!/\.csv$/i.test(file.name)) {
      setError("Selecciona un archivo .csv. Si usas Excel, guárdalo como «CSV UTF-8».");
      return;
    }
    if (file.size > maxImportBytes) {
      setError("El archivo supera el límite de 512 KB.");
      return;
    }
    setUploading(true);
    try {
      const response = await fetch("/api/admin/book-import", {
        method: "POST",
        headers: { "content-type": "text/csv", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: file,
      });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({}));
        throw new Error(error || "No se pudo leer el CSV.");
      }
      const result: ImportPreview = await response.json();
      setPreview(result);
      setFileName(file.name);
      setSaved({});
      setSaveErrors({});
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo leer el CSV.");
    } finally {
      setUploading(false);
    }
  }

  function changeValue(line: number, field: ImportField, value: string) {
    setPreview((current) => current && ({ ...current, rows: current.rows.map((row) => row.line === line
      ? { ...row, values: { ...row.values, [field]: value } } : row) }));
    setSaveErrors((current) => ({ ...current, [line]: "" }));
    setNotice("");
  }

  async function saveReadyRows() {
    if (busy || !ready.length) return;
    const excluded = withheld ? ` Se dejarán fuera ${withheld} ${withheld === 1 ? "fila" : "filas"} con incidencias.` : "";
    if (!window.confirm(`¿Añadir ${ready.length} ${ready.length === 1 ? "libro" : "libros"} al catálogo?${excluded}`)) return;

    setProgress({ done: 0, total: ready.length });
    setSaveErrors({});
    setNotice("");
    setError("");
    let imported = 0;
    try {
      // Recheck the confirmed rows against a fresh snapshot before writing. Supabase still enforces the unique ISBN on insert.
      const latest = await listBooks(AbortSignal.timeout(10000));
      const checked = assessImportRows(ready.map(({ row }) => row), genres, latest);
      for (const [index, { row, book, coverUrl, coverPath, issues }] of checked.entries()) {
        try {
          if (!book) throw new Error(issues.join(" "));
          const source = coverUrl ?? (coverPath ? publicBookCoverUrl(coverPath) : undefined);
          const result = await persistBook(book, source ? () => downloadImportCover(source) : null);
          setSaved((current) => ({ ...current, [row.line]: result }));
          imported++;
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : "No se pudo guardar esta fila.";
          setSaveErrors((current) => ({ ...current, [row.line]: message }));
        }
        setProgress({ done: index + 1, total: checked.length });
      }
      setNotice(`Guardados: ${imported} de ${ready.length}.${imported < ready.length ? " Revisa las filas que no se guardaron antes de reintentar." : ""}`);
      refresh();
    } catch {
      setError("No se pudo consultar el catálogo antes de importar. El borrador sigue disponible para reintentar.");
    } finally {
      setProgress(undefined);
    }
  }

  return (
    <details className="admin-panel admin-import">
      <summary>Importar libros desde CSV</summary>
      <p className="admin-help">En Excel, guarda la hoja como «CSV UTF-8». Puedes subir hasta {maxImportRows} filas y 512 KB por archivo.</p>
      <p className="admin-help">La columna opcional <code>generos_adicionales</code> admite nombres o identificadores separados por <code>|</code>.</p>
      <p className="admin-help"><code>reading_links</code> admite un objeto JSON con enlaces a Goodreads, Fnac, Casa del Libro, Amazon o Kindle.</p>
      <div className="admin-fields admin-import-upload">
        <label>Archivo CSV
          <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void loadFile(file);
          }} />
        </label>
        <a className="text-action" href={template} download="plantilla-libros.csv">Descargar plantilla CSV</a>
      </div>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <p className="admin-import-status" role="status">{uploading ? "Leyendo el archivo…"
        : progress ? `Procesadas: ${progress.done} de ${progress.total}.`
        : notice || (fileName ? `Vista previa: ${fileName}` : "")}</p>
      {!!preview?.ignoredColumns.length && <p className="admin-help">Columnas sin un campo de importación: {preview.ignoredColumns.join(", ")}.</p>}
      {preview?.rows.length === 0 && <p className="admin-help">El archivo tiene cabecera, pero no contiene libros.</p>}
      {!!preview?.rows.length && (
        <>
          <div className="admin-import-actions">
            <p className="admin-help">Listas: {ready.length} · Con incidencias: {withheld} · Guardadas: {Object.keys(saved).length}</p>
            <button type="button" className="primary-button" disabled={busy || !ready.length} onClick={() => void saveReadyRows()}>
              <Icon name="check" /> {ready.length === 1 ? "Importar 1 libro" : `Importar ${ready.length} libros`}
            </button>
          </div>
          <ol className="admin-import-rows" role="list" aria-label="Vista previa de libros">
            {preview.rows.map(({ line, values }) => {
              const book = saved[line];
              const genre = resolveImportGenre(values.genre ?? "", genres);
              const reviewed = book ?? assessment.get(line)?.book;
               const genreNames = reviewed ? bookGenreIds(reviewed).map((id) => getGenre(id, genres).name).join(" · ")
                 : [genre?.name ?? values.genre, values.additionalGenres].filter(Boolean).join(" · ");
              const year = reviewed?.publicationYear ?? values.publicationYear;
              const pages = reviewed?.pageCount ?? values.pageCount;
              const stores = readingStoreKeys.filter((store) => reviewed?.readingLinks?.[store]).map((store) => readingStores[store].name);
               const issues = [...(assessment.get(line)?.issues ?? []), saveErrors[line]].filter(Boolean);
              return (
                <li key={line} className="admin-import-row">
                  <div className="admin-import-row-heading">
                    <h3>Fila {line} · {book?.title ?? (values.title || "Sin título")}</h3>
                    <span className={issues.length ? "admin-import-issue" : "admin-import-ok"}>{book ? "Guardada" : issues.length ? "Revisar" : "Lista"}</span>
                  </div>
                  <p className="admin-help">{[
                     book?.author ?? values.author, genreNames, values.isbn && `ISBN: ${values.isbn}`,
                     year && `Año: ${year}`, pages && `${pages} páginas`,
                     !!stores.length && `Enlaces: ${stores.join(", ")}`, reviewed?.featured && "Destacado",
                     values.rating && `Puntuación: ${values.rating}`, values.coverUrl && "Portada incluida",
                  ].filter(Boolean).join(" · ") || "Faltan datos del libro."}</p>
                  {!!issues.length && <ul className="admin-import-errors">{issues.map((message, index) => <li key={index}>{message}</li>)}</ul>}
                  {book ? <button className="text-action" type="button" disabled={busy} onClick={() => onEdit(book)}>Editar libro guardado</button> : (
                    <details className="admin-import-edit">
                      <summary>Corregir fila {line}</summary>
                      <fieldset className="admin-fields admin-import-fields" disabled={busy}>
                        {importFieldKeys.map((key) => (
                           <label key={key} className={key === "synopsis" || key === "readingLinks" ? "admin-import-wide-field" : undefined}>
                            {importFields[key].label}
                            {key === "genre" ? <select value={genre?.id ?? ""} onChange={(event) => changeValue(line, key, event.target.value)}>
                              <option value="">Elige un género</option>
                              {genres.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                             </select> : key === "synopsis" || key === "readingLinks" ? <textarea rows={3} value={values[key] ?? ""} onChange={(event) => changeValue(line, key, event.target.value)} />
                              : <input inputMode={key === "rating" ? "decimal" : key === "coverUrl" || key === "ratingSourceUrl" ? "url" : undefined}
                                  value={values[key] ?? ""} onChange={(event) => changeValue(line, key, event.target.value)} />}
                          </label>
                        ))}
                      </fieldset>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </details>
  );
}
