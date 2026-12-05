# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten: Plan, Tests, Rennprognose, Garmin/Strava-Abgleich.
- **Gerade dran:** Garmin Personal API (Schlüssel statt Passwort) funktioniert nicht über Supabase: Garmin antwortet dem Supabase-Server beim Schlüssel-Tausch immer mit 500, dem Mac mit demselben Schlüssel mit 200. Test, ob es von **Vercel** aus klappt: `api/garmin-probe.js` ist live (gepusht `0a02139`, mit Fantasie-Schlüssel geprüft → `"garmin":401`, Region iad1). **Nächster Schritt liegt beim User:** im Terminal ausführen und Antwort-Zeile schicken:
  `read -rs "K?Garmin-Schlüssel einfügen, dann Enter: " && echo && curl -s -X POST -H "Content-Type: application/json" -d "{\"apiKey\":\"${K//[[:space:]]/}\"}" https://baselsub60.vercel.app/api/garmin-probe; echo; unset K`
  - `"garmin":200` → Schlüssel-Tausch (und evtl. Datenabrufe) über Vercel bauen, Supabase-Function ruft dann Vercel oder App ruft Vercel.
  - `"garmin":500` → Vercel auch gesperrt. Optionen: iPhone-Kurzbefehl holt täglich den 24-Std.-Zugang von zu Hause, oder alter Weg bleibt.
  - Danach `api/garmin-probe.js` entfernen oder zur echten Lösung ausbauen.
- **Fertig:**
  - 05.12. Edge Function `garmin` v20/v21: genaue Fehler im Protokoll (`garmin fehler {…}` in function_logs), User-Agent wie Python-Vorlage (half nicht). Lokal = live, alles gepusht.
  - 05.12. v153 live: Schlüssel-Eingabe in der App (Menü → Strava / Garmin → «Trennen» → Schlüssel einfügen), Gültigkeit 30–365 Tage.
  - 05.12. v148–v152: Team-Test-Zeiten, Team/Solo getrennt, Tempo-Vorschlag nach Lauftest (`src/tempo.js`).
- **Offen / nächste Schritte:**
  1. Vercel-Test auswerten (oben), dann Garmin-Weg entscheiden und bauen.
  2. Wenn ein Weg klappt: mit echten Daten prüfen, was Garmin freigibt (Runden, Zeitreihen, Pulszonen, Readiness, Schlaf, Ruhepuls – letztere zwei nach Format geraten, `reduceWell`). Danach evtl. `garmin-login/` und `supabase/garmin-cron.sql` abbauen.
  3. App: «Garmin nicht erreichbar» erscheint bei jedem unerwarteten Fehler – Meldung bei Garmin-500 ehrlicher machen.
  4. Auf beiden Handys v153 bestätigen, Tempo-Karte prüfen (Di 8.12. 10×400 m), Lauftest Tag 78 (Di 29.12.). Faktor 1,05 an erster Simulation ab 85 % prüfen.
- **Entscheidungen & Fallstricke:**
  - Jaimes Schlüssel ist gültig (Mac-Test 200). Jaime hat keinen Garmin-Eintrag in `garmin_tokens`, Jimoh den alten Login. Alter Weg bleibt, bis ein neuer funktioniert.
  - Der User hat den Vercel-Test und das Hochladen/Pushen dafür erlaubt (05.12.). Deploys der Edge Function brauchen jeweils seine Freigabe (Sicherheitsprüfung blockt sonst).
  - Garmin erlaubt keine Browser-Anfragen (CORS 403) → App kann nicht direkt tauschen. Schlüssel nie in den Chat: Tests per `read -rs` im Terminal (nicht `pbpaste`, Zwischenablage wird vom Befehl überschrieben).
  - Kein Node/Deno auf dem Mac, Tests mit jsc + Shims. Edge Functions über Supabase-MCP `deploy_edge_function` (alle 3 Dateien, `verify_jwt` false). Supabase-Projekt `mwhbjrulzxiwtjvcwojo`; Konten `2fd86f84…` = Jaime, `59da2c40…` = Jimoh. Push auf `main` = sofort live.
  - Bei App-Release `sw.js` (C = "hyrox-vNNN") UND «App-Version NNN» in `index.html` (id="appv") hochzählen. Team-Zeiten nie in Solo-Benchmarks; Tempos nur nach Testtagen, max. 3 s/km.
- **Wichtige Dateien:** `baselsub60/api/garmin-probe.js`, `baselsub60/supabase/functions/garmin/index.ts`, `baselsub60/src/garmin.js`, `baselsub60/index.html` (garminCard, garminKey, gmStore), `baselsub60/garmin-login/` (alter Login-Server auf Vercel), `baselsub60/SETUP.md`, `baselsub60/README.md` («Hat nicht funktioniert»).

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
