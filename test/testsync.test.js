import { test } from "node:test";
import assert from "node:assert/strict";
import { isRunTest, isStationTest, stationIndex, timesIn, extractTests, applyTests } from "../src/testsync.js";

// Wie aus dem PDF-Plan v8 importiert (ohne test-Flag)
const pacing = { t: "Lauf-Pacing-Test", k: "lauf", i: ["15′ Einlaufen und Mobility", "4×1 km mit Jimoh, RPE 8–9, kein Sprint, 2′ Trabpause, alle Splits notieren", "10′ Auslaufen"] };
const bench = { t: "Stationen-Benchmark", k: "station", i: ["SkiErg 1000 m", "Sled Push 50 m", "Sled Pull 50 m", "Burpee Broad Jumps 80 m", "RowErg 1000 m", "Farmers Carry 200 m", "Sandbag Lunges 100 m", "100 Wall Balls"] };

test("Testtage am Titel erkennen, auch ohne Flag", () => {
  assert.ok(isRunTest(pacing));
  assert.ok(isRunTest({ t: "Lauf-Test T", k: "lauf" }));
  assert.ok(!isRunTest({ t: "Schwellenintervall", k: "lauf" }));
  assert.ok(isStationTest(bench));
  assert.ok(isStationTest({ t: "Stationen-Re-Test", k: "station" }));
  assert.ok(!isStationTest({ t: "Aerober Stationszirkel", k: "station" }));
  assert.equal(stationIndex("100 Wall Balls"), 7);
  assert.equal(stationIndex("Sandbag Lunges 100 m"), 6);
  assert.deepEqual(timesIn("3:52 3:55, 3:50/3:58 (RPE 9)"), [232, 235, 230, 238]);
});

test("Handytastatur: Punkt, Komma, Apostroph statt Doppelpunkt", () => {
  assert.deepEqual(timesIn("3.52 3.55 3.50 3.58"), [232, 235, 230, 238]);
  assert.deepEqual(timesIn("3,52 / 3,55"), [232, 235]);
  assert.deepEqual(timesIn("3'52 3′55"), [232, 235]);
  assert.deepEqual(timesIn("RPE 8.5, 1000 m, 3:72"), []);
  assert.deepEqual(extractTests(pacing, ["", "3.52 3.55 3.50 3.58", ""]).lauf, ["3:52", "3:55", "3:50", "3:58"]);
});

test("Pacing-Test: Splits aus der 4×1-km-Zeile, Einlaufzeit wird ignoriert", () => {
  assert.deepEqual(extractTests(pacing, ["15:00", "3:52 3:55 3:50 3:58", ""]), { lauf: ["3:52", "3:55", "3:50", "3:58"] });
  assert.deepEqual(extractTests(pacing, ["", "3:52, 3:55", ""]).lauf, ["3:52", "3:55", "", ""]);
  assert.equal(extractTests(pacing, ["", "gut gelaufen", ""]), null);
});

test("Stationen-Benchmark: je Station die erste Zeit", () => {
  const v = ["4:05", "2:31 schwer!", "", "3:10", "", "1:22", "", "4:40"];
  assert.deepEqual(extractTests(bench, v), { station: { 0: "4:05", 1: "2:31", 3: "3:10", 5: "1:22", 7: "4:40" } });
  assert.equal(extractTests({ t: "Kraft 1", k: "kraft", i: ["Back Squat"] }, ["100"]), null);
});

test("In die Testtabelle schreiben: eigene Spalte, Partner unberührt, onlyEmpty", () => {
  const tests = { lauf: { j: ["4:00", "", "", ""], m: ["3:55", "3:56", "3:57", "3:58"] }, station: { 1: { m: "2:20" } }, trans: [] };
  assert.equal(applyTests(tests, "j", { lauf: ["3:52", "3:55", "", ""] }, { onlyEmpty: true }), 1);
  assert.deepEqual(tests.lauf.j, ["4:00", "3:55", "", ""]);
  assert.equal(applyTests(tests, "j", { lauf: ["3:52", "3:55", "3:50", "3:58"], station: { 1: "2:31" } }), 4);
  assert.deepEqual(tests.lauf.j, ["3:52", "3:55", "3:50", "3:58"]);
  assert.deepEqual(tests.lauf.m, ["3:55", "3:56", "3:57", "3:58"]);
  assert.deepEqual(tests.station[1], { m: "2:20", j: "2:31" });
  assert.equal(applyTests(tests, "j", null), 0);
});

