/* Reine Ernährungs-Berechnungen (ohne DOM). */

import {
  pad2, todayIso, isValidIso, addDays, isoTs, fmtNum, parseNum, parseKcal, clamp, uid
} from './utils.js';
import { isWorkoutSession, planCalendar } from './workout-math.js';
import { S, Idx, str, dedupeById } from './state.js';

/* ==========================================================================
   14 · ERNÄHRUNG
   Eigenständiges Modul: Lebensmittel (Produkte und Netto-Analysen), Tages-
   einträge und persönliche Tagesziele. Nutzt dieselbe Infrastruktur wie der
   Trainings-Kern (Speicher, Sheets, Morphing, Backup), ist fachlich aber
   unabhängig davon.

   Speicher: drei Einträge im vorhandenen „meta“-Speicher – bewusst OHNE
   Versionssprung der Datenbank (ein Sprung würde ältere, noch offene Fenster
   bzw. eine zurückgespielte Vorversion aussperren):
     nutriFoods  – [Lebensmittel]   nutriLog – [Einträge]   nutriGoals – [Ziele ab Datum]
   Jede Änderung wird als Operation in EINER Transaktion auf den gespeicherten
   Stand angewendet (lesen → ändern → schreiben). Zwei offene Fenster können
   sich dadurch keine Einträge gegenseitig überschreiben.

   Einträge speichern eine Kopie der 100-g-Werte. Wird ein Produkt später
   korrigiert, bleiben frühere Tage dadurch unverändert.
   Fotos/Kamerabilder werden nie gespeichert – der Scanner liest nur die Zahl.
   ========================================================================== */

export const NUTRI_KEYS = ['kcal', 'carbs', 'protein', 'fat', 'fiber'];
export const NUTRI_META = {
  kcal: { label: 'Kalorien', short: 'Kalorien', unit: 'kcal', digits: 0, max: 900 },
  carbs: { label: 'Kohlenhydrate', short: 'KH', unit: 'g', digits: 1, max: 100 },
  protein: { label: 'Eiweiß', short: 'Eiweiß', unit: 'g', digits: 1, max: 100 },
  fat: { label: 'Fett', short: 'Fett', unit: 'g', digits: 1, max: 100 },
  fiber: { label: 'Ballaststoffe', short: 'Ballaststoffe', unit: 'g', digits: 1, max: 100 }
};
export const NUTRI_MAX_GRAMS = 5000;            // ein Tagebuch-Eintrag
export const RECIPE_MAX_GRAMS = 50000;          // Zutat bzw. fertiges Gericht einer Netto-Analyse (Meal-Prep)
export const OFF_TIMEOUT_MS = 9000;
export const ZXING_SRC = 'vendor/zxing-browser.min.js';   // liegt im Repo und im Offline-Cache (sw.js) – kein CDN
export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
export const nowHHMM = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
/** Nährwert formatiert: kcal ohne, Gramm mit einer Nachkommastelle. */
export const fmtN = (key, v) => fmtNum(key === 'kcal' ? Math.round(Number(v) || 0) : r1(v), NUTRI_META[key].digits);
export const fmtG = (g) => `${fmtNum(r1(g), 1)}\u00a0g`;

export function emptyTotals() { return { kcal: 0, carbs: 0, protein: 0, fat: 0, fiber: 0 }; }

/** Nicht negative Zahl aus beliebiger Eingabe (null = leer bzw. unlesbar). */
export function nonNeg(v, max = Infinity) {
  const n = parseNum(v);
  if (n === null || n < 0) return null;
  return Math.min(n, max);
}

/** Von Hand getippte Menge: „1.250“ g sind 1250, nicht 1,25 (die App schreibt Tausender selbst mit Punkt). */
export const typedAmount = (v, max = Infinity) => nonNeg(parseKcal(v), max);

/** loose: Schnell-Einträge/-Gerichte (Werte je Portion statt je 100 g) dürfen größer sein. */
function normPer100(p, loose = false, fine = false) {
  const src = p && typeof p === 'object' ? p : {};
  const out = {};
  for (const k of NUTRI_KEYS) {
    const v = nonNeg(src[k], loose ? (k === 'kcal' ? 9000 : 1000) : NUTRI_META[k].max) || 0;
    out[k] = fine ? Math.round(v * 1000) / 1000 : r1(v);
  }
  return out;
}

