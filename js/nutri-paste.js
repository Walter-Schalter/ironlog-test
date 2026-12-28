/* ==========================================================================
   ERNÄHRUNG: NÄHRWERTE AUS TEXT / ZWISCHENABLAGE LESEN
   ========================================================================== */

import { fmtNum, parseKcal, parseNum } from './utils.js';

const ORDER = ['kcal', 'carbs', 'protein', 'fat', 'fiber'];
const MAX = { kcal: 9000, carbs: 1000, protein: 1000, fat: 1000, fiber: 1000 };
const LABELS = {
  kalorien: 'kcal', kcal: 'kcal', kilokalorien: 'kcal', calories: 'kcal', energie: 'kcal', brennwert: 'kcal',
  kohlenhydrate: 'carbs', kohlenhydr: 'carbs', kohlenhydrat: 'carbs', kh: 'carbs', carb: 'carbs', carbs: 'carbs', carbohydrate: 'carbs', carbohydrates: 'carbs',
  eiweiß: 'protein', eiweiss: 'protein', ew: 'protein', protein: 'protein', proteine: 'protein',
  fett: 'fat', fette: 'fat', fat: 'fat',
  ballaststoffe: 'fiber', ballaststoff: 'fiber', fiber: 'fiber', fibre: 'fiber'
};
const labelOf = (word) => (Object.hasOwn(LABELS, word.toLowerCase()) ? LABELS[word.toLowerCase()] : '');
const toNum = (key, s) => (key === 'kcal' ? parseKcal(s) : parseNum(s));

// „Protein-Riegel (60 g)“, „Eiweiß Shake“, „High-Protein Pudding“ sind Namen, „Eiweiß-Gehalt: 20 g“ ist ein Nährwert
const FOOD_WORD = /^(?:-(?!gehalt|anteil|menge)\p{L}|\s(?:riegel|shake|pudding|pulver|joghurt|brot|brötchen|drink|bar|pancakes?|eis|quark|milch|müsli|waffeln?|porridge|chips)(?!\p{L}))/iu;
const FOOD_BEFORE = /(?:^|[^\p{L}])(?:high|low|zero)[-\s]$/iu;

/** Text in Wörter, Zahlen und Trenner zerlegen. Kommas zwischen Ziffern gehören zur Zahl. */
function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(/(\p{L}+)|(\d+(?:[.,]\d+)*)|([\n;|\t,])/gu)) {
    const end = m.index + m[0].length;
    if (m[3]) { out.push({ t: 'sep', at: m.index, end }); continue; }
    if (m[1]) {
      const key = FOOD_WORD.test(text.slice(end)) || FOOD_BEFORE.test(text.slice(0, m.index)) ? '' : labelOf(m[1]);
      out.push({ t: key ? 'label' : 'word', key, s: m[1].toLowerCase(), at: m.index, end, colon: /^[\s*_)]*[:=]/.test(text.slice(end)) });
      continue;
    }
    // Bezugsgrößen und andere Einheiten sind keine Nährwerte: „pro 100 g“, „5230 kJ“, „250 ml“
    const prev = out[out.length - 1];
    if (/^\s*(kj|mg|ml|%)/i.test(text.slice(end)) || (prev && prev.t === 'word' && /^(pro|je|per)$/.test(prev.s) && !/^\s*kcal/i.test(text.slice(end)))) continue;
    out.push({ t: 'num', s: m[2], at: m.index, end });
  }
  return out;
}

/** Reine Zahlenliste → Zahlen-Texte, sonst null. „1250,110,45“ sind drei Werte, „110,5“ ist einer. */
function numberList(text) {
  const t = text.replace(/(\d)\s*(?:kcal|gramm|g)(?!\p{L})/giu, '$1 ').trim();
  if (!/^\d[\d.,;|/\s-]*$/.test(t)) return null;
  const nums = t.split(/[;|/\s-]+/)
    .map((s) => s.replace(/^[.,]+|[.,]+$/g, ''))
    .flatMap((s) => (/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(s) ? [s] : s.split(',')))
    .filter(Boolean);
  return nums.length && nums.length <= ORDER.length ? nums : null;
}

function assign(keys, nums) {
  const vals = {};
  for (let i = 0; i < nums.length; i++) {
    const v = keys[i] ? toNum(keys[i], nums[i]) : null;
    if (v === null || v > MAX[keys[i]]) return null;
    vals[keys[i]] = v;
  }
  return vals;
}

/** Kopfzeile + Werte: „Kalorien, Kohlenhydrate, …“ und danach die Zahlen in derselben Reihenfolge. */
function parseHeader(text, tokens) {
  const first = tokens.findIndex((x) => x.t === 'label');
  if (first < 0) return null;
  const keys = [];
  let end = 0;
  for (const x of tokens.slice(first)) {
    if (x.t === 'num') break;
    if (x.t === 'word' && !/^(g|gramm|in)$/.test(x.s)) return null;
    if (x.t === 'label' && !keys.includes(x.key)) keys.push(x.key);
    if (x.t !== 'sep') end = x.end;
  }
  if (keys.length < 2) return null;
  const nums = numberList(text.slice(end).replace(/^[^\d]+/, ''));
  const vals = nums && nums.length >= 2 ? assign(keys, nums) : null;
  return vals && { vals, name: text.slice(0, tokens[first].at) };
}

/** Zahlenliste ohne Labels in fester Reihenfolge, optional mit Name davor. */
function parseCompact(text, minWithName) {
  const plain = text.replace(/(\d)\s*(?:kcal|gramm|g)(?!\p{L})/giu, '$1 ');
  const head = /^[\s\S]*\p{L}/u.exec(plain);
  const name = head ? head[0] : '';
  const nums = numberList(plain.slice(name.length).replace(/^[\s:;,|.*_()~–-]+/, ''));
  if (!nums || nums.length < (name ? minWithName : 1)) return null;
  const vals = assign(ORDER, nums);
  return vals && { vals, name };
}

/** Labels mit Wert davor oder dahinter, ein- oder mehrzeilig. Der erste Treffer je Nährwert zählt. */
function parseLabels(text, tokens) {
  const vals = {};
  let nameEnd = -1;
  const put = (key, num, at) => {
    const v = toNum(key, num.s);
    if (v === null) return;
    if (nameEnd < 0) nameEnd = at;
    if (!(key in vals)) vals[key] = v;
  };
  const segments = [[]];
  for (const x of tokens) { if (x.t === 'sep') segments.push([]); else if (x.t !== 'word') segments[segments.length - 1].push(x); }
  let pending = null;                                   // Label allein, Wert folgt im nächsten Abschnitt (Zeile, Tabellenzelle)
  for (const seg of segments) {
    if (!seg.length) continue;
    if (pending && seg[0].t === 'num' && !(seg[1] && seg[1].t === 'label' && seg[1].key !== pending.key)) { put(pending.key, seg[0], pending.at); pending = null; continue; }
    pending = null;
    for (let i = 0; i < seg.length; i++) {
      const a = seg[i];
      const b = seg[i + 1];
      if (!b) { if (a.t === 'label') pending = a; break; }
      if (a.t === 'num' && b.t === 'label' && !b.colon) { put(b.key, a, a.at); i++; }
      else if (a.t === 'label' && b.t === 'num') {
        put(a.key, b, a.at); i++;
        if (a.key === 'kcal' && seg[i + 1] && seg[i + 1].s === 'kcal' && !(seg[i + 2] && seg[i + 2].t === 'num')) i++;
      }
    }
  }
  return Object.keys(vals).length ? { vals, name: text.slice(0, nameEnd) } : null;
}

