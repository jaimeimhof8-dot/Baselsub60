// Rücken-Programm (unterer Rücken / Lower Back Pump): Phasen, Core-Routinen, Rücken-Ampel.
// Grundlage: Claude/personal_claude/Hyrox_Lower_Back/Recovery_und_Aufbauplan.md (Buch «Intelligent Strength», Kap. 6.6–6.11).
// Reine Funktionen, ohne DOM. Tag-Index wie überall: 0 = Mo 12.10.2026 (src/dates.js).
// Gespeicherte Form: S.rehab = {on: bool} (Ganzes), S.rehabDone = {"jjjj-m-t": {A: 1, B: 1, mob: 1}} (pro Tag zusammengeführt).

/** Core-Routinen und Warm-up. items: [Übung, Dosis, Hinweis] */
export const ROUTINES = {
  A: {
    title: "Routine A · statisch", min: 10, rounds: "2 Runden",
    note: "Becken berührt beim Wechsel den Boden nicht.",
    items: [
      ["Plank", "60 s", "Gesäss und Bauch aktiv, Becken leicht nach hinten gekippt"],
      ["Side Plank", "30 s pro Seite", "Hüfte hoch, Körper eine Linie"],
      ["Bird Dog", "5 pro Seite", "Je 8 s halten: Arm und Bein gestreckt, Rücken bleibt ruhig wie ein Tisch"],
      ["Glute Bridge Hold", "45 s", "Druck über die Fersen, Rippen unten"],
    ],
  },
  B: {
    title: "Routine B · Anti-Extension", min: 12, rounds: "",
    note: "Gegen das Hohlkreuz plus Ausdauer für den Rückenstrecker.",
    items: [
      ["Dead Bug", "2×8 pro Seite", "Langsam, Lende bleibt am Boden"],
      ["RKC-Plank", "3×15 s", "Ellbogen weit vorne, Quadrizeps und Gesäss maximal"],
      ["Hyper Hold", "2×30 s", "Rückenstrecker-Bank, neutral halten"],
      ["Pallof Press", "2×10 pro Seite", "Rumpf dreht nicht mit"],
      ["Hip Hinge mit Stab", "2×10", "Stab berührt Hinterkopf, Brust und Kreuzbein; Bewegung nur aus der Hüfte"],
    ],
  },
  C: {
    title: "Routine C · dynamisch", min: 10, rounds: "",
    note: "Ab Phase 3, einmal pro Woche statt Routine B.",
    items: [
      ["Reverse Hyper", "2×15", "Kontrolliert, nicht schwingen"],
      ["Hip Lift", "2×15", "Becken einrollen, Lende flach"],
      ["Salams", "2×10", "Langsam aus der Kind-Position"],
      ["Woodchopper", "2×10 pro Seite", "Drehung aus der Brustwirbelsäule"],
    ],
  },
  mob: {
    // Schlüssel bleibt "mob" (gespeicherte Häkchen). Warm-up nach McGill: Wirbelsäule bewegen statt dehnen,
    // Gesäss wecken, Hüftbeuger dynamisch öffnen, Bracing üben. Lange statische Dehnung erst im Cool-down.
    title: "Warm-up · vor dem Training", min: 6, rounds: "",
    note: "Vor jeder Einheit. Danach 3–5 Min. locker Rad oder Rudern, dann los.",
    items: [
      ["Cat-Camel", "8", "Langsam rund und hohl im Vierfüssler, nur bewegen, nicht ans Ende drücken"],
      ["Glute Bridge", "10", "Oben 2 s halten, Gesäss fest, Rippen unten"],
      ["Ausfallschritt mit Becken-Kippen", "6 pro Seite", "Hinteres Gesäss fest, Becken nach hinten kippen, 2 s halten"],
      ["BWS-Rotation im Vierfüssler", "6 pro Seite", "Blick folgt der Hand, Lende bleibt ruhig"],
      ["Bracing-Atmung im Stand", "5 Atemzüge", "Einatmen, Bauch und Gesäss fest, über die Lippen aus – wie im Rennen"],
    ],
  },
};

