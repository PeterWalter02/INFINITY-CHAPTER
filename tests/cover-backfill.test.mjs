import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});

const {
  downloadValidatedOpenLibraryCover,
  findAndValidateBookCover,
  inspectCoverImage,
  matchesBookIdentity,
  runCoverBackfill,
} = await import("../data/cover-backfill.ts");
const { POST: searchAdminCover } = await import("../app/api/admin/cover-backfill/route.ts");

function makePng(width, height, totalBytes = 2500) {
  const bytes = new Uint8Array(totalBytes);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

function makeJpeg(width, height, totalBytes = 2500) {
  const bytes = new Uint8Array(totalBytes);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[3] = 0xc0; // SOF0
  bytes[4] = 0x00;
  bytes[5] = 0x0b; // length 11
  bytes[6] = 0x08;
  const view = new DataView(bytes.buffer);
  view.setUint16(7, height, false);
  view.setUint16(9, width, false);
  bytes[11] = 0x03;
  return bytes;
}

function makeWebpVp8x(width, height, totalBytes = 2500) {
  const bytes = new Uint8Array(totalBytes);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  bytes.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  const w = width - 1;
  const h = height - 1;
  bytes[24] = w & 0xff;
  bytes[25] = (w >> 8) & 0xff;
  bytes[26] = (w >> 16) & 0xff;
  bytes[27] = h & 0xff;
  bytes[28] = (h >> 8) & 0xff;
  bytes[29] = (h >> 16) & 0xff;
  return bytes;
}

test("inspectCoverImage valida portadas verticales reales y descarta marcadores o formatos inválidos", () => {
  assert.deepEqual(inspectCoverImage(makePng(300, 450), "image/png"), {
    ok: true, contentType: "image/png", extension: "png", width: 300, height: 450,
  });
  assert.deepEqual(inspectCoverImage(makeJpeg(400, 600), "image/jpeg; charset=utf-8"), {
    ok: true, contentType: "image/jpeg", extension: "jpg", width: 400, height: 600,
  });
  assert.deepEqual(inspectCoverImage(makeWebpVp8x(320, 480), "image/webp"), {
    ok: true, contentType: "image/webp", extension: "webp", width: 320, height: 480,
  });

  assert.equal(inspectCoverImage(makePng(300, 450, 500), "image/png").ok, false);
  assert.equal(inspectCoverImage(makePng(80, 120), "image/png").ok, false);
  assert.equal(inspectCoverImage(makePng(400, 400), "image/png").ok, false);
  assert.equal(inspectCoverImage(makeJpeg(600, 400), "image/jpeg").ok, false);
  assert.equal(inspectCoverImage(new Uint8Array(3000), "image/jpeg").ok, false);
  assert.equal(inspectCoverImage(makePng(300, 450), "text/html").ok, false);
});

test("matchesBookIdentity valida título, autoría e ISBN con tolerancia editorial", () => {
  const book = { id: "id-1", title: "El hobbit", author: "J. R. R. Tolkien", isbn: "9788445073803" };
  assert.equal(matchesBookIdentity(book, { title: "El hobbit: Edición ilustrada", author: "J.R.R. Tolkien", isbn: "9788445073803" }), true);
  assert.equal(matchesBookIdentity(book, { title: "El hobbit", author: "Otro Autor", isbn: "9788445073803" }), false);
  assert.equal(matchesBookIdentity(book, { title: "El señor de los anillos", author: "J. R. R. Tolkien", isbn: "9788445073803" }), false);
  assert.equal(matchesBookIdentity(book, { title: "El hobbit", author: "J. R. R. Tolkien", isbn: "9780000000002" }), false);
  assert.equal(matchesBookIdentity(book, { title: "El hobbit", author: "J. R. R. Tolkien", isbn: "isbn-invalido" }), false);
});

test("downloadValidatedOpenLibraryCover prioriza -L, hace fallback a -M y valida redirecciones", async () => {
  const pngM = makePng(240, 360);
  const fetchMock = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("-L.jpg")) return new Response(null, { status: 404 });
    if (url.hostname === "covers.openlibrary.org" && url.pathname.endsWith("-M.jpg")) {
      return new Response(null, {
        status: 302,
        headers: { location: "https://ia800100.us.archive.org/view_archive.php?archive=/1/items/m_covers_0015/m_covers_0015_00.zip&file=0015152634-M.jpg" },
      });
    }
    if (url.hostname === "ia800100.us.archive.org") {
      return new Response(pngM, { status: 200, headers: { "content-type": "image/png" } });
    }
    return new Response(null, { status: 400 });
  };

  const result = await downloadValidatedOpenLibraryCover(15152634, fetchMock);
  assert.ok(result);
  assert.equal(result.width, 240);
  assert.equal(result.height, 360);
  assert.equal(result.extension, "png");

  // Rechaza redirecciones fuera de dominios autorizados de Open Library / Internet Archive.
  const unsafeRedirectFetch = async () => new Response(null, {
    status: 302,
    headers: { location: "https://evil.example.test/cover.jpg" },
  });
  assert.equal(await downloadValidatedOpenLibraryCover(15152634, unsafeRedirectFetch), null);
  await assert.rejects(downloadValidatedOpenLibraryCover(15152634, async () => new Response(null, { status: 503 })), /no respondió/);
});

