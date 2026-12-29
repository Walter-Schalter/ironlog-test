/* Körper: Dialoge für Gewicht und Maße (Check-in) und für Gewichtsziele. */

import {
  raw, html, cls, icon, todayIso, isValidIso, parseIso, fmtDate, relativeDay, fmtNum, numToInput, parseNum, clamp, plural, uid, haptic, patch
} from './utils.js';
import { MONTHS } from './constants.js';
import { toast, toastUnsaved, Sheets, confirmDialog, formSheet, renderView } from './ui.js';
import {
  WEIGHT_MIN, WEIGHT_MAX, CM_MIN, CM_MAX, BODY_SINGLE, BODY_PAIRS, BODY_KEYS, hasSidedMeasures, prevBodyValue,
  WG, weightGoalStatus, weightTrend, weightForecast, fmtKg, fmtForecastSpan, fmtApproxDate, fmtKgRate, forecastHint,
  bodyFigureModel, smoothPath
} from './body-logic.js';
import { Nutri } from './nutrition-store.js';

export const fmtSignedKg = (v) => { const r = Math.round(Math.abs(v) * 10 + 1e-6) / 10; return `${r === 0 ? '±' : v > 0 ? '+' : '−'}${fmtNum(r, 1)} kg`; };
/** Veränderung mit Vorzeichen und fester Nachkommastelle: +0,6 cm · −0,8 kg · ±0,0 cm */
export const fmtDelta = (v, unit) => {
  const r = Math.round(Math.abs(v) * 10 + 1e-6) / 10;
  const sign = r === 0 ? '±' : v > 0 ? '+' : '−';
  return `${sign}${r.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`;
};
const MUSCLE_BASES = ['shoulders', 'chest', 'arm', 'forearm', 'thigh', 'calf'];
/** 'muscle' für Schultern/Brust/Arme/Beine (auch L/R, entspannt/angespannt), sonst 'fat'. */
export const deltaKind = (key) => (MUSCLE_BASES.some((b) => String(key).startsWith(b)) ? 'muscle' : 'fat');
/** Delta-Klasse: fat → Abnahme grün, Zunahme gelb · muscle → Zunahme grün, Abnahme gedämpft */
const deltaClass = (v, kind = 'fat') => (v > 0.04 ? (kind === 'muscle' ? 'is-good' : 'is-up') : v < -0.04 ? (kind === 'muscle' ? 'is-muted' : 'is-down') : '');
export const deltaChip = (v, unit, kind = 'fat') => (v === null || v === undefined ? '' : html`<i class="${cls('bdelta', deltaClass(v, kind))}">${fmtDelta(v, unit)}</i>`);
export const bodyLabel = (key) => (key === 'kg' ? 'Gewicht' : (BODY_KEYS.find((f) => f.key === key) || { label: key }).label);

/* ---------- Figur und Strecke ------------------------------------------------------------------ */
/** Wo das Maßband liegt: Anteil der Körpergröße, am Rumpf (mit Beinen) oder an den Armen. */
const FIGURE_RINGS = {
  body: [['neck', 0.152], ['shoulders', 0.213], ['chest', 0.284], ['waist', 0.386], ['hip', 0.49], ['thigh', 0.592], ['calf', 0.792]],
  arms: [['arm', 0.305], ['forearm', 0.414]]
};
const FIG = { cx: 66, top: 5, size: 332, w: 132, h: 344, armpit: 0.249 };

/**
 * Silhouette von vorn, siebeneinhalb Kopfhöhen, als ein geschlossener Umriss ohne Nähte. Breiten folgen den Umfängen (use: 'draw' | 'start').
 * Punkte je Körperhälfte in cm von der Mitte und Anteil der Körpergröße. Die linke Körperseite liegt im Bild rechts.
 */