export function normPortion(p) {
  if (!p || typeof p !== 'object') return null;
  const grams = nonNeg(p.grams, RECIPE_MAX_GRAMS);       // „Ganzes Gericht“ kann über 5 kg liegen
  const label = str(p.label).trim().slice(0, 40);
  if (!grams || !label) return null;
  return { id: str(p.id) || uid('por'), label, grams: r1(grams) };
}

export function normRecipeItem(it) {
  if (!it || typeof it !== 'object') return null;
  const grams = typedAmount(it.grams, RECIPE_MAX_GRAMS);
  if (!grams) return null;
  return { name: str(it.name).trim().slice(0, 80) || 'Zutat', foodId: str(it.foodId), grams: r1(grams), per100: normPer100(it.per100) };
}

export function normFood(f) {
  if (!f || typeof f !== 'object' || !f.id) return null;
  const name = str(f.name).trim().slice(0, 80);
  if (!name) return null;
  const out = {
    id: str(f.id),
    kind: f.kind === 'recipe' ? 'recipe' : 'product',
    name,
    brand: str(f.brand).trim().slice(0, 60),
    barcode: str(f.barcode).replace(/\D/g, '').slice(0, 20),
    per100: normPer100(f.per100, f.quick === true, f.kind === 'recipe'),   // Gerichte genauer: Sie werden oft kiloweise gerechnet
    portions: dedupeById((Array.isArray(f.portions) ? f.portions : []).map(normPortion).filter(Boolean)).slice(0, 12),
    createdAt: Number.isFinite(Number(f.createdAt)) ? Number(f.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(f.updatedAt)) ? Number(f.updatedAt) : 0,
    lastUsedAt: Number.isFinite(Number(f.lastUsedAt)) ? Number(f.lastUsedAt) : 0,
    uses: Math.max(0, parseInt(f.uses, 10) || 0)
  };
  if (f.quick === true && out.kind === 'product') out.quick = true;
  if (out.kind === 'recipe' && f.recipe && typeof f.recipe === 'object') {
    const items = (Array.isArray(f.recipe.items) ? f.recipe.items : []).map(normRecipeItem).filter(Boolean);
    const net = nonNeg(f.recipe.netWeight, NUTRI_MAX_GRAMS * 10);
    out.recipe = { items, netWeight: net ? r1(net) : r1(items.reduce((n, it) => n + it.grams, 0)) };
  }
  return out;
}

export function normNutriEntry(e) {
  if (!e || typeof e !== 'object' || !e.id || !isValidIso(e.date)) return null;
  const grams = nonNeg(e.grams, NUTRI_MAX_GRAMS);
  if (!grams) return null;
  const out = {
    id: str(e.id),
    date: e.date,
    time: TIME_RE.test(e.time) ? e.time : '12:00',
    createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : isoTs(e.date),
    foodId: str(e.foodId),
    name: str(e.name).trim().slice(0, 80) || 'Lebensmittel',
    grams: r1(grams),
    per100: normPer100(e.per100, e.quick === true, e.quick !== true)
  };
  if (str(e.brand).trim()) out.brand = str(e.brand).trim().slice(0, 60);
  if (e.kind === 'recipe') out.kind = 'recipe';
  if (e.quick === true) out.quick = true;
  if (e.portion && typeof e.portion === 'object' && str(e.portion.label).trim()) {
    out.portion = { label: str(e.portion.label).trim().slice(0, 40), count: Math.round(clamp(Number(e.portion.count) || 1, 0.01, 99) * 100) / 100 };
  }
  return out;
}

function normGoalValue(k, raw0) {
  const v = nonNeg(k === 'kcal' ? parseKcal(raw0) : raw0, k === 'kcal' ? 20000 : 2000);
  return v ? (k === 'kcal' ? Math.round(v) : r1(v)) : null;
}

/**
 * Ziel-Datensatz ab einem Datum. Optional mit eigenem Ziel für Trainingstage:
 * trainOn = true → an Trainingstagen gelten die Werte aus train (leeres Feld = Wert wie an Ruhetagen).
 */
