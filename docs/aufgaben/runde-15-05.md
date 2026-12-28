# Prüfrunde 15 · Chat 05 · Aussehen und Rechnungen

Geprüft: **Version 4.33.0** (Stand 216d8f3), 28.12.2026, nur Demo-Daten und erfundene Beispiele. Kein Code geändert.

## Ergebnis
- **Aussehen:** Der Stil von 4.7.2 ist wieder da. Keine Seite und kein Fenster fällt heraus.
- **Rechnungen:** Keine falsche Zahl gefunden. Die sechs Funde aus `05-ergebnis.md` sind behoben.
- **Nennenswert: 1** (abgeschnittener Text auf 360 px, nur ohne Tagesziele). Damit zählt die Runde nach der strengen Regel nicht.
- **Kleinigkeiten: 6.**

## Nennenswert

### 1. „kein Ziel festgel…“ ist auf schmalen Handys abgeschnitten
- **Schritte:** App leer starten (keine Tagesziele), Breite 360, Reiter Ernährung.
- **Gesehen:** In beiden Kacheln oben steht „kein Ziel festgel…“.
- **Erwartet:** Der Text ist ganz zu lesen, zum Beispiel „ohne Ziel“.
- **Gemessen:** abgeschnitten bei 360, vollständig bei 375, 384, 390 und 412. Leons Handy ist mit 412 nicht betroffen.
- **In 4.7.2:** nein, dort stand in den Kacheln kein solcher Text.
- **Stelle:** `js/nutri-parts.js:29`.
- **Einordnung:** Die Regel nennt „Abgeschnittenes im üblichen Fall“. Jeder neue Nutzer mit 360 px sieht das auf der ersten Ernährungsseite. Der Schaden ist klein, direkt darunter steht „Tagesziele festlegen“. Ob die Runde daran scheitert, entscheidet die Leitung.

## Kleinigkeiten
1. **„Ziel ausrechnen“ sagt „Eiweiß und Fett bleiben wie bei dir“, senkt aber das Fett.** Nachgestellt: Frau, 166 cm, rund 63 kg, bisher 1.900 kcal mit 150 g Eiweiß und 80 g Fett, 0,5 kg pro Woche abnehmen. Die Tabelle zeigt 45 g Fett „bisher 80“, der Satz darunter das Gegenteil. Die Zahlen stimmen, der Satz nicht. Vorschlag für diesen Fall: „Eiweiß bleibt wie bei dir, Fett ist niedriger, damit noch Kohlenhydrate übrig bleiben.“
2. **Erklärung im Wochenvergleich ist veraltet.** Unten steht „erst die Last, dann die Wiederholungen, dann das Volumen“. Seit 4.32.0 entscheidet zuerst der beste Satz (`js/view-week.js:92`). Vorschlag: „Zuerst zählt dein bester Satz, dann alle Wiederholungen zusammen, dann das Volumen.“
3. **Körpergewicht im Wochenvergleich:** Heute 3 kg schwerer gewogen, gleiche Dips: „86,9 × 8 → 89,9 × 8 gleich“. Das Urteil ist richtig, sieht aber wie ein Fehler aus. „+5 kg × 8 → +5 kg × 8“ wäre sofort klar.
4. **Ausreißer verdeckt die Prognose.** Trend 81,8 kg, einmal 79,8 kg gewogen, Ziel 80: Statt der Wochenangabe steht dort bis zum Erreichen nur noch „Am 15. Februar zum ersten Mal 80 kg gewogen“. Bei langsamem Tempo dauert das Wochen. Vorschlag: Prognose zusätzlich zeigen.
5. **Tagesziele bei 360:** Bei „Kohlenhydrate“ rutscht das Wort unter seinen Farbpunkt, die anderen vier Zeilen nicht.
6. **Muskeln, „Vier Wochen“, bei 360:** Die Farbkästchen der Legende sind stark zusammengedrückt, weil „Ziel für vier Wochen erreicht“ so lang ist.

Nur gerechnet, nicht in der App gesehen: Kurz vor dem Ziel kann etwa einen Tag lang „Trend 80,0“ dastehen, obwohl das Ziel 80 noch nicht als erreicht gilt, weil der Trend noch 80,01 bis 80,04 ist.

