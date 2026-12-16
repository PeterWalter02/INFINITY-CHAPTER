"use client";

import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../data/supabase-catalog";
import { BookAdmin } from "./book-admin";
import { Icon } from "./icon";

export function CatalogAccess() {
  const [session, setSession] = useState<Session | null>();
  const [permission, setPermission] = useState<{ id: string; status: "editor" | "denied" | "unavailable" }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const controller = new AbortController();
    void supabase.rpc("can_edit_catalog").abortSignal(controller.signal).then(({ data, error }) => {
      if (!controller.signal.aborted) setPermission({ id: userId, status: error ? "unavailable" : data ? "editor" : "denied" });
    });
    return () => controller.abort();
  }, [userId]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !supabase) return;
    setBusy(true);
    setError("");
    setPermission(undefined);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setError("No se pudo iniciar sesión. Revisa el correo y la contraseña de tu cuenta de la web.");
      else setPassword("");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy || !supabase) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) setError("No se pudo cerrar la sesión. Inténtalo de nuevo.");
      else setPermission(undefined);
    } finally {
      setBusy(false);
    }
  }

  const access = permission?.id === userId ? permission?.status : undefined;

  return (
    <>
      <div className="admin-intro">
        <div>
          <p className="eyebrow section-kicker"><Icon name="edit" /> MESA DE EDICIÓN</p>
          <h1 className="section-title">Administración del catálogo</h1>
          <p>Añade libros a cada género y personaliza sus portadas.</p>
        </div>
        <Link className="text-action" href="/#destacados"><Icon name="left" /> Volver al catálogo</Link>
      </div>
      {!supabase ? <p className="admin-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : session === undefined ? <p className="admin-note" role="status">Comprobando la sesión…</p>
        : !session ? (
          <form className="admin-panel admin-login" aria-labelledby="admin-login" onSubmit={signIn}>
            <h2 id="admin-login">Iniciar sesión</h2>
            <fieldset className="admin-fields" disabled={busy}>
              <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <button className="primary-button" type="submit">{busy ? "Iniciando sesión…" : "Iniciar sesión"}</button>
            </fieldset>
          </form>
        ) : (
          <>
            <div className="admin-note admin-session">
              <span>{access === "editor" ? "Los cambios se guardan en el catálogo compartido." : "Sesión iniciada."}</span>
              <button className="text-action" type="button" disabled={busy} onClick={() => void signOut()}>Cerrar sesión</button>
            </div>
            {!access && <p role="status">Comprobando permisos…</p>}
            {access === "denied" && <p className="admin-error" role="alert">Esta cuenta no está autorizada para editar el catálogo.</p>}
            {access === "unavailable" && <p className="admin-error" role="alert">No se pudieron comprobar los permisos. Recarga la página para volver a intentarlo.</p>}
            {access === "editor" && <BookAdmin key={userId} />}
          </>
        )}
      {error && <p className="admin-error" role="alert">{error}</p>}
    </>
  );
}