import { parseTimeStrict } from "../src/forecast.js";
import { parseT } from "../src/util.js";
test("Strava-/Eintrags-Übernahme: unplausible Stationszeiten kommen nicht ins Profil, sondern als Hinweis", () => {
  const day = { k: "station", test: true, t: "Stationen-Benchmark", i: ["SkiErg 1000m", "Sled Push", "RowErg 1000m"] };
  const f = extractTests(day, ["1:13", "2:03", "2:56"]);
  assert.deepEqual(f.station, { 1: "2:03" });
  assert.equal(f.rejected.length, 2);
  assert.match(f.rejected[0].reason, /unplausibel schnell/);
  const tests = {};
  applyTests(tests, "j", f);
  assert.equal(tests.station[0], undefined);
  assert.equal(tests.station[1].j, "2:03");
  assert.equal(extractTests(day, ["3:57", "2:03", "3:44"]).rejected, undefined);
});
test("Einheit «357»: Speichern und Prognose lesen dieselbe Zeit (3:57), nicht 5:57", () => {
  assert.equal(parseTimeStrict("357"), 237);
  assert.equal(parseT("357"), 357, "alt: parseT liest 357 s – darf für Stationszeiten nicht mehr benutzt werden");
});

// Re-Test im Team (05.12.2026): Stationen geteilt wie im Rennen → Teamzeiten, keine Solo-Werte
const teamTest = { t: "Stationen-Re-Test (im Team mit Jimoh)", k: "station", joint: true, i: ["SkiErg 1000 m @ 1:49/500 m (Ziel 3:38)", "Sled Push 50 m mit 200 kg (150 kg Platten, Ziel 2:45)", "Sled Pull 50 m mit 155 kg (105 kg Platten, Ziel 3:15)", "Burpee Broad Jumps 80 m (Ziel 2:57)", "RowErg 1000 m @ 1:50/500 m (Ziel 3:40)", "Farmers Carry 200 m mit 2×32 kg (Ziel 1:40)", "Sandbag Lunges 100 m mit 30 kg (Ziel 3:10)", "Wall Balls 100 mit 9 kg auf 3 m (Ziel 4:40)"] };

test("Team-Test: Teamzeiten statt Solo-Werte, Uhr-Splits je Zeile addiert", async () => {
  const { isTeamStationTest, teamTestEntry } = await import("../src/testsync.js");
  assert.ok(isTeamStationTest(teamTest));
  assert.ok(!isTeamStationTest(bench));
  const f = extractTests(teamTest, ["3:40", "1:20 · 1:10", "2:40", "2:20", "3:45", "1:35", "2:50", "3:55"]);
  assert.equal(f.station, undefined);
  assert.equal(f.team[1], "2:30");
  const e = teamTestEntry(f).entry;
  assert.equal(e.st.length, 8);
  assert.ok(e.fresh && e.i === 1 && e.src === "test");
  // Unvollständig: kein Eintrag, fehlende Stationen benannt
  const part = teamTestEntry(extractTests(teamTest, ["3:40", "", "", "", "", "", "", ""]));
  assert.equal(part.entry, null);
  assert.equal(part.missing.length, 7);
});

test("Re-Test 05.12.2026: Uhr-Runden wechseln Station/Pause ab, Stoppuhr mit Hundertsteln", async () => {
  const { testLapTimes } = await import("../src/testsync.js");
  const steps = [];
  for (let r = 0; r < 8; r++) { if (r) steps.push({ kind: "rest" }); steps.push({ kind: "station" }); }
  const laps = [211, 121, 69, 123, 158, 126, 109, 121, 214, 120, 104, 120, 174, 144, 185, 10].map((t) => ({ t }));
  assert.deepEqual(testLapTimes(laps, steps).times.filter((_, k) => !(k % 2)), [211, 69, 158, 109, 214, 104, 174, 185]);
  assert.equal(testLapTimes(laps.slice(0, 9), steps), null); // passt nicht eindeutig: nichts raten
  assert.deepEqual(timesIn("3:29:86 1:01:33 3:29.86"), [210, 61, 210]);
  const f = extractTests(teamTest, ["3:29:86", "202 kg · 1:01", "2:37:94", "1:54:29", "3:32:77", "1:43:06", "2:53:36", "3:29:09"]);
  assert.equal(f.team[1], "1:01"); // frisch schneller als im Rennen: nicht als unplausibel verwerfen
  assert.equal(Object.keys(f.team).length, 8);
});

