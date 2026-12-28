# 05 · Denken: Ergebnis

Stand 28.12.2026, geprüft an 4.30.0 (`main` 9e29e52). Kein Code geändert.
So geprüft: Formeln von Hand und mit eigenen Beispielen gegen den Code gerechnet, dazu Verläufe simuliert, bei denen der wahre Wert bekannt ist (150 bis 4.000 je Fall). Bedienung in beiden Apps im echten Browser durchgespielt (Demo-Daten, 412 × 915), Tipps gezählt.

**Kurz:** Die Formeln selbst stimmen. Falsch wird es bei Vergleichen (1, 2, 6) und beim Verbrauch, solange wenig Daten da sind (3). Die Bedienung ist bei den täglichen Dingen gleich schnell oder schneller als 4.7.2.

## Nennenswert

### 1. Körpergewicht-Übungen: Die Waage zählt als Kraft
| Vorher | Jetzt | Die App sagt |
| --- | --- | --- |
| 81,5 kg × 10/9/8 | 82 kg × 10/7/6 (vier Wdh. weniger) | „stärker, +0,5 kg“ und Bestwert |
| 81,5 kg × 10/9/8 | 83 kg × 9/6/4 | „stärker, +1,5 kg“ und Bestwert |
| 81,5 kg × 10/9/8 | 81 kg × 11/10/8 (zwei Wdh. mehr) | „gleich“ |
| 81,5 kg × 10/9/8 | 78,5 kg × 10/9/8 | „schwächer, −3 kg“ |

In der App nachgestellt: Dips mit +5 kg, zuletzt 8 Wdh., nach einer schwereren Wiegung nur 5 Wdh.: „Schwerster Satz bisher · zusammen 88,5 kg“.
- **Ort:** `week-review.js` `compareExercisePerf` (`wDiff`) und `findPriorBestWeight`, `workout-math.js` `detectSetPR` und `sessionPRs` (`isWeightPR`), `progress-logic.js` `strengthTrend`. Der Wochenvergleich mit „mehr Last = stärker“ kommt aus 4.7.2.
- **Vorschlag:** Bei Sätzen mit `bwBase` entscheidet das **Zusatzgewicht** (`bwExtra`), ob die Last gleich, höher oder niedriger ist. Bei gleichem Zusatz zählen die Wiederholungen, ohne die Volumen-Schwelle, denn die enthält wieder das Körpergewicht. „Schwerster Satz“ nur bei mehr Zusatz als je zuvor. Ein Kraft-Bestwert darf bei gleichem oder weniger Zusatz nur mit mehr Wiederholungen entstehen. Die Gesamtlast bleibt überall sichtbar und zählt weiter fürs Volumen.
- **Grund:** Zusatz und Wiederholungen hat Leon in der Hand, Wasser und Essen nicht. Für die Kraftkurve über Wochen ist die Gesamtlast richtig, nur sollte dort stehen, dass Abnehmen sie senkt.
- **Test:** die vier Zeilen oben.

### 2. „Schwächer“ und Bestwert für dieselbe Übung
| Vorher | Jetzt | Woche | Bestwert |
| --- | --- | --- | --- |
| 80 × 10/9/7 | 80 × 12/7/5 | „schwächer, −2 Wdh.“ | ja (106,7 → 112) |
| 80 × 10/9/7 | 80 × 12/8/6 | „gleich“ | ja |
| 100 × 5, 90 × 8, 90 × 8 | 100 × 6, 100 × 5, 100 × 5 | „schwächer, −5 Wdh.“ | ja (112,5 → 116,1) |

