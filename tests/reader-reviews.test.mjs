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

const { validateReview } = await import("../data/reader-library.ts");

test("accepts empty reviews and integer ratings from 1 to 5", () => {
  assert.equal(validateReview({ rating: null, review: null }), null);
  for (const rating of [1, 2, 3, 4, 5]) {
    assert.equal(validateReview({ rating, review: "  Una lectura memorable  " }), null);
  }
});

test("rejects ratings outside 1 to 5 and reviews longer than 2000 characters", () => {
  assert.match(validateReview({ rating: 0, review: null }), /1 y 5/);
  assert.match(validateReview({ rating: 6, review: null }), /1 y 5/);
  assert.match(validateReview({ rating: 3.5, review: null }), /1 y 5/);
  assert.match(validateReview({ rating: null, review: "x".repeat(2001) }), /2000/);
});
