# Prüfrunde 36 · Chat 06 (Prüfen) · an 4.53.0

**Ergebnis: ein nennenswerter Fund:** In zwei Fenstern geht im Plan weiter etwas verloren.

Tests: `npm test` 301/301, Browser-Tests 110/110, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
### Zwei Fenster: Die Korrektur in 4.53.0 deckt nur zwei von mehreren Wegen ab
Jedes Mal: Fenster B öffnet etwas im Plan und lässt es offen, Fenster A speichert, dann B. Ohne Warnung. Jeder Weg in der App nachgestellt.

| B hat offen | A macht | B macht | Verloren |
| --- | --- | --- | --- |
| „Übung hinzufügen“ | Tag umbenennen | Latzug wählen | A's neuer Name |
| Übungs-Fenster (Sätze) | Übung hinzufügen | Satz + | A's Übung |
| Übungs-Fenster (Sätze) | Tag umbenennen | Satz + | A's neuer Name |
| „Gegen eine andere tauschen“ | Übung hinzufügen | tauschen | A's Übung |
| ⋯ am Tag | Übung hinzufügen | „Weiter nach unten“ | A's Übung |
| „Tag bearbeiten“ (Push) | Übung im Tag Pull hinzufügen | Wochentag Di holen, speichern | A's Übung in Pull |

Außerdem: A löscht den Tag, B speichert „Tag bearbeiten“: Der Tag ist wieder da („Tag gespeichert“).

Richtig gehen: „Tag bearbeiten“ und „Übung hinzufügen“ bei neuer Übung oder geänderter Satzzahl in A, Übungs-Fenster in B bei Änderung an einem anderen Tag, Zwischenziele und Dailys in beiden Fenstern.

Wurzel: Diese Wege speichern das alte Tag-Objekt ganz. `freshItems` (`js/view-plan.js`) ersetzt nur die Übungen (nicht Name, Wochentage, Pausentag) und läuft nur an zwei Stellen. Vorschlag: vor jedem Speichern im Plan den Tag frisch laden oder offene Fenster bei fremdem Speichern schließen. 4.7.2 ist laut Code gleich gebaut.

## Kleinigkeiten
- Tippflächen unter 44 px (320 px): Satznummer 43×48, Partials 42×48, Schnell und Scan 42×52, Geräte-Notiz 116×37, „⋯“ in der Lebensmittel-Suche 40×44.
- T45: 3000 Minuten Trainingszeit werden ohne Hinweis auf 360 gekürzt (Grenze wie 4.7.2).
- Bekannt und unverändert: D19, D57, N1, U1, A10.

## Ohne Fund
- **4.53.0:** Gewichtsachse nach Pause über 2 kg; Nährwerte aus Text (zwei Beispielsätze); nur Drop-Stufe getippt zeigt „Training abschließen“.
- **Update 4.52.0 → 4.53.0** (320 und 412 px, laufendes Training, danach offline) und **4.7.2-Backup mit einem Jahr Daten** (204 Einheiten) eingespielt.
- **docs/umbau/FUNKTIONEN.md:** alle 256 Zeilen in diesem Lauf bedient; T14, V6, K16 wie geplant gestrichen oder ersetzt.

## Nicht geprüft
Echtes Handy und iPhone, Kamera und echtes Code-Erkennen, echtes Open Food Facts, Android-App-Brücke, 9-Sekunden-Abbruch der Online-Suche, 30-Minuten-Abstand der Update-Prüfung.

## BAUPLAN.md Abschnitt 2: Beleg je Pflicht (4.53.0, laufende App, Demo-Daten)

