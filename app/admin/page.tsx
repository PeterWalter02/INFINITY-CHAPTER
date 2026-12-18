import type { Metadata } from "next";
import { CatalogAccess } from "../../components/catalog-access";
import { Header } from "../../components/header";
import "./admin.css";

export const metadata: Metadata = {
  title: "Administración del catálogo · INFINITY-CHAPTER",
  robots: { index: false, follow: false },
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ libro?: string | string[] }> }) {
  const { libro } = await searchParams;
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header isAdmin />
      <main id="contenido" className="shell admin-main" tabIndex={-1}>
        <CatalogAccess initialBookId={typeof libro === "string" && libro ? libro : undefined} />
      </main>
    </div>
  );
}
