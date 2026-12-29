/* Sätze je Muskelgruppe über eine Woche oder vier Wochen, samt Anteil am Wochenziel und beteiligten Übungen. Reine Rechnung.
   Unten die Zeichnung der Körperfigur als Pfade, ohne Oberfläche. */

import { CATEGORIES } from './constants.js';
import { addDays, dayIndex, mondayOf } from './utils.js';
import { calcSetVolume, isWorkingSet, isWorkoutSession, muscleSource } from './workout-math.js';
import { smoothPath } from './body-logic.js';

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

/* ---------- Zeichnung der Figur (Fortschritt und Bild zum Teilen) ---------------------------------
   Alle Punkte gelten für eine Körperhälfte: Abstand zur Mitte, Höhe. Die andere Hälfte wird gespiegelt. */
const CX = 80;
const HEAD = [[0, 8], [8, 9.8], [12.6, 18], [13, 28], [12, 36], [9.4, 44], [5, 50], [0, 51.5]];
const TORSO = [[8, 45], [8.5, 57], [18, 64], [32, 69], [40, 76], [41.5, 98], [39.5, 112], [34, 130], [29.5, 147], [29.5, 160], [33.5, 178], [36.5, 196], [38, 216], [36.5, 242], [31, 268], [27, 284], [27.5, 296], [30.7, 314], [29, 332], [23, 354], [19.5, 370], [22, 380], [25, 387], [20, 391.5], [9, 391], [8.5, 380], [10, 368], [11, 350], [8.5, 328], [7.8, 312], [9.5, 294], [8.5, 280], [6, 256], [3, 226], [1.5, 206], [0, 200]];
const ARM = [[38, 70], [47, 70], [54.5, 77], [58, 90], [58, 104], [59.5, 118], [60, 132], [62.5, 144], [67, 158], [70, 174], [71, 191], [74.5, 200], [76.5, 212], [74, 224], [68, 226], [66, 215], [63, 217], [61.6, 210], [63.6, 202], [62.5, 194], [57, 178], [52.5, 160], [49.5, 146], [46.5, 132], [43.5, 116], [42, 98], [38, 84]];
const FOREARM = [
  [[55, 140], [60, 144], [65, 157], [68, 172], [67.5, 187], [63.5, 174], [58, 158]],
  [[51.5, 147], [56, 159], [61.5, 174], [65, 189], [61, 183], [55.5, 169]]
];
const FRONT = {
  Schultern: [[[34, 72], [41, 71], [46, 76], [48, 86], [46.5, 95.5], [42.5, 90], [38, 80]], [[43.5, 70.5], [50.5, 73], [56, 82], [57, 94], [54.5, 104], [51, 100], [49.8, 88], [47.8, 77]]],
  Brust: [[[1.4, 81], [8, 76.4], [20, 74], [30, 74.4], [36.6, 82], [41.6, 92], [38.6, 101], [30, 108], [18.6, 110.4], [7.6, 108], [1.4, 101.6]]],
  Bizeps: [[[45.4, 98], [50, 103], [54, 112], [55, 126], [53, 138], [50, 139.5], [47, 127], [45, 113]]],
  Trizeps: [[[56.2, 106], [58, 118], [58.4, 130], [57, 138], [56.6, 124]]],
  Bauch: [
    [[1.4, 113.5], [8, 112.5], [13, 114], [13.6, 120.5], [12, 125.5], [1.4, 126.5]], [[1.4, 129.5], [12.2, 128.6], [13.6, 134], [12.4, 140.4], [1.4, 141.5]],
    [[1.4, 144.5], [12.4, 143.5], [13.2, 150], [12, 156.6], [1.4, 158.5]], [[1.4, 161.5], [12, 159.8], [12.4, 169], [9, 183], [3.6, 195], [1.4, 195]],
    [[16.6, 114], [23, 113], [27, 118], [31, 124], [29.5, 134], [27, 144], [27, 156], [30.6, 169], [27, 176], [19, 172], [16, 158], [16.4, 136]],
    [[28.6, 112], [36, 107], [38.6, 108], [36.6, 116], [33.6, 121]]
  ],
  Beine: [
    [[18, 190], [24, 194], [27.4, 212], [26, 238], [22, 259], [18, 262], [15.6, 240], [14.8, 213]], [[29.5, 184], [34, 194], [36.4, 216], [34.8, 242], [29.4, 266], [25, 269], [25.6, 255], [29, 236], [30, 210]],
    [[13, 228], [14.8, 246], [17.4, 263], [18.6, 274], [14, 279], [10, 271], [8.2, 256], [9, 241]], [[3.2, 206], [8.6, 199], [14.4, 194], [13, 211], [10.6, 224], [7.2, 236], [5, 224]],
    [[22, 300], [27.4, 304], [29, 316], [27, 334], [21.6, 356], [20.4, 338], [21, 318]], [[11, 304], [15.4, 303], [17.4, 318], [16.4, 338], [13.8, 353], [11.4, 336], [9.4, 318]]
  ]
};
const BACK = {
  Rücken: [
    [[1.4, 48], [6.6, 51], [8.4, 60], [18, 66.6], [33, 71], [25, 78], [15.6, 90], [8, 107], [1.4, 126]], [[27, 79.4], [35.6, 77.4], [41, 88], [40, 96.4], [30, 97.6], [20, 95.4], [18.6, 89]],
    [[15, 97], [28, 100.6], [40, 99.6], [39.4, 112], [34, 128], [27.4, 142], [18, 149], [9.6, 139], [5.8, 124], [9, 109]], [[1.4, 131], [6, 137], [14, 150], [17.6, 157], [13, 165], [5, 171], [1.4, 174]]
  ],
  Schultern: [[[36.4, 71.6], [43, 70.6], [47, 77], [48, 89], [44, 88], [39, 79.6]], [[46, 70.6], [51.4, 73.6], [56.4, 83], [57, 96], [53.6, 102.4], [51, 96], [50, 84]]],
  Trizeps: [[[44.6, 92], [49, 98], [51.8, 112], [52.4, 128], [50.4, 135], [47.2, 125], [44.8, 109]], [[53.4, 105], [57, 103], [58.4, 116], [59, 130], [57, 138], [54.6, 127]]],
  Po: [[[1.4, 178], [8, 173], [20, 168], [29, 171], [34.8, 183], [35, 195], [29, 203.6], [16, 207], [4, 205], [1.4, 199]]],
  Beine: [
    [[20, 211], [31, 207.6], [36.4, 215], [35, 239], [30, 263], [26, 277], [22.6, 264], [20.4, 238]], [[8, 211], [17, 211], [18, 238], [19.4, 263], [14, 277], [10.8, 262], [8.8, 238]],
    [[20.4, 290], [26, 291], [30, 306], [29.4, 322], [24, 335], [20.2, 328], [19.2, 308]], [[10.8, 292], [17, 290], [17.6, 310], [17, 332], [12.6, 339], [9.2, 322], [9.2, 306]],
    [[14, 343], [19, 337], [24, 340], [21, 357], [18, 367], [14.4, 358]]
  ]
};
/** Feine Linien ohne Wert: Unterarme, Kniescheibe, Schlüsselbein, Rückgrat. */
const LINES = {
  front: [...FOREARM, [[14.4, 283], [19, 281], [23.6, 284], [23.4, 293], [19, 297], [14.4, 293]], [[9.6, 60], [18, 66], [30, 70], [18, 71], [10, 70]]],
  back: [...FOREARM]
};
/** Muskelfasern: feine dunkle Striche, nur auf leuchtenden Muskeln zu sehen. */
const FIBRES = {
  front: {
    Brust: [[[38.4, 87], [22, 82], [5, 83]], [[39, 91.6], [22, 90], [5, 91]], [[37.6, 97], [23, 98.4], [6, 98.6]], [[32, 104], [21, 105], [10, 104]]],
    Schultern: [[[38.6, 74], [43.6, 82], [45.6, 91]], [[47.6, 73.6], [52.8, 84], [53.8, 97]]],
    Bizeps: [[[48.6, 106], [51, 120], [51, 133]]],
    Beine: [[[20.6, 197], [21.4, 224], [20, 254]], [[33, 200], [32.6, 226], [29, 256]], [[13, 240], [13.4, 256], [15, 272]], [[25, 307], [25, 326], [22.6, 346]]]
  },
  back: {
    Rücken: [[[29, 72.6], [16, 78], [4, 90]], [[19, 69.4], [10, 74], [3.4, 80]], [[14, 90], [8.6, 100], [4, 112]], [[36, 103], [27, 118], [18, 141]], [[28, 104], [19, 118], [12, 136]], [[5, 142], [7, 154], [5.6, 166]]],
    Schultern: [[[39.6, 73.4], [43.4, 79], [45.4, 86]], [[49, 73.4], [53.4, 84], [54, 96]]],
    Trizeps: [[[47.4, 98], [49.4, 112], [49.6, 128]], [[55.4, 107], [56.6, 119], [56.6, 132]]],
    Po: [[[6, 177], [19, 184], [31, 196]], [[17, 171.6], [26, 177], [33, 186]], [[4, 186], [14, 194], [24, 203]]],
    Beine: [[[28, 212], [28.6, 236], [26.4, 268]], [[12.6, 215], [13.4, 240], [14.4, 268]], [[24, 294], [25.6, 310], [24, 328]], [[13.6, 295], [13.4, 312], [13, 332]]]
  }
};
const shape = (pts) => {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys);
  return [1, -1].map((sg) => ({ d: smoothPath(pts.map(([x, y]) => [CX + sg * x, y]), true), cx: CX + sg * (Math.min(...xs) + w / 2), cy: Math.min(...ys) + h * 0.42, r: Math.max(w, h) * 0.62 }));
};
const mirror = (pts) => smoothPath([...pts.map(([x, y]) => [CX + x, y]), ...pts.slice().reverse().filter(([x]) => x > 0).map(([x, y]) => [CX - x, y])], true);
let figure = null;
/** Pfade der Figur im Feld 160 × 398: Umriss, feine Linien und je Muskel die Flächen (mit Mitte und Radius für den Verlauf). */
export function figureShapes() {
  if (figure) return figure;
  const side = (parts, fib) => Object.entries(parts).map(([id, list]) => ({
    id, shapes: list.flatMap(shape), fibres: (fib[id] || []).flatMap((l) => [1, -1].map((sg) => smoothPath(l.map(([x, y]) => [CX + sg * x, y]))))
  }));
  figure = {
    base: [...shape(ARM).map((s) => s.d), mirror(TORSO), mirror(HEAD)],
    lines: { front: LINES.front.flatMap(shape).map((s) => s.d), back: LINES.back.flatMap(shape).map((s) => s.d) },
    front: side(FRONT, FIBRES.front), back: side(BACK, FIBRES.back)
  };
  return figure;
}
