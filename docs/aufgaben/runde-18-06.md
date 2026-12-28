# Prüfrunde 18 an 4.36.0 (06 · Prüfen)

Stand: `origin/main` 50af1c3 in `claude/ironlog-06-pruefen` eingemischt. Kein App-Code geändert. Chromium (390 px, Text-Import auch 320 px), Demo-Daten oder leere App, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Keine falsche Zahl ohne Hinweis, kein Datenverlust, keine fehlende Funktion, keine Skriptfehler.

Tests: `npm test` 287/287, `npm run test:e2e` 99/99, Abnahme 4.7.2 → 4.36.0 ohne neue Abweichung.

## Funde aus Runde 17, erneut

- Neuer Trainingstag für heute: erscheint mit der ersten Übung sofort im Training.
- `3 Bier à 0,5 l, je 215 kcal` → 645; `2 Cola 0,33 l, je 139 kcal` → 278.
- Kürbissuppe, 2 von 4 Tellern → 420, Knopf „Nur eins: 210 kcal“.
- `… du hattest anderthalb` → 1.200, Knopf „Nur eins: 800 kcal“.
- Der eingefügte Text steht über den Werten; „Text ändern“ holt ihn zurück und liest neu.

## Bisher nicht Geprüftes

- **Übungssuche** (21 Übungen): findet, ohne Treffer „neu anlegen“.
- **Trainingstag löschen:** fragt nach, die 54 Einheiten bleiben, Kalender und Statistik stimmen.
- **Monatswechsel:** September bis Dezember vor und zurück, Zahlen passen zur Datenbank, weiter als heute gesperrt.
- **„Doch trainiert“** nach Skip und nach Krank, auch nach Neuladen.
- **Nachgeholt, vorgezogen, Extra, zweite Einheit am Tag:** Woche und Kalender richtig.
- **Plan mehrfach am selben Tag ändern** (Wochentage, Name, Übung dazu und weg, Tag löschen) mit angefangenem Training: kein Satz verloren, Einheit wird gespeichert.
- **Über Mitternacht:** Training bleibt auf Donnerstag, gespeichert mit Datum und 20 Minuten; morgens steht Freitag bereit.

## Ernährung, Körper, Fortschritt, Einstellungen

Vollständig bedient, gespeicherte Werte gegen die Datenbank gerechnet: N1–N17, D1–D40, D43, D45–D59, U1–U11, Z1–Z4, K1–K14, K18–K20, Woche, Übungen, Muskeln, Kalender, B1, B2, B9–B11, B15, B18, alle Löschstufen, 9 Farbschemata.

## Backup hin und zurück

Mit angefangenem Training, neuem Trainingstag und gemerktem Gericht als Datei in eine leere App: Verlauf, Geräte, Trainingstage, Übungen und Training kommen an. Unterschiede nur ergänzte Standardfelder; das Farbschema ist eine Geräte-Einstellung und nicht im Backup.

## Kleinigkeiten

- Ernährungs-Verlauf, Zeitraum: „Bis“ früher als „Von“ zeigt in beiden Feldern dasselbe Datum, das Diagramm stimmt (wie 4.7.2).
- Körper ohne Gewicht: Nach Größe und Geschlecht steht weiter „Trag Größe und Geschlecht ein“.
- Maße: „ein Wert für beide Seiten“ wird nicht gemerkt, dort fehlen die grauen letzten Werte.
- CSV-Import: Ein Gewicht mit Datum in der Zukunft steht groß als „Gewogen morgen“ (wie 4.7.2).
- Daily „Alle X Tage“: 91 wird ohne Meldung als 90 gespeichert.
- Mengenfenster: Faktor 150 bleibt im Feld stehen, gerechnet wird mit 99.
- Gemerktes Schnell-Gericht fehlt im Filter „Gerichte“ und heißt im Menü „Produkt“ (wie 4.7.2).
- Angefangenes Training: Eine aus dem Plan genommene Übung bleibt bis zum Abschluss in der Liste.
- Nachholen nur mit Aufwärmsatz zählt in der Woche als „nachgeholt“ (4.7.2 nicht verglichen).

## Nicht geprüft

Echtes Handy (Galaxy, iPhone), Kamera und Code-Erkennung (D41, D42, D44), echte Online-Suche und Barcode (nur nachgestellte Antworten), „Speichern unter“ und Teilen, Update (A2) und mehrere Fenster (A10), die Grenze „Suche erst ab 13 Übungen“, 320 px und große Schrift außerhalb des Text-Imports.
