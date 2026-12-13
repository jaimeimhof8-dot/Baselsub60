// Garmin-/Strava-Runden der Plan-Struktur zuordnen: Plan "2×2 km" ergibt 2 Wiederholungen à 2 km,
// auch wenn die Uhr jeden Kilometer als eigene Runde aufgezeichnet hat (Auto-Lap). Reine Funktionen, ohne DOM.
import { testLapTimes } from "./testsync.js";
import { parseReps, paceOf, repSummary as looseSummary } from "./dashboard.js";
import { mmss } from "./util.js";
import { alignLaps, layoutOk } from "./align.js";

/**
 * Hat der Server die Runden dieser Garmin-Einheit endgültig abgefragt? lapsV 4 = mit Schlüssel und altem Login versucht.
 * lapsV 3 (vor dem 13.12.2026: nur Personal API) zählt nur, wenn echte Uhr-Runden da sind: leer oder nur aus der Tempo-Kurve
 * geschätzt (lapsFrom "series") wird noch einmal abgefragt, weil die Personal API seit dem 05.12. gar keine Runden liefert.
 */
/**
 * Runden-Kandidaten eines Tages für die Übernahme: erst jede Aktivität einzeln, dann zusammenhängende Folgen von Aktivitäten
 * (nach Startzeit, längste zuerst), deren Runden aneinandergehängt werden. Für Tage, an denen eine Einheit in mehrere
 * Aufzeichnungen zerfällt (z. B. Einlaufen separat, Hauptteil auf Zeit, Uhr zwischendurch gestoppt).
 * -> [{id, laps, parts: [Aktivität], act}] (act = erste Aktivität, id bei Folgen «a+b»). Nur Aktivitäten mit Runden.
 */
export function lapSets(acts) {
  const L = (acts || []).filter((a) => a && Array.isArray(a.laps) && a.laps.some((l) => l && l.t > 0))
    .slice().sort((x, y) => String(x.start || x.date || "").localeCompare(String(y.start || y.date || "")));
  const out = L.map((a) => ({ id: a.id, laps: a.laps, parts: [a], act: a }));
  for (let len = L.length; len >= 2; len--)
    for (let i = 0; i + len <= L.length; i++) {
      const parts = L.slice(i, i + len);
      out.push({ id: parts.map((a) => a.id).join("+"), laps: parts.flatMap((a) => a.laps.filter((l) => l && l.t > 0)), parts, act: parts[0] });
    }
  return out;
}

export const lapsDone = (a) => !!a && a.src === "garmin" && (a.lapsV === 4 || (a.lapsV === 3 && Array.isArray(a.laps) && a.laps.length > 0 && a.lapsFrom !== "series"));

/** Wiederholungen aus den Runden, passend zur Plan-Vorgabe ("4×1 km", "2×2 km").
 * Zusammenhängende schnelle Runden werden auf die Plan-Distanz zusammengefasst, langsame (Trabpause, Ein-/Auslaufen) zählen nicht.
 * -> [{d, t, hr}] in zeitlicher Reihenfolge oder null, wenn die Runden nicht zur Vorgabe passen. */
export function segmentRuns(laps, planText) {
  const reps = parseReps(planText);
  if (!reps) return null;
  const shortReps = reps.dist <= 200; // Strides: Uhr misst «100 m» oft als 90–99 m (paceOf verlangt 100 m)
  const L = (laps || []).map((l, i) => ({ ...l, i, p: shortReps && l && l.t && l.d >= reps.dist * 0.6 ? l.t / (l.d / 1000) : paceOf(l) }));
  const valid = L.filter((l) => l.p && l.t >= (reps.dist <= 200 ? 10 : 20));
  if (valid.length < 1) return null;

  // Referenz-Pace: die schnellsten Runden, bis die geplante Gesamtdistanz erreicht ist
  let got = 0, dist = 0, time = 0;
  for (const l of [...valid].sort((a, b) => a.p - b.p)) {
    dist += l.d; time += l.t; got += l.d;
    if (got >= reps.n * reps.dist) break;
  }
  const ref = time / (dist / 1000);
  const fast = (l) => l && l.p && l.p <= ref * 1.12;

  const segs = [];
  let acc = null;
  // Endet eine Folge schneller Runden knapp unter der Plan-Strecke (Lap manuell auf der Bahn, GPS misst 400 m als 355 m), zählt sie trotzdem
  const flush = () => { if (acc && acc.d >= reps.dist * 0.8 && acc.d <= reps.dist * 1.15) segs.push({ d: acc.d, t: acc.t, hr: acc.hrt ? Math.round(acc.hr / acc.hrt) : null, i: acc.last }); };
  for (const l of L) {
    if (!fast(l) || (acc && l.i !== acc.last + 1)) { flush(); acc = null; }
    if (!fast(l)) continue;
    acc = acc || { d: 0, t: 0, hr: 0, hrt: 0, last: l.i };
    acc.d += l.d; acc.t += l.t; acc.last = l.i;
    if (l.hr) { acc.hr += l.hr * l.t; acc.hrt += l.t; }
    if (acc.d >= reps.dist * 0.92) {
      if (acc.d <= reps.dist * 1.15) segs.push({ d: acc.d, t: acc.t, hr: acc.hrt ? Math.round(acc.hr / acc.hrt) : null, i: l.i });
      acc = null;
    }
  }
  flush();
  if (segs.length < Math.min(2, reps.n)) return null;
  // Mehr als geplant: die schnellsten n behalten (der Rest ist Mehrarbeit), Reihenfolge bleibt
  const pick = segs.length > reps.n ? [...segs].sort((a, b) => a.t / a.d - b.t / b.d).slice(0, reps.n).sort((a, b) => a.i - b.i) : segs;
  return pick.map(({ d, t, hr }) => ({ d, t, hr }));
}


