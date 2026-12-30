/* Zentraler Zustand, Indizes, Normalisierung, Laden und Speichern der Entwürfe. */

import {
  APP_VERSION, BACKUP_APP_ID, SET_TYPES, SKIP_KINDS, CATEGORY_IDS, TARGET_CATEGORIES, DEFAULT_VOLUME_TARGETS,
  INITIAL_EXERCISES, INITIAL_MACHINES, INITIAL_SPLITS
} from './constants.js';
import { isValidIso, isoTs, numToInput, parseNum, clamp, uid, clone } from './utils.js';
import { Storage } from './storage.js';
import { realSets, readBwFields } from './workout-math.js';
import { draftKey, adoptNewerActiveDraft, restoreView, hasUnsavedEdits } from './training-logic.js';

/* ==========================================================================
   03 · ZUSTAND
   Zentraler App-Zustand, schnelle Nachschlage-Indizes und das robuste Laden
   (inkl. Normalisierung alter oder beschädigter Datensätze).
   ========================================================================== */

export const S = {
  exercises: [],
  machines: [],
  splits: [],
  sessions: [],
  drafts: {},                 // nur Entwürfe mit echten Eingaben: { "<datum>_<splitId>": draft }
  volumeTargets: { ...DEFAULT_VOLUME_TARGETS },
  draft: null,                // aktuell im Training-Tab geöffneter Entwurf
  lastBackupAt: null,
  preUpdate: null,            // { takenAt, counts } – Sicherung des Standes vor dem Update auf Version 2
  lsOrphans: null,            // Einträge, die nur im alten Ersatzspeicher (localStorage) liegen
  ui: {
    tab: 'workout',
    statsTab: 'overview',     // overview | week | exercises | exercise | muscles | sessions
    body: { page: null, range: '8W', limit: 40, muscle: null, muscleRange: 'week' },
    plan: { page: 'week', splitId: null, exId: null },   // week | day | library | exercise
    nutri: { tab: 'track', date: null, goalHistOpen: false, filter: 'all', range: '7', from: null, to: null, metric: 'kcal', bar: null, listLimit: 14 },
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    prog: {
      exerciseId: null, filter: null, metric: 'e1rm', range: '3M', listLimit: 20,
      weekMonday: null, compareMode: 'prev', compareMonday: null, exFilter: 'all'
    }
  }
};

/* ---------- Indizes --------------------------------------------------------
   Vorher wurde bei jedem Rendern für jede Übung der komplette Verlauf linear
   durchsucht. Die Indizes werden nur neu aufgebaut, wenn sich Daten ändern. */
export const Idx = {
  dirty: true,
  exById: new Map(),
  machById: new Map(),
  machByEx: new Map(),
  sessByDate: new Map(),
  perf: new Map(),      // "exId|machId" → [{date, sessionId, sets}] (neueste zuerst)
  usedByEx: new Map(),  // exId → [{date, machineId}] (neueste zuerst)
  firstLogDate: null,

  touch() { this.dirty = true; },

  ensure() {
    if (!this.dirty) return;
    this.exById = new Map(S.exercises.map((e) => [e.id, e]));
    this.machById = new Map(S.machines.map((m) => [m.id, m]));
    this.machByEx = new Map();
    for (const m of S.machines) {
      if (!this.machByEx.has(m.exerciseId)) this.machByEx.set(m.exerciseId, []);
      this.machByEx.get(m.exerciseId).push(m);
    }
    for (const list of this.machByEx.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'de'));

    this.sessByDate = new Map();
    this.perf = new Map();
    this.usedByEx = new Map();
    this.firstLogDate = null;
    for (const sess of S.sessions) { // S.sessions ist absteigend sortiert
      if (!this.sessByDate.has(sess.date)) this.sessByDate.set(sess.date, []);
      this.sessByDate.get(sess.date).push(sess);
      if (!this.firstLogDate || sess.date < this.firstLogDate) this.firstLogDate = sess.date;
      const mergedInSess = new Map();
      for (const entry of sess.entries) {
        const real = realSets(entry);
        if (!real.length) continue; // Einträge ohne Werte liefern keine Vorwerte
        const key = `${entry.exerciseId}|${entry.machineId}`;
        if (!mergedInSess.has(key)) {
          const rec = { date: sess.date, sessionId: sess.id, splitName: sess.splitName, sets: [] };
          mergedInSess.set(key, rec);
          if (!this.perf.has(key)) this.perf.set(key, []);
          this.perf.get(key).push(rec);
          if (!this.usedByEx.has(entry.exerciseId)) this.usedByEx.set(entry.exerciseId, []);
          this.usedByEx.get(entry.exerciseId).push({ date: sess.date, machineId: entry.machineId });
        }
        mergedInSess.get(key).sets.push(...real);
      }
    }
    this.dirty = false;
  },

  ex(id) { this.ensure(); return this.exById.get(id) || null; },
  mach(id) { this.ensure(); return this.machById.get(id) || null; },
  machinesOf(exId) { this.ensure(); return this.machByEx.get(exId) || []; },
  sessionsOn(date) { this.ensure(); return this.sessByDate.get(date) || []; },
  perfList(exId, machId) { this.ensure(); return this.perf.get(`${exId}|${machId}`) || []; },
  usedList(exId) { this.ensure(); return this.usedByEx.get(exId) || []; },
  firstLog() { this.ensure(); return this.firstLogDate; }
};

