// Garmin-Antworten auf das kompakte App-Format reduzieren. Reines JS ohne Deno/DOM:
// läuft in der Edge Function "garmin" und in den Node-Tests (test/garmin.test.js).

/** Garmin activityType.typeKey -> Strava-Typname + Sportgruppe der App (siehe src/strava.js SPORT). */
const TYPES = [
  [/^(running|street_running|track_running|treadmill_running|indoor_running|trail_running|virtual_run|obstacle_run|ultra_run)$/, "Run", "run"],
  [/(cycling|biking|gravel|bmx|e_bike|virtual_ride|spinning)/, "Ride", "ride"],
  [/rowing/, "Rowing", "row"],
  [/(cross_country|skate_ski|classic_ski|backcountry|skiing)/, "NordicSki", "ski"],
  [/^(strength_training|indoor_cardio|hiit|fitness_equipment|elliptical|stair_climbing|floor_climbing|pilates|bouldering|indoor_climbing|crossfit|mobility|training|other_fitness|hyrox|multi_sport|multisport|functional_fitness)$/, "Workout", "strength"],
];
export function typeOf(typeKey) {
  const k = String(typeKey || "").toLowerCase();
  if (k === "strength_training") return { type: "WeightTraining", group: "strength" };
  for (const [re, type, group] of TYPES) if (re.test(k)) return { type, group };
  return { type: k || "other", group: "other" };
}

/** Zählt als Training? (gleiche Regel wie src/ingest.js: nicht "other", mindestens 12 Minuten) */
export const relevant = (a) => !!a && a.group !== "other" && (+a.time || 0) >= 12 * 60;

const day = (s) => { const m = String(s || "").match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : null; };
const round = (v) => (v == null || isNaN(+v) ? null : Math.round(+v));
const num1 = (v) => (v == null || v === "" || isNaN(+v) || +v <= 0 ? null : Math.round(+v * 10) / 10);

/** Eine Aktivität aus /activitylist-service/activities/search/activities -> {id, name, type, group, date, start, dist, time, hr, watts, src} */
export function normalizeAct(g) {
  const t = typeOf(g.activityType && g.activityType.typeKey);
  const local = String(g.startTimeLocal || g.startTimeGMT || "").replace(" ", "T");
  return {
    id: "g" + g.activityId, name: g.activityName || "", type: t.type, group: t.group,
    date: day(local), start: local.slice(0, 16) || null,
    dist: Math.round(+g.distance || 0), time: Math.round(+g.duration || +g.movingDuration || 0), // Zeit wie in Garmin Connect (Summe der Runden), nicht nur die bewegte Zeit
    hr: g.averageHR ? Math.round(g.averageHR) : null, maxHr: g.maxHR ? Math.round(g.maxHR) : null, kcal: g.calories ? Math.round(g.calories) : null, watts: g.avgPower ? Math.round(g.avgPower) : null, src: "garmin",
    // Training Effect und Belastungswert von Garmin, nur wenn die Uhr sie liefert (sonst fehlt das Feld, nichts wird erfunden)
    ...(num1(g.aerobicTrainingEffect) != null || num1(g.anaerobicTrainingEffect) != null ? { te: { a: num1(g.aerobicTrainingEffect), n: num1(g.anaerobicTrainingEffect) } } : {}),
    ...(round(g.activityTrainingLoad) != null && +g.activityTrainingLoad > 0 ? { load: round(g.activityTrainingLoad) } : {}),
  };
}

/** Runden aus /activity-service/activity/{id}/splits -> [{d, t, hr, w}] (gleiches Format wie src/dashboard.js normalizeLaps) */
export function normalizeLaps(raw) {
  const list = (raw && raw.lapDTOs) || [];
  return list.slice(0, 200).map((l) => {
    const t = Math.round(+l.duration || +l.elapsedDuration || +l.movingDuration || 0); // Rundenzeit wie auf der Uhr, nicht nur die bewegte Zeit
    const e = Math.round(+l.elapsedDuration || 0);
    return {
      d: Math.round(+l.distance || 0), t,
      hr: Math.round(+l.averageHR || 0) || null, w: Math.round(+l.averagePower || 0) || null,
      // Nur zur Diagnose (gestopptes Workout): Gesamtdauer inkl. Stopp, falls anders als t, und Startzeit (UTC) der Runde
      ...(e > 0 && e !== t ? { e } : {}),
      ...(l.startTimeGMT ? { s: String(l.startTimeGMT).replace(" ", "T").slice(0, 19) } : {}),
    };
  }).filter((l) => l.t > 0);
}

