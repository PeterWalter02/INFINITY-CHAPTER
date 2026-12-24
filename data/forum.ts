import { supabase } from "./supabase-catalog";

export const forumCategories = { lecturas: "Lecturas", recomendaciones: "Recomendaciones", general: "Conversación general" } as const;
export const forumReasons = { spam: "Spam o publicidad", conducta: "Conducta ofensiva", spoiler: "Spoiler sin aviso", otro: "Otro motivo" } as const;
export type ForumCategory = keyof typeof forumCategories;
export type ForumReason = keyof typeof forumReasons;
export type ReportStatus = "open" | "dismissed" | "hidden";
export type ReviewAction = "dismiss" | "hide" | "restore";

type Post = { id: string; author_name: string; body: string; spoiler: boolean; created_at: string };
export type Thread = Post & { title: string; category: ForumCategory; locked: boolean };
export type ThreadSummary = Omit<Thread, "body">;
export type Report = Pick<Post, "id" | "author_name" | "body" | "created_at"> & {
  thread_id: string; reply_id: string | null; title: string; reason: ForumReason; status: ReportStatus;
};

export const forumPageSize = 20;
const summaryFields = "id,author_name,title,category,locked,spoiler,created_at";
const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
export const formatForumDate = (date: string) => dateFormat.format(new Date(date));
export const forumThreadHref = (id: string) => `/comunidad/foro/${id}`;

function client() {
  if (!supabase) throw new Error("El foro no está disponible en este entorno.");
  return supabase;
}

function check(error: { code: string; message: string } | null) {
  if (!error) return;
  if (["PGRST205", "42P01", "PGRST202"].includes(error.code)) throw new Error("El foro aún no está activado en este entorno.");
  const messages: Record<string, string> = {
    forum_rate_limited: "Has enviado varias publicaciones o denuncias seguidas. Espera un poco antes de volver a intentarlo.",
    forum_thread_closed: "El hilo está cerrado o ya no está disponible.",
    forum_duplicate_report: "Ya has denunciado esta publicación.",
    forum_unavailable_post: "La publicación ya no está disponible.",
    forum_report_changed: "Esta denuncia ya ha cambiado. Recarga la bandeja.",
    forum_auth_required: "Inicia sesión para participar en el foro.",
    forum_moderator_required: "Necesitas permiso de moderación para hacer esto.",
  };
  throw new Error((Object.hasOwn(messages, error.message) ? messages[error.message] : undefined) ?? (error.code === "42501" ? "No tienes permiso para hacer esto. Comprueba tu sesión." :
    error.code === "23514" ? "Revisa la categoría y la longitud de los campos, sin contar espacios en blanco." : "No se pudo completar la operación. Vuelve a intentarlo."));
}

export async function listThreads(category: ForumCategory | "", page: number, signal: AbortSignal) {
  let query = client().from("forum_threads").select(summaryFields);
  if (category) query = query.eq("category", category);
  const offset = page * forumPageSize;
  const { data, error } = await query.order("created_at", { ascending: false }).order("id")
    .range(offset, offset + forumPageSize).abortSignal(signal);
  check(error);
  return (data ?? []) as ThreadSummary[];
}

export async function loadThread(id: string, page: number, signal: AbortSignal) {
  const db = client();
  const { data, error } = await db.from("forum_threads").select(`${summaryFields},body`).eq("id", id).abortSignal(signal).maybeSingle();
  check(error);
  if (!data) return null;
  const offset = page * forumPageSize;
  const replies = await db.from("forum_replies").select("id,author_name,body,spoiler,created_at").eq("thread_id", id)
    .order("created_at", { ascending: false }).order("id").range(offset, offset + forumPageSize).abortSignal(signal);
  check(replies.error);
  return { thread: data as Thread, replies: (replies.data ?? []) as Post[] };
}

export async function createThread(title: string, body: string, category: ForumCategory, spoiler: boolean): Promise<string> {
  const { data, error } = await client().rpc("forum_create_thread", { p_title: title, p_body: body, p_category: category, p_spoiler: spoiler });
  check(error);
  if (typeof data !== "string") throw new Error("No se pudo abrir el hilo publicado.");
  return data;
}

export async function replyToThread(id: string, body: string, spoiler: boolean) {
  const { error } = await client().rpc("forum_reply", { p_thread: id, p_body: body, p_spoiler: spoiler });
  check(error);
}

export async function reportPost(threadId: string, replyId: string | null, reason: ForumReason) {
  const { error } = await client().rpc("forum_report", { p_thread: threadId, p_reply: replyId, p_reason: reason });
  check(error);
}

export async function listReports(status: ReportStatus, page: number, signal: AbortSignal) {
  const { data, error } = await client().rpc("forum_report_queue", { p_status: status, p_offset: page * forumPageSize }).abortSignal(signal);
  check(error);
  return (data ?? []) as Report[];
}

export async function reviewReport(id: string, action: ReviewAction) {
  const { error } = await client().rpc("forum_review_report", { p_report: id, p_action: action });
  check(error);
}

export async function lockThread(id: string, locked: boolean) {
  const { error } = await client().rpc("forum_set_locked", { p_thread: id, p_locked: locked });
  check(error);
}
