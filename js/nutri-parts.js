/* Ernährung: gemeinsame Bausteine (Tagesstand, Balken, Wertezeile) für Tag, Mengen-Dialog, Verlauf und Netto-Analyse. */

import { raw, html, cls, clamp, fmtNum, icon } from './utils.js';
import { ringMarkup } from './glut.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, goalGap } from './nutrition-logic.js';

const share = (v, goal) => (goal ? clamp((Number(v) || 0) / goal, 0, 1) : 0);

/** Balken: Stand, dazu optional der Anteil, der gerade hinzukommt (add). */
export function barMarkup(value, goal, { add = 0, tone = '' } = {}) {
  const pct = (v) => +(share(v, goal) * 100).toFixed(2);
  return html`<span class="${cls('bar', tone && `bar--${tone}`)}" aria-hidden="true">${add
    ? html`<i class="is-add" style="width:${pct(value + add)}%"></i>` : ''}<i style="width:${pct(value)}%"></i></span>`;
}

/** Was steht im Ring? Was noch offen ist; ist das Ziel erreicht oder überschritten, das Ergebnis. */
function reading(key, total, goal) {
  const gap = goalGap(key, total, goal);
  const over = gap.state === 'over' && key !== 'protein';
  const open = gap.state === 'open';
  return {
    state: gap.state, over,
    val: open || over ? gap.value : total,
    cap: open ? 'noch' : over ? 'drüber' : gap.state === 'nogoal' ? 'gegessen' : 'geschafft'
  };
}

/** In Kacheln und Ringen reichen ganze Zahlen; unter 10 bleibt die Nachkommastelle stehen. Genau steht es in der Tabelle. */
const short = (k, v) => fmtN(k, Math.abs(v) >= 10 ? Math.round(v) : v);

/** Ring für Kalorien oder Eiweiß: in der Mitte, was noch offen ist, darunter gegessen von Ziel. Mit add (Dialoge) zeigt ein helleres Stück, was gerade dazukommt. */
export function goalTile(key, eaten, goal, { add = null } = {}) {
  const plus = Number(add) || 0;
  const total = eaten + plus;
  const r = reading(key, total, goal);
  const kcal = key === 'kcal';
  const unit = kcal ? 'kcal' : 'g';
  const foot = add !== null ? `+${short(key, plus)} ${unit}` : goal ? `${short(key, eaten)} von ${fmtN(key, goal)}${kcal ? '' : ' g'}` : 'ohne Ziel';
  return html`
    <span class="${cls('ringw gtile', r.over && 'is-over', !r.over && ['over', 'exact'].includes(r.state) && 'is-good')}" data-state="${r.state}" data-c="${key}">
      ${ringMarkup(goal ? eaten / goal : 0, html`<span>${r.cap}</span><b class="gtile-val">${short(key, r.val)}${kcal ? '' : ' g'}</b><span>${kcal ? 'kcal' : NUTRI_META[key].label}</span>`, { add: goal ? plus / goal : 0, over: kcal && Boolean(goal) && total > goal * 1.05 })}
      <span class="ringw-foot">${foot}</span>
    </span>`;
}

export function macroMeter(key, eaten, goal) {
  return html`
    <span class="mac" data-k="${key}">
      <small>${NUTRI_META[key].label}</small>
      <b class="mac-val">${short(key, eaten)}<s>${goal ? `/${fmtN(key, goal)}` : ' g'}</s></b>
      ${goal ? barMarkup(eaten, goal, { tone: 'quiet' }) : ''}
    </span>`;
}

/** Die Nährwerte nebeneinander, immer in derselben Reihenfolge. kcal: false, wenn die Kalorien schon unter dem Ring stehen. */
export function fiveValues(v, { kcal = true } = {}) {
  // Der Balken zeigt, woraus es besteht: gemessen am größten der vier Nährstoffe
  const most = Math.max(1, ...NUTRI_KEYS.filter((k) => k !== 'kcal').map((k) => v[k] || 0));
  return html`<div class="${cls('nums five', !kcal && 'is-four')}">${NUTRI_KEYS.filter((k) => kcal || k !== 'kcal').map((k) => html`<span data-c="${k}" style="--p:${k === 'kcal' ? 1 : Math.min(1, (v[k] || 0) / most).toFixed(3)}"><small>${{ carbs: 'Kohlenh.', fiber: 'Ballastst.', kcal: 'kcal' }[k] || NUTRI_META[k].short}</small><b>${fmtN(k, v[k])}${k === 'kcal' ? '' : html`<s> g</s>`}</b></span>`)}</div>`;
}

/** Tabelle gegessen/Ziel/offen. */
export function valueTable(tot, goal, { kg = null } = {}) {
  const g = goal || {};
  const any = NUTRI_KEYS.some((k) => g[k]);
  return html`
    <table class="vals">
      <thead><tr><th scope="col"><span class="sr-only">Nährwert</span></th><th scope="col">Gegessen</th>${any ? raw('<th scope="col">Ziel</th><th scope="col">Offen</th>') : ''}</tr></thead>
      <tbody>${NUTRI_KEYS.map((k) => {
        const gap = goalGap(k, tot[k], g[k]);
        const u = k === 'kcal' ? '' : ' g';
        return html`<tr data-k="${k}"><th scope="row">${NUTRI_META[k].label}</th><td><b>${fmtN(k, tot[k])}${u}</b>${g[k] ? html`<small>${fmtNum(Math.round(tot[k] / g[k] * 100), 0)}${'\u00a0'}%</small>` : ''}</td>${any ? html`
          <td>${g[k] ? `${fmtN(k, g[k])}${u}` : '–'}</td>
          <td class="${cls(gap.state === 'over' && (k === 'protein' || k === 'fiber' ? 'is-good' : 'is-over'))}">${gap.state === 'nogoal' ? '–' : gap.state === 'over' ? html`${fmtN(k, gap.value)}${u}<small>drüber</small>` : gap.state === 'exact' ? '0' : `${fmtN(k, gap.value)}${u}`}</td>` : ''}</tr>`;
      })}</tbody>
    </table>
    ${kg ? html`<p class="hint vals-kg">Eiweiß je Kilo Körpergewicht: <b>${fmtNum(tot.protein / kg, 2)} g</b>${g.protein ? `, Ziel ${fmtNum(g.protein / kg, 2)} g` : ''} (bei ${fmtNum(kg, 1)}${'\u00a0'}kg)</p>` : ''}`;
}
