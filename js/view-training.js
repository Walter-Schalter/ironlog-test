/* Ansicht Training. */

import { DAY_MS, MAX_TIMER_SEC, WEEKDAYS_SHORT, SET_TYPE_NAMES, SKIP_KINDS, SKIP_META } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, parseIso, isValidIso, addDays, mondayOf, isoWeek, fmtDate, isLongAgo, relativeDay,
  fmtWeekRange, fmtNum, numToInput, parseNum, clamp, plural, uid, debounce, prefersReducedMotion, haptic,
  patch
} from './utils.js';
import { bandMarkup } from './glut.js';
import { Storage } from './storage.js';
import {
  isWorkoutSession, unitLabel, readBwFields, calcBodyweightTotal, fmtTimer, fmtSinceSet, lastSetDoneAt, sinceSetEntry, fmtDurationShort, fmtDurationPill, fmtDurationText,
  shortSplitName, detectSetPR, sessionPRs, calcE1RM
} from './workout-math.js';
import {
  splitById, splitForDate, splitChipLabels, exerciseName, machineName, unitOf, usesPin, fmtLoad, entryBwState,
  effectiveDraftSet, fmtSetShort, sessionSummary, lastPerformance, recentPerformances, dayStatus, calendarMonth, draftKey, newDraftSet, buildSetRows,
  newDraftEntry, buildDraftForSplit, draftFromSession, startedDraftFor, openDay, openFreeDay, forgottenDraft, touchDraftOf, draftElapsedSec,
  syncTimerInterval, syncSinceSet, keepSinceSet, reconcileTimerAfterUncheck, touchDraft, hasUnsavedEdits, ghostSet, ghostPartials, completeSet, uncompleteSet,
  cleanDraftSet, draftSetCounts, pendingRows, upsertSession, removeSession, finishDraft
} from './training-logic.js';
import { S, Idx, setHasInput, entryHasInput, inferCategory, Persist } from './state.js';
import { updateMachine } from './plan-logic.js';
import { toast, confirmDialog, actionSheet, formSheet, renderView, roundBtn, changedInOtherWindow, emptyState, Sheets } from './ui.js';
import { Actions, Changes, Inputs, Views } from './registry.js';
import {
  choiceDialog, pickExercise, openEditExercise, openCreateMachine, openEditMachine
} from './dialogs.js';
import { App } from './view-data.js';
import { Nutri } from './nutrition-store.js';
import { openCheckinSheet } from './view-body-sheets.js';
import { requestPersistence } from './app.js';
import { savedWorkSets } from './view-recap.js';

/* ==========================================================================
   07 · TRAINING
   Wochenleiste · Trainingstag-Auswahl · Übungskarten · Satz-Zeilen
   ========================================================================== */

const isRestView = (d) => {
  const split = splitById(d.splitId);
  return Boolean((d.isRest || (split && split.isRest)) && d.entries.length === 0 && !d.free);
};

/** Als Skip oder Krank eingetragener Tag, der gerade offen ist, sonst null. */
const dayMark = (d) => (S.sessions.find((x) => x.id === d.editingSessionId) || {}).skipKind || null;

/** Gespeicherter Trainingstag, der ohne Sätze abgehakt wurde (kein Pausentag). */
const tickedOff = (d) => Boolean(d.editingSessionId && d.splitName && !/pause|rest/i.test(d.splitName));

/**
 * Laut Plan liegt hier ein Trainingstag, der noch keine Übungen hat, sonst null. In seiner ersten Woche zählt er noch nicht
 * als geplant, der Entwurf ist dann eine Pause.
 */
function emptyPlanned(d) {
  if (d.editingSessionId || !isRestView(d)) return null;
  const { split } = dayStatus(d.date);
  const now = split && splitById(split.id);
  return now && !now.isRest && !now.items.length ? now : null;
}

/** Kurzer Tagesname: „Push“ statt „Montag – Push“. */
const splitTitle = (d) => {
  const split = splitById(d.splitId);
  if (!d.editingSessionId && (d.entries.length || d.free) && (d.isRest || (split && split.isRest))) return 'Freies Training';
  return shortSplitName(d.editingSessionId ? d.splitName : (split ? split.name : d.splitName));
};

/**
 * Welche Übung ist aufgeklappt? Es ist immer höchstens eine. d.openId: undefined = automatisch (die erste mit offenem
 * Arbeitssatz; beim Ansehen einer gespeicherten Einheit keine), '' = bewusst keine, sonst die Kennung der Übung.
 */
const longestWord = (t) => Math.max(...String(t).split(/[\s/-]+/).map((w) => w.length));
const isWork = (s) => s.type !== 'warmup';
/** Sätze einer früheren Einheit in einer Zeile; umbrochen wird nur zwischen den Sätzen. */
const setList = (sets) => sets.map((s, i) => html`${i ? '  ' : ''}<span class="one">${fmtSetShort(s)}${i < sets.length - 1 ? '  ·' : ''}</span>`);
const entryDone = (e) => { const w = e.sets.filter(isWork); return w.length > 0 && w.every((s) => s.completed); };
/** Noch etwas zu tun? Ohne Sätze oder nur mit abgehaktem Aufwärmsatz nicht. */
const entryOpen = (e) => !entryDone(e) && e.sets.some((s) => !s.completed);
function openIndex(d) {
  if (typeof d.openId === 'string') return d.entries.findIndex((e) => e.entryId === d.openId);
  if (d.editingSessionId) return -1;
  return d.entries.findIndex(entryOpen);
}
function openEntry(entry) { S.draft.openId = entry ? entry.entryId : ''; }

Views.workout = {
  header() {
    const d = S.draft;
    if (!d) return {};
    const rest = isRestView(d);
    const empty = emptyPlanned(d);
    // Skip, Krank und ohne Sätze Abgehaktes gehören zu ihrem Trainingstag
    const name = empty ? shortSplitName(empty.name) : rest && !dayMark(d) && !tickedOff(d) ? 'Pausentag' : splitTitle(d);
    const today = todayIso();
    const away = d.date !== today;
    const state = d.editDirty ? 'geändert' : d.editingSessionId && !rest && !away ? 'gespeichert' : '';
    const dateText = away || state ? fmtDate(d.date, 'day') : html`<span class="bar-long">${fmtDate(d.date, 'full')}</span><span class="bar-short">${fmtDate(d.date, 'day')}</span>`;
    return {
      title: 'Training',
      lead: roundBtn('calendar', `${fmtDate(d.date, 'full')}. Kalender öffnen`, 'open-calendar'),
      titleMarkup: html`<button type="button" class="bar-pick" data-act="choose-split" aria-label="Trainingstag: ${name}. Tippen zum Wechseln"><span>${name}</span>${icon('chevron-down')}</button>`,
      subMarkup: away
        ? html`<button type="button" class="bar-date" data-act="go-today" aria-label="${fmtDate(d.date, 'full')}. Zurück zu heute"><span class="bar-day">${state ? html`<em class="is-warn">${state}</em>` : dateText}</span><b>Heute</b></button>`
        : html`<span class="bar-date"><span class="bar-day">${state ? html`<span class="bar-long">${dateText} · </span><em class="${cls(d.editDirty && 'is-warn')}">${state}</em>` : dateText}</span></span>`,
      actions: rest ? '' : clockMarkup(d),
      extra: rest ? '' : sessionBand(d)
    };
  },

  render() {
    if (!S.draft) return;
    patch($('#view-workout'), workoutMarkup());
    syncSinceSet();
  }
};

const renderWorkoutSoon = debounce(() => { if (S.ui.tab === 'workout') renderView('workout'); }, 140);

/* ---------- Kopf: Zeit und Lichtband ------------------------------------------------ */
/** Uhr fürs ganze Training: startet mit dem ersten Haken oder auf Tipp. Der Punkt pulsiert, solange sie läuft. */
function clockMarkup(d) {
  syncTimerInterval();
  if (d.editingSessionId) {
    const dur = Number(d.duration) || 0;
    return html`<button type="button" class="clock is-saved" data-act="timer-menu" aria-label="${dur > 0 ? `Trainingszeit ${fmtDurationText(dur)}. Tippen zum Ändern` : 'Trainingszeit nachtragen'}"><b>${dur > 0 ? fmtDurationPill(dur) : 'Zeit +'}</b></button>`;
  }
  const sec = draftElapsedSec(d);
  const running = Boolean(d.timerStartedAt);
  const paused = !running && sec > 0;
  return html`
    <button type="button" class="${cls('clock', running && 'is-running', paused && 'is-paused', !running && !paused && 'is-idle')}" data-act="timer-menu" aria-label="Trainingszeit ${fmtTimer(sec)}${paused ? ', angehalten' : ''}. Tippen zum ${running || paused ? 'Steuern' : 'Starten'}">
      <i class="clock-dot" aria-hidden="true"></i><b data-workout-timer>${fmtTimer(sec)}</b>
    </button>`;
}

/** Satz-Timer unter der Satznummer: läuft nur beim nächsten offenen Satz, bleibt nach dem Abhaken stehen. */
function sinceSetLabel(entry, s) {
  const d = S.draft;
  if (!d || d.editingSessionId || !s) return '';
  if (s.completed) {
    const text = s.at ? fmtSinceSet(lastSetDoneAt(d.entries, s.at), s.at) : '';
    return text ? html`<small class="set-since">${text}</small>` : '';
  }
  if (entry.sets.find((x) => !x.completed) !== s || sinceSetEntry(d.entries, d.sinceEntryId) !== entry) return '';
  const last = lastSetDoneAt(d.entries);
  const text = fmtSinceSet(last);
  return text ? html`<small class="set-since" data-since-set="${last}">${text}</small>` : '';
}

/** Balken unter dem Kopf: wie viele Arbeitssätze sind geschafft? */
function sessionBand(d) {
  const { checked, total } = draftSetCounts(d);
  if (!total) return '';
  return html`<div class="sess-dial" role="img" aria-label="${checked} von ${total} Sätzen erledigt">${bandMarkup(checked / total, { className: 'band--6' })}</div>`;
}

/* ---------- Markup ------------------------------------------------------------ */
const DAY_STATE = {
  workout: { icon: 'check', text: 'trainiert' }, madeup: { icon: 'check', text: 'an einem anderen Tag gemacht' },
  skip: { icon: 'skip', text: 'geskippt' }, sick: { icon: 'sick', text: 'krank' }, open: { icon: '', text: 'offen' }, planned: { icon: '', text: '' }, rest: { icon: '', text: 'Pause' }
};

function weekMarkup(date) {
  const monday = mondayOf(date);
  const today = todayIso();
  const labels = splitChipLabels();
  const partOf = (x) => { const c = draftSetCounts(x); return c.total ? c.checked / c.total : 0; };
  return html`
    <div class="week" role="group" aria-label="Woche ${isoWeek(date)}, ${fmtWeekRange(monday)}. Wischen wechselt die Woche" data-week="${monday}">
      ${WEEKDAYS_SHORT.map((wd, i) => {
        const iso = addDays(monday, i);
        const st = dayStatus(iso);
        const kept = ['workout', 'skip', 'sick'].includes(st.kind) ? [] : Object.keys(S.drafts).filter((k) => k.startsWith(`${iso}_`)).map((k) => S.drafts[k]);
        const draft = kept.length > 0;
        const part = st.kind === 'workout' || st.kind === 'madeup' ? 1 : iso === date && S.draft && !S.draft.editingSessionId ? partOf(S.draft) : draft ? Math.max(0.12, ...kept.map(partOf)) : 0;
        const name = st.kind === 'workout' ? shortSplitName(st.log.splitName) : (st.split ? labels.get(st.split.id) || shortSplitName(st.split.name) : (st.log && st.log.skipKind ? shortSplitName(st.log.splitName) : ''));
        const info = DAY_STATE[st.kind];
        return html`
          <button type="button" class="${cls('wday', `is-${st.kind}`, iso === date && 'is-selected', iso === today && 'is-today')}" data-act="pick-day" data-date="${iso}"
                  aria-pressed="${iso === date ? 'true' : 'false'}" aria-label="${fmtDate(iso, 'full')}${iso === today ? ', heute' : ''}${name ? `, ${name}` : ''}${info.text ? `, ${info.text}` : ''}${draft ? ', angefangen' : ''}">
            <span class="wday-wd">${wd}</span>
            <span class="wday-num">${parseIso(iso).getDate()}</span>
            <span class="wday-name">${shortTag(name)}</span>
            ${bandMarkup(['skip', 'sick'].includes(st.kind) ? 1 : part, { className: 'band--thin' })}
          </button>`;
      })}
    </div>`;
}

