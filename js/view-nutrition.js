/* Ernährung: der Tag (Stand, Woche, Dailys, Mahlzeiten, Schnellleiste) und die Unterseiten Verlauf und Ziele. */

import { WEEKDAYS_SHORT } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, isValidIso, parseIso, addDays, mondayOf, weekdayOf, fmtDate, relativeDay,
  plural, uid, clone, haptic, patch
} from './utils.js';
import { S } from './state.js';
import { toast, Sheets, actionSheet, formSheet, switchTab, renderView, emptyState, enterSub, leaveSub, roundBtn } from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { App } from './view-data.js';
import {
  TIME_RE, nowHHMM, fmtN, entryValues, sumEntries, mealsOf, usualFoods, amountNote, entryAsNow
} from './nutrition-logic.js';
import { weightOn } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { goalTile, macroMeter, barMarkup, valueTable } from './nutri-parts.js';
import { nutriOverviewMarkup } from './view-nutrition-overview.js';
import { nutriGoalsMarkup } from './view-nutri-goals.js';

export const nutriDate = () => (S.ui.nutri.date && isValidIso(S.ui.nutri.date) ? S.ui.nutri.date : todayIso());
const PAGES = { overview: 'Verlauf', goals: 'Ziele' };

Views.nutrition = {
  header() {
    const u = S.ui.nutri;
    if (PAGES[u.tab]) {
      return { title: PAGES[u.tab], back: { act: 'nutri-page', attrs: 'data-v="track"', label: 'Zurück zum Tag' } };
    }
    const date = nutriDate();
    const today = todayIso();
    const away = date !== today;
    const day = relativeDay(date) || fmtDate(date, 'weekday');
    const goal = Nutri.loaded ? Nutri.goalFor(date) : null;
    const streak = Nutri.loaded ? Nutri.mealStreak(today) : { count: 0 };
    const wd = fmtDate(date, 'weekday');
    return {
      title: day,
      lead: roundBtn('chart', 'Verlauf und Durchschnitte', 'nutri-page', 'data-v="overview"'),
      titleMarkup: html`<button type="button" class="bar-pick" data-act="nutri-calendar" aria-label="${fmtDate(date, 'full')}. Kalender öffnen"><span>${day}</span></button>`,
      subMarkup: html`<span class="bar-date"><button type="button" class="bar-day" data-act="nutri-calendar" tabindex="-1" aria-hidden="true">${day === wd ? '' : html`<span class="bar-long">${wd}, </span><span class="bar-short">${wd.slice(0, 2)}., </span>`}${fmtDate(date, 'dayMonth')}${goal && goal.trainDay ? html`<em> · Training</em>` : ''}</button>${away
        ? html`<button type="button" class="bar-jump" data-act="nutri-today" aria-label="Zurück zu heute">Heute</button>`
        : html`<button type="button" class="${cls('streak', streak.activeToday && 'is-today')}" data-act="nutri-streak" aria-label="Mahlzeiten-Serie: ${plural(streak.count, 'Tag', 'Tage')} in Folge">${icon('flame')}<b>${streak.count}</b></button>`}</span>`,
      actions: roundBtn('more', 'Mehr: Ziele, Dailys, Import, Vortag', 'nutri-more')
    };
  },
  render() {
    const host = $('#view-nutrition');
    if (!Nutri.loaded) {
      patch(host, html`<div>${emptyState({
        iconName: 'alert', title: 'Ernährungsdaten nicht erreichbar',
        text: 'Die gespeicherten Einträge konnten gerade nicht gelesen werden. Deine Daten sind unverändert.',
        action: html`<button type="button" class="btn btn--primary" data-act="nutri-retry">Erneut versuchen</button>`
      })}</div>`);
      return;
    }
    const tab = S.ui.nutri.tab;
    patch(host, tab === 'overview' ? nutriOverviewMarkup() : tab === 'goals' ? nutriGoalsMarkup() : dayMarkup());
  },
  leave() { S.ui.nutri.tab = 'track'; }
};

