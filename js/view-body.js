/* Ansicht Körper: Gewicht mit Trend und Ziel, Tagesverbrauch, Maße. */

import { DAY_MS, MONTHS } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, parseIso, isoTs, addDays, mondayOf, fmtDate, isLongAgo, relativeDay, fmtNum, parseNum, plural, haptic, patch
} from './utils.js';
import { renderLineChart } from './charts.js';
import { S } from './state.js';
import { toast, Sheets, switchTab, renderView, segmented, emptyState, enterSub, leaveSub, roundBtn } from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { sumEntries, isTrainingDay } from './nutrition-logic.js';
import { splitWeekdays } from './workout-math.js';
import {
  BODY_SINGLE, BODY_PAIRS, kgList, checkinDeltas, latestBodyValues, weightStats, weightTrend, trendNeeds, trendCurve,
  fmtKg, fmtForecastSpan, forecastHint, bodyFigureModel, sidesFilled, measuredTwice, estimateTdee, WG
} from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import './goal-plan.js';
import { signed } from './stats-parts.js';
import { bandMarkup } from './glut.js';
import {
  fmtSignedKg, fmtDelta, deltaKind, weightGoalView, openWeightGoals, openCheckinSheet, touchedText, figureSvg
} from './view-body-sheets.js';

const RANGES = { '8W': ['8 Wochen', 56], '6M': ['6 Monate', 182], ALL: ['Alles', null] };

function kcalByDate() {
  const m = new Map();
  for (const [date, list] of Nutri.byDate()) if (list.length) m.set(date, sumEntries(list).kcal);
  return m;
}
export const tdeeNow = () => estimateTdee(Nutri.weights, kcalByDate(), todayIso(), S.sessions, Nutri.profile);
const when = (iso) => (relativeDay(iso) ? relativeDay(iso).toLowerCase() : `am ${fmtDate(iso, isLongAgo(iso) ? 'numeric' : 'dayMonth')}`);

/** So viel fehlt noch bis zum Zielgewicht. */
const goalRest = (s) => { const t = s.steps.find((x) => x.kind === 'target'); return t ? t.restKg : 0; };

/* ---------- Seite ------------------------------------------------------------------------------- */
Views.body = {
  header() {
    if (S.ui.body.page === 'checkins') {
      return { title: 'Check-ins', back: { act: 'sub-back', label: 'Zurück' }, subtitle: plural(Nutri.weights.length, 'Eintrag', 'Einträge') };
    }
    if (!Nutri.loaded) return { title: 'Körper' };
    const s = kgList(Nutri.weights).length ? weightGoalView(todayIso()).status : null;
    return {
      title: 'Körper',
      subtitle: !s || !s.hasTarget ? '' : s.reached ? 'Ziel erreicht' : goalRest(s) > 0 ? `noch ${fmtKg(goalRest(s))} bis zum Ziel` : '',
      lead: Nutri.weights.length ? roundBtn('history', 'Alle Check-ins', 'body-list') : '',
      actions: roundBtn('info', 'So wird gerechnet', 'body-info')
    };
  },
  render() {
    patch($('#view-body'), !Nutri.loaded
      ? html`<div class="box">${emptyState({ title: 'Körperdaten nicht erreichbar', text: 'Bitte die App neu starten.' })}</div>`
      : S.ui.body.page === 'checkins' ? checkinsMarkup() : bodyMarkup());
    drawWeightChart();
  },
  leave() { S.ui.body.page = null; S.ui.body.limit = 40; leaveSub(); }
};

function bodyMarkup() {
  const today = todayIso();
  const list = Nutri.weights;
  const hasKg = kgList(list).length > 0;
  const values = latestBodyValues(list);
  const hasM = Object.keys(values).some((k) => k !== 'kg');
  return html`
    ${hasKg ? weightBox(today) : emptyWeight()}
    <div class="acts">
      <button type="button" class="btn btn--primary" data-act="body-checkin">${icon('plus')}Gewicht</button>
      <button type="button" class="btn btn--tonal" data-act="body-measure">${icon('ruler')}Maße</button>
    </div>
    ${hasKg ? goalBox(weightGoalView(today)) : ''}
    ${energyBox()}
    ${hasM ? measuresBox(values) : ''}`;
}

