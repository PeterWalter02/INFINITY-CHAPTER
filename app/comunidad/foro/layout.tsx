import type { ReactNode } from "react";
import { Footer } from "../../../components/footer";
import { Header } from "../../../components/header";
import "../community.css";
import "./forum.css";

export default function ForumLayout({ children }: { children: ReactNode }) {
  return <div className="home-edition">
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <Header onHomePage={false} onCommunityPage />
    <main id="contenido" className="shell community-main forum-main" tabIndex={-1}>{children}</main>
    <Footer onHomePage={false} />
  </div>;
}
