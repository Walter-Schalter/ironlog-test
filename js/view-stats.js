/* Ansicht Statistik (Übersicht und Kalender). */

import { WEEKDAYS_SHORT, MONTHS, SKIP_META, TARGET_CATEGORIES, DEFAULT_VOLUME_TARGETS } from './constants.js';
import {
  $, raw, html, cls, icon, todayIso, parseIso, fmtDate, relativeDay, fmtWeekRange, fmtNum, clamp, plural, haptic,
  ringSvg, patch
} from './utils.js';
import { Storage } from './storage.js';
import {
  isWorkoutSession, fmtDurationShort, shortSplitName, calcMuscleSymmetry, calcConsistencyTelemetry
} from './workout-math.js';
import {
  splitForDate, sessionSummary, buildDraftForSplit, draftFromSession, startedDraftFor, openDay, removeSession,
  logRestDay, quickLogSplit, getCategoryTarget, weeklyVolume, calendarMonth
} from './training-logic.js';
import { S, Idx, Persist } from './state.js';
import { toast, Sheets, switchTab, renderView, segmented, infoNote, isFoldOpen } from './ui.js';
import { Actions, Views } from './registry.js';
import { guardUnsaved, deleteSessionWithUndo } from './view-training.js';
import {
  progressState, progressMarkup, drawProgressChart, progressTopSwitch, weekReviewMarkup
} from './view-progress.js';
import { HistoryView, historyMarkup, sessionKcalText } from './view-history.js';
import { Nutri } from './nutrition-store.js';
import { bodyMarkup } from './view-body.js';

/* ==========================================================================
   08 · STATISTIK
   Übersicht  = laufende Woche (Arbeitssätze je Muskelgruppe) + Monatskalender
   Fortschritt = Verlauf einer Übung je Gerät (vorher zwei sich überlappende
                 Ansichten „Zeitachse“ und „Maschinen“)
   ========================================================================== */

Views.stats = {
  header() {
    return {
      title: 'Statistik',
      subtitle: S.ui.statsTab === 'history' ? HistoryView.subtitle()
        : S.ui.statsTab === 'body' ? (Nutri.weights.length ? plural(Nutri.weights.length, 'Check-in', 'Check-ins') : '') : '',
      extra: segmented({
        act: 'stats-tab', value: S.ui.statsTab, label: 'Bereich der Statistik',
        options: [{ value: 'overview', label: 'Übersicht' }, { value: 'progress', label: 'Fortschritt' }, { value: 'body', label: 'Körper' }, { value: 'history', label: 'Verlauf' }]
      })
    };
  },
  render() {
    const host = $('#view-stats');
    if (S.ui.statsTab === 'history') {
      patch(host, historyMarkup());
    } else if (S.ui.statsTab === 'body') {
      patch(host, bodyMarkup());
    } else if (S.ui.statsTab === 'progress') {
      const pv = S.ui.prog.view === 'exercise' ? 'exercise' : 'week';
      if (pv === 'exercise') {
        const st = progressState();
        patch(host, html`${progressTopSwitch('exercise')}${progressMarkup(st)}`);
        drawProgressChart(st);
      } else {
        patch(host, html`${progressTopSwitch('week')}${weekReviewMarkup()}`);
      }
    } else {
      patch(host, overviewMarkup());
    }
  }
};

Actions['stats-tab'] = (el) => {
  if (S.ui.statsTab === el.dataset.v) return;
  S.ui.statsTab = el.dataset.v;
  haptic();
  renderView('stats');
  window.scrollTo(0, 0);
};

