"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { additionalGenreIds, bookGenreIds, bookHref, countBooksByGenre, coverTones, genreIcons, genreTones, getGenre, hasBookGenre, literaryToneLabels, readingStoreKeys, readingStores, type CatalogBook, type CoverTone, type Genre, type GenreIcon, type GenreTone } from "../data/catalog";
import { coverExtensions, validateCover } from "../data/book-cover-files";
import { copyOpenLibraryCover, openLibraryCover, requestBookLookup, type BookLookupResult, type LookupMetadata } from "../data/book-lookup";
import { isPromotedGenre, promotedGenres } from "../data/promoted-genres";
import { DuplicateBookIsbnError } from "../data/supabase-catalog";
import { AdminBookCompletion } from "./admin-book-completion";
import { AdminBookImport } from "./admin-book-import";
import { AdminBookLookup } from "./admin-book-lookup";
import { AdminCoverBackfill } from "./admin-cover-backfill";
import { useAuth } from "./auth-provider";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

const adminSections = [
  { id: "books", label: "Libros", icon: "book" },
  { id: "genres", label: "Géneros", icon: "menu" },
  { id: "completion", label: "Completar catálogo", icon: "sparkles" },
] as const;

type AdminSection = (typeof adminSections)[number]["id"];

const iconLabels: Partial<Record<GenreIcon, string>> = {
  sparkles: "Destellos",
  heart: "Corazón",
  key: "Llave",
  orbit: "Órbita",
  waves: "Olas",
  bolt: "Rayo",
  moon: "Luna",
  sun: "Sol",
  arch: "Arco",
  leaf: "Hoja",
  book: "Libro",
  comedia: "Comedia",
  teatral: "Teatral",
  poetico: "Pluma",
  rainbow: "Arcoíris",
  compass: "Brújula",
  community: "Comunidad",
  masks: "Máscaras teatrales",
  bookmark: "Marcapáginas",
  columns: "Columnas clásicas",
  brain: "Cerebro",
  rocket: "Cohete",
};

const toneLabels: Record<GenreTone, string> = {
  sage: "Salvia",
  rose: "Rosa",
  slate: "Pizarra",
  lilac: "Lila",
  blue: "Azul",
  sand: "Arena",
  wine: "Vino",
  sunshine: "Sol",
  clay: "Arcilla",
  mint: "Menta",
  lime: "Lima",
  ...literaryToneLabels,
};

async function readCover(file: File): Promise<string> {
  await validateCover(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de portada."));
    reader.readAsDataURL(file);
  });
}

function emptyGenre(): Genre & { originalId?: string } {
  return { id: "", name: "", icon: "book", tone: "slate", defaultCoverTone: "ink" };
}

function newBook(genreId: string, availableGenres: readonly Genre[]): CatalogBook {
  const genre = getGenre(genreId || availableGenres[0]?.id || "", availableGenres);
  return { id: "", title: "", author: "", genre: genre.id, tone: genre.defaultCoverTone };
}

function bookEditor(book: CatalogBook) {
  return { original: book, draft: book, rating: book.rating?.toString() ?? "" };
}

function hasBookChanges({ original, draft, rating }: ReturnType<typeof bookEditor>) {
  const fields = ["title", "author", "genre", "tone", "synopsis", "ratingSourceUrl", "coverImage", "coverPath", "isbn", "publisher", "publicationYear", "releaseDate", "subgenre", "pageCount", "language"] as const;
  return fields.some((field) => (draft[field] ?? "") !== (original[field] ?? ""))
    || hasAdditionalGenreChanges(original, draft)
    || rating !== (original.rating?.toString() ?? "")
    || !!draft.featured !== !!original.featured
    || readingStoreKeys.some((key) => (draft.readingLinks?.[key] ?? "") !== (original.readingLinks?.[key] ?? ""));
}

