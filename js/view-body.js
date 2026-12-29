/* Ansicht Körper: Gewicht mit Trend und Ziel, Tagesverbrauch, Maße. */

import { DAY_MS, MONTHS } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, parseIso, isoTs, addDays, mondayOf, fmtDate, isLongAgo, relativeDay, fmtNum, parseNum, plural, haptic, patch
} from './utils.js';
import { renderLineChart } from './charts.js';
import { S } from './state.js';
import { toast, Sheets, switchTab, renderView, segmented, emptyState, enterSub, leaveSub } from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { sumEntries, isTrainingDay } from './nutrition-logic.js';
import { splitWeekdays } from './workout-math.js';
import {
  BODY_SINGLE, BODY_PAIRS, kgList, checkinDeltas, latestBodyValues, weightStats, weightTrend, trendNeeds, trendCurve,
  fmtKg, fmtForecastSpan, forecastHint, bodyFigureModel, sidesFilled, measuredTwice, estimateTdee, WG
} from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { goalPlanRow } from './goal-plan.js';
import {
  fmtSignedKg, fmtDelta, deltaKind, weightGoalView, openWeightGoals, openCheckinSheet, touchedText, wayMarkup, figureSvg
} from './view-body-sheets.js';

const RANGES = { '8W': ['8 Wochen', 56], '6M': ['6 Monate', 182], ALL: ['Alles', null] };

function kcalByDate() {
  const m = new Map();
  for (const [date, list] of Nutri.byDate()) if (list.length) m.set(date, sumEntries(list).kcal);
  return m;
}
export const tdeeNow = () => estimateTdee(Nutri.weights, kcalByDate(), todayIso(), S.sessions, Nutri.profile);
const when = (iso) => (relativeDay(iso) ? relativeDay(iso).toLowerCase() : `am ${fmtDate(iso, isLongAgo(iso) ? 'numeric' : 'dayMonth')}`);

