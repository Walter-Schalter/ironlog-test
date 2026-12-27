/* Statistik › Körper: Gewicht, Ziele, Check-ins, Figur, Verbrauch. */

import { MONTHS_SHORT } from './constants.js';
import {
  esc, raw, html, cls, icon, todayIso, isValidIso, addDays, dayIndex, fmtDate, relativeDay, fmtNum, numToInput,
  parseNum, clamp, meanOf, plural, uid, haptic, patch
} from './utils.js';
import { computeMuscleHeatmap, renderHeatmapCard } from './heatmap.js';
import { S } from './state.js';
import {
  toast, Sheets, confirmDialog, formSheet, switchTab, renderView, emptyState, isFoldOpen
} from './ui.js';
import { Actions, Changes } from './registry.js';
import { toggleFold } from './view-history.js';
import { sumEntries } from './nutrition-logic.js';
import {
  WEIGHT_MIN, WEIGHT_MAX, CM_MIN, CM_MAX, BODY_SINGLE, BODY_PAIRS, hasSidedMeasures, BODY_KEYS, kgList,
  prevBodyValue, checkinDeltas, latestBodyValues, weightStats, weightGoalStatus, weightTrend, weightForecast,
  fmtForecastSpan, fmtApproxDate, fmtKgRate, forecastHint, FIGURE_LIMBS, bodyFigureModel, FIGURE_CLASSES,
  bodyFigureZones, bodyFigureGeometry, estimateTdee
} from './body-logic.js';
import { Nutri } from './nutrition-store.js';

/* ---------- Statistik › Körper: Gewicht, Umfänge, Verbrauch -------------------------------
   Check-ins mit Gewicht und/oder Umfängen (alle Felder optional). Form-Fotos werden bewusst NICHT
   gespeichert – weder in der Datenbank noch im Backup (Speicher und Backups bleiben schlank).
   ------------------------------------------------------------------------------------------ */
export const fmtKg = (v, d = 1) => `${fmtNum(Math.round(v * Math.pow(10, d)) / Math.pow(10, d), d)} kg`;
const fmtSignedKg = (v) => `${v > 0.005 ? '+' : v < -0.005 ? '−' : '±'}${fmtNum(Math.abs(Math.round(v * 10) / 10), 1)} kg`;
/** Veränderung mit Vorzeichen und fester Nachkommastelle: +0,6 cm · −0,8 kg · ±0,0 cm */
const fmtDelta = (v, unit) => {
  const r = Math.round(Math.abs(v) * 10) / 10;
  const sign = r === 0 ? '±' : v > 0 ? '+' : '−';
  return `${sign}${r.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`;
};
const MUSCLE_BASES = ['shoulders', 'chest', 'arm', 'forearm', 'thigh', 'calf'];
/** 'muscle' für Schultern/Brust/Arme/Beine (auch L/R, entspannt/angespannt), sonst 'fat'. */
const deltaKind = (key) => (MUSCLE_BASES.some((b) => String(key).startsWith(b)) ? 'muscle' : 'fat');
/** Delta-Klasse: fat → Abnahme grün, Zunahme gelb · muscle → Zunahme grün, Abnahme gedämpft */
const deltaClass = (v, kind = 'fat') => (v > 0.04 ? (kind === 'muscle' ? 'is-good' : 'is-up') : v < -0.04 ? (kind === 'muscle' ? 'is-muted' : 'is-down') : '');
const deltaChip = (v, unit, kind = 'fat') => (v === null || v === undefined ? '' : html`<i class="${cls('bdelta', deltaClass(v, kind))}">${fmtDelta(v, unit)}</i>`);
const bodyLabel = (key) => (key === 'kg' ? 'Gewicht' : (BODY_KEYS.find((f) => f.key === key) || { label: key }).label);

function nutriKcalByDate() {
  const m = new Map();
  for (const [date, list] of Nutri.byDate()) if (list.length) m.set(date, sumEntries(list).kcal);
  return m;
}

/** Kleiner Verlauf der letzten 8 Wochen: Messpunkte + gleitender 7-Tage-Schnitt. */
function weightSparkMarkup(all, today) {
  const pts = kgList(all).filter((w) => w.date >= addDays(today, -55));
  if (pts.length < 2) return '';
  const W = 320;
  const H = 64;
  const x0 = dayIndex(pts[0].date);
  const x1 = dayIndex(today);
  const ys = pts.map((p) => p.kg);
  const lo = Math.min(...ys) - 0.3;
  const hi = Math.max(...ys) + 0.3;
  const X = (d) => 4 + ((dayIndex(d) - x0) / Math.max(1, x1 - x0)) * (W - 8);
  const Y = (v) => 6 + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (H - 12);
  const avgPath = pts.map((p, i) => {
    const win = pts.filter((q) => q.date <= p.date && q.date >= addDays(p.date, -6)).map((q) => q.kg);
    return `${i ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(meanOf(win)).toFixed(1)}`;
  }).join('');
  const dots = pts.map((p) => `<circle class="nw-dot" cx="${X(p.date).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="2.4"/>`).join('');
  return raw(`<svg class="nw-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf der letzten 8 Wochen"><path class="nw-avg" d="${avgPath}"/>${dots}</svg>`);
}

/** Umfänge eines Check-ins (oder des jüngsten Stands) gruppiert: Name · entspannt · angespannt */
function bodyMeasureRows(values, deltas) {
  const cell = (key) => {
    const v = values[key];
    if (v === undefined || v === null) return html`<span class="bm-cell is-empty">–</span>`;
    return html`<span class="bm-cell num"><b>${fmtNum(v, 1)}</b>${deltaChip(deltas ? deltas[key] : null, 'cm', deltaKind(key))}</span>`;
  };
  const rows = [];
  for (const [k, label] of BODY_SINGLE) {
    if (values[k] !== undefined) rows.push(html`<div class="bm-row bm-row--single"><span class="bm-name">${label}</span>${cell(k)}</div>`);
  }
  for (const [base, label, sided] of BODY_PAIRS) {
    for (const side of sided ? ['', 'L', 'R'] : ['']) {
      const kr = `${base}${side}_r`;
      const kt = `${base}${side}_t`;
      if (values[kr] === undefined && values[kt] === undefined) continue;
      rows.push(html`<div class="bm-row"><span class="bm-name">${label.replace(/schenkel$/, '\u00ADschenkel')}${side ? html`<small>${side === 'L' ? 'links' : 'rechts'}</small>` : ''}</span>${cell(kr)}${cell(kt)}</div>`);
    }
  }
  if (!rows.length) return '';
  const hasPairs = BODY_PAIRS.some(([base, , sided]) => (sided ? ['', 'L', 'R'] : ['']).some((sd) => values[`${base}${sd}_r`] !== undefined || values[`${base}${sd}_t`] !== undefined));
  return html`
    <div class="bm-table">
      ${hasPairs ? html`<div class="bm-row bm-head"><span></span><span>entspannt</span><span>angespannt</span></div>` : ''}
      ${rows}
    </div>`;
}

