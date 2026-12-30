# IRONLOG – Änderungen

In der App: **Plan › Zahnrad › Version · Was ist neu?**

## 8.1.1 – 30.12.2026 (Wegwischen, Viertel-Portionen)
- **Kurzmeldungen** lassen sich zur Seite oder nach unten wegwischen. Wischen über „Rückgängig“ löst es nicht aus.
- **Portionen:** Bis 4.25 gespeicherte Einträge trugen 0,3 statt 0,25. Beim Laden wird die getippte Zahl aus den Gramm hergeleitet (`withTypedCount`), Gramm und Nährwerte bleiben unverändert. Kopieren und Ändern rechnen damit wieder richtig.

## 8.1.0 – 30.12.2026 (Nach Updates suchen)
- **Einstellungen › App:** feste Zeile „Nach Updates suchen“ (`update-check`). Sie sieht sofort beim Server nach und zeigt das Ergebnis direkt darunter: neueste Version, wird geladen, bereit zum Neustart, kein Internet.
- Die automatische Suche beim Start und beim Zurückkehren bleibt unverändert.

## 8.0.2 – 30.12.2026 (Ohne „Gewohnt“)
- **Ernährung:** Die Vorschläge „Gewohnt“ sind auf Leons Wunsch weg (`usualFoods`, `nutri-usual`). „+“ in der Suche trägt weiter die zuletzt genutzte Menge ein.

## 8.0.1 – 30.12.2026 (Alle Seiten durchgeprüft)
Rechnungen, Datenbank und Backup sind unverändert. Alle Befunde: `docs/umbau/PRUEFUNG-8.0.1.md`.
- **Ernährung:** „Text“ steht als Knopf neben „Eintragen“, „Schnell eintragen“ liegt im Menü ⋯. Zahlen im Verlauf wieder ordentlich gesetzt.
- **Training:** Zeit über einer Stunde passt in die Kapsel („1:23 Std.“). Beim Verschieben über ⋯ bleibt die offene Übung offen. Auch mit „Bewegung reduzieren“ läuft kein Name in die Zeit.
- **Körper:** Umschalten auf links/rechts löscht keine Maße mehr, die Vorgabe folgt dem letzten Check-in, Plus und Minus zählen ab dem heutigen Wert.
- **Fortschritt:** Das gewählte Gerät ist immer zu sehen, nichts ragt bei schmalen Handys aus der Karte.
- **Plan:** Die Zeile mit Wochentagen bricht um, statt unter die Knöpfe zu laufen.
- **Dialoge:** Hinter Uhrzeit und Speichern scheint nichts mehr durch, rote Meldungen verschwinden beim Tippen.

## 8.0.0 – 30.12.2026 („Achse“: rund, weich, auf der Mitte)
Funktionen, Rechnungen, Datenbank und Backup sind unverändert, keine Bedienung braucht mehr Tipps. Auftrag: `docs/umbau/DESIGN-PLAN.md`.
- **Alle Seiten:** gleiche Kopfzeile mit mittigem Titel und je einem runden Knopf links und rechts, ein Raster (Rand 16, Abstand 12), eine Kartenform (Radius 32), genau eine leuchtende Karte je Seite. Acht Schriftgrößen und drei Stärken statt vieler.
- **Ringe und Balken** sind durchgehend mit runden Enden, Stufen und Stücke sind weg. Kalorien im Verlauf als glatte Säulen.
- **Training:** nächster Satz mit leuchtendem Haken, Wochenleiste mit Balken je Tag.
- **Ernährung:** Ringe mit „noch …“, Woche Montag bis Sonntag wie im Training. Zurückwischen führt zum letzten Tag der Woche davor.
- **Körper:** Trend groß in der Mitte, Heute und Woche daneben. **Fortschritt:** Figur und drei Zahlen in einer Karte. **Plan:** kleine Muskelfigur je Tag, Ring um den Wochentag zeigt die geschafften Sätze.
- **Dialoge:** Menge und Gewicht mit großer Zahl, Minus und Plus. Speichern bleibt unten immer sichtbar.
- **Bewegung:** Ringe füllen sich, große Zahlen laufen hoch; „Bewegung reduzieren“ schaltet beides ab.

## 7.2.0 – 30.12.2026 (Zwei Timer wie in Gym Tracker)
- **Trainingszeit** als Pille im Kopf mit Punkt, orange wenn sie läuft, gelb wenn sie angehalten ist, an jedem Tag sichtbar.
- **Satz-Timer** unter der Satznummer (bei zugeklappter Übung in der Kachel). Läuft beim nächsten offenen Satz, bleibt nach dem Haken stehen, still und ohne Vorgabe. Ersetzt die blasse Zeit neben der Trainingszeit.
- **Training:** Die Zeilen mit den letzten beiden Einheiten sind weg, die Liste steht unter ⋯ › Frühere Einheiten.

## 7.1.0 – 30.12.2026 (Weniger Text)
Funktionen, Rechnungen, Datenbank und Backup sind unverändert.
- **Alle Seiten und Dialoge:** Erklärsätze, doppelte Angaben und Nebenzeilen gestrichen oder gekürzt. Warnungen, Löschfragen und Fehlermeldungen sind geblieben.
- **Zahlen statt Sätze:** Verbrauch, Körperfett, Abstand zum Kalorienziel und Eiweiß je Kilo stehen als Kacheln.
- **Erklärungen auf Tipp:** „So wird gerechnet“ (Körper, Übung) und „Wie Ziele gelten“ (Ernährungsziele).
- **Plan:** Die Wochenziele zeigen nur Muskeln, denen Sätze fehlen, der Rest klappt auf. Ziele ändern über den Stift.
- **Einstellungen:** Die Zeile mit der Anzahl von Trainings, Übungen und Lebensmitteln am Seitenende ist weg.

## 7.0.0 – 30.12.2026 (Harmonie wie in Gym Tracker, eigener Stil)
Alle fünf Reiter, Unterseiten und Dialoge folgen jetzt derselben Ordnung, Grundlage ist `docs/umbau/RICHTUNG.md`. Funktionen, Rechnungen, Datenbank und Backup sind unverändert.
- **Gemeinsam:** Alles liegt in Karten einer einzigen Art mit gleichen Abständen, jede Zeile hat denselben Aufbau, keine schwebende Knopfleiste mehr. Schrift Inter (lokal, OFL), Verlauf von Amber nach Orange.
- **Eigener Stil:** Fortschritt erscheint in Stufen, als Ring (`stepRing`) und als Band.
- **Training:** Jede Übung ist eine eigene Karte mit Stand-Kachel („1/3“, fertig mit Haken).
- **Ernährung:** zwei Kacheln mit Stufenring für Kalorien und Eiweiß, Eintragen, Schnell und Scan direkt darunter, Mahlzeiten in einer Karte mit Uhrzeit-Kacheln.
- **Körper:** Gewogen und Trend nebeneinander, Diagramm, Zeitraum und Weg zum Ziel in einer Karte.
- **Fortschritt, Plan, Einstellungen:** alles in Karten, jeder Plantag mit Wochentag-Kachel, Symbolkacheln vor den Menüzeilen.
- Alter Stand: Zweig `sicherung-6.0.0`.

## 6.0.0 – 30.12.2026 (Neues Design „Glut“)
Alle fünf Reiter und ihre Dialoge neu gestaltet, Grundlage ist `docs/umbau/RICHTUNG.md`. Funktionen, Rechnungen, Datenbank und Backup sind unverändert.
- **Gemeinsam:** #000000 mit neutralen Flächen, eine Lichtfarbe, Schrift Figtree (lokal, OFL), Lichtband und Skala (`js/glut.js`), geglättete Trendlinie, neues App-Symbol und Startbild.
- **Training:** Lichtband statt Ring, Übungen als Zeilen, nur die offene Übung ist eine Karte, Ergebnis mit großen Zahlen, Kalender mit Lichtpunkten.
- **Ernährung:** eine Skala mit den restlichen Kalorien statt zwei Kästen, Mahlzeiten als Listen.
- **Körper:** Gewicht und Trendlinie als Blickfang, Weg zum Ziel als Strecke, neue Maßfigur, Eingabe auf Linien statt Kästchen.
- **Fortschritt:** neu gezeichnete Muskelfigur auf der Übersicht, Sätze je Muskel als Band, ruhiger Wochenvergleich, neues Bild zum Teilen.
- **Plan und Einstellungen:** Woche als durchgehende Linie, Backup-Stand groß oben, Farbschemata mit Vorschau.
- **Behoben:** Die Wochentage sind auch bei 320 px mindestens 44 px breit.
- Alter Stand: Zweig `sicherung-5.0.0`.

## 5.0.0 – 29.12.2026 (Umbau abgeschlossen)
Der Umbau aus `BAUPLAN.md` ist fertig: Optik von 4.7.2, neuer Aufbau, neue Bedienung, geprüfte Berechnungen. Die Schritte stehen unter 4.8.0 bis 4.63.0. Letzte Änderungen aus Prüfrunde 46 (ohne nennenswerten Fund):
- **Zugeklappte Übung:** Drop-Stufen ohne Zusatzgewicht („↓ Körper × 6“) stehen mit da, lange Sätze brechen um, statt abgeschnitten zu werden.
- **Aufklappen:** Eine Übung weit unten rückt ganz ins Bild. Vorher konnte die letzte Satzzeile hinter der Leiste liegen.
- **Suche:** „ss“ und „ß“ gelten als gleich.
- **„In 28 Tagen bewegt“:** Der Vergleich beginnt erst, wenn die vier Wochen davor wirklich ganz erfasst sind.
- **Hinweise:** „Vom Vortag übernehmen“ sagt, dass die jetzige Uhrzeit gilt. Beim Pausentag steht kein Satz mehr über ein Training.

## 4.63.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 45)
- **Zugeklappte Übung (seit 4.8.0):** Der Haken übernahm Partials und Drop-Stufen vom letzten Mal, ohne dass sie vorher zu sehen waren. Die Karte zeigt jetzt genau das, was der Haken speichert („67,5 kg × 9+2 ↓ 52,5 × 8“), weil beides über denselben Weg läuft. Neuer Browser-Test.
- **„In 28 Tagen bewegt“:** kein „+320 %“ mehr nach den ersten fünf Wochen.
- **Gewichtsziele:** Fenster ohne leeren Bereich unten.
- **Muskelgruppe:** „Butterfly hinten“, „Bankdrücken schmal“, „Frontdrücken“, „Kniestrecker“, „Bein Bizeps“ und ein paar weitere.

## 4.62.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 44)
- **Muskelgruppe neuer Übungen (Fehler aus 4.61.0):** „Beinbizeps“ kam als Bizeps. Rund 580 übliche Namen aus den Prüfrunden stehen jetzt fest in `tests/uebungsnamen.mjs`, jeder wird bei jedem Push geprüft.
- **Partials (alt, schon in 4.7.2):** Wer nur das Gewicht neu eintippte, verlor beim Abhaken die grauen Partials. Jetzt gilt, was in der Zeile steht. Eigene Wiederholungen beginnen sichtbar bei +0.
- **Kalender:** Blieb die App über den Monatswechsel offen, zeigte er weiter den alten Monat.
- **„Ansehen“ am nachgeholten Tag** öffnet bei zwei Einheiten am selben Tag die richtige.
- **Import-Fenster:** nur noch so hoch wie nötig, die Hilfe bleibt beim Tippen offen.
- **Tests:** Der Verlauf-Test tippte auf GitHub schneller als der Schutz vor Doppeltipps und war deshalb einmal rot.

