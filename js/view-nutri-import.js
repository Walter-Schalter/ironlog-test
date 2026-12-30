/* Ernährung und Körper hinzufügen (Samsung Health, JSON, IRONLOG-Backup) und Ernährungsdaten löschen. */

import { raw, html, icon, fmtDate, fmtNum, plural, debounce, haptic } from './utils.js';
import { reportError, toast, Sheets, renderView } from './ui.js';
import { choiceDialog } from './dialogs.js';
import { Actions } from './registry.js';
import { App } from './view-data.js';
import { normWeightList } from './body-logic.js';
import { parseNutritionImport, mergeNutritionImport } from './nutrition-import.js';
import { Nutri } from './nutrition-store.js';

Actions['nutri-import'] = () => openNutritionImport();

export function openNutritionImport({ presetText = '', presetName = '' } = {}) {
  const st = { text: presetText, files: presetName ? [presetName] : [], result: null, busy: false, help: false };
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
        agg.errors.push('„food_intake“ übersprungen, dieselben Mahlzeiten stehen schon in „nutrition“ (sonst zählten sie doppelt).');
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
      <details class="ni-help" ${st.help ? raw('open') : ''}>
        <summary class="text-btn text-btn--muted">Welche Formate gehen?</summary>
        <ul class="ni-list">
          <li><b>Samsung Health:</b> In Samsung Health › Einstellungen › „Persönliche Daten herunterladen“. Danach aus dem Ordner die Dateien <code>…nutrition….csv</code> (Mahlzeiten mit Makros) bzw. <code>…food_intake….csv</code> und <code>…weight….csv</code> auswählen, mehrere auf einmal gehen.</li>
          <li><b>JSON-Liste:</b> Objekte mit <code>date</code>, optional <code>time</code>, <code>name</code>, <code>kcal</code>, <code>carbs</code>, <code>protein</code>, <code>fat</code>, <code>fiber</code> oder <code>kg</code> für Gewicht. Deutsche Namen (<code>Datum</code>, <code>Kalorien</code>, <code>Eiweiß</code> …) gehen auch.</li>
          <li><b>IRONLOG-Backup:</b> übernimmt nur Ernährung, Lebensmittel und Körper-Check-ins, Training bleibt unberührt.</li>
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
            ${r.range ? html`<li><span>Zeitraum</span><b class="num">${fmtDate(r.range[0], 'numeric')} bis ${fmtDate(r.range[1], 'numeric')}</b></li>` : ''}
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
    title: 'Ernährung und Gewicht übernehmen',
    subtitle: 'Zusammenführen statt ersetzen',
    body: body(),
    onMount(el, handle) {
      const rerender = () => { if (!handle.closed) handle.setBody(body()); };
      const onText = debounce(() => { analyse(); rerender(); }, 350);
      el.addEventListener('toggle', (e) => { if (e.target.matches('.ni-help')) st.help = e.target.open; }, true);   // bleibt beim Tippen offen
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

Actions['nutri-clear'] = async () => {
  const choice = await choiceDialog({
    title: 'Ernährung und Körper löschen?',
    iconName: 'trash',
    danger: true,
    message: `${plural(Nutri.log.length, 'Eintrag', 'Einträge')}, ${plural(Nutri.foods.length, 'Lebensmittel', 'Lebensmittel')}, ${plural(Nutri.weights.length, 'Gewichtseintrag', 'Gewichtseinträge')}, dazu Ziele, Maße, Größe und Haken werden gelöscht. Das Training bleibt. Das lässt sich nicht rückgängig machen.`,
    options: [
      { value: 'backup', label: 'Zuerst Backup erstellen', kind: 'soft' },
      { value: 'delete', label: 'Ernährung und Körper löschen', kind: 'danger' },
      { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
    ]
  });
  if (choice === 'backup') { Actions['backup-export'](); return; }
  if (choice !== 'delete') return;
  try { await Nutri.clearAll(); } catch (e) { reportError(e, 'nutri-clear'); return; }
  renderView('data');
  toast('Ernährung und Körper gelöscht');
};
