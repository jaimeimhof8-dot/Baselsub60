# Basel Sub-60

Trainings-App (PWA) für HYROX Basel 2027, Ziel unter 60 Minuten. Läuft im Browser und als installierte App auf dem Handy.

## Status
- Stand 03.12.2026: Ordner aufgeräumt (Pläne und Notizen in `docs/`, alte Trainingspläne in `plans/archiv/`). Am App-Code nichts geändert.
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
