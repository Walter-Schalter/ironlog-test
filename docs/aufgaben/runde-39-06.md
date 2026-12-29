# Prüfrunde 39 · Chat 06 (Prüfen) · an 4.56.0

**Ergebnis: nicht sauber.** Vier nennenswerte Funde, daraus sollte noch kein 5.0.0 werden.

Tests: `npm test` 301/301, Browser-Tests 115/115, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
1. **Ernährung: Wochentag als Titel abgeschnitten.** 360 px, normale Schrift, in der 7-Tage-Leiste einen Donnerstag 2 bis 6 Tage zurück antippen: „Donner…“ (braucht 184 px, hat 161). Bei 320 px auch Dienstag, Mittwoch, Samstag; bei großer Schrift auch bei 412 px. In 4.55.0 genauso, in 4.7.2 stand dort „Ernährung“. `js/view-nutrition.js:39`, `css/basis.css:115`.
2. **Plan › Übungen und Geräte: Suche nach Muskelgruppe.** „Beine“ tippen: „Nichts gefunden. Lege die Übung unten neu an.“, obwohl 6 Bein-Übungen da sind (so entstehen doppelte Übungen). „Bizeps“ zeigt nur Rudern und Latzug. „Was ist neu?“ 4.26.0 verspricht es anders. Ursache laut Code: `js/view-library.js` sucht nicht in der Hauptmuskelgruppe. 4.7.2 hatte hier kein Suchfeld.
3. **MORGEN-LESEN.md: Beispiel „haferflocken 3 el“** findet nichts Gespeichertes, wenn das Produkt keine eigene Portion „EL“ hat.
4. **Abnahme, BAUPLAN 6:** `docs/umbau/bilder/` (Bilder vorher und nachher) gibt es nicht, nur `docs/umbau/vorher/`. MORGEN-LESEN.md verweist trotzdem darauf.

## Was für die Abnahme noch fehlt (BAUPLAN komplett)
- Funde 1 bis 4 beheben.
- Zwei zählende Prüfrunden hintereinander (BAUPLAN 5.8): bisher nur Runde 38.
- Version 5.0.0 (Kennung, „Was ist neu?“, CHANGELOG), danach GitHub und Live-Seite prüfen, Haken in FORTSCHRITT.md.
- Danach MORGEN-LESEN.md („5.0.0 folgt“) und CLAUDE.md anpassen.

Alle anderen Forderungen: erfüllt oder unten als Kleinigkeit.

## Kleinigkeiten
- Tippflächen unter 44 px, z. B. Datumszeile im Kopf (20 px hoch), Satznummer (26 px breit bei 320), Schalter im Schnell-Fenster (50×30), Geräte-Notiz (34 hoch).
- Fertiges Training und zugeklappte Übung zeigen Drop-Stufen nicht (5 × 8 eingetragen, im Verlauf und Backup vorhanden; 4.7.2 ebenso).
- „Was ist neu?“ veraltet: 4.18.0 (Figur nicht mehr grün), 4.8.0 („neue Schrift und Farben“).
- FUNKTIONEN.md: Spalte „Geprüft“ überall leer, Kopftext veraltet. RECHNUNGEN.md: „Stand 4.12.0“ veraltet.
- MORGEN-LESEN.md ist auf dem Handy wohl länger als eine Seite (geschätzt).

## Ohne Fund
- **Update** 4.55.0 → 4.56.0 (320 und 412 px, laufendes Training) und direkt 4.7.2 → 4.56.0, alle Daten gleich, danach offline.
- **Ein Tag bei 412 px:** Wiegen, Frühstück, Training (Aufwärmen, normal, Partials, Dropsatz, Körpergewicht, Pin, kg), Mittag, Snack, Abend, Backup. Nachgerechnet: Tagessummen (1.907 kcal, 158,9 g Eiweiß), 13 Sätze, 2.491 kg, Dips 86,7 kg, 1 Std. 12 Min., Sätze je Muskel, Eiweiß je Kilo, Backup-Inhalt. Alles stimmt.

## Nicht geprüft
Echtes Galaxy und iPhone, Kamera, echte Online-Treffer, Speicher-Warnung, Ende nach 90 Minuten; „Was ist neu?“ nur in Stichproben, nicht jeder Satz.
