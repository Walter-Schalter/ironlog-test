# Bauplan: IRONLOG Test mit freier Hand

Verbindlicher Auftrag von Leon (27.12.2026). Nur dieses Repo, `Gym-Tracker` wird nicht angefasst.
Sicherung der App davor: Branch `sicherung-4.7.2` (nie verändern).
„Mach weiter“ heißt: `FORTSCHRITT.md` lesen und beim ersten offenen Punkt weitermachen.

## 1. Der Auftrag

Leon will sehen, was Claude wirklich kann, wenn es freie Hand hat. In seinen Worten: „richtig auf die Kacke hauen“.
Aussehen, Aufbau, Bedienung, Funktionen und Berechnungen: alles darf neu gedacht werden. Mutig entscheiden, sauber ausführen.
Es muss nicht in einer Nacht fertig werden. Qualität geht vor Tempo und Limit.

## 2. Was fest ist

1. **Ernährung:** Alles aus dem heutigen Ernährungs-Tab muss weiter gehen. Aussehen, Ort und Weg dorthin dürfen sich ändern, die Funktionen nicht verschwinden.
   Eintragen, Suche, eigene Lebensmittel und Portionen, Schnell, Scan, Netto-Analyse, Vortag übernehmen, Import, Daily, Serie, Ziele samt Trainingstag-Ziel und Ziel-Historie, Übersicht mit Verlauf.
   Dazu Online-Suche (Open Food Facts), Einträge und Uhrzeit ändern, löschen, nochmal eintragen, „Danach heute“, Menge bis zum Ziel, freier Zeitraum, Tageswerte.
   Gewicht und geschätzter Tagesverbrauch stehen auch in der Ernährungs-Übersicht: Beides samt Check-ins muss deshalb bleiben.
   Die Aufzählung ist nicht vollständig. Es zählt, was 4.7.2 im Tab wirklich kann.
2. **Training:** Sätze mit Last und Wiederholungen abhaken, dazu Partials, Aufwärmsätze, Dropsätze, Geräte, kg/Pin, Einstell-Notiz, Körpergewicht mitrechnen, letzte Werte vorausgefüllt,
   Satz hinzufügen und löschen, Übung tauschen, spontane Übungen, vergangene Einheiten ändern.
   Ein Satz mit unveränderten Werten kostet heute einen Tipp. Mehr darf es nie werden.
3. **Übrige Funktionen:** freie Wahl. Zusammenlegen, umbauen, ersetzen oder streichen, wenn es die App besser macht. Jede Streichung mit Grund in `FORTSCHRITT.md`.
4. **Charakter:** minimalistisch und zielorientiert, nicht verspielt.
5. **Pause zwischen Sätzen:** nur klein in der Satznummer wie in Gym Tracker (seit 7.2.0, vorher neben der Trainingszeit). Kein Ton, keine Vibration, kein Countdown, keine Soll-Zeit, keine Warnung, keine Auswertung.
6. **Kalender:** „Offen“ sind nur verpasste Trainings. Pausentage zählen von selbst, nachgeholte Einheiten gelten als erledigt.
7. Der Spruch beim Skippen bleibt wörtlich.
8. **Daten sind heilig:** Speichernamen `IronlogTestDB` und `ironlogtest_`, Datenbank-Version 1, Backup-Format v10 einspielbar, neue Felder nur optional. Eingetragene Werte werden nie umgerechnet überschrieben.
9. Offline, ohne CDN, ohne Kosten, ohne Konto. Android zuerst, iPhone muss weiter gehen. Repo ist öffentlich: nur Demo-Daten.

**Abgelehnt, auch nicht in Abwandlung:** Gewichtsblock zum Ziehen, wachsender Stein, Plakat mit riesigen Zahlen, „Ziellinie“ (schwarz-weiß, Balken laufen auf eine Linie zu).
Leon fand diese Entwürfe viel schlechter als die jetzige App.

**Mag er an 4.7.2:** Satz-Tabelle zum Abhaken, Wochenleiste und Trainingstage oben, Karten und Aufteilung der Seiten, Auswahl aus 9 Farbschemata.
Das ist kein Verbot, etwas zu ändern. Wer es ersetzt, muss beweisen, dass der Ersatz im Bild und in der Bedienung klar besser ist. Sonst bleibt es.

