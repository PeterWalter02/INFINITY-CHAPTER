import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "../../components/footer";
import { Header } from "../../components/header";
import { Icon } from "../../components/icon";
import { bookHref, genres as defaultGenres, getGenre, type CatalogBook, type Genre } from "../../data/catalog";
import { editorialReleases, formatReleaseDate } from "../../data/editorial-releases";
import { promotedGenreStyle } from "../../data/promoted-genres";
import { listGenres, listReleaseBooks } from "../../data/supabase-catalog";
import { ReleaseCover } from "./release-cover";
import "./releases.css";

export const metadata: Metadata = {
  title: "Novedades editoriales · INFINITY-CHAPTER",
  description: "Descubre lanzamientos recientes en español de distintos géneros, con su fecha de publicación y enlaces a sus fichas de libro.",
};

const monthFormat = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

export const dynamic = "force-dynamic";

type ReleaseCardData = Pick<CatalogBook, "id" | "title" | "author" | "genre" | "subgenre" | "coverImage"> & { releaseDate: string };

async function loadReleases(): Promise<{ releases: ReleaseCardData[]; genres: readonly Genre[] }> {
  const books = await listReleaseBooks(new Date().toISOString().slice(0, 10));
  if (!books) {
    return { releases: editorialReleases.map((release) => ({ ...release, releaseDate: release.publishedOn })), genres: defaultGenres };
  }
  const genres = books.length ? await listGenres(AbortSignal.timeout(6000)) : defaultGenres;
  return { releases: books.flatMap((book) => book.releaseDate ? [{ ...book, releaseDate: book.releaseDate }] : []), genres };
}

function monthLabel(month: string) {
  const label = monthFormat.format(new Date(`${month}-01`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function ReleaseCard({ release, genres }: { release: ReleaseCardData; genres: readonly Genre[] }) {
  const genre = getGenre(release.genre, genres);
  return (
    <article className={`release-card tone--${genre.tone}`} style={promotedGenreStyle(genre.tone)}>
      <ReleaseCover bookId={release.id} initialCover={release.coverImage} icon={genre.icon} />
      <div className="release-card-body">
        <p className="release-card-genre">{genre.name}{release.subgenre && <span> · {release.subgenre}</span>}</p>
        <h3>{release.title}</h3>
        <p className="release-card-author">{release.author}</p>
        <time dateTime={release.releaseDate}>{formatReleaseDate(release.releaseDate)}</time>
        <Link className="release-link" href={bookHref(release.id)} aria-label={`Ver ficha de ${release.title}`}>
          Ver ficha <Icon name="arrow" />
        </Link>
      </div>
    </article>
  );
}

export default async function ReleasesPage() {
  const selection = await loadReleases().catch(() => null);
  const releases = selection?.releases ?? [];
  const genres = selection?.genres ?? defaultGenres;
  const releasesByMonth = Object.entries(Object.groupBy(
    releases.toSorted((a, b) => b.releaseDate.localeCompare(a.releaseDate)),
    (release) => release.releaseDate.slice(0, 7),
  ));
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header onHomePage={false} onReleasesPage />
      <main id="contenido" className="shell releases-main" tabIndex={-1}>
        <header className="releases-intro">
          <div>
            <p className="eyebrow section-kicker"><Icon name="sparkles" /> RECIÉN PUBLICADOS</p>
            <h1>Novedades <em>editoriales</em></h1>
            <p className="releases-description">De la fantasía a la divulgación: descubre libros publicados recientemente en español y encuentra tu próxima lectura.</p>
          </div>
          {selection && <p className="releases-stamp"><strong>{releases.length}</strong><span>libros seleccionados</span></p>}
        </header>

        {releasesByMonth.length > 0 ? <nav className="releases-months" aria-label="Meses de publicación">
          <ul>
            {releasesByMonth.map(([month]) => (
              <li key={month}><a href={`#publicados-${month}`}>{monthLabel(month)}</a></li>
            ))}
          </ul>
        </nav> : <p className="releases-note">{selection ? "Todavía no hay novedades en esta selección." : "No se pudieron cargar las novedades. Vuelve a intentarlo en unos instantes."}</p>}

        {releasesByMonth.map(([month, releases]) => (
          <section className="releases-month" key={month} aria-labelledby={`publicados-${month}`}>
            <h2 id={`publicados-${month}`} className="section-title" tabIndex={-1}>{monthLabel(month)}</h2>
            <ul className="releases-grid">
              {releases?.map((release) => <li key={release.id}><ReleaseCard release={release} genres={genres} /></li>)}
            </ul>
          </section>
        ))}
        <p className="releases-note">Las fechas corresponden a ediciones publicadas en España.</p>
      </main>
      <Footer onHomePage={false} />
    </div>
  );
}
