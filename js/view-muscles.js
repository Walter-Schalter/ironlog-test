/* Fortschritt › Muskeln: Körper von vorn und hinten, eingefärbt nach dem Anteil am Wochenziel, dazu Einzelheiten je Muskel. */

import { raw, html, cls, todayIso, addDays, relativeDay, fmtDate, fmtNum, haptic } from './utils.js';
import { computeMuscleHeatmap, figureShapes, HEATMAP_MUSCLES } from './heatmap.js';
import { calcMuscleSymmetry } from './workout-math.js';
import { S } from './state.js';
import { renderView } from './ui.js';
import { Actions } from './registry.js';
import { goRow, shownMonday, weekName, setsBand, bandScale } from './stats-parts.js';

/* ---------- Figur ------------------------------------------------------------------------------
   Steht frei auf dem Schwarz. Trainierte Muskeln glühen, je näher am Wochenziel desto heller, der Rest ist Linienzeichnung. */
/** Sätze und Stufen einer Woche (oder der vier Wochen bis heute). */
export function muscleData(monday, range = 'week') {
  const today = todayIso();
  const until = range === '4w' || addDays(monday, 6) > today ? today : addDays(monday, 6);
  return computeMuscleHeatmap({ sessions: S.sessions, exercises: S.exercises, machines: S.machines, volumeTargets: S.volumeTargets, today: until, range });
}
/** Glut je Stufe: innen heiß, außen Asche. Farben in css/fortschritt.css. */
const EMBER = `<defs>${[1, 2, 3, 4].map((t) => `<radialGradient id="ember${t}" cx=".5" cy=".42" r=".66"><stop offset="0" class="em${t}a"/><stop offset="1" class="em${t}b"/></radialGradient>`).join('')}</defs>`;

function figure(side, data, selected, pick) {
  const F = figureShapes();
  const sub = { Schultern: `shoulders_${side}`, Beine: `legs_${side}` };
  const tier = (id) => {
    const m = data.muscles[id];
    if (!m || !m.sets) return 0;
    return sub[id] && data.subSets[sub[id]] === 0 ? Math.max(1, m.tier - 1) : m.tier;
  };
  const attrs = (id) => (pick ? `data-act="muscle-pick" data-v="${id}" role="button" tabindex="0" aria-label="${id}: ${fmtNum(data.muscles[id].sets, 1)} Sätze"` : `data-m="${id}"`);
  const groups = F[side].map((g, i) => `<g class="ana-m t${tier(g.id)}${selected === g.id ? ' is-on' : ''}" style="--i:${i}" ${attrs(g.id)}>${g.shapes.map((s) => `<path d="${s.d}"/>`).join('')}${g.fibres.map((d) => `<path class="ana-fib" d="${d}"/>`).join('')}</g>`);
  return raw(`<svg class="${cls('ana', selected && 'has-sel')}" viewBox="0 2 160 394" ${pick ? `aria-label="Körper von ${side === 'front' ? 'vorn' : 'hinten'}"` : 'aria-hidden="true"'}>${side === 'front' ? EMBER : ''}<g class="ana-base">${F.base.map((d) => `<path d="${d}"/>`).join('')}</g><g class="ana-lines">${F.lines[side].map((d) => `<path d="${d}"/>`).join('')}</g>${groups.join('')}</svg>`);
}
/** Vorn und hinten nebeneinander. pick: Muskeln einzeln antippbar (Seite Muskeln), sonst reine Anzeige. */
export const bodyFigure = (data, { selected = null, pick = false } = {}) => html`${figure('front', data, selected, pick)}${figure('back', data, selected, pick)}`;

/* ---------- Seite --------------------------------------------------------------------------------- */
const balanceText = (st) => ({ 'Zu wenig Daten': 'Noch zu wenig Sätze', Ausgewogen: 'Ausgewogen', 'Push-lastig': 'Mehr Drücken als Ziehen, gut ist etwa gleich viel', 'Pull-lastig': 'Mehr Ziehen als Drücken, gut ist etwa gleich viel', 'Oberkörper-lastig': 'Viel Oberkörper', 'Unterkörper-lastig': 'Viel Unterkörper' }[st] || st);

