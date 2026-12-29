/* Ernährung: Suchen, Menge, Schnell-Eintrag, Vortag, Produkt anlegen. */

import {
  raw, html, cls, icon, todayIso, isValidIso, addDays, fmtDate, relativeDay, fmtNum, numToInput, parseKcal,
  plural, uid, clone, haptic, patch
} from './utils.js';
import { readNutriText } from './nutri-paste.js';
import { S } from './state.js';
import { toast, toastUnsaved, Sheets, actionSheet, renderView } from './ui.js';
import { Actions } from './registry.js';
import {
  NUTRI_KEYS, NUTRI_META, NUTRI_MAX_GRAMS, TIME_RE, r1, nowHHMM, fmtN, fmtG, nonNeg, typedAmount, normFood, entryValues,
  sumEntries, valuesFor, maxAmountForKcal, amountText, entryAsNow, portionOf, kcalFromMacros, foldText, splitAmount, amountFor, namesPortion
} from './nutrition-logic.js';
import { Nutri } from './nutrition-store.js';
import { nutriDate, logLike } from './view-nutrition.js';
import { bigMeter, kcalGauge, fiveValues } from './nutri-parts.js';
import { searchOpenFoodFacts, openScanner, enterMovesOn } from './view-scanner.js';
import { openNetAnalysis } from './view-net-analysis.js';

