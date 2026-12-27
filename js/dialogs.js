/* Gemeinsame Dialoge: Auswahl, Übung, Gerät. */

import { CATEGORIES, TARGET_CATEGORIES } from './constants.js';
import {
  raw, html, cls, icon, todayIso, fmtNum, numToInput, parseNum, clamp, plural, patch
} from './utils.js';
import {
  DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, readBwFields, resolveBwConfig, calcBodyweightBase
} from './workout-math.js';
import { exerciseName } from './training-logic.js';
import { S, Idx, inferCategory, normSecondaryCategories } from './state.js';
import {
  countHistoryRefs, createExercise, updateExercise, deleteExercise, createMachine, updateMachine, deleteMachine
} from './plan-logic.js';
import { toast, Sheets, confirmDialog, formSheet, renderView, emptyState } from './ui.js';
import { weightOn } from './body-logic.js';
import { Nutri } from './nutrition-store.js';

/* ==========================================================================
   06 · GEMEINSAME DIALOGE
   Übung auswählen / anlegen / bearbeiten, Gerät bearbeiten – von Training
   und Plan gleichermaßen genutzt.
   ========================================================================== */

/** Mehrfachauswahl-Dialog: options = [{ value, label, kind: primary|soft|danger|ghost }] */
export function choiceDialog({ title, message = '', details = null, options, iconName = null, danger = false }) {
  return new Promise((resolve) => {
    Sheets.open({
      title,
      variant: 'sheet',
      className: 'layer--confirm',
      body: html`
        ${iconName ? html`<div class="confirm-icon ${danger ? 'is-danger' : ''}">${icon(iconName)}</div>` : ''}
        ${message ? html`<p class="confirm-msg">${message}</p>` : ''}
        ${details || ''}
        <div class="btn-stack">
          ${options.map((o) => html`
            <button type="button" class="btn btn--${o.kind || 'soft'} btn--lg btn--wrap" data-choice="${o.value}">${o.label}</button>`)}
        </div>`,
      onMount(el, handle) {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-choice]');
          if (b) handle.close(b.dataset.choice);
        });
      },
      onClose(result) { resolve(typeof result === 'string' ? result : null); }
    });
  });
}

/* ---------- Übung auswählen --------------------------------------------------- */
/**
 * Rückgabe: Promise<exerciseId | null>. Mit allowCreate lässt sich direkt
 * eine neue Übung anlegen (deren ID wird dann zurückgegeben).
 */
export function pickExercise({ title, intro = '', currentId = null, allowCreate = false, endLabel = null }) {
  return new Promise((resolve) => {
    const groups = CATEGORIES.map((cat) => ({
      cat,
      items: S.exercises
        .filter((e) => (e.category || inferCategory(e.name)) === cat.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    })).filter((g) => g.items.length);
    const showSearch = S.exercises.length > 12;

    Sheets.open({
      title,
      variant: 'sheet',
      body: html`
        ${intro ? html`<p class="form-intro" style="margin-bottom:14px">${intro}</p>` : ''}
        ${showSearch ? html`
          <div class="field" style="margin-bottom:14px">
            <label class="sr-only" for="pick-search">Übung suchen</label>
            <input class="input" id="pick-search" type="search" placeholder="Übung suchen" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
          </div>` : ''}
        ${groups.length ? groups.map((g) => html`
          <div class="pick-group" data-pick-group>
            <p class="overline">${g.cat.name}</p>
            <div class="pick-list">
              ${g.items.map((ex) => {
                const n = Idx.machinesOf(ex.id).length;
                const current = ex.id === currentId;
                return html`
                  <button type="button" class="${cls('pick-item', current && 'is-current')}" data-pick="${ex.id}" data-name="${ex.name.toLowerCase()}">
                    <span class="pick-main">${ex.name}</span>
                    <span class="pick-end">${current ? html`${icon('check')}` : (endLabel || plural(n, 'Gerät', 'Geräte'))}</span>
                  </button>`;
              })}
            </div>
          </div>`) : emptyState({ iconName: 'dumbbell', title: 'Noch keine Übungen', text: 'Lege deine erste Übung an.' })}
        <p class="hint" data-pick-none hidden style="padding:16px 4px">Keine Übung gefunden.</p>
        ${allowCreate ? html`
          <div style="margin-top:20px">
            <button type="button" class="btn btn--tonal btn--lg btn--block" data-pick-create>${icon('plus')} Neue Übung anlegen</button>
          </div>` : ''}`,
      onMount(el, handle) {
        el.addEventListener('click', async (e) => {
          const item = e.target.closest('[data-pick]');
          if (item) { handle.close(item.dataset.pick); return; }
          if (e.target.closest('[data-pick-create]')) {
            const ex = await openCreateExercise();
            if (ex) handle.close(ex.id);
          }
        });
        const search = el.querySelector('#pick-search');
        if (search) {
          search.addEventListener('input', () => {
            const q = search.value.trim().toLowerCase();
            let any = false;
            el.querySelectorAll('[data-pick-group]').forEach((group) => {
              let visible = 0;
              group.querySelectorAll('[data-pick]').forEach((b) => {
                const show = !q || b.dataset.name.includes(q);
                b.hidden = !show;
                if (show) visible++;
              });
              group.hidden = visible === 0;
              if (visible) any = true;
            });
            el.querySelector('[data-pick-none]').hidden = any;
          });
        }
      },
      onClose(result) { resolve(typeof result === 'string' ? result : null); }
    });
  });
}

const UNIT_OPTIONS = [
  { value: 'kg', label: 'Kilogramm (kg)', hint: 'Freie Gewichte, Scheiben, Kurzhanteln' },
  { value: 'pin', label: 'Pin / Stufe', hint: 'Steckgewichte – du trägst die Stufe ein, nicht die Kilos' }
];
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c.id, label: c.name }));

