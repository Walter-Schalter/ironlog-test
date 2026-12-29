/* ==========================================================================
   WOCHENSTAND & WOCHENVERGLEICH (rein rechnerisch, ohne DOM)
   Vergleicht Trainingseinheiten, Übungen (Gewicht, Wdh., Volumen) und
   Muskelvolumen zwischen einer gewählten Woche und Vorwoche / Ø 4 Wo. / KW X.
   ========================================================================== */

import { CATEGORIES, DEFAULT_VOLUME_TARGETS, WEEKDAYS_SHORT } from './constants.js';
import { addDays, fmtDate, fmtNum, fmtWeekRange, isoWeek, isValidIso, mondayOf, parseIso, weekdayOf } from './utils.js';
import { calcE1RM, calcSetVolume, effectiveReps, isBwTotalSet, isWorkingSet, isWorkoutSession, muscleSource, planCalendar, setOnBase, shortSplitName } from './workout-math.js';

/** ISO-Wochenjahr anhand des Donnerstags einer Woche (Mo + 3 Tage). */
export function isoWeekYear(mondayIso) {
  return parseIso(addDays(mondayIso, 3)).getFullYear();
}

/** Alle Kalenderwochen mit Trainingseinheiten (plus laufende Woche), neueste zuerst. */
export function listAvailableWeeks(sessions, today) {
  const curMon = mondayOf(today);
  const counts = new Map();
  counts.set(curMon, 0);

  for (const sess of sessions || []) {
    if (!isWorkoutSession(sess) || !isValidIso(sess.date)) continue;
    const mon = mondayOf(sess.date);
    counts.set(mon, (counts.get(mon) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monday, workouts]) => ({
      monday,
      sunday: addDays(monday, 6),
      week: isoWeek(monday),
      year: isoWeekYear(monday),
      range: fmtWeekRange(monday),
      workouts,
      isCurrent: monday === curMon
    }));
}

/** Fasst alle Arbeitssätze einer Übung in einer Einheit anhand realer Messwerte zusammen. */
/** Bester Satz als Text. Mit Körpergewicht zählt das Zusatzgewicht: „86,9 × 8 → 89,9 × 8 gleich“ sähe nach einem Fehler aus. */
const loadLabel = (weight, extra) => (extra === null ? fmtNum(weight) : extra ? `${extra > 0 ? '+' : '−'}${fmtNum(Math.abs(extra))} kg` : 'Körpergewicht');

const setLabel = (s, bwKind) => `${loadLabel(Math.round((Number(s.weight) || 0) * 100) / 100, bwKind === 'total' ? Number(s.bwExtra) || 0 : null)} × ${fmtNum(Number(s.reps) || 0)}${Number(s.partials) > 0 ? ` +${Number(s.partials)}` : ''}`;

export function summarizeExerciseSets(sets) {
  const working = (sets || []).filter(isWorkingSet);
  if (!working.length) return null;

  let maxWeight = 0;
  let topSet = working[0];
  let totalEffReps = 0;
  let totalVolume = 0;
  let bestE1rm = 0;
  let bestSet = working[0];                                                   // höchstes geschätztes Maximum, nicht unbedingt der schwerste

  for (const s of working) {
    const e1 = calcE1RM(s.weight, s.reps, s.partials);
    if (e1 > bestE1rm || (e1 === 0 && bestE1rm === 0 && effectiveReps(s.reps, s.partials) > effectiveReps(bestSet.reps, bestSet.partials))) { bestE1rm = e1; bestSet = s; }
    const w = Number(s.weight) || 0;
    const eff = effectiveReps(s.reps, s.partials);
    if (w > maxWeight) maxWeight = w;
    const topW = Number(topSet.weight) || 0;
    const topEff = effectiveReps(topSet.reps, topSet.partials);
    if (w > topW || (w === topW && eff > topEff)) topSet = s;
    totalEffReps += eff;
    totalVolume += calcSetVolume(s);
  }

  const topWeight = Number(topSet.weight) || 0;
  const topReps = Number(topSet.reps) || 0;
  const topPartials = Number(topSet.partials) || 0;
  const setCount = working.length;
  // Körpergewicht-Gesamtlast ('total'), nur eingegebenes Gewicht ('plain') oder beides gemischt ('mixed')
  const bwCount = working.filter(isBwTotalSet).length;
  const bwKind = bwCount === 0 ? 'plain' : bwCount === setCount ? 'total' : 'mixed';
  const topExtra = bwKind === 'total' ? Number(topSet.bwExtra) || 0 : null;

  return {
    sets: working,
    setCount,
    bwKind,
    maxWeight: Math.round(maxWeight * 100) / 100,
    topWeight: Math.round(topWeight * 100) / 100,
    topReps,
    topPartials,
    topEffReps: effectiveReps(topReps, topPartials),
    topSet,
    bestE1rm,
    bestSet,
    topExtra,
    topLabel: setLabel(topSet, bwKind),
    totalEffReps: Math.round(totalEffReps * 10) / 10,
    totalVolume: Math.round(totalVolume * 10) / 10,
    avgSetVolume: Math.round((totalVolume / setCount) * 10) / 10
  };
}

function fmtRepDelta(sign, diff, partials) {
  if (partials && Math.abs(diff - 0.5) < 0.08) return `${sign}1 Part.`;
  return `${sign}${fmtNum(diff, 1)} Wdh.`;
}

/** So viel Prozent darf das geschätzte Maximum schwanken, ohne dass es als stärker oder schwächer gilt. */
const E1_TOL = 2.5;

