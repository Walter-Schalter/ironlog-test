# Funktionen von IRONLOG 4.7.2

Bestandsliste für den Umbau (siehe `BAUPLAN.md`). Grundlage ist der Code von 4.7.2 (`js/app.js` und Hilfsdateien).

- **Pflicht** = „ja“: steht in BAUPLAN 2.1, 2.2, 2.5–2.8, oder die Funktion gibt es heute im Ernährungs-Tab (mit allen seinen Fenstern). Gewicht, geschätzter Tagesverbrauch und Check-ins sind auch Pflicht.
- **Urteil** und **Neuer Ort** sagen, was der Umbau daraus gemacht hat.
- **Geprüft** nennt bei Pflichtzeilen die Version, in der die Funktion zuletzt in der laufenden App bedient wurde, und was dabei nicht ging oder nur nachgestellt war. Kamera, Teilen und iPhone sind nur im Test-Browser geprüft. Zeilen ohne Pflicht stehen auf „–“.
- Namen wie `set-toggle` sind Aktionen im Code (`data-act`, `Changes`) zum Wiederfinden.
- Die kleine Pausenzeit zwischen Sätzen (BAUPLAN 2.5) gibt es in 4.7.2 noch nicht. Sie ist neu zu bauen und steht deshalb nicht in den Tabellen.


