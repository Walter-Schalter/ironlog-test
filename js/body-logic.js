/* Körper: Gewicht, Trend, Prognose, Energiebilanz, Figur, Körperfett (ohne DOM). */

import { MONTHS, MONTHS_SHORT } from './constants.js';
import {
  todayIso, isValidIso, addDays, isoTs, dayIndex, parseNum, clamp, fmtNum, meanOf, plural, uid
} from './utils.js';
import { isWorkoutSession } from './workout-math.js';
import { sessionSummary } from './training-logic.js';
import { str } from './state.js';
import { fitTrend } from './trend.js';

export const fmtKg = (v, d = 1) => `${fmtNum(Math.round(v * Math.pow(10, d)) / Math.pow(10, d), d)} kg`;

/* ---------- Körpergewicht: reine Berechnungen (ohne DOM, getestet in tests/) ------------- */
const KCAL_PER_KG = 7700;
export const WEIGHT_MIN = 25;
export const WEIGHT_MAX = 400;

export const CM_MIN = 10;
export const CM_MAX = 300;
/**
 * Umfänge: Hals ein Wert; Brust, Schultern, Taille, Hüfte, Oberarm, Unterarm, Oberschenkel, Unterschenkel entspannt (_r)
 * und angespannt (_t). Ältere Check-ins mit nur einem Taillen-/Hüftwert zählen als entspannt (waist → waist_r).
 * Arme und Beine wahlweise für beide Seiten zusammen oder links/rechts getrennt (L/R).
 */
export const BODY_SINGLE = [['neck', 'Hals']];
export const BODY_PAIRS = [['chest', 'Brust', false], ['shoulders', 'Schultern', false], ['waist', 'Taille', false], ['hip', 'Hüfte', false], ['arm', 'Oberarm', true], ['forearm', 'Unterarm', true], ['thigh', 'Oberschenkel', true], ['calf', 'Unterschenkel', true]];
const BODY_LEGACY = { waist: 'waist_r', hip: 'hip_r' };   // bis 2.7: ein Wert → entspannt
/** Schlüssel eines Seitenwerts („armL_r“, „calfR_t“ …) – aus BODY_PAIRS abgeleitet, damit neue Umfänge nicht vergessen werden. */
const BODY_SIDED_KEY = new RegExp(`^(${BODY_PAIRS.filter((p) => p[2]).map((p) => p[0]).join('|')})[LR]_`);
export const hasSidedMeasures = (m) => Object.keys(m || {}).some((k) => BODY_SIDED_KEY.test(k));
export const BODY_KEYS = (() => {
  const out = BODY_SINGLE.map(([k, label]) => ({ key: k, label, short: label }));
  for (const [base, label, sided] of BODY_PAIRS) {
    for (const side of sided ? ['', 'L', 'R'] : ['']) {
      for (const [suf, state] of [['r', 'entspannt'], ['t', 'angespannt']]) {
        const sideTxt = side === 'L' ? ' links' : side === 'R' ? ' rechts' : '';
        out.push({ key: `${base}${side}_${suf}`, label: `${label}${sideTxt} ${state}`, short: `${label}${sideTxt}`, state });
      }
    }
  }
  return out;
})();
const BODY_KEY_SET = new Set(BODY_KEYS.map((f) => f.key));

/** Check-in: Datum, optional Gewicht, optional Umfänge (cm), optional Notiz. Ohne einen einzigen Wert: null. */
export function normWeight(w) {
  if (!w || typeof w !== 'object' || !isValidIso(w.date)) return null;
  const out = { id: str(w.id) || uid('bw'), date: w.date, createdAt: Number.isFinite(Number(w.createdAt)) ? Number(w.createdAt) : isoTs(w.date) };
  const kg = parseNum(w.kg);
  if (kg !== null && kg >= WEIGHT_MIN && kg <= WEIGHT_MAX) out.kg = Math.round(kg * 100) / 100;
  const m = {};
  if (w.m && typeof w.m === 'object') {
    for (const [k0, v] of Object.entries(w.m)) {
      const k = BODY_LEGACY[k0] && w.m[BODY_LEGACY[k0]] === undefined ? BODY_LEGACY[k0] : k0;
      if (!BODY_KEY_SET.has(k)) continue;
      const cm = parseNum(v);
      if (cm !== null && cm >= CM_MIN && cm <= CM_MAX) m[k] = Math.round(cm * 10) / 10;
    }
  }
  if (Object.keys(m).length) out.m = m;
  if (out.kg === undefined && !out.m) return null;
  const note = str(w.note).trim().slice(0, 80);
  if (note) out.note = note;
  return out;
}
export const kgList = (list) => list.filter((w) => w.kg !== undefined);

/** Letzter Wert eines Feldes vor einem Datum ('kg' oder Umfang-Schlüssel); null ohne Vorwert. */
export function prevBodyValue(list, date, key) {
  let hit = null;
  for (const c of list) {
    if (c.date >= date) break;
    const v = key === 'kg' ? c.kg : c.m && c.m[key];
    if (v !== undefined && v !== null) hit = v;
  }
  return hit;
}
/** Veränderung jedes Wertes eines Check-ins zum jeweils vorherigen Messwert desselben Feldes. */
export function checkinDeltas(list, checkin) {
  const out = {};
  if (checkin.kg !== undefined) {
    const p = prevBodyValue(list, checkin.date, 'kg');
    if (p !== null) out.kg = Math.round((checkin.kg - p) * 100) / 100;
  }
  for (const [k, v] of Object.entries(checkin.m || {})) {
    const p = prevBodyValue(list, checkin.date, k);
    if (p !== null) out[k] = Math.round((v - p) * 10) / 10;
  }
  return out;
}
/** Jüngster Stand je Feld: { key: { value, date, delta } } (delta zum Messwert davor). */
export function latestBodyValues(list) {
  const out = {};
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    const fields = { ...(c.kg !== undefined ? { kg: c.kg } : {}), ...(c.m || {}) };
    for (const [k, v] of Object.entries(fields)) {
      if (out[k]) continue;
      const p = prevBodyValue(list, c.date, k);
      out[k] = { value: v, date: c.date, delta: p === null ? null : Math.round((v - p) * (k === 'kg' ? 100 : 10)) / (k === 'kg' ? 100 : 10) };
    }
  }
  return out;
}
/**
 * Zwei Check-ins am selben Tag: der neuere ergänzt bzw. überschreibt nur die Felder, die er enthält
 * (morgens Gewicht, abends Maße → ein Check-in).
 */
