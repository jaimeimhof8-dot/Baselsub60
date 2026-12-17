import { test } from "node:test";
import assert from "node:assert/strict";
import { renumberRounds, moveLine } from "../src/rounds.js";

const DAY = [
  "Einlaufen 600 m @ 5:30/km (3:18)",
  "Runde 1 frisch ohne Station: 1 km @ 4:05/km (4:05) als Referenz",
  "Runde 2: Burpee Broad Jumps 40 m (Ziel 1:33, 0 s Übergang in den Lauf) → 1 km @ 4:05/km (4:05), 15 s Pause",
  "Runde 3: Sled Push 50 m mit 200 kg (Ziel 2:10) → 1 km @ 4:05/km (4:05), 15 s Pause",
  "Runde 4: Burpee Broad Jumps 40 m (Ziel 1:33) → 1 km @ 4:05/km (4:05), 15 s Pause",
  "Runde 5: Sled Push 50 m mit 200 kg (Ziel 2:10) → 1 km @ 4:05/km (4:05), 15 s Pause",
  "Auslaufen 600 m @ 5:30/km (3:18)",
];

test("Sled Push vor Burpees: nach dem Tauschen stimmen die Runden-Nummern", () => {
  const moved = moveLine(moveLine(DAY, 3, -1), 5, -1);
  const out = renumberRounds(moved);
  assert.match(out[2], /^Runde 2: Sled Push/);
  assert.match(out[3], /^Runde 3: Burpee/);
  assert.match(out[4], /^Runde 4: Sled Push/);
  assert.match(out[5], /^Runde 5: Burpee/);
  assert.equal(out[1], DAY[1]); // «Runde 1 frisch …» ohne Doppelpunkt bleibt
  assert.equal(out[0], DAY[0]);
});

test("Aufgeteilte Runde (Station + Lauf) behält die gemeinsame Nummer", () => {
  const out = renumberRounds(["Runde 3: Sled Push (Ziel 2:10)", "Runde 3: 1 km @ 4:05/km (4:05)", "Runde 2: Burpees (Ziel 1:33)", "Runde 2: 1 km @ 4:05/km (4:05)"]);
  assert.deepEqual(out.map((t) => t.slice(0, 9)), ["Runde 2: ", "Runde 2: ", "Runde 3: ", "Runde 3: "]);
});

test("Ohne Runden oder mit nur einer bleibt alles gleich; Verschieben am Rand ändert nichts", () => {
  assert.deepEqual(renumberRounds(["Back Squat 4×5", "Plank"]), ["Back Squat 4×5", "Plank"]);
  assert.deepEqual(renumberRounds(["Runde 4: x"]), ["Runde 4: x"]);
  assert.deepEqual(moveLine(["a", "b"], 0, -1), ["a", "b"]);
  assert.deepEqual(moveLine(["a", "b"], 1, -1), ["b", "a"]);
});

test("Simulation «Run N:» wird ebenso nummeriert", () => {
  assert.deepEqual(renumberRounds(["Run 2: 1 km → Sled Push", "Run 1: 1 km → SkiErg"]), ["Run 1: 1 km → Sled Push", "Run 2: 1 km → SkiErg"]);
});