function cleanName(raw) {
  const name = raw.replace(/[*_#|>`\s]+/g, ' ')
    .replace(/^[\s\-–•:,;]*(?:name|gericht)\s*:/i, '')
    .replace(/^[\s\-–•:,;]+|[\s\-–:,;(=~<]+$/g, '')
    .replace(/(?:^|[\s,;:]+)(?:ca|circa|etwa)\.?$/i, '').replace(/[\s–:-]+$/, '');
  return /\p{L}/u.test(name) && !labelOf(name) && !/^(?:nährwerte?(?!\p{L})|(?:pro|je|per)\s+(?:100|portion))/iu.test(name) ? name.slice(0, 80).trim() : '';
}

/* ---------- Rezepte: mehrere Zutaten, dazu oft eine Summe ----------------------
   Vorsichtig: Nur wenn der Text klar Zutaten auflistet, wird gerechnet. Sonst bleibt es bei der einfachen Lesart unten. */
// „total“ nur vorn oder vor dem Doppelpunkt: „Fage Total 0 %“ ist ein Joghurt
const TOTAL = /(?:^|[^\p{L}])(?:gesamt|gesamte[nrs]?|insgesamt|summe|gesamtsumme|tagessumme|tagesgesamt|zusammen|zusammenfassung|ergeben|gesamt(?:nähr)?werte|gesamt(?:kalorien|aufnahme|energie|brennwert))(?!\p{L})|^[^\p{L}]*total(?!\p{L})|[^\p{L}]total[\s*]*:|^\s*=/iu;
const PER = /^[^\p{L}]*(?:nährwerte?\s+)?(?:(?:pro|je|per)(?!\p{L})|portion(?=\s*(?:[\d(:=]|$)))/iu;
// Was eine Portion hat, ist das, was gegessen wird; „pro 100 g“ nicht
const PORTION = /^[^\p{L}\d]*(?:nährwerte?\s+)?\(?(?:(?:pro|je|per)\s+(?:1\s+|eine\s+)?(?:portion|person|stück|serving|riegel|becher|packung|scheibe|teller|glas|flasche|dose)(?!\p{L})|(?:1|eine)\s+portion\s*(?:\([^)]*\)\s*)?[:=])/iu;
const PER100 = /(?:pro|je|per)?\s*100\s*(?:g|ml|gramm)(?!\p{L})/iu;
// Reine Angaben zum Tag, kein Essen: „noch 650 kcal übrig“, „Tagesziel: 2.600 kcal“
const BUDGET = /(?:^|[^\p{L}])noch\s+(?:(?:ca|etwa|rund|ungefähr)\.?\s*)?\d[\d.,]*\s*kcal|\d[\d.,]*\s*kcal\s+(?:(?:noch|sind|bleiben)\s+)?(?:übrig|frei|offen)(?!\p{L})|^[^\p{L}\d]*(?:(?:dein|mein|das)\p{L}*\s+)?(?:(?:tages|kalorien|energie)\p{L}*)?(?:ziel|bedarf|budget|verbrauch|verbleib\p{L}*|remaining)(?!\p{L})/iu;
// Sätze und Angaben neben dem Essen: „Mit Käse eher 950 kcal“, „Tagesziel: 2.600 kcal“
const ASIDE = /bedarf|(?:^|[^\p{L}])(?:tages)?ziel|(?:^|[^\p{L}])rest(?!\p{L})|übrig(?!\s*geblieb)|(?:^|[^\p{L}])(?:verbleib\p{L}*|remaining)(?!\p{L})|spar(?:st|t|en)|verbrauch|verbrenn|variante|version|option|alternativ/iu;
const ASIDE_START = /^(?![^\p{L}]*(?:extra|dazu)(?!\p{L})[^:]*:\s*\d)[^\p{L}]*(?:mit|ohne|statt|das|dies\p{L}*|damit|die|der|tipp|hinweis|wenn|du|hier|bei|für|als|so|also|ergibt|macht|dazu|extra|optional)(?!\p{L})/iu;
// „Das ergibt 855 kcal“, „Damit sind es insgesamt …“ ist die Summe, kein Beiwerk
const RESULT = /^[^\p{L}]*(?:das|dies\p{L}*|damit|so|also|ergibt|macht)(?!\p{L})(?!.*(?:heute|tag|mehr|weniger|pro|je)(?!\p{L})).*?(?:ergibt|ergeben|macht|insgesamt|gesamt|zusammen)(?!\p{L})/iu;
// Füllwörter in einer Überschrift wie „Gesamt für die ganze Mahlzeit“
const FILLER = /^(?:für|die|das|den|der|dein\p{L}*|ganze[nrs]?|alle[ns]?|mahlzeit|gericht|rezept|essen|teller|tag|gesamte[nrs]?|zusammenfassung|tagesgesamt)$/iu;
const NO_NAME = /^(?:g|gramm|kg|ml|l|el|tl|stk|x|in|ca|circa|etwa|ungefähr|davon|aus|und|kj|gesamt|insgesamt|summe|gesamtsumme|tagessumme|total|zusammen|gesamt(?:nähr)?werte|gesamtkalorien|nährwert\p{L}*|werte)$/iu;
const SHORT = { P: 'Protein', E: 'Protein', F: 'Fett', K: 'Kohlenhydrate', C: 'Kohlenhydrate' };

/** „P 30 F 20 KH 50“ oder „30 P 20 F“: einzelne Großbuchstaben an Zahlen, wenn mindestens zwei verschiedene vorkommen. */
function expandShort(text) {
  const used = new Set();
  const out = text.replace(/(^|[^\p{L}])([PEFKC])(?!\p{L})/gu, (all, before, c, at) => {
    const pos = at + before.length;
    if (/vitamin\s*$/i.test(text.slice(0, pos))) return all;
    if (!/^\s*[:=]?\s*(?:[~≈]|ca\.?\s)?\s*\d/.test(text.slice(pos + 1)) && !/\d\s*g?\s*$/.test(text.slice(Math.max(0, pos - 8), pos))) return all;
    used.add(c);
    return before + SHORT[c];
  });
  // Ein einzelnes „F 20“ zählt nur neben „KH“ oder „EW“
  return used.size > 1 || (used.has('F') && /(?:^|[^\p{L}])(?:KH|EW)(?!\p{L})/u.test(text)) ? out : text;
}

function sum(list) {
  const vals = {};
  for (const v of list) for (const k of Object.keys(v)) vals[k] = Math.round(((vals[k] || 0) + v[k]) * 100) / 100;
  return ORDER.every((k) => !(vals[k] > MAX[k])) ? vals : null;
}
/** Nennt die Summe nur Kalorien, kommen die Makros aus den Zutaten, wenn jede sie angibt. */
function fill(total, parts) {
  const all = parts.length > 1 ? sum(parts) : null;
  const vals = { ...total };
  if (all) for (const k of ORDER) if (!(k in vals) && parts.every((p) => k in p)) vals[k] = all[k];
  return vals;
}

/** Tabelle mit Kopfzeile und einer Zeile je Zutat: Es gilt die Summenzeile, sonst alle Zeilen zusammen. */
function parseTable(lines) {
  const cells = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/[|\t;]/).map((c) => c.trim());
  const keyOf = (c) => SHORT_KEY[c] || (tokenize(c).find((x) => x.t === 'label') || {}).key || '';
  const at = lines.findIndex((l) => /[|\t;]/.test(l) && !/\d/.test(l) && new Set(cells(l).map(keyOf).filter(Boolean)).size > 1);
  if (at < 0) return null;
  const keys = cells(lines[at]).map(keyOf);
  if (keys[0]) return null;                                                   // erste Spalte ist kein Name: eine einfache Kopfzeile
  const rows = [];
  for (const l of lines.slice(at + 1)) {
    const c = cells(l);
    if (!/\d/.test(l) || !/\p{L}/u.test(c[0]) || PER.test(c[0]) || ASIDE.test(c[0])) continue;
    const vals = {};
    keys.forEach((k, i) => { const m = k && !(k in vals) && /\d+(?:[.,]\d+)*/.exec(midRange(`${LABEL_FOR[k] || ''}: ${c[i] || ''}`)); if (m) vals[k] = toNum(k, m[0]); });
    if (Object.keys(vals).length) rows.push({ vals, name: c[0], total: TOTAL.test(c[0]) });
  }
  const total = rows.find((r) => r.total);
  const parts = rows.filter((r) => !r.total).map((r) => r.vals);
  if (!rows.length) return null;
  const vals = total ? fill(total.vals, parts) : sum(parts);
  return vals && { vals, at, name: rows.length === 1 && !total ? rows[0].name : '', how: total ? 'total' : rows.length > 1 ? 'sum' : '', parts: rows.filter((r) => !r.total) };
}
const LABEL_FOR = { kcal: 'kcal', carbs: 'KH', protein: 'EW', fat: 'Fett', fiber: 'Ballaststoffe' };
const SHORT_KEY = { P: 'protein', E: 'protein', F: 'fat', K: 'carbs', C: 'carbs' };

/** Wörter, die etwas benennen (keine Einheit, kein „Kalorien“). */
const named = (s) => (s.match(/\p{L}+/gu) || []).filter((w) => !NO_NAME.test(w) && !labelOf(w));
// Überschriften, die keine Zutat sind: „Eine Portion enthält“, „Ganze Packung“
const SECTION_NO = /(?:^|[^\p{L}])(?:pro|je|per|\p{L}*portion\p{L}*|\p{L}*packung|enth[aä]lt\p{L}*|nährwert\p{L}*|\p{L}*schätzung|makros)(?!\p{L})/iu;

/** „Nudeln mit Tomatensoße und Käse 650 kcal“: langer Name, dahinter nur noch Werte, kein Satz. */
const isListing = (l, name) => !/(?:^|[^\p{L}])(?:hat|haben|hatte|ist|sind|war|enth[aä]lt\p{L}*|liefert|komm\p{L}*|bringt|braucht|brauchst|wär\p{L}*|sollte\p{L}*|hättest|landest|verbrenn\p{L}*|du|dein\p{L}*|dir)(?!\p{L})/iu.test(name)
  && tokenize(l.slice(l.indexOf(name) + name.length)).every((x) => x.t !== 'word' || /^(?:g|gramm|ca|circa|etwa|und)$/.test(x.s));

/** Eine Zeile einordnen: Zutat, Summe, Angabe ohne Namen („Kalorien: 650“) oder nichts davon. */
function readLine(l) {
  if (PER.test(l) || PORTION.test(l) || /^[^\p{L}\d]*(?:ca\.?\s*)?\d[\d.,]*\s*kcal\s*(?:pro|je|per|\/)\s*100(?!\d)/iu.test(l)) return { kind: 'per' };
  if (ASIDE.test(l)) return { kind: 'aside' };
  if (ASIDE_START.test(l) && !RESULT.test(l)) {
    // „Das Gericht hat etwa 480 kcal“ zählt nur, wenn es zur Summe der Zutaten passt
    const said = /^[^\p{L}]*(?:das|dies\p{L}*|damit|die|der|so|also|du|hier)(?!\p{L})/iu.test(l) && parseLabels(l, tokenize(l));
    return { kind: 'aside', said: said ? said.vals : null };
  }
  if (!/\d/.test(l.replace(/\([^)]*\)/g, '')) && !/\([^)]*\d\s*kcal/i.test(l)) return { kind: TOTAL.test(l) && named(l.replace(/\([^)]*\)/g, '')).filter((w) => !FILLER.test(w)).length < 2 ? 'head' : 'text' };
  const read = (t) => parseLabels(t, tokenize(t));
  // Vor dem Doppelpunkt steht der Name: „1 Scoop Protein: 116 kcal, 22 g Eiweiß“
  const colon = l.search(/:(?=[\s*]|$)/);
  const right = colon > 0 && (named(l.slice(0, colon)).length || TOTAL.test(l.slice(0, colon))) && !(tokenize(l.slice(0, colon)).some((x) => x.t === 'label') && TOTAL.test(l.slice(0, colon))) ? read(l.slice(colon + 1)) : null;
  const hit = right && right.vals.kcal !== undefined ? { vals: right.vals, name: l.slice(0, colon), clear: true } : read(l);
  if (!hit) return { kind: 'text' };
  if (hit.vals.kcal === undefined) return { kind: 'macros', vals: hit.vals };
  if (TOTAL.test(hit.name) || RESULT.test(l) || /^\s*=/.test(l) || (TOTAL.test(l) && !named(l).length)) return { kind: 'total', vals: hit.vals };
  const words = named(hit.name);
  if (!words.length) return { kind: 'bare', vals: hit.vals };
  const clear = hit.clear || /[:(|–—=-][\s*]*(?:(?:ca|circa|etwa)\b\.?|[~≈])?\s*$/i.test(hit.name) || /\d\s*(?:g|gramm|ml|el|tl|stück|scheiben?)(?!\p{L})/iu.test(hit.name) || /^\s*[-•*+]\s/.test(l);
  return clear ? (words.length <= 8 ? { kind: 'item', vals: hit.vals, name: hit.name } : { kind: 'text', said: hit.vals })
    : words.length <= 3 || (words.length <= 8 && isListing(l, hit.name)) ? { kind: 'item', vals: hit.vals, name: hit.name } : { kind: 'text', said: hit.vals };
}

/** Einrückung einer Zeile: ohne Zeichen, dann „1.“, dann „-“; Leerzeichen davor zählen dazu. */
const depth = (l) => /^\s*/.exec(l)[0].length * 3 + (/^\s*[-–•*+]\s/.test(l) ? 2 : /^\s*\d+[.)]\s/.test(l) ? 1 : 0);
const near = (all, parts, low = 0.9) => parts.length > 1 && all > 0 && sum(parts) && sum(parts).kcal >= all * low && sum(parts).kcal <= all * 1.1;

/** Steht alles gleich weit links, spricht nur mehr als die passende Zahl dafür, dass oben das ganze Gericht steht:
    ein „ca.“ nur oben (allein noch nicht sicher), mehrere Makros nur oben, oder der Name nennt die Teile („Hähnchen mit Reis“, „Reis“, „Hähnchen“).
    „Burger 600, Pommes 400, Cola 200“ sind dagegen drei Sachen. */
function isHeader([first, ...rest], lines, sure = false) {
  const about = (x) => /(?:^|[^\p{L}])(?:ca|circa|etwa|rund|ungefähr)(?!\p{L})|[~≈]/iu.test(lines[x.at]);
  const macros = (v) => Object.keys(v).length;
  const words = (t) => named(t.replace(/\([^)]*\)/g, ' ')).filter((w) => w.length > 3).map((w) => w.toLowerCase());
  const name = words(first.name);
  return /(?:^|[^\p{L}])menü(?!\p{L})/iu.test(first.name) || (!sure && about(first) && !rest.some(about)) || (macros(first.vals) > 2 && !rest.some((x) => macros(x.vals) > 1))
    || rest.filter((x) => words(x.name).some((w) => name.includes(w))).length > 1;
}

