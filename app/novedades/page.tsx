import type { Metadata } from "next";
import { Footer } from "../../components/footer";
import { Header } from "../../components/header";
import { Icon } from "../../components/icon";
import { editorialReleases, releaseGenres, type EditorialRelease } from "../../data/editorial-releases";
import "./releases.css";

export const metadata: Metadata = {
  title: "Novedades editoriales · INFINITY-CHAPTER",
  description: "Descubre lanzamientos recientes en español de distintos géneros, con su fecha de publicación y enlaces a las fichas originales.",
};

const monthFormat = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const releasesByMonth = Object.entries(Object.groupBy(
  editorialReleases.toSorted((a, b) => b.publishedOn.localeCompare(a.publishedOn)),
  (release) => release.publishedOn.slice(0, 7),
));

function monthLabel(month: string) {
  const label = monthFormat.format(new Date(`${month}-01`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function ReleaseCard({ release }: { release: EditorialRelease }) {
  const genre = releaseGenres[release.genre];
  return (
    <article className={`release-card tone--${genre.tone}`}>
      <div className="release-card-mark" aria-hidden="true"><Icon name={genre.icon} /></div>
      <div className="release-card-body">
        <p className="release-card-genre">{genre.label}</p>
        <h3>{release.title}</h3>
        <p className="release-card-author">{release.author}</p>
        <time dateTime={release.publishedOn}>{dateFormat.format(new Date(release.publishedOn))}</time>
        <a className="release-source" href={release.source.url} aria-label={`Ver ficha de ${release.title} en ${release.source.name}`}>
          Ver ficha <Icon name="northEast" />
        </a>
      </div>
    </article>
  );
}

export default function ReleasesPage() {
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
          <p className="releases-stamp"><strong>{editorialReleases.length}</strong><span>libros seleccionados</span></p>
        </header>

        {releasesByMonth.length > 0 ? <nav className="releases-months" aria-label="Meses de publicación">
          <ul>
            {releasesByMonth.map(([month]) => (
              <li key={month}><a href={`#publicados-${month}`}>{monthLabel(month)}</a></li>
            ))}
          </ul>
        </nav> : <p className="releases-note">Todavía no hay novedades en esta selección.</p>}

        {releasesByMonth.map(([month, releases]) => (
          <section className="releases-month" key={month} aria-labelledby={`publicados-${month}`}>
            <h2 id={`publicados-${month}`} className="section-title" tabIndex={-1}>{monthLabel(month)}</h2>
            <ul className="releases-grid">
              {releases?.map((release) => <li key={release.source.url}><ReleaseCard release={release} /></li>)}
            </ul>
          </section>
        ))}
        <p className="releases-note">Las fechas corresponden a ediciones publicadas en España. Cada ficha enlaza a la fuente donde se comprobó su lanzamiento.</p>
      </main>
      <Footer onHomePage={false} />
    </div>
  );
}
