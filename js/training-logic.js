/* Fachlogik Training: Tage, Namen, Vorwerte, Entwürfe, Sätze, Abschließen, Auswertung. */

import { SET_TYPES, SKIP_KINDS, CATEGORY_IDS, TARGET_CATEGORIES, DEFAULT_VOLUME_TARGETS } from './constants.js';
import {
  pad2, todayIso, isValidIso, addDays, weekdayOf, mondayOf, isoTs, isoWeek, fmtNum, numToInput, parseNum, clamp,
  uid
} from './utils.js';
import { Storage } from './storage.js';
import {
  isRealSet, isWorkingSet, isWorkoutSession, DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, BW_BELT_KG, resolveBwConfig,
  calcBodyweightBase, calcBodyweightTotal, isBwTotalSet, effectiveReps, calcE1RM, calcSetVolume,
  capForgottenTimer as _capForgottenTimer, fmtTimer, fmtSinceSet, lastSetDoneAt, sinceSetEntry, SPLIT_SEPARATOR, shortSplitName, weekdaysInName,
  splitWeekdays, planCalendar, muscleSource
} from './workout-math.js';
import { S, Idx, sortSessions, normSet, Persist } from './state.js';
import { renderView } from './ui.js';
import { weightOn } from './body-logic.js';
import { Nutri } from './nutrition-store.js';

export const capForgottenTimer = (d = S.draft) => _capForgottenTimer(d);

/* ==========================================================================
   04 · FACHLOGIK
   Alles, was mit Training, Plan, Verlauf und Auswertung zu tun hat – ohne
   jede Zeile DOM. Die Oberfläche (ab Modul 05) ruft nur diese Funktionen auf.
   ========================================================================== */

/* ---------- Wochentage & Trainingstage -------------------------------------
   Wochentags-Erkennung (weekdaysInName, splitWeekdays) liegt in workout-math.js. */

export function splitById(id) {
  return S.splits.find((s) => s.id === id) || null;
}

/**
 * Der laut Plan vorgesehene Tag für ein Datum (auch ein Pausentag). Hat der Plan feste Wochentage, ist ein Datum ohne
 * Eintrag Pause (null). Ein Plan ganz ohne Wochentage schlägt das Training vor, das am längsten her ist.
 */
export function splitForDate(iso) {
  const wd = weekdayOf(iso);
  const was = plannedSplitOn(iso);
  if (was && !was.gone) return was;
  const split = S.splits.find((s) => splitWeekdays(s).has(wd));
  // Der neue Wochentag gilt erst später (diese Woche ist das Training schon gemacht)
  if (split && split.daySince && split.daySince[wd] > iso && split.daySince[wd] > todayIso()) return null;
  return split || (S.splits.some((s) => splitWeekdays(s).size) ? null : longestAgo(iso) || S.splits[0] || null);
}
/** Trainingstag, der vor iso am längsten nicht dran war. Noch nie gemachte zuerst, bei Gleichstand nach der Reihenfolge im Plan. */
function longestAgo(iso) {
  const last = new Map();
  for (const s of S.sessions) if (s.date < iso && isWorkoutSession(s) && s.date > (last.get(s.splitId) || '')) last.set(s.splitId, s.date);
  const at = (sp) => last.get(sp.id) || '';
  return S.splits.filter((sp) => !sp.isRest && sp.items && sp.items.length).reduce((a, sp) => (a === null || at(sp) < at(a) ? sp : a), null);
}

/** Einmal gerechnet für alle Tage; neu, sobald sich Verlauf, Plan oder Datum ändern. */
let calMemo = { key: [], cal: null };
const calendar = (today = todayIso()) => {
  Idx.ensure();
  const key = [today, S.sessions, S.sessions.length, Idx.sessByDate, JSON.stringify(S.splits.map((s) => [s.id, s.name, s.isRest, (s.items || []).length, s.weekdays, s.daySince, s.past])), ...S.splits];
  if (!calMemo.cal || key.some((v, i) => v !== calMemo.key[i])) calMemo = { key, cal: planCalendar({ splits: S.splits, sessions: S.sessions, today, sessionsOn: (iso) => Idx.sessionsOn(iso) }) };
  return calMemo.cal;
};

/** Trainingstag, der laut Plan ausdrücklich an diesem Datum liegt (ohne Rückfall) – sonst null. */
export const plannedSplitOn = (iso) => calendar().plannedOn(iso);

/**
 * Status eines Tages für Wochenleiste und Kalender (BAUPLAN 2.6):
 *   workout · skip · sick · madeup (an einem anderen Tag gemacht) · open (verpasst) · planned (heute/künftig) · rest
 * „Offen“ ist nur ein vergangener Plan-Tag ohne Eintrag, dessen Training bis zum nächsten gleichen Plan-Tag auch
 * nicht nachgeholt (oder seit dem vorigen vorgezogen) wurde. Pausentage zählen von selbst. Tage vor der ersten Einheit dieses Trainingstags zählen
 * nicht – da gab es ihn womöglich noch nicht. Rückgabe: { kind, split, log, by } (by = Datum der nachgeholten Einheit).
 */
export function dayStatus(iso, today = todayIso()) {
  const logs = Idx.sessionsOn(iso);
  const cal = calendar(today);
  const workout = logs.find(isWorkoutSession);
  const slot = cal.slot(iso);
  // Etwas anderes trainiert, und das geplante Training fiel ganz aus: Der Tag gilt als trainiert, das Training als offen
  if (workout) return { kind: 'workout', split: cal.plannedOn(iso), log: workout, missed: slot && slot.kind === 'open' ? slot.split : null };
  if (!slot) {
    const marked = logs.find((x) => x.skipKind);
    return { kind: marked ? marked.skipKind : 'rest', split: null, log: marked || logs[0] || null };
  }
  const { kind, split } = slot;
  if (kind === 'madeup') return { kind, split, by: slot.by, log: logs[0] || null };
  if (kind === 'checked') return { kind: 'rest', split, log: slot.log };   // früher von Hand als erledigt abgehakt
  if (kind === 'fresh') return { kind: 'rest', split: null, log: null };
  return { kind, split, log: slot.log };
}

const WEEKDAY_ABBREV = [
  [/montags?/gi, 'Mo'], [/dienstags?/gi, 'Di'], [/mittwochs?/gi, 'Mi'], [/donnerstags?/gi, 'Do'],
  [/freitags?/gi, 'Fr'], [/samstags?|sonnabend/gi, 'Sa'], [/sonntags?/gi, 'So']
];

/** Kurzbezeichnungen für die Auswahl-Chips – garantiert eindeutig. */
export function splitChipLabels() {
  const base = S.splits.map((s) => {
    const parts = s.name.split(SPLIT_SEPARATOR);
    return parts.length > 1 ? parts.slice(1).join(' – ').trim() || s.name : s.name;
  });
  const counts = new Map();
  base.forEach((b) => counts.set(b, (counts.get(b) || 0) + 1));
  const labels = new Map();
  S.splits.forEach((s, i) => {
    let label = base[i];
    if (counts.get(label) > 1) {
      let head = s.name.split(SPLIT_SEPARATOR)[0].trim();
      for (const [re, ab] of WEEKDAY_ABBREV) head = head.replace(re, ab);
      label = head && head !== label ? `${label} · ${head}` : s.name;
    }
    labels.set(s.id, label);
  });
  return labels;
}

/** Position für einen neuen Tag: nach dem letzten Tag mit früherem/gleichem Wochentag. */
export function insertIndexForNewSplit(name) {
  const days = Array.from(weekdaysInName(name));
  if (!days.length) return S.splits.length;
  const rank = Math.min(...days);
  let idx = S.splits.length;
  for (let i = 0; i < S.splits.length; i++) {
    const wd = Array.from(splitWeekdays(S.splits[i]));
    if (wd.length && Math.min(...wd) > rank) { idx = i; break; }
  }
  return idx;
}

