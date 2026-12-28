# Prüfrunde 16 an 4.34.0 (06 · Prüfen)

Stand: `origin/main` f03c5f4 in `claude/ironlog-06-pruefen` eingemischt. Kein Code geändert. Geprüft in Chromium mit Demo-Daten (14.12.2026, Push).

## Urteil

Ein nennenswerter Fund im Text-Import (N1). Text T1 bis T4, „Ziel ausrechnen“ (Z1), „Zwischenziel“, „Tag bearbeiten“ und der ganze Trainingstag sind in Ordnung.

Tests: `npm test` 286/286, `npm run test:e2e` 94/94, Abnahme 4.7.2 → 4.34.0 ohne neue Abweichung.

## Nennenswert

### N1 · Text-Import: „2x“ vor dem Namen wird bei „je“ / „à“ nicht mitgerechnet

Weg: Ernährung › Eintragen › Text › einfügen › Werte prüfen.

| Text | gezeigt | richtig | Hinweis in der App |
| --- | --- | --- | --- |
| `2× Cheeseburger (je 300 kcal)` | 300 | 600 | keiner |
| `2x Cheeseburger je 300 kcal` | 300 | 600 | keiner |
| `Cheeseburger 2x (je 300 kcal)` | 300 | 600 | keiner |
| `Joghurt 2 x 150 g je 95 kcal` | 95 | 190 | keiner |
| `3x Wrap à 250 kcal` / `Cola 140 kcal` | 390 | 890 | nur „Zusammengezählt: 3x Wrap à 250, Cola 140“ |

Zum Vergleich: `2 Cheeseburger (je 300 kcal)` ergibt richtig 600. 4.7.2 las diese Texte ebenfalls falsch (nur der Textleser verglichen, nicht die 4.7.2-App).

## Grenzfälle im Fließtext (falsch ohne Hinweis, 4.7.2 genauso)

| Text | gezeigt | gemeint |
| --- | --- | --- |
| `Snickers (50 g): 241 kcal` / `2 Stück davon gegessen` | 241 | 482 |
| `Gulasch: 1 Portion = 520 kcal. Ich hatte 2 Portionen.` | 520 | 1.040 |
| `Pizza (1/2) 1200 kcal` / `nur die Hälfte gegessen` | 1.200 | 600 |
| `Skyr 500 g Becher: 315 kcal` / `halber Becher` | 315 | 158 |
| `Nudeln 250 g, 100 g = 150 kcal` | 150 | 375 |

Vorschlag: Bei „Stück/Portionen gegessen“, „Hälfte“, „halb“ und „100 g =“ mit anderer Menge einen Hinweis zeigen.

## Erneut geprüft

- **T1 bis T4:** richtige Zahlen, mit Hinweis.
- **T5** (`Porridge: 350 kcal` / `mit Banane: 100 kcal`): weiter 350, aber mit „Nicht mitgezählt: mit Banane 100.“ (Kleinigkeit).
- **25 weitere Texte** (KI-Antwort, Lieferdienst, Etikett, Rezept, WhatsApp, Sonstiges): richtig.
- **Prüfdialog mit langem Hinweis** bei 320/360/412 px und großer Schrift: alles erreichbar, Summe 2.540 richtig, Sport und Tagesziel nicht verrechnet.
- **Z1 „Ziel ausrechnen“:** behoben, beide Spalten ganz sichtbar.
- **Zwischenziel anlegen:** angelegt und gespeichert, bei allen Breiten lesbar.
- **Tag bearbeiten:** bei allen Breiten lesbar, nichts abgeschnitten.

## Ganzer Trainingstag

Pin-Gerät mit Aufwärmsatz und Partials, Dropsatz (7 × 13 + 5 × 6), Sätze mit einem Tipp übernommen, Übung getauscht (Einhand-Pushdowns), Dips mit Körpergewicht (81,9 + 7,5 = 89,4 kg), spontan Hammer Curls, abgeschlossen. Alle Werte in der Datenbank wie eingegeben, „6 Übungen · 11 Sätze“ stimmt, nach Neuladen alles da.

## Kleinigkeiten

- Lieferdienst: `2× Cheeseburger (je 300 kcal)` / `1× Chicken Nuggets 9 Stk. 410 kcal` / `1× Süß-Sauer-Soße 50 kcal` ergibt 760 statt 1.060 (Teil von N1).
- Rezept mit „4 Portionen“ und „Pro Portion 550“: zeigt 2.200, Knopf „Nur eine Portion: 550 kcal“ ist da.
- Warenkorb mit `2x Cola 0,33 l … (139 kcal)`: rechnet 139 einmal; unklar, ob der Wert je Dose oder für beide gilt.
- Lange erste Zeilen landen als Name im Namensfeld.
- Zusatzgewicht mit Pluszeichen (`+7,5`) wird nicht angenommen, obwohl die Spalte „+ KG“ heißt. Die App meldet es (Wackeln, „1 Zeile ist unvollständig“). 4.7.2 las es genauso.
- Ernährung bei 320 px: Der Stift neben „Omega 3“ ragt einige Pixel über den Rand (Zeile lässt sich schieben).
- Backup als Text: Nach einer Ablehnung (z. B. nur Teil 1) ist das Feld weg und man muss neu einfügen. 4.7.2 nicht verglichen.
- Muskeln „Vier Wochen“ zählt die letzten 28 Tage, nicht vier Kalenderwochen, ohne das zu sagen. 4.7.2 nicht verglichen.

## Verlauf, Statistik, Backup, Offline, Update

Nichts Nennenswertes (ein Helfer, in der laufenden App, 390 bzw. 412 px).

- **Verlauf und Statistik:** Fortschritt, Übungsseiten, Muskeln, Kalender, Ernährungs-Verlauf und Körper; nachgerechnete Stichproben stimmen mit der Datenbank.
- **Backup:** als Datei, als Text und in 2 Teilen in eine leere App geladen, alles da. Nur Teil 1 wird verständlich abgelehnt, nichts geändert.
- **Update 4.33.0 → 4.34.0** mit angefangenem Training (zweimal): Training vollständig erhalten.
- **Offline:** alle fünf Reiter, Fenster, Abschließen, Neuladen, drei Kurzwege ohne Fehler.

## Nicht geprüft

- Echtes Handy (Galaxy, iPhone), echte Zahlentastatur, Kamera, „Speichern unter“ und „Teilen“ des Geräts, echte Online-Suche, Teil-Import in eine volle App (Runde 15 geprüft), die Zielanzeige „100 %“.