/* ---------- Gewicht ------------------------------------------------------------------------------ */
/** Noch nie gewogen: die Linie, die hier entstehen wird, noch ohne Licht. */
const emptyWeight = () => html`
  <section class="box lit bw bw--none" aria-label="Gewicht">
    <svg class="bw-ghost" viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34C60 30 90 62 150 66S240 92 290 100S360 112 400 114"/></svg>
    <h2 class="empty-title">Noch kein Gewicht</h2>
    <p class="box-text">Fünfmal in zehn Tagen wiegen, dann siehst du deinen Trend.</p>
  </section>`;

const fix1 = (v) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Der Trend groß in der Mitte, links die letzte Wiegung, rechts die Änderung je Woche. Darunter die Linie. */
function weightBox(today) {
  const st = weightStats(Nutri.weights, today);
  const tr = weightTrend(Nutri.weights, today);
  const last = latestBodyValues(Nutri.weights).kg;
  const rate = tr.ok ? tr.ratePerWeek : null;
  const mean = tr.ok ? tr.trendKg : st.avg7;                    // mit Trend derselbe Wert wie am Ende der Linie im Diagramm
  const day = relativeDay(last.date) || fmtDate(last.date, isLongAgo(last.date) ? 'numeric' : 'dayMonth');
  return html`
    <section class="box lit bw" aria-label="Gewicht">
      <div class="nums tri">
        <p><small>${day}</small> <b>${fmtNum(last.value, 2)}</b><span class="sr-only"> kg${last.delta === null ? ', erster Wert' : `, ${fmtSignedKg(last.delta)}`}</span></p>
        <p class="tri-big"><small>${tr.ok ? 'Trend' : 'Schnitt 7 Tage'}</small> <b>${mean !== null ? html`${fix1(mean)}<s>\u00a0kg</s>` : '–'}</b></p>
        <p class="${cls(rate !== null && 'is-acc')}"><small>Woche</small> <b>${rate !== null ? fmtSignedKg(rate).replace(/\s*kg$/, '') : '–'}</b></p>
      </div>
      ${rate === null ? html`<p class="ctr">Trend ${trendNeeds(tr)}</p>` : ''}
      <div class="bw-chart" id="weight-stage" data-morph-skip>
        <div class="chart" id="weight-chart"></div>
      </div>
      ${segmented({ act: 'body-range', value: S.ui.body.range, label: 'Zeitraum', options: Object.entries(RANGES).map(([value, [label]]) => ({ value, label })) })}
    </section>`;
}

/** Der Weg zum Ziel: Start, nächstes Ziel, Ziel, darunter die Strecke und wie lange es noch dauert. Ein Tipp öffnet Ziele und Prognose. */
function goalBox(v) {
  const s = v.status;
  if (!s.hasTarget) return html`<div class="box"><button type="button" class="row" data-act="weight-goals"><span class="row-icon">${icon('target')}</span><span class="row-text"><span class="row-title">Zielgewicht festlegen</span></span><span class="row-end">${icon('chevron-right')}</span></button></div>`;
  const n = s.next;
  const span = n ? (v.nextFc.status === 'ok' ? fmtForecastSpan(v.nextFc.days, n.restKg) : forecastHint(v.nextFc, v.trend).short) : '';
  const step = n && n.kind !== 'target';
  const rest = s.reached ? 'Neues Ziel festlegen' : [n.restKg ? `noch ${fix1(n.restKg)} kg` : '', span.replace(', noch unsicher', '')].filter(Boolean).join(' · ');
  return html`
    <button type="button" class="${cls('box goal-row', s.reached && 'is-reached')}" data-act="weight-goals">
      <span class="nums">
        ${s.startKg !== null ? html`<span><small>Start</small> <b>${fix1(s.startKg)}</b></span>` : ''}
        ${step ? html`<span class="is-acc"><small>Nächstes Ziel</small> <b>${fix1(n.kg)}<s> kg</s></b></span>` : ''}
        <span class="${cls(!step && 'is-acc')}"><small>${s.reached ? 'Ziel erreicht' : 'Ziel'}</small> <b>${fix1(s.targetKg)}${step ? '' : html`<s> kg</s>`}</b></span>
      </span>
      ${s.startKg !== null && s.totalKg > 0 ? bandMarkup(s.reached ? 1 : s.progress || 0) : ''}
      ${rest ? html`<span class="ctr">${rest}</span>` : ''}
      ${n && n.touchedAt ? html`<span class="ctr">${touchedText(n)}</span>` : ''}
    </button>`;
}

