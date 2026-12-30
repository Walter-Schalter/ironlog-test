/* Ansicht Plan: die Woche mit ihren Trainingstagen, dahinter je eine Seite für Tag, Übungsliste und Übung. */

import { WEEKDAYS_SHORT, TARGET_CATEGORIES } from './constants.js';
import { $, raw, html, cls, icon, todayIso, weekdayOf, mondayOf, addDays, fmtNum, clamp, plural, haptic, patch } from './utils.js';
import { splitParts, isWorkoutSession, isWorkingSet } from './workout-math.js';
import { bandMarkup } from './glut.js';
import { splitById, exerciseName, machineName, pickMachineId, ensureMachine, refreshPristineDraft, openDay, splitForDate, plannedSplitOn, getCategoryTarget } from './training-logic.js';
import { S, Idx, inferCategory, Persist } from './state.js';
import {
  saveSplit, createSplit, moveSplit, deleteSplit, addSplitItem, syncDraftWithTemplate, setSplitDays, plannedMuscleSets, suggestSets
} from './plan-logic.js';
import { toast, Sheets, confirmDialog, actionSheet, formSheet, renderView, changedInOtherWindow, switchTab, enterSub, leaveSub, emptyState, roundBtn } from './ui.js';
import { Actions, Views } from './registry.js';
import { pickExercise, lineRow } from './dialogs.js';
import { dayFigure } from './view-muscles.js';
import { LibraryPage, ExerciseCard } from './view-library.js';
import { backupState } from './view-data.js';

/* ---------- Seiten ---------------------------------------------------------------- */
const PAGES = { day: { header: dayHeader, markup: dayMarkup, valid: () => splitById(S.ui.plan.splitId) }, library: LibraryPage, exercise: ExerciseCard };
const HOME = { page: 'week', splitId: null, exId: null };
let trail = [];

const currentPage = () => {
  const page = PAGES[S.ui.plan.page];
  return page && (!page.valid || page.valid()) ? page : null;
};
export function openPlanPage(page, params = {}) {
  if (S.ui.tab !== 'plan') switchTab('plan');
  trail.push({ state: { ...S.ui.plan }, y: window.scrollY });
  Object.assign(S.ui.plan, { page }, params);
  enterSub(planBack);
  haptic();
  renderView('plan');
  window.scrollTo(0, 0);
}
export function planBack() {
  const prev = trail.pop() || { state: HOME, y: 0 };
  Object.assign(S.ui.plan, prev.state);
  if (trail.length) enterSub(planBack);
  renderView('plan');
  window.scrollTo(0, prev.y);
}
/** Merkt sich die offene Seite, wenn von hier aus ein anderer Reiter geöffnet wird; der Aufruf stellt sie wieder her. */
export function planReturn() {
  const kept = { trail: trail.slice(), state: { ...S.ui.plan }, y: window.scrollY };
  return () => {
    switchTab('plan');
    trail = kept.trail;
    Object.assign(S.ui.plan, kept.state);
    if (trail.length) enterSub(planBack);
    renderView('plan');
    window.scrollTo(0, kept.y);
  };
}
/** Die offene Seite gibt es nicht mehr (Tag oder Übung gelöscht): eine Ebene zurück. */
export function leavePlanPage() { leaveSub(); planBack(); }

Views.plan = {
  header() {
    const page = currentPage();
    if (page) return { ...page.header(), back: { act: 'sub-back', label: 'Zurück' } };
    const train = S.splits.filter((sp) => !sp.isRest);
    const times = (sp) => splitParts(sp).days.length || 1;
    const n = train.reduce((a, sp) => a + times(sp), 0);
    return {
      title: 'Plan',
      subtitle: n ? `${plural(n, 'Training', 'Trainings')} · ${plural(train.reduce((a, sp) => a + setsOf(sp) * times(sp), 0), 'Satz', 'Sätze')}` : '',
      lead: roundBtn('dumbbell', 'Übungen und Geräte', 'plan-library'),
      actions: roundBtn('gear', 'Einstellungen, Backup und Farbschema', 'open-data')
    };
  },
  render() {
    const page = currentPage();
    patch($('#view-plan'), page ? page.markup() : weekMarkup());
    if (page && page.after) page.after();
  },
  note: () => backupState().due,          // Punkt am Reiter: Es wird Zeit für ein Backup
  leave() { trail = []; Object.assign(S.ui.plan, HOME); leaveSub(); }
};

