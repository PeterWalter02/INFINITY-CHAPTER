import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});

const { genres, prideGenreId } = await import("../data/catalog.ts");
const { parseBookCsv } = await import("../data/book-import-csv.ts");
const { assessImportRows, buildImportUpdate, previewImportUpdate } = await import("../data/book-import.ts");
const available = [...genres, { id: prideGenreId, name: "LGBTIQ+", icon: "rainbow", tone: "lilac", defaultCoverTone: "violet" }];

const existingBook = {
  id: "00000000-0000-4000-8000-000000000001",
  title: "El infinito en un junco",
  author: "Irene Vallejo",
  genre: "no-ficcion",
  tone: "amber",
  featured: false,
  publisher: "Siruela",
  publicationYear: 2019,
  additionalGenreIds: ["historica"],
  readingLinks: { fnac: "https://www.fnac.es/a/123" },
};

function row(values, line = 2) {
  return { line, values };
}

test("matches an existing book by normalized title and author and fills only empty fields", () => {
  const csv = `titulo;autoria;genero;generos_adicionales;isbn;editorial;anio;paginas;idioma;sinopsis;rating;rating_source_url;reading_links;cover_image
  EL   INFINITO   EN   UN   JUNCO ;IRENE   VALLEJO;No ficción;LGBTIQ+|Novela histórica|No ficción;978-84-19954-36-7;Otra Editorial;2025;450;Español;Sinopsis nueva;4.5;https://www.goodreads.com/book/show/1;"{""fnac"":""https://www.fnac.es/nuevo"",""amazon"":""https://www.amazon.es/dp/B000012345""}";https://example.test/cover.jpg`;
  const { rows } = parseBookCsv(csv);
  const [result] = assessImportRows(rows, available, [existingBook]);

  assert.equal(result.status, "update");
  assert.deepEqual(result.issues, []);
  assert.equal(result.book, undefined);
  assert.equal(result.existing.id, existingBook.id);
  assert.deepEqual(result.update, {
    isbn: "9788419954367",
    pageCount: 450,
    language: "Español",
    synopsis: "Sinopsis nueva",
    rating: 4.5,
    ratingSourceUrl: "https://www.goodreads.com/book/show/1",
    coverUrl: "https://example.test/cover.jpg",
    additionalGenreIds: ["historica", prideGenreId],
    readingLinks: {
      fnac: "https://www.fnac.es/a/123",
      amazon: "https://www.amazon.es/dp/B000012345",
    },
  });

  const preview = previewImportUpdate(existingBook, result.update);
  assert.equal(preview.publisher, "Siruela");
  assert.equal(preview.publicationYear, 2019);
  assert.equal(preview.genre, "no-ficcion");
  assert.deepEqual(preview.additionalGenreIds, ["historica", prideGenreId]);
  assert.equal(preview.readingLinks.fnac, "https://www.fnac.es/a/123");
});

test("keeps existing rating and source, avoids rating source without rating and adds no duplicate genres", () => {
  const rated = { ...existingBook, rating: 4.2, ratingSourceUrl: "https://www.goodreads.com/book/show/42", coverPath: "a/b.png" };
  const update = buildImportUpdate(rated, {
    ...rated,
    rating: 4.9,
    ratingSourceUrl: "https://www.goodreads.com/book/show/99",
    additionalGenreIds: ["no-ficcion", "historica", prideGenreId],
  }, "https://example.test/nueva.jpg");
  assert.equal(update.rating, undefined);
  assert.equal(update.ratingSourceUrl, undefined);
  assert.equal(update.coverUrl, undefined);
  assert.deepEqual(update.additionalGenreIds, ["historica", prideGenreId]);

  const empty = { ...existingBook, rating: undefined, ratingSourceUrl: undefined };
  assert.equal(buildImportUpdate(empty, { ...empty, rating: 4.1 }).ratingSourceUrl, undefined);
});

