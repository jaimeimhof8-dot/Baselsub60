// Intervall-Tempos nach einem Lauftest anpassen und die erste Einheit mit den neuen Tempos prüfen. Reine Funktionen, ohne DOM.
//
// Regeln (vom User festgelegt, README «Regel für Plan-Anpassungen»):
//  • nur nach einem Lauftest, nur wenn BEIDE schneller als die Vorgabe waren
//  • höchstens 3 s/km, massgebend ist der langsamere Partner (Team-Tempo)
//  • nur Intervalle: Zone 2, Ein-/Auslaufen, Steigerungen, Trabpausen und das Renntempo 4:05 bleiben fest
// Prüfung danach: erste erledigte Einheit mit neuen Tempos. RPE 9+, im Schnitt mehr als 3 s/km zu langsam
// oder Puls über dem Puls-Ziel → Vorschlag «zurück auf die alten Tempos».
import { mmss } from "./util.js";
import { timesIn } from "./testsync.js";

export const MAX_STEP = 3; // s/km pro Anpassung
export const RACE_PACE = 245; // 4:05/km: Renntempo bleibt fest
export const EASY_FROM = 270; // ab 4:30/km: lockeres Tempo, wird nie angepasst
export const SLOW_TOL = 3; // s/km: so viel langsamer als die Vorgabe gilt noch als geschafft
export const RPE_HARD = 9; // ab hier zu hart

const num = (s) => parseFloat(String(s).replace(",", "."));
// Intervall am Anfang eines Abschnitts: "4×1,2 km @ 3:53/km (4:40)"
const REP = /^(\d+)\s*×\s*(\d+(?:,\d+)?)\s*(km|m) @ (\d+):(\d\d)\/km(?: \((\d+):(\d\d)\))?/;

/** Abschnitte einer Planzeile (« → » trennt Schritte). */
const parts = (line) => String(line || "").split(" → ");

/** Intervall-Vorgabe einer Zeile: {n, dist (m), pace (s/km), rep (s)} oder null (kein Intervall, lockeres Tempo, Renntempo). */
export function intervalOf(line) {
  if (/zone 2/i.test(line)) return null;
  for (const p of parts(line)) {
    const m = p.trim().match(REP);
    if (!m) continue;
    const dist = Math.round(num(m[2]) * (m[3] === "km" ? 1000 : 1)), pace = +m[4] * 60 + +m[5];
    if (pace >= EASY_FROM || pace === RACE_PACE) continue;
    return { n: +m[1], dist, pace, rep: m[6] != null ? +m[6] * 60 + +m[7] : Math.round((dist / 1000) * pace) };
  }
  return null;
}

/** Zeile mit um `delta` s/km schnelleren Intervallen (Zeit je Wiederholung neu gerechnet, Trabpause bleibt).
 * Auch «höchstens 3:51 pro km» im selben Abschnitt wird mitgezogen. Ohne Intervall: dieselbe Zeile. */
export function shiftLine(line, delta) {
  if (!delta || /zone 2/i.test(line)) return line;
  return parts(line).map((p) => {
    const lead = p.match(/^\s*/)[0], m = p.slice(lead.length).match(REP);
    if (!m) return p;
    const dist = num(m[2]) * (m[3] === "km" ? 1000 : 1), pace = +m[4] * 60 + +m[5];
    if (pace >= EASY_FROM || pace === RACE_PACE) return p;
    const np = pace - delta, head = `${m[1]}×${m[2]} ${m[3]} @ ${mmss(np)}/km (${mmss(Math.round((dist / 1000) * np))})`;
    let rest = p.slice(lead.length + m[0].length);
    const cut = rest.search(/Trabpause/); // Pausen-Tempo nicht anfassen
    const before = cut < 0 ? rest : rest.slice(0, cut), after = cut < 0 ? "" : rest.slice(cut);
    rest = before.replace(/(\d+):(\d\d) pro km/g, (_, a, b) => `${mmss(+a * 60 + +b - delta)} pro km`) + after;
    return lead + head + rest;
  }).join(" → ");
}

