/**
 * IRONLOG 4.0.1 – Modul- & Feature-Tests (ESM nativ in Node)
 * Prüft: Service-Worker-Vollständigkeit, Kein-Satzpausen-Timer-Regel,
 * Live-PR-Erkennung, Symmetrie & Konsistenz, Muskel-Heatmap, Recap-Daten,
 * Mahlzeiten-Vorlagen & Nährwert-Import aus Text.
 */
process.env.TZ = 'Europe/Berlin';

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APP_BUILD, APP_VERSION, INITIAL_EXERCISES, INITIAL_MACHINES, INITIAL_SPLITS } from '../js/constants.js';
import {
  detectSetPR,
  sessionPRs,
  e1rmBeats,
  calcE1RM,
  calcMuscleSymmetry,
  calcConsistencyTelemetry,
  DEFAULT_BW_PCT,
  DEFAULT_BW_CLOTHING_KG,
  BW_BELT_KG,
  readBwFields,
  resolveBwConfig,
  calcBodyweightBase,
  calcBodyweightTotal
} from '../js/workout-math.js';
import { addDays } from '../js/utils.js';
import { computeMuscleHeatmap, inferSubRegion } from '../js/heatmap.js';
import { buildRecapData, recapAccent } from '../js/recap.js';
import { normTemplateList, templateTotals } from '../js/meal-templates.js';
import { parseNutriText, readNutriText } from '../js/nutri-paste.js';
import { computeWeekReview, compareExercisePerf, summarizeExerciseSets, listAvailableWeeks } from '../js/week-review.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('PWA Offline & Architektur-Integrität', () => {
  test('Alle CSS- und JS-Module in index.html & js/ stehen in sw.js ASSETS (ohne entfernte Module)', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    const sw = readFileSync(join(root, 'sw.js'), 'utf8');
    const cssRefs = [...html.matchAll(/href="\.\/(css\/[^"]+)"/g)].map((m) => m[1]);
    const jsFiles = readdirSync(join(root, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);

    assert.ok(cssRefs.length >= 4);
    assert.ok(jsFiles.length >= 8);

    for (const rel of [...cssRefs, ...jsFiles]) {
      assert.equal(existsSync(join(root, rel)), true, `Datei existiert: ${rel}`);
      assert.ok(sw.includes(`'${rel}'`), `sw.js ASSETS enthält ${rel}`);
    }
    assert.equal(existsSync(join(root, 'js/plates.js')), false, 'js/plates.js wurde entfernt');
    assert.equal(existsSync(join(root, 'js/progression.js')), false, 'js/progression.js wurde entfernt');
    assert.equal(sw.includes('js/plates.js'), false, 'sw.js referenziert js/plates.js nicht mehr');
    assert.equal(sw.includes('js/progression.js'), false, 'sw.js referenziert js/progression.js nicht mehr');

    assert.ok(sw.includes(`const BUILD = '${APP_BUILD}'`));
    assert.ok(html.includes(`<meta name="ironlog-build" content="${APP_BUILD}">`));
    assert.equal(APP_VERSION, '8.1.1');
    assert.equal(APP_BUILD, '8.1.1-pulse');
  });

  test('Teststand nutzt nie die Datenbank oder Speicher-Schlüssel der Hauptversion', () => {
    const files = ['index.html', 'sw.js', ...readdirSync(join(root, 'js')).map((f) => `js/${f}`)];
    for (const file of files) {
      const code = readFileSync(join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      assert.equal(/GymProgressDB|\bironlog_/.test(code), false, `${file} greift nicht auf den Speicher von Gym-Tracker zu`);
    }
    assert.ok(readFileSync(join(root, 'js/storage.js'), 'utf8').includes("DB_NAME: 'IronlogTestDB'"));
  });

  test('Leitplanke: Pause zwischen Sätzen ist nur eine stille Anzeige – kein Ton, kein Countdown, keine Soll-Zeit', () => {
    const jsDir = join(root, 'js');
    for (const file of readdirSync(jsDir)) {
      const src = readFileSync(join(jsDir, file), 'utf8').toLowerCase();
      assert.equal(/new audio|audiocontext|countdown|soll.?pause|pausen.?(ziel|dauer|ende|alarm)|rest.?timer/.test(src), false, `${file}: Pause bleibt reine Anzeige`);
    }
    const src = readFileSync(join(jsDir, 'training-logic.js'), 'utf8');
    const body = src.slice(src.indexOf('export function syncSinceSet'), src.indexOf('/** Platz der Satzzeit'));
    assert.ok(body.length > 300);
    assert.equal(/haptic\(|toast\(|vibrate|Audio|Notification|animate/.test(body), false, 'kein Ton, kein Vibrieren, kein Hinweis');
  });
});

describe('PR-Erkennung, Symmetrie & Konsistenz', () => {
  const sampleSessions = [
    {
      id: 's_old',
      date: '2026-11-23',
      timestamp: 1000,
      splitId: 'sp1',
      splitName: 'Montag – Push',
      isRestDay: false,
      entries: [
        {
          exerciseId: 'ex_chest_press',
          machineId: 'm_cp_2',
          sets: [
            { weight: 80, reps: 8, type: 'normal', partials: 0 },
            { weight: 80, reps: 8, type: 'normal', partials: 0 }
          ]
        }
      ]
    },
    {
      id: 's_pull',
      date: '2026-11-24',
      timestamp: 2000,
      splitId: 'sp2',
      splitName: 'Dienstag – Pull',
      isRestDay: false,
      entries: [
        {
          exerciseId: 'ex_lat_pulldown',
          machineId: 'm_lp_1',
          sets: [
            { weight: 12, reps: 10, type: 'normal', partials: 0 },
            { weight: 12, reps: 10, type: 'normal', partials: 0 },
            { weight: 12, reps: 10, type: 'normal', partials: 0 }
          ]
        }
      ]
    }
  ];

  test('Live-PR-Erkennung unterscheidet neuen PR von erstem Baseline-Satz', () => {
    const noHist = detectSetPR({
      sessions: sampleSessions,
      exerciseId: 'ex_rdl',
      machineId: 'm_rdl_1',
      set: { weight: 100, reps: 8, type: 'normal' }
    });
    assert.equal(noHist.isPR, false);
    assert.equal(noHist.firstBaseline, true);

    const notPr = detectSetPR({
      sessions: sampleSessions,
      exerciseId: 'ex_chest_press',
      machineId: 'm_cp_2',
      set: { weight: 80, reps: 7, type: 'normal' }
    });
    assert.equal(notPr.isPR, false);

    const isPr = detectSetPR({
      sessions: sampleSessions,
      exerciseId: 'ex_chest_press',
      machineId: 'm_cp_2',
      set: { weight: 82.5, reps: 8, type: 'normal' }
    });
    assert.equal(isPr.isPR, true);
    assert.equal(isPr.isWeightPR, true);
    assert.equal(isPr.isE1rmPR, true);
    assert.ok(isPr.deltaE1rm > 0);
  });

  test('sessionPRs findet Rekorde einer abgeschlossenen Einheit', () => {
    const newSess = {
      id: 's_new',
      date: '2026-11-30',
      timestamp: 3000,
      splitId: 'sp1',
      splitName: 'Montag – Push',
      isRestDay: false,
      entries: [
        {
          exerciseId: 'ex_chest_press',
          machineId: 'm_cp_2',
          sets: [{ weight: 85, reps: 8, type: 'normal', partials: 0 }]
        }
      ]
    };
    const prs = sessionPRs([...sampleSessions, newSess], newSess);
    assert.equal(prs.length, 1);
    assert.equal(prs[0].exerciseId, 'ex_chest_press');
    assert.equal(prs[0].weight, 85);
  });

  test('Symmetrie & Konsistenz berechnen Push/Pull, Ober/Unter & Streak korrekt', () => {
    const sym = calcMuscleSymmetry(sampleSessions, INITIAL_EXERCISES, '2026-11-30', 28);
    assert.equal(sym.push, 2);
    assert.equal(sym.pull, 3);
    assert.equal(sym.upper, 5);
    assert.equal(sym.lower, 0);

    const cons = calcConsistencyTelemetry(sampleSessions, INITIAL_MACHINES, '2026-11-30', 12);
    assert.equal(cons.workouts28, 2);
    assert.equal(cons.tonnage28Kg, 1280);
    assert.equal(cons.weekGrid.length, 12);
    assert.ok(cons.currentStreakWeeks >= 1);
    const long = Array.from({ length: 20 }, (_, i) => ({ ...sampleSessions[0], id: `w${i}`, date: addDays('2026-11-30', -7 * i - 7) }));
    assert.equal(calcConsistencyTelemetry(long, INITIAL_MACHINES, '2026-12-01', 12).currentStreakWeeks, 20, 'Serie endet nicht an den zwölf gezeigten Wochen');
    const kg = (dates) => calcConsistencyTelemetry(dates.map((date, i) => ({ id: `k${i}`, date, entries: [{ exerciseId: 'x', machineId: 'x', unit: 'kg', sets: [{ weight: 100, reps: 10 }] }] })), INITIAL_MACHINES, '2026-12-01', 12).tonnageDeltaPct;
    assert.equal(kg(['2026-10-30', '2026-11-10', '2026-11-20', '2026-11-28']), null, 'erst fünf Wochen dabei: kein Vergleich mit halben vier Wochen');
    assert.equal(kg(['2026-10-08', '2026-10-30', '2026-11-10', '2026-11-20', '2026-11-28']), null, 'ein Tag zu kurz');
    assert.equal(kg(['2026-10-07', '2026-10-30', '2026-11-10', '2026-11-20', '2026-11-28']), 50);
    const lost = calcConsistencyTelemetry(long, INITIAL_MACHINES, '2027-03-01', 12);
    assert.deepEqual([lost.currentStreakWeeks, lost.bestStreakWeeks], [0, 20], 'längste Serie bleibt sichtbar, wenn sie gerissen ist');
  });
});

describe('Muskel-Heatmap & Recap', () => {
  const sessions = [
    {
      id: 's1',
      date: '2026-11-30',
      timestamp: 1000,
      splitId: 'sp1',
      splitName: 'Montag – Push',
      duration: 2700,
      isRestDay: false,
      entries: [
        { exerciseId: 'ex_chest_press', machineId: 'm_cp_2', sets: [{ weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }] },
        { exerciseId: 'ex_rdl', machineId: 'm_rdl_1', sets: [{ weight: 100, reps: 8, type: 'normal' }] }
      ]
    }
  ];

  test('Heatmap aggregiert Wochenvolumen, Sub-Regionen und rendert Vorder-/Rückansicht', () => {
    assert.equal(inferSubRegion({ name: 'Reverse Pec Deck', category: 'Schultern' }), 'shoulders_back');
    assert.equal(inferSubRegion({ name: 'Romanian Deadlift', category: 'Beine' }), 'legs_back');
    assert.equal(inferSubRegion({ name: 'Beinstrecker', category: 'Beine' }), 'legs_front');

    const hm = computeMuscleHeatmap({
      sessions,
      exercises: INITIAL_EXERCISES,
      machines: INITIAL_MACHINES,
      volumeTargets: { Brust: 6 },
      today: '2026-11-30',
      range: 'week'
    });
    assert.equal(hm.muscles.Brust.sets, 6);
    assert.equal(hm.muscles.Brust.pct, 100);
    assert.equal(hm.muscles.Brust.tier, 4);              // Ziel erreicht = hellste Stufe, wie in der Legende
    assert.equal(hm.subSets.legs_back, 1);
  });

  test('buildRecapData erstellt vollständiges Telemetrie-Objekt', () => {
    const recap = buildRecapData({
      session: sessions[0],
      sessions,
      exercises: INITIAL_EXERCISES,
      machines: INITIAL_MACHINES,
      kcal: 310
    });
    assert.equal(recap.splitTitle, 'Push');
    assert.equal(recap.sets, 7);
    assert.equal(recap.volumeKg, 6 * 640 + 800);
    assert.equal(recap.kcal, 310);
    assert.equal(recap.durationLabel, '45 Min.');
    assert.equal(recap.muscles[0].name, 'Brust');
  });

  test('Recap: Bestwert einer inzwischen gelöschten Übung trägt ihren gespeicherten Namen', () => {
    const entry = (sets) => ({ exerciseId: 'ex_weg', machineId: 'm_weg', exerciseName: 'Hackenschmidt', unit: 'kg', sets });
    const before = { id: 'h1', date: '2026-11-20', timestamp: 1, splitName: 'Beine', isRestDay: false, entries: [entry([{ weight: 100, reps: 8, type: 'normal' }])] };
    const now = { id: 'h2', date: '2026-11-27', timestamp: 2, splitName: 'Beine', isRestDay: false, entries: [entry([{ weight: 110, reps: 8, type: 'normal' }])] };
    const recap = buildRecapData({ session: now, sessions: [before, now], exercises: INITIAL_EXERCISES, machines: INITIAL_MACHINES });
    assert.equal(recap.prs.length, 1);
    assert.equal(recap.prs[0].name, 'Hackenschmidt');
  });
});

describe('Mahlzeiten-Vorlagen', () => {
  test('Vorlagen-Normalisierung und Nährwert-Summierung', () => {
    const list = normTemplateList([
      {
        id: 't1',
        name: 'Post-Workout Shake',
        items: [
          { name: 'Skyr', grams: 250, per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 } },
          { name: 'Whey', grams: 30, per100: { kcal: 380, protein: 78, carbs: 6, fat: 5 } }
        ]
      },
      { name: '', items: [] }
    ]);
    assert.equal(list.length, 1);
    const tot = templateTotals(list[0]);
    assert.equal(tot.kcal, 271.5);
    assert.equal(tot.protein, 50.9);
  });

  test('Vorlage aus Schnell-Einträgen: Summe wie im Tagebuch (1 Portion = 100 Recheneinheiten), nicht das Hundertfache', () => {
    // So speichert „Schnell eintragen“: grams 100 je Portion, per100 = Werte der Portion
    const [tpl] = normTemplateList([{ id: 't2', name: 'Kantine', items: [
      { name: 'Döner', grams: 100, quick: true, per100: { kcal: 700, protein: 35 } },
      { name: 'Ayran', grams: 200, quick: true, per100: { kcal: 60, protein: 3 } },
      { name: 'Skyr', grams: 150, per100: { kcal: 63, protein: 11 } }
    ] }]);
    const tot = templateTotals(tpl);
    assert.equal(tot.kcal, 700 + 120 + 94.5);
    assert.equal(tot.protein, 35 + 6 + 16.5);
  });
});