- **Ort:** `compareExercisePerf`, Zweig „gleiche Last“. Ein besserer Spitzensatz (`topUp`) zählt nur, wenn auch der Schnitt je Satz steigt. In der dritten Zeile werden Wiederholungen mit 100 und mit 90 kg zusammengezählt.
- **Vorschlag:** Bei gleicher Höchstlast zuerst das geschätzte Maximum des besten Satzes: mindestens 2,5 % mehr ist „stärker“ mit „+2 Wdh., bester Satz“. Mindestens 2,5 % weniger ist „schwächer“, außer das Volumen ist gestiegen. Dazwischen entscheiden wie heute Wiederholungen und Volumen. Fehlt ein Satz und der beste ist gleich, bleibt es bei „−27 % Vol.“ wie seit 4.28.0.
- **Grund:** Bei anderer Last entscheidet das Maximum schon heute (`RECHNUNGEN.md` Nr. 3). Zwei Aussagen zur selben Übung dürfen sich nicht widersprechen.

### 3. Tagesverbrauch in den ersten drei Wochen zu niedrig
Simuliert: 82 kg, viermal Training pro Woche, im Alltag mäßig aktiv, wahrer Verbrauch rund 2.790 kcal.

| Daten seit | Fehler heute | mit Vorschlag |
| --- | --- | --- |
| 10 Tagen | −390 kcal | −45 |
| 14 Tagen | −275 | −30 |
| 21 Tagen | −155 | 0 |
| 28 Tagen | −50 | +5 |

Die angezeigte Spanne enthielt den wahren Wert nach 10 Tagen nur in rund 40 % der Fälle. Ganz am Anfang steht bei 80 kg und 183 cm „Du verbrauchst am Tag etwa 2.160 kcal“, und „Ziel ausrechnen“ schlägt zum Halten 2.150 vor.
- **Ort:** `body-logic.js` `estimateTdee`. Erstens `priorRest = bmr * 1.2`. Zweitens `tdee = rest + eatTotal / days`: Die Trainings-kcal werden immer durch 28 geteilt, auch wenn es erst 10 Tage Training gibt.
- **Vorschlag a (sicher richtig):** durch die Tage seit der ersten Einheit teilen, mindestens 7, höchstens 28. Bringt nach 10 Tagen rund 90 kcal.
- **Vorschlag b (Abwägung):** Startwert Grundumsatz × 1,4 statt 1,2. Die FAO/WHO nennt für einen sitzenden oder leicht aktiven Alltag 1,40 bis 1,69 (dort ist Bewegung in der Freizeit schon enthalten, 1,4 ist deshalb eher die Obergrenze). **Kehrseite:** Wer den ganzen Tag sitzt (tatsächlich 1,2), bekäme nach 10 Tagen rund 250 kcal zu viel angezeigt, heute 60 zu wenig. Mittelweg 1,3.
- **Vorschlag c:** In „Ziel ausrechnen“ bei `source: 'prior'` und unter 21 Tagen dazuschreiben: „Noch ein grober Startwert. Nach vier Wochen Essen und Wiegen wird er genau.“ Heute steht das nur unter „So wird gerechnet“.
- Leon betrifft es nur, wenn seine Einträge jünger als vier Wochen sind.

### 4. Aufbau mit gleicher Taille: Verbrauch 165 kcal zu hoch
- **Beispiel:** +0,3 kg pro Woche, Taille unverändert: im Schnitt +165 kcal, der wahre Wert lag nur in 3 % der Fälle in der Spanne. Wächst die Taille mit, ist der Fehler −12.
- **Folge:** Wer mit seinem Essen genau 0,3 kg pro Woche zunimmt und in „Ziel ausrechnen“ 0,3 wählt, soll plötzlich rund 165 kcal mehr essen und nimmt dann zu schnell zu.
- **Ort:** `estimateTdee`, `slopeRest += 0.5 * fittedKgPerDay * KCAL_PER_KG` nach `waistSteady`. Aus 4.7.2, steht nicht in `RECHNUNGEN.md`.
- **Vorschlag:** Zuschlag streichen (Fehler dann −4). Schwankungen dämpft die Rechnung schon über alle Wiegungen. Die Idee „das ist kein Fett“ stimmt zwar oft, dann müsste aber auch das Ziel mit weniger als 7.700 kcal je Kilo rechnen.

