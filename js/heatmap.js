/* Sätze je Muskelgruppe über eine Woche oder vier Wochen, samt Anteil am Wochenziel und beteiligten Übungen. Reine Rechnung. */

import { CATEGORIES } from './constants.js';
import { addDays, dayIndex, mondayOf } from './utils.js';
import { calcSetVolume, isWorkingSet, isWorkoutSession, muscleSource } from './workout-math.js';

export const HEATMAP_MUSCLES = CATEGORIES.filter((c) => c.id !== 'Sonstiges').map((c) => ({
  id: c.id,
  name: c.name,
  defaultTarget: c.defaultTarget
}));

/**
 * Verfeinert Übungskategorie für Vorder-/Rückansicht (z. B. Quadrizeps vs. Beinbeuger/Waden, vordere vs. hintere Schulter).
 */
export function inferSubRegion(ex, fallbackCategory = 'Sonstiges') {
  const cat = (ex && ex.category) || fallbackCategory;
  const n = String((ex && ex.name) || '').toLowerCase();
  if (cat === 'Schultern') {
    if (/reverse|facepull|hinten|rear/.test(n)) return 'shoulders_back';
    return 'shoulders_front';
  }
  if (cat === 'Beine') {
    if (/beuger|curl|rdl|deadlift|kreuzheben|waden|calf|stiff/.test(n)) return 'legs_back';
    return 'legs_front';
  }
  return cat;
}

function tierFromRatio(sets, target) {
  if (sets <= 0) return 0;
  const r = target > 0 ? sets / target : 1;
  if (r < 0.34) return 1;
  if (r < 0.67) return 2;
  if (r < 1) return 3;            // hellste Stufe heißt genau: Ziel erreicht
  return 4;
}

/**
 * Berechnet Sätze, bewegtes Gewicht, Übungen und Stufe (0..4) je Muskelgruppe.
 */
export function computeMuscleHeatmap({ sessions, exercises, machines, volumeTargets, today, range = 'week' }) {
  const from = range === '4w' ? addDays(today, -27) : mondayOf(today);
  const targetMult = range === '4w' ? 4 : 1;
  const exMap = new Map((exercises || []).map((e) => [e.id, e]));
  const machMap = new Map((machines || []).map((m) => [m.id, m]));

  const stats = new Map();
  for (const m of HEATMAP_MUSCLES) {
    const baseTarget = Number(volumeTargets && volumeTargets[m.id]);
    const target = (Number.isFinite(baseTarget) && baseTarget >= 0 ? baseTarget : m.defaultTarget) * targetMult;
    stats.set(m.id, {
      id: m.id,
      name: m.name,
      sets: 0,
      directSets: 0,
      indirectSets: 0,
      target,
      tonnageKg: 0,
      lastDate: null,
      exSets: new Map()
    });
  }

  const subSets = {
    shoulders_front: 0,
    shoulders_back: 0,
    legs_front: 0,
    legs_back: 0
  };

  for (const sess of sessions || []) {
    if (!isWorkoutSession(sess) || sess.date < from || sess.date > today) continue;
    for (const entry of sess.entries || []) {
      const ex = muscleSource(exMap.get(entry.exerciseId), entry);
      const cat = (ex && ex.category) || 'Sonstiges';
      const mach = machMap.get(entry.machineId);
      const unit = (mach && mach.unit) || entry.unit || 'kg';
      let entryWork = 0;
      let entryKg = 0;
      for (const s of entry.sets || []) {
        if (!isWorkingSet(s)) continue;
        entryWork++;
        if (unit === 'kg') entryKg += calcSetVolume(s);
      }
      if (!entryWork) continue;

      const exName = (ex && ex.name) || entry.exerciseName || 'Übung';
      const bucket = stats.get(cat);
      if (bucket) {
        bucket.sets += entryWork;
        bucket.directSets += entryWork;
        bucket.tonnageKg += entryKg;
        if (!bucket.lastDate || sess.date > bucket.lastDate) bucket.lastDate = sess.date;

        const prevEx = bucket.exSets.get(exName) || { total: 0, direct: 0, indirect: 0 };
        prevEx.total += entryWork;
        prevEx.direct += entryWork;
        bucket.exSets.set(exName, prevEx);

        const sub = inferSubRegion({ category: cat, name: exName });
        if (sub in subSets) subSets[sub] += entryWork;
      }

      if (ex && Array.isArray(ex.secondaryCategories)) {
        const addHalf = entryWork * 0.5;
        for (const secCat of ex.secondaryCategories) {
          if (!secCat || secCat === cat) continue;
          const secBucket = stats.get(secCat);
          if (!secBucket) continue;
          secBucket.sets += addHalf;
          secBucket.indirectSets += addHalf;
          if (!secBucket.lastDate || sess.date > secBucket.lastDate) secBucket.lastDate = sess.date;

          const prevSecEx = secBucket.exSets.get(exName) || { total: 0, direct: 0, indirect: 0 };
          prevSecEx.total += addHalf;
          prevSecEx.indirect += addHalf;
          secBucket.exSets.set(exName, prevSecEx);

          if (secCat === 'Schultern') {
            const subKey = cat === 'Brust' ? 'shoulders_front' : cat === 'Rücken' ? 'shoulders_back' : inferSubRegion({ category: 'Schultern', name: exName });
            if (subKey in subSets) subSets[subKey] += addHalf;
          } else if (secCat === 'Beine') {
            const subKey = cat === 'Po' ? 'legs_back' : inferSubRegion({ category: 'Beine', name: exName });
            if (subKey in subSets) subSets[subKey] += addHalf;
          }
        }
      }
    }
  }

  const muscles = {};
  for (const [id, st] of stats.entries()) {
    const sets = Math.round(st.sets * 10) / 10;
    const directSets = Math.round(st.directSets * 10) / 10;
    const indirectSets = Math.round(st.indirectSets * 10) / 10;
    const pct = st.target > 0 ? Math.min(200, Math.round((sets / st.target) * 100)) : (sets > 0 ? 100 : 0);
    const tier = tierFromRatio(sets, st.target);
    const daysSince = st.lastDate ? Math.max(0, dayIndex(today) - dayIndex(st.lastDate)) : null;
    const topExercises = Array.from(st.exSets.entries())
      .map(([name, v]) => ({
        name,
        sets: Math.round(v.total * 10) / 10,
        direct: Math.round(v.direct * 10) / 10,
        indirect: Math.round(v.indirect * 10) / 10
      }))
      .sort((a, b) => b.sets - a.sets);

    muscles[id] = {
      id,
      name: st.name,
      sets,
      directSets,
      indirectSets,
      target: st.target,
      pct,
      tier,
      tonnageKg: Math.round(st.tonnageKg),
      lastDate: st.lastDate,
      daysSince,
      topExercises
    };
  }

  return { range, from, today, muscles, subSets };
}