function workoutMarkup() {
  const d = S.draft;
  const counts = draftSetCounts(d);
  const rest = isRestView(d);
  const saved = Boolean(d.editingSessionId);
  const open = openIndex(d);

  const storageNotice = Storage.mode === 'idb' ? '' : html`
    <div class="notice notice--warn">
      ${icon('alert')}
      <div class="notice-text">
        <b>${Storage.mode === 'memory' ? 'Speichern ist gerade nicht möglich' : 'Die Datenbank ist gerade nicht erreichbar'}</b>
        <span>${Storage.mode === 'memory'
          ? 'Dieser Browser erlaubt kein Speichern. Eingaben gehen beim Schließen verloren.'
          : 'Es wird ein Ersatzspeicher genutzt. Falls hier deine bisherigen Einheiten fehlen: App ganz schließen und neu öffnen. Deine Daten sind nicht gelöscht.'}</span>
      </div>
    </div>`;

  const iosTabNotice = iosTabHintDue() ? html`
    <div class="notice notice--warn ios-hint" data-key="ios-tab-hint">
      ${icon('alert')}
      <div class="notice-text"><b>Safari kann diese Daten löschen</b><span>Nach 7 Tagen ohne Besuch entfernt Safari Website-Daten. Leg IRONLOG auf den Home-Bildschirm oder sichere regelmäßig ein Backup.</span>
        <button type="button" class="text-btn" data-act="install-help">Anleitung</button></div>
      <button type="button" class="icon-btn" data-act="ios-hint-dismiss" aria-label="Hinweis schließen">${icon('x')}</button>
    </div>` : '';

  const madeUpBy = !saved && !rest ? madeUp(d) : null;
  const left = d.date === todayIso() ? forgottenDraft() : null;
  return html`
    ${storageNotice}
    ${iosTabNotice}
    ${weekMarkup(d.date)}
    ${left ? html`<div class="box madeup-note" data-key="left"><div><h2 class="box-title">Noch nicht abgeschlossen</h2><p class="box-text">${shortSplitName(left.entries.length && left.isRest ? 'Freies Training' : left.splitName)} vom ${fmtDate(left.date, 'day')}</p></div><button type="button" class="btn btn--sm" data-act="open-left" data-date="${left.date}" data-id="${left.splitId}">Öffnen</button></div>` : ''}
    ${madeUpBy ? html`<div class="box madeup-note" data-key="madeup"><div><h2 class="box-title">Schon erledigt</h2><p class="box-text">Gemacht am ${fmtDate(madeUpBy, 'day')}</p></div><button type="button" class="btn btn--sm" data-act="cal-go" data-date="${madeUpBy}" data-id="${d.splitId}">Ansehen</button></div>` : ''}
    ${saved && !rest ? resultMarkup(d) : ''}
    ${rest ? restMarkup(d, saved) : (d.entries.length === 0
      ? html`<div class="box">${emptyState({ iconName: 'dumbbell', title: 'Noch keine Übungen', text: d.free ? 'Füge unten hinzu, was du machst. Dein Plan bleibt, wie er ist.' : `Füge unten Übungen für ${d.date === todayIso() ? 'heute' : 'diesen Tag'} hinzu. Dauerhaft geht das im Reiter Plan.` })}</div>`
      : html`<div class="ex-list" data-key="ex-list">${d.entries.map((e, i) => safeItem(e, i, d, i === open))}</div>`)}
    <div class="workout-actions" data-key="workout-actions">${actionsMarkup(d, counts, rest)}</div>`;
}

/** Wurde dieses geplante Training an einem anderen Tag gemacht? Dann dessen Datum. */
function madeUp(d) {
  const st = dayStatus(d.date);
  return st.kind === 'madeup' && st.split && st.split.id === d.splitId ? st.by : null;
}

/** Ergebnis der gespeicherten Einheit: das Wichtigste in zwei Zeilen, dazu das Bild zum Teilen. */
function resultMarkup(d) {
  const sess = S.sessions.find((x) => x.id === d.editingSessionId);
  if (!sess || !savedWorkSets(d)) return '';
  const sum = sessionSummary(sess);
  const prs = sessionPRs(S.sessions, sess);
  const names = [...new Set(prs.map((p) => p.exerciseName || exerciseName(p.exerciseId, sess.entries.find((e) => e.exerciseId === p.exerciseId))))];
  return html`
    <div class="box lit result" data-key="result">
      ${names.length ? html`<p class="result-pr">${icon('trophy')}${plural(names.length, 'Bestwert', 'Bestwerte')}</p>` : ''}
      <div class="nums result-sum">
        <span><small>${sum.exercises === 1 ? 'Übung' : 'Übungen'}</small><b>${sum.exercises}</b></span>
        <span><small>${sum.sets === 1 ? 'Satz' : 'Sätze'}</small><b>${sum.sets}</b></span>
        ${sum.volumeKg > 0 ? html`<span><small>${usesPin(sess) ? 'ohne Pin' : 'Bewegt'}</small><b>${fmtNum(sum.volumeKg, 0)}<s> kg</s></b></span>` : ''}
      </div>
      <button type="button" class="btn btn--tonal btn--block" data-act="open-recap" ${d.editDirty ? raw('disabled') : ''}>${icon('share')}Teilen</button>
    </div>`;
}

function actionsMarkup(d, counts, rest) {
  const add = html`<button type="button" class="btn btn--tonal btn--lg btn--block" data-act="add-exercise">${icon('plus')}Übung hinzufügen</button>`;
  if (rest) return d.editingSessionId ? '' : add;
  if (d.editingSessionId) {
    return html`
      ${d.editDirty ? html`
        <div class="btn-row save-bar" data-key="save-bar">
          <button type="button" class="btn btn--lg" data-act="discard-edits">Verwerfen</button>
          <button type="button" class="btn btn--primary btn--lg" data-act="finish">Speichern</button>
        </div>` : ''}
      ${add}
      <button type="button" class="text-btn text-btn--muted workout-more" data-act="saved-menu">${icon('more')}Weitere Aktionen</button>`;
  }
  const none = (counts.anyValid || 0) === 0 && counts.checked + counts.filledUnchecked === 0 && !pendingRows(d).length;
  if (none) {
    return html`
      ${add}
      ${d.date <= todayIso() && !d.free && !madeUp(d) && !Idx.sessionsOn(d.date).some(isWorkoutSession) ? html`
        <div class="no-train" data-key="no-train">
          <span>${d.date === todayIso() ? 'Heute kein Training?' : 'Nicht trainiert?'}</span>
          <div class="acts"><button type="button" class="btn btn--quiet" data-act="mark-day" data-kind="skip">${icon('skip')}Skip</button>
          <button type="button" class="btn btn--quiet" data-act="mark-day" data-kind="sick">${icon('sick')}Krank</button></div>
        </div>` : ''}
      ${d.touched ? html`<button type="button" class="text-btn text-btn--muted workout-more" data-act="reset-draft">${icon('undo')}Eingaben zurücksetzen</button>` : ''}`;
  }
  return html`
    ${add}
    <button type="button" class="${cls('btn btn--xl btn--block', counts.checked === counts.total ? 'btn--primary' : 'btn--quiet')}" data-act="finish">Training abschließen</button>
    ${d.touched ? html`<button type="button" class="text-btn text-btn--muted workout-more" data-act="reset-draft">${icon('undo')}Eingaben zurücksetzen</button>` : ''}`;
}

/** Trainingstag ohne Sätze mit einem Tipp als Skip oder Krank eintragen, mit Rückgängig. */
Actions['mark-day'] = (el) => {
  const kind = el.dataset.kind;
  const d = S.draft;
  if (!d || d.editingSessionId || !SKIP_META[kind]) return;
  const before = d.touched ? d : null;
  const rec = finishDraft('checked', kind);
  if (!rec) return;
  requestPersistence();
  haptic(kind === 'skip' ? 'warn' : 'tap');
  renderView('workout');
  toast(SKIP_META[kind].toast, { type: kind === 'skip' ? 'warn' : 'success', duration: 7000, action: { label: 'Rückgängig', run: () => {
    removeSession(rec.id);
    if (before) S.drafts[draftKey(before.date, before.splitId)] = before;
    if (S.draft && S.draft.editingSessionId === rec.id) openDay(rec.date, rec.splitId || null);
    Persist.draftNow();
    renderView();
  } } });
};

/** iPhone im Safari-Tab (nicht installiert, Speicher nicht dauerhaft): Hinweis zeigen – nach „Schließen“ erst in 14 Tagen wieder. */
function iosTabHintDue() {
  if (!App.isIos || App.isStandalone || App.persisted === true || Storage.mode !== 'idb') return false;
  if (!(S.sessions.length > 0 || Nutri.log.length > 0 || Nutri.weights.length > 0)) return false;
  try { return Date.now() - (Number(localStorage.getItem('ironlogtest_ios_tab_hint')) || 0) > 14 * DAY_MS; } catch (_) { return true; }
}
Actions['ios-hint-dismiss'] = () => {
  try { localStorage.setItem('ironlogtest_ios_tab_hint', String(Date.now())); } catch (_) { /* dann erscheint der Hinweis eben wieder */ }
  renderView('workout');
};

/* ---------- Pausentag ---------------------------------------------------------- */
/** Verpasste Trainings der letzten sieben Tage (offen laut Plan), jüngstes zuerst. */
function missedLately(date) {
  const out = [];
  for (let i = 1; i <= 7; i++) {
    const iso = addDays(date, -i);
    const st = dayStatus(iso);
    if (st.missed && !st.missed.gone) out.push({ iso, split: st.missed, kind: 'open' });
    else if (['open', 'skip', 'sick'].includes(st.kind) && st.split && !st.split.gone) out.push({ iso, split: st.split, kind: st.kind });
  }
  return out;
}
function lastDone(splitId, before) {
  const s = S.sessions.find((x) => x.splitId === splitId && isWorkoutSession(x) && x.date <= before);
  return s ? s.date : null;
}
const agoText = (iso, from) => {
  const today = todayIso();
  const n = Math.round((parseIso(from > today ? today : from) - parseIso(iso)) / DAY_MS);      // an künftigen Tagen zählt heute
  return n <= 0 ? 'heute' : n === 1 ? 'gestern' : n < 14 ? `vor ${n} Tagen` : `am ${fmtDate(iso, 'short')}`;
};

