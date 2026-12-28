/* Fortschritt › Muskeln: Körper von vorn und hinten, eingefärbt nach dem Anteil am Wochenziel, dazu Einzelheiten je Muskel. */

import { raw, html, cls, todayIso, addDays, relativeDay, fmtDate, fmtNum, haptic } from './utils.js';
import { computeMuscleHeatmap, HEATMAP_MUSCLES } from './heatmap.js';
import { calcMuscleSymmetry } from './workout-math.js';
import { smoothPath } from './body-logic.js';
import { barMarkup } from './nutri-parts.js';
import { S } from './state.js';
import { renderView, segmented } from './ui.js';
import { Actions } from './registry.js';
import { linkRow, shownMonday, weekName } from './stats-parts.js';

/* ---------- Zeichnung ---------------------------------------------------------------------------
   Alle Punkte gelten für eine Körperhälfte: Abstand zur Mitte, Höhe. Die andere Hälfte wird gespiegelt. */
const CX = 80;
const BODY = [[0, 47], [8, 46], [8.5, 55], [19, 62], [36, 67], [44, 76], [42, 96], [38, 112], [31, 136], [29, 152], [34, 176], [37, 204], [35, 236], [27, 268], [28, 288], [30, 304], [26, 332], [18, 360], [20, 376], [17, 384], [8, 383], [8.5, 362], [11, 330], [8, 304], [9.5, 280], [6, 240], [2.5, 204], [0, 198]];
const ARM = [[36, 67], [47, 71], [55, 84], [57, 106], [56, 126], [59, 144], [64, 164], [66, 188], [71, 202], [69, 216], [62, 219], [59, 204], [58, 188], [50, 162], [46, 142], [43, 122], [40, 98], [36, 80]];
const FRONT = {
  Schultern: [[[35, 69], [47, 72.5], [54, 84], [54.5, 99], [47.5, 95], [42.5, 84], [36, 75]]],
  Brust: [[[2, 78], [12, 73], [27, 71.5], [36, 78], [41.5, 88], [38, 101], [26, 107], [11, 106], [2, 101]]],
  Bizeps: [[[44, 99], [53, 103], [54, 119], [52, 135], [47, 136], [44, 120]]],
  Bauch: [
    [[2, 111], [13, 112], [13.5, 123], [2, 124]], [[2, 128], [13.5, 127], [13, 139], [2, 140]], [[2, 144], [13, 143], [12.5, 156], [2, 157]],
    [[2, 161], [12.5, 160], [10, 178], [2, 190]], [[18, 112], [33, 109], [28.5, 134], [27, 152], [30, 168], [22, 174], [17, 152]]
  ],
  Beine: [
    [[20, 190], [33, 184], [34.5, 210], [31, 242], [25, 262], [20.5, 248], [19, 216]], [[5, 203], [16, 193], [16.5, 220], [17, 246], [13.5, 264], [9, 250], [6, 226]],
    [[19, 284], [25.5, 288], [27, 304], [22, 336], [18, 344], [17.5, 310]]
  ]
};
const BACK = {
  Rücken: [
    [[1.5, 56], [8, 58], [18, 65], [32, 70], [21, 82], [10, 104], [1.5, 126]], [[25, 86], [38, 94], [37.5, 110], [30, 135], [17, 146], [9, 138], [13, 110]],
    [[1.5, 134], [6, 142], [16, 151], [15, 160], [1.5, 162]]
  ],
  Schultern: [[[36, 69.5], [47, 72.5], [54, 84], [54, 97], [45, 92], [30, 79]]],
  Trizeps: [[[44, 98], [54, 102], [54.5, 120], [52, 137], [47, 136], [43.5, 119]]],
  Po: [[[1.5, 168], [13, 163], [27, 167], [33.5, 181], [30, 198], [15, 203], [2, 200]]],
  Beine: [
    [[19, 208], [33, 202], [34, 222], [30, 250], [24, 266], [19.5, 246]], [[4, 208], [15, 209], [15.5, 240], [14, 264], [9, 254], [5.5, 230]],
    [[19, 282], [26, 287], [28, 303], [23.5, 326], [19, 330]], [[10.5, 286], [15.5, 282], [15.5, 330], [12, 322], [10, 304]]
  ]
};
const both = (pts) => [1, -1].map((sg) => smoothPath(pts.map(([x, y]) => [CX + sg * x, y]), true));
const outline = () => {
  const half = BODY.map(([x, y]) => [CX + x, y]);
  const body = smoothPath([...half, ...BODY.slice(1, -1).reverse().map(([x, y]) => [CX - x, y])], true);
  return `<ellipse cx="${CX}" cy="28" rx="13.5" ry="17.5"/><path d="${body}"/>${both(ARM).map((d) => `<path d="${d}"/>`).join('')}`;
};
let OUTLINE = null;

