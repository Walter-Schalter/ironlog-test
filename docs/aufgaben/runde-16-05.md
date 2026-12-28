# Prüfrunde 16 · Chat 05 (Denken) · Version 4.34.0

**Ergebnis: 1 nennenswerter Fund**, 2 Kleinigkeiten. Das Aussehen ist in allen vier Schemata sauber, alle anderen nachgerechneten Zahlen stimmen.
Geprüft nur mit Demo-Daten und erfundenen Beispielen, kein Code geändert.

## Nennenswert

### 1. Übung mit Körpergewicht im Wochenvergleich: Die Differenz passt nicht zu den zwei Volumen darüber
**Schritte:** Klimmzüge mit eingeschaltetem Körpergewicht. Woche 49: Waage 83 kg, +7,5 kg × 8 und × 7. Letzte Woche: Waage 80 kg, +10 kg × 8 und × 7.
Fortschritt → Vergleich mit der Vorwoche → Übung antippen.

| Beispiel | Letzte Woche | Vergleich | App zeigt | Aus den gezeigten Zahlen |
| --- | --- | --- | --- | --- |
| Klimmzug +10 gegen +7,5 | 1.350 kg | 1.358 kg | **+2,9 % (+38 kg)** | −8 kg |
| Klimmzug mit Band, −25 gegen −20 | 770 kg | 945 kg | **−14,4 % (−130 kg)** | −175 kg |
| Klimmzug ohne Zusatz, gleiche Wiederholungen | 1.440 kg | 1.494 kg | **±0 kg** | −54 kg |
| Dips aus den Demo-Daten, nichts verändert | 1.304 kg | 1.140 kg | **+15,4 % (+174 kg)** | +164 kg |
| Klimmzug +10 gegen Schnitt der Wochen davor | 1.350 kg | 1.346 kg | **+4,3 % (+56 kg)** | +4 kg |

**Warum:** `compareExercisePerf` (`js/week-review.js`) rechnet beide Wochen auf das heutige Körpergewicht um und bildet daraus die Differenz.
Das Fenster (`js/view-week.js`, `week-item`) zeigt darüber aber die echten Volumen mit der Waage von damals.
Die Wertung selbst (stärker, gleich, schwächer) ist richtig. Falsch wirkt nur diese Zeile, im ersten Beispiel sogar mit umgekehrtem Vorzeichen.
Der Hinweis, dass die Waage nicht zählt, steht nur unten auf der Seite, nicht im Fenster.

**In 4.7.2:** nein. Dort kam die Differenz laut Code direkt aus den beiden Volumen (nur gelesen, nicht gestartet).

**Wie oft:** bei jeder Übung mit Körpergewicht, sobald sich die Waage zwischen den Wochen ändert.

**Vorschlag:** Bei Körpergewicht dazuschreiben, z. B. „Volumen +2,9 % (+38 kg), bei gleichem Körpergewicht gerechnet“. Alternativ die Zeile dort weglassen.
An der Wertung nichts ändern.

## Kleinigkeiten
1. **Der Fortschritt springt zurück, wenn das Ziel zum ersten Mal gewogen wird.** Start 83, Ziel 80: Am 13.02. mit 80,1 kg stehen 97 %, am 15.02. mit 79,9 kg nur noch 94 % „(im Trend)“.
   Beide Zahlen stimmen für sich, denn vorher zählt die letzte Wiegung, danach der Trend. Trotzdem sieht man am schönsten Tag weniger als vorher.
   Idee: ab der ersten Wiegung am Ziel nie weniger anzeigen als davor, oder von Anfang an nach Trend rechnen.
2. **Ziel gewogen, aber noch kein Trend** (nur zwei Wiegungen): „99 % · 3 kg von 3 kg abgenommen“. Der Satz darunter erklärt es, die Zeile allein wirkt widersprüchlich.

## Aussehen
- **Graphit 360:** alle 71 Seiten und Fenster angesehen. **Graphit 412:** 14 Hauptseiten angesehen. **Ozean, Sand, Limette bei 360:** je 21 Seiten angesehen.
- Verläufe, Schein, Ringe, runde Knöpfe und schwebende Leiste sind überall da und passen zu den Bildern von 4.7.2 (diese liegen nur in Orange vor).
- Abgeschnittenes gemessen (Graphit, alle 71 Seiten, je 360 und 412): kein abgeschnittener Text, nichts ragt seitlich heraus.
- Leere App bei 360 in Graphit: 7 Seiten angesehen, sauber. „kein Ziel festgelegt“ (mein Fund aus Runde 15) steht jetzt ganz da.

## Rechnungen, die stimmen
- **Gewichtsziel** (9 Verläufe): kurz vor dem Ziel, erste Wiegung am und unter dem Ziel, Zwischenziel, Zunahme, ohne Trend, danach wieder schwerer. Nie über 99 %, nie zu früh „erreicht“, Datum der ersten Wiegung richtig.
  Beispiel: Start 83, Trend 80,4, also 2,6 von 3 kg = 87 %.
- **Wochenvergleich, Wertung:** +7,5 → +10 = „+2,5 kg“. Band −20 → −25 = „−5 kg“ (mehr Hilfe, also schwächer). Ohne Zusatz „gleich“, obwohl die Waage 3 kg weniger zeigt.
  Gegen den Schnitt: Ø +6,25, Ø −22,5 und Ø 9,5 Wiederholungen, alle drei richtig.
- **Ernährung, Durchschnitte:** aus den einzelnen Einträgen nachgerechnet, alle fünf Werte gleich. 7 Tage: 2.433,8 kcal aus 6 Tagen (App 2.434). 30 Tage: 2.420,7 kcal aus 27 Tagen (App 2.421), Tage ohne Einträge und heute zählen nicht.
- **Muskelsätze:** letzte Woche und vier Wochen für alle Muskeln gleich, Nebenmuskeln halb (z. B. Rücken 5 und 16, Schultern 16 und 48).
- **Bestwerte:** Kraft, schwerster Satz, Volumen und Zahl der Einheiten bei Dips, Latzug, Squats, Hammer Curls und Beinstrecker gleich.

## Tests
`npm test`: 286 von 286. Browser-Tests: 94 von 94, darin auch die Kontrastmessung in allen 9 Schemata.

## Nicht geprüft
- Echtes Handy (Galaxy, iPhone), Samsung Internet, installierte App.
- 4.7.2 in Graphit, Ozean, Sand und Limette direkt daneben; die übrigen 50 Seiten von Ozean, Sand und Limette und die übrigen 57 von Graphit 412 nur als Bild erzeugt, nicht einzeln angesehen.
- Ernährung „Alle“ und eigener Zeitraum: „Alle“ nur auf Plausibilität angesehen, eigener Zeitraum nicht. Bilanz, Zieldurchschnitt und Eiweiß je Kilo nicht unabhängig nachgerechnet.
- Text-Import (nicht mein Schwerpunkt).
