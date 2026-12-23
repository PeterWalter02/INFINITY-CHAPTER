"use client";

import { useEffect, useMemo, useState } from "react";
import { downloadImportCover } from "../data/book-cover-files";
import { assessImportRows, importFieldKeys, importFields, maxImportBytes, maxImportRows, previewImportUpdate, resolveImportGenre, type ImportAssessment, type ImportField, type ImportPreview } from "../data/book-import";
import { bookGenreIds, getGenre, readingStoreKeys, readingStores, type CatalogBook } from "../data/catalog";
import { listBooks, persistBook, persistImportUpdate, publicBookCoverUrl } from "../data/supabase-catalog";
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
    return new Map<number, ImportAssessment>(assessImportRows(pending, genres, [...known.values()]).map((result) => [result.row.line, result]));
  }, [books, genres, preview, saved]);
  const ready = [...assessment.values()].filter((result) => result.status !== "review");
  const withheld = assessment.size - ready.length;
  const createCount = ready.filter((result) => result.status === "create").length;
  const updateCount = ready.length - createCount;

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
    const actions = [
      createCount ? `añadir ${createCount} ${createCount === 1 ? "libro" : "libros"}` : "",
      updateCount ? `completar ${updateCount} ${updateCount === 1 ? "libro" : "libros"} existentes` : "",
    ].filter(Boolean);
    if (!window.confirm(`¿${actions.join(" y ")} en el catálogo?${excluded}`)) return;

    setProgress({ done: 0, total: ready.length });
    setSaveErrors({});
    setNotice("");
    setError("");
    let imported = 0;
    try {
      // Recheck the confirmed rows against a fresh snapshot before writing. Supabase still enforces the unique ISBN on insert.
      const latest = await listBooks(AbortSignal.timeout(10000));
      const checked = assessImportRows(ready.map(({ row }) => row), genres, latest);
      for (const [index, { row, book, existing, update, coverUrl, coverPath, issues }] of checked.entries()) {
        try {
          if (checked[index].status === "review") throw new Error(issues.join(" ") || "No se pudo guardar esta fila.");
          const source = coverUrl ?? (coverPath ? publicBookCoverUrl(coverPath) : undefined);
          const cover = source ? () => downloadImportCover(source) : null;
          const savedBook = book
            ? await persistBook(book, cover)
            : existing && update
              ? (await persistImportUpdate(existing, update, cover)).book
              : undefined;
          if (!savedBook) throw new Error("No se pudo guardar esta fila.");
          setSaved((current) => ({ ...current, [row.line]: savedBook }));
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
      <p className="admin-help">Para incluir un libro en Novedades, rellena <code>fecha_novedad</code> con una fecha como <code>2026-12-23</code> o <code>23/12/2026</code>. Usa un género del atlas, como Manga o Novela gráfica, en <code>genero</code> o <code>generos_adicionales</code>. Si la fecha es futura, el libro aparecerá a partir de ese día.</p>
      <p className="admin-help"><code>reading_links</code> admite un objeto JSON con enlaces a Goodreads, Fnac, Casa del Libro, Amazon o Kindle.</p>
      <p className="admin-help">Si una fila coincide por título y autoría con un libro del catálogo, se marca como «Actualizar»: solo rellena campos vacíos, añade géneros y enlaces nuevos sin sobrescribir los existentes.</p>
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
            <p className="admin-help">Listas: {createCount} · Actualizar: {updateCount} · Con incidencias: {withheld} · Guardadas: {Object.keys(saved).length}</p>
            <button type="button" className="primary-button" disabled={busy || !ready.length} onClick={() => void saveReadyRows()}>
              <Icon name="check" /> {createCount && updateCount ? `Importar ${createCount} y completar ${updateCount}`
                : updateCount ? `Completar ${updateCount} ${updateCount === 1 ? "libro" : "libros"}`
                  : `Importar ${createCount} ${createCount === 1 ? "libro" : "libros"}`}
            </button>
          </div>
          <ol className="admin-import-rows" role="list" aria-label="Vista previa de libros">
            {preview.rows.map(({ line, values }) => {
              const book = saved[line];
              const item = assessment.get(line);
              const genre = resolveImportGenre(values.genre ?? "", genres);
              const reviewed = book ?? (item?.status === "update" && item.existing && item.update
                ? previewImportUpdate(item.existing, item.update) : item?.book);
              const genreNames = reviewed ? bookGenreIds(reviewed).map((id) => getGenre(id, genres).name).join(" · ")
                : [genre?.name ?? values.genre, values.additionalGenres].filter(Boolean).join(" · ");
              const year = reviewed?.publicationYear ?? values.publicationYear;
              const releaseDate = reviewed?.releaseDate ?? values.releaseDate;
              const subgenre = reviewed?.subgenre ?? values.subgenre;
              const pages = reviewed?.pageCount ?? values.pageCount;
              const stores = readingStoreKeys.filter((store) => reviewed?.readingLinks?.[store]).map((store) => readingStores[store].name);
              const issues = [...(item?.issues ?? []), saveErrors[line]].filter(Boolean);
              const status = book ? "Guardada" : issues.length ? "Revisar" : item?.status === "update" ? "Actualizar" : "Lista";
              const statusClass = issues.length ? "admin-import-issue" : item?.status === "update" ? "admin-import-update" : "admin-import-ok";
              return (
                <li key={line} className="admin-import-row">
                  <div className="admin-import-row-heading">
                    <h3>Fila {line} · {book?.title ?? reviewed?.title ?? (values.title || "Sin título")}</h3>
                    <span className={statusClass}>{status}</span>
                  </div>
                  <p className="admin-help">{[
                     book?.author ?? reviewed?.author ?? values.author, genreNames,
                     (reviewed?.isbn ?? values.isbn) && `ISBN: ${reviewed?.isbn ?? values.isbn}`,
                     year && `Año: ${year}`, releaseDate && `Novedades: ${releaseDate}`,
                     subgenre && `Subgénero: ${subgenre}`, pages && `${pages} páginas`,
                     !!stores.length && `Enlaces: ${stores.join(", ")}`, reviewed?.featured && "Destacado",
                     (reviewed?.rating ?? values.rating) && `Puntuación: ${reviewed?.rating ?? values.rating}`,
                     values.coverUrl && "Portada incluida",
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
