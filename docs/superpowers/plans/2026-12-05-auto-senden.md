# Läufe automatisch senden – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lauf-Einheiten von heute bis +6 Tage gehen nach jedem Garmin-Abgleich automatisch auf die Uhr, geänderte werden ersetzt.

**Architecture:** Eine reine Funktion (`src/garmin-auto.js`) entscheidet aus Tagesplan + Gesendet-Liste, was gesendet/gelöscht wird. `index.html` ruft sie am Ende von `garminSync` auf und spricht die Edge Function `garmin` an (`push-workout`, neu `delete-workout`). Die Gesendet-Liste liegt in `S.garmin.sent` (Plan-Stand, pro Person, synchronisiert).

**Tech Stack:** Vanilla-JS-PWA (`index.html`, ES-Module in `src/`), Supabase Edge Function (Deno/TS), Tests im `node:test`-Stil, ausgeführt mit macOS-jsc (kein Node auf dem Mac).

**Spec:** `docs/superpowers/specs/2026-12-05-auto-senden-design.md`

## Global Constraints
- Läufe mit `skipped.length > 0` werden nie automatisch gesendet.
- Zeitraum: Plantag `TODAY` bis `TODAY + 6`.
- Schalter `S.garmin.auto` (fehlt = an).
- Vergangene Tage: nur aus `S.garmin.sent` entfernen, in Garmin nichts löschen.
- Edge-Function-Deploy nur nach ausdrücklicher Freigabe des Users (README «Entscheidungen & Fallstricke»).
- App-Release: `sw.js` UND «App-Version» in `index.html` hochzählen (v157).

## Review Focus
- Fehler beim Senden (z. B. `send_login`) bei jedem stillen Abgleich: höchstens eine orange Meldung pro App-Sitzung, kein Dauer-Spam.
- Workout in Garmin von Hand gelöscht: `delete-workout` bekommt 404 → gilt als erledigt, kein Fehler.
- Offline: nichts senden, `S.garmin.sent` unverändert.
- Lauf zweimal verschoben (Tag A → B → C): am Ende steht genau ein Workout, an Tag C.
- Gleicher Lauf, nur Notiz geändert: Fingerabdruck nur aus Name + Schritten → kein erneutes Senden.

---

### Task 0: Test-Runner für jsc

**Files:**
- Create: `dev/jsc-test.sh`

- [ ] **Step 1:** Skript, das jede übergebene `test/*.test.js` in eine Temp-Datei kopiert, `import { test } from "node:test"` und `import assert from "node:assert/strict"` durch einen kleinen Shim ersetzt (test(name, fn) führt aus und druckt `ok`/`FEHLER name: msg`; assert mit `equal`, `deepEqual`, `ok`, `throws`), relative Importe auf absolute Pfade umschreibt und mit `jsc -m` ausführt. Exit-Code 1, wenn ein Test scheitert.
- [ ] **Step 2:** `dev/jsc-test.sh test/garmin-workout.test.js test/garmin-tokens.test.js` → alle `ok`.
- [ ] **Step 3:** Commit `dev: Tests mit macOS-jsc ausführen`.

### Task 1: Leiter-Erkennung

**Files:** Modify `src/garmin-workout.js` (`planSteps`), Test `test/garmin-workout.test.js`

- [ ] **Step 1: failing test** `"Leiter: jede Stufe, Trabpause dazwischen"` mit Tag `{k:"lauf", i:["Einlaufen 1 km @ 5:30/km (5:30) → Steigerungen 4×100 m @ 3:40/km (0:22)", "Leiter 600 m @ 4:05/km (2:27), 1 km @ 4:05/km (4:05), 1,4 km @ 4:05/km (5:43), 1 km @ 4:05/km (4:05), 600 m @ 4:05/km (2:27), Trabpause 4×200 m @ 6:30/km (1:18)", "Auslaufen 800 m @ 5:30/km (4:24)"]}`: `skipped` = `[]`; Schritte nach Steigerungen = interval 600/245, recovery 200/390, interval 1000/245, recovery 200/390, interval 1400/245, recovery 200/390, interval 1000/245, recovery 200/390, interval 600/245, dann cooldown 800/330.
- [ ] **Step 2:** Test läuft rot.
- [ ] **Step 3:** In `planSteps` Token mit `^Leiter ` erkennen: Stufen = alle `(\d+(?:,\d+)?) (km|m) @ m:ss/km` vor `Trabpause`; Trabpause aus `TRAB`; zwischen den Stufen je eine Pause (höchstens `gaps` Stück).
- [ ] **Step 4:** grün, alte Tests weiter grün.
- [ ] **Step 5:** Commit.

### Task 2: Entscheidungslogik

**Files:** Create `src/garmin-auto.js`, Test `test/garmin-auto.test.js`