/* ---------- Hauptseite: die Woche --------------------------------------------------- */
const dayFacts = (sp) => {
  if (sp.isRest) return 'Pausentag';
  if (!sp.items.length) return 'Noch keine Übungen';
  return `${plural(sp.items.length, 'Übung', 'Übungen')}, ${plural(setsOf(sp), 'Satz', 'Sätze')}`;
};
const setsOf = (sp) => sp.items.reduce((n, it) => n + it.targetSets, 0);
const daysText = (days) => (days.length ? days.map((d) => WEEKDAYS_SHORT[d - 1]).join(', ') : 'Kein fester Tag');

/** Wie viel von diesem Trainingstag diese Woche schon geschafft ist: Sätze gemacht und geplant. */
function dayProgress(sp, isToday) {
  const today = todayIso();
  const d = S.draft && !S.draft.editingSessionId && S.draft.splitId === sp.id ? S.draft : null;
  const from = isToday ? today : mondayOf(today);
  const runs = [...S.sessions.filter(isWorkoutSession), ...(d ? [{ ...d, entries: d.entries.map((e) => ({ ...e, sets: e.sets.filter((x) => x.completed) })) }] : [])]
    .filter((x) => x.splitId === sp.id && x.date >= from && x.date <= today && x.entries.some((e) => e.sets.some(isWorkingSet)));
  const last = runs.reduce((iso, x) => (x.date > iso ? x.date : iso), '');
  const made = new Map();
  for (const x of runs) if (x.date === last) for (const e of x.entries) made.set(e.exerciseId, (made.get(e.exerciseId) || 0) + e.sets.filter(isWorkingSet).length);
  let done = 0;
  for (const it of sp.items) {
    const n = Math.min(it.targetSets, made.get(it.exerciseId) || 0);
    made.set(it.exerciseId, (made.get(it.exerciseId) || 0) - n);           // dieselbe Übung zweimal am Tag: nicht doppelt zählen
    done += n;
  }
  return { done, total: setsOf(sp) };
}

