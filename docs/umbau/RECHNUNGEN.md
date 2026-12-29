# Rechnungen: geprüft, geändert, belassen

Stand 4.57.0. Verglichen mit 4.7.2. Eingetragene Werte bleiben immer, wie sie sind. Geändert haben sich nur Auswertungen.
Die Seiten der Studien waren aus der Arbeitsumgebung nicht abrufbar. Gelesen wurden Auszüge und Zusammenfassungen aus der Websuche. Was nur daraus stammt, ist mit (A) markiert.

## Geändert

### 1. Gewichtstrend
- **Alt:** zwei Verfahren nebeneinander. Die Anzeige glättete mit 25 % je Tag und lief der Entwicklung etwa 3 Tage hinterher. Die Prognose glättete mit 10 % je Tag über 28 Tage und legte eine Gerade hindurch. Beide nannten verschiedene Trendgewichte.
- **Neu** (`js/trend.js`): eine Rechnung für Zahl, Linie, Tempo und Prognose. Gewicht und Tempo werden gemeinsam geschätzt (Kalman-Filter, rückwärts geglättet). Die Streuung passt sich an die eigenen Wiegungen an, ein einzelner Ausreißer zählt wenig, zwei in dieselbe Richtung zählen voll.
- **Grund:** 1.500 simulierte Verläufe je Fall, in denen das wahre Gewicht bekannt ist (100 Tage, Streuung 0,35 und 0,6 kg, täglich bis einmal in 5–6 Tagen gewogen). Mittlerer Fehler bei gleichmäßiger Ab- oder Zunahme, Streuung 0,35 kg:

| Gewogen | Trendgewicht: Anzeige alt | Prognose alt | neu | Tempo alt | neu |
| --- | --- | --- | --- | --- | --- |
| täglich | 0,25 kg | 0,22 kg | 0,22 kg | 0,10 kg/Wo. | 0,12 kg/Wo. |
| jeden 2. Tag | 0,27 kg | 0,26 kg | 0,23 kg | 0,12 kg/Wo. | 0,11 kg/Wo. |
| alle 5–6 Tage | 0,31 kg | 0,31 kg | 0,26 kg | 0,15 kg/Wo. | 0,10 kg/Wo. |

- **Schwäche:** Kurz nach einem Wechsel von Diät zu Aufbau lag die alte Anzeige beim Gewicht näher (täglich 0,20 statt 0,29 kg), beim Tempo ist neu besser als die alte Prognose (0,32 statt 0,42 kg/Wo.). Bei täglichem Wiegen und ruhigem Verlauf ist das Tempo minimal ungenauer.
- **Quelle:** Standardverfahren, Rauch, Tung und Striebel 1965. Die Zahlen oben sind selbst gemessen.
- **Ab wann:** 5 Wiegungen über 10 Tage in vier Wochen. Bei seltenem Wiegen genügen 4 über drei Wochen in den letzten acht Wochen, sonst in den letzten vier Monaten (`trendWindow`). Die letzte Wiegung darf vier Wochen her sein, bei noch seltenerem Wiegen anderthalb Abstände, höchstens sechs Wochen. So bleibt der Trend auch bei „1. und 15.“, alle drei Wochen oder monatlich jeden Tag stehen (Tempo bei Wiegen alle 7 bis 16 Tage im Schnitt 0,11 bis 0,13 kg pro Woche daneben).
- **Tippfehler:** Zwei Abweichungen hintereinander gelten nur als echt, wenn sie ähnlich groß sind. 3.000 simulierte Verläufe je Fall, ein Wert 10 kg daneben: Trend um mehr als 1 kg falsch in 0 bis 2 % statt 8 bis 15 %. Normale Verläufe und echte Sprünge bleiben gleich gut.
- **Dazu:** Spannen, die nichts aussagen („3–59 Wochen“), stehen jetzt als „ca. 5 Wochen, noch unsicher“ da.

