# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten; Plan, Tests, Rennprognose.
- **Fertig (05.12.2026, v147 live):** Stationen-Test hat eigene Schritte (Station/Pause), Uhr-Runden nur bei eindeutigem Wechsel Station/Pause übernommen; Team-Test zählt als Team-Stationstest (S.simres, fresh, × 1,05) in der Prognose; «Verlauf der Prognose» (S.fcLog) mit Zeitpunkt, alt → neu und Grund; Hundertstel «3:29:86» erkannt.
- **Gebaut, noch nicht live (05.12.2026, v148):** Team-Test: beide Konten bekommen dieselbe Teamzeit. `pickTeamEntry` (src/testsync.js): Stoppuhr/Hand (Feld `hand`) vor Uhr-Runden, sonst der frühere (`at`). `adoptPartnerTeam` (index.html) übernimmt die Teamzeit des Partners in S.simres (`from: "partner"`) und in leere/Gewichts-/App-Zeilen; eigene Uhr-Runden überschreiben sie nicht mehr. `S.wrow` merkt, welche Zeilen die App selbst geschrieben hat.
- **Offen / nächste Schritte:**
  0. Supabase: neue `partner_profile()` aus `supabase/schema.sql` (gibt zusätzlich `simres`, nur src = test) einspielen – ohne sie bleibt die Partner-Teamzeit leer. Dann v148 pushen.
  1. Auf dem Handy prüfen: App-Version 148, beide Konten zeigen am 05.12. Ski 3:30, Push 1:01, Pull 2:38, BBJ 1:54, Row 3:33, Farmers 1:43, Lunges 2:53, WB 3:29 und der Team-Test ist in der Rennprognose.
  2. Solo-Benchmarks reparieren (Teamzeiten waren mit v145 hineingerutscht): Jaime Ski 3:57 (statt 3:29); Jimoh vorher Ski 3:58, Push 1:56, Pull 3:22, BBJ 3:02, Row/Farmers/Lunges/WB leer.
  3. Faktor 1,05 (frisch → Rennen) an der ersten vollen Simulation ab 85 % überprüfen.
  4. Nächster Lauftest: Tag 78 (Di 29.12.).
- **Entscheidungen & Fallstricke:**
  - Bei jedem Release `sw.js` (C = "hyrox-vNNN") UND «App-Version NNN» in `index.html` (id="appv") hochzählen.
  - Push auf `main` = sofort live.
  - Node fehlt: Tests mit macOS-jsc (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m`) und Shims für node:test/assert.
  - Team-Test-Zeiten nie in Solo-Benchmarks schreiben. Am Testtag lieber keine Zuordnung als eine geratene.
  - Supabase `plan_state` (Spalte data, jsonb) nur mit ausdrücklicher Erlaubnis lesen.
- **Wichtige Dateien:** `src/testsync.js` (Testübernahme, testLapTimes), `src/forecast.js` (Prognose, FRESH_TO_RACE, checkTeamStation), `src/laps.js` (watchCheck), `index.html` (testsFromDay, testSteps, writeSplits, watchSplitsFor, fcLogStep/fcLogHtml), `docs/RELEASE_CHECKLIST.md`.

## Status
- Live: https://baselsub60.vercel.app (Vercel, deployt automatisch bei Push auf `main`).
- Stand 05.12.2026 (v147): Stationen-Test: Uhr-Runden werden nur übernommen, wenn sie eindeutig Station/Pause abwechseln (15/16 oder 8 Runden), sonst kein Raten. Stoppuhr-Werte mit Hundertsteln («3:29:86») werden erkannt, Gewicht in der Zeile bleibt («202 kg · 1:09»). Frische Teamzeiten dürfen schneller sein als Rennzeiten (untere Grenze × 0,7). Mit den echten Runden vom 05.12. geprüft.
- Stand 05.12.2026 (v146): Stationen-Test (Benchmark, Re-Test) hat eigene Schritte, Uhr-Runden und Stoppuhr landen in den Stationszeilen und gleich in Tests. Team-Test (Stationen geteilt) zählt als Team-Stationstest wie eine Simulation, Teamzeiten × 1,05 (Annahme: Ermüdung im Rennen). Neu: «Verlauf der Prognose» in der Rennprognose-Karte (jede Änderung mit Zeitpunkt und Grund). Tests mit der macOS-Engine (jsc) geprüft, nicht mit Node; noch nicht mit echten Garmin-Runden vom 05.12. getestet.
- Stand 03.12.2026 (v145): Ordner aufgeräumt; Team-Tempo T = langsamerer Partner statt Mittel beider.
- Regel für Plan-Anpassungen: Tempos nur nach Testtagen ändern, max. 3 s/km, nur Intervalle, nur wenn beide schneller. Zone 2 und 4:05-Renntempo bleiben fest. Nächster Lauftest: Tag 78 (Di 29.12.).
- Aktueller Trainingsplan: `plans/plan13c_plus_v4.json` (Import-Anleitung: `plans/IMPORT_V4.md`).
- Offene Baustellen laut `docs/BESTANDSAUFNAHME.md`: `index.html` sehr gross (26'000 Zeilen), doppelte CSS-Regeln, kleine Knöpfe.

## Dateien
| Pfad | Inhalt |
|---|---|
| `index.html` | Die ganze App (Oberfläche, Stil, Ablauf) |
| `src/` | Ausgelagerte Logik (Plan, Garmin, Strava, Coach, Analyse …) |
| `test/` | Automatische Tests (`npm test`) |
| `sw.js`, `manifest.json`, `icon-*` | Offline-Betrieb und App-Symbol |
| `config.js` | Einstellungen (Supabase, Garmin-Login-Adresse) |
| `supabase/` | Datenbank-Tabellen und Server-Funktionen |
| `garmin-login/`, `garmin-login.py` | Garmin-Anmeldung (Server und lokales Skript) |
| `plans/` | Trainingspläne zum Importieren, Renndaten; `archiv/` = ältere, schon eingearbeitete Fassungen |
| `docs/` | Anforderungen, Audits, Release-Checkliste; `plaene/` = Umsetzungspläne Rundenübernahme |
| `dev/`, `scripts/` | Testlabor, lokaler Server, Hilfsskripte |
| `SETUP.md` | Einrichtung von Supabase, Strava, Garmin, Coach, Push |