/* ---------- Lebensmittel suchen / auswählen -------------------------------------------- */
/** withPortions: Wörter dürfen auch eine Portion des Lebensmittels benennen („skyr becher“). */
export function searchFoods(query, withPortions = false) {
  const q = foldText(query).trim();
  const list = Nutri.foods.slice();
  if (!q) {
    return list.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0) || (b.uses || 0) - (a.uses || 0) || a.name.localeCompare(b.name, 'de'));
  }
  const words = q.split(/\s+/).filter(Boolean);
  const digits = /[a-z]/.test(q) ? '' : q.replace(/\D/g, '');                 // „skyr 1000“ ist kein Barcode
  return list
    .map((f) => {
      const hay = foldText(`${f.name} ${f.brand}`);
      if (digits.length >= 4 && f.barcode && f.barcode.includes(digits)) return { f, score: 100 };
      const names = (w) => withPortions && f.portions.some((p) => namesPortion(p, w));
      if (!words.some((w) => hay.includes(w)) || !words.every((w) => hay.includes(w) || names(w))) return null;
      const name = foldText(f.name);
      const score = (name.startsWith(words[0]) ? 20 : 0) + Math.min(10, f.uses || 0);
      return { f, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || (b.f.lastUsedAt || 0) - (a.f.lastUsedAt || 0))
    .map((x) => x.f);
}

const UNIT_WORDS = /(?:^|\s)(?:el|tl|esslöffel|teelöffel|becher|tassen?|gläser|glas|scheiben?|handvoll|dosen?|stücke?|prisen?|kugeln?|riegel|scoops?)(?=\s|$)/giu;

/** Jüngster Eintrag je Lebensmittel (für die übliche Menge). */
function lastEntries() {
  const map = new Map();
  for (const e of Nutri.log) {
    const hit = map.get(e.foodId);
    if (e.foodId && (!hit || e.createdAt > hit.createdAt)) map.set(e.foodId, e);
  }
  return map;
}

/** Zeile der Suche: Tipp auf den Namen öffnet die Menge, „+“ trägt sofort die zuletzt genutzte Menge ein. */
function foodRow(f, last, quickAdd, typed = null) {
  const p = f.per100;
  last = typed || entryAsNow(last, f);                                                   // mitgetippte Menge schlägt die letzte
  const v = last ? valuesFor(p, last.grams) : null;
  const per = `${fmtN('kcal', p.kcal)} kcal · ${fmtN('protein', p.protein)}\u00a0g\u00a0Eiweiß je ${f.quick ? 'Portion' : '100 g'}`;
  const sub = quickAdd && last ? `${amountText({ ...last, quick: f.quick })} · ${fmtN('kcal', v.kcal)}\u00a0kcal · ${fmtN('protein', v.protein)}\u00a0g\u00a0Eiweiß` : per;
  return html`
    <div class="pick-row" data-key="${f.id}">
      <button type="button" class="pick-food" data-n="pick" data-id="${f.id}">
        <span class="row-title">${f.name}${f.kind === 'recipe' ? html` <span class="badge">Netto</span>` : ''}</span>
        <span class="row-sub">${f.brand ? `${f.brand} · ` : ''}${sub}</span>
      </button>
      ${quickAdd && last ? html`<button type="button" class="icon-btn pick-add" data-n="log" data-id="${f.id}" aria-label="${f.name}, ${amountText({ ...last, quick: f.quick })} sofort eintragen">${icon('plus')}</button>` : ''}
      <button type="button" class="icon-btn pick-more-btn" data-n="food-menu" data-id="${f.id}" aria-label="Aktionen für ${f.name}">${icon('more')}</button>
    </div>`;
}

/**
 * Such-Sheet. mode 'track' trägt direkt ein; mode 'pick' gibt das gewählte Lebensmittel zurück
 * (Netto-Analyse). onPick(food) wird SYNCHRON im Tipp aufgerufen – so kann das Mengen-Sheet die
 * Tastatur direkt öffnen (iOS erlaubt das nur innerhalb der Nutzeraktion).
 */
export function openFoodPicker({ mode = 'track', date = nutriDate(), onPick = null } = {}) {
  let query = '';
  let limit = 40;
  const PICK_STEP = 40;
  // Online-Vorschläge (Open Food Facts): nur nach kurzer Tipp-Pause oder auf Wunsch
  const online = { q: '', status: 'idle', items: [], ctrl: null, timer: 0 };
  const filterOf = () => (['all', 'product', 'recipe'].includes(S.ui.nutri.filter) && Nutri.foods.some((f) => f.kind === 'recipe') ? S.ui.nutri.filter : 'all');
  const qTrim = () => query.trim();
  /** Treffer und mitgetippte Menge. Steht keine Einheit dabei, gehört die Zahl zuerst zum Namen („Skyr 0,2“). */
  const lookup = () => {
    const f = filterOf();
    const fits = (x) => (f === 'all' || (f === 'recipe' ? x.kind === 'recipe' : x.kind !== 'recipe')) && !(mode === 'pick' && x.quick);
    const amount = splitAmount(query);
    const plain = amount && amount.sure ? [] : searchFoods(query).filter(fits);
    if (!amount || plain.length) return { found: plain, amount: null };
    const found = searchFoods(amount.text, true).filter(fits);
    if (found.length) return { found, amount };
    // „haferflocken 3 el“, aber ohne Portion „EL“: das Lebensmittel trotzdem zeigen, die Menge nicht raten
    const bare = amount.text.replace(UNIT_WORDS, ' ').replace(/\s+/g, ' ').trim();
    return { found: bare && bare !== amount.text ? searchFoods(bare).filter(fits) : [], amount: null, vague: true };
  };
  /** Suchwort ohne Mengenangabe, für die Online-Suche und neue Einträge. */
  const nameOnly = () => { const a = splitAmount(query); return a && (a.sure || a.grams) ? a.text : qTrim(); };

  const onlineMarkup = () => {
    const q = nameOnly();
    if (filterOf() === 'recipe' || q.length < 3) return '';
    if (online.q === q && online.status === 'loading') {
      return html`<div class="pick-online-head"><span class="nspinner nspinner--sm" aria-hidden="true"></span><span>Suche bei Open Food Facts …</span></div>`;
    }
    if (online.q === q && online.status === 'done') {
      if (!online.items.length) return html`<p class="pick-empty">Open Food Facts: keine passenden Produkte mit Nährwerten.</p>`;
      return html`
        <div class="pick-online-head"><span>Aus Open Food Facts</span></div>
        ${online.items.map((it, i) => html`
          <div class="pick-row" data-key="off-${it.barcode || i}">
            <button type="button" class="pick-food" data-n="online" data-i="${i}">
              <span class="row-title">${it.name}</span>
              <span class="row-sub">${it.brand ? `${it.brand} · ` : ''}${fmtN('kcal', it.per100.kcal)} kcal${it.per100.protein !== undefined ? ` · ${fmtN('protein', it.per100.protein)} g Eiweiß` : ''} je 100${'\u00a0'}g</span>
            </button>
          </div>`)}`;
    }
    const failed = online.q === q && (online.status === 'error' || online.status === 'offline');
    return html`
      <button type="button" class="pick-online-btn" data-n="online-search">
        ${icon('globe')}<span>${failed
          ? (online.status === 'offline' ? 'Du bist offline. Nochmal suchen' : 'Online-Suche ging nicht. Nochmal versuchen')
          : `Online nach „${q}“ suchen`}</span>
      </button>`;
  };

  const listMarkup = () => {
    const f = filterOf();
    const { found, amount, vague } = lookup();
    const shown = found.slice(0, limit);
    let local;
    if (!Nutri.foods.length) {
      local = html`<p class="pick-empty">Noch keine eigenen Lebensmittel. Scanne einen Barcode, suche online oder lege ein Produkt an. Es steht danach hier offline zur Verfügung.</p>`;
    } else if (!found.length) {
      local = html`<p class="pick-empty">${qTrim() ? `Nichts Gespeichertes für „${nameOnly()}“.` : (f === 'recipe' ? 'Noch keine Netto-Analysen.' : 'Noch keine Produkte.')}</p>`;
    } else {
      const last = mode === 'track' ? lastEntries() : new Map();
      local = html`${shown.map((x) => { const typed = amountFor(x, amount); return foodRow(x, vague || (amount && !typed) ? null : last.get(x.id), mode === 'track', typed); })}${found.length > shown.length
        ? html`<button type="button" class="btn btn--ghost btn--block pick-more" data-n="more">Weitere anzeigen (${fmtNum(found.length - shown.length, 0)})</button>` : ''}`;
    }
    return html`${local}${onlineMarkup()}`;
  };
  const FILTERS = [['all', 'Alle'], ['product', 'Produkte'], ['recipe', 'Gerichte']];
  const filterChips = () => html`
    <div class="seg seg--sm pick-filter" role="group" aria-label="Filter" style="--seg-n:3;--seg-i:${Math.max(0, FILTERS.findIndex(([v]) => v === filterOf()))}">
      ${FILTERS.map(([v, l]) => html`
        <button type="button" class="${cls('seg-btn', filterOf() === v && 'is-active')}" data-n="filter" data-v="${v}" aria-pressed="${filterOf() === v ? 'true' : 'false'}">${l}</button>`)}
    </div>`;
  const prevCount = mode === 'track' ? Nutri.entriesOn(addDays(date, -1)).length : 0;
  const bodyMarkup = () => html`
    <div class="pick-search">
      ${icon('search', 'pick-search-icon')}
      <input class="input" type="search" placeholder="${mode === 'track' ? 'Suchen, z. B. Skyr 250 g' : 'Lebensmittel suchen'}" value="${query}" data-autofocus
             autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-n-input="q" aria-label="Suche">
      <button type="button" class="pick-clear" data-n="clear" aria-label="Suche leeren" ${query ? '' : raw('hidden')}>${icon('x')}</button>
    </div>
    <div class="pick-tools">
      ${mode === 'track' ? html`
        <button type="button" class="pick-tool" data-n="quick" aria-label="Schnell eintragen">${icon('bolt')}<span>Schnell</span></button>
        <button type="button" class="pick-tool" data-n="new" aria-label="Neues Produkt anlegen">${icon('plus')}<span>Anlegen</span></button>
        <button type="button" class="pick-tool" data-n="net" aria-label="Netto-Analyse">${icon('layers')}<span>Netto</span></button>
        <button type="button" class="pick-tool" data-n="yesterday" aria-label="Einträge vom Vortag übernehmen" ${prevCount ? '' : raw('disabled')}>${icon('copy')}<span>Vortag</span></button>
        <button type="button" class="pick-tool" data-n="text" aria-label="Nährwerte aus Text einfügen">${icon('clipboard')}<span>Text</span></button>` : html`
        <button type="button" class="pick-tool" data-n="new" aria-label="Neues Produkt anlegen">${icon('plus')}<span>Anlegen</span></button>
        <button type="button" class="pick-tool" data-n="manual" aria-label="Werte eingeben">${icon('pencil')}<span>Werte</span></button>
        <button type="button" class="pick-tool" data-n="scan" aria-label="Barcode scannen">${icon('scan')}<span>Scan</span></button>`}
    </div>
    <div data-filter ${Nutri.foods.some((f) => f.kind === 'recipe') ? '' : raw('hidden')}>${filterChips()}</div>
    <div class="pick-results" data-results>${listMarkup()}</div>`;

  const cancelOnline = () => {
    clearTimeout(online.timer);
    if (online.ctrl) { try { online.ctrl.abort(); } catch (_) { /* egal */ } }
    online.ctrl = null;
  };

  Sheets.open({
    title: mode === 'pick' ? 'Zutat hinzufügen' : 'Eintragen',
    subtitle: mode === 'track' && date !== todayIso() ? fmtDate(date, 'full') : '',
    className: 'layer--tall layer--pick',
    body: bodyMarkup(),
    onClose: cancelOnline,
    onMount(el, handle) {
      const refresh = () => {
        if (handle.closed) return;
        patch(el.querySelector('[data-results]'), listMarkup());
        patch(el.querySelector('[data-filter]'), filterChips());
      };
      const runOnline = async () => {
        const q = nameOnly();
        if (q.length < 3 || filterOf() === 'recipe') return;
        cancelOnline();
        if (!navigator.onLine) { Object.assign(online, { q, status: 'offline', items: [] }); refresh(); return; }
        const ctrl = new AbortController();
        Object.assign(online, { q, status: 'loading', items: [], ctrl });
        refresh();
        try {
          const items = await searchOpenFoodFacts(q, ctrl.signal);
          if (online.ctrl !== ctrl) return;              // inzwischen neue Suche
          Object.assign(online, { status: 'done', items, ctrl: null });
        } catch (err) {
          if (online.ctrl !== ctrl) return;
          Object.assign(online, { status: 'error', items: [], ctrl: null });
        }
        refresh();
      };
      el.addEventListener('input', (e) => {
        if (!e.target.matches('[data-n-input="q"]')) return;
        query = e.target.value;
        limit = PICK_STEP;
        const clr = el.querySelector('[data-n="clear"]');
        if (clr) clr.hidden = !query;
        const name = nameOnly();
        if (online.q !== name) {                         // nur bei neuem Namen neu suchen, nicht bei Leerzeichen oder Menge
          cancelOnline();
          Object.assign(online, { q: '', status: 'idle', items: [] });
          if (name.length >= 3) online.timer = setTimeout(runOnline, 700);
        }
        refresh();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('[data-n-input="q"]')) {
          e.preventDefault();
          const first = lookup().found[0];
          if (first) choose(first);
          else { e.target.blur(); runOnline(); }
        }
      });
      const choose = (food) => {
        const amount = amountFor(food, lookup().amount);
        handle.close();
        if (mode === 'pick') { if (onPick) onPick(food, amount); return; }
        openAmountSheet({ food, date, amount });
      };
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        const what = b.dataset.n;
        if (what === 'pick') {
          const food = Nutri.food(b.dataset.id);
          if (food) choose(food);
        } else if (what === 'log') {
          const food = Nutri.food(b.dataset.id);
          const typed = food && amountFor(food, lookup().amount);
          const e0 = typed ? { ...typed, foodId: food.id, name: food.name, per100: { ...food.per100 }, ...(food.quick ? { quick: true } : {}) } : lastEntries().get(b.dataset.id);
          if (!e0) return;
          handle.close();
          logLike(e0, date);
        } else if (what === 'filter') {
          S.ui.nutri.filter = b.dataset.v;
          limit = PICK_STEP;
          haptic();
          refresh();
        } else if (what === 'more') {
          limit += PICK_STEP;
          refresh();
        } else if (what === 'online-search') {
          runOnline();
        } else if (what === 'online') {
          // Pflicht-Prüfdialog: gespeichert wird erst nach Bestätigung
          const it = online.items[Number(b.dataset.i)];
          if (!it) return;
          handle.close();
          openFoodEditor({ prefill: clone(it), source: 'off', then: mode === 'pick' ? 'pick' : 'track', date, onPick });
        } else if (what === 'clear') {
          const inp = el.querySelector('[data-n-input="q"]');
          query = '';
          limit = PICK_STEP;
          cancelOnline();
          Object.assign(online, { q: '', status: 'idle', items: [] });
          b.hidden = true;
          if (inp) { inp.value = ''; try { inp.focus(); } catch (_) { /* egal */ } }
          refresh();
        } else if (what === 'yesterday') {
          if (b.disabled) return;
          handle.close();
          Actions['nutri-copy'](null, null, date);
        } else if (what === 'quick') {
          handle.close();
          openQuickAdd({ date, name: nameOnly() });
        } else if (what === 'text') {
          handle.close();
          openPaste({ date });
        } else if (what === 'scan') {
          handle.close();
          openScanner({ mode, date, onPick });
        } else if (what === 'new') {
          handle.close();
          openFoodEditor({ prefill: { name: nameOnly() }, then: mode === 'pick' ? 'pick' : 'track', date, onPick });
        } else if (what === 'manual') {
          handle.close();
          openFoodEditor({ prefill: { name: nameOnly() }, then: 'pick', saveToDb: false, onPick });
        } else if (what === 'net') {
          handle.close();
          openNetAnalysis({ date });
        } else if (what === 'food-menu') {
          const food = Nutri.food(b.dataset.id);
          if (!food) return;
          const choice = await actionSheet({
            title: food.name,
            subtitle: food.kind === 'recipe' ? 'Netto-Analyse' : (food.brand || 'Produkt'),
            actions: [
              { value: 'edit', label: food.kind === 'recipe' ? 'Netto-Analyse bearbeiten' : 'Werte bearbeiten', icon: 'pencil', hint: 'Frühere Einträge bleiben unverändert' },
              ...(food.kind === 'recipe' ? [{ value: 'dup', label: 'Duplizieren', icon: 'copy', hint: 'Kopie mit allen Zutaten, das Original bleibt unverändert' }] : []),
              { value: 'delete', label: 'Aus der Liste löschen', icon: 'trash', danger: true, hint: 'Einträge im Tagebuch bleiben erhalten' }
            ]
          });
          if (choice === 'dup') {
            handle.close();
            openNetAnalysis({ food, date, duplicate: true });
          } else if (choice === 'edit') {
            handle.close();
            if (food.kind === 'recipe') openNetAnalysis({ food, date, thenTrack: false });
            else if (food.quick) openQuickAdd({ food });
            else openFoodEditor({ food, then: 'none' });
          } else if (choice === 'delete') {
            Nutri.deleteFood(food.id);
            refresh();
            toast(`Gelöscht: ${food.name}`, {
              action: { label: 'Rückgängig', run: () => { Nutri.saveFood(food); if (!handle.closed) refresh(); } }
            });
          }
        }
      });
    }
  });
}

