/* Ansicht Plan. */

import { WEEKDAYS_SHORT, CATEGORIES } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, weekdayOf, fmtNum, clamp, plural, haptic, patch
} from './utils.js';
import {
  unitLabel, resolveBwConfig, SPLIT_SEPARATOR, shortSplitName, WEEKDAY_WORDS, WEEKDAY_CONNECTORS, splitWeekdays
} from './workout-math.js';
import { splitById, splitForDate, exerciseName, ensureMachine, refreshPristineDraft } from './training-logic.js';
import { S, Idx, inferCategory, Persist } from './state.js';
import {
  saveSplit, createSplit, moveSplit, deleteSplit, addSplitItem, syncDraftWithTemplate
} from './plan-logic.js';
import {
  toast, confirmDialog, actionSheet, formSheet, renderView, segmented, infoNote, emptyState
} from './ui.js';
import { Actions, Views } from './registry.js';
import {
  pickExercise, openCreateExercise, openEditExercise, confirmDeleteExercise, openCreateMachine, openEditMachine
} from './dialogs.js';
import { toggleFold } from './view-history.js';
import { nutriGoalsMarkup } from './view-nutrition.js';

/* ==========================================================================
   11 · PLAN
   Trainingsplan (Tage + Übungen) und Übungsliste mit Geräten – als zwei klar
   getrennte Bereiche. Vorher lag der Plan unterhalb der kompletten
   Übungsliste und war nur durch langes Scrollen erreichbar.
   ========================================================================== */

Views.plan = {
  header() {
    return {
      title: 'Plan',
      extra: segmented({
        act: 'plan-tab', value: S.ui.planTab, label: 'Bereich im Plan',
        options: [{ value: 'plan', label: 'Training' }, { value: 'library', label: 'Übungen' }, { value: 'goals', label: 'Ernährung' }]
      })
    };
  },
  render() {
    patch($('#view-plan'), S.ui.planTab === 'library' ? libraryMarkup() : S.ui.planTab === 'goals' ? nutriGoalsMarkup() : planMarkup());
  }
};

Actions['plan-tab'] = (el) => {
  if (S.ui.planTab === el.dataset.v) return;
  S.ui.planTab = el.dataset.v;
  haptic();
  renderView('plan');
  window.scrollTo(0, 0);
};

/* ---------- Trainingsplan --------------------------------------------------------- */
function planMarkup() {
  const todaySplit = splitForDate(todayIso());
  return html`
    <div style="padding:0 4px">${infoNote('plan-weekday', html`Steht ein Wochentag im Namen (z. B. „Montag – Push“ oder „Sa &amp; So – Pause“), wird der Tag an diesem Wochentag automatisch vorgeschlagen.`, 'Automatische Tageswahl')}</div>
    <div class="plan-days">${S.splits.map((sp) => planDay(sp, todaySplit))}</div>
    <button type="button" class="btn btn--tonal btn--lg btn--block" data-act="plan-add-day">${icon('plus')}Trainingstag hinzufügen</button>`;
}

/** Besteht ein Namensteil nur aus Wochentagen (und „und/bis“)? */
function isWeekdayOnly(seg) {
  const tokens = String(seg || '').toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
  let any = false;
  for (const t of tokens) {
    if (WEEKDAY_WORDS.some(([, names, abbrs]) => names.includes(t) || abbrs.includes(t))) { any = true; continue; }
    if (!WEEKDAY_CONNECTORS.has(t)) return false;
  }
  return any;
}
/**
 * Anzeige eines Plan-Tags: Wochentags-Marke (bei 1–2 Tagen) und Titel. Der Kopf vor „ – “ fällt nur weg, wenn er
 * ausschließlich aus Wochentagen besteht („Montag – Push“ → „Push“); „Push – Montag“ bleibt vollständig.
 */
