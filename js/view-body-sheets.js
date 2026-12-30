/* Körper: Dialoge für Gewicht und Maße (Check-in) und für Gewichtsziele. */

import {
  raw, html, cls, icon, todayIso, isValidIso, parseIso, fmtDate, relativeDay, fmtNum, numToInput, parseNum, clamp, plural, uid, haptic, patch
} from './utils.js';
import { MONTHS } from './constants.js';
import { toast, toastUnsaved, Sheets, amountBox, amountLen, confirmDialog, formSheet, renderView } from './ui.js';
import {
  WEIGHT_MIN, WEIGHT_MAX, CM_MIN, CM_MAX, BODY_SINGLE, BODY_PAIRS, BODY_KEYS, hasSidedMeasures, prevBodyValue,
  WG, weightGoalStatus, weightTrend, weightForecast, fmtKg, fmtForecastSpan, fmtApproxDate, fmtKgRate, forecastHint,
  bodyFigureModel, smoothPath, mergeCheckins
} from './body-logic.js';
import { figureShapes } from './heatmap.js';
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
/** Wo das Maßband liegt: Höhe in der Figur (Feld 160 × 398), am Rumpf (mit Beinen) oder an den Armen. */
const FIGURE_RINGS = {
  body: [['neck', 56], ['shoulders', 79], ['chest', 102], ['waist', 151], ['hip', 192], ['thigh', 228], ['calf', 318]],
  arms: [['arm', 118], ['forearm', 158]]
};
const FIG = { cx: 80, view: '0 2 160 394', area: 'x="-20" y="-8" width="200" height="414"' };
/** Für welche Maße die gezeichnete Figur steht (cm), bei 178 cm Körpergröße. */
const FIG_CM = { height: 178, neck: 39, shoulders: 116, chest: 100, waist: 85, hip: 98, arm: 33, forearm: 27.5, thigh: 56, calf: 37 };
/** Mitte von Arm und Bein je Höhe: Abstand zur Körpermitte. Darum herum werden sie breiter oder schmaler. */
const ARM_AXIS = [[70, 47], [98, 50], [132, 53], [158, 59], [178, 64], [200, 69]];
const LEG_AXIS = [[200, 20], [242, 20], [290, 19], [320, 19.6], [354, 16.5], [392, 16]];
/** Zwischenwert einer Reihe [Höhe, Wert]. */
const between = (list, y) => {
  if (y <= list[0][0]) return list[0][1];
  const i = list.findIndex(([h]) => h >= y);
  if (i < 0) return list[list.length - 1][1];
  const [[h0, v0], [h1, v1]] = [list[i - 1], list[i]];
  return v0 + ((v1 - v0) * (y - h0)) / (h1 - h0);
};
/** Stützpunkte eines Pfads aus smoothPath: der Anfang und das Ende jedes Bogens. */
const anchors = (d) => d.slice(1).replace('Z', '').split('C').map((c) => c.trim().split(/[\s,]+/).slice(-2).map(Number)).slice(0, -1);

/**
 * Dieselbe Figur wie im Fortschritt (Umriss aus figureShapes), behutsam nach den Umfängen verformt (use: 'draw' | 'start').
 * Kleine Änderungen zeigen sich in echter Größe, sehr andere Körper nur gedämpft. Die linke Körperseite liegt im Bild rechts.
 */
