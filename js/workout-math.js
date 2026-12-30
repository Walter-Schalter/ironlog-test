/* ==========================================================================
   TRAININGS-FORMELN (rein rechnerisch, ohne DOM)
   ========================================================================== */

import { CATEGORIES, MAX_TIMER_SEC } from './constants.js';
import { addDays, clamp, dayIndex, mondayOf, pad2, parseNum, toIso, weekdayOf } from './utils.js';

export const isRealSet = (s) => Number(s.reps) > 0;
export const realSets = (entry) => entry.sets.filter(isRealSet);
export const isWorkingSet = (s) => s.type !== 'warmup' && Number(s.reps) > 0;
export const isWorkoutSession = (sess) => Boolean(sess && !sess.isRestDay && Array.isArray(sess.entries) && sess.entries.length > 0);
export const unitLabel = (unit) => (unit === 'pin' ? 'Pin' : 'kg');

export const DEFAULT_BW_PCT = 100;
export const DEFAULT_BW_CLOTHING_KG = 1.5;
export const BW_BELT_KG = 1;

export function readBwFields(obj) {
  if (!obj || typeof obj !== 'object' || typeof obj.bodyweight !== 'boolean') return null;
  if (!obj.bodyweight) {
    return { enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false };
  }
  const rawPct = parseNum(obj.bwPct);
  const pct = rawPct !== null && Number.isFinite(rawPct) && rawPct > 0
    ? Math.round(clamp(rawPct, 1, 200) * 10) / 10
    : DEFAULT_BW_PCT;
  const rawCloth = parseNum(obj.bwClothingKg);
  const clothingKg = rawCloth !== null && Number.isFinite(rawCloth) && rawCloth >= 0
    ? Math.round(clamp(rawCloth, 0, 20) * 100) / 100
    : DEFAULT_BW_CLOTHING_KG;
  return { enabled: true, pct, clothingKg, belt: Boolean(obj.bwBelt) };
}

export function resolveBwConfig(ex, machine) {
  if (machine && machine.unit === 'pin') {
    return { enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false, source: 'pin' };
  }
  const mCfg = readBwFields(machine);
  if (mCfg) return { ...mCfg, source: 'machine' };
  const exCfg = readBwFields(ex);
  if (exCfg) return { ...exCfg, source: 'exercise' };
  return { enabled: false, pct: DEFAULT_BW_PCT, clothingKg: DEFAULT_BW_CLOTHING_KG, belt: false, source: 'none' };
}

export function calcBodyweightBase(bodyKg, cfg) {
  const rawPct = cfg ? parseNum(cfg.pct) : null;
  const pct = rawPct !== null && Number.isFinite(rawPct) && rawPct > 0
    ? Math.round(clamp(rawPct, 1, 200) * 10) / 10
    : DEFAULT_BW_PCT;
  const rawCloth = cfg ? parseNum(cfg.clothingKg) : null;
  const clothingKg = rawCloth !== null && Number.isFinite(rawCloth) && rawCloth >= 0
    ? Math.round(clamp(rawCloth, 0, 20) * 100) / 100
    : DEFAULT_BW_CLOTHING_KG;
  const belt = Boolean(cfg && cfg.belt);
  const beltKg = belt ? BW_BELT_KG : 0;
  const gearKg = Math.round((clothingKg + beltKg) * 100) / 100;
  const bw = bodyKg === null || bodyKg === undefined || bodyKg === '' ? NaN : Number(bodyKg);
  if (!cfg || !cfg.enabled || !Number.isFinite(bw) || bw <= 0) {
    return { enabled: Boolean(cfg && cfg.enabled), hasBodyKg: false, bodyKg: null, pct, clothingKg, belt, beltKg, gearKg, rawTotalKg: null, baseKg: null };
  }
  const rawTotalKg = Math.round((bw + gearKg) * 100) / 100;
  const baseKg = Math.round((rawTotalKg * (pct / 100)) * 10) / 10;
  return { enabled: true, hasBodyKg: true, bodyKg: bw, pct, clothingKg, belt, beltKg, gearKg, rawTotalKg, baseKg };
}

/**
 * Satz mit Körpergewicht-Gesamtlast (ab 4.6.0: weight = Basis + Zusatz, mit bwBase/bwExtra). Ältere Sätze derselben
 * Übung tragen nur das Zusatzgewicht in weight – beide Arten werden in Bestwerten und Vergleichen nie direkt verglichen.
 */
export function isBwTotalSet(s) {
  if (!s || s.bwBase === null || s.bwBase === undefined || s.bwBase === '') return false;
  const base = Number(s.bwBase);
  return Number.isFinite(base) && base > 0;
}

/**
 * Satz mit Körpergewicht so umgerechnet, als wäre die Basis `base` gewesen (nur fürs Vergleichen, nie zum Speichern oder
 * Anzeigen). So entscheiden Zusatzgewicht und Wiederholungen und nicht, was die Waage an dem Tag gezeigt hat.
 * Sätze ohne gespeicherte Basis bleiben, wie sie sind.
 */
