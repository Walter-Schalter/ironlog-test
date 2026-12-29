# Prüfrunde 37 · Chat 06 (Prüfen) · an 4.54.0

**Ergebnis: ein nennenswerter Fund:** Ein Zwei-Fenster-Weg fehlt noch (Einheit am Gerät).

Tests: `npm test` 301/301, Browser-Tests 111/111, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
### Zwei Fenster: kg/Pin-Fenster im Training überschreibt fremde Änderungen am Gerät
- Schritte: In Fenster B im Training bei Seitheben auf die Einheit (kg/Pin) tippen, das Fenster „Was steht auf dem Gerät?“ offen lassen. In A beim selben Gerät eine Einstell-Notiz speichern. In B „Kilogramm“ wählen.
- Gesehen: Kein Hinweis, B meldet „jetzt in kg“. Die Notiz aus A ist weg, die alte steht wieder da.
- Ursache: `js/view-training.js`, `Actions['toggle-unit']` und das „Rückgängig“ darunter rufen `updateMachine` ohne `changedInOtherWindow()`. Das „Rückgängig“ nur im Code gesehen.

## Kleinigkeiten
- Querformat im Browser, Ernährung: Zwischen den festen Leisten bleiben 36 px (640×320), 76 px (780×360), 128 px (915×412); in 4.7.2 108, 148, 192. Körper ähnlich. Die installierte App läuft nur hochkant.
- Tastatur: manche Ziele mit Fokus liegen unter den festen Leisten; die Uhrzeit-Felder der Essensliste zeigen keinen Fokusrahmen.
- Zurück-Taste an einem früheren Trainingstag verlässt die App statt zu „Heute“ zu gehen (nicht mit 4.7.2 verglichen).
- Körper, leere App: „Oder wiege dich dreimal …“ verschweigt, dass auch 7 Tage Essen nötig sind.
- „Alles zurücksetzen“ nennt Gewicht, Maße, Profil und Gewichtsziele nicht, löscht sie aber (Text wie 4.7.2).
- Backup dazunehmen meldet „132 Check-ins“ hinzugefügt; die Vorschau sagt 130 neue und 2 ergänzte.

## Ohne Fund
- **Zwei Fenster:** die ganze Tabelle aus Runde 36 (auch A löscht den Tag): jedes Mal Hinweis, A's Stand bleibt. Übung bearbeiten und löschen, Gerät löschen: Hinweis, nichts überschrieben. Nach „Neu laden“ geht die Änderung beim zweiten Versuch.
- **Ein Fenster:** drei Runden Plan, Übungen, Einheit, Notiz, Neuladen: der Hinweis erschien nie.
- **Update 4.53.0 → 4.54.0** (320 und 412 px, laufendes Training, danach offline).
- **Bedienung:** Abhaken und Essen nur mit Tastatur, Fokus zurück nach Fenstern, alle Knöpfe und Felder mit Namen, Zurück-Taste bei Fenstern und Unterseiten, reduzierte Bewegung.
- **Texte:** Trend-Aussagen, Löschfragen, Willkommen, Zeitgrenze und die „Was ist neu?“-Sätze 4.52 bis 4.54 stimmen.

## Nicht geprüft
Echtes Handy und iPhone, echter Screenreader, Zurück-Geste am Gerät, Kamera; „Was ist neu?“-Sätze 4.40 bis 4.49; Aussage „Tage unter 800 kcal zählen nicht“.
