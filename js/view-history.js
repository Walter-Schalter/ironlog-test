/* Fortschritt › Einheiten: Monatskalender und alle Einträge dieses Monats. Ein Dialog je Tag zeigt, ändert und ergänzt alles. */

import { MONTHS, SKIP_META, WEEKDAYS_SHORT } from './constants.js';
import {
  raw, html, cls, icon, pad2, parseIso, todayIso, weekdayOf, fmtDate, relativeDay, fmtNum, plural, haptic
} from './utils.js';
import { realSets, isWorkingSet, isWorkoutSession, fmtDurationShort, shortSplitName } from './workout-math.js';
import {
  splitForDate, plannedSplitOn, exerciseName, machineName, unitOf, usesPin, sessionSummary, buildDraftForSplit, draftFromSession, startedDraftFor,
  openDay, removeSession, quickLogSplit, calendarMonth, dayStatus
} from './training-logic.js';
import { S, Idx, Persist } from './state.js';
import { toast, Sheets, renderView, switchTab, actionSheet } from './ui.js';
import { Actions } from './registry.js';
import { calendarGrid, calendarKey, guardUnsaved, deleteSessionWithUndo } from './view-training.js';
import { setsText } from './stats-parts.js';
import { bandMarkup } from './glut.js';
import { weightOn, sessionEnergy } from './body-logic.js';
import { Nutri } from './nutrition-store.js';

/** „≈ 310 kcal“ Trainingsverbrauch (netto) einer Einheit, mit dem an diesem Tag gültigen Körpergewicht. */
function sessionKcalText(sess) {
  const e = sessionEnergy(sess, weightOn(Nutri.weights, sess.date));
  return e.kcal ? `≈ ${fmtNum(Math.max(10, Math.round(e.kcal / 10) * 10), 0)} kcal` : '';      // auf Zehner: genauer ist die Schätzung nicht
}
const isTicked = (sess) => /\(abgehakt\)/i.test(sess.splitName);
function sessionTitle(sess) {
  if (isWorkoutSession(sess) || isTicked(sess)) return shortSplitName(sess.splitName);
  return sess.skipKind ? shortSplitName(sess.splitName) : 'Pausentag';
}
function skipFacts(sess) {
  const st = dayStatus(sess.date);
  return SKIP_META[sess.skipKind].label + (st.kind === 'madeup' ? `, am ${fmtDate(st.by, 'short')} gemacht` : '');
}
function sessionFacts(sess, { long = false } = {}) {
  if (!isWorkoutSession(sess)) return sess.skipKind ? skipFacts(sess) : isTicked(sess) ? 'Ohne Sätze abgehakt' : 'Abgehakt';
  const sum = sessionSummary(sess);
  const warm = sess.entries.reduce((n, e) => n + realSets(e).filter((s) => s.type === 'warmup').length, 0);
  return [
    long && plural(sum.exercises, 'Übung', 'Übungen'),
    sum.sets ? plural(sum.sets, 'Satz', 'Sätze') : warm ? plural(warm, 'Aufwärmsatz', 'Aufwärmsätze') : 'ohne Werte abgehakt',
    sess.duration ? fmtDurationShort(sess.duration) : '',
    sum.volumeKg ? `${fmtNum(sum.volumeKg, 0)}\u00a0kg${long ? ` bewegt${usesPin(sess) ? ' (ohne Pin-Geräte)' : ''}` : ''}` : '',
    long && sessionKcalText(sess)
  ].filter(Boolean).join(' · ');
}

/* ---------- Seite ------------------------------------------------------------------------------- */
const monthOf = () => ({ y: S.ui.calYear, m: S.ui.calMonth });
const isNowMonth = () => { const n = new Date(); return S.ui.calYear === n.getFullYear() && S.ui.calMonth === n.getMonth(); };

