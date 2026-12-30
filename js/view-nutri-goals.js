/* Ernährung › Ziele: fünf Werte, auf Wunsch eigene Werte für Trainingstage, Verlauf der Ziele. */

import {
  raw, html, cls, icon, todayIso, addDays, fmtDate, fmtNum, numToInput, parseKcal, plural, haptic
} from './utils.js';
import { S } from './state.js';
import { toast, renderView } from './ui.js';
import { Actions, Changes } from './registry.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, nonNeg, isTrainingDay, kcalFromMacros } from './nutrition-logic.js';
import { weightOn } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { goalPlanRow } from './goal-plan.js';

const goalLine = (src) => NUTRI_KEYS.filter((k) => src[k]).map((k) => `${NUTRI_META[k].short} ${fmtN(k, src[k])}${k === 'kcal' ? '' : ' g'}`).join(' · ') || 'kein Ziel';

/** Passen die Makros zu den Kalorien? Nur, wenn Kohlenhydrate, Eiweiß und Fett alle gesetzt sind. */
function macroCheck(v) {
  if (!v.kcal || !v.carbs || !v.protein || !v.fat) return null;
  const sum = Math.round(kcalFromMacros(v));
  return { sum, diff: sum - v.kcal };
}

/** Oben das Ziel von heute und wie es sich auf die drei Makros verteilt (nach Kalorien). */
function splitMarkup(v, label) {
  const parts = [['carbs', 4], ['protein', 4], ['fat', 9]].map(([k, f]) => ({ k, kcal: (v[k] || 0) * f })).filter((p) => p.kcal > 0);
  const sum = parts.reduce((n, p) => n + p.kcal, 0);
  if (!v.kcal && !sum) return '';
  return html`
    <section class="box gsplit" aria-label="${label}">
      <p class="gs-cap">${label}</p>
      <p class="gs-big"><b>${v.kcal ? fmtN('kcal', v.kcal) : '–'}</b> kcal</p>
      ${sum ? html`
        <div class="gs-bar" aria-hidden="true">${parts.map((p) => html`<span data-k="${p.k}">${Array.from({ length: Math.max(1, Math.round(p.kcal / sum * 60)) }, () => html`<i></i>`)}</span>`)}</div>
        <div class="gs-key">${parts.map((p) => html`<span data-k="${p.k}">${NUTRI_META[p.k].label} <b>${fmtNum(Math.round(p.kcal / sum * 100), 0)}${'\u00a0'}%</b></span>`)}</div>` : ''}
    </section>`;
}

