import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReps, repText } from "../src/dashboard.js";
import { planBlocks, runBlocks, blockSummary } from "../src/laps.js";
import { splitPhases } from "../src/session-dash.js";

// Echte Runden (Strava) vom 08.12.2026: Einlaufen, 4×100 m Steigerungen, 10×400 m mit Trabpause, Auslaufen (Lap manuell)
const LAPS = [
  [972, 275, 146], [11, 79, 121], [100, 21, 140], [99, 34, 147], [95, 21, 156], [96, 32, 160], [91, 21, 161], [96, 34, 157], [96, 22, 162], [16, 97, 130],
  [374, 89, 161], [178, 68, 161], [367, 84, 172], [179, 64, 166], [369, 86, 173], [176, 73, 164], [366, 84, 176], [183, 76, 163], [366, 84, 174], [184, 78, 167],
  [354, 83, 176], [175, 81, 166], [353, 83, 174], [176, 83, 166], [353, 83, 176], [182, 81, 167], [357, 82, 178], [185, 85, 169], [356, 79, 180], [840, 360, 158], [2, 2, 161],
].map(([d, t, hr]) => ({ d, t, hr }));
const PLAN = [
  "Einlaufen 1 km @ 5:30/km (5:30) → Steigerungen 4×100 m @ 3:40/km (0:22)",
  "10×400 m @ 3:45/km (1:30), Trabpause 9×200 m @ 7:00/km (1:24)",
  "Auslaufen 1 km @ 5:30/km (5:30)",
];

test("parseReps: Hauptblock statt erster Zeile, Trabpause zählt nicht", () => {
  assert.deepEqual(parseReps(PLAN.join("\n")), { n: 10, dist: 400 });
  assert.deepEqual(parseReps(PLAN[1]), { n: 10, dist: 400 });
  assert.deepEqual(parseReps(PLAN[0]), { n: 4, dist: 100 });
  assert.deepEqual(parseReps("4×1 km @ 3:57/km, Trabpause 3×300 m @ 6:30/km"), { n: 4, dist: 1000 });
  assert.equal(repText(PLAN), PLAN[0] + "\n" + PLAN[1]);
});

test("planBlocks: Steigerungen und Intervalle in Plan-Reihenfolge", () => {
  assert.deepEqual(planBlocks(PLAN).map((b) => [b.n, b.dist, b.label]), [[4, 100, "Steigerung"], [10, 400, "400 m"]]);
});

test("runBlocks: echter Lauf vom 08.12. – 4 Steigerungen und 10×400 erkannt", () => {
  const r = runBlocks(LAPS, PLAN);
  assert.ok(r);
  assert.deepEqual(r.blocks.map((b) => b.reps.map((x) => x.i)), [[2, 4, 6, 8], [10, 12, 14, 16, 18, 20, 22, 24, 26, 28]]);
  assert.equal(r.phase[0], "warm");
  assert.equal(r.phase[1], "rest");
  assert.equal(r.phase[3], "rest");
  assert.equal(r.phase[11], "rest");
  assert.equal(r.phase[29], "cool");
  assert.equal(r.label[2], "Steigerung 1");
  assert.equal(r.label[28], "400 m 10");
  assert.equal(r.label[11], "Trabpause");
});

test("blockSummary: beide Blöcke als Text", () => {
  assert.equal(blockSummary({ laps: LAPS }, PLAN), "4×100 m: 0:21 · 0:21 · 0:21 · 0:22 | 10×400 m: 1:29 · 1:24 · 1:26 · 1:24 · 1:24 · 1:23 · 1:23 · 1:23 · 1:22 · 1:19 (Ø 3:52/km)");
});

test("splitPhases: Ablauf mit mehreren Blöcken statt «alles nach den Steigerungen ist Auslaufen»", () => {
  const ph = splitPhases(LAPS, { planText: repText(PLAN) });
  assert.equal(ph.mode, "plan-blocks");
  assert.equal(ph.conf, "sure");
  assert.equal(ph.phase.filter((x) => x === "work").length, 14);
  assert.equal(ph.phase[12], "work");
  assert.equal(ph.label[12], "400 m 2");
});

test("Nur ein Block oder Runden passen nicht: keine Block-Erkennung", () => {
  assert.equal(runBlocks(LAPS, [PLAN[1]]), null);
  assert.equal(runBlocks([{ d: 7748, t: 2524 }], PLAN), null);
});
