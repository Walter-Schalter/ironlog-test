# Fortschritt beim Umbau (BAUPLAN.md)

Neuer Chat? Erst `BAUPLAN.md` und `CLAUDE.md`, dann hier beim ersten offenen Punkt weitermachen.
Hilfen: `node tests/rundgang.mjs --aus ORDNER` fotografiert die ganze App mit Demo-Daten (`tests/demo-daten.mjs`).
Alte App zum Vergleich: `git worktree add ../alt472 origin/sicherung-4.7.2`, dann `--wurzel ../alt472`.

## Etappen
- [x] **0. Bestandsaufnahme:** alle Tests von 4.7.2 grün (214 + 44), Rundgang-Skript, `docs/umbau/FUNKTIONEN.md` (256 Funktionen)
- [x] **1. Eigene Richtung finden:** „Strichliste“ gewählt (mit 4.16.0 durch die Optik von 4.7.2 ersetzt), festgehalten in `docs/umbau/RICHTUNG.md` (Entwürfe auf Branch `entwuerfe`)
- [x] **2. Training** (4.8.0): neue Grundgestaltung, `css/training.css`, Kalenderregeln `dayStatus`, Pause, Strichliste
- [x] **3. Ernährung** (4.9.0): Tag, Eintragen, Verlauf, Ziele neu, `css/ernaehrung.css`, Gewohntes mit einem Tipp
- [x] **4. Auswertung und Körper** (4.10.0): Reiter Körper und Fortschritt, Unterseiten Woche/Übungen/Muskeln/Einheiten, `css/fortschritt.css`
- [x] **5. Plan, Einstellungen, Rest** (4.11.0): Wochenliste, Tagesseiten, Übungen und Geräte, Einstellungen, Bild zum Teilen, `css/plan.css`; alte CSS-Dateien entfernt
- [x] **6. Berechnungen** (4.12.0): alle geprüft, `docs/umbau/RECHNUNGEN.md`, neuer Gewichtstrend `js/trend.js`
- [x] **7. Eigene Ideen** (4.13.0): Suche mit Menge, Ziel ausrechnen, Schnellstart am Symbol und Text teilen. Verworfen: Bildschirm beim Training anlassen (kostet Akku, Handy-Einstellung reicht), Vorschläge für mehr Gewicht (hatte Leon schon entfernt)
- [x] **8. Runden bis es sitzt** (Abschluss mit Runde 46, Regel von Leon am 29.12.2026 verkürzt)
  - Runde 1 (4.14.0): Bildprüfer, Codeprüfer, Trainingswoche als neuer Nutzer. Nennenswert: Kalorienziel an Pausentagen, falsche Portion bei „3 el“, Trend bei Tippfehler, Untergrenze beim Ziel, widersprüchliche Fortschrittszahlen, versteckte Einstellungen. Alles behoben.
  - Runde 2 (4.15.0): Bildprüfer, Codeprüfer, Vielnutzer. Nennenswert: abgebrochenes Update konnte den Start zerstören, Körpergewicht beim Kopieren und Tauschen, verlorene Drop-Stufen, Doppeltipp, Woche und Kalender widersprachen sich. Alles behoben, mit Tests.
  - **Rückmeldung von Leon (28.12.): „wirkt wie eine billige Version von dem, was ich schon habe.“** Das ging vor (Etappe 8b). Die Zählung der Prüfrunden beginnt danach von vorn.
