/* Ansicht Training. */

import { DAY_MS, MAX_TIMER_SEC, WEEKDAYS_SHORT, SET_TYPE_NAMES, SKIP_META } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, parseIso, isValidIso, addDays, mondayOf, isoWeek, fmtDate, relativeDay,
  fmtWeekRange, fmtNum, numToInput, parseNum, clamp, plural, uid, clone, debounce, prefersReducedMotion, haptic,
  ringSvg, patch
} from './utils.js';
import { Storage } from './storage.js';
import {
  isWorkoutSession, unitLabel, readBwFields, calcBodyweightTotal, fmtTimer, fmtDurationShort, fmtDurationText,
  shortSplitName, detectSetPR
} from './workout-math.js';
import { triggerPrBurst } from './ui-motion.js';
import {
  splitById, splitForDate, splitChipLabels, exerciseName, machineName, unitOf, categoryOf, fmtLoad, entryBwState,
  effectiveDraftSet, fmtSetShort, sessionSummary, lastPerformance, draftKey, newDraftSet, buildSetRows,
  newDraftEntry, buildDraftForSplit, draftFromSession, startedDraftFor, openDay, touchDraftOf, draftElapsedSec,
  syncTimerInterval, reconcileTimerAfterUncheck, touchDraft, hasUnsavedEdits, ghostSet, completeSet, uncompleteSet,
  cleanDraftSet, draftSetCounts, pendingRows, upsertSession, removeSession, finishDraft
} from './training-logic.js';
import { S, Idx, setHasInput, entryHasInput, Persist } from './state.js';
import { updateMachine } from './plan-logic.js';
import { toast, confirmDialog, actionSheet, formSheet, renderView, emptyState } from './ui.js';
import { Actions, Changes, Inputs, Views } from './registry.js';
import {
  choiceDialog, pickExercise, openEditExercise, openCreateMachine, openEditMachine
} from './dialogs.js';
import { App } from './view-data.js';
import { Nutri } from './nutrition-store.js';
import { openCheckinSheet } from './view-body.js';
import { requestPersistence } from './app.js';
import { savedWorkSets } from './view-recap.js';

/* ==========================================================================
   07 · TRAINING
   Wochenleiste · Trainingstag-Auswahl · Übungskarten · Satz-Zeilen
   ========================================================================== */

const isRestView = (d) => {
  const split = splitById(d.splitId);
  return Boolean((d.isRest || (split && split.isRest)) && d.entries.length === 0);
};

Views.workout = {
  header() {
    const d = S.draft;
    if (!d) return {};
    const counts = draftSetCounts(d);
    const offToday = d.date !== todayIso();
    return {
      title: 'Training',
      actions: offToday ? html`<button type="button" class="pill-btn pill-btn--accent" data-act="go-today">${icon('undo')}Heute</button>` : '',
      progress: counts.total > 0 ? counts.checked / counts.total : null
    };
  },

  render() {
    if (!S.draft) return;
    patch($('#view-workout'), workoutMarkup());
  }
};

const renderWorkoutSoon = debounce(() => { if (S.ui.tab === 'workout') renderView('workout'); }, 140);