test("Team-Test: beide Konten bekommen dieselbe Teamzeit (Stoppuhr vor Uhr)", async () => {
  const { pickTeamEntry } = await import("../src/testsync.js");
  // 05.12.2026: Jaimes Uhr (Runden gedrückt) gegen Jimohs Stoppuhr-Einträge
  const uhr = { i: 1, st: ["3:31", "1:09", "2:38", "1:49", "3:34", "1:44", "2:54", "3:05"], fresh: true, src: "test", hand: 0, at: "2026-12-05T18:00:00Z" };
  const stopp = { i: 1, st: ["3:30", "1:01", "2:38", "1:54", "3:33", "1:43", "2:53", "3:29"], fresh: true, src: "test", hand: 8, at: "2026-12-05T19:00:00Z" };
  // Von Hand gestoppt schlägt Uhr-Runden, egal auf welchem Gerät gerechnet wird
  assert.equal(pickTeamEntry(uhr, stopp), stopp);
  assert.equal(pickTeamEntry(stopp, uhr), stopp);
  // Gleich viele Handzeiten: der frühere Eintrag gilt, auf beiden Geräten gleich
  const uhr2 = { ...stopp, hand: 0, at: "2026-12-05T17:00:00Z" };
  assert.equal(pickTeamEntry(uhr, uhr2), uhr2);
  assert.equal(pickTeamEntry(uhr2, uhr), uhr2);
  // Unvollständig, gelöscht oder keine Team-Test-Zeiten zählen nicht
  assert.equal(pickTeamEntry(null, stopp), stopp);
  assert.equal(pickTeamEntry(uhr, { ...stopp, st: stopp.st.slice(0, 7) }), uhr);
  assert.equal(pickTeamEntry(uhr, { off: true, src: "test" }), uhr);
  assert.equal(pickTeamEntry(uhr, { ...stopp, src: undefined }), uhr);
  assert.equal(pickTeamEntry(null, null), null);
});

test("Team-Test-Eintrag merkt sich Handzeiten und Zeitpunkt", async () => {
  const { teamTestEntry } = await import("../src/testsync.js");
  const f = extractTests(teamTest, ["3:29:86", "1:01:33", "2:37:94", "1:54:29", "3:32:77", "1:43:06", "2:53:36", "3:29:09"]);
  const e = teamTestEntry(f, { hand: 8, at: "2026-12-05T13:35:00Z" }).entry;
  assert.deepEqual(e.st, ["3:30", "1:01", "2:38", "1:54", "3:33", "1:43", "2:53", "3:29"]);
  assert.equal(e.hand, 8);
  assert.equal(e.at, "2026-12-05T13:35:00Z");
});

test("applyTests: neuerer Lauftest ersetzt alte Werte auch von der Uhr (lauf_at), älterer nicht", () => {
  const tests = { lauf: { j: ["3:53", "3:58", "3:55", "4:00"] } }; // Oktober, ohne Datum
  const dez = { lauf: ["3:48", "3:45", "3:53", "3:44"] };
  assert.ok(applyTests(tests, "j", dez, { onlyEmpty: true, day: "2026-12-01" }) > 0);
  assert.deepEqual(tests.lauf.j, dez.lauf);
  assert.equal(tests.lauf_at.j, "2026-12-01");
  // derselbe Tag nochmals von der Uhr: Hand-/bestehende Werte bleiben
  tests.lauf.j[0] = "3:47";
  assert.equal(applyTests(tests, "j", dez, { onlyEmpty: true, day: "2026-12-01" }), 0);
  assert.equal(tests.lauf.j[0], "3:47");
  // älterer Testtag (Nachtrag beim Start): ändert nichts, Stationen trotzdem
  assert.equal(applyTests(tests, "j", { lauf: ["4:10", "4:10", "4:10", "4:10"], station: { 0: "3:57" } }, { onlyEmpty: true, day: "2026-10-20" }), 1);
  assert.equal(tests.lauf.j[0], "3:47");
  assert.equal(tests.station[0].j, "3:57");
});
