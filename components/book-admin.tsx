"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { bookHref, coverTones, genres, getGenre, readingStoreKeys, readingStores, type CatalogBook, type GenreId } from "../data/catalog";
import { coverExtension, coverExtensions, maxCoverSize } from "../data/supabase-catalog";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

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

function newBook(genreId: GenreId | ""): CatalogBook {
  const genre = getGenre(genreId || genres[0].id);
  return { id: "", title: "", author: "", genre: genre.id, tone: genre.defaultCoverTone };
}

export function BookAdmin({ initialBookId }: { initialBookId?: string }) {
  const { books, status, refresh, saveBook, deleteBook } = useCatalog();
  const [genreFilter, setGenreFilter] = useState<GenreId | "">("");
  const [editedDraft, setDraft] = useState<CatalogBook>();
  const [editedRating, setRating] = useState<string>();
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"image" | "save" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const focusedEditor = useRef(false);
  const requestedBook = books.find((book) => book.id === initialBookId);
  const missingBook = !!initialBookId && !requestedBook && !editedDraft;
  const draft = editedDraft ?? requestedBook ?? newBook(genreFilter);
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
      openEditor(newBook(genreFilter));
      setNotice(`«${title}» se ha eliminado del catálogo compartido.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo eliminar el libro.");
    } finally {
      setBusy(null);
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
                  const genre = event.target.value as GenreId | "";
                  setGenreFilter(genre);
                  openEditor(newBook(genre));
                }}>
                  <option value="">Todos los géneros</option>
                  {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="admin-book-selector">Libro para editar</label>
                <select id="admin-book-selector" value={draft.id} onChange={(event) => {
                  openEditor(books.find((book) => book.id === event.target.value) ?? newBook(genreFilter));
                }} disabled={listedBooks.length === 0}>
                  <option value="">{listedBooks.length ? "Elige un libro" : "No hay libros en este género"}</option>
                  {listedBooks.map((book) => <option key={book.id} value={book.id}>{book.title} — {book.author}</option>)}
                </select>
              </div>
              <button className="primary-button" type="button" onClick={() => openEditor(newBook(genreFilter))}>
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
                      const genre = getGenre(event.target.value as GenreId);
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
                    <select id="admin-book-tone" value={draft.tone} aria-describedby={draft.id ? undefined : "admin-tone-help"} onChange={(event) => setDraft({ ...draft, tone: event.target.value as CatalogBook["tone"] })}>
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
                <p>{getGenre(draft.genre).name} · {coverTones[draft.tone]}</p>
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
        </div>
      )}
    </>
  );
}
