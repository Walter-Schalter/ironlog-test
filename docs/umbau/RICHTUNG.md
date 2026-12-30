# Gestaltung (ab 8.0.0 „Achse“)

Leon hat das Zielbild `docs/umbau/zielbild/zielbild.png` freigegeben (exakte Werte in `zielbild.html`): weich und rund, nichts Gestückeltes, nichts Eckiges, keine harten Ränder. Begründung und Bausteine: `DESIGN-PLAN.md`.
Weiter gültig: Gym Tracker ist der Maßstab für Ruhe und Harmonie. „Wichtig ist orange, schwarz. Tiefes Schwarz, also wirklich 000000.“ Alte Stände: Zweige `sicherung-5.0.0`, `sicherung-6.0.0`, `sicherung-7.2.0`.

**Leitsatz: Alles sitzt auf der Mittelachse, und auf jeder Seite leuchtet genau eine Karte.** Messen mit `node tests/werkzeug/design-messen.mjs --streng`, Grenzen nie lockern.

## Ordnung
- **Raster:** Seitenrand 16, Abstand zwischen Karten 12, Innenabstand `--pad` 16. Nur eine linke Textkante in Karten.
- **Formen:** Karte `--r-box` 32, Dialog 36, alles andere Kreis oder Kapsel (`--r-full`). Keine Trennlinien in Listen, keine Karte in der Karte.
- **Kopf:** Titel und eine Unterzeile mittig, links und rechts ein runder Knopf (`roundBtn`). Unterseiten: links Zurück.
- **Licht** `.lit`: die eine Karte, um die es gerade geht (offene Übung, Tagesstand, heutiger Plan-Tag).
- **Knopfreihe** `.acts` spiegelgleich: drei = Mitte breiter, zwei = gleich breit, einer = volle Breite. Ausnahme `.acts--foot` unten im Dialog. Höchstens ein voller Hauptknopf je Seite.
- **Zahlenreihe** `.nums`: drei oder vier gleiche Spalten, Beschriftung oben, Zahl darunter.
- **Zeile** überall gleich: Kachel 44, Titel, Unterzeile, rechts ein Ding.

## Wenig Text (Leon, 30.12.2026: „noch zu viel Text, mache es übersichtlicher“)
- Zahl vor Satz: Werte stehen als Zahl mit kurzer Beschriftung (`.nums`), nie als Fließtext.
- Höchstens eine kurze Nebenzeile je Zeile, und nur, wenn sie etwas Neues sagt. Menüzeilen brauchen meist keine.
- Nichts doppelt zeigen. Was in Ordnung ist, braucht kein Wort.
- Erklärungen erst auf Tipp (`howBox` in `js/dialogs.js` oder ein Dialog). Warnungen, Löschfragen und Fehler bleiben ausführlich.

## Fortschritt zeigen
- **Ring** `ringMarkup(frac, body, { add, over })` und **Balken** `bandMarkup(frac)` in `js/glut.js`: durchgehend, runde Enden, Verlauf Orange nach Amber, leuchten. Nie wieder in Stücken.
- **Eingabe großer Zahlen** `amountBox` in `js/ui.js`: Zahl in der Mitte, Minus und Plus daneben.
- **Muskelfigur:** groß in Fortschritt und im Plan-Tag, klein (64) in der Plan-Liste.

## Farbe und Schrift
- Orange hat drei Rollen: Verlauf mit Schein = der nächste Schritt oder heute; leuchtender Ring oder Balken = geschafft; getönt mit `--acc-ink` = ausgewählt oder Nebenknopf. Geplantes ist grau.
- Nährstofffarben nur als dünne Balken und Punkte. `--warn` Gelb: Aufwärmen, Skip, drüber. `--danger` nur Löschen und Fehler. Text ≥ 4,5 : 1 in allen 9 Schemata; fein abgestimmt nur Orange.
- **Inter** (`fonts/`, OFL, lokal). Nur 11 · 13 · 15 · 17 · 19 · 24 · 30 · 44 und 500 · 600 · 700. Eingabefelder mindestens 16 px, hier 17.

## Bewegung
200 bis 400 ms, weich, ohne Nachfedern. Ringe und Balken füllen sich, große Zahlen laufen hoch (`js/ui-motion.js`), die nächste Übung klappt mit dem Licht auf, Druck verkleinert auf 0,97. „Bewegung reduzieren“ schaltet alles ab. Schein nie animieren.

**Abgelehnt, nicht wieder bringen:** Gewichtsblock zum Ziehen, wachsender Stein, Plakat mit riesigen Zahlen, schwarz-weiße „Ziellinie“, flache „Strichliste“, Inhalte ohne Karten direkt auf dem Schwarz („Glut“ 6.0.0), schwebende Knopfleiste. Seit 8.0.0 dazu: gestückelte Ringe und Balken (Stufenring, Stufenband), Linien zwischen Zeilen, eckige Kacheln.