/* ---------- Markup ------------------------------------------------------------ */
function workoutMarkup() {
  const d = S.draft;
  const date = d.date;
  const today = todayIso();
  const monday = mondayOf(date);
  const labels = splitChipLabels();
  const logsToday = Idx.sessionsOn(date);
  const loggedSplitIds = new Set(logsToday.map((s) => s.splitId));
  const counts = draftSetCounts(d);
  const rest = isRestView(d);
  const saved = Boolean(d.editingSessionId);

  const days = WEEKDAYS_SHORT.map((wd, i) => {
    const iso = addDays(monday, i);
    const logs = Idx.sessionsOn(iso);
    const hasWorkout = logs.some(isWorkoutSession);
    const hasRest = logs.length > 0 && !hasWorkout;
    const skipKindOfDay = hasRest ? (logs.find((x) => x.skipKind) || {}).skipKind || null : null;
    const hasDraft = !logs.length && Object.keys(S.drafts).some((k) => k.startsWith(`${iso}_`));
    const state = hasWorkout ? 'Training gespeichert' : skipKindOfDay ? SKIP_META[skipKindOfDay].label : hasRest ? 'Pausentag abgehakt' : hasDraft ? 'Entwurf begonnen' : '';
    return html`
      <button type="button" class="${cls('day', iso === date && 'is-selected', iso === today && 'is-today')}"
              data-act="pick-day" data-date="${iso}" aria-pressed="${iso === date ? 'true' : 'false'}"
              aria-label="${fmtDate(iso, 'full')}${iso === today ? ', heute' : ''}${state ? ', ' + state : ''}">
        <span class="day-wd">${wd}</span>
        <span class="day-num num">${parseIso(iso).getDate()}</span>
        <span class="${cls('day-mark', hasWorkout && 'is-workout', hasRest && !skipKindOfDay && 'is-rest', skipKindOfDay && `is-${skipKindOfDay}`, hasDraft && 'is-draft')}"></span>
      </button>`;
  });

  const chips = S.splits.map((s) => html`
    <button type="button" class="${cls('chip', s.id === d.splitId && 'is-active')}" data-act="pick-split" data-id="${s.id}"
            aria-pressed="${s.id === d.splitId ? 'true' : 'false'}">
      ${s.isRest ? icon('moon') : ''}<span>${labels.get(s.id)}</span>${loggedSplitIds.has(s.id) ? icon('check', 'chip-check') : ''}
    </button>`);

  const rel = relativeDay(date);
  const split = splitById(d.splitId);
  const title = rest ? 'Pausentag' : shortSplitName(saved ? d.splitName : (split ? split.name : d.splitName));
  const statusBadge = saved
    ? (d.editDirty ? html`<span class="badge badge--warn">Ungespeichert</span>` : html`<span class="badge badge--accent">${icon('check')}Gespeichert</span>`)
    : (d.touched ? html`<span class="badge">Entwurf</span>` : '');

  const storageNotice = Storage.mode === 'idb' ? '' : html`
    <div class="notice notice--warn">
      ${icon('alert')}
      <div class="notice-text">
        <b>${Storage.mode === 'memory' ? 'Speichern ist gerade nicht möglich' : 'Die Datenbank ist gerade nicht erreichbar'}</b>
        <span>${Storage.mode === 'memory'
          ? 'Dieser Browser erlaubt kein Speichern – Eingaben gehen beim Schließen verloren.'
          : 'Es wird ein Ersatzspeicher genutzt. Falls hier deine bisherigen Einheiten fehlen: App ganz schließen und neu öffnen – deine Daten sind nicht gelöscht.'}</span>
      </div>
    </div>`;

  const iosTabNotice = iosTabHintDue() ? html`
    <div class="notice notice--warn ios-hint" data-key="ios-tab-hint">
      ${icon('alert')}
      <div class="notice-text"><b>Safari kann diese Daten löschen</b><span>Nach 7 Tagen ohne Besuch entfernt Safari Website-Daten. Leg IRONLOG auf den Home-Bildschirm oder sichere regelmäßig ein Backup.</span></div>
      <button type="button" class="btn btn--sm btn--soft" data-act="install-help">Anleitung</button>
      <button type="button" class="icon-btn" data-act="ios-hint-dismiss" aria-label="Hinweis schließen">${icon('x')}</button>
    </div>` : '';

  syncTimerInterval();
  const elapsedSec = draftElapsedSec(d);
  const timerRunning = Boolean(d.timerStartedAt);
  const timerPaused = !timerRunning && elapsedSec > 0;
  const savedDur = saved ? (Number(d.duration) || 0) : 0;
  const hasCompletedSets = d.entries.some((e) => e.sets.some((s) => s.completed));
  const showTimer = !rest && (!saved || hasCompletedSets);

  const timerBtn = showTimer ? (saved ? html`
            <button type="button" class="workout-timer is-saved num" data-act="timer-menu"
                    aria-label="${savedDur > 0 ? `Gespeicherte Trainingszeit: ${fmtDurationText(savedDur)}. Tippen zum Anpassen` : 'Trainingszeit nachtragen'}">
              ${icon('history')}
              <span>${savedDur > 0 ? fmtTimer(savedDur) : 'Zeit +'}</span>
            </button>` : html`
            <button type="button" class="${cls('workout-timer num', timerRunning && 'is-running', timerPaused && 'is-paused')}"
                    data-act="timer-menu" aria-label="Trainings-Timer: ${fmtTimer(elapsedSec)}. Tippen zum Steuern">
              <span class="workout-timer-dot" aria-hidden="true"></span>
              <span data-workout-timer>${fmtTimer(elapsedSec)}</span>
            </button>`) : '';

  return html`
    ${storageNotice}
    ${iosTabNotice}
    <div class="weeknav">
      <div class="weekbar">
        <div class="weekbar-label">
          <b>KW ${isoWeek(date)}</b>
          <span class="num">${fmtWeekRange(monday)}</span>
        </div>
        <div class="weekbar-nav">
          <button type="button" class="icon-btn" data-act="week-shift" data-dir="-1" aria-label="Vorherige Woche">${icon('chevron-left')}</button>
          <button type="button" class="icon-btn" data-act="week-shift" data-dir="1" aria-label="Nächste Woche">${icon('chevron-right')}</button>
          <span class="icon-btn datepick">
            ${icon('calendar')}
            <input type="date" class="datepick-input" value="${date}" data-change="pick-date" data-act="open-picker" aria-label="Datum wählen">
          </span>
        </div>
      </div>
      <div class="days" role="group" aria-label="Tag auswählen">${days}</div>
      <div class="chips" id="split-chips" role="group" aria-label="Trainingstag auswählen">${chips}</div>
    </div>

    <div class="session-head">
      <div class="session-titles">
        <p class="overline">${rel ? `${rel} · ` : ''}${fmtDate(date, 'full').replace(/(\d\.) /g, '$1\u00a0')}${saved && savedDur > 0 ? ` · ${fmtDurationShort(savedDur)}` : ''}</p>
        <h2 class="session-title"><span>${title}</span>${statusBadge}</h2>
        ${showTimer ? html`<div class="session-meta">${timerBtn}</div>` : ''}
      </div>
      ${counts.total > 0 ? html`
        <div class="session-figure" role="img" aria-label="${counts.checked} von ${counts.total} Sätzen abgehakt">
          ${raw(ringSvg(counts.checked / counts.total, 72, 7))}
          <span class="session-figure-text"><b class="num">${counts.checked}</b><span class="num">von ${counts.total}</span></span>
        </div>` : ''}
    </div>

    ${saved && d.editDirty ? html`
      <div class="notice notice--warn" data-key="edit-notice">
        ${icon('alert')}
        <div class="notice-text"><b>Ungespeicherte Änderungen</b><span>Speichere unten oder verwirf die Änderungen.</span></div>
        <button type="button" class="btn btn--sm btn--soft" data-act="discard-edits">Verwerfen</button>
      </div>` : ''}

    ${saved && !rest && savedWorkSets(d) > 0 ? html`
      <div class="recap-banner" data-key="recap-banner">
        <div class="recap-banner-text">${d.editDirty ? html`
          <b>Recap nach dem Speichern</b>
          <span>Die Karte zeigt die gespeicherte Fassung – speichere zuerst deine Änderungen.</span>` : html`
          <b>Workout-Recap bereit</b>
          <span>Teile deine Leistungsdaten als Telemetrie-Karte</span>`}
        </div>
        <button type="button" class="btn btn--tonal btn--sm" data-act="open-recap" ${d.editDirty ? raw('disabled') : ''}>${icon('image')}Recap-Karte</button>
      </div>` : ''}

    ${rest ? restCard(d, saved) : (d.entries.length === 0
      ? html`<div class="card">${emptyState({
          iconName: 'dumbbell',
          title: 'Noch keine Übungen',
          text: 'Füge Übungen für diese Einheit hinzu oder ergänze den Trainingstag im Plan.'
        })}</div>`
      : html`<div class="ex-list" data-key="ex-list" data-animate-children>${d.entries.map((e, i) => exerciseCard(e, i, d))}</div>`)}

    <div class="workout-actions" data-key="workout-actions">
      <button type="button" class="btn btn--soft btn--lg btn--block" data-act="add-exercise">${icon('plus')}Übung hinzufügen</button>
      ${rest ? '' : finishButton(d, counts)}
      ${saved
        ? html`<button type="button" class="text-btn text-btn--muted workout-more" data-act="saved-menu">${icon('more')}Weitere Aktionen</button>`
        : (d.touched ? html`<button type="button" class="text-btn text-btn--muted workout-more" data-act="reset-draft">${icon('undo')}Eingaben zurücksetzen</button>` : '')}
    </div>`;
}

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