| Pflicht | Beleg aus diesem Lauf | Ergebnis |
| --- | --- | --- |
| 1 Eintragen, Suche | „Magerq“ findet Magerquark, eingetragen: 725 → 726 Einträge | ok |
| 1 Eigene Lebensmittel und Portionen | „Belegfutter“ (200 kcal, Becher 150 g) angelegt und eingetragen: 150 g = 300 kcal | ok |
| 1 Schnell | „1.234“ kcal und 12,5 g Eiweiß werden als 1234 und 12,5 gespeichert | ok |
| 1 Scan | Fenster öffnet, ohne Kamera Nummer 4000000000000 getippt → „Produkt prüfen“ | ok, Kamera nicht prüfbar |
| 1 Netto-Analyse | öffnet mit Zutaten, Rohgewicht, „Fertig gewogen“, Speichern (nicht durchgerechnet) | ok |
| 1 Vortag übernehmen | „Skyr Natur“ gewählt → 725 → 726, mit „Rückgängig“ | ok |
| 1 Import | Nährwerte aus Text „640, 70, 40, 20, 8“: 727 → 728 | ok |
| 1 Daily | Creatine abgehakt, Fenster „1 von 2 erledigt“ | ok |
| 1 Serie | „12 Tage in Folge eingetragen. Bestwert: 23 Tage.“ | ok |
| 1 Ziele, Trainingstag-Ziel | Ruhetag 2.350 und Trainingstag 2.600, „Ziel ausrechnen“ erreichbar; Kalorien auf 2.450 geändert | ok |
| 1 Ziel-Historie | neuer Zeitraum „14.12.2026 – heute“, alter bis 13.12. bleibt bei 2.350 | ok |
| 1 Übersicht mit Verlauf | 7 Tage: Ø 2.434 von 2.475 kcal, Tageswerte je Tag | ok |
| 1 Online-Suche (Open Food Facts) | „Testmüs“ → „Aus Open Food Facts“ (Antwort nachgestellt) | ok, echter Dienst nicht geprüft |
| 1 Einträge und Uhrzeit ändern | Eintrag auf 08:15 geändert; „Uhrzeit für alle“ 13:45 → 2 Einträge | ok |
| 1 Löschen, nochmal eintragen | „Nochmal“ → 2 Einträge, „Löschen“ → 1, mit „Rückgängig“ | ok |
| 1 „Danach heute“, Menge bis zum Ziel | „Danach heute … 1.719 von 2.600“; „Übernehmen“ setzt 1314 g → „Erreicht 2.600“ | ok |
| 1 Freier Zeitraum | 20.11.–30.11.: 10 Tage, Ø 2.432 kcal | ok |
| 1 Tageswerte | Tabelle Gegessen/Ziel/Offen, Eiweiß je Kilo | ok |
| 1 Gewicht, Verbrauch, Check-ins | Übersicht: 80,9 kg, ≈ 2.680 kcal; Check-in 79,4 gespeichert (gleicher Tag wird ersetzt) | ok |
| 2 Sätze abhaken | 3 Sätze Brustpresse abgehakt und gespeichert | ok |
| 2 Partials | Feld von „+1“ auf „+2“ getippt, gespeichert | ok |
| 2 Aufwärm- und Dropsätze | Satz als Aufwärmsatz, nächster als Dropsatz mit Stufe 5 × 6, abgehakt und gespeichert | ok |
| 2 Geräte, kg/Pin, Einstell-Notiz | Gerät-Fenster mit Einheit kg oder Pin; Notiz „Belegnotiz Stufe 3“ steht in Karte und Datenbank | ok |
| 2 Körpergewicht mitrechnen | 80,9 + 1 = 81,9 kg; gespeichert 86,9 (81,9 + 5) × 8 | ok |
| 2 Letzte Werte vorausgefüllt | Brustpresse grau (40)(10) (67,5)(9) (67,5)(8), zwei frühere Einheiten darüber | ok |
| 2 Satz hinzufügen und löschen | 3 → 4 → 3 | ok |
| 2 Übung tauschen, spontane Übung | Overhead → Brustpresse; 6 → 7 Übungen | ok |
| 2 Vergangene Einheiten ändern | 11.12.: erstes Gewicht auf 33, „Speichern“, weiter eine Einheit | ok |
| 2 Ein Tipp je Satz | 3 Sätze = 3 Tipps, kein Fenster, kein Fokus im Feld | ok |
| 3 Streichungen mit Grund | Abschnitt „Streichungen (mit Grund)“ in FORTSCHRITT.md | ok (nur Datei) |
| 4 Minimalistisch, nicht verspielt | 9 Bilder Training angesehen: ruhig, keine Spielerei | ok (Urteil) |
| 5 Pause klein und blass | 14 px, Gewicht 400, gedämpft, neben der Trainingszeit (19 px fett); zählt nach 10 min nur hoch (10:05) | ok |
| 5 Kein Ton, keine Vibration, Warnung | 10 min gewartet: Ton 0, Vibration unverändert (kurze Vibration nur beim Antippen), kein Fenster, keine Meldung | ok |
| 5 Kein Countdown, Soll-Zeit, Auswertung | Kopf und Zeit-Menü: nur Anhalten, anpassen, zurücksetzen | ok |
| 6 „Offen“ nur verpasst | Stand 19.12.: offen sind 14., 15., 17., 18.; 16. und 19. „Pause“; 20. und später nicht offen | ok |
| 6 Pause zählt von selbst, Nachgeholtes erledigt | 2./5./9.12. „Pause“ ohne Tipp; 4.12. „an einem anderen Tag gemacht“ | ok |
| 7 Skip-Spruch wörtlich | „Weak stay weak, skip halt du skinny bitch.“ wie 4.7.2 | ok |
| 8 Speichernamen, Version | nur `IronlogTestDB` Version 1; localStorage nur `ironlogtest_…` | ok |
| 8 Backup v10 einspielbar, neue Felder optional | 4.7.2-Backup in leere App: 54/54 Einheiten, 725 Essen, 42 Gewichte; Export: `IRONLOG_GYM_TRACKER` 10 | ok |
| 8 Werte nie umgerechnet | alle Gewichte, Wdh. und Partials nach Import gleich; Abnahme: Update 4.7.2 → 4.53.0 alles unverändert, nur die 2 erwarteten Abweichungen | ok |
| 9 Offline, ohne CDN | mit Service Worker ohne Netz: alle 5 Reiter, Export geht; 0 Anfragen nach außen | ok |
| 9 Ohne Kosten, ohne Konto | keine Anmeldung, keine Bezahlstelle gesehen | ok |
| 9 Android zuerst, iPhone | Chromium 320/390/412/440: nichts quer | ok; iPhone/Safari und echtes Handy nicht prüfbar |
| 9 Repo nur Demo-Daten | nicht in der App prüfbar; dieser Lauf nutzte nur erfundene Daten | nicht geprüft |
| Mag er: Satz-Tabelle, Wochenleiste, 9 Farbschemata | alles da; 9 wählbar, „Papier“ bleibt nach Neustart | ok |
| Kontrast ≥ 4,5 : 1 (gilt weiter) | Browser-Tests „Kontrast“ 4/4 in allen 9 Schemata | ok |
| Eingaben ≥ 16 px (gilt weiter) | 15 Seiten/Fenster je Breite (320–440): keines kleiner | ok |
| Helle Schemata `only light` (gilt weiter) | Papier/Sand „light only“, sonst „dark only“ | ok |
| Tippflächen ≥ 44 (gilt weiter) | Trefferfläche bei 320 px: Satznummer 43×48, Partials 42×48, Schnell/Scan 42×52, Geräte-Notiz 116×37 (390 px: ×42), „⋯“ in der Suche 40×44 | Fund (Kleinigkeit) |
