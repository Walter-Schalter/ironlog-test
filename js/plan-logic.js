/* Fachlogik Übungen, Geräte und Trainingsplan. */

import { CATEGORY_IDS } from './constants.js';
import { addDays, clamp, mondayOf, todayIso, uid } from './utils.js';
import { Storage } from './storage.js';
import {
  DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, readBwFields, splitWeekdays, splitParts, joinSplitName, isWorkingSet, planCalendar
} from './workout-math.js';
import {
  splitById, insertIndexForNewSplit, exerciseName, machineName, unitOf, ensureMachine, buildSetRows, newDraftEntry,
  buildDraftForSplit, openDay
} from './training-logic.js';
import { S, Idx, normalizeSplitOrder, normSecondaryCategories, entryHasInput, Persist } from './state.js';

/* ---------- Übungen, Geräte, Plan ------------------------------------------- */
/** Schreibt Namen/Einheit in alle Verlaufseinträge, die gleich ihren Bezug verlieren. */
function snapshotHistoryRefs(match) {
  const changed = [];
  for (const sess of S.sessions) {
    let hit = false;
    for (const e of sess.entries) {
      if (!match(e)) continue;
      e.exerciseName = exerciseName(e.exerciseId, e);
      e.machineName = machineName(e.machineId, e);
      e.unit = unitOf(e.machineId, e);
      const ex = Idx.ex(e.exerciseId);          // Muskeln mitschreiben: Vergangene Wochen bleiben auch ohne die Übung gleich
      if (ex && ex.category) { e.category = ex.category; e.secondaryCategories = [...(ex.secondaryCategories || [])]; }
      hit = true;
    }
    if (hit) changed.push(sess);
  }
  return changed;
}

export const countHistoryRefs = (match) =>
  S.sessions.reduce((n, sess) => n + (sess.entries.some(match) ? 1 : 0), 0);

function applyBwToExercise(ex, { bodyweight, bwPct, bwClothingKg, bwBelt }) {
  const next = readBwFields({ bodyweight: Boolean(bodyweight), bwPct, bwClothingKg, bwBelt });
  delete ex.bodyweight; delete ex.bwPct; delete ex.bwClothingKg; delete ex.bwBelt;
  if (next && next.enabled) {
    ex.bodyweight = true;
    ex.bwPct = next.pct;
    ex.bwClothingKg = next.clothingKg;
    ex.bwBelt = next.belt;
  }
}

function applyBwToMachine(m, { bodyweight, bwPct, bwClothingKg, bwBelt }) {
  delete m.bodyweight; delete m.bwPct; delete m.bwClothingKg; delete m.bwBelt;
  if (m.unit === 'pin') return;
  const next = readBwFields({ bodyweight: Boolean(bodyweight), bwPct, bwClothingKg, bwBelt });
  const exCfg = readBwFields(Idx.ex(m.exerciseId)) || { enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false };
  const sameAsEx = next.enabled === exCfg.enabled
    && (!next.enabled || (next.pct === exCfg.pct && next.clothingKg === exCfg.clothingKg && next.belt === exCfg.belt));
  if (sameAsEx) return;
  if (!next.enabled) {
    m.bodyweight = false;
    return;
  }
  m.bodyweight = true;
  m.bwPct = next.pct;
  m.bwClothingKg = next.clothingKg;
  m.bwBelt = next.belt;
}

export function createExercise({ name, category, machineName: mName, unit, bodyweight, bwPct, bwClothingKg, bwBelt, secondaryCategories }) {
  const cat = CATEGORY_IDS.includes(category) ? category : 'Sonstiges';
  const ex = { id: uid('ex'), name: name.trim(), category: cat };
  const sec = normSecondaryCategories(secondaryCategories, cat);
  if (sec.length) ex.secondaryCategories = sec;
  const machUnit = unit === 'pin' ? 'pin' : 'kg';
  if (machUnit !== 'pin' && bodyweight) {
    applyBwToExercise(ex, { bodyweight: true, bwPct, bwClothingKg, bwBelt });
  }
  const mach = { id: uid('m'), exerciseId: ex.id, name: (mName || '').trim() || 'Standard-Gerät', setupNote: '', unit: machUnit };
  S.exercises.push(ex);
  S.machines.push(mach);
  Idx.touch();
  Storage.bg(Promise.all([Storage.putOne('exercises', ex), Storage.putOne('machines', mach)]));
  return ex;
}