function figureShape(model, use = 'draw') {
  const fem = model.sex === 'w';
  const k = FIG.size / model.heightCm;
  const P = (id) => model.parts[id][use];
  const r = (base, sd) => model.sides[base][sd][use] / Math.PI / 2;
  const neck = P('neck') / Math.PI / 2 * 0.92;
  const wide = P('shoulders') * 0.198;
  const chest = P('chest') * 0.15;
  const waist = P('waist') * 0.153;
  const hip = P('hip') * 0.169;
  const half = (sgn, sd) => {
    const a = r('arm', sd) * 0.9;
    const f = r('forearm', sd) * 0.92;
    const t = r('thigh', sd) * 0.9;
    const c = r('calf', sd) * 0.94;
    const ax = Math.max(wide - a * 0.72, chest + a + 0.9);                // Mitte des Oberarms: neben dem Rumpf, mit etwas Luft
    const sh = Math.max(wide, ax + a * 0.5);
    const ex = ax + 2.4;
    const wx = Math.max(ex + 2.6, hip + f + 2.4);
    const leg = Math.max(hip - t * 0.98, t * 0.95);
    const kn = Math.max(t * 0.6, c * 0.86);
    const an = c * 0.52;
    const foot = leg + 0.7;
    const trap = [[neck * 0.45, 0.092], [neck * 0.86, 0.108], [neck * 0.95, 0.126], [neck, 0.143], [neck * 1.2, 0.158], [neck + (sh - neck) * 0.4, 0.172], [sh * 0.78, 0.182], [sh * 0.93, 0.195], [sh * 1.0, 0.216], [Math.max(sh, ax + a * 0.92), 0.246]];
    const armOut = [[ax + a * 1.0, 0.272], [ax + 0.7 + a * 1.0, 0.305], [ax + 1.6 + a * 0.84, 0.345], [ex + f * 0.92, 0.374], [ex + 0.9 + f * 1.07, 0.404], [ex + 1.8 + f * 0.9, 0.444],
      [wx + f * 0.52, 0.486], [wx + 0.4 + f * 0.52, 0.505], [wx + 1.0 + f * 0.58, 0.528], [wx + 0.9 + f * 0.5, 0.555], [wx + 0.3 + f * 0.22, 0.58]];
    const armIn = [[wx - 0.4 - f * 0.12, 0.578], [wx - 0.5 - f * 0.26, 0.558], [wx - 1.0 - f * 0.5, 0.54], [wx - 0.9 - f * 0.52, 0.522], [wx - 0.1 - f * 0.46, 0.503], [wx - 0.4 - f * 0.52, 0.482], [ex + 1.2 - f * 0.8, 0.438],
      [ex + 0.4 - f * 0.95, 0.404], [ex - f * 0.8, 0.374], [ax + 0.9 - a * 0.9, 0.338], [ax + 0.3 - a * 0.98, 0.302], [ax - a * 0.96, 0.27]];
    const pit = [(ax - a + chest) / 2, FIG.armpit];
    const side = [[chest * 1.02, 0.272], [chest * (fem ? 1.0 : 1.04), 0.292], [chest * 0.6 + waist * 0.4, 0.336], [waist, fem ? 0.378 : 0.388], [waist * 0.58 + hip * 0.42, 0.428], [hip * 0.965, 0.466], [hip, 0.5]];
    const legOut = [[Math.max(hip * 1.0, leg + t * 1.0), 0.54], [leg + 0.1 + t * 0.98, 0.59], [leg + 0.2 + t * 0.82, 0.645], [leg + 0.3 + kn, 0.695], [leg + 0.35 + kn * 0.93, 0.727],
      [leg + 0.4 + c * 1.04, 0.77], [leg + 0.45 + c, 0.805], [leg + 0.5 + c * 0.72, 0.862], [foot + an * 0.95, 0.92], [foot + an * 1.0, 0.944], [foot + 0.5 + an * 1.42, 0.968], [foot + 0.9 + an * 1.62, 0.985], [foot + 0.6 + an * 1.1, 0.996]];
    const inX = (v) => Math.max(0.22, v);
    const legIn = [[inX(foot + 0.3 - an * 0.3), 0.996], [inX(foot - an * 0.82), 0.984], [inX(foot - an * 0.98), 0.958], [inX(foot - an * 0.9), 0.925], [inX(leg + 0.55 - c * 0.66), 0.872], [inX(leg + 0.45 - c * 1.02), 0.815], [inX(leg + 0.4 - c), 0.78],
      [inX(leg + 0.35 - kn * 0.92), 0.73], [inX(leg + 0.3 - kn), 0.695], [inX(leg + 0.15 - t * 0.86), 0.645], [inX(leg - t * 0.99), 0.59], [0.22, 0.558]];
    const at = (l) => l.map(([x, y]) => [FIG.cx + sgn * x * k, FIG.top + y * FIG.size]);
    return { whole: at([...trap, ...armOut, ...armIn, pit, ...side, ...legOut, ...legIn]), trunk: at([...trap, pit, ...side, ...legOut, ...legIn]), arm: at([[ax + a * 1.3, FIG.armpit - 0.004], ...armOut, ...armIn, [ax - a, FIG.armpit - 0.004]]),
      at, sh, ax: ax + 0.6, a, ex: ex + 0.7, f, leg: leg + 0.05, t, calfX: leg + 0.42, c };
  };
  const L = half(1, 'L');
  const R = half(-1, 'R');
  const close = (key) => smoothPath([...L[key], [FIG.cx, FIG.top + 0.545 * FIG.size], ...R[key].slice().reverse()], true);
  const line = (l) => l.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('') + 'Z';
  // Kopf: breiter Schädel, schmaler Kiefer
  const hw = fem ? 6.8 : 7.3;
  const face = [[0.5, 0.005], [0.86, 0.024], [0.99, 0.05], [0.95, 0.075], [0.84, 0.097], [0.6, 0.118], [0.3, 0.131]].map(([x, y]) => [x * hw, y]);
  const head = smoothPath([[FIG.cx, FIG.top], ...L.at(face), [FIG.cx, FIG.top + 0.1345 * FIG.size], ...R.at(face).reverse()], true);
  // Bänder: über den Rumpf ein Bogen, an Armen und Beinen einer je Seite. Der Rand schneidet sie passend ab
  const arc = (h, x, y, wide, bow) => { const [[x0, y0], [x1], [x2]] = h.at([[x - wide, y], [x, y], [x + wide, y]]); return `M${x0.toFixed(1)} ${(y0 - bow).toFixed(1)}Q${x1.toFixed(1)} ${(y0 + bow).toFixed(1)} ${x2.toFixed(1)} ${(y0 - bow).toFixed(1)}`; };
  const mid = (y, wide, bow) => arc(L, 0, y, wide, bow);
  const both = (fn) => fn(L) + fn(R);
  const y = Object.fromEntries(Object.values(FIGURE_RINGS).flat());
  return {
    body: close('whole'), head, bun: fem ? { cx: FIG.cx, cy: FIG.top - 0.5, r: hw * k * 0.42 } : null,
    trunk: line([...L.trunk, ...R.trunk.slice().reverse()]), arms: line(L.arm) + line(R.arm),
    rings: {
      neck: mid(y.neck, neck * 1.3, 1.6), shoulders: mid(y.shoulders, Math.max(L.sh, R.sh) * 1.1, 4), chest: mid(y.chest, chest * 1.12, 4), waist: mid(y.waist, waist * 1.1, 3.5), hip: mid(y.hip, hip * 1.08, 4),
      thigh: both((h) => arc(h, h.leg, y.thigh, Math.min(h.t * 1.15, h.leg), 2.6)), calf: both((h) => arc(h, h.calfX, y.calf, h.c * 1.2, 2)),
      arm: both((h) => arc(h, h.ax, y.arm, h.a * 1.25, 1.8)), forearm: both((h) => arc(h, h.ex + 0.6, y.forearm, h.f * 1.4, 1.5))
    }
  };
}

