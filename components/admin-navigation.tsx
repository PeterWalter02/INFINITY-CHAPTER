import Link from "next/link";

export function AdminNavigation({ current }: { current: "catalog" | "users" }) {
  return (
    <nav className="admin-section-tabs admin-navigation" aria-label="Secciones de administración">
      <Link className="text-action admin-section-tab" href="/admin" aria-current={current === "catalog" ? "page" : undefined}>Catálogo</Link>
      <Link className="text-action admin-section-tab" href="/admin/usuarios" aria-current={current === "users" ? "page" : undefined}>Usuarios</Link>
    </nav>
  );
}