export function normGoal(g) {
  if (!g || typeof g !== 'object' || !isValidIso(g.from)) return null;
  const out = { from: g.from };
  for (const k of NUTRI_KEYS) out[k] = normGoalValue(k, g[k]);
  const src = g.train && typeof g.train === 'object' ? g.train : {};
  out.train = {};
  for (const k of NUTRI_KEYS) out.train[k] = normGoalValue(k, src[k]);
  out.trainOn = g.trainOn === true;
  return out;
}

/**
 * Wurde an einem Tag trainiert? Maßgeblich ist der Trainings-Log: eine Einheit mit Übungen → Trainingstag,
 * ein abgehakter Ruhetag, Skip oder Krank → Ruhetag. Ohne Log zählt für heute (und künftige Tage) der Wochenplan, außer das
 * Training wurde vorgezogen – vergangene
 * Tage ohne Einheit gelten als Ruhetag.
 */
export function isTrainingDay(date) {
  const logs = Idx.sessionsOn(date);
  if (logs.some(isWorkoutSession)) return true;
  if (logs.some((x) => x.isRestDay || x.skipKind)) return false;
  if (date === todayIso() && S.draft && S.draft.date === date && Array.isArray(S.draft.entries) &&
      S.draft.entries.some((e) => Array.isArray(e.sets) && e.sets.some((st) => st.completed))) return true;
  if (date < todayIso()) return false;
  // Vorgezogen heißt erledigt: Der Plan-Tag selbst ist dann ein Ruhetag, wie im Reiter Training
  const slot = planCalendar({ splits: S.splits, sessions: S.sessions, today: todayIso(), sessionsOn: (iso) => Idx.sessionsOn(iso) }).slot(date);
  return Boolean(slot) && slot.kind !== 'madeup';
}

/** Zeitlich sortierte, eindeutige Ziel-Liste (je Datum höchstens ein Eintrag). */
export function normGoalList(list) {
  const byFrom = new Map();
  for (const g of (Array.isArray(list) ? list : []).map(normGoal).filter(Boolean)) byFrom.set(g.from, g);
  return Array.from(byFrom.values()).sort((a, b) => a.from.localeCompare(b.from));
}

/** Werte eines Eintrags (100-g-Werte × Menge). */
export function entryValues(e) {
  const f = (Number(e.grams) || 0) / 100;
  const out = {};
  for (const k of NUTRI_KEYS) out[k] = (Number(e.per100 && e.per100[k]) || 0) * f;
  return out;
}
export function sumEntries(list) {
  const t = emptyTotals();
  for (const e of list) {
    const v = entryValues(e);
    for (const k of NUTRI_KEYS) t[k] += v[k];
  }
  return t;
}
export function valuesFor(per100, grams) {
  const f = (Number(grams) || 0) / 100;
  const out = {};
  for (const k of NUTRI_KEYS) out[k] = (Number(per100[k]) || 0) * f;
  return out;
}

/**
 * Wie viel passt noch bis zum Kalorienziel – ausschließlich nach Kalorien.
 * Rückgabe: { state: 'nogoal' | 'full' | 'nokcal' | 'ok', max } – max in Gramm bzw. Portionen (perPortion).
 */
export function maxAmountForKcal(goalKcal, baseKcal, kcalPerUnit, perPortion = false) {
  // +1e-9: Gleitkomma-Reste (0,29 × 100 = 28,999…) dürfen kein Gramm kosten
  if (!goalKcal) return { state: 'nogoal', max: null };
  const rest = goalKcal - (Number(baseKcal) || 0);
  if (rest <= 0.5) return { state: 'full', max: 0 };
  const kcal = Number(kcalPerUnit) || 0;
  if (kcal <= 0) return { state: 'nokcal', max: null };
  return { state: 'ok', max: perPortion ? Math.floor((rest * 10) / kcal + 1e-9) / 10 : Math.floor((rest * 100) / kcal + 1e-9) };
}

/**
 * Differenz zum Tagesziel für die Kacheln: 'open' (value = noch offen), 'over' (value = Überschuss),
 * 'exact' (Punktlandung, Rundung auf die Anzeige-Genauigkeit) oder 'nogoal'.
 */
