import type { Metadata } from "next";
import { BookAdmin } from "../../components/book-admin";
import { Header } from "../../components/header";
import "./admin.css";

export const metadata: Metadata = {
  title: "Administración del catálogo · INFINITY-CHAPTER",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header isAdmin />
      <main id="contenido" className="shell admin-main" tabIndex={-1}>
        <BookAdmin />
      </main>
    </div>
  );
}