/**
 * Figur nach den Maßen: fast schwarz, feines Licht an der Kante. An jeder Messstelle liegt ein Band; was sich gut verändert hat (better),
 * leuchtet und strahlt weich nach oben und unten aus. shown: Messstellen mit Band. id trennt die Verläufe, wenn Seite und Fenster zugleich eine Figur zeigen.
 */
export function figureSvg(model, { better = new Set(), shown = null, id = 'fig', then = true } = {}) {
  const g = figureShape(model);
  const g0 = then && model.changed ? figureShape(model, 'start') : null;
  const shape = (q) => `<path d="${q.body}"/><path d="${q.head}"/>${q.bun ? `<circle cx="${q.bun.cx}" cy="${q.bun.cy.toFixed(1)}" r="${q.bun.r.toFixed(1)}"/>` : ''}`;
  const area = `x="-8" y="-8" width="${FIG.w + 16}" height="${FIG.h + 16}"`;
  // Umriss der ganzen Figur: Linien zeichnen und alles Innere ausblenden, so bleibt am Hals keine Naht
  const mask = (name, q) => `<mask id="${id}-${name}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="#fff"/><g fill="#000">${shape(q)}</g></mask>`;
  // Schein um die leuchtenden Bänder: ein Verlauf je Rumpf und Armen, Glocke um jedes Band
  const glow = (where) => {
    const lit = FIGURE_RINGS[where].filter(([k]) => better.has(k)).map(([, y]) => y);
    const at = [...new Set([...Array.from({ length: 81 }, (_, i) => i / 80), ...lit])].sort((a, b) => a - b);
    const stops = lit.length ? at.map((y) => { const o = Math.max(...lit.map((v) => Math.exp(-(((y - v) / 0.021) ** 2)))); return `<stop offset="${y.toFixed(4)}" stop-opacity="${Number(o.toFixed(2))}"/>`; }).join('') : '';
    return `<linearGradient id="${id}-${where}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${FIG.top}" y2="${FIG.top + FIG.size}">${stops}</linearGradient>`;
  };
  const rings = (where) => FIGURE_RINGS[where].filter(([k]) => !shown || shown.has(k)).map(([k]) => `<path class="fig-ring${better.has(k) ? ' is-good' : ''}" data-ring="${k}" d="${g.rings[k]}"/>`).join('');
  const zones = Object.values(FIGURE_RINGS).flat().some(([k]) => better.has(k));
  return raw(`<svg class="fig" viewBox="0 0 ${FIG.w} ${FIG.h}" role="img" aria-label="Figur nach deinen Maßen${zones ? ', leuchtend, was sich gut verändert hat' : ''}${g0 ? ', gestrichelt der Stand vom ersten Check-in' : ''}"><defs>`
    + `<linearGradient id="${id}-skin" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${FIG.h}"><stop class="fig-skin1" offset="0"/><stop class="fig-skin2" offset="0.9"/></linearGradient>`
    + `<linearGradient id="${id}-rim" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${FIG.h}"><stop class="fig-rim1" offset="0"/><stop class="fig-rim2" offset="1"/></linearGradient>`
    + `<filter id="${id}-soft" filterUnits="userSpaceOnUse" ${area}><feGaussianBlur stdDeviation="3.2"/></filter>`
    + `<clipPath id="${id}-all">${shape(g)}</clipPath><clipPath id="${id}-only"><path d="${g.body}"/></clipPath><clipPath id="${id}-face"><path d="${g.head}"/></clipPath><clipPath id="${id}-trunk" clip-path="url(#${id}-all)"><path d="${g.trunk}"/></clipPath><clipPath id="${id}-limbs" clip-path="url(#${id}-all)"><path d="${g.arms}"/></clipPath>`
    + `${glow('body')}${glow('arms')}${mask('now', g)}${g0 ? mask('then', g0) : ''}</defs>`
    + (g.bun ? `<circle cx="${g.bun.cx}" cy="${g.bun.cy.toFixed(1)}" r="${g.bun.r.toFixed(1)}" fill="url(#${id}-skin)"/>` : '') + [g.body, g.head].map((d, i) => `<path d="${d}" fill="url(#${id}-skin)"/><g clip-path="url(#${id}-${i ? 'face' : 'only'})"><path class="fig-inner" stroke="url(#${id}-rim)" filter="url(#${id}-soft)" d="${d}"/></g>`).join('')
    + `${zones ? `<g class="fig-zones"><rect ${area} fill="url(#${id}-body)" clip-path="url(#${id}-trunk)"/><rect ${area} fill="url(#${id}-arms)" clip-path="url(#${id}-limbs)"/></g>` : ''}`
    + `${g0 ? `<g mask="url(#${id}-then)"><g class="fig-start">${shape(g0)}</g></g>` : ''}<g mask="url(#${id}-now)"><g class="fig-line" stroke="url(#${id}-rim)">${shape(g)}</g></g>`
    + `<g clip-path="url(#${id}-trunk)">${rings('body')}</g><g clip-path="url(#${id}-limbs)">${rings('arms')}</g></svg>`);
}