/* ---------- Namen & Einheiten (mit Rückfall auf gespeicherte Momentaufnahme) */
export function exerciseName(exerciseId, entry = null) {
  const ex = Idx.ex(exerciseId);
  if (ex) return ex.name;
  return (entry && entry.exerciseName) || (entry && entry.labelOverride) || 'Gelöschte Übung';
}
export function machineName(machineId, entry = null) {
  const m = Idx.mach(machineId);
  if (m) return m.name;
  return (entry && entry.machineName) || 'Gelöschtes Gerät';
}
export function unitOf(machineId, entry = null) {
  const m = Idx.mach(machineId);
  if (m) return m.unit === 'pin' ? 'pin' : 'kg';
  return entry && entry.unit === 'pin' ? 'pin' : 'kg';
}
/** Pin-Stufen haben kein Gewicht: Die Summe gilt dann nur für die übrigen Geräte. */
export const usesPin = (sess) => sess.entries.some((e) => unitOf(e.machineId, e) === 'pin' && e.sets.some(isRealSet));
/** „82,5 kg“ bzw. „Pin 7“ */
export const fmtLoad = (weight, unit) => (unit === 'pin' ? `Pin ${fmtNum(weight)}` : `${fmtNum(weight)} kg`);

export function entryBwState(entry, date = null) {
  if (!entry || entry.bwLegacyRaw) return { enabled: false, hasBodyKg: false, baseKg: null };
  if (Number.isFinite(Number(entry.bwBaseSnapshot)) && Number(entry.bwBaseSnapshot) > 0) {
    const cfg = resolveBwConfig(Idx.ex(entry.exerciseId), Idx.mach(entry.machineId));
    return {
      enabled: true,
      hasBodyKg: true,
      baseKg: Number(entry.bwBaseSnapshot),
      bodyKg: null,
      pct: cfg.pct || DEFAULT_BW_PCT,
      clothingKg: cfg.clothingKg ?? DEFAULT_BW_CLOTHING_KG,
      belt: Boolean(cfg.belt),
      beltKg: cfg.belt ? BW_BELT_KG : 0,
      gearKg: Math.round(((cfg.clothingKg ?? DEFAULT_BW_CLOTHING_KG) + (cfg.belt ? BW_BELT_KG : 0)) * 100) / 100,
      rawTotalKg: null,
      fromSnapshot: true
    };
  }
  const cfg = resolveBwConfig(Idx.ex(entry.exerciseId), Idx.mach(entry.machineId));
  const bodyKg = weightOn(Nutri.weights, date || (S.draft && S.draft.date) || todayIso());
  return calcBodyweightBase(bodyKg, cfg);
}

export function effectiveDraftSet(set, bwBase) {
  if (!set || bwBase === null || bwBase === undefined) return set;
  const extra = parseNum(set.weight);
  // bwBase/bwExtra wie beim Speichern: die PR-Prüfung vergleicht Gesamtlast nur mit gespeicherter Gesamtlast
  return { ...set, weight: extra === null ? 0 : calcBodyweightTotal(bwBase, extra), bwBase, bwExtra: extra === null ? 0 : extra };
}

/** Kompakte Satz-Notation: „82,5 × 8 +1“ bzw. mit Zusatzgewicht bei Körpergewicht. */
export function fmtSetShort(s, bwBase = null) {
  const p = Number(s.partials) > 0 ? ` +${s.partials}` : '';
  // Sätze im laufenden Training stehen als Text mit Komma da („62,5“) – Number() ergäbe NaN und damit „–“
  const n = (v) => { const x = parseNum(v); return x === null ? NaN : x; };
  if (Number.isFinite(Number(s.bwBase)) && Number(s.bwBase) > 0 && s.bwExtra !== undefined && s.bwExtra !== null && Number.isFinite(Number(s.bwExtra))) {
    const ex = Number(s.bwExtra);
    const extraTag = !ex ? '' : ` (${ex > 0 ? '+' : '−'}${fmtNum(Math.abs(ex), 2)})`;
    return `${fmtNum(Number(s.weight))}${extraTag} × ${fmtNum(n(s.reps))}${p}`;
  }
  if (bwBase !== null && bwBase !== undefined) {
    const ex = parseNum(s.weight);
    const extra = ex === null ? 0 : ex;
    const tot = calcBodyweightTotal(bwBase, extra);
    const extraTag = extra === 0 ? '' : ` (${extra > 0 ? '+' : '−'}${fmtNum(Math.abs(extra), 2)})`;
    return `${fmtNum(tot)}${extraTag} × ${fmtNum(n(s.reps))}${p}`;
  }
  return `${fmtNum(n(s.weight))} × ${fmtNum(n(s.reps))}${p}`;
}

/* ---------- Leistungsformeln (unverändert) ---------------------------------- */
export function sessionSummary(sess) {
  let sets = 0;
  let volumeKg = 0;
  for (const e of sess.entries) {
    const unit = unitOf(e.machineId, e);
    for (const s of e.sets) {
      if (!isWorkingSet(s)) continue;
      sets++;
      if (unit === 'kg') volumeKg += calcSetVolume(s);
    }
  }
  return { exercises: sess.entries.length, sets, volumeKg: Math.round(volumeKg) };
}

/* ---------- Vorwerte --------------------------------------------------------
   „Zuletzt“ heißt: die jüngste Einheit an diesem Gerät, die NICHT nach dem
   betrachteten Datum liegt (beim Nachtragen älterer Tage also nicht die Werte von
   später). Gibt es bis zu diesem Tag noch gar keine Werte – der Tag liegt vor der
   ersten eingetragenen Einheit –, dient die zeitlich nächste spätere Einheit als
   Vorlage: so lässt sich wie in der bisherigen Version jeder Tag nachtragen. */
export function lastPerformance(exerciseId, machineId, onOrBefore = null, excludeSessionId = null) {
  let nearestLater = null;
  let nearestLaterWarmupOnly = null;
  let warmupOnlyFallback = null;
  for (const p of Idx.perfList(exerciseId, machineId)) {     // neueste zuerst
    if (excludeSessionId && p.sessionId === excludeSessionId) continue;
    const hasWork = p.sets.some(isWorkingSet);
    if (onOrBefore && p.date > onOrBefore) {
      if (hasWork) nearestLater = p;
      else if (!nearestLaterWarmupOnly) nearestLaterWarmupOnly = p;
      continue;
    }
    if (hasWork) return p;
    if (!warmupOnlyFallback) warmupOnlyFallback = p;
  }
  return warmupOnlyFallback || nearestLater || nearestLaterWarmupOnly;
}

