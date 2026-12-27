/* Ansicht Fortschritt mit Wochenstand. */

import { DAY_MS } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, addDays, mondayOf, isoTs, fmtDate, fmtNum, clamp, plural, haptic
} from './utils.js';
import { unitLabel } from './workout-math.js';
import { VIZ_COLORS, vizColor, renderLineChart } from './charts.js';
import { computeWeekReview } from './week-review.js';
import { exerciseName, fmtSetShort, trackedExercises, progressionGroups } from './training-logic.js';
import { S, Idx } from './state.js';
import { renderView, segmented, infoNote, emptyState, isFoldOpen } from './ui.js';
import { Actions, Changes } from './registry.js';

/* ---------- Fortschritt ---------------------------------------------------------- */
const PROGRESS_PAGE = 40;   // Einheiten je Seite in der Liste unter dem Diagramm
const METRICS = {
  e1rm: { label: 'Geschätztes 1RM', short: '1RM', digits: 1 },
  maxWeight: { label: 'Maximale Last', short: 'Max. Last', digits: 2 },
  volume: { label: 'Volumen', short: 'Volumen', digits: 0 }
};

function fmtMetric(metric, value, unit) {
  if (!Number.isFinite(value)) return '–';
  if (metric === 'volume') return unit === 'pin' ? fmtNum(value, 0) : `${fmtNum(value, 0)} kg`;
  const v = fmtNum(value, METRICS[metric].digits);
  return unit === 'pin' ? `Pin ${v}` : `${v} kg`;
}

export function progressState() {
  const tracked = trackedExercises();
  const ui = S.ui.prog;
  if (!tracked.length) return { tracked };
  if (!ui.exerciseId || !tracked.some((e) => e.id === ui.exerciseId)) { ui.exerciseId = tracked[0].id; ui.filter = 'AUTO'; }
  if (!METRICS[ui.metric]) ui.metric = 'e1rm';

  const groups = progressionGroups(ui.exerciseId);
  const kg = groups.filter((g) => g.unit === 'kg');
  const pin = groups.filter((g) => g.unit === 'pin');

  // kg und Pin werden nie in einem Diagramm gemischt
  let filter = ui.filter;
  const valid = filter === 'ALL_KG' ? kg.length > 1 : filter === 'ALL_PIN' ? pin.length > 1 : groups.some((g) => g.machineId === filter);
  if (!valid) {
    const lastT = (list) => Math.max(0, ...list.flatMap((g) => g.points.map((p) => p.t)));
    const usePin = pin.length > 0 && (kg.length === 0 || lastT(pin) >= lastT(kg));
    const list = usePin ? pin : kg;
    filter = list.length > 1 ? (usePin ? 'ALL_PIN' : 'ALL_KG') : list[0].machineId;
    ui.filter = filter;
  }
  const shown = (filter === 'ALL_KG' ? kg : filter === 'ALL_PIN' ? pin : groups.filter((g) => g.machineId === filter)).slice(0, VIZ_COLORS.length);
  const unit = shown[0].unit;
  const metric = ui.metric;

  const todayT = isoTs(todayIso());
  const allPoints = shown.flatMap((g) => g.points);
  const earliest = Math.min(...allPoints.map((p) => p.t));
  const latest = Math.max(...allPoints.map((p) => p.t));
  const xMax = Math.max(todayT, latest);
  const xMin = ui.range === '1M' ? xMax - 30 * DAY_MS : ui.range === '1Y' ? xMax - 365 * DAY_MS : Math.min(earliest, xMax - 7 * DAY_MS);

  const series = shown.map((g) => {
    const inWindow = g.points.filter((p) => p.t >= xMin && p.t <= xMax);
    return {
      id: g.machineId, name: g.name, unit: g.unit, color: vizColor(g.slot), all: g.points, inWindow,
      points: inWindow.map((p) => ({ t: p.t, y: p[metric], date: p.date, tip: `Top-Satz ${fmtSetShort(p.topSet)}` }))
    };
  });
  return { tracked, groups, kg, pin, filter, shown, unit, metric, xMin, xMax, series, single: shown.length === 1 };
}

function deltaParts(first, last, metric) {
  const diff = last - first;
  if (!Number.isFinite(diff)) return null;
  const pct = first > 0 ? (diff / first) * 100 : null;
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  return {
    klass: diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : '',
    abs: `${sign}${fmtNum(Math.abs(diff), METRICS[metric].digits)}`,
    pct: pct !== null ? `${sign}${fmtNum(Math.abs(pct), 1)} %` : ''
  };
}

function deltaMarkup(first, last, metric) {
  const d = deltaParts(first, last, metric);
  if (!d) return '';
  return html`<span class="${d.klass === 'is-up' ? 'delta-up' : d.klass === 'is-down' ? 'delta-down' : ''}">${d.abs}${d.pct ? ` (${d.pct})` : ''}</span>`;
}

