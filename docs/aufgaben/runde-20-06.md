# Prüfrunde 20 an 4.37.0 (06 · Prüfen)

Stand: `origin/main` d34e7b9 in `claude/ironlog-06-pruefen` eingemischt. Kein App-Code geändert. Chromium, Demo-Daten oder leere App, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Zwei Kleinigkeiten, eine davon ist eine Frage an die Leitung (Eiweiß bei hohem Gewicht).

Tests: `npm test` 287/287, `npm run test:e2e` 100/100, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.37.0: 35 Haken, nur die zwei erwarteten Abweichungen (`appVersion`, ergänztes `nutriCreatine`).

## 1. Ziel ausrechnen
- Alle Richtungen und Tempos bedient, mit und ohne „An Trainingstagen mehr essen“: Zahlen passen zueinander.
- Übernehmen: Ernährung zeigt am Ruhetag 2.000, am Trainingstag 2.250, Körper nennt den Schnitt 2.143 (nachgerechnet).
- Rückgängig: Ziele wertgleich wie vorher (nur die leeren Trainingsfelder alter Ziele stehen als `null` statt `{}`). Zweimal übernommen am selben Tag, dann Rückgängig: das erste Ziel steht wieder da.
- Untergrenze (150 cm, 44 kg und 160 cm, 52 kg): 1.200 kcal, Hinweis mit echtem Tempo, Datum dazu (Mitte Juli 2027), bei 320 px lesbar.
- Sehr hohes Gewicht (200 cm, 180 kg, Ziel 90): „reicht dieses Ziel allein nicht“ statt eines falschen Datums.

## 2. Jahreswechsel
Demo-Daten um 14 Tage verschoben, dann 28.12.2026 bis 4.1.2027 Tag für Tag über die Oberfläche genutzt.
- Wochenstreifen, „Diese/Letzte Woche“ (28. Dez. – 3. Jan.), Vergleich mit der Vorwoche, KW 53 und KW 1, Kalender Dezember und Januar, Nachholen am 3.1.: richtig.
- Essens-Serie 19 und 16 Wochen in Folge: gegen die Datenbank nachgerechnet, stimmen.
- Aufgefallen, aber so gewollt: Eine zusätzliche Push-Einheit am Sa. 2.1. zählt am Mo. 4.1. als „Schon erledigt“ (vorgezogen, `docs/umbau/RECHNUNGEN.md`).

## 3. Ein Monat eines normalen Nutzers
1. bis 30.9. komplett über die Oberfläche (30 Wiegungen, 60 Essen, 16 Einheiten, 1 Skip). Sätze, Essen je Tag, Gewichte, Wochenseite, Muskeln, Kalender, Übungsseite, Ernährungs-Verlauf und Körper gegen die Datenbank gleich. Trendgewicht und Tagesverbrauch nur auf Plausibilität.

## 4. Zwei Jahre Daten
414 Einheiten, 7.315 Essen, 673 Gewichte (direkt im App-Format gesetzt).
- Alle gemessenen Seiten öffnen in höchstens 80 ms, mit 4x gebremstem Rechner in höchstens 326 ms. Neustart 247 ms bzw. 650 ms.
- Backup 2.515.769 Bytes; per Datei und per Einfügen in eine leere App inhaltlich gleich zurück.

## Kleinigkeiten
1. **Ziel ausrechnen, Eiweiß:** Ohne bisheriges Ziel gilt 2 g je Kilo Körpergewicht ohne Obergrenze. Bei 180 kg schlägt die App 360 g Eiweiß und 160 g Fett vor. Rechnerisch richtig, als Empfehlung sehr hoch. In 4.7.2 gab es die Funktion nicht.
2. **Ernährungs-Verlauf „Alle“:** An einem Montag besteht der letzte Wochenbalken nur aus dem angefangenen Tag und wirkt niedrig (mit 4.7.2 nicht verglichen).

## Nicht geprüft
Echtes Handy oder iPhone, „Speichern unter“, die 17 Backup-Teile einzeln kopieren, Trainingsdauer über die gestellte Uhr, voller Speicher (Runde 19), andere Farbschemata und große Schrift.
