# Prüfrunde 30 · Chat 06 (Prüfen) · an 4.47.0

**Ergebnis: nichts Nennenswertes.**

Tests: `npm test` 300/300, Browser-Tests 105/105, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## 1. Änderungen seit 4.46.0
- **Zuordnung nachgeholt/vorgezogen:** 4.000 Zufallsverläufe (48.000 Wochen): nie zu wenig gezählt, keine Einheit doppelt, mehr Training zählt nie weniger, nie weiter als 7 Tage.
- **Nachtragen (320 und 412):** geplanter Tag steht oben mit „An diesem Tag geplant“.
- **Kalender-Legende:** „nachgeholt oder vorgezogen“. **Stillstand-Satz** ohne Tage. **Maße-Karte:** „angespannt“ mit Änderung +1,2, gleich wie im Fenster.

## 2. Funktionsliste in der laufenden App
Alle Zeilen aus `docs/umbau/FUNKTIONEN.md` bedient: keine Funktion verloren, keine falsche Zahl, keine Skriptfehler.

## 3. Update, Offline, Backup
Update 4.7.2 → 4.47.0 mit Service Worker bei 320 und 412: Übungen, Geräte, Plan, Einheiten unverändert, Offline-Start, alle fünf Reiter ohne Querscrollen. Backup v10 aus 4.7.2: Abnahme wie oben. Neu → 4.7.2 in Runde 29 geprüft, das Format ist seitdem unverändert.

## Kleinigkeiten
- D19: bei 0 kcal fehlt „enthält keine Kalorien“ (seit Runde 1 bekannt).
- D57: beim Daily sind 90 statt 30 Tage Abstand möglich (seit Runde 1).
- N1/U1: Anzahl Einträge im Kopf und Ruhetag-Verbrauch samt Grundlage in der Körper-Karte fehlen (seit Runde 1).
- A10: nach Neuladen wegen eines zweiten Fensters steht man auf Training.
- A11: ein von Hand gewählter alter Tag in Ernährung bleibt auch nach 2 Tagen offen (4.7.2 ebenso).
- B9: bei mehreren Importdateien „Keine verwertbaren Daten“ ohne Dateinamen.
- K9: „links/rechts getrennt“ bleibt an, sobald je Seitenwerte da waren (4.7.2 ebenso).

## Nicht geprüft
Echte Kamera und Barcode-Erkennung, echtes Open Food Facts, Bildschirmtastatur und Safe Areas, iPhone, Teilen über das Handy, Installationsdialog, Android-App-Brücke. Nur im Code gesehen: D44 (Kamerahinweis Android-App), 30-Minuten-Abstand der Update-Suche, 9-Sekunden-Abbruch der Barcode-Suche (D46).
