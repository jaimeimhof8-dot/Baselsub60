# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Stand
- **Ziel:** Trainings-App (PWA) für HYROX Basel 2027 Doubles mit Jimoh, Ziel unter 60 Minuten: Plan, Tests, Rennprognose, Garmin/Strava-Abgleich.
- **Gerade dran:** Läufe automatisch auf die Uhr (v157, Entwurf `docs/superpowers/specs/2026-12-05-auto-senden-design.md`). Server `garmin` v25 und App v157 live (05.12.). Offen: App öffnen, Garmin-Kalender der nächsten 7 Tage prüfen.
  Bewusst offen (klein): 403 beim Löschen schaltet Senden ab; zwei Geräte senden gleichzeitig, bevor sie sich abgleichen → evtl. doppelt.
- **Fertig:**
  - 13.12. v165 + Edge Function garmin v27 (Tests grün, Server-Weg erst beim nächsten Abruf geprüft): Rundenübernahme. Ursache: Seit dem Umstieg auf die Personal API (05.12.) liefert Garmin dort keine Runden (404 auf /splits und /typedsplits), bei keiner Aktivität. Jetzt fragt der Server dann über den alten Login (`tok.send`) auf dem bisherigen Host (`lapsOf`, Protokoll «garmin runden … über login»), Marke `lapsV: 4`. Die App fragt Einheiten mit lapsV 3 ohne echte Runden einmal neu an (`lapsDone`, `src/laps.js`). Mehrere Aufzeichnungen eines Tages (z. B. Einlaufen separat, Halb-Simulation auf Zeit) werden für die Übernahme aneinandergehängt (`lapSets`, `watchSplitsFor`).
  - 09.12. v163 (Tests grün, im Browser noch nicht geprüft): Laufband-Intervalle nach Rundenzeit. Bei Laufband-Läufen ohne eingetragenes Tempo bekommt jede erkannte Wiederholung die geplante Strecke (z. B. 400 m), die Zeit der Uhr bleibt (`planDistPhases`, `src/treadmill.js`); Ziel = Zielzeit aus dem Plan (1:29). 08.12.: 10 von 10 im Ziel statt 1. Dazu `intervalPlan` (`src/dash-v3.js`): nur der Hauptblock zählt (keine Steigerung als Intervall), Zieltempo aus seiner eigenen Planzeile (vorher 3:40 der Steigerungen statt 3:42); Abweichung im Analyse-Tab über den Runden-Index statt die Reihenfolge.
  - 09.12. v162 (Tests grün, im Browser noch nicht geprüft): Laufband-Tempo korrigieren. Die Uhr schätzt auf dem Laufband Strecke und Tempo aus der Armbewegung. Im Analyse-Tab erscheint bei Laufband-Läufen (Name «Laufband/Treadmill/Indoor») die Karte «Laufband-Tempo»: echtes Tempo (km/h oder Pace) eintragen, daraus ein Faktor `act.cal`, der Strecke, Runden und Zeitreihe skaliert (`src/treadmill.js`). Bleibt beim nächsten Garmin-Abruf erhalten (`mergeActs`). Ohne Eintrag kein «verfehlt», sondern «Pace geschätzt (Laufband)».
  - 09.12. v161 (Tests grün, im Browser noch nicht geprüft): Analyse-Tab zeigte bei Meter-Intervallen (z. B. 10×400 m) «Kilometer» statt «Intervalle». Ursache: In `sessionKind` (`src/an-session.js`) stand im Muster statt `\b` ein Steuerzeichen (Backspace), seit v131 galt jeder Lauf mit «×… m» als locker. Gleicher Fehler in `scripts/serve.js` behoben.
  - 09.12. v160 + Server `garmin` v26 (Tests grün, im Browser noch nicht geprüft): Laufband-Lauf vom 08.12. hatte keine Runden, Garmin antwortet auf `/splits` und `/typedsplits` mit 404/leer (Protokoll 09.12. 16:08). Neu: Läufe ohne Runden bekommen Ersatz-Runden aus der Tempo-Kurve (`src/series-laps.js`, `lapsFrom: "series"`, gesetzt in `garmin.mergeActs`); echte Runden ersetzen sie. Auf den echten Daten erkannt: Einlaufen, 4×100 m, 10×400 m mit Trabpause, Auslaufen. Abschnitte sind etwas kürzer als manuelle Runden (Grenze = Tempowechsel). Uhr-Box zeigt «Abschnitte aus der Tempo-Kurve erkannt». Server v26 protokolliert leere Runden und versucht `/typedsplits`.
  - 09.12. v159 (live seit 09.12., Tests grün, im Browser noch nicht geprüft): Intervalle in Läufen mit mehreren Blöcken erkannt. Vorher nahm die App die erste Planzeile mit Wiederholungen («Einlaufen 1 km → Steigerungen 4×100 m») und zählte die ganzen 10×400 als Auslaufen. Jetzt: `parseReps` nimmt den Hauptblock (Trabpause zählt nicht), `runBlocks`/`blockSummary` (`src/laps.js`) erkennen Einlaufen, Steigerungen, Intervalle mit Trabpause und Auslaufen; Auswertung (`splitPhases`, Modus `plan-blocks`), Uhr-Box und Analyse nutzen das. Manuelle 400er, die GPS als 355 m misst, zählen jetzt auch in `segmentRuns`. Test mit den echten Runden vom 08.12. (`test/run-blocks.test.js`).
  - 05.12. v158 (nicht im Browser geprüft, nur Tests): kein doppeltes Workout mehr. Knopf und Automatik laufen nacheinander über `createSender` (`src/garmin-auto.js`). Vor dem Senden steht ein Merker (`pending`) in `S.garmin.sent`. Geht Garmins Antwort verloren, sendet die Automatik den Tag nicht nochmals, die Karte zeigt «Unklar, ob auf der Uhr» mit «Nochmals senden». Auto-Senden zeichnet nicht mehr neu, während ein Eingabefeld aktiv ist.
  - 05.12. Test-Werkzeug repariert: `dev/jsc-test.sh` (ohne Angabe, aus jedem Ordner) lässt alle 57 Testdateien laufen (559 Tests, alle grün). Vorher brachen 22 ab, weil dem Ersatz für Node Teile fehlten (u. a. `doesNotMatch`, `URL`, Dateien lesen), nicht wegen der App.
  - 05.12. v157: Läufe automatisch auf die Uhr (heute bis +6 Tage, nach jedem Garmin-Abgleich; ersetzen/löschen bei Änderungen; Leiter erkannt). Schalter in der Garmin-Karte.
  - 05.12. «Auf Uhr senden» klappt (Jaime, 22:12): Daten über den Schlüssel, Senden über den alten Login (`tok.send`).
  - 05.12. v156: Warn-Hinweise bleiben länger stehen (bis 15 s) und lassen sich antippen.
  - 05.12. Edge Function `garmin` v24 hochgeladen (Schlüssel für Daten, alter Login als `tok.send` fürs Senden), danach App v155 (sw.js + «App-Version 155») gepusht.
  - 05.12. Ursache gefunden: Die Personal API kann nur lesen. Workout anlegen gibt 404 (die App zeigte «Garmin nicht erreichbar»). Jaimes alter Login wurde beim Umstieg auf den Schlüssel überschrieben (eine Zeile pro Person in `garmin_tokens`).
  - 05.12. v154 live: «Auf Uhr senden» fehlte in der neuen Tageskarte (`s7HeroHtml`, Heute / «Als Nächstes»), jetzt über `watchRow()` drin. Im Browser bestätigt.
  - 05.12. Jaime per Garmin-Schlüssel verbunden, Datenabgleich ohne Fehler. Tausch über Vercel (`api/garmin-exchange.js`).