- [x] **8b. Alte Optik, neuer Aufbau** (4.16.0): von Leon gewählt. Farben, Formen, Ringe und schwebende Leiste aus 4.7.2, Regeln in `docs/umbau/RICHTUNG.md`. Danach zwei neue Prüfrunden.
  - Prüfrunde 1 nach 8b (4.17.0): Bildprüfer und Funktionsprüfer. Nennenswert: Plan geändert, „Training“ zeigte den alten Tag; Kalorienschnitt mit altem Ziel; Maße, Wochenseite und lange Namen schlecht lesbar. Alles behoben, mit Tests. **Zählt nicht** als Runde ohne Funde.
  - Prüfrunde 2 nach 8b (4.18.0): Nennenswert: Viertel-Portionen änderten beim Speichern die Kalorien; vergessenes Abschließen fast unsichtbar und mit 3,5 Stunden gespeichert; Kalorienziel bei vorgezogenem Training; „Freies Training“ zeigte „Heute ist Pause“; dazu Figur, Kopfzeile, Kalenderzeichen und helle Knöpfe. Alles behoben, mit Tests. **Zählt nicht.**
  - Prüfrunde 3 nach 8b (4.19.0): Nennenswert: lange Übungsnamen als Titel abgeschnitten; Kopfzeile im laufenden Training auf schmalen Handys; „Freies Training“ nach Neustart wieder „Pause“. Alles behoben, mit Tests. **Zählt nicht.**
  - Prüfrunde 4 nach 8b (4.20.0): Nennenswert: Plan ändern schrieb vergangene Wochen um; „Änderungen speichern“ ragte aus dem Knopf; leere Drop-Felder im abgehakten Satz unsichtbar. Alles behoben, mit Tests. Dazu alle Browser-Tests einmal mit automatischer Suche nach überlaufendem Text in jedem Knopf (360 und 390 px). **Zählt nicht.**
  - Prüfrunde 5 nach 8b (4.21.0): Nennenswert: „102,75“ bis 360 px abgeschnitten; Kurzbefehl „Barcode scannen“ ohne Scanner; Plan ändern am Tag des Trainings oder zweimal in einer Woche zählte falsch. Alles behoben, Plan-Änderungen in 6.720 Lagen durchgerechnet. **Zählt nicht.**
  - Prüfrunde 6 nach 8b (4.22.0): Nennenswert: Nährwerte-Zeile bei 360 px überlappt; Plan an verschiedenen Tagen einer Woche geändert (Pause kommt zurück, Tausch verliert ein Training, Vorwoche ändert sich). Dreimal dieselbe Stelle, deshalb `moveDays` neu gebaut statt geflickt und mit 5.000 zufälligen Doppelwochen geprüft. Neu: Engstellen-Prüfung aller Seiten in acht Breiten mit langen Zahlen. Bewusst belassen: Essen kurz nach Mitternacht landet beim geöffneten Tag (Datum steht im Fenster); Uhr läuft nach Mitternacht und 90 Minuten Lücke nicht weiter (sonst liefe sie beim Nachtragen am nächsten Tag los). Zählt nicht.
  - Prüfrunde 7 nach 8b (4.23.0): Planänderungen halten im Browser. Nennenswert: Wochentag-Kachel ab vier Tagen übergelaufen; Text-Import nahm bei Rezepten nur die erste Zutat. Dazu neun Kleinigkeiten behoben. Zählt nicht.
  - Prüfrunde 8 nach 8b (4.24.0): Nennenswert: Der Text-Import aus 4.23.0 las einfache Texte falsch und trug Kurzformen mit 0 kcal ein; links/rechts gemessene Maße waren ohne Änderungswert abgeschnitten. Dazu sieben Kleinigkeiten behoben. Probelauf der Abnahme (Update und Backup aus 4.7.2, Offline-Start): alles unverändert. Zählt nicht.
  - Prüfrunde 9 nach 8b (4.25.0): Nennenswert: Rohgewicht in der Netto-Analyse abgeschnitten; Text-Import übersah Zutaten mit eigener Überschrift. Alle Zahlenfelder durchgemessen, dabei zwei weitere enge Felder gefunden. Dazu 13 Kleinigkeiten behoben. Planänderungen, Vergleich mit 4.7.2 und Maße ohne Fund. Zählt nicht.
  - Prüfrunde 10 nach 8b (4.26.0): Nennenswert: Dropsätze mit mehreren Stufen im Übungsverlauf abgeschnitten; Text-Import zählte Summe und Zutaten doppelt. Der Import rechnet jetzt nach, die Platzprüfung misst auch Dropsätze und große Schrift. Dazu 11 Kleinigkeiten behoben. Alltagswoche, Backup, Löschen und Update ohne Fund. Zählt nicht.
  - Prüfrunde 11 nach 8b (4.27.0): Gestaltung ohne nennenswerten Fund. Funktionen: zwei nennenswerte Funde im Text-Import (100 g statt Portion, Werte in Klammern), beide schon länger drin. Der Prüfdialog zeigt jetzt, was gezählt wurde. Dazu 10 Kleinigkeiten behoben. Zählt nicht.
  - Prüfrunde 12 nach 8b (4.28.0): Gestaltung selbst ohne nennenswerten Fund. Zwei nennenswerte Funde: Wochenvergleich „stärker“ trotz weggelassenem Satz (schon in 4.7.2), Text-Import ließ lange Namen aus. Dazu 11 Kleinigkeiten behoben. Zählt nicht.
  - Prüfrunde 13 nach 8b (an 4.28.0): Gestaltung und Funktionen **ohne nennenswerten Fund**, zählt als erste von zwei. Kleinigkeiten in 4.29.0 behoben.
  - Prüfrunde 14 nach 8b (4.30.0): Gestaltung ohne Fund, ein nennenswerter Fund im Text-Import (Rückschritt aus 4.29.0). Zählt nicht, die Zählung beginnt neu.