export function mergeCheckins(older, newer) {
  const m = { ...(older.m || {}), ...(newer.m || {}) };
  // Gemeinsam oder je Seite: Es gilt, was zuletzt gemessen wurde, sonst stünden zwei Angaben für denselben Arm da
  for (const base of FIGURE_LIMBS) for (const suf of ['r', 't']) {
    const [both, ...sides] = ['', 'L', 'R'].map((sd) => `${base}${sd}_${suf}`);
    const has = (k) => newer.m && newer.m[k] !== undefined;
    if (has(both)) sides.forEach((k) => { if (!has(k)) delete m[k]; });
    else if (sides.some(has) && m[both] !== undefined) {
      sides.forEach((k) => { if (m[k] === undefined) m[k] = m[both]; });
      delete m[both];
    }
  }
  return normWeight({
    id: older.id, date: older.date, createdAt: newer.createdAt,
    kg: newer.kg !== undefined ? newer.kg : older.kg,
    m,
    note: newer.note || older.note
  });
}
/** Nach Datum sortiert, je Datum höchstens ein Wert (der zuletzt angelegte gewinnt). */
export function normWeightList(list) {
  const byDate = new Map();
  for (const w of (Array.isArray(list) ? list : []).map(normWeight).filter(Boolean)) {
    const cur = byDate.get(w.date);
    if (!cur || w.createdAt >= cur.createdAt) byDate.set(w.date, w);
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}
/** Gewicht, das an einem Tag galt: letzter Wert ≤ Tag; davor der erste erfasste Wert. Ohne Werte null. */
export function weightOn(all, date) {
  const list = kgList(all);
  if (!list.length) return null;
  let hit = null;
  for (const w of list) { if (w.date <= date) hit = w; else break; }
  return (hit || list[0]).kg;
}
/** Steigung der Ausgleichsgeraden (y je Einheit x); null bei weniger als zwei verschiedenen x. */
export function linSlope(points) {
  if (points.length < 2) return null;
  const mx = meanOf(points.map((p) => p.x));
  const my = meanOf(points.map((p) => p.y));
  let num = 0;
  let den = 0;
  for (const p of points) { num += (p.x - mx) * (p.y - my); den += (p.x - mx) * (p.x - mx); }
  return den > 0 ? num / den : null;
}

/**
 * Kennzahlen: aktueller Wert, Ø der letzten 7 Tage, Ø der 7 Tage davor und ihr Unterschied.
 */
export function weightStats(all, today) {
  const list = kgList(all);
  if (!list.length) return null;
  const latest = list[list.length - 1];
  const inRange = (from, to) => list.filter((w) => w.date >= from && w.date <= to).map((w) => w.kg);
  const avg7 = meanOf(inRange(addDays(today, -6), today));
  const prev7 = meanOf(inRange(addDays(today, -13), addDays(today, -7)));
  return {
    latest,
    avg7,
    prev7,
    weekDelta: avg7 !== null && prev7 !== null ? avg7 - prev7 : null
  };
}

/* ---------- Gewichtsziele & Prognose -------------------------------------------------------
   Zielgewicht + Zwischenziele (meta „weightGoals“, auch im Backup).
   Trend:    Niveau und Tempo gemeinsam aus allen Wiegungen geschätzt (trend.js).
   Prognose: vereinfachtes (linearisiertes) Modell nach Hall et al., Lancet 2011 – Grundlage des NIH Body Weight
             Planner. Bei gleichbleibender Ernährung lässt das Tempo nach, weil der Verbrauch mit dem Gewicht sinkt
             bzw. steigt (≈ 100 kJ je kg und Tag; 95 % einer Änderung nach ≈ 3 Jahren → Zeitkonstante ≈ 1 Jahr).
             Geeicht wird am gemessenen Trend: Er bildet die tatsächliche Energiebilanz ab, auch wenn
             Kalorien-Einträge fehlen. Die einfache lineare Hochrechnung wird zum Vergleich mitgeliefert.
   Ausgabe:  immer als Spanne (aus der Streuung der Messwerte), nie als Scheingenauigkeit.
   ------------------------------------------------------------------------------------------ */
export const WG = {
  windowDays: 28,          // Trendfenster
  slowDays: [56, 126],     // reicht das nicht: acht Wochen, sonst vier Monate, damit auch seltenes Wiegen einen Trend ergibt …
  slowCheckins: 4,         // … mit so vielen Check-ins …
  slowSpanDays: 21,        // … über mindestens so viele Tage
  minCheckins: 5,          // mindestens so viele Check-ins …
  minSpanDays: 10,         // … über mindestens so viele Tage
  stallPerWeek: 0.1,       // darunter (kg/Woche) gilt der Trend als Stillstand
  tauDays: 365,            // Zeitkonstante, mit der das Tempo nachlässt (Hall et al. 2011)
  reachLimit: 0.95,        // Ziele jenseits von 95 % der erreichbaren Änderung: mit aktuellem Tempo nicht erreichbar
  kcalPerKg: 7700,
  trendReachedFrom: '2026-12-29'   // bis dahin galt ein Ziel mit einer einzigen Wiegung als erreicht; das bleibt für ältere Wiegungen so
};

/** Zielgewicht + Zwischenziele in sauberer Form. Fehlendes/Ungültiges fällt weg. */
export function normWeightGoals(g) {
  const src = g && typeof g === 'object' && !Array.isArray(g) ? g : {};
  const kgOf = (v) => { const n = parseNum(v); return n !== null && n >= WEIGHT_MIN && n <= WEIGHT_MAX ? Math.round(n * 10) / 10 : null; };
  const t = src.target && typeof src.target === 'object' ? src.target : null;
  const tKg = t ? kgOf(t.kg) : null;
  const target = tKg === null ? null : {
    kg: tKg,
    setAt: isValidIso(t.setAt) ? t.setAt : todayIso(),
    startKg: kgOf(t.startKg),
    startDate: isValidIso(t.startDate) ? t.startDate : null
  };
  const seenKg = new Set();
  const seenId = new Set();
  const milestones = [];
  for (const m of Array.isArray(src.milestones) ? src.milestones : []) {
    const kg = m && typeof m === 'object' ? kgOf(m.kg) : null;
    if (kg === null || seenKg.has(kg)) continue;
    let id = typeof m.id === 'string' && m.id && !seenId.has(m.id) ? m.id : uid('wg');
    seenKg.add(kg); seenId.add(id);
    milestones.push({ id, kg });
  }
  return { target, milestones };
}

/**
 * Neues bzw. geändertes Zielgewicht. Der Start (Gewicht + Datum) bestimmt Richtung und Fortschritt: Er bleibt
 * erhalten, solange das Ziel in dieselbe Richtung zeigt und noch nicht erreicht ist – sonst beginnt die
 * Zählung beim aktuellen Gewicht neu. kg = null löscht Ziel und Zwischenziele.
 */
export function withWeightTarget(goals, kg, weights, today) {
  const g = normWeightGoals(goals);
  if (kg === null) return { target: null, milestones: [] };
  const next = Math.round(kg * 10) / 10;
  const st = g.target ? weightGoalStatus(g, weights, today) : null;
  if (st && st.startKg !== null && !st.reached && Math.sign(next - st.startKg) === st.dir) {
    const kept = normWeightGoals({ target: { ...g.target, kg: next, startKg: st.startKg, startDate: st.startDate }, milestones: g.milestones });
    // Liegt das neue Ziel schon hinter dem bisherigen Weg (z. B. von „zunehmen auf 80“ bei 76 kg auf 74), wäre es mit
    // dem alten Start sofort „erreicht“ – dann beginnt die Zählung beim aktuellen Gewicht neu.
    if (!weightGoalStatus(kept, weights, today).reached) return kept;
  }
  const list = kgList(weights).filter((w) => w.date <= today);
  const latest = list.length ? list[list.length - 1] : null;
  return normWeightGoals({ target: { kg: next, setAt: today, startKg: latest ? latest.kg : null, startDate: today }, milestones: g.milestones });
}

/** Trend, wie er an einem früheren Tag dastand (ein halbes Jahr davor genügt). Gemerkt, solange sich die Wiegungen nicht ändern. */
let trendMemo = { sig: '', at: new Map() };
function trendAt(list, date) {
  const sig = list.map((w) => `${w.date}:${w.kg}`).join();
  if (sig !== trendMemo.sig) trendMemo = { sig, at: new Map() };
  if (!trendMemo.at.has(date)) { const from = addDays(date, -180); trendMemo.at.set(date, weightTrend(list.filter((w) => w.date >= from), date)); }
  return trendMemo.at.get(date);
}

/**
 * Stand der Ziele: Richtung (aus Start und Ziel), Fortschritt, alle Etappen in Reihenfolge des Wegs,
 * erreichte Etappen mit Datum und die nächste offene Etappe. Erreicht ist eine Marke, sobald der Trend dort ankommt, ohne
 * Trend nach zwei Wiegungen hintereinander. Eine einzelne Wiegung (Wasser, Tippfehler) steht nur als touchedAt da.
 * Gerechnet wird mit dem Stand des jeweiligen Tages: Spätere Wiegungen nehmen Erreichtes nicht zurück.
 */
export function weightGoalStatus(goals, weights, today) {
  const g = normWeightGoals(goals);
  const list = kgList(weights).filter((w) => w.date <= today);
  const latest = list.length ? list[list.length - 1] : null;
  const out = {
    hasTarget: Boolean(g.target), targetKg: g.target ? g.target.kg : null,
    currentKg: latest ? latest.kg : null, currentDate: latest ? latest.date : null,
    startKg: null, startDate: null, dir: 0, progress: null, doneKg: null, totalKg: null,
    steps: [], next: null, reached: false, reachedAt: null
  };
  if (!g.target) return out;
  const t = g.target;
  let startKg = t.startKg;
  let startDate = t.startDate || t.setAt;
  if (startKg === null) {                                   // Ziel wurde ohne Gewicht angelegt: der erste Check-in danach ist der Start
    const first = list.find((w) => w.date >= startDate);
    if (first) { startKg = first.kg; startDate = first.date; }
  }
  const targetStep = { id: 'target', kind: 'target', kg: t.kg, off: false, reachedAt: null, touchedAt: null, restKg: null };
  if (startKg === null) {
    out.steps = [targetStep];
    out.next = targetStep;
    return out;
  }
  const dir = t.kg < startKg ? -1 : 1;
  const after = list.filter((w) => w.date >= startDate);
  const there = (v, kg) => dir * (v - kg) >= -1e-9;
  const touchedOn = (kg) => { const hit = after.find((w) => there(w.kg, kg)); return hit ? hit.date : null; };
  const reachedOn = (kg) => {
    const from = after.findIndex((w) => there(w.kg, kg));               // vor der ersten Wiegung am Ziel ist auch der Trend nicht dort
    for (let i = from; i >= 0 && i < after.length; i++) {
      const w = after[i];
      if (w.date < WG.trendReachedFrom && there(w.kg, kg)) return w.date;
      if (w.date < WG.trendReachedFrom) continue;
      if (!after.slice(Math.max(0, i - 4), i + 1).some((x) => there(x.kg, kg))) continue;   // Ausreißer lange her: der Trend ist nicht in der Nähe
      const trend = trendAt(list, w.date);
      if (trend.ok ? there(trend.trendKg, kg) : i > 0 && there(w.kg, kg) && there(after[i - 1].kg, kg)) return w.date;
    }
    return null;
  };
  const rest = (kg) => (latest ? Math.max(0, Math.round(dir * (kg - latest.kg) * 100) / 100) : null);
  const steps = g.milestones.map((m) => {
    const off = !(dir * (m.kg - startKg) > 1e-9 && dir * (t.kg - m.kg) > 1e-9);   // liegt nicht zwischen Start und Ziel
    return { id: m.id, kind: 'milestone', kg: m.kg, off, reachedAt: off ? null : reachedOn(m.kg), touchedAt: off ? null : touchedOn(m.kg), restKg: off ? null : rest(m.kg) };
  }).sort((a, b) => dir * (a.kg - b.kg));
  targetStep.reachedAt = reachedOn(t.kg);
  targetStep.touchedAt = touchedOn(t.kg);
  targetStep.restKg = rest(t.kg);
  steps.push(targetStep);
  const total = Math.abs(t.kg - startKg);
  const done = latest ? clamp(dir * (latest.kg - startKg), 0, total) : 0;
  out.startKg = startKg;
  out.startDate = startDate;
  out.dir = dir;
  out.steps = steps;
  out.reached = Boolean(targetStep.reachedAt);
  out.reachedAt = targetStep.reachedAt;
  out.next = out.reached ? null : steps.find((s) => !s.off && !s.reachedAt) || null;
  out.totalKg = total;
  out.doneKg = out.reached ? total : done;
  out.progress = total > 0 ? out.doneKg / total : 1;
  if (!out.reached && total > 0 && done >= total) {
    // Einmal am Ziel gewogen, der Trend aber noch nicht: „100 %“ widerspräche dem „noch nicht erreicht“ daneben
    const trend = trendAt(list, latest.date);
    if (trend.ok) { out.doneKg = clamp(dir * (trend.trendKg - startKg), 0, total); out.byTrend = true; }
    out.progress = Math.min(0.99, out.doneKg / total);
  }
  return out;
}

/** Ausgleichsgerade: Steigung, Achsenabschnitt und Standardfehler der Steigung (null bei weniger als 3 Punkten). */
export function linFit(points) {
  const n = points.length;
  if (n < 2) return null;
  const mx = meanOf(points.map((p) => p.x));
  const my = meanOf(points.map((p) => p.y));
  let sxx = 0;
  let sxy = 0;
  for (const p of points) { sxx += (p.x - mx) * (p.x - mx); sxy += (p.x - mx) * (p.y - my); }
  if (!(sxx > 0)) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let sse = 0;
  for (const p of points) { const e = p.y - (intercept + slope * p.x); sse += e * e; }
  return { slope, intercept, se: n > 2 ? Math.sqrt(sse / (n - 2) / sxx) : null, n };
}

/** Trendlinie über alle Wiegungen bis heute: [{ date, kg }] (leer ohne Wiegungen). Ihr Ende ist trendKg aus weightTrend. */
export function trendCurve(weights, today) {
  const pts = kgList(weights).filter((w) => w.date <= today);
  const fit = fitTrend(pts.map((w) => ({ x: dayIndex(w.date), y: w.kg })));
  return fit ? pts.map((w, i) => ({ date: w.date, kg: fit.curve[i] })) : [];
}

/** Reichen diese Wiegungen (aufsteigend) am Tag today für einen Trend? Kleinstes Fenster, das genügt; sonst das größte mit ok: false. */
function trendWindow(all, today) {
  const back = (days) => {
    const from = addDays(today, -(days - 1));
    const win = all.filter((w) => w.date >= from && w.date <= today);
    const n = win.length;
    return { ok: false, days, from, n, lastDate: n ? win[n - 1].date : null, spanDays: n ? dayIndex(win[n - 1].date) - dayIndex(win[0].date) : 0 };
  };
  const near = back(WG.windowDays);
  if (near.n >= WG.minCheckins && near.spanDays >= WG.minSpanDays) return { ...near, ok: true };
  let wide = near;
  for (const days of WG.slowDays) {
    wide = back(days);
    if (wide.n < WG.slowCheckins || wide.spanDays < WG.slowSpanDays) continue;
    // Die letzte Wiegung darf vier Wochen her sein, bei noch seltenerem Wiegen anderthalb Abstände (höchstens sechs Wochen)
    const pause = Math.max(WG.windowDays - 1, Math.min(42, 1.5 * wide.spanDays / (wide.n - 1)));
    if (dayIndex(today) - dayIndex(wide.lastDate) <= pause) return { ...wide, ok: true };
  }
  return wide;
}

/**
 * Gewichtstrend heute: Trendgewicht und Tempo aus trend.js. Gezeigt wird er erst, wenn die letzten 28 Tage genug hergeben
 * (mindestens 5 Wiegungen über 10 Tage), bei seltenem Wiegen die letzten acht Wochen oder vier Monate
 * (4 Wiegungen über drei Wochen). Ältere Wiegungen zählen mit, verlieren aber von selbst an Gewicht.
 * next: Die nächste Wiegung genügt.
 */
export function weightTrend(weights, today) {
  const all = kgList(weights).filter((w) => w.date <= today);
  const out = { ...trendWindow(all, today), next: false, ratePerWeek: null, seRatePerWeek: null, trendKg: null, kcalPerDay: null };
  if (!out.ok) {
    const last = all.length ? all[all.length - 1].date : null;
    const date = last === today ? addDays(today, 1) : today;
    out.lastDate = last;
    // Auch dann noch, wenn die nächste Wiegung erst im gewohnten Abstand kommt
    const usual = last && out.n > 1 ? addDays(last, Math.round(out.spanDays / (out.n - 1))) : date;
    out.next = [date, usual > date ? usual : date].every((d) => trendWindow([...all, { date: d }], d).ok);
    return out;
  }
  const fit = fitTrend(all.map((w) => ({ x: dayIndex(w.date), y: w.kg })));
  out.ratePerWeek = fit.rate * 7;
  out.seRatePerWeek = Math.max(fit.rateSe * 7 * 0.75, 0.03);          // im Vergleich mit bekannten Verläufen war die Modellangabe zu vorsichtig
  out.trendKg = fit.level;
  out.kcalPerDay = fit.rate * WG.kcalPerKg;
  return out;
}

/** Was noch zum Trend fehlt, als Satzende: „ab 5 Werten“ */
export function trendNeeds(tr, word = 'Werten') {
  if (tr && tr.next) return 'nach der nächsten Wiegung';
  return tr && tr.n >= WG.minCheckins ? `ab ${WG.minSpanDays} Tagen` : `ab ${WG.minCheckins} ${word}`;
}

/**
 * Tage bis zu einer Gewichtsänderung von distKg, wenn das Tempo heute kgPerDay beträgt und nach Hall et al. mit der
 * Zeitkonstante τ abklingt: Δ(t) = v·τ·(1 − e^(−t/τ)). Unendlich, wenn das Ziel jenseits des Plateaus liegt.
 */
export function hallDays(distKg, kgPerDay) {
  if (!(distKg > 0)) return 0;
  if (!(kgPerDay > 0)) return Infinity;
  const x = distKg / (kgPerDay * WG.tauDays);
  return x >= WG.reachLimit ? Infinity : -WG.tauDays * Math.log(1 - x);
}

/**
 * Prognose bis targetKg. status: 'ok' | 'few' (zu wenige Messungen) | 'stall' (unter 0,1 kg/Woche) |
 * 'wrong' (Trend geht vom Ziel weg) | 'plateau' (mit aktuellem Tempo nicht erreichbar).
 * days = { min, mid, max } ab heute (max kann unendlich sein), linearDays = einfache Hochrechnung zum Vergleich.
 */
export function weightForecast(trend, targetKg, today, dir = 0) {
  const out = { status: 'few', distKg: null, towardPerWeek: null, days: null, date: null, linearDays: null, plateauKg: null };
  if (!trend || !trend.ok || targetKg === null || targetKg === undefined) return out;
  const d = dir || (targetKg < trend.trendKg ? -1 : 1);
  const dist = d * (targetKg - trend.trendKg);
  const toward = d * trend.ratePerWeek;
  out.distKg = Math.max(0, dist);
  out.towardPerWeek = toward;
  if (dist <= 0) { out.status = 'ok'; out.days = { min: 0, mid: 0, max: 0 }; out.linearDays = 0; out.date = today; return out; }
  if (Math.abs(trend.ratePerWeek) < WG.stallPerWeek) { out.status = 'stall'; return out; }
  if (toward < 0) { out.status = 'wrong'; return out; }
  const mid = hallDays(dist, toward / 7);
  if (!Number.isFinite(mid)) {
    out.status = 'plateau';
    out.plateauKg = trend.trendKg + d * (toward / 7) * WG.tauDays;
    return out;
  }
  const since = Math.max(0, dayIndex(today) - dayIndex(trend.lastDate));     // der Trend endet am letzten Check-in
  const left = (v) => (Number.isFinite(v) ? Math.max(0, v - since) : Infinity);
  const slow = toward - trend.seRatePerWeek;
  out.status = 'ok';
  out.days = { since, min: left(hallDays(dist, (toward + trend.seRatePerWeek) / 7)), mid: left(mid), max: slow > 0 ? left(hallDays(dist, slow / 7)) : Infinity };
  out.linearDays = left(dist / (toward / 7));
  out.date = addDays(today, Math.round(out.days.mid));
  return out;
}

/** Spanne in Worten: „ca. 9–11 Wochen“, „ca. 7–9 Monate“, „ca. 5 Wochen, noch unsicher“, „in den nächsten Tagen“. */
export function fmtForecastSpan(days, restKg = 0) {
  if (!days) return '';
  // Der Rest kommt aus der letzten Wiegung, die Dauer aus dem Trend: Nach einem Ausreißer widersprächen sich „noch 11 kg“ und „in den nächsten Tagen“
  if (days.mid < 4 && days.since <= 14 && restKg > 1.5) return 'laut Trend fast geschafft';
  if (days.mid < 4) return days.since > 14 ? 'vielleicht schon da, wieg dich neu' : 'in den nächsten Tagen';
  const months = days.mid > 26 * 7;
  const unit = months ? 30.44 : 7;
  const name = (v) => (months ? (v === 1 ? 'Monat' : 'Monate') : (v === 1 ? 'Woche' : 'Wochen'));
  const lo = Math.max(1, Math.round(days.min / unit));
  const mid = Math.max(1, Math.round(days.mid / unit));
  const vague = `etwa ${mid} ${name(mid)}, noch unsicher`;                    // eine Spanne wie „3–59 Wochen“ hilft niemandem
  if (!Number.isFinite(days.max)) return vague;
  const hi = Math.max(lo, Math.round(days.max / unit));
  if (hi > Math.max(3 * lo, lo + 6)) return vague;
  return lo === hi ? `etwa ${lo} ${name(lo)}` : `etwa ${lo} bis ${hi} ${name(hi)}`;
}
/** Ungefähres Datum: nah „um den 28. Dez.“, fern „Mitte April 2027“. */
export function fmtApproxDate(iso, today) {
  if (!isValidIso(iso)) return '';
  const away = dayIndex(iso) - dayIndex(today);
  if (away < 4) return '';
  const [y, m, day] = iso.split('-').map(Number);
  const otherYear = y !== Number(today.slice(0, 4));
  if (away <= 56) return `um den ${day}. ${MONTHS_SHORT[m - 1]}${otherYear ? ` ${y}` : ''}`;
  return `${day <= 10 ? 'Anfang' : day <= 20 ? 'Mitte' : 'Ende'} ${MONTHS[m - 1]} ${y}`;
}
/** Rate mit Vorzeichen: „−0,45 kg/Woche“ */
export const fmtKgRate = (v) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : '±'}${Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg/Woche`;
/** Kurzer und ausführlicher Hinweis, wenn es (noch) keine Prognose gibt. */
export function forecastHint(fc, trend, targetKg = null) {
  switch (fc.status) {
    case 'few': return {
      short: `Prognose ${trendNeeds(trend, 'Check-ins')}`,
      long: trend && trend.next
        ? 'Nach der nächsten Wiegung ist die Prognose da.'
        : `Für eine Prognose braucht es mindestens ${WG.minCheckins} Gewichts-Check-ins über ${WG.minSpanDays} Tage oder ${WG.slowCheckins} über drei Wochen. Bisher: ${plural(trend ? trend.n : 0, 'Check-in', 'Check-ins')}${trend && trend.n > 1 ? ` über ${plural(trend.spanDays, 'Tag', 'Tage')}` : ''}.` };
    case 'stall': return {
      short: 'aktuell kein Fortschritt',
      long: `Aktuell kein Fortschritt Richtung Ziel. Dein Gewicht steht gerade praktisch still (${fmtKgRate(trend.ratePerWeek)}).` };
    case 'wrong': return {
      short: 'Trend geht vom Ziel weg',
      long: `Aktuell kein Fortschritt Richtung Ziel. Der Trend geht gerade in die andere Richtung (${fmtKgRate(trend.ratePerWeek)}).` };
    case 'plateau': return {
      short: 'Tempo reicht noch nicht',
      long: `Mit dem aktuellen Tempo (${fmtKgRate(trend.ratePerWeek)}) wird dieses Ziel voraussichtlich nicht erreicht: Das Tempo lässt mit der Zeit nach, die Kurve flacht ${targetKg !== null && Math.round(fc.plateauKg) === Math.round(targetKg) ? 'kurz davor' : `bei etwa ${fmtKg(fc.plateauKg, 0)}`} ab.` };
    default: return { short: '', long: '' };
  }
}

/* ---------- Energiebilanz-Engine ---------------------------------------------------------
   Schätzt den realen Tagesverbrauch aus kumulativer Energiebilanz und Körpergewicht und trennt ihn in
     Ruhe  = Grundumsatz + Alltagsbewegung + Verdauung (BMR + NEAT + TEF)
     Training = Ruhe + Trainingsverbrauch einer Einheit (EAT)
   Robust auch bei unregelmäßigen Wiegezeiten (±Wasser-/Mageninhalt) und Lücken:
     · Kumulative Bilanz-Regression über alle Wiegungen statt störanfälliger Tag-zu-Tag-Differenzen
     · Huber-Gewichtung dämpft einzelne Wiege-Ausreißer (z. B. Abend- vs. Morgenmessung) automatisch
     · Weiche Zeitgewichtung statt harter Fensterkante verhindert Sprünge beim Herausfallen alter Tage
     · Bei wenigen Daten sanfte bayessche Mischung mit dem Körperdaten-Anker (BMR × 1,3)
   Alles rein informativ: Ziele werden weder vorgeschlagen noch geändert. Keine neuen Speicherfelder.
   ------------------------------------------------------------------------------------------ */
export const ENERGY = {
  minKcalDay: 800,         // darunter gilt ein Tag als unvollständig erfasst
  window: 28,              // Auswertungsfenster
  lookback: 56,            // Rückblick für Gewichtstrend und kumulative Bilanz
  recencyTau: 24,          // Zeitkonstante (Tage) für sanft abklingendes Gewicht älterer Wiegungen
  minScaleSigma: 0.28,     // Mindest-Messrauschen der Waage (kg) bei wechselnden Wiegezeiten
  startFactor: 1.3,        // Startwert ohne eigene Daten: Grundumsatz × Alltag (ohne Training)
  minTrainDays: 7,         // Trainings-kcal je Tag: mindestens durch so viele Tage teilen
  priorSd: 300,            // Unsicherheit des Körperdaten-Startwerts (kcal)
  defaultKg: 75            // falls (noch) kein Gewicht für die Trainingsschätzung vorliegt
};

/**
 * Netto-Trainingsverbrauch einer Einheit (ohne den ohnehin enthaltenen Ruhe-Anteil, also MET − 1):
 *   Dauer: gespeicherte Zeit, wenn sie zu den Sätzen passt (mindestens 1 Minute je Satz, höchstens 4 Stunden);
 *          sonst geschätzt aus den Sätzen (3,5 min je Satz, dazu bis zu 10 min Aufwärmen)
 *   MET 3,5–5,5: 3,5 = Krafttraining mit mehreren Übungen (Compendium 02054), mehr bei dichter Satzfolge und viel bewegtem Gewicht
 */
export function sessionEnergy(sess, bodyKg) {
  const sum = sessionSummary(sess);
  const kg = bodyKg > 0 ? bodyKg : ENERGY.defaultKg;
  const sec = Number(sess.duration) || 0;
  const tracked = sum.sets > 0 && sec >= sum.sets * 60 && sec <= 4 * 3600;
  const minutes = tracked ? sec / 60 : sum.sets * 3.5 + Math.min(10, sum.sets);
  if (!(minutes > 0) || !sum.sets) return { kcal: 0, minutes: 0, met: 0, estimatedDuration: !tracked, sets: sum.sets };
  const density = sum.sets / minutes;                                   // typisch 0,15–0,4
  const volPerMinKg = sum.volumeKg / minutes / kg;                       // typisch 0,5–6
  const met = 3.5 + clamp((density - 0.15) / 0.25, 0, 1) + clamp(volPerMinKg / 6, 0, 1);
  const kcal = (met - 1) * kg * (minutes / 60);
  return { kcal: Math.round(kcal), minutes: Math.round(minutes), met: Math.round(met * 10) / 10, estimatedDuration: !tracked, sets: sum.sets };
}

/** Trainingsverbrauch je Datum (Summe aller Einheiten) für einen Zeitraum. */
export function eatByDate(sessions, weights, fromDate, toDate) {
  const m = new Map();
  for (const sess of sessions) {
    if (sess.date < fromDate || sess.date > toDate || !isWorkoutSession(sess)) continue;
    const e = sessionEnergy(sess, weightOn(weights, sess.date));
    if (!e.kcal) continue;
    const cur = m.get(sess.date) || { kcal: 0, count: 0 };
    cur.kcal += e.kcal;
    cur.count += 1;
    m.set(sess.date, cur);
  }
  return m;
}



/* ---------- Körper-Figur: Maße → Silhouette (rein rechnerisch, getestet) ----------------- */
// Referenzmaße (cm), wenn ein Wert fehlt – mittlere Erwachsene, nur fürs Zeichnen
const FIGURE_REF = {
  m: { heightCm: 178, neck: 39, shoulders: 116, chest: 100, waist: 85, hip: 98, arm: 33, thigh: 56 },
  w: { heightCm: 166, neck: 33, shoulders: 102, chest: 90, waist: 72, hip: 99, arm: 28, thigh: 56 }
};
const FIGURE_PARTS = [
  ['neck', 'Hals', ['neck']],
  ['shoulders', 'Schultern', ['shoulders_r']],
  ['chest', 'Brust', ['chest_r']],
  ['arm', 'Oberarm', ['arm_r', 'armL_r', 'armR_r']],
  ['forearm', 'Unterarm', ['forearm_r', 'forearmL_r', 'forearmR_r']],
  ['waist', 'Taille', ['waist_r']],
  ['hip', 'Hüfte', ['hip_r']],
  ['thigh', 'Oberschenkel', ['thigh_r', 'thighL_r', 'thighR_r']],
  ['calf', 'Unterschenkel', ['calf_r', 'calfL_r', 'calfR_r']]
];
export const FIGURE_LIMBS = ['arm', 'forearm', 'thigh', 'calf'];   // je Seite (L/R) geführt
// Ohne eigenen Messwert folgt der Unterarm dem Oberarm und der Unterschenkel dem Oberschenkel (übliche Proportion)
const FIGURE_FOLLOW = { forearm: ['arm', 0.82], calf: ['thigh', 0.66] };

/** Wert eines Körperteils aus einem Werte-Objekt (L/R gemittelt, sonst der gemeinsame Wert). */
function figurePartValue(m, keys) {
  if (!m) return null;
  if (m[keys[0]] !== undefined) return m[keys[0]];
  const sides = keys.slice(1).map((k) => m[k]).filter((v) => v !== undefined);
  return sides.length ? sides.reduce((a, b) => a + b, 0) / sides.length : null;
}

/**
 * Wird nur eine Seite nachgemessen (z. B. der linke Arm), gilt für die andere ihr letzter Wert. Sonst würde ein einzelner
 * Arm mit dem Schnitt beider Arme verglichen. Liefert Kopien, die Check-ins selbst bleiben unverändert.
 */
export function sidesFilled(all) {
  const last = {};
  const out = all.map((c) => {
    if (!c.m) return c;
    const m = { ...c.m };
    for (const base of FIGURE_LIMBS) for (const suf of ['r', 't']) {
      const [both, l, r] = [`${base}_${suf}`, `${base}L_${suf}`, `${base}R_${suf}`];
      if (m[both] !== undefined) {
        last[l] = m[both]; last[r] = m[both];
        if (m[l] !== undefined || m[r] !== undefined) delete m[both];          // beides am selben Tag: die einzelnen Seiten sind genauer
      }
      if ((m[l] === undefined) !== (m[r] === undefined)) {
        const miss = m[l] === undefined ? l : r;
        if (last[miss] !== undefined) m[miss] = last[miss];
      }
      for (const k of [l, r]) if (m[k] !== undefined) last[k] = m[k];
    }
    return { ...c, m };
  });
  // Vor ihrer ersten Messung bekommt eine Seite den Abstand, den sie dort zur anderen hat: So ändert sie das Mittel nicht
  for (const base of FIGURE_LIMBS) for (const suf of ['r', 't']) {
    const [both, l, r] = [`${base}_${suf}`, `${base}L_${suf}`, `${base}R_${suf}`];
    const i = out.findIndex((c) => c.m && (c.m[both] !== undefined || (c.m[l] !== undefined && c.m[r] !== undefined)));
    if (i < 1) continue;
    const gap = out[i].m[l] !== undefined && out[i].m[r] !== undefined ? out[i].m[r] - out[i].m[l] : 0;
    for (const c of out.slice(0, i)) {
      if (!c.m || (c.m[l] === undefined) === (c.m[r] === undefined)) continue;
      if (c.m[l] === undefined) c.m[l] = c.m[r] - gap; else c.m[r] = c.m[l] + gap;
    }
  }
  return out;
}

/** Wurde ein Körperteil (Seite für Seite) mindestens zweimal gemessen? Vorher gibt es nichts zu vergleichen. */
export function measuredTwice(all, base, suf = 'r') {
  const n = { L: 0, R: 0 };
  for (const c of all) for (const side of ['L', 'R']) if (c.m && (c.m[`${base}_${suf}`] !== undefined || c.m[`${base}${side}_${suf}`] !== undefined || c.m[base] !== undefined)) n[side]++;
  return Math.max(n.L, n.R) > 1;
}

/** Erster und jüngster Wert eines Feldes über alle Check-ins (null, wenn nie gemessen). */
function firstLastValue(all, key) {
  let first = null;
  let last = null;
  for (const c of all) {
    const v = c.m ? c.m[key] : undefined;
    if (v === undefined) continue;
    if (!first) first = { value: v, date: c.date };
    last = { value: v, date: c.date };
  }
  return { first, last };
}

/**
 * Seitenwert (L/R) für Arm/Bein: getrennter Wert, sonst der gemeinsame. Gilt der gemeinsame Wert jünger als
 * der getrennte, gewinnt er (jemand misst wieder beidseitig zusammen).
 */
function sideValue(all, base, side, suf = 'r') {
  const own = firstLastValue(all, `${base}${side}_${suf}`);
  const both = firstLastValue(all, `${base}_${suf}`);
  const pick = (x, y) => (x && (!y || x.date >= y.date) ? x : y);
  const last = pick(own.last, both.last);
  const first = own.first && (!both.first || own.first.date <= both.first.date) ? own.first : both.first;
  return { last, first, sided: !!own.last };
}

/**
 * Modell für die Figur: jüngster Wert je Körperteil (entspannt), Veränderung seit dem ersten Check-in mit
 * diesem Teil, Arme/Beine links und rechts getrennt. Fehlende Teile werden mit Referenzmaßen gezeichnet.
 * still: Teile, deren entspannte Veränderung nicht gezeigt wird (die Karte vergleicht dort angespannt).
 */
export function bodyFigureModel(all, profile, still = []) {
  const p = normBodyProfile(profile);
  const sex = p.sex || 'm';
  const ref = FIGURE_REF[sex];
  const parts = {};
  const filled = sidesFilled(all);
  for (const [id, label, keys] of FIGURE_PARTS) {
    let first = null;
    let last = null;
    for (const c of filled) {
      const v = figurePartValue(c.m, keys);
      if (v === null) continue;
      if (!first) first = { value: v, date: c.date };
      last = { value: v, date: c.date };
    }
    parts[id] = last
      ? { label, value: Math.round(last.value * 10) / 10, date: last.date, delta: first.date < last.date ? Math.round((last.value - first.value) * 10) / 10 : null, measured: true, draw: last.value, start: first.value }
      : { label, value: null, date: null, delta: null, measured: false, draw: ref[id], start: ref[id] };
  }
  for (const [id, [parent, f]] of Object.entries(FIGURE_FOLLOW)) {
    if (!parts[id].measured) { parts[id].draw = parts[parent].draw * f; parts[id].start = parts[parent].start * f; }
  }
  // Arme/Beine je Seite (L = linke Körperseite)
  const sides = {};
  for (const base of FIGURE_LIMBS) {
    sides[base] = { sided: false };
    const follow = FIGURE_FOLLOW[base];
    for (const side of ['L', 'R']) {
      const v = sideValue(all, base, side);
      const t = sideValue(all, base, side, 't');
      if (v.sided) sides[base].sided = true;
      // nie gemessen: Unterarm/Unterschenkel folgen dem Ober-Teil derselben Seite
      const fallback = (use) => (follow && !parts[base].measured ? sides[follow[0]][side][use] * follow[1] : parts[base][use]);
      sides[base][side] = {
        value: v.last ? Math.round(v.last.value * 10) / 10 : null,
        tensed: t.last && v.last && t.last.date === v.last.date ? t.last.value : null,   // nur aus demselben Check-in vergleichbar
        delta: v.last && v.first && v.first.date < v.last.date ? Math.round((v.last.value - v.first.value) * 10) / 10 : null,
        draw: v.last ? v.last.value : fallback('draw'),
        start: v.first ? v.first.value : fallback('start')
      };
    }
  }
  for (const id of still) {
    Object.assign(parts[id], { delta: null, start: parts[id].draw });
    if (sides[id]) for (const sd of ['L', 'R']) Object.assign(sides[id][sd], { delta: null, start: sides[id][sd].draw });
  }
  const kgs = kgList(all);
  const kg = kgs.length ? {
    value: kgs[kgs.length - 1].kg,
    delta: kgs.length > 1 && kgs[0].date < kgs[kgs.length - 1].date ? Math.round((kgs[kgs.length - 1].kg - kgs[0].kg) * 10) / 10 : null,
    since: kgs[0].date
  } : null;
  const changed = Object.values(parts).some((x) => x.delta !== null && Math.abs(x.delta) >= 0.5)
    || FIGURE_LIMBS.some((b) => ['L', 'R'].some((sd) => sides[b][sd].delta !== null && Math.abs(sides[b][sd].delta) >= 0.5));
  return { sex, sexKnown: !!p.sex, heightKnown: !!p.heightCm, heightCm: p.heightCm || ref.heightCm, parts, sides, kg, changed, measuredCount: Object.values(parts).filter((x) => x.measured).length };
}

/** Catmull-Rom → kubische Bézier, glatte Kurve durch alle Punkte. */
export function smoothPath(pts, closed = false) {
  if (pts.length < 2) return '';
  const f = (n) => Math.round(n * 10) / 10;
  const at = (i) => pts[closed ? (i + pts.length) % pts.length : Math.max(0, Math.min(pts.length - 1, i))];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/**
 * Geometrie der Silhouette (Vorderansicht) in Pixeln. Breiten folgen den Umfängen, Höhen den Proportionen.
 * Vorderansicht: die linke Körperseite (L) liegt im Bild rechts. use = 'draw' (aktuell) | 'start' (erster Check-in).
 */
export function bodyFigureGeometry(model, { cx = 170, top = 14, size = 270, use = 'draw' } = {}) {
  const H = model.heightCm;
  const k = size / H;                                    // px pro cm
  const P = {};
  for (const [id, part] of Object.entries(model.parts)) P[id] = part[use];
  const fem = model.sex === 'w';
  const w = {                                            // halbe sichtbare Breiten in cm
    neck: P.neck / Math.PI / 2,
    shoulders: P.shoulders * 0.4 / 2,
    chest: P.chest * 0.32 / 2,
    waist: P.waist * 0.335 / 2,
    hip: P.hip * 0.36 / 2
  };
  const side = (base, sd) => model.sides[base][sd][use] / Math.PI / 2;
  const arm = { L: side('arm', 'L'), R: side('arm', 'R') };
  const forearm = { L: side('forearm', 'L'), R: side('forearm', 'R') };
  const thigh = { L: side('thigh', 'L'), R: side('thigh', 'R') };
  const calfW = { L: side('calf', 'L'), R: side('calf', 'R') };
  const Y = (frac) => top + frac * size;
  const yWaist = fem ? 0.39 : 0.4;
  const yHip = fem ? 0.495 : 0.5;
  // eine Körperhälfte (sgn +1 = Bild rechts = linke Körperseite)
  // Knie und Knöchel folgen Ober- bzw. Unterschenkel; ohne Unterschenkel-Maß ist calf = 0,66 × Oberschenkel (wie bisher)
  const half = (sgn, th, calf) => {
    const legC = Math.max(w.hip - th, th * 0.55);
    const knee = Math.max(th * 0.62, calf * 0.85);
    const ankle = calf * (0.36 / 0.66);
    const inner = (hw) => Math.max(0.6, legC - hw);
    const pts = [
      [w.neck * 0.96, 0.112], [w.neck, 0.142], [w.neck * 1.04, 0.163],      // der Hals beginnt im Kopf
      [w.shoulders * 0.72, 0.178], [w.shoulders, 0.198],
      [Math.max(w.chest, w.waist), 0.245],
      [w.chest * (fem ? 1.04 : 1.02), fem ? 0.29 : 0.28],
      [w.waist, yWaist],
      [w.hip, yHip],
      [legC + th, 0.555],
      [legC + knee, 0.725],
      [legC + calf, 0.81],
      [legC + ankle, 0.94],
      [legC + ankle * 1.7, 0.985],
      [legC + ankle * 0.1, 0.99],
      [inner(ankle * 0.9), 0.94],
      [inner(calf * 0.95), 0.81],
      [inner(knee), 0.725],
      [inner(th), 0.575]
    ];
    return { pts: pts.map(([x, y]) => [cx + sgn * x * k, Y(y)]), legC, calf };
  };
  const hl = half(1, thigh.L, calfW.L);
  const hr = half(-1, thigh.R, calfW.R);
  const pts = [...hl.pts, [cx, Y(0.525)], ...hr.pts.slice().reverse()];
  // Arme: hängen leicht schräg neben dem Rumpf
  // Ellbogen, Handgelenk und Hand folgen Ober- bzw. Unterarm; ohne Unterarm-Maß ist fw = 0,82 × Oberarm (wie bisher)
  const armGeo = (sgn, aw, fw) => {
    const x0 = w.shoulders - aw * 0.55;
    const out = Math.max(x0 + aw * 0.3, w.waist + aw * 0.9) - x0;
    const seg = [
      [x0, 0.19, aw * 0.95], [x0 + out * 0.35, 0.265, aw], [x0 + out * 0.6, 0.33, Math.max(aw * 0.78, fw * 0.9)],
      [x0 + out * 0.8, 0.39, fw], [x0 + out, 0.455, fw * (0.5 / 0.82)], [x0 + out * 1.04, 0.51, fw * (0.62 / 0.82)]
    ];
    const outer = seg.map(([x, y, r]) => [cx + sgn * (x + r) * k, Y(y)]);
    const innerS = seg.slice().reverse().map(([x, y, r]) => [cx + sgn * (x - r) * k, Y(y)]);
    return { d: smoothPath([...outer, [cx + sgn * (x0 + out * 1.04) * k, Y(0.535)], ...innerS], true), x: x0 + out * 0.35, w: aw, fx: x0 + out * 0.8, fw };
  };
  const aL = armGeo(1, arm.L, forearm.L);
  const aR = armGeo(-1, arm.R, forearm.R);
  const headRx = (fem ? 7.2 : 7.8) * k;
  const headRy = 11.5 * k;
  return {
    body: smoothPath(pts, true),
    armL: aL.d,
    armR: aR.d,
    head: { cx, cy: Y(0.068), rx: headRx, ry: headRy },
    bun: fem ? { cx, cy: Y(0.068) - headRy * 0.95, r: headRx * 0.55 } : null,
    widths: { ...w, armL: arm.L, armR: arm.R, forearmL: forearm.L, forearmR: forearm.R, thighL: thigh.L, thighR: thigh.R, calfL: calfW.L, calfR: calfW.R }
  };
}

/* ---------- Physiologischer Anker: KFA, fettfreie Masse, Grundumsatz --------------------- */
const BODY_DEFAULT_AGE = 30;   // Mifflin-St Jeor braucht ein Alter; ohne Angabe ein mittlerer Wert

export function normBodyProfile(p) {
  const src = p && typeof p === 'object' ? p : {};
  const h = parseNum(src.heightCm);
  return {
    heightCm: h !== null && h >= 120 && h <= 230 ? Math.round(h) : null,
    sex: src.sex === 'm' || src.sex === 'w' ? src.sex : null
  };
}

/** Körperfettanteil nach US-Navy (Umfänge in cm). null, wenn Maße fehlen oder unplausibel sind. */
export function navyBodyFat({ sex, heightCm, neck, waist, hip }) {
  if (!heightCm || !neck || !waist || !sex) return null;
  let bf;
  if (sex === 'm') {
    if (waist - neck <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (!hip || waist + hip - neck <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(heightCm)) - 450;
  }
  return Number.isFinite(bf) && bf >= 3 && bf <= 60 ? Math.round(bf * 10) / 10 : null;
}

/** Relative Fat Mass (Woolcott & Bergman): 64 (m) bzw. 76 (w) − 20 × Größe / Taille. */
export function rfmBodyFat({ sex, heightCm, waist }) {
  if (!heightCm || !waist || !sex) return null;
  const bf = (sex === 'm' ? 64 : 76) - 20 * (heightCm / waist);
  return Number.isFinite(bf) && bf >= 3 && bf <= 60 ? Math.round(bf * 10) / 10 : null;
}

/**
 * Körperfettanteil als Mischung: 40 % US-Navy + 60 % RFM – bildet Trainierte mit schmaler Taille und
 * kräftigem Hals realistischer ab als Navy allein. Fehlt Navy (z. B. Hals/Hüfte nicht gemessen), zählt RFM allein.
 */
export function hybridBodyFat(input) {
  const navy = navyBodyFat(input);
  const rfm = rfmBodyFat(input);
  if (rfm === null) return null;
  const bf = navy === null ? rfm : 0.4 * navy + 0.6 * rfm;
  return Math.round(bf * 10) / 10;
}

/**
 * Grundumsatz: Katch-McArdle (370 + 21,6 × fettfreie Masse) mit KFA aus den Maßen, sonst Mifflin-St Jeor
 * aus Größe, Gewicht, Geschlecht (Alter 30 angenommen). null ohne Größe/Geschlecht.
 */
export function bodyAnchor(profile, kg, measures = {}) {
  const p = normBodyProfile(profile);
  if (!(kg > 0)) return null;
  const bf = hybridBodyFat({ sex: p.sex, heightCm: p.heightCm, neck: measures.neck, waist: measures.waist, hip: measures.hip });
  if (bf !== null) {
    const lbm = kg * (1 - bf / 100);
    return { method: 'katch', bodyFat: bf, lbm: Math.round(lbm * 10) / 10, bmr: Math.round(370 + 21.6 * lbm) };
  }
  if (!p.heightCm || !p.sex) return null;
  const bmr = 10 * kg + 6.25 * p.heightCm - 5 * BODY_DEFAULT_AGE + (p.sex === 'm' ? 5 : -161);
  return { method: 'mifflin', bodyFat: null, lbm: null, bmr: Math.round(bmr) };
}

/**
 * Energiebilanz-Schätzung. kcalByDate: Map Datum → gegessene kcal; sessions: Trainings-Log.
 * Rückgabe (ok=true): tdee (Gesamtschnitt je Tag), rest (Ruhetag), train (Trainingstag inkl. Ø Einheit),
 * eatAvg, sessions, validDays, measurements, sd, confidence { level, label } und avgIntake.
 */
export function estimateTdee(all, kcalByDate, today, sessions = [], profile = null, windowDays = ENERGY.window) {
  const yesterday = addDays(today, -1);                    // der laufende Tag ist noch nicht fertig gegessen
  const from = addDays(today, -windowDays);
  const result = { ok: false, measurements: 0, spanDays: 0, trackedDays: 0, validDays: 0, sessions: 0 };
  const kgs = kgList(all);
  const winPts = kgs.filter((w) => w.date >= from && w.date <= today);
  result.measurements = winPts.length;

  // Physiologischer Anker aus dem jüngsten Gewicht und den jüngsten Maßen
  const latest = latestBodyValues(all.filter((c) => c.date <= today));     // Zukunfts-Check-ins (nur per Import möglich) zählen nicht
  const kgNow = latest.kg ? latest.kg.value : null;
  const anchor = bodyAnchor(profile, kgNow, { neck: latest.neck && latest.neck.value, waist: latest.waist_r && latest.waist_r.value, hip: latest.hip_r && latest.hip_r.value });
  result.anchor = anchor;
  const floor = anchor ? anchor.bmr * 1.15 : 0;            // harte Untergrenze für den Ruhe-Verbrauch
  const eat = eatByDate(sessions, kgs, from, yesterday);
  let sessionCount = 0;
  let eatTotal = 0;
  for (const v of eat.values()) { sessionCount += v.count; eatTotal += v.kcal; }
  const eatAvg = sessionCount ? eatTotal / sessionCount : 0;
  // Wer erst seit zehn Tagen trainiert, verteilt sein Training auf zehn Tage und nicht auf das ganze Fenster
  const first = sessions.reduce((a, s) => (isWorkoutSession(s) && s.date <= yesterday && (a === null || s.date < a) ? s.date : a), null);
  const trainDays = first === null ? windowDays : clamp(dayIndex(today) - dayIndex(first), ENERGY.minTrainDays, windowDays);
  result.sessions = sessionCount;
  result.eatAvg = Math.round(eatAvg);

  const finish = (rest, sd, n, intakeAvg, source) => {
    const floored = rest < floor - 0.5;
    rest = Math.max(rest, floor);
    result.floored = floored;
    result.ok = true;
    result.source = source;
    result.rest = Math.round(rest / 10) * 10;
    result.train = sessionCount ? Math.round((rest + eatAvg) / 10) * 10 : null;
    result.tdee = Math.round((rest + eatTotal / trainDays) / 10) * 10;
    result.share = sessionCount / trainDays;                // Trainings je Tag, für den Schnitt der Woche
    result.sd = Math.round(sd);
    result.avgIntake = intakeAvg;
    result.balance = intakeAvg === null ? null : Math.round(intakeAvg - result.tdee);
    const level = source === 'prior' ? 'Startwert aus Körperdaten'
      : floored ? 'Untergrenze aus Körperdaten'
      : n >= 21 && winPts.length >= 8 ? 'Hohe Genauigkeit' : n >= 14 && winPts.length >= 5 ? 'Mittlere Genauigkeit' : 'Kalibrierung';
    result.confidence = { level, label: `${level} · ${n} Tage`, days: n };
    return result;
  };

  const priorRest = anchor ? anchor.bmr * ENERGY.startFactor : null;
  // „Genug Wiegungen“ wird am längeren Rückblick gemessen – verhindert Hin-und-Her-Kippen bei seltenem Wiegen
  const lookFrom = addDays(today, -(ENERGY.lookback - 1));
  const lookPts = kgs.filter((w) => w.date >= lookFrom && w.date <= today);
  const tooFewWeights = lookPts.length < 3 || (dayIndex(lookPts[lookPts.length - 1].date) - dayIndex(lookPts[0].date)) < 7;
  if (winPts.length) result.spanDays = dayIndex(winPts[winPts.length - 1].date) - dayIndex(winPts[0].date);

  let intakeSum = 0;
  let intakeDays = 0;
  for (let d = from; d <= yesterday; d = addDays(d, 1)) {
    const intake = kcalByDate.get(d);
    if (intake > ENERGY.minKcalDay) { result.trackedDays++; intakeSum += intake; intakeDays++; }
  }
  const intakeAvg = intakeDays ? intakeSum / intakeDays : null;

  // Zusammenhängenden Erfassungszeitraum bestimmen (einzelne fehlende Tage ≤ 6 werden sauber überbrückt;
  // längere ungetrackte Pausen ≥ 7 Tage schneiden davor ab, damit nichts Ungetracktes verzerrt).
  let trackStart = null;
  let gapRun = 0;
  for (let d = yesterday; d >= lookFrom; d = addDays(d, -1)) {
    const intake = kcalByDate.get(d);
    if (intake > ENERGY.minKcalDay) {
      trackStart = d;
      gapRun = 0;
    } else if (trackStart !== null) {
      gapRun += 1;
      if (gapRun >= 7) break;
    }
  }

  let regPts = [];
  if (!tooFewWeights && trackStart !== null) {
    regPts = lookPts.filter((w) => w.date >= trackStart);
  }

  const regSpanDays = regPts.length >= 2 ? dayIndex(regPts[regPts.length - 1].date) - dayIndex(regPts[0].date) : 0;
  const validDays = regPts.length >= 2 ? Math.min(result.trackedDays, Math.max(1, regSpanDays)) : 0;
  result.validDays = validDays;

  // Ohne Körperdaten braucht es mind. 7 erfasste Tage im Fenster und mind. 2 Wiegungen im getrackten Zeitraum.
  // Mit Körperdaten fließen schon wenige Tage bayessch gedämpft ein.
  if (tooFewWeights || regPts.length < 2 || !validDays || (priorRest === null && result.trackedDays < 7)) {
    if (priorRest !== null) return finish(priorRest, 400, 0, intakeAvg, 'prior');
    result.reason = tooFewWeights
      ? (kgNow === null && bodyAnchor(profile, 75)) ? 'Trag dein Gewicht ein, dann klappt die Schätzung.'
        : 'Trag Größe und Geschlecht ein. Oder wiege dich dreimal in mindestens sieben Tagen und trag so lange auch dein Essen ein.'
      : (result.trackedDays >= 7
        ? 'Kalorien sind genug erfasst, es fehlen aktuelle Wiegungen'
        : `Noch ${plural(7 - result.trackedDays, 'Tag', 'Tage')} Essen eintragen, dann klappt die Schätzung.`);
    return result;
  }

  // Kumulative Energiebilanz: S(d) − 7700·W(d) ≈ const + R·(d − d0)
  // Weil direkt alle Wiegungen gegen die aufsummierten genauen Kalorien gefittet werden,
  // heben sich schwankende Wiegezeiten (±Wasser/Mageninhalt) zuverlässig heraus statt als Sprung zu wirken.
  const d0 = regPts[0].date;
  const dLast = regPts[regPts.length - 1].date;
  const regEat = eatByDate(sessions, kgs, d0, yesterday);
  let regSum = 0;
  let regCount = 0;
  for (let d = d0; d < dLast; d = addDays(d, 1)) {
    const inc = kcalByDate.get(d);
    if (inc > ENERGY.minKcalDay) { regSum += inc; regCount++; }
  }
  const fillIntake = regCount ? regSum / regCount : (intakeAvg || 0);
  const S = new Map([[d0, 0]]);
  let cum = 0;
  for (let d = d0; d < dLast; d = addDays(d, 1)) {
    const inc = kcalByDate.get(d);
    const cal = inc > ENERGY.minKcalDay ? inc : fillIntake;
    const ex = regEat.get(d);
    const net = cal - (ex ? ex.kcal : 0);
    cum += net;
    S.set(addDays(d, 1), cum);
  }

  const rows = regPts.map((w) => {
    const x = dayIndex(w.date) - dayIndex(d0);
    return { x, y: (S.get(w.date) || 0) - KCAL_PER_KG * w.kg, w: Math.exp(-(regSpanDays - x) / ENERGY.recencyTau) };
  });

  // Huber-IRLS: einzelne Ausreißer durch spätes/frühes Wiegen bekommen automatisch weniger Gewicht
  let h = rows.map(() => 1);
  let a = 0;
  let b = priorRest !== null ? priorRest : (fillIntake || 2200);
  for (let it = 0; it < 8; it++) {
    let sw = 0; let sx = 0; let sy = 0;
    for (let i = 0; i < rows.length; i++) {
      const ui = rows[i].w * h[i];
      sw += ui; sx += ui * rows[i].x; sy += ui * rows[i].y;
    }
    const mx = sx / sw;
    const my = sy / sw;
    let num = 0; let den = 0;
    for (let i = 0; i < rows.length; i++) {
      const ui = rows[i].w * h[i];
      const dx = rows[i].x - mx;
      num += ui * dx * (rows[i].y - my);
      den += ui * dx * dx;
    }
    if (den > 0) b = num / den;
    a = my - b * mx;
    const absRes = rows.map((r) => Math.abs(r.y - (a + b * r.x))).sort((p, q) => p - q);
    const mad = absRes[Math.floor(absRes.length / 2)] / 0.6745;
    const delta = 1.345 * Math.max(ENERGY.minScaleSigma * KCAL_PER_KG, mad);
    h = rows.map((r) => {
      const e = Math.abs(r.y - (a + b * r.x));
      return e <= delta ? 1 : delta / e;
    });
  }

  let sw = 0; let sx = 0;
  for (let i = 0; i < rows.length; i++) { const ui = rows[i].w * h[i]; sw += ui; sx += ui * rows[i].x; }
  const mx = sx / sw;
  let ssx = 0; let numVar = 0;
  for (let i = 0; i < rows.length; i++) {
    const ui = rows[i].w * h[i];
    const dx = rows[i].x - mx;
    ssx += ui * dx * dx;
    numVar += ui * ui * dx * dx;
  }
  const absResKg = rows.map((r) => Math.abs(r.y - (a + b * r.x)) / KCAL_PER_KG).sort((p, q) => p - q);
  const sigmaKg = Math.max(ENERGY.minScaleSigma, absResKg[Math.floor(absResKg.length / 2)] / 0.6745);
  const varData = ssx > 0 ? Math.pow(sigmaKg * KCAL_PER_KG, 2) * (numVar / (ssx * ssx)) : Infinity;
  const dataRest = clamp(b, 600, 7000);

  let rest = dataRest;
  let sd = Number.isFinite(varData) ? Math.sqrt(varData) : 400;
  if (priorRest !== null) {
    const varPrior = ENERGY.priorSd * ENERGY.priorSd;
    const wData = Number.isFinite(varData) ? varPrior / (varPrior + varData) : 0;
    rest = priorRest + wData * (dataRest - priorRest);
    sd = Math.sqrt(Number.isFinite(varData) ? 1 / (1 / varPrior + 1 / varData) : varPrior);
  }
  return finish(rest, sd, validDays, intakeAvg, 'data');
}

/** Eiweiß je kg Körpergewicht (null ohne Gewicht). */
export function proteinPerKg(grams, kg) {
  return kg > 0 ? (Number(grams) || 0) / kg : null;
}
