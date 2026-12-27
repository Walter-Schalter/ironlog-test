/* Ansicht Ernährung: Tracking, Teil-Import und Ernährungsziele. */

import {
  $, raw, html, cls, icon, todayIso, isValidIso, addDays, fmtDate, relativeDay, fmtNum, numToInput, parseKcal,
  clamp, plural, debounce, haptic, ringSvg, patch
} from './utils.js';
import { S } from './state.js';
import {
  reportError, toast, Sheets, confirmDialog, switchTab, renderView, segmented, infoNote, emptyState
} from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { App } from './view-data.js';
import {
  NUTRI_KEYS, NUTRI_META, TIME_RE, fmtN, fmtG, nonNeg, isTrainingDay, entryValues, sumEntries, goalGap
} from './nutrition-logic.js';
import { normWeightList, weightOn, proteinPerKg } from './body-logic.js';
import { parseNutritionImport, mergeNutritionImport } from './nutrition-import.js';
import { Nutri } from './nutrition-store.js';
import { nutriOverviewMarkup } from './view-nutrition-overview.js';
import { fmtKg } from './view-body.js';

/* ---------- Ansicht ------------------------------------------------------------------ */
export const nutriDate = () => (S.ui.nutri.date && isValidIso(S.ui.nutri.date) ? S.ui.nutri.date : todayIso());

Views.nutrition = {
  header() {
    const date = nutriDate();
    let subtitle = '';
    if (S.ui.nutri.tab === 'track') {
      const n = Nutri.entriesOn(date).length;
      subtitle = n ? plural(n, 'Eintrag', 'Einträge') : '';
    }
    return {
      title: 'Ernährung',
      subtitle,
      actions: S.ui.nutri.tab === 'track' && date !== todayIso()
        ? html`<button type="button" class="pill-btn pill-btn--accent" data-act="nutri-today">${icon('undo')}Heute</button>` : '',
      extra: segmented({
        act: 'nutri-tab', value: S.ui.nutri.tab, label: 'Bereich der Ernährung',
        options: [{ value: 'track', label: 'Tracking' }, { value: 'overview', label: 'Übersicht' }]
      })
    };
  },
  render() {
    const host = $('#view-nutrition');
    if (!Nutri.loaded) {
      patch(host, html`<div class="card">${emptyState({
        iconName: 'alert', title: 'Ernährungsdaten nicht erreichbar',
        text: 'Die gespeicherten Einträge konnten gerade nicht gelesen werden. Deine Daten sind unverändert.',
        action: html`<button type="button" class="btn btn--primary" data-act="nutri-retry">Erneut versuchen</button>`
      })}</div>`);
      return;
    }
    if (S.ui.nutri.tab === 'overview') {
      patch(host, nutriOverviewMarkup());
    } else {
      patch(host, nutriTrackMarkup());
    }
  }
};

Actions['nutri-retry'] = async () => { await Nutri.load(); renderView(); };

Actions['nutri-tab'] = (el) => {
  if (S.ui.nutri.tab === el.dataset.v) return;
  S.ui.nutri.tab = el.dataset.v;
  haptic();
  renderView('nutrition');
  window.scrollTo(0, 0);
};

