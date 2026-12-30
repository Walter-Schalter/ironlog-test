# Gestaltung (ab 7.0.0)

Leon (30.12.2026) über 6.0.0: gefällt noch nicht. „Schau dir doch bitte nochmal Gym-Tracker genau an. Da harmoniert alles wirklich perfekt miteinander. Passe das doch bitte ähnlich darauf an, aber mit einem eigenen Stil noch.“
Vorher: 5.0.0 „unordentlich und chaotisch, da herrscht keine Harmonie“. Fest bleibt: „Wichtig ist orange, schwarz. Tiefes Schwarz, also wirklich 000000.“ Alte Stände: Zweige `sicherung-5.0.0`, `sicherung-6.0.0`.

**Leitsatz: Gym Tracker ist der Maßstab für Ruhe und Harmonie. Wenige gleiche Formen, überall gleich benutzt. Eigen ist, wie Fortschritt aussieht: in Stufen.**

## Harmonie (von Gym Tracker gelernt)
- **Alles liegt in Karten einer einzigen Art** (`.box`): Radius `--r-box`, Innenabstand `--pad` (18), feiner Rand, warmes Licht oben. Abstand zwischen Karten 18, zwischen gleichartigen Karten einer Liste 12.
- **Eine Zeile sieht überall gleich aus:** Kachel links (`.tile` oder `.row-icon`), Titel und Unterzeile, rechts Wert oder Pfeil. Zeilen in einer Karte trennt eine feine Linie.
- **Nichts schwebt über dem Inhalt** außer der Tab-Leiste. Hauptaktionen stehen als Knopfreihe `.acts` im Fluss, ohne Scrollen sichtbar.
- Ein voller Akzent-Knopf je Seite (`.btn--primary`), Geschwister getönt (`.btn--tonal`), der Rest neutral.
- Auswahl immer als Umschalter mit Kapsel (`segmented`, `.rtabs`), nie als bloße Wörter.
- Keine Karte in der Karte. Erlaubt sind Kacheln auf `--s2` für zwei bis drei gleichrangige Zahlen.

## Wenig Text (Leon, 30.12.2026: „noch zu viel Text, mache es übersichtlicher“)
- Zahl vor Satz: Werte stehen als Zahl mit kurzer Beschriftung (`.figs`), nie als Fließtext.
- Höchstens eine kurze Nebenzeile je Zeile, und nur, wenn sie etwas Neues sagt. Menüzeilen brauchen meist keine.
- Nichts doppelt zeigen. Was in Ordnung ist, braucht kein Wort.
- Erklärungen erst auf Tipp (`howBox` in `js/dialogs.js` oder ein Dialog). Warnungen, Löschfragen und Fehler bleiben ausführlich.

## Eigener Stil
- **Stufenring** `stepRing(frac, { add, over })`: 20 Stücke, Prozent in der Mitte, Verlauf von Orange nach Amber. In Dialogen zeigen helle Stufen, was der Eintrag dazugibt.
- **Stufenband** `bandMarkup(groups, { next })`: ein Stück je Satz, Training oder Tag. Dieselbe Sprache wie der Ring, auch bei Sätzen je Muskel, Wochen und Kaloriensäulen.
- **Stand-Kachel** vor jeder Übung: „0/3“, angefangen getönt, fertig mit Haken.
- **Muskelfigur**, die mit den Sätzen heller wird, und die Maßfigur mit leuchtenden Bändern.
- Verlauf `--hot` von Amber nach Orange, ohne Rosa.
- Orange heißt geschafft, ausgewählt oder nächster Schritt. Geplantes ist grau.

## Farbe und Schrift
- `css/farben.css`: Grund `#000000`, Flächen `s1` Karte → `s2` Feld und Kachel → `s3` leere Spur → `s4` gedrückt. Fein abgestimmt für Orange, die anderen Schemata erben die Regeln.
- Nährstoffe farbig über `data-k` (`--kh`, `--prot`, `--fat`, `--fib`), Kalorien im Akzent. `--warn` Gelb: Aufwärmen, Skip, drüber. `--danger` nur Löschen und Fehler. Text ≥ 4,5 : 1.
- **Inter** (`fonts/`, OFL, lokal). Seitentitel 29/700, große Zahl 24 bis 36/700, Kartentitel 17/680, Zeile 16/650, Nebentext 13 in `--ink2`, Beschriftung über Zahlen 11 in Großbuchstaben (`.overline`).

## Bewegung
170 bis 400 ms, weich auslaufend. Karten steigen nacheinander ein, Stufen gehen der Reihe nach an. Keine Dauerbewegung, „Bewegung reduzieren“ schaltet alles ab. Nur `transform`, `opacity` und kleine Flächen animieren.

**Abgelehnt, nicht wieder bringen:** Gewichtsblock zum Ziehen, wachsender Stein, Plakat mit riesigen Zahlen, schwarz-weiße „Ziellinie“, flache „Strichliste“, Inhalte ohne Karten direkt auf dem Schwarz („Glut“ 6.0.0), schwebende Knopfleiste.