/** Abschnitte eines Workouts aus /typedsplits ({splits: [{type: "INTERVAL_ACTIVE"|"INTERVAL_RECOVERY"|…, distance, duration, averageHR}]})
 * als Runden im Format von /splits (lapDTOs). Nur INTERVAL_* (Workout-Schritte); RWD_* (Lauf/Geh-Erkennung) zählt nicht. */
export function typedLaps(raw) {
  const list = (raw && (raw.splits || raw.typedSplits || raw.splitDTOs)) || (Array.isArray(raw) ? raw : []);
  return list
    .filter((x) => x && /^INTERVAL_/.test(String(x.type || x.splitType || "")))
    .sort((a, b) => String(a.startTimeGMT || "").localeCompare(String(b.startTimeGMT || "")))
    .map((x) => ({ distance: x.distance, duration: x.duration || x.elapsedDuration || x.movingDuration, elapsedDuration: x.elapsedDuration, averageHR: x.averageHR, averagePower: x.averagePower, startTimeGMT: x.startTimeGMT }));
}

/**
 * Erholungswerte pro Tag zusammenführen.
 * raw = {hrv: Antwort von /hrv-service/hrv/daily/{a}/{b}, rhr: Antwort von /userstats-service/wellness/daily/{name},
 *        bb: Liste aus /wellness-service/wellness/bodyBattery/reports/daily, sleep: [dailySleepData pro Tag],
 *        tr: [trainingreadiness pro Tag (Liste oder Objekt)], steps: Antwort von /usersummary-service/stats/steps/daily/{a}/{b}}
 * -> {"YYYY-MM-DD": {hrv, hrvStatus, sleepScore, sleepH, bb, readiness, rhr, steps}}
 */
/** Liste aus einer Antwort: direkt ein Array, oder das erste Array-Feld eines Objekts (z. B. {dailySummaries: [...]}) */
const listOf = (v) => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v).find(Array.isArray) || [] : []);