Actions['nutri-retry'] = async () => { await Nutri.load(); renderView(); };

/** Unterseite öffnen (Verlauf, Ziele) oder zurück zum Tag. Die Zurück-Taste führt ebenfalls zum Tag. */
export function openNutriPage(page) {
  if (S.ui.nutri.tab === page) return;
  S.ui.nutri.tab = page;
  if (page === 'track') leaveSub();
  else enterSub(() => { S.ui.nutri.tab = 'track'; renderView('nutrition'); window.scrollTo(0, 0); });
  renderView('nutrition');
  window.scrollTo(0, 0);
}
Actions['nutri-page'] = (el) => { haptic(); openNutriPage(el.dataset.v); };
Actions['nutri-goto-goals'] = () => { switchTab('nutrition'); openNutriPage('goals'); };

/* ---------- Der Tag ------------------------------------------------------------------ */
const kcalOn = (date) => sumEntries(Nutri.entriesOn(date)).kcal;

/** Dieselbe Woche wie im Training, Montag bis Sonntag. Kommende Tage sind zu sehen, aber nicht wählbar: Beim Essen zählt nur, was schon war. */
function weekStrip(date) {
  const today = todayIso();
  const first = mondayOf(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const sums = days.map(kcalOn);
  const peak = Math.max(1, ...sums);
  return html`
    <div class="week week--food" role="group" aria-label="${fmtDate(first, 'day')} bis ${fmtDate(days[6], 'day')}. Wischen zeigt andere Tage" data-swipe="nutri-week">
      ${days.map((iso, i) => {
        const goal = (Nutri.goalFor(iso) || {}).kcal || null;
        return html`
          <button type="button" class="${cls('wday', iso === date && 'is-selected', iso === today && 'is-today')}" data-act="nutri-pick" data-date="${iso}" ${iso > today ? raw('disabled') : ''}
                  aria-pressed="${iso === date ? 'true' : 'false'}" aria-label="${fmtDate(iso, 'full')}${iso === today ? ', heute' : ''}, ${sums[i] ? `${fmtN('kcal', sums[i])} kcal` : 'nichts eingetragen'}">
            <span class="wday-wd">${WEEKDAYS_SHORT[weekdayOf(iso) - 1]}</span>
            <span class="wday-num">${parseIso(iso).getDate()}</span>
            ${barMarkup(sums[i], goal || peak)}
          </button>`;
      })}
    </div>`;
}

function entryRow(e) {
  const v = entryValues(e);
  return html`
    <div class="nrow" data-key="${e.id}">
      <span class="ntime">
        <span class="tile is-time ntime-text num" aria-hidden="true">${e.time}</span>
        <input type="time" class="ntime-input" value="${e.time}" data-change="nutri-time" data-act="open-picker" data-id="${e.id}"
               aria-label="Uhrzeit von ${e.name}: ${e.time}. Tippen zum Ändern">
      </span>
      <button type="button" class="nrow-main" data-act="nutri-entry" data-id="${e.id}">
        <span class="nrow-text">
          <span class="nrow-title">${e.name}${e.kind === 'recipe' ? html` <span class="badge">Netto</span>` : ''}</span>
          ${amountNote(e) ? html`<span class="nrow-sub">${amountNote(e)}</span>` : ''}
        </span>
        <span class="nrow-end"><b>${fmtN('kcal', v.kcal)}<i> kcal</i></b><small>${fmtN('protein', v.protein)} g Eiweiß</small></span>
      </button>
    </div>`;
}

function dayMarkup() {
  const date = nutriDate();
  const today = todayIso();
  const entries = Nutri.entriesOn(date);
  const tot = sumEntries(entries);
  const goal = Nutri.goalFor(date) || {};
  const { due } = Nutri.dailyStatusOn(date);
  const meals = mealsOf(entries);
  const before = Nutri.entriesOn(addDays(date, -1)).length;
  const usual = date === today ? usualFoods(Nutri.log, date, nowHHMM()).map((e) => entryAsNow(e, Nutri.food(e.foodId))) : [];

  return html`
    ${weekStrip(date)}

    <button type="button" class="box lit stand" data-act="nutri-day-info" data-date="${date}" aria-label="Tagesstand, tippen für alle Werte">
      <span class="stand-two">${goalTile('kcal', tot.kcal, goal.kcal)}${goalTile('protein', tot.protein, goal.protein)}</span>
      <span class="nums stand-mac">${macroMeter('carbs', tot.carbs, goal.carbs)}${macroMeter('fat', tot.fat, goal.fat)}${macroMeter('fiber', tot.fiber, goal.fiber)}</span>
    </button>
    ${Nutri.hasGoals() ? '' : html`<button type="button" class="btn btn--tonal btn--block" data-act="nutri-page" data-v="goals">${icon('target')}Tagesziele festlegen</button>`}

    <div class="acts acts--food">
      <button type="button" class="btn btn--tonal" data-act="nutri-paste" aria-label="Nährwerte aus Text einfügen">${icon('clipboard')}<span>Text</span></button>
      <button type="button" class="btn btn--primary" data-act="nutri-add">${icon('plus')}<span>Eintragen</span></button>
      <button type="button" class="btn btn--tonal" data-act="nutri-scan" aria-label="Barcode scannen">${icon('scan')}<span>Scan</span></button>
    </div>

    ${due.length ? html`
      <div class="${cls('dailies', due.length % 2 === 0 && 'is-even')}" role="group" aria-label="Dailys" style="--rows:${Math.ceil(due.length / 2)}">
        ${due.map((d) => {
          const done = Nutri.isDailyDone(d.id, date);
          return html`<button type="button" class="${cls('daily', done && 'is-done')}" data-act="nutri-daily" data-id="${d.id}" data-key="${d.id}" aria-pressed="${done ? 'true' : 'false'}"><i>${done ? icon('check') : ''}</i><span>${d.name}</span></button>`;
        })}
        <button type="button" class="daily daily--edit" data-act="nutri-dailies" aria-label="Dailys verwalten">${icon('pencil')}${due.length % 2 ? html`<span>Ändern</span>` : ''}</button>
      </div>` : ''}

    ${usual.length ? html`
      <section class="often" data-key="often">
        <p class="often-cap" id="often-cap">Gewohnt</p>
        <div class="usual" role="group" aria-labelledby="often-cap">
          ${usual.map((e) => html`<button type="button" class="usual-btn" data-act="nutri-usual" data-id="${e.id}" data-key="u-${e.id}" aria-label="${[e.name, amountNote(e)].filter(Boolean).join(', ')} eintragen">
            <span><b>${e.name}</b><small>${fmtN('kcal', entryValues(e).kcal)} kcal</small></span>${icon('plus')}</button>`)}
        </div>
      </section>` : ''}

    ${meals.length ? html`<div class="box meals" data-key="meals">${meals.map((m) => html`
      <section class="meal" data-key="m-${m.id}">
        <button type="button" class="meal-head" data-act="nutri-meal" data-id="${m.id}" aria-label="${m.label}: ${fmtN('kcal', m.totals.kcal)} kcal. Aktionen für die ganze Mahlzeit">
          <b>${m.label}</b><span>${fmtN('kcal', m.totals.kcal)} kcal</span>${icon('more')}
        </button>
        <div class="nlist">${m.entries.map(entryRow)}</div>
      </section>`)}</div>` : ''}

    ${entries.length ? '' : html`
      <div class="box day-empty">
        <span class="empty-icon">${icon('apple')}</span>
        <p class="empty-title">${date === today ? 'Heute noch nichts' : 'Nichts eingetragen'}</p>
        ${before ? html`<button type="button" class="btn btn--tonal btn--block" data-act="nutri-copy">${icon('copy')}Vom Vortag übernehmen</button>` : ''}
      </div>`}
`;
}

/* ---------- Tag wechseln -------------------------------------------------------------- */
export function setNutriDate(date) {
  const today = todayIso();
  if (!isValidIso(date)) return;
  if (date > today) date = today;
  S.ui.nutri.date = date === today ? null : date;
  renderView('nutrition');
}
Actions['nutri-today'] = () => { haptic(); setNutriDate(todayIso()); };
Actions['nutri-pick'] = (el) => { haptic(); setNutriDate(el.dataset.date); };
Actions['nutri-week'] = (el, ev, dir) => {
  // Zurück zum letzten Tag der Woche davor: montags ist das gestern
  const next = addDays(mondayOf(nutriDate()), dir < 0 ? -1 : 13);
  if (dir > 0 && nutriDate() === todayIso()) return;
  haptic();
  setNutriDate(next);
};
Changes['nutri-pick-date'] = (el) => { if (isValidIso(el.value)) { Sheets.closeAll(); setNutriDate(el.value); } };

/** Monatskalender: jeder Tag zeigt als kleiner Balken, wie viel des Kalorienziels gegessen wurde. */
Actions['nutri-calendar'] = () => {
  const sel = nutriDate();
  const today = todayIso();
  let first = `${sel.slice(0, 7)}-01`;
  const body = () => {
    const n = new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)), 0).getDate();
    const days = Array.from({ length: n }, (_, i) => addDays(first, i));
    const peak = Math.max(1, ...days.map(kcalOn));
    return html`
      <div class="cal-nav">
        <button type="button" class="icon-btn" data-cal="-1" aria-label="Vorheriger Monat">${icon('chevron-left')}</button>
        <b>${fmtDate(first, 'month')}</b>
        <button type="button" class="icon-btn" data-cal="1" aria-label="Nächster Monat" ${first.slice(0, 7) >= today.slice(0, 7) ? raw('disabled') : ''}>${icon('chevron-right')}</button>
        <span class="icon-btn datepick">${icon('calendar')}<input type="date" value="${sel}" max="${today}" data-act="open-picker" data-change="nutri-pick-date" aria-label="Bestimmtes Datum wählen"></span>
      </div>
      <div class="cal cal--food" role="grid">
        ${WEEKDAYS_SHORT.map((w) => html`<span class="cal-wd" aria-hidden="true">${w}</span>`)}
        ${Array.from({ length: weekdayOf(first) - 1 }, () => html`<span></span>`)}
        ${days.map((d, i) => {
          const sum = kcalOn(d);
          const goal = (Nutri.goalFor(d) || {}).kcal || peak;
          return html`<button type="button" class="${cls('cal-day', !sum && 'is-none', d === today && 'is-today', d === sel && 'is-selected')}" data-cal-day="${d}" ${d > today ? raw('disabled') : ''}
            aria-label="${fmtDate(d, 'full')}, ${sum ? `${fmtN('kcal', sum)} kcal` : 'nichts eingetragen'}"><b>${i + 1}</b>${sum ? barMarkup(sum, goal) : html`<span class="bar bar--none"></span>`}</button>`;
        })}
      </div>`;
  };
  Sheets.open({
    title: 'Kalender', className: 'layer--cal', body: body(),
    onMount(el, handle) {
      el.addEventListener('click', (e) => {
        const day = e.target.closest('[data-cal-day]');
        if (day && !day.disabled) { handle.close(); haptic(); setNutriDate(day.dataset.calDay); return; }
        const b = e.target.closest('[data-cal]');
        if (!b || b.disabled) return;
        const d = new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1 + Number(b.dataset.cal), 1);
        first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
        handle.setBody(body());
      });
    }
  });
};