function restMarkup(d, saved) {
  const sess = saved ? S.sessions.find((x) => x.id === d.editingSessionId) : null;
  if (sess && sess.skipKind) {
    const by = madeUp(d);
    return html`
      <div class="box rest">
        <h2>${sess.skipKind === 'skip' ? 'Geskippt' : 'Krank'}</h2>
        <p>${by ? html`${shortSplitName(sess.splitName)} hast du am ${fmtDate(by, 'day')} nachgeholt, der Tag gilt als erledigt.` : sess.skipKind === 'skip'
          ? html`${shortSplitName(sess.splitName)} steht als Skip im Kalender. Holst du es an einem anderen Tag nach, gilt es als erledigt.`
          : 'Gute Besserung. Der Tag zählt nicht als verpasst.'}</p>
        ${by ? html`<button type="button" class="btn" data-act="cal-go" data-date="${by}" data-id="${d.splitId}">Ansehen</button>` : html`<button type="button" class="btn" data-act="rest-unlog">Doch trainiert</button>`}
      </div>`;
  }
  if (sess && tickedOff(d)) {
    return html`
      <div class="box rest">
        <h2>Als erledigt eingetragen</h2>
        <p>${d.splitName.replace(/\s*\(Abgehakt\)\s*$/i, '')} wurde ohne Sätze abgehakt.</p>
        <button type="button" class="btn" data-act="rest-unlog">Haken entfernen</button>
      </div>`;
  }
  let next = null;
  for (let i = 1; i <= 7 && !next; i++) {
    const st = dayStatus(addDays(d.date, i));
    if (st.split && st.kind !== 'madeup') next = { iso: addDays(d.date, i), split: st.split };
  }
  const left = d.date === todayIso() ? forgottenDraft() : null;                       // steht schon oben als „Noch nicht abgeschlossen“
  const missed = missedLately(d.date).filter((m) => !(left && left.date === m.iso && left.splitId === m.split.id));
  const missedIds = new Set(missed.map((m) => m.split.id));
  const noPlan = !S.splits.some((s) => !s.isRest);
  const empty = emptyPlanned(d);
  const others = S.splits.filter((s) => !s.isRest && !missedIds.has(s.id) && s !== empty);
  const rowOf = (split, sub) => html`
    <button type="button" class="row" data-act="pick-split" data-id="${split.id}" data-key="rs-${split.id}">
      <span class="row-icon">${icon('dumbbell')}</span>
      <span class="row-text"><span class="row-title">${shortSplitName(split.name)}</span><span class="row-sub">${sub}</span></span>
      <span class="row-end">${icon('chevron-right')}</span>
    </button>`;
  return html`
    ${empty ? html`
    <div class="box rest">
      <h2>Noch keine Übungen</h2>
      <p>Trag sie im Plan bei ${shortSplitName(empty.name)} ein.</p>
      <button type="button" class="btn btn--primary btn--block" data-act="tab" data-tab="plan" style="margin-top:14px">Zum Plan</button>
    </div>` : html`
    <div class="box rest">
      <h2>${d.date === todayIso() ? 'Heute ist Pause' : 'Pausentag'}</h2>
      <p>${next ? html`Als Nächstes: <b>${shortSplitName(next.split.name)}</b> am ${fmtDate(next.iso, 'weekday')}. ` : ''}${noPlan ? 'Dein Plan hat noch keinen Trainingstag.' : 'Pausentage zählen von selbst, du musst nichts abhaken.'}</p>
      ${noPlan ? html`<button type="button" class="btn btn--primary btn--block" data-act="tab" data-tab="plan" style="margin-top:14px">Zum Plan</button>` : ''}
    </div>`}
    ${missed.length ? html`
      <h3 class="section-title">Nachholen</h3>
      <div class="group">${missed.filter((m, i) => missed.findIndex((x) => x.split.id === m.split.id) === i).map((m) => rowOf(m.split, `${m.kind === 'open' ? 'offen' : SKIP_META[m.kind].short || SKIP_META[m.kind].label} seit ${fmtDate(m.iso, 'weekday')}`))}</div>` : ''}
    ${others.length ? html`
      <h3 class="section-title">${empty ? 'Anderes trainieren' : 'Trotzdem trainieren'}</h3>
      <div class="group">${others.map((s) => { const l = lastDone(s.id, d.date); return rowOf(s, l ? `zuletzt ${agoText(l, d.date)}` : `${plural(s.items.length, 'Übung', 'Übungen')}, noch nie trainiert`); })}</div>` : ''}`;
}

/* ---------- Übungen ------------------------------------------------------------ */
/** Kurz und ohne Wiederholung der Last: „62,5 kg × 8 · 8 · 7“, sonst „60 × 8 · 62,5 × 6“. Drop-Stufen mit Pfeil. */
function setsLine(sets, unit, bwBase = null) {
  const rows = sets.map((s) => ({ w: bwBase !== null && s.bwExtra === undefined ? (parseNum(s.weight) || 0) : (s.bwExtra !== undefined && s.bwExtra !== null ? Number(s.bwExtra) : parseNum(s.weight)), r: parseNum(s.reps), p: Number(s.partials) || 0, bw: bwBase !== null || Number(s.bwBase) > 0,
      drops: s.type === 'dropset' ? (s.drops || []).map((d) => ({ w: bwBase !== null && String(d.weight ?? '').trim() === '' ? 0 : parseNum(d.weight), r: parseNum(d.reps) })).filter((d) => d.w !== null && d.r > 0) : [] }))
    .filter((x) => x.w !== null && x.r !== null);
  if (!rows.length) return '';
  const load = (x) => (x.bw ? (x.w === 0 ? 'Körper' : `${x.w > 0 ? '+' : '−'}${fmtNum(Math.abs(x.w))} kg`) : fmtLoad(x.w, unit));
  const drop = (x, d) => ` ↓\u00a0${x.bw ? load({ ...d, bw: true }).replace(' kg', '') : fmtNum(d.w)}\u00a0×\u00a0${fmtNum(d.r)}`;
  const reps = (x) => `${fmtNum(x.r)}${x.p ? `+${x.p}` : ''}${x.drops.map((d) => drop(x, d)).join('')}`;
  if (rows.every((x) => x.w === rows[0].w)) return `${load(rows[0])} × ${rows.map(reps).join(' · ')}`;
  return rows.map((x, i) => `${x.bw ? load(x).replace(' kg', '') : unit === 'pin' && !i ? fmtLoad(x.w, unit) : fmtNum(x.w)} × ${reps(x)}`).join(' · ');
}

/** Was ein Tipp auf den Haken speichern würde, an einer Kopie ausprobiert: So steht vorher da, was nachher gilt. null = es fehlt etwas. */
function nextValues(entry, j, unit, bwBase) {
  const s = entry.sets[j];
  const probe = { ...s, drops: (s.drops || []).map((x) => ({ ...x })) };
  return completeSet({ ...entry, sets: entry.sets.map((x, k) => (k === j ? probe : x)) }, j).ok ? setsLine([probe], unit, bwBase) : null;
}

/** Ein Fehler in einer Übung darf nie das ganze Training unerreichbar machen: Dann fehlt nur diese Karte. */
function safeItem(entry, i, d, open) {
  try { return exerciseItem(entry, i, d, open); } catch (err) {
    console.error('[IRONLOG]', 'Übung anzeigen', err);
    return html`
      <article class="ex" data-key="${entry.entryId}" data-entry="${i}" id="entry-${entry.entryId}">
        <div class="ex-row">
          <span class="ex-toggle"><span class="ex-name">${exerciseName(entry.exerciseId, entry)}</span><span class="ex-sub">Anzeigefehler, Werte sind gespeichert</span></span>
          <button type="button" class="icon-btn" data-act="entry-menu" aria-label="Aktionen für ${exerciseName(entry.exerciseId, entry)}">${icon('more')}</button>
        </div>
      </article>`;
  }
}

function exerciseItem(entry, i, d, open) {
  const name = exerciseName(entry.exerciseId, entry);
  const unit = unitOf(entry.machineId, entry);
  const bw = entryBwState(entry, d.date);
  const bwBase = bw.hasBodyKg ? bw.baseKg : null;
  const done = entryDone(entry);
  if (open) return openExercise(entry, i, d, { name, unit, bw, bwBase, done });

  const work = entry.sets.filter(isWork);
  const nDone = work.filter((s) => s.completed).length;
  const nextJ = entry.sets.findIndex((s) => !s.completed);
  let sub;
  if (done || d.editingSessionId) sub = setsLine(work.filter((s) => s.completed), unit, bwBase) || (work.length ? `${plural(work.length, 'Satz', 'Sätze')} ohne Werte` : 'nur aufgewärmt');
  else if (nextJ < 0) sub = entry.sets.length ? 'nur aufgewärmt' : 'keine Sätze';
  else {
    const v = nextValues(entry, nextJ, unit, bwBase);
    const warm = entry.sets[nextJ].type === 'warmup';
    sub = [warm ? 'Aufwärmen' : '', v].filter(Boolean).join(' · ') || `Satz ${nDone + 1} von ${work.length}`;
  }
  const best = done && work.some((s) => setPr(entry, s, entry.sets.indexOf(s), bwBase).isPR);
  return html`
    <article class="${cls('ex', done && 'is-done')}" data-key="${entry.entryId}" data-entry="${i}" id="entry-${entry.entryId}">
      <div class="ex-row">
        <button type="button" class="ex-toggle" data-act="toggle-entry" aria-expanded="false">
          <span class="${cls('tile ex-tile num', (done || nDone > 0) && 'is-acc')}" ${done ? raw('role="img" aria-label="erledigt"') : raw('aria-hidden="true"')}>${done ? icon('check') : html`<span>${!work.length && entry.sets.length ? 'W' : html`${nDone}<small>/${work.length}</small>`}</span>${sinceSetLabel(entry, entry.sets[nextJ])}`}</span>
          <span class="ex-text"><span class="ex-name">${name}${best ? html`<span class="ex-best" role="img" aria-label="Bestwert">${icon('trophy')}</span>` : ''}</span>
          <span class="ex-sub">${sub.split(' · ').map((x, k, all) => `${x}${k < all.length - 1 ? ' ·' : ''}`).flatMap((x) => x.split(/ (?=↓)/)).map((x) => html`<span>${x}</span> `)}</span></span>
        </button>
        ${done || d.editingSessionId || nextJ < 0 ? html`<span class="ex-arrow" aria-hidden="true">${icon('chevron-down')}</span>` : html`<button type="button" class="ex-quick" data-act="quick-set" aria-label="Nächsten Satz von ${name} abhaken">${icon('check')}</button>`}
      </div>
    </article>`;
}

function openExercise(entry, i, d, { name, unit, bw, bwBase, done }) {
  const ex = Idx.ex(entry.exerciseId);
  const machines = Idx.machinesOf(entry.exerciseId);
  const machine = Idx.mach(entry.machineId);
  const mName = machineName(entry.machineId, entry);
  const work = entry.sets.filter(isWork);
  let workIdx = 0;
  const chips = entry.sets.map((s) => (s.type === 'warmup' ? 'W' : (workIdx++, s.type === 'dropset' ? 'D' : String(workIdx))));
  const nextJ = d.editingSessionId ? -1 : entry.sets.findIndex((s) => !s.completed);
  const loadHead = bwBase !== null ? '+ kg' : unitLabel(unit);

  const bwLine = !bw.enabled ? '' : (bw.hasBodyKg ? html`
    <button type="button" class="ex-bw" data-act="bw-edit" ${machine ? '' : raw('disabled')}>
      <span>Körpergewicht <b>${fmtNum(bw.baseKg, 1)} kg</b>${bw.pct !== 100 && bw.rawTotalKg !== null ? ` (${fmtNum(bw.pct, 1)} % von ${fmtNum(bw.rawTotalKg, 1)})` : ''}</span>
    </button>` : html`
    <button type="button" class="ex-bw is-missing" data-act="bw-add-weight">${icon('alert')}<span>Körpergewicht fehlt. <b>Eintragen</b></span></button>`);

  return html`
    <article class="${cls('ex lit is-open', done && 'is-done')}" data-key="${entry.entryId}" data-entry="${i}" id="entry-${entry.entryId}">
      <header class="ex-head">
        <button type="button" class="ex-toggle" data-act="toggle-entry" aria-expanded="true">
          <span class="round-flat">${icon('chevron-down')}</span>
          <span class="ex-heads"><span class="ex-eyebrow num">${ex?.category || inferCategory(name)}${work.length ? ` · ${work.filter((s) => s.completed).length} von ${work.length}` : ''}</span>
          <span class="ex-name">${name}</span></span>
        </button>
        <button type="button" class="icon-btn" data-act="entry-menu" aria-label="Aktionen für ${name}">${icon('more')}</button>
      </header>
      <div class="ex-mach">
        ${ex ? html`
          <span class="mach-pick">
            ${icon('weight')}<span class="mach-name">${mName}</span>${icon('chevron-down')}
            <select aria-label="Gerät für ${name}" data-change="entry-machine">
              ${machine ? '' : html`<option value="${entry.machineId}" selected>${mName} (gelöscht)</option>`}
              ${machines.map((m) => html`<option value="${m.id}" ${m.id === entry.machineId ? raw('selected') : ''}>${m.name}</option>`)}
            </select>
          </span>` : html`<span class="mach-pick is-static"><span class="mach-name">${mName}</span></span>`}
        ${machine && machine.setupNote ? html`<button type="button" class="mach-note" data-act="machine-note">${icon('sliders')}<span>${machine.setupNote}</span></button>` : ''}
      </div>
      ${bwLine}
      <div class="sets">
        <div class="set-cols set-head">
          <span>Satz</span>
          ${machine && bwBase === null ? html`<button type="button" data-act="toggle-unit" aria-label="Einheit: ${unit === 'pin' ? 'Pin-Stufen' : 'Kilogramm'}. Tippen zum Ändern">${loadHead}${icon('swap')}</button>` : html`<span>${loadHead}</span>`}
          <span>Wdh.</span><span>Part.</span><span></span>
        </div>
        ${entry.sets.map((s, j) => setRow(entry, s, j, chips[j], unit, bw, j === nextJ))}
      </div>
      <button type="button" class="add-set" data-act="add-set">${icon('plus')}Satz</button>
    </article>`;
}

