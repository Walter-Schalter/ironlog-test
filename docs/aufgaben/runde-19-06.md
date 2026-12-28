# Prüfrunde 19 an 4.36.1 (06 · Prüfen) und Liste für die Abnahme

Stand: `origin/main` 186b670 in `claude/ironlog-06-pruefen` eingemischt. Kein App-Code geändert. Chromium 390 px, Demo-Daten oder leere App, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Von 180 Pflichtfunktionen: 140 gehen, 40 sind anders gelöst, 0 fehlen.

Tests: `npm test` 287/287, `npm run test:e2e` 99/99. `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.36.1: Update und Backup kommen an, die zwei Abweichungen (`appVersion`, ergänztes `nutriCreatine`) sind erwartet.

## Unübliche Wege

- Zurück-Taste schließt jedes geprüfte Fenster, ohne etwas zu speichern; von anderen Reitern geht es zum Training.
- Neu laden oder Seite schließen mitten im Satz: die Eingabe ist noch da.
- Tippfehler lassen sich korrigieren; unsinnige Werte werden gemeldet.
- Rückgängig nach Satz, Drop-Stufe, Einheit, Plan-Übung, Eintrag, Lebensmittel, Check-in, Zwischenziel und Gewichtsziel: Werte wie vorher.
- Zwei offene Fenster: Speichern im alten Fenster überschreibt nichts, was im neuen dazukam.
- Voller Speicher: Meldung, alte Daten bleiben.

## Kleinigkeiten

- Schnell-Eintrag ausfüllen, dann Zurück oder X: Eingabe ohne Hinweis weg (4.7.2 ebenso).
- Schnell-Eintrag, Mengen-Fenster oder Zielfeld ausfüllen und neu laden, ohne das Feld zu verlassen: nichts gespeichert.
- Geräte-Editor: Zurück-Taste verwirft Getipptes ohne Rückfrage.
- Übung, Gerät, Trainingstag, Daily löschen und „Daten löschen“: Rückfrage, aber kein Rückgängig.
- Einheit nur mit Aufwärmsatz: Kalender sagt „ohne Werte abgehakt“, Training „nur aufgewärmt“.
- Körper-Eingabe mit einem Datum nach heute: wird ohne Hinweis unter heute gespeichert (die Datumswahl auf dem Handy lässt spätere Tage nicht zu).
- „Links/rechts getrennt“ bleibt an, sobald je getrennt gemessen wurde (wie 4.7.2).

## Nicht geprüft

Echtes Handy (Galaxy, iPhone): Tastatur, Zurück-Geste, Zwischenablage-Freigabe. Echte Kamera, echtes Open Food Facts, UPC-E. Android-App-Brücke (nur automatischer Test). „Speichern unter“ und „Teilen“ nur nachgestellt. 320 px, große Schrift und alle Farbschemata in dieser Runde nicht (Runden 16 und 18).

## Alle 180 Pflichtfunktionen

| ID | Name | Ergebnis | Bei „anders gelöst“: wo oder wie |
| --- | --- | --- | --- |
| T7 | Entwurf je Datum und Tag | geht |  |
| T11 | Speicher-Warnung | geht |  |
| T15 | Skip/Krank-Karte | geht |  |
| T17 | Letzte Werte vorausgefüllt | geht |  |
| T18 | Zeile „Zuletzt“ | geht |  |
| T19 | Satz abhaken | geht |  |
| T20 | Haken entfernen | geht |  |
| T21 | Last und Wdh. eingeben | geht |  |
| T22 | Tastatur-Ablauf | geht |  |
| T23 | Partials | geht |  |
| T24 | Satzart | geht |  |
| T25 | Nach unten kopieren | geht |  |
| T26 | Satz hinzufügen | geht |  |
| T27 | Satz entfernen | geht |  |
| T28 | Drop-Stufen | anders gelöst | Stufen hinzu/weg wie beschrieben, Entfernen jetzt mit „Rückgängig“. |
| T29 | Gerät wählen | geht |  |
| T30 | kg/Pin umschalten | anders gelöst | Tipp auf den Spaltenkopf kg/Pin öffnet „Was steht auf dem Gerät?“, Wahl der Einheit, dann Meldung mit „Rückgängig“ (zwei Tipps statt einem). |
| T31 | Einstell-Notiz | geht |  |
| T32 | Körpergewicht mitrechnen | geht |  |
| T33 | Basis anpassen | geht |  |
| T34 | Vorwerte übernehmen | geht |  |
| T35 | Übung tauschen | geht |  |
| T36 | Übung/Gerät aus der Karte bearbeiten | geht |  |
| T39 | Spontane Übung | geht |  |
| T40 | Übungs-Auswahl | geht |  |
| T43 | Trainingszeit starten | geht |  |
| T44 | Timer-Menü | anders gelöst | Anhalten, Minuten anpassen, Zurücksetzen über Tipp auf die Zeit; ohne Haken Stopp bei 3:30:00, mit Haken endet die Zeit beim letzten Haken, wenn 90 Minuten nichts kam. |
| T46 | Abschließen | anders gelöst | Unten „Training abschließen“ bzw. „Speichern“; „Tag ohne Sätze abhaken“ ersetzt durch „Skip“/„Krank“. |
| T47 | Unvollständige Zeilen | geht |  |
| T48 | Nicht abgehakte Sätze | geht |  |
| T50 | Skip oder Krank | geht |  |
| T52 | Gespeicherte Einheit ändern | geht |  |
| T55 | Planänderung während Training | geht |  |
| S10 | Wochenplan-Abgleich | geht |  |
| V2 | Monats-Zahlen | anders gelöst | Erledigt, Offen, Quote als Kacheln unter dem Kalender; Skip-/Krank-Zahl unter dem Monatsnamen. |
| V3 | Tageszellen | anders gelöst | Kürzel, Zeichen und Legende da; kein ⓘ und kein Pausen-Zeichen, die Erklärung zur Quote steht als Satz unter den Kacheln. |
| V4 | Offen-Regel | anders gelöst | Offen ist nur ein verpasstes Training (z. B. 24.11.), Pausentage nicht (Bauplan 2.6). |
| V5 | Tag antippen | geht |  |
| V6 | Pausentag nachtragen | anders gelöst | Kein „Als Pausentag abhaken“; Pausentage zählen von selbst, leerer Tag bietet Nachtragen (Trainingstag oder „Selbst eintragen“). |
| V12 | Bearbeiten/Öffnen | geht |  |
| K1 | Gewicht-Kachel | geht |  |
| K2 | Trendgewicht | anders gelöst | Körper: Diagramm mit Messpunkten und Trend, wählbar 8 Wochen, 6 Monate, Alles. |
| K3 | Geschätzter Tagesverbrauch | anders gelöst | Körper, zweite Karte; Ø Bilanz und Hinweis zu vergessenen Einträgen stehen unter „So wird gerechnet“. |
| K4 | Verbrauch: Datenregeln | anders gelöst | Körper, zweite Karte: mit Größe, Geschlecht und Gewicht sofort ein Startwert; die 800-kcal-Regel nur als Text gesehen. |
| K5 | Größe und Geschlecht | geht |  |
| K6 | So wird gerechnet | geht |  |
| K7 | Neuer Check-in | geht |  |
| K8 | Maße | geht |  |
| K9 | Links/rechts getrennt | geht |  |
| K10 | Eingabehilfe | anders gelöst | Letzte Werte grau, Unterschied beim Tippen; kein Foto-Tipp. |
| K11 | Gleicher Tag | geht |  |
| K12 | Check-in bearbeiten und löschen | geht |  |
| K13 | Aktuelle Maße | anders gelöst | Körper › Maße steht offen da; Tipp auf ein Maß zeigt den Verlauf. |
| K14 | Check-in-Liste | anders gelöst | Körper › Alle Check-ins: 40 Zeilen, dann „ältere zeigen“. |
| K18 | Gewichtsziel | geht |  |
| K19 | Zwischenziele | geht |  |
| K20 | Ziel-Prognose | anders gelöst | Unsichere Prognose steht als „ca. 5 Wochen“ statt als Datum. |
| N1 | Kopf | anders gelöst | Kopf zeigt Datum mit Trainingstag und Serie, keine Eintragsanzahl; „Heute“ geht; Verlauf über das Diagramm-Symbol. |
| N2 | Ladefehler | geht |  |
| N3 | Datum blättern | anders gelöst | 7-Tage-Leiste und Wischen; vorwärts an heute gesperrt. |
| N4 | Datum wählen | anders gelöst | Kalender per Tipp aufs Datum, höchstens heute. |
| N5 | Mahlzeiten-Serie | geht |  |
| N6 | Kalorien und Eiweiß | anders gelöst | Kacheln „Noch …“ mit Ring, „Drüber“, Eiweiß darüber „Erreicht“. |
| N7 | Eiweiß pro kg | geht |  |
| N8 | Anzeige antippen | anders gelöst | Ein Tagesstand-Fenster mit Tabelle statt je Anzeige. |
| N9 | KH, Fett, Ballaststoffe | geht |  |
| N10 | Trainingstag-Ziel-Hinweis | geht |  |
| N11 | Ohne Ziele | anders gelöst | „Tagesziele festlegen“ öffnet direkt die Ziele in Ernährung. |
| N12 | Fünf Hauptknöpfe | anders gelöst | Eintragen, Schnell, Scan unten fest; Dailys und Text unter ⋯. |
| N13 | Daily-Marke | anders gelöst | Haken stehen direkt auf dem Tag. |
| N14 | Eintragsliste | anders gelöst | Nach Mahlzeiten gruppiert. |
| N15 | Uhrzeit direkt ändern | geht |  |
| N16 | Eintrag bearbeiten | geht |  |
| N17 | Leerer Tag | geht |  |
| D1 | Such-Fenster | geht |  |
| D2 | Werkzeuge im Suchfenster | anders gelöst | „Anlegen“ statt „Neu“. |
| D3 | Filter | anders gelöst | Alle/Produkte/Gerichte, nur wenn es Gerichte gibt; gemerkt bis zum Neuladen. |
| D4 | Reihenfolge eigene Lebensmittel | geht |  |
| D5 | Suche und Sortierung | geht |  |
| D6 | Trefferliste | anders gelöst | Mit üblicher Menge und „+“ zum Soforteintrag; 40 je Seite. |
| D7 | Lebensmittel-Menü ⋯ | geht |  |
| D8 | Enter in der Suche | geht |  |
| D9 | Online-Suche | geht |  |
| D10 | Online-Zustände | geht |  |
| D11 | Online-Treffer | geht |  |
| D12 | Menge: Vorbelegung | geht |  |
| D13 | Menge: Eingabe | geht |  |
| D14 | Portions-Faktor | geht |  |
| D15 | Gericht in Portionen | geht |  |
| D16 | Uhrzeit beim Eintragen | geht |  |
| D17 | Live-Vorschau | geht |  |
| D18 | „Danach heute“ | geht |  |
| D19 | Menge bis Kalorienziel | geht |  |
| D20 | Mengen-Grenze und Fehler | geht |  |
| D21 | Eintragen | anders gelöst | Meldung mit Rückgängig. |
| D22 | Eintrag ändern | geht |  |
| D23 | Nochmal eintragen | geht |  |
| D24 | Eintrag löschen | geht |  |
| D25 | Schnell-Eintrag | geht |  |
| D26 | Als Gericht merken | geht |  |
| D27 | Schnell-Eintrag bearbeiten | anders gelöst | Die Portionszahl bleibt erhalten. |
| D28 | Gemerktes Gericht bearbeiten | geht |  |
| D29 | Schnell-Eintrag antippen | geht |  |
| D30 | Import: Zwischenablage | anders gelöst | ⋯ › Nährwerte aus Text. |
| D31 | Import: Text | geht |  |
| D32 | Import: Erkennung | geht |  |
| D33 | Import: Prüfen | geht |  |
| D34 | Vortag übernehmen | geht |  |
| D35 | Eigenes Lebensmittel | geht |  |
| D36 | Doppelter Barcode | geht |  |
| D37 | Plausibilitäts-Prüfung | geht |  |
| D38 | Portionen verwalten | geht |  |
| D39 | Editor-Modi | geht |  |
| D40 | Scanner öffnen | geht |  |
| D41 | Kamera-Optionen | geht |  |
| D42 | Code-Erkennung | geht |  |
| D43 | Barcode tippen | geht |  |
| D44 | Kamera-Fehler | geht |  |
| D45 | Bekannter Barcode | geht |  |
| D46 | Unbekannter Barcode | anders gelöst | Abbrechen über das X; de, dann weltweit, je 9 s (nachgestellte Antworten). |
| D47 | Netto-Analyse | geht |  |
| D48 | Zutaten ändern | geht |  |
| D49 | Brutto und Netto | geht |  |
| D50 | Netto-Vorschau und Prüfung | geht |  |
| D51 | Netto speichern | geht |  |
| D52 | Angefangenes Gericht | geht |  |
| D53 | Rezept ändern/kopieren | geht |  |
| D54 | Daily-Fenster | geht |  |
| D55 | Nicht fällige Dailys | geht |  |
| D56 | Standard-Daily | geht |  |
| D57 | Daily anlegen/ändern | geht |  |
| D58 | Daily löschen | geht |  |
| D59 | Fenster-Bedienung im Tab | geht |  |
| U1 | Körper-Kurzkarte | anders gelöst | Unter dem Verlauf, Tipp führt zu Körper. |
| U2 | Zeitraum | geht |  |
| U3 | Eigener Zeitraum | geht |  |
| U4 | Durchschnitt | anders gelöst | Heute zählt erst nach Tagesende; Werte nachgerechnet, stimmen. |
| U5 | Eiweiß pro kg und Bilanz | geht |  |
| U6 | Diagramm | anders gelöst | Wert über die Durchschnittszeilen oder den Titel wählen. |
| U7 | Balken antippen | geht |  |
| U8 | Tageswerte | anders gelöst | 7 bzw. 14 Zeilen, dann je 30 mehr. |
| U9 | Tag aufklappen | anders gelöst | Tages-Fenster mit Tabelle, Einträgen, Dailys. |
| U10 | Tag öffnen | geht |  |
| U11 | Leere Übersicht | anders gelöst | Knopf heißt „Zum Tag“. |
| P6 | Übung zum Tag | geht |  |
| P9 | Übung anlegen | geht |  |
| P10 | Körpergewicht-Einstellung | geht |  |
| P11 | Übung bearbeiten | geht |  |
| P14 | Gerät anlegen | geht |  |
| P15 | Gerät bearbeiten | geht |  |
| Z1 | Tagesziele Ernährung | anders gelöst | Ernährung › ⋯ › Tagesziele. |
| Z2 | Trainingstag-Ziel | anders gelöst | Zweite Spalte der Zieltabelle. |
| Z3 | Gültig ab heute | anders gelöst | „Gültig seit“ mit Erklärsatz statt ⓘ. |
| Z4 | Ziel-Historie | geht |  |
| Z5 | Was ist ein Trainingstag | geht |  |
| B1 | Backup-Status | geht |  |
| B2 | Alter Ersatzspeicher | geht |  |
| B3 | Backup sichern | geht |  |
| B4 | In Teilen kopieren | geht |  |
| B5 | Ehrliche Bestätigung | geht |  |
| B6 | Backup aus Datei oder Text | geht |  |
| B7 | Laden: Auswahl | geht |  |
| B8 | Alte Backups | geht |  |
| B9 | Ernährung & Körper hinzufügen | geht |  |
| B10 | Import-Regeln | geht |  |
| B11 | Sicherung vor Update | geht |  |
| B15 | Speicher-Status | geht |  |
| B18 | Ernährung & Körper löschen | geht |  |
| A1 | Offline | geht |  |
| A2 | Update | geht |  |
| A4 | Zurück-Taste | geht |  |
| A5 | Fenster | geht |  |
| A6 | Dialoge und Formulare | geht |  |
| A7 | Meldungen | geht |  |
| A8 | Sofort speichern | geht |  |
| A9 | Speicherfehler | geht |  |
| A10 | Mehrere Fenster | geht |  |
| A12 | Dauerhafter Speicher | geht |  |
| A14 | Fehlerbildschirm | geht |  |
| A15 | Tastatur und Safe Areas | geht |  |