function drawWeightChart() {
  const host = $('#weight-chart');
  if (!host) return;
  const today = todayIso();
  const all = kgList(Nutri.weights).filter((w) => w.date <= today);
  if (!all.length) return;
  const days = (RANGES[S.ui.body.range] || RANGES['8W'])[1];
  const from = days ? addDays(today, -days) : all[0].date;
  const pts = all.filter((w) => w.date >= from);
  // Ohne Trend („Trend ab 5 Werten“) nur die Messpunkte, dafür größer
  const hasTrend = weightTrend(Nutri.weights, today).ok;
  const trend = hasTrend ? trendCurve(Nutri.weights, today).filter((p) => p.date >= from) : [];
  host.classList.toggle('is-dots', !hasTrend);
  const goal = weightGoalView(today).status;
  // Beginnen die Wiegungen kurz nach dem Zeitraum, fängt die Linie trotzdem am Rand an
  const start = pts.length && isoTs(pts[0].date) - isoTs(from) < 14 * DAY_MS ? pts[0].date : from;
  renderLineChart(host, {
    height: 184, endLabel: false,
    series: [
      { id: 'kg', name: 'gewogen', kind: 'dots', points: pts.map((p) => ({ t: isoTs(p.date), y: p.kg, date: p.date })) },
      { id: 'trend', name: 'Trend', points: trend.map((p) => ({ t: isoTs(p.date), y: p.kg, date: p.date, trend: true })) }
    ],
    goal: goal.hasTarget ? { y: goal.targetKg, label: `Ziel ${fmtNum(goal.targetKg, 1)}` } : null,
    xMin: isoTs(start), xMax: Math.max(isoTs(today), isoTs(start) + 7 * DAY_MS),
    label: 'Gewicht', minSpan: 2, formatValue: (v, p) => (!p.trend && Math.abs(Math.round(v * 10) / 10 - v) > 1e-6 ? fmtKg(v, 2) : `${fix1(v)} kg`), formatTick: (v) => fmtNum(v, 2),
    emptyText: 'In diesem Zeitraum nicht gewogen.'
  });
}
Actions['body-range'] = (el) => { S.ui.body.range = el.dataset.v; haptic(); renderView('body'); };

/* ---------- Tagesverbrauch -------------------------------------------------------------------------- */
/**
 * Anteil der Trainingstage an der Woche, mit dem Ziel UND Verbrauch rechnen.
 * fixed: geplante Trainingstage der nächsten sieben Tage, free: im Plan steht ein Training ohne festen Tag,
 * recent: Trainings je Tag in den letzten Wochen. Ohne feste Tage weiß nur der Rückblick, wie oft trainiert wird.
 */
export const trainShare = (fixed, free, recent) => Math.min(1, free || !fixed ? Math.max(fixed / 7, recent || 0) : fixed / 7);
export function weekShare(t) {
  const today = todayIso();
  const real = S.splits.filter((s) => !s.isRest && s.items && s.items.length);
  const fixed = Array.from({ length: 7 }, (_, i) => isTrainingDay(addDays(today, i))).filter(Boolean).length;
  const free = real.some((s) => !splitWeekdays(s).size);
  const share = trainShare(fixed, free, t.share);
  return { share, planned: fixed > 0 && share <= fixed / 7 };              // planned: Es zählen die geplanten Tage, nicht der Rückblick
}
/**
 * Kalorienziel und Verbrauch im Schnitt der Woche. Mit eigenem Ziel an Trainingstagen (train) gilt für beide derselbe Anteil,
 * sonst passt der Verbrauch der letzten Wochen nach einer Pause nicht zum Ziel. t: Schätzung mit tdee, rest, train.
 */