/* ---------- Übersicht ---------------------------------------------------------- */
function overviewMarkup() {
  const vol = weeklyVolume();
  const { calYear: year, calMonth: month } = S.ui;
  const cal = calendarMonth(year, month);
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();

  const meters = vol.rows.map((r) => {
    const pct = r.target > 0 ? clamp(r.count / r.target, 0, 1) : (r.count > 0 ? 1 : 0);
    const reached = r.target > 0 && r.count >= r.target;
    const countLabel = fmtNum(r.count, 1);
    return html`
      <button type="button" class="${cls('meter', r.count === 0 && 'is-empty')}" data-act="volume-targets" data-cat="${r.id}"
              aria-label="${r.name}: ${countLabel} von ${r.target} Arbeitssätzen${reached ? ', Wochenziel erreicht' : ''}. Tippen, um das Ziel zu ändern">
        <span class="meter-top">
          <span class="meter-name">${r.name}</span>
          <span class="meter-val num">${reached ? icon('check') : ''}${countLabel}<i>/${r.target}</i></span>
        </span>
        <span class="meter-track"><i style="transform:scaleX(${pct.toFixed(3)})"></i></span>
      </button>`;
  });

  const pads = Array.from({ length: cal.offset }, () => html`<span class="cal-pad" aria-hidden="true"></span>`);
  const cells = cal.cells.map((c) => {
    const stateText = { workout: `Training gespeichert${c.label ? `: ${c.label}` : ''}`, rest: 'Pausentag abgehakt', skip: 'geskippt', sick: 'krank', missed: 'offen', future: '', none: '' }[c.kind];
    // Trainingstage zeigen wie bisher, WAS trainiert wurde – als Kürzel unter der Zahl (voller Name im Tages-Blatt)
    const short = c.kind === 'workout' && c.label ? [...c.label].slice(0, 6).join('').trim() : '';
    return html`
      <button type="button" class="${cls('cal-day', `is-${c.kind}`, c.isToday && 'is-today')}" data-act="cal-day" data-date="${c.date}"
              aria-label="${fmtDate(c.date, 'full')}${c.isToday ? ', heute' : ''}${stateText ? ', ' + stateText : ''}">
        <span class="num">${c.day}</span>
        ${short
          ? html`<span class="cal-mark cal-label" aria-hidden="true">${short}</span>`
          : html`<span class="cal-mark">${c.kind === 'rest' ? icon('moon') : c.kind === 'skip' ? icon('skip') : c.kind === 'sick' ? icon('sick') : c.kind === 'missed' ? html`<i></i>` : ''}</span>`}
      </button>`;
  });

  const wkMusclesOpen = isFoldOpen('week-muscles');
  const activeCats = vol.rows.filter((r) => r.count > 0).length;

  return html`
    <section class="card" aria-labelledby="week-title">
      <div class="card-head">
        <div>
          <h2 class="card-title" id="week-title">Diese Woche</h2>
          <p class="card-sub num">KW ${vol.week} · ${fmtWeekRange(vol.monday)}</p>
        </div>
        <button type="button" class="pill-btn" data-act="volume-targets">${icon('target')}Ziele</button>
      </div>
      <div class="card-body">
        <div class="${cls('week-hero', !wkMusclesOpen && 'is-compact')}">
          <div class="week-ring">${raw(ringSvg(vol.totalTarget > 0 ? vol.total / vol.totalTarget : 0, 80, 9))}<span class="week-ring-text num">${vol.totalTarget > 0 ? Math.min(999, Math.round((vol.total / vol.totalTarget) * 100)) : 0}<small>%</small></span></div>
          <p class="week-total"><b class="num">${vol.total}</b><span>von ${vol.totalTarget} Arbeitssätzen</span></p>
        </div>
        <button type="button" class="fold-subrow" data-act="fold-card" data-fold="week-muscles" aria-expanded="${wkMusclesOpen ? 'true' : 'false'}" aria-controls="fold-week-muscles">
          <span class="fold-subrow-main">
            <span class="fold-subrow-title">Muskelgruppen</span>
            <span class="fold-subrow-sub">${wkMusclesOpen
              ? `${vol.rows.length} Bereiche · Antippen für Ziel`
              : `${activeCats} von ${vol.rows.length} trainiert${vol.other > 0 ? ` · +${vol.other} Sonstiges` : ''}`}</span>
          </span>
          ${icon('chevron-down', 'fold-chevron')}
        </button>
        ${wkMusclesOpen ? html`
          <div class="fold-subbody" id="fold-week-muscles">
            <div class="meters">${meters}</div>
            ${vol.other > 0 ? html`<p class="hint" style="margin-top:12px">Dazu ${plural(vol.other, 'Satz', 'Sätze')} in „Sonstiges“ (ohne Wochenziel).</p>` : ''}
          </div>` : ''}
      </div>
    </section>

    <section class="card" aria-labelledby="cal-title">
      <div class="card-head cal-head">
        <button type="button" class="icon-btn" data-act="cal-shift" data-dir="-1" aria-label="Vorheriger Monat">${icon('chevron-left')}</button>
        <h2 class="card-title cal-title" id="cal-title">${MONTHS[month]} ${year}</h2>
        <button type="button" class="icon-btn" data-act="cal-shift" data-dir="1" aria-label="Nächster Monat">${icon('chevron-right')}</button>
      </div>
      <div class="card-body">
        <div class="tiles tiles--rule cal-kpis">
          <div class="tile"><p class="tile-label">Erledigt</p><p class="tile-value">${cal.done}<small>${cal.done === 1 ? 'Tag' : 'Tage'}</small></p></div>
          <div class="tile"><p class="tile-label">Offen</p><p class="tile-value">${cal.missed}<small>${cal.missed === 1 ? 'Tag' : 'Tage'}</small></p></div>
          <div class="tile"><p class="tile-label">Quote</p><p class="tile-value">${cal.rate === null ? '–' : html`${cal.rate}<small>%</small>`}</p></div>
        </div>
        <div class="cal-wd" aria-hidden="true">${WEEKDAYS_SHORT.map((w) => html`<span>${w}</span>`)}</div>
        <div class="cal-grid">${pads}${cells}</div>
        <div class="cal-legend" aria-hidden="true">
          <span><i class="lg lg--workout"></i>Training</span>
          <span><i class="lg lg--rest">${icon('moon')}</i>Pausentag</span>
          <span><i class="lg lg--skip">${icon('skip')}</i>Skip</span>
          <span><i class="lg lg--sick">${icon('sick')}</i>Krank</span>
          <span><i class="lg lg--missed"></i>Offen</span>
        </div>
        ${cal.skipped || cal.sick ? html`<p class="hint cal-skipinfo num">${[cal.skipped ? plural(cal.skipped, 'Tag geskippt', 'Tage geskippt') : '', cal.sick ? `${plural(cal.sick, 'Tag', 'Tage')} krank (zählt nicht zur Quote)` : ''].filter(Boolean).join(' · ')}</p>` : ''}
        <div class="cal-info">${infoNote('cal', 'Tippe auf einen Tag, um ihn zu öffnen oder nachzutragen. Kranktage zählen nicht zur Quote.', 'So funktioniert der Kalender')}</div>
        ${isCurrentMonth ? '' : html`<button type="button" class="text-btn" data-act="cal-today">${icon('undo')}Zum aktuellen Monat</button>`}
      </div>
    </section>

    ${consistencySymmetryMarkup()}`;
}