function finishButton(d, counts) {
  if (d.editingSessionId) {
    return html`
      <button type="button" class="btn btn--primary btn--xl btn--block" data-act="finish" ${d.editDirty ? '' : raw('disabled')}>
        ${icon('check')}${d.editDirty ? 'Änderungen speichern' : 'Gespeichert'}
      </button>`;
  }
  const none = (counts.anyValid || 0) === 0 && counts.checked + counts.filledUnchecked === 0;
  return html`
    <button type="button" class="${cls('btn btn--xl btn--block', none ? 'btn--soft' : 'btn--primary')}" data-act="finish">
      ${icon('flag')}${none ? 'Tag ohne Sätze abhaken' : 'Training abschließen'}
    </button>`;
}

function restCard(d, saved) {
  const savedSess = saved && d.editingSessionId ? S.sessions.find((x) => x.id === d.editingSessionId) : null;
  if (savedSess && savedSess.skipKind) {
    const m = SKIP_META[savedSess.skipKind];
    return html`
      <div class="${cls('card rest-card is-done', `is-${savedSess.skipKind}`)}">
        <div class="rest-icon">${icon(m.iconName)}</div>
        <h3 class="rest-title">${savedSess.skipKind === 'skip' ? 'Tag geskippt' : 'Krank gemeldet'}</h3>
        <p class="rest-text">${savedSess.skipKind === 'skip'
          ? html`„${shortSplitName(savedSess.splitName)}“ wurde ausgelassen und steht so im Kalender.`
          : 'Gute Besserung – der Tag zählt im Kalender nicht gegen deine Quote.'}</p>
        <button type="button" class="btn btn--ghost" data-act="rest-unlog">${icon('undo')}Markierung entfernen</button>
      </div>`;
  }
  if (saved) {
    return html`
      <div class="card rest-card is-done">
        <div class="rest-icon">${icon('check-circle')}</div>
        <h3 class="rest-title">Tag abgehakt</h3>
        <p class="rest-text">${d.splitName && !/pause|rest/i.test(d.splitName) ? html`„${d.splitName.replace(/\s*\(Abgehakt\)\s*$/i, '')}“ wurde ohne Sätze als erledigt markiert.` : 'Dieser Pausentag zählt im Kalender als erledigt.'}</p>
        <button type="button" class="btn btn--ghost" data-act="rest-unlog">${icon('undo')}Haken entfernen</button>
      </div>`;
  }
  return html`
    <div class="card rest-card">
      <div class="rest-icon">${icon('moon')}</div>
      <h3 class="rest-title">Pausentag</h3>
      <p class="rest-text">Laut Plan ist Regeneration angesagt. Hake den Tag ab – oder füge spontan Übungen hinzu.</p>
      <button type="button" class="btn btn--primary btn--lg" data-act="finish">${icon('check')}Pausentag abhaken</button>
    </div>`;
}

