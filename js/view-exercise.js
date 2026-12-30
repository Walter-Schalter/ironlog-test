/* Fortschritt › Übungen und Verlauf einer Übung. */

import { CATEGORIES, DAY_MS } from './constants.js';
import { $, raw, html, cls, icon, todayIso, addDays, isoTs, fmtDate, fmtNum, plural, haptic } from './utils.js';
import { renderLineChart } from './charts.js';
import { exerciseName, fmtSetShort, trackedExercises, progressionGroups } from './training-logic.js';
import { isBwTotalSet } from './workout-math.js';
import { strengthTrend, mainGroup } from './progress-logic.js';
import { S, Idx } from './state.js';
import { renderView, segmented } from './ui.js';
import { bandMarkup } from './glut.js';
import { Actions } from './registry.js';
import { howBox } from './dialogs.js';
import { openStatsPage, setsText, signed } from './stats-parts.js';

const PAGE = 20;
const METRICS = {
  e1rm: { label: 'Kraft', long: 'Geschätztes Maximum für eine Wiederholung', digits: 1,
    info: 'Aus Last und Wiederholungen des besten Satzes geschätzt, Teilwiederholungen zählen halb. Ein Vergleichswert, kein getestetes Maximum.' },
  maxWeight: { label: 'Last', long: 'Schwerster Arbeitssatz', digits: 2 },
  volume: { label: 'Volumen', long: 'Last × Wiederholungen aller Arbeitssätze', digits: 0 }
};
const fmtMetric = (metric, v, unit) => (!Number.isFinite(v) ? '–'
  : metric === 'volume' ? (unit === 'pin' ? fmtNum(v, 0) : `${fmtNum(v, 0)} kg`)
  : unit === 'pin' ? `Pin ${fmtNum(v, METRICS[metric].digits)}` : `${fmtNum(v, METRICS[metric].digits)} kg`);

/* ---------- Liste aller Übungen ------------------------------------------------------------- */
let cache = { key: null, list: [] };
/** Alle trainierten Übungen mit Kraftentwicklung am zuletzt benutzten Gerät. */
export function strengthList() {
  const today = todayIso();
  const key = [S.sessions, S.sessions.length, S.exercises, S.machines, today];
  if (cache.key && !Idx.dirty && cache.ver === Idx.perf && key.every((v, i) => v === cache.key[i])) return cache.list;
  const list = trackedExercises().map((e) => {
    const g = mainGroup(progressionGroups(e.id));
    const ex = Idx.ex(e.id);
    return { ...e, cat: (ex && ex.category) || e.category || 'Sonstiges', group: g, trend: strengthTrend(g.points, today) };
  });
  Idx.ensure();
  cache = { key, ver: Idx.perf, list };
  return list;
}

/** Kleine Kraftkurve der letzten zwölf Einheiten. */
function spark(points) {
  const p = points.slice(-12).map((x) => x.e1rm);
  if (p.length < 2) return html`<span class="spark"></span>`;
  const lo = Math.min(...p); const hi = Math.max(...p);
  const at = (v, i) => [2 + (i / (p.length - 1)) * 52, hi === lo ? 12 : 3 + (1 - (v - lo) / (hi - lo)) * 18].map((n) => n.toFixed(1)).join(' ');
  return raw(`<svg class="spark" viewBox="0 0 58 24" aria-hidden="true"><path d="M${p.map(at).join('L')}"/><circle cx="${at(p[p.length - 1], p.length - 1).split(' ')[0]}" cy="${at(p[p.length - 1], p.length - 1).split(' ')[1]}" r="2.4"/></svg>`);
}

const WORD = { up: 'stärker', down: 'schwächer' };

export function strengthRow(x) {
  const t = x.trend;
  const unit = x.group.unit;
  const val = t.state === 'idle' ? 'Pause' : t.state === 'noload' ? 'ohne Gewicht' : t.pct === null ? (x.group.points[0].date > addDays(todayIso(), -56) ? 'neu' : 'wenig Daten') : t.state === 'same' ? 'gleich' : unit === 'pin' ? WORD[t.state] : signed(t.pct, 1, ' %');
  return html`
    <button type="button" class="row srow" data-act="stats-exercise" data-ex="${x.id}" data-mach="${x.group.machineId}" data-key="s-${x.id}">
      <span class="row-text"><span class="row-title">${x.name}</span><span class="row-sub">${unit === 'pin' ? `Pin ${fmtSetShort(t.last.topSet)}` : fmtSetShort(t.last.topSet).replace(/^[\d.,]+/, '$& kg')}</span></span>
      ${spark(x.group.points)}
      <span class="${cls('srow-val', `is-${t.state}`)}">${val}</span>
    </button>`;
}

