# Gestaltung: „Glut“ (ab 6.0.0)

Auftrag von Leon (29.12.2026): „Ich möchte, dass das Design insgesamt stimmiger wirkt, moderner aussieht. Du hast künstlerische Freiheit vom Feinsten. Wichtig ist orange, schwarz. Tiefes Schwarz, also wirklich 000000.“
Vorher fand er die App „unordentlich und chaotisch, da herrscht keine Harmonie“. Der alte Stand liegt im Zweig `sicherung-5.0.0`.

**Leitsatz: Alles ist schwarz, und Licht heißt geschafft.** Es gibt eine Lichtfarbe (Akzent). Was leuchtet, ist erledigt, erreicht oder der eine nächste Schritt. Nichts anderes leuchtet.

## Ruhe
- **Ein Blickfang je Seite** (offene Übung, Kalorien-Skala, Gewichtslinie, Muskelfigur). Nur er darf groß sein, eine Karte mit `--hero` haben oder glühen. Alles andere tritt zurück.
- **Listen liegen direkt auf dem Schwarz**, getrennt durch feine Linien (`--line`), nicht jede Zeile in einer eigenen Karte. Nie Karte in Karte.
- Höchstens ein voller Akzent-Knopf je Ansicht. Zweite Aktionen neutral (`.btn`), dritte nur Text.
- Lieber weglassen, zusammenfassen oder ins „…“ verschieben als noch ein Kästchen. Keine Funktion darf verschwinden.

## Farbe (`css/farben.css`)
- Dunkel: Grund `#000000` ohne Schein. Flächen neutral, ohne Blaustich: `s1` Karte → `s2` Feld → `s3` Bedienelement/leere Spur → `s4` gedrückt.
- Akzent nur für: Geschafftes, den nächsten Schritt, den Hauptknopf, die aktuelle Auswahl. Nicht für Zierrat, Überschriften oder jede zweite Zahl.
- Verläufe nur innerhalb der Lichtfarbe (`--hot`, `--bar-fill`). Kein Gelb-Pink.
- Nährstoffe gedämpft: `--kh`, `--prot`, `--fat`, `--fib` über `data-k`, Kalorien im Akzent. `--warn` Gelb: Aufwärmen, Skip, drüber. `--danger` nur Löschen und Fehler.
- Text ≥ 4,5 : 1. Die anderen Schemata und Hell erben die Regeln, Orange auf Schwarz ist der Maßstab.

## Schrift: Figtree (`fonts/`, OFL, lokal)
Titel 32/700, große Zahl 44 bis 64/700 eng gesetzt (nur im Blickfang), Kartentitel 21/750, Zeile 17/620, Nebentext 14 bis 15 in `--ink2`, nie unter 13. Einheit klein und blass neben der Zahl. Keine Großbuchstaben-Beschriftungen.

## Form
Karten 26, Felder 16, Knöpfe rund, Dialoge 28. Abstand zwischen Blöcken 16 bis 28: zusammen gehört, was eng steht. Keine gestrichelten Rahmen, keine Pillen um bloße Texte.

## Bausteine
- **Lichtband** `bandMarkup(groups, { next })` (`js/glut.js`): zählbare Dinge, ein Stück je Satz, Training oder Tag, gruppiert. Sätze je Muskel, Trainings der Woche, Dailys.
- **Skala** `gaugeMarkup(frac, body, { ticks, sweep, add, over })`: Bogen aus feinen Strichen für eine Menge zum Ziel, große Zahl in der Mitte. Eine je Seite.
- **Balken** nur, wo es weder zählbar noch der Blickfang ist (Nährstoffe): dünn, 4 bis 6 px.
- **Liniendiagramm** `js/charts.js`: weiche, glühende Linie, heller Endpunkt.
- Wochenleiste ohne Karte, der gewählte Tag ist eine volle, glühende Kapsel (`.week`/`.wday`).
- Reiterleiste: Licht unter dem Symbol, das zum neuen Reiter gleitet.

## Bewegung
170 bis 400 ms, weich auslaufend. Licht geht an: erst weißglühend, dann orange (`ignite`). Karten steigen leicht versetzt ein. Keine Dauerbewegung, „Bewegung reduzieren“ schaltet alles ab. Nur `transform`, `opacity` und kleine Flächen animieren (Handy!).

**Abgelehnt, nicht wieder bringen:** Gewichtsblock zum Ziehen, wachsender Stein, Plakat mit riesigen Zahlen, schwarz-weiße „Ziellinie“, flache „Strichliste“.