function exerciseCard(entry, i, d) {
  const ex = Idx.ex(entry.exerciseId);
  const name = exerciseName(entry.exerciseId, entry);
  const machines = Idx.machinesOf(entry.exerciseId);
  const machine = Idx.mach(entry.machineId);
  const unit = unitOf(entry.machineId, entry);
  const last = lastPerformance(entry.exerciseId, entry.machineId, d.date, d.editingSessionId || null);
  const bw = entryBwState(entry, d.date);
  const bwBase = bw.hasBodyKg ? bw.baseKg : null;
  const workSets = entry.sets.filter((s) => s.type !== 'warmup');
  const done = workSets.filter((s) => s.completed).length;
  const total = workSets.length;
  const allDone = total > 0 && done === total;
  const collapsed = Boolean(entry.collapsed);
  const orphanMachine = !machine;

  // Satz-Marke: Arbeitssätze sind durchnummeriert (Dropsätze zählen mit), W = Aufwärmen, D = Dropsatz
  let workIdx = 0;
  const chipTexts = entry.sets.map((s) => {
    if (s.type === 'warmup') return 'W';
    workIdx++;
    return s.type === 'dropset' ? 'D' : String(workIdx);
  });

  const doneSummary = entry.sets.filter((s) => s.completed).map((s) => fmtSetShort(s, bwBase)).join(' · ');
  const collapsedSub = [machineName(entry.machineId, entry), doneSummary || plural(total, 'Satz geplant', 'Sätze geplant')].join(' · ');
  const bwBar = !bw.enabled ? '' : (bw.hasBodyKg ? html`
    <div class="bw-bar">
      <div class="bw-bar-text">
        <span class="bw-bar-main"><b>Basis ${fmtNum(bw.baseKg, 1)} kg</b></span>
        <span class="bw-bar-sub num">${bw.pct !== 100 && bw.rawTotalKg !== null ? `${fmtNum(bw.pct, 1)} % von ${fmtNum(bw.rawTotalKg, 1)} kg · ` : ''}${bw.bodyKg !== null ? `${fmtNum(bw.bodyKg, 1)} + ${fmtNum(bw.gearKg, 2)} Kleidung${bw.belt ? '/Gürtel' : ''}` : 'gespeicherte Basis'}</span>
      </div>
      ${machine ? html`<button type="button" class="bw-bar-btn" data-act="bw-edit">Anpassen</button>` : ''}
    </div>` : html`
    <div class="bw-bar is-missing">
      <div class="bw-bar-text">
        <span class="bw-bar-main"><b>Körpergewicht fehlt</b></span>
        <span class="bw-bar-sub">Bitte unter Körper eintragen, sonst zählt nur das Zusatzgewicht.</span>
      </div>
      <button type="button" class="bw-bar-btn" data-act="bw-add-weight">Eintragen</button>
    </div>`);

  return html`
    <article class="${cls('ex-card card', allDone && 'is-done', collapsed && 'is-collapsed')}" data-key="${entry.entryId}" data-entry="${i}" id="entry-${entry.entryId}"
             data-cat="${ex ? categoryOf(entry.exerciseId) : ''}">
      <header class="ex-head">
        <button type="button" class="ex-toggle" data-act="toggle-entry" aria-expanded="${collapsed ? 'false' : 'true'}">
          <span class="ex-titles">
            <span class="ex-meta">
              <span class="overline">${ex ? categoryOf(entry.exerciseId) : 'Nicht mehr in der Übungsliste'}</span>
              <span class="${cls('ex-count num', allDone && 'is-done')}" aria-label="${done} von ${total} Sätzen abgehakt">${allDone ? icon('check') : ''}${done}/${total}</span>
            </span>
            <span class="ex-name">${name}</span>
            <span class="ex-sub num">${collapsedSub}</span>
          </span>
          ${icon('chevron-down', 'ex-chevron')}
        </button>
        <button type="button" class="icon-btn" data-act="entry-menu" aria-label="Aktionen für ${name}">${icon('more')}</button>
      </header>

      <div class="ex-body-wrap" ${collapsed ? raw('inert') : ''}>
        <div class="ex-body">
          ${ex ? html`
            <div class="machine">
              <div class="machine-row">
                <div class="select-wrap machine-select">
                  ${icon('weight', 'machine-icon')}
                  <select class="input" aria-label="Gerät für ${name}" data-change="entry-machine">
                    ${orphanMachine ? html`<option value="${entry.machineId}" selected>${machineName(entry.machineId, entry)} (gelöscht)</option>` : ''}
                    ${machines.map((m) => html`<option value="${m.id}" ${m.id === entry.machineId ? raw('selected') : ''}>${m.name}</option>`)}
                  </select>
                  ${icon('chevron-down', 'select-chevron')}
                </div>
                ${machine ? html`
                  <button type="button" class="unit-toggle" data-act="toggle-unit"
                          aria-label="Einheit: ${unit === 'pin' ? 'Pin-Stufen' : 'Kilogramm'}. Tippen wechselt zu ${unit === 'pin' ? 'Kilogramm' : 'Pin-Stufen'}">
                    <span>${unitLabel(unit)}</span>${icon('swap')}
                  </button>` : html`<span class="unit-toggle is-static">${unitLabel(unit)}</span>`}
              </div>
              ${machine && machine.setupNote ? html`
                <button type="button" class="machine-note" data-act="machine-note">
                  ${icon('sliders')}<span>${machine.setupNote}</span>
                </button>` : ''}
              ${(() => {
                if (!last || !last.sets.length) return '';
                const prevWork = last.sets.filter((s) => s.type !== 'warmup');
                const shownSets = prevWork.length ? prevWork : last.sets;
                return html`<p class="machine-last num">Zuletzt (${fmtDate(last.date, 'short')}): <b>${shownSets.map((s) => fmtSetShort(s)).join(' · ')}</b></p>`;
              })()}
            </div>` : html`
            <div class="machine"><p class="hint">${machineName(entry.machineId, entry)} · ${unitLabel(unit)}</p></div>`}

          ${bwBar}

          <div class="set-table">
            <div class="set-head" aria-hidden="true">
              <span>Satz</span><span>${bwBase !== null ? '+ kg' : unitLabel(unit)}</span><span>Wdh.</span><span>Part.</span><span>${icon('check')}</span>
            </div>
            <div class="set-rows" data-animate-children>
              ${entry.sets.map((s, j) => setRow(entry, s, j, chipTexts[j], unit, bw))}
            </div>
          </div>

          <button type="button" class="add-set" data-act="add-set">${icon('plus')}Satz hinzufügen</button>
        </div>
      </div>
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
/** Marke am Satz: „Gewichts-PR · 70 kg“ zeigt die Last des Satzes, „e1RM-PR · 84 kg“ das geschätzte Maximum. Pin-Geräte ohne e1RM. */
export function prChipLabel(pr, unit) {
  if (!pr || !pr.isPR) return '';
  if (pr.isWeightPR) return `${unit === 'pin' ? 'Stufen-PR' : 'Gewichts-PR'} · ${fmtLoad(pr.weight, unit)}`;
  return unit === 'pin' ? `Bestwert · ${fmtLoad(pr.weight, unit)} × ${pr.reps}` : `e1RM-PR · ${fmtLoad(pr.e1rm, unit)}`;
}

function setRow(entry, s, j, chipText, unit, bw = null) {
  const ghost = ghostSet(entry, j);
  const bwBase = bw && bw.hasBodyKg ? bw.baseKg : null;
  const ghostExtra = bwBase !== null && ghost && Number.isFinite(Number(ghost.bwExtra)) ? Number(ghost.bwExtra) : null;
  const placeholderW = bwBase !== null ? (ghostExtra !== null ? numToInput(ghostExtra) : '0') : (ghost ? numToInput(ghost.weight) : '');
  const explicitP = s.partials !== null && s.partials !== undefined;
  const ghostP = ghost ? (Number(ghost.partials) || 0) : 0;
  const shownP = explicitP ? Number(s.partials) : ghostP;
  const pState = explicitP ? (shownP > 0 ? 'is-on' : 'is-zero') : (ghostP > 0 ? 'is-ghost' : 'is-zero');
  const n = j + 1;
  const inputAttrs = raw('autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-select-on-focus');
  const prInfo = s.completed ? detectSetPR({
    sessions: S.sessions,
    exerciseId: entry.exerciseId,
    machineId: entry.machineId,
    set: effectiveDraftSet(s, bwBase),
    ...draftPrScope(),
    earlierSets: draftSiblingSets(entry).concat(entry.sets.slice(0, j)).map((x) => effectiveDraftSet(x, bwBase))
  }) : null;
  let bwLine = '';
  if (bwBase !== null) {
    const typedExtra = parseNum(s.weight);
    const shownExtra = typedExtra !== null ? typedExtra : (ghostExtra !== null ? ghostExtra : 0);
    const isPreview = typedExtra === null;
    const totalKg = calcBodyweightTotal(bwBase, shownExtra);
    const extraText = shownExtra > 0 ? `+${fmtNum(shownExtra, 2)}` : shownExtra < 0 ? `−${fmtNum(Math.abs(shownExtra), 2)}` : '0';
    bwLine = html`
      <div class="${cls('set-bw-line num', isPreview && 'is-preview')}">
        <span>Basis ${fmtNum(bwBase, 1)} · Zusatz ${extraText}</span>
        <span class="set-bw-total">Gesamt <b>${fmtNum(totalKg, 2)} kg</b></span>
      </div>`;
  }

  return html`
    <div class="${cls('set', `set--${s.type}`, s.completed && 'is-done')}" data-key="${s.sid}" data-set="${j}">
      <div class="set-row">
        <button type="button" class="set-chip" data-act="set-menu" aria-label="Satz ${n}: ${SET_TYPE_NAMES[s.type]}. Satztyp ändern, kopieren oder entfernen">${chipText}</button>
        <input class="set-input num" type="text" inputmode="decimal" enterkeyhint="next" ${inputAttrs}
               value="${s.weight}" placeholder="${placeholderW}"
               aria-label="${bwBase !== null ? `Zusatzgewicht in Kilogramm, Satz ${n}` : `${unit === 'pin' ? 'Pin-Stufe' : 'Gewicht in Kilogramm'}, Satz ${n}`}"
               data-input="set-field" data-field="weight" data-enter="set-next">
        <input class="set-input num" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" ${inputAttrs}
               value="${s.reps}" placeholder="${ghost ? numToInput(ghost.reps) : ''}"
               aria-label="Wiederholungen, Satz ${n}"
               data-input="set-field" data-field="reps" data-enter="set-done">
        <button type="button" class="${cls('set-partial num', pState)}" data-act="set-partials"
                aria-label="Partials: ${shownP}${pState === 'is-ghost' ? ' (Vorwert, noch nicht übernommen)' : ''}. Tippen erhöht, nach 5 zurück auf 0">+${shownP}</button>
        <button type="button" class="set-check" data-act="set-toggle" aria-pressed="${s.completed ? 'true' : 'false'}"
                aria-label="${s.completed ? `Satz ${n} wieder öffnen` : `Satz ${n} abhaken`}">${icon('check')}</button>
      </div>
      ${bwLine}
      ${prInfo && prInfo.isPR ? html`<div style="margin-top:4px;padding-left:34px"><span class="pr-badge">${icon('trophy')}${prChipLabel(prInfo, unit)}</span></div>` : ''}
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

function centerActiveChip() {
  const box = $('#split-chips');
  const act = box && box.querySelector('.chip.is-active');
  if (!box || !act) return;
  const left = act.offsetLeft - (box.clientWidth - act.offsetWidth) / 2;
  box.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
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

async function goToDay(date, splitId = null) {
  if (!(await guardUnsaved())) return;
  blurActive();
  openDay(date, splitId);
  Persist.draftNow();
  renderView('workout');
  centerActiveChip();
}

/* ---------- Navigation --------------------------------------------------------- */
Actions['pick-day'] = (el) => { haptic(); return goToDay(el.dataset.date); };
Actions['week-shift'] = (el) => goToDay(addDays(S.draft.date, 7 * Number(el.dataset.dir)));
Actions['go-today'] = () => goToDay(todayIso());

async function editSavedDuration(d) {
  if (!d) return;
  const currentMin = d.duration > 0 ? Math.max(1, Math.round(d.duration / 60)) : 45;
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
    toast('Trainings-Timer gestartet', { type: 'info', duration: 2200 });
    return;
  }
  const choice = await actionSheet({
    title: `Trainings-Timer · ${fmtTimer(elapsed)}`,
    subtitle: running ? 'Läuft gerade' : 'Pausiert',
    actions: [
      running
        ? { value: 'pause', label: 'Timer pausieren', icon: 'history' }
        : { value: 'resume', label: 'Timer fortsetzen', icon: 'bolt' },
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
    Persist.draftNow();
    renderView('workout');
  } else if (choice === 'set') {
    const curMin = Math.max(1, Math.round(draftElapsedSec(d) / 60));
    const values = await formSheet({
      title: 'Timer anpassen',
      submitLabel: 'Übernehmen',
      fields: [{ name: 'minutes', label: 'Bisherige Dauer in Minuten', type: 'stepper', value: Math.min(curMin, MAX_TIMER_SEC / 60), min: 0, max: MAX_TIMER_SEC / 60,
        hint: `Höchstens ${fmtDurationShort(MAX_TIMER_SEC)} – längere Timer pausieren automatisch` }]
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
    delete d.timerStartedAt;
    delete d.timerElapsed;
    delete d.timerManual;
    Persist.draftNow();
    renderView('workout');
    toast('Timer zurückgesetzt');
  }
};
Actions['pick-split'] = (el) => {
  if (el.dataset.id === S.draft.splitId && !S.draft.editingSessionId) return undefined;
  haptic();
  return goToDay(S.draft.date, el.dataset.id);
};
Actions['open-picker'] = (el) => { try { if (typeof el.showPicker === 'function') el.showPicker(); } catch (_) { /* iOS öffnet den Picker selbst */ } };
Changes['pick-date'] = (el) => { if (isValidIso(el.value)) return goToDay(el.value); return undefined; };

/* ---------- Übungskarte -------------------------------------------------------- */
Actions['toggle-entry'] = (el) => {
  const { entry } = entryCtx(el);
  if (!entry) return;
  entry.collapsed = !entry.collapsed;
  Persist.draftSoon();
  renderView('workout');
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
      last && { value: 'fill', label: 'Vorwerte übernehmen', icon: 'copy', hint: `Werte vom ${fmtDate(last.date, 'day')} in alle Sätze eintragen` },
      hasEx && { value: 'swap', label: 'Übung tauschen', icon: 'swap', hint: 'Nur für diese Einheit' },
      hasEx && { value: 'exercise', label: 'Übung bearbeiten', icon: 'pencil', hint: 'Name, Muskelgruppe, Körpergewicht' },
      hasMachine && !(Idx.mach(entry.machineId).setupNote) && { value: 'note', label: 'Einstellung notieren', icon: 'sliders', hint: 'Sitz, Polster … – steht dann unter dem Gerät' },
      hasMachine && { value: 'machine', label: 'Gerät bearbeiten', icon: 'sliders', hint: 'Name, Einheit (kg/Pin), Körpergewicht, Einstellung' },
      hasEx && { value: 'new-machine', label: 'Neues Gerät anlegen', icon: 'plus' },
      { separator: true },
      { value: 'up', label: 'Nach oben', icon: 'arrow-up', disabled: i === 0 },
      { value: 'down', label: 'Nach unten', icon: 'arrow-down', disabled: i === d.entries.length - 1 },
      { value: 'remove', label: 'Aus dieser Einheit entfernen', icon: 'trash', danger: true }
    ]
  });
  if (!choice) return;
  if (choice === 'fill') fillPrevious(entry);
  else if (choice === 'swap') await swapEntryExercise(entry);
  else if (choice === 'exercise') await openEditExercise(entry.exerciseId);
  else if (choice === 'note') await openEditMachine(entry.machineId, { focusNote: true });
  else if (choice === 'machine') await openEditMachine(entry.machineId);
  else if (choice === 'new-machine') {
    const mach = await openCreateMachine(entry.exerciseId);
    if (mach) { setEntryMachine(entry, mach.id); renderView('workout'); }
  } else if (choice === 'up' || choice === 'down') {
    const target = i + (choice === 'up' ? -1 : 1);
    [d.entries[i], d.entries[target]] = [d.entries[target], d.entries[i]];
    touchDraft();
    renderView('workout');
  } else if (choice === 'remove') {
    const removed = d.entries.splice(i, 1)[0];
    reconcileTimerAfterUncheck(d);
    touchDraft();
    renderView('workout');
    toast('Übung entfernt', {
      action: { label: 'Rückgängig', run: () => { d.entries.splice(Math.min(i, d.entries.length), 0, removed); touchDraftOf(d); renderView('workout'); } }
    });
  }
};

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
  entry.collapsed = false;
  touchDraft();
  renderView('workout');
  toast('Vorwerte eingetragen – jetzt Satz für Satz abhaken.', {
    type: 'success',
    action: before.some(setHasInput) ? { label: 'Rückgängig', run: () => { entry.sets = before; touchDraftOf(d); renderView('workout'); } } : null
  });
}

/** Einheit des Geräts mit einem Tipp wechseln (kg ↔ Pin) – wie in der bisherigen Version, mit „Rückgängig“. */
Actions['toggle-unit'] = (el) => {
  const { entry } = entryCtx(el);
  const m = entry ? Idx.mach(entry.machineId) : null;
  if (!m) return;
  const prev = m.unit === 'pin' ? 'pin' : 'kg';
  const prevBw = readBwFields(m);
  const next = prev === 'pin' ? 'kg' : 'pin';
  updateMachine(m.id, { unit: next });
  haptic();
  renderView('workout');
  toast(`Jetzt in ${unitLabel(next)}: ${m.name}`, {
    type: 'success',
    action: {
      label: 'Rückgängig',
      run: () => {
        const restore = prevBw
          ? { unit: prev, bodyweight: prevBw.enabled, bwPct: prevBw.pct, bwClothingKg: prevBw.clothingKg, bwBelt: prevBw.belt }
          : { unit: prev };
        updateMachine(m.id, restore);
        renderView();
      }
    }
  });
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
  Object.assign(entry, { exerciseId: fresh.exerciseId, labelOverride: fresh.labelOverride, machineId: fresh.machineId, sets: fresh.sets, collapsed: false });
  delete entry.machineName;
  delete entry.unit;
  touchDraft();
  renderView('workout');
  toast(`Getauscht: ${exerciseName(newId)}`, { type: 'success' });
}

/* ---------- Sätze --------------------------------------------------------------- */
Inputs['set-field'] = (el) => {
  const { entry, set } = entryCtx(el);
  if (!set) return;
  set[el.dataset.field] = el.value;
  const bw = entry ? entryBwState(entry, S.draft && S.draft.date) : null;
  const bwBase = bw && bw.hasBodyKg ? bw.baseKg : null;
  if (set.completed && !cleanDraftSet(set, bwBase)) { set.completed = false; reconcileTimerAfterUncheck(); } // Haken ohne gültige Werte ergibt keinen Sinn
  touchDraft();
  renderWorkoutSoon();
};

Inputs['drop-field'] = (el) => {
  const { set, k } = entryCtx(el);
  if (!set || !set.drops || !set.drops[k]) return;
  set.drops[k][el.dataset.field] = el.value;
  touchDraft();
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

function toggleSet(el) {
  const { i, j, entry, set } = entryCtx(el);
  if (!entry || !set) return;
  const d = S.draft;
  const workSetsOf = (ent) => ent.sets.filter((s) => s.type !== 'warmup');
  const wasAllDone = workSetsOf(entry).length > 0 && workSetsOf(entry).every((s) => s.completed);

  let checkedPr = null;
  let tapPoint = null;
  if (!set.completed) {
    const res = completeSet(entry, j);
    if (!res.ok) {
      haptic('warn');
      const row = el.closest('.set');
      const field = row && row.querySelector(`[data-field="${res.missing}"]`);
      if (row) { row.classList.remove('is-shaking'); void row.offsetWidth; row.classList.add('is-shaking'); }
      if (field) field.focus();
      const what = res.missing === 'weight' ? 'Last' : 'Wiederholungszahl';
      toast(res.invalid
        ? `Die ${what} ist keine lesbare Zahl – bitte korrigieren.`
        : (res.missing === 'weight' ? 'Bitte zuerst die Last eintragen.' : 'Bitte zuerst die Wiederholungen eintragen.'), { type: 'warn' });
      return;
    }
    if (!d.editingSessionId && !d.timerStartedAt && !(d.timerElapsed > 0) && !isRestView(d)) {
      d.timerStartedAt = Date.now();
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
    if (checkedPr && checkedPr.isPR) { const r = el.getBoundingClientRect(); tapPoint = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    haptic(checkedPr && checkedPr.isPR ? 'success' : 'tap');
  } else {
    uncompleteSet(set);
    reconcileTimerAfterUncheck(d);
  }
  blurActive();

  const nowAllDone = workSetsOf(entry).length > 0 && workSetsOf(entry).every((s) => s.completed);
  const advance = !wasAllDone && nowAllDone && !d.editingSessionId;
  if (advance) { entry.collapsed = true; haptic('success'); }

  touchDraft();
  Persist.draftNow();
  renderView('workout');

  if (checkedPr && checkedPr.isPR) {
    const checkBtn = document.querySelector(`#entry-${CSS.escape(entry.entryId)} [data-set="${j}"] .set-check`);
    const unit = unitOf(entry.machineId, entry);
    triggerPrBurst(checkBtn, checkedPr.isWeightPR ? (unit === 'pin' ? 'STUFEN-PR!' : 'GEWICHTS-PR!') : (unit === 'pin' ? 'NEUER BESTWERT!' : 'NEUER e1RM-PR!'), tapPoint);
    toast(checkedPr.isWeightPR
      ? `Neuer PR bei ${exerciseName(entry.exerciseId, entry)}: ${fmtLoad(checkedPr.weight, unit)} (bisher ${fmtLoad(checkedPr.prevBestWeight, unit)})`
      : (unit === 'pin'
        ? `Neuer PR bei ${exerciseName(entry.exerciseId, entry)}: ${fmtLoad(checkedPr.weight, unit)} × ${checkedPr.reps}`
        : `Neuer PR bei ${exerciseName(entry.exerciseId, entry)}: ${fmtNum(checkedPr.e1rm, 1)} kg e1RM (bisher ${fmtNum(checkedPr.prevBestE1rm, 1)} kg)`), { type: 'success', duration: 3200 });
  }

  if (advance) {
    const next = d.entries[i + 1];
    setTimeout(() => {
      const target = next ? document.getElementById(`entry-${next.entryId}`) : $('.workout-actions');
      if (target) target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: next ? 'start' : 'center' });
    }, 160);
  }
}
Actions['set-toggle'] = toggleSet;

Actions['set-partials'] = (el) => {
  const { j, entry, set } = entryCtx(el);
  if (!entry || !set) return;
  const ghost = ghostSet(entry, j);
  const ghostP = ghost ? (Number(ghost.partials) || 0) : 0;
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
    title: `Satz ${j + 1}`,
    subtitle: 'Satztyp',
    actions: [
      { value: 'type:normal', label: 'Arbeitssatz', icon: 'dumbbell', selected: set.type === 'normal', hint: 'Zählt für Volumen, Wochenziel und 1RM' },
      { value: 'type:warmup', label: 'Aufwärmsatz', icon: 'bolt', selected: set.type === 'warmup', hint: 'Wird protokolliert, zählt aber nicht mit' },
      { value: 'type:dropset', label: 'Dropsatz', icon: 'arrow-down', selected: set.type === 'dropset', hint: 'Mit zusätzlichen Drop-Stufen' },
      { separator: true },
      { value: 'copy', label: 'Nach unten kopieren', icon: 'copy', hint: j + 1 < entry.sets.length ? 'Werte in den nächsten Satz übernehmen' : 'Als neuen Satz anhängen' },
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
    reconcileTimerAfterUncheck(d);
    touchDraft();
    renderView('workout');
    toast('Satz entfernt', {
      action: { label: 'Rückgängig', run: () => { entry.sets.splice(Math.min(j, entry.sets.length), 0, removed); touchDraftOf(d); renderView('workout'); } }
    });
  }
};

function copySetDown(entry, j) {
  const cur = entry.sets[j];
  const ghost = ghostSet(entry, j);
  // Ist im aktuellen Satz nichts getippt, wird der graue Vorwert kopiert
  const weight = cur.weight !== '' ? cur.weight : (ghost ? numToInput(ghost.weight) : '');
  const reps = cur.reps !== '' ? cur.reps : (ghost ? numToInput(ghost.reps) : '');
  const partials = cur.partials !== null && cur.partials !== undefined ? cur.partials : (ghost ? (Number(ghost.partials) || 0) : null);
  const drops = cur.type === 'dropset' ? clone(cur.drops || []) : [];
  if (j + 1 < entry.sets.length) {
    const next = entry.sets[j + 1];
    Object.assign(next, { weight, reps, type: cur.type || 'normal', partials, completed: false });
    if (cur.type === 'dropset') next.drops = drops;
    reconcileTimerAfterUncheck();
  } else {
    entry.sets.push({ sid: uid('s'), weight, reps, type: cur.type || 'normal', partials, drops, completed: false });
  }
  touchDraft();
  renderView('workout');
  toast('Satz nach unten kopiert', { type: 'success' });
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
  set.drops.splice(k, 1);
  touchDraft();
  renderView('workout');
};

/* ---------- Einheit: hinzufügen, abschließen, zurücksetzen ---------------------- */
Actions['add-exercise'] = async () => {
  const d = S.draft;
  const exId = await pickExercise({ title: 'Übung hinzufügen', allowCreate: true });
  if (!exId || !Idx.ex(exId) || S.draft !== d) return;
  const entry = newDraftEntry(exId, { targetSets: 2, date: d.date, excludeSessionId: d.editingSessionId || null });
  d.entries.push(entry);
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
function focusSetField({ i, j, missing }) {
  const d = S.draft;
  const entry = d && d.entries[i];
  if (!entry) return;
  if (entry.collapsed) { entry.collapsed = false; renderView('workout'); }
  setTimeout(() => {
    const row = document.querySelector(`#entry-${CSS.escape(entry.entryId)} [data-set="${j}"]`);
    if (!row) return;
    row.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    row.classList.remove('is-shaking'); void row.offsetWidth; row.classList.add('is-shaking');
    const field = row.querySelector(`[data-field="${missing}"]`);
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
  const totalUnchecked = counts.totalUnchecked + ghostable.length;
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
      message: one
        ? 'In einer Zeile fehlt die Last oder die Wiederholungszahl – oder eine Zahl ist nicht lesbar. So kann sie nicht gespeichert werden.'
        : 'In diesen Zeilen fehlt die Last oder die Wiederholungszahl – oder eine Zahl ist nicht lesbar. So können sie nicht gespeichert werden.',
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
          { value: 'skip', label: 'Skip – heute ausgelassen', kind: 'soft' },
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
    const allLabel = valid === 1 ? 'Diesen Satz speichern' : `Alle ${valid} Sätze speichern`;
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
      ? plural(sum.sets, 'Arbeitssatz', 'Arbeitssätze')
      : (warmupCount > 0 ? plural(warmupCount, 'Aufwärmsatz', 'Aufwärmsätze') : 'ohne Werte abgehakt');
    const durInfo = rec.duration > 0 ? ` · Trainingszeit: ${fmtDurationText(rec.duration)}` : '';
    toast(`${wasEdit ? 'Änderungen gespeichert' : 'Training abgeschlossen'} · ${setLabel}${durInfo}`, { type: 'success', duration: 7500 });
  }
  return true;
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
    S.draft = started || buildDraftForSplit(splitId, d.date);
    Persist.draftNow();
    renderView('workout');
    window.scrollTo({ top: 0 });
    toast(started ? 'Angefangener Entwurf für diesen Tag geöffnet' : 'Neuer Entwurf für diesen Tag');
  } else if (choice === 'delete') {
    deleteSessionWithUndo(d.editingSessionId);
  }
};