test("findAndValidateBookCover prioriza ediciones en español y usa Google Books solo como respaldo de ISBN", async () => {
  process.env.GOOGLE_BOOKS_API_KEY = "test-key";
  const downloadedIds = [];
  const book = {
    id: "00000000-0000-4000-8000-000000000010",
    title: "Cien años de soledad",
    author: "Gabriel García Márquez",
    language: "Español",
    publisher: "Debolsillo",
  };

  const found = await findAndValidateBookCover(book, {
    searchOpenLibrary: async (identity) => {
      if (!identity.isbn) return [];
      return [
        {
          id: "OL_EN", source: "Open Library", url: "https://openlibrary.org/books/OL_EN",
          workId: "OL1W", editionId: "OL_EN", title: "Cien años de soledad",
          author: "Gabriel García Márquez", isbn: "9788497592208", language: "eng", coverId: 101,
        },
        {
          id: "OL_ES", source: "Open Library", url: "https://openlibrary.org/books/OL_ES",
          workId: "OL1W", editionId: "OL_ES", title: "Cien años de soledad",
          author: "Gabriel García Márquez", isbn: "9788497592208", language: "spa", publisher: "Debolsillo", coverId: 202,
        },
      ];
    },
    getOpenLibraryDetails: async () => ({}),
    searchGoogleBooks: async () => [{
      id: "google:abc", source: "Google Books", url: "https://books.google.com/books?id=abc",
      title: "Cien años de soledad", author: "Gabriel García Márquez", isbn: "9788497592208", language: "es",
    }],
    downloadCover: async (coverId) => {
      downloadedIds.push(coverId);
      if (coverId === 202) {
        const bytes = makeJpeg(400, 600);
        return { bytes, contentType: "image/jpeg", extension: "jpg", width: 400, height: 600, size: bytes.byteLength, sourceUrl: "https://covers.openlibrary.org/b/id/202-L.jpg?default=false" };
      }
      return null;
    },
  });

  delete process.env.GOOGLE_BOOKS_API_KEY;
  assert.ok(found);
  assert.equal(found.coverId, 202);
  assert.deepEqual(downloadedIds, [202]);
});