const distLabel = (m) => (m >= 1000 ? `${(m / 1000).toString().replace(".", ",")} km` : `${m} m`);

/** Alle Wiederholungs-Blöcke des Plans in Reihenfolge, z. B. «Einlaufen 1 km → Steigerungen 4×100 m» und «10×400 m …, Trabpause 9×200 m»
 * -> [{n, dist, label}] (label «Steigerung» oder die Strecke, z. B. «400 m») */
export function planBlocks(lines) {
  const parts = (Array.isArray(lines) ? lines : [lines]).flatMap((t) => String(t || "").split(/\n|→/));
  return parts.map((t) => ({ t, r: parseReps(t) })).filter((x) => x.r).map(({ t, r }) => ({ n: r.n, dist: r.dist, label: /steigerung/i.test(t) ? "Steigerung" : distLabel(r.dist) }));
}

/**
 * Ablauf einer Lauf-Einheit mit mehreren Blöcken (Einlaufen, Steigerungen, Intervalle mit Trabpause, Auslaufen) aus den Runden der Uhr.
 * Je Block, in Plan-Reihenfolge: Runden mit passender Strecke (±20 %, kurze Steigerungen ±30 %, weil GPS auf der Bahn oft zu kurz misst)
 * und schnellem Tempo (bis 30 % langsamer als die schnellste) sind die Wiederholungen, je Runde eine (Lap manuell gedrückt).
 * Gilt nur bei mindestens zwei Blöcken; findet ein Block keine zwei Wiederholungen, gibt es null (dann bleibt die bisherige Erkennung).
 * -> {laps, blocks: [{n, dist, label, reps: [{i, d, t, hr}]}], phase: ["warm"|"work"|"rest"|"cool"], label: [Text je Runde]} oder null
 */
export function runBlocks(laps, lines) {
  const blocks = planBlocks(lines);
  if (blocks.length < 2) return null;
  const L = (laps || []).filter((l) => l && l.t > 0);
  const out = [];
  let from = 0;
  for (const b of blocks) {
    const short = b.dist <= 200, tol = short ? 0.3 : 0.2;
    const cand = [];
    for (let i = from; i < L.length; i++) {
      const l = L[i];
      if (l.d >= b.dist * (1 - tol) && l.d <= b.dist * (1 + tol) && l.t >= (short ? 8 : 20)) cand.push({ i, p: l.t / (l.d / 1000) });
    }
    if (!cand.length) return null;
    const best = Math.min(...cand.map((c) => c.p));
    const fast = cand.filter((c) => c.p <= best * 1.3);
    const reps = [];
    for (const c of fast) {
      if (reps.length >= b.n) break;
      if (reps.length && c.i - reps[reps.length - 1] > 3) break; // grosse Lücke: der Block ist vorbei
      reps.push(c.i);
    }
    if (reps.length < Math.min(2, b.n)) return null;
    out.push({ ...b, reps: reps.map((i) => ({ i, d: L[i].d, t: L[i].t, hr: L[i].hr || null })) });
    from = reps[reps.length - 1] + 1;
  }
  const phase = L.map(() => "rest"), label = L.map(() => "Pause");
  const first = out[0].reps[0].i, last = out[out.length - 1].reps[out[out.length - 1].reps.length - 1].i;
  const standing = (l) => l.t >= 20 && (l.d || 0) < 0.3 * l.t; // kaum Strecke: stehende Pause
  L.forEach((l, i) => {
    if (i < first && !standing(l)) { phase[i] = "warm"; label[i] = "Einlaufen"; }
    if (i > last && !standing(l)) { phase[i] = "cool"; label[i] = "Auslaufen"; }
  });
  for (const b of out) {
    b.reps.forEach((r, k) => { phase[r.i] = "work"; label[r.i] = `${b.label} ${k + 1}`; });
    for (let i = b.reps[0].i + 1; i < b.reps[b.reps.length - 1].i; i++) if (phase[i] === "rest" && !standing(L[i])) label[i] = "Trabpause";
  }
  return { laps: L, blocks: out, phase, label };
}

