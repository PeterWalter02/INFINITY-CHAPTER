"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { openLibraryCover, requestBookLookup, type BookLookupResult } from "../data/book-lookup";
import { Icon } from "./icon";

export function AdminBookLookup({ token, disabled, onChoose }: {
  token?: string;
  disabled: boolean;
  onChoose: (book: BookLookupResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [results, setResults] = useState<BookLookupResult[]>();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || searching) return;
    setSearching(true);
    setResults(undefined);
    setError("");
    try {
      setResults(await requestBookLookup<BookLookupResult[]>(new URLSearchParams({ q: query.trim(), author: author.trim() }), token));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo completar la búsqueda.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <section className="admin-panel admin-lookup" aria-labelledby="admin-lookup-title">
      <h2 id="admin-lookup-title">Añadir por ISBN o título</h2>
      <p className="admin-lookup-intro">Busca en <a href="https://openlibrary.org/" target="_blank" rel="noreferrer">Open Library</a> y revisa los datos antes de guardar. También puedes pulsar «Nuevo libro» en la estantería.</p>
      <form onSubmit={search}>
        <fieldset className="admin-fields admin-lookup-fields" disabled={disabled || searching}>
          <label>ISBN o título<input type="search" value={query} minLength={2} maxLength={140} required placeholder="ISBN-10, ISBN-13 o título" onChange={(event) => setQuery(event.target.value)} /></label>
          <label>Autoría (opcional)<input type="search" value={author} maxLength={100} onChange={(event) => setAuthor(event.target.value)} /></label>
          <button type="submit" className="primary-button"><Icon name="search" /> Buscar en Open Library</button>
        </fieldset>
      </form>
      <p className="admin-lookup-status" role="status">{searching ? "Buscando en Open Library…" : results?.length === 0
        ? "No se encontraron libros. Prueba otra búsqueda o añade el libro a mano."
        : results ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"}` : ""}</p>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {!!results?.length && (
        <ul className="admin-lookup-results" role="list" aria-label="Resultados de Open Library">
          {results.map((book) => (
            <li key={book.workId} className="admin-lookup-result">
              <div className="admin-lookup-cover" aria-hidden="true">
                <Icon name="book" />
                {book.coverId && <Image src={openLibraryCover(book.coverId)} alt="" fill unoptimized onError={(event) => { event.currentTarget.hidden = true; }} />}
              </div>
              <div>
                <h3>{book.title}</h3>
                {book.author && <p>{book.author}</p>}
                {(book.publicationYear || book.firstPublished || book.publisher) && <p>{[
                  book.publicationYear ?? (book.firstPublished ? `Primera publicación: ${book.firstPublished}` : undefined), book.publisher,
                ].filter(Boolean).join(" · ")}</p>}
                {book.isbn && <p>ISBN: {book.isbn}</p>}
                <button className="text-action" type="button" disabled={disabled} aria-label={`Usar datos de ${book.title}`} onClick={() => onChoose(book)}>Usar estos datos</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
