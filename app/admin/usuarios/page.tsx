import type { Metadata } from "next";
import { AdminUsers } from "../../../components/admin-users";
import { Header } from "../../../components/header";
import "../admin.css";

export const metadata: Metadata = {
  title: "Administración de usuarios · INFINITY-CHAPTER",
  robots: { index: false, follow: false },
};

export default function AdminUsersPage() {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header isAdmin />
      <main id="contenido" className="shell admin-main" tabIndex={-1}>
        <AdminUsers />
      </main>
    </div>
  );
}