/** „Overnight Oats: 480 kcal“ und darunter eingerückt oder abgesetzt die Zutaten: nur einmal zählen, die obere Zeile gilt. */
function dropBreakdown(items, lines) {
  const level = items.map((x) => depth(lines[x.at]));
  if (items.length > 1 && items[0].at === 0 && depth(lines[0]) % 3 === level[1] % 3) level[0] = level[1];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const x = items[i];
    let end = i + 1;
    while (end < items.length && level[end] > level[i]) end++;
    let under = items.slice(i + 1, end);
    let low = 0.8;
    if (!i && !under.length && items.length > 2 && isHeader(items, lines)) { under = items.slice(1); low = 0.9; }
    if (near(x.vals.kcal, under.map((y) => y.vals), low)) { out.push({ ...x, vals: fill(x.vals, under.map((y) => y.vals)), whole: true, own: isHeader([x, ...under], lines, true) ? null : x.vals, under }); i += under.length; } else out.push(x);
  }
  return out;
}

/** Zutatenliste: Es gilt „Gesamt …“, dann ein Block „Kalorien: …“, sonst die Summe der Zutaten. */
function parseRecipe(lines) {
  const table = parseTable(lines);
  if (table) return table;
  const info = lines.map(readLine);
  const names = info.map((x, i) => x.kind === 'text' && !SECTION_NO.test(lines[i]) && named(lines[i]).length > 0 && named(lines[i]).length <= 8);
  info.forEach((x, i) => {
    // „Döner: 850 kcal“ und darunter „35 g Eiweiß, 80 g KH“ gehören zusammen, ebenso „Reis (200 g)“ und darunter „Kalorien: 260 kcal …“
    if (x.kind !== 'item' && !names[i]) return;
    const under = [];
    for (let j = i + 1; info[j] && (!lines[j].trim() || info[j].kind === 'macros' || (names[i] && info[j].kind === 'bare')); j++) if (lines[j].trim()) under.push(info[j]);
    if (names[i] && !under.some((u) => u.kind === 'bare')) return;
    x.vals = Object.assign({}, ...under.map((u) => u.vals).reverse(), x.vals);
    if (names[i]) { x.kind = 'item'; x.section = true; x.name = lines[i]; under.forEach((u) => { u.kind = 'used'; }); }
  });
  const items = dropBreakdown(info.map((x, at) => ({ ...x, at })).filter((x) => x.kind === 'item'), lines);
  const parts = items.map((x) => x.vals);
  /** Werte ab dieser Zeile, bis etwas anderes beginnt. */
  const block = (from) => {
    let end = from + 1;
    while (end < lines.length && !['item', 'per', 'aside', 'total', 'head'].includes(info[end].kind)) end++;
    const t = lines.slice(from, end).join('\n');
    const hit = parseLabels(t, tokenize(t));
    return hit && hit.vals.kcal !== undefined ? hit.vals : null;
  };
  const portion = info.findIndex((x, i) => x.kind === 'per' && PORTION.test(lines[i]) && block(i));
  // „Pro 100 g“ und „Pro Portion“ nebeneinander: gegessen wird die Portion
  if (!items.length) {
    const small = info.findIndex((x, i) => x.kind === 'per' && PER100.test(lines[i]));
    const all = info.findIndex((x, i) => x.kind === 'total' || (x.kind === 'head' && block(i)));
    // „2x Döner / je 850 kcal / Gesamt 1.700 kcal“: Stückwert und Summe nicht mischen
    const each = info.findIndex((x, i) => x.kind === 'per' && block(i));
    if (portion < 0 && small < 0 && each >= 0 && all >= 0 && block(all)) return { vals: block(all), at: Math.min(all, each), how: 'total', parts: [] };
    if (portion >= 0 && small < 0 && all >= 0) {                                            // beides da: Es gilt, was zuerst steht, das andere zur Wahl
      const [one, dish] = [block(portion), block(all) || info[all].vals];
      return portion < all ? { vals: one, at: portion, how: 'portion', parts: [], dish } : { vals: dish, at: all, how: 'total', parts: [], one, name: info[all].kind === 'head' ? lines[all] : '' };
    }
    if (portion < 0 && small >= 0 && all >= 0) return { vals: block(all), at: Math.min(all, small), how: 'total', parts: [] };
    return portion >= 0 && small >= 0 ? { vals: block(portion), at: Math.min(portion, small), how: 'portion', parts: [] } : null;
  }
  const start = (at) => Math.min(at, items[0].at);
  const total = info.findIndex((x) => x.kind === 'total');
  const head = info.findIndex((x, i) => x.kind === 'head' && block(i));       // „Gesamt:“ als Überschrift, Werte darunter
  if (portion >= 0 && (portion < items[0].at || (total < 0 && head < 0))) return { vals: block(portion), at: start(portion), how: 'portion', parts: items };
  // „Chicken Bowl“ mit eigenen Werten, darunter höchstens noch die Aufschlüsselung: Es gelten die Werte des Gerichts
  if (items[0].section && !items.some((x, i) => i && x.section)) {
    const all = head >= 0 ? block(head).kcal : total >= 0 ? info[total].vals.kcal : items[0].vals.kcal;
    if (items.length === 1 || Math.abs(all - items[0].vals.kcal) <= Math.max(2, all * 0.05)) return null;
  }
  if (head >= 0) return { vals: fill(block(head), parts), at: start(head), how: 'total', parts: items };
  if (total >= 0) return { vals: fill({ ...block(total), ...info[total].vals }, parts), at: start(total), how: 'total', parts: items };
  const said = info.findIndex((x) => x.said && near(x.said.kcal, parts));       // ein ganzer Satz nennt die Summe
  if (said >= 0) return { vals: fill({ ...block(said), ...info[said].said }, parts), at: start(said), how: 'whole', parts: items };
  if (items.length === 1 && items[0].whole) {
    const under = info.findIndex((x, i) => i > items[0].at && x.kind === 'macros');
    return { vals: { ...(under >= 0 ? info[under].vals : {}), ...items[0].vals }, at: items[0].at, how: 'whole', parts: items[0].under, alt: items[0].own, name: items[0].name.replace(/\s+(?:hat|haben|hatte|enthält|enthalten|liefert|ist|sind)[\s*:]*(?:(?:ca|circa|etwa|ungefähr|rund)\.?|[~≈])?[\s*]*$/i, '') };
  }
  if (items.length < 2) return null;
  const bare = info.findIndex((x, i) => x.kind === 'bare' && !info.slice(0, i).some((y) => y.kind === 'per'));
  if (bare >= 0) {
    let from = bare;
    while (from > 0 && info[from - 1].kind === 'macros') from--;
    const vals = block(from);
    if (vals) return { vals: fill(vals, parts), at: start(from), how: 'total', parts: items };
  }
  // „1 Wrap: 560 kcal“, „2 Wraps: 1.120 kcal“: dasselbe Essen, die größere Anzahl gilt
  const n = items.map((x) => /^[^\p{L}\d]*(\d+)\s*(?:x\s*)?(\p{L}{3,})/iu.exec(lines[x.at]));
  const last = n.length - 1;
  if (n.every((m, i) => m && +m[1] > 0 && (!i || +m[1] > +n[i - 1][1]) && m[2].toLowerCase().startsWith(n[0][2].toLowerCase().slice(0, -1)) && Math.abs(parts[i].kcal / m[1] - parts[0].kcal / n[0][1]) <= 2)) return { vals: parts[last], at: items[0].at, how: 'total', parts: items.slice(0, last) };
  const vals = sum(parts);
  // Die erste Zeile könnte auch die Summe der anderen sein: im Prüfdialog zur Wahl stellen
  const maybe = !depth(lines[items[0].at]) && near(parts[0].kcal, parts.slice(1), 0.97) ? { alt: parts[0], altName: items[0].name } : {};
  return vals && { vals, at: items[0].at, how: 'sum', parts: items, ...maybe };
}

