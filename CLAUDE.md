# IRONLOG – Projektregeln für Claude Code

Gym- und Ernährungs-Tracker als **Offline-Web-App (PWA)** ohne Build-Schritt.
Online: https://walter-schalter.github.io/ironlog-test/ (GitHub Pages, Branch `main`, Wurzelordner).
Besitzer: Leon (Android, Galaxy S25 Ultra). Die App muss auch auf dem iPhone laufen.
Das ist der **Teststand**. Die Hauptversion `Walter-Schalter/Gym-Tracker` ist auf dem Stand vor dem Umbau (4.7.x); nie ganze Dateien hinüberkopieren.
Der Umbau auf 5.0.0 ist fertig, beschrieben in `BAUPLAN.md` (Auftrag; **Abschnitt 2 „Was fest ist“ gilt weiter**) und `FORTSCHRITT.md`. Seit 8.0.0 gilt: rund und weich auf der Mittelachse, eine leuchtende Karte je Seite; fein abgestimmt nur für Orange. Alter Stand: Branch `sicherung-4.7.2` (nie verändern).

## Sprache und Zusammenarbeit
- Antworten, Commit-Texte, CHANGELOG und Texte in der App auf **Deutsch** (du-Form, Zahlen deutsch: 62,5 · 2.500, in der App keine Gedankenstriche).
- Leon programmiert nicht und liest meist auf dem Handy: Ergebnis zuerst, kurz, einfach, keine langen Schritt-Protokolle.
- Fertige, getestete Änderungen **direkt auf `main` pushen** (geht damit online), ohne vorher zu fragen, außer Leon sagt vorher, dass noch nichts gepusht werden soll.
- **Keine Funktion darf verloren gehen.** Die Liste steht in `docs/umbau/FUNKTIONEN.md` (mit Ort in der App).

## Aufbau
Fünf Reiter: Training · Ernährung · Körper · Fortschritt · Plan. Einstellungen und Backup liegen hinter dem Zahnrad im Plan.

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Gerüst, SVG-Symbole, Tab-Leiste, Start-Skript fürs Farbschema (kein Aufblitzen) |
| `css/farben.css` | die 9 Farbschemata; Maßstab ist Orange auf Schwarz |
| `css/basis.css` | Maße, alle gemeinsamen Bausteine; `glut.css` Balken, Ring, Kacheln, Karten, Liniendiagramm; dazu je Bereich `training`, `ernaehrung`, `koerper`, `fortschritt`, `plan`. Schrift Inter in `fonts/` |
| `js/view-*.js` | Ansichten und Dialoge; `ui.js`, `dialogs.js`, `stats-parts.js`, `nutri-parts.js` gemeinsame Bausteine |
| `js/*-logic.js`, `workout-math.js`, `trend.js`, `week-review.js`, `heatmap.js`, `goal-plan.js` | Rechnen ohne Oberfläche. Formeln mit Grund und Quelle: `docs/umbau/RECHNUNGEN.md` |
| `js/state.js`, `storage.js`, `nutrition-store.js`, `backup.js` | Zustand `S`, Speicher, Ernährung `Nutri`, Backup |
| `js/constants.js` | `APP_VERSION`, `APP_BUILD`, `THEMES`, `CHANGELOG` („Was ist neu?“ in der App) |
| `sw.js` | Service Worker: `BUILD` und vollständige `ASSETS`-Liste (Offline-Cache) |
| `tests/` | `logic`, `features` (node --test, mit `harness.mjs`), `e2e.mjs` (echtes Chromium), `rundgang.mjs` (Bilder aller Seiten), `demo-daten.mjs`, `uebungsnamen.mjs` (Name → Muskelgruppe, bei Änderungen an `NAME_HINTS` ergänzen), `werkzeug/abnahme.mjs` (Update und Backup von einem alten Stand, `ALT=ordner`). Eigene Prüfskripte als `tests/_*` (nicht im Git) |

Rendering: `html`-Template maskiert alle Werte (`raw()` nur bewusst), `patch()` gleicht das DOM per `data-key` ab und erhält Fokus und Eingaben,
Ereignisse laufen über `data-act` → `Actions`, `data-change` → `Changes`, `data-input` → `Inputs`.

**Zielbild:** `docs/umbau/zielbild/zielbild.png`, Plan dazu `docs/umbau/DESIGN-PLAN.md`; nach jeder Änderung am Aussehen messen: `node tests/werkzeug/design-messen.mjs --streng`.
**Gestaltung** (`docs/umbau/RICHTUNG.md`, vor jeder Änderung am Aussehen lesen): Leon findet Gym Tracker „perfekt harmonisch“, er ist der Maßstab, dazu ein eigener Stil. Orange auf echtem #000000.
Leitsatz: wenig Text (Zahl vor Satz, Erklärung erst auf Tipp), alles auf der Mittelachse, genau eine Karte mit Licht (`.lit`), Ringe und Balken durchgehend (`ringMarkup`, `bandMarkup` in `js/glut.js`). Alter Stand: Zweig `sicherung-7.2.0`.

