import { test } from "node:test";
import assert from "node:assert/strict";
import { autoPlan, fingerprint } from "../src/garmin-auto.js";

const STEPS = [{ kind: "interval", dist: 5000, pace: 320 }];
const run = (iso, extra = {}) => ({ iso, name: "HYROX Lockerer Lauf", steps: STEPS, skipped: [], run: true, ...extra });
const FP = fingerprint("HYROX Lockerer Lauf", STEPS);
const TODAY = "2026-12-05";

test("neuer Lauf wird gesendet", () => {
  const r = autoPlan({ days: [run("2026-12-06")], sent: {}, today: TODAY });
  assert.deepEqual(r.send, [{ iso: "2026-12-06", name: "HYROX Lockerer Lauf", steps: STEPS, fp: FP }]);
  assert.deepEqual(r.del, []);
});

test("schon gesendet und gleich: nichts", () => {
  const r = autoPlan({ days: [run("2026-12-06")], sent: { "2026-12-06": { id: 7, fp: FP } }, today: TODAY });
  assert.deepEqual(r, { send: [], del: [], drop: [] });
});

test("geändert: altes löschen, neues senden", () => {
  const r = autoPlan({ days: [run("2026-12-06")], sent: { "2026-12-06": { id: 7, fp: "alt" } }, today: TODAY });
  assert.deepEqual(r.del, [{ iso: "2026-12-06", id: 7 }]);
  assert.equal(r.send.length, 1);
});

test("Lauf weg (Ruhetag): nur löschen", () => {
  const r = autoPlan({ days: [{ iso: "2026-12-06", name: "HYROX Ruhetag", steps: [], skipped: [], run: false }], sent: { "2026-12-06": { id: 7, fp: FP } }, today: TODAY });
  assert.deepEqual(r.del, [{ iso: "2026-12-06", id: 7 }]);
  assert.deepEqual(r.send, []);
});

test("teilweise erkannt: nie senden", () => {
  const r = autoPlan({ days: [run("2026-12-06", { skipped: ["x"] })], sent: {}, today: TODAY });
  assert.deepEqual(r.send, []);
});

test("teilweise erkannt, früher gesendet: alte Fassung löschen", () => {
  const r = autoPlan({ days: [run("2026-12-06", { skipped: ["x"] })], sent: { "2026-12-06": { id: 7, fp: "alt" } }, today: TODAY });
  assert.deepEqual(r.del, [{ iso: "2026-12-06", id: 7 }]);
  assert.deepEqual(r.send, []);
});

test("vergangene Tage nur aus Liste", () => {
  const r = autoPlan({ days: [], sent: { "2026-12-01": { id: 3, fp: FP } }, today: TODAY });
  assert.deepEqual(r.drop, ["2026-12-01"]);
  assert.deepEqual(r.del, []);
});

test("Lauf verschoben: alter Tag gelöscht, neuer Tag gesendet", () => {
  const r = autoPlan({ days: [{ iso: "2026-12-06", name: "x", steps: [], skipped: [], run: false }, run("2026-12-08")], sent: { "2026-12-06": { id: 7, fp: FP } }, today: TODAY });
  assert.deepEqual(r.del, [{ iso: "2026-12-06", id: 7 }]);
  assert.deepEqual(r.send.map((s) => s.iso), ["2026-12-08"]);
});

test("Fingerabdruck: gleich bei gleichem Namen und Schritten, anders bei anderem Tempo", () => {
  assert.equal(fingerprint("A", STEPS), fingerprint("A", [{ kind: "interval", dist: 5000, pace: 320 }]));
  assert.notEqual(fingerprint("A", STEPS), fingerprint("A", [{ kind: "interval", dist: 5000, pace: 317 }]));
});
