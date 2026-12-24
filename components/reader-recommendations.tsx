"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { bookHref, getGenre, type CatalogBook } from "../data/catalog";
import { listRecommendations, type ReaderRecommendation } from "../data/recommendations";
import { supabase } from "../data/supabase-catalog";
import { useAuth } from "./auth-provider";
import { BookCover } from "./book-cover";
import { useCatalog } from "./catalog-provider";
import { Icon } from "./icon";

function reasonLabel(recommendation: ReaderRecommendation, booksById: Map<string, CatalogBook>) {
  if (recommendation.reason === "similar") return "A lectoras y lectores con gustos parecidos les encantó";
  if (recommendation.reason === "affinity") {
    const liked = recommendation.reasonBookId ? booksById.get(recommendation.reasonBookId) : undefined;
    return liked ? `Porque te gustó «${liked.title}»` : "Por su género o autoría";
  }
  return "Entre las lecturas mejor valoradas del catálogo";
}

function ForYou({ onRefresh }: { onRefresh: () => void }) {
  const { books, genres, status, refresh } = useCatalog();
  const [items, setItems] = useState<ReaderRecommendation[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void listRecommendations(controller.signal).then((value) => {
      if (!controller.signal.aborted) setItems(value);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudieron cargar tus recomendaciones.");
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") onRefresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [onRefresh]);

  const byId = new Map(books.map((book) => [book.id, book]));
  const visible = (items ?? []).flatMap((item) => {
    const book = byId.get(item.bookId);
    return book ? [{ item, book }] : [];
  });

  return (
    <section id="recomendado-para-ti" className="shell content-section recommendations" aria-labelledby="for-you-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow section-kicker"><Icon name="sparkles" /> SEGÚN TUS LECTURAS</p>
          <h2 id="for-you-heading" className="section-title">Recomendado para ti</h2>
        </div>
        <button className="text-action" type="button" onClick={onRefresh}>
          Actualizar <Icon name="orbit" />
        </button>
      </div>
      {error ? (
        <div className="empty-results">
          <p role="alert">{error}</p>
          <button className="text-action" type="button" onClick={onRefresh}>Reintentar</button>
        </div>
      ) : status === "unavailable" ? (
        <div className="empty-results">
          <p role="alert">No se pudieron cargar las portadas del catálogo.</p>
          <button className="text-action" type="button" onClick={refresh}>Reintentar</button>
        </div>
      ) : !items || status === "loading" ? (
        <p role="status">Cargando tus recomendaciones…</p>
      ) : visible.length > 0 ? (
        <ul className="book-grid">
          {visible.map(({ item, book }) => (
            <li key={item.bookId}>
              <article className="book-card">
                <Link className="book-card-link" href={bookHref(book.id)}>
                  <BookCover book={book} />
                  <div className="book-meta"><span className="book-genre">{getGenre(book.genre, genres).name}</span></div>
                  <h3>{book.title}</h3>
                  <p className="book-author">{book.author}</p>
                </Link>
                <p className="for-you-reason"><Icon name="sparkles" /> {reasonLabel(item, byId)}</p>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-results">
          <Icon name="sparkles" />
          <h3>Aún no hay recomendaciones para ti</h3>
          <p>Puntúa los libros que ya has leído para descubrir lecturas a tu medida.</p>
        </div>
      )}
    </section>
  );
}

export function ReaderRecommendations() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [attempt, setAttempt] = useState(0);
  const onRefresh = useCallback(() => setAttempt((value) => value + 1), []);
  if (!userId || !supabase) return null;
  return <ForYou key={`${userId}:${attempt}`} onRefresh={onRefresh} />;
}