## 4.61.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 43)
- **Muskelgruppe neuer Übungen (Fehler aus 4.60.0):** „Trizepsdrücken über Kopf“ kam als Schultern. Steht der Muskel ausdrücklich im Namen, gewinnt er jetzt immer. Dazu Reverse Fly am Kabel, Butterfly rückwärts, Back Extension, Ab Roller.
- **Nachgeholter Skip- oder Kranktag:** Der alte Tag zeigte weiter „Holst du es nach, gilt es als erledigt“. Jetzt steht dort, wann nachgeholt wurde, mit „Ansehen“.
- **Lange Texte ohne Leerzeichen** (Gerätenotiz, Tagesname, Suchwort) brechen um, statt die Seite breiter zu machen.
- **Import-Fenster:** kein leerer Bereich mehr unter „Hinzufügen“.
- **Kleinigkeiten:** Kürzel „Beine.“ statt „Beine .“, „An Trainingstagen“ groß geschrieben.

## 4.60.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 42)
- **Letzter Eintrag hinter dem Knopf:** Unter „Übungen und Geräte“ und im Trainingstag blieb die letzte Zeile unter „Neue Übung“ und „Übung hinzufügen“ hängen. Der Freiraum gilt jetzt für jede Seite mit fester Leiste, ein Browser-Test misst das auf vier Seiten.
- **Muskelgruppe neuer Übungen (Fehler aus 4.59.0):** „Latziehen“ kam als „Sonstiges“. Die Namensliste ist jetzt viel breiter und mit rund 85 üblichen Namen getestet.
- **Langer Name:** „„Rumänisches Kreuzheben mit Langhantel“ neu anlegen“ bricht um, statt am Rand abgeschnitten zu sein.
- **Training ohne Plan:** Hat der Plan noch keinen Trainingstag, steht dort ein Knopf „Zum Plan“.
- **Suche nach Lebensmitteln:** „2 el“ erkennt eine Portion namens „Esslöffel“ und umgekehrt.

## 4.59.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 41)
- **Muskelgruppe neuer Übungen:** Der Vorschlag nach dem Namen war bei „…drücken“ falsch, weil darin „rücken“ steckt: „Trizepsdrücken“ kam als Rücken und hätte dort die Wochensätze gezählt. „Flat Bench“ ebenso wegen „lat“. Jetzt stimmen auch Kniebeuge, Kreuzheben, Überkopfdrücken, Incline Press und Plank. Vorhandene Übungen bleiben, wie sie sind.
- **Suche nach Lebensmitteln:** „10 stück mandeln“ wird nicht mehr zu zehn Handvoll, ein Löffel nie zu Gramm. „2 ei“ und die Portion „Esslöffel“ werden erkannt.
- **Fortschritt:** „davon vorgezogen“ steht auch da, wenn es in der Woche ein weiteres Training gab.

## 4.58.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 40)
- **Tagesliste (Fehler aus 4.57.0):** An kurzen Tagen blieb der letzte Eintrag hinter den Vorschlägen, wenn man unten etwas änderte oder den Reiter wechselte. Der Platz unten rechnet jetzt immer mit der vollen Leiste.
- **Skip und Krank (Fehler aus 4.57.0):** Nach einem Extra davor wurde aus einem Skip über Nacht „erledigt“. Skip und Krank bleiben stehen.
- **Fortschritt:** Zählt ein Training aus der Vorwoche für diese Woche, steht „davon vorgezogen“ dabei.
- **Körper:** „Zielgewicht festlegen“ öffnet gleich das Eingabefeld. „Ziel ausrechnen“ steht auch am ersten Tag da. Aus einem Gewicht, das älter als 90 Tage ist, wird kein Kalorienziel mehr gerechnet.
- **Suche nach Lebensmitteln:** „mandeln 2 el“ schlägt keine zwei Handvoll mehr vor. Passt keine Portion, wird keine Menge geraten. „3el“ ohne Leerzeichen geht auch.
- **Übungssuche:** Hinzufügen und Tauschen finden jetzt auch Geräte und mitarbeitende Muskeln, wie die Übungsliste.
- **Tagesstand-Fenster:** Prozent erreicht für alle fünf Werte und die Zahl der Einträge, wie in 4.7.2.
- **Muskelgruppen und Wochentage** in Fenstern haben dieselbe feine Linie wie die Felder.

## 4.57.0 – 29.12.2026 (Umbau, Etappe 8c: Prüfrunde 39 mit frischem Prüfer)
- **Falsche Menge behoben:** Wog ein Gericht oder eine Portion inzwischen anders, trug „1 × Ganzes Gericht“ mit einem Tipp das alte Gewicht ein. Suche, Vorschläge und Mengenfenster rechnen jetzt mit dem heutigen Gewicht. Alte Einträge behalten ihre Werte und ihre Portion.
- **Extra-Training:** Nach einer vollen Woche hakte ein Zusatz-Training am Samstag den nächsten Montag ab („1 von 4 Trainings, 0 Sätze“). Jetzt gilt es erst als vorgezogen, wenn der Montag leer geblieben ist. Offen wird er dann weiterhin nicht.
- **Eingabefelder und Auswahl-Knöpfe in Fenstern** haben eine feine Linie. Vorher hoben sie sich im Dunkeln kaum ab.
- **Tagesliste:** Beim Runterscrollen verschwinden die Vorschläge über „Eintragen“, oben sind sie wieder da.
- **Ziel ausrechnen:** Gewicht, Größe und Geschlecht stehen in einem Fenster, danach kommt gleich das Ergebnis. Vorher waren es drei Anläufe.
- **Ernährung:** „Donnerstag“ im Kopf wird auf schmalen Handys nicht mehr abgeschnitten.
- **Suche:** „Beine“ findet unter Übungen und Geräte die Bein-Übungen. „haferflocken 3 el“ findet Haferflocken, auch wenn es die Portion „EL“ nicht gibt.
- **Bild zum Teilen:** Übungen nur mit Aufwärmsatz zählen nicht mehr als „weitere Übung“.

## 4.56.0 – 29.12.2026 (Umbau, Etappe 8c: Kleinigkeiten aus Prüfrunde 38)
- **Weiter eintragen:** Nach einem Text-Import rechnen die Kalorien weiter mit, Hinweis und zweite Lesart passen noch. Auch der eingefügte Text lässt sich mehrmals zurückholen.
- **Training:** „Ganzkörper“ und „Oberkörper“ brechen bei 412 px oben nicht mehr um, wenn „Heute“ daneben steht.
- **Leere Check-in-Liste** sagt, was dort später steht. Der Kraftvergleich nennt, dass jede Übung zweimal dran gewesen sein muss.
- **Zwei Fenster:** Auch das erste neue Tagesziel eines Tages überschreibt nichts mehr.

## 4.55.0 – 29.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 37)
- **Zwei Fenster, Ernährung und Körper:** Gespeichert wird nur, was in diesem Fenster wirklich geändert wurde. Taille, Menge, Portionen oder Ziele aus einem anderen Fenster bleiben. Beim Wechsel kg/Pin im Training kommt derselbe Hinweis wie im Plan.
- **Training über Mitternacht und alte Einheit ändern:** Bei 390 und 412 px stand oben nur „P…“. Die Pause liegt dann unter der Uhr, Name und Datum sind ganz lesbar.
- **Schnell eintragen, Import prüfen, Nährwerte aus Text:** Aus Versehen geschlossen, holt „Weiter eintragen“ alles zurück.
- **Nährwerte aus Text:** „Kohlenhydratanteil von 55 g und Fettanteil von 17 g“ verlor das Fett.
- **Texte:** „Alles zurücksetzen“ nennt auch Gewicht und Maße. Beim Tagesverbrauch steht dabei, dass auch Essen eingetragen sein muss.

## 4.54.0 – 29.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 36)
- **Ernährung, Nährwerte aus Text:** „52 g Eiweiß von 170 g“ übernahm seit 4.53.0 das Tagesziel. Jetzt zählt wieder die gegessene Menge. Mit 40.000 gebauten Texten gegen 4.52.0 verglichen: keiner liest sich schlechter.
- **Zwei Fenster:** Hat ein anderes Fenster gespeichert, während hier am Plan, an Übungen oder Geräten etwas offen war, sagt die App das und lädt neu, statt die fremde Änderung zu überschreiben.
- **Vom Vortag übernehmen:** Der Knopf bleibt auch bei vielen Einträgen sichtbar.
- **Körper, Ziel:** Der Satz „laut Trend fast geschafft“ steht auch im Fenster der Gewichtsziele. Bei „Halten“ rät „Ziel ausrechnen“ nicht mehr zu einem ruhigeren Tempo.
- **Alte Einheit ändern:** Oben steht kurz „geändert“, vorher war „nicht gespeichert“ neben „Heute“ und Zeit abgeschnitten.

## 4.53.0 – 29.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 35)
- **Körper, Gewichts-Diagramm:** Nach zwei Monaten ohne Wiegen stand an der Achse sechsmal „80,4“. Sie reicht jetzt immer über mindestens 2 kg (bei Maßen 2 cm).
- **Körper, Ziel:** Nach einer einzelnen Ausreißer-Wiegung stand „noch 11 kg, in den nächsten Tagen“. Jetzt „laut Trend fast geschafft“.
- **Ernährung, Nährwerte aus Text:** „Eiweißgehalt von 35 g“, „Fettanteil beträgt 12 g“, „Kohlenhydraten von 55 g“ werden richtig zugeordnet, ebenso „420 kcal: Eiweiß 30 g“.
- **Plan in zwei Fenstern:** Wer hier einen Tag bearbeitet, während ein anderes Fenster eine Übung hinzufügt, verliert sie nicht mehr.
- **Verständlicher:** „Ziel ausrechnen“ wählt bei kleinem Verbrauch das ruhige Tempo vor, statt vor dem eigenen Vorschlag zu warnen. Fehlt ein Wert, heißt es „das Gewicht“ oder „die Pin-Stufe“ statt „die Last“. Einzahl stimmt („1 Satz“, „1 Ziel“).
- **Training:** Wer nur eine Drop-Stufe eintippt, sieht sofort „Training abschließen“ statt weiter „Skip“.

## 4.52.0 – 29.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 34)
- **Training, Absturz (aus dem Umbau, 4.7.2 konnte es):** Alle Sätze einer Übung entfernt oder nur noch ein abgehakter Aufwärmsatz, dann zugeklappt: leere Trainingsseite, auch nach Neustart. Jetzt steht dort „keine Sätze“ oder „nur aufgewärmt“.
- **Absicherung:** Kann eine Übung nicht angezeigt werden, fehlt nur ihre Karte. Kann eine Seite nicht angezeigt werden, steht dort ein Hinweis mit „Neu starten“ statt nichts. Die Browser-Tests schlagen jetzt auch bei abgefangenen Fehlern an.
- **Kleines:** Drop-Stufe entfernen, während ihr Feld noch offen ist; eine alte, unsichtbare Drop-Zahl zählt nach dem Wechsel zum Arbeitssatz nicht mehr als Eingabe; „zusammen“ steht auch bei Teilwiederholungen; bester Satz ohne Gewicht ist der mit den meisten Wiederholungen.
- **Ernährung, Nährwerte aus Text:** „mit **65 g** Kohlenhydraten“ (Zahl fett), „68 g an Kohlenhydraten“, „aus Kohlenhydraten“, „65 g komplexen Kohlenhydraten“ und „Der Anteil an Kohlenhydraten beträgt 110 g“ fielen ohne Hinweis weg. „Das sind 655 kcal: 52 g Eiweiß“ wurde als 52 kcal gelesen. Fragt die KI am Ende nach Werten je 100 g, kommt keine falsche Warnung mehr.
- **Training:** Die blasse Pausenzeit ist in Limette etwas kräftiger (Kontrast über 4,5 : 1).