/** Zusammenfassung mit Körpergewicht-Sätzen auf eine gemeinsame Basis umgerechnet; ein Schnitt aus seinen Teilen neu gebildet. */
function summaryOnBase(sum, base, unit) {
  if (sum.parts) return averageSummaries(sum.parts.map((x) => summaryOnBase(x, base, unit)), unit);
  return sum.sets.length ? summarizeExerciseSets(sum.sets.map((s) => setOnBase(s, base))) : sum;
}

/**
 * Vergleicht aktuelle Leistung mit einer Referenz. Zuerst zählt das geschätzte Maximum des besten Satzes, dieselbe Größe
 * wie beim Bestwert. Ist es bei gleicher Last etwa gleich, entscheiden Wiederholungen/Partials, dann das Volumen.
 * Körpergewicht: Verglichen wird das Zusatzgewicht, beide Seiten rechnen mit derselben Basis. Gezeigt werden immer die echten Werte.
 */
export function compareExercisePerf(cur, base, unit = 'kg') {
  const real = [base, cur];
  if (cur.bwKind === 'total' && base.bwKind === 'total' && cur.topSet) {
    const ref = Number(cur.topSet.bwBase);
    cur = summaryOnBase(cur, ref, unit);
    base = summaryOnBase(base, ref, unit);
  }
  const wEps = unit === 'pin' ? 0.05 : 0.2;
  const wDigits = unit === 'pin' ? 1 : 2;
  const uLabel = unit === 'pin' ? 'Pin' : 'kg';

  const wDiff = cur.maxWeight - base.maxWeight;
  const topRepDiff = cur.topEffReps - base.topEffReps;
  const totRepDiff = cur.totalEffReps - base.totalEffReps;
  const volDiff = cur.totalVolume - base.totalVolume;
  const volPct = base.totalVolume > 0 ? (volDiff / base.totalVolume) * 100 : (cur.totalVolume > 0 ? 100 : 0);
  const avgVolPct = base.avgSetVolume > 0 ? ((cur.avgSetVolume - base.avgSetVolume) / base.avgSetVolume) * 100 : (cur.avgSetVolume > 0 ? 100 : 0);
  const setDiff = cur.setCount - base.setCount;
  const e1Pct = base.bestE1rm > 0 ? ((cur.bestE1rm - base.bestE1rm) / base.bestE1rm) * 100 : 0;
  const isBodyweight = base.maxWeight === 0 && cur.maxWeight === 0;
  const partials = [...cur.sets, ...base.sets].some((x) => Number(x.partials) > 0);      // eine halbe Wiederholung kann auch aus einem Schnitt kommen

  // Entscheidet die geschätzte Kraft, zeigt die Zeile genau die beiden besten Sätze: Der schwerste kann ein anderer sein (100 × 5, dann 90 × 11).
  // Steht das Gewicht in der Zahl („+2,5 kg“), gehören die schwersten dazu
  const bestReps = cur.bestSet && base.bestSet
    ? effectiveReps(cur.bestSet.reps, cur.bestSet.partials) - effectiveReps(base.bestSet.reps, base.bestSet.partials) : null;
  const bestLabels = () => (bestReps === null ? null : [base, cur].map((x, i) => setLabel(real[i].sets[x.sets.indexOf(x.bestSet)], real[i].bwKind)));

  let status = 'same';
  let kind = 'same';
  let badge = 'gleich';
  let labels = null;
  let scope = 'sum';                                                          // Wiederholungen: alle Sätze zusammen oder nur der beste

  if (wDiff > wEps) {
    // Gewicht erhöht: weniger Wiederholungen gehören dazu (80×10 → 85×8). Entscheidend ist, ob die geschätzte Kraft hält
    if (e1Pct >= -E1_TOL) {
      status = 'up';
      kind = 'weight_up';
      badge = `+${fmtNum(wDiff, wDigits)} ${uLabel}`;
    } else if (e1Pct >= -3 * E1_TOL) {
      status = 'same';
      kind = 'same';
      badge = 'gleich';
      // „100 × 3 → 102,5 × 4 gleich“ versteht niemand: Maßstab war der beste Satz (90 × 10), ausgeglichen hat ihn das neue Gewicht
      labels = bestReps === null ? null : [bestLabels()[0], real[1].topLabel];
    } else {
      status = 'down';
      kind = 'volume_down';
      labels = bestLabels();
      // Weniger Wiederholungen nennt die Zeile nur, wenn der schwerste Satz auch der beste ist (80 × 10 → 85 × 4), sonst hinkt der Vergleich
      const less = bestReps === null || (cur.bestSet === cur.topSet && base.bestSet === base.topSet) ? -topRepDiff : 0;
      if (volPct <= -1) badge = `−${fmtNum(Math.round(-volPct), 0)} % Vol.`;
      else { badge = less >= 0.25 ? fmtRepDelta('−', less, partials) : 'schwächer'; scope = 'top'; }
    }
  } else if (Math.abs(wDiff) <= wEps) {
    // Gleiche Last: Es zählt, was insgesamt geschafft wurde, und der beste Satz. Der Schnitt je Satz steigt schon,
    // wenn der schwächste Satz wegfällt, und macht deshalb nie allein eine Einheit stärker.
    // Mehr oder weniger Wiederholungen im besten Satz; standen dort verschiedene Lasten, sagt eine Zahl nichts aus
    const sameLoad = cur.bestSet && base.bestSet && Math.abs(Number(cur.bestSet.weight) - Number(base.bestSet.weight)) <= wEps;
    const bestRepDiff = sameLoad ? bestReps : topRepDiff;
    const strongerTop = e1Pct >= E1_TOL || (e1Pct > 0 && bestRepDiff >= 0.99);  // über 10 Wdh. ist eine mehr weniger als 2,5 %
    const weakerTop = e1Pct <= -E1_TOL && volPct <= 0;
    const topUp = topRepDiff >= 0.49 && volPct > -E1_TOL && (avgVolPct >= 1.5 || isBodyweight);   // nicht, wenn insgesamt klar weniger geschafft wurde
    const topDown = topRepDiff <= -0.49 && (avgVolPct <= -1.5 || isBodyweight);
    const moreReps = totRepDiff >= 0.49 && (volPct >= 1.5 || isBodyweight);
    const lessReps = totRepDiff <= -0.49 && (volPct <= -1.5 || isBodyweight);
    if (strongerTop || weakerTop) {
      const sign = strongerTop ? 1 : -1;
      const sum = totRepDiff * sign >= 0.49;
      // Zwei verschiedene Lasten: Mehr Wiederholungen sagen beim Fortschritt etwas aus, weniger beim Rückschritt nicht
      const diff = sum ? totRepDiff * sign : sameLoad || bestReps === null ? bestRepDiff * sign : strongerTop ? bestReps : 0;
      labels = bestLabels();
      status = strongerTop ? 'up' : 'down';
      kind = strongerTop ? 'reps_up' : 'reps_down';
      scope = sum ? 'sum' : 'top';
      if (weakerTop && setDiff <= -0.49 && volPct <= -2.5 && bestRepDiff > -0.49) { kind = 'volume_down'; badge = `−${fmtNum(Math.round(-volPct), 0)} % Vol.`; }
      else badge = diff >= 0.25 ? fmtRepDelta(strongerTop ? '+' : '−', diff, partials) : strongerTop ? 'stärker' : 'schwächer';
    } else if (moreReps && setDiff >= 0.49 && Math.abs(topRepDiff) < 0.49 && avgVolPct < 1.5) {
      status = 'up';
      kind = 'volume_up';
      badge = volPct >= 1
        ? `+${fmtNum(Math.round(volPct), 0)} % Vol.`
        : `+${fmtNum(setDiff, 1)} ${Math.abs(setDiff - 1) < 0.1 ? 'Satz' : 'Sätze'}`;
    } else if (moreReps || topUp) {
      status = 'up';
      kind = 'reps_up';
      badge = fmtRepDelta('+', totRepDiff >= 0.49 ? totRepDiff : topRepDiff, partials);
      scope = totRepDiff >= 0.49 ? 'sum' : 'top';
    } else if (volPct >= 2.5) {
      status = 'up';
      kind = 'volume_up';
      badge = `+${fmtNum(Math.round(volPct), 0)} % Vol.`;
    } else if (lessReps || topDown || volPct <= -2.5) {
      status = 'down';
      if (setDiff <= -0.49 && volPct <= -2.5 && !topDown) {
        kind = 'volume_down';
        badge = `−${fmtNum(Math.round(Math.abs(volPct)), 0)} % Vol.`;
      } else if (totRepDiff <= -0.49 || topDown) {
        kind = 'reps_down';
        badge = fmtRepDelta('−', Math.abs(totRepDiff <= -0.49 ? totRepDiff : topRepDiff), partials);
        scope = totRepDiff <= -0.49 ? 'sum' : 'top';
      } else {
        kind = 'volume_down';
        badge = `−${fmtNum(Math.round(Math.abs(volPct)), 0)} % Vol.`;
      }
    }
  } else {
    // Weniger Gewicht: besser nur, wenn der beste Satz das mit Wiederholungen mehr als ausgleicht (wie beim Bestwert)
    if (e1Pct >= E1_TOL) {
      status = 'up';
      kind = 'reps_up';
      scope = totRepDiff >= 0.49 ? 'sum' : 'top';
      const diff = scope === 'sum' ? totRepDiff : bestReps ?? topRepDiff;
      labels = bestLabels();
      badge = diff >= 0.25 ? fmtRepDelta('+', diff, partials) : 'stärker';
    } else if (e1Pct >= -E1_TOL && volPct >= 8 && avgVolPct >= 5) {
      labels = bestLabels();
      status = 'up';
      kind = 'volume_up';
      badge = `+${fmtNum(Math.round(volPct), 0)} % Vol.`;
    } else if (e1Pct >= -E1_TOL) {
      labels = bestLabels();
      status = 'same';
      kind = 'same';
      badge = 'gleich';
    } else {
      status = 'down';
      kind = 'weight_down';
      badge = `−${fmtNum(Math.abs(wDiff), wDigits)} ${uLabel}`;
    }
  }

  return {
    status,
    kind,
    badge,
    scope,
    labels,
    wDiff: Math.round(wDiff * 100) / 100,
    topRepDiff: Math.round(topRepDiff * 10) / 10,
    totRepDiff: Math.round(totRepDiff * 10) / 10,
    volDiff: Math.round(volDiff),
    volPct: Math.round(volPct * 10) / 10,
    avgVolPct: Math.round(avgVolPct * 10) / 10,
    setDiff: Math.round(setDiff * 10) / 10
  };
}

