# Prüfrunde 17 · Chat 05 (Denken) · Version 4.35.0

**Ergebnis: nichts Nennenswertes.** 4 Kleinigkeiten. Mein Fund aus Runde 16 ist behoben.
Geprüft nur mit Demo-Daten und erfundenen Beispielen, kein Code geändert.

## Nachgeprüft aus Runde 16
Wochenvergleich → Dips antippen: 1.304 kg gegen 1.140 kg, darunter jetzt „+15,4 % (+174 kg), auf dasselbe Körpergewicht gerechnet“. Damit ist klar, warum es nicht 164 kg sind.

## Kleinigkeiten
1. **Zwei Trainings an einem Tag zählen in „Erledigt“ und „Quote“ als eines.** Beispiel Dezember: 6 Trainings, davon Push und Pull beide am 7., dazu ein verpasstes. Die App zeigt „Erledigt 5 · Offen 1 · Quote 83 %“, mit allen Trainings wären es 6 von 7 = 86 %.
   Der Kalender zählt Tage, nicht Trainings. In 4.7.2 laut Code auch schon so. Kommt nur vor, wenn man zwei Einheiten an einem Tag macht.
2. **Eiweiß je Kilo, Zeitraum mit viel Gewichtsänderung:** Der Durchschnitt rechnet mit dem Gewicht von jedem Tag, das Ziel daneben mit dem Gewicht am Ende. Bei „Alle“ steht „Ziel 2,09 g“, tageweise gerechnet wären es 2,06 g. Der Unterschied ist winzig.
3. **Zeitraum nur mit Tagen ohne Einträge:** „0 Tage mit Einträgen“, darunter fünfmal „–“ mit Einheit. Richtig, aber ein kurzer Satz wäre schöner.
4. **Krankheitswoche und „Wochen in Folge“:** Eine Woche, in der nur „krank“ steht, beendet die Serie (im Beispiel 14 → 4 Wochen). Dem Wortlaut nach richtig, denn es heißt „trainiert“. Bei der Quote zählt krank aber nicht dagegen. Das ist eine Geschmacksfrage für Leon, kein Fehler.

## Rechnungen, alle selbst nachgerechnet und verglichen
Die Sollwerte kommen aus einem eigenen Skript, das die Rechen-Funktionen der App nicht benutzt. Die Werte der App sind aus der laufenden App abgelesen.

| Bereich | Fälle | Beispiel (selbst gerechnet → App) |
| --- | --- | --- |
| Bilanz zum Kalorienziel | 7 Tage, 30 Tage, Alle, 5 eigene Zeiträume | −1.591,3 kcal → „1.591 kcal unter dem Ziel“ |
| Eiweiß je Kilo | dieselben | 2,548 → 2,55 g |
| Eigener Zeitraum | dazu ein Zeitraum ohne Einträge und einer nur mit heute; auch über den Zielwechsel am 19.10. hinweg | 26 Tage, 2.437,9 von 2.515,4 → 2.438 von 2.515 |
| Körperfett | 3 Männer, 2 Frauen, auch ohne Hals und ohne Hüfte | 178 cm, Hals 40, Taille 101: 27,7 % → „etwa 28 %“; ohne Fett 66,5 → 67 kg |
| Verbrauch Ruhetag / Trainingstag / Schnitt | 4 erfundene Personen mit bekanntem Verbrauch, ohne Schwankungen | 2.400 / 2.666 / 2.552 → 2.400 / 2.670 / 2.550 |
| Wochen in Folge | Demo und 4 Varianten mit Lücken | 14 → 14 |
| Trainings in 28 Tagen | Demo | 13, davor 13 → gleich |
| Serie beim Essen | mit und ohne Eintrag heute | 12 Tage, ohne heute 11 → gleich |
| Quote im Kalender | September bis Dezember | November: 17 geplant, 2 krank, 13 gemacht = 87 % → 87 % |
| Plan-Karte | 5 Pläne (Tag doppelt, Pausentag, andere Ziele) | Push an zwei Tagen: 6 von 7 → 6 von 7 |

Beim Verbrauch habe ich für die Trainingskalorien dieselbe Formel angesetzt, die die App beschreibt (`RECHNUNGEN.md` Nr. 2). Geprüft ist damit das Rechnen, nicht, ob die Formel für einen echten Menschen passt. Dasselbe gilt für die Körperfett-Formeln.

## Aussehen
- **Violett, Rot, Gelb bei 360:** je 42 Seiten und Fenster angesehen. **Bei 412:** je 9 Seiten. Farben, Verläufe, Schein und Ringe passen, nichts abgeschnitten oder unlesbar gesehen.
- **Orange bei 412:** 11 Seiten, vier davon direkt neben 4.7.2 (Ernährung, Eintrag, Plan, Einstellungen): dieselben Farben, Karten, runden Knöpfe und die schwebende Leiste.
- **Papier bei 412:** 18 Seiten, sauber. Dafür gibt es in `docs/umbau/vorher/` kein Gegenstück.
- In Violett sah ein Bild so aus, als wären „Nochmal“ und „Löschen“ unten abgeschnitten. Das war nur die laufende Animation: fertig geöffnet endet der Knopf bei 782 von 800.

## Tests
`npm test`: 287 von 287. Browser-Tests: 97 von 97, darin die Kontrastmessung in allen 9 Schemata.

## Nicht geprüft
- Echtes Handy (Galaxy, iPhone), Samsung Internet, installierte App.
- 4.7.2 in Violett, Rot, Gelb und Papier direkt daneben. Die übrigen Seiten je Schema sind nur als Bild erzeugt, nicht einzeln angesehen.
- Abgeschnittenes in diesen Schemata nur mit dem Auge, nicht gemessen (in Runde 16 in Graphit bei 360 und 412 gemessen).
- Verbrauch bei schwankendem Gewicht und lückenhaften Einträgen in dieser Runde nicht erneut.
- Text-Import.
