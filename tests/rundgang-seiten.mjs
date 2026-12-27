/* Seiten der neuen App für tests/rundgang.mjs: [Name, Weg dorthin] */
import { DEMO_NOW } from './demo-daten.mjs';
export default ({ tab, act, seq, day }) => {
  const later = (min) => async (p) => { await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + min * 60000)); };
  const check = (n) => async (p) => { for (let i = 0; i < n; i++) { await later(i * 2.4)(p); await p.locator('.set:not(.is-done) [data-act="set-toggle"]').first().click(); await p.waitForTimeout(260); } };
  const wk = tab('workout');
  return [
    ['training', wk],
    ['training-laeuft', seq(wk, check(6), later(13.7), async (p) => { await p.locator('.set-input').last().fill('9'); await p.waitForTimeout(200); })],
    ['training-fertig', seq(wk, check(13), later(48))],
    ['training-gespeichert', seq(wk, async (p) => { await p.locator('[data-act="open-calendar"]').click(); await p.waitForTimeout(350); await p.locator('.cal-day.is-workout').last().click(); await p.waitForTimeout(350); })],
    ['training-pause', seq(wk, async (p) => { await p.locator('.week .wday').nth(2).click(); await p.waitForTimeout(300); })]
  ];
};