export function sortSessions() {
  S.sessions.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
}

export function normalizeSplitOrder() {
  S.splits.forEach((s, i) => { s.order = i + 1; });
}

/** Sortierung der alten Version (Wochentag aus ID/Name, dann order) – nur für die einmalige Übernahme. */
function legacyWeekdayRank(split) {
  const id = String(split.id || '').toLowerCase();
  const name = String(split.name || '').toLowerCase();
  if (id === 'day_mon_push' || name.startsWith('montag')) return 1;
  if (id === 'day_tue_pull' || name.startsWith('dienstag')) return 2;
  if (id === 'day_wed_rest' || name.startsWith('mittwoch')) return 3;
  if (id === 'day_thu_legs' || name.startsWith('donnerstag')) return 4;
  if (id === 'day_fri_shoulders_arms' || name.startsWith('freitag')) return 5;
  if (id === 'day_weekend_rest' || name.startsWith('samstag')) return 6;
  if (name.startsWith('sonntag')) return 7;
  return typeof split.order === 'number' ? split.order : 50;
}
export function legacySortSplits(list) {
  const pos = new Map(list.map((s, i) => [s, i]));
  list.sort((a, b) => (legacyWeekdayRank(a) - legacyWeekdayRank(b)) || ((a.order || 99) - (b.order || 99)) || (pos.get(a) - pos.get(b)));
}

/* ---------- Normalisierung --------------------------------------------------
   Macht aus beliebigen (alten, importierten, beschädigten) Datensätzen saubere
   Objekte – oder null, wenn ein Datensatz nicht zu retten ist. */
export const str = (v, fallback = '') => (typeof v === 'string' ? v : (v === null || v === undefined ? fallback : String(v)));

/** Muskelgruppe nach dem Namen, das Erste gilt. „Drücken“ enthält „rücken“, „Flat“ enthält „lat“: deshalb die genauen Grenzen. */
const NAME_HINTS = [
  // Steht der Muskel selbst im Namen, gilt er: „Trizepsdrücken über Kopf“
  ['Beine', /bein[- ]?bi[zc]eps|oberschenkel|\bleg bi[zc]ep|femoris/],
  ['Trizeps', /trizeps|tricep/],
  ['Bizeps', /bizeps|bicep/],
  ['Po', /glute|gesäß|\bpo\b|\bpo-?maschine/],
  // Zusammengesetzte Namen, bei denen ein einzelnes Wort in die falsche Gruppe führt
  ['Rücken', /zum bauch|latdrück|straight.?arm|back extension|schulterheben/],
  ['Po', /pull[- ]?through|cable kickback|hip[- ]?thrust|hüftheb|hüftstoß|hüftstreck|beckenheb|abdu[kc]t/],
  ['Trizeps', /\beng(?:es|er)? bank|bankdrücken,? .*\b(?:eng|schmal)|schmales bank|close[- ]?grip bench|bench.*close[- ]?grip|stirndrück|overhead ext|\bjm press/],
  ['Brust', /(?:brust|chest)[- ]?dips?|dips? (?:brust|chest)|svend|über kreuz/],
  ['Beine', /nordic|hip adduct|kreuzheben,? gestreckt|gestrecktes kreuz/],
  ['Schultern', /rear delt|(?:reverse|hintere|umgekehrte?).*(?:fly|flies|pec|flieg|schulter)|(?:fly|flies|butterfly|fliegende),? (?:reverse|rückw|vorgebeugt|hinten)|vorgebeugt.*(?:fliegend|seitheb)|frontdrück|landmine press|(?:hantel|schulter)drücken,? stehend|(?:über|over) ?(?:kopf|head) ?(?:drück|press)|drücken über ?kopf|push[- ]press|seated dumbbell press/],
  ['Bauch', /bauch|crunch|\bcore|\babs?\b|plank|unterarmstütz|seitstütz|russian[- ]twist|mountain[- ]?climb|sit[- ]?ups?|v-ups?|beinheben|knieheben|(?:leg|knee)[- ]?raise|wood ?chop|holzhack|dead ?bug|käfer|klappmesser|hollow|toes to bar|captain|pallof|seitbeug|side bend|rumpf/],
  // Bewegungen und Geräte
  ['Beine', /bein|squat|kniestreck|kniebeug|\bleg|quad|hamstring|wade|\bcal(?:f|ves)|addu[kc]t|\bhack|ausfallschritt|lunge|bulgari|rumänisch|romanian|\brdl\b|step[- ]?ups?|box jump|good[- ]?morning/],
  ['Trizeps', /push[- ]?down|press[- ]?down|dips?\b|french|skull|kickback/],
  ['Bizeps', /curl/],
  ['Schultern', /schulter|shoulder|seite?n?heb|frontheb|(?:lateral|lat|front|side|y|lu)[- ]raise|face[- ]?pull|military|overhead|\bohp\b|überkopf|nackendrück|arnold|aufrechtes rudern|upright/],
  ['Rücken', /ruder|\brow|klimm|pull|chin[- ]?ups?|\blat(?!eral)|überz[uü]g|überzieh|(?:^|[^d])rücken|kreuzheb|deadlift|\bt-?bar|hyperext|shrug/],
  ['Brust', /brust|chest|bankdrück|schrägbank|flachbank|bench|fly|flies|fliegend|cross[- ]?over|\bpec|liegest|push[- ]?ups?|drücken|\bpress\b/]
];
export function inferCategory(name) {
  const n = String(name || '').toLowerCase();
  const hit = NAME_HINTS.find(([, re]) => re.test(n));
  return hit ? hit[0] : 'Sonstiges';
}