/**
 * Der Weg zum Zielgewicht als Strecke: Licht bis zum Stand, Zwischenziele gehen an, sobald sie erreicht sind.
 * bar: mit Rolle und Prozent für das Fenster (auf der Seite steht alles schon im Text daneben).
 */
export function wayMarkup(s, { bar = false } = {}) {
  if (s.startKg === null || !(s.totalKg > 0)) return '';
  const pct = Math.round((s.progress || 0) * 100);
  const pos = (kg) => clamp((s.dir * (kg - s.startKg)) / s.totalKg, 0, 1) * 100;
  const stops = s.steps.filter((x) => x.kind === 'milestone' && !x.off).map((x) => ({ x, at: pos(x.kg) })).sort((a, b) => a.at - b.at);
  // Zahlen nur, wo sie sich nicht berühren (die äußeren beiden stehen bündig am Rand). Das nächste Ziel hat Vorrang
  const named = [0, 100];
  const next = stops.find((q) => s.next && q.x.id === s.next.id);
  const roomy = (q) => named.every((a, i) => Math.abs(a - q.at) >= (i < 2 ? 22 : 15)) && Boolean(named.push(q.at));
  const labels = new Set([...(next ? [next] : []), ...stops.filter((q) => q !== next)].filter(roomy));
  const role = bar ? raw(`role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Fortschritt zum Zielgewicht"`) : raw('aria-hidden="true"');
  return html`
    <span class="${cls('way', s.reached && 'is-reached')}">
      <span class="wg-bar" ${role}>
        <i class="wg-bar-fill" style="width:${s.reached ? 100 : pct}%"></i>
        <i class="${cls('way-stop', pct > 0 && 'is-on')}" style="left:0"></i>
        ${stops.map((q) => html`<i class="${cls('way-stop wg-tick', q.x.reachedAt && 'is-on')}" style="left:${q.at.toFixed(1)}%"></i>`)}
        <i class="${cls('way-stop way-goal', s.reached && 'is-on')}" style="left:100%"></i>
        ${s.reached || pct < 1 ? '' : html`<i class="way-head" style="left:${pct}%"></i>`}
      </span>
      <span class="way-names" aria-hidden="true"><span>${fmtNum(s.startKg, 1)}</span>${stops.filter((q) => labels.has(q)).map((q) => html`<span class="${cls(q.x.reachedAt && 'is-on')}" style="left:${q.at.toFixed(1)}%">${fmtNum(q.x.kg, 1)}</span>`)}<span>${fmtNum(s.targetKg, 1)}</span></span>
    </span>`;
}

/* ---------- Gewichtsziele ---------------------------------------------------------------------- */
/** Schon einmal so gewogen, aber der Trend ist noch nicht dort: Eine einzelne Wiegung kann am Wasser liegen. */
export const touchedText = (step) => `Am ${dayLong(step.touchedAt)} zum ersten Mal ${fmtKg(step.kg).replace(' ', '\u00a0')} gewogen. Erreicht ist es, sobald der Trend dort ist.`;
const dayLong = (iso) => `${parseIso(iso).getDate()}. ${MONTHS[parseIso(iso).getMonth()]}`;

/** Stand, Trend und Prognosen für die Anzeige (Seite und Dialog rechnen identisch). */
export function weightGoalView(today = todayIso()) {
  const status = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
  const trend = weightTrend(Nutri.weights, today);
  const fc = (step) => weightForecast(trend, step.kg, today, status.dir);
  const target = status.steps.find((x) => x.kind === 'target') || null;
  return { today, status, trend, fc, nextFc: status.next ? fc(status.next) : null, target, finalFc: target && !status.reached ? fc(target) : null };
}

/** Spanne und ungefähres Datum; ist sie noch unsicher, wäre ein Datum geraten. */
const forecastText = (fc, today, restKg) => {
  const span = fmtForecastSpan(fc.days, restKg);
  if (span.startsWith('laut Trend')) return span;
  return [span, span.endsWith('unsicher') ? '' : fmtApproxDate(fc.date, today)].filter(Boolean).join(', ');
};