/* ---------- Tracking ---------------------------------------------------------------- */
function nutriMeter(key, eaten, goal, kg = null) {
  const m = NUTRI_META[key];
  const open = S.ui.nutri.detail === key;
  const pct = goal ? eaten / goal : 0;
  const over = goal && pct > 1.0001;
  const pctText = goal ? `${fmtNum(Math.round(pct * 100), 0)} %` : '';
  const gap = goalGap(key, eaten, goal);
  // Fußzeile: Kalorien → Rest bzw. Überschuss; Eiweiß → g/kg (mit Gewicht), sonst ebenfalls der Rest
  let foot = '';
  let footCls = '';
  if (key === 'protein' && kg) {
    foot = `${fmtNum(Math.round(proteinPerKg(eaten, kg) * 100) / 100, 2)}${goal ? ` / ${fmtNum(Math.round(proteinPerKg(goal, kg) * 100) / 100, 2)}` : ''} g/kg`;
  } else if (gap.state === 'open') {
    foot = `noch ${fmtN(key, gap.value)} ${m.unit}`;
  } else if (gap.state === 'over') {
    foot = key === 'kcal' ? `drüber +${fmtN(key, gap.value)} ${m.unit}` : `+${fmtN(key, gap.value)} ${m.unit} über Ziel`;
    footCls = key === 'kcal' ? 'is-over' : 'is-good';
  } else if (gap.state === 'exact') {
    foot = 'Ziel genau erreicht';
    footCls = 'is-good';
  }
  return html`
    <button type="button" class="${cls('nmeter', open && 'is-open', over && key !== 'protein' && 'is-over', over && key === 'protein' && 'is-over-good', !goal && 'no-goal')}" data-act="nutri-meter" data-key="${key}"
            aria-expanded="${open ? 'true' : 'false'}"
            aria-label="${m.label}: ${fmtN(key, eaten)} ${m.unit} gegessen${goal ? `, Ziel ${fmtN(key, goal)} ${m.unit}, ${pctText}` : ', kein Ziel festgelegt'}">
      <span class="nmeter-top">
        <span class="nmeter-head">
          <span class="nmeter-name">${m.label}</span>
          <span class="nmeter-val num"><b>${fmtN(key, eaten)}</b></span>
          <span class="nmeter-goal num">${goal ? `/ ${fmtN(key, goal)} ${m.unit}` : m.unit}</span>
        </span>
        <span class="nmeter-ring">${raw(ringSvg(goal ? pct : 0, 54, 6))}<span class="nmeter-pct num">${goal ? html`${fmtNum(Math.round(pct * 100), 0)}<small>%</small>` : '–'}</span></span>
      </span>
      <span class="${cls('nmeter-foot num', footCls)}">${foot || raw('&nbsp;')}</span>
      <span class="nmeter-detail" ${open ? '' : raw('hidden')}>
        ${goal
          ? html`<span><em>Gegessen</em><b class="num">${fmtN(key, eaten)} ${m.unit}</b></span>
                 <span><em>Ziel</em><b class="num">${fmtN(key, goal)} ${m.unit}</b></span>
                 <span><em>Erreicht</em><b class="num">${pctText}</b></span>
                 ${goalGapRow(key, eaten, goal)}
                 ${key === 'protein' && kg ? html`<span><em>Pro kg (${fmtKg(kg)})</em><b class="num">${fmtNum(Math.round(proteinPerKg(eaten, kg) * 100) / 100, 2)} g/kg</b></span>` : ''}`
          : html`<span class="nmeter-nogoal">Kein Ziel festgelegt – unter Plan › Ernährungsziele eintragen.</span>`}
      </span>
    </button>`;
}

function goalGapRow(key, eaten, goal) {
  const gap = goalGap(key, eaten, goal);
  const unit = NUTRI_META[key].unit;
  if (gap.state === 'open') return html`<span class="nmeter-gap"><em>Noch offen</em><b class="num">${fmtN(key, gap.value)} ${unit}</b></span>`;
  if (gap.state === 'over') return html`<span class="nmeter-gap is-over"><em>Über Ziel</em><b class="num">+${fmtN(key, gap.value)} ${unit}</b></span>`;
  if (gap.state === 'exact') return html`<span class="nmeter-gap is-exact"><em>Über Ziel</em><b class="num">0 ${unit}</b></span>`;
  return '';
}

function nutriMini(key, eaten, goal) {
  const m = NUTRI_META[key];
  const pct = goal ? clamp(eaten / goal, 0, 1) : 0;
  return html`
    <div class="nmini" data-k="${key}">
      <span class="nmini-label">${m.short}</span>
      <span class="nmini-val num"><b>${fmtN(key, eaten)}</b>${goal ? html`<i>/${fmtN(key, goal)}</i>` : ''}<small> g</small></span>
      <span class="nmini-track" ${goal ? '' : raw('hidden')}><i style="transform:scaleX(${pct.toFixed(3)})"></i></span>
    </div>`;
}