## Training

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Wochenleiste | „KW n“ mit Datumsbereich, Woche vor/zurück (`week-shift`), sieben Tage (`pick-day`) mit Marken für Training, Pause, Skip, Krank, Entwurf, heute. | nein | geändert | Training, Leiste oben (wischen) | – |
| T2 | Datum wählen | Beliebiges Datum, auch Zukunft (`pick-date`). | nein | geändert | Training, Knopf links oben | – |
| T3 | Zurück zu heute | „Heute“-Knopf, wenn ein anderer Tag offen ist (`go-today`). | nein | geändert | Training, „Heute“ im Kopf | – |
| T4 | Trainingstag wählen | Chips der Plan-Tage, eindeutige Kurznamen, zeigen „schon gespeichert“, Mond für Pause (`pick-split`). | nein | geändert | Training, Tipp auf den Titel | – |
| T5 | Kopf der Einheit | Datum relativ, Tagesname, Status Entwurf/Gespeichert/Ungespeichert, Dauer, Ring x von y Sätzen, Fortschrittsbalken oben. | nein | geändert | Training, Kopf mit Zeit und Balken | – |
| T6 | Automatisch richtiger Tag | Zeigt gespeicherte Einheit, sonst angefangenen Entwurf, sonst Plan-Tag nach Wochentag. | nein | bleibt | Training | – |
| T7 | Entwurf je Datum und Tag | Eingaben werden sofort gesichert; auch nach Schließen oder Neuladen da. Leere Ansichten werden nicht gespeichert. | ja | bleibt | Training | 4.57.0 |
| T8 | Wiedereinstieg | Beim Start heute; anderer Tag nur, wenn vor weniger als 3 Stunden verlassen. | nein | bleibt | Training | – |
| T9 | Ungespeichert-Hinweis | Bei Änderungen an gespeicherter Einheit, mit „Verwerfen“ (`discard-edits`). | nein | geändert | Training, unter den Übungen | – |
| T10 | Schutz beim Wechseln | Anderer Tag mit ungespeicherten Änderungen: Speichern, Verwerfen oder Zurück. | nein | bleibt | Training | – |
| T11 | Speicher-Warnung | Hinweis, wenn nur Ersatzspeicher oder nur Arbeitsspeicher verfügbar ist. | ja | bleibt | Training, Hinweis oben | 4.57.0 |
| T12 | iPhone-Safari-Hinweis | Warnt vor Datenverlust nach 7 Tagen; Anleitung; wegklicken für 14 Tage (`ios-hint-dismiss`). | nein | bleibt | Training, Hinweis oben | – |
| T13 | Recap-Banner | Nach dem Speichern „Recap ansehen“ (`open-recap`); nur mit Arbeitssätzen, gesperrt bei ungespeicherten Änderungen. | nein | geändert | Training, Ergebniszeile › Teilen | – |
| T14 | Pausentag abhaken | Ruhetag-Karte mit einem Tipp abhaken; „Markierung entfernen“ mit Rückgängig (`rest-unlog`). | nein | weg | Pausentage zählen von selbst; alte Haken lassen sich entfernen | – |
| T15 | Skip/Krank-Karte | Gespeicherter Skip oder Krank-Tag wird angezeigt und kann entfernt werden. | ja | bleibt | Training | 4.57.0 |
| T16 | Übungskarte ein/ausklappen | Zeigt Kategorie, erledigt/gesamt (ohne Aufwärmsätze), zugeklappt eine Kurzfassung (`toggle-entry`). | nein | geändert | Training, höchstens eine Übung offen | – |
| T17 | Letzte Werte vorausgefüllt | Grau je Satz aus letzter Einheit mit gleicher Übung und Gerät, nicht aus der Zukunft; sonst nächste spätere. | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T18 | Zeile „Zuletzt“ | Datum und Sätze der letzten Leistung. | ja | bleibt | Training, offene Übung | 4.57.0 |
| T19 | Satz abhaken | Ein Tipp übernimmt graue Werte samt Partials und Drops (`set-toggle`). Ungültig: Wackeln, Feld markiert, Meldung. | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T20 | Haken entfernen | Übernommene Werte verschwinden wieder, wenn seitdem nichts geändert wurde. | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T21 | Last und Wdh. eingeben | Komma-Zahlen; Antippen markiert alles; unlesbare Eingabe entfernt den Haken. | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T22 | Tastatur-Ablauf | Enter im Gewicht springt zu Wdh.; Enter in Wdh. hakt nur ab, wenn etwas getippt wurde. | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T23 | Partials | Tipp zählt 0 bis 5 im Kreis; erster Tipp auf grauen Wert übernimmt ihn (`set-partials`). | ja | bleibt | Training, Satz-Tabelle | 4.57.0 |
| T24 | Satzart | Arbeitssatz, Aufwärmsatz (W) oder Dropsatz (D) im Satz-Menü (`set-menu`). | ja | bleibt | Training, Tipp auf die Satznummer | 4.57.0 |
| T25 | Nach unten kopieren | Kopiert Werte (auch graue) in nächsten Satz, überschreibt und enthakt ihn oder hängt an. | ja | bleibt | Training, Tipp auf die Satznummer | 4.57.0 |
| T26 | Satz hinzufügen | Art richtet sich nach letzter Leistung, Dropsatz mit gleicher Stufenzahl (`add-set`). | ja | bleibt | Training, „Satz“ | 4.57.0 |
| T27 | Satz entfernen | Im Satz-Menü, mit Rückgängig. | ja | bleibt | Training, Tipp auf die Satznummer | 4.57.0 |
| T28 | Drop-Stufen | Stufe hinzufügen oder entfernen (`drop-add`, `drop-remove`), ohne Rückgängig. | ja | geändert | Training, Dropsatz, jetzt mit Rückgängig | 4.57.0 |
| T29 | Gerät wählen | Auswahl je Übung; zuletzt genutztes ist vorgewählt; ohne Eingaben werden Zeilen neu aufgebaut (`entry-machine`). | ja | bleibt | Training, offene Übung | 4.57.0 |
| T30 | kg/Pin umschalten | Ein Tipp, mit Rückgängig; gilt für das Gerät samt Verlauf, Zahlen bleiben (`toggle-unit`). | ja | geändert | Training, Spaltenkopf kg/Pin, fragt nach | 4.57.0 |
| T31 | Einstell-Notiz | Je Gerät ansehen, anlegen, ändern (max. 120 Zeichen, `machine-note`). | ja | bleibt | Training, offene Übung | 4.57.0 |
| T32 | Körpergewicht mitrechnen | Basisleiste; je Satz Zusatz (auch negativ) und Gesamtgewicht. | ja | bleibt | Training, offene Übung | 4.57.0 |
| T33 | Basis anpassen | „Anpassen“ Einstellungen ändern; ohne Gewicht „Eintragen“ öffnet Check-in (`bw-edit`, `bw-add-weight`). | ja | bleibt | Training, offene Übung | 4.57.0 |
| T34 | Vorwerte übernehmen | Füllt alle Sätze der Übung; Rückgängig, wenn schon etwas getippt war (`entry-menu`). | ja | bleibt | Training, Übung › ⋯ | 4.57.0 |
| T35 | Übung tauschen | Nur für diese Einheit, Rückfrage bei Eingaben, Satzzahl bleibt. | ja | bleibt | Training, Übung › ⋯ | 4.57.0 |
| T36 | Übung/Gerät aus der Karte bearbeiten | Übung bearbeiten, Gerät bearbeiten, neues Gerät anlegen (wird gewählt). | ja | bleibt | Training, Übung › ⋯ | 4.57.0 |
| T37 | Reihenfolge in der Einheit | Nach oben oder unten. | nein | bleibt | Training, Übung › ⋯ | – |
| T38 | Übung aus Einheit entfernen | Mit Rückgängig. | nein | bleibt | Training, Übung › ⋯ | – |
| T39 | Spontane Übung | „Übung hinzufügen“ mit 2 Sätzen, nur diese Einheit, neue Übung anlegbar (`add-exercise`). | ja | bleibt | Training, „Übung hinzufügen“ | 4.57.0 |
| T40 | Übungs-Auswahl | Nach Muskelgruppe, Suche ab 13 Übungen, Gerätezahl, aktuelle markiert, „Neue Übung anlegen“. | ja | geändert | Dialog; ohne Treffer gleich mit dem getippten Namen anlegen | 4.57.0 |
| T41 | Bestwert (PR) | Beim Abhaken: Gewichts- oder 1RM-Bestwert (Pin: Stufe/Bestwert), Animation, Meldung, Pokal am Satz. | nein | geändert | Training, ruhige Zeile unter dem Satz | – |
| T42 | Auto-Zuklappen | Letzter Arbeitssatz fertig: Karte klappt zu, springt weiter (nicht beim Bearbeiten). | nein | geändert | Training, die nächste Übung klappt auf | – |
| T43 | Trainingszeit starten | Erster Tipp startet; beim ersten abgehakten Satz automatisch; Haken alle weg setzt Autostart zurück. | ja | bleibt | Training, Kopf | 4.57.0 |
| T44 | Timer-Menü | Pause/Weiter, Minuten ändern, zurücksetzen (`timer-menu`); Selbststopp nach 3,5 Stunden. | ja | bleibt | Training, Tipp auf die Zeit | 4.57.0, 3,5-Std.-Grenze nicht |
| T44a | Satz-Timer | Zeit seit dem letzten Satz, läuft beim nächsten offenen Satz, bleibt nach dem Haken stehen, verschwindet nach 20 Minuten. | ja | neu | Training, unter der Satznummer | 7.2.0 |
| T44b | Frühere Einheiten | Sätze der letzten 30 Einheiten am selben Gerät. | ja | verschoben | Training, Übung › ⋯ › Frühere Einheiten | 7.2.0 |
| T45 | Trainingszeit nachtragen | Bei gespeicherter Einheit 0–360 min, 0 entfernt; wird sofort gespeichert. | nein | bleibt | Training › ⋯ der gespeicherten Einheit | – |
| T46 | Abschließen | „Training abschließen“, „Tag ohne Sätze abhaken“ oder „Änderungen speichern“ (`finish`); danach Meldung mit Sätzen und Dauer. | ja | geändert | Training, unter den Übungen | 4.57.0 |
| T47 | Unvollständige Zeilen | Dialog: zurück und ergänzen (springt hin) oder ohne diese Zeile speichern. | ja | bleibt | Dialog beim Abschließen | 4.57.0 |
| T48 | Nicht abgehakte Sätze | „Alle speichern“ (fehlende Werte aus grauen), „Nur abgehakte“ oder „Zurück“. | ja | bleibt | Dialog beim Abschließen | 4.57.0 |
| T49 | Zukunftsdatum | Speichern fragt nach. | nein | bleibt | Dialog beim Abschließen | – |
| T50 | Skip oder Krank | Trainingstag ohne Sätze: Skip (Spruch wörtlich) oder Krank wählen. | ja | geändert | Training, Skip mit einem Tipp, Krank daneben | 4.57.0 |
| T51 | Entwurf zurücksetzen | Nur ungespeichert mit Eingaben, mit Rückfrage (`reset-draft`). | nein | bleibt | Training | – |
| T52 | Gespeicherte Einheit ändern | Werte jedes früheren Tages bearbeiten und speichern. | ja | bleibt | Training und Fortschritt › Einheiten | 4.57.0 |
| T53 | Weitere Einheit am Tag | Zweite Einheit beginnen; angefangener Entwurf wird wieder geöffnet (`saved-menu`). | nein | bleibt | Training › ⋯ der gespeicherten Einheit | – |
| T54 | Einheit löschen | Aus dem Menü, mit Rückgängig. | nein | bleibt | Training › ⋯ und Fortschritt › Einheiten | – |
| T55 | Planänderung während Training | Wirkt nur auf unberührte Entwürfe; neue Übung wird angehängt, Eingaben bleiben. | ja | bleibt | Plan | 4.57.0 |


