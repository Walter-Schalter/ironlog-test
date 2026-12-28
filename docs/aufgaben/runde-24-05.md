# Prüfrunde 24 · Chat 05 (Denken) · Version 4.41.0

**Ergebnis: 2 nennenswerte Funde, beide erst bei Daten über ein Jahr, dazu 3 Kleinigkeiten.**
Der Januar-Fund und die beiden Kleinigkeiten aus Runde 23 sind behoben. Geprüft mit erfundenen Daten, kein Code geändert.

**Testverlauf:** 30.12.2024 bis 1.3.2027, 383 Trainings, 744 Tage Ernährung (2.974 Einträge), 264-mal gewogen, zehnmal Maße, sieben Wochen Trainingspause um den Jahreswechsel 2025/26.

## Nennenswert
### 1. Vergleich mit einer Woche: ältere Wochen fehlen, und das Jahr fehlt
- **Schritte:** Fortschritt, mit den Pfeilen zu Woche 45 (3.–9. Nov. 2025), „Vergleich mit der Vorwoche“, „Vergleich: Vorwoche“ antippen.
- **Gesehen:** Die Liste „Vergleichen mit“ endet nach 52 Wochen, immer von heute gezählt. Für die Woche im November 2025 gibt es nur Wochen ab März 2026 zur Wahl, keine einzige davor. „Dieselbe Woche vor einem Jahr“ fällt bei lückenlosem Training meist gerade heraus.
- **Erwartet:** alle Wochen mit Training.
- **4.7.2:** 105 Wochen im selben Verlauf, mit Jahr („KW 1/25“). Dort ließ sich auch die Woche selbst aus einer Liste wählen, jetzt nur mit Pfeilen: rund 70 Tipps bis November 2025. `FUNKTIONEN.md` S7 nennt die Liste noch als „bleibt“.
- **Ursache:** `.slice(0, 52)` in `js/view-week.js:103`.
- **Vorschlag:** Grenze weg, Jahr in die Zeile, sobald mehr als ein Jahr vorkommt. Dieselbe Liste auch beim Tipp auf den Wochentitel.

### 2. Maße und Gewichtsziel: Zeitraum liest sich falsch, weil das Jahr fehlt
- **Schritte:** Körper, Maße, „Taille“ antippen. Danach „Gewichtsziele“ öffnen.
- **Gesehen (am 1. März 2027):** „−10,6 cm seit 30. Dez.“ Gemeint ist Dezember 2024, es liest sich wie zwei Monate. Auch in der Tabelle darunter steht kein Jahr. Ebenso „Start 30.12. 92 kg“ in den Gewichtszielen.
- **Erwartet:** „seit 30. Dez. 2024“. Die Regel gibt es seit 4.41.0 schon (`isLongAgo`).
- **4.7.2:** Beim Gewichtsziel fehlte das Jahr auch. In der Körper-Übersicht stand das Datum der ersten Messung ebenfalls ohne Jahr.
- **Stellen:** `js/view-body.js:347` und `:332`, `js/view-body-sheets.js:84`.

## Kleinigkeiten (alle: Jahr fehlt bei alten Daten)
1. **Wochentitel** in Fortschritt und auf der Wochenseite: „Woche 45, 3.–9. Nov.“ ohne 2025. In 4.7.2 stand „KW 45/25“ in der Auswahl.
2. **Tagesfenster im Verlauf der Ernährung:** Die Zeile zeigt jetzt „2024“, das geöffnete Fenster nur „Montag, 30. Dez.“, die Tagesseite danach auch. 4.7.2 zeigte auf der Tagesseite „30.12.2024“.
3. **Nach langer Trainingspause:** „12.12. 8 × 8“ in der Übungskarte und „Pin 11 × 14 · 11.12.“ unter Kraft, obwohl es 2025 war.

## 1. Geänderte Stellen
- **Tageswerte:** Bis 300 Tage „Mo., 14. Dez.“, danach das Jahr klein darunter. Bei 360 und 412 Breite, mit Schriftgröße 16, 18, 20 und 24, überlappt nichts, sehr schmal verschwindet der Balken wie gedacht. Alte Tage lassen sich öffnen.
- **Wochenzeile:** 17 Lagen, Zeile und Wochenseite nennen jetzt immer dieselbe Zahl, auch beim vorgezogenen Training.
- **Trainingsvorschlag und Entwurf:** unverändert richtig.

## 2. Verläufe über zwei Jahre
- **Zahlen selbst nachgerechnet, alle richtig:** Schnitt über 743 Tage 2.087 von 2.400 kcal, zusammen 232.226 unter dem Ziel; 30 Tage 2.060 von 2.244; 56 Wochen in Folge; 13 und 15 Trainings in 28 Tagen; Trainings in allen 26 Monaten; schwerster Satz 67,5 kg am 19.10.2026.
- **Diagramme und Achsen:** Kalorien (Wochenschnitt), Gewicht, Maße, Kraft, Last und Volumen in allen Zeiträumen: Beschriftung lesbar, Jahreszahlen vorhanden, nichts übereinander.
- **Listen:** Einheiten einer Übung (mit Jahr als Zwischentitel), Check-ins, Kalender, Monatswahl: vollständig bis zum ersten Tag.
- **Tempo:** Start 0,2 Sekunden. Auch mit vierfach gebremstem Prozessor öffnet jede Ansicht in höchstens 0,25 Sekunden.

## 3. Größte Lücke: großes Backup und lange Pause
- **Backup mit zwei Jahren** (1,3 MB) gesichert und in eine leere App geladen: alle 383 Einheiten inhaltsgleich, alle 2.974 Einträge und 264 Check-ins da, gleiche Zahlen danach.
- **Über ein Jahr nichts eingetragen:** Alle fünf Reiter bleiben verständlich, keine unsinnigen Trends oder Prognosen.

## Tests
Logik 289 von 289, Browser 101 von 101.

## Nicht geprüft
- Echtes Handy, iPhone, Samsung Internet. Große Schrift nur über die Browser-Einstellung.
- Mehr als gut zwei Jahre Daten.
