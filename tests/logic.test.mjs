/**
 * IRONLOG – Logik-Tests ohne Browser.
 * Start:  node --test tests/logic.test.mjs      (oder: npm test)   · benötigt Node 18+ und keine weiteren Pakete
 *
 * Die App wird aus index.html geladen (tests/harness.mjs) und gibt ihre reinen Funktionen über
 * window.__IRONLOG_TEST__ heraus. Datum ist fest: Mo., 30.11.2026, 12:00 Uhr (Berlin).
 */
process.env.TZ = 'Europe/Berlin';

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadApp } from './harness.mjs';
import UEBUNGSNAMEN from './uebungsnamen.mjs';

const NOW = Date.UTC(2026, 10, 30, 11, 0, 0);          // 30.11.2026 12:00 MEZ (Montag)
const TODAY = '2026-11-30';
const app = loadApp({ now: NOW });
/** Vergleicht Objekte aus der App-VM (anderer Realm) nach Inhalt. */
const same = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
const near = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, msg || `${a} ≈ ${b}`);

/** Abgeschlossene Trainingseinheit an einem Datum. */
function session(date, { rest = false, id = `s-${date}` } = {}) {
  return app.normSession({
    id, date, splitId: 'sp1', splitName: rest ? 'Pausentag' : 'Push', isRestDay: rest,
    entries: rest ? [] : [{ exerciseId: 'ex1', machineId: 'm1', sets: [{ weight: 80, reps: 8, completed: true }] }]
  });
}
function setSessions(list) {
  // Die App hält S.sessions immer neueste zuerst (sortSessions) – Tests bilden das nach
  app.S.sessions = list.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || b.timestamp - a.timestamp);
  app.Idx.touch();
}

describe('Grundlagen', () => {
  test('Build-Kennung ist in index.html, Meta-Tag und sw.js gleich', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    const meta = html.match(/<meta name="ironlog-build" content="([^"]+)">/)[1];
    const swBuild = sw.match(/const BUILD = '([^']+)'/)[1];
    assert.equal(meta, app.APP_BUILD);
    assert.equal(swBuild, app.APP_BUILD);
  });
  test('feste Testzeit greift', () => {
    assert.equal(app.todayIso(), TODAY);
    assert.equal(app.addDays(TODAY, -30), '2026-10-31');
    assert.equal(app.addDays('2026-03-28', 2), '2026-03-30');   // über die Zeitumstellung hinweg
  });
  test('Zahlen mit Komma und Punkt', () => {
    assert.equal(app.parseNum('82,5'), 82.5);
    assert.deepEqual([app.parseNum('+7,5'), app.parseNum('+'), app.parseNum('+-3'), app.parseNum('-10')], [7.5, null, null, -10]);
    assert.equal(app.parseNum('82.5'), 82.5);
    assert.deepEqual([app.parseNum('+7,5'), app.parseNum('+'), app.parseNum('+-3'), app.parseNum('-10')], [7.5, null, null, -10]);
    assert.equal(app.parseNum(''), null);
    assert.equal(app.parseNum('abc'), null);
  });
});

describe('Trainingslogik', () => {
  test('Wiederholungen mit Partials', () => {
    assert.equal(app.effectiveReps(8, 2), 9);
    assert.equal(app.effectiveReps(0, 4), 0);
  });
  test('1RM-Schätzung (Brzycki bis 10, darüber Epley)', () => {
    assert.equal(app.calcE1RM(100, 1), 100);
    near(app.calcE1RM(100, 10), 100 * 36 / 27, 1e-9);
    near(app.calcE1RM(100, 12), 140, 1e-9);
    assert.equal(app.calcE1RM(0, 8), 0);
  });
  test('Volumen inklusive Dropsets', () => {
    assert.equal(app.calcSetVolume({ weight: 50, reps: 10 }), 500);
    assert.equal(app.calcSetVolume({ weight: 50, reps: 10, type: 'dropset', drops: [{ weight: 30, reps: 8 }, { weight: 0, reps: 5 }] }), 740);
  });
  test('Einheiten-Normalisierung verwirft Ungültiges', () => {
    assert.equal(app.normSession({ date: TODAY }), null);
    assert.equal(app.normSession({ id: 'x', date: '30.11.2026' }), null);
    const s = session(TODAY);
    assert.equal(s.entries.length, 1);
    assert.equal(app.isWorkoutSession(s), true);
    assert.equal(app.isWorkoutSession(session(TODAY, { rest: true })), false);
  });
  test('Wochentage aus dem Namen des Trainingstags', () => {
    assert.deepEqual([...app.weekdaysInName('Montag – Push')], [1]);
    assert.deepEqual([...app.weekdaysInName('Di/Do – Pull')].sort(), [2, 4]);
    assert.equal(app.weekdaysInName('Beine').size, 0);
  });
});

describe('Trainings-Timer', () => {
  test('laufender Timer: gespeicherte + laufende Sekunden', () => {
    const d = { timerElapsed: 600, timerStartedAt: NOW - 60000 };
    assert.equal(app.draftElapsedSec(d), 660);
  });
  test('pausierter Timer zählt nicht weiter', () => {
    assert.equal(app.draftElapsedSec({ timerElapsed: 125 }), 125);
  });
  test('vergessener Timer wird bei 3:30 h gestoppt', () => {
    const d = { timerElapsed: 0, timerStartedAt: NOW - 4 * 3600 * 1000 };
    assert.equal(app.capForgottenTimer(d), true);
    assert.equal(d.timerElapsed, app.MAX_TIMER_SEC);
    assert.equal(d.timerStartedAt, undefined);
    assert.equal(app.capForgottenTimer({ timerElapsed: 100, timerStartedAt: NOW - 1000 }), false);
  });
  test('Abschließen vergessen: die Trainingszeit endet beim letzten Haken', () => {
    const start = NOW - 20 * 3600 * 1000;
    const d = (mehr, at) => ({ timerStartedAt: start, entries: [{ sets: at.map((x) => ({ completed: true, at: x })) }], ...mehr });
    const a = d({}, [start, start + 47 * 60000]);
    app.capForgottenTimer(a);
    assert.equal(a.timerElapsed, 47 * 60);
    const b = d({ timerElapsed: 1800 }, [start - 60000]);
    app.capForgottenTimer(b);
    assert.equal(b.timerElapsed, 1800, 'nach dem letzten Haken nur fortgesetzt');
    const abend = NOW - 200 * 60000;
    const c = { timerStartedAt: abend, entries: [{ sets: [{ completed: true, at: abend }, { completed: true, at: abend + 60 * 60000 }] }] };
    app.capForgottenTimer(c);
    assert.equal(c.timerIdle, true, 'der nächste Haken lässt sie weiterlaufen');
    assert.equal(c.timerElapsed, 3600, 'auch am selben Abend, wenn 90 Minuten nichts mehr kam');
    const e = { timerStartedAt: abend, entries: [{ sets: [{ completed: true, at: NOW - 80 * 60000 }] }] };
    assert.equal(app.capForgottenTimer(e), false, 'nach 80 Minuten läuft die Zeit weiter');
  });
  test('Anzeigeformat', () => {
    assert.equal(app.fmtTimer(65), '01:05');
    assert.equal(app.fmtTimer(3725), '1:02:05');
    assert.equal(app.fmtTimer(-5), '00:00');
  });
});

describe('Plan- und Backup-Normalisierung', () => {
  const base = () => ({
    app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION,
    data: {
      exercises: [{ id: 'ex1', name: 'Bankdrücken', category: 'Brust' }],
      machines: [{ id: 'm1', exerciseId: 'ex1', name: 'Langhantel', unit: 'kg' }],
      splits: [{ id: 'sp1', order: 1, name: 'Montag – Push', items: [{ exerciseId: 'ex1', targetSets: 3 }, { exerciseId: 'fehlt', targetSets: 2 }] }],
      sessions: [session('2026-11-23'), { id: 'kaputt' }]
    }
  });
  test('ungültige Eingaben werden abgelehnt', () => {
    assert.equal(app.parseBackup('').ok, false);
    assert.equal(app.parseBackup('{kein json').ok, false);
    assert.equal(app.parseBackup(JSON.stringify({ data: { exercises: [] } })).ok, false);
    const noPlan = base(); noPlan.data.splits = [];
    assert.equal(app.parseBackup(JSON.stringify(noPlan)).ok, false);
  });
  test('Plan: Übungen ohne Stammdaten fallen heraus, kaputte Einheiten werden gezählt', () => {
    const r = app.parseBackup(JSON.stringify(base()));
    assert.equal(r.ok, true);
    assert.equal(r.data.splits[0].items.length, 1);
    assert.equal(r.counts.sessions, 1);
    assert.equal(r.dropped, 1);
  });
  test('altes Backup ohne Ernährung lässt Ernährung unverändert', () => {
    const r = app.parseBackup(JSON.stringify(base()));
    assert.equal(r.data.nutrition, null);
    assert.equal(r.counts.nutriEntries, null);
  });
  test('Backup 2.2/2.3 ohne Gewicht lässt das Gewicht unverändert', () => {
    const b = base();
    b.data.nutrition = { foods: [], entries: [], goals: [] };
    const r = app.parseBackup(JSON.stringify(b));
    assert.notEqual(r.data.nutrition, null);
    assert.equal(r.data.nutrition.weights, null);
    assert.equal(r.counts.weights, null);
  });
  test('Export → Import ergibt denselben Bestand (inkl. Ernährung und Gewicht)', () => {
    const r = app.parseBackup(JSON.stringify(base()));
    Object.assign(app.S, { exercises: r.data.exercises, machines: r.data.machines, splits: r.data.splits, sessions: r.data.sessions });
    app.Nutri.foods = [app.normFood({ id: 'f1', name: 'Skyr', per100: { kcal: 63, protein: 11 } })];
    app.Nutri.log = [app.normNutriEntry({ id: 'n1', date: TODAY, time: '08:00', foodId: 'f1', name: 'Skyr', grams: 250, per100: { kcal: 63, protein: 11 } })];
    app.Nutri.goals = app.normGoalList([{ from: TODAY, kcal: 2600, protein: 160 }]);
    app.Nutri.weights = app.normWeightList([{ date: TODAY, kg: 80.4 }]);
    app.Nutri.profile = app.normBodyProfile({ heightCm: 182, sex: 'm' });
    app.Nutri.loaded = true;
    const payload = app.buildBackupPayload();
    const again = app.parseBackup(JSON.stringify(payload));
    assert.equal(again.ok, true);
    assert.equal(again.counts.sessions, 1);
    assert.equal(again.counts.foods, 1);
    assert.equal(again.counts.nutriEntries, 1);
    assert.equal(again.counts.weights, 1);
    assert.equal(again.data.nutrition.goals[0].kcal, 2600);
    assert.equal(again.data.nutrition.weights[0].kg, 80.4);
    same(again.data.nutrition.profile, { heightCm: 182, sex: 'm' });
  });
  test('Backup ohne Körperprofil lässt das Profil unverändert', () => {
    const b = base();
    b.data.nutrition = { foods: [], entries: [], goals: [], weights: [] };
    const r = app.parseBackup(JSON.stringify(b));
    assert.equal(r.data.nutrition.profile, null);
  });
});

describe('Ernährung: Summen und Normalisierung', () => {
  test('Werte eines Eintrags und Tagessumme', () => {
    const per100 = { kcal: 380, carbs: 6, protein: 78, fat: 5, fiber: 1 };
    const e1 = app.normNutriEntry({ id: 'a', date: TODAY, time: '07:00', name: 'Whey', grams: 30, per100 });
    const e2 = app.normNutriEntry({ id: 'b', date: TODAY, time: '12:00', name: 'Whey', grams: 45.5, per100 });
    near(app.entryValues(e1).kcal, 114);
    const sum = app.sumEntries([e1, e2]);
    near(sum.kcal, 114 + 172.9, 1e-9);
    near(sum.protein, 23.4 + 35.49, 1e-9);
  });
  test('Einträge ohne Menge oder mit falschem Datum werden verworfen; Zeit wird repariert', () => {
    assert.equal(app.normNutriEntry({ id: 'x', date: TODAY, grams: 0 }), null);
    assert.equal(app.normNutriEntry({ id: 'x', date: 'heute', grams: 10 }), null);
    assert.equal(app.normNutriEntry({ id: 'x', date: TODAY, grams: 10, time: '25:99' }).time, '12:00');
  });
  test('100-g-Werte werden begrenzt, Schnell-Gerichte (je Portion) nicht', () => {
    assert.equal(app.normFood({ id: 'f', name: 'Fehler', per100: { kcal: 1500 } }).per100.kcal, 900);
    assert.equal(app.normFood({ id: 'q', name: 'Döner', quick: true, per100: { kcal: 1150 } }).per100.kcal, 1150);
  });
});

test('Neue Übung: Die Muskelgruppe stimmt für alle üblichen Namen', () => {
  const falsch = Object.entries(UEBUNGSNAMEN).flatMap(([gruppe, namen]) => namen.filter((n) => app.inferCategory(n) !== gruppe).map((n) => `${n}: ${app.inferCategory(n)} statt ${gruppe}`));
  assert.deepEqual(falsch, []);
  assert.equal(app.inferCategory(''), 'Sonstiges');
});

test('Vorgezogenes Training: der Plan-Tag selbst ist dann ein Ruhetag', () => {
  app.S.splits = [app.normSplit({ id: 'sp1', order: 1, name: 'Montag – Push', items: [] }), app.normSplit({ id: 'sp2', order: 2, name: 'Donnerstag – Beine', items: [] })];
  app.S.draft = null;
  setSessions([]);
  assert.equal(app.isTrainingDay('2026-12-03'), true);
  setSessions(['2026-11-26', '2026-11-28'].map((d) => app.normSession({ ...session(d), splitId: 'sp2', splitName: 'Beine' })));
  // Ein Extra am Samstag hakt den Donnerstag nicht vorab ab. Erst wenn der leer blieb, war es vorgezogen.
  assert.equal(app.isTrainingDay('2026-12-03'), true, 'bleibt geplant, bis er vorbei ist');
  assert.equal(app.dayStatus('2026-12-03', '2026-12-03').kind, 'planned');
  assert.deepEqual([app.dayStatus('2026-12-03', '2026-12-04').kind, app.dayStatus('2026-12-03', '2026-12-04').by], ['madeup', '2026-11-28'], 'danach nicht offen');
  assert.equal(app.isTrainingDay(TODAY), true);
  setSessions([]);
});

describe('Ernährung: Ziel-Auflösung mit Trainingstagen', () => {
  beforeEach(() => {
    app.S.splits = [app.normSplit({ id: 'sp1', order: 1, name: 'Montag – Push', items: [] })];
    app.S.draft = null;
    app.Nutri.goals = app.normGoalList([
      { from: '2026-11-01', kcal: 2400, protein: 150 },
      { from: '2026-11-20', kcal: 2600, protein: 160, carbs: 280, trainOn: true, train: { kcal: 2900, protein: null } }
    ]);
    setSessions([session('2026-11-25'), session('2026-11-26', { rest: true })]);
  });
  test('Trainingstag: Einheit im Log, Ruhetag abgehakt, vergangener Tag ohne Log', () => {
    assert.equal(app.isTrainingDay('2026-11-25'), true);
    assert.equal(app.isTrainingDay('2026-11-26'), false);
    assert.equal(app.isTrainingDay('2026-11-27'), false);
  });
  test('heute ohne Log: Wochenplan entscheidet', () => {
    assert.equal(app.isTrainingDay(TODAY), true);                // Montag laut Plan
    assert.equal(app.isTrainingDay('2026-12-01'), false);        // Dienstag ohne Plan
    const old = app.S.splits;
    app.S.splits = [...old, { id: 'spR', order: 9, name: 'Dienstag – Pause', isRest: true, items: [], scheduleDays: [2] }];
    assert.equal(app.isTrainingDay('2026-12-01'), false, 'ein Pausentag im Plan ist kein Trainingstag');
    app.S.splits = old;
  });
  test('Ziel je Tag: Trainingstag-Werte, leere Felder übernehmen den Ruhetag', () => {
    const t = app.Nutri.goalFor('2026-11-25');
    assert.equal(t.trainDay, true);
    assert.equal(t.kcal, 2900);
    assert.equal(t.protein, 160);                                 // leer → Ruhetag-Wert
    assert.equal(t.carbs, 280);
    const r = app.Nutri.goalFor('2026-11-26');
    assert.equal(r.trainDay, false);
    assert.equal(r.kcal, 2600);
  });
  test('frühere Tage behalten ihr damaliges Ziel, davor gilt das erste', () => {
    assert.equal(app.Nutri.goalFor('2026-11-10').kcal, 2400);
    assert.equal(app.Nutri.goalFor('2026-10-01').kcal, 2400);
  });
  test('je Datum nur ein Ziel, sortiert', () => {
    const list = app.normGoalList([{ from: '2026-11-05', kcal: 1 }, { from: '2026-11-01', kcal: 2 }, { from: '2026-11-05', kcal: 3 }]);
    same(list.map((g) => [g.from, g.kcal]), [['2026-11-01', 2], ['2026-11-05', 3]]);
  });
});

describe('Ernährung: Kalorien-Grammgrenze und Netto-Analyse', () => {
  test('Grenze richtet sich nur nach Kalorien', () => {
    same(app.maxAmountForKcal(2600, 2000, 200), { state: 'ok', max: 300 });
    same(app.maxAmountForKcal(2600, 2000, 372), { state: 'ok', max: 161 });   // abgerundet
    same(app.maxAmountForKcal(2600, 2600, 200), { state: 'full', max: 0 });
    same(app.maxAmountForKcal(2600, 2800, 200), { state: 'full', max: 0 });
    same(app.maxAmountForKcal(null, 500, 200), { state: 'nogoal', max: null });
    same(app.maxAmountForKcal(2600, 500, 0), { state: 'nokcal', max: null });
    same(app.maxAmountForKcal(2600, 1400, 700, true), { state: 'ok', max: 1.7 });  // Portionen
  });
  test('Netto-Analyse: Brutto als Netto, Werte je 100 g', () => {
    const items = [
      { grams: '30', per100: { kcal: 380, carbs: 6, protein: 78, fat: 5, fiber: 1 } },
      { grams: '300', per100: { kcal: 47, carbs: 4.9, protein: 3.4, fat: 1.5, fiber: 0 } }
    ];
    const c = app.netAnalysisCalc(items, '', false);
    assert.equal(c.gross, 330);
    assert.equal(c.net, 330);
    near(c.tot.kcal, 255);
    near(c.per100.kcal, 255 / 330 * 100, 1e-9);
  });
  test('Netto-Analyse: Kochverlust erhöht die Werte je 100 g', () => {
    const items = [{ grams: '1000', per100: { kcal: 150, carbs: 20, protein: 10, fat: 3, fiber: 2 } }];
    const c = app.netAnalysisCalc(items, '750', true);
    assert.equal(c.net, 750);
    near(c.per100.kcal, 200, 1e-9);
    near(c.per100.protein, 13.333333333, 1e-6);
    near(app.netAnalysisCalc(items, '', true).per100.kcal, 150, 1e-9);     // Feld wieder geleert: Rohgewicht gilt
    assert.equal(app.netAnalysisCalc(items, '0', true).per100.kcal, 0);    // keine Division durch 0
  });
  test('Gericht: Werte je 100 g bleiben genau, das ganze Gericht stimmt mit der Analyse überein', () => {
    const items = [{ grams: '2100', per100: { kcal: 100, fiber: 0.2476 } }];
    const c = app.netAnalysisCalc(items, '', false);
    const f = app.normFood({ id: 'g', kind: 'recipe', name: 'Chili', per100: c.per100, portions: [] });
    near(app.valuesFor(f.per100, 2100).fiber, c.tot.fiber, 0.02);
    const e = app.normNutriEntry({ id: 'e', date: '2026-12-01', time: '12:00', foodId: 'g', name: 'Chili', grams: 2100, per100: f.per100 });
    near(app.valuesFor(e.per100, 2100).fiber, c.tot.fiber, 0.02);
    assert.equal(app.normFood({ id: 'p', name: 'Riegel', per100: { kcal: 100, fiber: 0.2476 }, portions: [] }).per100.fiber, 0.2);   // Packungswerte wie bisher
  });
});