test("imports Novedades dates from CSV, rejects impossible dates and preserves existing ones", () => {
  const { rows } = parseBookCsv(`titulo;autoria;genero;fecha_novedad;subgenero
El infinito en un junco;Irene Vallejo;No ficción;5/2/2028;Ensayo
Novela nueva;Autora;Fantasía;2026-12-23;Fantasía épica
Fecha imposible;Autor;Drama;29/02/2026;
Sin fecha;Autor;Drama;;`);
  const [existing, created, invalid, undated] = assessImportRows(rows, available, [existingBook]);
  assert.equal(existing.status, "update");
  assert.equal(previewImportUpdate(existingBook, existing.update).releaseDate, "2028-02-05");
  assert.equal(existing.update.subgenre, "Ensayo");
  assert.equal(created.book.releaseDate, "2026-12-23");
  assert.equal(created.book.subgenre, "Fantasía épica");
  assert.equal(invalid.status, "review");
  assert.match(invalid.issues.join(" "), /Fecha para Novedades/);
  assert.equal(undated.book.releaseDate, undefined);

  const alreadyDated = { ...existingBook, releaseDate: "2026-12-01", subgenre: "Historia" };
  const [unchanged] = assessImportRows([rows[0]], available, [alreadyDated]);
  assert.equal(unchanged.update.releaseDate, undefined);
  assert.equal(unchanged.update.subgenre, undefined);
  assert.equal(previewImportUpdate(alreadyDated, unchanged.update).releaseDate, "2026-12-01");
});

test("distinguishes create, update and review rows including CSV duplicates and ISBN conflicts", () => {
  const csv = `titulo;autoria;genero;isbn
  El infinito en un junco;Irene Vallejo;No ficción;
  EL INFINITO EN UN JUNCO;irene vallejo;No ficción;
  Novela nueva;Autora Nueva;Romance;978-84-19954-36-7
  Novela nueva;Autora Nueva;Romance;
  Otra;Otro Autor;Drama;`;
  const { rows } = parseBookCsv(csv);
  const results = assessImportRows(rows, available, [
    { ...existingBook, isbn: undefined },
    { id: "00000000-0000-4000-8000-000000000002", title: "Libro con ISBN", author: "Otro", genre: "drama", tone: "ink", isbn: "9788419954367" },
  ]);
  assert.deepEqual(results.map((result) => result.status), ["update", "review", "review", "create", "create"]);
  assert.match(results[1].issues[0], /fila 2/);
  assert.match(results[2].issues[0], /ISBN/);
  assert.equal(results[3].book.title, "Novela nueva");

  const ambiguous = assessImportRows([row({ title: "El infinito en un junco", author: "Irene Vallejo", genre: "No ficción" })], available, [existingBook, { ...existingBook, id: "00000000-0000-4000-8000-000000000003" }]);
  assert.equal(ambiguous[0].status, "review");
  assert.match(ambiguous[0].issues[0], /varios libros/);

  const invalid = assessImportRows([row({ title: "Novela", author: "Autora", genre: "no-existe" })], available, []);
  assert.equal(invalid[0].status, "review");
  assert.equal(invalid[0].book, undefined);
});