export function updateExercise(exerciseId, { name, category, bodyweight, bwPct, bwClothingKg, bwBelt, secondaryCategories }) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return;
  const cat = CATEGORY_IDS.includes(category) ? category : 'Sonstiges';
  ex.name = name.trim();
  ex.category = cat;
  const sec = normSecondaryCategories(Array.isArray(secondaryCategories) ? secondaryCategories : ex.secondaryCategories, cat);
  if (sec.length) ex.secondaryCategories = sec;
  else delete ex.secondaryCategories;
  if (typeof bodyweight === 'boolean') {
    applyBwToExercise(ex, { bodyweight, bwPct, bwClothingKg, bwBelt });
  }
  // Kopien des Namens in Plan und Entwürfen mitziehen (alte Version zeigte dort den alten Namen weiter)
  const touchedSplits = [];
  for (const sp of S.splits) {
    let hit = false;
    for (const it of sp.items) if (it.exerciseId === exerciseId) { it.labelOverride = ex.name; hit = true; }
    if (hit) touchedSplits.push(sp);
  }
  for (const d of [S.draft, ...Object.values(S.drafts)]) {
    if (!d) continue;
    for (const e of d.entries) if (e.exerciseId === exerciseId) e.labelOverride = ex.name;
  }
  Idx.touch();
  Storage.bg(Promise.all([
    Storage.putOne('exercises', ex),
    touchedSplits.length ? Storage.putMany('splits', touchedSplits) : null,
    Persist.draftNow()
  ]));
}

export function deleteExercise(exerciseId) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return;
  const changedSessions = snapshotHistoryRefs((e) => e.exerciseId === exerciseId);
  const machineIds = S.machines.filter((m) => m.exerciseId === exerciseId).map((m) => m.id);
  const touchedSplits = [];
  for (const sp of S.splits) {
    const before = sp.items.length;
    sp.items = sp.items.filter((it) => it.exerciseId !== exerciseId);
    if (sp.items.length !== before) touchedSplits.push(sp);
  }
  // Angefangene Trainings: Zeilen OHNE Eingaben verschwinden mit der Übung; bereits eingetragene Sätze bleiben
  // stehen (mit Name und Einheit als Momentaufnahme) und werden beim Abschließen ganz normal gespeichert.
  const machById = new Map(S.machines.map((m) => [m.id, m]));
  const stampSnapshot = (e) => {
    const m = machById.get(e.machineId);
    e.labelOverride = ex.name;
    e.exerciseName = ex.name;
    if (m) { e.machineName = m.name; e.unit = m.unit === 'pin' ? 'pin' : 'kg'; }
  };
  for (const d of new Set([S.draft, ...Object.values(S.drafts)])) {
    if (!d) continue;
    if (d.editingSessionId) {
      // Bearbeitung einer gespeicherten Einheit: nichts entfernen, aber Name/Gerät/Einheit festhalten –
      // sonst würde ein in dieser Bearbeitung hinzugefügter Eintrag als „Gelöschtes Gerät · kg“ gespeichert.
      for (const e of d.entries) if (e.exerciseId === exerciseId) stampSnapshot(e);
      continue;
    }
    d.entries = d.entries.filter((e) => {
      if (e.exerciseId !== exerciseId) return true;
      if (!d.touched && !entryHasInput(e)) return false;
      stampSnapshot(e);
      return true;
    });
  }
  S.exercises = S.exercises.filter((e) => e.id !== exerciseId);
  S.machines = S.machines.filter((m) => m.exerciseId !== exerciseId);
  Idx.touch();
  Storage.bg(Promise.all([
    Storage.deleteOne('exercises', exerciseId),
    Storage.deleteMany('machines', machineIds),
    Storage.putMany('splits', touchedSplits),
    Storage.putMany('sessions', changedSessions),
    Persist.draftNow()
  ]));
}