/* ---------- Übung anlegen / bearbeiten --------------------------------------- */
function bwFormBlock(cfg, { hasUnit = false } = {}) {
  const pctVal = cfg && Number.isFinite(Number(cfg.pct)) ? cfg.pct : DEFAULT_BW_PCT;
  const clothVal = cfg && Number.isFinite(Number(cfg.clothingKg)) ? cfg.clothingKg : DEFAULT_BW_CLOTHING_KG;
  const enabled = Boolean(cfg && cfg.enabled);
  const belt = Boolean(cfg && cfg.belt);
  return {
    field: {
      name: '_bwBlock',
      type: 'custom',
      render(id) {
        return html`
          <div class="field bw-block">
            <label class="switch-row">
              <span class="switch-text"><b>Körpergewicht mitrechnen</b><small>Holt automatisch dein Gewicht aus „Körper“ als Basis – im Training trägst du nur noch Zusatzgewicht ein.</small></span>
              <input type="checkbox" class="switch" name="bodyweight" ${enabled ? raw('checked') : ''}>
            </label>
            <div class="bw-subfields" data-bw-subfields ${enabled ? '' : raw('hidden')}>
              <div class="bw-two">
                <div class="field">
                  <label class="field-label" for="${id}-bwPct">Anteil vom Körpergewicht</label>
                  <div class="input-unit">
                    <input class="input num" id="${id}-bwPct" name="bwPct" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                           value="${numToInput(pctVal)}" placeholder="100" data-select-on-focus>
                    <span>%</span>
                  </div>
                </div>
                <div class="field">
                  <label class="field-label" for="${id}-bwCloth">Kleidung</label>
                  <div class="input-unit">
                    <input class="input num" id="${id}-bwCloth" name="bwClothingKg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                           value="${numToInput(clothVal)}" placeholder="1,5" data-select-on-focus>
                    <span>kg</span>
                  </div>
                </div>
              </div>
              <p class="field-hint">Standard: 100 % &amp; 1,5 kg (Shirt, Hose, Schuhe). Bei Push-Ups z. B. eigenen Prozentwert eintragen.</p>
              <label class="switch-row">
                <span class="switch-text"><b>Mit Gürtel / Kette (+1 kg)</b><small>Rechnet zusätzlich 1 kg für Dip-Gürtel &amp; Kette ein.</small></span>
                <input type="checkbox" class="switch" name="bwBelt" ${belt ? raw('checked') : ''}>
              </label>
              <div class="bw-preview num" data-bw-preview></div>
            </div>
          </div>`;
      },
      read(form, values) {
        values.bodyweight = Boolean(form.elements.bodyweight && form.elements.bodyweight.checked);
        values.bwPct = String((form.elements.bwPct && form.elements.bwPct.value) || '').trim();
        values.bwClothingKg = String((form.elements.bwClothingKg && form.elements.bwClothingKg.value) || '').trim();
        values.bwBelt = Boolean(form.elements.bwBelt && form.elements.bwBelt.checked);
      }
    },
    validate(values) {
      if (!values.bodyweight) return null;
      const pct = parseNum(values.bwPct);
      if (pct === null || pct < 1 || pct > 200) return 'Anteil vom Körpergewicht: bitte eine Zahl zwischen 1 und 200 % eintragen.';
      const cloth = parseNum(values.bwClothingKg);
      if (cloth === null || cloth < 0 || cloth > 20) return 'Kleidung: bitte einen Wert zwischen 0 und 20 kg eintragen.';
      return null;
    },
    mount(form) {
      const bwCheck = form.elements.bodyweight;
      const sub = form.querySelector('[data-bw-subfields]');
      const pctIn = form.elements.bwPct;
      const clothIn = form.elements.bwClothingKg;
      const beltIn = form.elements.bwBelt;
      const prevEl = form.querySelector('[data-bw-preview]');
      const kgRadio = hasUnit ? form.querySelector('input[name="unit"][value="kg"]') : null;
      const pinRadio = hasUnit ? form.querySelector('input[name="unit"][value="pin"]') : null;
      const updatePreview = () => {
        const isOn = Boolean(bwCheck && bwCheck.checked);
        if (sub) sub.hidden = !isOn;
        if (!isOn || !prevEl) return;
        const bodyKg = weightOn(Nutri.weights, todayIso());
        if (bodyKg === null) {
          prevEl.textContent = 'Noch kein Körpergewicht unter Statistik › Körper eingetragen – Basis wird automatisch berechnet, sobald ein Gewicht vorhanden ist.';
          return;
        }
        const rawPct = parseNum(pctIn && pctIn.value);
        const rawCloth = parseNum(clothIn && clothIn.value);
        const pct = rawPct !== null && Number.isFinite(rawPct) && rawPct > 0 ? Math.round(clamp(rawPct, 1, 200) * 10) / 10 : DEFAULT_BW_PCT;
        const clothingKg = rawCloth !== null && Number.isFinite(rawCloth) && rawCloth >= 0 ? Math.round(clamp(rawCloth, 0, 20) * 100) / 100 : DEFAULT_BW_CLOTHING_KG;
        const withBelt = Boolean(beltIn && beltIn.checked);
        const res = calcBodyweightBase(bodyKg, { enabled: true, pct, clothingKg, belt: withBelt });
        patch(prevEl, res.pct === 100
          ? html`Aktuelle Basis: <b>${fmtNum(res.baseKg, 1)} kg</b> (${fmtNum(res.bodyKg, 1)} kg + ${fmtNum(res.clothingKg, 2)} kg Kleidung${res.belt ? ' + 1 kg Gürtel' : ''})`
          : html`Aktuelle Basis: <b>${fmtNum(res.baseKg, 1)} kg</b> (${fmtNum(res.pct, 1)} % von ${fmtNum(res.rawTotalKg, 1)} kg · ${fmtNum(res.bodyKg, 1)} + ${fmtNum(res.gearKg, 2)} kg)`);
      };
      if (bwCheck) {
        bwCheck.addEventListener('change', () => {
          if (bwCheck.checked && kgRadio && !kgRadio.checked) kgRadio.checked = true;
          updatePreview();
        });
      }
      if (pinRadio && kgRadio) {
        for (const r of [kgRadio, pinRadio]) {
          r.addEventListener('change', () => {
            if (pinRadio.checked && bwCheck && bwCheck.checked) bwCheck.checked = false;
            updatePreview();
          });
        }
      }
      for (const el of [pctIn, clothIn]) if (el) el.addEventListener('input', updatePreview);
      if (beltIn) beltIn.addEventListener('change', updatePreview);
      updatePreview();
    }
  };
}

