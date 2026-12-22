import type { Metadata } from "next";
import { Footer } from "../../components/footer";
import { Header } from "../../components/header";
import { ReaderLibrary } from "../../components/reader-library";
import "./library.css";

export const metadata: Metadata = {
  title: "Mi biblioteca · INFINITY-CHAPTER",
  robots: { index: false, follow: false },
};

export default function LibraryPage() {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header onHomePage={false} onLibraryPage />
      <main id="contenido" className="shell library-main" tabIndex={-1}>
        <ReaderLibrary />
      </main>
      <Footer onHomePage={false} />
    </div>
  );
}