const TARGET_CATEGORY_IDS = TARGET_CATEGORIES.map((c) => c.id);

export function normSecondaryCategories(list, primaryCategory) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list) {
    const s = str(id).trim();
    if (!s || s === primaryCategory || !TARGET_CATEGORY_IDS.includes(s) || out.includes(s)) continue;
    out.push(s);
  }
  return out;
}

export function normExercise(x) {
  if (!x || typeof x !== 'object' || !x.id) return null;
  const name = str(x.name).trim() || 'Übung';
  const category = CATEGORY_IDS.includes(x.category) ? x.category : inferCategory(name);
  const bw = readBwFields(x);
  const sec = normSecondaryCategories(x.secondaryCategories, category);
  const out = { ...x, id: str(x.id), name, category };
  delete out.bodyweight; delete out.bwPct; delete out.bwClothingKg; delete out.bwBelt;
  delete out.secondaryCategories;
  if (sec.length) out.secondaryCategories = sec;
  if (bw && bw.enabled) {
    out.bodyweight = true;
    out.bwPct = bw.pct;
    out.bwClothingKg = bw.clothingKg;
    out.bwBelt = bw.belt;
  }
  return out;
}

export function normMachine(m) {
  if (!m || typeof m !== 'object' || !m.id || !m.exerciseId) return null;
  const name = str(m.name).trim() || 'Standard-Gerät';
  let unit = m.unit;
  if (unit !== 'kg' && unit !== 'pin') {
    const low = name.toLowerCase();
    unit = (low.includes('pin') || low.includes('kabel')) ? 'pin' : 'kg';
  }
  const bw = unit === 'pin' ? null : readBwFields(m);
  const out = { ...m, id: str(m.id), exerciseId: str(m.exerciseId), name, setupNote: str(m.setupNote), unit };
  delete out.bodyweight; delete out.bwPct; delete out.bwClothingKg; delete out.bwBelt;
  if (bw && bw.enabled) {
    out.bodyweight = true;
    out.bwPct = bw.pct;
    out.bwClothingKg = bw.clothingKg;
    out.bwBelt = bw.belt;
  } else if (bw && !bw.enabled) {
    out.bodyweight = false;
  }
  return out;
}

function normSplitItem(it) {
  if (!it || typeof it !== 'object' || !it.exerciseId) return null;
  const targetSets = clamp(parseInt(it.targetSets, 10) || 2, 1, 20);
  return {
    ...it,
    exerciseId: str(it.exerciseId),
    labelOverride: str(it.labelOverride),
    targetSets,
    targetRepRange: str(it.targetRepRange) || `${targetSets} WS`,
    defaultMachineId: str(it.defaultMachineId)
  };
}

export function normSplit(s, idx = 0) {
  if (!s || typeof s !== 'object' || !s.id) return null;
  const out = {
    ...s,
    id: str(s.id),
    order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx + 1,
    name: str(s.name).trim() || 'Trainingstag',
    isRest: Boolean(s.isRest),
    items: (Array.isArray(s.items) ? s.items : []).map(normSplitItem).filter(Boolean),
    ...(s.past === undefined ? {} : { past: (Array.isArray(s.past) ? s.past : []).filter((p) => p && p.d >= 0 && p.d <= 7 && typeof p.until === 'string') })
  };

  // Hilfsfelder für Planänderungen nur, wenn sie brauchbar sind (planBase gab es nur in 4.21.0)
  delete out.planBase;
  if (s.planUndo && Array.isArray(s.planUndo.days) && Array.isArray(s.planUndo.past)) out.planUndo = { ...s.planUndo, since: s.planUndo.since || {} }; else delete out.planUndo;
  if (!s.planLost || !Array.isArray(s.planLost.days)) delete out.planLost;
  return out;
}