function figureShape(model, use = 'draw') {
  const [armA, armB, torso, head] = figureShapes().base.map(anchors);
  const soft = (cm, id) => 1 + 0.24 * Math.tanh((cm / model.heightCm / (FIG_CM[id] / FIG_CM.height) - 1) / 0.24);
  const f = Object.fromEntries(Object.keys(model.parts).map((id) => [id, soft(model.parts[id][use], id)]));
  const side = (sd) => {
    const limb = (id) => soft(model.sides[id][sd][use], id);
    const [arm, fore, thigh, calf] = ['arm', 'forearm', 'thigh', 'calf'].map(limb);
    // Der Arm rückt mit Schulter und Brust nach außen und der Schulteransatz mit ihm, so bleibt dazwischen keine Kerbe
    const out = Math.max(26 * (f.shoulders - 1) + 14 * (f.chest - 1), 41 * (f.chest - 1) - 1);
    const top = 1 + out / 40;
    const trunk = [[46, 1], [52, f.neck], [60, f.neck], [68, top], [78, top], [99, f.chest], [116, f.chest], [147, f.waist], [158, f.waist], [192, f.hip], [212, f.hip]];
    const leg = [[212, thigh], [262, thigh], [288, (thigh + calf + 1) / 3], [308, calf], [330, calf], [368, 1 + (calf - 1) * 0.4], [382, 1]];
    const armW = [[70, 1], [96, arm], [128, arm], [146, fore], [164, fore], [192, 1 + (fore - 1) * 0.35], [204, 1]];
    const outAt = (y) => out + 5 * (between(armW, y) - 1);
    const legX = (x, y) => { const s = between(leg, y); return Math.max(0.6, between(LEG_AXIS, y) + (x - between(LEG_AXIS, y)) * s + 9 * (s - 1)); };
    const trunkX = (x, y) => {
      if (x < 0.05) return 0;
      if (y <= 196) return x * between(trunk, y);
      const m = Math.min(1, (y - 196) / 26);
      return x * between(trunk, y) * (1 - m) + legX(x, y) * m;
    };
    return { trunkX, armX: (x, y) => between(ARM_AXIS, y) + (x - between(ARM_AXIS, y)) * between(armW, y) + outAt(y), arm, fore, thigh, calf, outAt };
  };
  const [L, R] = [side('L'), side('R')];
  const bend = (pts, how) => smoothPath(pts.map(([x, y]) => (x >= FIG.cx ? [FIG.cx + L[how](x - FIG.cx, y), y] : [FIG.cx - R[how](FIG.cx - x, y), y])), true);
  const arc = (x, y, wide, bow) => `M${(x - wide).toFixed(1)} ${(y - bow).toFixed(1)}Q${x.toFixed(1)} ${(y + bow).toFixed(1)} ${(x + wide).toFixed(1)} ${(y - bow).toFixed(1)}`;
  const y = Object.fromEntries(Object.values(FIGURE_RINGS).flat());
  // Bänder: über den Rumpf ein Bogen, an Armen und Beinen einer je Seite. Der Umriss schneidet sie passend ab
  const mid = (id, wide, bow) => arc(FIG.cx, y[id], wide * f[id] + 4, bow);
  const both = (fn) => fn(L, 1) + fn(R, -1);
  const legBand = (id, wide, bow) => both((h, sg) => arc(FIG.cx + sg * h.trunkX(between(LEG_AXIS, y[id]), y[id]), y[id], wide * h[id], bow));
  const armBand = (id, wide, bow) => both((h, sg) => arc(FIG.cx + sg * h.armX(between(ARM_AXIS, y[id]), y[id]), y[id], wide, bow));
  return {
    arms: [bend(armA, 'armX'), bend(armB, 'armX')], trunk: bend(torso, 'trunkX'), head: smoothPath(head, true),
    rings: {
      neck: mid('neck', 9, 1.6), shoulders: mid('shoulders', 60, 5), chest: mid('chest', 42, 4), waist: mid('waist', 30, 3.5), hip: mid('hip', 37, 4),
      thigh: legBand('thigh', 17, 2.6), calf: legBand('calf', 12, 2), arm: armBand('arm', 13, 2), forearm: armBand('forearm', 13, 1.8)
    }
  };
}

/**
 * Figur nach den Maßen: dunkel mit feiner Kante wie im Fortschritt. An jeder Messstelle liegt ein Band; was sich gut verändert hat (better),
 * leuchtet und strahlt weich nach oben und unten aus. shown: Messstellen mit Band. id trennt die Verläufe, wenn Seite und Fenster zugleich eine Figur zeigen.
 */