/** Die letzten n Leistungen mit Arbeitssätzen an diesem Gerät bis zu einem Datum, neueste zuerst. */
export function recentPerformances(exerciseId, machineId, onOrBefore = null, excludeSessionId = null, n = 2) {
  const out = [];
  for (const p of Idx.perfList(exerciseId, machineId)) {
    if ((excludeSessionId && p.sessionId === excludeSessionId) || (onOrBefore && p.date > onOrBefore) || !p.sets.some(isWorkingSet)) continue;
    out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

function lastUsedMachineId(exerciseId, onOrBefore = null) {
  const list = Idx.usedList(exerciseId);
  if (!list.length) return null;
  if (onOrBefore) {
    const hit = list.find((u) => u.date <= onOrBefore);
    // Noch nichts bis zu diesem Tag: das zeitlich nächste spätere Gerät (passend zu lastPerformance)
    return hit ? hit.machineId : list[list.length - 1].machineId;
  }
  return list[0].machineId;
}

export function pickMachineId(exerciseId, preferredId = null, onOrBefore = null) {
  const machines = Idx.machinesOf(exerciseId);
  if (!machines.length) return '';
  for (const cand of [lastUsedMachineId(exerciseId, onOrBefore), preferredId]) {
    if (cand && machines.some((m) => m.id === cand)) return cand;
  }
  return machines[0].id;
}

/** Stellt sicher, dass eine Übung ein Gerät hat (legt notfalls „Standard-Gerät“ an). */
export function ensureMachine(exerciseId) {
  const machines = Idx.machinesOf(exerciseId);
  if (machines.length) return machines[0];
  const fallback = { id: uid('m'), exerciseId, name: 'Standard-Gerät', setupNote: '', unit: 'kg' };
  S.machines.push(fallback);
  Idx.touch();
  Storage.bg(Storage.putOne('machines', fallback));
  return fallback;
}

/* ---------- Entwürfe -------------------------------------------------------- */
export const draftKey = (date, splitId) => `${date || todayIso()}_${splitId || 'default'}`;

export function newDraftSet(type = 'normal', dropCount = 0) {
  return {
    sid: uid('s'),
    weight: '',
    reps: '',
    type,
    partials: null, // null = noch nicht angefasst → Vorwert wird als Vorschau gezeigt
    drops: Array.from({ length: dropCount }, () => ({ weight: '', reps: '' })),
    completed: false
  };
}

export function buildSetRows(exerciseId, machineId, targetSets, date, excludeSessionId = null) {
  const last = lastPerformance(exerciseId, machineId, date, excludeSessionId);
  const prevWarmups = last ? last.sets.filter((s) => s.type === 'warmup') : [];
  const prevWork = last ? last.sets.filter((s) => s.type !== 'warmup') : [];
  const workCount = Math.max(targetSets || 2, prevWork.length);
  const rows = [];
  for (let i = 0; i < prevWarmups.length; i++) {
    rows.push(newDraftSet('warmup', 0));
  }
  for (let i = 0; i < workCount; i++) {
    const prev = prevWork[i] || null;
    rows.push(newDraftSet(prev ? prev.type : 'normal', prev && prev.type === 'dropset' ? (prev.drops || []).length : 0));
  }
  return rows;
}

export function newDraftEntry(exerciseId, { targetSets = 2, targetRepRange = '', preferredMachineId = null, date, excludeSessionId = null } = {}) {
  ensureMachine(exerciseId);
  const machineId = pickMachineId(exerciseId, preferredMachineId, date);
  const ex = Idx.ex(exerciseId);
  return {
    entryId: uid('ent'),
    exerciseId,
    labelOverride: ex ? ex.name : '',
    targetRepRange: targetRepRange || `${targetSets} WS`,
    targetSets,
    machineId,
    sets: buildSetRows(exerciseId, machineId, targetSets, date, excludeSessionId)
  };
}

export function buildDraftForSplit(splitId, date) {
  const day = date || todayIso();
  const split = splitById(splitId) || (splitId ? S.splits[0] || null : splitForDate(day));
  if (!split || split.isRest) {
    return { splitId: split ? split.id : '', splitName: split ? split.name : 'Pausentag', isRest: true, date: day, entries: [], touched: false };
  }
  const entries = split.items
    .filter((item) => Idx.ex(item.exerciseId))
    .map((item) => newDraftEntry(item.exerciseId, {
      targetSets: item.targetSets || 2,
      targetRepRange: item.targetRepRange,
      preferredMachineId: item.defaultMachineId,
      date: day
    }));
  return { splitId: split.id, splitName: split.name, isRest: false, date: day, entries, touched: false };
}

export function draftFromSession(sess) {
  const validSplit = sess.splitId && splitById(sess.splitId);
  const fallback = splitForDate(sess.date);
  return {
    editingSessionId: sess.id,
    editDirty: false,
    duration: sess.duration || 0,
    // Gibt es den Trainingstag nicht mehr, bleibt die Kennung trotzdem stehen: sonst zählte die Einheit nach dem Speichern für einen anderen
    splitId: validSplit || sess.entries.length ? sess.splitId || '' : (fallback ? fallback.id : ''),
    splitName: sess.splitName || 'Training',
    isRest: Boolean(sess.isRestDay),
    date: sess.date,
    touched: false,
    entries: sess.entries.map((e) => {
      const bwSet = (e.sets || []).find((s) => Number.isFinite(Number(s.bwBase)) && Number(s.bwBase) > 0 && Number.isFinite(Number(s.bwExtra)));
      const bwSnapshot = bwSet ? Number(bwSet.bwBase) : null;
      const bwLegacyRaw = !bwSnapshot && (e.sets || []).some(isRealSet)
        && resolveBwConfig(Idx.ex(e.exerciseId), Idx.mach(e.machineId)).enabled;
      const setWeightInput = (s) => {
        if (!bwSnapshot) return numToInput(s.weight);
        if (Number.isFinite(Number(s.bwExtra))) return numToInput(s.bwExtra);
        return numToInput(Math.round((Number(s.weight) - bwSnapshot) * 100) / 100);
      };
      return {
        entryId: uid('ent'),
        exerciseId: e.exerciseId,
        labelOverride: exerciseName(e.exerciseId, e),
        machineName: machineName(e.machineId, e),   // Momentaufnahme für gelöschte Geräte
        unit: unitOf(e.machineId, e),
        targetRepRange: `${e.sets.length} WS`,
        targetSets: e.sets.length || 2,
        machineId: e.machineId,
            ...(bwSnapshot ? { bwBaseSnapshot: bwSnapshot } : {}),
        ...(bwLegacyRaw ? { bwLegacyRaw: true } : {}),
        sets: e.sets.map((s) => (isRealSet(s) ? {
          sid: uid('s'),
          weight: setWeightInput(s),
          reps: numToInput(s.reps),
          type: s.type || 'normal',
          partials: Number(s.partials) || 0,
          drops: (s.drops || []).map((d) => ({ weight: setWeightInput(d), reps: numToInput(d.reps) })),
          completed: true
        } : newDraftSet(s.type || 'normal'))) // ohne Werte abgehakt → leere Zeile zum Nachtragen
      };
    })
  };
}

/** Ein bereits angefangener, noch nicht gespeicherter Entwurf für diesen Tag (bevorzugt für den genannten Trainingstag). */
export function startedDraftFor(date, splitId = '') {
  const own = S.drafts[draftKey(date, splitId)];
  if (own) return own;
  const key = Object.keys(S.drafts).find((k) => k.startsWith(`${date}_`));
  return key ? S.drafts[key] : null;
}

function preferredSessionForDate(date, preferredSplitId = null) {
  const logs = Idx.sessionsOn(date);
  if (!logs.length) return null;
  if (preferredSplitId) {
    const match = logs.find((s) => s.splitId === preferredSplitId);
    if (match) return match;
  }
  return logs.find(isWorkoutSession) || logs[0];
}

/**
 * Öffnet einen Tag im Training-Tab.
 * Reihenfolge: gespeicherte Einheit → angefangener Entwurf → frischer Entwurf
 * aus dem Plan (wird erst gespeichert, wenn wirklich etwas eingetragen wurde).
 */
export function openDay(date, splitId = null) {
  const day = isValidIso(date) ? date : todayIso();

  if (splitId) {
    // Ein angefangener Entwurf hat Vorrang (z. B. zweite Einheit am selben Tag)
    const started = S.drafts[draftKey(day, splitId)];
    if (started) { S.draft = started; return; }
    const logged = Idx.sessionsOn(day).find((s) => s.splitId === splitId);
    S.draft = logged ? draftFromSession(logged) : buildDraftForSplit(splitId, day);
    return;
  }

  const logged = preferredSessionForDate(day);
  if (logged) { S.draft = draftFromSession(logged); return; }

  const natural = splitForDate(day);
  const naturalId = natural ? natural.id : '';
  let draft = S.drafts[draftKey(day, naturalId)] || null;
  if (!draft) {
    const anyKey = Object.keys(S.drafts).find((k) => k.startsWith(`${day}_`));
    if (anyKey) draft = S.drafts[anyKey];
  }
  S.draft = draft || buildDraftForSplit(naturalId, day);
}

/** „Freies Training“: leer anfangen und Übungen selbst hinzufügen (läuft im Plan unter dem Pausentag, falls es einen gibt). */
export function openFreeDay(date, another = false) {
  const free = S.splits.find((s) => s.isRest);
  const id = free ? free.id : '';
  const logged = another ? null : Idx.sessionsOn(date).find((s) => s.splitId === id && isWorkoutSession(s));
  const draft = S.drafts[draftKey(date, id)];
  S.draft = logged ? draftFromSession(logged)
    : draft || { splitId: id, splitName: free ? free.name : 'Freies Training', isRest: true, date, entries: [], touched: false };
  if (!logged) S.draft.free = true;
}

/** Jüngstes früheres Training mit abgehakten Sätzen, das nie abgeschlossen wurde, sonst null. */
export function forgottenDraft(today = todayIso()) {
  return Object.values(S.drafts)
    .filter((d) => d.date < today && !d.editingSessionId && d.entries.some((e) => e.sets.some((s) => s.completed)))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

/**
 * Welche Ansicht beim App-Start?
 * Vorher wurde immer der zuletzt angesehene Tag wiederhergestellt – wer gestern
 * trainiert hatte, landete heute wieder auf gestern. Jetzt: heute, außer die
 * App wurde erst vor Kurzem verlassen (z. B. vom System im Hintergrund beendet).
 */
export const RESUME_WINDOW_MS = 3 * 60 * 60 * 1000;

/** Struktur eines Entwurfs ohne Eingaben (Übungen, Geräte, Satztypen) – zum Vergleichen. */
function draftShape(d) {
  return JSON.stringify(d.entries.map((e) => [e.exerciseId, e.machineId, e.sets.map((s) => [s.type, (s.drops || []).length])]));
}

/**
 * Entwurf der bisherigen Version, der eine gespeicherte Einheit bearbeitet: Wurde dort wirklich etwas
 * geändert und nicht gespeichert? Dann wird die Änderung übernommen – auf Basis der gespeicherten
 * Einheit, damit nichts verloren geht, was der alte Entwurf nicht mehr enthielt (die alte Version nahm
 * z. B. die Sätze einer gelöschten Übung aus dem Entwurf, ließ sie aber in der Einheit stehen).
 * Verglichen wird, was die alte Version beim Speichern geschrieben hätte. Rückgabe: Entwurf oder null.
 */
function mergeLegacyEdit(saved, sess) {
  const draftSets = (entry) => entry.sets.map((s) => {
    const w = parseNum(s.weight);
    const r = parseNum(s.reps);
    if (w === null || r === null || !(r > 0)) return null;
    const drops = s.type === 'dropset'
      ? (s.drops || []).map((d) => [parseNum(d.weight), parseNum(d.reps)]).filter((d) => d[0] !== null && d[1] !== null && d[1] > 0)
      : [];
    return [w, r, s.type || 'normal', Number(s.partials) || 0, drops];
  }).filter(Boolean);
  const savedSets = (e) => e.sets.filter(isRealSet).map((s) => [
    Number(s.weight) || 0, Number(s.reps), s.type || 'normal', Number(s.partials) || 0,
    s.type === 'dropset' ? (s.drops || []).filter((d) => Number(d.reps) > 0).map((d) => [Number(d.weight) || 0, Number(d.reps)]) : []
  ]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const base = draftFromSession(sess);
  const used = new Set();
  let changed = false;
  for (const le of saved.entries) {
    const i = sess.entries.findIndex((e, idx) => !used.has(idx) && e.exerciseId === le.exerciseId);
    if (i < 0) {
      // in der alten Version zur Einheit hinzugefügte Übung
      if (Idx.ex(le.exerciseId) && draftSets(le).length) { base.entries.push(le); changed = true; }
      continue;
    }
    used.add(i);
    const se = sess.entries[i];
    // Das gespeicherte Gerät gibt es nicht mehr: die alte Version hat diese Übung im offenen Entwurf dann selbst
    // umgehängt und ihre Zeilen neu aufgebaut – das ist keine Eingabe des Nutzers, die Einheit bleibt, wie sie ist.
    if (!Idx.mach(se.machineId)) continue;
    const setsChanged = !same(draftSets(le), savedSets(se));
    // Ein anderes Gerät zählt nur als Änderung, wenn das gespeicherte Gerät noch existiert (sonst war es der automatische Ersatz)
    const machineChanged = le.machineId !== se.machineId && Boolean(Idx.mach(se.machineId)) && Boolean(Idx.mach(le.machineId));
    if (!setsChanged && !machineChanged) continue;
    const target = base.entries[i];
    if (setsChanged) target.sets = le.sets;
    if (machineChanged) {
      target.machineId = le.machineId;
      target.machineName = machineName(le.machineId);
      target.unit = unitOf(le.machineId);
    }
    changed = true;
  }
  // In der alten Version aus der Einheit entfernte Übungen – nur wenn es die Übung selbst noch gibt
  const removed = new Set(sess.entries.map((e, idx) => idx)
    .filter((idx) => !used.has(idx) && Idx.ex(sess.entries[idx].exerciseId) && savedSets(sess.entries[idx]).length));
  if (removed.size) {
    base.entries = base.entries.filter((_, idx) => !removed.has(idx));
    changed = true;
  }
  if (!changed) return null;
  base.editDirty = true;
  return base;
}

/**
 * Beim Sichern geht der offene Entwurf zuerst und für sich auf die Platte, die Liste aller Entwürfe folgt in
 * einem zweiten Schritt (Storage.saveDrafts). Wurde die Seite genau dazwischen geschlossen, ist der einzeln
 * gesicherte Stand der neuere – dann gilt er auch für die Liste. Sonst ginge die letzte Eingabe verloren,
 * sobald die App später mit einem anderen Tag startet. Rückgabe: Schlüssel des übernommenen Entwurfs oder null.
 * (Entwürfe der bisherigen Version tragen keinen Zeitstempel und bleiben hiervon unberührt.)
 */
export function adoptNewerActiveDraft(saved) {
  if (!saved || saved.legacy || saved.editingSessionId || !saved.touched || !Number.isFinite(saved.viewTs)) return null;
  const key = draftKey(saved.date, saved.splitId);
  const listed = S.drafts[key];
  if (listed && Number(listed.viewTs) >= saved.viewTs) return null;
  S.drafts[key] = saved;
  return key;
}

export function restoreView(saved) {
  const today = todayIso();
  // Bearbeitung einer gespeicherten Einheit aus der bisherigen Version: echte, ungespeicherte Änderungen
  // weder still speichern noch still verwerfen – als „Ungespeichert“ anbieten (einmalig, unabhängig vom Datum).
  if (saved && saved.legacy && saved.editingSessionId) {
    const sess = S.sessions.find((x) => x.id === saved.editingSessionId);
    const merged = sess ? mergeLegacyEdit(saved, sess) : null;
    if (merged) { S.draft = merged; return; }
  }
  // Ungespeicherte Änderungen an einer Einheit nie still verwerfen, egal wie lange die App zu war
  if (saved && saved.editingSessionId && saved.editDirty && S.sessions.some((s) => s.id === saved.editingSessionId)) { S.draft = saved; return; }
  const recent = saved && Number.isFinite(saved.viewTs) && Date.now() - saved.viewTs < RESUME_WINDOW_MS;
  const resume = saved && (saved.date === today || recent);
  if (!resume) { openDay(today); return; }

  if (saved.editingSessionId) {
    const sess = S.sessions.find((s) => s.id === saved.editingSessionId);
    if (sess) { S.draft = draftFromSession(sess); return; }
    openDay(saved.date);
    return;
  }
  // Heutiger Entwurf der alten Version ohne Werte, aber mit umgebauter Übungsfolge: behalten
  if (saved.legacy && !saved.touched && splitById(saved.splitId)) {
    const fresh = buildDraftForSplit(saved.splitId, saved.date);
    if (draftShape(fresh) !== draftShape(saved)) saved.touched = true;
  }
  if (saved.touched) {
    S.draft = saved;
    S.drafts[draftKey(saved.date, saved.splitId)] = saved;
    return;
  }
  // Gewähltes freies Training bleibt auch ohne Übung offen, aber nur bis zum Ende dieses Besuchs: danach gilt wieder der Plan
  if (saved.free) { if (recent) openFreeDay(saved.date); else openDay(saved.date); return; }
  openDay(saved.date, splitById(saved.splitId) ? saved.splitId : null);
}

/**
 * Wie touchDraft(), aber für einen bestimmten Entwurf, der nicht mehr der angezeigte sein muss – etwa wenn
 * „Rückgängig“ erst nach einem Tageswechsel getippt wird. Markiert und gesichert wird genau dieser Entwurf;
 * der gerade angezeigte Tag bleibt unberührt.
 */
export function touchDraftOf(d) {
  if (!d) return;
  if (d === S.draft) { touchDraft(); return; }
  if (d.editingSessionId) return;                              // verlassene Bearbeitung: wurde beim Verlassen gespeichert oder verworfen
  const key = draftKey(d.date, d.splitId);
  if (S.drafts[key] !== d) return;                             // Entwurf gibt es nicht mehr (abgeschlossen, zurückgesetzt)
  d.touched = true;
  Persist.listNow([key]);
}

/** Aktuelle Trainingsdauer des Entwurfs in Sekunden. */
export function draftElapsedSec(d = S.draft) {
  if (!d) return 0;
  if (capForgottenTimer(d) && d === S.draft) Persist.draftSoon();
  const base = Number(d.timerElapsed) || 0;
  const running = Number(d.timerStartedAt) > 0 ? Math.max(0, Math.floor((Date.now() - d.timerStartedAt) / 1000)) : 0;
  return base + running;
}

let workoutTimerInterval = null;
export function syncTimerInterval() {
  const d = S.draft;
  const shouldTick = Boolean(d && d.timerStartedAt && S.ui.tab === 'workout');
  if (shouldTick && !workoutTimerInterval) {
    workoutTimerInterval = setInterval(() => {
      const el = document.querySelector('[data-workout-timer]');
      if (!el || !S.draft || !S.draft.timerStartedAt) {
        clearInterval(workoutTimerInterval);
        workoutTimerInterval = null;
        return;
      }
      const sec = draftElapsedSec(S.draft);
      if (!S.draft.timerStartedAt) { renderView('workout'); return; }
      el.textContent = fmtTimer(sec);
    }, 1000);
  } else if (!shouldTick && workoutTimerInterval) {
    clearInterval(workoutTimerInterval);
    workoutTimerInterval = null;
  }
}

/** Zeit seit dem letzten Satz: aktualisiert nur den kleinen Text in der Satznummer. Kein Ton, kein Vibrieren, kein Hinweis. */
let sinceSetInterval = null;
export function syncSinceSet() {
  clearInterval(sinceSetInterval);
  sinceSetInterval = null;
  const d = S.draft;
  if (S.ui.tab !== 'workout' || !d || d.editingSessionId || !fmtSinceSet(lastSetDoneAt(d.entries))) return;
  sinceSetInterval = setInterval(() => {
    const els = S.ui.tab === 'workout' ? document.querySelectorAll('[data-since-set]') : [];
    let live = false;
    els.forEach((el) => {
      const text = fmtSinceSet(Number(el.dataset.sinceSet));
      el.textContent = text;
      if (text) live = true;
    });
    if (!live) { clearInterval(sinceSetInterval); sinceSetInterval = null; }
  }, 1000);
}

/** Platz der Satzzeit festhalten, damit sie beim Verschieben von Übungen nicht weiterwandert. */
export function keepSinceSet(d = S.draft) {
  if (!d || d.editingSessionId) return;
  const target = sinceSetEntry(d.entries);
  if (target) d.sinceEntryId = target.entryId; else delete d.sinceEntryId;
}

/** Setzt die automatisch gestartete Startzeit zurück, wenn kein Satz mehr abgehakt ist. */
export function reconcileTimerAfterUncheck(d = S.draft) {
  if (!d || d.editingSessionId || d.timerManual || (Number(d.timerElapsed) || 0) > 0) return;
  const anyChecked = (d.entries || []).some((e) => (e.sets || []).some((s) => s.completed));
  if (!anyChecked && d.timerStartedAt) {
    delete d.timerStartedAt;
    if (d === S.draft) syncTimerInterval();
  }
}

/** Muss nach jeder Nutzereingabe im Entwurf aufgerufen werden. */
export function touchDraft() {
  const d = S.draft;
  if (!d) return;
  if (d.editingSessionId) {
    d.editDirty = true;
  } else {
    d.touched = true;
    S.drafts[draftKey(d.date, d.splitId)] = d;
  }
  Persist.draftSoon();
}

export const hasUnsavedEdits = () => Boolean(S.draft && S.draft.editingSessionId && S.draft.editDirty);

/** Baut den aktiven Entwurf neu aus dem Plan auf, sofern noch nichts eingetragen wurde. */
export function refreshPristineDraft() {
  const d = S.draft;
  if (!d || d.editingSessionId || d.touched) return false;
  S.draft = buildDraftForSplit(d.splitId, d.date);
  return true;
}

/* ---------- Sätze ----------------------------------------------------------- */
/**
 * Graue Partials des Vorsatzes: gelten wie die grauen Wiederholungen, auch wenn nur die Last neu ist. Eigene Wiederholungen
 * beginnen ohne Partials, dann zeigt die Zeile auch keine an.
 */
export const ghostPartials = (set, ghost) => (ghost && String(set.reps ?? '').trim() === '' ? clamp(Number(ghost.partials) || 0, 0, 5) : 0);

/**
 * Vorwert eines Satzes: derselbe Satz der letzten Einheit. Gab es ihn dort nicht (Satz dazugenommen, Übung oder Gerät
 * neu), dient der zuletzt abgehakte Arbeitssatz von heute als Vorwert – erkennbar an `today: true`.
 */
export function ghostSet(entry, setIdx) {
  const set = entry && entry.sets ? entry.sets[setIdx] : null;
  if (!set) return null;
  const last = lastPerformance(entry.exerciseId, entry.machineId, S.draft.date, S.draft.editingSessionId || null);
  const prev = last && Array.isArray(last.sets) ? last.sets : [];
  const bw = entryBwState(entry, S.draft && S.draft.date);
  const load = (g) => (g && bw.hasBodyKg ? asExtraLoad(g, bw.baseKg) : g || null);
  if (set.type === 'warmup') {
    const warmupIdx = entry.sets.slice(0, setIdx).filter((s) => s.type === 'warmup').length;
    return load(prev.filter((s) => s.type === 'warmup')[warmupIdx]);
  }
  const workIdx = entry.sets.slice(0, setIdx).filter((s) => s.type !== 'warmup').length;
  return load(prev.filter((s) => s.type !== 'warmup')[workIdx]) || (S.draft.editingSessionId ? null : todayGhost(entry, setIdx));
}
/**
 * Vorwert einer Körpergewicht-Übung aus einer Zeit ohne eingetragenes Körpergewicht: Da steht nur das Zusatzgewicht („5“).
 * Es gilt weiter als Zusatz. Werte ab der halben Körperlast sind Gesamtlasten von früher und bleiben außen vor.
 */
function asExtraLoad(g, baseKg) {
  const one = (x) => (Number.isFinite(Number(x.bwExtra ?? NaN)) || Number(x.bwBase) > 0 || Math.abs(Number(x.weight) || 0) >= baseKg / 2 ? x : { ...x, bwExtra: Number(x.weight) || 0 });
  return { ...one(g), drops: (g.drops || []).map(one) };
}
function todayGhost(entry, setIdx) {
  const s = entry.sets.slice(0, setIdx).reverse().find((x) => x.type !== 'warmup' && x.completed && parseNum(x.weight) !== null && parseNum(x.reps) > 0);
  if (!s) return null;
  const w = parseNum(s.weight);
  return { type: 'normal', weight: w, bwExtra: w, reps: parseNum(s.reps), partials: 0, drops: [], today: true };
}

/**
 * Hakt einen Satz ab. Leere Felder übernehmen den grau angezeigten Vorwert –
 * „wie letztes Mal“ ist damit ein einziger Tipp.
 * Rückgabe: { ok: true } oder { ok: false, missing: 'weight' | 'reps', invalid? }
 * (invalid = im Feld steht etwas, das keine Zahl ist – dann wird NICHT stillschweigend der Vorwert genommen)
 */
export function completeSet(entry, setIdx) {
  const set = entry.sets[setIdx];
  const ghost = ghostSet(entry, setIdx);
  const bw = entryBwState(entry, S.draft && S.draft.date);
  const bwBase = bw.hasBodyKg ? bw.baseKg : null;
  let w = parseNum(set.weight);
  let r = parseNum(set.reps);
  if (w === null && String(set.weight ?? '').trim() !== '') return { ok: false, missing: 'weight', invalid: true };
  if (r === null && String(set.reps ?? '').trim() !== '') return { ok: false, missing: 'reps', invalid: true };
  const typedW = w !== null;
  const typedR = r !== null;
  if (!typedW) {
    if (bwBase !== null) {
      w = ghost && Number.isFinite(Number(ghost.bwExtra)) ? Number(ghost.bwExtra) : 0;
    } else if (ghost) {
      w = Number(ghost.weight);
    } else if (bw.enabled) {
      w = 0;                                       // Körpergewicht-Übung, Gewicht noch nicht eingetragen: ohne Angabe kein Zusatzgewicht
    }
  }
  if (!typedR && ghost) r = Number(ghost.reps);
  if (w !== null && (w > MAX_LOAD || (bwBase !== null && bwBase + w < 0))) return { ok: false, missing: 'weight', invalid: true };
  if (r !== null && r > MAX_REPS) return { ok: false, missing: 'reps', invalid: true };
  if (w === null || !Number.isFinite(w)) return { ok: false, missing: 'weight' };
  if (r === null || !Number.isFinite(r) || r <= 0) return { ok: false, missing: 'reps' };

  const before = !typedW || !typedR || set.type === 'dropset'
    ? { weight: set.weight, reps: set.reps, partials: set.partials, drops: (set.drops || []).map((d) => ({ ...d })) }
    : null;
  if (set.partials === null || set.partials === undefined) set.partials = ghostPartials(set, ghost);
  set.weight = numToInput(w);
  set.reps = numToInput(r);
  // Graue Drop-Stufen stehen sichtbar in der Zeile, also gelten sie auch, wenn Last oder Wiederholungen neu eingetippt sind
  if (set.type === 'dropset' && ghost && Array.isArray(ghost.drops)) {
    set.drops.forEach((d, k) => {
      const g = ghost.drops[k];
      if (!g) return;
      if (d.weight === '') {
        d.weight = bwBase !== null
          ? (Number.isFinite(Number(g.bwExtra)) ? numToInput(g.bwExtra) : '0')
          : numToInput(g.weight);
      }
      if (d.reps === '') d.reps = numToInput(g.reps);
    });
  }
  set.completed = true;
  set.at = Date.now();
  // Merken, was der Haken eingetragen hat – nur im Arbeitsspeicher (nicht aufzählbar: wird weder gespeichert
  // noch kopiert). Wird der Haken gleich wieder entfernt, ist die Zeile damit wieder so leer wie vorher.
  delete set.adopted;
  if (before) Object.defineProperty(set, 'adopted', { value: { before, after: setInputSnapshot(set) }, enumerable: false, configurable: true, writable: true });
  return { ok: true, adopted: !typedW || !typedR };
}

const setInputSnapshot = (set) => JSON.stringify([set.weight, set.reps, set.partials ?? null, (set.drops || []).map((d) => [d.weight, d.reps])]);

/**
 * Haken wieder entfernen. Hat der Haken graue Vorwerte übernommen und wurde seitdem nichts an der Zeile
 * geändert, stehen danach wieder nur die selbst getippten Werte in den Feldern (bzw. keine).
 */
export function uncompleteSet(set) {
  set.completed = false;
  delete set.at;
  const a = set.adopted;
  delete set.adopted;
  if (!a || setInputSnapshot(set) !== a.after) return;
  set.weight = a.before.weight;
  set.reps = a.before.reps;
  set.partials = a.before.partials;
  set.drops = a.before.drops;
}

/** Mehr ist ein Tippfehler („8010“ statt „80“ und „10“). */
const MAX_LOAD = 2000;
const MAX_REPS = 999;

export function cleanDraftSet(s, bwBase = null) {
  const rawW = String(s.weight ?? '').trim();
  const w = bwBase !== null && rawW === '' && s.completed ? 0 : parseNum(s.weight);
  const r = parseNum(s.reps);
  if (w === null || r === null || !(r > 0) || w > MAX_LOAD || r > MAX_REPS) return null;
  if (bwBase !== null && bwBase + w < 0) return null;
  const totalW = bwBase !== null ? calcBodyweightTotal(bwBase, w) : w;
  const drops = s.type === 'dropset'
    ? (s.drops || [])
      .map((d) => {
        const dr = parseNum(d && d.reps);
        const dw = bwBase !== null && d && String(d.weight ?? '').trim() === '' ? 0 : parseNum(d && d.weight);
        if (dw === null || dr === null || !(dr > 0)) return null;
        if (bwBase !== null) {
          if (bwBase + dw < 0) return null;
          return { weight: calcBodyweightTotal(bwBase, dw), bwBase, bwExtra: Math.round(dw * 100) / 100, reps: dr };
        }
        return { weight: dw, reps: dr };
      })
      .filter(Boolean)
    : [];
  const out = {
    weight: totalW,
    reps: r,
    type: SET_TYPES.includes(s.type) ? s.type : 'normal',
    partials: s.partials !== null && s.partials !== undefined ? Math.max(0, parseInt(s.partials, 10) || 0) : 0,
    drops
  };
  if (bwBase !== null) {
    out.bwBase = Math.round(bwBase * 100) / 100;
    out.bwExtra = Math.round(w * 100) / 100;
  }
  return out;
}

/** Hat der Nutzer in dieser Zeile etwas getippt (Last, Wdh. oder eine Drop-Stufe)? */
const setHasTypedValue = (s) =>
  String(s.weight ?? '').trim() !== '' || String(s.reps ?? '').trim() !== '' ||
  (s.type === 'dropset' ? s.drops || [] : []).some((d) => String(d.weight ?? '').trim() !== '' || String(d.reps ?? '').trim() !== '');

/** Zählt die Arbeitssätze des Entwurfs (Aufwärmsätze werden für 0/X ignoriert, aber fürs Speichern erfasst). */
export function draftSetCounts(draft) {
  let total = 0;
  let checked = 0;
  let filledUnchecked = 0;
  let totalChecked = 0;
  let totalUnchecked = 0;
  for (const e of draft.entries) {
    const bw = entryBwState(e, draft.date);
    const bwBase = bw.hasBodyKg ? bw.baseKg : null;
    for (const s of e.sets) {
      const valid = Boolean(cleanDraftSet(s, bwBase));
      if (valid) {
        if (s.completed) totalChecked++;
        else totalUnchecked++;
      }
      if (s.type === 'warmup') continue;
      total++;
      if (s.completed && valid) checked++;
      else if (valid) filledUnchecked++;
    }
  }
  return { total, checked, filledUnchecked, totalChecked, totalUnchecked, anyValid: totalChecked + totalUnchecked };
}

/** Erste Drop-Stufe mit einer Eingabe, die sich so nicht speichern lässt (-1 = keine). Bei Körpergewicht heißt ein leeres Gewicht „ohne Zusatz“. */
function halfDrop(s, bwBase) {
  if (s.type !== 'dropset') return -1;
  return (s.drops || []).findIndex((d) => {
    const rawW = String(d.weight ?? '').trim();
    const rawR = String(d.reps ?? '').trim();
    if (!rawW && !rawR) return false;
    const w = rawW === '' && bwBase !== null ? 0 : parseNum(rawW);
    return w === null || (bwBase !== null && bwBase + w < 0) || !(parseNum(rawR) > 0);
  });
}

/**
 * Zeilen mit Eingaben, die so noch nicht gespeichert werden können – damit beim Abschließen nichts
 * stillschweigend verloren geht:
 *   'ghostable'  – es fehlt nur eine Angabe, für die ein grauer Vorwert bereitsteht (wie beim Abhaken)
 *   'incomplete' – eine Angabe fehlt ohne Vorwert, ist 0 oder keine lesbare Zahl
 */
export function pendingRows(draft) {
  const out = [];
  draft.entries.forEach((entry, i) => {
    const bw = entryBwState(entry, draft.date);
    const bwBase = bw.hasBodyKg ? bw.baseKg : null;
    entry.sets.forEach((s, j) => {
      if (!setHasTypedValue(s)) return;
      if (cleanDraftSet(s, bwBase)) {
        const k = halfDrop(s, bwBase);
        if (k < 0) return;
        // Der Satz selbst ist vollständig, eine Drop-Stufe aber nur zur Hälfte ausgefüllt
        const g = draft === S.draft && !s.completed ? ((ghostSet(entry, j) || {}).drops || [])[k] : null;
        out.push({ i, j, entry, drop: k, missing: parseNum(s.drops[k].weight) === null ? 'weight' : 'reps', kind: g ? 'ghostable' : 'incomplete', valid: true });
        return;
      }
      const rawW = String(s.weight ?? '').trim();
      const rawR = String(s.reps ?? '').trim();
      const w = parseNum(rawW);
      const r = parseNum(rawR);
      const badW = rawW !== '' && (w === null || w > MAX_LOAD || (bwBase !== null && bwBase + w < 0));
      const unreadable = badW || (rawR !== '' && (r === null || r > MAX_REPS));
      const ghost = draft === S.draft ? ghostSet(entry, j) : null;
      const weightOk = bwBase !== null
        ? (rawW !== '' ? (w !== null && bwBase + w >= 0) : true)
        : (rawW !== '' ? w !== null : bw.enabled || (Boolean(ghost) && Number.isFinite(Number(ghost.weight))));
      const repsOk = rawR !== '' ? r > 0 : Boolean(ghost) && Number(ghost.reps) > 0;
      const missing = badW
        ? 'weight'
        : (rawR !== '' && !(r > 0 && r <= MAX_REPS) ? 'reps' : (rawW === '' && bwBase === null ? 'weight' : 'reps'));
      const kind = !unreadable && weightOk && repsOk ? 'ghostable' : 'incomplete';
      out.push({ i, j, entry, missing, kind });
      // Der Satz lässt sich mit dem grauen Wert ergänzen, seine halbe Drop-Stufe aber nicht
      const k = kind === 'ghostable' ? halfDrop(s, bwBase) : -1;
      if (k >= 0 && !((ghost || {}).drops || [])[k]) out.push({ i, j, entry, drop: k, missing: parseNum(s.drops[k].weight) === null ? 'weight' : 'reps', kind: 'incomplete', valid: true });
    });
  });
  return out;
}

/* ---------- Einheit abschließen --------------------------------------------- */
function sessionEntriesFromDraft(draft, includeUnchecked) {
  const out = [];
  // Wird eine gespeicherte Einheit bearbeitet, kennt sie Name und Einheit inzwischen gelöschter Übungen/Geräte
  const original = draft.editingSessionId ? S.sessions.find((x) => x.id === draft.editingSessionId) : null;
  for (const entry of draft.entries) {
    const bw = entryBwState(entry, draft.date);
    const bwBase = bw.hasBodyKg ? bw.baseKg : null;
    const sets = [];
    for (const s of entry.sets) {
      if (!s.completed && !includeUnchecked) continue;
      const c = cleanDraftSet(s, bwBase);
      if (c) sets.push(c);
    }
    if (!sets.length) continue;
    const stored = original
      ? original.entries.find((x) => x.exerciseId === entry.exerciseId && x.machineId === entry.machineId) || null
      : null;
    const muscle = Idx.ex(entry.exerciseId) ? null : muscleSource(null, entry) || muscleSource(null, stored);      // Übung inzwischen gelöscht
    const snap = {
      exerciseName: entry.exerciseName || (stored && stored.exerciseName) || entry.labelOverride,
      machineName: entry.machineName || (stored && stored.machineName),
      unit: entry.unit || (stored && stored.unit)
    };
    out.push({
      exerciseId: entry.exerciseId,
      machineId: entry.machineId,
      // Momentaufnahme: bleibt lesbar, auch wenn Übung/Gerät später gelöscht wird
      exerciseName: exerciseName(entry.exerciseId, snap),
      machineName: machineName(entry.machineId, snap),
      unit: unitOf(entry.machineId, snap),
      ...(muscle ? { category: muscle.category, secondaryCategories: muscle.secondaryCategories || [] } : {}),
      sets
    });
  }
  return out;
}

export function upsertSession(rec) {
  const i = S.sessions.findIndex((s) => s.id === rec.id);
  if (i >= 0) S.sessions[i] = rec; else S.sessions.push(rec);
  sortSessions();
  Idx.touch();
  return Storage.bg(Storage.putOne('sessions', rec));
}

export function removeSession(id) {
  const sess = S.sessions.find((s) => s.id === id) || null;
  if (!sess) return null;
  S.sessions = S.sessions.filter((s) => s.id !== id);
  Idx.touch();
  Storage.bg(Storage.deleteOne('sessions', id));
  return sess;
}

/**
 * Speichert den aktiven Entwurf als Einheit (oder als abgehakten Tag ohne Sätze).
 * mode: 'all' → alle ausgefüllten Sätze · 'checked' → nur abgehakte
 */
export function finishDraft(mode = 'all', skipKind = null) {
  const draft = S.draft;
  if (!draft) return null;
  const existing = draft.editingSessionId ? S.sessions.find((s) => s.id === draft.editingSessionId) : null;
  const entries = sessionEntriesFromDraft(draft, mode === 'all');
  const split = splitById(draft.splitId);
  const isRestSplit = Boolean((split && split.isRest) || draft.isRest);
  const baseName = String(draft.splitName || (split && split.name) || 'Training').replace(/\s*\(Abgehakt\)\s*$/i, '');

  const durationSec = existing
    ? (Number.isFinite(draft.duration) && draft.duration >= 0 ? Math.round(draft.duration) : (existing.duration || 0))
    : draftElapsedSec(draft);
  const rec = {
    id: existing ? existing.id : uid('sess'),
    date: draft.date,
    timestamp: existing ? existing.timestamp : Date.now(),
    splitId: draft.splitId || (entries.length ? '' : 'rest_day'),
    splitName: entries.length ? (isRestSplit ? (existing && existing.entries.length ? existing.splitName : 'Freies Training') : baseName) : (isRestSplit ? (baseName || 'Pausentag') : `${baseName} (Abgehakt)`),
    isRestDay: entries.length === 0,
    entries
  };
  if (!entries.length && SKIP_KINDS.includes(skipKind)) {
    rec.skipKind = skipKind;
    rec.splitName = baseName;                 // „Push“ statt „Push (Abgehakt)“ – die Art steht in skipKind
  }
  if (entries.length && durationSec > 0) rec.duration = durationSec;
  else delete rec.duration;
  if (existing && existing.demo) rec.demo = true;

  upsertSession(rec);
  // Nur den Entwurf entfernen, der gerade gespeichert wurde – ein daneben angefangener weiterer Entwurf
  // für denselben Tag (zweite Einheit) bleibt erhalten, auch wenn eine gespeicherte Einheit bearbeitet wurde.
  const key = draftKey(draft.date, draft.splitId);
  if (!existing || S.drafts[key] === draft) delete S.drafts[key];
  S.draft = draftFromSession(rec);
  Persist.draftNow();
  return rec;
}

/**
 * Trainingstag „mit Vorwerten“ nachtragen: übernimmt je Übung die letzte Leistung bis zu diesem Datum
 * (liegt der Tag vor allen Werten: die zeitlich nächste, siehe lastPerformance). Übungen ohne Vorwerte
 * werden ausgelassen. Gibt es für KEINE Übung Werte, wird der Tag wie in der bisherigen Version ohne Werte
 * abgehakt (withoutValues) – der Tag lässt sich also immer mit einem Tipp nachtragen.
 */
export function quickLogSplit(date, splitId) {
  const split = splitById(splitId);
  if (!split) return { record: null, skipped: 0 };
  const entries = [];
  let skipped = 0;
  for (const item of split.items) {
    if (!Idx.ex(item.exerciseId)) continue;
    const machineId = pickMachineId(item.exerciseId, item.defaultMachineId, date);
    const last = machineId ? lastPerformance(item.exerciseId, machineId, date) : null;
    const sets = last ? last.sets.map(normSet).filter(Boolean) : [];
    if (!sets.length) { skipped++; continue; }
    entries.push({
      exerciseId: item.exerciseId,
      machineId,
      exerciseName: exerciseName(item.exerciseId),
      machineName: machineName(machineId),
      unit: unitOf(machineId),
      sets
    });
  }
  let withoutValues = false;
  if (!entries.length) {
    // Für keine Übung dieses Tages gibt es Werte: Der Tag wird trotzdem als Training abgehakt – wie in der
    // bisherigen Version mit leeren Sätzen je Übung. Sie zählen nirgends mit, erscheinen als „ohne Werte
    // abgehakt“ und lassen sich später über „Bearbeiten“ nachtragen.
    for (const item of split.items) {
      if (!Idx.ex(item.exerciseId)) continue;
      const machineId = pickMachineId(item.exerciseId, item.defaultMachineId, date);
      if (!machineId) continue;
      entries.push({
        exerciseId: item.exerciseId,
        machineId,
        exerciseName: exerciseName(item.exerciseId),
        machineName: machineName(machineId),
        unit: unitOf(machineId),
        sets: Array.from({ length: clamp(parseInt(item.targetSets, 10) || 2, 1, 20) }, () => ({ weight: 0, reps: 0, type: 'normal', partials: 0, drops: [] }))
      });
    }
    if (!entries.length) return { record: null, skipped };
    withoutValues = true;
    skipped = 0;
  }
  const rec = {
    id: uid('sess'), date, timestamp: Date.now(),
    splitId: split.id, splitName: split.name, isRestDay: false, entries
  };
  upsertSession(rec);
  return { record: rec, skipped, withoutValues };
}

/* ---------- Auswertung ------------------------------------------------------ */
function currentWeek() {
  const monday = mondayOf(todayIso());
  return { monday, sunday: addDays(monday, 6), week: isoWeek(monday) };
}

export function getCategoryTarget(catId) {
  const val = S.volumeTargets ? S.volumeTargets[catId] : undefined;
  if (typeof val === 'number' && val >= 0) return val;
  return DEFAULT_VOLUME_TARGETS[catId] ?? 8;
}

/** Arbeitssätze der laufenden Woche je Muskelgruppe (Sekundärmuskeln zählen 0,5×; Gesamt-Ring zählt nur reale Sätze). */
export function weeklyVolume(ofMonday = null) {
  const now = currentWeek();
  const monday = ofMonday || now.monday;
  const sunday = addDays(monday, 6);
  const week = isoWeek(monday);
  const counts = Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0]));
  let realTotal = 0;
  for (const sess of S.sessions) {
    if (sess.date < monday || sess.date > sunday) continue;
    for (const entry of sess.entries) {
      const n = entry.sets.filter(isWorkingSet).length;
      if (!n) continue;
      realTotal += n;
      const ex = muscleSource(Idx.ex(entry.exerciseId), entry);
      const cat = (ex && ex.category) || 'Sonstiges';
      counts[cat] = (counts[cat] || 0) + n;
      if (ex && Array.isArray(ex.secondaryCategories)) {
        for (const sec of ex.secondaryCategories) {
          if (sec && sec !== cat && sec in counts) counts[sec] += n * 0.5;
        }
      }
    }
  }
  const rows = TARGET_CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    count: Math.round((counts[c.id] || 0) * 10) / 10,
    target: getCategoryTarget(c.id)
  }));
  const other = Math.round((counts.Sonstiges || 0) * 10) / 10;
  return {
    monday, sunday, week, rows, other,
    total: realTotal,
    totalTarget: rows.reduce((a, r) => a + r.target, 0)
  };
}

