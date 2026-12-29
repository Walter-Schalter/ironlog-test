# Prüfrunde 46 · Chat 06 (Prüfen) · an 4.63.0

**Ergebnis: nichts Nennenswertes.** Ein Grenzfall (Punkt 1 unten).

Tests: `npm test` 303/303, Browser-Tests 125/125, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Kleinigkeiten
1. **Grenzfall, „In 28 Tagen bewegt“:** In den ersten Wochen kann trotz gleichem Training noch ein Plus stehen. Jeden Tag gleich trainiert ab So 01.11., heute 14.12.: „28 t · +75 %“ (Start einen Tag früher +65 %, fünf Tage früher +27 %; Mo/Mi/Fr ab 26.10. +20 %). `fullBefore` in `js/workout-math.js` prüft nur die erste Trainingswoche, nicht den ersten Trainingstag (erster Tag ≤ `d56Start` + 6). Trifft nur neue Nutzer für etwa zwei Wochen, nicht schlechter als 4.62.0.
2. Kontrast knapp unter 4,5 : 1: Rot, Zähler „2/2“ an der offenen Übung 4,38; Limette, Beispieltext im Import-Feld 4,47; Rückblick-Bild „Hell“, „Neuer Bestwert“ 3,8 bis 4,47 (aus den Farben gerechnet). Nicht durch 4.63.0 geändert.
3. Übung › Einheiten: 20 je Seite (4.7.2: 40), alles erreichbar.
4. Plan: Bekommt ein Tag den Sonntag, verliert „Samstag & Sonntag – Pause“ ihn ohne Hinweis.

## Ohne Fund
- **Update** 4.62.0 → 4.63.0 und 4.7.2 → 4.63.0 bei 320 und 412 px, Daten gleich, danach offline.
- **Zugeklappte Karte gegen Speicher:** 56 Haken über die ganze Woche mit Partials, Drop-Stufen, Pin, Kilo und Körpergewicht: Karte und Gespeichertes immer gleich.
- **Bildvergleich** 4.62.0 gegen 4.63.0 (64 Seiten und Fenster, 320/360/412, normal und 130 %): einziger Unterschied ist das Fenster „Gewichtsziele“ ohne leeren Bereich.
- **Pflichtfunktionen** P1–P16, S1–S22, B1–B12, B14–B20 in der App bedient; Zahlen nachgerechnet; Backup gesichert, alles gelöscht und zurückgeholt; 4.7.2-Backup lädt vollständig.
- **Kontraste:** rund 290 Zustände in allen 9 Schemata, außer Punkt 2 alles über der Grenze.

## Nicht geprüft
Echtes Galaxy und iPhone, B13 „App neu laden“ (nur der Update-Hinweis), Teilen und „Speichern unter“, Android-Brücke, Rückblick-Bild „Für Fotos“ (Kontrast hängt vom Foto ab), Auswahllisten und Datumswähler des Systems, Kamera.