## Statistik/Fortschritt

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Unterbereiche | Übersicht, Fortschritt, Körper, Verlauf (`stats-tab`). | nein | neu | Reiter „Körper“ und „Fortschritt“ mit Unterseiten | – |
| S2 | Diese Woche | Ring in %, x von y Arbeitssätzen, Muskelgruppen-Balken aufklappbar; Nebenmuskeln zählen 0,5. | nein | neu | Fortschritt, Muskelfigur, drei Zahlen und Balken je Muskel | – |
| S3 | Wochenziele je Muskel | 0–60 Sätze je Gruppe, „Sonstiges“ ohne Ziel (`volume-targets`). | nein | bleibt | Fortschritt › Muskeln › Wochenziele ändern, Plan › Stift neben den Wochenzielen | – |
| S4 | Beständigkeit und Balance | Wochen-Serie mit Bestwert, Einheiten 28 Tage, Tonnage, 12-Wochen-Balken, Push/Pull, Ober-/Unterkörper. | nein | neu | Fortschritt „… Wochen in Folge trainiert“ mit längster Serie und bewegtem Gewicht, Verhältnis unter Muskeln | – |
| S5 | Sprung zur Heatmap | `goto-heatmap`. | nein | neu | Tipp auf die Muskelzeilen | – |
| S6 | Wochenstand/Übungen | Umschalter im Fortschritt (`prog-view`). | nein | neu | Fortschritt › Vergleich mit der Vorwoche / Alle Übungen | – |
| S7 | Woche wählen | Pfeile (nicht in Zukunft), Liste, „Heute“ (`wr-shift`, `wr-today`). | nein | bleibt | Pfeile und Tipp auf den Wochentitel (Hauptseite und Woche) | – |
| S8 | Vergleichsbasis | Vorwoche, Schnitt 4 Wochen oder frei gewählte KW (`wr-mode`). | nein | bleibt | Woche › „gegen Vorwoche“ | – |
| S9 | Wochen-Kopf | Überschrift, Anteil stärker/stabil/schwächer/neu, Volumen-Differenz, Sätze. | nein | neu | Woche, erste Karte (stärker/gleich/schwächer) | – |
| S10 | Wochenplan-Abgleich | Erledigt, nachgeholt/vorgezogen, nachholbar, offen, Skip, Krank, Zusatz-Einheit. | ja | bleibt | Woche › Geplant | 4.57.0 |
| S11 | Muskelvolumen im Vergleich | Aufklappbar gegen die Vergleichsbasis. | nein | bleibt | Woche › Sätze je Muskel | – |
| S12 | Übungen der Woche | Filter Alle/Stärker/Schwächer/Stabil, je Einheit gruppiert, Details mit Sätzen beider Wochen (`wr-filter`). | nein | bleibt | Woche, Tipp auf stärker/gleich/schwächer filtert | – |
| S13 | Zum Übungsverlauf | „Übungsverlauf öffnen“ (`wr-open-ex`). | nein | bleibt | Woche › Übung › Verlauf dieser Übung | – |
| S14 | Übung wählen | Liste aller trainierten Übungen mit Anzahl (`prog-exercise`). | nein | neu | Alle Übungen, nach Muskel, mit Richtung | – |
| S15 | Gerät-Filter | Einzelgerät oder alle kg- bzw. alle Pin-Geräte, nie gemischt (`prog-filter`). | nein | neu | Übung: Chip je Gerät (nie gemischt) | – |
| S16 | Messgröße und Zeitraum | 1RM, Max. Last, Volumen; 1M, 1J, Alle. | nein | bleibt | Übung: Kraft, Last, Volumen; 3 Monate, 1 Jahr, Alles | – |
| S17 | Diagramm und Kennzahlen | Linie je Gerät mit Legende; Start, Aktuell, Veränderung. | nein | neu | Übung: Diagramm mit Urteil in der Überschrift | – |
| S18 | Bestwerte | Aufklappbare Bestwerte; Geräte-Notiz sichtbar. | nein | bleibt | Übung › Bestwerte, Notiz darüber | – |
| S19 | Alle Einheiten der Übung | Liste mit Satz-Marken, 40 je Seite (`prog-more`). | nein | bleibt | Übung › Einheiten | – |
| S20 | Alte Körpergewicht-Sätze | Eigene Linie „alt (nur Zusatz)“, kein Vergleich mit Gesamtgewicht. | nein | bleibt | Eigener Chip „alt (nur Zusatz)“ | – |
| S21 | ⓘ-Erklärungen | 1RM, Volumen u. a. aufklappbar (`info-note`). | nein | neu | Ein Satz direkt am Diagramm statt ⓘ | – |
| S22 | Recap-Bild | Drei Stile, mit geschätzten kcal; teilen, PNG laden oder Bild zum Abfotografieren; immer dunkel. | nein | bleibt | Einheit › Teilen | – |


## Verlauf & Kalender

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| V1 | Monat wechseln | Vor/zurück und „Heute“ (`cal-shift`, `cal-today`). | nein | bleibt | Fortschritt › Einheiten; Tipp auf den Monat springt | – |
| V2 | Monats-Zahlen | Erledigt, Offen, Quote; Skip- und Krank-Zahl; Krank zählt nicht gegen Quote. | ja | neu | Unter dem Monatsnamen | 4.57.0 |
| V3 | Tageszellen | Kürzel des Trainingstags, Symbole für Pause, Skip, Krank, verpasst, Legende, ⓘ. | ja | neu | Einheiten und Training › Kalender | 4.57.0, ohne ⓘ und Pause-Zeichen |
| V4 | Offen-Regel | Jeder vergangene Tag ohne Eintrag ab erstem Eintrag zählt „Offen“ (auch Plan-Ruhetage). | ja | neu | Offen sind nur verpasste Trainings (Bauplan 2.6) | 4.57.0 |
| V5 | Tag antippen | Fenster mit Einheiten des Tages: öffnen oder löschen mit Rückgängig (`cal-day`). | ja | bleibt | Tag oder Zeile antippen | 4.57.0 |
| V6 | Pausentag nachtragen | „Als Pausentag abhaken“ für leere vergangene Tage. | ja | weg | Pausentage zählen von selbst (Bauplan 2.6) | 4.57.0 |
| V7 | Mit letzten Werten abhaken | Je Plan-Tag; Übungen ohne Vorwerte fehlen (gar keine Werte: Tag ohne Werte). Rückgängig. | nein | bleibt | Tag antippen, Plan-Tag wählen | – |
| V8 | Zukunftstag | Geplanten Tag ansehen. | nein | bleibt | Tag antippen | – |
| V9 | Weitere Einheit aus Kalender | Im Training eintragen; angefangener Entwurf wird genutzt. | nein | bleibt | Tag antippen › Weitere Einheit | – |
| V10 | Verlaufsliste | Nach Monaten mit Anzahl; Datum, Name, Übungen, Sätze, Dauer, kg-Volumen, ca. kcal, Demo-Marke. | nein | neu | Einheiten, Liste zum gezeigten Monat | – |
| V11 | Eintrag aufklappen | Alle Sätze als Marken, Dauer (`log-toggle`). | nein | neu | Zeile antippen, alles in einem Fenster | – |
| V12 | Bearbeiten/Öffnen | Öffnet Einheit im Training, mit Ungespeichert-Schutz (`log-open`). | ja | bleibt | Tag › Bearbeiten | 4.57.0 |
| V13 | Recap aus Verlauf | `log-recap`. | nein | bleibt | Tag › Teilen | – |
| V14 | Löschen | Ohne Rückfrage, mit Rückgängig (`log-delete`). | nein | bleibt | Tag › Papierkorb | – |
| V15 | Mehr laden | 40 je Seite (`hist-more`). | nein | neu | Monatsweise statt „mehr laden“ | – |
| V16 | Leerer Verlauf | Hinweis mit „Zum Training“. | nein | bleibt | Fortschritt ohne Training | – |