/* ---------- Tagesstand, Serie, Dailys, Mehr -------------------------------------------- */
Actions['nutri-streak'] = () => {
  haptic();
  const s = Nutri.mealStreak(todayIso());
  if (!s.count) toast('Noch keine Serie. Trag heute etwas ein, dann beginnt sie.');
  else if (s.activeToday) toast(`${plural(s.count, 'Tag', 'Tage')} in Folge eingetragen. Bestwert: ${plural(s.best, 'Tag', 'Tage')}.`);
  else toast(`${plural(s.count, 'Tag', 'Tage')} in Folge. Trag heute noch etwas ein, damit es weitergeht.`);
};

/** Alle Werte eines Tages. Aus dem Verlauf (full) mit Einträgen und Weg zum Tag. */
export function openDayInfo(date, { full = false } = {}) {
  const entries = Nutri.entriesOn(date);
  const goal = Nutri.goalFor(date);
  const done = Nutri.doneDailiesOn(date);
  Sheets.open({
    title: relativeDay(date) || fmtDate(date, 'weekday'),
    subtitle: `${fmtDate(date, 'dayMonth')} · ${plural(entries.length, 'Eintrag', 'Einträge')}`,
    className: 'layer--day',
    body: html`
      ${valueTable(sumEntries(entries), goal, { kg: weightOn(Nutri.weights, date) })}
      ${full ? html`
        <ul class="day-list">${entries.map((e) => html`<li><span>${e.time}</span><span>${e.name}${amountNote(e) ? html`<small>${amountNote(e)}</small>` : ''}</span><b>${fmtN('kcal', entryValues(e).kcal)} kcal</b></li>`)}</ul>
        ${done.length ? html`<p class="hint day-dailies">${icon('check')}${done.map((d) => d.name).join(', ')}</p>` : ''}` : ''}
      <button type="button" class="btn btn--block ${full ? 'btn--primary' : ''}" data-day-go>${full ? 'Tag öffnen' : 'Ziele ändern'}</button>`,
    onMount(el, handle) {
      el.addEventListener('click', (e) => {
        if (!e.target.closest('[data-day-go]')) return;
        handle.close();
        if (full) { openNutriPage('track'); setNutriDate(date); } else openNutriPage('goals');
      });
    }
  });
}
Actions['nutri-day-info'] = (el) => { haptic(); openDayInfo(el.dataset.date); };

