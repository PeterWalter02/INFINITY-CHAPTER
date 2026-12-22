"use client";

import { useState, type FormEvent } from "react";
import { saveLibraryReview, validateReview, type LibraryEntry } from "../data/reader-library";
import { Icon } from "./icon";

const stars = [1, 2, 3, 4, 5] as const;

export function BookReviewEditor({ userId, entry, title, onSaved }: {
  userId: string;
  entry: LibraryEntry;
  title: string;
  onSaved: (entry: LibraryEntry) => void;
}) {
  const [rating, setRating] = useState<number | null>(entry.rating);
  const [review, setReview] = useState(entry.review ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [syncedEntry, setSyncedEntry] = useState(entry);

  if (syncedEntry !== entry) {
    setSyncedEntry(entry);
    setRating(entry.rating);
    setReview(entry.review ?? "");
  }

  const unchanged = rating === entry.rating && review.trim() === (entry.review ?? "");

  async function submit(nextRating: number | null, nextReview: string) {
    if (saving) return;
    const validationError = validateReview({ rating: nextRating, review: nextReview });
    if (validationError) {
      setError(validationError);
      setNotice("");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveLibraryReview(userId, entry.book_id, { rating: nextRating, review: nextReview });
      setRating(saved.rating);
      setReview(saved.review ?? "");
      setNotice(saved.rating === null && saved.review === null
        ? "Se quitó tu puntuación y reseña."
        : "Tu puntuación y reseña se han guardado en privado.");
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar tu reseña.");
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(rating, review);
  }

  return (
    <form className="library-review" onSubmit={handleSubmit} aria-label={`Puntuación y reseña de ${title}`}>
      <fieldset className="library-rating">
        <legend>Tu puntuación</legend>
        <div className="library-stars">
          {stars.map((value) => {
            const active = rating !== null && value <= rating;
            return (
              <label key={value} className={`library-star${active ? " is-active" : ""}`}>
                <input type="radio" name={`rating-${entry.book_id}`} value={value} checked={rating === value}
                  disabled={saving} onChange={() => setRating(value)} />
                <Icon name="star" width={20} height={20} fill={active ? "currentColor" : "none"} />
                <span className="sr-only">{value} de 5 estrellas</span>
              </label>
            );
          })}
          <button className="text-action library-rating-clear" type="button" disabled={saving || rating === null}
            onClick={() => setRating(null)}>Sin puntuación</button>
        </div>
      </fieldset>
      <label className="library-review-label">
        Tu reseña (opcional)
        <textarea rows={3} maxLength={2000} value={review} disabled={saving}
          placeholder={`¿Qué te pareció «${title}»?`}
          onChange={(event) => setReview(event.currentTarget.value)} />
      </label>
      <div className="library-review-actions">
        <button className="text-action" type="submit" disabled={saving || unchanged}>
          {saving ? "Guardando…" : "Guardar reseña"}
        </button>
        {(entry.rating !== null || entry.review !== null) && (
          <button className="text-action library-remove" type="button" disabled={saving}
            onClick={() => void submit(null, "")}>Quitar puntuación y reseña</button>
        )}
      </div>
      {error && <p className="account-message account-error" role="alert">{error}</p>}
      {notice && <p className="account-message" role="status">{notice}</p>}
    </form>
  );
}