function nutriTrackMarkup() {
  const date = nutriDate();
  const today = todayIso();
  const entries = Nutri.entriesOn(date);
  const tot = sumEntries(entries);
  const goal = Nutri.goalFor(date) || {};
  const rel = relativeDay(date);
  const streak = Nutri.mealStreak(today);
  const dailyStat = Nutri.dailyStatusOn(date);
  const rows = entries.map((e) => {
    const v = entryValues(e);
    const amount = e.quick
      ? (e.portion ? `${fmtNum(e.portion.count, 1)} × ${e.portion.label}` : 'Schnell eingetragen')
      : (e.portion ? `${fmtNum(e.portion.count, 1)} × ${e.portion.label} · ${fmtG(e.grams)}` : fmtG(e.grams));
    return html`
      <div class="nrow" data-key="${e.id}">
        <span class="ntime">
          <span class="ntime-text num" aria-hidden="true">${e.time}</span>
          <input type="time" class="ntime-input" value="${e.time}" data-change="nutri-time" data-act="open-picker" data-id="${e.id}"
                 aria-label="Uhrzeit von ${e.name}: ${e.time}. Tippen zum Ändern">
        </span>
        <button type="button" class="nrow-main" data-act="nutri-entry" data-id="${e.id}">
          <span class="nrow-text">
            <span class="nrow-title">${e.name}${e.kind === 'recipe' ? html` <span class="badge">Netto</span>` : ''}</span>
            <span class="nrow-sub num">${amount}</span>
          </span>
          <span class="nrow-end num"><b>${fmtN('kcal', v.kcal)}</b><small>kcal</small><i>${fmtN('protein', v.protein)} g E</i></span>
        </button>
      </div>`;
  });

  return html`
    <div class="weekbar nutri-daybar">
      <div class="weekbar-label">
        <b>${rel || fmtDate(date, 'day')}</b>
        <span class="num">${rel ? fmtDate(date, 'day') : fmtDate(date, 'numeric')}</span>
        <button type="button" class="${cls('nstreak', streak.count > 0 && 'is-on', streak.activeToday && 'is-today')}" data-act="nutri-streak"
                aria-label="Mahlzeiten-Serie: ${plural(streak.count, 'Tag', 'Tage')} in Folge">
          ${icon('flame')}<span class="num">${streak.count}</span>
        </button>
      </div>
      <div class="weekbar-nav">
        <button type="button" class="icon-btn" data-act="nutri-day" data-dir="-1" aria-label="Vorheriger Tag">${icon('chevron-left')}</button>
        <button type="button" class="icon-btn" data-act="nutri-day" data-dir="1" aria-label="Nächster Tag" ${date >= today ? raw('disabled') : ''}>${icon('chevron-right')}</button>
        <span class="icon-btn datepick">
          ${icon('calendar')}
          <input type="date" class="datepick-input" value="${date}" max="${today}" data-change="nutri-pick-date" data-act="open-picker" aria-label="Datum wählen">
        </span>
      </div>
    </div>

    <section class="card nsum" aria-label="Tagesstand">
      <div class="nmeters">
        ${nutriMeter('kcal', tot.kcal, goal.kcal)}
        ${nutriMeter('protein', tot.protein, goal.protein, weightOn(Nutri.weights, date))}
      </div>
      <div class="nminis">
        ${nutriMini('carbs', tot.carbs, goal.carbs)}
        ${nutriMini('fat', tot.fat, goal.fat)}
        ${nutriMini('fiber', tot.fiber, goal.fiber)}
      </div>
      ${goal.trainDay ? html`<p class="nsum-train">${icon('dumbbell')}<span>Trainingstag – es gilt dein Trainingstag-Ziel</span></p>` : ''}
      ${Nutri.hasGoals() ? '' : html`
        <button type="button" class="nsum-hint" data-act="nutri-goto-goals">${icon('target')}<span>Tagesziele festlegen</span>${icon('chevron-right')}</button>`}
    </section>

    <div class="nactions">
      <button type="button" class="btn btn--primary btn--lg" data-act="nutri-add">${icon('plus')}Eintragen</button>
      <button type="button" class="btn btn--tonal btn--lg" data-act="nutri-quick" aria-label="Schnell eintragen: Nährwerte direkt eingeben">${icon('bolt')}Schnell</button>
      <button type="button" class="btn btn--tonal btn--lg" data-act="nutri-scan" aria-label="Barcode scannen">${icon('scan')}Scan</button>
    </div>

    <div class="npower-bar">
      <button type="button" class="${cls('npower-btn', dailyStat.dueCount > 0 && dailyStat.doneCount === dailyStat.dueCount && 'is-done')}" data-act="nutri-dailies">
        ${icon('check-circle')}Daily${dailyStat.dueCount ? html` <span class="${cls('badge num', dailyStat.doneCount === dailyStat.dueCount && 'badge--accent')}">${dailyStat.doneCount}/${dailyStat.dueCount}</span>` : ''}
      </button>
      <button type="button" class="npower-btn" data-act="nutri-paste" aria-label="Import: Nährwerte aus Text oder Zwischenablage einfügen">${icon('clipboard')}Import</button>
    </div>

    ${entries.length ? html`
      <section class="card nlist" aria-label="Einträge">
        <div class="nlist-rows" data-animate-children>${rows}</div>
      </section>` : html`
      <div class="card">${emptyState({
        iconName: 'apple',
        title: date === today ? 'Heute noch nichts eingetragen' : 'Keine Einträge an diesem Tag',
        text: 'Lebensmittel suchen, Barcode scannen oder unter „Eintragen“ Einträge vom Vortag übernehmen.'
      })}</div>`}`;
}