describe('Nährwert-Import aus Text', () => {
  const V = (kcal, carbs, protein, fat, fiber) => ({ kcal, carbs, protein, fat, fiber });
  const full = V(1250, 110, 45, 55, 8);
  const cases = [
    // Label-Format
    ['Weihnachtsessen\nKalorien: 1250\nKohlenhydrate: 110\nEiweiß: 45\nFett: 55\nBallaststoffe: 8', 'Weihnachtsessen', full],
    ['Kalorien: 1250 kcal, Kohlenhydrate: 110 g, Eiweiß: 45 g, Fett: 55 g, Ballaststoffe: 8 g', '', full],
    ['Kalorien 1250 KH 110 Eiweiss 45 Fett 55 Ballaststoffe 8', '', full],
    ['1250 kcal, 110g Carbs, 45g Protein, 55g Fat, 8g Fiber', '', full],
    ['1250 kcal 110 g KH 45 g Eiweiß 55 g Fett 8 g Ballaststoffe', '', full],
    ['1250 kcal,110 g KH,45 g Eiweiß,55 g Fett,8 g Ballaststoffe', '', full],
    ['Hähnchen mit Reis\n- Reis 200 g: 260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\n- Hähnchen 150 g: 165 kcal, 31 g Eiweiß, 0 g KH, 4 g Fett\nGesamt: 425 kcal, 36 g Eiweiß, 56 g KH, 5 g Fett', 'Hähnchen mit Reis', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Bowl\nReis: 230 kcal\nLachs: 310 kcal\n**Gesamt (ca.):** 540 kcal, 48 g KH, 30 g Eiweiß, 22 g Fett\nPro Portion: 270 kcal', 'Bowl', { kcal: 540, carbs: 48, protein: 30, fat: 22 }],
    ['Chili\nZutaten:\nHack 500 g: 1.050 kcal, 100 g Eiweiß\nBohnen: 300 kcal, 20,5 g Eiweiß\n\n**Gesamtnährwerte**\n- Kalorien: 1.350 kcal\n- Eiweiß: 120,5 g', 'Chili', { kcal: 1350, protein: 120.5 }],
    ['Frühstück\n- Skyr 250 g: 158 kcal, 27,5 g Eiweiß\n- Banane: 107 kcal, 1,3 g Eiweiß', 'Frühstück', { kcal: 265, protein: 28.8 }],
    ['Bowl\n| Zutat | Menge | kcal | Eiweiß | KH | Fett |\n|---|---|---|---|---|---|\n| Reis | 200 g | 260 | 5 | 56 | 1 |\n| Hähnchen | 150 g | 165 | 31 | 0 | 4 |\n| **Gesamt** | | **425** | **36** | **56** | **5** |', 'Bowl', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Zutat | kcal | Fett\nReis | 260 | 1\nÖl | 90 | 10', '', { kcal: 350, fat: 11 }],
    ['Pizza\nPro 100 g: 250 kcal, 10 g Fett\nPro Portion: 500 kcal, 20 g Fett', 'Pizza', { kcal: 500, fat: 20 }],
    ['kcal 500 P 30 F 20 KH 50', '', { kcal: 500, protein: 30, fat: 20, carbs: 50 }],
    ['KH 50 F 20 P 30 kcal 500', '', { kcal: 500, protein: 30, fat: 20, carbs: 50 }],
    ['Wrap 520 kcal 35P 18F 50C', 'Wrap', { kcal: 520, protein: 35, fat: 18, carbs: 50 }],
    ['Döner 650 kcal | KH: 60,5 g | Protein: 35.2 g | Fett: 28', 'Döner', { kcal: 650, carbs: 60.5, protein: 35.2, fat: 28 }],
    ['**Lasagne**\r\n- **Kalorien:** 1.250 kcal\r\n- **KH:** 110 g', 'Lasagne', { kcal: 1250, carbs: 110 }],
    ['Kalorien\n1250\nKohlenhydrate\n110\nEiweiß\n45\nFett\n55\nBallaststoffe\n8', '', full],
    ['| Kalorien | 1250 kcal |\n| Fett | 55 g |', '', { kcal: 1250, fat: 55 }],
    ['2 Döner\nKalorien 1300\nFett 60', '2 Döner', { kcal: 1300, fat: 60 }],
    ['Protein-Shake\nKalorien: 250\nEiweiß: 30', 'Protein-Shake', { kcal: 250, protein: 30 }],
    ['Fett: 55 g, davon gesättigte Fettsäuren: 20 g\nEiweiß: 45', '', { fat: 55, protein: 45 }],
    ['Nährwerte pro 100 g\nBrennwert: 1046 kJ / 250 kcal\nEiweiß: 12 g', '', { kcal: 250, protein: 12 }],
    ['Kalorien: -\nKohlenhydrate: 110\nEiweiß: 45', '', { carbs: 110, protein: 45 }],
    ['Eiweiß'.normalize('NFD') + ': 45\nKalorien: 300', '', { kcal: 300, protein: 45 }],
    // Kopfzeile, Werte darunter
    ['Kalorien, Kohlenhydrate, Eiweiß, Fett, Ballaststoffe\n1250, 110, 45, 55, 8', '', full],
    ['Suppe\nEiweiß | Fett | Kalorien\n45 | 55 | 1250', 'Suppe', { protein: 45, fat: 55, kcal: 1250 }],
    // Kompakt-Format
    ['1250, 110, 45, 55, 8', '', full],
    ['1250,110,45,55,8', '', full],
    ['1250;110;45;55;8', '', full],
    ['1250\t110\t45\t55\t8', '', full],
    ['1250 110 45 55 8', '', full],
    ['1250\n110\n45\n55\n8', '', full],
    ['1.250; 110,5; 45,2; 55; 8', '', V(1250, 110.5, 45.2, 55, 8)],
    ['1250 kcal, 110 g, 45 g, 55 g, 8 g', '', full],
    ['Weihnachtsessen: 1250, 110, 45, 55, 8', 'Weihnachtsessen', full],
    ['Weihnachtsessen\n1250, 110, 45, 55, 8', 'Weihnachtsessen', full],
    ['Protein Pancakes 650, 60, 45', 'Protein Pancakes', { kcal: 650, carbs: 60, protein: 45 }],
    ['1250, 110', '', { kcal: 1250, carbs: 110 }]
  ];
  for (const [text, name, vals] of cases) {
    test(JSON.stringify(text), () => assert.deepEqual(parseNutriText(text), { name, vals }));
  }

  // Chat-Antworten, Rezepte und Tabellen: Summe, wenn klar Zutaten dastehen, sonst nur die Werte des Gerichts
  const recipes = [
    ['Deine Mahlzeit hat ca. 480 kcal, 35 g Eiweiß, 55 g Kohlenhydrate und 12 g Fett.\n\n- Haferflocken: 222 kcal\n- Skyr: 126 kcal\n- Whey: 116 kcal', 'Deine Mahlzeit', { kcal: 480, protein: 35, carbs: 55, fat: 12 }],
    ['**Overnight Oats** – ca. 480 kcal, 35 g Eiweiß, 55 g Kohlenhydrate, 12 g Fett\n\nAufschlüsselung:\n- Haferflocken: 222 kcal, 8 g Eiweiß\n- Skyr: 126 kcal, 22 g Eiweiß\n- Whey: 116 kcal, 23 g Eiweiß', 'Overnight Oats', { kcal: 480, protein: 35, carbs: 55, fat: 12 }],
    ['Overnight Oats: ca. 480 kcal, 35 g Eiweiß\nHaferflocken: 222 kcal\nSkyr: 126 kcal\nWhey: 116 kcal', 'Overnight Oats', { kcal: 480, protein: 35 }],
    ['Overnight Oats: ca. 480 kcal\n\nHaferflocken: 222 kcal\nSkyr: 126 kcal\nWhey: 116 kcal', 'Overnight Oats', { kcal: 480 }],
    ['Deine Mahlzeit kommt auf ungefähr 480 kcal.\n- Haferflocken: 222 kcal\n- Skyr: 126 kcal\n- Whey: 116 kcal', '', { kcal: 480 }],
    ['Das Gericht hat etwa 480 kcal, 35 g Eiweiß.\n- Haferflocken: 222 kcal\n- Skyr: 126 kcal\n- Whey: 116 kcal', '', { kcal: 480, protein: 35 }],
    ['Frühstück: 450 kcal\n- Skyr: 126 kcal\n- Müsli: 324 kcal\nMittagessen: 700 kcal\n- Reis: 300 kcal\n- Huhn: 400 kcal', '', { kcal: 1150 }],
    ['Lasagne\nPro Portion: 485 kcal, 30 g Eiweiß, 40 g KH, 20 g Fett\nZutaten für 4 Portionen:\n- Hack 500 g: 1.050 kcal\n- Nudeln 250 g: 760 kcal', 'Lasagne', { kcal: 485, protein: 30, carbs: 40, fat: 20 }],
    ['Lasagne\nHack 500 g: 1.050 kcal\nNudeln 250 g: 760 kcal\nPro Portion: 485 kcal', 'Lasagne', { kcal: 485 }],
    ['Reis (200 g)\n260 kcal, 5 g Eiweiß\nHähnchen (150 g)\n165 kcal, 31 g Eiweiß\nGesamt für die Mahlzeit:\n425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Reis (200 g)\n260 kcal, 5 g Eiweiß\nHähnchen (150 g)\n165 kcal, 31 g Eiweiß\nGesamte Mahlzeit\n425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Reis (200 g)\n260 kcal, 5 g Eiweiß\nHähnchen (150 g)\n165 kcal, 31 g Eiweiß\nDeine Mahlzeit gesamt\n425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Reis (200 g)\n260 kcal, 5 g Eiweiß\nHähnchen (150 g)\n165 kcal, 31 g Eiweiß\nZusammenfassung:\n425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Frühstück: 420 kcal\nMittag: 353 kcal\nTagesgesamt: 773 kcal', '', { kcal: 773 }],
    ['1 Scheibe hat 285 kcal, 12 g Eiweiß\n3 Scheiben ergeben 855 kcal, 36 g Eiweiß', '', { kcal: 855, protein: 36 }],
    ['1 Scheibe Pizza hat 285 kcal.\nDas ergibt bei 3 Scheiben 855 kcal.', '', { kcal: 855 }],
    ['Döner: 850 kcal\n- extra Käse: 80 kcal\n- Cola: 140 kcal', '', { kcal: 1070 }],
    ['- Käse: 160 kcal\n- Ei: 80 kcal\n- Toast: 80 kcal', '', { kcal: 320 }],
    ['Ei: 80 kcal\nToast: 80 kcal\nKäse: 160 kcal', '', { kcal: 320 }],
    ['Portion Pommes: 400 kcal\nBurger: 500 kcal', '', { kcal: 900 }],
    ['Pizza: 1.250–1.450 kcal, 40–50 g Eiweiß, Fett: 50–60 g', 'Pizza', { kcal: 1350, protein: 45, fat: 55 }],
    ['Reis: 260 kcal\nHuhn: 165 kcal\nMit Käse eher 480 kcal', '', { kcal: 425 }],
    ['Reis: 260 kcal\nHuhn: 165 kcal\nDamit hast du heute insgesamt 1.900 kcal gegessen', '', { kcal: 425 }],
    ['Salat mit Hähnchen (ca. 350 g) – 420 kcal\n  - Hähnchen: 200 kcal\n  - Salat: 30 kcal\n  - Dressing: 190 kcal\nEiweiß: 38 g', 'Salat mit Hähnchen (ca. 350 g)', { kcal: 420, protein: 38 }],
    ['Hähnchen mit Reis\n- Reis 200 g: 260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\n- Hähnchen 150 g: 165 kcal, 31 g Eiweiß, 0 g KH, 4 g Fett\n\nGesamt: 425 kcal, 36 g Eiweiß, 56 g KH, 5 g Fett', 'Hähnchen mit Reis', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Deine Mahlzeit:\n3 Eier: ca. 230 kcal\nToast: 160 kcal\n\n**Gesamt:**\nKalorien: 390 kcal\nEiweiß: 25 g\nKohlenhydrate: 30 g\nFett: 18 g', 'Deine Mahlzeit', { kcal: 390, protein: 25, carbs: 30, fat: 18 }],
    ['| Zutat | kcal | Eiweiß | KH | Fett |\n|---|---|---|---|---|\n| Reis | 260 | 5 | 56 | 1 |\n| Huhn | 165 | 31 | 0 | 4 |\n| **Gesamt** | **425** | **36** | **56** | **5** |', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['kcal 500 P 30 F 20 KH 50', '', { kcal: 500, protein: 30, fat: 20, carbs: 50 }],
    ['KH 50 F 20 P 30 kcal 500', '', { carbs: 50, fat: 20, protein: 30, kcal: 500 }],
    ['E: 30g F: 10g K: 50g = 410 kcal', '', { protein: 30, fat: 10, carbs: 50, kcal: 410 }],
    ['Hähnchen mit Reis\n200 g Reis: 260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\n150 g Hähnchen: 165 kcal, 31 g Eiweiß, 0 g KH, 4 g Fett', 'Hähnchen mit Reis', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Frühstück\n- 200 g Skyr: 126 kcal, 22 g Eiweiß\n- 1 Banane: 107 kcal, 1 g Eiweiß\n- 50 g Haferflocken: 186 kcal, 7 g Eiweiß\n- 1 EL Honig: 60 kcal, 0 g Eiweiß', 'Frühstück', { kcal: 479, protein: 30 }],
    ['Kalorien: 250 kcal\nGesamtfett: 12 g\nGesättigte Fettsäuren: 3 g\nGesamtkohlenhydrate: 31 g\nEiweiß: 5 g', '', { kcal: 250, fat: 12, carbs: 31, protein: 5 }],
    ['Lasagne\nKalorien: 750 kcal\nEiweiß: 42 g\nFett: 35 g\nKohlenhydrate: 62 g\nGesamtgewicht: 450 g', 'Lasagne', { kcal: 750, protein: 42, fat: 35, carbs: 62 }],
    ['Lasagne\nGesamtgewicht: 450 g\nKalorien: 750 kcal\nEiweiß: 42 g', 'Lasagne', { kcal: 750, protein: 42 }],
    ['Burger\nKalorien: 650 kcal\nEiweiß: 45 g\nKohlenhydrate: 50 g\nFett: 28 g\n\nInsgesamt eine gute Mahlzeit mit 45 g Eiweiß.', 'Burger', { kcal: 650, protein: 45, carbs: 50, fat: 28 }],
    ['Hähnchen mit Reis (ca. 425 kcal)\nReis: 260 kcal\nHähnchen: 165 kcal', 'Hähnchen mit Reis', { kcal: 425 }],
    ['Döner: ca. 850 kcal\n35 g Eiweiß, 80 g KH, 40 g Fett\nMit extra Soße eher 950 kcal', 'Döner', { kcal: 850, protein: 35, carbs: 80, fat: 40 }],
    ['Reis: 260 kcal, 5 g Eiweiß\nHuhn: 165 kcal, 31 g Eiweiß\nNährwerte gesamt: 425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Reis: 260 kcal, 5 g Eiweiß\nHuhn: 165 kcal, 31 g Eiweiß\nAlles zusammen: 425 kcal, 36 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['Reis: 260 kcal\nHuhn: 165 kcal\nKalorien gesamt: 425 kcal\nEiweiß gesamt: 36 g', '', { kcal: 425, protein: 36 }],
    ['Döner 850 kcal, 35 g Eiweiß\nDas sind 33 % deines Tagesbedarfs von 2.600 kcal', 'Döner', { kcal: 850, protein: 35 }],
    ['Gesamt: 425 kcal\nReis: 260 kcal, 5 g Eiweiß\nHuhn: 165 kcal, 31 g Eiweiß', '', { kcal: 425, protein: 36 }],
    ['| Gericht | Kalorien | Eiweiß |\n|---|---|---|\n| Döner | 850 | 35 |', 'Döner', { kcal: 850, protein: 35 }],
    ['Müsli\nBrennwert 1600 kJ / 380 kcal\nFett 8 g\nKohlenhydrate 60 g\nEiweiß 10 g\nVitamin C 20 mg\nVitamin E 5 mg', 'Müsli', { kcal: 380, fat: 8, carbs: 60, protein: 10 }],
    ['35P 18F 50C', '', { protein: 35, fat: 18, carbs: 50 }],
    ['Bowl 35P 18F 50C 520 kcal', 'Bowl', { protein: 35, fat: 18, carbs: 50, kcal: 520 }],
    ['Curry\nReis – 260 kcal | 5 g E | 56 g K | 1 g F\nHuhn – 165 kcal | 31 g E | 0 g K | 4 g F', 'Curry', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Zutat\tkcal\tEW\tKH\tFett\nReis\t260\t5\t56\t1\nHuhn\t165\t31\t0\t4', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['kcal 500 EW 30 KH 50 F 20', '', { kcal: 500, protein: 30, carbs: 50, fat: 20 }],
    ['Pasta\nKalorien: 700 kcal\nEiweiß: 30 g\nKohlenhydrate: 90 g\nFett: 20 g\nTipp: Mit 100 g Hähnchen dazu kommen 110 kcal und 23 g Eiweiß dazu.\nMit Parmesan (20 g) sind es 80 kcal mehr.', 'Pasta', { kcal: 700, protein: 30, carbs: 90, fat: 20 }],
    ['Pasta mit Pesto\nNudeln: 350 kcal\nPesto: 250 kcal\nSumme: 600 kcal\nTagesziel: 2.600 kcal', 'Pasta mit Pesto', { kcal: 600 }],
    ['Chili (4 Portionen)\nHack 500 g: 1.050 kcal, 100 g Eiweiß\nBohnen 400 g: 350 kcal, 24 g Eiweiß\nGesamt: 1.400 kcal, 124 g Eiweiß\nPro Portion: 350 kcal, 31 g Eiweiß', 'Chili (4 Portionen)', { kcal: 1400, protein: 124 }],
    ['Nährwerte (gesamt)\nKalorien: 650\nEiweiß: 40\nKohlenhydrate: 70\nFett: 20', '', { kcal: 650, protein: 40, carbs: 70, fat: 20 }],
    ['Hier die geschätzten Nährwerte für deinen Burger:\n\n- **Kalorien:** ca. 650 kcal\n- **Eiweiß:** ca. 35 g\n- **Kohlenhydrate:** ca. 50 g\n- **Fett:** ca. 32 g\n\nDie Werte können je nach Soße um 100 kcal abweichen.', 'Hier die geschätzten Nährwerte für deinen Burger', { kcal: 650, protein: 35, carbs: 50, fat: 32 }],
    ['Hier die geschätzten Nährwerte:\n\nKalorien: 650 kcal\nEiweiß: 35 g\nMit Pommes kommen etwa 400 kcal dazu, mit Cola nochmal 140 kcal.\nOhne Käse sparst du 80 kcal.', 'Hier die geschätzten Nährwerte', { kcal: 650, protein: 35 }],
    ['Pizza Margherita (1 Stück, ca. 350 g)\nKalorien 850\nKohlenhydrate 110\nEiweiß 35\nFett 28\nBallaststoffe 6\nInsgesamt 850 kcal', 'Pizza Margherita (1 Stück, ca. 350 g)', { kcal: 850, carbs: 110, protein: 35, fat: 28, fiber: 6 }],
    ['Protein-Shake\nWhey 30 g: 116 kcal, 23 g Protein\nMilch 300 ml: 141 kcal, 10 g Protein\nTotal: 257 kcal, 33 g Protein', 'Protein-Shake', { kcal: 257, protein: 33 }],
    ['Gesamt ca. 1.250 kcal\nEiweiß ca. 45 g\nFett ca. 55 g\nKohlenhydrate ca. 110 g', 'Gesamt', { kcal: 1250, protein: 45, fat: 55, carbs: 110 }],
    ['**Gesamt: ~780 kcal**\n- Protein: ~52 g\n- Kohlenhydrate: ~75 g\n- Fett: ~28 g', 'Gesamt', { kcal: 780, protein: 52, carbs: 75, fat: 28 }],
    ['Rührei\n3 Eier (Größe M): 230 kcal, 20 g E, 1 g KH, 16 g F\n10 g Butter: 75 kcal, 0 g E, 0 g KH, 8 g F\nGesamt: 305 kcal | 20 g E | 1 g KH | 24 g F', 'Rührei', { kcal: 305, protein: 20, carbs: 1, fat: 24 }],
    ['| Zutat | Menge | Kalorien | Protein | Kohlenhydrate | Fett |\n|---|---|---|---|---|---|\n| Reis | 200 g | 260 kcal | 5 g | 56 g | 1 g |\n| Huhn | 150 g | 165 kcal | 31 g | 0 g | 4 g |', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['| Mahlzeit | Kalorien (kcal) | Eiweiß (g) | Kohlenhydrate (g) | Fett (g) |\n|---|---|---|---|---|\n| Frühstück | 450 | 30 | 50 | 12 |\n| Mittag | 700 | 45 | 80 | 20 |\n| **Tagessumme** | **1.150** | **75** | **130** | **32** |', '', { kcal: 1150, protein: 75, carbs: 130, fat: 32 }],
    ['| Zutat | Kalorien | Eiweiß |\n|---|---|---|\n| Reis | 260 | 5 |\n| Huhn | 165 | 31 |\n| Nährwerte gesamt | 425 | 36 |', '', { kcal: 425, protein: 36 }],
    ['Nährwerte pro Portion:\nKalorien: 425 kcal\nEiweiß: 36 g\n\nNährwerte gesamt (2 Portionen):\nKalorien: 850 kcal\nEiweiß: 72 g', '', { kcal: 425, protein: 36 }],
    ['Zubereitung: 30 Minuten\nReis: 260 kcal\nLachs: 310 kcal\nZusammen: 570 kcal, 35 g Eiweiß, 56 g Kohlenhydrate, 18 g Fett', '', { kcal: 570, protein: 35, carbs: 56, fat: 18 }],
    ['Reis: 260 kcal\n+ Lachs: 310 kcal\n= 570 kcal', '', { kcal: 570 }],
    ['Reis: 260 kcal\nLachs: 310 kcal\nGesamtkalorien: 570 kcal\nEiweiß: 35 g', '', { kcal: 570, protein: 35 }],
    ['Reis: 260 kcal\nLachs: 310 kcal\nGesamtsumme: 570 kcal', '', { kcal: 570 }],
    ['Smoothie\n1 Banane (107 kcal)\n200 ml Milch (128 kcal)\n30 g Haferflocken (111 kcal)\nGesamt: 346 kcal', 'Smoothie', { kcal: 346 }],
    ['Smoothie\n1 Banane (107 kcal)\n200 ml Milch (128 kcal)\n30 g Haferflocken (111 kcal)', 'Smoothie', { kcal: 346 }],
    ['Mein Essen heute:\nDöner 850 kcal\nCola 140 kcal', 'Mein Essen heute', { kcal: 990 }],
    ['Big Mac: 503 kcal, 26 g Eiweiß, 41 g KH, 25 g Fett\nPommes: 330 kcal, 4 g Eiweiß, 41 g KH, 16 g Fett', '', { kcal: 833, protein: 30, carbs: 82, fat: 41 }],
    ['Quark mit Beeren\nBrennwert: 210 kcal\nFett: 1 g\nKohlenhydrate: 18 g\ndavon Zucker: 16 g\nEiweiß: 30 g\nGesamtzucker: 16 g', 'Quark mit Beeren', { kcal: 210, fat: 1, carbs: 18, protein: 30 }],
    ['Gericht: Curry\nEnergie: 620 kcal\nProtein: 38 g\nGesamt-Kohlenhydrate: 60 g\nFett: 22 g', 'Curry', { kcal: 620, protein: 38, carbs: 60, fat: 22 }],
    ['Skyr mit Müsli\n420 kcal\nKH 48 g\nE 32 g\nF 9 g', 'Skyr mit Müsli', { kcal: 420, carbs: 48, protein: 32, fat: 9 }],
    ['Steak 300 g\nP 62 g\nF 30 g\nK 0 g\nkcal 520', 'Steak 300 g', { protein: 62, fat: 30, carbs: 0, kcal: 520 }],
    ['Hier ist die Schätzung für dein Frühstück:\n\n- 2 Scheiben Vollkornbrot: 220 kcal | 8 g Eiweiß | 40 g KH | 3 g Fett\n- 2 Eier: 155 kcal | 13 g Eiweiß | 1 g KH | 11 g Fett\n- 20 g Butter: 150 kcal | 0 g Eiweiß | 0 g KH | 16 g Fett\n\n**Gesamt: ca. 525 kcal | 21 g Eiweiß | 41 g KH | 30 g Fett**\n\nWenn du mehr Eiweiß willst, nimm Magerquark dazu (100 g haben 67 kcal).', 'Hier ist die Schätzung für dein Frühstück', { kcal: 525, protein: 21, carbs: 41, fat: 30 }],
    ['Protein-Pancakes\nKalorien: 410 kcal\nKohlenhydrate: 45 g\nEiweiß: 35 g\nFett: 9 g\nBallaststoffe: 5 g\nZutaten: 50 g Haferflocken, 2 Eier, 30 g Whey', 'Protein-Pancakes', { kcal: 410, carbs: 45, protein: 35, fat: 9, fiber: 5 }],
    ['Spaghetti Bolognese (1 Portion)\nkcal: 680\nProtein: 35 g\nKH: 78 g\nFett: 24 g', 'Spaghetti Bolognese (1 Portion)', { kcal: 680, protein: 35, carbs: 78, fat: 24 }],
    ['Zutaten:\n100 g Reis (trocken): 350 kcal\n150 g Lachs: 310 kcal\n1 EL Olivenöl: 120 kcal\nZubereitung:\nReis 12 Minuten kochen, Lachs bei 180 Grad 15 Minuten backen.', '', { kcal: 780 }],
    ['Snickers 50 g: 245 kcal, 4 g Eiweiß, 30 g Kohlenhydrate, 12 g Fett, 1 g Ballaststoffe', 'Snickers 50 g', { kcal: 245, protein: 4, carbs: 30, fat: 12, fiber: 1 }],
    ['Gemüsecurry mit Tofu\nInsgesamt:\n- 520 kcal\n- 28 g Eiweiß\n- 48 g Kohlenhydrate\n- 22 g Fett', 'Gemüsecurry mit Tofu', { kcal: 520, protein: 28, carbs: 48, fat: 22 }],
    ['Wrap\nTortilla: 180 kcal, 5 g E, 30 g KH, 4 g F\nHähnchen (120 g): 132 kcal, 27 g E, 0 g KH, 2 g F\nSoße: 90 kcal, 0 g E, 3 g KH, 9 g F\nGesamt: 402 kcal', 'Wrap', { kcal: 402, carbs: 33, protein: 32, fat: 15 }],
    ['Frühstück 450 kcal, 30 g Eiweiß\nMittag 700 kcal, 45 g Eiweiß\nAbend 600 kcal, 50 g Eiweiß\nGesamt 1.750 kcal, 125 g Eiweiß\nDein Tagesziel: 2.600 kcal', '', { kcal: 1750, protein: 125 }],
    ['Mittagessen\nKalorien: 720 kcal (28 % vom Tagesbedarf)\nEiweiß: 40 g (24 %)\nKohlenhydrate: 80 g\nFett: 25 g', 'Mittagessen', { kcal: 720, protein: 40, carbs: 80, fat: 25 }],
    ['Kartoffelsalat | 300 g | 410 kcal | 7 g Eiweiß | 45 g Kohlenhydrate | 22 g Fett', 'Kartoffelsalat 300 g', { kcal: 410, protein: 7, carbs: 45, fat: 22 }],
    ['Zutat;Menge;kcal;Eiweiß;Kohlenhydrate;Fett;Ballaststoffe\nLinsen;80 g;270;19;40;1;9\nMöhre;100 g;41;1;7;0,2;2,8\nSumme;;311;20;47;1,2;11,8', '', { kcal: 311, protein: 20, carbs: 47, fat: 1.2, fiber: 11.8 }],
    ['1. Haferflocken 80 g – 298 kcal\n2. Milch 200 ml – 128 kcal\n3. Banane – 107 kcal\nGesamt – 533 kcal, 20 g Eiweiß', '', { kcal: 533, protein: 20 }],
    ['Burrito Bowl 750 kcal\nEiweiß 42 g\nKohlenhydrate 80 g\nFett 26 g\nExtra Käse 80 kcal', 'Burrito Bowl', { kcal: 750, protein: 42, carbs: 80, fat: 26 }],
    ['Pizza: 900 kcal oder 1.000 kcal mit extra Käse\nEiweiß 35 g', 'Pizza', { kcal: 900, protein: 35 }],
    ['1250, 110, 45, 55, 8', '', { kcal: 1250, carbs: 110, protein: 45, fat: 55, fiber: 8 }],
    ['Weihnachtsessen\nKalorien: 1250\nKohlenhydrate: 110\nEiweiß: 45\nFett: 55\nBallaststoffe: 8', 'Weihnachtsessen', { kcal: 1250, carbs: 110, protein: 45, fat: 55, fiber: 8 }],
    ['Eiweißshake: 230 kcal, 40 g Eiweiß\nFettarme Milch: 95 kcal, 7 g Eiweiß\nGesamteiweiß: 47 g', '', { kcal: 325, protein: 47 }],
    ['Burrito Bowl 750 kcal\nEiweiß 42 g\nKohlenhydrate 80 g\nExtra Käse 80 kcal', 'Burrito Bowl', { kcal: 750, protein: 42, carbs: 80 }],
    ['Döner: 850 kcal\n35 g Eiweiß, 80 g KH, 40 g Fett\nCola: 140 kcal\n0 g Eiweiß, 35 g KH, 0 g Fett', '', { protein: 35, carbs: 115, fat: 40, kcal: 990 }],
    ['Reis: 260 kcal\nHuhn: 165 kcal\nEiweiß gesamt: 36 g', '', { kcal: 425, protein: 36 }],
    ['Klar! Hier die Aufschlüsselung:\n1. Reis (200 g, gekocht)\n- Kalorien: 260 kcal\n- Eiweiß: 5 g\n- Kohlenhydrate: 56 g\n- Fett: 1 g\n2. Hähnchenbrust (150 g)\n- Kalorien: 165 kcal\n- Eiweiß: 31 g\n- Kohlenhydrate: 0 g\n- Fett: 4 g\nGesamt\n- Kalorien: 425 kcal\n- Eiweiß: 36 g\n- Kohlenhydrate: 56 g\n- Fett: 5 g', 'Klar! Hier die Aufschlüsselung', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Bowl\n\n**Reis (200 g)**\nKalorien: 260 kcal\nEiweiß: 5 g\n\n**Hähnchen (150 g)**\nKalorien: 165 kcal\nEiweiß: 31 g\n\n**Gesamtwerte:**\nKalorien: 425 kcal\nEiweiß: 36 g', 'Bowl', { kcal: 425, protein: 36 }],
    ['Reis (200 g):\n260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\nHähnchen (150 g):\n165 kcal, 31 g Eiweiß, 0 g KH, 4 g Fett\nGesamt:\n425 kcal, 36 g Eiweiß, 56 g KH, 5 g Fett', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Reis (200 g):\n260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\nHähnchen (150 g):\n165 kcal, 31 g Eiweiß, 0 g KH, 4 g Fett', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Haferflocken 80 g: 293 kcal\nFage Total 0 % (200 g): 108 kcal\nGesamt: 401 kcal', '', { kcal: 401 }],
    ['Toast: 160 kcal\nExtra Schinken (50 g): 60 kcal\nDazu 1 Scheibe Brot: 110 kcal', '', { kcal: 330 }],
    ['Omelett: 610 kcal\nP: ~46g | KH: ~48g | F: ~36g', 'Omelett', { kcal: 610, protein: 46, carbs: 48, fat: 36 }],
    ['Reis: 260 kcal\nHuhn: 165 kcal\n\nMakros: 36 g Eiweiß, 56 g Kohlenhydrate, 5 g Fett', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Reis mit Huhn\nKalorien: 260 + 165 + 90 = 515 kcal\nEiweiß: 5 g + 31 g = 36 g', 'Reis mit Huhn', { kcal: 515, protein: 36 }],
    ['Reis: 485 kcal\nHuhn: 365 kcal\nGesamtaufnahme: 850 kcal', '', { kcal: 850 }],
    ['Hähnchen-Bowl\nNährwerte:\nKalorien: 650 kcal\nEiweiß: 45 g\nTipp: Mit Joghurt wird es cremiger.', 'Hähnchen-Bowl', { kcal: 650, protein: 45 }],
    ['Protein Riegel Schoko\nKalorien: 200 kcal\nEiweiß: 20 g\nZutaten: Milcheiweiß, Süßungsmittel', 'Protein Riegel Schoko', { kcal: 200, protein: 20 }],
    ['Frühstück\nHaferflocken mit Milch\nKalorien: 420 kcal\nEiweiß: 18 g\nMittagessen\nNudeln mit Thunfisch\nKalorien: 680 kcal\nEiweiß: 42 g', 'Frühstück', { protein: 60, kcal: 1100 }],
    ['Chicken Bowl\nKalorien: ca. 620 kcal\nProtein: ca. 45 g\n\nAufschlüsselung:\n- Reis (150 g): 195 kcal\n- Hähnchen (150 g): 165 kcal\n- Soße: 230 kcal', 'Chicken Bowl', { kcal: 620, protein: 45 }],
    ['Kalorien: 1 050 kcal\nEiweiß: 42 g', '', { kcal: 1050, protein: 42 }],
    ['Nährwerte pro Portion\nkcal 685\nEiweiß 38g\nKohlenhydr. 55g', '', { kcal: 685, protein: 38, carbs: 55 }],
    ['Hier ist eine grobe Schätzung für deine Mahlzeit:\n\n**Zutaten:**\n- 200 g Hähnchenbrust: ~220 kcal, 46 g Protein, 0 g KH, 2,5 g Fett\n- 150 g Reis (gekocht): ~195 kcal, 4 g Protein, 42 g KH, 0,5 g Fett\n- 100 g Brokkoli: ~34 kcal, 3 g Protein, 4 g KH, 0,4 g Fett\n- 1 EL Olivenöl: ~120 kcal, 0 g Protein, 0 g KH, 14 g Fett\n\n**Gesamt (ungefähr):**\n- **Kalorien:** ~570 kcal\n- **Protein:** ~53 g\n- **Kohlenhydrate:** ~46 g\n- **Fett:** ~17 g\n\nSoll ich dir auch die Mikronährstoffe ausrechnen?', 'Hier ist eine grobe Schätzung für deine Mahlzeit', { kcal: 570, protein: 53, carbs: 46, fat: 17 }],
    ['Auf dem Foto sehe ich:\n\n1. Lachsfilet (ca. 150 g) – 310 kcal\n2. Kartoffeln (ca. 200 g) – 150 kcal\n3. Spargel (ca. 150 g) – 30 kcal\n4. Sauce Hollandaise (ca. 50 g) – 230 kcal\n\nGesamt: ca. 720 kcal\nProtein: ca. 38 g\nKohlenhydrate: ca. 38 g\nFett: ca. 46 g', 'Auf dem Foto sehe ich', { kcal: 720, protein: 38, carbs: 38, fat: 46 }],
    ['| Lebensmittel | Menge | Kalorien | Eiweiß | Kohlenhydrate | Fett |\n|:--|--:|--:|--:|--:|--:|\n| Lachsfilet | 150 g | 310 kcal | 30 g | 0 g | 21 g |\n| Kartoffeln | 200 g | 150 kcal | 4 g | 32 g | 0 g |\n| Hollandaise | 50 g | 230 kcal | 1 g | 1 g | 25 g |\n| **Summe** | **400 g** | **690 kcal** | **35 g** | **33 g** | **46 g** |\n\n👉 Das passt gut in dein Tagesziel von 2.600 kcal.', '', { kcal: 690, protein: 35, carbs: 33, fat: 46 }],
    ['Lebensmittel\tMenge\tKalorien\tEiweiß\tKohlenhydrate\tFett\nLachsfilet\t150 g\t310 kcal\t30 g\t0 g\t21 g\nKartoffeln\t200 g\t150 kcal\t4 g\t32 g\t0 g\nSumme\t350 g\t460 kcal\t34 g\t32 g\t21 g', '', { kcal: 460, protein: 34, carbs: 32, fat: 21 }],
    ['Overnight Oats\n\nHaferflocken (60 g): 223 kcal | 8 g Eiweiß | 35 g KH | 4 g Fett\nMilch 1,5 % (150 ml): 71 kcal | 5 g Eiweiß | 7 g KH | 2 g Fett\nWhey (30 g): 116 kcal | 23 g Eiweiß | 2 g KH | 2 g Fett\nBeeren (80 g): 38 kcal | 1 g Eiweiß | 7 g KH | 0 g Fett\n\n➡️ Gesamt: 448 kcal | 37 g Eiweiß | 51 g KH | 8 g Fett', 'Overnight Oats', { kcal: 448, protein: 37, carbs: 51, fat: 8 }],
    ['Overnight Oats\n\n- Haferflocken (60 g): 223 kcal\n- Milch 1,5 % (150 ml): 71 kcal\n- Whey (30 g): 116 kcal\n\n**≈ 410 kcal, 36 g Eiweiß, 44 g Kohlenhydrate, 8 g Fett**', 'Overnight Oats', { kcal: 410, protein: 36, carbs: 44, fat: 8 }],
    ['Nährwerte pro Portion:\nKalorien: 520 kcal\nKohlenhydrate: 55 g\nEiweiß: 32 g\nFett: 18 g\n\nZutaten für 4 Portionen:\n500 g Hackfleisch\n400 g Nudeln\n1 Dose Tomaten', '', { kcal: 520, carbs: 55, protein: 32, fat: 18 }],
    ['Lasagne Bolognese\nFür 4 Personen\nZubereitung: 45 Min.\n500 g Hackfleisch\n250 g Lasagneplatten\n400 ml Milch\nNährwerte pro Portion\nkcal 685\nEiweiß 38g\nFett 34g\nKohlenhydr. 55g', 'Lasagne Bolognese', { kcal: 685, protein: 38, fat: 34, carbs: 55 }],
    ['kcal\n685\nEiweiß\n38 g\nFett\n34 g\nKohlenhydrate\n55 g', '', { kcal: 685, protein: 38, fat: 34, carbs: 55 }],
    ['Durchschnittliche Nährwerte pro 100 g:\nEnergie 1.552 kJ / 368 kcal\nFett 7,0 g\n- davon gesättigte Fettsäuren 1,3 g\nKohlenhydrate 58,7 g\n- davon Zucker 0,7 g\nBallaststoffe 10 g\nEiweiß 13,5 g\nSalz 0,02 g', 'Durchschnittliche Nährwerte pro 100 g', { kcal: 368, fat: 7, carbs: 58.7, fiber: 10, protein: 13.5 }],
    ['Nährwertangaben 100 g 1 Portion (30 g)\nBrennwert 1634 kJ (386 kcal) 490 kJ (116 kcal)\nFett 6,1 g 1,8 g\nKohlenhydrate 7,0 g 2,1 g\nEiweiß 76 g 22,8 g', '', { kcal: 116, fat: 1.8, carbs: 2.1, protein: 22.8 }],
    ['Whey Vanille Nährwerte je 100 g: Brennwert 1634 kJ/386 kcal; Fett 6,1 g, davon gesättigte Fettsäuren 3,5 g; Kohlenhydrate 7,0 g, davon Zucker 5,1 g; Eiweiß 76 g; Salz 0,5 g', 'Whey Vanille Nährwerte je 100 g', { kcal: 386, fat: 6.1, carbs: 7, protein: 76 }],
    ['**Protein-Pancakes** 🥞\n\n- 2 Eier → 156 kcal, 13 g P, 1 g KH, 11 g F\n- 1 Banane → 105 kcal, 1 g P, 27 g KH, 0 g F\n- 30 g Whey → 116 kcal, 23 g P, 2 g KH, 2 g F\n\n**Total → 377 kcal, 37 g P, 30 g KH, 13 g F**', 'Protein-Pancakes 🥞', { kcal: 377, protein: 37, carbs: 30, fat: 13 }],
    ['Frühstück: 450 kcal, 30 g Eiweiß\nMittagessen: 700 kcal, 45 g Eiweiß\nAbendessen: 600 kcal, 50 g Eiweiß\nSnacks: 250 kcal, 15 g Eiweiß\nInsgesamt: 2.000 kcal, 140 g Eiweiß', '', { kcal: 2000, protein: 140 }],
    ['Chicken Bowl\nKalorien: ca. 620 kcal\nProtein: ca. 45 g\nKohlenhydrate: ca. 65 g\nFett: ca. 18 g\nBallaststoffe: ca. 9 g\n\nAufschlüsselung:\n- Reis (150 g): 195 kcal\n- Hähnchen (150 g): 165 kcal\n- Avocado (70 g): 112 kcal\n- Mais, Bohnen: 100 kcal\n- Dressing: 48 kcal', 'Chicken Bowl', { kcal: 620, protein: 45, carbs: 65, fat: 18, fiber: 9 }],
    ['Geschätzt:\n~850 kcal\n~40 g Protein\n~90 g Carbs\n~35 g Fett', 'Geschätzt', { kcal: 850, protein: 40, carbs: 90, fat: 35 }],
    ['Pizza Salami (ganze, ca. 400 g):\n🔥 Kalorien: 1.050 kcal\n🥩 Eiweiß: 42 g\n🍞 Kohlenhydrate: 118 g\n🧈 Fett: 44 g', 'Pizza Salami (ganze, ca. 400 g)', { kcal: 1050, protein: 42, carbs: 118, fat: 44 }],
    ['Rote-Linsen-Curry (1 Portion)\nEnergie: 480 kcal | Eiweiß: 22 g | Kohlenhydrate: 58 g | Fett: 16 g | Ballaststoffe: 14 g\n\nTipp: Mit Naan (ca. 250 kcal) wird es sättigender.', 'Rote-Linsen-Curry (1 Portion)', { kcal: 480, protein: 22, carbs: 58, fat: 16, fiber: 14 }],
    ['Reis 200g 260kcal\nHähnchen 150g 165kcal\nÖl 10g 90kcal', '', { kcal: 515 }],
    ['Reis 200g = 260 kcal\nHähnchen 150g = 165 kcal\nGesamt = 425 kcal', '', { kcal: 425 }],
    ['Kalorien: 260 + 165 + 90 = 515 kcal\nEiweiß: 5 + 31 = 36 g\nKohlenhydrate: 56 g\nFett: 15 g', '', { kcal: 515, protein: 36, carbs: 56, fat: 15 }],
    ['Hähnchen-Wrap\nTortilla (1 Stück, 60 g): 180 kcal, 5 g Eiweiß, 30 g Kohlenhydrate, 4 g Fett\nHähnchen (100 g): 110 kcal, 23 g Eiweiß, 0 g Kohlenhydrate, 1 g Fett\nSalat, Tomate, Gurke: 20 kcal, 1 g Eiweiß, 4 g Kohlenhydrate, 0 g Fett\nJoghurtsoße (30 g): 30 kcal, 1 g Eiweiß, 2 g Kohlenhydrate, 2 g Fett\n\nDas ergibt insgesamt ca. 340 kcal, 30 g Eiweiß, 36 g Kohlenhydrate und 7 g Fett.', 'Hähnchen-Wrap', { kcal: 340, protein: 30, carbs: 36, fat: 7 }],
    ['Dein Abendessen hat insgesamt etwa 780 kcal:\n- Steak (250 g): 480 kcal\n- Pommes (120 g): 300 kcal\n\nMakros: 55 g Eiweiß, 40 g Kohlenhydrate, 42 g Fett', 'Dein Abendessen hat insgesamt etwa 780 kcal', { kcal: 780, protein: 55, carbs: 40, fat: 42 }],
    ['Klar! Hier die Aufschlüsselung:\n\n1. Reis (200 g, gekocht)\n   - Kalorien: 260 kcal\n   - Eiweiß: 5 g\n   - Kohlenhydrate: 56 g\n   - Fett: 1 g\n\n2. Hähnchenbrust (150 g)\n   - Kalorien: 165 kcal\n   - Eiweiß: 31 g\n   - Kohlenhydrate: 0 g\n   - Fett: 4 g\n\nGesamt\n   - Kalorien: 425 kcal\n   - Eiweiß: 36 g\n   - Kohlenhydrate: 56 g\n   - Fett: 5 g', 'Klar! Hier die Aufschlüsselung', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['**Reis (200 g)**\nKalorien: 260 kcal\nEiweiß: 5 g\n\n**Hähnchen (150 g)**\nKalorien: 165 kcal\nEiweiß: 31 g\n\n**Gesamtwerte:**\nKalorien: 425 kcal\nEiweiß: 36 g', '', { kcal: 425, protein: 36 }],
    ['**Reis (200 g)**\nKalorien: 260 kcal, Eiweiß: 5 g, Fett: 1 g\n\n**Hähnchen (150 g)**\nKalorien: 165 kcal, Eiweiß: 31 g, Fett: 4 g\n\n**Gesamt: Kalorien: 425 kcal, Eiweiß: 36 g, Fett: 5 g**', '', { kcal: 425, protein: 36, fat: 5 }],
    ['Reis (200 g):\n260 kcal, 5 g Eiweiß, 56 g Kohlenhydrate, 1 g Fett\n\nHähnchen (150 g):\n165 kcal, 31 g Eiweiß, 0 g Kohlenhydrate, 4 g Fett\n\nGesamt:\n425 kcal, 36 g Eiweiß, 56 g Kohlenhydrate, 5 g Fett', '', { kcal: 425, protein: 36, carbs: 56, fat: 5 }],
    ['Skyr-Bowl\n- Fage Total 0 % (200 g): 108 kcal, 20 g Eiweiß\n- Haferflocken (50 g): 186 kcal, 7 g Eiweiß\n- Banane (120 g): 107 kcal, 1 g Eiweiß\nGesamt: 401 kcal, 28 g Eiweiß', 'Skyr-Bowl', { kcal: 401, protein: 28 }],
    ['Dein Frühstück:\n- 2 Brötchen (à 60 g): 320 kcal\n- Butter (20 g): 150 kcal\n- Käse (40 g): 140 kcal\n- Kaffee mit Milch: 30 kcal\n\nInsgesamt kommst du auf etwa **640 kcal**, davon ca. 22 g Eiweiß, 65 g Kohlenhydrate und 30 g Fett.', 'Dein Frühstück', { kcal: 640, protein: 22, carbs: 65, fat: 30 }],
    ['Dein Frühstück:\n- 2 Brötchen: 320 kcal\n- Butter: 150 kcal\n\nDu kommst damit insgesamt auf etwa 470 kcal.', 'Dein Frühstück', { kcal: 470 }],
    ['Das sind zusammen etwa 900 kcal:\nBurger ca. 500 kcal\nPommes ca. 400 kcal', 'Das sind zusammen etwa 900 kcal', { kcal: 900 }],
    ['Kalorien: ca. 850 kcal (Reis 260, Hähnchen 330, Soße 260)\nEiweiß: ca. 60 g\nFett: ca. 30 g\nKohlenhydrate: ca. 80 g', '', { kcal: 850, protein: 60, fat: 30, carbs: 80 }],
    ['Nährwertangaben pro Portion (ca. 400 g)\n\nKalorien\t612 kcal\nFett\t21,4 g\n– davon gesättigt\t8,2 g\nKohlenhydrate\t68,9 g\n– davon Zucker\t9,1 g\nEiweiß\t33,7 g\nBallaststoffe\t7,5 g', 'Nährwertangaben pro Portion (ca. 400 g)', { kcal: 612, fat: 21.4, carbs: 68.9, protein: 33.7, fiber: 7.5 }],
    ['Nährwerte\tpro Portion\tpro 100 g\nEnergie (kcal)\t612 kcal\t153 kcal\nFett\t21,4 g\t5,4 g\nKohlenhydrate\t68,9 g\t17,2 g\nEiweiß\t33,7 g\t8,4 g', '', { kcal: 612, fat: 21.4, carbs: 68.9, protein: 33.7 }],
    ['pro 100 g\tpro Portion (400 g)\nKalorien\t153 kcal\t612 kcal\nEiweiß\t8,4 g\t33,7 g', '', { kcal: 612, protein: 33.7 }],
    ['Spaghetti Carbonara\nPortionen: 2\nNährwerte (pro Portion)\nKalorien: 780kcal | Kohlenhydrate: 82g | Protein: 31g | Fett: 35g | gesättigte Fettsäuren: 14g | Cholesterin: 280mg | Natrium: 820mg | Kalium: 410mg | Ballaststoffe: 4g | Zucker: 3g | Vitamin A: 640IU | Calcium: 260mg | Eisen: 3mg', 'Spaghetti Carbonara', { kcal: 780, carbs: 82, protein: 31, fat: 35, fiber: 4 }],
    ['Gesamt für das ganze Rezept (4 Portionen):\nKalorien: 2.400 kcal\nEiweiß: 160 g\nKohlenhydrate: 220 g\nFett: 90 g\n\nPro Portion:\nKalorien: 600 kcal\nEiweiß: 40 g\nKohlenhydrate: 55 g\nFett: 22,5 g', 'Gesamt für das ganze Rezept (4 Portionen)', { kcal: 2400, protein: 160, carbs: 220, fat: 90 }],
    ['Protein Shake:\n- 1 scoop whey (30g): 120 kcal, 24g protein, 3g carbs, 1.5g fat\n- 300ml milk (1.5%): 141 kcal, 10g protein, 14.5g carbs, 4.5g fat\n- 1 banana (120g): 107 kcal, 1.3g protein, 27g carbs, 0.4g fat\n\nTotal: 368 kcal, 35.3g protein, 44.5g carbs, 6.4g fat', 'Protein Shake', { kcal: 368, protein: 35.3, carbs: 44.5, fat: 6.4 }],
    ['Kalorien: 1 050 kcal\nEiweiß: 42 g', '', { kcal: 1050, protein: 42 }],
    ['Omelett:\n• 3 Eier: 234 kcal\n• 30 g Käse: 110 kcal\n• 1 TL Butter: 37 kcal\n• Extra Schinken (50 g): 60 kcal\n• Dazu 1 Scheibe Brot: 110 kcal', 'Omelett', { kcal: 551 }],
    ['Reis: 260 kcal (56 g KH, 5 g EW, 1 g F)\nHähnchen: 165 kcal (0 g KH, 31 g EW, 4 g F)\nGesamt: 425 kcal (56 g KH, 36 g EW, 5 g F)', '', { kcal: 425, carbs: 56, protein: 36, fat: 5 }],
    ['Makros für dein Gericht (ca. 550 g):\nProtein: 48 g\nKohlenhydrate: 62 g\nFett: 19 g\nKalorien gesamt: ca. 615 kcal', 'Makros für dein Gericht (ca. 550 g)', { protein: 48, carbs: 62, fat: 19, kcal: 615 }],
    ['Abendessen – Schätzung\nLachs 180g → ~375 kcal\nKartoffelpüree 250g → ~270 kcal\nGemüse 150g → ~60 kcal\n——————\nGesamt → ~705 kcal\nP: ~46g | KH: ~48g | F: ~36g', 'Abendessen – Schätzung', { kcal: 705, protein: 46, carbs: 48, fat: 36 }],
    ['Das Gericht hat ungefähr:\n\nKalorien: 720\nProtein: 45g\nCarbs: 70g\nFett: 28g\n\n(Bei größerer Portion eher 850 kcal)', 'Das Gericht hat ungefähr', { kcal: 720, protein: 45, carbs: 70, fat: 28 }],
    ['Currywurst mit Pommes (Kantine): etwa 950 kcal, 28 g Eiweiß, 75 g Kohlenhydrate, 58 g Fett\nCurrywurst allein: etwa 550 kcal\nPommes allein: etwa 400 kcal', 'Currywurst mit Pommes (Kantine)', { kcal: 950, protein: 28, carbs: 75, fat: 58 }],
    ['Kalorienübersicht:\nHauptgericht: 650 kcal\nBeilage: 200 kcal\nGetränk: 0 kcal\nGesamtaufnahme: 850 kcal', 'Kalorienübersicht', { kcal: 850 }],
    ['Mahlzeit: Hähnchen-Curry mit Reis\nMenge: 450 g\nKalorien: 640 kcal\nEiweiß: 44 g\nKH: 72 g\nFett: 18 g', 'Mahlzeit: Hähnchen-Curry mit Reis', { kcal: 640, protein: 44, carbs: 72, fat: 18 }]
  ];
  test('Rezepte, Tabellen und Chat-Antworten werden richtig gelesen', () => {
    for (const [text, name, vals] of recipes) assert.deepEqual(parseNutriText(text), { name, vals }, text);
  });

  // Text, Kalorien, Eiweiß, Kohlenhydrate, Fett (null = nicht geprüft)
  const more = [
    ['Hähnchen mit Reis: 650 kcal\nEiweiß: 45 g (26 % vom Tagesziel)\nFett: 15 g', 650, 45, null, 15],
    ['Döner: 650 kcal (28 % vom Tagesbedarf), 30 g Eiweiß\nAyran: 120 kcal', 770, 30, null, null],
    ['Übrig gebliebene Pizza: 700 kcal\nCola: 140 kcal', 840, null, null, null],
    ['Tagesziel: 2.600 kcal\nMittagessen: 720 kcal, 40 g Eiweiß', 720, 40, null, null],
    ['Du hast heute noch 650 kcal übrig.\nHähnchen mit Reis: 480 kcal, 40 g Eiweiß', 480, 40, null, null],
    ['Mittagessen\nKalorien: 720 kcal (28 % vom Tagesbedarf)\nEiweiß: 40 g', 720, 40, null, null],
    ['Nudeln mit Tomatensoße und Käse 650 kcal\nSalat 80 kcal\nCola 140 kcal', 870, null, null, null],
    ['Hähnchen mit Reis und Brokkoli 660 kcal, 45 g Eiweiß\nBanane 110 kcal', 770, null, null, null],
    ['Vollkornbrot mit Käse und Gurke 320 kcal, 14 g Eiweiß\nSkyr 150 kcal, 25 g Eiweiß\nApfel 80 kcal', 550, 39, null, null],
    ['Pro 100 g: 175 kcal | E 10 g | KH 20 g | F 5,5 g\nPortion (400 g): 700 kcal | E 40 g | KH 80 g | F 22 g', 700, 40, 80, 22],
    ['Lasagne (400 g)\n100 g: 175 kcal, 10 g Eiweiß\nDeine Portion: 700 kcal, 40 g Eiweiß, 80 g KH, 22 g Fett', 700, 40, 80, 22],
    ['Pro 100 g: 175 kcal, 10 g Eiweiß\nFür 400 g: 700 kcal, 40 g Eiweiß', 700, 40, null, null],
    ['100 g: 175 kcal, 10 g Eiweiß\n1 Portion (400 g): 700 kcal, 40 g Eiweiß', 700, 40, null, null],
    ['pro 100 g: 175 kcal, 10 g Eiweiß\nganze Packung (400 g): 700 kcal, 40 g Eiweiß', 700, 40, null, null],
    ['Magerquark 250 g\n100 g = 67 kcal, 12 g Eiweiß\n250 g = 168 kcal, 30 g Eiweiß', 168, 30, null, null],
    ['650 kcal Döner\n360 kcal Pommes\n300 kcal Cola', 1310, null, null, null],
    ['ca. 650 kcal – Döner\nca. 360 kcal – Pommes', 1010, null, null, null],
    ['Hey! Hier meine Einschätzung für deinen Teller 😊\n\n🍝 **Pasta mit Hähnchen**\n\n• Kalorien: ~610 kcal\n• Eiweiß: ~38 g\n• Kohlenhydrate: ~70 g\n• Fett: ~18 g\n\nWenn du mehr Eiweiß willst, nimm 50 g Hähnchen mehr (+55 kcal).', 610, 38, 70, 18],
    ['Döner (ca. 750 kcal, 40 g Eiweiß) + Ayran (ca. 185 kcal, 17 g Eiweiß)\nGesamt: ca. 935 kcal, 57 g Eiweiß', 935, 57, null, null],
    ['Döner 850\nCola 140\nBaklava 150', 1140, null, null, null],
    ['Kalorien   530 kcal   27 %\nFett   20 g   29 %\nKohlenhydrate   55 g   21 %\nEiweiß   30 g   60 %', 530, 30, 55, 20],
    ['Nährwertangaben\nPortion: 125 g\nBrennwert: 250 kcal\nFett: 9 g\nKohlenhydrate: 30 g\nEiweiß: 12 g', 250, 12, 30, 9],
    ['**Nährwerte pro Portion (ca.):**\n\n| Kalorien | Eiweiß | Kohlenhydrate | Fett |\n|---|---|---|---|\n| 480 kcal | 25 g | 50 g | 20 g |', 480, 25, 50, 20],
    ['Rezept für 4 Personen\n\n600 g Hähnchen\n400 g Reis\n\nNährwerte pro Person: 720 kcal, 45 g Eiweiß, 80 g KH, 22 g Fett', 720, 45, 80, 22],
    ['720 kcal / 45 g Eiweiß / 80 g Kohlenhydrate / 22 g Fett', 720, 45, 80, 22],
    ['Sandwich\nkcal: 380\nProtein: 28\nCarbs: 40\nFat: 11', 380, 28, 40, 11],
    ['Calories: 380\nProtein: 28g\nCarbohydrates: 40g\nFat: 11g\nFiber: 6g', 380, 28, 40, 11],
    ['🥣 Frühstück: 410 kcal | 26 g E | 44 g KH | 12 g F\n🍛 Mittag: 600 kcal | 35 g E | 60 g KH | 25 g F', 1010, 61, 104, 37],
    ['Frühstück – 410 kcal (E 26 g, KH 44 g, F 12 g)\nMittag – 600 kcal (E 35 g, KH 60 g, F 25 g)', 1010, 61, 104, 37],
    ['2 Eier = 155 kcal\n2 Scheiben Brot = 220 kcal\n20 g Butter = 150 kcal\n1 Glas Saft = 130 kcal', 655, null, null, null],
    ['2 Eier: 155\n2 Scheiben Brot: 220\n20 g Butter: 150\n1 Glas Saft: 130\nGesamt: 655 kcal', 655, null, null, null],
    ['Kalorien: 540 kcal (inkl. Dressing 120 kcal)\nEiweiß: 42 g\nKohlenhydrate: 38 g\nFett: 24 g', 540, 42, 38, 24],
    ['Hier die Nährwerte deines Essens:\n\n1. Schnitzel (180 g): 430 kcal, 38 g Eiweiß, 20 g KH, 22 g Fett\n2. Pommes (150 g): 420 kcal, 5 g Eiweiß, 55 g KH, 16 g Fett\n3. Salat: 40 kcal, 8 g Eiweiß, 11 g KH, 0 g Fett\n\nDamit landest du bei etwa 890 kcal, 51 g Eiweiß, 86 g Kohlenhydraten und 38 g Fett.', 890, 51, 86, 38],
    ['Eiweißbrot mit Käse: 330 kcal, 24 g Eiweiß, 33 g Kohlenhydrate, 10 g Fett', 330, 24, 33, 10],
    ['Tagesübersicht\nKalorien: 1.880 / 2.600 kcal\nEiweiß: 140 / 170 g\nKohlenhydrate: 190 / 300 g\nFett: 60 / 70 g', 1880, 140, 190, 60],
    ['1 Portion (150 g) enthält:\n295 kcal\n21 g Eiweiß\n24 g Kohlenhydrate\n12 g Fett', 295, 21, 24, 12],
    ['Pro Stück: 295 kcal, 21 g Eiweiß, 24 g Kohlenhydrate, 12 g Fett\nPro 100 g: 197 kcal, 14 g Eiweiß, 16 g Kohlenhydrate, 8 g Fett', 295, 21, 24, 12],
    ['Pro 100 g: 197 kcal, 14 g Eiweiß, 16 g Kohlenhydrate, 8 g Fett\nPro Stück (150 g): 295 kcal, 21 g Eiweiß, 24 g Kohlenhydrate, 12 g Fett', 295, 21, 24, 12],
    ['Dein Burger hat ungefähr 760 Kalorien, 48 Gramm Eiweiß, 72 Gramm Kohlenhydrate und 29 Gramm Fett.', 760, 48, 72, 29],
    ['Kalorien: etwa 760\nEiweiß: etwa 48 Gramm\nKohlenhydrate: etwa 72 Gramm\nFett: etwa 29 Gramm', 760, 48, 72, 29],
    ['Reis mit Curry 640 Kalorien\nNaan 330 Kalorien\nMango Lassi 260 Kalorien', 1230, null, null, null],
    ['Joghurt: 150kcal\nGranola: 220kcal\nHonig: 60kcal\nBanane: 130kcal', 560, null, null, null],
    ['Reis (200 g) → 260 kcal, 5 g Protein\nHähnchen (150 g) → 165 kcal, 31 g Protein\n➡️ Summe: 425 kcal, 36 g Protein', 425, 36, null, null],
    ['+ Reis: 260 kcal, 5 g Protein\n+ Hähnchen: 165 kcal, 31 g Protein\n---\n425 kcal, 36 g Protein', 425, 36, null, null],
    ['Montag\nFrühstück 450 kcal, 30 g Eiweiß\nMittag 800 kcal, 55 g Eiweiß\nAbend 650 kcal, 50 g Eiweiß\nSnack 150 kcal, 15 g Eiweiß', 2050, 150, null, null],
    ['Apfel (ca. 170 g)\nKalorien: 88 kcal\nKohlenhydrate: 22 g\nEiweiß: <1 g\nFett: 0 g', 88, 1, 22, 0],
    ['Chili con Carne - 640kcal', 640, null, null, null],
    ['Chili con Carne (2 Kellen, ohne Reis), 640 kcal, 45g EW', 640, 45, null, null],
    ['Energie: 2.163 kJ (517 kcal)\nFett: 23 g\n– davon gesättigte Fettsäuren: 9,8 g\nKohlenhydrate: 46 g\n– davon Zucker: 7 g\nBallaststoffe: 4 g\nEiweiß: 30 g\nSalz: 2,1 g', 517, 30, 46, 23],
    ['Porridge\nPer serving: 300 kcal, 9 g protein, 45 g carbs, 8 g fat\nPer 100 g: 120 kcal, 3.6 g protein, 18 g carbs, 3.2 g fat', 300, 9, 45, 8],
    ['Porridge\nPer 100 g: 120 kcal, 3.6 g protein, 18 g carbs, 3.2 g fat\nPer serving (250 g): 300 kcal, 9 g protein, 45 g carbs, 8 g fat', 300, 9, 45, 8],
    ['Einkauf für heute:\n- Skyr 400 g, 252 kcal\n- Banane 120 g, 107 kcal\n- Haferflocken 100 g, 372 kcal\n- Mandeln 40 g, 247 kcal', 978, null, null, null],
    ['Du kannst eintragen: 400 kcal, 40 g KH, 30 g Eiweiß, 12 g Fett, 5 g Ballaststoffe', 400, 30, 40, 12],
    ['Döner: 750 kcal\n\nCola: 210 kcal\nPommes: 540 kcal', 1500, null, null, null],
    ['Hähnchen mit Reis: 480 kcal, 40 g Eiweiß\n\nBanane: 110 kcal, 1 g Eiweiß\nProteinshake: 370 kcal, 7 g Eiweiß', 960, 48, null, null],
    ['Pizza: 500 kcal\nEis: 300 kcal\nCola: 200 kcal', 1000, null, null, null],
    ['Pizza: 500 kcal, 20 g Eiweiß\nEis: 300 kcal\nCola: 200 kcal', 1000, null, null, null],
    ['- Müsli 310 kcal\n- Milch 130 kcal\n- Banane 180 kcal', 620, null, null, null],
    ['Frühstück: 610 kcal, 32 g Eiweiß\n\nMittagessen: 300 kcal, 20 g Eiweiß\n\nSnack: 300 kcal, 10 g Eiweiß', 1210, 62, null, null],
    ['Frühstück: 450 kcal\n  - Haferflocken: 300 kcal\n  - Milch: 150 kcal\nMittag: 850 kcal\n  - Reis: 350 kcal\n  - Hähnchen: 500 kcal', 1300, null, null, null],
    ['**Frühstück – ca. 450 kcal, 25 g Eiweiß**\n- Haferflocken: 300 kcal\n- Milch: 150 kcal\n\n**Mittagessen – ca. 850 kcal, 40 g Eiweiß**\n- Reis: 350 kcal\n- Hähnchen: 500 kcal', 1300, 65, null, null],
    ['**Frühstück** (ca. 450 kcal, 25 g Eiweiß)\n- Haferflocken: 300 kcal\n- Milch: 150 kcal\n\n**Mittagessen** (ca. 850 kcal, 40 g Eiweiß)\n- Reis: 350 kcal\n- Hähnchen: 500 kcal\n\n**Gesamt: ca. 1.300 kcal, 65 g Eiweiß**', 1300, 65, null, null],
    ['Skyr-Bowl\n520 kcal | 35 g Eiweiß | 60 g Kohlenhydrate | 14 g Fett\n\nZutaten:\n250 g Skyr\n50 g Müsli\n1 Banane', 520, 35, 60, 14],
    ['Für 2 Portionen\nPro Portion: 520 kcal, 35 g E, 60 g KH, 14 g F\n400 g Nudeln\n300 g Hackfleisch', 520, 35, 60, 14],
    ['Lasagne\nNährwerte pro Portion\nkcal 612\nEiweiß 41 g\nKohlenhydrate 58 g\nFett 22 g', 612, 41, 58, 22],
    ['Zubereitung: 30 Min.\nPortionen: 4\nKalorien: 485 kcal\nFett: 18 g\nKohlenhydrate: 45 g\nEiweiß: 32 g', 485, 32, 45, 18],
    ['Der Burger mit Pommes hat schätzungsweise 750–850 kcal, 40–50 g Eiweiß, 80–90 g Kohlenhydrate und 25–35 g Fett.', 800, 45, 85, 30],
    ['Kalorien: ca. 750-850 kcal\nEiweiß: ca. 40-50 g\nKohlenhydrate: ca. 80-90 g\nFett: ca. 25-35 g', 800, 45, 85, 30],
    ['Kalorien: 750 bis 850 kcal\nProtein: 40 bis 50 g\nKohlenhydrate: 80 bis 90 g\nFett: 25 bis 35 g', 800, 45, 85, 30],
    ['Kalorien (kcal): 750–850\nEiweiß (g): 40–50\nKohlenhydrate (g): 80–90\nFett (g): 25–35', 800, 45, 85, 30],
    ['| Nährwert | Menge |\n|---|---|\n| Kalorien | 750–850 kcal |\n| Eiweiß | 40–50 g |\n| Kohlenhydrate | 80–90 g |\n| Fett | 25–35 g |', 800, 45, 85, 30],
    ['Reis (150–200 g): 225 kcal, 5 g Eiweiß\nLachs (150 g): 310 kcal, 30 g Eiweiß\nGemüse: 140 kcal, 1 g Eiweiß', 675, 36, null, null],
    ['| Lebensmittel | Menge | kcal | Eiweiß | KH | Fett |\n|---|---|---|---|---|---|\n| Döner | 1 | 750 | 38 | 70 | 34 |\n| Ayran | 250 ml | 180 | 17 | 25 | 0 |', 930, 55, 95, 34],
    ['| Lebensmittel | Menge | kcal | Eiweiß | KH | Fett |\n|---|---|---|---|---|---|\n| Döner | 1 | 750 | 38 | 70 | 34 |\n| Ayran | 250 ml | 180 | 17 | 25 | 0 |\n| **Gesamt** | | **930** | **55** | **95** | **34** |', 930, 55, 95, 34],
    ['Omelett mit Käse und Brot:\n\n* 3 Eier (L): 260 kcal, 21 g Protein, 2 g KH, 19 g Fett\n* 40 g Käse: 140 kcal, 10 g Protein, 0 g KH, 6 g Fett\n* 2 Scheiben Brot: 240 kcal, 14 g Protein, 48 g KH, 0 g Fett\n\nDas ergibt ungefähr 640 kcal, 45 g Protein, 50 g KH und 25 g Fett.', 640, 45, 50, 25],
    ['Omelett mit Käse und Brot hat rund 640 kcal, 45 g Protein, 50 g KH und 25 g Fett.\n\nAufteilung:\n* 3 Eier: 260 kcal\n* Käse: 140 kcal\n* Brot: 230 kcal', 640, 45, 50, 25],
    ['Omelett\n* 3 Eier: 260 kcal, 21 g Protein\n* Käse: 140 kcal, 10 g Protein\n* Brot: 240 kcal, 14 g Protein\nWenn du den Käse weglässt, sparst du 140 kcal.', 640, 45, null, null],
    ['3 Eier 260\nKäse 140\nBrot 240', 640, null, null, null],
    ['Balisto\npro Riegel (50 g): 250 kcal\nFett 12 g\nKohlenhydrate 33 g\nEiweiß 3 g', 250, 3, 33, 12],
    ['Nudelsalat 500 kcal E30 KH50 F20', 500, 30, 50, 20],
    ['Nudelsalat: 500kcal/30E/50K/20F', 500, 30, 50, 20],
    ['2 x Döner je 525 kcal und 35 g Eiweiß = 1.050 kcal, 70 g Eiweiß', 1050, 70, null, null],
    ['Gericht A: 600 kcal, 30 g Eiweiß', 600, 30, null, null],
    ['Mittagessen\nHähnchen Teriyaki mit Reis\n  650 kcal, 45 g Eiweiß, 75 g KH, 18 g Fett\nDessert Tiramisu\n  450 kcal, 20 g Eiweiß, 45 g KH, 20 g Fett', 1100, 65, 120, 38],
    ['Hier ist deine Tagesübersicht:\n\n🥣 Frühstück: 450 kcal | 30 g Eiweiß | 50 g KH | 15 g Fett\n🍗 Mittag: 650 kcal | 45 g Eiweiß | 60 g KH | 20 g Fett\n🥗 Abend: 350 kcal | 20 g Eiweiß | 40 g KH | 15 g Fett\n\n👉 Insgesamt: 1.450 kcal, 95 g Eiweiß, 150 g KH, 50 g Fett\n\nDir fehlen noch 950 kcal bis zu deinem Ziel.', 1450, 95, 150, 50],
    ['Portion: 1 Teller (400 g)\nKalorien: 700 kcal\nEiweiß: 40 g\nKohlenhydrate: 80 g\nFett: 22 g\n\nPro 100 g: 175 kcal, 10 g Eiweiß, 20 g Kohlenhydrate, 5,5 g Fett', 700, 40, 80, 22],
    ['Pro 100 g: 175 kcal, 10 g Eiweiß, 20 g Kohlenhydrate, 5,5 g Fett\nPro Portion (400 g): 700 kcal, 40 g Eiweiß, 80 g Kohlenhydrate, 22 g Fett', 700, 40, 80, 22],
    ['Burger 600 kcal\nPommes 400 kcal\nCola 200 kcal', 1200, null, null, null],
    ['Burger 600 kcal\n\nPommes 400 kcal\nCola 200 kcal', 1200, null, null, null],
    ['Burger (600 kcal, 30 g Eiweiß)\nPommes (400 kcal, 10 g Eiweiß)\nMilchshake (200 kcal, 20 g Eiweiß)', 1200, 60, null, null],
    ['Dein Wrap:\n- Tortilla: 210 kcal, 6 g Eiweiß\n- Hähnchen (120 g): 200 kcal, 28 g Eiweiß\n- Avocado: 160 kcal, 2 g Eiweiß\n- Käse und Soße: 280 kcal, 2 g Eiweiß\nSumme ≈ 850 kcal und 38 g Eiweiß', 850, 38, null, null],
    ['Rührei auf Vollkornbrot (geschätzt)\nkcal: 430\nP: 33 g\nC: 38 g\nF: 15 g', 430, 33, 38, 15],
    ['Montag gegessen:\nHaferflocken 400 kcal 15 g Eiweiß\nHähnchen Reis 700 kcal 55 g Eiweiß\nQuark 300 kcal 40 g Eiweiß\nPizza 700 kcal 40 g Eiweiß', 2100, 150, null, null],
    ['Wrap\n- Kalorien: **ca. 580–660 kcal**\n- Eiweiß: **42–46 g**\n- Kohlenhydrate: **54–62 g**\n- Fett: **18–22 g**\n\nWenn du es genauer willst, sag mir die Soße.', 620, 44, 58, 20],
    ['Abendessen: 450 kcal\nBier (0,5 l): 210 kcal\nChips: 240 kcal', 900, null, null, null],
    ['- Abendessen: 450 kcal\n\n- Bier: 210 kcal\n- Chips: 240 kcal', 900, null, null, null],
    ['1. Nudeln mit Pesto: 450 kcal, 15 g Eiweiß\n2. Shake: 210 kcal, 30 g Eiweiß\n3. Riegel: 240 kcal, 5 g Eiweiß', 900, 50, null, null],
    ['Döner: 750 kcal\n\nCola: 210 kcal\nPommes: 380 kcal', 1340, null, null, null],
    ['Hähnchen mit Reis: 610 kcal, 40 g Eiweiß\n\nBanane: 110 kcal, 1 g Eiweiß\nProteinshake: 370 kcal, 7 g Eiweiß', 1090, 48, null, null],
    ['Pizza: 630 kcal, 20 g Eiweiß\nEis: 300 kcal\nCola: 200 kcal', 1130, null, null, null],
    ['Pizza: 470 kcal, 20 g Eiweiß\nEis: 280 kcal\nCola: 200 kcal', 950, null, null, null],
    ['Hähnchen mit Reis: 480 kcal, 40 g Eiweiß\n\nBanane: 100 kcal, 1 g Eiweiß\nProteinriegel: 370 kcal, 7 g Eiweiß', 950, 48, null, null],
    ['Burger 600 kcal\nPommes 430 kcal\nCola 240 kcal', 1270, null, null, null],
    ['Burger (600 kcal, 30 g Eiweiß)\nPommes (430 kcal, 10 g Eiweiß)\nMilchshake (240 kcal, 30 g Eiweiß)', 1270, 70, null, null],
    ['Lasagne\nPro 100 g:\nKalorien: 175 kcal\nEiweiß: 10 g\nKohlenhydrate: 20 g\nFett: 5,5 g\n\nPro Portion (400 g):\nKalorien: 700 kcal\nEiweiß: 40 g\nKohlenhydrate: 80 g\nFett: 22 g', 700, 40, 80, 22],
    ['Lasagne\n- pro 100 g: 175 kcal, 10 g Eiweiß, 20 g Kohlenhydrate, 5,5 g Fett\n- pro Portion (400 g): 700 kcal, 40 g Eiweiß, 80 g Kohlenhydrate, 22 g Fett', 700, 40, 80, 22],
    ['| Nährwerte | pro 100 g | pro Portion |\n|---|---|---|\n| Kalorien | 175 kcal | 700 kcal |\n| Eiweiß | 10 g | 40 g |\n| Kohlenhydrate | 20 g | 80 g |\n| Fett | 5,5 g | 22 g |', 700, 40, 80, 22],
    ['Döner Kebab 400 g\n175 kcal pro 100 g\nGesamt: 700 kcal, 40 g Eiweiß, 80 g Kohlenhydrate, 22 g Fett', 700, 40, 80, 22],
    ['Für die 400-g-Portion ergeben sich etwa:\n- 700 kcal\n- 40 g Eiweiß\n- 80 g Kohlenhydrate\n- 22 g Fett\n\n(Pro 100 g: ca. 175 kcal, 10 g Eiweiß)', 700, 40, 80, 22],
    ['Frühstück\n- 2 Brötchen: 280 kcal, 9 g Eiweiß, 55 g KH, 2 g Fett\n- Käse: 140 kcal, 10 g Eiweiß, 0 g KH, 11 g Fett\n\nMittag\n- Hähnchen: 330 kcal, 45 g Eiweiß, 0 g KH, 15 g Fett\n- Reis: 260 kcal, 5 g Eiweiß, 56 g KH, 1 g Fett\n\nSnack\n- Schokolade: 310 kcal, 6 g Eiweiß, 19 g KH, 21 g Fett', 1320, 75, 130, 50],
    ['Kaffee mit Milch: 40 kcal\n2 Toast mit Butter: 310 kcal\nApfel: 95 kcal\nJoghurt: 120 kcal\nHandvoll Nüsse: 250 kcal', 815, null, null, null],
    ['Hähnchen-Wrap: 560 kcal, 41 g Eiweiß, 50 g KH, 20 g Fett\nZutaten: Tortilla, 120 g Hähnchen, Salat, Joghurtsoße', 560, 41, 50, 20],
    ['Hähnchen-Wrap\n1 Tortilla (60 g)\n120 g Hähnchenbrust\n30 g Käse\nNährwerte: 560 kcal, 41 g Eiweiß, 50 g Kohlenhydrate, 20 g Fett', 560, 41, 50, 20],
    ['Nährwerte (pro Portion)\nEnergie: 2343 kJ / 560 kcal\nFett: 20 g\ndavon gesättigte Fettsäuren: 6 g\nKohlenhydrate: 50 g\ndavon Zucker: 5 g\nEiweiß: 41 g\nSalz: 1,8 g', 560, 41, 50, 20],
    ['2 Hähnchen-Wraps\n1 Wrap: 560 kcal, 41 g Eiweiß\n2 Wraps: 1.120 kcal, 82 g Eiweiß', 1120, 82, null, null],
    ['Zwischen 850 und 950 kcal, ca. 55 g Eiweiß, 90 g Kohlenhydrate, 35 g Fett', 900, 55, 90, 35],
    ['Kalorien: 850–950 (Mittelwert ca. 900)\nEiweiß: 55 g\nKohlenhydrate: 90 g\nFett: 35 g', 900, 55, 90, 35],
    ['Kalorien: ~900 kcal (850–950)\nEiweiß: ~55 g (50–60)\nKohlenhydrate: ~90 g (80–100)\nFett: ~35 g (30–40)', 900, 55, 90, 35],
    ['Kalorien: 900 kcal\nEiweiß: 50 - 60 g\nKH: 85-95g\nFett: 30-40g', 900, 55, 90, 35],
    ['Zum Frühstück 07:30-08:00\nBrot mit Ei: 430 kcal, 22 g Eiweiß, 48 g KH, 16 g Fett', 430, 22, 48, 16],
    ['1-2 Scheiben Brot mit Ei\n430 kcal\n22 g Eiweiß\n48 g KH\n16 g Fett', 430, 22, 48, 16],
    ['Tag bisher\n\n1) Frühstück 500 kcal, 40 g Eiweiß\n2) Mittag 700 kcal, 50 g Eiweiß\n3) Shake 500 kcal, 30 g Eiweiß', 1700, 120, null, null],
    ['Mittag: Hähnchen mit Reis 640 kcal, 50 g Eiweiß\nNachmittag: Skyr 200 kcal, 30 g Eiweiß\nAbend: Banane und Riegel 300 kcal, 5 g Eiweiß', 1140, 85, null, null],
    ['Müsli\n   Haferflocken 300 kcal\n   Milch 130 kcal\n   Beeren 50 kcal\n   Nüsse 200 kcal', 680, null, null, null],
    ['- 60 g Haferflocken (222 kcal)\n- Banane (107 kcal)\n- Whey (116 kcal)', 445, null, null, null],
    ['Overnight Oats\n- Haferflocken (222 kcal)\n- Banane (107 kcal)\n- Whey (116 kcal)', 445, null, null, null],
    ['- Haferflocken (222 kcal, 8 g Eiweiß)\n- Banane (107 kcal, 1 g Eiweiß)\n- Whey (116 kcal, 23 g Eiweiß)', 445, 32, null, null],
    ['- **Haferflocken** (60 g): 222 kcal, 8 g Eiweiß\n- **Banane** (1 Stück): 107 kcal, 1 g Eiweiß\n- **Whey** (30 g): 116 kcal, 23 g Eiweiß', 445, 32, null, null],
    ['- 60 g Haferflocken (222 kcal)\n- 1 Banane (107 kcal)\n- 30 g Whey (116 kcal)', 445, null, null, null],
    ['- 60 g Haferflocken (222 kcal)\n- Banane (107 kcal)\n- Whey (116 kcal)\n\nGesamt: 445 kcal', 445, null, null, null],
    ['- 60 g Haferflocken (222 kcal, 8 g Eiweiß)\n- 1 Banane (107 kcal, 1 g Eiweiß)\n- Whey (116 kcal, 23 g Eiweiß)', 445, 32, null, null],
    ['Overnight Oats (480 kcal, 35 g Eiweiß, 55 g Kohlenhydrate, 12 g Fett)', 480, 35, 55, 12],
    ['**Overnight Oats** (480 kcal)\n35 g Eiweiß · 55 g KH · 12 g Fett', 480, 35, 55, 12],
    ['Frühstück (400 kcal, 30 g Eiweiß)\nHaferflocken, Milch, Banane\n\nMittag (500 kcal, 40 g Eiweiß)\nReis, Hähnchen\n\nAbend (300 kcal, 15 g Eiweiß)\nBrot, Käse', 1200, 85, null, null],
  ];
  test('Portion statt 100 g, Werte in Klammern, einzelne Sachen und Bereiche werden richtig gelesen', () => {
    for (const [text, ...want] of more) {
      const { vals } = parseNutriText(text) || { vals: {} };
      ['kcal', 'protein', 'carbs', 'fat'].forEach((k, i) => { if (want[i] !== null) assert.equal(vals[k], want[i], `${k}: ${text}`); });
    }
  });

  test('Weitere echte Schreibweisen: Apps, Etiketten, Notizen in einer Zeile', () => {
    const neu = [
      ["Pizza – 1'250 kcal, 50 g Eiweiß, 140 g KH, 48 g Fett", 1250, 50, 140, 48],
      ['Calories: 1,450\nProtein: 80 g\nCarbohydrates: 150 g\nFat: 55 g', 1450, 80, 150, 55],
      ['540 cal, 35g protein, 48g carbs, 21g fat', 540, 35, 48, 21],
      ['540\nkcal\n48 g\nKohlenhydrate\n35 g\nEiweiß\n21 g\nFett', 540, 35, 48, 21],
      ['Haferbrei 350 kcal + Salat 410 kcal + Nüsse 200 kcal', 960, null, null, null],
      ['Haferbrei 350 kcal + Salat 410 kcal + Nüsse 200 kcal = 960 kcal', 960, null, null, null],
      ['Kaffee 45 kcal, 3 g Eiweiß, Croissant 230 kcal, 5 g Eiweiß', 275, 8, null, null],
      ['Döner 850 kcal und Ayran 450 kcal', 1300, null, null, null],
      ['Kartoffeln 300g = 210 kcal, Quark 200g = 134 kcal, Leinöl 30g = 276 kcal', 620, null, null, null],
      ['Bisher gegessen: 960 kcal (60 g Eiweiß)\nVerbleibend: 1.540 kcal', 960, 60, null, null],
      ['Calories 700 kcal\nTotal Fat 30 g\nTotal Carbohydrate 60 g\nProtein 45 g', 700, 45, 60, 30],
      ['Kantine\nBurger 650\nPommes 230\nCola 210', 1090, null, null, null],
      ['Mein Tag\nFrühstück 500\nMittag 900\nGesamt 1400', 1400, null, null, null],
      ['Quark 152kcal/25gE/8gKH/2gF', 152, 25, 8, 2],
      ['2x Döner\nje 850 kcal\nGesamt 1.700 kcal, 90 g Eiweiß, 190 g KH, 60 g Fett', 1700, 90, 190, 60],
      ['Protein: 38g (152 kcal)\nCarbs: 50g (200 kcal)\nFat: 18g (162 kcal)\nTotal: 530 kcal', 530, 38, 50, 18],
      ['530 kcal\nMakros: 50/38/18 (KH/EW/F)', 530, 38, 50, 18],
      ['Suppe\n480 kcal\nKH/EW/F: 45/30/18', 480, 30, 45, 18],
      ['Kalorien 415 · Protein 32 g · Kohlenhydrate 35 g (davon Zucker 4 g) · Fett 15 g', 415, 32, 35, 15],
      ['Protein-Riegel (60 g)\nKalorien: 250\nProtein: 20\nKohlenhydrate: 10\nFett: 12', 250, 20, 10, 12]
    ];
    for (const [text, ...want] of neu) {
      const { vals } = parseNutriText(text) || { vals: {} };
      ['kcal', 'protein', 'carbs', 'fat'].forEach((k, i) => { if (want[i] !== null) assert.equal(vals[k], want[i], `${k}: ${text}`); });
    }
  });
  test('Übergangene Kalorien stehen alle da, auch mehrere in einer Zeile; Gericht und Portion sind wählbar', () => {
    assert.match(readNutriText('Kalorien: 650 kcal\nMit Pommes kommen 400 kcal dazu, mit Cola nochmal 140 kcal.').note, /400.*Cola.*140/);
    const g = readNutriText('Gesamt: 960 kcal, 60 g Eiweiß\nPro Portion: 480 kcal, 30 g Eiweiß');
    assert.deepEqual([g.vals.kcal, g.alt.vals.kcal, g.alt.vals.protein], [960, 480, 30]);
    const p = readNutriText('Pro Portion:\nKalorien: 480 kcal\nGesamt:\nKalorien: 960 kcal');
    assert.deepEqual([p.vals.kcal, p.alt.vals.kcal], [480, 960]);
  });

  test('Der Import sagt, was gezählt wurde, und bietet bei Zweifel die andere Lesart an', () => {
    const a = readNutriText('Hauptgericht: 550 kcal\n- Beilage: 250 kcal\n- Nachtisch: 280 kcal');
    assert.deepEqual([a.vals.kcal, a.alt.vals.kcal], [550, 1080]);
    assert.match(a.note, /Beilage\s250, Nachtisch\s280/);
    const b = readNutriText('Burger 600 kcal\nPommes 400 kcal\nCola 200 kcal');
    assert.deepEqual([b.vals.kcal, b.alt.vals.kcal], [1200, 600]);
    assert.match(b.note, /^Zusammengezählt: Burger\s600, Pommes\s400, Cola\s200\.$/);
    const c = readNutriText('Döner: ca. 650 kcal\nPommes: 400 kcal\nCola: 250 kcal');
    assert.deepEqual([c.vals.kcal, c.alt.vals.kcal], [650, 1300], '„ca.“ nur oben reicht nicht, um sicher zu sein');
    const d = readNutriText('Burrito Bowl 750 kcal\nEiweiß 42 g\nExtra Käse 80 kcal');
    assert.deepEqual([d.vals.kcal, d.alt.vals.kcal], [750, 830], 'was nicht gezählt ist, lässt sich dazunehmen');
    assert.match(readNutriText('Du hast heute noch 650 kcal übrig.\nReis: 480 kcal').note, /Nicht mitgezählt: 650\skcal/, 'Übergangenes steht immer da');
    assert.match(readNutriText('Whey je 100 g: 386 kcal, 76 g Eiweiß').note, /Werte für 100 g/);
    assert.equal(readNutriText('Döner: 850 kcal, 35 g Eiweiß').note, '');
  });

  test('„3 x 150 kcal“ wird ausgerechnet und steht so da, ein vorhandenes Ergebnis zählt nicht doppelt', () => {
    const read = (t) => { const r = readNutriText(t); return [r.name, r.vals]; };
    for (const t of ['Skyr 3 x 150 kcal', 'Skyr 3×150 kcal', 'Skyr 3 mal 150 kcal', 'Skyr 150 kcal x 3']) assert.deepEqual(read(t), ['Skyr', { kcal: 450 }], t);
    assert.match(readNutriText('Skyr 3 x 150 kcal').note, /3 × 150\u00a0kcal sind 450\u00a0kcal/);
    assert.deepEqual(read('Skyr: 3 × 150 kcal, 3 x 20,5 g Eiweiß'), ['Skyr', { kcal: 450, protein: 61.5 }]);
    assert.deepEqual(read('2 Eier à 80 kcal'), ['2 Eier', { kcal: 160 }]);
    assert.deepEqual(readNutriText('Frühstück 3 x 150 kcal, Mittag 600 kcal').vals, { kcal: 1050 });
    assert.match(readNutriText('Riegel 2x 200 kcal, 20 g Protein').note, /anderen Werte sind nicht malgenommen/);
    for (const t of ['3 x 150 kcal = 450 kcal', '450 kcal (3 x 150 kcal)', '3 x 150 kcal\nGesamt: 450 kcal']) assert.equal(readNutriText(t).vals.kcal, 450, t);
    assert.deepEqual(read('Skyr 3 x 150 g, 280 kcal'), ['Skyr 3 x 150 g', { kcal: 280 }]);
  });

  test('Summen werden erkannt, egal wo sie stehen: Mahlzeit über oder unter ihren Teilen, Gruppen, Tag', () => {
    const groups = 'Frühstück 450 kcal\nMüsli 300 kcal\nBanane 150 kcal\nMittag 850 kcal\nReis 400 kcal\nHähnchen 450 kcal';
    for (const [t, kcal, name] of [
      ['Mittagessen: 612 kcal\nReis 260 kcal\nHähnchen 280 kcal\nSoße 72 kcal', 612, 'Mittagessen'],
      ['Reis 260 kcal\nHähnchen 280 kcal\nSoße 72 kcal\nTeller 612 kcal', 612, 'Teller'],
      ['Curry-Pfanne 612 kcal\nReis 260 kcal\nHähnchen 280 kcal\nSoße 72 kcal', 612, 'Curry-Pfanne'],
      ['Mittagessen 612 kcal: Reis 260 kcal, Hähnchen 280 kcal, Soße 72 kcal', 612, 'Mittagessen'],
      ['Mittagessen: 540 kcal\nReis: 260 kcal\nHähnchen: 280 kcal', 540, 'Mittagessen'],
      [groups, 1300, ''], [`Tag 1300 kcal\n${groups}`, 1300, 'Tag'], [`${groups}\nGesamt 1300 kcal`, 1300, ''],
      ['Frühstück 450 = 300 + 150\nMittag 850 = 400 + 450', 1300, ''],
      ['Müsli 300 kcal\nBanane 150 kcal\nGesamt 450 kcal\n\nReis 400 kcal\nHähnchen 450 kcal\nGesamt 850 kcal', 1300, ''],
      ['Pizza Salami 1.300 kcal (ganze Pizza)\nhalbe Pizza: 650 kcal', 1300, 'Pizza Salami']
    ]) { const r = readNutriText(t); assert.deepEqual([r.vals.kcal, r.name], [kcal, name], t); assert.ok(r.note || /Gesamt/.test(t), t); }
  });

  test('Sport zählt nicht als Essen, Stückwerte werden malgenommen, Tabellen gehen in jeder Spaltenfolge', () => {
    for (const [t, kcal, note] of [
      ['Lasagne 700 kcal\nSport -300 kcal', 700, /Nicht verrechnet: Sport\s300/], ['Lasagne 700 kcal\nJoggen 30 min: 300 kcal', 700, /Joggen/],
      ['Lasagne - 700 kcal\nSalat - 80 kcal', 780, /Lasagne\s700, Salat\s80/], ['Lasagne 700 kcal\nSportgetränk 300 kcal', 1000, /Sportgetränk/],
      ['1,5 Portionen à 400 kcal', 600, /1,5 × 400/], ['Kekse: 5 Stück, je 50 kcal', 250, /5 × 50/], ['Chili, Rezept für 4 Personen, je 720 kcal', 720, /^$/],
      ['Menge | Lebensmittel | Kalorien\n200 g | Reis | 260\n250 g | Curry | 375', 635, /Reis\s260, Curry\s375/],
      ['Kalorien | Lebensmittel\n260 | Reis\n375 | Curry', 635, /Reis\s260/], ['Lebensmittel, Menge, Kalorien\nReis, 200 g, 260\nCurry, 250 g, 375', 635, /Curry\s375/],
      ['Porridge: 350 kcal\nmit Banane: 100 kcal', 350, /Banane\s100/]
    ]) { const r = readNutriText(t); assert.equal(r.vals.kcal, kcal, t); assert.match(r.note, note, t); }
  });

  test('Mengen mit „je“, „à“ und „pro Stück“ werden eingerechnet, unklare stehen im Hinweis, enthaltene nicht', () => {
    for (const [t, kcal] of [
      ['2× Cheeseburger (je 300 kcal)', 600], ['2x Cheeseburger je 300 kcal', 600], ['Cheeseburger 2x (je 300 kcal)', 600], ['2 mal Cheeseburger à 300 kcal', 600],
      ['3x Wrap à 250 kcal\nCola 140 kcal', 890], ['Cola 140 kcal, 2x Wrap à 250 kcal', 640], ['Joghurt 2 x 150 g je 95 kcal', 190], ['2x Döner\nje 850 kcal', 1700],
      ['400 kcal das Stück, ich hatte 2 Stück', 800], ['Gulasch: 1 Portion = 520 kcal. Ich hatte 2 Portionen.', 1040], ['halbe Portion à 400 kcal', 200], ['3 Bier à 0,5 l, je 215 kcal', 645], ['2 Cola 0,33 l, je 139 kcal', 278], ['800 kcal pro Portion, du hattest anderthalb', 1200],
      ['Kürbissuppe (ergibt 4 Teller)\nKalorien pro Teller: 210\nich habe 2 Teller gegessen', 420], ['2 Stück\nKalorien pro Stück: 300 kcal', 600],
      ['2× Cheeseburger (je 300 kcal)\n1× Chicken Nuggets 9 Stk. 410 kcal\n1× Süß-Sauer-Soße 50 kcal', 1060]
    ]) { const r = readNutriText(t); assert.equal(r.vals.kcal, kcal, t); assert.match(r.note, /×/, t); assert.doesNotMatch(r.note, /Menge im Text/, t); }
    assert.deepEqual(readNutriText('2 Cheeseburger (je 300 kcal, 15 g Eiweiß)').vals, { kcal: 600, protein: 30 });
    for (const [t, kcal, menge, alt] of [
      ['Snickers (50 g): 241 kcal\n2 Stück davon gegessen', 241, /2 Stück/, 482], ['Pizza (1/2) 1200 kcal\nnur die Hälfte gegessen', 1200, /Hälfte/, 600], ['Skyr 500 g Becher: 315 kcal\nhalber Becher', 315, /halber Becher/, 158],
      ['Pancakes: 4 Stück, 520 kcal\nIch hatte 3 davon', 520, /3 von 4/, 390], ['2x Cola 0,33 l (139 kcal)', 139, /2x/, 278], ['Nudeln 250 g, 100 g = 150 kcal', 150, /250 g/, 375],
      ['12 Nuggets\n1 Nugget: 45 kcal', 45, /12 Nuggets/, 540], ['Halbe Pizza, ganze 1200 kcal', 1200, /Halbe Pizza/, 600]
    ]) { const r = readNutriText(t); assert.equal(r.vals.kcal, kcal, t); assert.match(r.note, new RegExp(`Menge im Text: ${menge.source}`), t); assert.equal(r.alt.vals.kcal, alt, t); }
    // Nach „mit“ und „aus“ stehen die Wörter gebeugt: „mit 65 g Kohlenhydraten“
    assert.deepEqual(readNutriText('Ein Döner enthält etwa 700 kcal mit 65 g Kohlenhydraten, 35 g Eiweiß und 30 g Fett.').vals, { kcal: 700, carbs: 65, protein: 35, fat: 30 });
    assert.deepEqual(readNutriText('820 kcal mit 45 g Proteinen, 90 g Kohlenhydraten, 28 Gramm Fetten und 9 g Ballaststoffen').vals, { kcal: 820, protein: 45, carbs: 90, fat: 28, fiber: 9 });
    assert.equal(readNutriText('Gericht reich an Proteinen: 400 kcal').vals.kcal, 400);
    for (const t of ['700 kcal mit **65 g** Kohlenhydraten', '700 kcal, 65 g an Kohlenhydraten', '700 kcal, 65 g aus Kohlenhydraten', '700 kcal mit 65 g komplexen Kohlenhydraten', '700 kcal, 65 g (davon 8 g Zucker) Kohlenhydraten', '700 kcal. Der Anteil an Kohlenhydraten beträgt 65 g.']) {
      assert.deepEqual(readNutriText(t).vals, { kcal: 700, carbs: 65 }, t);
    }
    assert.deepEqual(readNutriText('Mit einem Eiweißgehalt von 35 g, einem Fettgehalt von 12 g und Kohlenhydraten von 55 g kommt das Essen auf 470 kcal.').vals, { kcal: 470, protein: 35, fat: 12, carbs: 55 });
    assert.deepEqual(readNutriText('Skyr-Bowl 420 kcal: Eiweiß 30 g, Kohlenhydrate 45 g, Fett 11 g').vals, { kcal: 420, protein: 30, carbs: 45, fat: 11 });
    assert.deepEqual(readNutriText('540 kcal, Eiweißgehalt von 40 g, Kohlenhydratanteil von 55 g und Fettanteil von 17 g').vals, { kcal: 540, protein: 40, carbs: 55, fat: 17 });
    // „von 170 g“ ist hier das Tagesziel bzw. die Menge vom Hähnchen, nicht das Eiweiß
    assert.deepEqual(readNutriText('Mittagessen: 655 kcal, 52 g Eiweiß von 170 g, 61 g Kohlenhydrate von 300 g, 21 g Fett von 70 g').vals, { kcal: 655, protein: 52, carbs: 61, fat: 21 });
    assert.equal(readNutriText('Das sind 300 kcal, 31 g hochwertiges Protein von 100 g Hähnchen und 3,6 g Fett.').vals.protein, 31);
    // Der Doppelpunkt nach den Kalorien leitet nur die Aufzählung ein; eine Rückfrage am Ende ist keine Angabe
    assert.deepEqual(readNutriText('Das sind 655 kcal: 52 g Eiweiß, 61 g Kohlenhydrate und 21 g Fett.').vals, { kcal: 655, protein: 52, carbs: 61, fat: 21 });
    assert.equal(readNutriText('Reis: 640 kcal, 45 g Eiweiß. Möchtest du, dass ich die Werte pro 100 g berechne?').note, '');
    assert.equal(readNutriText('3 Bier à 0,5 l, je 215 kcal').name, '3 Bier à 0,5 l');
    for (const t of ['Rezept für 12 Muffins\n1 Muffin: 180 kcal', '2 Eier 150 kcal', '200 g Reis 260 kcal', 'Kekse 5 Stück 250 kcal', '1/2 Pizza 650 kcal', '2 Portionen\n520 kcal', 'Für 2 Portionen\nPro Portion: 520 kcal', 'Wrap 600 kcal\nIch hatte 1 Portion', 'Kalorien: 700 kcal\nDie Hälfte der Zwiebeln anbraten und mit Wasser ablöschen', '2 x Döner je 525 kcal = 1.050 kcal']) assert.doesNotMatch(readNutriText(t).note, /Menge im Text/, t);
  });

  test('Zufallstexte: nie eine falsche Summe ohne Hinweis, keine Kalorienzahl verschwindet still', () => {
    let seed = 20261228;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const pick = (list) => list[int(0, list.length - 1)];
    const FOOD = ['Reis', 'Hähnchen', 'Soße', 'Döner', 'Cola', '2 Eier', 'Brot mit Käse', 'Haferflocken (60 g)', 'Protein-Riegel', 'Milch 200 ml', 'Butter'];
    const food = (n) => { const f = [...FOOD]; return Array.from({ length: n }, () => ({ name: f.splice(int(0, f.length - 1), 1)[0], v: pick([int(41, 980), int(5, 95) * 10]) })); };
    const add = (l) => l.reduce((n, x) => n + x.v, 0);
    const MEALS = ['Frühstück', 'Mittagessen', 'Abendessen'];
    const list = (l) => { const [b, s, u] = [pick(['', '- ', '• ']), pick([' ', ': ', ' - ', ' = ']), pick([' kcal', 'kcal', ' Kalorien'])]; return l.map((x) => b + x.name + s + x.v + u); };
    const kinds = {
      Liste: () => { const l = food(int(1, 6)); return [list(l), add(l)]; },
      Summe: () => { const l = food(int(2, 6)); const t = `${pick(['Gesamt', 'Summe', 'Insgesamt'])}: ${add(l)} kcal`; return [rnd() < 0.5 ? [t, ...list(l)] : [...list(l), t], add(l)]; },
      Mahlzeit: () => { const l = food(int(3, 5)); const t = `${pick(['Mittagessen', 'Teller'])}: ${add(l)} kcal`; return [rnd() < 0.5 ? [t, ...list(l)] : [...list(l), t], add(l)]; },
      Gruppen: () => { const g = MEALS.slice(0, int(2, 3)).map((m) => [m, food(int(2, 3))]); const all = g.reduce((n, [, l]) => n + add(l), 0); return [[...(rnd() < 0.4 ? [`Heute: ${all} kcal`] : []), ...g.flatMap(([m, l]) => [`${m}: ${add(l)} kcal`, ...list(l)])], all]; },
      Zwischensummen: () => { const g = MEALS.slice(0, int(2, 3)).map((m) => [m, food(int(2, 3))]); const all = g.reduce((n, [, l]) => n + add(l), 0); return [[...g.flatMap(([m, l]) => [m, ...list(l), `Gesamt: ${add(l)} kcal`, '']), ...(rnd() < 0.5 ? [`Tagessumme: ${all} kcal`] : [])], all]; },
      Tabelle: () => { const l = food(int(2, 5)); const cols = pick([['Zutat', 'kcal'], ['Menge', 'Zutat', 'Kalorien'], ['Kalorien', 'Zutat'], ['Zutat', 'kcal', 'Menge']]); const sep = pick([' | ', '\t', ';']); return [[cols, ...l.map((x) => cols.map((c) => (c === 'Zutat' ? x.name : c === 'Menge' ? `${int(2, 40) * 10} g` : x.v)))].map((r) => r.join(sep)), add(l)]; },
      Mengen: () => { const l = food(int(1, 3)).map((x) => ({ name: x.name.replace(/^\d+ | \(?\d.*/g, ''), one: int(41, 300), n: int(2, 6) })); return [l.map((x) => pick([`${x.name} ${x.n} x ${x.one} kcal`, `${x.name}: ${x.n} Stück, je ${x.one} kcal`, `${x.name}: ${x.n} Portionen à ${x.one} kcal`, `${x.n}x ${x.name} je ${x.one} kcal`, `${x.n}× ${x.name} (je ${x.one} kcal)`, `${x.name} ${x.n}x (je ${x.one} kcal)`, `${x.n} ${x.name} à ${x.one} kcal`, `${x.name} ${x.n} x 150 g je ${x.one} kcal`, `${x.n} ${x.name} à 0,5 l, je ${x.one} kcal`, `${x.name}, ${x.n} Stück, ${x.one} kcal pro Stück`])), l.reduce((n, x) => n + x.n * x.one, 0)]; },
      Gegessen: () => { const v = int(41, 900); const n = int(2, 5); const f = pick(FOOD).replace(/^\d+ | \(?\d.*/g, ''); return pick([[[`${f}: 1 Portion = ${v} kcal. Ich hatte ${n} Portionen.`], v * n], [[`${f}: ${v} kcal das Stück, ich hatte ${n} Stück`], v * n], [[`${f}: ${v} kcal`, `${n} Stück davon gegessen`], v * n], [[`${f}: ${v} kcal`, pick(['nur die Hälfte gegessen', 'halbe Portion', 'davon die Hälfte'])], v / 2], [[`${n}x ${f} ${v} kcal`], v * n]]); },
      Fließtext: () => { const l = food(int(2, 3)); const w = l.map((x) => `${x.name} (${x.v} kcal)`); return [[`Ich hatte ${w.slice(0, -1).join(', ')} und ${w[w.length - 1]}.`], add(l)]; }
    };
    const extras = ['', '', 'Tagesziel: 2601 kcal', 'Sport: -311 kcal', 'Pro 100 g: 151 kcal', 'Noch 651 kcal übrig', 'mit Sahne: 81 kcal', 'Tipp: Ohne Nachtisch sparst du 73 kcal.'];
    let right = 0; let listed = 0;
    for (let i = 0; i < 4000; i++) {
      const kind = pick(Object.keys(kinds));
      const [lines, kcal] = kinds[kind]();
      const extra = pick(extras);
      const text = [...lines, extra].join('\n').trim();
      const r = readNutriText(text);
      assert.ok(r, text);
      const plain = r.note.replace(/\./g, '');
      const ok = Math.abs(r.vals.kcal - kcal) <= 1;
      if (kind !== 'Fließtext' && kind !== 'Gegessen') { listed++; right += ok ? 1 : 0; }
      assert.ok(ok || plain, `falsch ohne Hinweis: ${text} → ${r.vals.kcal} statt ${kcal}`);
      const more = /(\d+) kcal/.exec(extra);
      if (more && Number(more[1]) !== r.vals.kcal) assert.ok(plain.includes(more[1]), `${more[1]} fehlt im Hinweis: ${text}\n${r.note}`);
      if (!ok) for (const m of text.matchAll(/(\d+)\s*(?:kcal|Kalorien)/g)) if (Number(m[1]) !== r.vals.kcal && !/weitere/.test(plain)) assert.ok(plain.includes(m[1]), `${m[1]} fehlt im Hinweis: ${text}\n${r.note}`);
    }
    assert.ok(right >= listed * 0.998, `${right} von ${listed} richtig`);
  });

  test('Ohne verwertbare Zahlen kommt null statt eines leeren Eintrags', () => {
    for (const t of ['', '  \n', null, 'Hallo Welt', 'Kalorien: viele', '0, 0, 0', '24.12.2026', 'Treffen um 19:30', '0391 1234567', '1, 2, 3, 4, 5, 6', 'https://example.com/a?b=12', 'constructor 5 toString']) {
      assert.equal(parseNutriText(t), null, String(t));
    }
  });
});

describe('Bestwerte und Recap – Korrekturen aus der Prüfung (4.1)', () => {
  const set = (weight, reps, extra = {}) => ({ weight, reps, completed: true, type: 'normal', partials: 0, ...extra });
  const sess = (id, date, sets, extra = {}) => ({ id, date, timestamp: 0, splitName: 'Montag – Push', isRestDay: false, entries: [{ exerciseId: 'ex1', machineId: 'm1', sets }], ...extra });
  const hist = [sess('a', '2026-11-20', [set(40, 10, { type: 'warmup' }), set(60, 8), set(65, 3)])];   // e1RM 74,5 · Höchstlast 65
  const pr = (s, opt = {}) => detectSetPR({ sessions: hist, exerciseId: 'ex1', machineId: 'm1', set: s, ...opt });

  test('Eingaben im laufenden Training sind Text mit Komma („62,5“) – werden wie Zahlen gelesen', () => {
    const r = pr({ weight: '62,5', reps: '8', completed: true, type: 'normal', partials: 0 });
    assert.deepEqual([r.isPR, r.isE1rmPR, r.isWeightPR, r.weight, r.reps, r.e1rm], [true, true, false, 62.5, 8, 77.6]);
    const heavy = pr({ weight: '67,5', reps: '2', completed: true, type: 'normal' });
    assert.deepEqual([heavy.isPR, heavy.isWeightPR, heavy.weight], [true, true, 67.5]);
    assert.equal(pr({ weight: 'abc', reps: '8', completed: true, type: 'normal' }).isPR, false);
  });

  test('dieselbe Leistung zählt nur einmal: frühere Sätze derselben Übung heben die Messlatte', () => {
    const s1 = set('63', '10');
    const s2 = set('63', '10');
    assert.equal(pr(s1).isPR, true);
    assert.equal(pr(s2, { earlierSets: [s1] }).isPR, false, 'Wiederholung desselben Satzes');
    const drop = pr(set('70', '5'), { earlierSets: [s1, s2] });
    assert.deepEqual([drop.isPR, drop.isE1rmPR, drop.isWeightPR], [true, false, true]);
    assert.equal(pr(s2, { earlierSets: [{ ...s1, completed: false }] }).isPR, true, 'offene Sätze zählen nicht');
    assert.equal(pr(s2, { earlierSets: [s2] }).isPR, true, 'der Satz selbst zählt nicht gegen sich');
    assert.equal(pr(set(64, 10), { earlierSets: [set(100, 10, { type: 'warmup' })] }).isPR, true, 'Aufwärmsätze heben nichts');
  });

  test('kleine Lasten: eine Wiederholung mehr ist ein Bestwert; Rauschen bei großen Lasten nicht', () => {
    const one = (w0, r0, w, r) => detectSetPR({ sessions: [sess('h', '2026-11-20', [set(w0, r0)])], exerciseId: 'ex1', machineId: 'm1', set: set(w, r) }).isPR;
    assert.equal(one(4, 12, 4, 13), true);
    assert.equal(one(3, 10, 3, 11), true);
    assert.equal(one(2.5, 15, 2.5, 16), true);
    assert.equal(one(4, 12, 4, 12), false);
    assert.equal(e1rmBeats(74.6, 74.5), false);
    assert.equal(e1rmBeats(74.66, 74.5), true);
    assert.equal(e1rmBeats(5.733, 5.6), true);
  });

  test('Nachtragen und Bearbeiten: spätere Einheiten zählen nicht, am selben Tag nur vorher gespeicherte', () => {
    const all = [...hist, sess('z', '2026-12-10', [set(100, 5)])];
    assert.equal(detectSetPR({ sessions: all, exerciseId: 'ex1', machineId: 'm1', set: set(80, 5), untilDate: '2026-11-30' }).isPR, true);
    assert.equal(detectSetPR({ sessions: all, exerciseId: 'ex1', machineId: 'm1', set: set(80, 5) }).isPR, false);
    const am = sess('am', '2026-11-27', [set(80, 8)], { timestamp: 1000 });
    const pm = sess('pm', '2026-11-27', [set(85, 8)], { timestamp: 2000 });
    const day = [...hist, am, pm];
    assert.equal(detectSetPR({ sessions: day, exerciseId: 'ex1', machineId: 'm1', set: set(80, 8), excludeSessionId: 'am', untilDate: '2026-11-27', untilTs: 1000 }).isPR, true);
    assert.equal(sessionPRs(day, am).length, 1, 'die Morgen-Einheit behält ihren Bestwert');
    assert.equal(sessionPRs(day, pm).length, 1);
  });

  test('Recap: dieselbe Übung zweimal = ein Bestwert; neue Höchstlast zählt mit', () => {
    const b = { ...sess('b', '2026-11-27', []), entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [set(66, 10)] }, { exerciseId: 'ex1', machineId: 'm1', sets: [set(66, 10)] }] };
    const prs = sessionPRs([...hist, b], b);
    assert.equal(prs.length, 1);
    assert.deepEqual([prs[0].kind, prs[0].weight, prs[0].reps], ['e1rm', 66, 10]);
    const heavy = sess('c', '2026-11-28', [set(70, 1)]);
    assert.deepEqual(sessionPRs([...hist, heavy], heavy).map((x) => [x.kind, x.weight, x.prevBestWeight]), [['weight', 70, 65]]);
    const data = buildRecapData({ session: b, sessions: [...hist, b], exercises: [{ id: 'ex1', name: 'Bankdrücken', category: 'Brust' }], machines: [] });
    assert.equal(data.prs.length, 1);
  });

  test('Recap: bei mehr als sieben Übungen die mit den meisten Arbeitssätzen, in der Reihenfolge der Einheit', () => {
    const exs = Array.from({ length: 8 }, (_, i) => ({ id: `x${i}`, name: `Übung ${i}`, category: 'Brust' }));
    const s = { id: 'v', date: '2026-11-30', splitName: 'Ganzkörper', isRestDay: false, entries: exs.map((e, i) => ({ exerciseId: e.id, machineId: `mx${i}`, unit: 'kg',
      sets: Array.from({ length: i === 7 ? 6 : (i === 0 ? 2 : 1) }, () => set(i === 7 ? 200 : 10, 10)) })) };
    const d = buildRecapData({ session: s, sessions: [s], exercises: exs, machines: [] });
    const names = d.topExercises.map((t) => t.name);
    assert.equal(names.length, 7);
    assert.equal(names[0], 'Übung 0');
    assert.equal(names[6], 'Übung 7');
    assert.deepEqual(Object.keys(d.topExercises[0]).sort(), ['bestLabel', 'id', 'name', 'sets', 'unit']);
  });

  test('Recap-Akzent: helle Farbschemata werden für die dunkle Karte aufgehellt, Ergebnis immer #rrggbb', () => {
    const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const contrast = (hex) => (lum(hex) + 0.05) / (lum('#040507') + 0.05);
    const accents = [...readFileSync(join(root, 'css/farben.css'), 'utf8').matchAll(/--acc:\s*(#[0-9a-f]{6});/gi)].map((m) => m[1]);
    assert.equal(accents.length, 9, 'neun Farbschemata');
    for (const hex of accents) {
      const out = recapAccent(hex);
      assert.match(out, /^#[0-9a-f]{6}$/);
      assert.ok(contrast(out) >= 5.9, `${hex} → ${out}: ${contrast(out).toFixed(2)}`);
      if (contrast(hex) >= 6) assert.equal(out, hex);
      const light = recapAccent(hex, true);                                     // helle Karte: dunkel genug
      assert.ok((lum('#fbfaf7') + 0.05) / (lum(light) + 0.05) >= 4.4, `${hex} → ${light} auf Hell`);
    }
    assert.equal(recapAccent(' #3DDC97 '), '#3ddc97');
    assert.equal(recapAccent('rgb(1,2,3)'), '#3ddc97');
  });
});

describe('Wochenstand (week-review)', () => {
  const mkSet = (weight, reps, partials = 0, type = 'normal') => ({ weight, reps, partials, type, drops: [] });
  const mkSess = (id, date, splitId, splitName, entries, extra = {}) => ({
    id, date, timestamp: new Date(`${date}T12:00:00Z`).getTime(),
    splitId, splitName, isRestDay: false, entries, ...extra
  });

  test('Vergleichslogik bewertet Gewicht, Wiederholungen & Volumen', () => {
    // 1. Gewichtssprung 80×10 → 85×8 gilt als stärker (Gewicht erhöht), obwohl Gesamtvolumen sinkt
    const wUp = compareExercisePerf(
      summarizeExerciseSets([mkSet(85, 8), mkSet(85, 8)]),
      summarizeExerciseSets([mkSet(80, 10), mkSet(80, 10)]),
      'kg'
    );
    assert.equal(wUp.status, 'up');
    assert.equal(wUp.kind, 'weight_up');
    assert.equal(wUp.badge, '+5 kg');

    // 2. Gleiches Gewicht + mehr Wiederholungen
    const rUp = compareExercisePerf(
      summarizeExerciseSets([mkSet(60, 9), mkSet(60, 8)]),
      summarizeExerciseSets([mkSet(60, 8), mkSet(60, 8)]),
      'kg'
    );
    assert.equal(rUp.status, 'up');
    assert.equal(rUp.kind, 'reps_up');
    assert.equal(rUp.badge, '+1 Wdh.');

    // 3. Gleiche Leistung = Stabil
    const eq = compareExercisePerf(
      summarizeExerciseSets([mkSet(60, 8), mkSet(60, 8)]),
      summarizeExerciseSets([mkSet(60, 8), mkSet(60, 8)]),
      'kg'
    );
    assert.equal(eq.status, 'same');
    assert.equal(eq.badge, 'gleich');

    // 4. Gleiches Gewicht, weniger Wiederholungen = Schwächer
    const rDown = compareExercisePerf(
      summarizeExerciseSets([mkSet(60, 7), mkSet(60, 7)]),
      summarizeExerciseSets([mkSet(60, 8), mkSet(60, 8)]),
      'kg'
    );
    assert.equal(rDown.status, 'down');
    assert.equal(rDown.kind, 'reps_down');

    // 5. Pin-Einheit getrennt mit 1 Nachkommastelle
    const pUp = compareExercisePerf(
      summarizeExerciseSets([mkSet(12.5, 10)]),
      summarizeExerciseSets([mkSet(12, 10)]),
      'pin'
    );
    assert.equal(pUp.status, 'up');
    assert.equal(pUp.badge, '+0,5 Pin');

    // 6. Weniger Gewicht mit deutlich höherem Volumen = Volumen-Fortschritt
    const volUp = compareExercisePerf(
      summarizeExerciseSets([mkSet(70, 12), mkSet(70, 12), mkSet(70, 12)]),
      summarizeExerciseSets([mkSet(80, 8), mkSet(80, 8)]),
      'kg'
    );
    assert.equal(volUp.status, 'up');
    assert.equal(volUp.kind, 'volume_up');

    // 7. Andere Last: ob mehr oder weniger daraus wurde, entscheidet das geschätzte Maximum
    const cmp = (a, b) => compareExercisePerf(summarizeExerciseSets([mkSet(...a)]), summarizeExerciseSets([mkSet(...b)]), 'kg').status;
    assert.equal(cmp([85, 5], [80, 10]), 'down', '80 × 10 → 85 × 5 ist ein Rückschritt');
    assert.equal(cmp([85, 7], [80, 10]), 'same');
    assert.equal(cmp([80, 10], [85, 5]), 'up', 'und umgekehrt ein Fortschritt');
    assert.equal(cmp([75, 10], [80, 10]), 'down');

    // 8. Gleiche Last, ein Satz weniger: Der Schnitt je Satz steigt, stärker war die Einheit deshalb nicht
    const more = (kg, a, b) => compareExercisePerf(summarizeExerciseSets(a.map((x) => mkSet(kg, x))), summarizeExerciseSets(b.map((x) => mkSet(kg, x))), 'kg');
    assert.deepEqual([more(80, [10, 9], [10, 9, 7]).status, more(80, [10, 9], [10, 9, 7]).badge], ['down', '−27 % Vol.']);
    assert.equal(more(80, [10], [10, 9, 8]).badge, '−63 % Vol.');
    const best = more(80, [13], [10, 9]);                    // weniger Sätze, aber der beste ist besser geworden
    assert.deepEqual([best.status, best.badge, best.scope], ['up', '+3 Wdh.', 'top']);
    assert.equal(more(0, [10], [10, 9]).status, 'down', 'auch ohne Zusatzgewicht');
    const avg = { ...summarizeExerciseSets([mkSet(80, 15)]), sets: [], totalEffReps: 14.5, topEffReps: 14.5, totalVolume: 1160, avgSetVolume: 1160 };
    assert.equal(compareExercisePerf(summarizeExerciseSets([mkSet(80, 15)]), avg, 'kg').badge, '+0,5 Wdh.', 'halbe Wiederholung aus einem Schnitt ist kein Partial');
    // Weniger Gewicht, aber der beste Satz ist klar stärker (90 → 96,7 kg Maximum): wie beim Bestwert ein Fortschritt
    const sets = (l) => summarizeExerciseSets(l.map((x) => mkSet(...x)));
    const lighter = compareExercisePerf(sets([[72.5, 10], [72.5, 5]]), sets([[80, 5], [80, 5], [80, 5]]), 'kg');
    assert.deepEqual([lighter.status, lighter.badge, lighter.scope], ['up', '+5 Wdh.', 'top']);
    // Der beste Satz ist nicht der schwerste: Die Zeile zeigt dann die beiden Sätze, um die es geht
    const backoff = compareExercisePerf(sets([[95, 5], [90, 11]]), sets([[100, 5], [90, 8], [90, 8]]), 'kg');
    assert.deepEqual([backoff.status, backoff.badge, backoff.scope, backoff.labels], ['up', '+6 Wdh.', 'top', ['100 × 5', '90 × 11']]);
    const gleicheLast = compareExercisePerf(sets([[100, 2], [80, 13]]), sets([[100, 2], [80, 10], [80, 8]]), 'kg');
    assert.deepEqual([gleicheLast.status, gleicheLast.badge, gleicheLast.labels], ['up', '+3 Wdh.', ['80 × 10', '80 × 13']]);
    // Schwerster Satz besser (80 × 3 → 82,5 × 4), der beste aber klar schwächer: kein „−1 Wdh.“, sondern die Sätze, an denen es liegt
    const heavier = compareExercisePerf(sets([[82.5, 4], [55, 11], [40, 15]]), sets([[67.5, 15], [80, 3]]), 'kg');
    assert.deepEqual([heavier.status, heavier.badge, heavier.labels], ['down', 'schwächer', ['67,5 × 15', '82,5 × 4']]);
    // Neue Höchstlast, aber der beste Satz ist kaum anders: „100 × 3 → 102,5 × 4 gleich“ widerspräche sich
    const still = compareExercisePerf(sets([[102.5, 4]]), sets([[90, 10], [100, 3]]), 'kg');
    assert.deepEqual([still.status, still.labels], ['same', ['90 × 10', '102,5 × 4']]);
    assert.equal(compareExercisePerf(sets([[82.5, 8]]), sets([[80, 8]]), 'kg').labels, null, 'sonst steht der schwerste Satz da');
    // In jedem Fall gilt: 2,5 % mehr geschätztes Maximum ist nie „gleich“ oder „schwächer“
    let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const zufall = () => sets(Array.from({ length: 1 + rnd(4) }, () => [40 + rnd(24) * 2.5, 3 + rnd(13)]));
    for (let n = 0; n < 4000; n++) {
      const [a, b] = [zufall(), zufall()];
      // „+3 Wdh., bester Satz“ passt immer genau zu den beiden gezeigten Sätzen
      const c = compareExercisePerf(a, b, 'kg'); const m = c.scope === 'top' && /^([+−])([\d,]+) Wdh\.$/.exec(c.badge);
      if (m) {
        const [vor, nach] = (c.labels || [b.topLabel, a.topLabel]).map((t) => Number(t.split(' × ')[1]));
        assert.equal(nach - vor, Number(m[2].replace(',', '.')) * (m[1] === '+' ? 1 : -1), `${vor} → ${nach}: ${c.badge}`);
      }
      // Nie „gleich“ oder schwächer, wenn der zweite gezeigte Satz mehr Gewicht und mehr Wiederholungen hat, und umgekehrt
      const [x, y] = (c.labels || [b.topLabel, a.topLabel]).map((t) => t.split(' × ').map((n) => Number(n.replace(',', '.'))));
      if (y[0] > x[0] && y[1] > x[1]) assert.equal(c.status, 'up', `${x} → ${y}: ${c.badge}`);
      if (y[0] < x[0] && y[1] < x[1]) assert.notEqual(c.status, 'same', `${x} → ${y}: ${c.badge}`);
      if (a.bestE1rm >= b.bestE1rm * 1.0251) assert.equal(compareExercisePerf(a, b, 'kg').status, 'up', `${a.bestE1rm} gegen ${b.bestE1rm}`);
    }
    for (const base of [[10, 9, 7], [10, 10], [8, 8, 8, 8], [12]]) for (const cur of [[10, 9], [10], [9, 9, 9], [7, 7, 6], [10, 5, 5], [12, 12], [13]]) {
      const c = more(80, cur, base);
      if (/Vol/.test(c.badge)) assert.equal(c.badge[0] === '+', c.volPct > 0, `${base} → ${cur}: ${c.badge}, Volumen ${c.volPct} %`);
      if (c.status === 'up') assert.ok(c.volPct > 0 || c.topRepDiff > 0, `${base} → ${cur}`);
      assert.doesNotMatch(c.badge, /[+−]-/);
    }
  });

  test('Körpergewicht-Übungen: Zusatz und Wiederholungen entscheiden, nicht die Waage (4 Beispiele, Schnitt, Unterstützung)', () => {
    const bw = (base, extra, reps) => ({ ...mkSet(base + extra, reps), bwBase: base, bwExtra: extra });
    const sum = (base, extra, list) => summarizeExerciseSets(list.map((r) => bw(base, extra, r)));
    const cmp = (a, b) => compareExercisePerf(sum(...a), sum(...b), 'kg');
    const was = [81.5, 0, [10, 9, 8]];
    assert.deepEqual([cmp([82, 0, [10, 7, 6]], was).status, cmp([82, 0, [10, 7, 6]], was).badge], ['down', '−4 Wdh.']);
    assert.equal(cmp([83, 0, [9, 6, 4]], was).status, 'down');
    assert.deepEqual([cmp([81, 0, [11, 10, 8]], was).status, cmp([81, 0, [11, 10, 8]], was).badge], ['up', '+2 Wdh.']);
    assert.equal(cmp([78.5, 0, [10, 9, 8]], was).status, 'same');
    // Mehr oder weniger Zusatz gilt wie jede andere Last, auch wenn die Gesamtlast in die andere Richtung geht
    const more = cmp([79, 2.5, [10, 9, 8]], was);
    assert.deepEqual([more.status, more.badge], ['up', '+2,5 kg']);
    assert.equal(cmp([85, -20, [8, 8]], [80, -15, [8, 8]]).status, 'down', 'mehr Unterstützung');
    assert.equal(cmp([78, -15, [8, 8]], [80, -20, [8, 8]]).badge, '+5 kg', 'weniger Unterstützung');
    // Angezeigt wird, was verglichen wird: das Zusatzgewicht
    assert.deepEqual([sum(89.9, 5, [8]), sum(82, 0, [8]), sum(82, -15, [8])].map((x) => x.topLabel), ['+5 kg × 8', 'Körpergewicht × 8', '−15 kg × 8']);
    // Schnitt aus vier Wochen mit verschiedenem Körpergewicht
    const dips = (id, date, base, reps) => mkSess(id, date, 'sp', 'Push', [{ exerciseId: 'd', machineId: 'm', sets: reps.map((r) => bw(base, 5, r)) }]);
    const all = [dips('a', '2026-11-02', 80, [8, 8]), dips('b', '2026-11-09', 84, [8, 8]), dips('c', '2026-11-16', 82, [8, 8]), dips('z', '2026-11-23', 86, [8, 8])];
    const item = (mode, list = all) => computeWeekReview({ sessions: list, today: '2026-11-25', compareMode: mode }).sessionGroups[0].items[0];
    for (const mode of ['prev', 'avg4']) assert.deepEqual([item(mode).status, item(mode).isWeightPR], ['same', false], mode);
    assert.equal(item('avg4').base.topLabel, 'Ø +5 kg × 8');
    assert.equal(item('prev').base.maxWeight, 87, 'gezeigt wird die echte Gesamtlast');
    // Bestwerte: gleicher Zusatz nur mit mehr Wiederholungen, „schwerster Satz“ nur mit mehr Zusatz
    const pr = (base, extra, reps, earlierSets = []) => detectSetPR({ sessions: all, exerciseId: 'd', machineId: 'm', set: { ...bw(base, extra, reps), completed: true }, earlierSets });
    assert.equal(pr(90, 5, 5).isPR, false, 'schwerer gewogen, weniger Wiederholungen');
    assert.equal(pr(90, 5, 8).isPR, false);
    assert.deepEqual([pr(78, 5, 9).isE1rmPR, pr(78, 5, 9).isWeightPR], [true, false], 'leichter gewogen, eine Wiederholung mehr');
    assert.equal(pr(78, 7.5, 3).isWeightPR, true);
    assert.deepEqual(sessionPRs(all, all[3]), []);
    const best = dips('z', '2026-11-23', 78, [9]);
    assert.deepEqual(sessionPRs([...all.slice(0, 3), best], best).map((x) => [x.kind, x.weight, x.reps]), [['e1rm', 83, 9]]);
  });

  test('Gleiche Last: Ein stärkerer bester Satz heißt nie „schwächer“, ein weggelassener Satz nie „stärker“', () => {
    const cmp = (a, b) => compareExercisePerf(summarizeExerciseSets(a.map((x) => mkSet(...x))), summarizeExerciseSets(b.map((x) => mkSet(...x))), 'kg');
    const at80 = (list) => list.map((r) => [80, r]);
    const res = (c) => [c.status, c.badge, c.scope];
    assert.deepEqual(res(cmp(at80([12, 7, 5]), at80([10, 9, 7]))), ['up', '+2 Wdh.', 'top']);
    assert.deepEqual(res(cmp(at80([12, 8, 6]), at80([10, 9, 7]))), ['up', '+2 Wdh.', 'top']);
    assert.deepEqual(res(cmp([[100, 6], [100, 5], [100, 5]], [[100, 5], [90, 8], [90, 8]])), ['up', '+1 Wdh.', 'top']);
    assert.equal(cmp(at80([8, 8, 8]), at80([10, 7, 7])).status, 'down', 'bester Satz schwächer, Volumen nicht gestiegen');
    assert.equal(cmp(at80([9, 9, 9, 9]), at80([10, 9])).status, 'up', 'Volumen gestiegen');
    assert.deepEqual(res(cmp(at80([10, 9]), at80([10, 9, 7]))), ['down', '−27 % Vol.', 'sum']);
    // Alle Kombinationen: Bestwert beim Maximum und „schwächer“ schließen sich aus, Text und Urteil passen zusammen
    for (let a = 5; a <= 14; a++) for (let b = 4; b <= a; b++) for (let c = 5; c <= 14; c++) for (let d = 4; d <= c; d++) {
      const x = cmp(at80([a, b]), at80([c, d]));
      if (a > c) assert.notEqual(x.status, 'down', `${c}/${d} → ${a}/${b}`);
      if (x.badge[0] === '+') assert.equal(x.status, 'up');
      if (x.badge[0] === '−') assert.equal(x.status, 'down');
    }
  });

  test('Schnitt der 4 Wochen: Nach einer Pause ist eine alte Übung nicht „Neu“', () => {
    const lat = (id, date, w) => mkSess(id, date, 'day_tue_pull', 'Dienstag – Pull', [{ exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(w, 10)] }]);
    const rev = computeWeekReview({ sessions: [lat('a', '2026-09-01', 11), lat('b', '2026-12-08', 12)], exercises: INITIAL_EXERCISES, machines: INITIAL_MACHINES, splits: INITIAL_SPLITS, today: '2026-12-11', targetMonday: '2026-12-07', compareMode: 'avg4' });
    const it = rev.sessionGroups[0].items[0];
    assert.deepEqual([it.status, it.badge], ['no_baseline', 'nach Pause']);
  });

  test('Nachhol-Erkennung (Mo verpasst → Mi nachgeholt) & fairer Zwischenstand', () => {
    const today = '2026-12-11'; // Freitag in KW 50 (Mo = 2026-12-07)
    const sessions = [
      // Vorwoche (KW 49): Mo Push + Di Pull
      mkSess('w49_mon', '2026-11-30', 'day_mon_push', 'Montag – Push', [
        { exerciseId: 'ex_chest_press', machineId: 'm_cp_2', sets: [mkSet(80, 10), mkSet(80, 10)] },
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(10, 8), mkSet(10, 8)] }
      ]),
      mkSess('w49_tue', '2026-12-01', 'day_tue_pull', 'Dienstag – Pull', [
        { exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(12, 10), mkSet(12, 10)] }
      ]),
      // KW 50: Montag geskippt, am Mittwoch Push nachgeholt! Dienstag Pull normal. Do/Fr noch offen
      { id: 'w50_skip', date: '2026-12-07', timestamp: 100, splitId: 'day_mon_push', splitName: 'Montag – Push', isRestDay: true, skipKind: 'skip', entries: [] },
      mkSess('w50_tue', '2026-12-08', 'day_tue_pull', 'Dienstag – Pull', [
        { exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(12, 11), mkSet(12, 10)] }
      ]),
      mkSess('w50_wed', '2026-12-09', 'day_mon_push', 'Montag – Push', [
        { exerciseId: 'ex_chest_press', machineId: 'm_cp_2', sets: [mkSet(85, 8), mkSet(85, 8)] },
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(10, 8), mkSet(10, 8)] }
      ])
    ];

    const rev = computeWeekReview({
      sessions,
      exercises: INITIAL_EXERCISES,
      machines: INITIAL_MACHINES,
      splits: INITIAL_SPLITS,
      today,
      compareMode: 'prev'
    });

    assert.equal(rev.targetWeek, 50);
    assert.equal(rev.isPartial, true);
    const pushPlan = rev.plan.items.find((p) => p.splitId === 'day_mon_push');
    assert.equal(pushPlan.status, 'catchup');
    assert.equal(pushPlan.note, 'Mi nachgeholt');
    const legsPlan = rev.plan.items.find((p) => p.splitId === 'day_thu_legs');
    assert.equal(legsPlan.status, 'open_catchup');
    const friPlan = rev.plan.items.find((p) => p.splitId === 'day_fri_shoulders_arms');
    assert.equal(friPlan.status, 'pending');

    assert.equal(rev.totals.upCount, 2); // Brustpresse (+5 kg) & Latzug (+1 Wdh.)
    assert.equal(rev.totals.sameCount, 1); // Schulterdrücken (Stabil)
    assert.equal(rev.totals.downCount, 0);
    assert.equal(rev.totals.heavierCount, 1);
    assert.equal(rev.totals.weightPrCount, 1);

    const wedGroup = rev.sessionGroups.find((g) => g.sessionId === 'w50_wed');
    assert.equal(wedGroup.status, 'catchup');
    assert.match(wedGroup.catchupLabel, /Mi nachgeholt/);
    const legsMuscle = rev.muscleRows.find((r) => r.id === 'Beine');
    assert.equal(legsMuscle, undefined, 'Beine wurden weder in KW 49 noch KW 50 trainiert');
  });

  test('Split-Zuordnung trennt gleiche Übung in zwei verschiedenen Splits, Modi Vorwoche / Ø 4 Wo. / KW wählen', () => {
    const today = '2026-12-11'; // KW 50
    const sessions = [
      // KW 16 (April) – nur Latzug, KEIN Schulterdrücken
      mkSess('w16_tue', '2026-04-14', 'day_tue_pull', 'Dienstag – Pull', [
        { exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(10, 10), mkSet(10, 10)] }
      ]),
      // KW 46 (4 Wochen vorher)
      mkSess('w46_mon', '2026-11-09', 'day_mon_push', 'Montag – Push', [
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(10, 8), mkSet(10, 8)] }
      ]),
      // KW 48 (2 Wochen vorher) – Push & Schultern/Arme mit unterschiedlichen Vorwerten
      mkSess('w48_mon', '2026-11-23', 'day_mon_push', 'Montag – Push', [
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(10, 9), mkSet(10, 8)] }
      ]),
      mkSess('w48_fri', '2026-11-27', 'day_fri_shoulders_arms', 'Freitag – Schultern & Arme', [
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(12, 10), mkSet(12, 10)] }
      ]),
      // KW 49 (Vorwoche) – Push fehlte, nur Pull vorhanden
      mkSess('w49_tue', '2026-12-01', 'day_tue_pull', 'Dienstag – Pull', [
        { exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(11, 10), mkSet(11, 10)] }
      ]),
      // KW 50 – Push + Pull + Schultern/Arme
      mkSess('w50_mon', '2026-12-07', 'day_mon_push', 'Montag – Push', [
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(10, 10), mkSet(10, 9)] }
      ]),
      mkSess('w50_tue', '2026-12-08', 'day_tue_pull', 'Dienstag – Pull', [
        { exerciseId: 'ex_lat_pulldown', machineId: 'm_lp_1', sets: [mkSet(12, 10), mkSet(12, 10)] }
      ]),
      mkSess('w50_fri', '2026-12-11', 'day_fri_shoulders_arms', 'Freitag – Schultern & Arme', [
        { exerciseId: 'ex_shoulder_press', machineId: 'm_sp_1', sets: [mkSet(12, 9), mkSet(12, 9)] }
      ])
    ];

    // 1. Vorwoche: Mo-Push fällt für denselben Split auf KW 48 zurück (isFallback: true), Fr auf KW 48 Fr!
    const prevRev = computeWeekReview({ sessions, exercises: INITIAL_EXERCISES, machines: INITIAL_MACHINES, splits: INITIAL_SPLITS, today, compareMode: 'prev' });
    const monSp = prevRev.sessionGroups.find((g) => g.sessionId === 'w50_mon').items[0];
    const friSp = prevRev.sessionGroups.find((g) => g.sessionId === 'w50_fri').items[0];
    assert.equal(monSp.baseSource.isFallback, true);
    assert.equal(monSp.baseSource.sourceLabel, 'KW 48');
    assert.equal(monSp.status, 'up'); // 10×9,8 → 10×10,9
    assert.equal(friSp.baseSource.sourceLabel, 'KW 48');
    assert.equal(friSp.status, 'down'); // 12×10,10 → 12×9,9

    // 2. Ø 4 Wo.: KW 47 & KW 49 ohne Push verwässern Mo-Push nicht (nur KW 46 & KW 48 = 2 aktive Wochen)
    const avgRev = computeWeekReview({ sessions, exercises: INITIAL_EXERCISES, machines: INITIAL_MACHINES, splits: INITIAL_SPLITS, today, compareMode: 'avg4' });
    const monAvg = avgRev.sessionGroups.find((g) => g.sessionId === 'w50_mon').items[0];
    assert.equal(monAvg.baseSource.sampleWeeks, 2);
    assert.equal(monAvg.status, 'up');

    // 3. KW wählen: strikt KW 16 vs KW 50 (kein Rückfall für Schulterdrücken)
    const weeks = listAvailableWeeks(sessions, today);
    const kw16 = weeks.find((w) => w.week === 16);
    assert.ok(kw16);
    const kwRev = computeWeekReview({
      sessions, exercises: INITIAL_EXERCISES, machines: INITIAL_MACHINES, splits: INITIAL_SPLITS,
      today, compareMode: 'week', compareMonday: kw16.monday
    });
    assert.equal(kwRev.compareWeekNum, 16);
    const tueKw16 = kwRev.sessionGroups.find((g) => g.sessionId === 'w50_tue').items[0];
    const monKw16 = kwRev.sessionGroups.find((g) => g.sessionId === 'w50_mon').items[0];
    assert.equal(tueKw16.status, 'up');
    assert.equal(tueKw16.badge, '+2 Pin');
    assert.equal(monKw16.status, 'no_baseline');
    assert.equal(monKw16.badge, 'Nicht in KW 16');
  });

  test('Leere Woche liefert sauberen Leerzustand ohne NaN', () => {
    const rev = computeWeekReview({
      sessions: [],
      exercises: INITIAL_EXERCISES,
      machines: INITIAL_MACHINES,
      splits: INITIAL_SPLITS,
      today: '2026-12-11'
    });
    assert.equal(rev.totals.workouts, 0);
    assert.equal(rev.totals.compKgDelta, 0);
    assert.equal(rev.totals.compKgPct, null);
    assert.equal(rev.muscleRows.length, 0);
  });
});