## Aussehen: was ich verglichen habe
- Neu gegen 4.7.2 nebeneinander, 71 Seiten und Fenster je Durchgang. Alle angesehen in Papier bei 360 (ohne Scrollen, der unterste Rand war nicht im Bild). Orange bei 412: alle Reiter und fast alle Fenster, die meisten direkt neben den alten Bildern. Graphit bei 412: zwölf wichtige Seiten. Leere App bei 360: die fünf Reiter und die Suche.
- **Vorhanden wie früher:** farbiger Schein oben, Verlauf auf Hauptknöpfen und Balken, getönte Nebenknöpfe, Kartenverlauf, warme Tönung bei erledigten Sätzen und Übungen, Datumskacheln, Tageskarten im Plan, Milchglas hinter Fenstern, Symbole in leeren Ansichten, feste Farben für die Nährwerte, gefüllte Kurven.
- **Bewusst anders:** Die große Karte „Heute · Push“ mit Ring gibt es nicht mehr. Uhr und Ring sitzen im Kopf, der Schein liegt dahinter. So steht es in `RICHTUNG.md`.

## Rechnungen: frische Beispiele

### Körpergewicht
| Fall | Ergebnis | richtig |
| --- | --- | --- |
| +10 kg × 8/7, dabei 2,3 kg leichter | gleich, kein Bestwert | ja |
| ohne Zusatz × 12/10, 3 kg schwerer | gleich, kein Bestwert | ja |
| Zusatz 7,5 → 10, 2 kg leichter | +2,5 kg, Bestwert | ja |
| Zusatz 10 → 7,5, 3 kg schwerer | −2,5 kg | ja |
| Band −20 → −15 | +5 kg, Bestwert | ja |
| Band −20 → −25, 4 kg schwerer | −5 kg | ja |
| 2 kg schwerer, eine Wdh. weniger | −1 Wdh. | ja |

In der laufenden App nachgestellt: 83,9 statt 80,9 kg eingetragen, Dips wie letztes Mal: „gleich“, kein Bestwert.

### Wochenvergleich
| Vorher → jetzt | Maximum | Ergebnis |
| --- | --- | --- |
| 60 × 12/11/10 → 60 × 13/10/9 | 84,0 → 86,0 | stärker, Bestwert |
| 60 × 8/8/8 → 60 × 7/9/9 | 74,5 → 77,1 | stärker, Bestwert |
| 62,5 × 9/8 → 65 × 8/7 | 80,4 → 80,7 | stärker |
| 62,5 × 9/8 → 65 × 6/6 | 80,4 → 75,5 | gleich |
| 70 × 10/9/8 → 70 × 9/9/9 | 93,3 → 90,0 | schwächer |
| 60 × 8/8/8 → 60 × 8/8 | 74,5 → 74,5 | schwächer (Volumen −33 %) |

17 Paare insgesamt. In keinem war eine Übung zugleich „schwächer“ und Bestwert.

### Verbrauch (selbst simuliert, 60 Verläufe je Feld, 166 cm, 63 kg, Frau, dreimal Training)
Mittlerer Fehler in kcal am Tag:

| Alltag | 7 Tage | 14 | 21 | 28 | 56 |
| --- | --- | --- | --- | --- | --- |
| × 1,2 | +131 | +77 | +33 | +19 | +7 |
| × 1,3 | −4 | +34 | +18 | +17 | −5 |
| × 1,45 | −207 | −111 | −41 | −14 | −9 |

- Aufbau mit gleicher Taille nach 70 Tagen: +5 kcal, der alte Zuschlag ist weg.
- Trainingsteiler von Hand: drei Einheiten in sechs Tagen 1.839 kcal, App 1.840. Fünf in zwölf Tagen 1.837, App 1.840. Eine gestern 1.789, App 1.790.
- Bei 14 bis 28 Tagen trifft die gezeigte Spanne in 78 bis 95 % der Fälle.

### Ziel erreicht
- Tippfehler 70 statt 79 kg: nicht erreicht. Eine Wiegung am Ziel ohne Trend: nicht erreicht. Zwei hintereinander: erreicht.
- 80 → 78 kg mit 0,5 kg pro Woche: wahr am 03.02., App 05.02. Zwischenziel 79: 20.01. Zunahme 70 → 71 kg: wahr am 03.02., App 03.02.
- Danach wieder zugenommen: bleibt erreicht. Einzelne Wiegung am 20.12.2026: gilt weiter nach alter Regel.

### Vier-Wochen-Vergleich
- Vier gegen vier Einheiten, 5 % mehr: „+5 %“. Eine Einheit nach dem Urlaub: kein Urteil.
- Fünf gegen zwei mit altem Ausreißer 120: „gleich“. 2,4 % mehr: „gleich“, 2,5 %: „stärker“.

## Tests
`npm test`: 282 von 282 bestanden. Die Browser-Tests (`npm run test:e2e`) habe ich in dieser Runde nicht gestartet.

## Nicht geprüft
- Echtes Handy, iPhone, Samsung Internet, echte Kamera, echte Daten.
- Graphit und Orange bei 360 sowie Papier bei 412 sind erzeugt, aber nur in Stichproben angesehen. Die übrigen sechs Farbschemata nicht.
- Kontraste nur mit dem Auge, nicht gemessen.
