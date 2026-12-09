// Laufband-Korrektur: Auf dem Laufband schätzt die Uhr Strecke und Tempo aus der Armbewegung, das ist oft ungenau.
// Wer das echte Tempo kennt (Anzeige am Laufband), trägt es ein. Daraus entsteht ein Faktor (cal), mit dem Strecke und Tempo
// der Aktivität skaliert werden: act.dist, act.laps[].d, act.series.d und act.series.v. Zeit und Puls bleiben unverändert.
// act.cal = Faktor gegenüber den Rohdaten der Uhr (fehlt = 1). Reine Funktionen ohne DOM (Tests: test/treadmill.test.js).

/** Lauf ohne GPS auf dem Laufband? Garmin-Typ (indoor) oder Name wie «Laufbandtraining», «Treadmill», «Indoor Run». */
export function isTreadmill(a) {
  if (!a || a.group !== "run") return false;
  if (a.indoor) return true;
  return /laufband|treadmill|indoor/i.test(String(a.name || ""));
}

const scale = (x, f) => (typeof x === "number" && isFinite(x) ? Math.round(x * f) : x);

/** Strecke und Tempo der Aktivität auf den Faktor f (gegenüber den Rohdaten) setzen. f = 1 hebt die Korrektur auf. Ändert act. */
export function applyCal(act, f) {
  if (!act || !(f > 0)) return act;
  const r = f / (act.cal || 1);
  if (Math.abs(r - 1) > 1e-9) {
    if (typeof act.dist === "number") act.dist = scale(act.dist, r);
    if (Array.isArray(act.laps)) act.laps = act.laps.map((l) => (l && typeof l.d === "number" ? { ...l, d: scale(l.d, r) } : l));
    const s = act.series;
    if (s) act.series = { ...s, ...(Array.isArray(s.d) ? { d: s.d.map((x) => scale(x, r)) } : {}), ...(Array.isArray(s.v) ? { v: s.v.map((x) => scale(x, r)) } : {}) };
  }
  if (Math.abs(f - 1) < 1e-9) delete act.cal;
  else act.cal = Math.round(f * 10000) / 10000;
  return act;
}

/**
 * Eingabe des Nutzers -> Geschwindigkeit in km/h oder null. Erlaubt «16», «16,5», «16.5 km/h» (Geschwindigkeit)
 * und «3:45» bzw. «3:45/km» (Pace). Plausibel: 4 bis 30 km/h.
 */
export function parseSpeed(txt) {
  const s = String(txt || "").trim().replace(",", ".");
  let kmh = null;
  const p = s.match(/^(\d{1,2}):([0-5]\d)\s*(?:\/?\s*km)?$/i);
  if (p) { const sec = +p[1] * 60 + +p[2]; kmh = sec > 0 ? 3600 / sec : null; }
  else { const m = s.match(/^(\d{1,2}(?:\.\d+)?)\s*(?:km\/?h)?$/i); if (m) kmh = +m[1]; }
  return kmh != null && kmh >= 4 && kmh <= 30 ? kmh : null;
}

/**
 * Neuer Faktor, wenn die Abschnitte mit gemessener Strecke dist (m) in dur (s) in Wirklichkeit mit kmh gelaufen wurden.
 * Gemessen ist bereits mit dem alten Faktor curCal skaliert. -> Faktor gegenüber den Rohdaten, oder null bei fehlenden Werten.
 * Begrenzt auf 0,5 bis 2 (alles darüber ist eher ein Tippfehler als eine ungenaue Uhr).
 */
export function calFor({ dist, dur, kmh, curCal = 1 }) {
  if (!(dist > 0) || !(dur > 0) || !(kmh > 0)) return null;
  const measured = (dist / dur) * 3.6, f = (curCal || 1) * (kmh / measured);
  return f >= 0.5 && f <= 2 ? f : null;
}

/**
 * Laufband-Intervalle nach Rundenzeit: Die Zeit je Wiederholung stimmt, die Strecke der Uhr nicht. Hat die Phasen-Erkennung die Blöcke
 * aus dem Plan gefunden (ph.blocks, laps.js runBlocks), bekommt jede Wiederholung die geplante Strecke (z. B. 400 m), die Zeit bleibt.
 * Gibt ein neues ph mit tmPlan = true zurück, sonst das unveränderte ph.
 */
export function planDistPhases(ph) {
  if (!ph || !Array.isArray(ph.blocks) || !ph.blocks.length || !Array.isArray(ph.laps)) return ph;
  const laps = ph.laps.slice();
  let n = 0;
  for (const b of ph.blocks) for (const r of b.reps || []) if (laps[r.i] && b.dist > 0) { laps[r.i] = { ...laps[r.i], d: b.dist }; n++; }
  return n ? { ...ph, laps, tmPlan: true } : ph;
}
