import { test } from "node:test";
import assert from "node:assert/strict";
import { phaseOf, routinesFor, minutesFor, progress, weekCount, PHASES, ROUTINES, LAST_CORE, RACE_IDX } from "../src/rehab.js";
import { idxFromDate, dateFromIdx } from "../src/dates.js";
import { readiness } from "../src/adapt.js";

test("Phasen-Grenzen passen zu den Kalenderdaten", () => {
  assert.equal(idxFromDate(new Date(2026, 11, 11)), PHASES[0].from);
  assert.equal(idxFromDate(new Date(2026, 11, 21)), PHASES[1].from);
  assert.equal(idxFromDate(new Date(2027, 0, 4)), PHASES[2].from);
  assert.equal(idxFromDate(new Date(2027, 0, 25)), PHASES[3].from);
  assert.equal(idxFromDate(new Date(2027, 1, 10)), LAST_CORE);
  assert.equal(idxFromDate(new Date(2027, 1, 13)), RACE_IDX);
  for (let k = 1; k < PHASES.length; k++) assert.equal(PHASES[k].from, PHASES[k - 1].to + 1);
});

test("Vor dem Start und am Renntag nichts", () => {
  assert.equal(phaseOf(59), null);
  assert.deepEqual(routinesFor(59), []);
  assert.deepEqual(routinesFor(RACE_IDX), []);
  assert.deepEqual(routinesFor(130), []);
});

test("Phase 1: Routine A an 5 Tagen, nicht Fr und Sa", () => {
  const wk = [63, 64, 65, 66, 67, 68, 69]; // Mo 14.12. – So 20.12.
  assert.equal(dateFromIdx(63).getDay(), 1);
  const withA = wk.filter((i) => routinesFor(i).includes("A"));
  assert.equal(withA.length, 5);
  assert.ok(!routinesFor(67).includes("A")); // Fr
  assert.ok(!routinesFor(68).includes("A")); // Sa
  assert.deepEqual(routinesFor(68), ["mob"]);
});

test("Phase 2: A täglich, B am Mo und Do", () => {
  assert.deepEqual(routinesFor(70), ["mob", "A", "B"]); // Mo 21.12.
  assert.deepEqual(routinesFor(71), ["mob", "A"]);
  assert.deepEqual(routinesFor(73), ["mob", "A", "B"]); // Do
});

test("Phase 3: Mo B, Do C", () => {
  assert.deepEqual(routinesFor(84), ["mob", "A", "B"]);
  assert.deepEqual(routinesFor(87), ["mob", "A", "C"]);
});

test("Taper: A nur Mo/Mi/Fr und nach dem 10.02. nur Mobility", () => {
  assert.deepEqual(routinesFor(105), ["mob", "A"]); // Mo 25.01.
  assert.deepEqual(routinesFor(106), ["mob"]);
  assert.deepEqual(routinesFor(LAST_CORE), ["mob", "A"]);
  assert.deepEqual(routinesFor(123), ["mob"]); // Fr 12.02.
});

test("Minuten, Fortschritt und Wochenzählung", () => {
  assert.equal(minutesFor(["mob", "A", "B"]), ROUTINES.mob.min + ROUTINES.A.min + ROUTINES.B.min);
  assert.deepEqual(progress(["mob", "A"], { A: 1 }), { n: 2, done: 1 });
  assert.deepEqual(progress(["mob"], undefined), { n: 1, done: 0 });
  const done = { 70: { A: 1, B: 1 }, 71: { A: 1, mob: 1 } };
  assert.deepEqual(weekCount(72, (x) => done[x]), { plan: 9, done: 3 });
});

test("Check-in: Rücken zählt nur, wenn ausgefüllt", () => {
  const base = { sleep: "g", sore: "g", energy: "g", pain: "g" };
  assert.equal(readiness(base), "green");
  assert.equal(readiness({ ...base, back: "g" }), "green");
  // Gelb allein bleibt grün (wie bei den anderen Feldern); die Karte zeigt die Rücken-Anpassung separat
  assert.equal(readiness({ ...base, back: "y" }), "green");
  assert.equal(readiness({ ...base, sleep: "y", energy: "y", back: "y" }), "yellow");
  assert.equal(readiness({ ...base, back: "r" }), "red");
  assert.equal(readiness({ back: "g" }), null);
});

import { parseDose, steps, nextWork, workProgress, ampelOf, nextOpen, REST_SET, REST_ROUND } from "../src/rehab.js";

test("Dosis lesen: Zeit, Seiten, Sätze, Wiederholungen", () => {
  assert.deepEqual(parseDose("60 s"), { sets: 1, secs: 60, sides: 1 });
  assert.deepEqual(parseDose("30 s pro Seite"), { sets: 1, secs: 30, sides: 2 });
  assert.deepEqual(parseDose("3×15 s"), { sets: 3, secs: 15, sides: 1 });
  assert.deepEqual(parseDose("2×8 pro Seite"), { sets: 2, reps: 8, sides: 2 });
  assert.deepEqual(parseDose("2×15"), { sets: 2, reps: 15, sides: 1 });
  assert.deepEqual(parseDose("8 pro Seite"), { sets: 1, reps: 8, sides: 2 });
  assert.deepEqual(parseDose("5 Min."), { sets: 1, secs: 300, sides: 1 });
  assert.deepEqual(parseDose("locker"), { sets: 1, sides: 1 });
});

