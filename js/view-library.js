/* Plan › Übungen und Geräte: Liste mit Suche, dahinter eine Seite je Übung. */

import { CATEGORIES } from './constants.js';
import { $, html, icon, fmtNum, fmtDate, plural } from './utils.js';
import { resolveBwConfig, splitParts, isWorkoutSession } from './workout-math.js';
import { trackedExercises } from './training-logic.js';
import { S, Idx, inferCategory } from './state.js';
import { emptyState } from './ui.js';
import { Actions } from './registry.js';
import { openCreateExercise, openEditExercise, confirmDeleteExercise, openCreateMachine, openEditMachine, lineRow } from './dialogs.js';
import { openStatsPage } from './stats-parts.js';
import { openPlanPage, leavePlanPage, planReturn } from './view-plan.js';

const catOf = (ex) => ex.category || inferCategory(ex.name);
const planDaysOf = (id) => S.splits.filter((sp) => !sp.isRest && sp.items.some((it) => it.exerciseId === id)).map((sp) => splitParts(sp).title);

/* ---------- Liste ------------------------------------------------------------------ */
let query = '';

export const LibraryPage = {
  header: () => ({ title: 'Übungen und Geräte' }),
  markup() {
    const groups = CATEGORIES.map((c) => ({ c, items: S.exercises.filter((e) => catOf(e) === c.id).sort((a, b) => a.name.localeCompare(b.name, 'de')) })).filter((g) => g.items.length);
    return html`
      ${S.exercises.length > 8 ? html`
        <label class="search-field">${icon('search')}<span class="sr-only">Übung oder Gerät suchen</span>
          <input class="input" id="lib-search" type="search" placeholder="Übung oder Gerät suchen" value="${query}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>` : ''}
      <button type="button" class="btn btn--tonal btn--lg btn--block" data-act="lib-add-ex">${icon('plus')}Neue Übung</button>
      ${groups.map((g) => html`
        <section class="box lines lines--lib" data-key="lib-${g.c.id}" data-lib-group>
          <div class="list-head"><h2>${g.c.name}</h2><span>${plural(g.items.length, 'Übung', 'Übungen')}</span></div>
          ${g.items.map((ex) => {
            const machines = Idx.machinesOf(ex.id).map((m) => m.name);
            return html`
              <button type="button" class="row" data-act="lib-open" data-id="${ex.id}" data-key="${ex.id}" data-find="${[ex.name, g.c.name, ...machines, ...(ex.secondaryCategories || [])].join(' ').toLowerCase()}">
                <span class="row-text"><span class="row-title">${ex.name}</span><span class="row-sub">${machines.length > 1 ? `${machines.length} Geräte` : machines[0] || 'Kein Gerät'}</span></span>
                <span class="row-end">${icon('chevron-right')}</span>
              </button>`;
          })}
        </section>`)}
      ${groups.length ? html`<p class="hint" data-lib-none hidden style="padding:8px 4px">Nichts gefunden. Lege die Übung oben neu an.</p>`
        : emptyState({ iconName: 'dumbbell', title: 'Noch keine Übungen', text: 'Lege deine erste Übung mit einem Gerät an.' })}
      `;
  },
  after() {
    const input = $('#lib-search');
    if (!input) { query = ''; return; }
    if (!input.dataset.ready) {
      input.dataset.ready = '1';
      input.addEventListener('input', () => { query = input.value; filter(); });
    }
    filter();
  }
};
function filter() {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  document.querySelectorAll('#view-plan [data-lib-group]').forEach((box) => {
    let n = 0;
    box.querySelectorAll('[data-find]').forEach((row) => { row.hidden = !words.every((w) => row.dataset.find.includes(w)); if (!row.hidden) n++; });
    box.hidden = !n;
    box.querySelector('.list-head span').textContent = plural(n, 'Übung', 'Übungen');
    if (n) any = true;
  });
  const none = $('#view-plan [data-lib-none]');
  if (none) none.hidden = any;
}

Actions['lib-open'] = (el) => openPlanPage('exercise', { exId: el.dataset.id });
Actions['lib-add-ex'] = async () => { const ex = await openCreateExercise(); if (ex) { query = ''; openPlanPage('exercise', { exId: ex.id }); } };

/* ---------- Eine Übung -------------------------------------------------------------- */
export const ExerciseCard = {
  valid: () => Idx.ex(S.ui.plan.exId),
  header() {
    const ex = Idx.ex(S.ui.plan.exId);
    const days = planDaysOf(ex.id);
    return { title: ex.name, subtitle: days.length ? `Im Plan: ${days.join(', ')}` : 'In keinem Trainingstag' };
  },
  markup() {
    const ex = Idx.ex(S.ui.plan.exId);
    const half = ex.secondaryCategories || [];
    const n = S.sessions.filter((s) => isWorkoutSession(s) && s.entries.some((e) => e.exerciseId === ex.id)).length;
    const last = n ? S.sessions.filter((s) => s.entries.some((e) => e.exerciseId === ex.id)).reduce((a, s) => (s.date > a ? s.date : a), '') : null;
    const tracked = trackedExercises().some((e) => e.id === ex.id);
    return html`
      <section class="box works" aria-label="Trainierte Muskeln">
        <b>${(CATEGORIES.find((c) => c.id === catOf(ex)) || { name: catOf(ex) }).name}</b>
        ${half.length ? html`<p>${half.length > 1 ? `${half.slice(0, -1).join(', ')} und ${half[half.length - 1]} zählen halb` : `${half[0]} zählt halb`}</p>` : ''}
      </section>
      <section class="box lines">
        <div class="list-head"><h2>Geräte</h2></div>
        ${Idx.machinesOf(ex.id).map((m) => {
          const bw = resolveBwConfig(ex, m);
          const facts = [m.unit === 'pin' ? 'Pin' : 'kg', bw.enabled ? `mit ${bw.pct === 100 ? 'Körpergewicht' : `${fmtNum(bw.pct, 1)} % Körpergewicht`}` : '', m.setupNote].filter(Boolean).join(' · ');
          return html`
            <button type="button" class="row" data-act="lib-machine" data-id="${m.id}" data-key="${m.id}" aria-label="Gerät ${m.name} bearbeiten">
              <span class="row-text"><span class="row-title">${m.name}</span><span class="row-sub">${facts}</span></span>
              <span class="row-end">${icon('pencil')}</span>
            </button>`;
        })}
        <button type="button" class="row row--add" data-act="lib-add-machine" data-id="${ex.id}" data-key="add">${icon('plus')}<span>Gerät hinzufügen</span></button>
      </section>
      <section class="box lines">
        ${tracked ? lineRow('Verlauf und Bestwerte', plural(n, 'Einheit', 'Einheiten'), 'lib-history', { ic: 'chart', attrs: `data-id="${ex.id}"` })
          : html`<p class="ctr" style="padding:20px 0">Noch nicht trainiert</p>`}
      </section>
      <div class="acts">
        <button type="button" class="btn btn--tonal" data-act="lib-edit-ex" data-id="${ex.id}">${icon('pencil')}Bearbeiten</button>
        <button type="button" class="btn btn--quiet is-danger" data-act="lib-delete-ex" data-id="${ex.id}">${icon('trash')}Löschen</button>
      </div>`;
  }
};
Actions['lib-edit-ex'] = (el) => openEditExercise(el.dataset.id);
Actions['lib-delete-ex'] = async (el) => { if (await confirmDeleteExercise(el.dataset.id)) leavePlanPage(); };
Actions['lib-add-machine'] = (el) => openCreateMachine(el.dataset.id);
Actions['lib-machine'] = (el) => openEditMachine(el.dataset.id, { allowDelete: true });
Actions['lib-history'] = (el) => {
  const back = planReturn();
  S.ui.prog.exerciseId = el.dataset.id;
  S.ui.prog.filter = null;
  S.ui.prog.listLimit = 20;
  openStatsPage('exercise', back);
};