describe('Körpergewicht: Trend, Verbrauch und g/kg', () => {
  const series = (days, startKg, perDay, { from = TODAY } = {}) =>
    Array.from({ length: days }, (_, i) => ({ id: `w${i}`, date: app.addDays(from, -(days - 1) + i), kg: startKg + perDay * i, createdAt: i }));

  test('Normalisierung: ein Wert je Tag, unplausible Werte fallen heraus', () => {
    const list = app.normWeightList([
      { id: 'a', date: TODAY, kg: '80,4', createdAt: 1 },
      { id: 'b', date: TODAY, kg: 80.1, createdAt: 2 },
      { id: 'c', date: '2026-11-29', kg: 5 },
      { id: 'd', date: 'gestern', kg: 80 }
    ]);
    assert.equal(list.length, 1);
    assert.equal(list[0].kg, 80.1);
  });
  test('Gewicht an einem Tag', () => {
    const list = app.normWeightList([{ date: '2026-11-10', kg: 82 }, { date: '2026-11-20', kg: 81 }]);
    assert.equal(app.weightOn(list, '2026-11-15'), 82);
    assert.equal(app.weightOn(list, '2026-11-25'), 81);
    assert.equal(app.weightOn(list, '2026-11-01'), 82);              // vor der ersten Messung
    assert.equal(app.weightOn([], TODAY), null);
  });
  test('Wochenschnitt', () => {
    const list = app.normWeightList(series(14, 82, -0.1));          // 82,0 → 80,7
    const st = app.weightStats(list, TODAY);
    near(st.latest.kg, 80.7, 1e-9);
    near(st.avg7, 81.0, 1e-9);                                       // Mittel aus 81,3 … 80,7
    near(st.prev7, 81.7, 1e-9);
    near(st.weekDelta, -0.7, 1e-9);
    assert.equal(app.weightStats([], TODAY), null);
  });
  const kcalDays = (n, v, { skipToday = false } = {}) => {
    const m = new Map();
    for (let i = skipToday ? 1 : 0; i < n; i++) m.set(app.addDays(TODAY, -i), v);
    return m;
  };
  test('Verbrauch: stabile Daten → Ruhe ≈ Kalorien − Gewichtsänderung × 7.700', () => {
    const weights = app.normWeightList(series(35, 82, -0.05));       // −0,35 kg/Woche
    const r = app.estimateTdee(weights, kcalDays(35, 2200), TODAY);
    assert.equal(r.ok, true);
    assert.equal(r.source, 'data');
    near(r.tdee, 2585, 60);                                           // 2200 + 0,05 × 7700
    assert.equal(r.train, null);                                      // ohne Einheiten kein Trainingstag-Wert
    near(r.balance, 2200 - r.tdee, 1);
    assert.equal(r.confidence.level, 'Hohe Genauigkeit');
  });
  test('Verbrauch: heute zählt nicht, Tage ≤ 800 kcal und Lücken auch nicht', () => {
    const weights = app.normWeightList(series(35, 80, 0));
    const kcal = kcalDays(35, 2400);
    const base = app.estimateTdee(weights, kcal, TODAY);
    kcal.set(TODAY, 300);                                             // angefangener Tag
    kcal.set(app.addDays(TODAY, -3), 500);                            // unvollständig getrackt
    kcal.delete(app.addDays(TODAY, -4));                              // Lücke
    const r = app.estimateTdee(weights, kcal, TODAY);
    near(r.avgIntake, 2400, 1e-9);
    near(r.tdee, base.tdee, 30);
    assert.equal(r.trackedDays, base.trackedDays - 2);
  });
  test('Verbrauch braucht genug Daten – ohne Körperprofil', () => {
    const kcal = kcalDays(28, 2200);
    const r0 = app.estimateTdee(app.normWeightList(series(3, 80, 0)), kcal, TODAY);
    assert.equal(r0.ok, false);
    assert.match(r0.reason, /Größe und Geschlecht.*wiege dich dreimal/);
    assert.match(app.estimateTdee([], new Map(), TODAY, [], { heightCm: 183, sex: 'm' }).reason, /^Trag dein Gewicht ein/);
    const fewDays = new Map([[app.addDays(TODAY, -1), 2000], [app.addDays(TODAY, -2), 2000]]);
    const r1 = app.estimateTdee(app.normWeightList(series(21, 80, 0)), fewDays, TODAY);
    assert.equal(r1.ok, false);
    assert.equal(r1.reason, 'Noch 5 Tage Essen eintragen, dann klappt die Schätzung.');
  });
  test('Körperprofil: Startwert BMR × 1,3 ohne genug Daten', () => {
    const w = app.normWeightList([{ date: TODAY, kg: 80 }]);
    const r = app.estimateTdee(w, new Map(), TODAY, [], { heightCm: 180, sex: 'm' });
    // Mifflin: 10·80 + 6,25·180 − 5·30 + 5 = 1780 → × 1,3 = 2314
    assert.equal(r.ok, true);
    assert.equal(r.source, 'prior');
    assert.equal(r.anchor.method, 'mifflin');
    assert.equal(r.anchor.bmr, 1780);
    assert.equal(r.rest, 2310);
    assert.equal(r.balance, null);
  });
  test('Körperprofil: Untergrenze BMR × 1,15', () => {
    const weights = app.normWeightList(series(35, 80, 0));
    const r = app.estimateTdee(weights, kcalDays(35, 1000), TODAY, [], { heightCm: 180, sex: 'm' });
    assert.equal(r.source, 'data');
    assert.ok(r.rest >= Math.round(1780 * 1.15 / 10) * 10 - 10, `rest ${r.rest}`);
    assert.ok(r.balance < 0);
  });
  test('US-Navy-KFA, Katch-McArdle und Mifflin', () => {
    const bfM = app.navyBodyFat({ sex: 'm', heightCm: 180, neck: 38, waist: 85 });
    near(bfM, 16.1, 0.05);
    const bfW = app.navyBodyFat({ sex: 'w', heightCm: 168, neck: 33, waist: 72, hip: 98 });
    near(bfW, 27, 2);
    assert.equal(app.navyBodyFat({ sex: 'w', heightCm: 168, neck: 33, waist: 72 }), null);   // Hüfte fehlt
    assert.equal(app.navyBodyFat({ sex: 'm', heightCm: 180, neck: 40, waist: 38 }), null);   // unplausibel
    // RFM und Mischung 40 % Navy / 60 % RFM
    near(app.rfmBodyFat({ sex: 'm', heightCm: 180, waist: 85 }), 21.6, 0.05);          // 64 − 20 × 180/85
    near(app.rfmBodyFat({ sex: 'w', heightCm: 168, waist: 72 }), 29.3, 0.05);          // 76 − 20 × 168/72
    near(app.hybridBodyFat({ sex: 'm', heightCm: 180, neck: 38, waist: 85 }), 0.4 * 16.1 + 0.6 * 21.6, 0.1);
    near(app.hybridBodyFat({ sex: 'w', heightCm: 168, neck: 33, waist: 72 }), 29.3, 0.05); // ohne Hüfte: nur RFM
    assert.equal(app.hybridBodyFat({ sex: 'm', heightCm: 180, neck: 38 }), null);          // ohne Taille nichts
    const k = app.bodyAnchor({ heightCm: 180, sex: 'm' }, 80, { neck: 38, waist: 85 });
    near(k.bodyFat, 19.4, 0.1);
    assert.equal(k.method, 'katch');
    near(k.bmr, 370 + 21.6 * 80 * (1 - k.bodyFat / 100), 1);
    const w = app.bodyAnchor({ heightCm: 168, sex: 'w' }, 62);
    assert.equal(w.method, 'mifflin');
    assert.equal(w.bmr, Math.round(620 + 1050 - 150 - 161));
    assert.equal(app.bodyAnchor({ heightCm: null, sex: 'm' }, 80), null);
    same(app.normBodyProfile({ heightCm: '181,4', sex: 'x' }), { heightCm: 181, sex: null });
    same(app.normBodyProfile(null), { heightCm: null, sex: null });
  });
  test('Taille/Hüfte: entspannt und angespannt getrennt, alte Einzelwerte zählen als entspannt', () => {
    same(app.normWeight({ date: TODAY, m: { waist_r: 84, waist_t: 81, hip_r: 98, hip_t: 97 } }).m, { waist_r: 84, waist_t: 81, hip_r: 98, hip_t: 97 });
    same(app.normWeight({ date: TODAY, m: { waist: 85, hip: 99 } }).m, { waist_r: 85, hip_r: 99 });
    same(app.normWeight({ date: TODAY, m: { waist: 85, waist_r: 84 } }).m, { waist_r: 84 });   // neuer Wert gewinnt
    // KFA nutzt die entspannten Werte
    const w = app.normWeightList([{ date: TODAY, kg: 80, m: { neck: 38, waist_r: 85, waist_t: 80 } }]);
    const r = app.estimateTdee(w, new Map(), TODAY, [], { heightCm: 180, sex: 'm' });
    assert.equal(r.anchor.method, 'katch');
    near(r.anchor.bodyFat, 0.4 * 16.1 + 0.6 * (64 - 20 * 180 / 85), 0.1);   // Mischung aus entspannten Werten
  });
  test('Körperfigur: jüngste Werte, Veränderung seit Start, Breite folgt dem Umfang', () => {
    const list = app.normWeightList([
      { id: 'a', date: '2026-10-01', kg: 84, m: { waist_r: 90, armL_r: 34, armR_r: 35 } },
      { id: 'b', date: '2026-11-20', kg: 81.5, m: { waist_r: 86.5, arm_r: 36 } }
    ]);
    const m = app.bodyFigureModel(list, { heightCm: 180, sex: 'm' });
    assert.equal(m.sex, 'm');
    assert.equal(m.parts.waist.value, 86.5);
    assert.equal(m.parts.waist.delta, -3.5);
    near(m.parts.arm.delta, 1.5, 1e-9);                     // L/R gemittelt (34,5) → 36
    assert.equal(m.parts.hip.measured, false);              // fehlt → Referenz zum Zeichnen
    assert.equal(m.kg.delta, -2.5);
    assert.equal(m.changed, true);
    const g = app.bodyFigureGeometry(m);
    const g0 = app.bodyFigureGeometry(m, { use: 'start' });
    assert.ok(g.widths.waist < g0.widths.waist);
    assert.match(g.body, /^M[\d.]+ [\d.]+C/);
    assert.ok(g.body.endsWith('Z'));
    const w = app.bodyFigureModel([], { sex: 'w' });
    assert.equal(w.measuredCount, 0);
    assert.equal(w.kg, null);
    assert.ok(app.bodyFigureGeometry(w).bun);              // Frauenfigur mit Dutt
    assert.equal(app.bodyFigureModel([], null).sexKnown, false);
  });
  test('Körperfigur: links/rechts getrennt', () => {
    const list = app.normWeightList([
      { id: 'a', date: '2026-10-01', m: { armL_r: 38, armR_r: 38.5, thigh_r: 60 } },
      { id: 'b', date: '2026-11-25', m: { waist_r: 102, shoulders_r: 123, chest_r: 110, chest_t: 113, armL_r: 38.5, armL_t: 41, armR_r: 39.6, armR_t: 40.2, thighL_r: 61, thighL_t: 63 } }
    ]);
    const m = app.bodyFigureModel(list, { heightCm: 182, sex: 'm' });
    assert.equal(m.sides.arm.sided, true);
    assert.equal(m.sides.arm.L.value, 38.5);
    assert.equal(m.sides.arm.R.value, 39.6);
    near(m.sides.arm.R.delta, 1.1, 1e-9);
    assert.equal(m.sides.thigh.L.value, 61);
    assert.equal(m.sides.thigh.R.value, 60);                 // nur gemeinsamer Wert → gilt für rechts
    const g = app.bodyFigureGeometry(m);
    assert.ok(g.widths.armR > g.widths.armL);
  });
  test('Körperfigur: nur ein Arm nachgemessen, der andere behält seinen letzten Wert', () => {
    const list = app.normWeightList([
      { id: 'a', date: '2026-10-01', m: { armL_r: 34, armR_r: 36 } },
      { id: 'b', date: '2026-11-20', m: { armR_r: 36.4 } }
    ]);
    const m = app.bodyFigureModel(list, { heightCm: 180, sex: 'm' });
    near(m.parts.arm.delta, 0.2, 1e-9);                     // 35 → 35,2 statt 35 → 36,4
    assert.equal(m.sides.arm.R.delta, 0.4);
    assert.equal(m.sides.arm.L.delta, null, 'die linke Seite wurde nur einmal gemessen');
    assert.equal(list[1].m.armL_r, undefined, 'der Check-in selbst bleibt unverändert');
  });
  test('Gewicht mit Vorzeichen: erst runden, dann das Vorzeichen', () => {
    assert.equal(app.fmtSignedKg(-0.03), '±0 kg');
    assert.equal(app.fmtSignedKg(-0.06), '−0,1 kg');
    assert.equal(app.fmtSignedKg(0.24), '+0,2 kg');
  });
  test('Tagesstand danach: was mit diesem Eintrag noch fehlt oder drüber liegt', () => {
    const text = (...x) => String(app.goalTile(...x)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(text('kcal', 750, 2700, { add: 250 }), 'noch 1.700 kcal +250 kcal');
    assert.equal(text('protein', 70, 160, { add: 25 }), 'noch 65 g Eiweiß +25 g');
    assert.equal(text('kcal', 2600, 2700, { add: 300 }), 'drüber 200 kcal +300 kcal');
    assert.equal(text('protein', 150, 160, { add: 20 }), 'geschafft 170 g Eiweiß +20 g');
    assert.equal(text('kcal', 100, null, { add: 50 }), 'gegessen 150 kcal +50 kcal');
  });
  test('Mahlzeiten: Tageszeit, jüngste zuerst, Summen', () => {
    const e = (id, time, kcal) => ({ id, time, grams: 100, per100: { kcal } });
    const m = app.mealsOf([e('a', '01:20', 50), e('b', '07:00', 300), e('c', '10:59', 100), e('d', '11:00', 700), e('f', '18:00', 600)]);
    same(m.map((x) => [x.label, x.entries.map((y) => y.id).join(''), x.totals.kcal]), [['Abends', 'f', 600], ['Mittags', 'd', 700], ['Morgens', 'bc', 400], ['Nachts', 'a', 50]]);
  });
  test('Gewohntes um diese Zeit: zwei Tage nötig, heute Gegessenes fällt weg, jüngste Menge gilt', () => {
    let n = 0;
    const e = (foodId, date, time, grams = 100) => ({ id: `${foodId}${++n}`, foodId, name: foodId, date, time, grams, createdAt: n, per100: { kcal: 100 } });
    const log = [
      e('skyr', '2026-12-10', '07:30', 200), e('skyr', '2026-12-12', '07:40', 250), e('hafer', '2026-12-12', '07:40', 80), e('hafer', '2026-12-13', '08:00', 90),
      e('einmal', '2026-12-13', '07:30'), e('abends', '2026-12-12', '19:00'), e('abends', '2026-12-13', '19:00'),
      e('kaffee', '2026-12-12', '07:30'), e('kaffee', '2026-12-13', '07:30'), e('kaffee', '2026-12-14', '07:10'),
      e('alt', '2026-10-01', '07:30'), e('alt', '2026-10-02', '07:30')
    ];
    same(app.usualFoods(log, '2026-12-14', '07:45').map((x) => [x.foodId, x.grams]), [['hafer', 90], ['skyr', 250]]);
    same(app.usualFoods(log, '2026-12-14', '19:30').map((x) => x.foodId), ['abends']);
  });
  test('Mengenangabe: Gramm, Portion, Schnell-Eintrag', () => {
    assert.equal(app.amountText({ grams: 120.5 }), '120,5\u00a0g');
    assert.equal(app.amountText({ grams: 360, portion: { label: 'Becher', count: 0.8 } }), '0,8 × Becher · 360\u00a0g');
    assert.equal(app.amountText({ grams: 100, quick: true }), 'Schnell eingetragen');
    assert.equal(app.amountText({ grams: 25, quick: true, portion: { label: 'Portion', count: 0.25 } }), '0,25 Portionen');
    assert.equal(app.amountText({ grams: 150, quick: true, portion: { label: 'Portion', count: 1.5 } }), '1,5 Portionen');
  });
  test('Kacheln: Noch offen / Über Ziel / Punktlandung', () => {
    same(app.goalGap('kcal', 2496, 2700), { state: 'open', value: 204 });
    same(app.goalGap('protein', 144.5, 160), { state: 'open', value: 15.5 });
    same(app.goalGap('protein', 176.4, 160), { state: 'over', value: 16.4 });
    same(app.goalGap('kcal', 2700.3, 2700), { state: 'exact', value: 0 });
    same(app.goalGap('protein', 160.02, 160), { state: 'exact', value: 0 });
    same(app.goalGap('kcal', 500, 0), { state: 'nogoal', value: null });
  });
  test('Höchstmenge bis Kalorienziel (Gramm und Portionen)', () => {
    same(app.maxAmountForKcal(2700, 1000, 250), { state: 'ok', max: 680 });
    same(app.maxAmountForKcal(2700, 1000, 450, true), { state: 'ok', max: 3.7 });
    same(app.maxAmountForKcal(2700, 2800, 100), { state: 'full', max: 0 });
    same(app.maxAmountForKcal(null, 0, 100), { state: 'nogoal', max: null });
    same(app.maxAmountForKcal(2700, 0, 0), { state: 'nokcal', max: null });
  });
  test('Netto-Analyse-Entwurf: Normalisierung', () => {
    assert.equal(app.normNetDraft(null), null);
    assert.equal(app.normNetDraft({ name: '  ', items: [] }), null);            // leer → kein Entwurf
    const d = app.normNetDraft({ name: 'Chili', items: [
      { key: 'i1', name: 'Hack', foodId: 'f1', per100: { kcal: '250', protein: 20 }, grams: '500,' },
      { name: '' },                                                              // ohne Namen verworfen
      'Müll'
    ], net: '1200', netTouched: 1, savedAt: 5 });
    assert.equal(d.name, 'Chili');
    assert.equal(d.items.length, 1);
    assert.equal(d.items[0].grams, '500,');                                     // angefangene Eingabe bleibt
    assert.equal(d.items[0].per100.kcal, 250);
    assert.equal(d.netTouched, true);
    assert.equal(d.savedAt, 5);
    assert.ok(app.normNetDraft({ name: '', items: [{ name: 'Reis', per100: { kcal: 350 } }] }));
  });
  test('Verbrauch: Eine gleich gebliebene Taille ändert nichts an der Rechnung', () => {
    const mk = (waistNow) => app.normWeightList(series(35, 80, 0.03).map((c) => (c.date === app.addDays(TODAY, -14) ? { ...c, m: { waist: 85 } } : c.date === app.addDays(TODAY, -2) ? { ...c, m: { waist: waistNow } } : c)));
    const steady = app.estimateTdee(mk(85), kcalDays(35, 2800), TODAY);
    assert.equal(steady.tdee, app.estimateTdee(mk(86), kcalDays(35, 2800), TODAY).tdee);
    near(steady.tdee, 2800 - 0.03 * 7700, 20);                        // bis 4.30.0 rund 115 kcal zu hoch
  });
  test('Verbrauch am Anfang: Training zählt seit der ersten Einheit, nicht über vier leere Wochen', () => {
    const w = app.normWeightList(series(10, 80, 0));
    const prof = { heightCm: 180, sex: 'm' };
    const mk = (days) => days.map((d) => app.normSession({ id: `a${d}`, date: app.addDays(TODAY, -d), splitId: 'sp1', splitName: 'Push', duration: 3600,
      entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: Array.from({ length: 16 }, () => ({ weight: 60, reps: 10, completed: true })) }] }));
    const perDay = (days) => { const r = app.estimateTdee(w, new Map(), TODAY, mk(days), prof); return [r.tdee - r.rest, r.eatAvg]; };
    let [extra, one] = perDay([10, 8, 5, 3]);
    near(extra, one * 4 / 10, 10, 'zehn Tage');
    [extra, one] = perDay([2]);
    near(extra, one / 7, 10, 'höchstens so, als wäre jede Woche eine Einheit');
    [extra, one] = perDay([90, 10, 8, 5, 3]);
    near(extra, one * 4 / 28, 10, 'trainiert schon länger: das ganze Fenster');
  });
  test('Trainingsverbrauch: Dauer, sonst Sätze × 3,5 min + Aufwärmen, MET 3,5–5,5', () => {
    const sets = Array.from({ length: 20 }, () => ({ weight: 80, reps: 8, completed: true }));
    const mk = (duration) => app.normSession({ id: `e${duration}`, date: app.addDays(TODAY, -2), splitId: 'sp1', splitName: 'Push', duration,
      entries: [{ exerciseId: 'ex1', machineId: 'm1', sets }] });
    const est = app.sessionEnergy(mk(undefined), 80);
    assert.equal(est.estimatedDuration, true);
    assert.equal(est.minutes, 80);                                    // 20 × 3,5 + 10
    assert.ok(est.met >= 3.5 && est.met <= 5.5);
    near(est.kcal, (est.met - 1) * 80 * 80 / 60, 15);
    const tracked = app.sessionEnergy(mk(3600), 80);
    assert.equal(tracked.estimatedDuration, false);
    assert.equal(tracked.minutes, 60);
    assert.ok(tracked.met >= 3.5 && tracked.met <= 5.5);
    // Gemessen (15 trainierte Männer, 8 Übungen, 61 min): 342 kcal brutto, also etwa 4 MET. Eine übliche Einheit landet dort
    const usual = app.sessionEnergy(app.normSession({ id: 'u', date: TODAY, duration: 61 * 60, entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: sets.slice(0, 16) }] }), 80);
    near(usual.met, 4.3, 0.3);
    // Kurz: 6 Sekunden Zeit bei einem Satz sind eine vergessene Uhr, keine 81 kcal. 8 Minuten für 3 Sätze sind echt
    const short = (n, sec) => app.sessionEnergy(app.normSession({ id: 'k', date: TODAY, duration: sec, entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: sets.slice(0, n) }] }), 80);
    assert.ok(short(1, 6).kcal < 25, `${short(1, 6).kcal}`);
    assert.equal(short(3, 480).minutes, 8);
    assert.equal(short(3, 480).estimatedDuration, false);
    // Einheiten fließen in Training/Ruhe ein: Training = Ruhe + Ø Einheit
    const weights = app.normWeightList(series(35, 80, 0));
    const sessions = [3, 5, 8, 10, 12, 15].map((d, i) => app.normSession({ id: `t${i}`, date: app.addDays(TODAY, -d), splitId: 'sp1', splitName: 'Push', duration: 3600,
      entries: [{ exerciseId: 'ex1', machineId: 'm1', sets }] }));
    const r = app.estimateTdee(weights, kcalDays(35, 2600), TODAY, sessions);
    assert.equal(r.sessions, 6);
    assert.ok(r.train > r.rest);
    near(r.train - r.rest, r.eatAvg, 15);
    assert.ok(r.tdee > r.rest && r.tdee < r.train);
  });
  test('Eiweiß pro kg', () => {
    assert.equal(app.proteinPerKg(160, 80), 2);
    assert.equal(app.proteinPerKg(160, null), null);
    assert.equal(app.proteinPerKg(0, 80), 0);
  });
  test('Ausgleichsgerade', () => {
    near(app.linSlope([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]), 2, 1e-12);
    assert.equal(app.linSlope([{ x: 1, y: 1 }]), null);
    assert.equal(app.linSlope([{ x: 1, y: 1 }, { x: 1, y: 2 }]), null);
  });
});

describe('Körper-Check-ins: Umfänge und Veränderung zum letzten Mal', () => {
  const list = () => app.normWeightList([
    { id: 'c1', date: '2026-11-02', kg: 82.4, m: { waist: 86, chest_r: 104, chest_t: 107, arm_r: 37.5 }, createdAt: 1 },
    { id: 'c2', date: '2026-11-16', m: { waist: 85.2, armL_r: 37.8, armR_r: 38.1 }, createdAt: 2 },      // nur Maße
    { id: 'c3', date: '2026-11-23', kg: 81.6, createdAt: 3 },                                            // nur Gewicht
    { id: 'c4', date: TODAY, kg: 81.6, m: { waist: 85.2, chest_r: 104.6, neck: 39 }, note: 'morgens nüchtern', createdAt: 4 }
  ]);

  test('alle Felder optional, aber mindestens ein Wert; Unbekanntes und Unplausibles fällt heraus', () => {
    assert.equal(app.normWeight({ date: TODAY }), null);
    assert.equal(app.normWeight({ date: TODAY, m: { waist: 5 } }), null);
    const c = app.normWeight({ date: TODAY, m: { waist: '84,3', foto: 'data:image/png;base64,AAAA', neck_t: 40 } });
    same(c.m, { waist_r: 84.3 });                              // alter Einzelwert → entspannt
    assert.equal(c.kg, undefined);
    assert.equal('foto' in c, false);
  });
  test('Fotos werden nie übernommen (auch nicht aus einem Backup)', () => {
    const c = app.normWeight({ date: TODAY, kg: 80, photo: 'data:image/jpeg;base64,/9j/', photos: ['x'] });
    same(Object.keys(c).sort(), ['createdAt', 'date', 'id', 'kg']);
  });
  test('Feldschlüssel: Hals/Taille/Hüfte einfach, Paare entspannt/angespannt, Arme/Beine optional L/R', () => {
    const keys = app.BODY_KEYS.map((f) => f.key);
    for (const k of ['neck', 'waist_r', 'waist_t', 'hip_r', 'hip_t', 'chest_r', 'chest_t', 'shoulders_r', 'shoulders_t', 'arm_r', 'armL_t', 'armR_r', 'thigh_t', 'thighL_r', 'thighR_t']) {
      assert.ok(keys.includes(k), k);
    }
    assert.equal(keys.includes('neck_t'), false);
    assert.equal(keys.includes('chestL_r'), false);
  });
  test('Veränderung je Feld zum jeweils letzten Messwert (Lücken werden übersprungen)', () => {
    const l = list();
    const d = app.checkinDeltas(l, l[3]);
    assert.equal(d.kg, 0);                                    // ±0,0 kg zu c3
    near(d.waist_r, 0, 1e-9);                                   // 85,2 → 85,2 (c2)
    near(d.chest_r, 0.6, 1e-9);                               // 104 (c1) → 104,6
    assert.equal(d.neck, undefined);                          // erste Messung: kein Vorwert
    const d3 = app.checkinDeltas(l, l[2]);
    near(d3.kg, -0.8, 1e-9);                                  // 82,4 (c1) → 81,6 – c2 ohne Gewicht übersprungen
    const d2 = app.checkinDeltas(l, l[1]);
    near(d2.waist_r, -0.8, 1e-9);
    assert.equal(d2.armL_r, undefined);                       // links/rechts ist ein eigenes Feld
  });
  test('Aktueller Stand je Feld mit Veränderung', () => {
    const latest = app.latestBodyValues(list());
    assert.equal(latest.kg.value, 81.6);
    assert.equal(latest.kg.delta, 0);
    assert.equal(latest.waist_r.date, TODAY);
    assert.equal(latest.chest_t.value, 107);
    assert.equal(latest.chest_t.delta, null);
    assert.equal(latest.armR_r.value, 38.1);
  });
  test('Gewichts-Berechnungen ignorieren Check-ins ohne Gewicht', () => {
    const l = list();
    assert.equal(app.weightOn(l, '2026-11-20'), 82.4);         // c2 hat kein Gewicht
    assert.equal(app.weightStats(l, TODAY).latest.id, 'c4');
    assert.equal(app.proteinPerKg(163.2, app.weightOn(l, TODAY)), 2);
  });
  test('zweiter Check-in am selben Tag ergänzt den ersten', () => {
    const morning = app.normWeight({ id: 'a', date: TODAY, kg: 80.9, createdAt: 1 });
    const evening = app.normWeight({ id: 'b', date: TODAY, m: { waist: 84 }, note: 'abends', createdAt: 2 });
    const merged = app.mergeCheckins(morning, evening);
    assert.equal(merged.id, 'a');
    assert.equal(merged.kg, 80.9);
    same(merged.m, { waist_r: 84 });
    assert.equal(merged.note, 'abends');
    // Arm erst gemeinsam, dann je Seite gemessen (oder umgekehrt): Es bleibt die neuere Angabe, nie beide
    const mix = (a, b) => app.mergeCheckins({ id: 'x', date: TODAY, createdAt: 1, m: a }, { id: 'y', date: TODAY, createdAt: 2, m: b }).m;
    same(mix({ arm_r: 36.5, waist_r: 85 }, { armL_r: 37, armR_r: 37.4 }), { waist_r: 85, armL_r: 37, armR_r: 37.4 });
    same(mix({ arm_r: 36.5 }, { armL_r: 37 }), { armL_r: 37, armR_r: 36.5 });
    same(mix({ armL_r: 36, armR_r: 37, armL_t: 39 }, { arm_r: 38 }), { armL_t: 39, arm_r: 38 });
  });
});

describe('Teil-Import Ernährung & Körper', () => {
  test('CSV: Trennzeichen, Anführungszeichen, Zeilenumbrüche', () => {
    same(app.parseCsv('a,b\n"x, y","z ""q"""\n'), [['a', 'b'], ['x, y', 'z "q"']]);
    same(app.parseCsv('Datum;Kalorien\r\n30.11.2026;2.100\r\n'), [['Datum', 'Kalorien'], ['30.11.2026', '2.100']]);
  });
  test('Zeitstempel: Samsung (UTC + time_offset), ISO, deutsches Datum', () => {
    same(app.importDateTime('2026-11-30 06:45:00.000', '', 'UTC+0100'), { date: TODAY, time: '07:45' });
    same(app.importDateTime('2026-11-29 23:30:00.000', '', 'UTC+0100'), { date: TODAY, time: '00:30' });   // Tageswechsel
    same(app.importDateTime('30.11.2026', '08:15'), { date: TODAY, time: '08:15' });
    same(app.importDateTime('2026-11-30'), { date: TODAY, time: '12:00' });
    assert.equal(app.importDateTime('gestern'), null);
  });
  test('Samsung-Health-Ernährung (CSV mit Kennungszeile und Präfixen)', () => {
    const csv = [
      'com.samsung.health.nutrition,6313007,3',
      'com.samsung.health.nutrition.start_time,com.samsung.health.nutrition.time_offset,com.samsung.health.nutrition.meal_type,com.samsung.health.nutrition.title,com.samsung.health.nutrition.calorie,com.samsung.health.nutrition.carbohydrate,com.samsung.health.nutrition.protein,com.samsung.health.nutrition.total_fat,com.samsung.health.nutrition.dietary_fiber',
      '2026-11-30 06:30:00.000,UTC+0100,100001,,520,60,32,14,8',
      '2026-11-30 11:15:00.000,UTC+0100,100002,Hähnchen mit Reis,780,85,55,18,5',
      '2026-11-30 12:00:00.000,UTC+0100,100003,,,,,,'
    ].join('\n');
    const r = app.parseNutritionImport(csv);
    assert.equal(r.ok, true);
    assert.match(r.source, /Samsung Health/);
    assert.equal(r.entries.length, 2);
    assert.equal(r.skipped, 1);
    const [a, b] = r.entries;
    assert.equal(a.name, 'Frühstück');
    assert.equal(a.time, '07:30');
    assert.equal(a.quick, true);
    near(app.entryValues(a).kcal, 520);
    near(app.entryValues(b).protein, 55);
    assert.equal(b.name, 'Hähnchen mit Reis');
  });
  test('Samsung-Health-Gewicht wird zu Check-ins', () => {
    const csv = 'com.samsung.health.weight,6313001,6\nstart_time,time_offset,weight,body_fat\n2026-11-28 06:00:00.000,UTC+0100,81.9,\n2026-11-30 06:05:00.000,UTC+0100,81.4,\n';
    const r = app.parseNutritionImport(csv);
    assert.equal(r.entries.length, 0);
    same(r.checkins.map((c) => [c.date, c.kg]), [['2026-11-28', 81.9], [TODAY, 81.4]]);
  });
  test('Spaltennamen mit Einheit werden erkannt, „Gewicht (g)“ ist die Portion', () => {
    const r = app.parseNutritionImport('Datum;Name;Kalorien (kcal);Eiweiß (g);Fett (g);Kohlenhydrate (g);Gewicht (g)\n30.11.2026;Reis;260;5,5;1;56;80\n');
    const v = app.entryValues(r.entries[0]);
    same([v.kcal, v.protein, v.fat, v.carbs], [260, 5.5, 1, 56]);
    assert.equal(r.checkins.length, 0);
    assert.equal(app.parseNutritionImport('Datum;Gewicht (g)\n30.11.2026;80\n').checkins.length, 0);
    assert.equal(app.parseNutritionImport('Datum;Gewicht (kg)\n30.11.2026;80,5\n').checkins[0].kg, 80.5);
  });
  test('Trainingstage ohne Planänderung bekommen keine leeren Hilfsfelder', () => {
    const roh = { id: 'a', order: 1, name: 'Montag – Push', isRest: false, items: [] };
    same(Object.keys(app.normSplit(roh)), Object.keys(roh));
    assert.equal('planBase' in app.normSplit({ ...roh, planBase: {} }), false);
  });
  test('JSON-Liste mit deutschen Feldnamen und Gewicht', () => {
    const r = app.parseNutritionImport(JSON.stringify([
      { Datum: '30.11.2026', Uhrzeit: '08:00', Name: 'Haferflocken', Kalorien: '372', Eiweiß: '13,5' },
      { date: '2026-11-29', kg: 81.7 },
      { date: '2026-11-29' }
    ]));
    assert.equal(r.entries.length, 1);
    assert.equal(r.entries[0].time, '08:00');
    near(app.entryValues(r.entries[0]).protein, 13.5);
    assert.equal(r.checkins[0].kg, 81.7);
    assert.equal(r.skipped, 1);
  });
  test('IRONLOG-Backup: nur Ernährung & Körper', () => {
    const r = app.parseNutritionImport(JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', data: { exercises: [{ id: 'x' }], nutrition: {
      entries: [{ id: 'n1', date: TODAY, time: '08:00', name: 'Skyr', grams: 250, per100: { kcal: 63, protein: 11 } }],
      foods: [{ id: 'f1', name: 'Skyr', per100: { kcal: 63 } }], weights: [{ id: 'w1', date: TODAY, kg: 81 }]
    } } }));
    assert.match(r.source, /IRONLOG/);
    assert.equal(r.entries.length, 1);
    assert.equal(r.foods.length, 1);
    assert.equal(r.checkins.length, 1);
  });
  test('Zusammenführen überschreibt nichts und erkennt Doppeltes', () => {
    const existing = app.normNutriEntry({ id: 'e1', date: TODAY, time: '07:30', name: 'Frühstück', grams: 100, quick: true, per100: { kcal: 520 } });
    const current = {
      log: [existing],
      foods: [app.normFood({ id: 'f1', name: 'Skyr', barcode: '123456', per100: { kcal: 63 } })],
      weights: app.normWeightList([{ id: 'w1', date: TODAY, kg: 81.4 }])
    };
    const incoming = {
      entries: [
        app.normNutriEntry({ id: 'neu1', date: TODAY, time: '07:30', name: 'Frühstück', grams: 100, quick: true, per100: { kcal: 520 } }),   // gleicher Inhalt
        app.normNutriEntry({ id: 'e1', date: TODAY, time: '09:00', name: 'Anders', grams: 100, quick: true, per100: { kcal: 100 } }),         // gleiche ID
        app.normNutriEntry({ id: 'neu2', date: TODAY, time: '12:00', name: 'Mittag', grams: 100, quick: true, per100: { kcal: 700 } })
      ],
      foods: [app.normFood({ id: 'f2', name: 'Skyr Kopie', barcode: '123456', per100: { kcal: 63 } }), app.normFood({ id: 'f3', name: 'Neu', per100: { kcal: 10 } })],
      checkins: app.normWeightList([{ id: 'x1', date: TODAY, kg: 99, m: { waist: 85 } }, { id: 'x2', date: '2026-11-29', kg: 81.7 }])
    };
    const r = app.mergeNutritionImport(current, incoming);
    same(r.counts, { entries: 1, dupEntries: 2, foods: 1, newCheckins: 1, filledCheckins: 1 });
    assert.equal(r.addEntries[0].id, 'neu2');
    const today = r.weights.find((c) => c.date === TODAY);
    assert.equal(today.kg, 81.4);                 // vorhandenes Gewicht bleibt
    assert.equal(today.m.waist_r, 85);              // fehlendes Maß ergänzt
    assert.equal(today.id, 'w1');
  });
  test('kaputte Eingaben liefern eine verständliche Meldung', () => {
    assert.equal(app.parseNutritionImport('').ok, false);
    assert.match(app.parseNutritionImport('{kaputt').error, /unvollständig oder beschädigt/);
    assert.match(app.parseNutritionImport('a,b\n1,2').error, /Datumsspalte/);
  });
});

