# Nachtplan: Umbau von IRONLOG Test zur „Ziellinie“

Verbindlicher Auftrag von Leon (27.12.2026). Nur dieses Repo. `Gym-Tracker` wird nicht angefasst.
„Mach weiter“ heißt: `FORTSCHRITT.md` lesen und beim ersten offenen Punkt weitermachen.
Sicherung des Stands davor: Branch `sicherung-4.7.2` (nie verändern).

## 1. Was Leon will (fest)

- Eine App, die er so noch nie gesehen hat. Der heutige Look wirkt auf ihn „wie jede andere KI-Seite“.
- **Minimalistisch und zielorientiert, nicht spielerisch.** Abgelehnt hat er: Gewichtsblock zum Ziehen, wachsender Stein als Fortschrittsbild, Plakat mit riesigen Zahlen in lauten Farben.
- Alle Funktionen bleiben. Ausnahme: Was doppelt ist, keinen Sinn oder keinen Nutzen hat, darf weg. Das entscheidest du und listest es ihm auf.
- Jedes Menü und Untermenü wird mit Screenshots angesehen, nicht nur im Code.
- Fehler suchen, auch in Berechnungen. Weniger Klicks. Neues nur, wenn es ihm beim Training oder Essen wirklich hilft.
- **Pause zwischen Sätzen:** nur eine blasse Zeit neben der Trainingszeit. Man sieht sie nur, wenn man danach schaut.
  Kein Ton, keine Vibration, kein Countdown, keine Soll-Zeit, keine Warnfarbe, kein Hinweis „zu lang“ oder „zu kurz“, keine Auswertung.
- Er programmiert nicht und schläft. Keine Rückfragen. Kosten darf nichts.

## 2. Die Idee: eine Linie

Jeder Bereich beantwortet eine Frage: **Wo stehe ich im Vergleich zum Ziel?** Dafür gibt es ein einziges Zeichen, die Ziellinie.
Eine senkrechte Linie steht in Training, Essen und Verlauf an **derselben Stelle** des Bildschirms. Balken laufen auf sie zu.
Was darüber hinausgeht, ist farbig. Sonst ist nichts farbig.

| Bereich | Bedeutung der Linie |
|---|---|
| Training | Leistung derselben Übung beim letzten Mal |
| Essen | Tagesziel |
| Verlauf | Vergleichswert (Woche davor, Ø 4 Wochen oder gewählte KW) |
| Körper | Zielgewicht |

Entwürfe: `docs/nachtumbau/1-training.jpg`, `2-essen.jpg`, `3-verlauf.jpg`. Sie zeigen Idee, Ruhe und Größen, sie sind keine Pixelvorlage.
Wo die echte App mehr zeigen muss, zählt das Prinzip.

**Ehrlich bleiben:**
- Über der Linie ist nicht immer gut. Bei Kalorien und Fett heißt es nur „über dem Ziel“, ohne Lob und ohne Tadel.
- Ohne Vergleichswert gibt es keine Linie und keinen Prozentwert, sondern den Text „erstes Mal“ oder „noch kein Ziel“.
- Pins verschiedener Geräte, Pin gegen kg und alte gegen neue Körpergewicht-Sätze werden nie miteinander verglichen (vorhandene Logik nutzen).
- Krank, Skip und Pausentag sind neutral und nie ein Rückschritt.

## 3. Gestaltung

- **Farben:** Schwarz, Weiß, zwei Graustufen und eine Signalfarbe. Die Signalfarbe steht nur für die Linie und alles jenseits davon. Rot nur beim Löschen und bei echten Fehlern.
- **Farbschemata:** aus 9 werden „Dunkel“, „Hell“ und „Automatisch“, dazu eine wählbare Signalfarbe (Start in der Test-App: Blau `#7ab8ff`, weitere ruhige Töne nach eigenem Urteil). Alte gespeicherte Werte sinnvoll zuordnen, nie eine kaputte Ansicht.
- **Schrift:** Archivo (variabel, Lizenz OFL, npm `@fontsource-variable/archivo`), als **lokale Datei** samt Lizenztext, in `sw.js` → `ASSETS`, mit Systemschrift als Rückfall. Tabellenziffern. Zahlen in Eingaben müssen bei Komma und vier Stellen passen.
- **Struktur durch Abstand und Schriftgröße.** Verboten sind: Karten in Karten, Verläufe, Leuchten, Schatten als Deko, runde Pillen-Knöpfe, Fortschrittsringe, Symbol-Kacheln, kleine Überschriften in Großbuchstaben, mit Punkten verkettete Infozeilen, große Leer-Symbole, Sprüche.
- **Symbole** nur, wo ein Wort nicht passt. Jedes hat einen lesbaren Namen für Vorleseprogramme.
- **Hauptaktion** ist ein Balken über die volle Breite unten in Daumenhöhe, höchstens einer je Seite.
- **Bewegung** nur als Antwort auf eine Handlung, höchstens 250 ms. Beim Abhaken läuft der Balken zur Linie. „Bewegung reduzieren“ wird beachtet.
- **Texte:** kurz, normal, Deutsch. Knöpfe sagen, was passiert.

