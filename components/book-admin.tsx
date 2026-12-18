"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { bookHref, coverTones, genreIcons, genreTones, getGenre, readingStoreKeys, readingStores, type CatalogBook, type CoverTone, type Genre, type GenreIcon, type GenreTone } from "../data/catalog";
import { coverExtension, coverExtensions, maxCoverSize } from "../data/supabase-catalog";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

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
  poetico: "Poético",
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
};

async function readCover(file: File): Promise<string> {
  if (!coverExtension(file.type)) throw new Error("Elige una imagen JPG, PNG o WebP.");
  if (file.size > maxCoverSize) throw new Error("La imagen no puede superar los 5 MB.");

  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  } catch {
    throw new Error("No se pudo abrir la imagen. Prueba con otro archivo.");
  }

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

export function BookAdmin({ initialBookId }: { initialBookId?: string }) {
  const { books, genres, status, refresh, saveBook, deleteBook, saveGenre, deleteGenre } = useCatalog();
  const [genreFilter, setGenreFilter] = useState("");
  const [editedDraft, setDraft] = useState<CatalogBook>();
  const [editedRating, setRating] = useState<string>();
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"image" | "save" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [genreDraft, setGenreDraft] = useState(emptyGenre);
  const [genreBusy, setGenreBusy] = useState<"save" | "delete" | null>(null);
  const [genreError, setGenreError] = useState("");
  const [genreNotice, setGenreNotice] = useState("");
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const genresHeading = useRef<HTMLHeadingElement>(null);
  const focusedEditor = useRef(false);
  const requestedBook = books.find((book) => book.id === initialBookId);
  const missingBook = !!initialBookId && !requestedBook && !editedDraft;
  const draft = editedDraft ?? requestedBook ?? newBook(genreFilter, genres);
  const rating = editedRating ?? draft.rating?.toString() ?? "";
  const listedBooks = books.filter((book) => !genreFilter || book.genre === genreFilter);
  const selectedBook = books.find((book) => book.id === draft.id);

  useEffect(() => {
    if (status !== "ready" || !requestedBook || focusedEditor.current) return;
    editorHeading.current?.focus();
    focusedEditor.current = true;
  }, [status, requestedBook]);

  function openEditor(book: CatalogBook) {
    setDraft(book);
    setRating(book.rating?.toString() ?? "");
    setCoverFile(null);
    setError("");
    setNotice("");
  }

  async function loadCover(file: File) {
    setError("");
    setNotice("");
    setBusy("image");
    try {
      const coverImage = await readCover(file);
      setDraft((current) => ({ ...(current ?? draft), coverImage }));
      setCoverFile(file);
      setNotice("Imagen lista para previsualizar. Guarda el libro para aplicar el cambio.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo leer el archivo de portada.");
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    const title = draft.title.trim();
    const author = draft.author.trim();
    if (!title || !author) {
      setError("Completa el título y la autoría del libro.");
      return;
    }

    setBusy("save");
    try {
      const book = await saveBook({ ...draft, title, author, rating: rating === "" ? undefined : Number(rating) }, coverFile);
      setDraft(book);
      setRating(book.rating?.toString() ?? "");
      setCoverFile(null);
      if (genreFilter) setGenreFilter(book.genre);
      setNotice(`«${book.title}» se ha guardado en el catálogo compartido.`);
    } catch (reason) {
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
      openEditor(newBook(genreFilter, genres));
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
      if (draft.genre === originalId) openEditor(newBook("", genres.filter((genre) => genre.id !== originalId)));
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
      {status === "ready" && missingBook && <p className="admin-error" role="alert">El libro del enlace ya no está en el catálogo. Puedes elegir otro en la estantería.</p>}
      {status === "ready" && (
        <div className="admin-workspace">
          <section className="admin-panel" aria-labelledby="admin-library">
            <h2 id="admin-library">La estantería</h2>
            <fieldset className="admin-fields" disabled={busy !== null}>
              <div className="admin-field">
                <label htmlFor="admin-genre-filter">Filtrar por género</label>
                <select id="admin-genre-filter" value={genreFilter} onChange={(event) => {
                  const genre = event.target.value;
                  setGenreFilter(genre);
                  openEditor(newBook(genre, genres));
                }}>
                  <option value="">Todos los géneros</option>
                  {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="admin-book-selector">Libro para editar</label>
                <select id="admin-book-selector" value={draft.id} onChange={(event) => {
                  openEditor(books.find((book) => book.id === event.target.value) ?? newBook(genreFilter, genres));
                }} disabled={listedBooks.length === 0}>
                  <option value="">{listedBooks.length ? "Elige un libro" : "No hay libros en este género"}</option>
                  {listedBooks.map((book) => <option key={book.id} value={book.id}>{book.title} — {book.author}</option>)}
                </select>
              </div>
              <button className="primary-button" type="button" onClick={() => openEditor(newBook(genreFilter, genres))}>
                <Icon name="plus" /> Nuevo libro
              </button>
            </fieldset>
          </section>

          <form className="admin-panel" aria-labelledby="admin-editor" onSubmit={submit}>
            <h2 id="admin-editor" ref={editorHeading} tabIndex={-1}>{draft.id ? "Editar libro" : "Nuevo libro"}</h2>
            <div className="admin-editor-grid">
              <fieldset className="admin-fields" disabled={busy !== null}>
                <label>Título<input value={draft.title} maxLength={140} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                <label>Autoría<input value={draft.author} maxLength={100} required onChange={(event) => setDraft({ ...draft, author: event.target.value })} /></label>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-book-genre">Género</label>
                    <select id="admin-book-genre" value={draft.genre} onChange={(event) => {
                      const genre = getGenre(event.target.value, genres);
                      setDraft({
                        ...draft,
                        genre: genre.id,
                        tone: draft.id ? draft.tone : genre.defaultCoverTone,
                      });
                    }}>
                      {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-book-tone">Color de la base</label>
                    <select id="admin-book-tone" value={draft.tone} aria-describedby={draft.id ? undefined : "admin-tone-help"} onChange={(event) => setDraft({ ...draft, tone: event.target.value as CoverTone })}>
                      {Object.entries(coverTones).map(([tone, name]) => <option key={tone} value={tone}>{name}</option>)}
                    </select>
                    {!draft.id && <p className="admin-help" id="admin-tone-help">Se propone según el género. Puedes cambiarlo.</p>}
                  </div>
                </div>
                <label>Sinopsis <textarea rows={5} maxLength={2500} value={draft.synopsis ?? ""} onChange={(event) => setDraft({ ...draft, synopsis: event.target.value })} /></label>
                <label>Puntuación (opcional)
                  <input type="number" min="1" max="5" step="0.01" value={rating} placeholder="De 1 a 5" onChange={(event) => setRating(event.target.value)} />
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
                      setError("");
                      setNotice("Se mostrará la portada ilustrada al guardar.");
                    }}><Icon name="close" /> Quitar imagen</button>
                  )}
                </div>
              </fieldset>
              <figure className="admin-preview">
                <figcaption className="eyebrow">Vista previa de portada</figcaption>
                <BookCover book={{ ...draft, title: draft.title.trim() || "Título del libro", author: draft.author.trim() || "Autoría" }} />
                <p>{getGenre(draft.genre, genres).name} · {coverTones[draft.tone]}</p>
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
              {selectedBook && <Link className="text-action" href={bookHref(selectedBook.id)}><Icon name="book" /> Ver ficha pública</Link>}
              {selectedBook && (
                <button className="primary-button admin-delete" type="button" disabled={busy !== null} onClick={removeBook}>
                  <Icon name="trash" /> Eliminar libro
                </button>
              )}
              <p role="status">{busy === "image" ? "Preparando la imagen…" : busy === "save" ? "Guardando el libro…" : busy === "delete" ? "Eliminando el libro…" : notice}</p>
            </div>
            {error && <p className="admin-error" role="alert">{error}</p>}
          </form>

          <form className="admin-panel admin-genres-panel" aria-labelledby="admin-genres" onSubmit={submitGenre}>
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
                      {genreIcons.map((icon) => <option key={icon} value={icon}>{iconLabels[icon]}</option>)}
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
    </>
  );
}
