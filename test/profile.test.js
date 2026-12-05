import { test } from "node:test";
import assert from "node:assert/strict";
import { colOf, personTests, cleanWeights, partnerProfile } from "../src/profile.js";

const tests = { lauf: { j: ["4:20", "4:18"], m: ["4:30"] }, station: { 0: { j: "3:50", m: "4:05" }, 2: { m: "1:10" } }, trans: ["7", "9"] };

test("Spalte pro Person", () => {
  assert.equal(colOf("Jaime"), "j");
  assert.equal(colOf("Jimoh"), "m");
});

test("Testwerte nur aus der eigenen Spalte", () => {
  const j = personTests(tests, "j"), m = personTests(tests, "m");
  assert.deepEqual(j.lauf, ["4:20", "4:18", "", ""]);
  assert.deepEqual(m.lauf, ["4:30", "", "", ""]);
  assert.equal(j.station[0], "3:50"); assert.equal(m.station[0], "4:05");
  assert.equal(j.station[2], ""); assert.equal(m.station[2], "1:10");
  assert.equal(j.station.length, 8); assert.equal(j.trans.length, 6);
  assert.deepEqual(personTests(undefined, "j").lauf, ["", "", "", ""]);
});

test("Partnerprofil vom Server wird bereinigt", () => {
  const p = partnerProfile({ name: "Jimoh", weights: { "back squat": "90", "x": "<script>", "bench pres": 70 }, tests, updated_at: "2026-10-20T10:00:00Z" });
  assert.deepEqual(p.weights, { "back squat": "90", "bench pres": "70" });
  assert.deepEqual(p.tests.lauf, ["4:30", "", "", ""]);
  assert.equal(partnerProfile(null), null);
  assert.equal(partnerProfile({ name: 5 }), null);
  assert.deepEqual(cleanWeights("kaputt"), {});
});

test("Partnerprofil: Team-Test-Zeiten (simres) nur sauber und vollständig übernehmen", () => {
  const st = ["3:30", "1:01", "2:38", "1:54", "3:33", "1:43", "2:53", "3:29"];
  const p = partnerProfile({ name: "Jimoh", simres: {
    "2026-12-05": { i: 1, st, fresh: true, src: "test", hand: 8, at: "2026-12-05T13:35:00Z" },
    "2026-12-06": { i: 1, st: st.slice(0, 7), src: "test" }, // unvollständig
    "2026-12-07": { i: 0.9, st, src: "sim" }, // eigene Simulation, kein Team-Test
    "2026-12-08": { off: true, src: "test" }, // gelöscht
    "x<script>": { i: 1, st, src: "test" }, // kein Datum
    "2026-12-09": { i: 1, st: ["3:30", "<b>", ...st.slice(2)], src: "test" }, // keine Zeit
  } });
  assert.deepEqual(Object.keys(p.teamTests), ["2026-12-05"]);
  assert.deepEqual(p.teamTests["2026-12-05"], { i: 1, st, fresh: true, src: "test", hand: 8, at: "2026-12-05T13:35:00Z" });
  assert.deepEqual(partnerProfile({ name: "Jimoh" }).teamTests, {});
});
