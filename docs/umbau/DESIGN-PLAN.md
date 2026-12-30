# Design-Plan 8.0.0 „Achse“

Auftrag (Leon, 30.12.2026): „pass endlich das Design an, dass es optisch ansprechend ist, Symmetrie, aufeinander abgestimmt“.
**Maßstab ist das Zielbild:** `docs/umbau/zielbild/zielbild.png` (Quelle `zielbild.html`, 412 px, Demo-Zahlen). Exakte Werte stehen im CSS der HTML-Datei.
Ab 8.0.0 ersetzt dieser Plan die Regeln in `RICHTUNG.md`, wo sie sich widersprechen. „Wenig Text“ und „Abgelehnt“ gelten weiter.

**Leitsatz: Jede Seite hat eine Mittelachse und genau eine leuchtende Karte. Das Licht zeigt, worum es gerade geht.**

Das erste Zielbild (mittig, aber flach und graubraun, ohne Schein und Rand) gefiel Leon „nicht ganz“. Dazu: „ich stehe extrem auf Ästhetik und Funktionalität“, Entscheidung frei. Das jetzige Bild hat deshalb Tiefe, Licht, kräftigen Kontrast, das Ringpaar aus Gym Tracker und mehr Nutzen je Fläche.
Das zweite war ihm „noch zu hart, sehr blocky“. Deshalb jetzt: **weich und rund, nichts Gestückeltes, nichts Eckiges, keine harten Ränder.** Damit Freigabe zum Bauen.

## 1. Befund: warum 7.2.0 unruhig wirkt
Gemessen mit `node tests/werkzeug/design-messen.mjs` (6 Hauptseiten, 412 px, Orange):

| Was | 7.2.0 | Ziel |
| --- | --- | --- |
| Schriftgrößen | 14 | 8 |
| Schriftstärken | 15 | 3 |
| Rundungen | 7 | 2 (32 und 36, sonst Kreis/Kapsel) |
| linke Textkanten in Karten | 4 | 1 |
| Abstände zwischen Karten | 12 und 18 | 12 |
| Reiter unten | 58 bis 91 px breit | alle gleich |
| Seitentitel neben der Mitte | bis 157 px | ≤ 1 px |
| Knopfreihen | bis 149 px ungleich | spiegelgleich |
| Beginn der ersten Karte | 68, 80 oder 102 px | überall gleich |

Dazu auf den Bildern gesehen:
- Karten sind unten bläulich (`#0b0d10`) und oben orange überhaucht: zwei Farbtemperaturen, wirkt schmutzig. Der Schein oben macht das Schwarz braun statt `#000000`.
- Orange kommt in vier Arten vor (Verlauf, flach, getönt, Umrandung) und verliert dadurch seine Bedeutung.
- Die zwei Wochenleisten (Training, Ernährung) sehen verschieden aus und beginnen an verschiedenen Tagen; „Pausentag“ wird zu „Pause.“ gekürzt.
- Jede Seite hat einen anderen Kopf. Die Satztabelle ist schmaler als das Gerätefeld darüber.
- Bänder je Muskel sind verschieden lang, graue Bänder im Plan sagen nichts aus.

## 2. Recherche
**Ehrlich dazu:** App Store, Google Play und einige Studien waren von hier nicht direkt abrufbar. Gelesen wurden Suchauszüge und Presse, keine vollständigen Rezensionsseiten. Es sind Richtungen, keine Statistik.