/** Kurztext aller Blöcke, z. B. «4×100 m: 0:21 · 0:22 | 10×400 m: 1:29 · 1:24 … (Ø 3:52/km)». Ohne Block-Erkennung "". */
export function blockSummary(act, lines) {
  const r = act && act.laps ? runBlocks(act.laps, lines) : null;
  if (!r) return "";
  return r.blocks.map((b) => {
    const vals = b.reps.map((x) => (b.dist === 1000 ? mmss(x.t / (x.d / 1000)) : mmss(x.t)));
    const d = b.reps.reduce((s, x) => s + x.d, 0), t = b.reps.reduce((s, x) => s + x.t, 0);
    // Steigerungen: Tempo aus GPS auf 100 m ist zu ungenau, nur die Zeiten
    return `${b.reps.length}×${distLabel(b.dist)}: ${vals.join(" · ")}${b.dist > 200 && d ? ` (Ø ${mmss(t / (d / 1000))}/km)` : ""}`;
  }).join(" | ");
}

/** Kurztext wie "2×2 km: 8:05 · 8:09 (Ø 4:03/km)": Struktur aus dem Plan, Zeiten aus den Runden.
 * Bei 1 km pro Wiederholung steht die Pace, sonst die Zeit je Wiederholung. Ohne passende Runden: bisherige Erkennung. */
export function repSummary(act, planText = "") {
  const reps = parseReps(planText);
  const segs = reps && act && act.laps ? segmentRuns(act.laps, planText) : null;
  if (!segs) return looseSummary(act, planText);
  const vals = segs.map((s) => (reps.dist === 1000 ? mmss(s.t / (s.d / 1000)) : mmss(s.t)));
  const avg = segs.reduce((x, s) => x + s.t, 0) / (segs.reduce((x, s) => x + s.d, 0) / 1000);
  return `${segs.length}×${distLabel(reps.dist)}: ${vals.join(" · ")} (Ø ${mmss(avg)}/km)`;
}

/**
 * Lap-Runden der Uhr den Plan-Schritten zuordnen. steps: [{kind: "station"|"run"|"rest"|…}] in Plan-Reihenfolge.
 * Erkannte Abläufe (Mini-Runden < 15 s am Ende, z. B. Stopp nach dem letzten Schritt, werden zuerst abgeschnitten):
 *  "direct" – je Schritt eine Runde (Pausen eingeschlossen)
 *  "work"   – nur die Arbeitsschritte haben Runden, Pausen wurden nicht gelappt
 *  "alt"    – Arbeit und Pause im Wechsel (Lap nach dem Satz, Lap nach der Pause): Arbeit liegt auf den geraden Runden
 * -> {times: [s|null je Schritt], hr: [Puls|null], laps: [Index der Runde|null], mode, count} oder {times: null, count} ohne Treffer.
 * Es wird nichts geraten oder aufgefüllt: ohne passende Rundenzahl gibt es null.
 */