### 5. „78 kg erreicht“ nach einer einzigen Wiegung
- **Beispiel in der App:** Trend 81,0, eine Wiegung mit 78,0 (Tippfehler, Wasser): „78 kg erreicht. Leg ein neues Ziel fest“, während daneben der Trend 80,9 steht. Die Prognose ist weg, solange die Wiegung bleibt.
- **Auch ohne Tippfehler zu früh:** bei −0,5 kg pro Woche 5 bis 10 Tage, bei −0,25 rund 20 Tage.
- **Ort:** `body-logic.js` `weightGoalStatus`, `reachedOn`. Schon in 4.7.2 so.
- **Vorschlag:** „Erreicht“, sobald die Trendlinie das Ziel erreicht (trifft den wahren Tag auf 2 bis 4 Tage genau). Gibt es noch keinen Trend, zwei Wiegungen hintereinander. Berührt eine einzelne Wiegung das Ziel: „Heute zum ersten Mal 78 kg gewogen“. Schon erreichte Etappen dadurch nicht zurücknehmen.

### 6. „Kommt nicht voran“ ist oft Zufall
Verglichen werden die zwei besten Einheiten aus vier Wochen gegen die zwei besten davor. Gibt es im einen Zeitraum mehr Einheiten, liegt sein Bestes allein durch Zufall höher. Simuliert mit gleich gebliebener Kraft und 2 % Tagesform:

| Einheiten neu / davor | „stärker“ | „schwächer“ |
| --- | --- | --- |
| 1 / 4 (nach Urlaub oder Krankheit) | 11 % | **47 %** |
| 2 / 4 | 7 % | **47 %** |
| 4 / 2 | **48 %** | 7 % |
| 4 / 4 | 19 % | 19 % |
| 8 / 8 | 14 % | 15 % |

- **Ort:** `progress-logic.js` `strengthTrend`.
- **Vorschlag:** Auf beiden Seiten gleich viele Einheiten nehmen (die jüngsten, so viele wie der kleinere Zeitraum hat), davon die zwei besten. Mit nur einer Einheit: „noch kein Vergleich“ statt Urteil. Schwelle von 1,5 auf 2,5 % anheben, wie im Wochenvergleich (von mir nicht simuliert).
- Dazu: Unter „Kommt nicht voran“ steht auch, was „gleich“ blieb. Besser „Gleich geblieben oder schwächer“.

## Kleiner

7. **Text stimmt nicht:** „Tage ohne vollständige Einträge zählen nicht mit“ (So wird gerechnet). Ausgelassen werden nur Tage unter 800 kcal. Ein Tag mit 900 statt 2.600 kcal zählt voll. Jeder fünfte Tag so: 60 kcal zu niedrig. Jeden dritten Tag 600 kcal vergessen: 200 zu niedrig. Vorschlag: „Tage unter 800 kcal zählen nicht mit.“ (`view-body.js`)
8. **„0 von 6 Vergleichen stärker“** nach einem Training mit genau denselben Werten klingt nach Versagen. Vorschlag: den größten Teil nennen: „6 gleich“, „4 stärker, 2 gleich“. (`view-week.js` `countsText`)
9. **Ziel ausrechnen, sehr wenig Kalorien und viel eigenes Eiweiß:** Ziel 1.200 kcal, die Makros ergeben 1.575 (250 g Eiweiß, 55 g Fett). Vorschlag: Hinweis zeigen, sobald die Makros mehr als 50 kcal über dem Ziel liegen. (`goal-plan.js` `planGoals`)
10. **Mehr Gewicht mit eingebrochenen Folgesätzen** gilt als stärker: 3 × 80 × 10 → 82,5 × 9, 80 × 6, 80 × 5. Beim besten Satz stimmt das. Vorschlag: ab 20 % weniger Volumen das in der Zeile dazuschreiben, das Urteil lassen.
11. **Prognose-Spanne** traf in 75 bis 83 % der Fälle. In Ordnung, „ca.“ steht dabei. Der Abschlag 0,75 auf die Unsicherheit könnte weg.
12. **`dayIndex`** rundet die örtliche Mittagszeit. In Portugal, England oder auf den Kanaren kann der Abstand über die Zeitumstellung um einen Tag danebenliegen, in Deutschland nicht. Besser mit `Date.UTC` aus Jahr, Monat, Tag. (Am Code gelesen, nicht ausprobiert.)