export function progressMarkup(st) {
  if (!st.tracked.length) {
    return html`<div class="card">${emptyState({
      iconName: 'chart',
      title: 'Noch kein Fortschritt zu sehen',
      text: 'Sobald du Einheiten mit Arbeitssätzen gespeichert hast, erscheint hier der Verlauf jeder Übung.'
    })}</div>`;
  }
  const ui = S.ui.prog;
  const { groups, kg, pin, filter, unit, metric, series, single } = st;
  const m = METRICS[metric];
  const unitText = metric === 'volume'
    ? (unit === 'pin' ? 'Pin-Stufe × Wdh.' : 'kg × Wdh.')
    : (unit === 'pin' ? 'in Pin-Stufen' : 'in kg');

  const chips = [
    kg.length > 1 && html`<button type="button" class="${cls('chip', filter === 'ALL_KG' && 'is-active')}" data-act="prog-filter" data-v="ALL_KG" aria-pressed="${filter === 'ALL_KG' ? 'true' : 'false'}">Alle kg-Geräte (${kg.length})</button>`,
    pin.length > 1 && html`<button type="button" class="${cls('chip', filter === 'ALL_PIN' && 'is-active')}" data-act="prog-filter" data-v="ALL_PIN" aria-pressed="${filter === 'ALL_PIN' ? 'true' : 'false'}">Alle Pin-Geräte (${pin.length})</button>`,
    ...groups.map((g) => html`
      <button type="button" class="${cls('chip', filter === g.machineId && 'is-active')}" data-act="prog-filter" data-v="${g.machineId}" aria-pressed="${filter === g.machineId ? 'true' : 'false'}">
        <span class="chip-dot" style="background:${vizColor(g.slot)}"></span>${g.name}<small class="muted">· ${unitLabel(g.unit)}</small>
      </button>`)
  ];

  // Kennzahlen nur für EIN Gerät – Werte verschiedener Geräte sind nicht vergleichbar
  let tiles = '';
  let bests = '';
  let note = '';
  if (single) {
    const s = series[0];
    const pts = s.points;
    const all = s.all;
    if (pts.length) {
      const first = pts[0].y;
      const last = pts[pts.length - 1].y;
      const dl = pts.length > 1 ? deltaParts(first, last, metric) : null;
      tiles = html`
        <div class="tiles tiles--rule">
          <div class="tile"><p class="tile-label">Start</p><p class="tile-value">${fmtMetric(metric, first, unit)}</p><p class="tile-note num">${fmtDate(pts[0].date, 'short')}</p></div>
          <div class="tile"><p class="tile-label">Aktuell</p><p class="tile-value">${fmtMetric(metric, last, unit)}</p><p class="tile-note num">${fmtDate(pts[pts.length - 1].date, 'short')}</p></div>
          <div class="tile"><p class="tile-label">Veränderung</p><p class="${cls('tile-value', dl && dl.klass)}">${dl ? dl.abs : '–'}</p><p class="tile-note num">${dl ? dl.pct : ''}</p></div>
        </div>`;
    }
    const bestsOpen = isFoldOpen('prog-bests');
    const bestWeight = Math.max(...all.map((p) => p.maxWeight));
    bests = html`
      <section class="card" aria-labelledby="best-title">
        <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="prog-bests" aria-expanded="${bestsOpen ? 'true' : 'false'}" aria-controls="fold-prog-bests">
          <span class="fold-btn-text">
            <h2 class="card-title" id="best-title">Bestwerte</h2>
            <p class="card-sub">${bestsOpen
              ? `Gesamter Zeitraum · ${s.name}`
              : `Max ${fmtMetric('maxWeight', bestWeight, unit)} · ${plural(all.length, 'Einheit', 'Einheiten')} · ${s.name}`}</p>
          </span>
          ${icon('chevron-down', 'fold-chevron')}
        </button>
        ${bestsOpen ? html`
          <div class="card-body" id="fold-prog-bests">
            <div class="tiles tiles--4">
              <div class="tile"><p class="tile-label">Bestes 1RM (geschätzt)</p><p class="tile-value">${fmtMetric('e1rm', Math.max(...all.map((p) => p.e1rm)), unit)}</p></div>
              <div class="tile"><p class="tile-label">Maximale Last</p><p class="tile-value">${fmtMetric('maxWeight', bestWeight, unit)}</p></div>
              <div class="tile"><p class="tile-label">Größtes Volumen</p><p class="tile-value">${fmtMetric('volume', Math.max(...all.map((p) => p.volume)), unit)}</p></div>
              <div class="tile"><p class="tile-label">Einheiten</p><p class="tile-value">${all.length}</p></div>
            </div>
          </div>` : ''}
      </section>`;
    const mach = Idx.mach(s.id);
    if (mach && mach.setupNote) note = html`<div class="notice">${icon('sliders')}<div class="notice-text"><b>Einstellung</b><span>${mach.setupNote}</span></div></div>`;
  }

  const legend = !single ? html`
    <div class="legend">
      ${series.map((s) => {
        const pts = s.points;
        return html`
          <div class="legend-row">
            <span class="legend-key" style="background:${s.color}"></span>
            <span class="legend-name">${s.name}</span>
            <span class="legend-val">${pts.length
              ? html`<b>${fmtMetric(metric, pts[pts.length - 1].y, unit)}</b> ${pts.length > 1 ? deltaMarkup(pts[0].y, pts[pts.length - 1].y, metric) : ''}`
              : 'keine Daten im Zeitraum'}</span>
          </div>`;
      })}
    </div>` : '';

  // Liste = Tabellen-Ansicht des Diagramms (alle Einheiten, unabhängig vom Zeitraum; seitenweise nachladbar)
  const totalRows = series.reduce((n, s) => n + s.all.length, 0);
  const listLimit = Math.max(PROGRESS_PAGE, Number(ui.listLimit) || 0);
  const rows = series
    .flatMap((s) => s.all.map((p) => ({ s, p })))
    .sort((a, b) => b.p.t - a.p.t)
    .slice(0, listLimit);
  const moreRows = totalRows - rows.length;

  return html`
    <div class="field">
      <label class="field-label" for="prog-ex">Übung</label>
      <div class="select-wrap">
        <select class="input" id="prog-ex" data-change="prog-exercise">
          ${st.tracked.map((e) => html`<option value="${e.id}" ${e.id === ui.exerciseId ? raw('selected') : ''}>${e.name} (${e.sessionCount}×)</option>`)}
        </select>
        ${icon('chevron-down', 'select-chevron')}
      </div>
    </div>

    <div class="chips" role="group" aria-label="Gerät auswählen">${chips}</div>

    ${segmented({ act: 'prog-metric', value: metric, label: 'Kennzahl', options: Object.entries(METRICS).map(([value, x]) => ({ value, label: x.short })) })}

    <section class="card chart-card" aria-labelledby="chart-title">
      <div class="card-head">
        <div>
          <h2 class="card-title" id="chart-title">${m.label}</h2>
          <p class="card-sub">${unitText}</p>
        </div>
        ${segmented({ act: 'prog-range', value: ui.range, label: 'Zeitraum', small: true, options: [{ value: '1M', label: '1 M' }, { value: '1Y', label: '1 J' }, { value: 'ALL', label: 'Alle' }] })}
      </div>
      <div class="card-body">
        <div class="chart" id="prog-chart" data-morph-skip></div>
        ${legend}
        ${metric === 'e1rm' ? html`<div class="chart-info">${infoNote('e1rm', 'Das geschätzte 1RM wird aus Last und Wiederholungen berechnet (Partials zählen halb). Es ist ein Vergleichswert, kein getestetes Maximum.', 'Wie wird das berechnet?')}</div>` : ''}
        ${metric === 'volume' ? html`<div class="chart-info">${infoNote('volume', 'Volumen = Last × Wiederholungen aller Arbeitssätze einer Einheit, inklusive Drop-Stufen.', 'Wie wird das berechnet?')}</div>` : ''}
      </div>
    </section>

    ${tiles}
    ${note}
    ${bests}

    ${(() => {
      const histOpen = isFoldOpen('prog-hist');
      const latestRow = rows[0];
      return html`
        <section class="card" aria-labelledby="hist-title">
          <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="prog-hist" aria-expanded="${histOpen ? 'true' : 'false'}" aria-controls="fold-prog-hist">
            <span class="fold-btn-text">
              <h2 class="card-title" id="hist-title">${single ? 'Verlauf an diesem Gerät' : 'Verlauf'}</h2>
              <p class="card-sub">${histOpen
                ? `${plural(totalRows, 'Einheit', 'Einheiten')}${moreRows > 0 ? ` · die letzten ${rows.length} werden angezeigt` : ''}`
                : `${plural(totalRows, 'Einheit', 'Einheiten')}${latestRow ? ` · zuletzt ${fmtDate(latestRow.p.date, 'short')}` : ''}`}</p>
            </span>
            ${icon('chevron-down', 'fold-chevron')}
          </button>
          ${histOpen ? html`
            <div class="card-body" id="fold-prog-hist" style="padding-top:4px">
              <div class="hist-rows">
                ${rows.map(({ s, p }) => html`
                  <div class="hist-row">
                    <div class="hist-row-top">
                      <span class="hist-row-date">${fmtDate(p.date, 'medium')}${!single ? html`<small class="muted" style="font-weight:500"> · ${s.name}</small>` : ''}</span>
                      <span class="hist-row-meta">1RM ${fmtMetric('e1rm', p.e1rm, s.unit)} · Vol. ${fmtMetric('volume', p.volume, s.unit)}</span>
                    </div>
                    <div class="pills">${p.sets.map((x) => setPill(x, s.unit))}</div>
                  </div>`)}
              </div>
              ${moreRows > 0 ? html`
                <button type="button" class="btn btn--soft btn--block hist-rows-more" data-act="prog-more">
                  Ältere Einheiten laden (${fmtNum(moreRows, 0)} weitere)
                </button>` : ''}
            </div>` : ''}
        </section>`;
    })()}`;
}

