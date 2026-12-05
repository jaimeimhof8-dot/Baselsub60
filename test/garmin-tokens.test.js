import { test } from "node:test";
import assert from "node:assert/strict";
import { withKey, withLogin, sendTok, putSend, canSend } from "../supabase/functions/garmin/tokens.js";

const KEY = { pak: true, apiKey: "k", access: "a1", refresh: "", clientId: "", exp: 1, rexp: 2 };
const OLD = { access: "o1", refresh: "r1", clientId: "c", exp: 1, rexp: 3 };

test("Schlüssel allein kann nicht senden", () => {
  assert.equal(sendTok(KEY), null);
  assert.equal(canSend(KEY), false);
});

test("alter Login allein sendet selbst", () => {
  assert.equal(sendTok(OLD), OLD);
  assert.equal(canSend(OLD), true);
});

test("alter Login zum Schlüssel dazu: Daten bleiben beim Schlüssel, Login nur fürs Senden", () => {
  const t = withLogin(OLD, KEY);
  assert.equal(t.pak, true);
  assert.equal(t.access, "a1");
  assert.deepEqual(sendTok(t), OLD);
});

test("neuer Schlüssel behält einen vorhandenen alten Login als Sende-Zugang", () => {
  assert.deepEqual(withKey(KEY, OLD).send, OLD);
  assert.deepEqual(withKey(KEY, withLogin(OLD, KEY)).send, OLD);
  assert.equal(withKey(KEY, null).send, undefined);
});

test("ohne Schlüssel ersetzt ein neuer Login den alten", () => {
  assert.deepEqual(withLogin(OLD, { ...OLD, access: "alt" }), OLD);
});

test("erneuerter Sende-Zugang landet am richtigen Ort", () => {
  const fresh = { ...OLD, access: "o2", refresh: "r2" };
  const t = putSend(withLogin(OLD, KEY), fresh);
  assert.equal(t.access, "a1");
  assert.equal(t.send.refresh, "r2");
  assert.deepEqual(putSend(OLD, fresh), fresh);
});

test("kein verschachtelter Sende-Zugang", () => {
  const t = withLogin({ ...OLD, send: OLD }, KEY);
  assert.equal(t.send.send, undefined);
});
