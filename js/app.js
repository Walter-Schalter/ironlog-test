/* ==========================================================================
   IRONLOG · Einstieg: Start, Lebenszyklus, PWA, Test-Zugang.
   ========================================================================== */

import {
  APP_VERSION, APP_BUILD, BACKUP_VERSION, MAX_TIMER_SEC, THEME_KEY, THEMES, themeById, CHANGELOG
} from './constants.js';
import {
  $, esc, raw, html, icon, todayIso, isValidIso, addDays, fmtNum, numToInput, parseNum, parseKcal
} from './utils.js';
import { Storage } from './storage.js';
import {
  isWorkoutSession, DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, BW_BELT_KG, readBwFields, resolveBwConfig,
  calcBodyweightBase, calcBodyweightTotal, effectiveReps, calcE1RM, calcSetVolume, fmtTimer, lastSetDoneAt, sinceSetEntry, fmtSinceSet, weekdaysInName,
  splitWeekdays, detectSetPR, sessionPRs, splitParts, joinSplitName
} from './workout-math.js';
import { computeMuscleHeatmap } from './heatmap.js';
import { normMealTemplate, normTemplateList, templateTotals } from './meal-templates.js';
import { computeWeekReview, listAvailableWeeks } from './week-review.js';
import {
  capForgottenTimer, entryBwState, effectiveDraftSet, fmtSetShort, sessionSummary, lastPerformance,
  draftFromSession, openDay, RESUME_WINDOW_MS, draftElapsedSec, hasUnsavedEdits, completeSet, cleanDraftSet,
  upsertSession, finishDraft, weeklyVolume, calendarMonth, dayStatus, splitForDate, uncompleteSet, pendingRows, restoreView, progressionGroups
} from './training-logic.js';
import {
  S, Idx, normExercise, normMachine, normSplit, normSet, normEntry, normSession, normDraft, inferCategory, loadState, Persist
} from './state.js';
import { createExercise, updateExercise, deleteExercise, createMachine, updateMachine, deleteMachine, setSplitDays, createSplit, deleteSplit, plannedMuscleSets, suggestSets } from './plan-logic.js';
import { buildBackupPayload, parseJsonLenient, parseBackup, applyBackup, factoryReset } from './backup.js';
import {
  resyncIfStale, initDelegation, Back, initViewportTracking, toast, Sheets, switchTab, renderView
} from './ui.js';
import { Actions } from './registry.js';
import './registry.js';
import './dialogs.js';
import { draftPrScope, draftSiblingSets, prChipLabel } from './view-training.js';
import './view-stats.js';
import { initSortable } from './view-plan.js';
import { storedTheme, applyTheme, App, detectStandalone } from './view-data.js';
import {
  RECIPE_MAX_GRAMS, normPortion, normFood, normNutriEntry, normGoal, isTrainingDay, normGoalList, entryValues,
  sumEntries, valuesFor, maxAmountForKcal, goalGap, normNetDraft, netAnalysisCalc, mealsOf, withTypedCount, amountText,
  splitAmount, amountFor, namesPortion
} from './nutrition-logic.js';
import {
  hasSidedMeasures, BODY_KEYS, normWeight, prevBodyValue, checkinDeltas, latestBodyValues, mergeCheckins,
  normWeightList, weightOn, linSlope, weightStats, WG, normWeightGoals, withWeightTarget, weightGoalStatus, linFit,
  weightTrend, hallDays, weightForecast, fmtForecastSpan, fmtApproxDate, forecastHint, ENERGY, trendCurve,
  sessionEnergy, eatByDate, bodyFigureModel, smoothPath, bodyFigureGeometry,
  normBodyProfile, navyBodyFat, rfmBodyFat, hybridBodyFat, bodyAnchor, estimateTdee, proteinPerKg
} from './body-logic.js';
import { parseCsv, importDateTime, parseNutritionImport, mergeNutritionImport } from './nutrition-import.js';
import {
  normCreatineList, DAILY_CREATINE_ID, defaultDailies, normDailyItem, normDailyList, normDailyLog, isDailyDue,
  nextDailyDue, upcomingDailyDates, dailyScheduleLabel, calcMealStreak, Nutri
} from './nutrition-store.js';
import './view-nutrition.js';
import { goalTile } from './nutri-parts.js';
import './view-nutri-goals.js';
import './view-nutri-import.js';
import { searchFoods, openFoodPicker, openSharedText } from './view-nutrition-sheets.js';
import { openCheckinSheet, fmtSignedKg } from './view-body-sheets.js';
import { planGoals } from './goal-plan.js';
import { offToPrefill } from './view-scanner.js';
import { netDraftFlush } from './view-net-analysis.js';
import './view-nutrition-overview.js';
import { goalEffect, goalVsBurn, trainShare } from './view-body.js';
import { strengthTrend, mainGroup, plannedPerWeek } from './progress-logic.js';
import { savedWorkSets } from './view-recap.js';
import './view-dailies.js';

