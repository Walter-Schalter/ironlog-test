/* Fortschritt › Woche: eine Woche Übung für Übung gegen eine andere. */

import {
  raw, html, cls, icon, todayIso, mondayOf, fmtWeekRange, fmtDate, isLongAgo, fmtNum, plural, haptic
} from './utils.js';
import { computeWeekReview, listAvailableWeeks } from './week-review.js';
import { S } from './state.js';
import { Sheets, renderView, actionSheet, emptyState } from './ui.js';
import { Actions } from './registry.js';
import { openStatsPage, shownMonday, weekName, setsText, signed } from './stats-parts.js';

export function weekReview(monday, { compareMode = 'prev', compareMonday = null } = {}) {
  return computeWeekReview({
    sessions: S.sessions, exercises: S.exercises, machines: S.machines, splits: S.splits, volumeTargets: S.volumeTargets,
    today: todayIso(), weekMonday: monday, compareMode, compareMonday
  });
}
/** „4 stärker, 2 gleich“: nennt nur, was vorkommt. */
export function countsText(review) {
  const t = review.totals;
  if (!t.comparedCount) return 'Noch keine Vorwerte';
  return [[t.upCount, 'stärker'], [t.sameCount, 'gleich'], [t.downCount, 'schwächer']].filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}`).join(', ');
}

const current = () => weekReview(shownMonday(), { compareMode: S.ui.prog.compareMode, compareMonday: S.ui.prog.compareMonday });
const baseName = (r) => (r.compareMode === 'avg4' ? 'Schnitt der 4 Wochen' : r.compareMode === 'week' ? `Woche ${r.compareWeekNum}${isLongAgo(r.compareMonday) ? `/${String(r.compareYear).slice(-2)}` : ''}` : 'Vorwoche');
const PLAN_ICON = { done: 'check', catchup: 'check', extra: 'plus', skip: 'skip', sick: 'sick', missed: 'x' };

export const WeekPage = {
  header() {
    const mon = shownMonday();
    return { title: weekName(mon) };
  },
  markup() {
    const mon = shownMonday();
    const r = current();
    const t = r.totals;
    const isNow = mon === mondayOf(todayIso());
    const filter = S.ui.prog.exFilter;
    const FILTERS = [['up', t.upCount, 'stärker'], ['same', t.sameCount, 'gleich'], ['down', t.downCount, 'schwächer']];
    const groups = r.sessionGroups.map((g) => ({ ...g, items: filter === 'all' ? g.items : g.items.filter((i) => i.status === filter) })).filter((g) => g.items.length);
    const kg = t.compKgCur > 0 || t.compKgBase > 0;
    const volPct = kg ? t.compKgPct : t.compPinPct;
    return html`
      <div class="week-pick">
        <button type="button" class="icon-btn icon-btn--soft" data-act="stats-week" data-dir="-1" aria-label="Eine Woche zurück">${icon('chevron-left')}</button>
        <button type="button" class="week-choose" data-act="week-choose" aria-label="${fmtWeekRange(mon)}. Andere Woche wählen"><span>${fmtWeekRange(mon)}${icon('chevron-down')}</span></button>
        <button type="button" class="icon-btn icon-btn--soft" data-act="stats-week" data-dir="1" aria-label="Eine Woche weiter" ${isNow ? raw('disabled') : ''}>${icon('chevron-right')}</button>
        <button type="button" class="btn btn--soft" data-act="week-base">Vergleich: ${baseName(r)}${icon('chevron-down')}</button>
      </div>
      ${!t.workouts ? html`
        <section class="box">${emptyState({ iconName: 'chart', title: 'Kein Training in dieser Woche', text: isNow ? 'Nach dem ersten Training steht hier der Vergleich.' : 'Blättere mit den Pfeilen weiter.' })}</section>` : html`
        <section class="box" aria-label="Ergebnis">
          <div class="score">
            ${FILTERS.map(([v, n, label]) => html`
              <button type="button" class="${cls('score-btn', `is-${v}`, filter === v && 'is-on')}" data-act="week-filter" data-v="${v}" aria-pressed="${filter === v ? 'true' : 'false'}" ${n ? '' : raw('disabled')}>
                <b>${n}</b><span>${label}</span>
              </button>`)}
          </div>
          ${t.upCount + t.sameCount + t.downCount ? html`<div class="ratio" aria-hidden="true">${FILTERS.map(([v, n]) => (n ? html`<i class="is-${v}" style="flex:${n}"></i>` : ''))}</div>` : ''}
          <p class="facts-in">${[
            t.comparedCount && volPct !== null && html`Volumen <b>${signed(volPct, 1, ' %')}</b>${kg ? ` (${signed(t.compKgDelta, 0, ' kg')})` : ''}`,
            html`${plural(t.totalWeekSets, 'Satz', 'Sätze').replace(' ', '\u00a0')}${t.weekSetsDelta && !r.isPartial ? ` (${signed(t.weekSetsDelta, 1)})` : ''}`,
            t.weightPrCount > 0 && html`<b>${plural(t.weightPrCount, 'neue Bestlast', 'neue Bestlasten').replace(' ', '\u00a0')}</b>`,
            t.newCount > 0 && `${t.newCount} neu`,
            t.noBaselineCount > 0 && `${t.noBaselineCount} ohne Vergleich`
          ].filter(Boolean).map((x, i) => html`${i ? '\u00a0· ' : ''}${x}`)}</p>
        </section>
        ${groups.map((g) => html`
          <section class="box list" data-key="g-${g.sessionId}">
            <div class="list-head"><h2>${g.splitName}</h2><span>${g.wdLabel}, ${fmtDate(g.date, 'short')}</span></div>
            ${g.catchupLabel ? html`<p class="list-note">${g.catchupLabel}</p>` : ''}
            ${g.items.map((it) => html`
              <button type="button" class="row cmp" data-act="week-item" data-item="${it.key}">
                <span class="row-text">
                  <span class="row-title">${it.exerciseName}${it.isWeightPR ? html` ${icon('trophy', 'cmp-pr')}` : ''}</span>
                  <span class="row-sub">${it.base ? html`<span class="one">${it.cmp?.labels ? it.cmp.labels[0] : it.base.topLabel} →</span> <span class="one">${it.cmp?.labels ? it.cmp.labels[1] : it.cur.topLabel}</span>` : it.cur.topLabel}</span>
                </span>
                <span class="${cls('cmp-val', `is-${it.status}`)}"><b>${it.badge.replace('KW', 'Woche')}</b>${it.base && Math.max(it.cur.setCount, it.base.setCount) > 1 && /(?:Wdh|Part)\.$/.test(it.badge) ? html`<small>${it.cmp && it.cmp.scope === 'top' ? 'bester Satz' : 'zusammen'}</small>` : ''}</span>
              </button>`)}
          </section>`)}`}
      ${r.plan.items.length ? html`
        <section class="box list">
          <div class="list-head"><h2>${r.plan.loose && t.workouts ? 'Trainings' : 'Geplant'}</h2><span>${r.plan.loose && t.workouts ? t.workouts : `${r.plan.doneCount} von ${r.plan.plannedCount}`}</span></div>
          ${r.plan.items.map((p) => html`
            <div class="${cls('plan-line', `is-${p.status}`)}"><span class="plan-line-mark">${PLAN_ICON[p.status] ? icon(PLAN_ICON[p.status]) : ''}</span><b>${p.name}</b><span>${p.note}</span></div>`)}
        </section>` : ''}
      ${r.muscleRows.length && t.workouts ? html`
        <section class="box list">
          <div class="list-head"><h2>Sätze je Muskel</h2><span>gegen ${baseName(r)}</span></div>
          ${r.muscleRows.map((m) => html`<div class="mcmp"><span>${m.name}</span><b>${fmtNum(m.curSets, 1)}</b><span class="${cls(m.delta > 0 && 'is-up')}">${m.delta ? signed(m.delta, 1) : '±0'}</span></div>`)}
        </section>` : ''}
      <p class="hint" style="padding:0 4px">Verglichen wird jede Übung am selben Gerät: Zuerst zählt dein bester Satz (geschätztes Maximum), dann alle Wiederholungen zusammen, dann das Volumen. Bei Körpergewicht zählt nur das Zusatzgewicht, nicht die Waage. Fehlt sie in der Vergleichswoche, zählt der letzte Wert davor. Zweimal trainierte Übungen zählen zweimal.</p>`;
  }
};

Actions['week-filter'] = (el) => {
  S.ui.prog.exFilter = S.ui.prog.exFilter === el.dataset.v ? 'all' : el.dataset.v;
  haptic();
  renderView('stats');
};
const weekOption = (w, selected) => ({ value: w.monday, label: weekName(w.monday), hint: `${w.range} · ${plural(w.workouts, 'Training', 'Trainings')}`, icon: 'calendar', selected });
/** Woche direkt wählen, statt mit den Pfeilen zu blättern. */
Actions['week-choose'] = async () => {
  const mon = shownMonday();
  const pick = await actionSheet({
    title: 'Woche wählen',
    actions: listAvailableWeeks(S.sessions, todayIso()).filter((w) => w.workouts > 0 || w.isCurrent).map((w) => weekOption(w, w.monday === mon))
  });
  if (!pick) return;
  S.ui.prog.weekMonday = pick;
  renderView('stats');
};
Actions['week-base'] = async () => {
  const r = current();
  const weeks = r.availableWeeks.filter((w) => w.workouts > 0 && w.monday !== r.targetMonday);
  const on = S.ui.prog.compareMode === 'week' ? S.ui.prog.compareMonday : S.ui.prog.compareMode || 'prev';
  const pick = await actionSheet({
    title: 'Vergleichen mit',
    actions: [
      { value: 'prev', label: 'Vorwoche', icon: 'chevron-left', selected: on === 'prev' },
      { value: 'avg4', label: 'Schnitt der 4 Wochen davor', icon: 'chart', selected: on === 'avg4' },
      ...weeks.map((w) => weekOption(w, on === w.monday))
    ]
  });
  if (!pick) return;
  const isWeek = pick !== 'prev' && pick !== 'avg4';
  S.ui.prog.compareMode = isWeek ? 'week' : pick;
  if (isWeek) S.ui.prog.compareMonday = pick;
  renderView('stats');
};

/** Beide Wochen Satz für Satz. */
Actions['week-item'] = (el) => {
  const r = current();
  const it = r.sessionGroups.flatMap((g) => g.items).find((x) => x.key === el.dataset.item);
  if (!it) return;
  // Der Vergleich rechnet beide Wochen auf dasselbe Körpergewicht um. Weicht das von den echten Volumen darüber ab, steht es dabei.
  const sameBase = it.cmp && it.base && Math.abs((it.cur.totalVolume - it.base.totalVolume) - it.cmp.volDiff) > 1;
  const vol = (v) => (it.unit === 'pin' ? `Volumen ${fmtNum(v, 0)}` : `${fmtNum(v, 0)} kg`);
  Sheets.open({
    title: it.exerciseName,
    subtitle: it.machineName,
    body: html`
      <dl class="cmp-two">
        <div><dt>${weekName(r.targetMonday)}<span>${vol(it.cur.totalVolume)}</span></dt><dd>${setsText(it.cur.sets, it.unit)}</dd></div>
        ${it.base ? html`<div><dt>${it.baseSource.sourceKind === 'avg4' ? it.baseSource.sourceLabel : `${it.baseSource.sourceLabel.replace('KW', 'Woche')}${it.baseSource.sourceDate ? `, ${fmtDate(it.baseSource.sourceDate, 'short')}` : ''}`}<span>${vol(it.base.totalVolume)}</span></dt>
          <dd>${it.base.sets.length ? setsText(it.base.sets, it.unit) : `Im Schnitt ${fmtNum(it.base.setCount, 1)} ${it.base.setCount === 1 ? 'Satz' : 'Sätze'} mit zusammen ${fmtNum(it.base.totalEffReps, 1)} ${it.base.totalEffReps === 1 ? 'Wiederholung' : 'Wiederholungen'}`}</dd></div>` : ''}
      </dl>
      ${it.badge === 'nach Pause' ? html`<p class="facts-in" style="padding-inline:0">In den vier Wochen davor nicht trainiert.</p>` : ''}
      ${it.cmp ? html`<p class="facts-in" style="padding-inline:0">Volumen <b>${signed(it.cmp.volPct, 1, ' %')}</b> (${signed(it.cmp.volDiff, 0, it.unit === 'pin' ? '' : ' kg')})${sameBase ? ', auf dasselbe Körpergewicht gerechnet' : ''}</p>` : ''}`,
    footer: html`<button type="button" class="btn btn--soft btn--lg btn--block" data-go>${icon('chart')}Verlauf dieser Übung</button>`,
    onMount(box, handle) {
      box.querySelector('[data-go]').addEventListener('click', () => {
        handle.close();
        S.ui.prog.exerciseId = it.exerciseId;
        S.ui.prog.filter = it.machineId;
        openStatsPage('exercise');
      });
    }
  });
};
