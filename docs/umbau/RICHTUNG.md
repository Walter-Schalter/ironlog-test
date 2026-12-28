# Gestaltung: die Optik von 4.7.2 auf dem neuen Aufbau

Entscheidung von Leon (28.12.2026): Die flache „Strichliste“ (4.8 bis 4.15) wirkte wie eine billige Version der alten App.
Aussehen kommt aus 4.7.2, Aufbau, Funktionen und Berechnungen kommen aus dem Umbau. Leitwort: **clean, ruhig, nicht kantig, echtes OLED-Schwarz.**

**Farbe** (`css/farben.css`, von Hand, Originalwerte aus 4.7.2)
- Dunkle Schemata: Grund `#000000`, Karten nur wenig heller (`s1` Karte → `s2` Einsatz → `s3` Bedienelement → `s4` gedrückt). Hell: grauer Grund, weiße Karten.
- Leon am 28.12.2026: „Farbverläufe und das ganze stilistische fehlen komplett.“ Deshalb gilt im Zweifel immer das Original 4.7.2.
- **Schein** (`--ambient`): zwei weiche Farbflecken oben auf jeder Seite, sie scrollen mit (nicht `fixed`, das ruckelt). Im Training zusätzlich hinter Uhr und Ring.
- **Verläufe:** Hauptknopf `--hot`, getönte Knöpfe und Abzeichen `--pill` mit feinem Rand, Karten `--card-sheen`, Erledigtes `--done-wash` / `--done-card`, Kennzahl-Karten `--hero`, Balken `--bar-fill`.
- **Nährstoffe** haben überall dieselbe Farbe (Punkt, Balken, Säule), gesteuert über `data-k`: `--kh`, `--prot`, `--fat`, `--fib`; Kalorien im Akzent.
- **Besser geworden** = Akzent auf `--acc-soft`. **Gelb** (`--warn`, `--warn-soft`) = Aufwärmen, Skip, schwächer, Hinweis, Serie. **Krank** `--sick`, **Drop-Satz** `--drop`, **Rot** nur Löschen und Fehler.
- Muskelfigur in fünf Stufen `--heat-0` bis `--heat-4`, von der zweiten Farbe zum Akzent.
- Text auf Tönungen mindestens 4,5 : 1. Der Browser-Test sieht keine Verläufe, dort selbst nachmessen.

**Schrift**: die des Handys (Samsung/Roboto, SF Pro), keine Webschrift. Titel 34 px/800, Übung 21, Zeile 17, Nebentext 14 bis 15, nie unter 13. Ausnahme 12 px: Tagesnamen und kleine Beschriftungen in Großbuchstaben (fett, gesperrt), wie „GEWOGEN HEUTE“ oder „SATZ“. Ganze Sätze nie in Großbuchstaben.

**Form**: Karten 24, Felder und Kacheln 14 bis 17, Dialoge 28, Knöpfe, Auswahl und Haken rund. Keine eckigen Striche oder Kästchen.

**Bausteine**
- Ring = Stand eines Tages oder einer Einheit (Kalorien, Eiweiß, Sätze). Balken = Stand zum Ziel in Listen.
- Woche mit runden Tagen, der gewählte voll, heute umrandet. Jede Übung ist eine eigene Karte, höchstens eine ist offen.
- Schwebende Reiterleiste, die getönte Markierung gleitet zum neuen Reiter; was man ständig braucht, liegt direkt darüber.
- Tage im Plan sind einzelne Karten, Check-ins und Einheiten haben eine Datumskachel, Auswahl-Listen in Fenstern sind einzelne runde Kacheln.
- Leere Zustände: rundes, getöntes Symbol, Überschrift, ein Satz, mittig.
- Hinter Fenstern liegt Milchglas.

**Bewegung**: 170 bis 400 ms, weich auslaufend. Karten steigen beim Reiterwechsel leicht versetzt ein, Haken federn. Keine Dauerbewegung; „Bewegung reduzieren“ schaltet alles ab.