describe('Körpergewicht-Übungen (Basis, Prozent, Kleidung & Gürtel)', () => {
  test('DEFAULT-Konstanten und calcBodyweightBase rechnen Basis inklusive Kleidung, optionalem Gürtel und variablem Anteil', () => {
    assert.equal(DEFAULT_BW_PCT, 100);
    assert.equal(DEFAULT_BW_CLOTHING_KG, 1.5);
    assert.equal(BW_BELT_KG, 1);

    // 80 kg, 100 %, Standard-Kleidung (1,5 kg), ohne Gürtel -> 81,5 kg
    const baseStd = calcBodyweightBase(80, { enabled: true, pct: 100, clothingKg: 1.5, belt: false });
    assert.equal(baseStd.hasBodyKg, true);
    assert.equal(baseStd.gearKg, 1.5);
    assert.equal(baseStd.rawTotalKg, 81.5);
    assert.equal(baseStd.baseKg, 81.5);

    // 80 kg, 100 %, mit Gürtel (+1 kg) -> 82,5 kg
    const baseBelt = calcBodyweightBase(80, { enabled: true, pct: 100, clothingKg: 1.5, belt: true });
    assert.equal(baseBelt.gearKg, 2.5);
    assert.equal(baseBelt.rawTotalKg, 82.5);
    assert.equal(baseBelt.baseKg, 82.5);

    // Push-Ups mit variabler Prozentangabe (z. B. 65 % oder 68,5 % mit individueller Kleidung)
    const push65 = calcBodyweightBase(80, { enabled: true, pct: 65, clothingKg: 1.5, belt: false });
    assert.equal(push65.rawTotalKg, 81.5);
    assert.equal(push65.baseKg, 53);

    const pushCustom = calcBodyweightBase(80, { enabled: true, pct: 68.5, clothingKg: 0.7, belt: false });
    assert.equal(pushCustom.rawTotalKg, 80.7);
    assert.equal(pushCustom.baseKg, 55.3);

    // Ohne hinterlegtes Körpergewicht kein falscher Basiswert
    const missing = calcBodyweightBase(null, { enabled: true, pct: 100, clothingKg: 1.5, belt: false });
    assert.equal(missing.enabled, true);
    assert.equal(missing.hasBodyKg, false);
    assert.equal(missing.baseKg, null);
  });

  test('calcBodyweightTotal addiert Zusatzgewicht, lässt 0 und Entlastung zu und verhindert negative Lasten', () => {
    assert.equal(calcBodyweightTotal(81.5, 10), 91.5);
    assert.equal(calcBodyweightTotal(81.5, 0), 81.5);
    assert.equal(calcBodyweightTotal(81.5, -15), 66.5);
    assert.equal(calcBodyweightTotal(50, -80), 0);
  });

  test('resolveBwConfig vererbt Übungs-Einstellungen, erlaubt Geräte-Überschreibungen und schaltet bei Pin aus', () => {
    const exOn = { id: 'e1', bodyweight: true, bwPct: 100, bwClothingKg: 1.5, bwBelt: false };
    const exOff = { id: 'e2' };

    const machInherit = { id: 'm1', exerciseId: 'e1', unit: 'kg' };
    const machOff = { id: 'm2', exerciseId: 'e1', unit: 'kg', bodyweight: false };
    const machCustom = { id: 'm3', exerciseId: 'e2', unit: 'kg', bodyweight: true, bwPct: 65, bwClothingKg: 1, bwBelt: false };
    const machPin = { id: 'm4', exerciseId: 'e1', unit: 'pin', bodyweight: true };

    const r1 = resolveBwConfig(exOn, machInherit);
    assert.equal(r1.enabled, true);
    assert.equal(r1.source, 'exercise');
    assert.equal(r1.pct, 100);

    const r2 = resolveBwConfig(exOn, machOff);
    assert.equal(r2.enabled, false);
    assert.equal(r2.source, 'machine');

    const r3 = resolveBwConfig(exOff, machCustom);
    assert.equal(r3.enabled, true);
    assert.equal(r3.source, 'machine');
    assert.equal(r3.pct, 65);
    assert.equal(r3.clothingKg, 1);

    const r4 = resolveBwConfig(exOn, machPin);
    assert.equal(r4.enabled, false);
    assert.equal(r4.source, 'pin');

    assert.deepEqual(readBwFields({ bodyweight: true, bwPct: '65', bwClothingKg: '1,5', bwBelt: true }), {
      enabled: true, pct: 65, clothingKg: 1.5, belt: true
    });
  });
});

