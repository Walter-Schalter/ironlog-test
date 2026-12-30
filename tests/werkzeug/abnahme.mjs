/* Abnahme: node tests/werkzeug/abnahme.mjs ORDNER. Braucht vorher: git worktree add /home/user/alt472 origin/sicherung-4.7.2 */
/* Anderer alter Stand: ALT=/pfad/zum/worktree node tests/werkzeug/abnahme.mjs ORDNER */
/* Abnahme: Update alter Stand (4.7.2, 7.2.0 …) → neu mit Service Worker, Offline-Start, Backup aus 4.7.2 */
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { DEMO_NOW, putDemo } from '../demo-daten.mjs';
const ALT = process.env.ALT || '/home/user/alt472'; const NEU = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''); const OUT = process.argv[2];
await mkdir(OUT, { recursive: true });
let root = ALT; let down = false; const served = [];
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer(async (q, r) => {
  if (down) { q.socket.destroy(); return; }
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; served.push(p);
  try { const b = await readFile(join(root, p)); r.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(b); } catch { r.writeHead(404).end('x'); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const br = await chromium.launch({ args: ['--no-sandbox'] });
const dump = (p) => p.evaluate(() => new Promise((res) => { const rq = indexedDB.open('IronlogTestDB', 1); rq.onsuccess = async () => { const db = rq.result; const out = {}; for (const n of db.objectStoreNames) out[n] = await new Promise((k) => { const g = db.transaction(n).objectStore(n).getAll(); g.onsuccess = () => k(g.result); }); db.close(); res(out); }; }));
const meta = (d) => Object.fromEntries(d.meta.map((m) => [m.key, m.value]));
const sort = (l) => l.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
const ctxOpt = { viewport: { width: 412, height: 915 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: true, isMobile: true };
const ready = async (p) => { await p.waitForSelector('html.is-ready', { timeout: 20000 }); await p.waitForTimeout(700); };
const same = (name, a, b) => { assert.deepEqual(b, a, name); console.log('✓', name); };

/* ---- 1. Update ---- */
const ctx = await br.newContext(ctxOpt); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE); await ready(p);
await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500);
await putDemo(p, { }); await p.reload(); await ready(p);
const V0 = await p.evaluate(() => window.IRONLOG.version); console.log(`✓ ${V0} läuft mit Service Worker`);
const before = await dump(p);
/* Backup aus 4.7.2 selbst erzeugen */
const goData = async (q) => { if (await q.locator('.tabbar [data-tab="data"]').count()) await q.click('.tabbar [data-tab="data"]'); else { await q.click('.tabbar [data-tab="plan"]'); await q.waitForTimeout(300); await q.click('[data-act="open-data"]'); } await q.waitForTimeout(400); };
await goData(p); await p.locator('[data-act="backup-export"]').first().click(); await p.waitForTimeout(500);
await p.locator('[data-bk="text"]').click(); await p.waitForTimeout(300);
const json = await p.evaluate(async () => { const t = document.querySelector('.backup-area').value; return t; });
console.log('Backup-Text', json.length, json.slice(0, 80), json.includes('gekürzt') ? 'GEKÜRZT' : '');
await writeFile(join(OUT, 'backup-alt.json'), json);

root = NEU; await p.reload(); await ready(p);
let v = await p.evaluate(() => window.IRONLOG.version); console.log('nach 1. Neuladen:', v);
const toast = p.locator('.toast', { hasText: 'Neue Version' });
for (let i = 0; i < 40 && v === V0 && !(await toast.count()); i++) await p.waitForTimeout(250);
if (v === V0) { console.log('Hinweis sichtbar:', await toast.count()); await p.screenshot({ path: join(OUT, 'update-hinweis.png') }); await Promise.all([p.waitForNavigation(), toast.locator('button').click()]); await ready(p); }
v = await p.evaluate(() => window.IRONLOG.version); console.log('danach:', v); assert.notEqual(v, V0);
await p.screenshot({ path: join(OUT, 'nach-update.png') });
const after = await dump(p);
for (const n of ['exercises', 'machines', 'splits', 'sessions']) same(`Update: ${n} unverändert (${before[n].length})`, sort(before[n]), sort(after[n]));
const mb = meta(before); const ma = meta(after);
for (const k of Object.keys(mb)) { if (['lastBackupAt', 'draftsMap', 'appVersion'].includes(k)) continue; same(`Update: ${k}`, mb[k], ma[k]); }
/* ---- 2. Offline ---- */
await p.waitForTimeout(2500); down = true; await ctx.setOffline(true);
await p.reload(); await ready(p);
assert.equal(await p.evaluate(() => window.IRONLOG.version), v);
const fonts = await p.evaluate(async () => { await document.fonts.ready; return Array.from(document.fonts).map((f) => `${f.family}:${f.status}`); });
for (const t of ['workout', 'nutrition', 'body', 'stats', 'plan']) { await p.click(`.tabbar [data-tab="${t}"]`); await p.waitForTimeout(300); }
await p.click('.tabbar [data-tab="nutrition"]'); await p.waitForTimeout(500);
await p.screenshot({ path: join(OUT, 'offline.png') });
console.log('✓ Offline-Start', fonts.join(' '), 'Fehler:', errs);
const p2 = await ctx.newPage(); await p2.goto(`${BASE}index.html?go=weight`); await ready(p2); await p2.screenshot({ path: join(OUT, 'offline-kurzweg.png') }); console.log('✓ Offline-Kurzweg'); await p2.close();
await ctx.close(); down = false;

/* ---- 3. Backup aus 4.7.2 in leere Apps: 4.7.2 und neu müssen dasselbe speichern ---- */
async function load(r, name) {
  root = r;
  const c3 = await br.newContext({ ...ctxOpt, serviceWorkers: 'block' }); const q = await c3.newPage(); const e3 = []; q.on('pageerror', (e) => e3.push(e.message));
  await q.goto(BASE); await ready(q);
  const c = q.locator('#sheet-root .layer.is-open [data-act="layer-close"]'); for (let i = 0; i < 12 && !(await c.count()); i++) await q.waitForTimeout(200); if (await c.count()) await c.last().click(); await q.waitForTimeout(400);
  await goData(q); await q.locator('[data-act="backup-paste"]').first().click(); await q.waitForTimeout(400);
  await q.locator('#sheet-root .layer.is-open textarea').fill(json); await q.locator('#sheet-root .layer.is-open button[type="submit"]').click(); await q.waitForTimeout(700);
  const rep = q.locator('#sheet-root .layer.is-open [data-choice="replace"]'); if (await rep.count()) { await rep.click(); await q.waitForTimeout(500); }
  await q.screenshot({ path: join(OUT, `backup-${name}.png`) });
  await q.locator('#sheet-root .layer.is-open [data-confirm="yes"]').click(); await q.waitForTimeout(1500);
  const d = await dump(q); assert.deepEqual(e3, []); await c3.close(); return d;
}
const da = await load(ALT, 'alt'); const dn = await load(NEU, 'neu'); const ma3 = meta(da); const mn3 = meta(dn);
for (const n of ['exercises', 'machines', 'splits', 'sessions']) { assert.equal(da[n].length, before[n].length); same(`Backup: ${n} wie in ${V0} (${da[n].length})`, sort(da[n]), sort(dn[n])); }
for (const k of [...new Set([...Object.keys(ma3), ...Object.keys(mn3)])]) { try { same(`Backup: ${k}`, ma3[k], mn3[k]); } catch (e) { console.log('✗', k, JSON.stringify(ma3[k])?.slice(0, 120), JSON.stringify(mn3[k])?.slice(0, 120)); } }
await br.close(); srv.close();