Actions['nutri-daily'] = (el) => { Nutri.toggleDaily(el.dataset.id, nutriDate()); haptic(); renderView('nutrition'); };

Actions['nutri-more'] = async () => {
  const before = Nutri.entriesOn(addDays(nutriDate(), -1)).length;
  const pick = await actionSheet({
    title: 'Ernährung',
    actions: [
      { value: 'calendar', label: 'Kalender', icon: 'calendar' },
      { value: 'goals', label: 'Tagesziele', icon: 'target' },
      { value: 'dailies', label: 'Dailys', icon: 'check-circle', hint: '' },
      { value: 'quick', label: 'Schnell eintragen', icon: 'bolt', hint: '' },
      { value: 'copy', label: 'Vom Vortag übernehmen', icon: 'copy', disabled: !before, hint: before ? plural(before, 'Eintrag', 'Einträge') : 'Am Vortag ist nichts eingetragen' }
    ]
  });
  if (pick === 'goals') openNutriPage('goals');
  else if (pick === 'calendar') Actions['nutri-calendar']();
  else if (pick === 'dailies') Actions['nutri-dailies']();
  else if (pick === 'quick') Actions['nutri-quick']();
  else if (pick === 'copy') Actions['nutri-copy']();
};

/* ---------- Mahlzeit als Ganzes, Gewohntes mit einem Tipp -------------------------------- */
const undo = (run) => ({ label: 'Rückgängig', run: () => { run(); renderView('nutrition'); } });