export function setOnBase(s, base) {
  if (!(base > 0) || !isBwTotalSet(s) || Number(s.bwBase) === base) return s;
  const move = (x) => {
    const extra = parseNum(x.bwExtra);
    return { ...x, bwBase: base, weight: calcBodyweightTotal(base, extra === null ? (parseNum(x.weight) || 0) - Number(x.bwBase ?? s.bwBase) : extra) };
  };
  const out = move(s);
  if (Array.isArray(s.drops)) out.drops = s.drops.map((d) => (isBwTotalSet(d) ? move(d) : d));
  return out;
}

export function calcBodyweightTotal(baseKg, extraKg) {
  return Math.max(0, Math.round(((Number(baseKg) || 0) + (Number(extraKg) || 0)) * 100) / 100);
}

export function effectiveReps(reps, partials = 0) {
  const r = Number(reps) || 0;
  const p = Number(partials) || 0;
  if (r <= 0) return 0;
  return r + p * 0.5;
}

/** Geschätztes 1RM: bis 10 Wdh. Brzycki, darüber Epley (bei 10 identisch). */
export function calcE1RM(weight, reps, partials = 0) {
  const w = Number(weight) || 0;
  const effR = effectiveReps(reps, partials);
  if (w <= 0 || effR <= 0) return 0;
  if (effR === 1) return w;
  if (effR <= 10) return w * (36 / (37 - effR));
  return w * (1 + effR / 30);
}

export function calcSetVolume(set) {
  const w = Number(set.weight) || 0;
  let vol = w * effectiveReps(set.reps, set.partials);
  if (set.type === 'dropset' && Array.isArray(set.drops)) {
    for (const d of set.drops) {
      const dw = Number(d.weight) || 0;
      const dr = Number(d.reps) || 0;
      if (dw > 0 && dr > 0) vol += dw * dr;
    }
  }
  return vol;
}

const IDLE_END_SEC = 90 * 60;

/**
 * Uhr vergessen (läuft länger als MAX_TIMER_SEC oder seit dem letzten Haken 90 Minuten): Das Training endete mit dem
 * letzten Haken. Ohne abgehakten Satz gilt die Obergrenze, wurde nach dem letzten Haken nur noch fortgesetzt, bleibt es bei der Zeit davor.
 */
export function capForgottenTimer(d) {
  if (!d || !d.timerStartedAt) return false;
  const base = Number(d.timerElapsed) || 0;
  const running = Math.max(0, Math.floor((Date.now() - d.timerStartedAt) / 1000));
  let last = 0;
  for (const e of d.entries || []) for (const s of e.sets || []) if (s.completed && s.at > last) last = s.at;
  const idle = last ? (Date.now() - Math.max(last, d.timerStartedAt)) / 1000 : 0;
  if (base + running <= MAX_TIMER_SEC && idle <= IDLE_END_SEC) return false;
  d.timerElapsed = Math.max(base, last ? Math.min(MAX_TIMER_SEC, base + Math.max(0, Math.round((last - d.timerStartedAt) / 1000))) : MAX_TIMER_SEC);
  delete d.timerStartedAt;
  d.timerIdle = true;                                                         // der nächste Haken lässt die Uhr weiterlaufen
  return true;
}

/** Danach ist es keine Pause zwischen zwei Sätzen mehr, die Anzeige verschwindet still. */
export const SINCE_SET_MAX_MS = 20 * 60 * 1000;

/** Zeitpunkt des letzten abgehakten Satzes (über alle Übungen), optional nur vor „before“. 0 = keiner. */
export function lastSetDoneAt(entries, before = Infinity) {
  let last = 0;
  for (const e of entries || []) {
    for (const s of e.sets || []) {
      if (s.completed && s.at > last && s.at < before) last = s.at;
    }
  }
  return last;
}

/**
 * Bei welcher Übung die Zeit läuft (genau eine): die mit dem letzten Satz, solange sie offene Sätze hat, sonst die
 * gemerkte (keepId, so bleibt die Zeit beim Verschieben, wo sie ist), sonst die nächste offene in der Reihenfolge.
 */
export function sinceSetEntry(entries, keepId = '') {
  const list = entries || [];
  const last = lastSetDoneAt(list);
  if (!last) return null;
  const isOpen = (e) => (e.sets || []).some((s) => !s.completed);
  const at = list.findIndex((e) => (e.sets || []).some((s) => s.completed && s.at === last));
  if (isOpen(list[at])) return list[at];
  const kept = keepId ? list.find((e) => e.entryId === keepId) : null;
  if (kept && isOpen(kept)) return kept;
  return list.slice(at + 1).find(isOpen) || list.slice(0, at).find(isOpen) || null;
}

/** Zeit seit dem letzten Satz als „1:32“; leer, wenn es nichts Sinnvolles zu zeigen gibt. */
export function fmtSinceSet(from, to = Date.now()) {
  const ms = to - from;
  if (!(from > 0) || !(ms >= 0) || ms >= SINCE_SET_MAX_MS) return '';
  return fmtTimer(ms / 1000).replace(/^0(?=\d:)/, '');
}