/**
 * Monatskalender nach BAUPLAN 2.6: „open“ sind nur verpasste Trainings, Pausentage zählen von selbst, Nachgeholtes gilt
 * als erledigt. Die Quote vergleicht gemachte Trainings mit allen fälligen (gemacht + offen + Skip); Krank und Pausen
 * zählen nicht dagegen.
 */
export function calendarMonth(year, month) {
  const today = todayIso();
  const firstLog = Idx.firstLog();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const labels = splitChipLabels();
  const cells = [];
  const missed = [];                                     // offen, obwohl an dem Tag etwas anderes trainiert wurde
  const n = { workout: 0, open: 0, skip: 0, sick: 0, madeup: 0, rest: 0 };
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${pad2(month + 1)}-${pad2(day)}`;
    const logs = Idx.sessionsOn(date);
    const st = dayStatus(date, today);
    let kind = st.kind;
    if (kind === 'rest' && (date > today || !firstLog || date < firstLog)) kind = 'none';
    if (kind in n) n[kind]++;
    if (st.missed) missed.push({ date, name: shortSplitName(st.missed.name) });
    let label = '';
    if (kind === 'workout' || kind === 'skip' || kind === 'sick') label = shortSplitName(st.log.splitName);
    else if (st.split && kind !== 'none') label = labels.get(st.split.id) || shortSplitName(st.split.name);
    if (label.length > 9) label = label.split(/\s*[&+/,]\s*/)[0];                // „Schultern & Arme“ passt nicht in ein Kalenderfeld
    cells.push({ date, day, kind, label, by: st.by || null, isToday: date === today, logs });
  }
  n.open += missed.length;
  const due = n.workout + n.open + n.skip;
  return { offset, cells, workouts: n.workout, open: n.open, missed, skipped: n.skip, sick: n.sick, madeup: n.madeup, rest: n.rest, rate: due > 0 ? Math.round((n.workout / due) * 100) : null };
}

/** Alle Übungen, zu denen es mindestens einen Arbeitssatz gibt. */
export function trackedExercises() {
  const counts = new Map();
  const names = new Map();
  const cats = new Map();                                          // für gelöschte Übungen: Muskel aus der Momentaufnahme
  for (const sess of S.sessions) {
    const seen = new Set();
    for (const entry of sess.entries) {
      if (!entry.sets.some(isWorkingSet) || seen.has(entry.exerciseId)) continue;
      seen.add(entry.exerciseId);
      counts.set(entry.exerciseId, (counts.get(entry.exerciseId) || 0) + 1);
      if (!names.has(entry.exerciseId)) names.set(entry.exerciseId, exerciseName(entry.exerciseId, entry));
      if (entry.category && !cats.has(entry.exerciseId)) cats.set(entry.exerciseId, entry.category);
    }
  }
  return Array.from(counts, ([id, sessionCount]) => ({ id, name: names.get(id), sessionCount, category: cats.get(id) || null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/**
 * Verlauf einer Übung, gruppiert nach Gerät (kg und Pin bleiben strikt getrennt).
 * Je Einheit ein Punkt mit e1RM, Maximallast, Volumen und Top-Satz.
 */
export function progressionGroups(exerciseId) {
  const groups = new Map();
  // Geräte mit Körpergewicht-Gesamtlast (ab 4.6.0): ältere Sätze (nur Zusatzgewicht) bekommen eine eigene Linie,
  // damit der Verlauf beim Einschalten nicht springt. Ohne Körpergewicht-Sätze bleibt alles wie bisher.
  const bwMachines = new Set();
  for (const sess of S.sessions) {
    for (const entry of sess.entries) {
      if (entry.exerciseId === exerciseId && entry.sets.some((s) => isWorkingSet(s) && isBwTotalSet(s))) bwMachines.add(entry.machineId);
    }
  }
  const LEGACY = '|nur-zusatz';
  for (let i = S.sessions.length - 1; i >= 0; i--) { // chronologisch aufsteigend
    const sess = S.sessions[i];
    const perMachine = new Map();
    for (const entry of sess.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      const push = (key, list) => {
        if (!list.length) return;
        if (!perMachine.has(key)) perMachine.set(key, { entry, sets: [] });
        perMachine.get(key).sets.push(...list);
      };
      if (bwMachines.has(entry.machineId)) {
        push(entry.machineId, entry.sets.filter((s) => isBwTotalSet(s)));
        push(entry.machineId + LEGACY, entry.sets.filter((s) => !isBwTotalSet(s)));
      } else {
        push(entry.machineId, entry.sets);
      }
    }
    for (const [groupId, { entry, sets }] of perMachine) {
      const legacy = groupId.endsWith(LEGACY);
      const machineId = legacy ? groupId.slice(0, -LEGACY.length) : groupId;
      const working = sets.filter(isWorkingSet);
      if (!working.length) continue;
      let e1rm = 0;
      let maxWeight = -Infinity;
      let volume = 0;
      let topSet = working[0];                                                // schwerster Satz
      let bestSet = working[0];                                               // höchstes geschätztes Maximum
      for (const s of working) {
        const w = Number(s.weight) || 0;
        const e = calcE1RM(w, s.reps, s.partials);
        if (e > e1rm || (e === 0 && e1rm === 0 && effectiveReps(s.reps, s.partials) > effectiveReps(bestSet.reps, bestSet.partials))) { e1rm = e; bestSet = s; }
        maxWeight = Math.max(maxWeight, w);
        volume += calcSetVolume(s);
        const tw = Number(topSet.weight) || 0;
        if (w > tw || (w === tw && effectiveReps(s.reps, s.partials) > effectiveReps(topSet.reps, topSet.partials))) topSet = s;
      }
      if (!groups.has(groupId)) {
        const name = machineName(machineId, entry);
        groups.set(groupId, { machineId: groupId, name: legacy ? `${name} · alt (nur Zusatz)` : name, unit: unitOf(machineId, entry), points: [] });
      }
      groups.get(groupId).points.push({
        t: isoTs(sess.date),
        date: sess.date,
        sessionId: sess.id,
        splitName: sess.splitName,
        e1rm: Math.round(e1rm * 10) / 10,
        maxWeight: Math.round(maxWeight * 100) / 100,
        volume: Math.round(volume),
        topSet,
        bestSet,
        sets: sets.filter(isRealSet)
      });
    }
  }
  // Feste Farb-Reihenfolge je Einheit: Farbe folgt dem Gerät, nicht dem Rang.
  const list = Array.from(groups.values()).sort((a, b) => a.machineId.localeCompare(b.machineId));
  const slotCounter = { kg: 0, pin: 0 };
  for (const g of list) g.slot = slotCounter[g.unit]++;
  return list.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