Actions['nutri-meal'] = async (el) => {
  const date = nutriDate();
  const today = todayIso();
  const meal = mealsOf(Nutri.entriesOn(date)).find((m) => m.id === el.dataset.id);
  if (!meal) return;
  const pick = await actionSheet({
    title: meal.label,
    subtitle: `${plural(meal.entries.length, 'Eintrag', 'Einträge')} · ${fmtN('kcal', meal.totals.kcal)} kcal · ${fmtN('protein', meal.totals.protein)} g Eiweiß`,
    actions: [
      { value: 'again', label: date === today ? 'Nochmal eintragen' : 'Heute nochmal eintragen', icon: 'copy', hint: '' },
      { value: 'time', label: 'Uhrzeit für alle ändern', icon: 'history' },
      { value: 'delete', label: 'Mahlzeit löschen', icon: 'trash', danger: true }
    ]
  });
  if (pick === 'again') {
    const copies = meal.entries.map((e, i) => ({ ...clone(e), id: uid('ne'), date: today, time: nowHHMM(), createdAt: Date.now() + i }));
    Nutri.saveEntries(copies);
    haptic('success');
    setNutriDate(today);
    toast(`${plural(copies.length, 'Eintrag', 'Einträge')} heute eingetragen`, { type: 'success', action: undo(() => Nutri.deleteEntries(copies.map((c) => c.id))) });
  } else if (pick === 'delete') {
    Nutri.deleteEntries(meal.entries.map((e) => e.id));
    renderView('nutrition');
    toast(`${meal.label} gelöscht`, { action: undo(() => Nutri.saveEntries(meal.entries)) });
  } else if (pick === 'time') {
    const res = await formSheet({
      title: 'Uhrzeit ändern', subtitle: meal.label,
      fields: [{ type: 'custom', name: 'time', render: (id) => html`<div class="field"><label class="field-label" for="${id}">Uhrzeit</label><input class="input num" type="time" id="${id}" value="${meal.entries[0].time}"></div>`, read: (form, values) => { values.time = form.querySelector('input[type="time"]').value; } }],
      validate: (v) => (TIME_RE.test(v.time) ? null : 'Bitte eine Uhrzeit wählen.')
    });
    if (!res) return;
    Nutri.saveEntries(meal.entries.map((e) => ({ ...e, time: res.time })));
    renderView('nutrition');
    toast(`${meal.label}: jetzt ${res.time} Uhr`, { action: undo(() => Nutri.saveEntries(meal.entries)) });
  }
};

