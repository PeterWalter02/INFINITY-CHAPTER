"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { forumCategories, forumPageSize, loadThread, lockThread, replyToThread } from "../data/forum";
import { useAuth } from "./auth-provider";
import { ForumBody, ForumByline, ForumError, ForumLogin, ForumPager, ReportPost, forumError, useForumQuery } from "./forum-shared";

export function ForumThread({ id }: { id: string }) {
  const { session, access } = useAuth();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback((signal: AbortSignal) => loadThread(id, page, signal), [id, page]);
  const { state, refresh } = useForumQuery(load);

  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await replyToThread(id, String(values.get("body")), values.has("spoiler"));
      form.reset();
      setPage(0);
      setNotice("Respuesta publicada.");
      refresh();
    } catch (error) { setError(forumError(error)); }
    finally { setBusy(false); }
  }

  async function setLocked(locked: boolean) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try { await lockThread(id, locked); setNotice(locked ? "Hilo cerrado." : "Hilo reabierto."); refresh(); }
    catch (error) { setError(forumError(error)); }
    finally { setBusy(false); }
  }

  const result = "data" in state ? state.data : undefined;
  return <>
    <Link href="/comunidad/foro" className="text-action">← Volver al foro</Link>
    {notice && <p className="forum-byline" role="status">{notice}</p>}
    {error && <p className="forum-error" role="alert">{error}</p>}
    {"loading" in state && <p role="status">Cargando el hilo…</p>}
    {"error" in state && <ForumError message={state.error} refresh={refresh} />}
    {result === null && <h1 className="section-title">Este hilo ya no está disponible</h1>}
    {result && <>
      <article className="forum-panel forum-thread">
        <div className="forum-tags"><span>{forumCategories[result.thread.category]}</span>{result.thread.locked && <span>Cerrado</span>}</div>
        <h1 className="section-title">{result.thread.title}</h1>
        <ForumByline author={result.thread.author_name} date={result.thread.created_at} />
        <ForumBody body={result.thread.body} spoiler={result.thread.spoiler} />
        {session && <ReportPost key={session.user.id} thread={id} />}
        {access === "admin" && <button type="button" className="text-action" disabled={busy} onClick={() => void setLocked(!result.thread.locked)}>{result.thread.locked ? "Reabrir hilo" : "Cerrar hilo"}</button>}
      </article>
      <section aria-labelledby="foro-respuestas">
        <h2 className="community-section-title" id="foro-respuestas">Respuestas</h2>
        {result.thread.locked ? <p className="forum-byline">El hilo está cerrado a nuevas respuestas.</p> : session ?
          <form className="forum-panel forum-compose" onSubmit={reply}>
            <label>Tu respuesta<textarea name="body" rows={4} minLength={2} maxLength={2000} required /></label>
            <label className="forum-checkbox"><input type="checkbox" name="spoiler" /> Contiene spoilers</label>
            <button type="submit" className="primary-button" disabled={busy}>{busy ? "Guardando…" : "Publicar respuesta"}</button>
          </form> : session === null && <ForumLogin>para responder a este hilo.</ForumLogin>}
        {result.replies.length ? <ol className="forum-list">
          {result.replies.slice(0, forumPageSize).map((reply) => <li key={reply.id} className="forum-panel">
            <ForumByline author={reply.author_name} date={reply.created_at} />
            <ForumBody body={reply.body} spoiler={reply.spoiler} />
            {session && <ReportPost key={session.user.id} thread={id} reply={reply.id} />}
          </li>)}
        </ol> : <p className="forum-byline">Todavía no hay respuestas en esta página.</p>}
        <ForumPager page={page} items={result.replies.length} onPage={setPage} />
      </section>
    </>}
  </>;
}