## 4. Aufbau der App

Vier Bereiche statt fünf: **Training, Essen, Verlauf, Plan**. „Daten“ (Backup, Wiederherstellen, Import, Farben, Speicher, Zurücksetzen) wird „Einstellungen“ im Plan.
Die Erinnerung an ein fehlendes Backup muss trotzdem sichtbar bleiben, aber ruhig.

**Training**
- Heute sind vor der ersten Übung fast 450 von 915 Pixeln belegt (Wochenleiste, Tageswahl, Kopfkarte). Künftig steht der aktuelle Satz oben.
- Oben: Trainingstag, blasse Pausenzeit, Trainingszeit. Tag oder Datum wechselt man durch Tippen auf den Namen.
- Aktueller Satz groß: Gewicht und Wiederholungen, vorausgefüllt und direkt bearbeitbar, dazu Gerät und Einstell-Notiz. „Satz fertig“ hakt ab und springt weiter.
- Darunter alle Übungen des Tages mit Balken zur Linie. Antippen macht eine Übung zur aktuellen, freie Reihenfolge bleibt möglich.
- **Vorschlag für heute:** Die Vorgabe darf einen kleinen Schritt über dem letzten Mal liegen, wenn die letzten Einheiten das hergeben. Immer als Vorschlag erkennbar, mit dem letzten Wert daneben, nie automatisch gespeichert. Regel einfach halten und testen. Im Zweifel den letzten Wert zeigen.
- Aufwärmsätze, Teilwiederholungen, Notizen, Körpergewicht mitrechnen, Einheit kg/Pin, Satz löschen, Übung tauschen und spontane Übungen bleiben erreichbar.

**Essen:** oben, was noch fehlt, dann die Werte an der Linie, dann die Einträge des Tages. Eintragen, Schnell, Scannen, Import, Daily und Serie bleiben.

**Verlauf:** ein Satz mit der wichtigsten Aussage (nur wenn die Daten sie tragen), darunter Wochen an der Linie, darunter Übungen, Körper, Kalender und Einheiten. Höchstens zwei Ebenen Navigation. Heute sind es im Fortschritt vier Auswahlleisten übereinander.

**Plan:** Trainingstage, Übungen und Geräte, Ziele, Einstellungen.

**Heatmap, Figur und Recap** bleiben, im ruhigen Stil. Feier-Animationen bei Bestwerten werden durch das Überschreiten der Linie ersetzt.

## 5. Ablauf

Nach jeder Phase: passende Tests grün, `FORTSCHRITT.md` aktualisiert, Commit, Push auf `main`. Auf `main` liegt immer eine benutzbare App.
Halbe Umbauten bleiben lokal oder auf einem Branch. Die Versionsnummer steigt bei jedem Push, der die App ändert.

**Phase 0: Bestandsaufnahme (nichts umbauen)**
1. Alle Tests einmal laufen lassen, damit der Ausgangsstand klar ist.
2. Skript für einen Rundgang schreiben: Demo-Daten laden und **jede** Seite, jedes Untermenü, jeden Dialog und jeden Leerzustand fotografieren (412 × 915). `js/app.js` hat 27 Dialog-Aufrufe und gut 100 Aktionen.
3. `docs/nachtumbau/FUNKTIONEN.md`: jede Funktion, heutiger Ort, Urteil (bleibt, zusammenlegen, weg) mit Grund, neuer Ort. Diese Liste ist die Prüfliste für die ganze Nacht.
4. Fehlerliste aus Bildern, Code und Berechnungen. Erst nachstellen, dann aufnehmen.
5. Für vier Wege die Klicks zählen: Satz abhaken, Gewicht ändern, Mahlzeit eintragen, letzte Woche ansehen.