export function goalVsBurn({ rest, train = null }, share, t) {
  if (train === null) return { goal: rest, burn: t.tdee };
  const more = t.train !== null ? t.train - t.rest : Math.max(0, train - rest);      // lange kein Training: Mehr-Essen deckt das Training
  return { goal: rest + share * (train - rest), burn: t.rest + share * more };
}
/** Das heute gültige Ziel, eine Änderung gilt so sofort ganz. null ohne Ziel. */
function weekGoal(t) {
  const g = Nutri.goalRecord(todayIso());
  if (!g || !(g.kcal > 0)) return null;
  const w = weekShare(t);
  const split = Boolean(g.trainOn && w.share > 0);
  return { ...goalVsBurn({ rest: g.kcal, train: split ? (g.train.kcal || g.kcal) : null }, w.share, t), how: !split ? 'Damit' : w.planned ? 'Trainierst du nach Plan,' : 'Trainierst du wie zuletzt,' };
}
/** Was das eigene Kalorienziel auf Dauer mit dem Gewicht macht. Unter 80 kcal ist es Halten (0,1 kg pro Woche sind 110, gerundet wird auf 50). */
export function goalEffect(goalKcal, tdee) {
  const diff = goalKcal - tdee;
  if (Math.abs(diff) < 80) return { diff, kgPerWeek: 0 };
  return { diff, kgPerWeek: Math.round((diff * 7 / 7700) * 10) / 10 };
}
function basisText(t) {
  return [
    t.source === 'prior' ? 'Startwert aus Größe und Gewicht' : `Aus ${plural(t.confidence.days, 'Tag', 'Tagen')} Essen und Wiegen`,
    t.sessions ? plural(t.sessions, 'Training', 'Trainings') : '',
    t.floored ? 'Untergrenze aus Körperdaten, vermutlich fehlen Einträge' : ''
  ].filter(Boolean).join(', ');
}

function energyBox() {
  const t = tdeeNow();
  const w = t.ok ? weekGoal(t) : null;
  const eff = w ? goalEffect(w.goal, w.burn) : null;
  return html`
    <section class="box bsec" aria-label="Tagesverbrauch">
      <h2 class="box-title">Tagesverbrauch${t.ok ? ' in kcal' : ''}</h2>
      ${t.ok ? html`
        <div class="nums">
          <p><small>Ruhetag</small> <b>${fmtNum(t.rest, 0)}</b></p>
          <p class="is-acc"><small>Schnitt</small> <b>${fmtNum(t.tdee, 0)}</b></p>
          ${t.train !== null ? html`<p><small>Training</small> <b>${fmtNum(t.train, 0)}</b></p>` : ''}
        </div>
        ${eff ? html`<p class="ctr">Dein Kalorienziel: ${eff.kgPerWeek === 0 ? 'Gewicht halten' : `${signed(eff.kgPerWeek, 1)} kg pro Woche`}</p>` : ''}`
      : html`<p class="ctr">${t.reason}</p>`}
      <button type="button" class="btn btn--tonal btn--block" data-act="goal-plan">${icon('target')}Ziel ausrechnen</button>
    </section>`;
}