export function reduceWell(raw = {}) {
  const out = {};
  const at = (d) => out[d] || (out[d] = {});
  for (const h of (raw.hrv && raw.hrv.hrvSummaries) || []) {
    if (!h || !day(h.calendarDate)) continue;
    const o = at(day(h.calendarDate));
    o.hrv = round(h.lastNightAvg); o.hrvStatus = h.status || null;
  }
  const rhr = (((raw.rhr || {}).allMetrics || {}).metricsMap || {}).WELLNESS_RESTING_HEART_RATE || [];
  for (const r of rhr) if (r && day(r.calendarDate) && r.value != null) at(day(r.calendarDate)).rhr = round(r.value);
  // Personal API: Ruhepuls aus /usersummary-service/v2/dailysummaries (Liste oder in einem Feld verpackt; Format noch nicht mit echten Daten geprüft)
  for (const r of listOf(raw.rhr)) {
    const v = r && (r.restingHeartRate ?? r.restingHeartRateValue ?? r.currentDayRestingHeartRate);
    if (r && day(r.calendarDate) && v != null && +v > 0) at(day(r.calendarDate)).rhr = round(v);
  }
  for (const b of raw.bb || []) {
    if (!b || !day(b.date || b.calendarDate)) continue;
    // Werte sind [Zeit, Level] oder (mit Beschreibungsliste) z. B. [Zeit, Status, Level, Version]
    const desc = b.bodyBatteryValueDescriptorDTOList || b.bodyBatteryValueDescriptorsDTOList || [];
    const d = desc.find((x) => /level/i.test(String(x.bodyBatteryValueDescriptorKey || x.key || "")));
    const idx = d && Number.isInteger(d.bodyBatteryValueDescriptorIndex ?? d.index) ? (d.bodyBatteryValueDescriptorIndex ?? d.index) : 1;
    const vals = (b.bodyBatteryValuesArray || []).map((x) => (Array.isArray(x) ? x[idx] : null)).filter((v) => typeof v === "number" && v >= 0 && v <= 100);
    if (vals.length) at(day(b.date || b.calendarDate)).bb = Math.max(...vals);
  }
  for (const s of raw.sleep || []) {
    // dailySleepData (Garmin-Connect-App) und dailySleep (Personal API) verpacken in dailySleepDTO; notfalls die Antwort selbst nehmen
    const d = s && (s.dailySleepDTO || (s.sleepTimeSeconds != null ? s : null)); if (!d || !day(d.calendarDate) || !d.sleepTimeSeconds) continue;
    const o = at(day(d.calendarDate));
    o.sleepH = Math.round(d.sleepTimeSeconds / 360) / 10;
    const sc = d.sleepScores && d.sleepScores.overall; o.sleepScore = sc && sc.value != null ? round(sc.value) : null;
    // Schlafphasen (Minuten), Zeiten (HH:MM lokal) und Nachtwerte – nur, was Garmin liefert
    const min = (v) => (v == null || isNaN(+v) ? null : Math.round(+v / 60));
    const hhmm = (ts) => { if (ts == null || isNaN(+ts)) return null; const t = new Date(+ts); return String(t.getUTCHours()).padStart(2, "0") + ":" + String(t.getUTCMinutes()).padStart(2, "0"); };
    const extra = {
      deep: min(d.deepSleepSeconds), light: min(d.lightSleepSeconds), rem: min(d.remSleepSeconds), awake: min(d.awakeSleepSeconds),
      bed: hhmm(d.sleepStartTimestampLocal), wake: hhmm(d.sleepEndTimestampLocal),
      resp: d.averageRespirationValue != null ? Math.round(+d.averageRespirationValue * 10) / 10 : null,
      spo2: round(d.averageSpO2Value), sleepStress: d.avgSleepStress != null ? Math.round(+d.avgSleepStress * 10) / 10 : null,
      restless: round(s.restlessMomentsCount),
    };
    for (const [k, v] of Object.entries(extra)) if (v != null) o[k] = v;
  }
  // Tagesschritte: [{calendarDate, totalSteps}]
  for (const x of Array.isArray(raw.steps) ? raw.steps : []) if (x && day(x.calendarDate) && x.totalSteps != null) at(day(x.calendarDate)).steps = round(x.totalSteps);
  for (const t of raw.tr || []) {
    const list = Array.isArray(t) ? t : t ? [t] : [];
    // Garmin liefert mehrere Werte pro Tag (z. B. nach dem Aufwachen und nach einer Aktivität) – der erste ist der Morgenwert
    const first = list.filter((x) => x && day(x.calendarDate) && x.score != null)
      .sort((a, b) => String(a.timestampLocal || a.timestamp || "").localeCompare(String(b.timestampLocal || b.timestamp || "")))[0];
    if (first) at(day(first.calendarDate)).readiness = round(first.score);
  }
  return out;
}

/**
 * Sekunden-Zeitreihe aus /activity-service/activity/{id}/details (maxChartSize ≈ 1000) auf höchstens maxN Punkte reduzieren.
 * Kompaktes Format (Arrays statt Objekten, nur ganze Zahlen, damit plan_state klein bleibt):
 *   {n, t: Sekunden ab Start, d: Meter, hr: bpm, v: Tempo in cm/s, el: Höhe in dm, cad: Schritte bzw. Umdrehungen/min}
 * Alle Arrays haben n Einträge, null = Garmin hat dort nichts. Ohne verwertbare Zeitachse oder ohne jede Messreihe: null (nichts erfinden).
 */