- [x] **8c Stil von 4.7.2 zurückholen** (Rückmeldung Leon): Meine Prüfrunden hatten das Fehlen von Schein, Verläufen und Tönungen zu Unrecht durchgewunken. Aufgeteilt auf die Chats 03 bis 06, siehe `docs/aufgaben/README.md`. Danach zwei neue Prüfrunden.
  - 4.31.0: Stil in allen Bereichen zurück.
  - 4.32.0: Funde aus `05-ergebnis.md` und `06-ergebnis.md` behoben. Bewusst belassen: UPC-E bei der Ersatz-Erkennung (hier unüblich, Nummer tippen geht). Beide Chats zählen nicht als Prüfrunde.
  - Prüfrunde 15 (an 4.33.0): Stil und Rechnungen ohne nennenswerten Fund. Nennenswert: „Ziel ausrechnen“ bei 320 px abgeschnitten, Text-Import (Summe doppelt, Minus addiert, Tabelle mit Mengenspalte). Zählt nicht.
  - 4.34.0: alle Funde aus Runde 15 behoben, Text-Import mit Zufallstest abgesichert.
  - Prüfrunde 16 (an 4.34.0): Aussehen, Trainingstag, Statistik, Backup, Offline und Update sauber. Nennenswert: Text-Import rechnete „2x … je“ nicht mit; Differenz im Wochenvergleich bei Körpergewicht unerklärt. Behoben in 4.35.0. Zählt nicht.
  - Prüfrunde 17 (an 4.35.0): Aussehen und Rechnungen ohne nennenswerten Fund. Nennenswert: neuer Trainingstag für heute erst nach Neustart im Training; drei Schreibweisen im Text-Import. Behoben in 4.36.0, der Prüfdialog zeigt jetzt den eingefügten Text. Zählt nicht.
  - **Prüfrunde 18 (an 4.36.0): beide Prüfer ohne nennenswerten Fund. Erste saubere Runde.** Zwei Kleinigkeiten an Texten in 4.36.1 behoben, der Rest steht in den Berichten.
  - Prüfrunde 19 (an 4.36.1): Aussehen neben 4.7.2 ohne Fund. Nennenswert: „Ziel ausrechnen“ nannte an der Untergrenze ein zu frühes Datum. Behoben in 4.37.0. Zählt nicht, die Zählung beginnt neu.
  - Prüfrunde 20 (an 4.37.0): 06 sauber. 05: Der Satz zur Wirkung des Kalorienziels kippte nach einer Trainingspause. Behoben in 4.38.0. Zählt nicht.
  - Prüfrunde 21 (an 4.38.0): 05: Derselbe Satz stimmte nicht bei Plänen ohne feste Wochentage. Behoben in 4.39.0 an der Wurzel (ein gemeinsamer Anteil der Trainingstage). Zählt nicht.
  - Prüfrunde 22 (an 4.39.0): 06 sauber. 05: „1 von 1 Trainings“ bei drei Einheiten, wenn der Plan keine festen Wochentage hat. Behoben in 4.40.0. Zählt nicht.
  - Prüfrunde 23 (an 4.40.0): 06 sauber. 05: Ab dem 1. Januar überlappten sich im Verlauf Datum und Balken. Behoben in 4.41.0, alle Seiten mit Uhr im Januar angesehen. Zählt nicht.
  - Prüfrunde 24 (an 4.41.0): 06 sauber. 05 mit zwei Jahren Daten: alte Wochen nicht wählbar (ging in 4.7.2) und Datumsangaben ohne Jahr. Behoben in 4.42.0. Zählt nicht.
  - Prüfrunde 25 (an 4.42.0): 06 sauber, keine Option fehlt. 05: längste Serie und bewegtes Gewicht aus 4.7.2 fehlten (S4). Behoben in 4.43.0. Zählt nicht.
  - Prüfrunde 26 (an 4.43.0, zweite Sicht von einem frischen Prüfer): Wer sich einmal pro Woche wiegt, bekam nie einen Trend. Behoben in 4.44.0. Zählt nicht.
  - Prüfrunde 27 (an 4.44.1, drei Prüfer, Schwerpunkt ungewöhnliche Gewohnheiten): sechs nennenswerte Funde bei seltenem Wiegen, nachgeholten Trainings, besonderen Plänen, Pin-Geräten und Übungen ohne Last. Alle behoben in 4.45.0. Zählt nicht.
  - Prüfrunde 28 (an 4.45.0, drei Prüfer): 06 ohne Fund. Plan/Training: zwei Funde (Nachgeholtes wanderte in die Vorwoche, Karte „Geplant“ bei 320 px). Körper/Aussehen: zwei Funde (Trend flackerte bei seltenem Wiegen, angespannte Maße falsch beschriftet). Alle behoben in 4.46.0, dazu die meisten Kleinigkeiten. Zählung wieder bei 0.
  - Prüfrunde 29 (an 4.46.0, drei Prüfer): drei Funde (beim Nachtragen fehlte „An diesem Tag geplant“, Vorgezogenes zählte für die Vorwoche, falsche Tageszahl im Stillstand-Satz). Ernährung: 363 Vergleiche ohne Abweichung. Behoben in 4.47.0. Zählung bei 0.
  - Prüfrunde 30 (an 4.47.0, drei Prüfer): 06 (ganze Funktionsliste in der App) und Plan/Training ohne Fund. Körper: ein Fund (Maße erst einseitig, später beidseitig). Behoben in 4.48.0. Zählung bei 0.
  - Prüfrunde 31 (an 4.48.0, drei Prüfer mit getauschten Bereichen): je ein Grenzfall (Wochenvergleich bei leichterem Gewicht, Maße gemeinsam und je Seite am selben Tag, Plan-Kopf bei 360 px). Behoben in 4.49.0. Zählung bei 0.
  - Prüfrunde 32 (an 4.49.0): Training/Plan/Aussehen ohne Fund. Wochenvergleich zeigte bei „bester Satz“ andere Sätze als gezählt, Jahr im Datumsfeld bei 320 px verdeckt. Behoben in 4.50.0. Zählung bei 0.
  - Prüfrunde 33 (an 4.50.0): Absturz bei halber Drop-Stufe ohne Körpergewicht (aus 4.49.0), Bestwert-Zeile abgeschnitten, Wochenvergleich „gleich“ mit falschen Sätzen, „zusammen“ fehlte, Diagramm nannte den schwersten statt den besten Satz, Text-Import kannte „Kohlenhydraten“ nicht, ein Browser-Test hing am Datum. Behoben in 4.51.0. Zählung bei 0.
  - Prüfrunde 34 (an 4.51.0, mit rund 42.000 zufälligen Bedienschritten): Übung ohne Sätze ließ die Trainingsseite leer, Text-Import übersah gebeugte Wörter nach fetten Zahlen. Plan, Kalender, Update-Weg und Farbschemata ohne Fund. Behoben in 4.52.0, dazu Absicherung je Karte und Seite. Zählung bei 0.
  - Prüfrunde 35 (an 4.52.0, mit rund 32.000 zufälligen Bedienschritten): Diagramm-Achse nach langer Wiegepause, ein Satztyp im Text-Import, Plan-Änderung in zwei Fenstern. Training und Fortschritt ohne Fund. Behoben in 4.53.0. Zählung bei 0.
  - Prüfrunde 36 (an 4.53.0): Text-Import nahm bei „52 g Eiweiß von 170 g“ das Tagesziel, der Plan verlor in zwei Fenstern noch auf einigen Wegen etwas. Alle Pflichten aus Abschnitt 2 einzeln belegt, alle Zeilen aus FUNKTIONEN.md bedient, zwei Vier-Wochen-Durchläufe ohne falsche Zahl. Behoben in 4.54.0. Zählung bei 0.
  - Prüfrunde 37 (an 4.54.0): Zwei-Fenster-Lücken in Ernährung, Körper und bei kg/Pin, Kopf bei Training über Mitternacht abgeschnitten. Jahreswechsel durchgespielt (13 Trainings, 86 Zahlen richtig), 4.384 Zufallsschritte ohne falschen Hinweis, Unterbrechungen in 11 Dialogen. Behoben in 4.55.0. Zählung bei 0.
  - **Prüfrunde 38 (an 4.55.0): alle drei Prüfer ohne nennenswerten Fund. Zählung bei 1 von 2.** 693 Sätze über zwölf Wochen mit 2.647 Vergleichen richtig, 21.520 Zufallsschritte über alle Reiter, 28.079 Schritte am Speicher ohne Abweichung. Kleinigkeiten in 4.56.0 aufgeräumt.
  - **Prüfrunde 39 (an 4.56.0): nicht sauber, Zählung zurück auf 0.** Vier Prüfer, einer davon ganz neu. Nennenswert: altes Gewicht nach geänderter Portion, Extra-Training hakt den nächsten Montag ab, „Donner…“ im Kopf, Suche ohne Muskelgruppe. Dazu die drei schwächsten Stellen des frischen Prüfers. Alles in 4.57.0 behoben.
  - **Prüfrunde 40 (an 4.57.0): nicht sauber, Zählung bleibt bei 0.** Zwei Fehler, beide neu durch 4.57.0: letzter Eintrag hinter den Vorschlägen, Skip wird nach einem Extra zu „erledigt“. Alles andere aus Runde 39 bestätigt behoben. Behoben in 4.58.0.
  - **Prüfrunde 41 (an 4.58.0): nicht sauber, Zählung bleibt bei 0.** Drei von vier Prüfern ohne Fund (der frische Prüfer würde abnehmen). Ein Fund: neue Übung „…drücken“ wird als Rücken vorgeschlagen. Behoben in 4.59.0. Belassen: Haken eines Dailys an Tagen, an denen es nach einer Umstellung nicht mehr dran ist; Nachholtag, der am selben Abend selbst Plan-Tag wird.
  - **Prüfrunde 42 (an 4.59.0): nicht sauber, Zählung bleibt bei 0.** Drei Funde: letzte Zeile unter „Übungen und Geräte“ hinter dem Knopf (alt, erst jetzt gesehen), „Latziehen“ als „Sonstiges“ (neu durch 4.59.0), langer Name im Knopf „neu anlegen“ abgeschnitten. Behoben in 4.60.0.
  - **Prüfrunde 43 (an 4.60.0): nicht sauber, Zählung bleibt bei 0.** Ein Fund: „Trizepsdrücken über Kopf“ als Schultern (neu durch 4.60.0). Ernährung/Körper und ganze App ohne nennenswerten Fund, der frische Prüfer nimmt ab. Behoben in 4.61.0. Belassen: Tagesstand mit drei Kommazielen bei großer Schrift 7 bis 34 px zu breit; Barcode im Feld bei 360 px um eine Ziffer zu lang (Wert vollständig).
  - **Prüfrunde 44 (an 4.61.0): nicht sauber, Zählung bleibt bei 0.** Ein Fund: „Beinbizeps“ als Bizeps (neu durch 4.61.0). Der frische Prüfer nimmt ab und hat zwei Wochen am Stück nachgerechnet. Behoben in 4.62.0, dazu graue Partials, Kalendermonat, Import-Fenster.
  - **Prüfrunde 45 (an 4.62.0): nicht sauber, Zählung bleibt bei 0.** Drei von vier Prüfern ohne Fund (sechs Wochen gelebt und nachgerechnet, 6.230 Speicher-Schritte, Backup wortgleich, T1 bis T55 bedient). Ein Fund: Zugeklappte Übung zeigte Partials und Drop-Stufen nicht, die der Haken speichert. Behoben in 4.63.0. Bewusst belassen: Wird ein Tag im Plan verlegt, fehlt der frei gewordene Wochentag in der Liste (Tage ohne Training sind von selbst Pause).
  - **Prüfrunde 46 (an 4.63.0): sauber.** Alle Prüfer ohne nennenswerten Fund. Sechs Kleinigkeiten in 5.0.0 behoben und nachgeprüft. Bewusst belassen: gleicher Übungsname lässt sich doppelt anlegen.
