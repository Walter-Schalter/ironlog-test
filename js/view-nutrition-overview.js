/* Ernährung: Übersicht und Statistik. */

import { DAY_MS, MONTHS_SHORT } from './constants.js';
import {
  esc, raw, html, cls, icon, todayIso, isValidIso, addDays, mondayOf, isoTs, isoWeek, fmtDate, relativeDay, fmtNum,
  clamp, meanOf, plural, haptic
} from './utils.js';
import { S } from './state.js';
import { renderView, segmented, emptyState, isFoldOpen } from './ui.js';
import { Actions, Changes } from './registry.js';
import { toggleFold } from './view-history.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, fmtG, emptyTotals, entryValues, sumEntries } from './nutrition-logic.js';
import { weightOn, proteinPerKg } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { setNutriDate } from './view-nutrition.js';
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
  const tracked = days.filter((d) => d.tracked);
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
      ${bodyTeaserMarkup()}
      ${rangeCtl}
      <div class="card">${emptyState({
        iconName: 'chart', title: 'Noch keine Daten',
        text: 'Sobald du Lebensmittel einträgst, siehst du hier Durchschnitte, Verlauf und Tageswerte.',
        action: html`<button type="button" class="btn btn--primary" data-act="nutri-tab" data-v="track">Zum Tracking</button>`
      })}</div>`;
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
  const tiles = NUTRI_KEYS.map((k) => {
    const share = goalAvg[k] && tracked.length ? avg[k] / goalAvg[k] : null;
    return html`
      <div class="${cls('navg-row', k === 'kcal' && 'navg-row--main')}" data-k="${k}">
        <div class="navg-top">
          <span class="navg-name">Ø ${NUTRI_META[k].label}</span>
          <span class="navg-val num"><b>${tracked.length ? fmtN(k, avg[k]) : '–'}</b>${goalAvg[k] ? html`<i> / ${fmtN(k, goalAvg[k])}</i>` : ''}<small> ${NUTRI_META[k].unit}</small></span>
        </div>
        ${share !== null ? html`
          <div class="navg-bar"><span class="navg-track"><i style="transform:scaleX(${clamp(share, 0, 1).toFixed(3)})"></i></span><span class="navg-pct num">${fmtNum(Math.round(share * 100), 0)} %</span></div>` : ''}
        ${k === 'protein' && tracked.length && perKgAvg !== null ? html`<p class="navg-note num">Ø ${fmtNum(Math.round(perKgAvg * 100) / 100, 2)} g/kg${goalAvg.protein && kgEnd ? ` · Ziel ${fmtNum(Math.round((goalAvg.protein / kgEnd) * 100) / 100, 2)}` : ''}</p>` : ''}
      </div>`;
  });

  return html`
    ${bodyTeaserMarkup()}
    ${rangeCtl}
    <section class="card card-pad" aria-labelledby="navg-title">
      <div class="nsec-head">
        <h2 class="card-title" id="navg-title">Durchschnitt</h2>
        <span class="card-sub num">${fmtDate(from, 'short')}–${fmtDate(to, 'short')} · ${plural(tracked.length, 'erfasster Tag', 'erfasste Tage')}${days.length > tracked.length ? ` von ${days.length}` : ''}</span>
      </div>
      <div class="navg">${tiles}</div>
      ${balance.days ? html`
        <div class="${cls('nbalance', balance.sum > 0.5 ? 'is-plus' : balance.sum < -0.5 ? 'is-minus' : '')}">
          <span class="nbalance-label">Kalorienbilanz zum Ziel<small>${plural(balance.days, 'erfasster Tag', 'erfasste Tage')} mit Ziel</small></span>
          <b class="num">${balance.sum > 0.5 ? '+' : balance.sum < -0.5 ? '−' : '±'}${fmtNum(Math.abs(Math.round(balance.sum)), 0)} kcal</b>
        </div>` : ''}
      ${days.length > tracked.length && tracked.length ? html`<p class="hint" style="margin-top:12px">Tage ohne Einträge zählen nicht mit.</p>` : ''}
    </section>

    ${nutriChartMarkup(days)}

    ${nutriDayListMarkup(days)}`;
}

Actions['nutri-range'] = (el) => {
  if (S.ui.nutri.range === el.dataset.v) return;
  S.ui.nutri.range = el.dataset.v;
  if (el.dataset.v === 'custom' && !S.ui.nutri.from) {
    S.ui.nutri.from = addDays(todayIso(), -13);
    S.ui.nutri.to = todayIso();
  }
  S.ui.nutri.bar = null;
  S.ui.nutri.listLimit = 30;
  haptic();
  renderView('nutrition');
};
Changes['nutri-from'] = (el) => { if (isValidIso(el.value)) { S.ui.nutri.from = el.value; S.ui.nutri.bar = null; renderView('nutrition'); } };
Changes['nutri-to'] = (el) => { if (isValidIso(el.value)) { S.ui.nutri.to = el.value; S.ui.nutri.bar = null; renderView('nutrition'); } };
Actions['nutri-metric'] = (el) => { S.ui.nutri.metric = el.dataset.v; S.ui.nutri.bar = null; haptic(); renderView('nutrition'); };
Actions['nutri-bar'] = (el) => { S.ui.nutri.bar = S.ui.nutri.bar === el.dataset.k ? null : el.dataset.k; renderView('nutrition'); };

/** Säulendiagramm mit Ziellinie. Ab 63 Tagen werden Wochen zusammengefasst (Ø der erfassten Tage). */
function nutriChartMarkup(days) {
  const metric = NUTRI_KEYS.includes(S.ui.nutri.metric) ? S.ui.nutri.metric : 'kcal';
  const m = NUTRI_META[metric];
  const weekly = days.length > 62;
  let buckets;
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
      return { key, label: `KW ${isoWeek(key)}`, sub: `${fmtDate(list[0].date, 'short')}–${fmtDate(list[list.length - 1].date, 'short')} · Ø aus ${plural(tr.length, 'Tag', 'Tagen')}`, val, goal };
    });
  } else {
    buckets = days.map((d) => ({ key: d.date, label: fmtDate(d.date, 'short'), sub: fmtDate(d.date, 'day'), val: d.tracked ? d.totals[metric] : null, goal: (d.goal && d.goal[metric]) || null }));
  }

  const W = 340;
  const H = 170;
  const padL = 34;
  const padR = 6;
  const padT = 10;
  const padB = 22;
  const maxVal = Math.max(1, ...buckets.map((b) => b.val || 0), ...buckets.map((b) => b.goal || 0));
  const nice = (() => {
    const raw0 = maxVal * 1.08;
    const mag = Math.pow(10, Math.floor(Math.log10(raw0)));
    const steps = [1, 2, 2.5, 5, 10];
    for (const s of steps) if (raw0 <= s * mag) return s * mag;
    return 10 * mag;
  })();
  const n = buckets.length;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const slot = innerW / Math.max(1, n);
  const barW = Math.max(2, Math.min(28, slot * 0.68));
  const y = (v) => padT + innerH - (v / nice) * innerH;
  const ticks = [0, nice / 2, nice];
  const labelEvery = Math.max(1, Math.ceil(n / 7));
  const sel = S.ui.nutri.bar;

  const bars = buckets.map((b, i) => {
    const x = padL + slot * i + (slot - barW) / 2;
    const over = b.goal && b.val !== null && b.val > b.goal * 1.0001;
    return b.val === null ? '' : raw(`<rect class="${cls('nbar', over && 'is-over', sel === b.key && 'is-sel')}" x="${x.toFixed(1)}" y="${y(b.val).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, padT + innerH - y(b.val)).toFixed(1)}" rx="${Math.min(4, barW / 2).toFixed(1)}"/>`);
  });
  const hits = buckets.map((b, i) => raw(`<rect class="nbar-hit" data-act="nutri-bar" data-k="${esc(b.key)}" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${innerH + padB}"><title>${esc(b.sub)}</title></rect>`));
  // Ziellinie als Stufenlinie (Ziele können sich im Zeitraum ändern)
  let goalPath = '';
  buckets.forEach((b, i) => {
    if (!b.goal) return;
    const x0 = padL + slot * i;
    const x1 = x0 + slot;
    const yy = y(b.goal).toFixed(1);
    const prev = buckets[i - 1];
    goalPath += (prev && prev.goal ? `L${x0.toFixed(1)},${yy}` : `M${x0.toFixed(1)},${yy}`) + `L${x1.toFixed(1)},${yy}`;
  });
  const xLabels = buckets.map((b, i) => (i % labelEvery === 0
    ? raw(`<text class="chart-tick" x="${(padL + slot * i + slot / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(weekly ? b.label.replace('KW ', '') : b.label.slice(0, 5))}</text>`)
    : ''));

  const selB = buckets.find((b) => b.key === sel) || null;
  const anyVal = buckets.some((b) => b.val !== null);

  return html`
    <section class="card card-pad chart-card" aria-labelledby="nchart-title">
      <div class="nsec-head">
        <h2 class="card-title" id="nchart-title">${m.label}${weekly ? ' · Wochenschnitt' : ''}</h2>
        <span class="card-sub">${weekly ? 'Ø je Woche aus erfassten Tagen' : 'je Tag'}${buckets.some((b) => b.goal) ? ' · Linie = Ziel' : ''}</span>
      </div>
      <div class="chips nmetric" role="group" aria-label="Wert im Diagramm">
        ${NUTRI_KEYS.map((k) => html`<button type="button" class="${cls('chip', k === metric && 'is-selected')}" data-act="nutri-metric" data-v="${k}" aria-pressed="${k === metric ? 'true' : 'false'}"><span>${NUTRI_META[k].short === 'Ballaststoffe' ? 'Ballaststoffe' : NUTRI_META[k].short}</span></button>`)}
      </div>
      ${anyVal ? html`
        <div class="nchart" data-k="${metric}" role="img" aria-label="${m.label} ${weekly ? 'je Woche' : 'je Tag'} im gewählten Zeitraum">
          <svg viewBox="0 0 ${W} ${H}">
            ${ticks.map((t) => raw(`<line class="chart-grid" x1="${padL}" x2="${W - padR}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text class="chart-tick" x="${padL - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${esc(fmtNum(Math.round(t), 0))}</text>`))}
            ${bars}
            ${goalPath ? raw(`<path class="ngoal-line" d="${goalPath}"/>`) : ''}
            ${xLabels}
            ${hits}
          </svg>
        </div>
        <p class="nchart-cap num" aria-live="polite">${selB
          ? html`<b>${selB.sub}</b> · ${selB.val === null ? 'keine Einträge' : `${fmtN(metric, selB.val)} ${m.unit}`}${selB.goal ? ` · Ziel ${fmtN(metric, selB.goal)} ${m.unit}` : ''}`
          : 'Säule antippen für den genauen Wert'}</p>` : html`<div class="chart-empty">Im gewählten Zeitraum gibt es keine Einträge.</div>`}
    </section>`;
}