function hasAdditionalGenreChanges(original: CatalogBook, draft: CatalogBook) {
  return additionalGenreIds(original.genre, original.additionalGenreIds).join(" ") !== additionalGenreIds(draft.genre, draft.additionalGenreIds).join(" ");
}

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function BookAdmin({ initialBookId }: { initialBookId?: string }) {
  const { books, genres, status, refresh, updateSavedBooks, saveBook, deleteBook, saveGenre, deleteGenre } = useCatalog();
  const { session } = useAuth();
  const [section, setSection] = useState<AdminSection>("books");
  const [bookSearch, setBookSearch] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [editor, setEditor] = useState<ReturnType<typeof bookEditor>>();
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [lookupCover, setLookupCover] = useState<number>();
  const [duplicate, setDuplicate] = useState<CatalogBook>();
  const [busy, setBusy] = useState<"import" | "image" | "save" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [genreDraft, setGenreDraft] = useState(emptyGenre);
  const [genreBusy, setGenreBusy] = useState<"save" | "delete" | null>(null);
  const [genreError, setGenreError] = useState("");
  const [genreNotice, setGenreNotice] = useState("");
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const genresHeading = useRef<HTMLHeadingElement>(null);
  const sectionTabs = useRef<Partial<Record<AdminSection, HTMLButtonElement | null>>>({});
  const focusedEditor = useRef(false);
  const requestedBook = books.find((book) => book.id === initialBookId);
  const activeEditor = editor ?? (requestedBook && bookEditor(requestedBook));
  const missingBook = !!initialBookId && !activeEditor;
  const draft = activeEditor?.draft ?? newBook("", genres);
  const rating = activeEditor?.rating ?? "";
  const dirty = Boolean(coverFile || (activeEditor && hasBookChanges(activeEditor)));
  const activeGenreFilter = genres.some((genre) => genre.id === genreFilter) ? genreFilter : "";
  const terms = normalizeSearch(bookSearch).trim().split(/\s+/).filter(Boolean);
  const genreCounts = countBooksByGenre(books);
  const listedBooks = books.filter((book) => {
    if (activeGenreFilter && !hasBookGenre(book, activeGenreFilter)) return false;
    const text = normalizeSearch(`${book.title} ${book.author} ${book.subgenre ?? ""}`);
    return terms.every((term) => text.includes(term));
  });
  const selectedBook = activeEditor?.original.id ? (books.find((book) => book.id === draft.id) ?? activeEditor.original) : undefined;

  useEffect(() => {
    if (section !== "books" || status !== "ready" || !requestedBook || focusedEditor.current) return;
    editorHeading.current?.focus();
    focusedEditor.current = true;
  }, [section, status, requestedBook]);

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [dirty]);

  function navigateSections(event: KeyboardEvent<HTMLButtonElement>) {
    const index = adminSections.findIndex(({ id }) => id === section);
    const count = adminSections.length;
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? count - 1
      : event.key === "ArrowRight" ? (index + 1) % count
      : event.key === "ArrowLeft" ? (index + count - 1) % count : -1;
    if (nextIndex < 0) return;
    const { id: next } = adminSections[nextIndex];
    event.preventDefault();
    setSection(next);
    sectionTabs.current[next]?.focus();
  }

  function setDraft(book: CatalogBook) {
    if (activeEditor) setEditor({ ...activeEditor, draft: book });
    if (book.isbn !== draft.isbn && duplicate) {
      setDuplicate(undefined);
      setError("");
    }
  }

  function canDiscardChanges() {
    return !dirty || window.confirm("Hay cambios sin guardar en la ficha. ¿Quieres descartarlos?");
  }

  function resetEditor(book: CatalogBook, original = book) {
    setEditor({ ...bookEditor(book), original });
    setCoverFile(null);
    setLookupCover(undefined);
    setDuplicate(undefined);
    setError("");
    setNotice("");
  }

  function openEditor(book: CatalogBook) {
    if (busy) return;
    const alreadyOpen = book.id && book.id === draft.id;
    if (!alreadyOpen) {
      if (!canDiscardChanges()) return;
      resetEditor(book);
    }
    requestAnimationFrame(() => editorHeading.current?.focus());
  }

  async function openLookupResult(result: BookLookupResult) {
    if (busy || !canDiscardChanges()) return;
    setBusy("import");
    setNotice("Cargando la ficha de Open Library…");
    let details: LookupMetadata = {};
    let incomplete = false;
    try {
      const params = new URLSearchParams({ work: result.workId });
      if (result.editionId) params.set("edition", result.editionId);
      details = await requestBookLookup<LookupMetadata>(params, session?.access_token);
    } catch {
      incomplete = true;
    }
    const data = { ...result, ...details };
    const imported: CatalogBook = {
      id: "", genre: "", tone: "ink", title: data.title ?? "", author: data.author ?? "",
      isbn: result.isbn ?? data.isbn, publisher: data.publisher, publicationYear: data.publicationYear,
      pageCount: data.pageCount, language: data.language, synopsis: data.synopsis,
      coverImage: data.coverId ? openLibraryCover(data.coverId) : undefined,
    };
    resetEditor(imported, newBook("", []));
    setLookupCover(data.coverId);
    setNotice(incomplete ? "Solo se pudieron cargar los datos de la búsqueda. Puedes completar la ficha a mano."
      : "Datos de Open Library listos para revisar. Elige un género antes de guardar.");
    setBusy(null);
    requestAnimationFrame(() => editorHeading.current?.focus());
  }

  async function loadCover(file: File) {
    setError("");
    setNotice("");
    setBusy("image");
    try {
      const coverImage = await readCover(file);
      setDraft({ ...draft, coverImage });
      setCoverFile(file);
      setLookupCover(undefined);
      setNotice("Imagen lista para previsualizar. Guarda el libro para aplicar el cambio.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo leer el archivo de portada.");
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !activeEditor) return;
    setError("");
    setNotice("");
    setDuplicate(undefined);
    const title = draft.title.trim();
    const author = draft.author.trim();
    if (!title || !author) {
      setError("Completa el título y la autoría del libro.");
      return;
    }

    setBusy("save");
    try {
      const pendingCover = lookupCover;
      const book = await saveBook({
        ...draft, title, author, rating: rating === "" ? undefined : Number(rating),
        additionalGenreIds: hasAdditionalGenreChanges(activeEditor.original, draft) ? draft.additionalGenreIds : undefined,
      },
        coverFile ?? (pendingCover ? () => copyOpenLibraryCover(pendingCover, session?.access_token) : null),
        Boolean(activeEditor.original.coverPath && !draft.coverPath));
      resetEditor(book);
      setNotice(`«${book.title}» se ha guardado en el catálogo compartido.`);
    } catch (reason) {
      if (reason instanceof DuplicateBookIsbnError) setDuplicate(reason.book);
      setError(reason instanceof Error ? reason.message : "No se pudo guardar el libro.");
    } finally {
      setBusy(null);
    }
  }

  async function removeBook() {
    if (busy || !selectedBook) return;
    const { id, title } = selectedBook;
    if (!window.confirm(`¿Eliminar «${title}» del catálogo compartido? Esta acción no se puede deshacer.`)) return;

    setError("");
    setNotice("");
    setBusy("delete");
    try {
      await deleteBook(id);
      resetEditor(newBook(activeGenreFilter, genres));
      setNotice(`«${title}» se ha eliminado del catálogo compartido.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo eliminar el libro.");
    } finally {
      setBusy(null);
    }
  }

  function editGenre(genre: Genre) {
    setGenreDraft({ ...genre, originalId: genre.id });
    setGenreError("");
    setGenreNotice("");
    genresHeading.current?.focus({ preventScroll: true });
  }

  async function submitGenre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (genreBusy) return;
    setGenreError("");
    setGenreNotice("");
    setGenreBusy("save");
    try {
      const saved = await saveGenre(genreDraft, genreDraft.originalId);
      setGenreDraft(emptyGenre());
      setGenreNotice(`«${saved.name}» se ha guardado y ya está disponible para los libros.`);
    } catch (reason) {
      setGenreError(reason instanceof Error ? reason.message : "No se pudo guardar el género.");
    } finally {
      setGenreBusy(null);
    }
  }

  async function removeGenre(target?: Genre) {
    const originalId = target?.id ?? genreDraft.originalId;
    if (genreBusy || !originalId) return;
    const name = target?.name ?? genreDraft.name;
    if (!window.confirm(`¿Eliminar el género «${name}»? Solo se puede si ningún libro lo está usando.`)) return;

    setGenreError("");
    setGenreNotice("");
    setGenreBusy("delete");
    try {
      await deleteGenre(originalId);
      setGenreFilter((current) => current === originalId ? "" : current);
      setGenreDraft(emptyGenre());
      setGenreNotice(`«${name}» se ha eliminado.`);
    } catch (reason) {
      setGenreError(reason instanceof Error ? reason.message : "No se pudo eliminar el género.");
    } finally {
      setGenreBusy(null);
    }
  }

  return (
    <>
      {status === "loading" && <p role="status">Cargando el catálogo compartido…</p>}
      {status === "unavailable" && <div className="admin-error">
        <p role="alert">No se pudo abrir el catálogo compartido.</p>
        <button className="text-action" type="button" onClick={refresh}>Reintentar</button>
      </div>}
      {status === "ready" && (
        <div className="admin-section-tabs" role="tablist" aria-label="Secciones de administración">
          {adminSections.map(({ id, label, icon }) => (
            <button key={id} id={`admin-tab-${id}`} className="admin-section-tab text-action" type="button" role="tab"
              ref={(element) => { sectionTabs.current[id] = element; }} aria-selected={section === id}
              aria-controls={`admin-section-${id}`} tabIndex={section === id ? 0 : -1}
              onClick={() => setSection(id)} onKeyDown={navigateSections}>
              <Icon name={icon} /> {label}
            </button>
          ))}
        </div>
      )}
      {status === "ready" && (
        <div className="admin-workspace" id="admin-section-books" role="tabpanel" aria-labelledby="admin-tab-books" hidden={section !== "books"} tabIndex={0}>
          {missingBook && <p className="admin-error" role="alert">El libro del enlace ya no está en el catálogo. Puedes elegir otro en la estantería.</p>}
          <AdminBookLookup token={session?.access_token} disabled={busy !== null} onChoose={(result) => void openLookupResult(result)} />
          <AdminBookImport token={session?.access_token} onEdit={openEditor} />
          {session && <AdminBookCompletion key={session.user.id} books={books} token={session.access_token} onSaved={updateSavedBooks} />}
          <section className="admin-panel" aria-labelledby="admin-library">
            <div className="admin-library-heading">
              <h2 id="admin-library">La estantería</h2>
              <button className="primary-button" type="button" disabled={busy !== null} onClick={() => openEditor(newBook(activeGenreFilter, genres))}>
                <Icon name="plus" /> Nuevo libro
              </button>
            </div>
            <div className="admin-fields admin-library-filters">
              <div className="admin-field">
                <label htmlFor="admin-book-search">Buscar por título, autoría o subgénero</label>
                <input id="admin-book-search" type="search" value={bookSearch} placeholder="Título o autoría" onChange={(event) => setBookSearch(event.target.value)} />
              </div>
              <div className="admin-field">
                <label htmlFor="admin-genre-filter">Filtrar por género</label>
                <select id="admin-genre-filter" value={activeGenreFilter} onChange={(event) => setGenreFilter(event.target.value)}>
                  <option value="">Todos los géneros</option>
                  {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name} ({genreCounts.get(genre.id) ?? 0})</option>)}
                </select>
              </div>
            </div>
            <p className="admin-library-count" role="status">{books.length === 0 ? "Todavía no hay libros en el catálogo."
              : listedBooks.length === 0 ? "No hay libros que coincidan con la búsqueda y el filtro."
              : `${listedBooks.length} ${listedBooks.length === 1 ? "libro" : "libros"}`}</p>
            {listedBooks.length > 0 && (
              <ul className="admin-book-list" role="list" aria-label="Libros del catálogo">
                {listedBooks.map((book) => (
                  <li key={book.id} className={book.id === draft.id ? "is-editing" : undefined}>
                    <BookCover book={book} />
                    <div className="admin-book-info">
                      <h3>{book.title}</h3>
                      <p>{book.author}</p>
                      <p className="admin-book-genre">{bookGenreIds(book).map((id) => getGenre(id, genres).name).join(" · ")}</p>
                      <button className="text-action admin-book-edit" type="button" aria-label={`Editar ${book.title}, de ${book.author}`} aria-controls={activeEditor ? "admin-book-form" : undefined}
                        disabled={busy !== null} onClick={() => openEditor(book)}>Editar</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!activeEditor && <p className="admin-panel admin-editor-empty">Elige un libro de la estantería o pulsa «Nuevo libro» para abrir una ficha.</p>}
          {activeEditor && <form className="admin-panel" id="admin-book-form" aria-labelledby="admin-editor" onSubmit={submit}>
            <h2 id="admin-editor" ref={editorHeading} tabIndex={-1}>{draft.id ? "Editar libro" : "Nuevo libro"}</h2>
            {draft.id && <p className="admin-editor-context">Libro del catálogo: {activeEditor.original.title}</p>}
            <div className="admin-editor-grid">
              <fieldset className="admin-fields" disabled={busy !== null}>
                <label>Título<input value={draft.title} maxLength={140} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                <label>Autoría<input value={draft.author} maxLength={100} required onChange={(event) => setDraft({ ...draft, author: event.target.value })} /></label>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-book-genre">Género principal</label>
                    <select id="admin-book-genre" required value={genres.some((genre) => genre.id === draft.genre) ? draft.genre : ""} onChange={(event) => {
                      const genre = getGenre(event.target.value, genres);
                      setDraft({
                        ...draft,
                        genre: genre.id,
                        additionalGenreIds: additionalGenreIds(genre.id, draft.additionalGenreIds),
                        tone: genre.defaultCoverTone,
                      });
                    }}>
                      <option value="" disabled>Elige un género</option>
                      {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-book-tone">Color de la base</label>
                    <select id="admin-book-tone" value={draft.tone} aria-describedby="admin-tone-help" onChange={(event) => setDraft({ ...draft, tone: event.target.value as CoverTone })}>
                      {Object.entries(coverTones).map(([tone, name]) => <option key={tone} value={tone}>{name}</option>)}
                    </select>
                    <p className="admin-help" id="admin-tone-help">Al elegir un género principal se propone su color. Puedes ajustarlo antes de guardar.</p>
                  </div>
                </div>
                <fieldset className="admin-genre-options" aria-describedby="admin-additional-genres-help">
                  <legend>Géneros adicionales</legend>
                  <p className="admin-help" id="admin-additional-genres-help">Marca todos los géneros que correspondan, además del principal.</p>
                  <div>
                    {genres.filter(({ id }) => id !== draft.genre).map(({ id, name }) => (
                      <label key={id} className="admin-checkbox">
                        <input type="checkbox" checked={draft.additionalGenreIds?.includes(id) ?? false} onChange={(event) => {
                          const current = draft.additionalGenreIds ?? [];
                          setDraft({ ...draft, additionalGenreIds: event.target.checked ? [...current, id] : current.filter((value) => value !== id) });
                        }} /> {name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="admin-field-row">
                  <label>Nota de subgénero (opcional)<input value={draft.subgenre ?? ""} maxLength={60} placeholder="Solo si necesitas un matiz" onChange={(event) => setDraft({ ...draft, subgenre: event.target.value || null })} /></label>
                  <label>Fecha para Novedades<input type="date" min="1000-01-01" max="9999-12-31" value={draft.releaseDate ?? ""}
                    aria-describedby="admin-release-help" onChange={(event) => setDraft({ ...draft, releaseDate: event.target.value || null })} /></label>
                </div>
                <p className="admin-help" id="admin-release-help">Deja la fecha vacía para no mostrar el libro en Novedades.</p>
                <div className="admin-field-row">
                  <label>ISBN (opcional)<input value={draft.isbn ?? ""} maxLength={32} placeholder="ISBN-10 o ISBN-13" onChange={(event) => setDraft({ ...draft, isbn: event.target.value })} /></label>
                  <label>Editorial<input value={draft.publisher ?? ""} maxLength={200} onChange={(event) => setDraft({ ...draft, publisher: event.target.value })} /></label>
                  <label>Año de publicación<input type="number" min="1" max="9999" step="1" value={draft.publicationYear ?? ""} onChange={(event) => setDraft({ ...draft, publicationYear: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
                  <label>Páginas<input type="number" min="1" max="1000000" step="1" value={draft.pageCount ?? ""} onChange={(event) => setDraft({ ...draft, pageCount: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
                  <label>Idioma<input value={draft.language ?? ""} maxLength={60} onChange={(event) => setDraft({ ...draft, language: event.target.value })} /></label>
                </div>
                <label>Sinopsis <textarea rows={5} maxLength={2500} value={draft.synopsis ?? ""} onChange={(event) => setDraft({ ...draft, synopsis: event.target.value })} /></label>
                <label>Puntuación (opcional)
                  <input type="number" min="1" max="5" step="0.01" value={rating} placeholder="De 1 a 5" onChange={(event) => setEditor({ ...activeEditor, rating: event.target.value })} />
                </label>
                <label>Enlace a la fuente (opcional)
                  <input type="text" inputMode="url" maxLength={2048} value={draft.ratingSourceUrl ?? ""} placeholder="www.goodreads.com/book/show/…"
                    aria-describedby="admin-rating-help" onChange={(event) => setDraft({ ...draft, ratingSourceUrl: event.target.value })} />
                </label>
                <p className="admin-help" id="admin-rating-help">Pega un enlace de Goodreads u otra web de reseñas. Puedes guardarlo aunque dejes la puntuación en blanco.</p>
                <label className="admin-checkbox">
                  <input type="checkbox" checked={!!draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} />
                  Mostrar en libros destacados
                </label>
                <div>
                  <label>
                    {draft.coverImage ? "Cambiar imagen de portada" : "Añadir imagen de portada"}
                    <input type="file" accept={Object.keys(coverExtensions).join(",")} aria-describedby="admin-image-help" onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void loadCover(file);
                    }} />
                  </label>
                  <p className="admin-help" id="admin-image-help">JPG, PNG o WebP, hasta 5 MB. Se muestra completa dentro de la base.</p>
                  {draft.coverImage && (
                    <button className="text-action" type="button" onClick={() => {
                      setDraft({ ...draft, coverImage: undefined, coverPath: undefined });
                      setCoverFile(null);
                      setLookupCover(undefined);
                      setError("");
                      setNotice("Se mostrará la portada ilustrada al guardar.");
                    }}><Icon name="close" /> Quitar imagen</button>
                  )}
                </div>
              </fieldset>
              <figure className="admin-preview">
                <figcaption className="eyebrow">Vista previa de portada</figcaption>
                <BookCover book={{ ...draft, title: draft.title.trim() || "Título del libro", author: draft.author.trim() || "Autoría" }} />
                 <p>{bookGenreIds(draft).map((id) => getGenre(id, genres).name).join(" · ")} · {coverTones[draft.tone]}</p>
              </figure>
            </div>
            <fieldset className="admin-fields admin-reading" disabled={busy !== null} aria-describedby="admin-reading-help">
              <legend>Dónde leer</legend>
              <p className="admin-help" id="admin-reading-help">Pega el enlace de una edición o del buscador de cada tienda, con o sin «https://». Deja en blanco las opciones que no quieras mostrar.</p>
              <div className="admin-field-row">
                {readingStoreKeys.map((key) => {
                  const store = readingStores[key];
                  return (
                    <label key={key}>{store.name} ({store.format.toLowerCase()})
                      <input type="text" inputMode="url" value={draft.readingLinks?.[key] ?? ""} maxLength={2048} placeholder={`https://www.${store.domain}/…`}
                        onChange={(event) => setDraft({ ...draft, readingLinks: { ...draft.readingLinks, [key]: event.target.value } })} />
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="admin-submit">
              <button className="primary-button" type="submit" disabled={busy !== null}><Icon name="check" /> Guardar libro</button>
              {selectedBook && <Link className="text-action" href={bookHref(selectedBook.id)} onNavigate={(event) => {
                if (busy || !canDiscardChanges()) event.preventDefault();
              }}><Icon name="book" /> Ver ficha pública</Link>}
              {selectedBook && (
                <button className="primary-button admin-delete" type="button" disabled={busy !== null} onClick={removeBook}>
                  <Icon name="trash" /> Eliminar libro
                </button>
              )}
              <p role="status">{busy === "image" ? "Preparando la imagen…" : busy === "save" ? "Guardando el libro…" : busy === "delete" ? "Eliminando el libro…" : notice}</p>
            </div>
            {error && <p className="admin-error" role="alert">{error}</p>}
            {duplicate && <button className="text-action" type="button" disabled={busy !== null} onClick={() => openEditor(duplicate)}><Icon name="edit" /> Editar libro existente</button>}
          </form>}
        </div>
      )}
      {status === "ready" && (
        <div id="admin-section-genres" role="tabpanel" aria-labelledby="admin-tab-genres" hidden={section !== "genres"} tabIndex={0}>
          <form className="admin-panel" aria-labelledby="admin-genres" onSubmit={submitGenre}>
            <h2 id="admin-genres" ref={genresHeading} tabIndex={-1}>Géneros</h2>
            <div className="admin-genres-grid">
              <fieldset className="admin-fields" disabled={genreBusy !== null}>
                <legend>Géneros disponibles</legend>
                {genres.length === 0 ? <p className="admin-help">Todavía no hay géneros. Crea el primero.</p> : (
                  <ul className="admin-genre-list">
                    {genres.map((genre) => (
                      <li key={genre.id} className={genreDraft.originalId === genre.id ? "is-editing" : undefined}>
                        <button className="text-action" type="button" onClick={() => editGenre(genre)}>
                          <Icon name={genre.icon} /> {genre.name}
                        </button>
                        <button className="text-action admin-genre-delete" type="button" aria-label={`Eliminar el género ${genre.name}`}
                          onClick={() => void removeGenre(genre)}>
                          <Icon name="trash" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              <fieldset className="admin-fields" disabled={genreBusy !== null}>
                <legend>{genreDraft.originalId ? "Editar género" : "Nuevo género"}</legend>
                <label>Nombre<input value={genreDraft.name} maxLength={40} required onChange={(event) => setGenreDraft({ ...genreDraft, name: event.target.value })} /></label>
                <label>Identificador
                  <input value={genreDraft.id} maxLength={40} required={!genreDraft.originalId} disabled={!!genreDraft.originalId}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="admin-genre-id-help"
                    onChange={(event) => setGenreDraft({ ...genreDraft, id: event.target.value })} />
                </label>
                <p className="admin-help" id="admin-genre-id-help">Minúsculas, números y guiones. No se puede cambiar después de crear el género.</p>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-genre-icon">Icono</label>
                    <select id="admin-genre-icon" value={genreDraft.icon} onChange={(event) => setGenreDraft({ ...genreDraft, icon: event.target.value as GenreIcon })}>
                      {genreIcons.map((icon) => <option key={icon} value={icon}>{isPromotedGenre(icon) ? `${promotedGenres[icon].emoji} ${promotedGenres[icon].name}` : iconLabels[icon]}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-genre-tone">Color de la sección</label>
                    <select id="admin-genre-tone" value={genreDraft.tone} onChange={(event) => setGenreDraft({ ...genreDraft, tone: event.target.value as GenreTone })}>
                      {genreTones.map((tone) => <option key={tone} value={tone}>{toneLabels[tone]}</option>)}
                    </select>
                  </div>
                </div>
                <label htmlFor="admin-genre-cover-tone">Color de portada por defecto</label>
                <select id="admin-genre-cover-tone" value={genreDraft.defaultCoverTone} onChange={(event) => setGenreDraft({ ...genreDraft, defaultCoverTone: event.target.value as CoverTone })}>
                  {Object.entries(coverTones).map(([tone, name]) => <option key={tone} value={tone}>{name}</option>)}
                </select>
                <div className="admin-submit">
                  <button className="primary-button" type="submit" disabled={genreBusy !== null}>
                    <Icon name="check" /> {genreDraft.originalId ? "Guardar género" : "Añadir género"}
                  </button>
                  <button className="text-action" type="button" disabled={genreBusy !== null} onClick={() => { setGenreDraft(emptyGenre()); setGenreError(""); setGenreNotice(""); }}>
                    <Icon name="close" /> Limpiar formulario
                  </button>
                  {genreDraft.originalId && (
                    <button className="primary-button admin-delete" type="button" disabled={genreBusy !== null} onClick={() => void removeGenre()}>
                      <Icon name="trash" /> Eliminar género
                    </button>
                  )}
                  <p role="status">{genreBusy === "save" ? "Guardando el género…" : genreBusy === "delete" ? "Eliminando el género…" : genreNotice}</p>
                </div>
                {genreError && <p className="admin-error" role="alert">{genreError}</p>}
              </fieldset>
            </div>
          </form>
        </div>
      )}
      {status === "ready" && session && (
        <div id="admin-section-completion" role="tabpanel" aria-labelledby="admin-tab-completion" hidden={section !== "completion"} tabIndex={0}>
          <AdminCoverBackfill key={session.user.id} token={session.access_token} />
        </div>
      )}
    </>
  );
}
