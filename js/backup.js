/* Backup erstellen/prüfen/einspielen, Beispieldaten, Zurücksetzen. */

import {
  BACKUP_APP_ID, BACKUP_VERSION, CATEGORY_IDS, DEFAULT_VOLUME_TARGETS, INITIAL_EXERCISES, INITIAL_MACHINES,
  INITIAL_SPLITS
} from './constants.js';
import { todayIso, addDays, isoTs, uid, clone } from './utils.js';
import { Storage } from './storage.js';
import { normTemplateList } from './meal-templates.js';
import { exerciseName, machineName, unitOf, draftKey, openDay } from './training-logic.js';
import {
  S, Idx, sortSessions, legacySortSplits, normExercise, normMachine, normSplit, normSession, dedupeById, normDraft,
  Persist
} from './state.js';
import { normFood, normNutriEntry, normGoalList } from './nutrition-logic.js';
import { normWeightList, normWeightGoals, normBodyProfile } from './body-logic.js';
import {
  normCreatineList, DAILY_CREATINE_ID, defaultDailies, normDailyList, normDailyLog, Nutri
} from './nutrition-store.js';

/* ---------- Backup ---------------------------------------------------------- */
export function buildBackupPayload() {
  return {
    app: BACKUP_APP_ID,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      exercises: S.exercises,
      machines: S.machines,
      splits: S.splits,
      sessions: S.sessions,
      drafts: S.drafts,
      volumeTargets: S.volumeTargets,
      ...(Nutri.loaded ? { nutrition: { foods: Nutri.foods, entries: Nutri.log, goals: Nutri.goals, weights: Nutri.weights, profile: Nutri.profile, weightGoals: Nutri.weightGoals, ...(Nutri.templates.length ? { templates: Nutri.templates } : {}), ...(Nutri.creatine.length ? { creatine: Nutri.creatine } : {}), dailies: Nutri.dailies, ...(Object.keys(Nutri.dailyLog).length ? { dailyLog: Nutri.dailyLog } : {}) } } : {})
    }
  };
}

/**
 * Prüft ein Backup, bevor irgendetwas überschrieben wird.
 * Rückgabe: { ok: true, data, counts, dropped } oder { ok: false, error }
 */
/**
 * JSON lesen; klappt es nicht, ein zweiter Versuch ohne Zeilenumbrüche. Backups sind kompakt (ohne Umbrüche),
 * in Teilen kopiert und in einer Notiz zusammengesetzt landet aber oft ein Umbruch mitten in einem Wert.
 */
export function parseJsonLenient(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch (first) {
    try { return JSON.parse(t.replace(/[\r\n\u2028\u2029]+/g, '')); } catch (_) { throw first; }
  }
}

