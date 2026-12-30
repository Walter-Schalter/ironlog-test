/**
 * IRONLOG – Browser-Tests (echter Chrome über Playwright). Prüfen das Zusammenspiel von Oberfläche,
 * Morphing, Fokus und Speicher – also Dinge, die die Logik-Tests ohne Browser nicht sehen.
 *
 * Start:  npm run test:e2e
 * Voraussetzung: `npm i --no-save playwright` und `npx playwright install chromium`
 * (lokal alternativ CHROME_PATH=/pfad/zu/chrome setzen). Ein kleiner Webserver wird automatisch gestartet.
 */
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { DEMO_NOW, putDemo } from './demo-daten.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(root, path === '/' ? 'index.html' : path);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch (_) { res.writeHead(404).end('nicht gefunden'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--no-sandbox']
});

/** Fehlertext für die Ausgabe: erwartete und gefundene Werte samt Zeile, damit ein seltener Fehler auf GitHub auffindbar ist */
const why = (err) => `${err.message.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6).join(' | ').slice(0, 500)} (Zeile ${(/e2e\.mjs:(\d+)/.exec(err.stack || '') || [])[1] || '?'})`;
const results = [];
/** Heute kann laut Standardplan ein Pausentag sein (Mi, Sa, So) – dann für den Test einen Trainingstag wählen. */
async function trainingDay(p) {
  await p.waitForTimeout(200);
  if (await p.locator('.set-row input[data-field="weight"]').count()) return;
  await p.locator('#view-workout [data-act="pick-split"]', { hasText: 'Push' }).first().click();
  await p.waitForTimeout(400);
  if (!(await p.locator('.set-row input[data-field="weight"]').count())) { await p.locator('#view-workout [data-act="toggle-entry"]').first().click(); await p.waitForTimeout(350); }
}

/** Tests werden gesammelt und am Ende drei auf einmal ausgeführt (eigener Browser-Kontext je Test). */
const queue = [];
/** E2E_TEIL=1/2 und E2E_TEIL=2/2 teilen alle Tests auf zwei gleichzeitige Läufe auf */
const [part, parts] = (process.env.E2E_TEIL || '1/1').split('/').map(Number);
let counter = 0;
function check(name, fn, ctxOptions = {}) {
  // Einzelne Tests gezielt starten: E2E_ONLY="Gewichtsziele" npm run test:e2e
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return;
  if (counter++ % parts !== part - 1) return;
  queue.push(() => run(name, fn, ctxOptions));
}
async function run(name, fn, ctxOptions) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', ...ctxOptions });
  if (ctxOptions.initScript) await ctx.addInitScript(ctxOptions.initScript);
  // Open Food Facts nie wirklich anfragen
  await ctx.route(/openfoodfacts\.org/, (r) => r.fulfill({ status: 404, body: '{}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && m.text().startsWith('[IRONLOG]')) errors.push(m.text().slice(0, 300)); });   // abgefangene Fehler zählen auch
  try {
    await fn(page, ctx, errors);
    assert.deepEqual(errors, [], 'keine Skriptfehler');
    results.push([true, name]);
  } catch (err) {
    results.push([false, name, why(err)]);
    if (process.env.E2E_ONLY) console.error(err.stack);
    try { await page.screenshot({ path: join(tmpdir(), `ironlog-e2e-fehler-${results.length}.png`) }); } catch (_) { /* egal */ }
  } finally {
    await ctx.close();
  }
}

const top = (p) => p.locator('#sheet-root .layer.is-open').last();
/** Schnell eintragen liegt im Menü ⋯ der Ernährung */
async function openQuick(p) { await p.click('[data-act="nutri-more"]'); await p.waitForTimeout(300); await top(p).locator('[data-value="quick"]').click(); }
/** Ernährung: zum Tag davor. Montags liegt er in der Woche davor, ein Wischen führt genau dorthin. */
async function foodYesterday(p) {
  const wd = await p.evaluate(() => new Date().getDay());
  if (wd !== 1) { await p.locator(`.week--food .wday`).nth((wd + 6) % 7 - 1).click(); return; }
  const w = await p.locator('.week--food').boundingBox();
  await p.mouse.move(w.x + 60, w.y + 30); await p.mouse.down(); await p.mouse.move(w.x + 220, w.y + 34, { steps: 6 }); await p.mouse.up();
}
const TABS = ['workout', 'nutrition', 'body', 'stats', 'plan'];
/** Reiter öffnen und auf seine Hauptseite zurück (ein zweiter Tipp verlässt Unterseiten). */
async function toTab(p, tab, wait = 250) { await p.click(`.tab[data-tab="${tab}"]`); await p.waitForTimeout(120); if (await p.locator('#appbar .bar-back').count()) await p.click(`.tab[data-tab="${tab}"]`); await p.waitForTimeout(wait); }
/** Einstellungen liegen hinter dem Zahnrad im Plan. */
async function openData(p) { await toTab(p, 'plan'); await p.click('[data-act="open-data"]'); await p.waitForTimeout(250); }
/** Unterseite von „Fortschritt“: week, exercises, muscles, sessions */
async function openStats(p, page) { await toTab(p, 'stats'); await p.locator(`[data-act="stats-page"][data-v="${page}"]`).first().click(); await p.waitForTimeout(300); }
async function open(p) {
  await p.goto(BASE);
  await p.waitForSelector('html.is-ready');
  await p.waitForTimeout(400);
}
async function closeChangelog(p) {
  const btn = p.locator('#sheet-root .layer.is-open [data-act="layer-close"]');
  for (let i = 0; i < 10 && !(await btn.count()); i++) await p.waitForTimeout(150);
  if (await btn.count()) { await btn.last().click(); await p.waitForTimeout(300); }
}
async function putMeta(p, entries) {
  await p.evaluate((list) => new Promise((res, rej) => {
    const rq = indexedDB.open('IronlogTestDB', 1);
    rq.onsuccess = () => {
      const db = rq.result;
      const tx = db.transaction(['meta'], 'readwrite');
      for (const [key, value] of list) tx.objectStore('meta').put({ key, value });
      tx.oncomplete = () => { db.close(); res(); };
      tx.onerror = rej;
    };
    rq.onerror = rej;
  }), entries);
}

check('App startet ohne Fehler, alle Tabs lassen sich öffnen', async (p) => {
  await open(p);
  await closeChangelog(p);
  for (const tab of TABS) { await p.click(`.tab[data-tab="${tab}"]`); await p.waitForTimeout(150); }
  await openData(p);
  assert.match(await p.locator('#appbar').innerText(), /Einstellungen/);
  await p.click('#appbar .bar-back'); await p.waitForTimeout(250);
  assert.match(await p.locator('#appbar').innerText(), /Plan/, 'Zurück führt in den Plan');
});

check('Fortschritt mit Demo-Daten: Unterseiten, Woche, Vergleich, Übung, Muskeln, Zurück-Taste', async (p) => {
  await openDemo(p);
  await toTab(p, 'stats');
  const main = (await p.locator('#view-stats').innerText()).replace(/\s+/g, ' ');
  assert.match(main, /Letzte Woche.*Trainings 4\/4.*Stärker \d+.*Sätze \d+\/\d+/, 'montags ohne Training zählt die letzte Woche');
  assert.match(main, /\d+ von \d+ Übungen stärker/);
  // Muskelzeilen: Balken und Zahl passen zusammen, voll ab dem Wochenziel, alle gleich lang
  const rows = await p.evaluate(() => [...document.querySelectorAll('#view-stats .mrows .mu')].filter((r) => r.querySelector('b s')).map((r) => {
    const band = r.querySelector('.band'); const num = (x) => Number(x.replace(',', '.'));
    return [parseFloat(band.firstElementChild.style.width) / 100, num(r.querySelector('b').firstChild.data), num(r.querySelector('b s').textContent.slice(1)), Math.round(band.offsetWidth)];
  }));
  assert.ok(rows.length >= 6 && rows.every(([a, b, z, w]) => Math.abs(a - Math.min(1, b / z)) < 0.01 && w === rows[0][3]), JSON.stringify(rows));
  // Woche: Filter, Vergleichsbasis, Dialog zu einer Übung und weiter in deren Verlauf
  await p.locator('[data-act="stats-page"][data-v="week"]').first().click(); await p.waitForTimeout(300);
  const n = Number(await p.locator('.score .is-up b').innerText());
  assert.ok(n > 0);
  await p.locator('.score .is-up').click(); await p.waitForTimeout(200);
  assert.equal(await p.locator('[data-act="week-item"]').count(), n, 'Filter „stärker“ zeigt genau die gezählten');
  await p.locator('[data-act="week-base"]').click(); await p.waitForTimeout(300);
  await top(p).locator('[data-value="avg4"]').click(); await p.waitForTimeout(350);
  assert.match(await p.locator('[data-act="week-base"]').innerText(), /Schnitt der 4 Wochen/);
  await p.locator('[data-act="week-item"]').first().click(); await p.waitForTimeout(350);
  const name = await top(p).locator('.panel-title').innerText();
  await top(p).locator('[data-go]').click(); await p.waitForTimeout(500);
  assert.match(await p.locator('#appbar').innerText(), new RegExp(name.replace(/[()]/g, '\\$&')));
  assert.equal(await p.locator('#prog-chart svg').count(), 1);
  await p.locator('[data-act="prog-metric"]').last().click(); await p.waitForTimeout(250);
  await p.locator('[data-act="prog-range"][data-v="ALL"]').click(); await p.waitForTimeout(250);
  assert.equal(await p.locator('#prog-chart svg').count(), 1);
  // Android-Zurück geht Seite für Seite zurück und verlässt die App nicht
  await p.goBack(); await p.waitForTimeout(350);
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('is-ready')), true);
  await toTab(p, 'stats');
  assert.equal(await p.locator('#appbar .bar-back').count(), 0, 'Tipp auf den Reiter führt zur Hauptseite');
  // Muskeln: Tipp auf die Figur und auf die Zeile öffnen dieselben Einzelheiten
  await openStats(p, 'muscles');
  await p.locator('[data-act="muscle-range"][data-v="4w"]').click(); await p.waitForTimeout(250);
  await p.locator('.ana-m[data-v="Rücken"]').first().dispatchEvent('click'); await p.waitForTimeout(250);
  assert.equal(await p.locator('.mbox.is-open').count(), 1);
  assert.match(await p.locator('.mbox.is-open').innerText(), /Rücken[\s\S]*Latzug/);
  await p.locator('.mbox.is-open .mrow').click(); await p.waitForTimeout(250);
  assert.equal(await p.locator('.mbox.is-open').count(), 0);
  // Wochenziele ändern wirkt sofort
  await p.locator('[data-act="volume-targets"]').click(); await p.waitForTimeout(350);
  await top(p).locator('.target-row input').first().fill('12');
  await top(p).locator('button', { hasText: 'Ziele speichern' }).click(); await p.waitForTimeout(400);
  await p.locator('[data-act="muscle-range"][data-v="week"]').click(); await p.waitForTimeout(250);
  assert.match(await p.locator('.mbox').first().innerText(), /\/12/);
});

check('Kalender beginnt im laufenden Monat, auch wenn die App über den Monatswechsel offen war', async (p) => {
  await openDemo(p);
  await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + 27 * 86400000));                   // 10. Januar, ohne Neustart
  await openStats(p, 'sessions');
  assert.match(await p.locator('#view-stats').innerText(), /Januar 2027/);
});
check('Partials: Wer eigene Wiederholungen tippt, sieht keine grauen Partials mehr', async (p) => {
  await openDemo(p);
  const zeile = p.locator('.set-row:has(.set-partial.is-ghost)').first();
  for (let i = 0; i < 6 && !(await zeile.count()); i++) { await p.locator('.ex:not(.is-open) [data-act="toggle-entry"]').nth(i).click(); await p.waitForTimeout(350); }
  const satz = p.locator(`.set[data-key="${await zeile.evaluate((e) => e.closest('.set').dataset.key)}"]`);
  const grau = await satz.locator('.set-partial').innerText();
  await satz.locator('[data-field="weight"]').fill('9'); await p.waitForTimeout(250);
  assert.equal(await satz.locator('.set-partial').innerText(), grau, 'nur das Gewicht neu: der Vorwert gilt weiter');
  await satz.locator('[data-field="reps"]').fill('4'); await p.waitForTimeout(250);
  assert.equal(await satz.locator('.set-partial').innerText(), '+0');
  await satz.locator('[data-field="reps"]').fill(''); await p.waitForTimeout(250);
  await satz.locator('.set-check').click(); await p.waitForTimeout(300);
  assert.equal(await satz.locator('.set-partial').innerText(), grau, 'abgehakt steht da, was vorher zu sehen war');
});
check('Einheiten: Kalender und Liste, Tag öffnen, löschen mit Rückgängig, Training nachtragen', async (p) => {
  await openDemo(p);
  await openStats(p, 'sessions');
  const rows = await p.locator('.srec').count();
  assert.equal(await p.locator('.cal-day.is-workout').count(), rows, 'Kalender und Liste zeigen dieselben Trainings');
  await p.locator('.srec').first().click(); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /Schultern & Arme[\s\S]*15 Sätze/);
  await top(p).locator('[data-day-delete]').click(); await p.waitForTimeout(400);
  const yes = top(p).locator('[data-confirm="yes"]');
  if (await yes.count()) { await yes.click(); await p.waitForTimeout(450); }
  assert.equal(await p.locator('.srec').count(), rows - 1);
  await p.locator('.toast button').first().click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('.srec').count(), rows, 'Rückgängig holt die Einheit zurück');
  // Plan-Tag ohne Eintrag (nachgeholt am 6.): Das geplante Training steht oben
  await p.locator('.cal-day[data-date="2026-12-04"]').click(); await p.waitForTimeout(350);
  assert.match(await top(p).locator('[data-day-quick]').first().innerText(), /Schultern & Arme\s*An diesem Tag geplant/, 'der geplante Tag steht oben');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // Pausentag in der Vergangenheit: mit einem Tipp nachtragen
  await p.locator('.cal-day[data-date="2026-12-02"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-day-quick]').first().click(); await p.waitForTimeout(600);
  while (await p.locator('#sheet-root .layer.is-open').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  if (!(await p.locator('.srec').count())) await openStats(p, 'sessions');
  assert.equal(await p.locator('.srec').count(), rows + 1);
  // Monat zurück
  await p.locator('[data-act="cal-shift"][data-dir="-1"]').click(); await p.waitForTimeout(250);
  assert.match(await p.locator('[data-act="cal-pick"]').innerText(), /November 2026/);
});

check('Körper mit Demo-Daten: Diagramm, Tagesverbrauch, Maße mit Verlauf, Check-ins; Zeile in der Ernährung führt hin', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  await p.locator('[data-act="nutri-page"][data-v="overview"]').first().click(); await p.waitForTimeout(350);
  assert.match(await p.locator('.bteaser').innerText(), /kg[\s\S]*kcal/, 'Gewicht und Verbrauch auch in der Ernährung');
  await p.locator('.bteaser').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'body');
  assert.equal(await p.locator('#weight-chart svg').count(), 1);
  assert.match(await p.locator('#view-body').innerText(), /Tagesverbrauch in kcal[\s\S]*2\.\d\d\d/i);
  await p.locator('.mline').first().scrollIntoViewIfNeeded();
  await p.locator('.mline[data-k="arm"]').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('.chart svg').count(), 1, 'Verlauf je Maß');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const n = await p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('bodyWeights'); g.onsuccess = () => res(g.result.value.length); }; }));
  await p.locator('[data-act="body-list"]').click(); await p.waitForTimeout(350);
  assert.match(await p.locator('#appbar').innerText(), new RegExp(`Check-ins[\\s\\S]*${n} Einträge`));
});

check('Willkommens-Meldung erscheint genau einmal', async (p) => {
  await open(p);
  await p.waitForTimeout(600);
  assert.equal(await top(p).locator('text=Willkommen bei IRONLOG').count(), 1);
  await closeChangelog(p);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(1200);
  assert.equal(await p.locator('#sheet-root .layer.is-open').count(), 0);
});

check('Mengen-Sheet: Tippen bei vorgewählter Portion behält Fokus und alle Ziffern', async (p) => {
  await open(p);
  await putMeta(p, [
    ['seenChangelogV2', true],
    ['nutriFoods', [{ id: 'f1', name: 'Skyr', per100: { kcal: 60, protein: 11 }, portions: [{ id: 'p1', label: 'Becher', grams: 450 }] }]]
  ]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(300);
  await p.click('[data-n="pick"]'); await p.waitForTimeout(300);
  await p.keyboard.type('150'); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'namount-g');
  assert.equal(await p.inputValue('#namount-g'), '150');
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.nrow').count(), 1);
  assert.match(await p.locator('.nrow-sub').first().innerText(), /150\sg/);
});

check('Gespeicherte Einheit bearbeiten: erste Eingabe zerstört die Karten nicht', async (p) => {
  await open(p);
  await closeChangelog(p);
  await p.click('.tab[data-tab="workout"]');
  await trainingDay(p);
  await p.locator('.set-row input[data-field="weight"]').first().fill('40');
  await p.locator('.set-row input[data-field="reps"]').first().fill('10');
  await p.waitForTimeout(300);
  await p.click('[data-act="finish"]'); await p.waitForTimeout(400);
  const choice = top(p).locator('[data-choice="all"]');
  if (await choice.count()) { await choice.click(); await p.waitForTimeout(400); }
  // Speichern, Scrollen und Neuzeichnen nach dem Abschließen erst ausklingen lassen
  await p.waitForTimeout(900);
  // Gespeicherte Übungen sind zugeklappt: eine öffnen
  if (!(await p.locator('.set-row input[data-field="reps"]').count())) { await p.locator('#view-workout [data-act="toggle-entry"]').first().click(); await p.waitForTimeout(350); }
  // Genau dieses Feld beobachten (nicht neu suchen): es muss die ganze Zeit im Dokument bleiben
  const reps = await p.locator('.set-row input[data-field="reps"]').first().elementHandle();
  await reps.click(); await reps.press('End'); await p.keyboard.press('Backspace');
  await p.waitForTimeout(400);                                   // Neuzeichnen nach der ersten Änderung abwarten
  await p.keyboard.press('Backspace'); await p.keyboard.type('1');
  await p.waitForTimeout(400);
  await p.keyboard.type('2'); await p.waitForTimeout(400);
  assert.equal(await reps.evaluate((el) => el.isConnected), true, 'Eingabefeld bleibt erhalten');
  assert.equal(await reps.evaluate((el) => el === document.activeElement), true, 'Fokus bleibt im Feld');
  assert.equal(await reps.inputValue(), '12');
});

check('Abschließen mit offenen Sätzen: Meldung nennt „1 von …“, Rückgängig führt ins laufende Training zurück', async (p) => {
  await openDemo(p);
  await toTab(p, 'workout');
  for (let i = 0; i < 2; i++) { await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(400); }   // der erste kann ein Aufwärmsatz sein
  const tally = await p.locator('.sess-dial').getAttribute('aria-label');
  const [, n, total] = tally.match(/(\d+) von (\d+)/).map(Number);
  assert.ok(n > 0 && total > n);
  await p.click('#view-workout [data-act="finish"]'); await p.waitForTimeout(500);
  if (await p.locator('[data-choice="checked"]').count()) { await p.click('[data-choice="checked"]'); await p.waitForTimeout(500); }
  assert.match(await p.locator('.toast').innerText(), new RegExp(`Abgeschlossen · ${n} von ${total} Sätzen`));
  await p.locator('.toast-action').click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('.sess-dial').getAttribute('aria-label'), tally, 'alle offenen Sätze sind wieder da');
  assert.equal(await p.locator('#view-workout [data-act="finish"]').count(), 1);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.sess-dial').getAttribute('aria-label'), tally, 'auch nach Neuladen');
});

check('Leerer Trainingstag: Skip mit einem Tipp, Rückgängig, im Kalender markiert', async (p) => {
  await open(p);
  await closeChangelog(p);
  await p.click('.tab[data-tab="workout"]');
  await trainingDay(p);
  await p.click('[data-act="mark-day"][data-kind="skip"]'); await p.waitForTimeout(400);
  assert.match(await p.locator('.toast').innerText(), /Weak stay weak, skip halt du skinny bitch\./);
  assert.match(await p.locator('.rest').innerText(), /Geskippt/);
  await p.locator('.toast-action').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('[data-act="mark-day"][data-kind="skip"]').count(), 1, 'Rückgängig: wieder ein offener Trainingstag');
  await p.click('[data-act="mark-day"][data-kind="skip"]'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.wday.is-skip').count(), 1);
  await p.click('[data-act="open-calendar"]'); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('.cal-day.is-skip').count(), 1);
});

/** Gleicher Tag für alle: Montag, 14.12.2026, 17:42 (Push) mit drei Monaten Demo-Verlauf */
async function openDemo(p) {
  await p.clock.setFixedTime(DEMO_NOW);
  await open(p); await putDemo(p); await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
}
check('Skip nachgeholt: Auch der alte Tag sagt, dass er erledigt ist, und führt zum Training', async (p) => {
  await openDemo(p);
  await p.click('[data-act="mark-day"][data-kind="skip"]'); await p.waitForTimeout(400);
  await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + 2 * 86400000));                    // Mittwoch, Pausentag
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(500);
  await p.locator('#view-workout [data-act="pick-split"]', { hasText: 'Push' }).first().click(); await p.waitForTimeout(400);
  await p.locator('[data-act="quick-set"], .ex.is-open .set-check').first().click(); await p.waitForTimeout(300);
  await p.locator('#view-workout [data-act="finish"]').click(); await p.waitForTimeout(500);
  if (await top(p).count()) { await top(p).locator('[data-confirm="yes"], [data-choice]').first().click(); await p.waitForTimeout(600); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.locator('.wday').first().click(); await p.waitForTimeout(500);
  assert.match(await p.locator('.rest').innerText(), /Geskippt[\s\S]*Push hast du am .*16\. Dez.* nachgeholt/);
  if (process.env.BILD) await p.screenshot({ path: process.env.BILD });
  await p.locator('.rest .btn').click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('.wday').nth(2).evaluate((e) => /is-sel|is-active|is-on/.test(e.className) || e.getAttribute('aria-current') !== null || e.getAttribute('aria-pressed') === 'true'), true, 'Ansehen öffnet den Mittwoch');
});
check('Training: unveränderter Satz = genau ein Tipp, nächste Übung klappt von selbst auf, Satz-Timer steht in der Satznummer', async (p) => {
  await openDemo(p);
  assert.equal(await p.locator('.ex.is-open').count(), 1, 'höchstens eine Übung offen');
  const total = await p.locator('.set').count();
  for (let i = 0; i < total; i++) { await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + (i + 1) * 90000)); await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(250); }
  assert.equal(await p.locator('.ex').nth(0).evaluate((e) => e.classList.contains('is-done') && !e.classList.contains('is-open')), true, 'fertige Übung ist zu');
  assert.equal(await p.locator('.ex').nth(1).evaluate((e) => e.classList.contains('is-open')), true, 'nächste ist offen');
  // zugeklappte Übung: Haken trägt den nächsten Satz ein, ohne sie zu öffnen (Supersatz)
  await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + (total * 90 + 30) * 1000));
  await p.locator('.ex').nth(2).locator('[data-act="quick-set"]').click(); await p.waitForTimeout(300);
  assert.match(await p.locator('.ex').nth(2).locator('.ex-tile').innerText().then((x) => x.replace(/\s+/g, '')), /^1\/\d/);
  assert.equal(await p.locator('.ex').nth(1).evaluate((e) => e.classList.contains('is-open')), true);
  assert.match(await p.locator('.ex').nth(2).locator('.ex-tile [data-since-set]').innerText(), /^0:0\d$/, 'Satz-Timer steht auch an der zugeklappten Übung');
  assert.equal(await p.locator('.ex-last').count(), 0, 'keine alten Einheiten über den Sätzen');
  // Frühere Einheiten bleiben über ⋯ erreichbar
  await p.locator('.ex').nth(1).locator('[data-act="entry-menu"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="history"]').click(); await p.waitForTimeout(400);
  assert.ok(await top(p).locator('.hist-row').count() > 1);
});

