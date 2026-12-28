# 04 · Bauen: Funktionsfehler beheben

Zuerst eigene Suche in den Rechen-, Speicher- und Import-Dateien, danach die Funde aus `05-ergebnis.md` und `06-ergebnis.md` (die Leitung schickt sie dir).

1. **Text-Import** (`js/nutri-paste.js`): In jeder Prüfrunde kamen hier Funde oder Rückschritte. Vor jeder Änderung die Ergebnisse aller Textsammlungen sichern, danach vergleichen. Übergangenes muss immer als „Nicht mitgezählt“ dastehen, nie still wegfallen. Mindestens 60 neue, echte Schreibweisen ausprobieren (Antworten von KI-Apps, Rezeptseiten, Etiketten, Notizen).
2. **Datensicherheit** (`storage.js`, `nutrition-store.js`, `backup.js`, `state.js`): Einspielen von Backup v10 aus 4.7.2, kaputte und halbe Dateien, voller Speicher, zwei Fenster, Datumswechsel, Zeitumstellung.
3. **Training und Plan** (`training-logic.js`, `plan-logic.js`): Übung, Gerät oder Tag löschen, tauschen, umbenennen, während ein Training läuft; alte Einheiten ändern; Nachgeholtes im Kalender.

Jede Korrektur ist klein, bekommt einen Test, der ohne sie fehlschlägt, und ändert keine Datenformate. Findest du nichts Nennenswertes, ist das ein gutes Ergebnis: nichts umbauen, nur um etwas zu ändern.
Dateien `js/view-*.js`, `ui.js`, `dialogs.js`, `*-parts.js` und `css/` gehören gerade dem Design. Solche Fehler meldest du der Leitung mit Fundstelle und Vorschlag.