## 4.51.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 33)
- **Training, Absturz (seit 4.49.0):** Körpergewicht-Übung zum ersten Mal, noch nichts gewogen, im Dropsatz nur das Gewicht der Stufe eingetragen: Fehlermeldung, nach einem Neustart leere Trainingsseite. Jetzt meldet das Abschließen die unvollständige Zeile.
- **Training:** Die Bestwert-Zeile bei Körpergewicht-Übungen („Stärkster Satz bisher · Maximum ≈ 127,5 kg · zusammen 86,9 kg“) lief aus dem Bild. Sie bricht jetzt um.
- **Fortschritt, Wochenvergleich:** „100 × 3 → 102,5 × 4 gleich“ stand da, wenn ein leichterer Satz der Maßstab war. Entscheidet die geschätzte Kraft, stehen jetzt immer die Sätze da, die verglichen wurden. „zusammen“ steht auch dann neben der Zahl, wenn diese Woche nur ein Satz gemacht wurde.
- **Fortschritt, Übung:** Das Diagramm nennt bei „Kraft“ den wirklich besten Satz, bei „Last“ den schwersten. Bestwerte mit Körpergewicht nennen, wie viel davon Körpergewicht war.
- **Ernährung, Nährwerte aus Text:** gebeugte Wörter („mit 65 g Kohlenhydraten und 9 g Ballaststoffen“) fielen ohne Hinweis weg.
- **Tests:** Der Browser-Test zu den Gewichtszielen prüft jetzt die Regel, die ab dem 29.12.2026 gilt: Eine einzelne Wiegung reicht nicht, erst der Trend. Alle Browser-Tests laufen auch mit einem Datum im März 2027.

## 4.50.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 32)
- **Fortschritt, Wochenvergleich:** Die Zeile zeigte den schwersten Satz, die Zahl daneben verglich den besten („100 × 5 → 95 × 5, +6 Wdh. bester Satz“). Jetzt stehen dann die beiden besten Sätze da (100 × 5 → 90 × 11). Außerdem konnte bei mehr Gewicht und mehr Wiederholungen „−1 Wdh.“ stehen (80 × 3 → 82,5 × 4), weil ein leichterer Satz viel schwächer war. Ein Test mit 4.000 Zufallspaaren hält Zahl und Sätze jetzt zusammen.
- **Ernährung, Verlauf:** Beim eigenen Zeitraum war bei 320 px die letzte Ziffer des Jahres verdeckt.
- **Große Schrift:** Namen in den Tageszielen werden nicht mehr vom Eingabefeld verdeckt.

## 4.49.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 31)
- **Fortschritt, Wochenvergleich:** 80 × 5 (dreimal) → 72,5 × 10 galt als „gleich“, obwohl derselbe Satz als Bestwert gefeiert wurde. Jetzt entscheidet auch bei weniger Gewicht das geschätzte Maximum des besten Satzes („+5 Wdh., bester Satz“).
- **Körper, Maße:** Am selben Tag erst gemeinsam, dann je Seite gemessen: Karte, Fenster, Diagramm und Figur zeigten vier verschiedene Werte. Die neuere Angabe ersetzt jetzt die ältere. Ältere Check-ins mit beidem zählen mit den einzelnen Seiten. Die Figur leuchtet genau dort, wo die Liste eine gute Änderung zeigt.
- **Training:** Körpergewicht-Übung ohne je eingetragenes Gewicht: leer abhaken heißt „ohne Zusatzgewicht“, vorher kam „Bitte zuerst die Last eintragen“. Eine halb ausgefüllte Drop-Stufe wird beim Abschließen auch dann gemeldet, wenn dem Satz selbst noch ein grauer Wert fehlt.
- **Plan:** Kopfzeile bei Tagen ohne Wochentag nicht mehr abgeschnitten (320 und 360 px). Wechselt ein Wochentag zu einem anderen Training, steht dabei, wenn das alte dann keinen festen Tag mehr hat.
- **„Ziel ausrechnen“:** Der Satz zum Fett stimmt jetzt auch, wenn nur Fett als eigenes Ziel gesetzt ist.
- **Große Schrift (bis 150 % bei 360 px):** Tageswerte, Umschalter, Muskel-Legende, Verhältnis und Tabellen passen in die Breite.

## 4.48.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 30)
- **Körper, Maße:** Erst nur links gemessen, später beide Seiten: Karte und Fenster zeigten „+0,5 cm“, obwohl sich nichts geändert hatte. Eine neue Seite verändert das Mittel jetzt nicht mehr, und ohne zweite Messung steht keine Änderung da. Einseitig Gemessenes heißt „Oberarm links“. Wird nur noch angespannt gemessen, zeigt die Karte das.
- **Texte:** „Trend aus 8 Check-ins der letzten vier Wochen“; der Umriss wird nur erwähnt, wenn er zu sehen ist; „Ziel ausrechnen“ sagt nur, was wirklich gleich bleibt.
- **320 px:** Zahl und Einheit bleiben in der Wochenzeile zusammen, kurze Übungsnamen brechen bei „wenig Daten“ nicht mehr.

## 4.47.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 29)
- **Plan und Kalender:** Freitag ausgefallen, in der nächsten Woche dasselbe Training vorgezogen: Es stand „3 von 4“, weil die Einheit für die Vorwoche zählte. Eine Einheit zählt jetzt immer zuerst in der Woche, in der sie gemacht wurde. Ein Test mit zufälligen Verläufen sichert das ab.
- **Nachtragen:** „An diesem Tag geplant“ fehlte seit 4.46.0, das geplante Training stand nicht mehr oben.
- **Kalender:** Die Legende unterscheidet nachgeholt und vorgezogen.
- **Körper, Ziele:** „Über die letzten 105 Tage praktisch stabil“ nannte die Breite des Rechenfensters, nicht die Dauer des Stillstands. Der Satz kommt jetzt ohne Tage aus.
- **Körper, Maße:** Einmal entspannt, danach nur angespannt gemessen: Die Karte zeigt wie das Fenster den angespannten Verlauf.
- **320 px:** Kein einzelnes „kg“ und kein einzelner Farbpunkt mehr in einer eigenen Zeile.

## 4.46.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 28)
- **Körper, Trend:** Bei Wiegen am 1. und 15., alle zwei bis vier Wochen oder mit ausgefallenen Terminen verschwand der Trend immer wieder für ein paar Tage. Das Fenster wächst jetzt nach Bedarf (vier Wochen, acht Wochen, vier Monate). Fehlt nur noch eine Wiegung, steht das genau so da.
- **Körper, Maße:** Nur angespannt gemessene Maße hießen „entspannt“ und zeigten weder Änderung noch Verlauf.
- **Plan und Kalender:** Dasselbe Training an mehreren Tagen: Nachgeholtes zählt zuerst für dieselbe Woche, erst dann für die Vorwoche. In 4.45.0 stand sonst „1 von 2“, obwohl beides gemacht war. Wird an einem Plan-Tag etwas anderes trainiert und fällt das geplante Training ganz aus, steht es unter „Nachholen“ und zählt im Kalender als offen. Einen nie trainierten Tag zu löschen ändert alte Monate nicht mehr.
- **Tempo:** Der Kalender rechnet die Zuordnung einmal statt für jeden Tag neu.
- **Wochenseite:** In der Karte „Geplant“ zerfielen Namen auf schmalen Handys in Buchstaben. Klar weniger Volumen gilt nicht mehr als „stärker“, nur weil der erste Satz eine Teilwiederholung mehr hatte.
- **Große Schrift:** Zielwerte, Reiter-Namen und die Köpfe beim Maße-Eintragen werden nicht mehr abgeschnitten.

## 4.45.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 27)
- **Körper:** Reichen vier Wochen nicht für fünf Wiegungen, genügen vier in acht Wochen. So steht der Trend auch bei Wiegen alle 7, 10 oder 14 Tage und mit ausgelassenen Wochen durchgehend da. Ein einzelner Tippfehler (10 kg daneben) verbiegt den Trend kaum noch: Vorher lag er in rund 15 % der Fälle mehr als 1 kg daneben, jetzt fast nie.
- **Plan und Kalender:** Dasselbe Training an mehreren Wochentagen: Nachgeholtes wird der Reihe nach zugeordnet, das Älteste zuerst. Plan-Tage, die noch nie trainiert wurden, zählen als verpasst, sobald nach dem Plan trainiert wird (wie 4.7.2). Zwei Trainings am selben Wochentag (nur in Plänen aus 4.7.2 möglich) zählen beide.
- **Wochenseite:** Bei nachgeholten Trainings zerfiel der Name auf schmalen Handys in einzelne Buchstaben. Die Angabe steht jetzt darunter.
- **Einheiten:** Mit Pin-Geräten stehen wieder die bewegten Kilos der übrigen Geräte da. Nur Aufwärmsätze heißen auch so.
- **Kraft:** Übungen ohne Last nennen den wahren Grund, warum es keinen Vergleich gibt. Gelöschte Übungen bleiben bei ihrem Muskel.
- **Ernährung › Verlauf:** Gab es nicht an allen Tagen ein Ziel, steht dabei, an wie vielen. Mehr Platz zwischen den Wochen im Diagramm.

## 4.44.1 – 28.12.2026 (Umbau, Etappe 8c)
- **Speicherfehler:** Die Warnung wird nicht mehr acht Sekunden lang von „Abgeschlossen“ verdeckt (war in 4.7.2 auch so).

## 4.44.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 26)
- **Körper:** Trend, Tempo und Prognose auch bei einer Wiegung pro Woche. Reichen vier Wochen nicht für fünf Wiegungen, zählen sechs. Vorher stand dort dauerhaft „Trend ab 5 Werten“, 4.7.2 zeigte einen Trend.
- **Einheiten:** „Monat wählen“ zählt zwei Einheiten an einem Tag wie der Kalender als einen Trainingstag.
- **Fortschritt:** Unter einer Tonne steht das bewegte Gewicht in Kilo.

## 4.43.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 25)
- **Fortschritt:** Längste Serie (jetzt über den ganzen Verlauf statt zwölf Wochen) und bewegtes Gewicht in 28 Tagen mit Vergleich sind wieder da. Sie fehlten seit dem Umbau.
- **Übung › Einheiten:** geschätztes Maximum und Volumen je Einheit, wie in 4.7.2.

## 4.42.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 24)
- **Fortschritt › Woche:** Tipp auf den Titel öffnet eine Liste aller Wochen mit Training. „Vergleichen mit“ endet nicht mehr nach 52 Wochen, alte Wochen stehen mit Jahr da.
- **Datum:** Kurze Formen nennen das Jahr von selbst, wenn der Tag über 300 Tage her ist (Maße, Gewichtsziele, frühere Einheiten, Kraft, Wochen, Ernährungstage).

## 4.41.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 23)
- **Ernährung › Verlauf:** Tage aus dem alten Jahr stehen ohne Jahreszahl, erst nach 300 Tagen steht sie klein darunter. Vorher lag sie ab dem 1. Januar unter dem Balken.
- **Fortschritt:** Weitere Trainings der Woche zählen auch dann, wenn ein Plan-Tag vorgezogen war („1 weiteres“ statt „1 extra“).

