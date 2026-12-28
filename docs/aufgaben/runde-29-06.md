# Prüfrunde 29 · Chat 06 (Prüfen) · an 4.46.0

**Ergebnis: ein nennenswerter Fund**, ein Rückschritt aus 4.46.0.

Tests: `npm test` 297/297, Browser-Tests 105/105, Abnahme 35 ✓ und die 2 erwarteten Abweichungen (appVersion, nutriCreatine).

## Nennenswert

### „An diesem Tag geplant“ fehlt beim Nachtragen
- Schritte: Demo-Daten, Einheit vom Donnerstag 10.12. entfernen, Fortschritt › Kalender › 10.12.
- Gesehen: Push, Pull, Beine, Schultern & Arme ohne Hinweis.
- Erwartet: Beine steht oben, mit „An diesem Tag geplant“.
- Ursache: `calendar()` in `js/training-logic.js` gibt `planCalendar` seit 4.46.0 Kopien (`{ ...s }`). `js/view-history.js` (Zeilen 145 und 157) vergleicht `sp === planned`, also Kopie mit Original. Ein Vergleich über `id` genügt.
- 4.7.2 hatte diesen Hinweis nicht. Es ist eine Funktion der neuen App, die verloren ging.

## Ohne Fund
- **Aus 4.46.0 nachgestellt:** an einem Plan-Tag etwas anderes trainiert (Kalender „Offen 1“ mit Erklärung, Quote 88 %, Beine unter „Nachholen“); nur angespannt gemessene Maße (Überschrift, Änderung, Verlauf); Trend bei Wiegen am 1. und 15., alle 14 ± 2 Tage, alle zwei bis vier Wochen, alle 21, 28 und 30 Tage (rechnerisch an 100 % der Tage).
- **Zwischengespeicherter Kalender:** nach Eintragen, Ändern, Löschen, Plan umbauen, Umbenennen, Backup einspielen und über Mitternacht derselbe Stand wie nach dem Neuladen.
- **Trainingstag, Ess-Tag, alte Einheit ändern, Plan umbauen** am Stück, 320 und 412 px.
- **Update** von 4.45.0 und 4.7.2 mit Service Worker, **Backup** neu → neu, 4.7.2 → neu und neu → 4.7.2, leere und volle App: Daten gleich.

## Nicht geprüft
Teilen-Menü, „Speichern unter“, Zwischenablage, iPhone, Rückgängig nach „Einheit löschen“ (in Runde 28 geprüft), Einspielen nach „Alles zurücksetzen“, Bilder des Ess-Tags.
