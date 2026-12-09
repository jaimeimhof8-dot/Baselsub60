// Ersatz-Runden aus der Tempo-Kurve: Hat die Uhr für einen Lauf keine Runden geliefert (z. B. Laufband, Garmin /splits leer),
// werden schnelle und langsame Abschnitte aus der Zeitreihe (series: t s, d m, v cm/s, hr) geschnitten. Die Abschnitte sehen aus
// wie Runden der Uhr ({d, t, hr, w}), damit runBlocks/intervals (laps.js, dashboard.js) sie ohne Sonderweg auswerten.

const MIN_SEG = 10; // kürzere Abschnitte (Sekunden) gehören zum vorherigen

/**
 * series -> [{d, t, hr, w}] oder [] (zu wenig Punkte, zu grobe Auflösung, kein Tempo).
 * Tempo über ±5 s geglättet; «schnell» ab 90 % des 90-%-Werts, wieder «langsam» unter 80 % (Hysterese), «Stand» unter 0,6 m/s.
 * Schnelle Abschnitte werden um höchstens die Glättungsbreite nach vorne verlängert, solange das ungeglättete Tempo schon «schnell» ist (die Glättung schneidet sonst den Anlauf ab).
 */
export function lapsFromSeries(s) {
  if (!s || !Array.isArray(s.v) || !Array.isArray(s.d) || !Array.isArray(s.t)) return [];
  const n = Math.min(s.v.length, s.d.length, s.t.length);
  if (n < 120 || (s.res || 1) > 5) return [];
  const v = s.v.slice(0, n).map((x) => +x || 0), res = s.res || 1;
  const W = Math.max(1, Math.round(5 / res));
  const sm = v.map((_, i) => {
    let sum = 0, c = 0;
    for (let q = Math.max(0, i - W); q <= Math.min(n - 1, i + W); q++) { sum += v[q]; c++; }
    return sum / c;
  });
  const moving = sm.filter((x) => x > 100).sort((a, b) => a - b);
  if (moving.length < 60) return [];
  const p90 = moving[Math.floor(0.9 * (moving.length - 1))], hi = 0.9 * p90, lo = 0.8 * p90;
  const cls = (x, cur) => (x < 60 ? "stop" : x >= (cur === "fast" ? lo : hi) ? "fast" : "slow");
  let segs = [], cur = cls(sm[0], "slow"), st = 0;
  for (let i = 1; i < n; i++) {
    const c = cls(sm[i], cur);
    if (c !== cur) { segs.push({ k: cur, a: st, b: i }); st = i; cur = c; }
  }
  segs.push({ k: cur, a: st, b: n - 1 });
  // Anlauf: Beginn eines schnellen Abschnitts zurückschieben, solange das ungeglättete Tempo schon schnell ist
  for (let j = 1; j < segs.length; j++) {
    if (segs[j].k !== "fast" || segs[j - 1].k !== "slow") continue;
    // höchstens um die Glättungsbreite: ein Einlaufen knapp über der Schwelle darf nicht ganz zum Intervall werden
    for (let k = 0; k < 2 * W && segs[j].a - 1 > segs[j - 1].a && v[segs[j].a - 1] >= hi; k++) { segs[j].a--; segs[j - 1].b--; }
  }
  // Auslauf: Ende eines schnellen Abschnitts vorziehen, solange das ungeglättete Tempo schon langsam ist (Abbremsen zählt zur Pause)
  for (let j = 0; j < segs.length - 1; j++) {
    if (segs[j].k !== "fast") continue;
    for (let k = 0; k < 2 * W && segs[j].b - 1 > segs[j].a && v[segs[j].b - 1] < lo; k++) { segs[j].b--; segs[j + 1].a--; }
  }
  // Kurze Abschnitte (< 10 s) einem langsamen Nachbarn zuschlagen (nach einem schnellen Abschnitt dem nächsten), gleichartige Nachbarn zusammenlegen.
  // So zählt das Abbremsen nach einer Steigerung zur Pause und macht die Steigerung nicht langsamer.
  const t = (i) => +s.t[i] || 0;
  const out = [];
  let carry = null;
  segs.forEach((g0, j) => {
    const g = carry ? { ...g0, a: carry.a } : { ...g0 };
    carry = null;
    const prev = out[out.length - 1], short = t(g.b) - t(g.a) < MIN_SEG;
    if (prev && prev.k === g.k) prev.b = g.b;
    else if (short && j < segs.length - 1 && (!prev || prev.k === "fast")) carry = g;
    else if (short && prev) prev.b = g.b;
    else out.push(g);
  });
  if (out.length < 3 || !out.some((g) => g.k === "fast")) return [];
  const avg = (arr, a, b) => {
    if (!Array.isArray(arr)) return null;
    let sum = 0, c = 0;
    for (let i = a; i < b; i++) if (arr[i] != null && arr[i] > 0) { sum += +arr[i]; c++; }
    return c ? Math.round(sum / c) : null;
  };
  return out.map((g) => ({
    d: Math.max(0, Math.round((+s.d[g.b] || 0) - (+s.d[g.a] || 0))),
    t: Math.round(t(g.b) - t(g.a)),
    hr: avg(s.hr, g.a, g.b),
    w: avg(s.pw, g.a, g.b),
  })).filter((l) => l.t > 0);
}

/** Lauf ohne Runden, aber mit Zeitreihe: Ersatz-Runden setzen (lapsFrom = "series"). Echte Runden der Uhr bleiben unberührt. -> true, wenn gesetzt */
export function fillSeriesLaps(a) {
  if (!a || a.group !== "run" || !a.series || (Array.isArray(a.laps) && a.laps.length)) return false;
  const laps = lapsFromSeries(a.series);
  if (!laps.length) return false;
  a.laps = laps;
  a.lapsFrom = "series";
  return true;
}
