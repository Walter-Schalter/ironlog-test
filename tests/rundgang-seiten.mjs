/* Seiten der neuen App für tests/rundgang.mjs: [Name, Weg dorthin] */
import { DEMO_NOW } from './demo-daten.mjs';
export default ({ tab, act, seq, day }) => {
  const later = (min) => async (p) => { await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + min * 60000)); };
  const check = (n) => async (p) => { for (let i = 0; i < n; i++) { await later(i * 2.4)(p); await p.locator('.set:not(.is-done) [data-act="set-toggle"]').first().click(); await p.waitForTimeout(260); } };
  const wk = tab('workout');
  const nu = tab('nutrition');
  const tap = (sel, wait = 380) => async (p) => { await p.locator(sel).first().click(); await p.waitForTimeout(wait); };
  const fill = (sel, v) => async (p) => { await p.locator(sel).first().fill(v); await p.waitForTimeout(250); };
  return [
    ['training', wk],
    ['training-laeuft', seq(wk, check(6), later(13.7), async (p) => { await p.locator('.set-input').last().fill('9'); await p.waitForTimeout(200); })],
    ['training-fertig', seq(wk, check(13), later(48))],
    ['training-gespeichert', seq(wk, async (p) => { await p.locator('[data-act="open-calendar"]').click(); await p.waitForTimeout(350); await p.locator('.cal-day.is-workout').last().click(); await p.waitForTimeout(350); })],
    ['training-pause', seq(wk, async (p) => { await p.locator('.week .wday').nth(2).click(); await p.waitForTimeout(300); })],
    ['essen', nu],
    ['essen-gestern', seq(nu, async (p) => { await p.evaluate(() => document.querySelector('.week--food').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 100 }))); await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 250, clientY: 100 }))); await p.waitForTimeout(300); })],
    ['essen-info', seq(nu, tap('[data-act="nutri-day-info"]'))],
    ['essen-mehr', seq(nu, tap('[data-act="nutri-more"]'))],
    ['essen-mahlzeit', seq(nu, tap('[data-act="nutri-meal"]'))],
    ['essen-kalender', seq(nu, tap('[data-act="nutri-calendar"]'))],
    ['essen-suche', seq(nu, tap('[data-act="nutri-add"]', 500))],
    ['essen-menge', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="pick"]', 500))],
    ['essen-eintrag', seq(nu, tap('.nrow-main', 500))],
    ['essen-schnell', seq(nu, tap('[data-act="nutri-quick"]', 500), fill('input[data-k="protein"]', '30'), fill('input[data-k="carbs"]', '60'))],
    ['essen-netto', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="net"]', 500))],
    ['essen-anlegen', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="new"]', 500))],
    ['essen-dailys', seq(nu, tap('[data-act="nutri-dailies"]', 450))],
    ['essen-daily-neu', seq(nu, tap('[data-act="nutri-dailies"]', 450), tap('[data-daily-add]', 450))],
    ['essen-text', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="paste"]', 500))],
    ['essen-vortag', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="copy"]', 500))],
    ['essen-verlauf', seq(nu, tap('[data-act="nutri-page"]'))],
    ['essen-verlauf30', seq(nu, tap('[data-act="nutri-page"]'), tap('[data-act="nutri-range"][data-v="30"]'), tap('.nbar-hit >> nth=20'))],
    ['essen-tag', seq(nu, tap('[data-act="nutri-page"]'), tap('[data-act="nutri-day-open"] >> nth=2'))],
    ['essen-ziele', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="goals"]'))]
  ];
};
