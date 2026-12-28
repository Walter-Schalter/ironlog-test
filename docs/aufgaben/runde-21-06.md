# Prüfrunde 21 an 4.38.0 (06 · Prüfen)

Stand: `origin/main` df5ed01 in `claude/ironlog-06-pruefen` eingemischt. Kein App-Code geändert. Chromium 390 px, Demo-Daten oder leere App, gestellte Uhr.

## Urteil

**Kein eindeutig nennenswerter Fund.** Ein Grenzfall zur Entscheidung (0 g Kohlenhydrate), sonst Beobachtungen.

Tests: `npm test` 288/288, `npm run test:e2e` 101/101, `tests/werkzeug/abnahme.mjs` 4.7.2 → 4.38.0: 35 Haken, nur die zwei erwarteten Abweichungen.

## Zur Entscheidung: „Ziel ausrechnen“ mit sehr wenig Kohlenhydraten
- Schritte: leere App, 165 cm, weiblich, 82 kg, Zielgewicht 65, „Ziel ausrechnen“, Abnehmen, 0,75.
- Gesehen: 1.200 kcal, **0 g Kohlenhydrate**, 165 g Eiweiß, 55 g Fett, darunter „Kohlenhydrate füllen auf“. Der Hinweis „sehr wenig … ruhigeres Tempo“ steht da. Bei Tempo 0,5: 60 g.
- Erwartet: ein Vorschlag, den man so essen kann (zum Beispiel weniger Eiweiß, bevor die Kohlenhydrate auf null gehen).
- Vorher: in 4.37.0 genauso (nachgerechnet). 4.7.2 hatte die Funktion nicht.

## 1. Geänderte Stellen
- Eiweiß-Grenze greift: 200 cm, 180 kg → 240 g Eiweiß, 110 g Fett, Text „passend zu deiner Größe“.
- Ziel fast erreicht (0,4 bis 0,5 kg): Datum in wenigen Tagen, richtige Richtung. „Reicht allein nicht“ erscheint, wo das Tempo nachlässt.
- Lange Pause (bis 01.02.2028): Körper zeigt das Gewicht mit Jahreszahl, „In diesem Zeitraum nicht gewogen“; Fortschritt sagt „In den letzten vier Wochen hast du nicht trainiert“, Übungen „Pause“. Sätze unter Körper passen zu den gezeigten Zahlen.

## 2. Plan umbauen mitten im Betrieb
Tag umbenannt, verschoben, gelöscht (auch heute), Übung getauscht, entfernt, gelöscht, Gerät gewechselt und gelöscht, teils bei offenem Training. Gespeicherte Sätze wertgleich, vergangene Kalendertage unverändert, offenes Training behält seine Werte. „Übung tauschen“ nur für diese Einheit und „Nach unten“ im Training richtig.

## 3. Alte Einheiten und Backups
- Ändern wirkt erst nach „Speichern“, Löschen mit „Rückgängig“ wertgleich zurück.
- v10-Backup aus der echten 4.7.2 kommt vollständig an. Backups von vor und nach dem Umbau über den Bestand und in eine leere App: gleich. Auch 4.7.2 liest das neue Backup.

## 4. Frischer Nutzer, erster Tag
Willkommen, Training abhaken und abschließen, Essen schnell eintragen, wiegen, Angaben, Ziel ausrechnen und übernehmen, Fortschritt, Plan: ohne Vorwissen machbar, in Orange und in Papier, nichts abgeschnitten.

## Beobachtungen (kein Fund)
- Gerätewechsel mit schon eingetragenem Wert: der Wert bleibt stehen (Pin 6 wird zu 6 kg). Bewusst so, wie in 4.7.2.
- Tauschen im Plan ändert ein schon begonnenes Training nicht (wie 4.7.2).
- Übung, Gerät, Tag löschen: Rückfrage, kein Rückgängig (Runde 19).

## Nicht geprüft
Echtes Handy oder iPhone, Umsortieren durch Ziehen, „Nach oben/unten“ bei Plan-Tagen, Kamera und Online-Suche am ersten Tag, andere Breiten, große Schrift, die übrigen Farbschemata (nur durch die automatischen Tests).