function weekMarkup() {
  const wd = weekdayOf(todayIso());
  const now = plannedSplitOn(todayIso());                                    // was heute wirklich gilt: Änderungen greifen teils erst ab Montag
  const backup = backupState();
  // Pausen mit mehreren Tagen stehen als eine Zeile je Tag da; zwei Pausen hintereinander teilen sich eine Reihe
  const rows = [];
  for (const sp of S.splits) {
    const { days } = splitParts(sp);
    if (sp.isRest && days.length > 1 && days.length < 7) days.forEach((d) => rows.push({ sp, days: [d], key: `${sp.id}-${d}` }));
    else rows.push({ sp, days, key: sp.id });
  }
  const paired = (i) => {                                                     // gerade Anzahl hintereinander: immer zu zweit
    let a = i; while (a > 0 && rows[a - 1].sp.isRest) a--;
    let b = i; while (b < rows.length - 1 && rows[b + 1].sp.isRest) b++;
    return i - a < (b - a + 1) - ((b - a + 1) % 2);
  };
  return html`
    <section class="plan-days" aria-label="Trainingstage">
      ${rows.map(({ sp, days, key }, i) => {
        const { title } = splitParts(sp);
        const full = days.length > 3;                                          // mehr als drei Tage passen nicht untereinander
        const facts = [full && (days.length === 7 ? 'jeden Tag' : daysText(days)), !sp.isRest && plural(sp.items.length, 'Übung', 'Übungen'), !sp.isRest && setsOf(sp) > 0 && plural(setsOf(sp), 'Satz', 'Sätze')].filter(Boolean);
        const today = sp.isRest ? days.includes(wd) && !now : Boolean(now) && now.id === sp.id;
        const { done, total } = sp.isRest ? { done: 0, total: 0 } : dayProgress(sp, today);
        const all = total > 0 && done >= total;
        return html`
          <button type="button" class="${cls('row pday', sp.isRest && 'is-rest', sp.isRest && paired(i) && 'is-half', today && 'is-today', today && !sp.isRest && 'lit', done && 'has-done', all && 'is-done')}" data-act="plan-day" data-id="${sp.id}" data-key="${key}">
            <span class="${cls('tile pday-wd', today && 'is-hot', days.length > 1 && !full && 'is-many')}" ${done ? raw(`style="--p:${(done / total).toFixed(3)}"`) : ''}>${full ? html`<i>${days.length}×</i>` : days.length ? days.map((d) => html`<i>${WEEKDAYS_SHORT[d - 1]}</i>`) : html`<i>–</i>`}</span>
            <span class="row-text"><span class="row-title">${title}</span>${today ? html`<span class="sr-only"> Heute, </span>` : ''}${facts.length ? html`<span class="row-sub">${facts.map((x, k) => html`${k ? ' · ' : ''}<span class="one">${x}</span>`)}</span>` : ''}
              ${done ? html`<span class="sr-only">, diese Woche ${done} von ${total} Sätzen geschafft</span>` : ''}</span>
            ${sp.isRest ? html`<span class="row-end">${icon('moon')}</span>` : sp.items.length ? dayFigure(sp) : html`<span class="row-end">${icon('chevron-right')}</span>`}
          </button>`;
      })}
    </section>
    <button type="button" class="btn btn--tonal btn--lg btn--block" data-act="plan-add-day" data-key="add" aria-label="Trainingstag hinzufügen">${icon('plus')}Trainingstag</button>
    ${coverageBox()}
    ${backup.due ? html`<div class="box">${lineRow('Backup sichern', backup.title, 'open-data', { ic: 'download', warn: true })}</div>` : ''}`;
}

/** Balken in Grau: So viel plant der Plan, geschafft ist noch nichts. */
const planBand = (count, total) => bandMarkup(count / Math.max(1, total), { className: 'band--thin band--plan' });

/** Reicht der Plan für die Wochenziele? Rechnet eine Woche genau nach Plan durch. Sichtbar ist nur, was fehlt, der Rest klappt auf. */
function coverageBox() {
  const sets = plannedMuscleSets();
  const rows = TARGET_CATEGORIES.map((c) => ({ id: c.id, name: c.name, count: sets[c.id], target: getCategoryTarget(c.id) })).filter((r) => r.count || r.target);
  if (!rows.some((r) => r.count)) return '';
  const aimed = rows.filter((r) => r.target > 0);
  const short = aimed.filter((r) => r.count < r.target).sort((a, b) => (b.target - b.count) - (a.target - a.count));
  const num = (r) => html`<b>${fmtNum(r.count, 1)}${r.target ? html`<s>/${r.target}</s>` : ''}</b>`;
  const shown = short.slice(0, 2);
  const cell = (r) => html`<div class="${cls('mu', r.target > 0 && r.count >= r.target && 'is-enough')}" data-key="m-${r.id}"><span class="mu-name">${r.name}</span>${num(r)}${planBand(r.count, r.target || r.count)}</div>`;
  return html`
    <section class="box cover" aria-labelledby="plan-woche">
      <div class="cover-head"><span></span><h2 class="box-title" id="plan-woche">${aimed.length ? 'Wochenziele' : 'Sätze je Woche'}</h2><button type="button" class="icon-btn" data-act="volume-targets" aria-label="Wochenziele ändern">${icon('pencil')}</button></div>
      ${aimed.length ? html`<div class="nums">
        <p><small>Gedeckt</small> <b>${aimed.length - short.length}<s>/${aimed.length}</s></b></p>
        ${shown.map((r) => html`<p class="is-acc" data-key="c-${r.id}"><small>${r.name}</small> ${num(r)}</p>`)}
      </div>` : ''}
      <details class="how cover-more" data-key="cover-more"><summary>Alle Muskeln${icon('chevron-down')}</summary><div class="mus">${rows.map(cell)}</div></details>
    </section>`;
}