/**
 * Sätze ohne Wiederholungen („0 × 0“) stammen aus dem alten „mit Vorwerten abhaken“, wenn es
 * keine Vorwerte gab. Sie bleiben gespeichert (nichts wird verworfen), zählen aber nirgends
 * mit und werden nicht als Wert angezeigt – siehe isRealSet().
 */
export function normSet(s) {
  if (!s || typeof s !== 'object') return null;
  const weight = parseNum(s.weight);
  const reps = parseNum(s.reps);
  const type = SET_TYPES.includes(s.type) ? s.type : 'normal';
  const bwSetBase = parseNum(s.bwBase);
  const bwSetExtra = parseNum(s.bwExtra);
  const drops = (type === 'dropset' && Array.isArray(s.drops) ? s.drops : [])
    .map((d) => {
      const dw = parseNum(d && d.weight);
      const dr = parseNum(d && d.reps);
      if (dw === null || dr === null || !(dr > 0)) return null;
      const outD = { weight: dw, reps: dr };
      const dBase = parseNum(d && d.bwBase);
      const dExtra = parseNum(d && d.bwExtra);
      if (dBase !== null && dBase >= 0 && dExtra !== null) {
        outD.bwBase = Math.round(dBase * 100) / 100;
        outD.bwExtra = Math.round(dExtra * 100) / 100;
      }
      return outD;
    })
    .filter(Boolean);
  const out = {
    weight: weight === null ? 0 : weight,
    reps: reps === null || reps < 0 ? 0 : reps,
    type,
    partials: Math.max(0, parseInt(s.partials, 10) || 0),
    drops
  };
  if (bwSetBase !== null && bwSetBase >= 0 && bwSetExtra !== null) {
    out.bwBase = Math.round(bwSetBase * 100) / 100;
    out.bwExtra = Math.round(bwSetExtra * 100) / 100;
  }
  return out;
}
export function normEntry(e) {
  if (!e || typeof e !== 'object' || !e.exerciseId) return null;
  const sets = (Array.isArray(e.sets) ? e.sets : []).map(normSet).filter(Boolean);
  if (!sets.length) return null;
  const out = { exerciseId: str(e.exerciseId), machineId: str(e.machineId), sets };
  if (typeof e.exerciseName === 'string' && e.exerciseName) out.exerciseName = e.exerciseName;
  if (typeof e.machineName === 'string' && e.machineName) out.machineName = e.machineName;
  if (e.unit === 'kg' || e.unit === 'pin') out.unit = e.unit;
  if (CATEGORY_IDS.includes(e.category)) {           // Momentaufnahme einer gelöschten Übung
    out.category = e.category;
    const also = (Array.isArray(e.secondaryCategories) ? e.secondaryCategories : []).filter((c) => TARGET_CATEGORY_IDS.includes(c) && c !== e.category);
    if (also.length) out.secondaryCategories = also;
  }
  return out;
}

export function normSession(s) {
  if (!s || typeof s !== 'object' || !s.id || !isValidIso(s.date)) return null;
  const entries = (Array.isArray(s.entries) ? s.entries : []).map(normEntry).filter(Boolean);
  const out = {
    id: str(s.id),
    date: s.date,
    timestamp: Number.isFinite(Number(s.timestamp)) ? Number(s.timestamp) : isoTs(s.date),
    splitId: str(s.splitId),
    splitName: str(s.splitName).trim() || (s.isRestDay ? 'Pausentag' : 'Training'),
    isRestDay: Boolean(s.isRestDay),
    entries
  };
  if (Number.isFinite(Number(s.duration)) && Number(s.duration) > 0) out.duration = Math.round(Number(s.duration));
  if (s.demo === true) out.demo = true;
  // Trainingstag ohne Training: bewusst ausgelassen („skip“) oder krank („sick“) – nur bei Tagen ohne Sätze
  if (out.isRestDay && SKIP_KINDS.includes(s.skipKind)) out.skipKind = s.skipKind;
  return out;
}

export function dedupeById(list) {
  const seen = new Set();
  return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}

/* ---- Entwürfe ---- */
function normDraftSet(s) {
  const src = s && typeof s === 'object' ? s : {};
  const type = SET_TYPES.includes(src.type) ? src.type : 'normal';
  const toField = (v) => (v === null || v === undefined || v === '' ? '' : (typeof v === 'number' ? numToInput(v) : String(v)));
  return {
    sid: str(src.sid) || uid('s'),
    weight: toField(src.weight),
    reps: toField(src.reps),
    type,
    partials: (src.partials === null || src.partials === undefined || src.partials === '') ? null : clamp(parseInt(src.partials, 10) || 0, 0, 5),
    drops: (Array.isArray(src.drops) ? src.drops : []).map((d) => ({ weight: toField(d && d.weight), reps: toField(d && d.reps) })),
    completed: Boolean(src.completed),
    ...(src.completed && Number.isFinite(src.at) && src.at > 0 ? { at: src.at } : {})   // Zeitpunkt des Hakens, nur im Entwurf (Pause)
  };
}