check('Beide Timer wie in Gym Tracker: Training läuft oben, Satz-Timer beim nächsten Satz, stehen bleibt er nach dem Haken', async (p) => {
  await openDemo(p);
  assert.match(await p.locator('.clock.is-idle').innerText(), /00:00/);
  const id = await p.locator('.ex.is-open').getAttribute('id');
  const row = (j) => p.locator(`#${id} [data-set="${j}"]`);
  assert.equal(await p.locator('.set-since').count(), 0, 'vor dem ersten Haken keine Zeit');
  const height = await row(1).evaluate((el) => el.offsetHeight);
  const t0 = new Date(DEMO_NOW).getTime();
  await row(0).locator('.set-check').click(); await p.waitForTimeout(200);
  await p.clock.setFixedTime(new Date(t0 + 92_000)); await p.waitForTimeout(1300);
  assert.equal(await row(1).locator('.set-since').innerText(), '1:32', 'zählt ohne Neuzeichnen weiter');
  assert.equal(await p.locator('.clock.is-running [data-workout-timer]').innerText(), '01:32');
  assert.equal(await row(1).evaluate((el) => el.offsetHeight), height, 'Zeile bleibt gleich hoch');
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(500);
  assert.equal(await row(1).locator('.set-since').innerText(), '1:32', 'auch nach Neustart');
  await row(1).locator('.set-check').click(); await p.waitForTimeout(200);
  await p.clock.setFixedTime(new Date(t0 + 150_000)); await p.waitForTimeout(1300);
  assert.equal(await row(1).locator('.set-since').innerText(), '1:32', 'bleibt nach dem Abhaken stehen');
  assert.equal(await row(2).locator('.set-since').innerText(), '0:58');
  const fits = await p.locator('.set-since').evaluateAll((l) => l.every((x) => { const a = x.getBoundingClientRect(); const c = x.closest('.set-chip').getBoundingClientRect(); return a.width <= 34 && a.bottom <= c.bottom && a.top >= c.top; }));
  assert.equal(fits, true, 'Zeit bleibt in der Satznummer');
  // Verschieben: Die Zeit bleibt bei ihrer Übung
  await p.locator(`#${id} [data-act="entry-menu"]`).click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="down"]').click(); await p.waitForTimeout(400);
  assert.deepEqual(await p.locator('[data-since-set]').evaluateAll((l) => l.map((x) => x.closest('.ex').id)), [id]);
  // Anhalten: Die Trainingszeit steht, der Satz-Timer läuft weiter; nach 20 Minuten verschwindet er still
  await p.locator('.clock').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="pause"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.clock.is-paused').count(), 1);
  await p.clock.setFixedTime(new Date(t0 + 92_000 + 20 * 60_000)); await p.waitForTimeout(1300);
  assert.equal(await p.locator('[data-since-set]:not(:empty)').count(), 0);
  assert.equal(await p.locator('.clock [data-workout-timer]').innerText(), '02:30');
});
check('Bestwert mit Körpergewicht: die Zeile unter dem Satz bricht um, statt aus dem Bild zu laufen', async (p) => {
  await openDemo(p); await p.setViewportSize({ width: 320, height: 780 });
  const dips = p.locator('.ex', { hasText: 'Dips' }).first();
  await dips.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300);
  await dips.locator('[data-field="weight"]').first().fill('5'); await dips.locator('[data-field="reps"]').first().fill('14');
  await dips.locator('.set-check').first().click(); await p.waitForTimeout(300);
  const note = dips.locator('.set-note.is-pr span').first();
  assert.match(await note.innerText(), /Stärkster Satz bisher.*= [\d,]+ kg/s);
  assert.ok(await note.evaluate((e) => e.getBoundingClientRect().right <= innerWidth), 'nichts abgeschnitten');
  if (process.env.BILD) await p.screenshot({ path: process.env.BILD });
});
check('Training: Übung ohne Sätze oder nur mit abgehaktem Aufwärmsatz bleibt zugeklappt stehen, auch nach Neustart', async (p) => {
  await openDemo(p);
  const ex = (name) => p.locator('.ex', { hasText: name }).first();
  const removeSets = async (name) => {
    if (!(await ex(name).evaluate((e) => e.classList.contains('is-open')))) { await ex(name).locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(250); }
    for (;;) {
      const chip = ex(name).locator('.set-chip').filter({ hasNotText: 'W' }).first();
      if (!(await chip.count())) break;
      await chip.click(); await p.waitForTimeout(250);
      await top(p).locator('button', { hasText: 'Satz entfernen' }).click(); await p.waitForTimeout(350);
    }
  };
  await removeSets('Trizeps Pushdowns');
  await ex('Trizeps Pushdowns').locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(250);
  assert.match(await ex('Trizeps Pushdowns').innerText(), /keine Sätze/);
  assert.equal(await ex('Trizeps Pushdowns').locator('[data-act="quick-set"]').count(), 0);
  await removeSets('Brustpresse');
  await ex('Brustpresse').locator('.set-chip').first().click(); await p.waitForTimeout(250); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  await ex('Brustpresse').locator('.set-check').first().click(); await p.waitForTimeout(250);
  await ex('Brustpresse').locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(250);
  assert.match(await ex('Brustpresse').innerText(), /nur aufgewärmt/);
  const n = await p.locator('.ex').count();
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.ex').count(), n);
});
check('Ein Fehler in einer Übung oder Seite macht nie die ganze Seite leer', async (p, ctx, errors) => {
  await openDemo(p);
  const n = await p.locator('.ex').count();
  await p.evaluate(async () => {
    const { S } = await import('/js/state.js'); const { renderView } = await import('/js/ui.js');
    Object.defineProperty(S.draft.entries[1].sets[0], 'partials', { get() { throw new Error('Probe'); } });
    S.draft.openId = S.draft.entries[1].entryId; renderView('workout');
  });
  assert.equal(await p.locator('.ex').count(), n, 'die anderen Übungen bleiben');
  assert.match(await p.locator('.ex').nth(1).innerText(), /Werte sind gespeichert/);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-1.png` });
  await p.evaluate(async () => {
    const { Views } = await import('/js/registry.js'); const { renderView } = await import('/js/ui.js');
    document.querySelector('#view-workout').replaceChildren(); Views.workout.render = () => { throw new Error('Probe'); }; renderView('workout');
  });
  assert.match(await p.locator('#view-workout').innerText(), /Daten sind gespeichert[\s\S]*Neu starten/);
  if (process.env.BILD) { await p.waitForTimeout(300); await p.screenshot({ path: `${process.env.BILD}-2.png` }); }
  await p.locator('#view-workout [data-act="app-reload"]').click(); await p.waitForTimeout(1200); await p.waitForSelector('html.is-ready');
  assert.equal(await p.locator('.ex').count(), n, 'nach dem Neustart ist alles wieder da');
  assert.ok(errors.length && errors.every((e) => /Probe/.test(e))); errors.length = 0;
});
check('Training über Mitternacht: bleibt nachts offen, am Morgen gilt der neue Tag und nichts ist verloren', async (p) => {
  await openDemo(p);
  const back = async (left, at) => {
    for (const [v, t] of [['hidden', left], ['visible', at]]) {
      await p.clock.setFixedTime(new Date(t));
      await p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { value: x, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
      await p.waitForTimeout(400);
    }
  };
  const chosen = () => p.locator('.wday[aria-pressed="true"] .wday-num').innerText();
  await p.clock.setFixedTime(new Date('2026-12-14T23:50:00+01:00'));
  await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(500);
  await back('2026-12-15T00:10:00+01:00', '2026-12-15T00:20:00+01:00');
  assert.equal(await chosen(), '14', 'kurz nach Mitternacht: das Training bleibt offen');
  assert.equal(await p.locator('.set.is-done').count(), 1);
  await back('2026-12-15T00:40:00+01:00', '2026-12-15T09:00:00+01:00');
  assert.equal(await chosen(), '15', 'am Morgen: der neue Tag');
  await p.locator('.wday', { hasText: '14' }).click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.set.is-done').count(), 1, 'der abgehakte Satz vom Vortag ist noch da');
});
check('Training: Woche wischen, Kalender springt zum Tag, Nachholen am Pausentag', async (p) => {
  await openDemo(p);
  const box = await p.locator('.week').boundingBox();
  await p.mouse.move(box.x + 80, box.y + 30); await p.mouse.down(); await p.mouse.move(box.x + 250, box.y + 34, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.wday-num').first().innerText(), '7', 'Woche davor');
  assert.equal(await p.locator('.wday[aria-pressed="true"] .wday-num').innerText(), '7', 'Wischen wählt keinen fremden Tag');
  await p.click('[data-act="go-today"]'); await p.waitForTimeout(300);
  await p.click('[data-act="open-calendar"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-date="2026-12-16"]').click(); await p.waitForTimeout(400);
  assert.match(await p.locator('.appbar-title').innerText(), /Pausentag/);
  await p.locator('[data-act="pick-split"]', { hasText: 'Beine' }).click(); await p.waitForTimeout(400);
  assert.match(await p.locator('.appbar-title').innerText(), /Beine/);
  assert.ok(await p.locator('.ex').count() > 3);
});

/** Bildschirmtastatur wie auf Android: Der sichtbare Bereich schrumpft, die Seite bleibt gleich hoch */
const keyboard = async (p, h) => { await p.evaluate((k) => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - k }); visualViewport.dispatchEvent(new Event('resize')); }, h); await p.waitForTimeout(250); };

check('Menge mit offener Tastatur: Hinter Uhrzeit und Speichern scheint nichts durch', async (p) => {
  await openDemo(p); await toTab(p, 'nutrition');
  await p.locator('.nrow').first().click(); await p.waitForTimeout(350); await keyboard(p, 380);
  // Die Uhrzeit ist nur getönt: Ohne deckenden Grund über die ganze Breite stünde der Ring mitten in ihr
  const seen = await top(p).locator('.acts--foot').evaluate((foot) => {
    const bg = getComputedStyle(foot, '::before'); const r = foot.getBoundingClientRect(); const ring = document.querySelector('.layer.is-open .ringo').getBoundingClientRect();
    return { deckt: bg.backgroundImage.includes('gradient') && parseFloat(bg.left) < 0 && parseFloat(bg.right) < 0 && parseFloat(bg.bottom) < 0, ringDahinter: ring.bottom > r.top && ring.top < r.bottom, unten: r.bottom <= innerHeight - 380 };
  });
  assert.deepEqual(seen, { deckt: true, ringDahinter: true, unten: true });
}, { viewport: { width: 412, height: 915 } });

check('Training: Zeit über einer Stunde passt in die Kapsel oben, Tagesnamen werden am ganzen Wort gekürzt', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => {
    const db = await new Promise((ok) => { const r = indexedDB.open('IronlogTestDB'); r.onsuccess = () => ok(r.result); });
    const all = (s) => new Promise((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); });
    const sessions = await all('sessions'); const splits = await all('splits');
    const tx = db.transaction(['sessions', 'splits'], 'readwrite');
    for (const x of sessions) tx.objectStore('sessions').put({ ...x, duration: 4980 });
    for (const x of splits.filter((s) => s.name.includes('Push'))) tx.objectStore('splits').put({ ...x, name: `${x.name} Brust lang` });
    await new Promise((ok) => { tx.oncomplete = ok; }); db.close();
  });
  for (const width of [412, 320]) {
    await p.setViewportSize({ width, height: 800 }); await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
    assert.deepEqual((await p.locator('.wday-name').allInnerTexts()).filter((x) => /Push/.test(x)), ['Push'], 'am ganzen Wort gekürzt, ohne Punkt');
    await p.click('[data-act="open-calendar"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-date="2026-12-11"]').click(); await p.waitForTimeout(400);
    const c = await p.locator('.clock').evaluate((e) => ({ text: e.innerText.trim(), rand: e.querySelector('b').offsetWidth <= e.clientWidth - 12, zeile: e.querySelector('b').offsetHeight < 26 }));
    assert.deepEqual(c, { text: '1:23 Std.', rand: true, zeile: true }, `${width}`);
  }
});

check('Bewegung reduzieren: Langer Tagesname wird sofort klein gesetzt und läuft nicht in die Zeit', async (p) => {
  await openDemo(p);
  await p.locator('.week [data-date="2026-12-18"]').click(); await p.waitForTimeout(300);
  // Jedes Neuzeichnen misst neu: Gleitet die Schriftgröße noch, war der Name jedes zweite Mal zu groß
  for (let i = 0; i < 3; i++) {
    const seen = await p.evaluate(async () => { const { renderView } = await import('./js/ui.js'); renderView(); const t = document.querySelector('#bar-title'); return { klein: t.classList.contains('is-long'), frei: t.querySelector('.bar-pick').getBoundingClientRect().right <= document.querySelector('.clock').getBoundingClientRect().left }; });
    assert.deepEqual(seen, { klein: true, frei: true }, `Durchgang ${i + 1}`);
    await p.waitForTimeout(50);
  }
}, { viewport: { width: 412, height: 915 }, reducedMotion: 'reduce' });

check('Rote Meldung im Formular verschwindet beim Tippen, Scanner-Meldung lässt das Nummernfeld frei', async (p) => {
  await openDemo(p); await toTab(p, 'plan');
  await p.locator('[data-act="plan-add-day"]').first().click(); await p.waitForTimeout(350);
  const error = top(p).locator('.form-error');
  await top(p).locator('button[type="submit"]').click();
  assert.equal(await error.isVisible(), true);
  await top(p).locator('input[type="text"]').first().pressSequentially('B');
  assert.equal(await error.isVisible(), false);
  await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'nutrition');
  await p.locator('[data-act="nutri-scan"]').first().click(); await p.waitForTimeout(500);
  const number = top(p).locator('.nscan-manual input');
  await number.fill('123'); await keyboard(p, 380); await number.press('Enter'); await p.waitForTimeout(400);
  const [msg, form] = await p.evaluate(() => ['.toast', '.nscan-manual'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }));
  assert.ok(msg.bottom <= form.top || msg.top >= form.bottom, JSON.stringify({ msg, form }));
}, { viewport: { width: 412, height: 915 } });

// Importe: keine neuen (open, putMeta, toTab, top, assert aus e2e.mjs)
/** Körper: Check-ins setzen und auf den Reiter gehen (Uhr steht auf dem 29.9.2026) */
async function openBody(p, list) {
  await p.clock.setFixedTime(new Date('2026-09-29T10:00:00+02:00'));
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', list.map((c) => ({ id: c.date, createdAt: 1, ...c }))]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
}
const bodySaved = (p) => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('bodyWeights'); g.onsuccess = () => { rq.result.close(); res(g.result ? g.result.value : []); }; }; }));
const bodySave = async (p) => { await top(p).locator('form > button[type="submit"]').click(); await p.waitForTimeout(450); };

check('Check-in ändern, links/rechts umlegen: Arm- und Beinwerte weichen nur, wo neu eingetragen wurde', async (p) => {
  const sided = { waist_r: 84, armL_r: 37, armL_t: 39, armR_r: 37.5, armR_t: 39.5, calfL_r: 40, calfR_r: 40.5 };
  await openBody(p, [{ date: '2026-09-20', kg: 80, m: sided }]);
  const edit = async (toggle) => {
    if (!(await p.locator('[data-act="body-edit"]').count())) { await p.locator('[data-act="body-list"]').click(); await p.waitForTimeout(350); }
    await p.locator('[data-act="body-edit"]').first().click(); await p.waitForTimeout(400);
    if (toggle !== undefined) { await top(p).locator('input[data-n-input="sided"]').setChecked(toggle); await p.waitForTimeout(250); }
  };
  const fill = (k, v) => top(p).locator(`input[data-k="${k}"]`).fill(v);
  const reload = async () => { await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300); await toTab(p, 'body'); return (await bodySaved(p))[0].m; };
  // links/rechts → gemeinsam, nichts eingetragen: alles bleibt
  await edit(false); await bodySave(p);
  assert.deepEqual(await reload(), sided);
  // nur der entspannte Oberarm gemeinsam: nur dessen Seiten weichen
  await edit(false); await fill('arm_r', '38'); await bodySave(p);
  const both = { waist_r: 84, arm_r: 38, armL_t: 39, armR_t: 39.5, calfL_r: 40, calfR_r: 40.5 };
  assert.deepEqual(await reload(), both);
  // gemeinsam → links/rechts, nichts eingetragen: alles bleibt
  await edit(true); await bodySave(p);
  assert.deepEqual(await reload(), both);
  // nur links neu: rechts behält den gemeinsamen Wert, kein doppelter Oberarm
  await edit(true); await fill('armL_r', '38,5'); await bodySave(p);
  assert.deepEqual(await reload(), { waist_r: 84, armL_r: 38.5, armR_r: 38, armL_t: 39, armR_t: 39.5, calfL_r: 40, calfR_r: 40.5 });
  // Ein sichtbares Feld absichtlich leeren löscht den Wert weiterhin
  await edit(); await fill('calfR_r', ''); await fill('waist_r', ''); await bodySave(p);
  assert.deepEqual(await reload(), { armL_r: 38.5, armR_r: 38, armL_t: 39, armR_t: 39.5, calfL_r: 40 });
});

check('Maße: links/rechts ist so voreingestellt wie beim letzten Check-in mit Arm- oder Beinmaßen', async (p) => {
  await openBody(p, [{ date: '2026-09-01', m: { armL_r: 37, armR_r: 37.5 } }, { date: '2026-09-20', m: { arm_r: 38 } }, { date: '2026-09-25', m: { waist_r: 84 } }]);
  await p.locator('[data-act="body-measure"]').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('input[data-n-input="sided"]').isChecked(), false);
});

check('Am selben Tag: Plus und graue Werte starten beim heutigen Wert, der Unterschied rechnet gegen den Tag davor', async (p) => {
  await openBody(p, [{ date: '2026-09-20', kg: 81.1, m: { waist_r: 85.1, neck: 39 } }, { date: '2026-09-29', kg: 80.9, m: { waist_r: 83.5 } }]);
  await p.locator('[data-act="body-checkin"]').click(); await p.waitForTimeout(400);
  const kg = top(p).locator('#bc-kg');
  assert.equal(await kg.getAttribute('placeholder'), '80,9');
  assert.match(await top(p).locator('.bc-line').innerText(), /davor 81,1/);
  await top(p).locator('[data-n="step"][data-d="0.1"]').click();
  assert.equal(await kg.inputValue(), '81');
  assert.match(await top(p).locator('.bc-line').innerText(), /−0,1 kg/);
  await top(p).locator('[data-n="measures"]').click(); await p.waitForTimeout(300);
  const waist = top(p).locator('input[data-k="waist_r"]');
  assert.equal(await waist.getAttribute('placeholder'), '83,5');
  assert.equal(await top(p).locator('input[data-k="neck"]').getAttribute('placeholder'), '39', 'heute nicht gemessen: Wert davor');
  await waist.fill('83,1');
  assert.match(await top(p).locator('[data-delta="waist_r"]').innerText(), /−2,0 cm/);
});

check('Körper bei 320: große Gewichte berühren sich nicht, das Ziele-Fenster rundet wie die Seite', async (p) => {
  await openBody(p, [{ date: '2026-09-01', kg: 130 }, { date: '2026-09-28', kg: 123.45 }]);
  const gaps = await p.evaluate(() => {
    const r = [...document.querySelectorAll('.bw .tri b')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); });
    return [r[1].left - r[0].right, r[2].left - r[1].right];
  });
  assert.ok(gaps.every((g) => g >= 4), `Abstand ${gaps}`);
  await putMeta(p, [['weightGoals', { target: { kg: 100, setAt: '2026-09-01', startKg: 130, startDate: '2026-09-01' }, milestones: [] }]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  await p.locator('[data-act="weight-goals"]').click(); await p.waitForTimeout(400);
  assert.match(await top(p).locator('.wg-now').innerText(), /123,45 kg/);
}, { viewport: { width: 320, height: 700 } });

check('Gewichtsdiagramm: ohne Trend nur Messpunkte, mit Trend die Linie', async (p) => {
  await openBody(p, [{ date: '2026-09-25', kg: 80.1 }, { date: '2026-09-28', kg: 80.3 }]);
  assert.equal(await p.locator('#weight-chart .chart-raw').count(), 2);
  assert.equal(await p.locator('#weight-chart .chart-line, #weight-chart .chart-dot.is-end').count(), 0);
  assert.equal(await p.locator('#weight-chart .chart-raw').first().evaluate((e) => getComputedStyle(e).r), '4.5px');
  await openBody(p, [1, 4, 8, 12, 16, 20].map((d) => ({ date: `2026-09-${String(d + 8).padStart(2, '0')}`, kg: 80 + d / 20 })));
  assert.equal(await p.locator('#weight-chart .chart-line').count(), 1);
});

check('Erstes Gewicht: Plus ohne Vorwert setzt den Cursor ins Zahlenfeld', async (p) => {
  await openBody(p, []);
  await p.locator('[data-act="body-checkin"]').click(); await p.waitForTimeout(400);
  await top(p).locator('#bc-kg').blur();
  await top(p).locator('[data-n="step"][data-d="0.1"]').click();
  assert.equal(await p.evaluate(() => document.activeElement.id), 'bc-kg');
  assert.equal(await top(p).locator('#bc-kg').inputValue(), '');
});

// keine zusätzlichen Importe (nutzt check, openDemo, toTab, openData, top, assert aus e2e.mjs)
check('Plan-Tag: Unterzeile und Titel bleiben zwischen den Kopfknöpfen, der Stift bleibt tippbar', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan');
  await p.locator('.pday', { hasText: 'Push' }).first().click(); await p.waitForTimeout(300);
  for (const title of ['Push', 'Oberkörper Brust und Trizeps schwer']) {
    for (const days of [[1], [1, 3, 5], [1, 2, 3, 4, 5, 6, 7]]) {
      await p.evaluate(async ([title, days]) => {
        const { S } = await import('/js/state.js'); const { joinSplitName } = await import('/js/workout-math.js'); const { renderView } = await import('/js/ui.js');
        const sp = S.splits.find((x) => x.id === S.ui.plan.splitId); sp.name = joinSplitName(days, title); delete sp.weekdays; renderView('plan');
      }, [title, days]);
      for (const width of [320, 360, 412]) {
        await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(150);
        const bad = await p.evaluate(() => {
          const out = [];
          const bar = document.querySelector('#appbar').getBoundingClientRect();
          const lead = document.querySelector('#bar-lead button').getBoundingClientRect();
          const act = document.querySelector('#bar-actions button').getBoundingClientRect();
          const texts = (sel) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(sel)); return [...r.getClientRects()]; };
          const pen = document.querySelector('#bar-sub .icon').getBoundingClientRect();
          for (const r of [...texts('#bar-title'), ...texts('#bar-sub .bar-day'), pen]) {
            if (r.left < lead.right - 0.5 || r.right > act.left + 0.5) out.push(`x ${Math.round(r.left)}..${Math.round(r.right)} (frei ${Math.round(lead.right)}..${Math.round(act.left)})`);
            if (r.bottom > bar.bottom + 0.5 || r.top < bar.top - 2) out.push(`y ${Math.round(r.top)}..${Math.round(r.bottom)}`);
          }
          for (const s of document.querySelectorAll('#bar-sub .bar-day > span')) if (s.getClientRects().length !== 1 || s.offsetHeight > 27) out.push(`umgebrochen: ${s.textContent}`);
          const hit = document.elementFromPoint(pen.x + pen.width / 2, pen.y + pen.height / 2);
          if (!pen.width || !hit || !hit.closest('[data-act="plan-day-edit"]')) out.push('Stift verdeckt');
          return out;
        });
        assert.deepEqual(bad, [], `${title}, ${days.length} Tage, ${width}px`);
      }
    }
  }
});

check('Plan: Der Hinweis sagt, dass ein Pausentag ohne Wochentag wegfällt', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan');
  await p.click('[data-act="plan-add-day"]'); await p.waitForTimeout(400);
  for (let i = 0; i < 7; i++) await top(p).locator('.wdays-opt').nth(i).click();
  const hint = await top(p).locator('[data-wd-hint]').innerText();
  assert.match(hint, /„Pause“ fällt dann weg\./);
  assert.match(hint, /„Push“ hat dann keinen festen Tag mehr\./);
  assert.doesNotMatch(hint, /„Pause“ hat dann/);
});

check('Übungsliste: Die Zahl im Gruppenkopf zählt nur die gefundenen Übungen', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan'); await p.click('[data-act="plan-library"]'); await p.waitForTimeout(300);
  const heads = () => p.evaluate(() => [...document.querySelectorAll('#view-plan [data-lib-group]:not([hidden])')].map((b) => [b.querySelector('.list-head span').textContent, b.querySelectorAll('[data-find]:not([hidden])').length]));
  const full = await heads();
  await p.fill('#lib-search', 'press'); await p.waitForTimeout(150);
  const found = await heads();
  assert.ok(found.length && found.some(([, n]) => n === 1));
  for (const [text, n] of found) assert.equal(text, n === 1 ? '1 Übung' : `${n} Übungen`);
  await p.fill('#lib-search', ''); await p.waitForTimeout(150);
  assert.deepEqual(await heads(), full);
});

check('Backup bestätigen: nur ein voller Hauptknopf', async (p) => {
  await openDemo(p);
  await openData(p);
  await p.click('[data-act="backup-export"]'); await p.waitForTimeout(300);
  const full = () => top(p).locator('.btn--primary').evaluateAll((els) => els.map((e) => e.dataset.bk));
  await top(p).locator('[data-bk="download"]').click(); await p.waitForTimeout(300);
  assert.deepEqual(await full(), ['dl-yes']);
  await top(p).locator('[data-bk="dl-yes"]').click(); await p.waitForTimeout(300);
  assert.equal((await full()).length, 1, 'danach ist der erste Weg wieder der Hauptknopf');
  await top(p).locator('[data-bk="copy"]').click(); await p.waitForTimeout(300);
  assert.deepEqual(await full(), ['copy-yes']);
}, { permissions: ['clipboard-read', 'clipboard-write'] });

check('Anleitung „IRONLOG als App“: Die Zahlenkreise haben Abstand', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => { const { Actions } = await import('/js/registry.js'); Actions['install-help'](); }); await p.waitForTimeout(400);
  const gaps = await top(p).locator('.steps li').evaluateAll((li) => li.slice(1).map((e, i) => e.getBoundingClientRect().top - li[i].getBoundingClientRect().top - parseFloat(getComputedStyle(li[i], '::before').height)));
  assert.ok(gaps.length >= 2);
  for (const g of gaps) assert.ok(g >= 6, `Abstand ${g}px`);
});

// Importe: keine (check, assert, openDemo, open, closeChangelog, toTab, openQuick, top wie in tests/e2e.mjs)
check('Ernährung Verlauf: Zum Ziel und Eiweiß je Kilo stehen als zwei gleiche Spalten', async (p) => {
  await openDemo(p); await toTab(p, 'nutrition'); await p.locator('[data-act="nutri-page"][data-v="overview"]').first().click(); await p.waitForTimeout(400);
  const [a, b] = await p.locator('.avgs .figs > div').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect(); const dd = e.querySelector('dd b');
    return { x: r.left, y: r.top, w: r.width, align: getComputedStyle(e).textAlign, size: dd ? parseFloat(getComputedStyle(dd).fontSize) : 0 };
  }));
  assert.equal(a.y, b.y, 'nebeneinander'); assert.ok(b.x > a.x + a.w && Math.abs(a.w - b.w) < 1, 'gleich breit');
  assert.deepEqual([a.align, b.align], ['center', 'center']); assert.deepEqual([a.size, b.size], [19, 19]);
}, { viewport: { width: 412, height: 915 } });

check('Neuer Haken: die Fehlermeldung verschwindet beim Tippen', async (p) => {
  await open(p); await closeChangelog(p); await toTab(p, 'nutrition');
  await p.click('[data-act="nutri-more"]'); await p.waitForTimeout(300); await top(p).locator('[data-value="dailies"]').click(); await p.waitForTimeout(400);
  await top(p).getByRole('button', { name: /Neuen Haken/ }).click(); await p.waitForTimeout(400);
  await top(p).getByRole('button', { name: 'Haken anlegen' }).click();
  assert.ok(await top(p).locator('.form-error').isVisible());
  await top(p).locator('input[name="name"]').pressSequentially('Kreatin');
  assert.ok(await top(p).locator('.form-error').isHidden());
}, { viewport: { width: 412, height: 915 } });

check('Scanner-Untertitel: 25 cm bleibt zusammen', async (p) => {
  await open(p); await closeChangelog(p); await toTab(p, 'nutrition'); await p.click('[data-act="nutri-scan"]'); await p.waitForTimeout(400);
  assert.match(await top(p).locator('.panel-head, header').first().textContent(), /25\u00a0cm\u00a0Abstand/);
});

check('Schnell-Eintrag ohne Namen: „Schnell eingetragen“ steht nur einmal', async (p) => {
  await open(p); await closeChangelog(p); await toTab(p, 'nutrition'); await openQuick(p); await p.waitForTimeout(400);
  await top(p).locator('input[inputmode]').first().fill('500'); await top(p).locator('.btn--primary').first().click(); await p.waitForTimeout(500);
  const once = (s) => s.split('Schnell eingetragen').length - 1;
  assert.equal(once(await p.locator('#view-nutrition .nlist .nrow').innerText()), 1);
}, { viewport: { width: 412, height: 915 } });

// benötigt: nur vorhandene Helfer aus tests/e2e.mjs (check, openDemo, open, toTab, top, assert)
/** Training neu zeichnen, nachdem der Zustand von außen geändert wurde */
async function redraw(p) { await toTab(p, 'plan'); await toTab(p, 'workout', 400); }

check('Training 8.0.1: „Nach unten“ lässt die offene Übung offen', async (p) => {
  await openDemo(p);
  const name = await p.locator('.ex.is-open .ex-name').innerText();
  await p.click('.ex.is-open [data-act="entry-menu"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="down"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.ex.is-open .ex-name').innerText(), name);
  assert.equal(await p.locator('.ex').nth(1).locator('.ex-name').innerText(), name);
});

check('Training 8.0.1: Bestwert-Zeile trennt Zahl und Einheit nicht', async (p) => {
  await openDemo(p);
  const row = p.locator('.ex.is-open .set').nth(1);
  await row.locator('input[data-field="weight"]').fill('300'); await row.locator('input[data-field="reps"]').fill('12');
  await row.locator('.set-check').click(); await p.waitForTimeout(350);
  const lines = await p.locator('.ex.is-open .set-note').first().evaluate((el) => {
    el.style.width = '150px';
    return [...el.querySelectorAll('.one')].map((x) => x.getClientRects().length);
  });
  assert.ok(lines.length >= 1 && lines.every((n) => n === 1), `${lines}`);
});

check('Training 8.0.1: ohne Sätze abgehakter Trainingstag behält im Kopf seinen Namen', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => { const a = await import('./js/training-logic.js'); const d = window.IRONLOG.state.draft; d.entries = []; a.finishDraft('checked'); a.openDay(d.date); });
  await redraw(p);
  assert.equal(await p.locator('.appbar .bar-pick span').innerText(), 'Push');
  assert.match(await p.locator('.rest').innerText(), /ohne Sätze abgehakt/);
});

check('Training 8.0.1: „Freies Training“ heißt auch gespeichert so, in der Woche kurz „Frei“', async (p) => {
  await openDemo(p);
  await p.click('[data-act="choose-split"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="free"]').click(); await p.waitForTimeout(400);
  await p.evaluate(async () => {
    const a = await import('./js/training-logic.js'); const d = window.IRONLOG.state.draft; const date = d.date;
    const item = window.IRONLOG.state.splits.find((s) => s.items.length).items[0];
    d.touched = true;
    d.entries = [{ entryId: 'frei', exerciseId: item.exerciseId, machineId: item.defaultMachineId, sets: [{ sid: 'a', type: 'normal', weight: '20', reps: '10', partials: 0, drops: [], completed: true }] }];
    a.finishDraft('all'); a.openDay(date);
  });
  await redraw(p);
  assert.equal(await p.locator('.appbar .bar-pick span').innerText(), 'Freies Training');
  const tag = p.locator('.week .wday.is-selected .wday-name');
  assert.equal(await tag.innerText(), 'Frei');
  assert.ok(await tag.evaluate((el) => el.scrollWidth <= el.clientWidth), 'passt in die Spalte');
}, { viewport: { width: 320, height: 800 } });

check('Training 8.0.1: Kalender bei 320, der Monat bleibt in einer Zeile', async (p) => {
  await openDemo(p);
  await p.click('[data-act="open-calendar"]'); await p.waitForTimeout(400);
  for (let i = 0; i < 12; i++) {
    const [h, over, month] = await top(p).locator('.cal-nav b').evaluate((el) => [el.getBoundingClientRect().height, el.scrollWidth - el.clientWidth, el.textContent]);
    assert.ok(h < 30 && over <= 0, `${month}: ${h} ${over}`);
    await top(p).locator('[data-cal="-1"]').click(); await p.waitForTimeout(80);
  }
}, { viewport: { width: 320, height: 800 } });

check('Training 8.0.1: nur aufgewärmt zeigt „W“ statt „0/0“', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => {
    const a = await import('./js/training-logic.js'); const S = window.IRONLOG.state; const date = S.draft.date;
    S.draft.touched = true;
    S.draft.entries[0].sets = [{ sid: 'w', type: 'warmup', weight: '20', reps: '10', partials: 0, drops: [], completed: true }];
    a.finishDraft('checked'); a.openDay(date);
  });
  await redraw(p);
  const card = p.locator('.ex:not(.is-open)').first();
  assert.match(await card.innerText(), /nur aufgewärmt/);
  assert.equal((await card.locator('.ex-tile').innerText()).trim(), 'W');
});

check('Training 8.0.1: an einem anderen Tag steht „für diesen Tag“', async (p) => {
  await openDemo(p);
  await p.evaluate(() => { const d = window.IRONLOG.state.draft; d.date = '2026-12-01'; d.entries = []; d.touched = true; });
  await redraw(p);
  assert.match(await p.locator('#view-workout').innerText(), /Übungen für diesen Tag hinzu/);
});

check('Training 8.0.1: ein neuer Tag ohne Übungen steht mit Namen da, nicht als Pausentag', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan');
  await p.click('[data-act="plan-add-day"]'); await p.waitForTimeout(350);
  await top(p).locator('[name="name"]').fill('Testtag'); await top(p).locator('label.wdays-opt').first().click();
  await top(p).locator('[type="submit"]').click(); await p.waitForTimeout(600);
  await toTab(p, 'workout', 400);
  assert.equal(await p.locator('.appbar .bar-pick span').innerText(), 'Testtag');
  const text = await p.locator('#view-workout').innerText();
  assert.match(text, /Noch keine Übungen/);
  assert.doesNotMatch(text, /Heute ist Pause/);
});

check('Training: Unterzeile im Kopf läuft auf schmalen Handys nicht unter die Zeit', async (p) => {
  await openDemo(p);
  for (let i = 0; i < 30 && await p.locator('.set.is-next .set-check').count(); i++) { await p.locator('.set.is-next .set-check').first().click(); await p.waitForTimeout(120); }
  await p.click('[data-act="finish"]'); await p.waitForTimeout(500);
  while (await p.locator('#sheet-root .layer.is-open').count()) { await p.goBack(); await p.waitForTimeout(350); }
  for (const width of [320, 360, 390, 412]) {
    await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(150);
    const seen = await p.evaluate(() => { const r = document.querySelector('.bar-day').getBoundingClientRect(); return { text: document.querySelector('.bar-day').innerText.trim(), frei: r.right <= document.querySelector('.clock').getBoundingClientRect().left && r.left >= document.querySelector('#bar-lead > *').getBoundingClientRect().right }; });
    assert.deepEqual(seen, { text: width < 384 ? 'gespeichert' : 'Mo., 14. Dez. · gespeichert', frei: true }, `${width}`);
  }
});

// keine neuen Importe (nutzt check, openDemo, V, top aus tests/e2e.mjs)
check('Fortschritt: Das gewählte Gerät ist sichtbar, gerollt wird nur die Chip-Zeile', async (p) => {
  await openDemo(p);
  await p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('IronlogTestDB');
    r.onsuccess = () => {
      const tx = r.result.transaction(['machines', 'sessions'], 'readwrite');
      ['Hammer Strength Brustpresse', 'Technogym Brustpresse'].forEach((name, i) => {
        tx.objectStore('machines').put({ id: `m_x${i}`, exerciseId: 'ex_chest_press', name, unit: 'kg' });
        tx.objectStore('sessions').put({ id: `q${i}`, date: `2026-12-0${8 + i}`, timestamp: Date.parse(`2026-12-0${8 + i}T12:00`), splitId: 'day_mon_push', splitName: 'Push', isRestDay: false, duration: 3600, entries: [{ exerciseId: 'ex_chest_press', machineId: `m_x${i}`, exerciseName: 'Brustpresse', machineName: name, unit: 'kg', sets: [{ weight: 50, reps: 8, type: 'normal', partials: 0, drops: [] }] }] });
      });
      tx.oncomplete = ok;
    };
  }));
  await p.reload(); await p.waitForSelector('html.is-ready');
  await p.click('.tab[data-tab="stats"]');
  await p.click('[data-act="stats-page"][data-v="exercises"]');
  await p.click('#view-stats [data-ex="ex_chest_press"]'); await p.waitForTimeout(400);
  const at = () => p.evaluate(() => {
    const c = document.querySelector('#view-stats .chip.is-active').getBoundingClientRect();
    return { left: c.left, right: c.right, width: innerWidth, row: document.querySelector('#view-stats .chips').scrollLeft, page: scrollY };
  });
  const open = await at();
  assert.ok(open.left >= 0 && open.right <= open.width, JSON.stringify(open));
  assert.equal(open.page, 0, 'die Seite selbst bleibt oben');
  // Selbst verschoben bleibt verschoben, wenn nur der Messwert wechselt
  await p.evaluate(() => { document.querySelector('#view-stats .chips').scrollLeft = 0; });
  await p.locator('#view-stats [data-act="prog-metric"][data-v="volume"]').click(); await p.waitForTimeout(200);
  assert.equal((await at()).row, 0);
}, { viewport: { width: 320, height: 720 } });

check('Fortschritt 320: „Ohne Pin“ passt, Knöpfe im Tagesfenster passen und halten Abstand', async (p) => {
  await openDemo(p);
  await p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('IronlogTestDB');
    r.onsuccess = () => {
      const tx = r.result.transaction(['sessions'], 'readwrite');
      tx.objectStore('sessions').put({ id: 'krank', date: '2026-12-06', timestamp: Date.parse('2026-12-06T12:00'), splitId: null, splitName: 'Krank', isRestDay: true, status: 'sick', entries: [] });
      tx.oncomplete = ok;
    };
  }));
  await p.reload(); await p.waitForSelector('html.is-ready');
  await p.click('.tab[data-tab="stats"]');
  const third = await p.locator('#view-stats .fsec .nums small').nth(2).evaluate((e) => ({ text: e.textContent, over: e.scrollWidth - e.clientWidth }));
  assert.ok(third.over <= 0, JSON.stringify(third));
  await p.click('[data-act="stats-page"][data-v="sessions"]');
  await p.locator('#view-stats .fcal [data-date="2026-12-10"]').click(); await p.waitForTimeout(500);
  const btns = await top(p).locator('.day-rec .acts').evaluate((a) => [...a.children].map((b) => {
    const r = document.createRange(); r.selectNodeContents(b);
    const t = r.getBoundingClientRect(); const o = b.getBoundingClientRect();
    return { text: b.textContent.trim(), air: Math.min(t.left - o.left, o.right - t.right), height: o.height };
  }));
  assert.ok(btns.length === 3 && btns.every((b) => b.air >= 3 && b.height >= 44), JSON.stringify(btns));
  // Ein Tag ohne Sätze: Text und Knöpfe berühren sich nicht
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.locator('#view-stats .fcal [data-date="2026-12-06"]').click(); await p.waitForTimeout(500);
  const gaps = await top(p).locator('.day-rec .acts').evaluateAll((l) => l.map((a) => a.getBoundingClientRect().top - a.previousElementSibling.getBoundingClientRect().bottom));
  assert.ok(gaps.length && gaps.every((g) => g >= 10), JSON.stringify(gaps));
}, { viewport: { width: 320, height: 720 } });

check('Teilen-Bild: Ein sehr langer Tagesname steht ganz da', async (p) => {
  await openDemo(p);
  const texts = await p.evaluate(async () => {
    const r = await import('./js/recap.js');
    const { S } = await import('./js/state.js');
    const s = S.sessions.find((x) => x.entries.length);
    await r.loadRecapFont();
    return ['dark', 'light', 'clear'].map((style) => {
      const c = document.createElement('canvas'); const ctx = c.getContext('2d'); const out = [];
      const fill = ctx.fillText.bind(ctx);
      ctx.fillText = (t, x, y) => { out.push(t); fill(t, x, y); };
      const data = r.buildRecapData({ session: { ...s, splitName: 'Oberkörper Hypertrophie und Kraftausdauer Spezialtag' }, sessions: S.sessions, exercises: S.exercises, machines: S.machines });
      r.renderRecapCanvas(c, data, { style });
      return out.join(' ');
    });
  });
  for (const t of texts) assert.ok(t.includes('Oberkörper Hypertrophie und Kraftausdauer Spezialtag'), t);
});

check('Netto-Analyse: Enter im Grammfeld speichert nicht ungewollt', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['nutriFoods', [{ id: 'f1', name: 'Reis', per100: { kcal: 350 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(250);
  await top(p).locator('[data-n="net"]').click(); await p.waitForTimeout(250);
  await top(p).locator('#nn-name').fill('Chili');
  await top(p).locator('[data-n="add"]').click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n="pick"]').first().click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n-input="grams"]').last().fill('500');
  await top(p).locator('[data-n-input="grams"]').last().press('Enter'); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('#nn-name').count(), 1, 'Netto-Analyse bleibt offen');
});

check('Netto-Analyse: Entwurf bleibt nach Schließen erhalten und lässt sich verwerfen', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['nutriFoods', [{ id: 'f1', name: 'Reis', per100: { kcal: 350 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(250);
  await top(p).locator('[data-n="net"]').click(); await p.waitForTimeout(250);
  await top(p).locator('#nn-name').fill('Chili');
  await top(p).locator('[data-n="add"]').click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n="pick"]').first().click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n-input="grams"]').last().fill('480');
  await p.waitForTimeout(700);
  // Ohne Speichern schließen und App neu laden
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  await p.click('.tab[data-tab="nutrition"]');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(250);
  await top(p).locator('[data-n="net"]').click(); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('#nn-name').inputValue(), 'Chili');
  assert.equal(await top(p).locator('[data-n-input="grams"]').last().inputValue(), '480');
  assert.equal(await top(p).locator('[data-n="discard-draft"]').count(), 1);
  await top(p).locator('[data-n="discard-draft"]').click(); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('#nn-name').inputValue(), '');
  assert.equal(await top(p).locator('[data-n-input="grams"]').count(), 0);
});

check('Backup-Export meldet keinen Erfolg, bevor er bestätigt ist', async (p) => {
  await open(p);
  await closeChangelog(p);
  await openData(p);
  await p.click('[data-act="backup-export"]'); await p.waitForTimeout(300);
  await top(p).locator('[data-bk="download"]').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.toast').count(), 0);
  assert.equal(await top(p).locator('[data-bk="dl-yes"]').count(), 1);
});

const WEBVIEW_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';

check('Android-App mit Brücke: Backup wird über die App gespeichert', async (p) => {
  await open(p);
  await closeChangelog(p);
  await openData(p);
  await p.click('[data-act="backup-export"]'); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('[data-bk="download"]').count(), 0, 'kein Download-Knopf in der App');
  await top(p).locator('[data-bk="native"]').click(); await p.waitForTimeout(500);
  const saved = await p.evaluate(() => window.__savedByApp);
  assert.ok(saved && saved.name.startsWith('ironlog-backup-') && JSON.parse(saved.content).app);
  assert.match(await top(p).locator('.notice--ok').innerText(), /Gesichert/);
}, {
  userAgent: WEBVIEW_UA,
  initScript: () => {
    window.IronlogNative = { saveFile(name, mime, content) { window.__savedByApp = { name, content }; setTimeout(() => window.__ironlogNativeSaved(true, name), 50); } };
  }
});

check('Android-App ohne Brücke: ehrlicher Hinweis, Kopieren als Hauptweg', async (p) => {
  await open(p);
  await closeChangelog(p);
  await openData(p);
  await p.click('[data-act="backup-export"]'); await p.waitForTimeout(300);
  assert.match(await top(p).locator('.notice').first().innerText(), /nur Kopieren[\s\S]*keine Dateien/);
  assert.equal(await top(p).locator('[data-bk="download"]').count(), 0);
  assert.match(await top(p).locator('[data-bk="copy"]').getAttribute('class'), /btn--primary/);
}, { userAgent: WEBVIEW_UA });

check('Großes Backup in der Android-App: Kopieren in Teilen, Zusammensetzen lädt wieder', async (p, ctx) => {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(p);
  const entries = Array.from({ length: 1400 }, (_, i) => ({ id: `n${i}`, date: '2026-11-20', time: '12:00', name: `Testgericht Nummer ${i} mit etwas längerem Namen`, grams: 100, quick: true, per100: { kcal: 500, protein: 30, carbs: 50, fat: 20, fiber: 5 } }));
  await putMeta(p, [['seenChangelogV2', true], ['nutriLog', entries]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await openData(p);
  await p.click('[data-act="backup-export"]'); await p.waitForTimeout(300);
  const partsBtn = top(p).locator('[data-bk="parts"]');
  assert.equal(await partsBtn.count(), 1, 'Teile-Knopf vorhanden');
  await partsBtn.click(); await p.waitForTimeout(200);
  const n = await top(p).locator('[data-bk="part"]').count();
  assert.ok(n >= 2);
  let joined = '';
  for (let i = 0; i < n; i++) {
    await top(p).locator(`[data-bk="part"][data-i="${i}"]`).click(); await p.waitForTimeout(150);
    joined += (i ? '\n\n' : '') + await p.evaluate(() => navigator.clipboard.readText());
  }
  // Kopieren allein zählt noch nicht als Sicherung – erst nach der Bestätigung „Ja, eingefügt“
  assert.match(await top(p).locator('.bk-confirm').innerText(), /Alle \d+ Teile kopiert, noch nicht gesichert/);
  assert.equal(await top(p).locator('.notice--ok').count(), 0, 'vor der Bestätigung noch kein „Gesichert“');
  await top(p).locator('[data-bk="copy-yes"]').click(); await p.waitForTimeout(200);
  assert.match(await top(p).locator('.notice--ok').innerText(), /Gesichert/);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(300);
  await p.click('[data-act="backup-paste"]'); await p.waitForTimeout(300);
  await top(p).locator('textarea').fill(joined);
  await top(p).locator('button[type=submit]').click(); await p.waitForTimeout(600);
  assert.match(await top(p).locator('.confirm-list, [data-choice]').first().innerText(), /\S/, 'Backup wurde erkannt');
}, { userAgent: WEBVIEW_UA });

check('Körperprofil: Größe & Geschlecht bleiben gespeichert, Verbrauch erscheint', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', [{ id: 'w1', date: '2026-01-01', kg: 80 }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  await p.locator('[data-act="body-info"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-change="body-height"]').fill('180');
  await top(p).locator('[data-change="body-height"]').blur(); await p.waitForTimeout(250);
  await top(p).locator('[data-change="body-sex"]').selectOption('m'); await p.waitForTimeout(400);
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);
  assert.match(await p.locator('#view-body').innerText(), /Tagesverbrauch in kcal[\s\S]*Ruhetag\s*\d/i);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  await toTab(p, 'body');
  await p.locator('[data-act="body-info"]').click(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('[data-change="body-height"]').inputValue(), '180');
  assert.equal(await top(p).locator('[data-change="body-sex"]').inputValue(), 'm');
});

check('Plan: vier und sieben Tage passen in die Kachel, Meldung im Dialog verdeckt weder Kopf noch Knopf', async (p) => {
  await openDemo(p); await toTab(p, 'plan');
  const days = async (list) => {
    await p.locator('.pday', { hasText: 'Push' }).click(); await p.waitForTimeout(300);
    await p.click('[data-act="plan-day-menu"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-value="edit"]').click(); await p.waitForTimeout(400);
    for (const d of list) await top(p).locator('.wdays-opt', { hasText: d }).click();
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(450);
    await toTab(p, 'plan'); await p.waitForTimeout(300);
    const row = p.locator('.pday', { hasText: 'Push' });
    const over = await row.locator('.pday-wd').evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const a = r.getBoundingClientRect(); const b = el.getBoundingClientRect(); return a.top < b.top || a.bottom > b.bottom; });
    assert.equal(over, false, 'Text bleibt in der Kachel');
    return (await row.innerText()).replace(/\s+/g, ' ');
  };
  assert.match(await days(['Mi', 'Sa']), /Mo Mi Sa/);
  assert.match(await days(['So']), /4× Push Heute, Mo, Mi, Sa, So · 6 Übungen/);
  assert.match(await days(['Di', 'Do', 'Fr']), /7× Push Heute, jeden Tag · 6 Übungen/);
  await p.locator('[data-act="plan-add-day"]').click(); await p.waitForTimeout(450);
  const frei = await p.evaluate(async () => {
    const { toast } = await import('/js/ui.js'); toast('Bitte zuerst die Last eintragen.', { type: 'warn' });
    await new Promise((r) => setTimeout(r, 350));
    const t = document.querySelector('.toast').getBoundingClientRect();
    return [...document.querySelectorAll('.layer:last-child .panel-head, .layer:last-child .btn--primary')].map((x) => x.getBoundingClientRect()).every((r) => r.bottom <= t.top || r.top >= t.bottom);
  });
  assert.equal(frei, true);
});

check('Plan: schon gemachtes Training verlegt gilt ab nächster Woche, „Heute“ steht nur, wo heute wirklich trainiert wird', async (p) => {
  await openDemo(p); await toTab(p, 'plan');
  const today = () => p.locator('.pday.is-today').allInnerTexts().then((x) => x.map((t) => t.replace(/\s+/g, ' ')).join('|'));
  assert.match(await today(), /^Mo Push Heute/);
  // Push ist heute schon gemacht und zieht auf Mittwoch um: Diese Woche ändert sich nichts mehr
  await p.evaluate(async () => {
    const { S, Idx } = await import('/js/state.js'); const { todayIso } = await import('/js/utils.js');
    const sp = S.splits.find((x) => /Push/.test(x.name)); const old = S.sessions.find((x) => x.splitId === sp.id);
    S.sessions.unshift({ ...old, id: 'heute-push', date: todayIso() }); Idx.touch();
  });
  await p.locator('.pday', { hasText: 'Push' }).click(); await p.waitForTimeout(300);
  await p.click('[data-act="plan-day-menu"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="edit"]').click(); await p.waitForTimeout(400);
  await top(p).locator('.wdays-opt', { hasText: 'Mo' }).click(); await top(p).locator('.wdays-opt', { hasText: 'Mi' }).click();
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(450);
  assert.match(await p.locator('.toast').last().innerText(), /gilt ab nächster Woche/);
  const plan = await p.evaluate(async () => { const m = await import('/js/training-logic.js'); const u = await import('/js/utils.js'); const mo = u.mondayOf(u.todayIso()); return [0, 2, 7, 9].map((n) => { const x = m.plannedSplitOn(u.addDays(mo, n)); return x ? x.name.split(' ').pop() : '-'; }).join(' '); });
  assert.equal(plan, 'Push - - Push');
});

check('Plan: Die Woche leuchtet, soweit sie geschafft ist; geplante Sätze bleiben dunkel', async (p) => {
  await openDemo(p); await toTab(p, 'plan');
  const push = p.locator('.pday', { hasText: 'Push' });
  const ring = () => push.locator('.pday-wd').evaluate((e) => parseFloat(e.style.getPropertyValue('--p')) || 0);
  assert.match((await push.innerText()).replace(/\s+/g, ' '), /13 Sätze/);
  assert.equal(await p.locator('.pday.has-done').count(), 0, 'geplant heißt noch nicht geschafft');
  await toTab(p, 'workout'); for (let i = 0; i < 2; i++) { await p.locator('.set:not(.is-done) [data-act="set-toggle"]').first().click(); await p.waitForTimeout(250); }   // erst Aufwärmen, dann ein Arbeitssatz
  await toTab(p, 'plan');
  assert.ok(Math.abs(await ring() - 1 / 13) < 0.001, 'der Ring zeigt den abgehakten Satz');
  assert.match(await push.innerText(), /1 von 13 Sätzen geschafft/);
  assert.equal(await p.locator('.pday.has-done').count(), 1, 'nur beim Tag, an dem trainiert wurde');
});

check('Plan: Woche, Tag bearbeiten, Wochentag wechselt den Besitzer, Übungen hinzufügen, Sätze, Reihenfolge, Zurück', async (p) => {
  await open(p);
  await closeChangelog(p);
  await toTab(p, 'plan');
  const row = (t) => p.locator('.pday', { hasText: t });
  assert.ok(await p.locator('.pday').count() >= 5);
  assert.match((await p.locator('.pday').first().innerText()).replace(/\s+/g, ' '), /Mo Push .*5 Übungen/);
  assert.match(await p.locator('.cover').innerText(), /Gedeckt\s*\d\/\d/);

  // Tag öffnen, Dienstag dazu: Dienstag gehörte Pull und wechselt
  await row('Push').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.plan-item').count(), 5);
  await p.click('[data-act="plan-day-menu"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="edit"]').click(); await p.waitForTimeout(400);
  await top(p).locator('.wdays-opt', { hasText: 'Di' }).click(); await p.waitForTimeout(100);
  assert.match(await top(p).locator('[data-wd-hint]').innerText(), /Di gehört zu „Pull“ und wechselt hierher\. „Pull“ hat dann keinen festen Tag mehr\./);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(450);
  assert.match(await p.locator('#bar-sub').innerText(), /^Mo, Di/);

  // Übung im Dialog: ein Satz mehr gilt sofort; nach unten verschiebt
  const first = await p.locator('.plan-item .row-title').first().innerText();
  await p.locator('[data-act="plan-item"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-sets="1"]').click(); await p.waitForTimeout(150);
  assert.match(await p.locator('.plan-item-sets').first().innerText(), /3 Sätze/);
  await top(p).locator('[data-item="down"]').click(); await p.waitForTimeout(150);
  assert.equal(await p.locator('.plan-item .row-title').nth(1).innerText(), first);
  await top(p).locator('[data-item="remove"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.plan-item').count(), 4);
  await p.locator('.toast button').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.plan-item .row-title').nth(1).innerText(), first, 'Rückgängig setzt sie an dieselbe Stelle');

  // Ziehen: erste Übung ans Ende
  const [a, z] = [await p.locator('.drag-handle').first().boundingBox(), await p.locator('.drag-handle').last().boundingBox()];
  const head = await p.locator('.plan-item .row-title').first().innerText();
  await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 20, a.y + 80, { steps: 4 }); await p.mouse.move(a.x + 20, z.y + 40, { steps: 6 }); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.plan-item .row-title').last().innerText(), head);

  // Hinzufügen: Suche ohne Treffer bietet den getippten Namen an
  await p.click('[data-act="plan-add-item"]'); await p.waitForTimeout(400);
  await top(p).locator('#pick-search').fill('Butterfly'); await p.waitForTimeout(150);
  const suche = top(p).locator('#pick-search');
  await suche.fill('Rumänisches Kreuzheben mit Langhantel'); await p.waitForTimeout(150);
  assert.ok(await top(p).locator('[data-pick-create]').evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), k = b.getBoundingClientRect(); return t.left >= k.left && t.right <= k.right && t.bottom <= k.bottom; }), 'langer Name bleibt im Knopf');
  await suche.fill('Butterfly'); await p.waitForTimeout(150);
  assert.match(await top(p).locator('[data-pick-create]').innerText(), /„Butterfly“ neu anlegen/);
  await top(p).locator('[data-pick-create]').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('input[name="name"]').inputValue(), 'Butterfly');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(600);
  assert.match(await p.locator('.plan-item').last().innerText(), /Butterfly/);

  // Zurück-Taste führt zur Woche; nach Neuladen steht alles noch da, auch im alten Namensformat
  await p.goBack(); await p.waitForTimeout(300);
  assert.match((await row('Push').innerText()).replace(/\s+/g, ' '), /^Mo Di Push/);
  assert.match((await row('Pull').innerText()).replace(/\s+/g, ' '), /^– Pull/);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => window.IRONLOG.state.splits.filter((s) => /Pu(sh|ll)/.test(s.name)).map((s) => [s.name, s.items.length])), [['Mo & Di – Push', 6], ['Pull', 5]]);
});

check('Plan in zwei Fenstern: Was das andere Fenster gespeichert hat, wird nie überschrieben', async (a, ctx) => {
  await openDemo(a);
  const b = await ctx.newPage();
  await b.clock.setFixedTime(DEMO_NOW); await b.goto(a.url()); await b.waitForSelector('html.is-ready'); await b.waitForTimeout(300);
  const names = (p) => p.locator('.plan-item .row-title').allInnerTexts();
  const day = async (p) => { await toTab(p, 'plan'); await p.waitForTimeout(200); if (!await p.locator('.plan-item').count()) await p.locator('.pday', { hasText: 'Push' }).first().click(); await p.waitForTimeout(300); };
  const add = async (ex) => { await a.click('[data-act="plan-add-item"]'); await a.waitForTimeout(400); await top(a).locator('[data-pick]').filter({ hasText: ex }).first().click(); await a.waitForTimeout(500); };
  // Jeder Weg: B hat etwas offen, A fügt eine Übung hinzu, B will speichern
  const ways = {
    'Tag bearbeiten': [async () => { await b.click('[data-act="plan-day-menu"]'); await b.waitForTimeout(350); await top(b).locator('[data-value="edit"]').click(); await b.waitForTimeout(400); },
      async () => { await top(b).locator('input[name="name"]').fill('Druck'); await top(b).locator('button[type="submit"]').click(); }],
    'Ein Satz mehr': [() => b.locator('[data-act="plan-item"]').first().click(), () => top(b).locator('[data-sets="1"]').click()],
    'Nach unten': [() => b.locator('[data-act="plan-item"]').first().click(), () => top(b).locator('[data-item="down"]').click()],
    'Tag verschieben': [() => b.click('[data-act="plan-day-menu"]'), () => top(b).locator('[data-value="down"]').click()]
  };
  const extra = ['Latzug', 'Beinpresse', 'Beinstrecker', 'Beinbeuger'];
  let k = 0;
  for (const [way, [open1, save]] of Object.entries(ways)) {
    await day(a); await day(b);
    const before = await names(b);
    await open1(); await b.waitForTimeout(400);
    await add(extra[k++]);
    const now = await names(a);
    assert.equal(now.length, before.length + 1, way);
    await save(); await b.waitForTimeout(500);
    assert.match(await top(b).innerText(), /In einem anderen Fenster geändert/, way);
    if (process.env.BILD) await b.screenshot({ path: process.env.BILD });
    await Promise.all([b.waitForEvent('load'), top(b).locator('[data-confirm="yes"]').click()]);
    await b.waitForSelector('html.is-ready'); await b.waitForTimeout(400);
    await day(b);
    assert.deepEqual(await names(b), now, `${way}: Übung aus dem anderen Fenster ist noch da`);
    await a.reload(); await a.waitForSelector('html.is-ready'); await a.waitForTimeout(300);
  }
  // Dasselbe bei der Einheit eines Geräts mitten im Training
  await toTab(b, 'workout'); await b.waitForTimeout(300);
  const unit = b.locator('[data-act="toggle-unit"]').first();
  await unit.click(); await b.waitForTimeout(400);
  await a.evaluate(async () => { const { S } = await import('/js/state.js'); const { updateMachine } = await import('/js/plan-logic.js'); updateMachine(S.machines[0].id, { setupNote: 'Sitz 9' }); });
  await a.waitForTimeout(300);
  await top(b).locator('[data-value]:not(.is-selected)').first().click(); await b.waitForTimeout(500);
  assert.match(await top(b).innerText(), /In einem anderen Fenster geändert/, 'Einheit');
  await Promise.all([b.waitForEvent('load'), top(b).locator('[data-confirm="yes"]').click()]);
  await b.waitForSelector('html.is-ready'); await b.waitForTimeout(400); await day(b);

  // Nach dem Neuladen speichert B wieder ganz normal
  await b.locator('[data-act="plan-item"]').first().click(); await b.waitForTimeout(400);
  const sets = await top(b).locator('.stepper-out b').innerText();
  await top(b).locator('[data-sets="1"]').click(); await b.waitForTimeout(300);
  assert.equal(Number(await top(b).locator('.stepper-out b').innerText()), Number(sets) + 1);
});

check('Ernährung und Körper in zwei Fenstern: Es wird nur geschrieben, was hier geändert wurde', async (a, ctx) => {
  await openDemo(a);
  const b = await ctx.newPage();
  await b.clock.setFixedTime(DEMO_NOW); await b.goto(a.url()); await b.waitForSelector('html.is-ready'); await b.waitForTimeout(300);
  const store = (p, fn, arg) => p.evaluate(`(async (arg) => { const { Nutri } = await import('/js/nutrition-store.js'); return (${fn})(Nutri, arg); })(${JSON.stringify(arg ?? null)})`);
  // Fenster B hat einen Dialog offen und kennt deshalb nur den alten Stand, A ändert dazwischen, dann speichert B
  await toTab(b, 'nutrition'); await openQuick(b); await b.waitForTimeout(350);
  const seen = await store(b, `(N) => ({ w: N.weights.find((x) => x.date === '2026-12-14'), e: N.log.find((x) => /Lachs/.test(x.name) && x.date === '2026-12-14'), f: N.foods.find((x) => /Skyr/.test(x.name)), g: N.goalRecord('2026-12-14') })`);
  await store(a, `(N, s) => {
    N.saveWeight({ ...s.w, m: { ...(s.w.m || {}), waist_r: 84.2 } });
    N.saveEntries([{ ...s.e, grams: 300 }]);
    N.saveFood({ ...s.f, portions: [...(s.f.portions || []), { label: 'Becher groß', grams: 450 }] });
    N.setGoal({ ...s.g, fiber: 41 });
  }`, seen);
  await store(b, `(N, s) => {
    N.saveWeight({ ...s.w, kg: 80.5 });
    N.saveEntries([{ ...s.e, time: '13:15' }]);
    N.saveFood({ ...s.f, per100: { ...s.f.per100, kcal: 65 } });
    N.setGoal({ ...s.g, protein: 181 });
  }`, seen);
  await b.waitForTimeout(400); await b.reload(); await b.waitForSelector('html.is-ready');
  const now = await store(b, `(N, s) => ({ w: N.weights.find((x) => x.date === s.w.date), e: N.log.find((x) => x.id === s.e.id), f: N.food(s.f.id), g: N.goalRecord('2026-12-14') })`, seen);
  assert.equal(now.w.kg, 80.5); assert.equal(now.w.m.waist_r, 84.2, 'Taille aus dem anderen Fenster bleibt');
  assert.equal(now.e.time, '13:15'); assert.equal(now.e.grams, 300, 'Menge aus dem anderen Fenster bleibt');
  assert.equal(now.f.per100.kcal, 65); assert.ok(now.f.portions.some((x) => x.label === 'Becher groß'), 'Portion bleibt');
  assert.equal(now.g.protein, 181); assert.equal(now.g.fiber, 41, 'Ballaststoff-Ziel bleibt');
  // Ein Fenster: Leeren und Ändern wirken wie immer
  await store(b, `(N, s) => { const w = { ...N.weights.find((x) => x.date === s.w.date) }; delete w.kg; N.saveWeight(w); }`, seen);
  await b.waitForTimeout(300); await b.reload(); await b.waitForSelector('html.is-ready');
  const w2 = await store(b, `(N, s) => N.weights.find((x) => x.date === s.w.date)`, seen);
  assert.ok(!w2.kg); assert.equal(w2.m.waist_r, 84.2);
});

check('Schnell eintragen und Text aus Versehen geschlossen: „Weiter eintragen“ holt alles zurück', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  await openQuick(p); await p.waitForTimeout(350);
  await top(p).locator('[data-n-input="name"]').fill('Döner'); await top(p).locator('[data-k="protein"]').fill('38');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  assert.match(await p.locator('.toast').innerText(), /Nicht gespeichert/);
  await p.locator('.toast button').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('[data-n-input="name"]').inputValue(), 'Döner');
  assert.equal(await top(p).locator('[data-k="protein"]').inputValue(), '38');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(500);
  assert.match(await p.locator('.toast').innerText(), /Döner · 152 kcal aus den Makros eingetragen/);
  // Import ohne Kalorien: Auch nach „Weiter eintragen“ rechnen sie mit
  await p.locator('.toast button').click(); await p.waitForTimeout(400);
  await p.evaluate(async () => { const { openSharedText } = await import('/js/view-nutrition-sheets.js'); openSharedText('Bowl: 50 g KH, 35 g Eiweiß, 10 g Fett'); });
  await p.waitForTimeout(400); assert.equal(await top(p).locator('[data-k="kcal"]').inputValue(), '430');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.locator('.toast button').click(); await p.waitForTimeout(400);
  await top(p).locator('[data-k="fat"]').fill('40');
  assert.equal(await top(p).locator('[data-k="kcal"]').inputValue(), '700');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(500);
  // Leer geschlossen: keine Meldung
  await p.locator('.toast button').click(); await p.waitForTimeout(400);
  await openQuick(p); await p.waitForTimeout(350); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.toast', { hasText: 'Nicht gespeichert' }).count(), 0);
});

check('Training über Mitternacht: Name und Datum bleiben im Kopf ganz lesbar', async (p) => {
  await openDemo(p);
  const at = (iso) => p.clock.setFixedTime(new Date(iso));
  await at('2026-12-14T23:05:00+01:00'); await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'workout');
  const tick = () => p.locator('#view-workout [data-act="set-toggle"][aria-pressed="false"]').first().click();
  await tick(); await at('2026-12-14T23:50:00+01:00'); await tick();
  await at('2026-12-15T00:20:00+01:00'); await p.waitForTimeout(1200); await tick(); await p.waitForTimeout(400);
  await p.evaluate(() => scrollTo(0, 0));
  assert.match(await p.locator('#appbar').innerText(), /Heute/);
  for (const width of [320, 360, 390, 412, 440]) {
    await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(250);
    const cut = await p.evaluate(() => [...document.querySelectorAll('.bar-pick span, .bar-day')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => `${e.className} ${e.scrollWidth}/${e.clientWidth}`));
    assert.deepEqual(cut, [], `${width}px`);
    assert.match((await p.locator('.bar-day').innerText()).replace(/\s+/g, ' '), /14\. Dez/, `${width}px`);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-${width}.png`, clip: { x: 0, y: 0, width, height: 200 } });
  }
});

