# Prüfrunde 18 · Chat 05 (Denken) · Version 4.36.0

**Ergebnis: nichts Nennenswertes.** 6 Kleinigkeiten.
Geprüft nur mit Demo-Daten und erfundenen Beispielen, kein Code geändert.

## Kleinigkeiten
1. **Text-Import nimmt den Einleitungssatz als Namen.** Beginnt eine KI-Antwort mit „Hier ist die Nährwertschätzung für dein Abendessen:“, steht genau das im Feld „Name“, nicht „Hähnchen-Reis-Pfanne“ aus der Zeile darunter. Ebenso „Gerne! Für deine Portion Lasagne (400 g) ergeben sich“. Alle Zahlen stimmen. 4.7.2 liest es genauso (dessen Lese-Funktion mit denselben Texten aufgerufen). Weil KI-Antworten oft so anfangen, lohnt es sich am ehesten von den sechs: eine erste Zeile, die mit „Hier ist“ oder „Gerne“ beginnt, überspringen, wenn darunter noch ein Name steht.
2. **„neu“ in der Übungsliste meint das Gerät, nicht die Übung.** Wer eine Übung seit Wochen macht und auf ein anderes Gerät wechselt, liest dort „neu“. Beispiel: sieben Einheiten an drei Geräten, zuletzt am zweiten → „neu“. Der Vergleich je Gerät ist richtig, nur das Wort ist missverständlich.
3. **Netto-Analyse, Fett 29,3 g, im nächsten Fenster 29,2 g.** Reispfanne mit 820 g: Das Gericht wird mit gerundeten Werten je 100 g gespeichert, dadurch fehlt nach „Speichern & eintragen“ ein Zehntel. Kalorien und die übrigen Werte sind gleich.
4. **Drop-Stufen fehlen in der Kurzzeile einer Übung.** Zugeklappt steht „Pin 12 × 10+2 · 9+1“, die Stufen 9 × 7 und 6 × 10 sieht man dort nicht. In der offenen Übung und unter Fortschritt → Übung stehen sie.
5. **„1/2 banane“ in der Suche findet nichts.** „0,5 becher skyr“ und „2x banane“ gehen.
6. **Meldung nach dem Abschließen bricht bei 360 ungünstig um:** „Abgeschlossen · 10“, darunter allein „Sätze“. Lesbar, nur unschön.

## Rechnungen, selbst nachgerechnet und verglichen
Die Sollwerte kommen aus einem eigenen Skript, das die Rechen-Funktionen der App nicht benutzt. Die Werte der App sind aus der laufenden App abgelesen. Alles stimmt überein, bis auf das Zehntel aus Punkt 3 und eine Rundung beim Vier-Wochen-Fortschritt (selbst 68,35, die App zeigt 68,4).

| Bereich | Fälle | Beispiel (selbst gerechnet → App) |
| --- | --- | --- |
| Volumen mit Partials und Drops | 3 Einheiten an einem Gerät, mit Aufwärmsatz (zählt nicht) | 80 × 8 +2, 80 × 8 +1, 77,5 × 9 mit Drops 60 × 6 und 40 × 10: 2.858 → 2.858 kg |
| Geschätztes Maximum | bis und über 10 Wiederholungen, mit Partials, Kilo und Pin | 90 × 12 +3: 130,5 → 130,5 kg |
| Bestwerte je Gerät | 1 Übung an 3 Geräten, 3 weitere Übungen | 106,1 / 130,5 / Pin 16 → gleich, mit richtigem Datum |
| Pokale im Training | 6 Fälle an einem Tag | 100 × 7 am zweiten Gerät ist dort kein Bestwert, obwohl es am ersten einer wäre: kein Pokal → kein Pokal. Gleicher Satz wie früher: kein Pokal → kein Pokal |
| Vier-Wochen-Fortschritt | mehr Kraft, gleich, weniger mit langer Pause, Gerätewechsel | +4,6 % / −0,3 % / −7,5 % / kein Vergleich → +4,6 % / „gleich“ / −7,5 % / „Noch kein Vergleich“ |
| Portionen | Banane mit 1, 2 und 2,5 Stück; 12 Suchen mit Menge | 2,5 × 120 g = 300 g, 267 kcal → gleich |
| Netto-Analyse | 4 Zutaten, 987,5 g roh, 820 g fertig | 17 % Verlust, 158,6 kcal je 100 g, 660 g passen noch → 17 %, 159, 660 g |
| Serie beim Essen | 5 Fälle: Lücke gestern, heute offen, doppelt, Einträge in der Zukunft | 5 Tage, Bestwert 9 → gleich |
| Dailys: Fälligkeit | täglich, alle 3 Tage, Wochentage; 4 Tage über den Jahreswechsel | 1.1.: Täglich und Mo/Mi/Fr → gleich |
| Dailys: „Nächste Termine“ | 7 Einstellungen, auch Start in Vergangenheit und Zukunft | alle 7 Tage ab 25.12.: 1.1., 8.1., 15.1. → gleich |
| Prognose Gewichtsziel | 7 Verläufe: ab, zu, Zwischenziele, Stillstand, falsche Richtung, Ziel zu weit, letzte Wiegung vor 6 Tagen | 85,7 → 81,7 kg bei −0,5 kg je Woche: 61 Tage, 17. April → „ca. 7–12 Wochen, Mitte April 2027“. 70 kg bei −0,3: flacht bei 71,8 ab → „bei etwa 72 kg“ |

**Eine Serie für die Dailys zeigt die App nicht an**, ich habe keine gefunden, auch keine in 4.7.2 (dort nur im Code gesucht). Geprüft habe ich deshalb die Fälligkeit der Haken und die Serie beim Essen.
Volumen, Maximum, Vergleich und Prognose habe ich nach den Formeln gerechnet, die die App beschreibt. Geprüft ist damit das Rechnen, nicht, ob eine Formel für einen echten Menschen passt.

## Aussehen
Alle neun Schemata bei 360, je 23 Ansichten nebeneinander angesehen:
- **Fünf Hauptseiten** und **„Import prüfen“** mit dem eingefügten Text, gekürzt und aufgeklappt. Der Text ist überall gut lesbar, „Text ändern“ ist sichtbar.
- **Seltene Zustände:** Aufwärmsatz und Dropsatz mit zwei Stufen, Training läuft, alle Sätze abgehakt, Training gespeichert, Pausentag mit „Nachholen“, Tag ohne Einträge, Kalorienziel um 2.032 kcal überschritten, dazu leere Ernährung, leerer Körper und leerer Fortschritt.
- **Sehr lange Namen** für Trainingstag, Übung, Gerät, Hinweis und Essen: brechen um oder enden mit „…“. In der offenen Übung stehen Übungs- und Gerätename vollständig da. Nichts ragt aus dem Bild.

Zusätzlich im Schema Graphit gemessen, ob Text abgeschnitten ist: nur bei den absichtlich überlangen Namen und beim gekürzten Import-Text, beides mit „…“.

## Tests
`npm test` 287 von 287, Browser-Tests 99 von 99.

## Nicht geprüft
- Echtes Handy, Samsung Internet und iPhone. Alles lief in Chromium mit Handy-Größe.
- Andere Breiten als 360 beim Aussehen.
- Leere Seiten von Training und Plan in dieser Runde.
- Das Aussehen habe ich diesmal nicht Bild für Bild neben 4.7.2 gelegt.
