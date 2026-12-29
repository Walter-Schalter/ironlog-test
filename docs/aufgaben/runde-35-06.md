# Prüfrunde 35 · Chat 06 (Prüfen) · an 4.52.0

**Ergebnis: ein nennenswerter Fund** (Datenverlust in einem seltenen Fall).

Tests: `npm test` 301/301, Browser-Tests 108/108, Abnahme 35 ✓ und die 2 erwarteten Abweichungen.

## Nennenswert
### Zwei Fenster: „Tag bearbeiten“ überschreibt eine inzwischen hinzugefügte Übung
- Schritte: App in Fenster A und B öffnen. B: Plan › Push › „Tag bearbeiten“, Fenster offen lassen. A: am selben Tag „Übung hinzufügen“ › Latzug (jetzt 7 Übungen). B: Namen ändern, speichern.
- Gesehen: B meldet „Tag gespeichert“, der Tag hat wieder 6 Übungen. Die Übung aus A ist ohne Warnung weg.
- Erwartet: beides bleibt, oder eine Warnung.
- Vermutung: B speichert sein altes Tag-Objekt komplett (`js/view-plan.js`, `editSplitForm` und danach `saveSplit`). 4.7.2 ist laut Code gleich gebaut, dort nicht nachgestellt.

## Kleinigkeiten
- Zwei Fenster: Lädt das hintere Fenster den neuen Stand, springt es auf „Training“, auch wenn dort Ernährung offen war.
- „Im Schnitt 1 Sätze mit zusammen 1 Wiederholungen“ (`js/view-week.js:148`); „Alle 1 Einträge löschen?“ (`js/view-data.js:742`, wie 4.7.2).
- Pin-Gerät: „Kraft (geschätzt) Pin 26,7“ und „geschätztes Maximum als Pin“.
- Nur im Code gesehen: „Plan reicht für 0 von 1 Zielen“ (`js/view-plan.js:129`).

## Verständnis für Neulinge (Vorschläge, keine Fehler)
1. „Ziel ausrechnen“ wählt 0,5 kg je Woche vor und warnt genau dafür „Das ist sehr wenig“; die Warnung liegt halb unter dem Knopf.
2. Erstes Training: „PIN“, „PART.“, „+0“ unerklärt; die Meldung spricht von „Last“, obwohl keine Spalte so heißt.
3. Körpergewicht-Übung „Liegestütze“ steht auf 100 %, der Hinweis sagt etwa 65 %; das Feld liegt außerhalb des Bildes.
4. Die kleine zweite „00:00“ ist nicht als Pause erkennbar.
5. „Zeit +“, „Netto“ und die nackten Wochennummern bei „Regelmäßigkeit“ erklären sich nicht.

## Ohne Fund
- **4.52.0:** Alle Sätze entfernt („keine Sätze“) und nur aufgewärmt („nur aufgewärmt“), auch nach Neustart.
- **Zwei Fenster:** abwechselnd abhaken (auch dieselbe Übung), Essen in beiden, Eintragen mit offenem Fenster, Essen bearbeiten, Gewicht und Maße für denselben Tag, Abschließen: nichts verloren.
- **Ziehen im Plan:** neue Reihenfolge bleibt nach Neustart. **kg/Pin mitten im Training:** getippte Werte bleiben, frühere Zahlen unverändert.
- **Erste Woche mit leerer App:** ohne Sackgasse, Zahlen nachgerechnet.
- **Texte:** du-Form, keine Gedankenstriche, Komma richtig, keine Tippfehler gefunden.

## Nicht geprüft
Echtes Handy und iPhone (auch Ziehen mit dem Finger), Kamera, Teilen-Bild, Online-Suche, zwei Fenster als installierte App.
