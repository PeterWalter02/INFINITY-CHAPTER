import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context); }
  catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw error;
    return next(`${specifier}.ts`, context);
  }
} });

const { bookGenreIds, countBooksByGenre, hasBookGenre, genres, prideGenreId } = await import("../data/catalog.ts");
const { parseBookCsv } = await import("../data/book-import-csv.ts");
const { assessImportRows } = await import("../data/book-import.ts");
const available = [...genres, { id: prideGenreId, name: "LGBTIQ+", icon: "rainbow", tone: "lilac", defaultCoverTone: "violet" }];

test("counts a book once per genre, including a redundant primary and multiple additional genres", () => {
  const books = [
    { genre: "romance", additionalGenreIds: ["romance", prideGenreId, "misterio", prideGenreId] },
    { genre: prideGenreId, additionalGenreIds: ["misterio"] },
    { genre: "romance" },
  ];
  const counts = countBooksByGenre(books);
  assert.deepEqual(bookGenreIds(books[0]), ["romance", prideGenreId, "misterio"]);
  for (const id of [prideGenreId, "romance", "misterio"]) {
    assert.equal(counts.get(id), 2);
    assert.equal(books.filter((book) => hasBookGenre(book, id)).length, 2);
  }
});

test("CSV accepts the optional column, rejects unknown genres and still detects duplicate books", () => {
  const { rows } = parseBookCsv(`titulo;autoria;genero;generos_adicionales
Novela;Autora;Romance;LGBTIQ+|misterio|Romance|lgbtiq
Novela;Autora;Misterio;romance
Otra;Autor;Drama;no-existe`);
  const [valid, duplicate, invalid] = assessImportRows(rows, available, []);
  assert.equal(valid.book?.genre, "romance");
  assert.deepEqual(valid.book?.additionalGenreIds, [prideGenreId, "misterio"]);
  assert.match(duplicate.issues[0], /Duplicado/);
  assert.match(invalid.issues[0], /no-existe/);
  const legacy = parseBookCsv("titulo,autoria,genero\nNovela,Autora,Romance");
  assert.deepEqual(assessImportRows(legacy.rows, available, [])[0].book?.additionalGenreIds, []);
});

test("a pending migration allows legacy book saves but never drops requested genre changes", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const book = { id: "00000000-0000-4000-8000-000000000001", title: "Novela", author: "Autora", genre: "romance", tone: "coral" };
  const writes = [];
  let migrated = false;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/can_edit_catalog")) return Response.json(true);
    const payload = JSON.parse(init.body);
    if (url.pathname.endsWith("/save_catalog_book")) {
      if (!migrated) return Response.json({ code: "PGRST202", message: "Missing function" }, { status: 404 });
      return Response.json({ ...payload.p_values, id: book.id, book_genres: payload.p_genres.map((genre_id) => ({ genre_id })) });
    }
    assert.equal(url.pathname, "/rest/v1/books");
    writes.push(init.method);
    return Response.json({ ...payload, id: payload.id ?? book.id, book_genres: init.method === "PATCH" ? [{ genre_id: prideGenreId }] : [] });
  });

  const { persistBook } = await import("../data/supabase-catalog.ts");
  const edited = await persistBook(book, null);
  assert.deepEqual(edited.additionalGenreIds, [prideGenreId]);
  await persistBook({ ...book, id: "", additionalGenreIds: [] }, null);
  await assert.rejects(persistBook({ ...book, additionalGenreIds: [] }, null), /aplica primero la migración/);
  await assert.rejects(persistBook({ ...book, id: "", additionalGenreIds: [prideGenreId] }, null), /aplica primero la migración/);
  assert.deepEqual(writes, ["PATCH", "POST"]);

  migrated = true;
  const saved = await persistBook({ ...book, additionalGenreIds: [prideGenreId] }, null);
  assert.deepEqual(saved.additionalGenreIds, [prideGenreId]);
  assert.deepEqual(writes, ["PATCH", "POST"]);
});
