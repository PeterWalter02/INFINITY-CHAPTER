"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { CatalogBook } from "../data/catalog";
import { listBooks, persistBook, removeBook, supabase } from "../data/supabase-catalog";

const CatalogContext = createContext<{
  books: readonly CatalogBook[];
  status: "loading" | "ready" | "unavailable";
  refresh: () => void;
  saveBook: (book: CatalogBook, coverFile: File | null) => Promise<CatalogBook>;
  deleteBook: (id: string) => Promise<void>;
} | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [books, setBooks] = useState<readonly CatalogBook[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    if (!supabase) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    listBooks(controller.signal).then((stored) => {
      if (controller.signal.aborted) return;
      setBooks(stored);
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

  async function saveBook(book: CatalogBook, coverFile: File | null) {
    const saved = await persistBook(book, coverFile);
    setBooks((current) => [...current.filter(({ id }) => id !== saved.id), saved]
      .sort((a, b) => a.title.localeCompare(b.title, "es")));
    refresh();
    return saved;
  }

  async function deleteBook(id: string) {
    await removeBook(id);
    setBooks((current) => current.filter((book) => book.id !== id));
    refresh();
  }

  return <CatalogContext.Provider value={{ books, status: supabase ? status : "unavailable", refresh, saveBook, deleteBook }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error("CatalogProvider is required");
  return catalog;
}
