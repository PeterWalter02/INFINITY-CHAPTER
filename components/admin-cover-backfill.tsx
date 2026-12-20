"use client";

import { useEffect, useRef, useState } from "react";
import { coverTones, type CatalogBook, type CoverTone } from "../data/catalog";
import { persistBookCoverTone } from "../data/supabase-catalog";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

type SearchResult =
  | { status: "updated"; coverPath: string; coverImage: string }
  | { status: "not-found" | "skipped-existing" | "error" };

const emptyCounts = { updated: 0, "not-found": 0, "skipped-existing": 0, error: 0 };
type Progress = { target: number; total: number; done: number; counts: typeof emptyCounts };

async function searchCover(id: string, token: string): Promise<SearchResult> {
  const params = new URLSearchParams({ bookId: id });
  const response = await fetch(`/api/admin/cover-backfill?${params}`, {
    method: "POST", headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "No se pudo completar la búsqueda. Inténtalo de nuevo.");
  }
  return response.json();
}

function AddedCoverCard({ book }: { book: CatalogBook }) {
  const { updateSavedBooks } = useCatalog();
  const [draftTone, setDraftTone] = useState<CoverTone>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const tone = draftTone ?? book.tone;

  async function saveTone() {
    if (saving || tone === book.tone) return;
    setSaving(true);
    setError("");
    try {
      const saved = await persistBookCoverTone(book.id, tone);
      updateSavedBooks([saved]);
      setDraftTone(undefined);
      setNotice("Fondo guardado.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar el fondo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li>
      <BookCover book={{ ...book, tone }} />
      <div className="admin-book-info">
        <h4>{book.title}</h4>
        <p>{book.author}</p>
        <details className="admin-cover-tone" onToggle={(event) => {
          if (!event.currentTarget.open && !saving) {
            setDraftTone(undefined);
            setError("");
          }
        }}>
          <summary aria-label={`Editar fondo de ${book.title}`}>Editar fondo</summary>
          <form className="admin-fields" onSubmit={(event) => {
            event.preventDefault();
            void saveTone();
          }}>
            <label>Color de la base
              <select value={tone} disabled={saving} onChange={(event) => {
                setDraftTone(event.target.value as CoverTone);
                setNotice("");
                setError("");
              }}>
                {Object.entries(coverTones).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
            <button type="submit" className="primary-button" disabled={saving || tone === book.tone}>{saving ? "Guardando…" : "Guardar fondo"}</button>
          </form>
        </details>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
      </div>
    </li>
  );
}

export function AdminCoverBackfill({ token }: { token: string }) {
  const { books, refresh, updateSavedCover } = useCatalog();
  const [quantity, setQuantity] = useState<string>();
  const [activity, setActivity] = useState<"running" | "stopping">();
  const [progress, setProgress] = useState<Progress>();
  const [addedBookIds, setAddedBookIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const run = useRef<{ stop: boolean } | null>(null);
  const latestToken = useRef(token);
  const missing = books.filter(({ coverPath }) => !coverPath);
  const booksById = new Map(books.map((book) => [book.id, book]));
  const addedBooks = addedBookIds.flatMap((id) => booksById.get(id) ?? []);
  const quantityValue = missing.length ? quantity ?? String(Math.min(10, missing.length)) : "";
  const target = Number(quantityValue);
  const validTarget = Number.isInteger(target) && target >= 1 && target <= missing.length;

  useEffect(() => { latestToken.current = token; }, [token]);
  useEffect(() => () => { run.current = null; }, []);

  async function searchMissingCovers() {
    if (run.current || !validTarget) return;
    const currentRun = { stop: false };
    run.current = currentRun;
    const total = missing.length;
    const counts = { ...emptyCounts };
    let done = 0;
    setActivity("running");
    setError("");
    setAddedBookIds([]);
    setProgress({ target, done, total, counts: { ...counts } });

    try {
      // Una petición por libro permite mostrar progreso y detener el lote entre libros.
      for (const book of missing) {
        if (counts.updated >= target || currentRun.stop || run.current !== currentRun) break;
        const result = await searchCover(book.id, latestToken.current);
        if (run.current !== currentRun) break;
        if (result.status === "updated") {
          const { coverPath, coverImage } = result;
          updateSavedCover(book.id, coverPath, coverImage);
          setAddedBookIds((current) => [...current, book.id]);
        }
        counts[result.status]++;
        setProgress({ target, done: ++done, total, counts: { ...counts } });
      }
    } catch (reason) {
      if (run.current === currentRun) {
        setError(reason instanceof Error ? reason.message : "No se pudo completar la búsqueda.");
      }
    } finally {
      if (run.current === currentRun) {
        run.current = null;
        setActivity(undefined);
        refresh();
      }
    }
  }

  const progressLabel = activity === "running" ? "Buscando portadas" : activity === "stopping" ? "Terminando el libro actual"
    : progress && progress.counts.updated === progress.target ? "Objetivo alcanzado"
    : progress && progress.done === progress.total ? "No se alcanzó el objetivo" : "Búsqueda detenida";

  return (
    <section className="admin-panel" aria-labelledby="admin-cover-backfill-heading">
      <h2 id="admin-cover-backfill-heading">Completar catálogo</h2>
      <dl className="admin-cover-stats">
        <div><dt>Libros totales</dt><dd>{books.length}</dd></div>
        <div><dt>Libros con portada</dt><dd>{books.length - missing.length}</dd></div>
        <div><dt>Libros sin portada</dt><dd>{missing.length}</dd></div>
      </dl>
      <p className="admin-lookup-intro">Busca en Open Library y guarda automáticamente las portadas válidas. Las portadas existentes se conservan.</p>
      <form className="admin-fields" onSubmit={(event) => {
        event.preventDefault();
        void searchMissingCovers();
      }}>
        <div className="admin-cover-actions">
          <label className="admin-cover-quantity">Portadas que quieres añadir
            <input type="number" min="1" max={activity ? progress?.total : missing.length} step="1" inputMode="numeric" required
              value={activity ? progress?.target ?? quantityValue : quantityValue} disabled={!!activity || !missing.length}
              onChange={(event) => setQuantity(event.target.value)} aria-describedby="admin-cover-quantity-help"
              aria-invalid={Boolean(!activity && missing.length && quantityValue && !validTarget)} />
          </label>
          <button type="submit" className="primary-button" disabled={!validTarget || !!activity}>
            <Icon name="search" /> Buscar portadas automáticamente
          </button>
          {activity && <button type="button" className="text-action" disabled={activity === "stopping"} onClick={() => {
            if (run.current) run.current.stop = true;
            setActivity("stopping");
          }}>{activity === "stopping" ? "Deteniendo…" : "Detener después del libro actual"}</button>}
        </div>
      </form>
      <p className="admin-help" id="admin-cover-quantity-help">{missing.length || activity
        ? !activity && !validTarget ? `Introduce un número entero entre 1 y ${missing.length}.`
          : "La búsqueda sigue hasta añadir esa cantidad o revisar todos los libros pendientes."
        : books.length ? "Todos los libros tienen portada." : "Todavía no hay libros en el catálogo."}</p>
      {progress && <div className="admin-completion-progress">
        <p role="status">{progressLabel} · {progress.counts.updated} de {progress.target} portadas añadidas · {progress.done} de {progress.total} libros revisados.</p>
        {activity && <progress aria-label="Portadas añadidas" value={progress.counts.updated} max={progress.target} />}
        <p className="admin-help">Sin portada válida: {progress.counts["not-found"]} · Omitidos: {progress.counts["skipped-existing"]} · Con errores: {progress.counts.error}.</p>
      </div>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {addedBooks.length > 0 && <section className="admin-cover-results" aria-labelledby="admin-cover-results-heading">
        <h3 id="admin-cover-results-heading">Portadas añadidas en esta búsqueda</h3>
        <ul className="admin-cover-results-list" role="list">
          {addedBooks.map((book) => <AddedCoverCard key={book.id} book={book} />)}
        </ul>
      </section>}
    </section>
  );
}