export const ExercisesPage = {
  header() { return { title: 'Übungen', subtitle: 'In vier Wochen' }; },
  markup() {
    const list = strengthList();
    const rated = list.filter((x) => x.trend.pct !== null);
    const isUp = (x) => x.trend.state === 'up';
    const cats = CATEGORIES.map((c) => ({ ...c, items: list.filter((x) => x.cat === c.id) })).filter((c) => c.items.length);
    return html`
      ${rated.length ? html`
        <section class="box lit fhero" aria-label="Ergebnis">
          <p class="fbig"><b>${rated.filter(isUp).length}</b> <span>von ${plural(rated.length, 'Übung', 'Übungen')} stärker</span></p>
          ${bandMarkup(rated.filter(isUp).length / rated.length)}
        </section>` : ''}
      ${cats.map((c) => html`<section class="box fgroup" data-key="c-${c.id}"><div class="fgroup-head"><h2>${c.name}</h2></div><div class="flist">${c.items.map(strengthRow)}</div></section>`)}`;
  }
};
Actions['stats-exercise'] = (el) => {
  S.ui.prog.exerciseId = el.dataset.ex;
  S.ui.prog.filter = el.dataset.mach || null;
  S.ui.prog.listLimit = PAGE;
  openStatsPage('exercise');
};

/* ---------- Eine Übung ------------------------------------------------------------------------ */
function progressState() {
  const ui = S.ui.prog;
  const groups = progressionGroups(ui.exerciseId);
  const main = mainGroup(groups);
  if (!main) return null;
  const group = groups.find((g) => g.machineId === ui.filter) || main;
  const metric = METRICS[ui.metric] ? ui.metric : 'e1rm';
  const xMax = Math.max(isoTs(todayIso()), group.points[group.points.length - 1].t);
  const first = group.points[0].t;
  const days = { '3M': 91, '1Y': 365 }[ui.range];
  const xMin = days ? xMax - days * DAY_MS : Math.min(first, xMax - 7 * DAY_MS);
  return { groups, group, metric, xMin, xMax, points: group.points.filter((p) => p.t >= xMin && p.t <= xMax) };
}

