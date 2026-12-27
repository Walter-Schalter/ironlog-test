/* Ansicht Verlauf. */

import { WEEKDAYS_SHORT, MONTHS, SKIP_META } from './constants.js';
import { raw, html, cls, icon, parseIso, weekdayOf, fmtDate, fmtNum, plural, patch } from './utils.js';
import {
  realSets, isWorkoutSession, unitLabel, fmtDurationShort, fmtDurationText, shortSplitName
} from './workout-math.js';
import { exerciseName, machineName, unitOf, sessionSummary } from './training-logic.js';
import { S } from './state.js';
import { renderView, emptyState } from './ui.js';
import { Actions } from './registry.js';
import { guardUnsaved, deleteSessionWithUndo } from './view-training.js';
import { openSessionInWorkout } from './view-stats.js';
import { setPill } from './view-progress.js';
import { weightOn, sessionEnergy } from './body-logic.js';
import { Nutri } from './nutrition-store.js';

/* ==========================================================================
/* ==========================================================================
   10 · VERLAUF
   Nach Monaten gruppiert, kompakt zusammengefasst, Details auf Antippen.
   Es werden zunächst nur die neuesten Einträge aufgebaut (vorher wurde bei
   jedem Öffnen der komplette Verlauf auf einmal gerendert).
   ========================================================================== */

const HISTORY_PAGE = 40;

/* Der Verlauf ist ein Bereich der Statistik (Übersicht · Fortschritt · Verlauf). */
export const HistoryView = {
  subtitle() {
    const workouts = S.sessions.filter(isWorkoutSession).length;
    const rest = S.sessions.length - workouts;
    return S.sessions.length ? `${plural(workouts, 'Einheit', 'Einheiten')} · ${plural(rest, 'abgehakter Tag', 'abgehakte Tage')}` : '';
  }
};

function restLabel(sess) {
  if (sess.skipKind) return `${SKIP_META[sess.skipKind].label} · ${shortSplitName(sess.splitName)}`;
  return /\(abgehakt\)/i.test(sess.splitName) ? shortSplitName(sess.splitName) : 'Pausentag';
}

export function historyMarkup() {
  if (!S.sessions.length) {
    return html`<div class="card">${emptyState({
      iconName: 'history',
      title: 'Noch keine Einträge',
      text: 'Abgeschlossene Einheiten und abgehakte Pausentage erscheinen hier.',
      action: html`<button type="button" class="btn btn--primary" data-act="tab" data-tab="workout">Zum Training</button>`
    })}</div>`;
  }

  const monthTotals = new Map();
  for (const s of S.sessions) {
    const key = s.date.slice(0, 7);
    if (!monthTotals.has(key)) monthTotals.set(key, { workouts: 0, rest: 0 });
    monthTotals.get(key)[isWorkoutSession(s) ? 'workouts' : 'rest']++;
  }

  const visible = S.sessions.slice(0, S.ui.historyLimit);
  const groups = [];
  for (const s of visible) {
    const key = s.date.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, items: [] }; groups.push(g); }
    g.items.push(s);
  }
  const remaining = S.sessions.length - visible.length;

  return html`
    ${groups.map((g) => {
      const [y, m] = g.key.split('-').map(Number);
      const t = monthTotals.get(g.key);
      return html`
        <section class="hist-month" data-key="${g.key}">
          <h2 class="month-head">
            <span>${MONTHS[m - 1]} ${y}</span>
            <span class="num">${plural(t.workouts, 'Einheit', 'Einheiten')}${t.rest ? ` · ${t.rest} abgehakt` : ''}</span>
          </h2>
          <div class="group">${g.items.map(logRow)}</div>
        </section>`;
    })}
    ${remaining > 0 ? html`
      <button type="button" class="btn btn--soft btn--lg btn--block" data-act="hist-more">
        Ältere Einträge laden (${fmtNum(remaining, 0)} weitere)
      </button>` : ''}`;
}

/** „≈ 310 kcal“ Trainingsverbrauch (netto) einer Einheit – mit dem an diesem Tag gültigen Körpergewicht. */
export function sessionKcalText(sess) {
  if (!isWorkoutSession(sess)) return '';
  const e = sessionEnergy(sess, weightOn(Nutri.weights, sess.date));
  return e.kcal ? `≈ ${fmtNum(e.kcal, 0)} kcal` : '';
}

