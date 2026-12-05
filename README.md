# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten: Plan, Tests, Rennprognose, Garmin/Strava-Abgleich.
- **Gerade dran:** Garmin Personal API läuft (05.12.): Jaime verbunden mit Schlüssel (1 Jahr gültig), Abgleich ohne Fehler. Datenabrufe vom Supabase-Server klappen also, nur der Schlüssel-Tausch muss über Vercel (`api/garmin-exchange.js`). Erster Abgleich: Aktivitätenliste ok, Erholung ok (HRV, Body Battery, Ruhepuls, Schlaf, Schritte; 60 Tage), Training Readiness «leer». Runden/Zeitreihen noch nicht geprüft (keine neue Einheit nötig gewesen). Nächster Schritt: nach der nächsten Trainingseinheit prüfen, ob Runden (`/splits`) und Zeitreihe (`/details`) kommen (`garmin.series` in plan_state: ok/err); Jimoh auf Schlüssel umstellen.
- **Fertig:**
  - 05.12. v154: «Auf Uhr senden» fehlte in der neuen Tageskarte (Heute, «Als Nächstes»), jetzt drin. Senden über den Schlüssel noch nicht getestet.
  - 05.12. Jaime per Garmin-Schlüssel verbunden, erster Abgleich ohne Fehler.
  - 05.12. Garmin-Tausch über Vercel: `api/garmin-exchange.js` + Edge Function v23, Geheimwort gesetzt, Probe entfernt.
  - 05.12. Edge Function `garmin` v20/v21: genaue Fehler im Protokoll (`garmin fehler {…}` in function_logs), User-Agent wie Python-Vorlage (half nicht). Lokal = live, alles gepusht.
  - 05.12. v153 live: Schlüssel-Eingabe in der App (Menü → Strava / Garmin → «Trennen» → Schlüssel einfügen), Gültigkeit 30–365 Tage.
  - 05.12. v148–v152: Team-Test-Zeiten, Team/Solo getrennt, Tempo-Vorschlag nach Lauftest (`src/tempo.js`).
- **Offen / nächste Schritte:**
  1. Nach der nächsten Einheit: Runden, Zeitreihe und Pulszonen über die Personal API prüfen. Training Readiness ist «leer» (nicht freigegeben oder anderes Format?). Ruhepuls/Schlaf: Werte in der App auf Plausibilität prüfen (Format war geraten, `reduceWell`).
  2. Jimoh in der App auf Schlüssel umstellen (Menü → Strava / Garmin → Trennen → Schlüssel). Danach `garmin-login/`, `garmin-login.py` und `supabase/garmin-cron.sql` abbauen.
  3. App: «Garmin nicht erreichbar» erscheint bei jedem unerwarteten Fehler – Meldung bei Garmin-500 ehrlicher machen.
  4. Auf beiden Handys v153 bestätigen, Tempo-Karte prüfen (Di 8.12. 10×400 m), Lauftest Tag 78 (Di 29.12.). Faktor 1,05 an erster Simulation ab 85 % prüfen.
- **Entscheidungen & Fallstricke:**
  - Jaime: Personal-API-Schlüssel (seit 05.12., Anzeigename «Personal API», weil Garmin das Profil nicht freigibt). Jimoh: noch alter Login (Token-Datei + Cron).
  - Der User hat den Vercel-Test und das Hochladen/Pushen dafür erlaubt (05.12.). Deploys der Edge Function brauchen jeweils seine Freigabe (Sicherheitsprüfung blockt sonst).
  - Garmin erlaubt keine Browser-Anfragen (CORS 403) → App kann nicht direkt tauschen. Schlüssel nie in den Chat: Tests per `read -rs` im Terminal (nicht `pbpaste`, Zwischenablage wird vom Befehl überschrieben).
  - Kein Node/Deno auf dem Mac, Tests mit jsc + Shims. Edge Functions über Supabase-MCP `deploy_edge_function` (alle 3 Dateien, `verify_jwt` false). Supabase-Projekt `mwhbjrulzxiwtjvcwojo`; Konten `2fd86f84…` = Jaime, `59da2c40…` = Jimoh. Push auf `main` = sofort live.
  - Bei App-Release `sw.js` (C = "hyrox-vNNN") UND «App-Version NNN» in `index.html` (id="appv") hochzählen. Team-Zeiten nie in Solo-Benchmarks; Tempos nur nach Testtagen, max. 3 s/km.
- **Wichtige Dateien:** `baselsub60/api/garmin-exchange.js`, `test/garmin-exchange.test.js`, `baselsub60/supabase/functions/garmin/index.ts`, `baselsub60/src/garmin.js`, `baselsub60/index.html` (garminCard, garminKey, gmStore), `baselsub60/garmin-login/` (alter Login-Server auf Vercel), `baselsub60/SETUP.md`, `baselsub60/README.md` («Hat nicht funktioniert»).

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
- Garmin Personal API über Supabase (05.12.): Schlüssel-Tausch liefert vom Supabase-Server immer 500 (ohne Text), vom Mac aus mit demselben Schlüssel 200. Eigener User-Agent wie Garmins Python-Vorlage half nicht (v21). Vermutung: Garmin sperrt Rechenzentren. Von Vercel aus klappt der Tausch (200, 05.12.). Direkt aus dem Browser geht auch nicht (Garmin erlaubt kein CORS). → Anderen Weg wählen (siehe «Gerade dran»).
- Geheimwort per `openssl rand -hex 32 | pbcopy` eingetragen (05.12.): Vercel speicherte den Zeilenumbruch mit → Supabase-Anfrage abgelehnt (`relay 401 secret`). Jetzt: Vercel vergleicht ohne Leerzeichen/Umbruch (`89dfcf2`).
- Vorschau-Server auf dem Desktop starten: macOS blockiert das. Python-Server per Bash nutzen.
