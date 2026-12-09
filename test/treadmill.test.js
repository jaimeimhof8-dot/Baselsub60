import { test } from "node:test";
import assert from "node:assert/strict";
import { isTreadmill, applyCal, parseSpeed, calFor, planDistPhases } from "../src/treadmill.js";
import { splitPhases } from "../src/session-dash.js";
import { intervalPlan } from "../src/dash-v3.js";
import { repText } from "../src/dashboard.js";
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

// Runden (Strecke/Zeit) des Laufbandlaufs vom 08.12.2026: Einlaufen, 4×100 m, 10×400 m mit Trabpause, Auslaufen. Uhr misst die 400er zu kurz.
const REAL = "977/281 11/36 116/25 100/35 94/20 94/32 85/19 99/35 85/19 24/102 366/83 196/73 358/81 189/68 350/81 194/78 366/83 176/75 364/84 199/82 334/77 193/86 348/81 183/86 338/78 200/88 335/75 196/89 337/73 17/41 824/321"
  .split(" ").map((x) => { const [d, t] = x.split("/"); return { d: +d, t: +t, hr: 160 }; });
const PLAN = ["Einlaufen 1 km @ 5:30/km (5:30)", "Steigerungen 4×100 m @ 3:40/km (0:22)", "10×400 m @ 3:42/km (1:29), Trabpause 9×200 m @ 7:00/km (1:24)", "Auslaufen 1 km @ 5:30/km (5:30)"];

test("intervalPlan: nur der Hauptblock (10×400 m) mit seinem eigenen Zieltempo, Steigerungen zählen nicht", () => {
  const pt = repText(PLAN), p = intervalPlan(splitPhases(REAL, { planText: pt }), pt);
  assert.equal(p.n, 10);
  assert.equal(p.goalPace, 222, "3:42/km aus der 400er-Zeile, nicht 3:40 der Steigerungen");
  assert.deepEqual(p.rows.map((r) => r.li), [10, 12, 14, 16, 18, 20, 22, 24, 26, 28]);
});

test("Laufband: Rundenzeit gegen Zielzeit der geplanten 400 m (1:29) -> alle 10 im Ziel; mit Uhr-Strecke wäre es nur 1", () => {
  const pt = repText(PLAN), ph0 = splitPhases(REAL, { planText: pt }), ph = planDistPhases(ph0);
  assert.equal(ph.tmPlan, true);
  assert.equal(intervalPlan(ph0, pt).hit, 1);
  const p = intervalPlan(ph, pt);
  assert.equal(p.hit, 10);
  assert.deepEqual(p.rows.map((r) => r.goal), Array(10).fill(89));
  assert.deepEqual(p.rows.map((r) => r.t), [83, 81, 81, 83, 84, 77, 81, 78, 75, 73], "Zeiten der Uhr bleiben");
  assert.equal(ph.laps[2].d, 100, "Steigerung mit geplanter Strecke");
  assert.equal(ph0.laps[10].d, 366, "Original-Runden unverändert");
  assert.equal(planDistPhases(splitPhases(REAL.slice(0, 3), {})).tmPlan, undefined, "ohne erkannte Blöcke keine Änderung");
});

test("Analyse: Laufband mit Strecke aus dem Plan wird normal bewertet, ohne Hinweis «geschätzt»", () => {
  const m = anSessionModel({ kind: "interval", act: act(), d: { plan: { n: 10, hit: 10, rows: [] } }, tmPlan: true });
  assert.equal(m.headline.status.text, "alle im Ziel");
  assert.match(m.dataState.text, /Strecke aus dem Plan, Zeit der Uhr/);
});