/** Spanne in Fünfzigern, etwa 1,5 Standardabweichungen: „2.550 und 2.850“. */
export function tdeeSpan(t) {
  const step = (v) => fmtNum(Math.round(v / 50) * 50, 0);
  const d = Math.max(100, 1.5 * t.sd);
  return `${step(t.tdee - d)} und ${step(t.tdee + d)}`;
}
Actions['body-info'] = () => {
  const body = () => {
    const t = tdeeNow();
    const a = t.ok ? t.anchor : null;
    const p = Nutri.profile;
    const w = t.ok ? weekGoal(t) : null;
    const eff = w ? goalEffect(w.goal, w.burn) : null;
    return html`
      <div class="bw-two">
        <div class="field"><label class="field-label" for="bp-h">Größe</label><div class="input-unit"><input class="input" id="bp-h" type="text" inputmode="numeric" autocomplete="off" data-select-on-focus data-change="body-height" value="${p.heightCm !== null ? String(p.heightCm) : ''}"><span>cm</span></div></div>
        <div class="field"><label class="field-label" for="bp-s">Geschlecht</label><div class="select-wrap"><select class="input" id="bp-s" data-change="body-sex">
          <option value="" ${p.sex ? '' : raw('selected')}>–</option><option value="m" ${p.sex === 'm' ? raw('selected') : ''}>männlich</option><option value="w" ${p.sex === 'w' ? raw('selected') : ''}>weiblich</option>
        </select>${icon('chevron-down', 'select-chevron')}</div></div>
      </div>
      <div class="explain">
        ${t.ok ? html`<p><b>Jetzt</b> ${basisText(t)}.${a ? ` Dein Grundumsatz liegt bei etwa ${fmtNum(Math.round(a.bmr / 10) * 10, 0)} kcal (${a.method === 'katch' ? `aus fettfreier Masse bei etwa ${fmtNum(a.bodyFat, 0)} % Körperfett` : 'aus Größe, Gewicht und Geschlecht'}).` : ''}${t.balance !== null ? ` Zuletzt hast du im Schnitt ${fmtNum(Math.round(Math.abs(t.balance) / 10) * 10, 0)} kcal am Tag ${t.balance < 0 ? 'weniger' : 'mehr'} gegessen als verbraucht.` : ''}</p>` : ''}
        <p><b>Idee</b> Isst du mehr, als du verbrauchst, steigt das Gewicht, sonst sinkt es. Aus deinen Einträgen und dem Gewichtstrend ergibt sich der Verbrauch, mit rund 7.700 kcal je Kilo.</p>
        ${t.ok ? html`<p><b>Genauigkeit</b> Wahrscheinlich liegt der Wert zwischen ${tdeeSpan(t)} kcal, wenn du alles einträgst. ${t.source === 'prior' ? 'Mit mehr Einträgen wird er genauer.' : 'Was du vergisst, senkt den geschätzten Verbrauch.'}</p>` : ''}
        <p><b>Schwankungen</b> Wasser und verschiedene Wiegezeiten werden gedämpft. Tage unter 800 kcal zählen nicht mit.</p>
        ${eff && w.goal ? html`<p><b>Dein Ziel</b> Im Schnitt ${fmtNum(w.goal, 0)} kcal am Tag. ${w.how} ${eff.kgPerWeek === 0 ? 'hältst du dein Gewicht etwa' : `${eff.kgPerWeek < 0 ? 'verlierst' : 'gewinnst'} du etwa ${fmtNum(Math.abs(eff.kgPerWeek), 1)} kg pro Woche`}. Die App ändert es nie von selbst.</p>` : ''}
        ${a && a.bodyFat !== null ? html`<p><b>Körperfett</b> Aus dem Maßband geschätzt, auf 3 bis 4 Punkte genau.</p>` : ''}
      </div>`;
  };
  Sheets.open({ title: 'So wird gerechnet', body: body(), onMount(el, h) { el.addEventListener('change', () => setTimeout(() => { if (!h.closed) h.setBody(body()); }, 0)); } });
};
Changes['body-height'] = (el) => {
  const v = parseNum(el.value);
  if (v !== null && (v < 120 || v > 230)) {
    toast('Größe bitte zwischen 120 und 230 cm eintragen.', { type: 'warn' });
    el.value = Nutri.profile.heightCm !== null ? String(Nutri.profile.heightCm) : '';
    return;
  }
  Nutri.setProfile({ heightCm: v });
  renderView();
};
Changes['body-sex'] = (el) => { Nutri.setProfile({ sex: el.value || null }); renderView(); };

/* ---------- Maße -------------------------------------------------------------------------------------- */
/** Veränderung in die gewünschte Richtung (Muskelmaße mehr, Bauch und Hüfte weniger), ab einem halben Zentimeter. */
const goodChange = (key, part) => Boolean(part) && part.measured && part.delta !== null && Math.abs(part.delta) >= 0.5 && (deltaKind(key) === 'muscle') === (part.delta > 0);