function logRow(sess) {
  const open = S.ui.historyOpen.has(sess.id);
  const isWorkout = isWorkoutSession(sess);
  const sum = sessionSummary(sess);
  const title = isWorkout ? shortSplitName(sess.splitName) : restLabel(sess);
  const sub = isWorkout
    ? [plural(sum.exercises, 'Übung', 'Übungen'), sum.sets ? plural(sum.sets, 'Arbeitssatz', 'Arbeitssätze') : 'ohne Werte abgehakt', sess.duration ? fmtDurationShort(sess.duration) : '', sum.volumeKg ? `${fmtNum(sum.volumeKg, 0)} kg` : '', sessionKcalText(sess)].filter(Boolean).join(' · ')
    : sess.skipKind === 'skip' ? 'Training ausgelassen' : sess.skipKind === 'sick' ? 'Krank' : (/\(abgehakt\)/i.test(sess.splitName) ? 'Ohne Sätze abgehakt' : 'Abgehakt');

  return html`
    <div class="${cls('log', isWorkout && 'is-workout', sess.skipKind && `is-${sess.skipKind}`, open && 'is-open')}" data-key="${sess.id}">
      <button type="button" class="log-head" data-act="log-toggle" data-id="${sess.id}" aria-expanded="${open ? 'true' : 'false'}">
        <span class="log-date" aria-hidden="true"><b class="num">${parseIso(sess.date).getDate()}</b><i>${WEEKDAYS_SHORT[weekdayOf(sess.date) - 1]}</i></span>
        <span class="log-main">
          <span class="log-title"><span>${title}</span>${isWorkout ? '' : icon(sess.skipKind ? SKIP_META[sess.skipKind].iconName : 'moon')}${sess.demo ? html`<span class="badge">Demo</span>` : ''}</span>
          <span class="log-sub num"><span class="sr-only">${fmtDate(sess.date, 'long')}, </span>${sub}</span>
        </span>
        ${icon('chevron-down', 'log-chevron')}
      </button>
      <div class="log-body-wrap" ${open ? '' : raw('inert')}>
        <div class="log-body" data-log-body>${open ? logBody(sess) : ''}</div>
      </div>
    </div>`;
}

/** Details eines Eintrags – werden erst beim Aufklappen aufgebaut (hält den Verlauf auch bei Jahren an Daten schnell). */
function logBody(sess) {
  const isWorkout = isWorkoutSession(sess);
  const hasRecap = isWorkout && sessionSummary(sess).sets > 0;
  return html`
    ${isWorkout && sess.duration > 0 ? html`<p class="hint num">Trainingsdauer: ${fmtDurationText(sess.duration)}</p>` : ''}
    ${sess.entries.map((e) => {
      const unit = unitOf(e.machineId, e);
      const real = realSets(e);
      return html`
        <div class="log-entry">
          <div class="log-entry-head">
            <span class="log-entry-name">${exerciseName(e.exerciseId, e)}</span>
            <span class="log-entry-mach">${machineName(e.machineId, e)} · ${unitLabel(unit)}</span>
          </div>
          ${real.length
            ? html`<div class="pills">${real.map((s) => setPill(s, unit))}</div>`
            : html`<p class="hint">Ohne Werte abgehakt</p>`}
        </div>`;
    })}
    <div class="btn-row" style="gap:6px">
      <button type="button" class="btn btn--tonal" style="padding:0 12px;font-size:0.875rem" data-act="log-open" data-id="${sess.id}">${icon('pencil')}${isWorkout ? 'Bearbeiten' : 'Öffnen'}</button>
      ${hasRecap ? html`<button type="button" class="btn btn--soft" style="padding:0 12px;font-size:0.875rem" data-act="log-recap" data-id="${sess.id}">${icon('image')}Recap</button>` : ''}
      ${hasRecap
        // drei Knöpfe: „Löschen“ nur als Symbol, damit „Bearbeiten“ und „Recap“ auch auf kleinen iPhones ganz lesbar bleiben
        ? html`<button type="button" class="btn btn--ghost log-del" style="flex:0 0 48px;padding:0;color:var(--danger)" data-act="log-delete" data-id="${sess.id}" aria-label="Einheit löschen">${icon('trash')}</button>`
        : html`<button type="button" class="btn btn--ghost" style="flex:0 0 auto;padding:0 10px;font-size:0.875rem;color:var(--danger)" data-act="log-delete" data-id="${sess.id}">${icon('trash')}Löschen</button>`}
    </div>`;
}

/** Auf-/Zuklappen direkt am Element (kein komplettes Neu-Rendern nötig). */
export function toggleFold(el, set, id, openClass = 'is-open') {
  const box = el.closest('[data-key]');
  if (!box) return;
  const open = !set.has(id);
  if (open) set.add(id); else set.delete(id);
  box.classList.toggle(openClass, open);
  el.setAttribute('aria-expanded', open ? 'true' : 'false');
  const wrap = box.querySelector('.log-body-wrap, .plan-body-wrap, .lib-body-wrap');
  if (wrap) { if (open) wrap.removeAttribute('inert'); else wrap.setAttribute('inert', ''); }
}

Actions['log-toggle'] = (el) => {
  const id = el.dataset.id;
  const box = el.closest('.log');
  const body = box && box.querySelector('[data-log-body]');
  if (!S.ui.historyOpen.has(id) && body && !body.hasChildNodes()) {
    const sess = S.sessions.find((s) => s.id === id);
    if (sess) patch(body, logBody(sess));
    // erst im nächsten Frame aufklappen, damit die Höhe sauber animiert
    requestAnimationFrame(() => { if (!S.ui.historyOpen.has(id)) toggleFold(el, S.ui.historyOpen, id); });
    return;
  }
  toggleFold(el, S.ui.historyOpen, id);
};

Actions['hist-more'] = () => {
  S.ui.historyLimit += HISTORY_PAGE;
  renderView('stats');
};

Actions['log-open'] = async (el) => {
  const sess = S.sessions.find((s) => s.id === el.dataset.id);
  if (!sess) return;
  if (!(await guardUnsaved())) return;
  openSessionInWorkout(sess);
};

Actions['log-delete'] = (el) => {
  S.ui.historyOpen.delete(el.dataset.id);
  deleteSessionWithUndo(el.dataset.id);
};
