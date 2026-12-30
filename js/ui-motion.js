/* Große Zahlen laufen weich hoch: beim Öffnen der Seite von null, sonst vom alten auf den neuen Wert. */

import { fmtNum, parseNum, prefersReducedMotion } from './utils.js';

const BIG = '.ringo-in b, .tri-big b, .gs-big b, .nchart-big b';
const shown = new WeakMap();

export function animateNumbers(root) {
  if (!root || !root.querySelectorAll || prefersReducedMotion()) return;
  const entering = root.classList.contains('is-entering');
  for (const el of root.querySelectorAll(BIG)) {
    const node = el.firstChild;
    const [, num, rest] = (node && node.nodeType === 3 && node.data.match(/^(\d[\d.]*(?:,\d+)?)([\s\S]*)$/)) || [];
    if (!num) { shown.delete(el); continue; }
    const target = parseNum(num.replace(/\./g, ''));
    const before = shown.get(el);
    const from = entering ? 0 : before ? before.target : target;
    const run = { target };
    shown.set(el, run);
    if (!Number.isFinite(target) || Math.abs(target - from) < 0.01) continue;
    const digits = (num.split(',')[1] || '').length;
    const final = node.data;
    const start = performance.now();
    const step = (now) => {
      // Neu gezeichnet oder schon wieder ein anderer Wert: der neue Lauf übernimmt
      if (!node.isConnected || shown.get(el) !== run) return;
      const t = Math.min(1, Math.max(0, (now - start) / 380));
      const val = from + (target - from) * (1 - (1 - t) ** 3);
      node.data = t < 1 ? fmtNum(Number(val.toFixed(digits)), digits) + rest : final;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
