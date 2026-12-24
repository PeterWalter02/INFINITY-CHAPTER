import { supabase } from "./supabase-catalog";

export type RecommendationReason = "similar" | "affinity" | "popular";
export type ReaderRecommendation = {
  bookId: string;
  score: number;
  reason: RecommendationReason;
  reasonBookId: string | null;
};

const reasons: readonly RecommendationReason[] = ["similar", "affinity", "popular"];
type RecommendationRow = {
  book_id: string;
  score: number;
  reason: string;
  reason_book_id: string | null;
};

export async function listRecommendations(signal: AbortSignal): Promise<ReaderRecommendation[]> {
  if (!supabase) throw new Error("La conexión con Supabase todavía no está configurada.");
  const { data, error } = await supabase.rpc("recommend_books_for_reader", { p_limit: 8 }).abortSignal(signal);
  if (error?.code === "PGRST202") throw new Error("Las recomendaciones todavía no están habilitadas en Supabase.");
  if (error) throw new Error("No se pudieron cargar tus recomendaciones. Inténtalo de nuevo.");
  return (data ?? []).flatMap((row: RecommendationRow) => {
    if (typeof row?.book_id !== "string" || !reasons.includes(row.reason as RecommendationReason)) return [];
    return [{
      bookId: row.book_id,
      score: typeof row.score === "number" ? row.score : 0,
      reason: row.reason as RecommendationReason,
      reasonBookId: typeof row.reason_book_id === "string" ? row.reason_book_id : null,
    }];
  });
}
