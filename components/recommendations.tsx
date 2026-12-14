import { books } from "../data/catalog";
import { recommendations } from "../data/home-editorial";
import { BookCover } from "./book-cover";
import { Icon } from "./icon";

export function Recommendations() {
  return (
    <section id="recomendaciones" className="shell content-section recommendations" aria-labelledby="recommendation-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow section-kicker"><Icon name="star" /> LA BRÚJULA LITERARIA</p>
          <h2 id="recommendation-heading" className="section-title">Recomendaciones de lectura</h2>
        </div>
        <p>Dos ideas de nuestro catálogo de prueba, según lo que te apetezca leer.</p>
      </div>
      <ul className="recommendation-grid">
        {recommendations.map((item) => {
          const book = books.find(({ id }) => id === item.bookId);
          if (!book) return null;
          return (
            <li key={item.bookId}>
              <article className={`recommendation-card tone--${item.tone}`}>
                <div className="recommendation-copy">
                  <p className="eyebrow recommendation-label">{item.number} <span /> {item.label}</p>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <p className="recommendation-book"><Icon name="book" /> <cite>{book.title}</cite></p>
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