export function figureSvg(model, { better = new Set(), shown = null, id = 'fig', then = true } = {}) {
  const g = figureShape(model);
  const g0 = then && model.changed ? figureShape(model, 'start') : null;
  const draw = (list) => list.map((d) => `<path d="${d}"/>`).join('');
  const all = (q) => draw([...q.arms, q.trunk, q.head]);
  // Nur der äußere Umriss: alles Innere ist ausgeblendet, so bleibt an der Schulter keine Naht. Gestrichelt nur, wo der Umriss von heute abweicht
  const mask = (name, q, more = '') => `<mask id="${id}-${name}" maskUnits="userSpaceOnUse" ${FIG.area}><rect ${FIG.area} fill="#fff"/><g fill="#000">${all(q)}</g>${more}</mask>`;
  // Schein um die leuchtenden Bänder: ein Verlauf je Rumpf und Armen, Glocke um jedes Band
  const glow = (where) => {
    const lit = Object.entries(FIGURE_RINGS).flatMap(([w, l]) => l.filter(([k]) => better.has(k) && (w === where || k === 'shoulders'))).map(([, y]) => y);
    const at = [...new Set([...Array.from({ length: 101 }, (_, i) => i * 4), ...lit])].sort((a, b) => a - b);
    const stops = lit.length ? at.map((y) => { const o = Math.max(...lit.map((v) => Math.exp(-(((y - v) / 7.5) ** 2)))); return `<stop offset="${(y / 400).toFixed(4)}" stop-opacity="${Number(o.toFixed(2))}"/>`; }).join('') : '';
    return `<linearGradient id="${id}-${where}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="400">${stops}</linearGradient>`;
  };
  const rings = (where) => FIGURE_RINGS[where].filter(([k]) => !shown || shown.has(k)).map(([k]) => `<g clip-path="url(#${id}-${k === 'shoulders' ? 'all' : where === 'arms' ? 'limbs' : 'trunk'})"><path class="fig-ring${better.has(k) ? ' is-good' : ''}" data-ring="${k}" d="${g.rings[k]}"/></g>`).join('');
  const zones = Object.values(FIGURE_RINGS).flat().some(([k]) => better.has(k));
  return raw(`<svg class="fig" viewBox="${FIG.view}" role="img" aria-label="Figur nach deinen Maßen${zones ? ', leuchtend, was sich gut verändert hat' : ''}${g0 ? ', gestrichelt der Stand vom ersten Check-in' : ''}"><defs>`
    + `<clipPath id="${id}-trunk"><path d="${g.trunk}"/></clipPath><clipPath id="${id}-limbs">${draw(g.arms)}</clipPath><clipPath id="${id}-all">${draw([...g.arms, g.trunk])}</clipPath>`
    + `${glow('body')}${glow('arms')}${mask('now', g)}${g0 ? mask('then', g0, `<g class="fig-near">${all(g)}</g>`) : ''}</defs>`
    // Erst die Arme mit ihrem Schein, darüber der Rumpf: das Schulterband läuft ohne Bruch über beide
    + `<g class="fig-base">${draw(g.arms)}</g>${zones ? `<rect class="fig-zone" ${FIG.area} fill="url(#${id}-arms)" clip-path="url(#${id}-limbs)"/>` : ''}`
    + `<g class="fig-base">${draw([g.trunk])}</g>${zones ? `<rect class="fig-zone" ${FIG.area} fill="url(#${id}-body)" clip-path="url(#${id}-trunk)"/>` : ''}`
    + `<g mask="url(#${id}-now)"><g class="fig-line">${draw([...g.arms, g.trunk])}</g></g>${g0 ? `<g mask="url(#${id}-then)"><g class="fig-start">${all(g0)}</g></g>` : ''}`
    + `${rings('body')}${rings('arms')}<g class="fig-base fig-head">${draw([g.head])}</g></svg>`);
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
          <p class="hint"><b>Quelle:</b> Hall u. a., The Lancet 2011, 378: 826 bis 837, Grundlage des Body Weight Planner der US-Gesundheitsinstitute (NIH).</p>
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
          <p class="wg-now"><span>${s.currentKg !== null ? fmtNum(s.currentKg, 2) : '–'}</span> kg</p>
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
        hint: '' }],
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
  const lastLimbs = list.slice().reverse().find((c) => c.m && Object.keys(c.m).some((k) => BODY_PAIRS.some(([base, , sided]) => sided && k.startsWith(base))));
  let unsaved = Boolean(resume);
  const st = resume || {
    date: checkin ? checkin.date : today,
    kg: checkin && checkin.kg !== undefined ? numToInput(checkin.kg) : '',
    note: checkin ? checkin.note || '' : '',
    m: Object.fromEntries(Object.entries((checkin && checkin.m) || {}).map(([k, v]) => [k, numToInput(v)])),
    sided: hasSidedMeasures((checkin || lastLimbs || {}).m),
    showMeasures: Boolean(measures || (checkin && checkin.m))
  };
  const prevOf = (key) => prevBodyValue(Nutri.weights, st.date, key);
  // Der andere Check-in am gewählten Tag (auch beim Bearbeiten: Ein belegtes Datum führt beide zusammen)
  const sameDay = () => Nutri.weights.find((x) => x.date === st.date && (!checkin || x.id !== checkin.id)) || null;
  // Vorschlag und Plus/Minus starten beim Wert dieses Tages; der Unterschied rechnet weiter gegen den Tag davor
  const startOf = (key) => { const c = sameDay(); return (key === 'kg' ? c?.kg : c?.m?.[key]) ?? prevOf(key); };
  const hintPrev = (key, unit) => {
    const p = prevOf(key);
    return p === null ? '' : `davor ${fmtNum(p, unit === 'kg' ? 2 : 1)}`;
  };
  const liveDelta = (key, raw0, unit) => {
    const v = parseNum(raw0);
    const p = prevOf(key);
    return v === null || p === null ? '' : deltaChip(v - p, unit, deltaKind(key));
  };
  const kgPlace = () => (startOf('kg') === null ? '0,0' : fmtNum(startOf('kg'), 2));
  const mInput = (key, label, focus = false) => html`
    <span class="bm-cell"><input class="input num bm-in" type="text" inputmode="decimal" autocomplete="off" value="${st.m[key] || ''}" placeholder="${startOf(key) === null ? '' : numToInput(startOf(key))}"
           data-n-input="m" data-k="${key}" data-select-on-focus ${focus ? raw('data-autofocus') : ''} aria-label="${label} in cm"><span class="bm-delta" data-delta="${key}">${liveDelta(key, st.m[key] || '', 'cm')}</span></span>`;
  const kgFirst = !measures;
  const dateRow = () => html`
        <div class="bline">
          <label for="bc-date">Datum</label>
          <input class="input num" id="bc-date" type="date" value="${st.date}" max="${today}" data-n-input="date">
        </div>`;
  const kgRow = () => (kgFirst ? html`
        <div class="bkg">
          ${amountBox({ id: 'bc-kg', label: 'Gewicht in kg', value: st.kg, unit: 'kg', input: 'kg', step: 0.1, placeholder: kgPlace(), stepLabel: '0,1 kg' })}
          <p class="bc-line"><span>${hintPrev('kg', 'kg')}</span> <span data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span></p>
        </div>` : html`
        <div class="bline">
          <label for="bc-kg">Gewicht <small>${hintPrev('kg', 'kg')} <span data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span></small></label>
          <span class="bline-unit"><input class="input num" id="bc-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                 value="${st.kg}" data-select-on-focus data-n-input="kg" placeholder="${kgPlace()}"><span aria-hidden="true">kg</span></span>
        </div>`);
  const body = () => {
    const existing = sameDay();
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
        if (k === 'kg') { st.kg = t.value; updDelta('kg', t.value, 'kg'); if (kgFirst) t.closest('.amt').style.setProperty('--len', amountLen(t.value, kgPlace())); }
        else if (k === 'note') st.note = t.value;
        else if (k === 'm') { st.m[t.dataset.k] = t.value; updDelta(t.dataset.k, t.value, 'cm'); }
      });
      el.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.nInput === 'date' && isValidIso(t.value)) { st.date = t.value > today ? today : t.value; rerender(); }
        else if (t.dataset.nInput === 'sided') { st.sided = t.checked; rerender(); }
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'step') {
          // Leeres Feld: ab dem letzten Gewicht weiterzählen, ohne jedes Gewicht erst eines tippen
          const now = parseNum(st.kg) ?? startOf('kg');
          if (now === null) { el.querySelector('#bc-kg').focus(); return; }
          st.kg = numToInput(clamp(Math.round((now + Number(b.dataset.d)) * 100) / 100, WEIGHT_MIN, WEIGHT_MAX));
          unsaved = true;
          el.querySelector('#bc-kg').value = st.kg;
          el.querySelector('.amt').style.setProperty('--len', amountLen(st.kg));
          updDelta('kg', st.kg, 'kg');
          haptic();
        } else if (b.dataset.n === 'measures') {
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
        // Was das Formular gerade nicht zeigt (links/rechts ↔ gemeinsam), bleibt erhalten und weicht nur, wo in der
        // Ansicht für dasselbe Körperteil ein Wert steht. Dieselbe Regel wie bei zwei Check-ins am selben Tag
        const hidden = Object.fromEntries(Object.entries(st.m).filter(([k]) => !visible.has(k)));
        const all = mergeCheckins({ date, m: hidden }, { date, m })?.m || {};
        Nutri.saveWeight({ id: checkin ? checkin.id : uid('bw'), date, kg: kg === null ? undefined : kg, m: all, note: st.note, createdAt: Date.now() });
        haptic('success');
        unsaved = false;
        handle.close();
        renderView();
        toast(checkin ? 'Check-in gespeichert' : `Check-in gespeichert${kg !== null ? ` · ${fmtKg(kg, 2)}` : ''}`, { type: 'success', duration: 1800 });
      });
    }
  });
}