export async function openWeightGoals() {
  const today = todayIso();
  const st = { info: false };

  const body = () => {
    const v = weightGoalView(today);
    const s = v.status;
    const info = html`
      <button type="button" class="${cls('info-btn info-btn--row', st.info && 'is-open')}" data-n="info" aria-expanded="${st.info ? 'true' : 'false'}">${icon('info')}<span>So wird gerechnet</span></button>
      ${st.info ? html`
        <div class="binfo wg-info">
          <p class="hint"><b>Trend:</b> Jede Wiegung liegt etwas daneben, durch Wasser, Essen und Uhrzeit. IRONLOG schätzt aus allen Wiegungen, was du wirklich wiegst und wie schnell es sich ändert. Neue Werte zählen am meisten, einzelne Ausreißer wenig. Nötig sind 5 Wiegungen über 10 Tage, bei seltenem Wiegen genügen 4 über drei Wochen.</p>
          <p class="hint"><b>Prognose:</b> Wer leichter wird, verbraucht weniger, deshalb lässt das Tempo mit der Zeit nach. Das rechnet IRONLOG ein.${v.finalFc && v.finalFc.status === 'ok' && v.finalFc.days.mid >= 14
            ? ` Bis zu deinem Ziel sind es so etwa ${plural(Math.round(v.finalFc.days.mid / 7), 'Woche', 'Wochen')}, bei gleichem Tempo wären es ${fmtNum(Math.round(v.finalFc.linearDays / 7), 0)}.` : ''} Fehlende Kalorien-Einträge stören nicht, gerechnet wird nur mit dem Gewicht.</p>
          <p class="hint"><b>Spanne:</b> So unsicher ist dein Tempo noch. Sie wird kleiner, je öfter du dich wiegst, und gilt, solange du isst und trainierst wie zuletzt.</p>
          <p class="hint"><b>Quelle:</b> Hall u. a., The Lancet 2011, 378: 826–837, Grundlage des Body Weight Planner der US-Gesundheitsinstitute (NIH).</p>
        </div>` : ''}`;

    if (!s.hasTarget) {
      return html`
        <div class="wg">
          <p class="form-intro">Leg ein Zielgewicht fest. IRONLOG schätzt aus deinem Gewichtstrend, wann du es erreichst. Zwischenziele teilen den Weg in Etappen.</p>
          ${s.currentKg !== null ? html`<p class="wg-trend num">Aktuell <b>${fmtKg(s.currentKg)}</b> · ${relativeDay(s.currentDate) ? relativeDay(s.currentDate).toLowerCase() : fmtDate(s.currentDate, 'short')}</p>` : ''}
          <button type="button" class="btn btn--primary btn--lg btn--block" data-n="target">${icon('flag')}Zielgewicht festlegen</button>
          ${info}
        </div>`;
    }

    const pct = Math.round((s.progress || 0) * 100);
    const head = s.startKg === null
      ? html`<p class="form-intro">Ziel: <b>${fmtKg(s.targetKg)}</b>. Trag dein Gewicht ein, ab dann zählt der Fortschritt.</p>`
      : html`
        <section class="wg-card" aria-label="Fortschritt">
          <p class="wg-now"><span>${s.currentKg !== null ? fmtNum(s.currentKg, 1) : '–'}</span> kg</p>
          <p class="wg-prog num"><b>${pct} %</b> geschafft, ${fmtKg(s.doneKg)} von ${fmtKg(s.totalKg)} ${s.dir < 0 ? 'abgenommen' : 'zugenommen'}${s.byTrend ? ' (im Trend)' : ''}</p>
          ${wayMarkup(s, { bar: true })}
          <p class="wg-ends"><span>Start ${fmtDate(s.startDate, 'short')}<b class="sr-only"> ${fmtKg(s.startKg)}</b></span><span>Ziel<b class="sr-only"> ${fmtKg(s.targetKg)}</b></span></p>
        </section>`;

    const kcal = v.trend.ok ? Math.round(Math.abs(v.trend.kcalPerDay) / 10) * 10 : 0;
    const trendLine = v.trend.ok
      ? html`<p class="wg-trend num">Trend aus ${plural(v.trend.n, 'Check-in', 'Check-ins')} der letzten ${{ 28: 'vier Wochen', 56: 'acht Wochen' }[v.trend.days] || 'vier Monate'}: <b>${fmtKgRate(v.trend.ratePerWeek)}</b>${kcal >= 50 ? `, das sind etwa ${v.trend.kcalPerDay > 0 ? '+' : '−'}${fmtNum(kcal, 0)} kcal am Tag` : ''}${kcal >= 50 ? '. Dass sich das Tempo nach und nach abschwächt, ist eingerechnet.' : '.'}</p>`
      : '';

    // Was für alle Ziele gilt (zu wenige Messungen, Stillstand, falsche Richtung), steht einmal oben
    const general = !s.reached && v.nextFc && ['few', 'stall', 'wrong'].includes(v.nextFc.status) ? forecastHint(v.nextFc, v.trend) : null;
    const note = s.reached
      ? html`<div class="notice notice--success">${icon('check-circle')}<div><b>Zielgewicht erreicht</b> am ${fmtDate(s.reachedAt, 'numeric')}. Stark! Wenn du magst, leg ein neues Ziel fest.</div></div>`
      : general ? html`<div class="${cls('notice', v.nextFc.status !== 'few' && 'notice--warn')}">${icon(v.nextFc.status === 'few' ? 'info' : 'alert')}<div>${general.long}</div></div>` : '';

    const rows = s.steps.map((x) => {
      const fc = !x.reachedAt && !x.off && !s.reached ? v.fc(x) : null;
      const sub = x.off ? 'liegt nicht zwischen Start und Ziel'
        : x.reachedAt ? `erreicht am ${fmtDate(x.reachedAt, 'numeric')}`
        : [x.restKg !== null && !(x.touchedAt && !x.restKg) ? `noch ${fmtKg(x.restKg)}` : '', fc && fc.status === 'ok' ? forecastText(fc, today, x.restKg) : '', x.touchedAt ? touchedText(x) : ''].filter(Boolean).join(' · ') || 'offen';
      const far = fc && fc.status === 'plateau' ? forecastHint(fc, v.trend, x.kg).long : '';
      return html`
        <button type="button" class="${cls('row wg-row', x.reachedAt && 'is-done', x.off && 'is-off')}" data-n="${x.kind === 'target' ? 'target' : 'ms'}" data-id="${x.id}" data-key="wg-${x.id}">
          <span class="${cls('wg-dot', x.reachedAt && 'is-on')}" aria-hidden="true">${x.reachedAt ? icon('check') : ''}</span>
          <span class="row-text"><span class="row-title num">${fmtKg(x.kg)}${x.kind === 'target' ? html`<small class="wg-tag">Zielgewicht</small>` : ''}</span><span class="row-sub num">${sub}</span>${far ? html`<span class="row-sub">${far}</span>` : ''}</span>
          <span class="row-end">${icon('pencil')}</span>
        </button>`;
    });

    return html`
      <div class="wg">
        ${head}
        ${trendLine}
        ${note}
        <section aria-label="Alle Ziele">
          <div class="wg-list">${rows}</div>
          <button type="button" class="wg-add" data-n="add">${icon('plus')}Zwischenziel</button>
        </section>
        ${info}
      </div>`;
  };

  const kgError = (kg) => (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX ? `Bitte ein Gewicht zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.` : null);

  const editTarget = async (refresh) => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    const res = await formSheet({
      title: s.hasTarget ? 'Zielgewicht ändern' : 'Zielgewicht festlegen',
      subtitle: s.currentKg !== null ? `Aktuell ${fmtKg(s.currentKg)}` : 'Noch kein Gewicht erfasst',
      fields: [{ name: 'kg', label: 'Zielgewicht in kg', value: s.hasTarget ? numToInput(s.targetKg) : '', placeholder: 'z. B. 80', inputmode: 'decimal', required: true, autofocus: 'select', maxlength: 6,
        hint: 'Ob Ab- oder Zunahme, ergibt sich aus deinem aktuellen Gewicht. Wann du es erreichst, schätzt IRONLOG aus deinem Trend.' }],
      extra: s.hasTarget ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')}Ziel löschen</button>` : null,
      validate: (vals) => {
        const kg = parseNum(vals.kg);
        if (kgError(kg)) return kgError(kg);
        if (s.currentKg !== null && Math.abs(kg - s.currentKg) < 0.05) return 'Das Ziel entspricht deinem aktuellen Gewicht.';
        return null;
      }
    });
    if (!res) return;
    const before = JSON.parse(JSON.stringify(Nutri.weightGoals));
    const undo = { label: 'Rückgängig', run: () => { Nutri.restoreWeightGoals(before); refresh(); } };
    if (res.__extra === 'delete') {
      const ok = await confirmDialog({ title: 'Ziel löschen?', message: 'Zielgewicht und alle Zwischenziele werden entfernt. Deine Check-ins bleiben erhalten.', confirmLabel: 'Löschen', danger: true });
      if (!ok) return;
      Nutri.setWeightTarget(null);
      toast('Ziel gelöscht', { action: undo });
      return;
    }
    Nutri.setWeightTarget(parseNum(res.kg), today);
    haptic('success');
    if (s.hasTarget && Math.abs(parseNum(res.kg) - s.targetKg) > 1e-9) toast('Ziel geändert', { action: undo });
  };

  const editMilestone = async (id, refresh) => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    if (s.startKg === null) { toast('Trag zuerst dein Gewicht ein, dann lassen sich Zwischenziele anlegen.', { type: 'warn' }); return; }
    const cur = id ? Nutri.weightGoals.milestones.find((m) => m.id === id) : null;
    if (id && !cur) return;
    const res = await formSheet({
      title: cur ? 'Zwischenziel ändern' : 'Zwischenziel',
      subtitle: `Zwischen ${fmtKg(s.startKg)} (Start) und ${fmtKg(s.targetKg)} (Ziel)`,
      fields: [{ name: 'kg', label: 'Gewicht in kg', value: cur ? numToInput(cur.kg) : '', placeholder: `z. B. ${numToInput(Math.round((s.currentKg !== null && !s.reached ? (s.currentKg + s.targetKg) / 2 : (s.startKg + s.targetKg) / 2)))}`, inputmode: 'decimal', required: true, autofocus: 'select', maxlength: 6 }],
      extra: cur ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')}Zwischenziel löschen</button>` : null,
      validate: (vals) => {
        const kg = parseNum(vals.kg);
        if (kgError(kg)) return kgError(kg);
        const r = Math.round(kg * 10) / 10;
        if (!(s.dir * (r - s.startKg) > 1e-9 && s.dir * (s.targetKg - r) > 1e-9)) return `Das Zwischenziel muss zwischen Start (${fmtKg(s.startKg)}) und Ziel (${fmtKg(s.targetKg)}) liegen.`;
        if (Nutri.weightGoals.milestones.some((m) => m.kg === r && (!cur || m.id !== cur.id))) return 'Dieses Zwischenziel gibt es schon.';
        return null;
      }
    });
    if (!res) return;
    if (res.__extra === 'delete') {
      Nutri.deleteMilestone(cur.id);
      toast('Zwischenziel gelöscht', { action: { label: 'Rückgängig', run: () => { Nutri.saveMilestone(cur); refresh(); } } });
      return;
    }
    Nutri.saveMilestone({ id: cur ? cur.id : null, kg: parseNum(res.kg) });
    haptic('success');
  };

  // Noch kein Ziel: gleich eintragen, statt erst ein Fenster mit demselben Knopf zu zeigen
  if (!Nutri.weightGoals.target) {
    await editTarget(renderView);
    if (!Nutri.weightGoals.target) return;
    renderView();
  }

  Sheets.open({
    title: 'Gewichtsziele',
    subtitle: 'Antippen zum Ändern',
    body: body(),
    onMount(el, handle) {
      const refresh = () => { if (!handle.closed) handle.setBody(body()); renderView(); };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        const k = b.dataset.n;
        if (k === 'info') { st.info = !st.info; handle.setBody(body()); return; }
        if (k === 'target') await editTarget(refresh);
        else if (k === 'add') await editMilestone(null, refresh);
        else if (k === 'ms') await editMilestone(b.dataset.id, refresh);
        else return;
        refresh();
      });
    }
  });
}

