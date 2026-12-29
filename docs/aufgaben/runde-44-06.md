# Prüfrunde 44 · Chat 06 (Prüfen) · an 4.61.0

**Ergebnis: nicht sauber.** Ein nennenswerter Fund.

Tests: `npm test` 302/302, Browser-Tests 122/122, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
1. **Neu in 4.61.0: „Beinbizeps“ wird als Bizeps vorgeschlagen.** Plan › Tag › Übung hinzufügen, „Beinbizeps Curl“ tippen, „neu anlegen“: Muskelgruppe steht auf „Bizeps“, die Sätze zählten dann beim Arm. Ebenso „Beinbizeps“, „Beinbizeps Maschine“, „Beinbeuger (Bizeps femoris)“, „Leg Bicep Curl“. 4.60.0 sagte bei „Beinbizeps“ Beine; 4.7.2 hat (nach dem Code) denselben Fehler. Ursache: die neue Zeile `['Bizeps', /bizeps|bicep/]` in `NAME_HINTS` (`js/state.js`) steht vor den Beinen.

## Kleinigkeiten (nicht neu)
- Trainingszeit nachtragen: „-5“ entfernt die Zeit wie „0“.
- Netto › Zutat bearbeiten: Enter im Namensfeld übernimmt sofort.
- Querformat: bei 360 px Höhe bleibt wenig Platz zwischen Kopf und Leisten; die installierte App ist auf Hochformat festgelegt.

## Ohne Fund
- **Update** 4.60.0 → 4.61.0 und 4.7.2 → 4.61.0 bei 320 und 412 px, Daten gleich, danach offline.
- **Bildvergleich** 4.60.0 gegen 4.61.0 (63 Seiten und Fenster, 320/360/412, normal und 130 %): nur die gewollten Änderungen; lange Texte brechen um, das zugeklappte Import-Feld ist vollständig.
- **Offene Punkte aus Runde 43:** Rückblick über den Jahreswechsel (Woche 53, Vergleich, Wochenwahl), Knopf „Zum Plan“, „2 el“ in der App (auch Portion „EL“), Querformat auf den Hauptseiten: alles richtig.
- **Nachgeholter Skip- und Kranktag:** Datum und „Ansehen“ stimmen, auch über den Jahreswechsel und nach dem Löschen.
- **Pflichtfunktionen (61):** T1–T6, T9, T10, T13, T14, T16, T37, T38, T41, T42, T45, T49, T51, T53, T54, V1, V7–V14, V16, S1–S3, S7–S9, S12–S14, S16–S18, S22, K4, K9, K20, B12, B14–B17, N7, N12, D3, D39, D40, D43–D46, D48.

## Nicht geprüft
Echtes Galaxy und iPhone, offene Bildschirmtastatur, Kamera, echte Online-Treffer, echtes Teilen und Installieren.
