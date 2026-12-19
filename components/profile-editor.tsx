"use client";

import Image from "next/image";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "./auth-provider";
import { Icon } from "./icon";
import { avatarUrl, loadProfile, saveProfile, validateUsername, type UserProfile } from "../data/user-profile";
import { supabase } from "../data/supabase-catalog";
import { SignOutButton } from "./account-form";

const fallbackName = "Lector";

export function ProfileEditor() {
  const { session } = useAuth();
  const [profile, setProfile] = useState<UserProfile>({ username: null, avatarPath: null });
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!session || !supabase) return;
    const controller = new AbortController();
    void loadProfile(session).then((value) => {
      if (!controller.signal.aborted) {
        setProfile(value);
        setLoading(false);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("No se pudo cargar el perfil. Recarga la página para intentarlo de nuevo.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [session]);

  if (!session) return null;

  function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setNotice("Foto seleccionada. Guarda los cambios para conservarla.");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const avatar = form.elements.namedItem("avatar") as HTMLInputElement | null;
    const file = avatar?.files?.[0] ?? null;
    if (!session || busy) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const username = validateUsername(String(new FormData(form).get("username") ?? ""));
      const saved = await saveProfile(session, { username, avatarPath: profile.avatarPath }, file);
      setProfile(saved);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      if (avatar) avatar.value = "";
      setNotice("Perfil actualizado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el perfil.");
    } finally {
      setBusy(false);
    }
  }

  const image = preview ?? avatarUrl(profile.avatarPath);
  const initials = (profile.username ?? fallbackName).slice(0, 1).toUpperCase();

  return (
    <div className="profile-editor">
      <div className="profile-intro">
        <div className="profile-avatar" aria-hidden="true">
          {image ? <Image src={image} alt="" fill unoptimized sizes="104px" /> : <span>{initials}</span>}
        </div>
        <div>
          <p className="eyebrow">TU IDENTIDAD LECTORA</p>
          <h2 className="section-title">{profile.username ?? fallbackName}</h2>
          <p className="profile-email">{session.user.email}</p>
        </div>
      </div>
      <form className="profile-form" onSubmit={(event) => void submit(event)}>
        <fieldset disabled={busy || loading}>
          <label className="profile-field">
            Nombre de usuario
            <input name="username" key={profile.username ?? ""} type="text" minLength={3} maxLength={24} required
              defaultValue={profile.username ?? ""} placeholder="Tu nombre lector" autoComplete="nickname" />
            <small>De 3 a 24 caracteres. Letras, números, puntos, guiones y guiones bajos.</small>
          </label>
          <label className="profile-upload">
            <span><Icon name="user" /> Cambiar foto de perfil</span>
            <input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseAvatar} />
            <small>JPG, PNG o WebP de hasta 5 MB. Puedes elegir una foto o tomar una con la cámara.</small>
          </label>
          <div className="profile-actions">
            <button className="primary-button" type="submit">{busy ? "Guardando…" : "Guardar cambios"}</button>
            <SignOutButton />
          </div>
        </fieldset>
        {loading && <p className="account-message" role="status">Cargando tu perfil…</p>}
        {notice && <p className="account-message" role="status">{notice}</p>}
        {error && <p className="account-message account-error" role="alert">{error}</p>}
      </form>
    </div>
  );
}