export function reduceSeries(raw, maxN = 600) {
  const desc = (raw && raw.metricDescriptors) || [], rows = (raw && raw.activityDetailMetrics) || [];
  if (!desc.length || rows.length < 2) return null;
  const idx = {};
  for (const m of desc) if (m && m.key != null && Number.isInteger(m.metricsIndex)) idx[m.key] = m.metricsIndex;
  const col = (...keys) => { for (const k of keys) if (idx[k] != null) return idx[k]; return null; };
  const cT = col("sumDuration"), cTs = col("directTimestamp"), cD = col("sumDistance"), cHr = col("directHeartRate"), cV = col("directSpeed"), cEl = col("directElevation"), cCad = col("directDoubleCadence", "directRunCadence", "directBikeCadence"), cPw = col("directPower");
  const get = (r, c) => { const v = c == null || !r || !r.metrics ? null : r.metrics[c]; return typeof v === "number" && isFinite(v) ? v : null; };
  const t0 = cT == null && cTs != null ? get(rows[0], cTs) : 0;
  const pts = rows.map((r) => ({
    t: cT != null ? get(r, cT) : (get(r, cTs) != null && t0 != null ? (get(r, cTs) - t0) / 1000 : null),
    d: get(r, cD), hr: get(r, cHr), v: get(r, cV), el: get(r, cEl), cad: get(r, cCad), pw: get(r, cPw),
  })).filter((p) => p.t != null && p.t >= 0);
  if (pts.length < 2) return null;
  for (let i = 1; i < pts.length; i++) if (pts[i].t < pts[i - 1].t) return null; // Zeit muss aufsteigen
  const step = Math.max(1, Math.ceil(pts.length / maxN)), out = { n: 0, t: [], d: [], hr: [], v: [], el: [], cad: [], pw: [] };
  const avg = (b, k) => { const x = b.map((p) => p[k]).filter((q) => q != null); return x.length ? x.reduce((s, q) => s + q, 0) / x.length : null; };
  for (let i = 0; i < pts.length; i += step) {
    const b = pts.slice(i, i + step), last = b[b.length - 1];
    out.t.push(Math.round(last.t));
    out.d.push(last.d == null ? null : Math.round(last.d));
    out.hr.push(round(avg(b, "hr")));
    const v = avg(b, "v"); out.v.push(v == null ? null : Math.round(v * 100));
    const e = avg(b, "el"); out.el.push(e == null ? null : Math.round(e * 10));
    out.cad.push(round(avg(b, "cad")));
    out.pw.push(round(avg(b, "pw")));
  }
  out.n = out.t.length;
  if (!out.pw.some((x) => x != null)) delete out.pw; // keine Leistungsreihe: Feld weglassen (spart Platz)
  out.res = Math.max(1, Math.round((out.t[out.n - 1] - out.t[0]) / Math.max(1, out.n - 1))); // Sekunden je Punkt: 1 = volle Auflösung
  const any = ["hr", "v", "el", "cad"].some((k) => out[k].some((x) => x != null));
  return any && out.n >= 2 ? out : null;
}

/**
 * Pulszonen einer Aktivität aus /activity-service/activity/{id}/hrTimeInZones (Liste je Zone: zoneNumber, zoneLowBoundary, secsInZone).
 * -> {bounds: [untere Grenze Z1 … Z5 in bpm], secs: [Sekunden Z1 … Z5]} oder null (nichts erfinden, wenn Zonen fehlen oder unlogisch sind).
 */
export function reduceZones(raw) {
  const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.zones) ? raw.zones : null;
  if (!list) return null;
  const byNo = {};
  for (const z of list) if (z && Number.isInteger(+z.zoneNumber) && +z.zoneNumber >= 1 && +z.zoneNumber <= 5) byNo[+z.zoneNumber] = z;
  const bounds = [], secs = [];
  for (let k = 1; k <= 5; k++) {
    const z = byNo[k], b = z && z.zoneLowBoundary != null ? Math.round(+z.zoneLowBoundary) : NaN;
    if (!z || !isFinite(b) || b <= 0) return null;
    bounds.push(b); secs.push(Math.max(0, Math.round(+z.secsInZone || 0)));
  }
  for (let k = 1; k < 5; k++) if (bounds[k] <= bounds[k - 1]) return null; // Grenzen müssen aufsteigen
  return { bounds, secs };
}
