/* Ernährung: Netto-Analyse für Gekochtes. */

import { raw, html, icon, fmtNum, numToInput, parseNum, uid, haptic } from './utils.js';
import { S } from './state.js';
import { toast, Sheets, renderView } from './ui.js';
import {
  NUTRI_KEYS, NUTRI_META, RECIPE_MAX_GRAMS, r1, fmtN, nonNeg, normRecipeItem, normFood, valuesFor, netAnalysisCalc
} from './nutrition-logic.js';
import { Nutri } from './nutrition-store.js';
import { nutriDate } from './view-nutrition.js';
import {
  openFoodPicker, nutriDayBase, nutriImpactMarkup, nutriMaxMarkup, openAmountSheet, openFoodEditor
} from './view-nutrition-sheets.js';
import { enterMovesOn } from './view-scanner.js';

/* ---------- Netto-Analyse ------------------------------------------------------------------ */
/**
 * Selbstgekochtes, Shakes, Mischungen: Zutaten mit Rohgewicht sammeln, am Ende das Nettogewicht des
 * fertigen Gerichts angeben (vorausgefüllt mit dem Bruttogewicht = Summe der Zutaten). Daraus entstehen
 * exakte Werte pro 100 g, gespeichert als nutzbares Lebensmittel.
 */
export let netDraftFlush = null;
export function openNetAnalysis({ food: source = null, date = nutriDate(), thenTrack = true, duplicate = false } = {}) {
  // Duplizieren: Zutaten/Gewichte der Vorlage übernehmen, aber als NEUES Gericht speichern (Original bleibt)
  const food = duplicate ? null : source;
  // Nur eine NEUE Analyse (ohne Vorlage) arbeitet mit dem automatisch gesicherten Entwurf
  const draftMode = !source;
  const draft = draftMode ? Nutri.netDraft : null;
  const st = draft ? {
    name: draft.name,
    items: draft.items.map((it) => ({ ...it, per100: { ...it.per100 } })),
    net: draft.net,
    netTouched: draft.netTouched
  } : {
    name: source ? (duplicate ? `${source.name} (Kopie)`.slice(0, 80) : source.name) : '',
    items: source && source.recipe ? source.recipe.items.map((it) => ({ key: uid('it'), name: it.name, foodId: it.foodId, per100: { ...it.per100 }, grams: numToInput(it.grams) })) : [],
    net: source && source.recipe ? numToInput(source.recipe.netWeight) : '',
    netTouched: Boolean(source && source.recipe && Math.abs(source.recipe.netWeight - source.recipe.items.reduce((n, it) => n + it.grams, 0)) > 0.05)
  };
  let handleRef = null;
  let resumed = Boolean(draft);
  let draftDone = false;          // nach Speichern/Verwerfen nichts mehr sichern
  let draftTimer = 0;
  const saveDraftNow = () => {
    clearTimeout(draftTimer);
    if (!draftMode || draftDone) return;
    Nutri.setNetDraft({ name: st.name, items: st.items, net: st.net, netTouched: st.netTouched, savedAt: Date.now() });
  };
  const saveDraftSoon = () => { if (!draftMode) return; clearTimeout(draftTimer); draftTimer = setTimeout(saveDraftNow, 500); };
  if (draftMode) netDraftFlush = saveDraftNow;             // wird beim Verlassen der App (pagehide/verdeckt) sofort gesichert

  const calc = () => netAnalysisCalc(st.items, st.net, st.netTouched);

  const body = () => {
    const c = calc();
    const netValue = st.netTouched ? st.net : (c.gross ? numToInput(r1(c.gross)) : '');
    const loss = st.netTouched && c.gross > 0 && c.net > 0 ? (1 - c.net / c.gross) * 100 : 0;
    return html`
      <form class="form nnet" novalidate>
        ${resumed ? html`
          <p class="nnet-draft" data-key="nn-draft">${icon('history')}<span>Angefangenes Gericht fortgesetzt</span>
            <button type="button" class="text-btn" data-n="discard-draft">Entwurf verwerfen</button></p>` : ''}
        <div class="field">
          <label class="field-label" for="nn-name">Name des Gerichts</label>
          <input class="input" id="nn-name" type="text" value="${st.name}" maxlength="80" placeholder="z. B. Proteinshake, Chili" autocomplete="off" data-n-input="name"
                 ${st.name ? '' : raw('data-autofocus')}>
        </div>
        <fieldset class="field">
          <legend class="field-label">Zutaten mit Rohgewicht</legend>
          <div class="nnet-items">
            ${st.items.map((it) => {
              const v = valuesFor(it.per100, nonNeg(it.grams) || 0);
              return html`
                <div class="nnet-item" data-key="${it.key}">
                  <button type="button" class="nnet-item-text" data-n="edit-item" data-id="${it.key}" aria-label="${it.name} bearbeiten">
                    <span class="nnet-item-name">${it.name} ${icon('pencil', 'nnet-edit')}</span>
                    <span class="nnet-item-sub num">${fmtN('kcal', v.kcal)} kcal · ${fmtN('protein', v.protein)} g E · 100 g = ${fmtN('kcal', it.per100.kcal)} kcal</span>
                  </button>
                  <span class="input-unit nnet-grams">
                    <input class="input num" type="text" inputmode="decimal" value="${it.grams}" placeholder="0" aria-label="Rohgewicht von ${it.name} in Gramm"
                           data-n-input="grams" data-id="${it.key}" data-select-on-focus>
                    <span>g</span>
                  </span>
                  <button type="button" class="icon-btn" data-n="remove" data-id="${it.key}" aria-label="${it.name} entfernen">${icon('x')}</button>
                </div>`;
            })}
            <button type="button" class="add-set" data-n="add">${icon('plus')}Zutat hinzufügen</button>
          </div>
        </fieldset>
        <div class="nnet-weights">
          <div class="tile"><p class="tile-label">Brutto (Summe)</p><p class="tile-value num">${fmtNum(r1(c.gross), 1)}<small>g</small></p></div>
          <div class="field nnet-net">
            <label class="field-label" for="nn-net">Nettogewicht fertig</label>
            <span class="input-unit">
              <input class="input num" id="nn-net" type="text" inputmode="decimal" value="${netValue}" placeholder="0" data-n-input="net" data-select-on-focus>
              <span>g</span>
            </span>
          </div>
        </div>
        <p class="field-hint">${st.netTouched
          ? html`${loss > 0.05 ? `Koch-/Wasserverlust ${fmtNum(r1(loss), 1)} %. ` : loss < -0.05 ? `Gewichtszunahme ${fmtNum(r1(-loss), 1)} % (z. B. Wasser beim Kochen). ` : ''}<button type="button" class="text-btn" data-n="net-reset">Wieder Brutto übernehmen</button>`
          : 'Entspricht dem Brutto – nur ändern, wenn beim Kochen Gewicht verloren geht oder Reste bleiben.'}</p>
        <div class="nnet-result">
          <p class="overline">Pro 100 g fertiges Gericht</p>
          <div class="nnet-result-vals num">
            ${NUTRI_KEYS.map((k) => html`<span><b>${fmtN(k, c.per100[k])}</b><small>${k === 'kcal' ? 'kcal' : `g ${NUTRI_META[k].short === 'Ballaststoffe' ? 'Ballast.' : NUTRI_META[k].short}`}</small></span>`)}
          </div>
          ${c.net > 0 ? html`<div class="nlive">
            ${nutriImpactMarkup({ date, base: nutriDayBase(date), add: c.tot, lead: 'Ganzes Gericht' })}
            ${nutriMaxMarkup({ date, base: nutriDayBase(date), per100: c.per100, suffix: ' von diesem Gericht' })}
          </div>` : ''}
          <p class="hint num">Gesamt: ${fmtN('kcal', c.tot.kcal)} kcal · ${fmtN('protein', c.tot.protein)} g Eiweiß · ${fmtN('carbs', c.tot.carbs)} g KH · ${fmtN('fat', c.tot.fat)} g Fett · ${fmtN('fiber', c.tot.fiber)} g Ballaststoffe</p>
        </div>
        <p class="form-error" role="alert" hidden></p>
        <div class="btn-stack">
          ${thenTrack ? html`<button type="submit" class="btn btn--primary btn--lg" data-submit="track">Speichern & eintragen</button>` : ''}
          <button type="submit" class="btn ${thenTrack ? 'btn--soft' : 'btn--primary'} btn--lg" data-submit="save">Speichern</button>
        </div>
      </form>`;
  };

  const addIngredient = (f) => {
    st.items.push({ key: uid('it'), name: f.name, foodId: saveableId(f), per100: { ...f.per100 }, grams: '' });
    if (handleRef && !handleRef.closed) {
      handleRef.setBody(body());
      const last = st.items[st.items.length - 1];
      saveDraftNow();
      const inp = handleRef.el.querySelector(`[data-n-input="grams"][data-id="${last.key}"]`);
      if (inp) { try { inp.focus(); } catch (_) { /* egal */ } }
    }
  };
  // Nur Lebensmittel aus der Liste werden verknüpft; frei eingegebene Werte stehen nur in der Analyse
  const saveableId = (f) => (Nutri.food(f.id) ? f.id : '');

  handleRef = Sheets.open({
    title: food ? 'Netto-Analyse bearbeiten' : (duplicate ? 'Netto-Analyse (Kopie)' : 'Netto-Analyse'),
    subtitle: 'Werte pro 100 g des fertigen Gerichts',
    className: 'layer--tall',
    body: body(),
    onClose() { saveDraftNow(); if (draftMode) netDraftFlush = null; },
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      enterMovesOn(el, '[data-n-input="grams"], [data-n-input="net"], [data-n-input="name"]');
      el.addEventListener('input', (e) => {
        const t = e.target;
        const k = t.dataset.nInput;
        if (k === 'name') { st.name = t.value; saveDraftSoon(); return; }
        if (k === 'grams') { const it = st.items.find((x) => x.key === t.dataset.id); if (it) it.grams = t.value; rerender(); saveDraftSoon(); }
        else if (k === 'net') { st.net = t.value; st.netTouched = true; rerender(); saveDraftSoon(); }
      });
      let submitKind = 'save';
      el.addEventListener('click', (e) => {
        const s = e.target.closest('[data-submit]');
        if (s) submitKind = s.dataset.submit;
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'add') {
          openFoodPicker({ mode: 'pick', onPick: addIngredient });
        } else if (b.dataset.n === 'edit-item') {
          // Name und 100-g-Werte einer Zutat direkt korrigieren – ohne sie zu löschen und neu anzulegen
          const it = st.items.find((x) => x.key === b.dataset.id);
          if (!it) return;
          openFoodEditor({
            prefill: { name: it.name, per100: { ...it.per100 } },
            then: 'pick', saveToDb: false, editTitle: 'Zutat bearbeiten', submitLabel: 'Übernehmen',
            onPick: (f) => {
              it.name = f.name;
              it.per100 = { ...f.per100 };
              saveDraftNow();
              if (!handle.closed) rerender();
            }
          });
        } else if (b.dataset.n === 'remove') {
          st.items = st.items.filter((x) => x.key !== b.dataset.id);
          saveDraftNow();
          rerender();
        } else if (b.dataset.n === 'net-reset') {
          st.netTouched = false;
          st.net = '';
          saveDraftNow();
          rerender();
        } else if (b.dataset.n === 'discard-draft') {
          clearTimeout(draftTimer);
          Nutri.setNetDraft(null);
          st.name = ''; st.items = []; st.net = ''; st.netTouched = false;
          resumed = false;
          rerender();
          const n = el.querySelector('#nn-name');
          if (n) n.value = '';
          haptic();
          toast('Entwurf verworfen');
        }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const fail = (msg, sel) => { errEl.textContent = msg; errEl.hidden = false; haptic('warn'); const f = sel && el.querySelector(sel); if (f) f.focus(); };
        const name = st.name.trim();
        if (!name) return fail('Bitte einen Namen eintragen.', '#nn-name');
        const tooBig = st.items.find((it) => (parseNum(it.grams) || 0) > RECIPE_MAX_GRAMS);
        if (tooBig) return fail(`„${tooBig.name}“: höchstens ${fmtNum(RECIPE_MAX_GRAMS, 0)} g je Zutat.`, `[data-n-input="grams"][data-id="${tooBig.key}"]`);
        const items = st.items.map((it) => normRecipeItem({ name: it.name, foodId: it.foodId, grams: it.grams, per100: it.per100 }));
        const badIdx = items.findIndex((x) => !x);
        if (!st.items.length) return fail('Bitte mindestens eine Zutat hinzufügen.');
        if (badIdx >= 0) return fail(`Bitte das Rohgewicht von „${st.items[badIdx].name}“ eintragen.`, `[data-n-input="grams"][data-id="${st.items[badIdx].key}"]`);
        const c = calc();
        if (!(c.net > 0)) return fail('Bitte das Nettogewicht des fertigen Gerichts eintragen.', '#nn-net');
        // Unmögliche Werte je 100 g (z. B. Nettogewicht 100 statt 1000 g) nicht still kappen, sondern melden
        const over = NUTRI_KEYS.find((k) => c.per100[k] > NUTRI_META[k].max + 0.05);
        if (over) return fail(`Das Nettogewicht passt nicht zu den Zutaten: ${fmtN(over, c.per100[over])} ${NUTRI_META[over].unit} ${NUTRI_META[over].label} je 100 g sind nicht möglich. Bitte das Nettogewicht prüfen.`, '#nn-net');
        const per100 = {};
        for (const k of NUTRI_KEYS) per100[k] = Math.min(NUTRI_META[k].max, c.per100[k]);
        const net = r1(c.net);
        const keepPortions = food ? food.portions.filter((p) => p.label !== 'Ganzes Gericht') : [];
        const next = normFood({
          ...(food || {}),
          id: food ? food.id : uid('food'),
          kind: 'recipe',
          name,
          per100,
          portions: [{ id: uid('por'), label: 'Ganzes Gericht', grams: net }, ...keepPortions],
          recipe: { items, netWeight: net },
          createdAt: food ? food.createdAt : Date.now()
        });
        Nutri.saveFood(next);
        if (draftMode) { draftDone = true; clearTimeout(draftTimer); Nutri.setNetDraft(null); }
        handle.close();
        if (submitKind === 'track' && thenTrack) openAmountSheet({ food: next, date });
        else {
          toast(food ? 'Netto-Analyse gespeichert · frühere Einträge unverändert' : `„${name}“ gespeichert`, { type: 'success' });
          if (S.ui.tab === 'nutrition') renderView('nutrition');
        }
      });
    }
  });
}
