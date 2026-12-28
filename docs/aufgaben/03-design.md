# 03 · Design: Der Stil von 4.7.2 kommt zurück

**Leon am 28.12.2026:** „Die App sieht übrigens nicht aus wie vorher. Farbverläufe und das ganze stilistische fehlen komplett.“
Früher schon: „Ich mag das Oled schwarz design vom alten“, „Es soll alles eine sehr cleane und ruhige Optik haben, nicht kantig, ich glaube langsam das Design was schon bestand war perfekt“. Gewählt: „Alte Optik, neuer Aufbau“.

**Ziel:** Wer 4.7.2 kennt, erkennt die App sofort wieder. Aufbau, Funktionen und Bedienung bleiben neu, Farben, Verläufe, Schein, Karten, Knöpfe, Abzeichen und Bewegung sind die alten. Im Zweifel gilt das Original, nicht eine eigene Idee.

## Was beim Umbau weggelassen wurde (gemessen gegen 4.7.2)
1. `--ambient-bg`: farbiger Schein oben auf jeder Seite, in allen 9 Schemata.
2. `--pill-grad`, `--accent-tint`, `--accent-tint-2`: getönte Zweitknöpfe (Schnell, Scan, Trainingstag hinzufügen), Abzeichen („Heute“, Satzzähler, Serie, „−0,2 kg“), Symbolkacheln.
3. `--done-wash`: abgehakte Sätze und fertige Karten mit Verlauf; Kasten „Tagesverbrauch“; erledigte Haken.
4. Kalender: Trainingstage als getönte Kacheln mit Rand und Name.
5. Nährstofffarben überall (Verlauf, Durchschnitt, Ziele), auch Eiweiß; Verläufe `--grad-carbs/-fat/-fiber`.
6. `--card-shadow`, `--rim-light`, `--inset-shadow`, `--glow-soft`, `--glow-strong`: Lichtkante, Tiefe und Schein. `--accent-line` als Rand.
7. Bewegung: `card-in`, `set-in`, `check-pop`, `view-child-in`, gleitende Übergänge, Milchglas hinter Fenstern.
8. Wochenrückblick-Karten, Muskelfigur mit Schein, Farbstufen `--heat-*`.
9. Graphit: Flächen sind heute heller (`#121418`) als früher (`#0b0d10`). Alle 9 Schemata Wert für Wert vergleichen.
10. Kleine Überschriften in Großbuchstaben, Trennlinien, Feldrahmen, Zeitkacheln beim Essen: am Original prüfen und zurückholen, wo sie den Look tragen.

Dazu alles, was beim Nebeneinanderlegen sonst auffällt. Der Satz „Kein Schein hinter dem Kopf, keine leuchtenden Kästchen“ in `RICHTUNG.md` war falsch und ist gestrichen.

## Reihenfolge
1. **Gemeinsames** (Farben, Hintergrund, Karten, Knöpfe, Abzeichen, Leiste, Fenster) zuerst fertig machen, prüfen, pushen, melden. Leon soll es schnell auf dem Handy sehen.
2. Dann je Bereich: Training, Ernährung, Körper und Fortschritt, Plan und Einstellungen, zuletzt alle Fenster und leeren Zustände. Nach jedem Bereich pushen und melden.
3. `RICHTUNG.md` an das Ergebnis anpassen.

## Prüfen
Jede Seite als Bild direkt neben `docs/umbau/vorher/`, erst in Orange (Standard), dann in allen 9 Schemata. Breiten 320, 390, 412, 440 und große Schrift. Text ≥ 4,5 : 1, Tippflächen ≥ 44. Schein und Milchglas dürfen das Scrollen nicht ruckeln lassen. Browser-Tests einmal je Meldung.
Fest bleibt: Pause nur klein und blass, kein Countdown; ein unveränderter Satz ist ein Tipp; keine Funktion geht verloren.
