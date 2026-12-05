import { test } from "node:test";
import assert from "node:assert/strict";
import handler, { same } from "../api/garmin-exchange.js";

const S = "s".repeat(40);
function res() { const o = { code: 0, out: null, h: {} }; o.status = c => (o.code = c, o); o.json = j => (o.out = j, o); o.setHeader = (k, v) => (o.h[k] = v); return o; }

test("garmin-exchange: Geheimwort, Schlüsselprüfung, Weitergabe von Garmins Antwort", async () => {
  const calls = [];
  const oldFetch = globalThis.fetch, oldEnv = process.env.GARMIN_RELAY_SECRET;
  globalThis.fetch = async (u, o) => { calls.push(o); return { ok: true, status: 200, headers: { get: () => "text/plain" }, text: async () => " a.b.c \n" }; };
  process.env.GARMIN_RELAY_SECRET = S;
  try {
    let r = res(); await handler({ method: "GET", headers: {} }, r); assert.equal(r.code, 405);
    r = res(); await handler({ method: "POST", headers: { "x-relay-secret": "falsch" }, body: { apiKey: "x".repeat(20) } }, r);
    assert.equal(r.code, 401); assert.equal(calls.length, 0);
    r = res(); await handler({ method: "POST", headers: { "x-relay-secret": S }, body: { apiKey: "kurz" } }, r); assert.equal(r.code, 400);
    r = res(); await handler({ method: "POST", headers: { "x-relay-secret": S }, body: { apiKey: " abc def ghi jkl mno pqr \n" } }, r);
    assert.deepEqual([r.code, r.out.status, r.out.body], [200, 200, "a.b.c"]);
    assert.equal(calls[0].headers.Authorization, "ApiKey abcdefghijklmnopqr");
    process.env.GARMIN_RELAY_SECRET = S + "\n"; // mit eingefügtem Zeilenumbruch
    r = res(); await handler({ method: "POST", headers: { "x-relay-secret": S }, body: { apiKey: "abcdefghijklmnopqr" } }, r); assert.equal(r.code, 200);
    process.env.GARMIN_RELAY_SECRET = "";
    r = res(); await handler({ method: "POST", headers: {} }, r); assert.equal(r.code, 503);
  } finally { globalThis.fetch = oldFetch; process.env.GARMIN_RELAY_SECRET = oldEnv ?? ""; }
  assert.ok(same("ab", "ab") && !same("ab", "abc") && !same("ab", "ac"));
});
