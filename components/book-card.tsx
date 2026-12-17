import { getGenre, type CatalogBook } from "../data/catalog";
import { BookCover } from "./book-cover";
import { Icon } from "./icon";

const ratingFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1 });

export function BookCard({ book }: { book: CatalogBook }) {
  const genre = getGenre(book.genre);

  return (
    <article className="book-card">
      <BookCover book={book} />
      <div className="book-meta">
        <span className="book-genre">{genre.name}</span>
        {book.sampleRating !== undefined && (
          <span className="book-rating" title="Puntuación de ejemplo"><Icon name="star" />
            <span className="sr-only">Puntuación de ejemplo: </span>{ratingFormat.format(book.sampleRating)}<span className="sr-only"> de 5</span>
          </span>
        )}
      </div>
      <h3>{book.title}</h3>
      <p className="book-author">{book.author}</p>
    </article>
  );
}
