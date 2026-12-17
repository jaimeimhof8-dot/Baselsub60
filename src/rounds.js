// Runden-Nummern nach dem Umsortieren im Editor «Übungen anpassen» wieder fortlaufend machen.
// Beispiel: Sled Push zuerst gemacht → Zeile «Runde 3: Sled Push …» nach oben geschoben → wird «Runde 2: …», Burpees werden «Runde 3: …».
// Zeilen derselben Runde (aufgeteilt in Station + Lauf, src/split.js) behalten ihre gemeinsame Nummer. Reine Funktion, ohne DOM.

const RE = /^(Runde|Run)\s+(\d+)(\s*:)/;

/** lines: [Text] -> [Text] mit fortlaufenden Runden-Nummern in Zeilen-Reihenfolge, ab der kleinsten vorhandenen Nummer */
export function renumberRounds(lines) {
  const L = (lines || []).map((t) => String(t));
  const first = [];
  for (const t of L) {
    const m = RE.exec(t);
    if (m && !first.includes(m[2])) first.push(m[2]);
  }
  if (first.length < 2) return L;
  const start = Math.min(...first.map(Number));
  const map = Object.fromEntries(first.map((n, k) => [n, String(start + k)]));
  return L.map((t) => t.replace(RE, (_, w, n, c) => `${w} ${map[n]}${c}`));
}

/** Zeile k um eine Stelle nach oben (dir -1) oder unten (dir +1) schieben; ausserhalb: unverändert */
export function moveLine(lines, k, dir) {
  const L = [...(lines || [])], j = k + dir;
  if (k < 0 || k >= L.length || j < 0 || j >= L.length) return L;
  [L[k], L[j]] = [L[j], L[k]];
  return L;
}