check('Alte Einheit ändern: Name und „geändert“ bleiben im Kopf ganz lesbar, auch mit offenem Satz', async (p) => {
  await openDemo(p);
  await toTab(p, 'workout');
  // Der Tag mit dem längsten Kopf: abgeschlossene Einheit der letzten Woche öffnen und einen Satz ergänzen
  await p.evaluate(async () => { const { openDay } = await import('/js/training-logic.js'); const { renderView } = await import('/js/ui.js'); openDay('2026-12-08'); renderView('workout'); });
  await p.waitForTimeout(300);
  if (!await p.locator('#view-workout [data-act="add-set"]').count()) { await p.locator('#view-workout [data-act="toggle-entry"], #view-workout .entry button').first().click(); await p.waitForTimeout(300); }
  await p.locator('#view-workout [data-act="add-set"]').first().click(); await p.waitForTimeout(500);
  assert.match(await p.locator('#appbar').innerText(), /geändert[\s\S]*Heute/);
  await p.evaluate(() => scrollTo(0, 0));
  for (const width of [360, 390, 412, 440]) {
    await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(250);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-${width}.png`, clip: { x: 0, y: 0, width, height: 200 } });
    const cut = await p.evaluate(() => [...document.querySelectorAll('.bar-pick span, .bar-day')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => `${e.innerText} ${e.scrollWidth}/${e.clientWidth}`));
    assert.deepEqual(cut, [], `${width}px`);
  }
});

check('Portion wiegt jetzt anders: „1 × …“ trägt das heutige Gewicht ein, alte Einträge bleiben', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  const info = await p.evaluate(async () => {
    const { Nutri } = await import('/js/nutrition-store.js'); const { renderView } = await import('/js/ui.js');
    const f = Nutri.foods.find((x) => /Banane/.test(x.name)); const po = f.portions[0];
    const old = Nutri.log.filter((e) => e.foodId === f.id && e.portion && e.portion.label === po.label).sort((a, b) => b.createdAt - a.createdAt)[0];
    Nutri.saveFood({ ...f, per100: { ...f.per100, kcal: 100 }, portions: f.portions.map((x) => (x.id === po.id ? { ...x, grams: 80 } : x)) }); renderView('nutrition');
    return { id: f.id, label: po.label, count: old.portion.count, grams: old.grams, old: old.id };
  });
  const now = Math.round(80 * info.count * 10) / 10;
  assert.notEqual(now, info.grams);
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(400);
  await top(p).locator('input[type="search"], input').first().fill('Banane'); await p.waitForTimeout(300);
  const row = top(p).locator('.pick-row', { hasText: 'Banane' }).first();
  assert.ok((await row.innerText()).replace(/\s+/g, ' ').includes(`${now} g`.replace('.', ',')), await row.innerText());
  await row.locator('[data-n="log"]').click(); await p.waitForTimeout(500);
  const got = await p.evaluate(async (i) => { const { Nutri } = await import('/js/nutrition-store.js'); const l = Nutri.log.filter((e) => e.foodId === i.id).sort((a, b) => b.createdAt - a.createdAt); return { neu: l[0], alt: Nutri.log.find((e) => e.id === i.old) }; }, info);
  assert.equal(got.neu.grams, now); assert.equal(got.neu.per100.kcal, 100);
  assert.equal(got.alt.grams, info.grams, 'alter Eintrag unverändert');
  // Alten Eintrag öffnen: seine Portion wiegt, was sie damals wog
  await p.evaluate(async (i) => { const { Nutri } = await import('/js/nutrition-store.js'); const { openAmountSheet } = await import('/js/view-nutrition-sheets.js'); const e = Nutri.log.find((x) => x.id === i.old); openAmountSheet({ entry: e, food: Nutri.food(e.foodId) }); }, info);
  await p.waitForTimeout(400); await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  const same = await p.evaluate(async (i) => { const { Nutri } = await import('/js/nutrition-store.js'); return Nutri.log.find((e) => e.id === i.old); }, info);
  assert.equal(same.grams, info.grams); assert.equal(same.portion.count, info.count);
});

check('Ernährung: Der Wochentag im Kopf ist bei jeder Breite ganz lesbar', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  for (let back = 2; back <= 7; back++) {
    await p.evaluate(async (n) => { const { setNutriDate } = await import('/js/view-nutrition.js'); setNutriDate(`2026-12-${String(14 - n).padStart(2, '0')}`); }, back);
    for (const width of [320, 360, 390, 412]) {
      await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(80);
      const t = await p.evaluate(() => { const e = document.querySelector('.appbar-title'); return { text: e.innerText, cut: e.scrollWidth - e.clientWidth, px: parseFloat(getComputedStyle(e.firstElementChild).fontSize) }; });
      assert.ok(t.cut <= 0, `${t.text} bei ${width}px: ${t.cut} px abgeschnitten`);
      assert.ok(t.px >= 17, `${t.text} bei ${width}px: ${t.px}`);
      if (process.env.BILD && t.text === 'Donnerstag') await p.screenshot({ path: `${process.env.BILD}-${width}.png`, clip: { x: 0, y: 0, width, height: 200 } });
    }
  }
});

check('Übungsliste: Die Suche findet auch die Muskelgruppe, die Lebensmittelsuche auch „3 el“ ohne solche Portion', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan'); await p.click('[data-act="open-library"], [data-act="plan-library"], .row:has-text("Übungen und Geräte")'); await p.waitForTimeout(300);
  await p.fill('#lib-search', 'Beine'); await p.waitForTimeout(200);
  assert.ok(await p.locator('[data-find]:visible').count() >= 4);
  assert.ok(await p.locator('[data-lib-none]').isHidden());
  // Beim Hinzufügen und Tauschen gilt dieselbe Suche
  await p.fill('#lib-search', 'trizeps'); await p.waitForTimeout(150);
  const inList = await p.locator('[data-find]:visible').count();
  await p.evaluate(async () => { const { pickExercise } = await import('/js/dialogs.js'); pickExercise({ title: 'Test' }); }); await p.waitForTimeout(400);
  await p.fill('#pick-search', 'trizeps'); await p.waitForTimeout(150);
  assert.equal(await top(p).locator('[data-pick]:visible').count(), inList);
  await p.fill('#pick-search', 'gym80 schulter'); await p.waitForTimeout(150);
  assert.ok(await top(p).locator('[data-pick]:visible').count() >= 1);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(300);
  await toTab(p, 'nutrition'); await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(400);
  await top(p).locator('input[type="search"], input').first().fill('haferflocken 3 el'); await p.waitForTimeout(300);
  assert.ok(await top(p).locator('.pick-row', { hasText: 'Haferflocken' }).count() >= 1);
  // Eine Menge, die es hier nicht gibt, wird nicht geraten: kein „+“ mit der letzten oder einer anderen Portion
  for (const q of ['haferflocken 3 el', 'haferflocken 3el', 'mandeln 2 el']) {
    await top(p).locator('input[type="search"], input').first().fill(q); await p.waitForTimeout(300);
    assert.ok(await top(p).locator('.pick-row').count() >= 1, q);
    assert.equal(await top(p).locator('.pick-row [data-n="log"]').count(), 0, q);
  }
});

check('Ziel ausrechnen ohne Gewicht, Größe und Geschlecht: alles in einem Fenster, dann gleich das Ergebnis', async (p) => {
  await open(p);
  await p.evaluate(async () => { const { openGoalPlan } = await import('/js/goal-plan.js'); openGoalPlan(); }); await p.waitForTimeout(400);
  const sheet = top(p);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-angaben.png` });
  await sheet.locator('button[type=submit]').click(); await p.waitForTimeout(150);
  assert.match(await sheet.locator('.form-error').innerText(), /Gewicht/);
  await sheet.locator('#gb-kg').fill('82,5'); await sheet.locator('#gb-cm').fill('183'); await sheet.locator('#gb-sex').selectOption('m');
  await sheet.locator('button[type=submit]').click(); await p.waitForTimeout(600);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-ergebnis.png` });
  assert.match(await top(p).innerText(), /Du verbrauchst am Tag etwa/);
  const got = await p.evaluate(async () => { const { Nutri } = await import('/js/nutrition-store.js'); return { w: Nutri.weights.map((x) => x.kg), p: Nutri.profile }; });
  assert.deepEqual(got.w, [82.5]); assert.equal(got.p.heightCm, 183); assert.equal(got.p.sex, 'm');
});

check('Hauptknöpfe sind ohne Scrollen da, und der letzte Eintrag jeder Seite kommt über die Tab-Leiste', async (p) => {
  await openDemo(p);
  const frei = async (wo, knopf) => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);
    const h = knopf ? await p.locator(knopf).boundingBox() : { y: 1, height: 1 }; const bar = await p.locator('.tabbar').boundingBox();
    assert.ok(h && h.y > 0 && h.y + h.height <= bar.y, `${wo}: Hauptknopf endet bei ${h && Math.round(h.y + h.height)}, die Tab-Leiste beginnt bei ${Math.round(bar.y)}`);
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(350);
    const m = await p.evaluate(() => {
      const last = [...document.querySelector('.view:not([hidden])').children].filter((el) => el.offsetHeight).pop();
      return { ende: last.getBoundingClientRect().bottom, knopf: document.querySelector('.tabbar').getBoundingClientRect().top };
    });
    assert.ok(m.ende <= m.knopf + 1, `${wo}: letzter Eintrag endet bei ${Math.round(m.ende)}, die Tab-Leiste beginnt bei ${Math.round(m.knopf)}`);
  };
  for (const size of [{ width: 412, height: 891 }, { width: 360, height: 780 }]) {
    await p.setViewportSize(size);
    await p.click('.tabbar [data-tab="nutrition"]'); await p.waitForTimeout(300); await frei('Ernährung', '[data-act="nutri-add"]');
    await p.click('.tabbar [data-tab="body"]'); await p.waitForTimeout(300); await frei('Körper', '[data-act="body-checkin"]');
    await p.click('.tabbar [data-tab="plan"]'); await p.waitForTimeout(300);
    await p.locator('#view-plan .row', { hasText: 'Schultern & Arme' }).first().click(); await p.waitForTimeout(350); await frei('Plan-Tag');
    await p.goBack(); await p.waitForTimeout(300);
    await p.click('[data-act="plan-library"]'); await p.waitForTimeout(350); await frei('Übungen und Geräte', '[data-act="lib-add-ex"]');
    await p.goBack(); await p.waitForTimeout(300);
  }
});

check('Tagesliste: Mahlzeiten folgen direkt auf Knöpfe und Dailys, beim Lesen verdeckt nichts die Einträge', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  assert.equal(await p.locator('#view-nutrition', { hasText: 'Gewohnt' }).count(), 0);
  assert.ok(await p.evaluate(() => document.querySelector('.meals').previousElementSibling.matches('.dailies, .acts--food')), 'nichts dazwischen');
  const h0 = await p.evaluate(() => document.documentElement.scrollHeight);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-oben.png` });
  await p.evaluate(() => window.scrollTo(0, 200)); await p.waitForTimeout(500);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-lesen.png` });
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('#view-nutrition *')].every((el) => getComputedStyle(el).position !== 'fixed')), 'nichts schwebt über den Einträgen');
  assert.equal(await p.evaluate(() => document.documentElement.scrollHeight), h0, 'die Seite springt nicht');
  assert.ok(await p.locator('[data-act="nutri-add"]').isVisible());
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
  // Kurzer Tag: Unten etwas ändern. Der letzte Eintrag kommt trotzdem ganz hervor
  await p.evaluate(async () => { const { Nutri } = await import('/js/nutrition-store.js'); const { renderView } = await import('/js/ui.js'); const { todayIso } = await import('/js/utils.js'); Nutri.deleteEntries(Nutri.entriesOn(todayIso()).slice(3).map((e) => e.id)); renderView('nutrition'); });
  for (let i = 0; i < 2; i++) {
    await p.evaluate(() => window.scrollTo(0, 9999)); await p.waitForTimeout(500);
    await p.evaluate(async () => { const { renderView } = await import('/js/ui.js'); renderView('nutrition'); }); await p.waitForTimeout(400);
    await p.evaluate(() => window.scrollTo(0, 9999)); await p.waitForTimeout(500);
    const gap = await p.evaluate(() => { const rows = document.querySelectorAll('#view-nutrition [data-act="nutri-entry"]'); const last = rows[rows.length - 1].getBoundingClientRect().bottom; return document.querySelector('.tabbar').getBoundingClientRect().top - last; });
    assert.ok(gap >= 0, `letzter Eintrag ${gap} px über der Leiste`);
  }
});

check('Vom Vortag übernehmen: der Knopf ist auch bei vielen Einträgen ohne Scrollen da', async (p) => {
  await openDemo(p);
  await p.setViewportSize({ width: 360, height: 640 });
  await toTab(p, 'nutrition');
  await p.locator('[data-act="nutri-more"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="copy"]').click(); await p.waitForTimeout(600);
  assert.ok(await top(p).locator('[data-n="toggle"]').count() >= 4);
  const box = await top(p).locator('[data-n="apply"]').boundingBox();
  assert.ok(box.y + box.height <= 640, `Knopf endet bei ${Math.round(box.y + box.height)}`);
  if (process.env.BILD) await p.screenshot({ path: process.env.BILD });
});

check('Gewicht nach langer Pause: die Achse zeigt verschiedene, runde Werte', async (p) => {
  await openDemo(p);
  await putMeta(p, [['bodyWeights', [['2026-08-10', 80.6], ['2026-08-14', 80.2], ['2026-08-18', 80.5], ['2026-08-22', 80.1], ['2026-08-26', 80.4], ['2026-08-30', 80.3], ['2026-12-14', 80.4]].map(([date, kg], i) => ({ id: `p${i}`, date, kg }))]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'body'); await p.waitForTimeout(400);
  const ticks = await p.evaluate(() => [...document.querySelectorAll('#weight-chart svg text[text-anchor="end"]')].map((t) => t.textContent).filter((t) => /^\d+(,\d+)?$/.test(t)).map((t) => Number(t.replace(',', '.'))));
  assert.ok(ticks.length >= 3 && new Set(ticks).size === ticks.length, ticks.join(' · '));
  assert.ok(Math.max(...ticks) - Math.min(...ticks) >= 2, ticks.join(' · '));
  if (process.env.BILD) await p.screenshot({ path: process.env.BILD });
});

check('Übungen und Geräte: suchen, Übung öffnen, Gerät anlegen, Verlauf und zurück, löschen', async (p) => {
  await openDemo(p);
  await toTab(p, 'plan');
  await p.click('[data-act="plan-library"]'); await p.waitForTimeout(300);
  await p.fill('#lib-search', 'kabelturm'); await p.waitForTimeout(150);
  const hits = await p.locator('[data-lib-group] .row:visible').count();
  assert.ok(hits >= 2 && hits < 10, `Suche findet auch Geräte (${hits})`);
  await p.fill('#lib-search', 'brustpr'); await p.waitForTimeout(150);
  await p.locator('[data-lib-group] .row:visible').first().click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('#bar-title').innerText(), 'Brustpresse');
  await p.click('[data-act="lib-add-machine"]'); await p.waitForTimeout(400);
  await top(p).locator('input[name="name"]').fill('Hotel-Gym'); await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('[data-act="lib-machine"]', { hasText: 'Hotel-Gym' }).count(), 1);
  await p.click('[data-act="lib-history"]'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'stats');
  await p.goBack(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'plan', 'zurück zur Übung');
  assert.equal(await p.locator('#bar-title').innerText(), 'Brustpresse');
  await p.click('[data-act="lib-delete-ex"]'); await p.waitForTimeout(400);
  await top(p).locator('[data-confirm="yes"]').click(); await p.waitForTimeout(500);
  assert.match(await p.locator('#bar-title').innerText(), /Übungen und Geräte/);
});

check('Einstellungen: Punkt am Plan erinnert ans Backup, Löschen fragt nach, Demo-Trainings an und aus', async (p) => {
  await openDemo(p);
  assert.equal(await p.locator('.tab.has-note').count(), 0, 'frisches Backup: kein Punkt');
  await p.evaluate(() => { window.IRONLOG.state.lastBackupAt = Date.now() - 40 * 864e5; });
  await toTab(p, 'plan');
  assert.equal(await p.locator('.tab.has-note').getAttribute('data-tab'), 'plan');
  await p.locator('#view-plan [data-act="open-data"]').click(); await p.waitForTimeout(300);
  assert.match(await p.locator('#sec-backup').innerText(), /Zuletzt gesichert vor/);
  const count = () => p.evaluate(() => window.IRONLOG.state.sessions.length);
  const before = await count();
  await p.click('[data-act="demo-toggle"]'); await p.waitForTimeout(400);
  await top(p).locator('.btn--primary').click(); await p.waitForTimeout(500);
  assert.ok(await count() > before);
  await p.click('[data-act="demo-toggle"]'); await p.waitForTimeout(500);
  assert.equal(await count(), before, 'eigene Trainings bleiben');
  await p.click('[data-act="delete-menu"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="clear-sessions"]').click(); await p.waitForTimeout(400);
  await top(p).locator('[data-choice="delete"]').click(); await p.waitForTimeout(500);
  assert.equal(await count(), 0);
  assert.ok(await p.evaluate(() => window.IRONLOG.state.splits.length) > 3, 'der Plan bleibt');
});

/** Ernährung › ⋯ › Menüpunkt */
const foodMenu = async (p, value) => {
  await p.click('[data-act="nutri-more"]'); await p.waitForTimeout(300);
  await top(p).locator(`[data-value="${value}"]`).click(); await p.waitForTimeout(350);
};

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

check('iPhone: kein Eingabefeld unter 16 px (sonst zoomt Safari beim Antippen)', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['nutriFoods', [{ id: 'f1', name: 'Skyr', per100: { kcal: 60, protein: 11 }, portions: [{ id: 'p1', label: 'Becher', grams: 450 }] }]],
    ['nutriLog', [{ id: 'n1', date: '2026-11-20', time: '12:00', name: 'Reis', grams: 100, per100: { kcal: 350 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  const small = () => p.evaluate(() => [...document.querySelectorAll('input, select, textarea')]
    .filter((el) => !['checkbox', 'radio', 'file', 'range', 'hidden', 'button', 'submit'].includes(el.type) && el.getClientRects().length)
    .map((el) => [parseFloat(getComputedStyle(el).fontSize), el.className || el.name || el.type])
    .filter(([px]) => px < 16).map(([px, name]) => `${name}: ${px}px`));
  const seen = [];
  const collect = async (where) => { for (const s of await small()) seen.push(`${where} → ${s}`); };
  const closeTop = async () => { await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(250); };
  for (const tab of TABS) { await toTab(p, tab, 200); await collect(tab); }
  await openData(p); await collect('Einstellungen');
  // Körper: Profil-Felder und Check-in
  await toTab(p, 'body');
  await p.locator('[data-act="body-info"]').click(); await p.waitForTimeout(300); await collect('Körper › Profil'); await closeTop();
  await p.locator('[data-act="body-checkin"]').first().click(); await p.waitForTimeout(300);
  await collect('Check-in');
  await closeTop();
  // Ernährung: Eintragen (Suche), Schnell-Eintrag, Ziele
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(200);
  await p.locator('[data-act="nutri-add"]').first().click(); await p.waitForTimeout(300);
  await collect('Eintragen');
  await top(p).locator('[data-n="pick"]', { hasText: 'Skyr' }).first().click(); await p.waitForTimeout(300);
  await collect('Menge');
  await closeTop();
  if (await p.locator('#sheet-root .layer.is-open').count()) await closeTop();
  await p.click('[data-act="nutri-page"][data-v="overview"]'); await p.waitForTimeout(200);
  await p.click('[data-act="nutri-range"][data-v="custom"]'); await p.waitForTimeout(200); await collect('Ernährung › Verlauf');
  await p.click('[data-act="nutri-page"][data-v="track"]'); await p.waitForTimeout(200);
  await foodMenu(p, 'goals'); await collect('Ernährung › Ziele');
  // Training: Geräteauswahl und Satzfelder
  await p.click('.tab[data-tab="workout"]'); await p.waitForTimeout(200);
  const entry = p.locator('[data-act="toggle-entry"]').first();
  if (await entry.count()) { await entry.click(); await p.waitForTimeout(300); await collect('Übung offen'); }
  assert.deepEqual(seen, []);
});

check('iPhone im Safari-Tab: Hinweis auf 7-Tage-Löschung, lässt sich wegklicken und bleibt weg', async (p) => {
  await open(p);
  // Der Hinweis erscheint erst, wenn es etwas zu verlieren gibt
  await putMeta(p, [['seenChangelogV2', true], ['nutriLog', [{ id: 'n1', date: '2026-11-20', time: '12:00', name: 'Testgericht', grams: 100, quick: true, per100: { kcal: 500, protein: 30, carbs: 50, fat: 20, fiber: 5 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  const hint = p.locator('.ios-hint');
  assert.equal(await hint.count(), 1, 'Hinweis erscheint');
  assert.match(await hint.innerText(), /Home-Bildschirm/);
  // passt in die Breite: nichts ragt über den Bildschirm hinaus
  const box = await hint.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, `Hinweis innerhalb des Bildschirms (${Math.round(box.x)}–${Math.round(box.x + box.width)})`);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'kein seitliches Scrollen');
  await hint.locator('[data-act="ios-hint-dismiss"]').click(); await p.waitForTimeout(250);
  assert.equal(await p.locator('.ios-hint').count(), 0);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(500);
  assert.equal(await p.locator('.ios-hint').count(), 0, 'bleibt nach Neuladen weg');
  // Datei-Auswahl ohne Typ-Filter – iOS graut sonst .json/.csv aus der Dateien-App aus
  await openData(p);
  assert.equal(await p.locator('input[type=file][data-change="backup-file"]').getAttribute('accept'), null);
}, { userAgent: IPHONE_UA, hasTouch: true, isMobile: true });

check('Android/Desktop: kein iPhone-Hinweis, Datei-Auswahl mit Typ-Filter', async (p) => {
  await open(p);
  await closeChangelog(p);
  assert.equal(await p.locator('.ios-hint').count(), 0);
  await openData(p);
  assert.match(await p.locator('input[type=file][data-change="backup-file"]').getAttribute('accept'), /\.json/);
});

check('Offenes Sheet: Kopfleiste bleibt oben, Hintergrund scrollt nicht mit', async (p) => {
  await open(p);
  await closeChangelog(p);
  await toTab(p, 'plan');
  await p.evaluate(() => { document.body.style.minHeight = '2400px'; window.scrollTo(0, 500); }); await p.waitForTimeout(150);
  const before = await p.evaluate(() => ({ y: window.scrollY, bar: document.getElementById('appbar').getBoundingClientRect().top }));
  assert.ok(before.y > 100, 'Seite ist gescrollt');
  assert.ok(Math.abs(before.bar) < 1, `Kopfleiste klebt oben (${before.bar})`);
  // Dialog aus dem Reiter Körper öffnen, während die Seite gescrollt ist
  await toTab(p, 'body');
  await p.evaluate(() => { document.body.style.minHeight = '2400px'; window.scrollTo(0, 200); });
  await p.waitForTimeout(200);
  const y0 = await p.evaluate(() => window.scrollY);
  assert.ok(y0 >= 150, `Seite ist vor dem Öffnen gescrollt (${y0})`);
  await p.locator('[data-act="body-checkin"]').first().click(); await p.waitForTimeout(400);
  const open1 = await p.evaluate(() => ({ y: window.scrollY, bar: document.getElementById('appbar').getBoundingClientRect().top, locked: document.documentElement.classList.contains('is-locked') }));
  assert.equal(open1.locked, true);
  assert.equal(open1.y, y0, 'Scrollposition bleibt beim Öffnen');
  assert.ok(Math.abs(open1.bar) < 1, `Kopfleiste bleibt bei offenem Sheet oben (${open1.bar})`);
  await p.mouse.move(195, 120); await p.mouse.wheel(0, 400); await p.waitForTimeout(250);
  assert.equal(await p.evaluate(() => window.scrollY), y0, 'Hintergrund scrollt hinter dem Sheet nicht');
});

check('Kleines iPhone (375 × 667): nichts abgeschnitten, Tippflächen ≥ 44 pt, Hauptknopf im Sheet immer sichtbar', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['nutriFoods', [{ id: 'f1', name: 'Skyr', per100: { kcal: 60, protein: 11 } }]], ['bodyWeights', [{ id: 'w1', date: '2026-11-20', kg: 98.9 }]]]);
  await seedLastWeek(p);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  const cut = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent.trim()), sel);
  /** Echte Tippfläche (inkl. vergrößernder ::after-Flächen): Wie weit reicht der Treffer um die Mitte? */
  const hitSize = (sel) => p.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!el) throw new Error(`nicht gefunden: ${s}`); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const hit = (x, y) => { const t = document.elementFromPoint(x, y); return Boolean(t && (t === el || el.contains(t))); };
    const ext = (dx, dy) => { let i = 0; while (i < 24 && hit(cx + dx * (i + 1), cy + dy * (i + 1))) i++; return i; };
    return [ext(-1, 0) + ext(1, 0) + 1, ext(0, -1) + ext(0, 1) + 1]; }, sel);
  const atLeast44 = async (sel, what) => { const [w, h] = await hitSize(sel); assert.ok(w >= 44 && h >= 44, `${what}: Tippfläche ${w} × ${h}`); };

  // Fortschritt: Kalendertage und Zurück sind groß genug
  await openStats(p, 'sessions');
  await atLeast44('#view-stats .cal-day', 'Kalendertag');
  await atLeast44('#appbar .bar-back', 'Zurück');

  // Ernährung › Eintragen: alle vier Werkzeuge lesbar
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(200);
  await p.locator('[data-act="nutri-add"]').first().click(); await p.waitForTimeout(350);
  assert.ok(await top(p).locator('.pick-tool span').count() >= 3, 'Werkzeugleiste vorhanden');
  assert.deepEqual(await cut('#sheet-root .layer.is-open .pick-tool span'), [], 'Werkzeugleiste ohne „…“');
  // Menge: Chips groß genug, „Eintragen“ sichtbar
  await top(p).locator('[data-n="pick"]', { hasText: 'Skyr' }).first().click(); await p.waitForTimeout(400);
  await atLeast44('#sheet-root .layer.is-open [data-n="grams-chip"]', 'Mengen-Chip');
  const visible = () => p.evaluate(() => { const L = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop(); const b = L.querySelector('form button[type="submit"]'); const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { bottom: Math.round(r.bottom), ih: innerHeight, onTop: t === b || b.contains(t) }; });
  let v = await visible();
  assert.ok(v.bottom <= v.ih && v.onTop, `„Eintragen“ sichtbar und antippbar (${v.bottom} von ${v.ih})`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // Check-in mit allen Maßen ist länger als der Bildschirm – der Knopf haftet unten, die Fehlermeldung steht direkt darüber
  await toTab(p, 'body');
  await p.locator('[data-act="body-checkin"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-n="measures"]').click(); await p.waitForTimeout(300);
  const scroll = await p.evaluate(() => { const b = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop().querySelector('.panel-body'); return b.scrollHeight - b.clientHeight; });
  assert.ok(scroll > 100, `Formular ist länger als der Bildschirm (${scroll})`);
  v = await visible();
  assert.ok(v.bottom <= v.ih && v.onTop, `„Speichern“ ohne Scrollen sichtbar (${v.bottom} von ${v.ih})`);
  await top(p).locator('form > button[type="submit"]').click(); await p.waitForTimeout(250);
  const err = await p.evaluate(() => { const L = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop(); const e = L.querySelector('.form-error'); const b = L.querySelector('form button[type="submit"]'); const r = e.getBoundingClientRect(); return { hidden: e.hidden, top: r.top, bottom: r.bottom, btnTop: b.getBoundingClientRect().top, bodyTop: L.querySelector('.panel-body').getBoundingClientRect().top }; });
  assert.equal(err.hidden, false);
  assert.ok(err.top >= err.bodyTop && err.bottom <= err.btnTop + 1, `Fehlermeldung sichtbar über dem Knopf (${Math.round(err.top)}–${Math.round(err.bottom)}, Knopf ab ${Math.round(err.btnTop)})`);
  // am Ende der Liste liegt der Knopf an seinem normalen Platz und verdeckt nichts
  await p.evaluate(() => { const b = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop().querySelector('.panel-body'); b.scrollTop = b.scrollHeight; }); await p.waitForTimeout(150);
  const last = await p.evaluate(() => { const L = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop(); const inputs = [...L.querySelectorAll('input')].filter((i) => i.getClientRects().length); const r = inputs[inputs.length - 1].getBoundingClientRect(); return { inputBottom: r.bottom, btnTop: L.querySelector('form button[type="submit"]').getBoundingClientRect().top }; });
  assert.ok(last.inputBottom <= last.btnTop, 'letztes Feld liegt über dem Knopf');
}, { viewport: { width: 375, height: 667 }, hasTouch: true });

check('Speicher defekt: Der Fehler steht auch nach „Abgeschlossen“ da', async (p, ctx, errors) => {
  await p.clock.setFixedTime(DEMO_NOW);
  await open(p);
  await putDemo(p);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.evaluate(async () => { const { Storage } = await import('./js/storage.js'); Storage._tx = async () => { throw new Error('kaputt'); }; });
  await p.evaluate(async () => { const { Storage } = await import('./js/storage.js'); Storage.onWriteError(new Error('erster')); });
  assert.match(await p.locator('#toast-root').innerText(), /Speichern fehlgeschlagen/);
  await p.evaluate(async () => { const { toast } = await import('./js/ui.js'); const { Storage } = await import('./js/storage.js'); toast('Abgeschlossen', { type: 'success' }); await Storage.bg(Storage.setMeta('x', 1)); });
  assert.match(await p.locator('#toast-root').innerText(), /Speichern fehlgeschlagen/);
  assert.ok(errors.length && errors.every((e) => /kaputt/.test(e)), 'nur der absichtliche Speicherfehler'); errors.length = 0;
});

check('Nachgeholte Trainings: Name bleibt in einer Zeile, Angabe steht darunter; ohne Gewicht steht der wahre Grund', async (p) => {
  await p.clock.setFixedTime(DEMO_NOW);
  await open(p);
  await putDemo(p);
  // Letzte Woche alles einen Tag später gemacht, dazu eine Übung ohne Last
  await p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('IronlogTestDB');
    r.onsuccess = () => {
      const tx = r.result.transaction('sessions', 'readwrite'); const st = tx.objectStore('sessions');
      st.getAll().onsuccess = (e) => {
        for (const s of e.target.result) {
          s.entries.forEach((x) => { if (x.exerciseId === 'ex_dips') x.sets.forEach((y) => { y.weight = 0; delete y.bwTotal; delete y.bwBase; }); });
          if (s.date >= '2026-12-07' && s.date <= '2026-12-13') s.date = new Date(Date.parse(s.date) + 864e5).toISOString().slice(0, 10);
          st.put(s);
        }
      };
      tx.oncomplete = () => ok();
    };
  }));
  await p.reload(); await p.waitForSelector('html.is-ready');
  await toTab(p, 'stats');
  await p.locator('[data-act="stats-page"][data-v="week"]').first().click(); await p.waitForTimeout(350);
  assert.match(await p.locator('#view-stats').innerText(), /nachgeholt \(Plan: /);
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(80);
    const bad = await p.locator('.list-head h2').evaluateAll((list) => list.filter((h) => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().height > 60 || h.scrollWidth > h.clientWidth + 1; }).map((h) => h.textContent));
    assert.deepEqual(bad, [], `Name zerfällt bei ${width}`);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}-${width}.png`, fullPage: true });
  }
  // Karte „Geplant“: langer Zusatz rutscht unter den Namen. Und: An einem Plan-Tag etwas anderes gemacht, das Geplante bleibt offen
  await p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('IronlogTestDB');
    r.onsuccess = () => {
      const tx = r.result.transaction('sessions', 'readwrite'); const st = tx.objectStore('sessions');
      st.getAll().onsuccess = (e) => {
        for (const s of e.target.result) {
          if (s.date === '2026-12-04') st.put({ ...s, date: '2026-12-07' });
          if (/Pull/.test(s.splitName) && s.date >= '2026-12-07') st.delete(s.id);
        }
      };
      tx.oncomplete = () => ok();
    };
  }));
  await p.reload(); await p.waitForSelector('html.is-ready');
  await openStats(p, 'week');
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(80);
    const bad = await p.locator('.plan-line b').evaluateAll((list) => list.filter((h) => { const x = document.createRange(); x.selectNodeContents(h); return x.getBoundingClientRect().height > 50; }).map((h) => h.textContent));
    assert.deepEqual(bad, [], `Geplant zerfällt bei ${width}`);
    if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}g-${width}.png`, fullPage: true });
  }
  await openStats(p, 'sessions');
  assert.match(await p.locator('.month-hint').first().innerText(), /Offen ist auch Pull vom 8\. Dez\., da hast/);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}k.png`, fullPage: true });
  await openStats(p, 'exercises');
  const dips = p.locator('#view-stats .row', { hasText: 'Dips' }).first();
  assert.match(await dips.innerText(), /ohne Gewicht/);
  await dips.click(); await p.waitForTimeout(350);
  assert.match(await p.locator('#view-stats').innerText(), /Ohne Gewicht kein Kraftvergleich/);
}, { viewport: { width: 320, height: 800 } });