/** Ein Satz als kompakte Marke: „82,5 kg × 8 +1“ bzw. mit Basis + Zusatz bei Körpergewicht. */
export function setPill(s, unit) {
  const tag = s.type === 'warmup' ? 'W' : s.type === 'dropset' ? 'D' : '';
  const hasBw = unit !== 'pin' && Number.isFinite(Number(s.bwBase)) && Number(s.bwBase) > 0 && Number.isFinite(Number(s.bwExtra));
  const load = hasBw
    ? html`${fmtNum(s.weight)} kg <small>(${fmtNum(s.bwBase, 1)} ${Number(s.bwExtra) < 0 ? `−${fmtNum(Math.abs(s.bwExtra), 2)}` : `+${fmtNum(s.bwExtra, 2)}`})</small>`
    : (unit === 'pin' ? `Pin ${fmtNum(s.weight)}` : `${fmtNum(s.weight)} kg`);
  const drops = s.type === 'dropset' && s.drops && s.drops.length
    ? html`<small>↓ ${s.drops.map((d) => `${fmtNum(d.weight)} × ${fmtNum(d.reps)}`).join(' ↓ ')}</small>` : '';
  return html`<span class="${cls('pill', `pill--${s.type}`)}">${tag ? html`<i>${tag}</i>` : ''}${load} × ${fmtNum(s.reps)}${Number(s.partials) > 0 ? html`<small>+${s.partials} P</small>` : ''}${drops}</span>`;
}