export function bodyMarkup() {
  const today = todayIso();
  const list = Nutri.weights;
  if (!Nutri.loaded) return html`<div class="card">${emptyState({ iconName: 'alert', title: 'Körperdaten nicht erreichbar', text: 'Bitte die App neu starten.' })}</div>`;
  const st = weightStats(list, today);
  const tdee = estimateTdee(list, nutriKcalByDate(), today, S.sessions, Nutri.profile);
  const latest = latestBodyValues(list);
  const measureValues = {};
  const measureDeltas = {};
  for (const [k, v] of Object.entries(latest)) { if (k !== 'kg') { measureValues[k] = v.value; measureDeltas[k] = v.delta; } }
  const newest = list.slice().reverse();
  const limit = S.ui.body.limit;
  const shown = newest.slice(0, limit);

  const kpis = html`
    <div class="tiles bkpi">
      <button type="button" class="tile tile--btn" data-act="weight-goals" data-key="tile-weight">
        <span class="tile-label">Gewicht${icon('chevron-right', 'tile-go')}</span>
        <span class="tile-value num">${latest.kg ? fmtNum(latest.kg.value, 1) : '–'}<small>kg</small></span>
        <span class="tile-note num">${latest.kg
          ? html`${deltaChip(latest.kg.delta, 'kg')} ${relativeDay(latest.kg.date) ? relativeDay(latest.kg.date).toLowerCase() : fmtDate(latest.kg.date, 'short')}`
          : 'noch kein Wert'}</span>
        ${weightGoalTileMarkup(weightGoalView(today))}
      </button>
      <div class="tile">
        <p class="tile-label">${tdee.ok && tdee.trendKg !== null ? 'Trendgewicht' : 'Ø 7 Tage'}</p>
        <p class="tile-value num">${tdee.ok && tdee.trendKg !== null ? fmtNum(tdee.trendKg, 1) : st && st.avg7 !== null ? fmtNum(Math.round(st.avg7 * 10) / 10, 1) : '–'}<small>kg</small></p>
        <p class="tile-note num">${tdee.ok && tdee.slopePerWeek !== null ? `Trend ${fmtSignedKg(tdee.slopePerWeek)}/Woche`
          : st && st.trendPerWeek !== null ? `Trend ${fmtSignedKg(st.trendPerWeek)}/Woche` : 'Trend ab 3 Messungen'}</p>
      </div>
    </div>`;

  return html`
    <section class="card card-pad bbody" aria-label="Körper">
      ${kpis}
      ${weightSparkMarkup(list, today)}
      ${energyTileMarkup(tdee, 'btdee')}
      <div class="bprofile">
        <label class="input-unit bprofile-h"><input class="input num" type="number" inputmode="numeric" min="120" max="230" step="1" placeholder="Größe" aria-label="Körpergröße in cm" data-change="body-height" data-key="bp-h" value="${Nutri.profile.heightCm !== null ? String(Nutri.profile.heightCm) : ''}"><span>cm</span></label>
        <div class="select-wrap">
          <select class="input bprofile-s" aria-label="Geschlecht" data-change="body-sex" data-key="bp-s">
            <option value="" ${Nutri.profile.sex ? '' : raw('selected')}>Geschlecht –</option>
            <option value="m" ${Nutri.profile.sex === 'm' ? raw('selected') : ''}>männlich</option>
            <option value="w" ${Nutri.profile.sex === 'w' ? raw('selected') : ''}>weiblich</option>
          </select>
          ${icon('chevron-down', 'select-chevron')}
        </div>
      </div>
      <button type="button" class="${cls('info-btn info-btn--row', S.ui.body.info && 'is-open')}" data-act="body-info" aria-expanded="${S.ui.body.info ? 'true' : 'false'}">${icon('info')}<span>So wird gerechnet</span></button>
      ${S.ui.body.info ? html`
        <div class="binfo">
          ${tdee.ok && tdee.anchor ? html`<p class="hint bnote num">Grundumsatz ≈ ${fmtNum(tdee.anchor.bmr, 0)} kcal ${tdee.anchor.method === 'katch' ? `(Katch-McArdle · KFA ${fmtNum(tdee.anchor.bodyFat, 1)} %, Navy/RFM)` : '(Mifflin-St Jeor)'}</p>` : ''}
          <p class="hint bnote">Berechnet aus deiner gesamten Kalorienbilanz und dem Gewichtsverlauf (7.700 kcal ≈ 1 kg) – Ausreißer durch unterschiedliche Wiegezeiten werden automatisch gedämpft. Deine Ernährungsziele bleiben unverändert.</p>
        </div>` : ''}
    </section>

    <button type="button" class="btn btn--primary btn--lg btn--block" data-act="body-checkin">${icon('plus')}Neuer Check-in</button>

    ${Object.keys(measureValues).length ? (() => {
      const bmOpen = isFoldOpen('body-measures');
      const bmCount = Object.keys(measureValues).length;
      return html`
        <section class="card" aria-labelledby="bm-title">
          <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="body-measures" aria-expanded="${bmOpen ? 'true' : 'false'}" aria-controls="fold-body-measures">
            <span class="fold-btn-text">
              <h2 class="card-title" id="bm-title">Aktuelle Maße</h2>
              <p class="card-sub">${bmOpen ? 'cm · zum letzten Messwert' : `${plural(bmCount, 'Messwert', 'Messwerte')} · cm · Antippen zum Öffnen`}</p>
            </span>
            ${icon('chevron-down', 'fold-chevron')}
          </button>
          ${bmOpen ? html`<div class="card-body fold-body-tight" id="fold-body-measures">${bodyMeasureRows(measureValues, measureDeltas)}</div>` : ''}
        </section>`;
    })() : ''}

    ${newest.length ? html`
      <section class="card nlog-card" aria-labelledby="bh-title">
        <button type="button" class="card-head bh-toggle" data-act="body-list-toggle" aria-expanded="${S.ui.body.listOpen ? 'true' : 'false'}" aria-controls="bh-list">
          <div><h2 class="card-title" id="bh-title">Check-ins</h2><p class="card-sub">${plural(newest.length, 'Eintrag', 'Einträge')}${S.ui.body.listOpen ? ' · Antippen für Details' : ` · zuletzt ${fmtDate(newest[0].date, 'short')}`}</p></div>
          ${icon('chevron-down', 'bh-chevron')}
        </button>
        ${S.ui.body.listOpen ? html`
        <div class="nlog-list" id="bh-list">
          ${shown.map((c) => {
            const open = S.ui.body.open.has(c.id);
            const d = checkinDeltas(list, c);
            const mCount = c.m ? Object.keys(c.m).length : 0;
            const [, mm, dd] = c.date.split('-');
            return html`
              <div class="${cls('log nlog', open && 'is-open')}" data-key="${c.id}">
                <button type="button" class="log-head" data-act="body-toggle" data-id="${c.id}" aria-expanded="${open ? 'true' : 'false'}">
                  <span class="log-date"><b class="num">${Number(dd)}</b><i>${MONTHS_SHORT[Number(mm) - 1]}</i></span>
                  <span class="log-main">
                    <span class="log-title"><span class="num">${c.kg !== undefined ? fmtKg(c.kg, 2) : 'Nur Maße'}</span>${c.kg !== undefined ? deltaChip(d.kg, 'kg') : ''}</span>
                    <span class="log-sub">${[relativeDay(c.date) || fmtDate(c.date, 'day'), mCount ? plural(mCount, 'Maß', 'Maße') : '', c.note || ''].filter(Boolean).join(' · ')}</span>
                  </span>
                  ${icon('chevron-down', 'log-chevron')}
                </button>
                <div class="log-body-wrap" ${open ? '' : raw('inert')}>
                  <div class="log-body">
                    ${mCount ? bodyMeasureRows(c.m, d) : html`<p class="hint" style="margin:0 14px">Keine Umfänge bei diesem Check-in.</p>`}
                    <button type="button" class="btn btn--tonal" data-act="body-edit" data-id="${c.id}">${icon('pencil')}Bearbeiten</button>
                  </div>
                </div>
              </div>`;
          })}
        </div>
        ${newest.length > shown.length ? html`<button type="button" class="btn btn--ghost btn--block" data-act="body-more">${plural(newest.length - shown.length, 'weiterer Check-in', 'weitere Check-ins')} anzeigen</button>` : ''}` : ''}
      </section>
      ${bodyVisualizationMarkup(today)}` : html`
      <div class="card">${emptyState({
        iconName: 'target', title: 'Noch keine Check-ins',
        text: 'Trag dein Gewicht und auf Wunsch Umfänge ein – alle Felder sind optional. Morgens nur kurz wiegen reicht.'
      })}</div>
      ${bodyHeatmapSection(today)}`}`;
}

