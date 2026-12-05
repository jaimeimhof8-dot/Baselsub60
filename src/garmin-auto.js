// Läufe automatisch auf die Uhr: entscheidet, was gesendet, ersetzt oder gelöscht wird. Rein funktional, ohne Netzwerk
// (index.html gmAutoSend führt es aus). Entwurf: docs/superpowers/specs/2026-12-05-auto-senden-design.md
//
// days: [{iso, name, steps, skipped, run}] für heute … +6 Tage (run = Lauf mit erkannten Schritten)
// sent: {iso: {id: Garmin-Workout-ID, fp: Fingerabdruck}} – was schon auf der Uhr ist

/** Fingerabdruck eines Workouts: nur Name und Schritte (Notizen ändern nichts). */
export const fingerprint = (name, steps) => JSON.stringify([name, steps]);

/** → {send: [{iso, name, steps, fp}], del: [{iso, id}], drop: [iso]} */
export function autoPlan({ days, sent, today }) {
  const out = { send: [], del: [], drop: [] };
  sent = sent || {};
  for (const iso of Object.keys(sent)) if (iso < today) out.drop.push(iso);
  for (const d of days) {
    const ok = d.run && d.steps.length > 0 && !d.skipped.length; // teilweise erkannt: nie automatisch senden
    const fp = ok ? fingerprint(d.name, d.steps) : null;
    const old = sent[d.iso];
    if (old && old.fp === fp) continue;
    if (old) out.del.push({ iso: d.iso, id: old.id });
    if (ok) out.send.push({ iso: d.iso, name: d.name, steps: d.steps, fp });
  }
  return out;
}
