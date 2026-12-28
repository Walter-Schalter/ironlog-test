# Aufteilung auf mehrere Chats

Leon hat am 28.12.2026 ausdrücklich verlangt, die Arbeit nach Rollen auf eigene Chats aufzuteilen. Das gilt vor der älteren Regel „nie zwei Chats am selben Projekt“.

| Chat | Rolle | Zweig | Darf ändern |
| --- | --- | --- | --- |
| IRONLOG 02 · Leitung | führt zusammen, Version, `main`, Berichte an Leon | `claude/charming-ride-9wrzsf` | alles, was unten keinem anderen gehört, dazu `CHANGELOG`, `FORTSCHRITT.md`, `MORGEN-LESEN.md`, Build-Kennung |
| IRONLOG 03 · Design | bringt den Stil von 4.7.2 zurück | `claude/ironlog-03-design` | `css/**`, `index.html`, `js/view-*.js`, `js/ui.js`, `js/dialogs.js`, `js/*-parts.js`, `js/recap.js`, `docs/umbau/RICHTUNG.md` |
| IRONLOG 04 · Bauen | behebt Funktionsfehler, schreibt Tests | `claude/ironlog-04-bauen` | übrige `js/*.js` (Rechnen, Speicher, Import), `tests/*.test.mjs`, `tests/e2e.mjs`, `docs/umbau/RECHNUNGEN.md` |
| IRONLOG 05 · Denken | prüft Rechnungen und Bedienung, schreibt Vorschläge | `claude/ironlog-05-denken` | nur `docs/aufgaben/05-ergebnis.md` und `runde-NN-05.md` |
| IRONLOG 06 · Prüfen | prüft alle Pflichtfunktionen in der laufenden App | `claude/ironlog-06-pruefen` | nur `docs/aufgaben/06-ergebnis.md` und `runde-NN-06.md` |

## Regeln für alle
- Zuerst `CLAUDE.md`, `BAUPLAN.md` Abschnitt 2 („Was fest ist“), `docs/umbau/RICHTUNG.md` und die eigene Aufgabe lesen.
- Nur die eigenen Dateien ändern. Braucht es eine Änderung bei einem anderen, steht sie im Bericht an die Leitung.
- Nur auf den eigenen Zweig pushen, **nie auf `main`**, kein Pull Request, keine Version erhöhen. Vor jedem Push müssen die passenden Tests grün sein. Nie einen Test überspringen oder abschwächen.
- Beginn und vor jedem größeren Schritt: `git fetch origin main && git merge origin/main`.
- Nach jedem fertigen Teil pushen und der Leitung kurz melden (`send_message`): was fertig ist, welcher Commit, was offen ist, was nicht geprüft wurde. Dann ohne Rückfrage weitermachen.
- Das Repo ist öffentlich: nur Demo-Daten, keine persönlichen Angaben, keine Modellnamen. Nichts, was Geld kostet. `Gym-Tracker` und der Zweig `sicherung-4.7.2` werden nie verändert.
- Unteragenten sparsam, höchstens 2 gleichzeitig, einfache Arbeit an günstige Modelle.

## Hilfen
- Alte App: `git worktree add /home/user/alt472 origin/sicherung-4.7.2` (nur lesen). Bilder davon: `docs/umbau/vorher/`.
- Bilder der neuen App: `node tests/rundgang.mjs --aus ORDNER --seiten`, nebeneinander: `python3 tests/werkzeug/bilder-nebeneinander.py ZIEL.png SPALTEN BREITE BILDER…`
- `node tests/werkzeug/import-werte.mjs`, `node tests/werkzeug/import-luecken.mjs tests/werkzeug/import-texte.txt` (Text-Import), `node tests/werkzeug/abnahme.mjs ORDNER` (Update von 4.7.2, offline, Backup)
