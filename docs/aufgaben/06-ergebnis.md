# 06 · Prüfen: Ergebnis (Runde 1)

Stand 4.30.0 (Commit `9e29e52`), 28.12.2026. Alles in der laufenden App in Chromium mit Demo-Daten bedient, Uhr auf 14.12.2026.

**Kurz:** Alle 180 Pflichtfunktionen bedient. 164 gehen, 13 anders als beschrieben, 1 geht zum Teil nicht (K10), 2 nur nachgestellt (D41, A15). Kein Datenverlust, keine falsche Zahl, keine Skriptfehler im normalen Betrieb.

## Funde: nennenswert

| Fund | Was passiert | Nachstellen | Gehört |
| --- | --- | --- | --- |
| K10 | Bei Maßen fehlt der Live-Unterschied zum letzten Wert (beim Gewicht da; 4.7.2 zeigte z. B. „+1,3 cm“) | Körper › Maße, bei Hals 40 tippen | Design (`js/view-body-sheets.js`: Maßfelder ohne `data-delta`) |
| U6 | Säulen über dem Ziel sind nicht mehr markiert | Ernährung › Verlauf › 7 Tage: Mi 2.850 bei Ziel 2.350 sieht wie die anderen aus | Design (`css/ernaehrung.css`: Regel `.nbar.is-over` fehlt) |
| N14 | Netto-Marke fehlt in der Tagesliste (in der Suche da) | 13.12., „Chili con Carne“ | Design (`js/view-nutrition.js`, `entryRow`) |
| V2 | Monats-Quote fehlt, Trainings/offen/geskippt/krank sind da | Fortschritt › Einheiten, unter dem Monat | Design (`js/view-history.js`), falls nicht bewusst weggelassen |
| D42 | UPC-E wird von der Ersatz-Erkennung nie erkannt (iPhone und Browser ohne eigene Erkennung). War in 4.7.2 schon so, Nummer tippen geht | Kamerabild mit UPC-E | Bauen (`vendor/zxing-browser.min.js`) |

## Funde: Kleinigkeiten

- T46: „Tag ohne Sätze abhaken“ gibt es nicht mehr, dafür Skip und Krank.
- D19: Bei 0 kcal fehlt der Hinweis „enthält keine Kalorien“.
- D21: Nach „Eintragen“ kein Rückgängig, obwohl `FUNKTIONEN.md` es zusagt.
- D38: Ab der 13. Portion wird ohne Meldung verworfen (wie 4.7.2).
- D57: Abstand bis 90 statt 30 Tage.
- N1: Anzahl Einträge steht nicht mehr im Kopf.
- U1: Körper-Karte im Verlauf ohne Ruhetag-Verbrauch und Grundlage.
- K7: Von Hand getipptes Zukunftsdatum bleibt stehen (gespeichert wird laut Code unter heute).
- K9: „links/rechts getrennt“ richtet sich nach irgendeinem früheren Check-in (wie 4.7.2).
- K14: Check-in-Liste zeigt 40 auf einmal statt in 20er-Schritten.
- B8: Stehen die Ernährungs-Listen leer im Backup, wird ersetzt (wie 4.7.2, dort nur im Code verglichen).
- A10: Nach dem automatischen Neuladen im zweiten Fenster landet man auf Training.
- Tippflächen unter 44 px: Datumszeile im Kopf nur 19 px hoch (einziger Weg zum Kalender im Training), Satznummer 34 px breit (bei 320 px 26), Wochentage bei 320 px 36 px breit.

## Belastung

Breiten 320, 390, 412, 440 px in Graphit, Papier und große Schrift (22 px Grundschrift): nie Querscrollen, nichts ragt aus dem Bild. Leere App bei allen vier Breiten ohne Fehler. Zwei Jahre Daten (414 Einheiten, 7.035 Ess-Einträge): Start 151 ms, Reiterwechsel um 50 ms, Verlauf „Alle“ 64 ms. Lange Namen (320 und 412 px): alles bedienbar. Kontraste in allen 9 Farbschemata deckt der grüne Browser-Test ab.

Kleinigkeiten dabei:
- 320 px oder große Schrift: Vorschlags-Chips in der Ernährung schneiden ab, die kcal sind dann nicht zu sehen; Untertitel „Letzte vier Wochen gegen die vier davor“ abgeschnitten.
- Leere App, 320 px: „kein Ziel festgel…“.
- Sehr langer Tagesname: Der Satz-Ring im Kopf verschwindet (320 px, und 412 px mit großer Schrift); in der Wochenleiste stehen nur die ersten Buchstaben.
- Zwei Jahre, Verlauf „Alle“: Achse zeigt Kalenderwochen ohne Jahr.

