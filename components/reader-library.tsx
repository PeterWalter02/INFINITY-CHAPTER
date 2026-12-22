"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { bookHref } from "../data/catalog";
import { libraryReviewsSupported, listLibrary, moveLibraryEntry, readingShelves, removeLibraryEntry, type LibraryEntry, type ReadingStatus } from "../data/reader-library";
import { supabase } from "../data/supabase-catalog";
import { AccountForm } from "./account-form";
import { useAuth } from "./auth-provider";
import { BookReviewEditor } from "./book-review-editor";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

const shelves = Object.keys(readingShelves) as ReadingStatus[];
const emptyCopy: Record<ReadingStatus, string> = {
  "to-read": "Guarda un libro desde su ficha para añadirlo a tus próximas lecturas.",
  reading: "Mueve aquí un libro cuando empieces a leerlo.",
  read: "Cuando termines un libro, muévelo aquí para conservarlo en tu biblioteca.",
};

function Bookshelves({ userId }: { userId: string }) {
  const { books, status: catalogStatus, refresh } = useCatalog();
  const [entries, setEntries] = useState<LibraryEntry[]>();
  const [attempt, setAttempt] = useState(0);
  const [shelf, setShelf] = useState<ReadingStatus>("to-read");
  const [busy, setBusy] = useState<string>();
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const shelfHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void listLibrary(userId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setEntries(value);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setLoadError(reason instanceof Error ? reason.message : "No se pudo cargar tu biblioteca.");
    });
    return () => controller.abort();
  }, [userId, attempt]);

  async function changeEntry(entry: LibraryEntry, title: string, destination?: ReadingStatus) {
    if (busy || destination === entry.status) return;
    if (destination && destination !== "read" && entry.status === "read"
      && (entry.rating !== null || entry.review !== null)
      && !window.confirm(`«${title}» tiene tu puntuación o reseña. Al moverlo a ${readingShelves[destination]} se borrarán. ¿Continuar?`)) return;
    setBusy(entry.book_id);
    setActionError("");
    setNotice("");
    try {
      if (destination) {
        const moved = await moveLibraryEntry(userId, entry.book_id, destination);
        setEntries((current) => current?.map((row) => row.book_id === moved.book_id ? moved : row));
        setNotice(`«${title}» ahora está en ${readingShelves[moved.status]}.`);
      } else {
        await removeLibraryEntry(userId, entry.book_id);
        setEntries((current) => current?.filter((row) => row.book_id !== entry.book_id));
        setNotice(`«${title}» se quitó de tu biblioteca.`);
      }
      shelfHeading.current?.focus({ preventScroll: true });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "No se pudo actualizar tu biblioteca.");
    } finally {
      setBusy(undefined);
    }
  }

  if (loadError) return (
    <div className="library-empty">
      <p className="account-message account-error" role="alert">{loadError}</p>
      <button className="text-action" type="button" onClick={() => {
        setLoadError(""); setAttempt((value) => value + 1);
      }}>Volver a cargar mi biblioteca</button>
    </div>
  );
  if (!entries) return <p className="account-message" role="status">Cargando tu biblioteca…</p>;

  const counts = { "to-read": 0, reading: 0, read: 0 };
  for (const { status } of entries) counts[status]++;
  const byId = new Map(books.map((book) => [book.id, book]));
  const visible = entries.filter((entry) => entry.status === shelf).map((entry) => ({ entry, book: byId.get(entry.book_id) }))
    .sort((a, b) => (a.book?.title ?? "").localeCompare(b.book?.title ?? "", "es"));

  return (
    <>
      <div className="library-shelves" role="group" aria-label="Estanterías de lectura">
        {shelves.map((status) => (
          <button key={status} className="text-action" type="button" aria-pressed={status === shelf}
            aria-controls="library-shelf" disabled={Boolean(busy)} onClick={() => {
              setShelf(status); setNotice(""); setActionError("");
            }}>
            {readingShelves[status]} <span>{counts[status]}</span>
          </button>
        ))}
      </div>
      <section id="library-shelf" aria-labelledby="library-shelf-heading">
        <h2 className="section-title" id="library-shelf-heading" ref={shelfHeading} tabIndex={-1}>{readingShelves[shelf]}</h2>
        {notice && <p className="account-message" role="status">{notice}</p>}
        {actionError && <p className="account-message account-error" role="alert">{actionError}</p>}
        {!visible.length ? (
          <div className="library-empty">
            <p>{emptyCopy[shelf]}</p>
            <Link className="text-action" href="/#destacados">Explorar el catálogo <Icon name="arrow" /></Link>
          </div>
        ) : catalogStatus === "loading" ? <p className="account-message" role="status">Cargando las fichas…</p>
          : catalogStatus === "unavailable" ? <div className="library-empty">
            <p role="alert">No se pudieron cargar las fichas del catálogo.</p>
            <button type="button" className="text-action" onClick={refresh}>Reintentar</button>
          </div> : (
            <ul className="library-books">
              {visible.map(({ entry, book }) => (
                <li className="library-book" key={entry.book_id} aria-busy={busy === entry.book_id}>
                  {book && <div className="library-cover"><BookCover book={book} /></div>}
                  <div className="library-book-copy">
                    <h3>{book ? <Link href={bookHref(book.id)}>{book.title}</Link> : "Libro no disponible"}</h3>
                    {book && <p>{book.author}</p>}
                    <div className="library-book-actions">
                      <label>Mover a
                        <select value={entry.status} aria-label={`Estantería de ${book?.title ?? "libro no disponible"}`} disabled={Boolean(busy)}
                          onChange={(event) => void changeEntry(entry, book?.title ?? "Libro no disponible", event.currentTarget.value as ReadingStatus)}>
                          {shelves.map((status) => <option key={status} value={status}>{readingShelves[status]}</option>)}
                        </select>
                      </label>
                      <button className="text-action library-remove" type="button" disabled={Boolean(busy)}
                        aria-label={`Quitar ${book?.title ?? "libro no disponible"} de mi biblioteca`}
                        onClick={() => void changeEntry(entry, book?.title ?? "Libro no disponible")}>Quitar</button>
                    </div>
                  </div>
                  {entry.status === "read" && !libraryReviewsSupported() && (
                    <p className="account-message account-error" role="alert">Las puntuaciones y reseñas no están disponibles todavía. Hay que aplicar la migración 2026122205_reader_reviews.sql en Supabase.</p>
                  )}
                  {entry.status === "read" && libraryReviewsSupported() && (
                    <BookReviewEditor userId={userId} entry={entry} title={book?.title ?? "Libro no disponible"}
                      onSaved={(saved) => setEntries((current) => current?.map((row) => row.book_id === saved.book_id ? saved : row))} />
                  )}
                </li>
              ))}
            </ul>
          )}
      </section>
    </>
  );
}

export function ReaderLibrary() {
  const { session } = useAuth();
  return (
    <>
      <div className="library-intro">
        <p className="eyebrow section-kicker"><Icon name="bookmark" /> TU ESPACIO LECTOR</p>
        <h1 className="section-title">Mi biblioteca</h1>
        <p>Guarda tus próximas lecturas y lleva al día los libros que empiezas y terminas.</p>
      </div>
      {!supabase ? <p className="account-message account-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : session === undefined ? <p className="account-message" role="status">Comprobando la sesión…</p>
        : session ? <Bookshelves key={session.user.id} userId={session.user.id} /> : (
          <section className="account-panel library-login" aria-labelledby="library-login-title">
            <h2 className="section-title" id="library-login-title">Inicia sesión</h2>
            <p className="account-help">Tu biblioteca es privada y se guarda en tu cuenta.</p>
            <AccountForm mode="login" />
            <p className="account-help"><Link className="text-action" href="/cuenta?modo=recuperar">¿Olvidaste tu contraseña?</Link></p>
            <p className="account-help"><Link className="text-action" href="/cuenta?modo=registro">Crear una cuenta</Link></p>
          </section>
        )}
    </>
  );
}
