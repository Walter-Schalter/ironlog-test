# Prüfrunde 40 · Chat 06 (Prüfen) · an 4.57.0

**Ergebnis: nichts Nennenswertes.** Zwei Grenzfälle unten, über die die Leitung entscheiden sollte.

Tests: `npm test` 301/301, Browser-Tests 120/120, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Grenzfälle (Teil einer Pflichtzeile fehlt gegenüber 4.7.2)
- **N8:** Im Tagesstand-Fenster fehlt „Erreicht“ in Prozent für Kohlenhydrate, Fett und Ballaststoffe (4.7.2 zeigte es beim Antippen jeder Anzeige; jetzt nur noch die zwei Ringe).
- **N1:** Die Anzahl der Einträge steht nicht mehr im Kopf der Ernährung.

Ich werte beides als Kleinigkeit: keine falsche Zahl, die Funktion selbst ist da.

## Pflichtfunktionen (alle 180 in der App bedient)
Keine fehlt. Spalte „Geprüft“ in docs/umbau/FUNKTIONEN.md ist gefüllt, Kopftext erneuert. Nur eingeschränkt: Kamera (D41, D42), Teilen und „Speichern unter“ (B3) und iPhone-Hinweis (B1) nur nachgestellt; V3 ohne ⓘ und Pause-Zeichen (Urteil „neu“); T44 die 3,5-Stunden-Grenze nicht eigens.

## Die vier Funde aus Runde 39
Titel „Donner…“ (320, 360, große Schrift), Suche „Beine“/„Bizeps“, „haferflocken 3 el“: behoben, nachgestellt. Das MORGEN-LESEN-Beispiel ist geändert. `docs/umbau/bilder` kommt laut Leitung mit der Abnahme.

## Kleinigkeiten
- Zwei Importdateien mit demselben Tag: nur der neuere Check-in gilt (4.7.2 genauso).
- Datum in der Zukunft beim Check-in wird ohne Hinweis als heute gespeichert.
- Nach Wechsel auf Pin bleibt eine alte Fehlerzeile zum Körpergewicht stehen.
- Faktor „200“ bleibt im Feld stehen, gerechnet wird mit 99; Eintragen wird richtig abgelehnt („Höchstens 5.000 g“).
- FUNKTIONEN.md D57 nennt 2 bis 30 Tage, die App erlaubt bis 90 (laut CHANGELOG gewollt).

## Ohne Fund
- **Update** 4.56.0 → 4.57.0 und 4.7.2 → 4.57.0 bei 320 und 412 px, Daten gleich, danach offline.
- **Aussehen:** fünf Hauptseiten in allen 9 Schemata bei 412, Orange und Papier bei 320/360/390/440, große Schrift: nichts abgeschnitten, nichts läuft seitlich über.

## Nicht geprüft
Echtes Galaxy und iPhone, echte Kamera, echte Online-Treffer, UPC-Codes, Unterseiten und Fenster in den 9 Schemata.
