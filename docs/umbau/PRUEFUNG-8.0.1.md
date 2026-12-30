# Prüfung 8.0.0 und Plan für 8.0.1

Fünf Prüfer (je Reiter einer) haben alle Funktionen aus `FUNKTIONEN.md` am Stand 8.0.0 durchgespielt: 412, 360, 320 breit, hell und dunkel, leere App, extreme Werte, Dialoge mit offener Tastatur.
Ergebnis: keine JavaScript-Fehler, keine falschen Zahlen. Ein grober optischer Fehler, dazu mittlere und kleine.

## Von Leon gemeldet
| Nr. | Fehler | Lösung |
| --- | --- | --- |
| L1 | Menge mit offener Tastatur: Der Ring scheint durch das Uhrzeit-Feld | deckender Grund hinter der ganzen Fußreihe |
| L2 | „1 Std. 23 Min.“ läuft aus der Zeit-Kapsel | „1:23 Std.“, eine Zeile |
| L3 | „Text“ und „Schnell“ in Ernährung tauschen | „Text“ ist Knopf, „Schnell eintragen“ steht im ⋯-Menü |

## Befunde und Zuständigkeit
Nie zwei an derselben Datei. Jede Korrektur so klein wie möglich, nach Möglichkeit mit Test.

| Nr. | Schwere | Fehler |
| --- | --- | --- |
| **Training** | | `js/view-training.js`, `js/training-logic.js`, `js/workout-math.js`, `css/training.css` |
| T2 | mittel | ⋯ › „Nach oben/unten“ klappt die offene Übung zu und eine andere auf |
| T3 | klein | Bestwert-Zeile bricht mit einsamem „kg“ um |
| T4 | klein | ohne Sätze abgehakter Trainingstag heißt im Kopf „Pausentag“ |
| T5 | klein | „Freies Training“ heißt nach dem Speichern „Training“ |
| T6 | klein | Kalender bei 320: Monat zweizeilig |
| T7 | klein | nur aufgewärmte Übung zeigt „0/0“ |
| T8 | klein | Leertext „für heute“ auch an vergangenen Tagen |
| P3 | klein | neuer Tag ohne Übungen: Training sagt „Pausentag“, Plan und Woche zeigen ihn |
| **Ernährung** | | `js/view-nutrition*.js`, `js/nutrition-logic.js`, `js/view-dailies.js`, `js/view-scanner.js`, `css/ernaehrung.css` |
| E1 | mittel | Verlauf: „Zum Ziel“ und „Eiweiß je Kilo“ ungestaltet |
| E2 | mittel | neuer Haken: Fehlermeldung bleibt stehen und verdeckt „Ab Datum“ |
| E4 | klein | Scanner trennt „25 cm“ |
| E5 | klein | Schnell-Eintrag ohne Namen steht doppelt da |
| **Körper** | | `js/view-body*.js`, `css/koerper.css` |
| K1 | mittel | Check-in ändern, links/rechts umlegen, speichern: Arm- und Beinwerte weg |
| K2 | mittel | Voreinstellung links/rechts folgt nicht dem letzten Check-in |
| K3 | klein | am selben Tag zählen Plus/Minus und graue Werte vom Tag davor |
| K4 | klein | 320: Zahlen kleben ab 100 kg aneinander |
| K5 | klein | Trendlinie, obwohl „Trend ab 5 Werten“ dasteht |
| K6 | klein | Ziele-Fenster rundet das Gewicht anders als die Seite |
| K7 | klein | beim ersten Gewicht reagieren Plus und Minus nicht |
| **Fortschritt** | | `js/view-exercise.js`, `js/view-stats.js`, `js/view-history.js`, `js/recap.js`, `css/fortschritt.css` |
| F1 | mittel | gewähltes Gerät liegt außerhalb des Bildes |
| F2 | mittel | „Bewegt, ohne Pin“ ragt aus der Karte |
| F3 | klein | Krank/Geskippt: Knöpfe kleben am Text |
| F4 | klein | 320: „Löschen“ ragt über den Knopf |
| F5 | klein | Teilen-Bild schneidet sehr lange Tagesnamen ab |
| **Plan** | | `js/view-plan.js`, `js/view-library.js`, `js/view-data.js`, `css/plan.css` |
| P1 | grob | Unterzeile im Trainingstag läuft unter die Knöpfe und aus dem Bild |
| P2 | mittel | Hinweis verschweigt, dass ein Pausentag ohne Wochentag wegfällt |
| P5 | klein | Übungssuche zählt im Gruppenkopf weiter alle Übungen |
| P6 | klein | Backup bestätigen: zwei volle Hauptknöpfe |
| P7 | klein | Zahlenkreise der Anleitung stoßen aneinander |
| **Gemeinsames** | | `css/basis.css`, `js/ui.js`, `tests/e2e.mjs`, Version, Changelog |
| T1 | mittel | „Bewegung reduzieren“: langer Tagesname läuft in die Zeit |
| P4 | klein | rote Formular-Meldung bleibt nach dem Korrigieren stehen |
| E3 | klein | Scanner-Meldung verdeckt das Nummernfeld |

## Ergebnis
Alle Punkte sind in 8.0.1 behoben, die meisten mit eigenem Browser-Test, der ohne die Korrektur fehlschlägt. Dazu beim Beheben gefunden und mit erledigt: Bei 320 und 360 lief „gespeichert“ im Kopf unter die Zeit (T9).
Bewusst so gelassen: Wer beim neuen Tag alle sieben Wochentage wählt, bekommt einen langen Hinweis (ein Satz je Tag, der seinen Platz verliert).

## Nicht prüfbar ohne echtes Gerät
Kamera (Fokus, Licht, Makro), Teilen-Menü und „Speichern unter“ des Systems, Vibration, echte Bildschirmtastatur, Installation und die iPhone-Texte.