/** Eine Zeile je Körperteil: entspannter Wert, links/rechts getrennt, Veränderung seit dem ersten Mal. */
function measureLines(values) {
  const rows = [];
  for (const [k, label] of BODY_SINGLE) if (values[k]) rows.push({ base: k, label, vals: [['', values[k], k]] });
  for (const [base, label] of BODY_PAIRS) {
    const suf = mostlyTensed(base) ? 't' : 'r';
    const get = (side) => (values[`${base}${side}_${suf}`] ? [side, values[`${base}${side}_${suf}`], `${base}${side}_${suf}`] : null);
    const one = get('');
    // Wurde danach nur eine Seite einzeln gemessen, gilt für die andere der jüngere gemeinsame Wert
    const fresh = (side) => { const v = get(side); return one && (!v || one[1].date > v[1].date) ? [side, one[1], one[2]] : v; };
    const both = get('L') || get('R') ? [fresh('L'), fresh('R')].filter(Boolean) : [];
    const newest = (l) => l.reduce((m, x) => (x[1].date > m ? x[1].date : m), '');
    const vals = both.length && (!one || newest([get('L'), get('R')].filter(Boolean)) >= one[1].date) ? both : one ? [one] : both;
    if (vals.length) rows.push({ base, label, vals });
  }
  return rows;
}
const partKeys = (base) => (BODY_SINGLE.some(([k]) => k === base) ? [base] : ['', 'L', 'R'].flatMap((sd) => [`${base}${sd}_r`, `${base}${sd}_t`]));
/** Verlauf eines Körperteils, entspannt oder angespannt: Mittel der gemessenen Seiten je Check-in. */
function partSeries(base, tensed = false) {
  const keys = partKeys(base).filter((k) => k.endsWith('_t') === tensed);
  return sidesFilled(Nutri.weights).map((c) => {
    const v = c.m ? keys.filter((k) => c.m[k] !== undefined).map((k) => c.m[k]) : [];
    return v.length ? { t: isoTs(c.date), date: c.date, y: v.reduce((a, b) => a + b, 0) / v.length } : null;
  }).filter(Boolean);
}
/** Angespannt zeigen, wenn sich entspannt nichts vergleichen lässt oder zuletzt nur noch angespannt gemessen wurde. */
const mostlyTensed = (base) => {
  const [calm, flex] = [partSeries(base), partSeries(base, true)];
  return calm.length < 2 ? flex.length > calm.length : flex.length > 1 && flex[flex.length - 2].date > calm[calm.length - 1].date;
};
/** Auf 0,1 cm gerundet, in beide Richtungen gleich. */
const roundCm = (v) => Math.sign(v) * Math.round(Math.abs(v) * 10 + 1e-6) / 10;
/** Änderung seit der ersten Messung (null, solange nichts zweimal gemessen wurde). */
function partChange(base, tensed) {
  const pts = partSeries(base, tensed);
  return pts.length > 1 && measuredTwice(Nutri.weights, base, tensed ? 't' : 'r') ? roundCm(pts[pts.length - 1].y - pts[0].y) : null;
}
function measuresBox(values) {
  const t = tdeeNow();
  const a = t.anchor;
  const sum = (part) => (part && part.delta !== null ? html`<i class="${cls('md', goodChange(part.k, part) && 'is-good')}">${fmtDelta(part.delta, '').trim()}</i>` : '');
  // Angespannt steht dabei, verglichen wird angespannt mit angespannt
  const tensed = (r) => r.vals[0][2].endsWith('_t');
  const lines = measureLines(values).map((r) => {
    const part = { k: r.base, measured: true, delta: partChange(r.base, tensed(r)) };
    return { ...r, tensed: tensed(r), sum: sum(part), good: goodChange(r.base, part) };
  });
  // Die Figur leuchtet genau dort, wo die Liste eine gute Änderung zeigt
  const model = bodyFigureModel(Nutri.weights, Nutri.profile, lines.filter((r) => r.tensed).map((r) => r.base));
  const sideOf = (r) => (r.vals.length === 1 ? { L: ' links', R: ' rechts' }[r.vals[0][0]] || '' : '');
  const allTensed = lines.every((r) => r.tensed);
  const first = !lines.some((r) => r.sum);                                    // erste Messung: noch nichts zu vergleichen
  return html`
    <section class="box bsec" aria-labelledby="m-title">
      <h2 class="box-title" id="m-title">${['Maße in cm', allTensed ? 'angespannt' : '', first ? '' : 'seit Beginn'].filter(Boolean).join(' · ')}</h2>
      <div class="measure">
        ${figureSvg(model, { better: new Set(lines.filter((r) => r.good).map((r) => r.base)), shown: new Set(lines.map((r) => r.base)) })}
        <div class="${cls('measure-list', first && 'measure-list--first')}">${lines.map((r) => html`
          <button type="button" class="${cls('mline', r.vals.length === 2 && 'mline--pair')}" data-act="body-part" data-k="${r.base}" data-key="ml-${r.base}">
            <span>${r.label}${sideOf(r)}${r.tensed && !allTensed ? html`<small class="mline-t">angespannt</small>` : ''}</span>
            <b>${r.vals.length === 2 ? html`<small>L</small> ${fmtNum(r.vals[0][1].value, 1)} <small>R</small> ${fmtNum(r.vals[1][1].value, 1)}` : fmtNum(r.vals[0][1].value, 1)}</b>
            ${r.sum}
          </button>`)}</div>
      </div>
      ${a && a.bodyFat !== null ? html`<div class="nums"><p><small>Körperfett etwa</small> <b>${fmtNum(a.bodyFat, 0)}<s> %</s></b></p>${a.lbm ? html`<p><small>Ohne Fett etwa</small> <b>${fmtNum(a.lbm, 0)}<s> kg</s></b></p>` : ''}</div>` : ''}
    </section>`;
}