## Feste Regeln
1. **Datenbank:** IndexedDB `IronlogTestDB` Version 1 und localStorage-Schlüssel mit `ironlogtest_`. Die Hauptversion liegt unter derselben Adresse und nutzt
   `GymProgressDB` und `ironlog_`: Diese Namen hier **nie** verwenden (ein Test prüft das). Stores und Schlüssel nie ändern, ohne zu fragen.
2. **Backup:** Format `IRONLOG_GYM_TRACKER` v10 muss einspielbar bleiben; neue Felder nur optional. Eingetragene Werte nie umgerechnet überschreiben.
3. **Offline-first:** keine CDNs, keine externen Skripte, Schriften nur lokal mit freier Lizenz. Einzige Netzquelle: Open Food Facts.
4. **Build-Kennung überall gleich** (`X.Y.Z-pulse`): `index.html` (meta `ironlog-build`), `js/constants.js` (`APP_VERSION` + `APP_BUILD`), `sw.js` (Kopfkommentar + `const BUILD`),
   `package.json` (nur `X.Y.Z`), `tests/features.test.mjs` (Erwartung). Ohne neue Kennung bekommen installierte Handys die Änderung nicht.
5. **Neue Dateien** unter `css/` oder `js/` immer in `sw.js` → `ASSETS` eintragen (ein Test prüft das).
6. **Zahlen aus Eingaben** immer über `parseNum` (Komma!) bzw. `parseKcal` (Tausenderpunkt), nie `Number()`.
7. Korrekturen klein und gezielt halten. Neue Funktionen und Design dagegen hochwertig und mit eigenen Ideen.
8. **Zwei Timer wie in Gym Tracker:** Trainingszeit als Pille im Kopf, Satz-Timer klein in der Satznummer (`.set-since`, zugeklappt in der Stand-Kachel). Satz-Timer: kein Ton, keine Vibration, kein Countdown, keine Soll-Zeit, keine Warnung.
   Ein Satz mit unveränderten Werten ist genau ein Tipp, nie mehr.
9. Android (Chrome, Samsung Internet) zuerst, iPhone muss weiter gehen: Tippflächen ≥ 44, Eingabefelder ≥ 16 px Schrift, Safe Areas, prüfen bei 320/390/412/440, hell und dunkel.
   Helle Schemata: `color-scheme: only light` (sonst färben Android-Browser die Seite selbst um).
10. Kontraste: Text ≥ 4,5 : 1 in **jedem** der 9 Farbschemata (die Browser-Tests messen das).
11. Schon verworfen, nicht wieder bauen: Scheibenrechner, Vorschläge für mehr Gewicht, Restbudget-Vorschläge, „Gewohnt“ (Essensvorschläge nach Uhrzeit), dazu die Entwürfe unter „Abgelehnt“ in `BAUPLAN.md`.

## Tests
```bash
npm test                                   # Logik-Tests, ca. 1 s
npm i --no-save playwright@1 && npx playwright install chromium   # einmalig, nur wenn kein Chromium da ist
E2E_ONLY="Gewichtsziele" npm run test:e2e   # nur Browser-Tests mit diesem Text im Namen
npm run test:e2e                           # alle Browser-Tests, ca. 4 min; E2E_TEIL=1/2 und 2/2 nebeneinander teilen sie auf
node tests/rundgang.mjs --aus ORDNER --seiten --nur plan   # Bilder von Seiten; --breite, --schema, --leer
```
Beim Arbeiten nur die passenden Tests, alle Browser-Tests **einmal** am Ende. Änderungen nur an `*.md` brauchen weder Browser-Tests noch eine neue Version.
Nichts pushen, solange ein Test rot ist. Jede Fehlerkorrektur bekommt nach Möglichkeit einen Test, der ohne sie fehlschlägt.
GitHub Actions (`.github/workflows/tests.yml`) führt beide Stufen bei jedem Push aus.

## Neue Version veröffentlichen (Kurzform)
1. Build-Kennung an allen Stellen aus Regel 4 erhöhen.
2. Eintrag oben in `CHANGELOG` (`js/constants.js`, für „Was ist neu?“) **und** in `CHANGELOG.md`.
3. `npm test` und `npm run test:e2e` grün.
4. Commit auf Deutsch, push auf `main`; nach ca. 1 min prüfen: `https://walter-schalter.github.io/ironlog-test/sw.js` zeigt die neue `BUILD`.