export function alignSplits(laps, steps) {
  const n = (steps || []).length;
  const all = (laps || []).filter((l) => l && l.t > 0);
  if (!n) return { times: null, count: all.length };
  const work = steps.map((st, k) => ({ st, k })).filter((x) => x.st.kind !== "rest");
  const w = work.length;
  const layouts = (L) => {
    // Gleiche Rundenzahl ist kein Beweis (z. B. Absturz nach 16 von 24 Runden = scheinbar «Pausen nicht gelappt»):
    // Strecke, Puls und Dauer müssen passen (layoutOk), und die vorsichtige Zuordnung (alignLaps) muss jedem Schritt mit Zielzeit
    // dieselbe Runde geben und jeden Arbeitsschritt als sicher bestätigen. Pausenzeiten werden nur eingetragen, wenn alignLaps auch
    // sie als sicher meldet, sonst bleiben sie leer. Ohne Zielzeiten kann alignLaps nichts bestätigen: dann zählt nur layoutOk.
    const pick = (idx, mode) => {
      if (!layoutOk(L, steps, idx)) return null;
      const need = idx.some((q, k) => q != null && steps[k].goal > 0) && n * L.length <= 10000;
      const dp = need ? alignLaps(L, steps) : null;
      if (need && (!dp || !idx.every((q, k) => q == null || !(steps[k].goal > 0) || ((dp.sure[k] || steps[k].kind === "rest") && dp.span[k] && dp.span[k][0] === q && dp.span[k][1] === q)))) return null;
      const use = (k, q) => q != null && !(dp && steps[k].kind === "rest" && steps[k].goal > 0 && !dp.sure[k]);
      return { times: idx.map((q, k) => (use(k, q) ? Math.round(L[q].t) : null)), hr: idx.map((q, k) => (use(k, q) ? L[q].hr || null : null)), laps: idx, mode, count: L.length };
    };
    if (L.length === n) return pick(steps.map((_, k) => k), "direct");
    if (w !== n && L.length === w) { const idx = Array(n).fill(null); work.forEach((x, m) => (idx[x.k] = m)); return pick(idx, "work"); }
    if (w > 1 && (L.length === 2 * w || L.length === 2 * w - 1)) { const idx = Array(n).fill(null); work.forEach((x, m) => (idx[x.k] = 2 * m)); return pick(idx, "alt"); }
    return null;
  };
  let T = all.slice();
  const lastGoal = (steps[n - 1] && steps[n - 1].goal) || 0;
  while (T.length > 1 && T[T.length - 1].t < 15 && !(lastGoal > 0 && T[T.length - 1].t >= lastGoal * 0.5)) T = T.slice(0, -1);
  const hit = layouts(T) || layouts(all);
  const L = T;
  return hit || { times: null, count: L.length };
}

/**
 * Tolerante Zuordnung für die Anzeige (nicht für das Eintragen von Zeiten): Stimmt die Rundenzahl nicht genau, werden die Runden
 * nach Zeit dem Plan zugeordnet. Erlaubt sind eine zusammengefasste Doppelrunde (ein Schritt in zwei Runden gelappt), überzählige Runden
 * (Auto-Lap, Stopp) und nicht gelappte Pausen. Fehlt eine Arbeitsrunde oder passen die Zeiten schlecht, gibt es null (nichts geraten).
 * -> {times, hr, laps: Index je Schritt in merged | null, mode: "fuzzy", count, merged: [{d, t, hr}], merges, skipped} oder null
 */
export function alignFuzzy(laps, steps) {
  const n = (steps || []).length;
  let T = (laps || []).filter((l) => l && l.t > 0);
  while (T.length > 1 && T[T.length - 1].t < 15) T = T.slice(0, -1);
  const m = T.length;
  if (!n || !m || Math.abs(m - n) > 3) return null;
  const cost = (s, t) => (s.goal > 0 ? Math.abs(Math.log(t / s.goal)) : 0.35);
  const INF = 1e9;
  const f = Array.from({ length: n + 1 }, () => Array(m + 1).fill(INF));
  const bk = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  f[0][0] = 0;
  const relax = (i, j, c, how, pi, pj) => { if (c < f[i][j]) { f[i][j] = c; bk[i][j] = [how, pi, pj]; } };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const c = f[i][j];
    if (c >= INF) continue;
    if (i < n && j < m) relax(i + 1, j + 1, c + cost(steps[i], T[j].t), "m", i, j);
    if (i < n && j + 1 < m) relax(i + 1, j + 2, c + cost(steps[i], T[j].t + T[j + 1].t) + 0.3, "g", i, j);
    if (j < m) relax(i, j + 1, c + (T[j].t < 45 ? 0.15 : 1.0), "l", i, j);
    if (i < n) relax(i + 1, j, c + (steps[i].kind === "rest" ? 0.1 : 1.5), "s", i, j);
  }
  if (f[n][m] >= INF || f[n][m] > 0.4 * n) return null;
  const asg = Array(n).fill(null);
  let i = n, j = m, skipped = 0, merges = 0;
  while (i > 0 || j > 0) {
    const [how, pi, pj] = bk[i][j];
    if (how === "m") asg[pi] = [pj];
    else if (how === "g") { asg[pi] = [pj, pj + 1]; merges++; }
    else if (how === "l") skipped++;
    i = pi; j = pj;
  }
  if (steps.some((st, k) => st.kind !== "rest" && !asg[k])) return null;
  const merged = [], idx = [];
  asg.forEach((a) => {
    if (!a) { idx.push(null); return; }
    const ls = a.map((x) => T[x]), t = ls.reduce((q, l) => q + l.t, 0), d = ls.reduce((q, l) => q + (l.d || 0), 0);
    const hl = ls.filter((l) => l.hr), ht = hl.reduce((q, l) => q + l.t, 0);
    merged.push({ ...ls[0], t, d, hr: ht ? Math.round(hl.reduce((q, l) => q + l.hr * l.t, 0) / ht) : null });
    idx.push(merged.length - 1);
  });
  return { times: idx.map((k) => (k == null ? null : Math.round(merged[k].t))), hr: idx.map((k) => (k == null ? null : merged[k].hr || null)), laps: idx, mode: "fuzzy", count: m, merged, merges, skipped };
}