function bodyVisualizationMarkup(today) {
  const viz = S.ui.body.viz || 'figure';
  const open = isFoldOpen('body-viz');
  const vizLabel = viz === 'heatmap' ? 'Heatmap' : 'Figur';
  const model = bodyFigureModel(Nutri.weights, Nutri.profile);
  const kgText = model.kg ? fmtKg(model.kg.value, 1) : '';
  const sub = open
    ? (viz === 'heatmap' ? 'Volumen nach Muskelgruppe' : 'Silhouette & Umfänge')
    : `Figur & Heatmap${kgText ? ` · ${kgText}` : ''} · Antippen zum Öffnen`;
  return html`
    <section class="card" aria-labelledby="body-viz-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="body-viz" aria-expanded="${open ? 'true' : 'false'}" aria-controls="fold-body-viz">
        <span class="fold-btn-text">
          <h2 class="card-title" id="body-viz-title">Körper-Analyse</h2>
          <p class="card-sub">${sub}</p>
        </span>
        <span class="fold-toggle-end">
          <span class="badge">${vizLabel}</span>
          ${icon('chevron-down', 'fold-chevron')}
        </span>
      </button>
      ${open ? html`
        <div class="card-body fold-viz-body" id="fold-body-viz">
          <div class="body-viz-switch" role="group" aria-label="Darstellung wählen" style="--seg-n:2;--seg-i:${viz === 'heatmap' ? 1 : 0}">
            <button type="button" class="${cls('body-viz-btn', viz === 'figure' && 'is-active')}" data-act="body-viz" data-v="figure">Figur</button>
            <button type="button" class="${cls('body-viz-btn', viz === 'heatmap' && 'is-active')}" data-act="body-viz" data-v="heatmap">Muskel-Heatmap</button>
          </div>
          ${viz === 'heatmap' ? bodyHeatmapSection(today, { embedded: true }) : bodyFigureMarkup({ inStats: true, embedded: true })}
        </div>` : ''}
    </section>`;
}

function bodyHeatmapSection(today = todayIso(), { embedded = false } = {}) {
  const data = computeMuscleHeatmap({
    sessions: S.sessions,
    exercises: S.exercises,
    machines: S.machines,
    volumeTargets: S.volumeTargets,
    today,
    range: S.ui.body.hmRange || 'week'
  });
  const card = renderHeatmapCard(data, { range: S.ui.body.hmRange || 'week', selectedId: S.ui.body.hmMuscle || 'Brust' });
  if (embedded) {
    return html`
      <div class="nsec-head" style="margin-bottom:8px">
        <h3 class="card-title" id="hm-title">Muskel-Heatmap</h3>
      </div>
      ${card}`;
  }
  const open = isFoldOpen('body-viz');
  return html`
    <section class="card" aria-labelledby="hm-title">
      <button type="button" class="card-head fold-toggle" data-act="fold-card" data-fold="body-viz" aria-expanded="${open ? 'true' : 'false'}" aria-controls="fold-body-viz">
        <span class="fold-btn-text">
          <h2 class="card-title" id="hm-title">Muskel-Heatmap</h2>
          <p class="card-sub">${open ? 'Trainierte Muskelgruppen im Überblick' : 'Volumen nach Muskelgruppe · Antippen zum Öffnen'}</p>
        </span>
        ${icon('chevron-down', 'fold-chevron')}
      </button>
      ${open ? html`<div class="card-body fold-viz-body" id="fold-body-viz">${card}</div>` : ''}
    </section>`;
}

/* ---------- Gewichtsziele: Kachel-Zusatz und ausführliche Ansicht ---------------------------- */
/** Stand, Trend und Prognosen für die Anzeige (Kachel und Sheet rechnen identisch). */
function weightGoalView(today = todayIso()) {
  const status = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
  const trend = weightTrend(Nutri.weights, today);
  const fc = (step) => weightForecast(trend, step.kg, today, status.dir);
  const target = status.steps.find((x) => x.kind === 'target') || null;
  return { today, status, trend, fc, nextFc: status.next ? fc(status.next) : null, target, finalFc: target && !status.reached ? fc(target) : null };
}

/** Kompakt in der Kachel „Gewicht“: nächstes (Zwischen-)Ziel, Restabstand, ungefähre Restzeit. */
function weightGoalTileMarkup(v) {
  const s = v.status;
  if (!s.hasTarget) return html`<span class="tgoal tgoal--empty">${icon('target')}Ziel festlegen</span>`;
  if (s.reached) return html`<span class="tgoal"><span class="tgoal-kg">${icon('check-circle')}${fmtKg(s.targetKg)} erreicht</span></span>`;
  const n = s.next;
  const when = v.nextFc.status === 'ok' ? fmtForecastSpan(v.nextFc.days) : forecastHint(v.nextFc, v.trend).short;
  return html`
    <span class="tgoal">
      ${s.progress !== null ? html`<span class="tgoal-bar" aria-hidden="true"><i style="width:${Math.round(s.progress * 100)}%"></i></span>` : ''}
      <span class="tgoal-kg">${icon(n.kind === 'target' ? 'flag' : 'target')}<span class="sr-only">${n.kind === 'target' ? 'Zielgewicht' : 'Nächstes Zwischenziel'} </span>${fmtKg(n.kg)}</span>
      ${n.restKg !== null ? html`<span class="num">noch ${fmtKg(n.restKg)}</span>` : ''}
      <span>${when}</span>
    </span>`;
}