export function parseBackup(jsonStr) {
  if (!jsonStr || !String(jsonStr).trim()) return { ok: false, error: 'Bitte Backup-Daten einfügen.' };
  let parsed;
  try { parsed = parseJsonLenient(jsonStr); } catch (e) {
    return { ok: false, error: 'Das ist kein IRONLOG-Backup oder es ist unvollständig. Bitte die ganze Datei oder den kompletten Text nehmen.' };
  }
  const src = parsed && typeof parsed === 'object' ? (parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed) : null;
  if (!src || !Array.isArray(src.exercises) || !Array.isArray(src.machines) || !Array.isArray(src.splits) || !Array.isArray(src.sessions)) {
    return { ok: false, error: 'Ungültiges Backup-Format: Übungen, Geräte, Plan oder Einheiten fehlen.' };
  }
  const exercises = dedupeById(src.exercises.map(normExercise).filter(Boolean));
  const exIds = new Set(exercises.map((e) => e.id));
  // Geräte ohne (noch vorhandene) Übung bleiben erhalten: der Verlauf braucht ihren Namen und ihre Einheit
  const machines = dedupeById(src.machines.map(normMachine).filter(Boolean));
  const splits = dedupeById(src.splits.map(normSplit).filter(Boolean)).sort((a, b) => a.order - b.order);
  // Erst Backups vor Version 9 kannten keine gespeicherte Reihenfolge – feste Schwelle (nicht BACKUP_VERSION)
  if (!(Number(parsed.version) >= 9)) legacySortSplits(splits);
  splits.forEach((sp) => { sp.items = sp.items.filter((it) => exIds.has(it.exerciseId)); });
  const sessions = dedupeById(src.sessions.map(normSession).filter(Boolean));
  if (!splits.length) return { ok: false, error: 'Das Backup enthält keinen Trainingsplan.' };

  const drafts = {};
  if (src.drafts && typeof src.drafts === 'object') {
    for (const value of Object.values(src.drafts)) {
      const d = normDraft(value);
      if (d && !d.editingSessionId && d.touched) drafts[draftKey(d.date, d.splitId)] = d;
    }
  }
  const volumeTargets = { ...DEFAULT_VOLUME_TARGETS };
  if (src.volumeTargets && typeof src.volumeTargets === 'object') {
    for (const c of CATEGORY_IDS) {
      const v = Number(src.volumeTargets[c]);
      if (Number.isFinite(v) && v >= 0) volumeTargets[c] = Math.round(v);
    }
  }
  // Ernährung (ab Backup-Version 10). Ältere Backups enthalten keine – dann bleiben die vorhandenen unverändert.
  let nutrition = null;
  let nutriDropped = 0;
  // Ein Objekt ohne die Kernlisten (von Hand bearbeitete oder fremde Datei) gilt als „keine Ernährung enthalten“ – sonst würde es alles leeren.
  if (src.nutrition && typeof src.nutrition === 'object' && !Array.isArray(src.nutrition)
      && ['foods', 'entries', 'goals'].some((k) => Array.isArray(src.nutrition[k]))) {
    const rawFoods = Array.isArray(src.nutrition.foods) ? src.nutrition.foods : [];
    const rawEntries = Array.isArray(src.nutrition.entries) ? src.nutrition.entries : [];
    const foods = dedupeById(rawFoods.map(normFood).filter(Boolean));
    const entries = dedupeById(rawEntries.map(normNutriEntry).filter(Boolean));
    // Körpergewicht ab 2.4 – fehlt es im Backup (ältere Fassung), bleibt das vorhandene unverändert
    const rawWeights = Array.isArray(src.nutrition.weights) ? src.nutrition.weights : null;
    const weights = rawWeights ? normWeightList(rawWeights) : null;
    // Größe/Geschlecht ab 2.8 – fehlt das Profil (ältere Fassung), bleibt das vorhandene unverändert
    const profile = src.nutrition.profile && typeof src.nutrition.profile === 'object' ? normBodyProfile(src.nutrition.profile) : null;
    // Gewichtsziele ab 3.4 – fehlen sie (ältere Fassung), bleiben die vorhandenen unverändert
    const weightGoals = src.nutrition.weightGoals && typeof src.nutrition.weightGoals === 'object' ? normWeightGoals(src.nutrition.weightGoals) : null;
    // Mahlzeiten-Vorlagen ab 4.0 – fehlen sie, bleiben vorhandene unverändert
    const templates = Array.isArray(src.nutrition.templates) ? normTemplateList(src.nutrition.templates) : null;
    // Daily Creatine Haken – fehlt die Liste in älteren Backups, bleibt Vorhandenes unverändert
    const creatine = Array.isArray(src.nutrition.creatine) ? normCreatineList(src.nutrition.creatine) : null;
    // Benutzerdefinierte Daily-Haken – fehlen sie in älteren Backups, bleiben vorhandene Daten unberührt
    const dailies = Array.isArray(src.nutrition.dailies) ? normDailyList(src.nutrition.dailies) : null;
    const dailyLog = src.nutrition.dailyLog && typeof src.nutrition.dailyLog === 'object' && !Array.isArray(src.nutrition.dailyLog)
      ? normDailyLog(src.nutrition.dailyLog) : null;
    nutrition = { foods, entries, goals: normGoalList(src.nutrition.goals), weights, profile, weightGoals, templates, creatine, dailies, dailyLog };
    nutriDropped = (rawFoods.length - foods.length) + (rawEntries.length - entries.length);
  }
  const dropped =
    (src.exercises.length - exercises.length) + (src.machines.length - machines.length) +
    (src.splits.length - splits.length) + (src.sessions.length - sessions.length) + nutriDropped;
  return {
    ok: true,
    data: { exercises, machines, splits, sessions, drafts, volumeTargets, nutrition },
    counts: {
      exercises: exercises.length, machines: machines.length, splits: splits.length, sessions: sessions.length,
      nutriEntries: nutrition ? nutrition.entries.length : null, foods: nutrition ? nutrition.foods.length : null,
      weights: nutrition && nutrition.weights ? nutrition.weights.length : null
    },
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    dropped
  };
}

/**
 * Spielt die automatische Sicherung des Standes vor dem Update unverändert zurück – Datensatz für
 * Datensatz, ohne jede Aufbereitung. Danach lädt die App neu und liest den Stand wie beim ersten Start.
 */