function mergeSessionExercises(sess) {
  const map = new Map();
  for (const entry of sess.entries || []) {
    const key = `${entry.exerciseId}|${entry.machineId}`;
    if (!map.has(key)) {
      map.set(key, {
        exerciseId: entry.exerciseId,
        machineId: entry.machineId,
        entry,
        sets: []
      });
    }
    for (const s of entry.sets || []) map.get(key).sets.push(s);
  }
  const out = [];
  for (const item of map.values()) {
    const summary = summarizeExerciseSets(item.sets);
    if (summary) out.push({ ...item, summary });
  }
  return out;
}

function findSessionEntrySummary(sess, exerciseId, machineId) {
  if (!sess) return null;
  const sets = [];
  for (const entry of sess.entries || []) {
    if (entry.exerciseId === exerciseId && entry.machineId === machineId) {
      for (const s of entry.sets || []) sets.push(s);
    }
  }
  return summarizeExerciseSets(sets);
}

function averageSummaries(summaries, unit) {
  const n = summaries.length;
  if (!n) return null;
  const avg = (fn) => summaries.reduce((a, x) => a + fn(x), 0) / n;
  const maxWeight = Math.round(avg((x) => x.maxWeight) * 100) / 100;
  const topWeight = Math.round(avg((x) => x.topWeight) * 100) / 100;
  const topEffReps = Math.round(avg((x) => x.topEffReps) * 10) / 10;
  const totalEffReps = Math.round(avg((x) => x.totalEffReps) * 10) / 10;
  const totalVolume = Math.round(avg((x) => x.totalVolume) * 10) / 10;
  const setCount = Math.round(avg((x) => x.setCount) * 10) / 10;
  const avgSetVolume = setCount > 0 ? Math.round((totalVolume / setCount) * 10) / 10 : 0;
  const wDigits = unit === 'pin' ? 1 : 2;
  const bwKind = summaries.every((x) => x.bwKind === summaries[0].bwKind) ? summaries[0].bwKind : 'mixed';
  const topExtra = bwKind === 'total' ? Math.round(avg((x) => x.topExtra) * 100) / 100 : null;
  return {
    sets: [],
    setCount,
    bwKind,
    maxWeight,
    topWeight,
    topReps: topEffReps,
    topPartials: 0,
    topEffReps,
    topSet: null,
    bestE1rm: avg((x) => x.bestE1rm),
    bestSet: null,
    parts: summaries,
    topExtra,
    topLabel: `Ø ${topExtra === null ? fmtNum(topWeight, wDigits) : loadLabel(topWeight, topExtra)} × ${fmtNum(topEffReps, 1)}`,
    totalEffReps,
    totalVolume,
    avgSetVolume
  };
}