export function createMachine(exerciseId, { name, unit, setupNote, bodyweight, bwPct, bwClothingKg, bwBelt }) {
  const mach = { id: uid('m'), exerciseId, name: name.trim(), setupNote: (setupNote || '').trim(), unit: unit === 'pin' ? 'pin' : 'kg' };
  if (typeof bodyweight === 'boolean' && mach.unit !== 'pin') {
    applyBwToMachine(mach, { bodyweight, bwPct, bwClothingKg, bwBelt });
  }
  S.machines.push(mach);
  Idx.touch();
  Storage.bg(Storage.putOne('machines', mach));
  return mach;
}

export function updateMachine(machineId, { name, unit, setupNote, bodyweight, bwPct, bwClothingKg, bwBelt }) {
  const m = Idx.mach(machineId);
  if (!m) return;
  if (typeof name === 'string' && name.trim()) m.name = name.trim();
  if (unit === 'kg' || unit === 'pin') m.unit = unit;
  if (typeof setupNote === 'string') m.setupNote = setupNote.trim();
  if (m.unit === 'pin') {
    delete m.bodyweight; delete m.bwPct; delete m.bwClothingKg; delete m.bwBelt;
  } else if (typeof bodyweight === 'boolean') {
    applyBwToMachine(m, { bodyweight, bwPct, bwClothingKg, bwBelt });
  }
  Idx.touch();
  Storage.bg(Storage.putOne('machines', m));
}

export function deleteMachine(machineId) {
  const machine = Idx.mach(machineId);
  if (!machine) return;
  const exId = machine.exerciseId;
  const changedSessions = snapshotHistoryRefs((e) => e.machineId === machineId);
  S.machines = S.machines.filter((m) => m.id !== machineId);
  Idx.touch();
  const writes = [Storage.deleteOne('machines', machineId), Storage.putMany('sessions', changedSessions)];

  let remaining = Idx.machinesOf(exId);
  if (!remaining.length) {
    const fallback = { id: uid('m'), exerciseId: exId, name: 'Standard-Gerät', setupNote: '', unit: 'kg' };
    S.machines.push(fallback);
    Idx.touch();
    writes.push(Storage.putOne('machines', fallback));
    remaining = [fallback];
  }
  const replacementId = remaining[0].id;

  const touchedSplits = [];
  for (const sp of S.splits) {
    let hit = false;
    for (const it of sp.items) if (it.defaultMachineId === machineId) { it.defaultMachineId = replacementId; hit = true; }
    if (hit) touchedSplits.push(sp);
  }
  writes.push(Storage.putMany('splits', touchedSplits));

  for (const d of new Set([S.draft, ...Object.values(S.drafts)])) {
    if (!d) continue;
    for (const entry of d.entries) {
      if (entry.machineId !== machineId) continue;
      if (d.editingSessionId) {
        // Bearbeitung einer gespeicherten Einheit: Eintrag bleibt am gelöschten Gerät, mit Name und Einheit als Momentaufnahme
        entry.machineName = machine.name;
        entry.unit = machine.unit === 'pin' ? 'pin' : 'kg';
        continue;
      }
      entry.machineId = replacementId;
      if (!entryHasInput(entry)) entry.sets = buildSetRows(entry.exerciseId, replacementId, entry.targetSets, d.date);
    }
  }
  writes.push(Persist.draftNow());
  Storage.bg(Promise.all(writes));
}

export function saveSplit(split) {
  return Storage.bg(Storage.putOne('splits', split));
}
/** Reihenfolge der Trainingstage speichern: geschrieben werden nur die Tage, deren Position sich geändert hat. */
function saveSplitOrder() {
  const before = new Map(S.splits.map((sp) => [sp.id, sp.order]));
  normalizeSplitOrder();
  const changed = S.splits.filter((sp) => before.get(sp.id) !== sp.order);
  return Storage.bg(Storage.putMany('splits', changed));
}