function secondaryCatFormBlock(initialCats = [], initialPrimary = 'Brust') {
  const selected = new Set(normSecondaryCategories(initialCats, initialPrimary));
  return {
    field: {
      name: 'secondaryCategories',
      type: 'custom',
      render() {
        return html`
          <div class="field">
            <span class="field-label">Sekundäre Muskelgruppen (0,5×)</span>
            <div class="sec-chips" role="group" aria-label="Sekundäre Muskelgruppen">
              ${TARGET_CATEGORIES.map((c) => {
                const isPrim = c.id === initialPrimary;
                const checked = !isPrim && selected.has(c.id);
                return html`
                  <label class="sec-chip">
                    <input type="checkbox" name="secondaryCategories" value="${c.id}" ${checked ? raw('checked') : ''} ${isPrim ? raw('disabled') : ''}>
                    <span>${c.name}</span>
                  </label>`;
              })}
            </div>
            <p class="field-hint">Optional · zählt mit 0,5 Arbeitssätzen pro Satz für Volumen &amp; Heatmap.</p>
          </div>`;
      },
      read(form, values) {
        values.secondaryCategories = [...form.querySelectorAll('input[name="secondaryCategories"]:checked:not(:disabled)')].map((el) => el.value);
      }
    },
    mount(form) {
      const catSel = form.elements.category;
      const syncPrimary = () => {
        const prim = catSel ? catSel.value : initialPrimary;
        for (const cb of form.querySelectorAll('input[name="secondaryCategories"]')) {
          if (cb.value === prim) { cb.checked = false; cb.disabled = true; }
          else cb.disabled = false;
        }
      };
      if (catSel) catSel.addEventListener('change', syncPrimary);
      syncPrimary();
    }
  };
}

