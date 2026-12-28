# Prüfrunde 20 · Chat 05 (Denken) · Version 4.37.0

**Ergebnis: 1 nennenswerter Fund (Aussage zum Kalorienziel unter Körper nach einer Trainingspause), 7 Kleinigkeiten.**
Der Fund aus Runde 19 ist behoben. Geprüft nur mit Demo-Daten und erfundenen Personen, kein Code geändert.

## Nennenswert
**Nach einer Trainingspause stimmt der Satz „Damit verlierst du …“ unter Körper nicht.**
- **Schritte (Demo-Daten, eigenes Ziel an Trainingstagen, nichts verstellt):** Körper am 14. Dezember öffnen, dann noch einmal nach Tagen ohne neue Einträge.

| Tage seit dem letzten Eintrag | Verbrauch | Ziel im Schnitt | gezeigt |
| --- | --- | --- | --- |
| 0 | 2.680 | 2.493 | „verlierst du etwa 0,2 kg pro Woche“ |
| 9 und 14 | 2.630 / 2.610 | 2.493 | „etwa 0,1 kg“ |
| 18 | 2.590 | 2.493 | „**Damit hältst du dein Gewicht etwa**“ |

- **Warum das falsch ist:** Der Schnitt des Ziels nimmt die vier geplanten Trainingstage der nächsten Woche, der Verbrauch die Trainings der letzten 28 Tage. Mit den Zahlen vom 18. Tag (Ruhetag 2.550, Trainingstag 2.780):
  - Trainiert man wieder nach Plan: Verbrauch 2.681, Ziel 2.493, also −0,17 kg pro Woche.
  - Trainiert man nicht: Verbrauch 2.550, Ziel 2.350, also −0,18 kg pro Woche.
  - „Gewicht halten“ stimmt in keinem der beiden Fälle.
- **Direkter Widerspruch zu „Ziel ausrechnen“:** Mann, 180 cm, 80 kg, ein Training in vier Wochen, vier im Plan, Abnehmen 0,25, mit Trennung. Fenster: 2.050 / 2.350 kcal, „Damit wiegst du Anfang Juni 2027 etwa 75 kg“. Nach dem Übernehmen steht unter Körper: 2.221 kcal, „Damit hältst du dein Gewicht etwa“. Bei 0,5 steht dort 0,4.
- **Wen es trifft:** alle mit eigenem Ziel an Trainingstagen, die zuletzt seltener trainiert haben als geplant (Urlaub, krank, Wiedereinstieg). Ohne Trennung passiert es nicht. Der Fehler ist klein, etwa 0,1 bis 0,2 kg pro Woche, kippt aber die Aussage.
- **4.7.2:** Den Satz gab es dort nicht.
- **Vorschlag:** Ziel und Verbrauch mit denselben Trainingstagen rechnen, also für den Vergleich je Tag der nächsten Woche Ruhetag- oder Trainingstag-Verbrauch nehmen (`weekGoalKcal` und `goalEffect` in `js/view-body.js`).

## Kleinigkeiten
1. **Neu in 4.37.0, Ziel fast erreicht:** Sind es weniger als vier Tage, fehlt die Zeitangabe: „Damit wiegst du etwa 78 kg.“ (78,2 kg, Ziel 78, Tempo 0,5). „Gewichtsziele“ sagt an der Stelle richtig „in den nächsten Tagen“.
2. **Zunehmen mit 0,1:** Durch das Runden auf 50 kcal bleiben manchmal nur 90 kcal übrig, dann steht unter Körper „Damit hältst du dein Gewicht etwa“ (Mann, 177 cm, 70 kg: 2.160 Verbrauch, 2.250 Ziel). Das Fenster nennt „Ende Oktober 2027 etwa 73 kg“. Ohne Trennung trifft es jeden fünften Verbrauchswert. Ebenso Abnehmen an der Untergrenze bei 1.290 Verbrauch.
3. **Nach über vier Wochen Pause** steht im Fortschritt „Der Vergleich startet, sobald du eine Übung länger als vier Wochen trainierst“, auch bei 14 Wochen Training davor. Besser: dass zuletzt nicht trainiert wurde.
4. **Datum ohne Jahr:** 14 Monate später heißt es „Gewogen am 14. Dez.“ und bei der Übung „11.12.“, das klingt nach letztem Monat.
5. **„Damit sind es keine Abnahme“** ist kein richtiger Satz. Kommt nur bei winzigem Verbrauch vor (140 cm, 36 kg).
6. **Gewichtskurve, enger Bereich:** Die Achse zeigt 81 · 81,3 · 81,5 · 81,8 · 82. Gemeint sind 81,25 und 81,75.
7. **Breite 360:** „GEWOGEN AM 14. DEZ.“ bricht um, die beiden großen Zahlen stehen dann versetzt.

## „Ziel ausrechnen“
| Lage | Ergebnis |
| --- | --- |
| Demo-Daten, 0,25 und 0,5 | „Mitte März 2027“ und „27. Jan. 2027“, unter Körper danach 0,2 und 0,5: stimmt |
| Trennung aus und an | gleiches Datum: stimmt |
| Untergrenze nur am Ruhetag (Frau, 160 cm, 56 kg) | 1.200 / 1.300, Text 0,4 kg, Ende Februar 2027: stimmt. Körper sagt 0,5 bei 497 kcal Abstand, Rundung und andere Trainingszahl |
| Untergrenze an beiden Tagen | 1.200 / 1.200, 0,5 kg, Mitte Februar: stimmt |
| Sehr weit (130 auf 75 kg) | „reicht dieses Ziel allein nicht“ bei allen drei Tempos: stimmt nach der Formel |
| Zunehmen 60 auf 70 kg | 0,1 und 0,2 reichen nicht, 0,3 Ende Dezember 2027: stimmt nach der Formel |
| Ziel fast erreicht | Kleinigkeit 1 |

## Sätze mit Zahl oder Datum in Randlagen
Alle Texte von Training, Körper, Gewichtszielen, „So wird gerechnet“, Fortschritt mit Unterseiten, Ernährung, Verlauf und Plan ausgelesen und gelesen:
- **Pause** von 18 Tagen, 40 Tagen und 14 Monaten,
- **wenig Daten:** ein Training, eine Wiegung, kein Essen,
- **Jahreswechsel:** Demo-Daten verschoben, geöffnet am 28. Dezember, 1., 3. und 4. Januar. Am 4. Januar stehen überall dieselben Werte wie im Original, nur mit anderem Datum. Woche 53, „28. Dez. – 3. Jan.“ und die Wochen in Folge stimmen.

Von Hand nachgezählt: Quote Dezember 87 % (13 von 15), offene Tage im Januar 13, „309 je Tag“ (926 kcal in 3 Tagen). Meldungen: nur Serie und „Neues Ziel“ gesehen, die übrigen nur im Code gelesen.

## Aussehen
„Ziel ausrechnen“ in sechs Lagen (Orange), „Vom Vortag übernehmen“ mit der breiteren „Alle“-Fläche und 15 weitere Seiten in Papier (412) angesehen, acht davon auch in Violett. Dazu acht Seiten in den Randlagen (Orange, 360). Alles sauber und im Stil, bis auf Kleinigkeit 7.

## Tests
`npm test` 287 von 287, Browser-Tests 100 von 100. Der Fund fällt in keinem davon auf.

## Nicht geprüft
- Echtes Handy, Samsung Internet, iPhone.
- „Ziel ausrechnen“ in den sechs Farbschemata außer Orange, Papier und Violett.
- Die meisten kurzen Meldungen in Randlagen.
