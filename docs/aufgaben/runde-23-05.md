# Prüfrunde 23 · Chat 05 (Denken) · Version 4.40.0

**Ergebnis: 1 nennenswerter Fund (Verlauf der Ernährung ab dem 1. Januar unleserlich), 2 Kleinigkeiten.**
Der Fund aus Runde 22 ist behoben. Geprüft nur mit Demo-Daten und erfundenen Personen, kein Code geändert.

## Nennenswert
**Ab dem 1. Januar steht im Verlauf der Ernährung das Datum quer über dem Balken. Eilig, trifft in vier Tagen alle.**
- **Schritte:** Uhr auf den 4. Januar 2027, Ernährung › Verlauf, „Tageswerte“.
- **Gesehen:** Tage aus dem alten Jahr heißen „Mo., 14. Dez. 2026“. Dafür ist die Spalte zu schmal, die Jahreszahl liegt unter dem Balken und ist nicht zu lesen. Gemessen 11 bis 31 Punkte Überlappung, bei 360, 390, 412 und 440 Breite, bei „7 Tage“, „30 Tage“ und „Alle“.
- **Erwartet:** Datum und Balken nebeneinander wie im Dezember („Mo., 14. Dez.“ passt).
- **Dauer:** „7 Tage“ bis etwa 6. Januar, „30 Tage“ bis Ende Januar, „Alle“ das ganze Jahr.
- **Ursache:** `view-nutrition-overview.js` nimmt für andere Jahre die lange Form (`fmtDate(…, 'medium')`), `.dval` in `css/ernaehrung.css` hat aber eine feste Spalte von 6.5em (schmale Handys 5.9em) ohne Umbruch.
- **4.7.2:** Zeigte dort „Mo., 14. Dez.“ ohne Jahr, kein Problem.
- **Vorschlag:** Das Jahr weglassen, solange der Tag weniger als etwa 300 Tage her ist (so macht es Körper schon), sonst klein in eine zweite Zeile.

## Kleinigkeiten
1. **Extra fehlt, wenn ein Training vorgezogen war:** Plan Mo und Do. Push schon am Sonntag davor gemacht, dann Beine am Do und ein freies Training am Sa. Die Wochenseite listet das freie Training als „Extra“, die Zeile im Fortschritt sagt nur „2 von 2 Trainings“. Sie vergleicht die Trainings dieser Woche (2) mit den erledigten Plan-Tagen (2, einer davon aus der Vorwoche).
2. **„extra“ und „vorgezogen“ für dieselbe Einheit:** Alles gemacht, am Sa noch einmal Push. Die Zeile sagt „2 von 2 Trainings, 1 extra“, die Wochenseite „vorgezogen für Mo, 14.12.“, und der Montag gilt dann als erledigt. Beides für sich stimmt, nebeneinander wirkt es doppelt gezählt.

## 1. Geänderte Stellen
- **Wochenzeile und Wochenseite, 17 Lagen:** fest, frei, gemischt, Extra, nachgeholt (gleiche und nächste Woche), vorgezogen, Skip, krank, zweimal am selben Tag, freies Training, leere Woche. Zahlen richtig bis auf Kleinigkeit 1. Freier Plan mit drei Trainings: „3 Trainings“, alle drei gelistet. Auch bei 320 Breite nichts abgeschnitten.
- **Trainingsvorschlag bei freiem Plan, 7 Lagen:** immer der Tag, der am längsten her ist, nie gemachte zuerst, Skip zählt nicht als gemacht.
- **Entwurf von heute:** Selbst gewählter Tag bleibt nach dem Neuladen. Ernährung springt mit dem ersten Haken auf das Trainingstag-Ziel (2.050 zu 2.350). Am nächsten Tag kommt der neue Vorschlag und der Hinweis „Noch nicht abgeschlossen“.

## 2. Meine größte Lücke: Jahreswechsel und Zeitumstellung
Lückenloser Verlauf Mo/Mi/Fr von November bis März, geöffnet am 31.12., 1.1., 3.1., 4.1., 11.1., 28.3. und 29.3. (Zeitumstellung), dazu die Demo-Daten im Januar:
- **Richtig:** Woche 53, „28. Dez. – 3. Jan.“, Vorwoche über den Jahreswechsel, Wochen in Folge (9, 10, 11, 21, 22), Trainings in 28 Tagen, Monatszahlen, Blättern im Kalender, Vorschau.
- **Ernährung über Silvester nachgerechnet:** 7 Tage 2.112 von 2.110 kcal, 30 Tage und „Alle“ ebenfalls richtig, heute zählt nicht mit.
- **Überlappende oder abgeschnittene Texte gesucht:** rund 20 Ansichten bei vier Breiten, im Dezember und im Januar. Einziger Treffer ist der Fund oben.

## 3. Folgewoche nach einer Plan-Änderung
Am Mittwoch geändert, dann Uhr und Trainings bis zum übernächsten Montag weitergestellt: Fr auf Sa, Mo auf Di (Montag schon gemacht), Beine ohne festen Tag, Mi auf Do. Laufende Woche, Folgewoche, Rückblick, Kalender und Kalorienziel stimmen in allen vier Fällen. Ein wirklich verpasstes Training erscheint als offen (91 %).

## 4. Aussehen
Limette, Gelb, Graphit und Papier, je zehn Ansichten neben 4.7.2, 412 breit: gleiche Farben, Karten, Knöpfe und Leiste. Damit sind alle neun Farben verglichen.

## Tests
Logik 289 von 289, Browser 101 von 101. Den Fund oben sehen sie nicht, weil ihre Uhr im Dezember steht.

## Nicht geprüft
- Echtes Handy, iPhone, Samsung Internet.
- Verlauf über mehr als ein halbes Jahr, zum Beispiel zwei Jahreswechsel.