check('Einmal pro Woche gewogen: Trend, Tempo und Prognose sind da', async (p) => {
  await p.clock.setFixedTime('2026-12-17T09:00:00');
  await open(p);
  const run = async (step, last) => {
    const weights = Array.from({ length: 20 }, (_, i) => ({ id: `w${i}`, date: new Date(Date.UTC(2026, 11, last - (19 - i) * step)).toISOString().slice(0, 10), kg: Math.round((89.6 - i * step * 0.06) * 10) / 10 }));
    await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', weights], ['weightGoals', { target: { kg: step === 30 ? 50 : 72, setAt: '2026-08-04', startKg: 89.6, startDate: '2026-08-04' }, milestones: [] }]]);
    await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'body'); await p.waitForTimeout(300);
    return (await p.locator('#view-body').innerText()).replace(/\s+/g, ' ');
  };
  const weekly = await run(7, 14);
  assert.match(weekly, /Trend 81,\d kg Woche −0,4/i);
  assert.match(weekly, /etwa \d+ bis \d+ (Wochen|Monate)/);
  await p.click('[data-act="weight-goals"]'); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /Trend aus 8 Check-ins der letzten acht Wochen: −0,4\d kg/);
  assert.match(await run(14, 7), /Trend 7\d,\d kg Woche −0,4/i, 'alle zwei Wochen, zuletzt vor zehn Tagen');
  const rare = await run(30, 14 - 50);
  assert.match(rare, /Trend nach der nächsten Wiegung/i);
  assert.match(rare, /Prognose nach der nächsten Wiegung/);
}, { viewport: { width: 320, height: 760 } });

check('Nur angespannt gemessen: steht dabei, mit Änderung und Verlauf', async (p) => {
  await p.clock.setFixedTime('2026-12-17T09:00:00');
  await open(p);
  const m = (i) => ({ ...(i ? { chest_t: [0, 108, 110][i] } : { chest_r: 102 }), armL_t: [38, 38.6, 39.4][i], armR_t: [38.5, 39, 39.6][i], waist_r: [88, 86.5, 85][i] });
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', ['2026-10-15', '2026-11-14', '2026-12-14'].map((date, i) => ({ id: `m${i}`, date, kg: 82, m: m(i) }))]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'body'); await p.waitForTimeout(300);
  const arm = p.locator('.mline[data-k="arm"]');
  assert.match((await arm.innerText()).replace(/\s+/g, ' '), /Oberarm angespannt L 39,4 R 39,6 \+1,3/);
  assert.match(await p.locator('#m-title').innerText(), /^Maße in cm · seit Beginn$/, 'gemischt gemessen: angespannt steht nur an der Zeile');
  assert.match((await p.locator('.mline[data-k="chest"]').innerText()).replace(/\s+/g, ' '), /Brust angespannt 110 \+2,0/, 'einmal entspannt, danach nur angespannt');
  assert.doesNotMatch(await p.locator('.mline[data-k="waist"]').innerText(), /angespannt/);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}m1.png`, fullPage: true });
  await arm.click(); await p.waitForTimeout(400);
  assert.match(await top(p).innerText(), /Angespannt, Mittel aus links und rechts, \+1,3 cm/);
  assert.equal(await top(p).locator('[data-part-chart] svg').count(), 1);
  if (process.env.BILD) await p.screenshot({ path: `${process.env.BILD}m2.png` });
  // Erst eine Seite, später beide: Die neue Seite ist keine Änderung. Je Seite nur einmal gemessen: nichts zu vergleichen
  await putMeta(p, [['bodyWeights', [
    { id: 'a', date: '2026-11-16', kg: 82, m: { armL_r: 36, thighL_r: 60, calfL_r: 38 } },
    { id: 'b', date: '2026-12-14', kg: 82, m: { armL_r: 36, armR_r: 37, thighR_r: 58, calfL_r: 38.5 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'body'); await p.waitForTimeout(300);
  const line = async (k) => (await p.locator(`.mline[data-k="${k}"]`).innerText()).replace(/\s+/g, ' ').trim();
  assert.equal(await line('arm'), 'Oberarm L 36 R 37 ±0,0');
  assert.equal(await line('thigh'), 'Oberschenkel L 60 R 58');
  assert.equal(await line('calf'), 'Unterschenkel links 38,5 +0,5');
  await p.locator('.mline[data-k="thigh"]').click(); await p.waitForTimeout(400);
  assert.match(await top(p).innerText(), /Je Seite ein Messwert/);
  // Gemeinsamer Wert und einzelne Seiten am selben Tag (alte Daten): die Seiten zählen, in Karte, Fenster und Figur
  // Bein: zuletzt nur noch angespannt und dort kleiner. Dann leuchtet an der Figur nichts, was die Liste nicht zeigt
  await putMeta(p, [['bodyWeights', [
    { id: 'a', date: '2026-10-05', kg: 82, m: { arm_r: 36, thigh_r: 60 } },
    { id: 'b', date: '2026-10-20', kg: 82, m: { thigh_r: 61 } },
    { id: 'c', date: '2026-11-16', kg: 82, m: { thigh_t: 64 } },
    { id: 'd', date: '2026-12-14', kg: 82, m: { arm_r: 36.5, armL_r: 37, armR_r: 37.4, thigh_t: 63 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'body'); await p.waitForTimeout(300);
  assert.equal(await line('arm'), 'Oberarm L 37 R 37,4 +1,2');
  assert.equal(await line('thigh'), 'Oberschenkel angespannt 63 −1,0');
  const glow = (id) => p.locator(`#fig-${id} stop[stop-opacity="1"]`).count();
  assert.deepEqual([await glow('arms') > 0, await glow('body')], [true, 0]);
  await p.locator('.mline[data-k="arm"]').click(); await p.waitForTimeout(400);
  assert.match(await top(p).innerText(), /Mittel aus links und rechts, \+1,2 cm/);
}, { viewport: { width: 360, height: 760 } });

check('Gewichtsziele: Ziel und Zwischenziel anlegen, Prognose in Kachel und Ansicht, bleibt nach Neuladen und Backup', async (p) => {
  await open(p);
  // 21 Check-ins über 40 Tage, gleichmäßig −0,07 kg/Tag (≈ −0,5 kg/Woche), Datum relativ zu heute
  const weights = await p.evaluate(() => {
    const iso = (d) => { const t = new Date(Date.now() - d * 864e5); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    const out = [];
    for (let d = 40; d >= 0; d -= 2) out.push({ id: `w${d}`, date: iso(d), kg: Math.round((92.4 - (40 - d) * 0.07) * 10) / 10 });
    return out;
  });
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', weights]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  const toBody = () => toTab(p, 'body');
  const fillKg = async (kg) => { await top(p).locator('input[name="kg"]').fill(kg); await top(p).locator('button[type=submit]').click(); await p.waitForTimeout(350); };
  await toBody();
  const tile = p.locator('[data-act="weight-goals"]');
  assert.match(await tile.innerText(), /Zielgewicht festlegen/);

  // Zielgewicht festlegen
  await tile.click(); await p.waitForTimeout(350);                          // ohne Ziel gleich das Eingabefeld
  assert.equal(await top(p).locator('input[name="kg"]').getAttribute('inputmode'), 'decimal');
  await fillKg('82');
  let sheet = await top(p).innerText();
  assert.match(sheet, /Start[\s\S]*89,6 kg[\s\S]*Ziel[\s\S]*82 kg/, 'Start = aktuelles Gewicht');
  assert.match(sheet, /Trend aus \d+ Check-ins der letzten vier Wochen: −0,49 kg\/Woche/);
  assert.match(sheet, /82 kg\s*Zielgewicht\s+noch 7,6 kg · etwa \d+ bis \d+ Wochen/, 'Prognose als Spanne');
  assert.match(sheet, /(Anfang|Mitte|Ende) \S+ 20\d\d/, 'voraussichtliches Datum');

  // Zwischenziel: außerhalb wird abgelehnt, gültiges erscheint als nächstes Ziel
  await top(p).locator('[data-n="add"]').click(); await p.waitForTimeout(350);
  await fillKg('95');
  assert.match(await top(p).locator('.form-error').innerText(), /zwischen Start \(89,6 kg\) und Ziel \(82 kg\)/);
  await fillKg('88');
  sheet = await top(p).innerText();
  assert.match(sheet, /88 kg\s+noch 1,6 kg · etwa \d+( bis \d+)? Wochen/);
  assert.equal(await top(p).locator('.wg-row').count(), 2);
  assert.equal(await top(p).locator('.wg-tick').count(), 1, 'Marke im Fortschrittsbalken');
  // Quelle unter dem Info-Symbol
  await top(p).locator('[data-n="info"]').click(); await p.waitForTimeout(200);
  assert.match(await top(p).locator('.wg-info').innerText(), /Hall u\. a\.[\s\S]*Lancet 2011/);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(300);

  // Kachel: nächstes Zwischenziel, Restabstand, ungefähre Restzeit
  let txt = (await tile.innerText()).replace(/\s+/g, ' ');
  assert.match(txt, /Nächstes Ziel 88,0 kg.*noch 1,6 kg · etwa \d+( bis \d+)? Wochen/);
  // passt auch auf ein schmales iPhone
  assert.equal(await p.evaluate(() => { const t = document.querySelector('[data-act="weight-goals"]'); return [...t.querySelectorAll('span')].every((s) => s.getBoundingClientRect().right <= t.getBoundingClientRect().right + 1); }), true, 'Kachel-Text ragt nicht hinaus');

  // bleibt nach Neuladen; eine einzelne Wiegung unter 88 kg hakt das Zwischenziel noch nicht ab, erst der Trend
  const dayAt = (off) => p.evaluate((o) => { const t = new Date(); t.setDate(t.getDate() + o); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }, off);
  const today = await dayAt(0);
  await putMeta(p, [['bodyWeights', [...weights.filter((w) => w.date !== today), { id: 'now', date: today, kg: 87.8 }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toBody();
  assert.match((await tile.innerText()).replace(/\s+/g, ' '), /88,0 kg.*sobald der Trend dort ist/, 'eine Wiegung reicht nicht');
  const lower = await Promise.all([-12, -10, -8, -6, -4, -2, 0].map(async (o, k) => ({ id: `u${k}`, date: await dayAt(o), kg: 87.8 })));
  await putMeta(p, [['bodyWeights', [...weights.filter((w) => w.date < lower[0].date), ...lower]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toBody();
  txt = (await tile.innerText()).replace(/\s+/g, ' ');
  assert.match(txt, /Ziel 82,0 kg noch 5,8 kg/, 'nächstes Ziel ist jetzt das Zielgewicht');
  await tile.click(); await p.waitForTimeout(350);
  assert.match(await top(p).locator('.wg-row.is-done').innerText(), /88 kg\s+erreicht am \d\d\.\d\d\.20\d\d/);

  // Zwischenziel bearbeiten und löschen
  await top(p).locator('.wg-row[data-n="ms"]').click(); await p.waitForTimeout(350);
  await fillKg('86');
  assert.match(await top(p).locator('.wg-row[data-n="ms"]').innerText(), /86 kg\s+noch 1,8 kg/);
  await top(p).locator('.wg-row[data-n="ms"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-form-extra="delete"]').click(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('.wg-row[data-n="ms"]').count(), 0);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(300);

  // Backup wiederherstellen: Ziele kommen mit
  const backup = JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: 10, exportedAt: new Date().toISOString(), data: {
    exercises: [{ id: 'e1', name: 'Bankdrücken', muscle: 'Brust' }], machines: [{ id: 'm1', exerciseId: 'e1', name: 'Bank', unit: 'kg' }],
    splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }], sessions: [], drafts: {}, volumeTargets: {},
    nutrition: { foods: [], entries: [], goals: [], weights, weightGoals: { target: { kg: 80, setAt: weights[0].date, startKg: 92.4, startDate: weights[0].date }, milestones: [{ id: 'a', kg: 90 }, { id: 'b', kg: 85 }] } } } });
  await openData(p);
  await p.click('[data-act="backup-paste"]'); await p.waitForTimeout(300);
  await top(p).locator('textarea').fill(backup);
  await top(p).locator('button[type=submit]').click(); await p.waitForTimeout(600);
  await top(p).locator('[data-choice="replace"]').click(); await p.waitForTimeout(400);     // alles ersetzen (nicht nur Ernährung hinzufügen)
  await top(p).locator('[data-confirm="yes"]').click(); await p.waitForTimeout(900);
  await toBody();
  txt = (await p.locator('[data-act="weight-goals"]').innerText()).replace(/\s+/g, ' ');
  assert.match(txt, /Nächstes Ziel 85,0 kg.*noch 4,6 kg/, 'Ziele aus dem Backup: 90 kg ist erreicht, 85 kg das nächste');
  assert.deepEqual(await p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('weightGoals'); g.onsuccess = () => res(g.result.value.milestones.map((m) => m.kg)); }; })), [90, 85]);
}, { viewport: { width: 375, height: 667 }, hasTouch: true });