/** Nährwert direkt vor einer Zahl: „Kalorien (kcal): ca. “ → kcal. */
const labelBefore = (t) => { const m = /(\p{L}+)$/u.exec(t.replace(/[\s:=*~≈|]*(?:(?:ca|circa|etwa)\.?)?[\s:=*~≈|]*$/iu, '').replace(/\s*\((?:g|kcal)\)[\s:=*]*$/iu, '')); return m ? labelOf(m[1]) : ''; };
/** „1.250–1.450 kcal“, „30 bis 40 g Eiweiß“: Es zählt die Mitte. */
function midRange(text) {
  const mid = (key, a, b) => {
    const [x, y] = [toNum(key, a), toNum(key, b)];
    if (x === null || y === null || !(y > x) || y > x * 2) return null;
    return key === 'kcal' ? String(Math.round((x + y) / 2)) : String(Math.round((x + y) * 5) / 10).replace('.', ',');
  };
  return text.replace(/zwischen\s+(\d[\d.,]*)\s*(?:kcal|g)?\s+und\s+(?=\d)/giu, '$1 bis ')
    .replace(/(^|[^\d.,–-])(\d[\d.,]*)\s*(?:kcal|g)?\s*(?:[–-]|bis)\s*(\d+(?:[.,]\d+)*)(?![\d]|[.,]\d|\s*[–-]\s*\d)(?=\s*(kcal|g)?)/giu, (all, pre, a, b, unit, at, whole) => {
    const next = whole[at + all.length + (/^\s*(?:kcal|g)/i.exec(whole.slice(at + all.length)) || [''])[0].length] || '';
    const has = unit && !/\p{L}/u.test(next);
    const front = labelBefore(whole.slice(0, at + pre.length));
    if (!has && !front) return all;                                             // „07:30-08:00“, „1-2 Scheiben“
    const kcal = has ? unit.toLowerCase() === 'kcal' : front === 'kcal';
    const after = /^\s*g\s+(\p{L}+)/iu.exec(whole.slice(at + all.length));
    if (!kcal && !front && !(after && labelOf(after[1]))) return all;    // „Reis (150–200 g)“ ist eine Menge
    const m = mid(kcal ? 'kcal' : 'fat', a, b);
    return m === null ? all : pre + m;
  });
}