function openWeightGoals() {
  const today = todayIso();
  const st = { info: false };

  const body = () => {
    const v = weightGoalView(today);
    const s = v.status;
    const info = html`
      <button type="button" class="${cls('info-btn info-btn--row', st.info && 'is-open')}" data-n="info" aria-expanded="${st.info ? 'true' : 'false'}">${icon('info')}<span>So wird gerechnet</span></button>
      ${st.info ? html`
        <div class="binfo wg-info">
          <p class="hint"><b>Trend:</b> Gewichts-Check-ins der letzten 28 Tage, zuerst exponentiell geglättet (10 % je Tag – das Verfahren aus „The Hacker’s Diet“), damit Wasserschwankungen nicht durchschlagen. Die Rate in kg pro Woche ist die Steigung der Ausgleichsgeraden durch die geglätteten Werte. Nötig sind mindestens 5 Check-ins über 10 Tage.</p>
          <p class="hint"><b>Prognose:</b> Eine einfache Hochrechnung („das Tempo bleibt gleich“) ist für ferne Ziele zu optimistisch: Mit dem Gewicht sinkt bzw. steigt auch der Verbrauch, das Tempo lässt nach. IRONLOG rechnet deshalb mit dem vereinfachten Modell von Hall et al., auf dem der Body Weight Planner der US-Gesundheitsinstitute (NIH) beruht – rund 24 kcal Verbrauch je kg und Tag, 95 % einer Gewichtsänderung nach etwa drei Jahren. Für nahe Ziele liefern beide Wege fast dasselbe.${v.finalFc && v.finalFc.status === 'ok' && v.finalFc.days.mid >= 14
            ? ` Für dein Zielgewicht: einfach hochgerechnet etwa ${plural(Math.round(v.finalFc.linearDays / 7), 'Woche', 'Wochen')}, mit nachlassendem Tempo etwa ${plural(Math.round(v.finalFc.days.mid / 7), 'Woche', 'Wochen')}.` : ''}</p>
          <p class="hint">Gemessen wird am Gewichtstrend, nicht an den Kalorien-Einträgen: Der Trend zeigt die tatsächliche Bilanz, auch wenn Einträge fehlen. Das vollständige NIH-Modell bräuchte zusätzlich Alter, Aktivität und geplante Kalorien.</p>
          <p class="hint"><b>Spanne:</b> ergibt sich aus der Streuung deiner Messwerte. Voraussetzung ist, dass Ernährung und Bewegung so bleiben wie in den letzten vier Wochen.</p>
          <p class="hint"><b>Quellen:</b> Hall KD et al., „Quantification of the effect of energy imbalance on bodyweight“, The Lancet 2011; 378: 826–837. · Walker J, „The Hacker’s Diet“ (fourmilab.ch/hackdiet).</p>
        </div>` : ''}`;

    if (!s.hasTarget) {
      return html`
        <div class="wg">
          <p class="form-intro">Leg ein Zielgewicht fest. IRONLOG schätzt aus deinem Gewichtstrend, wann du es erreichst – Zwischenziele teilen den Weg in Etappen.</p>
          ${s.currentKg !== null ? html`<p class="wg-trend num">Aktuell <b>${fmtKg(s.currentKg)}</b> · ${relativeDay(s.currentDate) ? relativeDay(s.currentDate).toLowerCase() : fmtDate(s.currentDate, 'short')}</p>` : ''}
          <button type="button" class="btn btn--primary btn--lg btn--block" data-n="target">${icon('flag')}Zielgewicht festlegen</button>
          ${info}
        </div>`;
    }

    const pct = Math.round((s.progress || 0) * 100);
    const pos = (kg) => (s.totalKg > 0 ? clamp((s.dir * (kg - s.startKg)) / s.totalKg, 0, 1) * 100 : 0);
    const head = s.startKg === null
      ? html`<div class="notice">${icon('info')}<div>Ziel: <b>${fmtKg(s.targetKg)}</b>. Trag dein Gewicht ein – ab dem ersten Check-in zählt der Fortschritt.</div></div>`
      : html`
        <section class="wg-card" aria-label="Fortschritt">
          <div class="wg-ends">
            <span><small>Start · ${fmtDate(s.startDate, 'short')}</small><b class="num">${fmtKg(s.startKg)}</b></span>
            <span class="wg-now"><small>Aktuell</small><b class="num">${s.currentKg !== null ? fmtKg(s.currentKg) : '–'}</b></span>
            <span><small>Ziel</small><b class="num">${fmtKg(s.targetKg)}</b></span>
          </div>
          <div class="wg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Fortschritt zum Zielgewicht">
            <i class="wg-bar-fill" style="width:${pct}%"></i>
            ${s.steps.filter((x) => x.kind === 'milestone' && !x.off).map((x) => html`<i class="wg-tick" style="left:${pos(x.kg).toFixed(1)}%"></i>`)}
          </div>
          <p class="wg-prog num"><b>${pct} %</b> · ${fmtKg(s.doneKg)} von ${fmtKg(s.totalKg)} ${s.dir < 0 ? 'abgenommen' : 'zugenommen'}</p>
        </section>`;

    const kcal = v.trend.ok ? Math.round(Math.abs(v.trend.kcalPerDay) / 10) * 10 : 0;
    const trendLine = v.trend.ok
      ? html`<p class="wg-trend num">Trend: <b>${fmtKgRate(v.trend.ratePerWeek)}</b> · ${plural(v.trend.n, 'Check-in', 'Check-ins')} in 28 Tagen${kcal >= 50 ? ` · entspricht etwa ${v.trend.kcalPerDay > 0 ? '+' : '−'}${fmtNum(kcal, 0)} kcal am Tag` : ''}</p>`
      : '';

    // Hinweise, die für alle Ziele gelten (zu wenige Messungen, Stillstand, falsche Richtung), stehen einmal oben
    const general = !s.reached && v.nextFc && ['few', 'stall', 'wrong'].includes(v.nextFc.status) ? forecastHint(v.nextFc, v.trend) : null;
    const fcRow = (label, step, fc) => {
      const hint = fc.status === 'plateau' ? forecastHint(fc, v.trend) : null;
      return html`
        <div class="${cls('wg-fc', hint && 'is-hint')}" data-key="fc-${step.id}">
          <div class="wg-fc-goal"><small>${label}</small><b class="num">${fmtKg(step.kg)}</b>${step.restKg !== null ? html`<span class="num">noch ${fmtKg(step.restKg)}</span>` : ''}</div>
          ${hint ? html`<p class="wg-fc-hint">${hint.long}</p>`
            : fc.status === 'ok' ? html`<div class="wg-fc-when"><b>${fmtForecastSpan(fc.days)}</b>${fmtApproxDate(fc.date, today) ? html`<span>${fmtApproxDate(fc.date, today)}</span>` : ''}</div>` : ''}
        </div>`;
    };
    const forecast = s.reached
      ? html`<div class="notice notice--success">${icon('check-circle')}<div><b>Zielgewicht erreicht</b> am ${fmtDate(s.reachedAt, 'numeric')}. Stark! Wenn du magst, leg ein neues Ziel fest.</div></div>`
      : html`
        ${general ? html`<div class="${cls('notice', v.nextFc.status !== 'few' && 'notice--warn')}">${icon(v.nextFc.status === 'few' ? 'info' : 'alert')}<div>${general.long}</div></div>` : ''}
        <div class="wg-fcs">
          ${s.next && s.next.kind === 'milestone' ? fcRow('Nächstes Zwischenziel', s.next, v.nextFc) : ''}
          ${fcRow('Zielgewicht', v.target, v.finalFc)}
        </div>`;

    const rows = s.steps.map((x) => {
      const fc = !x.reachedAt && !x.off && !s.reached ? v.fc(x) : null;
      const sub = x.off ? 'liegt nicht zwischen Start und Ziel'
        : x.reachedAt ? `erreicht am ${fmtDate(x.reachedAt, 'numeric')}`
        : [x.restKg !== null ? `noch ${fmtKg(x.restKg)}` : '', fc && fc.status === 'ok' ? fmtForecastSpan(fc.days) : fc && fc.status === 'plateau' ? 'Tempo reicht noch nicht' : ''].filter(Boolean).join(' · ') || 'offen';
      return html`
        <button type="button" class="${cls('row wg-row', x.reachedAt && 'is-done', x.off && 'is-off')}" data-n="${x.kind === 'target' ? 'target' : 'ms'}" data-id="${x.id}" data-key="wg-${x.id}">
          <span class="${cls('row-icon', x.reachedAt && 'row-icon--accent')}">${icon(x.reachedAt ? 'check' : x.kind === 'target' ? 'flag' : 'target')}</span>
          <span class="row-text"><span class="row-title num">${fmtKg(x.kg)}${x.kind === 'target' ? html`<small class="wg-tag">Zielgewicht</small>` : ''}</span><span class="row-sub num">${sub}</span></span>
          <span class="row-end">${icon('pencil')}</span>
        </button>`;
    });

    return html`
      <div class="wg">
        ${head}
        ${trendLine}
        ${forecast}
        <section aria-labelledby="wg-all">
          <h3 class="wg-h" id="wg-all">Alle Ziele</h3>
          <div class="wg-list">${rows}</div>
          <button type="button" class="btn btn--soft btn--lg btn--block" data-n="add">${icon('plus')}Zwischenziel</button>
        </section>
        ${info}
      </div>`;
  };

  const kgError = (kg) => (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX ? `Bitte ein Gewicht zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.` : null);

  const editTarget = async () => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    const res = await formSheet({
      title: s.hasTarget ? 'Zielgewicht ändern' : 'Zielgewicht festlegen',
      subtitle: s.currentKg !== null ? `Aktuell ${fmtKg(s.currentKg)}` : 'Noch kein Gewicht erfasst',
      fields: [{ name: 'kg', label: 'Zielgewicht in kg', value: s.hasTarget ? numToInput(s.targetKg) : '', placeholder: 'z. B. 80', inputmode: 'decimal', required: true, autofocus: 'select', maxlength: 6,
        hint: 'Ob Ab- oder Zunahme, ergibt sich aus deinem aktuellen Gewicht.' }],
      extra: s.hasTarget ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')}Ziel löschen</button>` : null,
      validate: (vals) => {
        const kg = parseNum(vals.kg);
        if (kgError(kg)) return kgError(kg);
        if (s.currentKg !== null && Math.abs(kg - s.currentKg) < 0.05) return 'Das Ziel entspricht deinem aktuellen Gewicht.';
        return null;
      }
    });
    if (!res) return;
    if (res.__extra === 'delete') {
      const ok = await confirmDialog({ title: 'Ziel löschen?', message: 'Zielgewicht und alle Zwischenziele werden entfernt. Deine Check-ins bleiben erhalten.', confirmLabel: 'Löschen', danger: true });
      if (!ok) return;
      Nutri.setWeightTarget(null);
      toast('Ziel gelöscht');
      return;
    }
    Nutri.setWeightTarget(parseNum(res.kg), today);
    haptic('success');
  };

  const editMilestone = async (id, refresh) => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    if (s.startKg === null) { toast('Trag zuerst dein Gewicht ein – dann lassen sich Zwischenziele anlegen.', { type: 'warn' }); return; }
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

  Sheets.open({
    title: 'Gewichtsziele',
    subtitle: 'Zielgewicht, Zwischenziele und Prognose',
    className: 'layer--tall',
    body: body(),
    onMount(el, handle) {
      const refresh = () => { if (!handle.closed) handle.setBody(body()); renderView('stats'); };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        const k = b.dataset.n;
        if (k === 'info') { st.info = !st.info; handle.setBody(body()); return; }
        if (k === 'target') await editTarget();
        else if (k === 'add') await editMilestone(null, refresh);
        else if (k === 'ms') await editMilestone(b.dataset.id, refresh);
        else return;
        refresh();
      });
    }
  });
}
Actions['weight-goals'] = () => openWeightGoals();