/* ==========================================================================
   13 · START
   Hochfahren, Lebenszyklus (Hintergrund / Tageswechsel), PWA-Anbindung.
   ========================================================================== */

function showFatal(err) {
  console.error('[IRONLOG] Start fehlgeschlagen:', err);
  const unavailable = err && err.code === 'IDB_UNAVAILABLE';
  const box = document.createElement('div');
  box.className = 'fatal';
  box.innerHTML = html`
    <div class="fatal-box" role="alert">
      <h1>IRONLOG konnte nicht starten</h1>
      <p>${unavailable
        ? 'Deine Daten liegen weiterhin auf diesem Gerät, die Datenbank antwortet aber gerade nicht. Schließe die App vollständig und öffne sie erneut.'
        : 'Beim Laden ist ein Fehler aufgetreten. Deine gespeicherten Daten wurden nicht verändert.'}</p>
      <code>${String((err && (err.message || err.name)) || err)}</code>
      <button type="button" class="btn btn--primary btn--lg btn--block" data-reload>Neu laden</button>
    </div>`.s;
  document.body.appendChild(box);
  box.querySelector('[data-reload]').addEventListener('click', () => window.location.reload());
  document.documentElement.classList.add('is-ready');
}

/* ---------- Lebenszyklus ------------------------------------------------------------ */
function setupLifecycle() {
  let lastActiveDay = todayIso();
  let hiddenAt = 0;

  // Beim Verlassen sichern – aber nur, wenn in DIESEM Fenster noch etwas Ungespeichertes anliegt (so hielt es
  // auch die alte Version). Ein Fenster, das nur angesehen wurde, schreibt nichts: sonst könnte ein alter, im
  // Hintergrund liegender Tab die Entwürfe überschreiben, die die App inzwischen an anderer Stelle gespeichert hat.
  const flush = () => {
    if (Persist.pending) Persist.draftNow();
    if (typeof netDraftFlush === 'function') netDraftFlush();   // offene Netto-Analyse: letzte Eingaben sofort sichern
  };

  // Hat ein anderes Fenster der App gespeichert, lädt dieses seinen Stand neu (siehe resyncIfStale). Kurz
  // gebündelt, damit eine Folge von Schreibvorgängen nur ein Neuladen auslöst.
  let resyncTimer = 0;
  const resyncSoon = () => { clearTimeout(resyncTimer); resyncTimer = setTimeout(resyncIfStale, 400); };
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', (e) => { if (e.persisted) resyncIfStale(); });
  window.addEventListener('focus', () => { resyncIfStale(); });
  window.addEventListener('storage', (e) => {
    if (e.key === Storage.REV_KEY) resyncSoon();
    if (e.key === THEME_KEY) { applyTheme(storedTheme()); if (S.ui.tab === 'data') renderView('data'); }   // Schema in einem anderen Fenster geändert
  });
  resyncSoon();   // falls ein anderes Fenster genau während des eigenen Starts gespeichert hat
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); flush(); return; }
    if (resyncIfStale()) return;
    // Zurück im Vordergrund: Hat inzwischen ein neuer Tag begonnen?
    const today = todayIso();
    // Nach langer Pause auch dann prüfen, wenn der Tageswechsel schon bemerkt war: Ein Training über Mitternacht bleibt
    // nachts offen, am Morgen gilt der neue Tag (wie nach einem Neustart, siehe restoreView)
    const longAway = hiddenAt > 0 && Date.now() - hiddenAt > RESUME_WINDOW_MS;
    if (today === lastActiveDay && !longAway) {
      if (hiddenAt && S.ui.tab === 'nutrition') renderView();                  // die Vorschläge hängen an der Uhrzeit
      return;
    }
    lastActiveDay = today;
    const d = S.draft;
    const nothingOpen = !d || (!d.touched && !hasUnsavedEdits());
    // Ungespeicherte Änderungen an einer alten Einheit bleiben offen, bis sie gespeichert oder verworfen sind
    if (d && d.date !== today && !hasUnsavedEdits() && (longAway || nothingOpen) && Sheets.stack.length === 0) {
      openDay(today);
      Persist.draftNow();
    }
    renderView();
  });

  // Haarlinie unter der Kopfzeile erst zeigen, wenn Inhalt darunter scrollt
  const bar = $('#appbar');
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { bar.classList.toggle('is-scrolled', window.scrollY > 4); document.documentElement.classList.toggle('is-reading', window.scrollY > 90); ticking = false; });
  }, { passive: true });

  let lastErrorToast = 0;
  Storage.onWriteError = () => {
    if (Date.now() - lastErrorToast < 8000 && $('#toast-root .toast--error')) return;      // eine Erfolgsmeldung danach darf den Fehler nicht verdecken
    lastErrorToast = Date.now();
    toast('Speichern fehlgeschlagen. Bitte erstelle ein Backup und starte die App neu.', { type: 'error', duration: 7000 });
  };
  window.addEventListener('unhandledrejection', (e) => { console.error('[IRONLOG] Unbehandelter Fehler:', e.reason); });
}