/**
 * Bestwert-Vergleich für die laufende (oder bearbeitete) Einheit: nur Einheiten bis zu ihrem Datum (am selben Tag nur
 * vorher gespeicherte), die bearbeitete Einheit tritt nicht gegen sich selbst an.
 */
export function draftPrScope() {
  const d = S.draft || {};
  const own = d.editingSessionId ? S.sessions.find((x) => x.id === d.editingSessionId) : null;
  return { excludeSessionId: d.editingSessionId || null, untilDate: d.date || null, untilTs: own ? (own.timestamp || 0) : null };
}
/**
 * Abgehakte Sätze derselben Übung am selben Gerät in der laufenden Einheit, die vor diesem Eintrag stehen (dieselbe
 * Übung kann zweimal im Plan stehen) – mit all = true alle übrigen, für „wurde das heute schon gefeiert?“.
 */
export function draftSiblingSets(entry, all = false) {
  const out = [];
  for (const e of (S.draft && S.draft.entries) || []) {
    if (e === entry) { if (all) { out.push(...e.sets); continue; } break; }
    if (e.exerciseId === entry.exerciseId && e.machineId === entry.machineId) out.push(...e.sets);
  }
  return out;
}
/** Bestwert-Prüfung für einen abgehakten Satz des Entwurfs. */
function setPr(entry, s, j, bwBase) {
  if (!s.completed) return { isPR: false };
  return detectSetPR({
    sessions: S.sessions,
    exerciseId: entry.exerciseId,
    machineId: entry.machineId,
    set: effectiveDraftSet(s, bwBase),
    ...draftPrScope(),
    earlierSets: draftSiblingSets(entry).concat(entry.sets.slice(0, j)).map((x) => effectiveDraftSet(x, bwBase))
  });
}
/** Zeile unter dem Satz bei einem Bestwert. Bei Pin-Geräten gibt es kein geschätztes Maximum. */
export function prChipLabel(pr, unit) {
  if (!pr || !pr.isPR) return '';
  if (pr.isWeightPR) return `${unit === 'pin' ? 'Höchste Stufe' : 'Schwerster Satz'} bisher`;
  return unit === 'pin' ? 'Bester Satz bisher' : `Stärkster Satz bisher · Maximum ≈ ${fmtLoad(pr.e1rm, unit)}`;
}

/** „+2,5 kg“ oder „+1 Wdh.“ gegenüber demselben Satz der letzten Einheit – nur wenn es mehr war. */
function gainLabel(s, ghost, unit, bwBase, sinceDate) {
  if (!ghost || ghost.today || s.type === 'warmup') return '';
  const w = parseNum(s.weight);
  const r = parseNum(s.reps);
  const gw = bwBase !== null ? (Number.isFinite(Number(ghost.bwExtra)) ? Number(ghost.bwExtra) : null) : Number(ghost.weight);
  if (w === null || r === null || gw === null) return '';
  const since = sinceDate ? ` gegenüber ${fmtDate(sinceDate, 'short')}` : '';
  if (w > gw) return `${unit === 'pin' ? `+${fmtNum(w - gw)} ${w - gw === 1 ? 'Stufe' : 'Stufen'}` : `+${fmtNum(w - gw)} kg`}${since}`;
  if (w === gw && r > Number(ghost.reps)) return `+${fmtNum(r - Number(ghost.reps))} Wdh.${since}`;
  return '';
}

function setRow(entry, s, j, chipText, unit, bw = null, isNext = false) {
  const ghost = ghostSet(entry, j);
  const bwBase = bw && bw.hasBodyKg ? bw.baseKg : null;
  const ghostExtra = bwBase !== null && ghost && Number.isFinite(Number(ghost.bwExtra)) ? Number(ghost.bwExtra) : null;
  const placeholderW = bwBase !== null ? (ghostExtra !== null ? numToInput(ghostExtra) : '0') : (ghost ? numToInput(ghost.weight) : '');
  const explicitP = s.partials !== null && s.partials !== undefined;
  const ghostP = ghostPartials(s, ghost);
  const shownP = explicitP ? Number(s.partials) : ghostP;
  const pState = explicitP ? (shownP > 0 ? 'is-on' : 'is-zero') : (ghostP > 0 ? 'is-ghost' : 'is-zero');
  const n = j + 1;
  const inputAttrs = raw('autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-select-on-focus');
  const prInfo = setPr(entry, s, j, bwBase);
  let bwLine = '';
  if (bwBase !== null) {
    const typedExtra = parseNum(s.weight);
    const extra = typedExtra !== null ? typedExtra : (ghostExtra !== null ? ghostExtra : 0);
    if (extra !== 0) bwLine = `= ${fmtNum(calcBodyweightTotal(bwBase, extra), 2)} kg`;
  }
  const d = S.draft;
  const last = s.completed && !prInfo.isPR ? lastPerformance(entry.exerciseId, entry.machineId, d.date, d.editingSessionId || null) : null;
  const gain = last && last.date < d.date ? gainLabel(s, ghost, unit, bwBase, last.date) : '';
  const pr = prChipLabel(prInfo, unit);
  const note = [pr || gain, bwLine].filter(Boolean).join(' · ').split(' · ');     // Umbruch nur zwischen den Angaben

  return html`
    <div class="${cls('set', `set--${s.type}`, s.completed && 'is-done', isNext && 'is-next')}" data-key="${s.sid}" data-set="${j}">
      <div class="set-row set-cols">
        <button type="button" class="set-chip" data-act="set-menu" aria-label="Satz ${n}: ${SET_TYPE_NAMES[s.type]}. Satztyp ändern, kopieren oder entfernen">${chipText}${sinceSetLabel(entry, s)}</button>
        <input class="set-input num" type="text" inputmode="decimal" enterkeyhint="next" ${inputAttrs}
               value="${s.weight}" placeholder="${placeholderW}"
               aria-label="${bwBase !== null ? `Zusatzgewicht in Kilogramm, Satz ${n}` : `${unit === 'pin' ? 'Pin-Stufe' : 'Gewicht in Kilogramm'}, Satz ${n}`}"
               data-input="set-field" data-change="set-field" data-field="weight" data-enter="set-next">
        <input class="set-input num" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" ${inputAttrs}
               value="${s.reps}" placeholder="${ghost ? numToInput(ghost.reps) : ''}"
               aria-label="Wiederholungen, Satz ${n}"
               data-input="set-field" data-change="set-field" data-field="reps" data-enter="set-done">
        <button type="button" class="${cls('set-partial num', pState)}" data-act="set-partials"
                aria-label="Partials: ${shownP}${pState === 'is-ghost' ? ' (Vorwert, noch nicht übernommen)' : ''}. Tippen erhöht, nach 5 zurück auf 0">+${shownP}</button>
        <button type="button" class="set-check" data-act="set-toggle" aria-pressed="${s.completed ? 'true' : 'false'}"
                aria-label="${s.completed ? `Satz ${n} wieder öffnen` : `Satz ${n} abhaken`}">${icon('check')}</button>
      </div>
      ${pr || gain || bwLine ? html`<p class="${cls('set-note', pr && 'is-pr', gain && 'is-gain')}">${pr ? icon('trophy') : ''}<span>${note.map((x, k) => html`<span class="one">${x}${k < note.length - 1 ? ' ·' : ''}</span> `)}</span></p>` : ''}
      ${s.type === 'dropset' ? html`
        <div class="drops">
          ${(s.drops || []).map((dr, k) => {
            const g = ghost && ghost.drops && ghost.drops[k] ? ghost.drops[k] : null;
            const dPlaceholderW = bwBase !== null
              ? (g && Number.isFinite(Number(g.bwExtra)) ? numToInput(g.bwExtra) : '0')
              : (g ? numToInput(g.weight) : '');
            return html`
              <div class="drop-row" data-drop="${k}">
                <span class="drop-label" aria-hidden="true">${icon('arrow-down')}</span>
                <input class="set-input num" type="text" inputmode="decimal" enterkeyhint="next" ${inputAttrs}
                       value="${dr.weight}" placeholder="${dPlaceholderW}" aria-label="Drop-Stufe ${k + 1}: ${bwBase !== null ? 'Zusatzgewicht' : (unit === 'pin' ? 'Pin-Stufe' : 'Gewicht')}"
                       data-input="drop-field" data-field="weight">
                <input class="set-input num" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" ${inputAttrs}
                       value="${dr.reps}" placeholder="${g ? numToInput(g.reps) : ''}" aria-label="Drop-Stufe ${k + 1}: Wiederholungen"
                       data-input="drop-field" data-field="reps">
                <button type="button" class="icon-btn drop-remove" data-act="drop-remove" aria-label="Drop-Stufe ${k + 1} entfernen">${icon('x')}</button>
              </div>`;
          })}
          <button type="button" class="drop-add" data-act="drop-add">${icon('plus')}Drop-Stufe</button>
        </div>` : ''}
    </div>`;
}

/* ---------- Helfer für Aktionen ----------------------------------------------- */
function entryCtx(el) {
  const card = el.closest('[data-entry]');
  const i = card ? Number(card.dataset.entry) : -1;
  const row = el.closest('[data-set]');
  const j = row ? Number(row.dataset.set) : -1;
  const drop = el.closest('[data-drop]');
  const k = drop ? Number(drop.dataset.drop) : -1;
  const entry = S.draft && S.draft.entries[i] ? S.draft.entries[i] : null;
  const set = entry && j >= 0 ? entry.sets[j] || null : null;
  return { i, j, k, entry, set };
}

function blurActive() {
  const a = document.activeElement;
  if (a && a !== document.body && typeof a.blur === 'function') a.blur();
}

/** Fragt bei ungespeicherten Änderungen an einer gespeicherten Einheit nach. */
export async function guardUnsaved() {
  if (!hasUnsavedEdits()) return true;
  const choice = await choiceDialog({
    title: 'Änderungen speichern?',
    iconName: 'alert',
    message: 'Du hast diese gespeicherte Einheit geändert, aber noch nicht gespeichert.',
    options: [
      { value: 'save', label: 'Änderungen speichern', kind: 'primary' },
      { value: 'discard', label: 'Änderungen verwerfen', kind: 'danger-soft' },
      { value: 'cancel', label: 'Zurück', kind: 'ghost' }
    ]
  });
  if (choice === 'save') return finishFlow({ silentScroll: true });
  if (choice === 'discard') { S.draft.editDirty = false; return true; }
  return false;
}

async function goToDay(date, splitId = null, open = openDay) {
  if (!(await guardUnsaved())) return;
  blurActive();
  open(date, splitId);
  Persist.draftNow();
  renderView('workout');
}

/* ---------- Navigation --------------------------------------------------------- */
Actions['pick-day'] = (el) => { haptic(); return goToDay(el.dataset.date); };
Actions['week-shift'] = (el) => goToDay(addDays(S.draft.date, 7 * Number(el.dataset.dir)));
Actions['open-left'] = (el) => { haptic(); return goToDay(el.dataset.date, el.dataset.id, (date, id) => { S.draft = startedDraftFor(date, id) || S.draft; }); };
Actions['go-today'] = () => goToDay(todayIso());

