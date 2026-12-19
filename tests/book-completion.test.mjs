import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Node 22 strips TypeScript types; resolve Next's extensionless relative imports
// when running the same modules outside the bundler. No runtime test dependency.
registerHooks({ resolve(specifier, context, next) {
  try { return next(specifier, context); }
  catch (error) {
    if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw error;
    return next(`${specifier}.ts`, context);
  }
} });

const { applyCompletionBatch, assessCompletion, completionDraft, missingCompletionFields, purchaseLinks, rankCompletionEditions } = await import("../data/book-completion.ts");
const { GET } = await import("../app/api/admin/book-completion/route.ts");
const { readingUrl, bookGoodreadsLink } = await import("../data/catalog.ts");
const isbn = "9780140328721";
const book = { id: "00000000-0000-4000-8000-000000000001", title: "Fantastic Mr. Fox", author: "Roald Dahl", isbn, genre: "juvenil", tone: "sage" };
const imageUrl = "https://covers.openlibrary.org/b/id/15152634-M.jpg?default=false";
const goodreads = "https://www.goodreads.com/book/show/1507552";
const openLibrary = "https://openlibrary.org/works/OL45804W";
const json = (body, status = 200) => Response.json(body, { status });

test("consulta admin: ISBN verificado, metadatos y Goodreads, sin inventar una puntuación", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const search = [];
  const mock = t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.hostname === "supabase.example.test") return json(init.headers.authorization === "Bearer editor-fixture");
    assert.equal(url.origin, "https://openlibrary.org");
    if (url.pathname === "/search.json") {
      search.push(url.searchParams);
      if (url.searchParams.get("title") === "Sin coincidencia") return json({ docs: [] });
      return json({ docs: [{ key: "/works/OL45804W", title: book.title, author_name: [book.author],
        editions: { docs: [{ key: "/books/OL7353617M", title: book.title, isbn: ["0140328726"], cover_i: 15152634 }] } }] });
    }
    if (url.pathname.endsWith("/editions.json")) return json({ entries: [
      { key: "/books/OL1M", title: book.title, languages: [{ key: "/languages/cat" }], works: [{ key: "/works/OL45804W" }] },
    ] });
    if (url.pathname === "/books/OL7353617M.json") return json({ works: [{ key: "/works/OL45804W" }],
      isbn_13: [isbn], covers: [15152634], number_of_pages: 96, identifiers: { goodreads: ["1507552"] } });
    if (url.pathname.endsWith("/ratings.json")) return json({ summary: { average: null, count: 0 } });
    return json({ description: "Sinopsis de la fuente (fixture)." });
  });
  const lookup = (params, token = "editor-fixture") => GET(new Request(`http://localhost/api/admin/book-completion?${new URLSearchParams(params)}`,
    { headers: token ? { authorization: `Bearer ${token}` } : {} }));

  assert.equal((await lookup({ isbn }, "")).status, 401);
  assert.equal((await lookup({ isbn }, "reader-fixture")).status, 403);
  assert.equal(search.length, 0);
  const result = await (await lookup({ title: book.title, author: book.author, isbn })).json();
  assert.equal(search[0].get("isbn"), isbn);
  assert.equal(result.suggestedId, "OL7353617M");
  const { metadata } = await (await lookup({ work: "OL45804W", edition: "OL7353617M", isbn, rating: "1" })).json();
  assert.equal(metadata.goodreads, goodreads);
  assert.equal(metadata.pageCount, 96);
  assert.equal(metadata.coverId, 15152634);
  assert.equal(metadata.rating, undefined);
  assert.equal(completionDraft(book, metadata, false, imageUrl).cover, imageUrl);

  const byTitle = await (await lookup({ title: book.title, author: book.author })).json();
  assert.equal(search[1].get("isbn"), null);
  assert.equal(search[1].get("title"), book.title);
  assert.equal(search[1].get("author"), book.author);
  assert.equal(byTitle.candidates[0].language, "cat");
  assert.equal(byTitle.suggestedId, undefined);

  const missing = await (await lookup({ title: "Sin coincidencia", author: "Persona de prueba" })).json();
  assert.deepEqual(missing.candidates, []);
  assert.deepEqual(missing.warnings, []);
  assert.equal(mock.mock.calls.some(({ arguments: [, init] }) => ["PATCH", "PUT", "DELETE"].includes(init?.method)), false);
});

test("protege portada y sinopsis, y preserva Goodreads si se cambia la fuente histórica", () => {
  const existing = { ...book, synopsis: "Sinopsis ya escrita", coverPath: `${book.id}/old.jpg`, ratingSourceUrl: goodreads,
    readingLinks: { kindle: "https://www.amazon.es/s?k=libro&i=digital-text" } };
  const metadata = { synopsis: "Otra sinopsis", rating: 4.12, ratingSourceUrl: openLibrary };
  const draft = completionDraft(existing, metadata, false, imageUrl);
  assert.equal(draft.cover, undefined);
  assert.equal(draft.synopsis, undefined);
  assert.equal(draft.rating, undefined); // the existing source is not from Open Library
  assert.equal(missingCompletionFields(existing).includes("goodreads"), false);
  assert.equal(bookGoodreadsLink(existing).href, goodreads);
  const approved = assessCompletion(existing, completionDraft(existing, metadata, true, imageUrl), true);
  assert.equal(approved.coverUrl, imageUrl);
  assert.equal(approved.patch.synopsis, "Otra sinopsis");
  assert.equal(approved.patch.rating, 4.12);
  assert.equal(approved.patch.ratingSourceUrl, openLibrary);
  assert.equal(approved.patch.readingLinks.goodreads, goodreads);
  const empty = assessCompletion(existing, { cover: " ", synopsis: "" }, true);
  assert.deepEqual(empty.fields, []);
  assert.deepEqual(empty.patch, {});
});