### 2. Trainingsverbrauch
- **Alt:** 4,5 bis 6,5 MET. Unter 10 Minuten Zeit galt immer die Schätzung aus den Sätzen plus 10 Minuten: 6 Sekunden Training ergaben 81 kcal.
- **Neu:** 3,5 bis 5,5 MET. Die gemessene Zeit gilt, sobald sie mindestens 1 Minute je Satz beträgt. Sonst 3,5 Minuten je Satz plus höchstens 10 Minuten Aufwärmen, höchstens 1 Minute je Satz.
- **Grund:** Das Compendium of Physical Activities nennt 3,5 MET für Krafttraining mit mehreren Übungen (02054), 5,0 für Kniebeugen und Kreuzheben (02052), 6,0 für sehr anstrengendes (02050) (A). Gemessen wurden bei 15 trainierten Männern 342 ± 69 kcal in 61 Minuten mit 8 Übungen (A), das sind grob 4 MET. 4.7.2 lag darüber. Netto, also ohne das, was du auch auf dem Sofa verbrauchst.
- **Beispiel:** 80 kg, 57 Minuten, 15 Sätze: alt 305 kcal, neu rund 230. In der App auf Zehner gerundet.
- **Folge:** Der Tagesverbrauch insgesamt bleibt fast gleich, nur der Abstand zwischen Ruhetag und Trainingstag wird kleiner.

### 2b. Tagesverbrauch in den ersten Wochen
- **Alt:** Startwert Grundumsatz × 1,2, Trainings-kcal immer durch 28 Tage geteilt, auch wenn es erst zehn Tage Training gab. **Neu:** Grundumsatz × 1,3, geteilt durch die Tage seit der ersten Einheit (mindestens 7, höchstens 28).
- **Grund:** 60 simulierte Verläufe je Fall (183 cm, 82 kg, viermal Training pro Woche, Wiegungen ± 0,5 kg), Fehler im Mittel:

| Alltag ohne Training | nach 10 Tagen alt | neu | 21 Tage alt | neu | 28 Tage alt | neu | 70 Tage alt | neu |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| nur sitzen (× 1,2) | −66 | +128 | −8 | +67 | +4 | +22 | +4 | +9 |
| wenig (× 1,3) | −164 | +35 | −68 | +9 | −23 | −2 | −5 | −1 |
| mäßig (× 1,45) | −343 | −135 | −129 | −58 | −60 | −39 | −14 | −10 |
| aktiv (× 1,6) | −541 | −331 | −192 | −115 | −97 | −76 | −15 | −10 |

- **Kehrseite:** Wer den ganzen Tag sitzt, bekommt am Anfang etwas zu viel angezeigt, ab vier Wochen spielt das kaum noch eine Rolle. Mit × 1,4 wären es für diese Person nach zehn Tagen +223.
- **Quelle:** FAO/WHO nennen für einen sitzenden oder leicht aktiven Alltag samt Freizeit 1,40 bis 1,69 (A). Weil das Training hier extra dazukommt, liegt der Startwert darunter.

### 2c. Kein Zuschlag mehr bei gleicher Taille
- **Alt:** Stieg das Gewicht bei gleicher Taille, zählte nur die halbe Zunahme als Energie. **Neu:** gestrichen, jedes Kilo zählt 7.700 kcal.
- **Grund:** Bei 0,3 kg Zunahme pro Woche lag der Verbrauch nach 70 Tagen im Schnitt 121 kcal zu hoch und nur in 23 % der Fälle in der gezeigten Spanne, ohne Zuschlag 1 kcal und 98 % (selbst simuliert). Schwankungen dämpft die Rechnung schon über alle Wiegungen.

### 3. Wochenvergleich bei anderem Gewicht
- **Alt:** Mehr Gewicht galt schon mit der Hälfte der Wiederholungen als „stärker“. 80 × 10 → 85 × 5 war ein Fortschritt.
- **Neu:** Ändert sich das Gewicht, entscheidet das geschätzte Maximum des besten Satzes. Bis 2,5 % darunter bleibt es ein Fortschritt (80 × 10 → 85 × 8: 106,7 → 105,5), bis 7,5 % „gleich“, darunter „schwächer“ (85 × 5: 95,6). Bei weniger Gewicht gilt dasselbe: ab 2,5 % mehr Maximum „stärker“, auch mit weniger Sätzen (80 × 5 → 72,5 × 10: 90 → 96,7). Bei gleichem Gewicht zählt zuerst ebenfalls der beste Satz: ab 2,5 % mehr Maximum oder einer ganzen Wiederholung mehr „stärker“, ab 2,5 % weniger „schwächer“ (außer das Volumen ist gestiegen). Dazwischen zählen die Wiederholungen aller Sätze zusammen und das Volumen. So kann eine Übung nicht zugleich Bestwert und „schwächer“ sein (80 × 10/9/7 → 80 × 12/7/5: Maximum 106,7 → 112, bis 4.30.0 „−2 Wdh.“, richtig ist „+2 Wdh., bester Satz“). Der Schnitt je Satz zählt nicht mehr allein: Er steigt schon, wenn der schwächste Satz wegfällt (80 × 10/9/7 → 80 × 10/9 galt bis 4.27.0 als „+10 % Vol.“, richtig sind −27 %). Angezeigt werden immer die echten Werte.