## 4.40.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 22)
- **Fortschritt:** Ohne feste Wochentage zählt, was gemacht wurde („3 Trainings“ statt „1 von 1“), die Wochenseite listet jede Einheit. Mit festen Tagen steht Zusätzliches dabei („4 von 4 Trainings, 1 extra“).
- **Training:** Ein Plan ganz ohne Wochentage schlägt das Training vor, das am längsten her ist, statt immer das erste.
- **Kleinigkeiten:** Spalte „bisher“ in „Ziel ausrechnen“ nach langer Pause, passender Satz bei 0 g Kohlenhydraten.

## 4.39.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 21)
- **Körper und Ziel ausrechnen:** Ziel und Verbrauch rechnen mit einem gemeinsamen Anteil der Trainingstage. Ohne feste Wochentage kommt er aus den letzten vier Wochen („Trainierst du wie zuletzt, …“).
- **Ziel ausrechnen:** Bei sehr niedrigem Ziel sinkt vorgeschlagenes Eiweiß auf 1,6 g je Kilo statt 0 g Kohlenhydrate übrig zu lassen.
- **Kleinigkeiten:** klarer Text im Fortschritt beim ersten Training nach langer Pause, die Meldung bei übergroßen Tageszielen nennt den gespeicherten Wert.

## 4.38.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 20)
- **Körper:** Mit eigenem Ziel an Trainingstagen zählen Ziel und Verbrauch dieselben geplanten Tage. Vorher kippte der Satz nach einer Trainingspause auf „hältst du dein Gewicht“.
- **Ziel ausrechnen:** Eiweiß und Fett rechnen höchstens mit dem Gewicht bei BMI 30. Ziel in wenigen Tagen erreicht: „in den nächsten Tagen“.
- **Kleinigkeiten:** Gewicht von vor über einem Jahr mit Jahreszahl, genaue Achse der Gewichtskurve, passender Text im Fortschritt nach langer Pause.

## 4.37.0 – 28.12.2026 (Umbau, Etappe 8c: Fund aus Prüfrunde 19)
- **Ziel ausrechnen:** Greift die Untergrenze von 1.200 kcal, gelten Tempo und Datum für diese 1.200 kcal (vorher Wochen zu früh), mit Hinweis. Das Datum rechnet wie die Gewichtsziele mit nachlassendem Tempo.
- **Bedienung:** Textknöpfe sind mindestens 44 breit.

## 4.36.1 – 28.12.2026 (Umbau, Etappe 8c: Kleinigkeiten aus Prüfrunde 18)
- **Körper:** Stehen Größe und Geschlecht schon da, fragt der Hinweis nach dem Gewicht.
- **Training:** „10 Sätze“ bricht in der Meldung nach dem Abschließen nicht mehr auseinander.

## 4.36.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 17)
- **Text-Import:** Der eingefügte Text steht über den Werten, lässt sich aufklappen und mit einem Tipp ändern. So fällt ein Lesefehler sofort auf. Dazu „3 Bier à 0,5 l, je 215 kcal“, „pro Teller“ und „anderthalb“.
- **Plan:** Ein neuer Trainingstag für heute erscheint mit der ersten Übung sofort im Training, vorher erst nach einem Neustart.
- **Tests:** Der Verlauf-Test wartet auf das Fenster statt eine feste Zeit (war auf GitHub zweimal zufällig rot).

## 4.35.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 16)
- **Text-Import:** Mengen wie „2x … je“, „ich hatte 2 Stück“ und „1/2 … à“ werden eingerechnet. Unklare Mengen stehen im Hinweis, mit Knopf („× 2: 482 kcal“, „Nur dieser Teil: 600 kcal“). Zufallstest um Mengen erweitert.
- **Wochenvergleich:** „auf dasselbe Körpergewicht gerechnet“, wenn die Differenz nicht zu den echten Volumen darüber passt.
- **Eingabe:** „+7,5“ wird in Zahlenfeldern angenommen.

## 4.34.0 – 28.12.2026 (Umbau, Etappe 8c: Funde aus Prüfrunde 15)
- **Text-Import:** Summen zählen einmal, egal ob sie über oder unter den Teilen stehen. „je 50 kcal“ und „1,5 Portionen à“ werden malgenommen, Minuswerte (Sport) nicht addiert, Tabellen mit Mengenspalte richtig gelesen. Jede nicht gezählte Kalorienzahl steht im Hinweis. Zufallstest mit 4.000 Texten.
- **Schmale Handys, große Schrift:** „Ziel ausrechnen“, Tageswerte, lange Namen und Knöpfe brechen um statt abgeschnitten zu sein.
- **Wochenvergleich:** Zusatzgewicht statt Gesamtlast bei Körpergewicht-Übungen, Erklärung an die neue Reihenfolge angepasst.
- **Gewichtsziel:** nie „100 %“, solange der Trend das Ziel nicht erreicht hat; die Prognose bleibt sichtbar.
- **Training:** zugeklappte Übung mit verschiedenen Pin-Lasten nennt „Pin“.

## 4.33.0 – 28.12.2026 (Umbau, Etappe 8c: Anschlüsse an die neuen Rechnungen)
- **Zielgewicht:** „Am … zum ersten Mal 78 kg gewogen. Erreicht ist es, sobald der Trend dort ist.“
- **Ziel ausrechnen:** eigene Zeile, wenn Eiweiß und Fett schon mehr Kalorien ergeben als das Ziel.
- **Übungen:** „wenig Daten“ statt „neu“, wenn die Übung länger da ist, für einen Vergleich aber Einheiten fehlen. Hinweis, dass Abnehmen die Kraftkurve bei Körpergewicht-Übungen senkt.
- **Tests:** Fehlerausgabe nennt Werte und Zeile.

## 4.32.0 – 28.12.2026 (Umbau, Etappe 8c: Rechnungen und Reste)
- **Übungen mit Körpergewicht:** 81,5 kg × 10/9/8 → 82 kg × 10/7/6 galt als „stärker“ und Bestwert. Jetzt entscheiden Zusatzgewicht und Wiederholungen; die Gesamtlast bleibt sichtbar und zählt fürs Volumen.
- **Wochenvergleich:** kein „schwächer“ mehr neben einem Bestwert für denselben Satz. „4 stärker, 2 gleich“ statt „4 von 6 stärker“.
- **Tagesverbrauch:** in den ersten Wochen näher am wahren Wert (Startwert, Training je Tag seit der ersten Einheit). Der Zuschlag bei gleicher Taille ist weg, er lag rund 165 kcal zu hoch.
- **Zielgewicht erreicht:** nach dem Trend, ohne Trend nach zwei Wiegungen. Früher Erreichtes bleibt erreicht.
- **„Stärker“ über vier Wochen:** gleich viele Einheiten auf beiden Seiten, bei nur einer kein Urteil.
- **Wieder da:** Quote unter dem Monat, Veränderung beim Eintragen der Maße, Netto-Marke in der Tagesliste.
- **Teilen-Bild:** wieder mit Farbschein und Kennzahlen; die Kalorien rechnen jetzt wie im Verlauf, auf Zehner gerundet.
- **Bedienung:** Chip „Text“ im Eintragen-Fenster, Zeile unter dem Plan-Tag öffnet „Tag bearbeiten“, „Rückgängig“ nach Eintragen, größere Tippflächen, Vorschläge nennen die kcal zuerst.
- **Text-Import:** „3 x 150 kcal“ wird ausgerechnet.