for (const [w, h] of [[320, 640], [390, 844], [1024, 768]]) {
  check(`Tab-Leiste ${w}×${h}: der offene Reiter ist erkennbar, alle fünf passen ohne Kürzung`, async (p) => {
    await open(p); await closeChangelog(p);
    for (const tab of TABS) {
      await p.click(`.tab[data-tab="${tab}"]`); await p.waitForTimeout(450);
      const r = await p.evaluate(() => {
        const tabs = Array.from(document.querySelectorAll('.tab')); const on = tabs.filter((t) => t.classList.contains('is-active'));
        return { on: on.map((t) => t.dataset.tab), anders: getComputedStyle(on[0]).color !== getComputedStyle(tabs.find((t) => t !== on[0])).color, passt: tabs.every((t) => { const l = t.querySelector('.tab-label'); return l.scrollWidth <= l.clientWidth + 1; }), hoch: tabs.every((t) => t.getBoundingClientRect().height >= 44) };
      });
      assert.deepEqual(r, { on: [tab], anders: true, passt: true, hoch: true });
    }
  }, { viewport: { width: w, height: h } });
}

check('Zahlenkacheln (320 px): Verbrauch, Körperfett und Durchschnitt laufen nie über ihren Rand', async (p) => {
  await openDemo(p);
  const over = (view) => p.evaluate((v) => [...document.querySelectorAll(`${v} :is(.figs > div, .nums > *)`)].filter((d) => {
    const box = d.getBoundingClientRect(); const card = d.closest('.box').getBoundingClientRect();
    return box.right > card.right || [...d.children].filter((c) => !c.classList.contains('sr-only')).some((c) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().right > box.right; });
  }).map((d) => d.textContent), view);
  await toTab(p, 'body'); await p.waitForTimeout(400);
  assert.ok(await p.locator('#view-body .nums > *').count() >= 6);
  assert.deepEqual(await over('#view-body'), []);
  await toTab(p, 'nutrition'); await p.locator('[data-act="nutri-page"][data-v="overview"]').first().click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.avgs .figs > div').count(), 2);
  assert.deepEqual(await over('#view-nutrition'), []);
}, { viewport: { width: 320, height: 700 } });

for (const w of [320, 390, 412]) {
  check(`Breite Handy-Schrift (${w} px): Reiter ungekürzt, die Ringe überdecken keine Zahl`, async (p) => {
    await openDemo(p);
    await p.addStyleTag({ content: ':root { --font: "DejaVu Sans", Verdana, sans-serif !important; --font-num: "DejaVu Sans", Verdana, sans-serif !important; }' });
    await toTab(p, 'nutrition'); await p.waitForTimeout(400);
    const bad = await p.evaluate(() => {
      const out = [...document.querySelectorAll('.tab-label')].filter((l) => l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent);
      const box = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
      const tiles = [...document.querySelectorAll('.stand .gtile')];
      if (tiles.length !== 2) out.push('zwei Kacheln erwartet');
      tiles.forEach((g) => {
        const ring = g.querySelector('.ringo').getBoundingClientRect(); const mid = ring.top + ring.height / 2; const free = ring.width / 2 * (63 / 74);   // Innenkante der Bahn
        for (const el of g.querySelectorAll('.ringo-in > *')) {
          const n = box(el); const dy = Math.max(Math.abs(n.top - mid), Math.abs(n.bottom - mid)) * (el.tagName === 'B' ? 0.6 : 0.9);
          if (n.width / 2 > Math.sqrt(Math.max(0, free * free - dy * dy))) out.push(`${el.textContent}: ${n.width} breit im Ring von ${ring.width}`);
        }
      });
      return out;
    });
    assert.deepEqual(bad, []);
  }, { viewport: { width: w, height: 800 } });
}

/** Kontrast im gerenderten DOM: Textfarbe (mit Deckkraft) gegen die tatsächlich darunterliegenden Flächen. */
function domContrast(scopeSel) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
  const parse = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const pageBg = parse(getComputedStyle(document.body).backgroundColor);
  const bad = [];
  for (const el of document.querySelectorAll(`${scopeSel} *`)) {
    if (el.closest('svg, canvas, [hidden], [aria-hidden="true"], :disabled, [aria-disabled="true"]')) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden') continue;
    const layers = []; let op = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor); op *= parseFloat(getComputedStyle(n).opacity);
      if (c[3] > 0 && layers.every((l) => l[3] < 0.999)) layers.push(c);
    }
    let bg = pageBg; for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    const col = parse(cs.color); const fg = over([col[0], col[1], col[2], col[3] * op], bg);
    const fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10);
    const need = fs >= 24 || (fs >= 18.66 && fw >= 700) ? 3 : 4.5;
    const rt = ratio(fg, bg);
    if (rt < need) bad.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} „${el.textContent.trim().slice(0, 24)}“ ${rt.toFixed(2)}:1`);
  }
  return bad;
}

check('Kontrast im gerenderten DOM: alle Bereiche in allen 9 Farbschemata (Text ≥ 4,5 : 1, groß ≥ 3 : 1)', async (p) => {
  await open(p); await closeChangelog(p);
  await seedLastWeek(p);
  // ein Ernährungseintrag, damit Tag und Verlauf gezeichnet werden
  await putMeta(p, [['nutriFoods', [{ id: 'f1', name: 'Magerquark', per100: { kcal: 67, protein: 12, carbs: 4, fat: 0.3 } }]], ['nutriGoals', [{ from: '2026-01-01', kcal: 2400, protein: 160 }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(300);
  await p.click('[data-act="nutri-paste"]'); await p.waitForTimeout(350);
  await top(p).locator('#np-text').fill('Quark: 134, 8, 24, 1, 0');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  for (let i = 0; i < 4 && await p.locator('#sheet-root .layer.is-open').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(250); }
  await p.click('.tab[data-tab="workout"]'); await p.waitForTimeout(250);
  await trainingDay(p);
  const w = p.locator('.set-row input[data-field="weight"]').first(); await w.fill('40');
  await p.locator('.set-row input[data-field="reps"]').first().fill('8');
  await p.locator('.set-row .set-check').first().click(); await p.waitForTimeout(300);
  const themes = ['graphit', 'ozean', 'violett', 'limette', 'rot', 'gelb', 'orange', 'papier', 'sand'];
  const fails = [];
  for (const t of themes) {
    await p.evaluate((id) => { localStorage.setItem('ironlogtest_theme', id); }, t);
    await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(350); await closeChangelog(p);
    const spots = [['workout'], ['stats'], ['stats', 'week'], ['stats', 'exercises'], ['stats', 'muscles'], ['stats', 'sessions'], ['body'], ['nutrition'], ['nutrition', 'overview'], ['nutrition', 'goals'], ['plan'], ['data']];
    for (const [tab, sub] of spots) {
      if (tab === 'data') await openData(p); else await toTab(p, tab, 150);
      if (sub === 'goals') await foodMenu(p, 'goals');
      else if (sub) { await p.locator(`[data-act="${tab === 'stats' ? 'stats-page' : 'nutri-page'}"][data-v="${sub}"]`).first().click(); await p.waitForTimeout(350); }
      await p.waitForTimeout(250);
      if (sub === 'overview' && tab === 'nutrition') assert.equal(await p.locator('.avg.is-on').count(), 1, 'Durchschnitte da');
      if (sub === 'goals') { assert.equal(await p.locator('.goal-grid').count(), 1); }
      for (const f of await p.evaluate(domContrast, `#view-${tab === 'workout' ? 'workout' : tab}`)) fails.push(`${t} ${tab}${sub ? '›' + sub : ''}: ${f}`);
      for (const f of await p.evaluate(domContrast, '.appbar')) fails.push(`${t} ${tab} Kopf: ${f}`);
      for (const f of await p.evaluate(domContrast, '.tabbar')) fails.push(`${t} Tab-Leiste: ${f}`);
    }
  }
  assert.deepEqual([...new Set(fails)], [], 'zu wenig Kontrast');
}, { viewport: { width: 390, height: 2400 } });

check('Handy: Fortschritt › Einheiten → Ernährung weitet die Seite nicht, Tab-Leiste bleibt im Bild', async (p) => {
  await open(p); await closeChangelog(p); await seedLastWeek(p);
  for (const [from, to] of [['sessions', 'nutrition'], ['muscles', 'body'], ['sessions', 'plan']]) {
    await openStats(p, from);
    await p.click(`.tab[data-tab="${to}"]`); await p.waitForTimeout(600);
    const m = await p.evaluate(() => ({ iw: innerWidth, sw: document.documentElement.scrollWidth, bar: document.querySelector('.tabbar').getBoundingClientRect().bottom, ih: innerHeight }));
    assert.equal(m.iw, 390, `${from} → ${to}: Layout-Breite ${m.iw}`);
    assert.ok(m.sw <= 390 && m.bar <= m.ih, `${from} → ${to}: Seite ${m.sw} px, Tab-Leiste unten ${m.bar} von ${m.ih}`);
  }
}, { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

check('Samsung Internet: Hinweis zum erzwungenen Dunkelmodus nur dort unter Farbschema', async (p) => {
  await open(p); await closeChangelog(p);
  await openData(p);
  await p.click('[data-act="theme-open"]'); await p.waitForTimeout(350);
  assert.equal(await p.locator('[data-key="samsung-dark"]').count(), 0, 'Chrome: kein Hinweis');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36' });
  try {
    const s = await ctx.newPage();
    await open(s); await closeChangelog(s);
    await openData(s); await s.click('[data-act="theme-open"]'); await s.waitForTimeout(350);
    assert.equal(await s.locator('[data-key="samsung-dark"]').count(), 1, 'Samsung: Hinweis da');
  } finally { await ctx.close(); }
});

check('Farbschema: Auswahl unter Daten stellt die App um, bleibt nach Neuladen, Kontraste stimmen in jedem Schema', async (p) => {
  await open(p);
  await closeChangelog(p);
  await openData(p);
  const opts = p.locator('.theme-opt');
  assert.equal(await opts.count(), 0);
  await p.click('[data-act="theme-open"]'); await p.waitForTimeout(350);
  assert.equal(await opts.count(), 9);
  assert.equal(await p.locator('.theme-opt[aria-checked="true"]').getAttribute('data-id'), 'orange', 'Test-App startet in Orange');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'Auswahl passt in die Breite');

  /** Gemessene Farben der laufenden App: Text/Grund, Knopf, Sekundärtext auf Karte. */
  const measure = () => p.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const hex = (name) => cs.getPropertyValue(name).trim();
    const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ratio = (a, b) => { const x = lum(hex(a)); const y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    return {
      theme: document.documentElement.getAttribute('data-theme'), kind: document.documentElement.getAttribute('data-kind'),
      bodyBg: getComputedStyle(document.body).backgroundColor, bg: hex('--bg'), accent: hex('--acc'),
      metaColor: document.querySelector('meta[name="theme-color"]').content, metaScheme: document.querySelector('meta[name="color-scheme"]').content,
      text: ratio('--ink', '--bg'), card2: ratio('--ink2', '--s3'), muted: ratio('--ink3', '--s2'), accentText: ratio('--acc-ink', '--s2'),
      button: ratio('--on-acc', '--acc'), danger: ratio('--danger', '--s2'), warn: ratio('--warn', '--s2')
    };
  });
  const accents = new Set();
  for (const [id, kind] of [['ozean', 'dark'], ['violett', 'dark'], ['limette', 'dark'], ['rot', 'dark'], ['gelb', 'dark'], ['orange', 'dark'], ['papier', 'light'], ['sand', 'light'], ['graphit', 'dark']]) {
    await p.locator(`.theme-opt[data-id="${id}"]`).click(); await p.waitForTimeout(250);
    const m = await measure();
    assert.equal(m.theme, id === 'graphit' ? null : id, `${id}: Attribut am <html>`);
    assert.equal(m.kind, kind === 'light' ? 'light' : null, `${id}: hell/dunkel`);
    assert.equal(m.metaColor, m.bg, `${id}: Farbe der Browserleiste = Grundfarbe`);
    assert.equal(m.metaScheme, `only ${kind}`, `${id}: native Bedienelemente ${kind}`);
    assert.equal(await p.locator('.theme-opt[aria-checked="true"]').getAttribute('data-id'), id);
    assert.equal(await p.evaluate(() => localStorage.getItem('ironlogtest_theme')), id);
    for (const [what, min] of [['text', 7], ['card2', 4.5], ['muted', 4.5], ['accentText', 4.5], ['button', 4.5], ['danger', 4.5], ['warn', 4.5]]) {
      assert.ok(m[what] >= min, `${id}: Kontrast ${what} ${m[what].toFixed(2)} ≥ ${min}`);
    }
    accents.add(m.accent);
    const sem = await p.evaluate(() => { const cs = getComputedStyle(document.documentElement); return ['--acc', '--warn', '--danger'].map((n) => cs.getPropertyValue(n).trim()); });
    assert.equal(new Set(sem).size, 3, `${id}: Akzent, Warnung und Fehler haben verschiedene Farben`);
  }
  assert.equal(accents.size, 9, 'jedes Schema hat eine eigene Akzentfarbe');

  // Helles Schema: bleibt nach dem Neuladen – und zwar schon, bevor die App startet (kein dunkles Aufblitzen)
  await p.locator('.theme-opt[data-id="papier"]').click(); await p.waitForTimeout(200);
  await p.goto(BASE, { waitUntil: 'commit' });
  await p.waitForFunction(() => document.body !== null);
  assert.equal(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'papier', 'Schema steht vor dem App-Start');
  await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  let m = await measure();
  assert.equal(m.theme, 'papier');
  assert.equal(m.bodyBg, 'rgb(242, 243, 247)');   // heller Grund, weiße Karten
  assert.equal(m.metaColor, '#f2f3f7');
  // die App selbst ist umgestellt: Karten hell, Schrift dunkel
  await toTab(p, 'stats');
  const card = await p.evaluate(() => { const c = document.createElement('div'); c.className = 'box'; document.querySelector('#view-stats').append(c); const s = getComputedStyle(c); const r = [s.backgroundColor, s.color]; c.remove(); return r; });
  assert.deepEqual(card, ['rgb(255, 255, 255)', 'rgb(20, 23, 28)']);
  // bewusst gewähltes Graphit bleibt nach dem Neuladen (kein Rückfall auf das Orange der Test-App)
  await p.evaluate(() => localStorage.setItem('ironlogtest_theme', 'graphit'));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  assert.equal((await measure()).theme, null, 'Graphit bleibt gewählt');
  // unbekannter gespeicherter Wert → Standard
  await p.evaluate(() => localStorage.setItem('ironlogtest_theme', 'gibtsnicht'));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  m = await measure();
  assert.equal(m.theme, null);
  assert.equal(m.bodyBg, 'rgb(0, 0, 0)');
}, { viewport: { width: 375, height: 667 }, hasTouch: true });