/** Geplante Trainings der Woche, Tag für Tag nach derselben Rechnung wie Wochenleiste und Kalender (planCalendar). */
function buildPlanStatus({ splits, sessions, weekWorkouts, weekSkips, targetMonday, targetSunday, today }) {
  const cal = planCalendar({ splits, sessions, today });
  const isCurrentWeek = targetMonday === mondayOf(today);
  const wd = (iso) => WEEKDAYS_SHORT[weekdayOf(iso) - 1];
  const sessionMeta = new Map();
  const planItems = [];
  const pendingExerciseIds = new Set();
  const push = (split, status, note, date = null, plannedWdLabel = '') => {
    planItems.push({ splitId: split.id, name: shortSplitName(split.name), plannedWdLabel, status, note, date });
    if (status === 'pending' || status === 'open_catchup') for (const it of split.items) pendingExerciseIds.add(it.exerciseId);
  };

  const active = (sessions || []).some((s) => isWorkoutSession(s) && s.date <= today);
  for (let i = 0; i < 7; i++) {
    const iso = addDays(targetMonday, i);
    const slot = cal.slot(iso);
    if (!slot || (!slot.split.gone && !(slot.split.items || []).length) || slot.kind === 'checked') continue;
    const day = wd(iso);
    if (slot.kind === 'done') {
      sessionMeta.set(slot.log.id, { status: 'done', catchupLabel: '' });
      push(slot.split, 'done', day, iso, day);
    } else if (slot.kind === 'madeup') {
      const word = slot.by < iso ? 'vorgezogen' : 'nachgeholt';
      const outside = slot.by < targetMonday || slot.by > targetSunday;
      push(slot.split, 'catchup', outside ? `${day}, ${word} am ${fmtDate(slot.by, 'short')}` : `${wd(slot.by)} ${word}`, slot.by, day);
    } else if (slot.kind === 'skip' || slot.kind === 'sick') push(slot.split, slot.kind, slot.kind === 'sick' ? 'Krank' : 'Geskippt', iso, day);
    else if (slot.kind === 'planned') push(slot.split, 'pending', day, null, day);
    else if (isCurrentWeek && (slot.kind === 'open' || active)) push(slot.split, 'open_catchup', `${day} nachholbar`, null, day);
    else if (slot.kind === 'open') push(slot.split, 'missed', `${day} offen`, null, day);
  }

  /** Plan-Tag, für den diese Einheit nachgeholt oder vorgezogen wurde. */
  const usedFor = (w) => {
    for (let i = -7; i <= 7; i++) {
      const iso = addDays(w.date, i);
      const slot = i ? cal.slot(iso) : null;
      if (slot && slot.kind === 'madeup' && slot.by === w.date && slot.log.id === w.id) return iso;
    }
    return null;
  };

  // Trainingstage ohne festen Wochentag: einmal je Woche. Was schon für die Vorwoche zählt, zählt nicht noch einmal
  const again = [];
  const loose = !planItems.length;
  for (const split of cal.looseIn(targetMonday)) {
    const done = weekWorkouts.filter((w) => w.splitId === split.id && !usedFor(w));
    const skip = weekSkips.find((s) => s.splitId === split.id);
    done.forEach((w) => sessionMeta.set(w.id, { status: 'done', catchupLabel: '' }));
    done.sort((a, b) => a.date.localeCompare(b.date));
    if (done.length) push(split, 'done', wd(done[0].date), done[0].date);
    else if (skip) push(split, skip.skipKind, skip.skipKind === 'sick' ? 'Krank' : 'Geskippt', skip.date);
    else push(split, targetSunday >= today ? 'pending' : 'missed', 'Offen');
    for (const w of done.slice(1)) again.push({ splitId: split.id, name: shortSplitName(split.name), plannedWdLabel: '', status: 'extra', note: `${wd(w.date)}, noch einmal`, date: w.date });
  }
  const plannedCount = planItems.length;
  planItems.push(...again);                                                  // öfter als einmal: sichtbar, zählt aber nicht als geplant

  // Alles andere: nachgeholt oder vorgezogen (auch für die Nachbarwoche) oder zusätzlich
  for (const w of weekWorkouts) {
    if (sessionMeta.has(w.id)) continue;
    const from = usedFor(w);
    if (from) {
      const label = `${wd(w.date)} ${from > w.date ? 'vorgezogen' : 'nachgeholt'}`;
      const inWeek = from >= targetMonday && from <= targetSunday;
      sessionMeta.set(w.id, { status: 'catchup', catchupLabel: `${label} (Plan: ${wd(from)}${inWeek ? '' : `, ${fmtDate(from, 'short')}`})` });
      if (inWeek) continue;
      planItems.push({ splitId: w.splitId || w.id, name: shortSplitName(w.splitName), plannedWdLabel: '', status: 'extra', note: `${label} für ${wd(from)}, ${fmtDate(from, 'short')}`, date: w.date });
      continue;
    }
    planItems.push({ splitId: w.splitId || w.id, name: shortSplitName(w.splitName), plannedWdLabel: '', status: 'extra', note: `${wd(w.date)} Extra`, date: w.date });
    sessionMeta.set(w.id, { status: 'extra', catchupLabel: 'Zusatz-Einheit' });
  }

  return { planItems, sessionMeta, pendingExerciseIds, plannedCount, loose: loose && plannedCount > 0 };
}