test("persistImportUpdate writes only empty columns with guards and inserts missing genres without deleting", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const stored = {
    ...existingBook,
    isbn: null,
    page_count: null,
    release_date: null,
    subgenre: null,
    language: null,
    synopsis: null,
    rating: null,
    rating_source_url: null,
    cover_image: null,
    reading_links: { fnac: "https://www.fnac.es/a/123" },
    book_genres: [{ genre_id: "historica" }],
  };
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    requests.push({ method: init.method ?? "GET", path: url.pathname, query: url.search, body: init.body ? JSON.parse(init.body) : undefined });
    if (url.pathname.endsWith("/can_edit_catalog")) return Response.json(true);
    if (url.pathname.endsWith("/books") && (init.method ?? "GET") === "GET") return Response.json(stored);
    if (url.pathname.endsWith("/books") && init.method === "PATCH") {
      Object.assign(stored, JSON.parse(init.body));
      return Response.json(stored);
    }
    if (url.pathname.endsWith("/book_genres") && init.method === "POST") {
      for (const genre_id of JSON.parse(init.body).map((entry) => entry.genre_id)) stored.book_genres.push({ genre_id });
      return Response.json(stored.book_genres);
    }
    throw new Error(`Unexpected request: ${init.method ?? "GET"} ${input}`);
  });

  const { persistImportUpdate } = await import("../data/supabase-catalog.ts");
  const update = {
    isbn: "9788419954367",
    pageCount: 450,
    releaseDate: "2026-12-23",
    subgenre: "Ensayo",
    readingLinks: { fnac: "https://www.fnac.es/nuevo", amazon: "https://www.amazon.es/dp/B000012345" },
    additionalGenreIds: ["historica", prideGenreId],
  };
  const { book } = await persistImportUpdate(existingBook, update, null);

  const patch = requests.find((request) => request.method === "PATCH");
  assert.ok(patch);
  assert.deepEqual(patch.body, {
    isbn: "9788419954367",
    page_count: 450,
    release_date: "2026-12-23",
    subgenre: "Ensayo",
    reading_links: { fnac: "https://www.fnac.es/a/123", amazon: "https://www.amazon.es/dp/B000012345" },
  });
  assert.match(patch.query, /isbn=is\.null/);
  assert.match(patch.query, /page_count=is\.null/);
  assert.match(patch.query, /release_date=is\.null/);
  assert.match(patch.query, /subgenre=is\.null/);
  assert.doesNotMatch(patch.query, /publisher=/);
  assert.doesNotMatch(patch.query, /publication_year=/);

  const genresInsert = requests.find((request) => request.path.endsWith("/book_genres"));
  assert.equal(genresInsert.method, "POST");
  assert.deepEqual(genresInsert.body, [{ book_id: existingBook.id, genre_id: prideGenreId }]);
  assert.equal(book.pageCount, 450);
  assert.equal(book.releaseDate, "2026-12-23");
  assert.equal(book.subgenre, "Ensayo");
  assert.equal(book.readingLinks.fnac, "https://www.fnac.es/a/123");
  assert.deepEqual(book.additionalGenreIds, ["historica", prideGenreId]);
});

test("persistImportUpdate rejects a row changed after the preview", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/can_edit_catalog")) return Response.json(true);
    if (url.pathname.endsWith("/books")) {
      return Response.json({ ...existingBook, page_count: 320, release_date: "2026-12-01", book_genres: [{ genre_id: "historica" }] });
    }
    throw new Error(`Unexpected request: ${init.method ?? "GET"} ${input}`);
  });
  const { persistImportUpdate } = await import("../data/supabase-catalog.ts");
  await assert.rejects(persistImportUpdate(existingBook, { pageCount: 450 }, null), /cambió después de la vista previa/);
  await assert.rejects(persistImportUpdate(existingBook, { releaseDate: "2026-12-23" }, null), /cambió después de la vista previa/);
});

test("creates a CSV novelty with the same publication date in Supabase", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const { rows } = parseBookCsv("titulo;autoria;genero;release_date;subgenre\nLibro de prueba;Autoría;Fantasía;23/12/2026;Fantasía épica");
  const [entry] = assessImportRows(rows, available, []);
  const writes = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/can_edit_catalog")) return Response.json(true);
    if (url.pathname.endsWith("/save_catalog_release")) {
      const body = JSON.parse(init.body);
      writes.push(body);
      return Response.json({ id: body.p_id, ...body.p_values, book_genres: [] });
    }
    throw new Error(`Unexpected request: ${input}`);
  });
  const { persistBook } = await import("../data/supabase-catalog.ts");
  const saved = await persistBook(entry.book, null);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_is_new, true);
  assert.equal(writes[0].p_values.release_date, "2026-12-23");
  assert.equal(saved.releaseDate, "2026-12-23");
  assert.equal(saved.subgenre, "Fantasía épica");
});