export async function openCreateExercise() {
  const sec = secondaryCatFormBlock([], 'Brust');
  const bw = bwFormBlock({ enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false }, { hasUnit: true });
  const values = await formSheet({
    title: 'Neue Übung',
    submitLabel: 'Übung anlegen',
    fields: [
      { name: 'name', label: 'Name der Übung', placeholder: 'z. B. Schrägbankdrücken', required: true, autofocus: true },
      { name: 'category', label: 'Muskelgruppe', type: 'select', options: CATEGORY_OPTIONS, value: 'Brust' },
      sec.field,
      { name: 'machineName', label: 'Erstes Gerät', value: 'Standard-Gerät', hint: 'Weitere Geräte kannst du später ergänzen.' },
      { name: 'unit', label: 'Einheit', type: 'choice', options: UNIT_OPTIONS, value: 'kg' },
      bw.field
    ],
    validate: bw.validate,
    onMount(form) { sec.mount(form); bw.mount(form); }
  });
  if (!values) return null;
  const ex = createExercise(values);
  toast(`„${ex.name}“ angelegt`, { type: 'success' });
  renderView();
  return ex;
}

export async function openEditExercise(exerciseId) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return;
  const primary = ex.category || inferCategory(ex.name);
  const sec = secondaryCatFormBlock(ex.secondaryCategories || [], primary);
  const bw = bwFormBlock(readBwFields(ex) || { enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false }, { hasUnit: false });
  const values = await formSheet({
    title: 'Übung bearbeiten',
    submitLabel: 'Speichern',
    fields: [
      { name: 'name', label: 'Name der Übung', value: ex.name, required: true },
      { name: 'category', label: 'Muskelgruppe', type: 'select', options: CATEGORY_OPTIONS, value: primary },
      sec.field,
      bw.field
    ],
    validate: bw.validate,
    onMount(form) { sec.mount(form); bw.mount(form); }
  });
  if (!values) return false;
  updateExercise(exerciseId, values);
  toast('Übung aktualisiert', { type: 'success' });
  renderView();
  return true;
}

export async function confirmDeleteExercise(exerciseId) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return false;
  const machines = Idx.machinesOf(exerciseId).length;
  const refs = countHistoryRefs((e) => e.exerciseId === exerciseId);
  const inPlan = S.splits.filter((sp) => sp.items.some((it) => it.exerciseId === exerciseId)).length;
  const ok = await confirmDialog({
    title: `„${ex.name}“ löschen?`,
    iconName: 'trash',
    danger: true,
    message: 'Die Übung wird aus der Übungsliste und aus dem Trainingsplan entfernt. Bereits gespeicherte Einheiten bleiben im Verlauf erhalten.',
    details: html`
      <ul class="confirm-list">
        <li><span>Geräte, die mitgelöscht werden</span><b>${machines}</b></li>
        <li><span>Trainingstage im Plan</span><b>${inPlan}</b></li>
        <li><span>Einheiten im Verlauf (bleiben)</span><b>${refs}</b></li>
      </ul>`,
    confirmLabel: 'Übung löschen'
  });
  if (!ok) return false;
  deleteExercise(exerciseId);
  toast('Übung gelöscht');
  renderView();
  return true;
}

