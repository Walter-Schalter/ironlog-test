/* Die Bausteine, an denen man IRONLOG erkennt: Fortschritt besteht aus Stufen. Reine Anzeige ohne Zustand, Aussehen in css/glut.css.
   Stufenband = zählbare Dinge (Sätze, Trainings, Tage): eine Stufe je Stück. Stufenring = Menge zum Ziel (Kalorien, Eiweiß). */

import { raw, html, cls, clamp } from './utils.js';

/**
 * Lichtband. groups: [{ total, done }] (z. B. je Übung) oder eine Zahl Paare; das nächste offene Stück glimmt.
 * Mehr als `max` Stücke werden zu einem durchgehenden Band je Gruppe. Beschriftung gehört an das umgebende Element.
 */
export function bandMarkup(groups, { next = false, max = 40, className = '' } = {}) {
  const list = groups.filter((g) => g.total > 0);
  const total = list.reduce((n, g) => n + g.total, 0);
  let hot = next;
  let n = 0;
  return html`<span class="${cls('band', total > 24 && 'band--fine', className)}" aria-hidden="true">${list.map((g) => {
    const done = clamp(g.done, 0, g.total);
    if (total > max) return html`<span class="band-g" style="flex-grow:${g.total}"><i class="${cls(done >= g.total && 'is-on')}" style="--part:${(done / g.total * 100).toFixed(1)}%"></i></span>`;
    return html`<span class="band-g" style="flex-grow:${g.total}">${Array.from({ length: g.total }, (_, i) => {
      const on = i < done;
      const glow = !on && hot;
      if (glow) hot = false;
      return html`<i class="${cls(on && 'is-on', glow && 'is-next')}" style="--i:${n};--m:${(n++ / Math.max(1, total - 1)).toFixed(2)}"></i>`;
    })}</span>`;
  })}</span>`;
}

/**
 * Skala: Bogen aus feinen Strichen, die bis zum Stand leuchten. frac 0 bis 1 (mehr = voll), add = Anteil, der gerade dazukommt.
 * Der Inhalt (große Zahl) kommt als body in die Mitte. sweep = Öffnungswinkel in Grad, over = Ziel überschritten.
 */
export function gaugeMarkup(frac, body = '', { ticks = 61, sweep = 250, r0 = 86, add = 0, over = false, className = '' } = {}) {
  const f = clamp(Number(frac) || 0, 0, 1);
  const lit = f > 0 ? Math.max(1, Math.round(f * ticks)) : 0;
  const ghost = Math.round(clamp(f + (Number(add) || 0), 0, 1) * ticks);
  const from = -90 - sweep / 2;
  const lines = Array.from({ length: ticks }, (_, i) => {
    const a = (from + (sweep * i) / (ticks - 1)) * Math.PI / 180;
        const at = (r) => `${(100 + r * Math.cos(a)).toFixed(2)}`;
    const up = (r) => `${(100 + r * Math.sin(a)).toFixed(2)}`;
    const state = i < lit ? 'is-on' : i < ghost ? 'is-add' : '';
    return `<line class="${state}" style="--i:${i};--l:${(i / Math.max(1, ticks - 1)).toFixed(2)}" x1="${at(r0)}" y1="${up(r0)}" x2="${at(98)}" y2="${up(98)}"/>`;
  }).join('');
  // Unten offener Bogen: der leere Rand unter den Enden wird abgeschnitten
  const h = Math.ceil(100 + 98 * Math.max(0, Math.sin((from + sweep) * Math.PI / 180)) + 4);
  return html`<span class="${cls('gauge', over && 'is-over', className)}" style="--gauge-ratio:${(200 / h).toFixed(3)}"><svg viewBox="0 0 200 ${h}" aria-hidden="true">${raw(lines)}</svg><span class="gauge-body">${body}</span></span>`;
}

/** Stufenring: geschlossener kleiner Ring mit Prozent in der Mitte. */
export function stepRing(frac, { add = 0, over = false } = {}) {
  const f = Math.max(0, Number(frac) || 0) + (Number(add) || 0);
  return gaugeMarkup(frac, html`<span>${Math.round(f * 100)}<small>%</small></span>`, { ticks: 20, sweep: 342, r0: 74, add, over, className: 'ring-steps' });
}
