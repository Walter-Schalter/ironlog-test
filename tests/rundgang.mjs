/**
 * Rundgang: fotografiert jede Seite und jeden Dialog mit Demo-Daten (Handy 412 × 915).
 *   node tests/rundgang.mjs --aus ORDNER [--wurzel ANDERE_APP] [--nur TEXT] [--breite 412] [--schema orange] [--tiefe 1] [--leer]
 * Seiten werden von Hand aufgezählt (SEITEN), Dialoge findet das Skript selbst: Jeder sichtbare Knopf einer Seite
 * wird in frischem Zustand angetippt; geht ein Dialog auf, wird er fotografiert (bei --tiefe 2 auch dessen Knöpfe).
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { DEMO_NOW, putDemo, day } from './demo-daten.mjs';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const root = resolve(String(arg('wurzel', join(dirname(fileURLToPath(import.meta.url)), '..'))));
const out = resolve(String(arg('aus', 'rundgang')));
const only = arg('nur'); const width = Number(arg('breite', 412)); const height = Number(arg('hoehe', 915));
const now = arg('heute') ? new Date(`${arg('heute')}T17:42:00+01:00`) : DEMO_NOW;      // --heute 2027-01-04: Jahreswechsel ansehen
const theme = arg('schema'); const depth = Number(arg('tiefe', 1)); const empty = Boolean(arg('leer')); const pagesOnly = Boolean(arg('seiten'));
await mkdir(out, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try { const b = await readFile(join(root, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'Content-Type': TYPES[extname(p === '/' ? '.html' : p)] || (p === '/' ? TYPES['.html'] : 'application/octet-stream') }).end(b); } catch (_) { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--no-sandbox'] });

const tab = (t) => async (p) => { await p.click(`.tabbar [data-tab="${t}"]`); await p.waitForTimeout(250); };
const act = (sel) => async (p) => { await p.locator(sel).first().click(); await p.waitForTimeout(300); };
const seq = (...fs) => async (p) => { for (const f of fs) await f(p); };
/** Seiten je App-Fassung: [Name, Weg dorthin, Zusatz] */
let SEITEN;
try { SEITEN = (await import(join(root, 'tests/rundgang-seiten.mjs'))).default({ tab, act, seq, day }); } catch (e) {
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  const st = (v) => seq(tab('stats'), act(`[data-act="stats-tab"][data-v="${v}"]`));
  SEITEN = [
    ['training', tab('workout')],
    ['training-laeuft', seq(tab('workout'), async (p) => { for (let i = 0; i < 4; i++) { await p.locator('.set-row [data-act="set-toggle"]').nth(i).click(); await p.waitForTimeout(150); } })],
    ['statistik-uebersicht', st('overview')], ['statistik-fortschritt', st('progress')], ['statistik-koerper', st('body')], ['statistik-verlauf', st('history')],
    ['fortschritt-vorwoche', seq(st('progress'), act('[data-act="week-prev"], [data-act="wr-prev"], #view-stats button[aria-label*="orherige"]'))],
    ['fortschritt-uebungen', seq(st('progress'), async (p) => { await p.locator('#view-stats button', { hasText: 'Übungen' }).first().click(); await p.waitForTimeout(300); })],
    ['koerper-offen', seq(st('body'), async (p) => { for (const t of ['Aktuelle Maße', 'Check-ins', 'Körper-Analyse']) { await p.locator('#view-stats button', { hasText: t }).first().click(); await p.waitForTimeout(300); } })],
    ['ernaehrung', tab('nutrition')],
    ['ernaehrung-uebersicht', seq(tab('nutrition'), async (p) => { await p.locator('#view-nutrition button, #bar-extra button', { hasText: 'Übersicht' }).first().click(); await p.waitForTimeout(300); })],
    ['plan', tab('plan')],
    ['plan-uebungen', seq(tab('plan'), async (p) => { await p.locator('#app button', { hasText: 'Übungen' }).first().click(); await p.waitForTimeout(300); })],
    ['plan-ernaehrung', seq(tab('plan'), async (p) => { await p.locator('#view-plan button, #bar-extra button', { hasText: 'Ernährung' }).first().click(); await p.waitForTimeout(300); })],
    ['daten', tab('data')]
  ];
}