## Update wie auf dem Handy

`tests/werkzeug/abnahme.mjs`: 4.7.2 → 4.30.0 mit Hinweis, Einheiten, Plan, Übungen und Ernährung unverändert, Offline-Start, Backup aus 4.7.2 identisch eingespielt (einziger Unterschied `appVersion`, gewollt). `npm run test:e2e`: 86/86 grün.

## Nicht geprüft

Echtes Handy (Android, Samsung Internet, iPhone), echte Kamera mit Licht/Zoom/Makro, eingebaute Android-Barcode-Erkennung, echtes Open Food Facts, echtes Teilen-Menü und Android-Hülle, echte Zurück-Geste, echte Bildschirmtastatur und Safe Areas, Haptik. Große Schrift nur über die Grundschriftgröße des Browsers nachgestellt. T17 (spätere Werte, wenn es keine früheren gibt) und T40 (Suche erst ab 13 Übungen) nicht eigens probiert.

## Alle Funktionen

| Nr. | Funktion | Ergebnis | Wie geprüft (gesehen) |
| --- | --- | --- | --- |
| T7 | Entwurf je Datum und Tag | geht | Zwei Tage (Push, Pull) ausgefüllt, gewechselt, neu geladen: Werte da; unberührte Ansicht steht in keinem Entwurf |
| T11 | Speicher-Warnung | geht | Ohne IndexedDB beim ersten Start: Hinweis „Ersatzspeicher“; ohne beide Speicher: „Speichern ist gerade nicht möglich“. Fiel die Datenbank nach früherer Nutzung aus: Startfehler mit „Neu laden“ |
| T15 | Skip/Krank-Karte | geht | Skip und Krank gesetzt, neu geladen, Karte da; „Doch trainiert“ entfernt mit Rückgängig |
| T17 | Letzte Werte vorausgefüllt | geht | 30.10. geöffnet: graue Werte vom 26.10. (nichts aus der Zukunft). Spätere Werte als Notnagel nicht eigens probiert |
| T18 | Zeile „Zuletzt“ | geht | Offene Übung zeigt 11.12. und 07.12. mit Sätzen |
| T19 | Satz abhaken | geht | Ein Tipp übernimmt graue Werte; „abc“: Wackeln, Feld markiert, Meldung |
| T20 | Haken entfernen | geht | Haken weg: übernommene Werte wieder grau; geänderte Werte bleiben |
| T21 | Last und Wdh. eingeben | geht | „7,5“ angenommen; Antippen markiert alles; unlesbare Eingabe nimmt beim Verlassen den Haken weg |
| T22 | Tastatur-Ablauf | geht | Enter Gewicht springt zu Wdh.; Enter in Wdh. hakt nur getippte Zeile ab |
| T23 | Partials | geht | +1 bis +5, dann +0; grauer Wert wird beim ersten Tipp übernommen |
| T24 | Satzart | geht | Satz auf W und D umgestellt |
| T25 | Nach unten kopieren | geht | Kopiert auch Dropsatz, überschreibt und enthakt, hängt am Ende an; mit Rückgängig |
| T26 | Satz hinzufügen | geht | Nach Entfernen des Dropsatzes legt „Satz“ wieder einen Dropsatz mit einer Stufe an |
| T27 | Satz entfernen | geht | Entfernt und per Rückgängig zurück |
| T28 | Drop-Stufen | geht | Stufe hinzu und weg, jetzt mit Rückgängig (Werte kommen zurück) |
| T29 | Gerät wählen | geht | Gerät gewechselt: Zeilen neu aufgebaut, andere Einheit und Notiz; zurück: graue Werte wieder da |
| T30 | kg/Pin umschalten | geht | Pin auf kg mit Rückfrage, in der Datenbank geändert, Zahlen bleiben, Rückgängig |
| T31 | Einstell-Notiz | geht | Notiz ansehen, anlegen, ändern; 130 Zeichen getippt, 120 gespeichert |
| T32 | Körpergewicht mitrechnen | geht | Dips: 81,9 kg Basis, −10 ergibt 71,9 und 2,5 ergibt 84,4 zusammen |
| T33 | Basis anpassen | geht | „Anpassen“ öffnet Gerät bearbeiten; ohne Gewicht öffnet „Eintragen“ das Gewichtsfenster |
| T34 | Vorwerte übernehmen | geht | Alle Sätze gefüllt; bei Getipptem Rückgängig, holt 99 zurück. Ohne Vorwerte fehlt der Menüpunkt |
| T35 | Übung tauschen | geht | Schulterdrücken gegen Latzug getauscht, Rückfrage bei Eingaben, Plan unverändert. Aufwärmsatz entfällt, Zielsätze bleiben |
| T36 | Übung/Gerät aus der Karte bearbeiten | geht | Übung bearbeiten, Gerät bearbeiten, neues Gerät (sofort gewählt) |
| T39 | Spontane Übung | geht | Neue Übung aus der Suche angelegt, 2 Sätze, Plan unverändert |
| T40 | Übungs-Auswahl | geht | Gruppen, Gerätezahl, Suche (21 Übungen), aktuelle markiert, ohne Treffer „neu anlegen“. Grenze „ab 13“ nicht probiert |
| T43 | Trainingszeit starten | geht | Erster abgehakter Satz startet; alle Haken weg setzt zurück; nächster Haken startet neu |
| T44 | Timer-Menü | geht | Anhalten, Weiter, 45 Minuten eingetragen, Zurücksetzen mit Rückgängig; nach 4 Stunden steht 3:30:00 |
| T46 | Abschließen | anders | „Training abschließen“ und „Speichern“ mit Meldung Sätze und Dauer. „Tag ohne Sätze abhaken“ gibt es nicht mehr, dafür Skip und Krank |
| T47 | Unvollständige Zeilen | geht | „Zurück und ergänzen“ springt ins Feld; „Ohne diese Zeile“ speichert |
| T48 | Nicht abgehakte Sätze | geht | Drei Wege da; „Zurück“ speichert nichts; „Nur den abgehakten“ speichert 1 Satz; „Alle Sätze speichern“ ergänzt die fehlende Zahl aus Grau (12 × 8) |
| T50 | Skip oder Krank | geht | Skip mit einem Tipp und Spruch wörtlich wie 4.7.2; Krank daneben |
| T52 | Gespeicherte Einheit ändern | geht | Gespeicherte Einheit geändert (10 auf 13) und gespeichert, Anzahl Einheiten gleich |
| T55 | Planänderung während Training | geht | Hammer Curls im Plan ergänzt: im angefangenen Training angehängt, Eingaben bleiben |
| S10 | Wochenplan-Abgleich | geht | Gesehen: erledigt, nachgeholt, vorgezogen, nachholbar, offen, Geskippt, Krank, Extra |
| V2 | Monats-Zahlen | anders | Trainings, offen, geskippt, krank stimmen mit der Datenbank (November 13, 1, 1, 2). Die Quote fehlt |
| V3 | Tageszellen | geht | Kürzel, Zeichen für trainiert, nachgeholt, offen, Skip, krank, Legende. Ein ⓘ habe ich nicht gefunden |
| V4 | Offen-Regel | anders | Gewollt (Bauplan 2.6): offen ist nur ein verpasstes Training (24.11.), Pausentage nicht |
| V5 | Tag antippen | geht | Tag angetippt, Einheit gelöscht (54 auf 53), Rückgängig (54) |
| V6 | Pausentag nachtragen | anders | Gewollt (Bauplan 2.6): Pausentage zählen von selbst; leerer Tag bietet Nachtragen an |
| V12 | Bearbeiten/Öffnen | geht | „Bearbeiten“ öffnet die Einheit; Tageswechsel mit Änderung fragt Speichern/Verwerfen/Zurück |
| K1 | Gewicht-Kachel | geht | 80,9 kg, „−0,2 kg seit zuletzt“ (81,1 → 80,9 stimmt), „Gewogen heute“, Zielzeile mit Balken, „noch 0,9 kg“, „ca. 5 Wochen“; Tipp öffnet Gewichtsziele |
| K2 | Trendgewicht | geht | Trend 81,0 kg, −0,2 kg/Woche, Diagramm 8 Wochen / 6 Monate / Alles umgeschaltet; unter 5 Werten „Schnitt 7 Tage“ + „Trend ab 5 Werten“ |
| K3 | Geschätzter Tagesverbrauch | geht | 2.680 kcal, Ruhe 2.560, Training 2.800 (nachgerechnet), „26 Tage, 14 Trainings“, Bilanz 250 kcal im Fenster (2.428 − 2.680 passt); bei wenig Essen „Untergrenze aus Körperdaten“ |
| K4 | Verbrauch: Datenregeln | geht | leere App: 2 Wiegungen / 6 Tage Abstand / 6 Ess-Tage → Begründung statt Zahl; 7 Tage → Zahl; Tage mit 800 kcal zählen nicht; nur Größe+Geschlecht+Gewicht → Startwert 2.140 |
| K5 | Größe und Geschlecht | geht | 119 und 250 abgelehnt; 190/weiblich gespeichert, nach Neuladen da |
| K6 | So wird gerechnet | geht | Dialog mit Grundumsatz 1.790 kcal, Körperfett 19 %, Spanne 2.600–2.800 |
| K7 | Neuer Check-in | geht | leer, 24,9, 400,1, „abc“ abgelehnt; 25 angenommen; Datum max = heute; Notiz auf 80 gekürzt; nur Maße speicherbar |
| K8 | Maße | geht | alle Felder entspannt/angespannt; 9,9 / 300,1 / Text abgelehnt, 10 und 300 angenommen |
| K9 | Links/rechts getrennt | geht | Schalter blendet Arm/Bein-Felder um, Werte bleiben. Voreinstellung richtet sich (wie 4.7.2) nach irgendeinem früheren getrennten Check-in, nicht nur dem letzten |
| K10 | Eingabehilfe | geht nicht (Teil) | „davor“-Wert und Platzhalter da, Differenz live NUR beim Gewicht. Bei Maßen erscheint beim Tippen kein Unterschied (4.7.2 zeigt z. B. „+1,3 cm“, in beiden Apps im Browser verglichen) |
| K11 | Gleicher Tag | geht | Hinweis „Für diesen Tag steht schon 80,9 kg da“, danach ein Check-in mit neuem Wert, Maße bleiben |
| K12 | Check-in bearbeiten und löschen | geht | Wert geändert; gelöscht ohne Rückfrage, „Rückgängig“ holt ihn zurück (43→42→43); Datum auf belegten Tag zeigt Zusammenführ-Hinweis; Schließen ohne Speichern → „Weiter eintragen“ |
| K13 | Aktuelle Maße | geht | Liste mit Veränderungen; Tipp auf Taille/Oberarm/Hals zeigt Diagramm und Tabelle |
| K14 | Check-in-Liste | anders | Unterseite „Check-ins, 43 Einträge“, 40 auf einmal, „3 ältere zeigen“ (statt 20er-Schritte); einzelne öffnen geht |
| K18 | Gewichtsziel | geht | gleich aktuell und 0,03 kg Abstand abgelehnt, 24 abgelehnt; gleiche Richtung behält Start 84,6, Richtungswechsel setzt neuen; Löschen fragt nach, Abbrechen und Rückgängig gehen |
| K19 | Zwischenziele | geht | 85/78/77 („zwischen Start und Ziel“), 80/82,5 („gibt es schon“) abgelehnt; anlegen, ändern, löschen, Rückgängig |
| K20 | Ziel-Prognose | geht | eigene Datenreihen: zu wenige Werte, ab 10 Tagen, ok („ca. 13–24 Wochen, Mitte April 2027“), Stillstand, falsche Richtung, erreicht, Tempo reicht nicht |
| N1 | Kopf | anders | „Heute“-Knopf und Verlauf-Symbol gehen. Die Anzahl Einträge („10 Einträge“) steht nicht mehr im Kopf, dort steht Datum und „Trainingstag“ |
| N2 | Ladefehler | geht | Lesefehler erzwungen: Meldung + „Erneut versuchen“, danach Tag wieder da |
| N3 | Datum blättern | geht | Tag angetippt, zurückgewischt (13.12. → 6.12.), vorwärts an heute gesperrt |
| N4 | Datum wählen | geht | Kalender: Zukunft und Folgemonat gesperrt; 2027-01-05 erzwungen → heute; 2.11. öffnet |
| N5 | Mahlzeiten-Serie | geht | Flamme 12, Meldung „12 Tage in Folge eingetragen. Bestwert: 23 Tage.“ (andere zwei Meldungstexte nicht ausgelöst) |
| N6 | Kalorien und Eiweiß | geht | 1.552 von 2.600, Ring 60 (nachgerechnet); gestern „Drüber 26“, Eiweiß darüber „Erreicht“ |
| N7 | Eiweiß pro kg | geht | 1,44 g bei 80,9 kg; 2.11.: 2,18 g bei 82,5 kg (Gewicht vom 1.11.), nachgerechnet |
| N8 | Anzeige antippen | geht | Tabelle Gegessen/Ziel/Offen, „drüber“, pro kg |
| N9 | KH, Fett, Ballaststoffe | geht | 170/300, 36,7/70, 18,9/30 wie Datenbank |
| N10 | Trainingstag-Ziel-Hinweis | geht | „· Trainingstag“ im Kopf und im Tagesstand, fehlt am Ruhetag |
| N11 | Ohne Ziele | geht | ohne Ziele gestartet: Knopf führt direkt zu den Zielen |
| N12 | Fünf Hauptknöpfe | geht | Eintragen, Schnell, Scan unten; Ziele, Dailys, Text, Vortag unter ⋯ |
| N13 | Daily-Marke | geht | Haken am Tag an/aus, in Datenbank |
| N14 | Eintragsliste | anders | nach Mahlzeiten gruppiert, Zeit/Name/Menge/kcal/Eiweiß/„Schnell eingetragen“ da. Netto-Marke fehlt (Chili am 13.12. ohne Kennzeichen) |
| N15 | Uhrzeit direkt ändern | geht | 16:10 → 06:00 sofort gespeichert und umsortiert; leer → zurückgesetzt |
| N16 | Eintrag bearbeiten | geht | Zeile öffnet Mengen- bzw. Schnell-Fenster |
| N17 | Leerer Tag | geht | zwei Texte (mit/ohne Vortag), „Vom Vortag übernehmen“ |
| D1 | Such-Fenster | geht | Suchfeld aktiv, Leeren-Knopf, Datum im Untertitel an anderem Tag |
| D2 | Werkzeuge im Suchfenster | geht | Schnell/Anlegen übernehmen „Testbrei“, Netto öffnet, Vortag gesperrt am leeren Vortag |
| D3 | Filter | geht | Alle/Produkte/Gerichte, bleibt beim erneuten Öffnen (nach Neustart wieder „Alle“, wie 4.7.2); ohne Gericht ausgeblendet |
| D4 | Reihenfolge eigene Lebensmittel | geht | Liste entspricht Reihenfolge zuletzt genutzt aus der Datenbank (Häufigkeit/Name als Gleichstand nicht einzeln geprüft) |
| D5 | Suche und Sortierung | geht | „milch mager“, „muhle hafer“, „hahnchen“, Barcode 4 Ziffern, 3 Ziffern nichts; Rangfolge Namensanfang nicht einzeln geprüft |
| D6 | Trefferliste | geht | Marke, übliche Menge, „+“; 95 Produkte: 40 → 80 → 95 |
| D7 | Lebensmittel-Menü ⋯ | geht | Werte bearbeiten, Netto bearbeiten, Duplizieren, Löschen (68 Tagebuch-Einträge bleiben) + Rückgängig |
| D8 | Enter in der Suche | geht | erster Treffer öffnet; ohne Treffer Online-Suche |
| D9 | Online-Suche | geht | ab 3 Zeichen nach ca. 0,7 s, de.openfoodfacts.org, nicht im Gerichte-Filter (nachgestellter Server) |
| D10 | Online-Zustände | geht | „Suche …“, nichts gefunden, Fehler + Wiederholen, offline |
| D11 | Online-Treffer | geht | ohne kcal und gespeicherter Barcode ausgeblendet, page_size=12 angefragt, erst nach „Produkt prüfen“ gespeichert |
| D12 | Menge: Vorbelegung | geht | letzte Menge/Portion, erste Portion (150), 100 g; 6000-g-Portion wird nicht vorgeschlagen |
| D13 | Menge: Eingabe | geht | Feld markiert, 100 g, Portion erneut 2/3, höchstens 99, 3 letzte freie Mengen |
| D14 | Portions-Faktor | geht | 0,8 → 96 g; 240 g → Faktor 2; 125 g löst Portion |
| D15 | Gericht in Portionen | geht | 2,5 Portionen = 1.750 kcal; 51 abgelehnt, 50 ok |
| D16 | Uhrzeit beim Eintragen | geht | 17:42 vorbelegt, 09:15 gespeichert |
| D17 | Live-Vorschau | geht | 133,5 g Banane: 119 kcal, 26,7 KH, 1,5 E, 0,4 F, 3,5 B |
| D18 | „Danach heute“ | geht | kcal, Eiweiß, Rest/drüber, Ring |
| D19 | Menge bis Kalorienziel | anders | „passen 1.177 g“ nachgerechnet, Übernehmen, „schon erreicht“. Bei Lebensmittel ohne kcal keine Meldung mehr (Zeile fehlt) |
| D20 | Mengen-Grenze und Fehler | geht | leer, 0, abc, -3, 5001 mit Text |
| D21 | Eintragen | anders | Meldung ohne Rückgängig (wie 4.7.2); die geplante Verbesserung „mit Rückgängig“ gibt es hier nicht. „+“ und Vorschläge haben Rückgängig laut Code, nicht bedient |
| D22 | Eintrag ändern | geht | Lebensmittel auf 200 kcal geändert, Eintrag rechnet weiter mit 89 (200 g = 178 kcal), Zeit geändert |
| D23 | Nochmal eintragen | geht | jetzige Zeit, Rückgängig |
| D24 | Eintrag löschen | geht | Rückgängig stellt her |
| D25 | Schnell-Eintrag | geht | Grenzen 9000/1000, „1.200“ = 1200, leer abgelehnt, Kalorien aus Makros (215) |
| D26 | Als Gericht merken | geht | Gericht gespeichert, Portion 1, Wirkung angezeigt |
| D27 | Schnell-Eintrag bearbeiten | geht | Werte, Nochmal/Löschen; 3 Portionen bleiben 3 |
| D28 | Gemerktes Gericht bearbeiten | geht | 700 → 800, alte Einträge 700 |
| D29 | Schnell-Eintrag antippen | geht | mit Gericht Mengen-Fenster, ohne Schnell-Fenster |
| D30 | Import: Zwischenablage | geht | echte Ablage (Chromium) eingefügt und geprüft; leer und blockiert mit Meldung |
| D31 | Import: Text | geht | deutsch, englisch, Tabelle, Kurzform, Markdown-Liste |
| D32 | Import: Erkennung | geht | kJ/mg/ml/% ignoriert, „pro 100 g“ gibt Achtung-Hinweis, erste Zeile = Name |
| D33 | Import: Prüfen | geht | vor „Speichern“ nichts in der Datenbank |
| D34 | Vortag übernehmen | geht | Alle/Keine/einzeln, heute jetzige Zeit, früherer Tag Originalzeit, Rückgängig |
| D35 | Eigenes Lebensmittel | geht | Pflichtfelder, 901 kcal und 101 g abgelehnt, gespeichert |
| D36 | Doppelter Barcode | geht | abgelehnt mit Name des Produkts |
| D37 | Plausibilitäts-Prüfung | geht | Warnung bei unpassenden Makros, Fehler bei 100,6 g |
| D38 | Portionen verwalten | anders | hinzufügen/entfernen geht; 14 Portionen lassen sich anlegen, gespeichert werden ohne Meldung nur 12 (in 4.7.2 ebenso) |
| D39 | Editor-Modi | geht | Neu, Prüfen, Bearbeiten, Zutat, „nicht gefunden“, Enter springt, passende Knopftexte |
| D40 | Scanner öffnen | geht | Kamera erst nach Tipp, Rückkamera angefragt, nach Treffer/Schließen beendet (Ersatzkamera, kein echtes Handy) |
| D41 | Kamera-Optionen | geht (nur simuliert) | mit nachgestellten Kamerafähigkeiten: Makrokamera (iPhone), Dauerfokus, Zoom 2, Licht an, Fehlermeldung; echtes Gerät nicht geprüft |
| D42 | Code-Erkennung | anders | EAN-13, EAN-8, UPC-A erkannt (Ersatz-Bibliothek lokal), Tipp „Unscharf?“ nach 6 s. UPC-E wird von der Ersatz-Bibliothek nie erkannt. Eingebaute Android-Erkennung nicht prüfbar |
| D43 | Barcode tippen | geht | 5 Ziffern abgelehnt, 6 gesucht |
| D44 | Kamera-Fehler | geht | nicht vorhanden, verweigert (Android, iPhone-Anleitung), Android-App-Hinweis (Fehler nachgestellt) |
| D45 | Bekannter Barcode | geht | gescannt, offline: sofort Mengen-Fenster, keine Netzanfrage |
| D46 | Unbekannter Barcode | geht | „wird gesucht“, abbrechbar, de dann world, Zeitlimit, Editor mit Portionen; kJ → 400,1 kcal (nachgestellter Server) |
| D47 | Netto-Analyse | geht | Zutat über Suche, „Werte“ (nicht als Produkt gespeichert), Scan per Nummer |
| D48 | Zutaten ändern | geht | Name/Werte geändert, entfernen ohne Rückgängig, Enter speichert nicht |
| D49 | Brutto und Netto | geht | 450 g → 176 kcal/100 g, 360 g → 220 und 20 % Verlust, 600 g +33,3 %, Zurücksetzen |
| D50 | Netto-Vorschau und Prüfung | geht | Name, Zutat, Gramm, 50001, Netto 0, unmögliche Werte |
| D51 | Netto speichern | geht | „Speichern“ und „& eintragen“, Portion „Ganzes Gericht“ |
| D52 | Angefangenes Gericht | geht | nach Neuladen fortgesetzt, verwerfen, automatisch und beim Verdecken gesichert |
| D53 | Rezept ändern/kopieren | geht | 117 kcal/100 g nachgerechnet, „(Kopie)“, alter Eintrag unverändert |
| D54 | Daily-Fenster | geht | abhaken/enthaken, Stift |
| D55 | Nicht fällige Dailys | geht | gesperrt, „Wieder: Heute“, „Startet am …“ |
| D56 | Standard-Daily | geht | frische App hat „Creatine“; alte Creatine-Haken erscheinen abgehakt |
| D57 | Daily anlegen/ändern | anders | alle Rhythmen, Vorschläge, 60 Zeichen, 3 Termine. Abstand bis 90 statt 30 Tage |
| D58 | Daily löschen | geht | Rückfrage, Haken-Verlauf weg, bleibt nach Neustart weg |
| D59 | Fenster-Bedienung im Tab | geht | X, Hintergrund, Ziehen (Touch nachgestellt), Zurück, Escape, Stapel |
| U1 | Körper-Kurzkarte | geht | Ernährung › Verlauf: 80,9 kg, −0,2/Woche, ≈ 2.680 kcal, Trainingstag 2.800; Tipp führt zu Körper |
| U2 | Zeitraum | geht | 7, 30, Alle, Zeitraum |
| U3 | Eigener Zeitraum | geht | Start 14 Tage, vertauscht gedreht, Kalender bis heute begrenzt |
| U4 | Durchschnitt | geht | 7/30/Alle stimmen mit eigener Rechnung (2.434/2.421/2.422 kcal), heute zählt nicht |
| U5 | Eiweiß pro kg und Bilanz | geht | 2,57/2,55/2,51 g und −247/−1.591/−4.752 kcal nachgerechnet |
| U6 | Diagramm | anders | Wert wählbar, Ziel-Stufenlinie, Wochenmittel bei „Alle“. Säulen über dem Ziel sind nicht mehr farbig markiert |
| U7 | Balken antippen | geht | „So., 13. Dez.: 2.376 kcal, Ziel 2.350“, erneut aus |
| U8 | Tageswerte | geht | 14, dann 44 (je 30 mehr) |
| U9 | Tag aufklappen | geht | Tages-Fenster mit Tabelle, Einträgen, Dailys |
| U10 | Tag öffnen | geht | springt zum Tag |
| U11 | Leere Übersicht | geht | leere App: Hinweis, „Zum Tag“ |
| P6 | Übung zum Tag | geht | Latzug zum Push-Tag, Satzzahl 2 vorgeschlagen, „Ändern“ öffnet Dialog, Grenzen 1 und 12 |
| P9 | Übung anlegen | geht | Name Pflicht; Gruppe, Nebenmuskel (Hauptgruppe gesperrt), erstes Gerät, kg/Pin, Körpergewicht; Datensatz geprüft |
| P10 | Körpergewicht-Einstellung | geht | 0/201/Text und −1/21 kg abgelehnt; Vorschau 80,9+1,5+1 = 83,4 kg; bei Pin wird der Haken entfernt |
| P11 | Übung bearbeiten | geht | Name, Gruppe, Nebenmuskel, Anteil 95 % geändert und gespeichert |
| P14 | Gerät anlegen | geht | Name Pflicht; kg/Pin; Notiz auf 120 begrenzt; Vorschau 95 % von 83,4 = 79,2 kg |
| P15 | Gerät bearbeiten | geht | Name, Notiz, Einheit, Körpergewicht gespeichert; Hinweis „Gilt auch für 14 gespeicherte Einheiten“ |
| Z1 | Tagesziele Ernährung | geht | „2.500“ gespeichert beim Verlassen mit Meldung, leer = keins, „abc“ abgelehnt |
| Z2 | Trainingstag-Ziel | geht | Schalter aus/an, leer = Ruhetag-Wert, zeigt Art von heute |
| Z3 | Gültig ab heute | geht | 12.12. behält 2.350, „Gültig seit heute“, Erklärung als Text statt ⓘ |
| Z4 | Ziel-Historie | geht | auf/zu, 3 Zeiträume |
| Z5 | Was ist ein Trainingstag | geht | vergessen/Skip/Ruhe = Ruhetag, trainiert = Trainingstag, Skip heute → 2.350, Satz am Pausentag → 2.600 |
| B1 | Backup-Status | geht | „vor 5 Tagen“; 30 Tage keine Warnung, 31 Warnung; „Noch nie gesichert“; iPhone-Kennung: Warnung + Punkt am Reiter schon bei 8 Tagen |
| B2 | Alter Ersatzspeicher | geht | Fund angelegt: „Später“, „ausblenden“, „Übernehmen“ (54→55) |
| B3 | Backup sichern | geht | Herunterladen (Datei erhalten), Kopieren, Text anzeigen; Speichern unter, Teilen Datei, Teilen Text und Android-Brücke mit nachgestellten Browser-Funktionen. Echtes Teilen-Menü und echte App-Hülle nicht geprüft |
| B4 | In Teilen kopieren | geht | 2 Teile, zusammengesetzt identisch (284.237 Zeichen, 54 Einheiten) |
| B5 | Ehrliche Bestätigung | geht | nach Download/Kopieren noch nicht gezählt; „Nein“ zählt nicht, „Ja“ zählt |
| B6 | Backup aus Datei oder Text | geht | Datei und Text; Müll, halber Text, fremdes JSON → Meldung, nichts verändert; Zeilenumbrüche alle 200 Zeichen toleriert |
| B7 | Laden: Auswahl | geht | Abbrechen; Alles laden mit Vorher/Nachher (54→44, 725→625) und „3 beschädigte Datensätze“; Nur Ernährung dazu (100 neu, 625 übersprungen); leere App ohne Auswahl |
| B8 | Alte Backups | geht | Backup ohne Ernährung: „bleibt unverändert“, Essen/Gewicht erhalten. Leere Listen im Backup ersetzen (wie 4.7.2) |
| B9 | Ernährung & Körper hinzufügen | geht | Samsung-CSV + JSON zusammen: 3 Einträge, 1 Check-in; Vorschau; Doppelte übersprungen; Unsinn → „Nichts Verwertbares“; IRONLOG-Backup ebenso |
| B10 | Import-Regeln | geht | vorhandenes Gewicht 14.12. bleibt (99 ignoriert); Ziele/Profil/Gewichtsziel nur in leere App übernommen |
| B11 | Sicherung vor Update | geht | Stand „alte Version“ nachgestellt: Zeile da, Datei-Dialog, zurückspielen mit Rückfrage und Neustart (49→54), entfernen bleibt nach Neuladen |
| B15 | Speicher-Status | geht | „In diesem Browser …“ bzw. nach Zusage „vor automatischem Löschen geschützt“ |
| B18 | Ernährung & Körper löschen | geht | Rückfrage mit Zahlen, Abbrechen; danach Essen, Lebensmittel, Gewicht, Ziele 0, Training 55 unverändert |
| A1 | Offline | geht | mit Service Worker ohne Netz neu geladen, alle 5 Reiter, keine fremden Anfragen |
| A2 | Update | geht | neue Fassung nachgestellt: Meldung „Neue Version … Neu starten“, Zeile in Einstellungen, Neustart zeigt neue Nummer; beim Zurückkehren erst nach 30 min neue Prüfung |
| A4 | Zurück-Taste | geht | Browser-Zurück: Fenster für Fenster, Unterseiten, anderer Reiter → Training. Echte Android-Geste nicht geprüft |
| A5 | Fenster | geht | X, Hintergrund, Escape, Ziehen am Griff (Maus); Fokus zurück auf den Knopf; Hintergrund gesperrt |
| A6 | Dialoge und Formulare | geht | Bestätigen, Auswählen, Menü, Pflichtfelder, +/− (8→9→8) |
| A7 | Meldungen | geht | mit Rückgängig nach 9 s noch da, nach 10,8 s weg; neues Fenster räumt sie weg |
| A8 | Sofort speichern | geht | tippen + sofort neu laden: Wert da; beim Ausblenden sofort in der Datenbank |
| A9 | Speicherfehler | geht | Schreibfehler nachgestellt: „Speichern fehlgeschlagen …“, Datenbank unverändert (42) |
| A10 | Mehrere Fenster | geht | zweites Fenster speichert → erstes lädt neu (landet auf Training); mit offener Eingabe bleibt sie; Farbschema zieht mit |
| A12 | Dauerhafter Speicher | geht | Anfrage nach dem ersten abgeschlossenen Training (beim Start nur iPhone/installiert, im Browser-Test nicht geprüft) |
| A14 | Fehlerbildschirm | geht | Datenbank-Ausfall nachgestellt: „konnte nicht starten“ + „Neu laden“; Aktionsfehler → Meldung |
| A15 | Tastatur und Safe Areas | geht (nur nachgestellt) | 53 Eingabefelder bei 320 px alle ≥ 16 px; simulierte Tastatur: Fenster bleibt darüber, Speichern erreichbar. Echte Bildschirmtastatur und Safe Areas nicht geprüft |
