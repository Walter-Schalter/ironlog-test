/* Zwei Bausteine zeigen in der ganzen App den Stand: der weiche Balken und der Ring. Reine Anzeige ohne Zustand, Aussehen in css/glut.css. */

import { raw, html, cls, clamp } from './utils.js';

/** Balken mit runden Enden. frac 0 bis 1. Beschriftung gehört an das umgebende Element. */
export function bandMarkup(frac, { className = '' } = {}) {
  const f = clamp(Number(frac) || 0, 0, 1);
  return html`<span class="${cls('band', className)}" aria-hidden="true"><i class="${cls(!f && 'is-zero')}" style="width:${(f * 100).toFixed(1)}%"></i></span>`;
}

const R = 68;
const at = (deg) => { const a = deg * Math.PI / 180; return `${(74 + R * Math.cos(a)).toFixed(2)} ${(74 + R * Math.sin(a)).toFixed(2)}`; };
const arc = (from, to) => `M${at(from)}A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;

/**
 * Ring mit weichem Verlauf entlang der Bahn (viele kurze Bögen, die sich überdecken) und runden Enden.
 * frac = Stand, add = was gerade dazukommt (heller), over = Ziel überschritten, body = Inhalt der Mitte.
 */
export function ringMarkup(frac, body = '', { add = 0, over = false } = {}) {
  const f = clamp(Number(frac) || 0, 0, 1);
  const end = f * 359.9;
  const plus = clamp(f + (Number(add) || 0), 0, 1) * 359.9;
  const n = Math.max(1, Math.ceil(end / 9));
  let on = '';
  for (let i = 0; f > 0 && i < n; i++) {
    const a = end * i / n;
    const b = Math.min(end, end * (i + 1) / n + (i < n - 1 ? 0.8 : 0));
    on += `<path class="${i === 0 || i === n - 1 ? 'ring-cap' : ''}" d="${arc(a, b)}" style="--i:${i};stroke:color-mix(in srgb,var(--acc2) ${Math.round(100 * i / Math.max(1, n - 1))}%,var(--acc))"/>`;
  }
  // Das runde Ende eines vollen Rings liegt über dem Anfang; der Anfang bekommt sein rundes Ende nur, solange der Ring offen ist
  const more = plus > end + 0.5 ? `<path class="ring-add" d="${arc(end, plus)}"/>` : '';
  return html`<span class="${cls('ringo', over && 'is-over')}"><svg viewBox="0 0 148 148" aria-hidden="true"><circle cx="74" cy="74" r="${R}"/>${raw(more)}<g class="ring-on">${raw(on)}</g></svg><span class="ringo-in">${body}</span></span>`;
}