async function fresh(way) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', hasTouch: true, isMobile: true });
  await ctx.route(/openfoodfacts\.org/, (r) => r.fulfill({ status: 404, body: '{}' }));
  if (theme) await ctx.addInitScript((t) => localStorage.setItem('ironlogtest_theme', t), theme);
  const p = await ctx.newPage(); p.fehler = [];
  p.on('pageerror', (e) => p.fehler.push(e.message));
  await p.clock.setFixedTime(now);
  await p.goto(BASE); await p.waitForSelector('html.is-ready');
  if (!empty) { await putDemo(p); await p.reload(); await p.waitForSelector('html.is-ready'); }
  await p.waitForTimeout(500);
  if (empty) { const c = p.locator('#sheet-root .layer.is-open [data-act="layer-close"]'); if (await c.count()) { await c.last().click(); await p.waitForTimeout(300); } }
  await way(p); await p.waitForTimeout(450);
  return { ctx, p };
}
const open = (p) => p.locator('#sheet-root .layer.is-open').count();
/** Sichtbare Knöpfe im Bereich, je Aktion nur der erste */
const buttons = (p, scope) => p.evaluate((sel) => {
  const host = Array.from(document.querySelectorAll(sel)).pop(); if (!host) return [];
  const seen = new Set(); const list = [];
  host.querySelectorAll('[data-act],[data-n],[data-choice],[data-i],button').forEach((el) => {
    if (!el.offsetParent || el.disabled) return;
    const key = ['act', 'n', 'v', 'tab', 'choice'].map((k) => el.dataset[k]).filter(Boolean).join('-') || (el.textContent || '').trim().slice(0, 24);
    if (!key || seen.has(key) || /^(layer-close|tab-)/.test(key)) return;
    seen.add(key); const all = Array.from(host.querySelectorAll('*')); list.push({ key, idx: all.indexOf(el) });
  });
  return list;
}, scope);
const clickIdx = (p, scope, idx) => p.evaluate(([sel, i]) => { const h = Array.from(document.querySelectorAll(sel)).pop(); const el = h && h.querySelectorAll('*')[i]; if (el) { el.scrollIntoView({ block: 'center' }); el.click(); } }, [scope, idx]);
const safe = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

const jobs = []; const errors = []; let shots = 0;
const LAYER = '#sheet-root .layer.is-open'; const VIEW = '#app';
async function snap(p, name, full) {
  await p.screenshot({ path: join(out, `${name}.png`) }); shots++;
  if (full) {                                    // ganze Seite: Fenster so hoch wie der Inhalt
    const h = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
    if (h > height + 20) { await p.setViewportSize({ width, height: Math.min(h, 6000) }); await p.waitForTimeout(250); await p.screenshot({ path: join(out, `${name}--lang.png`) }); await p.setViewportSize({ width, height }); }
  }
  for (const e of p.fehler) errors.push(`${name}: ${e}`);
}
for (const [name, way] of SEITEN) {
  if (only && !name.includes(only)) continue;
  jobs.push(async () => {
    const { ctx, p } = await fresh(way);
    const list = pagesOnly ? [] : await buttons(p, VIEW);
    await snap(p, name, true); await ctx.close();
    for (const b of list) jobs.push(async () => {
      const x = await fresh(way);
      try {
        const before = await open(x.p);
        await clickIdx(x.p, VIEW, b.idx); await x.p.waitForTimeout(550);
        if (await open(x.p) <= before) return;
        const n = `${name}__${safe(b.key)}`;
        const inner = depth > 1 ? await buttons(x.p, LAYER) : [];
        await snap(x.p, n);
        // Rest eines langen Dialogs
        const more = await x.p.evaluate((sel) => { const l = Array.from(document.querySelectorAll(sel)).pop(); const s = l && Array.from(l.querySelectorAll('*')).find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (!s) return false; s.scrollTop = 1e6; return true; }, LAYER);
        if (more) { await x.p.waitForTimeout(150); await snap(x.p, `${n}--unten`); }
        for (const c of inner) jobs.push(async () => {
          const y = await fresh(way);
          try {
            await clickIdx(y.p, VIEW, b.idx); await y.p.waitForTimeout(550);
            const t0 = await y.p.locator(LAYER).last().innerText().catch(() => '');
            const c0 = await open(y.p);
            await clickIdx(y.p, LAYER, c.idx); await y.p.waitForTimeout(550);
            if (await open(y.p) && (await open(y.p) > c0 || (await y.p.locator(LAYER).last().innerText()) !== t0)) await snap(y.p, `${n}__${safe(c.key)}`);
          } finally { await y.ctx.close(); }
        });
      } finally { await x.ctx.close(); }
    });
  });
}
let running = 0;
await new Promise((done) => {
  const next = () => {
    while (running < 6 && jobs.length) {
      const j = jobs.shift(); running++;
      j().catch((e) => errors.push(e.message.split('\n')[0])).finally(() => { running--; next(); });
    }
    if (!running && !jobs.length) done();
  };
  next();
});
await browser.close(); server.close();
console.log(`${shots} Bilder in ${out}`);
if (errors.length) { console.log('Fehler:\n' + errors.join('\n')); process.exitCode = 1; }