function consistencySymmetryMarkup() {
  const today = todayIso();
  const cons = calcConsistencyTelemetry(S.sessions, S.machines, today, 12);
  const sym = calcMuscleSymmetry(S.sessions, S.exercises, today, 28);
  const open = isFoldOpen('stats-telem');
  const tonDelta = cons.tonnageDeltaPct !== null
    ? `${cons.tonnageDeltaPct > 0 ? '+' : ''}${cons.tonnageDeltaPct} % vs. Vorperiode`
    : 'Letzte 28 Tage';

  return html`
    <section class="card" aria-labelledby="telem-title">
      <div class="card-head fold-head">
        <button type="button" class="fold-btn" data-act="fold-card" data-fold="stats-telem" aria-expanded="${open ? 'true' : 'false'}" aria-controls="fold-stats-telem">
          <span class="fold-btn-text">
            <h2 class="card-title" id="telem-title">Konsistenz & Symmetrie</h2>
            <p class="card-sub">${open
              ? '12-Wochen-Verlauf & Muskelbalance'
              : `Streak: ${cons.currentStreakWeeks} Wo. · ${cons.workouts28} Einh. (28T) · ${sym.pushPullStatus}`}</p>
          </span>
          ${icon('chevron-down', 'fold-chevron')}
        </button>
        <button type="button" class="pill-btn pill-btn--accent" data-act="goto-heatmap">${icon('flame')}Heatmap</button>
      </div>
      ${open ? html`
        <div class="card-body telem-card" id="fold-stats-telem">
          <div class="telem-kpis num">
            <div class="telem-kpi">
              <p class="telem-kpi-lbl">Streak</p>
              <p class="telem-kpi-val"><span data-anim-num="${cons.currentStreakWeeks}">${cons.currentStreakWeeks}</span> Wo.</p>
              <p class="telem-kpi-sub">Best: ${cons.bestStreakWeeks} Wo.</p>
            </div>
            <div class="telem-kpi">
              <p class="telem-kpi-lbl">Einheiten 28T</p>
              <p class="telem-kpi-val" data-anim-num="${cons.workouts28}">${cons.workouts28}</p>
              <p class="telem-kpi-sub">Vorher: ${cons.prevWorkouts28}</p>
            </div>
            <div class="telem-kpi">
              <p class="telem-kpi-lbl">Tonnage 28T</p>
              <p class="telem-kpi-val">${cons.tonnage28Kg ? `${fmtNum(Math.round(cons.tonnage28Kg / 1000 * 10) / 10, 1)} t` : '–'}</p>
              <p class="telem-kpi-sub">${tonDelta}</p>
            </div>
          </div>

          <div class="streak-matrix" aria-label="Trainingshäufigkeit der letzten 12 Wochen">
            ${cons.weekGrid.map((w) => {
              const pct = w.workouts > 0 ? Math.max(18, Math.round((w.workouts / cons.maxWeekWorkouts) * 100)) : 0;
              return html`
                <div class="streak-col" title="${w.monday}: ${w.workouts} Einheiten">
                  <div class="streak-bar-wrap"><i class="${cls('streak-bar', !w.workouts && 'is-empty')}" style="height:${pct}%"></i></div>
                  <span class="streak-wk num">${w.label}</span>
                </div>`;
            })}
          </div>

          <div class="sym-rows">
            <div class="sym-row">
              <div class="sym-labels">
                <span>Push ${sym.push} · Pull ${sym.pull}</span>
                <em>${sym.pushPullStatus}</em>
              </div>
              <div class="sym-track" aria-hidden="true">
                <i class="sym-fill-a" style="width:${sym.pushShare}%"></i>
                <i class="sym-fill-b" style="width:${sym.pullShare}%"></i>
              </div>
            </div>
            <div class="sym-row">
              <div class="sym-labels">
                <span>Oberkörper ${sym.upper} · Unterkörper ${sym.lower}</span>
                <em>${sym.upperLowerStatus}</em>
              </div>
              <div class="sym-track" aria-hidden="true">
                <i class="sym-fill-a" style="width:${sym.upperShare}%"></i>
                <i class="sym-fill-b" style="width:${sym.lowerShare}%"></i>
              </div>
            </div>
          </div>
        </div>` : ''}
    </section>`;
}