export function planDayDisplay(sp) {
  const wds = [...splitWeekdays(sp)].sort((a, b) => a - b);
  const badge = wds.length >= 1 && wds.length <= 2;
  const parts = String(sp.name || '').split(SPLIT_SEPARATOR);
  const strip = badge && parts.length > 1 && isWeekdayOnly(parts[0]);
  return { wds, badge, title: strip ? shortSplitName(sp.name) : sp.name };
}

function planDay(sp, todaySplit) {
  const open = S.ui.planOpen.has(sp.id);
  const sets = sp.items.reduce((n, it) => n + (it.targetSets || 0), 0);
  const sub = sp.isRest
    ? 'Pausentag'
    : (sp.items.length ? `${plural(sp.items.length, 'Übung', 'Übungen')} · ${plural(sets, 'Satz', 'Sätze')}` : 'Noch keine Übungen');
  // Wochentag(e) aus dem Namen als Marke links; der Titel zeigt dann nur noch den eigentlichen Tag („Push“)
  const { wds, badge: useBadge, title: shortName } = planDayDisplay(sp);
  const isToday = Boolean(todaySplit && todaySplit.id === sp.id);
  const wdToday = wds.includes(weekdayOf(todayIso()));        // Marke nur hervorheben, wenn heute wirklich dieser Wochentag ist
  return html`
    <section class="${cls('card plan-day', open && 'is-open')}" data-key="${sp.id}">
      <header class="plan-day-head">
        <button type="button" class="plan-day-toggle" data-act="plan-toggle" data-id="${sp.id}" aria-expanded="${open ? 'true' : 'false'}">
          ${useBadge
            ? html`<span class="${cls('wd-badge', sp.isRest && 'is-rest', wdToday && 'is-today', wds.length > 1 && 'is-two')}">${wds.map((w) => html`<i>${WEEKDAYS_SHORT[w - 1]}</i>`)}</span>`
            : html`<span class="${cls('row-icon', !sp.isRest && 'row-icon--accent')}">${icon(sp.isRest ? 'moon' : 'dumbbell')}</span>`}
          <span class="row-text">
            <span class="row-title">${shortName}${isToday ? html` <span class="badge badge--accent" style="vertical-align:2px">Heute</span>` : ''}</span>
            <span class="row-sub num">${sub}</span>
          </span>
          ${icon('chevron-down', 'log-chevron')}
        </button>
        <button type="button" class="icon-btn" data-act="plan-day-menu" data-id="${sp.id}" aria-label="Aktionen für ${sp.name}">${icon('more')}</button>
      </header>
      <div class="plan-body-wrap" ${open ? '' : raw('inert')}>
        <div class="plan-body">
          ${sp.isRest && sp.items.length ? html`<p class="hint">Dieser Tag ist als Pausentag markiert – die Übungen werden im Training nicht geladen.</p>` : ''}
          ${sp.isRest && !sp.items.length ? html`<p class="hint">An Pausentagen sind keine Übungen geplant. Wenn du eine Übung hinzufügst, wird daraus ein Trainingstag.</p>` : ''}
          ${sp.items.length ? html`
            <ol class="plan-items" data-sortable="${sp.id}">
              ${sp.items.map((it, k) => {
                const name = exerciseName(it.exerciseId, it);
                const mach = Idx.mach(it.defaultMachineId);
                return html`
                  <li class="plan-item" data-index="${k}">
                    <button type="button" class="drag-handle" data-drag aria-label="${name} verschieben. Zum Sortieren ziehen; alternativ über das Aktionsmenü.">${icon('grip')}</button>
                    <span class="plan-item-main">
                      <span class="plan-item-name">${name}</span>
                      <span class="plan-item-sub num">${plural(it.targetSets, 'Satz', 'Sätze')}${mach ? ` · ${mach.name}` : ''}</span>
                    </span>
                    <button type="button" class="icon-btn" data-act="plan-item-menu" data-id="${sp.id}" data-index="${k}" aria-label="Aktionen für ${name}">${icon('more')}</button>
                  </li>`;
              })}
            </ol>` : ''}
          <button type="button" class="add-set" data-act="plan-add-item" data-id="${sp.id}">${icon('plus')}Übung hinzufügen</button>
        </div>
      </div>
    </section>`;
}