describe('Skip & Krank', () => {
  /** Kleiner Wochenplan: Mo Push, Di Pull, Mi Pause, Do Beine, Fr–So Pause. */
  const mitPlan = (fn) => {
    const alt = app.S.splits;
    const tag = (id, name, isRest = false) => ({ id, name, isRest, items: isRest ? [] : [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] });
    app.S.splits = [tag('push', 'Montag – Push'), tag('pull', 'Dienstag – Pull'), tag('p1', 'Mittwoch – Pause', true), tag('beine', 'Donnerstag – Beine'), tag('p2', 'Freitag, Samstag & Sonntag – Pause', true)];
    try { fn(); } finally { app.S.splits = alt; }
  };
  const einheit = (date, splitId) => ({ ...session(date), splitId });
  const marke = (date, splitId, skipKind) => ({ ...app.normSession({ id: `m-${date}`, date, splitName: splitId, isRestDay: true, skipKind, entries: [] }), splitId });
  test('Tagesstatus: nachgeholt und vorgezogen gilt als erledigt, jede Einheit zählt nur einmal', () => {
    mitPlan(() => {
      const von = [einheit('2026-11-02', 'push'), einheit('2026-11-03', 'pull'), einheit('2026-11-05', 'beine')];
      const art = (d) => app.dayStatus(d, '2026-11-20').kind;
      setSessions(von);
      assert.equal(art('2026-11-09'), 'open');
      assert.equal(art('2026-11-07'), 'rest');
      assert.equal(app.dayStatus('2026-11-20', '2026-11-20').kind, 'rest');
      assert.equal(app.dayStatus('2026-11-23', '2026-11-20').kind, 'planned');
      setSessions([...von, einheit('2026-11-11', 'push')]);                               // Mittwoch nachgeholt
      assert.equal(art('2026-11-09'), 'madeup');
      assert.equal(app.dayStatus('2026-11-09', '2026-11-20').by, '2026-11-11');
      assert.equal(art('2026-11-16'), 'open', 'dieselbe Einheit gilt nicht auch für die nächste Woche');
      setSessions([...von, einheit('2026-11-08', 'push')]);                               // Sonntag vorgezogen
      assert.equal(art('2026-11-09'), 'madeup');
      for (const kind of ['skip', 'sick']) for (const heute of ['2026-11-09', '2026-11-10', '2026-11-20']) {
        setSessions([...von, einheit('2026-11-08', 'push'), marke('2026-11-09', 'push', kind)]);
        assert.equal(app.dayStatus('2026-11-09', heute).kind, kind, `Extra am Sonntag: ${kind} am Montag bleibt auch am ${heute} stehen`);
      }
      setSessions([...von, marke('2026-11-09', 'push', 'skip'), einheit('2026-11-13', 'push')]);
      assert.equal(art('2026-11-09'), 'madeup', 'nachgeholt schlägt Skip');
    });
  });
  test('Tagesstatus: Trainingstage vor der ersten Einheit gelten nicht als offen', () => {
    mitPlan(() => {
      setSessions([einheit('2026-11-10', 'pull')]);
      assert.equal(app.dayStatus('2026-11-03', '2026-11-20').kind, 'rest');
      assert.equal(app.dayStatus('2026-11-09', '2026-11-20').kind, 'rest');
      assert.equal(app.dayStatus('2026-11-17', '2026-11-20').kind, 'open');
    });
  });
  test('Gleiches Training an mehreren Wochentagen: Nachgeholtes zählt der Reihe nach, das Älteste zuerst', () => {
    // Woche 9. bis 15. November 2026, davor eine volle Woche; geprüft am Montag, 16.
    let raus = '';
    const lauf = (tage, gemacht) => { mitPlan(() => {
      const wd = { Mo: 9, Di: 10, Mi: 11, Do: 12, Fr: 13, Sa: 14, So: 15 };
      const voll = { Mo: 'Montag', Mi: 'Mittwoch', Do: 'Donnerstag', Fr: 'Freitag' };
      app.S.splits = [{ id: 'gk', name: `${tage.map((t) => voll[t]).join(' & ')} – Ganzkörper`, isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }];
      setSessions([...tage.map((t) => wd[t] - 7), ...gemacht.map((t) => wd[t])].map((n) => einheit(`2026-11-${pad(n)}`, 'gk')));
      const p = app.computeWeekReview({ sessions: app.S.sessions, exercises: [], machines: [], splits: app.S.splits, today: '2026-11-16', weekMonday: '2026-11-09', compareMode: 'prev' }).plan;
      raus = `${p.doneCount}/${p.plannedCount} ${app.dayStatus('2026-11-16', '2026-11-16').kind}`;
    }); return raus; };
    const pad = (n) => String(n).padStart(2, '0');
    assert.equal(lauf(['Mo', 'Do'], ['Fr', 'So']), '2/2 planned', 'heute normal dran');
    assert.equal(lauf(['Mo', 'Do'], ['Sa', 'So']), '2/2 planned');
    assert.equal(lauf(['Mo', 'Mi', 'Fr'], ['Di', 'Sa', 'So']), '3/3 planned');
    assert.equal(lauf(['Mo', 'Mi', 'Fr'], ['Do', 'Fr', 'Sa']), '3/3 planned');
    assert.equal(lauf(['Mo', 'Do'], ['Di', 'Fr']), '2/2 planned');
    assert.equal(lauf(['Mo', 'Do'], ['Mo', 'Do', 'So']), '2/2 planned', 'Extra am Sonntag: Montag bleibt dran');
    assert.equal(lauf(['Mo', 'Do'], ['Fr']), '1/2 planned');
    // Do in der Vorwoche krank, Montag vergessen, Dienstag nachgeholt, Donnerstag normal: Die Einheit bleibt in ihrer Woche
    mitPlan(() => {
      app.S.splits = [{ id: 'gk', name: 'Montag & Donnerstag – Ganzkörper', isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }];
      setSessions([einheit('2026-11-02', 'gk'), marke('2026-11-05', 'gk', 'sick'), einheit('2026-11-10', 'gk'), einheit('2026-11-12', 'gk')]);
      assert.deepEqual(['2026-11-05', '2026-11-09', '2026-11-12'].map((d) => app.dayStatus(d, '2026-11-13').kind), ['sick', 'madeup', 'workout']);
      assert.equal(app.dayStatus('2026-11-09', '2026-11-13').by, '2026-11-10');
    });
  });
  test('Freitag ausgefallen, nächste Woche vorgezogen: Die Einheit zählt in ihrer eigenen Woche', () => {
    mitPlan(() => {
      app.S.splits = [{ id: 'arme', name: 'Freitag – Schultern & Arme', isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }];
      const am = (d, heute) => { const st = app.dayStatus(d, heute); return `${st.kind}${st.by ? ` ${st.by}` : ''}`; };
      const erste = einheit('2026-10-30', 'arme');
      for (const vorher of [null, marke('2026-11-06', 'arme', 'sick')]) {
        setSessions([erste, vorher, einheit('2026-11-11', 'arme')]);
        // Bis Freitag ist es das Nachgeholte der Vorwoche, der neue Freitag bleibt geplant
        assert.deepEqual([am('2026-11-06', '2026-11-12'), am('2026-11-13', '2026-11-12')], ['madeup 2026-11-11', 'planned']);
        assert.equal(am('2026-11-13', '2026-11-13'), 'planned');
        // Freitag blieb leer: Es war vorgezogen
        assert.deepEqual([am('2026-11-06', '2026-11-14'), am('2026-11-13', '2026-11-14')], [vorher ? 'sick' : 'open', 'madeup 2026-11-11']);
      }
      // Freitag trotzdem trainiert: Die Einheit vom Mittwoch war die nachgeholte
      setSessions([erste, einheit('2026-11-11', 'arme'), einheit('2026-11-13', 'arme')]);
      assert.deepEqual([am('2026-11-06', '2026-11-14'), am('2026-11-13', '2026-11-14')], ['madeup 2026-11-11', 'workout']);
      // Freitag ausdrücklich geskippt: Dann bleibt es beim Nachholen
      setSessions([erste, einheit('2026-11-11', 'arme'), marke('2026-11-13', 'arme', 'skip')]);
      assert.deepEqual([am('2026-11-06', '2026-11-14'), am('2026-11-13', '2026-11-14')], ['madeup 2026-11-11', 'skip']);
    });
  });
  test('Zufällige Verläufe: Jede Woche zählt so viele Plan-Tage, wie in ihr trainiert wurde, und keine Einheit doppelt', () => {
    let seed = 9;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    mitPlan(() => {
      for (const [name, days] of [['Freitag', [5]], ['Montag & Donnerstag', [1, 4]], ['Montag, Mittwoch & Freitag', [1, 3, 5]]]) {
        app.S.splits = [{ id: 'gk', name: `${name} – Ganzkörper`, isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }];
        for (let run = 0; run < 12; run++) {
          const dates = new Set();
          for (let k = 0; k < 10; k++) for (const d of days) {
            const r = rnd();
            if (r < 0.2) continue;                                             // ausgefallen
            const shift = r < 0.35 ? -1 - Math.floor(rnd() * 2) : r < 0.5 ? 1 + Math.floor(rnd() * 3) : 0;
            dates.add(app.addDays('2026-08-03', k * 7 + d - 1 + shift));
          }
          for (let k = 2; k < 10; k++) {
            const monday = app.addDays('2026-08-03', k * 7);
            const today = app.addDays(monday, 7);
            const past = [...dates].filter((d) => d < today);
            setSessions(past.map((d) => einheit(d, 'gk')));
            const by = [];
            let done = 0;
            for (let i = -14; i < 7; i++) {
              const date = app.addDays(monday, i);
              const st = app.dayStatus(date, today);
              const hit = st.kind === 'madeup' ? st.by : st.kind === 'workout' && st.split ? date : null;
              if (hit) { by.push(hit); if (i >= 0) done++; }
            }
            assert.equal(new Set(by).size, by.length, `${name}, ${monday}: doppelt gezählt`);
            assert.ok(done >= Math.min(days.length, past.filter((d) => d >= monday).length), `${name}, ${monday}: ${done} gezählt`);
          }
        }
      }
    });
  });
  test('Der Kalender liefert den Trainingstag aus dem Plan selbst, auch nach dem Austauschen des Plans', () => {
    mitPlan(() => {
      setSessions([einheit('2026-11-02', 'push')]);
      const pull = () => app.S.splits.find((x) => x.id === 'pull');
      assert.equal(app.splitForDate('2026-11-10'), pull());
      app.S.splits = app.S.splits.map((x) => ({ ...x }));
      assert.equal(app.splitForDate('2026-11-10'), pull());
    });
  });
  test('Nie gemachten Plan-Tag löschen oder verlegen: Vergangene Wochen bleiben, wie sie waren', () => {
    for (const fn of [() => app.deleteSplit('pull'), () => app.setSplitDays(app.S.splits.find((x) => x.id === 'pull'), [3], 'Pull')]) {
      mitPlan(() => {
        setSessions([einheit('2026-11-02', 'push'), einheit('2026-11-05', 'beine'), einheit('2026-11-09', 'push'), einheit('2026-11-12', 'beine')]);
        const offen = () => app.calendarMonth(2026, 10).open;
        const vorher = offen();
        assert.ok(vorher >= 2);
        fn();
        assert.equal(app.dayStatus('2026-11-10').kind, 'open');
        assert.equal(offen(), vorher);
      });
    }
  });
  test('An einem Plan-Tag etwas anderes trainiert: Das ausgefallene Training zählt im Kalender als offen', () => {
    mitPlan(() => {
      setSessions([einheit('2026-11-02', 'push'), einheit('2026-11-03', 'pull'), einheit('2026-11-05', 'beine'), einheit('2026-11-10', 'push'), einheit('2026-11-12', 'beine')]);
      const st = app.dayStatus('2026-11-10', '2026-11-13');
      assert.deepEqual([st.kind, st.missed && st.missed.id], ['workout', 'pull']);
      assert.equal(app.dayStatus('2026-11-09', '2026-11-13').kind, 'madeup');
      const cal = app.calendarMonth(2026, 10);
      assert.equal(cal.cells.find((c) => c.date === '2026-11-10').kind, 'workout');
      assert.equal(`${cal.missed[0].date} ${cal.missed[0].name}`, '2026-11-10 Pull');
      setSessions([...app.S.sessions, einheit('2026-11-14', 'pull')]);
      assert.equal(app.dayStatus('2026-11-10', '2026-11-15').missed, null, 'nachgeholt');
    });
  });
  test('Zwei Trainings am selben Wochentag (Plan aus 4.7.2): Beide zählen als geplant', () => {
    mitPlan(() => {
      app.S.splits.push({ id: 'bauch', name: 'Montag – Bauch', isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] });
      const plan = (extra) => {
        setSessions([einheit('2026-11-02', 'bauch'), einheit('2026-11-09', 'push'), einheit('2026-11-10', 'pull'), einheit('2026-11-12', 'beine'), ...extra]);
        const p = app.computeWeekReview({ sessions: app.S.sessions, exercises: [], machines: [], splits: app.S.splits, today: '2026-11-20', weekMonday: '2026-11-09', compareMode: 'prev' }).plan;
        return `${p.doneCount}/${p.plannedCount} ${p.items.filter((x) => x.splitId === 'bauch').map((x) => x.status)}`;
      };
      assert.equal(plan([einheit('2026-11-09', 'bauch')]), '4/4 done');
      assert.equal(plan([]), '3/4 missed');
    });
  });
  test('Ein Plan-Tag, der noch nie trainiert wurde, zählt als verpasst, sobald nach dem Plan trainiert wird', () => {
    mitPlan(() => {
      setSessions([einheit('2026-11-02', 'push'), einheit('2026-11-05', 'beine'), einheit('2026-11-09', 'push')]);
      assert.equal(app.dayStatus('2026-11-10', '2026-11-20').kind, 'open', 'Pull noch nie gemacht');
      const plan = () => { const r = app.computeWeekReview({ sessions: app.S.sessions, exercises: [], machines: [], splits: app.S.splits, today: '2026-11-20', weekMonday: '2026-11-02', compareMode: 'prev' }).plan; return `${r.doneCount}/${r.plannedCount}`; };
      assert.equal(plan(), '2/3');
      const id = app.S.splits[1].id;
      app.S.splits[1].id = `day_${new Date(2026, 10, 12, 12).getTime().toString(36)}_ab12c`;             // erst am 12. angelegt
      assert.equal(app.dayStatus('2026-11-10', '2026-11-20').kind, 'rest', 'gab es da noch nicht');
      assert.equal(app.dayStatus('2026-11-17', '2026-11-20').kind, 'open');
      app.S.splits[1].id = id;
      app.S.splits[1].items = [];
      assert.equal(app.dayStatus('2026-11-10', '2026-11-20').kind, 'rest', 'ohne Übungen ist nichts zu verpassen');
    });
  });
  test('Wochentag dazugenommen: Vergangenes wird nicht nachträglich „offen“, der Plan gilt ab heute', () => {
    mitPlan(() => {
      setSessions([einheit('2026-11-09', 'push'), einheit('2026-11-16', 'push'), einheit('2026-11-23', 'push')]);
      const offen = () => ['2026-11-13', '2026-11-20', '2026-11-27'].filter((d) => app.dayStatus(d).split);
      const push = app.S.splits[0];
      app.setSplitDays(push, [1, 5], 'Push');                                             // Mo → Mo & Fr
      assert.equal(app.dayStatus('2026-11-20').kind, 'rest');
      assert.equal(app.dayStatus('2026-12-04').kind, 'planned', 'ab heute gilt der neue Freitag');
      assert.equal(app.dayStatus('2026-12-04').split.id, 'push');
      assert.equal(app.dayStatus('2026-11-16').kind, 'workout');
      const vorher = JSON.stringify([push.daySince, push.past]);
      app.setSplitDays(push, [1, 5], 'Drücken');
      assert.equal(JSON.stringify([push.daySince, push.past]), vorher, 'Umbenennen ändert die Daten nicht');
      app.setSplitDays(push, [1], 'Push');
      assert.equal(push.daySince, undefined);
      assert.equal(offen().length, 0);
      const { daySince, ...ohne } = { ...push, daySince: { 5: TODAY } };
      assert.equal(app.normSplit(ohne).daySince, undefined, 'alte Backups ohne das Feld bleiben, wie sie sind');
      assert.equal(app.normSplit({ ...push, daySince: { 5: TODAY } }).daySince[5], TODAY);
    });
  });
  test('Tag ohne Plan ist Pause, nicht der erste Trainingstag', () => {
    mitPlan(() => {
      setSessions([]);
      app.S.splits = app.S.splits.filter((s) => s.id !== 'p2');                           // Pausentag am Wochenende gelöscht
      app.S.drafts = {};
      assert.equal(app.splitForDate('2026-12-05'), null);
      app.openDay('2026-12-05');
      assert.equal(app.S.draft.isRest, true);
      assert.equal(app.S.draft.entries.length, 0);
      app.S.splits.forEach((s) => { s.name = s.name.split(' – ')[1]; s.weekdays = []; });
      assert.equal(app.splitForDate('2026-12-05').id, 'push', 'ein Plan ganz ohne Wochentage schlägt den ersten Tag vor');
      setSessions([einheit('2026-12-04', app.S.splits[0].id)]);
      const naechster = app.splitForDate('2026-12-05');
      assert.ok(naechster.id !== app.S.splits[0].id && !naechster.isRest, 'danach das Training, das am längsten her ist');
      setSessions(app.S.splits.filter((s) => !s.isRest && s.items.length).map((s, i) => einheit(`2026-12-0${i + 1}`, s.id)));
      assert.equal(app.splitForDate('2026-12-10').id, app.S.sessions.slice().sort((x, y) => x.date.localeCompare(y.date))[0].splitId, 'alle einmal gemacht: von vorn');
    });
  });
  test('Plan geändert: Vergangene Wochen bleiben, wie sie waren (Wochentag verlegt, gelöscht, Pause, ohne festen Tag)', () => {
    const woche = (monday) => {
      const r = app.computeWeekReview({ sessions: app.S.sessions, exercises: [], machines: [], splits: app.S.splits, today: app.todayIso(), weekMonday: monday, compareMode: 'prev' }).plan;
      return `${r.doneCount}/${r.plannedCount} ${r.items.map((x) => `${x.splitId}:${x.status}`).join(' ')}`;
    };
    const von = [einheit('2026-11-02', 'push'), einheit('2026-11-03', 'pull'), einheit('2026-11-05', 'beine'),
      einheit('2026-11-09', 'push'), einheit('2026-11-12', 'beine')];                      // Pull am 10. verpasst
    const vorher = ['3/3 push:done pull:done beine:done', '2/3 push:done pull:missed beine:done'];
    const pruefe = (text) => { assert.equal(woche('2026-11-02'), vorher[0], text); assert.equal(woche('2026-11-09'), vorher[1], text); };
    const mit = (fn) => mitPlan(() => { setSessions(von); pruefe('unverändert'); fn(app.S.splits.find((s) => s.id === 'pull'), app.S.splits.find((s) => s.id === 'beine')); });
    mit((pull, beine) => {
      app.setSplitDays(pull, [3], 'Pull'); app.setSplitDays(beine, [6], 'Beine');
      pruefe('verlegt');
      assert.equal(app.dayStatus('2026-11-05').split.id, 'beine');
      assert.equal(app.dayStatus('2026-12-05').split.id, 'beine', 'ab jetzt Samstag');
      assert.equal(app.dayStatus('2026-12-03').split, null);
      assert.equal(JSON.stringify(app.normSplit(JSON.parse(JSON.stringify(beine))).past), JSON.stringify(beine.past), 'übersteht das Backup');
      app.setSplitDays(beine, [4], 'Beine');
      assert.equal(beine.past, undefined, 'am selben Tag zurück: wie vorher');
      pruefe('zurückgelegt');
    });
    mit((pull) => {
      app.deleteSplit('pull'); pruefe('gelöscht');
      assert.equal(app.splitForDate('2026-11-10'), null);
      const neu = app.createSplit({ name: 'Pull' }); app.setSplitDays(neu, [2], 'Pull');
      pruefe('neu angelegt');
      assert.equal(app.dayStatus('2026-12-01').kind, 'planned');
      app.deleteSplit('push'); pruefe('auch der Tag weg, der es aufbewahrt');
    });
    mit((pull) => { app.setSplitDays(pull, [2], 'Pull', true); pruefe('jetzt Pause'); app.setSplitDays(pull, [2], 'Pull', false); pruefe('wieder Training'); });
    mit((pull) => { app.setSplitDays(pull, [], 'Pull'); pruefe('ohne festen Tag'); assert.match(woche('2026-11-30'), /pull:pending/); });
    mit((pull, beine) => { app.setSplitDays(pull, [4], 'Pull'); pruefe('Donnerstag übernommen'); assert.equal(beine.past.length, 1); });
  });
  test('Training mitten in der Woche verlegt: Es zählt diese Woche nur einmal', () => {
    const sa = loadApp({ now: Date.UTC(2026, 11, 5, 11, 0, 0) });                         // Samstag, 5.12.
    const lauf = (logs) => {
      const sp = { id: 'beine', name: 'Freitag – Beine', isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] };
      sa.S.splits = [sp]; sa.S.drafts = {}; sa.S.draft = null;
      sa.S.sessions = logs.map((d) => einheit(d, 'beine')).reverse(); sa.Idx.touch();
      sa.setSplitDays(sp, [6], 'Beine');
      return ['2026-11-27', '2026-12-04', '2026-12-05', '2026-12-12'].map((d) => sa.dayStatus(d).kind).join(' ');
    };
    assert.equal(lauf(['2026-11-27', '2026-12-04']), 'workout workout rest planned', 'Freitag schon gemacht');
    assert.equal(sa.splitForDate('2026-12-05'), null);
    assert.equal(lauf(['2026-11-27']), 'workout rest planned planned', 'Freitag verpasst, heute dran');
    assert.equal(sa.splitForDate('2026-12-05').id, 'beine');
  });
  test('Plan ändern in jeder Lage: Vergangenes bleibt, die laufende Woche zählt richtig, nächste Woche gilt der neue Plan', () => {
    const ids = ['push', 'pull', 'beine', 'arme']; const fest = [1, 2, 4, 5];
    const day = (n) => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10);    // 0 = Montag, 30.11.
    const fehler = []; let faelle = 0; let nr = 0;
    for (let heute = 0; heute < 7; heute++) {
      const a = loadApp({ now: Date.UTC(2026, 10, 30 + heute, 17, 0, 0) });
      const woche = (m) => { const r = a.computeWeekReview({ sessions: a.S.sessions, exercises: [], machines: [], splits: a.S.splits, today: day(heute), weekMonday: m, compareMode: 'prev' }).plan; return r; };
      const text = (m) => woche(m).items.map((x) => `${x.splitId}:${x.status}:${x.plannedWdLabel}`).sort().join(' ');
      const leiste = (von, bis) => { let t = ''; for (let i = von; i < bis; i++) t += `${a.dayStatus(day(i)).kind} `; return t; };
      const wege = [[[3]], [[6]], [[1]], [[7]], [[3], [6]], [[7], [3]], [[6], [2]], [[], [6]], [[3, 6]], ['tausch'], ['loeschen'], ['pause']];
      for (const vor of ['done', 'fehlt', 'skip', 'nachgeholt']) for (const jetzt of ['done', 'fehlt', 'skip', 'nachgeholt', 'vorgezogen']) for (const wer of [0, 1, 2, 3]) for (const weg of wege) {
        if (nr++ % (process.env.ALLES ? 1 : 23)) continue;                             // jeder 23. Fall; ALLES=1 rechnet jeden
        const logs = [];
        const eintrag = (i, w, wd, art) => {
          const n = w * 7 + wd - 1 + (art === 'nachgeholt' ? 1 : art === 'vorgezogen' ? -1 : 0);
          if (art === 'fehlt' || n > heute) return;
          logs.push(art === 'skip' ? marke(day(n), ids[i], 'skip') : einheit(day(n), ids[i]));
        };
        ids.forEach((id, i) => { eintrag(i, -3, fest[i], 'done'); eintrag(i, -2, fest[i], 'done'); eintrag(i, -1, fest[i], i === wer ? vor : 'done'); eintrag(i, 0, fest[i], i === wer ? jetzt : 'done'); });
        a.S.splits = ids.map((id, i) => ({ id, order: i, isRest: false, name: a.joinSplitName([fest[i]], id), items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }));
        a.S.drafts = {}; a.S.draft = null; a.S.sessions = logs.sort((x, y) => y.date.localeCompare(x.date)); a.Idx.touch();
        const alt = [text(day(-21)), text(day(-14)), text(day(-7)), leiste(-21, 0)].join('|');
        const vorher = woche(day(0)); const sp = a.S.splits[wer]; const other = a.S.splits[(wer + 1) % 4];
        if (weg[0] === 'tausch') { const [x, y] = [fest[wer], fest[(wer + 1) % 4]]; a.setSplitDays(sp, [y], sp.id); a.setSplitDays(other, [x], other.id); }
        else if (weg[0] === 'loeschen') a.deleteSplit(sp.id);
        else if (weg[0] === 'pause') a.setSplitDays(sp, [fest[wer]], sp.id, true);
        else for (const tage of weg) a.setSplitDays(sp, tage, sp.id);
        const nachher = woche(day(0)); faelle++;
        const info = `heute ${heute + 1}, ${sp.id} vor ${vor} jetzt ${jetzt}, ${JSON.stringify(weg)}`;
        if (alt !== [text(day(-21)), text(day(-14)), text(day(-7)), leiste(-21, 0)].join('|')) fehler.push(`${info}: Vergangenes geändert`);
        if (nachher.doneCount !== vorher.doneCount) fehler.push(`${info}: gemacht ${vorher.doneCount} → ${nachher.doneCount}`);
        const fix = weg[0] === 'tausch' || (weg[0] !== 'loeschen' && weg[0] !== 'pause' && weg[weg.length - 1].length === 1 && !fest.some((f, i) => i !== wer && weg.flat().includes(f)));
        if (fix && nachher.plannedCount !== vorher.plannedCount) fehler.push(`${info}: geplant ${vorher.plannedCount} → ${nachher.plannedCount}`);
        const extra = (w) => w.items.filter((x) => x.status === 'extra').length;
        if (extra(nachher) !== extra(vorher)) fehler.push(`${info}: Extra ${extra(vorher)} → ${extra(nachher)}`);
        const soll = new Set(a.S.splits.filter((x) => !x.isRest).flatMap((x) => a.splitParts(x).days));
        for (let i = 14; i < 21; i++) if (Boolean(a.dayStatus(day(i)).split) !== soll.has(i - 13)) fehler.push(`${info}: übernächste Woche Tag ${i - 13}`);
      }
    }
    assert.ok(faelle > 250);
    assert.equal(fehler.length, 0, `${fehler.length} von ${faelle}:\n${fehler.slice(0, 25).join('\n')}`);
  });
  test('Plan zweimal in einer Woche geändert (Prüfrunde 6): Pause bleibt Pause, Tausch verliert nichts, Vorwoche bleibt', () => {
    const tage = [1, 2, 4, 5]; const ids = ['push', 'pull', 'beine', 'arme'];
    const day = (n) => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10);
    const lauf = (logs, schritte) => {
      let splits = ids.map((id, i) => ({ id, order: i, isRest: false, name: app.joinSplitName([tage[i]], id), items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }));
      let sessions = logs.map(([n, id]) => einheit(day(n), id)); let a; let heute;
      for (const [n, was] of schritte) {
        heute = n; a = loadApp({ now: Date.UTC(2026, 10, 30 + n, 17, 0, 0) });
        const setze = () => { a.S.splits = splits; a.S.sessions = sessions.slice().sort((x, y) => y.date.localeCompare(x.date)); a.S.drafts = {}; a.S.draft = null; a.Idx.touch(); };
        setze();
        if (typeof was === 'string') sessions = [...sessions, einheit(day(n), was)]; else was(a, (id) => a.S.splits.find((s) => s.id === id));
        splits = a.S.splits.map((s) => a.normSplit(JSON.parse(JSON.stringify(s)))); setze();
      }
      const w = (m) => { const r = a.computeWeekReview({ sessions: a.S.sessions, exercises: [], machines: [], splits: a.S.splits, today: day(heute), weekMonday: day(m), compareMode: 'prev' }).plan; return `${r.doneCount} von ${r.plannedCount}`; };
      const dran = a.splitForDate(day(heute));
      return { diese: w(0), vorige: w(-7), dran: dran ? dran.id : null };
    };
    const voll = [[-7, 'push'], [-6, 'pull'], [-4, 'beine'], [-3, 'arme']];
    const pause = lauf(voll, [[0, 'push'], [0, (a, s) => a.setSplitDays(s('pull'), [2], 'pull', true)], [3, (a, s) => a.setSplitDays(s('beine'), [4], 'Beine neu')]]);
    assert.equal(pause.diese, '1 von 3', 'Pause gemachter Tag kommt nicht zurück');
    const tausch = lauf(voll, [[0, 'push'], [0, (a, s) => a.setSplitDays(s('beine'), [2], 'beine')], [1, 'beine'], [2, (a, s) => a.setSplitDays(s('pull'), [4], 'pull')], [3, () => {}]]);
    assert.equal(tausch.diese, '2 von 4'); assert.equal(tausch.dran, 'pull', 'das verdrängte Training ist am neuen Tag dran');
    const vorwoche = lauf([[-14, 'pull'], [-12, 'beine'], [-10, 'arme'], [-7, 'push']], [[0, (a, s) => a.setSplitDays(s('beine'), [3], 'beine')], [2, 'beine'], [3, (a, s) => a.setSplitDays(s('push'), [1], 'Drücken')]]);
    assert.equal(vorwoche.vorige, '1 von 4', 'die Vorwoche wird nicht umgeschrieben');
    assert.equal(vorwoche.diese, '1 von 4'); assert.equal(vorwoche.dran, null);
  });
  test('Plan an verschiedenen Tagen einer Woche ändern: zufällige Wochen, nach jeder Änderung stimmt alles', () => {
    const ids = ['push', 'pull', 'beine', 'arme'];
    const day = (n) => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10);
    const apps = Array.from({ length: 14 }, (_, i) => loadApp({ now: Date.UTC(2026, 10, 30 + i, 17, 0, 0) }));
    const fehler = []; const runden = process.env.ALLES ? Number(process.env.ALLES) * 1000 : 60; let schritte = 0;
    const extraLaeufe = [8718, 9267, 9678, 12426, 15243, 15849];             // fielen in einem langen Lauf auf
    for (const seed of [...(process.env.AB ? [] : extraLaeufe), ...Array.from({ length: runden }, (_, i) => i + 1 + Number(process.env.AB || 0))]) {
      let x = seed * 7919; const rnd = (n) => { x = (x * 48271) % 2147483647; return x % n; };
      const plan = [[1], [2], [4], [5]]; if (seed % 3 === 0) plan[0] = [1, 6]; if (seed % 7 === 0) plan[3] = [];
      let splits = ids.map((id, i) => ({ id, order: i, isRest: false, name: apps[0].joinSplitName(plan[i], id), items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }));
      let sessions = []; const verlauf = []; const wieder = new Set();
      for (let w = -3; w < 0; w++) ids.forEach((id, i) => (plan[i].length ? plan[i] : [3]).forEach((wd) => {
        const r = w === -1 ? rnd(6) : 0; const n = w * 7 + wd - 1;
        if (r === 4) sessions.push(marke(day(n), id, 'skip')); else if (r !== 5) sessions.push(einheit(day(n), id));
      }));
      for (let heute = 0; heute < 14; heute++) {
        const a = apps[heute];
        a.S.splits = splits; a.S.sessions = sessions.sort((p, q) => q.date.localeCompare(p.date)); a.S.drafts = {}; a.S.draft = null; a.Idx.touch();
        const woche = (m) => a.computeWeekReview({ sessions: a.S.sessions, exercises: [], machines: [], splits: a.S.splits, today: day(heute), weekMonday: m, compareMode: 'prev' }).plan;
        const text = (m) => woche(m).items.map((i) => `${i.splitId}:${i.status}:${i.plannedWdLabel}`).sort().join(' ');
        const montag = heute < 7 ? 0 : 7;
        const frueher = () => { let t = ''; for (let m = -21; m < montag; m += 7) t += `${text(day(m))}|`; for (let i = -21; i < montag; i++) t += `${a.dayStatus(day(i)).kind} `; return t; };
        const aendern = () => {
          const sp = a.S.splits[rnd(a.S.splits.length)]; const tage = a.splitParts(sp).days; const art = rnd(8);
          const vorher = woche(day(montag)); const alt = frueher(); const altText = text(day(montag)); const belegt = new Set(a.S.splits.filter((s) => s !== sp && !s.isRest).flatMap((s) => a.splitParts(s).days));
          let gleichViel = false; let gleich = false; let zurueck = false;               // am selben Tag ein- und ausgeschaltet
          if (art === 0) { a.setSplitDays(sp, tage, `${sp.id} neu`); gleich = true; verlauf.push(`Tag ${heute + 1}: ${sp.id} umbenannt`); }
          else if (art === 1) { if (sp.isRest) wieder.add(`${heute}${sp.id}`); else zurueck = wieder.has(`${heute}${sp.id}`); a.setSplitDays(sp, tage, sp.id, !sp.isRest); verlauf.push(`Tag ${heute + 1}: ${sp.id} ${sp.isRest ? 'Pause' : 'wieder Training'}`); }
          else if (art === 2 && a.S.splits.length > 2) { a.deleteSplit(sp.id); verlauf.push(`Tag ${heute + 1}: ${sp.id} gelöscht`); }
          else {
            const neu = [...new Set(tage.length ? tage.map(() => 1 + rnd(7)) : [1 + rnd(7)])].sort();
            gleichViel = !sp.isRest && vorher.items.some((i) => i.splitId === sp.id && i.status !== 'extra') && neu.length === tage.length && !neu.some((d) => belegt.has(d));
            a.setSplitDays(sp, neu, sp.id); verlauf.push(`Tag ${heute + 1}: ${sp.id} ${tage} → ${neu}`);
          }
          schritte++;
          const nachher = woche(day(montag)); const extra = (r) => r.items.filter((i) => i.status === 'extra').length; const los = a.S.splits.some((s) => !s.isRest && !a.splitParts(s).days.length) || seed % 7 === 0;
          const melde = (t) => fehler.push(`Lauf ${seed}: ${t}\n   ${verlauf.join('; ')}\n   Einheiten: ${sessions.filter((s) => s.date >= day(-7)).map((s) => `${s.date.slice(5)} ${s.splitId}${s.skipKind || ''}`).reverse().join(', ')}\n   vorher ${altText}\n   nachher ${text(day(montag))}`);
          if (alt !== frueher()) melde('Vergangenes geändert');
          else if (gleich && altText !== text(day(montag))) melde('Umbenennen ändert die Woche');
          else if (zurueck) return;
          else if (nachher.doneCount < vorher.doneCount) melde('gemachtes Training verloren');
          else if (extra(nachher) > extra(vorher)) melde('Extra dazugekommen');
          else if (gleichViel && !los && !sp.planLost && nachher.plannedCount !== vorher.plannedCount && !(nachher.plannedCount > vorher.plannedCount && nachher.plannedCount <= new Set(a.S.splits.filter((s) => !s.isRest).flatMap((s) => a.splitParts(s).days)).size)) melde(`geplant ${vorher.plannedCount} → ${nachher.plannedCount}`);
          const soll = new Set(a.S.splits.filter((s) => !s.isRest).flatMap((s) => a.splitParts(s).days));
          for (let i = montag + 14; i < montag + 21; i++) if (Boolean(a.dayStatus(day(i)).split) !== soll.has((i % 7) + 1)) { melde(`übernächste Woche, Tag ${(i % 7) + 1}`); break; }
        };
        if (rnd(4) === 0) aendern();
        const dran = a.dayStatus(day(heute)).split; const r = rnd(10);
        const wer = dran && r < 7 ? dran.id : r === 8 ? a.S.splits[rnd(a.S.splits.length)].id : null;
        if (wer && a.S.splits.some((s) => s.id === wer)) { sessions = [einheit(day(heute), wer), ...a.S.sessions]; verlauf.push(`Tag ${heute + 1}: ${wer} trainiert`); }
        else if (dran && r === 9) { sessions = [marke(day(heute), dran.id, 'skip'), ...a.S.sessions]; verlauf.push(`Tag ${heute + 1}: ${dran.id} Skip`); } else sessions = a.S.sessions;
        a.S.sessions = sessions; a.Idx.touch();
        if (rnd(3) === 0) aendern();
        if (rnd(6) === 0) aendern();
        splits = a.S.splits.map((s) => a.normSplit(JSON.parse(JSON.stringify(s))));
      }
    }
    const arten = {}; for (const f of fehler) { const k = f.split('\n')[0].replace(/Lauf \d+: /, ''); arten[k] = (arten[k] || 0) + 1; }
    assert.ok(schritte > 300);
    assert.equal(fehler.length, 0, `${fehler.length} von ${schritte} ${JSON.stringify(arten)}:\n${fehler.sort((p, q) => p.length - q.length).slice(0, 6).join('\n')}`);
  });
  test('Bekommt ein Trainingstag den Tag der Pause, verschwindet der leere Pausentag', () => {
    mitPlan(() => {
      setSessions([]);
      app.setSplitDays(app.S.splits[1], [2, 3], 'Pull');
      same(app.S.splits.map((s) => s.id), ['push', 'pull', 'beine', 'p2']);
    });
  });
  test('Übung mitten im Training gelöscht: Die eingetragenen Sätze zählen weiter für ihren Muskel', () => {
    const a = loadApp({ now: NOW });
    const ex = a.createExercise({ name: 'Kabelzug über Kreuz', category: 'Brust', machineName: 'Turm', unit: 'kg', secondaryCategories: ['Schultern'] });
    a.S.sessions = []; a.S.drafts = {}; a.Idx.touch();
    a.S.draft = { splitId: '', splitName: 'Training', isRest: false, date: TODAY, touched: true, entries: [{ entryId: 'e', exerciseId: ex.id, machineId: a.Idx.machinesOf(ex.id)[0].id, sets: [{ sid: 'a', type: 'normal', weight: '40', reps: '10', partials: 0, drops: [], completed: true }] }] };
    a.deleteExercise(ex.id);
    a.S.draft = a.normDraft(JSON.parse(JSON.stringify(a.S.draft)));                       // übersteht einen Neustart
    const rec = a.finishDraft('all');
    assert.equal(rec.entries[0].category, 'Brust');
    const count = (id) => a.weeklyVolume().rows.find((r) => r.id === id).count;
    assert.equal(count('Brust'), 1); assert.equal(count('Schultern'), 0.5);
  });
  test('Körpergewicht-Übung mitten im Training gelöscht: Das Körpergewicht zählt im gespeicherten Satz weiter', () => {
    const a = loadApp({ now: NOW });
    a.Nutri.weights = a.normWeightList([{ id: 'w', date: TODAY, kg: 80 }]);
    const ex = a.createExercise({ name: 'Dips eng', category: 'Brust', machineName: 'Barren', unit: 'kg', bodyweight: true, bwPct: '100', bwClothingKg: '0', bwBelt: false });
    a.S.sessions = []; a.S.drafts = {}; a.Idx.touch();
    a.S.draft = { splitId: '', splitName: 'Training', isRest: false, date: TODAY, touched: true, entries: [{ entryId: 'e', exerciseId: ex.id, machineId: a.Idx.machinesOf(ex.id)[0].id, sets: [{ sid: 'a', type: 'normal', weight: '5', reps: '9', partials: 0, drops: [], completed: true }] }] };
    a.deleteExercise(ex.id);
    a.S.draft = a.normDraft(JSON.parse(JSON.stringify(a.S.draft)));
    assert.equal(a.finishDraft('all').entries[0].sets[0].weight, 85);
  });
  test('Freies Training an einem Pausentag heißt „Freies Training“, nicht „Pause“; Gespeichertes behält seinen Namen', () => {
    mitPlan(() => {
      setSessions([]);
      app.S.draft = { splitId: 'p1', splitName: 'Mittwoch – Pause', isRest: true, date: '2026-11-25', touched: true, entries: [{ entryId: 'e', exerciseId: 'ex1', machineId: 'm1', sets: [{ sid: 'a', type: 'normal', weight: '40', reps: '10', partials: 0, drops: [], completed: true }] }] };
      const rec = app.finishDraft('all');
      assert.equal(rec.splitName, 'Freies Training');
      assert.equal(rec.isRestDay, false);
      app.S.sessions.find((s) => s.id === rec.id).splitName = 'Training';
      app.S.draft = { ...app.S.draft || {}, editingSessionId: rec.id, splitId: 'p1', splitName: 'Training', isRest: false, date: '2026-11-25', touched: true, entries: [{ entryId: 'e', exerciseId: 'ex1', machineId: 'm1', sets: [{ sid: 'a', type: 'normal', weight: '45', reps: '10', partials: 0, drops: [], completed: true }] }] };
      assert.equal(app.finishDraft('all').splitName, 'Training');
    });
  });
  test('Wochenseite und Kalender rechnen gleich: jeder geplante Tag zählt, Nachgeholtes auch über die Woche hinaus', () => {
    const tag = (id, name) => ({ id, name, isRest: false, items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] });
    const woche = (sessions, weekMonday) => app.computeWeekReview({ sessions, exercises: [], machines: [], splits: [tag('gk', 'Mo, Mi & Fr – Ganzkörper')], today: TODAY, weekMonday, compareMode: 'prev' }).plan;
    const alle = [einheit('2026-11-09', 'gk'), einheit('2026-11-11', 'gk'), einheit('2026-11-13', 'gk'), einheit('2026-11-16', 'gk')];
    const p = woche(alle, '2026-11-16');
    same([p.doneCount, p.plannedCount], [1, 3]);
    same(p.items.map((x) => x.status), ['done', 'missed', 'missed']);
    // Freitag am Samstag nachgeholt (gleiche Woche) und Freitag am Sonntag der Woche davor vorgezogen
    const q = woche([...alle, einheit('2026-11-18', 'gk'), einheit('2026-11-21', 'gk')], '2026-11-16');
    same([q.doneCount, q.plannedCount], [3, 3]);
    assert.equal(q.items[2].note, 'Sa nachgeholt');
    // Nur montags geplant, am Montag darauf ist wieder Training; das Nachholen vom Freitag liegt in der nächsten Woche
    const fr = (sessions, weekMonday) => app.computeWeekReview({ sessions, exercises: [], machines: [], splits: [tag('b', 'Freitag – Beine')], today: TODAY, weekMonday, compareMode: 'prev' });
    const liste = [einheit('2026-11-13', 'b'), einheit('2026-11-23', 'b'), einheit('2026-11-27', 'b')];
    assert.equal(fr(liste, '2026-11-16').plan.items[0].note, 'Fr, nachgeholt am 23.11.');
    const danach = fr(liste, '2026-11-23');
    same([danach.plan.doneCount, danach.plan.plannedCount], [1, 1]);
    assert.match(danach.sessionGroups.find((g) => g.date === '2026-11-23').catchupLabel, /nachgeholt \(Plan: Fr, 20\.11\.\)/);
  });
  test('Plan ohne feste Wochentage: Jede Einheit der Woche ist zu sehen, geplant bleibt einmal', () => {
    const frei = [{ id: 'gk', name: 'Ganzkörper', isRest: false, weekdays: [], items: [{ exerciseId: 'ex1', defaultMachineId: 'm1' }] }];
    const liste = [einheit('2026-11-16', 'gk'), einheit('2026-11-18', 'gk'), einheit('2026-11-20', 'gk')];
    const r = app.computeWeekReview({ sessions: liste, exercises: [], machines: [], splits: frei, today: TODAY, weekMonday: '2026-11-16', compareMode: 'prev' });
    same([r.plan.loose, r.plan.doneCount, r.plan.plannedCount, r.totals.workouts], [true, 1, 1, 3]);
    same(r.plan.items.map((x) => x.note), ['Mo', 'Mi, noch einmal', 'Fr, noch einmal']);
    const fest = app.computeWeekReview({ sessions: liste, exercises: [], machines: [], splits: [{ ...frei[0], name: 'Mo – Ganzkörper', weekdays: undefined }], today: TODAY, weekMonday: '2026-11-16', compareMode: 'prev' });
    same([fest.plan.loose, fest.plan.doneCount, fest.plan.plannedCount], [false, 1, 1]);
  });
  test('Drop-Stufen: graue Werte gelten auch bei neuer Last, halb ausgefüllte gehen nicht still verloren', () => {
    setSessions([app.normSession({ id: 'alt', date: '2026-11-23', splitId: 'x', splitName: 'x', entries: [{ exerciseId: 'exd', machineId: 'md', sets: [{ weight: 60, reps: 8, type: 'dropset', drops: [{ weight: 40, reps: 6 }, { weight: 30, reps: 5 }] }] }] })]);
    const satz = (mehr) => ({ sid: 'a', type: 'dropset', weight: '', reps: '', partials: null, drops: [{ weight: '', reps: '' }, { weight: '', reps: '' }], completed: false, ...mehr });
    const e = { entryId: 'e', exerciseId: 'exd', machineId: 'md', sets: [satz({ weight: '62,5', reps: '8' })] };
    app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
    assert.equal(app.completeSet(e, 0).ok, true);
    same(e.sets[0].drops.map((d) => [d.weight, d.reps]), [['40', '6'], ['30', '5']]);
    app.uncompleteSet(e.sets[0]);
    same(e.sets[0].drops.map((d) => [d.weight, d.reps]), [['', ''], ['', '']]);
    assert.equal(e.sets[0].weight, '62,5', 'selbst Getipptes bleibt');
    e.sets[0] = satz({ weight: '60', reps: '8', drops: [{ weight: '45', reps: '' }] });
    same(app.pendingRows(app.S.draft).map((p) => [p.kind, p.drop, p.missing]), [['ghostable', 0, 'reps']]);
    // Wiederholungen grau, dazu eine Drop-Stufe ohne Vorwert: Der Satz lässt sich ergänzen, die halbe Stufe wird gemeldet
    e.sets[0] = satz({ weight: '60', drops: [{ weight: '45', reps: '' }] });
    same(app.pendingRows(app.S.draft).map((p) => [p.kind, p.drop ?? 'ganz']), [['ghostable', 'ganz']]);
    e.sets[0] = satz({ weight: '60', drops: [{ weight: '45', reps: '6' }, { weight: '35', reps: '5' }, { weight: '20', reps: '' }] });
    same(app.pendingRows(app.S.draft).map((p) => [p.kind, p.drop ?? 'ganz', p.missing]), [['ghostable', 'ganz', 'reps'], ['incomplete', 2, 'reps']]);
    e.sets[0] = satz({ weight: '60', reps: '8', drops: [{ weight: '45', reps: '' }] });
    e.exerciseId = 'neu';
    same(app.pendingRows(app.S.draft).map((p) => [p.kind, p.drop]), [['incomplete', 0]]);
  });
  test('Ungespeicherte Änderungen an einer Einheit überstehen auch einen Tag Pause', () => {
    const sess = session('2026-11-20');
    setSessions([sess]);
    const d = { ...app.draftFromSession(sess), editDirty: true, viewTs: NOW - 30 * 3600 * 1000 };
    app.restoreView(d);
    assert.equal(app.S.draft.editingSessionId, sess.id);
    app.restoreView({ ...d, editDirty: false });
    assert.equal(app.S.draft.date, TODAY, 'ohne Änderungen geht es bei heute weiter');
  });
  test('Vorwert für einen dazugenommenen Satz: der letzte abgehakte Satz von heute (ein Tipp genügt)', () => {
    setSessions([]);
    const leer = (sid) => ({ sid, type: 'normal', weight: '', reps: '', partials: null, drops: [], completed: false });
    const e = { entryId: 'e', exerciseId: 'neu', machineId: 'neu', sets: [{ ...leer('a'), weight: '40', reps: '10' }, leer('b')] };
    app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
    assert.equal(app.completeSet(e, 1).ok, false, 'solange nichts abgehakt ist, gibt es keinen Vorschlag');
    assert.equal(app.completeSet(e, 0).ok, true);
    assert.equal(app.completeSet(e, 1).ok, true);
    same([e.sets[1].weight, e.sets[1].reps], ['40', '10']);
  });
  test('Graue Partials gelten wie die grauen Wiederholungen, eigene Wiederholungen beginnen ohne', () => {
    setSessions([app.normSession({ id: 'v', date: '2026-11-23', splitId: 'x', splitName: 'x', entries: [{ exerciseId: 'neu', machineId: 'neu', sets: [{ weight: 6, reps: 10, partials: 1 }] }] })]);
    const satz = (weight, reps) => {
      const e = { entryId: 'e', exerciseId: 'neu', machineId: 'neu', sets: [{ sid: 'a', type: 'normal', weight, reps, partials: null, drops: [], completed: false }] };
      app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
      assert.equal(app.completeSet(e, 0).ok, true);
      return e.sets[0];
    };
    const wert = (s) => [s.weight, s.reps, s.partials];
    same(wert(satz('', '')), ['6', '10', 1]);
    same(wert(satz('7', '')), ['7', '10', 1], 'nur das Gewicht neu');
    same(wert(satz('', '12')), ['6', '12', 0]);
    const s = satz('7', ''); app.uncompleteSet(s);
    same(wert(s), ['7', '', null], 'Haken weg: wieder nur das Getippte');
  });
  test('Unmögliche Werte lassen sich nicht abhaken', () => {
    setSessions([]);
    const e = { entryId: 'e', exerciseId: 'neu', machineId: 'neu', sets: [{ sid: 'a', type: 'normal', weight: '-20', reps: '8', partials: null, drops: [], completed: false }] };
    app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
    const tip = (w, r) => { Object.assign(e.sets[0], { weight: w, reps: r }); return app.completeSet(e, 0); };
    same([tip('99999', '8').missing, tip('80', '9999').missing], ['weight', 'reps']);
    same(app.pendingRows(app.S.draft).map((x) => [x.kind, x.missing]), [['incomplete', 'reps']]);
    assert.equal(tip('-20', '8').ok, true, 'Unterstützung am Gerät, z. B. Klimmzüge mit −20 kg');
  });
  test('Körpergewicht erst später eingetragen: das Zusatzgewicht von vorher bleibt der Vorwert', () => {
    const oldEx = app.S.exercises; const oldW = app.Nutri.weights;
    app.S.exercises = [...oldEx, app.normExercise({ id: 'dip', name: 'Dips', category: 'Brust', bodyweight: true })];
    app.Idx.touch();
    setSessions([app.normSession({ id: 'v', date: '2026-11-23', splitId: 'x', splitName: 'x', entries: [{ exerciseId: 'dip', machineId: 'dm', sets: [{ weight: 5, reps: 12 }] }] })]);
    app.Nutri.weights = app.normWeightList([{ id: 'w', date: '2026-11-25', kg: 80 }]);
    const e = { entryId: 'e', exerciseId: 'dip', machineId: 'dm', sets: [{ sid: 'a', type: 'normal', weight: '', reps: '', partials: null, drops: [], completed: false }] };
    app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
    assert.equal(app.entryBwState(e, TODAY).hasBodyKg, true);
    assert.equal(app.completeSet(e, 0).ok, true);
    same([e.sets[0].weight, e.sets[0].reps], ['5', '12']);
    app.S.exercises = oldEx; app.Nutri.weights = oldW; app.Idx.touch();
  });
  test('Körpergewicht-Übung zum ersten Mal, noch nichts gewogen, Drop-Stufe halb ausgefüllt: wird gemeldet, kein Absturz', () => {
    const oldEx = app.S.exercises; const oldW = app.Nutri.weights;
    app.S.exercises = [...oldEx, app.normExercise({ id: 'dip', name: 'Dips', category: 'Brust', bodyweight: true })];
    app.Nutri.weights = []; app.Idx.touch(); setSessions([]);
    const e = { entryId: 'e', exerciseId: 'dip', machineId: 'dm', sets: [{ sid: 'a', type: 'dropset', weight: '', reps: '8', partials: null, drops: [{ weight: '5', reps: '' }], completed: false }] };
    app.S.draft = { date: TODAY, entries: [e], splitId: 'x', splitName: 'x' };
    same(app.pendingRows(app.S.draft).map((x) => [x.kind, x.drop ?? 'ganz', x.missing]), [['ghostable', 'ganz', 'weight'], ['incomplete', 0, 'reps']]);
    app.S.exercises = oldEx; app.Nutri.weights = oldW; app.Idx.touch();
  });
  test('Gibt es den Trainingstag nicht mehr, zählt eine geänderte Einheit nicht plötzlich für einen anderen', () => {
    const old = app.S.splits;
    app.S.splits = [app.normSplit({ id: 'beine', order: 1, name: 'Montag – Beine', items: [] })];
    const s = { ...session(TODAY), splitId: 'weg', splitName: 'Pull' };
    setSessions([s]);
    assert.equal(app.draftFromSession(s).splitId, 'weg');
    app.S.splits = old;
  });
  test('Zeit seit dem letzten Satz: läuft bei genau einer Übung und wandert beim Verschieben nicht', () => {
    const ent = (entryId, ...done) => ({ entryId, sets: done.map((at) => ({ completed: at > 0, at })) });
    const id = (list, keep) => (app.sinceSetEntry(list, keep) || {}).entryId;
    const a = ent('a', 100, 0); const b = ent('b', 0, 0); const c = ent('c', 0, 0); const full = ent('f', 200, 300);
    assert.equal(id([a, b, c]), 'a');
    assert.equal(id([b, a, c]), 'a', 'angefangene Übung nach unten verschoben');
    assert.equal(id([full, b, c]), 'b', 'fertig: nächste offene Übung');
    assert.equal(id([full, c, b], 'b'), 'b', 'die nächste verschoben: Zeit bleibt bei ihr');
    assert.equal(id([b, full, c], 'b'), 'b', 'die fertige verschoben');
    assert.equal(id([full, c], 'b'), 'c', 'gemerkte Übung entfernt');
    assert.equal(id([b, full]), 'b', 'nur davor ist noch etwas offen');
    assert.equal(id([full]), undefined);
    assert.equal(id([b, c]), undefined, 'ohne Haken keine Zeit');
  });

  test('Zeit seit dem letzten Satz: richtig berechnet und still', () => {
    const t = 1_800_000_000_000;
    const entries = [
      { sets: [{ completed: true, at: t }, { completed: true, at: t + 92_000 }] },
      { sets: [{ completed: false, at: t + 500_000 }, { completed: true }] }
    ];
    assert.equal(app.lastSetDoneAt(entries), t + 92_000, 'offene Sätze und alte Haken ohne Zeit zählen nicht');
    assert.equal(app.lastSetDoneAt(entries, t + 92_000), t);
    assert.equal(app.lastSetDoneAt([]), 0);
    assert.equal(app.fmtSinceSet(t, t + 92_000), '1:32');
    assert.equal(app.fmtSinceSet(t, t + 5_000), '0:05');
    assert.equal(app.fmtSinceSet(t, t + 754_000), '12:34');
    assert.equal(app.fmtSinceSet(0, t), '');
    assert.equal(app.fmtSinceSet(t, t + 20 * 60_000), '', 'verschwindet nach 20 Minuten');
    assert.equal(app.fmtSinceSet(t, t - 1), '');
  });
  test('Art bleibt nur an Tagen ohne Sätze erhalten, Unbekanntes fällt weg', () => {
    assert.equal(app.normSession({ id: 'a', date: TODAY, isRestDay: true, skipKind: 'skip', entries: [] }).skipKind, 'skip');
    assert.equal(app.normSession({ id: 'b', date: TODAY, isRestDay: true, skipKind: 'sick', entries: [] }).skipKind, 'sick');
    assert.equal(app.normSession({ id: 'c', date: TODAY, isRestDay: true, skipKind: 'faul', entries: [] }).skipKind, undefined);
    assert.equal(session(TODAY).skipKind, undefined);
  });
  test('Kalender: eigene Markierung, Krank zählt nicht gegen die Quote, Skip schon', () => {
    mitPlan(() => {
      setSessions([
        einheit('2026-10-26', 'push'), einheit('2026-10-27', 'pull'), einheit('2026-10-29', 'beine'),
        einheit('2026-11-02', 'push'),                                                    // Mo wie geplant
        marke('2026-11-03', 'pull', 'sick'),                                              // Di krank
        marke('2026-11-05', 'beine', 'skip')                                              // Do Skip
      ]);
      const cal = app.calendarMonth(2026, 10);
      const kindOf = (d) => cal.cells.find((c) => c.date === d).kind;
      assert.equal(kindOf('2026-11-03'), 'sick');
      assert.equal(kindOf('2026-11-05'), 'skip');
      assert.equal(kindOf('2026-11-04'), 'rest', 'Pausentag zählt von selbst');
      assert.equal(cal.skipped, 1);
      assert.equal(cal.sick, 1);
      assert.equal(cal.workouts, 1);
      assert.equal(cal.open, 9, 'nur verpasste Trainings: Mo, Di, Do vom 9. bis 26.11. und Mo heute nicht');
      assert.equal(cal.rate, Math.round((1 / (1 + 9 + 1)) * 100));
    });
  });
  test('Training am selben Tag gewinnt über eine Markierung', () => {
    setSessions([session('2026-11-10'), app.normSession({ id: 'x', date: '2026-11-10', isRestDay: true, skipKind: 'skip', entries: [] })]);
    assert.equal(app.calendarMonth(2026, 10).cells.find((c) => c.date === '2026-11-10').kind, 'workout');
  });
  test('geskippte und kranke Tage gelten in der Ernährung als Ruhetag', () => {
    setSessions([app.normSession({ id: 'k2', date: '2026-11-25', isRestDay: true, skipKind: 'sick', entries: [] })]);
    assert.equal(app.isTrainingDay('2026-11-25'), false);
  });
  test('Backup behält die Markierung', () => {
    const b = {
      app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION,
      data: {
        exercises: [{ id: 'ex1', name: 'Bankdrücken' }], machines: [], splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }],
        sessions: [{ id: 's1', date: TODAY, splitName: 'Push', isRestDay: true, skipKind: 'skip', entries: [] }]
      }
    };
    assert.equal(app.parseBackup(JSON.stringify(b)).data.sessions[0].skipKind, 'skip');
  });
});