export function normDraft(d) {
  if (!d || typeof d !== 'object' || !isValidIso(d.date)) return null;
  const out = {
    splitId: str(d.splitId),
    splitName: str(d.splitName) || 'Training',
    isRest: Boolean(d.isRest),
    ...(d.free ? { free: true } : {}),          // „Freies Training“ gewählt: leer anfangen statt Pausentag
    date: d.date,
    entries: (Array.isArray(d.entries) ? d.entries : []).filter((e) => e && e.exerciseId).map((e) => ({
      entryId: str(e.entryId) || uid('ent'),
      exerciseId: str(e.exerciseId),
      labelOverride: str(e.labelOverride),
      targetRepRange: str(e.targetRepRange),
      targetSets: clamp(parseInt(e.targetSets, 10) || 2, 1, 20),
      machineId: str(e.machineId),
      // Momentaufnahme für gelöschte Geräte (sonst würden z. B. Pin-Werte nach einem Neustart als kg gespeichert)
      ...(typeof e.machineName === 'string' && e.machineName ? { machineName: e.machineName } : {}),
      ...(e.unit === 'kg' || e.unit === 'pin' ? { unit: e.unit } : {}),
      ...(CATEGORY_IDS.includes(e.category) ? { category: e.category, secondaryCategories: normSecondaryCategories(e.secondaryCategories, e.category) } : {}),
      ...(e.bwLegacyRaw ? { bwLegacyRaw: true } : {}),
      ...(Number.isFinite(Number(e.bwBaseSnapshot)) && Number(e.bwBaseSnapshot) > 0 ? { bwBaseSnapshot: Number(e.bwBaseSnapshot) } : {}),
      sets: (Array.isArray(e.sets) ? e.sets : []).map(normDraftSet)
    }))
  };
  if (d.editingSessionId) out.editingSessionId = str(d.editingSessionId);
  if (d.editDirty) out.editDirty = true;
  if (Number.isFinite(d.duration) && d.duration > 0) out.duration = Math.round(d.duration);
  if (Number.isFinite(d.timerStartedAt) && d.timerStartedAt > 0) out.timerStartedAt = d.timerStartedAt;
  if (Number.isFinite(d.timerElapsed) && d.timerElapsed > 0) out.timerElapsed = Math.round(d.timerElapsed);
  if (d.timerManual) out.timerManual = true;
  if (d.timerIdle) out.timerIdle = true;
  if (d.sinceEntryId) out.sinceEntryId = str(d.sinceEntryId);              // bei welcher Übung der Satz-Timer steht
  if (typeof d.openId === 'string') out.openId = d.openId;
  if (Number.isFinite(d.viewTs)) out.viewTs = d.viewTs;
  // Entwürfe der alten Version kennen „touched“ nicht: dort zählt, ob etwas eingetragen wurde
  out.legacy = typeof d.touched !== 'boolean';
  out.touched = out.legacy ? draftHasInput(out) : d.touched;
  return out;
}

export const setHasInput = (s) =>
  s.weight !== '' || s.reps !== '' || s.completed || (s.partials !== null && s.partials > 0) ||
  (s.drops || []).some((d) => d.weight !== '' || d.reps !== '');
export const entryHasInput = (e) => (e.sets || []).some(setHasInput);
const draftHasInput = (d) => (d.entries || []).some(entryHasInput);