export function createSplit({ name, isRest }) {
  const split = { id: uid('day'), order: 0, name: name.trim(), isRest: Boolean(isRest), items: [] };
  S.splits.splice(insertIndexForNewSplit(split.name), 0, split);
  saveSplitOrder();
  return split;
}

/**
 * Wochentage eines Tages ändern, ohne Vergangenes umzuschreiben: Neue gelten ab heute (daySince), weggefallene stehen in
 * past mit dem Tag, bis zu dem sie galten. In der laufenden Woche bleibt die Zahl der Trainings gleich: Gemachtes bleibt an
 * seinem Tag und der neue Tag gilt ab nächster Woche; Offenes wandert mit, wenn der neue Tag noch kommt, sonst bleibt es
 * diese Woche am alten Tag. Jede weitere Änderung derselben Woche rechnet wieder vom Plan am Wochenanfang aus (planBase).
 */
function moveDays(sp, list, wasRest, again = false) {
  const today = todayIso();
  const monday = mondayOf(today);
  const next = addDays(monday, 7);
  const dateOf = (d) => addDays(monday, d - 1);
  const before = wasRest ? [] : splitParts(sp).days;
  const want = sp.isRest ? [] : list;
  if (!again && wasRest === Boolean(sp.isRest) && before.join() === want.join()) return;
  const heirloom = (sp.past || []).filter((p) => p.id);                       // aufbewahrt für gelöschte Tage
  const base = sp.planBase && sp.planBase.monday === monday ? sp.planBase
    : { monday, days: before, rest: wasRest, since: { ...sp.daySince }, past: (sp.past || []).filter((p) => !p.id) };
  const logs = S.sessions.filter((s) => s.splitId === sp.id);
  const past = [...base.past];
  const since = {};
  for (const d of want) if (!base.days.includes(d)) since[d] = today; else if (base.since[d]) since[d] = base.since[d];

  const cal = planCalendar({
    splits: [{ ...sp, isRest: base.rest, name: joinSplitName(base.days, 'x'), daySince: base.since, past: base.past }, ...S.splits.filter((x) => x !== sp)],
    sessions: S.sessions, today
  });
  // Neue Tage gelten noch diese Woche, außer ein gemachtes anderes Training liegt dort oder das heutige gilt schon für die Vorwoche
  const forLastWeek = [1, 2, 3, 4, 5, 6, 7].some((i) => { const x = cal.slot(addDays(today, -i)); return x && x.kind === 'madeup' && x.by === today && x.split.id === sp.id; });
  const taken = (d) => (forLastWeek && dateOf(d) === today) || S.splits.some((x) => x !== sp && (x.past || []).some((p) => p.d === d && p.until > dateOf(d) && !(p.from > dateOf(d))));
  const added = want.filter((d) => !base.days.includes(d));
  const late = added.filter((d) => dateOf(d) >= today && !taken(d));
  added.filter((d) => dateOf(d) >= today && taken(d)).forEach((d) => { since[d] = next; });
  const early = added.length > late.length;
  const gone = base.days.filter((d) => !want.includes(d)).map((d) => {
    const slot = cal.slot(dateOf(d));
    return { d, date: dateOf(d), kind: slot && slot.split.id === sp.id ? slot.kind : 'none' };
  }).sort((a, b) => ['done', 'madeup', 'none'].includes(b.kind) - ['done', 'madeup', 'none'].includes(a.kind));
  for (const { d, date, kind } of gone) {
    let until = today;
    const to = late.shift();
    if (kind === 'done' || kind === 'madeup') { if (date >= today) until = addDays(date, 1); if (to) since[to] = next; }
    else if (kind === 'none') { if (to) since[to] = next; }
    else if (to) { if (date < today) until = monday; }
    else if (date >= today && early) until = next;
    else if (date === today && (kind === 'skip' || kind === 'sick')) until = next;
    if (logs.length && !(base.since[d] >= until)) past.push({ d, ...(base.since[d] ? { from: base.since[d] } : {}), until });
  }
  if (!base.rest && !base.days.length && logs.length && (sp.isRest || want.length)) past.push({ d: 0, until: today });   // war ohne festen Tag
  if (Object.keys(since).length) sp.daySince = since; else delete sp.daySince;
  if (past.length + heirloom.length) sp.past = [...past, ...heirloom]; else delete sp.past;
  if (base.rest === Boolean(sp.isRest) && base.days.join() === want.join()) delete sp.planBase; else sp.planBase = base;
}