export const SessionsPage = {
  header() { return { title: 'Einheiten' }; },
  markup() {
    const { y, m } = monthOf();
    const cal = calendarMonth(y, m);
    const key = `${y}-${pad2(m + 1)}`;
    const list = S.sessions.filter((s) => s.date.startsWith(key));
    const facts = [cal.rate === null ? plural(cal.workouts, 'Training', 'Trainings') : '', cal.skipped ? `${cal.skipped} geskippt` : '', cal.sick ? `${cal.sick} krank` : ''].filter(Boolean).map((x) => x.replace(" ", "\u00a0")).join(' · ');
    return html`
      <section class="box fcal" aria-label="Kalender">
        <div class="fnav">
          <button type="button" class="icon-btn" data-act="cal-shift" data-dir="-1" aria-label="Ein Monat zurück">${icon('chevron-left')}</button>
          <button type="button" class="week-choose" data-act="cal-pick" aria-label="${MONTHS[m]} ${y}. Monat wählen"><span>${MONTHS[m]} ${y}${icon('chevron-down')}</span>${facts ? html`<small>${facts}</small>` : ''}</button>
          <button type="button" class="icon-btn" data-act="cal-shift" data-dir="1" aria-label="Ein Monat weiter" ${isNowMonth() ? raw('disabled') : ''}>${icon('chevron-right')}</button>
        </div>
        ${calendarGrid(y, m, { act: 'cal-day' })}
        ${calendarKey(cal)}
        ${cal.rate === null ? '' : html`
          <dl class="figs month-sum">
            <div><dt>Erledigt</dt><dd>${cal.workouts}</dd></div>
            <div><dt>Offen</dt><dd class="${cls(cal.open && 'is-warn')}">${cal.open}</dd></div>
            <div><dt>Quote</dt><dd>${cal.rate}<small> %</small></dd></div>
          </dl>
          ${cal.missed.length ? html`<p class="hint month-hint">${cal.missed.length === 1 ? 'Offen ist' : 'Offen sind'} auch ${cal.missed.map((x) => `${x.name} vom ${fmtDate(x.date, 'dayMonth')}`).join(', ')}, da hast du etwas anderes trainiert.</p>` : ''}
          ${cal.sick ? html`<p class="hint month-hint">Krank und Pausen zählen nicht gegen die Quote.</p>` : ''}`}
      </section>
      ${list.length ? html`
        <section class="box flist srecs" aria-label="Einträge im ${MONTHS[m]}">
          ${list.map((s) => html`
            <button type="button" class="${cls('row srec', s.skipKind && `is-${s.skipKind}`)}" data-act="cal-day" data-date="${s.date}" data-key="r-${s.id}" aria-label="${fmtDate(s.date, 'full')}: ${sessionTitle(s)}, ${sessionFacts(s)}">
              <span class="tile srec-day"><b>${parseIso(s.date).getDate()}</b>${WEEKDAYS_SHORT[weekdayOf(s.date) - 1]}</span>
              <span class="row-text"><span class="row-title">${sessionTitle(s)}${s.demo ? html` <span class="badge">Demo</span>` : ''}</span><span class="row-sub">${sessionFacts(s)}</span></span>
              <span class="row-end">${icon('chevron-right')}</span>
            </button>`)}
        </section>` : html`<p class="hint">In diesem Monat ist nichts eingetragen. Tippe auf einen Tag, um etwas nachzutragen.</p>`}`;
  }
};

function goToMonth(y, m) {
  const n = new Date();
  if (y > n.getFullYear() || (y === n.getFullYear() && m > n.getMonth())) return;
  S.ui.calYear = y;
  S.ui.calMonth = m;
  haptic();
  renderView('stats');
}
Actions['cal-shift'] = (el) => {
  const d = new Date(S.ui.calYear, S.ui.calMonth + Number(el.dataset.dir), 1);
  goToMonth(d.getFullYear(), d.getMonth());
};
Actions['cal-pick'] = async () => {
  const counts = new Map();
  const n = new Date();
  counts.set(`${n.getFullYear()}-${pad2(n.getMonth() + 1)}`, 0);
  const seen = new Set();                                       // zwei Einheiten an einem Tag zählen wie im Kalender als ein Tag
  for (const s of S.sessions) {
    const k = s.date.slice(0, 7);
    const isNew = isWorkoutSession(s) && !seen.has(s.date);
    if (isNew) seen.add(s.date);
    counts.set(k, (counts.get(k) || 0) + (isNew ? 1 : 0));
  }
  const cur = `${S.ui.calYear}-${pad2(S.ui.calMonth + 1)}`;
  const pick = await actionSheet({
    title: 'Monat wählen',
    actions: [...counts].sort((a, b) => b[0].localeCompare(a[0])).map(([k, c]) => ({ value: k, label: `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`, hint: plural(c, 'Training', 'Trainings'), icon: 'calendar', selected: k === cur }))
  });
  if (pick) goToMonth(Number(pick.slice(0, 4)), Number(pick.slice(5)) - 1);
};

/* ---------- Ein Tag ------------------------------------------------------------------------------- */
function sessionMarkup(sess) {
  const workout = isWorkoutSession(sess);
  const recap = workout && sessionSummary(sess).sets > 0;
  return html`
    <section class="day-rec" data-key="d-${sess.id}">
      <h3>${sessionTitle(sess)}</h3>
      <p class="day-rec-sub">${sessionFacts(sess, { long: true })}</p>
      ${recap ? bandMarkup(sess.entries.map((e) => { const n = realSets(e).filter(isWorkingSet).length; return { total: n, done: n }; }), { className: 'fband' }) : ''}
      ${sess.entries.length ? html`<div class="day-rec-list">${sess.entries.map((e) => {
        const real = realSets(e);
        return html`<p><b>${exerciseName(e.exerciseId, e)}</b><small>${machineName(e.machineId, e)}</small>${real.length ? setsText(real, unitOf(e.machineId, e)) : html`<span class="sets">ohne Werte abgehakt</span>`}</p>`;
      })}</div>` : ''}
      <div class="btn-row">
        <button type="button" class="btn btn--soft" data-day-open="${sess.id}">${icon('pencil')}${workout ? 'Bearbeiten' : 'Öffnen'}</button>
        ${recap ? html`<button type="button" class="btn btn--soft" data-act="log-recap" data-id="${sess.id}">${icon('share')}Teilen</button>` : ''}
        <button type="button" class="btn btn--soft btn--icon is-danger" data-day-delete="${sess.id}" aria-label="Eintrag löschen">${icon('trash')}</button>
      </div>
    </section>`;
}