export function drawProgressChart(st) {
  const host = $('#prog-chart');
  if (!host || !st.tracked.length) return;
  const { metric, unit } = st;
  renderLineChart(host, {
    series: st.series.map((s) => ({ id: s.id, name: s.name, color: s.color, points: s.points })),
    xMin: st.xMin,
    xMax: st.xMax,
    label: `${METRICS[metric].label} – ${exerciseName(S.ui.prog.exerciseId)}`,
    formatValue: (v) => fmtMetric(metric, v, unit),
    formatTick: (v) => fmtNum(v, v % 1 === 0 ? 0 : 1),
    emptyText: 'Keine Einheiten im gewählten Zeitraum. Wähle einen längeren Zeitraum.'
  });
}

Changes['prog-exercise'] = (el) => {
  S.ui.prog.exerciseId = el.value;
  S.ui.prog.filter = 'AUTO';
  S.ui.prog.listLimit = PROGRESS_PAGE;
  renderView('stats');
};
Actions['prog-filter'] = (el) => { S.ui.prog.filter = el.dataset.v; S.ui.prog.listLimit = PROGRESS_PAGE; haptic(); renderView('stats'); };
Actions['prog-more'] = () => { S.ui.prog.listLimit = Math.max(PROGRESS_PAGE, Number(S.ui.prog.listLimit) || 0) + PROGRESS_PAGE; renderView('stats'); };
Actions['prog-metric'] = (el) => { S.ui.prog.metric = el.dataset.v; haptic(); renderView('stats'); };
Actions['prog-range'] = (el) => { S.ui.prog.range = el.dataset.v; haptic(); renderView('stats'); };

/* ---------- Wochenstand (Wochenvergleich ohne e1RM) -------------------------- */
export function progressTopSwitch(active) {
  return html`
    <div class="wr-top-switch">
      ${segmented({
        act: 'prog-view',
        value: active,
        label: 'Darstellung im Fortschritt',
        options: [
          { value: 'week', label: 'Wochenstand' },
          { value: 'exercise', label: 'Übungen' }
        ]
      })}
    </div>`;
}

function fmtSigned(n, digits = 0, suffix = '') {
  const num = Number(n) || 0;
  const sign = num > 0 ? '+' : num < 0 ? '−' : '±';
  return `${sign}${fmtNum(Math.abs(num), digits)}${suffix}`;
}

function fmtVolValue(v, unit) {
  return unit === 'pin' ? `${fmtNum(v, 0)} Vol.` : `${fmtNum(v, 0)} kg`;
}

function wrPlanIcon(status) {
  switch (status) {
    case 'done': return icon('check');
    case 'catchup': return icon('refresh');
    case 'sick': return icon('sick');
    case 'skip': return icon('skip');
    case 'missed': return icon('alert');
    case 'extra': return icon('plus');
    default: return icon('calendar');
  }
}