Actions['nutri-meter'] = (el) => {
  const key = el.dataset.key;
  S.ui.nutri.detail = S.ui.nutri.detail === key ? null : key;
  haptic();
  renderView('nutrition');
};

Actions['nutri-streak'] = () => {
  haptic();
  const s = Nutri.mealStreak(todayIso());
  if (!s.count) {
    toast('Noch keine Serie – trage heute eine Mahlzeit ein, um sie zu starten.');
  } else if (s.activeToday) {
    toast(`Mahlzeiten-Serie: ${plural(s.count, 'Tag', 'Tage')} in Folge aktiv (Bestwert: ${plural(s.best, 'Tag', 'Tage')})`, { type: 'success' });
  } else {
    toast(`Serie bei ${plural(s.count, 'Tag', 'Tagen')} – trage heute noch eine Mahlzeit ein, damit sie weiterläuft.`);
  }
};

export function setNutriDate(date) {
  const today = todayIso();
  if (!isValidIso(date)) return;
  if (date > today) date = today;
  S.ui.nutri.date = date === today ? null : date;
  renderView('nutrition');
}
Actions['nutri-today'] = () => { haptic(); setNutriDate(todayIso()); };
Actions['nutri-day'] = (el) => { haptic(); setNutriDate(addDays(nutriDate(), Number(el.dataset.dir) || 0)); };
Changes['nutri-pick-date'] = (el) => { if (isValidIso(el.value)) setNutriDate(el.value); };
Actions['nutri-goto-goals'] = () => { S.ui.planTab = 'goals'; switchTab('plan'); };

