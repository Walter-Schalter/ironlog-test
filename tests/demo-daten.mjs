/**
 * Erfundene Demo-Daten für Rundgang und Prüfungen (fester Zufall, feste Uhrzeit → jedes Mal dieselben Bilder).
 * Kein echter Mensch, keine echten Werte.
 */
import { INITIAL_EXERCISES, INITIAL_MACHINES, INITIAL_SPLITS } from '../js/constants.js';

/** Montag, 14.12.2026, 17:42 Uhr – laut Standardplan ein Push-Tag. */
export const DEMO_NOW = new Date('2026-12-14T17:42:00+01:00');
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const base = Date.UTC(2026, 11, 14);
export const day = (offset) => iso(new Date(base + offset * DAY));     // 0 = heute, -1 = gestern
const wd = (offset) => (new Date(base + offset * DAY).getUTCDay() + 6) % 7;   // 0 = Montag

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/** Startlast, Schritt und Wiederholungen je Übung */
const LOADS = {
  ex_shoulder_press: ['m_sp_1', 7, 1, 8], ex_lat_raise: ['m_lr_1', 4, 1, 12], ex_oh_triceps: ['m_oht_1', 6, 1, 10],
  ex_triceps_pushdown: ['m_tp_1', 8, 1, 10], ex_chest_press: ['m_cp_2', 60, 2.5, 8], ex_lat_pulldown: ['m_lp_1', 9, 1, 9],
  ex_chest_row: ['m_cr_1', 45, 2.5, 9], ex_rev_pec_deck: ['m_rpd_1', 6, 1, 12], ex_preacher_curls: ['m_pc_1', 5, 1, 10],
  ex_hammer_curls: ['m_hc_1', 14, 2, 10], ex_seated_leg_curl: ['m_slc_1', 9, 1, 10], ex_squat_legpress: ['m_sq_1', 160, 10, 9],
  ex_rdl: ['m_rdl_1', 80, 2.5, 8], ex_leg_extension: ['m_le_1', 10, 1, 12], ex_adductor: ['m_add_1', 11, 1, 12],
  ex_abductor: ['m_abd_1', 10, 1, 13], ex_calf_raise: ['m_cr_calf_1', 90, 5, 12], ex_facepulls: ['m_fp_1', 5, 1, 13],
  ex_single_triceps_pushdown: ['m_satp_1', 3, 1, 12], ex_incline_hammer_curls: ['m_ihc_1', 12, 2, 10]
};
const SECONDARY = { ex_chest_press: ['Trizeps', 'Schultern'], ex_shoulder_press: ['Trizeps'], ex_lat_pulldown: ['Bizeps'], ex_chest_row: ['Bizeps', 'Schultern'], ex_rdl: ['Po', 'Rücken'], ex_squat_legpress: ['Po'] };

const FOODS = [
  ['f_quark', 'Magerquark', 'Milchhof', [67, 4, 12, 0.2, 0], [['Becher', 500]]],
  ['f_hafer', 'Haferflocken zart', 'Mühle Nord', [372, 58.7, 13.5, 7, 10], [['Portion', 60]]],
  ['f_banane', 'Banane', '', [89, 20, 1.1, 0.3, 2.6], [['Stück', 120]]],
  ['f_reis', 'Basmatireis (gekocht)', '', [130, 28, 2.7, 0.3, 0.4], [['Portion', 250]]],
  ['f_huhn', 'Hähnchenbrust (gebraten)', '', [165, 0, 31, 3.6, 0], [['Stück', 180]]],
  ['f_brokk', 'Brokkoli', '', [34, 2.7, 2.8, 0.4, 2.6], []],
  ['f_ei', 'Ei (Größe M)', '', [155, 1.1, 13, 11, 0], [['Stück', 55]]],
  ['f_brot', 'Vollkornbrot', 'Bäckerei', [220, 38, 8, 2.5, 8], [['Scheibe', 50]]],
  ['f_whey', 'Whey Vanille', 'Demo Nutrition', [385, 7, 76, 6, 1], [['Scoop', 30]]],
  ['f_lachs', 'Lachsfilet', '', [208, 0, 20, 13, 0], [['Filet', 150]]],
  ['f_mandel', 'Mandeln', '', [579, 5.7, 21, 50, 12.5], [['Handvoll', 25]]],
  ['f_skyr', 'Skyr Natur', '', [63, 4, 11, 0.2, 0], [['Becher', 450]]]
];
const P = (v) => ({ kcal: v[0], carbs: v[1], protein: v[2], fat: v[3], fiber: v[4] });