Actions['nutri-add'] = () => openFoodPicker({ mode: 'track', date: nutriDate() });

/* ---------- Menge eintragen ----------------------------------------------------------- */
/** Vorgeschlagene Menge: zuletzt genutzte Menge dieses Lebensmittels, sonst die erste Portion, sonst 100 g. */
function suggestedAmount(food) {
  let last = null;
  for (const e of Nutri.log) {
    if (e.foodId === food.id && (!last || e.createdAt > last.createdAt)) last = e;
  }
  last = entryAsNow(last, food);
  if (last) return { grams: last.grams, portion: last.portion ? portionOf(food, last) : null, count: last.portion ? last.portion.count : 1 };
  // Portionen über der Eintragsgrenze (z. B. „Ganzes Gericht“ mit 6 kg) nicht vorschlagen
  const fit = food.portions.find((p) => p.grams <= NUTRI_MAX_GRAMS);
  if (fit) return { grams: fit.grams, portion: fit, count: 1 };
  return { grams: 100, portion: null, count: 1 };
}

const MAX_PORTIONS = 12;               // so viele speichert normFood
/** „Rückgängig“ nach dem Eintragen: nimmt genau diesen Eintrag wieder heraus. */
const undoEntry = (id) => ({ label: 'Rückgängig', run: () => { Nutri.deleteEntries([id]); renderView('nutrition'); } });

/* ---------- Live-Bedarfsdeckung & Kalorien-Grammgrenze --------------------------------- */
/** Summen eines Tages ohne den gerade bearbeiteten Eintrag (dessen Kalorien zählen nicht gegen das Restbudget). */
export function nutriDayBase(date, excludeId = null) {
  return sumEntries(Nutri.entriesOn(date).filter((e) => e.id !== excludeId));
}
const nutriDayWord = (date) => {
  const rel = relativeDay(date);
  return rel ? rel.toLowerCase() : `am ${fmtDate(date, 'numeric')}`;
};

/** Live-Vorschau: So steht der Tag danach da. Die glimmenden Striche und der helle Teil des Balkens sind dieser Eintrag. */
export function nutriImpactMarkup({ date, base, add, lead = '' }) {
  const goal = Nutri.goalFor(date) || {};
  return html`
    <div class="after">
      <p class="after-head">Danach ${nutriDayWord(date)}${lead ? html`<span>${lead}</span>` : ''}</p>
      <div class="after-two">${kcalGauge(base.kcal, goal.kcal, { add: add.kcal })}${bigMeter('protein', base.protein, goal.protein, { add: add.protein })}</div>
    </div>`;
}

/**
 * Wie viel passt noch bis zum Kalorienziel? Ausschließlich auf Kalorienbasis; ohne Kalorienziel ausgeblendet.
 * current: aktuell gewählte Menge (Gramm bzw. Portionen) – wird markiert, wenn sie über der Grenze liegt.
 * chip: kompakter Knopf zum Übernehmen der Höchstmenge (Mengen-Sheet).
 */
export function nutriMaxMarkup({ date, base, per100, perPortion = false, current = null, suffix = '', chip = false }) {
  const goal = Nutri.goalFor(date);
  if (!goal || !goal.kcal) return '';
  const r = maxAmountForKcal(goal.kcal, base.kcal, per100.kcal, perPortion);
  if (r.state === 'full') return html`<p class="nmax is-full">Das Kalorienziel ist schon erreicht.</p>`;
  if (r.state === 'nokcal') return chip ? html`<p class="nmax is-full">Enthält keine Kalorien, die Menge ändert am Ziel nichts.</p>` : '';
  const max = r.max;
  const over = current !== null && current > max + (perPortion ? 0.05 : 0.5);
  const amount = (n) => (perPortion ? `${fmtNum(n, 1)} ${n === 1 ? 'Portion' : 'Portionen'}` : `${fmtNum(n, 0)} g`);
  // Der Knopf übernimmt höchstens, was ein einzelner Eintrag fassen darf
  const chipVal = Math.min(max, perPortion ? 50 : NUTRI_MAX_GRAMS);
  const same = current !== null && Math.abs(current - chipVal) < (perPortion ? 0.05 : 0.5);
  return html`
    <div class="${cls('nmax', over && 'is-over')}">
      <span>Bis zum Kalorienziel passen <b>${amount(max)}</b>${suffix}</span>
      ${chip && max > 0 && !same ? html`<button type="button" class="btn btn--sm" data-n="max-chip" data-g="${String(chipVal)}" aria-label="${amount(chipVal)} übernehmen">Übernehmen</button>` : ''}
    </div>`;
}

/** Zuletzt frei abgewogene Grammzahlen dieses Lebensmittels (ohne 100 g und ohne Portionsgrößen). */
function recentGrams(food, limit = 3) {
  if (!food) return [];
  const skip = new Set([100, ...food.portions.map((p) => p.grams)]);
  const list = Nutri.log.filter((e) => e.foodId === food.id && !e.portion).sort((a, b) => b.createdAt - a.createdAt);
  const out = [];
  for (const e of list) {
    const g = r1(e.grams);
    if (skip.has(g) || out.includes(g)) continue;
    out.push(g);
    if (out.length >= limit) break;
  }
  return out;
}

/** Eintrag mit aktueller Uhrzeit erneut zum selben Tag hinzufügen, mit genau denselben Werten. */
function repeatNutriEntry(entry) {
  const copy = { ...clone(entry), id: uid('ne'), time: nowHHMM(), createdAt: Date.now() };
  Nutri.saveEntries([copy]);
  const food = Nutri.food(entry.foodId);
  if (food) Nutri.markUsed(food);
  haptic('success');
  if (S.ui.tab === 'nutrition') renderView('nutrition');
  toast(`${entry.name} nochmal eingetragen${entry.date === todayIso() ? '' : `, am ${fmtDate(entry.date, 'dayMonth')}`}`, {
    type: 'success',
    action: { label: 'Rückgängig', run: () => { Nutri.deleteEntries([copy.id]); renderView('nutrition'); } }
  });
}

/**
 * Mengen-Sheet für neues (food) oder bestehendes (entry) Tagebuch-Element.
 * Fokus liegt direkt im Grammfeld (Zahlentastatur mit Komma). Bei gewählter Portion gibt es zusätzlich
 * ein frei editierbares Faktor-Feld (z. B. 0,8 × Becher).
 */