### 3b. Körpergewicht-Übungen: Zusatz und Wiederholungen entscheiden
- **Alt:** Verglichen wurde die Gesamtlast. 0,5 kg mehr auf der Waage machte aus vier Wiederholungen weniger „stärker, +0,5 kg“ und einen Bestwert.
- **Neu** (`setOnBase`): Für Wochenvergleich und Bestwerte rechnen beide Seiten mit derselben Körpergewicht-Basis. Damit zählen nur Zusatzgewicht (auch negatives, also Unterstützung) und Wiederholungen. 81,5 kg × 10/9/8 → 78,5 kg × 10/9/8 ist „gleich“, → 81 kg × 11/10/8 „+2 Wdh.“. Angezeigt und beim Volumen gezählt wird weiter die echte Gesamtlast. Sätze ohne gespeicherte Basis werden wie bisher nur untereinander verglichen.
- **Grund:** Zusatz und Wiederholungen hast du in der Hand, Wasser und Essen nicht.
- **Belassen:** Die Kraftkurve über Wochen zeigt die Gesamtlast, Abnehmen senkt sie also.

### 4. Verhältnis Drücken/Ziehen und Ober-/Unterkörper
- **Alt:** nur Hauptmuskeln. **Neu:** Nebenmuskeln halb, wie überall sonst in der App. Vorher widersprachen sich zwei Zahlen auf derselben Seite.
- **Quelle für „halb“:** Pelland u. a., Meta-Regression zu Trainingsvolumen: Indirekte Sätze mit 0,5 zu zählen, passte am besten zu den Daten (Vorabdruck) (A).

### 5. Bester Satz auf dem Bild zum Teilen
- **Alt:** Last × Wiederholungen, dadurch gewann oft der leichtere, längere Satz. **Neu:** geschätztes Maximum, wie bei den Bestwerten.

### 6. Kraftentwicklung je Übung (seit 4.10.0)
- **Neu:** Schnitt der zwei besten Einheiten der letzten vier Wochen gegen die vier davor. Beide Seiten nehmen gleich viele Einheiten (die jüngsten), ab 2,5 % zählt es, bei nur einer Einheit gibt es kein Urteil.
- **Grund:** Bis 4.30.0 zählte das Beste aus allen Einheiten ab 1,5 %. Wer im einen Zeitraum öfter trainiert, liegt dort schon durch Zufall höher. 3.000 simulierte Verläufe je Fall mit gleich gebliebener Kraft und 2 % Tagesform, fälschlich „stärker“ / „schwächer“:

| Einheiten neu / davor | alt | neu |
| --- | --- | --- |
| 1 / 4 | 11 % / 47 % | kein Urteil |
| 2 / 4 | 6 % / 49 % | 11 % / 11 % |
| 4 / 2 | 48 % / 7 % | 12 % / 10 % |
| 4 / 4 | 18 % / 17 % | 6 % / 6 % |
| 8 / 8 | 14 % / 13 % | 4 % / 3 % |

- **Kehrseite:** Echte 4 % mehr Kraft werden bei 4 / 4 in 82 % statt 93 % der Fälle erkannt.

### 6b. Ziel und Zwischenziel erreicht
- **Alt:** mit der ersten Wiegung am Ziel, auch durch Wasser oder Tippfehler. Bei 0,5 kg pro Woche war das im Schnitt 8 Tage zu früh, bei 0,25 kg 20 Tage. **Neu:** sobald der Trend dort ist, ohne Trend nach zwei Wiegungen hintereinander. Im Schnitt höchstens 2 Tage daneben (150 simulierte Verläufe je Fall, Streuung 0,5 kg).
- Erreichtes bleibt erreicht: Es zählt der Trend, wie er am jeweiligen Tag dastand. Wiegungen vor dem 29.12.2026 gelten weiter nach der alten Regel (`WG.trendReachedFrom`).

### 7. Durchschnitt beim Essen (seit 4.9.0)
- **Neu:** Der angefangene heutige Tag zählt nicht mit. Vorher drückte jedes Frühstück den Schnitt.

### 8. Kalender (seit 4.8.0)
- **Neu:** „Offen“ sind nur verpasste Trainings. Pausentage und Nachgeholtes gelten als erledigt.