Actions['info-note'] = (el) => {
  const id = el.dataset.id;
  if (S.ui.info.has(id)) S.ui.info.delete(id); else S.ui.info.add(id);
  haptic();
  renderView();
};

Actions['cal-shift'] = (el) => {
  let m = S.ui.calMonth + Number(el.dataset.dir);
  let y = S.ui.calYear;
  if (m < 0) { m = 11; y--; }
  if (m > 11) { m = 0; y++; }
  S.ui.calMonth = m;
  S.ui.calYear = y;
  renderView('stats');
};
Actions['cal-today'] = () => {
  const now = new Date();
  S.ui.calYear = now.getFullYear();
  S.ui.calMonth = now.getMonth();
  renderView('stats');
};

/* ---- Wochenziele ---- */
Actions['volume-targets'] = (el) => {
  const focusCat = el.dataset.cat || null;
  Sheets.open({
    title: 'Wochenziele',
    subtitle: 'Arbeitssätze pro Woche und Muskelgruppe',
    body: html`
      <div class="target-list">
        ${TARGET_CATEGORIES.map((c) => html`
          <div class="${cls('target-row', focusCat === c.id && 'is-focus')}">
            <span class="target-name">${c.name}</span>
            <div class="stepper stepper--compact" data-stepper data-min="0" data-max="60">
              <button type="button" class="stepper-btn" data-step="-1" aria-label="${c.name}: ein Satz weniger">${icon('minus')}</button>
              <input class="stepper-input" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-select-on-focus
                     data-cat="${c.id}" value="${getCategoryTarget(c.id)}" aria-label="${c.name}: Arbeitssätze pro Woche">
              <button type="button" class="stepper-btn" data-step="1" aria-label="${c.name}: ein Satz mehr">${icon('plus')}</button>
            </div>
          </div>`)}
      </div>`,
    footer: html`<button type="button" class="btn btn--primary btn--lg btn--block" data-save-targets>Ziele speichern</button>`,
    onMount(el2, handle) {
      const focusRow = el2.querySelector('.target-row.is-focus');
      if (focusRow) requestAnimationFrame(() => focusRow.scrollIntoView({ block: 'center' }));
      el2.addEventListener('click', (e) => {
        const step = e.target.closest('[data-step]');
        if (step) {
          const box = step.closest('[data-stepper]');
          const input = box.querySelector('input');
          input.value = String(clamp((parseInt(input.value, 10) || 0) + Number(step.dataset.step), 0, 60));
          haptic();
          return;
        }
        if (e.target.closest('[data-save-targets]')) {
          const next = { ...S.volumeTargets };
          el2.querySelectorAll('input[data-cat]').forEach((inp) => {
            const v = parseInt(inp.value, 10);
            next[inp.dataset.cat] = Number.isFinite(v) && v >= 0 ? clamp(v, 0, 60) : DEFAULT_VOLUME_TARGETS[inp.dataset.cat];
          });
          S.volumeTargets = next;
          Storage.bg(Storage.setMeta('volumeTargets', next));
          handle.close();
          renderView('stats');
          toast('Wochenziele gespeichert', { type: 'success' });
        }
      });
    }
  });
};

