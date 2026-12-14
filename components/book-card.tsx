import { getGenre, type DemoBook } from "../data/catalog";
import { BookCover } from "./book-cover";
import { Icon } from "./icon";

const ratingFormat = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1 });

export function BookCard({ book }: { book: DemoBook }) {
  const genre = getGenre(book.genre);
  const rating = ratingFormat.format(book.sampleRating);

  return (
    <article className="book-card">
      <BookCover book={book} />
      <div className="book-meta">
        <span className="book-genre">{genre.name}</span>
        <span className="book-rating" title="Puntuación de ejemplo"><Icon name="star" />
          <span className="sr-only">Puntuación de ejemplo: </span>{rating}<span className="sr-only"> de 5</span>
        </span>
      </div>
      <h3>{book.title}</h3>
      <p className="book-author">{book.author}</p>
    </article>
  );
}