export function openDaySheet(date) {
  const logs = Idx.sessionsOn(date);
  const future = date > todayIso();
  const trainSplits = S.splits.filter((sp) => !sp.isRest && sp.items.length > 0);
  const planned = plannedSplitOn(date);
  const splits = trainSplits.slice().sort((a, b) => (b === planned) - (a === planned));
  Sheets.open({
    title: fmtDate(date, 'full', true),
    subtitle: relativeDay(date) || (date.slice(0, 4) === todayIso().slice(0, 4) ? '' : date.slice(0, 4)),
    className: logs.some((l) => l.entries.length) ? 'layer--tall' : '',
    body: html`
      ${logs.map(sessionMarkup)}
      ${!logs.length && !future ? html`
        <p class="form-intro">Nichts eingetragen. Trainiert? Dann übernimm die letzten Werte mit einem Tipp und ändere, was anders war.</p>
        <div class="quick">
          ${splits.map((sp) => html`
            <button type="button" class="pick-item" data-day-quick="${sp.id}">
              <span class="pick-main">${shortSplitName(sp.name)}${sp === planned ? html`<small>An diesem Tag geplant</small>` : ''}</span><span class="pick-end">${icon('plus')}</span>
            </button>`)}
        </div>` : ''}
      ${!logs.length && future ? html`<p class="form-intro">Dieser Tag kommt erst noch.${planned ? ` Geplant ist ${shortSplitName(planned.name)}.` : ''}</p>` : ''}`,
    footer: html`<button type="button" class="btn btn--soft btn--lg btn--block" data-day-train>${future ? (planned ? 'Geplanten Tag ansehen' : 'Tag öffnen') : logs.length ? html`${icon('plus')}Weitere Einheit eintragen` : 'Selbst eintragen'}</button>`,
    onMount(el, h) {
      el.addEventListener('click', async (e) => {
        const at = (k) => { const b = e.target.closest(`[data-day-${k}]`); return b ? b.getAttribute(`data-day-${k}`) : null; };
        const open = at('open');
        const del = at('delete');
        const quick = at('quick');
        if (open) {
          if (!(await guardUnsaved())) return;
          const sess = S.sessions.find((s) => s.id === open);
          h.close();
          if (!sess) return;
          S.draft = draftFromSession(sess);
          Persist.draftNow();
          switchTab('workout');
        } else if (del) {
          h.close();
          deleteSessionWithUndo(del);
        } else if (quick) {
          const { record, skipped, withoutValues } = quickLogSplit(date, quick);
          if (!record) { toast('Dieser Trainingstag enthält keine Übungen.', { type: 'warn' }); return; }
          h.close();
          afterQuickLog(record, withoutValues
            ? `${shortSplitName(record.splitName)} ohne Werte abgehakt, es gibt noch keine Vorwerte`
            : `${shortSplitName(record.splitName)} eingetragen${skipped ? `, ${plural(skipped, 'Übung', 'Übungen')} ohne Vorwerte ausgelassen` : ''}`);
        } else if (at('train') !== null) {
          if (!(await guardUnsaved())) return;
          h.close();
          if (Idx.sessionsOn(date).length) {
            const split = splitForDate(date);
            const splitId = split ? split.id : '';
            S.draft = startedDraftFor(date, splitId) || buildDraftForSplit(splitId, date);   // angefangenen Entwurf nicht überschreiben
          } else openDay(date);
          Persist.draftNow();
          switchTab('workout');
        }
      });
    }
  });
}
Actions['cal-day'] = (el) => openDaySheet(el.dataset.date);

/** Nach dem Nachtragen im Kalender: Ansicht auffrischen und Rückgängig anbieten. */
function afterQuickLog(record, message) {
  if (S.draft && !S.draft.editingSessionId && !S.draft.touched && S.draft.date === record.date) { openDay(record.date); Persist.draftNow(); }
  haptic('success');
  renderView();
  toast(message, {
    type: 'success',
    action: {
      label: 'Rückgängig',
      run: () => {
        removeSession(record.id);
        if (S.draft && S.draft.editingSessionId === record.id) { openDay(record.date); Persist.draftNow(); }
        renderView();
      }
    }
  });
}
