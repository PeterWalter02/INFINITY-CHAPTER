"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { initialBooks, type CatalogBook } from "../data/catalog";
import { readLocalBooks, writeLocalBook } from "../data/local-catalog";

const CatalogContext = createContext<{
  books: readonly CatalogBook[];
  status: "loading" | "ready" | "unavailable";
  saveBook: (book: CatalogBook) => Promise<void>;
} | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [edits, setEdits] = useState<readonly CatalogBook[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    let active = true;
    readLocalBooks().then((stored) => {
      if (!active) return;
      setEdits(stored);
      setStatus("ready");
    }, () => {
      if (active) setStatus("unavailable");
    });
    return () => { active = false; };
  }, []);

  const byId = new Map(initialBooks.map((book) => [book.id, book]));
  for (const book of edits) byId.set(book.id, book);

  async function saveBook(book: CatalogBook) {
    await writeLocalBook(book);
    setEdits((current) => [...current.filter(({ id }) => id !== book.id), book]);
  }

  return <CatalogContext.Provider value={{ books: [...byId.values()], status, saveBook }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error("CatalogProvider is required");
  return catalog;
}
