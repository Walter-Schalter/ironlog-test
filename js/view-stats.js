/* Ansicht Fortschritt: Woche, Kraft, Regelmäßigkeit. Dazu die Seiten dahinter (Woche, Übungen, Übung, Muskeln, Einheiten). */

import { TARGET_CATEGORIES, DEFAULT_VOLUME_TARGETS } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, addDays, mondayOf, isoWeek, fmtWeekRange, fmtNum, clamp, plural, haptic, patch
} from './utils.js';
import { Storage } from './storage.js';
import { mergeEdit } from './nutrition-store.js';
import { calcConsistencyTelemetry, isWorkoutSession } from './workout-math.js';
import { getCategoryTarget, weeklyVolume } from './training-logic.js';
import { plannedPerWeek } from './progress-logic.js';
import { S } from './state.js';
import { toast, Sheets, renderView, roundBtn } from './ui.js';
import { bandMarkup } from './glut.js';
import { resetStatsPages, shownMonday, weekName, goRow, signed, setsBand } from './stats-parts.js';
import { Actions, Views } from './registry.js';
import { WeekPage, weekReview, countsText } from './view-week.js';
import { ExercisePage, ExercisesPage, strengthList, strengthRow } from './view-exercise.js';
import { MusclesPage, bodyFigure, muscleData } from './view-muscles.js';
import { SessionsPage } from './view-history.js';

/* ---------- Seiten --------------------------------------------------------------------------
   Die Hauptseite beantwortet drei Fragen: Wie war die Woche? Werde ich stärker? Bleibe ich dran?
   Alles Genauere liegt eine Seite dahinter; Zurück führt immer dorthin, wo man herkam. */
const PAGES = { week: WeekPage, exercises: ExercisesPage, exercise: ExercisePage, muscles: MusclesPage, sessions: SessionsPage };

Views.stats = {
  header() {
    const page = PAGES[S.ui.statsTab];
    if (page) return { ...page.header(), back: { act: 'sub-back', label: 'Zurück' } };
    if (!S.sessions.some(isWorkoutSession)) return { title: 'Fortschritt' };
    const weeks = calcConsistencyTelemetry(S.sessions, S.machines, todayIso(), 12).currentStreakWeeks;
    return {
      title: 'Fortschritt',
      subtitle: weeks > 1 ? `${weeks} Wochen in Folge` : '',
      lead: roundBtn('calendar', 'Einheiten und Kalender', 'stats-page', 'data-v="sessions"'),
      actions: roundBtn('chart', 'Alle Übungen', 'stats-page', 'data-v="exercises"')
    };
  },
  render() {
    const page = PAGES[S.ui.statsTab];
    patch($('#view-stats'), page ? page.markup() : overviewMarkup());
    if (page && page.after) page.after();
  },
  leave: resetStatsPages
};