Actions['body-toggle'] = (el) => toggleFold(el, S.ui.body.open, el.dataset.id);
Actions['body-list-toggle'] = () => { S.ui.body.listOpen = !S.ui.body.listOpen; renderView('stats'); };
Actions['body-more'] = () => { S.ui.body.limit += 20; renderView('stats'); };
Actions['body-checkin'] = () => openCheckinSheet({});
Changes['body-height'] = (el) => {
  const v = parseNum(el.value);
  if (v !== null && (v < 120 || v > 230)) {
    toast('Größe bitte zwischen 120 und 230 cm eintragen.', { type: 'warn' });
    el.value = Nutri.profile.heightCm !== null ? String(Nutri.profile.heightCm) : '';
    return;
  }
  Nutri.setProfile({ heightCm: v });
  renderView('stats');
};
Changes['body-sex'] = (el) => { Nutri.setProfile({ sex: el.value || null }); renderView('stats'); };
Actions['body-edit'] = (el) => {
  const c = Nutri.weights.find((x) => x.id === el.dataset.id);
  if (c) openCheckinSheet({ checkin: c });
};
// Kompatibel zu 2.4 (Gewicht aus der Ernährungs-Übersicht)
Actions['nutri-weight-add'] = () => openCheckinSheet({});
Actions['goto-body'] = () => { S.ui.statsTab = 'body'; switchTab('stats'); };

/**
 * Check-in-Formular: Datum (Standard heute), Gewicht, Umfänge – alles optional außer mindestens einem Wert.
 * Ein zweiter Check-in am selben Tag ergänzt den vorhandenen.
 */