/* ---------- PWA ---------------------------------------------------------------------- */
function iconPngDataUrl(size, maskable) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0a0c';
  g.fillRect(0, 0, size, size);
  const k = (maskable ? 0.72 : 1) * (size / 512);
  const o = (size - 512 * k) / 2;
  g.strokeStyle = '#34d399';
  g.lineWidth = 40 * k;
  g.lineCap = 'round';
  g.beginPath();
  for (const [x1, y1, x2, y2] of [[176, 256, 336, 256], [176, 172, 176, 340], [112, 212, 112, 300], [336, 172, 336, 340], [400, 212, 400, 300]]) {
    g.moveTo(o + x1 * k, o + y1 * k);
    g.lineTo(o + x2 * k, o + y2 * k);
  }
  g.stroke();
  return c.toDataURL('image/png');
}

/* Service Worker (sw.js): Offline-Start und Aktualisierung.
   Ablauf einer Aktualisierung: Der Service Worker liefert die App sofort aus seinem Cache und
   sieht im Hintergrund nach, ob auf dem Server eine neue index.html liegt. Wenn ja, meldet er
   UPDATE_READY – die neue Fassung liegt dann schon bereit und wird mit „Neu starten“ (oder
   beim nächsten Öffnen) aktiv. Damit der Hinweis nie verloren geht, meldet sich die App nach
   dem Start zusätzlich selbst (CLIENT_READY mit ihrer Build-Kennung). */
const SwLink = { reg: null, lastCheck: 0, RECHECK_MS: 30 * 60 * 1000 };

function swAvailable() {
  try { return 'serviceWorker' in navigator && Boolean(navigator.serviceWorker) && /^https?:$/.test(location.protocol); } catch (_) { return false; }
}

/** Hinweis „Neue Version“ – erst zeigen, wenn die Oberfläche steht (sonst holt boot() ihn nach). */
function announceUpdate() {
  if (!App.updateReady || App.updateAnnounced || !document.documentElement.classList.contains('is-ready')) return;
  App.updateAnnounced = true;
  if (S.ui.tab === 'data') renderView('data');
  toast('Neue Version von IRONLOG geladen', { type: 'success', duration: 9000, action: { label: 'Neu starten', run: restartApp } });
}

/** Offene Eingaben sichern, dann neu laden – die neue Fassung liegt bereits im Cache. */
export function restartApp() {
  const reload = () => window.location.reload();
  Promise.resolve(Persist.draftNow()).then(reload, reload);
}

/** So früh wie möglich zuhören: Nachrichten des Service Workers dürfen nicht vor dem Laden der Daten verpuffen. */
function listenForUpdates() {
  if (!swAvailable()) return;
  try {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (!e.data || e.data.type !== 'UPDATE_READY') return;
      App.updateReady = true;
      announceUpdate();
    });
    if (typeof navigator.serviceWorker.startMessages === 'function') navigator.serviceWorker.startMessages();
  } catch (_) { /* ohne Service Worker weiter */ }
}

function swHello(check = false) {
  try {
    // Wird gerade eine neue Fassung eingewechselt, die alte in Ruhe lassen: Eine Nachricht würde sie noch einmal starten
    // und den Wechsel bis zu 30 Sekunden aufhalten. Danach meldet sich „controllerchange“.
    if (SwLink.reg && SwLink.reg.waiting) return;
    const target = navigator.serviceWorker.controller || (SwLink.reg && SwLink.reg.active);
    if (target) target.postMessage({ type: 'CLIENT_READY', build: APP_BUILD, url: location.href.split('#')[0], check });
  } catch (_) { /* Service Worker gerade nicht erreichbar */ }
}

