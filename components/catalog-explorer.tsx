"use client";

import { useRef, useState, type FormEvent } from "react";
import { getGenre } from "../data/catalog";
import { BookCard } from "./book-card";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function CatalogExplorer() {
  const { books, genres, status, refresh } = useCatalog();
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const [allBooks, setAllBooks] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const filtering = terms.length > 0 || genre !== null;
  const visibleBooks = books.filter((book) => {
    if (!filtering && !allBooks) return book.featured;
    if (genre && book.genre !== genre) return false;
    const text = normalize(`${book.title} ${book.author}`);
    return terms.every((term) => text.includes(term));
  });
  const resultLabel = `${visibleBooks.length} ${visibleBooks.length === 1 ? "libro" : "libros"}`;

  function showResults(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!filtering) setAllBooks(true);
    heading.current?.focus();
  }

  function clearFilters() {
    heading.current?.focus({ preventScroll: true });
    setQuery("");
    setGenre(null);
    setAllBooks(false);
  }

  return (
    <>
      <section className="search-band" aria-labelledby="search-heading">
        <div className="shell search-strip">
          <div>
            <p className="eyebrow section-kicker"><Icon name="search" /> EL PUNTO DE PARTIDA</p>
            <h2 id="search-heading" className="section-title">Encuentra tu próxima lectura</h2>
          </div>
          <form className="search-form" role="search" aria-labelledby="search-heading" onSubmit={showResults}>
            <div className="search-field">
              <Icon name="search" />
              <label className="sr-only" htmlFor="buscar-libros">Título o autoría</label>
              <input id="buscar-libros" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Título o autoría…" autoComplete="off" />
              <button type="submit" className="search-submit">Buscar <Icon name="arrow" /></button>
            </div>
            {terms.length > 0 && status === "ready" && <p className="search-feedback">{resultLabel} en el catálogo. <a href="#destacados">Ir a resultados</a></p>}
          </form>
        </div>
      </section>

      <section id="generos" className="shell content-section genre-section" aria-labelledby="genre-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow section-kicker"><Icon name="sparkles" /> EXPLORA EL ATLAS</p>
            <h2 id="genre-heading" className="section-title">Un género para cada ánimo</h2>
          </div>
          <p>Vuelve a tu género favorito o dale una oportunidad a algo distinto.</p>
        </div>
        <ul className="genre-grid">
          {genres.map((item) => (
            <li key={item.id}>
              <button type="button" className={`genre-tile tone--${item.tone}`}
                aria-pressed={genre === item.id} aria-controls="destacados" onClick={() => setGenre(genre === item.id ? null : item.id)}>
                <Icon name={item.icon} className="genre-icon" />
                <span>{item.name}</span>
                <Icon name={genre === item.id ? "check" : "northEast"} className="genre-arrow" />
              </button>
            </li>
          ))}
        </ul>
        {genre && <p className="genre-feedback">Filtro: <strong>{getGenre(genre, genres).name}</strong>{status === "ready" && <> · <a href="#destacados">Ver {resultLabel}</a></>}</p>}
      </section>

      <section id="destacados" className="shell content-section featured-section" aria-labelledby="book-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow section-kicker"><Icon name="book" /> LA ESTANTERÍA</p>
            <h2 id="book-heading" ref={heading} className="section-title" tabIndex={-1}>
              {filtering ? "Resultados de exploración" : allBooks ? "Catálogo" : "Libros destacados"}
            </h2>
          </div>
          {filtering ? (
            <button className="text-action" type="button" onClick={clearFilters}>Limpiar filtros <Icon name="close" /></button>
          ) : (
            <button className="text-action" type="button" onClick={() => setAllBooks(!allBooks)}>
              {allBooks ? "Volver a destacados" : "Ver todo el catálogo"} <Icon name={allBooks ? "left" : "arrow"} />
            </button>
          )}
        </div>
        {status === "loading" && <p role="status">Cargando el catálogo…</p>}
        {status === "unavailable" && <div className="empty-results">
          <p role="alert">No se pudo cargar el catálogo.</p>
          <button className="text-action" type="button" onClick={refresh}>Reintentar</button>
        </div>}
        {status === "ready" && <>
          <p className="sr-only" role="status">{filtering || allBooks ? `${resultLabel}${genre ? ` en ${getGenre(genre, genres).name}` : ""}.` : "Mostrando los libros destacados."}</p>
          {visibleBooks.length > 0 ? <ul className="book-grid">{visibleBooks.map((book) => <li key={book.id}><BookCard book={book} genres={genres} /></li>)}</ul> : (
          <div className="empty-results">
            <Icon name="search" />
            <h3>{filtering ? "No encontramos libros con esos filtros" : allBooks ? "Todavía no hay libros en el catálogo" : "Todavía no hay libros destacados"}</h3>
            {filtering && <p>Prueba con otro título, otra autoría o desactiva el filtro de género.</p>}
          </div>
          )}
        </>}
      </section>
    </>
  );
}
