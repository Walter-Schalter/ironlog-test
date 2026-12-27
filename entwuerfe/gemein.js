import { entries, log, foods, goal } from './daten.js';
export { entries, log, foods, goal };
export const n = (v, d = 1) => v.toLocaleString('de-DE', { maximumFractionDigits: d });
export const dm = (iso) => `${+iso.slice(8)}.${+iso.slice(5, 7)}.`;
export const st = { tab: 'training', cur: 0, start: null, lastAt: null, edit: null, q: '', suche: false };
export const work = (e) => e.sets.filter((s) => s.t !== 'warmup');
export const allDone = (e) => e.sets.every((s) => s.done);
export const nextSet = () => { for (let i = 0; i < entries.length; i++) { const k = (st.cur + i) % entries.length; const j = entries[k].sets.findIndex((s) => !s.done); if (j >= 0) return [k, j]; } return null; };
export const count = () => { let d = 0, t = 0; for (const e of entries) for (const s of work(e)) { t++; if (s.done) d++; } return [d, t]; };
export const sum = () => log.reduce((a, e) => a.map((x, i) => x + e.v[i]), [0, 0, 0, 0, 0]);
export const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const ic = { check: 'M5 12.5l4.5 4.5L19 7.5', dn: 'M6 9l6 6 6-6', r: 'M9 6l6 6-6 6', l: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M12 9v6M16 9v6', find: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', more: 'M5 12h.01M12 12h.01M19 12h.01', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z' };
export const svg = (k, s = 22, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${ic[k]}"/></svg>`;
/** Was sonst um diese Zeit gegessen wird (Entwurf: fest) */
export const usual = [['Mandeln', 25, 'Handvoll'], ['Chili con Carne', 450, 'Teller'], ['Magerquark', 250, '½ Becher']];
export const food = (name) => foods.find((f) => f.n === name);
export function eat(name, g) { const f = food(name); log.push({ t: '17:42', n: name, g, por: '', v: f.v.map((x) => x * g / 100) }); }
let render;
export function app(r) {
  render = r; const paint = () => { const y = document.querySelector('main')?.scrollTop || 0; document.body.innerHTML = render(); const m = document.querySelector('main'); if (m) m.scrollTop = y; };
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-a]'); if (!el) return; const [a, x, y] = el.dataset.a.split(':');
    if (a === 'set') { const s = entries[x].sets[y]; s.done = !s.done; if (s.done) { st.start ??= Date.now(); st.lastAt = Date.now(); st.cur = +x; if (allDone(entries[x])) { const nx = nextSet(); if (nx) st.cur = nx[0]; } } }
    if (a === 'cur') st.cur = st.cur === +x && el.dataset.zu ? -1 : +x;
    if (a === 'tab') st.tab = x;
    if (a === 'step') { const [i, j] = nextSet(); const s = entries[i].sets[j]; s[x] = Math.max(0, +(s[x] + +y).toFixed(2)); }
    if (a === 'add') { const e = entries[x]; e.sets.push({ ...e.sets[e.sets.length - 1], done: false, t: 'normal' }); }
    if (a === 'eat') eat(x, +y);
    paint();
  });
  document.addEventListener('change', (ev) => { const f = ev.target.dataset.f; if (!f) return; const [k, i, j] = f.split(':'); entries[i].sets[j][k] = parseFloat(ev.target.value.replace(',', '.')) || 0; });
  setInterval(() => { document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = mmss(Date.now() - (e.dataset.t === 'start' ? st.start : st.lastAt)); }); }, 1000);
  if (location.hash) location.hash.slice(1).split(',').forEach((c) => { if (c === 'food') st.tab = 'essen'; if (/^\d+$/.test(c)) { st.start = Date.now() - 1450000; st.lastAt = Date.now() - 92000; for (let k = 0; k < +c; k++) { const nx = nextSet(); if (!nx) break; const s = entries[nx[0]].sets[nx[1]]; s.done = true; if (k === 1) s.r++; if (allDone(entries[nx[0]])) st.cur = nextSet()[0]; else st.cur = nx[0]; } } });
  paint();
}
