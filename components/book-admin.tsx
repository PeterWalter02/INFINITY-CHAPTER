"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { coverTones, genres, getGenre, type CatalogBook, type GenreId } from "../data/catalog";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageSize = 5 * 1024 * 1024;

async function readCover(file: File): Promise<string> {
  if (!imageTypes.includes(file.type)) throw new Error("Elige una imagen JPG, PNG o WebP.");
  if (file.size > maxImageSize) throw new Error("La imagen no puede superar los 5 MB.");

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

function newBook(genre: GenreId | ""): CatalogBook {
  return { id: "", title: "", author: "", genre: genre || genres[0].id, tone: "forest" };
}

export function BookAdmin() {
  const { books, status, saveBook } = useCatalog();
  const [genreFilter, setGenreFilter] = useState<GenreId | "">("");
  const [draft, setDraft] = useState(() => newBook(""));
  const [rating, setRating] = useState("");
  const [busy, setBusy] = useState<"image" | "save" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listedBooks = books.filter((book) => !genreFilter || book.genre === genreFilter);

  function openEditor(book: CatalogBook) {
    setDraft(book);
    setRating(book.sampleRating?.toString() ?? "");
    setError("");
    setNotice("");
  }

  async function loadCover(file: File) {
    setError("");
    setNotice("");
    setBusy("image");
    try {
      const coverImage = await readCover(file);
      setDraft((current) => ({ ...current, coverImage }));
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
      const book = { ...draft, id: draft.id || crypto.randomUUID(), title, author, sampleRating: rating === "" ? undefined : Number(rating) };
      await saveBook(book);
      setDraft(book);
      if (genreFilter) setGenreFilter(book.genre);
      setNotice(`«${book.title}» se ha guardado en el catálogo local.`);
    } catch {
      setError("No se pudo guardar. Comprueba que el navegador permita guardar datos y tenga espacio disponible.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="admin-intro">
        <div>
          <p className="eyebrow section-kicker"><Icon name="edit" /> MESA DE EDICIÓN</p>
          <h1 className="section-title">Administración del catálogo</h1>
          <p>Añade libros a cada género y personaliza sus portadas.</p>
        </div>
        <Link className="text-action" href="/#destacados"><Icon name="left" /> Volver al catálogo</Link>
      </div>
      <p className="admin-local"><strong>Modo local.</strong> El panel no requiere iniciar sesión. Los cambios se guardan en este navegador.</p>
      {status === "loading" && <p role="status">Cargando el catálogo local…</p>}
      {status === "unavailable" && <p className="admin-error" role="alert">No se pudo abrir el catálogo local. Comprueba que el navegador permita guardar datos y recarga la página.</p>}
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
            <h2 id="admin-editor">{draft.id ? "Editar libro" : "Nuevo libro"}</h2>
            <div className="admin-editor-grid">
              <fieldset className="admin-fields" disabled={busy !== null}>
                <label>Título<input value={draft.title} maxLength={140} required onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                <label>Autoría<input value={draft.author} maxLength={100} required onChange={(event) => setDraft({ ...draft, author: event.target.value })} /></label>
                <div className="admin-field-row">
                  <div className="admin-field">
                    <label htmlFor="admin-book-genre">Género</label>
                    <select id="admin-book-genre" value={draft.genre} onChange={(event) => setDraft({ ...draft, genre: event.target.value as GenreId })}>
                      {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
                    </select>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="admin-book-tone">Color de la base</label>
                    <select id="admin-book-tone" value={draft.tone} onChange={(event) => setDraft({ ...draft, tone: event.target.value as CatalogBook["tone"] })}>
                      {Object.entries(coverTones).map(([tone, name]) => <option key={tone} value={tone}>{name}</option>)}
                    </select>
                  </div>
                </div>
                <label>
                  Puntuación de ejemplo (opcional)
                  <input type="number" min="0" max="5" step="0.1" value={rating} placeholder="De 0 a 5" onChange={(event) => setRating(event.target.value)} />
                </label>
                <label className="admin-checkbox">
                  <input type="checkbox" checked={!!draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} />
                  Mostrar en libros destacados
                </label>
                <div>
                  <label>
                    {draft.coverImage ? "Cambiar imagen de portada" : "Añadir imagen de portada"}
                    <input type="file" accept={imageTypes.join(",")} aria-describedby="admin-image-help" onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void loadCover(file);
                    }} />
                  </label>
                  <p className="admin-help" id="admin-image-help">JPG, PNG o WebP, hasta 5 MB. Se muestra completa dentro de la base.</p>
                  {draft.coverImage && (
                    <button className="text-action" type="button" onClick={() => {
                      setDraft({ ...draft, coverImage: undefined });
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
            <div className="admin-submit">
              <button className="primary-button" type="submit" disabled={busy !== null}><Icon name="check" /> Guardar libro</button>
              <p role="status">{busy === "image" ? "Preparando la imagen…" : busy === "save" ? "Guardando el libro…" : notice}</p>
            </div>
            {error && <p className="admin-error" role="alert">{error}</p>}
          </form>
        </div>
      )}
    </>
  );
}
