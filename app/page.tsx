import { CatalogExplorer } from "../components/catalog-explorer";
import { Footer } from "../components/footer";
import { Header } from "../components/header";
import { HeroCarousel } from "../components/hero-carousel";
import { Recommendations } from "../components/recommendations";
import { ReaderRecommendations } from "../components/reader-recommendations";

export default function Home() {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header />
      <main id="contenido" tabIndex={-1}>
        <HeroCarousel />
        <CatalogExplorer />
        <ReaderRecommendations />
        <Recommendations />
      </main>
      <Footer />
    </div>
  );
}