/** EAN-13 als schwarz-weißes Bild (Daten-URL) – für den Scanner-Test mit Datei-Kamera. */
function ean13Modules(code) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
  const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const d = [...code].map(Number);
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (PAR[d[0]][i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  return `${bits}101`;
}

{
  // Scanner von der Kamera bis zum erkannten Code – mit der mitgelieferten ZXing-Bibliothek (ohne Netz, ohne BarcodeDetector).
  // So liest das iPhone immer und ein Samsung-Gerät, wenn die eingebaute Erkennung fehlt.
  const name = 'Barcode-Scanner: mitgelieferte Erkennung liest einen EAN-13 von der Kamera';
  const CODE = '4006381333931';
  let cam = null;
  if (part === parts && (!process.env.E2E_ONLY || name.includes(process.env.E2E_ONLY))) try {
    const helper = await browser.newPage();
    const jpegB64 = await helper.evaluate((bits) => {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      const mod = 8; const x0 = Math.round((c.width - bits.length * mod) / 2);
      g.fillStyle = '#000';
      [...bits].forEach((b, i) => { if (b === '1') g.fillRect(x0 + i * mod, 160, mod, 400); });
      return c.toDataURL('image/jpeg', 0.95).split(',')[1];
    }, ean13Modules(CODE));
    await helper.close();
    const frame = Buffer.from(jpegB64, 'base64');
    const file = join(tmpdir(), `ironlog-ean-${process.pid}.mjpeg`);
    await writeFile(file, Buffer.concat(Array.from({ length: 10 }, () => frame)));
    cam = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`]
    });
    const ctx = await cam.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', permissions: ['camera'] });
    const requests = [];
    await ctx.route(/openfoodfacts\.org/, (r) => r.fulfill({ status: 404, body: '{}' }));
    const p = await ctx.newPage();
    p.on('request', (r) => requests.push(r.url()));
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await open(p);
    await closeChangelog(p);
    assert.equal(await p.evaluate(() => 'BarcodeDetector' in window), false, 'Testlauf ohne eingebaute Erkennung');
    await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(200);
    await p.locator('[data-act="nutri-scan"]').first().click();
    // Nach dem Treffer schließt der Scanner; da Open Food Facts „nicht gefunden“ meldet, öffnet sich „Neues Lebensmittel“ mit dem Code
    await p.waitForFunction((code) => [...document.querySelectorAll('#sheet-root .layer.is-open input')].some((i) => i.value === code), CODE, { timeout: 20000 });
    assert.ok(requests.some((u) => u.endsWith('vendor/zxing-browser.min.js')), 'Bibliothek kommt aus dem eigenen Ordner');
    assert.deepEqual(requests.filter((u) => !u.startsWith(BASE) && !/openfoodfacts\.org/.test(u) && !u.startsWith('data:') && !u.startsWith('blob:')), [], 'keine fremden Server (kein CDN)');
    assert.deepEqual(errors, [], 'keine Skriptfehler');
    results.push([true, name]);
  } catch (err) {
    results.push([false, name, why(err)]);
    if (process.env.E2E_ONLY) console.error(err.stack);
  } finally {
    if (cam) await cam.close();
  }
}

{
  // Erzwungener Dunkelmodus (Chrome „Dunkles Design für Websites“ / WebView): die App darf nicht umgefärbt werden –
  // weder der helle Grund von „Papier“ noch der gewählte Tag in „Rot“ (Meldung von Android, 4.2.2)
  const name = 'Erzwungener Dunkelmodus des Browsers färbt die Schemata nicht um (hell und dunkel)';
  let fd = null;
  if (part === parts && (!process.env.E2E_ONLY || name.includes(process.env.E2E_ONLY))) try {
    fd = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      args: ['--no-sandbox', '--blink-settings=forceDarkModeEnabled=true']
    });
    const pixel = async (p, x, y) => {
      const b64 = (await p.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString('base64');
      return p.evaluate(async (s) => {
        const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
        const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
        return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
      }, b64);
    };
    for (const [theme, expBg] of [['papier', [242, 243, 247]], ['rot', [0, 0, 0]]]) {
      const ctx = await fd.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: 'dark', locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
      await ctx.addInitScript((t) => localStorage.setItem('ironlogtest_theme', t), theme);
      const p = await ctx.newPage();
      await open(p); await closeChangelog(p);
      assert.deepEqual(await pixel(p, 3, 400), expBg, `${theme}: Seitengrund unverändert`);
      const tag = p.locator('.wday.is-selected .wday-num');
      const r = await tag.boundingBox();
      const soll = await tag.evaluate((e) => getComputedStyle(e).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
      const got = await pixel(p, Math.round(r.x + 6), Math.round(r.y + r.height / 2));
      assert.ok(got.every((v, i) => Math.abs(v - soll[i]) <= 24), `${theme}: gewählter Tag in seiner Farbe ${soll} (gezeichnet ${got})`);
      await ctx.close();
    }
    results.push([true, name]);
  } catch (err) {
    results.push([false, name, why(err)]);
    if (process.env.E2E_ONLY) console.error(err.stack);
  } finally {
    if (fd) await fd.close();
  }
}

check('Unterarm und Unterschenkel: im Check-in erfassen (L/R, entspannt/angespannt), Körper zeigt die Werte je Seite', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['bodyProfile', { heightCm: 182, sex: 'm' }]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  await p.locator('[data-act="body-checkin"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('#bc-kg, input[data-n-input="kg"]').first().fill('90');
  await top(p).locator('[data-n="measures"]').click(); await p.waitForTimeout(300);
  // zunächst ein Wert für beide Seiten
  for (const k of ['forearm_r', 'forearm_t', 'calf_r', 'calf_t']) assert.equal(await top(p).locator(`input[data-k="${k}"]`).count(), 1, k);
  assert.equal(await top(p).locator('input[data-k="forearmL_r"]').count(), 0);
  // links/rechts getrennt
  await top(p).locator('input[data-n-input="sided"]').check(); await p.waitForTimeout(250);
  const vals = { forearmL_r: '31', forearmL_t: '32,8', forearmR_r: '31,5', forearmR_t: '32,4', calfL_r: '41', calfL_t: '42,6', calfR_r: '40,5', calfR_t: '41' };
  for (const [k, v] of Object.entries(vals)) await top(p).locator(`input[data-k="${k}"]`).fill(v);
  assert.equal(await top(p).locator('input[data-k="calfL_t"]').getAttribute('aria-label'), 'Unterschenkel links angespannt in cm');
  await top(p).locator('form > button[type="submit"]').click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('#sheet-root .layer.is-open').count(), 0, 'Check-in gespeichert');
  // gespeichert wie die anderen Umfänge
  const saved = await p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('bodyWeights'); g.onsuccess = () => res(g.result.value[0].m); }; }));
  assert.deepEqual(saved, { forearmL_r: 31, forearmL_t: 32.8, forearmR_r: 31.5, forearmR_t: 32.4, calfL_r: 41, calfL_t: 42.6, calfR_r: 40.5, calfR_t: 41 });
  // Liste neben der Figur: Werte je Seite
  const line = async (k) => (await p.locator(`.mline[data-k="${k}"]`).innerText()).replace(/\u00AD/g, '').replace(/\s+/g, ' ');
  assert.match(await line('forearm'), /Unterarm L ?31 R ?31,5/);
  assert.match(await line('calf'), /Unterschenkel L ?41 R ?40,5/);
  // Erste Messung: beide Werte stehen ganz in der Karte, und von einer Änderung ist noch keine Rede
  const over = await p.evaluate(() => [...document.querySelectorAll('.mline b')].filter((b) => b.getBoundingClientRect().right > b.closest('.mline').getBoundingClientRect().right).map((b) => b.textContent));
  assert.deepEqual(over, [], 'L und R nicht abgeschnitten');
  assert.match(await p.locator('#m-title').innerText(), /^Maße in cm$/, 'erste Messung: noch kein Vergleich');
  // Verlauf eines Maßes nennt auch die angespannten Werte
  await p.locator('.mline[data-k="forearm"]').click(); await p.waitForTimeout(400);
  assert.match((await top(p).innerText()).replace(/\s+/g, ' '), /32,8/);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // Bearbeiten: Schalter „links/rechts“ steht, die Seitenwerte sind da und überleben eine Korrektur nur des Gewichts
  const readM = () => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('bodyWeights'); g.onsuccess = () => res(g.result.value[0]); }; }));
  const openEdit = async () => {
    if (!(await p.locator('[data-act="body-edit"]').count())) { await p.locator('[data-act="body-list"]').click(); await p.waitForTimeout(350); }
    await p.locator('[data-act="body-edit"]').first().click(); await p.waitForTimeout(400);
  };
  await openEdit();
  assert.equal(await top(p).locator('input[data-n-input="sided"]').isChecked(), true, 'Schalter links/rechts ist an');
  assert.equal(await top(p).locator('input[data-k="forearmL_r"]').inputValue(), '31');
  assert.equal(await top(p).locator('input[data-k="calfR_r"]').inputValue(), '40,5');
  await top(p).locator('#bc-kg, input[data-n-input="kg"]').first().fill('89,5');
  await top(p).locator('form > button[type="submit"]').click(); await p.waitForTimeout(500);
  const after = await readM();
  assert.equal(after.kg, 89.5);
  assert.deepEqual(after.m, saved, 'alle Seitenwerte noch da');
  // auf „gemeinsam“ umgestellt: Nur die Seitenwerte, für die ein gemeinsamer Wert eingetragen wurde, weichen
  await openEdit();
  await top(p).locator('input[data-n-input="sided"]').uncheck(); await p.waitForTimeout(250);
  await top(p).locator('input[data-k="forearm_r"]').fill('31,2');
  await top(p).locator('form > button[type="submit"]').click(); await p.waitForTimeout(500);
  const { forearmL_r, forearmR_r, ...rest } = saved;
  assert.deepEqual((await readM()).m, { ...rest, forearm_r: 31.2 });
  // neuer Check-in merkt sich links/rechts vom letzten mit Seitenwerten
  await putMeta(p, [['bodyWeights', [{ id: 'alt', date: '2026-01-05', kg: 91, m: { calfL_r: 40, calfR_r: 40.2 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  await p.locator('[data-act="body-checkin"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-n="measures"]').click(); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('input[data-n-input="sided"]').isChecked(), true, 'Vorgabe aus dem letzten Check-in');
}, { viewport: { width: 375, height: 667 }, hasTouch: true });

/** Eine Einheit mit einem Satz abschließen (Training-Tab). */
async function finishUnit(p) {
  await p.click('.tab[data-tab="workout"]');
  await trainingDay(p);
  await p.locator('.set-row input[data-field="weight"]').first().fill('60');
  await p.locator('.set-row input[data-field="reps"]').first().fill('8');
  await p.waitForTimeout(300);
  await p.click('[data-act="finish"]'); await p.waitForTimeout(400);
  const choice = top(p).locator('[data-choice="all"]');
  if (await choice.count()) { await choice.click(); await p.waitForTimeout(400); }
  await p.waitForTimeout(900);
}
/** Grober Fingerabdruck des Kartenbilds: Größe, Anteil nicht-schwarzer Punkte, Prüfsumme. */
const cardPrint = (p) => p.evaluate(() => {
  const c = document.querySelector('#recap-canvas');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let lit = 0; let sum = 0;
  for (let i = 0; i < d.length; i += 4 * 97) { if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0; }
  return { w: c.width, h: c.height, lit, sum };
});


/** Legt eine Einheit von vor einer Woche in den Verlauf (Push: erste drei Übungen, je 60 × 8 und 60 × 7) und lädt neu. */
async function seedLastWeek(p) {
  await p.evaluate(() => new Promise((res, rej) => {
    const rq = indexedDB.open('IronlogTestDB', 1);
    rq.onsuccess = () => {
      const db = rq.result;
      const tx = db.transaction(['splits', 'sessions', 'meta'], 'readwrite');
      tx.objectStore('splits').getAll().onsuccess = (e) => {
        const push = e.target.result.find((s) => /Push/.test(s.name));
        const d = new Date(Date.now() - 7 * 864e5);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        tx.objectStore('sessions').put({ id: 'seed-vorwoche', date: iso, splitId: push.id, splitName: push.name, timestamp: d.getTime(),
          entries: push.items.slice(0, 3).map((it) => ({ exerciseId: it.exerciseId, machineId: it.defaultMachineId, sets: [{ weight: 60, reps: 8, completed: true }, { weight: 60, reps: 7, completed: true }] })) });
        tx.objectStore('meta').put({ key: 'seenChangelogV2', value: true });
      };
      tx.oncomplete = () => { db.close(); res(); };
      tx.onerror = rej;
    };
    rq.onerror = rej;
  }));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  await closeChangelog(p);
}
/** Zweite Übung des Push-Tags (drei Sätze – klappt nicht nach zwei Sätzen zu), aufgeklappt. */
async function secondEntry(p) {
  await p.click('.tab[data-tab="workout"]');
  await p.waitForTimeout(200);
  if (!/Push/.test(await p.locator('.appbar-title').innerText())) {
    await p.click('[data-act="choose-split"]'); await p.waitForTimeout(350);
    await top(p).locator('.menu-item', { hasText: 'Push' }).first().click(); await p.waitForTimeout(400);
  }
  const card = p.locator('#view-workout [id^="entry-"]').nth(1);
  if (!(await card.locator('.set-row input[data-field="weight"]').first().isVisible().catch(() => false))) { await card.locator('[data-act="toggle-entry"]').first().click(); await p.waitForTimeout(400); }
  await card.scrollIntoViewIfNeeded();
  const sets = card.locator('.set');
  const fill = async (k, w, r) => { await sets.nth(k).locator('input[data-field="weight"]').fill(String(w)); await sets.nth(k).locator('input[data-field="reps"]').fill(String(r)); };
  const tick = async (k) => { await sets.nth(k).locator('.set-check').click(); };
  return { card, sets, fill, tick };
}


check('Bestwert am Satz: ruhige Zeile unter dem Satz mit der richtigen Aussage; Wiederholung ohne zweite; ohne Vorgeschichte nichts', async (p) => {
  await open(p);
  await closeChangelog(p);
  let e = await secondEntry(p);
  await e.fill(0, 300, 5); await e.tick(0); await p.waitForTimeout(400);
  assert.equal(await p.locator('.set-note.is-pr').count(), 0, 'erste Einheit ist der Ausgangswert');
  await e.tick(0); await p.waitForTimeout(300);

  await seedLastWeek(p);                                              // Vorwoche: 60 × 8 · 60 × 7
  e = await secondEntry(p);
  await e.fill(0, 60, 8); await e.tick(0); await p.waitForTimeout(400);
  assert.equal(await p.locator('.set-note').count(), 0, 'gleiche Leistung: keine Zeile');
  await e.tick(0); await p.waitForTimeout(300);
  await e.fill(0, 60, 10); await e.tick(0); await p.waitForTimeout(300);
  assert.match(await e.sets.nth(0).locator('.set-note.is-pr').innerText(), /Bester Satz bisher/);
  assert.equal(await p.locator('.toast').count(), 0, 'keine Meldung, die den nächsten Satz verdeckt');
  // derselbe Satz noch einmal: keine zweite Bestwert-Zeile, aber ehrlich mehr als letztes Mal
  await e.fill(1, 60, 10); await e.tick(1); await p.waitForTimeout(250);
  assert.equal(await e.card.locator('.set-note.is-pr').count(), 1);
  assert.match(await e.sets.nth(1).locator('.set-note.is-gain').innerText(), /\+3 Wdh\. gegenüber/);
  await e.tick(1); await p.waitForTimeout(300);
  await e.fill(1, 65, 5); await e.tick(1); await p.waitForTimeout(300);
  assert.match(await e.sets.nth(1).locator('.set-note.is-pr').innerText(), /Höchste Stufe bisher/);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(500);
  e = await secondEntry(p);
  assert.equal(await e.card.locator('.set-note.is-pr').count(), 2, 'Zeilen kommen aus den Daten, nicht aus dem Moment');
  await e.card.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300);
});

check('Bestwert am Satz in kg mit Komma („62,5“); Einheit nur mit Erklärung umstellbar; kleines Handy', async (p) => {
  await open(p);
  await closeChangelog(p);
  await seedLastWeek(p);
  const e = await secondEntry(p);
  await e.card.locator('[data-act="toggle-unit"]').click(); await p.waitForTimeout(400);
  assert.match(await top(p).innerText(), /Die Zahlen bleiben/);
  await top(p).locator('.menu-item', { hasText: 'Kilogramm' }).click(); await p.waitForTimeout(500);
  await e.fill(0, '62,5', 8); await e.tick(0); await p.waitForTimeout(250);
  assert.match(await e.sets.nth(0).locator('.set-note.is-pr').innerText(), /Schwerster Satz bisher/);
  await e.fill(1, 60, 12); await e.tick(1); await p.waitForTimeout(250);
  assert.match(await e.sets.nth(1).locator('.set-note.is-pr').innerText(), /Maximum ≈ 84 kg/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nichts schiebt die Seite breiter');
  // dritter Satz ohne Vorwert von letzter Woche: der letzte Satz von heute ist der Vorschlag, ein Tipp genügt
  await e.tick(2); await p.waitForTimeout(350);
  assert.equal((await e.card.locator('.ex-sub').textContent()).trim(), '62,5 × 8 · 60 × 12 · 60 × 12');
}, { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });

check('Workout-Recap: Karte in drei Stilen, Export als PNG, im Verlauf erreichbar; gesperrt bei ungespeicherten Änderungen', async (p) => {
  await open(p);
  await closeChangelog(p);
  await finishUnit(p);
  const banner = p.locator('#view-workout .result');
  assert.match(await banner.innerText(), /Übung\s*1\s+Satz\s*1/);
  await banner.locator('[data-act="open-recap"]').click(); await p.waitForTimeout(600);
  const sheet = top(p);
  assert.deepEqual(await sheet.locator('[data-recap-style]').allInnerTexts(), ['Dunkel', 'Hell', 'Für Fotos']);
  const first = await cardPrint(p);
  assert.deepEqual([first.w, first.h], [1080, 1350]);
  assert.ok(first.lit > 200, 'Karte ist gezeichnet');
  const prints = [first.sum];
  for (const id of ['light', 'clear']) {
    await sheet.locator(`[data-recap-style="${id}"]`).click(); await p.waitForTimeout(350);
    prints.push((await cardPrint(p)).sum);
  }
  assert.equal(new Set(prints).size, 3, 'drei verschiedene Bilder');
  // Rechner: Download mit sprechendem Namen; ein Doppeltipp lädt nur einmal herunter
  assert.match(await sheet.locator('[data-recap-export]').innerText(), /Bild speichern/);
  let downloads = 0;
  p.on('download', () => { downloads++; });
  const [dl] = await Promise.all([p.waitForEvent('download'), sheet.locator('[data-recap-export]').dblclick()]);
  await p.waitForTimeout(800);
  assert.equal(downloads, 1, 'Doppeltipp: ein Download');
  assert.match(dl.suggestedFilename(), /^ironlog-recap-\d{4}-\d{2}-\d{2}\.png$/);
  const bytes = await readFile(await dl.path());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG-Kennung');
  assert.equal(bytes.readUInt32BE(16), 1080); assert.equal(bytes.readUInt32BE(20), 1350);
  await sheet.locator('[data-act="layer-close"]').click(); await p.waitForTimeout(400);
  // ungespeicherte Änderung: Hinweis bleibt (Fokus!), Knopf gesperrt
  await p.locator('#view-workout [data-act="toggle-entry"]').first().click(); await p.waitForTimeout(350);
  await p.locator('.set-row input[data-field="reps"]').first().fill('9'); await p.waitForTimeout(400);
  assert.equal(await p.locator('.save-bar').isVisible(), true, 'Speichern und Verwerfen erscheinen');
  assert.equal(await banner.locator('[data-act="open-recap"]').isDisabled(), true);
  // Verlauf: Recap je Einheit
  await openStats(p, 'sessions');
  await p.locator('.srec').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-act="log-recap"]').first().click(); await p.waitForTimeout(600);
  assert.ok((await cardPrint(p)).lit > 200);
}, { acceptDownloads: true });

check('Workout-Recap auf dem iPhone: Teilen-Menü statt Download, Doppeltipp und verweigertes Teilen ohne Ersatz-Download', async (p) => {
  await open(p);
  await closeChangelog(p);
  await finishUnit(p);
  await p.locator('[data-act="open-recap"]').click(); await p.waitForTimeout(600);
  const btn = top(p).locator('[data-recap-export]');
  assert.match(await btn.innerText(), /Bild teilen/);
  let downloads = 0;
  p.on('download', () => { downloads++; });
  await btn.click(); await p.waitForTimeout(600);
  const shared = await p.evaluate(() => window.__shared);
  assert.ok(shared, 'Teilen-Menü wurde geöffnet');
  assert.match(shared.name, /^ironlog-recap-\d{4}-\d{2}-\d{2}\.png$/);
  assert.equal(shared.type, 'image/png');
  assert.ok(shared.size > 20000);
  assert.equal(downloads, 0, 'kein zusätzlicher Download');
  // Abbrechen: nichts passiert
  await p.evaluate(() => { window.__shareMode = 'abort'; });
  await btn.click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('.toast', { hasText: /nicht möglich|gespeichert/ }).count(), 0);
  assert.equal(await top(p).locator('.recap-img').count(), 0);
  // Doppeltipp: ein Teilen-Menü
  await p.evaluate(() => { window.__shareMode = 'slow'; window.__shareCalls = 0; });
  await btn.click(); await btn.click(); await p.waitForTimeout(900);
  assert.equal(await p.evaluate(() => window.__shareCalls), 1, 'nur ein Teilen-Menü');
  // Safari lässt das Teilen nicht zu: Bild zum Gedrückt-halten statt stillem Download
  await p.evaluate(() => { window.__shareMode = 'denied'; });
  await btn.click(); await p.waitForTimeout(700);
  assert.equal(downloads, 0);
  assert.equal(await top(p).locator('.recap-img').count(), 1, 'Bild wird angezeigt');
  assert.match(await top(p).locator('.recap-img').getAttribute('src'), /^data:image\/png;base64,iVBOR/);
  assert.match(await top(p).locator('.recap-hint').innerText(), /gedrückt halten.*In Fotos sichern/);
  await top(p).locator('[data-recap-style="light"]').click(); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('.recap-img').count(), 0, 'anderer Stil: wieder die Vorschau');
}, {
  userAgent: IPHONE_UA, hasTouch: true,
  initScript: () => {
    let busy = false;
    navigator.canShare = (d) => Boolean(d && d.files && d.files.length);
    navigator.share = async (d) => {
      window.__shareCalls = (window.__shareCalls || 0) + 1;
      if (busy) throw new DOMException('Teilen läuft schon', 'InvalidStateError');
      if (window.__shareMode === 'abort') { const e = new Error('abgebrochen'); e.name = 'AbortError'; throw e; }
      if (window.__shareMode === 'denied') throw new DOMException('keine Geste', 'NotAllowedError');
      if (window.__shareMode === 'slow') { busy = true; await new Promise((r) => setTimeout(r, 600)); busy = false; const e = new Error('abgebrochen'); e.name = 'AbortError'; throw e; }
      const f = d.files[0]; window.__shared = { name: f.name, type: f.type, size: f.size };
    };
  }
});

check('Workout-Recap in der Android-App: kein wirkungsloser Download, Bild zum Abfotografieren', async (p) => {
  await open(p);
  await closeChangelog(p);
  await finishUnit(p);
  await p.locator('[data-act="open-recap"]').click(); await p.waitForTimeout(600);
  const btn = top(p).locator('[data-recap-export]');
  assert.match(await btn.innerText(), /Bild anzeigen/);
  let downloads = 0;
  p.on('download', () => { downloads++; });
  await btn.click(); await p.waitForTimeout(700);
  assert.equal(downloads, 0);
  assert.equal(await p.locator('.toast', { hasText: /gespeichert|heruntergeladen/ }).count(), 0, 'keine Erfolgsmeldung für etwas, das nicht passiert');
  assert.equal(await top(p).locator('.recap-img').count(), 1);
  assert.match(await top(p).locator('.recap-hint').innerText(), /Bildschirmfoto/);
}, { userAgent: WEBVIEW_UA, acceptDownloads: true });

check('Recap nur, wo es etwas zu zeigen gibt: Einheit nur mit Aufwärmsätzen ohne Recap', async (p) => {
  await open(p);
  await closeChangelog(p);
  await p.click('.tab[data-tab="workout"]');
  await trainingDay(p);
  const first = p.locator('.set').first();
  await first.locator('[data-act="set-menu"]').click(); await p.waitForTimeout(300);
  await top(p).locator('[data-choice="warmup"], [data-type="warmup"], button:has-text("Aufwärm")').first().click(); await p.waitForTimeout(300);
  await first.locator('input[data-field="weight"]').fill('20');
  await first.locator('input[data-field="reps"]').fill('10');
  await first.locator('.set-check').click(); await p.waitForTimeout(300);
  await p.click('[data-act="finish"]'); await p.waitForTimeout(400);
  const choice = top(p).locator('[data-choice="all"], [data-choice="checked"]');
  if (await choice.count()) { await choice.first().click(); await p.waitForTimeout(400); }
  await p.waitForTimeout(700);
  assert.equal(await p.locator('#view-workout .recap-banner').count(), 0, 'kein Recap-Hinweis');
  await openStats(p, 'sessions');
  await p.locator('.srec').first().click(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('[data-day-open]').count(), 1);
  assert.equal(await top(p).locator('[data-act="log-recap"]').count(), 0, 'kein Recap im Verlauf');
});

check('Scanner: Kamera geht aus, auch wenn er beim Umschalten auf die iPhone-Makrokamera geschlossen wird', async (p) => {
  await open(p);
  await closeChangelog(p);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(200);
  const live = () => p.evaluate(() => window.__tracks.filter((x) => x.live).map((x) => x.label));
  await p.evaluate(() => { window.__macroDelay = 900; });
  await p.locator('[data-act="nutri-scan"]').first().click(); await p.waitForTimeout(300);
  await top(p).locator('[data-act="layer-close"]').click();
  await p.waitForTimeout(1400);
  assert.deepEqual(await live(), [], 'keine Kamera mehr an');
  assert.deepEqual(await p.evaluate(() => window.__tracks.map((x) => x.label).sort()), ['macro', 'wide']);
  await p.evaluate(() => { window.__macroDelay = 0; window.__tracks.length = 0; });
  await p.locator('[data-act="nutri-scan"]').first().click(); await p.waitForTimeout(800);
  assert.deepEqual(await live(), ['macro']);
  await top(p).locator('[data-act="layer-close"]').click(); await p.waitForTimeout(400);
  assert.deepEqual(await live(), []);
}, {
  userAgent: IPHONE_UA, hasTouch: true,
  initScript: () => {
    window.__tracks = [];
    const mk = (label) => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 240; c.getContext('2d').fillRect(0, 0, 320, 240);
      const s = c.captureStream(5);
      for (const tr of s.getTracks()) { const rec = { label, live: true }; window.__tracks.push(rec); const os = tr.stop.bind(tr); tr.stop = () => { rec.live = false; os(); }; tr.getSettings = () => ({ deviceId: label === 'macro' ? 'cam-macro' : 'cam-wide' }); }
      return s;
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: (c) => new Promise((res) => { const exact = c && c.video && c.video.deviceId && c.video.deviceId.exact; setTimeout(() => res(mk(exact ? 'macro' : 'wide')), exact ? (window.__macroDelay || 0) : 0); }),
      enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam-wide', label: 'Rückkamera' }, { kind: 'videoinput', deviceId: 'cam-macro', label: 'Rückseitige Dual-Weitwinkel-Kamera' }]
    } });
  }
});

check('IRONLOG 4.0: Muskel-Heatmap, Scheibenrechner, Recap-Studio', async (p) => {
  await open(p);
  await putMeta(p, [
    ['seenChangelogV2', true],
    ['nutriFoods', [
      { id: 'f1', name: 'Magerquark', per100: { kcal: 67, protein: 12, carbs: 4, fat: 0.3 } },
      { id: 'f2', name: 'Haferflocken', per100: { kcal: 370, protein: 13.5, carbs: 58, fat: 7 } }
    ]],
    ['nutriGoals', [{ from: '2026-01-01', kcal: 2400, protein: 160 }]],
    ['bodyWeights', [{ id: 'w1', date: '2026-11-20', kg: 82.0 }]]
  ]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);

  // 1) Training: Satz abhaken -> Einheit abschließen -> Recap-Studio öffnen
  await p.click('.tab[data-tab="workout"]');
  await trainingDay(p);
  await p.locator('.set-row input[data-field="weight"]').first().fill('80');
  await p.locator('.set-row input[data-field="reps"]').first().fill('8');
  await p.locator('.set-check').first().click(); await p.waitForTimeout(250);
  await p.click('[data-act="finish"]'); await p.waitForTimeout(350);
  const choice = top(p).locator('[data-choice="all"]');
  if (await choice.count()) { await choice.click(); await p.waitForTimeout(400); }
  await p.locator('[data-act="open-recap"]').click(); await p.waitForTimeout(300);
  assert.equal(await top(p).locator('#recap-canvas').count(), 1);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(250);

  // 2) Fortschritt -> Muskeln
  await openStats(p, 'muscles');
  assert.equal(await p.locator('svg.ana').count(), 2);
  await p.locator('.ana-m[data-v="Rücken"]').first().dispatchEvent('click'); await p.waitForTimeout(200);
  assert.match(await p.locator('.mbox.is-open').innerText(), /Rücken/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
});

for (const width of [320, 390, 440]) {
  check(`Ernährung ${width}: Nährwert-Import aus Zwischenablage und Textfeld, Vorschau, Summen, gewählter Tag`, async (p, ctx) => {
    await open(p);
    await putMeta(p, [['seenChangelogV2', true]]);
    await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
    await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(250);
    const vals = () => top(p).locator('[data-n-input="val"]').evaluateAll((els) => els.map((e) => e.value));

    // Zwischenablage blockiert → Hinweis, Textfeld bleibt nutzbar
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.reject(new Error('blockiert')) } }); });
    await p.click('[data-act="nutri-paste"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-n="clip"]').click();
    assert.match(await top(p).locator('.form-error').innerText(), /Kein Zugriff auf die Zwischenablage/);
    // Unbrauchbarer Text → Hinweis, kein Eintrag
    await top(p).locator('#np-text').fill('Hallo Welt');
    await top(p).locator('button[type="submit"]').click();
    assert.match(await top(p).locator('.form-error').innerText(), /Keine Nährwerte erkannt/);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.layer.is-open button, .layer.is-open textarea')].every((e) => e.getBoundingClientRect().height >= 44 || e.closest('.panel-head'))), true, 'Tippflächen ≥ 44');
    // Kompakte Zeile über das Textfeld
    await top(p).locator('#np-text').fill('1250, 110, 45, 55, 8');
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
    assert.deepEqual(await vals(), ['1250', '110', '45', '55', '8']);
    assert.equal(await p.locator('.nrow').count(), 0, 'erst nach „Speichern“ im Tagebuch');
    assert.equal(await top(p).locator('button[type="submit"]').innerText(), 'Speichern');
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
    assert.equal(await p.locator('.nrow').count(), 1);

    // Text mit Labels aus der Zwischenablage, Wert in der Vorschau korrigieren
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => 'Weihnachtsessen\nKalorien: 1250\nKohlenhydrate: 110\nEiweiß: 45\nFett: 55\nBallaststoffe: 8' } }); });
    await p.click('[data-act="nutri-paste"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-n="clip"]').click(); await p.waitForTimeout(400);
    assert.equal(await top(p).locator('[data-n-input="name"]').inputValue(), 'Weihnachtsessen');
    assert.deepEqual(await vals(), ['1250', '110', '45', '55', '8']);
    await top(p).locator('input[data-k="kcal"]').fill('1000');
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
    assert.equal(await p.locator('.nrow').count(), 2);
    assert.match(await p.locator('#view-nutrition').innerText(), /Weihnachtsessen/);
    const summary = await p.locator('#view-nutrition').innerText();
    for (const re of [/2\.250/, /220/, /90/, /110/, /16/]) assert.match(summary, re);

    // Kurzform ohne Kalorien: aus den Makros gerechnet und so benannt, nie still 0 kcal
    await p.click('[data-act="nutri-paste"]'); await p.waitForTimeout(350);
    await top(p).locator('#np-text').fill('35P 18F 50C');
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
    assert.deepEqual(await vals(), ['502', '50', '35', '18', '']);
    assert.match(await top(p).innerText(), /aus den Makros gerechnet/);
    // Makro korrigiert: die gerechneten Kalorien ziehen mit, bis man sie selbst einträgt
    await top(p).locator('input[data-k="carbs"]').fill('100');
    assert.equal((await vals())[0], '702');
    await top(p).locator('input[data-k="kcal"]').fill('650');
    await top(p).locator('input[data-k="carbs"]').fill('90');
    assert.equal((await vals())[0], '650');
    assert.doesNotMatch(await top(p).innerText(), /aus den Makros gerechnet/);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);

    // Anderer Tag: Eintrag landet dort
    await foodYesterday(p); await p.waitForTimeout(300);
    assert.equal(await p.locator('.nrow').count(), 0);
    await p.click('[data-act="nutri-paste"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-n="clip"]').click(); await p.waitForTimeout(400);
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
    assert.equal(await p.locator('.nrow').count(), 1);
    await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
    await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(300);
    assert.equal(await p.locator('.nrow').count(), 2, 'nach Neuladen: heute weiterhin zwei');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  }, { viewport: { width, height: 844 } });
}

check('Ersatzspeicher: Essen und Gewicht aus einer Sitzung ohne Datenbank lassen sich übernehmen', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true]]);
  const date = await p.evaluate(() => {
    const d = new Date(); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('ironlogtest_meta_nutriLog', JSON.stringify([{ id: 'ls1', date: iso, time: '08:00', createdAt: 1, name: 'Notfall-Skyr', grams: 100, per100: { kcal: 158, carbs: 10, protein: 27, fat: 0, fiber: 0 }, quick: true }]));
    localStorage.setItem('ironlogtest_meta_bodyWeights', JSON.stringify([{ id: 'lw1', date: iso, kg: 81.5, createdAt: 1 }]));
    return iso;
  });
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await openData(p);
  assert.match(await p.locator('#app .notice--warn').first().innerText(), /2 weitere Einträge gefunden/);
  await p.click('[data-act="ls-rescue"]'); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /1-mal Essen, 1-mal Gewicht/);
  await top(p).locator('button', { hasText: 'Übernehmen' }).first().click(); await p.waitForTimeout(500);
  assert.equal(await p.locator('[data-act="ls-rescue"]').count(), 0);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'nutrition');
  assert.match(await p.locator('#view-nutrition').innerText(), /Notfall-Skyr/);
  const kg = await p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = () => { const g = rq.result.transaction(['meta']).objectStore('meta').get('bodyWeights'); g.onsuccess = () => { rq.result.close(); res(g.result.value.map((w) => [w.date, w.kg])); }; }; }));
  assert.deepEqual(kg, [[date, 81.5]]);
  await openData(p);
  assert.equal(await p.locator('[data-act="ls-rescue"]').count(), 0, 'nur einmal angeboten');
});

check('Kalorien mit Tausenderpunkt: Tagesziel „2.500“ und Schnell-Eintrag „1.200“ werden wie in der Vorschau gespeichert', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]'); await foodMenu(p, 'goals');
  const kcal = p.locator('[data-change="nutri-goal"][data-set="base"][data-k="kcal"]');
  await kcal.fill('2.500'); await kcal.press('Tab'); await p.waitForTimeout(300);
  assert.equal(await kcal.inputValue(), '2.500', 'Ziel 2.500 kcal, nicht 3, geschrieben wie überall');
  await p.goBack(); await p.waitForTimeout(250);           // Zurück-Taste führt von den Zielen zum Tag
  await openQuick(p); await p.waitForTimeout(300);
  await top(p).locator('input[data-k="kcal"]').fill('1.200'); await p.waitForTimeout(200);
  assert.match(await top(p).locator('.after').innerText(), /noch\s+1\.300\s+kcal\s+\+1\.200 kcal/i);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.nrow-end b').first().innerText(), '1.200 kcal', 'gespeichert wie angezeigt');
  await p.waitForTimeout(450);                                              // die Zahl läuft beim Öffnen hoch
  assert.match(await p.locator('.stand').innerText(), /1\.300[\s\S]*1\.200 von 2\.500/);
});

check('Ernährung: Daily-Menü ersetzt Vorlagen (Alle 2 Tage sperrt Zwischentag) & Mahlzeiten-Serie zählt mit', async (p) => {
  await open(p); await closeChangelog(p);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(250);

  // Vorlagen-Knopf und Einzel-Creatine-Zeile sind entfernt; Daily-Knopf & Serien-Symbol stehen bereit
  assert.equal(await p.locator('[data-act="nutri-templates"]').count(), 0);
  assert.equal(await p.locator('.ncreatine').count(), 0);
  assert.equal(await p.locator('.streak').innerText(), '0');
  const done = () => p.locator('#view-nutrition .daily[aria-pressed="true"]').count();
  assert.equal(await p.locator('#view-nutrition .daily[aria-pressed]').count(), 1);
  // direkt auf dem Tag abhaken und wieder lösen
  await p.click('[data-act="nutri-daily"]'); await p.waitForTimeout(150); assert.equal(await done(), 1);
  await p.click('[data-act="nutri-daily"]'); await p.waitForTimeout(150); assert.equal(await done(), 0);

  // Daily öffnen -> Creatine abhaken -> eigenen Haken „Omega 3“ (Alle 2 Tage, Start vorgestern) anlegen
  await p.click('[data-act="nutri-dailies"]'); await p.waitForTimeout(300);
  await top(p).locator('[data-daily-toggle="daily_creatine"]').click(); await p.waitForTimeout(200);
  assert.equal(await done(), 1);

  const twoDaysAgo = await p.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 2);
    return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  });
  await top(p).locator('[data-daily-add]').click(); await p.waitForTimeout(300);
  await top(p).locator('[data-daily-suggest="Omega 3"]').click();
  await top(p).locator('[data-daily-sched="interval"]').click();
  await top(p).locator('input[name="startDate"]').fill(twoDaysAgo);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(300);

  // Heute (Tag +2) ist Omega 3 fällig & abhakbar
  const om3Due = top(p).locator('.ndaily-row:not(.is-locked)', { hasText: 'Omega 3' });
  assert.equal(await om3Due.count(), 1);
  await om3Due.locator('[data-daily-toggle]').click(); await p.waitForTimeout(200);
  assert.equal(await done(), 2);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(250);

  // Gestern (Tag +1) ist Omega 3 gesperrt & nicht abhakbar
  await foodYesterday(p); await p.waitForTimeout(250);
  await p.click('[data-act="nutri-dailies"]'); await p.waitForTimeout(300);
  const om3Locked = top(p).locator('.ndaily-row.is-locked', { hasText: 'Omega 3' });
  assert.equal(await om3Locked.count(), 1);
  assert.equal(await om3Locked.locator('.ndaily-main').isDisabled(), true);
  assert.match(await om3Locked.innerText(), /Wieder: Heute/);
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(250);

  // Zurück zu Heute -> Mahlzeit eintragen -> Serie springt auf 1 (heute aktiv)
  await p.click('[data-act="nutri-today"]'); await p.waitForTimeout(250);
  await openQuick(p); await p.waitForTimeout(300);
  await top(p).locator('#nq-name').fill('Skyr');
  await top(p).locator('input[data-k="kcal"]').fill('150');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.streak.is-today').innerText(), '1');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
});

check('Ernährung: übliche Menge mit einem Tipp, Mahlzeit als Ganzes, Uhrzeit direkt, Portionen bleiben beim Ändern', async (p) => {
  await openDemo(p);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(300);
  const rows = () => p.locator('.nrow').count();
  const before = await rows();
  // „+“ in der Suche trägt die übliche Menge sofort ein
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(400);
  await top(p).locator('[data-n="log"]').first().click(); await p.waitForTimeout(400);
  assert.equal(await rows(), before + 1);
  assert.equal(await p.locator('#sheet-root .layer.is-open').count(), 0);
  assert.match(await p.locator('.toast-msg').innerText(), /eingetragen/);
  await p.locator('.toast-action').click(); await p.waitForTimeout(300);
  assert.equal(await rows(), before, 'Rückgängig');
  // Uhrzeit direkt an der Zeile
  await p.evaluate(() => { const i = document.querySelector('.ntime-input'); i.value = '06:15'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300);
  assert.ok((await p.locator('.ntime-text').allInnerTexts()).includes('06:15'));
  // ganze Mahlzeit löschen und zurückholen
  const now = await rows();
  await p.locator('.meal-head').last().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="delete"]').click(); await p.waitForTimeout(350);
  assert.ok(await rows() < now);
  await p.locator('.toast-action').click(); await p.waitForTimeout(300);
  assert.equal(await rows(), now);
  // Schnell-Eintrag mit 3 Portionen: Name ändern behält Anzahl und Werte
  await putMeta(p, [['nutriLog', [{ id: 'q1', date: await p.evaluate(() => document.querySelector('.stand').dataset.date), time: '12:00', name: 'Pizza', grams: 300, quick: true, foodId: 'weg', portion: { label: 'Portion', count: 3 }, per100: { kcal: 250, carbs: 30, protein: 10, fat: 9, fiber: 2 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(300);
  await p.locator('.nrow-main').click(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('#nq-count').inputValue(), '3');
  await top(p).locator('#nq-name').fill('Pizza Salami');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(350);
  assert.match(await p.locator('.nrow').innerText(), /Pizza Salami\s+3 Portionen\s+750 kcal/);
});

check('Ernährung › Verlauf: heute zählt im Durchschnitt noch nicht, Tag ansehen und öffnen, Zurück-Taste', async (p) => {
  await openDemo(p);
  await p.click('.tab[data-tab="nutrition"]'); await p.waitForTimeout(300);
  await p.click('[data-act="nutri-page"][data-v="overview"]'); await p.waitForTimeout(300);
  assert.match(await p.locator('.avgs-head').innerText(), /6 Tage ohne heute/);
  await p.click('.avg[data-v="protein"]'); await p.waitForTimeout(350);                  // länger als der Schutz vor Doppeltipps: der nächste Tipp trifft nach dem Scrollen dieselbe Stelle
  assert.equal(await p.locator('#nchart-title').innerText(), 'Eiweiß');
  const day = p.locator('.dval').nth(2);
  const date = await day.getAttribute('data-date');
  await day.click(); await top(p).locator('.vals tbody tr').first().waitFor(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('.vals tbody tr').count(), 5);
  await top(p).locator('[data-day-go]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.stand').getAttribute('data-date'), date);
  assert.equal(await p.locator(`.wday.is-selected[data-date="${date}"]`).count(), 1);
  await p.click('[data-act="nutri-page"][data-v="overview"]'); await p.waitForTimeout(300);
  await p.goBack(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.stand').count(), 1, 'Zurück führt zum Tag');
  await p.goBack(); await p.waitForTimeout(300);
  assert.equal(await p.locator('#view-workout').isVisible(), true, 'dann zum Training');
});

check('Statistik › Fortschritt: Wochenstand mit Nachhol-Erkennung, Vorwoche/Ø4Wo/KW-Vergleich, Wechsel zu Übungen & Kontrast', async (p) => {
  await open(p); await closeChangelog(p);
  await p.evaluate(() => new Promise((res, rej) => {
    const rq = indexedDB.open('IronlogTestDB', 1);
    rq.onsuccess = () => {
      const db = rq.result;
      const tx = db.transaction(['splits', 'sessions', 'meta'], 'readwrite');
      tx.objectStore('splits').getAll().onsuccess = (e) => {
        const splits = e.target.result;
        const push = splits.find((s) => /Push/.test(s.name));
        const pull = splits.find((s) => /Pull/.test(s.name));
        const toIsoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const now = new Date();
        const wd = now.getDay() || 7;
        const curMon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (wd - 1), 12);
        const shift = (base, days) => toIsoLocal(new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, 12));
        const kw16Mon = '2026-04-13';

        const mk = (id, date, sp, entries) => ({ id, date, timestamp: new Date(`${date}T12:00:00Z`).getTime(), splitId: sp.id, splitName: sp.name, isRestDay: false, entries });
        const pushItems = push.items.slice(0, 3);
        const sess = [
          // KW 16 (Vergleichswoche)
          mk('e2e_kw16', kw16Mon, push, [
            { exerciseId: pushItems[0].exerciseId, machineId: pushItems[0].defaultMachineId, sets: [{ weight: 8, reps: 10 }, { weight: 8, reps: 10 }] },
            { exerciseId: pushItems[2].exerciseId, machineId: pushItems[2].defaultMachineId, sets: [{ weight: 50, reps: 10 }, { weight: 50, reps: 10 }] }
          ]),
          // Vorwoche
          mk('e2e_prev_push', shift(curMon, -7), push, [
            { exerciseId: pushItems[0].exerciseId, machineId: pushItems[0].defaultMachineId, sets: [{ weight: 10, reps: 8 }, { weight: 10, reps: 8 }] },
            { exerciseId: pushItems[1].exerciseId, machineId: pushItems[1].defaultMachineId, sets: [{ weight: 10, reps: 10 }, { weight: 10, reps: 10 }] },
            { exerciseId: pushItems[2].exerciseId, machineId: pushItems[2].defaultMachineId, sets: [{ weight: 60, reps: 8 }, { weight: 60, reps: 8 }] }
          ]),
          mk('e2e_prev_pull', shift(curMon, -6), pull, [
            { exerciseId: pull.items[0].exerciseId, machineId: pull.items[0].defaultMachineId, sets: [{ weight: 12, reps: 10 }, { weight: 12, reps: 10 }] }
          ]),
          // Aktuelle Woche: Montag geskippt, am Mittwoch nachgeholt
          { id: 'e2e_cur_skip', date: shift(curMon, 0), timestamp: 100, splitId: push.id, splitName: push.name, isRestDay: true, skipKind: 'skip', entries: [] },
          mk('e2e_cur_wed', shift(curMon, 2), push, [
            { exerciseId: pushItems[0].exerciseId, machineId: pushItems[0].defaultMachineId, sets: [{ weight: 10, reps: 9 }, { weight: 10, reps: 9 }] },
            { exerciseId: pushItems[1].exerciseId, machineId: pushItems[1].defaultMachineId, sets: [{ weight: 10, reps: 9 }, { weight: 10, reps: 9 }] },
            { exerciseId: pushItems[2].exerciseId, machineId: pushItems[2].defaultMachineId, sets: [{ weight: 65, reps: 8 }, { weight: 65, reps: 8 }] }
          ])
        ];
        for (const s of sess) tx.objectStore('sessions').put(s);
        tx.objectStore('meta').put({ key: 'seenChangelogV2', value: true });
      };
      tx.oncomplete = () => { db.close(); res(); };
      tx.onerror = rej;
    };
    rq.onerror = rej;
  }));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);

  await toTab(p, 'stats');
  // Test-Mittwoch kann in der Zukunft liegen: bis dahin zeigt die App die letzte Woche, deshalb ausdrücklich vorblättern
  if (!/Diese Woche/.test(await p.locator('#week-title').innerText())) { await p.locator('[data-act="stats-week"][data-dir="1"]').click(); await p.waitForTimeout(250); }
  await p.locator('[data-act="stats-page"][data-v="week"]').first().click(); await p.waitForTimeout(300);

  const txt = await p.locator('#view-stats').innerText();
  assert.match(txt, /nachgeholt/);
  assert.match(txt, /\+5 kg|\+2 Wdh\./);
  assert.equal(/1RM/i.test(txt), false, 'Wochenvergleich arbeitet ohne geschätztes Maximum');
  assert.ok(await p.locator('.mcmp').count() >= 1);

  // Eine Übung: beide Wochen Satz für Satz
  await p.locator('[data-act="week-item"]').first().click(); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /Volumen [+−±]/);
  assert.equal(await top(p).locator('.cmp-two > div').count(), 2);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // Schnitt der vier Wochen davor und eine bestimmte Woche (KW 16)
  const base = async (v) => { await p.locator('[data-act="week-base"]').click(); await p.waitForTimeout(300); await top(p).locator(`[data-value="${v}"]`).click(); await p.waitForTimeout(350); return p.locator('[data-act="week-base"]').innerText(); };
  assert.match(await base('avg4'), /Schnitt der 4 Wochen/);
  assert.match(await base('2026-04-13'), /Woche 16/);

  // Kontrast auf befülltem Wochenstand in allen 9 Farbschemata prüfen (nach 170-ms-Farbübergang)
  for (const t of ['graphit', 'ozean', 'violett', 'limette', 'rot', 'gelb', 'orange', 'papier', 'sand']) {
    await p.evaluate((id) => {
      if (id === 'graphit') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', id);
      if (id === 'papier' || id === 'sand') document.documentElement.setAttribute('data-kind', 'light');
      else document.documentElement.removeAttribute('data-kind');
    }, t);
    await p.waitForTimeout(350);
    assert.deepEqual(await p.evaluate(domContrast, '#view-stats'), [], `Wochenstand Kontrast ${t}`);
  }
  await p.evaluate(() => { document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-kind'); });
  await p.waitForTimeout(350);

  // Übungsverlauf: Diagramm, Bestwerte und Einheiten
  await p.click('#appbar .bar-back'); await p.waitForTimeout(250);
  await p.locator('.srow, [data-act="stats-page"][data-v="exercises"]').first().click(); await p.waitForTimeout(300);
  if (!(await p.locator('#prog-chart').count())) { await p.locator('.srow').first().click(); await p.waitForTimeout(300); }
  assert.equal(await p.locator('#prog-chart').count(), 1);
  assert.match(await p.locator('#view-stats').innerText(), /Bestwerte[\s\S]*Einheiten/);

  // Schmale Breite 320px ohne Überlauf
  await p.setViewportSize({ width: 320, height: 700 });
  for (const v of ['week', 'muscles', 'sessions']) {
    await openStats(p, v);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, v);
  }
});

check('Körpergewicht-Übungen: nachträglich bearbeiten, variable Prozente, Basis/Zusatz/Gesamt & Kontrast', async (p) => {
  await open(p);
  await closeChangelog(p);

  // 1. Körpergewicht (80 kg) unter Körper eintragen
  await toTab(p, 'body');
  await p.click('[data-act="body-checkin"]'); await p.waitForTimeout(350);
  await top(p).locator('#bc-kg').fill('80');
  await top(p).locator('form button[type="submit"]').click(); await p.waitForTimeout(450);

  // 2. Bestehende Übung nachträglich bearbeiten (100 % & 1,5 kg Standard, optional +1 kg Gürtel, keine Preset-%-Chips)
  await p.click('.tab[data-tab="plan"]'); await p.waitForTimeout(250);
  await p.click('[data-act="plan-library"]'); await p.waitForTimeout(300);
  await p.locator('[data-act="lib-open"]').first().click(); await p.waitForTimeout(300);
  await p.locator('[data-act="lib-edit-ex"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('input[name="bodyweight"]').check(); await p.waitForTimeout(150);
  assert.equal(await top(p).locator('input[name="bwPct"]').inputValue(), '100');
  assert.equal(await top(p).locator('input[name="bwClothingKg"]').inputValue(), '1,5');
  assert.equal(await top(p).locator('.bw-subfields button').count(), 0, 'keine Preset-%-Knöpfe');
  assert.match(await top(p).locator('[data-bw-preview]').innerText(), /81,5 kg/);
  await top(p).locator('input[name="bwBelt"]').check(); await p.waitForTimeout(150);
  assert.match(await top(p).locator('[data-bw-preview]').innerText(), /82,5 kg/);
  await top(p).locator('form button[type="submit"]').click(); await p.waitForTimeout(350);

  // 3. Neue Übung „Push-Ups“ mit freiem Prozentwert (65 % von 81,5 kg = 53 kg Basis)
  await p.goBack(); await p.waitForTimeout(300);
  await p.click('[data-act="lib-add-ex"]'); await p.waitForTimeout(350);
  await top(p).locator('input[name="name"]').fill('Push-Ups');
  await top(p).locator('input[name="bodyweight"]').check(); await p.waitForTimeout(150);
  await top(p).locator('input[name="bwPct"]').fill('65'); await p.waitForTimeout(150);
  assert.match(await top(p).locator('[data-bw-preview]').innerText(), /53 kg/);
  await top(p).locator('form button[type="submit"]').click(); await p.waitForTimeout(350);

  // 4. Im Training hinzufügen, Zusatzgewicht eintragen & alle 3 Werte + Kontrast in 9 Schemata prüfen
  await p.click('.tab[data-tab="workout"]'); await p.waitForTimeout(300);
  await p.click('[data-act="add-exercise"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-pick]').filter({ hasText: 'Push-Ups' }).first().click(); await p.waitForTimeout(350);

  const card = p.locator('.ex').filter({ hasText: 'Push-Ups' }).first();
  if (!(await card.locator('.set').count())) { await card.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300); }
  await card.scrollIntoViewIfNeeded();
  assert.match(await card.locator('.ex-bw').innerText(), /Körpergewicht 53 kg \(65 % von 81,5\)/);
  assert.match(await card.locator('.set-head').innerText(), /\+ KG|\+ kg/i);

  const s0 = card.locator('.set').nth(0);
  await s0.locator('[data-field="weight"]').fill('10');
  await s0.locator('[data-field="reps"]').fill('12');
  await p.waitForTimeout(250);
  assert.match(await s0.locator('.set-note').innerText(), /^= 63 kg/);
  await s0.locator('.set-check').click(); await p.waitForTimeout(250);

  const s1 = card.locator('.set').nth(1);
  await s1.locator('[data-field="weight"]').fill('0');
  await s1.locator('[data-field="reps"]').fill('15');
  await s1.locator('.set-check').click(); await p.waitForTimeout(300);
  if (!(await card.locator('.set').count())) { await card.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300); }   // fertige Übungen klappen zu
  assert.equal(await s1.locator('[data-field="weight"]').inputValue(), '0');
  assert.equal(await s1.locator('.set-note').count(), 0, 'ohne Zusatzgewicht keine Rechenzeile');

  for (const t of ['graphit', 'ozean', 'violett', 'limette', 'rot', 'gelb', 'orange', 'papier', 'sand']) {
    await p.evaluate((id) => {
      if (id === 'graphit') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', id);
      if (id === 'papier' || id === 'sand') document.documentElement.setAttribute('data-kind', 'light');
      else document.documentElement.removeAttribute('data-kind');
    }, t);
    await p.waitForTimeout(350);
    await p.waitForFunction(() => !document.getAnimations().some((x) => x instanceof CSSTransition));      // unter Last dauert der Farbübergang länger
    assert.deepEqual(await p.evaluate(domContrast, '#view-workout'), [], `BW-Training Kontrast ${t}`);
  }
  await p.evaluate(() => { document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-kind'); });
  await p.waitForTimeout(350);

  await p.setViewportSize({ width: 320, height: 700 });
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(150);

  // 5. Abschließen, im Verlauf alle 3 Werte prüfen & beim Bearbeiten reines Zusatzgewicht zurückerhalten
  await p.click('[data-act="finish"]'); await p.waitForTimeout(450);
  const finChoice = top(p).locator('[data-choice="checked"], [data-choice="all"]');
  if (await finChoice.count()) { await finChoice.first().click(); await p.waitForTimeout(450); }
  await openStats(p, 'sessions');
  await p.locator('.srec').first().click(); await p.waitForTimeout(400);
  const logTxt = (await top(p).innerText()).replace(/\s+/g, ' ');
  assert.match(logTxt, /63 \(\+10\) × 12 · 53 (\(\+0\) )?× 15 kg/);
  await top(p).locator('[data-day-open]').first().click(); await p.waitForTimeout(450);
  const editCard = p.locator('#view-workout .ex').filter({ hasText: 'Push-Ups' }).first();
  await editCard.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300);
  assert.match(await editCard.locator('.ex-bw').innerText(), /53 kg/);
  assert.equal(await editCard.locator('.set').nth(0).locator('[data-field="weight"]').inputValue(), '10');
  assert.equal(await editCard.locator('.set').nth(1).locator('[data-field="weight"]').inputValue(), '0');
});

check('Doppeltipp trifft nichts Nachgerücktes: Fenster zu ohne Reiterwechsel', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  const meals = () => p.locator('.meal').count();
  const before = await meals();
  await p.locator('.meal-head').first().click(); await p.waitForTimeout(400);
  // „Mahlzeit löschen“ liegt genau über der Leiste mit den Reitern
  const b = await top(p).locator('[data-value="delete"]').boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2;
  assert.ok(await p.evaluate(([x, y]) => { const r = document.querySelector('.tabbar').getBoundingClientRect(); return y > r.top && y < r.bottom && x > r.left; }, [x, y]));
  await p.mouse.click(x, y); await p.waitForTimeout(150); await p.mouse.click(x, y); await p.waitForTimeout(400);
  assert.equal(await meals(), before - 1);
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'nutrition', 'der zweite Tipp wechselt nicht den Reiter');
  await p.locator('.tab[data-tab="body"]').click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'body', 'danach geht es normal weiter');
}, { hasTouch: true });

check('Körpergewicht: Kopieren nimmt nur das Zusatzgewicht, Tauschen in alter Einheit rechnet es nicht weiter mit', async (p) => {
  await openDemo(p);
  const dips = p.locator('.ex', { hasText: 'Dips' });
  await dips.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300);
  const extra = await dips.locator('[data-field="weight"]').first().getAttribute('placeholder');
  await dips.locator('[data-act="set-menu"]').first().click(); await p.waitForTimeout(300);
  await top(p).locator('[data-value="copy"]').click(); await p.waitForTimeout(350);
  assert.deepEqual(await dips.locator('[data-field="weight"]').evaluateAll((l) => l.map((i) => i.value)), ['', extra]);
  await p.locator('.toast-action').click(); await p.waitForTimeout(300);
  assert.deepEqual(await dips.locator('[data-field="weight"]').evaluateAll((l) => l.map((i) => i.value)), ['', ''], 'Rückgängig');
  // letzte gespeicherte Einheit mit Dips: Übung tauschen, dann zählt nur die eingetragene Last
  await p.click('[data-act="pick-day"][data-date="2026-12-14"]').catch(() => {});
  const id = await p.evaluate(async () => { const { S } = await import('/js/state.js'); const { draftFromSession } = await import('/js/training-logic.js'); const { renderView } = await import('/js/ui.js'); const s = S.sessions.find((x) => x.entries.some((e) => e.exerciseId === 'ex_dips')); S.draft = draftFromSession(s); renderView('workout'); return s.id; });
  await p.waitForTimeout(300);
  await dips.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300);
  await dips.locator('[data-act="entry-menu"]').click(); await p.waitForTimeout(300);
  await top(p).locator('[data-value="swap"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-pick]', { hasText: 'Hammer Curls' }).first().click(); await p.waitForTimeout(400);
  await top(p).locator('[data-confirm="yes"]').click(); await p.waitForTimeout(400);
  const set = p.locator('.ex.is-open .set').first();
  await set.locator('[data-field="weight"]').fill('14'); await set.locator('[data-field="reps"]').fill('10');
  await set.locator('.set-check').click(); await p.waitForTimeout(300);
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(80);
    const over = await p.locator('.save-bar .btn').evaluateAll((list) => list.map((b) => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(); const k = b.getBoundingClientRect(); return Math.min(t.left - k.left, k.right - t.right); }));
    assert.ok(over.every((x) => x >= 6), `Text passt in die Knöpfe bei ${width}: ${over}`);
  }
  await p.locator('.save-bar [data-act="finish"]').click(); await p.waitForTimeout(400);
  const all = top(p).locator('[data-choice="all"], [data-choice="checked"]');
  if (await all.count()) { await all.first().click(); await p.waitForTimeout(400); }
  assert.equal(await p.evaluate(async (sid) => { const { S } = await import('/js/state.js'); return S.sessions.find((x) => x.id === sid).entries.find((e) => /hammer/i.test(e.exerciseId)).sets[0].weight; }, id), 14);
});

check('Uhr nach langer Lücke: Der nächste Haken lässt sie weiterlaufen, von Hand angehalten bleibt angehalten', async (p) => {
  await openDemo(p);
  const haken = async (idle) => {
    await p.evaluate(async (x) => { const { S } = await import('/js/state.js'); delete S.draft.timerStartedAt; S.draft.timerElapsed = 1200; if (x) S.draft.timerIdle = true; else delete S.draft.timerIdle; }, idle);
    await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(400);
    return p.evaluate(async () => { const { S } = await import('/js/state.js'); return [Boolean(S.draft.timerStartedAt), S.draft.timerElapsed]; });
  };
  assert.deepEqual(await haken(false), [false, 1200]);
  assert.deepEqual(await haken(true), [true, 1200]);
});

check('Satz-Tabelle: „102,75“ steht auf jeder Breite ganz im Feld, auch mit großer Schrift', async (p) => {
  await openDemo(p);
  await p.locator('.ex.is-open .set-input').first().fill('102,75');
  for (const [width, root] of [[320, 16], [360, 16], [375, 16], [412, 16], [360, 20.8], [412, 25.6]]) {
    await p.setViewportSize({ width, height: 800 });
    const frei = await p.evaluate((px) => {
      document.documentElement.style.setProperty('font-size', `${px}px`, 'important');
      const el = document.querySelector('.ex.is-open .set-input'); const st = getComputedStyle(el);
      const c = document.createElement('canvas').getContext('2d'); c.font = st.font; c.letterSpacing = st.letterSpacing;
      return [el.clientWidth - parseFloat(st.paddingLeft) * 2 - c.measureText('102,75').width, parseFloat(st.fontSize)];
    }, root);
    assert.ok(frei[0] >= 0 && frei[1] >= 16, `${width} px, Schrift ${root}: ${frei}`);
  }
});

check('Nährwerte: „221,2 / 240 g“ und „49,4 / 70 g“ berühren sich auf keiner Breite', async (p) => {
  await openDemo(p); await toTab(p, 'nutrition');
  for (const width of [320, 343, 360, 375, 384, 393, 412, 440]) {
    await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(60);
    const gaps = await p.evaluate(() => {
      const els = [...document.querySelectorAll('.stand-mac .mac-val')]; els.forEach((el, i) => { el.firstChild.data = ['221,2', '149,4', '38,5'][i]; });
      const box = els.map((el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); });
      return [box[1].left - box[0].right, box[2].left - box[1].right, els[2].closest('.stand').getBoundingClientRect().right - box[2].right].map((x) => Math.round(x * 10) / 10);
    });
    assert.ok(gaps.every((g, i) => g >= (i < 2 ? 3 : 0)), `${width} px: ${gaps}`);
  }
});

check('Drop-Stufe nur halb ausgefüllt: Abschließen fragt nach, statt sie still wegzulassen', async (p) => {
  await openDemo(p);
  const set = p.locator('.ex.is-open .set:not(.set--warmup)').last();
  await set.locator('[data-act="set-menu"]').click(); await p.waitForTimeout(300);
  await top(p).locator('[data-value="type:dropset"]').click(); await p.waitForTimeout(350);
  const drop = p.locator('.ex.is-open .set--dropset').last();
  await drop.locator('.set-row [data-field="weight"]').fill('10'); await drop.locator('.set-row [data-field="reps"]').fill('8');
  await drop.locator('.set-check').click(); await p.waitForTimeout(300);
  if (!(await drop.count())) { await p.locator('.ex').first().locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(300); }
  const leer = await drop.locator('.drop-row [data-field="weight"]').evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.notEqual(leer, 'rgba(0, 0, 0, 0)', 'leere Felder bleiben auch im abgehakten Satz als Feld erkennbar');
  await drop.locator('.drop-row [data-field="weight"]').fill('7'); await p.waitForTimeout(200);
  await p.click('[data-act="finish"]'); await p.waitForTimeout(400);
  assert.match(await top(p).innerText(), /Drop-Stufe fehlt eine Zahl/);
  await top(p).locator('[data-choice="back"]').click(); await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => Boolean(document.activeElement.closest('.drop-row')) && document.activeElement.dataset.field), 'reps', 'springt zur leeren Stelle');
});

check('Update: Reißt das Netz ab, bleibt die bisherige Fassung vollständig; später übernimmt die neue auf einmal', async (_, ctx) => {
  const build = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
  let next = false; let broken = false; let dead = false;
  const srv = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (dead || (next && broken && path === '/js/utils.js')) { req.socket.destroy(); return; }
    try {
      let body = await readFile(join(root, path === '/' ? 'index.html' : path));
      if (next && ['/', '/sw.js', '/js/constants.js'].includes(path)) body = body.toString().replaceAll(`${build}-pulse`, '99.0.0-pulse');
      // die neue Fassung passt nur mit ihren eigenen Dateien zusammen
      if (next && path === '/js/utils.js') body = `${body}\nexport const nurNeu = 1;\n`;
      if (next && path === '/js/app.js') body = `import { nurNeu } from './utils.js';\n${body}`;
      res.writeHead(200, { 'Content-Type': TYPES[extname(path === '/' ? 'index.html' : path)] || 'application/octet-stream' }).end(body);
    } catch (_e) { res.writeHead(404).end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const p = await ctx.newPage();
    const running = () => p.evaluate(() => (document.documentElement.classList.contains('is-ready') ? window.IRONLOG.build : 'nicht gestartet'));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForSelector('html.is-ready');
    await p.waitForFunction(() => navigator.serviceWorker.controller); await p.waitForTimeout(300);
    next = true; broken = true;
    await p.reload(); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForTimeout(800);
    assert.equal(await running(), `${build}-pulse`);
    dead = true; await p.reload(); await p.waitForTimeout(800);
    assert.equal(await running(), `${build}-pulse`, 'auch offline startet die bisherige Fassung');
    dead = false; broken = false;
    await p.reload(); await p.waitForSelector('html.is-ready');
    await p.locator('.toast', { hasText: 'Neue Version' }).waitFor({ timeout: 20000 }); await p.waitForTimeout(500);
    await p.reload(); await p.waitForTimeout(800);
    assert.equal(await running(), '99.0.0-pulse');
    dead = true; await p.reload(); await p.waitForTimeout(800);
    assert.equal(await running(), '99.0.0-pulse', 'die neue Fassung liegt vollständig im Handy');
  } finally { srv.closeAllConnections(); srv.close(); }
}, { serviceWorkers: 'allow' });

check('Einstellungen: „Nach Updates suchen“ ist immer da, findet die neue Version und sagt sonst, was los ist', async (_, ctx) => {
  const build = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
  let next = false; let broken = false; let dead = false;
  const srv = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (dead || (next && broken && path === '/js/utils.js')) { req.socket.destroy(); return; }
    try {
      let body = await readFile(join(root, path === '/' ? 'index.html' : path));
      if (next && ['/', '/sw.js', '/js/constants.js'].includes(path)) body = body.toString().replaceAll(`${build}-pulse`, '99.0.0-pulse');
      res.writeHead(200, { 'Content-Type': TYPES[extname(path === '/' ? 'index.html' : path)] || 'application/octet-stream' }).end(body);
    } catch (_e) { res.writeHead(404).end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForSelector('html.is-ready');
    await p.waitForFunction(() => navigator.serviceWorker.controller); await p.waitForTimeout(300);
    await closeChangelog(p); await openData(p);
    const row = p.locator('[data-act="update-check"]');
    const says = (text) => row.locator('.row-sub', { hasText: text }).waitFor({ timeout: 20000 });
    assert.equal((await row.innerText()).trim(), 'Nach Updates suchen');
    await row.click(); await says('Suche läuft'); await says('Du hast die neueste Version');
    await ctx.setOffline(true); await row.click(); await says('Kein Internet'); await ctx.setOffline(false);
    dead = true; await row.click(); await says('Hat nicht geklappt'); dead = false;                 // WLAN da, Server nicht erreichbar
    next = true; broken = true; await row.click(); await says('Hat nicht geklappt');                 // beim Laden abgerissen
    broken = false; await row.click(); await says('Neue Version ist da');
    assert.equal(await p.evaluate(() => window.IRONLOG.build), `${build}-pulse`, 'wechselt nie ungefragt');
    await Promise.all([p.waitForNavigation(), row.click()]); await p.waitForSelector('html.is-ready');
    assert.equal(await p.evaluate(() => window.IRONLOG.build), '99.0.0-pulse');
  } finally { srv.closeAllConnections(); srv.close(); }
}, { serviceWorkers: 'allow' });

check('Alter Eintrag mit 0,3 statt 0,25 Bechern: Liste, Ändern und Kopieren nehmen 0,25', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => {
    const { Nutri } = await import('/js/nutrition-store.js'); const { Storage } = await import('/js/storage.js'); const { todayIso } = await import('/js/utils.js');
    const per100 = { kcal: 267, carbs: 30, protein: 4.2, fat: 14, fiber: 1 };
    Nutri.saveFood({ id: 'eis', name: 'Zz Eis', per100, portions: [{ id: 'pb', label: 'Becher', grams: 406 }], createdAt: 1, updatedAt: 1 });
    await Storage.updateMeta('nutriLog', (l) => [...l, { id: 'alt1', date: todayIso(), time: '12:00', createdAt: 1, foodId: 'eis', name: 'Zz Eis', grams: 101.5, per100, portion: { label: 'Becher', count: 0.3 } }]);
  });
  await p.waitForTimeout(300); await p.reload(); await p.waitForSelector('html.is-ready'); await toTab(p, 'nutrition');
  const row = p.locator('[data-act="nutri-entry"][data-id="alt1"]');
  assert.match(await row.innerText(), /0,25 × Becher · 101,5\sg/);
  await row.click(); await p.waitForTimeout(400);
  assert.deepEqual([await top(p).locator('#namount-f').inputValue(), await top(p).locator('#namount-g').inputValue()], ['0,25', '101,5']);
  await top(p).locator('[data-n="repeat"]').click(); await p.waitForTimeout(500);
  const all = await p.evaluate(async () => { const { Nutri } = await import('/js/nutrition-store.js'); return Nutri.log.filter((e) => e.foodId === 'eis').map((e) => [e.grams, e.portion.count]); });
  assert.deepEqual(all, [[101.5, 0.25], [101.5, 0.25]]);
});

check('Kurzmeldung lässt sich wegwischen, „Rückgängig“ bleibt ein Tipp', async (p) => {
  await openDemo(p);
  const show = () => p.evaluate(async () => { window.__undo = 0; const { toast } = await import('/js/ui.js'); toast('1 Eintrag übernommen', { type: 'success', action: { label: 'Rückgängig', run: () => { window.__undo += 1; } } }); });
  const drag = async (dx, dy, { on = '.toast-msg', steps = 8, slow = 0 } = {}) => {
    const b = await p.locator(on).boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= steps; i++) { await p.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps); if (slow) await p.waitForTimeout(slow); }
    await p.mouse.up(); await p.waitForTimeout(350);
  };
  const there = () => p.locator('.toast').count();
  for (const [dx, dy] of [[160, 0], [-160, 0], [0, 60]]) { await show(); await p.waitForTimeout(350); await drag(dx, dy); assert.equal(await there(), 0, `weg nach ${dx}/${dy}`); }
  await show(); await p.waitForTimeout(350); const before = await p.locator('.toast').boundingBox();
  await drag(30, 0, { slow: 30 }); assert.equal(await there(), 1, 'zu kurz: bleibt');
  assert.equal(Math.round((await p.locator('.toast').boundingBox()).x), Math.round(before.x), 'und sitzt wieder an seinem Platz');
  await drag(-140, 0, { on: '.toast-action' }); assert.equal(await there(), 0); assert.equal(await p.evaluate(() => window.__undo), 0, 'Wischen löst nichts aus');
  await show(); await p.waitForTimeout(350); await p.locator('.toast-action').click(); assert.equal(await p.evaluate(() => window.__undo), 1);
});

const logOf = (p) => p.evaluate(() => new Promise((res) => {
  const rq = indexedDB.open('IronlogTestDB', 1);
  rq.onsuccess = () => { const db = rq.result; const g = db.transaction('meta').objectStore('meta').getAll(); g.onsuccess = () => { db.close(); const m = Object.fromEntries(g.result.map((x) => [x.key, x.value])); res({ log: m.nutriLog || [], goals: m.nutriGoals || [] }); }; };
}));
check('Suche mit Menge: „skyr 250“ im Dialog übernommen, „250 g skyr“ mit einem Tipp eingetragen, Rückgängig', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(450);
  await top(p).locator('[data-n-input="q"]').fill('skyr 250'); await p.waitForTimeout(150);
  const row = top(p).locator('.pick-row').first();
  assert.match((await row.innerText()).replace(/\s+/g, ' '), /Skyr Natur.*250 g · 158 kcal/);
  await row.locator('.pick-food').click(); await p.waitForTimeout(500);
  assert.equal(await top(p).locator('#namount-g').inputValue(), '250');
  await top(p).locator('[data-act="layer-close"]').first().click(); await p.waitForTimeout(450);

  const n = (await logOf(p)).log.length;
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(450);
  await top(p).locator('[data-n-input="q"]').fill('250 g skyr'); await p.waitForTimeout(150);
  await top(p).locator('.pick-add').first().click(); await p.waitForTimeout(500);
  const log = (await logOf(p)).log;
  assert.equal(log.length, n + 1);
  const e = log.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
  assert.equal(e.name, 'Skyr Natur'); assert.equal(e.grams, 250);
  await p.locator('.toast button', { hasText: 'Rückgängig' }).last().click(); await p.waitForTimeout(400);
  assert.equal((await logOf(p)).log.length, n);
});

check('Ziel ausrechnen: Vorschlag aus dem Verbrauch, übernehmen, rückgängig', async (p) => {
  await openDemo(p);
  await toTab(p, 'body');
  const before = (await logOf(p)).goals;
  await p.click('#view-body [data-act="goal-plan"]'); await p.waitForTimeout(450);
  assert.equal(await top(p).locator('[data-gp="dir"][data-v="lose"]').getAttribute('aria-pressed'), 'true');   // Zielgewicht liegt darunter
  await top(p).locator('[data-gp="pace"][data-v="0"]').click(); await p.waitForTimeout(150);
  const kcal = async () => (await top(p).locator('tr[data-k="kcal"] td b').allInnerTexts()).map((t) => Number(t.replace(/\D/g, '')));
  const slow = await kcal();
  await top(p).locator('[data-gp="pace"][data-v="2"]').click(); await p.waitForTimeout(150);
  const fast = await kcal();
  assert.equal(slow.length, 2);
  assert.ok(slow[0] - fast[0] >= 500 && slow[0] - fast[0] <= 600, `${slow} ${fast}`);        // 0,5 kg pro Woche = 550 kcal am Tag
  await top(p).locator('[data-gp="take"]').click(); await p.waitForTimeout(450);
  const g = (await logOf(p)).goals;
  assert.equal(g.length, before.length + 1);
  assert.equal(g[g.length - 1].kcal, fast[0]); assert.equal(g[g.length - 1].train.kcal, fast[1]);
  await p.locator('.toast button', { hasText: 'Rückgängig' }).last().click(); await p.waitForTimeout(400);
  const brief = (l) => l.map((x) => [x.from, x.kcal, x.carbs, x.trainOn, (x.train && x.train.kcal) || null]);
  assert.deepEqual(brief((await logOf(p)).goals), brief(before));
});

check('Plan geändert: „Training“ zeigt sofort den Tag laut Plan, auch nach Neustart; Angefangenes bleibt', async (p) => {
  await openDemo(p);                                                                    // Montag = Push
  const title = async () => { await toTab(p, 'workout'); await p.waitForTimeout(250); return (await p.locator('.appbar-title').innerText()).trim(); };
  const setDay = async (name, wd) => {
    await toTab(p, 'plan'); await p.waitForTimeout(200);
    await p.locator('.pday', { hasText: name }).first().click(); await p.waitForTimeout(300);
    await p.click('[data-act="plan-day-menu"]'); await p.waitForTimeout(350);
    await top(p).locator('[data-value="edit"]').click(); await p.waitForTimeout(400);
    await top(p).locator('.wdays-opt', { hasText: wd }).click(); await p.waitForTimeout(100);
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(450);
    await p.locator('.appbar .bar-back').click(); await p.waitForTimeout(350);
  };
  assert.match(await title(), /Push/);
  await setDay('Pull', 'Mo');                                                           // Montag gehört jetzt Pull
  assert.match(await title(), /Pull/);
  await p.waitForTimeout(400); await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  assert.match(await title(), /Pull/, 'auch nach dem Neustart');
  await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(300);
  await setDay('Push', 'Mo');
  assert.match(await title(), /Pull/, 'ein angefangenes Training bleibt stehen');
});

check('Kalorienziel geändert: Körper rechnet sofort mit dem neuen Ziel, nicht mit den Tagen davor', async (p) => {
  await openDemo(p);
  await putMeta(p, [['nutriGoals', [{ from: '2026-09-01', kcal: 3600, carbs: 0, protein: 0, fat: 0, fiber: 0, train: {}, trainOn: false }, { from: '2026-12-17', kcal: 2000, carbs: 0, protein: 0, fat: 0, fiber: 0, train: {}, trainOn: false }]]]);
  await p.clock.setFixedTime(new Date('2026-12-17T17:42:00+01:00'));                    // Donnerstag: Mo bis Mi galt noch das alte Ziel
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  await toTab(p, 'body');
  assert.match(await p.locator('#view-body').innerText(), /Dein Kalorienziel:\s+[−-]\d/, 'weniger Kalorien heißt abnehmen');
  await p.locator('[data-act="body-info"]').click(); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /Im Schnitt 2\.000 kcal am Tag/);
});

check('Netto-Analyse: Nettogewicht wieder geleert → Rohgewicht gilt, Speichern geht', async (p) => {
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['nutriFoods', [{ id: 'f1', name: 'Reis', per100: { kcal: 350 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('.tab[data-tab="nutrition"]');
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(250);
  await top(p).locator('[data-n="net"]').click(); await p.waitForTimeout(250);
  await top(p).locator('#nn-name').fill('Chili');
  await top(p).locator('[data-n="add"]').click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n="pick"]').first().click(); await p.waitForTimeout(250);
  await top(p).locator('[data-n-input="grams"]').last().fill('500');
  await top(p).locator('#nn-net').fill('400'); await p.waitForTimeout(100);
  await top(p).locator('#nn-net').fill(''); await p.waitForTimeout(100);
  assert.match(await top(p).innerText(), /Leer: unverändert/);
  await top(p).locator('[data-submit="save"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('#nn-net').count(), 0, 'gespeichert und geschlossen');
});

check('Kopf an anderen Tagen: Name bricht nur zwischen Wörtern, Datum steht ganz da, Zeit bleibt startbar', async (p) => {
  await openDemo(p);
  for (const width of [412, 384, 360, 320]) {
    await p.setViewportSize({ width, height: 780 });
    await p.locator('.wday').nth(4).click(); await p.waitForTimeout(250);                // Freitag: Schultern & Arme
    const m = await p.evaluate(() => {
      const el = document.querySelector('.bar-pick > span'); const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim()); const day = document.querySelector('.bar-date').getBoundingClientRect(); const box = document.querySelector('#bar-sub').getBoundingClientRect();
      const top = (i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); return Math.round(r.getBoundingClientRect().top); };
      return { text: node.data, first: top(0), last: top(8), cut: el.scrollHeight > el.clientHeight + 4, day: day.left >= box.left - 1 && day.right <= box.right + 1 };
    });
    assert.equal(m.text, 'Schultern & Arme');
    assert.equal(m.first, m.last, `${width}: „Schultern“ steht in einer Zeile`);
    assert.equal(m.cut, false, `${width}: Name ganz lesbar`);
    assert.equal(m.day, true, `${width}: Datum ganz lesbar`);
  }
  // Mitten im Training, über eine Stunde: der Name bleibt lesbar
  await p.click('[data-act="go-today"]'); await p.waitForTimeout(300);
  await p.click('[data-act="choose-split"]'); await p.waitForTimeout(350);
  await top(p).locator('.menu-item', { hasText: 'Schultern' }).first().click(); await p.waitForTimeout(400);
  const t0 = new Date(DEMO_NOW).getTime();
  for (const min of [0, 72]) { await p.clock.setFixedTime(new Date(t0 + min * 60000)); await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(250); }
  await p.clock.setFixedTime(new Date(t0 + 73.5 * 60000));
  await p.click('.tab[data-tab="plan"]'); await p.click('.tab[data-tab="workout"]'); await p.waitForTimeout(300);
  assert.equal(await p.locator('[data-workout-timer]').innerText(), '1:13:30');
  for (const width of [412, 375, 360, 320]) {
    await p.setViewportSize({ width, height: 780 }); await p.waitForTimeout(150);
    const m = await p.evaluate(() => {
      const el = document.querySelector('.bar-pick > span'); const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
      const top = (i) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); return Math.round(r.getBoundingClientRect().top); };
      return [top(0) === top(8), el.scrollHeight <= el.clientHeight + 4, document.documentElement.scrollWidth <= innerWidth];
    });
    assert.deepEqual(m, [true, true, true], `${width}: laufendes Training`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('.wday').nth(4).click(); await p.waitForTimeout(250);
  await p.click('.clock.is-idle'); await p.waitForTimeout(250);
  assert.match(await p.locator('.clock').innerText(), /00:0\d/, 'die Uhr läuft und ist wieder zu sehen');
});

check('Fortschritt: lange Übungsnamen stehen als Titel ganz da', async (p) => {
  await openDemo(p);
  for (const name of ['Overhead Trizeps Extensions', 'Seitheben Kabel (oder Maschine)']) {
    await openStats(p, 'exercises');
    await p.locator('#view-stats .row', { hasText: name }).first().click(); await p.waitForTimeout(350);
    for (const width of [412, 320]) {
      await p.setViewportSize({ width, height: 780 }); await p.waitForTimeout(100);
      const m = await p.locator('#bar-title').evaluate((e) => [e.textContent, e.scrollHeight <= e.clientHeight + 4 && e.scrollWidth <= e.clientWidth + 1]);
      assert.deepEqual(m, [name, true], `${width}`);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  }
});

check('Netto: Zutat mit Menge suchen trägt das Gewicht gleich ein; Muskelverteilung mit Komma', async (p) => {
  await openDemo(p); await toTab(p, 'nutrition');
  await p.locator('[data-act="nutri-add"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-n="net"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-n="add"]').click(); await p.waitForTimeout(350);
  await top(p).locator('[data-n-input="q"]').fill('magerquark 500'); await p.waitForTimeout(250);
  await top(p).locator('[data-n="pick"]').first().click(); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('[data-n-input="grams"]').inputValue(), '500');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await openStats(p, 'muscles');
  assert.doesNotMatch(await p.locator('.pair-names').allInnerTexts().then((t) => t.join(' ')), /\d\.\d/);
});

check('Kalender: Skip und krank haben eigene Zeichen, im Monat wie in der Legende', async (p) => {
  await openDemo(p);
  await p.evaluate(() => new Promise((res) => {
    const q = indexedDB.open('IronlogTestDB', 1);
    q.onsuccess = () => { const db = q.result; const tx = db.transaction('sessions', 'readwrite'); const st = tx.objectStore('sessions');
      [['2026-12-02', 'skip'], ['2026-12-05', 'sick']].forEach(([date, skipKind]) => st.put({ id: `m-${date}`, date, timestamp: Date.parse(date), splitId: '', splitName: 'Push', isRestDay: true, skipKind, entries: [] }));
      tx.oncomplete = () => { db.close(); res(); }; };
  }));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await p.click('[data-act="open-calendar"]'); await p.waitForTimeout(450);
  const icons = await p.evaluate(() => { const href = (s) => { const u = document.querySelector(`${s} use`); return u && (u.getAttribute('href') || u.getAttribute('xlink:href')); }; return ['.cal-day.is-skip', '.key-skip', '.cal-day.is-sick', '.key-sick'].map(href); });
  assert.deepEqual(icons, ['#i-skip', '#i-skip', '#i-sick', '#i-sick']);
});

check('Papier: Knöpfe und Suchfeld auf dem Grund heben sich ab', async (p) => {
  await openDemo(p);
  await p.evaluate(() => localStorage.setItem('ironlogtest_theme', 'papier')); await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'plan'); await p.click('[data-act="plan-library"]'); await p.waitForTimeout(300);
  const white = (sel) => p.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
  assert.equal(await white('#lib-search'), 'rgb(255, 255, 255)');
  await p.locator('#view-plan .row', { hasText: 'Brustpresse' }).first().click(); await p.waitForTimeout(300);
  assert.equal(await white('#view-plan .acts .btn:not(.btn--tonal)'), 'rgb(255, 255, 255)');
});

check('Vergessen abzuschließen: Hinweis am nächsten Tag führt zum Training, Zeit endet beim letzten Haken', async (p) => {
  await openDemo(p);
  const t0 = new Date(DEMO_NOW).getTime();
  const total = await p.locator('.set').count();
  for (let i = 0; i < total; i++) { await p.clock.setFixedTime(new Date(t0 + i * 120000)); await p.locator('.ex.is-open .set:not(.is-done) .set-check').first().click(); await p.waitForTimeout(250); }
  await p.waitForTimeout(600);
  await p.clock.setFixedTime(new Date(t0 + 26 * 36e5));
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  const note = p.locator('[data-key="left"]');
  assert.match(await note.innerText(), /Noch nicht abgeschlossen[\s\S]*Push vom Mo/);
  await note.locator('button').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.appbar-title').innerText(), 'Push');
  await p.locator('.workout-actions [data-act="finish"]').click(); await p.waitForTimeout(700);
  const go = top(p).locator('[data-choice="checked"], [data-choice="all"]').first();
  if (await go.count()) { await go.click(); await p.waitForTimeout(700); }
  const saved = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('IronlogTestDB', 1); q.onsuccess = () => { q.result.transaction('sessions').objectStore('sessions').getAll().onsuccess = (e) => { q.result.close(); res(e.target.result.sort((x, y) => y.timestamp - x.timestamp)[0]); }; }; }));
  assert.equal(saved.date, '2026-12-14');
  assert.equal(saved.duration, (total - 1) * 120);
  await p.click('.tab[data-tab="plan"]'); await p.click('.tab[data-tab="workout"]'); await p.waitForTimeout(300);
  await p.click('[data-act="go-today"]'); await p.waitForTimeout(300);
  assert.equal(await p.locator('[data-key="left"]').count(), 0, 'danach ist der Hinweis weg');
});

check('Freies Training: leer anfangen statt „Heute ist Pause“, ein entfernter Satz bringt beim Rückgängigmachen die Zeit zurück', async (p) => {
  await openDemo(p);
  await p.click('[data-act="choose-split"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="free"]').click(); await p.waitForTimeout(400);
  assert.match(await p.locator('.appbar').innerText(), /Freies Training/);
  assert.equal(await p.locator('.rest').count(), 0);
  assert.equal(await p.locator('[data-act="add-exercise"]').count(), 1);
  assert.equal(await p.locator('.no-train').count(), 0);
  await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(400);
  assert.match(await p.locator('.appbar').innerText(), /Freies Training/, 'auch nach einem Neustart');
  await p.click('[data-act="choose-split"]'); await p.waitForTimeout(350);
  await top(p).locator('.menu-item', { hasText: 'Push' }).first().click(); await p.waitForTimeout(400);
  await p.locator('.ex.is-open .set-check').first().click(); await p.waitForTimeout(300);
  await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + 300000));
  await p.locator('.ex.is-open .set.is-done .set-chip').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-value="remove"]').click(); await p.waitForTimeout(350);
  await p.locator('.toast-action').click(); await p.waitForTimeout(350);
  assert.equal(await p.locator('[data-workout-timer]').innerText(), '05:00');
});

check('Schnell-Gericht mit Viertel-Portion: Öffnen und Speichern ändert die Kalorien nicht', async (p) => {
  await openDemo(p);
  const per100 = { kcal: 2400, carbs: 300, protein: 90, fat: 80, fiber: 12 };
  await putMeta(p, [
    ['nutriFoods', [{ id: 'fp', name: 'Familienpizza', kind: 'recipe', quick: true, per100, portions: [] }]],
    ['nutriLog', [{ id: 'q1', date: '2026-12-14', time: '12:00', name: 'Familienpizza', grams: 25, quick: true, foodId: 'fp', portion: { label: 'Portion', count: 0.25 }, per100 }]]
  ]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'nutrition');
  assert.match(await p.locator('.nrow').innerText(), /0,25 Portionen\s+600 kcal/);
  await p.locator('.nrow-main').click(); await p.waitForTimeout(350);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(350);
  assert.match(await p.locator('.nrow').innerText(), /0,25 Portionen\s+600 kcal/);
});

check('Umfänge: einzeln gemessene Seite steht neben dem jüngeren gemeinsamen Wert, nicht neben einem alten', async (p) => {
  await openDemo(p);
  await putMeta(p, [['bodyWeights', [
    { id: 'a', date: '2026-12-10', m: { armL_r: 36.5, armR_r: 36.9 } }, { id: 'b', date: '2026-12-12', m: { arm_r: 38 } }, { id: 'c', date: '2026-12-13', kg: 81, m: { armL_r: 37.2 } }]]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  assert.match((await p.locator('.mline[data-k="arm"] b').innerText()).replace(/\s+/g, ' '), /L 37,2 R 38/);
});

check('Übung unten aufklappen: Sie rückt ganz ins Bild, die letzte Satzzeile liegt nicht hinter der Leiste', async (p) => {
  await openDemo(p);
  for (const [width, height] of [[360, 740], [412, 860]]) {
    await p.setViewportSize({ width, height });
    for (const name of ['Brustpresse', 'Seitheben']) {
      const ex = p.locator('.ex', { hasText: name });
      await ex.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().bottom - document.querySelector('.tabbar').getBoundingClientRect().top + 4)); await p.waitForTimeout(350);
      await ex.locator('[data-act="toggle-entry"]').click(); await p.waitForTimeout(400);
      const r = await ex.evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top - document.querySelector('#appbar').getBoundingClientRect().bottom), Math.round(document.querySelector('.tabbar').getBoundingClientRect().top - b.bottom)]; });
      assert.equal(r[0] >= 0 && r[1] >= 0, true, `${name} bei ${width} px: oben ${r[0]}, unten ${r[1]}`);
    }
  }
});
check('Zugeklappte Übung: Vor dem Haken steht alles da, was er speichert, auch Partials und Drop-Stufen', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => {
    const { S } = await import('./js/state.js');
    for (const s of S.sessions) for (const e of s.entries || []) if (e.exerciseId === 'ex_chest_press') { const l = e.sets[e.sets.length - 1]; Object.assign(l, { type: 'dropset', weight: 67.5, reps: 9, partials: 2, drops: [{ weight: 52.5, reps: 8 }, { weight: 37.5, reps: 10 }] }); }
    const c = S.draft.entries.find((e) => e.exerciseId === 'ex_chest_press'); Object.assign(c.sets[c.sets.length - 1], { type: 'dropset', drops: [{ weight: '', reps: '' }, { weight: '', reps: '' }] });
  });
  await p.setViewportSize({ width: 360, height: 800 });
  await toTab(p, 'plan'); await toTab(p, 'workout');
  const ex = p.locator('.ex', { hasText: 'Brustpresse' });
  const werte = (t) => t.replace(/\u00a0/g, ' ').replace(/^.*?(?=[\d,]+ kg ×)/s, '').replace(/ · Bestwert.*$/s, '').trim();
  const n = await p.evaluate(async () => (await import('./js/state.js')).S.draft.entries.find((e) => e.exerciseId === 'ex_chest_press').sets.length);
  let vorher = '';
  for (let i = 0; i < n; i++) {
    vorher = werte(await ex.locator('.ex-sub').innerText());
    if (i === n - 1 && process.env.BILD) await p.screenshot({ path: process.env.BILD });
    await ex.locator('[data-act="quick-set"]').click(); await p.waitForTimeout(400);
    assert.equal(werte(await p.locator('.toast').last().locator('span, p, div').first().innerText()), vorher);
  }
  assert.equal(vorher, '67,5 kg × 9+2 ↓ 52,5 × 8 ↓ 37,5 × 10');
  const satz = await p.evaluate(async () => { const e = (await import('./js/state.js')).S.draft.entries.find((x) => x.exerciseId === 'ex_chest_press'); return e.sets[e.sets.length - 1]; });
  assert.deepEqual([satz.weight, satz.reps, satz.partials, satz.drops.map((d) => `${d.weight}×${d.reps}`)], ['67,5', '9', 2, ['52,5×8', '37,5×10']]);
  assert.match(await ex.locator('.ex-sub').innerText(), /9\+2 ↓\s52,5\s×\s8 ↓\s37,5\s×\s10$/, 'auch danach zu sehen');
  // Körpergewicht: abgelegt bis zum reinen Körpergewicht, das Feld bleibt leer
  await p.evaluate(async () => { const e = (await import('./js/state.js')).S.draft.entries.find((x) => x.exerciseId === 'ex_dips'); Object.assign(e.sets[0], { type: 'dropset', weight: '20', reps: '8', partials: 0, drops: [{ weight: '', reps: '6' }] }); });
  await toTab(p, 'plan'); await toTab(p, 'workout');
  assert.match(await p.locator('.ex', { hasText: 'Dips' }).locator('.ex-sub').innerText(), /\+20 kg × 8 ↓\sKörper\s×\s6/);
  await p.evaluate(async () => { const e = (await import('./js/state.js')).S.draft.entries.find((x) => x.exerciseId === 'ex_dips'); e.sets[0].drops[0].weight = '5x'; });
  await toTab(p, 'plan'); await toTab(p, 'workout');
  assert.doesNotMatch(await p.locator('.ex', { hasText: 'Dips' }).locator('.ex-sub').innerText(), /↓/, 'Unlesbares wird nicht gespeichert, also auch nicht gezeigt');
  // schmal: auch lange Lasten ganz zu sehen
  await p.evaluate(async () => { const e = (await import('./js/state.js')).S.draft.entries.find((x) => x.exerciseId === 'ex_dips'); Object.assign(e.sets[0], { type: 'normal', weight: '-112,5', reps: '10', partials: 1, drops: [] }); });
  for (const width of [320, 360]) {
    await p.setViewportSize({ width, height: 800 }); await toTab(p, 'plan'); await toTab(p, 'workout');
    const cut = await p.locator('.ex-sub > span').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().right > e.closest('.ex-toggle').getBoundingClientRect().right + 1).map((e) => e.textContent));
    assert.deepEqual(cut, [], `bei ${width} px abgeschnitten`);
  }
});

check('Dropsatz mit drei Stufen: im Verlauf der Übung bleibt jede Zahl ganz im Bild', async (p) => {
  await openDemo(p);
  await p.evaluate(async () => {
    const { S } = await import('./js/state.js');
    for (const s of S.sessions) for (const e of s.entries || []) if (e.exerciseId === 'ex_chest_press') { const l = e.sets[e.sets.length - 1]; Object.assign(l, { type: 'dropset', weight: 102.5, reps: 12, partials: 3, drops: [{ weight: 82.5, reps: 12 }, { weight: 62.5, reps: 12 }, { weight: 42.5, reps: 15 }] }); }
  });
  await toTab(p, 'stats');
  await p.click('[data-act="stats-page"][data-v="exercises"]'); await p.waitForTimeout(300);
  await p.locator('.srow', { hasText: 'Brustpresse' }).first().click(); await p.waitForTimeout(400);
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(100);
    const r = await p.evaluate(() => { const all = [...document.querySelectorAll('.view:not([hidden]) .sets span')]; return [all.filter((e) => e.textContent.startsWith('↓')).length, all.filter((e) => { const c = e.closest('.sets').parentElement.getBoundingClientRect(); return e.getBoundingClientRect().right > c.right + 1; }).length]; });
    assert.equal(r[0] >= 3, true, `${r[0]} Dropstufen zu sehen`);
    assert.equal(r[1], 0, `bei ${width} px ragt ein Satz hinaus`);
  }
});

check('Schnell eintragen nur mit Makros: Kalorien werden gerechnet statt still 0 gespeichert', async (p) => {
  await openDemo(p); await toTab(p, 'nutrition');
  await openQuick(p); await p.waitForTimeout(300);
  await top(p).locator('[data-n-input="name"]').fill('Nur Makros');
  for (const [k, v] of [['carbs', '20'], ['protein', '30'], ['fat', '10']]) await top(p).locator(`input[data-k="${k}"]`).fill(v);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  assert.match(await p.locator('.nrow', { hasText: 'Nur Makros' }).innerText(), /290 kcal/);
});

check('Nährwerte aus Text: Der Prüfdialog sagt, was gezählt wurde, und schaltet mit einem Tipp auf die andere Lesart um', async (p) => {
  await openDemo(p);
  await p.goto(`${BASE}index.html?share_text=${encodeURIComponent('Burger 600 kcal, 30 g Eiweiß\nPommes 400 kcal\nCola 200 kcal')}`); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(700);
  const kcal = () => top(p).locator('input[data-k="kcal"]').inputValue();
  assert.equal(await kcal(), '1200');
  assert.match(await top(p).locator('.nread').innerText(), /Zusammengezählt: Burger\s600, Pommes\s400, Cola\s200/);
  assert.equal(await top(p).locator('.panel').evaluate((e) => getComputedStyle(e).outlineStyle), 'none', 'kein Rahmen um das Fenster');
  await top(p).locator('[data-n="other"]').click(); await p.waitForTimeout(200);
  assert.equal(await kcal(), '600');
  await top(p).locator('[data-n="other"]').click(); await p.waitForTimeout(200);
  assert.equal(await kcal(), '1200', 'und wieder zurück');
  assert.equal(await top(p).locator('input[data-k="protein"]').inputValue(), '30');
});

check('Aus Versehen geschlossen: Maße und Produkt kommen mit einem Tipp zurück, das Zielgewicht hat Rückgängig', async (p) => {
  await openDemo(p); await toTab(p, 'body');
  await p.locator('[data-act="body-measure"]').first().click(); await p.waitForTimeout(400);
  await top(p).locator('[data-k="waist_r"]').fill('87,5');
  await p.keyboard.press('Escape'); await p.waitForTimeout(450);
  assert.match(await p.locator('.toast').last().innerText(), /Nicht gespeichert/);
  await p.locator('.toast button', { hasText: 'Weiter eintragen' }).click(); await p.waitForTimeout(450);
  assert.equal(await top(p).locator('[data-k="waist_r"]').inputValue(), '87,5');
  await top(p).locator('button[type=submit]').click(); await p.waitForTimeout(450);
  assert.equal(await p.locator('.toast', { hasText: 'Nicht gespeichert' }).count(), 0, 'nach dem Speichern keine Meldung');

  await p.locator('[data-act="weight-goals"]').click(); await p.waitForTimeout(400);
  const target = top(p).locator('[data-n="target"]').first();
  const before = (await target.innerText()).replace(/\s+/g, ' ');
  await target.click(); await p.waitForTimeout(400);
  await top(p).locator('input[name="kg"]').fill('150'); await top(p).locator('button[type=submit]').click(); await p.waitForTimeout(450);
  assert.match(await top(p).innerText(), /150/);
  await p.locator('.toast button', { hasText: 'Rückgängig' }).click(); await p.waitForTimeout(400);
  assert.equal((await top(p).locator('[data-n="target"]').first().innerText()).replace(/\s+/g, ' '), before);
});

check('Schnellstart: Symbol-Kurzwege und geteilter Text landen im richtigen Dialog, Adresse wird gesäubert', async (p) => {
  await openDemo(p);
  const go = async (query) => { await p.goto(`${BASE}index.html?${query}`); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(700); };
  await go('go=weight');
  assert.equal(new URL(p.url()).search, '');
  assert.equal(await p.locator('.tab.is-active').getAttribute('data-tab'), 'body');
  assert.equal(await top(p).locator('input').count() > 0, true);
  await go('go=food');
  assert.equal(await top(p).locator('[data-n-input="q"]').count(), 1);
  await go('go=scan');
  assert.match(await top(p).locator('.panel-title, h2').first().innerText(), /scan/i, 'der Scanner öffnet sich');
  await go('go=quatsch');
  assert.equal(await p.locator('#sheet-root .layer.is-open').count(), 0);
  await go(`share_title=Linsensuppe&share_text=${encodeURIComponent('Kalorien: 520\nKohlenhydrate: 60\nEiweiß: 28\nFett: 14\nBallaststoffe: 12')}`);
  assert.equal(await top(p).locator('input[data-k="kcal"]').inputValue(), '520');
  assert.equal(await top(p).locator('input[data-k="protein"]').inputValue(), '28');
  await go('share_text=Hallo%20Welt');
  assert.equal(await top(p).locator('#np-text').inputValue(), 'Hallo Welt');
  const m = JSON.parse(await readFile(join(root, 'manifest.webmanifest'), 'utf8'));
  for (const s of m.shortcuts) { await readFile(join(root, s.icons[0].src)); assert.match(s.url, /\?go=(food|scan|weight)$/); }
});

check('Maße eintragen: Unterschied zum letzten Wert steht beim Tippen im Feld', async (p) => {
  await openDemo(p);
  await toTab(p, 'body');
  await p.locator('.acts button', { hasText: 'Maße' }).click(); await p.waitForTimeout(350);
  const field = top(p).locator('[data-n-input="m"][data-k="neck"], [data-n-input="m"]').filter({ visible: true });
  let i = 0;
  while (!(await field.nth(i).getAttribute('placeholder'))) i++;                      // erstes Maß mit einem alten Wert
  const f = field.nth(i);
  const old = Number((await f.getAttribute('placeholder')).replace(',', '.'));
  const height = () => f.evaluate((el) => el.offsetHeight);                       // ohne Rundungsreste der Öffnungsanimation
  const before = await height();
  await f.fill(String(Math.round((old + 1.3) * 10) / 10).replace('.', ','));
  const cell = p.locator('.bm-cell', { has: p.locator(`[data-k="${await f.getAttribute('data-k')}"]`) });
  assert.match(await cell.innerText(), /\+1,3 cm/);
  assert.equal(await height(), before, 'das Feld springt nicht');
  await f.fill('');
  assert.equal((await cell.innerText()).trim(), '');
});

check('Einheiten: Erledigt, Offen und Quote des Monats', async (p) => {
  await openDemo(p);
  await openStats(p, 'sessions');
  await p.click('[data-act="cal-shift"][data-dir="-1"]'); await p.waitForTimeout(250);
  const [done, rate, open_] = (await p.locator('.month-sum b').allInnerTexts()).map((x) => parseInt(x, 10));
  const n = (kind) => p.locator(`#view-stats .cal-day.is-${kind}`).count();
  assert.equal(done, await n('workout'));
  assert.equal(open_, await n('open'));
  assert.equal(rate, Math.round((done / (done + open_ + await n('skip'))) * 100), 'Krank zählt nicht dagegen');
});

check('Ernährung: Eintragen mit Rückgängig, Chip „Text“, Netto-Marke; Portionen enden bei 12', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  const n = await p.locator('.nrow').count();
  await openQuick(p); await p.waitForTimeout(350);
  await top(p).locator('input[data-k="kcal"]').fill('321');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('.nrow').count(), n + 1);
  await p.locator('.toast button', { hasText: 'Rückgängig' }).click(); await p.waitForTimeout(300);
  assert.equal(await p.locator('.nrow').count(), n);
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-n="text"]').click(); await p.waitForTimeout(450);
  assert.equal(await top(p).locator('#np-text').count(), 1);
  await top(p).locator('[data-act="layer-close"]').click(); await p.waitForTimeout(350);
  await p.click('[data-act="nutri-add"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-n="new"]').click(); await p.waitForTimeout(450);
  const add = top(p).locator('[data-n="padd"]');
  for (let i = await top(p).locator('.nfood-portion').count(); i < 12; i++) await add.click();
  assert.equal(await top(p).locator('.nfood-portion').count(), 12);
  assert.equal(await add.isDisabled(), true);
  await top(p).locator('[data-act="layer-close"]').click(); await p.waitForTimeout(350);
  await foodYesterday(p); await p.waitForTimeout(300);
  assert.match(await p.locator('.nrow', { hasText: 'Chili con Carne' }).first().innerText(), /Netto/);
});