describe('Sicherheit & Robustheit', () => {
  test('HTML-Vorlagen maskieren Eingaben (Schutz vor eingeschleustem HTML, z. B. aus Open Food Facts)', () => {
    const name = '<img src=x onerror=alert(1)>"&\'';
    const out = String(app.html`<b title="${name}">${name}</b>`);
    assert.equal(out.includes('<img'), false);
    assert.match(out, /&lt;img src=x onerror=alert\(1\)&gt;&quot;&amp;&#39;|&lt;img src=x onerror=alert\(1\)&gt;&quot;&amp;&#x27;/);
    assert.equal(String(app.html`${app.raw('<i>ok</i>')}`), '<i>ok</i>');           // nur ausdrücklich erlaubtes HTML
    assert.equal(String(app.html`${['<a>', '<b>']}`).includes('<a>'), false);         // auch in Listen
  });
  test('kaputte gespeicherte Daten führen nicht zum Absturz', () => {
    assert.equal(app.normNutriEntry(null), null);
    assert.equal(app.normNutriEntry('Text'), null);
    assert.equal(app.normFood({ id: 'x' }), null);                                     // ohne Namen
    same(app.normGoalList('kaputt'), []);
    same(app.normWeightList({ a: 1 }), []);
    assert.equal(app.normSession({ id: 's', date: TODAY, entries: 'kaputt' }).entries.length, 0);
    const f = app.normFood({ id: 'f', name: 'X', per100: { kcal: 'abc', protein: -5 }, portions: [{ label: '', grams: 30 }, { label: 'Scoop', grams: 'x' }] });
    same(f.per100, { kcal: 0, carbs: 0, protein: 0, fat: 0, fiber: 0 });
    assert.equal(f.portions.length, 0);
  });
  test('Keine Ausdrücke, an denen ältere iPhones (vor iOS 16.4) schon beim Laden scheitern', () => {
    const dir = new URL('../js/', import.meta.url);
    for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\(\?<[=!]/, `${f}: Lookbehind`);
  });
  test('Service Worker ist gültiges JavaScript', async () => {
    const { readFileSync } = await import('node:fs');
    const vm = await import('node:vm');
    const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    assert.doesNotThrow(() => new vm.Script(sw, { filename: 'sw.js' }));
  });
  test('index.html ist vollständig (der Service Worker cacht nur komplette Seiten)', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.ok(html.trimEnd().endsWith('</html>'));
    assert.equal((html.match(/<script type="module" src="\.\/js\/app\.js"><\/script>/g) || []).length, 1);
  });
});

describe('Training: Zusammenfassung und Vorwerte', () => {
  beforeEach(() => {
    app.S.machines = [{ id: 'm1', exerciseId: 'ex1', name: 'Langhantel', unit: 'kg' }];
    app.S.exercises = [{ id: 'ex1', name: 'Bankdrücken', category: 'Brust' }];
    setSessions([
      app.normSession({ id: 'a', date: '2026-11-20', splitName: 'Push', entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [
        { weight: 40, reps: 10, type: 'warmup', completed: true }, { weight: 80, reps: 8, completed: true }, { weight: 80, reps: 6, completed: true }] }] }),
      app.normSession({ id: 'b', date: '2026-11-27', splitName: 'Push', entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [
        { weight: 82.5, reps: 8, completed: true }] }] })
    ]);
  });
  test('Aufwärmsätze zählen nicht als Arbeitssätze', () => {
    const sum = app.sessionSummary(app.S.sessions.find((x) => x.id === 'a'));
    assert.equal(sum.sets, 2);
    assert.equal(sum.volumeKg, 80 * 8 + 80 * 6);
  });
  test('Vorwerte: letzte Einheit bis zum Datum, eigene Einheit beim Bearbeiten ausgenommen', () => {
    const last = app.lastPerformance('ex1', 'm1', TODAY);
    assert.equal(last.date, '2026-11-27');
    const before = app.lastPerformance('ex1', 'm1', '2026-11-25');
    assert.equal(before.date, '2026-11-20');
    const excl = app.lastPerformance('ex1', 'm1', TODAY, 'b');
    assert.equal(excl.date, '2026-11-20');
  });
});