async function editSavedDuration(d) {
  if (!d) return;
  const currentMin = d.duration > 0 ? Math.max(1, Math.round(d.duration / 60)) : 0;
  const values = await formSheet({
    title: 'Trainingszeit',
    subtitle: `${fmtDate(d.date, 'full')} · ${shortSplitName(d.splitName)}`,
    intro: d.duration > 0 ? `Gespeicherte Dauer: ${fmtDurationText(d.duration)}` : 'Für diese Einheit ist noch keine Trainingsdauer hinterlegt.',
    submitLabel: 'Dauer speichern',
    fields: [
      { name: 'minutes', label: 'Trainingsdauer in Minuten', type: 'stepper', value: currentMin, min: 0, max: 360, hint: '0 = Trainingsdauer entfernen' }
    ]
  });
  if (!values) return;
  const newSec = Math.max(0, Number(values.minutes) || 0) * 60;
  d.duration = newSec;
  if (d.editingSessionId) {
    const sess = S.sessions.find((s) => s.id === d.editingSessionId);
    if (sess) {
      if (newSec > 0) sess.duration = newSec;
      else delete sess.duration;
      upsertSession(sess);
    }
  }
  Persist.draftNow();
  renderView();
  toast(newSec > 0 ? `Trainingszeit gespeichert: ${fmtDurationShort(newSec)}` : 'Trainingszeit entfernt', { type: 'success' });
}

Actions['timer-menu'] = async () => {
  const d = S.draft;
  if (!d || isRestView(d)) return;
  if (d.editingSessionId) {
    await editSavedDuration(d);
    return;
  }
  const running = Boolean(d.timerStartedAt);
  const elapsed = draftElapsedSec(d);
  if (!running && elapsed === 0) {
    d.timerStartedAt = Date.now();
    d.timerManual = true;
    d.touched = true;
    S.drafts[draftKey(d.date, d.splitId)] = d;
    Persist.draftNow();
    haptic('tap');
    renderView('workout');
    toast('Trainingszeit gestartet', { type: 'info', duration: 2200 });
    return;
  }
  const choice = await actionSheet({
    title: `Trainingszeit · ${fmtTimer(elapsed)}`,
    subtitle: running ? 'Läuft gerade' : 'Pausiert',
    actions: [
      running
        ? { value: 'pause', label: 'Anhalten', icon: 'history' }
        : { value: 'resume', label: 'Weiterlaufen lassen', icon: 'bolt' },
      { value: 'set', label: 'Zeit manuell anpassen', icon: 'pencil' },
      { value: 'reset', label: 'Auf 00:00 zurücksetzen', icon: 'undo', danger: true }
    ]
  });
  if (choice === 'pause' && d.timerStartedAt) {
    d.timerElapsed = draftElapsedSec(d);
    delete d.timerStartedAt;
    Persist.draftNow();
    renderView('workout');
  } else if (choice === 'resume' && !d.timerStartedAt) {
    d.timerStartedAt = Date.now();
    d.timerManual = true;
    delete d.timerIdle;
    Persist.draftNow();
    renderView('workout');
  } else if (choice === 'set') {
    const curMin = Math.max(1, Math.round(draftElapsedSec(d) / 60));
    const values = await formSheet({
      title: 'Trainingszeit anpassen',
      submitLabel: 'Übernehmen',
      fields: [{ name: 'minutes', label: 'Bisherige Dauer in Minuten', type: 'stepper', value: Math.min(curMin, MAX_TIMER_SEC / 60), min: 0, max: MAX_TIMER_SEC / 60,
        hint: `Höchstens ${fmtDurationShort(MAX_TIMER_SEC)}, danach hält die Zeit von selbst an` }]
    });
    if (values) {
      d.timerElapsed = Math.max(0, Number(values.minutes) || 0) * 60;
      if (d.timerStartedAt) d.timerStartedAt = Date.now();
      d.timerManual = true;
      d.touched = true;
      S.drafts[draftKey(d.date, d.splitId)] = d;
      Persist.draftNow();
      renderView('workout');
    }
  } else if (choice === 'reset') {
    const before = { timerStartedAt: d.timerStartedAt, timerElapsed: d.timerElapsed, timerManual: d.timerManual };
    delete d.timerStartedAt;
    delete d.timerElapsed;
    delete d.timerManual;
    delete d.timerIdle;
    Persist.draftNow();
    renderView('workout');
    toast('Trainingszeit zurückgesetzt', { action: { label: 'Rückgängig', run: () => {
      for (const [k, v] of Object.entries(before)) if (v !== undefined) d[k] = v;
      touchDraftOf(d); renderView('workout');
    } } });
  }
};
Actions['pick-split'] = (el) => {
  if (el.dataset.id === S.draft.splitId && !S.draft.editingSessionId) return undefined;
  haptic();
  return goToDay(S.draft.date, el.dataset.id);
};
Actions['open-picker'] = (el) => { try { if (typeof el.showPicker === 'function') el.showPicker(); } catch (_) { /* iOS öffnet den Picker selbst */ } };
/** Trainingstag für das gewählte Datum wechseln. */
Actions['choose-split'] = async () => {
  const d = S.draft;
  const logged = new Set(Idx.sessionsOn(d.date).map((s) => s.splitId));
  const labels = splitChipLabels();
  const isFree = !isRestView(d) && (d.free || d.isRest || Boolean((splitById(d.splitId) || {}).isRest));
  const id = await actionSheet({
    title: 'Was trainierst du?',
    subtitle: `${d.date === todayIso() ? 'Heute' : fmtDate(d.date, 'full')}`,
    actions: [
      ...S.splits.filter((s) => !s.isRest).map((s) => {
        const l = lastDone(s.id, d.date);
        return {
          value: s.id, label: labels.get(s.id), selected: s.id === d.splitId,
          hint: `${logged.has(s.id) ? 'An diesem Tag eingetragen' : l ? `Zuletzt ${agoText(l, d.date)}` : 'Noch nie trainiert'} · ${plural(s.items.length, 'Übung', 'Übungen')}`
        };
      }),
      { value: 'free', label: 'Freies Training', selected: isFree, hint: '' }
    ]
  });
  if (!id || S.draft !== d || (!d.editingSessionId && (id === 'free' ? isFree : id === d.splitId))) return;
  if (id === 'free') await goToDay(d.date, null, openFreeDay);
  else await goToDay(d.date, id);
};

/** Kalender als Sprungbrett: Monat mit Trainingstagen, ein Tipp öffnet den Tag. */
Actions['open-calendar'] = () => {
  const sel = S.draft.date;
  let y = Number(sel.slice(0, 4));
  let m = Number(sel.slice(5, 7)) - 1;
  const body = () => html`
    <div class="cal-nav">
      <button type="button" class="icon-btn" data-cal="-1" aria-label="Vorheriger Monat">${icon('chevron-left')}</button>
      <b>${fmtDate(`${y}-${String(m + 1).padStart(2, '0')}-01`, 'month')}</b>
      <button type="button" class="icon-btn" data-cal="1" aria-label="Nächster Monat">${icon('chevron-right')}</button>
      <span class="icon-btn datepick">${icon('calendar')}<input type="date" value="${sel}" data-act="open-picker" data-change="pick-date" aria-label="Bestimmtes Datum wählen"></span>
    </div>
    ${calendarGrid(y, m, { selected: sel, act: 'cal-go' })}
    ${calendarKey(calendarMonth(y, m))}`;
  Sheets.open({
    title: 'Kalender', className: 'layer--cal', body: body(),
    onMount(el, handle) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cal]');
        if (!b) return;
        m += Number(b.dataset.cal);
        if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
        handle.setBody(body());
      });
    }
  });
};
Actions['cal-go'] = (el) => { Sheets.closeAll(); haptic(); const { date, id } = el.dataset; return goToDay(date, id && Idx.sessionsOn(date).some((s) => s.splitId === id) ? id : null); };

/** Tagesname für schmale Spalten: „Schultern & Arme“ → „Schult.“ (nie mitten im Buchstaben abgeschnitten). */
function shortTag(name) {
  if (name === 'Freies Training') return 'Frei';
  const first = String(name || '').split(/ & |\/| und |, /)[0].trim();
  if (first.length <= 8) return first;
  const word = first.split(/\s+/)[0];                                        // „Pause Samstag“ → „Pause“
  if (word.length >= 3 && word.length <= 8) return word;
  return `${first.slice(0, 6).trimEnd()}.`;
}

/** Monatsraster (Training-Kalender und Fortschritt › Kalender). */
export function calendarGrid(year, month, { selected = null, act = 'cal-go' } = {}) {
  const cal = calendarMonth(year, month);
  return html`
    <div class="cal" role="grid">
      ${WEEKDAYS_SHORT.map((w) => html`<span class="cal-wd" aria-hidden="true">${w}</span>`)}
      ${Array.from({ length: cal.offset }, () => html`<span></span>`)}
      ${cal.cells.map((c) => html`
        <button type="button" class="${cls('cal-day', `is-${c.kind}`, c.isToday && 'is-today', c.date === selected && 'is-selected')}" data-act="${act}" data-date="${c.date}"
                aria-label="${fmtDate(c.date, 'full')}${c.label ? `, ${c.label}` : ''}${DAY_STATE[c.kind] && DAY_STATE[c.kind].text ? `, ${DAY_STATE[c.kind].text}` : ''}">
          <b>${c.day}</b><small>${shortTag(c.label)}</small>${SKIP_KINDS.includes(c.kind) ? icon(c.kind) : ''}
        </button>`)}
    </div>`;
}

/** Erklärt nur, was in diesem Monat außer „trainiert“ vorkommt. */
export function calendarKey(cal) {
  const early = cal.cells.filter((c) => c.kind === 'madeup').map((c) => Boolean(c.by) && c.by < c.date);
  const shifted = !early.includes(true) ? 'nachgeholt' : early.includes(false) ? 'nachgeholt oder vorgezogen' : 'vorgezogen';
  const kinds = [['workout', 'trainiert'], ['madeup', shifted], ['open', 'offen'], ['skip', 'geskippt'], ['sick', 'krank']].filter(([k]) => cal.cells.some((c) => c.kind === k));
  return kinds.length > 1 ? html`<p class="cal-key" aria-hidden="true">${kinds.map(([k, t]) => html`<span class="key-${k}">${SKIP_KINDS.includes(k) ? icon(k) : html`<i class="cal-mark is-${k}"></i>`}${t}</span>`)}</p>` : '';
}

/* Woche wechseln: waagerecht über die Wochenleiste wischen */
let swipe = null;
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('pointerdown', (e) => {
    const host = e.target.closest && e.target.closest('.week');
    swipe = host ? { x: e.clientX, y: e.clientY, act: host.dataset.swipe } : null;
  });
  document.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    const { act } = swipe;
    swipe = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    window.addEventListener('click', stopClick, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stopClick, true), 60);
    const dir = dx < 0 ? 1 : -1;
    if (act) Actions[act](null, e, dir);
    else goToDay(addDays(S.draft.date, dir * 7));
  });
}
function stopClick(e) { e.stopPropagation(); e.preventDefault(); }

Changes['pick-date'] = (el) => { if (isValidIso(el.value)) { Sheets.closeAll(); return goToDay(el.value); } return undefined; };

/** Frühere Einheiten dieser Übung am selben Gerät. */
function openEntryHistory(entry) {
  const d = S.draft;
  const unit = unitOf(entry.machineId, entry);
  const list = recentPerformances(entry.exerciseId, entry.machineId, d.date, d.editingSessionId || null, 30);
  Sheets.open({
    title: exerciseName(entry.exerciseId, entry),
    subtitle: machineName(entry.machineId, entry),
    body: html`<div class="${cls('hist', list.some((p) => isLongAgo(p.date)) && 'hist--year')}">${list.map((p) => {
      const work = p.sets.filter(isWork);
      const best = unit === 'pin' ? 0 : Math.max(...work.map((s) => calcE1RM(Number(s.weight) || 0, s.reps, s.partials)));
      return html`<div class="hist-row"><span>${fmtDate(p.date, 'short')}</span><span>${setList(work)}</span><span>${best > 0 ? `≈ ${fmtNum(best, 0)}` : ''}</span></div>`;
    })}</div>${unit === 'pin' ? '' : html`<p class="hint" style="margin-top:10px">Rechts: geschätztes Maximum in kg</p>`}`
  });
}