function setupServiceWorker() {
  if (!swAvailable()) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', () => swHello());        // eine neue sw.js hat übernommen
  const greeted = Boolean(sw.controller);                          // sofort melden, nicht erst nach einem laufenden Update
  if (greeted) swHello();
  sw.register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => { SwLink.reg = reg; return sw.ready; })
    .then((reg) => { SwLink.reg = reg; SwLink.lastCheck = Date.now(); if (!greeted && !sw.controller) swHello(); })
    .catch(() => { /* keine sw.js neben der Seite (Einzeldatei) → App läuft trotzdem */ });

  // Die App bleibt auf dem Handy oft tagelang im Hintergrund geöffnet: beim Zurückkehren gelegentlich nach Updates sehen
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
    if (!SwLink.reg || Date.now() - SwLink.lastCheck < SwLink.RECHECK_MS) return;
    SwLink.lastCheck = Date.now();
    swHello(true);
    try { SwLink.reg.update().catch(() => {}); } catch (_) { /* nicht unterstützt */ }
  });
}

/**
 * „Nach Updates suchen“ in den Einstellungen: jetzt sofort beim Server nachsehen. onState meldet jeden Schritt:
 * search → current | offline | failed | none, bei einer neuen Fassung load, danach App.updateReady (UPDATE_READY) oder failed.
 */
export async function checkForUpdate(onState) {
  onState('search');
  if (navigator.onLine === false) return onState('offline');
  const reg = SwLink.reg;
  if (!reg) return onState('none');
  const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  SwLink.lastCheck = Date.now();
  // Schon während der Suche mitschreiben: Reißt das Netz gleich beim Laden ab, ist die neue Fassung danach wieder weg
  let fresh = reg.installing || reg.waiting;
  const found = () => { fresh = reg.installing || fresh; };
  reg.addEventListener('updatefound', found);
  // Ohne Frist hinge die Suche in einem WLAN ohne Internet; die halbe Sekunde zeigt, dass etwas passiert ist
  const update = Promise.race([reg.update().then(() => true, () => false), wait(20000).then(() => false)]);
  const [reached] = await Promise.all([update, wait(500)]);
  reg.removeEventListener('updatefound', found);
  if (App.updateReady) return onState('');
  if (!reached && !fresh) return onState(navigator.onLine === false ? 'offline' : 'failed');
  if (!fresh) return onState('current');
  const lost = () => { if (!App.updateReady) onState('failed'); };
  if (fresh.state === 'redundant') return lost();
  onState('load');
  fresh.addEventListener('statechange', () => { if (fresh.state === 'redundant') lost(); });
  return wait(90000).then(() => { if (App.updateCheck.state === 'load') lost(); });
}

/** Manifest & Icons: liegen sie als Dateien neben der index.html? Sonst Ersatz erzeugen,
    damit die App auch als einzelne Datei installierbar bleibt. Ohne Netz bleibt alles, wie es ist. */
async function setupManifest() {
  let res;
  try { res = await fetch('manifest.webmanifest', { cache: 'no-cache' }); } catch (_) { return; }
  let valid = false;
  if (res.ok) {
    try { const m = await res.json(); valid = Boolean(m && Array.isArray(m.icons) && m.icons.length); } catch (_) { valid = false; }
  }
  if (valid) return;
  if (res.ok || res.status === 404 || res.status === 410) {
    try {
      const manifest = {
        name: 'IRONLOG', short_name: 'IRONLOG', description: 'Training und Ernährung protokollieren. Offline, lokal, ohne Konto.',
        lang: 'de', start_url: location.href.split('#')[0], scope: new URL('./', location.href).href,
        display: 'standalone', orientation: 'portrait', background_color: '#000000', theme_color: '#000000',
        icons: [
          { src: iconPngDataUrl(192, false), sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: iconPngDataUrl(512, false), sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: iconPngDataUrl(512, true), sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      };
      const link = document.getElementById('manifest-link');
      if (link) link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' }));
      const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
      if (appleLink) appleLink.href = iconPngDataUrl(180, false);
    } catch (_e) { /* ohne Manifest weiter */ }
  }
}

async function setupPwa() {
  detectStandalone();
  applyTheme(storedTheme());                    // Leistenfarbe passend zum gespeicherten Farbschema

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    App.installPrompt = e;
    if (S.ui.tab === 'data') renderView('data');
  });
  window.addEventListener('appinstalled', () => {
    App.installPrompt = null;
    detectStandalone();
    if (S.ui.tab === 'data') renderView('data');
  });

  if (navigator.storage && navigator.storage.persisted) {
    try {
      App.persisted = await navigator.storage.persisted();
      // Still nachfragen, wo es ohne Dialog geht (installierte App / Chrome-Heuristik)
      if (!App.persisted && (App.isStandalone || App.isIos) && navigator.storage.persist) App.persisted = await navigator.storage.persist();
    } catch (_) { /* nicht unterstützt */ }
  }

  if (!/^https?:$/.test(location.protocol)) return;        // als lokale Datei geöffnet: kein Manifest, kein Service Worker
  setupServiceWorker();
  await setupManifest();
}