Actions['plan-day'] = (el) => openPlanPage('day', { splitId: el.dataset.id });
Actions['plan-library'] = () => openPlanPage('library');

/* ---------- Ein Trainingstag -------------------------------------------------------- */
function dayHeader() {
  const sp = splitById(S.ui.plan.splitId);
  const { days, title } = splitParts(sp);
  return {
    title,
    subMarkup: html`<button type="button" class="bar-date" data-act="plan-day-edit" data-id="${sp.id}" aria-label="${daysText(days)}, ${dayFacts(sp)}. Name und Wochentage ändern"><span class="bar-day bar-day--all"><span>${daysText(days)}</span>\u00a0· <span>${dayFacts(sp)} ${icon('pencil')}</span></span></button>`,
    actions: roundBtn('more', `Aktionen für ${title}`, 'plan-day-menu', `data-id="${sp.id}"`)
  };
}

/** Was der Tag trifft: die drei stärksten Muskeln groß, der Rest als Zeile. */
function dayMuscles(sp) {
  const sets = plannedMuscleSets([{ ...sp, isRest: false, weekdays: [], name: '', id: '' }]);
  const muscles = Object.entries(sets).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!muscles.length) return '';
  const top = muscles.slice(0, 3);
  const rest = muscles.slice(3);
  return html`
    <section class="box lit load" aria-label="Sätze je Muskel an diesem Tag">
      <span class="ana-two load-fig" aria-hidden="true">${dayFigure(sp)}</span>
      <div class="nums">${top.map(([m, n], i) => html`<p class="${cls(!i && 'is-acc')}" data-key="${m}"><small>${m}</small> <b>${fmtNum(n, 1)}</b></p>`)}</div>
      ${rest.length ? html`<p class="load-rest">Dazu ${rest.map(([m, n], i) => html`${i ? ' · ' : ''}${m}\u00a0<b>${fmtNum(n, 1)}</b>`)}</p>` : ''}
    </section>`;
}

function dayMarkup() {
  const sp = splitById(S.ui.plan.splitId);
  return html`
    ${sp.isRest ? sp.items.length
        ? html`<p class="box plan-rest">Pausentag. Die Übungen ruhen.</p>`
        : emptyState({ iconName: 'moon', title: 'Pause', text: '' }) : ''}
    ${sp.items.length ? html`
      ${sp.isRest ? '' : dayMuscles(sp)}
      <ol class="box plan-items" data-sortable="${sp.id}">
        ${sp.items.map((it, k) => {
          const name = exerciseName(it.exerciseId, it);
          const mach = pickMachineId(it.exerciseId, it.defaultMachineId, todayIso());
          return html`
            <li class="plan-item" data-index="${k}">
              <button type="button" class="plan-item-main" data-act="plan-item" data-id="${sp.id}" data-index="${k}">
                <span class="row-text"><span class="row-title">${name}</span><span class="row-sub">${mach ? machineName(mach) : 'Kein Gerät'}</span></span>
                <span class="plan-item-sets">${plural(it.targetSets, 'Satz', 'Sätze')}</span>
              </button>
              <button type="button" class="drag-handle" data-drag aria-label="${name} verschieben: ziehen, oder antippen und „Nach oben“ wählen">${icon('grip')}</button>
            </li>`;
        })}
      </ol>`
      : sp.isRest ? '' : emptyState({ iconName: 'dumbbell', title: 'Noch leer', text: '' })}
    <button type="button" class="${cls('btn btn--lg btn--block', !sp.isRest && 'btn--tonal')}" data-act="plan-add-item" data-id="${sp.id}">${icon('plus')}Übung hinzufügen</button>`;
}