export function openCheckinSheet({ checkin = null }) {
  const today = todayIso();
  const list = Nutri.weights;
  const lastSided = list.slice().reverse().find((c) => c.m && hasSidedMeasures(c.m));
  const st = {
    date: checkin ? checkin.date : today,
    kg: checkin && checkin.kg !== undefined ? numToInput(checkin.kg) : '',
    note: checkin ? checkin.note || '' : '',
    m: Object.fromEntries(Object.entries((checkin && checkin.m) || {}).map(([k, v]) => [k, numToInput(v)])),
    sided: checkin ? hasSidedMeasures(checkin.m) : Boolean(lastSided),
    sidedToggled: false,
    showMeasures: Boolean(checkin && checkin.m)
  };
  const prevOf = (key) => prevBodyValue(Nutri.weights, st.date, key);
  const hintPrev = (key, unit) => {
    const p = prevOf(key);
    return p === null ? '' : `zuletzt ${fmtNum(p, unit === 'kg' ? 2 : 1)}`;
  };
  const liveDelta = (key, raw0, unit) => {
    const v = parseNum(raw0);
    const p = prevOf(key);
    return v === null || p === null ? '' : deltaChip(v - p, unit, deltaKind(key));
  };
  const mInput = (key, label) => html`
    <span class="input-unit bm-in">
      <input class="input num" type="text" inputmode="decimal" autocomplete="off" value="${st.m[key] || ''}" placeholder="${(() => { const p = prevOf(key); return p === null ? '' : numToInput(p); })()}"
             data-n-input="m" data-k="${key}" data-select-on-focus aria-label="${label} in cm">
      <span>cm</span>
    </span>`;
  const body = () => {
    // auch beim Bearbeiten: Wird das Datum auf einen belegten Tag gestellt, werden beide Check-ins zusammengeführt
    const existing = Nutri.weights.find((x) => x.date === st.date && (!checkin || x.id !== checkin.id)) || null;
    return html`
      <form class="form bcheck" novalidate>
        <div class="namount-row">
          <div class="field namount-grams">
            <label class="field-label" for="bc-kg">Gewicht <small>${hintPrev('kg', 'kg')}</small></label>
            <div class="input-unit">
              <input class="input num" id="bc-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                     value="${st.kg}" data-autofocus="select" data-select-on-focus data-n-input="kg" placeholder="optional">
              <span>kg</span>
            </div>
            <span class="bc-delta" data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span>
          </div>
          <div class="field namount-time">
            <label class="field-label" for="bc-date">Datum</label>
            <input class="input num" id="bc-date" type="date" value="${st.date}" max="${today}" data-n-input="date">
          </div>
        </div>
        ${existing ? html`<p class="field-hint" style="color:var(--warn)">${checkin
          ? 'An diesem Tag gibt es schon einen Check-in – beim Speichern werden beide zusammengeführt (deine Werte hier ersetzen gleiche Felder).'
          : 'Für diesen Tag gibt es schon einen Check-in – neue Werte ergänzen bzw. ersetzen ihn.'}</p>` : ''}

        ${st.showMeasures ? html`
          <fieldset class="field bm-fields">
            <legend class="field-label">Umfänge <small>alle optional · leer lassen, was du nicht misst</small></legend>
            <div class="bm-grid bm-grid--single">
              ${BODY_SINGLE.map(([k, label]) => html`
                <label class="bm-f"><span>${label} ${raw(`<i class="bc-d" data-delta="${k}">`)}${liveDelta(k, st.m[k], 'cm')}${raw('</i>')}</span>${mInput(k, label)}</label>`)}
            </div>
            <div class="bm-grid bm-grid--pairs">
              <span></span><span class="bm-colhead">entspannt</span><span class="bm-colhead">angespannt</span>
              ${BODY_PAIRS.map(([base, label, sided]) => (sided && st.sided ? ['L', 'R'] : ['']).map((side) => {
                const name = `${label}${side === 'L' ? ' L' : side === 'R' ? ' R' : ''}`;
                return html`
                  <span class="bm-pname">${name}</span>
                  ${mInput(`${base}${side}_r`, `${name} entspannt`)}
                  ${mInput(`${base}${side}_t`, `${name} angespannt`)}`;
              }))}
            </div>
            <label class="switch-row bm-switch">
              <span class="switch-text"><b>Arme & Beine links/rechts getrennt</b><small>Sonst ein Wert für beide Seiten</small></span>
              <input type="checkbox" class="switch" data-n-input="sided" ${st.sided ? raw('checked') : ''}>
            </label>
          </fieldset>` : html`
          <button type="button" class="add-set" data-n="measures">${icon('plus')}Umfänge erfassen (Hals, Brust, Taille …)</button>`}

        <div class="field">
          <label class="field-label" for="bc-note">Notiz <small>optional</small></label>
          <input class="input" id="bc-note" type="text" maxlength="80" value="${st.note}" placeholder="z. B. morgens nüchtern, nach Training" autocomplete="off" data-n-input="note">
        </div>
        <p class="hint bc-photo">${icon('info')} Form-Fotos speichert IRONLOG bewusst nicht – am besten in der Fotos-App mit dem Datum ablegen.</p>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">${checkin ? 'Speichern' : 'Check-in speichern'}</button>
        ${checkin ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-n="delete">${icon('trash')}Check-in löschen</button>` : ''}
      </form>`;
  };

  Sheets.open({
    title: checkin ? 'Check-in bearbeiten' : 'Neuer Check-in',
    subtitle: checkin ? fmtDate(checkin.date, 'full') : 'Gewicht und/oder Umfänge',
    className: 'layer--tall',
    body: body(),
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      // Live-Differenz ohne komplettes Neuzeichnen (Fokus bleibt im Feld)
      const updDelta = (key, raw0, unit) => {
        const slot = el.querySelector(`[data-delta="${key}"]`);
        if (slot) patch(slot, liveDelta(key, raw0, unit));
      };
      el.addEventListener('input', (e) => {
        const t = e.target;
        const k = t.dataset.nInput;
        if (k === 'kg') { st.kg = t.value; updDelta('kg', t.value, 'kg'); }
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
        handle.close();
        renderView();
        toast(checkin ? 'Check-in gespeichert' : `Check-in gespeichert${kg !== null ? ` · ${fmtKg(kg, 2)}` : ''}`, { type: 'success', duration: 1800 });
      });
    }
  });
}


/**
 * Verbrauchs-Kachel: Gesamt ≈ X kcal · „Training Y / Ruhe Z“ · Datenbasis und Genauigkeit.
 * cssClass: 'btdee' (Statistik › Körper) bzw. 'nw-tdee' (Ernährung).
 */
function fmtBalance(v) { return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmtNum(Math.abs(v), 0)} kcal/Tag`; }

/** Datenbasis-Zeile: „28 Tage · 16 Trainings · Ø Bilanz: +240 kcal/Tag“ */
function energyBasisText(tdee) {
  return [
    tdee.source === 'prior' ? 'Startwert aus Größe & Gewicht' : plural(tdee.confidence.days, 'Tag', 'Tage'),
    plural(tdee.sessions, 'Training', 'Trainings'),
    tdee.balance !== null ? `Ø Bilanz: ${fmtBalance(tdee.balance)}` : '',
    // Die erfassten Kalorien ergäben weniger als den Grundumsatz – dann zählt die Untergrenze, nicht die Daten
    tdee.floored ? 'Untergrenze aus Körperdaten – evtl. fehlen Einträge' : ''
  ].filter(Boolean).join(' · ');
}

function energyTileMarkup(tdee, cssClass = 'btdee') {
  if (!tdee.ok) {
    return html`
      <div class="${cls('tile tile--wide', cssClass)}">
        <p class="tile-label">Geschätzter Tagesverbrauch gesamt</p>
        <p class="tile-note">${tdee.reason}</p>
      </div>`;
  }
  return html`
    <div class="${cls('tile tile--wide is-ok', cssClass)}">
      <p class="tile-label">Geschätzter Tagesverbrauch gesamt</p>
      <p class="tile-value num">≈ ${fmtNum(tdee.tdee, 0)}<small>kcal</small></p>
      <p class="etile-split num">Training <b>${tdee.train !== null ? fmtNum(tdee.train, 0) : '–'}</b> kcal / Ruhe <b>${fmtNum(tdee.rest, 0)}</b> kcal</p>
      <p class="tile-note num">${energyBasisText(tdee)}</p>
    </div>`;
}