Actions['plan-toggle'] = (el) => toggleFold(el, S.ui.planOpen, el.dataset.id);

function afterPlanChange(split, opts = {}) {
  if (split) syncDraftWithTemplate(split, opts);
  renderView('plan');
}

async function editSplitForm(split = null) {
  const values = await formSheet({
    title: split ? 'Trainingstag bearbeiten' : 'Neuer Trainingstag',
    submitLabel: split ? 'Speichern' : 'Tag anlegen',
    fields: [
      { name: 'name', label: 'Name', value: split ? split.name : '', placeholder: 'z. B. Samstag – Ganzkörper', required: true, autofocus: !split,
        hint: 'Tipp: Mit einem Wochentag im Namen wird der Tag automatisch am richtigen Tag vorgeschlagen.' },
      { name: 'isRest', label: 'Pausentag', type: 'switch', value: split ? split.isRest : false, hint: 'Ohne Übungen – wird im Training nur abgehakt.' }
    ]
  });
  return values;
}

Actions['plan-add-day'] = async () => {
  const values = await editSplitForm();
  if (!values) return;
  const split = createSplit(values);
  S.ui.planOpen.add(split.id);
  renderView('plan');
  toast(`„${split.name}“ angelegt`, { type: 'success' });
};

Actions['plan-day-menu'] = async (el) => {
  const split = splitById(el.dataset.id);
  if (!split) return;
  const i = S.splits.indexOf(split);
  const choice = await actionSheet({
    title: split.name,
    actions: [
      { value: 'edit', label: 'Bearbeiten', icon: 'pencil', hint: 'Name und Pausentag' },
      { value: 'up', label: 'Nach oben', icon: 'arrow-up', disabled: i === 0 },
      { value: 'down', label: 'Nach unten', icon: 'arrow-down', disabled: i === S.splits.length - 1 },
      { value: 'delete', label: 'Trainingstag löschen', icon: 'trash', danger: true, disabled: S.splits.length <= 1,
        hint: S.splits.length <= 1 ? 'Mindestens ein Tag muss bleiben' : '' }
    ]
  });
  if (choice === 'edit') {
    const values = await editSplitForm(split);
    if (!values) return;
    split.name = values.name;
    split.isRest = values.isRest;
    saveSplit(split);
    // Der Name wandert in noch nicht gespeicherte Entwürfe dieses Tages mit
    for (const d of [S.draft, ...Object.values(S.drafts)]) {
      if (d && !d.editingSessionId && d.splitId === split.id) d.splitName = split.name;
    }
    refreshPristineDraft();
    Persist.draftNow();
    renderView('plan');
    toast('Trainingstag gespeichert', { type: 'success' });
  } else if (choice === 'up' || choice === 'down') {
    moveSplit(i, choice === 'up' ? -1 : 1);
    renderView('plan');
  } else if (choice === 'delete') {
    const refs = S.sessions.filter((s) => s.splitId === split.id).length;
    const ok = await confirmDialog({
      title: `„${split.name}“ löschen?`,
      iconName: 'trash',
      danger: true,
      message: `Der Tag wird aus dem Trainingsplan entfernt.${refs ? ` ${plural(refs, 'gespeicherte Einheit bleibt', 'gespeicherte Einheiten bleiben')} im Verlauf erhalten.` : ''}`,
      confirmLabel: 'Trainingstag löschen'
    });
    if (!ok) return;
    S.ui.planOpen.delete(split.id);
    deleteSplit(split.id);
    renderView('plan');
    toast('Trainingstag gelöscht');
  }
};

