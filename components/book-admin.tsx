"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { additionalGenreIds, bookGenreIds, bookHref, countBooksByGenre, coverTones, genreIcons, genreTones, getGenre, hasBookGenre, literaryToneLabels, readingStoreKeys, readingStores, type CatalogBook, type CoverTone, type Genre, type GenreIcon, type GenreTone } from "../data/catalog";
import { coverExtensions, validateCover } from "../data/book-cover-files";
import { copyOpenLibraryCover, openLibraryCover, requestBookLookup, type BookLookupResult, type LookupMetadata } from "../data/book-lookup";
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
  { id: "genres", label: "GÃ©neros", icon: "menu" },
  { id: "completion", label: "Completar catÃ¡logo", icon: "sparkles" },
] as const;

type AdminSection = (typeof adminSections)[number]["id"];

const iconLabels: Record<GenreIcon, string> = {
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
    return !dirty || window.confirm("Hay cambios sin guardar en la ficha. Â¿Quieres descartarlos?");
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
    setNotice("Cargando la ficha de Open Libraryâ€¦");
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
    setNotice(incomplete ? "Solo se pudieron cargar los datos de la bÃºsqueda. Puedes completar la ficha a mano."
      : "Datos de Open Library listos para revisar. Elige un gÃ©nero antes de guardar.");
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
      setError("Completa el tÃ­tulo y la autorÃ­a del libro.");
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
      setNotice(`Â«${book.title}Â» se ha guardado en el catÃ¡logo compartido.`);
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
    if (!window.confirm(`Â¿Eliminar Â«${title}Â» del catÃ¡logo compartido? Esta acciÃ³n no se puede deshacer.`)) return;

    setError("");
    setNotice("");
    setBusy("delete");
    try {
      await deleteBook(id);
      resetEditor(newBook(activeGenreFilter, genres));
      setNotice(`Â«${title}Â» se ha eliminado del catÃ¡logo compartido.`);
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
      setGenreNotice(`Â«${saved.name}Â» se ha guardado y ya estÃ¡ disponible para los libros.`);
    } catch (reason) {
      setGenreError(reason instanceof Error ? reason.message : "No se pudo guardar el gÃ©nero.");
    } finally {
      setGenreBusy(null);
    }
  }

  async function removeGenre(target?: Genre) {
    const originalId = target?.id ?? genreDraft.originalId;
    if (genreBusy || !originalId) return;
    const name = target?.name ?? genreDraft.name;
    if (!window.confirm(`Â¿Eliminar el gÃ©nero Â«${name}Â»? Solo se puede si ningÃºn libro lo estÃ¡ usando.`)) return;

    setGenreError("");
    setGenreNotice("");
    setGenreBusy("delete");
    try {
      await deleteGenre(originalId);
      setGenreFilter((current) => current === originalId ? "" : current);
      setGenreDraft(emptyGenre());
      setGenreNotice(`Â«${name}Â» se ha eliminado.`);
    } catch (reason) {
      setGenreError(reason instanceof Error ? reason.message : "No se pudo eliminar el gÃ©nero.");
    } finally {
      setGenreBusy(null);
    }
  }

  return (
    <>
      {status === "loading" && <p role="status">Cargando el catÃ¡logo compartidoâ€¦</p>}
      {status === "unavailable" && <div className="admin-error">
        <p role="alert">No se pudo abrir el catÃ¡logo compartido.</p>
        <button className="text-action" type="button" onClick={refresh}>Reintentar</button>
      </div>}
      {status === "ready" && (
        <div className="admin-section-tabs" role="tablist" aria-label="Secciones de administraciÃ³n">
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
          {missingBook && <p className="admin-error" role="alert">El libro del enlace ya no estÃ¡ en el catÃ¡logo. Puedes elegir otro en la estanterÃ­a.</p>}
          <AdminBookLookup token={session?.access_token} disabled={busy !== null} onChoose={(result) => void openLookupResult(result)} />
          <AdminBookImport token={session?.access_token} onEdit={openEditor} />
          {session && <AdminBookCompletion key={session.user.id} books={books} token={session.access_token} onSaved={updateSavedBooks} />}
          <section className="admin-panel" aria-labelledby="admin-library">
            <div className="admin-library-heading">
              <h2 id="admin-library">La estanterÃ­a</h2>
              <button className="primary-button" type="button" disabled={busy !== null} onClick={() => openEditor(newBook(activeGenreFilter, genres))}>
                <Icon name="plus" /> Nuevo libro
              </button>
            </div>
            <div className="admin-fields admin-library-filters">
              <div className="admin-field">
                <label htmlFor="admin-book-search">Buscar por tÃ­tulo, autorÃ­a o subgÃ©nero</label>
                <input id="admin-book-search" type="search" value={bookSearch} placeholder="TÃ­tulo o autorÃ­a" onChange={(event) => setBookSearch(event.target.value)} />
              </div>
              <div className="admin-field">
                <label htmlFor="admin-genre-filter">Filtrar por gÃ©nero</label>
                <select id="admin-genre-filter" value={activeGenreFilter} onChange={(event) => setGenreFilter(event.target.value)}>
                  <option value="">Todos los gÃ©neros</option>
                  {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name} ({genreCounts.get(genre.id) ?? 0})</option>)}
                </select>
              </div>
            </div>
            <p className="admin-library-count" role="status">{books.length === 0 ? "TodavÃ­a no hay libros en el catÃ¡logo."
              : listedBooks.length === 0 ? "No hay libros que coincidan con la bÃºsqueda y el filtro."
              : `${listedBooks.length} ${listedBooks.length === 1 ? "libro" : "libros"}`}</p>
            {listedBooks.length > 0 && (
              <ul className="admin-book-list" role="list" aria-label="Libros del catÃ¡logo">
                {listedBooks.map((book) => (
                  <li key={book.id} className={book.id === draft.id ? "is-editing" : undefined}>
                    <BookCover book={book} />
                    <div className="admin-book-info">
                      <h3>{book.title}</h3>
                      <p>{book.author}</p>
                      <p className="admin-book-genre">{bookGenreIds(book).map((id) => getGenre(id, genres).name).join(" Â· ")}</p>
                      <button className="text-action admin-book-edit" type="button" aria-label={`Editar ${book.title}, de ${book.author}`} aria-controls={activeEditor ? "admin-book-form" : undefined}
                        disabled={busy !== null} onClick={() => openEditor(book)}>Editar</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!activeEditor && <p className="admin-panel admin-editor-empty">Elige un libro de la estanterÃ­a o pulsa Â«Nuevo libroÂ» para abrir una ficha.</p>}
          {activeEditor && <form className="admin-panel" id="admin-book-form" aria-labelledby="admin-editor" onSubmit={submit}>
            <h2 id="admin-editor" ref={editorHeading} tabIndex={-1}>{draft.id ? "Editar libro" : "Nuevo libro"}</h2>
            {draft.id && <p className="admin-editor-context">Libro del catÃ¡logo: {activeEditor.original.title}</p>}
            <div className="admin-editor-grid">
              <fieldset className="admin-fields" disabled={busy !== null}>
                <label>TÃ­tulo<input value={draft.title} maxLength={140} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                <label>AutorÃ­a<input value={draft.author} maxLength={100} required onChange={(event) => setDraft({ ...draft, author: event.target.value })} /></label>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-book-genre">GÃ©nero principal</label>
                    <select id="admin-book-genre" required value={genres.some((genre) => genre.id === draft.genre) ? draft.genre : ""} onChange={(event) => {
                      const genre = getGenre(event.target.value, genres);
                      setDraft({
                        ...draft,
                        genre: genre.id,
                        additionalGenreIds: additionalGenreIds(genre.id, draft.additionalGenreIds),
                        tone: genre.defaultCoverTone,
                      });
                    }}>
                      <option value="" disabled>Elige un gÃ©nero</option>
                      {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-book-tone">Color de la base</label>
                    <select id="admin-book-tone" value={draft.tone} aria-describedby="admin-tone-help" onChange={(event) => setDraft({ ...draft, tone: event.target.value as CoverTone })}>
                      {Object.entries(coverTones).map(([tone, name]) => <option key={tone} value={tone}>{name}</option>)}
                    </select>
                    <p className="admin-help" id="admin-tone-help">Al elegir un gÃ©nero principal se propone su color. Puedes ajustarlo antes de guardar.</p>
                  </div>
                </div>
                <fieldset className="admin-genre-options" aria-describedby="admin-additional-genres-help">
                  <legend>GÃ©neros adicionales</legend>
                  <p className="admin-help" id="admin-additional-genres-help">Marca todos los gÃ©neros que correspondan, ademÃ¡s del principal.</p>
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
                  <label>SubgÃ©nero (opcional)<input value={draft.subgenre ?? ""} maxLength={60} placeholder="P. ej., Manga" onChange={(event) => setDraft({ ...draft, subgenre: event.target.value || null })} /></label>
                  <label>Fecha para Novedades<input type="date" min="1000-01-01" max="9999-12-31" value={draft.releaseDate ?? ""}
                    aria-describedby="admin-release-help" onChange={(event) => setDraft({ ...draft, releaseDate: event.target.value || null })} /></label>
                </div>
                <p className="admin-help" id="admin-release-help">Deja la fecha vacÃ­a para no mostrar el libro en Novedades.</p>
                <div className="admin-field-row">
                  <label>ISBN (opcional)<input value={draft.isbn ?? ""} maxLength={32} placeholder="ISBN-10 o ISBN-13" onChange={(event) => setDraft({ ...draft, isbn: event.target.value })} /></label>
                  <label>Editorial<input value={draft.publisher ?? ""} maxLength={200} onChange={(event) => setDraft({ ...draft, publisher: event.target.value })} /></label>
                  <label>AÃ±o de publicaciÃ³n<input type="number" min="1" max="9999" step="1" value={draft.publicationYear ?? ""} onChange={(event) => setDraft({ ...draft, publicationYear: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
                  <label>PÃ¡ginas<input type="number" min="1" max="1000000" step="1" value={draft.pageCount ?? ""} onChange={(event) => setDraft({ ...draft, pageCount: event.target.value === "" ? undefined : event.target.valueAsNumber })} /></label>
                  <label>Idioma<input value={draft.language ?? ""} maxLength={60} onChange={(event) => setDraft({ ...draft, language: event.target.value })} /></label>
                </div>
                <label>Sinopsis <textarea rows={5} maxLength={2500} value={draft.synopsis ?? ""} onChange={(event) => setDraft({ ...draft, synopsis: event.target.value })} /></label>
                <label>PuntuaciÃ³n (opcional)
                  <input type="number" min="1" max="5" step="0.01" value={rating} placeholder="De 1 a 5" onChange={(event) => setEditor({ ...activeEditor, rating: event.target.value })} />
                </label>
                <label>Enlace a la fuente (opcional)
                  <input type="text" inputMode="url" maxLength={2048} value={draft.ratingSourceUrl ?? ""} placeholder="www.goodreads.com/book/show/â€¦"
                    aria-describedby="admin-rating-help" onChange={(event) => setDraft({ ...draft, ratingSourceUrl: event.target.value })} />
                </label>
                <p className="admin-help" id="admin-rating-help">Pega un enlace de Goodreads u otra web de reseÃ±as. Puedes guardarlo aunque dejes la puntuaciÃ³n en blanco.</p>
                <label className="admin-checkbox">
                  <input type="checkbox" checked={!!draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} />
                  Mostrar en libros destacados
                </label>
                <div>
                  <label>
                    {draft.coverImage ? "Cambiar imagen de portada" : "AÃ±adir imagen de portada"}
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
                      setNotice("Se mostrarÃ¡ la portada ilustrada al guardar.");
                    }}><Icon name="close" /> Quitar imagen</button>
                  )}
                </div>
              </fieldset>
              <figure className="admin-preview">
                <figcaption className="eyebrow">Vista previa de portada</figcaption>
                <BookCover book={{ ...draft, title: draft.title.trim() || "TÃ­tulo del libro", author: draft.author.trim() || "AutorÃ­a" }} />
                 <p>{bookGenreIds(draft).map((id) => getGenre(id, genres).name).join(" Â· ")} Â· {coverTones[draft.tone]}</p>
              </figure>
            </div>
            <fieldset className="admin-fields admin-reading" disabled={busy !== null} aria-describedby="admin-reading-help">
              <legend>DÃ³nde leer</legend>
              <p className="admin-help" id="admin-reading-help">Pega el enlace de una ediciÃ³n o del buscador de cada tienda, con o sin Â«https://Â». Deja en blanco las opciones que no quieras mostrar.</p>
              <div className="admin-field-row">
                {readingStoreKeys.map((key) => {
                  const store = readingStores[key];
                  return (
                    <label key={key}>{store.name} ({store.format.toLowerCase()})
                      <input type="text" inputMode="url" value={draft.readingLinks?.[key] ?? ""} maxLength={2048} placeholder={`https://www.${store.domain}/â€¦`}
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
              }}><Icon name="book" /> Ver ficha pÃºblica</Link>}
              {selectedBook && (
                <button className="primary-button admin-delete" type="button" disabled={busy !== null} onClick={removeBook}>
                  <Icon name="trash" /> Eliminar libro
                </button>
              )}
              <p role="status">{busy === "image" ? "Preparando la imagenâ€¦" : busy === "save" ? "Guardando el libroâ€¦" : busy === "delete" ? "Eliminando el libroâ€¦" : notice}</p>
            </div>
            {error && <p className="admin-error" role="alert">{error}</p>}
            {duplicate && <button className="text-action" type="button" disabled={busy !== null} onClick={() => openEditor(duplicate)}><Icon name="edit" /> Editar libro existente</button>}
          </form>}
        </div>
      )}
      {status === "ready" && (
        <div id="admin-section-genres" role="tabpanel" aria-labelledby="admin-tab-genres" hidden={section !== "genres"} tabIndex={0}>
          <form className="admin-panel" aria-labelledby="admin-genres" onSubmit={submitGenre}>
            <h2 id="admin-genres" ref={genresHeading} tabIndex={-1}>GÃ©neros</h2>
            <div className="admin-genres-grid">
              <fieldset className="admin-fields" disabled={genreBusy !== null}>
                <legend>GÃ©neros disponibles</legend>
                {genres.length === 0 ? <p className="admin-help">TodavÃ­a no hay gÃ©neros. Crea el primero.</p> : (
                  <ul className="admin-genre-list">
                    {genres.map((genre) => (
                      <li key={genre.id} className={genreDraft.originalId === genre.id ? "is-editing" : undefined}>
                        <button className="text-action" type="button" onClick={() => editGenre(genre)}>
                          <Icon name={genre.icon} /> {genre.name}
                        </button>
                        <button className="text-action admin-genre-delete" type="button" aria-label={`Eliminar el gÃ©nero ${genre.name}`}
                          onClick={() => void removeGenre(genre)}>
                          <Icon name="trash" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              <fieldset className="admin-fields" disabled={genreBusy !== null}>
                <legend>{genreDraft.originalId ? "Editar gÃ©nero" : "Nuevo gÃ©nero"}</legend>
                <label>Nombre<input value={genreDraft.name} maxLength={40} required onChange={(event) => setGenreDraft({ ...genreDraft, name: event.target.value })} /></label>
                <label>Identificador
                  <input value={genreDraft.id} maxLength={40} required={!genreDraft.originalId} disabled={!!genreDraft.originalId}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="admin-genre-id-help"
                    onChange={(event) => setGenreDraft({ ...genreDraft, id: event.target.value })} />
                </label>
                <p className="admin-help" id="admin-genre-id-help">MinÃºsculas, nÃºmeros y guiones. No se puede cambiar despuÃ©s de crear el gÃ©nero.</p>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-genre-icon">Icono</label>
                    <select id="admin-genre-icon" value={genreDraft.icon} onChange={(event) => setGenreDraft({ ...genreDraft, icon: event.target.value as GenreIcon })}>
                      {genreIcons.map((icon) => <option key={icon} value={icon}>{iconLabels[icon]}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-genre-tone">Color de la secciÃ³n</label>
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
                    <Icon name="check" /> {genreDraft.originalId ? "Guardar gÃ©nero" : "AÃ±adir gÃ©nero"}
                  </button>
                  <button className="text-action" type="button" disabled={genreBusy !== null} onClick={() => { setGenreDraft(emptyGenre()); setGenreError(""); setGenreNotice(""); }}>
                    <Icon name="close" /> Limpiar formulario
                  </button>
                  {genreDraft.originalId && (
                    <button className="primary-button admin-delete" type="button" disabled={genreBusy !== null} onClick={() => void removeGenre()}>
                      <Icon name="trash" /> Eliminar gÃ©nero
                    </button>
                  )}
                  <p role="status">{genreBusy === "save" ? "Guardando el gÃ©neroâ€¦" : genreBusy === "delete" ? "Eliminando el gÃ©neroâ€¦" : genreNotice}</p>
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
