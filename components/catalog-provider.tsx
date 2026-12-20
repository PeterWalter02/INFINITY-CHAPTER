"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { genres as defaultGenres, type CatalogBook, type Genre } from "../data/catalog";
import { listBooks, listGenres, persistBook, persistGenre, removeBook, removeGenre, supabase, type BookCoverUpload } from "../data/supabase-catalog";

const CatalogContext = createContext<{
  books: readonly CatalogBook[];
  genres: readonly Genre[];
  status: "loading" | "ready" | "unavailable";
  refresh: () => void;
  updateSavedBooks: (saved: readonly CatalogBook[]) => void;
  updateSavedCover: (id: string, coverPath: string, coverImage: string) => void;
  saveBook: (book: CatalogBook, cover: BookCoverUpload, removeCover?: boolean) => Promise<CatalogBook>;
  deleteBook: (id: string) => Promise<void>;
  saveGenre: (genre: Genre, originalId?: string) => Promise<Genre>;
  deleteGenre: (id: string) => Promise<void>;
} | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<readonly CatalogBook[]>([]);
  const [genres, setGenres] = useState<readonly Genre[]>(defaultGenres);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    if (!supabase) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    Promise.all([listBooks(controller.signal), listGenres(controller.signal)]).then(([storedBooks, storedGenres]) => {
      if (controller.signal.aborted) return;
      setBooks(storedBooks);
      setGenres(storedGenres);
      setStatus("ready");
    }, () => {
      if (!controller.signal.aborted) setStatus("unavailable");
    });
  }, []);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      request.current?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  async function saveBook(book: CatalogBook, cover: BookCoverUpload, removeCover?: boolean) {
    const saved = await persistBook(book, cover, removeCover);
    updateSavedBooks([saved]);
    return saved;
  }

  function updateSavedBooks(saved: readonly CatalogBook[]) {
    const updatedIds = new Set(saved.map(({ id }) => id));
    if (updatedIds.size) setBooks((current) => [...current.filter(({ id }) => !updatedIds.has(id)), ...saved]
      .sort((a, b) => a.title.localeCompare(b.title, "es")));
    refresh();
  }

  function updateSavedCover(id: string, coverPath: string, coverImage: string) {
    setBooks((current) => current.map((book) => book.id === id && !book.coverPath ? { ...book, coverPath, coverImage } : book));
  }

  async function deleteBook(id: string) {
    await removeBook(id);
    setBooks((current) => current.filter((book) => book.id !== id));
    refresh();
  }

  async function saveGenre(genre: Genre, originalId?: string) {
    const saved = await persistGenre(genre, originalId);
    setGenres((current) => [...current.filter(({ id }) => id !== saved.id && id !== originalId), saved]
      .sort((a, b) => a.name.localeCompare(b.name, "es")));
    refresh();
    return saved;
  }

  async function deleteGenre(id: string) {
    await removeGenre(id);
    setGenres((current) => current.filter((genre) => genre.id !== id));
    refresh();
  }

  return <CatalogContext.Provider value={{ books, genres, status: supabase ? status : "unavailable", refresh, updateSavedBooks, updateSavedCover, saveBook, deleteBook, saveGenre, deleteGenre }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error("CatalogProvider is required");
  return catalog;
}