test("enlaces HTTPS de búsqueda con ISBN o título y autoría; Goodreads solo admite fichas", () => {
  for (const [store, query] of Object.entries({ casa_del_libro: "q", fnac: "Search", amazon: "k" })) {
    const url = readingUrl(store, purchaseLinks(book)[store]);
    assert.equal(url.protocol, "https:");
    assert.equal(url.searchParams.get(query), isbn);
    const fallback = readingUrl(store, purchaseLinks({ title: "Llibre & mar", author: "Àina Solé" })[store]);
    assert.equal(fallback.searchParams.get(query), "Llibre & mar Àina Solé");
  }
  assert.equal(assessCompletion(book, { goodreads }, false).patch.readingLinks.goodreads, goodreads);
  assert.equal(assessCompletion(book, { goodreads: "https://www.goodreads.com.evil.example/book/show/1507552" }, false).issues.length, 1);
  assert.equal(assessCompletion(book, { goodreads: "https://www.goodreads.com/search?q=Fantastic" }, false).issues.length, 1);
});

test("una edición de otro ISBN no entra en la vista previa", () => {
  const wrong = { ...book, source: "Open Library", workId: "OL1W", editionId: "OL2M", url: openLibrary, isbn: "9788497594257" };
  assert.deepEqual(rankCompletionEditions(book, [wrong]).candidates, []);
});

test("aplicación en bloque: fallo de portada, otro fallo, exclusión, no encontrado y progreso", async () => {
  const jobs = [
    { book: { ...book, id: "broken-cover" }, lookup: "found", include: true, draft: { cover: imageUrl, synopsis: "Texto verificado" }, coverId: 15152634, automaticCover: imageUrl },
    { book: { ...book, id: "conflict" }, lookup: "found", include: true, draft: { publisher: "Editorial de prueba" } },
    { book: { ...book, id: "success" }, lookup: "found", include: true, draft: { rating: "4,25", ratingSourceUrl: openLibrary } },
    { book: { ...book, id: "missing" }, lookup: "not-found", include: true, draft: {} },
    { book: { ...book, id: "unchanged" }, lookup: "not-needed", include: true, draft: {} },
    { book: { ...book, id: "excluded" }, lookup: "found", include: false, draft: { synopsis: "No se guarda" } },
  ];
  const written = [];
  const progress = [];
  const result = await applyCompletionBatch([...jobs, jobs[0]], false, {
    async download(url, coverId) { assert.equal(url, imageUrl); assert.equal(coverId, 15152634); throw new Error("Portada no disponible"); },
    async persist(book, patch, cover) {
      if (book.id === "conflict") throw new Error("El libro cambió después de la vista previa");
      assert.equal(cover, null);
      written.push({ id: book.id, ...patch });
      return { book: { ...book, ...patch } };
    },
    progress: (_, counter) => progress.push(counter),
  });
  assert.deepEqual(written, [{ id: "broken-cover", synopsis: "Texto verificado" }, { id: "success", rating: 4.25, ratingSourceUrl: openLibrary }]);
  assert.deepEqual(result.map(({ status }) => status), ["saved", "error", "saved", "not-found", "unchanged"]);
  assert.deepEqual(result[0].errors, ["Portada no disponible"]);
  assert.deepEqual(progress, [1, 2, 3, 4, 5]);
});

test("el guardado de Supabase sube la portada al bucket actual y solo escribe las columnas aprobadas", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const path = `${book.id}/existing.png`;
  let coverPath;
  let write;
  const row = { ...book, synopsis: "Ya escrita", cover_image: path, rating: null, rating_source_url: null,
    reading_links: { kindle: "https://www.amazon.es/s?k=libro&i=digital-text" }, featured: true };
  let conflict = false;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    const method = init?.method;
    if (url.pathname.endsWith("/rpc/can_edit_catalog")) return json(true);
    if (url.pathname.startsWith("/storage/v1/object/book-covers/")) {
      assert.equal(method, "POST");
      coverPath = url.pathname.split("/book-covers/")[1];
      return json({ Key: `book-covers/${coverPath}` });
    }
    if (method === "GET") return json([row]);
    assert.equal(method, "PATCH");
    assert.equal(url.searchParams.get("id"), `eq.${book.id}`);
    assert.equal(url.searchParams.get("reading_links"), `eq.${JSON.stringify(row.reading_links)}`);
    write = JSON.parse(init.body);
    return json(conflict ? [] : [{ ...row, ...write }]);
  });
  const { persistBookCompletion } = await import("../data/supabase-catalog.ts");
  const original = { ...book, synopsis: row.synopsis, coverPath: path, readingLinks: row.reading_links };
  const cover = new File([new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=", "base64"))], "fixture.png", { type: "image/png" });
  const result = await persistBookCompletion(original, { readingLinks: { goodreads }, rating: 4.25, ratingSourceUrl: openLibrary }, cover);
  assert.match(coverPath, new RegExp(`^${book.id}/[0-9a-f-]{36}\\.png$`));
  assert.deepEqual(write, { cover_image: coverPath, reading_links: { ...row.reading_links, goodreads }, rating: 4.25, rating_source_url: openLibrary });
  assert.equal(result.book.synopsis, row.synopsis);
  assert.equal(result.book.featured, true);
  conflict = true;
  await assert.rejects(persistBookCompletion(original, { readingLinks: { goodreads } }, null), /cambió después de la vista previa/);
});