/** Kompakter Hinweis in der Ernährungs-Übersicht: Gewicht + Verbrauch, Details unter Statistik › Körper. */
/** Figur in der Ernährungs-Übersicht: Silhouette nach den Maßen, Werte & Veränderung seit Start, Verbrauch. */
function bodyFigureMarkup({ inStats = false, embedded = false } = {}) {
  const model = bodyFigureModel(Nutri.weights, Nutri.profile);
  const g = bodyFigureGeometry(model);
  const zones = bodyFigureZones(model);
  const g0 = model.changed ? bodyFigureGeometry(model, { use: 'start' }) : null;
  const tdee = estimateTdee(Nutri.weights, nutriKcalByDate(), todayIso(), S.sessions, Nutri.profile);
  const shapes = (geo) => `<path d="${geo.armL}"/><path d="${geo.armR}"/><path d="${geo.body}"/>`
    + `<ellipse cx="${geo.head.cx}" cy="${geo.head.cy.toFixed(1)}" rx="${geo.head.rx.toFixed(1)}" ry="${geo.head.ry.toFixed(1)}"/>`
    + (geo.bun ? `<circle cx="${geo.bun.cx}" cy="${geo.bun.cy.toFixed(1)}" r="${geo.bun.r.toFixed(1)}"/>` : '');
  const zoneRect = (id) => {
    const c = FIGURE_CLASSES[zones[id]];
    if (!c || !c.color) return '';
    const r = g.zones[id];
    return `<rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${r.w.toFixed(1)}" height="${r.h.toFixed(1)}" fill="${c.color}"/>`;
  };
  const VW = 340;
  const order = { r: ['neck', 'chest', 'arm', 'forearm', 'thigh'], l: ['shoulders', 'waist', 'hip', 'calf'] };
  const limbDot = { arm: 'armL', forearm: 'forearmL', thigh: 'thighL', calf: 'calfR' };   // Seite, an der die Beschriftung andockt
  const dotZone = { neck: null, shoulders: 'shoulders', chest: 'chest', waist: 'waist', hip: 'hip' };
  const sgnTxt = (v) => (v > 0.04 ? '+' : v < -0.04 ? '−' : '±');
  const dSpan = (d, id) => (d === null ? '' : `<tspan class="bfig-d ${deltaClass(d, deltaKind(id))}" dx="4">${esc(`${sgnTxt(d)}${fmtNum(Math.abs(d), 1)}`)}</tspan>`);
  const dotColor = (zid) => { const c = zid && FIGURE_CLASSES[zones[zid]]; return c && c.color ? c.color : null; };
  const labels = [];
  for (const side of ['r', 'l']) {
    let lastY = -99;
    let prevSided = false;
    for (const id of order[side]) {
      const part = model.parts[id];
      const sided = FIGURE_LIMBS.includes(id) && model.sides[id].sided;
      const [ax, ay] = g.anchors[id];
      const y = Math.max(ay, lastY + (prevSided ? 40 : 30));   // nach einer zweizeiligen L/R-Angabe mehr Abstand
      lastY = y;
      prevSided = sided;
      const tx = side === 'r' ? VW - 6 : 6;
      const anchor = side === 'r' ? 'end' : 'start';
      const lineEnd = side === 'r' ? VW - 76 : 76;
      let valueLines;
      if (sided) {
        const sv = model.sides[id];
        const line = (sd, dy) => `<text class="bfig-val bfig-val--sm" x="${tx}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}"><tspan class="bfig-side">${sd}</tspan> ${esc(sv[sd].value !== null ? `${fmtNum(sv[sd].value, 1)} cm` : '–')}${dSpan(sv[sd].delta, id)}</text>`;
        valueLines = line('L', 9) + line('R', 21);
      } else {
        valueLines = `<text class="bfig-val${part.measured ? '' : ' is-empty'}" x="${tx}" y="${(y + 9).toFixed(1)}" text-anchor="${anchor}">${esc(part.measured ? `${fmtNum(part.value, 1)} cm` : '–')}${dSpan(part.delta, id)}</text>`;
      }
      const col = limbDot[id] ? dotColor(limbDot[id]) : dotColor(dotZone[id]);
      labels.push(`
        <path class="bfig-lead" d="M${ax.toFixed(1)} ${ay.toFixed(1)} L${lineEnd} ${y.toFixed(1)}"/>
        <circle class="bfig-dot${part.measured ? '' : ' is-ref'}" cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.4"${col ? ` style="fill:${col}"` : ''}/>
        <text class="bfig-name" x="${tx}" y="${(y - 4).toFixed(1)}" text-anchor="${anchor}">${esc(part.label)}</text>
        ${valueLines}`);
    }
  }
  const zoneIds = ['shoulders', 'chest', 'waist', 'hip', 'thighL', 'thighR', 'calfL', 'calfR'];
  const armZoneIds = ['armL', 'armR', 'forearmL', 'forearmR'];
  const anyZone = [...zoneIds, ...armZoneIds].some((id) => FIGURE_CLASSES[zones[id]].color);
  const svg = `
    <svg class="bfig-svg" viewBox="0 0 ${VW} 300" role="img" aria-label="Körperfigur nach deinen Maßen">
      <defs>
        <linearGradient id="bfigGrad" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="290"><stop offset="0" stop-color="var(--accent)" stop-opacity=".95"/><stop offset="1" stop-color="var(--accent-2)" stop-opacity=".28"/></linearGradient>
        <clipPath id="bfigClipBody"><path d="${g.body}"/></clipPath>
        <clipPath id="bfigClipArms"><path d="${g.armL}"/><path d="${g.armR}"/></clipPath>
        <filter id="bfigSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>
      </defs>
      <g class="bfig-stroke">${shapes(g)}</g><g class="bfig-mask">${shapes(g)}</g><g class="bfig-fill">${shapes(g)}</g>
      ${anyZone ? `<g class="bfig-zones" clip-path="url(#bfigClipBody)"><g filter="url(#bfigSoft)">${zoneIds.map(zoneRect).join('')}</g></g>
      <g class="bfig-zones" clip-path="url(#bfigClipArms)"><g filter="url(#bfigSoft)">${armZoneIds.map(zoneRect).join('')}</g></g>` : ''}
      ${g0 ? `<g class="bfig-start"><path d="${g0.body}"/></g>` : ''}
      ${labels.join('')}
    </svg>`;
  const kg = model.kg;
  const bf = tdee.anchor && tdee.anchor.bodyFat !== null ? tdee.anchor.bodyFat : null;
  const legendOpen = S.ui.body.legendOpen;
  const used = new Set(Object.values(zones));
  const legendRow = (id) => {
    const c = FIGURE_CLASSES[id];
    return html`<li class="${cls('bleg-row', !used.has(id) && 'is-unused')}"><i class="bleg-sw" style="${c.color ? `background:${c.color}` : ''}"></i>${c.label}</li>`;
  };
  const wrapTag = embedded ? 'div' : 'section';
  const wrapAttr = embedded ? '' : ' aria-labelledby="bfig-title"';
  const hTag = embedded ? 'h3' : 'h2';
  return html`
    <${raw(wrapTag)} class="${cls(embedded ? 'bfig bfig--embedded' : 'card card-pad bfig', anyZone && 'has-zones')}"${raw(wrapAttr)}>
      <div class="nsec-head">
        <${raw(hTag)} class="card-title" id="bfig-title">${inStats ? 'Figur' : 'Körper'}</${raw(hTag)}>
        <span class="bfig-head-actions">
          <button type="button" class="${cls('info-btn', S.ui.body.figInfo && 'is-open')}" data-act="body-fig-info" aria-expanded="${S.ui.body.figInfo ? 'true' : 'false'}" aria-label="Hinweise zur Figur">${icon('info')}</button>
          ${inStats
            ? html`<button type="button" class="btn btn--tonal btn--sm" data-act="body-checkin">${icon('plus')}Check-in</button>`
            : html`<button type="button" class="btn btn--ghost btn--sm" data-act="goto-body">Details ${icon('chevron-right')}</button>`}
        </span>
      </div>
      <div class="bfig-stats num">
        <div><span>Gewicht</span><b>${kg ? fmtKg(kg.value) : '–'}</b>${kg && kg.delta !== null ? html`<i class="${cls('bdelta', kg.delta > 0.04 && 'is-up', kg.delta < -0.04 && 'is-down')}">${fmtSignedKg(kg.delta)}</i>` : ''}</div>
        <div><span>KFA</span><b>${bf !== null ? `${fmtNum(bf, 1)} %` : '–'}</b>${tdee.anchor && tdee.anchor.lbm ? html`<i class="bfig-sub">${fmtNum(Math.round(tdee.anchor.lbm), 0)} kg fettfrei</i>` : ''}</div>
        <div><span>Ø Bilanz</span><b>${tdee.ok && tdee.balance !== null ? fmtBalance(tdee.balance).replace(' kcal/Tag', '') : '–'}</b>${tdee.ok && tdee.balance !== null ? html`<i class="bdelta">kcal/Tag</i>` : ''}</div>
      </div>
      <div class="bfig-wrap">${raw(svg)}</div>
      <p class="hint bfig-note num" ${S.ui.body.figInfo || !model.measuredCount ? '' : raw('hidden')}>${model.measuredCount
        ? `Veränderung seit dem ersten Check-in${kg && kg.since ? ` (${fmtDate(kg.since, 'short')})` : ''}${model.changed ? ' · gestrichelt: Start' : ''} · Umfänge entspannt · L/R = deine linke/rechte Seite`
        : 'Trag Umfänge im Check-in ein – die Figur passt sich deinen Maßen an.'}${model.sexKnown ? '' : ' · Geschlecht unter Statistik › Körper wählen'}</p>
      <div class="bleg">
        <button type="button" class="bleg-toggle" data-act="body-legend-toggle" aria-expanded="${legendOpen ? 'true' : 'false'}">
          <span>Was die Farben bedeuten</span>${icon('chevron-down', 'bh-chevron')}
        </button>
        ${legendOpen ? html`
          <div class="bleg-body">
            <p class="bleg-h">Muskel <small>Arme, Brust, Beine: angespannt − entspannt · Schultern: Schulter ÷ Taille</small></p>
            <ul class="bleg-list">${['mus-high', 'mus-mid', 'mus-low'].map(legendRow)}</ul>
            <p class="bleg-h">Fett <small>Bauch & Hüfte: Taille ÷ Größe${zones.whtr !== null ? ` = ${fmtNum(zones.whtr, 2)}` : ''} · unter 0,50 schlank</small></p>
            <ul class="bleg-list">${['fat-low', 'fat-mid', 'fat-high', 'fat-vhigh'].map(legendRow)}</ul>
            <ul class="bleg-list">${legendRow('none')}</ul>
            <p class="hint bleg-note">Grobe Einschätzung aus Maßband-Werten – keine Messung von Muskel oder Fett. Für Muskelzonen braucht es den angespannten Wert, für Bauch & Hüfte Größe und Taille.</p>
          </div>` : ''}
      </div>
      ${inStats ? '' : html`<p class="row-sub num nw-tdee">${tdee.ok
        ? html`Verbrauch gesamt ≈ ${fmtNum(tdee.tdee, 0)} kcal<br>Training ${tdee.train !== null ? fmtNum(tdee.train, 0) : '–'} kcal / Ruhe ${fmtNum(tdee.rest, 0)} kcal<br>${energyBasisText(tdee)}`
        : (tdee.reason || '')}</p>`}
    </${raw(wrapTag)}>`;
}
Actions['body-fig-info'] = () => { S.ui.body.figInfo = !S.ui.body.figInfo; renderView(S.ui.tab === 'stats' ? 'stats' : 'nutrition'); };
Actions['body-info'] = () => { S.ui.body.info = !S.ui.body.info; renderView('stats'); };
Actions['body-legend-toggle'] = () => { S.ui.body.legendOpen = !S.ui.body.legendOpen; renderView('stats'); };

