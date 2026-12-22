process.env.NODE_ENV = "test";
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

const { applyCompletionBatch, assessCompletion, completionDraft, missingCompletionFields, pageCountDraft, purchaseLinks, rankCompletionEditions } = await import("../data/book-completion.ts");
const { GET } = await import("../app/api/admin/book-completion/route.ts");
const { readingUrl, bookGoodreadsLink } = await import("../data/catalog.ts");
const isbn = "9780140328721";
const book = { id: "00000000-0000-4000-8000-000000000001", title: "Fantastic Mr. Fox", author: "Roald Dahl", isbn, genre: "juvenil", tone: "sage" };
const imageUrl = "https://covers.openlibrary.org/b/id/15152634-M.jpg?default=false";
const goodreads = "https://www.goodreads.com/book/show/1507552";
const openLibrary = "https://openlibrary.org/works/OL45804W";
const json = (body, status = 200) => Response.json(body, { status });
const png = () => {
  const bytes = new Uint8Array(64);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  bytes[17] = 200;
  bytes[21] = 200;
  return new Response(bytes, { headers: { "content-type": "image/png" } });
};
const emptyBne = '<?xml version="1.0" encoding="UTF-8"?><searchRetrieveResponse version="1.2"><numberOfRecords>0</numberOfRecords></searchRetrieveResponse>';

test("consulta admin: ISBN verificado, metadatos y Goodreads, sin inventar una puntuación", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const search = [];
  const mock = t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.hostname === "supabase.example.test") return json(init.headers.authorization === "Bearer editor-fixture");
    if (url.hostname === "www.googleapis.com") return json({ totalItems: 0 });
    if (url.hostname === "catalogo.bne.es") return new Response(emptyBne, { headers: { "content-type": "application/xml" } });
    if (url.hostname === "covers.openlibrary.org") return png();
    assert.equal(url.origin, "https://openlibrary.org");
    if (url.pathname === "/search.json") {
      search.push(url.searchParams);
      if (url.searchParams.get("title") === "Sin coincidencia") return json({ docs: [] });
      return json({ docs: [{ key: "/works/OL45804W", title: book.title, author_name: [book.author],
        editions: { docs: [{ key: "/books/OL7353617M", title: book.title, isbn: ["0140328726"], cover_i: 15152634, number_of_pages: 96 }] } }] });
    }
    if (url.pathname.endsWith("/editions.json")) return json({ entries: [
      { key: "/books/OL1M", title: book.title, number_of_pages: 112, languages: [{ key: "/languages/cat" }], works: [{ key: "/works/OL45804W" }] },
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
  assert.equal(result.candidates[0].pageCount, 96);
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
  assert.equal(byTitle.suggestedId, "OL1M");
  assert.equal(byTitle.candidates[0].pageCount, 112);

  const missing = await (await lookup({ title: "Sin coincidencia", author: "Persona de prueba" })).json();
  assert.deepEqual(missing.candidates, []);
  assert.deepEqual(missing.warnings, []);
  assert.equal(mock.mock.calls.some(({ arguments: [, init] }) => ["PATCH", "PUT", "DELETE"].includes(init?.method)), false);
});

test("the pages-only batch persists only the page count of books without one", async () => {
  const withPages = { ...book, id: "00000000-0000-4000-8000-000000000002", pageCount: 85 };
  const metadata = { pageCount: 96, publisher: "Editorial de prueba", synopsis: "Sinopsis externa", goodreads };
  const patches = [];
  const outcomes = await applyCompletionBatch([book, withPages].map((original) => ({
    book: original, draft: pageCountDraft(original, metadata), include: true, lookup: "found",
  })), false, {
    async download() { assert.fail("A pages-only batch must not download covers"); },
    async persist(original, patch, cover) {
      assert.equal(cover, null);
      patches.push([original.id, patch]);
      return { book: { ...original, ...patch } };
    },
    progress() {},
  });
  assert.deepEqual(patches, [[book.id, { pageCount: 96 }]]);
  assert.equal(outcomes[0].book.pageCount, 96);
  assert.match(assessCompletion(book, pageCountDraft(book, { pageCount: 0 }), false).issues[0], /Páginas/);
});

test("consulta la obra principal si la ficha del ISBN no tiene votos y conserva la edición", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  let tied = false;
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (url.hostname === "supabase.example.test") return json(true);
    const title = "Doña Perfecta";
    const author = "Benito Pérez Galdós";
    const fixtures = {
      "/works/OL25800867W.json": { title },
      "/books/OL35631997M.json": { works: [{ key: "/works/OL25800867W" }], isbn_13: ["9788426137784"], number_of_pages: 221 },
      "/works/OL25800867W/ratings.json": { summary: { average: null, count: 0 } },
      "/works/OL815454W/ratings.json": { summary: { average: 3.786, count: 5 } },
      "/search.json": { docs: [
        { key: "/works/OL25800867W", title, author_name: [author], edition_count: 20 },
        { key: "/works/OL815454W", title, author_name: [author], edition_count: 44 },
        { key: "/works/OL123W", title, author_name: ["Otra persona"], edition_count: 52 },
        { key: "/works/OL456W", title, author_name: [author], edition_count: tied ? 44 : 2 },
      ] },
    };
    assert.ok(fixtures[url.pathname], `Ruta inesperada: ${url.pathname}`);
    return json(fixtures[url.pathname]);
  });
  const params = new URLSearchParams({ title: "Doña Perfecta", author: "Benito Pérez Galdós", work: "OL25800867W",
    edition: "OL35631997M", isbn: "9788426137784", rating: "1" });
  const request = () => new Request(`http://localhost/api/admin/book-completion?${params}`, { headers: { authorization: "Bearer editor-fixture" } });
  const { metadata } = await (await GET(request())).json();
  assert.equal(metadata.pageCount, 221);
  assert.equal(metadata.rating, 3.79);
  assert.equal(metadata.ratingSourceUrl, "https://openlibrary.org/works/OL815454W");
  tied = true;
  const result = await (await GET(request())).json();
  assert.equal(result.metadata.rating, undefined);
});

