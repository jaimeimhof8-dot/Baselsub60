// Läufe automatisch auf die Uhr: entscheidet, was gesendet, ersetzt oder gelöscht wird. Rein funktional, ohne Netzwerk
// (index.html gmAutoSend führt es aus). Entwurf: docs/superpowers/specs/2026-12-05-auto-senden-design.md
//
// days: [{iso, name, steps, skipped, run}] für heute … +6 Tage (run = Lauf mit erkannten Schritten)
// sent: {iso: {id: Garmin-Workout-ID, fp: Fingerabdruck}} – was schon auf der Uhr ist
//       {iso: {fp, pending: Zeitpunkt}} – Senden lief, Antwort fehlt: unklar, ob es auf der Uhr ist (nie automatisch nochmals)

/** Fingerabdruck eines Workouts: nur Name und Schritte (Notizen ändern nichts). */
export const fingerprint = (name, steps) => JSON.stringify([name, steps]);

/** → {send: [{iso, name, steps, fp}], del: [{iso, id}], drop: [iso], unsure: [iso]} */
export function autoPlan({ days, sent, today }) {
  const out = { send: [], del: [], drop: [], unsure: [] };
  sent = sent || {};
  for (const iso of Object.keys(sent)) if (iso < today) out.drop.push(iso);
  for (const d of days) {
    const ok = d.run && d.steps.length > 0 && !d.skipped.length; // teilweise erkannt: nie automatisch senden
    const fp = ok ? fingerprint(d.name, d.steps) : null;
    const old = sent[d.iso];
    // Unklar, ob das letzte Senden angekommen ist: ohne ID weder löschen noch nochmals senden (sonst doppelt)
    if (old && !old.id) { out.unsure.push(d.iso); continue; }
    if (old && old.fp === fp) continue;
    if (old) out.del.push({ iso: d.iso, id: old.id });
    if (ok) out.send.push({ iso: d.iso, name: d.name, steps: d.steps, fp });
  }
  return out;
}

/** Fehler, bei denen Garmin sicher nichts angelegt hat (Prüfung vor dem Anlegen oder gar kein Aufruf). */
const SURE = new Set(["send_login", "not_connected", "bad_workout", "bad_request"]);
export const sureNotSent = (e) => e instanceof TypeError || SURE.has(e && e.code);

/** Führt Senden und Löschen aus: Knopf und Automatik laufen nacheinander (nie gleichzeitig) und lesen die
    Gesendet-Liste erst, wenn sie dran sind. Vor dem Senden steht ein Merker (pending) in der Liste, damit eine
    verlorene Antwort nicht zu einem zweiten Workout führt.
    invoke(body) → Antwort der Edge Function; getSent() → aktuelle Liste; setSent(iso, v|null); save() */
export function createSender({ invoke, getSent, setSent, save = () => {} }) {
  let chain = Promise.resolve(), autoQueued = false;
  const sending = new Set();
  const queue = (fn) => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
  async function push({ iso, name, steps, fp }, remember) {
    setSent(iso, { fp, pending: Date.now() });
    save();
    let r;
    sending.add(iso);
    try { r = await invoke({ action: "push-workout", name, date: iso, steps }); }
    catch (e) { if (sureNotSent(e)) { setSent(iso, null); save(); } throw e; }
    finally { sending.delete(iso); }
    if (r.scheduled && remember) setSent(iso, { id: r.workoutId, fp });
    else setSent(iso, null);
    save();
    // Angelegt, aber nicht im Kalender: wieder löschen (beim nächsten Abgleich neuer Versuch)
    if (!r.scheduled && remember === "auto") await invoke({ action: "delete-workout", workoutId: r.workoutId });
    return r;
  }
  async function del(iso, id) {
    await invoke({ action: "delete-workout", workoutId: id });
    setSent(iso, null);
    save();
  }
  return {
    /** Läuft für diesen Tag gerade ein Senden? (Anzeige «wird gesendet» statt «unklar») */
    isSending: (iso) => sending.has(iso),
    /** Läufe heute … +6 Tage abgleichen. Läuft schon ein Abgleich oder wartet einer, wird kein zweiter eingereiht. */
    autoSend(days, today) {
      if (autoQueued) return Promise.resolve({ send: [], del: [], drop: [], unsure: [], skipped: true });
      autoQueued = true;
      return queue(async () => {
        autoQueued = false;
        const plan = autoPlan({ days, sent: getSent() || {}, today });
        for (const iso of plan.drop) setSent(iso, null);
        if (plan.drop.length) save();
        for (const d of plan.del) await del(d.iso, d.id);
        for (const s of plan.send) await push(s, "auto");
        return plan;
      });
    },
    /** Knopf: diesen Lauf senden, ältere Fassung desselben Tags vorher löschen. Teilweise erkannte Läufe nicht merken. */
    pushOne(w) {
      return queue(async () => {
        const old = (getSent() || {})[w.iso];
        if (old && old.id) await del(w.iso, old.id);
        return push({ iso: w.iso, name: w.name, steps: w.steps, fp: fingerprint(w.name, w.steps) }, !w.skipped.length);
      });
    },
  };
}
