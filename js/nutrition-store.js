/* Speicher-Operationen Ernährung, Daily-Haken und das Objekt Nutri. */

import { DAY_MS, WEEKDAYS_SHORT } from './constants.js';
import { todayIso, isValidIso, addDays, weekdayOf, clamp, uid } from './utils.js';
import { Storage } from './storage.js';
import { MAX_TEMPLATES, normMealTemplate, normTemplateList } from './meal-templates.js';
import { dedupeById } from './state.js';
import {
  NUTRI_KEYS, normFood, withTypedCount, normNutriEntry, normGoal, isTrainingDay, normGoalList, normNetDraft
} from './nutrition-logic.js';
import {
  normWeight, mergeCheckins, normWeightList, normWeightGoals, withWeightTarget, normBodyProfile
} from './body-logic.js';
import { mergeNutritionImport } from './nutrition-import.js';

/* ---------- Speicher-Operationen (lesen → ändern → schreiben in einem Schritt) ---------- */
const upsertById = (list, items) => {
  const arr = Array.isArray(list) ? list.filter((x) => x && typeof x === 'object') : [];
  for (const it of items) {
    const i = arr.findIndex((x) => x.id === it.id);
    if (i >= 0) arr[i] = it; else arr.push(it);
  }
  return arr;
};
const plain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/**
 * Zwei Fenster: Nur was dieses Fenster geändert hat (Unterschied zwischen base und next), kommt in den gespeicherten
 * Stand cur. Alles andere bleibt, wie es ein anderes Fenster inzwischen gespeichert hat.
 */
