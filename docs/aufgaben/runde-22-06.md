# Prüfrunde 22 an 4.39.0 (06 · Prüfen)

Stand: `origin/main` b68a86c in `claude/ironlog-06-pruefen`. Kein App-Code geändert. Chromium 390 px, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Ein Übergangsfall beim Update von 4.7.2 und ein paar Kleinigkeiten.

Tests: `npm test` 288/288, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.39.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## 1. Geänderte Stellen
- Ziel ausrechnen: Bei sehr niedrigem Ziel sinkt das vorgeschlagene Eiweiß (165 cm, 82 kg, 0,75: 130 g Eiweiß, 30 g Kohlenhydrate statt 0 g). Eigene Werte bleiben.
- Übergroßes Tagesziel: Meldung und Feld zeigen den gespeicherten Wert 20.000.
- Erstes Training nach langer Pause: klarer Text im Fortschritt.

## 2. Freier Plan, zwei Wochen
Plan über die Oberfläche ohne Wochentage angelegt, 14.–28.12. mit Auswählen, Wechseln, Abschließen, Skip, Krank, Essen, Wiegen. Kalender (7 erledigt, 1 geskippt, 1 krank, Quote 88 %), Woche (3 von 4, 6 Sätze, −2), Wochenvergleich (3 stärker), Kalorienziel an Trainingstagen (2.600 nur am Trainingstag, sonst 2.200) und der Satz „Trainierst du wie zuletzt“ passen zur Datenbank.

## 3. Ein Training mit allem
Aufwärmsatz, Partials, Dropsatz, Körpergewicht plus Zusatz, kg und Pin, Gerätewechsel, Tausch, spontane Übung, Einstell-Notiz, zweimal neu geladen. 7 Übungen, 13 Arbeitssätze: Datenbank, Verlauf, Teilen-Bild, Fortschritt, Wochenvergleich (+449 kg), Übungsseiten und Vorwerte beim nächsten Mal stimmen.

## 4. Offline und Update
- Kaltstart ohne Netz: alles Bediente läuft, keine fehlende Datei, keine externe Anfrage.
- Update von 4.7.2, 4.36.1 und 4.38.0 mit offenem Training: Daten wertgleich. Netz weg mitten im Laden (4.36.1, 4.38.0): alte Fassung läuft weiter.

## Übergangsfall (zur Einordnung)
- Schritte: 4.7.2 installiert, neue Fassung auf dem Server, App öffnen, Netz bricht mitten im Laden ab, App ohne Netz neu öffnen.
- Gesehen: App startet nicht, nur ein ungestalteter Startbildschirm mit „Ein Update wird fertig geladen … Deine Daten sind sicher.“ Mit Netz startet sie sofort, Daten wertgleich.
- Erwartet: die alte Fassung läuft weiter. Ursache ist der alte Service Worker von 4.7.2, den die neue Fassung nicht ändern kann. Betrifft den späteren Umstieg der Hauptversion.
- Möglich wäre nur, den Startbildschirm in `index.html` selbst zu gestalten.

## Kleinigkeiten
1. Ziel ausrechnen mit eigenem hohen Eiweiß (170 g, 0,75 bei 82 kg): 0 g Kohlenhydrate, darunter „Fett ist niedriger, damit noch Kohlenhydrate übrig bleiben“. Der Satz passt dann nicht.
2. Freier Plan: Training zeigt jeden Tag „Heute ist Pause“, und Skip oder Krank gibt es erst, nachdem man ein Training angetippt hat (mit 4.7.2 nicht verglichen).

## Nicht geprüft
Echtes Handy oder iPhone, installierte App, Samsung Internet, Teilen-Dialog des Systems, echte Kamera, langsames statt abgebrochenes Netz, Trainingsdauer (Uhr stand), Einheit kg/Pin umschalten, Teilen-Bild „Hell“ und „Für Fotos“.
