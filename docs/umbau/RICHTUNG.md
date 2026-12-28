# Gestaltung: die Optik von 4.7.2 auf dem neuen Aufbau

Entscheidung von Leon (28.12.2026): Die flache „Strichliste“ (4.8 bis 4.15) wirkte wie eine billige Version der alten App.
Aussehen kommt aus 4.7.2, Aufbau, Funktionen und Berechnungen kommen aus dem Umbau. Leitwort: **clean, ruhig, nicht kantig, echtes OLED-Schwarz.**

**Farbe** (`css/farben.css`, von Hand, Originalwerte aus 4.7.2)
- Dunkle Schemata: Grund `#000000`, Karten nur wenig heller (`s1` Karte → `s2` Einsatz → `s3` Bedienelement → `s4` gedrückt). Hell: grauer Grund, weiße Karten.
- Verlauf im Akzent nur an der Hauptaktion, am heutigen Plantag und an kleinen „erledigt“-Haken; Balken und Ringe laufen sanft in die zweite Akzentfarbe.
- Kohlenhydrate, Fett und Ballaststoffe haben eigene Farben, überall dieselben. Grün nur „besser als letztes Mal“, Gelb nur Aufwärmen/Skip/Hinweis, Rot nur Löschen/Fehler.
- Kein Schein hinter dem Kopf, keine leuchtenden Kästchen, keine bräunlichen Flächen.

**Schrift**: die des Handys (Samsung/Roboto, SF Pro), keine Webschrift. Titel 34 px/800, Übung 21, Zeile 17, Nebentext 14 bis 15, nie unter 13; einzige Ausnahme 12 px für Tagesnamen in Woche und Kalender.

**Form**: Karten 24, Felder und Kacheln 14 bis 17, Dialoge 28, Knöpfe, Auswahl und Haken rund. Keine eckigen Striche oder Kästchen.

**Bausteine**
- Ring = Stand eines Tages oder einer Einheit (Kalorien, Eiweiß, Sätze). Balken = Stand zum Ziel in Listen.
- Woche mit runden Tagen, der gewählte voll, heute umrandet. Jede Übung ist eine eigene Karte, höchstens eine ist offen.
- Schwebende Reiterleiste mit weicher Markierung; was man ständig braucht, liegt direkt darüber.

**Bewegung**: 150 bis 280 ms, weich auslaufend, keine Dauerbewegung.
