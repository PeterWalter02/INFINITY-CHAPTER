"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { formatForumDate, forumPageSize, forumReasons, reportPost, type ForumReason } from "../data/forum";

export function forumError(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}

type QueryState<T> = { data: T } | { error: string } | { loading: true };

export function useForumQuery<T>(load: (signal: AbortSignal) => Promise<T>, enabled = true) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ load: typeof load; version: number; state: QueryState<T> }>();
  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
    void load(signal).then(
      (data) => { if (!request.signal.aborted) setResult({ load, version, state: { data } }); },
      (error) => { if (!request.signal.aborted) setResult({ load, version, state: { error: forumError(error) } }); },
    );
    return () => request.abort();
  }, [enabled, load, version]);
  const state: QueryState<T> = enabled && result?.version === version && result.load === load ? result.state : { loading: true };
  return { state, refresh: () => setVersion((value) => value + 1) };
}

export function ForumError({ message, refresh }: { message: string; refresh?: () => void }) {
  return <div className="forum-panel"><p role="alert" className="forum-error">{message}</p>
    {refresh && <button className="text-action" type="button" onClick={refresh}>Reintentar</button>}
  </div>;
}

export function ForumByline({ author, date }: { author: string; date: string }) {
  return <p className="forum-byline">{author} · <time dateTime={date}>{formatForumDate(date)}</time></p>;
}

export function ForumBody({ body, spoiler }: { body: string; spoiler: boolean }) {
  return spoiler ? <details className="forum-spoiler"><summary>Contiene spoilers · Mostrar contenido</summary><p className="forum-body">{body}</p></details>
    : <p className="forum-body">{body}</p>;
}

export function ForumLogin({ children }: { children: string }) {
  return <p className="forum-panel"><Link className="text-action" href="/cuenta">Inicia sesión</Link> {children}</p>;
}

export function ForumPager({ page, items, onPage }: { page: number; items: number; onPage: (page: number) => void }) {
  if (!page && items <= forumPageSize) return null;
  return <nav className="forum-actions forum-pagination" aria-label="Páginas de resultados">
    <button className="text-action" type="button" disabled={page === 0} onClick={() => onPage(page - 1)}>Anterior</button>
    <span>Página {page + 1}</span>
    <button className="text-action" type="button" disabled={items <= forumPageSize} onClick={() => onPage(page + 1)}>Siguiente</button>
  </nav>;
}

export function ReportPost({ thread, reply = null }: { thread: string; reply?: string | null }) {
  const [reason, setReason] = useState<ForumReason>("spam");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try { await reportPost(thread, reply, reason); setSent(true); }
    catch (error) { setError(forumError(error)); }
    finally { setBusy(false); }
  }

  if (sent) return <p className="forum-byline" role="status">Denuncia enviada a moderación.</p>;
  return <details className="forum-report">
    <summary>Denunciar {reply ? "respuesta" : "hilo"}</summary>
    <form className="forum-actions" onSubmit={submit}>
      <label>Motivo<select value={reason} onChange={(event) => setReason(event.target.value as ForumReason)}>
        {Object.entries(forumReasons).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></label>
      <button className="primary-button" type="submit" disabled={busy}>Enviar denuncia</button>
      {error && <p className="forum-error" role="alert">{error}</p>}
    </form>
  </details>;
}
