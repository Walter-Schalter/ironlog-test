# Prüfrunde 26 an 4.43.0 (06 · Prüfen)

Stand: `origin/main` 71c1fd0 in `claude/ironlog-06-pruefen`. Kein App-Code geändert. Chromium, Demo- und eigene Testdaten, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Zwei Kleinigkeiten.

Tests: `npm test` 289/289, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.43.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## 1. Geänderte Stellen, nachgerechnet und neben 4.7.2 bedient
- Längste Serie: 8 Wochen, obwohl sie länger als zwölf Wochen zurückliegt; laufende Serie 6 über den Jahreswechsel; nach Pause gerissen, der Bestwert bleibt. 4.7.2 zeigte hier nur „Best: 6“ (12 Wochen).
- Bewegt in 28 Tagen: 11,4 t und +70 % (4.7.2 gleich), nach vier Wochen 2,3 t und −80 %. Nur Kilo-Geräte, Aufwärmsätze zählen nicht, Dropstufen zählen.
- Übungseinheiten: Maximum und Volumen bei kg, Pin und Körpergewicht (+5 und −10) stimmen mit der Nachrechnung.
- Bei 320 px mit sehr großer Schrift und im Schema Papier nichts abgeschnitten.

## 2. Teilfunktionen aller „bleibt“-Zeilen
Training, App-weit, Ernährung, Körper, Plan und Einstellungen: **keine fehlende Teilfunktion**, außer der Kleinigkeit 1.

## Kleinigkeiten
1. U1, Körper-Kurzkarte unter Ernährung › Verlauf: Ruhetag-Wert und Grundlage („26 Tage, 14 Trainings, Bilanz“) stehen nicht mehr auf der Karte, erst einen Tipp weiter unter Körper. 4.7.2 zeigte sie auf der Karte.
2. A9, in 4.7.2 genauso: Ist der Speicher defekt und wird innerhalb von 8 Sekunden abgeschlossen, steht „Abgeschlossen“ statt der Fehlermeldung, obwohl nichts gespeichert wurde.

## Nicht geprüft
- Echtes Handy oder iPhone, echte Tastatur, Zurück-Geste.
- Kamera, Barcode, Zwischenablage und Online-Suche nur mit gestellten Antworten.
- B2 (alter Ersatzspeicher) und B10 (Import-Regeln) nur über die Browser- und Logik-Tests; B3 Android-App-Brücke und B14 Status „installiert“ gar nicht.
