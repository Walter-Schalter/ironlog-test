# Prüfrunde 42 · Chat 06 (Prüfen) · an 4.59.0

**Ergebnis: nicht sauber.** Zwei nennenswerte Funde.

Tests: `npm test` 302/302, Browser-Tests 120/120, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
1. **Neu in 4.59.0: Muskelgruppen-Vorschlag für gängige Namen ist „Sonstiges“.** Neue Übung „Latziehen“ anlegen: vorgeschlagen ist „Sonstiges“, die Sätze fehlen dann beim Rücken. Ebenso „Latmaschine“, „Latissimus Zug“, „Rowing Maschine“ (bisher Rücken), „Legextension“, „Legraise“ (Beine), „Coretraining“ (Bauch). 4.58.0 und 4.7.2 haben die alte Regel, die hier richtig lag. Ursache: Wortgrenzen in `NAME_HINTS`, `js/state.js`.
2. **Plan-Unterseiten: Der Knopf unten verdeckt das Listenende, weiter scrollen geht nicht.** Plan › Übungen und Geräte, ganz nach unten: Die letzte Übung (Abduktoren-Maschine) liegt fast ganz unter „Neue Übung“ (412×891, 360×780, 320×690, normale Schrift). Plan › Tag „Schultern & Arme“ bei 360×780: die Zeile „Schultern 7 · Trizeps 5 · Bizeps 4“ ist verdeckt. `#view-plan` fehlt der Freiraum, den `#view-nutrition` (`css/ernaehrung.css:118`) und `#view-body` haben. Nicht neu; in früheren Runden übersehen.

## Kleinigkeiten
- Suche: „2 el“ erkennt die Portion „Esslöffel“ nur, wenn im Namen des Lebensmittels „el“ steckt (z. B. nicht bei „Testhonig“). Ausgeschrieben geht es. `js/view-nutrition-sheets.js`, `searchFoods`.
- „3 eier“ findet „Ei (Größe M)“ nicht; „Legcurl“ wird als Bizeps vorgeschlagen (wie früher).
- Knopf „Übernehmen“ im Mengenfenster ist 38 px hoch.
- Große Schrift: einige Platzhalter abgeschnitten, lange Namen getrennt, Mahlzeit-Summen zweizeilig.

## Ohne Fund
- **Update** 4.58.0 → 4.59.0 und 4.7.2 → 4.59.0 bei 320 und 412 px, Daten gleich, danach offline.
- **Große Schrift** 130 und 150 % bei 360 und 412 in Orange und Papier: außer Fund 2 nichts abgeschnitten oder unerreichbar. Die App begrenzt die Schrift selbst.
- **Bedienung** bei 360 und 412: über 100 Fensteröffnungen, Zurück und Escape schließen, Fokus kommt zum Auslöser zurück, Zurück aus Unterseiten geht Schritt für Schritt, bei 420 px Höhe (Tastatur nachgestellt) bleiben Felder und Speichern-Knöpfe erreichbar.
- **Pflichtfunktionen** (andere als in Runde 41): T7, T15, T17, T18, T22, T23, T29–T34, T36, T40, T43, T44, T46–T48, T50, T52, T55, K1, K2, K6–K8, K10–K13, K19, P6, P9–P11, P14, P15, N4, N11, N13, N14, N17, D2, D7, D9–D11, D13, D27, D28, D30–D33, D35–D38, D47, D49–D59, B1, B3, B5–B8, B18.

## Nicht geprüft
Echtes Galaxy und iPhone (Schriftgröße, Tastatur, Zurück-Geste nur nachgestellt), Kamera, echte Online-Treffer, Weiterlaufen der Trainingszeit (T43/T44 mit stehender Uhr).