export function mergeEdit(base, next, cur) {
  if (!base || !cur || base === next) return next;
  const out = { ...cur };
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (JSON.stringify(base[k]) === JSON.stringify(next[k])) continue;
    if (next[k] === undefined) delete out[k];
    else out[k] = plain(base[k]) && plain(next[k]) && plain(cur[k]) ? mergeEdit(base[k], next[k], cur[k]) : next[k];
  }
  return out;
}
/** Essen: Uhrzeit für sich, Menge und Nährwerte gehören zusammen (sonst passten Gramm und Portion nicht zueinander). */
export function mergeEntryEdit(base, next, cur) {
  if (!base || !cur || base === next) return next;
  const { time, ...rest } = next;
  const { time: was, ...before } = base;
  const kept = JSON.stringify(rest) === JSON.stringify(before) ? { ...cur } : { ...next, time: cur.time };
  return time === was ? kept : { ...kept, time };
}
const mergeInto = (stored, items, before, merge) => {
  const byId = new Map((Array.isArray(stored) ? stored : []).filter(Boolean).map((x) => [x.id, x]));
  return upsertById(stored, items.map((it) => merge(before.get(it.id), it, byId.get(it.id))));
};
const knownById = (list, items) => new Map(items.map((it) => [it.id, list.find((x) => x.id === it.id)]));
const removeIds = (list, ids) => {
  const drop = new Set(ids);
  return (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object' && !drop.has(x.id));
};

export const normCreatineList = (list) => Array.from(
  new Set((Array.isArray(list) ? list : []).filter((d) => typeof d === 'string' && isValidIso(d)))
).sort();

const utcDayIndex = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS);
};
export const DAILY_CREATINE_ID = 'daily_creatine';
export const DAILY_SUGGESTIONS = ['Creatine', 'Omega 3', 'Vitamin D', 'Magnesium', 'Zink', 'Elektrolyte'];
export const defaultDailies = () => ([
  { id: DAILY_CREATINE_ID, name: 'Creatine', schedule: 'daily', interval: 2, weekdays: [1, 2, 3, 4, 5, 6, 7], startDate: '2000-01-01', createdAt: 0 }
]);
export function normDailyItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 60);
  if (!name) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : uid('dl');
  const schedule = raw.schedule === 'interval' || raw.schedule === 'weekdays' ? raw.schedule : 'daily';
  const interval = clamp(Math.round(Number(raw.interval) || 2), 2, 90);
  const wdSet = new Set(
    (Array.isArray(raw.weekdays) ? raw.weekdays : []).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7)
  );
  const weekdays = wdSet.size ? Array.from(wdSet).sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7];
  const startDate = isValidIso(raw.startDate) ? raw.startDate : todayIso();
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : 0;
  return { id, name, schedule, interval, weekdays, startDate, createdAt };
}
export const normDailyList = (list) => dedupeById((Array.isArray(list) ? list : []).map(normDailyItem).filter(Boolean));
export function normDailyLog(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!k || typeof k !== 'string') continue;
    const dates = normCreatineList(v);
    if (dates.length) out[k] = dates;
  }
  return out;
}
export function isDailyDue(item, date) {
  if (!item || !isValidIso(date) || !isValidIso(item.startDate) || date < item.startDate) return false;
  if (item.schedule === 'daily') return true;
  if (item.schedule === 'interval') {
    const step = Math.max(2, Number(item.interval) || 2);
    return (utcDayIndex(date) - utcDayIndex(item.startDate)) % step === 0;
  }
  if (item.schedule === 'weekdays') {
    return Array.isArray(item.weekdays) && item.weekdays.includes(weekdayOf(date));
  }
  return false;
}
export function nextDailyDue(item, fromDate = todayIso()) {
  if (!item || !isValidIso(fromDate) || !isValidIso(item.startDate)) return null;
  const cursor = fromDate < item.startDate ? item.startDate : addDays(fromDate, 1);
  if (item.schedule === 'daily') return cursor;
  if (item.schedule === 'interval') {
    if (fromDate < item.startDate) return item.startDate;
    const step = Math.max(2, Number(item.interval) || 2);
    const diff = utcDayIndex(fromDate) - utcDayIndex(item.startDate);
    return addDays(fromDate, step - (diff % step));
  }
  if (item.schedule === 'weekdays') {
    if (!Array.isArray(item.weekdays) || !item.weekdays.length) return null;
    for (let i = 0; i < 7; i++) {
      const d = addDays(cursor, i);
      if (item.weekdays.includes(weekdayOf(d))) return d;
    }
  }
  return null;
}
export function upcomingDailyDates(item, fromDate = todayIso(), count = 3) {
  if (!item || !isValidIso(fromDate) || !isValidIso(item.startDate)) return [];
  const out = [];
  if (isDailyDue(item, fromDate)) out.push(fromDate);
  let cur = fromDate;
  while (out.length < count) {
    const nxt = nextDailyDue(item, cur);
    if (!nxt || nxt <= cur) break;
    out.push(nxt);
    cur = nxt;
  }
  return out;
}
export function dailyScheduleLabel(item) {
  if (!item || item.schedule === 'daily') return 'Täglich';
  if (item.schedule === 'interval') return `Alle ${Math.max(2, Number(item.interval) || 2)} Tage`;
  if (item.schedule === 'weekdays') {
    const wd = Array.isArray(item.weekdays) ? item.weekdays : [];
    if (wd.length === 7) return 'Täglich';
    if (wd.length === 5 && wd.join(',') === '1,2,3,4,5') return 'Mo–Fr';
    if (wd.length === 2 && wd.join(',') === '6,7') return 'Sa, So';
    return wd.map((d) => WEEKDAYS_SHORT[d - 1]).filter(Boolean).join(', ') || 'Täglich';
  }
  return 'Täglich';
}
export function calcMealStreak(trackedDates, today = todayIso()) {
  if (!isValidIso(today)) return { count: 0, activeToday: false, best: 0 };
  const valid = Array.from(new Set(
    (Array.isArray(trackedDates) ? trackedDates : []).filter((d) => typeof d === 'string' && isValidIso(d) && d <= today)
  )).sort();
  const set = new Set(valid);
  const activeToday = set.has(today);
  let count = 0;
  let cursor = activeToday ? today : addDays(today, -1);
  while (set.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let prevIdx = null;
  for (const d of valid) {
    const idx = utcDayIndex(d);
    run = prevIdx !== null && idx - prevIdx === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prevIdx = idx;
  }
  return { count, activeToday, best };
}

export const Nutri = {
  foods: [],
  log: [],
  goals: [],
  weights: [],
  templates: [],
  creatine: [],
  dailies: defaultDailies(),
  dailyLog: {},
  profile: { heightCm: null, sex: null },
  weightGoals: { target: null, milestones: [] },
  netDraft: null,
  loaded: false,
  loadError: null,
  _byDate: null,

  async load() {
    try {
      const [foods, log, goals, weights, profile, netDraft, weightGoals, templates, creatine, dailies, dailyLog] = await Promise.all([
        Storage.getMeta('nutriFoods'), Storage.getMeta('nutriLog'), Storage.getMeta('nutriGoals'),
        Storage.getMeta('bodyWeights'), Storage.getMeta('bodyProfile'), Storage.getMeta('netAnalysisDraft'),
        Storage.getMeta('weightGoals'), Storage.getMeta('nutriTemplates'), Storage.getMeta('nutriCreatine'),
        Storage.getMeta('nutriDailies'), Storage.getMeta('nutriDailyLog')
      ]);
      this.weightGoals = normWeightGoals(weightGoals);
      this.netDraft = normNetDraft(netDraft);
      this.weights = normWeightList(weights);
      this.profile = normBodyProfile(profile);
      this.templates = normTemplateList(templates);
      this.creatine = normCreatineList(creatine);
      this.dailies = Array.isArray(dailies) ? normDailyList(dailies) : defaultDailies();
      this.dailyLog = dailyLog && typeof dailyLog === 'object' && !Array.isArray(dailyLog) ? normDailyLog(dailyLog) : {};
      if (dailyLog == null && this.creatine.length) {
        this.dailyLog[DAILY_CREATINE_ID] = [...this.creatine];
      }
      this.foods = dedupeById((Array.isArray(foods) ? foods : []).map(normFood).filter(Boolean));
      this.log = dedupeById((Array.isArray(log) ? log : []).map(normNutriEntry).filter(Boolean)).map((e) => (e.portion ? withTypedCount(e, this.food(e.foodId)) : e));
      this.goals = normGoalList(goals);
      this.loaded = true;
      this.loadError = null;
    } catch (err) {
      // Ohne gelesenen Stand wird hier nichts geschrieben: jede Änderung arbeitet ohnehin auf dem
      // gespeicherten Stand, aber die Oberfläche soll keinen leeren Tag als „echt“ zeigen.
      console.error('[IRONLOG] Ernährungsdaten konnten nicht geladen werden:', err);
      this.loadError = err;
    }
    this.touch();
  },

  touch() { this._byDate = null; },

  byDate() {
    if (!this._byDate) {
      const m = new Map();
      for (const e of this.log) {
        if (!m.has(e.date)) m.set(e.date, []);
        m.get(e.date).push(e);
      }
      for (const list of m.values()) list.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
      this._byDate = m;
    }
    return this._byDate;
  },
  entriesOn(date) { return this.byDate().get(date) || []; },
  trackedDates() { return Array.from(this.byDate().keys()).sort(); },
  food(id) { return this.foods.find((f) => f.id === id) || null; },
  foodByBarcode(code) { return code ? this.foods.find((f) => f.barcode === code) || null : null; },

  /** Ziel-Datensatz, der an einem Tag galt: das jüngste mit „ab“ ≤ Tag; davor gilt das erste festgelegte. */
  goalRecord(date) {
    if (!this.goals.length) return null;
    let hit = null;
    for (const g of this.goals) { if (g.from <= date) hit = g; else break; }
    return hit || this.goals[0];
  },
  /** Aufgelöste Zielwerte eines Tages (Trainingstag-Ziel berücksichtigt). { kcal, carbs, …, trainDay } */
  goalFor(date) {
    const g = this.goalRecord(date);
    if (!g) return null;
    const out = { from: g.from, trainDay: false };
    const useTrain = g.trainOn && isTrainingDay(date);
    for (const k of NUTRI_KEYS) out[k] = useTrain && g.train[k] ? g.train[k] : g[k];
    out.trainDay = useTrain;
    return out;
  },
  hasGoals() { return this.goals.some((g) => NUTRI_KEYS.some((k) => g[k] || (g.trainOn && g.train[k]))); },

  _persist(key, op) {
    return Storage.bg(Storage.updateMeta(key, op));
  },

  saveEntries(entries) {
    if (!entries.length) return;
    const before = knownById(this.log, entries);
    this.log = upsertById(this.log, entries);
    this.touch();
    this._persist('nutriLog', (stored) => mergeInto(stored, entries, before, mergeEntryEdit));
  },
  deleteEntries(ids) {
    if (!ids.length) return;
    this.log = removeIds(this.log, ids);
    this.touch();
    this._persist('nutriLog', (stored) => removeIds(stored, ids));
  },
  saveFood(food) {
    food.updatedAt = Date.now();
    const before = knownById(this.foods, [food]);
    this.foods = upsertById(this.foods, [food]);
    this._persist('nutriFoods', (stored) => mergeInto(stored, [food], before, mergeEdit));
  },
  deleteFood(id) {
    this.foods = removeIds(this.foods, [id]);
    this._persist('nutriFoods', (stored) => removeIds(stored, [id]));
  },
  markUsed(food) {
    if (!food) return;
    const next = { ...food, lastUsedAt: Date.now(), uses: (food.uses || 0) + 1 };
    this.foods = upsertById(this.foods, [next]);
    this._persist('nutriFoods', (stored) => {
      const cur = (Array.isArray(stored) ? stored : []).find((x) => x && x.id === food.id);
      // Gespeicherten Stand des Produkts behalten (könnte in einem anderen Fenster bearbeitet worden sein)
      return upsertById(stored, [cur ? { ...cur, lastUsedAt: next.lastUsedAt, uses: (Number(cur.uses) || 0) + 1 } : next]);
    });
  },
  setGoal(goal) {
    const g = normGoal(goal);
    if (!g) return;
    const same = (list) => (Array.isArray(list) ? list : []).find((x) => x && x.from === g.from);
    const last = this.goalRecord(g.from);                                    // neuer Tag: geändert ist, was vom bisher gültigen Ziel abweicht
    const before = same(this.goals) || (last && { ...last, from: g.from });
    const apply = (list) => normGoalList([...(Array.isArray(list) ? list : []).filter((x) => !x || x.from !== g.from), mergeEdit(before, g, same(list))]);
    this.goals = apply(this.goals);
    this._persist('nutriGoals', apply);
  },
  /** Ziel-Datensatz eines Tages wieder entfernen (nur für „Rückgängig“). */
  removeGoal(from) {
    const apply = (list) => normGoalList((Array.isArray(list) ? list : []).filter((x) => !x || x.from !== from));
    this.goals = apply(this.goals);
    this._persist('nutriGoals', apply);
  },
  /** Angefangene Netto-Analyse sichern (null = löschen). Fehler stören die Eingabe nicht. */
  setNetDraft(d) {
    this.netDraft = d ? normNetDraft(d) : null;
    Storage.setMeta('netAnalysisDraft', this.netDraft).catch((e) => console.warn('[IRONLOG] Netto-Entwurf nicht gesichert:', e));
  },
  /** Größe/Geschlecht (optional) – Anker für den Grundumsatz. Nur das geänderte Feld wird übernommen. */
  setProfile(patch) {
    const apply = (cur) => normBodyProfile({ ...normBodyProfile(cur), ...patch });
    this.profile = apply(this.profile);
    this._persist('bodyProfile', apply);
  },
  /** Zielgewicht setzen/ändern (kg = null löscht Ziel und Zwischenziele). */
  setWeightTarget(kg, today = todayIso()) {
    const weights = this.weights;
    const apply = (cur) => withWeightTarget(cur, kg, weights, today);
    this.weightGoals = apply(this.weightGoals);
    this._persist('weightGoals', apply);
  },
  /** Ganzen Zielstand zurücksetzen (Rückgängig). */
  restoreWeightGoals(goals) {
    const apply = () => normWeightGoals(goals);
    this.weightGoals = apply();
    this._persist('weightGoals', apply);
  },
  /** Zwischenziel anlegen oder ändern ({ id?, kg }). */
  saveMilestone(m) {
    const id = m.id || uid('wg');
    const apply = (cur) => { const g = normWeightGoals(cur); return normWeightGoals({ target: g.target, milestones: [...g.milestones.filter((x) => x.id !== id), { id, kg: m.kg }] }); };
    this.weightGoals = apply(this.weightGoals);
    this._persist('weightGoals', apply);
  },
  deleteMilestone(id) {
    const apply = (cur) => { const g = normWeightGoals(cur); return { target: g.target, milestones: g.milestones.filter((x) => x.id !== id) }; };
    this.weightGoals = apply(this.weightGoals);
    this._persist('weightGoals', apply);
  },
  /** Ein Check-in pro Tag: ein weiterer Check-in am selben Datum ergänzt den vorhandenen (Felder überschreiben). */
  saveWeight(w) {
    const next = normWeight(w);
    if (!next) return;
    const before = this.weights.find((x) => x.id === next.id);
    const apply = (list) => {
      const all = (Array.isArray(list) ? list : []).filter(Boolean);
      const arr = all.filter((x) => x.id !== next.id);
      const mine = mergeEdit(before, next, all.find((x) => x.id === next.id));
      const sameDay = normWeightList(arr).find((x) => x.date === mine.date);
      const merged = sameDay ? mergeCheckins(sameDay, mine) : mine;
      return normWeightList([...arr.filter((x) => x.date !== mine.date), merged]);
    };
    this.weights = apply(this.weights);
    this._persist('bodyWeights', apply);
  },
  deleteWeight(id) {
    this.weights = this.weights.filter((x) => x.id !== id);
    this._persist('bodyWeights', (list) => normWeightList((Array.isArray(list) ? list : []).filter((x) => x && x.id !== id)));
  },
  /** Essen, Produkte und Gewicht, die nur im Ersatzspeicher liegen (Sitzung ohne Datenbank). null, wenn nichts fehlt. */
  lsOrphans() {
    if (Storage.mode !== 'idb') return null;
    const read = (key) => { const v = JSON.parse(localStorage.getItem(`ironlogtest_meta_${key}`) || '[]'); return Array.isArray(v) ? v : []; };
    try {
      if (localStorage.getItem('ironlogtest_ls_rescue_done') === '1') return null;
      const ids = new Set(this.log.map((e) => e.id));
      const days = new Set(this.weights.map((w) => w.date));
      const foodIds = new Set(this.foods.map((f) => f.id));
      const entries = dedupeById(read('nutriLog').map(normNutriEntry).filter(Boolean)).filter((e) => !ids.has(e.id));
      const checkins = normWeightList(read('bodyWeights')).filter((w) => !days.has(w.date));
      const foods = dedupeById(read('nutriFoods').map(normFood).filter(Boolean)).filter((f) => !foodIds.has(f.id) && (f.uses || entries.some((e) => e.foodId === f.id)));
      return entries.length + checkins.length ? { entries, checkins, foods } : null;
    } catch (_) { return null; }
  },
  /** Teil-Import zusammenführen – jeweils auf dem gespeicherten Stand (auch wenn ein anderes Fenster schrieb). */
  async importMerge(incoming) {
    const [log, foods, weights] = await Promise.all([
      Storage.updateMeta('nutriLog', (stored) => {
        const cur = (Array.isArray(stored) ? stored : []).map(normNutriEntry).filter(Boolean);
        const r = mergeNutritionImport({ log: cur, foods: [], weights: [] }, { entries: incoming.entries, foods: [], checkins: [] });
        return [...cur, ...r.addEntries];
      }),
      Storage.updateMeta('nutriFoods', (stored) => {
        const cur = (Array.isArray(stored) ? stored : []).map(normFood).filter(Boolean);
        const r = mergeNutritionImport({ log: [], foods: cur, weights: [] }, { entries: [], foods: incoming.foods, checkins: [] });
        return [...cur, ...r.addFoods];
      }),
      Storage.updateMeta('bodyWeights', (stored) => {
        const cur = normWeightList(stored);
        return mergeNutritionImport({ log: [], foods: [], weights: cur }, { entries: [], foods: [], checkins: incoming.checkins }).weights;
      })
    ]);
    if (incoming.takeGoals && Array.isArray(incoming.goals) && incoming.goals.length) {
      const goals = await Storage.updateMeta('nutriGoals', (stored) => (normGoalList(stored).length ? stored : incoming.goals));
      this.goals = normGoalList(goals);
    }
    if (incoming.takeProfile && incoming.profile && !this.profile.heightCm && !this.profile.sex) this.setProfile(incoming.profile);
    if (incoming.takeWeightGoals && incoming.weightGoals && incoming.weightGoals.target) {
      const wg = await Storage.updateMeta('weightGoals', (stored) => (normWeightGoals(stored).target ? stored : incoming.weightGoals));
      this.weightGoals = normWeightGoals(wg);
    }
    this.log = dedupeById((log || []).map(normNutriEntry).filter(Boolean));
    this.foods = dedupeById((foods || []).map(normFood).filter(Boolean));
    this.weights = normWeightList(weights);
    this.touch();
  },
  /** true = gespeichert, false = nicht: ohne Name oder Lebensmittel, oder es gibt schon MAX_TEMPLATES (die Ansicht sagt es dann). */
  saveTemplate(tpl) {
    const clean = normMealTemplate(tpl);
    if (!clean || (this.templates.length >= MAX_TEMPLATES && !this.templates.some((t) => t.id === clean.id))) return false;
    this.templates = upsertById(this.templates, [clean]);
    this._persist('nutriTemplates', (stored) => normTemplateList(upsertById(stored, [clean])));
    return true;
  },
  deleteTemplate(id) {
    this.templates = removeIds(this.templates, [id]);
    this._persist('nutriTemplates', (stored) => normTemplateList(removeIds(stored, [id])));
  },
  hasCreatine(date) { return this.creatine.includes(date); },
  toggleCreatine(date) {
    if (!isValidIso(date)) return false;
    const next = !this.hasCreatine(date);
    const apply = (stored) => {
      const set = new Set(normCreatineList(stored));
      if (next) set.add(date); else set.delete(date);
      return Array.from(set).sort();
    };
    this.creatine = apply(this.creatine);
    this._persist('nutriCreatine', apply);
    return next;
  },
  dailyItem(id) { return this.dailies.find((d) => d.id === id) || null; },
  isDailyDue(itemOrId, date) {
    const item = typeof itemOrId === 'string' ? this.dailyItem(itemOrId) : itemOrId;
    return isDailyDue(item, date);
  },
  isDailyDone(id, date) {
    if (Array.isArray(this.dailyLog[id])) return this.dailyLog[id].includes(date);
    return id === DAILY_CREATINE_ID && this.hasCreatine(date);
  },
  dailyStatusOn(date) {
    const due = [];
    const locked = [];
    let doneCount = 0;
    for (const item of this.dailies) {
      if (isDailyDue(item, date)) {
        due.push(item);
        if (this.isDailyDone(item.id, date)) doneCount += 1;
      } else {
        locked.push(item);
      }
    }
    return { due, locked, doneCount, dueCount: due.length };
  },
  doneDailiesOn(date) {
    return this.dailies.filter((item) => this.isDailyDone(item.id, date));
  },
  toggleDaily(id, date) {
    const item = this.dailyItem(id);
    if (!item || !isValidIso(date) || !isDailyDue(item, date)) return false;
    const next = !this.isDailyDone(id, date);
    const apply = (stored) => {
      const log = normDailyLog(stored);
      const base = Array.isArray(log[id])
        ? log[id]
        : (stored == null && id === DAILY_CREATINE_ID ? normCreatineList(this.creatine) : []);
      const set = new Set(base);
      if (next) set.add(date); else set.delete(date);
      if (set.size) log[id] = Array.from(set).sort();
      else delete log[id];
      return log;
    };
    this.dailyLog = apply(this.dailyLog);
    this._persist('nutriDailyLog', apply);
    if (id === DAILY_CREATINE_ID) {
      const syncCreatine = (stored) => {
        const set = new Set(normCreatineList(stored));
        if (next) set.add(date); else set.delete(date);
        return Array.from(set).sort();
      };
      this.creatine = syncCreatine(this.creatine);
      this._persist('nutriCreatine', syncCreatine);
    }
    return next;
  },
  saveDaily(raw) {
    const clean = normDailyItem(raw);
    if (!clean) return null;
    const base = (stored) => (Array.isArray(stored) ? normDailyList(stored) : defaultDailies());
    this.dailies = upsertById(this.dailies, [clean]);
    this._persist('nutriDailies', (stored) => normDailyList(upsertById(base(stored), [clean])));
    return clean;
  },
  deleteDaily(id) {
    if (!id) return;
    const base = (stored) => (Array.isArray(stored) ? normDailyList(stored) : defaultDailies());
    this.dailies = removeIds(this.dailies, [id]);
    this._persist('nutriDailies', (stored) => normDailyList(removeIds(base(stored), [id])));
    if (this.dailyLog[id]) {
      const nextLog = { ...this.dailyLog };
      delete nextLog[id];
      this.dailyLog = nextLog;
    }
    this._persist('nutriDailyLog', (stored) => {
      const log = normDailyLog(stored);
      delete log[id];
      return log;
    });
  },
  mealStreak(today = todayIso()) {
    return calcMealStreak(this.trackedDates(), today);
  },
  async clearAll() {
    await Storage.replaceStores({}, { nutriFoods: [], nutriLog: [], nutriGoals: [], bodyWeights: [], bodyProfile: null, weightGoals: null, netAnalysisDraft: null, nutriTemplates: [], nutriCreatine: [], nutriDailies: null, nutriDailyLog: {} });
    this.netDraft = null;
    this.templates = [];
    this.creatine = [];
    this.dailies = defaultDailies();
    this.dailyLog = {};
    this.weightGoals = normWeightGoals(null);
    this.weights = [];
    this.profile = normBodyProfile(null);
    this.foods = [];
    this.log = [];
    this.goals = [];
    this.touch();
  }
};
