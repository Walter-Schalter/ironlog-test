# Prüfrunde 19 · Chat 05 (Denken) · Version 4.36.1

**Ergebnis: 1 nennenswerter Fund (falsches Datum bei „Ziel ausrechnen“), 4 Kleinigkeiten.**
Neben 4.7.2 wirkt nichts billiger. Geprüft nur mit Demo-Daten und erfundenen Personen, kein Code geändert.

## Nennenswert
**„Ziel ausrechnen“ nennt ein zu frühes Datum, sobald die Untergrenze von 1.200 kcal greift.**
- **Schritte:** Frau, 164 cm, 61,8 kg, Zielgewicht 57 kg, noch kein Training. Körper → „Ziel ausrechnen“ → Abnehmen → 0,75.
- **Gesehen:** 1.200 kcal und „Bei diesem Tempo wiegst du um den **28. Jan. 2027** etwa 57 kg“.
- **Erwartet:** Verbrauch 1.730 − 1.200 = 530 kcal am Tag, also 0,48 kg pro Woche statt 0,75. Das ergibt etwa den **22. Februar**, gut drei Wochen später.
- **Die App widerspricht sich selbst:** Nach „Als Ziel übernehmen“ steht unter Körper „Damit verlierst du etwa 0,5 kg pro Woche“.
- **Auch mit dem voreingestellten Tempo 0,5:** Frau, 158 cm, 54 kg, Ziel 51 kg: gezeigt 25. Januar, mit 1.200 kcal wären es 0,35 kg pro Woche und etwa der 13. Februar. Danach steht unter Körper „etwa 0,3 kg“.
- **Wen es trifft:** nur Leute mit kleinem Verbrauch (bei 0,5 unter etwa 1.750 kcal, bei 0,75 unter etwa 2.025). Mit den Demo-Daten (2.680 kcal) kommt es nicht vor. Der Hinweis „Das ist sehr wenig“ steht dabei, erklärt das Datum aber nicht.
- **4.7.2:** Dort gab es „Ziel ausrechnen“ nicht, es ist seit 4.13.0 neu.
- **Vorschlag:** das Datum aus dem Kalorienziel rechnen, das wirklich dasteht, nicht aus dem gewählten Tempo (`js/goal-plan.js`, `reach`).

## Kleinigkeiten
1. **Zwei Daten für dasselbe Ziel.** Von 89,7 auf 78 kg bei 0,5 kg pro Woche: „Gewichtsziele“ sagt „Mitte September 2027“, „Ziel ausrechnen“ sagt „Ende Juli 2027“. Das eine rechnet ein, dass das Tempo nachlässt, das andere nicht. „Bei diesem Tempo“ ist wörtlich richtig, bei großen Zielen liegen aber Wochen dazwischen, bei 3 bis 4 kg nur Tage. Lässt sich mit dem Fund oben zusammen beheben.
2. **Breite 320, Ernährung:** Ist das Eiweißziel erreicht, stößt „ERREICHT“ an den Ring mit der „129“. Lesbar.
3. **Breite 320, Maße eintragen:** Die Überschrift „ANGESPANNT“ ragt 4 Punkte über ihre Spalte hinaus. Lesbar.
4. **Breite 320, Tippflächen:** Schnell und Scan sind 42 statt 44 breit, die Kalendertage 36 bis 40. In jeder Breite ist „Alle“ bei „Vortag übernehmen“ nur 35 breit, die drei Punkte in der Suche 40.

## Aussehen neben 4.7.2
Direkt nebeneinander (412, Orange), links alt, rechts neu:
- **Hauptseiten:** Training (auch laufend), Ernährung, Körper, Fortschritt, Plan, dazu Verlauf, Übungen, Wochenvergleich und Einstellungen.
- **Zwölf Fenster:** Eintragen, Menge ändern, Schnell eintragen, Dailys, Text einfügen, Gewichtsziele, Gewicht eintragen, Wochenziele, Übung hinzufügen, Übung im Plan, Backup, Was ist neu.