export function nutriGoalsMarkup() {
  const today = todayIso();
  const rec = Nutri.goalRecord(today);
  const cur = Nutri.goals.filter((x) => x.from <= today).pop() || null;
  const trainOn = Boolean(rec && rec.trainOn);
  const kg = weightOn(Nutri.weights, today);
  const base = rec || {};
  const train = (rec && rec.train) || {};
  const eff = Object.fromEntries(NUTRI_KEYS.map((k) => [k, train[k] || base[k]]));
  const field = (set, k) => {
    const val = (set === 'train' ? train : base)[k];
    const show = (v) => (k === 'kcal' ? fmtNum(v, 0) : numToInput(v));
    return html`<input class="input num" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" data-select-on-focus
      placeholder="${set === 'train' && base[k] ? show(base[k]) : '–'}" value="${val ? show(val) : ''}"
      data-change="nutri-goal" data-set="${set}" data-k="${k}"
      aria-label="${set === 'train' ? 'Trainingstag-Ziel' : 'Tagesziel'} ${NUTRI_META[k].label} in ${NUTRI_META[k].unit}">`;
  };
  const check = (v, label) => {
    const c = macroCheck(v);
    if (!c) return '';
    const near = Math.abs(c.diff) <= Math.max(60, v.kcal * 0.03);
    return html`<p class="${cls('goal-check', !near && 'is-off')}">${label}die Makros ergeben zusammen <b>${fmtNum(c.sum, 0)} kcal</b>${near ? ', das passt.' : `, ${fmtNum(Math.abs(c.diff), 0)} kcal ${c.diff > 0 ? 'mehr' : 'weniger'} als dein Kalorienziel.`}</p>`;
  };
  const hist = Nutri.goals.slice().reverse();
  const open = S.ui.nutri.goalHistOpen;

  const isTrain = trainOn && isTrainingDay(today);
  return html`
    ${splitMarkup(isTrain ? eff : base, trainOn ? (isTrain ? 'Dein Ziel heute, Trainingstag' : 'Dein Ziel heute, Ruhetag') : 'Dein Ziel an jedem Tag')}
    <section class="box goals" aria-label="Tagesziele">
      <div class="${cls('goal-grid', trainOn && 'has-train')}">
        <span class="goal-cap"></span><span class="goal-cap">${trainOn ? 'Ruhetag' : 'Jeden Tag'}</span>${trainOn ? html`<span class="goal-cap">Trainingstag</span>` : ''}
        ${NUTRI_KEYS.map((k) => html`
          <span class="goal-name" data-key="n-${k}" data-k="${k}">${NUTRI_META[k].label}${k === 'kcal' || (k === 'protein' && kg && base.protein) ? html`<small>${k === 'kcal' ? 'kcal' : `g, ${fmtNum(base.protein / kg, 1)} je Kilo`}</small>` : html`<small>g</small>`}</span>
          ${field('base', k)}${trainOn ? field('train', k) : ''}`)}
      </div>
      <div class="goal-notes">
        ${trainOn ? html`${check(base, 'Ruhetag: ')}${check(eff, 'Trainingstag: ')}` : check(base, '')}
        <p class="hint">Leer heißt: kein Ziel.${trainOn ? ' Am Trainingstag gilt für leere Felder der Ruhetag-Wert.' : ''}</p>
      </div>
    </section>

    <section class="box goal-plan">${goalPlanRow('Aus deinem Verbrauch und dem Tempo, das du willst')}</section>

    <label class="switch-row goal-switch">
      <span class="switch-text"><b>Eigenes Ziel an Trainingstagen</b>
        <small>Gilt an Tagen, an denen du trainierst. Heute: ${isTrainingDay(today) ? 'Trainingstag' : 'Ruhetag'}.</small></span>
      <input type="checkbox" class="switch" data-change="nutri-goal-train" ${trainOn ? raw('checked') : ''}>
    </label>

    <p class="hint goal-since">${cur ? `Gültig seit ${cur.from === today ? 'heute' : fmtDate(cur.from, 'numeric')}. ` : (Nutri.goals.length ? '' : 'Noch keine Ziele festgelegt. ')}Änderungen gelten ab heute, frühere Tage behalten ihr damaliges Ziel.</p>

    ${hist.length ? html`
      <section class="box fold">
        <button type="button" class="fold-head" data-act="nutri-goal-hist" aria-expanded="${open ? 'true' : 'false'}">
          <b>Frühere Ziele</b><span>${plural(hist.length, 'Zeitraum', 'Zeiträume')}</span>${icon('chevron-down')}
        </button>
        ${open ? html`<ul class="goal-hist">${hist.map((g, i) => {
          const until = i > 0 ? addDays(hist[i - 1].from, -1) : null;
          return html`<li><b>${fmtDate(g.from, 'numeric')}${until ? ` – ${fmtDate(until, 'numeric')}` : ' – heute'}</b>
            <span>${goalLine(g)}</span>
            ${g.trainOn ? html`<span>Trainingstag: ${goalLine(Object.fromEntries(NUTRI_KEYS.map((k) => [k, g.train[k] || g[k]])))}</span>` : ''}</li>`;
        })}</ul>` : ''}
      </section>` : ''}`;
}

Actions['nutri-goal-hist'] = () => { S.ui.nutri.goalHistOpen = !S.ui.nutri.goalHistOpen; renderView('nutrition'); };

/** Neuer Ziel-Datensatz ab heute auf Basis des aktuell gültigen. */
function nextGoalFromToday() {
  const today = todayIso();
  const rec = Nutri.goalRecord(today);
  const next = { from: today, trainOn: Boolean(rec && rec.trainOn), train: {} };
  for (const k of NUTRI_KEYS) {
    next[k] = (rec && rec[k]) || null;
    next.train[k] = (rec && rec.train && rec.train[k]) || null;
  }
  return next;
}

Changes['nutri-goal'] = (el) => {
  const k = el.dataset.k;
  if (!NUTRI_KEYS.includes(k)) return;
  const rawV = String(el.value || '').trim();
  // Kalorien mit Tausenderpunkt („2.500“) wie überall bei kcal lesen – parseNum allein ergäbe 2,5
  const v = rawV === '' ? null : nonNeg(k === 'kcal' ? parseKcal(rawV) : rawV, k === 'kcal' ? 20000 : 2000);
  if (rawV !== '' && v === null) { toast('Bitte eine Zahl eintragen.', { type: 'warn' }); renderView('nutrition'); return; }
  const next = nextGoalFromToday();
  const isTrain = el.dataset.set === 'train';
  if (isTrain) next.train[k] = v; else next[k] = v;
  Nutri.setGoal(next);
  renderView('nutrition');
  toast(`${isTrain ? 'Trainingstag · ' : ''}${NUTRI_META[k].label}: ${v ? `${fmtN(k, v)} ${NUTRI_META[k].unit}` : (isTrain ? 'wie Ruhetag' : 'kein Ziel')}`, { type: 'success', duration: 1800 });
};

Changes['nutri-goal-train'] = (el) => {
  const next = nextGoalFromToday();
  next.trainOn = el.checked;
  Nutri.setGoal(next);
  haptic();
  renderView('nutrition');
};