export const MusclesPage = {
  header() { return { title: 'Muskeln' }; },
  markup() {
    const ui = S.ui.body;
    const today = todayIso();
    const month = ui.muscleRange === '4w';
    const mon = shownMonday();                                   // dieselbe Woche wie auf der Seite davor
    const data = muscleData(mon, ui.muscleRange);
    const scale = bandScale(HEATMAP_MUSCLES.map((m) => ({ count: data.muscles[m.id].sets, target: data.muscles[m.id].target })));
    const sel = ui.muscle;
    const sym = calcMuscleSymmetry(S.sessions, S.exercises, today, 28);
    const pair = (a, va, b, vb, status) => html`
      <div class="pair">
        <span class="pair-names"><span>${a} <b>${fmtNum(va, 1)}</b></span><span><b>${fmtNum(vb, 1)}</b> ${b}</span></span>
        <span class="pair-bar" aria-hidden="true">${va || vb ? html`<i style="flex:${va || 0.01}"></i><i style="flex:${vb || 0.01}"></i>` : html`<i class="is-empty"></i>`}</span>
        <small>${status === 'Ausgewogen' && a === 'Oberkörper' ? 'Ausgewogen, oben sind mehr Sätze üblich' : balanceText(status)}</small>
      </div>`;
    return html`
      <div class="rtabs rtabs--top" role="group" aria-label="Zeitraum">${[['week', weekName(mon)], ['4w', 'Vier Wochen']].map(([v, label]) => html`
        <button type="button" class="${cls('rtab', (ui.muscleRange === '4w') === (v === '4w') && 'is-active')}" data-act="muscle-range" data-v="${v}" aria-pressed="${(ui.muscleRange === '4w') === (v === '4w') ? 'true' : 'false'}">${label}</button>`)}</div>
      <section class="box fsec" aria-label="Körper">
        <div class="ana-two ana-two--lg">${bodyFigure(data, { selected: sel, pick: true })}</div>
        <p class="ana-key"><span>0 Sätze</span><i></i><span>${month ? 'Ziel' : 'Wochenziel'} erreicht</span></p>
      </section>
      <section class="box flist mlist" aria-label="Sätze je Muskel">
        ${HEATMAP_MUSCLES.map((m) => {
          const d = data.muscles[m.id];
          const open = sel === m.id;
          return html`
            <div class="${cls('mbox', open && 'is-open')}" data-key="m-${m.id}">
              <button type="button" class="${cls('mrow', d.sets >= d.target && d.target > 0 && 'is-done')}" data-act="muscle-pick" data-v="${m.id}" aria-expanded="${open ? 'true' : 'false'}">
                <span class="mrow-name">${m.name}</span>${setsBand(d.sets, d.target, scale)}<span class="mrow-val"><b>${fmtNum(d.sets, 1)}</b>${d.target ? `/${d.target}` : ''}</span>
              </button>
              ${open ? html`
                <div class="mdetail">
                  <p>${[d.lastDate ? `Zuletzt ${relativeDay(d.lastDate) ? relativeDay(d.lastDate).toLowerCase() : `am ${fmtDate(d.lastDate, 'dayMonth')}`}` : 'In dieser Zeit nicht trainiert',
                    d.indirectSets > 0 ? `${fmtNum(d.directSets, 1)} direkt, ${fmtNum(d.indirectSets, 1)} als Nebenmuskel` : '',
                    d.tonnageKg ? `${fmtNum(d.tonnageKg, 0)} kg bewegt` : ''].filter(Boolean).join(' · ')}</p>
                  ${d.topExercises.map((x) => html`<p class="mdetail-ex"><span>${x.name}${x.direct ? '' : ' (Nebenmuskel)'}</span><b>${fmtNum(x.sets, 1)}</b></p>`)}
                </div>` : ''}
            </div>`;
        })}
      </section>
      <section class="box fsec" aria-label="Verhältnis">
        <h2 class="fsec-title">Verhältnis in vier Wochen</h2>
        ${pair('Drücken', sym.push, 'Ziehen', sym.pull, sym.pushPullStatus)}
        ${pair('Oberkörper', sym.upper, 'Unterkörper', sym.lower, sym.upperLowerStatus)}
      </section>
      <div class="box">${goRow('Wochenziele ändern', '', 'volume-targets')}</div>`;
  }
};
Actions['muscle-range'] = (el) => { S.ui.body.muscleRange = el.dataset.v === '4w' ? '4w' : 'week'; haptic(); renderView('stats'); };
Actions['muscle-pick'] = (el) => {
  S.ui.body.muscle = S.ui.body.muscle === el.dataset.v ? null : el.dataset.v;
  haptic();
  renderView('stats');
};