/* ---------- Gewicht und Maße eintragen ------------------------------------------------------------ */
/**
 * Check-in-Formular: Datum (Standard heute), Gewicht, Umfänge – alles optional außer mindestens einem Wert.
 * Ein zweiter Check-in am selben Tag ergänzt den vorhandenen.
 */
export function openCheckinSheet({ checkin = null, measures = false, resume = null } = {}) {
  const today = todayIso();
  const list = Nutri.weights;
  const lastSided = list.slice().reverse().find((c) => c.m && hasSidedMeasures(c.m));
  let unsaved = Boolean(resume);
  const st = resume || {
    date: checkin ? checkin.date : today,
    kg: checkin && checkin.kg !== undefined ? numToInput(checkin.kg) : '',
    note: checkin ? checkin.note || '' : '',
    m: Object.fromEntries(Object.entries((checkin && checkin.m) || {}).map(([k, v]) => [k, numToInput(v)])),
    sided: checkin ? hasSidedMeasures(checkin.m) : Boolean(lastSided),
    sidedToggled: false,
    showMeasures: Boolean(measures || (checkin && checkin.m))
  };
  const prevOf = (key) => prevBodyValue(Nutri.weights, st.date, key);
  const hintPrev = (key, unit) => {
    const p = prevOf(key);
    return p === null ? '' : `davor ${fmtNum(p, unit === 'kg' ? 2 : 1)}`;
  };
  const liveDelta = (key, raw0, unit) => {
    const v = parseNum(raw0);
    const p = prevOf(key);
    return v === null || p === null ? '' : deltaChip(v - p, unit, deltaKind(key));
  };
  const kgPlace = () => (prevOf('kg') === null ? '0,0' : fmtNum(prevOf('kg'), 2));
  /** Breite des Gewichts in Ziffern, ein Komma zählt halb */
  const len = () => { const t = String(st.kg || '') || kgPlace(); return t ? Math.max(1.5, t.length - 0.5 * (t.match(/[,.]/g) || []).length) : 3; };
  const mInput = (key, label, focus = false) => html`
    <span class="bm-cell"><input class="input num bm-in" type="text" inputmode="decimal" autocomplete="off" value="${st.m[key] || ''}" placeholder="${prevOf(key) === null ? '' : numToInput(prevOf(key))}"
           data-n-input="m" data-k="${key}" data-select-on-focus ${focus ? raw('data-autofocus') : ''} aria-label="${label} in cm"><span class="bm-delta" data-delta="${key}">${liveDelta(key, st.m[key] || '', 'cm')}</span></span>`;
  const kgFirst = !measures;
  const dateRow = () => html`
        <div class="bline">
          <label for="bc-date">Datum</label>
          <input class="input num" id="bc-date" type="date" value="${st.date}" max="${today}" data-n-input="date">
        </div>`;
  const kgRow = () => (kgFirst ? html`
        <div class="bkg" style="--len:${len()}">
          <label class="sr-only" for="bc-kg">Gewicht in kg</label>
          <span class="bkg-line"><input class="input num" id="bc-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                 value="${st.kg}" data-autofocus="select" data-select-on-focus data-n-input="kg" placeholder="${kgPlace()}"><span aria-hidden="true">kg</span></span>
          <p class="bc-line"><span>${hintPrev('kg', 'kg')}</span> <span data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span></p>
        </div>` : html`
        <div class="bline">
          <label for="bc-kg">Gewicht <small>${hintPrev('kg', 'kg')} <span data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span></small></label>
          <span class="bline-unit"><input class="input num" id="bc-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                 value="${st.kg}" data-select-on-focus data-n-input="kg" placeholder="${kgPlace()}"><span aria-hidden="true">kg</span></span>
        </div>`);
  const body = () => {
    // auch beim Bearbeiten: Wird das Datum auf einen belegten Tag gestellt, werden beide Check-ins zusammengeführt
    const existing = Nutri.weights.find((x) => x.date === st.date && (!checkin || x.id !== checkin.id)) || null;
    return html`
      <form class="form bcheck" novalidate>
        ${kgFirst ? kgRow() : ''}
        ${existing ? html`<p class="hint">${checkin
          ? 'An diesem Tag gibt es schon einen Check-in. Beim Speichern werden beide zusammengeführt, gleiche Felder ersetzt.'
          : `Für diesen Tag steht schon ${existing.kg !== undefined ? fmtKg(existing.kg, 2) : 'ein Check-in'} da. Neues kommt dazu, nur gleiche Felder werden ersetzt.`}</p>` : ''}

        ${st.showMeasures ? html`
          <fieldset class="bm-fields">
            <legend class="bm-legend">In cm. Lass frei, was du nicht misst.</legend>
            <div class="bm-stage">
              <div class="bm-fig" data-morph-skip>${figureSvg(bodyFigureModel(Nutri.weights, Nutri.profile), { id: 'figm', then: false })}</div>
              <div class="bm-grid">
                <div class="bm-row bm-row--head"><span></span><span class="bm-colhead">entspannt</span><span class="bm-colhead">angespannt</span></div>
                ${BODY_SINGLE.map(([k, label], i) => html`<div class="bm-row"><span class="bm-pname">${label}</span>${mInput(k, label, i === 0 && !kgFirst)}<span></span></div>`)}
                ${BODY_PAIRS.map(([base, label, sided]) => (sided && st.sided ? ['L', 'R'] : ['']).map((side) => {
                  const word = side === 'L' ? 'links' : side === 'R' ? 'rechts' : '';
                  const name = `${label}${word ? ` ${word}` : ''}`;
                  return html`
                    <div class="${cls('bm-row', side === 'R' && 'bm-row--more')}">
                      <span class="bm-pname">${side === 'R' ? html`<small>${word}</small>` : html`${label}${word ? html` <small>${word}</small>` : ''}`}</span>
                      ${mInput(`${base}${side}_r`, `${name} entspannt`)}
                      ${mInput(`${base}${side}_t`, `${name} angespannt`)}
                    </div>`;
                }))}
              </div>
            </div>
            <label class="bline bm-switch">
              <span>Arme und Beine links/rechts getrennt</span>
              <input type="checkbox" class="switch" data-n-input="sided" ${st.sided ? raw('checked') : ''}>
            </label>
          </fieldset>` : ''}
        <div class="blines">
          ${kgFirst ? '' : kgRow()}
          ${dateRow()}
          <div class="bline">
            <label for="bc-note">Notiz</label>
            <input class="input" id="bc-note" type="text" maxlength="80" value="${st.note}" placeholder="z. B. nüchtern" autocomplete="off" data-n-input="note">
          </div>
          ${st.showMeasures ? '' : html`<button type="button" class="bline bline--add" data-n="measures"><span>Auch Maße eintragen</span>${icon('plus')}</button>`}
        </div>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Speichern</button>
        ${checkin ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-n="delete">${icon('trash')}Check-in löschen</button>` : ''}
      </form>`;
  };

  Sheets.open({
    title: checkin ? 'Check-in ändern' : measures ? 'Maße eintragen' : 'Gewicht eintragen',
    subtitle: checkin ? fmtDate(checkin.date, 'full') : '',
    className: st.showMeasures ? 'layer--tall' : '',
    body: body(),
    onClose() { if (unsaved) toastUnsaved(() => openCheckinSheet({ checkin, measures, resume: st })); },
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      // Die Figur zeigt beim Eintragen, wo das Maßband liegt
      el.addEventListener('focusin', (e) => {
        const key = e.target.dataset.nInput === 'm' ? e.target.dataset.k.replace(/[LR]?_[rt]$/, '') : null;
        el.querySelectorAll('.bm-fig .fig-ring').forEach((r) => r.classList.toggle('is-good', r.dataset.ring === key));
      });
      // Live-Differenz ohne komplettes Neuzeichnen (Fokus bleibt im Feld)
      const updDelta = (key, raw0, unit) => {
        const slot = el.querySelector(`[data-delta="${key}"]`);
        if (slot) patch(slot, liveDelta(key, raw0, unit));
      };
      el.addEventListener('input', (e) => {
        const t = e.target;
        const k = t.dataset.nInput;
        unsaved = true;
        if (k === 'kg') { st.kg = t.value; updDelta('kg', t.value, 'kg'); if (kgFirst) t.closest('.bkg').style.setProperty('--len', len()); }
        else if (k === 'note') st.note = t.value;
        else if (k === 'm') { st.m[t.dataset.k] = t.value; updDelta(t.dataset.k, t.value, 'cm'); }
      });
      el.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.nInput === 'date' && isValidIso(t.value)) { st.date = t.value > today ? today : t.value; rerender(); }
        else if (t.dataset.nInput === 'sided') { st.sided = t.checked; st.sidedToggled = true; rerender(); }
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'measures') {
          st.showMeasures = true;
          rerender();
          const f = el.querySelector('[data-k="neck"]') || el.querySelector('[data-k="waist_r"]');
          if (f) f.focus();
        } else if (b.dataset.n === 'delete' && checkin) {
          unsaved = false;
          handle.close();
          Nutri.deleteWeight(checkin.id);
          renderView();
          toast('Check-in gelöscht', { action: { label: 'Rückgängig', run: () => { Nutri.saveWeight(checkin); renderView(); } } });
        }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const fail = (msg, sel) => { errEl.textContent = msg; errEl.hidden = false; haptic('warn'); const f = sel && el.querySelector(sel); if (f) f.focus(); };
        const kgRaw = String(st.kg || '').trim();
        const kg = kgRaw === '' ? null : parseNum(kgRaw);
        if (kgRaw !== '' && (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX)) return fail(`Gewicht: bitte einen Wert zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.`, '#bc-kg');
        const m = {};
        // nur sichtbare Felder übernehmen (Umschalten links/rechts ↔ gemeinsam verwirft die ausgeblendeten)
        const visible = new Set(Array.from(el.querySelectorAll('[data-n-input="m"]')).map((x) => x.dataset.k));
        for (const [k, v] of Object.entries(st.m)) {
          if (!visible.has(k)) continue;
          const rv = String(v || '').trim();
          if (rv === '') continue;
          const cm = parseNum(rv);
          if (cm === null || cm < CM_MIN || cm > CM_MAX) return fail(`${bodyLabel(k)}: bitte einen Wert zwischen ${CM_MIN} und ${CM_MAX} cm eintragen.`, `[data-k="${k}"]`);
          m[k] = cm;
        }
        if (kg === null && !Object.keys(m).length) return fail('Bitte mindestens das Gewicht oder ein Maß eintragen.', '#bc-kg');
        const date = isValidIso(st.date) && st.date <= today ? st.date : today;
        // Bearbeiten: ausgeblendete Felder des alten Check-ins bleiben erhalten, wenn die Maße gar nicht geöffnet wurden
        // Bearbeiten: Was das Formular nicht zeigt, bleibt erhalten – außer der Schalter „links/rechts“ wurde bewusst
        // umgelegt (dann ersetzt die neue Ansicht die alte).
        const keepM = checkin && !(st.showMeasures && st.sidedToggled)
          ? Object.fromEntries(Object.entries(checkin.m || {}).filter(([k]) => !visible.has(k))) : {};
        Nutri.saveWeight({ id: checkin ? checkin.id : uid('bw'), date, kg: kg === null ? undefined : kg, m: { ...keepM, ...m }, note: st.note, createdAt: Date.now() });
        haptic('success');
        unsaved = false;
        handle.close();
        renderView();
        toast(checkin ? 'Check-in gespeichert' : `Check-in gespeichert${kg !== null ? ` · ${fmtKg(kg, 2)}` : ''}`, { type: 'success', duration: 1800 });
      });
    }
  });
}