/* ---------- Hauptseite ------------------------------------------------------------------------ */
function overviewMarkup() {
  if (!S.sessions.some(isWorkoutSession)) {
    return html`
      <section class="box lit fstart">
        <div class="ana-two" aria-hidden="true">${bodyFigure(emptyWeek())}</div>
        <h2 class="empty-title">Hier geht dein Licht an</h2>
        <p class="fsub">Nach dem ersten Training leuchten deine Muskeln.</p>
        <button type="button" class="btn btn--primary btn--lg" data-act="tab" data-tab="workout">Zum Training</button>
      </section>
      <div class="box">${goRow('Wochenziele', '', 'volume-targets')}</div>`;
  }
  return html`${weekBox()}${strengthBox()}${steadyBox()}`;
}
const emptyWeek = () => muscleData(mondayOf(todayIso()));
function weekBox() {
  const monday = shownMonday();
  const cur = mondayOf(todayIso());
  const vol = weeklyVolume(monday);
  const review = weekReview(monday);
  const p = review.plan;
  const more = p.items.filter((x) => x.status === 'extra').length;            // extra, vorgezogen oder für die Vorwoche nachgeholt
  const before = p.items.filter((x) => x.status === 'catchup' && x.date < monday).length;    // in der Vorwoche vorgezogen: keine Sätze in dieser Woche
  const rows = vol.rows.filter((r) => r.count || r.target);
  const goal = rows.reduce((n, r) => n + r.target, 0);
  const t = review.totals;
  const known = p.plannedCount && !p.loose;
  const said = !known ? plural(t.workouts, 'Training', 'Trainings')
    : `${p.doneCount} von ${p.plannedCount} Trainings${before ? `, ${before} davon vorgezogen` : ''}${more ? `, ${more} ${more === 1 ? 'weiteres' : 'weitere'}` : ''}`;
  return html`
    <section class="box lit fweek" aria-labelledby="week-title">
      <div class="fnav">
        <button type="button" class="icon-btn" data-act="stats-week" data-dir="-1" aria-label="Eine Woche zurück">${icon('chevron-left')}</button>
        <h2 id="week-title"><button type="button" class="week-choose" data-act="week-choose" aria-label="${weekName(monday)}, ${fmtWeekRange(monday)}. Andere Woche wählen"><span>${weekName(monday)}</span><small>${fmtWeekRange(monday)}</small></button></h2>
        <button type="button" class="icon-btn" data-act="stats-week" data-dir="1" aria-label="Eine Woche weiter" ${monday === cur ? raw('disabled') : ''}>${icon('chevron-right')}</button>
      </div>
      <button type="button" class="ana-open" data-act="stats-page" data-v="muscles" data-key="ana-${monday}" aria-label="Trainierte Muskeln ansehen"><span class="ana-two">${bodyFigure(muscleData(monday))}</span></button>
      <div class="nums week-nums">
        <button type="button" data-act="stats-page" data-v="week" data-monday="${monday}" aria-label="${said}. Woche ansehen"><small>Trainings</small> <b>${known ? p.doneCount : t.workouts}${known ? html`<s>/${p.plannedCount}</s>` : ''}</b></button>
        <button type="button" class="${cls(t.upCount && 'is-acc')}" data-act="stats-page" data-v="week" data-monday="${monday}" aria-label="${countsText(review)}. Vergleich ansehen"><small>Stärker</small> <b>${t.comparedCount ? t.upCount : '–'}</b></button>
        <button type="button" data-act="stats-page" data-v="muscles" aria-label="${plural(vol.total, 'Satz', 'Sätze')}. Sätze je Muskel ansehen"><small>Sätze</small> <b>${vol.total}${goal ? html`<s>/${goal}</s>` : ''}</b></button>
      </div>
      ${known && (more || before) ? html`<p class="ctr">${[before ? `${before} davon vorgezogen` : '', more ? `${more} ${more === 1 ? 'weiteres' : 'weitere'} Training${more === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</p>` : ''}
    </section>
    <button type="button" class="box mrows" data-act="stats-page" data-v="muscles" aria-label="Sätze je Muskel ansehen">
      ${rows.map((r) => html`
        <span class="${cls('mu', r.count >= r.target && r.target > 0 && 'is-done')}" data-m="${r.id}">
          <span class="mu-name">${r.name}</span><b>${fmtNum(r.count, 1)}${r.target ? html`<s>/${r.target}</s>` : ''}</b>${setsBand(r.count, r.target)}
        </span>`)}
      ${vol.other > 0 ? html`<span class="mu"><span class="mu-name">Sonstiges</span><b>${fmtNum(vol.other, 1)}</b>${setsBand(vol.other, 0)}</span>` : ''}
    </button>
    ${t.workouts ? html`<div class="box">${goRow('Vergleich zur Vorwoche', countsText(review), 'stats-page', `data-v="week" data-monday="${monday}"`)}</div>` : ''}`;
}
Actions['stats-week'] = (el) => {
  const next = addDays(shownMonday(), 7 * Number(el.dataset.dir));
  if (next > mondayOf(todayIso())) return;
  S.ui.prog.weekMonday = next;
  haptic();
  renderView('stats');
};

/** Aus Pin-Stufen entstehen keine echten Prozente, deshalb stehen Kilo-Übungen in der Rangliste vorn. */
const kgFirst = (cmp) => (a, b) => (a.group.unit === 'pin') - (b.group.unit === 'pin') || cmp(a.trend.pct, b.trend.pct);

function strengthBox() {
  const list = strengthList();
  const rated = list.filter((x) => x.trend.pct !== null);
  const up = rated.filter((x) => x.trend.state === 'up');
  const stuck = rated.filter((x) => x.trend.state !== 'up').sort(kgFirst((x, y) => x - y));
  const best = up.slice().sort(kgFirst((x, y) => y - x));
  return html`
    <section class="box fsec" aria-labelledby="kraft-title">
      <h2 class="fsec-title" id="kraft-title">${rated.length ? `${up.length} von ${plural(rated.length, 'Übung', 'Übungen')} stärker` : 'Kraft'}</h2>
      <p class="fsub">${rated.length ? 'In vier Wochen' : list.some((x) => x.trend.state === 'noload') ? 'Dafür braucht es ein Gewicht.' : S.sessions.some((s) => isWorkoutSession(s) && s.date <= addDays(todayIso(), -28))
          ? 'Zu wenig Training in den letzten acht Wochen.' : 'Startet nach vier Wochen.'}</p>
      ${rated.length ? bandMarkup(up.length / rated.length, { className: 'fband' }) : ''}
      <div class="flist">
        ${best.length ? html`${stuck.length ? html`<h3 class="fcap">Am stärksten</h3>` : ''}${best.slice(0, 3).map(strengthRow)}` : ''}
        ${stuck.length ? html`<h3 class="fcap">Ohne Zuwachs</h3>${stuck.slice(0, 3).map(strengthRow)}` : ''}
        ${!rated.length ? list.slice(0, 4).map(strengthRow) : ''}
      </div>
    </section>`;
}

function steadyBox() {
  const t = calcConsistencyTelemetry(S.sessions, S.machines, todayIso(), 12);
  const plan = plannedPerWeek(S.splits);
  const top = Math.max(plan, t.maxWeekWorkouts);
  const first = S.sessions.reduce((a, s) => (isWorkoutSession(s) && s.date < a ? s.date : a), todayIso());
  return html`
    <section class="box fsec" aria-labelledby="dran-title">
      <h2 class="fsec-title" id="dran-title">Regelmäßigkeit</h2>
      <p class="fsub">Trainings je Woche</p>
      <div class="weeks" role="img" aria-label="Trainings je Woche in den letzten 12 Wochen: ${t.weekGrid.map((w) => w.workouts).join(', ')}">
        ${t.weekGrid.map((w, i) => html`
          <span class="${cls('weeks-col', i === 11 && 'is-now')}"><span class="${cls('weeks-bar', w.monday < mondayOf(first) && 'is-none')}"><i class="${cls(!w.workouts && 'is-zero')}" style="height:${(w.workouts / Math.max(1, top) * 100).toFixed(0)}%"></i></span><small>${isoWeek(w.monday)}</small></span>`)}
      </div>
      <div class="nums">
        <p><small>28 Tage</small> <b>${t.workouts28}</b></p>
        <p><small>Längste Serie</small> <b>${t.bestStreakWeeks}<s> ${t.bestStreakWeeks === 1 ? 'Woche' : 'Wochen'}</s></b></p>
        ${t.tonnage28Kg ? html`<p><small>${S.machines.some((m) => m.unit === 'pin') ? 'Bewegt, ohne Pin' : 'Bewegt'}</small> <b>${t.tonnage28Kg < 1000 ? fmtNum(t.tonnage28Kg, 0) : fmtNum(t.tonnage28Kg / 1000, 1)}<s> ${t.tonnage28Kg < 1000 ? 'kg' : 't'}</s></b></p>` : ''}
      </div>
      ${t.tonnage28Kg && t.tonnageDeltaPct ? html`<p class="ctr">Bewegtes Gewicht ${signed(t.tonnageDeltaPct, 0, ' %')} zu den vier Wochen davor</p>` : ''}
    </section>`;
}

/* ---- Wochenziele ---- */
Actions['volume-targets'] = (el) => {
  const focusCat = el.dataset.cat || null;
  Sheets.open({
    title: 'Wochenziele',
    subtitle: 'Sätze je Woche',
    body: html`
      <div class="target-list">
        ${TARGET_CATEGORIES.map((c) => html`
          <div class="${cls('target-row', focusCat === c.id && 'is-focus')}">
            <span class="target-name">${c.name}</span>
            <div class="stepper stepper--compact" data-stepper data-min="0" data-max="60">
              <button type="button" class="stepper-btn" data-step="-1" aria-label="${c.name}: ein Satz weniger">${icon('minus')}</button>
              <input class="stepper-input" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-select-on-focus
                     data-cat="${c.id}" value="${getCategoryTarget(c.id)}" aria-label="${c.name}: Arbeitssätze pro Woche">
              <button type="button" class="stepper-btn" data-step="1" aria-label="${c.name}: ein Satz mehr">${icon('plus')}</button>
            </div>
          </div>`)}
      </div>`,
    footer: html`<button type="button" class="btn btn--primary btn--lg btn--block" data-save-targets>Ziele speichern</button>`,
    onMount(el2, handle) {
      const focusRow = el2.querySelector('.target-row.is-focus');
      if (focusRow) requestAnimationFrame(() => focusRow.scrollIntoView({ block: 'center' }));
      el2.addEventListener('click', (e) => {
        const step = e.target.closest('[data-step]');
        if (step) {
          const input = step.closest('[data-stepper]').querySelector('input');
          input.value = String(clamp((parseInt(input.value, 10) || 0) + Number(step.dataset.step), 0, 60));
          haptic();
          return;
        }
        if (e.target.closest('[data-save-targets]')) {
          const next = { ...S.volumeTargets };
          el2.querySelectorAll('input[data-cat]').forEach((inp) => {
            const v = parseInt(inp.value, 10);
            next[inp.dataset.cat] = Number.isFinite(v) && v >= 0 ? clamp(v, 0, 60) : DEFAULT_VOLUME_TARGETS[inp.dataset.cat];
          });
          const before = S.volumeTargets;
          S.volumeTargets = next;
          Storage.bg(Storage.updateMeta('volumeTargets', (cur) => mergeEdit(before, next, cur)));
          handle.close();
          renderView();
          toast('Wochenziele gespeichert', { type: 'success' });
        }
      });
    }
  });
};