/** Alle Messungen eines Körperteils: eine Zeile je Tag, Spalten nur für das, was gemessen wurde. */
function measureTable(keys, list) {
  const used = (tensed) => keys.filter(([k]) => k.endsWith('_t') === tensed && list.some((c) => c.m[k] !== undefined));
  const groups = [['entspannt', used(false)], ['angespannt', used(true)]].filter(([, l]) => l.length);
  const cols = groups.flatMap(([, l]) => l);
  const side = (k) => ({ L: 'links', R: 'rechts' })[k.slice(0, -2).slice(-1)] || (cols.length > groups.length ? 'beide' : 'cm');
  return html`<table class="vals mtable">
    <thead>${groups.length > 1 || groups[0][0] === 'angespannt' ? html`<tr><td></td>${groups.map(([name, l]) => html`<th scope="colgroup" colspan="${l.length}">${name}</th>`)}</tr>` : ''}
      <tr><th scope="col"><span class="sr-only">Datum</span></th>${cols.map(([k]) => html`<th scope="col">${side(k)}</th>`)}</tr></thead>
    <tbody>${list.slice().reverse().map((c) => html`<tr><th scope="row">${fmtDate(c.date, 'short')}</th>${cols.map(([k]) => html`<td>${c.m[k] === undefined ? '–' : fmtNum(c.m[k], 1)}</td>`)}</tr>`)}</tbody>
  </table>`;
}

/** Verlauf eines Maßes: Diagramm und alle Werte. */
Actions['body-part'] = (el) => {
  const base = el.dataset.k;
  const single = BODY_SINGLE.find(([k]) => k === base);
  const pair = BODY_PAIRS.find(([k]) => k === base);
  const keys = single ? [[base, '']] : ['', 'L', 'R'].flatMap((sd) => [[`${base}${sd}_r`, ['', 'links', 'rechts'][['', 'L', 'R'].indexOf(sd)]], [`${base}${sd}_t`, `${['', 'links ', 'rechts '][['', 'L', 'R'].indexOf(sd)]}angespannt`]]);
  const list = Nutri.weights.filter((c) => c.m && keys.some(([k]) => c.m[k] !== undefined));
  const tensed = mostlyTensed(base);
  const pts = partSeries(base, tensed);
  const suf = tensed ? 't' : 'r';
  const has = (sd) => list.some((c) => c.m[`${base}${sd}_${suf}`] !== undefined);
  const which = !pair || !(has('L') || has('R')) ? '' : has('') || (has('L') && has('R')) ? 'Mittel aus links und rechts, ' : has('L') ? 'nur links, ' : 'nur rechts, ';
  const delta = partChange(base, tensed);
  Sheets.open({
    title: (single || pair)[1],
    subtitle: delta === null ? (pts.length > 1 ? 'Je Seite ein Messwert' : 'Ein Messwert') : `${tensed ? 'angespannt, ' : ''}${which}${fmtDelta(delta, 'cm')} seit ${fmtDate(pts[0].date, 'dayMonth')}`.replace(/^[a-z]/, (x) => x.toUpperCase()),
    body: html`
      <p class="part-now"><b>${fmtNum(roundCm(pts[pts.length - 1].y), 1)}</b><s> cm</s></p>
      ${delta !== null ? html`<div class="chart" data-part-chart></div>` : ''}
      ${measureTable(keys, list)}`,
    onMount(box) {
      const host = box.querySelector('[data-part-chart]');
      if (host) {
        renderLineChart(host, {
          height: 170, endLabel: false, series: [{ id: base, points: pts }], xMin: pts[0].t, xMax: Math.max(isoTs(todayIso()), pts[0].t + 7 * DAY_MS), label: (single || pair)[1], minSpan: 2,
          formatValue: (v) => `${fmtNum(v, 1)} cm`, formatTick: (v) => fmtNum(v, 2)
        });
      }
    }
  });
};