test("runCoverBackfill respeta --dry-run, solo actualiza cover_image y no sobrescribe ni crea libros", async () => {
  const uploads = [];
  const updates = [];
  const books = [
    { id: "11111111-1111-4111-8111-111111111111", title: "Dune", author: "Frank Herbert", isbn: "9788497596824", language: "es" },
    { id: "22222222-2222-4222-8222-222222222222", title: "Libro sin portada disponible", author: "Autor Desconocido" },
    { id: "33333333-3333-4333-8333-333333333333", title: "Ya completo", author: "Autora", coverImage: "33333333-3333-4333-8333-333333333333/aaa.jpg" },
  ];

  const lookup = {
    searchOpenLibrary: async ({ title }) => title === "Dune" ? [{
      id: "OL_DUNE", source: "Open Library", url: "https://openlibrary.org/books/OL_DUNE",
      workId: "OL1W", editionId: "OL_DUNE", title: "Dune", author: "Frank Herbert", isbn: "9788497596824", language: "spa", coverId: 555,
    }] : [],
    getOpenLibraryDetails: async () => ({}),
    searchGoogleBooks: async () => [],
    downloadCover: async (coverId) => {
      if (coverId !== 555) return null;
      const bytes = makeJpeg(380, 560);
      return { bytes, contentType: "image/jpeg", extension: "jpg", width: 380, height: 560, size: bytes.byteLength, sourceUrl: "https://covers.openlibrary.org/b/id/555-L.jpg?default=false" };
    },
  };

  const persistence = {
    fetchMissingBooks: async () => books,
    uploadCover: async (path, cover) => {
      uploads.push({ path, size: cover.size, contentType: cover.contentType });
      return `https://supabase.example.test/storage/v1/object/public/book-covers/${path}`;
    },
    verifyPublicUrl: async () => true,
    updateBookCoverPath: async (bookId, coverPath) => {
      updates.push({ bookId, coverPath });
      return "updated";
    },
  };

  const drySummary = await runCoverBackfill(
    { dryRun: true },
    { persistence, lookup, randomUuid: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  );
  assert.equal(drySummary.totalMissing, 3);
  assert.equal(drySummary.dryRunReady, 1);
  assert.equal(drySummary.notFound, 1);
  assert.equal(drySummary.skippedExisting, 1);
  assert.equal(uploads.length, 0);
  assert.equal(updates.length, 0);

  const applySummary = await runCoverBackfill(
    { dryRun: false },
    { persistence, lookup, randomUuid: () => "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
  );
  assert.equal(applySummary.updated, 1);
  assert.equal(applySummary.notFound, 1);
  assert.equal(applySummary.skippedExisting, 1);
  assert.equal(applySummary.errors, 0);
  assert.deepEqual(uploads, [{
    path: "11111111-1111-4111-8111-111111111111/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg",
    size: 2500,
    contentType: "image/jpeg",
  }]);
  assert.deepEqual(updates, [{
    bookId: "11111111-1111-4111-8111-111111111111",
    coverPath: "11111111-1111-4111-8111-111111111111/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg",
  }]);
});

test("el informe distingue otra edición, una ficha sin imagen y un fallo de la fuente", async () => {
  const books = [
    { id: "other-edition", title: "Yo, Claudio", author: "Robert Graves", isbn: "9788497596824" },
    { id: "no-image", title: "Libro sin imagen", author: "Autora" },
    { id: "offline", title: "Consulta fallida", author: "Autor" },
  ];
  const result = await runCoverBackfill({ dryRun: true }, {
    persistence: { fetchMissingBooks: async () => books },
    lookup: {
      async searchOpenLibrary(book) {
        if (book.title === "Consulta fallida") throw new Error("Mensaje técnico de la fuente");
        if (book.isbn) return [];
        return [{ ...book, id: book.title, source: "Open Library", url: "https://openlibrary.org/",
          ...(book.title === "Yo, Claudio" ? { isbn: "9788497592208", coverId: 555 } : {}) }];
      },
      searchGoogleBooks: async () => [],
      getOpenLibraryDetails: async () => ({}),
      downloadCover: async () => { assert.fail("No se debe descargar una portada de otra edición."); },
    },
  });
  assert.deepEqual(result.results.map(({ status }) => status), ["not-found", "not-found", "error"]);
  assert.match(result.results[0].reason, /otro ISBN/);
  assert.match(result.results[1].reason, /no proporciona una imagen/);
  assert.match(result.results[2].reason, /No se pudo completar la consulta a Open Library/);
  assert.equal(result.errors, 1);
});

test("la búsqueda del panel exige permiso, usa la sesión de Supabase y no pisa una portada concurrente", async (t) => {
  const origin = "https://supabase.example.test";
  const bookId = "11111111-1111-4111-8111-111111111111";
  const isbn = "9788497596824";
  const png = makePng(300, 450);
  const patches = [];
  let coverImage = "";
  let concurrentCover;
  let noMatches = false;
  let calls = 0;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  t.after(() => {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  });

  t.mock.method(globalThis, "fetch", async (input, init) => {
    calls++;
    const url = new URL(input);
    const headers = new Headers(init.headers);
    if (url.pathname === "/rest/v1/rpc/can_edit_catalog") {
      assert.equal(url.origin, origin);
      return Response.json(headers.get("authorization") === "Bearer editor-session");
    }
    if (url.hostname === "openlibrary.org" && url.pathname === "/search.json") {
      if (noMatches) return Response.json({ docs: [] });
      assert.equal(url.searchParams.get("isbn"), isbn);
      return Response.json({ docs: [{ key: "/works/OL1W", title: "Dune", author_name: ["Frank Herbert"],
        editions: { docs: [{ key: "/books/OL1M", isbn: [isbn], cover_i: 555 }] } }] });
    }
    if (url.hostname === "covers.openlibrary.org" || url.pathname.startsWith("/storage/v1/object/public/book-covers/")) {
      assert.equal(headers.has("authorization"), false);
      return new Response(png, { headers: { "content-type": "image/png" } });
    }
    assert.equal(url.origin, origin);
    assert.equal(headers.get("authorization"), "Bearer editor-session");
    if (url.pathname.startsWith("/storage/v1/object/book-covers/")) {
      assert.equal(init.method, "POST");
      return Response.json({ Key: url.pathname });
    }
    assert.equal(url.pathname, "/rest/v1/books");
    assert.equal(url.searchParams.get("id"), `eq.${bookId}`);
    assert.equal(url.searchParams.get("or"), "(cover_image.is.null,cover_image.eq.)");
    if (init.method === "PATCH") {
      const patch = JSON.parse(init.body);
      patches.push(patch);
      if (concurrentCover) coverImage = concurrentCover;
      if (coverImage) return Response.json([]);
      coverImage = patch.cover_image;
      return Response.json([{ id: bookId, cover_image: coverImage }]);
    }
    return Response.json(coverImage ? [] : [noMatches
      ? { id: bookId, title: "Otra ficha", author: "Autora", cover_image: coverImage }
      : { id: bookId, title: "Dune", author: "Frank Herbert", isbn, cover_image: coverImage }]);
  });

  function request(token, id = bookId) {
    return searchAdminCover(new Request(`http://localhost/api/admin/cover-backfill?bookId=${id}`, {
      method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {},
    }));
  }

  assert.equal((await request()).status, 401);
  assert.equal(calls, 0);
  assert.equal((await request("reader-session")).status, 403);
  assert.equal((await request("editor-session", "invalid")).status, 400);
  assert.equal(calls, 2);

  const result = await (await request("editor-session")).json();
  assert.equal(result.status, "updated");
  assert.match(result.coverPath, new RegExp(`^${bookId}/[0-9a-f-]{36}\\.png$`));
  assert.equal(result.coverImage, `${origin}/storage/v1/object/public/book-covers/${result.coverPath}`);
  assert.deepEqual(patches, [{ cover_image: result.coverPath }]);
  assert.deepEqual(await (await request("editor-session")).json(), { status: "skipped-existing" });

  coverImage = null;
  concurrentCover = `${bookId}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`;
  assert.deepEqual(await (await request("editor-session")).json(), { status: "skipped-existing" });
  assert.equal(patches.length, 2);
  assert.equal(coverImage, concurrentCover);

  coverImage = null;
  noMatches = true;
  assert.deepEqual(await (await request("editor-session")).json(), {
    status: "not-found", reason: "Open Library no devolvió resultados para este libro.",
  });
  assert.equal(patches.length, 2);
});