/** Nach jeder harten Einheit (8 Min.) */
export const COOLDOWN = [
  ["Rad ausrollen", "5 Min."],
  ["Hüftbeuger-Dehnung im Halbkniestand, Gesäss angespannt", "2×45 s pro Seite"],
  ["Knie zur Brust in Rückenlage", "60 s"],
  ["90/90-Atmung, Füsse an der Wand", "5 tiefe Atemzüge"],
];

/** Wenn der Pump mitten in der Einheit kommt */
export const PUMP_STEPS = [
  "Reset im Stehen, 10–15 s: kurz langsamer werden, Becken nach hinten kippen, Gesäss fest, einmal tief einatmen. Geht im Laufen und an jeder Station.",
  "Mit Bracing-Atmung weiter: vorher einatmen, Bauch und Gesäss fest, über die Lippen ausatmen, Restluft behalten.",
  "Kommt der Pump in derselben Einheit ein zweites Mal: Station auf halbe Distanz kürzen und notieren (Station, Minute, Stärke 0–10).",
];

/** Phasen mit Tag-Index (inklusiv). 60 = Fr 11.12.2026, 124 = Sa 13.02.2027 (Rennen). */
export const PHASES = [
  { n: 1, from: 60, to: 69, title: "Messen und entlasten", range: "11.12. – 20.12.",
    goal: "Herausfinden, wo und wann der Pump kommt.",
    todo: ["Halb-Sim B (Sa 12.12.) seitlich filmen, Pump pro Station notieren", "Mo-Rudern brustgestützt, Farmers Hold nur So", "Routine A 5× pro Woche, Warm-up vor jeder Einheit", "Sørensen-Test: Ausgangswert messen"] },
  { n: 2, from: 70, to: 83, title: "Basis aufbauen", range: "21.12. – 03.01.",
    goal: "Gesäss und Bauch tragen mit.",
    todo: ["Routine A täglich, Routine B Mo und Do", "Bracing-Atmung bei jeder Station bewusst üben", "Kreatin-Testfenster (3 g/Tag)"] },
  { n: 3, from: 84, to: 104, title: "Spezifisch", range: "04.01. – 24.01.",
    goal: "Pump bei der vollen Simulation nicht mehr oder erst spät.",
    todo: ["Routine A täglich, Mo Routine B, Do Routine C", "Messpunkte: Dreiviertel-Sim 09.01. und Generalprobe 23.01.", "Ziel: Pump ≤ 3/10, keine Station abgebrochen", "Hyper Hold neu 2×45 s", "Sørensen-Test wiederholen: länger als in Phase 1"] },
  { n: 4, from: 105, to: 124, title: "Taper", range: "25.01. – 13.02.",
    goal: "Frisch an den Start.",
    todo: ["Routine A 3× pro Woche (Mo, Mi, Fr), kürzer", "Keine neuen Übungen, Warm-up täglich", "Letzte Core-Einheit Mi 10.02."] },
];
/** Steigerung: ab einer Phase gilt für eine Übung eine neue Dosis. {Phase: {Übung: Dosis}} */
export const PROGRESSION = { 3: { "Hyper Hold": "2×45 s" }, 4: { "Hyper Hold": "2×45 s" } };

/** Sørensen-Test (Ausdauer der Rückenstrecker): Messpunkt in Phase 1 und 3 */
export const SORENSEN = {
  title: "Sørensen-Test",
  how: "Auf der Rückenstrecker-Bank, Hüfte auf dem Polster, Beine fixiert. Oberkörper waagrecht halten, Arme vor der Brust gekreuzt. Zeit stoppen, bis der Oberkörper absinkt (höchstens 4 Min.). Zeit im Tagebuch notieren.",
  norm: "Unter 2 Min. ist eher schwach, über 3 Min. gut.",
};

/** Übungen einer Routine an Tag i, mit der Steigerung der Phase. Ohne Tag: Grundform. */
export function itemsFor(id, i) {
  const r = ROUTINES[id];
  if (!r) return [];
  const ph = i == null ? null : phaseOf(i), up = (ph && PROGRESSION[ph.n]) || {};
  return r.items.map(([n, dose, cue]) => [n, up[n] || dose, cue]);
}