## Körper

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | Gewicht-Kachel | Letztes Gewicht, Differenz, Datum, Mini-Zielbalken mit nächstem Ziel, Rest, Prognose; Tipp öffnet Ziele. | ja | neu | Körper, oben | 4.57.0 |
| K2 | Trendgewicht | Trend oder 7-Tage-Schnitt, Änderung je Woche, 8-Wochen-Minikurve. | ja | neu | Körper, Diagramm mit Messpunkten und Trend | 4.57.0 |
| K3 | Geschätzter Tagesverbrauch | Gesamt, Trainings- und Ruhetag, Tage, Trainings, Ø Bilanz; Hinweis „Untergrenze“. | ja | neu | Körper, zweite Karte; auch Ernährung › Verlauf | 4.57.0 |
| K4 | Verbrauch: Datenregeln | Braucht 3 Wiegungen über 7 Tage oder Größe+Geschlecht und 7 Ernährungstage; nur Tage über 800 kcal. | ja | bleibt | Körper, zweite Karte | 4.57.0 |
| K5 | Größe und Geschlecht | 120–230 cm, bleiben gespeichert (`body-height`, `body-sex`). | ja | bleibt | Körper › So wird gerechnet | 4.57.0 |
| K6 | So wird gerechnet | Grundumsatz und Körperfett erklärt (`body-info`). | ja | bleibt | Körper › So wird gerechnet | 4.57.0 |
| K7 | Neuer Check-in | Gewicht 25–400 kg, Datum höchstens heute, Notiz 80 Zeichen; mindestens ein Wert (`body-checkin`). | ja | bleibt | Körper › Gewicht eintragen | 4.57.0 |
| K8 | Maße | Hals, Brust, Schultern, Taille, Hüfte, Arme, Beine; entspannt/angespannt; 10–300 cm. | ja | bleibt | Körper › Maße | 4.57.0 |
| K9 | Links/rechts getrennt | Arme und Beine; Voreinstellung wie beim letzten Check-in. | ja | bleibt | Maße eintragen, Schalter | 4.57.0 |
| K10 | Eingabehilfe | „Zuletzt“-Werte als Platzhalter, Differenz live, Foto-Tipp (keine Fotos in der App). | ja | neu | Letzte Werte grau, Unterschied beim Tippen; ohne Foto-Tipp | 4.57.0 |
| K11 | Gleicher Tag | Zweiter Check-in wird zusammengeführt, mit Warnung. | ja | bleibt | Hinweis nennt den vorhandenen Wert | 4.57.0 |
| K12 | Check-in bearbeiten und löschen | `body-edit`; Löschen ohne Rückfrage, mit Rückgängig. | ja | bleibt | Körper › Alle Check-ins, Tipp öffnet | 4.57.0 |
| K13 | Aktuelle Maße | Aufklappbar mit Veränderungen. | ja | neu | Körper › Maße, offen sichtbar; Tipp zeigt den Verlauf | 4.57.0 |
| K14 | Check-in-Liste | Aufklappen, Einzelne öffnen, 20 weitere (`body-list-toggle`, `body-more`). | ja | neu | Körper › Alle Check-ins | 4.57.0 |
| K15 | Figur | Silhouette nach Maßen, Beschriftung, L/R, Differenzen, gestrichelter Startumriss, Kennzahlen Gewicht/KFA/Bilanz. | nein | neu | Körper › Maße, Werte daneben statt an der Figur | – |
| K16 | Farbzonen der Figur | Muskel/Fett-Zonen, ⓘ und Legende (`body-fig-info`, `body-legend-toggle`). | nein | weg | Schätzung aus dem Maßband ohne Aussagekraft | – |
| K17 | Muskel-Heatmap | Umschalter Figur/Heatmap (`body-viz`); Muskel wählen; Woche oder 4 Wochen; auch ohne Check-in. | nein | neu | Fortschritt (Übersicht) und Fortschritt › Muskeln | – |
| K18 | Gewichtsziel | Setzen, ändern (min. 0,05 kg Abstand), löschen mit Rückfrage; Start bleibt bei gleicher Richtung (`weight-goals`). | ja | bleibt | Körper › Zielzeile | 4.57.0 |
| K19 | Zwischenziele | Anlegen, ändern, löschen (Rückgängig); müssen zwischen Start und Ziel liegen, keine Doppelten. | ja | bleibt | Körper › Zielzeile | 4.57.0 |
| K20 | Ziel-Prognose | Balken, Trend kg/Woche, kcal/Tag, Datum ab 5 Check-ins über 10 Tage; Stillstand, falsche Richtung, erreicht. | ja | bleibt | Körper › Zielzeile | 4.57.0 |


## Ernährung Tracking

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| N1 | Kopf | Untertitel mit Anzahl Einträge, „Heute“-Knopf (`nutri-today`), Umschalter Tracking/Übersicht (`nutri-tab`). | ja | umgebaut | Kopf; Verlauf über Diagramm-Symbol | 4.58.0, Anzahl im Tagesstand-Fenster |
| N2 | Ladefehler | Meldung mit „Erneut versuchen“ (`nutri-retry`). | ja | bleibt | Ernährung | 4.57.0 |
| N3 | Datum blättern | Heute/Gestern mit Datum, vor/zurück; vorwärts an heute gesperrt (`nutri-day`). | ja | umgebaut | Woche Montag bis Sonntag, Wischen | 4.57.0 |
| N4 | Datum wählen | Höchstens heute; Zukunft wird auf heute gesetzt (`nutri-pick-date`). | ja | besser | Tipp aufs Datum: Kalender | 4.57.0 |
| N5 | Mahlzeiten-Serie | Flamme; Meldung mit Anzahl und Bestwert; läuft ab gestern weiter, solange heute offen (`nutri-streak`). | ja | bleibt | Ernährung | 4.57.0 |
| N6 | Kalorien und Eiweiß | Große Anzeige mit Ring in %, Rest oder „drüber +“; Eiweiß darüber gilt als gut. | ja | umgebaut | Tagesstand, zwei Ringe | 4.57.0 |
| N7 | Eiweiß pro kg | Mit dem Gewicht, das an diesem Tag galt. | ja | verschoben | Tipp auf den Tagesstand | 4.57.0 |
| N8 | Anzeige antippen | Gegessen, Ziel, Erreicht, Offen/Über, pro kg; nur eine offen (`nutri-meter`). | ja | umgebaut | Tagesstand-Fenster mit Tabelle | 4.58.0 |
| N9 | KH, Fett, Ballaststoffe | Kleine Werte mit Balken. | ja | bleibt | Ernährung | 4.57.0 |
| N10 | Trainingstag-Ziel-Hinweis | Zeigt, wenn heute das Trainingstag-Ziel gilt. | ja | bleibt | neben dem Datum und im Tagesstand | 4.57.0 |
| N11 | Ohne Ziele | „Tagesziele festlegen“ springt zu Plan › Ernährung (`nutri-goto-goals`). | ja | besser | direkt zu den Zielen | 4.57.0 |
| N12 | Fünf Hauptknöpfe | Eintragen, Schnell, Scan, Daily, Import (`nutri-add`, `nutri-quick`, `nutri-scan`, `nutri-dailies`, `nutri-paste`). | ja | umgebaut | Text/Eintragen/Scan unter dem Tagesstand (seit 8.0.1), Schnell unter ⋯ und im Suchfenster | 4.57.0 |
| N13 | Daily-Marke | Zeigt erledigt/fällig am Knopf; „fertig“-Zustand. | ja | besser | Haken direkt auf dem Tag | 4.57.0 |
| N14 | Eintragsliste | Nach Uhrzeit sortiert: Zeit, Name, Netto-Marke, Menge/Portion/„Schnell eingetragen“, kcal, Eiweiß. | ja | besser | nach Mahlzeiten gruppiert | 4.57.0 |
| N15 | Uhrzeit direkt ändern | Zeit antippen, Auswahlfeld, gilt sofort; ungültig wird zurückgesetzt (`nutri-time`). | ja | bleibt | Ernährung | 4.57.0 |
| N16 | Eintrag bearbeiten | Zeile antippen öffnet Mengen- oder Schnell-Fenster (`nutri-entry`). | ja | bleibt | Ernährung | 4.57.0 |
| N17 | Leerer Tag | Hinweistexte, auch auf „Vortag“ unter Eintragen. | ja | bleibt | Ernährung | 4.57.0 |