/* ---------- Übungskarte -------------------------------------------------------- */
Actions['toggle-entry'] = (el) => {
  const { i, entry } = entryCtx(el);
  if (!entry) return;
  const topBefore = el.closest('.ex').getBoundingClientRect().top;
  const wasOpen = openIndex(S.draft) === i;
  openEntry(wasOpen ? null : entry);
  Persist.draftSoon();
  renderView('workout');
  // Klappt weiter oben eine andere Übung zu, soll die angetippte unter dem Finger bleiben
  const node = document.getElementById(`entry-${entry.entryId}`);
  if (node && !wasOpen) {
    const bar = $('#appbar').getBoundingClientRect().bottom + 6;
    const box = node.getBoundingClientRect();
    const floor = $('.tabbar').getBoundingClientRect().top - 8;                                    // ganz ins Bild, auch die letzte Satzzeile
    window.scrollBy({ top: box.top - Math.max(bar, Math.min(topBefore, floor - box.height)), behavior: 'auto' });
  }
};

/** Haken an einer zugeklappten Übung: nächsten Satz mit den angezeigten Werten abhaken, ohne sie zu öffnen (Supersätze). */
Actions['quick-set'] = (el) => {
  const { entry } = entryCtx(el);
  if (!entry) return;
  const j = entry.sets.findIndex((s) => !s.completed);
  if (j < 0) return;
  const g = ghostSet(entry, j);
  const bw = entryBwState(entry, S.draft.date);
  if (!nextValues(entry, j, unitOf(entry.machineId, entry), bw.hasBodyKg ? bw.baseKg : null) && !g) {   // noch keine Werte: öffnen und eintippen
    openEntry(entry);
    Persist.draftSoon();
    renderView('workout');
    const field = document.querySelector(`#entry-${CSS.escape(entry.entryId)} [data-set="${j}"] [data-field="weight"]`);
    if (field) field.focus();
    return;
  }
  toggleSet(el, j);
};

Actions['entry-menu'] = async (el) => {
  const { i, entry } = entryCtx(el);
  if (!entry) return;
  const d = S.draft;
  const hasEx = Boolean(Idx.ex(entry.exerciseId));
  const hasMachine = Boolean(Idx.mach(entry.machineId));
  const last = lastPerformance(entry.exerciseId, entry.machineId, d.date, d.editingSessionId || null);
  const choice = await actionSheet({
    title: exerciseName(entry.exerciseId, entry),
    actions: [
      last && { value: 'fill', label: 'Vorwerte übernehmen', icon: 'copy', hint: `Vom ${fmtDate(last.date, 'day')}` },
      last && { value: 'history', label: 'Frühere Einheiten', icon: 'history', hint: '' },
      hasEx && { value: 'swap', label: 'Übung tauschen', icon: 'swap', hint: 'Nur heute' },
      hasEx && { value: 'exercise', label: 'Übung bearbeiten', icon: 'pencil', hint: '' },
      hasMachine && !(Idx.mach(entry.machineId).setupNote) && { value: 'note', label: 'Einstellung notieren', icon: 'sliders', hint: '' },
      hasMachine && { value: 'machine', label: 'Gerät bearbeiten', icon: 'sliders', hint: '' },
      hasEx && { value: 'new-machine', label: 'Neues Gerät anlegen', icon: 'plus' },
      { separator: true },
      { value: 'up', label: 'Nach oben', icon: 'arrow-up', disabled: i === 0 },
      { value: 'down', label: 'Nach unten', icon: 'arrow-down', disabled: i === d.entries.length - 1 },
      { value: 'remove', label: 'Aus dieser Einheit entfernen', icon: 'trash', danger: true }
    ]
  });
  if (!choice) return;
  if (choice === 'fill') fillPrevious(entry);
  else if (choice === 'history') openEntryHistory(entry);
  else if (choice === 'swap') await swapEntryExercise(entry);
  else if (choice === 'exercise') await openEditExercise(entry.exerciseId);
  else if (choice === 'note') await openEditMachine(entry.machineId, { focusNote: true });
  else if (choice === 'machine') await openEditMachine(entry.machineId);
  else if (choice === 'new-machine') {
    const mach = await openCreateMachine(entry.exerciseId);
    if (mach) { setEntryMachine(entry, mach.id); renderView('workout'); }
  } else if (choice === 'up' || choice === 'down') {
    const target = i + (choice === 'up' ? -1 : 1);
    const open = d.entries[openIndex(d)];
    if (open) openEntry(open);                                                   // sonst klappt von selbst eine andere auf
    [d.entries[i], d.entries[target]] = [d.entries[target], d.entries[i]];
    touchDraft();
    renderView('workout');
  } else if (choice === 'remove') {
    const removed = d.entries.splice(i, 1)[0];
    const timer = d.timerStartedAt;
    reconcileTimerAfterUncheck(d);
    touchDraft();
    renderView('workout');
    toast('Übung entfernt', {
      action: { label: 'Rückgängig', run: () => { d.entries.splice(Math.min(i, d.entries.length), 0, removed); resumeTimer(d, timer); touchDraftOf(d); renderView('workout'); } }
    });
  }
};

/** Beim Rückgängigmachen läuft die Trainingszeit von damals weiter, falls das Entfernen sie zurückgesetzt hat. */
function resumeTimer(d, startedAt) {
  if (!startedAt || d.editingSessionId || (Number(d.timerElapsed) || 0) > 0) return;
  d.timerStartedAt = Math.min(startedAt, d.timerStartedAt || startedAt);
}

function setEntryMachine(entry, machineId) {
  entry.machineId = machineId;
  delete entry.machineName;
  delete entry.unit;
  delete entry.bwBaseSnapshot;
  delete entry.bwLegacyRaw;
  // Zeilen nur neu aufbauen, wenn noch nichts eingetragen ist – Eingaben gehen nie verloren
  if (!entryHasInput(entry)) {
    entry.sets = buildSetRows(entry.exerciseId, machineId, entry.targetSets, S.draft.date, S.draft.editingSessionId || null);
  }
  touchDraft();
}

Changes['entry-machine'] = (el) => {
  const { entry } = entryCtx(el);
  if (!entry) return;
  setEntryMachine(entry, el.value);
  renderView('workout');
};

Actions['machine-note'] = (el) => {
  const { entry } = entryCtx(el);
  if (entry) return openEditMachine(entry.machineId, { focusNote: true });
  return undefined;
};

Actions['bw-edit'] = async (el) => {
  const { entry } = entryCtx(el);
  if (!entry) return;
  let saved = false;
  if (entry.machineId && Idx.mach(entry.machineId)) saved = await openEditMachine(entry.machineId);
  else if (entry.exerciseId && Idx.ex(entry.exerciseId)) saved = await openEditExercise(entry.exerciseId);
  if (saved && entry.bwBaseSnapshot) {
    delete entry.bwBaseSnapshot;
    touchDraft();
    renderView('workout');
  }
};

Actions['bw-add-weight'] = () => openCheckinSheet({});

function fillPrevious(entry) {
  const d = S.draft;
  const last = lastPerformance(entry.exerciseId, entry.machineId, d.date, d.editingSessionId || null);
  if (!last || !last.sets.length) { toast('Für dieses Gerät gibt es noch keine Vorwerte.', { type: 'warn' }); return; }
  const before = entry.sets;
  const bw = entryBwState(entry, d.date);
  const bwBase = bw.hasBodyKg ? bw.baseKg : null;
  entry.sets = last.sets.map((p) => ({
    sid: uid('s'),
    weight: bwBase !== null
      ? (Number.isFinite(Number(p.bwExtra)) ? numToInput(p.bwExtra) : '')
      : numToInput(p.weight),
    reps: numToInput(p.reps),
    type: p.type || 'normal',
    partials: Number(p.partials) || 0,
    drops: p.type === 'dropset' ? (p.drops || []).map((x) => ({
      weight: bwBase !== null ? (Number.isFinite(Number(x.bwExtra)) ? numToInput(x.bwExtra) : '') : numToInput(x.weight),
      reps: numToInput(x.reps)
    })) : [],
    completed: false
  }));
  openEntry(entry);
  touchDraft();
  renderView('workout');
  toast('Vorwerte eingetragen. Jetzt Satz für Satz abhaken.', {
    type: 'success',
    action: before.some(setHasInput) ? { label: 'Rückgängig', run: () => { entry.sets = before; touchDraftOf(d); renderView('workout'); } } : null
  });
}

/**
 * Einheit des Geräts wechseln. Gilt auch für frühere Einheiten an diesem Gerät (Zahlen bleiben, nur ihre Bedeutung
 * ändert sich) – deshalb steht das vorher da, statt dass ein versehentlicher Tipp den Verlauf umdeutet.
 */
Actions['toggle-unit'] = async (el) => {
  const { entry } = entryCtx(el);
  const m = entry ? Idx.mach(entry.machineId) : null;
  if (!m) return;
  const prev = m.unit === 'pin' ? 'pin' : 'kg';
  const prevBw = readBwFields(m);
  const used = Idx.perfList(entry.exerciseId, m.id).length;
  const next = await actionSheet({
    title: 'Was steht auf dem Gerät?',
    subtitle: `${m.name}${used ? `. Gilt auch für ${plural(used, 'frühere Einheit', 'frühere Einheiten')}: Die Zahlen bleiben, nur die Einheit ändert sich.` : ''}`,
    actions: [
      { value: 'kg', label: 'Kilogramm', hint: '', selected: prev === 'kg' },
      { value: 'pin', label: 'Pin-Stufen', hint: 'Stufe am Gewichtsblock', selected: prev === 'pin' }
    ]
  });
  if (!next || next === prev || changedInOtherWindow()) return;
  updateMachine(m.id, { unit: next });
  haptic();
  renderView('workout');
  toast(`${m.name}: jetzt in ${unitLabel(next)}`, { type: 'success', action: { label: 'Rückgängig', run: () => {
    if (changedInOtherWindow()) return;
    updateMachine(m.id, prevBw ? { unit: prev, bodyweight: prevBw.enabled, bwPct: prevBw.pct, bwClothingKg: prevBw.clothingKg, bwBelt: prevBw.belt } : { unit: prev });
    renderView();
  } } });
};

async function swapEntryExercise(entry) {
  const d = S.draft;
  const newId = await pickExercise({
    title: 'Übung tauschen',
    intro: `„${exerciseName(entry.exerciseId, entry)}“ nur für diese Einheit ersetzen. Der Trainingsplan bleibt unverändert.`,
    currentId: entry.exerciseId,
    allowCreate: true
  });
  if (!newId || newId === entry.exerciseId || !Idx.ex(newId)) return;
  if (entryHasInput(entry)) {
    const ok = await confirmDialog({
      title: 'Eingetragene Sätze ersetzen?',
      iconName: 'swap',
      message: 'Für diese Übung sind bereits Werte eingetragen. Beim Tauschen werden sie durch leere Sätze der neuen Übung ersetzt.',
      confirmLabel: 'Übung tauschen'
    });
    if (!ok) return;
  }
  const fresh = newDraftEntry(newId, { targetSets: entry.targetSets || 2, date: d.date, excludeSessionId: d.editingSessionId || null });
  Object.assign(entry, { exerciseId: fresh.exerciseId, labelOverride: fresh.labelOverride, machineId: fresh.machineId, sets: fresh.sets });
  openEntry(entry);
  delete entry.exerciseName;
  delete entry.bwBaseSnapshot;                                     // Körpergewicht der alten Übung gilt für die neue nicht
  delete entry.bwLegacyRaw;
  delete entry.machineName;
  delete entry.unit;
  touchDraft();
  renderView('workout');
  toast(`Getauscht: ${exerciseName(newId)}`, { type: 'success' });
}

/* ---------- Sätze --------------------------------------------------------------- */
Inputs['set-field'] = (el) => {
  const { set } = entryCtx(el);
  if (!set) return;
  set[el.dataset.field] = el.value;
  touchDraft();
  renderWorkoutSoon();
};
// Haken ohne gültige Werte ergibt keinen Sinn. Geprüft wird erst beim Verlassen des Felds: Wer eine Zahl löscht und
// neu tippt, behält Haken und Trainingszeit.
Changes['set-field'] = (el) => {
  const { entry, set } = entryCtx(el);
  if (!entry || !set || !set.completed) return;
  const bw = entryBwState(entry, S.draft && S.draft.date);
  if (cleanDraftSet(set, bw.hasBodyKg ? bw.baseKg : null)) return;
  uncompleteSet(set);
  reconcileTimerAfterUncheck();
  touchDraft();
  renderWorkoutSoon();
};

