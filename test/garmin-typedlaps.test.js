import { test } from "node:test";
import assert from "node:assert/strict";
import { typedLaps, normalizeLaps } from "../supabase/functions/garmin/reduce.js";

test("typedLaps: Workout-Abschnitte werden Runden, RWD_* zählt nicht", () => {
  const raw = { splits: [
    { type: "RWD_RUN", distance: 7000, duration: 2400 },
    { type: "INTERVAL_ACTIVE", distance: 400, duration: 89, averageHR: 170, startTimeGMT: "2026-12-08 19:55:00" },
    { type: "INTERVAL_WARMUP", distance: 1000, duration: 330, averageHR: 140, startTimeGMT: "2026-12-08 19:49:00" },
    { type: "INTERVAL_RECOVERY", distance: 200, duration: 84, averageHR: 160, startTimeGMT: "2026-12-08 19:56:30" },
  ] };
  const laps = normalizeLaps({ lapDTOs: typedLaps(raw) });
  assert.deepEqual(laps.map((l) => [l.d, l.t, l.hr]), [[1000, 330, 140], [400, 89, 170], [200, 84, 160]]);
  assert.equal(laps[0].s, "2026-12-08T19:49:00");
});

test("typedLaps: leere oder unbekannte Antwort gibt keine Runden", () => {
  assert.deepEqual(typedLaps(null), []);
  assert.deepEqual(typedLaps({ foo: 1 }), []);
});
