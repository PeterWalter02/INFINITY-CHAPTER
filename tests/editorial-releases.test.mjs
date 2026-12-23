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

test("reads every page of eligible releases, including past the former limit of 20", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-not-a-credential";
  const today = "2026-12-23";
  const rows = Array.from({ length: 205 }, (_, i) => ({
    id: `book-${i}`, title: `Libro ${i}`, author: "Autoría", genre: "fantasia", tone: "sage",
    book_genres: [], release_date: i < 50 ? today : "2026-11-12",
  }));
  const offsets = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const { pathname, searchParams } = new URL(input);
    assert.equal(pathname, "/rest/v1/books");
    assert.deepEqual(searchParams.getAll("release_date"), ["not.is.null", `lte.${today}`]);
    assert.equal(searchParams.get("order"), "release_date.desc,id.asc");
    const offset = Number(searchParams.get("offset"));
    const limit = Number(searchParams.get("limit"));
    offsets.push(offset);
    return Response.json(rows.slice(offset, offset + limit));
  });
  const { listReleaseBooks } = await import("../data/supabase-catalog.ts");
  const books = await listReleaseBooks(today);
  assert.deepEqual(offsets, [0, 100, 200]);
  assert.deepEqual(books.map(({ id, releaseDate }) => [id, releaseDate]), rows.map(({ id, release_date }) => [id, release_date]));
});