/* ---------- Laden ---------------------------------------------------------- */
export async function loadState() {
  await Storage.init();
  Storage.syncRev();      // ab hier gilt: was andere Fenster später schreiben, fällt als „geändert“ auf

  const [exercises, machines, splits, sessions, initialized, draftsMap, savedTargets, lastBackupAt, savedDraft, appVersion, preUpdate] = await Promise.all([
    Storage.getAll('exercises'),
    Storage.getAll('machines'),
    Storage.getAll('splits'),
    Storage.getAll('sessions'),
    Storage.getMeta('initialized'),
    Storage.getMeta('draftsMap'),
    Storage.getMeta('volumeTargets'),
    Storage.getMeta('lastBackupAt'),
    Storage.getMeta('activeDraft'),
    Storage.getMeta('appVersion'),
    Storage.getMeta('preUpdateSnapshot')
  ]);

  const hasAnyData = exercises.length > 0 || machines.length > 0 || splits.length > 0 || sessions.length > 0;

  // Allererster Start der Version 2 auf einem Gerät mit vorhandenen Daten:
  // den unveränderten Stand der alten Version als Sicherung ablegen, BEVOR irgendetwas
  // normalisiert oder geschrieben wird. Sie lässt sich unter „Daten“ exportieren oder
  // zurückspielen. (Die alte Version ignoriert diesen zusätzlichen Eintrag.)
  let snapshot = preUpdate && typeof preUpdate === 'object' ? preUpdate : null;
  if (!appVersion && hasAnyData && !snapshot) {
    snapshot = {
      takenAt: Date.now(),
      payload: {
        app: BACKUP_APP_ID, version: 8, exportedAt: new Date().toISOString(),
        data: { exercises, machines, splits, sessions, drafts: draftsMap || {}, volumeTargets: savedTargets || {} },
        activeDraft: savedDraft || null
      }
    };
    await Storage.setMeta('preUpdateSnapshot', snapshot).catch((e) => console.warn('[IRONLOG] Sicherung vor Update nicht möglich:', e));
  }
  if (snapshot && snapshot.payload && snapshot.payload.data) {
    const d = snapshot.payload.data;
    S.preUpdate = { takenAt: snapshot.takenAt, sessions: (d.sessions || []).length, exercises: (d.exercises || []).length };
  }
  if (appVersion !== APP_VERSION) Storage.bg(Storage.setMeta('appVersion', APP_VERSION));

  if (!initialized && !hasAnyData) {
    // Allererster Start: Start-Plan anlegen.
    S.exercises = clone(INITIAL_EXERCISES);
    S.machines = clone(INITIAL_MACHINES);
    S.splits = clone(INITIAL_SPLITS);
    S.sessions = [];
    S.drafts = {};
    S.volumeTargets = { ...DEFAULT_VOLUME_TARGETS };
    normalizeSplitOrder();
    await Storage.replaceStores({ exercises: S.exercises, machines: S.machines, splits: S.splits, sessions: [] });
    await Storage.setMeta('volumeTargets', S.volumeTargets);
    await Storage.setMeta('initialized', true);
  } else {
    const repairs = { exercises: [], machines: [] };

    S.exercises = dedupeById(exercises.map((x) => {
      const n = normExercise(x);
      if (n && n.category !== x.category) repairs.exercises.push(n);
      return n;
    }).filter(Boolean));

    S.machines = dedupeById(machines.map((m) => {
      const n = normMachine(m);
      if (n && n.unit !== m.unit) repairs.machines.push(n);
      return n;
    }).filter(Boolean));

    // Jede Übung besitzt mindestens ein Gerät (Invariante der App).
    const withMachine = new Set(S.machines.map((m) => m.exerciseId));
    for (const ex of S.exercises) {
      if (!withMachine.has(ex.id)) {
        const fallback = { id: uid('m'), exerciseId: ex.id, name: 'Standard-Gerät', setupNote: '', unit: 'kg' };
        S.machines.push(fallback);
        repairs.machines.push(fallback);
      }
    }

    const storedOrder = new Map(splits.filter((s) => s && typeof s === 'object').map((s) => [str(s.id), s.order]));
    S.splits = dedupeById(splits.map(normSplit).filter(Boolean)).sort((a, b) => a.order - b.order);
    if (!appVersion) {
      // Die alte Version sortierte den Plan bei jeder Anzeige nach Wochentag – gespeichert war teils
      // eine andere Reihenfolge. Einmalig übernehmen, was die Nutzer tatsächlich gesehen haben.
      legacySortSplits(S.splits);
    }
    normalizeSplitOrder();
    // Die gespeicherten Positionen müssen lückenlos 1…n sein: spätere Änderungen schreiben nur noch einzelne Tage.
    // Lücken oder Doppelte (z. B. nach einem in der alten Version gelöschten Tag) würden sonst nach einem Neustart
    // die Reihenfolge verändern – deshalb einmal alle Tage mit bereinigter Position zurückschreiben.
    if (S.splits.some((s) => storedOrder.get(s.id) !== s.order)) Storage.bg(Storage.putMany('splits', S.splits));
    if (!S.splits.length) {
      const fallbackSplit = { id: uid('day'), order: 1, name: 'Training', isRest: false, items: [] };
      S.splits = [fallbackSplit];
      Storage.bg(Storage.putOne('splits', fallbackSplit));
    }
    normalizeSplitOrder();

    S.sessions = dedupeById(sessions.map(normSession).filter(Boolean));
    S.volumeTargets = { ...DEFAULT_VOLUME_TARGETS, ...(savedTargets && typeof savedTargets === 'object' ? savedTargets : {}) };

    // Nur Entwürfe mit echten Eingaben behalten (alte Version legte beim
    // bloßen Durchblättern der Tage leere Entwürfe ab, die nie aufgeräumt wurden).
    S.drafts = {};
    Persist.aliases = {};
    if (draftsMap && typeof draftsMap === 'object') {
      for (const [storedKey, value] of Object.entries(draftsMap)) {
        const d = normDraft(value);
        if (!d || d.editingSessionId || !d.touched) continue;
        const key = draftKey(d.date, d.splitId);
        S.drafts[key] = d;
        if (storedKey !== key) Persist.aliases[storedKey] = key;
      }
    }

    if (repairs.exercises.length) Storage.bg(Storage.putMany('exercises', repairs.exercises));
    if (repairs.machines.length) Storage.bg(Storage.putMany('machines', repairs.machines));
    if (!initialized) Storage.bg(Storage.setMeta('initialized', true));
  }

  S.lastBackupAt = Number.isFinite(lastBackupAt) ? lastBackupAt : null;
  sortSessions();
  Idx.touch();
  Persist.markSynced();   // bis hierher entspricht S.drafts dem gespeicherten Stand; alles Weitere sind eigene Änderungen
  const saved = normDraft(savedDraft);
  const adopted = adoptNewerActiveDraft(saved);
  restoreView(saved);
  if (adopted) Persist.listNow([adopted]);   // den Abgleich gleich festschreiben (nur die Liste, nicht den offenen Entwurf)
  findLocalStorageOrphans();
}

