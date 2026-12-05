# Läufe automatisch auf die Uhr senden – Entwurf (kurz)

Freigegeben von Jaime am 05.12.2026.

## Warum
Jaime will nicht jeden Lauf von Hand mit «Auf Uhr senden» schicken. Die Läufe aus dem Plan sollen von selbst im Garmin-Kalender stehen.

## Ziele
- Läufe von heute bis +6 Tage, die noch nicht auf der Uhr sind, automatisch senden.
- Für Jaime und Jimoh, jeweils auf die eigene Uhr. Schalter «Läufe automatisch senden» (Standard: an).
- Anzeige «✓ auf der Uhr» beim Lauf.

## Nicht-Ziele / Anti-Ziele
- Kein falsches Workout auf der Uhr: Läufe mit nicht erkannten Zeilen (`skipped`) werden nie automatisch gesendet.
- Keine Stations- oder Kraftteile auf die Uhr.
- Kein Senden ohne App-Öffnen (bewusst, siehe Ansätze).

## Ansätze
- **A) In der App beim Öffnen und nach jedem Garmin-Abgleich (gewählt).** Die App kennt den echten Tagesplan (`dayPlan`: verschoben, angepasst, verletzt, solo). Nachteil: ohne Öffnen kommt nichts nach.
- B) Server-Cron jede Nacht. Müsste `dayPlan` samt Verschiebungen nachbauen (fehleranfällig) oder schickt falsche Läufe. Verworfen.

## Wie (entschieden)
- Auslöser: Start der App und Ende von `garminSync`. Nur wenn Garmin verbunden ist und senden kann (`conn.send` bzw. alter Login).
- Gesendet-Liste pro Person (in der synchronisierten Personen-Ablage, z. B. `S.garmin.sent`): `{datum: {id, fp}}`; `fp` = Fingerabdruck aus Name + Schritten.
- Ändert sich der Lauf (anderer `fp`) oder wird der Tag ein Ruhetag oder Nicht-Lauf: altes Workout in Garmin löschen (neue Server-Aktion `delete-workout`), dann ggf. neu senden.
- Fehler: orange Meldung, kein Wiederholen bis zum nächsten Auslöser. `send_login` → Hinweis wie beim Knopf.
- Neu: Leiter-Erkennung in `src/garmin-workout.js` («Leiter 600 m @ 4:05/km, 1 km @ …, Trabpause 4×200 m @ 6:30/km»).

## Dem Umsetzer überlassen
- Genaue Ablage der Gesendet-Liste, Form des Fingerabdrucks, Platz des Schalters in der Garmin-Karte.
- Vergangene Tage: Einträge älter als heute nur aus der Liste entfernen, in Garmin nichts löschen.