async function askTargetSets(title, value = 2) {
  const values = await formSheet({
    title,
    submitLabel: 'Übernehmen',
    fields: [{ name: 'sets', label: 'Geplante Arbeitssätze', type: 'stepper', value, min: 1, max: 12, hint: 'So viele Satz-Zeilen werden im Training vorbereitet.' }]
  });
  return values ? values.sets : null;
}

Actions['plan-add-item'] = async (el) => {
  const split = splitById(el.dataset.id);
  if (!split) return;
  const exId = await pickExercise({ title: 'Übung zum Tag hinzufügen', intro: split.name, allowCreate: true });
  if (!exId || !Idx.ex(exId)) return;
  const sets = await askTargetSets(exerciseName(exId), 2);
  if (sets === null) return;
  const item = addSplitItem(split.id, exId, sets);
  S.ui.planOpen.add(split.id);
  renderView('plan');
  if (item) toast(`${exerciseName(exId)} hinzugefügt`, { type: 'success' });
};

Actions['plan-item-menu'] = async (el) => {
  const split = splitById(el.dataset.id);
  const k = Number(el.dataset.index);
  const item = split && split.items[k];
  if (!item) return;
  const name = exerciseName(item.exerciseId, item);
  const choice = await actionSheet({
    title: name,
    subtitle: split.name,
    actions: [
      { value: 'sets', label: 'Anzahl Sätze ändern', icon: 'target', hint: `Aktuell ${plural(item.targetSets, 'Satz', 'Sätze')}` },
      { value: 'swap', label: 'Übung austauschen', icon: 'swap', hint: 'Dauerhaft in diesem Trainingstag' },
      { value: 'up', label: 'Nach oben', icon: 'arrow-up', disabled: k === 0 },
      { value: 'down', label: 'Nach unten', icon: 'arrow-down', disabled: k === split.items.length - 1 },
      { value: 'remove', label: 'Aus dem Tag entfernen', icon: 'trash', danger: true }
    ]
  });
  if (!choice) return;
  if (choice === 'sets') {
    const sets = await askTargetSets(name, item.targetSets || 2);
    if (sets === null) return;
    item.targetSets = sets;
    item.targetRepRange = `${sets} WS`;
    saveSplit(split);
    afterPlanChange(split);
  } else if (choice === 'swap') {
    const newId = await pickExercise({ title: 'Übung austauschen', intro: `„${name}“ dauerhaft in „${split.name}“ ersetzen.`, currentId: item.exerciseId, allowCreate: true });
    const ex = newId ? Idx.ex(newId) : null;
    if (!ex || newId === item.exerciseId) return;
    item.exerciseId = newId;
    item.labelOverride = ex.name;
    item.defaultMachineId = ensureMachine(newId).id;
    saveSplit(split);
    afterPlanChange(split);
    toast('Trainingsplan aktualisiert', { type: 'success' });
  } else if (choice === 'up' || choice === 'down') {
    reorderSplitItem(split, k, k + (choice === 'up' ? -1 : 1));
  } else if (choice === 'remove') {
    split.items.splice(k, 1);
    saveSplit(split);
    afterPlanChange(split);
    toast('Übung aus dem Plan entfernt', {
      action: { label: 'Rückgängig', run: () => { split.items.splice(Math.min(k, split.items.length), 0, item); saveSplit(split); afterPlanChange(split); } }
    });
  }
};

function reorderSplitItem(split, from, to) {
  if (to < 0 || to >= split.items.length || from === to) return;
  const [it] = split.items.splice(from, 1);
  split.items.splice(to, 0, it);
  saveSplit(split);
  afterPlanChange(split);
}

/* ---- Sortieren per Ziehen (mit Tastatur-/Menü-Alternative „Nach oben/unten“) ---- */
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