describe('Ernährung: Suche', () => {
  test('Suche ignoriert Groß-/Kleinschreibung und Umlaute, Barcode-Teil findet Produkt', () => {
    app.Nutri.foods = [
      app.normFood({ id: 'a', name: 'Skyr Natur', brand: 'Arla', barcode: '4001234567890', per100: { kcal: 63 } }),
      app.normFood({ id: 'b', name: 'Müsli Crunchy', per100: { kcal: 420 } }),
      app.normFood({ id: 'c', name: 'Proteinshake', kind: 'recipe', per100: { kcal: 80 } })
    ];
    app.Nutri.foods.push(app.normFood({ id: 'd', name: 'Eiweißriegel', per100: { kcal: 350 } }));
    same(app.searchFoods('eiweissriegel').map((f) => f.id), ['d']);
    app.Nutri.foods.pop();
    same(app.searchFoods('musli').map((f) => f.id), ['b']);
    same(app.searchFoods('ARLA skyr').map((f) => f.id), ['a']);
    same(app.searchFoods('34567').map((f) => f.id), ['a']);
    same(app.searchFoods('skyr 34567').map((f) => f.id), []);                 // Zahl neben Text ist eine Menge, kein Barcode
    assert.equal(app.searchFoods('').length, 3);
  });
});


describe('Regressionen aus der unabhängigen Prüfung (2.7.1)', () => {
  test('Teil-Import: gleich aussehende Einträge innerhalb der Datei bleiben beide, zweiter Import fügt nichts hinzu', () => {
    const mk = (id) => app.normNutriEntry({ id, date: TODAY, time: '08:00', name: 'Shake', grams: 100, quick: true, per100: { kcal: 250 } });
    const r1 = app.mergeNutritionImport({ log: [], foods: [], weights: [] }, { entries: [mk('a'), mk('b')], foods: [], checkins: [] });
    assert.equal(r1.counts.entries, 2);
    const r2 = app.mergeNutritionImport({ log: r1.addEntries, foods: [], weights: [] }, { entries: [mk('a'), mk('b')], foods: [], checkins: [] });
    assert.equal(r2.counts.entries, 0);
    const csv = 'Datum,Name,Kalorien\n30.11.2026,Shake,250\n30.11.2026,Shake,250\n';
    const parsed = app.parseNutritionImport(csv);
    assert.equal(app.mergeNutritionImport({ log: [], foods: [], weights: [] }, parsed).counts.entries, 2);
  });
  test('Check-in-Vorschau zählt nur echte Ergänzungen (unabhängig von der Feldreihenfolge)', () => {
    const cur = app.normWeightList([{ id: 'w', date: TODAY, m: { neck: 40, waist: 80 } }]);
    const inc = app.normWeightList([{ id: 'x', date: TODAY, m: { waist: 80 } }]);
    assert.equal(app.mergeNutritionImport({ log: [], foods: [], weights: cur }, { entries: [], foods: [], checkins: inc }).counts.filledCheckins, 0);
  });
  test('Backup Version 9 behält die Plan-Reihenfolge, ältere werden nach Wochentagen sortiert', () => {
    const mk = (version) => JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version, data: {
      exercises: [], machines: [], sessions: [],
      splits: [{ id: 'a', order: 1, name: 'Freitag – Arme' }, { id: 'b', order: 2, name: 'Montag – Push' }, { id: 'c', order: 3, name: 'Beine' }] } });
    same(app.parseBackup(mk(9)).data.splits.map((x) => x.id), ['a', 'b', 'c']);
    same(app.parseBackup(mk(10)).data.splits.map((x) => x.id), ['a', 'b', 'c']);
    assert.notDeepEqual(JSON.parse(JSON.stringify(app.parseBackup(mk(8)).data.splits.map((x) => x.id))), ['a', 'b', 'c']);
  });
  test('Export ohne geladene Ernährung enthält keinen Ernährungsteil (Import lässt sie dann unverändert)', () => {
    const was = app.Nutri.loaded;
    app.Nutri.loaded = false;
    const payload = app.buildBackupPayload();
    app.Nutri.loaded = was;
    assert.equal('nutrition' in payload.data, false);
  });
  test('Netto-Analyse über 5 kg: Portion „Ganzes Gericht“ und Zutaten werden nicht gekappt', () => {
    assert.equal(app.normPortion({ label: 'Ganzes Gericht', grams: 6200 }).grams, 6200);
    const c = app.netAnalysisCalc([{ grams: '6000', per100: { kcal: 100 } }], '', false);
    assert.equal(c.gross, 6000);
  });
  test('Import: unmögliche Daten werden abgelehnt, start_time hat Vorrang vor create_time', () => {
    assert.equal(app.importDateTime('2026-02-31'), null);
    assert.equal(app.importDateTime('31.02.2026'), null);
    assert.equal(app.importDateTime('2026-11-30 25:10'), null);
    const r = app.parseNutritionImport('create_time,start_time,calorie\n2026-11-30 20:00:00.000,2026-11-28 08:00:00.000,500\n');
    assert.equal(r.entries[0].date, '2026-11-28');
  });
});

describe('Unabhängige Prüfung 3.2 – behobene Funde', () => {
  const kcalDays = (n, v, today = TODAY) => { const m = new Map(); for (let i = 1; i < n; i++) m.set(app.addDays(today, -i), v); return m; };

  test('Zahlen: bei Punkt UND Komma ist das letzte Zeichen das Dezimalzeichen', () => {
    assert.equal(app.parseNum('1.234,5'), 1234.5);
    assert.equal(app.parseNum('1,234.5'), 1234.5);
    assert.equal(app.parseNum('82,5'), 82.5);
    assert.deepEqual([app.parseNum('+7,5'), app.parseNum('+'), app.parseNum('+-3'), app.parseNum('-10')], [7.5, null, null, -10]);
    assert.equal(app.parseNum('82.5'), 82.5);
    assert.deepEqual([app.parseNum('+7,5'), app.parseNum('+'), app.parseNum('+-3'), app.parseNum('-10')], [7.5, null, null, -10]);
  });
  test('Kalorien: „2.500“ ist zweitausendfünfhundert, „2,5“ bleibt zweieinhalb', () => {
    assert.equal(app.parseKcal('2.500'), 2500);
    assert.equal(app.parseKcal('1.234.567'), 1234567);
    assert.equal(app.parseKcal('2500'), 2500);
    assert.equal(app.parseKcal('2,5'), 2.5);
    assert.equal(app.parseKcal('12.34'), 12.34);          // kein Tausenderpunkt (keine 3 Stellen dahinter)
  });
  test('Samsung Health: nur Ernährung und Gewicht werden angenommen – Sport/Schlaf/Schritte nicht', () => {
    for (const name of ['com.samsung.shealth.exercise', 'com.samsung.shealth.sleep', 'com.samsung.shealth.calories_burned.details', 'com.samsung.shealth.step_daily_trend']) {
      const r = app.parseNutritionImport(`${name},6313007,3\nstart_time,calorie,duration\n2026-11-30 06:30:00.000,520,60\n`);
      assert.equal(r.ok, false, name);
      assert.equal(r.entries.length, 0, name);
      assert.match(r.error, /keine Mahlzeiten oder Gewichte/);
    }
  });
  test('Samsung Health: Kennungszeile mit angehängten Trennzeichen wird erkannt', () => {
    const csv = 'com.samsung.health.weight,6313001,6,,,\nstart_time,time_offset,weight,body_fat,x,y\n2026-11-28 06:00:00.000,UTC+0100,81.9,,,\n';
    const r = app.parseNutritionImport(csv);
    assert.equal(r.ok, true);
    same(r.checkins.map((c) => [c.date, c.kg]), [['2026-11-28', 81.9]]);
  });
  test('Samsung Health: mehrere Wiegungen am selben Tag → die früheste zählt, egal in welcher Reihenfolge', () => {
    const head = 'com.samsung.health.weight,6313001,6\nstart_time,time_offset,weight\n';
    const a = app.parseNutritionImport(`${head}2026-11-30 19:00:00.000,UTC+0100,82.6\n2026-11-30 06:05:00.000,UTC+0100,81.4\n`);
    const b = app.parseNutritionImport(`${head}2026-11-30 06:05:00.000,UTC+0100,81.4\n2026-11-30 19:00:00.000,UTC+0100,82.6\n`);
    same(a.checkins.map((c) => c.kg), [81.4]);
    same(b.checkins.map((c) => c.kg), [81.4]);
  });
  test('CSV: Anführungszeichen mitten im Feld bleiben Text; deutsche Tabellen mit Tausenderpunkt', () => {
    same(app.parseCsv('a;b\n1;"x;y"\n2;5" Zoll\n'), [['a', 'b'], ['1', 'x;y'], ['2', '5" Zoll']]);
    const r = app.parseNutritionImport('Datum;Uhrzeit;Name;Kalorien;Eiweiß\n30.11.2026;08:00;Pizza 30" groß;1.250;45,5\n');
    assert.equal(r.entries.length, 1);
    assert.equal(r.entries[0].name, 'Pizza 30" groß');
    near(app.entryValues(r.entries[0]).kcal, 1250);
    near(app.entryValues(r.entries[0]).protein, 45.5);
  });
  test('Teil-Import aus IRONLOG-Backup: Ziele und Körperprofil kommen mit, gleiche Check-in-ID kollidiert nicht', () => {
    const bk = JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: { exercises: [], machines: [], splits: [], sessions: [],
      nutrition: { foods: [], entries: [], goals: [{ from: '2026-11-01', kcal: 2600, protein: 180 }], weights: [{ id: 'bw1', date: '2026-11-20', kg: 82 }], profile: { heightCm: 181, sex: 'm' } } } });
    const r = app.parseNutritionImport(bk);
    assert.equal(r.ok, true);
    assert.equal(r.kind, 'ironlog');
    assert.equal(r.goals.length, 1);
    assert.equal(r.goals[0].kcal, 2600);
    same(r.profile, { heightCm: 181, sex: 'm' });
    // Auf dem Gerät gibt es schon einen ANDEREN Check-in mit derselben ID (anderer Tag)
    const merged = app.mergeNutritionImport({ log: [], foods: [], weights: app.normWeightList([{ id: 'bw1', date: '2026-11-10', kg: 83 }]) }, r);
    assert.equal(merged.counts.newCheckins, 1);
    assert.equal(merged.weights.length, 2);
    assert.equal(new Set(merged.weights.map((w) => w.id)).size, 2, 'IDs bleiben eindeutig');
    same(merged.weights.map((w) => [w.date, w.kg]).sort(), [['2026-11-10', 83], ['2026-11-20', 82]]);
  });
  test('Backup: kaputter Ernährungsteil löscht beim Wiederherstellen nichts', () => {
    const mk = (nutrition) => JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: {
      exercises: [{ id: 'e', name: 'x' }], machines: [], splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }], sessions: [], nutrition } });
    assert.equal(app.parseBackup(mk([])).data.nutrition, null);            // Liste statt Objekt
    assert.equal(app.parseBackup(mk({ foo: 1 })).data.nutrition, null);    // Objekt ohne Listen
    assert.ok(app.parseBackup(mk({ foods: [] })).data.nutrition);          // leer, aber gültig
  });
  test('Größte Menge bis zum Kalorienziel: Gleitkomma kostet kein Gramm', () => {
    same(app.maxAmountForKcal(2000, 1971, 100), { state: 'ok', max: 29 });  // 0,29 × 100 = 28,999… → 29
    same(app.maxAmountForKcal(2000, 1942, 200), { state: 'ok', max: 29 });
    same(app.maxAmountForKcal(2000, 1971, 290, true), { state: 'ok', max: 0.1 });
  });
  test('Verbrauch springt bei seltenem Wiegen nicht zwischen Startwert und Daten', () => {
    for (const step of [10, 14]) {
      const all = [];
      for (let d = 0; d <= 120; d += step) all.push({ id: `w${d}`, date: app.addDays(TODAY, -d), kg: 82 - (120 - d) * 0.03, createdAt: d });
      const weights = app.normWeightList(all);
      const values = [];
      for (let back = 20; back >= 0; back--) {
        const today = app.addDays(TODAY, -back);
        const r = app.estimateTdee(weights.filter((w) => w.date <= today), kcalDays(130, 2300, today), today, [], { heightCm: 180, sex: 'm' });
        assert.equal(r.ok, true);
        assert.equal(r.source, 'data', `alle ${step} Tage gewogen, Tag −${back}`);
        values.push(r.tdee);
      }
      assert.ok(Math.max(...values) - Math.min(...values) <= 60, `alle ${step} Tage: ${Math.min(...values)}–${Math.max(...values)} kcal`);
      near(values[values.length - 1], 2300 + 0.03 * 7700, 80);
    }
  });
  test('Verbrauch: mit Körperprofil fließen schon wenige Tage ein; Hinweistext passt zur Lücke', () => {
    const weights = app.normWeightList(Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, date: app.addDays(TODAY, -i), kg: 80, createdAt: i })));
    const prior = app.estimateTdee(weights, new Map(), TODAY, [], { heightCm: 180, sex: 'm' });
    assert.equal(prior.source, 'prior');
    const few = app.estimateTdee(weights, kcalDays(5, 3200), TODAY, [], { heightCm: 180, sex: 'm' });   // 4 Tage, gewichtsstabil bei 3.200 kcal
    assert.equal(few.source, 'data');
    assert.ok(few.tdee > prior.tdee && few.tdee < 3200, `gedämpft zwischen Startwert und Daten: ${few.tdee}`);
    // Ohne Profil: genug Kalorien, aber Wiegungen zu alt → Text nennt die Wiegungen, nicht die Kalorien
    const old = app.normWeightList(Array.from({ length: 10 }, (_, i) => ({ id: `o${i}`, date: app.addDays(TODAY, -(70 + i)), kg: 80, createdAt: i })));
    const r = app.estimateTdee(old, kcalDays(30, 2300), TODAY);
    assert.equal(r.ok, false);
    assert.match(r.reason, /wiege dich/);
  });
  test('Verbrauch: greift die Untergrenze, heißt die Stufe auch so', () => {
    const weights = app.normWeightList(Array.from({ length: 35 }, (_, i) => ({ id: `w${i}`, date: app.addDays(TODAY, -i), kg: 80, createdAt: i })));
    const r = app.estimateTdee(weights, kcalDays(36, 1000), TODAY, [], { heightCm: 180, sex: 'm' });
    assert.equal(r.floored, true);
    assert.equal(r.confidence.level, 'Untergrenze aus Körperdaten');
    const ok = app.estimateTdee(weights, kcalDays(36, 2500), TODAY, [], { heightCm: 180, sex: 'm' });
    assert.equal(ok.floored, false);
    assert.notEqual(ok.confidence.level, 'Untergrenze aus Körperdaten');
  });
  test('Plan: Wochentage und Titel werden getrennt angezeigt und wieder zu einem Namen verbunden', () => {
    const eq = (name, days, title, extra) => same(JSON.parse(JSON.stringify(app.splitParts({ id: 'x', name, items: [], ...extra }))), { days, title });
    eq('Montag – Push', [1], 'Push');
    eq('Push – Montag', [1], 'Push');
    eq('Mo & Do – Oberkörper', [1, 4], 'Oberkörper');
    eq('Push (Mo)', [1], 'Push');
    eq('Montag: Beine (schwer)', [1], 'Beine (schwer)');
    eq('Beine – schwer', [], 'Beine – schwer');
    eq('Montag', [1], 'Training');                                                           // nie ein leerer Titel
    eq('Sa & So – Pause', [6, 7], 'Pause', { isRest: true });
    eq('Mittwoch', [3], 'Pause', { isRest: true });
    // Hin und zurück: derselbe Inhalt, und jede ältere Fassung liest dieselben Tage aus dem Namen
    for (const [days, title] of [[[1], 'Push'], [[1, 4], 'Push'], [[1, 3, 5], 'Ganzkörper'], [[], 'Beine – schwer']]) {
      const name = app.joinSplitName(days, title);
      eq(name, days, title);
      same([...app.weekdaysInName(name)].sort(), days);
    }
    assert.equal(app.joinSplitName([1], 'Push'), 'Montag – Push');
    assert.equal(app.joinSplitName([2, 5], 'Montag Push'), 'Di & Fr – Push');                // alter Wochentag im Titel verschwindet
  });
});

