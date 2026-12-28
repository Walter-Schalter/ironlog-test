# Prüfrunde 17 an 4.35.0 (06 · Prüfen)

Stand: `origin/main` 0b885e4 in `claude/ironlog-06-pruefen` eingemischt. Kein App-Code geändert. Chromium, Demo-Daten oder leere App, gestellte Uhr.

## Urteil

**Die Runde zählt nicht:** vier nennenswerte Funde (ein Plan-Fehler, drei im Text-Import). Training, Plan, die früher abweichenden Punkte und die zwei Wochen am Stück sind in Ordnung.

Tests: `npm test` 287/287, `npm run test:e2e` 97/97, Abnahme 4.7.2 → 4.35.0 ohne neue Abweichung.

## Nennenswert

### N1 · Neuer Trainingstag für heute wird im Training erst nach Neustart übernommen
1. Leere App an einem Mittwoch > Plan > „Trainingstag hinzufügen“: „Ganzkörper“, Mi.
2. Übung „Brustpresse“ hinzufügen > Reiter Training.

Gesehen: „Heute ist Pause“, obwohl die Wochenleiste unter Mi schon „Ganzkö.“ zeigt. Erwartet: Ganzkörper mit Brustpresse. Nach Neustart der App richtig. Ausweg: „Trotzdem trainieren“. 4.7.2: nicht vergleichbar (Wochentag steht dort im Namen).
Vermutung (nicht durch Änderung geprüft): `openDay` in `js/training-logic.js` nimmt über `anyKey` den alten, leeren Pausen-Entwurf.

### Text-Import (Ernährung › Eintragen › Text › Werte prüfen)

| Nr. | Text | gezeigt | richtig | Hinweis in der App |
| --- | --- | --- | --- | --- |
| T1 | `3 Bier à 0,5 l, je 215 kcal` (ebenso `2 Cola 0,33 l, je 139 kcal` → 139) | 215 | 645 | keiner |
| T2 | `Kürbissuppe (ergibt 4 Teller)` / `Kalorien pro Teller: 210` / `ich habe 2 Teller gegessen` | 210 | 420 | falsch: „2 Teller von 4. Gerechnet ist alles.“, Knopf „Nur dieser Teil: 105 kcal“ |
| T3 | `800 kcal pro Portion, du hattest anderthalb` | 800 | 1.200 | keiner |

`3 Bier, je 215 kcal` und `… anderthalb Portionen` gehen richtig. Der Textleser von 4.7.2 liest T1 bis T3 auch falsch (nur der Textleser verglichen).

## Text-Import: in Ordnung

- Alle N1-Beispiele aus Runde 16 richtig, auch `Snickers … 2 Stück davon gegessen`, `Hälfte`, `halber Becher`, `100 g =`.
- Knöpfe „× 2“, „Nur eins“, „Nur dieser Teil“, „Für 250 g“, „Für 60 g“ bei 320 und 390 px: 44 px hoch, nicht abgeschnitten, rechnen richtig. Gespeicherte Werte in der Datenbank geprüft.
- 20 neue Texte (KI-Antwort, Lieferdienst, Etikett, Rezept, WhatsApp, Kurzform): übrige richtig oder mit passendem Knopf.

## Training, Plan, früher abweichende Punkte

Bedient und in der Datenbank geprüft: T7 bis T55, P6, P9, P10, P11, P14, P15, S10, V2, V3, V5, V12. Nichts Nennenswertes.

- Seit Runde 1 behoben: V2 (Quote, November 87 %), K10, N14 (Netto-Marke), D19, D21 (Rückgängig), D38, U6.
- Unverändert, gewollt oder Kleinigkeit: T46, V4, V6, D42, D57, N1 (Liste), K14, U1, K7, A10, K9.

## Neuer Nutzer und zwei Wochen am Stück

Eigener Plan, neue Übung mit Körpergewicht, erstes Training, erster Ess-Tag (Summen nachgerechnet), erstes Gewicht: richtig, nach Neuladen gleich. Skip, Krank, Nachholen, Plan-Tausch: Kalender und Wochenleiste stimmen mit der Datenbank; Monat 86 % = 6 von 7 ohne Krank.

## Kleinigkeiten

- `2 Eier (160 kcal), 1 Toast … (150 kcal) und ein O-Saft (90 kcal). Insgesamt also rund 400 kcal.` ergibt 160; der Hinweis nennt das Übrige, ohne den Satz mit „Insgesamt“ geht es (400). Im Hinweis steht „, .“.
- `(4 Teller)` / `210 kcal pro Teller` / `2 Teller gegessen` ergibt 840, Knopf „Nur dieser Teil: 420 kcal“ ist richtig.
- `Bananenbrot, 12 Scheiben, ganze Form 2400 kcal. Eine Scheibe 200 kcal.` ergibt 2.400; Hinweis „Nicht mitgezählt: . Eine Scheibe 200.“ (Punkt zu viel).
- `Eis: 3 Kugeln, 1 Kugel = 110 kcal` ergibt 110 (wie das bekannte Nugget-Beispiel).
- `… 200 g Becher` / `76 kcal je 100 g` ergibt 76, Hinweis „Werte für 100 g“, aber kein Knopf „Für 200 g“.
- Wochenstand zählt einen Krank-Tag mit („2 von 4“), der Kalender sagt, Krank zähle nicht gegen die Quote. 4.7.2 nicht verglichen.
- Ein verpasster Tag, dessen Training noch nie gemacht wurde, steht als „Pause“ und fehlt unter „Nachholen“ (laut Code gewollt).
- „Gerät bearbeiten“: Die Fehlermeldung zum Körpergewicht bleibt nach dem Berichtigen stehen, bis erneut gespeichert wird.

## Nicht geprüft

Echtes Handy (Galaxy, iPhone), Kamera, Barcode und Online-Suche, „Suche ab 13 Übungen“, B8, bei S10 nachgeholt/vorgezogen/Extra, „Doch trainiert“, Trainingstag löschen, Monatswechsel im Kalender, 320 px und große Schrift außerhalb des Text-Imports (Runde 16 geprüft).
