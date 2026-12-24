import { bookGenreIds, getGenre, prideGenreId, type CatalogBook, type Genre } from "../data/catalog";
import { promotedGenreStyle } from "../data/promoted-genres";
import { Icon } from "./icon";

export function BookGenres({ book, genres }: { book: CatalogBook; genres: readonly Genre[] }) {
  return (
    <ul className="book-genres" aria-label="Géneros" role="list">
      {bookGenreIds(book).map((id, index) => {
        const genre = getGenre(id, genres);
        const pride = id === prideGenreId;
        return (
          <li key={id} className={`book-detail-genre tone--${genre.tone}${pride ? " pride-surface pride-label" : ""}`} style={promotedGenreStyle(genre.tone)}>
            {index === 0 && <span className="sr-only">Género principal: </span>}
            <Icon name={pride ? "rainbow" : genre.icon} /> {genre.name}
          </li>
        );
      })}
    </ul>
  );
}