test("protege portada y sinopsis, y preserva Goodreads si se cambia la fuente histórica", () => {
  const existing = { ...book, synopsis: "Sinopsis ya escrita", coverPath: `${book.id}/old.jpg`, ratingSourceUrl: goodreads,
    readingLinks: { kindle: "https://www.amazon.es/s?k=libro&i=digital-text" } };
  const metadata = { synopsis: "Otra sinopsis", rating: 4.12, ratingSourceUrl: openLibrary };
  const draft = completionDraft(existing, metadata, false, imageUrl);
  assert.equal(draft.cover, undefined);
  assert.equal(draft.synopsis, undefined);
  assert.equal(draft.rating, "4.12");
  const withRating = assessCompletion(existing, draft, false);
  assert.equal(withRating.patch.rating, 4.12);
  assert.equal(withRating.patch.ratingSourceUrl, openLibrary);
  assert.equal(withRating.patch.readingLinks.goodreads, goodreads);
  assert.equal(assessCompletion(existing, { ratingSourceUrl: openLibrary }, false).patch.ratingSourceUrl, undefined);
  const unrelatedSource = { ...existing, ratingSourceUrl: "https://www.example.org/fuente" };
  assert.equal(completionDraft(unrelatedSource, metadata, false).rating, undefined);
  assert.equal(completionDraft({ ...existing, rating: 3.6 }, metadata, false).rating, undefined);
  const distinctGoodreads = { ...existing, readingLinks: { goodreads: "https://www.goodreads.com/book/show/42" } };
  assert.equal(completionDraft(distinctGoodreads, metadata, false).rating, undefined);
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
  const complete = { ...book, synopsis: "Disponible", publisher: "Editorial", publicationYear: 1985, pageCount: 123,
    language: "es", coverImage: imageUrl, rating: 4, readingLinks: { ...purchaseLinks(book), goodreads } };
  const jobs = [
    { book: { ...book, id: "broken-cover" }, lookup: "found", include: true, draft: { cover: imageUrl, synopsis: "Texto verificado" }, coverId: 15152634, automaticCover: imageUrl },
    { book: { ...book, id: "conflict" }, lookup: "found", include: true, draft: { publisher: "Editorial de prueba" } },
    { book: { ...book, id: "success" }, lookup: "found", include: true, draft: { rating: "4,25", ratingSourceUrl: openLibrary } },
    { book: { ...book, id: "missing" }, lookup: "not-found", include: true, draft: {} },
    { book: { ...book, id: "no-data" }, lookup: "found", include: true, draft: {} },
    { book: { ...complete, id: "unchanged" }, lookup: "not-needed", include: true, draft: {} },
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
  assert.deepEqual(result.map(({ status }) => status), ["saved", "error", "saved", "not-found", "no-data", "unchanged"]);
  assert.deepEqual(result[0].errors, ["Portada no disponible"]);
  assert.deepEqual(progress, [1, 2, 3, 4, 5, 6]);
});

test("el guardado de Supabase sube la portada al bucket actual y solo escribe las columnas aprobadas", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const path = `${book.id}/existing.png`;
  let coverPath;
  let write;
  const row = { ...book, synopsis: "Ya escrita", cover_image: path, rating: null, rating_source_url: null,
    reading_links: { kindle: "https://www.amazon.es/s?k=libro&i=digital-text" }, featured: true, book_genres: [{ genre_id: "lgbtiq" }] };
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
    write = JSON.parse(init.body);
    if (write.reading_links) assert.equal(url.searchParams.get("reading_links"), `eq.${JSON.stringify(row.reading_links)}`);
    if (write.cover_image) assert.equal(url.searchParams.get("cover_image"), row.cover_image ? `eq.${row.cover_image}` : "is.null");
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
  assert.deepEqual(result.book.additionalGenreIds, ["lgbtiq"]);
  conflict = true;
  await assert.rejects(persistBookCompletion(original, { readingLinks: { goodreads } }, null), /cambió después de la vista previa/);

  conflict = false;
  row.cover_image = null;
  const missing = { ...original, coverPath: undefined };
  const manual = await persistBookCompletion(missing, {}, cover);
  assert.deepEqual(write, { cover_image: coverPath });
  assert.equal(manual.book.coverPath, coverPath);
  row.cover_image = manual.book.coverPath;
  coverPath = undefined;
  await assert.rejects(persistBookCompletion(missing, {}, cover), /cambió después de la vista previa/);
  assert.equal(coverPath, undefined);
});