export function openAmountSheet({ food = null, entry = null, date = nutriDate(), amount = null }) {
  const per100 = entry ? entry.per100 : food.per100;
  // Alter Eintrag: Seine Portion wiegt, was sie damals wog, auch wenn das Gericht heute ein anderes Gewicht hat
  const then = entry && entry.portion && entry.portion.count > 0 ? r1(entry.grams / entry.portion.count) : 0;
  const own = then && food ? portionOf(food, entry) : null;
  const portions = (food ? food.portions : []).map((p) => (own && p.id === own.id && Math.abs(then - p.grams) > p.grams * 0.02 ? { ...p, grams: then } : p));
  const name = entry ? entry.name : food.name;
  const start = entry
    ? { grams: entry.grams, portion: entry.portion ? portionOf({ portions }, entry) : null, count: entry.portion ? entry.portion.count : 1 }
    : amount ? { grams: amount.grams, portion: amount.portion ? portions.find((p) => p.label === amount.portion.label) || null : null, count: amount.portion ? amount.portion.count : 1 }
    : suggestedAmount(food);
  const st = {
    grams: numToInput(start.grams),
    portion: start.portion,
    factor: numToInput(start.portion ? r1(start.count * 100) / 100 : 1),
    time: entry ? entry.time : nowHHMM()
  };
  // Schnell-Gerichte: Werte gelten je Portion → statt Gramm wird die Anzahl der Portionen eingegeben (1 Portion = 100 Recheneinheiten)
  const perPortion = Boolean((food && food.quick) || (entry && entry.quick));
  if (perPortion) st.grams = numToInput(Math.round(Number(start.grams) || 100) / 100);
  const gramsOf = () => (perPortion ? (nonNeg(st.grams, 99) || 0) * 100 : (typedAmount(st.grams, NUTRI_MAX_GRAMS) || 0));
  const factorOf = () => nonNeg(st.factor, 99) || 0;
  const recent = perPortion ? [] : recentGrams(food);
  const base = nutriDayBase(date, entry ? entry.id : null);

  const preview = () => {
    const v = valuesFor(per100, gramsOf());
    return html`
      ${fiveValues(v)}
      <div class="nlive" aria-live="polite">
        ${nutriImpactMarkup({ date, base, add: v })}
        ${nutriMaxMarkup({ date, base, per100, perPortion, current: perPortion ? (nonNeg(st.grams) || 0) : gramsOf(), chip: true })}
      </div>`;
  };
  const gNum = () => typedAmount(st.grams);
  const chips = () => (perPortion ? '' : html`
    <div class="chips namount-chips" role="group" aria-label="Menge wählen">
      <button type="button" class="${cls('chip', !st.portion && gNum() === 100 && 'is-selected')}" data-n="grams-chip" data-g="100">100 g</button>
      ${portions.map((p) => {
        const sel = st.portion && st.portion.id === p.id;
        return html`<button type="button" class="${cls('chip', sel && 'is-selected')}" data-n="portion" data-id="${p.id}"
                    aria-label="${p.label}, ${fmtG(p.grams)}${sel ? `, Faktor ${fmtNum(factorOf(), 2)}` : ''}">
            <span>${p.label}</span><small class="num">${fmtNum(p.grams, 1)} g</small></button>`;
      })}
      ${recent.map((g) => html`<button type="button" class="${cls('chip chip--recent', !st.portion && gNum() === g && 'is-selected')}" data-n="grams-chip" data-g="${g}"
            aria-label="Zuletzt: ${fmtG(g)}">${icon('history')}<span class="num">${fmtNum(g, 1)} g</span></button>`)}
    </div>`);

  const body = () => html`
    <form class="form namount" novalidate>
      ${chips()}
      <div class="${cls('namount-row', st.portion && !perPortion && 'has-factor')}">
        ${/* Faktor-Feld immer im DOM (nur ausgeblendet): so verschiebt das Morphing nie das fokussierte Grammfeld */ ''}
        <div class="field namount-factor" data-key="factor" ${st.portion && !perPortion ? '' : raw('hidden')}>
          <label class="field-label" for="namount-f">${st.portion ? st.portion.label : 'Portion'}</label>
          <div class="input-unit input-unit--lead">
            <span>×</span>
            <input class="input num" id="namount-f" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                   value="${st.factor}" data-select-on-focus data-n-input="factor" aria-label="Faktor für ${st.portion ? st.portion.label : 'die Portion'}">
          </div>
        </div>
        <div class="field namount-grams" data-key="grams">
          <label class="field-label" for="namount-g">${perPortion ? 'Portionen' : 'Menge'}</label>
          <div class="input-unit input-unit--tight">
            <input class="input num" id="namount-g" name="grams" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done"
                   value="${st.grams}" data-autofocus="select" data-select-on-focus data-n-input="grams">
            <span>${perPortion ? '×' : 'g'}</span>
          </div>
        </div>
        <div class="field namount-time" data-key="time">
          <label class="field-label" for="namount-t">Uhrzeit</label>
          <input class="input num" id="namount-t" name="time" type="time" data-act="open-picker" value="${st.time}" data-n-input="time">
        </div>
      </div>
      ${preview()}
      <p class="form-error" role="alert" hidden></p>
      <button type="submit" class="btn btn--primary btn--lg btn--block">${entry ? 'Speichern' : 'Eintragen'}</button>
      ${entry ? html`
        <div class="btn-row namount-more">
          <button type="button" class="btn btn--lg" data-n="repeat">${icon('copy')}Nochmal</button>
          <button type="button" class="btn btn--lg is-danger" data-n="delete">${icon('trash')}Löschen</button>
        </div>` : ''}
    </form>`;

  Sheets.open({
    title: name,
    subtitle: `${entry ? fmtDate(entry.date, 'day') + ' · ' : (date !== todayIso() ? fmtDate(date, 'day') + ' · ' : '')}${perPortion ? '1 Portion' : '100 g'}: ${fmtN('kcal', per100.kcal)} kcal, ${fmtN('protein', per100.protein)} g Eiweiß`,
    body: body(),
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      // Morphing lässt fokussierte Felder in Ruhe – berechnete Werte daher gezielt setzen
      const setField = (sel, v) => { const f = el.querySelector(sel); if (f && f.value !== v) f.value = v; };
      el.addEventListener('input', (e) => {
        const t = e.target;
        if (t.matches('[data-n-input="grams"]')) {
          st.grams = t.value;
          if (!perPortion && st.portion) {
            // Portion bleibt aktiv, solange die Menge einem (Komma-)Vielfachen entspricht – sonst sauber lösen
            const g = typedAmount(t.value) || 0;
            const f = Math.round((g / st.portion.grams) * 100) / 100;
            if (g > 0 && f > 0 && Math.abs(f * st.portion.grams - g) <= 0.05) st.factor = numToInput(f);
            else { st.portion = null; st.factor = '1'; }
          }
          rerender();
        } else if (t.matches('[data-n-input="factor"]')) {
          st.factor = t.value;
          const f = factorOf();
          if (f > 0 && st.portion) st.grams = numToInput(r1(st.portion.grams * f));
          rerender();
          setField('#namount-g', st.grams);
        } else if (t.matches('[data-n-input="time"]')) {
          st.time = t.value;
        }
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'grams-chip' || b.dataset.n === 'max-chip') {
          st.portion = null; st.factor = '1'; st.grams = numToInput(Number(b.dataset.g));
        } else if (b.dataset.n === 'portion') {
          const p = portions.find((x) => x.id === b.dataset.id);
          if (!p) return;
          // erneuter Tipp auf dieselbe Portion: +1
          if (st.portion && st.portion.id === p.id) st.factor = numToInput(Math.min(99, r1((factorOf() + 1) * 100) / 100));
          else { st.portion = p; st.factor = '1'; }
          st.grams = numToInput(r1(p.grams * factorOf()));
        } else if (b.dataset.n === 'delete') {
          handle.close();
          deleteNutriEntryWithUndo(entry);
          return;
        } else if (b.dataset.n === 'repeat') {
          handle.close();
          repeatNutriEntry(entry);
          return;
        } else return;
        haptic();
        rerender();
        setField('#namount-g', st.grams);
        setField('#namount-f', st.factor);
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const rawAmount = typedAmount(st.grams);
        const grams = perPortion ? (rawAmount || 0) * 100 : rawAmount;
        if (!grams || grams > NUTRI_MAX_GRAMS || (perPortion && rawAmount > 50)) {
          errEl.textContent = perPortion
            ? (rawAmount > 50 ? 'Höchstens 50 Portionen pro Eintrag.' : 'Bitte die Anzahl der Portionen eintragen.')
            : (grams > NUTRI_MAX_GRAMS ? `Höchstens ${fmtNum(NUTRI_MAX_GRAMS, 0)} g pro Eintrag.` : 'Bitte eine Menge in Gramm eintragen.');
          errEl.hidden = false;
          haptic('warn');
          const g = el.querySelector('#namount-g');
          if (g) g.focus();
          return;
        }
        const time = TIME_RE.test(st.time) ? st.time : (entry ? entry.time : nowHHMM());
        const portion = perPortion
          ? { label: 'Portion', count: Math.round(rawAmount * 100) / 100 }
          : st.portion ? { label: st.portion.label, count: Math.round((grams / st.portion.grams) * 100) / 100 }
            : entry && entry.portion && r1(grams) === r1(entry.grams) ? entry.portion : null;                    // Portion inzwischen umbenannt: Angabe bleibt
        let added = '';
        if (entry) {
          const next = { ...entry, grams: r1(grams), time };
          if (portion) next.portion = portion; else delete next.portion;
          Nutri.saveEntries([next]);
        } else {
          const next = {
            id: uid('ne'), date, time, createdAt: Date.now(), foodId: food.id, name: food.name,
            grams: r1(grams), per100: { ...food.per100 }
          };
          if (food.brand) next.brand = food.brand;
          if (food.kind === 'recipe') next.kind = 'recipe';
          if (food.quick) next.quick = true;
          if (portion) next.portion = portion;
          Nutri.saveEntries([next]);
          Nutri.markUsed(food);
          added = next.id;
          haptic('success');
        }
        handle.close();
        if (S.ui.tab === 'nutrition') renderView('nutrition');
        if (!entry) toast(`${name} · ${perPortion ? `${fmtNum(rawAmount, 2)} Portion${rawAmount === 1 ? '' : 'en'}` : fmtG(grams)} eingetragen`, { type: 'success', action: undoEntry(added) });
      });
    }
  });
}