export function weekReviewMarkup() {
  const ui = S.ui.prog;
  const review = computeWeekReview({
    sessions: S.sessions,
    exercises: S.exercises,
    machines: S.machines,
    splits: S.splits,
    volumeTargets: S.volumeTargets,
    today: todayIso(),
    weekMonday: ui.weekMonday,
    compareMode: ui.compareMode,
    compareMonday: ui.compareMonday
  });

  if (review.compareMode === 'week' && !ui.compareMonday && review.compareMonday) {
    ui.compareMonday = review.compareMonday;
  }

  const weekOptions = review.availableWeeks.slice();
  if (!weekOptions.some((w) => w.monday === review.targetMonday)) {
    weekOptions.push({
      monday: review.targetMonday,
      sunday: review.targetSunday,
      week: review.targetWeek,
      year: review.targetYear,
      range: review.targetRange,
      workouts: review.totals.workouts,
      isCurrent: review.isCurrentWeek
    });
    weekOptions.sort((a, b) => b.monday.localeCompare(a.monday));
  }
  const multiYear = new Set(weekOptions.map((w) => w.year)).size > 1;
  const compareOptions = review.availableWeeks.filter((w) => w.workouts > 0 && w.monday !== review.targetMonday);
  const cmpMultiYear = new Set(compareOptions.map((w) => w.year)).size > 1;

  const controlsCard = html`
    <section class="card wr-ctrl" aria-label="Woche und Vergleich auswählen">
      <div class="wr-ctrl-row">
        <button type="button" class="icon-btn icon-btn--soft" data-act="wr-shift" data-dir="-1" aria-label="Vorherige Woche">${icon('chevron-left')}</button>
        <div class="select-wrap wr-week-select-wrap">
          <select class="input wr-select" id="wr-week" data-change="wr-week" aria-label="Woche auswählen">
            ${weekOptions.map((w) => html`
              <option value="${w.monday}" ${w.monday === review.targetMonday ? raw('selected') : ''}>
                KW ${w.week}${multiYear ? `/${String(w.year).slice(-2)}` : ''} · ${w.range}${w.isCurrent ? ' · Aktuell' : ''}
              </option>`)}
          </select>
          ${icon('chevron-down', 'select-chevron')}
        </div>
        <button type="button" class="icon-btn icon-btn--soft" data-act="wr-shift" data-dir="1" aria-label="Nächste Woche" ${review.isCurrentWeek ? raw('disabled') : ''}>${icon('chevron-right')}</button>
      </div>

      ${!review.isCurrentWeek ? html`
        <div class="wr-ctrl-today">
          <button type="button" class="pill-btn pill-btn--accent" data-act="wr-today">${icon('undo')}Zur aktuellen Woche</button>
        </div>` : ''}

      <div class="wr-ctrl-mode">
        ${segmented({
          act: 'wr-mode',
          value: review.compareMode,
          small: true,
          label: 'Vergleichen mit',
          options: [
            { value: 'prev', label: 'Vorwoche' },
            { value: 'avg4', label: 'Ø 4 Wo.' },
            { value: 'week', label: 'KW wählen' }
          ]
        })}
      </div>

      ${review.compareMode === 'week' ? html`
        <div class="wr-cmp-pick">
          <label class="wr-cmp-lbl" for="wr-compare-week">Vergleich</label>
          ${compareOptions.length ? html`
            <div class="select-wrap wr-cmp-select-wrap">
              <select class="input wr-select" id="wr-compare-week" data-change="wr-compare-week" aria-label="Vergleichswoche auswählen">
                ${compareOptions.map((w) => html`
                  <option value="${w.monday}" ${w.monday === review.compareMonday ? raw('selected') : ''}>
                    KW ${w.week}${cmpMultiYear ? `/${String(w.year).slice(-2)}` : ''} · ${w.range} (${plural(w.workouts, 'Einh.', 'Einh.')})
                  </option>`)}
              </select>
              ${icon('chevron-down', 'select-chevron')}
            </div>` : html`<span class="wr-cmp-empty">Noch keine weitere Trainingswoche vorhanden</span>`}
        </div>` : ''}
    </section>`;

  const planOpen = isFoldOpen('wr-plan');
  const planSummary = review.plan.plannedCount > 0
    ? `${review.plan.doneCount} von ${review.plan.plannedCount} Einheiten`
    : plural(review.totals.workouts, 'Einheit', 'Einheiten');
  const planBadge = review.plan.catchupItems.length
    ? html`<span class="badge badge--accent">${icon('refresh')}${review.plan.catchupItems.some((c) => /nachgeholt/.test(c.note)) ? 'Nachgeholt' : 'Verschoben'}</span>`
    : '';
  const planCard = review.plan.items.length ? html`
    <section class="card wr-plan-card" aria-labelledby="wr-plan-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="wr-plan" aria-expanded="${planOpen ? 'true' : 'false'}" aria-controls="fold-wr-plan">
        <span class="fold-btn-text">
          <h2 class="card-title" id="wr-plan-title">Wochenplan</h2>
          <p class="card-sub">${planSummary}${!planOpen && review.plan.catchupItems.length ? ` · ${review.plan.catchupItems.length} angepasst` : ''}</p>
        </span>
        <span class="fold-toggle-end">
          ${planBadge}
          ${icon('chevron-down', 'fold-chevron')}
        </span>
      </button>
      ${planOpen ? html`
        <div class="card-body" id="fold-wr-plan">
          <div class="wr-plan-list">
            ${review.plan.items.map((p) => html`
              <div class="${cls('wr-plan-item', `is-${p.status}`)}">
                <span class="wr-plan-ico" aria-hidden="true">${wrPlanIcon(p.status)}</span>
                <span class="wr-plan-text">
                  <b>${p.name}</b>
                  <span class="wr-plan-note">${p.note}</span>
                </span>
              </div>`)}
          </div>
          ${review.plan.catchupItems.length ? html`
            <p class="wr-plan-hint">
              ${review.plan.catchupItems.map((c) => `„${c.name}“ (${c.note})`).join(' · ')} – zählt normal im Vergleich.
            </p>` : ''}
        </div>` : ''}
    </section>` : '';

  const t = review.totals;
  if (!t.workouts) {
    return html`
      ${controlsCard}
      <div class="card">
        ${emptyState({
          iconName: 'chart',
          title: `Keine Einheiten in KW ${review.targetWeek}`,
          text: review.isCurrentWeek
            ? 'Sobald du diese Woche trainiert hast, siehst du hier deinen aktiven Vergleich bei Gewicht, Wiederholungen und Volumen.'
            : 'In dieser Kalenderwoche wurden keine Trainingseinheiten gespeichert.'
        })}
      </div>
      ${planCard}`;
  }

  // Hero-Karte: Volumen-KPI & Sätze-KPI
  let volVal = `${fmtNum(t.totalWeekKg, 0)} kg`;
  let volSub = 'Gesamtvolumen dieser Woche';
  let volCls = '';
  if (t.comparedCount > 0 && (t.compKgCur > 0 || t.compKgBase > 0)) {
    volVal = fmtSigned(t.compKgDelta, 0, ' kg');
    volCls = t.compKgDelta > 0 ? 'delta-up' : t.compKgDelta < 0 ? 'delta-down' : '';
    const pctStr = t.compKgPct !== null ? `${fmtSigned(t.compKgPct, 1, ' %')} · ` : '';
    volSub = `${pctStr}${fmtNum(t.compKgCur, 0)} vs. ${fmtNum(t.compKgBase, 0)} kg`;
  } else if (t.comparedCount > 0 && (t.compPinCur > 0 || t.compPinBase > 0)) {
    volVal = t.compPinPct !== null ? fmtSigned(t.compPinPct, 1, ' %') : '±0 %';
    volCls = t.compPinDelta > 0 ? 'delta-up' : t.compPinDelta < 0 ? 'delta-down' : '';
    volSub = `Pin-Volumen · ${fmtNum(t.compPinCur, 0)} vs. ${fmtNum(t.compPinBase, 0)}`;
  }

  const setsSub = t.comparedCount > 0
    ? [
        t.compSetsDelta === 0 ? 'Gleiche Satzzahl' : `${fmtSigned(t.compSetsDelta, 1)} Sätze vs. Vergl.`,
        t.heavierCount > 0 ? `${t.heavierCount}× schwerer` : ''
      ].filter(Boolean).join(' · ')
    : `${plural(t.workouts, 'Einheit', 'Einheiten')}${t.weightPrCount > 0 ? ` · ${t.weightPrCount}× Bestlast` : ''}`;

  const upPct = t.comparedCount > 0 ? (t.upCount / t.comparedCount) * 100 : 0;
  const samePct = t.comparedCount > 0 ? (t.sameCount / t.comparedCount) * 100 : 0;
  const downPct = t.comparedCount > 0 ? Math.max(0, 100 - upPct - samePct) : 0;

  const heroCard = html`
    <section class="card wr-hero" aria-labelledby="wr-hero-title">
      <div class="wr-hero-top">
        <span class="wr-week-pill num">KW ${review.targetWeek} · ${review.targetRange}</span>
        <span class="wr-vs-pill">vs. ${review.compareLabel}</span>
      </div>
      <h2 class="wr-verdict" id="wr-hero-title">${review.headline}</h2>
      <p class="wr-sub">${review.subline}</p>

      ${t.comparedCount > 0 ? html`
        <div class="wr-ratio-wrap">
          <div class="wr-ratio" role="img" aria-label="${t.upCount} stärker, ${t.sameCount} stabil, ${t.downCount} schwächer">
            ${upPct > 0 ? html`<i class="wr-ratio-seg is-up" style="width:${upPct.toFixed(2)}%"></i>` : ''}
            ${samePct > 0 ? html`<i class="wr-ratio-seg is-same" style="width:${samePct.toFixed(2)}%"></i>` : ''}
            ${downPct > 0 ? html`<i class="wr-ratio-seg is-down" style="width:${downPct.toFixed(2)}%"></i>` : ''}
          </div>
          <div class="wr-legend num">
            <span class="wr-leg"><i class="is-up"></i>${t.upCount} stärker</span>
            <span class="wr-leg"><i class="is-same"></i>${t.sameCount} stabil</span>
            <span class="wr-leg"><i class="is-down"></i>${t.downCount} schwächer</span>
            ${t.newCount > 0 ? html`<span class="wr-leg-muted">· ${t.newCount} neu</span>` : ''}
            ${t.noBaselineCount > 0 ? html`<span class="wr-leg-muted">· ${t.noBaselineCount} ohne Vergl.</span>` : ''}
          </div>
        </div>` : ''}

      <div class="wr-kpis num">
        <div class="wr-kpi">
          <p class="wr-kpi-lbl">${t.comparedCount > 0 ? 'Volumen (vergleichbar)' : 'Wochen-Volumen'}</p>
          <p class="${cls('wr-kpi-val', volCls)}">${volVal}</p>
          <p class="wr-kpi-sub">${volSub}</p>
        </div>
        <div class="wr-kpi">
          <p class="wr-kpi-lbl">Arbeitssätze</p>
          <p class="wr-kpi-val">${t.totalWeekSets}<small> Sätze</small></p>
          <p class="wr-kpi-sub">${setsSub}</p>
        </div>
      </div>
    </section>`;

  const musclesOpen = isFoldOpen('wr-muscles');
  const topMuscle = review.muscleRows.length
    ? review.muscleRows.reduce((best, r) => (r.curSets > best.curSets ? r : best), review.muscleRows[0])
    : null;
  const musclesCard = review.muscleRows.length ? html`
    <section class="card wr-muscles-card" aria-labelledby="wr-muscles-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="wr-muscles" aria-expanded="${musclesOpen ? 'true' : 'false'}" aria-controls="fold-wr-muscles">
        <span class="fold-btn-text">
          <h2 class="card-title" id="wr-muscles-title">Volumen nach Muskelgruppe</h2>
          <p class="card-sub">${musclesOpen
            ? `Arbeitssätze · vs. ${review.compareLabel}`
            : `${plural(review.muscleRows.length, 'Muskelgruppe', 'Muskelgruppen')}${topMuscle && topMuscle.curSets > 0 ? ` · Top: ${topMuscle.name} (${fmtNum(topMuscle.curSets, 1)} S.)` : ''}`}</p>
        </span>
        ${icon('chevron-down', 'fold-chevron')}
      </button>
      ${musclesOpen ? html`
        <div class="card-body" id="fold-wr-muscles">
          <div class="wr-mrows">
            ${review.muscleRows.map((r) => {
              const curPct = clamp((r.curSets / review.maxMuscleSets) * 100, 0, 100);
              const basePct = clamp((r.baseSets / review.maxMuscleSets) * 100, 0, 100);
              const deltaText = r.delta === 0 ? '±0' : fmtSigned(r.delta, 1);
              return html`
                <div class="wr-mrow">
                  <div class="wr-mhead">
                    <span class="wr-mname-wrap">
                      <span class="wr-mname">${r.name}</span>
                      ${r.pending ? html`<span class="wr-mpend">Einheit offen</span>` : ''}
                    </span>
                    <span class="wr-mvals num">
                      <b>${fmtNum(r.curSets, 1)}</b>
                      <span class="wr-mbase">vs. ${fmtNum(r.baseSets, 1)}</span>
                      <em class="${cls('wr-mdelta', r.delta > 0 && 'is-up', r.delta < 0 && !r.pending && 'is-down')}">${deltaText}</em>
                    </span>
                  </div>
                  <div class="wr-mtrack" aria-hidden="true">
                    ${curPct > 0 ? html`<i class="wr-mfill" style="width:${curPct.toFixed(1)}%"></i>` : ''}
                    ${r.baseSets > 0 ? html`<i class="wr-mtick" style="left:${basePct.toFixed(1)}%"></i>` : ''}
                  </div>
                </div>`;
            })}
          </div>
          <div class="wr-mlegend">
            <span><i class="wr-mleg-bar"></i>KW ${review.targetWeek}</span>
            <span><i class="wr-mleg-tick"></i>${review.compareLabel}</span>
          </div>
        </div>` : ''}
    </section>` : '';

  const exFilter = ui.exFilter || 'all';
  const totalExercises = review.sessionGroups.reduce((n, g) => n + g.items.length, 0);
  const filteredGroups = review.sessionGroups
    .map((g) => ({
      ...g,
      items: exFilter === 'all' ? g.items : g.items.filter((it) => it.status === exFilter)
    }))
    .filter((g) => g.items.length > 0);

  const filterChips = [
    { v: 'all', label: `Alle (${totalExercises})` },
    { v: 'up', label: `↑ Stärker (${t.upCount})` },
    { v: 'down', label: `↓ Schwächer (${t.downCount})` },
    { v: 'same', label: `= Stabil (${t.sameCount})` }
  ];

  const exOpen = isFoldOpen('wr-exercises');
  const exCard = html`
    <section class="card wr-ex-card" aria-labelledby="wr-ex-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="wr-exercises" aria-expanded="${exOpen ? 'true' : 'false'}" aria-controls="fold-wr-exercises">
        <span class="fold-btn-text">
          <h2 class="card-title" id="wr-ex-title">Übungen im Vergleich</h2>
          <p class="card-sub">${exOpen
            ? `${plural(totalExercises, 'Übung', 'Übungen')} in KW ${review.targetWeek}`
            : `${plural(totalExercises, 'Übung', 'Übungen')} · ${t.upCount}↑ ${t.sameCount}= ${t.downCount}↓`}</p>
        </span>
        ${icon('chevron-down', 'fold-chevron')}
      </button>
      ${exOpen ? html`
        <div class="card-body wr-ex-card-body" id="fold-wr-exercises">
          <div class="chips wr-filters" role="group" aria-label="Übungen filtern">
            ${filterChips.map((f) => html`
              <button type="button" class="${cls('chip', exFilter === f.v && 'is-active')}" data-act="wr-filter" data-v="${f.v}"
                      aria-pressed="${exFilter === f.v ? 'true' : 'false'}">${f.label}</button>`)}
          </div>

          ${filteredGroups.length ? filteredGroups.map((g) => {
            const grpClosed = ui.grpClosed.has(g.sessionId);
            return html`
              <div class="${cls('wr-grp', grpClosed && 'is-closed')}" data-key="grp-${g.sessionId}">
                <button type="button" class="wr-grp-head" data-act="wr-grp-toggle" data-grp="${g.sessionId}" aria-expanded="${grpClosed ? 'false' : 'true'}">
                  <span class="wr-grp-info">
                    <span class="wr-grp-title">${g.splitName}</span>
                    <span class="wr-grp-date num">${g.wdLabel} · ${fmtDate(g.date, 'short')}${g.catchupLabel ? ` · ${g.catchupLabel}` : ''}</span>
                  </span>
                  ${icon('chevron-down', 'wr-grp-chevron')}
                </button>
                ${grpClosed ? '' : html`
                  <div class="wr-ex-list">
                    ${g.items.map((it) => {
                      const open = ui.exOpen.has(it.key);
                      const subText = it.base
                        ? `${it.base.topLabel} → ${it.cur.topLabel}${it.baseSource.isFallback ? ` · vs. ${it.baseSource.sourceLabel}` : ''}`
                        : `${it.cur.topLabel} · ${plural(it.cur.setCount, 'Satz', 'Sätze')}`;
                      return html`
                        <div class="${cls('wr-ex', open && 'is-open')}" data-key="${it.key}">
                          <button type="button" class="wr-ex-head" data-act="wr-toggle" data-wr-key="${it.key}" aria-expanded="${open ? 'true' : 'false'}">
                            <span class="wr-ex-main">
                              <span class="wr-ex-title-row">
                                <span class="wr-ex-name">${it.exerciseName}</span>
                                ${it.isWeightPR ? html`<span class="pr-badge">${icon('trophy')}Bestlast</span>` : ''}
                              </span>
                              <span class="wr-ex-sub num">${subText}</span>
                            </span>
                            <span class="wr-ex-end">
                              <span class="${cls('wr-badge num', `is-${it.status}`)}">
                                ${it.status === 'up' ? icon('arrow-up') : it.status === 'down' ? icon('arrow-down') : ''}${it.badge}
                              </span>
                              ${icon('chevron-down', 'wr-chevron')}
                            </span>
                          </button>
                          <div class="wr-ex-body-wrap" ${open ? '' : raw('inert')}>
                            <div class="wr-ex-body">
                              <p class="wr-ex-mach">${it.machineName} · ${unitLabel(it.unit)}</p>
                              <div class="wr-ex-block">
                                <span class="wr-ex-lbl">KW ${review.targetWeek} (${fmtVolValue(it.cur.totalVolume, it.unit)})</span>
                                <div class="pills">${it.cur.sets.map((s) => setPill(s, it.unit))}</div>
                              </div>
                              ${it.base ? html`
                                <div class="wr-ex-block">
                                  <span class="wr-ex-lbl">Vergleich: ${it.baseSource.sourceLabel}${it.baseSource.sourceDate ? ` (${fmtDate(it.baseSource.sourceDate, 'short')})` : ''} · ${fmtVolValue(it.base.totalVolume, it.unit)}</span>
                                  ${it.base.sets.length
                                    ? html`<div class="pills">${it.base.sets.map((s) => setPill(s, it.unit))}</div>`
                                    : html`<p class="wr-ex-avg num">Schnitt über ${it.baseSource.sampleWeeks} aktive Wochen: Ø ${fmtNum(it.base.setCount, 1)} Sätze · Ø ${fmtNum(it.base.totalEffReps, 1)} Wdh. gesamt</p>`}
                                </div>
                                ${it.cmp ? html`
                                  <p class="wr-ex-voldelta num">
                                    Volumen-Unterschied:
                                    <b class="${it.cmp.volDiff > 0 ? 'delta-up' : it.cmp.volDiff < 0 ? 'delta-down' : ''}">
                                      ${fmtSigned(it.cmp.volDiff, 0, it.unit === 'pin' ? '' : ' kg')} (${fmtSigned(it.cmp.volPct, 1, ' %')})
                                    </b>
                                  </p>` : ''}` : ''}
                              <button type="button" class="text-btn wr-ex-link" data-act="wr-open-ex" data-ex="${it.exerciseId}" data-mach="${it.machineId}">
                                ${icon('chart')}Übungsverlauf öffnen
                              </button>
                            </div>
                          </div>
                        </div>`;
                    })}
                  </div>`}
              </div>`;
          }) : html`<p class="hint" style="padding:12px 0">Keine Übungen in diesem Filter.</p>`}

          <div class="wr-info">${infoNote('wr-logic', 'Jede Übung wird an demselben Gerät anhand von echtem Gewicht, Wiederholungen (inkl. Partials) und Volumen verglichen. Nachgeholte Einheiten werden automatisch ihrem geplanten Split zugeordnet.', 'So vergleicht der Wochenstand')}</div>
        </div>` : ''}
    </section>`;

  return html`${controlsCard}${heroCard}${planCard}${musclesCard}${exCard}`;
}