function figure(parts, data, selected, label) {
  OUTLINE = OUTLINE || outline();
  const sub = { Schultern: parts === FRONT ? 'shoulders_front' : 'shoulders_back', Beine: parts === FRONT ? 'legs_front' : 'legs_back' };
  const tier = (id) => {
    const m = data.muscles[id];
    if (!m || !m.sets) return 0;
    return sub[id] && data.subSets[sub[id]] === 0 ? Math.max(1, m.tier - 1) : m.tier;
  };
  const groups = Object.entries(parts).map(([id, shapes]) => `<g class="ana-m t${tier(id)}${selected === id ? ' is-on' : ''}" data-act="muscle-pick" data-v="${id}" role="button" tabindex="0" aria-label="${id}: ${fmtNum(data.muscles[id].sets, 1)} Sätze">${shapes.flatMap(both).map((d) => `<path d="${d}"/>`).join('')}</g>`);
  return raw(`<svg class="ana" viewBox="4 6 152 384" aria-label="Körper von ${label}"><g class="ana-base">${OUTLINE}</g>${groups.join('')}</svg>`);
}

/* ---------- Seite --------------------------------------------------------------------------------- */
const balanceText = (st) => ({ 'Zu wenig Daten': 'Noch zu wenig Sätze', Ausgewogen: 'Ausgewogen', 'Push-lastig': 'Mehr Drücken als Ziehen, gut ist etwa gleich viel', 'Pull-lastig': 'Mehr Ziehen als Drücken, gut ist etwa gleich viel', 'Oberkörper-lastig': 'Viel Oberkörper', 'Unterkörper-lastig': 'Viel Unterkörper' }[st] || st);

export const MusclesPage = {
  header() { return { title: 'Muskeln' }; },
  markup() {
    const ui = S.ui.body;
    const today = todayIso();
    const month = ui.muscleRange === '4w';
    const mon = shownMonday();                                   // dieselbe Woche wie auf der Seite davor
    const until = month || addDays(mon, 6) > today ? today : addDays(mon, 6);
    const data = computeMuscleHeatmap({ sessions: S.sessions, exercises: S.exercises, machines: S.machines, volumeTargets: S.volumeTargets, today: until, range: ui.muscleRange });
    const sel = ui.muscle;
    const sym = calcMuscleSymmetry(S.sessions, S.exercises, today, 28);
    const pair = (a, va, b, vb, status) => html`
      <div class="pair">
        <span class="pair-names"><b>${a} ${fmtNum(va, 1)}</b><b>${fmtNum(vb, 1)} ${b}</b></span>
        <span class="pair-bar" aria-hidden="true">${va || vb ? html`<i style="flex:${va || 0.01}"></i><i style="flex:${vb || 0.01}"></i>` : html`<i class="is-empty"></i>`}</span>
        <small>${status === 'Ausgewogen' && a === 'Oberkörper' ? 'Ausgewogen, oben sind mehr Sätze üblich' : balanceText(status)}</small>
      </div>`;
    return html`
      ${segmented({ act: 'muscle-range', value: ui.muscleRange, options: [{ value: 'week', label: weekName(mon) }, { value: '4w', label: 'Vier Wochen' }], label: 'Zeitraum' })}
      <section class="box pad" aria-label="Körper">
        <div class="ana-two">${figure(FRONT, data, sel, 'vorn')}${figure(BACK, data, sel, 'hinten')}</div>
        <p class="ana-key"><span>0 Sätze</span><i class="t0"></i><i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="t4"></i><span>${month ? 'Ziel für vier Wochen' : 'Wochenziel'} erreicht</span></p>
      </section>
      <section class="box list" aria-label="Sätze je Muskel">
        ${HEATMAP_MUSCLES.map((m) => {
          const d = data.muscles[m.id];
          const open = sel === m.id;
          return html`
            <div class="${cls('mbox', open && 'is-open')}" data-key="m-${m.id}">
              <button type="button" class="${cls('mrow', d.sets >= d.target && d.target > 0 && 'is-done')}" data-act="muscle-pick" data-v="${m.id}" aria-expanded="${open ? 'true' : 'false'}">
                <span class="mrow-name">${m.name}</span>${barMarkup(d.sets, d.target)}<span class="mrow-val"><b>${fmtNum(d.sets, 1)}</b>${d.target ? `/${d.target}` : ''}</span>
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
      <section class="box pad" aria-label="Verhältnis">
        <h2 class="box-title">Verhältnis in vier Wochen</h2>
        ${pair('Drücken', sym.push, 'Ziehen', sym.pull, sym.pushPullStatus)}
        ${pair('Oberkörper', sym.upper, 'Unterkörper', sym.lower, sym.upperLowerStatus)}
      </section>
      <div class="box list">${linkRow('target', 'Wochenziele ändern', 'Arbeitssätze je Muskelgruppe', 'volume-targets')}</div>`;
  }
};
Actions['muscle-range'] = (el) => { S.ui.body.muscleRange = el.dataset.v === '4w' ? '4w' : 'week'; haptic(); renderView('stats'); };
Actions['muscle-pick'] = (el) => {
  S.ui.body.muscle = S.ui.body.muscle === el.dataset.v ? null : el.dataset.v;
  haptic();
  renderView('stats');
};
