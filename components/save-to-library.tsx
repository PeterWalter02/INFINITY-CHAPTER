"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLibraryEntry, readingShelves, saveBookToRead, type LibraryEntry } from "../data/reader-library";
import { supabase } from "../data/supabase-catalog";
import { AccountForm } from "./account-form";
import { useAuth } from "./auth-provider";
import { Icon } from "./icon";

function SaveAction({ bookId, userId }: { bookId: string; userId: string }) {
  const [entry, setEntry] = useState<LibraryEntry | null>();
  const [checking, setChecking] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getLibraryEntry(userId, bookId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setEntry(value);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo consultar tu biblioteca.");
    }).finally(() => {
      if (!controller.signal.aborted) setChecking(false);
    });
    return () => controller.abort();
  }, [userId, bookId, attempt]);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try { setEntry(await saveBookToRead(userId, bookId)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo guardar el libro."); }
    finally { setSaving(false); }
  }

  return (
    <div className="book-detail-library">
      {checking ? <p role="status">Comprobando tu biblioteca…</p> : entry ? (
        <>
          <p role="status"><Icon name="check" /> En tu biblioteca: <strong>{readingShelves[entry.status]}</strong></p>
          <Link className="text-action" href="/biblioteca">Ver mi biblioteca <Icon name="arrow" /></Link>
        </>
      ) : entry === null ? (
        <button type="button" className="primary-button" disabled={saving} onClick={() => void save()}>
          <Icon name="bookmark" /> {saving ? "Guardando…" : "Guardar en Para leer"}
        </button>
      ) : (
        <button type="button" className="text-action" onClick={() => {
          setError(""); setChecking(true); setAttempt((value) => value + 1);
        }}>Volver a consultar mi biblioteca</button>
      )}
      {error && <p className="account-message account-error" role="alert">{error}</p>}
    </div>
  );
}

export function SaveToLibrary({ bookId }: { bookId: string }) {
  const { session } = useAuth();
  if (!supabase || session === undefined) return null;
  if (!session) return (
    <details className="book-detail-library book-detail-library-login">
      <summary>Inicia sesión para guardar el libro</summary>
      <AccountForm mode="login" />
      <Link className="text-action" href="/cuenta?modo=registro">Crear una cuenta</Link>
    </details>
  );
  return <SaveAction key={`${session.user.id}:${bookId}`} userId={session.user.id} bookId={bookId} />;
}