/* ---------- Alle Check-ins ------------------------------------------------------------------------------ */
function checkinsMarkup() {
  const list = Nutri.weights;
  if (!list.length) return emptyState({ iconName: 'body', title: 'Noch kein Check-in', text: 'Hier stehen später alle deine Gewichte und Maße.' });
  const newest = list.slice().reverse();
  const shown = newest.slice(0, S.ui.body.limit);
  const months = [];
  for (const c of shown) {
    const key = c.date.slice(0, 7);
    if (!months.length || months[months.length - 1].key !== key) months.push({ key, items: [] });
    months[months.length - 1].items.push(c);
  }
  const wd = (iso) => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][parseIso(iso).getDay()];
  return html`
    ${months.map((m) => html`
      <section class="box cmonth" data-key="cm-${m.key}">
        <h2>${MONTHS[Number(m.key.slice(5)) - 1]} <span>${m.key.slice(0, 4)}</span></h2>
        ${m.items.map((c) => {
          const d = checkinDeltas(list, c);
          const n = c.m ? Object.keys(c.m).length : 0;
          const sub = [relativeDay(c.date), n && c.kg !== undefined ? plural(n, 'Maß', 'Maße') : '', c.note || ''].filter(Boolean).join(' · ');
          return html`
            <button type="button" class="crow" data-act="body-edit" data-id="${c.id}" data-key="${c.id}" aria-label="${fmtDate(c.date, 'medium')}: ${[c.kg !== undefined ? fmtKg(c.kg, 2) : plural(n, 'Maß', 'Maße'), sub].filter(Boolean).join(', ')}. Ändern">
              <span class="crow-day"><b>${parseIso(c.date).getDate()}</b> ${wd(c.date)}</span>
              <span class="crow-main"><b>${c.kg !== undefined ? html`${fmtNum(c.kg, 2)}<small> kg</small>` : plural(n, 'Maß', 'Maße')}</b>${sub ? html`<span>${sub}</span>` : ''}</span>
              <span class="crow-end">${c.kg !== undefined && d.kg !== null && d.kg !== undefined ? fmtDelta(d.kg, '').trim() : ''}</span>
            </button>`;
        })}
      </section>`)}
    ${newest.length > shown.length ? html`<button type="button" class="btn btn--soft btn--block" data-act="body-more">${plural(newest.length - shown.length, 'älteren Check-in', 'ältere Check-ins')} zeigen</button>` : ''}`;
}
Actions['body-list'] = () => {
  const y = window.scrollY;
  S.ui.body.page = 'checkins';
  enterSub(() => { S.ui.body.page = null; renderView('body'); window.scrollTo(0, y); });
  haptic();
  renderView('body');
  window.scrollTo(0, 0);
};
Actions['body-more'] = () => { S.ui.body.limit += 40; renderView('body'); };
Actions['body-edit'] = (el) => {
  const c = Nutri.weights.find((x) => x.id === el.dataset.id);
  if (c) openCheckinSheet({ checkin: c });
};
Actions['body-checkin'] = () => openCheckinSheet();
Actions['body-measure'] = () => openCheckinSheet({ measures: true });
Actions['weight-goals'] = () => openWeightGoals();
Actions['goto-body'] = () => { haptic(); switchTab('body'); };

/** Kurzfassung in Ernährung › Verlauf: Gewicht und Verbrauch, Tipp führt zum Körper-Reiter. */
export function bodyTeaserMarkup() {
  const st = weightStats(Nutri.weights, todayIso());
  const tr = weightTrend(Nutri.weights, todayIso());
  const t = tdeeNow();
  return html`
    <button type="button" class="box bteaser" data-act="goto-body">
      ${st ? html`<span class="bteaser-col"><small>Gewicht</small><b>${fmtKg(st.latest.kg)}</b><small>${tr.ok ? `${fmtSignedKg(tr.ratePerWeek)} pro Woche` : when(st.latest.date)}</small></span>`
        : html`<span class="bteaser-col"><b>Gewicht eintragen</b><small>Dann schätzt die App deinen Tagesverbrauch</small></span>`}
      ${t.ok ? html`<span class="bteaser-col"><small>Tagesverbrauch</small><b>≈ ${fmtNum(t.tdee, 0)} kcal</b><small>${t.train !== null ? `Trainingstag ${fmtNum(t.train, 0)}` : 'ohne Training'}</small></span>`
        : st ? html`<span class="bteaser-col"><small>Tagesverbrauch</small><small>${t.reason}</small></span>` : ''}
      ${icon('chevron-right')}
    </button>`;
}