test("Jede Dosis aller Routinen ist lesbar", () => {
  for (const r of Object.values(ROUTINES))
    for (const [, dose] of r.items) {
      const d = parseDose(dose);
      assert.ok(d.secs || d.reps, `nicht lesbar: ${dose}`);
    }
});

test("Routine A: 2 Runden, Side Plank pro Seite, Pause zwischen den Runden", () => {
  const s = steps("A");
  const work = s.filter((x) => x.kind !== "rest");
  assert.equal(work.length, 10); // (Plank, SP links, SP rechts, Bird Dog, Bridge) × 2
  // Wechselpause nur zwischen zwei Haltezeiten; Bird Dog wird angetippt
  assert.deepEqual(s.filter((x) => x.kind === "rest").map((x) => x.secs), [5, 5, REST_ROUND, 5, 5]);
  assert.equal(work[3].name, "Bird Dog");
  assert.equal(work[3].kind, "reps");
  assert.equal(work[3].side, "pro Seite");
  assert.ok(s.filter((x) => x.kind === "rest" && x.secs === 5).every((x) => x.sw));
  assert.deepEqual(work.slice(1, 3).map((x) => x.side), ["links", "rechts"]);
  assert.equal(work[0].secs, 60);
  assert.equal(work[5].round, 2);
});

test("Routine B: Sätze mit Pause, Wiederholungen ohne Timer", () => {
  const s = steps("B");
  assert.equal(s[0].kind, "reps");
  assert.equal(s[0].reps, 8);
  assert.equal(s[0].side, "pro Seite");
  assert.equal(s[1].kind, "rest");
  assert.equal(s[1].secs, REST_SET);
  const rkc = s.filter((x) => x.name === "RKC-Plank" && x.kind === "hold");
  assert.equal(rkc.length, 3);
  assert.deepEqual(rkc.map((x) => x.set), [1, 2, 3]);
});

test("Fortschritt zählt nur Übungsschritte, nächste Übung überspringt Pausen", () => {
  const s = steps("B");
  assert.equal(nextWork(s, 1), 2);
  assert.deepEqual(workProgress(s, 0), { done: 0, n: s.filter((x) => x.kind !== "rest").length });
  assert.equal(workProgress(s, 2).done, 1);
  assert.equal(workProgress(s, s.length).done, workProgress(s, 0).n);
  assert.deepEqual(steps("gibtsnicht"), []);
});

test("Ampel aus dem Check-in und nächste offene Routine", () => {
  assert.equal(ampelOf(0), "g");
  assert.equal(ampelOf("y"), "y");
  assert.equal(ampelOf("r"), "r");
  assert.equal(ampelOf("x"), null);
  assert.equal(ampelOf("1"), "y");
  assert.equal(ampelOf(2), "r");
  assert.equal(ampelOf(null), null);
  assert.equal(nextOpen(["mob", "A"], { mob: 1 }), "A");
  assert.equal(nextOpen(["mob", "A"], { mob: 1, A: 1 }), null);
});

import { itemsFor, PROGRESSION, SORENSEN } from "../src/rehab.js";

test("Steigerung: Hyper Hold ab Phase 3 länger, vorher Grundform", () => {
  const hh = (i) => itemsFor("B", i).find(([n]) => n === "Hyper Hold")[1];
  assert.equal(hh(70), "2×30 s"); // Phase 2
  assert.equal(hh(84), "2×45 s"); // Phase 3
  assert.equal(hh(undefined), "2×30 s");
  assert.ok(Object.keys(PROGRESSION).length);
  const holds = steps("B", 84).filter((x) => x.name === "Hyper Hold" && x.kind === "hold");
  assert.deepEqual(holds.map((x) => x.secs), [45, 45]);
  assert.deepEqual(steps("B", 70).filter((x) => x.name === "Hyper Hold" && x.kind === "hold").map((x) => x.secs), [30, 30]);
  assert.deepEqual(itemsFor("gibtsnicht", 84), []);
});

test("Routine B mit Hip Hinge, Sørensen-Test als Messpunkt in Phase 1 und 3", () => {
  assert.ok(ROUTINES.B.items.some(([n]) => n === "Hip Hinge mit Stab"));
  assert.ok(!ROUTINES.A.items.some(([n]) => n === "Reverse Plank"));
  assert.ok(PHASES[0].todo.some((x) => x.includes("Sørensen")));
  assert.ok(PHASES[2].todo.some((x) => x.includes("Sørensen")));
  assert.ok(SORENSEN.how.length > 20);
});

test("Warm-up vor dem Training: bewegen statt dehnen, ohne Timer", () => {
  const w = ROUTINES.mob;
  assert.ok(w.title.startsWith("Warm-up"));
  assert.equal(w.items[0][0], "Cat-Camel");
  assert.ok(!w.items.some(([n]) => /Couch|Dehnung/.test(n)));
  const s = steps("mob");
  assert.ok(s.every((x) => x.kind === "reps"));
  assert.equal(s.length, w.items.length);
  assert.deepEqual(routinesFor(68), ["mob"]); // auch am Sim-Tag
});

import { PUMP_STEPS } from "../src/rehab.js";

test("Pump-Hilfe: Reset im Stehen statt Dead Hang", () => {
  assert.equal(PUMP_STEPS.length, 3);
  assert.ok(PUMP_STEPS[0].startsWith("Reset im Stehen"));
  assert.ok(!PUMP_STEPS.some((x) => /Dead Hang|Kind-Position/.test(x)));
});
