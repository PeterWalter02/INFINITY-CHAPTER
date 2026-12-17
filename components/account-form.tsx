"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "../data/supabase-catalog";

export function AccountForm({ mode }: { mode: "login" | "register" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const registering = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (registering) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: new URL("/cuenta", window.location.origin).href },
        });
        if (error?.code === "weak_password") setError("Elige una contraseña más fuerte.");
        else if (error?.code === "over_email_send_rate_limit") setError("Se han enviado demasiados correos. Espera un poco y vuelve a intentarlo.");
        else if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
          setError("No se pudo completar el registro. Revisa los datos o inténtalo más tarde.");
        } else {
          form.reset();
          setNotice("Revisa tu correo. Si la dirección está disponible, recibirás un enlace para confirmar tu cuenta.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.code === "email_not_confirmed") setError("Confirma tu correo antes de iniciar sesión. Revisa también la carpeta de spam.");
        else if (error) setError("No se pudo iniciar sesión. Revisa el correo y la contraseña o inténtalo de nuevo más tarde.");
      }
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo en unos momentos.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Correo electrónico<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label>
          Contraseña
          <input name="password" type="password" autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 8 : undefined} aria-describedby={registering ? "register-password-help" : undefined} required />
        </label>
        {registering && <p className="account-help" id="register-password-help">Usa al menos ocho caracteres.</p>}
        <button className="primary-button" type="submit">
          {registering ? busy ? "Creando cuenta…" : "Crear cuenta" : busy ? "Iniciando sesión…" : "Iniciar sesión"}
        </button>
      </fieldset>
      {notice && <p className="account-message" role="status">{notice}</p>}
      {error && <p className="account-message account-error" role="alert">{error}</p>}
    </form>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    if (!supabase || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="text-action" type="button" disabled={busy} onClick={() => void signOut()}>
      {busy ? "Cerrando sesión…" : "Cerrar sesión"}
    </button>
    {failed && <p className="account-message account-error" role="alert">No se pudo cerrar la sesión. Inténtalo de nuevo.</p>}
  </>;
}
