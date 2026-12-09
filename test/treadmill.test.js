import { test } from "node:test";
import assert from "node:assert/strict";
import { isTreadmill, applyCal, parseSpeed, calFor } from "../src/treadmill.js";
import { mergeActs } from "../src/garmin.js";
import { anSessionModel } from "../src/an-session.js";

const act = () => ({
  id: "g1", name: "Laufbandtraining", group: "run", type: "Run", date: "2026-12-08", time: 2400, dist: 7000, src: "garmin",
  laps: [{ d: 400, t: 100, hr: 160 }, { d: 200, t: 90, hr: 140 }],
  series: { n: 3, res: 1, t: [0, 1, 2], d: [0, 4, 8], v: [400, 400, 400], hr: [150, 151, 152] },
});

test("isTreadmill: Name oder indoor, nur Läufe", () => {
  assert.equal(isTreadmill(act()), true);
  assert.equal(isTreadmill({ group: "run", name: "Treadmill Run" }), true);
  assert.equal(isTreadmill({ group: "run", name: "Basel Laufen", indoor: true }), true);
  assert.equal(isTreadmill({ group: "run", name: "Basel Laufen" }), false);
  assert.equal(isTreadmill({ group: "ride", name: "Indoor-Radfahren" }), false);
});

test("parseSpeed: km/h und Pace, unplausible Werte -> null", () => {
  assert.equal(parseSpeed("16"), 16);
  assert.equal(parseSpeed("16,5 km/h"), 16.5);
  assert.equal(Math.round(parseSpeed("3:45") * 100) / 100, 16);
  assert.equal(Math.round(parseSpeed("3:45/km") * 100) / 100, 16);
  assert.equal(parseSpeed("abc"), null);
  assert.equal(parseSpeed("45"), null);
  assert.equal(parseSpeed(""), null);
});

test("applyCal skaliert Strecke und Tempo, Zeit und Puls bleiben; Faktor 1 stellt die Uhr-Werte wieder her", () => {
  const a = act();
  applyCal(a, 1.1);
  assert.equal(a.cal, 1.1);
  assert.equal(a.dist, 7700);
  assert.deepEqual(a.laps.map((l) => l.d), [440, 220]);
  assert.deepEqual(a.laps.map((l) => l.t), [100, 90]);
  assert.deepEqual(a.series.v, [440, 440, 440]);
  assert.deepEqual(a.series.d, [0, 4, 9]);
  assert.deepEqual(a.series.hr, [150, 151, 152]);
  applyCal(a, 1.05); // neuer Faktor gilt gegenüber den Rohdaten, nicht zusätzlich
  assert.equal(a.dist, 7350);
  applyCal(a, 1);
  assert.equal(a.cal, undefined);
  assert.equal(a.dist, 7000);
  assert.deepEqual(a.laps.map((l) => l.d), [400, 200]);
});

test("calFor: Faktor aus gemessener Strecke/Zeit und echtem Tempo, auch nach früherer Korrektur", () => {
  // 4000 m in 1000 s = 14,4 km/h laut Uhr, echt 15,84 km/h -> 1,1
  assert.equal(Math.round(calFor({ dist: 4000, dur: 1000, kmh: 15.84 }) * 1000) / 1000, 1.1);
  // bereits mit 1,1 korrigiert (4400 m), echt 15,84 -> bleibt 1,1
  assert.equal(Math.round(calFor({ dist: 4400, dur: 1000, kmh: 15.84, curCal: 1.1 }) * 1000) / 1000, 1.1);
  assert.equal(calFor({ dist: 4000, dur: 1000, kmh: 40 }), null, "Tippfehler");
  assert.equal(calFor({ dist: 0, dur: 1000, kmh: 15 }), null);
});

test("mergeActs: Korrektur bleibt beim nächsten Garmin-Abruf erhalten, auch wenn die Uhr neue Runden liefert", () => {
  const store = { g1: applyCal(act(), 1.1) };
  const fresh = { ...act(), laps: [{ d: 400, t: 100, hr: 161 }] };
  delete fresh.series;
  mergeActs(store, [fresh]);
  assert.equal(store.g1.cal, 1.1);
  assert.equal(store.g1.dist, 7700);
  assert.deepEqual(store.g1.laps.map((l) => l.d), [440]);
  assert.deepEqual(store.g1.series.v, [440, 440, 440], "behaltene Zeitreihe nicht doppelt skaliert");
});

test("Analyse: Laufband ohne eingetragenes Tempo zeigt «Pace geschätzt» statt «verfehlt»", () => {
  const d = { plan: { n: 10, hit: 1, rows: [] } };
  const m0 = anSessionModel({ kind: "interval", act: act(), d });
  assert.equal(m0.headline.status.text, "Pace geschätzt (Laufband)");
  assert.match(m0.dataState.text, /Laufband: Tempo von der Uhr geschätzt/);
  const m1 = anSessionModel({ kind: "interval", act: applyCal(act(), 1.06), d });
  assert.equal(m1.headline.status.text, "9 verfehlt");
  assert.match(m1.dataState.text, /Laufband-Tempo korrigiert/);
});
