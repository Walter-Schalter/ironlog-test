/* Ernährung: der Tag (Stand, Woche, Dailys, Mahlzeiten, Schnellleiste) und die Unterseiten Verlauf und Ziele. */

import { WEEKDAYS_SHORT } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, isValidIso, isoTs, parseIso, addDays, weekdayOf, fmtDate, relativeDay,
  plural, uid, clone, haptic, patch
} from './utils.js';
import { S } from './state.js';
import { toast, Sheets, actionSheet, formSheet, switchTab, renderView, emptyState, enterSub, leaveSub } from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { App } from './view-data.js';
import {
  TIME_RE, nowHHMM, fmtN, entryValues, sumEntries, mealsOf, usualFoods, amountText, entryAsNow
} from './nutrition-logic.js';
import { weightOn } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { kcalGauge, proteinRow, macroMeter, barMarkup, valueTable } from './nutri-parts.js';
import { nutriOverviewMarkup } from './view-nutrition-overview.js';
import { nutriGoalsMarkup } from './view-nutri-goals.js';

export const nutriDate = () => (S.ui.nutri.date && isValidIso(S.ui.nutri.date) ? S.ui.nutri.date : todayIso());
const PAGES = { overview: 'Verlauf', goals: 'Ziele' };

Views.nutrition = {
  header() {
    const u = S.ui.nutri;
    if (PAGES[u.tab]) {
      return {
        title: PAGES[u.tab],
        titleMarkup: html`<button type="button" class="bar-back" data-act="nutri-page" data-v="track" aria-label="Zurück zum Tag">${icon('chevron-left')}<span>${PAGES[u.tab]}</span></button>`
      };
    }
    const date = nutriDate();
    const today = todayIso();
    const day = relativeDay(date) || fmtDate(date, 'weekday');
    const goal = Nutri.loaded ? Nutri.goalFor(date) : null;
    const streak = Nutri.loaded ? Nutri.mealStreak(today) : { count: 0 };
    return {
      title: day,
      titleMarkup: html`<span class="bar-weekday" style="--len:${day.length}">${day}</span>`,
      subMarkup: html`<button type="button" class="bar-date" data-act="nutri-calendar" aria-label="${fmtDate(date, 'full')}. Kalender öffnen">${icon('calendar')}<span class="bar-day"><span>${fmtDate(date, 'dayMonth')}</span>${goal && goal.trainDay ? html`<em>· Trainingstag</em>` : ''}</span></button>`,
      actions: html`
        ${date !== today ? html`<button type="button" class="pill-btn" data-act="nutri-today">Heute</button>`
          : html`<button type="button" class="${cls('streak', streak.activeToday && 'is-today')}" data-act="nutri-streak" aria-label="Mahlzeiten-Serie: ${plural(streak.count, 'Tag', 'Tage')} in Folge">${icon('flame')}<b>${streak.count}</b></button>`}
        <button type="button" class="icon-btn" data-act="nutri-page" data-v="overview" aria-label="Verlauf und Durchschnitte">${icon('chart')}</button>
        <button type="button" class="icon-btn" data-act="nutri-more" aria-label="Mehr: Ziele, Dailys, Import, Vortag">${icon('more')}</button>`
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

/** Sieben Tage bis heute, zurückgewischt die sieben davor: Beim Essen zählt nur, was schon war. */
function weekStrip(date) {
  const today = todayIso();
  const back = Math.floor((isoTs(today) - isoTs(date)) / 86400000 + 0.5);
  const first = addDays(today, -6 - 7 * Math.floor(back / 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const sums = days.map(kcalOn);
  const peak = Math.max(1, ...sums);
  return html`
    <div class="week week--food" role="group" aria-label="${fmtDate(first, 'day')} bis ${fmtDate(days[6], 'day')}. Wischen zeigt andere Tage" data-swipe="nutri-week">
      ${days.map((iso, i) => {
        const goal = (Nutri.goalFor(iso) || {}).kcal || null;
        return html`
          <button type="button" class="${cls('wday', iso === date && 'is-selected', iso === today && 'is-today')}" data-act="nutri-pick" data-date="${iso}"
                  aria-pressed="${iso === date ? 'true' : 'false'}" aria-label="${fmtDate(iso, 'full')}${iso === today ? ', heute' : ''}, ${sums[i] ? `${fmtN('kcal', sums[i])} kcal` : 'nichts eingetragen'}">
            <span class="wday-wd">${WEEKDAYS_SHORT[weekdayOf(iso) - 1]}</span>
            <span class="wday-num">${parseIso(iso).getDate()}</span>
            ${barMarkup(sums[i], goal || peak)}
          </button>`;
      })}
    </div>`;
}

/** again: dieselbe Uhrzeit wie in der Zeile darüber, sie steht dann nur einmal da (Antippen geht trotzdem). */
function entryRow(e, again = false) {
  const v = entryValues(e);
  return html`
    <div class="nrow" data-key="${e.id}">
      <span class="${cls('ntime', again && 'is-again')}">
        <span class="ntime-text" aria-hidden="true">${e.time}</span>
        <input type="time" class="ntime-input" value="${e.time}" data-change="nutri-time" data-act="open-picker" data-id="${e.id}"
               aria-label="Uhrzeit von ${e.name}: ${e.time}. Tippen zum Ändern">
      </span>
      <button type="button" class="nrow-main" data-act="nutri-entry" data-id="${e.id}">
        <span class="nrow-text">
          <span class="nrow-title">${e.name}${e.kind === 'recipe' ? html` <span class="badge">Netto</span>` : ''}</span>
          <span class="nrow-sub">${amountText(e)}</span>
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

    <button type="button" class="stand" data-act="nutri-day-info" data-date="${date}" aria-label="Tagesstand, tippen für alle Werte">
      ${kcalGauge(tot.kcal, goal.kcal)}
      ${proteinRow(tot.protein, goal.protein)}
      <span class="stand-mac">${macroMeter('carbs', tot.carbs, goal.carbs)}${macroMeter('fat', tot.fat, goal.fat)}${macroMeter('fiber', tot.fiber, goal.fiber)}</span>
    </button>
    ${Nutri.hasGoals() ? '' : html`<button type="button" class="btn btn--tonal btn--block" data-act="nutri-page" data-v="goals">${icon('target')}Tagesziele festlegen</button>`}

    ${due.length ? html`
      <div class="dailies" role="group" aria-label="Dailys">
        ${due.map((d) => {
          const done = Nutri.isDailyDone(d.id, date);
          return html`<button type="button" class="${cls('daily', done && 'is-done')}" data-act="nutri-daily" data-id="${d.id}" data-key="${d.id}" aria-pressed="${done ? 'true' : 'false'}"><i>${done ? icon('check') : ''}</i><span>${d.name}</span></button>`;
        })}
        <button type="button" class="daily daily--edit" data-act="nutri-dailies" aria-label="Dailys verwalten">${icon('pencil')}</button>
      </div>` : ''}

    ${usual.length ? html`
      <section class="often" data-key="often">
        <p class="often-cap" id="often-cap">Isst du sonst um diese Zeit</p>
        <div class="usual" role="group" aria-labelledby="often-cap">
          ${usual.map((e) => html`<button type="button" class="usual-btn" data-act="nutri-usual" data-id="${e.id}" data-key="u-${e.id}" aria-label="${e.name}, ${amountText(e)} eintragen">
            <span><b>${e.name}</b><small>${fmtN('kcal', entryValues(e).kcal)} kcal · ${amountText(e)}</small></span>${icon('plus')}</button>`)}
        </div>
      </section>` : ''}

    ${meals.map((m) => html`
      <section class="meal" data-key="m-${m.id}">
        <button type="button" class="meal-head" data-act="nutri-meal" data-id="${m.id}" aria-label="${m.label}: ${fmtN('kcal', m.totals.kcal)} kcal. Aktionen für die ganze Mahlzeit">
          <b>${m.label}</b><span>${fmtN('kcal', m.totals.kcal)} kcal · ${fmtN('protein', m.totals.protein)} g Eiweiß</span>${icon('more')}
        </button>
        <div class="nlist">${m.entries.map((e, i) => entryRow(e, i > 0 && m.entries[i - 1].time === e.time))}</div>
      </section>`)}

    ${entries.length ? '' : html`
      <div class="day-empty">
        <p class="empty-title">${date === today ? 'Heute noch nichts eingetragen' : 'An diesem Tag ist nichts eingetragen'}</p>
        <p class="empty-text">${before ? 'Such ein Lebensmittel, scanne eine Packung oder hol dir Einträge vom Vortag.' : 'Such ein Lebensmittel, scanne eine Packung oder trag nur die Werte ein.'}</p>
        ${before ? html`<button type="button" class="btn" data-act="nutri-copy">${icon('copy')}Vom Vortag übernehmen</button>` : ''}
      </div>`}

    <div class="foot">
      <div class="foot-row foot-row--food">
        <button type="button" class="btn btn--lg" data-act="nutri-quick" aria-label="Schnell: nur Nährwerte eingeben">${icon('bolt')}</button>
        <button type="button" class="btn btn--primary btn--lg" data-act="nutri-add">${icon('plus')}Eintragen</button>
        <button type="button" class="btn btn--lg" data-act="nutri-scan" aria-label="Barcode scannen">${icon('scan')}</button>
      </div>
    </div>`;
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
  const next = addDays(nutriDate(), 7 * dir);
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
    subtitle: `${fmtDate(date, 'dayMonth')} · ${plural(entries.length, 'Eintrag', 'Einträge')}${goal && goal.trainDay ? ' · Trainingstag-Ziel' : ''}`,
    className: 'layer--day',
    body: html`
      ${valueTable(sumEntries(entries), goal, { kg: weightOn(Nutri.weights, date) })}
      ${full ? html`
        <ul class="day-list">${entries.map((e) => html`<li><span>${e.time}</span><span>${e.name}<small>${amountText(e)}</small></span><b>${fmtN('kcal', entryValues(e).kcal)} kcal</b></li>`)}</ul>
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
      { value: 'goals', label: 'Tagesziele', icon: 'target' },
      { value: 'dailies', label: 'Dailys', icon: 'check-circle', hint: 'Creatine, Vitamine und andere tägliche Haken' },
      { value: 'paste', label: 'Nährwerte aus Text', icon: 'clipboard', hint: 'Zum Beispiel aus einem Chat oder Rezept einfügen' },
      { value: 'copy', label: 'Vom Vortag übernehmen', icon: 'copy', disabled: !before, hint: before ? plural(before, 'Eintrag', 'Einträge') : 'Am Vortag ist nichts eingetragen' }
    ]
  });
  if (pick === 'goals') openNutriPage('goals');
  else if (pick === 'dailies') Actions['nutri-dailies']();
  else if (pick === 'paste') Actions['nutri-paste']();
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
      { value: 'again', label: date === today ? 'Nochmal eintragen' : 'Heute nochmal eintragen', icon: 'copy', hint: 'Mit der Uhrzeit von jetzt' },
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
  toast(`${next.name} · ${amountText(next)} eingetragen`, { type: 'success', action: undo(() => Nutri.deleteEntries([next.id])) });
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