function deleteNutriEntryWithUndo(entry) {
  Nutri.deleteEntries([entry.id]);
  renderView('nutrition');
  toast(`Gelöscht: ${entry.name}`, {
    action: { label: 'Rückgängig', run: () => { Nutri.saveEntries([entry]); renderView('nutrition'); } }
  });
}

Actions['nutri-entry'] = (el) => {
  const entry = Nutri.log.find((e) => e.id === el.dataset.id);
  if (!entry) return;
  const food = Nutri.food(entry.foodId);
  if (entry.quick && !food) { openQuickAdd({ entry }); return; }
  // Portionen des Produkts anbieten, aber mit den Werten des Eintrags rechnen (Historie bleibt unverändert)
  openAmountSheet({ entry, food: food ? { ...food, per100: entry.per100 } : null, date: entry.date });
};


/* ---------- Schnell eintragen ------------------------------------------------------------- */
/**
 * Wie „Schnell hinzufügen“ bei Yazio: Kalorien, KH, Eiweiß, Fett und Ballaststoffe EINMAL direkt für das
 * Gericht eingeben – ohne Produkt und ohne Grammzahl. Optional als Gericht merken; es steht danach in der
 * Suche und wird mit einem Tipp (Anzahl Portionen) erneut eingetragen.
 * Modi: neuer Eintrag (prefill = erkannte Werte aus dem Text-Import) | entry = Schnell-Eintrag bearbeiten | food = gemerktes Gericht bearbeiten.
 */