Inputs['drop-field'] = (el) => {
  const { set, k } = entryCtx(el);
  if (!set || !set.drops || !set.drops[k]) return;
  set.drops[k][el.dataset.field] = el.value;
  touchDraft();
  renderWorkoutSoon();
};

Actions['set-next'] = (el) => {
  const row = el.closest('.set-row');
  const next = row && row.querySelector('[data-field="reps"]');
  if (next) next.focus();
};
Actions['set-done'] = (el) => {
  const { set } = entryCtx(el);
  // Enter bzw. „Fertig“ auf der Tastatur: nur abhaken, wenn in der Zeile etwas eingetippt wurde. In einer
  // unberührten Zeile schließt die Taste nur die Tastatur – Vorwerte übernimmt allein der Haken-Knopf.
  const typed = set && (String(set.weight ?? '').trim() !== '' || String(set.reps ?? '').trim() !== '');
  if (set && !set.completed && typed) toggleSet(el);
  else blurActive();
};

function toggleSet(el, quickJ = null) {
  const ctx = entryCtx(el);
  const { i, entry } = ctx;
  const j = quickJ === null ? ctx.j : quickJ;
  const set = entry ? entry.sets[j] : null;
  if (!entry || !set) return;
  const d = S.draft;
  const workSetsOf = (ent) => ent.sets.filter((s) => s.type !== 'warmup');
  const wasAllDone = workSetsOf(entry).length > 0 && workSetsOf(entry).every((s) => s.completed);

  let checkedPr = null;
  if (!set.completed) {
    const res = completeSet(entry, j);
    if (!res.ok) {
      haptic('warn');
      const row = el.closest('.set');
      const field = row && row.querySelector(`[data-field="${res.missing}"]`);
      if (quickJ !== null) focusSetField({ i, j, missing: res.missing });
      if (row) { row.classList.remove('is-shaking'); void row.offsetWidth; row.classList.add('is-shaking'); }
      if (field) field.focus();
      const load = unitOf(entry.machineId, entry) === 'pin' ? 'die Pin-Stufe' : 'das Gewicht';
      const what = res.missing === 'weight' ? load[0].toUpperCase() + load.slice(1) : 'Die Wiederholungszahl';
      toast(res.invalid
        ? `${what} kann so nicht stimmen. Bitte korrigieren.`
        : `Bitte zuerst ${res.missing === 'weight' ? load : 'die Wiederholungen'} eintragen.`, { type: 'warn' });
      return;
    }
    if (d.date === todayIso() && !d.editingSessionId && !d.timerStartedAt && !(d.timerElapsed > 0) && !isRestView(d)) {
      d.timerStartedAt = Date.now();
      syncTimerInterval();
    } else if (d.timerIdle && !d.editingSessionId && !d.timerStartedAt && d.date === todayIso()) {
      if ((Number(d.timerElapsed) || 0) < MAX_TIMER_SEC) d.timerStartedAt = Date.now();      // nach langer Lücke geht es weiter
      delete d.timerIdle;
      syncTimerInterval();
    }
    const bw = entryBwState(entry, d.date);
    const bwBase = bw.hasBodyKg ? bw.baseKg : null;
    // gefeiert wird nur, was heute noch kein anderer abgehakter Satz dieser Übung geschafft hat (egal in welcher Reihenfolge)
    checkedPr = detectSetPR({
      sessions: S.sessions,
      exerciseId: entry.exerciseId,
      machineId: entry.machineId,
      set: effectiveDraftSet(set, bwBase),
      ...draftPrScope(),
      earlierSets: draftSiblingSets(entry, true).map((x) => effectiveDraftSet(x, bwBase))
    });
    haptic(checkedPr && checkedPr.isPR ? 'success' : 'tap');
  } else {
    uncompleteSet(set);
    reconcileTimerAfterUncheck(d);
  }
  keepSinceSet(d);
  blurActive();

  const nowAllDone = workSetsOf(entry).length > 0 && workSetsOf(entry).every((s) => s.completed);
  const advance = !wasAllDone && nowAllDone && !d.editingSessionId;
  // Fertig: die nächste Übung mit offenen Sätzen aufklappen (erst dahinter suchen, dann von vorn)
  const target = advance ? [...d.entries.slice(i + 1), ...d.entries.slice(0, i)].find(entryOpen) || null : null;
  if (advance) { if (quickJ === null || !target) openEntry(target); haptic('success'); }

  touchDraft();
  Persist.draftNow();
  renderView('workout');

  if (quickJ !== null && set.completed) {
    const bw = entryBwState(entry, d.date);
    toast(`${exerciseName(entry.exerciseId, entry)}: ${setsLine([set], unitOf(entry.machineId, entry), bw.hasBodyKg ? bw.baseKg : null)}${checkedPr && checkedPr.isPR ? ' · Bestwert' : ''}`, { type: 'success', duration: 5000, action: { label: 'Rückgängig', run: () => {
      uncompleteSet(set); reconcileTimerAfterUncheck(d); keepSinceSet(d); touchDraftOf(d); renderView('workout');
    } } });
  } else if (advance) {
    setTimeout(() => {
      const node = target ? document.getElementById(`entry-${target.entryId}`) : $('.workout-actions');
      if (!node) return;
      const r = node.getBoundingClientRect();
      const bar = $('#appbar').getBoundingClientRect().bottom;
      if (target && r.top >= bar && r.bottom <= window.innerHeight - 70) return;      // schon ganz zu sehen
      node.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: target ? 'start' : 'center' });
    }, 180);
  }
}
Actions['set-toggle'] = (el) => toggleSet(el);

Actions['set-partials'] = (el) => {
  const { j, entry, set } = entryCtx(el);
  if (!entry || !set) return;
  const ghost = ghostSet(entry, j);
  const ghostP = ghostPartials(set, ghost);
  // Erster Tipp auf die graue Vorschau übernimmt genau den Vorwert, danach wird hochgezählt
  if (set.partials === null || set.partials === undefined) set.partials = ghostP > 0 ? clamp(ghostP, 0, 5) : 1;
  else set.partials = (Number(set.partials) + 1) % 6;
  haptic();
  touchDraft();
  renderView('workout');
};

Actions['set-menu'] = async (el) => {
  const { j, entry, set } = entryCtx(el);
  if (!entry || !set) return;
  const d = S.draft;
  const choice = await actionSheet({
    title: set.type === 'warmup' ? 'Aufwärmsatz' : `Satz ${entry.sets.slice(0, j + 1).filter(isWork).length}`,
    subtitle: 'Part. sind Teilwiederholungen',
    actions: [
      { value: 'type:normal', label: 'Arbeitssatz', icon: 'dumbbell', selected: set.type === 'normal', hint: '' },
      { value: 'type:warmup', label: 'Aufwärmsatz', icon: 'bolt', selected: set.type === 'warmup', hint: 'Zählt nicht mit' },
      { value: 'type:dropset', label: 'Dropsatz', icon: 'arrow-down', selected: set.type === 'dropset', hint: '' },
      { separator: true },
      { value: 'copy', label: 'Nach unten kopieren', icon: 'copy', hint: '' },
      { value: 'remove', label: 'Satz entfernen', icon: 'trash', danger: true }
    ]
  });
  if (!choice) return;
  if (choice.startsWith('type:')) {
    set.type = choice.slice(5);
    if (set.type === 'dropset' && (!set.drops || !set.drops.length)) set.drops = [{ weight: '', reps: '' }];
    touchDraft();
    renderView('workout');
  } else if (choice === 'copy') {
    copySetDown(entry, j);
  } else if (choice === 'remove') {
    const removed = entry.sets.splice(j, 1)[0];
    const timer = d.timerStartedAt;
    reconcileTimerAfterUncheck(d);
    touchDraft();
    renderView('workout');
    toast('Satz entfernt', {
      action: { label: 'Rückgängig', run: () => { entry.sets.splice(Math.min(j, entry.sets.length), 0, removed); resumeTimer(d, timer); touchDraftOf(d); renderView('workout'); } }
    });
  }
};

function copySetDown(entry, j) {
  const cur = entry.sets[j];
  const ghost = ghostSet(entry, j);
  const bodyweight = entryBwState(entry, S.draft.date).hasBodyKg;
  // Ist im aktuellen Satz nichts getippt, wird der graue Vorwert kopiert (bei Körpergewicht nur das Zusatzgewicht)
  const load = (g) => (!g ? '' : !bodyweight ? numToInput(g.weight) : Number.isFinite(Number(g.bwExtra)) ? numToInput(g.bwExtra) : '');
  const weight = cur.weight !== '' ? cur.weight : load(ghost);
  const reps = cur.reps !== '' ? cur.reps : (ghost ? numToInput(ghost.reps) : '');
  const partials = cur.partials !== null && cur.partials !== undefined ? cur.partials : (ghost ? ghostPartials(cur, ghost) : null);
  const drops = cur.type === 'dropset' ? (cur.drops || []).map((x, k) => {
    const g = ghost && ghost.drops && ghost.drops[k];
    return { ...x, weight: x.weight !== '' ? x.weight : load(g), reps: x.reps !== '' ? x.reps : (g ? numToInput(g.reps) : '') };
  }) : [];
  const d = S.draft;
  const before = entry.sets.slice();
  if (j + 1 < entry.sets.length) {
    // Der Satztyp darunter bleibt: Ein kopierter Aufwärmsatz macht aus dem Arbeitssatz keinen Aufwärmsatz
    const next = { ...entry.sets[j + 1], weight, reps, partials, completed: false };
    delete next.at;
    if (cur.type === 'dropset') Object.assign(next, { type: 'dropset', drops });
    entry.sets[j + 1] = next;
    reconcileTimerAfterUncheck();
  } else {
    entry.sets.push({ sid: uid('s'), weight, reps, type: cur.type || 'normal', partials, drops, completed: false });
  }
  touchDraft();
  renderView('workout');
  toast('Satz nach unten kopiert', { type: 'success', action: { label: 'Rückgängig', run: () => { entry.sets = before; touchDraftOf(d); renderView('workout'); } } });
}

Actions['add-set'] = (el) => {
  const { entry } = entryCtx(el);
  if (!entry) return;
  const last = lastPerformance(entry.exerciseId, entry.machineId, S.draft.date, S.draft.editingSessionId || null);
  const prevWork = last ? last.sets.filter((s) => s.type !== 'warmup') : [];
  const workCount = entry.sets.filter((s) => s.type !== 'warmup').length;
  const ghost = prevWork[workCount] || null;
  entry.sets.push(newDraftSet(ghost ? ghost.type : 'normal', ghost && ghost.type === 'dropset' ? (ghost.drops || []).length : 0));
  haptic();
  touchDraft();
  renderView('workout');
};

Actions['drop-add'] = (el) => {
  const { set } = entryCtx(el);
  if (!set) return;
  if (!Array.isArray(set.drops)) set.drops = [];
  set.drops.push({ weight: '', reps: '' });
  touchDraft();
  renderView('workout');
};
Actions['drop-remove'] = (el) => {
  const { set, k } = entryCtx(el);
  if (!set || !Array.isArray(set.drops)) return;
  blurActive();                                                             // sonst behält das Feld seinen Text und zeigt ihn an der nachgerückten Stufe
  const removed = set.drops.splice(k, 1)[0];
  const d = S.draft;
  touchDraft();
  renderView('workout');
  toast('Drop-Stufe entfernt', { action: { label: 'Rückgängig', run: () => { set.drops.splice(Math.min(k, set.drops.length), 0, removed); touchDraftOf(d); renderView('workout'); } } });
};

/* ---------- Einheit: hinzufügen, abschließen, zurücksetzen ---------------------- */
Actions['add-exercise'] = async () => {
  const d = S.draft;
  const exId = await pickExercise({ title: 'Übung hinzufügen', allowCreate: true });
  if (!exId || !Idx.ex(exId) || S.draft !== d) return;
  const entry = newDraftEntry(exId, { targetSets: 2, date: d.date, excludeSessionId: d.editingSessionId || null });
  d.entries.push(entry);
  openEntry(entry);
  touchDraft();
  renderView('workout');
  requestAnimationFrame(() => {
    const card = document.getElementById(`entry-${entry.entryId}`);
    if (card) card.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  });
};