/* ---- Tages-Sheet aus dem Kalender ---- */
Actions['cal-day'] = (el) => openDaySheet(el.dataset.date);

function openDaySheet(date) {
  const logs = Idx.sessionsOn(date);
  const future = date > todayIso();
  const trainSplits = S.splits.filter((sp) => !sp.isRest && sp.items.length > 0);
  const rel = relativeDay(date);

  const handle = Sheets.open({
    title: fmtDate(date, 'full'),
    subtitle: [rel, String(parseIso(date).getFullYear())].filter(Boolean).join(' · '),
    body: html`
      ${logs.length ? html`
        <div class="sheet-section">
          <p class="overline">Eingetragen</p>
          <div class="day-sheet-logs">
            ${logs.map((l) => {
              const sum = sessionSummary(l);
              const workout = isWorkoutSession(l);
              return html`
                <div class="day-log">
                  <span class="${cls('row-icon', workout && 'row-icon--accent', l.skipKind && `row-icon--${l.skipKind}`)}">${icon(workout ? 'dumbbell' : l.skipKind ? SKIP_META[l.skipKind].iconName : 'moon')}</span>
                  <span class="day-log-main">
                    <b>${workout ? shortSplitName(l.splitName) : l.skipKind ? `${SKIP_META[l.skipKind].label} · ${shortSplitName(l.splitName)}` : (/(abgehakt)/i.test(l.splitName) ? shortSplitName(l.splitName) + ' · ohne Sätze' : 'Pausentag')}</b>
                    <span class="num">${workout ? [plural(sum.exercises, 'Übung', 'Übungen'), sum.sets ? plural(sum.sets, 'Arbeitssatz', 'Arbeitssätze') : 'ohne Werte abgehakt', l.duration ? fmtDurationShort(l.duration) : '', sessionKcalText(l)].filter(Boolean).join(' · ') : l.skipKind === 'skip' ? 'Training ausgelassen' : l.skipKind === 'sick' ? 'Krank – zählt nicht zur Quote' : 'Als erledigt abgehakt'}</span>
                  </span>
                  <button type="button" class="btn btn--sm btn--tonal" data-day-open="${l.id}">Öffnen</button>
                  <button type="button" class="icon-btn" data-day-delete="${l.id}" aria-label="Eintrag löschen">${icon('trash')}</button>
                </div>`;
            })}
          </div>
        </div>` : ''}

      ${!logs.length && !future ? html`
        <div class="sheet-section">
          <p class="overline">Nachtragen</p>
          <div class="pick-list">
            <button type="button" class="pick-item" data-day-rest>
              <span class="row-icon">${icon('moon')}</span>
              <span class="pick-main">Als Pausentag abhaken</span>
            </button>
            ${trainSplits.map((sp) => html`
              <button type="button" class="pick-item" data-day-quick="${sp.id}">
                <span class="row-icon row-icon--accent">${icon('bolt')}</span>
                <span class="pick-main">${sp.name}<small>Mit den letzten Werten abhaken</small></span>
              </button>`)}
          </div>
        </div>` : ''}

      ${!logs.length && future ? html`<p class="form-intro" style="margin-bottom:16px">Dieser Tag liegt in der Zukunft. Du kannst dir den geplanten Trainingstag ansehen.</p>` : ''}

      <div class="sheet-section">
        <button type="button" class="btn ${logs.length ? 'btn--soft' : 'btn--primary'} btn--lg btn--block" data-day-train>
          ${icon('dumbbell')}${future ? 'Geplanten Tag ansehen' : (logs.length ? 'Weitere Einheit eintragen' : 'Im Training eintragen')}
        </button>
      </div>`,
    onMount(el, h) {
      el.addEventListener('click', async (e) => {
        const open = e.target.closest('[data-day-open]');
        const del = e.target.closest('[data-day-delete]');
        const quick = e.target.closest('[data-day-quick]');
        if (open) {
          if (!(await guardUnsaved())) return;
          const sess = S.sessions.find((s) => s.id === open.dataset.dayOpen);
          h.close();
          if (sess) openSessionInWorkout(sess);
        } else if (del) {
          h.close();
          deleteSessionWithUndo(del.dataset.dayDelete);
        } else if (e.target.closest('[data-day-rest]')) {
          h.close();
          const { record } = logRestDay(date);
          afterCalendarLog(record, `${fmtDate(date, 'day')} als Pausentag abgehakt`);
        } else if (quick) {
          const { record, skipped, withoutValues } = quickLogSplit(date, quick.dataset.dayQuick);
          if (!record) {
            toast('Dieser Trainingstag enthält keine Übungen. Trage ihn im Training ein.', { type: 'warn' });
            return;
          }
          h.close();
          afterCalendarLog(record, withoutValues
            ? `${shortSplitName(record.splitName)} ohne Werte abgehakt – es gibt noch keine Vorwerte`
            : `${shortSplitName(record.splitName)} eingetragen${skipped ? ` · ${plural(skipped, 'Übung', 'Übungen')} ohne Vorwerte ausgelassen` : ''}`);
        } else if (e.target.closest('[data-day-train]')) {
          if (!(await guardUnsaved())) return;
          h.close();
          const hasLogs = Idx.sessionsOn(date).length > 0;
          if (hasLogs) {
            const split = splitForDate(date);
            const splitId = split ? split.id : '';
            S.draft = startedDraftFor(date, splitId) || buildDraftForSplit(splitId, date);   // angefangenen Entwurf nicht überschreiben
          } else {
            openDay(date);
          }
          Persist.draftNow();
          switchTab('workout');
        }
      });
    }
  });
  return handle;
}

/** Nach „Abhaken“ im Kalender: Ansicht auffrischen + Rückgängig anbieten. */
function afterCalendarLog(record, message) {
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

export function openSessionInWorkout(sess) {
  S.draft = draftFromSession(sess);
  Persist.draftNow();
  switchTab('workout');
}