/* ---------- Gerät anlegen / bearbeiten ---------------------------------------- */
export async function openCreateMachine(exerciseId) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return null;
  const bw = bwFormBlock(resolveBwConfig(ex, null), { hasUnit: true });
  const values = await formSheet({
    title: 'Neues Gerät',
    subtitle: ex.name,
    submitLabel: 'Gerät anlegen',
    fields: [
      { name: 'name', label: 'Name des Geräts', placeholder: 'z. B. Gym80 Brustpresse', required: true, autofocus: true },
      { name: 'unit', label: 'Einheit', type: 'choice', options: UNIT_OPTIONS, value: 'kg' },
      bw.field,
      { name: 'setupNote', label: 'Einstellung (optional)', placeholder: 'z. B. Sitz 4, Rückenpolster 2', maxlength: 120 }
    ],
    validate: bw.validate,
    onMount: bw.mount
  });
  if (!values) return null;
  const mach = createMachine(exerciseId, values);
  toast('Gerät angelegt', { type: 'success' });
  renderView();
  return mach;
}

/**
 * Gerät bearbeiten: Name, Einheit, Einstellung. Ersetzt den bisherigen
 * Ein-Tipp-Umschalter kg↔Pin, der unbemerkt den gesamten Verlauf umdeutete.
 */
export async function openEditMachine(machineId, { focusNote = false, allowDelete = false } = {}) {
  const m = Idx.mach(machineId);
  if (!m) return;
  const ex = Idx.ex(m.exerciseId);
  const refs = countHistoryRefs((e) => e.machineId === machineId);
  const bw = bwFormBlock(resolveBwConfig(ex, m), { hasUnit: true });
  const values = await formSheet({
    title: 'Gerät bearbeiten',
    subtitle: exerciseName(m.exerciseId),
    submitLabel: 'Speichern',
    fields: [
      { name: 'name', label: 'Name des Geräts', value: m.name, required: true },
      { name: 'setupNote', label: 'Einstellung', value: m.setupNote || '', placeholder: 'z. B. Sitz 4, Griff eng', maxlength: 120, autofocus: focusNote ? 'select' : false,
        hint: 'Wird im Training bei diesem Gerät angezeigt.' },
      { name: 'unit', label: 'Einheit', type: 'choice', options: UNIT_OPTIONS, value: m.unit === 'pin' ? 'pin' : 'kg',
        hint: refs ? `Gilt auch für ${plural(refs, 'gespeicherte Einheit', 'gespeicherte Einheiten')} an diesem Gerät – die Zahlen selbst bleiben unverändert.` : '' },
      bw.field
    ],
    validate: bw.validate,
    onMount: bw.mount,
    extra: allowDelete ? html`
      <button type="button" class="btn btn--ghost btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')} Gerät löschen</button>` : null
  });
  if (!values) return false;
  if (values.__extra === 'delete') { await confirmDeleteMachine(machineId); return false; }

  updateMachine(machineId, values);
  toast('Gerät gespeichert', { type: 'success' });
  renderView();
  return true;
}

async function confirmDeleteMachine(machineId) {
  const m = Idx.mach(machineId);
  if (!m) return false;
  const siblings = Idx.machinesOf(m.exerciseId).length;
  const refs = countHistoryRefs((e) => e.machineId === machineId);
  const ok = await confirmDialog({
    title: `„${m.name}“ löschen?`,
    iconName: 'trash',
    danger: true,
    message: [
      refs ? `${plural(refs, 'gespeicherte Einheit bleibt', 'gespeicherte Einheiten bleiben')} im Verlauf erhalten.` : 'Zu diesem Gerät gibt es noch keine gespeicherten Einheiten.',
      siblings === 1 ? 'Da jede Übung ein Gerät braucht, wird automatisch ein „Standard-Gerät“ angelegt.' : ''
    ].filter(Boolean).join(' '),
    confirmLabel: 'Gerät löschen'
  });
  if (!ok) return false;
  deleteMachine(machineId);
  toast('Gerät gelöscht');
  renderView();
  return true;
}
