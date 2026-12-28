# Prüfrunde 23 an 4.40.0 (06 · Prüfen)

Stand: `origin/main` 6fb7dc9 in `claude/ironlog-06-pruefen`. Kein App-Code geändert. Chromium, Demo-Daten, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Fünf Kleinigkeiten.

Tests: `npm test` 289/289, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.40.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## 1. Geänderte Stellen
- Freier Plan, 14.–21.12.: Vorschlag ist immer das am längsten nicht gemachte Training. Wechsel und abgehakter Satz bleiben nach Neuladen. Zweites Training am Tag geht. Fortschritt: 7 Trainings, 10 Sätze, Wochenseite listet jede Einheit („noch einmal“).
- Fester Plan, Extra-Training: Zählung und „vorgezogen“ passen, die Vorwoche ändert sich beim Nachholen richtig auf 4 von 4.

## 2. Bisher offene Stellen
- Trainingsdauer mit laufender Uhr: 15:07 gemessen, angehalten bleibt stehen, gespeichert 907 Sekunden.
- kg/Pin umschalten: Zahlen und Verlauf unverändert, Rückgängig stellt zurück.
- Übungen im Plan-Tag durch Ziehen umsortiert, Netto-Analyse und Dailys-Fenster öffnen.

## 3. Große Schrift, Tastatur, Drehen, Zurück
200 % über die Browser-Schriftgröße (hochkant wirkt sie bis etwa 127 %), Tastatur nur als verkleinerte Höhe. Werte bleiben beim Drehen mit offenem Fenster, Zurück geht Stufe für Stufe, Hauptknopf und × bleiben erreichbar.

## Kleinigkeiten
1. 200 % und quer: Tagesziele zeigen „2.35“ statt „2.350“ (gespeichert ist richtig). Die installierte App ist hochkant, betrifft nur den Browser-Tab.
2. 200 % und quer: Namen der unteren Leiste gekürzt („Train…“, „Ernähr…“, „Fortsc…“).
3. 200 % und quer: Kreis um den heutigen Tag zu klein für die Zahl.
4. Fester Plan: Nur nachgeholtes Training der Vorwoche steht oben als „0 von 4 Trainings, 1 extra“, unten richtig als „nachgeholt“. „extra“ passt dafür nicht.
5. Einheiten nur mit Aufwärmsätzen stehen auf der Wochenseite in der Liste, zählen aber oben nicht mit (Liste 7 Zeilen, Zahl 3).

1 bis 3 mit 4.7.2 nicht verglichen.

## Nicht geprüft
Echtes Handy oder iPhone, echte Bildschirmtastatur und Zurück-Geste, Android-Systemschrift und Seiten-Zoom, Kamera, Satzfelder bei offener Tastatur.