Dieser Plan geht bei Gestaltung, Aufbau und Funktionsumfang den Regeln in `CLAUDE.md` vor, auch der Regel „Keine Funktion darf verloren gehen“. Die Regeln zu Daten, Backup, Offline, Build-Kennung, Zahlen-Eingabe, Tippflächen und Kontrast gelten weiter.

## 3. Was beim Rundgang durch 4.7.2 aufgefallen ist

Startpunkte, keine vollständige Liste. Selbst nachprüfen.

- Training: Der erste Satz beginnt erst nach etwa drei Vierteln des Bildschirms (412 × 915).
- Statistik › Fortschritt › Übungen: Bereich, Unterbereich, Übung, Gerät und Messwert liegen als Auswahlen übereinander, dazu der Zeitraum im Diagramm.
- Sätze pro Muskelgruppe stehen an drei Stellen: Übersicht, Wochenstand, Heatmap.
- Verlauf einzelner Einheiten: Kalender und Liste zeigen dasselbe auf zwei Wegen.
- „Schnell“ steht auf der Seite und noch einmal im Eintragen-Menü. Ziele liegen an drei Orten (Übersicht, Körper, Plan).
- Abgeschnitten: Gerätenamen im Training, Wochenauswahl im Wochenstand, Platzhalter der Lebensmittelsuche.
- Kalender: `calendarMonth` zählt jeden Tag ohne Eintrag als offen, `logic.test.mjs` erwartet das (siehe Punkt 2.6).
- Recap einer sehr kurzen Einheit: 6 Sekunden Dauer, aber ≈ 81 kcal.
- Stil: Verläufe Gelb–Orange–Pink, Leuchten, Karten in Karten, Pillenformen, Ringe, Symbol-Kacheln, kleine Großbuchstaben-Überschriften.

## 4. Arbeitsweise

Es läuft durch, ohne Rückfragen. Der Kreislauf für jeden Bereich:

1. **Ansehen:** App mit Demo-Daten öffnen, Screenshots machen und jedes Bild wirklich anschauen, auch Dialoge, Leerzustände, Fehler und Tastatur offen.
2. **Nachdenken:** Was will Leon hier in diesem Moment tun? Was stört, was fehlt, was ist überflüssig? Eigene Ideen aufschreiben und die beste nehmen, nicht die erste.
3. **Bauen.**
4. **Vergleichen:** Neu und 4.7.2 nebeneinander legen. Ist neu nicht klar besser, wird es überarbeitet oder verworfen.
5. **Benutzen:** Den Weg selbst durchspielen und Tipps zählen.
6. **Sichern:** passende Tests grün, `FORTSCHRITT.md` aktualisieren, Commit, Push auf `main`. Dort liegt immer eine benutzbare App.
   Tests nur ändern, wenn sich das gewollte Verhalten ändert, nie um einen Fehler zu verstecken.

**Agenten**
- Unteragenten nutzen, sobald sich Arbeit sinnvoll teilen lässt. Meist 1 bis 5, nie mehr als 10 je Etappe. Kleines allein.
- Einfache Arbeit (Rundgänge, Fotos, Tests schreiben, Dateien aufteilen, Listen) an günstigere Modelle.
- Gestaltung, Bediengefühl, Zusammenführen und Endprüfung macht der Hauptagent selbst.
- Nie zwei Agenten an derselben Datei. `js/app.js` hat rund 13.500 Zeilen: zuerst ohne Verhaltensänderung nach Bereichen aufteilen.
- Prüfer sind frisch: Sie bekommen Abschnitt 2 und die Bilder, aber nicht, was schon versucht wurde.

**Limit und lange Laufzeit**
- Stand so sichern, dass jederzeit ein neuer Chat weitermachen kann.
- Nach einem Limit von selbst weitermachen, wenn das technisch geht. Wird der Chat zu lang, neuen Chat starten, Stand übergeben und im alten aufhören. Nie zwei Chats gleichzeitig an diesem Repo.

## 5. Etappen