## Geprüft und richtig
- **Maximum:** 80 × 8 = 99,3 · 80 × 10 = 106,7 · 80 × 12 = 112 · 10 + 2 Partials = 109,3. Übergang bei 10 ohne Sprung.
- **Körperfett und Grundumsatz:** Beispiel aus der Doku ergibt 18,7 % und 1.791 kcal. Navy 15,2, in der Doku steht 15,1.
- **Trainingsverbrauch:** 80 kg, 57 Minuten, 15 Sätze mit 60 kg × 10: 249 kcal (Doku „rund 230“, hängt am Gewicht). Fehlende oder unsinnige Zeit wird sinnvoll ersetzt.
- **Tagesverbrauch mit rund zehn Wochen Daten:** Fehler im Mittel 10 bis 15 kcal, Streuung 55, die Spanne stimmt in 92 %. Fehlen 30 % der Tage ganz, bleibt es dabei.
- **Gewichtstrend:** im Mittel 0,1 bis 0,25 kg und 0,06 bis 0,08 kg pro Woche daneben, bei ruhigem Verlauf.
- **Ziel ausrechnen:** 2.560 − 550 = 2.000 stimmt, auch mit Trennung nach Trainingstag.
- **Am Code nachgelesen, ohne Fund:** Sätze je Muskel (überall Nebenmuskel halb), Volumen, Drops, Durchschnitt Essen ohne heute, Serie in Wochen.

