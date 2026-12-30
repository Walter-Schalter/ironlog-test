/* Ernährung: Übersicht und Statistik. */

import { DAY_MS, WEEKDAYS_SHORT } from './constants.js';
import {
  esc, raw, html, cls, icon, todayIso, isValidIso, addDays, mondayOf, weekdayOf, isoTs, isoWeek, fmtDate, isLongAgo, relativeDay, fmtNum,
  meanOf, plural, haptic
} from './utils.js';
import { S } from './state.js';
import { renderView, segmented, emptyState, actionSheet } from './ui.js';
import { Actions, Changes } from './registry.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, emptyTotals, sumEntries } from './nutrition-logic.js';
import { weightOn, proteinPerKg } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { openDayInfo } from './view-nutrition.js';
import { barMarkup } from './nutri-parts.js';
import { signed } from './stats-parts.js';
import { bodyTeaserMarkup } from './view-body.js';

/* ---------- Übersicht / Statistik ---------------------------------------------------------- */
const NUTRI_RANGES = [
  { value: '7', label: '7 Tage' },
  { value: '30', label: '30 Tage' },
  { value: 'all', label: 'Alle' },
  { value: 'custom', label: 'Zeitraum' }
];

function nutriRange() {
  const u = S.ui.nutri;
  const today = todayIso();
  const dates = Nutri.trackedDates();
  if (u.range === '7') return { from: addDays(today, -6), to: today };
  if (u.range === '30') return { from: addDays(today, -29), to: today };
  if (u.range === 'all') return { from: dates[0] || today, to: today };
  let from = isValidIso(u.from) ? u.from : addDays(today, -13);
  let to = isValidIso(u.to) ? u.to : today;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

function daysBetween(from, to) {
  return Math.round((isoTs(to) - isoTs(from)) / DAY_MS) + 1;
}

/** Tage im Zeitraum mit Summen; nur Tage mit Einträgen zählen für Durchschnitte. */
function nutriDays(from, to) {
  const out = [];
  const map = Nutri.byDate();
  const n = daysBetween(from, to);
  for (let i = 0; i < n; i++) {
    const date = addDays(from, i);
    const list = map.get(date);
    out.push({ date, tracked: Boolean(list && list.length), totals: list ? sumEntries(list) : emptyTotals(), goal: Nutri.goalFor(date), count: list ? list.length : 0 });
  }
  return out;
}

export function nutriOverviewMarkup() {
  const u = S.ui.nutri;
  const { from, to } = nutriRange();
  const days = nutriDays(from, to);
  const eaten = days.filter((d) => d.tracked);
  // Der heutige Tag ist noch nicht fertig: Er zählt im Durchschnitt nur mit, wenn es sonst nichts gibt
  const done = eaten.filter((d) => d.date !== todayIso());
  const tracked = done.length ? done : eaten;
  const skipsToday = tracked.length < eaten.length;
  const avg = emptyTotals();
  for (const d of tracked) for (const k of NUTRI_KEYS) avg[k] += d.totals[k];
  if (tracked.length) for (const k of NUTRI_KEYS) avg[k] /= tracked.length;
  const goalAvg = {};
  for (const k of NUTRI_KEYS) {
    const gs = tracked.map((d) => d.goal && d.goal[k]).filter((v) => v > 0);
    goalAvg[k] = gs.length ? gs.reduce((a, b) => a + b, 0) / gs.length : null;
  }

  const rangeCtl = html`
    ${segmented({ act: 'nutri-range', value: u.range, options: NUTRI_RANGES, label: 'Zeitraum', small: true })}
    ${u.range === 'custom' ? html`
      <div class="nrange-custom">
        <label class="field"><span class="field-label">Von</span><input class="input num" type="date" value="${from}" max="${to}" data-change="nutri-from"></label>
        <label class="field"><span class="field-label">Bis</span><input class="input num" type="date" value="${to}" min="${from}" max="${todayIso()}" data-change="nutri-to"></label>
      </div>` : ''}`;

  if (!Nutri.log.length) {
    return html`
      <div>${emptyState({
        iconName: 'chart', title: 'Noch keine Daten',
        text: '',
        action: html`<button type="button" class="btn btn--primary" data-act="nutri-page" data-v="track">Zum Tag</button>`
      })}</div>
      ${bodyTeaserMarkup()}`;
  }

  // Kumulierte Differenz zum Kalorienziel über alle erfassten Tage mit Ziel (Trainingstag-Ziel berücksichtigt)
  // Eiweiß je kg: jeder erfasste Tag mit dem an diesem Tag gültigen Gewicht
  const perKgDays = tracked.map((d) => proteinPerKg(d.totals.protein, weightOn(Nutri.weights, d.date))).filter((v) => v !== null);
  const perKgAvg = meanOf(perKgDays);
  const kgEnd = weightOn(Nutri.weights, to);
  const balance = { sum: 0, days: 0 };
  for (const d of tracked) {
    if (d.goal && d.goal.kcal) { balance.sum += d.totals.kcal - d.goal.kcal; balance.days += 1; }
  }
  const metric = NUTRI_KEYS.includes(u.metric) ? u.metric : 'kcal';
  // Fünf Zeilen: Durchschnitt gegen Ziel. Ein Tipp zeigt den Wert im Diagramm darüber.
  const rows = NUTRI_KEYS.map((k) => {
    const m = NUTRI_META[k];
    return html`
      <button type="button" class="${cls('avg', k === metric && 'is-on')}" data-act="nutri-metric" data-v="${k}" data-k="${k}" aria-pressed="${k === metric ? 'true' : 'false'}">
        <span class="avg-name">${m.label}</span>
        <span class="avg-val"><b>${tracked.length ? fmtN(k, avg[k]) : '–'}</b>${goalAvg[k] ? ` von ${fmtN(k, goalAvg[k])}` : ''} ${m.unit}</span>
        ${goalAvg[k] && tracked.length ? barMarkup(avg[k], goalAvg[k], { tone: k === metric ? '' : 'quiet' }) : ''}
      </button>`;
  });

  return html`
    ${rangeCtl}
    ${nutriChartMarkup(days, avg, goalAvg, tracked.length)}

    <section class="box avgs" aria-label="Durchschnitt je Tag">
      <p class="avgs-head"><b>Durchschnitt je Tag</b><span>${plural(tracked.length, 'Tag', 'Tage')}${skipsToday ? ' ohne heute' : ''}</span></p>
      ${rows}
      ${balance.days || perKgAvg ? html`<dl class="nums figs">
        ${balance.days ? html`<div><dt><small>${balance.days < tracked.length ? `Zum Ziel, ${plural(balance.days, 'Tag', 'Tage')}` : 'Zum Ziel'}</small></dt><dd><b>${signed(balance.sum, 0)}<s> kcal</s></b></dd></div>` : ''}
        ${perKgAvg ? html`<div><dt><small>Eiweiß je Kilo</small></dt><dd><b>${fmtNum(perKgAvg, 2)}<s> g${goalAvg.protein && kgEnd ? ` von ${fmtNum(goalAvg.protein / kgEnd, 2)}` : ''}</s></b></dd></div>` : ''}
      </dl>` : ''}
    </section>

    ${nutriDayListMarkup(days)}
    ${bodyTeaserMarkup()}`;
}

Actions['nutri-range'] = (el) => {
  if (S.ui.nutri.range === el.dataset.v) return;
  S.ui.nutri.range = el.dataset.v;
  if (el.dataset.v === 'custom' && !S.ui.nutri.from) {
    S.ui.nutri.from = addDays(todayIso(), -13);
    S.ui.nutri.to = todayIso();
  }
  S.ui.nutri.bar = null;
  S.ui.nutri.listLimit = 14;
  haptic();
  renderView('nutrition');
};
Changes['nutri-from'] = (el) => { if (isValidIso(el.value)) { S.ui.nutri.from = el.value; S.ui.nutri.bar = null; renderView('nutrition'); } };
Changes['nutri-to'] = (el) => { if (isValidIso(el.value)) { S.ui.nutri.to = el.value; S.ui.nutri.bar = null; renderView('nutrition'); } };
Actions['nutri-metric'] = (el) => { S.ui.nutri.metric = el.dataset.v; S.ui.nutri.bar = null; haptic(); renderView('nutrition'); };
Actions['nutri-metric-pick'] = async () => {
  const pick = await actionSheet({ title: 'Im Diagramm zeigen', actions: NUTRI_KEYS.map((k) => ({ value: k, label: NUTRI_META[k].label, selected: k === (S.ui.nutri.metric || 'kcal') })) });
  if (!pick) return;
  S.ui.nutri.metric = pick; S.ui.nutri.bar = null; renderView('nutrition');
};
Actions['nutri-bar'] = (el) => { S.ui.nutri.bar = S.ui.nutri.bar === el.dataset.k ? null : el.dataset.k; renderView('nutrition'); };

/**
 * Der Blickfang des Verlaufs: runde Säulen. Sie leuchten bis zum Gegessenen,
 * der dunkle Rest fehlt bis zum Ziel. Ab 63 Tagen werden Wochen zusammengefasst (Ø der erfassten Tage).
 */
function nutriChartMarkup(days, avg, goalAvg, count) {
  const metric = NUTRI_KEYS.includes(S.ui.nutri.metric) ? S.ui.nutri.metric : 'kcal';
  const m = NUTRI_META[metric];
  // Reicht der Zeitraum weit vor den ersten Eintrag zurück, beginnt das Diagramm dort statt mit leeren Monaten
  const first = days.findIndex((d) => d.tracked);
  if (days.length > 31 && first > 0) days = days.slice(Math.min(first, days.length - 31));
  const weekly = days.length > 62;
  let buckets;
  // Reicht der Zeitraum über mehr als ein Jahr, steht das Jahr dabei
  const long = days.length > 366;
  if (weekly) {
    const map = new Map();
    for (const d of days) {
      const key = mondayOf(d.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(d);
    }
    buckets = Array.from(map.entries()).map(([key, list]) => {
      const tr = list.filter((d) => d.tracked);
      const val = tr.length ? tr.reduce((n, d) => n + d.totals[metric], 0) / tr.length : null;
      const gs = tr.map((d) => d.goal && d.goal[metric]).filter((v) => v > 0);
      const goal = gs.length ? gs.reduce((a, b) => a + b, 0) / gs.length : (list[0].goal && list[0].goal[metric]) || null;
      return { key, label: long ? `${key.slice(5, 7)}/${key.slice(2, 4)}` : `KW ${isoWeek(key)}`, sub: `${fmtDate(list[0].date, 'short', true)} bis ${fmtDate(list[list.length - 1].date, long ? 'numeric' : 'short')} · Ø aus ${plural(tr.length, 'Tag', 'Tagen')}`, val, goal };
    });
  } else {
    buckets = days.map((d) => ({ key: d.date, label: days.length <= 8 ? WEEKDAYS_SHORT[weekdayOf(d.date) - 1] : `${Number(d.date.slice(8))}.${Number(d.date.slice(5, 7))}.`, sub: fmtDate(d.date, 'day'), val: d.tracked ? d.totals[metric] : null, goal: (d.goal && d.goal[metric]) || null }));
  }

  const W = 340;
  const H = 226;
  const padL = 0;
  const padR = 42;
  const padT = 10;
  const padB = 26;
  const maxVal = Math.max(1, ...buckets.map((b) => b.val || 0), ...buckets.map((b) => b.goal || 0));
  const nice = (() => {
    const raw0 = maxVal * 1.02;
    const mag = Math.pow(10, Math.floor(Math.log10(raw0)));
    const steps = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
    for (const s of steps) if (raw0 <= s * mag) return s * mag;
    return 10 * mag;
  })();
  const n = buckets.length;
  const innerH = H - padT - padB;
  const base = padT + innerH;
  const slot = (W - padL - padR) / Math.max(1, n);
  const barW = Math.max(1.6, Math.min(18, slot * 0.6));
  const y = (v) => base - (v / nice) * innerH;
  const ticks = [0, nice / 2, nice];
  const labelEvery = Math.max(1, Math.ceil(n / (weekly ? 5 : 7)));       // „KW 38“ ist breiter als „1.12.“
  const sel = S.ui.nutri.bar;
  /** Eine Säule mit runden Enden von null bis v. */
  const pillar = (c, x, v, from = 0) => (v > 0 ? `<path class="${c}" d="M${(x + barW / 2).toFixed(1)},${(y(from) - (from ? 0 : barW / 2)).toFixed(1)}V${Math.min(base - barW / 2 - 0.1, y(v) + barW / 2).toFixed(1)}"/>` : '');

  const bars = buckets.map((b, i) => {
    const x = padL + slot * i + (slot - barW) / 2;
    const val = b.val || 0;
    const over = metric === 'kcal' && b.goal && val > b.goal * 1.05;
    return raw(`<g class="${cls('nbar', over && 'is-over', b.val === null && 'is-none', sel === b.key && 'is-sel')}" style="--i:${i}">${
      pillar('nb-rest', x, b.goal || 0)}${over ? pillar('nb-over', x, val, b.goal) : ''}${pillar('nb-on', x, over ? b.goal : val)}</g>`);
  });
  const hits = buckets.map((b, i) => raw(`<rect class="nbar-hit" data-act="nutri-bar" data-k="${esc(b.key)}" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${innerH + padB}"><title>${esc(b.sub)}</title></rect>`));
  // Ist eine Säule höher als ihr Ziel, zeigt eine feine Kerbe, wo es liegt. Sonst zeigt es der dunkle Rest darüber.
  let goalPath = '';
  if (n <= 14) buckets.forEach((b, i) => {
    if (b.goal && b.val > b.goal * 1.01 && !(metric === 'kcal' && b.val > b.goal * 1.05)) goalPath += `M${(padL + slot * i + (slot - barW) / 2).toFixed(1)},${y(b.goal).toFixed(1)}h${barW.toFixed(1)}`;
  });
  const xLabels = buckets.map((b, i) => (i % labelEvery === 0
    ? raw(`<text class="chart-tick" x="${(padL + slot * i + slot / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(b.label)}</text>`)
    : ''));

  const selB = buckets.find((b) => b.key === sel) || null;
  const anyVal = buckets.some((b) => b.val !== null);

  return html`
    <section class="box nchart-box" aria-labelledby="nchart-title">
      <div class="nchart-head">
        <h2 id="nchart-title"><button type="button" class="nchart-pick" data-act="nutri-metric-pick" aria-label="${m.label}. Anderen Wert zeigen">${m.label}${icon('chevron-down')}</button></h2>
        <div aria-live="polite">
          <p class="nchart-big">${selB ? (selB.val === null ? html`<span>nichts eingetragen</span>` : html`<b>${fmtN(metric, selB.val)}</b> ${m.unit}`) : count ? html`<b>${fmtN(metric, avg[metric])}</b> ${m.unit}` : html`<b>–</b>`}</p>
          <p class="nchart-cap">${selB
            ? `${selB.sub}${selB.goal ? ` · Ziel ${fmtN(metric, selB.goal)}` : ''}`
            : `${weekly ? 'Schnitt je Tag, Säule je Woche' : 'Schnitt'}${goalAvg[metric] ? ` · Ziel ${fmtN(metric, goalAvg[metric])}` : ''}`}</p>
        </div>
      </div>
      ${anyVal ? html`
        <div class="nchart" data-k="${metric}" role="img" aria-label="${m.label} ${weekly ? 'je Woche' : 'je Tag'} im gewählten Zeitraum. Der dunkle Rest fehlt bis zum Ziel">
          <svg viewBox="0 0 ${W} ${H}" style="--thick:${barW.toFixed(1)}">
            <defs><linearGradient id="nb-fill" gradientUnits="userSpaceOnUse" x1="0" y1="${base}" x2="0" y2="${padT}"><stop class="nb-low" offset="0"/><stop class="nb-high" offset="0.85"/></linearGradient></defs>
            ${ticks.map((t) => raw(`<text class="chart-tick" x="${W}" y="${(y(t) + (t ? 4 : 0)).toFixed(1)}" text-anchor="end">${esc(fmtNum(Math.round(t), 0))}</text>`))}
            ${bars}
            ${goalPath ? raw(`<path class="ngoal-line" d="${goalPath}"/>`) : ''}
            ${xLabels}
            ${hits}
          </svg>
        </div>` : html`<div class="chart-empty">Im gewählten Zeitraum gibt es keine Einträge.</div>`}
    </section>`;
}

function nutriDayListMarkup(days) {
  const tracked = days.filter((d) => d.tracked).reverse();
  if (!tracked.length) return '';
  const limit = S.ui.nutri.listLimit || 14;
  const shown = tracked.slice(0, limit);
  const peak = Math.max(1, ...shown.map((d) => d.totals.kcal));
  return html`
    <section class="box dvals" aria-label="Tageswerte">
      <h2 class="box-title">Tageswerte</h2>
      ${shown.map((d) => html`
        <button type="button" class="${cls('dval', d.goal && d.goal.kcal && d.totals.kcal > d.goal.kcal * 1.05 && 'is-over')}" data-act="nutri-day-open" data-date="${d.date}" data-key="${d.date}">
          <span class="dval-day"><b>${relativeDay(d.date) || fmtDate(d.date, 'day', true)}</b>${isLongAgo(d.date) ? html`<small>${d.date.slice(0, 4)}</small>` : ''}</span>
          ${barMarkup(d.totals.kcal, (d.goal && d.goal.kcal) || peak)}
          <span class="${cls('dval-num', d.goal && d.goal.kcal && d.totals.kcal > d.goal.kcal * 1.05 && 'is-over')}"><b>${fmtN('kcal', d.totals.kcal)}</b> kcal</span>
          <span class="dval-num"><b>${fmtNum(d.totals.protein, 0)}</b> g E</span>
        </button>`)}
    </section>
    ${tracked.length > shown.length ? html`<button type="button" class="btn btn--ghost btn--block" data-act="nutri-log-more">${plural(tracked.length - shown.length, 'weiterer Tag', 'weitere Tage')}</button>` : ''}`;
}

Actions['nutri-day-open'] = (el) => { haptic(); openDayInfo(el.dataset.date, { full: true }); };
Actions['nutri-log-more'] = () => { S.ui.nutri.listLimit = (S.ui.nutri.listLimit || 14) + 30; renderView('nutrition'); };
