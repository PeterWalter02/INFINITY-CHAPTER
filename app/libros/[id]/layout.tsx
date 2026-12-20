import type { ReactNode } from "react";
import { Footer } from "../../../components/footer";
import { Header } from "../../../components/header";
import "./book-detail.css";

export default function BookLayout({ children }: { children: ReactNode }) {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header onHomePage={false} />
      <main id="contenido" className="shell book-detail" tabIndex={-1}>{children}</main>
      <Footer onHomePage={false} />
    </div>
  );
}