/** Nach dem ersten gespeicherten Eintrag um dauerhaften Speicher bitten (sinnvoller Moment). */
export function requestPersistence() {
  if (App.persisted || !navigator.storage || !navigator.storage.persist) return;
  navigator.storage.persist().then((ok) => { App.persisted = ok; }).catch(() => {});
}

/* ---------- Hochfahren ---------------------------------------------------------------- */
/** Einstieg über das App-Symbol (langer Druck) oder „Teilen“ aus einer anderen App: Adresse lesen und gleich säubern. */
function takeLaunch() {
  const q = new URLSearchParams(location.search);
  const text = ['title', 'text', 'url'].map((k) => (q.get(`share_${k}`) || '').trim()).filter(Boolean).join('\n').slice(0, 4000);
  const go = text ? 'share' : q.get('go');
  if (!go) return null;
  history.replaceState(history.state, '', location.pathname + location.hash);
  return { go, text };
}
function runLaunch({ go, text }) {
  if (go === 'weight') { switchTab('body'); openCheckinSheet(); return; }
  if (!['food', 'scan', 'share'].includes(go)) return;
  switchTab('nutrition');
  if (go === 'food') openFoodPicker({ date: todayIso() });
  else if (go === 'scan') Actions['nutri-scan']();
  else if (text) openSharedText(text);
}

async function boot() {
  const launch = takeLaunch();
  initDelegation();
  Back.init();
  initViewportTracking();
  initSortable();
  listenForUpdates();
  try {
    await loadState();
    await Nutri.load();       // Fehler hier legen nur das Ernährungsmodul still, nicht die App
  } catch (err) {
    showFatal(err);
    return;
  }
  setupLifecycle();
  switchTab('workout');
  document.documentElement.classList.add('is-ready');
  announceUpdate();
  if (launch) runLaunch(launch);
  setupPwa().catch((e) => console.warn('[IRONLOG] PWA-Einrichtung:', e));
  maybeShowChangelogV2().catch((e) => console.warn('[IRONLOG] Start-Meldung:', e));
}

/**
 * Einmalige Willkommens-Meldung. Der Status liegt in meta (seenChangelogV2) und wird schon beim
 * Öffnen gesetzt – so erscheint sie auch nach Abbruch, Reload oder Update nie wieder (nur nach komplettem
 * Zurücksetzen). Wartet, bis kein anderes Sheet offen ist.
 */
async function maybeShowChangelogV2() {
  if (await Storage.getMeta('seenChangelogV2')) return;
  let tries = 0;
  while ((Sheets.stack.length || document.visibilityState === 'hidden') && tries < 120) {
    await new Promise((r) => setTimeout(r, 1000));
    tries += 1;
  }
  if (Sheets.stack.length) return;                                 // nächster Start
  // Zuerst speichern (in einer Transaktion: ein zweites offenes Fenster zeigt sie dann nicht nochmal)
  let first = false;
  await Storage.updateMeta('seenChangelogV2', (cur) => { first = !cur; return true; });
  if (!first) return;
  Sheets.open({
    title: 'Willkommen bei IRONLOG',
    body: html`
      <ul class="cl-list">
        <li>${icon('dumbbell')}<span><b>Training</b>Satz antippen, fertig. Die Werte vom letzten Mal stehen schon da.</span></li>
        <li>${icon('apple')}<span><b>Ernährung</b>Suchen, scannen oder einfügen. Du siehst, was heute noch reinpasst.</span></li>
        <li>${icon('chart')}<span><b>Fortschritt</b>Wo du stärker wirst und wo es hakt.</span></li>
        <li>${icon('plan')}<span><b>Plan</b>Ein Beispielplan ist schon drin. Passe ihn an, wie du trainierst.</span></li>
      </ul>
      <p class="hint" style="margin-top:16px">Alles bleibt auf diesem Gerät, ohne Konto und ohne Internet. Ein Backup machst du unter Plan, Zahnrad.</p>
      <button type="button" class="btn btn--primary btn--lg btn--block" data-act="layer-close" style="margin-top:16px">Los geht’s</button>`
  });
}