export const LAST_CORE = 121; // Mi 10.02.2027
export const RACE_IDX = 124;

const dowOf = (i) => ((i % 7) + 7) % 7; // 0 = Mo … 6 = So

/** Phase an Tag i oder null (vor dem Start / nach dem Rennen). */
export function phaseOf(i) {
  return PHASES.find((p) => i >= p.from && i <= p.to) || null;
}

/** Routinen für Tag i in Anzeige-Reihenfolge, z. B. ["mob", "A", "B"]. Leer = nichts geplant. */
export function routinesFor(i) {
  const ph = phaseOf(i);
  if (!ph || i >= RACE_IDX) return [];
  const d = dowOf(i), out = ["mob"];
  if (ph.n === 1) { if (d !== 4 && d !== 5) out.push("A"); }        // 5× pro Woche: nicht Fr (Ruhe) und Sa (Simulation)
  else if (ph.n === 2) { out.push("A"); if (d === 0 || d === 3) out.push("B"); }
  else if (ph.n === 3) { out.push("A"); if (d === 0) out.push("B"); if (d === 3) out.push("C"); }
  else if (i <= LAST_CORE && (d === 0 || d === 2 || d === 4)) out.push("A");
  return out;
}

/** Minuten für einen Tag (Summe der Routinen). */
export const minutesFor = (ids) => ids.reduce((s, id) => s + (ROUTINES[id] ? ROUTINES[id].min : 0), 0);

/** Fortschritt eines Tages: {n, done}. doneMap = S.rehabDone[datum] */
export function progress(ids, doneMap) {
  const d = doneMap || {};
  return { n: ids.length, done: ids.filter((id) => d[id]).length };
}

/** Erledigte Routinen (ohne Warm-up) in der Woche von Tag i, gegen die geplanten. */
export function weekCount(i, doneOf) {
  const w0 = Math.floor(i / 7) * 7;
  let plan = 0, done = 0;
  for (let x = w0; x < w0 + 7; x++) {
    const ids = routinesFor(x).filter((id) => id !== "mob"), d = doneOf(x) || {};
    plan += ids.length;
    done += ids.filter((id) => d[id]).length;
  }
  return { plan, done };
}

/** Check-in-Feld und Texte der Rücken-Ampel */
export const CI_FIELD = ["back", "Unterer Rücken"];
export const CI_LABELS = ["locker", "steif/Pump", "Schmerz"];
export const AMPEL = {
  g: { title: "Grün", sign: "Rücken locker, kein Pump in Ruhe", todo: "Einheit wie geplant." },
  y: { title: "Gelb", sign: "Steif am Morgen, oder der Pump kam in der letzten Einheit vor der Hälfte",
    todo: "Rücken-Last streichen: Farmers Hold weglassen, Rudern brustgestützt, RDL −1 Satz, Stationen mit Hohlkreuz-Gefahr nur halbe Distanz." },
  r: { title: "Rot", sign: "Schmerz statt Pump, Ausstrahlen ins Bein, Taubheit, nächtlicher Schmerz",
    todo: "Keine Last-Einheit, nur Rad Zone 2 und was von Routine A schmerzfrei geht. Hält es länger als 2 Tage an: Physio. Sofort zum Arzt bei Taubheit im Gesäss- oder Intimbereich, Problemen mit Blase oder Darm, zunehmender Schwäche im Bein oder Fieber." },
};

/* ---------- Geführter Übungsmodus ----------
   Aus «60 s», «30 s pro Seite», «2×8 pro Seite», «3×15 s» wird eine Abfolge von Schritten:
   Haltezeiten mit Timer (pro Seite getrennt), Wiederholungen zum Abhaken, kurze Pausen zwischen Sätzen und Runden. */
export const REST_SET = 20; // s Pause zwischen Sätzen derselben Übung
export const REST_ROUND = 30; // s Pause zwischen zwei Runden
export const REST_SWITCH = 5; // s zum Wechseln der Position zwischen zwei Haltezeiten (Seite, nächste Übung)

