"use client";

import Link from "next/link";
import { supabase } from "../data/supabase-catalog";
import { AccountForm, SignOutButton } from "./account-form";
import { AdminNavigation } from "./admin-navigation";
import { useAuth } from "./auth-provider";
import { BookAdmin } from "./book-admin";
import { Icon } from "./icon";

export function CatalogAccess({ initialBookId }: { initialBookId?: string }) {
  const { session, access } = useAuth();

  return (
    <>
      <div className="admin-intro">
        <div>
          <p className="eyebrow section-kicker"><Icon name="edit" /> MESA DE EDICIÓN</p>
          <h1 className="section-title">Administración del catálogo</h1>
          <p>Añade y edita los libros y géneros del catálogo.</p>
        </div>
        <Link className="text-action" href="/#destacados"><Icon name="left" /> Volver al catálogo</Link>
      </div>
      {!supabase ? <p className="admin-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : session === undefined ? <p className="admin-note" role="status">Comprobando la sesión…</p>
        : !session ? (
          <section className="admin-panel admin-login" aria-labelledby="admin-login">
            <h2 id="admin-login">Iniciar sesión</h2>
            <AccountForm mode="login" />
          </section>
        ) : (
          <>
            <div className="admin-note admin-session">
              <span>{access === "admin" ? "Los cambios se guardan en el catálogo compartido." : "Sesión iniciada."}</span>
              <SignOutButton />
            </div>
            {access === "checking" && <p role="status">Comprobando permisos…</p>}
            {access === "reader" && <p className="admin-error" role="alert">Esta cuenta no está autorizada para editar el catálogo.</p>}
            {access === "unavailable" && <p className="admin-error" role="alert">No se pudieron comprobar los permisos. Recarga la página para volver a intentarlo.</p>}
            {access === "admin" && <>
              <AdminNavigation current="catalog" />
              <BookAdmin key={`${session.user.id}:${initialBookId ?? ""}`} initialBookId={initialBookId} />
            </>}
          </>
        )}
    </>
  );
}