/* ---------- Ersatzspeicher-Fund ----------------------------------------------
   Die alte Version wich bei einem Datenbank-Fehler still auf localStorage aus.
   Einträge aus so einer Sitzung waren beim nächsten normalen Start „weg“.
   Sie werden hier erkannt und unter „Daten“ zur Übernahme angeboten. */
function readLegacyLocalStorage(store) {
  try {
    const rawVal = localStorage.getItem(`ironlogtest_${store}`);
    const list = rawVal ? JSON.parse(rawVal) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) { return []; }
}

function findLocalStorageOrphans() {
  S.lsOrphans = null;
  if (Storage.mode !== 'idb') return;
  let dismissed = false;
  try { dismissed = localStorage.getItem('ironlogtest_ls_rescue_done') === '1'; } catch (_) { return; }
  if (dismissed) return;
  const known = new Set(S.sessions.map((s) => s.id));
  const sessions = dedupeById(readLegacyLocalStorage('sessions').map(normSession).filter(Boolean)).filter((s) => !known.has(s.id));
  if (!sessions.length) return;
  const exIds = new Set(S.exercises.map((e) => e.id));
  const mIds = new Set(S.machines.map((m) => m.id));
  S.lsOrphans = {
    sessions,
    exercises: dedupeById(readLegacyLocalStorage('exercises').map(normExercise).filter(Boolean)).filter((e) => !exIds.has(e.id)),
    machines: dedupeById(readLegacyLocalStorage('machines').map(normMachine).filter(Boolean)).filter((m) => !mIds.has(m.id))
  };
}

/** Übernimmt die gefundenen Einträge zusätzlich in die Datenbank (es wird nichts ersetzt). */
export function adoptLocalStorageOrphans() {
  const o = S.lsOrphans;
  if (!o) return 0;
  const usedEx = new Set(o.sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)));
  const usedM = new Set(o.sessions.flatMap((s) => s.entries.map((e) => e.machineId)));
  const exercises = o.exercises.filter((e) => usedEx.has(e.id));
  const machines = o.machines.filter((m) => usedM.has(m.id) && (exercises.some((e) => e.id === m.exerciseId) || S.exercises.some((e) => e.id === m.exerciseId)));
  S.exercises.push(...exercises);
  S.machines.push(...machines);
  S.sessions.push(...o.sessions);
  sortSessions();
  Idx.touch();
  Storage.bg(Promise.all([
    Storage.putMany('exercises', exercises),
    Storage.putMany('machines', machines),
    Storage.putMany('sessions', o.sessions)
  ]));
  try { localStorage.setItem('ironlogtest_ls_rescue_done', '1'); } catch (_) { /* egal */ }
  S.lsOrphans = null;
  return o.sessions.length;
}

export function dismissLocalStorageOrphans() {
  try { localStorage.setItem('ironlogtest_ls_rescue_done', '1'); } catch (_) { /* egal */ }
  S.lsOrphans = null;
}