Changes['nutri-time'] = (el) => {
  const e = Nutri.log.find((x) => x.id === el.dataset.id);
  if (!e) return;
  const t = String(el.value || '');
  if (!TIME_RE.test(t)) { el.value = e.time; return; }
  if (t === e.time) return;
  Nutri.saveEntries([{ ...e, time: t }]);
  if (App.isIos) {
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


/* ---------- Teil-Import: Ansicht --------------------------------------------------------- */
Actions['nutri-import'] = () => openNutritionImport();

export function openNutritionImport({ presetText = '', presetName = '' } = {}) {
  const st = { text: presetText, files: presetName ? [presetName] : [], result: null, busy: false };
  const analyse = () => {
    if (!st.text.trim()) { st.result = null; return; }
    // mehrere Dateien: einzeln lesen und zusammenfassen
    const parts = st.text.split('\u0000').filter((x) => x.trim());
    const agg = { ok: false, sources: [], entries: [], foods: [], checkins: [], goals: [], profile: null, weightGoals: null, skipped: 0, errors: [] };
    const results = parts.map(parseNutritionImport);
    // Samsung: „nutrition“ (Summe je Mahlzeit mit Makros) und „food_intake“ (Einzelposten) beschreiben dieselben Mahlzeiten
    const hasNutrition = results.some((r) => r.ok && r.kind === 'nutrition');
    for (const r of results) {
      if (r.ok && hasNutrition && r.kind === 'food_intake') {
        agg.errors.push('„food_intake“ übersprungen – dieselben Mahlzeiten stehen schon in „nutrition“ (sonst zählten sie doppelt).');
        continue;
      }
      if (r.ok) {
        agg.sources.push(r.source); agg.entries.push(...r.entries); agg.foods.push(...r.foods); agg.checkins.push(...r.checkins); agg.skipped += r.skipped;
        if (r.goals && r.goals.length && !agg.goals.length) agg.goals = r.goals;
        if (r.profile && (r.profile.heightCm || r.profile.sex) && !agg.profile) agg.profile = r.profile;
        if (r.weightGoals && r.weightGoals.target && !agg.weightGoals) agg.weightGoals = r.weightGoals;
      } else agg.errors.push(r.error);
    }
    // Ziele und Körperprofil aus einem IRONLOG-Backup: nur übernehmen, wenn hier noch keine vorhanden sind
    agg.takeGoals = agg.goals.length > 0 && Nutri.goals.length === 0;
    agg.takeProfile = Boolean(agg.profile) && !Nutri.profile.heightCm && !Nutri.profile.sex;
    agg.takeWeightGoals = Boolean(agg.weightGoals) && !Nutri.weightGoals.target;
    agg.checkins = normWeightList(agg.checkins);
    agg.ok = agg.entries.length + agg.foods.length + agg.checkins.length > 0;
    agg.preview = agg.ok ? mergeNutritionImport({ log: Nutri.log, foods: Nutri.foods, weights: Nutri.weights }, agg) : null;
    const dates = [...agg.entries.map((e) => e.date), ...agg.checkins.map((c) => c.date)].sort();
    agg.range = dates.length ? [dates[0], dates[dates.length - 1]] : null;
    st.result = agg;
  };
  if (st.text) analyse();

  const body = () => {
    const r = st.result;
    return html`
      <p class="form-intro" style="margin-bottom:12px">Fügt Ernährungseinträge und Körper-Check-ins hinzu, <b>ohne</b> etwas zu überschreiben. Doppeltes wird erkannt und übersprungen.</p>
      <label class="btn btn--tonal btn--lg btn--block file-btn">
        ${icon('upload')}<span>${st.files.length ? st.files.join(', ') : 'Datei(en) wählen'}</span>
        <input type="file" multiple ${App.isIos ? '' : raw('accept=".json,.csv,.txt,application/json,text/csv,text/plain"')} data-n-file aria-label="Import-Dateien wählen">
      </label>
      <div class="field" style="margin-top:12px">
        <label class="field-label" for="ni-text">… oder Text einfügen</label>
        <textarea class="input backup-area ni-text" id="ni-text" rows="4" placeholder='[{"date":"2026-11-30","time":"08:00","name":"Haferflocken","kcal":372,"protein":13.5}]' data-n-input="text">${st.files.length ? '' : st.text}</textarea>
      </div>
      <details class="ni-help">
        <summary class="text-btn text-btn--muted">Welche Formate gehen?</summary>
        <ul class="ni-list">
          <li><b>Samsung Health:</b> In Samsung Health › Einstellungen › „Persönliche Daten herunterladen“. Danach aus dem Ordner die Dateien <code>…nutrition….csv</code> (Mahlzeiten mit Makros) bzw. <code>…food_intake….csv</code> und <code>…weight….csv</code> auswählen – mehrere auf einmal gehen.</li>
          <li><b>JSON-Liste:</b> Objekte mit <code>date</code>, optional <code>time</code>, <code>name</code>, <code>kcal</code>, <code>carbs</code>, <code>protein</code>, <code>fat</code>, <code>fiber</code> – oder <code>kg</code> für Gewicht. Deutsche Namen (<code>Datum</code>, <code>Kalorien</code>, <code>Eiweiß</code> …) gehen auch.</li>
          <li><b>IRONLOG-Backup:</b> übernimmt nur Ernährung, Lebensmittel und Körper-Check-ins – Training bleibt unberührt.</li>
        </ul>
      </details>
      ${r ? (r.ok ? html`
        <div class="ni-preview">
          <p class="overline">Vorschau · ${r.sources.join(' + ')}</p>
          <ul class="confirm-list">
            <li><span>Neue Ernährungseinträge</span><b>${fmtNum(r.preview.counts.entries, 0)}</b></li>
            ${r.preview.counts.dupEntries ? html`<li><span>Schon vorhanden (übersprungen)</span><b>${fmtNum(r.preview.counts.dupEntries, 0)}</b></li>` : ''}
            ${r.foods.length ? html`<li><span>Neue Lebensmittel</span><b>${fmtNum(r.preview.counts.foods, 0)}</b></li>` : ''}
            <li><span>Neue Check-ins</span><b>${fmtNum(r.preview.counts.newCheckins, 0)}</b></li>
            ${r.goals.length ? html`<li><span>Ernährungsziele</span><b>${r.takeGoals ? 'werden übernommen' : 'bleiben unverändert'}</b></li>` : ''}
            ${r.profile ? html`<li><span>Größe & Geschlecht</span><b>${r.takeProfile ? 'werden übernommen' : 'bleiben unverändert'}</b></li>` : ''}
            ${r.weightGoals ? html`<li><span>Gewichtsziele</span><b>${r.takeWeightGoals ? 'werden übernommen' : 'bleiben unverändert'}</b></li>` : ''}
            ${r.preview.counts.filledCheckins ? html`<li><span>Check-ins ergänzt</span><b>${fmtNum(r.preview.counts.filledCheckins, 0)}</b></li>` : ''}
            ${r.range ? html`<li><span>Zeitraum</span><b class="num">${fmtDate(r.range[0], 'numeric')} – ${fmtDate(r.range[1], 'numeric')}</b></li>` : ''}
          </ul>
          ${r.skipped ? html`<p class="hint">${plural(r.skipped, 'Zeile ohne verwertbare Werte wird', 'Zeilen ohne verwertbare Werte werden')} übersprungen.</p>` : ''}
          ${r.errors.length ? html`<p class="hint" style="color:var(--warn)">${r.errors.join(' · ')}</p>` : ''}
          ${r.sources.some((x) => !/IRONLOG/.test(x)) && r.entries.length ? html`<p class="hint">Importierte Mahlzeiten erscheinen wie Schnell-Einträge (Werte für den ganzen Eintrag).</p>` : ''}
        </div>` : html`
        <div class="notice notice--warn">${icon('alert')}<div class="notice-text"><b>Nichts Verwertbares gefunden</b><span>${r.errors.join(' · ') || 'Bitte Format prüfen.'}</span></div></div>`) : ''}
      <p class="form-error" role="alert" hidden></p>
      <button type="button" class="btn btn--primary btn--lg btn--block" data-n="apply" style="margin-top:14px"
              ${r && r.ok && ((r.preview.counts.entries + r.preview.counts.foods + r.preview.counts.newCheckins + r.preview.counts.filledCheckins) > 0 || r.takeGoals || r.takeProfile || r.takeWeightGoals) && !st.busy ? '' : raw('disabled')}>
        ${st.busy ? 'Wird hinzugefügt …' : 'Hinzufügen'}
      </button>`;
  };

  Sheets.open({
    title: 'Ernährung & Körper hinzufügen',
    subtitle: 'Zusammenführen statt ersetzen',
    className: 'layer--tall',
    body: body(),
    onMount(el, handle) {
      const rerender = () => { if (!handle.closed) handle.setBody(body()); };
      const onText = debounce(() => { analyse(); rerender(); }, 350);
      el.addEventListener('input', (e) => {
        if (e.target.dataset.nInput === 'text') { st.text = e.target.value; st.files = []; onText(); }
      });
      el.addEventListener('change', (e) => {
        if (!e.target.matches('[data-n-file]')) return;
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        Promise.all(files.map((f) => f.text ? f.text() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = rej; r.readAsText(f); })))
          .then((texts) => {
            st.files = files.map((f) => f.name);
            st.text = texts.join('\u0000');
            e.target.value = '';
            analyse();
            rerender();
          })
          .catch(() => toast('Die Datei konnte nicht gelesen werden.', { type: 'error' }));
      });
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n="apply"]');
        if (!b || !st.result || !st.result.ok) return;
        e.preventDefault();
        st.busy = true;
        rerender();
        try {
          await Nutri.importMerge(st.result);
        } catch (err) {
          st.busy = false;
          rerender();
          reportError(err, 'nutri-import');
          return;
        }
        const c = st.result.preview.counts;
        handle.close();
        renderView();
        haptic('success');
        toast(`Hinzugefügt: ${plural(c.entries, 'Eintrag', 'Einträge')} · ${plural(c.newCheckins + c.filledCheckins, 'Check-in', 'Check-ins')}`, { type: 'success' });
      });
    }
  });
}

