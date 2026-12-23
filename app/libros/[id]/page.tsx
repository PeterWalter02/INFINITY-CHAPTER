import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { BookCover } from "../../../components/book-cover";
import { BookGenres } from "../../../components/book-genres";
import { EditBookLink } from "../../../components/edit-book-link";
import { Icon } from "../../../components/icon";
import { SaveToLibrary } from "../../../components/save-to-library";
import { bookGenreIds, bookGoodreadsLink, bookHref, genres as catalogGenres, getGenre, httpsUrl, ratingFormat, readingStoreKeys, readingStores, readingUrl, type CatalogBook } from "../../../data/catalog";
import { editorialReleases, formatReleaseDate, type EditorialRelease } from "../../../data/editorial-releases";
import { findGenres, findPublicBook, findReleaseBookId } from "../../../data/supabase-catalog";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };
const loadBook = cache(async (id: string) => {
  try {
    const book = await findPublicBook(id);
    const genres = book ? await findGenres(bookGenreIds(book)) : [];
    return { book, genres };
  } catch {
    return { unavailable: true };
  }
});

function EditorialBookDetail({ release }: { release: EditorialRelease }) {
  const book: CatalogBook = { ...release, tone: getGenre(release.genre).defaultCoverTone };
  return (
    <>
      <div className="book-detail-actions">
        <Link href="/novedades" className="text-action"><Icon name="left" /> Volver a Novedades</Link>
      </div>
      <article className="book-detail-grid">
        <div className="book-detail-cover"><BookCover book={book} /></div>
        <div className="book-detail-copy">
          <BookGenres book={book} genres={catalogGenres} />
          {release.subgenre && <p className="book-detail-edition">Subgénero: {release.subgenre}</p>}
          <h1 className="section-title">{release.title}</h1>
          <p className="book-detail-author">{release.author}</p>
          <p className="book-detail-edition">Fecha de publicación: <time dateTime={release.publishedOn}>{formatReleaseDate(release.publishedOn)}</time></p>
          <section className="book-detail-section" aria-labelledby="synopsis-heading">
            <h2 id="synopsis-heading">Sinopsis</h2>
            <p className="book-detail-synopsis">{release.synopsis}</p>
          </section>
        </div>
      </article>
    </>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const release = editorialReleases.find((item) => item.id === id);
  if (release) return { title: `${release.title} · INFINITY-CHAPTER`, description: release.synopsis };
  const { book } = await loadBook(id);
  return book ? { title: `${book.title} · INFINITY-CHAPTER`, description: book.synopsis ?? `${book.title}, de ${book.author}.` }
    : { title: "Ficha de libro · INFINITY-CHAPTER", robots: { index: false, follow: true } };
}

export default async function BookPage({ params }: Props) {
  const { id } = await params;
  const release = editorialReleases.find((item) => item.id === id);
  if (release) {
    const bookId = await findReleaseBookId(release.id, release.isbn);
    if (bookId === null) notFound();
    if (bookId) redirect(bookHref(bookId));
    return <EditorialBookDetail release={release} />;
  }
  const { book, genres, unavailable } = await loadBook(id);
  if (unavailable) {
    return (
      <section className="book-detail-message">
        <h1 className="section-title">La ficha no está disponible ahora</h1>
        <p>Vuelve a intentarlo en unos instantes.</p>
        <a className="text-action" href={bookHref(encodeURIComponent(id))}>Reintentar</a>
      </section>
    );
  }
  if (!book) notFound();
  const editionDetails = [
    !book.releaseDate && book.publicationYear !== undefined ? `Publicado en ${book.publicationYear}` : undefined,
    book.publisher ? `Editorial: ${book.publisher}` : undefined,
    book.pageCount !== undefined ? `${book.pageCount.toLocaleString("es-ES")} ${book.pageCount === 1 ? "página" : "páginas"}` : undefined,
  ].filter(Boolean).join(" · ");
  const score = book.rating;
  const source = book.ratingSourceUrl ? httpsUrl(book.ratingSourceUrl) : undefined;
  const sourceDomain = source?.hostname.replace(/^www\./, "");
  const sourceName = sourceDomain === "goodreads.com" ? "Goodreads" : sourceDomain === "openlibrary.org" ? "Open Library" : sourceDomain;
  const links = readingStoreKeys.flatMap((key) => {
    const url = key === "goodreads" ? bookGoodreadsLink(book) : readingUrl(key, book.readingLinks?.[key] ?? "");
    return url ? [{ key, url, ...readingStores[key] }] : [];
  });
  return (
    <>
      <div className="book-detail-actions">
        <Link href={book.releaseDate ? "/novedades" : "/#destacados"} className="text-action"><Icon name="left" /> {book.releaseDate ? "Volver a Novedades" : "Volver al catálogo"}</Link>
        <EditBookLink bookId={book.id} />
      </div>
      <article className="book-detail-grid">
        <div className="book-detail-cover"><BookCover book={book} /></div>
        <div className="book-detail-copy">
          <BookGenres book={book} genres={genres} />
          {book.subgenre && <p className="book-detail-edition">Subgénero: {book.subgenre}</p>}
          <h1 className="section-title">{book.title}</h1>
          <p className="book-detail-author">{book.author}</p>
          {book.releaseDate && <p className="book-detail-edition">Fecha de publicación: <time dateTime={book.releaseDate}>{formatReleaseDate(book.releaseDate)}</time></p>}
          {editionDetails && <p className="book-detail-edition">{editionDetails}</p>}
          {score !== undefined || source ? (
            <div className="book-detail-rating">
              {score !== undefined && (
                <>
                  <span className="book-stars" aria-hidden="true">
                    {Array.from({ length: 5 }, (_, i) => (
                      <span key={i} className="book-star">
                        <Icon name="star" />
                        <span className="book-star-fill" style={{ width: `${Math.min(1, Math.max(0, score - i)) * 100}%` }}><Icon name="star" /></span>
                      </span>
                    ))}
                  </span>
                  <strong><span className="sr-only">Puntuación: </span>{ratingFormat.format(score)} de 5</strong>
                </>
              )}
              {source ? (
                <a className="book-rating-source" href={source.href} target="_blank" rel="noopener noreferrer">
                  {score === undefined ? "Ver valoraciones en " : "Fuente: "}{sourceName}
                  <Icon name="northEast" /><span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              ) : <span className="book-rating-source">Valoración editorial</span>}
            </div>
          ) : <p className="book-detail-muted">Sin puntuación todavía</p>}
          <SaveToLibrary bookId={book.id} />
          <section className="book-detail-section" aria-labelledby="synopsis-heading">
            <h2 id="synopsis-heading">Sinopsis</h2>
            <p className="book-detail-synopsis">{book.synopsis || "Todavía no hay una sinopsis disponible."}</p>
          </section>
          {!book.releaseDate && <section className="book-detail-section" aria-labelledby="reading-heading">
            <h2 id="reading-heading">Dónde leer</h2>
            {links.length ? (
              <ul className="book-reading-list">
                {links.map(({ key, url, name, format, searchPath }) => (
                  <li key={key}>
                    <a href={url.href} target="_blank" rel="noopener noreferrer">
                      <span><strong>{name}</strong><small>{format} · {url.pathname.toLowerCase() === searchPath.toLowerCase() ? "Buscar edición" : "Ver opción"}</small></span>
                      <Icon name="northEast" /><span className="sr-only"> (se abre en otra pestaña)</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : <p className="book-detail-muted">Todavía no hay enlaces de lectura para este libro.</p>}
          </section>}
        </div>
      </article>
    </>
  );
}
