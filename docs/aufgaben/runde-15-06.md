# Prüfrunde 15 · 06 Prüfen (Funktionen), 4.33.0

**Ergebnis: Die Runde zählt nicht.** Nennenswert: falsche Zahlen im Text-Import (5 Fälle) und ein abgeschnittenes Fenster („Ziel ausrechnen“). Kein Datenverlust, keine fehlende Funktion, keine Skriptfehler.

Stand `216d8f3`, 28.12.2026, Chromium, Demo-Daten. `npm test` 282/282, `npm run test:e2e` 92/92, `abnahme.mjs` 4.7.2 → 4.33.0 gut (Backup aus 4.7.2 gleich, neu nur die zusätzlich geschriebene Liste `nutriCreatine` und `appVersion`).

## Nennenswert

Schritte für T1 bis T5: Ernährung › Eintragen › Text › Text einfügen › „Werte prüfen“, Feld Kalorien. „⏎“ = Zeilenumbruch.

| Nr. | Text | Gesehen | Erwartet | In 4.7.2 (nur Textleser verglichen) |
| --- | --- | --- | --- | --- |
| T1 | `\| Zutat \| Menge \| Kalorien \|⏎\|---\|---\|---\|⏎\| Reis \| 200 g \| 260 \|⏎\| Curry \| 250 g \| 375 \|` | 250 kcal und 375 g Kohlenhydrate, ohne Hinweis. Ohne Trennzeile (`Menge \| Lebensmittel \| Kalorien`): 375 kcal | 635 kcal | ebenso falsch |
| T2 | `Mittagessen: 612 kcal⏎Reis 260 kcal⏎Hähnchen 280 kcal⏎Soße 72 kcal` | 1224 (Knopf „Nur Mittagessen“ da, Vorgabe falsch) | 612 | richtig |
| T3 | `Lasagne 700 kcal⏎Sport -300 kcal` | 1000. Mit `Verbrannt: 400 kcal` ebenso addiert | 700 | richtig |
| T4 | `1,5 Portionen à 400 kcal` · `0,5 x 800 kcal` · `Kekse: 5 Stück, je 50 kcal` | 400 · 800 · 50, ohne Hinweis, Name „1,5 Portionen à“ | 600 · 400 · 250 | ebenso |
| T5 | `Porridge: 350 kcal⏎mit Banane: 100 kcal` | 350, Hinweis „Nicht mitgezählt“, kein Knopf zum Zusammenzählen | 450 | ebenso |

**Z1 · „Ziel ausrechnen“ abgeschnitten.** Körper › Ziel ausrechnen bei 320 px: Die Spalte „Trainingstag“ ragt rechts hinaus, „bisher 2.600“ steht als „bisher 2.60“ da, das Fenster lässt sich quer schieben (Breite 320, Inhalt 339). Bei 360 px mit 20 px Grundschrift 360/383, auch 384 und 412 px mit 22 px. Sauber bei 360, 384, 390, 412 px mit normaler Schrift. Gab es in 4.7.2 nicht (Fenster seit 4.13.0).

## Aus Runde 1 erneut

Behoben: K10, V2, U6, N14, D19, D21, D38. Unverändert (Kleinigkeiten): N1, D57, U1, K7, K14, B8, A10. K9 nicht erneut geprüft.

## Geprüft und in Ordnung

- **Trainingstag am Stück:** 13 Sätze, Neuladen mittendrin, Abschließen, Teilen, Fortschritt. Werte und Volumen (2.451 kg) stimmen mit der Datenbank.
- **Alte Einheit:** Werte, Sätze und Übung geändert, „Verwerfen“ stellt alles gleich wieder her, ungespeicherter Stand übersteht Reiterwechsel und Neuladen, Speichern ändert nur das Geänderte, Dauer und Zeitstempel bleiben.
- **Über Mitternacht:** nachts bleibt der alte Tag, morgens neuer Tag mit „Noch nicht abgeschlossen“, Speichern unter dem 14.12.
- **Ess-Tag am Stück:** alle Summen stimmen mit der Datenbank.
- **Plan umbauen,** auch während Training oder alte Einheit offen waren: alte Sätze bleiben.
- **Backup hin und zurück** (Text und Datei, beide Wege): Feld für Feld nur harmlose Formatunterschiede.
- **320 px und große Schrift:** rund 40 Fenster geöffnet und angesehen, außer Z1 nichts Unlesbares.

## Kleinigkeiten

- Ziel nur einmal gewogen, noch nicht erreicht: Balken schon voll, „100 % · 6,6 kg von 6,6 kg abgenommen“.
- Zugeklappte Übung mit verschiedenen Lasten ohne Einheit: „11 × 9 · 10 × 8+1“ statt mit „Pin“.
- Text: „Rezept … Pro Portion“ mit unverständlichem „Nicht mitgezählt: ohne Namen 600“; „400 kcal das Stück, ich hatte 2 Stück“ → 400.
- Vorschläge in der Ernährung bei 320 px hinten abgeschnitten (kcal steht jetzt vorn). Tagesfenster im Verlauf lässt sich bei 320 px wenige Pixel quer schieben.
- „Nur Ernährung und Körper dazunehmen“ bringt Dailys, deren Haken und Vorlagen nicht zurück.
- Nach „Alles laden“ ist ein offenes anderes Training nicht mehr vorausgewählt, die Eingaben bleiben.

## Nicht geprüft

Echtes Handy, Kamera, echtes Open Food Facts, Zwischenablage-Knopf, Teilen und Herunterladen, alle 9 Farbschemata von Hand (nur Graphit, Papier, Orange; Kontraste deckt der Browser-Test), alte App bei den Textfällen nicht bedient. Fenster „Zwischenziel anlegen“ und „Tag bearbeiten“ nicht bei 320 px mit großer Schrift gemessen.
