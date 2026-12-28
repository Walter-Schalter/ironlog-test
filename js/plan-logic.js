/* Fachlogik Übungen, Geräte und Trainingsplan. */

import { CATEGORY_IDS } from './constants.js';
import { addDays, clamp, mondayOf, todayIso, uid, weekdayOf } from './utils.js';
import { Storage } from './storage.js';
import {
  DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, readBwFields, splitWeekdays, splitParts, joinSplitName, isWorkingSet, isWorkoutSession, planCalendar
} from './workout-math.js';
import {
  splitById, insertIndexForNewSplit, exerciseName, machineName, unitOf, ensureMachine, buildSetRows, newDraftEntry,
  buildDraftForSplit, openDay, splitForDate, entryBwState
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

/** Rechnet diese Zeile mit Körpergewicht? Die Antwort am Eintrag festhalten, damit spätere Änderungen sie nicht umdeuten. */
function pinBodyweight(e, date) {
  if (e.bwLegacyRaw || e.bwBaseSnapshot) return;
  const bw = entryBwState(e, date);
  if (bw.hasBodyKg) e.bwBaseSnapshot = bw.baseKg; else e.bwLegacyRaw = true;
}
/** Vor dem Ändern von Körpergewicht: Gespeicherte Sätze der gerade geöffneten alten Einheit behalten ihre Bedeutung. */
function pinOpenSession(match) {
  const d = S.draft;
  const sess = d && d.editingSessionId ? S.sessions.find((x) => x.id === d.editingSessionId) : null;
  if (!sess) return;
  for (const e of d.entries) if (match(e) && sess.entries.some((x) => x.exerciseId === e.exerciseId && x.machineId === e.machineId)) pinBodyweight(e, d.date);
}

export function updateExercise(exerciseId, { name, category, bodyweight, bwPct, bwClothingKg, bwBelt, secondaryCategories }) {
  const ex = Idx.ex(exerciseId);
  if (!ex) return;
  const cat = CATEGORY_IDS.includes(category) ? category : 'Sonstiges';
  if (typeof bodyweight === 'boolean') pinOpenSession((e) => e.exerciseId === exerciseId);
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
  const stampSnapshot = (e, date) => {
    pinBodyweight(e, date);                                                   // Körpergewicht zählt weiter mit
    const m = machById.get(e.machineId);
    e.labelOverride = ex.name;
    e.exerciseName = ex.name;
    e.category = ex.category;                                                 // Sätze zählen weiter für ihren Muskel
    e.secondaryCategories = [...(ex.secondaryCategories || [])];
    if (m) { e.machineName = m.name; e.unit = m.unit === 'pin' ? 'pin' : 'kg'; }
  };
  for (const d of new Set([S.draft, ...Object.values(S.drafts)])) {
    if (!d) continue;
    if (d.editingSessionId) {
      // Bearbeitung einer gespeicherten Einheit: nichts entfernen, aber Name/Gerät/Einheit festhalten –
      // sonst würde ein in dieser Bearbeitung hinzugefügter Eintrag als „Gelöschtes Gerät · kg“ gespeichert.
      for (const e of d.entries) if (e.exerciseId === exerciseId) stampSnapshot(e, d.date);
      continue;
    }
    d.entries = d.entries.filter((e) => {
      if (e.exerciseId !== exerciseId) return true;
      if (!d.touched && !entryHasInput(e)) return false;
      stampSnapshot(e, d.date);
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
  pinOpenSession((e) => e.machineId === machineId);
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
  // Eingetragene Sätze gehören zu diesem Gerät: Einheit und Körpergewicht festhalten, solange es das Gerät noch gibt
  const drafts = [...new Set([S.draft, ...Object.values(S.drafts)])].filter(Boolean);
  const withInput = drafts.flatMap((d) => d.entries.filter((e) => e.machineId === machineId && (d.editingSessionId || entryHasInput(e))).map((e) => ({ e, d, base: entryBwState(e, d.date).baseKg })));
  S.machines = S.machines.filter((m) => m.id !== machineId);
  Idx.touch();
  const writes = [Storage.deleteOne('machines', machineId), Storage.putMany('sessions', changedSessions)];

  let remaining = Idx.machinesOf(exId);
  let fallback = null;
  if (!remaining.length) {
    fallback = { id: uid('m'), exerciseId: exId, name: 'Standard-Gerät', setupNote: '', unit: 'kg' };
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

  for (const d of drafts) {
    for (const entry of d.entries) {
      if (entry.machineId !== machineId) continue;
      const had = withInput.find((x) => x.e === entry);
      if (!had) {
        entry.machineId = replacementId;
        entry.sets = buildSetRows(entry.exerciseId, replacementId, entry.targetSets, d.date);
        continue;
      }
      // Nur auf das neu angelegte Ersatzgerät ziehen Eingaben um, und nur wenn sie dort dasselbe bedeuten. Sonst würde
      // aus „Pin 7“ „7 kg“ oder der Satz zählte für ein Gerät, an dem er nie gemacht wurde.
      if (!d.editingSessionId && fallback && machine.unit !== 'pin' && entryBwState({ ...entry, machineId: replacementId }, d.date).baseKg === had.base) {
        entry.machineId = replacementId;
        continue;
      }
      entry.machineName = machine.name;
      entry.unit = machine.unit === 'pin' ? 'pin' : 'kg';
      if (!entry.bwBaseSnapshot && !entry.bwLegacyRaw) { if (had.base) entry.bwBaseSnapshot = had.base; else entry.bwLegacyRaw = true; }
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
 * Wochentage eines Tages ändern, ohne Vergangenes umzuschreiben. Gespeichert wird wochenweise: Frühere Wochen behalten den
 * alten Plan (past bis Montag), ab nächsten Montag gilt der neue (daySince). Die laufende Woche steht als feste Liste von
 * Tagen dazwischen (past von Montag bis Montag): Gemachtes bleibt an seinem Tag. Offenes zieht auf den neuen Tag um, wenn er
 * diese Woche noch kommt und frei ist, sonst bleibt es, wo es war. stolen: Ein anderes Training übernimmt den Tag.
 */
function moveDays(sp, list, wasRest, stolen = false) {
  const old = wasRest ? [] : splitParts(sp).days;
  const want = sp.isRest ? [] : list;
  if (wasRest === Boolean(sp.isRest) && old.join() === want.join()) return;
  const today = todayIso();
  const monday = mondayOf(today);
  const next = addDays(monday, 7);
  const now = weekdayOf(today);
  const dateOf = (d) => addDays(monday, d - 1);
  const undo = sp.planUndo && sp.planUndo.date === today ? sp.planUndo
    : { date: today, days: old, rest: wasRest, past: (sp.past || []).filter((p) => !p.id), since: { ...sp.daySince } };
  const inherited = (sp.past || []).filter((p) => p.id);                      // aufbewahrt für gelöschte Tage
  const cal = planCalendar({ splits: S.splits.concat(S.splits.includes(sp) ? [] : [sp]).map((x) => (x === sp ? { ...sp, isRest: wasRest } : x)), sessions: S.sessions, today });
  const owner = (d) => { const x = cal.plannedOn(dateOf(d)); return x ? x.id : null; };
  const save = (past, since) => {
    if (Object.keys(since).length) sp.daySince = since; else delete sp.daySince;
    if (past.length + inherited.length) sp.past = [...past, ...inherited]; else delete sp.past;
  };
  const trained = (iso) => S.sessions.some((s) => s.date === iso && s.splitId === sp.id && isWorkoutSession(s));
  // Am selben Tag wieder zurück: alles wie vorher, außer der Tag ist inzwischen anders belegt oder heute wurde schon trainiert
  if (!trained(today) && undo.rest === Boolean(sp.isRest) && undo.days.join() === want.join() && !stolen && want.every((d) => [null, sp.id].includes(owner(d)))) {
    save(undo.past, undo.since); delete sp.planUndo; delete sp.planLost;
    return;
  }

  // 1. Die laufende Woche: was steht fest, was ist noch offen?
  const week = [1, 2, 3, 4, 5, 6, 7];
  const mine = week.filter((d) => owner(d) === sp.id).map((d) => ({ d, kind: cal.slot(dateOf(d)).kind }));
  const done = mine.filter((x) => x.kind === 'done' || x.kind === 'madeup').map((x) => x.d);
  const gone = mine.filter((x) => !done.includes(x.d) && (x.d < now || (x.d === now && (x.kind === 'skip' || x.kind === 'sick')))).map((x) => x.d);
  const open = mine.map((x) => x.d).filter((d) => !done.includes(d) && !gone.includes(d));
  // Eine Einheit dieses Trainings, die schon für die Vorwoche zählt, darf nicht doppelt gelten
  const spent = new Set(week.map((d) => cal.slot(addDays(monday, d - 8))).filter((x) => x && x.kind === 'madeup' && x.split.id === sp.id).map((x) => x.by));
  // Ohne festen Tag und diese Woche schon gemacht: Die Einheit bekommt ihren Tag, damit sie weiter als dieses Training zählt
  const loose = !mine.length && cal.looseIn(monday).some((x) => x.id === sp.id);
  const did = loose ? week.filter((d) => !spent.has(dateOf(d)) && trained(dateOf(d))) : [];
  const own = did.length === 1 ? did.find((d) => owner(d) === null) : 0;
  if (own) { mine.push({ d: own, kind: 'done' }); done.push(own); }
  const floating = did.length > 0 && !own;                                    // an dem Tag war etwas anderes geplant
  const lost = sp.planLost && sp.planLost.monday === monday ? sp.planLost.days : [];
  const after = [...spent].sort().pop() || '';                                // ein Plan-Tag davor nähme sie der Vorwoche weg
  const free = (d) => [null, sp.id].includes(owner(d)) && dateOf(d) > after && !done.includes(d) && !gone.includes(d);
  const kept = want.filter((d) => open.includes(d));
  const fresh = want.filter((d) => d >= now && !kept.includes(d) && free(d));
  const room = Math.max(0, want.length - done.length - kept.length);
  const added = room && !floating ? fresh.slice(-room) : [];                  // schon Gemachtes braucht keinen neuen Tag mehr
  // So viele Trainings sollen es bleiben (ohne festen Tag zählt als eins). Verlorene Tage füllen nur auf, was der neue Plan verlangt
  const oldN = wasRest ? 0 : Math.max(1, old.length);
  const newN = sp.isRest ? 0 : Math.max(1, want.length);
  const less = Math.max(0, oldN - newN);
  const goal = floating ? 0 : Math.max(mine.length - less, Math.min(mine.length + lost.length - less, newN));
  const extra = Math.max(0, newN - oldN - lost.length);
  const back = Math.max(0, goal - Math.max(0, mine.length - less));           // davon verlorene, die wiederkommen
  const replaced = Math.max(0, added.length - (open.length - kept.length) - back - extra);
  const missed = gone.slice(0, Math.max(0, gone.length - replaced));
  const days = [...done, ...kept, ...added, ...missed];
  if (want.length) {
    // Ein Tag, der schon vorbei ist, wird aus einem Training ohne festen Tag kein verpasstes
    const late = loose && !lost.length ? [] : want.filter((d) => d < now);
    for (const d of [...open, ...lost, ...late]) if (days.length < goal && !days.includes(d) && free(d)) days.push(d);
  }
  if (stolen) sp.planLost = { monday, days: [...lost, ...open.filter((d) => !days.includes(d))] }; else delete sp.planLost;

  // 2. Aufschreiben: frühere Wochen · diese Woche · ab nächster Woche
  // Zählte der alte Plan schon? Auch ein nie gemachter Tag war in früheren Wochen offen und bleibt es
  const used = S.sessions.some((s) => s.splitId === sp.id || (sp.items.length > 0 && s.date < monday && isWorkoutSession(s)));
  const past = [];
  const since = {};
  const keep = (p) => { const until = p.until < monday ? p.until : monday; if (!(p.from >= until)) past.push({ ...p, until }); };
  (sp.past || []).filter((p) => !p.id).forEach(keep);
  const from = sp.daySince || {};
  for (const d of new Set([...old, ...want])) {
    const stays = old.includes(d) && want.includes(d) && days.includes(d);
    if (stays) { if (from[d]) since[d] = from[d]; if (!(from[d] > monday)) continue; }
    else if (want.includes(d)) since[d] = next;
    if (old.includes(d) && used && !stays) keep({ d, ...(from[d] ? { from: from[d] } : {}), until: monday });
  }
  for (const d of days) if (!(old.includes(d) && want.includes(d)) || from[d] > monday) past.push({ d, from: monday, until: next });
  // 0 steht für „ohne festen Tag“: seit wann, und für frühere Wochen bis wann
  if (!sp.isRest && !want.length) { if (old.length || wasRest) since[0] = monday; else if (from[0]) since[0] = from[0]; }
  if (!wasRest && !old.length && used && (sp.isRest || want.length)) keep({ d: 0, ...(from[0] ? { from: from[0] } : {}), until: monday });
  if (loose && (floating || want.length) && !days.length) past.push({ d: 0, from: monday, until: next });
  save(past, since);
  sp.planUndo = undo;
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
    moveDays(sp, list, sp === split ? wasRest : Boolean(sp.isRest), sp !== split);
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
  if (!d || d.editingSessionId) return;
  if (d.splitId !== split.id) {
    // Ein leerer Tag zählt noch nicht als geplant. Mit der ersten Übung gilt er für heute: „Pause“ macht ihm Platz
    if (d.touched || d.free || d.entries.length) return;
    const planned = splitForDate(d.date);
    if (planned && planned.id === split.id) { openDay(d.date); Persist.draftNow(); }
    return;
  }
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