/** Was wurde gezählt, was nicht? Steht im Prüfdialog, damit ein falsch gelesener Text auffällt. */
function explain({ vals, how = '', parts = [], alt = null, altName = '', dish = null, one = null }, text) {
  const n = (v) => String(Math.round(v)).replace(/\B(?=(?:\d{3})+$)/g, '.');
  const short = (t) => cleanName(t.replace(/\([^)]*\)/g, ' ')).replace(/^\d+[.)]\s*/, '').replace(/^(.{20,32})\s.{4,}$/u, '$1 …').replace(/^(.{34}).+$/u, '$1 …') || 'ohne Namen';
  const list = parts.map((p) => `${short(p.name || '')}\u00a0${n(p.vals.kcal || 0)}`);
  const all = list.length > 6 ? `${list.slice(0, 6).join(', ')} und ${list.length - 6} weitere` : list.join(', ');
  const known = [vals.kcal, ...parts.flatMap((p) => [p.vals.kcal, ...(p.under || []).map((u) => u.vals.kcal)])].map((v) => Math.round(v || 0));
  const more = [];                                                            // ganze Zeilen, die nicht gezählt sind und Essen sein könnten
  const left = text.split('\n').filter((l) => !PER100.test(l)).flatMap((l) => {
    let from = 0;
    const m = [...l.matchAll(/(\d+(?:[.,]\d+)*)\s*kcal/gi)].map((x) => { const name = from ? l.slice(from, x.index).replace(/^[^(]*\)/, '').replace(/^[\s,;+(*]*(?:(?:dazu|oder|und|inkl\.?|mit|nochmal)(?!\p{L})[\s,;+(]*)*/iu, '') : l.slice(0, x.index).replace(/^[^(]*\((?=\s*inkl)/iu, ''); from = x.index + x[0].length; return { v: parseKcal(x[1]), name }; }).filter((x) => x.v !== null && !known.includes(Math.round(x.v)));
    const hit = m.length && !known.includes(Math.round(parseKcal((/(\d+(?:[.,]\d+)*)\s*kcal/i.exec(l) || [])[1] || '') || 0)) && !PER.test(l) && !ASIDE.test(l) && (!ASIDE_START.test(l) || /^[^\p{L}]*(?:extra|dazu)(?!\p{L})/iu.test(l)) && !TOTAL.test(l) ? parseLabels(l, tokenize(l)) : null;
    if (hit && hit.vals.kcal) more.push(hit.vals);
    return m.map((x) => `${short(x.name)}\u00a0${n(x.v)}`);
  });
  const notes = [];
  if (how === 'sum') notes.push(`Zusammengezählt: ${all}.`);
  if (how === 'whole' && list.length) notes.push(`Als Teile davon gelesen: ${all}.`);
  if (how === 'portion') notes.push('Genommen sind die Werte für eine Portion.');
  else if (how === '' && PER100.test(text) && !/portion|gesamt/i.test(text) && /(?:pro|je|per)\s*100\s*(?:g|ml)/i.test(text)) notes.push('Achtung: Das sind Werte für 100 g.');
  if (left.length && how !== 'portion') notes.push(`Nicht mitgezählt: ${left.slice(0, 4).join(', ')}${left.length > 4 ? ' …' : ''}.`);
  const together = how === 'whole' && alt ? sum([alt, ...parts.map((p) => p.vals)]) : null;
  const plus = more.length && how !== 'portion' && vals.kcal ? sum([vals, ...more]) : null;
  const whole = (v) => ({ vals: v, label: `Alles zusammenzählen: ${n(v.kcal)} kcal`, note: 'Alle Zeilen sind zusammengezählt.' });
  const other = one && one.kcal < vals.kcal ? { vals: one, label: `Nur eine Portion: ${n(one.kcal)} kcal`, note: 'Genommen sind die Werte für eine Portion.' }
    : dish && dish.kcal > vals.kcal ? { vals: dish, label: `Das ganze Gericht: ${n(dish.kcal)} kcal`, note: 'Genommen sind die Werte für das ganze Gericht.' } : together ? whole(together) : how === 'sum' && alt ? { vals: alt, label: `Nur „${short(altName)}“: ${n(alt.kcal)} kcal`, note: `Nur „${short(altName)}“ zählt.` } : plus ? whole(plus) : null;
  return { note: notes.join('\n'), ...(other ? { alt: other } : {}) };
}

const PURE_NUM = /^[^\p{L}\d]*\d[\d.,]*\s*(?:g|gramm)?\s*$/iu;
const isPureLabel = (l) => { const w = l.match(/\p{L}+/gu) || []; return !/\d/.test(l) && w.length === 1 && Boolean(labelOf(w[0])); };
const MACRO_KEY = { ...SHORT, KH: 'KH', EW: 'EW', FETT: 'Fett', EIWEISS: 'Eiweiß', EIWEIß: 'Eiweiß', KOHLENHYDRATE: 'Kohlenhydrate', PROTEIN: 'Protein', CARBS: 'Carbs', FAT: 'Fat' };
/** „50/38/18“ und „KH/EW/F“ zusammenführen: „KH: 50, EW: 38, Fett: 18“. Passt etwas nicht, bleibt der Text. */
function zip(all, before, nums, keys) {
  const n = nums.split('/').map((x) => x.trim());
  const k = keys.split('/').map((x) => MACRO_KEY[x.trim().toUpperCase()]);
  return n.length === k.length && k.every(Boolean) ? before + n.map((x, i) => `${k[i]}: ${x} g`).join(', ') : all;
}
const NUMS = '\\d+(?:[.,]\\d+)?(?:\\s*\\/\\s*\\d+(?:[.,]\\d+)?){1,3}';
const KEYS = '\\p{L}+(?:\\s*\\/\\s*\\p{L}+){1,3}';
const NUMS_KEYS = new RegExp(`(^|[^\\d/.,])(${NUMS})\\s*g?\\s*\\(\\s*(${KEYS})\\s*\\)`, 'gu');
const KEYS_NUMS = new RegExp(`(^|[^\\p{L}/])(${KEYS})\\s*[:=]\\s*(${NUMS})(?![\\d/]|[.,]\\d)`, 'gu');
/** Andere Schreibweisen derselben Zahl: „1'250 kcal“, „1,250 kcal“, „540 cal“, „25gE“, „Protein: 38 g (152 kcal)“. */
function unify(input) {
  let t = input.replace(/(\d)['’](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d\s*)k?cals?(?!\p{L})/giu, '$1kcal')
    .replace(/(^|[^\d.,])(\d{1,2}),(\d{3})(?=\s*(?:kcal|kalorien|calories)(?!\p{L}))/giu, '$1$2$3')
    .replace(/((?:calories|kalorien|kcal)[\s:=*~≈]*)(\d),(\d{3})(?![\d.,])/giu, '$1$2$3')
    .replace(/(\d\s*g)(?=(?:KH|EW|[EPFKC])(?!\p{L}))/gu, '$1 ')
    .replace(/[ \t]*\((?:davon|of which)(?!\p{L})(?![^)]*(?:kcal|eiwei|protein))[^()\n]*\)/giu, '')
    .replace(/,?[ \t]*(?:davon|of which)\s+(?:zucker|sugars?|ges(?:ättigte?)?\.?(?:\s+fettsäuren)?)\s*:?\s*\d[\d.,]*\s*g(?!\p{L})/giu, '')
    .replace(NUMS_KEYS, zip).replace(KEYS_NUMS, (all, before, keys, nums) => zip(all, before, nums, keys));
  // Kalorien eines einzelnen Nährwerts („Protein: 38 g (152 kcal)“) sind nicht die des Essens, wenn die auch dastehen
  const lines = t.split('\n');
  const part = /^([^\p{L}\d]*(\p{L}+)[\s:=*~≈]*\d[\d.,]*\s*g[\s*]*)[(=]\s*[~≈]?\s*(?:ca\.?\s*)?\d[\d.,]*\s*kcal\s*\)?[\s*]*$/iu;
  const isPart = (l) => { const m = part.exec(l); return m && !['', 'kcal'].includes(labelOf(m[2])); };
  if (lines.some(isPart) && lines.some((l) => !isPart(l) && /\d\s*kcal|(?:kcal|kalorien|calories)\P{L}*\d/iu.test(l))) t = lines.map((l) => (isPart(l) ? part.exec(l)[1] : l)).join('\n');
  return t;
}
/** Zahl und Name abwechselnd in eigenen Zeilen („540“, „kcal“, „48 g“, „Kohlenhydrate“): paarweise zusammenziehen. */
function joinPairs(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const at = lines.findIndex((l, i) => PURE_NUM.test(l) && isPureLabel(lines[i + 1] || ''));
  if (at < 0 || (at > 0 && isPureLabel(lines[at - 1]))) return text;             // „Kalorien“, „540“, „Fett“, „21“: Der Name steht davor
  let end = at;
  while (PURE_NUM.test(lines[end] || '') && isPureLabel(lines[end + 1] || '')) end += 2;
  if (end - at < 4 || PURE_NUM.test(lines[end] || '')) return text;
  const pairs = [];
  for (let i = at; i < end; i += 2) pairs.push(`${lines[i + 1].trim()}: ${lines[i].trim()}`);
  return [...lines.slice(0, at), ...pairs, ...lines.slice(end)].join('\n');
}
/** „Haferbrei 350 kcal + Salat 410 kcal + Nüsse 200 kcal“ in einer Zeile: je Lebensmittel eine Zeile, wenn jedes Stück Name und kcal hat. */
function splitItems(text) {
  if (text.includes('\n') || (text.match(/\d\s*kcal/gi) || []).length < 2) return text;
  const cut = (whole) => {
    const body = whole.replace(/(kcal\)?)\s+(?:und|plus)\s+/gi, '$1; ');
    const parts = [];
    for (const p of body.split(/\s*[+;]\s*|,\s+(?![^(]*\))/)) {
      if (/\d\s*kcal/i.test(p) || !parts.length) parts.push(p);
      else if (tokenize(p).every((x) => x.t !== 'word' || /^(?:g|gramm|ca)$/.test(x.s))) parts[parts.length - 1] += `, ${p}`;
      else return null;
    }
    return parts.length > 1 && parts.every((p) => (p.match(/\d\s*kcal/gi) || []).length === 1 && readLine(p).kind === 'item' && readLine(p).vals.kcal > 0) ? parts : null;
  };
  const eq = text.lastIndexOf('=');                                          // „… = 960 kcal“ am Ende ist die Summe
  const parts = eq > 0 ? cut(text.slice(0, eq)) : null;
  if (parts) return [...parts, `Gesamt: ${text.slice(eq + 1)}`].join('\n');
  return (cut(text) || [text]).join('\n');
}

const KCAL_FIRST = /^[^\p{L}\d]*((?:(?:ca|circa|etwa)\.?\s*|[~≈]\s*)?\d[\d.]*\s*kcal)[\s:–-]+(\p{L}[^\d\n]*)$/iu;
const SMALL = /^[^\p{L}\d]*(?:(?:pro|je|per)\s+)?100\s*(?:g|ml|gramm)\s*[:=]\s*(?=\D*\d[^\n]*kcal|\d[^\n]*kcal)/iu;
const LARGE = /^[^\p{L}\d]*(?:(?:pro|je|per|für|die|meine?|deine?|eine?|ganze|gesamte|1)\s+)*(?:portion|packung|teller|(?!100\s*(?:g|ml))\d+\s*(?:g|ml|gramm)(?!\p{L}))\s*(?:\([^)]*\)\s*)?[:=]\s*(?=[^\n]*\d\s*kcal)/iu;
/** Zwei übliche Schreibweisen vereinheitlichen: „650 kcal Döner“ und „100 g: 175 kcal“ neben „Portion (400 g): 700 kcal“. */
function tidyLines(text) {
  const lines = text.split('\n');
  const full = lines.filter((l) => l.trim());
  if (full.length > 1 && full.every((l) => { const m = KCAL_FIRST.exec(l); return m && named(m[2]).length + (TOTAL.test(m[2]) ? 1 : 0) > 0 && !tokenize(m[2]).some((x) => x.t === 'label'); })) return lines.map((l) => l.replace(KCAL_FIRST, '$2: $1')).join('\n');
  const at = lines.flatMap((l, i) => (/\d\s*kcal/i.test(l) ? [i] : []));
  const small = at.filter((i) => SMALL.test(lines[i]));
  const large = at.filter((i) => LARGE.test(lines[i]));
  if (at.length !== 2 || small.length !== 1 || large.length !== 1) return text;
  lines[small[0]] = lines[small[0]].replace(SMALL, 'Pro 100 g: ');
  lines[large[0]] = lines[large[0]].replace(LARGE, 'Pro Portion: ');
  return lines.join('\n');
}

/** Etikett mit zwei Spalten „pro 100 g“ und „pro Portion“: nur die Spalte der Portion behalten. */
function pickPortion(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => /100\s*(?:g|ml)(?!\p{L})/iu.test(l) && /portion|serving|stück|riegel/i.test(l) && !/\d\s*(?:kcal|kj)/i.test(l));
  if (at < 0) return null;
  const h = lines[at];
  const col = h.search(/100\s*(?:g|ml)(?!\p{L})/iu) < h.search(/portion|serving|stück|riegel/i) ? 1 : 0;
  const keep = [];
  for (const l of lines.slice(at + 1)) {
    const key = (tokenize(l).find((x) => x.t === 'label') || {}).key;
    if (!key || /davon|gesättigt|zucker/i.test(l)) continue;
    const nums = l.replace(/\d[\d.,]*\s*(?:kj|%)/gi, ' ').match(/\d+(?:[.,]\d+)*/g) || [];
    if (nums.length > 1) keep.push(`${LABEL_FOR[key]}: ${nums[Math.min(col, nums.length - 1)]}`);
  }
  if (!keep.length || !keep.some((k) => /^kcal/.test(k))) return null;
  const hit = parseLabels(keep.join('\n'), tokenize(keep.join('\n')));
  return hit && { name: cleanName(lines.slice(0, at).find((l) => cleanName(l)) || ''), vals: hit.vals, how: 'portion', parts: [] };
}

/**
 * Liest einen Eintrag aus Text. Rückgabe: { name, vals: { kcal?, carbs?, protein?, fat?, fiber? } } oder null.
 * Nicht genannte Nährwerte fehlen in vals (gelten als 0).
 */
export function parseNutriText(input) {
  const hit = readNutriText(input);
  return hit && { name: hit.name, vals: hit.vals };
}

const MACRO_WORD = '(?=\\s*(?:kh|ew|fett|eiwei(?:ß|ss)|protein|kohlenhydrate|carbs|ballaststoffe)(?![\\p{L}-]))';
const AMOUNT = '(\\d+(?:[.,]\\d+)*)\\s*';
const TIMES = '(^|[^\\d.,\\p{L}])(\\d{1,2})\\s*(?:[x×*]|mal(?!\\p{L}))\\s*';
const TIMES_KCAL = new RegExp(`${TIMES}${AMOUNT}kcal(?!\\p{L}|\\s*[)\\]]?\\s*=)`, 'giu');
const TIMES_GRAM = new RegExp(`${TIMES}${AMOUNT}g${MACRO_WORD}`, 'giu');
const KCAL_TIMES = new RegExp(`(^|[^\\d.,])${AMOUNT}kcal\\s*[x×*]\\s*(\\d{1,2})(?![\\d.,\\p{L}]|\\s*(?:g|ml|kcal|=))`, 'giu');
const EACH_KCAL = new RegExp(`(^|[^\\d.,\\p{L}])(\\d{1,2})(\\s+\\p{L}{2,}(?: \\p{L}{2,})?)\\s+à\\s+${AMOUNT}kcal(?!\\p{L}|\\s*=)`, 'giu');
/** „3 x 150 kcal“, „150 kcal x 3“ und „2 Eier à 80 kcal“ ausrechnen. Steht das Ergebnis schon in der Zeile, bleibt sie, wie sie ist. */
function multiply(input) {
  const seen = [];
  const text = input.split('\n').map((line) => multiplyLine(line, seen)).join('\n');
  return { text, seen };
}
function multiplyLine(input, seen) {
  const start = seen.length;
  const kcal = (n, v) => {
    const one = parseKcal(v);
    const all = Number(n) * one;
    if (!(n > 1) || !(one > 0) || new RegExp(`(?:^|[^\\d.,])${all}\\s*kcal`, 'i').test(input.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1'))) return null;
    seen.push(`${n} × ${fmtNum(one, 0)}\u00a0kcal sind ${fmtNum(all, 0)}\u00a0kcal.`);
    return `${all} kcal`;
  };
  let text = input
    .replace(TIMES_KCAL, (m, before, n, v) => { const r = kcal(n, v); return r ? before + r : m; })
    .replace(KCAL_TIMES, (m, before, v, n) => { const r = kcal(n, v); return r ? before + r : m; })
    .replace(EACH_KCAL, (m, before, n, name, v) => { const r = kcal(n, v); return r ? `${before}${n}${name}: ${r}` : m; });
  if (seen.length > start) text = text.replace(TIMES_GRAM, (m, before, n, v) => `${before}${String(Math.round(n * parseNum(v) * 10) / 10).replace('.', ',')} g`);
  if (seen.length > start && /\d\s*g(?!\p{L})/iu.test(input) && !new RegExp(TIMES_GRAM.source, 'iu').test(input)) seen.push('Die anderen Werte sind nicht malgenommen.');
  return text;
}

/** Wie parseNutriText, dazu im Klartext, wie gerechnet wurde: { note, alt? } mit alt = alles zusammengezählt. */
export function readNutriText(input) {
  const { text, seen } = multiply(String(input || ''));
  const hit = readText(text);
  return hit && seen.length ? { ...hit, note: [seen.join(' '), hit.note].filter(Boolean).join('\n') } : hit;
}

function readText(input) {
  const text = tidyLines(splitItems(joinPairs(midRange(expandShort(unify(String(input || '').replace(/\s*\([^()\n]*\d\s*%[^()\n]*(?:ziel|bedarf|tag|RDA|NRV|empf)[^()\n]*\)/gi, '').replace(/\s+(?:je|à)\s+\d[^=\n]*=\s*(?=\d[^\n]*kcal)/gi, ': ').replace(/gesamt-?(?=(?:fett|eiweiß|eiweiss|protein|kohlenhydrate|ballaststoffe)(?!\p{L}))/giu, '').replace(/(?:\d[\d.,]*\s*(?:kcal|g)?\s*\+\s*)+\d[\d.,]*\s*(?:kcal|g)?\s*=\s*(?=\d)/gi, '').normalize('NFC').replace(/(^|[^\d.,])([1-9])[ \u00a0](?=\d{3}\s*kcal)/gi, '$1$2').replace(/\r\n?/g, '\n').replace(/(\d)[\u202f\u2009](?=\d{3}(?!\d))/g, '$1').trim()))))));
  if (!text) return null;
  const twoCols = pickPortion(text);
  if (twoCols) return { ...twoCols, ...explain(twoCols, text) };
  const lines = text.replace(/([^\n])[ ,;|/·–-]+(?=(?:pro|je|per)\s+(?:1\s+)?portion[^\n]*\d\s*kcal)/giu, (all, c, at, t) => (/\d\s*kcal/i.test(t.slice(t.lastIndexOf('\n', at) + 1, at)) ? `${c}\n` : all)).split('\n');
  const recipe = lines.length > 1 ? parseRecipe(lines) : null;
  if (recipe && Object.values(recipe.vals).some((v) => v > 0)) {
    const title = lines.slice(0, recipe.at).find((l) => cleanName(l) && !PER.test(l) && !/^[^\p{L}]*(?:zutaten|zubereitung|nährwerte?)(?!\p{L})/iu.test(l));
    return { name: cleanName((recipe.name || title || '').replace(/\s*\((?:[^)]*kcal[^)]*\)|\s*ca\.?\s*$)/i, '')), vals: recipe.vals, ...explain(recipe, text) };
  }
  // Nur Namen mit einer Zahl dahinter: „3 Eier 260“, „Käse 140“, „Brot 240“ sind die Kalorien je Zeile
  const filled = lines.filter((l) => l.trim());
  const head = filled.length > 2 && !/\d/.test(filled[0]) ? filled.shift() : '';            // „Mittagessen“ darüber ist der Name
  const plain = filled.map((l) => /^(.*\p{L}[^\d]*?)[\s:–-]+(\d[\d.]*)$/u.exec(l.trim()));
  if (plain.length > 1 && plain.every((m) => m && parseKcal(m[2]) >= 5) && !tokenize(text).some((x) => x.t === 'label')) {
    const rows = plain.map((m) => ({ name: m[1], vals: { kcal: parseKcal(m[2]) || 0 } }));
    const total = rows.find((x) => TOTAL.test(x.name));
    const parts = rows.filter((x) => !TOTAL.test(x.name));
    const vals = total ? total.vals : sum(parts.map((x) => x.vals));
    if (vals && vals.kcal > 0) return { name: cleanName(head), vals, ...explain({ vals, how: total ? 'total' : 'sum', parts }, text) };
  }
  // „Du hast heute noch 650 kcal übrig“ neben dem Essen: nur das Essen lesen
  const talk = lines.filter((l) => BUDGET.test(l) && !tokenize(l).some((x) => x.t === 'label' && x.key !== 'kcal'));
  const food = lines.filter((l) => !talk.includes(l));
  if (talk.length && food.some((l) => /\d\s*kcal/i.test(l))) {
    const hit = readText(food.join('\n'));
    const seen = talk.flatMap((l) => /\d[\d.]*(?=\s*kcal)/i.exec(l) || []);
    return hit && { ...hit, note: [hit.note, seen.length ? `Nicht mitgezählt: ${seen.map((v) => `${v}\u00a0kcal`).join(', ')} (Ziel oder Rest).` : ''].filter(Boolean).join('\n') };
  }
  const read = (t, minWithName) => {
    const tokens = tokenize(t);
    return parseHeader(t, tokens) || parseCompact(t, minWithName) || parseLabels(t, tokens) || parseCompact(t, 1);
  };
  // Erste Zeile ohne „Label + Wert“ ist der Name – auch wenn sie Zahlen („2 Döner“) oder ein Label-Wort („Protein-Shake“) enthält
  const nl = text.indexOf('\n');
  const line = nl > 0 ? text.slice(0, nl).trim() : '';
  const lt = tokenize(line);
  const isTitle = lt.some((x) => x.t === 'word' && !/^(g|gramm|in)$/.test(x.s))
    && !(lt.some((x) => x.t === 'label') && lt.some((x) => x.t === 'num' || x.colon));
  const rest = isTitle ? read(text.slice(nl + 1).trim(), 3) : null;
  const hit = rest ? { vals: rest.vals, name: cleanName(line) || cleanName(rest.name) } : read(text, 3);
  if (!hit || !Object.values(hit.vals).some((v) => v > 0)) return null;
  return { name: rest ? hit.name : cleanName(hit.name), vals: hit.vals, ...explain({ vals: hit.vals, parts: [] }, text) };
}