/**
 * Vollständige Wochen-Auswertung für Fortschritt › Woche.
 */
export function computeWeekReview({
  sessions = [],
  exercises = [],
  machines = [],
  splits = [],
  volumeTargets = DEFAULT_VOLUME_TARGETS,
  today,
  weekMonday = null,
  compareMode = 'prev',
  compareMonday = null
}) {
  const curMon = mondayOf(today);
  const targetMonday = weekMonday && isValidIso(weekMonday) ? mondayOf(weekMonday) : curMon;
  const targetSunday = addDays(targetMonday, 6);
  const targetWeek = isoWeek(targetMonday);
  const targetYear = isoWeekYear(targetMonday);
  const targetRange = fmtWeekRange(targetMonday);

  const availableWeeks = listAvailableWeeks(sessions, today);
  const mode = compareMode === 'avg4' || compareMode === 'week' ? compareMode : 'prev';

  let effectiveCompareMonday = addDays(targetMonday, -7);
  if (mode === 'week') {
    if (compareMonday && isValidIso(compareMonday) && mondayOf(compareMonday) !== targetMonday) {
      effectiveCompareMonday = mondayOf(compareMonday);
    } else {
      const cand = availableWeeks.find((w) => w.monday !== targetMonday && w.workouts > 0)
        || availableWeeks.find((w) => w.monday !== targetMonday);
      effectiveCompareMonday = cand ? cand.monday : addDays(targetMonday, -7);
    }
  }
  const effectiveCompareSunday = addDays(effectiveCompareMonday, 6);
  const compareWeekNum = isoWeek(effectiveCompareMonday);
  const compareYear = isoWeekYear(effectiveCompareMonday);
  const compareLabel = mode === 'avg4'
    ? 'Ø 4 Wo.'
    : mode === 'week'
      ? `KW ${compareWeekNum}`
      : 'Vorwoche';

  const exMap = new Map((exercises || []).map((e) => [e.id, e]));
  const machMap = new Map((machines || []).map((m) => [m.id, m]));
  const catOf = (exId) => (exMap.get(exId) && exMap.get(exId).category) || 'Sonstiges';

  const allWorkoutsAsc = (sessions || [])
    .filter(isWorkoutSession)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || (a.timestamp || 0) - (b.timestamp || 0));

  const weekWorkouts = allWorkoutsAsc.filter((s) => s.date >= targetMonday && s.date <= targetSunday);
  const weekSkips = (sessions || []).filter((s) => s && s.isRestDay && s.skipKind && s.date >= targetMonday && s.date <= targetSunday);

  const plan = buildPlanStatus({ splits, sessions, weekWorkouts, weekSkips, targetMonday, targetSunday, today });
  const pendingCategories = new Set();
  for (const exId of plan.pendingExerciseIds) pendingCategories.add(catOf(exId));

  // Bestimme alle (exerciseId|machineId) Bestwerte zeitlich VOR der Ziel-Einheit (reine Gewichtsprüfung, kein e1RM)
  // bwTotal: nur Sätze derselben Art (Körpergewicht-Gesamtlast bzw. ohne) zählen
  const findPriorBestWeight = (sess, exerciseId, machineId, bwTotal = null, bwBase = null) => {
    let best = 0;
    let count = 0;
    const sts = sess.timestamp || 0;
    for (const s of allWorkoutsAsc) {
      if (s.id === sess.id) continue;
      if (s.date > sess.date || (s.date === sess.date && (s.timestamp || 0) >= sts)) continue;
      for (const e of s.entries || []) {
        if (e.exerciseId !== exerciseId || e.machineId !== machineId) continue;
        let hasWork = false;
        for (const st of e.sets || []) {
          if (!isWorkingSet(st)) continue;
          if (bwTotal !== null && isBwTotalSet(st) !== bwTotal) continue;
          const w = Number(setOnBase(st, bwBase).weight) || 0;
          if (w > 0) {
            hasWork = true;
            if (w > best) best = w;
          }
        }
        if (hasWork) count++;
      }
    }
    return { best, count };
  };

  // Referenzsuche für eine Übung in der Ziel-Einheit
  const lookupBaseline = (sess, exerciseId, machineId, unit) => {
    const splitId = sess.splitId || '';

    if (mode === 'week') {
      const inChosen = allWorkoutsAsc.filter((s) => s.date >= effectiveCompareMonday && s.date <= effectiveCompareSunday);
      let chosen = (splitId ? inChosen.filter((s) => s.splitId === splitId) : []).reverse().find((s) => findSessionEntrySummary(s, exerciseId, machineId));
      if (!chosen) chosen = inChosen.slice().reverse().find((s) => findSessionEntrySummary(s, exerciseId, machineId));
      if (!chosen) {
        return { summary: null, sourceKind: 'missing', sourceLabel: `Nicht in KW ${compareWeekNum}`, isFallback: false };
      }
      return {
        summary: findSessionEntrySummary(chosen, exerciseId, machineId),
        sourceKind: 'week',
        sourceLabel: `KW ${compareWeekNum}`,
        sourceDate: chosen.date,
        isFallback: false
      };
    }

    if (mode === 'avg4') {
      const from4 = addDays(targetMonday, -28);
      const to4 = addDays(targetMonday, -1);
      const in4 = allWorkoutsAsc.filter((s) => s.date >= from4 && s.date <= to4);
      const withEx = in4
        .map((s) => ({ s, sum: findSessionEntrySummary(s, exerciseId, machineId) }))
        .filter((x) => x.sum);
      if (!withEx.length) {
        const known = allWorkoutsAsc.some((s) => s.date < from4 && findSessionEntrySummary(s, exerciseId, machineId));
        if (known) return { summary: null, sourceKind: 'missing', sourceLabel: 'nach Pause', isFallback: false };
        return { summary: null, sourceKind: 'new', sourceLabel: 'Neu', isFallback: false };
      }
      const sameSplit = splitId ? withEx.filter((x) => x.s.splitId === splitId) : [];
      const chosenList = sameSplit.length ? sameSplit : withEx;

      // Nach Woche gruppieren, damit mehrere Einheiten in einer Woche nicht doppelt zählen
      const byWeek = new Map();
      for (const item of chosenList) {
        const mon = mondayOf(item.s.date);
        if (!byWeek.has(mon)) byWeek.set(mon, []);
        byWeek.get(mon).push(item.sum);
      }
      const weeklySummaries = Array.from(byWeek.values()).map((list) => (list.length === 1 ? list[0] : averageSummaries(list, unit)));
      const avgSum = weeklySummaries.length === 1 ? weeklySummaries[0] : averageSummaries(weeklySummaries, unit);
      const wkCount = weeklySummaries.length;
      return {
        summary: avgSum,
        sourceKind: 'avg4',
        sourceLabel: `Ø ${wkCount} ${wkCount === 1 ? 'Woche' : 'Wochen'}`,
        sampleWeeks: wkCount,
        isFallback: false
      };
    }

    // Modus 'prev': zuerst Vorwoche (vorzugsweise gleicher Split), sonst letzter gleicher Split davor, sonst beliebiger Vorwert davor
    const prevMon = addDays(targetMonday, -7);
    const prevSun = addDays(targetMonday, -1);
    const inPrev = allWorkoutsAsc.filter((s) => s.date >= prevMon && s.date <= prevSun);

    if (splitId) {
      const samePrev = inPrev.slice().reverse().find((s) => s.splitId === splitId && findSessionEntrySummary(s, exerciseId, machineId));
      if (samePrev) {
        return {
          summary: findSessionEntrySummary(samePrev, exerciseId, machineId),
          sourceKind: 'prev',
          sourceLabel: `KW ${isoWeek(prevMon)}`,
          sourceDate: samePrev.date,
          isFallback: false
        };
      }
    }

    const beforeTarget = allWorkoutsAsc.filter((s) => s.date < targetMonday);
    if (splitId) {
      const priorSame = beforeTarget.slice().reverse().find((s) => s.splitId === splitId && findSessionEntrySummary(s, exerciseId, machineId));
      if (priorSame) {
        const mon = mondayOf(priorSame.date);
        const isPrevWk = mon === prevMon;
        return {
          summary: findSessionEntrySummary(priorSame, exerciseId, machineId),
          sourceKind: 'prev',
          sourceLabel: `KW ${isoWeek(mon)}`,
          sourceDate: priorSame.date,
          isFallback: !isPrevWk
        };
      }
    }

    const anyPrev = inPrev.slice().reverse().find((s) => findSessionEntrySummary(s, exerciseId, machineId));
    if (anyPrev) {
      return {
        summary: findSessionEntrySummary(anyPrev, exerciseId, machineId),
        sourceKind: 'prev',
        sourceLabel: `KW ${isoWeek(prevMon)}`,
        sourceDate: anyPrev.date,
        isFallback: false
      };
    }

    const anyPrior = beforeTarget.slice().reverse().find((s) => findSessionEntrySummary(s, exerciseId, machineId));
    if (anyPrior) {
      const mon = mondayOf(anyPrior.date);
      return {
        summary: findSessionEntrySummary(anyPrior, exerciseId, machineId),
        sourceKind: 'prev',
        sourceLabel: `KW ${isoWeek(mon)}`,
        sourceDate: anyPrior.date,
        isFallback: true
      };
    }

    return { summary: null, sourceKind: 'new', sourceLabel: 'Neu', isFallback: false };
  };

  let upCount = 0;
  let sameCount = 0;
  let downCount = 0;
  let newCount = 0;
  let noBaselineCount = 0;
  let heavierCount = 0;
  let lighterCount = 0;
  let weightPrCount = 0;

  let totalWeekSets = 0;
  let totalWeekKg = 0;
  let totalDurationSec = 0;

  let compKgCur = 0;
  let compKgBase = 0;
  let compPinCur = 0;
  let compPinBase = 0;
  let compSetsCur = 0;
  let compSetsBase = 0;

  const sessionGroups = [];

  for (const sess of weekWorkouts) {
    const merged = mergeSessionExercises(sess);
    if (!merged.length) continue;
    totalDurationSec += Number(sess.duration) || 0;
    const meta = plan.sessionMeta.get(sess.id) || { status: 'done', catchupLabel: '' };
    const items = [];

    for (const item of merged) {
      const ex = exMap.get(item.exerciseId);
      const mach = machMap.get(item.machineId);
      const unit = mach ? (mach.unit === 'pin' ? 'pin' : 'kg') : (item.entry.unit === 'pin' ? 'pin' : 'kg');
      const exName = (ex && ex.name) || item.entry.exerciseName || 'Übung';
      const machName = (mach && mach.name) || item.entry.machineName || 'Gerät';
      const cur = item.summary;
      const wEps = unit === 'pin' ? 0.05 : 0.2;

      totalWeekSets += cur.setCount;
      if (unit === 'kg') totalWeekKg += cur.totalVolume;

      const priorBest = cur.bwKind === 'mixed' ? { best: 0, count: 0 } : findPriorBestWeight(sess, item.exerciseId, item.machineId, cur.bwKind === 'total', cur.bwKind === 'total' ? Number(cur.topSet.bwBase) : null);
      const isWeightPR = priorBest.count > 0 && cur.maxWeight > priorBest.best + wEps;
      if (isWeightPR) weightPrCount++;

      let base = lookupBaseline(sess, item.exerciseId, item.machineId, unit);
      // Alte Sätze (nur Zusatzgewicht) und neue mit Körpergewicht-Gesamtlast nicht direkt vergleichen: neue Basis
      if (base.summary && (base.summary.bwKind !== cur.bwKind || cur.bwKind === 'mixed')) {
        base = { summary: null, sourceKind: 'new', sourceLabel: 'Neu', isFallback: false };
      }
      let cmp = null;
      let status = 'new';
      let badge = base.sourceKind === 'missing' ? base.sourceLabel : 'Neu';

      if (base.summary) {
        cmp = compareExercisePerf(cur, base.summary, unit);
        status = cmp.status;
        badge = cmp.badge;
        if (status === 'up') upCount++;
        else if (status === 'same') sameCount++;
        else if (status === 'down') downCount++;

        if (cmp.kind === 'weight_up') heavierCount++;
        if (cmp.kind === 'weight_down') lighterCount++;

        compSetsCur += cur.setCount;
        compSetsBase += base.summary.setCount;
        if (unit === 'kg') {
          compKgCur += cur.totalVolume;
          compKgBase += base.summary.totalVolume;
        } else {
          compPinCur += cur.totalVolume;
          compPinBase += base.summary.totalVolume;
        }
      } else if (base.sourceKind === 'missing') {
        status = 'no_baseline';
        noBaselineCount++;
      } else {
        status = 'new';
        newCount++;
      }

      items.push({
        key: `${sess.id}_${item.exerciseId}_${item.machineId}`,
        sessionId: sess.id,
        date: sess.date,
        exerciseId: item.exerciseId,
        machineId: item.machineId,
        exerciseName: exName,
        machineName: machName,
        category: catOf(item.exerciseId),
        unit,
        cur,
        base: base.summary,
        baseSource: base,
        cmp,
        status,
        badge,
        isWeightPR
      });
    }

    if (items.length) {
      sessionGroups.push({
        sessionId: sess.id,
        date: sess.date,
        wdLabel: WEEKDAYS_SHORT[weekdayOf(sess.date) - 1],
        splitId: sess.splitId,
        splitName: shortSplitName(sess.splitName),
        status: meta.status,
        catchupLabel: meta.catchupLabel,
        items
      });
    }
  }

  const addEntryMuscleSets = (map, entry) => {
    const n = (entry.sets || []).filter(isWorkingSet).length;
    if (!n) return;
    const ex = muscleSource(exMap.get(entry.exerciseId), entry);
    const cat = (ex && ex.category) || 'Sonstiges';
    map[cat] = (map[cat] || 0) + n;
    if (ex && Array.isArray(ex.secondaryCategories)) {
      for (const sec of ex.secondaryCategories) {
        if (sec && sec !== cat && sec in map) map[sec] += n * 0.5;
      }
    }
  };

  // Muskelgruppen-Volumen im Vergleich
  const curMuscleSets = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
  for (const sess of weekWorkouts) {
    for (const e of sess.entries || []) addEntryMuscleSets(curMuscleSets, e);
  }
  for (const k of Object.keys(curMuscleSets)) {
    curMuscleSets[k] = Math.round(curMuscleSets[k] * 10) / 10;
  }

  let baseWeekSets = 0;
  const countSets = (sess) => (sess.entries || []).reduce((n, e) => n + (e.sets || []).filter(isWorkingSet).length, 0);
  const baseMuscleSets = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
  if (mode === 'avg4') {
    const from4 = addDays(targetMonday, -28);
    const to4 = addDays(targetMonday, -1);
    const activeWeeks = new Set();
    for (const sess of allWorkoutsAsc) {
      if (sess.date < from4 || sess.date > to4) continue;
      activeWeeks.add(mondayOf(sess.date));
      baseWeekSets += countSets(sess);
      for (const e of sess.entries || []) addEntryMuscleSets(baseMuscleSets, e);
    }
    const div = Math.max(1, activeWeeks.size);
    baseWeekSets /= div;
    for (const k of Object.keys(baseMuscleSets)) {
      baseMuscleSets[k] = Math.round((baseMuscleSets[k] / div) * 10) / 10;
    }
  } else {
    const bFrom = mode === 'week' ? effectiveCompareMonday : addDays(targetMonday, -7);
    const bTo = mode === 'week' ? effectiveCompareSunday : addDays(targetMonday, -1);
    for (const sess of allWorkoutsAsc) {
      if (sess.date < bFrom || sess.date > bTo) continue;
      baseWeekSets += countSets(sess);
      for (const e of sess.entries || []) addEntryMuscleSets(baseMuscleSets, e);
    }
    for (const k of Object.keys(baseMuscleSets)) {
      baseMuscleSets[k] = Math.round(baseMuscleSets[k] * 10) / 10;
    }
  }

  const muscleRows = CATEGORIES
    .map((c) => {
      const curSets = curMuscleSets[c.id] || 0;
      const baseSets = baseMuscleSets[c.id] || 0;
      const delta = Math.round((curSets - baseSets) * 10) / 10;
      const targetVal = Number(volumeTargets && volumeTargets[c.id]);
      const target = Number.isFinite(targetVal) && targetVal >= 0 ? targetVal : c.defaultTarget;
      return {
        id: c.id,
        name: c.name,
        curSets,
        baseSets,
        delta,
        target,
        pending: pendingCategories.has(c.id)
      };
    })
    .filter((r) => r.curSets > 0 || r.baseSets > 0)
    .sort((a, b) => b.curSets - a.curSets || b.baseSets - a.baseSets);

  const maxMuscleSets = Math.max(1, ...muscleRows.map((r) => Math.max(r.curSets, r.baseSets)));

  const comparedCount = upCount + sameCount + downCount;
  const compKgDelta = Math.round(compKgCur - compKgBase);
  const compKgPct = compKgBase > 0 ? Math.round(((compKgCur - compKgBase) / compKgBase) * 1000) / 10 : null;
  const compPinDelta = Math.round(compPinCur - compPinBase);
  const compPinPct = compPinBase > 0 ? Math.round(((compPinCur - compPinBase) / compPinBase) * 1000) / 10 : null;
  const compSetsDelta = Math.round((compSetsCur - compSetsBase) * 10) / 10;

  const donePlanCount = plan.planItems.filter((p) => p.status === 'done' || p.status === 'catchup').length;
  const openPlanCount = plan.planItems.filter((p) => p.status === 'pending' || p.status === 'open_catchup').length;
  const catchupItems = plan.planItems.filter((p) => p.status === 'catchup');
  const isPartial = targetMonday === curMon && openPlanCount > 0;

  return {
    targetMonday,
    targetSunday,
    targetWeek,
    targetYear,
    targetRange,
    isCurrentWeek: targetMonday === curMon,
    mode,
    compareMode: mode,
    compareMonday: effectiveCompareMonday,
    compareWeekNum,
    compareYear,
    compareLabel,
    availableWeeks,
    isPartial,
    plan: {
      items: plan.planItems,
      plannedCount: plan.plannedCount,
      loose: plan.loose,                                    // kein Training mit festem Wochentag: Es zählt, was gemacht wurde
      doneCount: donePlanCount,
      openCount: openPlanCount,
      catchupItems
    },
    totals: {
      workouts: sessionGroups.length,
      totalWeekSets,
      weekSetsDelta: baseWeekSets ? Math.round((totalWeekSets - baseWeekSets) * 10) / 10 : null,
      totalWeekKg: Math.round(totalWeekKg),
      totalDurationSec,
      comparedCount,
      upCount,
      sameCount,
      downCount,
      newCount,
      noBaselineCount,
      heavierCount,
      lighterCount,
      weightPrCount,
      compKgCur: Math.round(compKgCur),
      compKgBase: Math.round(compKgBase),
      compKgDelta,
      compKgPct,
      compPinCur: Math.round(compPinCur),
      compPinBase: Math.round(compPinBase),
      compPinDelta,
      compPinPct,
      compSetsCur: Math.round(compSetsCur * 10) / 10,
      compSetsBase: Math.round(compSetsBase * 10) / 10,
      compSetsDelta
    },
    muscleRows,
    maxMuscleSets,
    sessionGroups
  };
}
