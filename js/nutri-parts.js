/* Ernährung: gemeinsame Bausteine (Tagesstand, Balken, Wertezeile) für Tag, Mengen-Dialog, Verlauf und Netto-Analyse. */

import { raw, html, cls, clamp, fmtNum, icon } from './utils.js';
import { gaugeMarkup } from './glut.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, goalGap } from './nutrition-logic.js';

const share = (v, goal) => (goal ? clamp((Number(v) || 0) / goal, 0, 1) : 0);

/** Balken: Stand, dazu optional der Anteil, der gerade hinzukommt (add). */
export function barMarkup(value, goal, { add = 0, tone = '' } = {}) {
  const pct = (v) => +(share(v, goal) * 100).toFixed(2);
  return html`<span class="${cls('bar', tone && `bar--${tone}`)}" aria-hidden="true">${add
    ? html`<i class="is-add" style="width:${pct(value + add)}%"></i>` : ''}<i style="width:${pct(value)}%"></i></span>`;
}

/** Was steht da? Noch offen, erreicht oder drüber: Beschriftung, Zahl und „x von y“ für Kalorien und Eiweiß. */
function reading(key, total, goal, live = false) {
  const gap = goalGap(key, total, goal);
  const good = key === 'protein';
  const over = gap.state === 'over' && !good;
  const val = gap.state === 'open' || over ? gap.value : total;
  return {
    state: gap.state, over, val,
    head: gap.state === 'nogoal' ? 'Gegessen' : gap.state === 'open' ? 'Noch' : over ? (live ? 'Über dem Ziel' : 'Drüber') : 'Erreicht',
    foot: !goal ? 'kein Ziel festgelegt' : val === total && gap.state !== 'open' ? `Ziel ${fmtN(key, goal)}` : `${fmtN(key, total)} von ${fmtN(key, goal)}`
  };
}

/** Angabe für Kalorien oder Eiweiß in Dialogen: was danach noch fehlt, darunter ein Balken, der zeigt, was dazukommt (add). */
export function bigMeter(key, eaten, goal, { add = 0 } = {}) {
  const r = reading(key, eaten + (add || 0), goal, true);
  return html`
    <span class="${cls('big', `big--${key}`, r.over && 'is-over')}" data-state="${r.state}" data-c="${key}">
      <span class="big-head">${r.head}</span>
      <span class="big-val"><b>${fmtN(key, r.val)}</b> ${key === 'kcal' ? 'kcal' : 'g Eiweiß'}</span>
      ${goal ? barMarkup(eaten, goal, { add }) : ''}
      <span class="big-foot">${r.foot}</span>
    </span>`;
}

/** Kalorien als Skala: der Blickfang des Tages. Mit add (Dialoge) glimmen die Striche, die gerade dazukommen. */
export function kcalGauge(eaten, goal, { add = null } = {}) {
  const live = add !== null;
  const total = eaten + (add || 0);
  const r = reading('kcal', total, goal, live);
  const f = goal ? eaten / goal : 0;
  return html`
    <span class="${cls('kgauge', live && 'kgauge--live', r.over && 'is-over')}" data-state="${r.state}" style="--lit:${clamp(goal ? total / goal : 0, 0, 1).toFixed(2)}">
      ${gaugeMarkup(f, html`
        <span class="kg-head">${r.head}</span>
        <span class="kg-val"><b>${fmtN('kcal', r.val)}</b> kcal</span>
        <span class="kg-foot">${r.foot}</span>`, { ticks: live ? 47 : 61, add: goal ? (add || 0) / goal : 0, over: Boolean(goal) && total > goal * 1.05 })}
    </span>`;
}

/** Eiweiß des Tages: eigene Zeile über den anderen Nährstoffen, mit dem, was noch fehlt. */
export function proteinRow(eaten, goal) {
  const r = reading('protein', eaten, goal);
  const done = r.state === 'over' || r.state === 'exact';
  return html`
    <span class="${cls('prot', done && 'is-done')}" data-c="protein">
      <span class="prot-name">Eiweiß</span>
      <span class="prot-val"><b>${fmtN('protein', eaten)}</b>${goal ? ` / ${fmtN('protein', goal)}` : ''} g</span>
      ${goal ? html`<span class="prot-left">${done ? html`${icon('check')}erreicht` : html`noch <b>${fmtN('protein', r.val)} g</b>`}</span>${barMarkup(eaten, goal)}` : ''}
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
  return html`<div class="five">${NUTRI_KEYS.map((k) => html`<span data-c="${k}"><b>${fmtN(k, v[k])}</b><small>${k === 'kcal' ? 'kcal' : `g ${NUTRI_META[k].short === 'Ballaststoffe' ? 'Ballastst.' : NUTRI_META[k].short}`}</small></span>`)}</div>`;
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
