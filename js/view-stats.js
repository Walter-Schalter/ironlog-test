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
import { toast, Sheets, renderView } from './ui.js';
import { bandMarkup } from './glut.js';
import { resetStatsPages, shownMonday, weekName, goRow, signed, setsBand, bandScale } from './stats-parts.js';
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
    if (!page) return { title: 'Fortschritt' };
    const h = page.header();
    return { ...h, titleMarkup: html`<button type="button" class="bar-back" data-act="sub-back" aria-label="Zurück">${icon('chevron-left')}<span class="${cls(h.title.length > 13 && 'is-long')}">${h.title}</span></button>` };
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
      <section class="box fstart">
        <div class="ana-two" aria-hidden="true">${bodyFigure(emptyWeek())}</div>
        <h2 class="fstate">Hier geht dein Licht an</h2>
        <p class="fsub">Nach deinem ersten Training leuchten die Muskeln, die du trainiert hast. Ab dem zweiten siehst du auch, wo du stärker wirst.</p>
        <button type="button" class="btn btn--primary btn--lg" data-act="tab" data-tab="workout">Zum Training</button>
      </section>
      <div class="box">${goRow('Wochenziele', 'Sätze je Muskel', 'volume-targets')}</div>`;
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
  const scale = bandScale([...rows, { count: vol.other, target: 0 }]);
  return html`
    <section class="box fweek" aria-labelledby="week-title">
      <div class="fnav">
        <button type="button" class="icon-btn" data-act="stats-week" data-dir="-1" aria-label="Eine Woche zurück">${icon('chevron-left')}</button>
        <h2 id="week-title"><button type="button" class="week-choose" data-act="week-choose" aria-label="${weekName(monday)}, ${fmtWeekRange(monday)}. Andere Woche wählen"><span>${weekName(monday)}${icon('chevron-down')}</span><small>${fmtWeekRange(monday)}</small></button></h2>
        <button type="button" class="icon-btn" data-act="stats-week" data-dir="1" aria-label="Eine Woche weiter" ${monday === cur ? raw('disabled') : ''}>${icon('chevron-right')}</button>
      </div>
      <button type="button" class="ana-open" data-act="stats-page" data-v="muscles" data-key="ana-${monday}" aria-label="Trainierte Muskeln ansehen"><span class="ana-two">${bodyFigure(muscleData(monday))}</span></button>
      <p class="week-sum"><span>${!p.plannedCount || p.loose ? html`<b>${plural(review.totals.workouts, 'Training', 'Trainings')}</b>`
        : more ? html`<b>${p.doneCount} von ${p.plannedCount}</b> Trainings, ${before ? `${before} davon vorgezogen, ` : ''}${more} ${more === 1 ? 'weiteres' : 'weitere'}`
        : before ? html`<b>${p.doneCount} von ${p.plannedCount}</b> Trainings, ${before} davon vorgezogen`
        : html`<b>${p.doneCount} von ${p.plannedCount}</b> Trainings`}</span>
        <span>${plural(vol.total, 'Satz', 'Sätze')}</span></p>
      <button type="button" class="mrows" data-act="stats-page" data-v="muscles" aria-label="Sätze je Muskel ansehen">
        ${rows.map((r) => html`
          <span class="${cls('mrow', r.count >= r.target && r.target > 0 && 'is-done')}" data-m="${r.id}">
            <span class="mrow-name">${r.name}</span>${setsBand(r.count, r.target, scale)}<span class="mrow-val"><b>${fmtNum(r.count, 1)}</b>${r.target ? `/${r.target}` : ''}</span>
          </span>`)}
        ${vol.other > 0 ? html`<span class="mrow"><span class="mrow-name">Sonstiges</span><span></span><span class="mrow-val"><b>${fmtNum(vol.other, 1)}</b></span></span>` : ''}
      </button>
      ${review.totals.workouts ? goRow('Vergleich mit der Vorwoche', countsText(review), 'stats-page', `data-v="week" data-monday="${monday}"`) : ''}
    </section>`;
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
      <p class="fsub">${rated.length ? 'Letzte vier Wochen gegen die vier davor' : list.some((x) => x.trend.state === 'noload') ? 'Dafür braucht es ein Gewicht. Deine Wiederholungen vergleicht die Wochenseite.' : S.sessions.some((s) => isWorkoutSession(s) && s.date <= addDays(todayIso(), -28))
          ? 'Dafür brauchst du Training in den letzten vier Wochen und in den vier davor, je Übung mindestens zweimal.' : 'Der Vergleich startet, sobald du eine Übung länger als vier Wochen trainierst.'}</p>
      ${rated.length ? bandMarkup([{ total: rated.length, done: up.length }], { className: 'fband' }) : ''}
      <div class="flist">
        ${best.length ? html`${stuck.length ? html`<h3 class="fcap">Läuft am besten</h3>` : ''}${best.slice(0, 3).map(strengthRow)}` : ''}
        ${stuck.length ? html`<h3 class="fcap">Gleich geblieben oder schwächer</h3>${stuck.slice(0, 3).map(strengthRow)}` : ''}
        ${!rated.length ? list.slice(0, 4).map(strengthRow) : ''}
      </div>
      ${goRow(list.length === 1 ? 'Deine Übung' : `Alle ${list.length} Übungen`, '', 'stats-page', 'data-v="exercises"')}
    </section>`;
}