function openQuickAdd({ date = nutriDate(), name = '', entry = null, food = null, prefill = null, read = null, resume = null } = {}) {
  const src = entry ? entry.per100 : (food ? food.per100 : prefill);
  const count0 = entry ? Math.round(Number(entry.grams) || 100) / 100 || 1 : 1;
  const multi = Boolean(entry && (entry.portion || count0 !== 1));   // Eintrag in Portionen: Werte je Portion und Anzahl zeigen
  const st = resume || {
    name: entry ? entry.name : (food ? food.name : name),
    vals: Object.fromEntries(NUTRI_KEYS.map((k) => [k, src && !(prefill && src[k] === undefined) ? numToInput(r1(src[k] || 0)) : ''])),
    count: numToInput(count0),
    time: entry ? entry.time : nowHHMM(),
    remember: Boolean(food)
  };
  let unsaved = Boolean(resume || prefill);                        // ohne Speichern geschlossen? Dann lässt sich alles zurückholen
  const close = (handle) => { unsaved = false; handle.close(); };
  const quickVals = () => {
    const out = {};
    for (const k of NUTRI_KEYS) out[k] = nonNeg(k === 'kcal' ? parseKcal(st.vals[k]) : st.vals[k], k === 'kcal' ? 9000 : 1000) || 0;
    return out;
  };
  const countOf = () => (multi ? nonNeg(st.count, 50) || 0 : 1);
  const total = () => { const v = quickVals(); if (!entry) v.kcal = v.kcal || guess(); for (const k of NUTRI_KEYS) v[k] *= countOf(); return v; };
  // Kalorien leer gelassen, Makros da: Neue Einträge rechnen damit, bei alten ist es ein Vorschlag
  const guess = () => { const v = quickVals(); const k = Math.round(kcalFromMacros(v)); return (!String(st.vals.kcal || '').trim() || (entry && !v.kcal)) && k > 0 ? k : 0; };
  // Import ohne Kalorien („35P 18F 50C“): aus den Makros gerechnet, sonst stünden still 0 kcal im Tagebuch
  const macros = prefill ? ['carbs', 'protein', 'fat'].filter((k) => prefill[k] !== undefined).length : 0;
  const kept = resume && resume.kept;                              // nach „Weiter eintragen“: Lesart, Hinweis und Mitrechnen wie zuvor
  let filled = kept ? kept.filled : macros > 1 && prefill.kcal === undefined && guess() > 0;
  if (filled && !kept) st.vals.kcal = String(guess());
  // Der eingefügte Text steht über den Werten: Kein Leser versteht jede Schreibweise, so fällt ein Fehler sofort auf
  const source = ((read && read.source) || '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 4000);
  // Text-Import: was gezählt wurde, und bei Zweifel die andere Lesart mit einem Tipp
  let other = kept ? kept.other : (read && read.alt) || null;
  let note = kept ? kept.note : (read && read.note) || '';
  const body = () => html`
    <form class="form nquick" novalidate>
      ${source ? html`
        <div class="${cls('nsource', st.srcOpen && 'is-open')}">
          <button type="button" class="nsource-text" data-n="src" aria-expanded="${st.srcOpen ? 'true' : 'false'}" aria-label="Dein Text, ${st.srcOpen ? 'kürzer' : 'ganz'} zeigen"><span>${source}</span></button>
          <button type="button" class="text-btn" data-n="src-edit">Text ändern</button>
        </div>` : ''}
      <fieldset class="field">
        <legend class="field-label">Nährwerte ${food || multi ? 'je Portion' : 'für das ganze Gericht'}</legend>
        <div class="nfood-grid">
          ${NUTRI_KEYS.map((k) => html`
            <label class="nfood-val" data-c="${k}">
              <span class="nfood-name">${NUTRI_META[k].label}</span>
              <span class="input-unit">
                <input class="input num" type="text" inputmode="decimal" autocomplete="off" value="${st.vals[k]}" placeholder="${k === 'kcal' && !entry && guess() ? guess() : 0}" data-n-input="val" data-k="${k}"
                       data-select-on-focus ${k === 'kcal' && !prefill ? raw('data-autofocus') : ''}>
                <span>${NUTRI_META[k].unit}</span>
              </span>
            </label>`)}
        </div>
        ${guess() && !entry ? html`<p class="hint">Kalorien leer: Es zählen ${fmtNum(guess(), 0)} kcal aus den Makros.</p>` : ''}
        ${guess() && entry ? html`<button type="button" class="text-btn" data-n="guess" data-g="${guess()}">Aus den Makros: ${fmtNum(guess(), 0)} kcal übernehmen</button>` : ''}
        ${note ? html`<p class="hint nread">${note.split('\n').map((l) => html`<span class="${cls(/^(?:Nicht|Achtung)/.test(l) && 'is-strong')}">${l}</span>`)}</p>` : ''}
        ${other ? html`<button type="button" class="text-btn" data-n="other">${other.label}</button>` : ''}
        ${filled ? html`<p class="hint">Im Text standen keine Kalorien. Sie sind aus den Makros gerechnet.</p>` : ''}
      </fieldset>
      <div class="${cls('nquick-row', food && 'is-alone', multi && 'has-count')}">
        <div class="field">
          <label class="field-label" for="nq-name">Name <small>optional</small></label>
          <input class="input" id="nq-name" type="text" value="${st.name}" maxlength="80" placeholder="z. B. Döner" autocomplete="off" autocapitalize="sentences" data-n-input="name">
        </div>
        ${food ? '' : html`
          ${multi ? html`
          <div class="field">
            <label class="field-label" for="nq-count">Portionen</label>
            <input class="input num" id="nq-count" type="text" inputmode="decimal" autocomplete="off" value="${st.count}" data-n-input="count" data-select-on-focus>
          </div>` : ''}
          <div class="field namount-time">
            <label class="field-label" for="nq-time">Uhrzeit</label>
            <input class="input num" id="nq-time" type="time" data-act="open-picker" value="${st.time}" data-n-input="time">
          </div>`}
      </div>
      ${food ? '' : html`
        ${entry ? '' : html`
          <label class="switch-row nq-keep">
            <span class="switch-text"><b>Als Gericht merken</b><small>Steht danach in der Suche</small></span>
            <input type="checkbox" class="switch" data-n-input="remember" ${st.remember ? raw('checked') : ''}>
          </label>`}
        <div class="nlive">${nutriImpactMarkup({ date: entry ? entry.date : date, base: nutriDayBase(entry ? entry.date : date, entry ? entry.id : null), add: total() })}</div>`}
      <p class="form-error" role="alert" hidden></p>
      <button type="submit" class="btn btn--primary btn--lg btn--block">${food || entry || prefill ? 'Speichern' : 'Eintragen'}</button>
      ${entry ? html`
        <div class="btn-row namount-more">
          <button type="button" class="btn btn--lg" data-n="repeat">${icon('copy')}Nochmal</button>
          <button type="button" class="btn btn--lg is-danger" data-n="delete">${icon('trash')}Löschen</button>
        </div>` : ''}
    </form>`;

  Sheets.open({
    title: food ? 'Gericht bearbeiten' : (entry ? 'Schnell-Eintrag' : (prefill ? 'Import prüfen' : 'Schnell eintragen')),
    subtitle: food ? 'Frühere Einträge behalten ihre Werte' : (date !== todayIso() && !entry ? fmtDate(date, 'full') : ''),
    body: body(),
    onClose() { if (unsaved) toastUnsaved(() => openQuickAdd({ date, name, entry, food, prefill, read, resume: { ...st, kept: { filled, other, note } } })); },
    onMount(el, handle) {
      el.addEventListener('input', (e) => {
        unsaved = true;
        const t = e.target;
        const k = t.dataset.nInput;
        if (k === 'name') st.name = t.value;
        else if (k === 'val') {
          st.vals[t.dataset.k] = t.value;
          if (t.dataset.k === 'kcal') filled = false;                         // selbst eingetragen gilt
          else if (filled) {
            st.vals.kcal = String(Math.round(kcalFromMacros(quickVals())) || '');
            const f = el.querySelector('[data-n-input="val"][data-k="kcal"]');
            if (f) f.value = st.vals.kcal;
          }
          handle.setBody(body());
        }
        else if (k === 'count') { st.count = t.value; handle.setBody(body()); }
        else if (k === 'time') st.time = t.value;
      });
      el.addEventListener('change', (e) => { if (e.target.dataset.nInput === 'remember') st.remember = e.target.checked; });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-n="src"]')) { st.srcOpen = !st.srcOpen; handle.setBody(body()); return; }
        if (e.target.closest('[data-n="src-edit"]')) { close(handle); openPaste({ text: read.source, date }); return; }
        const g = e.target.closest('[data-n="guess"]');
        if (g) {
          e.preventDefault();
          st.vals.kcal = g.dataset.g;
          const f = el.querySelector('[data-n-input="val"][data-k="kcal"]');
          if (f) f.value = g.dataset.g;
          haptic();
          handle.setBody(body());
          return;
        }
        if (e.target.closest('[data-n="other"]') && other) {
          e.preventDefault();
          const back = { vals: Object.fromEntries(NUTRI_KEYS.filter((k) => st.vals[k] !== '').map((k) => [k, quickVals()[k]])), note, label: other.back || 'Zurück zum ersten Vorschlag', back: other.back ? '' : other.label };
          for (const k of NUTRI_KEYS) {
            st.vals[k] = other.vals[k] === undefined ? '' : numToInput(r1(other.vals[k]));
            const f = el.querySelector(`[data-n-input="val"][data-k="${k}"]`);
            if (f) f.value = st.vals[k];
          }
          note = other.note || '';
          other = back;
          filled = false;
          haptic();
          handle.setBody(body());
          return;
        }
        const b = e.target.closest('[data-n="delete"]');
        if (b && entry) { close(handle); deleteNutriEntryWithUndo(entry); return; }
        if (e.target.closest('[data-n="repeat"]') && entry) { close(handle); repeatNutriEntry(entry); }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const fail = (msg, sel) => { errEl.textContent = msg; errEl.hidden = false; haptic('warn'); const f = sel && el.querySelector(sel); if (f) f.focus(); };
        const vals = {};
        for (const k of NUTRI_KEYS) {
          const rv = String(st.vals[k] || '').trim();
          const v = rv === '' ? 0 : nonNeg(k === 'kcal' ? parseKcal(rv) : rv);   // wie die Vorschau: „1.200“ = 1200 kcal
          const max = k === 'kcal' ? 9000 : 1000;
          if (v === null || v > max) return fail(`${NUTRI_META[k].label}: bitte eine Zahl bis ${fmtNum(max, 0)} eintragen.`, `[data-k="${k}"]`);
          vals[k] = r1(v);
        }
        const auto = !entry && !String(st.vals.kcal || '').trim() && guess();       // Kalorien leer gelassen: nicht still 0 speichern
        if (auto) vals.kcal = auto;
        if (!vals.kcal && !vals.carbs && !vals.protein && !vals.fat) return fail('Bitte mindestens die Kalorien eintragen.', '[data-k="kcal"]');
        const label = st.name.trim() || 'Schnell eingetragen';
        const time = TIME_RE.test(st.time) ? st.time : nowHHMM();
        // Gespeichert wird je Portion (1 Portion = 100 Recheneinheiten) – so passen die bestehenden Summen ohne Sonderfall.
        if (food) {
          Nutri.saveFood(normFood({ ...food, name: label, per100: vals }));
          close(handle);
          toast('Gericht gespeichert · frühere Einträge unverändert', { type: 'success' });
          if (S.ui.tab === 'nutrition') renderView('nutrition');
          return;
        }
        if (entry) {
          const n = multi ? nonNeg(st.count, 50) : 1;
          if (!n) return fail('Bitte die Anzahl der Portionen eintragen, höchstens 50.', '#nq-count');
          const next = { ...entry, name: label, time, grams: r1(n * 100), per100: vals };
          if (multi) next.portion = { label: 'Portion', count: Math.round(n * 100) / 100 }; else delete next.portion;
          Nutri.saveEntries([next]);
          close(handle);
          renderView('nutrition');
          return;
        }
        let foodId = '';
        if (st.remember) {
          const f = normFood({ id: uid('food'), kind: 'product', quick: true, name: label, per100: vals, portions: [], createdAt: Date.now(), lastUsedAt: Date.now(), uses: 1 });
          Nutri.saveFood(f);
          foodId = f.id;
        }
        const next = { id: uid('ne'), date, time, createdAt: Date.now(), foodId, name: label, grams: 100, per100: vals, quick: true };
        if (foodId) next.portion = { label: 'Portion', count: 1 };
        Nutri.saveEntries([next]);
        haptic('success');
        close(handle);
        if (S.ui.tab === 'nutrition') renderView('nutrition');
        toast(`${st.name.trim() ? `${label} · ` : ''}${fmtN('kcal', vals.kcal)} kcal ${auto ? 'aus den Makros ' : ''}eingetragen`, { type: 'success', action: undoEntry(next.id) });
      });
    }
  });
}

Actions['nutri-quick'] = () => openQuickAdd({ date: nutriDate() });

