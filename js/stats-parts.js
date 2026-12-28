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
Actions['stats-page'] = (el) => {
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

/** Striche: ein Strich je Satz, halbe Sätze (Nebenmuskel) als halber Strich, offene bis zum Ziel blass. */
export function ticks(count, target) {
  const full = Math.floor(count + 0.001);
  const half = count - full >= 0.25;
  const n = Math.max(full + (half ? 1 : 0), Math.ceil(target));
  return html`<span class="ticks" aria-hidden="true">${Array.from({ length: Math.min(n, 40) }, (_, i) => html`<i class="${cls(i < full && 'on', i === full && half && 'half')}"></i>`)}</span>`;
}

/** Sätze einer Übung als eine Zeile: „82,5 × 8 · 82,5 × 7 +1“; Aufwärmsätze blass, Dropstufen mit Pfeil. */
export function setsText(sets, unit) {
  return html`<span class="sets">${sets.map((s, i) => html`${i ? raw('<i class="sep"> · </i>') : ''}<span class="${cls(s.type === 'warmup' && 'is-warmup')}">${fmtSetShort(s)}${s.type === 'dropset' && s.drops && s.drops.length
    ? s.drops.map((d) => ` ↓ ${fmtNum(d.weight)} × ${fmtNum(d.reps)}`).join('') : ''}</span>`)} <small>${unit === 'pin' ? 'Pin' : unitLabel(unit)}</small></span>`;
}

export function signed(n, digits = 0, suffix = '') {
  const v = Number(n) || 0;
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmtNum(Math.abs(v), digits)}${suffix}`;
}