export function demoData({ workoutToday = false } = {}) {
  const rnd = rng(42);
  const exercises = INITIAL_EXERCISES.map((e) => ({ ...e, ...(SECONDARY[e.id] ? { secondaryCategories: SECONDARY[e.id] } : {}) }));
  exercises.push({ id: 'ex_dips', name: 'Dips', category: 'Brust', bodyweight: true, bwPct: 100, bwClothingKg: 1, secondaryCategories: ['Trizeps'] });
  const machines = INITIAL_MACHINES.map((m) => ({ ...m }));
  machines.push({ id: 'm_dips', exerciseId: 'ex_dips', name: 'Dip-Station', setupNote: 'Griffe weit', unit: 'kg' });
  const splits = JSON.parse(JSON.stringify(INITIAL_SPLITS)).map((s, i) => ({ ...s, order: i + 1 }));
  splits[0].items.push({ exerciseId: 'ex_dips', labelOverride: 'Dips', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_dips' });

  // Gewicht: 84,6 → rund 80,8 kg in 14 Wochen, alle 2–3 Tage gewogen, einmal im Monat gemessen
  const weights = [];
  for (let o = -98; o <= 0; o += 2 + Math.floor(rnd() * 2)) {
    const w = { id: `bw_${-o}`, date: day(o), createdAt: base + o * DAY, kg: Math.round((80.8 + (-o / 98) * 3.8 + (rnd() - 0.5) * 0.9) * 10) / 10 };
    weights.push(w);
  }
  [-84, -56, -28, -4].forEach((o, i) => {
    const near = weights.reduce((a, b) => (Math.abs(+b.id.slice(3) + o) < Math.abs(+a.id.slice(3) + o) ? b : a));
    near.m = { neck: 39 - i * 0.1, waist_r: 89 - i * 1.3, hip_r: 101 - i * 0.6, chest_r: 104 + i * 0.3, shoulders_r: 122 + i * 0.4, armL_r: 36 + i * 0.2, armR_r: 36.3 + i * 0.2, armL_t: 39 + i * 0.3, armR_t: 39.4 + i * 0.3, forearmL_r: 29.5, forearmR_r: 29.8, thighL_r: 59 + i * 0.2, thighR_r: 59.4 + i * 0.2, calfL_r: 38, calfR_r: 38.2 };
  });
  const kgOn = (o) => { let hit = weights[0]; for (const w of weights) if (w.date <= day(o)) hit = w; return hit.kg; };

  const byDay = { 0: 'day_mon_push', 1: 'day_tue_pull', 3: 'day_thu_legs', 4: 'day_fri_shoulders_arms' };
  const sessions = [];
  const make = (o, splitId, week) => {
    const split = splits.find((s) => s.id === splitId);
    const entries = split.items.map((it) => {
      if (it.exerciseId === 'ex_dips') {
        const b = Math.round((kgOn(o) + 1) * 100) / 100; const extra = week > 9 ? 5 : 0;
        return { exerciseId: 'ex_dips', machineId: 'm_dips', exerciseName: 'Dips', machineName: 'Dip-Station', unit: 'kg', sets: [0, 1].map((k) => ({ weight: b + extra, bwBase: b, bwExtra: extra, reps: 7 + (week % 4) - k, type: 'normal', partials: 0, drops: [] })) };
      }
      const [mid, start, step, reps] = LOADS[it.exerciseId];
      const m = machines.find((x) => x.id === mid); const ex = exercises.find((x) => x.id === it.exerciseId);
      const load = start + Math.floor(week / 3.5) * step;
      const sets = Array.from({ length: it.targetSets }, (_, k) => ({ weight: load, reps: reps + (week % 3) - k, type: 'normal', partials: k === it.targetSets - 1 ? Math.floor(rnd() * 3) : 0, drops: [] }));
      if (['ex_squat_legpress', 'ex_chest_press', 'ex_shoulder_press'].includes(it.exerciseId)) sets.unshift({ weight: m.unit === 'pin' ? Math.round(load * 0.6) : Math.round(load * 0.24) * 2.5, reps: 10, type: 'warmup', partials: 0, drops: [] });
      if (it.exerciseId === 'ex_lat_pulldown') { const l = sets[sets.length - 1]; l.type = 'dropset'; l.partials = 0; l.drops = [{ weight: load - 3, reps: 7 }]; }
      return { exerciseId: it.exerciseId, machineId: mid, exerciseName: ex.name, machineName: m.name, unit: m.unit, sets };
    });
    sessions.push({ id: `s_${-o}_${splitId}`, date: day(o), timestamp: base + o * DAY + 18 * 3600000, splitId, splitName: split.name, isRestDay: false, entries, duration: Math.round((52 + rnd() * 20) * 60) });
  };
  const mark = (o, splitId, kind) => sessions.push({ id: `s_${-o}_${kind}`, date: day(o), timestamp: base + o * DAY + 18 * 3600000, splitId, splitName: splits.find((s) => s.id === splitId).name, isRestDay: true, skipKind: kind, entries: [] });
  for (let o = -98; o < (workoutToday ? 1 : 0); o++) {
    const id = byDay[wd(o)]; if (!id) continue;
    const week = Math.floor((o + 98) / 7);
    if (o === -31 || o === -32) { mark(o, id, 'sick'); continue; }        // krank
    if (o === -17) { mark(o, id, 'skip'); continue; }                     // übersprungen
    if (o === -10) { make(-8, id, week); continue; }                      // Freitag verpasst, Sonntag nachgeholt
    if (o === -20 || o === -45) continue;                                 // vergessen, nie nachgeholt
    make(o, id, week);
  }

  const foods = FOODS.map(([id, name, brand, v, por], i) => ({ id, kind: 'product', name, brand, barcode: brand ? `400000000${1000 + i}` : '', per100: P(v), portions: por.map(([label, grams], k) => ({ id: `${id}_p${k}`, label, grams })), createdAt: base - 90 * DAY, updatedAt: 0, lastUsedAt: base - i * 3600000, uses: 40 - i * 2 }));
  foods.push({ id: 'f_chili', kind: 'recipe', name: 'Chili con Carne', brand: '', barcode: '', per100: P([118, 8.6, 9.8, 4.4, 2.9]), portions: [{ id: 'chili_p', label: 'Teller', grams: 400 }], createdAt: base - 20 * DAY, updatedAt: 0, lastUsedAt: base - DAY, uses: 9, recipe: { items: [{ name: 'Rinderhack', foodId: '', grams: 500, per100: P([200, 0, 21, 13, 0]) }, { name: 'Kidneybohnen', foodId: '', grams: 480, per100: P([105, 14, 8, 0.6, 7]) }, { name: 'Passierte Tomaten', foodId: '', grams: 700, per100: P([32, 5, 1.5, 0.2, 1.5]) }], netWeight: 1480 } });
  const F = Object.fromEntries(foods.map((f) => [f.id, f]));
  const log = [];
  const eat = (o, time, id, grams, portion) => log.push({ id: `n_${-o}_${log.length}`, date: day(o), time, createdAt: base + o * DAY + log.length, foodId: id, name: F[id].name, grams, per100: { ...F[id].per100 }, ...(F[id].brand ? { brand: F[id].brand } : {}), ...(F[id].kind === 'recipe' ? { kind: 'recipe' } : {}), ...(portion ? { portion } : {}) });
  for (let o = -70; o <= 0; o++) {
    if (o === -23 || o === -47 || o === -12) continue;                    // nichts eingetragen
    const j = () => 0.88 + rnd() * 0.28;
    eat(o, '07:20', 'f_hafer', Math.round(80 * j()));
    eat(o, '07:20', 'f_skyr', 250);
    eat(o, '07:20', 'f_banane', 120, { label: 'Stück', count: 1 });
    eat(o, '12:35', o % 3 ? 'f_huhn' : 'f_lachs', Math.round(190 * j()));
    eat(o, '12:35', 'f_reis', Math.round(300 * j()));
    eat(o, '12:35', 'f_brokk', 200);
    if (o === 0) { eat(o, '16:10', 'f_whey', 30, { label: 'Scoop', count: 1 }); continue; }
    eat(o, '16:10', 'f_whey', 30, { label: 'Scoop', count: 1 });
    eat(o, '16:10', 'f_mandel', 25, { label: 'Handvoll', count: 1 });
    if (o % 2) eat(o, '19:30', 'f_chili', Math.round(450 * j())); else { eat(o, '19:30', 'f_brot', 100, { label: 'Scheibe', count: 2 }); eat(o, '19:30', 'f_ei', 165, { label: 'Stück', count: 3 }); }
    eat(o, '21:45', 'f_quark', 250);
    if (o % 5 === 0) log.push({ id: `n_q${-o}`, date: day(o), time: '20:30', createdAt: base + o * DAY + 90, foodId: '', name: 'Pizza (halb)', grams: 100, quick: true, per100: P([460, 52, 19, 18, 3]) });
  }
  const goals = [
    { from: day(-98), kcal: 2550, carbs: 280, protein: 165, fat: 75, fiber: 30, train: {}, trainOn: false },
    { from: day(-56), kcal: 2350, carbs: 240, protein: 170, fat: 70, fiber: 30, train: { kcal: 2600, carbs: 300, protein: 170, fat: 70, fiber: 30 }, trainOn: true }
  ];
  const dailyLog = { daily_creatine: [], dl_omega: [] };
  for (let o = -40; o < 0; o++) { if (o % 9) dailyLog.daily_creatine.push(day(o)); if (o % 2 === 0) dailyLog.dl_omega.push(day(o)); }
  return {
    exercises, machines, splits, sessions,
    nutrition: {
      foods, entries: log, goals, weights, profile: { heightCm: 183, sex: 'm' },
      weightGoals: { target: { kg: 78, setAt: day(-98), startKg: 84.6, startDate: day(-98) }, milestones: [{ id: 'wg1', kg: 80 }, { id: 'wg0', kg: 82.5 }] },
      dailies: [
        { id: 'daily_creatine', name: 'Creatine', schedule: 'daily', interval: 2, weekdays: [1, 2, 3, 4, 5, 6, 7], startDate: '2000-01-01', createdAt: 0 },
        { id: 'dl_omega', name: 'Omega 3', schedule: 'interval', interval: 2, weekdays: [1, 2, 3, 4, 5, 6, 7], startDate: day(-40), createdAt: 1 }
      ],
      dailyLog
    }
  };
}

/** Als Backup (Format v10), wie es die App selbst schreibt. */
export function demoBackup(opts) {
  const { nutrition, ...rest } = demoData(opts);
  return { app: 'IRONLOG_GYM_TRACKER', version: 10, exportedAt: DEMO_NOW.toISOString(), data: { ...rest, drafts: {}, volumeTargets: { Brust: 8, Rücken: 10, Schultern: 10, Bizeps: 8, Trizeps: 8, Beine: 12, Po: 4, Bauch: 0 }, nutrition } };
}

/** Schreibt die Demo-Daten direkt in die Datenbank der geöffneten Seite; danach neu laden. */
export async function putDemo(page, opts = {}) {
  const b = demoBackup(opts); const n = b.data.nutrition;
  const meta = { initialized: true, seenChangelogV2: true, lastBackupAt: DEMO_NOW.getTime() - 5 * DAY, volumeTargets: b.data.volumeTargets, draftsMap: {}, nutriFoods: n.foods, nutriLog: n.entries, nutriGoals: n.goals, bodyWeights: n.weights, bodyProfile: n.profile, weightGoals: n.weightGoals, nutriDailies: n.dailies, nutriDailyLog: n.dailyLog, ...(opts.meta || {}) };
  await page.evaluate(({ data, meta }) => new Promise((res, rej) => {
    const rq = indexedDB.open('IronlogTestDB', 1);
    rq.onerror = rej;
    rq.onsuccess = () => {
      const db = rq.result; const names = ['exercises', 'machines', 'splits', 'sessions', 'meta'];
      const tx = db.transaction(names, 'readwrite');
      for (const s of names.slice(0, 4)) { tx.objectStore(s).clear(); for (const r of data[s]) tx.objectStore(s).put(r); }
      for (const [key, value] of Object.entries(meta)) tx.objectStore('meta').put({ key, value });
      tx.objectStore('meta').delete('activeDraft');
      tx.oncomplete = () => { db.close(); res(); }; tx.onerror = rej;
    };
  }), { data: b.data, meta });
}
