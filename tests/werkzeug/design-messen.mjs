/* Misst, wie einheitlich die Oberfläche wirklich ist (gerenderte Werte, Orange, 412 px).
   Aufruf: node tests/werkzeug/design-messen.mjs            Tabelle
           node tests/werkzeug/design-messen.mjs --streng   Exit 1, wenn eine Grenze aus docs/umbau/DESIGN-PLAN.md gerissen wird */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { DEMO_NOW, putDemo } from '../demo-daten.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x').pathname;
  const path = url === '/' ? '/index.html' : url;
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.addInitScript(() => localStorage.setItem('ironlogtest_theme', 'orange'));
await page.clock.setFixedTime(DEMO_NOW);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForSelector('html.is-ready');
await putDemo(page);
await page.reload();
await page.waitForSelector('html.is-ready');

/** Läuft im Browser: sammelt Schriftgrößen, Stärken, Rundungen, Textkanten und Kartenabstände der sichtbaren Seite. */
const measure = () => {
  const view = [...document.querySelectorAll('[id^="view-"]')].find((v) => v.offsetHeight);
  const roots = [document.querySelector('#appbar'), view, document.querySelector('.tabbar')].filter(Boolean);
  const out = { sizes: [], weights: [], radii: [], left: [], gaps: [] };
  const seen = (el) => el.offsetWidth > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.sr-only, svg');
  const CARD = '.box, .ex, .pday, .week, .card';
  for (const root of roots) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const edges = new Map();
    while (walk.nextNode()) {
      const n = walk.currentNode; const el = n.parentElement;
      if (!n.data.trim() || !seen(el)) continue;
      const cs = getComputedStyle(el);
      out.sizes.push(Math.round(parseFloat(cs.fontSize) * 10) / 10); out.weights.push(Number(cs.fontWeight));
      const card = el.closest(CARD);
      if (!card || card.matches('.week')) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const x = Math.round(range.getBoundingClientRect().left - card.getBoundingClientRect().left);
      if (x >= 0 && x < 34 && !el.closest('.tile, .chart, button.btn, .segmented') && !['center', 'right', 'end'].includes(cs.textAlign)) { if (!edges.has(card)) edges.set(card, new Set()); edges.get(card).add(x); }
    }
    for (const set of edges.values()) out.left.push(...set);
    for (const el of root.querySelectorAll('*')) {
      if (!seen(el)) continue;
      const cs = getComputedStyle(el); const r = parseFloat(cs.borderTopLeftRadius);
      const painted = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth) > 0;
      const round = cs.borderTopLeftRadius.includes('%') || r >= Math.min(el.offsetWidth, el.offsetHeight) / 2 - 0.5;
      if (painted && r > 0 && !round) out.radii.push(r);
    }
  }
  const cards = [...view.querySelectorAll(CARD)].filter((c) => seen(c) && !c.parentElement.closest(CARD)).map((c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
  cards.slice(1).forEach((c, i) => { const g = Math.round(c.top - cards[i].bottom); if (g > 0 && g < 40) out.gaps.push(g); });
  out.primary = [...view.querySelectorAll('.btn--primary')].filter(seen).length;
  const all = [...view.querySelectorAll(CARD)].filter((c) => seen(c) && !c.parentElement.closest(CARD)).map((c) => c.getBoundingClientRect());
  out.first = all.length ? Math.round(Math.min(...all.map((c) => c.top)) + scrollY) : null;
  out.edge = all.length ? Math.abs(Math.min(...all.map((c) => c.left)) - (innerWidth - Math.max(...all.map((c) => c.right)))) : 0;
  const title = document.querySelector('#appbar h1'); const range = document.createRange(); range.selectNodeContents(title);
  const t = range.getBoundingClientRect(); out.title = Math.round(Math.abs((t.left + t.right) / 2 - innerWidth / 2));
  out.mirror = Math.round(Math.max(0, ...[...view.querySelectorAll('.acts')].filter(seen).map((row) => {
    const w = [...row.children].filter(seen).map((b) => b.getBoundingClientRect().width);
    return Math.max(...w.map((x, i) => Math.abs(x - w[w.length - 1 - i])));
  })));
  out.glow = getComputedStyle(document.documentElement).getPropertyValue('--ambient').trim();
  out.bg = getComputedStyle(document.body).backgroundColor;
  out.tabs = [...document.querySelectorAll('.tab')].map((t) => Math.round(t.getBoundingClientRect().width));
  return out;
};

const PAGES = [
  ['Training', async () => page.click('.tab[data-tab="workout"]')],
  ['Ernährung', async () => page.click('.tab[data-tab="nutrition"]')],
  ['Körper', async () => page.click('.tab[data-tab="body"]')],
  ['Fortschritt', async () => page.click('.tab[data-tab="stats"]')],
  ['Plan', async () => page.click('.tab[data-tab="plan"]')],
  ['Einstellungen', async () => page.click('[data-act="open-data"]')]
];
const all = { sizes: [], weights: [], radii: [], left: [], gaps: [] };
const uniq = (list) => [...new Set(list)].sort((a, b) => a - b);
let tabs = []; let tabSpread = 0; let primary = 0; let title = 0; let mirror = 0; let edge = 0; let glow = ''; const first = {};
for (const [name, open] of PAGES) {
  await open();
  await page.waitForTimeout(900);
  const m = await page.evaluate(measure);
  for (const k of Object.keys(all)) all[k].push(...m[k]);
  tabs = m.tabs; tabSpread = Math.max(tabSpread, Math.max(...tabs) - Math.min(...tabs)); primary = Math.max(primary, m.primary);
  title = Math.max(title, m.title); mirror = Math.max(mirror, m.mirror); edge = Math.max(edge, m.edge); glow = m.glow; first[name] = m.first;
  console.log(`${name.padEnd(14)} Schriftgrößen ${uniq(m.sizes).length} · Stärken ${uniq(m.weights).length} · Rundungen ${uniq(m.radii).length} · linke Textkanten ${uniq(m.left).join('/')} · Kartenabstände ${uniq(m.gaps).join('/') || '–'} · Hauptknöpfe ${m.primary}`);
}
await browser.close();
server.close();

const LIMITS = [
  ['Schriftgrößen', uniq(all.sizes), 8], ['Schriftstärken', uniq(all.weights), 3], ['Rundungen', uniq(all.radii), 2],
  ['Linke Textkanten in Karten', uniq(all.left), 1], ['Abstände zwischen Karten', uniq(all.gaps), 1]
];
let bad = 0;
console.log('\nGesamt');
const line = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${text}`); };
for (const [name, list, max] of LIMITS) line(list.length <= max, `${name}: ${list.length} (Grenze ${max}) → ${list.join(', ')}`);
line(tabSpread <= 1, `Reiter gleich breit: größter Unterschied ${tabSpread} px (Grenze 1), zuletzt ${tabs.join(' ')}`);
line(title <= 1, `Seitentitel sitzt auf der Mittelachse: größte Abweichung ${title} px (Grenze 1)`);
line(mirror <= 1, `Knopfreihen (.acts) sind spiegelgleich: größter Unterschied ${mirror} px (Grenze 1)`);
line(edge <= 1, `Karten haben links und rechts denselben Rand: größter Unterschied ${edge} px (Grenze 1)`);
line(uniq(Object.values(first)).length === 1, `Erste Karte beginnt überall gleich hoch: ${Object.entries(first).map(([k, v]) => `${k} ${v}`).join(', ')}`);
line(!glow || glow === 'none', `Kein Farbschein auf dem Schwarz (--ambient): ${glow && glow !== 'none' ? 'noch da' : 'aus'}`);
line(primary <= 1, `Höchstens ein voller Hauptknopf je Seite: ${primary}`);
console.log(bad ? `\n${bad} Grenzen gerissen` : '\nAlle Design-Grenzen eingehalten');
process.exit(process.argv.includes('--streng') && bad ? 1 : 0);
