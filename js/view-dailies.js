/* Daily-Haken. */

import { WEEKDAYS_SHORT } from './constants.js';
import {
  raw, html, cls, icon, todayIso, isValidIso, fmtDate, relativeDay, clamp, uid, haptic, patch
} from './utils.js';
import { toast, Sheets, confirmDialog, renderView, emptyState } from './ui.js';
import { Actions } from './registry.js';
import { DAILY_SUGGESTIONS, nextDailyDue, upcomingDailyDates, dailyScheduleLabel, Nutri } from './nutrition-store.js';
import { nutriDate } from './view-nutrition.js';

function openDailyEditor(existing, date, onChanged) {
  const fid = `daily-form-${++Sheets.seq}`;
  let schedule = existing ? existing.schedule : 'daily';
  let interval = existing ? existing.interval : 2;
  const weekdays = new Set(existing && existing.weekdays.length ? existing.weekdays : [1, 3, 5]);
  let startDate = existing ? existing.startDate : date;

  const existingNames = new Set(Nutri.dailies.map((d) => d.name.toLowerCase()));
  const suggestions = existing ? [] : DAILY_SUGGESTIONS.filter((s) => !existingNames.has(s.toLowerCase()));
  const draftItem = () => ({ id: existing ? existing.id : 'new', name: 'Haken', schedule, interval, weekdays: Array.from(weekdays).sort((a, b) => a - b), startDate });
  const previewText = () => {
    const dates = upcomingDailyDates(draftItem(), date, 3);
    if (!dates.length) return 'Bitte mindestens einen Wochentag wählen.';
    const labels = dates.map((d) => relativeDay(d) || fmtDate(d, 'day'));
    return html`<b>Nächste Termine:</b> ${labels.join(' · ')}`;
  };

  Sheets.open({
    title: existing ? 'Haken bearbeiten' : 'Neuer Haken',
    subtitle: 'Erscheint an den Tagen, die du festlegst',
    body: html`
      <form class="form" id="${fid}" novalidate>
        <div class="field">
          <label class="field-label" for="${fid}-name">Bezeichnung</label>
          <input class="input" id="${fid}-name" name="name" type="text" maxlength="60" placeholder="z. B. Omega 3, Vitamin D, Creatine"
                 value="${existing ? existing.name : ''}" autocomplete="off" autocapitalize="sentences" enterkeyhint="done"
                 ${existing ? '' : raw('data-autofocus')}>
          ${suggestions.length ? html`
            <div class="chips" role="group" aria-label="Vorschläge">
              ${suggestions.map((s) => html`<button type="button" class="chip" data-daily-suggest="${s}"><span>${s}</span></button>`)}
            </div>` : ''}
        </div>

        <div class="field">
          <span class="field-label">Rhythmus</span>
          <div class="ndaily-sched" role="group" aria-label="Rhythmus wählen">
            <button type="button" class="${cls('ndaily-sched-btn', schedule === 'daily' && 'is-active')}" data-daily-sched="daily" aria-pressed="${schedule === 'daily' ? 'true' : 'false'}">Täglich</button>
            <button type="button" class="${cls('ndaily-sched-btn', schedule === 'interval' && 'is-active')}" data-daily-sched="interval" aria-pressed="${schedule === 'interval' ? 'true' : 'false'}">Alle X Tage</button>
            <button type="button" class="${cls('ndaily-sched-btn', schedule === 'weekdays' && 'is-active')}" data-daily-sched="weekdays" aria-pressed="${schedule === 'weekdays' ? 'true' : 'false'}">Wochentage</button>
          </div>
        </div>

        <div class="field" data-daily-interval ${schedule === 'interval' ? '' : raw('hidden')}>
          <label class="field-label" for="${fid}-interval">Abstand in Tagen</label>
          <div class="stepper">
            <button type="button" class="stepper-btn" data-daily-step="-1" aria-label="Abstand verringern">${icon('minus')}</button>
            <input class="stepper-input" id="${fid}-interval" name="interval" type="number" inputmode="numeric" min="2" max="90" value="${interval}">
            <button type="button" class="stepper-btn" data-daily-step="1" aria-label="Abstand erhöhen">${icon('plus')}</button>
          </div>
          <div class="chips" role="group" aria-label="Häufige Abstände">
            ${[2, 3, 7].map((n) => html`<button type="button" class="${cls('chip', interval === n && 'is-selected')}" data-daily-every="${n}" aria-pressed="${interval === n ? 'true' : 'false'}"><span>Alle ${n} Tage</span></button>`)}
          </div>
        </div>

        <div class="field" data-daily-weekdays ${schedule === 'weekdays' ? '' : raw('hidden')}>
          <span class="field-label">Wochentage</span>
          <div class="ndaily-wd-grid" role="group" aria-label="Wochentage wählen">
            ${WEEKDAYS_SHORT.map((lbl, idx) => {
              const wd = idx + 1;
              const on = weekdays.has(wd);
              return html`<button type="button" class="${cls('ndaily-wd', on && 'is-active')}" data-daily-wd="${wd}" aria-pressed="${on ? 'true' : 'false'}">${lbl}</button>`;
            })}
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="${fid}-start">Ab Datum</label>
          <input class="input" id="${fid}-start" name="startDate" type="date" value="${startDate === '2000-01-01' ? '' : startDate}">
          <p class="field-hint">Ab diesem Tag zählt der Rhythmus. Der Haken erscheint nur an den passenden Tagen.</p>
        </div>

        <div class="ndaily-preview" data-daily-preview>${previewText()}</div>
        <p class="form-error" role="alert" hidden></p>
      </form>`,
    footer: html`
      <div class="ndaily-foot">
        <button type="submit" form="${fid}" class="btn btn--primary btn--lg btn--block">${existing ? 'Speichern' : 'Haken anlegen'}</button>
        ${existing ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-daily-delete>${icon('trash')}Haken löschen</button>` : ''}
      </div>`,
    onMount(el, handle) {
      const form = el.querySelector('form');
      const nameInput = el.querySelector('input[name="name"]');
      const intervalInput = el.querySelector('input[name="interval"]');
      const startInput = el.querySelector('input[name="startDate"]');
      const intervalBox = el.querySelector('[data-daily-interval]');
      const wdBox = el.querySelector('[data-daily-weekdays]');
      const previewEl = el.querySelector('[data-daily-preview]');
      const errEl = el.querySelector('.form-error');

      const syncUi = () => {
        el.querySelectorAll('[data-daily-sched]').forEach((b) => {
          const on = b.dataset.dailySched === schedule;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        if (intervalBox) intervalBox.hidden = schedule !== 'interval';
        if (wdBox) wdBox.hidden = schedule !== 'weekdays';
        if (intervalInput) intervalInput.value = String(interval);
        el.querySelectorAll('[data-daily-every]').forEach((b) => {
          const on = Number(b.dataset.dailyEvery) === interval;
          b.classList.toggle('is-selected', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        el.querySelectorAll('[data-daily-wd]').forEach((b) => {
          const on = weekdays.has(Number(b.dataset.dailyWd));
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        if (previewEl) patch(previewEl, previewText());
      };

      el.addEventListener('input', () => { if (errEl) errEl.hidden = true; });

      el.addEventListener('click', async (e) => {
        const sug = e.target.closest('[data-daily-suggest]');
        if (sug) {
          if (nameInput) nameInput.value = sug.dataset.dailySuggest;
          if (errEl) errEl.hidden = true;
          haptic();
          return;
        }
        const schedBtn = e.target.closest('[data-daily-sched]');
        if (schedBtn) {
          schedule = schedBtn.dataset.dailySched;
          haptic();
          syncUi();
          return;
        }
        const stepBtn = e.target.closest('[data-daily-step]');
        if (stepBtn) {
          interval = clamp(interval + Number(stepBtn.dataset.dailyStep || 0), 2, 90);
          haptic();
          syncUi();
          return;
        }
        const everyBtn = e.target.closest('[data-daily-every]');
        if (everyBtn) {
          interval = clamp(Number(everyBtn.dataset.dailyEvery || 2), 2, 90);
          haptic();
          syncUi();
          return;
        }
        const wdBtn = e.target.closest('[data-daily-wd]');
        if (wdBtn) {
          const wd = Number(wdBtn.dataset.dailyWd);
          if (weekdays.has(wd)) {
            if (weekdays.size === 1) {
              toast('Mindestens einen Wochentag ausgewählt lassen.');
              return;
            }
            weekdays.delete(wd);
          } else {
            weekdays.add(wd);
          }
          haptic();
          syncUi();
          return;
        }
        if (e.target.closest('[data-daily-delete]') && existing) {
          const ok = await confirmDialog({
            title: `${existing.name} löschen?`,
            message: 'Der Haken und seine bisherigen Abhak-Tage werden entfernt.',
            confirmLabel: 'Löschen',
            cancelLabel: 'Abbrechen',
            danger: true,
            iconName: 'trash'
          });
          if (!ok) return;
          Nutri.deleteDaily(existing.id);
          haptic();
          handle.close();
          if (onChanged) onChanged();
          renderView('nutrition');
          toast(`${existing.name} gelöscht`);
        }
      });

      if (intervalInput) {
        intervalInput.addEventListener('input', () => {
          const v = Math.round(Number(intervalInput.value));
          if (v > 90) intervalInput.value = '90';                                        // gleich sichtbar begrenzen, nicht erst beim Speichern
          if (Number.isFinite(v) && v >= 2) {
            interval = Math.min(v, 90);
            if (previewEl) patch(previewEl, previewText());
          }
        });
      }
      if (startInput) {
        startInput.addEventListener('change', () => {
          if (isValidIso(startInput.value)) {
            startDate = startInput.value;
            if (previewEl) patch(previewEl, previewText());
          }
        });
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = String(nameInput ? nameInput.value : '').trim().slice(0, 60);
        if (!name) {
          if (errEl) { errEl.textContent = 'Bitte einen Namen eingeben.'; errEl.hidden = false; }
          if (nameInput) nameInput.focus();
          return;
        }
        const pickedStart = startInput && isValidIso(startInput.value) ? startInput.value : startDate;
        const rawInterval = intervalInput ? Math.round(Number(intervalInput.value)) : interval;
        const cleanInterval = clamp(Number.isFinite(rawInterval) ? rawInterval : interval, 2, 90);
        Nutri.saveDaily({
          id: existing ? existing.id : uid('dl'),
          name,
          schedule,
          interval: cleanInterval,
          weekdays: Array.from(weekdays).sort((a, b) => a - b),
          startDate: pickedStart,
          createdAt: existing ? existing.createdAt : Date.now()
        });
        haptic('success');
        handle.close();
        if (onChanged) onChanged();
        renderView('nutrition');
        toast(existing ? `${name} aktualisiert` : `${name} angelegt`, { type: 'success' });
      });
    }
  });
}

Actions['nutri-dailies'] = () => {
  const date = nutriDate();
  const dayLabel = relativeDay(date) || fmtDate(date, 'day');
  const subtitleFor = () => {
    const stat = Nutri.dailyStatusOn(date);
    if (!Nutri.dailies.length) return 'Eigene Routinen & Supplements verwalten';
    if (!stat.dueCount) return `${dayLabel} · nichts fällig`;
    return `${dayLabel} · ${stat.doneCount} von ${stat.dueCount} erledigt`;
  };

  const renderDailyBody = () => {
    const stat = Nutri.dailyStatusOn(date);
    if (!Nutri.dailies.length) {
      return html`<div>${emptyState({
        iconName: 'check-circle',
        title: 'Noch keine Haken',
        text: 'Lege z. B. Creatine, Omega 3 oder Vitamin D mit deinem eigenen Rhythmus an.'
      })}</div>`;
    }
    return html`
      <div class="ndaily-list">
        ${stat.due.length ? stat.due.map((item) => {
          const done = Nutri.isDailyDone(item.id, date);
          return html`
            <div class="${cls('ndaily-row', done && 'is-done')}" data-key="${item.id}">
              <button type="button" class="ndaily-main" data-daily-toggle="${item.id}" aria-pressed="${done ? 'true' : 'false'}"
                      aria-label="${item.name} für ${dayLabel}: ${done ? 'erledigt' : 'noch offen'}">
                <span class="ndaily-check" aria-hidden="true">${done ? icon('check') : ''}</span>
                <span class="ndaily-text">
                  <span class="ndaily-title">${item.name}</span>
                  <span class="ndaily-sub">${dailyScheduleLabel(item)} · ${done ? 'Erledigt' : 'Offen'}</span>
                </span>
              </button>
              <button type="button" class="icon-btn ndaily-edit" data-daily-edit="${item.id}" aria-label="${item.name} bearbeiten">${icon('pencil')}</button>
            </div>`;
        }) : html`<p class="ndaily-empty-due">Für ${dayLabel.toLowerCase() === 'heute' ? 'heute' : dayLabel} ist kein Haken fällig.</p>`}

        ${stat.locked.length ? html`
          <p class="overline ndaily-sec-label">${date === todayIso() ? 'Heute nicht fällig' : 'An diesem Tag nicht fällig'}</p>
          ${stat.locked.map((item) => {
            const next = nextDailyDue(item, date);
            const nextRel = next ? relativeDay(next) : null;
            const dueHint = date < item.startDate
              ? `Startet am ${fmtDate(item.startDate, 'day')}`
              : (next ? `Wieder: ${nextRel || fmtDate(next, 'day')}` : 'Pausiert');
            return html`
              <div class="ndaily-row is-locked" data-key="${item.id}">
                <button type="button" class="ndaily-main" disabled aria-label="${item.name}: ${dueHint}, an diesem Tag gesperrt">
                  <span class="ndaily-check is-locked" aria-hidden="true">${icon('calendar')}</span>
                  <span class="ndaily-text">
                    <span class="ndaily-title">${item.name}</span>
                    <span class="ndaily-sub">${dailyScheduleLabel(item)} · ${dueHint}</span>
                  </span>
                </button>
                <button type="button" class="icon-btn ndaily-edit" data-daily-edit="${item.id}" aria-label="${item.name} bearbeiten">${icon('pencil')}</button>
              </div>`;
          })}` : ''}
      </div>`;
  };

  Sheets.open({
    title: 'Dailys',
    subtitle: subtitleFor(),
    body: renderDailyBody(),
    footer: html`<button type="button" class="btn btn--primary btn--lg btn--block" data-daily-add>${icon('plus')}Neuen Haken anlegen</button>`,
    onMount(el) {
      const refresh = () => {
        const b = el.querySelector('.panel-body');
        if (b) patch(b, renderDailyBody());
        const sub = el.querySelector('.panel-sub');
        if (sub) sub.textContent = subtitleFor();
      };
      el.addEventListener('click', (e) => {
        const toggleBtn = e.target.closest('[data-daily-toggle]');
        if (toggleBtn && !toggleBtn.disabled) {
          Nutri.toggleDaily(toggleBtn.dataset.dailyToggle, date);
          haptic();
          renderView('nutrition');
          refresh();
          return;
        }
        if (e.target.closest('[data-daily-add]')) {
          openDailyEditor(null, date, refresh);
          return;
        }
        const editBtn = e.target.closest('[data-daily-edit]');
        if (editBtn) {
          const item = Nutri.dailyItem(editBtn.dataset.dailyEdit);
          if (item) openDailyEditor(item, date, refresh);
        }
      });
    }
  });
};