- [x] **Abnahme und Version 5.0.0** (29.12.2026): Update und Backup von 4.7.2 geprüft, offline, Breiten 320 bis 440, große Schrift, alle 9 Farbschemata, alle Tests grün. Vorher/Nachher-Bilder in `docs/umbau/bilder/`

## Rückmeldungen von Leon
- 28.12.2026: Der flache, bräunliche Look der „Strichliste“ (4.8 bis 4.15) wirkt billiger als 4.7.2. Nichts darf billig oder lieblos aussehen.
- 28.12.2026: Echtes OLED-Schwarz wie früher. Alles clean, ruhig und nicht kantig. Gewählt: alte Optik, neuer Aufbau.
- 28.12.2026: Arbeit darf auf mehrere Chats aufgeteilt werden, wenn die Aufgaben klar gegliedert sind.
- 28.12.2026: „Die App sieht nicht aus wie vorher. Farbverläufe und das ganze stilistische fehlen komplett.“
- 28.12.2026: Aufgaben nach Rollen auf eigene Chats aufteilen (Design, Bauen, Denken, Prüfen).
- 29.12.2026: **Neues Design (6.0.0, „Glut“)** mit freier Hand: stimmig, modern, Orange auf #000000. Die anderen Farben sind erst einmal nicht wichtig. Gym Tracker behält sein Aussehen und bleibt die Grundlage.
- 30.12.2026: **6.0.0 gefällt nicht, Gym Tracker „harmoniert perfekt“** (7.0.0): Kartenordnung und Ruhe von dort übernommen, eigener Stil in Stufen (Ring, Band, Stand-Kachel). Regeln in `docs/umbau/RICHTUNG.md`.
- 30.12.2026: **7.0.0 hat noch zu viel Text, alles übersichtlicher** (7.1.0). Regeln unter „Wenig Text“ in `docs/umbau/RICHTUNG.md`.
- 30.12.2026: **Alte Werte über den Sätzen raus, beide Timer genau wie in Gym Tracker** (7.2.0): Trainingszeit als Pille, Satz-Timer in der Satznummer.
- 30.12.2026: **Optisch ansprechend, symmetrisch, aufeinander abgestimmt** (geplant als 8.0.0): Recherche, Messung und Plan in `docs/umbau/DESIGN-PLAN.md`, weich und rund statt „blocky“. Von Leon freigegeben, gebaut im Chat „IRONLOG 12“.
- 30.12.2026: **Meldungen unten wegwischbar, 0,25 Portionen genau anzeigen** (8.1.1). Haupt-App ist jetzt `Walter-Schalter/Ironbloom`, hier bleibt der Teststand.
- 30.12.2026: **„Nach Updates suchen“ immer in den Einstellungen** (8.1.0).
- 30.12.2026: **„Gewohnt“ in Ernährung raus** (8.0.2), „Text“ statt „Schnell“ als Knopf (8.0.1).
- 29.12.2026: Nicht mehr so viel prüfen, etwas schneller, aber trotzdem genau. **Neue Regel statt „zwei saubere Runden hintereinander“:** Runde 46 ist die letzte große Runde. Funde werden mit Test behoben und nur an der geänderten Stelle nachgeprüft, danach Abnahme und 5.0.0.