/** Dosis lesen: {sets, secs?, reps?, sides} – sides 2 = pro Seite. Unbekanntes Format: ein Satz ohne Timer. */
export function parseDose(dose) {
  const t = String(dose || "").replace(/\s+/g, " ").trim();
  const sides = /pro Seite/i.test(t) ? 2 : 1;
  const m = /^(?:(\d+)\s*[×x]\s*)?(\d+)\s*(s|sek|min)?\b/i.exec(t);
  if (!m) return { sets: 1, sides };
  const sets = m[1] ? +m[1] : 1, n = +m[2], unit = (m[3] || "").toLowerCase();
  if (unit === "s" || unit === "sek") return { sets, secs: n, sides };
  if (unit === "min") return { sets, secs: n * 60, sides };
  return { sets, reps: n, sides };
}

const roundsOf = (r) => { const m = /(\d+)\s*Runden/.exec(r.rounds || ""); return m ? +m[1] : 1; };

/** Schritte einer Routine. Jeder Schritt: {kind: "hold"|"reps"|"rest", ex, name, cue, dose, secs?, reps?, set, sets, side?, round, rounds} */
export function steps(id, i) {
  const r = ROUTINES[id];
  if (!r) return [];
  const rounds = roundsOf(r), out = [], items = itemsFor(id, i);
  for (let rd = 1; rd <= rounds; rd++) {
    if (rd > 1) out.push({ kind: "rest", secs: REST_ROUND, name: `Pause vor Runde ${rd}`, round: rd, rounds });
    items.forEach(([name, dose, cue], ex) => {
      const d = parseDose(dose);
      for (let s = 1; s <= d.sets; s++) {
        if (s > 1) out.push({ kind: "rest", secs: REST_SET, name: "Pause", ex, round: rd, rounds });
        const base = { ex, name, cue, dose, set: s, sets: d.sets, round: rd, rounds };
        if (d.secs && d.sides === 2) for (const side of ["links", "rechts"]) out.push({ ...base, kind: "hold", secs: d.secs, side });
        else if (d.secs) out.push({ ...base, kind: "hold", secs: d.secs });
        else out.push({ ...base, kind: "reps", reps: d.reps || null, side: d.sides === 2 ? "pro Seite" : null });
      }
    });
  }
  // Zwei Haltezeiten direkt hintereinander: kurzer Wechsel dazwischen, damit der Timer ohne Tippen weiterlaufen kann
  const res = [];
  out.forEach((s, x) => {
    if (x && s.kind === "hold" && out[x - 1].kind === "hold")
      res.push({ kind: "rest", secs: REST_SWITCH, name: "Position wechseln", sw: true, round: s.round, rounds: s.rounds });
    res.push(s);
  });
  return res;
}

/** Nächster Übungsschritt (keine Pause) ab Position k, oder -1. Für «Als Nächstes» und das Überspringen von Pausen. */
export function nextWork(list, k) {
  for (let x = k; x < list.length; x++) if (list[x].kind !== "rest") return x;
  return -1;
}

/** Fortschritt in Übungsschritten (Pausen zählen nicht): {done, n} bis vor Position k */
export function workProgress(list, k) {
  const work = list.filter((s) => s.kind !== "rest").length;
  const done = list.slice(0, Math.max(0, k)).filter((s) => s.kind !== "rest").length;
  return { done: Math.min(done, work), n: work };
}

/** Rücken-Ampel aus dem Check-in-Wert: "g" | "y" | "r" (so speichert der Check-in), ältere Zahl 0–2 ebenso */
export function ampelOf(v) {
  if (v == null || v === "") return null;
  if (v === "g" || v === "y" || v === "r") return v;
  return ["g", "y", "r"][+v] || null;
}

/** Erste noch offene Routine des Tages (Reihenfolge wie routinesFor) oder null */
export function nextOpen(ids, doneMap) {
  const d = doneMap || {};
  return ids.find((id) => !d[id]) || null;
}