**Wirkt etwas billiger? Nein.** Schwarz, Karten, Verläufe, Schein, Ringe, runde Knöpfe und schwebende Leiste sind dieselben. Einiges ist ruhiger und größer: ganze Gerätenamen statt „Schulterpresse (…“, und die Dailys lassen keine leere halbe Seite mehr stehen. Einzig „Gewichtsziele“ ist schlichter, weil die zwei hervorgehobenen Prognose-Felder jetzt normale Zeilen sind. Das ist Geschmack, es fehlt nichts.

**Breiten:** Alle 71 Seiten bei 320, 390 und 440 wurden darauf gemessen, ob etwas abgeschnitten ist oder aus dem Bild ragt. Nichts ist abgeschnitten, nur die Stellen oben. Selbst angesehen habe ich 18 davon bei 320, 10 bei 390 und 5 bei 440.
**Leere Seiten von Training und Plan** in allen neun Schemata bei 360, frisch gestartet und ganz ohne Plan und Übungen: sauber.

## Rechnungen, neue Beispiele
Die Sollwerte kommen aus einem eigenen Skript ohne die Rechen-Funktionen der App. Bis auf den Fund oben stimmt alles.

| Bereich (RECHNUNGEN.md) | Fälle | Beispiel (selbst gerechnet → App) |
| --- | --- | --- |
| Trainingsverbrauch (2) | 3 Einheiten, eine mit unplausibler Zeit (9 Sätze in 8 Minuten) | 130 / 340 / 180 → 130 / 340 / 180 kcal |
| Tagesverbrauch am Anfang (2b), beide Grundumsatz-Formeln | Mann, Frau, Mann mit Maßen | 2.340 / 2.560 / 2.390 → gleich |
| Drücken/Ziehen, oben/unten (4) | 6 Übungen mit Nebenmuskeln, dazu eine Einheit einen Tag zu alt | 18,5 zu 12,5 und 33 zu 21 → gleich |
| Sätze je Muskel | Woche und vier Wochen, 8 Muskeln | Schultern 6,5, Po 9 → gleich |
| Ziel und Zwischenziel erreicht (6b) | gleichmäßig ab, ein Ausreißer, zwei Ausreißer, stabil darunter | 28.1.2027 → 28.01.2027; Ausreißer: nicht erreicht → „noch 2 kg“ |
| Kalorienziel an Pausentagen (9) | verpasst, extra trainiert, krank, Skip, frei, geplant | 2.350 / 2.600 / 2.350 / 2.350 / 2.350 / 2.600 → gleich |
| Ziel ausrechnen (10), alle fünf Nährwerte | 3 Personen, mit und ohne eigene Ziele, 4 Tempos, mit und ohne Trennung | 1.500 kcal, 55 / 170 / 60 / 30 → gleich |
| Wirkung des Kalorienziels (11) | 3 Fälle | −0,26 → 0,3 kg pro Woche |
| Energie aus Makros | 3 Fälle | 62 KH, 31,5 E, 14 F, 9 B: 518 → 518 kcal |
| Vergessene Trainingszeit | 45 Minuten, 89 und 91 Minuten ohne Haken, danach weiter | 21:00, nächster Haken, 10 Minuten später 31:00 → gleich |

Geprüft ist das Rechnen nach den beschriebenen Formeln, nicht, ob eine Formel für einen echten Menschen passt.

## Tests
`npm test` 287 von 287, Browser-Tests 99 von 99. Der Fund oben fällt in keinem davon auf.

## Nicht geprüft
- Echtes Handy, Samsung Internet und iPhone. Alles lief in Chromium mit Handy-Größe.
- Bildvergleich mit 4.7.2 in anderen Farben als Orange.
- Aus RECHNUNGEN.md diesmal nicht: „Plan ändern“, der Gewichtstrend mit Schwankungen und die Simulationen.
