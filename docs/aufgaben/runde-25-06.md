# Prüfrunde 25 an 4.42.0 (06 · Prüfen)

Stand: `origin/main` 66797da in `claude/ironlog-06-pruefen`. Kein App-Code geändert. Chromium, Demo-Daten, vervielfacht auf zwei Jahre, gestellte Uhr.

## Urteil

**Nichts Nennenswertes gefunden.** Keine fehlende Option und keine im üblichen Gebrauch engere Grenze in Training, Ernährung, Körper, Plan, Einstellungen und Backup.

Tests: `npm test` 289/289, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.42.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## 1. Mengen, Grenzen, Auswahllisten gegen 4.7.2
4.7.2 wurde im Code verglichen, nicht noch einmal bedient.
- **Gleich:** Partials 0 bis 5, Zielsätze 1 bis 12, Wochenziele 0 bis 60, Trainingsdauer 0 bis 360, Uhr-Obergrenze 3,5 Stunden, Einstell-Notiz 120 Zeichen, Körpergewicht-Anteil 1 bis 200 % und Kleidung 0 bis 20 kg, Suche in der Übungsauswahl ab 13, Wiedereinstieg 3 Stunden, iPhone-Hinweis 14 Tage, Backup-Teile, Grenzen in Ernährung und Körper.
- **Weiter:** Daily-Abstand 2 bis 90 Tage (vorher 30), Gewichtsdiagramm 8 Wochen, 6 Monate, Alles, Recap bis 7 Übungen (vorher 5).
- **Anders, ohne Verlust:** „Was ist neu?“ zeigt 5 Versionen und dahinter „Ältere Versionen“.

## 2. Geänderte Stellen (bedient, 390 px und 320 px mit sehr großer Schrift)
- Wochentitel: Liste mit allen 126 Wochen mit Training plus der laufenden, zurück bis Juli 2024, älteste wählbar.
- „Vergleichen mit“: alle Wochen wählbar, Knopf zeigt bei alten Wochen das Jahr („Woche 30/24“), bleibt beim Wochenwechsel erhalten.
- Jahr bei alten Tagen (Uhr November 2027): „Zuletzt“, frühere Einheiten, Kraft, Körper, Gewichtsziele stehen mit Jahr, nichts abgeschnitten gesehen.

## Kleinigkeiten
1. Enger als 4.7.2, nur bei Werten, die niemand trainiert: Last über 2.000 kg und mehr als 999 Wiederholungen werden abgelehnt (laut Code).
2. Neu seit 4.18.0 und im CHANGELOG: Die Trainingsuhr endet auch nach 90 Minuten ohne Haken, nicht erst nach 3,5 Stunden.

## Nicht geprüft
4.7.2 im Browser für diese Grenzen, Kamera und Online-Suche, echtes Handy oder iPhone. Statistik und Verlauf vergleicht 05.