function steadyBox() {
  const t = calcConsistencyTelemetry(S.sessions, S.machines, todayIso(), 12);
  const plan = plannedPerWeek(S.splits);
  const top = Math.max(plan, t.maxWeekWorkouts);
  const first = S.sessions.reduce((a, s) => (isWorkoutSession(s) && s.date < a ? s.date : a), todayIso());
  return html`
    <section class="box fsec" aria-labelledby="dran-title">
      <h2 class="fsec-title" id="dran-title">${t.currentStreakWeeks > 1 ? `${t.currentStreakWeeks} Wochen in Folge trainiert` : 'Regelmäßigkeit'}</h2>
      <p class="fsub">${plural(t.workouts28, 'Training', 'Trainings')} in 28 Tagen${t.prevWorkouts28 ? `, davor ${t.prevWorkouts28}` : ''}</p>
      <div class="weeks" role="img" aria-label="Trainings je Woche in den letzten 12 Wochen: ${t.weekGrid.map((w) => w.workouts).join(', ')}">
        ${t.weekGrid.map((w, i) => html`
          <span class="${cls('weeks-col', i === 11 && 'is-now')}">
            <span class="weeks-ticks">${Array.from({ length: top }, (_, k) => html`<i class="${cls(k < w.workouts ? 'on' : k < plan && w.monday >= mondayOf(first) ? '' : 'none')}" style="--i:${i + k};--k:${(k / Math.max(1, top - 1)).toFixed(2)}"></i>`)}</span>
            <small>${isoWeek(w.monday)}</small>
          </span>`)}
      </div>
      <dl class="figs">
        <div><dt>Längste Serie</dt><dd>${t.bestStreakWeeks}<small> ${t.bestStreakWeeks === 1 ? 'Woche' : 'Wochen'}</small></dd></div>
        ${t.tonnage28Kg ? html`<div><dt>In 28 Tagen bewegt</dt><dd>${t.tonnage28Kg < 1000 ? fmtNum(t.tonnage28Kg, 0) : fmtNum(t.tonnage28Kg / 1000, 1)}<small> ${t.tonnage28Kg < 1000 ? 'kg' : 't'}${t.tonnageDeltaPct ? html`, ${signed(t.tonnageDeltaPct, 0, ' %')}` : ''}</small></dd></div>` : ''}
      </dl>
      ${t.tonnage28Kg && S.machines.some((m) => m.unit === 'pin') ? html`<p class="hint">Bewegt zählt nur Geräte mit Kilo, Pin-Stufen haben kein Gewicht.</p>` : ''}
      ${goRow('Kalender und alle Einheiten', '', 'stats-page', 'data-v="sessions"')}
    </section>`;
}

/* ---- Wochenziele ---- */
Actions['volume-targets'] = (el) => {
  const focusCat = el.dataset.cat || null;
  Sheets.open({
    title: 'Wochenziele',
    subtitle: 'Arbeitssätze je Woche. Nebenmuskeln zählen halb.',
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