**0. Bestandsaufnahme.** Alle Tests laufen lassen. Rundgang-Skript schreiben, das jede Seite und jeden Dialog fotografiert und später wiederverwendet wird.
`docs/umbau/FUNKTIONEN.md`: jede Funktion mit Urteil und neuem Ort. Alles aus 2.1 und 2.2 ist dort als „Pflicht“ markiert.

**1. Eigene Richtung finden.** Drei wirklich verschiedene Richtungen für den Trainingsbildschirm als echte, bedienbare Ansicht bauen, dazu je den Ernährungsbildschirm. Nicht auf `main`, sondern zur Sicherung auf dem Branch `entwuerfe`.
Mit 4.7.2 vergleichen, einen frischen Prüfer dazu befragen, dann selbst eine wählen, verbessern oder mischen. Kurz festhalten: Farben, Schrift, Formen, Abstände, Bewegung.
Ist keine klar besser als 4.7.2, neue Runde statt Kompromiss.

**2. Training.** Vorher `js/app.js` aufteilen (siehe Agenten). Dann komplett, mit allen Dialogen und der Pausenzeit. Der Test, der Pausen-Timer sperrt, prüft danach die Regeln aus 2.5.

**3. Ernährung.** Alle Pflichtfunktionen, weniger Tipps für das, was täglich passiert.

**4. Auswertung und Körper.** Welche Fragen soll die Auswertung beantworten? Danach aufbauen, nicht nach den heutigen Reitern.

**5. Plan, Daten, Rest.** Alle übrigen Seiten, Meldungen, Begrüßung, Leerzustände, Symbole.

**6. Berechnungen.** Jede Rechnung prüfen: 1RM, Bestwerte, Volumen, Wochenvergleich, Muskelgruppen, Trainingsverbrauch, Tagesverbrauch, Gewichtstrend, Prognose, Körperfett, Ziele.
Mit Beispielen von Hand nachrechnen, Randfälle testen, bei Formeln die Fachquelle nachlesen. Bessere Rechnung einbauen, wenn sie belegbar besser ist.
Jede Änderung mit alt, neu, Grund und Quelle in `docs/umbau/RECHNUNGEN.md`. Unsichere Werte in der App als Schätzung zeigen, nie genauer tun, als die Daten hergeben.

**7. Eigene Ideen.** Was würde Leon beim Training oder Essen wirklich helfen? Ideen sammeln, streng aussortieren, wenige bauen und die richtig gut. Nichts, was nur neu ist.

**8. Runden bis es sitzt.** Ganze App wie ein neuer Nutzer durchgehen: eine Trainingswoche mit Skip, Krank, Nachholen, Essen, Wiegen, Backup und Wiederherstellen.
Frischen Prüfer die drei schwächsten Stellen nennen lassen, beheben, wieder von vorn. Fertig ist es, wenn zwei Runden hintereinander nichts Nennenswertes mehr bringen. (Von Leon am 29.12.2026 geändert: Runde 46 ist die letzte große, danach werden nur noch geänderte Stellen nachgeprüft.)

**Abnahme und Version 5.0.0**
- Alle Pflichtfunktionen aus `FUNKTIONEN.md` in der laufenden App nachgeprüft.
- Backup aus 4.7.2 eingespielt: Eingetragene Werte sind gleich, abweichende Auswertungen stehen in `RECHNUNGEN.md`.
- Offline-Start und Update von 4.7.2 geprüft. Breiten 320, 390, 412, 440, große Schrift, alle Farbschemata, lange Namen.
- Alle Tests grün, GitHub grün, Live-Seite geprüft.

## 6. Für Leon

`MORGEN-LESEN.md`, höchstens eine Handy-Seite, einfache Sprache, bei jeder Pause und am Ende aktuell:
was neu ist mit Link, was weggefallen ist und warum, welche Fehler und Rechnungen geändert wurden, was er testen soll, was nicht geprüft werden konnte, was als Nächstes kommt.
Dazu Bilder vorher und nachher in `docs/umbau/bilder/`. Rückmeldung von ihm geht immer vor.
Am Ende `CLAUDE.md` an den neuen Aufbau anpassen und kurz halten.