- **Offen / nächste Schritte:**
  1. Prüfen, ob das gesendete Workout auf der Uhr richtig ankommt (Schritte, Tempo-Bereiche, im Kalender am richtigen Tag).
  2. Nach der nächsten Einheit: Runden, Zeitreihe und Pulszonen über die Personal API prüfen. Training Readiness ist «leer».
  3. Jimoh auf Schlüssel umstellen. Sein alter Login bleibt dabei automatisch als Sende-Zugang (`withKey`). `garmin-login/` darum **nicht** abbauen, er wird fürs Senden gebraucht.
  4. Auf beiden Handys die neue Version bestätigen (App einmal ganz schliessen).
  5. Bei v158 im Garmin-Kalender prüfen: jeder Lauf genau einmal drin.
- **Später verbessern (Durchsicht 05.12., Reihenfolge = Wichtigkeit):**
  1. Stumme Fehler: 33 leere `catch {}` in `index.html`. Mindestens bei Backup/Import und Garmin/Strava einen Hinweis zeigen (sonst unbemerkter Datenverlust).
  2. Uhr-Senden Restfälle: zwei Geräte senden denselben Tag, bevor sie sich abgleichen → evtl. doppelt; 403 beim Löschen schaltet Senden ab.
  3. 14 Browser-Fenster (`confirm()`/`alert()`) durch ein eigenes Fenster im App-Stil ersetzen (in der iPhone-App anders und passt nicht zum Design).
  4. 15 Knöpfe unter 44 px (`min-height` 28–40 px) vergrössern: Daumen trifft schlecht.
  5. Drei Analyse-Ansichten (`analysis`, `analysisc`, `analysisv`) auf eine reduzieren.
  6. Design-Werte vereinheitlichen: 35 Schriftgrössen, 59 feste Farben, 105 `!important` → Tokens (Plan in `docs/BESTANDSAUFNAHME.md`, Abschnitt 4).
  7. Kleinigkeit: «1 Schritt» oben rechts bei einfachen Läufen weglassen.
  _Erledigt: Version von Hand hochzählen wird jetzt von `test/sw.test.js` geprüft (läuft seit dem reparierten Test-Werkzeug)._
