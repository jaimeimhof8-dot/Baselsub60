# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten: Plan, Tests, Rennprognose, Garmin/Strava-Abgleich.
- **Gerade dran:** Garmin über die offizielle **Personal API** (v153). Alles committet und gepusht (`f3ac1d7`), live geprüft. Nächster Schritt liegt beim User: beide tragen in der App einen Garmin-Schlüssel ein (Menü → Strava / Garmin → «Trennen» → Schlüssel einfügen). Danach mit echten Daten prüfen, was Garmin freigibt. Geprüft 05.12. abends (Datenbank): noch kein Schlüssel eingetragen – Jaime hat keinen Garmin-Eintrag, Jimoh nur den alten Login von 13:17. Eintragen scheiterte mit «Garmin nicht erreichbar» (Server: 502). Garmins Adresse ist erreichbar, der Code entspricht Garmins Vorlage. Ursache gefunden: Garmin antwortet unserem Server mit 500, dem Mac mit 200 (siehe «Hat nicht funktioniert»). Edge Function v21 protokolliert Fehler genau («garmin fehler …»). Entscheid offen: welcher andere Weg.
- **Fertig:**
  - 05.12.2026 v153 live: Schlüssel-Eingabe (Gültigkeit 30/90/180/365 Tage, Erinnerung ab 10 Tagen vorher). Edge Function `garmin` Version 19 deployt (über Supabase-MCP, `verify_jwt` false): `connect` mit `apiKey`, Abrufe über `personal.connectapi.garmin.com`, 403 = «nicht freigegeben». Tests in `test/garmin.test.js` grün (jsc).
  - 05.12.2026 v148–v152: Team-Test-Zeiten für beide Konten, Team/Solo getrennt in der Analyse, Tempo-Vorschlag nach Lauftest (`src/tempo.js`).
- **Offen / nächste Schritte:**
  1. Nach dem Eintragen der Schlüssel: In «Erholung der letzten 14 Tage» ablesen (ok / leer / nicht freigegeben). Prüfen, ob Runden (`/splits`), Zeitreihen (`/details`), Pulszonen, Training Readiness und Workout-Export klappen. Schlaf (`/sleep-service/sleep/dailySleep`) und Ruhepuls (`/usersummary-service/v2/dailysummaries`) sind nach Format geraten. Bei Bedarf `reduceWell` anpassen.
  2. Wenn die Personal API reicht: Login-Server `garmin-login/` und Cron `supabase/garmin-cron.sql` abbauen.
  3. Auf beiden Handys v153 bestätigen. Tempo-Karte prüfen, erste Prüfung Di 8.12. (10×400 m). Nächster Lauftest Tag 78 (Di 29.12.).
  4. Faktor 1,05 (frisch → Rennen) an der ersten vollen Simulation ab 85 % prüfen.
- **Entscheidungen & Fallstricke:**
  - User will: alter Garmin-Weg bleibt, bis der Schlüssel eingetragen ist. Ein neuer Schlüssel überschreibt den alten Zugang in `garmin_tokens`. Push + Deploy hat der User erlaubt (05.12.).
  - Personal API: nur eigene Daten, Schlüssel nur einmal sichtbar, Zugang gilt 24 Std. (kein Refresh). Doku: Garmin GitHub `garmin/connect-personal-api-python`.
  - Kein Node und kein Deno auf dem Mac. Tests mit jsc (`…/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m`) plus Shims für node:test/assert. «Server-Fehler werden zu Handlungsanweisungen» scheitert nur am Shim (`assert.rejects`). Edge Functions über Supabase-MCP `deploy_edge_function` deployen (alle 3 Dateien mitschicken).
  - Supabase-Projekt `mwhbjrulzxiwtjvcwojo`. Konten: `2fd86f84…` = Jaime, `59da2c40…` = Jimoh. Push auf `main` = sofort live.
  - Bei jedem Release `sw.js` (C = "hyrox-vNNN") UND «App-Version NNN» in `index.html` (id="appv") hochzählen.
  - Team-Test-Zeiten nie in Solo-Benchmarks schreiben. Tempos nur nach Testtagen ändern, max. 3 s/km.
- **Wichtige Dateien:** `baselsub60/supabase/functions/garmin/index.ts`, `baselsub60/supabase/functions/garmin/reduce.js`, `baselsub60/src/garmin.js`, `baselsub60/index.html` (garminCard, garminKey, gmStore), `baselsub60/test/garmin.test.js`, `baselsub60/SETUP.md` (Garmin-Abschnitt), `baselsub60/docs/RELEASE_CHECKLIST.md`.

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
- Garmin Personal API über Supabase (05.12.): Schlüssel-Tausch liefert vom Supabase-Server immer 500 (ohne Text), vom Mac aus mit demselben Schlüssel 200. Eigener User-Agent wie Garmins Python-Vorlage half nicht (v21). Vermutung: Garmin sperrt Rechenzentren. Direkt aus dem Browser geht auch nicht (Garmin erlaubt kein CORS). → Anderen Weg wählen (siehe «Gerade dran»).
- Vorschau-Server auf dem Desktop starten: macOS blockiert das. Python-Server per Bash nutzen.
