# Prüfrunde 21 · Chat 05 (Denken) · Version 4.38.0

**Ergebnis: 1 nennenswerter Fund (Ziel-Satz unter Körper bei einem Plan ohne feste Wochentage), 3 Kleinigkeiten.**
Der Fund aus Runde 20 ist für Pläne mit festen Tagen behoben. Geprüft nur mit Demo-Daten und erfundenen Personen, kein Code geändert.

## Nennenswert
**Ohne feste Wochentage im Plan nennt Körper ein falsches Kalorienziel und das falsche Tempo.**
- **Schritte:** Plan mit einem Tag „Ganzkörper“ ohne Wochentag (die App bietet das an: „Ohne festen Tag wählst du das Training selbst aus“). Mann, 180 cm, 80 kg, 12 Trainings in den letzten vier Wochen, heute noch nicht trainiert. Körper › Ziel ausrechnen › Abnehmen, langsamstes Tempo › übernehmen (2.050 kcal, an Trainingstagen 2.350).

| Ort | Aussage |
| --- | --- |
| Fenster „Ziel ausrechnen“ | „Anfang Juni 2027 etwa 75 kg“, also rund 0,2 kg pro Woche |
| Körper, direkt danach | Schnitt 2.050 kcal, „Damit verlierst du etwa **0,4 kg pro Woche**“ |
| Körper, wenn heute trainiert wurde | Schnitt 2.093 kcal, „etwa 0,2 kg pro Woche“ |
| gleiche Trainings, Plan mit Mo/Mi/Fr | „etwa 0,2 kg pro Woche“ |

- **Erwartet:** Bei drei Trainings pro Woche ist der Schnitt (16 × 2.050 + 12 × 2.350) / 28 = 2.179 kcal. Verbrauch 2.450, also 271 weniger am Tag: **0,2 kg pro Woche**.
- **Ursache:** `goalVsBurn` fragt den Plan nach den nächsten sieben Tagen. Ohne feste Tage liefert er keinen Trainingstag. Dann zählt das Ziel nur Ruhetage, der Verbrauch aber die echten Trainings der letzten vier Wochen.
- **Wen es trifft:** alle mit eigenem Ziel an Trainingstagen und einem Plan ohne feste Wochentage. Bei nur einem Teil ohne festen Tag fehlen diese Trainings im Schnitt (aus dem Code geschlossen, nicht nachgestellt).
- **4.7.2:** Den Satz gab es dort nicht.
- **Vorschlag:** Ohne feste Tage den Anteil der Trainingstage aus den letzten 28 Tagen nehmen, wie es „Ziel ausrechnen“ schon tut (`share` in `js/goal-plan.js`).

## Kleinigkeiten
1. **Erstes Training nach langer Pause:** 40 Tage Pause, dann ein Training: „Der Vergleich startet, sobald du eine Übung länger als vier Wochen trainierst“, obwohl Monate an Training davor liegen. Ohne Training stimmt der neue Satz, nach zwei Trainings erscheint der Vergleich.
2. **Kalorienziel 99999:** Die Meldung sagt „Kalorien: 99.999 kcal“, gespeichert und angezeigt werden 20.000.
3. **Plan ändern, heute schon trainiert:** Push am Montag gemacht, dann auf Mittwoch gelegt. Im Plan steht am Montag „Mi Push **Heute**“. Die Meldung „gilt ab nächster Woche“ erklärt es, das Schild wirkt trotzdem falsch.

## 1. Geänderte Stellen
- **Pause 0, 3, 7, 9, 14, 18, 25, 30, 45, 60 Tage (Demo-Daten):** mit eigenem Ziel an Trainingstagen bis 25 Tage durchgehend „0,2 kg“, ab 30 Tagen „hältst du dein Gewicht etwa“. Das passt: Verbrauch 2.473, Ziel 2.493. Ohne eigenes Ziel folgt der Satz richtig dem sinkenden Verbrauch (0,3 / 0,2 / 0,1 / halten).
- **Heute Skip, krank oder Pausentag:** Ernährung nimmt das Ruhetag-Ziel 2.350, der Schnitt fällt auf 2.457 (drei statt vier Trainingstage), Satz „0,2 kg“. Heute trainiert: 2.600 und 2.493. Alles richtig.
- **Vorgezogenes Training:** Der Plan-Tag gilt in Training („Schon erledigt“) und Ernährung (Ruhetag-Ziel) gleich.
- **Zunehmen** (176, 177, 179 cm, 70 kg): 0,1 / 0,2 / 0,3 kg in allen neun Fällen, auch der alte Randfall mit 90 kcal.
- **Hohes Gewicht:** sechs Personen, je vier Richtungen, Eiweiß wie nachgerechnet, zum Beispiel 180 kg bei 180 cm: 195 g statt vorher 360 g. Fett ebenso, bei schnellem Abnehmen wie vorgesehen weniger. Hinweis „passend zu deiner Größe“ nur, wenn die Grenze wirklich greift.

## 2. Gleiche Größe an mehreren Orten
Vier zufällig veränderte Trainingsverläufe (ausgelassene Tage, andere Gewichte, Teilwiederholungen, Dropsätze), eigene Rechnung gegen die App: **582 Vergleiche, keine Abweichung.**
Verglichen: Sätze und Trainings je Woche (Hauptseite, Wochenseite), Muskeln (Hauptseite, Wochenvergleich, Muskelkarte, vier Wochen), stärker/gleich/schwächer, Kraftwert in Prozent (Hauptseite, Liste, Übungsseite), Kraftwert, schwerster Satz, Volumen, Zahl der Einheiten, Sätze je Einheit. Der Tagesverbrauch ist unter Körper und im Verlauf gleich (2.680, Trainingstag 2.800).

## 3. Bisher Ungeprüftes
- **Plan ändern** (Fr auf Sa, Mo auf Mi nach dem Training, Push auf Mo und Di, Beine löschen): Plan, Streifen, Kalender, Wochenzahl und Kalorienziel passen zusammen, Vergangenes bleibt „4 von 4“.
- **Gewichtstrend:** zehn erfundene Reihen mit 0,4 bis 0,9 kg Streuung. Das Tempo liegt meist höchstens 0,2 kg pro Woche neben dem wahren Wert, Körper, Gewichtsziele und Verlauf nennen denselben. Fünf Tage mit 1,5 kg Wasser am Ende drehen ihn auf +0,5 kg pro Woche, das lässt sich ohne spätere Wiegungen nicht erkennen.
- **Meldungen:** Abschluss mit wenigen Haken, Skip, krank, falsche Gewichte (8,09 / 809 / abc werden abgelehnt), Kalorien mit Punkt, Komma, 0, negativ, leer, Serie am nächsten Tag, Übung entfernen, Einheit löschen und nachtragen: Text und Rückgängig stimmen, bis auf Kleinigkeit 2.

## 4. Aussehen
Ozean und Sand, je zehn Ansichten direkt neben 4.7.2 (Training, Ernährung, Körper, Fortschritt, Plan, Gewichtsziele, Gewicht, Eintragen, Schnell eintragen, Einstellungen), 412 breit: gleiche Farben, Karten, Knöpfe und Leiste. Nichts abgeschnitten, nichts unlesbar.

## Tests
Logik 288 von 288, Browser 101 von 101.

## Nicht geprüft
- Echtes Handy, iPhone, Samsung Internet.
- Plan ändern mitten in der Woche und zurück am selben Tag, Pläne mit teils festen, teils freien Tagen.
- Limette, Rot, Gelb, Graphit, Violett und Papier neben 4.7.2.