describe('Gewichtsziele und Prognose (3.4)', () => {
  /** n Check-ins im Abstand step (Tage), der letzte am Tag `end`; Gewicht linear mit perDay kg/Tag plus Rauschen. */
  const series = (n, step, kg0, perDay, { end = TODAY, noise = () => 0 } = {}) => app.normWeightList(Array.from({ length: n }, (_, i) => ({
    id: `w${i}`, date: app.addDays(end, -(n - 1 - i) * step), kg: Math.round((kg0 + perDay * i * step + noise(i)) * 100) / 100
  })));
  const NOISE = [0.6, -0.4, 0.3, -0.7, 0.5, -0.2, 0.8, -0.5, 0.1, -0.6, 0.4, 0.2, -0.3, 0.7];
  const noise = (i) => NOISE[i % NOISE.length];

  describe('Ziele', () => {
    test('normWeightGoals: Unsinn fällt weg, Gewichte auf 0,1 kg, doppelte Zwischenziele nur einmal', () => {
      same(app.normWeightGoals(null), { target: null, milestones: [] });
      same(app.normWeightGoals({ target: { kg: 'abc' }, milestones: 'x' }), { target: null, milestones: [] });
      const g = app.normWeightGoals({ target: { kg: '84,96', setAt: '2026-11-01', startKg: 92.44, startDate: '2026-11-01' },
        milestones: [{ id: 'a', kg: 90 }, { id: 'b', kg: 90.04 }, { id: 'a', kg: 88 }, { kg: 5 }, null, { id: 'c', kg: '86,5' }] });
      same(g.target, { kg: 85, setAt: '2026-11-01', startKg: 92.4, startDate: '2026-11-01' });
      same(g.milestones.map((m) => m.kg), [90, 88, 86.5]);
      assert.equal(new Set(g.milestones.map((m) => m.id)).size, 3, 'IDs eindeutig');
    });
    test('Richtung ergibt sich aus aktuellem Gewicht und Ziel', () => {
      const w = series(3, 1, 90, 0);
      const loss = app.withWeightTarget(null, 85, w, TODAY);
      same(loss.target, { kg: 85, setAt: TODAY, startKg: 90, startDate: TODAY });
      assert.equal(app.weightGoalStatus(loss, w, TODAY).dir, -1);
      const gain = app.withWeightTarget(null, 95, w, TODAY);
      assert.equal(app.weightGoalStatus(gain, w, TODAY).dir, 1);
    });
    test('Ziel ändern: Start bleibt bei gleicher Richtung, beginnt neu bei Richtungswechsel oder nach Erreichen', () => {
      const start = '2026-11-01';
      const w = series(10, 3, 92, -0.1);                                  // 92,0 → 89,3
      const g0 = { target: { kg: 85, setAt: start, startKg: 92, startDate: start }, milestones: [{ id: 'a', kg: 90 }] };
      const same1 = app.withWeightTarget(g0, 84, w, TODAY);
      same(same1.target, { kg: 84, setAt: start, startKg: 92, startDate: start });
      same(same1.milestones, [{ id: 'a', kg: 90 }]);
      const flip = app.withWeightTarget(g0, 95, w, TODAY);                // jetzt Zunahme → Zählung ab heute
      same(flip.target, { kg: 95, setAt: TODAY, startKg: 89.3, startDate: TODAY });
      const done = { target: { kg: 90, setAt: start, startKg: 92, startDate: start }, milestones: [] };   // 90 ist schon erreicht
      assert.equal(app.weightGoalStatus(done, w, TODAY).reached, true);
      same(app.withWeightTarget(done, 86, w, TODAY).target, { kg: 86, setAt: TODAY, startKg: 89.3, startDate: TODAY });
      same(app.withWeightTarget(g0, null, w, TODAY), { target: null, milestones: [] });
    });
    test('Etappen in Reihenfolge des Wegs, erreichte mit Datum, nächste offene, Fortschritt', () => {
      const start = app.addDays(TODAY, -27);
      const w = series(10, 3, 92, -0.1);                                  // Tag 0: 92,0 … Tag 27: 89,3
      const g = { target: { kg: 85, setAt: start, startKg: 92, startDate: start }, milestones: [{ id: 'c', kg: 87 }, { id: 'a', kg: 91 }, { id: 'b', kg: 89.5 }] };
      const s = app.weightGoalStatus(g, w, TODAY);
      same(s.steps.map((x) => [x.kind, x.kg]), [['milestone', 91], ['milestone', 89.5], ['milestone', 87], ['target', 85]]);
      assert.equal(s.steps[0].reachedAt, app.addDays(start, 12), '91,0 kg: erster Check-in mit ≤ 91 (90,8 am 12. Tag)');
      assert.equal(s.steps[1].reachedAt, TODAY, '89,5 kg heute erreicht (89,3)');
      assert.equal(s.steps[2].reachedAt, null);
      assert.equal(s.next.kg, 87);
      near(s.next.restKg, 2.3, 1e-9);
      assert.equal(s.reached, false);
      near(s.progress, 2.7 / 7, 1e-9);
      near(s.doneKg, 2.7, 1e-9);
      assert.equal(s.currentKg, 89.3);
    });
    test('Check-ins vor dem Start zählen nicht als erreicht', () => {
      const w = app.normWeightList([{ id: 'x', date: '2026-10-01', kg: 84 }, { id: 'y', date: '2026-11-20', kg: 90 }, { id: 'z', date: TODAY, kg: 89 }]);
      const g = { target: { kg: 85, setAt: '2026-11-20', startKg: 90, startDate: '2026-11-20' }, milestones: [{ id: 'a', kg: 88 }] };
      const s = app.weightGoalStatus(g, w, TODAY);
      assert.equal(s.reached, false);
      assert.equal(s.steps[0].reachedAt, null);
    });
    test('Zunahme: Zwischenziele aufsteigend, Ziel erreicht mit Datum', () => {
      const start = app.addDays(TODAY, -27);
      const w = series(10, 3, 70, 0.1);                                   // 70,0 → 72,7
      const g = { target: { kg: 72.5, setAt: start, startKg: 70, startDate: start }, milestones: [{ id: 'b', kg: 72 }, { id: 'a', kg: 71 }] };
      const s = app.weightGoalStatus(g, w, TODAY);
      assert.equal(s.dir, 1);
      same(s.steps.map((x) => x.kg), [71, 72, 72.5]);
      assert.ok(s.steps.every((x) => x.reachedAt), 'alle erreicht');
      assert.equal(s.reached, true);
      assert.equal(s.reachedAt, TODAY);                                   // 72,7 am letzten Tag (72,4 drei Tage vorher reicht noch nicht)
      assert.equal(s.next, null);
      assert.equal(s.progress, 1);
    });
    test('Einmal am Ziel gewogen, noch nicht erreicht: nie „100 %“', () => {
      const day = (i) => app.addDays('2027-01-04', i);
      const g = { target: { kg: 80, setAt: day(0), startKg: 84, startDate: day(0) }, milestones: [] };
      const w = [84, 83.8, 83.5, 83.2, 83, 79.9].map((kg, i) => ({ date: day(i * 3), kg }));
      const s = app.weightGoalStatus(g, w, day(15));
      assert.equal(s.reached, false);
      assert.ok(s.steps[0].touchedAt);
      assert.ok(s.progress > 0.1 && s.progress <= 0.99, String(s.progress));
      const two = app.weightGoalStatus(g, w.slice(-1), day(15));
      assert.deepEqual([two.reached, two.progress], [false, 0.99]);
    });
    test('Erreicht ist ein Ziel mit dem Trend, nicht mit einer einzelnen Wiegung', () => {
      const day = (i) => app.addDays('2027-01-04', i);
      const goal = (kg, startKg, milestones = []) => ({ target: { kg, setAt: day(0), startKg, startDate: day(0) }, milestones });
      const at = (list, g) => app.weightGoalStatus(g, app.normWeightList(list.map(([i, kg]) => ({ id: `d${i}`, date: day(i), kg }))), day(60));
      const calm = Array.from({ length: 21 }, (_, i) => [i, 81 + (i % 2 ? 0.2 : -0.2)]);
      const slip = at([...calm, [21, 78]], goal(78, 82));
      assert.deepEqual([slip.reached, slip.reachedAt, slip.next.kind, slip.next.touchedAt], [false, null, 'target', day(21)], 'Tippfehler oder Wasser');
      // Langsam abnehmen: nicht schon mit der ersten tiefen Wiegung, und spätere höhere Wiegungen nehmen es nicht zurück
      const down = Array.from({ length: 50 }, (_, i) => [i, Math.round((82 - 0.07 * i + (i % 2 ? 0.5 : -0.5)) * 10) / 10]);
      const slow = at(down, goal(80, 82, [{ id: 'm', kg: 81 }]));
      const real = (80 - 82) / -0.07;
      assert.ok(slow.reachedAt > slow.steps[1].touchedAt && slow.reachedAt >= day(Math.round(real) - 5) && slow.reachedAt <= day(Math.round(real) + 7), `${slow.reachedAt}`);
      assert.ok(slow.steps[0].reachedAt < slow.reachedAt);
      const later = at([...down, ...Array.from({ length: 10 }, (_, i) => [50 + i, 80.6])], goal(80, 82));
      assert.equal(later.reachedAt, slow.reachedAt);
      // Ohne Trend: zwei Wiegungen hintereinander
      assert.equal(at([[0, 82], [9, 78]], goal(78, 82)).reached, false);
      assert.equal(at([[0, 82], [9, 78], [12, 77.8]], goal(78, 82)).reachedAt, day(12));
      assert.equal(at([[0, 82], [9, 78], [12, 79], [15, 78]], goal(78, 82)).reached, false);
      // Vor dieser Fassung erreichte Etappen bleiben erreicht
      const old = app.weightGoalStatus({ target: { kg: 78, setAt: '2026-12-01', startKg: 82, startDate: '2026-12-01' }, milestones: [{ id: 'm', kg: 80 }] },
        app.normWeightList([{ id: 'a', date: '2026-12-01', kg: 82 }, { id: 'b', date: '2026-12-20', kg: 80 }, { id: 'c', date: '2026-12-30', kg: 78 }]), '2026-12-30');
      assert.deepEqual([old.steps[0].reachedAt, old.reached], ['2026-12-20', false]);
    });
    test('Zwischenziel außerhalb von Start–Ziel wird nicht gewertet', () => {
      const w = series(3, 1, 90, 0);
      const g = { target: { kg: 85, setAt: TODAY, startKg: 90, startDate: TODAY }, milestones: [{ id: 'a', kg: 92 }, { id: 'b', kg: 84 }, { id: 'c', kg: 88 }] };
      const s = app.weightGoalStatus(g, w, TODAY);
      same(s.steps.filter((x) => x.off).map((x) => x.kg).sort(), [84, 92]);
      assert.equal(s.next.kg, 88);
    });
    test('Ziel ohne Gewicht: der erste Check-in danach ist der Start', () => {
      const g = app.withWeightTarget(null, 80, [], '2026-11-10');
      same(g.target, { kg: 80, setAt: '2026-11-10', startKg: null, startDate: '2026-11-10' });
      const none = app.weightGoalStatus(g, [], TODAY);
      assert.equal(none.startKg, null);
      assert.equal(none.next.kind, 'target');
      const w = app.normWeightList([{ id: 'a', date: '2026-11-12', kg: 88 }, { id: 'b', date: TODAY, kg: 87 }]);
      const s = app.weightGoalStatus(g, w, TODAY);
      assert.equal(s.startKg, 88);
      assert.equal(s.startDate, '2026-11-12');
      near(s.progress, 1 / 8, 1e-9);
    });
  });

  describe('Trend', () => {
    test('gleichmäßige Abnahme: Rate und Trendgewicht stimmen exakt (täglich und alle 3 Tage)', () => {
      const daily = app.weightTrend(series(28, 1, 90, -0.07), TODAY);
      assert.equal(daily.ok, true);
      near(daily.ratePerWeek, -0.49, 0.005);
      near(daily.trendKg, 88.11, 0.02);
      near(daily.kcalPerDay, -0.07 * 7700, 10);
      const third = app.weightTrend(series(10, 3, 90, -0.07), TODAY);
      near(third.ratePerWeek, -0.49, 0.005);
      near(third.trendKg, 88.11, 0.02);
      assert.equal(third.n, 10);
      assert.equal(third.spanDays, 27);
    });
    test('Glättung: Wasserschwankungen verfälschen die Rate kaum; die Unsicherheit wächst mit der Streuung', () => {
      const clean = app.weightTrend(series(28, 1, 90, -0.07), TODAY);
      const noisy = app.weightTrend(series(28, 1, 90, -0.07, { noise }), TODAY);
      near(noisy.ratePerWeek, -0.49, 0.06);
      assert.ok(noisy.seRatePerWeek > clean.seRatePerWeek, 'mehr Streuung → breitere Spanne');
      // ein einzelner Ausreißer am letzten Tag (+1,5 kg Wasser) ändert die Rate nur wenig
      const spike = series(28, 1, 90, -0.07).map((w, i, a) => (i === a.length - 1 ? { ...w, kg: w.kg + 1.5 } : w));
      near(app.weightTrend(spike, TODAY).ratePerWeek, -0.49, 0.12);
      // die geglätteten Werte schwanken weniger als die Messwerte
      const line = app.trendCurve(series(28, 1, 90, -0.07, { noise }), TODAY);
      near(line[line.length - 1].kg, noisy.trendKg, 1e-9);              // Diagramm und Zahl zeigen dasselbe
      const jump = (arr) => Math.max(...arr.slice(1).map((v, i) => Math.abs(v - arr[i])));
      assert.ok(jump(line.map((s) => s.kg)) < 0.3 * jump(series(28, 1, 90, -0.07, { noise }).map((w) => w.kg)));
    });
    test('Kurswechsel: ein steiler Verlauf davor verliert an Gewicht; gezählt werden die letzten 28 Tage', () => {
      const old = series(20, 2, 100, -0.3, { end: app.addDays(TODAY, -30) });           // steiler Verlauf davor
      const recent = series(14, 2, 90, -0.05).map((w) => ({ ...w, id: `r${w.id}` }));
      const t = app.weightTrend(app.normWeightList([...old, ...recent]), TODAY);
      assert.equal(t.n, 14);
      near(t.ratePerWeek, -0.35, 0.12);
      near(t.trendKg, 88.7, 0.1);
    });
    test('Alle 7 bis 16 Tage gewogen, auch mit Lücken: Trend an jedem Tag da; nach vier Wochen ohne Waage nicht mehr', () => {
      for (const step of [7, 10, 14, 16]) for (let ago = 0; ago < step; ago++) {
        const rare = app.weightTrend(series(20, step, 95, -0.06, { end: app.addDays(TODAY, -ago) }), TODAY);
        assert.equal(rare.ok, true, `alle ${step} Tage, zuletzt vor ${ago} Tagen`);
        near(rare.ratePerWeek, -0.42, 0.12);
      }
      const gaps = series(12, 7, 90, -0.06).filter((_, i) => i !== 7 && i !== 10);
      assert.equal(app.weightTrend(gaps, TODAY).ok, true, 'zwei Wochen ausgelassen');
      const long = app.weightTrend(series(20, 2, 90, -0.06, { end: app.addDays(TODAY, -29) }), TODAY);
      assert.equal(long.ok, false);
      assert.match(app.forecastHint({ status: 'few' }, long).short, /nach der nächsten Wiegung/);
      assert.match(app.forecastHint({ status: 'few' }, long).long, /^Nach der nächsten Wiegung ist die Prognose da\.$/);
      assert.equal(app.weightTrend(series(9, 60, 90, -0.01), TODAY).ok, false, 'alle zwei Monate ist zu selten');
    });
    test('Seltenes Wiegen: Der Trend bleibt jeden Tag stehen, auch am 1. und 15. oder mit ausgefallenen Terminen', () => {
      const from = app.addDays(TODAY, -400);
      const plan = {
        'am 1. und 15.': (d) => /-(01|15)$/.test(d),
        'am Monatsersten': (d) => /-01$/.test(d),
        'alle 21 Tage': (d, i) => i % 21 === 0,
        'alle 14 Tage, jeder fünfte Termin fehlt': (d, i) => i % 14 === 0 && (i / 14) % 5 !== 3
      };
      for (const [name, on] of Object.entries(plan)) {
        const all = [];
        for (let i = 0; i <= 400; i++) { const d = app.addDays(from, i); if (on(d, i)) all.push({ id: d, date: d, kg: Math.round((95 - i * 0.03) * 10) / 10 }); }
        const list = app.normWeightList(all);
        for (let i = 150; i <= 400; i++) assert.equal(app.weightTrend(list, app.addDays(from, i)).ok, true, `${name}, Tag ${i}`);
      }
    });
    test('„Nach der nächsten Wiegung“ stimmt: Danach ist der Trend da', () => {
      const w = series(4, 10, 90, -0.05, { end: app.addDays(TODAY, -40) });
      const t = app.weightTrend(w, TODAY);
      assert.deepEqual([t.ok, t.next], [false, true]);
      assert.equal(app.weightTrend(app.normWeightList([...w, { id: 'x', date: TODAY, kg: 87 }]), TODAY).ok, true);
      assert.equal(app.weightTrend(series(2, 3, 90, -0.05), TODAY).next, false);
      assert.equal(app.weightTrend(series(8, 42, 90, -0.01, { end: app.addDays(TODAY, -5) }), TODAY).next, false, 'alle sechs Wochen reicht nie');
    });
    test('Mindestens 5 Check-ins über mindestens 10 Tage – sonst kein Trend', () => {
      assert.equal(app.weightTrend(series(4, 5, 90, -0.07), TODAY).ok, false, '4 Check-ins über 15 Tage');
      assert.equal(app.weightTrend(series(10, 1, 90, -0.07), TODAY).ok, false, '10 Check-ins über 9 Tage');
      const few = app.weightTrend(series(4, 5, 90, -0.07), TODAY);
      assert.equal(few.n, 4);
      assert.equal(few.ratePerWeek, null);
      assert.equal(app.weightTrend(series(6, 2, 90, -0.07), TODAY).ok, true, '6 Check-ins über 10 Tage');
      assert.equal(app.weightTrend(series(5, 3, 90, -0.07), TODAY).ok, true, '5 Check-ins über 12 Tage');
      assert.equal(app.weightTrend([], TODAY).ok, false);
    });
    test('linFit: Steigung, Achsenabschnitt, Standardfehler', () => {
      const f = app.linFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
      near(f.slope, 2); near(f.intercept, 1); near(f.se, 0);
      assert.equal(app.linFit([{ x: 1, y: 1 }, { x: 1, y: 2 }]), null);
    });
  });

  describe('Prognose', () => {
    const trend = (perWeek, se = 0.05, kg = 90, lastDate = TODAY) => ({ ok: true, n: 10, spanDays: 27, lastDate, ratePerWeek: perWeek, seRatePerWeek: se, trendKg: kg });

    test('Hall-Modell: nah fast wie linear, fern deutlich länger, jenseits des Plateaus unerreichbar', () => {
      const v = 0.5 / 7;                                                   // 0,5 kg/Woche
      near(app.hallDays(1, v), 14, 0.5);                                   // linear: 14 Tage
      const far = app.hallDays(10, v);                                     // linear: 140 Tage
      assert.ok(far > 160 && far < 180, `10 kg: ${far}`);
      near(far, -365 * Math.log(1 - 10 / (v * 365)), 1e-9);
      assert.equal(app.hallDays(30, v), Infinity);                         // Plateau bei 0,5/7 × 365 ≈ 26 kg
      assert.equal(app.hallDays(0, v), 0);
      assert.equal(app.hallDays(5, 0), Infinity);
    });
    test('Spanne statt Einzelwert: min ≤ Mitte ≤ max, einfache Hochrechnung ist kürzer', () => {
      const f = app.weightForecast(trend(-0.5, 0.05), 85, TODAY, -1);
      assert.equal(f.status, 'ok');
      near(f.distKg, 5);
      assert.ok(f.days.min < f.days.mid && f.days.mid < f.days.max);
      near(f.linearDays, 70, 1e-6);
      assert.ok(f.days.mid > f.linearDays, 'mit nachlassendem Tempo dauert es länger');
      assert.equal(app.fmtForecastSpan(f.days), 'etwa 10 bis 12 Wochen');
      assert.equal(f.date, app.addDays(TODAY, Math.round(f.days.mid)));
      assert.equal(app.fmtApproxDate(f.date, TODAY), 'Mitte Februar 2027');
    });
    test('Zunahme funktioniert spiegelbildlich', () => {
      const f = app.weightForecast(trend(0.25, 0.03, 70), 72, TODAY, 1);
      assert.equal(f.status, 'ok');
      near(f.towardPerWeek, 0.25);
      assert.equal(app.fmtForecastSpan(f.days), 'etwa 8 bis 10 Wochen');
    });
    test('Stillstand unter 0,1 kg/Woche', () => {
      for (const r of [0, 0.05, -0.09]) assert.equal(app.weightForecast(trend(r), 85, TODAY, -1).status, 'stall', String(r));
      assert.equal(app.weightForecast(trend(-0.1), 88, TODAY, -1).status, 'ok', 'genau 0,1 zählt');
      const h = app.forecastHint(app.weightForecast(trend(-0.03), 85, TODAY, -1), trend(-0.03));
      assert.match(h.long, /Aktuell kein Fortschritt Richtung Ziel/);
      assert.equal(h.short, 'aktuell kein Fortschritt');
    });
    test('Trend in die falsche Richtung', () => {
      const t = trend(0.3);
      const f = app.weightForecast(t, 85, TODAY, -1);
      assert.equal(f.status, 'wrong');
      assert.equal(f.days, null);
      assert.match(app.forecastHint(f, t).long, /Aktuell kein Fortschritt Richtung Ziel.*\+0,30 kg\/Woche/);
      assert.equal(app.weightForecast(trend(-0.3, 0.05, 70), 75, TODAY, 1).status, 'wrong', 'Zunahme gewünscht, Gewicht fällt');
    });
    test('zu wenige Messungen: verständlicher Hinweis statt Zahl', () => {
      const t = app.weightTrend(series(3, 2, 90, -0.07), TODAY);
      const f = app.weightForecast(t, 85, TODAY, -1);
      assert.equal(f.status, 'few');
      assert.equal(f.days, null);
      assert.match(app.forecastHint(f, t).long, /mindestens 5 Gewichts-Check-ins über 10 Tage oder 4 über drei Wochen\. Bisher: 3 Check-ins über 4 Tage/);
      assert.equal(app.weightForecast(null, 85, TODAY, -1).status, 'few');
    });
    test('Ziel jenseits des Plateaus: Hinweis mit dem Gewicht, bei dem die Kurve abflacht', () => {
      const t = trend(-0.2, 0.03, 100);                                    // Plateau: 100 − 0,2/7 × 365 ≈ 89,6 kg
      const f = app.weightForecast(t, 80, TODAY, -1);
      assert.equal(f.status, 'plateau');
      near(f.plateauKg, 100 - (0.2 / 7) * 365, 1e-9);
      assert.match(app.forecastHint(f, t).long, /flacht bei etwa 90 kg ab/);
    });
    test('unsicherer Trend: nach oben offene Spanne, als unsicher benannt', () => {
      const f = app.weightForecast(trend(-0.2, 0.25), 88, TODAY, -1);     // langsamster Fall: kein Fortschritt
      assert.equal(f.status, 'ok');
      assert.equal(f.days.max, Infinity);
      assert.match(app.fmtForecastSpan(f.days), /^etwa \d+ Wochen, noch unsicher$/);
    });
    test('letzter Check-in liegt zurück: Restzeit zählt ab heute', () => {
      const today = app.addDays(TODAY, 7);
      const a = app.weightForecast(trend(-0.5, 0.05), 85, TODAY, -1);
      const b = app.weightForecast(trend(-0.5, 0.05, 90, TODAY), 85, today, -1);
      near(b.days.mid, a.days.mid - 7, 1e-6);
    });
    test('Texte: Wochen, Monate, „in den nächsten Tagen“, Datum nah und fern', () => {
      assert.equal(app.fmtForecastSpan({ min: 1, mid: 2, max: 3 }), 'in den nächsten Tagen');
      assert.equal(app.fmtForecastSpan({ min: 6, mid: 7, max: 8 }), 'etwa 1 Woche');
      assert.equal(app.fmtForecastSpan({ min: 60, mid: 70, max: 80 }), 'etwa 9 bis 11 Wochen');
      assert.equal(app.fmtForecastSpan({ min: 200, mid: 240, max: 290 }), 'etwa 7 bis 10 Monate');
      assert.equal(app.fmtForecastSpan({ min: 200, mid: 240, max: Infinity }), 'etwa 8 Monate, noch unsicher');
      assert.equal(app.fmtApproxDate(app.addDays(TODAY, 2), TODAY), '');
      assert.equal(app.fmtApproxDate('2026-12-20', TODAY), 'um den 20. Dez.');
      assert.equal(app.fmtApproxDate('2027-01-04', TODAY), 'um den 4. Jan. 2027');
      assert.equal(app.fmtApproxDate('2027-05-05', TODAY), 'Anfang Mai 2027');
      assert.equal(app.fmtApproxDate('2027-06-28', TODAY), 'Ende Juni 2027');
    });
    test('aus echten Check-ins: nächstes Zwischenziel früher als das Endziel', () => {
      const w = series(14, 2, 92, -0.07, { noise: (i) => noise(i) * 0.5 });
      const t = app.weightTrend(w, TODAY);
      const near1 = app.weightForecast(t, 89, TODAY, -1);
      const final = app.weightForecast(t, 84, TODAY, -1);
      assert.equal(near1.status, 'ok');
      assert.equal(final.status, 'ok');
      assert.ok(near1.days.mid < final.days.mid);
      assert.match(app.fmtForecastSpan(final.days), /^etwa \d+( bis \d+)? Wochen$/);
    });
  });

  describe('Backup und Import', () => {
    const goals = { target: { kg: 85, setAt: '2026-11-01', startKg: 92, startDate: '2026-11-01' }, milestones: [{ id: 'a', kg: 90 }, { id: 'b', kg: 88 }] };
    test('Ziele bleiben beim Export/Import erhalten', () => {
      const before = app.Nutri.weightGoals;
      const loaded = app.Nutri.loaded;
      app.Nutri.weightGoals = app.normWeightGoals(goals);
      app.Nutri.loaded = true;
      try {
        const payload = app.buildBackupPayload();
        same(payload.data.nutrition.weightGoals, goals);
        const again = app.parseBackup(JSON.stringify(payload));
        assert.equal(again.ok, true);
        same(again.data.nutrition.weightGoals, goals);
      } finally { app.Nutri.weightGoals = before; app.Nutri.loaded = loaded; }
    });
    test('älteres Backup ohne Ziele lässt vorhandene Ziele unverändert (null)', () => {
      const bk = { app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: { exercises: [{ id: 'e', name: 'x' }], machines: [], splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }], sessions: [],
        nutrition: { foods: [], entries: [], goals: [], weights: [] } } };
      assert.equal(app.parseBackup(JSON.stringify(bk)).data.nutrition.weightGoals, null);
      bk.data.nutrition.weightGoals = { target: { kg: 'kaputt' }, milestones: [{ kg: 88 }] };
      const r = app.parseBackup(JSON.stringify(bk)).data.nutrition.weightGoals;
      assert.equal(r.target, null);
      same(r.milestones.map((m) => m.kg), [88]);
    });
    test('Teil-Import aus einem IRONLOG-Backup liefert die Ziele mit', () => {
      const bk = JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: { exercises: [], machines: [], splits: [], sessions: [],
        nutrition: { foods: [], entries: [], goals: [], weights: [{ id: 'bw1', date: '2026-11-20', kg: 90 }], weightGoals: goals } } });
      const r = app.parseNutritionImport(bk);
      assert.equal(r.ok, true);
      same(r.weightGoals, goals);
    });
  });

  test('Changelog nennt die aktuelle Version zuerst', () => {
    assert.ok(app.APP_BUILD.startsWith(`${app.CHANGELOG[0].v}-`));
    assert.ok(app.CHANGELOG.every((c) => /^\d+\.\d+\.\d+$/.test(c.v) && app.isValidIso(c.date) && c.items.length));
  });
});

describe('Backup in Teilen (Android-App ohne Datei-Speicherung)', () => {
  test('in Teilen kopiertes und mit Zeilenumbrüchen zusammengesetztes Backup lässt sich laden', () => {
    const b = JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: {
      exercises: [{ id: 'ex1', name: 'Bankdrücken mit sehr langem Namen' }], machines: [],
      splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }], sessions: [] } });
    const parts = [b.slice(0, 40), b.slice(40, 95), b.slice(95)];
    const pasted = parts.join('\n\n');                 // so fügt eine Notizen-App die Teile typischerweise zusammen
    const r = app.parseBackup(pasted);
    assert.equal(r.ok, true);
    assert.equal(r.data.exercises[0].name, 'Bankdrücken mit sehr langem Namen');
  });
  test('echte Fehler bleiben Fehler', () => {
    assert.equal(app.parseBackup('{"app":').ok, false);
    assert.throws(() => app.parseJsonLenient('{kaputt'));
  });
});

describe('Unterarm und Unterschenkel (4.1)', () => {
  const base = { neck: 42, shoulders_r: 121, chest_r: 113, waist_r: 102, hip_r: 109, armL_r: 38.5, armL_t: 41, armR_r: 38.1, armR_t: 40.3, thighL_r: 65.5, thighL_t: 66.4, thighR_r: 65.4, thighR_t: 66.5 };
  const profile = { heightCm: 182, sex: 'm' };
  const model = (m, first = null) => app.bodyFigureModel(app.normWeightList([...(first ? [{ id: 'a', date: '2026-10-20', kg: 99, m: first }] : []), { id: 'b', date: '2026-11-25', kg: 98, m }]), profile);

  test('Felder wie bei Oberarm/Oberschenkel: zusammen oder links/rechts, entspannt und angespannt', () => {
    const keys = app.BODY_KEYS.map((f) => f.key);
    for (const b of ['forearm', 'calf']) for (const sd of ['', 'L', 'R']) for (const s of ['r', 't']) assert.ok(keys.includes(`${b}${sd}_${s}`), `${b}${sd}_${s}`);
    same(app.BODY_KEYS.find((f) => f.key === 'forearmL_t'), { key: 'forearmL_t', label: 'Unterarm links angespannt', short: 'Unterarm links', state: 'angespannt' });
    assert.equal(app.BODY_KEYS.find((f) => f.key === 'calf_r').label, 'Unterschenkel entspannt');
    // Reihenfolge: Unterarm direkt nach Oberarm, Unterschenkel nach Oberschenkel
    assert.ok(keys.indexOf('armR_t') < keys.indexOf('forearm_r') && keys.indexOf('forearmR_t') < keys.indexOf('thigh_r') && keys.indexOf('thighR_t') < keys.indexOf('calf_r'));
  });
  test('Check-in speichert die neuen Umfänge und rundet auf 0,1 cm; Unsinn fällt weg', () => {
    const w = app.normWeight({ id: 'x', date: '2026-11-25', m: { forearmL_r: '31,04', forearmL_t: 32.8, calfR_r: 40.5, calfR_t: 5, calf_x: 40 } });
    same(w.m, { forearmL_r: 31, forearmL_t: 32.8, calfR_r: 40.5 });
  });
  test('ohne die neuen Maße bleibt die Figur exakt wie bisher (Unterarm = 0,82 × Oberarm, Unterschenkel = 0,66 × Oberschenkel)', () => {
    const plain = model(base);
    assert.equal(plain.parts.forearm.measured, false);
    near(plain.sides.forearm.L.draw, 38.5 * 0.82, 1e-9);
    near(plain.sides.calf.R.draw, 65.4 * 0.66, 1e-9);
    const same1 = model({ ...base, forearmL_r: 38.5 * 0.82, forearmR_r: 38.1 * 0.82, calfL_r: 65.5 * 0.66, calfR_r: 65.4 * 0.66 });
    const g0 = app.bodyFigureGeometry(plain);
    const g1 = app.bodyFigureGeometry(same1);
    near(g1.widths.calfL, g0.widths.calfL, 0.01);
    near(g1.widths.forearmR, g0.widths.forearmR, 0.01);
  });
  test('die Figur folgt den Maßen: kräftigerer Unterschenkel bzw. Unterarm wird breiter gezeichnet, je Seite getrennt', () => {
    const g0 = app.bodyFigureGeometry(model(base));
    const g1 = app.bodyFigureGeometry(model({ ...base, calfL_r: 48, calfR_r: 40, forearmL_r: 36, forearmR_r: 30 }));
    assert.ok(g1.widths.calfL > g0.widths.calfL && g1.widths.calfL > g1.widths.calfR);
    assert.ok(g1.widths.forearmL > g0.widths.forearmL && g1.widths.forearmL > g1.widths.forearmR);
    assert.notEqual(g1.body, g0.body);
    assert.notEqual(g1.armL, g0.armL);
    near(g1.widths.calfL, 48 / Math.PI / 2, 1e-9);
  });
  test('Veränderung seit dem ersten Check-in je Seite; Zunahme zählt als Muskel', () => {
    const m = model({ ...base, forearmL_r: 31, forearmR_r: 31.5, calfL_r: 41, calfR_r: 40.5 }, { forearmL_r: 30.2, forearmR_r: 30.5, calfL_r: 40, calfR_r: 40.2 });
    near(m.sides.forearm.L.delta, 0.8); near(m.sides.forearm.R.delta, 1); near(m.sides.calf.L.delta, 1); near(m.sides.calf.R.delta, 0.3);
    assert.equal(m.sides.calf.sided, true);
    assert.equal(m.changed, true);
    assert.equal(m.parts.calf.label, 'Unterschenkel');
  });
  test('Backup: neue Umfänge bleiben erhalten', () => {
    const bk = JSON.stringify({ app: 'IRONLOG_GYM_TRACKER', version: app.BACKUP_VERSION, data: { exercises: [{ id: 'e', name: 'x' }], machines: [], splits: [{ id: 'sp1', order: 1, name: 'Push', items: [] }], sessions: [],
      nutrition: { foods: [], entries: [], goals: [], weights: [{ id: 'bw1', date: '2026-11-25', kg: 98, m: { forearmL_r: 31, forearmL_t: 32.8, calf_r: 41, calf_t: 42.5 } }] } } });
    same(app.parseBackup(bk).data.nutrition.weights[0].m, { forearmL_r: 31, forearmL_t: 32.8, calf_r: 41, calf_t: 42.5 });
  });
});

describe('Check-in: Seitenwerte links/rechts (4.1)', () => {
  test('links/rechts wird an allen paarigen Umfängen erkannt – auch Unterarm und Unterschenkel', () => {
    assert.equal(app.hasSidedMeasures({ forearmL_r: 31, waist_r: 85 }), true);
    assert.equal(app.hasSidedMeasures({ calfR_t: 41 }), true);
    assert.equal(app.hasSidedMeasures({ armL_r: 38 }), true);
    assert.equal(app.hasSidedMeasures({ thighR_r: 60 }), true);
    assert.equal(app.hasSidedMeasures({ forearm_r: 31, calf_t: 41, arm_r: 38, waist_r: 85 }), false);
    assert.equal(app.hasSidedMeasures(null), false);
  });
});

describe('Korrekturen aus der Prüfung (4.1)', () => {
  const W = (date, kg) => ({ id: `w-${date}`, date, kg });
  const set = (weight, reps, extra = {}) => ({ weight, reps, completed: true, type: 'normal', ...extra });
  beforeEach(() => {
    app.S.machines = [{ id: 'm1', exerciseId: 'ex1', name: 'Langhantel', unit: 'kg' }];
    app.S.exercises = [{ id: 'ex1', name: 'Bankdrücken', category: 'Brust' }];
    app.S.draft = null;
  });

  test('Zielgewicht auf die andere Seite des aktuellen Gewichts: Zählung beginnt neu, nichts gilt sofort als erreicht', () => {
    const up = [W('2026-11-01', 70), W('2026-11-10', 73), W('2026-11-20', 76)];
    const g1 = app.withWeightTarget({ target: { kg: 80, setAt: '2026-11-01', startKg: 70, startDate: '2026-11-01' }, milestones: [] }, 74, up, TODAY);
    same(g1.target, { kg: 74, setAt: TODAY, startKg: 76, startDate: TODAY });
    same([app.weightGoalStatus(g1, up, TODAY).dir, app.weightGoalStatus(g1, up, TODAY).reached], [-1, false]);
    const down = [W('2026-11-01', 90), W('2026-11-10', 87), W('2026-11-20', 85)];
    const g2 = app.withWeightTarget({ target: { kg: 80, setAt: '2026-11-01', startKg: 90, startDate: '2026-11-01' }, milestones: [] }, 87, down, TODAY);
    same(g2.target, { kg: 87, setAt: TODAY, startKg: 85, startDate: TODAY });
    same([app.weightGoalStatus(g2, down, TODAY).dir, app.weightGoalStatus(g2, down, TODAY).reached], [1, false]);
    const g3 = app.withWeightTarget({ target: { kg: 80, setAt: '2026-11-01', startKg: 90, startDate: '2026-11-01' }, milestones: [] }, 82, down, TODAY);
    same(g3.target, { kg: 82, setAt: '2026-11-01', startKg: 90, startDate: '2026-11-01' });
  });

  test('Trend bei unregelmäßigem Wiegen: Rate und Trendgewicht stimmen auf einer Geraden', () => {
    const line = (offsets) => app.normWeightList(offsets.map((o, i) => ({ id: `w${i}`, date: app.addDays(TODAY, -o), kg: 88 + (0.5 / 7) * o })));
    for (const offsets of [[27, 26, 25, 24, 0], [27, 26, 25, 2, 1, 0], [25, 24, 23, 22, 21, 20, 19, 0], [27, 20, 19, 11, 3, 0]]) {
      const tr = app.weightTrend(line(offsets), TODAY);
      assert.equal(tr.ok, true, `${offsets}`);
      near(tr.ratePerWeek, -0.5, 0.01, `Rate bei ${offsets}: ${tr.ratePerWeek}`);
      near(tr.trendKg, 88, 0.03, `Trendgewicht bei ${offsets}: ${tr.trendKg}`);
      app.trendCurve(line(offsets), TODAY).forEach((p, i) => near(p.kg, 88 + (0.5 / 7) * offsets[i], 0.03));
      const fc = app.weightForecast(tr, 87, TODAY, -1);
      near(fc.days.mid, 14, 0.8, `Prognose bei ${offsets}: ${fc.days && fc.days.mid}`);
    }
  });

  test('Hinweise der Prognose passen zum Stand', () => {
    assert.match(app.forecastHint({ status: 'few' }, { n: 7, spanDays: 6 }).short, /ab 10 Tagen/);
    assert.match(app.forecastHint({ status: 'few' }, { n: 2, spanDays: 3 }).short, /ab 5 Check-ins/);
    const stall = app.forecastHint({ status: 'stall' }, { n: 6, spanDays: 12, ratePerWeek: 0.01 });
    assert.match(stall.long, /steht gerade praktisch still \(\+0,01 kg\/Woche\)/);
    assert.doesNotMatch(stall.long, /Tage/, 'die Breite des Rechenfensters ist nicht die Dauer des Stillstands');
    assert.doesNotMatch(stall.long, /vier Wochen/);
  });

  test('„Alles zurücksetzen“ nimmt auch Zielgewicht und Mahlzeiten-Vorlagen mit', async () => {
    app.Nutri.weightGoals = app.normWeightGoals({ target: { kg: 80, setAt: TODAY, startKg: 90, startDate: TODAY }, milestones: [{ id: 'a', kg: 85 }] });
    app.Nutri.templates = app.normTemplateList([{ id: 't1', name: 'Frühstück', items: [{ name: 'Quark', grams: 250, per100: { kcal: 67, protein: 12 } }] }]);
    await app.factoryReset();
    same(app.Nutri.weightGoals, { target: null, milestones: [] });
    same(app.Nutri.templates, []);
  });

  test('laufende Einheit: dieselbe Übung zweimal – der zweite Eintrag sieht die Sätze des ersten; Bearbeiten ohne spätere Einheiten', () => {
    const a = app.normSession({ id: 'a', date: '2026-11-20', splitName: 'Push', entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [set(60, 8)] }] });
    setSessions([a]);
    const e1 = { entryId: 'e1', exerciseId: 'ex1', machineId: 'm1', sets: [set('60', '10')] };
    const other = { entryId: 'e3', exerciseId: 'ex2', machineId: 'm9', sets: [set('200', '10')] };
    const e2 = { entryId: 'e2', exerciseId: 'ex1', machineId: 'm1', sets: [set('60', '10')] };
    app.S.draft = { date: TODAY, editingSessionId: null, entries: [e1, other, e2] };
    same(app.draftSiblingSets(e1), []);
    assert.equal(app.draftSiblingSets(e2).length, 1);
    assert.equal(app.draftSiblingSets(e1, true).length, 2);   // alle: eigene Sätze und die des zweiten Eintrags (der Satz selbst zählt beim Vergleich nicht)
    const pr = (entry, s, earlier) => app.detectSetPR({ sessions: app.S.sessions, exerciseId: 'ex1', machineId: 'm1', set: s, ...app.draftPrScope(), earlierSets: earlier }).isPR;
    assert.equal(pr(e1, e1.sets[0], app.draftSiblingSets(e1)), true);
    assert.equal(pr(e2, e2.sets[0], app.draftSiblingSets(e2)), false);
    // Bearbeiten einer alten Einheit: spätere zählen nicht
    const old = app.normSession({ id: 'old', date: '2026-11-10', splitName: 'Push', entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [set(55, 8)] }] });
    const first = app.normSession({ id: 'first', date: '2026-11-01', splitName: 'Push', entries: [{ exerciseId: 'ex1', machineId: 'm1', sets: [set(50, 8)] }] });
    setSessions([first, old, a]);
    app.S.draft = { date: '2026-11-10', editingSessionId: 'old', entries: [{ entryId: 'x', exerciseId: 'ex1', machineId: 'm1', sets: [set('55', '8')] }] };
    same(app.draftPrScope().untilDate, '2026-11-10');
    assert.equal(app.detectSetPR({ sessions: app.S.sessions, exerciseId: 'ex1', machineId: 'm1', set: set('55', '8'), ...app.draftPrScope() }).isPR, true);
  });

  test('Zeile unter dem Bestwert-Satz: sagt in einfachen Worten, was besser war; Pin-Geräte ohne Maximum', () => {
    assert.equal(app.prChipLabel({ isPR: true, isWeightPR: true, weight: 70, e1rm: 78.8 }, 'kg'), 'Schwerster Satz bisher');
    assert.equal(app.prChipLabel({ isPR: true, isWeightPR: false, isE1rmPR: true, weight: 63, reps: 10, e1rm: 84 }, 'kg'), 'Stärkster Satz bisher · Maximum ≈ 84 kg');
    assert.equal(app.prChipLabel({ isPR: true, isWeightPR: true, weight: 8 }, 'pin'), 'Höchste Stufe bisher');
    assert.equal(app.prChipLabel({ isPR: true, isWeightPR: false, weight: 7, reps: 12, e1rm: 9.8 }, 'pin'), 'Bester Satz bisher');
    assert.equal(app.prChipLabel({ isPR: false }, 'kg'), '');
  });
});