/**
 * Prüfbericht für eine Einheit von der Uhr: Was kam wirklich an? Reine Funktion, Grundlage der Anzeige „Garmin-Übernahme“.
 *  laps:      {n, state: "ok" | "wait" | "none"} – Runden da / werden beim nächsten Sync geholt (Garmin, lapsDone falsch) / keine
 *  splits:    nur mit steps (Stationstag): {state: "ok" | "bad" | "none", got, total, mode, count}
 *  intervals: nur mit Intervall-Text im Plan: {state: "ok" | "none", text}
 */
export function watchCheck(act, { steps = null, intervalText = "" } = {}) {
  const laps = (act && act.laps) || [];
  const wait = !!act && act.src === "garmin" && !lapsDone(act);
  const out = { laps: { n: laps.length, state: laps.length ? "ok" : wait ? "wait" : "none" }, splits: null, intervals: null };
  if (steps && steps.length) {
    let total = steps.filter((s) => s.kind !== "rest").length;
    if (!laps.length) out.splits = { state: "none", got: 0, total, mode: null, count: 0 };
    else if (steps.test && testLapTimes(laps, steps)) {
      // Stationen-Test: Runden wechseln Station/Pause ab, alle Stationen eindeutig
      const t = testLapTimes(laps, steps);
      out.splits = { state: "ok", got: t.times.filter((x, k) => x != null && steps[k].kind !== "rest").length, total, mode: "test", count: laps.length };
    } else if (steps.test) {
      // Kein Raten am Testtag: passen die Runden nicht eindeutig, Zeiten von Hand eintragen
      out.splits = { state: "bad", got: 0, total, mode: null, count: laps.length, reason: `Runden wechseln nicht eindeutig Station/Pause ab (erwartet ${total} oder ${2 * total - 1} Runden)` };
    } else {
      const r = alignSplits(laps, steps);
      const dp = r.times ? null : alignLaps(laps, steps);
      // Erster Grund (Arbeitsschritt), warum etwas nicht sicher ist – für die Anzeige in Klartext
      // Optionale Schritte (Einlaufen/Auslaufen in eigener Aktivität), die hier keine Runde haben, zählen nicht mit
      if (dp) total -= steps.filter((s, k) => s.opt && s.kind !== "rest" && !dp.span[k]).length;
      const reason = dp ? (() => { const k = steps.findIndex((st, q) => st.kind !== "rest" && dp.sure[q] === false && dp.why[q]); return k < 0 ? "" : `${steps[k].name || steps[k].kind} (Schritt ${k + 1}): ${dp.why[k]}`; })() : "Runden passen insgesamt nicht zum Plan";
      if (r.times) out.splits = { state: "ok", got: r.times.filter((t, k) => t != null && steps[k].kind !== "rest").length, total, mode: r.mode, count: r.count };
      else if (dp && dp.sure.some((x, k) => x && steps[k].kind !== "rest")) {
        // Nur sicher zugeordnete Schritte zählen; unsichere bleiben leer (nichts raten)
        const got = dp.sure.filter((x, k) => x && steps[k].kind !== "rest").length;
        const unsure = dp.sure.filter((x, k) => x === false && steps[k].kind !== "rest").length;
        out.splits = { state: "ok", got, total, mode: "dp", count: dp.count, tail: dp.tail, unsure, reason, hrUsed: dp.hrUsed };
      } else out.splits = { state: "bad", got: 0, total, mode: null, count: r.count, reason, hrUsed: dp ? dp.hrUsed : false };
    }
  }
  if (intervalText) {
    const text = laps.length ? blockSummary(act, intervalText) || repSummary(act, intervalText) : "";
    out.intervals = { state: text ? "ok" : "none", text };
  }
  return out;
}