export function bodyTeaserMarkup() {
  const st = weightStats(Nutri.weights, todayIso());
  const tdee = estimateTdee(Nutri.weights, nutriKcalByDate(), todayIso(), S.sessions, Nutri.profile);
  return html`
    <button type="button" class="card bteaser" data-act="goto-body">
      <span class="bteaser-head"><span class="overline">Körper & Verbrauch</span>${icon('chevron-right')}</span>
      ${st ? html`
        <span class="bteaser-main num"><b>${fmtKg(st.latest.kg)}</b>${st.trendPerWeek !== null ? html`<i>${fmtSignedKg(st.trendPerWeek)} / Woche</i>` : ''}</span>` : html`
        <span class="bteaser-main"><span class="bteaser-empty">Gewicht & Maße unter Statistik › Körper</span></span>`}
      ${tdee.ok ? html`
        <span class="bteaser-split num">
          <span><small>Verbrauch</small><b>≈ ${fmtNum(tdee.tdee, 0)}</b></span>
          <span><small>Training</small><b>${tdee.train !== null ? fmtNum(tdee.train, 0) : '–'}</b></span>
          <span><small>Ruhe</small><b>${fmtNum(tdee.rest, 0)}</b></span>
        </span>
        <span class="row-sub num nw-tdee">${energyBasisText(tdee)}</span>` : (st && tdee.reason ? html`<span class="row-sub nw-tdee">${tdee.reason}</span>` : '')}
    </button>`;
}

Actions['body-viz'] = (el) => {
  S.ui.body.viz = el.dataset.v === 'heatmap' ? 'heatmap' : 'figure';
  haptic();
  renderView('stats');
};

Actions['hm-select'] = (el) => {
  S.ui.body.hmMuscle = el.dataset.muscle || 'Brust';
  haptic();
  renderView('stats');
};

Actions['hm-range'] = (el) => {
  S.ui.body.hmRange = el.dataset.v === '4w' ? '4w' : 'week';
  haptic();
  renderView('stats');
};

Actions['goto-heatmap'] = () => {
  S.ui.statsTab = 'body';
  S.ui.body.viz = 'heatmap';
  S.ui.folds.add('body-viz');
  haptic();
  renderView('stats');
  window.scrollTo(0, 0);
};
