# Prüfrunde 22 · Chat 05 (Denken) · Version 4.39.0

**Ergebnis: 1 nennenswerter Fund (Zahl der Trainings pro Woche bei Plänen ohne feste Wochentage), 4 Kleinigkeiten.**
Der Fund aus Runde 21 ist behoben. Geprüft nur mit Demo-Daten und erfundenen Personen, kein Code geändert.

## Nennenswert
**Ohne feste Wochentage zeigt Fortschritt zu wenige Trainings.**
- **Schritte:** Plan mit einem Tag „Ganzkörper“ ohne Wochentag, Mo, Mi und Fr trainiert. Fortschritt öffnen.
- **Gesehen:** „**1 von 1** Trainings“, daneben „36 Sätze“ (das sind drei Trainings). Eine Seite weiter stehen alle drei Einheiten, darunter aber „Geplant 1 von 1, Ganzkörper Mo“. Bei zwei freien Tagen (Ober- und Unterkörper) und drei Trainings steht „2 von 2“.
- **Erwartet:** Drei Trainings. Wer dreimal da war, liest sonst, es sei nur eins gezählt worden. Schon nach dem Montag wirkt die Woche fertig.
- **Ursache:** Ein Tag ohne Wochentag zählt genau einmal je Woche (`RECHNUNGEN.md`, „Ohne festen Tag“). Als Planzahl ist das Absicht, die Zeile heißt aber „Trainings“. Weitere Einheiten fehlen auch unter „Geplant“. Bei festen Tagen stehen sie dort als „Extra“ oder „vorgezogen“.
- **4.7.2:** Zählte genauso („0 von 1 Einheiten“), aber unter der Überschrift „Wochenplan“.
- **Vorschlag:** Hat der Plan keine festen Tage, einfach „3 Trainings“ zeigen, wie es die App ohne Plan schon tut. Bei festen Tagen mit Zusatz-Einheiten passt „1 von 1 geplant“ besser als „1 von 1 Trainings“ (gleiches Bild bei „Mo – Ganzkörper“ und drei Trainings).

## Kleinigkeiten
1. **„Ziel ausrechnen“, Spalte „bisher“ ohne Training in den letzten vier Wochen:** Fester Plan Mo/Mi/Fr, Ziel 2.050 und an Trainingstagen 2.350. In der einzigen Spalte „Jeden Tag“ steht „bisher 2.050“, Körper nennt für dasselbe Ziel den Schnitt 2.179. Der Schalter ist da ausgeblendet, intern aber noch an, deshalb wird nicht gemittelt.
2. **„Trainierst du wie zuletzt“ ohne Training zuletzt:** Plan mit drei festen und einem freien Tag, noch nie oder lange nicht trainiert. Gerechnet wird richtig mit den drei geplanten Tagen, der Satz sagt aber „wie zuletzt“.
3. **Vorschlag bei freien Tagen:** Der Reiter Training schlägt immer den ersten Tag im Plan vor, auch wenn der gestern dran war. 4.7.2 machte es genauso, dort lagen die anderen Tage aber als Knöpfe offen. Besser wäre der Tag, der am längsten her ist.
4. **Plan hin und zurück, Pausentage:** Schultern von Fr auf Sa und wieder auf Fr: Die Pause heißt danach nur noch „So“ statt „Sa So“, der Samstag steht nirgends mehr. Streifen, Kalender und Zahlen bleiben richtig.

## 1. Geänderte Stellen
- **14 Pläne, je mit und ohne eigenes Ziel an Trainingstagen:** fest, frei, gemischt, leerer Tag, nur Pause, täglich, mit 0, 1, 11, 20 und 27 Trainings. Schnitt und Tempo stimmen mit der eigenen Rechnung überein. Nach „0,5 kg abnehmen“ und Übernehmen steht unter Körper in allen 14 Fällen „0,5 kg pro Woche“.
- **Pause 5, 12, 20, 30 Tage:** frei und fest „0,2 kg“, kein Springen mehr.
- **Spalte „bisher“:** mit Schalter an und aus gleich dem Schnitt unter Körper, außer Kleinigkeit 1.
- **Eiweiß bei sehr niedrigem Ziel:** fünf Personen, je drei Tempi. Zum Beispiel Frau, 160 cm, 80 kg, 1.200 kcal: 125 g Eiweiß, 55 g Fett, 35 g Kohlenhydrate. Der Hinweis passt.

## 2. Pläne ohne feste Wochentage
Vier Lagen (Montag früh, Woche mit drei Trainings, Sonntag mit einem, noch nie trainiert):
- **Training:** Auswahl „Was trainierst du?“ zeigt beide Tage mit „zuletzt vor … Tagen“, Wechseln, Abhaken und Abschließen gehen.
- **Ernährung:** Ruhetag-Ziel, ab dem ersten Haken das Trainingstag-Ziel (2.050 zu 2.350).
- **Kalender:** nichts fälschlich offen, Quote 100 %. **Wochen in Folge**, Trainings in 28 Tagen, Muskeln, Kraftvergleich: richtig.
- **Wochenziele im Plan:** jeder freie Tag zählt einmal je Woche, so ist es festgelegt.

## 3. Plan ändern mitten in der Woche und am selben Tag zurück
Acht Fälle von Mittwoch bis Freitag: verschieben, verdrängen, verpasstes Training verlegen, freier Tag, Pausentag, heute schon trainiert, zweiter Wochentag. Verglichen wurden Plan, Streifen, Training, Ernährung, Woche, „Geplant“, Kalender und Körper.
- Nach der Änderung passt alles zusammen, Erledigtes bleibt erledigt.
- Nach dem Zurücklegen ist alles wie vorher, bis auf Kleinigkeit 4.

## 4. Aussehen
Violett und Rot, je zehn Ansichten neben 4.7.2, 412 breit: gleiche Farben, Karten, Knöpfe und Leiste. Nichts abgeschnitten, nichts unlesbar.

## Tests
Logik 288 von 288, Browser 101 von 101.

## Nicht geprüft
- Echtes Handy, iPhone, Samsung Internet.
- Woche nach einer Plan-Änderung wirklich ablaufen lassen (nur die Vorschau im Kalender).
- Limette, Gelb, Graphit und Papier neben 4.7.2.