export function fmtTimer(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(r)}` : `${pad2(m)}:${pad2(r)}`;
}

export function fmtDurationShort(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (!s) return '';
  if (s < 60) return `${s} Sek.`;
  const totalMin = Math.round(s / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return m > 0 ? `${h} Std. ${m} Min.` : `${h} Std.`;
  return `${totalMin} Min.`;
}

/** Für die schmale Kapsel im Kopf: „57 Min.“, ab einer Stunde „1:23 Std.“ */
export function fmtDurationPill(sec) {
  const min = Math.round(Math.max(0, Number(sec) || 0) / 60);
  return min < 60 ? fmtDurationShort(sec) : `${Math.floor(min / 60)}:${pad2(min % 60)} Std.`;
}

export function fmtDurationText(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s < 60) return `${s} Sek.`;
  return `${fmtDurationShort(s)} (${fmtTimer(s)})`;
}

export const SPLIT_SEPARATOR = /\s[–—-]\s/;

export function shortSplitName(name) {
  const parts = String(name || '').split(SPLIT_SEPARATOR);
  const short = parts.length > 1 ? parts.slice(1).join(' – ').trim() : '';
  return (short || String(name || 'Training')).replace(/\s*\(Abgehakt\)\s*$/i, '');
}

export const WEEKDAY_WORDS = [
  [1, ['montag', 'montags', 'monday'], ['mo', 'mon']],
  [2, ['dienstag', 'dienstags', 'tuesday'], ['di', 'tue']],
  [3, ['mittwoch', 'mittwochs', 'wednesday'], ['mi', 'wed']],
  [4, ['donnerstag', 'donnerstags', 'thursday'], ['do', 'thu']],
  [5, ['freitag', 'freitags', 'friday'], ['fr', 'fri']],
  [6, ['samstag', 'samstags', 'sonnabend', 'saturday'], ['sa', 'sat']],
  [7, ['sonntag', 'sonntags', 'sunday'], ['so', 'sun']]
];
export const WEEKDAY_CONNECTORS = new Set(['und', 'and', 'bis']);
const LEGACY_SPLIT_WEEKDAYS = {
  day_mon_push: [1], day_tue_pull: [2], day_wed_rest: [3],
  day_thu_legs: [4], day_fri_shoulders_arms: [5], day_weekend_rest: [6, 7]
};

export function weekdaysInName(name) {
  const found = new Set();
  const segments = String(name || '').toLowerCase().split(/\s[–—-]\s|[:|()\[\]]/);
  for (const seg of segments) {
    const tokens = seg.split(/[^a-zäöüß]+/).filter(Boolean);
    if (!tokens.length) continue;
    const abbrevDays = [];
    let onlyWeekdayTokens = true;
    for (const t of tokens) {
      const full = WEEKDAY_WORDS.find(([, names]) => names.includes(t));
      if (full) { found.add(full[0]); continue; }
      const abbr = WEEKDAY_WORDS.find(([, , abbrs]) => abbrs.includes(t));
      if (abbr) { abbrevDays.push(abbr[0]); continue; }
      if (!WEEKDAY_CONNECTORS.has(t)) onlyWeekdayTokens = false;
    }
    // Kürzel („Mo“, „Do“ …) zählen nur, wenn der Abschnitt ausschließlich aus
    // Wochentagen besteht – sonst würde „so“ in normalem Text falsch treffen.
    if (onlyWeekdayTokens) abbrevDays.forEach((d) => found.add(d));
  }
  return found;
}

export function splitWeekdays(split) {
  const fromName = weekdaysInName(split && split.name);
  if (fromName.size) return fromName;
  if (split && Array.isArray(split.weekdays) && !split.weekdays.length) return new Set();   // ausdrücklich ohne festen Tag
  return new Set(LEGACY_SPLIT_WEEKDAYS[split && split.id] || []);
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
 * Name eines Plan-Tags in Wochentage und Titel zerlegt: „Montag – Push“ → [1], „Push“. Der Wochentag steckt weiterhin im
 * Namen (so versteht ihn auch jede ältere Fassung und jedes Backup), angezeigt und bearbeitet wird er getrennt.
 */
export function splitParts(split) {
  const name = String((split && split.name) || '').trim();
  const days = [...splitWeekdays(split)].sort((a, b) => a - b);
  const parts = name.replace(/\s*\(Abgehakt\)\s*$/i, '')
    .replace(/\s*[([]([^()[\]]*)[)\]]/g, (m, inner) => (isWeekdayOnly(inner) ? '' : m))
    .split(/(\s[–—-]\s|:\s+|\s*\|\s*)/);
  let title = '';
  for (let i = 0; i < parts.length; i += 2) {
    if (isWeekdayOnly(parts[i])) continue;
    title += (title && i ? parts[i - 1] : '') + parts[i];
  }
  title = title.trim();
  return { days, title: title || (split && split.isRest ? 'Pause' : days.length ? 'Training' : name || 'Training') };
}
const DAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
/** Gegenstück zu splitParts: [1], „Push“ → „Montag – Push“; [1, 4] → „Mo & Do – Push“. */
export function joinSplitName(days, title) {
  const list = [...new Set(days)].sort((a, b) => a - b);
  const names = WEEKDAY_WORDS.flatMap(([, full]) => full).join('|');
  const clean = String(title || '').trim();
  const bare = weekdaysInName(clean).size ? splitParts({ name: clean }).title.replace(new RegExp(`(^|[^a-zäöüß])(${names})(?![a-zäöüß])`, 'gi'), '$1').replace(/\s{2,}/g, ' ').trim() || 'Training' : clean;
  if (!list.length) return bare;
  const short = list.map((d) => DAY_LONG[d - 1].slice(0, 2));
  const head = list.length === 1 ? DAY_LONG[list[0] - 1] : `${short.slice(0, -1).join(', ')} & ${short[short.length - 1]}`;
  return `${head} – ${bare}`;
}

/* ---------- Plan und Kalender: Was war geplant, was ist daraus geworden? -------- */
/**
 * Eine Rechnung für Wochenleiste, Kalender und Wochenseite (BAUPLAN 2.6).
 * plannedOn(iso): Trainingstag, der laut Plan an diesem Datum liegt, sonst null. Kam der Wochentag erst später dazu
 *   (split.daySince), gelten frühere Tage nicht als geplant. Fiel er weg, steht in split.past, bis wann er galt
 *   ({ d: Wochentag oder 0 = ohne festen Tag, from?, until (ausschließlich), id/name eines gelöschten Tags }).
 * slot(iso): Was wurde aus dem geplanten Training? kind = done · madeup (an einem anderen Tag, by) · skip · sick ·
 *   planned (heute/künftig) · checked (ohne Sätze abgehakt) · fresh (vor der ersten Einheit nach diesem Plan) · open
 */
export function planCalendar({ splits, sessions, today, sessionsOn = null }) {
  const list = splits || [];
  const ids = new Set(list.map((sp) => sp.id));
  let byDate = null;
  const on = sessionsOn || ((iso) => {
    if (!byDate) { byDate = new Map(); for (const s of sessions || []) byDate.set(s.date, [...(byDate.get(s.date) || []), s]); }
    return byDate.get(iso) || [];
  });
  const usable = (sp) => !sp.isRest && Array.isArray(sp.items) && sp.items.length > 0;
  // Frühere Wochentage; gibt es den Tag nicht mehr als Training, steht ein Platzhalter ohne Übungen dafür (gone)
  const past = list.flatMap((sp) => (Array.isArray(sp.past) ? sp.past : []).map((p) => {
    const now = list.find((x) => x.id === (p.id || sp.id));
    return { ...p, split: now && usable(now) ? now : { id: p.id || sp.id, name: p.name || sp.name, isRest: false, items: [], gone: true } };
  }));
  for (const p of past) ids.add(p.split.id);
  /** Angelegt am: steht in der Kennung („day_mc1x2y3z_ab12c“). Tage aus dem Grundplan haben keine Zeit, sie gab es immer. */
  const madeOn = (sp) => { const t = /^day_([0-9a-z]{8})_/.exec(sp.id); return t ? toIso(new Date(parseInt(t[1], 36))) : ''; };
  const plain = (name) => shortSplitName(name).toLowerCase().trim();
  /** Gehört die Einheit zu diesem Plan-Tag? Der Name zählt nur, wenn es ihren Plan-Tag nicht mehr gibt. */
  const belongs = (s, split) => s.splitId === split.id || (!ids.has(s.splitId) && plain(s.splitName) === plain(split.name));
  const didIt = (iso, split) => on(iso).find((s) => isWorkoutSession(s) && belongs(s, split)) || null;

  function plannedOn(iso) {
    const wd = weekdayOf(iso);
    const was = past.find((p) => p.d === wd && iso < p.until && (!p.from || iso >= p.from));
    if (was) return was.split;
    const split = list.find((sp) => splitWeekdays(sp).has(wd)) || null;
    if (!split || split.isRest) return null;
    const since = split.daySince && split.daySince[wd];
    return since && iso < since ? null : split;
  }
  /** Lief das Training in dieser Woche ohne festen Tag? Dann zählt die Einheit dort und nicht als vorgezogen. */
  const looseMemo = new Map();
  const isLoose = (split, iso) => {
    const monday = mondayOf(iso);
    if (!looseMemo.has(monday)) looseMemo.set(monday, new Set(looseIn(monday).map((sp) => sp.id)));
    return looseMemo.get(monday).has(split.id);
  };
  /**
   * An welchem anderen Tag wurden die Plan-Tage dieses Trainings nachgeholt oder vorgezogen? Jede Einheit gilt nur für einen
   * Plan-Tag, höchstens sieben Tage entfernt. Zuerst zählt sie in der Woche, in der sie gemacht wurde: nachgeholt (das Älteste
   * zuerst), dann vorgezogen, sobald der eigene Plan-Tag ohne Training vorbei ist. Danach über die Wochengrenze nachgeholt.
   * Was übrig bleibt, war für den nächsten Plan-Tag vorgezogen, aber auch das erst, wenn der leer geblieben ist (ohne Skip und
   * Krank): Ein Extra am Samstag hakt sonst den Montag ab, bevor er da ist.
   */
  const madeMemo = new Map();
  function madeUp(split) {
    if (madeMemo.has(split.id)) return madeMemo.get(split.id);
    const out = new Map();
    madeMemo.set(split.id, out);
    const isPlanned = (d) => { const p = plannedOn(d); return Boolean(p && p.id === split.id); };
    const extras = [...new Set((sessions || []).filter((x) => isWorkoutSession(x) && belongs(x, split)).map((x) => x.date))].sort().filter((d) => {
      if (isPlanned(d)) return false;
      const other = plannedOn(d);
      return !(other && belongs(didIt(d, split), other));                     // zählt schon für den Plan-Tag dieses Datums
    });
    const missed = [...new Set(extras.flatMap((d) => [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7].map((n) => addDays(d, n))))]
      .sort().filter((d) => isPlanned(d) && !didIt(d, split));
    const left = new Set(extras);
    const between = (a, b, fn) => { for (let d = addDays(a, 1); d < b; d = addDays(d, 1)) if (isPlanned(d) && fn(d)) return true; return false; };
    const sameWeek = (d, p) => mondayOf(d) === mondayOf(p);
    // Über einen erledigten Plan-Tag hinweg nur in derselben Woche: Danach gehört die Einheit zum nächsten
    const steps = [
      (d, p) => d > p && sameWeek(d, p),
      (d, p) => d < p && sameWeek(d, p) && p < today && !on(p).some((x) => x.skipKind) && !isLoose(split, d),
      (d, p) => d > p && d <= addDays(p, 7) && !between(p, d, (x) => didIt(x, split) || out.has(x)),
      (d, p) => d < p && d >= addDays(p, -7) && p < today && !on(p).some((x) => x.skipKind) && !isLoose(split, d) && !between(d, p, () => true)
    ];
    for (const fits of steps) for (const p of missed) {
      if (out.has(p)) continue;
      const by = extras.find((d) => left.has(d) && fits(d, p));
      if (by) { out.set(p, by); left.delete(by); }
    }
    return out;
  }
  const madeUpOn = (iso, split) => madeUp(split).get(iso) || null;
  function slot(iso) {
    const split = plannedOn(iso);
    if (!split) return null;
    const logs = on(iso);
    const log = didIt(iso, split);
    if (log) return { kind: 'done', split, log, by: iso };
    const by = madeUpOn(iso, split);                                        // Nachgeholt schlägt auch Skip und Krank
    if (by) return { kind: 'madeup', split, log: didIt(by, split), by };
    const marked = logs.find((x) => x.skipKind);
    if (marked) return { kind: marked.skipKind, split, log: marked, by: null };
    if (iso >= today) return { kind: 'planned', split, log: null, by: null };
    if (logs.length && !logs.some(isWorkoutSession)) return { kind: 'checked', split, log: logs[0], by: null };
    // Verpasst ist ein Plan-Tag erst, wenn schon nach diesem Plan trainiert wurde und es ihn damals gab
    const known = (sessions || []).some((s) => s.date <= iso && isWorkoutSession(s) && (belongs(s, split) || ((usable(split) || split.gone) && madeOn(split) <= iso && ids.has(s.splitId))));
    return { kind: known ? 'open' : 'fresh', split, log: null, by: null };
  }
  /** Ohne eigenen Wochentag: gar keiner festgelegt, oder (Pläne aus 4.7.2) ein anderes Training steht schon an diesem Tag. */
  const noDay = (sp) => [...splitWeekdays(sp)].every((wd) => list.find((x) => splitWeekdays(x).has(wd)) !== sp);
  /** Trainingstage, die in der Woche ab monday keinen festen Wochentag hatten (gelten einmal je Woche). */
  function looseIn(monday) {
    const sunday = addDays(monday, 6);
    const fixed = new Set();
    for (let i = 0; i < 7; i++) { const p = plannedOn(addDays(monday, i)); if (p) fixed.add(p.id); }
    const now = list.filter((sp) => usable(sp) && noDay(sp) && !(sp.daySince && sp.daySince[0] > monday) && !past.some((p) => p.split.id === sp.id && p.d > 0 && p.until > sunday));
    const then = past.filter((p) => p.d === 0 && p.until > monday && (!p.from || p.from <= sunday)).map((p) => p.split);
    return [...now, ...then].filter((sp, i, all) => !fixed.has(sp.id) && all.findIndex((x) => x.id === sp.id) === i
      && (sunday >= today || (sessions || []).some((s) => s.date <= sunday && belongs(s, sp))));
  }
  return { plannedOn, slot, looseIn };
}

/* ---------- PR-Erkennung, Symmetrie & Konsistenz-Telemetrie ---------------- */

/**
 * Ermittelt historische Bestwerte (e1RM, Maximalgewicht, Satzvolumen) einer Übung an einem Gerät.
 * untilDate/untilTs: nur Einheiten bis zu diesem Tag (am selben Tag: nur vorher gespeicherte) – beim Bearbeiten
 * oder Nachtragen zählen spätere Einheiten nicht mit.
 * bwTotal: true = nur Sätze mit Körpergewicht-Gesamtlast, false = nur Sätze ohne, null = alle (wie bisher).
 * bwBase: Gesamtlast-Sätze auf diese Basis umgerechnet vergleichen (siehe setOnBase).
 */
export function exerciseRecords(sessions, exerciseId, machineId, excludeSessionId = null, untilDate = null, untilTs = null, bwTotal = null, bwBase = null) {
  let bestE1rm = 0;
  let bestWeight = 0;
  let bestSetVolume = 0;
  let bestDate = null;
  let count = 0;

  for (const sess of sessions || []) {
    if (!isWorkoutSession(sess)) continue;
    if (excludeSessionId && sess.id === excludeSessionId) continue;
    if (untilDate && sess.date > untilDate) continue;
    if (untilDate && untilTs !== null && sess.date === untilDate && (sess.timestamp || 0) > untilTs) continue;
    for (const entry of sess.entries) {
      if (entry.exerciseId !== exerciseId || entry.machineId !== machineId) continue;
      let hadWork = false;
      for (const raw of entry.sets || []) {
        if (!isWorkingSet(raw)) continue;
        if (bwTotal !== null && isBwTotalSet(raw) !== bwTotal) continue;
        const s = setOnBase(raw, bwBase);
        const w = Number(s.weight) || 0;
        if (w <= 0) continue;
        hadWork = true;
        const e1 = calcE1RM(w, s.reps, s.partials);
        const vol = calcSetVolume(s);
        if (e1 > bestE1rm) { bestE1rm = e1; bestDate = sess.date; }
        if (w > bestWeight) bestWeight = w;
        if (vol > bestSetVolume) bestSetVolume = vol;
      }
      if (hadWork) count++;
    }
  }
  return { bestE1rm, bestWeight, bestSetVolume, bestDate, count };
}

/**
 * e1RM-Bestwert erst ab einem spürbaren Abstand (Rundungsrauschen): 0,15 kg – bei kleinen Lasten 0,5 %, damit dort
 * eine Wiederholung mehr zählt (z. B. 4 kg × 13 nach 4 kg × 12).
 */
export const e1rmBeats = (e1, best) => e1 > best + Math.min(0.15, Math.max(0, best) * 0.005) + 1e-9;

/**
 * Prüft, ob ein einzelner Satz einen historischen Bestwert schlägt (setzt vorhandene Historie voraus).
 * Die Werte im laufenden Training stehen als Text da („62,5“) und werden wie Zahlen gelesen.
 * earlierSets: heute schon abgehakte Sätze derselben Übung – dieselbe Leistung zählt nur einmal als Bestwert.
 */
export function detectSetPR({ sessions, exerciseId, machineId, set, excludeSessionId = null, untilDate = null, untilTs = null, earlierSets = [] }) {
  const num = (v) => parseNum(v) || 0;
  if (!set || set.type === 'warmup') return { isPR: false };
  const w = num(set.weight);
  const r = num(set.reps);
  if (w <= 0 || r <= 0) return { isPR: false };

  // Gesamtlast-Sätze nur mit Gesamtlast-Sätzen vergleichen, alte Zusatzgewicht-Sätze nur mit alten
  const bwTotal = isBwTotalSet(set);
  const bwBase = bwTotal ? Number(set.bwBase) : null;
  const rec = exerciseRecords(sessions, exerciseId, machineId, excludeSessionId, untilDate, untilTs, bwTotal, bwBase);
  if (!rec.count) return { isPR: false, firstBaseline: true };

  let bestE1rm = rec.bestE1rm;
  let bestWeight = rec.bestWeight;
  for (const x of earlierSets || []) {
    if (!x || x === set || !x.completed || x.type === 'warmup') continue;
    if (isBwTotalSet(x) !== bwTotal) continue;
    const s = setOnBase(x, bwBase);
    const sw = num(s.weight);
    const sr = num(s.reps);
    if (sw <= 0 || sr <= 0) continue;
    bestE1rm = Math.max(bestE1rm, calcE1RM(sw, sr, s.partials));
    bestWeight = Math.max(bestWeight, sw);
  }

  const e1rm = calcE1RM(w, r, set.partials);
  const isE1rmPR = e1rmBeats(e1rm, bestE1rm);
  const isWeightPR = w > bestWeight + 0.01;
  if (!isE1rmPR && !isWeightPR) {
    return { isPR: false, e1rm, prevBestE1rm: bestE1rm, prevBestWeight: bestWeight };
  }

  return {
    isPR: true,
    isE1rmPR,
    isWeightPR,
    e1rm: Math.round(e1rm * 10) / 10,
    prevBestE1rm: Math.round(bestE1rm * 10) / 10,
    deltaE1rm: Math.round((e1rm - bestE1rm) * 10) / 10,
    weight: w,
    reps: r,
    prevBestWeight: bestWeight
  };
}

/**
 * Alle PRs einer gespeicherten Einheit im Vergleich zu allen zeitlich früheren Einheiten (früheres Datum oder am selben
 * Tag vorher gespeichert) – je Übung und Gerät höchstens einer, auch wenn die Übung zweimal in der Einheit steht:
 * zuerst das e1RM (bester Satz), sonst eine neue Höchstlast. So zeigt der Recap dieselben Bestwerte wie die Marken am Satz.
 */
export function sessionPRs(sessions, targetSession) {
  if (!targetSession || !isWorkoutSession(targetSession)) return [];
  const tts = targetSession.timestamp || 0;
  const prior = (sessions || []).filter((s) =>
    s && s.id !== targetSession.id && isWorkoutSession(s)
    && (s.date < targetSession.date || (s.date === targetSession.date && (s.timestamp || 0) <= tts))
  );
  const groups = new Map();
  for (const entry of targetSession.entries || []) {
    const key = `${entry.exerciseId}|${entry.machineId}`;
    if (!groups.has(key)) groups.set(key, { exerciseId: entry.exerciseId, machineId: entry.machineId, sets: [] });
    for (const s of entry.sets || []) if (isWorkingSet(s) && Number(s.weight) > 0) groups.get(key).sets.push(s);
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  const prs = [];
  for (const g of groups.values()) {
    // Gesamtlast-Sätze (Körpergewicht) und Sätze ohne werden getrennt mit ihrer eigenen Historie verglichen
    let e1rmPr = null;
    let weightPr = null;
    for (const bwTotal of [false, true]) {
      const own = g.sets.filter((s) => isBwTotalSet(s) === bwTotal);
      if (!own.length) continue;
      const bwBase = bwTotal ? Number(own[0].bwBase) : null;
      const rec = exerciseRecords(prior, g.exerciseId, g.machineId, targetSession.id, null, null, bwTotal, bwBase);
      if (!rec.count) continue;
      let bestE1 = 0;
      let bestSet = null;
      let heavy = null;
      let heavyLoad = 0;
      for (const s of own) {
        const load = Number(setOnBase(s, bwBase).weight);
        const e1 = calcE1RM(load, s.reps, s.partials);
        if (e1 > bestE1) { bestE1 = e1; bestSet = s; }
        if (load > heavyLoad) { heavyLoad = load; heavy = s; }
      }
      if (bestSet && e1rmBeats(bestE1, rec.bestE1rm)) {
        if (!e1rmPr) e1rmPr = { kind: 'e1rm', exerciseId: g.exerciseId, machineId: g.machineId, weight: bestSet.weight, reps: bestSet.reps, e1rm: r1(bestE1), deltaE1rm: r1(bestE1 - rec.bestE1rm) };
      } else if (heavy && heavyLoad > rec.bestWeight + 0.01) {
        if (!weightPr) weightPr = { kind: 'weight', exerciseId: g.exerciseId, machineId: g.machineId, weight: heavy.weight, reps: heavy.reps, e1rm: r1(calcE1RM(heavy.weight, heavy.reps, heavy.partials)), deltaE1rm: 0, prevBestWeight: rec.bestWeight };
      }
    }
    if (e1rmPr || weightPr) prs.push(e1rmPr || weightPr);
  }
  return prs.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === 'e1rm' ? -1 : 1));
}

const PUSH_CATS = new Set(['Brust', 'Schultern', 'Trizeps']);
const PULL_CATS = new Set(['Rücken', 'Bizeps']);
const UPPER_CATS = new Set(['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Bauch']);
const LOWER_CATS = new Set(['Beine', 'Po']);

/** Muskeln eines Eintrags: aus der Übung, bei gelöschten aus der Momentaufnahme im Eintrag. */
export const muscleSource = (ex, entry) => ex || (entry && entry.category ? entry : null);

/** Analysiert Muskelgruppen-Symmetrie (Push/Pull & Ober-/Unterkörper) der letzten N Tage. */
export function calcMuscleSymmetry(sessions, exercises, today, days = 28) {
  const from = addDays(today, -(days - 1));
  const exMap = new Map((exercises || []).map((e) => [e.id, e]));
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));

  for (const sess of sessions || []) {
    if (!isWorkoutSession(sess) || sess.date < from || sess.date > today) continue;
    for (const e of sess.entries) {
      const ex = muscleSource(exMap.get(e.exerciseId), e);
      const cat = ex?.category || 'Sonstiges';
      const workSets = (e.sets || []).filter(isWorkingSet).length;
      if (!workSets) continue;
      counts[cat] = (counts[cat] || 0) + workSets;
      for (const sec of ex?.secondaryCategories || []) if (sec !== cat && sec in counts) counts[sec] += workSets * 0.5;   // Nebenmuskeln halb, wie überall
    }
  }

  let push = 0;
  let pull = 0;
  let upper = 0;
  let lower = 0;
  for (const [cat, n] of Object.entries(counts)) {
    if (PUSH_CATS.has(cat)) push += n;
    if (PULL_CATS.has(cat)) pull += n;
    if (UPPER_CATS.has(cat)) upper += n;
    if (LOWER_CATS.has(cat)) lower += n;
  }

  const ppTotal = push + pull;
  const ulTotal = upper + lower;
  const pushShare = ppTotal ? Math.round((push / ppTotal) * 100) : 50;
  const upperShare = ulTotal ? Math.round((upper / ulTotal) * 100) : 50;

  let pushPullStatus = 'Zu wenig Daten';
  if (ppTotal >= 6) {
    const ratio = pull > 0 ? push / pull : 9;
    if (ratio >= 0.8 && ratio <= 1.35) pushPullStatus = 'Ausgewogen';
    else if (ratio > 1.35) pushPullStatus = 'Push-lastig';
    else pushPullStatus = 'Pull-lastig';
  }

  let upperLowerStatus = 'Zu wenig Daten';
  if (ulTotal >= 6) {
    const ratio = lower > 0 ? upper / lower : 9;
    if (ratio >= 1.2 && ratio <= 2.4) upperLowerStatus = 'Ausgewogen';
    else if (ratio > 2.4) upperLowerStatus = 'Oberkörper-lastig';
    else upperLowerStatus = 'Unterkörper-lastig';
  }

  return {
    days,
    counts,
    push,
    pull,
    pushShare,
    pullShare: 100 - pushShare,
    pushPullStatus,
    upper,
    lower,
    upperShare,
    lowerShare: 100 - upperShare,
    upperLowerStatus
  };
}

/** Konsistenz-Telemetrie: 12-Wochen-Aktivität, Wochen-Streak & 28-Tage-Tonnage-Trend. */
export function calcConsistencyTelemetry(sessions, machines, today, weeks = 12) {
  const curMonday = mondayOf(today);
  const startMonday = addDays(curMonday, -(weeks - 1) * 7);
  const machMap = new Map((machines || []).map((m) => [m.id, m]));

  const weekCounts = Array.from({ length: weeks }, (_, idx) => {
    const mon = addDays(startMonday, idx * 7);
    return { monday: mon, workouts: 0, sets: 0, label: idx === weeks - 1 ? 'Akt.' : `${weeks - 1 - idx}W` };
  });

  const d28Start = addDays(today, -27);
  const d56Start = addDays(today, -55);
  const d29End = addDays(today, -28);

  let workouts28 = 0;
  let prevWorkouts28 = 0;
  let tonnage28Kg = 0;
  let prevTonnage28Kg = 0;

  for (const sess of sessions || []) {
    if (!isWorkoutSession(sess) || sess.date > today) continue;
    const mon = mondayOf(sess.date);
    const wIdx = Math.round((dayIndex(mon) - dayIndex(startMonday)) / 7);
    let sessSets = 0;
    let sessKg = 0;
    for (const e of sess.entries) {
      const m = machMap.get(e.machineId);
      const unit = (m && m.unit) || e.unit || 'kg';
      for (const s of e.sets || []) {
        if (!isWorkingSet(s)) continue;
        sessSets++;
        if (unit === 'kg') sessKg += calcSetVolume(s);
      }
    }
    if (wIdx >= 0 && wIdx < weeks) {
      weekCounts[wIdx].workouts++;
      weekCounts[wIdx].sets += sessSets;
    }
    if (sess.date >= d28Start) {
      workouts28++;
      tonnage28Kg += sessKg;
    } else if (sess.date >= d56Start && sess.date <= d29End) {
      prevWorkouts28++;
      prevTonnage28Kg += sessKg;
    }
  }

  // Wochen in Folge über den ganzen Verlauf; die laufende Woche zählt mit, sobald trainiert wurde
  const trained = new Set((sessions || []).filter((x) => isWorkoutSession(x) && x.date <= today).map((x) => mondayOf(x.date)));
  let currentStreakWeeks = 0;
  for (let mon = trained.has(curMonday) ? curMonday : addDays(curMonday, -7); trained.has(mon); mon = addDays(mon, -7)) currentStreakWeeks++;

  let bestStreakWeeks = 0;
  let run = 0;
  let prev = null;
  for (const mon of [...trained].sort()) {
    run = prev !== null && addDays(prev, 7) === mon ? run + 1 : 1;
    bestStreakWeeks = Math.max(bestStreakWeeks, run);
    prev = mon;
  }

  const maxWeekWorkouts = Math.max(1, ...weekCounts.map((w) => w.workouts));
  // Vergleichen lohnt erst, wenn die vier Wochen davor von Anfang an dabei sind (sonst „+320 %“ nach fünf Wochen)
  const fullBefore = (sessions || []).some((x) => isWorkoutSession(x) && x.date <= d56Start);
  const tonnageDeltaPct = fullBefore && prevTonnage28Kg > 100
    ? Math.round(((tonnage28Kg - prevTonnage28Kg) / prevTonnage28Kg) * 100)
    : null;

  return {
    currentStreakWeeks,
    bestStreakWeeks,
    workouts28,
    prevWorkouts28,
    tonnage28Kg: Math.round(tonnage28Kg),
    prevTonnage28Kg: Math.round(prevTonnage28Kg),
    tonnageDeltaPct,
    maxWeekWorkouts,
    weekGrid: weekCounts
  };
}