**Phase 1: Fehler und Fundament**
1. Bestätigte Fehler beheben, je mit einem Test, der ohne die Korrektur fehlschlägt.
2. `js/app.js` (13.500 Zeilen) ohne Verhaltensänderung in Dateien je Bereich teilen, damit später parallel gearbeitet werden kann. Alle Tests müssen danach unverändert grün sein. Klappt das nach zwei Anläufen nicht sauber, bleibt die Datei ganz und die Bereiche werden nacheinander gebaut.
3. Pausenzeit: Zeitpunkt des letzten abgehakten Satzes nur im laufenden Entwurf merken, überlebt Neuladen, landet weder im Verlauf noch im Backup. Der Test, der Pausen-Timer sperrt, wird ersetzt: Er prüft künftig, dass es weder Ton, Vibration, Countdown, Meldung noch Soll-Zeit gibt.

**Phase 2: Die Linie und das Training**
1. Neues Stylesheet-Fundament und ein gemeinsamer Baustein für Balken und Linie. Alte Stile entfernen statt überdecken.
2. Training komplett neu, samt aller zugehörigen Dialoge.
3. **Prüftor Gestaltung:** Ein frischer Unteragent sieht nur Abschnitt 1 bis 3 und die Screenshots. Er beantwortet: Ist das minimalistisch? Zielorientiert? Irgendwo verspielt? Könnte das jede andere App sein? Er nennt die drei schwächsten Stellen. Diese verbessern, erst dann weiter.

**Phase 3: Essen, Verlauf, Plan und Einstellungen**
Bei geteilten Dateien parallel mit höchstens 4 Unteragenten, je eigene Dateien, nie zwei an derselben. Gestaltung und Zusammenführen machst du selbst.

**Phase 4: Alles aus einem Guss**
1. Alle Dialoge, Leerzustände, Meldungen, Fehlerseiten, Startbild und erste Begrüßung.
2. Hell, Dunkel und mehrere Signalfarben. Breiten 320, 390, 412, 440. Große Schrift. Lange Übungsnamen. Tastatur offen.
3. Rundgang wiederholen und **jedes Bild einzeln ansehen**. Alles, was abgeschnitten, überlappend, leer oder noch im alten Look ist, beheben.

**Phase 5: Abnahme**
1. `FUNKTIONEN.md` Punkt für Punkt in der laufenden App nachprüfen.
2. Eine ganze Trainingswoche durchspielen: Training, Skip, Krank, Nachholen, Essen, Wiegen, Backup erstellen, zurücksetzen, Backup einspielen.
3. Ein Backup aus 4.7.2 einspielen: Alle Zahlen im Verlauf müssen gleich bleiben.
4. Offline-Start und Update von 4.7.2 auf die neue Version prüfen.
5. Alle Tests, dazu eine letzte Prüfung durch einen frischen Unteragenten. Echte Funde beheben, höchstens zwei Runden.
6. Version **5.0.0** veröffentlichen, warten bis GitHub grün ist, und die Live-Seite prüfen.

## 6. Leitplanken

- Speichernamen `IronlogTestDB` und `ironlogtest_`, Datenbank-Version 1 und Backup-Format v10 bleiben. Neue Felder nur optional.
- Die übrigen Regeln in `CLAUDE.md` gelten weiter. Tests nur ändern, wenn sich das gewollte Verhalten ändert, nie um einen Fehler zu verstecken.
- Name „IRONLOG Test“ und das orange Symbol mit Schraubenschlüssel bleiben.
- Repo ist öffentlich: keine persönlichen Daten in Bildern, Texten oder Commits, nur Demo-Daten.
- Keine Funktion erfinden, nur um etwas Neues zu haben. Im Zweifel weglassen.
- Wird es knapp mit dem Limit: lieber Training und Essen fertig und gut als alles halb. Reihenfolge der Phasen einhalten und den Stand gepusht hinterlassen.

## 7. Was Leon morgens vorfindet

`MORGEN-LESEN.md`, höchstens eine Handy-Seite, einfach geschrieben:
1. Was ist neu, mit Link zur App.
2. Was ist weggefallen und warum.
3. Welche Fehler wurden gefunden und behoben.
4. Klicks vorher und nachher.
5. Was soll er am Handy testen, was konnte nicht geprüft werden.

Dazu 6 Bilder in `docs/nachtumbau/ergebnis/`. `CLAUDE.md` an den neuen Aufbau anpassen und kurz halten.
