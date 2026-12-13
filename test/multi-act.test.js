import { test } from "node:test";
import assert from "node:assert/strict";
import { lapsDone, lapSets, alignSplits } from "../src/laps.js";
import { simSteps } from "../src/simsteps.js";
import { mergeActs } from "../src/garmin.js";

// Halb-Simulation B (13.12.2026): Einlaufen, Run 5–8 mit Stationen 5–8, Auslaufen
const PLAN = [
  "Einlaufen 600 m @ 5:30/km (3:18) → Steigerungen 4×100 m @ 3:40/km (0:22)",
  "Run 5: 1 km @ 4:05/km (4:05) (Verbot schneller als 4:05/km!) → RowErg 1000 m @ 1:52/500 m (Ziel 3:47, Wechsel bei 350 m und 700 m)",
  "Run 6: 1 km @ 4:05/km (4:05) → Farmers Carry 200 m mit 2×32 kg (Ziel 1:40, 1 Wechsel bei 100 m)",
  "Run 7: 1 km @ 4:05/km (4:05) → Sandbag Lunges 100 m mit 30 kg (Ziel 3:00, Wechsel alle 25 m)",
  "Run 8: 1 km @ 4:05/km (4:05) → Wall Balls 100 mit 9 kg auf 3 m (Ziel 4:40, Aufteilung 20/20/15/15/15/15)",
  "Ziel: Run 5–8 mit Stationen 5–8 unter 32:04 inklusive Wege (Läufe 16:20, Stationen 13:07, Wege 2:37)",
  "Auslaufen 400 m @ 5:30/km (2:12)",
];
const L = (d, t, hr = 150) => ({ d, t, hr });
const warmAct = { id: "g1", src: "garmin", group: "run", date: "2026-12-13", start: "2026-12-13T12:35", laps: [L(600, 205, 130)] };
const mainAct = { id: "g2", src: "garmin", group: "strength", date: "2026-12-13", start: "2026-12-13T12:50",
  laps: [L(1000, 248, 165), L(0, 231, 170), L(1000, 251, 168), L(0, 104, 172), L(1000, 249, 169), L(0, 186, 171), L(1000, 253, 170), L(0, 292, 176), L(400, 140, 150)] };

test("lapsDone: lapsV 4 immer, lapsV 3 nur mit echten Uhr-Runden", () => {
  assert.equal(lapsDone({ src: "garmin", lapsV: 4, laps: [] }), true);
  assert.equal(lapsDone({ src: "garmin", lapsV: 3, laps: [L(1000, 240)] }), true);
  assert.equal(lapsDone({ src: "garmin", lapsV: 3, laps: [] }), false, "Personal API lieferte nichts: nochmals abfragen");
  assert.equal(lapsDone({ src: "garmin", lapsV: 3, laps: [L(1000, 240)], lapsFrom: "series" }), false, "nur geschätzt: nochmals abfragen");
  assert.equal(lapsDone({ src: "garmin", laps: [L(1000, 240)] }), false);
  assert.equal(lapsDone({ src: "strava", lapsV: 4 }), false);
});

test("lapSets: Einzelne Aktivitäten zuerst, dann aneinandergehängt nach Startzeit", () => {
  const sets = lapSets([mainAct, warmAct, { id: "g3", laps: [] }]);
  assert.deepEqual(sets.map((c) => c.id), ["g1", "g2", "g1+g2"]);
  assert.equal(sets[2].laps.length, 10);
  assert.equal(sets[2].act, warmAct);
  assert.deepEqual(lapSets([{ id: "a", start: "1", laps: [L(1, 1)] }, { id: "b", start: "2", laps: [L(1, 1)] }, { id: "c", start: "3", laps: [L(1, 1)] }]).map((c) => c.id),
    ["a", "b", "c", "a+b+c", "a+b", "b+c"]);
});

test("Zwei Aufzeichnungen (Einlaufen separat, Hauptteil auf Zeit): erst zusammen passen sie zum Plan", () => {
  const steps = simSteps(PLAN);
  assert.equal(steps.length, 10);
  assert.equal(alignSplits(mainAct.laps, steps).times, null, "Hauptteil allein: Einlaufen fehlt");
  const hit = lapSets([mainAct, warmAct]).map((c) => ({ c, r: alignSplits(c.laps, steps) })).find((x) => x.r.times);
  assert.equal(hit.c.id, "g1+g2");
  assert.deepEqual(hit.r.times, [205, 248, 231, 251, 104, 249, 186, 253, 292, 140]);
});

test("mergeActs: zweiter Versuch ohne Runden (lapsV 4) ersetzt geschätzte Runden, die Tempo-Kurve füllt sie wieder", () => {
  const n = 300, series = { n, res: 1, t: [], d: [], v: [] };
  for (let i = 0; i < n; i++) { const fast = i >= 100 && i < 200; series.t.push(i); series.v.push(fast ? 450 : 300); series.d.push(i ? series.d[i - 1] + (fast ? 4.5 : 3) : 0); }
  const base = { id: "g9", src: "garmin", group: "run", type: "Run", date: "2026-12-12", time: 1800, dist: 1000, name: "Lauf" };
  const store = { g9: { ...base, series, laps: [L(10, 10)], lapsV: 3, lapsFrom: "series" } };
  assert.equal(lapsDone(store.g9), false);
  mergeActs(store, [{ ...base, laps: [], lapsV: 4 }]);
  assert.equal(store.g9.lapsV, 4);
  assert.equal(lapsDone(store.g9), true);
  assert.equal(store.g9.lapsFrom, "series");
  assert.ok(store.g9.laps.length >= 3);
  mergeActs(store, [{ ...base, laps: [L(1000, 300), L(500, 200)], lapsV: 4 }]);
  assert.deepEqual(store.g9.laps, [L(1000, 300), L(500, 200)], "echte Runden der Uhr ersetzen die geschätzten");
  assert.equal(store.g9.lapsFrom, undefined);
});