function nutriDayListMarkup(days) {
  const tracked = days.filter((d) => d.tracked).reverse();
  if (!tracked.length) return '';
  const open = isFoldOpen('nutri-days');
  const limit = S.ui.nutri.listLimit || 30;
  const shown = tracked.slice(0, limit);
  const latest = tracked[0];
  return html`
    <section class="card nlog-card" aria-labelledby="nlog-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="nutri-days" aria-expanded="${open ? 'true' : 'false'}" aria-controls="fold-nutri-days">
        <span class="fold-btn-text">
          <h2 class="card-title" id="nlog-title">Tageswerte</h2>
          <p class="card-sub">${open
            ? `${plural(tracked.length, 'Tag', 'Tage')} · Antippen für Details`
            : `${plural(tracked.length, 'Tag', 'Tage')} · zuletzt ${fmtDate(latest.date, 'short')} (${fmtN('kcal', latest.totals.kcal)} kcal)`}</p>
        </span>
        ${icon('chevron-down', 'fold-chevron')}
      </button>
      ${open ? html`
        <div class="nlog-list" id="fold-nutri-days">
          ${shown.map((d) => {
            const dOpen = S.ui.nutri.open.has(d.date);
            const t = d.totals;
            const g = d.goal || {};
            const [, mm, dd] = d.date.split('-');
            const entries = Nutri.entriesOn(d.date);
            const doneDailies = Nutri.doneDailiesOn(d.date);
            const dailyTag = doneDailies.length === 1 ? doneDailies[0].name : (doneDailies.length > 1 ? `${doneDailies.length} Daily` : '');
            return html`
              <div class="${cls('log nlog', dOpen && 'is-open')}" data-key="${d.date}">
                <button type="button" class="log-head" data-act="nutri-log-toggle" data-id="${d.date}" aria-expanded="${dOpen ? 'true' : 'false'}">
                  <span class="log-date"><b class="num">${Number(dd)}</b><i>${MONTHS_SHORT[Number(mm) - 1]}</i></span>
                  <span class="log-main">
                    <span class="log-title"><span>${relativeDay(d.date) || fmtDate(d.date, 'day')}</span>${dailyTag ? html`<span class="nlog-creatine" aria-label="${doneDailies.map((x) => x.name).join(', ')} erledigt">${icon('check')}${dailyTag}</span>` : ''}</span>
                    <span class="log-sub num">${fmtN('kcal', t.kcal)}${g.kcal ? ` / ${fmtN('kcal', g.kcal)}` : ''} kcal · ${fmtN('protein', t.protein)}${g.protein ? ` / ${fmtN('protein', g.protein)}` : ''} g Eiweiß</span>
                  </span>
                  ${icon('chevron-down', 'log-chevron')}
                </button>
                <div class="log-body-wrap" ${dOpen ? '' : raw('inert')}>
                  <div class="log-body">
                    <div class="nlog-macros num">
                      ${NUTRI_KEYS.map((k) => html`<span><em>${NUTRI_META[k].short}</em><b>${fmtN(k, t[k])}${g[k] ? html`<i> / ${fmtN(k, g[k])}</i>` : ''} ${NUTRI_META[k].unit}</b></span>`)}
                    </div>
                    <ul class="nlog-entries">
                      ${entries.map((e) => html`<li><span class="num">${e.time}</span><span>${e.name}</span><span class="num">${e.quick ? '' : `${fmtG(e.grams)} · `}${fmtN('kcal', entryValues(e).kcal)} kcal</span></li>`)}
                    </ul>
                    <button type="button" class="btn btn--tonal" data-act="nutri-open-day" data-id="${d.date}">${icon('pencil')}Tag öffnen</button>
                  </div>
                </div>
              </div>`;
          })}
        </div>
        ${tracked.length > shown.length ? html`<button type="button" class="btn btn--ghost btn--block" data-act="nutri-log-more">${plural(tracked.length - shown.length, 'weiterer Tag', 'weitere Tage')} anzeigen</button>` : ''}` : ''}
    </section>`;
}

Actions['nutri-log-toggle'] = (el) => toggleFold(el, S.ui.nutri.open, el.dataset.id);
Actions['nutri-log-more'] = () => { S.ui.nutri.listLimit = (S.ui.nutri.listLimit || 30) + 30; renderView('nutrition'); };
Actions['nutri-open-day'] = (el) => {
  S.ui.nutri.tab = 'track';
  setNutriDate(el.dataset.id);
  window.scrollTo(0, 0);
};