## Ernährung Dialoge

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | Such-Fenster | Suchfeld sofort aktiv, Leeren-Knopf, Untertitel mit Datum wenn nicht heute. | ja | bleibt | Ernährung | 4.57.0 |
| D2 | Werkzeuge im Suchfenster | Schnell und Neu (übernehmen Suchtext als Name), Netto, Vortag (gesperrt, wenn leer). | ja | umgebaut | Anlegen statt Neu | 4.57.0 |
| D3 | Filter | Alle, Produkte, Netto; wird gemerkt. | ja | bleibt | nur wenn es Netto-Gerichte gibt | 4.57.0 |
| D4 | Reihenfolge eigene Lebensmittel | Ohne Suchtext: zuletzt genutzt, Häufigkeit, Name. | ja | bleibt | Ernährung | 4.57.0 |
| D5 | Suche und Sortierung | Alle Wörter in Name+Marke, ohne Akzente; Barcode ab 4 Ziffern zuerst; Namensanfang und Häufigkeit zählen. | ja | bleibt | Ernährung | 4.57.0 |
| D6 | Trefferliste | Marke, kcal, Eiweiß je 100 g oder Portion; 40 je Seite „Weitere anzeigen“. | ja | besser | mit üblicher Menge und „+“ zum Soforteintrag | 4.57.0 |
| D7 | Lebensmittel-Menü ⋯ | Werte bzw. Netto-Analyse bearbeiten, Rezept duplizieren, löschen (Tagebuch bleibt, Rückgängig). | ja | bleibt | Ernährung | 4.57.0 |
| D8 | Enter in der Suche | Wählt ersten Treffer, sonst Online-Suche. | ja | bleibt | Ernährung | 4.57.0 |
| D9 | Online-Suche | Open Food Facts: automatisch nach 0,7 s ab 3 Zeichen oder per Knopf; nicht im Netto-Filter. | ja | bleibt | Ernährung | 4.57.0 |
| D10 | Online-Zustände | Lädt, offline/Fehler mit Wiederholen, nichts gefunden. | ja | bleibt | Ernährung | 4.57.0 |
| D11 | Online-Treffer | Bis 12 (de), ohne kcal und schon gespeicherte Barcodes ausgeblendet; erst nach Prüfen gespeichert. | ja | bleibt | Ernährung | 4.57.0 |
| D12 | Menge: Vorbelegung | Letzte Menge/Portion dieses Lebensmittels, sonst erste Portion bis 5000 g, sonst 100 g. | ja | bleibt | Ernährung | 4.57.0 |
| D13 | Menge: Eingabe | Gramm-Feld markiert; Chips 100 g, Portionen (nochmal tippen: Faktor +1, max. 99), bis 3 letzte freie Mengen. | ja | bleibt | Ernährung | 4.57.0 |
| D14 | Portions-Faktor | Z. B. 0,8×; getippte Gramm behalten Portion bei glattem Vielfachen. | ja | bleibt | Ernährung | 4.57.0 |
| D15 | Gericht in Portionen | Schnell-Gerichte: Portionen (max. 50) statt Gramm. | ja | bleibt | Ernährung | 4.57.0 |
| D16 | Uhrzeit beim Eintragen | Vorbelegt mit jetzt, änderbar. | ja | bleibt | Ernährung | 4.57.0 |
| D17 | Live-Vorschau | kcal, Eiweiß, KH, Fett, Ballaststoffe. | ja | bleibt | Ernährung | 4.57.0 |
| D18 | „Danach heute“ | kcal und Eiweiß nach dem Eintrag, %, Balken, Rest/drüber, Anteil. | ja | besser | gleiche Anzeige wie auf dem Tag | 4.57.0 |
| D19 | Menge bis Kalorienziel | „max. X g“ mit Übernehmen; Meldungen bei voll, drüber, ohne kcal. | ja | bleibt | Ernährung | 4.57.0 |
| D20 | Mengen-Grenze und Fehler | Höchstens 5000 g; Fehlertexte. | ja | bleibt | Ernährung | 4.57.0 |
| D21 | Eintragen | Fügt hinzu, kurze Meldung ohne Rückgängig. | ja | besser | jetzt mit Rückgängig | 4.57.0 |
| D22 | Eintrag ändern | Menge und Zeit ändern; rechnet mit den damals gespeicherten Werten. | ja | bleibt | Ernährung | 4.57.0 |
| D23 | Nochmal eintragen | Gleicher Tag, jetzige Zeit, mit Rückgängig. | ja | bleibt | Ernährung | 4.57.0 |
| D24 | Eintrag löschen | Mit Rückgängig. | ja | bleibt | Ernährung | 4.57.0 |
| D25 | Schnell-Eintrag | Name optional; kcal bis 9000 („1.200“ = 1200), KH/Eiweiß/Fett/Ballaststoffe bis 1000; mindestens ein Wert. | ja | verschoben | ⋯ › Schnell eintragen (seit 8.0.1) | 4.57.0 |
| D26 | Als Gericht merken | Schalter speichert Schnell-Gericht mit Portionen; Live-Wirkung wird angezeigt. | ja | bleibt | Ernährung | 4.57.0 |
| D27 | Schnell-Eintrag bearbeiten | Zeigt Gesamtwerte, nochmal/löschen; Speichern setzt auf 1 Portion. | ja | besser | Portionszahl bleibt | 4.57.0 |
| D28 | Gemerktes Gericht bearbeiten | „Gericht bearbeiten“; frühere Einträge unverändert. | ja | bleibt | Ernährung | 4.57.0 |
| D29 | Schnell-Eintrag antippen | Mit gemerktem Gericht: Mengen-Fenster; ohne: Schnell-Fenster. | ja | bleibt | Ernährung | 4.57.0 |
| D30 | Import: Zwischenablage | „Aus Zwischenablage einfügen“ prüft sofort; Meldungen bei blockiert oder leer. | ja | verschoben | Knopf „Text“ (seit 8.0.1) | 4.57.0 |
| D31 | Import: Text | Textfeld; Bezeichnungen (de/en), Tabellen mit Kopfzeile oder Kurzform „kcal, KH, Eiweiß, Fett, Ballaststoffe“. | ja | verschoben | Knopf „Text“ (seit 8.0.1) | 4.57.0 |
| D32 | Import: Erkennung | Erste Zeile als Name; kJ, mg, ml, %, „pro 100 g“ werden ignoriert. | ja | bleibt | Ernährung | 4.57.0 |
| D33 | Import: Prüfen | Öffnet vorbelegtes Fenster „Import prüfen“, erst dann gespeichert. | ja | bleibt | Ernährung | 4.57.0 |
| D34 | Vortag übernehmen | Vom Tag vor dem angezeigten; Einzelne oder Alle/Keine; heute jetzige Zeit, sonst Originalzeit; Rückgängig. | ja | bleibt | Ernährung | 4.57.0 |
| D35 | Eigenes Lebensmittel | Name, Marke, Barcode, Werte je 100 g (kcal Pflicht, max. 900; andere max. 100). | ja | bleibt | Ernährung | 4.57.0 |
| D36 | Doppelter Barcode | Wird abgelehnt. | ja | bleibt | Ernährung | 4.57.0 |
| D37 | Plausibilitäts-Prüfung | Warnung, wenn Makros nicht zu kcal passen; Fehler bei Summe über 100,5 g. | ja | bleibt | Ernährung | 4.57.0 |
| D38 | Portionen verwalten | Bis 12 (Name+Gramm), hinzufügen und entfernen. | ja | bleibt | Ernährung | 4.57.0 |
| D39 | Editor-Modi | Neu, Online prüfen, Bearbeiten, Zutat; „Nicht gefunden“-Hinweis; Enter springt weiter; passender Speichern-Knopf. | ja | bleibt | Ernährung | 4.57.0 |
| D40 | Scanner öffnen | Kamera nur nach Tipp, schließt nach Treffer oder Schließen; Rückkamera. | ja | bleibt | Ernährung | 4.57.0 |
| D41 | Kamera-Optionen | iPhone wählt Makrokamera, Dauerfokus, Zoom bis 2×, Licht nur wenn unterstützt (Meldung bei Fehler). | ja | bleibt | Ernährung | 4.57.0, Kamera nachgestellt |
| D42 | Code-Erkennung | EAN-13/8, UPC-A/E; Ersatz-Bibliothek lokal; Tipp „Unscharf?“ nach 6 s. | ja | bleibt | Ernährung | 4.57.0, Kamera nachgestellt, UPC nicht |
| D43 | Barcode tippen | Von Hand ab 6 Ziffern. | ja | bleibt | Ernährung | 4.57.0 |
| D44 | Kamera-Fehler | Keine Kamera, verweigert (iPhone-Anleitung), Android-App-Hinweis. | ja | bleibt | Ernährung | 4.57.0 |
| D45 | Bekannter Barcode | Sofort Mengen-Fenster, auch offline. | ja | bleibt | Ernährung | 4.57.0 |
| D46 | Unbekannter Barcode | „Wird gesucht“ (abbrechbar), OFF de dann weltweit, 9 s; Editor vorbefüllt inkl. Portionen; sonst leer. | ja | bleibt | Ernährung | 4.57.0 |
| D47 | Netto-Analyse | Name, Zutaten mit Gramm; Zutat über Suche, „Werte“ (einmalig) oder Scan. | ja | bleibt | Ernährung | 4.57.0 |
| D48 | Zutaten ändern | Name/100-g-Werte bearbeiten, entfernen ohne Rückgängig; Enter springt weiter, speichert nicht. | ja | bleibt | Ernährung | 4.57.0 |
| D49 | Brutto und Netto | Netto = Brutto vorbelegt, „Wieder Brutto übernehmen“, Verlust/Zunahme in %, Werte je 100 g. | ja | bleibt | Ernährung | 4.57.0 |
| D50 | Netto-Vorschau und Prüfung | Gesamtwerte, „Danach“, Menge; Name, Zutat, Gramm bis 50000, Netto größer 0, unmögliche Werte abgelehnt. | ja | bleibt | Ernährung | 4.57.0 |
| D51 | Netto speichern | „Speichern & eintragen“ oder „Speichern“; als Rezept mit Portion „Ganzes Gericht“. | ja | bleibt | Ernährung | 4.57.0 |
| D52 | Angefangenes Gericht | Neuer Entwurf wird automatisch gesichert (auch beim Verlassen), fortgesetzt oder verworfen. | ja | bleibt | Ernährung | 4.57.0 |
| D53 | Rezept ändern/kopieren | Bearbeiten ohne Eintragen oder „(Kopie)“; alte Einträge bleiben. | ja | bleibt | Ernährung | 4.57.0 |
| D54 | Daily-Fenster | Für angezeigten Tag: fällige abhaken/enthaken, Stift zum Ändern (`nutri-dailies`). | ja | bleibt | Ernährung | 4.57.0 |
| D55 | Nicht fällige Dailys | Gesperrt, mit „Wieder …“ oder „Startet am …“. | ja | bleibt | Ernährung | 4.57.0 |
| D56 | Standard-Daily | „Creatine“ täglich; alte Creatine-Haken werden übernommen. | ja | bleibt | Ernährung | 4.57.0 |
| D57 | Daily anlegen/ändern | Name bis 60 mit Vorschlägen; täglich, alle 2–90 Tage oder Wochentage; Startdatum; Vorschau 3 Termine. | ja | bleibt | Ernährung | 4.57.0 |
| D58 | Daily löschen | Mit Rückfrage, Verlauf der Haken weg, kein Rückgängig. | ja | bleibt | Ernährung | 4.57.0 |
| D59 | Fenster-Bedienung im Tab | Schließen per X, Hintergrund, Ziehen, Zurück-Taste; Fenster stapeln sich. | ja | bleibt | Ernährung | 4.57.0 |