describe('Sekundäre Muskelgruppen (0,5× Fractional Sets)', () => {
  test('computeMuscleHeatmap berechnet 0,5× Sätze, direkte/indirekte Trennung & Sub-Regionen', () => {
    const exercises = [
      { id: 'ex_incline', name: 'Schrägbankdrücken', category: 'Brust', secondaryCategories: ['Schultern', 'Trizeps'] },
      { id: 'ex_pull', name: 'Klimmzüge', category: 'Rücken', secondaryCategories: ['Schultern', 'Bizeps'] },
      { id: 'ex_hip', name: 'Hip Thrust', category: 'Po', secondaryCategories: ['Beine'] }
    ];
    const sessions = [{
      id: 's1', date: '2026-12-10', isRestDay: false,
      entries: [
        { exerciseId: 'ex_incline', sets: [{ weight: 60, reps: 10, type: 'normal' }, { weight: 60, reps: 10, type: 'normal' }, { weight: 60, reps: 10, type: 'normal' }] },
        { exerciseId: 'ex_pull', sets: [{ weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }] },
        { exerciseId: 'ex_hip', sets: [{ weight: 100, reps: 12, type: 'normal' }] }
      ]
    }];

    const hm = computeMuscleHeatmap({ sessions, exercises, machines: [], volumeTargets: {}, today: '2026-12-11', range: 'week' });

    assert.equal(hm.muscles.Brust.sets, 3);
    assert.equal(hm.muscles.Brust.directSets, 3);
    assert.equal(hm.muscles.Brust.indirectSets, 0);

    // Schultern: 3*0,5 (Brust->shoulders_front) + 2*0,5 (Rücken->shoulders_back) = 2,5
    assert.equal(hm.muscles.Schultern.sets, 2.5);
    assert.equal(hm.muscles.Schultern.directSets, 0);
    assert.equal(hm.muscles.Schultern.indirectSets, 2.5);
    assert.equal(hm.subSets.shoulders_front, 1.5);
    assert.equal(hm.subSets.shoulders_back, 1);

    assert.equal(hm.muscles.Trizeps.sets, 1.5);
    assert.equal(hm.muscles.Trizeps.topExercises[0].name, 'Schrägbankdrücken');
    assert.equal(hm.muscles.Trizeps.topExercises[0].indirect, 1.5);

    assert.equal(hm.muscles.Bizeps.sets, 1);
    assert.equal(hm.muscles.Po.sets, 1);
    assert.equal(hm.muscles.Beine.sets, 0.5);
    assert.equal(hm.subSets.legs_back, 0.5);
  });

  test('computeWeekReview und buildRecapData zählen 0,5× pro Sekundärmuskel ohne Gesamt-Sätze aufzublähen', () => {
    const exercises = [
      { id: 'ex_bench', name: 'Bankdrücken', category: 'Brust', secondaryCategories: ['Trizeps', 'Schultern'] }
    ];
    const curSess = {
      id: 'cur1', date: '2026-12-10', splitId: 'push', splitName: 'Push', isRestDay: false,
      entries: [{ exerciseId: 'ex_bench', sets: [{ weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }, { weight: 80, reps: 8, type: 'normal' }] }]
    };
    const prevSess = {
      id: 'prev1', date: '2026-12-03', splitId: 'push', splitName: 'Push', isRestDay: false,
      entries: [{ exerciseId: 'ex_bench', sets: [{ weight: 75, reps: 8, type: 'normal' }, { weight: 75, reps: 8, type: 'normal' }] }]
    };

    const rev = computeWeekReview({
      sessions: [curSess, prevSess],
      exercises,
      machines: [],
      splits: [{ id: 'push', name: 'Push', isRest: false, items: [{ exerciseId: 'ex_bench' }] }],
      today: '2026-12-11',
      compareMode: 'prev'
    });
    assert.equal(rev.totals.totalWeekSets, 3);
    const tri = rev.muscleRows.find((r) => r.id === 'Trizeps');
    assert.equal(tri.curSets, 1.5);
    assert.equal(tri.baseSets, 1);
    assert.equal(tri.delta, 0.5);

    const recap = buildRecapData({ session: curSess, sessions: [curSess], exercises, machines: [] });
    assert.equal(recap.sets, 3);
    assert.deepEqual(recap.muscles, [
      { name: 'Brust', sets: 3 },
      { name: 'Trizeps', sets: 1.5 },
      { name: 'Schultern', sets: 1.5 }
    ]);
  });
});