export function goalGap(key, eaten, goal) {
  if (!(goal > 0)) return { state: 'nogoal', value: null };
  const step = key === 'kcal' ? 1 : 0.1;
  const diff = Math.round(((Number(eaten) || 0) - goal) / step) * step;
  if (Math.abs(diff) < step / 2) return { state: 'exact', value: 0 };
  return diff < 0 ? { state: 'open', value: Math.round(-diff * 10) / 10 } : { state: 'over', value: Math.round(diff * 10) / 10 };
}

/**
 * Netto-Analyse-Entwurf normalisieren (Meta netAnalysisDraft). Leerer Entwurf (kein Name, keine Zutat) → null.
 * Gewichte bleiben als Eingabetext erhalten, damit angefangene Eingaben (z. B. „12,“) nicht verloren gehen.
 */
export function normNetDraft(d) {
  if (!d || typeof d !== 'object') return null;
  const items = (Array.isArray(d.items) ? d.items : []).slice(0, 60).map((it) => {
    if (!it || typeof it !== 'object') return null;
    const name = str(it.name).trim().slice(0, 80);
    if (!name) return null;
    return { key: str(it.key) || uid('it'), name, foodId: str(it.foodId), per100: normPer100(it.per100), grams: str(it.grams).slice(0, 12) };
  }).filter(Boolean);
  const name = str(d.name).slice(0, 80);
  if (!name.trim() && !items.length) return null;
  return { name, items, net: str(d.net).slice(0, 12), netTouched: Boolean(d.netTouched), savedAt: Number.isFinite(Number(d.savedAt)) ? Number(d.savedAt) : Date.now() };
}

/** Netto-Analyse: Summen, Brutto, Netto und Werte je 100 g des fertigen Gerichts. */
export function netAnalysisCalc(items, netInput, netTouched) {
  let gross = 0;
  const tot = emptyTotals();
  for (const it of items) {
    const g = typedAmount(it.grams, RECIPE_MAX_GRAMS) || 0;
    gross += g;
    const v = valuesFor(it.per100, g);
    for (const k of NUTRI_KEYS) tot[k] += v[k];
  }
  const net = netTouched && str(netInput).trim() ? (typedAmount(netInput, RECIPE_MAX_GRAMS) || 0) : gross;
  const per100 = {};
  for (const k of NUTRI_KEYS) per100[k] = net > 0 ? (tot[k] / net) * 100 : 0;
  return { gross, net, tot, per100 };
}

/* ---------- Mahlzeiten und Gewohnheiten ---------------------------------------------- */
const MEALS = [[5, 'nachts', 'Nachts'], [11, 'morgens', 'Morgens'], [15, 'mittags', 'Mittags'], [18, 'nachmittags', 'Nachmittags'], [24, 'abends', 'Abends']];
/** Einträge eines Tages nach Tageszeit gruppiert, jüngste Mahlzeit zuerst: [{ id, label, entries, totals }]. */
export function mealsOf(entries) {
  const map = new Map();
  for (const e of entries) {
    const [, id, label] = MEALS.find(([until]) => Number(String(e.time).slice(0, 2)) < until) || MEALS[4];
    if (!map.has(id)) map.set(id, { id, label, entries: [] });
    map.get(id).entries.push(e);
  }
  const order = MEALS.map((m) => m[1]);
  return Array.from(map.values())
    .sort((a, b) => order.indexOf(b.id) - order.indexOf(a.id))
    .map((m) => ({ ...m, totals: sumEntries(m.entries) }));
}

const minutes = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
export const foodKey = (e) => e.foodId || `n:${String(e.name || '').trim().toLowerCase()}`;

/**
 * Was isst du sonst um diese Zeit? Einträge der letzten 28 Tage, höchstens zwei Stunden neben der Uhrzeit.
 * Jüngere und zeitlich nähere zählen mehr. Mindestens an zwei Tagen gegessen, und heute um diese Zeit noch nicht.
 * Rückgabe: jeweils der jüngste Eintrag des Lebensmittels als Vorlage (Menge und Portion).
 */