check('Plan: Zeile unter dem Titel öffnet „Tag bearbeiten“; Kopfzeile und Woche bei 320 px groß genug zum Tippen', async (p) => {
  await openDemo(p);
  const cal = await p.locator('#bar-lead [data-act="open-calendar"]').boundingBox();
  assert.ok(cal.width >= 44 && cal.height >= 44, `Kalender: ${cal.width} × ${cal.height}`);
  const w = await p.locator('.week .wday').first().evaluate((el) => el.getBoundingClientRect().width);
  assert.ok(w >= 43.5, `Wochentag: ${w} px breit`);
  await toTab(p, 'plan');
  await p.locator('.pday').first().click(); await p.waitForTimeout(300);
  const hit = await p.evaluate(() => {
    const d = document.querySelector('.bar-date').getBoundingClientRect();
    const x = d.left + 20; let n = 0;
    for (let y = d.top - 20; y < d.bottom + 40; y++) if (document.elementFromPoint(x, y)?.closest('.bar-date')) n++;
    return n;
  });
  assert.ok(hit >= 40, `Zeile unter dem Titel: ${hit} px hoch`);
  await p.click('#bar-sub button'); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /Tag bearbeiten/);
}, { viewport: { width: 320, height: 640 } });

check('Gewichtsziel: einmal am Ziel gewogen, der Trend noch nicht: steht mit Datum da, gilt aber nicht als erreicht', async (p) => {
  await p.clock.setFixedTime(new Date('2027-01-16T09:00:00+01:00'));
  await open(p);
  const weights = Array.from({ length: 16 }, (_, i) => ({ id: `w${i}`, date: `2027-01-${String(i + 1).padStart(2, '0')}`, kg: i === 13 ? 78 : Math.round((80.5 - i * 0.05) * 10) / 10 }));
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', weights],
    ['weightGoals', { target: { kg: 78, startKg: 80.5, startDate: '2027-01-01', setAt: '2027-01-01' }, milestones: [] }]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  const say = /Am 14\. Januar zum ersten Mal 78\skg gewogen\. Erreicht ist es, sobald der Trend dort ist\./;
  assert.match(await p.locator('[data-act="weight-goals"]').innerText(), say);
  await p.click('[data-act="weight-goals"]'); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), say);
  assert.equal(await top(p).locator('.wg-row.is-done').count(), 0);
});