/** Verschwindet ein Tag aus dem Plan, bewahrt ein anderer auf, wann er galt: Vergangene Wochen bleiben, wie sie waren. */
function keepPast(sp) {
  if (!sp.isRest) { sp.isRest = true; moveDays(sp, [], false); }
  const heir = S.splits.find((x) => x !== sp);
  if (heir && sp.past) heir.past = [...(heir.past || []), ...sp.past.map((p) => (p.id ? p : { ...p, id: sp.id, name: splitParts(sp).title }))];
}

/** Wochentage und Titel eines Tages setzen. Ein Wochentag gehört nur einem Trainingstag: Beim bisherigen fällt er weg. */
export function setSplitDays(split, days, title, isRest = split.isRest) {
  const cur = splitParts(split);
  const wasRest = split.isRest;
  split.isRest = isRest;
  const same = cur.title === title && cur.days.join() === days.join() && wasRest === isRest;
  const changed = [];
  const write = (sp, list, text) => {
    moveDays(sp, list, sp === split ? wasRest : sp.isRest);
    sp.name = joinSplitName(list, text);
    if (list.length) delete sp.weekdays; else sp.weekdays = [];
    changed.push(sp);
  };
  for (const other of S.splits) {
    if (other === split) continue;
    const o = splitParts(other);
    const left = o.days.filter((d) => !days.includes(d));
    if (left.length !== o.days.length) write(other, left, o.title);
  }
  // Ein Pausentag ohne Wochentag hat keinen Zweck mehr: Tage ohne Training sind von selbst Pause
  const gone = changed.filter((sp) => sp.isRest && sp !== split && sp.weekdays);
  if (gone.length) {
    S.splits = S.splits.filter((sp) => !gone.includes(sp));
    gone.forEach(keepPast);
    changed.splice(0, changed.length, ...changed.filter((sp) => !gone.includes(sp)));
    Storage.bg(Promise.all(gone.map((sp) => Storage.deleteOne('splits', sp.id))));
  }
  // Tage ohne Wochentag stehen hinter der Woche
  const loose = changed.filter((sp) => sp.weekdays);
  if (loose.length) S.splits = [...S.splits.filter((sp) => !loose.includes(sp)), ...loose];
  if (!same) write(split, days, title);
  if (cur.days.join() !== days.join() || loose.length) {
    S.splits.splice(S.splits.indexOf(split), 1);
    S.splits.splice(insertIndexForNewSplit(split.name), 0, split);
    normalizeSplitOrder();
  }
  // Behält ein Training diese Woche seinen alten Tag, rechnen schon geänderte andere neu (Tage tauschen)
  for (const other of S.splits) {
    if (other === split || !other.planBase || other.planBase.monday !== mondayOf(todayIso())) continue;
    moveDays(other, splitParts(other).days, Boolean(other.isRest), true);
  }
  // Der Name wandert in noch nicht gespeicherte Entwürfe dieser Tage mit
  for (const d of [S.draft, ...Object.values(S.drafts)]) {
    const sp = d && !d.editingSessionId && changed.find((x) => x.id === d.splitId);
    if (sp) d.splitName = sp.name;
  }
  Storage.bg(Storage.putMany('splits', S.splits));
  Persist.draftNow();
  return changed;
}

