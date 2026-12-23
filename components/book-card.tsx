import Link from "next/link";
import { bookHref, getGenre, ratingFormat, type CatalogBook, type Genre } from "../data/catalog";
import { BookCover } from "./book-cover";
import { Icon } from "./icon";

export function BookCard({ book, genres }: { book: CatalogBook; genres?: readonly Genre[] }) {
  const genre = getGenre(book.genre, genres);

  return (
    <article className="book-card">
      <Link className="book-card-link" href={bookHref(book.id)}>
        <BookCover book={book} />
        <div className="book-meta">
          <span className="book-genre">{genre.name}{book.subgenre && ` · ${book.subgenre}`}</span>
          {book.rating !== undefined && (
            <span className="book-rating"><Icon name="star" />
              <span className="sr-only">Puntuación: </span>{ratingFormat.format(book.rating)}<span className="sr-only"> de 5</span>
            </span>
          )}
        </div>
        <h3>{book.title}</h3>
        <p className="book-author">{book.author}</p>
      </Link>
    </article>
  );
}