/**
 * Abschließen. Neu: Sätze, die ausgefüllt, aber nicht abgehakt sind, werden
 * nicht mehr stillschweigend mitgespeichert – die App fragt nach.
 */
/** Zu einer Zeile springen und das betroffene Feld markieren (z. B. unvollständige Zeile beim Abschließen). */
function focusSetField({ i, j, missing, drop }) {
  const d = S.draft;
  const entry = d && d.entries[i];
  if (!entry) return;
  if (openIndex(d) !== i) { openEntry(entry); renderView('workout'); }
  setTimeout(() => {
    const row = document.querySelector(`#entry-${CSS.escape(entry.entryId)} [data-set="${j}"]`);
    if (!row) return;
    row.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    row.classList.remove('is-shaking'); void row.offsetWidth; row.classList.add('is-shaking');
    const field = row.querySelector(`${drop >= 0 ? `[data-drop="${drop}"] ` : ''}[data-field="${missing}"]`);
    if (field) field.focus({ preventScroll: true });
  }, 120);
}

async function finishFlow({ silentScroll = false } = {}) {
  const d = S.draft;
  if (!d) return false;
  blurActive();
  const counts = draftSetCounts(d);
  // Zeilen mit Eingaben, die so nicht speicherbar sind: mit grauem Vorwert ergänzbar oder wirklich unvollständig
  const pending = pendingRows(d);
  const blockers = pending.filter((p) => p.kind === 'incomplete');
  const ghostable = pending.filter((p) => p.kind === 'ghostable');
  const totalUnchecked = counts.totalUnchecked + ghostable.filter((p) => !p.valid).length;
  const valid = counts.totalChecked + totalUnchecked;
  const hasAnySavable = valid > 0;
  const split = splitById(d.splitId);
  const restDay = Boolean((split && split.isRest) || d.isRest);
  let mode = 'all';

  if (blockers.length) {
    const one = blockers.length === 1;
    const choice = await choiceDialog({
      title: `${plural(blockers.length, 'Zeile ist', 'Zeilen sind')} unvollständig`,
      iconName: 'alert',
      message: blockers.every((p) => p.drop >= 0)
        ? 'In einer Drop-Stufe fehlt eine Zahl, oder sie ist nicht lesbar. So kann sie nicht gespeichert werden.'
        : one
        ? 'In einer Zeile fehlt eine Zahl, oder sie ist nicht lesbar. So kann sie nicht gespeichert werden.'
        : 'In diesen Zeilen fehlt eine Zahl, oder sie ist nicht lesbar. So können sie nicht gespeichert werden.',
      options: [
        { value: 'back', label: 'Zurück und ergänzen', kind: 'primary' },
        { value: 'skip', label: one ? 'Ohne diese Zeile speichern' : 'Ohne diese Zeilen speichern', kind: 'soft' }
      ]
    });
    if (choice !== 'skip') {
      if (choice === 'back') focusSetField(blockers[0]);
      return false;
    }
  }

  if (d.date > todayIso()) {
    const ok = await confirmDialog({
      title: 'Datum liegt in der Zukunft',
      iconName: 'calendar',
      message: `Du trägst gerade für ${fmtDate(d.date, 'long')} ein. Trotzdem speichern?`,
      confirmLabel: 'Trotzdem speichern'
    });
    if (!ok) return false;
  }

  let skipKind = null;
  if (!hasAnySavable) {
    if (!restDay && !d.editingSessionId) {
      // Trainingstag ohne einen einzigen gültigen Satz: bewusst ausgelassen oder krank?
      const choice = await choiceDialog({
        title: 'Kein Training eingetragen',
        iconName: 'calendar',
        message: `Für ${fmtDate(d.date, 'day')} ist kein gültiger Satz eingetragen. Wie soll der Tag im Kalender stehen?`,
        options: [
          { value: 'skip', label: 'Skip, heute kein Training', kind: 'soft' },
          { value: 'sick', label: 'Krank', kind: 'soft' },
          { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
        ]
      });
      if (choice !== 'skip' && choice !== 'sick') return false;
      skipKind = choice;
    } else if (!restDay) {
      const ok = await confirmDialog({
        title: 'Tag ohne Sätze abhaken?',
        iconName: 'check-circle',
        message: `Es sind noch keine Sätze eingetragen. ${fmtDate(d.date, 'day')} wird dann ohne Training als erledigt markiert.`,
        confirmLabel: 'Trotzdem abhaken'
      });
      if (!ok) return false;
    }
  } else if (totalUnchecked > 0) {
    const allLabel = valid === 1 ? 'Diesen Satz speichern' : 'Alle Sätze speichern';
    const options = counts.totalChecked > 0
      ? [
        { value: 'all', label: allLabel, kind: 'primary' },
        { value: 'checked', label: counts.totalChecked === 1 ? 'Nur den abgehakten Satz speichern' : `Nur die ${counts.totalChecked} abgehakten speichern`, kind: 'soft' },
        { value: 'cancel', label: 'Zurück zum Training', kind: 'ghost' }
      ]
      : [
        { value: 'all', label: allLabel, kind: 'primary' },
        { value: 'cancel', label: 'Zurück zum Training', kind: 'ghost' }
      ];
    const choice = await choiceDialog({
      title: counts.totalChecked > 0 ? `${plural(totalUnchecked, 'Satz ist', 'Sätze sind')} nicht abgehakt` : 'Kein Satz ist abgehakt',
      iconName: 'flag',
      message: counts.totalChecked > 0
        ? (totalUnchecked === 1
          ? 'Dieser Satz ist ausgefüllt, aber nicht als erledigt markiert. Soll er mitgespeichert werden?'
          : 'Diese Sätze sind ausgefüllt, aber nicht als erledigt markiert. Sollen sie mitgespeichert werden?')
        : (valid === 1
          ? 'Ein Satz ist ausgefüllt, aber nicht abgehakt. Trotzdem als erledigt speichern?'
          : `Es sind ${valid} Sätze ausgefüllt, aber keiner ist abgehakt. Wirklich alle als erledigt speichern?`),
      details: ghostable.length ? html`<p class="hint" style="margin:-8px 0 20px">Wo nur eine Angabe eingetragen ist, wird die andere mit dem grau angezeigten Vorwert ergänzt.</p>` : null,
      options
    });
    if (!choice || choice === 'cancel') return false;
    mode = choice;
  }
  const before = d.editingSessionId ? null : structuredClone(d);             // für „Rückgängig“ gleich nach dem Abschließen
  // „Alle speichern“: fehlende Angabe wie beim Abhaken mit dem Vorwert ergänzen
  if (mode === 'all') for (const p of ghostable) completeSet(p.entry, p.j);

  const wasEdit = Boolean(d.editingSessionId);
  const rec = finishDraft(mode, skipKind);
  if (!rec) return false;
  requestPersistence();
  haptic('success');
  renderView('workout');
  if (!silentScroll) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  syncTimerInterval();
  if (rec.skipKind) toast(SKIP_META[rec.skipKind].toast, { type: rec.skipKind === 'skip' ? 'warn' : 'success', duration: 5000 });
  else if (rec.isRestDay) toast(`${fmtDate(rec.date, 'day')} abgehakt`, { type: 'success' });
  else {
    const sum = sessionSummary(rec);
    const warmupCount = rec.entries.reduce((n, e) => n + e.sets.filter((s) => s.type === 'warmup' && Number(s.reps) > 0).length, 0);
    const setLabel = sum.sets > 0
      ? (!wasEdit && counts.total > sum.sets ? `${sum.sets} von ${counts.total} Sätzen` : plural(sum.sets, 'Satz', 'Sätze'))
      : (warmupCount > 0 ? plural(warmupCount, 'Aufwärmsatz', 'Aufwärmsätze') : 'ohne Werte abgehakt');
    const durInfo = rec.duration > 0 ? ` · ${fmtDurationShort(rec.duration).replace(/ /g, '\u00a0')}` : '';
    toast(`${wasEdit ? 'Geändert' : 'Abgeschlossen'} · ${setLabel.replace(/^(\d+) (?=\S+$)/, '$1\u00a0')}${durInfo}`, { type: 'success', duration: 7500, ...(before ? { action: { label: 'Rückgängig', run: () => undoFinish(rec, before) } } : {}) });
  }
  return true;
}
/** Aus Versehen abgeschlossen: Einheit wieder weg, das Training geht mit allen offenen Sätzen und laufender Zeit weiter. */
function undoFinish(rec, before) {
  removeSession(rec.id);
  S.drafts[draftKey(before.date, before.splitId)] = before;
  openDay(before.date, before.splitId || null);
  Persist.draftNow();
  renderView();
}
Actions['finish'] = () => finishFlow();

Actions['discard-edits'] = () => {
  const d = S.draft;
  const sess = d && d.editingSessionId ? S.sessions.find((s) => s.id === d.editingSessionId) : null;
  if (!sess) return;
  S.draft = draftFromSession(sess);
  Persist.draftNow();
  renderView('workout');
  toast('Änderungen verworfen');
};

Actions['reset-draft'] = async () => {
  const d = S.draft;
  if (!d || d.editingSessionId) return;
  const ok = await confirmDialog({
    title: 'Eingaben zurücksetzen?',
    iconName: 'undo',
    danger: true,
    message: `Alle Eingaben für ${fmtDate(d.date, 'day')} werden verworfen und der Tag wird neu aus dem Plan aufgebaut.`,
    confirmLabel: 'Zurücksetzen'
  });
  if (!ok) return;
  delete S.drafts[draftKey(d.date, d.splitId)];
  S.draft = buildDraftForSplit(d.splitId, d.date);
  Persist.draftNow();
  renderView('workout');
  toast('Eingaben zurückgesetzt');
};

export function deleteSessionWithUndo(sessionId, after = null) {
  const sess = removeSession(sessionId);
  if (!sess) return;
  if (S.draft && S.draft.editingSessionId === sessionId) { openDay(sess.date); Persist.draftNow(); }
  renderView();
  if (after) after();
  toast(sess.skipKind ? 'Markierung entfernt' : sess.isRestDay ? 'Haken entfernt' : 'Einheit gelöscht', {
    action: {
      label: 'Rückgängig',
      run: () => {
        upsertSession(sess);
        if (S.draft && !S.draft.touched && !S.draft.editingSessionId && S.draft.date === sess.date) { openDay(sess.date); Persist.draftNow(); }
        renderView();
      }
    }
  });
}

Actions['rest-unlog'] = () => {
  const d = S.draft;
  if (d && d.editingSessionId) deleteSessionWithUndo(d.editingSessionId);
};

Actions['saved-menu'] = async () => {
  const d = S.draft;
  if (!d || !d.editingSessionId) return;
  const choice = await actionSheet({
    title: fmtDate(d.date, 'full'),
    subtitle: shortSplitName(d.splitName),
    actions: [
      { value: 'duration', label: d.duration > 0 ? `Trainingszeit ändern (${fmtDurationShort(d.duration)})` : 'Trainingszeit nachtragen', icon: 'history' },
      { value: 'another', label: 'Weitere Einheit an diesem Tag', icon: 'plus',
        hint: startedDraftFor(d.date, d.splitId) ? 'Öffnet den bereits angefangenen Entwurf für diesen Tag' : 'Legt einen zweiten, leeren Entwurf für denselben Tag an' },
      { value: 'delete', label: 'Diese Einheit löschen', icon: 'trash', danger: true }
    ]
  });
  if (choice === 'duration') {
    await editSavedDuration(d);
  } else if (choice === 'another') {
    if (!(await guardUnsaved())) return;
    const split = splitById(d.splitId) || splitForDate(d.date);
    const splitId = split ? split.id : '';
    const started = startedDraftFor(d.date, splitId);   // schon angefangen? Dann dort weitermachen statt überschreiben
    if (started) S.draft = started;
    else if (!split || split.isRest) openFreeDay(d.date, true);
    else S.draft = buildDraftForSplit(splitId, d.date);
    Persist.draftNow();
    renderView('workout');
    window.scrollTo({ top: 0 });
    toast(started ? 'Angefangener Entwurf für diesen Tag geöffnet' : 'Neuer Entwurf für diesen Tag');
  } else if (choice === 'delete') {
    deleteSessionWithUndo(d.editingSessionId);
  }
};
