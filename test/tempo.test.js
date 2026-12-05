import { test } from "node:test";
import assert from "node:assert/strict";
import { intervalOf, shiftLine, testAvg, raiseProposal, shiftDays, judgeSession } from "../src/tempo.js";

const L400 = "10×400 m @ 3:45/km (1:30), Trabpause 9×200 m @ 7:00/km (1:24)";
const L1k = "6×1 km @ 4:00/km (4:00), Trabpause 5×200 m @ 6:00/km (1:12), Puls-Ziel Ø unter 182 bpm";
const TEST = "4×1 km @ 3:51/km (3:51) allein auf 400-m-Bahn, manueller Lap (Ziel höchstens 3:51 pro km, entspricht etwa 3:48 pro km im Team), Trabpause 3×200 m @ 7:30/km (1:30)";
const WARM = "Einlaufen 1 km @ 5:30/km (5:30) → Steigerungen 4×100 m @ 3:40/km (0:22)";

test("intervalOf: Intervalle ja, Zone 2 / Steigerungen / Renntempo nein", () => {
  assert.deepEqual(intervalOf(L400), { n: 10, dist: 400, pace: 225, rep: 90 });
  assert.deepEqual(intervalOf("4×1,2 km @ 3:53/km (4:40), Trabpause 3×250 m @ 7:00/km (1:45)"), { n: 4, dist: 1200, pace: 233, rep: 280 });
  assert.equal(intervalOf(WARM), null);
  assert.equal(intervalOf("5 km Zone 2 @ 5:20/km (26:40)"), null);
  assert.equal(intervalOf("4×1 km @ 4:05/km (4:05)"), null);
});

test("shiftLine: nur Intervall-Tempo und Zeit je Wiederholung, Trabpause bleibt", () => {
  assert.equal(shiftLine(L400, 3), "10×400 m @ 3:42/km (1:29), Trabpause 9×200 m @ 7:00/km (1:24)");
  assert.equal(shiftLine(L1k, 3), "6×1 km @ 3:57/km (3:57), Trabpause 5×200 m @ 6:00/km (1:12), Puls-Ziel Ø unter 182 bpm");
  assert.equal(shiftLine(TEST, 3), "4×1 km @ 3:48/km (3:48) allein auf 400-m-Bahn, manueller Lap (Ziel höchstens 3:48 pro km, entspricht etwa 3:45 pro km im Team), Trabpause 3×200 m @ 7:30/km (1:30)");
  assert.equal(shiftLine("3×1,5 km @ 4:10/km (6:15) (mit Jimoh oder allein), Trabpause 2×200 m @ 6:30/km (1:18)", 3), "3×1,5 km @ 4:07/km (6:11) (mit Jimoh oder allein), Trabpause 2×200 m @ 6:30/km (1:18)");
  assert.equal(shiftLine(WARM, 3), WARM);
  assert.equal(shiftLine("Runde 1 frisch ohne Station: 1 km @ 4:05/km (4:05) als Referenz", 3), "Runde 1 frisch ohne Station: 1 km @ 4:05/km (4:05) als Referenz");
});

test("raiseProposal: echte Werte vom 1.12. → 3 s/km", () => {
  const r = raiseProposal({ target: 232, me: ["3:48", "3:45", "3:53", "3:44"], meAt: "2026-12-01", partner: ["3:50", "3:43", "3:51", "3:41"], partnerAt: "2026-12-01", testIso: "2026-12-01", partnerName: "Jimoh" });
  assert.equal(r.delta, 3);
  assert.equal(Math.round(r.slow), 228);
});

test("raiseProposal: Partner fehlt / alt → warten; knapp → bleibt; max. 3", () => {
  const base = { target: 232, me: ["3:48", "3:45", "3:53", "3:44"], meAt: "2026-12-01", testIso: "2026-12-01", partnerName: "Jimoh" };
  assert.ok(raiseProposal({ ...base, partner: ["3:53", "3:59", "3:56", "4:00"], partnerAt: "" }).wait);
  assert.ok(raiseProposal({ ...base, partner: ["3:52", "3:52", "3:51", "3:52"], partnerAt: "2026-12-01" }).none);
  assert.equal(raiseProposal({ ...base, me: ["3:30", "3:30", "3:30", "3:30"], partner: ["3:30", "3:31", "3:30", "3:30"], partnerAt: "2026-12-02" }).delta, 3);
  assert.equal(raiseProposal({ ...base, meAt: "2026-10-20", partner: base.me, partnerAt: "2026-12-01" }), null);
  assert.equal(testAvg(["3:48", "", "", ""]), null);
});

test("shiftDays: nur Lauftage mit Intervall", () => {
  const out = shiftDays([
    { src: 57, k: "lauf", i: [WARM, L400, "Auslaufen 1 km @ 5:30/km (5:30)"] },
    { src: 59, k: "lauf", i: ["5 km Zone 2 @ 5:20/km (26:40)"] },
    { src: 58, k: "kraft", i: ["Runde 2: Sled Pull 25 m → 1 km @ 4:05/km (4:05)"] },
  ], 3);
  assert.equal(out.length, 1);
  assert.equal(out[0].src, 57);
  assert.equal(out[0].old[1], L400);
  assert.equal(out[0].lines[1], "10×400 m @ 3:42/km (1:29), Trabpause 9×200 m @ 7:00/km (1:24)");
  assert.equal(out[0].lines[0], WARM);
});

test("judgeSession: geschafft, zu langsam, zu hart, Puls, keine Daten", () => {
  const line = "6×1 km @ 3:57/km (3:57), Trabpause 5×200 m @ 6:00/km (1:12), Puls-Ziel Ø unter 182 bpm";
  assert.equal(judgeSession({ line, val: "6×1 km: 3:56 · 3:57 (Ø 3:57/km)", rpe: 8, hr: 178 }).verdict, "ok");
  assert.equal(judgeSession({ line, val: "6×1 km: 4:02 · 4:01 (Ø 4:01/km)", rpe: 8 }).verdict, "back");
  assert.equal(judgeSession({ line, val: "(Ø 3:57/km)", rpe: 9 }).verdict, "back");
  assert.match(judgeSession({ line, val: "(Ø 3:56/km)", rpe: 8, hr: 185 }).why, /Puls Ø 185/);
  assert.equal(judgeSession({ line, rpe: 7 }).verdict, "ok");
  assert.equal(judgeSession({ line }), null);
  // 400er ohne Ø: Zeiten je Wiederholung
  assert.equal(judgeSession({ line: "10×400 m @ 3:42/km (1:29), Trabpause 9×200 m @ 7:00/km (1:24)", val: "1:29 1:28 1:30 1:29" }).verdict, "ok");
  assert.equal(judgeSession({ line: "10×400 m @ 3:42/km (1:29), Trabpause 9×200 m @ 7:00/km (1:24)", val: "1:33 1:34 1:33" }).verdict, "back");
});
