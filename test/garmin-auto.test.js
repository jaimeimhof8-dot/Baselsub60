import { test } from "node:test";
import assert from "node:assert/strict";
import { autoPlan, fingerprint, createSender, sureNotSent } from "../src/garmin-auto.js";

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
  assert.deepEqual(r, { send: [], del: [], drop: [], unsure: [] });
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

/* ---------- Kein doppeltes Workout (README «bewusst offen», 05.12.) ---------- */

// Nachgebauter Garmin-Kalender: welche Workouts liegen wirklich drin. Antworten kommen verzögert, damit sich Abläufe überholen können.
function fakeGarmin({ lose = 0 } = {}) {
  const live = new Map();
  let next = 1;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const invoke = async (b) => {
    await tick();
    if (b.action === "push-workout") {
      const id = next++;
      live.set(id, b.date);
      await tick();
      if (lose-- > 0) throw Object.assign(new Error("Garmin nicht erreichbar"), { code: "garmin_down", status: 502 });
      return { workoutId: id, scheduled: true };
    }
    if (b.action === "delete-workout") { live.delete(b.workoutId); return { ok: true }; }
  };
  const onDay = (iso) => [...live].filter(([, d]) => d === iso).map(([id]) => id);
  return { invoke, onDay };
}
function store() {
  const sent = {};
  return { sent, getSent: () => sent, setSent: (iso, v) => { if (v) sent[iso] = v; else delete sent[iso]; }, save: () => {} };
}
const DAY = run("2026-12-06");

test("Unklarer Stand (pending ohne ID): nicht nochmals senden, nicht löschen, melden", () => {
  const r = autoPlan({ days: [DAY], sent: { "2026-12-06": { fp: FP, pending: 1 } }, today: TODAY });
  assert.deepEqual(r, { send: [], del: [], drop: [], unsure: ["2026-12-06"] });
});

test("Knopf während die Automatik denselben Tag sendet: am Ende genau ein Workout", async () => {
  const g = fakeGarmin(), st = store();
  const snd = createSender({ invoke: g.invoke, ...st });
  const both = Promise.all([snd.autoSend([DAY], TODAY), snd.pushOne(DAY)]);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(snd.isSending("2026-12-06"), true);
  await both;
  assert.equal(snd.isSending("2026-12-06"), false);
  assert.equal(g.onDay("2026-12-06").length, 1);
  assert.equal(st.sent["2026-12-06"].id, g.onDay("2026-12-06")[0]);
});

test("Automatik zweimal gleichzeitig ausgelöst: nur ein Workout", async () => {
  const g = fakeGarmin(), st = store();
  const snd = createSender({ invoke: g.invoke, ...st });
  await Promise.all([snd.autoSend([DAY], TODAY), snd.autoSend([DAY], TODAY)]);
  assert.equal(g.onDay("2026-12-06").length, 1);
});

test("Antwort von Garmin geht verloren: beim nächsten Abgleich nicht nochmals senden", async () => {
  const g = fakeGarmin({ lose: 1 }), st = store();
  const snd = createSender({ invoke: g.invoke, ...st });
  await assert.rejects(snd.autoSend([DAY], TODAY), /nicht erreichbar/);
  const again = await snd.autoSend([DAY], TODAY);
  assert.equal(g.onDay("2026-12-06").length, 1);
  assert.equal(st.sent["2026-12-06"].pending > 0, true);
  assert.deepEqual(again.unsure, ["2026-12-06"]);
});

test("Sicher nicht angekommen (Login fehlt, offline): Merker weg, später neu senden", async () => {
  const st = store();
  const no = async () => { throw Object.assign(new Error("Senden einrichten"), { code: "send_login", status: 400 }); };
  await assert.rejects(createSender({ invoke: no, ...st }).autoSend([DAY], TODAY));
  assert.deepEqual(st.sent, {});
  const g = fakeGarmin();
  await createSender({ invoke: g.invoke, ...st }).autoSend([DAY], TODAY);
  assert.equal(g.onDay("2026-12-06").length, 1);
});

test("sureNotSent: nur Fehler vor dem Anlegen gelten als sicher", () => {
  assert.equal(sureNotSent(new TypeError("offline")), true);
  for (const code of ["send_login", "not_connected", "bad_workout", "bad_request"]) assert.equal(sureNotSent({ code }), true, code);
  for (const code of ["garmin_down", "server", "relogin", "rate", ""]) assert.equal(sureNotSent({ code }), false, code);
});

test("Knopf «Nochmals senden» bei unklarem Stand: sendet und merkt sich die neue ID", async () => {
  const g = fakeGarmin(), st = store();
  st.sent["2026-12-06"] = { fp: FP, pending: 1 };
  const r = await createSender({ invoke: g.invoke, ...st }).pushOne(DAY);
  assert.equal(r.scheduled, true);
  assert.deepEqual(st.sent["2026-12-06"], { id: r.workoutId, fp: FP });
});

test("Knopf ersetzt die alte Fassung, teilweise erkannter Lauf wird nicht gemerkt", async () => {
  const g = fakeGarmin(), st = store();
  const snd = createSender({ invoke: g.invoke, ...st });
  await snd.pushOne(DAY);
  await snd.pushOne({ ...DAY, skipped: ["x"] });
  assert.equal(g.onDay("2026-12-06").length, 1);
  assert.deepEqual(st.sent, {});
});