describe('Unabhängige Prüfung 4.1 (zweite Runde)', () => {
  test('zugeklappte Übung: Satz-Zusammenfassung liest „62,5“ aus dem laufenden Training (kein „–“)', () => {
    // Abgehakte Sätze im Entwurf stehen als Text mit Komma da; gespeicherte Sätze als Zahl – beides gleich lesbar
    assert.equal(app.fmtSetShort({ weight: '62,5', reps: '8', partials: 1 }), '62,5 × 8 +1');
    assert.equal(app.fmtSetShort({ weight: 62.5, reps: 8, partials: 0 }), '62,5 × 8');
    assert.equal(app.fmtSetShort({ weight: '7,5', reps: '12', partials: null }), '7,5 × 12');
  });

  test('Open Food Facts: „Packung“ wird auch ohne Portionsangabe angeboten; gleich große Portion nicht doppelt', () => {
    const pre = (p) => JSON.parse(JSON.stringify(app.offToPrefill({ product_name: 'Skyr', nutriments: { 'energy-kcal_100g': 63 }, ...p }, '4001234567890').portions.map((x) => [x.label, x.grams])));
    assert.deepEqual(pre({ product_quantity: '450' }), [['Packung', 450]]);
    assert.deepEqual(pre({ serving_quantity: 150, product_quantity: 450 }), [['Portion', 150], ['Packung', 450]]);
    assert.deepEqual(pre({ serving_quantity: 450, product_quantity: 450 }), [['Portion', 450]]);
    assert.deepEqual(pre({}), []);
  });
});

describe('Daily Creatine Haken', () => {
  test('Normalisierung filtert ungültige Daten, dedupliziert und sortiert', () => {
    same(app.normCreatineList(['2026-12-04', 'invalid', '2026-12-01', '2026-12-04', null, 42]), ['2026-12-01', '2026-12-04']);
    same(app.normCreatineList(null), []);
  });

  test('Abhaken und Zurücknehmen pro Tag, Backup-Roundtrip und Zurücksetzen', async () => {
    app.Nutri.loaded = true;
    app.Nutri.creatine = [];
    assert.equal(app.Nutri.hasCreatine('2026-12-04'), false);
    assert.equal(app.Nutri.toggleCreatine('2026-12-04'), true);
    assert.equal(app.Nutri.hasCreatine('2026-12-04'), true);
    assert.equal(app.Nutri.hasCreatine('2026-12-03'), false);

    // Backup enthält Creatine-Daten und liest sie sauber wieder ein
    const backup = app.buildBackupPayload();
    same(backup.data.nutrition.creatine, ['2026-12-04']);
    const parsed = app.parseBackup(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    same(parsed.data.nutrition.creatine, ['2026-12-04']);

    // Älteres Backup ohne Creatine-Feld lässt vorhandene Daten unberührt (null)
    delete backup.data.nutrition.creatine;
    const oldParsed = app.parseBackup(JSON.stringify(backup));
    assert.equal(oldParsed.ok, true);
    assert.equal(oldParsed.data.nutrition.creatine, null);

    // Erneutes Tippen nimmt den Haken für den Tag wieder weg
    assert.equal(app.Nutri.toggleCreatine('2026-12-04'), false);
    assert.equal(app.Nutri.hasCreatine('2026-12-04'), false);

    // factoryReset leert auch Creatine
    app.Nutri.toggleCreatine('2026-12-04');
    await app.factoryReset();
    same(app.Nutri.creatine, []);
  });
});

describe('Daily-Menü & Mahlzeiten-Serie', () => {
  test('Normalisierung von Daily-Einträgen und Daily-Log', () => {
    const clean = app.normDailyList([
      { id: 'd1', name: '  Omega 3  ', schedule: 'interval', interval: 2, startDate: '2026-11-30' },
      { id: 'd1', name: 'Duplikat', schedule: 'daily', startDate: '2026-11-30' },
      { name: '   ' },
      { id: 'd2', name: 'Vitamin D', schedule: 'weekdays', weekdays: [5, 1, 9, 1], interval: 99, startDate: 'ungueltig' }
    ]);
    assert.equal(clean.length, 2);
    assert.equal(clean[0].name, 'Omega 3');
    assert.equal(clean[0].schedule, 'interval');
    assert.equal(clean[0].interval, 2);
    same(clean[1].weekdays, [1, 5]);
    assert.equal(clean[1].interval, 90);
    assert.equal(clean[1].startDate, TODAY);

    same(app.normDailyLog({ d1: ['2026-12-02', 'bad', '2026-11-30', '2026-11-30'], empty: [] }), {
      d1: ['2026-11-30', '2026-12-02']
    });
  });

  test('Rhythmus-Logik (Täglich, Alle X Tage über Zeitumstellung, Wochentage) & Sperr-Schutz', () => {
    const everyTwo = app.normDailyItem({ id: 'om3', name: 'Omega 3', schedule: 'interval', interval: 2, startDate: '2026-11-30' });
    assert.equal(app.isDailyDue(everyTwo, '2026-11-29'), false);
    assert.equal(app.isDailyDue(everyTwo, '2026-11-30'), true);
    assert.equal(app.isDailyDue(everyTwo, '2026-12-01'), false);
    assert.equal(app.isDailyDue(everyTwo, '2026-12-02'), true);
    assert.equal(app.isDailyDue(everyTwo, '2026-12-03'), false);
    assert.equal(app.isDailyDue(everyTwo, '2026-12-04'), true);
    assert.equal(app.nextDailyDue(everyTwo, '2026-12-01'), '2026-12-02');
    assert.equal(app.nextDailyDue(everyTwo, '2026-11-28'), '2026-11-30');
    same(app.upcomingDailyDates(everyTwo, '2026-12-01', 3), ['2026-12-02', '2026-12-04', '2026-12-06']);

    // Zeitumstellung März 2026 (29.03. hat 23h): Intervall muss kalendarisch exakt bleiben
    const dstItem = app.normDailyItem({ id: 'dst', name: 'Zink', schedule: 'interval', interval: 2, startDate: '2026-03-28' });
    assert.equal(app.isDailyDue(dstItem, '2026-03-29'), false);
    assert.equal(app.isDailyDue(dstItem, '2026-03-30'), true);
    assert.equal(app.isDailyDue(dstItem, '2026-03-31'), false);
    assert.equal(app.isDailyDue(dstItem, '2026-04-01'), true);

    // Wochentage (30.11.2026 ist Montag = 1)
    const mwf = app.normDailyItem({ id: 'mwf', name: 'Vitamin D', schedule: 'weekdays', weekdays: [1, 3, 5], startDate: '2026-11-30' });
    assert.equal(app.isDailyDue(mwf, '2026-11-30'), true);
    assert.equal(app.isDailyDue(mwf, '2026-12-01'), false);
    assert.equal(app.isDailyDue(mwf, '2026-12-02'), true);
    assert.equal(app.nextDailyDue(mwf, '2026-12-01'), '2026-12-02');
    assert.equal(app.dailyScheduleLabel(mwf), 'Mo, Mi, Fr');
    assert.equal(app.dailyScheduleLabel(everyTwo), 'Alle 2 Tage');
    assert.equal(app.dailyScheduleLabel({ schedule: 'weekdays', weekdays: [1, 2, 3, 4, 5] }), 'Mo–Fr');
    assert.equal(app.dailyScheduleLabel({ schedule: 'weekdays', weekdays: [6, 7] }), 'Sa, So');
  });

  test('Abhaken ist an nicht-fälligen Tagen gesperrt; Speichern, Löschen, Backup-Roundtrip & Migration', async () => {
    await app.factoryReset();
    assert.equal(app.Nutri.dailies.length, 1);
    assert.equal(app.Nutri.dailies[0].id, app.DAILY_CREATINE_ID);

    const omega = app.Nutri.saveDaily({ id: 'om3', name: 'Omega 3', schedule: 'interval', interval: 2, startDate: '2026-11-30' });
    assert.equal(omega.name, 'Omega 3');
    assert.equal(app.Nutri.dailies.length, 2);

    // Tag +1 (01.12.): Omega 3 nicht fällig → Abhaken wird blockiert
    const sTue = app.Nutri.dailyStatusOn('2026-12-01');
    same(sTue.due.map((x) => x.id), [app.DAILY_CREATINE_ID]);
    same(sTue.locked.map((x) => x.id), ['om3']);
    assert.equal(app.Nutri.toggleDaily('om3', '2026-12-01'), false);
    assert.equal(app.Nutri.isDailyDone('om3', '2026-12-01'), false);

    // Tag +2 (02.12.): Omega 3 fällig → Abhaken funktioniert; Creatine synchronisiert sich auch
    assert.equal(app.Nutri.toggleDaily('om3', '2026-12-02'), true);
    assert.equal(app.Nutri.toggleDaily(app.DAILY_CREATINE_ID, '2026-12-02'), true);
    assert.equal(app.Nutri.hasCreatine('2026-12-02'), true);
    same(app.Nutri.doneDailiesOn('2026-12-02').map((x) => x.id), [app.DAILY_CREATINE_ID, 'om3']);

    // Backup-Roundtrip inkl. Daily-Definitionen & Logs
    const backup = app.buildBackupPayload();
    same(backup.data.nutrition.dailyLog.om3, ['2026-12-02']);
    const parsed = app.parseBackup(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.nutrition.dailies.length, 2);
    await app.factoryReset();
    assert.equal(app.Nutri.dailies.length, 1);
    await app.applyBackup(parsed.data);
    assert.equal(app.Nutri.dailies.length, 2);
    assert.equal(app.Nutri.isDailyDone('om3', '2026-12-02'), true);

    // Älteres Backup mit ausschließlich nutrition.creatine migriert auf daily_creatine
    delete backup.data.nutrition.dailies;
    delete backup.data.nutrition.dailyLog;
    backup.data.nutrition.creatine = ['2026-11-28'];
    const legacyParsed = app.parseBackup(JSON.stringify(backup));
    await app.factoryReset();
    await app.applyBackup(legacyParsed.data);
    assert.equal(app.Nutri.isDailyDone(app.DAILY_CREATINE_ID, '2026-11-28'), true);

    app.Nutri.deleteDaily(app.DAILY_CREATINE_ID);
    assert.equal(app.Nutri.dailyItem(app.DAILY_CREATINE_ID), null);
    await app.factoryReset();
    assert.equal(app.Nutri.dailies[0].id, app.DAILY_CREATINE_ID);
  });

  test('Mahlzeiten-Serie berechnet laufende Serie, offene Vortages-Serie und Bestwert', () => {
    same(app.calcMealStreak([], '2026-12-04'), { count: 0, activeToday: false, best: 0 });
    same(app.calcMealStreak(['2026-12-04'], '2026-12-04'), { count: 1, activeToday: true, best: 1 });
    same(app.calcMealStreak(['2026-12-02', '2026-12-03', '2026-12-04'], '2026-12-04'), { count: 3, activeToday: true, best: 3 });
    // Heute noch offen, aber bis gestern 2 Tage am Stück → laufende Serie bleibt 2
    same(app.calcMealStreak(['2026-12-02', '2026-12-03'], '2026-12-04'), { count: 2, activeToday: false, best: 2 });
    // Ältere längere Serie + Unterbrechung + heutiger Eintrag + Zukunftsdatum (wird ignoriert)
    same(app.calcMealStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-04', '2026-12-10'], '2026-12-04'), {
      count: 1, activeToday: true, best: 4
    });
  });

  test('Verbrauch bleibt bei unregelmäßigen Wiegezeiten, Abend-Ausreißern und Kalorienwechseln stabil', () => {
    // Szenario 1: Wahrer Verbrauch = 2450 kcal, Essen = 2200 kcal (−0,23 kg/Woche),
    // gemischt morgens/abends gewogen (±0,7 kg Rauschen), manche Tage ausgelassen + Ausreißer (+1,1 kg) am Schluss
    const kcal = new Map();
    const rawW = [];
    const offsets = [-0.6, 0.5, -0.4, 0.7, -0.3, 0.4, -0.5, 0.6, -0.2, 0.3];
    for (let i = 42; i >= 0; i--) {
      const d = app.addDays(TODAY, -i);
      kcal.set(d, 2200);
      if (i % 4 === 1) continue;
      const trueKg = 82 - (42 - i) * (250 / 7700);
      const noise = offsets[i % offsets.length] + (i === 0 ? 1.1 : i === 2 ? -0.6 : 0);
      rawW.push({ id: `n${i}`, date: d, kg: Math.round((trueKg + noise) * 10) / 10, createdAt: i });
    }
    const weights = app.normWeightList(rawW);
    const seq = [];
    for (let back = 5; back >= 0; back--) {
      const day = app.addDays(TODAY, -back);
      const r = app.estimateTdee(weights.filter((w) => w.date <= day), kcal, day, [], { heightCm: 180, sex: 'm' });
      assert.equal(r.ok, true);
      assert.equal(r.source, 'data');
      seq.push(r.tdee);
    }
    // Kein Sprung um 200+ kcal innerhalb von 5 Tagen trotz starker Wiege-Schwankungen
    assert.ok(Math.max(...seq) - Math.min(...seq) <= 100, `Spanne über 5 Tage: ${seq.join(', ')}`);
    near(seq[seq.length - 1], 2450, 120);

    // Szenario 2: Kalorienwechsel mitten im Zeitraum (erst 2000 kcal, dann 2800 kcal bei passendem Gewichtsverlauf)
    const kcalShift = new Map();
    const shiftW = [];
    let kg = 80;
    for (let i = 34; i >= 0; i--) {
      const d = app.addDays(TODAY, -i);
      const intake = i > 17 ? 2000 : 2800;
      kcalShift.set(d, intake);
      shiftW.push({ id: `s${i}`, date: d, kg: Math.round(kg * 10) / 10, createdAt: i });
      kg += (intake - 2450) / 7700;
    }
    const rShift = app.estimateTdee(app.normWeightList(shiftW), kcalShift, TODAY, [], { heightCm: 180, sex: 'm' });
    near(rShift.tdee, 2450, 40);
  });
});

describe('Körpergewicht-Übungen (Integration, Backup & Wochenstand)', () => {
  test('Bestehende Übungen nachträglich bearbeiten, Push-Ups mit %, Sätze mit Basis+Zusatz+Gesamt, Backup & Wochenstand', () => {
    const snap = {
      exercises: JSON.parse(JSON.stringify(app.S.exercises)),
      machines: JSON.parse(JSON.stringify(app.S.machines)),
      splits: JSON.parse(JSON.stringify(app.S.splits)),
      sessions: JSON.parse(JSON.stringify(app.S.sessions)),
      weights: JSON.parse(JSON.stringify(app.Nutri.weights)),
      draft: app.S.draft ? JSON.parse(JSON.stringify(app.S.draft)) : null,
      drafts: JSON.parse(JSON.stringify(app.S.drafts))
    };
    try {
      app.Nutri.weights = app.normWeightList([
        { id: 'bw1', date: '2026-11-23', kg: 80, createdAt: 1 },
        { id: 'bw2', date: TODAY, kg: 80, createdAt: 2 }
      ]);

      // Bestehende Übung ohne BW anlegen und nachträglich aktivieren (wie vorhandene Klimmzüge)
      const pull = app.createExercise({ name: 'Klimmzüge', category: 'Rücken', machineName: 'Klimmzugstange', unit: 'kg' });
      const pullMach = app.S.machines.find((m) => m.exerciseId === pull.id);
      assert.equal(app.resolveBwConfig(pull, pullMach).enabled, false);

      app.updateExercise(pull.id, { name: 'Klimmzüge', category: 'Rücken', bodyweight: true, bwPct: '100', bwClothingKg: '1,5', bwBelt: true });
      const pullCfg = app.resolveBwConfig(pull, pullMach);
      assert.equal(pullCfg.enabled, true);
      assert.equal(pullCfg.pct, 100);
      assert.equal(pullCfg.clothingKg, 1.5);
      assert.equal(pullCfg.belt, true);

      // Zweites Gerät derselben Übung ohne Körpergewicht (Assistierte Klimmzüge)
      const assisted = app.createMachine(pull.id, { name: 'Assistiert (Maschine)', unit: 'pin', bodyweight: false });
      assert.equal(app.resolveBwConfig(pull, assisted).enabled, false);

      // Push-Ups mit variabler Prozentangabe (65 % von 81,5 kg = 53 kg Basis)
      const push = app.createExercise({ name: 'Push-Ups', category: 'Brust', machineName: 'Boden', unit: 'kg', bodyweight: true, bwPct: '65', bwClothingKg: '1,5', bwBelt: false });
      const pushMach = app.S.machines.find((m) => m.exerciseId === push.id);

      // Entwurf im Training: Satz 1 mit +10 kg, Satz 2 ausdrücklich ohne Zusatz
      app.S.draft = {
        splitId: 'day_mon_push',
        splitName: 'Montag – Push',
        isRest: false,
        date: TODAY,
        entries: [{
          entryId: 'ent_push',
          exerciseId: push.id,
          machineId: pushMach.id,
          collapsed: false,
          sets: [
            { sid: 's1', weight: '10', reps: '12', type: 'normal', partials: 0, drops: [], completed: false },
            { sid: 's2', weight: '0', reps: '15', type: 'normal', partials: 0, drops: [], completed: false }
          ]
        }]
      };
      const bwState = app.entryBwState(app.S.draft.entries[0], TODAY);
      assert.equal(bwState.hasBodyKg, true);
      assert.equal(bwState.baseKg, 53);

      // Noch nie gewogen: Ohne Angabe zählt „kein Zusatzgewicht“, der Satz lässt sich trotzdem abhaken
      const wiegungen = app.Nutri.weights;
      app.Nutri.weights = [];
      const ohne = { entryId: 'o', exerciseId: push.id, machineId: pushMach.id, sets: [{ sid: 'o1', weight: '', reps: '12', type: 'normal', partials: null, drops: [], completed: false }] };
      assert.equal(app.pendingRows({ date: TODAY, entries: [ohne] })[0].kind, 'ghostable');
      assert.equal(app.completeSet(ohne, 0).ok, true);
      assert.equal(ohne.sets[0].weight, '0');
      app.Nutri.weights = wiegungen;

      assert.equal(app.completeSet(app.S.draft.entries[0], 0).ok, true);
      assert.equal(app.completeSet(app.S.draft.entries[0], 1).ok, true);
      assert.equal(app.S.draft.entries[0].sets[1].weight, '0');

      const saved = app.finishDraft('all');
      assert.ok(saved);
      const savedPush = saved.entries.find((e) => e.exerciseId === push.id);
      assert.equal(savedPush.sets[0].weight, 63);
      assert.equal(savedPush.sets[0].bwBase, 53);
      assert.equal(savedPush.sets[0].bwExtra, 10);
      assert.equal(savedPush.sets[1].weight, 53);
      assert.equal(savedPush.sets[1].bwBase, 53);
      assert.equal(savedPush.sets[1].bwExtra, 0);

      // Backup-Roundtrip behält Übungs-BW-Einstellungen und Satz-Details
      const json = JSON.stringify(app.buildBackupPayload());
      const parsed = app.parseBackup(json);
      assert.equal(parsed.ok, true);
      const bkPush = parsed.data.exercises.find((e) => e.id === push.id);
      assert.equal(bkPush.bodyweight, true);
      assert.equal(bkPush.bwPct, 65);
      const bkSess = parsed.data.sessions.find((s) => s.id === saved.id);
      assert.equal(bkSess.entries[0].sets[0].bwBase, 53);
      assert.equal(bkSess.entries[0].sets[0].bwExtra, 10);

      // Beim Bearbeiten werden reine Zusatzgewichte und historische Basis wiederhergestellt
      const reopened = app.draftFromSession(saved);
      assert.equal(reopened.entries[0].bwBaseSnapshot, 53);
      assert.equal(reopened.entries[0].sets[0].weight, '10');
      assert.equal(reopened.entries[0].sets[1].weight, '0');

      // Alte Einheit vor 4.6.0 (ohne bwBase) behält Rohwert beim Bearbeiten (kein doppeltes Körpergewicht)
      const legacySess = app.normSession({
        id: 'legacy_pull', date: '2026-11-23', splitId: 'day_tue_pull', splitName: 'Dienstag – Pull', isRestDay: false,
        entries: [{ exerciseId: pull.id, machineId: pullMach.id, sets: [{ weight: 90, reps: 8, type: 'normal', partials: 0, drops: [] }] }]
      });
      const legacyDraft = app.draftFromSession(legacySess);
      assert.equal(legacyDraft.entries[0].bwLegacyRaw, true);
      assert.equal(legacyDraft.entries[0].sets[0].weight, '90');
      assert.equal(app.entryBwState(legacyDraft.entries[0], '2026-11-23').hasBodyKg, false);

      // Wochenstand: alte Einheit ohne bwBase (nur eingegebenes Gewicht) wird nicht direkt mit Gesamtlast verglichen (ab 4.6.1)
      const pullCurr = app.normSession({
        id: 'curr_pull', date: TODAY, splitId: 'day_tue_pull', splitName: 'Dienstag – Pull', isRestDay: false,
        entries: [{ exerciseId: pull.id, machineId: pullMach.id, sets: [{ weight: 92.5, bwBase: 82.5, bwExtra: 10, reps: 8, type: 'normal', partials: 0, drops: [] }] }]
      });
      const rev = app.computeWeekReview({
        sessions: [pullCurr, legacySess],
        exercises: app.S.exercises,
        machines: app.S.machines,
        splits: app.S.splits,
        today: TODAY,
        compareMode: 'prev'
      });
      const cmp = rev.sessionGroups.flatMap((g) => g.items).find((x) => x.exerciseId === pull.id);
      assert.ok(cmp);
      assert.equal(cmp.cur.maxWeight, 92.5);
      assert.equal(cmp.base, null);
      assert.equal(cmp.status, 'new');
      assert.equal(cmp.isWeightPR, false);
    } finally {
      app.S.exercises = snap.exercises;
      app.S.machines = snap.machines;
      app.S.splits = snap.splits;
      app.S.sessions = snap.sessions;
      app.Nutri.weights = snap.weights;
      app.S.draft = snap.draft;
      app.S.drafts = snap.drafts;
      app.Idx.touch();
    }
  });
});

describe('Körpergewicht-Übungen: alte Sätze (nur Zusatz) und neue Sätze (Gesamt) werden nicht direkt verglichen', () => {
  // Alte Einheiten vor 4.6.0: set.weight = nur Zusatzgewicht, kein bwBase. Neue: set.weight = Gesamt mit bwBase/bwExtra.
  const oldSess = (id, date, w, reps = 8) => app.normSession({
    id, date, splitId: 'sp_bw', splitName: 'Pull', isRestDay: false,
    entries: [{ exerciseId: 'ex_bw', machineId: 'm_bw', sets: [{ weight: w, reps, completed: true, type: 'normal', partials: 0, drops: [] }] }]
  });
  const newSet = (extra, reps = 8, base = 81.5) => ({ weight: base + extra, bwBase: base, bwExtra: extra, reps, completed: true, type: 'normal', partials: 0, drops: [] });
  const newSess = (id, date, sets) => app.normSession({
    id, date, splitId: 'sp_bw', splitName: 'Pull', isRestDay: false,
    entries: [{ exerciseId: 'ex_bw', machineId: 'm_bw', sets }]
  });

  test('PR-Erkennung: erster Satz mit Gesamtgewicht ist kein PR, nur weil vorher nur Zusatzgewicht gespeichert war', () => {
    const hist = [oldSess('o1', '2026-11-16', 10), oldSess('o2', '2026-11-23', 10)];
    const r = app.detectSetPR({ sessions: hist, exerciseId: 'ex_bw', machineId: 'm_bw', set: newSet(10) });
    assert.equal(r.isPR, false);
    // Danach vergleichen neue Sätze untereinander: mehr Wiederholungen mit Gesamtgewicht = PR
    const hist2 = hist.concat([newSess('n1', '2026-11-25', [newSet(10)])]);
    assert.equal(app.detectSetPR({ sessions: hist2, exerciseId: 'ex_bw', machineId: 'm_bw', set: newSet(10) }).isPR, false);
    assert.equal(app.detectSetPR({ sessions: hist2, exerciseId: 'ex_bw', machineId: 'm_bw', set: newSet(12.5) }).isPR, true);
    // Alte Sätze ohne bwBase (z. B. Bearbeiten einer alten Einheit) vergleichen weiter nur mit alten Sätzen
    assert.equal(app.detectSetPR({ sessions: hist2, exerciseId: 'ex_bw', machineId: 'm_bw', set: { weight: '12,5', reps: '8', type: 'normal' } }).isPR, true);
    assert.equal(app.detectSetPR({ sessions: hist2, exerciseId: 'ex_bw', machineId: 'm_bw', set: { weight: '10', reps: '8', type: 'normal' } }).isPR, false);
  });

  test('laufendes Training: Satz mit Körpergewicht-Basis trägt die Basis in die PR-Prüfung', () => {
    const eff = app.effectiveDraftSet({ weight: '10', reps: '8', type: 'normal' }, 81.5);
    assert.equal(eff.weight, 91.5);
    assert.equal(eff.bwBase, 81.5);
    assert.equal(eff.bwExtra, 10);
    const hist = [oldSess('o1', '2026-11-16', 10), oldSess('o2', '2026-11-23', 10)];
    assert.equal(app.detectSetPR({ sessions: hist, exerciseId: 'ex_bw', machineId: 'm_bw', set: eff }).isPR, false);
    // Ohne Basis (kein Körpergewicht eingetragen) bleibt der Satz unverändert
    const plain = { weight: '10', reps: '8' };
    assert.equal(app.effectiveDraftSet(plain, null), plain);
  });

  test('Recap (sessionPRs), Wochenstand und Verlauf springen beim Wechsel nicht', () => {
    const o1 = oldSess('o1', '2026-11-16', 10);
    const o2 = oldSess('o2', '2026-11-23', 10);
    const cur = newSess('n1', TODAY, [newSet(10), newSet(10, 7)]);
    const all = [cur, o2, o1];
    same(app.sessionPRs(all, cur), []);

    const rev = app.computeWeekReview({ sessions: all, exercises: [], machines: [], splits: [], today: TODAY, compareMode: 'prev' });
    const item = rev.sessionGroups.flatMap((g) => g.items).find((x) => x.exerciseId === 'ex_bw');
    assert.ok(item);
    assert.equal(item.isWeightPR, false);
    assert.notEqual(item.status, 'up');
    assert.equal(item.base, null);

    // Verlauf: alte Punkte (nur Zusatz) als eigene Linie, neue Punkte bleiben unter der Geräte-ID
    const saved = app.S.sessions;
    try {
      app.S.sessions = all;
      const groups = app.progressionGroups('ex_bw');
      const main = groups.find((g) => g.machineId === 'm_bw');
      const legacy = groups.find((g) => g.machineId !== 'm_bw');
      assert.ok(main && legacy);
      same(main.points.map((p) => p.maxWeight), [91.5]);
      same(legacy.points.map((p) => p.maxWeight), [10, 10]);
    } finally {
      app.S.sessions = saved;
    }
  });
});

describe('Sekundäre Muskelgruppen (Normalisierung, CRUD, Wochenvolumen & Backup)', () => {
  test('normExercise, createExercise, updateExercise, Backup und weeklyVolume verarbeiten secondaryCategories sauber', async () => {
    const app = await loadApp();
    const snap = {
      exercises: [...app.S.exercises],
      machines: [...app.S.machines],
      splits: [...app.S.splits],
      sessions: [...app.S.sessions]
    };
    try {
      if (!app.S.splits.length) {
        app.S.splits = [app.normSplit({ id: 'day_mon_push', name: 'Push', order: 0, isRest: false, items: [] })];
      }
      // 1. normExercise filtert Duplikate, Primär-Kategorie und ungültige IDs; leeres Array entfällt komplett
      const cleanEmpty = app.normExercise({ id: 'ex_a', name: 'Bankdrücken', category: 'Brust', secondaryCategories: ['Brust', 'Ungültig'] });
      assert.equal('secondaryCategories' in cleanEmpty, false);

      const cleanValid = app.normExercise({ id: 'ex_b', name: 'Schrägbank', category: 'Brust', secondaryCategories: ['Brust', 'Trizeps', 'Trizeps', 'Schultern', 'Sonstiges'] });
      assert.deepEqual(Array.from(cleanValid.secondaryCategories), ['Trizeps', 'Schultern']);

      // 2. createExercise & updateExercise aktualisieren und entfernen Überschneidungen bei Primär-Wechsel
      const ex = app.createExercise({
        name: 'Dips',
        category: 'Brust',
        secondaryCategories: ['Trizeps', 'Schultern', 'Brust']
      });
      assert.deepEqual(Array.from(ex.secondaryCategories), ['Trizeps', 'Schultern']);

      app.updateExercise(ex.id, { name: 'Dips', category: 'Trizeps' });
      assert.deepEqual(Array.from(app.Idx.ex(ex.id).secondaryCategories), ['Schultern']);

      app.updateExercise(ex.id, { name: 'Dips', category: 'Trizeps', secondaryCategories: [] });
      assert.equal('secondaryCategories' in app.Idx.ex(ex.id), false);

      // 3. weeklyVolume zählt +0,5× je Sekundärmuskel, behält aber reale Sätze für total
      app.updateExercise(ex.id, { name: 'Dips', category: 'Brust', secondaryCategories: ['Trizeps', 'Schultern'] });
      const mach = app.Idx.machinesOf(ex.id)[0];
      const today = app.todayIso();
      app.S.sessions = [app.normSession({
        id: 'sess_sec_vol',
        date: today,
        splitId: 'day_mon_push',
        splitName: 'Push',
        isRestDay: false,
        entries: [{
          exerciseId: ex.id,
          machineId: mach.id,
          sets: [
            { weight: 20, reps: 10, type: 'normal', partials: 0, drops: [] },
            { weight: 20, reps: 10, type: 'normal', partials: 0, drops: [] },
            { weight: 20, reps: 10, type: 'normal', partials: 0, drops: [] }
          ]
        }]
      })];
      const vol = app.weeklyVolume();
      assert.equal(vol.total, 3);
      assert.equal(vol.rows.find((r) => r.id === 'Brust').count, 3);
      assert.equal(vol.rows.find((r) => r.id === 'Trizeps').count, 1.5);
      assert.equal(vol.rows.find((r) => r.id === 'Schultern').count, 1.5);

      // 4. Backup-Roundtrip behält secondaryCategories verlustfrei
      const parsed = app.parseBackup(JSON.stringify(app.buildBackupPayload()));
      assert.equal(parsed.ok, true, parsed.error);
      const bkEx = parsed.data.exercises.find((e) => e.id === ex.id);
      assert.deepEqual(Array.from(bkEx.secondaryCategories), ['Trizeps', 'Schultern']);

      // 5. Übung gelöscht: Die Woche zählt weiter für dieselben Muskeln, auch nach einem Backup
      app.deleteExercise(ex.id);
      assert.equal(app.Idx.ex(ex.id), null);
      const nachher = (label) => {
        const v = app.weeklyVolume();
        assert.equal(v.rows.find((r) => r.id === 'Brust').count, 3, label);
        assert.equal(v.rows.find((r) => r.id === 'Trizeps').count, 1.5, label);
      };
      nachher('nach dem Löschen');
      const again = app.parseBackup(JSON.stringify(app.buildBackupPayload()));
      assert.equal(again.ok, true, again.error);
      app.S.sessions = again.data.sessions; app.Idx.touch();
      nachher('nach dem Einspielen');
    } finally {
      app.S.exercises = snap.exercises;
      app.S.machines = snap.machines;
      app.S.splits = snap.splits;
      app.S.sessions = snap.sessions;
      app.Idx.touch();
    }
  });
});

