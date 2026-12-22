import assert from "node:assert/strict";
import { test } from "node:test";
import { DELETE, GET, PATCH } from "../app/api/admin/users/route.ts";

const id = "a0000000-0000-4000-8000-000000000002";
const headers = { authorization: "Bearer admin-test" };
const request = (query, init) => new Request(`https://app.example.test/api/admin/users${query}`, init);

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-test";

test("the register checks the session and paginates without caching account data", async (t) => {
  const rows = Array.from({ length: 26 }, (_, index) => ({ id: index }));
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.pathname, "/rest/v1/rpc/admin_list_users");
    assert.deepEqual(JSON.parse(init.body), { page_number: 2 });
    if (init.headers.authorization !== headers.authorization) return new Response(null, { status: 403 });
    return Response.json(rows);
  });
  assert.equal((await GET(request(""))).status, 401);
  assert.equal((await GET(request("?page=-1", { headers }))).status, 400);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal((await GET(request("?page=2", { headers: { authorization: "Bearer reader-test" } }))).status, 403);
  const response = await GET(request("?page=2", { headers }));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), { users: rows.slice(0, 25), page: 2, hasNext: true });
});

test("the register reports a missing database function as a migration problem", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ code: "PGRST202" }, { status: 404 }));
  const response = await GET(request("", { headers }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /migración/);
});

test("granting admin access uses the caller's session and handles ineligible accounts", async (t) => {
  let outcome = "unconfirmed";
  const authRequest = (sessionHeaders = headers) => request(`?id=${id}`, { headers: sessionHeaders, method: "PATCH" });
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.pathname, "/rest/v1/rpc/admin_grant_role");
    assert.deepEqual(JSON.parse(init.body), { target_user_id: id });
    assert.equal(init.headers.apikey, "publishable-test");
    if (init.headers.authorization !== headers.authorization) return new Response(null, { status: 403 });
    return Response.json(outcome);
  });
  assert.equal((await PATCH(authRequest({}))).status, 401);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal((await PATCH(authRequest({ authorization: "Bearer reader-test" }))).status, 403);
  assert.equal((await PATCH(authRequest())).status, 409);
  outcome = "not_found";
  assert.equal((await PATCH(authRequest())).status, 404);
  outcome = "granted";
  const response = await PATCH(authRequest());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("deletion keeps administrator accounts protected and removes reader avatars before calling Auth", async (t) => {
  process.env.SUPABASE_SECRET_KEY = "server-test-key";
  let allowed = false;
  let avatarsRemoved = false;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    calls.push(`${init.method} ${url.pathname}`);
    if (url.pathname === "/rest/v1/rpc/admin_user_deletion_status") {
      assert.deepEqual(JSON.parse(init.body), { target_user_id: id });
      assert.equal(init.headers.authorization, headers.authorization);
      return Response.json(allowed ? "allowed" : "protected");
    }
    assert.equal(new Headers(init.headers).get("apikey"), "server-test-key");
    if (url.pathname === "/storage/v1/object/list/profile-avatars") {
      assert.equal(JSON.parse(init.body).prefix, id);
      return Response.json(avatarsRemoved ? [] : [{ id: "file", name: "avatar.png" }]);
    }
    if (url.pathname === "/storage/v1/object/profile-avatars") {
      assert.deepEqual(JSON.parse(init.body).prefixes, [`${id}/avatar.png`]);
      avatarsRemoved = true;
      return Response.json([]);
    }
    assert.equal(url.pathname, `/auth/v1/admin/users/${id}`);
    // Supabase Auth v2 retrieves the account before performing the DELETE.
    if (init.method === "GET") return Response.json({ id });
    assert.equal(init.method, "DELETE");
    assert.ok(avatarsRemoved);
    return Response.json({});
  });

  assert.equal((await DELETE(request("?id=invalid", { headers }))).status, 400);
  assert.equal((await DELETE(request(`?id=${id}`, { headers }))).status, 409);
  assert.deepEqual(calls, ["POST /rest/v1/rpc/admin_user_deletion_status"]);
  allowed = true;
  const response = await DELETE(request(`?id=${id}`, { headers }));
  assert.deepEqual(calls.slice(1), [
    "POST /rest/v1/rpc/admin_user_deletion_status", "POST /storage/v1/object/list/profile-avatars",
    "DELETE /storage/v1/object/profile-avatars", "POST /storage/v1/object/list/profile-avatars",
    `GET /auth/v1/admin/users/${id}`, `DELETE /auth/v1/admin/users/${id}`,
  ]);
  assert.equal(response.status, 204);
});