function afterPlanChange(split, opts = {}) {
  if (split) syncDraftWithTemplate(split, opts);
  renderView('plan');
}

/** Tag anlegen oder ändern: Name, Wochentage als Knöpfe, Pausentag. */
async function editSplitForm(split = null) {
  const cur = split ? splitParts(split) : { days: [], title: '' };
  const owner = new Map();
  for (const sp of S.splits) if (sp !== split) { const p = splitParts(sp); p.days.forEach((d) => owner.set(d, { sp, title: p.title })); }
  return formSheet({
    title: split ? 'Tag bearbeiten' : 'Neuer Trainingstag',
    submitLabel: split ? 'Speichern' : 'Tag anlegen',
    fields: [
      { name: 'name', label: 'Name', value: split ? cur.title : '', placeholder: 'z. B. Push oder Ganzkörper', required: true, autofocus: !split },
      {
        name: 'days', type: 'custom',
        render: () => html`
          <fieldset class="field">
            <legend class="field-label">Wochentage</legend>
            <div class="wdays">${WEEKDAYS_SHORT.map((w, i) => html`
              <label class="wdays-opt"><input type="checkbox" name="wd" value="${i + 1}" ${cur.days.includes(i + 1) ? raw('checked') : ''}><span>${w}</span></label>`)}
            </div>
            <p class="field-hint" data-wd-hint></p>
          </fieldset>`,
        read(form, values) { values.days = [...form.querySelectorAll('input[name="wd"]:checked')].map((x) => Number(x.value)); }
      },
      { name: 'isRest', label: 'Pausentag', type: 'switch', value: split ? split.isRest : false, hint: '' }
    ],
    onMount(form) {
      const hint = form.querySelector('[data-wd-hint]');
      const update = () => {
        const days = [...form.querySelectorAll('input[name="wd"]:checked')].map((x) => Number(x.value));
        const moved = days.filter((d) => owner.has(d));
        hint.textContent = moved.length
          ? [...new Set(moved.map((d) => owner.get(d).title))].map((name) => {
            const wd = moved.filter((d) => owner.get(d).title === name).map((d) => WEEKDAYS_SHORT[d - 1]);
            return wd.length > 1 ? `${wd.slice(0, -1).join(', ')} und ${wd[wd.length - 1]} gehören zu „${name}“ und wechseln hierher.` : `${wd[0]} gehört zu „${name}“ und wechselt hierher.`;
          }).concat([...new Set([...owner].filter(([, o]) => [...owner].every(([d, x]) => x.sp !== o.sp || days.includes(d)))
            // Ein Pausentag ohne Wochentag wird gelöscht (setSplitDays)
            .map(([, o]) => (o.sp.isRest ? `„${o.title}“ fällt dann weg.` : `„${o.title}“ hat dann keinen festen Tag mehr.`)))]).join(' ')
          : form.querySelector('[name="isRest"]').checked ? '' : days.length ? 'An diesen Tagen steht das Training von selbst bereit.' : 'Ohne festen Tag wählst du das Training selbst aus.';
      };
      form.addEventListener('change', update);
      update();
    }
  });
}

/**
 * Ändert den Plan und zeigt im Training danach den richtigen Tag: War noch nichts eingetragen und lag der Tag laut Plan
 * offen, gilt sofort der neue Plan. Selbst gewählte oder angefangene Trainings bleiben.
 */
