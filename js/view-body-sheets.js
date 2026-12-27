/* Körper: Dialoge für Gewicht und Maße (Check-in) und für Gewichtsziele. */

import {
  raw, html, cls, icon, todayIso, isValidIso, fmtDate, relativeDay, fmtNum, numToInput, parseNum, clamp, plural, uid, haptic, patch
} from './utils.js';
import { toast, Sheets, confirmDialog, formSheet, renderView } from './ui.js';
import {
  WEIGHT_MIN, WEIGHT_MAX, CM_MIN, CM_MAX, BODY_SINGLE, BODY_PAIRS, BODY_KEYS, hasSidedMeasures, prevBodyValue,
  weightGoalStatus, weightTrend, weightForecast, fmtKg, fmtForecastSpan, fmtApproxDate, fmtKgRate, forecastHint
} from './body-logic.js';
import { Nutri } from './nutrition-store.js';

export const fmtSignedKg = (v) => `${v > 0.005 ? '+' : v < -0.005 ? '−' : '±'}${fmtNum(Math.abs(Math.round(v * 10) / 10), 1)} kg`;
/** Veränderung mit Vorzeichen und fester Nachkommastelle: +0,6 cm · −0,8 kg · ±0,0 cm */
export const fmtDelta = (v, unit) => {
  const r = Math.round(Math.abs(v) * 10) / 10;
  const sign = r === 0 ? '±' : v > 0 ? '+' : '−';
  return `${sign}${r.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`;
};
const MUSCLE_BASES = ['shoulders', 'chest', 'arm', 'forearm', 'thigh', 'calf'];
/** 'muscle' für Schultern/Brust/Arme/Beine (auch L/R, entspannt/angespannt), sonst 'fat'. */
export const deltaKind = (key) => (MUSCLE_BASES.some((b) => String(key).startsWith(b)) ? 'muscle' : 'fat');
/** Delta-Klasse: fat → Abnahme grün, Zunahme gelb · muscle → Zunahme grün, Abnahme gedämpft */
const deltaClass = (v, kind = 'fat') => (v > 0.04 ? (kind === 'muscle' ? 'is-good' : 'is-up') : v < -0.04 ? (kind === 'muscle' ? 'is-muted' : 'is-down') : '');
export const deltaChip = (v, unit, kind = 'fat') => (v === null || v === undefined ? '' : html`<i class="${cls('bdelta', deltaClass(v, kind))}">${fmtDelta(v, unit)}</i>`);
export const bodyLabel = (key) => (key === 'kg' ? 'Gewicht' : (BODY_KEYS.find((f) => f.key === key) || { label: key }).label);

/* ---------- Gewichtsziele ---------------------------------------------------------------------- */
/** Stand, Trend und Prognosen für die Anzeige (Seite und Dialog rechnen identisch). */
export function weightGoalView(today = todayIso()) {
  const status = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
  const trend = weightTrend(Nutri.weights, today);
  const fc = (step) => weightForecast(trend, step.kg, today, status.dir);
  const target = status.steps.find((x) => x.kind === 'target') || null;
  return { today, status, trend, fc, nextFc: status.next ? fc(status.next) : null, target, finalFc: target && !status.reached ? fc(target) : null };
}

