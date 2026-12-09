import { test } from "node:test";
import assert from "node:assert/strict";
import { lapsFromSeries, fillSeriesLaps } from "../src/series-laps.js";
import { runBlocks } from "../src/laps.js";
import { mergeActs } from "../src/garmin.js";

// Nachgebaute Laufband-Einheit (1 Punkt je Sekunde, Tempo in cm/s): Einlaufen, 4×100 m Steigerung, Stand, 10×400 m mit Trabpause, Auslaufen
function series() {
  const parts = [[280, 360]];
  for (let k = 0; k < 4; k++) parts.push([21, 480], [30, 300]);
  parts.push([90, 0]);
  for (let k = 0; k < 10; k++) parts.push([90, 440], [k < 9 ? 85 : 30, 225]);
  parts.push([300, 280]);
  const s = { n: 0, res: 1, t: [], d: [], v: [], hr: [] };
  let d = 0, i = 0;
  for (const [sec, v] of parts) for (let q = 0; q < sec; q++, i++) {
    const vv = v ? v + ((i * 37) % 21) - 10 : 0; // kleines, festes Rauschen
    d += vv / 100;
    s.t.push(i); s.d.push(Math.round(d)); s.v.push(vv); s.hr.push(v > 400 ? 172 : 150);
  }
  s.n = s.t.length;
  return s;
}
const PLAN = [
  "Einlaufen 1 km @ 5:30/km (5:30) → Steigerungen 4×100 m @ 3:40/km (0:22)",
  "10×400 m @ 3:45/km (1:30), Trabpause 9×200 m @ 7:00/km (1:24)",
  "Auslaufen 1 km @ 5:30/km (5:30)",
];

test("lapsFromSeries: Laufband ohne Runden -> Abschnitte, die runBlocks als Einlaufen/Steigerungen/Intervalle erkennt", () => {
  const laps = lapsFromSeries(series());
  const r = runBlocks(laps, PLAN);
  assert.ok(r, "Blöcke erkannt");
  assert.deepEqual(r.blocks.map((b) => [b.label, b.reps.length]), [["Steigerung", 4], ["400 m", 10]]);
  assert.equal(r.label[0], "Einlaufen");
  assert.equal(r.label[r.label.length - 1], "Auslaufen");
  for (const b of r.blocks[1].reps) assert.ok(b.d >= 360 && b.d <= 420, `Intervall ${b.d} m`);
});

test("lapsFromSeries: zu kurz, zu grob oder ohne Tempo -> keine Runden", () => {
  assert.deepEqual(lapsFromSeries(null), []);
  assert.deepEqual(lapsFromSeries({ t: [0, 1], d: [0, 3], v: [300, 300] }), []);
  assert.deepEqual(lapsFromSeries({ ...series(), res: 10 }), []);
  const flat = series(); flat.v = flat.v.map(() => 300);
  assert.deepEqual(lapsFromSeries(flat), [], "gleichmässiger Lauf: keine schnellen Abschnitte");
});

test("fillSeriesLaps: nur Läufe ohne echte Runden; mergeActs setzt sie und echte Runden ersetzen sie", () => {
  const real = [{ d: 1000, t: 300 }];
  assert.equal(fillSeriesLaps({ group: "run", series: series(), laps: real }), false);
  assert.equal(fillSeriesLaps({ group: "strength", series: series() }), false);
  const store = {};
  const a = { id: "g1", src: "garmin", group: "run", type: "Run", date: "2026-12-08", start: "2026-12-08T20:43", time: 2487, dist: 7748, series: series() };
  mergeActs(store, [a], "2026-10-01");
  assert.equal(store.g1.lapsFrom, "series");
  assert.ok(store.g1.laps.length > 20);
  mergeActs(store, [{ ...a, series: undefined }], "2026-10-01");
  assert.equal(store.g1.lapsFrom, "series", "ohne neue Runden bleiben die Ersatz-Runden");
  mergeActs(store, [{ ...a, series: undefined, laps: real, lapsV: 3 }], "2026-10-01");
  assert.deepEqual(store.g1.laps, real);
  assert.equal(store.g1.lapsFrom, undefined);
});