function changePlan(change) {
  const d = S.draft && !S.draft.editingSessionId && !S.draft.touched ? S.draft : null;
  const planned = d && splitForDate(d.date);
  const byPlan = d && d.splitId === (planned ? planned.id : '') && !Idx.sessionsOn(d.date).length;
  change();
  if (byPlan || (d && d.splitId && !splitById(d.splitId))) openDay(d.date); else refreshPristineDraft();
}

Actions['plan-add-day'] = async () => {
  const values = await editSplitForm();
  if (!values || changedInOtherWindow()) return;
  let split;
  changePlan(() => {
    split = createSplit(values);
    setSplitDays(split, values.days.length ? values.days : splitParts(split).days, splitParts(split).title);
  });
  Persist.draftNow();
  openPlanPage('day', { splitId: split.id });
};

/** Name, Wochentage und Pausentag ändern: über die Zeile unter dem Titel oder über ⋯. */
async function editDay(split) {
  const values = await editSplitForm(split);
  if (!values || changedInOtherWindow()) return;
  // Tippt jemand den Wochentag wie früher in den Namen, gilt er – außer es sind Knöpfe gewählt
  const typed = splitParts({ name: values.name });
  const before = splitParts(split).days;
  changePlan(() => {
    setSplitDays(split, values.days.length ? values.days : typed.days, typed.title, values.isRest);
  });
  Persist.draftNow();
  renderView('plan');
  // Ist das Training diese Woche schon gemacht, zieht es erst nächste Woche um: dazusagen, sonst wirkt es widersprüchlich
  const late = !split.isRest && splitParts(split).days.some((wd) => {
    const iso = addDays(mondayOf(todayIso()), wd - 1);
    const own = plannedSplitOn(iso);
    return !before.includes(wd) && !(own && own.id === split.id);
  });
  toast(late ? 'Gespeichert, gilt ab nächster Woche' : 'Tag gespeichert', { type: 'success' });
}
Actions['plan-day-edit'] = (el) => { const split = splitById(el.dataset.id); if (split) editDay(split); };

Actions['plan-day-menu'] = async (el) => {
  const split = splitById(el.dataset.id);
  if (!split) return;
  const i = S.splits.indexOf(split);
  const { title, days } = splitParts(split);
  const choice = await actionSheet({
    title,
    actions: [
      { value: 'edit', label: 'Name und Wochentage', icon: 'pencil', hint: daysText(days) },
      { value: 'up', label: 'Weiter nach oben', icon: 'arrow-up', disabled: i === 0 },
      { value: 'down', label: 'Weiter nach unten', icon: 'arrow-down', disabled: i === S.splits.length - 1 },
      { value: 'delete', label: 'Tag löschen', icon: 'trash', danger: true, disabled: S.splits.length <= 1,
        hint: S.splits.length <= 1 ? 'Mindestens ein Tag muss bleiben' : '' }
    ]
  });
  if (choice === 'edit') await editDay(split);
  else if (choice === 'up' || choice === 'down') {
    if (changedInOtherWindow()) return;
    moveSplit(i, choice === 'up' ? -1 : 1);
    renderView('plan');
    toast(`Jetzt Platz ${S.splits.indexOf(split) + 1} von ${S.splits.length}`);
  } else if (choice === 'delete') {
    const refs = S.sessions.filter((s) => s.splitId === split.id).length;
    const ok = await confirmDialog({
      title: `„${title}“ löschen?`,
      iconName: 'trash',
      danger: true,
      message: `Der Tag verschwindet aus dem Plan.${refs ? ` ${plural(refs, 'gespeicherte Einheit bleibt', 'gespeicherte Einheiten bleiben')} erhalten.` : ''}`,
      confirmLabel: 'Tag löschen'
    });
    if (!ok || changedInOtherWindow()) return;
    deleteSplit(split.id);
    leavePlanPage();
    toast('Tag gelöscht');
  }
};