/* ---------- Speichern des Entwurfs ----------------------------------------- */
export const Persist = {
  pending: false,
  frozen: false,   // true, sobald eine Sicherung zurückgespielt wurde: bis zum Neuladen darf nichts mehr darüberschreiben
  _timer: null,
  _synced: {},     // Entwürfe, wie sie zuletzt an die Datenbank übergeben wurden (Schlüssel → JSON)
  _retry: new Set(), // Schlüssel aus fehlgeschlagenen Schreibvorgängen – werden beim nächsten Mal erneut gesendet
  aliases: {},     // abweichend gespeicherter Schlüssel → eigener Schlüssel (nur bei ungewöhnlichen Altdaten)

  /** Den aktuellen Stand der Entwürfe als „entspricht der Datenbank“ merken. */
  markSynced() {
    this._synced = Object.fromEntries(Object.entries(S.drafts).map(([k, d]) => [k, JSON.stringify(d)]));
  },

  /** Was hat DIESES Fenster seit dem letzten Abgleich an den Entwürfen geändert? */
  _changes() {
    const now = Object.fromEntries(Object.entries(S.drafts).map(([k, d]) => [k, JSON.stringify(d)]));
    const changes = {};
    for (const k of Object.keys(now)) if (now[k] !== this._synced[k]) changes[k] = S.drafts[k];
    for (const k of Object.keys(this._synced)) if (!(k in now)) changes[k] = null;
    for (const k of this._retry) if (!(k in changes)) changes[k] = k in S.drafts ? S.drafts[k] : null;
    for (const [storedKey, key] of Object.entries(this.aliases)) {
      if (key in changes) { changes[storedKey] = null; delete this.aliases[storedKey]; }
    }
    return { changes, now };
  },

  /* „beforeunload“ ist der letzte Moment, in dem eine Seite beim Neuladen oder Schließen noch sicher schreiben
     kann. Der Listener hängt nur, solange wirklich etwas Ungespeichertes anliegt – ein dauerhafter Listener
     würde die Seite in manchen Browsern vom schnellen Zurück-Cache ausschließen. */
  _unloadWatched: false,
  _onUnload() { if (Persist.pending) Persist.draftNow(); },
  _watchUnload(on) {
    if (on === this._unloadWatched) return;
    this._unloadWatched = on;
    if (on) window.addEventListener('beforeunload', this._onUnload);
    else window.removeEventListener('beforeunload', this._onUnload);
  },

  /**
   * Entwurf demnächst sichern (bündelt schnelles Tippen).
   * Der offene Entwurf selbst geht sofort auf die Platte – ein einzelner, direkter Schreibvorgang je Eingabe.
   * So ist auch das zuletzt Getippte gesichert, wenn die Seite gleich darauf geschlossen, neu geladen oder
   * vom System angehalten wird. Gebündelt wird nur der aufwendigere Abgleich der Liste aller Entwürfe.
   */
  draftSoon() {
    if (this.frozen) return;
    this.pending = true;
    this._watchUnload(true);
    if (S.draft) {
      S.draft.viewTs = Date.now();
      if (!Storage.changedElsewhere()) {
        Storage.bg(Storage.saveActiveDraft(S.draft));
      }
    }
    clearTimeout(this._timer);
    this._timer = setTimeout(() => { this.draftNow(); }, 300);
  },

  /**
   * Einzelne Entwürfe sofort in die gespeicherte Liste schreiben, ohne den gespeicherten offenen Entwurf
   * anzufassen (Abgleich direkt nach dem Start, siehe adoptNewerActiveDraft).
   */
  listNow(keys) {
    if (this.frozen) return Promise.resolve();
    const changes = {};
    for (const k of keys) {
      if (!(k in S.drafts)) continue;
      changes[k] = S.drafts[k];
      this._synced[k] = JSON.stringify(S.drafts[k]);
    }
    const sent = Object.keys(changes);
    if (!sent.length) return Promise.resolve();
    return Storage.bg(Storage.mergeDrafts(changes).then(
      () => { for (const k of sent) this._retry.delete(k); },
      (err) => { for (const k of sent) this._retry.add(k); throw err; }
    ));
  },

  /**
   * Entwurf sofort sichern (Satz abgehakt, Tag gewechselt, App geht in den Hintergrund …).
   * Geschrieben werden nur die eigenen Änderungen – Entwürfe, die ein anderes Fenster inzwischen
   * gespeichert hat, bleiben unberührt.
   */
  draftNow() {
    clearTimeout(this._timer);
    this._timer = null;
    this.pending = false;
    this._watchUnload(false);
    if (this.frozen || !S.draft) return Promise.resolve();
    S.draft.viewTs = Date.now();
    const { changes, now } = this._changes();
    this._synced = now;
    const keys = Object.keys(changes);
    // Wenn ein anderes Fenster inzwischen geschrieben hat, nur die eigenen geänderten Entwürfe in draftsMap
    // einarbeiten und activeDraft nur aktualisieren, wenn dieser Entwurf tatsächlich bearbeitet wurde.
    if (Storage.changedElsewhere()) {
      const writeJob = S.draft.touched || hasUnsavedEdits()
        ? Storage.saveDrafts(changes, S.draft)
        : Storage.mergeDrafts(changes);
      return Storage.bg(writeJob.then(
        // Kein syncRev(): die fremden Änderungen sind noch nicht geladen – resyncIfStale holt sie nach
        () => { for (const k of keys) this._retry.delete(k); },
        (err) => { for (const k of keys) this._retry.add(k); throw err; }
      ));
    }
    return Storage.bg(Storage.saveDrafts(changes, S.draft).then(
      () => { for (const k of keys) this._retry.delete(k); },
      (err) => { for (const k of keys) this._retry.add(k); throw err; }
    ));
  }
};
