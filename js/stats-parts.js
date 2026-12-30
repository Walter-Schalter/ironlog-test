/* Fortschritt: Seitenwechsel mit Zurück und gemeinsame Bausteine der Fortschritt-Seiten. */

import { raw, html, cls, icon, todayIso, addDays, mondayOf, isoWeek, fmtNum, haptic } from './utils.js';
import { isWorkoutSession, unitLabel } from './workout-math.js';
import { fmtSetShort } from './training-logic.js';
import { S } from './state.js';
import { renderView, enterSub, leaveSub, switchTab } from './ui.js';
import { Actions } from './registry.js';

const trail = [];

/** back: von einem anderen Reiter geöffnet – Zurück führt dorthin statt zur Hauptseite. */
export function openStatsPage(page, back = null) {
  if (S.ui.tab !== 'stats') switchTab('stats');
  trail.push({ page: S.ui.statsTab, y: window.scrollY, back });
  S.ui.statsTab = page;
  if (page === 'sessions') { const n = new Date(); S.ui.calYear = n.getFullYear(); S.ui.calMonth = n.getMonth(); }      // auch wenn die App über den Monatswechsel offen war
  enterSub(goBack);
  haptic();
  renderView('stats');
  window.scrollTo(0, 0);
}
function goBack() {
  const prev = trail.pop() || { page: 'overview', y: 0 };
  if (prev.back) { resetStatsPages(); prev.back(); return; }
  S.ui.statsTab = prev.page;
  if (prev.page !== 'overview') enterSub(goBack);
  renderView('stats');
  window.scrollTo(0, prev.y);
}
/** Beim Verlassen des Reiters: nächstes Mal wieder mit der Hauptseite beginnen. */
export function resetStatsPages() {
  trail.length = 0;
  S.ui.statsTab = 'overview';
  S.ui.prog.weekMonday = null;
  leaveSub();
}
Actions['stats-page'] = (el, e) => {
  const hit = e && e.target && e.target.closest ? e.target.closest('[data-m]') : null;      // direkt auf einen Muskel getippt: gleich dessen Einzelheiten
  if (el.dataset.v === 'muscles') { S.ui.body.muscle = hit ? hit.dataset.m : null; S.ui.body.muscleRange = 'week'; }
  if (el.dataset.monday) S.ui.prog.weekMonday = el.dataset.monday;
  openStatsPage(el.dataset.v);
};

/** Gezeigte Woche: gewählt, sonst die laufende. Ist die noch leer (Montag!), zählt die letzte. */
export function shownMonday() {
  const cur = mondayOf(todayIso());
  if (S.ui.prog.weekMonday) return S.ui.prog.weekMonday;
  const has = (mon) => S.sessions.some((s) => isWorkoutSession(s) && s.date >= mon && s.date <= addDays(mon, 6));
  return !has(cur) && has(addDays(cur, -7)) ? addDays(cur, -7) : cur;
}
export function weekName(monday) {
  const cur = mondayOf(todayIso());
  return monday === cur ? 'Diese Woche' : monday === addDays(cur, -7) ? 'Letzte Woche' : `Woche ${isoWeek(monday)}`;
}

export const linkRow = (iconName, title, sub, act, attrs = '') => html`
  <button type="button" class="row" data-act="${act}" ${raw(attrs)}>
    <span class="row-icon">${icon(iconName)}</span>
    <span class="row-text"><span class="row-title">${title}</span>${sub ? html`<span class="row-sub">${sub}</span>` : ''}</span>
    <span class="row-end">${icon('chevron-right')}</span>
  </button>`;

/** Ruhige Zeile ohne Symbol: führt eine Seite weiter. */
export const goRow = (title, sub, act, attrs = '') => html`
  <button type="button" class="go" data-act="${act}" ${raw(attrs)}><span class="go-title">${title}</span>${sub ? html`<span class="go-sub">${sub}</span>` : ''}${icon('chevron-right')}</button>`;

/** Gemeinsame Länge der Satz-Bänder einer Liste: Ein Satz ist überall gleich breit, das längste Band füllt die Zeile. */
export const bandScale = (rows) => Math.max(1, ...rows.map((r) => Math.max(Math.ceil(r.count), r.target)));
/**
 * Lichtband für Sätze: ein Stück je Satz bis zum Ziel, was darüber hinausgeht, hängt gedämpft daran. Halbe Sätze (Nebenmuskel) füllen ein halbes Stück.
 * Bei sehr vielen Sätzen (vier Wochen) ein durchgehendes Band bis zum Ziel.
 */
export function setsBand(count, target, scale) {
  if (scale > 26) return html`<span class="band sband is-flow" aria-hidden="true"><i class="${cls(target > 0 && count >= target && 'is-on')}" style="--part:${(target ? Math.min(1, count / target) * 100 : count ? 100 : 0).toFixed(1)}%"></i></span>`;
  return html`<span class="band sband" style="--n:${scale}" aria-hidden="true">${Array.from({ length: Math.max(target, Math.ceil(count)) }, (_, i) => {
    const part = Math.min(1, Math.max(0, count - i));
    return html`<i class="${cls(part === 1 && 'is-on', i >= target && target > 0 && 'is-more')}" style="--i:${i};--m:${(i / Math.max(1, scale - 1)).toFixed(2)}${part > 0 && part < 1 ? `;--part:${part * 100}%` : ''}"></i>`;
  })}</span>`;
}

/** Sätze einer Übung als eine Zeile: „82,5 × 8 · 82,5 × 7 +1“; Aufwärmsätze blass, Dropstufen mit Pfeil. */
export function setsText(sets, unit) {
  const dot = (i) => (i < sets.length - 1 ? raw('<i class="sep"> ·</i>') : '');       // hängt am Satz: nie am Zeilenanfang
  return html`<span class="sets">${sets.map((s, i) => html`${i ? ' ' : ''}<span class="${cls(s.type === 'warmup' && 'is-warmup')}">${fmtSetShort(s)}${s.type === 'dropset' && s.drops && s.drops.length ? '' : dot(i)}</span>${s.type === 'dropset' && s.drops
    ? s.drops.map((d, k) => html` <span>↓ ${fmtNum(d.weight)} × ${fmtNum(d.reps)}${k === s.drops.length - 1 ? dot(i) : ''}</span>`) : ''}`)}\u00a0<small>${unit === 'pin' ? 'Pin' : unitLabel(unit)}</small></span>`;
}

export function signed(n, digits = 0, suffix = '') {
  const v = Number(n) || 0;
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmtNum(Math.abs(v), digits)}${suffix}`;
}