**Quellen** (nur Auszüge aus der Suche, keine Volltexte):
- MET 3,5 / 5,0 / 6,0: bestätigt, auch in der Fassung 2024 ([Compendium](https://pacompendium.com/conditioning-exercise)).
- RFM-Formel bestätigt ([Woolcott und Bergman](https://www.nature.com/articles/s41598-018-29362-1)).
- Eiweiß: 1,6 g je Kilo bestätigt ([Morton 2018](https://pubmed.ncbi.nlm.nih.gov/28698222/)). Die 2,2 fand ich dort nicht belegt.
- Prognose: Die Quelle nennt eine **Halbwertszeit** von etwa einem Jahr ([Hall 2011](https://pubmed.ncbi.nlm.nih.gov/21872751/)), die App nimmt ein Jahr als Zeitkonstante, das entspricht 253 Tagen Halbwertszeit. Bei 4 kg mit 0,5 pro Woche macht das nur wenige Tage aus. Rechnung lassen, Satz in der Doku berichtigen.
- Alltagsfaktor: [FAO/WHO](https://www.fao.org/4/y5686e/y5686e07.htm).
- „Nebenmuskeln halb“ (Pelland): in einer Suche nicht wiedergefunden, bleibt unbestätigt.

## Bedienung: Tipps im Vergleich
Gezählt ab dem Training-Reiter, der Reiterwechsel zählt mit.

| Aufgabe | 4.7.2 | jetzt |
| --- | --- | --- |
| Ganzes Training, 15 Sätze mit Aufwärmen, abschließen | 16 | 16 |
| Andere Wiederholungen, mit Enter abhaken | 2 | 2 |
| Übung tauschen, bis zur Auswahl | 2 | 2 |
| Gewohntes Essen | 4 | **2** |
| Skyr 250 g suchen und eintragen | 4 | 4 |
| Vortag ganz übernehmen | 5 | 5 |
| Schnell, 500 kcal | 3 | 3 |
| Wiegen | 4 | **3** |
| Maße öffnen | 4 | **2** |
| Letzte Woche vergleichen | 3 | **2** |
| Übung zum Plan-Tag | 4 | 4 |
| Verlauf einer Übung | 3 | 3 und einmal scrollen |
| **Backup herunterladen** | 3 | **4** |
| **Wochentag ändern, bis zum Fenster** | 3 | **4** |
| **Tagesziele öffnen** | 2 | **3** |
| **Nährwerte aus Text** | 2 | **3** |
| **Drücken/Ziehen ansehen** | 1, weiter unten | **2** |

In beiden Apps musste ich im Training nie selbst scrollen. Die nächste Übung klappt auf und rückt ins Bild. Alles in der Tabelle geht mit dem Daumen, nur Plan-Zahnrad, ⋯ und Trainingszeit liegen oben.

### Vorschläge zur Bedienung (keiner dringend)
13. **Wochentag ändern:** Auf der Tagesseite im Plan steht „Mo · 6 Übungen, 13 Sätze“. Diese Zeile antippbar machen und „Tag bearbeiten“ öffnen: 3 statt 4 Tipps, und man findet es. Hinter ⋯ vermutet es niemand.
14. **Tagesziele:** Ein Tipp auf die Ringe zeigt schon „Ziele ändern“, ebenfalls 3 Tipps. Das reicht, nichts tun.
15. **Nährwerte aus Text:** Im Fenster „Eintragen“ neben „Netto“ und „Vortag“ einen Chip „Text“. Wer eintragen will, ist schon dort.
16. **Backup:** Der vierte Tipp ist in Ordnung, weil es selten ist. Der Punkt am Plan-Reiter erinnert schon, wenn es Zeit wird. Nichts tun.

## Texte
- Keine Gedankenstriche in den Sätzen der durchsuchten Dateien. „Montag – Push“ im Tagesnamen ist nötig und wird getrennt angezeigt.
- „Für die Schätzung: mind. 3 Wiegungen über 7 Tage oder Größe & Geschlecht angeben“ → „Trag Größe und Geschlecht ein. Oder wiege dich dreimal, verteilt auf mindestens sieben Tage.“ (`body-logic.js` `estimateTdee`)
- „Kalorien an mind. 7 abgeschlossenen Tagen nötig (bisher 3)“ → „Noch 4 Tage Essen eintragen, dann klappt die Schätzung.“
- Doppelte Namen: „Haken“, „Daily“ und „Dailys“ meinen dasselbe, „Check-in“ und „Gewicht eintragen“ auch. Je einen Namen nehmen, zum Beispiel „Daily“ und „Wiegung“.
- „Part.“ und „W“ in der Satz-Tabelle werden für Neue nirgends direkt erklärt. Ein Satz im Satz-Menü genügt: „Part. sind Teilwiederholungen am Ende des Satzes, sie zählen halb.“
- „Aus 26 Tagen Essen und Wiegen“, „ca. 5 Wochen, noch unsicher“, „heute zählt noch nicht“: gut, so lassen.

## Nicht geprüft
- Echtes Handy, echte Kamera, Tastatur und Daumen, iPhone. Einhändig heißt hier: Lage im Bild und Zahl der Tipps.
- Leons echte Daten. Ob ihn Punkt 1, 3 und 4 treffen, hängt davon ab, ob er Körpergewicht mitrechnet, seit wann er einträgt und ob er die Taille misst.
- Wochenplan-Rechnung nach Planänderungen (`planCalendar`), Text-Import, Backup einspielen: nur gelesen oder gar nicht angesehen, das haben die Prüfrunden und 06.
- Der Verbrauch ist gegen simulierte Menschen geprüft, die genau nach der 7.700er-Regel leben. Echte Körper weichen davon ab.
- Von den Vorschlägen sind nur 3a mit 3b, 4 und 5 durchgerechnet. 1, 2 und 6 brauchen beim Einbauen eigene Tests.