- **Entscheidungen & Fallstricke:**
  - Vom User entschieden (05.12.): Schlüssel (Personal API) für die Daten, alter Login nur fürs Senden auf die Uhr. Der alte Login liegt verschlüsselt als `tok.send` im selben `garmin_tokens`-Eintrag, und der Cron `refresh-all` erneuert ihn mit.
  - Server zuerst, App danach: Die neue App mit dem alten Server würde den Schlüssel durch den alten Login ersetzen.
  - Edge-Function-Deploy und DB-Lesen per MCP blockt die Sicherheitsprüfung ohne ausdrückliche Freigabe des Users, also vorher fragen.
  - Der Plan liegt in `shared_plan` (team «basel»), Läufe im Format «6 km Zone 2 @ 5:20/km». Werden die Schritte erkannt (`planSteps`), erscheint der Knopf. Am 05.12. war Stationstag, deshalb kein Knopf.
  - Kein Node/Deno auf dem Mac, Tests mit `dev/jsc-test.sh test/<datei>.test.js` (jsc + Shim) (`checkModuleSyntax` für das Modul-Skript in index.html). Supabase-Projekt `mwhbjrulzxiwtjvcwojo`; `2fd86f84…` = Jaime, `59da2c40…` = Jimoh. Push auf `main` = sofort live.
  - Bei App-Release `sw.js` UND «App-Version» in `index.html` hochzählen (bei v154 vergessen, Anzeige steht auf 153).
- **Wichtige Dateien:** `baselsub60/supabase/functions/garmin/index.ts`, `baselsub60/supabase/functions/garmin/tokens.js`, `baselsub60/test/garmin-tokens.test.js`, `baselsub60/src/garmin.js`, `baselsub60/index.html` (garminCard, gmSendBox, gmLoginForms, gmStore, watchRow, gm-push), `baselsub60/garmin-login/`, `baselsub60/README.md` («Hat nicht funktioniert»).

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
- Workout auf die Uhr senden über den Personal-API-Schlüssel (05.12.): Garmin antwortet 404, die Personal API kann nur lesen (auch Garmins Python-Vorlage kennt nur GET). → Senden über den alten Login (`tok.send`).
_Damit Claude dieselben Fehler nicht wiederholt. Format: Was versucht → warum gescheitert → was stattdessen._
- Runden am Stationen-Test «ungefähr» zuordnen: ergab falsche Werte (Push 2:01 als Pause). Jetzt: nur bei eindeutigem Wechsel, sonst gar nicht (v147/v149).
- Team-Test mit Solo-Test vergleichen: falsche Coach-Analyse. Team nur mit Team vergleichen (v150).
- `npm test` / Node: Node ist nicht installiert. Tests laufen mit macOS-jsc + Shims.
- Garmin Personal API über Supabase (05.12.): Schlüssel-Tausch liefert vom Supabase-Server immer 500 (ohne Text), vom Mac aus mit demselben Schlüssel 200. Eigener User-Agent wie Garmins Python-Vorlage half nicht (v21). Vermutung: Garmin sperrt Rechenzentren. Von Vercel aus klappt der Tausch (200, 05.12.). Direkt aus dem Browser geht auch nicht (Garmin erlaubt kein CORS). → Anderen Weg wählen (siehe «Gerade dran»).
- Geheimwort per `openssl rand -hex 32 | pbcopy` eingetragen (05.12.): Vercel speicherte den Zeilenumbruch mit → Supabase-Anfrage abgelehnt (`relay 401 secret`). Jetzt: Vercel vergleicht ohne Leerzeichen/Umbruch (`89dfcf2`).
- Vorschau-Server auf dem Desktop starten: macOS blockiert das. Python-Server per Bash nutzen.
