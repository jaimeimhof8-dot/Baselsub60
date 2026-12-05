# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten; Plan, Tests, Rennprognose.
- **Gerade dran:** v151 gepusht (Team-Analyse ohne Solo-Ziele). Auf dem Handy noch nicht bestätigt.
- **Fertig:**
  - 05.12.2026 v153 live (`282a5e7`, Vercel geprüft; Edge Function `garmin` Version 19 deployt, startet): Garmin über die offizielle **Personal API**. Schlüssel aus Garmin Connect in der App eintragen (Gültigkeit 30–365 Tage, Erinnerung ab 10 Tagen vorher). Edge Function `garmin`: `connect` mit `apiKey`, Abrufe über `personal.connectapi.garmin.com`, 403 = «nicht freigegeben» statt «neu anmelden». Schlaf über `/sleep-service/sleep/dailySleep`, Ruhepuls über `/usersummary-service/v2/dailysummaries` (Format geraten, nicht mit echten Daten geprüft). Alter Passwort-Weg bleibt als Notlösung (aufklappbar). Tests in `test/garmin.test.js`.
  - 05.12.2026 v152 live (`0716377`, Vercel geprüft): Tempo nach Lauftest (`src/tempo.js`). Karte «Intervalle X s/km schneller», wenn beide unter der Testvorgabe lagen (max. 3 s/km, langsamerer zählt, nur Intervalle bis und mit nächstem Lauftest; Zone 2/4:05 fix). Alter Stand in `S.tempo.days`. Erste erledigte Einheit danach wird geprüft (RPE ≥ 9, Ø > Ziel + 3 s/km, Puls über Puls-Ziel → Karte «Alte Tempos»). Fix: Lauftest-Zeiten von der Uhr ersetzen ältere im Testblatt (`tests.lauf_at`), vorher blieben die Oktober-Werte stehen. Mit echtem Plan + Werten 1.12. durchgerechnet: 8.12. 3:45→3:42, 15.12. 3:53→3:50, 22.12. 4:10→4:07, Test 29.12. 3:51→3:48.
  - 05.12.2026 v151: Team-Stationstag → Solo-Plan-Ziele und Solo-Vorwerte raus, stattdessen `teamRef` = echte Teamzeiten St. Gallen 2026 (`TEAM_ANCHOR`); Vergleichskasten (`s7Prev`) trennt Team/Solo; Coach-Hinweis: Pausen/tiefer Puls im Team normal.
  - 05.12.2026 v150: Coach-Analyse vergleicht Team-Stationseinheiten nur mit Team (similar + `tests.teamStation` aus `S.simres`), Solo nur mit Solo. Vorher: Team-Test mit letztem Solo-Test verglichen.
  - 05.12.2026 v149 live: Analyse-Tab → Stationen am Stationen-Test eindeutig Station/Pause (`splitPhases` nutzt bei `steps.test` die Regel von `testLapTimes`, sonst keine Zuordnung). Vorher fuzzy: Push 2:01 = Pause, WB 5:29 = Pause+WB.
  - 05.12.2026 Datenkorrektur in Supabase (vom User erlaubt): Jimoh `tests.station` zurück auf Ski 3:58, Push 1:56, Pull 3:22, BBJ 3:02 (Rest leer), `tests.at` 2026-11-26, `simres["2026-12-05"]` = Team-Test (hand 8); Jaime Ski 3:57, `tests.at` 2026-12-01. `_t` beider auf jetzt gesetzt. Alter Stand in `plan_state_history`.
  - 05.12.2026 v148 live: Team-Test – beide Konten bekommen dieselbe Teamzeit. `pickTeamEntry` (src/testsync.js): mehr Hand-/Stoppuhrzeiten (`hand`) vor Uhr-Runden, sonst früherer Eintrag (`at`). `adoptPartnerTeam` (index.html) übernimmt die Partner-Teamzeit in S.simres (`from: "partner"`) und in leere/Gewichts-/App-Zeilen; eigene Uhr-Runden überschreiben sie nicht. `S.wrow` = von der App geschriebene Zeilen.
  - Supabase `partner_profile()` liefert zusätzlich `simres` (nur src = test), eingespielt am 05.12.; anon hat keinen Zugriff.
  - v147: Stationen-Test-Schritte, Uhr-Runden nur bei eindeutigem Wechsel, «Verlauf der Prognose», Hundertstel «3:29:86».
- **Offen / nächste Schritte:**
  0. Personal API ist live. Bestehende Garmin-Verbindungen (alter Weg) laufen weiter, bis jemand einen Schlüssel einträgt (überschreibt den alten Zugang). Jetzt: Jaime und Jimoh tragen je einen Schlüssel ein, dann prüfen, ob Runden, Zeitreihen, Pulszonen, Readiness und Workout-Export freigegeben sind (Tab «Erholung der letzten 14 Tage» zeigt «nicht freigegeben»). Danach Login-Server/Cron abbauen, falls nicht mehr gebraucht.
  1. Auf dem Handy prüfen: beide App neu öffnen. Jaime soll Hinweis «Teamzeiten von Jimoh übernommen» sehen; Analyse-Tab zeigt Solo-Werte (Jaime Ski 3:57, Jimoh 3:58/1:56/3:22/3:02). Falls das Handy die alten Werte zurückschreibt: Abfrage oben wiederholen.
  2. (erledigt) Solo-Benchmarks repariert.
  3. Faktor 1,05 (frisch → Rennen) an der ersten vollen Simulation ab 85 % überprüfen.
  4. Nächster Lauftest: Tag 78 (Di 29.12.).
  5. Auf beiden Handys (v152 ist live): App öffnen → Testblatt zeigt Lauftest 1.12., Karte «Intervalle 3 s/km schneller» erscheint erst, wenn auch Jimohs Gerät seine Werte hochgeladen hat (bis dahin «Tempos noch offen»). Beide tippen selbst auf Übernehmen. Erste Prüfung: Di 8.12. (10×400 m).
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

## Hat nicht funktioniert
_Damit Claude dieselben Fehler nicht wiederholt. Format: Was versucht → warum gescheitert → was stattdessen._
- Runden am Stationen-Test «ungefähr» zuordnen: ergab falsche Werte (Push 2:01 als Pause). Jetzt: nur bei eindeutigem Wechsel, sonst gar nicht (v147/v149).
- Team-Test mit Solo-Test vergleichen: falsche Coach-Analyse. Team nur mit Team vergleichen (v150).
- `npm test` / Node: Node ist nicht installiert. Tests laufen mit macOS-jsc + Shims.
- Vorschau-Server auf dem Desktop starten: macOS blockiert das. Python-Server per Bash nutzen.