**Interfaces – Produces:**
- `fingerprint(name: string, steps: Array): string` – stabil, nur aus Name + Schritten.
- `autoPlan({ days: Array<{iso: string, name: string, steps: Array, skipped: string[], run: boolean}>, sent: {[iso]: {id: number, fp: string}}, today: string }) → { send: Array<{iso, name, steps, fp}>, del: Array<{iso, id}>, drop: string[] }`
  - `days` = heute…+6 (vom Aufrufer gebaut). `run` = Lauf mit `steps.length > 0`.
  - `drop` = `sent`-Einträge mit `iso < today`.
  - Tag in `days`, `run && !skipped.length`: nicht in `sent` → `send`; in `sent` mit anderem `fp` → `del` + `send`; gleich → nichts.
  - Tag in `days`, kein sendbarer Lauf, aber in `sent` → `del`.

- [ ] **Step 1: failing tests:**
  - `"neuer Lauf wird gesendet"`: leeres `sent` → `send.length === 1`, `del` leer.
  - `"schon gesendet und gleich: nichts"`.
  - `"geändert: altes löschen, neues senden"`: `sent[iso].fp = "alt"` → `del = [{iso, id}]`, `send.length === 1`.
  - `"Lauf weg (Ruhetag): nur löschen"`.
  - `"teilweise erkannt: nie senden"`: `skipped: ["x"]` → `send` leer.
  - `"vergangene Tage nur aus Liste"`: `sent["2026-12-01"]`, `today "2026-12-05"` → `drop` enthält es, `del` nicht.
  - `"Fingerabdruck ignoriert Notizen"`: `fingerprint` gleich bei gleichem Name + Schritten.
- [ ] **Step 2:** rot. **Step 3:** umsetzen. **Step 4:** grün. **Step 5:** Commit.

### Task 3: Server – Workout löschen

**Files:** Modify `supabase/functions/garmin/index.ts`

- [ ] **Step 1:** `apiDelete(ctx, path)` wie `apiPost` mit `method: "DELETE"`; 404 und 204 → `null` (gilt als gelöscht).
- [ ] **Step 2:** Aktion `delete-workout` `{workoutId}`: `Number.isInteger(workoutId) && workoutId > 0`, sonst `bad_request`. Nutzt `sendTok(row.tok)` wie `push-workout` (fehlt → `send_login`), ruft `DELETE /workout-service/workout/{id}`, speichert erneuerte Tokens mit `putSend`, Antwort `{ok: true}`. Kopfkommentar (Body-Liste) ergänzen.
- [ ] **Step 3:** User um Freigabe bitten, dann per MCP `deploy_edge_function` (index.ts, reduce.js, workout.js, tokens.js; `verify_jwt` false). Prüfen: POST ohne Login → 401.
- [ ] **Step 4:** Commit.

### Task 4: App – automatisch senden, Schalter, Anzeige

**Files:** Modify `index.html` (Import, `garminSync`, `watchRow`, `gm-push`-Handler, `garminCard`), `sw.js`

**Interfaces – Consumes:** `autoPlan`, `fingerprint` (Task 2); `planSteps` (Task 1); Aktionen `push-workout`, `delete-workout` (Task 3).

- [ ] **Step 1:** `import { autoPlan, fingerprint } from "./src/garmin-auto.js"`. Funktion `gmAutoSend()`: bricht ab, wenn `!gmOn() || S.garmin.auto === false || navigator.onLine === false || !S.garmin.conn.send && S.garmin.conn.pak`. Baut `days` für `TODAY…TODAY+6` aus `dayPlan(i)` (Name `HYROX ${p.t}`.slice(0,80) wie beim Knopf), ruft `autoPlan`, arbeitet `del` dann `send` der Reihe nach ab (`date: isoI(i)`), schreibt `S.garmin.sent[iso] = {id: workoutId, fp}` bzw. löscht Einträge, `drop` entfernen, `save()`, `render()`. Fehler: einmal pro Sitzung `toast(gmErr(e), true)`, Abbruch der Runde.
- [ ] **Step 2:** Am Ende von `garminSync` im Erfolgszweig `gmAutoSend()` aufrufen (nicht awaiten, kein zweites `gmBusy`; eigene Sperre `gmAutoBusy`).
- [ ] **Step 3:** `gm-push` (Knopf von Hand) schreibt ebenfalls `S.garmin.sent[isoI(i)] = {id, fp}` und löscht vorher ein vorhandenes altes Workout desselben Tags.
- [ ] **Step 4:** `watchRow`: steht `S.garmin.sent[isoI(i)]` mit gleichem `fingerprint` → «✓ Auf der Uhr» + «Connect öffnen»; sonst wie bisher Knopf.
- [ ] **Step 5:** `garminCard`: Schalter «Läufe automatisch senden (nächste 7 Tage)», nur wenn senden möglich; `data-act="gm-auto"` setzt `S.garmin.auto` um, `save()`.
- [ ] **Step 6:** Version 157 (`sw.js`, «App-Version 157»). Modul-Syntax prüfen: Modul-Skript aus `index.html` extrahieren, `checkModuleSyntax` in jsc → «Syntax OK». Alle Garmin-Tests mit `dev/jsc-test.sh` grün.
- [ ] **Step 7:** Commit, Push, warten bis `sw.js` live `hyrox-v157` zeigt.

### Task 5: Abschluss
- [ ] README «Stand» und Obsidian-Notiz nachführen; Jaime öffnet die App, prüft im Garmin-Kalender die nächsten Läufe; Protokoll `garmin fehler` prüfen.