## 4.31.0 – 28.12.2026 (Umbau, Etappe 8c: Stil von 4.7.2)
- **Stil von 4.7.2 ist zurück:** farbiger Schein im Hintergrund, Verläufe, getönte Zweitknöpfe, Abzeichen, Kacheln für Uhrzeit, Datum und Gerät, Nährstofffarben, gestrichelter „Satz“-Knopf, Plan-Tage als eigene Karten, Muskelfigur in Farbstufen, Milchglas hinter Fenstern, gleitende Markierung in der Leiste.
- **Kaloriendiagramm:** Säulen ab 5 % über dem Ziel sind wieder gelb, wie in der Tagesliste.
- **Text-Import:** 19 weitere Schreibweisen („1'250“, „1,250 kcal“, „cal“, Notizlisten mit Überschrift, „Protein-Riegel (60 g)“, „davon Zucker“). Gericht oder Portion lässt sich im Prüfdialog wählen.
- **Gerät gelöscht oder Körpergewicht geändert, während ein Training oder eine alte Einheit offen ist:** Eingetragene Sätze werden nicht mehr umgedeutet.
- **Einspielen bei vollem Speicher:** ganz oder gar nicht. Fehlende Haken-Listen lassen keine alten Haken stehen.
- **Training über Mitternacht:** Am nächsten Morgen öffnet sich wieder der neue Tag.

## 4.30.0 – 28.12.2026 (Umbau, Etappe 8, vierzehnte Prüfrunde nach 8b)
- **Text-Import:** Zeilen mit „… vom Tagesziel/Tagesbedarf“ und „Übrig gebliebene Pizza“ fielen seit 4.29.0 still weg. Sie zählen wieder; echte Angaben zu Ziel oder Rest stehen als „Nicht mitgezählt“ da.
- **Nicht gespeichert:** Gewicht und Maße sowie der Produkt-Editor lassen sich nach versehentlichem Schließen mit „Weiter eintragen“ zurückholen.
- **Zielgewicht:** „Rückgängig“ nach Ändern und Löschen.
- **Körpergewicht-Übung im laufenden Training gelöscht:** Das Körpergewicht zählt in den abgehakten Sätzen weiter.
- **Kleinigkeiten:** größere Vorschau beim Teilen, „Ziel für vier Wochen erreicht“, „nach Pause“ erklärt, einheitlich „Haken“ und „Dailys“, kein Startdatum 01.01.2000 mehr.

## 4.29.0 – 28.12.2026 (Umbau, Etappe 8, dreizehnte Prüfrunde nach 8b: ohne nennenswerten Fund)
- **Schnitt der 4 Wochen:** nach einer Pause „nach Pause“ statt „Neu“; eine halbe Wiederholung aus dem Schnitt heißt nicht mehr „1 Part.“.
- **Übungsseite:** Liegt der Vergleichszeitraum weiter zurück, steht das Datum dabei statt „in den vier davor“.
- **Text-Import:** Sätze über übrige Kalorien oder das Ziel zählen nicht als Essen; „Pro 100 g“ wird kein Name.
- **Texte:** „Bestwerte“ statt „1RM“, einheitlich „Haken“, kürzere Meldung bei „Ziel ausrechnen“.

## 4.28.0 – 28.12.2026 (Umbau, Etappe 8, zwölfte Prüfrunde nach 8b)
- **Wochenvergleich bei gleichem Gewicht:** Der Schnitt je Satz macht eine Einheit nicht mehr allein „stärker“. 80 × 10/9/7 → 80 × 10/9 zeigte „+10 % Vol.“, richtig sind −27 %. Das war schon in 4.7.2 so. Ist nur der beste Satz besser, steht „bester Satz“ dabei.
- **Text-Import:** lange Namen ohne Doppelpunkt („Nudeln mit Tomatensoße und Käse 650 kcal“), Kalorien vor dem Namen („650 kcal Döner“), „Portion (400 g): …“ neben „100 g: …“. „Nicht mitgezählt“ steht deutlicher in eigener Zeile, dazu der Knopf „Alles zusammenzählen“.
- **Barcode:** eigene Überschriften für falsche Ziffer, offline und nicht erreichbar; das Feld zeigt bei großer Schrift alle Ziffern.
- **Kleinigkeiten:** „Trend ab 10 Tagen“, wenn es an den Tagen fehlt; Trennpunkt mittig; Pfeil bei langen Tagesnamen; sehr lange Wörter im Tagesfenster; Tagesfenster bei 320 px; kürzere Meldung bei „Ziel ausrechnen“.

## 4.27.0 – 28.12.2026 (Umbau, Etappe 8, elfte Prüfrunde nach 8b)
- **Nährwerte aus Text zeigt, was gezählt wurde:** „Zusammengezählt: …“, „Als Teile davon gelesen: …“, „Nicht mitgezählt: …“, „Werte für 100 g“. Bei Zweifel schaltet ein Knopf auf die andere Lesart um und zurück.
- **Text-Import:** Portion vor 100 g (Zeilen, Blöcke, Tabellen, Etiketten mit zwei Spalten), Werte nur in Klammern, „je … = …“, „zwischen … und …“, Bereiche ohne Einheit und in Tabellen, „1 Wrap / 2 Wraps“, Zeilen nur mit Zahl. Die erste Zeile gilt nur noch als Summe, wenn mehr dafür spricht als die passende Zahl. 117 weitere Beispieltexte als Test.
- **Neues Produkt:** „1.850“ kcal pro 100 g wird als 1850 erkannt und abgelehnt statt als 1,9 gespeichert.
- **Barcode:** Prüfziffer wird nachgerechnet, wenn nichts gefunden wurde.
- **Kleinigkeiten:** Satz-Ring bei großer Schrift, Uhrzeit im Eintrag ohne Uhr-Symbol auf schmalen Handys, Trennpunkt nie am Zeilenanfang, Wochenvergleich bricht nicht im Satz um, kein Rahmen um Fenster beim Teilen.

## 4.26.0 – 28.12.2026 (Umbau, Etappe 8, zehnte Prüfrunde nach 8b)
- **Dropsätze im Verlauf:** Mehrere Stufen waren eine unteilbare Zeile und rechts abgeschnitten. Jetzt bricht die Zeile vor jeder Stufe um; Vorwerte und frühere Einheiten brechen nur noch zwischen den Sätzen um.
- **Nährwerte aus Text:** Der Import vergleicht jetzt mit der Rechnung und dem Aufbau statt nur mit Wörtern: Eine Zeile mit der Summe über ihren Zutaten zählt einmal, auch gerundet und je Mahlzeit. „Pro Portion“ vor dem ganzen Rezept, „Gesamt für die Mahlzeit“, „Tagesgesamt“, „ergeben“, Bereiche als Mitte. 160 Beispieltexte als Test.
- **Schnell eintragen:** Leere Kalorien werden aus den Makros gerechnet, sichtbar im Feld und in der Vorschau.
- **Große Schrift:** Regeln für schmale Handys gelten auch, wenn die Schrift im Verhältnis zu groß ist (Breiten in em); alle Seiten und Dialoge mit 18, 21 und 24 px gemessen.
- **Kleinigkeiten:** Suche nach Muskel, neue Übung beim Tauschen übernimmt die Muskelgruppe, „Zuerst Backup erstellen“ auch beim Löschen von Ernährung und Körper, „Drüber“ statt „Über dem Ziel“ in der Kachel, Dauer bricht nicht um.

## 4.25.0 – 28.12.2026 (Umbau, Etappe 8, neunte Prüfrunde nach 8b)
- **Zahlenfelder:** Rohgewicht in der Netto-Analyse, Menge und Portionen beim Eintrag zeigten „1250“ und „102,5“ abgeschnitten. Alle Zahlenfelder der App sind jetzt mit langen Werten bei 360 und 412 px und zwei Schriftgrößen durchgemessen.
- **Nährwerte aus Text:** Zutaten als Überschrift mit Werten darunter, „Gesamt“ als eigener Block, „Fage Total 0 %“ ist keine Summe, „260 + 165 = 425 kcal“, „1 050 kcal“, „~46g“. 136 Beispieltexte laufen als Test mit.
- **Import ohne Kalorien:** Die aus den Makros gerechneten Kalorien ziehen mit, wenn du ein Makro änderst, bis du sie selbst einträgst.
- **Ersatzspeicher:** Essen, Produkte und Gewicht aus einer Sitzung ohne Datenbank werden wie Trainings zum Übernehmen angeboten.
- **Kleinigkeiten:** Jahreszeile im Übungsverlauf, „kg“ bleibt am letzten Satz, leere Spur bei „0 / 0“ in neutraler Farbe, Trennstriche bei den Maßen, Platz für Einheiten bei großer Schrift.

## 4.24.0 – 28.12.2026 (Umbau, Etappe 8, achte Prüfrunde nach 8b)
- **Nährwerte aus Text:** Rezept-Erkennung neu gebaut. Jede Zeile wird eingeordnet (Zutat, Summe, Angabe ohne Namen, Satz daneben). „Insgesamt eine gute Mahlzeit“, „Gesamtgewicht: 450 g“, „mit extra Soße eher 950 kcal“ verfälschen nichts mehr, „200 g Reis: 260 kcal“ zählt als Zutat, „Nährwerte gesamt“ und „Alles zusammen“ gelten als Summe. „EW“ steht für Eiweiß. 73 Beispieltexte laufen als Test mit.
- **Import ohne Kalorien:** werden aus den Makros gerechnet und so benannt, statt still 0 kcal einzutragen.
- **Körper › Maße:** Werte für links und rechts ohne Änderung liefen aus der Karte. Bei der ersten Messung steht kein Hinweis auf eine Änderung, die es noch nicht gibt. Auf schmalen Handys hat „Unterschenkel“ Platz.
- **Tabellen-Import:** Spaltennamen mit Einheit („Eiweiß (g)“). „Gewicht (g)“ gilt als Portion und nie als Körpergewicht.
- **Kleinigkeiten:** leere Spur bei „0 / 0“ im Muskelverhältnis, kürzerer Untertitel bei Übungen, keine leeren Hilfsfelder in Trainingstagen.

## 4.23.0 – 28.12.2026 (Umbau, Etappe 8, siebte Prüfrunde nach 8b)
- **Nährwerte aus Text:** Rezepte mit mehreren Zutaten: Es gilt „Gesamt …“, sonst die Summe der Zutaten (vorher zählte nur die erste Zutat). Tabellen mit einer Zeile je Zutat und Kurzformen mit P, F, K oder C.
- **Plan:** Kachel zeigt ab vier Tagen die Anzahl, die Tage stehen darunter. „Gilt ab nächster Woche“ kommt auch, wenn der neue Wochentag diese Woche schon vorbei ist. Zweimal pro Woche, ein Tag an ein anderes Training verloren und dann verlegt: zählt nicht mehr doppelt.
- **Training:** Übung mitten im Training gelöscht: Die Sätze behalten ihre Muskelgruppe.
- **Meldungen:** kürzer („Abgeschlossen · 11 von 13 Sätzen · 48 Min.“), in hohen Fenstern über dem Hauptknopf statt über dem Titel.
- **Lesbarkeit:** Nährwerte bei großer Schrift untereinander, lange Wörter mit Trennstrich, Einheiten bleiben an ihrer Zahl, ganzes Datum beim Gewicht auf schmalen Handys.

## 4.22.0 – 28.12.2026 (Umbau, Etappe 8, sechste Prüfrunde nach 8b)
- **Plan:** Änderungen neu gebaut. Die laufende Woche steht als feste Liste fest, eine Änderung verschiebt darin nur Offenes, Umbenennen rührt sie nicht an (`planBase` entfällt, dafür optional `planUndo` und `planLost`). Behebt: Pause gemachter Tag kam als verpasst zurück, Tausch über zwei Tage verlor ein Training, die Vorwoche änderte sich nachträglich. Neuer Test mit zufälligen Doppelwochen: 60 im normalen Lauf, `ALLES=5` rechnet 5.000.
- **Wochenseite:** Eine Einheit, die für die Vorwoche nachgeholt wurde, zählt bei Trainings ohne festen Tag nicht zusätzlich für diese Woche.
- **Plan-Seite:** „Heute“ steht nur beim Training, das heute wirklich dran ist. Gilt ein neuer Wochentag erst ab nächster Woche, steht das in der Meldung.
- **Schmale Handys:** Nährwerte-Zeile, Kalendernamen, Wochenleiste, Verlauf und Gewichtsziele haben Platz, geprüft auf allen Seiten in acht Breiten mit langen Zahlen. Uhrzeit in der Essensliste wächst mit großer Schrift.
- **Kleinigkeiten:** Löschkreuz in der Übungssuche, Stift neben Netto-Namen, Hinweis bei Wochentagen, Text zur Figur nur mit Figur.

## 4.21.0 – 28.12.2026 (Umbau, Etappe 8, fünfte Prüfrunde nach 8b)
- **Start:** Der Kurzbefehl „Barcode scannen“ am App-Symbol öffnet den Scanner (vorher Skriptfehler beim Start).
- **Plan:** Änderungen derselben Woche rechnen immer vom Plan am Wochenanfang aus (optionales Feld `planBase`). Gemachtes bleibt an seinem Tag, mehrfaches Verlegen und Tauschen zählt nichts doppelt. Ein Test rechnet 6.720 Lagen durch (`ALLES=1`), im normalen Lauf jede 23.
- **Kalender:** Ein vorgezogenes Training zählt auch dann, wenn in der Woche davor ein ausgefallenes nachgeholt wurde.
- **Training:** Gewichtsfeld auf schmalen Handys breiter. **Große Schrift:** Nährwerte, Maße und Knöpfe überdecken sich nicht mehr.
- **Ernährung:** Daily-Fenster so hoch wie sein Inhalt, Fehler beim neuen Produkt steht nur noch einmal da.

## 4.20.0 – 28.12.2026 (Umbau, Etappe 8, vierte Prüfrunde nach 8b)
- **Plan:** Wochentag verlegen, Tag löschen oder zur Pause machen schreibt vergangene Wochen nicht mehr um (neues, optionales Feld `past` am Trainingstag). Mitten in der Woche verlegt zählt ein Training nur einmal. Trainingstage ohne festen Wochentag gelten vor ihrer ersten Einheit nicht mehr als verpasst.
- **Training:** Nach einer langen Lücke läuft die Uhr beim nächsten Haken weiter. Leere Drop-Felder bleiben im abgehakten Satz sichtbar. Der Knopf beim Ändern heißt „Speichern“ und passt überall. „nicht gespeichert“ steht auch auf schmalen Handys im Kopf.
- **Wochenseite:** Unterschied bei den Sätzen gegen die ganze Vergleichswoche, ein Wort („gleich“) statt zwei.
- **Ernährung:** Mengen in Kilo und Liter, klare Grenze von 90 Tagen bei Dailys, ruhigere Zutatenliste.
- **Backup:** verständliche Meldung bei einer falschen oder beschädigten Datei.

## 4.19.0 – 28.12.2026 (Umbau, Etappe 8, dritte Prüfrunde nach 8b)
- **Training:** Pause bis 380 px unter der Trainingszeit, Pfeil direkt hinter dem Namen. Die Uhr endet beim letzten Haken, wenn 90 Minuten nichts mehr kam. „Freies Training“ übersteht einen Neustart und eine weitere Einheit am selben Tag. Negative Last ist wieder erlaubt (Unterstützung am Gerät).
- **Fortschritt:** lange Übungsnamen als Titel in zwei bis drei Zeilen, Muskelverteilung mit Komma.
- **Ernährung:** Zutatensuche mit Menge, Dailys bis alle 90 Tage, Kalorienziele mit Tausenderpunkt.
- **Körper:** Maß-Verlauf nennt das Mittel aus links und rechts.

## 4.18.0 – 28.12.2026 (Umbau, Etappe 8, zweite Prüfrunde nach 8b)
- **Training:** Hinweis auf ein früheres, nicht abgeschlossenes Training (`forgottenDraft`). Eine vergessene Uhr endet beim letzten Haken statt pauschal bei 3,5 Stunden (`capForgottenTimer`). „Freies Training“ beginnt leer (`openFreeDay`, neues optionales Entwurfsfeld `free`) und geht auch ohne Pausentag im Plan. Unmögliche Werte (negativ, über 2.000 kg, über 999 Wiederholungen) lassen sich nicht abhaken.
- **Kalorienziel:** Der Plan-Tag eines vorgezogenen Trainings ist ein Ruhetag (`isTrainingDay` nutzt `planCalendar`).
- **Portionen:** gemerkte Schnell-Gerichte auf zwei Nachkommastellen, vorher wurde aus 0,25 beim Speichern 0,3. Umbenannte Portionen bleiben am alten Eintrag stehen.
- **Körper:** Figur mit grünen Zonen für gute Veränderungen und gestricheltem Umriss vom Anfang, Messungen als Tabelle. Einzeln gemessene Seiten stehen neben dem jüngeren gemeinsamen Wert. Zusatzgewicht aus der Zeit ohne eingetragenes Körpergewicht bleibt Vorwert.
- **Gestaltung:** Umlaute und Unterlängen in Titeln nicht mehr abgeschnitten, Kopfzeile an anderen Tagen ohne Umbruch im Wort, eigene Zeichen für Skip und Krank, Knöpfe und Suchfeld in hellen Schemata sichtbar, lange Namen im Teilen-Bild ganz.

## 4.17.0 – 28.12.2026 (Umbau, Etappe 8, Prüfrunde nach 8b)
- **Plan:** Nach einer Änderung am Wochentag zeigt „Training“ den Tag laut Plan statt des alten (`changePlan` in `view-plan.js`). Angefangene und selbst gewählte Trainings bleiben.
- **Körper:** Der Kalorienschnitt gilt ab heute für sieben Tage, vorher mischte er Tage mit dem alten Ziel hinein. Wird nur eine Seite nachgemessen, zählt für die andere ihr letzter Wert (`sidesFilled`). Kein „−0 kg“ mehr.
- **Übung löschen:** Einträge merken sich `category` und `secondaryCategories` (neue optionale Felder), vergangene Wochen rutschen nicht mehr in „Sonstiges“.
- **Netto-Analyse:** geleertes Nettogewicht heißt wieder Rohgewicht. Gerichte speichern Werte je 100 g auf drei Nachkommastellen, angezeigt wird gerundet.
- **Gestaltung:** Maße links/rechts unter dem Namen, Wochenseite mit Pfeilen am Zeitraum, nächster Haken neutral mit Ring, lange Trainingsnamen zweizeilig, Hinweis bei nachgeholten Tagen, Endzahl im Diagramm überdeckt nichts.

## 4.16.1 – 28.12.2026 (Umbau, Etappe 8b)
- **Breite Schriften:** Reiterleiste mit passenden Spaltenbreiten, der Ring wird kleiner statt die Zahl zu überdecken. Neuer Browser-Test mit breiter Schrift (320, 390, 412).
- Balken über die Breite statt `scaleX` (beide Enden rund), Diagramme mit Abstand zum Kartenrand, Kalender „Schult.“ statt abgeschnitten, heute umrandet.
- Aufgeräumt: ungenutzte Farben, Klassen und der Fazit-Text in `week-review.js`.

## 4.16.0 – 28.12.2026 (Umbau, Etappe 8b)
- **Optik von 4.7.2 auf dem neuen Aufbau**, von Leon gewählt: OLED-Schwarz, runde Knöpfe, weiche Karten, schwebende Reiterleiste, Schrift des Handys. Regeln in `docs/umbau/RICHTUNG.md`.
- **Farben:** `css/farben.css` trägt die Originalwerte aus 4.7.2, `tools/farben.mjs` und die Schrift Instrument Sans entfallen.
- **Ringe** für Kalorien, Eiweiß und Sätze, Balken statt Strichen für Muskelziele, runde Tage in der Woche, jede Übung als eigene Karte.
- **Helle Schemata:** weiße Knöpfe auf grauem Grund.

## 4.15.0 – 28.12.2026 (Umbau, Etappe 8, Runde 2)
- **Update-Sicherheit (`sw.js`):** eigener Cache je Fassung, alles oder nichts. Vorher konnten sich nach einem Verbindungsabbruch alte und neue Dateien mischen, dann startete die App nicht mehr. `index.html` hat dazu eine Starthilfe, die ein hängendes Update zu Ende lädt und neu startet.
- **Doppeltipp-Schutz:** Rückt nach einem Tipp etwas anderes unter den Finger, trifft der zweite es nicht.
- **Training:** Körpergewicht beim Kopieren und Tauschen richtig, Drop-Stufen gehen nicht mehr still verloren, Kopieren behält den Satztyp und hat „Rückgängig“. Haken und Zeit bleiben beim Korrigieren einer Zahl. Nachgetragene Tage bekommen keine erfundene Trainingszeit. Ungespeicherte Änderungen bleiben über Nacht offen.
- **Plan und Kalender:** eine gemeinsame Rechnung (`planCalendar`) für Wochenleiste, Kalender und Wochenseite. Neues optionales Feld `daySince` an Plan-Tagen (Wochentag gilt ab diesem Datum). Tage ohne Plan sind Pause.
- **Fortschritt:** Die Wochen in Folge zählen über den ganzen Verlauf. Zahlen im Gewichtsdiagramm liegen nicht mehr auf der Linie.
- **Ernährung:** „1.250“ g wird als 1250 gelesen, Tageswerte über dem Ziel sind gelb, lange Zeiträume beginnen beim ersten Eintrag.

## 4.14.0 – 28.12.2026 (Umbau, Etappe 8, Runde 1)
- **Fehler:** `isTrainingDay` zählte Pausentage aus dem Plan (und Skip, Krank) als Trainingstag, das Kalorienziel war dort zu hoch. Auch in 4.7.2.
- **Suche mit Menge:** Portionen werden an jedem Wortanfang erkannt („3 el“, „2 becher“ bei „Großer Becher“, Mehrzahl), „2 x 125 g“ wird gerechnet, „3,5 %“ gehört zum Namen. Passt keine Portion, wird nicht geraten. Die Online-Suche bleibt nicht mehr hängen.
- **Gewichtstrend:** Ein Tippfehler bei der ersten Wiegung verfälscht das Tempo nicht mehr. Unsichere Prognosen heißen „ca. 5 Wochen, noch unsicher“.
- **Ziel ausrechnen:** nie unter 1.200 kcal, eigene Werte für Trainingstage bleiben, bisherige Ziele je Spalte, nennt genau, was noch fehlt.
- **Training abschließen** mit „Rückgängig“, die Meldung nennt „2 von 15 Arbeitssätzen“. Skip und Krank zeigen im Kopf den Trainingstag.
- **Fortschritt:** Legende im Kalender, hellste Muskelfarbe = Wochenziel erreicht, Kilosumme nur bei Einheiten ganz in kg.
- **Backup laden:** In einer leeren App keine Rückfrage mehr, sonst klarere Auswahl. „Einstellungen und Backup“ als Zeile im Plan.
- Aufgeräumt: ungenutzter Code und CSS-Regeln.

## 4.13.0 – 28.12.2026 (Umbau, Etappe 7)
- **Suche mit Menge:** „skyr 250“, „250 g skyr“, „2x banane“, „skyr 2 becher“. Eine Zahl ohne Einheit gehört zuerst zum Namen, wenn es so ein Lebensmittel gibt.
- **Ziel ausrechnen** (`js/goal-plan.js`): Kalorien aus gemessenem Verbrauch und Tempo, Eiweiß und Fett bleiben wie eingestellt, Kohlenhydrate füllen auf. Ändert nichts ohne Tipp, mit „Rückgängig“.
- **Schnellstart:** Kurzwege am App-Symbol (Essen, Scan, Gewicht) und „Teilen“ von Text an die App, beides im Manifest.
- Das Such-Fenster bleibt beim Tippen gleich hoch.

## 4.12.0 – 28.12.2026 (Umbau, Etappe 6)
Alle Rechnungen geprüft, Einzelheiten mit alt, neu, Grund und Quelle in `docs/umbau/RECHNUNGEN.md`.
- **Gewichtstrend** (`js/trend.js`): ein Verfahren für Zahl, Linie, Tempo und Prognose, ohne Nachlauf.
- **Trainingsverbrauch:** 3,5–5,5 statt 4,5–6,5 MET, kurze Einheiten zählen mit ihrer echten Zeit (vorher: 6 Sekunden = 81 kcal).
- **Wochenvergleich:** Bei geändertem Gewicht entscheidet das geschätzte Maximum.
- **Drücken/Ziehen** zählt Nebenmuskeln halb wie der Rest der App, der beste Satz auf dem Teilen-Bild richtet sich nach dem geschätzten Maximum.
- **Ehrlichere Anzeige:** Spannen statt Scheingenauigkeit.

## 4.11.0 – 27.12.2026 (Umbau, Etappe 5)
- **Plan neu** (`js/view-plan.js`, `js/view-library.js`, `css/plan.css`): Woche als Liste, eine Seite je Tag, ein Dialog je Übung. Wochentage über sieben Knöpfe (`setSplitDays`); gespeichert wird weiter im Namen („Mo & Do – Push“), damit alte Backups und Fassungen dieselben Tage lesen. Neues optionales Feld `weekdays: []` nur für „kein fester Tag“.
- **Plan gegen Wochenziele** (`plannedMuscleSets`): geplante Sätze je Muskel, Nebenmuskeln halb.
- **Satzzahl für neue Übungen** wird vorgeschlagen: wie zuletzt trainiert, sonst wie im Plan üblich (`suggestSets`).
- **Übungen und Geräte** mit Suche und eigener Seite je Übung.
- **Bild zum Teilen** neu gezeichnet: ein Strich je Satz, Dunkel, Hell oder ohne Hintergrund. Android teilt jetzt direkt über das Teilen-Menü.
- **Einstellungen** in drei Gruppen, Backup-Erinnerung als Punkt am Reiter Plan.
- `alt-bruecke.css`, `views.css` und `telemetry.css` sind weg: Alle Ansichten nutzen die neuen Bausteine.

## 4.10.0 – 27.12.2026 (Umbau, Etappe 4)
- **Fünf Reiter neu geordnet:** Training · Ernährung · Körper · Fortschritt · Plan. Einstellungen und Backup liegen hinter dem Zahnrad im Plan.
- **Fortschritt neu** (`js/view-stats.js`, `view-week.js`, `view-exercise.js`, `view-muscles.js`, `view-history.js`, `css/fortschritt.css`): Sätze je Muskel als Striche, Kraftentwicklung je Übung (`strengthTrend`: Schnitt der zwei besten Einheiten der letzten vier Wochen gegen die vier davor, ab 1,5 % zählt es), Übungen, die nicht vorankommen, stehen oben.
- **Muskelbild** neu gezeichnet, Tipp auf Figur oder Zeile zeigt die Übungen dazu.
- **Kalender und Verlauf** sind eine Seite, ein Tag öffnet alles in einem Fenster.
- **Körper** (`js/view-body.js`, `view-body-sheets.js`): Messpunkte und Trend, Wirkung des Kalorienziels in kg pro Woche, Verlauf je Körpermaß.

## 4.9.0 – 27.12.2026 (Umbau, Etappe 3)
- **Ernährung neu aufgebaut** (`css/ernaehrung.css`, `js/nutri-parts.js`, `js/view-nutri-goals.js`, `js/view-nutri-import.js`): Tagesstand „Noch …“, Mahlzeiten nach Tageszeit, Leiste mit den letzten 7 Tagen, feste Eintrag-Leiste unten.
- **Gewohntes mit einem Tipp:** Lebensmittel, die in den letzten 28 Tagen an mindestens zwei Tagen um diese Uhrzeit (± 2 Stunden) gegessen wurden (`usualFoods`). „+“ in der Suche trägt die zuletzt genutzte Menge ein.
- **Verlauf und Ziele** sind eigene Seiten mit Zurück. Der angefangene heutige Tag zählt im Durchschnitt nicht mehr mit. Ziele stehen als Tabelle Ruhetag/Trainingstag und wandern von Plan zu Ernährung.
- **Behoben:** Schnell-Eintrag behält beim Ändern die Portionszahl.

## 4.8.0 – 27.12.2026 (Umbau, Etappe 1 und 2)
- **Neue Grundgestaltung „Strichliste“:** `css/farben.css` (aus `tools/farben.mjs` erzeugt), `css/basis.css`, `css/training.css`, Schrift Instrument Sans lokal. `theme.css`, `base.css` und `design.css` entfallen, `alt-bruecke.css` überbrückt die alten Farbnamen, bis alle Ansichten umgebaut sind.
- **Training neu:** Strichliste, Trainingszeit mit blasser Pause, eine Liste mit höchstens einer offenen Übung, Haken an zugeklappten Übungen, Ergebniszeile statt Recap-Banner, Bestwert als Zeile statt Animation.
- **Kalenderregeln:** offen sind nur verpasste Trainings, Pausentage zählen von selbst, Nachgeholtes und Vorgezogenes gilt als erledigt (`dayStatus`).
- **Behoben:** kg/Pin fragt nach statt den Verlauf stumm umzudeuten; Drop-Stufe und Trainingszeit-Zurücksetzen mit „Rückgängig“; Nachtragen schlägt keine erfundenen 45 Minuten mehr vor.
- `js/app.js` in 26 Module aufgeteilt.

## 4.7.2 – 27.12.2026
- Test-App klar erkennbar: heißt jetzt „IRONLOG Test“, oranges Symbol mit Schraubenschlüssel und Orange als Start-Farbe (unter Daten › Farbschema änderbar).
- Adresse in einem Hinweis und die Begrüßung beim ersten Start stimmen jetzt (dort stand noch „IRONLOG 2.0 – Das ist neu“).

## 4.7.1 – 27.12.2026 (nur Test-App)
- **Eigene Datenbank:** Die Test-App speichert getrennt von der Hauptversion. Was du hier einträgst oder löschst, ändert deine echten Daten nicht mehr. Sie startet deshalb leer; mit einem Backup aus der Hauptversion kannst du sie füllen.
- **Stand der Hauptversion 4.7.0 übernommen.** Zusätzlich hier: Korrektur bei Körpergewicht-Übungen und Schutz des Ersatzspeichers aus 4.6.1.

## 4.7.0 – 24.12.2026
- **Ernährung › Tracking – „Import“ neben „Daily“:** Nährwerte aus der Zwischenablage oder als Text einfügen, in der Vorschau prüfen und speichern. Erkennt Text mit Bezeichnungen (ein- oder mehrzeilig, optional mit Name) und die Kurzform `1250, 110, 45, 55, 8` (Kalorien, Kohlenhydrate, Eiweiß, Fett, Ballaststoffe).
- **Entfernt:** Restbudget-Matcher.

## 4.6.1 – 18.12.2026
- **Sekundäre Muskelgruppen pro Übung:** Optional kannst du weitere Muskelgruppen angeben – sie zählen mit 0,5 Sätzen (Fractional Sets) ins Wochenvolumen.
- **Korrektur bei Körpergewicht-Übungen:** Alte Sätze (nur Zusatzgewicht) und neue Sätze mit Gesamtgewicht werden nicht mehr direkt verglichen – keine falschen PRs nach dem Einschalten, Wochenstand und Verlauf springen nicht mehr. Alte Werte siehst du im Verlauf als eigene Linie.
- **Mehr Schutz für deine Daten:** Ist der Ersatzspeicher beschädigt, wird er nicht mehr überschrieben – du bekommst stattdessen eine Meldung.
- **Aufgeräumt:** ungenutzter android-Ordner entfernt.

## 4.6.0 – 11.12.2026
- **Körpergewicht automatisch mitrechnen (Klimmzüge, Dips, Push-Ups):** An jeder Übung und jedem Gerät (auch nachträglich beim Bearbeiten) lässt sich „Körpergewicht mitrechnen“ aktivieren – mit frei eintragbarem Prozent-Anteil (Standard 100 %), Kleidungs-Zuschlag (Standard 1,5 kg) und optionalem Gürtel (+1 kg).
- **Alle 3 Werte im Training auf einen Blick:** Du tippst nur noch dein Zusatzgewicht (`+ kg`) ein; Basis (vom Gewicht am Trainingstag aus *Körper*), Zusatz und Gesamtgewicht werden direkt am Satz angezeigt und sauber für Volumen, Bestwerte & Wochenstand gerechnet.

## 4.5.1 – 11.12.2026
- **Aufgeräumte Übersicht in allen Tabs (einklappbare Detailkarten):** Detailkarten wie Wochenplan, Muskelgruppen-Volumen, Konsistenz & Symmetrie, Bestwerte, Geräte-Verlauf, Aktuelle Maße, Körper-Analyse (Figur & Heatmap), Tageswerte unter Ernährung sowie das Farbschema unter Daten starten jetzt eingeklappt mit kompakter Zusammenfassung und öffnen sich bei Bedarf mit einem Tipp.

## 4.5.0 – 11.12.2026
- **Statistik › Fortschritt – „Wochenstand“:** Neuer aktiver Wochenvergleich für echte Trainingswerte (Gewicht, Wiederholungen inkl. Partials und Volumen – ohne geschätztes 1RM). Standardmäßig als Hauptansicht unter Fortschritt, jederzeit umschaltbar auf den gewohnten Übungsverlauf.
- **3 Vergleichs-Modi:** Vergleich gegen die **Vorwoche** (mit automatischem Rückfall auf die letzte Einheit davor bei Pause/Krankheit), den **Ø der letzten 4 aktiven Wochen** oder jede beliebige **Kalenderwoche** (z. B. KW 16 vs. KW 50).
- **Nachhol-Erkennung:** Wenn eine geplante Einheit an einem anderen Wochentag nachgeholt wird (z. B. Montag-Push am Mittwoch), erkennt der Wochenstand das automatisch („Mi nachgeholt“) und vergleicht sauber mit dem passenden Split.
- **Übersichtlicher Aufbau:** Wochen-Puls mit Stärker/Stabil/Schwächer-Balken und Volumen-Delta, Plan-Status, Muskelgruppen-Balken mit Vergleichs-Marker sowie filterbare, aufklappbare Übungsdetails.

## 4.4.1 – 08.12.2026
- **Geschätzter Tagesverbrauch deutlich ruhiger & genauer:** Statt empfindlicher Tag-zu-Tag-Differenzen wird nun die gesamte kumulative Kalorienbilanz per robuster Ausgleichsrechnung (Huber-Ausreißerschutz + weiche Zeitgewichtung) auf alle Wiegungen gelegt – einzelne frühe oder späte Wiegezeiten führen nicht mehr zu 200+ kcal Sprüngen.

## 4.4.0 – 04.12.2026
- **Ernährung – Daily-Menü (statt Vorlagen & Einzel-Creatine):** Eigene Haken (z. B. Creatine, Omega 3, Vitamin D) mit eigenem Rhythmus anlegen (täglich, alle X Tage oder ausgewählte Wochentage); geplante Tage laufen automatisch weiter und werden erst am fälligen Tag zum Abhaken freigegeben.
- **Ernährung – Mahlzeiten-Serie:** Kleine Flamme direkt neben dem Datum zeigt die Serie an aufeinanderfolgenden getrackten Tagen.
- **Tab-Leiste:** Umschlossene Akzent-Kapsel rund um Symbol und Beschriftung aus `ironlog-test` übernommen.

## 4.3.0 – 04.12.2026
- **Ernährung – Daily Creatine Haken:** Direkt im Tagesstand abhakbar (pro Tag unabhängig speicherbar, inkl. Backup und Anzeige in der Übersicht).
- **Ruhigeres & farbenfroheres Design:** Harmonische Partnerfarben je Farbschema, dezenter Lichtschimmer im Hintergrund, zweifarbige Verläufe auf Fortschrittsringen, Diagrammen, Makro- und Volumenbalken sowie sanftere Übergänge bei Tab-Wechseln und Sheets.

## 4.2.3 – 04.12.2026
Prüfung aller Arbeiten vom 04.12. durch einen unabhängigen Prüf-Agenten; nur bestätigte Funde behoben, je mit Browser-Test:
- **Seite zu breit / Tab-Leiste weg (Android):** Wechsel Statistik › Verlauf → Ernährung weitete den Layout-Viewport auf
  ~720 px (die Segment-Kapsel glitt beim Wechsel 4 → 2 Segmente über den Rand). `.seg { overflow: hidden }`.
- **Gewählte Chips fast unsichtbar (1,1 : 1):** `.panel/.card .chip` aus design.css überdeckte `.chip.is-selected`.
- **Hinweise und Verlauf-Symbole ohne Farbe:** `.notice`/`.row-icon` aus design.css überdeckten die Varianten (warn/success/danger, skip/sick).
- **Rot** `#ff5a64` statt `#ff3b47` (Akzent-Text auf getönten Flächen war 4,1–4,3 : 1); Heatmap-Chip-Zahl ohne Transparenz.
- **Fortschrittsring** in rem (wächst mit großer Schrift); Datum über dem Titel bricht nicht zwischen „4.“ und „Dezember“.
- **Erzwungener Dunkelmodus:** zusätzlich `<meta name="color-scheme" content="only …">`; Browser-Test mit Chromium-Auto-Dark.
  Samsung Internet ignoriert jede Abmeldung → Hinweis unter Daten › Farbschema (nur in Samsung Internet sichtbar).
- **Tab-Kapsel** ohne `100vw` (Prozent der Leiste + clip-path) – exakt auch mit Scrollbalken, Querformat, iPad.
- Tippflächen: Segment-Knöpfe 44 pt, Heatmap-Chips höher; Tab-Beschriftung kürzt bei großer Schrift mit „…“.
- Aufgeräumt: tote Regeln (`--system-dark`, `.machine-note.is-empty`, Doppelregel); CLAUDE.md/GEMINI.md an den Aufbau angeglichen.
- Neue Browser-Tests: Kontrast im gerenderten DOM (9 Schemata × alle Bereiche), erzwungener Dunkelmodus, Tab-Kapsel (3 Größen),
  Seitenbreite nach Bereichswechsel, Samsung-Hinweis.

## 4.2.2 – 04.12.2026
- **Farbschema Rot:** klares Rot (#ff3b47) statt Korallrot – war auf Android-Handys kaum von Orange zu unterscheiden.
- **Training:** Leere Einstellungs-Notiz wird ausgeblendet (wie früher); neu im „…“-Menü der Übung: „Einstellung notieren“.
- **Erzwungener Dunkelmodus** (Samsung Internet, Chrome „Dunkles Design für Websites“): `color-scheme: only …` meldet die App davon ab.

## 4.2.1 – 04.12.2026
- **Fortschrittsring:** „von 11“ ragte auf dem iPhone (SF Pro Rounded) über den Ring – Ring jetzt 84 statt 72 pt, Beschriftung kleiner.
- **Datumszeile** über dem Titel in normaler Schreibweise statt GROSSBUCHSTABEN – bricht seltener um.

## 4.2.0 – 04.12.2026
Neues Design „Pulse“ – alle Funktionen, Daten und Farbschemata bleiben unverändert:
- **Neue Datei `css/design.css`** (wird als letzte geladen): legt das neue Erscheinungsbild über die bestehenden
  Bausteine. Markup, Klassen und JavaScript sind unverändert; Aussehen ändern = diese Datei ändern.
- **Schrift:** Systemschrift (SF Pro auf dem iPhone, Roboto auf Android), Zahlen in SF Pro Rounded; große Titel.
- **Flächen:** Karten ohne Rahmen, Tiefe über Tonwerte (dunkel) bzw. weiße Karten auf grauem Grund (Papier, Sand).
- **Tab-Leiste:** schwebende Glasleiste, die Akzent-Kapsel gleitet hinter das aktive Symbol (iOS/Material 3).
- **Training:** Woche als Band mit runden Tagen, Kopf der Einheit als Karte mit Akzent-Schein,
  größere Satz-Felder (48 pt) und Haken (46 pt).
- **Listen:** farbige Symbol-Kacheln wie in den Systemeinstellungen; Sheets mit 28-pt-Ecken.
- **Schmale Geräte (≤ 360 pt):** Tab-Leiste und Titel passen sich an; geprüft bei 320, 390, 412 und 440 pt.

## 4.1.1 – 03.12.2026
Unabhängige Prüfung von 4.1.0 – bestätigte Fehler behoben, alle Funktionen unverändert:
- **Kalorien mit Tausenderpunkt:** Ein Tagesziel „2.500“ wurde als 3 kcal gespeichert, ein Schnell-Eintrag „1.200“
  als 1,2 kcal (die Vorschau zeigte 1.200). Beide lesen kcal jetzt wie überall sonst (`parseKcal`).
- **Zugeklappte Übung:** Die Satz-Zusammenfassung zeigte bei Kommagewichten („62,5“) „– × 8“.
- **Mahlzeiten-Vorlagen:** Vorlagen aus Schnell-Einträgen zeigten in der Liste die 100-fache Summe
  (z. B. 70.000 kcal); das Eintragen selbst war richtig.
- **Open Food Facts:** Produkte ohne Portionsgröße bekamen auch keine „Packung“ als Portion.
- **Recap:** Bestwerte einer inzwischen gelöschten Übung hießen nur „Übung“.
- Tests: ein fehlerhafter Prognose-Test korrigiert (prüft jetzt strenger); neue Tests für alle Punkte.

## 4.1.0 – 02.12.2026
Grundlage ist ab jetzt die Version 4.0.2-luxury (Walter-Schalter/ironlog-test). Dazu:
- **Unterarm und Unterschenkel (Waden)** im Check-in – wie Oberarm und Oberschenkel entspannt und angespannt,
  zusammen oder links/rechts getrennt. Figur, „Aktuelle Maße“, Check-in-Verlauf und Backup führen sie; ohne diese
  Maße sieht die Figur aus wie bisher. Gleiche Schlüssel wie in IRONLOG2 3.6 (forearm*, calf*), vorhandene Werte
  bleiben erhalten. Beim Bearbeiten eines Check-ins bleiben ausgeblendete Seitenwerte erhalten.
- **Fehler behoben** (unabhängige Prüfung):
  - Ernährung: „Buchen“ im Restbudget-Matcher und „Eintragen“ bei Mahlzeiten-Vorlagen brachen mit einem Fehler ab.
  - Bestwerte: Eingaben mit Komma (62,5) wurden nicht erkannt; „Gewichts-PR“ zeigte das e1RM statt der Last;
    dieselbe Leistung wurde mehrfach gefeiert (Wiederholung, gleiche Übung zweimal, Abhaken in anderer Reihenfolge);
    bei kleinen Lasten zählte eine Wiederholung mehr nicht; beim Bearbeiten zählten spätere Einheiten mit; neue
    Höchstlast fehlte im Recap; Druckwelle fehlte, wenn die Übung nach dem letzten Satz zuklappt.
  - Recap: auf dem iPhone über das Teilen-Menü, ein Export pro Tippen, verweigertes Teilen zeigt das Bild zum
    Gedrückt-halten; Android-App zeigt das Bild statt eines wirkungslosen Downloads; helle Farbschemata mit lesbarem
    Akzent auf der dunklen Karte; Top-Übungen nach Arbeitssätzen; kein Recap für reine Aufwärm-Einheiten und erst
    nach dem Speichern von Änderungen; lange Namen kürzen nicht mehr den Bestwert.
  - Zielgewicht auf die andere Seite des aktuellen Gewichts galt sofort als erreicht; Gewichtstrend und Prognose
    waren nach Wiegepausen verzerrt; Hinweistexte der Prognose passen zum Stand.
  - „Alles zurücksetzen“ ließ Mahlzeiten-Vorlagen und Zielgewicht stehen.
  - Scanner: Die zweite Kamera blieb an, wenn er beim Umschalten auf die Makrokamera geschlossen wurde.
  - Kleine iPhones: Verlauf-Knöpfe abgeschnitten (Löschen bei Einheiten mit Recap jetzt als Symbol),
    „Ober-/Unterschenkel“ trennt an der Wortfuge, „Nochmal eintragen“ nicht mehr angeschnitten.
- Tests: neue Logik-, Modul- und Browser-Tests für alle Punkte.

## 4.0.2 – 02.12.2026
- **Quiet Luxury Redesign:** Echte OLED-Tiefe mit feinen eloxierten 1px-Top-Light-Haarlinien und abgestimmten Surface-Tönen über alle 9 Farbschemata.
- **Typografie & Satz-Tabelle:** Präzise Neo-Grotesk-Telemetrie mit durchgehenden `tabular-nums`, aufgeräumten Übungskarten, edlen Focus-States und sanften Check-Animationen.
- **Physik & Harmonie:** Gleitende Active-Pill in Tab-Leiste und Segmented Controls, weiche Fortschrittsring-Animation, Backdrop-Blur-Sheets mit Feder-Physik sowie harmonisierte Statistik- und Ernährungsansichten.

## 4.0.1 – 02.12.2026
- **Cleanup:** Scheibenrechner und Progressions-Hinweise („Nächstes Ziel“) entfernt; Live-PR-Erkennung & -Animation, Muskel-Heatmap, Konsistenz & Symmetrie, Workout-Recap und Ernährungs-Power-Ups bleiben erhalten.

## 4.0.0 – 02.12.2026
- **Modulare ES-Architektur:** Sauber getrennte CSS-Ebenen (`css/theme.css`, `base.css`, `views.css`, `telemetry.css`) und ES-Module (`js/*.js`) mit vollständiger Offline-Precache-Liste in `sw.js`.
- **OLED-Telemetrie & Motion-System:** Subtile Rim-Kontraste, dynamischer `--accent`-Glow in allen 9 Farbschemata, animierte Zahlen-Counter und Live-PR-Schockwelle beim Abhaken neuer Bestwerte.
- **Interaktive SVG-Muskel-Heatmap:** Vorder- und Rückansicht unter **Statistik › Körper** mit Wochen- und 4-Wochen-Volumen sowie Detail-Ansicht pro Muskelgruppe.
- **Progression & Scheibenrechner:** Intelligente Hinweise zum nächsten e1RM-Rekord direkt in jeder Übungskarte plus Hantelscheiben-Rechner (`kg`) mit SVG-Darstellung.
- **Shareable Workout-Recap & Symmetrie:** PNG-Telemetrie-Karten (1080×1350) nach Abschluss oder im Verlauf sowie 12-Wochen-Konsistenz und Push/Pull- bzw. Ober-/Unterkörper-Balance.
- **Ernährung Power-Ups:** 1-Tipp-Mahlzeiten-Vorlagen und Restbudget-Makro-Matcher unter **Ernährung**.

## 3.5.1 – 02.12.2026
- Drei weitere Farbschemata aus „ironlog-test“: Rot, Gelb und Orange (Grün, Blau und Lila gab es bereits als Graphit,
  Ozean und Violett).

## 3.5.0 – 02.12.2026
- **Farbschema** wählbar unter Daten: Graphit (Standard), Ozean, Violett, Limette und die hellen Schemata Papier und Sand.
  Die ganze App stellt sich sofort um; die Wahl wird auf dem Gerät gemerkt (kein Teil des Backups).
- Alle Farben hängen jetzt an Variablen; Kontraste sind je Schema nachgemessen (Text mindestens 4,5 : 1).
- Helle Schemata auf dem iPhone als Home-Bildschirm-App: dunkler Streifen hinter der Statusleiste, damit Uhr und Akku
  lesbar bleiben.

## 3.4.0 – 02.12.2026
- **Gewichtsziele:** Zielgewicht und beliebig viele Zwischenziele unter Statistik › Körper (anlegen, ändern, löschen).
  Die Richtung (Ab- oder Zunahme) ergibt sich aus aktuellem Gewicht und Ziel; erreichte Etappen werden mit Datum abgehakt.
- **Trend:** Gewichts-Check-ins der letzten 28 Tage, exponentiell geglättet (10 % je Tag, wie in „The Hacker's Diet“),
  Rate in kg/Woche per Ausgleichsgerade. Mindestens 5 Check-ins über 10 Tage.
- **Prognose:** vereinfachtes Modell nach Hall et al. (Lancet 2011, Grundlage des NIH Body Weight Planner) – das Tempo
  lässt mit der Zeit nach. Ausgabe als Spanne („ca. 9–11 Wochen“) mit voraussichtlichem Datum und Fortschrittsbalken.
  Quelle und Vergleich mit der einfachen Hochrechnung stehen in der App unter „So wird gerechnet“.
- **Kachel „Gewicht“:** nächstes Ziel, Restabstand, ungefähre Restzeit; Antippen öffnet alle Ziele.
- **Sonderfälle:** zu wenige Messungen, Stillstand (unter 0,1 kg/Woche), Trend in die falsche Richtung oder Ziel jenseits
  des Plateaus zeigen einen Hinweis statt einer Zahl.
- Ziele sind Teil des Backups (Export, Wiederherstellen, Teil-Import).
- Neu: „Was ist neu?“ unter Daten.

## 3.3.2 – 02.12.2026
- Barcode-Scanner liest auch leicht unscharfe Strichcodes; Autofokus und Zoom, wo das Gerät es erlaubt.

## 3.3.1 – 02.12.2026
- Titel in der Kopfleiste auf dem iPhone wieder scharf.

## 3.3.0 – 02.12.2026
- iPhone-Prüfung: Speichern-Knopf in langen Formularen bleibt sichtbar, größere Tippflächen, keine abgeschnittenen
  Beschriftungen, bessere Lesbarkeit.

## 3.2.0 – 01.12.2026
- Unabhängige Codeprüfung für iPhone, Samsung/Android und Rechenlogik mit zahlreichen Korrekturen.
- Barcode-Erkennung ohne Internet, genauerer Samsung-Health-Import, stabilere Verbrauchsschätzung.

## 3.1.0 – 01.12.2026
- Neues Design für alle Ansichten.