/* ---------- Übungen eines Tages ------------------------------------------------------ */
Actions['plan-add-item'] = async (el) => {
  const split = splitById(el.dataset.id);
  if (!split) return;
  const exId = await pickExercise({ title: 'Übung hinzufügen', allowCreate: true });
  if (!exId || !Idx.ex(exId) || changedInOtherWindow()) return;
  const item = addSplitItem(split.id, exId, suggestSets(exId));
  renderView('plan');
  if (!item) return;
  const k = split.items.indexOf(item);
  toast(`${exerciseName(exId)}: ${plural(item.targetSets, 'Satz', 'Sätze')}`, { type: 'success', action: { label: 'Ändern', run: () => openItem(split, k < 0 ? split.items.length - 1 : k) } });
};

Actions['plan-item'] = (el) => { const split = splitById(el.dataset.id); if (split) openItem(split, Number(el.dataset.index)); };

/** Alles zu einer Übung im Plan in einem Dialog. Die Satzzahl gilt sofort. */
function openItem(split, k) {
  const item = split.items[k];
  if (!item) return;
  const name = exerciseName(item.exerciseId, item);
  const ex = Idx.ex(item.exerciseId);
  const body = () => {
    const i = split.items.indexOf(item);
    return html`
      <div class="stepper stepper--sets" data-stepper>
        <button type="button" class="stepper-btn" data-sets="-1" aria-label="Ein Satz weniger" ${item.targetSets <= 1 ? raw('disabled') : ''}>${icon('minus')}</button>
        <output class="stepper-out" aria-live="polite"><b>${item.targetSets}</b> <span>${item.targetSets === 1 ? 'Arbeitssatz' : 'Arbeitssätze'}</span></output>
        <button type="button" class="stepper-btn" data-sets="1" aria-label="Ein Satz mehr" ${item.targetSets >= 12 ? raw('disabled') : ''}>${icon('plus')}</button>
      </div>
      ${bandMarkup(item.targetSets / 12)}
      <div class="btn-row item-move">
        ${[['up', 'arrow-up', 'Nach oben', i === 0], ['down', 'arrow-down', 'Nach unten', i === split.items.length - 1]].map(([v, ic, label, off]) => html`
          <button type="button" class="btn" data-item="${v}" ${off ? raw('disabled') : ''}>${icon(ic)}${label}</button>`)}
      </div>
      <div class="menu-list">
        ${[['swap', 'swap', 'Gegen eine andere tauschen', ''], ['open', 'dumbbell', 'Übung, Geräte und Verlauf', '', !ex],
          ['remove', 'trash', 'Aus dem Tag nehmen', 'is-danger']].map(([v, ic, label, c, off]) => html`
          <button type="button" class="${cls('menu-item', c)}" data-item="${v}" ${off ? raw('disabled') : ''}>${icon(ic, 'menu-icon')}<span class="menu-label">${label}</span></button>`)}
      </div>`;
  };
  Sheets.open({
    title: name,
    subtitle: `${splitParts(split).title}, ${ex ? ex.category || inferCategory(ex.name) : 'gelöschte Übung'}`,
    body: body(),
    onMount(el, handle) {
      el.addEventListener('click', async (e) => {
        const step = e.target.closest('[data-sets]');
        if (step) {
          if (changedInOtherWindow()) return;
          item.targetSets = clamp(item.targetSets + Number(step.dataset.sets), 1, 12);
          item.targetRepRange = `${item.targetSets} WS`;
          haptic();
          saveSplit(split);
          afterPlanChange(split);
          handle.setBody(body());
          return;
        }
        const b = e.target.closest('[data-item]');
        if (!b) return;
        const what = b.dataset.item;
        const at = split.items.indexOf(item);
        if (what === 'up' || what === 'down') { reorderSplitItem(split, at, at + (what === 'up' ? -1 : 1)); haptic(); handle.setBody(body()); return; }
        handle.close();
        if (what === 'open') openPlanPage('exercise', { exId: item.exerciseId });
        if (what === 'swap') swapItem(split, item, name);
        if (what === 'remove') {
          if (changedInOtherWindow()) return;
          split.items.splice(at, 1);
          saveSplit(split);
          afterPlanChange(split);
          toast(`${name} entfernt`, {
            action: { label: 'Rückgängig', run: () => { if (changedInOtherWindow()) return; split.items.splice(Math.min(at, split.items.length), 0, item); saveSplit(split); afterPlanChange(split); } }
          });
        }
      });
    }
  });
}

