/* Seiten der neuen App für tests/rundgang.mjs: [Name, Weg dorthin] */
import { DEMO_NOW } from './demo-daten.mjs';
export default ({ tab, act, seq, day }) => {
  const later = (min) => async (p) => { await p.clock.setFixedTime(new Date(new Date(DEMO_NOW).getTime() + min * 60000)); };
  const check = (n) => async (p) => { for (let i = 0; i < n; i++) { await later(i * 2.4)(p); await p.locator('.set:not(.is-done) [data-act="set-toggle"]').first().click(); await p.waitForTimeout(260); } };
  const wk = tab('workout');
  const nu = tab('nutrition');
  const st = tab('stats');
  const bo = tab('body');
  const tap = (sel, wait = 380) => async (p) => { await p.locator(sel).first().click(); await p.waitForTimeout(wait); };
  const fill = (sel, v) => async (p) => { await p.locator(sel).first().fill(v); await p.waitForTimeout(250); };
  const page = (v) => tap(`[data-act="stats-page"][data-v="${v}"]`);
  return [
    ['training', wk],
    ['training-laeuft', seq(wk, check(6), later(13.7), async (p) => { await p.locator('.set-input').last().fill('9'); await p.waitForTimeout(200); })],
    ['training-fertig', seq(wk, check(13), later(48))],
    ['teilen', seq(st, page('sessions'), tap('.srec', 450), tap('[data-act="log-recap"]', 900))], ['teilen-hell', seq(st, page('sessions'), tap('.srec', 450), tap('[data-act="log-recap"]', 900), tap('[data-recap-style="light"]', 400))], ['teilen-foto', seq(st, page('sessions'), tap('.srec', 450), tap('[data-act="log-recap"]', 900), tap('[data-recap-style="clear"]', 400))],
    ['training-gespeichert', seq(wk, async (p) => { await p.locator('[data-act="open-calendar"]').click(); await p.waitForTimeout(350); await p.locator('.cal-day.is-workout').last().click(); await p.waitForTimeout(350); })],
    ['training-nachgeholt', seq(wk, async (p) => { await p.locator('.bar-date').click(); await p.waitForTimeout(400); const c = p.locator('.cal-day.is-madeup').first(); if (await c.count()) { await c.click(); await p.waitForTimeout(500); } })],
    ['training-pause', seq(wk, async (p) => { await p.locator('.week .wday').nth(2).click(); await p.waitForTimeout(300); })],
    ['essen', nu],
    ['essen-gestern', seq(nu, async (p) => { await p.evaluate(() => document.querySelector('.week--food').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 100 }))); await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 250, clientY: 100 }))); await p.waitForTimeout(300); })],
    ['essen-info', seq(nu, tap('[data-act="nutri-day-info"]'))],
    ['essen-mehr', seq(nu, tap('[data-act="nutri-more"]'))],
    ['essen-mahlzeit', seq(nu, tap('[data-act="nutri-meal"]'))],
    ['essen-kalender', seq(nu, tap('[data-act="nutri-calendar"]'))],
    ['essen-suche', seq(nu, tap('[data-act="nutri-add"]', 500))],
    ['essen-suche-menge', seq(nu, tap('[data-act="nutri-add"]', 500), fill('[data-n-input="q"]', 'skyr 250'))],
    ['essen-menge', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="pick"]', 500))],
    ['essen-eintrag', seq(nu, tap('.nrow-main', 500))],
    ['essen-schnell', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="quick"]', 500), fill('input[data-k="protein"]', '30'), fill('input[data-k="carbs"]', '60'))],
    ['essen-netto', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="net"]', 500))],
    ['essen-anlegen', seq(nu, tap('[data-act="nutri-add"]', 500), tap('[data-n="new"]', 500))],
    ['essen-dailys', seq(nu, tap('[data-act="nutri-dailies"]', 450))],
    ['essen-daily-neu', seq(nu, tap('[data-act="nutri-dailies"]', 450), tap('[data-daily-add]', 450))],
    ['essen-text', seq(nu, tap('[data-act="nutri-paste"]', 500))],
    ['essen-vortag', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="copy"]', 500))],
    ['essen-verlauf', seq(nu, tap('[data-act="nutri-page"]'))],
    ['essen-verlauf30', seq(nu, tap('[data-act="nutri-page"]'), tap('[data-act="nutri-range"][data-v="30"]'), tap('.nbar-hit >> nth=20'))],
    ['essen-tag', seq(nu, tap('[data-act="nutri-page"]'), tap('[data-act="nutri-day-open"] >> nth=2'))],
    ['essen-ziele', seq(nu, tap('[data-act="nutri-more"]'), tap('[data-value="goals"]'))],
    ['fort', st], ['fort-ziele', seq(st, page('muscles'), tap('[data-act="volume-targets"]', 450))],
    ['fort-woche', seq(st, page('week'))], ['fort-woche-item', seq(st, page('week'), tap('[data-act="week-item"]', 450))], ['fort-woche-wahl', seq(st, page('week'), tap('[data-act="week-base"]', 450))],
    ['fort-uebungen', seq(st, page('exercises'))], ['fort-uebung', seq(st, tap('.srow'))], ['fort-uebung-tipp', seq(st, tap('.srow'), async (p) => { const b = await p.locator('#prog-chart').boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + 90); await p.waitForTimeout(250); })],
    ['fort-muskeln', seq(st, page('muscles'))], ['fort-muskel', seq(st, page('muscles'), tap('[data-act="muscle-range"][data-v="4w"]'), tap('.mbox .mrow >> nth=1'))],
    ['fort-einheiten', seq(st, page('sessions'))], ['fort-tag', seq(st, page('sessions'), tap('.srec', 450))], ['fort-nachtrag', seq(st, page('sessions'), tap('.cal-day.is-open, .cal-day.is-rest', 450))],
    ['koerper-plan', seq(bo, tap('[data-act="goal-plan"]', 450))],
    ['koerper', bo], ['koerper-alles', seq(bo, tap('[data-act="body-range"][data-v="ALL"]'))], ['koerper-info', seq(bo, tap('[data-act="body-info"]', 450))], ['koerper-ziel', seq(bo, tap('[data-act="weight-goals"]', 450))],
    ['koerper-checkins', seq(bo, tap('[data-act="body-list"]'))], ['koerper-neu', seq(bo, tap('[data-act="body-checkin"]', 450))], ['koerper-masse', seq(bo, tap('[data-act="body-measure"]', 450))], ['koerper-mass', seq(bo, tap('.mline >> nth=2', 450))],
    ['plan', tab('plan')], ['plan-tag', seq(tab('plan'), tap('[data-act="plan-day"]'))], ['plan-pause', seq(tab('plan'), tap('.pday.is-rest'))],
    ['plan-uebung', seq(tab('plan'), tap('[data-act="plan-day"]'), tap('[data-act="plan-item"]', 450))], ['plan-neu', seq(tab('plan'), tap('[data-act="plan-add-day"]', 450))],
    ['plan-tag-menue', seq(tab('plan'), tap('[data-act="plan-day"]'), tap('[data-act="plan-day-menu"]', 450))], ['plan-tag-bearbeiten', seq(tab('plan'), tap('[data-act="plan-day"]'), tap('[data-act="plan-day-menu"]', 450), tap('[data-value="edit"]', 450))],
    ['plan-auswahl', seq(tab('plan'), tap('[data-act="plan-day"]'), tap('[data-act="plan-add-item"]', 450))],
    ['plan-liste', seq(tab('plan'), tap('[data-act="plan-library"]'))], ['plan-karte', seq(tab('plan'), tap('[data-act="plan-library"]'), tap('[data-act="lib-open"]'))],
    ['plan-karte-neu', seq(tab('plan'), tap('[data-act="plan-library"]'), tap('[data-act="lib-add-ex"]', 450))], ['plan-karte-aendern', seq(tab('plan'), tap('[data-act="plan-library"]'), tap('[data-act="lib-open"]'), tap('[data-act="lib-edit-ex"]', 450))],
    ['plan-geraet', seq(tab('plan'), tap('[data-act="plan-library"]'), tap('[data-act="lib-open"]'), tap('[data-act="lib-machine"]', 450))],
    ['einst', seq(tab('plan'), tap('[data-act="open-data"]'))], ['einst-farben', seq(tab('plan'), tap('[data-act="open-data"]'), tap('[data-act="theme-open"]', 450))],
    ['einst-backup', seq(tab('plan'), tap('[data-act="open-data"]'), tap('[data-act="backup-export"]', 450))], ['einst-loeschen', seq(tab('plan'), tap('[data-act="open-data"]'), tap('[data-act="delete-menu"]', 450))],
    ['einst-neu', seq(tab('plan'), tap('[data-act="open-data"]'), tap('[data-act="changelog"]', 450))], ['einst-text', seq(tab('plan'), tap('[data-act="open-data"]'), tap('[data-act="backup-paste"]', 450))]
  ];
};