export async function restorePreUpdateSnapshot(snap) {
  const d = (snap && snap.payload && snap.payload.data) || null;
  if (!d || !Array.isArray(d.sessions) || !Array.isArray(d.exercises) || !Array.isArray(d.machines) || !Array.isArray(d.splits)) {
    throw new Error('Sicherung ist unvollständig');
  }
  // Ab hier schreibt die laufende App nichts mehr (auch nicht beim Verlassen der Seite) – sonst würde der
  // noch im Speicher liegende Entwurf die zurückgespielten Entwürfe überschreiben.
  Persist.frozen = true;
  Persist.pending = false;
  clearTimeout(Persist._timer);
  try {
    await Storage.replaceStores(
      { exercises: d.exercises, machines: d.machines, splits: d.splits, sessions: d.sessions },
      {
        draftsMap: d.drafts || {},
        volumeTargets: d.volumeTargets || {},
        activeDraft: snap.payload.activeDraft || null,
        appVersion: null // nächster Start behandelt den Stand wieder wie frisch aus der alten Version
      }
    );
  } catch (err) {
    Persist.frozen = false;
    throw err;
  }
}

export async function applyBackup(data) {
  // Alles vorbereiten, in EINEM Schritt speichern und erst danach den Arbeitsstand tauschen: schlägt das
  // Speichern fehl (z. B. Speicher voll), ist weder in der Datenbank noch auf dem Bildschirm etwas verändert.
  const machines = data.machines.slice();
  const withMachine = new Set(machines.map((m) => m.exerciseId));
  for (const ex of data.exercises) {
    // Invariante: jede Übung hat ein Gerät
    if (!withMachine.has(ex.id)) machines.push({ id: uid('m'), exerciseId: ex.id, name: 'Standard-Gerät', setupNote: '', unit: 'kg' });
  }
  data.splits.forEach((sp, i) => { sp.order = i + 1; });
  const drafts = data.drafts || {};
  const n = data.nutrition ? { ...data.nutrition } : null;
  // Seit es Dailys gibt, steht ihre Liste immer im Backup, leere Haken-Listen fehlen dagegen: Dann gab es keine Haken,
  // und die jetzigen dürfen nicht stehen bleiben
  if (n && n.dailies) {
    if (!n.dailyLog) n.dailyLog = n.creatine && n.creatine.length ? { [DAILY_CREATINE_ID]: [...n.creatine] } : {};
    if (!n.creatine) n.creatine = [...(n.dailyLog[DAILY_CREATINE_ID] || [])];
  }
  const legacyDailyLog = n && !n.dailyLog && n.creatine ? { ...Nutri.dailyLog, [DAILY_CREATINE_ID]: n.creatine } : null;
  const nutriMeta = n
    ? { nutriFoods: n.foods, nutriLog: n.entries, nutriGoals: n.goals,
        ...(n.weights ? { bodyWeights: n.weights } : {}),
        ...(n.profile ? { bodyProfile: n.profile } : {}),
        ...(n.weightGoals ? { weightGoals: n.weightGoals } : {}),
        ...(n.templates ? { nutriTemplates: n.templates } : {}),
        ...(n.creatine ? { nutriCreatine: n.creatine } : {}),
        ...(n.dailies ? { nutriDailies: n.dailies } : {}),
        ...(n.dailyLog ? { nutriDailyLog: n.dailyLog } : legacyDailyLog ? { nutriDailyLog: legacyDailyLog } : {}) }
    : {};
  await Storage.replaceStores(
    { exercises: data.exercises, machines, splits: data.splits, sessions: data.sessions },
    { volumeTargets: data.volumeTargets, draftsMap: drafts, activeDraft: null, initialized: true, ...nutriMeta }
  );
  if (n) {
    Nutri.foods = n.foods;
    Nutri.log = n.entries;
    Nutri.goals = n.goals;
    if (n.weights) Nutri.weights = n.weights;
    if (n.profile) Nutri.profile = n.profile;
    if (n.weightGoals) Nutri.weightGoals = n.weightGoals;
    if (n.templates) Nutri.templates = n.templates;
    if (n.creatine) Nutri.creatine = n.creatine;
    if (n.dailies) Nutri.dailies = n.dailies;
    if (n.dailyLog) Nutri.dailyLog = n.dailyLog;
    else if (legacyDailyLog) Nutri.dailyLog = legacyDailyLog;
    Nutri.loaded = true;
    Nutri.touch();
  }
  S.exercises = data.exercises;
  S.machines = machines;
  S.splits = data.splits;
  S.sessions = data.sessions;
  S.drafts = drafts;
  S.volumeTargets = data.volumeTargets;
  Persist.aliases = {};
  Persist.markSynced();
  sortSessions();
  Idx.touch();
  openDay(todayIso());
}

/* ---------- Werkzeuge ------------------------------------------------------- */
export const hasDemoSessions = () => S.sessions.some((s) => s.demo);

