# Prüfrunde 32 · Chat 06 (Prüfen) · an 4.49.0

**Ergebnis: ein nennenswerter Fund** (Grenzfall, 320 px), sonst nichts.

Tests: `npm test` grün, Browser-Tests 105/105, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## Nennenswert
### Ernährung › Verlauf › „Zeitraum“: Jahr im Datumsfeld abgeschnitten (320 px)
- Schritte: 320 px, Ernährung › Verlauf und Durchschnitte › Zeitraum.
- Gesehen: „01.12.202“ und „14.12.202“, die letzte Ziffer liegt unter dem Kalendersymbol.
- Erwartet: volles Datum. 4.7.2 zeigt es bei 320 ganz, bei 360 ist auch 4.49.0 in Ordnung.
- Stelle: `js/view-nutrition-overview.js` um Zeile 78. Nur in Chromium gesehen, das Datumsfeld auf Android kann anders aussehen.

## Kleinigkeiten
- 320 px, Jahresdiagramme (Körper „Alles“, Übung „1 Jahr“): „Jan. 26“ und „Apr.“ kleben zusammen.
- 150 % Schrift bei 360 px: „SATZ PIN“ ohne Abstand, „Mo., 14. Dez“ ohne Punkt, Namen in der Ess-Liste brechen Buchstabe für Buchstabe (als belassen bekannt).
- Dips mit Drop-Satz: Wochenvergleich „+3 Wdh. zusammen“, mit den Drop-Wiederholungen wären es +2 (laut Code wie 4.7.2).
- Pin-Gerät: „Meistes Volumen 140“ ohne Einheit, obwohl Pin-Stufen als gewichtslos gelten (laut Code wie 4.7.2).

## Ohne Fund
- **4.49.0 nachgestellt:** Wochenvergleich 80 × 5 (dreimal) → 72,5 × 10 ist „stärker“; Maße am selben Tag erst gemeinsam, dann je Seite (das Neuere zählt, +1,8 nachgerechnet); Körpergewicht-Übung ohne Gewicht lässt sich abhaken; halbe Drop-Stufe wird gemeldet; Plan-Kopf bei 320 und 360 vollständig; Hinweis „hat dann keinen festen Tag mehr“.
- **Zwei Wochen Alltag mit leerer App:** Einheiten, Fortschritt, Ernährungs-Verlauf und Körper von Hand nachgerechnet, alles passt.
- **Ein Jahr Daten aus 4.7.2:** Feld für Feld gleich übernommen (204 Einheiten, 3.870 Essenseinträge, 150 Wiegungen), keine falsche Zahl in Stichproben. Tempo bei 6-fach gedrosselter CPU wie 4.7.2 (Start 574 ms, alt 617 ms).

## Nicht geprüft
„Ziel ausrechnen“-Satz zum Fett nur durch die Logik-Tests, Willkommenstext nur im Code. Gemessene Trainingszeit (Uhr gestellt), Kraftvergleich in Prozent im Zwei-Wochen-Lauf, helle Schemata, echtes Handy und iPhone, Kamera.