## Fehler aus 4.7.2, die mitbehoben werden
1. Kalender zählt Pausentage als „offen“, nachgeholte Einheiten kennt er nicht (Bauplan 2.6).
2. Schnell-Eintrag mit mehreren Portionen verliert beim Ändern die Portionszahl.
3. Ohne erfasste Dauer schlägt das Feld 45 Minuten vor: Bestätigen speichert eine erfundene Zeit.
4. Ein Tipp auf kg/Pin deutet den ganzen Verlauf eines Geräts um.
5. Drop-Stufe und Timer-Zurücksetzen haben kein „Rückgängig“.
6. Recap einer sehr kurzen Einheit: 6 Sekunden, aber ≈ 81 kcal.
7. Zeitpunkt des Trainings geraten: verpasster Trainingstag wird mit Ruhetag-Ziel verglichen (prüfen, was richtig ist).
8. Hinweis nennt „Plan › Ernährungsziele“, der Reiter heißt „Ernährung“.

Erledigt mit 4.8.0: 1, 3, 4, 5. Mit 4.12.0: 6. Mit 4.9.0: 2 und 8 (Ziele liegen jetzt unter Ernährung).
Nr. 7 geprüft, bleibt: Ohne Training gilt rückblickend das Ruhetag-Ziel, weil auch weniger verbraucht wurde. Heute gilt der Plan. Steht so bei den Zielen.

