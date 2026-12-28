# Prüfrunde 33 · Chat 06 (Prüfen) · an 4.50.0

**Ergebnis: in der App nichts Nennenswertes. Ein nennenswerter Fund in den Tests:** ab dem 29.12.2026 ist ein Browser-Test rot.

Tests: `npm test` 300/300, Abnahme 35 ✓ und die 2 erwarteten Abweichungen, Browser-Tests **104/105**.

## Nennenswert
### Browser-Test „Gewichtsziele“ ist seit dem 29.12.2026 rot (auch auf GitHub beim nächsten Push)
- Schritte: `E2E_ONLY="Gewichtsziele: Ziel und" npm run test:e2e` an einem Datum ab dem 29.12.2026.
- Gesehen: „nächstes Ziel ist jetzt das Zielgewicht (Zeile 970)“. Die Kachel zeigt weiter „Zwischenziel 88 kg … Erreicht ist es, sobald der Trend dort ist.“
- Ursache: Der Test nimmt die echte Uhr und erwartet, dass eine einzige Wiegung unter 88 kg reicht. Seit `WG.trendReachedFrom = '2026-12-29'` (`js/body-logic.js:196`) zählt der Trend. Mit gestellter Uhr geprüft: 10.10. und 28.12.2026 grün, 29.12.2026, 15.01. und 10.03.2027 rot.
- Die App verhält sich wie in `RECHNUNGEN.md` beschrieben; anzupassen ist nur der Test (Uhr stellen oder den neuen Weg erwarten).

## Kleinigkeiten
- Ein Tag verliert mitten in der Woche seinen Wochentag (ein anderer übernimmt ihn): Die Wochenseite führt ihn weiter als „Offen“, der Kalender zählt ihn nicht (Uhr Mo 14.12., Push und Pull trainiert, Mi Push auf Fr gelegt, Sa 19.12. ansehen).
- Neuer Tag ohne Übungen: Nach seinem Termin zählt er im Kalender als offen, fehlt aber in der Nachholen-Liste.
- 320 px, Gewicht eintragen: Der graue Beispieltext der Notiz ist am Ende abgeschnitten.

## Ohne Fund
- **4.50.0:** Wochenvergleich mit vier Satzfolgen nachgestellt (Zahl und gezeigte Sätze passen zusammen), Datum im Zeitraum bei 320 px ganz (dunkel und hell).
- **Pflichtliste und Bauplan Abschnitt 2:** in der laufenden App durchgegangen, alles da.
- **320 px, Fenster mit Feldern, deutsche Schreibweise:** rund 40 Fenster dunkel (Graphit) und hell (Papier), dazu Nachtragen, Check-in ändern, Netto-Analyse in Stichproben.
- **Ungewöhnlicher Alltag:** Plan mitten in der Woche umgebaut, zwei Trainings an einem Tag, eine Woche Urlaub, Skip, Krank, Nachholen, Vorziehen, Jahreswechsel mit KW 53.

## Nicht geprüft
Echtes Handy, iPhone, Kamera, echte Tastatur, Open Food Facts, Zeitzonenwechsel. Die übrigen sieben Farbschemata nur über die Kontrast-Tests.