## Ernährung Übersicht

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| U1 | Körper-Kurzkarte | Gewicht, Trend je Woche, Verbrauch Training/Ruhe, Grundlage; Tipp zu Körper (`goto-body`). | ja | bleibt | unter dem Verlauf (Etappe 4: Körper) | 4.57.0 |
| U2 | Zeitraum | 7, 30, Alle oder eigener (`nutri-range`). | ja | bleibt | Ernährung | 4.57.0 |
| U3 | Eigener Zeitraum | Von/bis (Start 14 Tage), vertauscht wird gedreht, höchstens heute. | ja | bleibt | Ernährung | 4.57.0 |
| U4 | Durchschnitt | Nur Tage mit Einträgen; 5 Werte gegen Ø-Ziel mit %-Balken. | ja | besser | heute zählt erst, wenn der Tag vorbei ist | 4.57.0 |
| U5 | Eiweiß pro kg und Bilanz | Ø g/kg, Ziel g/kg, kcal-Bilanz zur Zielsumme. | ja | bleibt | Ernährung | 4.57.0 |
| U6 | Diagramm | Wert wählbar (`nutri-metric`), Ziel-Stufenlinie, über Ziel markiert; ab 62 Tagen Wochenmittel. | ja | besser | Wert über die Durchschnitte wählen | 4.57.0 |
| U7 | Balken antippen | Zeigt Wert (`nutri-bar`). | ja | bleibt | Ernährung | 4.57.0 |
| U8 | Tageswerte | Aufklappbare Liste, 30 je Seite (`nutri-log-more`). | ja | umgebaut | 14 Tage, dann je 30 mehr | 4.57.0 |
| U9 | Tag aufklappen | Makros gegen Ziel, Einträge, erledigte Dailys (`nutri-log-toggle`). | ja | umgebaut | Tages-Fenster statt Aufklappen | 4.57.0 |
| U10 | Tag öffnen | Springt ins Tracking (`nutri-open-day`). | ja | bleibt | Ernährung | 4.57.0 |
| U11 | Leere Übersicht | Hinweis mit „Zum Tracking“. | ja | bleibt | Ernährung | 4.57.0 |