### 9. Kalorienziel an Pausentagen (seit 4.14.0)
- **Alt:** Pausentage stehen auch im Plan und galten deshalb heute und in den nächsten Tagen als Trainingstag, am Mittwoch stand also das höhere Ziel da, erst am Tag danach das richtige. **Neu:** Pausentag, Skip und Krank gelten als Ruhetag. Seit 4.18.0 auch der Plan-Tag eines vorgezogenen Trainings.

### 10. Ziel ausrechnen (neu seit 4.13.0)
- Verbrauch ± Tempo × 7.700 ÷ 7, auf 50 kcal gerundet. Beispiel: Ruhetag 2.560, 0,5 kg weniger pro Woche: 2.560 − 550 = 2.010 → 2.000 kcal.
- Ohne eigene Werte 2 g Eiweiß und 0,9 g Fett je Kilo, 30 g Ballaststoffe. Üblich sind 1,6–2,2 g Eiweiß je Kilo beim Krafttraining (Morton u. a. 2018) (A). Bei bekannter Größe zählt höchstens das Gewicht bei BMI 30, weil Körperfett kein Eiweiß braucht (180 kg bei 180 cm: 195 statt 360 g). Blieben bei sehr niedrigem Ziel unter 50 g Kohlenhydrate, sinken Fett auf 0,7 und vorgeschlagenes Eiweiß auf 1,6 g je Kilo.
- Tempo höchstens 0,75 kg pro Woche beim Abnehmen und 0,3 kg beim Zunehmen. Unter dem Grundumsatz steht ein Hinweis. Liegen die Makros durch eigenes Eiweiß und Fett mehr als 50 kcal über dem Ziel, liefert die Rechnung den Abstand (`over`).
- Weniger als 1.200 kcal schlägt die App nicht vor. Dann gilt das Tempo aus diesen 1.200 kcal (`pace`, `floored`), nicht das gewählte: 1.730 − 1.200 = 530 kcal am Tag = 0,48 kg pro Woche. Das Datum rechnet wie die Gewichtsziele mit nachlassendem Tempo (`hallDays`).

### 11. Genauigkeit in der Anzeige
- Körperfett ohne Nachkommastelle und mit Hinweis „auf 3 bis 4 Punkte genau“. Tagesverbrauch mit wahrscheinlicher Spanne unter „So wird gerechnet“. Wirkung des Kalorienziels auf 0,1 kg pro Woche, unter 80 kcal Abstand heißt es „hältst du dein Gewicht“. Mit eigenem Ziel an Trainingstagen rechnen Ziel und Verbrauch mit demselben Anteil der Trainingstage (`trainShare`, `goalVsBurn`): geplante Tage der nächsten Woche, bei Trainings ohne festen Wochentag der Anteil der letzten 28 Tage. Sonst kippt die Aussage nach einer Pause oder bei freiem Plan.

## Geprüft und belassen

| Rechnung | Von Hand nachgerechnet | Warum sie bleibt |
| --- | --- | --- |
| Geschätztes Maximum: Brzycki bis 10 Wdh., darüber Epley | 80 × 8 → 80 × 36 ÷ 29 = 99,3 kg; 80 × 12 → 80 × 1,4 = 112 kg; bei 10 beide gleich | Übliche Formeln. Ab etwa 10 Wiederholungen werden alle ungenauer (Mayhew 2008, Reynolds 2006) (A). Eine neue Formel, die vom Gewicht abhängt (arXiv 2603.17495, 2026), ist noch nicht begutachtet und wäre mit Pin-Stufen nicht nutzbar. Als Vergleich mit dir selbst reicht die jetzige. |
| Teilwiederholungen zählen halb | 10 + 2 Partials = 11 | Vereinbarung, in der ganzen App gleich |
| Bestwert | erst ab 0,15 kg bzw. 0,5 % mehr | verhindert Bestwerte durch Rundung |
| Volumen | Last × Wiederholungen, Dropstufen dazu, Aufwärmsätze nicht | stimmt |
| Sätze je Muskel | Hauptmuskel 1, Nebenmuskel 0,5 | siehe Nr. 4 |
| Tagesverbrauch | 26 Tage, Schnitt 2.430 kcal gegessen, 250 kcal am Tag aus dem Körper → rund 2.680 | Energiebilanz über alle Wiegungen, Ausreißer gedämpft, 7.700 kcal je Kilo |
| Grundumsatz: Katch-McArdle, sonst Mifflin-St Jeor | 80,9 kg, 18,7 % Fett → 65,8 kg × 21,6 + 370 = 1.791 | übliche Formeln, nur Startwert und Untergrenze |
| Körperfett: 40 % US-Navy, 60 % RFM | 183 cm, Hals 38,7, Taille 85,1: Navy 15,1 %, RFM 21,0 % → 18,7 % | Navy lag bei fitten Soldaten im Schnitt 2,6 Punkte zu niedrig (A). Das Mittel gleicht das etwa aus. Ein direkter Vergleich an Trainierten fand sich nicht. |
| Prognose | Tempo lässt mit einer Zeitkonstante von einem Jahr nach (das entspricht 253 Tagen Halbwertszeit) | Hall u. a., The Lancet 2011, nennen eine Halbwertszeit von etwa einem Jahr (A), die App rechnet also etwas vorsichtiger. Bei 4 kg mit 0,5 kg pro Woche macht das nur wenige Tage aus. |
| Energie aus Makros | 4 / 4 / 9, Ballaststoffe 2 kcal je g | EU-Lebensmittelverordnung 1169/2011 |
| Menge bis zum Ziel | (Ziel − gegessen) ÷ kcal je Gramm, abgerundet | stimmt |
| Netto-Analyse | Summe der Zutaten ÷ Gewicht des fertigen Gerichts | berücksichtigt verdampftes Wasser |

