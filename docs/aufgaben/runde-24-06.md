# Prüfrunde 24 an 4.41.0 (06 · Prüfen)

Stand: `origin/main` cc4193e in `claude/ironlog-06-pruefen`. Kein App-Code geändert. Chromium, Demo-Daten um 28 Tage verschoben (heute Mo 11.01.2027) oder gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Eine Kleinigkeit.

Tests: `npm test` 289/289, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.41.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## 1. Geänderte Stellen
- Verlauf im Januar, Oktober und November 2027, bei 320, 360 und 390 px und großer Schrift: nichts überlappt, Jahreszahl klein erst nach 300 Tagen, eigener Zeitraum 28.12.–05.01. nachgerechnet.
- „1 weiteres“ und „2 weitere“: auch mit nachgeholtem Vorwochen-Training richtig.

## 2. Pflichtpunkte BAUPLAN Abschnitt 2 (Januar 2027)
Ernährung, Training, Kalender („Offen“ nur Verpasstes, Neujahr nachgeholt), Pause klein und blass, Skip-Spruch wörtlich: geht, Zahlen gleich der Datenbank.

## 3. Lücken aus früheren Runden
- Training über Mitternacht an Silvester: bleibt beim 31.12., „Heute“ führt zum 1.1., gespeichert unter 31.12. mit 30 Minuten.
- Daily „alle 2 Tage“ bleibt über Jahreswechsel und beide Zeitumstellungen 2027 im Takt.

## Kleinigkeit
Ernährungs-Verlauf, eigener Zeitraum, 360 px und sehr große Schrift: in den Datumsfeldern ist die Jahreszahl abgeschnitten (hier im US-Format des Testbrowsers, auf dem Handy nicht geprüft).

## Nicht geprüft
Echtes Handy oder iPhone, Kamera und Online-Suche, eigenes Lebensmittel bis zum Speichern und Dropsätze im Januar (in früheren Runden im Dezember), Backup und offline (Runden 21 und 22).