## Plan & Übungen

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Unterbereiche | Training, Übungen, Ernährung (`plan-tab`). | nein | geändert | Plan, Unterseiten statt Umschalter; Ziele unter Ernährung | – |
| P2 | Wochentag aus Namen | „Montag – …“ setzt Vorschlag für den Tag; Erklärung sichtbar. | nein | geändert | Plan › Tag › ⋯, Knöpfe Mo bis So; im Namen gespeichert wie bisher | – |
| P3 | Tageskarten | Wochentags-Marke, „Heute“, aufklappen (`plan-toggle`). | nein | geändert | Plan, Liste der Woche; ein Tag ist eine eigene Seite | – |
| P4 | Tag anlegen | Name, Schalter Pausentag; wird nach Wochentag einsortiert (`plan-add-day`). | nein | geändert | Plan, „Trainingstag“ | – |
| P5 | Tag ändern | Umbenennen/Art, hoch, runter, löschen (min. 1 Tag, Verlauf bleibt) (`plan-day-menu`). | nein | bleibt | Plan › Tag › ⋯ | – |
| P6 | Übung zum Tag | Übung wählen, Zielsätze 1–12 (`plan-add-item`). | ja | geändert | Plan › Tag, Satzzahl wird vorgeschlagen | 4.57.0 |
| P7 | Übung im Plan | Sätze ändern, dauerhaft tauschen, hoch/runter, entfernen mit Rückgängig (`plan-item-menu`). | nein | geändert | Plan › Tag, Tipp auf die Übung: ein Dialog für alles | – |
| P8 | Ziehen zum Sortieren | Mit automatischem Scrollen. | nein | bleibt | Plan › Tag | – |
| P9 | Übung anlegen | Name, Muskelgruppe, Nebenmuskeln, erstes Gerät, kg/Pin, Körpergewicht. | ja | bleibt | Plan › Übungen und Geräte | 4.57.0 |
| P10 | Körpergewicht-Einstellung | Anteil 1–200 %, Kleidung 0–20 kg, Gürtel +1 kg, Vorschau; nur bei kg. | ja | bleibt | Übung oder Gerät bearbeiten | 4.57.0 |
| P11 | Übung bearbeiten | Name, Gruppe, Nebenmuskeln, Körpergewicht. | ja | bleibt | Plan › Übungen und Geräte › Übung | 4.57.0 |
| P12 | Übung löschen | Rückfrage mit Zahlen; Verlauf bleibt lesbar; aus Plan entfernt. | nein | bleibt | Plan › Übungen und Geräte › Übung | – |
| P13 | Übungsbibliothek | Nach Muskelgruppe, aufklappen, Marken, „Neue Übung“. | nein | geändert | Plan, Knopf links oben, mit Suche und eigener Seite je Übung | – |
| P14 | Gerät anlegen | Name, Einheit, Körpergewicht, Einstell-Notiz (`lib-add-machine`). | ja | bleibt | Plan › Übungen und Geräte › Übung | 4.57.0 |
| P15 | Gerät bearbeiten | Name, Notiz, Einheit (gilt auch für alte Sätze), Körpergewicht. | ja | bleibt | Plan › Übungen und Geräte › Übung | 4.57.0 |
| P16 | Gerät löschen | Verlauf behält Namen; letztes Gerät wird durch „Standard-Gerät“ ersetzt. | nein | bleibt | Plan › Übungen und Geräte › Übung › Gerät | – |


## Ziele

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| Z1 | Tagesziele Ernährung | 5 Felder (leer = keins), Speichern beim Verlassen mit Meldung; „2.500“ erlaubt. | ja | verschoben | Ernährung › ⋯ › Tagesziele | 4.57.0 |
| Z2 | Trainingstag-Ziel | Schalter; leere Felder nehmen Ruhetag-Werte; zeigt Art von heute (`nutri-goal-train`). | ja | besser | zweite Spalte in der Zieltabelle | 4.57.0 |
| Z3 | Gültig ab heute | Frühere Tage behalten ihr Ziel; „Gültig seit“, ⓘ. | ja | verschoben | Ernährung › Ziele | 4.57.0 |
| Z4 | Ziel-Historie | Aufklappbar (`nutri-goal-hist`). | ja | verschoben | Ernährung › Ziele | 4.57.0 |
| Z5 | Was ist ein Trainingstag | Training gespeichert oder heute Satz abgehakt; heute/Zukunft nach Wochenplan; Vergangenheit ohne Eintrag = Ruhetag. | ja | verschoben | Ernährung › Ziele | 4.57.0 |


## Daten/Backup

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Backup-Status | Alter der letzten Sicherung, Warnung ab 30 Tagen (7 im iPhone-Tab). | ja | geändert | Einstellungen oben, dazu Punkt am Reiter und Zeile im Plan | 4.57.0, iPhone nachgestellt |
| B2 | Alter Ersatzspeicher | Fund ansehen: übernehmen, ausblenden oder später (`ls-rescue`). | ja | bleibt | Einstellungen | 4.57.0 |
| B3 | Backup sichern | Speichern unter, Teilen, Herunterladen, als Text teilen/kopieren/anzeigen, Android-App-Brücke (`backup-export`). | ja | bleibt | Einstellungen | 4.57.0, Teilen/Speichern nachgestellt |
| B4 | In Teilen kopieren | Für große Backups; zusammengesetzt wieder ladbar. | ja | bleibt | Einstellungen › Backup sichern | 4.57.0 |
| B5 | Ehrliche Bestätigung | Zählt erst, wenn bestätigt („Ist die Datei angekommen?“). | ja | bleibt | Einstellungen › Backup sichern | 4.57.0 |
| B6 | Backup aus Datei oder Text | `backup-file`, `backup-paste`; ungültig: Meldung; Umbrüche werden toleriert. | ja | bleibt | Einstellungen | 4.57.0 |
| B7 | Laden: Auswahl | Ernährung zusammenführen oder alles ersetzen oder abbrechen; Vorher/Nachher-Zahlen und verworfene Datensätze. | ja | bleibt | Einstellungen › Backup laden | 4.57.0 |
| B8 | Alte Backups | Fehlen Ernährung oder Teile davon, bleiben vorhandene Daten erhalten. | ja | bleibt | Einstellungen › Backup laden | 4.57.0 |
| B9 | Ernährung & Körper hinzufügen | Mehrere Dateien/Text: JSON, IRONLOG-Backup, Samsung-Health-CSV; Vorschau, Doppelte übersprungen (`nutri-import`). | ja | bleibt | Einstellungen | 4.57.0 |
| B10 | Import-Regeln | Check-ins füllen nur Lücken; Ziele, Profil, Gewichtsziel nur, wenn noch keine da. | ja | bleibt | Einstellungen | 4.57.0 |
| B11 | Sicherung vor Update | Als Datei, zurückspielen (Rückfrage, Neustart) oder entfernen (`preupdate-open`). | ja | bleibt | Einstellungen | 4.57.0 |
| B12 | Farbschema | 9 Schemata, je Gerät gespeichert, nicht im Backup; Samsung-Internet-Hinweis (`theme`). | nein | geändert | Einstellungen › Farbschema, Dialog mit Vorschau | – |
| B13 | App neu laden | `app-reload`. | nein | bleibt | Einstellungen, wenn eine neue Version da ist | – |
| B14 | App installieren | Knopf oder Anleitung iOS/Android, Status „installiert“ (`install-app`, `install-help`). | nein | bleibt | Einstellungen | – |
| B15 | Speicher-Status | Anzeige, ob dauerhaft gespeichert wird. | ja | bleibt | Einstellungen | 4.57.0 |
| B16 | Demo-Daten | 32 Beispiel-Einheiten hinzufügen (Rückfrage), entfernen (`demo-toggle`). | nein | bleibt | Einstellungen | – |
| B17 | Verlauf löschen | Erst Backup oder direkt löschen; kein Rückgängig (`clear-sessions`). | nein | geändert | Einstellungen › Daten löschen | – |
| B18 | Ernährung & Körper löschen | Mit Rückfrage (`nutri-clear`). | ja | geändert | Einstellungen › Daten löschen | 4.57.0 |
| B19 | Werkseinstellungen | Zwei Stufen, alles zurück auf Start-Plan (`factory-reset`). | nein | geändert | Einstellungen › Daten löschen | – |
| B20 | Version und Neuigkeiten | „Was ist neu?“ und Datenzahlen (`changelog`). | nein | bleibt | Einstellungen › App | – |
| B21 | Nach Updates suchen | Feste Zeile, sieht sofort nach; Ergebnis darunter, bei neuer Version Tipp zum Neustart (`update-check`). | nein | neu | Einstellungen › App | 8.1.0 |