### Vergessene Trainingszeit (seit 4.18.0)
- **Alt:** Lief die Uhr länger als 3,5 Stunden, wurden 3,5 Stunden gespeichert, auch bei 40 Minuten Training. Das erhöhte den geschätzten Verbrauch. **Neu:** Das Training endet mit dem letzten Haken. Seit 4.19.0 auch am selben Abend, wenn 90 Minuten kein Haken mehr kam. Seit 4.20.0 läuft sie beim nächsten Haken weiter, die Lücke zählt nicht. Nur ganz ohne Haken gilt weiter die Obergrenze.

## Plan ändern, ohne Vergangenes umzuschreiben (4.20.0)
- **Alt:** Die Wochenseite und der Kalender rechneten vergangene Wochen mit dem heutigen Plan. Nach dem Verlegen von Freitag auf Samstag wurde aus „4 von 4“ ein „3 von 3“. **Neu:** Jeder Trainingstag merkt sich, bis wann ein Wochentag galt (`past`) und ab wann ein neuer gilt (`daySince`). Bei gelöschten Tagen bewahrt ein anderer Tag das auf.
- **Woche der Änderung (4.22.0):** Die laufende Woche ist eine feste Liste von Tagen (`past` von Montag bis Montag), der neue Plan gilt ab nächsten Montag (`daySince`). Eine Änderung verschiebt in der Liste nur Offenes: auf den neuen Tag, wenn er noch kommt und frei ist, sonst bleibt es am alten. Gemachtes bleibt an seinem Tag, Umbenennen ändert nichts. Wird ein offener Tag von einem anderen Training übernommen, merkt sich das verdrängte ihn (`planLost`) und bekommt mit dem nächsten festen Tag seinen Platz zurück. Am selben Tag zurückgelegt gilt der Stand von vorher (`planUndo`), außer es wurde inzwischen trainiert.
- **Ohne festen Tag:** zählt einmal je Woche, seit `daySince[0]`. Diese Woche schon gemacht: bekommt den Tag der Einheit. Was als nachgeholt für die Vorwoche zählt, zählt hier nicht noch einmal.
- **Vorgezogen oder nachgeholt:** Eine Einheit zählt zuerst in der Woche, in der sie gemacht wurde: 1. nachgeholt für den ältesten ausgefallenen Plan-Tag dieser Woche, 2. vorgezogen für einen späteren, sobald der ohne Training, Skip oder Krank vorbei ist, 3. nachgeholt über die Wochengrenze (höchstens sieben Tage später), 4. vorgezogen für den nächsten Plan-Tag, auch das erst, wenn er leer geblieben ist, also ohne Training, Skip und Krank (4.57.0: Ein Extra am Samstag hakte sonst den Montag ab, bevor er da war). Bis Freitag gilt eine Einheit am Montag also als nachgeholt für den Freitag davor. Bleibt auch dieser Freitag leer, zählt sie für diese Woche, und der alte ist offen (4.47.0). Über einen gemachten Plan-Tag hinweg nur in derselben Woche. (`madeUp` in `js/workout-math.js`).
- **Etwas anderes trainiert (4.46.0):** Der Tag gilt als trainiert. Fällt das geplante Training ganz aus, steht es trotzdem als offen in „Nachholen“, Kalendersumme und Quote (`missed` in `dayStatus`).
