# Prüfrunde 27 · Chat 06 (Prüfen) · an 4.44.1

**Ergebnis:** Die Änderungen aus 4.44.0 und 4.44.1 tun, was im Änderungsprotokoll steht. Mit anderen Gewohnheiten gibt es aber drei Stellen, an denen gegenüber 4.7.2 eine Zahl fehlt oder anders ist. Alle drei sind im Code offenbar so angelegt, stehen aber nicht unter „Streichungen“. Die Leitung entscheidet.

Tests: `npm test` 290/290, Browser-Tests 103/103, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## Nennenswert

### 1. Nie trainierte Plan-Tage zählen rückwirkend nicht: „2 von 2“ statt „2 von 4“
- Schritte: Plan mit 4 Tagen, seit Monaten nur Montag und Donnerstag trainiert, Dienstag und Freitag noch nie. Fortschritt › letzte Woche, Kalender.
- Gesehen: „2 von 2 Trainings“, Wochenseite „Geplant 2 von 2“, Kalender Quote 100 %, offen 0. Die laufende Woche zählt dagegen „von 4“.
- 4.7.2 mit denselben Daten: „2 von 4 Einheiten“.
- Stelle: `js/workout-math.js`, `slot` (Art `fresh`). CHANGELOG nennt das nur für Tage ohne festen Wochentag.

### 2. Wiegen alle 10 oder 14 Tage: kein dauerhafter Trend
- Gesehen: bei 14 Tagen erscheint nie ein Trend oder Tempo, nach mehr als 7 Tagen steht groß „– kg“. Bei 10 Tagen kommt und geht der Trend (gestern gewogen: da; vor 5 oder 9 Tagen: weg).
- 4.7.2 mit denselben Daten: Trendgewicht und kg je Woche immer da (Beispiel „80,9 kg, ±0 kg/Woche“).
- Die Regel „5 Wiegungen in sechs Wochen“ (4.44.0) deckt nur das Wochenwiegen ab. Die Prognose fehlt hier auch in 4.7.2.

### 3. Bewegte Kilos je Einheit fehlen, sobald ein Pin-Gerät dabei ist
- Schritte: ein Tag mit Kniebeuge (kg), Klimmzug und Brustmaschine (Pin), abschließen, Einheit öffnen.
- Gesehen: „3 Übungen · 9 Sätze · ≈ 160 kcal“, nirgends Kilos der Einheit.
- 4.7.2: „3 Übungen · 9 Arbeitssätze · 2.737 kg · ≈ 219 kcal“.
- Absicht im Code (`js/view-history.js`, `js/view-training.js`: „die Summe wäre nur ein Teil“). Die 28-Tage-Summe zeigt die Teilsumme dagegen, mit Hinweis.

## Kleinigkeiten
- Körper: Die Gewichtskurve zeichnet schon eine Trendlinie mit Endwert („81,5 kg“), während darüber „Schnitt 81,7 kg · Trend ab 10 Tagen“ steht (ab 2 Wiegungen).
- Die Summe des Wochenvolumens („8.154 vs. 8.066 kg“, Pin-Volumen „252 vs. 263“) steht nicht mehr da, nur die Änderung.
- Bei zwei Einheiten am Tag zählt „14 Trainings in 28 Tagen“ Einheiten, der Kalender zählt Tage (4.7.2 genauso).
- Erstes Training vor der ersten Wiegung: Klimmzug „0 kg“, danach ein zweites Gerät „Standard-Gerät · alt (nur Zusatz)“ (wie in 4.7.2).

## Geprüft, ohne Fund
- **Einsteiger (leere App, zwei Wochen, gestellte Uhr):** eigener Tag und eigene Übungen, 6 Trainings, Essen, Ziele, 8 Wiegungen, Zielgewicht; alle fünf Reiter an Tag 1, 3, 8, 14; Backup in 4.7.2 geladen und verglichen. Essen, Gewicht, Sätze, Serien, 28-Tage-Summe stimmen.
- **Selten einträgt (halbes Jahr):** Schnitte für Kalorien und Makros, Zielbalken, Tempo und Prognose bei Wochenwiegen, Wochenvergleich, Eintragen nach Mitternacht (Sätze und Gewicht).
- **Zwei Einheiten am Tag, nur Körpergewicht, nur Pin** neben 4.7.2: Kalender, Einheiten, Wochenvergleich, Übungsseiten, Bestwerte stimmen überein.
- **Geänderte Stellen:** Trend bei Wochenwiegen (Wiegung heute, vor 6 und vor 8 Tagen), Text „in sechs Wochen“, über 28 Tage Pause, erst 5 Tage gewogen; „Monat wählen“; 425 kg · +25 % unter einer Tonne (nachgerechnet); Speicherfehler-Warnung bleibt nach dem Abschließen stehen (Fehler künstlich erzeugt).

## Nicht geprüft
Scannen und Online-Suche, Maße und Fotos, laufende Trainingsuhr, helle Farbschemata, 320/412/440 px, Essen nach Mitternacht über die Oberfläche, echtes volles Handy.
