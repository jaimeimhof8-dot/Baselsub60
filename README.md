# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten; Plan, Tests, Rennprognose.
- **Gerade dran:** v149 gebaut, getestet, NICHT committet/gepusht (wartet auf OK). Fix: Analyse-Tab → Stationen zeigte am Stationen-Test falsche Zeiten (Push 2:01 = Pause, WB 5:29 = Pause+WB), weil `splitPhases` (src/session-dash.js) die Runden «nach Zeit» (fuzzy) zuordnete. Jetzt bei `steps.test` dieselbe eindeutige Regel wie `testLapTimes`, sonst keine Zuordnung. Test mit echten Runden 05.12. in `test/session-dash.test.js`.
- **Fertig:**
  - 05.12.2026 Datenkorrektur in Supabase (vom User erlaubt): Jimoh `tests.station` zurück auf Ski 3:58, Push 1:56, Pull 3:22, BBJ 3:02 (Rest leer), `tests.at` 2026-11-26, `simres["2026-12-05"]` = Team-Test (hand 8); Jaime Ski 3:57, `tests.at` 2026-12-01. `_t` beider auf jetzt gesetzt. Alter Stand in `plan_state_history`.
  - 05.12.2026 v148 live: Team-Test – beide Konten bekommen dieselbe Teamzeit. `pickTeamEntry` (src/testsync.js): mehr Hand-/Stoppuhrzeiten (`hand`) vor Uhr-Runden, sonst früherer Eintrag (`at`). `adoptPartnerTeam` (index.html) übernimmt die Partner-Teamzeit in S.simres (`from: "partner"`) und in leere/Gewichts-/App-Zeilen; eigene Uhr-Runden überschreiben sie nicht. `S.wrow` = von der App geschriebene Zeilen.
  - Supabase `partner_profile()` liefert zusätzlich `simres` (nur src = test), eingespielt am 05.12.; anon hat keinen Zugriff.
  - v147: Stationen-Test-Schritte, Uhr-Runden nur bei eindeutigem Wechsel, «Verlauf der Prognose», Hundertstel «3:29:86».
- **Offen / nächste Schritte:**
  0. v149 pushen (User fragen), dann im Analyse-Tab prüfen: Ski 3:31, Push 1:09, Pull 2:38, BBJ 1:49, Row 3:34, Farmers 1:44, Lunges 2:54, WB 3:05 (Jaimes Uhr).
  1. Auf dem Handy prüfen: beide App neu öffnen. Jaime soll Hinweis «Teamzeiten von Jimoh übernommen» sehen; Analyse-Tab zeigt Solo-Werte (Jaime Ski 3:57, Jimoh 3:58/1:56/3:22/3:02). Falls das Handy die alten Werte zurückschreibt: Abfrage oben wiederholen.
  2. (erledigt) Solo-Benchmarks repariert.
  3. Faktor 1,05 (frisch → Rennen) an der ersten vollen Simulation ab 85 % überprüfen.
  4. Nächster Lauftest: Tag 78 (Di 29.12.).
- **Entscheidungen & Fallstricke:**
  - User: Runden-Zuordnung stimmt; beim Team-Test sollen beide Konten «einfach die gleiche Zeit» haben. Supabase lesen und `partner_profile` ändern hat der User erlaubt (05.12.); Datenkorrektur am 05.12. erlaubt und gemacht.
  - Supabase-Projekt `mwhbjrulzxiwtjvcwojo` (basel-sub60). Konten: `2fd86f84…` = Jaime, `59da2c40…` = Jimoh. Tageschlüssel in `val` ohne führende Null: `2026-12-5|j`.
  - Bei jedem Release `sw.js` (C = "hyrox-vNNN") UND «App-Version NNN» in `index.html` (id="appv") hochzählen. Push auf `main` = sofort live.
  - Node fehlt: Tests mit macOS-jsc (`…/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m`) plus Shims für node:test/assert; ca. 17 Testdateien scheitern nur am Shim (node:fs, assert.rejects), vorher wie nachher gleich.
  - Lokaler Testmodus braucht Node (`scripts/serve.js`); Vorschau-Server darf nicht auf den Desktop (macOS) – Python-Server per Bash starten. `~/Desktop/ai_workspace/.claude/launch.json` zeigt auf localhost:8082.
  - Datenkorrektur 05.12. hat gegriffen: Jaimes Handy übernahm um 19:23 die Teamzeiten (simres from partner, Zeilen «202 kg · 1:01» …).
  - Team-Test-Zeiten nie in Solo-Benchmarks schreiben. Am Testtag lieber keine Zuordnung als eine geratene.
- **Wichtige Dateien:** `baselsub60/src/testsync.js`, `baselsub60/src/profile.js` (partnerProfile, cleanTeamTests), `baselsub60/index.html` (testsFromDay, adoptPartnerTeam, writeSplits, importWatchSplits), `baselsub60/supabase/schema.sql` (partner_profile), `baselsub60/test/testsync.test.js`, `baselsub60/docs/RELEASE_CHECKLIST.md`.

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
