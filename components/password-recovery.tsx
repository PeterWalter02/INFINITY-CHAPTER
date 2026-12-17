"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "../data/supabase-catalog";
import { useAuth } from "./auth-provider";

type Recovery = { step: "email" } | { step: "code"; email: string } | { step: "password"; userId: string } | { step: "done" };

const titles = {
  email: "Recupera tu contraseña",
  code: "Introduce el código",
  password: "Elige una nueva contraseña",
  done: "Contraseña actualizada",
};

export function PasswordRecovery() {
  const { session } = useAuth();
  const [recovery, setRecovery] = useState<Recovery>({ step: "email" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { step } = recovery;
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const sessionChanged = recovery.step === "password" && session !== undefined && session?.user.id !== recovery.userId;

  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || sessionChanged) return;
    const values = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      switch (recovery.step) {
        case "email": {
          const email = String(values.get("email") ?? "").trim();
          const { error } = await supabase.auth.resetPasswordForEmail(email);
          if (error && error.code !== "user_not_found") setError("No se pudo solicitar el código. Espera un poco y vuelve a intentarlo.");
          else setRecovery({ step: "code", email });
          break;
        }
        case "code": {
          const token = String(values.get("code") ?? "").trim();
          const { data, error } = await supabase.auth.verifyOtp({ email: recovery.email, token, type: "recovery" });
          if (error || !data.session) setError("No se pudo verificar el código. Comprueba que sea correcto o solicita uno nuevo.");
          else setRecovery({ step: "password", userId: data.session.user.id });
          break;
        }
        case "password": {
          if (session?.user.id !== recovery.userId) return;
          const password = String(values.get("password") ?? "");
          if (password !== values.get("confirmation")) {
            setError("Las contraseñas no coinciden.");
            break;
          }
          const { error } = await supabase.auth.updateUser({ password });
          if (error?.code === "weak_password") setError("Elige una contraseña más fuerte.");
          else if (error?.code === "same_password") setError("Elige una contraseña distinta de la anterior.");
          else if (error) setError("No se pudo cambiar la contraseña. Inténtalo de nuevo o solicita otro código.");
          else setRecovery({ step: "done" });
          break;
        }
      }
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo en unos momentos.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setError("");
    setRecovery({ step: "email" });
  }

  return (
    <section className="account-panel" aria-labelledby="account-heading">
      <p className="eyebrow section-kicker">TU ESPACIO LECTOR</p>
      <h1 className="section-title" id="account-heading" ref={heading} tabIndex={-1}>{titles[step]}</h1>
      {!supabase ? <p className="account-message account-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : step === "done" ? <p className="account-message" role="status">Tu nueva contraseña ya está guardada.</p>
        : <form className="account-form" onSubmit={submit} key={step}>
          <fieldset disabled={busy || sessionChanged || (step === "password" && session === undefined)}>
            {step === "email" && <>
              <label>Correo electrónico<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
              <button className="primary-button" type="submit">{busy ? "Enviando…" : "Enviar código"}</button>
            </>}
            {recovery.step === "code" && <>
              <p className="account-help" id="recovery-code-help" role="status">Si existe una cuenta con {recovery.email}, recibirás un código de seis dígitos. Revisa también la carpeta de spam.</p>
              <label>Código de recuperación<input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} aria-describedby="recovery-code-help" required /></label>
              <button className="primary-button" type="submit">{busy ? "Verificando…" : "Verificar código"}</button>
            </>}
            {step === "password" && <>
              <label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} aria-describedby="recovery-password-help" required /></label>
              <p className="account-help" id="recovery-password-help">Usa al menos ocho caracteres.</p>
              <label>Repite la contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength={8} required /></label>
              <button className="primary-button" type="submit">{busy ? "Guardando…" : "Guardar contraseña"}</button>
            </>}
          </fieldset>
          {sessionChanged && <p className="account-message account-error" role="alert">La sesión de recuperación ya no está disponible. Solicita un código nuevo.</p>}
          {error && <p className="account-message account-error" role="alert">{error}</p>}
          {(step === "code" || step === "password") && <button className="text-action" type="button" disabled={busy} onClick={restart}>Solicitar otro código</button>}
        </form>}
      <Link className="text-action" href="/cuenta">{step === "done" ? "Ir a mi cuenta" : "Volver a la cuenta"}</Link>
    </section>
  );
}