check('Schmale Handys: Tabellen, Ziele und Geräteliste passen von 320 bis 375 ganz ins Bild', async (p) => {
  await openDemo(p);
  const fits = async (what) => {
    for (const width of [320, 345, 360, 375]) {
      await p.setViewportSize({ width, height: 780 }); await p.waitForTimeout(150);
      const bad = await p.evaluate(() => {
        const host = [...document.querySelectorAll('#sheet-root .layer.is-open')].pop() || document.querySelector('.view:not([hidden])');
        const out = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('Seite lässt sich quer schieben');
        for (const e of host.querySelectorAll('.panel-body, td, th, .big-foot, .row-sub, .goal-name, .goal-cap')) {
          if (!e.offsetParent) continue;
          if (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1) out.push(`${e.className || e.tagName}: ${e.textContent.trim().slice(0, 30)}`);
        }
        return out;
      });
      assert.deepEqual(bad, [], `${what} bei ${width}`);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  const close = async () => { await top(p).locator('[data-act="layer-close"]').click(); await p.waitForTimeout(350); };
  await toTab(p, 'body');
  await p.locator('[data-act="goal-plan"]').first().click(); await p.waitForTimeout(350); await fits('Ziel ausrechnen'); await close();
  await toTab(p, 'nutrition');
  await p.click('[data-act="nutri-day-info"]'); await p.waitForTimeout(350); await fits('Tageswerte'); await close();
  await toTab(p, 'plan');
  await p.click('[data-act="plan-library"]'); await p.waitForTimeout(300); await fits('Übungen und Geräte');
});

check('Ziel ausrechnen: Der Satz zu Eiweiß und Fett sagt, was wirklich passiert', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  await p.click('[data-act="nutri-more"]'); await p.waitForTimeout(350);
  await top(p).locator('[data-value="goals"]').click(); await p.waitForTimeout(350);
  const text = async () => { await p.locator('[data-act="goal-plan"]').first().click(); await p.waitForTimeout(350); await top(p).locator('[data-gp="dir"][data-v="lose"]').click(); await top(p).locator('[data-gp="pace"][data-v="2"]').click(); return top(p).innerText(); };
  assert.match(await text(), /Eiweiß und Fett bleiben wie bei dir/);
  await top(p).locator('[data-act="layer-close"]').click(); await p.waitForTimeout(350);
  for (const [k, v] of [['protein', '230'], ['fat', '110']]) for (const el of await p.locator(`#view-nutrition input[data-change="nutri-goal"][data-k="${k}"]`).all()) { await el.fill(v); await el.blur(); await p.waitForTimeout(150); }
  const low = await text();
  assert.match(low, /Fett ist niedriger/);
  assert.doesNotMatch(low, /Fett bleiben wie bei dir/);
});

check('Gewichtsziel: einmal am Ziel gewogen zeigt den Anteil nach dem Trend und weiter die Prognose', async (p) => {
  await p.clock.setFixedTime(new Date('2027-01-16T09:00:00+01:00'));
  await open(p);
  const weights = Array.from({ length: 16 }, (_, i) => ({ id: `w${i}`, date: `2027-01-${String(i + 1).padStart(2, '0')}`, kg: i === 15 ? 78 : Math.round((80.5 - i * 0.1) * 10) / 10 }));
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', weights],
    ['weightGoals', { target: { kg: 78, startKg: 80.5, startDate: '2027-01-01', setAt: '2027-01-01' }, milestones: [] }]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  const row = await p.locator('[data-act="weight-goals"]').innerText();
  assert.match(row, /Woche|Tagen/, 'Prognose fehlt');
  assert.match(row, /zum ersten Mal/);
  await p.click('[data-act="weight-goals"]'); await p.waitForTimeout(350);
  const pct = Number(await top(p).locator('.wg-bar').getAttribute('aria-valuenow'));
  assert.ok(pct > 40 && pct < 90, `Balken: ${pct} %`);
  assert.match(await top(p).locator('.wg-prog').innerText(), /im Trend/);
});

check('Wochenvergleich: Körpergewicht zeigt das Zusatzgewicht, die Gesamtlast steht im Fenster', async (p) => {
  await openDemo(p);
  await openStats(p, 'week');
  const dips = p.locator('.cmp', { hasText: 'Dips' }).first();
  for (let i = 0; i < 3 && !await dips.count(); i++) { await p.click('[data-act="stats-week"][data-dir="-1"]'); await p.waitForTimeout(250); }
  const sub = await dips.locator('.row-sub').innerText();
  assert.match(sub, /^(\+[\d,]+ kg|Körper) × \d+/);
  assert.doesNotMatch(sub, /\d{2},?\d* × /);
  await dips.click(); await p.waitForTimeout(350);
  assert.match(await top(p).locator('.cmp-two').innerText(), /[6-9]\d(,\d+)? \(\+/);
  // Die Differenz gehört zu gleichem Körpergewicht, nicht zu den echten Volumen darüber: Das muss dabeistehen
  assert.match(await top(p).innerText(), /\+174 kg\), auf dasselbe Körpergewicht gerechnet/);
});

check('Text-Import: der eingefügte Text steht über den Werten, lässt sich aufklappen und ändern', async (p) => {
  await openDemo(p);
  await toTab(p, 'nutrition');
  const paste = async () => { await p.locator('[data-act="nutri-add"]').first().click(); await p.waitForTimeout(400); await top(p).getByText('Text', { exact: true }).first().click(); await p.waitForTimeout(400); };
  await paste();
  const text = 'Kantine\nBurger 650 kcal\nPommes 230 kcal\nCola 210 kcal\nEis 180 kcal\nKaffee 20 kcal';
  await top(p).locator('textarea').fill(text);
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  const src = top(p).locator('.nsource-text');
  assert.match(await src.innerText(), /Kantine\s+Burger 650 kcal/);
  const small = await src.evaluate((e) => e.offsetHeight);
  await src.click(); await p.waitForTimeout(100);
  assert.ok(await src.evaluate((e) => e.offsetHeight) > small + 20, 'ganzer Text sichtbar');
  // Zurück zum Text, ohne ihn neu einfügen zu müssen, und ohne falsche Fehlermeldung
  await top(p).locator('[data-n="src-edit"]').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('textarea').inputValue(), text);
  assert.equal(await top(p).locator('.form-error').isVisible(), false);
  await top(p).locator('textarea').fill('Skyr 160 kcal');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  assert.equal(await top(p).locator('[data-k="kcal"]').inputValue(), '160');
  await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(400);
  assert.match(await p.locator('#view-nutrition').innerText(), /Skyr\s/);
  // Von Hand eingetragen gibt es keinen Text
  await openQuick(p); await p.waitForTimeout(350);
  assert.equal(await top(p).locator('.nsource').count(), 0);
});

check('Neuer Trainingstag für heute steht nach der ersten Übung sofort im Training', async (p) => {
  await p.clock.setFixedTime(new Date('2026-12-16T10:00:00+01:00'));                    // Mittwoch, laut Standardplan Pause
  await open(p); await closeChangelog(p);
  assert.match(await p.locator('#view-workout').innerText(), /Heute ist Pause/);
  const add = async (name) => {
    await toTab(p, 'plan');
    await p.getByRole('button', { name: 'Trainingstag hinzufügen' }).click(); await p.waitForTimeout(400);
    await top(p).locator('input[type="text"]').first().fill(name);
    await top(p).locator('.wdays-opt', { hasText: 'Mi' }).click(); await p.waitForTimeout(100);
    await top(p).locator('button[type="submit"]').click(); await p.waitForTimeout(500);
    await p.locator('#view-plan').getByText('Übung hinzufügen').first().click(); await p.waitForTimeout(400);
    await top(p).locator('button', { hasText: 'Brustpresse' }).first().click(); await p.waitForTimeout(500);
    if (await top(p).count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(350); }
    await toTab(p, 'workout');
  };
  await add('Ganzkörper');
  assert.match(await p.locator('.appbar-title').innerText(), /Ganzkörper/);
  assert.match(await p.locator('#view-workout').innerText(), /Brustpresse/);
});

check('Ziel ausrechnen: an der Untergrenze gelten Tempo und Datum für die Kalorien, die dastehen', async (p) => {
  await p.clock.setFixedTime(new Date('2026-12-28T09:00:00+01:00'));
  await open(p);
  await putMeta(p, [['seenChangelogV2', true], ['bodyWeights', [{ id: 'w1', date: '2026-12-27', kg: 61.8 }]], ['bodyProfile', { heightCm: 164, sex: 'w' }],
    ['weightGoals', { target: { kg: 57, startKg: 61.8, startDate: '2026-12-27', setAt: '2026-12-27' }, milestones: [] }]]);
  await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
  await toTab(p, 'body');
  await p.locator('[data-act="goal-plan"]').first().click(); await p.waitForTimeout(350);
  await top(p).locator('[data-gp="pace"][data-v="2"]').click(); await p.waitForTimeout(200);
  const text = (await top(p).innerText()).replace(/\u00a0/g, " ");
  assert.match(text, /1\.200/);
  assert.match(text, /etwa 0,5 kg pro Woche/);
  assert.match(text, /Damit wiegst du Mitte März 2027 etwa 57 kg/);      // 4,8 kg bei 530 kcal am Tag, das Tempo lässt nach: 77 Tage
});

check('Nach Trainingspause: Wirkung des Kalorienziels bleibt gleich, Fortschritt und Datum passen', async (p) => {
  await p.clock.setFixedTime(DEMO_NOW);
  await open(p);
  await putDemo(p);
  const at = async (days, tab) => {
    await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + days * 864e5));
    await p.reload(); await p.waitForSelector('html.is-ready'); await p.waitForTimeout(300);
    await toTab(p, tab); await p.waitForTimeout(300);
    return (await p.locator(`#view-${tab}`).innerText()).replace(/\s+/g, ' ');
  };
  for (const days of [0, 9, 18, 24]) assert.match(await at(days, 'body'), /Dein Kalorienziel: −0,2 kg pro Woche/, `${days} Tage`);
  const how = async () => {                                                  // die Erklärung steht hinter „So wird gerechnet“
    await p.locator('[data-act="body-info"]').click(); await p.waitForTimeout(350);
    const text = (await top(p).innerText()).replace(/\s+/g, ' ');
    await p.keyboard.press('Escape'); await p.waitForTimeout(350);
    return text;
  };
  assert.match(await how(), /Trainierst du nach Plan, verlierst du etwa 0,2 kg pro Woche/);
  assert.match(await at(18, 'body'), /14\. Dez\. 80,9/i);
  assert.match(await at(420, 'body'), /14\.12\.2026 80,9/i);                   // über ein Jahr her: mit Jahr
  // Plan ohne feste Wochentage: gleiche Aussage, der Anteil kommt aus den letzten Wochen
  await p.evaluate(async () => {
    const db = await new Promise((ok) => { const r = indexedDB.open('IronlogTestDB'); r.onsuccess = () => ok(r.result); });
    const st = db.transaction('splits', 'readwrite').objectStore('splits');
    const all = await new Promise((ok) => { const r = st.getAll(); r.onsuccess = () => ok(r.result); });
    for (const [i, x] of all.entries()) st.put({ ...x, name: x.isRest ? 'Frei' : `Tag ${i + 1}`, weekdays: [] });
    await new Promise((ok) => { st.transaction.oncomplete = ok; });
  });
  assert.match(await at(0, 'body'), /Dein Kalorienziel: −0,2 kg pro Woche/);
  assert.match(await how(), /Trainierst du wie zuletzt, verlierst du etwa 0,2 kg pro Woche/);
  const woche = await at(0, 'stats');
  assert.match(woche, /Trainings 4 .*Sätze 52/);
  assert.doesNotMatch(woche, /Trainings \d+\//);
  // Über ein Jahr her: Wochen aus der Liste wählen, und überall steht das Jahr dabei
  assert.match(await at(420, 'stats'), /Diese Woche/);
  await p.click('#week-title [data-act="week-choose"]'); await p.waitForTimeout(350);
  assert.ok(await top(p).locator('.menu-item').count() > 12, 'alle Wochen mit Training, dazu die laufende');
  await top(p).locator('.menu-item', { hasText: /7\. bis 13\. Dez\. 2026/ }).click(); await p.waitForTimeout(350);
  assert.match(await p.locator('#week-title').innerText(), /7\. bis 13\. Dez\. 2026/);
  await p.locator('[data-act="stats-page"][data-v="week"]').first().click(); await p.waitForTimeout(350);
  await p.click('[data-act="week-base"]'); await p.waitForTimeout(350);
  await top(p).locator('.menu-item', { hasText: /Nov\. 2026/ }).first().click(); await p.waitForTimeout(350);
  assert.match(await p.locator('[data-act="week-base"]').innerText(), /gegen Woche \d+\/26/);
  await at(420, 'body');
  await p.locator('[data-act="body-part"][data-k="waist"]').first().click(); await p.waitForTimeout(350);
  assert.match(await top(p).innerText(), /seit \d+\. \S+ 2026/);
  // Jahreswechsel: Datum und Balken liegen in den Tageswerten nebeneinander, das Jahr steht erst nach langer Zeit dabei
  assert.match(await at(60, 'stats'), /Längste Serie 1\d Wochen/i);              // gerissene Serie bleibt zu sehen
  for (const [days, year] of [[21, false], [330, true]]) {
    await at(days, 'nutrition');
    await p.click('[data-act="nutri-page"][data-v="overview"]'); await p.waitForTimeout(300);
    await p.locator('#view-nutrition .seg-btn', { hasText: /^Alle$/ }).click(); await p.waitForTimeout(300);
    const rows = await p.locator('.dval').evaluateAll((els) => els.map((el) => {
      const r = document.createRange(); r.selectNodeContents(el.querySelector('.dval-day'));
      return { text: el.querySelector('.dval-day').innerText, gap: el.querySelector('.bar').getBoundingClientRect().left - r.getBoundingClientRect().right };
    }));
    assert.ok(rows.length > 5 && rows.every((x) => x.gap >= 0), JSON.stringify(rows.slice(0, 5)));
    assert.equal(rows.some((x) => /2026/.test(x.text)), year);
  }
  assert.match(await at(40, 'stats'), /Zu wenig Training in den letzten acht Wochen/);
});

check('Zugeklappte Übung mit verschiedenen Pins nennt „Pin“ einmal', async (p) => {
  await open(p);
  await closeChangelog(p);
  const e = await secondEntry(p);
  const n = await e.sets.count();
  for (let k = 0; k < n; k++) { await e.fill(k, 12 - k, 9); await e.tick(k); await p.waitForTimeout(350); }
  await p.waitForTimeout(500);
  const text = await e.card.locator('.ex-sub').innerText();
  assert.match(text, /^Pin 12 × 9 · 11 × 9/);
  assert.equal(text.match(/Pin/g).length, 1, text);
});

await Promise.all(Array.from({ length: Number(process.env.E2E_PARALLEL) || 3 }, async () => { while (queue.length) await queue.shift()(); }));
await browser.close();
server.close();

let failed = 0;
for (const [ok, name, msg] of results) {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `\n    ${msg}`}`);
  if (!ok) failed++;
}
console.log(`\n${results.length - failed}/${results.length} Browser-Tests bestanden`);
process.exit(failed ? 1 : 0);