export function openWeightGoals() {
  const today = todayIso();
  const st = { info: false };

  const body = () => {
    const v = weightGoalView(today);
    const s = v.status;
    const info = html`
      <button type="button" class="${cls('info-btn info-btn--row', st.info && 'is-open')}" data-n="info" aria-expanded="${st.info ? 'true' : 'false'}">${icon('info')}<span>So wird gerechnet</span></button>
      ${st.info ? html`
        <div class="binfo wg-info">
          <p class="hint"><b>Trend:</b> Gewichts-Check-ins der letzten 28 Tage, zuerst exponentiell geglättet (10 % je Tag – das Verfahren aus „The Hacker’s Diet“), damit Wasserschwankungen nicht durchschlagen. Die Rate in kg pro Woche ist die Steigung der Ausgleichsgeraden durch die geglätteten Werte. Nötig sind mindestens 5 Check-ins über 10 Tage.</p>
          <p class="hint"><b>Prognose:</b> Eine einfache Hochrechnung („das Tempo bleibt gleich“) ist für ferne Ziele zu optimistisch: Mit dem Gewicht sinkt bzw. steigt auch der Verbrauch, das Tempo lässt nach. IRONLOG rechnet deshalb mit dem vereinfachten Modell von Hall et al., auf dem der Body Weight Planner der US-Gesundheitsinstitute (NIH) beruht – rund 24 kcal Verbrauch je kg und Tag, 95 % einer Gewichtsänderung nach etwa drei Jahren. Für nahe Ziele liefern beide Wege fast dasselbe.${v.finalFc && v.finalFc.status === 'ok' && v.finalFc.days.mid >= 14
            ? ` Für dein Zielgewicht: einfach hochgerechnet etwa ${plural(Math.round(v.finalFc.linearDays / 7), 'Woche', 'Wochen')}, mit nachlassendem Tempo etwa ${plural(Math.round(v.finalFc.days.mid / 7), 'Woche', 'Wochen')}.` : ''}</p>
          <p class="hint">Gemessen wird am Gewichtstrend, nicht an den Kalorien-Einträgen: Der Trend zeigt die tatsächliche Bilanz, auch wenn Einträge fehlen. Das vollständige NIH-Modell bräuchte zusätzlich Alter, Aktivität und geplante Kalorien.</p>
          <p class="hint"><b>Spanne:</b> ergibt sich aus der Streuung deiner Messwerte. Voraussetzung ist, dass Ernährung und Bewegung so bleiben wie in den letzten vier Wochen.</p>
          <p class="hint"><b>Quellen:</b> Hall KD et al., „Quantification of the effect of energy imbalance on bodyweight“, The Lancet 2011; 378: 826–837. · Walker J, „The Hacker’s Diet“ (fourmilab.ch/hackdiet).</p>
        </div>` : ''}`;

    if (!s.hasTarget) {
      return html`
        <div class="wg">
          <p class="form-intro">Leg ein Zielgewicht fest. IRONLOG schätzt aus deinem Gewichtstrend, wann du es erreichst. Zwischenziele teilen den Weg in Etappen.</p>
          ${s.currentKg !== null ? html`<p class="wg-trend num">Aktuell <b>${fmtKg(s.currentKg)}</b> · ${relativeDay(s.currentDate) ? relativeDay(s.currentDate).toLowerCase() : fmtDate(s.currentDate, 'short')}</p>` : ''}
          <button type="button" class="btn btn--primary btn--lg btn--block" data-n="target">${icon('flag')}Zielgewicht festlegen</button>
          ${info}
        </div>`;
    }

    const pct = Math.round((s.progress || 0) * 100);
    const pos = (kg) => (s.totalKg > 0 ? clamp((s.dir * (kg - s.startKg)) / s.totalKg, 0, 1) * 100 : 0);
    const head = s.startKg === null
      ? html`<div class="notice">${icon('info')}<div>Ziel: <b>${fmtKg(s.targetKg)}</b>. Trag dein Gewicht ein, ab dann zählt der Fortschritt.</div></div>`
      : html`
        <section class="wg-card" aria-label="Fortschritt">
          <div class="wg-ends">
            <span><small>Start ${fmtDate(s.startDate, 'short')}</small><b class="num">${fmtKg(s.startKg)}</b></span>
            <span class="wg-now"><small>Aktuell</small><b class="num">${s.currentKg !== null ? fmtKg(s.currentKg) : '–'}</b></span>
            <span><small>Ziel</small><b class="num">${fmtKg(s.targetKg)}</b></span>
          </div>
          <div class="wg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Fortschritt zum Zielgewicht">
            <i class="wg-bar-fill" style="width:${pct}%"></i>
            ${s.steps.filter((x) => x.kind === 'milestone' && !x.off).map((x) => html`<i class="wg-tick" style="left:${pos(x.kg).toFixed(1)}%"></i>`)}
          </div>
          <p class="wg-prog num"><b>${pct} %</b> · ${fmtKg(s.doneKg)} von ${fmtKg(s.totalKg)} ${s.dir < 0 ? 'abgenommen' : 'zugenommen'}</p>
        </section>`;

    const kcal = v.trend.ok ? Math.round(Math.abs(v.trend.kcalPerDay) / 10) * 10 : 0;
    const trendLine = v.trend.ok
      ? html`<p class="wg-trend num">Trend aus ${plural(v.trend.n, 'Check-in', 'Check-ins')} in vier Wochen: <b>${fmtKgRate(v.trend.ratePerWeek)}</b>${kcal >= 50 ? `, das sind etwa ${v.trend.kcalPerDay > 0 ? '+' : '−'}${fmtNum(kcal, 0)} kcal am Tag` : ''}</p>`
      : '';

    // Was für alle Ziele gilt (zu wenige Messungen, Stillstand, falsche Richtung), steht einmal oben
    const general = !s.reached && v.nextFc && ['few', 'stall', 'wrong'].includes(v.nextFc.status) ? forecastHint(v.nextFc, v.trend) : null;
    const note = s.reached
      ? html`<div class="notice notice--success">${icon('check-circle')}<div><b>Zielgewicht erreicht</b> am ${fmtDate(s.reachedAt, 'numeric')}. Stark! Wenn du magst, leg ein neues Ziel fest.</div></div>`
      : general ? html`<div class="${cls('notice', v.nextFc.status !== 'few' && 'notice--warn')}">${icon(v.nextFc.status === 'few' ? 'info' : 'alert')}<div>${general.long}</div></div>` : '';

    const rows = s.steps.map((x) => {
      const fc = !x.reachedAt && !x.off && !s.reached ? v.fc(x) : null;
      const sub = x.off ? 'liegt nicht zwischen Start und Ziel'
        : x.reachedAt ? `erreicht am ${fmtDate(x.reachedAt, 'numeric')}`
        : [x.restKg !== null ? `noch ${fmtKg(x.restKg)}` : '', fc && fc.status === 'ok' ? [fmtForecastSpan(fc.days), fmtApproxDate(fc.date, today)].filter(Boolean).join(', ') : ''].filter(Boolean).join(' · ') || 'offen';
      const far = fc && fc.status === 'plateau' ? forecastHint(fc, v.trend).long : '';
      return html`
        <button type="button" class="${cls('row wg-row', x.reachedAt && 'is-done', x.off && 'is-off')}" data-n="${x.kind === 'target' ? 'target' : 'ms'}" data-id="${x.id}" data-key="wg-${x.id}">
          <span class="${cls('row-icon', x.reachedAt && 'row-icon--accent')}">${icon(x.reachedAt ? 'check' : x.kind === 'target' ? 'flag' : 'target')}</span>
          <span class="row-text"><span class="row-title num">${fmtKg(x.kg)}${x.kind === 'target' ? html`<small class="wg-tag">Zielgewicht</small>` : ''}</span><span class="row-sub num">${sub}</span>${far ? html`<span class="row-sub">${far}</span>` : ''}</span>
          <span class="row-end">${icon('pencil')}</span>
        </button>`;
    });

    return html`
      <div class="wg">
        ${head}
        ${trendLine}
        ${note}
        <section aria-label="Alle Ziele">
          <div class="wg-list">${rows}</div>
          <button type="button" class="btn btn--soft btn--lg btn--block" data-n="add">${icon('plus')}Zwischenziel</button>
        </section>
        ${info}
      </div>`;
  };

  const kgError = (kg) => (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX ? `Bitte ein Gewicht zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.` : null);

  const editTarget = async () => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    const res = await formSheet({
      title: s.hasTarget ? 'Zielgewicht ändern' : 'Zielgewicht festlegen',
      subtitle: s.currentKg !== null ? `Aktuell ${fmtKg(s.currentKg)}` : 'Noch kein Gewicht erfasst',
      fields: [{ name: 'kg', label: 'Zielgewicht in kg', value: s.hasTarget ? numToInput(s.targetKg) : '', placeholder: 'z. B. 80', inputmode: 'decimal', required: true, autofocus: 'select', maxlength: 6,
        hint: 'Ob Ab- oder Zunahme, ergibt sich aus deinem aktuellen Gewicht.' }],
      extra: s.hasTarget ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')}Ziel löschen</button>` : null,
      validate: (vals) => {
        const kg = parseNum(vals.kg);
        if (kgError(kg)) return kgError(kg);
        if (s.currentKg !== null && Math.abs(kg - s.currentKg) < 0.05) return 'Das Ziel entspricht deinem aktuellen Gewicht.';
        return null;
      }
    });
    if (!res) return;
    if (res.__extra === 'delete') {
      const ok = await confirmDialog({ title: 'Ziel löschen?', message: 'Zielgewicht und alle Zwischenziele werden entfernt. Deine Check-ins bleiben erhalten.', confirmLabel: 'Löschen', danger: true });
      if (!ok) return;
      Nutri.setWeightTarget(null);
      toast('Ziel gelöscht');
      return;
    }
    Nutri.setWeightTarget(parseNum(res.kg), today);
    haptic('success');
  };

  const editMilestone = async (id, refresh) => {
    const s = weightGoalStatus(Nutri.weightGoals, Nutri.weights, today);
    if (s.startKg === null) { toast('Trag zuerst dein Gewicht ein – dann lassen sich Zwischenziele anlegen.', { type: 'warn' }); return; }
    const cur = id ? Nutri.weightGoals.milestones.find((m) => m.id === id) : null;
    if (id && !cur) return;
    const res = await formSheet({
      title: cur ? 'Zwischenziel ändern' : 'Zwischenziel',
      subtitle: `Zwischen ${fmtKg(s.startKg)} (Start) und ${fmtKg(s.targetKg)} (Ziel)`,
      fields: [{ name: 'kg', label: 'Gewicht in kg', value: cur ? numToInput(cur.kg) : '', placeholder: `z. B. ${numToInput(Math.round((s.currentKg !== null && !s.reached ? (s.currentKg + s.targetKg) / 2 : (s.startKg + s.targetKg) / 2)))}`, inputmode: 'decimal', required: true, autofocus: 'select', maxlength: 6 }],
      extra: cur ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-form-extra="delete">${icon('trash')}Zwischenziel löschen</button>` : null,
      validate: (vals) => {
        const kg = parseNum(vals.kg);
        if (kgError(kg)) return kgError(kg);
        const r = Math.round(kg * 10) / 10;
        if (!(s.dir * (r - s.startKg) > 1e-9 && s.dir * (s.targetKg - r) > 1e-9)) return `Das Zwischenziel muss zwischen Start (${fmtKg(s.startKg)}) und Ziel (${fmtKg(s.targetKg)}) liegen.`;
        if (Nutri.weightGoals.milestones.some((m) => m.kg === r && (!cur || m.id !== cur.id))) return 'Dieses Zwischenziel gibt es schon.';
        return null;
      }
    });
    if (!res) return;
    if (res.__extra === 'delete') {
      Nutri.deleteMilestone(cur.id);
      toast('Zwischenziel gelöscht', { action: { label: 'Rückgängig', run: () => { Nutri.saveMilestone(cur); refresh(); } } });
      return;
    }
    Nutri.saveMilestone({ id: cur ? cur.id : null, kg: parseNum(res.kg) });
    haptic('success');
  };

  Sheets.open({
    title: 'Gewichtsziele',
    subtitle: 'Antippen zum Ändern',
    className: 'layer--tall',
    body: body(),
    onMount(el, handle) {
      const refresh = () => { if (!handle.closed) handle.setBody(body()); renderView(); };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        const k = b.dataset.n;
        if (k === 'info') { st.info = !st.info; handle.setBody(body()); return; }
        if (k === 'target') await editTarget();
        else if (k === 'add') await editMilestone(null, refresh);
        else if (k === 'ms') await editMilestone(b.dataset.id, refresh);
        else return;
        refresh();
      });
    }
  });
}

/* ---------- Gewicht und Maße eintragen ------------------------------------------------------------ */
/**
 * Check-in-Formular: Datum (Standard heute), Gewicht, Umfänge – alles optional außer mindestens einem Wert.
 * Ein zweiter Check-in am selben Tag ergänzt den vorhandenen.
 */
export function openCheckinSheet({ checkin = null, measures = false } = {}) {
  const today = todayIso();
  const list = Nutri.weights;
  const lastSided = list.slice().reverse().find((c) => c.m && hasSidedMeasures(c.m));
  const st = {
    date: checkin ? checkin.date : today,
    kg: checkin && checkin.kg !== undefined ? numToInput(checkin.kg) : '',
    note: checkin ? checkin.note || '' : '',
    m: Object.fromEntries(Object.entries((checkin && checkin.m) || {}).map(([k, v]) => [k, numToInput(v)])),
    sided: checkin ? hasSidedMeasures(checkin.m) : Boolean(lastSided),
    sidedToggled: false,
    showMeasures: Boolean(measures || (checkin && checkin.m))
  };
  const prevOf = (key) => prevBodyValue(Nutri.weights, st.date, key);
  const hintPrev = (key, unit) => {
    const p = prevOf(key);
    return p === null ? '' : `zuletzt ${fmtNum(p, unit === 'kg' ? 2 : 1)}`;
  };
  const liveDelta = (key, raw0, unit) => {
    const v = parseNum(raw0);
    const p = prevOf(key);
    return v === null || p === null ? '' : deltaChip(v - p, unit, deltaKind(key));
  };
  const mInput = (key, label, focus = false) => html`
    <input class="input num bm-in" type="text" inputmode="decimal" autocomplete="off" value="${st.m[key] || ''}" placeholder="${prevOf(key) === null ? '' : numToInput(prevOf(key))}"
           data-n-input="m" data-k="${key}" data-select-on-focus ${focus ? raw('data-autofocus') : ''} aria-label="${label} in cm">`;
  const kgFirst = !measures;
  const kgRow = () => html`
        <div class="namount-row">
          <div class="field namount-grams">
            <label class="field-label" for="bc-kg">Gewicht</label>
            <div class="input-unit">
              <input class="input num" id="bc-kg" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                     value="${st.kg}" ${kgFirst ? raw('data-autofocus="select"') : ''} data-select-on-focus data-n-input="kg" placeholder="${prevOf('kg') === null ? '' : fmtNum(prevOf('kg'), 2)}">
              <span>kg</span>
            </div>
          </div>
          <div class="field namount-time">
            <label class="field-label" for="bc-date">Datum</label>
            <input class="input num" id="bc-date" type="date" value="${st.date}" max="${today}" data-n-input="date">
          </div>
        </div>
        <p class="bc-line"><span>${hintPrev('kg', 'kg')}</span> <span data-delta="kg">${liveDelta('kg', st.kg, 'kg')}</span></p>`;
  const body = () => {
    // auch beim Bearbeiten: Wird das Datum auf einen belegten Tag gestellt, werden beide Check-ins zusammengeführt
    const existing = Nutri.weights.find((x) => x.date === st.date && (!checkin || x.id !== checkin.id)) || null;
    return html`
      <form class="form bcheck" novalidate>
        ${kgFirst ? kgRow() : ''}
        ${existing ? html`<p class="hint">${checkin
          ? 'An diesem Tag gibt es schon einen Check-in. Beim Speichern werden beide zusammengeführt, gleiche Felder ersetzt.'
          : `Für diesen Tag steht schon ${existing.kg !== undefined ? fmtKg(existing.kg, 2) : 'ein Check-in'} da. Neue Werte ergänzen oder ersetzen ihn.`}</p>` : ''}

        ${st.showMeasures ? html`
          <fieldset class="field bm-fields">
            <legend class="field-label">Umfänge in cm. Lass frei, was du nicht misst.</legend>
            <div class="bm-grid">
              <span></span><span class="bm-colhead">entspannt</span><span class="bm-colhead">angespannt</span>
              ${BODY_SINGLE.map(([k, label], i) => html`<span class="bm-pname">${label}</span>${mInput(k, label, i === 0 && !kgFirst)}<span></span>`)}
              ${BODY_PAIRS.map(([base, label, sided]) => (sided && st.sided ? ['L', 'R'] : ['']).map((side) => {
                const name = `${label}${side === 'L' ? ' links' : side === 'R' ? ' rechts' : ''}`;
                return html`
                  <span class="bm-pname">${name}</span>
                  ${mInput(`${base}${side}_r`, `${name} entspannt`)}
                  ${mInput(`${base}${side}_t`, `${name} angespannt`)}`;
              }))}
            </div>
            <label class="switch-row bm-switch">
              <span class="switch-text"><b>Arme & Beine links/rechts getrennt</b><small>Sonst ein Wert für beide Seiten</small></span>
              <input type="checkbox" class="switch" data-n-input="sided" ${st.sided ? raw('checked') : ''}>
            </label>
          </fieldset>` : html`
          <button type="button" class="add-set" data-n="measures">${icon('plus')}Auch Maße eintragen</button>`}
        ${kgFirst ? '' : kgRow()}

        <div class="field">
          <label class="field-label" for="bc-note">Notiz <small>optional</small></label>
          <input class="input" id="bc-note" type="text" maxlength="80" value="${st.note}" placeholder="z. B. morgens nüchtern, nach Training" autocomplete="off" data-n-input="note">
        </div>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Speichern</button>
        ${checkin ? html`<button type="button" class="btn btn--ghost btn--lg btn--block" style="color:var(--danger)" data-n="delete">${icon('trash')}Check-in löschen</button>` : ''}
      </form>`;
  };

  Sheets.open({
    title: checkin ? 'Check-in ändern' : measures ? 'Maße eintragen' : 'Gewicht eintragen',
    subtitle: checkin ? fmtDate(checkin.date, 'full') : '',
    className: st.showMeasures ? 'layer--tall' : '',
    body: body(),
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      // Live-Differenz ohne komplettes Neuzeichnen (Fokus bleibt im Feld)
      const updDelta = (key, raw0, unit) => {
        const slot = el.querySelector(`[data-delta="${key}"]`);
        if (slot) patch(slot, liveDelta(key, raw0, unit));
      };
      el.addEventListener('input', (e) => {
        const t = e.target;
        const k = t.dataset.nInput;
        if (k === 'kg') { st.kg = t.value; updDelta('kg', t.value, 'kg'); }
        else if (k === 'note') st.note = t.value;
        else if (k === 'm') { st.m[t.dataset.k] = t.value; updDelta(t.dataset.k, t.value, 'cm'); }
      });
      el.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.nInput === 'date' && isValidIso(t.value)) { st.date = t.value > today ? today : t.value; rerender(); }
        else if (t.dataset.nInput === 'sided') { st.sided = t.checked; st.sidedToggled = true; rerender(); }
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'measures') {
          st.showMeasures = true;
          rerender();
          const f = el.querySelector('[data-k="neck"]') || el.querySelector('[data-k="waist_r"]');
          if (f) f.focus();
        } else if (b.dataset.n === 'delete' && checkin) {
          handle.close();
          Nutri.deleteWeight(checkin.id);
          renderView();
          toast('Check-in gelöscht', { action: { label: 'Rückgängig', run: () => { Nutri.saveWeight(checkin); renderView(); } } });
        }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const fail = (msg, sel) => { errEl.textContent = msg; errEl.hidden = false; haptic('warn'); const f = sel && el.querySelector(sel); if (f) f.focus(); };
        const kgRaw = String(st.kg || '').trim();
        const kg = kgRaw === '' ? null : parseNum(kgRaw);
        if (kgRaw !== '' && (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX)) return fail(`Gewicht: bitte einen Wert zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.`, '#bc-kg');
        const m = {};
        // nur sichtbare Felder übernehmen (Umschalten links/rechts ↔ gemeinsam verwirft die ausgeblendeten)
        const visible = new Set(Array.from(el.querySelectorAll('[data-n-input="m"]')).map((x) => x.dataset.k));
        for (const [k, v] of Object.entries(st.m)) {
          if (!visible.has(k)) continue;
          const rv = String(v || '').trim();
          if (rv === '') continue;
          const cm = parseNum(rv);
          if (cm === null || cm < CM_MIN || cm > CM_MAX) return fail(`${bodyLabel(k)}: bitte einen Wert zwischen ${CM_MIN} und ${CM_MAX} cm eintragen.`, `[data-k="${k}"]`);
          m[k] = cm;
        }
        if (kg === null && !Object.keys(m).length) return fail('Bitte mindestens das Gewicht oder ein Maß eintragen.', '#bc-kg');
        const date = isValidIso(st.date) && st.date <= today ? st.date : today;
        // Bearbeiten: ausgeblendete Felder des alten Check-ins bleiben erhalten, wenn die Maße gar nicht geöffnet wurden
        // Bearbeiten: Was das Formular nicht zeigt, bleibt erhalten – außer der Schalter „links/rechts“ wurde bewusst
        // umgelegt (dann ersetzt die neue Ansicht die alte).
        const keepM = checkin && !(st.showMeasures && st.sidedToggled)
          ? Object.fromEntries(Object.entries(checkin.m || {}).filter(([k]) => !visible.has(k))) : {};
        Nutri.saveWeight({ id: checkin ? checkin.id : uid('bw'), date, kg: kg === null ? undefined : kg, m: { ...keepM, ...m }, note: st.note, createdAt: Date.now() });
        haptic('success');
        handle.close();
        renderView();
        toast(checkin ? 'Check-in gespeichert' : `Check-in gespeichert${kg !== null ? ` · ${fmtKg(kg, 2)}` : ''}`, { type: 'success', duration: 1800 });
      });
    }
  });
}