/** Ein früherer Eintrag als Vorlage: gleiche Menge, aktuelle Werte des Lebensmittels, jetzt. */
export function logLike(e, date = todayIso()) {
  const food = Nutri.food(e.foodId);
  const next = { ...clone(entryAsNow(e, food)), id: uid('ne'), date, time: nowHHMM(), createdAt: Date.now() };
  if (food) Nutri.markUsed(food);
  Nutri.saveEntries([next]);
  haptic('success');
  if (S.ui.tab === 'nutrition') renderView('nutrition');
  toast(`${[next.name, amountNote(next)].filter(Boolean).join(' · ')} eingetragen`, { type: 'success', action: undo(() => Nutri.deleteEntries([next.id])) });
  return next;
}
Actions['nutri-usual'] = (el) => {
  const e = Nutri.log.find((x) => x.id === el.dataset.id);
  if (e) logLike(e);
};

Changes['nutri-time'] = (el) => {
  const e = Nutri.log.find((x) => x.id === el.dataset.id);
  if (!e) return;
  const t = String(el.value || '');
  if (!TIME_RE.test(t)) { el.value = e.time; return; }
  if (t === e.time) return;
  Nutri.saveEntries([{ ...e, time: t }]);
  if (App.isIos) {
    // iPhone meldet jede Drehung am Zeitrad: erst nach dem Schließen neu zeichnen
    const txt = el.parentElement && el.parentElement.querySelector('.ntime-text');
    if (txt) txt.textContent = t;
    if (!el.dataset.pendingRender) {
      el.dataset.pendingRender = '1';
      el.addEventListener('blur', () => { delete el.dataset.pendingRender; renderView('nutrition'); }, { once: true });
    }
    return;
  }
  el.blur();
  renderView('nutrition');
};
