"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { createThread, forumCategories, forumPageSize, forumThreadHref, listThreads, type ForumCategory } from "../data/forum";
import { useAuth } from "./auth-provider";
import { ForumByline, ForumError, ForumLogin, ForumPager, forumError, useForumQuery } from "./forum-shared";
import { Icon } from "./icon";

function ThreadForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      const id = await createThread(String(values.get("title")), String(values.get("body")), values.get("category") as ForumCategory, values.has("spoiler"));
      router.push(forumThreadHref(id));
    } catch (error) {
      setError(forumError(error));
      setBusy(false);
    }
  }

  return <details className="forum-panel forum-compose">
    <summary>Abrir un hilo</summary>
    <form onSubmit={submit}>
      <label>Título<input name="title" minLength={5} maxLength={120} required aria-describedby="foro-titulo-ayuda" /></label>
      <p className="forum-byline" id="foro-titulo-ayuda">Escribe un título sin spoilers. Tu nombre de usuario será visible junto al hilo.</p>
      <label>Categoría<select name="category">{Object.entries(forumCategories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Mensaje<textarea name="body" rows={5} minLength={10} maxLength={4000} required /></label>
      <label className="forum-checkbox"><input type="checkbox" name="spoiler" /> El mensaje contiene spoilers</label>
      <button className="primary-button" type="submit" disabled={busy}>{busy ? "Publicando…" : "Publicar hilo"}</button>
      {error && <p className="forum-error" role="alert">{error}</p>}
    </form>
  </details>;
}

export function ForumIndex() {
  const { session, access } = useAuth();
  const [category, setCategory] = useState<ForumCategory | "">("");
  const [page, setPage] = useState(0);
  const load = useCallback((signal: AbortSignal) => listThreads(category, page, signal), [category, page]);
  const { state, refresh } = useForumQuery(load);
  return <>
    <div className="community-intro">
      <p className="eyebrow section-kicker"><Icon name="community" /> COMUNIDAD LECTORA</p>
      <h1 className="section-title">Foro de lectores</h1>
      <p>Abre una conversación, recomienda una lectura o comparte qué te dejó ese último capítulo.</p>
    </div>
    <div className="forum-actions"><Link className="text-action" href="/comunidad#community-rules-title">Normas de convivencia</Link>
      {access === "admin" && <Link className="text-action" href="/comunidad/foro/moderacion">Bandeja de moderación</Link>}
    </div>
    {"data" in state && (session ? <ThreadForm /> : session === null && <ForumLogin>para abrir hilos y responder.</ForumLogin>)}
    <div className="forum-heading">
      <h2 className="community-section-title">Conversaciones</h2>
      <label>Filtrar por categoría<select value={category} onChange={(event) => { setCategory(event.target.value as ForumCategory | ""); setPage(0); }}>
        <option value="">Todas</option>
        {Object.entries(forumCategories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
    </div>
    {"loading" in state && <p role="status">Cargando conversaciones…</p>}
    {"error" in state && <ForumError message={state.error} refresh={refresh} />}
    {"data" in state && <>
      {state.data.length ? <ul className="forum-list">
        {state.data.slice(0, forumPageSize).map((thread) => <li className="forum-panel" key={thread.id}>
          <div className="forum-tags"><span>{forumCategories[thread.category]}</span>{thread.spoiler && <span>Spoilers</span>}{thread.locked && <span>Cerrado</span>}</div>
          <h3 className="forum-card-title"><Link href={forumThreadHref(thread.id)}>{thread.title}</Link></h3>
          <ForumByline author={thread.author_name} date={thread.created_at} />
        </li>)}
      </ul> : <p className="forum-panel">No hay conversaciones en esta página.</p>}
      <ForumPager page={page} items={state.data.length} onPage={setPage} />
    </>}
  </>;
}