describe('Ersatzspeicher (localStorage-Modus): beschädigte Einträge werden nicht überschrieben', () => {
  test('putOne/putMany/deleteOne/deleteMany werfen bei unlesbarem Eintrag einen Fehler, getAll bleibt wie bisher', async () => {
    const mem = new Map();
    const prevLs = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k)
    };
    const { Storage } = await import('../js/storage.js');
    const prevMode = Storage.mode;
    try {
      Storage.mode = 'ls';
      Storage.revBroken = true;
      // Normalfall: lesbare Liste wird ergänzt, fehlende Liste neu angelegt
      await Storage.putOne('sessions', { id: 'a', v: 1 });
      await Storage.putMany('sessions', [{ id: 'b' }, { id: 'a', v: 2 }]);
      await Storage.deleteOne('sessions', 'b');
      same(await Storage.getAll('sessions'), [{ id: 'a', v: 2 }]);
      await Storage.deleteMany('sessions', ['a']);
      same(await Storage.getAll('sessions'), []);

      // Beschädigt: der Rohinhalt bleibt erhalten, jede schreibende Methode meldet einen Fehler
      const broken = '[{"id":"x","weight":80},{"id":"y"';
      mem.set('ironlogtest_sessions', broken);
      await assert.rejects(() => Storage.putOne('sessions', { id: 'z' }));
      await assert.rejects(() => Storage.putMany('sessions', [{ id: 'z' }]));
      await assert.rejects(() => Storage.deleteOne('sessions', 'x'));
      await assert.rejects(() => Storage.deleteMany('sessions', ['x']));
      assert.equal(mem.get('ironlogtest_sessions'), broken);
      // getAll unverändert: liefert bei kaputtem JSON eine leere Liste
      same(await Storage.getAll('sessions'), []);

      // Fehler kommt über Storage.bg bei onWriteError an
      const errors = [];
      Storage.onWriteError = (e) => errors.push(e);
      await Storage.bg(Storage.putOne('sessions', { id: 'z' }));
      assert.equal(errors.length, 1);
      assert.equal(mem.get('ironlogtest_sessions'), broken);
    } finally {
      Storage.mode = prevMode;
      Storage.onWriteError = null;
      globalThis.localStorage = prevLs;
    }
  });
});

describe('Datensicherheit und Training: eingetragene Werte bleiben, was sie sind', () => {
  const satz = (weight, reps = '10') => ({ sid: `s${weight}`, type: 'normal', weight, reps, partials: 0, drops: [], completed: true });
  /** Eigene App mit einer Übung, laufendem Training und 80 kg Körpergewicht. */
  const mitTraining = (unit, extra = {}) => {
    const a = loadApp({ now: NOW });
    a.Nutri.weights = a.normWeightList([{ id: 'w', date: TODAY, kg: 80 }]);
    const ex = a.createExercise({ name: 'Kabelzug', category: 'Brust', machineName: 'Turm', unit, ...extra });
    const m = a.Idx.machinesOf(ex.id)[0];
    a.S.sessions = []; a.S.drafts = {}; a.Idx.touch();
    a.S.draft = { splitId: '', splitName: 'Training', isRest: false, date: TODAY, touched: true, entries: [{ entryId: 'e', exerciseId: ex.id, machineId: m.id, targetSets: 2, sets: [satz('7')] }] };
    return { a, ex, m };
  };
  test('Gerät mitten im Training gelöscht: „Pin 7“ wird nicht zu 7 kg und wandert nicht auf ein anderes Gerät', () => {
    for (const zweites of [false, true]) {
      const { a, ex, m } = mitTraining('pin');
      if (zweites) a.createMachine(ex.id, { name: 'Anderer Turm', unit: 'kg' });
      a.deleteMachine(m.id);
      a.S.draft = a.normDraft(JSON.parse(JSON.stringify(a.S.draft)));
      const e = a.finishDraft('all').entries[0];
      same([e.unit, e.machineName, e.machineId, e.sets[0].weight], ['pin', 'Turm', m.id, 7]);
    }
  });
  test('Einziges kg-Gerät gelöscht: Die Sätze ziehen auf das Ersatzgerät um, leere Zeilen auch', () => {
    const { a, m } = mitTraining('kg');
    a.deleteMachine(m.id);
    const e = a.finishDraft('all').entries[0];
    same([e.unit, e.machineName, e.sets[0].weight], ['kg', 'Standard-Gerät', 7]);
    const b = mitTraining('pin');
    b.a.S.draft.entries[0].sets = [{ ...satz(''), reps: '', partials: null, completed: false }];
    b.a.deleteMachine(b.m.id);
    assert.notEqual(b.a.S.draft.entries[0].machineId, b.m.id);
  });
  test('Körpergewicht erst später eingeschaltet: Die offene gespeicherte Einheit behält ihre Lasten', () => {
    const an = { bodyweight: true, bwPct: '100', bwClothingKg: '0', bwBelt: false };
    const wege = [(a, ex) => a.updateExercise(ex.id, { name: 'Kabelzug', category: 'Brust', ...an }), (a, ex, m) => a.updateMachine(m.id, an)];
    for (const weg of wege) {
      const { a, ex, m } = mitTraining('kg');
      a.finishDraft('all');
      weg(a, ex, m);
      a.S.draft.entries[0].sets[0].reps = '11';
      const s = a.finishDraft('all').entries[0].sets[0];
      same([s.weight, s.reps, s.bwBase ?? null], [7, 11, null]);
    }
  });
  test('Backup ohne einen einzigen Daily-Haken: Die jetzigen Haken bleiben nicht stehen', async () => {
    const a = loadApp({ now: NOW });
    a.S.splits = [a.normSplit({ id: 'd', order: 1, name: 'Montag – Push', items: [] })];
    a.Nutri.loaded = true;
    const leer = JSON.stringify(a.buildBackupPayload());
    a.Nutri.creatine = [TODAY]; a.Nutri.dailyLog = { [a.DAILY_CREATINE_ID]: [TODAY], dl_x: [TODAY] };
    const voll = JSON.stringify(a.buildBackupPayload());
    await a.applyBackup(a.parseBackup(leer).data);
    assert.equal(a.Nutri.isDailyDone(a.DAILY_CREATINE_ID, TODAY), false);
    same(a.Nutri.dailyLog, {});
    await a.applyBackup(a.parseBackup(voll).data);
    same(a.Nutri.dailyLog, { [a.DAILY_CREATINE_ID]: [TODAY], dl_x: [TODAY] });
  });
  test('Ersatzspeicher mitten im Einspielen voll: Der alte Stand ist danach vollständig zurück', async () => {
    const mem = new Map([['ironlogtest_exercises', '[{"id":"alt"}]'], ['ironlogtest_sessions', '[{"id":"s"}]']]);
    const size = () => [...mem].reduce((n, [k, v]) => n + k.length + v.length, 0);
    const prevLs = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { const old = mem.get(k); mem.set(k, String(v)); if (size() > 300) { if (old === undefined) mem.delete(k); else mem.set(k, old); throw new Error('QuotaExceededError'); } },
      removeItem: (k) => mem.delete(k)
    };
    const { Storage } = await import('../js/storage.js');
    const prev = [Storage.mode, Storage.revBroken];
    try {
      Storage.mode = 'ls'; Storage.revBroken = true;
      await assert.rejects(() => Storage.replaceStores({ exercises: [{ id: 'neu' }], sessions: [{ id: 'x'.repeat(400) }] }, { initialized: true }));
      same([...mem].sort(), [['ironlogtest_exercises', '[{"id":"alt"}]'], ['ironlogtest_sessions', '[{"id":"s"}]']]);
      await Storage.replaceStores({ exercises: [{ id: 'neu' }] }, { initialized: true });
      assert.equal(mem.get('ironlogtest_exercises'), '[{"id":"neu"}]');
    } finally { [Storage.mode, Storage.revBroken] = prev; globalThis.localStorage = prevLs; }
  });
  test('Abstand in Tagen stimmt auch über die Zeitumstellung, in jeder Zeitzone', async () => {
    const { dayIndex } = await import('../js/utils.js');
    const prev = process.env.TZ;
    try {
      for (const tz of ['Europe/Berlin', 'Europe/London', 'Pacific/Auckland', 'America/New_York']) {
        process.env.TZ = tz;
        for (const [d1, d2] of [['2026-03-28', '2026-03-29'], ['2026-03-29', '2026-03-30'], ['2026-10-24', '2026-10-25'], ['2026-10-25', '2026-10-26']]) assert.equal(dayIndex(d2) - dayIndex(d1), 1, `${tz} ${d2}`);
      }
    } finally { process.env.TZ = prev; }
  });
});

test('Vorlagen: leere Liste steht im Backup, bei 80 fällt keine still weg', async () => {
  const before = app.Nutri.templates;
  const tpl = (i) => ({ id: `v${i}`, name: `Vorlage ${i}`, createdAt: 1, items: [{ name: 'Quark', grams: 250, per100: { kcal: 67 } }] });
  try {
    app.Nutri.templates = [];
    const file = app.buildBackupPayload();
    same(file.data.nutrition.templates, []);
    app.Nutri.templates = app.normTemplateList([tpl(1)]);
    await app.applyBackup(app.parseBackup(JSON.stringify(file)).data);
    same(app.Nutri.templates, [], 'beim Einspielen gilt der Stand der Datei');
    app.Nutri.templates = app.normTemplateList([tpl(1)]);
    delete file.data.nutrition.templates;                             // Datei aus einer älteren Fassung
    await app.applyBackup(app.parseBackup(JSON.stringify(file)).data);
    assert.equal(app.Nutri.templates.length, 1);
    app.Nutri.templates = app.normTemplateList(Array.from({ length: 80 }, (_, i) => tpl(i)));
    assert.equal(app.Nutri.saveTemplate(tpl(99)), false, 'voll');
    assert.equal(app.Nutri.templates.length, 80);
    assert.equal(app.Nutri.saveTemplate({ ...tpl(5), name: 'Neu' }), true, 'Ändern geht weiter');
    assert.equal(app.Nutri.templates.find((t) => t.id === 'v5').name, 'Neu');
  } finally { app.Nutri.templates = before; }
});

describe('Fortschritt (4.10)', () => {
  const T = '2026-12-14';
  const pt = (daysAgo, e1rm) => ({ date: app.addDays(T, -daysAgo), e1rm, t: -daysAgo });
  test('strengthTrend: zwei beste Einheiten der letzten vier Wochen gegen die vier Wochen davor', () => {
    const up = app.strengthTrend([pt(50, 100), pt(43, 98), pt(36, 80), pt(20, 104), pt(13, 106), pt(6, 90)], T);
    assert.equal(up.state, 'up');
    assert.equal(up.prev, 99); assert.equal(up.cur, 105);          // ein schlechter Tag zieht das Ergebnis nicht herunter
    near(up.pct, 6.1, 1e-9);
    assert.equal(app.strengthTrend([pt(41, 100), pt(40, 100), pt(6, 102), pt(5, 102)], T).state, 'same');      // unter 2,5 % ist Rauschen
    assert.equal(app.strengthTrend([pt(41, 100), pt(40, 100), pt(6, 97), pt(5, 97)], T).state, 'down');
    assert.equal(app.strengthTrend([pt(5, 97)], T).state, 'new');
    assert.equal(app.strengthTrend([pt(60, 97)], T).state, 'idle');
    assert.equal(app.strengthTrend([], T).last, null);
    // lange Pause: verglichen wird mit den vier Wochen vor der Pause, nach vier Monaten gar nicht mehr
    assert.equal(app.strengthTrend([pt(95, 100), pt(90, 102), pt(5, 90), pt(3, 90)], T).prev, 101);
    assert.equal(app.strengthTrend([pt(201, 100), pt(200, 100), pt(5, 90), pt(3, 90)], T).state, 'new');
  });
  test('strengthTrend: gleich viele Einheiten auf beiden Seiten, nach einer einzigen kein Urteil', () => {
    const before = [pt(50, 104), pt(45, 100), pt(40, 96), pt(35, 100)];
    const one = app.strengthTrend([...before, pt(3, 95)], T);
    assert.deepEqual([one.state, one.pct, one.cur], ['new', null, 95], 'einmal nach dem Urlaub');
    const two = app.strengthTrend([...before, pt(8, 98), pt(3, 98)], T);
    assert.deepEqual([two.state, two.prev], ['same', 98], 'vier gegen zwei: die zwei jüngsten davor');
    const many = app.strengthTrend([pt(40, 100), pt(35, 100), pt(20, 105), pt(15, 104), pt(8, 100), pt(3, 100)], T);
    assert.deepEqual([many.state, many.cur], ['same', 100], 'mehr Einheiten sind nicht stärker');
  });
  test('mainGroup: das zuletzt benutzte Gerät, bei Gleichstand das mit mehr Einheiten', () => {
    const a = { name: 'A', points: [pt(9, 1), pt(3, 1)] };
    const b = { name: 'B', points: [pt(1, 1)] };
    const c = { name: 'C', points: [pt(1, 1), pt(1, 1)] };
    assert.equal(app.mainGroup([a, b]).name, 'B');
    assert.equal(app.mainGroup([a, b, c]).name, 'C');
    assert.equal(app.mainGroup([]), null);
  });
  test('plannedPerWeek: Pausentage zählen nicht, ein Tag an zwei Wochentagen zählt doppelt', () => {
    const items = [{ exerciseId: 'e' }];
    assert.equal(app.plannedPerWeek([{ name: 'Mo & Do – Push', items }, { name: 'Di – Pull', items }, { name: 'Pause', isRest: true, items: [] }, { name: 'Beine', items }]), 4);
    assert.equal(app.plannedPerWeek(null), 0);
  });
  test('goalVsBurn: Ziel und Verbrauch zählen dieselben Trainingstage, auch nach einer Trainingspause', () => {
    // Plan mit vier Trainingstagen (2.350 / 2.600), zuletzt kaum trainiert: Schnitt 2.590, nach Plan aber 2.681
    const own = { rest: 2350, train: 2600 };
    const w = app.goalVsBurn(own, app.trainShare(4, false, 1 / 28), { tdee: 2590, rest: 2550, train: 2780 });
    near(w.goal, (4 * 2600 + 3 * 2350) / 7, 1e-9);
    near(w.burn, (4 * 2780 + 3 * 2550) / 7, 1e-9);
    assert.equal(app.goalEffect(w.goal, w.burn).kgPerWeek, -0.2);
    // vier Wochen gar kein Training: Verbrauch am Trainingstag unbekannt, das Mehr-Essen gilt als Ausgleich
    const none = app.goalVsBurn(own, 4 / 7, { tdee: 2550, rest: 2550, train: null });
    near(none.goal - none.burn, -200, 1e-9);
    // ohne eigenes Ziel an Trainingstagen bleibt es beim Schnitt der letzten Wochen
    assert.equal(app.goalVsBurn({ rest: 2400 }, 4 / 7, { tdee: 2590, rest: 2550, train: 2780 }).burn, 2590);
    // Plan ohne feste Wochentage: Anteil der letzten 28 Tage (12 Trainings), auch wenn heute schon eines zählt
    for (const today of [0, 1]) {
      const free = app.goalVsBurn({ rest: 2050, train: 2350 }, app.trainShare(today, true, 12 / 28), { tdee: 2450, rest: 2320, train: 2620 });
      near(free.goal, (16 * 2050 + 12 * 2350) / 28, 1e-9);
      assert.equal(app.goalEffect(free.goal, free.burn).kgPerWeek, -0.2);
    }
    assert.equal(app.trainShare(3, true, 2 / 28), 3 / 7);            // teils feste Tage: mindestens die festen
    assert.equal(app.trainShare(0, false, 0), 0);
    assert.equal(app.goalEffect(2250, 2160).kgPerWeek, 0.1);         // Tempo 0,1 bleibt nach dem Runden sichtbar
  });
  test('goalEffect: was das Kalorienziel mit dem Gewicht macht', () => {
    assert.equal(app.goalEffect(2700, 2690).kgPerWeek, 0);           // praktisch gleich
    near(app.goalEffect(2140, 2690).kgPerWeek, -0.5, 1e-9);          // 550 kcal × 7 / 7.700
    near(app.goalEffect(3020, 2690).kgPerWeek, 0.3, 1e-9);
  });
});

describe('Plan (4.11)', () => {
  const names = () => JSON.parse(JSON.stringify(app.S.splits.map((x) => x.name)));
  const setup = () => {
    app.S.exercises = [{ id: 'bp', name: 'Bankdrücken', category: 'Brust', secondaryCategories: ['Trizeps'] }, { id: 'sq', name: 'Kniebeuge', category: 'Beine' }];
    app.S.machines = [{ id: 'm1', exerciseId: 'bp', name: 'Bank', unit: 'kg' }, { id: 'm2', exerciseId: 'sq', name: 'Rack', unit: 'kg' }];
    app.S.sessions = [];
    app.S.splits = [
      { id: 'day_mon_push', order: 1, name: 'Montag – Push', isRest: false, items: [{ exerciseId: 'bp', targetSets: 3 }] },
      { id: 'b', order: 2, name: 'Do & Fr – Beine', isRest: false, items: [{ exerciseId: 'sq', targetSets: 4 }] },
      { id: 'c', order: 3, name: 'Sonntag – Pause', isRest: true, items: [{ exerciseId: 'sq', targetSets: 9 }] }
    ];
    app.Idx.touch();
  };
  test('setSplitDays: Wochentag wechselt den Besitzer, Reihenfolge folgt der Woche, „ohne festen Tag“ hält auch beim Start-Plan', () => {
    setup();
    app.setSplitDays(app.S.splits[0], [5], 'Push');
    same(names(), ['Donnerstag – Beine', 'Freitag – Push', 'Sonntag – Pause']);
    same(JSON.parse(JSON.stringify(app.S.splits.map((x) => x.order))), [1, 2, 3]);
    const push = app.S.splits[1];
    app.setSplitDays(push, [], 'Push');
    assert.equal(push.name, 'Push');
    assert.equal(app.splitWeekdays(push).size, 0, 'die alte Kennung day_mon_push macht daraus nicht wieder Montag');
    assert.equal(app.splitWeekdays(app.normSplit(JSON.parse(JSON.stringify(push)))).size, 0, 'bleibt nach Speichern und Backup');
    app.setSplitDays(push, [2], 'Push');
    same([...app.splitWeekdays(push)], [2]);
    assert.equal('weekdays' in push, false);
  });
  test('plannedMuscleSets: Nebenmuskel halb, zwei Wochentage doppelt, Pausentage gar nicht', () => {
    setup();
    const n = app.plannedMuscleSets();
    assert.equal(n.Brust, 3); assert.equal(n.Trizeps, 1.5); assert.equal(n.Beine, 8);
  });
  test('suggestSets: so viele Arbeitssätze wie zuletzt, sonst wie im Plan üblich', () => {
    setup();
    app.S.splits[1].items.push({ exerciseId: 'bp', targetSets: 4 });
    assert.equal(app.suggestSets('sq'), 4);
    app.S.sessions = [app.normSession({ id: 's', date: '2026-12-01', entries: [{ exerciseId: 'sq', machineId: 'm2', sets: [{ type: 'warmup', weight: 40, reps: 8 }, { weight: 80, reps: 8 }, { weight: 80, reps: 7 }] }] })];
    assert.equal(app.suggestSets('sq'), 2);
  });
});

test('Menge in der Suche mittippen: Gramm, Stück, Portion, Zahl ohne Einheit', () => {
  const p = (q) => { const a = app.splitAmount(q); return a ? [a.text, a.grams || null, a.count || null, a.sure] : null; };
  same(p('skyr 250'), ['skyr', 250, null, false]);
  same(p('250 g Skyr Natur'), ['Skyr Natur', 250, null, true]);
  same(p('skyr 62,5g'), ['skyr', 62.5, null, true]);
  same(p('eintopf 1.250 g'), ['eintopf', 1250, null, true]);
  same(p('2x brötchen'), ['brötchen', null, 2, true]);
  same(p('brötchen x2'), ['brötchen', null, 2, true]);
  same(p('skyr 2 becher'), ['skyr becher', null, 2, false]);
  same(p('1,5 portionen chili'), ['chili', null, 1.5, true]);
  same(p('magerquark 0,5 kg'), ['magerquark', 500, null, true]);
  same(p('milch 1,5 l'), ['milch', 1500, null, true]);
  for (const q of ['skyr', '250', '250 g', '', null, '4000001234567', 'skyr 9000 g', 'riegel 0']) assert.equal(app.splitAmount(q), null, String(q));

  const skyr = { name: 'Skyr', portions: [{ id: 'a', label: 'Becher', grams: 450 }, { id: 'b', label: 'Löffel', grams: 30 }] };
  same(app.amountFor(skyr, app.splitAmount('skyr 250')), { grams: 250 });
  same(app.amountFor(skyr, app.splitAmount('2 löffel skyr')), { grams: 60, portion: { label: 'Löffel', count: 2 } });
  same(app.amountFor(skyr, app.splitAmount('2x skyr')), { grams: 900, portion: { label: 'Becher', count: 2 } });
  const oats = { name: 'Haferflocken', portions: [{ id: 'a', label: 'Portion', grams: 50 }, { id: 'b', label: 'EL', grams: 10 }] };
  for (const [q, f, g] of [
    ['haferflocken 3 el', oats, 30], ['12 el haferflocken', oats, 120], ['haferflocken 2 portionen', oats, 100],
    ['skyr 2 portionen', { name: 'Skyr', portions: [{ label: 'Becher', grams: 450 }, { label: 'Portion', grams: 150 }] }, 300],
    ['brötchen 2 stück', { name: 'Brötchen', portions: [{ label: 'Packung', grams: 500 }, { label: 'Stück', grams: 60 }] }, 120],
    ['skyr 2 becher', { name: 'Skyr', portions: [{ label: 'Portion', grams: 150 }, { label: 'Großer Becher', grams: 450 }] }, 900],
    ['brot 2 scheiben', { name: 'Brot', portions: [{ label: 'Laib', grams: 750 }, { label: 'Scheibe', grams: 50 }] }, 100],
    ['2 x 125 g milch', { name: 'Milch', portions: [] }, 250],
    ['milch 3,5 % 200', { name: 'Milch 3,5 %', portions: [] }, 200]
  ]) assert.equal(app.amountFor(f, app.splitAmount(q)).grams, g, q);
  assert.equal(app.amountFor({ name: 'Skyr', portions: [{ label: 'Becher', grams: 450 }, { label: 'Löffel', grams: 30 }] }, app.splitAmount('skyr 2 stück')), null, 'nicht raten');
  const mandeln = { name: 'Mandeln', portions: [{ label: 'Handvoll', grams: 25 }] };
  for (const q of ['mandeln 10 stück', '5 mandeln stück', 'mandeln 2 el', 'mandeln 10 el']) assert.equal(app.amountFor(mandeln, app.splitAmount(q)), null, q);
  assert.equal(app.amountFor(mandeln, app.splitAmount('2 handvoll mandeln')).grams, 50);
  assert.equal(app.amountFor({ name: 'Mandeln', portions: [{ label: 'Esslöffel', grams: 9 }] }, app.splitAmount('mandeln 2 el')).grams, 18);
  assert.equal(app.namesPortion({ label: 'Esslöffel' }, 'el'), true, 'die Suche erkennt den Löffel');
  assert.equal(app.namesPortion({ label: 'TL' }, 'teeloffel'), true);
  assert.equal(app.amountFor({ name: 'Eier Bio', portions: [{ label: 'Stück', grams: 60 }, { label: 'Packung', grams: 600 }] }, app.splitAmount('2 ei')).grams, 120);
  assert.equal(app.splitAmount('Quark 20 %'), null);
  assert.equal(app.amountFor({ portions: [] }, app.splitAmount('2x reis')), null);
  assert.equal(app.amountFor(skyr, app.splitAmount('20x skyr')), null);                 // über 5 kg
  same(app.amountFor({ quick: true, portions: [] }, app.splitAmount('pizza 2')), { grams: 200, portion: { label: 'Portion', count: 2 } });
  assert.equal(app.amountFor({ quick: true, portions: [] }, app.splitAmount('pizza 200 g')), null);
});

test('Ziel ausrechnen: Kalorien aus Verbrauch und Tempo, Makros passen dazu, Eigenes bleibt', () => {
  const base = { tdee: 2680, rest: 2560, train: 2800, kg: 81 };
  const keep = app.planGoals(base);
  assert.equal(keep.base.kcal, 2700);
  assert.equal(keep.train, null);
  assert.equal(keep.base.protein, 160);
  assert.equal(keep.base.fat, 75);
  const sum = (m) => m.carbs * 4 + m.protein * 4 + m.fat * 9 + m.fiber * 2;
  const cut = app.planGoals({ ...base, rate: -0.5, split: true, own: { protein: 170, fat: 70, fiber: 30 } });
  assert.equal(cut.base.kcal, 2000);                                   // 2560 − 0,5 × 7700 ÷ 7
  assert.equal(cut.train.kcal, 2250);
  for (const d of [cut.base, cut.train]) { assert.equal(d.protein, 170); assert.equal(d.fat, 70); near(sum(d), d.kcal, 11, 'Makros'); }
  assert.equal(app.planGoals({ ...base, rate: 0.2 }).base.kcal, 2900);
  assert.equal(app.planGoals({ ...base, rate: -0.75, bmr: 1900 }).low, true);
  assert.equal(app.planGoals({ ...base, rate: -0.25, bmr: 1900 }).low, false);
  const tiny = app.planGoals({ tdee: 1500, rest: 1500, kg: 55, rate: -0.75, own: { protein: 140, fat: 80, fiber: 20 } });
  assert.ok(tiny.base.carbs >= 0 && tiny.base.fat <= 40);
  const floor = app.planGoals({ tdee: 600, rest: 600, kg: 80, rate: -0.75 });
  assert.equal(floor.base.kcal, 1200); assert.equal(floor.low, true);
  // Untergrenze greift: Tempo und Datum gelten für die 1.200 kcal, die dastehen (1.730 − 1.200 = 530 kcal am Tag)
  const small = app.planGoals({ tdee: 1730, rest: 1730, kg: 61.8, rate: -0.75 });
  assert.deepEqual([small.base.kcal, small.floored], [1200, true]);
  near(small.pace, (-530 * 7) / 7700, 1e-9);
  const both = app.planGoals({ tdee: 1700, rest: 1600, train: 1800, kg: 60, rate: -0.5, split: true });          // Ruhetag 1.200 statt 1.050, Trainingstag 1.250
  near(both.pace, ((1225 - 1700) * 7) / 7700, 1e-9);
  assert.deepEqual([cut.floored, cut.pace], [false, -0.5]);
  assert.equal(floor.pace, 0);
  const lowCarb = app.planGoals({ tdee: 1900, rest: 1900, kg: 82, rate: -0.75, heightCm: 165 });              // vorher 165 g Eiweiß und 0 g Kohlenhydrate
  assert.deepEqual([lowCarb.base.kcal, lowCarb.base.protein, lowCarb.base.fat, lowCarb.base.carbs, lowCarb.over], [1200, 130, 55, 30, 0]);
  const heavy = app.planGoals({ tdee: 3600, rest: 3600, kg: 180, rate: -0.5, heightCm: 180 });                  // BMI 30 bei 180 cm sind 97,2 kg
  assert.deepEqual([heavy.base.protein, heavy.base.fat], [195, 85]);
  assert.equal(app.planGoals({ ...base, heightCm: 180 }).base.protein, 160);
  const above = app.planGoals({ tdee: 1500, rest: 1500, kg: 80, rate: -0.5, own: { protein: 250, fat: 55, fiber: 30 } });
  assert.deepEqual([above.base.kcal, above.base.carbs, above.over], [1200, 0, 355], 'viel eigenes Eiweiß: Makros über dem Ziel');
  assert.equal(cut.over, 0);
  const own = app.planGoals({ ...base, split: true, own: { protein: 160, fat: 70, fiber: 30, trainOn: true, train: { protein: 200, fat: null } } });
  assert.equal(own.base.protein, 160); assert.equal(own.train.protein, 200); assert.equal(own.train.fat, 70);
});

test('Tippfehler gleich bei der ersten Wiegung verfälscht den Trend nicht', () => {
  for (const step of [1, 3]) {
    const list = Array.from({ length: Math.floor(28 / step) + 1 }, (_, i) => ({ id: `t${i}`, date: app.addDays(TODAY, -28 + i * step), kg: 81 + (i % 2 ? 0.2 : -0.2) }));
    list[0].kg = 118;
    const t = app.weightTrend(app.normWeightList(list), TODAY);
    near(t.ratePerWeek, 0, 0.12, `Tempo bei Abstand ${step}`);
    near(t.trendKg, 81, 0.2, 'Gewicht');
  }
});