export function usualFoods(log, date, time, limit = 4) {
  const now = minutes(time);
  const from = addDays(date, -28);
  const eaten = new Set();
  const map = new Map();
  for (const e of log) {
    if (e.date < from || e.date > date) continue;
    const off = Math.abs(minutes(e.time) - now);
    if (off > 120) continue;
    const key = foodKey(e);
    if (e.date === date) { eaten.add(key); continue; }
    const age = Math.round((isoTs(date) - isoTs(e.date)) / 86400000);
    const hit = map.get(key) || { score: 0, days: new Set(), last: e };
    hit.score += Math.pow(0.5, age / 10) * (1 - off / 240);
    hit.days.add(e.date);
    if (e.date > hit.last.date || (e.date === hit.last.date && e.createdAt > hit.last.createdAt)) hit.last = e;
    map.set(key, hit);
  }
  return Array.from(map.entries())
    .filter(([key, h]) => h.days.size >= 2 && !eaten.has(key))
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, limit)
    .map(([, h]) => h.last);
}

/** Energie aus den Makros (4/4/9, Ballaststoffe 2). */
export const kcalFromMacros = (v) => 4 * (v.carbs || 0) + 4 * (v.protein || 0) + 9 * (v.fat || 0) + 2 * (v.fiber || 0);

export const foldText = (s) => String(s || '').toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const NUM = '(\\d{1,3}\\.\\d{3}|\\d{1,4}(?:[.,]\\d{1,2})?)';
const PACKS_RE = new RegExp(`(?:^|\\s)${NUM}\\s*[x×]\\s*${NUM}\\s*(?:g|gr|gramm|ml)(?=\\s|$)`, 'i');
const GRAMS_RE = new RegExp(`(?:^|\\s)${NUM}\\s*(?:g|gr|gramm|ml)(?=\\s|$)`, 'i');
const KILO_RE = new RegExp(`(?:^|\\s)${NUM}\\s*(?:kg|kilo|l|liter)(?=\\s|$)`, 'i');
const UNIT_RE = new RegExp(`(?:^|\\s)${NUM}\\s*(stk|stück|stücke|stueck|portion|portionen)(?=\\s|$)`, 'i');
const TIMES_RE = new RegExp(`(?:^|\\s)(?:${NUM}\\s*[x×]|[x×]\\s*${NUM})(?=\\s|$)`, 'i');
const BARE_RE = new RegExp(`(?:^|\\s)${NUM}(?=\\s|$)(?!\\s*%)`, 'g');              // „3,5 %“ gehört zum Namen

/**
 * Menge aus der Suche lösen: „skyr 250“, „250 g skyr“, „2 x 125 g milch“, „2x brötchen“, „skyr 2 becher“.
 * → { text, grams | count, unit?, sure } oder null. sure = Einheit steht dabei, sonst könnte die Zahl zum Namen gehören.
 */