export const ExercisePage = {
  header() {
    const id = S.ui.prog.exerciseId;
    const st = progressState();
    return { title: exerciseName(id), subtitle: st && st.groups.length === 1 ? st.group.name : '' };
  },
  markup() {
    const st = progressState();
    if (!st) return html`<p class="fsub">Zu dieser Übung gibt es noch keine Sätze.</p>`;
    const { groups, group, metric, points } = st;
    const all = group.points;
    const unit = group.unit;
    const t = strengthTrend(all, todayIso());
    const top = (k) => all.reduce((a, p) => (p[k] > a[k] ? p : a), all[0]);
    const mach = Idx.mach(group.machineId);
    const rows = all.slice().reverse().slice(0, S.ui.prog.listLimit || PAGE);
    const by = unit === 'pin' ? '' : `${signed(t.pct || 0, 1, ' %')} `;       // Pin-Stufen sind keine Kilo: nur die Richtung stimmt
    const head = t.pct === null ? (t.state === 'idle' ? 'Seit über vier Wochen nicht trainiert' : t.state === 'noload' ? 'Ohne Gewicht kein Kraftvergleich' : 'Noch kein Vergleich')
      : t.state === 'up' ? `${by}stärker als davor` : t.state === 'down' ? `${by}schwächer als davor` : 'Kraft gleich geblieben';
    const title = head[0].toUpperCase() + head.slice(1);
    const bests = [['e1rm', 'Kraft (geschätzt)'], ['maxWeight', 'Schwerster Satz'], ['volume', 'Meistes Volumen']];
    return html`
      ${groups.length > 1 ? html`<div class="chips chips--bleed" role="group" aria-label="Gerät">${groups.map((g) => html`
        <button type="button" class="${cls('chip', g === group && 'is-active')}" data-act="stats-machine" data-v="${g.machineId}" aria-pressed="${g === group ? 'true' : 'false'}">${g.name}</button>`)}</div>` : ''}
      <section class="box lit fchart" aria-labelledby="chart-title">
          <h2 class="fstate" id="chart-title">${title}</h2>
          <p class="fsub">${t.state === 'new' ? 'Braucht zwei Einheiten in vier Wochen und zwei davor.' : t.state === 'noload' ? 'Dafür braucht es ein Gewicht.' : t.pct === null ? METRICS[metric].long : `${fmtMetric('e1rm', t.cur, unit)}, davor ${fmtMetric('e1rm', t.prev, unit)}`}</p>
        <div class="nums mtabs" role="group" aria-label="Messwert">${Object.entries(METRICS).map(([v, m]) => html`
          <button type="button" class="${cls('mtab', v === metric && 'is-active')}" data-act="prog-metric" data-v="${v}" aria-pressed="${v === metric ? 'true' : 'false'}"><small>${m.label}</small> <b>${fmtMetric(v, all[all.length - 1][v], unit)}</b></button>`)}</div>
        <div class="chart" id="prog-chart" data-morph-skip></div>
        ${segmented({ act: 'prog-range', value: S.ui.prog.range, label: 'Zeitraum', options: [['3M', '3 Monate'], ['1Y', '1 Jahr'], ['ALL', 'Alles']].map(([value, label]) => ({ value, label })) })}
      </section>
      ${mach && mach.setupNote ? html`<p class="note-line">${icon('sliders')}<span>${mach.setupNote}</span></p>` : ''}
      <section class="box fgroup">
        <div class="fgroup-head"><h2>Bestwerte</h2></div>
        <div class="flist">${bests.map(([k, label]) => { const p = top(k); return html`<div class="best"><span>${label}</span><b>${fmtMetric(k, p[k], unit)}</b><small>${fmtDate(p.date, 'medium')}${k !== 'volume' && isBwTotalSet(p.bestSet) ? ` · mit Körper ${fmtNum(Number(p.bestSet.bwBase), 1)} kg` : ''}</small></div>`; })}</div>
      </section>
      <section class="box fgroup">
        <div class="fgroup-head"><h2>${plural(all.length, 'Einheit', 'Einheiten').replace(/^1 .*/, 'Einheiten')}</h2><span>Kraft, Volumen</span></div>
        <div class="flist">${rows.map((p, i) => html`
          ${p.date.slice(0, 4) !== (i ? rows[i - 1].date : todayIso()).slice(0, 4) ? html`<p class="unit-year" data-key="y-${p.date.slice(0, 4)}">${p.date.slice(0, 4)}</p>` : ''}
          <div class="unit" data-key="u-${p.sessionId}">
            <span class="unit-date">${fmtDate(p.date, 'short', true)}</span>
            <span class="unit-sets">${setsText(p.sets, unit)}</span>
            <span class="unit-val">${fmtNum(p.e1rm, unit === 'pin' ? 1 : 0)}<small>${fmtNum(p.volume, 0)}</small></span>
          </div>`)}</div>
        ${all.length > rows.length ? html`<button type="button" class="btn btn--ghost btn--block" data-act="prog-more">${plural(all.length - rows.length, 'ältere Einheit', 'ältere Einheiten')} zeigen</button>` : ''}
      </section>
      ${howBox('So wird gerechnet', html`${METRICS[metric].info || `${METRICS[metric].long}${metric === 'volume' ? ', samt Dropstufen' : ''}.`}${points.length > 1 ? ` Im Zeitraum ${signed(points[points.length - 1][metric] - points[0][metric], METRICS[metric].digits)}${unit === 'pin' ? '' : ' kg'}.` : ''}${metric !== 'volume' && isBwTotalSet(t.last && t.last.topSet) ? ' Rechnet mit Körpergewicht, Abnehmen senkt die Kurve.' : ''}${t.pct !== null ? ' Verglichen werden die zwei besten aus gleich vielen Einheiten, die letzten vier Wochen gegen davor.' : ''}`)}`;
  },
  after() {
    showActiveChip();
    const st = progressState();
    const host = $('#prog-chart');
    if (!st || !host) return;
    const { group, metric } = st;
    renderLineChart(host, {
      series: [{ id: group.machineId, points: st.points.map((p) => ({ t: p.t, y: p[metric], date: p.date, tip: metric === 'maxWeight' ? `Schwerster Satz ${fmtSetShort(p.topSet)}` : `Bester Satz ${fmtSetShort(p.bestSet)}` })) }],
      xMin: st.xMin, xMax: st.xMax, height: 230,
      label: `${METRICS[metric].long}, ${exerciseName(S.ui.prog.exerciseId)}`,
      formatValue: (v) => fmtMetric(metric, v, group.unit),
      formatTick: (v) => fmtNum(v, v % 1 === 0 ? 0 : 1),
      emptyText: 'In diesem Zeitraum nicht trainiert.'
    });
  }
};

/** Rollt nur die Geräte-Zeile, nie die Seite, und nur bei neuer Auswahl: selbst Verschobenes bleibt stehen. */
let chipShown = { el: null, key: '' };
function showActiveChip() {
  const chip = $('#view-stats .chips .chip.is-active');
  if (!chip) return;
  const row = chip.parentElement;
  const key = `${S.ui.prog.exerciseId}|${chip.dataset.v}`;
  if (chipShown.el === row && chipShown.key === key) return;
  chipShown = { el: row, key };
  const r = row.getBoundingClientRect();
  const c = chip.getBoundingClientRect();
  if (c.left < r.left || c.right > r.right) row.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
}

Actions['stats-machine'] = (el) => { S.ui.prog.filter = el.dataset.v; S.ui.prog.listLimit = PAGE; haptic(); renderView('stats'); };
Actions['prog-more'] = () => { S.ui.prog.listLimit = (S.ui.prog.listLimit || PAGE) + 40; renderView('stats'); };
Actions['prog-metric'] = (el) => { S.ui.prog.metric = el.dataset.v; haptic(); renderView('stats'); };
Actions['prog-range'] = (el) => { S.ui.prog.range = el.dataset.v; haptic(); renderView('stats'); };
