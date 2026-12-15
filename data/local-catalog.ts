import type { CatalogBook } from "./catalog";

const storeName = "books";
// Oculta las ediciones de los ejemplos retirados sin tocar los libros añadidos por el usuario.
const retiredDemoIds = new Set(["atlas", "verano", "niebla", "orbita", "mareas", "senal", "habitacion", "mapa", "reloj", "bosque"]);

function openCatalog(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("infinity-chapter-catalog", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readLocalBooks(): Promise<CatalogBook[]> {
  const db = await openCatalog();
  try {
    return await new Promise<CatalogBook[]>((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).getAll();
      request.onsuccess = () => resolve((request.result as CatalogBook[]).filter(({ id }) => !retiredDemoIds.has(id)));
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function writeLocalBook(book: CatalogBook) {
  const db = await openCatalog();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore(storeName).put(book);
    });
  } finally {
    db.close();
  }
}