/** Beispiel-Verlauf (als Demo markiert, damit er sich wieder entfernen lässt). */
export function seedDemoSessions() {
  const today = todayIso();
  const has = (exId, mId) => Boolean(Idx.ex(exId) && Idx.mach(mId));
  const demo = [];
  const entry = (exerciseId, machineId, sets) => (has(exerciseId, machineId)
    ? { exerciseId, machineId, exerciseName: exerciseName(exerciseId), machineName: machineName(machineId), unit: unitOf(machineId), sets }
    : null);
  const add = (date, splitId, splitName, entries, offset) => {
    const list = entries.filter(Boolean);
    demo.push({
      id: uid('sess'), date, timestamp: isoTs(date) + offset, splitId, splitName,
      isRestDay: list.length === 0, entries: list, demo: true,
      ...(list.length ? { duration: (44 + ((offset * 7 + list.length * 3) % 18)) * 60 } : {})
    });
  };
  [12, 8, 5, 4, 3, 2, 1, 0].forEach((week, prog) => {
    const base = week * 7;
    add(addDays(today, -(base + 3)), 'day_mon_push', 'Montag – Push', [
      entry('ex_shoulder_press', 'm_sp_1', [
        { weight: 4, reps: 10, type: 'warmup', partials: 0, drops: [] },
        { weight: 7 + (prog > 4 ? 1 : 0), reps: 8 + (prog % 2), type: 'normal', partials: 1, drops: [] },
        { weight: 7 + (prog > 4 ? 1 : 0), reps: 7, type: 'normal', partials: 2, drops: [] }
      ]),
      entry('ex_chest_press', 'm_cp_1', [
        { weight: 8 + (prog > 3 ? 1 : 0), reps: 8, type: 'normal', partials: 0, drops: [] },
        { weight: 8 + (prog > 3 ? 1 : 0), reps: 7, type: 'normal', partials: 1, drops: [] }
      ])
    ], 1);
    add(addDays(today, -(base + 2)), 'day_tue_pull', 'Dienstag – Pull', [
      entry('ex_lat_pulldown', 'm_lp_1', [
        { weight: 9 + (prog > 3 ? 1 : 0), reps: 9, type: 'normal', partials: 1, drops: [] },
        { weight: 9 + (prog > 3 ? 1 : 0), reps: 8, type: 'dropset', partials: 1, drops: [{ weight: 6, reps: 7 }] }
      ])
    ], 2);
    add(addDays(today, -(base + 1)), 'day_wed_rest', 'Mittwoch – Pause', [], 3);
    add(addDays(today, -base), 'day_thu_legs', 'Donnerstag – Beine', [
      entry('ex_squat_legpress', 'm_sq_1', [
        { weight: 120, reps: 10, type: 'warmup', partials: 0, drops: [] },
        { weight: 190 + prog * 10, reps: 9, type: 'normal', partials: 0, drops: [] },
        { weight: 190 + prog * 10, reps: 8, type: 'normal', partials: 0, drops: [] }
      ])
    ], 4);
  });
  S.sessions.push(...demo);
  sortSessions();
  Idx.touch();
  Storage.bg(Storage.putMany('sessions', demo));
  return demo.length;
}

export function removeDemoSessions() {
  const ids = S.sessions.filter((s) => s.demo).map((s) => s.id);
  S.sessions = S.sessions.filter((s) => !s.demo);
  Idx.touch();
  Storage.bg(Storage.deleteMany('sessions', ids));
  return ids.length;
}

export async function clearAllSessions() {
  await Storage.replaceStores({ sessions: [] }, { draftsMap: {}, activeDraft: null });
  S.sessions = [];
  S.drafts = {};
  Persist.aliases = {};
  Persist.markSynced();
  Idx.touch();
  openDay(todayIso());
}

export async function factoryReset() {
  const next = { exercises: clone(INITIAL_EXERCISES), machines: clone(INITIAL_MACHINES), splits: clone(INITIAL_SPLITS) };
  next.splits.forEach((sp, i) => { sp.order = i + 1; });
  const targets = { ...DEFAULT_VOLUME_TARGETS };
  await Storage.replaceStores({ ...next, sessions: [] }, { volumeTargets: targets, draftsMap: {}, activeDraft: null, nutriFoods: [], nutriLog: [], nutriGoals: [], bodyWeights: [], bodyProfile: null, weightGoals: null, netAnalysisDraft: null, nutriTemplates: [], nutriCreatine: [], nutriDailies: null, nutriDailyLog: {}, seenChangelogV2: false, lastBackupAt: null });
  Nutri.netDraft = null; Nutri.foods = []; Nutri.log = []; Nutri.goals = []; Nutri.weights = []; Nutri.profile = normBodyProfile(null);
  Nutri.templates = []; Nutri.creatine = []; Nutri.dailies = defaultDailies(); Nutri.dailyLog = {}; Nutri.weightGoals = normWeightGoals(null); Nutri.loaded = true; Nutri.touch();
  S.exercises = next.exercises;
  S.machines = next.machines;
  S.splits = next.splits;
  S.sessions = [];
  S.drafts = {};
  S.volumeTargets = targets;
  S.lastBackupAt = null;
  Persist.aliases = {};
  Persist.markSynced();
  Idx.touch();
  openDay(todayIso());
}