export function splitAmount(query) {
  const q = String(query || '').trim().replace(/(\d)(el|tl)(?=\s|$)/gi, '$1 $2');
  const cut = (m) => `${q.slice(0, m.index)} ${q.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  const make = (m, key, n, rest = {}) => {
    const text = cut(m);
    return text && n > 0 && n <= (key === 'grams' ? NUTRI_MAX_GRAMS : 50) ? { text, [key]: n, sure: true, ...rest } : null;
  };
  let m = PACKS_RE.exec(q);
  if (m) return make(m, 'grams', r1(parseNum(m[1]) * parseNum(m[2])));
  m = GRAMS_RE.exec(q);
  if (m) return make(m, 'grams', parseKcal(m[1]));
  m = KILO_RE.exec(q);
  if (m) return make(m, 'grams', r1(parseNum(m[1]) * 1000));
  m = UNIT_RE.exec(q);
  if (m) return make(m, 'count', parseNum(m[1]), { unit: /^p/i.test(m[2]) ? 'portion' : 'stuck' });
  m = TIMES_RE.exec(q);
  if (m) return make(m, 'count', parseNum(m[1] ?? m[2]));
  m = Array.from(q.matchAll(BARE_RE)).pop();                                    // die letzte Zahl ist die Menge
  if (!m) return null;
  const n = parseKcal(m[1]);
  return make(m, n < 10 ? 'count' : 'grams', n, { sure: false });
}

/** Nennt das (gefaltete) Wort diese Portion? Jeder Wortanfang zählt, auch Mehrzahl: „becher“ → „Großer Becher“, „scheiben“ → „Scheibe“. */
export const namesPortion = (p, word) => word.length > 1 && foldText(p.label).split(/[^a-z0-9]+/).some((l) => l && (l.startsWith(word) || (SPOONS[word] && l.startsWith(SPOONS[word])) || (SPOONS[l] && word.startsWith(SPOONS[l])) || (l.length > 3 && word.startsWith(l))));

const SPOONS = { el: 'essl', tl: 'teel' };

/** Die mitgetippte Menge für ein bestimmtes Lebensmittel → { grams, portion? } wie im Tagebuch, null = nicht eindeutig. */
export function amountFor(food, amount) {
  if (!amount) return null;
  if (food.quick) {
    const n = amount.count || (amount.grams <= 50 && !amount.sure ? amount.grams : null);
    return n ? { grams: r1(n * 100), portion: { label: 'Portion', count: n } } : null;
  }
  const hay = foldText(`${food.name} ${food.brand || ''}`);
  const parts = hay.split(/[^a-z0-9]+/);
  // Kurze Wörter nur am Wortanfang („ei“ in „Eier“): „el“ steckt sonst in „Mandeln“
  const words = [amount.unit, ...foldText(amount.text).split(/\s+/).filter((w) => (w.length > 2 ? !hay.includes(w) : !parts.some((x) => x.startsWith(w))))].filter(Boolean);
  const named = food.portions.find((p) => words.some((w) => namesPortion(p, w)));
  const spoon = words.some((w) => SPOONS[w]);                                       // ein Löffel ist keine Handvoll
  if (spoon && !named) return null;
  const count = amount.count || (named && !amount.sure ? amount.grams : null);     // „12 el“
  if (!count) return { grams: r1(amount.grams) };
  const fits = food.portions.filter((p) => p.grams <= NUTRI_MAX_GRAMS);
  const p = named || (!words.length || fits.length === 1 ? fits[0] : null);        // „2 stück“ ohne passende Portion: nicht raten
  if (!p || p.grams * count > NUTRI_MAX_GRAMS) return null;
  if (!named && /handvoll|prise|schuss/.test(foldText(p.label))) return null;       // „10 stück mandeln“ sind keine zehn Handvoll
  return { grams: r1(p.grams * count), portion: { label: p.label, count } };
}

/** Portion eines Eintrags im Lebensmittel. Heißen zwei gleich, zählt die mit dem Gewicht von damals. */
export function portionOf(food, e) {
  const same = e.portion ? food.portions.filter((x) => x.label === e.portion.label) : [];
  return same.find((x) => Math.abs(x.grams * e.portion.count - e.grams) <= x.grams * 0.006 + 0.1) || same[0] || null;
}

/**
 * Früherer Eintrag als Vorlage mit den heutigen Werten: Name, Nährwerte und das heutige Gewicht der Portion.
 * Sonst trüge „1 × Ganzes Gericht“ nach dem Neukochen still das alte Gewicht ein.
 */
export function entryAsNow(e, food) {
  if (!e || !food) return e;
  const out = { ...e, name: food.name, per100: { ...food.per100 } };
  const p = e.portion && !food.quick && portionOf(food, e);
  if (p) {
    const grams = r1(p.grams * e.portion.count);
    // Die Anzahl ist auf 2 Stellen gerundet: kleine Abweichungen sind keine Änderung der Portion
    if (Math.abs(grams - e.grams) > p.grams * 0.006 + 0.1 && grams <= NUTRI_MAX_GRAMS) out.grams = grams;
  }
  return out;
}

/** Mengenangabe eines Eintrags: „2 × Becher · 900 g“, „1,5 Portionen“, „Schnell eingetragen“. */
export function amountText(e) {
  if (e.quick) {
    const n = Math.round(Number(e.grams) || 100) / 100;                  // auch Viertel: 0,25 Portionen
    return e.portion || n !== 1 ? `${fmtNum(n, 2)} ${n === 1 ? 'Portion' : 'Portionen'}` : 'Schnell eingetragen';
  }
  return e.portion ? `${fmtNum(e.portion.count, 2)} × ${e.portion.label} · ${fmtG(e.grams)}` : fmtG(e.grams);
}

/** Mengenangabe neben dem Namen: leer, wenn sie ihn nur wiederholt (Schnell-Eintrag ohne Namen). */
export function amountNote(e) {
  const text = amountText(e);
  return text === e.name ? '' : text;
}