/* ---------- Nährwerte aus Text / Zwischenablage ------------------------------------------- */
/** Text aus einer anderen App (Teilen): erkannte Werte gehen direkt zur Prüfung, sonst bleibt der Text zum Ändern stehen. */
export function openSharedText(text) {
  const hit = readNutriText(text);
  if (hit) openQuickAdd({ date: todayIso(), name: hit.name, prefill: hit.vals, read: { ...hit, source: text } });
  else openPaste({ text, failed: true });
}
function openPaste({ text = '', date = nutriDate(), failed = false } = {}) {
  let draft = text;
  Sheets.open({
    title: 'Nährwerte aus Text',
    subtitle: date !== todayIso() ? fmtDate(date, 'full') : '',
    body: html`
      <form class="form" novalidate>
        <button type="button" class="btn btn--lg btn--block" data-n="clip">${icon('clipboard')}Aus Zwischenablage einfügen</button>
        <div class="field">
          <label class="field-label" for="np-text">Oder Text hier einfügen</label>
          <textarea class="input input--area" id="np-text" rows="6" autocomplete="off" aria-describedby="np-hint" placeholder="Weihnachtsessen&#10;Kalorien: 1250&#10;Kohlenhydrate: 110&#10;Eiweiß: 45&#10;Fett: 55&#10;Ballaststoffe: 8">${text}</textarea>
          <p class="field-hint" id="np-hint">Kurzform: 1250, 110, 45, 55, 8 (Kalorien, Kohlenhydrate, Eiweiß, Fett, Ballaststoffe)</p>
        </div>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Werte prüfen</button>
      </form>`,
    onClose() { if (draft.trim()) toastUnsaved(() => openPaste({ text: draft, date })); },
    onMount(el, handle) {
      const area = el.querySelector('#np-text');
      const errEl = el.querySelector('.form-error');
      const fail = (msg) => { errEl.textContent = msg; errEl.hidden = false; haptic('warn'); area.focus(); };
      const review = () => {
        if (!area.value.trim()) return fail('Füge zuerst einen Text mit Nährwerten ein.');
        const hit = readNutriText(area.value);
        if (!hit) return fail('Keine Nährwerte erkannt. Nutze z. B. „Kalorien: 1250“ oder „1250, 110, 45, 55, 8“.');
        draft = '';
        handle.close();
        openQuickAdd({ date, name: hit.name, prefill: hit.vals, read: { ...hit, source: area.value } });
      };
      area.addEventListener('input', () => { errEl.hidden = true; draft = area.value; });
      if (failed) { errEl.textContent = 'In diesem Text habe ich keine Nährwerte erkannt. Du kannst ihn hier ändern.'; errEl.hidden = false; }
      el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); review(); });
      el.querySelector('[data-n="clip"]').addEventListener('click', async () => {
        let text;
        try { text = await navigator.clipboard.readText(); } catch (_) { text = null; }      // blockiert, abgelehnt oder nicht vorhanden
        if (handle.closed) return;
        if (text === null) return fail('Kein Zugriff auf die Zwischenablage. Halte das Textfeld gedrückt und wähle „Einfügen“.');
        if (!text.trim()) return fail('Die Zwischenablage enthält keinen Text.');
        area.value = text;
        review();
      });
    }
  });
}
Actions['nutri-paste'] = () => openPaste();

/* ---------- Vortag übernehmen --------------------------------------------------------- */
Actions['nutri-copy'] = (el, ev, forDate) => {
  const date = isValidIso(forDate) ? forDate : nutriDate();
  const from = addDays(date, -1);
  const source = Nutri.entriesOn(from);
  if (!source.length) { toast('Am Vortag gibt es keine Einträge.'); return; }
  const picked = new Set();
  const body = () => html`
    <div class="ncopy">
      <div class="ncopy-head">
        <span class="hint">Tipp an, was du übernehmen willst.</span>
        <button type="button" class="text-btn" data-n="all">${picked.size === source.length ? 'Keine' : 'Alle'}</button>
      </div>
      <div class="group">
        ${source.map((e) => {
          const v = entryValues(e);
          const on = picked.has(e.id);
          return html`
            <button type="button" class="${cls('row ncopy-row', on && 'is-on')}" data-n="toggle" data-id="${e.id}" aria-pressed="${on ? 'true' : 'false'}" data-key="${e.id}">
              <span class="ncopy-check">${on ? icon('check') : ''}</span>
              <span class="row-text">
                <span class="row-title">${e.name}</span>
                <span class="row-sub num">${e.time} · ${amountText(e)}</span>
              </span>
              <span class="row-end num">${fmtN('kcal', v.kcal)} kcal</span>
            </button>`;
        })}
      </div>
      <button type="button" class="btn btn--primary btn--lg btn--block btn--stick" data-n="apply" ${picked.size ? '' : raw('disabled')}>
        ${picked.size ? `${plural(picked.size, 'Eintrag', 'Einträge')} übernehmen` : 'Einträge auswählen'}
      </button>
    </div>`;
  Sheets.open({
    title: 'Vom Vortag übernehmen',
    subtitle: `${fmtDate(from, 'full')} → ${relativeDay(date) || fmtDate(date, 'day')}${date === todayIso() ? ', mit der jetzigen Uhrzeit' : ''}`,
    body: body(),
    onMount(el, handle) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'toggle') {
          if (picked.has(b.dataset.id)) picked.delete(b.dataset.id); else picked.add(b.dataset.id);
          haptic();
        } else if (b.dataset.n === 'all') {
          if (picked.size === source.length) picked.clear(); else source.forEach((x) => picked.add(x.id));
        } else if (b.dataset.n === 'apply') {
          const isToday = date === todayIso();
          const now = Date.now();
          const time = nowHHMM();
          const copies = source.filter((x) => picked.has(x.id)).map((x, i) => {
            const c = { ...clone(x), id: uid('ne'), date, createdAt: now + i };
            // Heute: aktuelle Uhrzeit (wie jeder neue Eintrag); beim Nachtragen eines früheren Tages die ursprüngliche
            if (isToday) c.time = time;
            return c;
          });
          Nutri.saveEntries(copies);
          handle.close();
          renderView('nutrition');
          haptic('success');
          toast(`${plural(copies.length, 'Eintrag', 'Einträge')} übernommen`, {
            type: 'success',
            action: { label: 'Rückgängig', run: () => { Nutri.deleteEntries(copies.map((c) => c.id)); renderView('nutrition'); } }
          });
          return;
        } else return;
        handle.setBody(body());
      });
    }
  });
};

/* ---------- Produkt anlegen / prüfen ----------------------------------------------------- */
/**
 * Prüf-Dialog. Gespeichert wird erst beim Bestätigen – abgebrochene Scans hinterlassen nichts.
 * then: 'track' (danach Menge eintragen) | 'pick' (an Netto-Analyse zurückgeben) | 'none'
 * saveToDb=false: nur Werte erfassen (Zutat einer Netto-Analyse), nichts dauerhaft speichern.
 */