## Streichungen (mit Grund)
- **Pausentag abhaken:** Pausentage zählen von selbst (Bauplan 2.6). Alte Haken bleiben lesbar.
- **PR-Animation und PR-Meldung:** verdeckten den nächsten Satz. Jetzt eine ruhige Zeile unter dem Satz und ein Pokal in der Liste.
- **Trainingstag-Chips:** ersetzt durch Tippen auf den Titel und die Namen in der Wochenleiste.
- **Wochenpfeile und Wochenüberschrift:** ersetzt durch Wischen und den Kalender (Tipp aufs Datum).
- **Recap-Banner:** ersetzt durch die Ergebniszeile mit „Teilen“.
- **Tagespfeile in der Ernährung:** ersetzt durch die 7-Tage-Leiste, Wischen und den Kalender.
- **Schalter Tracking/Übersicht:** Der Tag ist die Hauptseite, der Verlauf eine Seite dahinter.
- **Aufklappbare Kacheln:** Ringe und Balken zeigen den Stand direkt (Ringe sind seit 4.16.0 zurück). Alle Werte stehen nach einem Tipp in einer Tabelle.
- **Ernährungsziele unter Plan:** jetzt unter Ernährung › ⋯ › Tagesziele.
- **Statistik mit vier Unterbereichen, Wochenring:** ersetzt durch eine Hauptseite mit drei Antworten und Unterseiten dahinter.
- **Farbzonen der Figur samt Legende:** „viel Muskel / viel Fett“ aus dem Maßband war geraten.
- **Beschriftung an der Figur:** jetzt eine lesbare Liste daneben, jedes Maß mit eigenem Verlauf.
- **Mehrere Geräte in einem Diagramm:** Werte verschiedener Geräte sind nicht vergleichbar. Jetzt ein Gerät je Ansicht.
- **Getrennter Kalender und Verlauf:** zeigten dasselbe zweimal. Jetzt eine Seite.
- **Aufklappbare Check-in-Zeilen:** Antippen öffnet den Eintrag direkt zum Ändern.
- **Foto-Tipp im Check-in:** hatte mit dem Eintragen nichts zu tun.
- **Aufklappbare Plan-Tage und Übungen:** jetzt eigene Seiten, die Liste bleibt kurz.
- **Frage nach der Satzzahl beim Hinzufügen:** wird vorgeschlagen und lässt sich mit einem Tipp ändern.
- **Drei rote Löschzeilen:** liegen hinter „Daten löschen“.
- **Stile „Nebula Glow“ und „Telemetrie“:** ersetzt durch Hell und ein Bild ohne Hintergrund.
