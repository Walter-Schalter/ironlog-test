# Prüfrunde 31 · Chat 06 (Prüfen) · an 4.48.0

**Ergebnis: ein nennenswerter Fund** (Grenzfall), sonst nichts.

Tests: `npm test` 300/300, Browser-Tests 105/105, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## Nennenswert
### Plan-Tag ohne festen Wochentag: Unterzeile bei 320 und 360 px abgeschnitten
- Schritte: neuen Tag auf Montag anlegen (Push verliert seinen Tag), dann Plan › Push.
- Gesehen: „Kein fester Tag · 5 Übungen, 11 Sät“ (360 px), „Kein fester Tag · 5 Übungen, 1“ (320 px). Bei 390 und 412 vollständig.
- Erwartet: ganzer Text. Bei Plänen ohne Wochentage trifft es jeden Tag.
- 4.7.2 hat diese Zeile in der Form nicht. Ob es vor 4.48.0 schon so war, nicht geprüft.

## Kleinigkeiten
- Ernährung über Mitternacht offen, ohne App-Wechsel ein Daily antippen: Der Haken landet am neuen Tag, die Anzeige springt dorthin.
- Netto-Analyse: Neuladen innerhalb einer halben Sekunde nach dem Tippen verliert die letzte Eingabe (4.7.2 ebenso).
- Fortschritt-Kalender über den Jahreswechsel offen: zeigt weiter den alten Monat (4.7.2 ebenso).
- Kalender 360 px: Punkt von „Ganzkö.“ abgeschnitten.

## Was beim ersten Benutzen unklar ist
1. Körpergewicht-Übung ohne eingetragenes Gewicht: „es zählt nur das Zusatzgewicht“, Abhaken mit leerem Feld meldet aber „Bitte zuerst die Last eintragen“. Man muss 0 tippen (4.7.2 ebenso).
2. Ein neuer Tag übernimmt den Wochentag eines anderen: Der alte bleibt ohne Tag im Plan und zählt weiter im Wochenziel. Das erklärt nichts.
3. Willkommen sagt „ersetze ihn“, ein Ersetzen gibt es nicht.
4. Ringe in Ernährung: Zahlen ohne %-Zeichen.
5. Körper am Trainingstag: unter dem Verbrauch steht nur „An Ruhetagen“.

## Ohne Fund
- **Seit 4.47.0:** Maße mit einer und zwei Seiten (6 Fälle nachgerechnet), Texte bei Gewichtsziel und „Ziel ausrechnen“, Woche und Übungen bei 320 px.
- **Ein ganzer Tag mit leerer App:** keine Sackgasse, Zahlen stimmen.
- **Störungen:** offline, Neuladen in rund 45 Fenstern und Seiten (Datenbank unverändert), zwei Fenster, Mitternacht und Jahreswechsel: kein Datenverlust.
- **Update 4.7.2 → 4.48.0** (320 und 412, offline) und **Backup** neu → neu und neu → 4.7.2, leer und voll: Werte gleich. Einzige Unterschiede wie bisher: 39,699999… → 39,7, leere Zielfelder und „Sonstiges“ ergänzt. In eine leere App geladen steht „Noch nie gesichert“.

## Nicht geprüft
Echtes Handy und iPhone, echtes Wegwischen der App, Kamera, echte Online-Suche, Sommerzeit-Umstellung, Neuladen im Scanner mit Kamera, im Teilen-Bild und in der Vorschau nach der Dateiwahl.