export function openFoodEditor({ food = null, prefill = {}, source = '', then = 'none', date = nutriDate(), onPick = null, saveToDb = true, editTitle = '', submitLabel = '', resume = null }) {
  const base = food || {};
  const p100 = base.per100 || prefill.per100 || {};
  let unsaved = Boolean(resume);
  const st = resume || {
    name: base.name || prefill.name || '',
    brand: base.brand || prefill.brand || '',
    barcode: base.barcode || prefill.barcode || '',
    per: Object.fromEntries(NUTRI_KEYS.map((k) => [k, Number.isFinite(Number(p100[k])) && p100[k] !== null && p100[k] !== '' ? numToInput(r1(p100[k])) : ''])),
    portions: (base.portions || prefill.portions || []).map((p) => ({ id: p.id || uid('por'), label: p.label, grams: numToInput(p.grams) }))
  };

  const plausibility = () => {
    const v = {};
    for (const k of NUTRI_KEYS) v[k] = nonNeg(k === 'kcal' ? parseKcal(st.per[k]) : st.per[k]) || 0;
    const macroSum = v.carbs + v.protein + v.fat + v.fiber;
    if (macroSum > 100.5) return { kind: 'error', text: `KH, Eiweiß, Fett und Ballaststoffe ergeben zusammen ${fmtNum(r1(macroSum), 1)} g. Mehr als 100 g sind pro 100 g nicht möglich.` };
    const calc = 4 * v.carbs + 4 * v.protein + 9 * v.fat + 2 * v.fiber;
    if (v.kcal > 0 && calc > 0 && Math.abs(calc - v.kcal) > Math.max(25, v.kcal * 0.2)) {
      return { kind: 'warn', text: `Aus den Makros ergeben sich etwa ${fmtNum(Math.round(calc), 0)} kcal. Bitte die Werte prüfen.` };
    }
    return null;
  };

  const body = () => {
    const pl = plausibility();
    return html`
      <form class="form nfood" novalidate>
        ${source === 'off' ? html`
          <div class="notice">${icon('info')}<div class="notice-text"><b>Werte von Open Food Facts</b><span>Bitte mit der Verpackung abgleichen und bei Bedarf korrigieren.</span></div></div>` : ''}
        ${source === 'notfound' ? html`
          <div class="notice notice--warn">${icon('alert')}<div class="notice-text"><b>${prefill.head || 'Produkt nicht gefunden'}</b><span>${prefill.reason || 'Bitte die Werte von der Verpackung eintragen.'}</span></div></div>` : ''}
        <div class="field">
          <label class="field-label" for="nf-name">Name</label>
          <input class="input" id="nf-name" type="text" value="${st.name}" maxlength="80" autocomplete="off" autocapitalize="sentences" data-n-input="name"
                 ${st.name ? '' : raw('data-autofocus')}>
        </div>
        ${saveToDb ? html`
        <div class="nfood-two">
          <div class="field">
            <label class="field-label" for="nf-brand">Marke <small>optional</small></label>
            <input class="input" id="nf-brand" type="text" value="${st.brand}" maxlength="60" autocomplete="off" data-n-input="brand">
          </div>
          <div class="field">
            <label class="field-label" for="nf-code">Barcode <small>optional</small></label>
            <input class="input num" id="nf-code" type="text" inputmode="numeric" value="${st.barcode}" maxlength="20" autocomplete="off" data-n-input="barcode">
          </div>
        </div>` : ''}
        <fieldset class="field">
          <legend class="field-label">Nährwerte pro 100 g</legend>
          <div class="nfood-grid">
            ${NUTRI_KEYS.map((k) => html`
              <label class="nfood-val" data-c="${k}">
                <span class="nfood-name">${NUTRI_META[k].label}</span>
                <span class="input-unit">
                  <input class="input num" type="text" inputmode="decimal" autocomplete="off" value="${st.per[k]}" data-n-input="per" data-k="${k}"
                         data-select-on-focus placeholder="0" ${st.name && k === 'kcal' && !st.per.kcal ? raw('data-autofocus') : ''}>
                  <span>${NUTRI_META[k].unit}</span>
                </span>
              </label>`)}
          </div>
          ${pl ? html`<p class="${cls('nfood-check', pl.kind === 'error' && 'is-error')}">${icon('alert')}<span>${pl.text}</span></p>` : ''}
        </fieldset>
        ${saveToDb ? html`
        <fieldset class="field">
          <legend class="field-label">Portionen <small>optional, z. B. 1 Becher = 200 g</small></legend>
          <div class="nfood-portions">
            ${st.portions.map((p) => html`
              <div class="nfood-portion" data-key="${p.id}">
                <input class="input" type="text" value="${p.label}" placeholder="z. B. Scoop" maxlength="40" aria-label="Bezeichnung der Portion" data-n-input="plabel" data-id="${p.id}">
                <span class="input-unit">
                  <input class="input num" type="text" inputmode="decimal" value="${p.grams}" placeholder="30" aria-label="Gramm je Portion" data-n-input="pgrams" data-id="${p.id}">
                  <span>g</span>
                </span>
                <button type="button" class="icon-btn" data-n="premove" data-id="${p.id}" aria-label="Portion entfernen">${icon('x')}</button>
              </div>`)}
            <button type="button" class="add-set" data-n="padd" ${st.portions.length >= MAX_PORTIONS ? raw('disabled') : ''}>${icon('plus')}Portion hinzufügen</button>
            ${st.portions.length >= MAX_PORTIONS ? html`<p class="field-hint">Mehr als ${MAX_PORTIONS} Portionen je Lebensmittel gehen nicht.</p>` : ''}
          </div>
        </fieldset>` : ''}
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">${
          submitLabel || (then === 'track' ? 'Speichern & eintragen' : then === 'pick' ? 'Als Zutat übernehmen' : 'Speichern')}</button>
      </form>`;
  };

  Sheets.open({
    title: editTitle || (food ? 'Werte bearbeiten' : (source === 'off' ? 'Produkt prüfen' : (saveToDb ? 'Neues Produkt' : 'Zutat eingeben'))),
    subtitle: food ? 'Frühere Einträge behalten ihre Werte' : '',
    className: 'layer--tall',
    body: body(),
    onClose() { if (unsaved && !onPick) toastUnsaved(() => openFoodEditor({ food, prefill, source, then, date, saveToDb, editTitle, submitLabel, resume: st })); },
    onMount(el, handle) {
      const rerender = () => handle.setBody(body());
      el.addEventListener('input', (e) => {
        const t = e.target;
        const k = t.dataset.nInput;
        if (!k) return;
        unsaved = true;
        if (k === 'name') st.name = t.value;
        else if (k === 'brand') st.brand = t.value;
        else if (k === 'barcode') st.barcode = t.value;
        else if (k === 'per') { st.per[t.dataset.k] = t.value; rerender(); }
        else if (k === 'plabel' || k === 'pgrams') {
          const p = st.portions.find((x) => x.id === t.dataset.id);
          if (p) p[k === 'plabel' ? 'label' : 'grams'] = t.value;
        }
      });
      enterMovesOn(el, '[data-n-input="plabel"], [data-n-input="pgrams"]');
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n]');
        if (!b) return;
        e.preventDefault();          // Morphing kann den Knopf umbauen – kein versehentliches Absenden
        if (b.dataset.n === 'padd') {
          if (st.portions.length >= MAX_PORTIONS) return;
          const p = { id: uid('por'), label: '', grams: '' };
          st.portions.push(p);
          rerender();
          const inp = el.querySelector(`[data-n-input="plabel"][data-id="${p.id}"]`);
          if (inp) inp.focus();
        } else if (b.dataset.n === 'premove') {
          st.portions = st.portions.filter((x) => x.id !== b.dataset.id);
          rerender();
        }
      });
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = el.querySelector('.form-error');
        const fail = (msg, focusSel) => {
          errEl.textContent = msg;
          errEl.hidden = false;
          haptic('warn');
          const f = focusSel && el.querySelector(focusSel);
          if (f) f.focus();
        };
        const name = st.name.trim();
        if (!name) return fail('Bitte einen Namen eintragen.', '#nf-name');
        const per100 = {};
        for (const k of NUTRI_KEYS) {
          const raw0 = String(st.per[k] || '').trim();
          const v = raw0 === '' ? 0 : nonNeg(k === 'kcal' ? parseKcal(raw0) : raw0);   // „1.850“ sind 1850 kcal, nicht 1,9
          if (v === null) return fail(`${NUTRI_META[k].label}: bitte eine Zahl eintragen.`, `[data-k="${k}"]`);
          if (v > NUTRI_META[k].max) return fail(`${NUTRI_META[k].label}: höchstens ${NUTRI_META[k].max} ${NUTRI_META[k].unit} pro 100 g.`, `[data-k="${k}"]`);
          per100[k] = r1(v);
        }
        if (String(st.per.kcal || '').trim() === '') return fail('Bitte mindestens die Kalorien eintragen.', '[data-k="kcal"]');
        const pl = plausibility();
        if (pl && pl.kind === 'error') return fail('Bitte die Nährwerte prüfen.', '[data-k="carbs"]');
        const portions = [];
        for (const p of st.portions) {
          const label = String(p.label || '').trim();
          const grams = typedAmount(p.grams, NUTRI_MAX_GRAMS);
          if (!label && !String(p.grams || '').trim()) continue;      // leere Zeile einfach ignorieren
          if (!label || !grams) return fail('Jede Portion braucht eine Bezeichnung und eine Grammzahl.', `[data-id="${p.id}"]`);
          portions.push({ id: p.id, label: label.slice(0, 40), grams: r1(grams) });
        }
        const barcode = String(st.barcode || '').replace(/\D/g, '');
        if (saveToDb && barcode) {
          const dup = Nutri.foodByBarcode(barcode);
          if (dup && (!food || dup.id !== food.id)) return fail(`Dieser Barcode gehört schon zu „${dup.name}“.`, '#nf-code');
        }
        const next = normFood({
          ...(food || {}),
          id: food ? food.id : uid('food'),
          kind: food ? food.kind : 'product',
          name, brand: st.brand, barcode, per100, portions,
          createdAt: food ? food.createdAt : Date.now()
        });
        if (saveToDb) Nutri.saveFood(next);
        unsaved = false;
        handle.close();
        if (then === 'track') openAmountSheet({ food: next, date });
        else if (then === 'pick') { if (onPick) onPick(next); }
        else {
          toast(food ? 'Werte gespeichert · frühere Einträge unverändert' : 'Produkt gespeichert', { type: 'success' });
          if (S.ui.tab === 'nutrition') renderView('nutrition');
        }
      });
    }
  });
}