/* ---------- Seite ------------------------------------------------------------------------------- */
Views.body = {
  header() {
    if (S.ui.body.page === 'checkins') {
      return { title: 'Check-ins', titleMarkup: html`<button type="button" class="bar-back" data-act="sub-back" aria-label="Zurück">${icon('chevron-left')}<span>Check-ins</span></button>`, subtitle: plural(Nutri.weights.length, 'Eintrag', 'Einträge') };
    }
    return { title: 'Körper' };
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
    ${energyBox()}
    ${hasM ? measuresBox(values) : hasKg ? html`
      <section class="bsec">
        <h2 class="box-title">Maße</h2>
        <p class="box-text">Taille, Brust, Arme, Beine: Mit dem Maßband siehst du, was die Waage nicht zeigt. Alle Felder sind freiwillig.</p>
      </section>` : ''}
    ${list.length ? html`<div class="blinks"><button type="button" class="row" data-act="body-list"><span class="row-text"><span class="row-title">Alle Check-ins</span><span class="row-sub">${plural(list.length, 'Eintrag', 'Einträge')}, ansehen und ändern</span></span><span class="row-end">${icon('chevron-right')}</span></button></div>` : ''}
    <div class="foot"><div class="foot-row foot-row--two">
      <button type="button" class="btn btn--primary btn--lg" data-act="body-checkin">${icon('plus')}<span>Gewicht<i class="foot-long"> eintragen</i></span></button>
      <button type="button" class="btn btn--lg" data-act="body-measure">${icon('ruler')}Maße</button>
    </div></div>`;
}

/* ---------- Gewicht ------------------------------------------------------------------------------ */
/** Noch nie gewogen: die Linie, die hier entstehen wird, noch ohne Licht. */
const emptyWeight = () => html`
  <section class="bw bw--none" aria-label="Gewicht">
    <svg class="bw-ghost" viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34C60 30 90 62 150 66S240 92 290 100S360 112 400 114"/></svg>
    <h2 class="box-title">Noch kein Gewicht</h2>
    <p class="box-text">Wiege dich am besten morgens. Nach zehn Tagen mit fünf Wiegungen siehst du deinen Trend.</p>
  </section>`;

const fix1 = (v) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Blickfang: Die große Zahl steht am Ende der Trendlinie, ein Lichtstrahl verbindet beide. Punkte zwischen den Texten setzt das CSS. */
function weightBox(today) {
  const st = weightStats(Nutri.weights, today);
  const tr = weightTrend(Nutri.weights, today);
  const v = weightGoalView(today);
  const last = latestBodyValues(Nutri.weights).kg;
  const rate = tr.ok ? tr.ratePerWeek : null;
  const mean = tr.ok ? tr.trendKg : st.avg7;                    // derselbe Wert wie am Ende der Linie im Diagramm
  const num = fmtNum(last.value, 2);
  return html`
    <section class="bw" aria-label="Gewicht">
      <div class="bw-top">
        <p class="bw-side"><span>${tr.ok ? 'Trend' : 'Schnitt 7 Tage'}</span> <b>${mean !== null ? `${fix1(mean)}\u00a0kg` : '–'}</b> <span>${rate !== null ? `${fmtSignedKg(rate)} pro Woche` : `Trend ${trendNeeds(tr)}`}</span></p>
        <p class="bw-now"><span class="bw-when">${relativeDay(last.date) ? `Gewogen ${when(last.date)}` : when(last.date).replace('am', 'Am')}</span> <span class="${cls('bw-num', num.length > 5 && 'is-long')}"><b>${num}</b> kg</span> <span class="bw-when">${last.delta === null ? 'erster Wert' : `${fmtSignedKg(last.delta)} seit zuletzt`}</span></p>
      </div>
      <div class="bw-chart" id="weight-stage" data-morph-skip>
        <svg class="bw-defs" aria-hidden="true"><defs><linearGradient id="bw-line" gradientUnits="userSpaceOnUse" x1="0" x2="340" y1="0" y2="0"><stop offset="0" stop-opacity="0.12"/><stop offset="0.45" stop-opacity="0.75"/><stop offset="1"/></linearGradient></defs></svg>
        <div class="chart" id="weight-chart"></div>
      </div>
      <div class="bw-range">${segmented({ act: 'body-range', value: S.ui.body.range, label: 'Zeitraum', options: Object.entries(RANGES).map(([value, [label]]) => ({ value, label })) })}</div>
      ${goalRow(v)}
    </section>`;
}

/** Der Weg zum Ziel: nächstes Ziel mit Rest und Dauer, darunter die Strecke. Ein Tipp öffnet Ziele und Prognose. */
function goalRow(v) {
  const s = v.status;
  if (!s.hasTarget) return html`<div class="blinks"><button type="button" class="row" data-act="weight-goals"><span class="row-text"><span class="row-title">Zielgewicht festlegen</span><span class="row-sub">Mit geschätztem Datum aus deinem Trend</span></span><span class="row-end">${icon('chevron-right')}</span></button></div>`;
  const n = s.next;
  const span = n ? (v.nextFc.status === 'ok' ? fmtForecastSpan(v.nextFc.days, n.restKg) : forecastHint(v.nextFc, v.trend).short) : '';
  const kg = (v) => fmtKg(v).replace(' ', '\u00a0');
  const title = s.reached ? `${kg(s.targetKg)} erreicht` : n.kind === 'target' ? `Ziel ${kg(n.kg)}` : `Zwischenziel ${kg(n.kg)}`;
  return html`
    <button type="button" class="${cls('goal-row', s.reached && 'is-reached')}" data-act="weight-goals">
      <span class="goal-line"><b>${title}</b><span>${s.reached || !n.restKg ? '' : `noch ${fmtKg(n.restKg)}`}</span></span>
      <span class="row-sub">${s.reached ? 'Leg ein neues Ziel fest, wenn du magst' : [span, n.touchedAt ? touchedText(n) : ''].filter(Boolean).join(' · ')}</span>
      ${wayMarkup(s)}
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
  const trend = trendCurve(Nutri.weights, today).filter((p) => p.date >= from);
  const goal = weightGoalView(today).status;
  // Beginnen die Wiegungen kurz nach dem Zeitraum, fängt die Linie trotzdem am Rand an
  const start = pts.length && isoTs(pts[0].date) - isoTs(from) < 14 * DAY_MS ? pts[0].date : from;
  renderLineChart(host, {
    height: 212,
    series: [
      { id: 'kg', name: 'gewogen', kind: 'dots', points: pts.map((p) => ({ t: isoTs(p.date), y: p.kg, date: p.date })) },
      { id: 'trend', name: 'Trend', points: trend.map((p) => ({ t: isoTs(p.date), y: p.kg, date: p.date, trend: true })) }
    ],
    goal: goal.hasTarget ? { y: goal.targetKg, label: `Ziel ${fmtNum(goal.targetKg, 1)}` } : null,
    xMin: isoTs(start), xMax: Math.max(isoTs(today), isoTs(start) + 7 * DAY_MS),
    label: 'Gewicht', minSpan: 2, formatValue: (v, p) => (!p.trend && Math.abs(Math.round(v * 10) / 10 - v) > 1e-6 ? fmtKg(v, 2) : `${fix1(v)} kg`), formatTick: (v) => fmtNum(v, 2),
    emptyText: 'In diesem Zeitraum nicht gewogen.'
  });
  // Die Linie beginnt am Bildschirmrand, die Zahlen der Achse stehen in der Fläche. Der Strahl endet am letzten Punkt
  const stage = $('#weight-stage');
  const g = host._geo;
  const end = trend[trend.length - 1];
  stage.classList.toggle('is-empty', !g);
  if (!g) { stage.classList.remove('has-beam'); return; }
  stage.style.setProperty('--ml', `${g.mL}px`);
  if (host.clientWidth !== host._w) renderLineChart(host, host._cfg);
  const geo = host._geo;
  stage.classList.toggle('has-beam', Boolean(end) && geo.W - geo.sx(isoTs(end.date)) < 40);
  // Achsenzahlen, durch die die Linie liefe, bleiben weg
  const near = trend.filter((p) => geo.sx(isoTs(p.date)) - geo.mL < 70).concat(end || []).map((p) => geo.sy(p.kg));
  host.querySelectorAll('.chart-axis + .chart-tick, .chart-grid + .chart-tick').forEach((el) => {
    const y = Number(el.getAttribute('y')) - 14;
    el.style.visibility = near.slice(0, -1).some((v) => Math.abs(v - y) < 11) ? 'hidden' : '';
  });
  if (end) {
    stage.style.setProperty('--end-y', `${geo.sy(end.kg).toFixed(1)}px`);
    stage.style.setProperty('--end-x', `${(geo.W - geo.sx(isoTs(end.date))).toFixed(1)}px`);
  }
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
  if (!t.ok) {
    return html`
      <section class="bsec" aria-label="Tagesverbrauch">
        <h2 class="box-title">Tagesverbrauch</h2><p class="box-text">${t.reason}</p>
        <div class="blinks">${goalPlanRow('Mit Gewicht, Größe und Geschlecht geht es los')}
        ${calcRow('Was hinter der Schätzung steckt')}</div>
      </section>`;
  }
  const w = weekGoal(t);
  const eff = w ? goalEffect(w.goal, w.burn) : null;
  return html`
    <section class="bsec" aria-label="Tagesverbrauch">
      <h2 class="burn-lead">Du verbrauchst am Tag etwa <span class="burn-num"><b>${fmtNum(t.tdee, 0)}</b> kcal</span></h2>
      <p class="burn"><span>An Ruhetagen <b>${fmtNum(t.rest, 0)}</b></span> ${t.train !== null ? html`<span>an Trainingstagen <b>${fmtNum(t.train, 0)}</b></span>` : ''}</p>
      ${eff ? html`<p class="burn-goal">Dein Kalorienziel liegt im Schnitt bei <b>${fmtNum(w.goal, 0)} kcal</b>. ${w.how} ${eff.kgPerWeek === 0
        ? html`<b>hältst du dein Gewicht</b> etwa.`
        : html`${eff.kgPerWeek < 0 ? 'verlierst' : 'gewinnst'} du etwa <b>${fmtNum(Math.abs(eff.kgPerWeek), 1)} kg pro Woche</b>.`}</p>` : ''}
      <div class="blinks">${goalPlanRow('Kalorien zum Abnehmen, Halten oder Zunehmen')}
      ${calcRow(basisText(t))}</div>
    </section>`;
}
const calcRow = (sub) => html`
  <button type="button" class="row" data-act="body-info"><span class="row-text"><span class="row-title">So wird gerechnet</span><span class="row-sub">${sub}</span></span><span class="row-end">${icon('chevron-right')}</span></button>`;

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
        <p>Deine Kalorienziele ändert die App nie von selbst.</p>
      </div>`;
  };
  Sheets.open({ title: 'So wird gerechnet', subtitle: 'Geschätzter Tagesverbrauch', body: body(), onMount(el, h) { el.addEventListener('change', () => setTimeout(() => { if (!h.closed) h.setBody(body()); }, 0)); } });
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
      <div class="bsec-head"><h2 class="box-title" id="m-title">Maße</h2><p class="box-sub">In cm, ${allTensed ? 'angespannt' : lines.some((r) => r.tensed) ? 'entspannt, wenn nichts dabeisteht' : 'entspannt'}. ${first ? 'Ab der zweiten Messung steht rechts die Änderung.' : html`Rechts die Änderung seit der ersten Messung${model.changed ? html`<span class="fig-only">, fein gestrichelt der Umriss von damals</span>` : ''}.`}</p></div>
      <div class="measure">
        ${figureSvg(model, { better: new Set(lines.filter((r) => r.good).map((r) => r.base)), shown: new Set(lines.map((r) => r.base)) })}
        <div class="${cls('measure-list', first && 'measure-list--first')}">${lines.map((r) => html`
          <button type="button" class="${cls('mline', r.vals.length === 2 && 'mline--pair')}" data-act="body-part" data-k="${r.base}" data-key="ml-${r.base}">
            <span>${r.label}${sideOf(r)}${r.tensed && !allTensed ? html`<small class="mline-t">angespannt</small>` : ''}</span>
            <b>${r.vals.length === 2 ? html`<small>L</small> ${fmtNum(r.vals[0][1].value, 1)} <small>R</small> ${fmtNum(r.vals[1][1].value, 1)}` : fmtNum(r.vals[0][1].value, 1)}</b>
            ${r.sum}
          </button>`)}</div>
      </div>
      ${a && a.bodyFat !== null ? html`<p class="facts-in">Körperfett geschätzt <b>etwa ${fmtNum(a.bodyFat, 0)} %</b>, aus dem Maßband auf 3 bis 4 Punkte genau${a.lbm ? html`. Ohne Fett wiegst du rund <b>${fmtNum(a.lbm, 0)} kg</b>` : ''}.</p>` : ''}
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
      <p class="part-now"><b>${fmtNum(roundCm(pts[pts.length - 1].y), 1)}</b> cm</p>
      ${delta !== null ? html`<div class="chart" data-part-chart></div>` : ''}
      ${measureTable(keys, list)}`,
    onMount(box) {
      const host = box.querySelector('[data-part-chart]');
      if (host) {
        renderLineChart(host, {
          height: 170, series: [{ id: base, points: pts }], xMin: pts[0].t, xMax: Math.max(isoTs(todayIso()), pts[0].t + 7 * DAY_MS), label: (single || pair)[1], minSpan: 2,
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
      <section class="cmonth" data-key="cm-${m.key}">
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