/* ---------- Plan › Ernährungsziele ---------------------------------------------------------- */
export function nutriGoalsMarkup() {
  const today = todayIso();
  const rec = Nutri.goalRecord(today);
  const cur = Nutri.goals.filter((x) => x.from <= today).pop() || null;
  const trainOn = Boolean(rec && rec.trainOn);
  const trainToday = isTrainingDay(today);
  const rows = (set, values) => NUTRI_KEYS.map((k) => html`
    <label class="ngoal-row">
      <span class="ngoal-name">${NUTRI_META[k].label}</span>
      <span class="input-unit">
        <input class="input num" type="text" inputmode="decimal" autocomplete="off"
               placeholder="${set === 'train' && rec && rec[k] ? numToInput(rec[k]) : '–'}"
               value="${values && values[k] ? numToInput(values[k]) : ''}"
               data-change="nutri-goal" data-set="${set}" data-k="${k}" data-select-on-focus enterkeyhint="done"
               aria-label="${set === 'train' ? 'Trainingstag-Ziel' : 'Tagesziel'} ${NUTRI_META[k].label} in ${NUTRI_META[k].unit}">
        <span>${NUTRI_META[k].unit}</span>
      </span>
    </label>`);
  const open = S.ui.nutri.goalHistOpen;
  const hist = Nutri.goals.slice().reverse();
  const fmtSet = (g, src) => NUTRI_KEYS.filter((k) => src[k]).map((k) => `${NUTRI_META[k].short} ${fmtN(k, src[k])}${k === 'kcal' ? '' : ' g'}`).join(' · ') || 'kein Ziel';

  return html`
    <section class="card card-pad ngoals" aria-labelledby="ngoals-title">
      <h2 class="card-title" id="ngoals-title">${trainOn ? 'Ruhetage' : 'Tagesziele'}</h2>
      <p class="card-sub" style="margin-bottom:12px">Leer lassen = kein Ziel</p>
      <div class="ngoal-rows">${rows('base', rec)}</div>
    </section>

    <section class="card card-pad ngoals" aria-labelledby="ngoals-train-title">
      <label class="switch-row ngoal-switch">
        <span class="switch-text"><b id="ngoals-train-title">Eigenes Ziel an Trainingstagen</b>
          <small>Erkannt über deine Einheiten im Training-Tab. Heute: ${trainToday ? 'Trainingstag' : 'Ruhetag'}</small></span>
        <input type="checkbox" class="switch" data-change="nutri-goal-train" ${trainOn ? raw('checked') : ''}>
      </label>
      ${trainOn ? html`
        <p class="card-sub" style="margin:12px 0 14px">Leere Felder übernehmen den Wert der Ruhetage.</p>
        <div class="ngoal-rows">${rows('train', rec && rec.train)}</div>` : ''}
    </section>

    <div class="ngoal-valid">
      <p class="hint num">${cur
        ? `Gültig seit ${cur.from === today ? 'heute' : fmtDate(cur.from, 'numeric')}`
        : (Nutri.goals.length ? 'Gilt ab dem ersten festgelegten Tag.' : 'Noch keine Ziele festgelegt.')}</p>
      ${infoNote('goals', 'Änderungen gelten ab heute – frühere Tage behalten ihr damaliges Ziel. Jeder Tag wird mit dem Ziel verglichen, das an diesem Tag galt.', 'Wie gelten Ziele?')}
    </div>

    ${hist.length ? html`
      <section class="${cls('card log ngoal-hist', open && 'is-open')}">
        <button type="button" class="log-head" data-act="nutri-goal-hist" aria-expanded="${open ? 'true' : 'false'}">
          <span class="row-icon">${icon('history')}</span>
          <span class="log-main">
            <span class="log-title"><span>Ziel-Historie</span></span>
            <span class="log-sub">${plural(hist.length, 'Zeitraum', 'Zeiträume')}</span>
          </span>
          ${icon('chevron-down', 'log-chevron')}
        </button>
        <div class="log-body-wrap" ${open ? '' : raw('inert')}>
          <div class="log-body">
            <ul class="ngoal-hist-list">
              ${hist.map((g, i) => {
                const until = i > 0 ? addDays(hist[i - 1].from, -1) : null;
                return html`<li>
                  <b class="num">${fmtDate(g.from, 'numeric')}${until ? ` – ${fmtDate(until, 'numeric')}` : ' – heute'}</b>
                  <span class="num">${fmtSet(g, g)}</span>
                  ${g.trainOn ? html`<span class="num"><em>Training:</em> ${fmtSet(g, Object.fromEntries(NUTRI_KEYS.map((k) => [k, g.train[k] || g[k]])))}</span>` : ''}
                </li>`;
              })}
            </ul>
          </div>
        </div>
      </section>` : ''}`;
}

