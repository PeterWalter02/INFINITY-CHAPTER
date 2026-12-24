"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { forumPageSize, forumReasons, forumThreadHref, listReports, reviewReport, type ReportStatus, type ReviewAction } from "../data/forum";
import { useAuth } from "./auth-provider";
import { ForumByline, ForumError, ForumLogin, ForumPager, forumError, useForumQuery } from "./forum-shared";

export function ForumModeration() {
  const { session, access } = useAuth();
  const [status, setStatus] = useState<ReportStatus>("open");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const userId = session?.user.id;
  const load = useCallback((signal: AbortSignal) => userId ? listReports(status, page, signal) : Promise.resolve([]), [status, page, userId]);
  const { state, refresh } = useForumQuery(load, !!session && access === "admin");

  async function review(id: string, action: ReviewAction) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await reviewReport(id, action);
      setNotice(action === "hide" ? "Publicación ocultada." : action === "restore" ? "Publicación restaurada." : "Denuncia descartada.");
      refresh();
    } catch (error) { setError(forumError(error)); }
    finally { setBusy(false); }
  }

  return <>
    <Link href="/comunidad/foro" className="text-action">← Volver al foro</Link>
    <div className="community-intro">
      <h1 className="section-title">Moderación del foro</h1>
      <p>Revisa las denuncias de hilos y respuestas. Ocultar un hilo retira también sus respuestas de la vista pública.</p>
    </div>
    {session === null ? <ForumLogin>para acceder a moderación.</ForumLogin> : session === undefined || access === "checking" ? <p role="status">Comprobando permisos…</p> : access !== "admin" ?
      <ForumError message="Esta bandeja requiere permisos de moderación." /> : <>
        <div className="forum-heading">
          <h2 className="community-section-title">Bandeja de denuncias</h2>
          <label>Estado<select value={status} disabled={busy} onChange={(event) => { setStatus(event.target.value as ReportStatus); setPage(0); setNotice(""); setError(""); }}>
            <option value="open">Pendientes</option><option value="hidden">Publicaciones ocultadas</option><option value="dismissed">Archivadas</option>
          </select></label>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="forum-error" role="alert">{error}</p>}
        {"loading" in state && <p role="status">Cargando denuncias…</p>}
        {"error" in state && <ForumError message={state.error} refresh={refresh} />}
        {"data" in state && <>
          {state.data.length ? <ul className="forum-list">
            {state.data.slice(0, forumPageSize).map((report) => <li className="forum-panel" key={report.id}>
              <p className="forum-tags"><span>{report.reply_id ? "Respuesta" : "Hilo"}</span><span>{forumReasons[report.reason]}</span></p>
              <h3 className="forum-card-title">{report.title}</h3>
              <ForumByline author={`Publicación de ${report.author_name} · Denunciada el`} date={report.created_at} />
              <details className="forum-spoiler"><summary>Revisar contenido denunciado</summary><p className="forum-body">{report.body}</p></details>
              <div className="forum-actions">
                {status !== "hidden" && <Link className="text-action" href={forumThreadHref(report.thread_id)}>Abrir hilo</Link>}
                {status === "open" && <>
                  <button type="button" className="text-action" disabled={busy} onClick={() => void review(report.id, "dismiss")}>Descartar denuncia</button>
                  <button type="button" className="primary-button" disabled={busy} onClick={() => void review(report.id, "hide")}>Ocultar publicación</button>
                </>}
                {status === "hidden" && <button type="button" className="primary-button" disabled={busy} onClick={() => void review(report.id, "restore")}>Restaurar publicación</button>}
              </div>
            </li>)}
          </ul> : <p className="forum-panel">No hay denuncias en esta página.</p>}
          <ForumPager page={page} items={state.data.length} onPage={setPage} />
        </>}
      </>}
  </>;
}