// Kleiner Diagnose-Zugang für die Browser-Konsole (nur lesend gedacht)
window.IRONLOG = { version: APP_VERSION, build: APP_BUILD, get state() { return S; }, get storageMode() { return Storage.mode; } };

// Test-Zugang für tests/run.mjs: nur wenn die Testumgebung ihn VOR dem Laden anfordert – die App startet dann nicht.
if (window.__IRONLOG_TEST__ && typeof window.__IRONLOG_TEST__ === 'object') {
  Object.assign(window.__IRONLOG_TEST__, {
    S, Idx, Nutri, MAX_TIMER_SEC, BACKUP_VERSION, APP_BUILD,
    todayIso, addDays, isValidIso, parseNum,
    normSet, normEntry, normSession, normSplit, normDraft, splitWeekdays, weekdaysInName, isWorkoutSession,
    effectiveReps, calcE1RM, calcSetVolume, lastPerformance,
    capForgottenTimer, draftElapsedSec, fmtTimer,
    buildBackupPayload, parseBackup,
    normFood, normNutriEntry, normGoal, normGoalList, inferCategory, isTrainingDay, entryValues, sumEntries, valuesFor,
    maxAmountForKcal, netAnalysisCalc,
    normWeight, normWeightList, weightOn, weightStats, estimateTdee, proteinPerKg, linSlope,
    prevBodyValue, checkinDeltas, latestBodyValues, mergeCheckins, BODY_KEYS,
    trendCurve, sessionEnergy, eatByDate, ENERGY, parseKcal, splitParts, joinSplitName, setSplitDays, createSplit, deleteSplit, plannedMuscleSets, suggestSets, goalTile, mealsOf, withTypedCount, amountText, goalGap, normNetDraft, normBodyProfile, bodyFigureModel, bodyFigureGeometry, smoothPath, navyBodyFat, rfmBodyFat, hybridBodyFat, bodyAnchor,
    parseCsv, importDateTime, parseNutritionImport, mergeNutritionImport, parseJsonLenient,
    CHANGELOG, THEMES, themeById, WG, normWeightGoals, withWeightTarget, weightGoalStatus, linFit, weightTrend, hallDays, weightForecast, fmtForecastSpan, fmtApproxDate, forecastHint,
    finishDraft, calendarMonth, dayStatus, openDay, splitForDate, uncompleteSet, pendingRows, restoreView, lastSetDoneAt, sinceSetEntry, fmtSinceSet, upsertSession,
    html, raw, esc, sessionSummary, searchFoods, splitAmount, amountFor, namesPortion, planGoals, numToInput, fmtNum, RECIPE_MAX_GRAMS, normPortion,
    normMealTemplate, normTemplateList, templateTotals, normCreatineList,
    DAILY_CREATINE_ID, defaultDailies, normDailyItem, normDailyList, normDailyLog, isDailyDue, nextDailyDue, upcomingDailyDates, dailyScheduleLabel, calcMealStreak, applyBackup,
    detectSetPR, computeMuscleHeatmap, hasSidedMeasures, draftSiblingSets, draftPrScope, prChipLabel, factoryReset, savedWorkSets,
    fmtSetShort, offToPrefill, computeWeekReview, listAvailableWeeks,
    normExercise, normMachine, DEFAULT_BW_PCT, DEFAULT_BW_CLOTHING_KG, BW_BELT_KG,
    readBwFields, resolveBwConfig, calcBodyweightBase, calcBodyweightTotal, entryBwState,
    createExercise, updateExercise, deleteExercise, createMachine, updateMachine, deleteMachine, completeSet, draftFromSession, cleanDraftSet,
    weeklyVolume, sessionPRs, effectiveDraftSet, progressionGroups, strengthTrend, mainGroup, plannedPerWeek, goalEffect, goalVsBurn, trainShare, fmtSignedKg
  });
} else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