| Erkenntnis | Folge für uns | Quelle |
| --- | --- | --- |
| Gelobt wird am häufigsten „clean, übersichtlich, intuitiv“ (Hevy, Yazio, MacroFactor, Boostcamp) | eine Hauptsache je Seite | [Hevy](https://apps.apple.com/us/app/hevy-workout-tracker-gym-log/id1458862350), [Yazio](https://apps.apple.com/at/app/yazio-kalorien-z%C3%A4hler-di%C3%A4t/id946099227), [MacroFactor](https://apps.apple.com/us/app/macrofactor-macro-tracker/id1553503471) |
| Geliebt wird, was schön **und** eigen ist (Gentler Streak, Bevel) | Erkennungszeichen: das Licht und die Muskelfigur | [Gentler Streak](https://apps.apple.com/gb/app/1576857102), [Bevel](https://apps.apple.com/us/app/bevel-ai-health-coach/id6456176249) |
| Größter Ärger: Umbau mit mehr Tipps und versteckten Kernzahlen (MyFitnessPal, April 2026) | **kein einziger Tipp mehr als in 7.2.0**, keine Geste entfernen | [PiunikaWeb](https://piunikaweb.com/2026/04/24/myfitnesspal-new-update-complaints/) |
| Ärger über Pop-ups und lange Animationen (Yazio) | nichts blockiert, höchstens 400 ms | [Trustpilot](https://nz.trustpilot.com/review/yazio.com) |
| Wenig Komplexität und vertraute Formen wirken schon nach 50 ms schöner | bekannte Anordnung, weniger Arten von Elementen | [Tuch 2012](https://research.google/pubs/pub38315/), [Reinecke 2013](https://kgajos.seas.harvard.edu/papers/reinecke13aesthetics.pdf) |
| Symmetrie hängt mit schnellen Schönheitsurteilen zusammen (eine Studie fand das nur bei Männern) | Mittelachse als Grundregel | [Zheng 2009](https://www.microsoft.com/en-us/research/?p=693099) |
| Größe, Farbe und Fläche lenken zum Wichtigsten; Knöpfe ohne Wort werden schlechter gefunden | Hauptknopf groß und mittig, Wörter bleiben | [Google](https://design.google/library/expressive-material-design-google-research) |
| Weniger Markenfarbe in den Grautönen, exakte Ausrichtung („man spürt es, man sieht es nicht“) | ein neutraler Grauton, Orange nur mit Bedeutung | [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) |
| Im Dunkeln entsteht Tiefe durch hellere Flächen, nicht durch Schatten | Karten heben sich durch Fläche und eine helle Oberkante ab | [Material](https://m2.material.io/design/color/dark-theme.html) |

## 3. Stil (verbindlich, exakte Werte im CSS von `zielbild.html`)
**Raster:** Seitenrand 16, Abstand zwischen allem 12, Innenabstand der Karte 16.
**Formen:** Karte 32, Dialog oben 36, **alles andere ist rund oder eine Kapsel:** Zeilenkarten, Kacheln (Kreis 44), Zahlenfelder, Gerätefeld, Knöpfe, Umschalter. Mehrzeilige Textfelder und Zeilenkarten, die durch langen Text höher werden, nehmen 32.
**Karte:** neutraler Verlauf `#19191c → #101012`, kaum sichtbare Haarlinie `rgba(255,255,255,.03)`, weiche Oberkante `rgba(255,255,255,.07)`. Kein Orange, kein Blaustich.
**Leuchtende Karte (`.lit`), genau eine je Seite:** Licht mittig von oben (13 % Orange), kaum sichtbare orange Haarlinie, weiter weicher Schein darunter. Training: offene Übung. Ernährung: Tagesstand. Körper: Trend. Fortschritt: Figur. Plan: heutiger Tag. Seiten ohne klare Hauptsache haben keine.
**Flächen:** Seite `#000000` ohne Schein oben · Kachel `#232327` · Zahlenfeld `#1f1f23` ohne Rand · Feld des nächsten Satzes `#2f2f35` · leere Spur `#26262b` · gewählt `#3a3a41` · Text `#fafafa` · Nebentext `#a3a3ab`.
**Schrift (Inter):** 11 · 13 · 15 · 17 · 19 · 24 · 30 · 44, Stärken 500 · 600 · 700. 11 nur Reiter, Satz-Timer, Wochenleiste und Achse. Titel 24, Zahl im Ring 30, Hauptzahl 44. Texteingaben mindestens 16 (iPhone zoomt sonst), also 17.
**Orange, drei Rollen:** (1) Verlauf `#ffbe3d → #ff6a13` mit Schein: der eine nächste Schritt und „heute“. (2) Leuchtender Ring oder Balken: geschafft. (3) Getönt mit oranger Schrift `#ff8a30`: weitere Knöpfe, aktiver Reiter, ausgewählt. Nährstofffarben nur als schmaler Balken.
**Schein** nur an Dingen, die wirklich leuchten sollen: Ring, Balken, Kurve, Muskeln, Hauptknopf, heute.
**Bewegung:** 200 bis 400 ms, weich, ohne Nachfedern. Ring und Balken füllen sich fließend, Zahlen laufen hoch, das Licht wandert beim Wechsel der Übung zur nächsten Karte, Druck verkleinert auf 0,97. „Bewegung reduzieren“ schaltet alles ab. Muss auf dem Handy flüssig bleiben: Schein nicht animieren.
**Andere acht Schemata:** erben Formen, Raster und Schrift; lesbar bleiben (Kontrast-Tests), Feinschliff nicht nötig.

## 4. Bausteine (einer je Aufgabe)
1. **Kopf:** Spalten 88 · Mitte · 88, überall gleich hoch. Titel und eine nützliche Unterzeile mittig, links und rechts je ein runder Knopf (44) zu einer vorhandenen Unterseite. Unterseiten: links Zurück. Kein leerer Kopf.
2. **Wochenleiste:** ein Baustein für Training und Ernährung, Montag bis Sonntag, darunter ein kurzer Balken. Training zeigt zusätzlich den Tagesnamen. Wischen blättert wie bisher.
3. **Zeile:** Kachel 44, Titel 15, Unterzeile 13, rechts ein Ding.
4. **Satzzeile:** 44 · 1fr · 1fr · 44 · 48, bündig mit dem Gerätefeld. Der nächste Satz trägt den leuchtenden Haken.
5. **Knopfreihe (`.acts`):** immer spiegelgleich. Drei: Hauptknopf in der Mitte und breiter. Zwei: gleich breit. Einer: volle Breite. Ausnahme nur unten im Dialog.
6. **Zahlenreihe:** 3 oder 4 gleiche Spalten, mittig, Beschriftung oben, Zahl darunter.
7. **Ring** (durchgehend, 148 px, Strich 10, runde Enden, Verlauf Orange nach Amber, in der Mitte „noch …“) und **Balken** (durchgehend, 8 hoch, runde Enden, volle Breite). Ersetzt `stepRing` und `bandMarkup` überall, auch die gestückelten Kaloriensäulen im Verlauf (dort glatte Säulen mit runden Köpfen).
8. **Umschalter** als Kapsel mit gleich breiten Feldern. **Tab-Leiste:** fünf gleiche Spalten, aktiv getönte Kapsel mit Licht von oben.
9. **Dialog:** Titel mittig, Schließen rechts, Licht von oben, Hauptknopf unten.
10. **Muskelfigur:** groß im Fortschritt, klein (64 px) in jeder Trainingszeile im Plan. Dieselbe Zeichnung, dieselben Farben.

## 5. Seite für Seite
**Training:** Kalender · Tagesname (Tipp wechselt den Tag) · Uhr, darunter der Satzbalken. Offene Übung leuchtet, Name mittig, „1 von 3“ darüber. Zugeklappte Übungen behalten rechts den Haken (ein Tipp = ein Satz), fertige zeigen nur den Pfeil. Einstell-Notiz, Körpergewicht, Drop, Skip, Aufwärmen bleiben.
**Ernährung:** Verlauf · Heute mit Datum und Serie · ⋯. Zwei gleich große Ringe: was bei Kalorien und Eiweiß **noch offen** ist, darunter gegessen und Ziel. Kohlenhydrate, Fett, Ballaststoffe in drei Spalten. Schnell · **Eintragen** · Scan. Dailys zu zweit, Bearbeiten bleibt erreichbar, Mahlzeiten darunter (ohne „Gewohnt“ seit 8.0.2).
**Körper:** Alle Check-ins · Körper · So wird gerechnet. Heute | **Trend** | Woche, Kurve, Umschalter. Gewicht und Maße gleich breit. Ziel als Balken mit Start, nächstem Ziel, Ziel. Tagesverbrauch in drei Spalten.
**Fortschritt:** Einheiten · Fortschritt · Alle Übungen. Wochenwahl, zwei Figuren, drei Zahlen, Muskeln in zwei Spalten mit gleich langen Balken. Mehr als das Ziel zeigt die Zahl.
**Plan:** Übungen und Geräte · Plan · Einstellungen. Trainingstage mit kleiner Muskelfigur, Pausen niedriger, Samstag und Sonntag nebeneinander, darunter Wochenziele (nur was fehlt).
**Menge eintragen (Dialog):** Vorschläge, große Zahl (Tipp öffnet die Tastatur wie bisher), Minus und Plus in 10-g-Schritten als neue Hilfe, Nährwerte, „Danach heute“ als Ringpaar.
**Alle anderen Unterseiten, Dialoge, Einstellungen, leere Zustände:** nicht im Zielbild, aus denselben Bausteinen. Sie zählen genauso viel wie die Hauptseiten.

## 6. Reihenfolge
Ein Chat baut alles selbst, nacheinander. Grund: 5.0.0 und 6.0.0 wurden aufgeteilt und wirkten uneinheitlich. Unteragenten (höchstens 3 gleichzeitig) nur zum Testen und Fehlersuchen, nie zum Gestalten.

| Etappe | Inhalt | Dateien | Fertig, wenn |
| --- | --- | --- | --- |
| 0 | Zweig `sicherung-7.2.0` anlegen und hochladen, Bilder von 7.2.0 als Vergleich | | Zweig online |
| 1 | Grundwerte und Bausteine 1 bis 9 | `farben.css`, `basis.css`, `glut.css`, `index.html`, `ui.js`, `glut.js`, `dialogs.js` | Kopf, Tab-Leiste, Karten auf allen Seiten gleich |
| 2 | Training, dann Ernährung | `training.css`, `ernaehrung.css`, `view-*` | Bild neben Zielbild gelegt, passt |
| 3 | Körper, Fortschritt, Plan, Einstellungen | zugehörige Dateien | wie oben |
| 4 | alle Unterseiten, Dialoge, leere Zustände | | jedes Bild aus `rundgang.mjs` angesehen |
| 5 | Bewegung und Feinschliff | | zwei Durchgänge Kritik ohne neuen groben Fund |
| 6 | Abnahme, 8.0.0 veröffentlichen | Kennung, CHANGELOG, `sw.js`, `RICHTUNG.md`, `CLAUDE.md` | Abschnitt 7 erfüllt, live geprüft |

Zwischenstände auf dem Zweig `design-8` sichern und hochladen. `main` erst mit der fertigen, geprüften 8.0.0.

## 7. Abnahme
1. `node tests/werkzeug/design-messen.mjs --streng` endet mit „Alle Design-Grenzen eingehalten“. Grenzen nicht lockern; ändert sich ein Klassenname, das Werkzeug anpassen.
2. `npm test` und alle Browser-Tests grün. Tests nur ändern, wenn sich die Bedienung laut Plan bewusst geändert hat, nie abschalten.
3. Jede Zeile in `FUNKTIONEN.md` ist noch erreichbar, mit höchstens so vielen Tipps wie in 7.2.0.
4. Alle fünf Hauptseiten und der Dialog neben dem Zielbild verglichen, Abweichungen begründet.
5. Bilder bei 320, 390, 412 und 440 px geprüft: nichts abgeschnitten, nichts überlappt.
6. Update von 7.2.0 ohne Datenverlust, offline startet die App.
7. Live zeigt `sw.js` die Kennung `8.0.0-pulse`.

**Nicht anfassen:** Datenbank, Speicherschlüssel, Backup-Format, Rechenwege, Gym Tracker, Verhalten der beiden Timer.
