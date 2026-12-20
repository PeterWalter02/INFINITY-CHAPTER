"use client";

import { recommendations } from "../data/home-editorial";
import Link from "next/link";
import { bookHref, hasBookGenre, prideGenreId } from "../data/catalog";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

export function Recommendations() {
  const { books, status } = useCatalog();
  const items = recommendations.flatMap((item) => {
    const book = books.find(({ editorialKey }) => editorialKey === item.bookId);
    return book ? [{ item, book }] : [];
  });
  if (status !== "ready" || items.length === 0) return null;
  return (
    <section id="recomendaciones" className="shell content-section recommendations" aria-labelledby="recommendation-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow section-kicker"><Icon name="star" /> LA BRÚJULA LITERARIA</p>
          <h2 id="recommendation-heading" className="section-title">Recomendaciones de lectura</h2>
        </div>
        <p>Dos lecturas de nuestro catálogo, según lo que te apetezca leer.</p>
      </div>
      <ul className="recommendation-grid">
        {items.map(({ item, book }) => {
          const pride = hasBookGenre(book, prideGenreId);
          return (
            <li key={item.bookId}>
              <article className={`recommendation-card tone--${item.tone}${pride ? " pride-surface" : ""}`}>
                <div className="recommendation-copy">
                  <p className="eyebrow recommendation-label">{item.number} <span /> {item.label}</p>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <Link className="recommendation-book" href={bookHref(book.id)}><Icon name={pride ? "rainbow" : "book"} /> <cite>{book.title}</cite></Link>
                </div>
                <div className="recommendation-cover"><BookCover book={book} /></div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