Actions['prog-view'] = (el) => {
  const v = el.dataset.v === 'exercise' ? 'exercise' : 'week';
  if (S.ui.prog.view === v) return;
  S.ui.prog.view = v;
  haptic();
  renderView('stats');
};
Actions['wr-shift'] = (el) => {
  const dir = Number(el.dataset.dir) || 0;
  const curMon = mondayOf(todayIso());
  const base = S.ui.prog.weekMonday || curMon;
  const next = addDays(base, 7 * dir);
  if (next > curMon) return;
  S.ui.prog.weekMonday = next === curMon ? null : next;
  S.ui.prog.exOpen.clear();
  S.ui.prog.grpClosed.clear();
  haptic();
  renderView('stats');
};
Actions['wr-today'] = () => {
  S.ui.prog.weekMonday = null;
  S.ui.prog.exOpen.clear();
  S.ui.prog.grpClosed.clear();
  haptic();
  renderView('stats');
};
Changes['wr-week'] = (el) => {
  const curMon = mondayOf(todayIso());
  S.ui.prog.weekMonday = el.value === curMon ? null : el.value;
  S.ui.prog.exOpen.clear();
  S.ui.prog.grpClosed.clear();
  renderView('stats');
};
Actions['wr-mode'] = (el) => {
  const v = el.dataset.v;
  if (!['prev', 'avg4', 'week'].includes(v) || S.ui.prog.compareMode === v) return;
  S.ui.prog.compareMode = v;
  haptic();
  renderView('stats');
};
Changes['wr-compare-week'] = (el) => {
  S.ui.prog.compareMonday = el.value || null;
  renderView('stats');
};
Actions['wr-filter'] = (el) => {
  S.ui.prog.exFilter = el.dataset.v || 'all';
  haptic();
  renderView('stats');
};
Actions['wr-toggle'] = (el) => {
  const key = el.dataset.wrKey;
  if (!key) return;
  if (S.ui.prog.exOpen.has(key)) S.ui.prog.exOpen.delete(key);
  else S.ui.prog.exOpen.add(key);
  haptic();
  renderView('stats');
};
Actions['wr-open-ex'] = (el) => {
  const exId = el.dataset.ex;
  const machId = el.dataset.mach;
  if (!exId) return;
  S.ui.prog.view = 'exercise';
  S.ui.prog.exerciseId = exId;
  S.ui.prog.filter = machId || 'AUTO';
  S.ui.prog.listLimit = PROGRESS_PAGE;
  haptic();
  renderView('stats');
  window.scrollTo(0, 0);
};

Actions['wr-grp-toggle'] = (el) => {
  const id = el.dataset.grp;
  if (!id) return;
  if (S.ui.prog.grpClosed.has(id)) S.ui.prog.grpClosed.delete(id);
  else S.ui.prog.grpClosed.add(id);
  haptic();
  renderView('stats');
};
