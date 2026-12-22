"use client";

import Link from "next/link";
import { supabase } from "../data/supabase-catalog";
import { AccountForm } from "./account-form";
import { useAuth } from "./auth-provider";
import { ProfileEditor } from "./profile-editor";

export function ReaderAccount({ mode }: { mode: "login" | "register" }) {
  const { session, access } = useAuth();
  const registering = mode === "register";

  return (
    <section className="account-panel" aria-labelledby="account-heading">
      <p className="eyebrow section-kicker">TU ESPACIO LECTOR</p>
      <h1 className="section-title" id="account-heading">{session ? "Mi cuenta" : registering ? "Crea tu cuenta" : "Entra en tu cuenta"}</h1>
      {!supabase ? <p className="account-message account-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : session === undefined ? <p className="account-message" role="status">Comprobando la sesión…</p>
        : session ? (
          <>
            <ProfileEditor key={session.user.id} />
            <div className="account-details">
              <Link className="text-action" href="/biblioteca">Abrir mi biblioteca</Link>
              {access === "admin" && <p>Cuenta administradora · <Link className="text-action" href="/admin">Abrir el catálogo de administración</Link></p>}
              {access === "reader" && <p>Cuenta lectora</p>}
              {access === "unavailable" && <p role="status">No se pudieron comprobar los permisos. Recarga para volver a intentarlo.</p>}
            </div>
          </>
        ) : (
          <>
            <AccountForm key={mode} mode={mode} />
            {!registering && <p className="account-help"><Link className="text-action" href="/cuenta?modo=recuperar">¿Olvidaste tu contraseña?</Link></p>}
            <p className="account-help">
              {registering ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? "}
              <Link className="text-action" href={registering ? "/cuenta" : "/cuenta?modo=registro"}>
                {registering ? "Iniciar sesión" : "Crear una cuenta"}
              </Link>
            </p>
          </>
        )}
    </section>
  );
}
