import { createClient } from "@supabase/supabase-js";
import { checkAdminRequest } from "../../../../data/admin-request";
import { createSupabaseBackfillPersistence, runCoverBackfill } from "../../../../data/cover-backfill";

export const maxDuration = 120;

export async function POST(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  const bookId = new URL(request.url).searchParams.get("bookId");
  if (!bookId || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(bookId)) {
    return Response.json({ error: "El identificador del libro no es válido." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({ error: "Falta configurar Supabase." }, { status: 503 });

  try {
    // Las escrituras pasan por las políticas de Supabase con la sesión del administrador.
    const db = createClient(url, key, {
      accessToken: async () => request.headers.get("authorization")!.slice("Bearer ".length),
    });
    const { results: [result] } = await runCoverBackfill(
      { bookId, limit: 1, dryRun: false }, { persistence: createSupabaseBackfillPersistence(db) },
    );
    if (result?.status === "updated") {
      return Response.json({ status: result.status, coverPath: result.coverPath, coverImage: result.publicUrl });
    }
    if (result?.status === "not-found" || result?.status === "error") {
      return Response.json({ status: result.status, reason: result.reason ?? "No se pudo completar la búsqueda de este libro." });
    }
    return Response.json({ status: "skipped-existing" });
  } catch {
    return Response.json({ error: "No se pudo consultar el libro. Inténtalo de nuevo." }, { status: 502 });
  }
}
