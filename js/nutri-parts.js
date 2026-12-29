/* Ernährung: gemeinsame Bausteine (Tagesstand, Balken, Wertezeile) für Tag, Mengen-Dialog, Verlauf und Netto-Analyse. */

import { raw, html, cls, clamp, fmtNum, ringSvg } from './utils.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, goalGap } from './nutrition-logic.js';

const share = (v, goal) => (goal ? clamp((Number(v) || 0) / goal, 0, 1) : 0);

/** Balken: Stand, dazu optional der Anteil, der gerade hinzukommt (add). */
export function barMarkup(value, goal, { add = 0, tone = '' } = {}) {
  const pct = (v) => +(share(v, goal) * 100).toFixed(2);
  return html`<span class="${cls('bar', tone && `bar--${tone}`)}" aria-hidden="true">${add
    ? html`<i class="is-add" style="width:${pct(value + add)}%"></i>` : ''}<i style="width:${pct(value)}%"></i></span>`;
}

/** Große Angabe für Kalorien oder Eiweiß: was noch fehlt, Ring, „x von y“. Mit add (Dialoge) ein Balken, der zeigt, was dazukommt. */
export function bigMeter(key, eaten, goal, { add = null } = {}) {
  const unit = key === 'kcal' ? 'kcal' : 'g Eiweiß';
  const total = eaten + (add || 0);
  const gap = goalGap(key, total, goal);
  const good = key === 'protein';
  const head = gap.state === 'nogoal' ? 'Gegessen' : gap.state === 'open' ? 'Noch' : gap.state === 'over' && !good ? (add === null ? 'Drüber' : 'Über dem Ziel') : 'Erreicht';
  const val = gap.state === 'open' || (gap.state === 'over' && !good) ? gap.value : total;
  const dial = goal ? html`<span class="dial big-dial" aria-hidden="true">${raw(ringSvg(total / goal, 52, 5.5))}<span class="dial-text">${Math.round(total / goal * 100)}${total / goal < 0.995 ? html`<small>%</small>` : ''}</span></span>` : '';
  return html`
    <span class="${cls('big', `big--${key}`, gap.state === 'over' && !good && 'is-over')}" data-state="${gap.state}">
      <span class="big-head">${head}</span>
      <span class="big-val"><b>${fmtN(key, val)}</b> ${unit}</span>
      ${goal ? (add === null ? dial : barMarkup(eaten, goal, { add })) : ''}
      <span class="big-foot">${!goal ? 'kein Ziel festgelegt' : val === total && gap.state !== 'open' ? `Ziel ${fmtN(key, goal)}` : `${fmtN(key, total)} von ${fmtN(key, goal)}`}</span>
    </span>`;
}

export function macroMeter(key, eaten, goal) {
  const m = NUTRI_META[key];
  return html`
    <span class="mac" data-k="${key}">
      <span class="mac-name">${m.label.replace('Kohlenhydrate', 'Kohlen\u00adhydrate').replace('Ballaststoffe', 'Ballast\u00adstoffe')}</span>
      <span class="mac-val"><b>${fmtN(key, eaten)}</b>${goal ? ` / ${fmtN(key, goal)}` : ''} g</span>
      ${goal ? barMarkup(eaten, goal, { tone: 'quiet' }) : ''}
    </span>`;
}

/** Fünf Werte nebeneinander, immer in derselben Reihenfolge. */
export function fiveValues(v) {
  return html`<div class="five">${NUTRI_KEYS.map((k) => html`<span><b>${fmtN(k, v[k])}</b><small>${k === 'kcal' ? 'kcal' : `g ${NUTRI_META[k].short === 'Ballaststoffe' ? 'Ballastst.' : NUTRI_META[k].short}`}</small></span>`)}</div>`;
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