/** Mittel der Laufzeiten (s/km) eines Tests; mind. 3 gültige km-Zeiten (2:30–7:00), sonst null. */
export function testAvg(times) {
  const s = (times || []).flatMap((v) => timesIn(v)).filter((x) => x >= 150 && x <= 420);
  return s.length >= 3 ? s.reduce((a, b) => a + b, 0) / s.length : null;
}

/**
 * Vorschlag nach einem Lauftest.
 * @param {{target: number, me: string[], meAt: string, partner: string[]|null, partnerAt: string, testIso: string, partnerName?: string}} o
 *   target = Vorgabe des Tests (s/km), me/partner = vier km-Zeiten, *At = Datum der Werte (Testtag oder spätere Korrektur von Hand)
 * @returns {{delta, me, partner, slow}|{wait: string}|{none: string}|null}
 */
export function raiseProposal({ target, me, meAt, partner, partnerAt, testIso, partnerName = "Partner" }) {
  const a = testAvg(me);
  if (!target || a == null || !(meAt >= testIso)) return null;
  const b = partnerAt >= testIso ? testAvg(partner) : null;
  if (b == null) return { wait: `Warte auf die Lauftest-Zeiten von ${partnerName}. Die Tempos ändern sich nur, wenn ihr beide schneller wart.` };
  const slow = Math.max(a, b), delta = Math.min(MAX_STEP, Math.floor(target - slow));
  if (delta < 1) return { none: `Vorgabe ${mmss(target)}/km, langsamerer Schnitt ${mmss(slow)}/km: Tempos bleiben.` };
  return { delta, me: a, partner: b, slow };
}

/** Neue Zeilen für die kommenden Lauftage: [{src, old: [Zeilen], lines: [Zeilen]}], nur Tage mit geänderter Zeile. */
export function shiftDays(days, delta) {
  const out = [];
  for (const d of days || []) {
    if (!d || d.k !== "lauf") continue;
    const lines = (d.i || []).map((l) => shiftLine(l, delta));
    if (lines.some((l, j) => l !== d.i[j])) out.push({ src: d.src, old: d.i.slice(), lines });
  }
  return out;
}

/**
 * Erste Einheit mit neuen Tempos beurteilen.
 * @param {{line: string, val?: string, rpe?: number, hr?: number|null}} o  line = Intervall-Zeile (neue Vorgabe), val = Eintrag dazu
 *   («4×1 km: 3:48 · 3:45 … (Ø 3:47/km)» oder Handeintrag), hr = Ø-Puls der Wiederholungen
 * @returns {{verdict: "ok"|"back", why: string}|null} null = noch keine Daten (RPE oder Zeiten fehlen)
 */
export function judgeSession({ line, val, rpe, hr }) {
  const iv = intervalOf(line);
  if (!iv) return null;
  let pace = null;
  const avg = String(val || "").match(/Ø\s*(\d+):(\d\d)\/km/);
  if (avg) pace = +avg[1] * 60 + +avg[2];
  else {
    const t = timesIn(val).filter((x) => x >= iv.rep * 0.6 && x <= iv.rep * 1.6);
    if (t.length) pace = (t.reduce((a, b) => a + b, 0) / t.length) / (iv.dist / 1000);
  }
  const hrMax = (String(line).match(/Puls-Ziel Ø unter (\d+) bpm/) || [])[1];
  const bad = [];
  if (rpe != null && +rpe >= RPE_HARD) bad.push(`RPE ${rpe}`);
  if (pace != null && pace > iv.pace + SLOW_TOL) bad.push(`im Schnitt ${mmss(pace)}/km statt ${mmss(iv.pace)}/km`);
  if (hrMax && hr && hr > +hrMax) bad.push(`Puls Ø ${hr} statt unter ${hrMax}`);
  if (bad.length) return { verdict: "back", why: bad.join(", ") };
  if (rpe == null && pace == null) return null;
  const got = [pace != null ? `Ø ${mmss(pace)}/km (Ziel ${mmss(iv.pace)})` : "", rpe != null ? `RPE ${rpe}` : "", hrMax && hr ? `Puls Ø ${hr}` : ""].filter(Boolean);
  return { verdict: "ok", why: got.join(", ") };
}