## App-weit

| Nr. | Funktion | Was sie genau kann (auch Randfälle) | Pflicht | Urteil | Neuer Ort | Geprüft |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Offline | App startet ohne Netz; Netz nur für Open Food Facts. | ja | bleibt | überall | 4.57.0 |
| A2 | Update | Meldung „Neue Version – Neu starten“; Prüfung beim Zurückkehren (höchstens alle 30 min) und Zeile unter Daten. | ja | bleibt | Meldung und Einstellungen | 4.57.0 |
| A3 | Fünf Tabs | Training, Statistik, Ernährung, Plan, Daten; Scrollposition je Tab; aktiven Tab tippen scrollt nach oben. | nein | geändert | Training, Ernährung, Körper, Fortschritt, Plan | – |
| A4 | Zurück-Taste | Schließt oberstes Fenster; von anderen Tabs erst zum Training. | ja | bleibt | überall, auch für Unterseiten | 4.57.0 |
| A5 | Fenster | X, Hintergrund, Griff herunterziehen, Escape; Fokus kommt zurück; Hintergrund gesperrt. | ja | bleibt | überall | 4.57.0 |
| A6 | Dialoge und Formulare | Bestätigen, Auswählen, Menü, Formular mit Pflichtfeldern und +/−-Feldern. | ja | bleibt | überall | 4.57.0 |
| A7 | Meldungen | 4 s, mit Aktion 10 s; neues Fenster räumt sie weg; Rückgängig-Knopf. | ja | bleibt | überall | 4.57.0 |
| A8 | Sofort speichern | Beim Verlassen oder Ausblenden werden Entwürfe gesichert. | ja | bleibt | überall | 4.57.0 |
| A9 | Speicherfehler | Meldung bei fehlgeschlagenem Schreiben; Daten bleiben unverändert. | ja | bleibt | überall | 4.57.0 |
| A10 | Mehrere Fenster | Veraltetes Fenster lädt neu, außer bei offener Eingabe; Farbschema wird mitgezogen. | ja | bleibt | überall | 4.57.0 |
| A11 | Tageswechsel | Nach langer Pause wird heute geöffnet (ohne offenes Fenster). | nein | bleibt | überall | – |
| A12 | Dauerhafter Speicher | Wird beim Browser angefragt. | ja | bleibt | überall | 4.57.0 |
| A13 | Willkommen | Einmalige Meldung beim ersten Start. | nein | geändert | beim ersten Start, neuer Text | – |
| A14 | Fehlerbildschirm | Bei Startfehler mit „Neu laden“; Aktionsfehler als Meldung. | ja | bleibt | überall | 4.57.0 |
| A15 | Tastatur und Safe Areas | Fenster bleiben über der Bildschirmtastatur; Eingaben mindestens 16 px. | ja | bleibt | überall | 4.57.0 |


## Verhalten, das man leicht vergisst

**Training**
- Graue Werte sind nur Vorschau. Gespeichert wird erst mit Haken oder über „Alle speichern“.
- Beim Nachtragen älterer Tage zählen nie spätere Werte, außer es gibt gar keine früheren.
- Aufwärm- und Arbeitssätze werden getrennt nach ihrer Reihenfolge zugeordnet.
- Es entstehen mindestens so viele Zeilen wie Zielsätze, mehr, wenn letztes Mal mehr gemacht wurden.
- Körpergewicht: Das Feld enthält nur den Zusatz (leer = 0). Gespeichert werden Gesamtlast, Basis und Zusatz; die Basis bleibt beim Bearbeiten fest.
- Pin und kg werden nie gemischt oder ins Volumen addiert (Volumen nur kg).
- Eine gespeicherte Einheit kennt Namen und Einheit auch, wenn Übung oder Gerät gelöscht wurden.
- Zweite Einheit am selben Tag: Der andere Entwurf bleibt beim Speichern erhalten.
- Timer startet nicht automatisch bei Pausentagen, beim Bearbeiten oder wenn schon Zeit erfasst ist.
- Wer den Timer selbst startet, behält ihn auch ohne abgehakte Sätze.
- Skip-Spruch wörtlich: „Weak stay weak, skip halt du skinny bitch.“

**Kalender und Ziele**
- Im Kalender zählt ein Training immer vor Skip/Krank am selben Tag.
- Der Kalender kennt weder automatische Ruhetage noch „nachgeholt“ (nur der Wochenstand). BAUPLAN 2.6 verlangt beides neu.

**Ernährung**
- Einträge speichern ihre 100-g-Werte selbst. Ändern oder Löschen eines Lebensmittels ändert alte Tage nicht.
- Ziele gelten ab dem Tag der Änderung.
- Online-Treffer und Scans werden erst nach dem Prüfen gespeichert.
- Der Filter im Suchfenster bleibt gemerkt.

**Daten**
- Backup-Format `IRONLOG_GYM_TRACKER` v10; neue Felder nur optional.
- Entwürfe stehen im Backup nur, wenn wirklich etwas eingetragen wurde.
- Mahlzeiten-Vorlagen (`nutriTemplates`) haben keine Oberfläche mehr, müssen aber in Speicher und Backup erhalten bleiben.