async function swapItem(split, item, name) {
  const newId = await pickExercise({ title: 'Übung tauschen', intro: `Ersetzt „${name}“ dauerhaft in „${splitParts(split).title}“.`, currentId: item.exerciseId, allowCreate: true });
  const ex = newId ? Idx.ex(newId) : null;
  if (!ex || newId === item.exerciseId || changedInOtherWindow()) return;
  item.exerciseId = newId;
  item.labelOverride = ex.name;
  item.defaultMachineId = ensureMachine(newId).id;
  saveSplit(split);
  afterPlanChange(split);
  toast(`${ex.name} statt ${name}`, { type: 'success' });
}

function reorderSplitItem(split, from, to) {
  if (to < 0 || to >= split.items.length || from === to || changedInOtherWindow()) return;
  const [it] = split.items.splice(from, 1);
  split.items.splice(to, 0, it);
  saveSplit(split);
  afterPlanChange(split);
}

/* ---- Sortieren per Ziehen (Alternative ohne Ziehen: „Nach oben/unten“ im Dialog der Übung) ---- */
export function initSortable() {
  document.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-drag]');
    if (!handle || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const item = handle.closest('.plan-item');
    const list = item && item.parentElement;
    if (!list || list.children.length < 2) return;
    e.preventDefault();

    const items = Array.from(list.children);
    const from = items.indexOf(item);
    const rects = items.map((el) => el.getBoundingClientRect());
    const size = rects[from].height + (rects[1].top - rects[0].bottom);
    const startY = e.clientY;
    const scrollStart = window.scrollY;
    let lastY = e.clientY;
    let to = from;
    let raf = 0;
    let done = false;

    item.classList.add('is-dragging');
    items.forEach((el) => { if (el !== item) el.classList.add('is-shifting'); });
    haptic();
    try { handle.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }

    const update = () => {
      const dy = clamp(
        lastY - startY + (window.scrollY - scrollStart),
        rects[0].top - rects[from].top,
        rects[items.length - 1].bottom - rects[from].bottom
      );
      item.style.transform = `translate3d(0, ${dy}px, 0)`;
      // Platz tauschen, sobald die gezogene Zeile die Mitte der Nachbarzeile überdeckt
      const top = rects[from].top + dy;
      const bottom = rects[from].bottom + dy;
      let idx = from;
      items.forEach((el, i) => {
        const mid = rects[i].top + rects[i].height / 2;
        if (i < from && top < mid) idx--;
        else if (i > from && bottom > mid) idx++;
      });
      if (idx !== to) haptic();
      to = idx;
      items.forEach((el, i) => {
        if (i === from) return;
        const shift = from < to && i > from && i <= to ? -size : from > to && i >= to && i < from ? size : 0;
        el.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
      });
    };
    const autoScroll = () => {
      if (done) return;
      const edge = 96;
      if (lastY < edge + 60) window.scrollBy(0, -10);
      else if (lastY > window.innerHeight - edge) window.scrollBy(0, 10);
      update();
      raf = requestAnimationFrame(autoScroll);
    };
    const onMove = (ev) => { lastY = ev.clientY; };
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', finish);
      handle.removeEventListener('pointercancel', finish);
      items.forEach((el) => { el.classList.remove('is-shifting', 'is-dragging'); el.style.transform = ''; });
      const split = splitById(list.dataset.sortable);
      if (split && to !== from) reorderSplitItem(split, from, to);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
    raf = requestAnimationFrame(autoScroll);
  });
}