/* ---------- Übungen & Geräte ------------------------------------------------------ */
function libraryMarkup() {
  const groups = CATEGORIES.map((cat) => ({
    cat,
    items: S.exercises
      .filter((e) => (e.category || inferCategory(e.name)) === cat.id)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  })).filter((g) => g.items.length);

  return html`
    <button type="button" class="btn btn--tonal btn--lg btn--block" data-act="lib-add-ex">${icon('plus')}Neue Übung</button>
    ${groups.length ? html`
      <div class="lib">
        ${groups.map((g) => html`
          <section class="lib-cat" data-key="${g.cat.id}">
            <h2 class="section-title">${g.cat.name} <span class="num">· ${g.items.length}</span></h2>
            <div class="group">${g.items.map(libExercise)}</div>
          </section>`)}
      </div>` : html`<div class="card">${emptyState({ iconName: 'dumbbell', title: 'Noch keine Übungen', text: 'Lege deine erste Übung mit einem Gerät an.' })}</div>`}`;
}

function libExercise(ex) {
  const open = S.ui.libOpen.has(ex.id);
  const machines = Idx.machinesOf(ex.id);
  const secLabel = ex.secondaryCategories && ex.secondaryCategories.length ? ` · +0,5× ${ex.secondaryCategories.join(', ')}` : '';
  return html`
    <div class="${cls('lib-ex', open && 'is-open')}" data-key="${ex.id}">
      <button type="button" class="row" data-act="lib-toggle" data-id="${ex.id}" aria-expanded="${open ? 'true' : 'false'}">
        <span class="row-text">
          <span class="row-title">${ex.name}</span>
          <span class="row-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${plural(machines.length, 'Gerät', 'Geräte')} · ${machines.map((m) => m.name).join(', ')}${secLabel}</span>
        </span>
        <span class="row-end">${icon('chevron-down', 'log-chevron')}</span>
      </button>
      <div class="lib-body-wrap" ${open ? '' : raw('inert')}>
        <div class="lib-body">
          ${machines.map((m) => {
            const bw = resolveBwConfig(ex, m);
            const noteText = m.setupNote || (bw.enabled ? `Mit Körpergewicht (${fmtNum(bw.pct, 1)} %)` : 'Keine Einstellung notiert');
            return html`
            <button type="button" class="mach-row" data-act="lib-machine" data-id="${m.id}" aria-label="Gerät ${m.name} bearbeiten">
              ${icon('weight')}
              <span class="mach-main">
                <span class="mach-name">${m.name}</span>
                <span class="mach-note">${noteText}</span>
              </span>
              ${bw.enabled ? html`<span class="badge badge--accent">${bw.pct !== 100 ? `KG ${fmtNum(bw.pct, 1)}%` : 'KG'}</span>` : ''}
              <span class="badge">${unitLabel(m.unit)}</span>
              ${icon('chevron-right')}
            </button>`;
          })}
          <div class="lib-actions">
            <button type="button" class="btn btn--sm btn--soft" data-act="lib-add-machine" data-id="${ex.id}">${icon('plus')}Gerät</button>
            <button type="button" class="btn btn--sm btn--soft" data-act="lib-edit-ex" data-id="${ex.id}">${icon('pencil')}Übung bearbeiten</button>
            <button type="button" class="btn btn--sm btn--ghost" style="color:var(--danger)" data-act="lib-delete-ex" data-id="${ex.id}">${icon('trash')}Löschen</button>
          </div>
        </div>
      </div>
    </div>`;
}

Actions['lib-toggle'] = (el) => toggleFold(el, S.ui.libOpen, el.dataset.id);
Actions['lib-add-ex'] = async () => {
  const ex = await openCreateExercise();
  if (ex) { S.ui.libOpen.add(ex.id); renderView('plan'); }
};
Actions['lib-edit-ex'] = (el) => openEditExercise(el.dataset.id);
Actions['lib-delete-ex'] = (el) => confirmDeleteExercise(el.dataset.id);
Actions['lib-add-machine'] = (el) => openCreateMachine(el.dataset.id);
Actions['lib-machine'] = (el) => openEditMachine(el.dataset.id, { allowDelete: true });
