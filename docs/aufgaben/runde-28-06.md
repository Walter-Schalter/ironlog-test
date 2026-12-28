# Prüfrunde 28 · Chat 06 (Prüfen) · an 4.45.0

**Ergebnis: nichts Nennenswertes.** Die drei Funde aus Runde 27 sind behoben.

Tests: `npm test` 293/293, Browser-Tests 104/104, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## 1. Funde aus Runde 27 nachgestellt
- Nur Montag und Donnerstag im 4-Tage-Plan: jetzt „2 von 4 Trainings“, offene Tage stehen als „offen“, Quote im Kalender 43 % (3 von 7, nachgerechnet).
- Wiegen alle 10 und 14 Tage: „Trend 78,1 kg, −0,1 kg pro Woche“. Rechnerisch an 90 von 90 Tagen ein Trend bei festem Abstand von 7 bis 14 Tagen.
- Einheit mit Pin-Gerät: „800 kg bewegt (ohne Pin-Geräte)“.

## Kleinigkeiten
- Wiegen „ungefähr alle 14 Tage“ (12 bis 16 Tage Abstand): an 5 bis 8 % der Tage kein Trend, er kommt und geht. Ab 15 Tagen festem Abstand fehlt er teilweise, ab 19 ganz. 4.7.2 zeigte immer einen.
- Unverändert aus Runde 27: Trendlinie in der Gewichtskurve, obwohl darüber noch kein Trend steht; Summe des Wochenvolumens fehlt.
- JSON-Import: `"Kalorien":"1.200"` (Zahl als Text) wird ohne Hinweis 1 kcal. Seltenes Format, 4.7.2 genauso.
- Menge über 5.000 g: Vorschau rechnet mit 5.000 g, die Felder zeigen mehr; Speichern wird mit Hinweis abgelehnt.
- 320 px: „Haferflocken zart“ bricht mitten im Wort.

## 2. Backup, Import, Einstellungen, Offline, Update
Ungewöhnliche Daten (zwei Trainingstage am Montag, zwei Einheiten an einem Tag, gelöschte Übungen, nur Pin, leere Teile):
- Update 4.7.2 → 4.45.0 mit Service Worker: alle Daten unverändert, Farbschema bleibt, Offline-Start geht.
- Backup aus 4.7.2 in leere und volle App, Rundreise, Datei laden, kaputte und gekürzte Backups.
- Import (JSON, Samsung-CSV), alle drei Löschwege, Rückgängig nach Einheit löschen, alle 9 Farbschemata.

## 3. Ernährung
Suche (lokal, gestellt online, offline), eigene Lebensmittel, Schnell-Eintrag, Netto-Analyse, „Vom Vortag“, Mahlzeiten, Dailys, frühere Tage, Ziele, Scanner mit gestellter Kamera, nach Mitternacht, Verlauf 7 Tage, Papier bei 320 und Sand bei 440 px. Summen nachgerechnet.

## Nicht geprüft
Echte Kamera und echtes Netz, Teilen-Menü, „Speichern unter“, Zwischenablage, iPhone, „Ziel ausrechnen“, Netto-Gericht nachträglich ändern, Verlauf 30 Tage/Alle/Zeitraum, „Sicherung vor dem Update“ (entsteht beim Update von 4.7.2 nicht).