/** Geplante Arbeitssätze einer Woche je Muskelgruppe (Nebenmuskeln halb, mehrere Wochentage mehrfach, ohne festen Tag einmal). */
export function plannedMuscleSets(splits = S.splits) {
  const out = Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0]));
  for (const sp of splits) {
    if (sp.isRest) continue;
    const times = splitWeekdays(sp).size || 1;
    for (const it of sp.items) {
      const ex = Idx.ex(it.exerciseId);
      if (!ex) continue;
      const cat = ex.category || 'Sonstiges';
      out[cat] += it.targetSets * times;
      for (const sec of ex.secondaryCategories || []) if (sec !== cat && sec in out) out[sec] += it.targetSets * times * 0.5;
    }
  }
  return out;
}

/** Vorschlag für neue Übungen im Plan: so viele Arbeitssätze wie zuletzt, sonst so viele, wie im Plan üblich sind. */
export function suggestSets(exerciseId) {
  for (const sess of S.sessions.slice().sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const e = sess.entries.find((x) => x.exerciseId === exerciseId);
    const n = e ? e.sets.filter(isWorkingSet).length : 0;
    if (n) return clamp(n, 1, 12);
  }
  const count = new Map();
  for (const sp of S.splits) for (const it of sp.items) count.set(it.targetSets, (count.get(it.targetSets) || 0) + 1);
  return count.size ? [...count].sort((a, b) => b[1] - a[1])[0][0] : 3;
}

export function moveSplit(index, direction) {
  const target = index + direction;
  if (target < 0 || target >= S.splits.length) return false;
  [S.splits[index], S.splits[target]] = [S.splits[target], S.splits[index]];
  saveSplitOrder(); // Reihenfolge bleibt jetzt erhalten (vorher sortierte die App sofort zurück)
  return true;
}

export function deleteSplit(splitId) {
  if (S.splits.length <= 1) return false;
  const gone = splitById(splitId);
  S.splits = S.splits.filter((s) => s.id !== splitId);
  if (gone) keepPast(gone);
  normalizeSplitOrder();
  Storage.bg(Promise.all([Storage.deleteOne('splits', splitId), Storage.putMany('splits', S.splits)]));
  // Angefangene Trainings dieses Tages (mit Eingaben) bleiben erhalten – sie lassen sich weiter abschließen.
  // Nur eine noch leere Ansicht des gelöschten Tages wird durch den Tag laut Plan ersetzt.
  if (S.draft && !S.draft.editingSessionId && S.draft.splitId === splitId && !S.draft.touched) openDay(S.draft.date);
  Persist.draftNow();
  return true;
}

export function addSplitItem(splitId, exerciseId, targetSets) {
  const split = splitById(splitId);
  const ex = Idx.ex(exerciseId);
  if (!split || !ex) return null;
  const sets = clamp(parseInt(targetSets, 10) || 2, 1, 20);
  const item = {
    exerciseId,
    labelOverride: ex.name,
    targetSets: sets,
    targetRepRange: `${sets} WS`,
    defaultMachineId: ensureMachine(exerciseId).id
  };
  split.isRest = false;
  split.items.push(item);
  saveSplit(split);
  syncDraftWithTemplate(split, { added: item });
  return item;
}

/**
 * Planänderungen wirken auf den geöffneten Entwurf nur, solange dort noch
 * nichts eingetragen ist. Vorher löschte jede Planänderung während des
 * Trainings alle bereits eingetragenen Werte.
 */
export function syncDraftWithTemplate(split, { added = null } = {}) {
  const d = S.draft;
  if (!d || d.editingSessionId || d.splitId !== split.id) return;
  if (!d.touched) {
    S.draft = buildDraftForSplit(split.id, d.date);
  } else if (added) {
    d.isRest = false;
    d.entries.push(newDraftEntry(added.exerciseId, {
      targetSets: added.targetSets, targetRepRange: added.targetRepRange,
      preferredMachineId: added.defaultMachineId, date: d.date
    }));
  }
  Persist.draftNow();
}