Actions['nutri-goal-hist'] = () => {
  S.ui.nutri.goalHistOpen = !S.ui.nutri.goalHistOpen;
  renderView('plan');
};

/** Neuer Ziel-Datensatz ab heute auf Basis des aktuell gültigen. */
function nextGoalFromToday() {
  const today = todayIso();
  const rec = Nutri.goalRecord(today);
  const next = { from: today, trainOn: Boolean(rec && rec.trainOn), train: {} };
  for (const k of NUTRI_KEYS) {
    next[k] = (rec && rec[k]) || null;
    next.train[k] = (rec && rec.train && rec.train[k]) || null;
  }
  return next;
}

Changes['nutri-goal'] = (el) => {
  const k = el.dataset.k;
  if (!NUTRI_KEYS.includes(k)) return;
  const rawV = String(el.value || '').trim();
  // Kalorien mit Tausenderpunkt („2.500“) wie überall bei kcal lesen – parseNum allein ergäbe 2,5
  const v = rawV === '' ? null : nonNeg(k === 'kcal' ? parseKcal(rawV) : rawV);
  if (rawV !== '' && v === null) { toast('Bitte eine Zahl eintragen.', { type: 'warn' }); renderView('plan'); return; }
  const next = nextGoalFromToday();
  const isTrain = el.dataset.set === 'train';
  if (isTrain) next.train[k] = v; else next[k] = v;
  Nutri.setGoal(next);
  renderView('plan');
  toast(`${isTrain ? 'Trainingstag · ' : ''}${NUTRI_META[k].label}: ${v ? `${fmtN(k, v)} ${NUTRI_META[k].unit}` : (isTrain ? 'wie Ruhetag' : 'kein Ziel')}`, { type: 'success', duration: 1800 });
};

Changes['nutri-goal-train'] = (el) => {
  const next = nextGoalFromToday();
  next.trainOn = el.checked;
  Nutri.setGoal(next);
  haptic();
  renderView('plan');
};

Actions['nutri-clear'] = async () => {
  const ok = await confirmDialog({
    title: 'Ernährungsdaten löschen?',
    iconName: 'trash',
    danger: true,
    message: `${plural(Nutri.log.length, 'Eintrag', 'Einträge')}, ${plural(Nutri.foods.length, 'Lebensmittel', 'Lebensmittel')}, ${plural(Nutri.weights.length, 'Gewichtseintrag', 'Gewichtseinträge')} und deine Ernährungsziele werden gelöscht. Trainingsdaten bleiben unverändert.`,
    confirmLabel: 'Ernährungsdaten löschen'
  });
  if (!ok) return;
  try { await Nutri.clearAll(); } catch (e) { reportError(e, 'nutri-clear'); return; }
  S.ui.nutri.open.clear();
  renderView('data');
  toast('Ernährungsdaten gelöscht');
};
