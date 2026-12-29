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
const ASIDE_START = /^(?![^\p{L}]*(?:extra|dazu)(?!\p{L})[^:]*:\s*\d)[^\p{L}]*(?:mit|ohne|statt|davon|darin|inkl|inklusive|das|dies\p{L}*|damit|die|der|tipp|hinweis|wenn|du|hier|bei|für|als|so|also|ergibt|macht|dazu|extra|optional)(?!\p{L})/iu;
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

/* ---------- Summen erkennen, egal wie die Zeile heißt -------------------------- */
const DAY = /(?:^|[^\p{L}])(?:heute|gestern|tag|tages\p{L}*|(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch)(?!\p{L})/iu;
const MEAL = /(?:^|[^\p{L}])(?:frühstück|brunch|mittag|(?:mittag|abend)(?:s|essen|brot)?|snacks?|zwischenmahlzeit|mahlzeit|teller|gericht|essen|menü|vesper|breakfast|lunch|dinner)(?!\p{L})/iu;
// „Abendessen 450, Bier 210, Chips 240“: Knabbern und Trinken kommen dazu, auch wenn es zufällig aufgeht
const SIDE = /(?:^|[^\p{L}])(?:bier|wein|cola|limo|saft|kaffee|chips|eis|schokolade|kekse?|nüsse|riegel|shake)(?!\p{L})/iu;
const levelOf = (x) => (x.total || DAY.test(x.name || '') ? 2 : MEAL.test(x.name || '') ? 1 : 0);
const kcalOf = (list) => list.reduce((n, x) => n + (x.vals.kcal || 0), 0);

/** Ist x die Summe der übrigen? Nennt der Name eine Mahlzeit oder den Tag, reichen ±2 %. Sonst braucht es mindestens
    drei Teile, die genau aufgehen und nicht alle glatt sind: „Haferflocken 222, Banane 107, Whey 116“ passt nur zufällig. */
function isSum(x, rest, alone = false) {
  const all = x.vals.kcal || 0;
  const diff = Math.abs(all - kcalOf(rest));
  if (x.whole || !(all > 0) || rest.some((y) => !(y.vals.kcal > 0)) || diff > Math.max(2, all * 0.02)) return false;
  // Eine Gesamtzeile fasst entweder Lebensmittel zusammen oder andere, schon zugeordnete Summen
  if (x.total) return !rest.some((y) => y.total) || (rest.length > 1 && rest.every((y) => y.whole));
  const above = levelOf(x) - Math.max(...rest.map(levelOf));
  if (above > 0) return !(alone && rest.length === 2 && !/snack/i.test(x.name || '') && rest.every((y) => SIDE.test(y.name || '')));
  return above === 0 && rest.length > 2 && diff <= 1 && [x, ...rest].some((y) => y.vals.kcal % 10);
}
const asSum = (x, under) => ({ ...x, vals: under.length > 1 ? fill(x.vals, under.map((y) => y.vals)) : x.vals, whole: true, under: [...(x.under || []), ...under.flatMap((y) => [y, ...(y.under || [])])], own: x.total || (levelOf(x) && under.length > 2) ? null : x.vals });

/** Summe und Zwischensummen zusammenfassen. Rückgabe: die Zeilen, die zählen (mit den Teilen in under), oder null, wenn nichts aufgeht. */
function groupSums(rows) {
  if (rows.length < 2) return null;
  const one = rows.findIndex((x, i) => isSum(x, rows.filter((_, j) => j !== i), true));
  if (one >= 0) return [asSum(rows[one], rows.filter((_, j) => j !== one))];
  if (rows.length < 3) return null;
  for (const list of [rows, [...rows].reverse()]) {                           // Zwischensumme über oder unter ihren Teilen
    for (const top of [list[0], list[list.length - 1]]) {                     // zuerst mit einer Summe über alles
      const inner = splitGroups(list.filter((x) => x !== top));
      if (inner && isSum(top, inner)) return [asSum(top, inner)];
    }
    const parts = splitGroups(list);
    if (parts) return groupSums(parts) || (list === rows ? parts : parts.reverse());
  }
  return null;
}
/** Die ganze Liste in Gruppen „Summe, Teile …“ zerlegen. Einzelne Mahlzeiten ohne Teile dürfen dazwischen stehen. */
function splitGroups(list) {
  const memo = new Map();
  const from = (i) => {
    if (i >= list.length) return [];
    if (memo.has(i)) return memo.get(i);
    let best = null;
    for (let end = i + 2; end <= list.length && !best; end++) {
      const under = list.slice(i + 1, end);
      if (kcalOf(under) > (list[i].vals.kcal || 0) * 1.02 + 2) break;
      const rest = isSum(list[i], under) ? from(end) : null;
      if (rest) best = [asSum(list[i], under), ...rest];
    }
    if (!best && (list[i].whole || levelOf(list[i]) === 1) && (i + 1 >= list.length || list[i + 1].whole || levelOf(list[i + 1]) > 0)) { const rest = from(i + 1); if (rest) best = [list[i], ...rest]; }
    memo.set(i, best);
    return best;
  };
  const out = from(0);
  return out && out.length > 1 && out.length < list.length ? out : null;   // eine einzige Gruppe hat isSum schon entschieden
}
/** „Lebensmittel, Menge, Kalorien“ mit Kommas statt Strichen: nur wenn jede Zeile darunter gleich viele Spalten hat. */
function commaTable(lines) {
  const COMMA = /,\s+|,(?=\D|$)/g;
  const cols = (l) => l.split(COMMA).length;
  const at = lines.findIndex((l) => !/[|\t;\d]/.test(l) && cols(l) > 1 && cols(l) < 9 && l.split(',').some((c) => labelOf(c.trim()) === 'kcal') && l.split(',').some((c) => named(c).length));
  if (at < 0) return lines;
  let end = at + 1;
  while (end < lines.length && /\d/.test(lines[end]) && cols(lines[end]) === cols(lines[at])) end++;
  return end < at + 3 ? lines : lines.map((l, i) => (i >= at && i < end ? l.replace(COMMA, ' | ') : l));
}
/** Ergebnis aus groupSums: eine Zeile gilt für alles, oder mehrere werden zusammengezählt. */
function fromGroups(list, at) {
  const [x] = list;
  if (list.length === 1) return { vals: x.vals, at, how: 'whole', parts: x.under, alt: x.own, name: x.total ? '' : x.name };
  const vals = sum(list.map((y) => y.vals));
  return vals && { vals, at, how: 'sum', parts: list };
}

/** Tabelle mit Kopfzeile und einer Zeile je Zutat: Es gilt die Summenzeile, sonst alle Zeilen zusammen. */
function parseTable(input) {
  const lines = commaTable(input);
  const cells = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/[|\t;]/).map((c) => c.trim());
  const keyOf = (c) => SHORT_KEY[c] || (tokenize(c).find((x) => x.t === 'label') || {}).key || '';
  const at = lines.findIndex((l) => /[|\t;]/.test(l) && !/\d/.test(l) && cells(l).map(keyOf).some(Boolean));
  if (at < 0) return null;
  const keys = cells(lines[at]).map(keyOf);
  // Der Name steht meist vorn, aber auch „Menge | Lebensmittel | Kalorien“ und „Kalorien | Lebensmittel“ kommen vor
  const body = lines.slice(at + 1).filter((l) => /\d/.test(l)).map(cells).filter((c) => c.length === keys.length);
  const names = keys.map((k, i) => (k ? 0 : body.filter((c) => named(c[i]).length).length));
  const col = names[0] && !AMOUNT_HEAD.test(cells(lines[at])[0]) ? 0 : names.indexOf(Math.max(...names));
  if (!names[col]) return null;                                               // keine Spalte mit Namen: eine einfache Kopfzeile
  if (new Set(keys.filter(Boolean)).size < 2 && (!keys.includes('kcal') || body.length < 2 || body.some((c) => labelOf(c[col].replace(/[*_\s]/g, ''))))) return null;
  const rows = [];
  for (const l of lines.slice(at + 1)) {
    const c = cells(l);
    const name = c[col] || '';
    const sumRow = c.length === keys.length && c.some((x, i) => !keys[i] && TOTAL.test(x));
    if (!/\d/.test(l) || (!/\p{L}/u.test(name) && !sumRow) || PER.test(name) || ASIDE.test(name)) continue;
    const vals = {};
    keys.forEach((k, i) => { const m = k && !(k in vals) && /\d+(?:[.,]\d+)*/.exec(midRange(`${LABEL_FOR[k] || ''}: ${c[i] || ''}`)); if (m) vals[k] = toNum(k, m[0]); });
    if (Object.keys(vals).length) rows.push({ vals, name, total: sumRow || TOTAL.test(name) });
  }
  if (!rows.length) return null;
  const grouped = groupSums(rows);
  if (grouped) return fromGroups(grouped, at);
  const total = rows.find((r) => r.total);
  const parts = rows.filter((r) => !r.total).map((r) => r.vals);
  const vals = total ? fill(total.vals, parts) : sum(parts);
  return vals && { vals, at, name: rows.length === 1 && !total ? rows[0].name : '', how: total ? 'total' : rows.length > 1 ? 'sum' : '', parts: rows.filter((r) => !r.total) };
}
const AMOUNT_HEAD = /^[^\p{L}]*(?:menge|anzahl|gramm|gewicht|portion\p{L}*|größe|nr|uhrzeit|zeit)(?!\p{L})/iu;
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
  // „Pizza 1.300 kcal (ganze Pizza)“ und darunter „halbe Pizza: 650 kcal“ ist dieselbe Pizza
  info.forEach((x, i) => {
    if (x.kind !== 'item' || !/(?:^|[^\p{L}])(?:halbe[nrs]?|hälfte)(?!\p{L})/iu.test(x.name)) return;
    const words = named(x.name).map((w) => w.toLowerCase());
    if (info.some((y, j) => j !== i && y.kind === 'item' && Math.abs(y.vals.kcal - 2 * x.vals.kcal) <= y.vals.kcal * 0.02 && named(lines[j]).some((w) => words.includes(w.toLowerCase())))) info[i] = { kind: 'aside' };
  });
  const all = info.map((x, at) => ({ ...x, at })).filter((x) => x.kind === 'item');
  const items = dropBreakdown(all, lines);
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
  // Summen und Zwischensummen: „Mittagessen 612“ über seinen Teilen, „Gesamt“ unter jeder Mahlzeit
  if (portion < 0 ) {
    const totals = info.flatMap((x, at) => (x.kind === 'total' ? [{ ...x, at, total: true, name: lines[at].replace(/[:=(]?[^\p{L}]*\d.*$/u, '') }] : []));
    const grouped = totals.length === 1 || (items.length === 1 && !totals.length) ? null : (totals.length ? groupSums([...all, ...totals].sort((a, b) => a.at - b.at)) : null) || groupSums([...items, ...totals].sort((a, b) => a.at - b.at));
    const hit = grouped && grouped.every((x) => x.whole || !x.total) ? fromGroups(grouped, items[0].at) : null;
    if (hit) return hit;
  }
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
  const known = [vals.kcal, ...[...new Set(parts.flatMap((p) => [p, ...(p.under || [])]))].map((p) => p.vals.kcal)].map((v) => Math.round(v || 0));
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
  const nested = how === 'sum' ? parts.flatMap((p) => p.under || []) : [];
  if (nested.length) notes.push(`Als Teile davon gelesen: ${nested.map((p) => `${short(p.name || '')}\u00a0${n(p.vals.kcal || 0)}`).join(', ')}.`);
  const single = how === 'total' && parts.length > 1 && parts.every((p) => p.vals.kcal > 0) ? kcalOf(parts) : 0;
  if (single && vals.kcal && Math.abs(single - vals.kcal) > Math.max(5, vals.kcal * 0.05)) notes.push(`Gezählt ist die Summe aus dem Text. Einzeln ergeben die Zeilen ${n(single)}\u00a0kcal.`);
  if (how === 'portion') notes.push('Genommen sind die Werte für eine Portion.');
  else if (how === '' && PER100.test(text) && !/portion|gesamt/i.test(text) && /(?:pro|je|per)\s*100\s*(?:g|ml)/i.test(text)) notes.push('Achtung: Das sind Werte für 100 g.');
  if (left.length && how !== 'portion') notes.push(`Nicht mitgezählt: ${left.slice(0, 4).join(', ')}${left.length > 4 ? ' …' : ''}.`);
  const together = how === 'whole' && alt ? sum([alt, ...parts.map((p) => p.vals)]) : null;
  const plus = more.length && how !== 'portion' && vals.kcal ? sum([vals, ...more]) : null;
  const whole = (v) => ({ vals: v, label: `Alles zusammenzählen: ${n(v.kcal)} kcal`, note: 'Alle Zeilen sind zusammengezählt.' });
  const other = one && one.kcal < vals.kcal ? { vals: one, label: `Nur eine Portion: ${n(one.kcal)} kcal`, note: 'Genommen sind die Werte für eine Portion.' }
    : dish && dish.kcal > vals.kcal ? { vals: dish, label: `Das ganze Gericht: ${n(dish.kcal)} kcal`, note: 'Genommen sind die Werte für das ganze Gericht.' } : together ? whole(together) : how === 'sum' && alt ? { vals: alt, label: `Nur „${short(altName)}“: ${n(alt.kcal)} kcal`, note: `Nur „${short(altName)}“ zählt.` } : plus ? whole(plus) : null;
  return { note: notes.join('\n'), known, ...(other ? { alt: other } : {}) };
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
    // Rückfragen am Ende einer KI-Antwort („Möchtest du die Werte pro 100 g?“) sind keine Angaben zum Essen
    .replace(/(^|[.!?:)*\s])(?:möchtest|willst|brauchst|soll|sollen)\s+(?:du|ich|wir)(?!\p{L})[^\n?]*\?/giu, '$1')
    .replace(/(\d\s*)k?cals?(?!\p{L})/giu, '$1kcal')
    .replace(/(^|[^\d.,])(\d{1,2}),(\d{3})(?=\s*(?:kcal|kalorien|calories)(?!\p{L}))/giu, '$1$2$3')
    .replace(/((?:calories|kalorien|kcal)[\s:=*~≈]*)(\d),(\d{3})(?![\d.,])/giu, '$1$2$3')
    .replace(/(\d\s*g)(?=(?:KH|EW|[EPFKC])(?!\p{L}))/gu, '$1 ')
    .replace(/[ \t]*\((?:davon|of which)(?!\p{L})(?![^)]*(?:kcal|eiwei|protein))[^()\n]*\)/giu, '')
    .replace(/,?[ \t]*(?:davon|of which)\s+(?:zucker|sugars?|ges(?:ättigte?)?\.?(?:\s+fettsäuren)?)\s*:?\s*\d[\d.,]*\s*g(?!\p{L})/giu, '')
    // „mit **65 g** Kohlenhydraten“, „68 g an Kohlenhydraten“, „Der Anteil an Kohlenhydraten beträgt 110 g“: gebeugte Wörter
    .replace(/(\d[ \t]*(?:g|gramm)(?!\p{L})[\s*_]*(?:(?:an|aus|von)\s+)?(?:\p{L}+en\s+)?[*_]*)(Kohlenhydrat|Ballaststoff|Protein)en(?!\p{L})/giu, '$1$2e')
    .replace(/(Kohlenhydrat|Ballaststoff|Protein)en(?=[\s*_]*(?:beträgt|liegt|sind|von|bei|:)[^\n.,;:\d]{0,20}\d[\d.,]*\s*(?:g|gramm)(?!\p{L}))/giu, '$1e')
    .replace(/(\d[ \t]*(?:g|[Gg]ramm)(?!\p{L})[\s*_]*(?:(?:an|aus|von)\s+)?[*_]*)(Fett|Eiweiß|Eiweiss)en(?!\p{L})/gu, '$1$2')
    // „Eiweißgehalt von 35 g“, „Kohlenhydraten von 55 g“: Hier steht die Zahl hinter dem Namen.
    // Nicht bei „52 g Eiweiß von 170 g“: Da steht die Menge schon davor, dahinter das Tagesziel
    .replace(/(^|[^\p{L}])(Kohlenhydrat|Ballaststoff|Protein|Eiweiß|Eiweiss|Fett)(?:e|en)?(?:-?(?:gehalt|anteil|menge)e?s?)?\s+(?:von|beträgt|liegt\s+bei)\s+(?:etwa\s+|ca\.?\s*|rund\s+)?(?=\d[\d.,]*\s*(?:g|gramm)(?!\p{L}))/giu, (all, before, k, at, text) => (/\d\s*(?:g|gramm)(?!\p{L})(?:(?!\s(?:und|sowie|plus|dazu|bei|-|–)\s)[^,;.:\n(|·])*$/iu.test(text.slice(Math.max(0, at - 60), at + before.length)) ? all : `${before}${/^(?:kohlen|ballast)/i.test(k) ? `${k}e` : k}: `))
    // „Das sind 655 kcal: 52 g Eiweiß, …“: Der Doppelpunkt leitet nur die Aufzählung ein
    .replace(/(\d\s*kcal[*_]*)\s*:(?=[\s*_]*\d[\d.,]*\s*(?:g|gramm)[\s*_]*(?:kh|ew|fett|eiwei(?:ß|ss)|protein|kohlenhydrate|ballaststoffe)(?!\p{L}))/giu, '$1,')
    .replace(/(\d\s*kcal[*_]*)\s*:(?=[\s*_]*(?:kh|ew|fett|eiwei(?:ß|ss)|protein|kohlenhydrate|ballaststoffe)[\s*_:=]*\d[\d.,]*\s*(?:g|gramm)(?!\p{L}))/giu, '$1,')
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
  if (at < 0 || parseTable(lines)) return null;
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
const COUNT = '(^|[^\\d.,/\\p{L}])(\\d{1,2}(?:[.,]\\d{1,2})?)';
const TIMES = `${COUNT}\\s*(?:[x×*]|mal(?!\\p{L}))\\s*`;
const TIMES_KCAL = new RegExp(`${TIMES}${AMOUNT}kcal(?!\\p{L}|\\s*[)\\]]?\\s*=)`, 'giu');
const TIMES_GRAM = new RegExp(`${TIMES}${AMOUNT}g${MACRO_WORD}`, 'giu');
const KCAL_TIMES = new RegExp(`(^|[^\\d.,])${AMOUNT}kcal\\s*[x×*]\\s*(\\d{1,2})(?![\\d.,\\p{L}]|\\s*(?:g|ml|kcal|=))`, 'giu');
// Was man zählt: „2 Stück“, „1,5 Portionen“
const UNIT = '(?:stück(?:e|en)?|stücken|stk\\.?|portion(?:en)?|scheiben?|riegel|bechern?|packung(?:en)?|dosen?|flaschen?|glas|gläser|teller|kugeln?|tassen?|tüten?|beutel|tafeln?|schüsseln?|pieces?|servings?|slices?)(?!\\p{L})';
const WORDS = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, anderthalb: 1.5, eineinhalb: 1.5, zweieinhalb: 2.5 };
const NUM = `(\\d{1,2}(?:[.,]\\d{1,2})?|${Object.keys(WORDS).join('|')})`;
const numOf = (t) => WORDS[t.toLowerCase()] || parseNum(t) || 0;
const START = '(?:^|[^\\d.,/\\p{L}])';
const COUNT_X = new RegExp(`${START}${NUM}\\s*(?:[x×*]|mal(?!\\p{L}))(?!\\p{L})`, 'giu');
const COUNT_UNIT = new RegExp(`${START}${NUM}\\s*${UNIT}`, 'giu');
const COUNT_NAME = new RegExp(`${START}${NUM}\\s+(?!(?:g|gramm|ml|cl|l|kg|el|tl|personen|leute|kcal|von|bis|uhr|min|minuten)(?!\\p{L}))\\p{L}[\\p{L}-]+(?:\\s\\p{L}[\\p{L}-]*){0,3}$`, 'giu');
const ABOUT = '(?:(?:mit|ca|etwa|rund)\\.?\\s*|[~≈]\\s*){0,2}';
// „je 300 kcal“, „à 250 kcal“, „pro Stück: 95 kcal“ und „400 kcal das Stück“: Werte für eins
const EACH = new RegExp(`([,:]?\\s*)(?:(?:^|[^\\p{L}])(?:à|a|je|jeweils|[x×]|(?:pro|je|per)\\s+${UNIT})\\s*[:=]?\\s*${ABOUT}(\\d+(?:[.,]\\d+)*)\\s*kcal(?!\\p{L}|\\s*=)|(\\d+(?:[.,]\\d+)*)\\s*kcal\\s*(?:(?:das|die|pro|je|per)\\s+|\\/\\s*)${UNIT})`, 'giu');
// „Kalorien pro Teller: 210“ ohne Einheit dahinter
const PER_UNIT = new RegExp(`((?:kalorien|energie|brennwert)\\s*\\(?(?:pro|je|per)\\s+${UNIT}\\)?[\\s*]*[:=]?[\\s*]*${ABOUT}\\d[\\d.]*)(?![\\d.,]*\\d|\\s*(?:kcal|kj|kalorien|g(?!\\p{L})))`, 'giu');
const NOT_EATEN = /(?:für|ergibt|ergeben|reicht|rezept|macht)\P{L}*$/iu;

/** Anzahl vor einem Stückwert: „2x Wrap“, „Wrap 2x“, „5 Stück“, „2 Eier“. Ein Komma dazwischen trennt zwei Sachen. */
function countIn(before) {
  const open = before.lastIndexOf('(');
  const inner = open > before.lastIndexOf(')') ? before.slice(0, open) : '';          // „2 Eier (Größe M, je 80 kcal)“: sonst vor der Klammer
  // „3 Bier à 0,5 l, je 215 kcal“: Die Größe steht zwischen Name und Stückwert
  const part = before.replace(/[\s,(:–-]+$/u, '').replace(/[\s,]*\(?(?:(?:à|a|je)\s+)?\d+(?:[.,]\d+)?\s*(?:l|ml|cl|g|kg|liter|gramm)\)?$/iu, '');
  const said = /^[^\p{L}\d]*(?:anzahl|menge)\s*:\s*(\d{1,2}(?:[.,]\d{1,2})?)$/iu.exec(part);
  if (said) return { n: numOf(said[1]), unit: true };
  for (const re of [COUNT_X, COUNT_UNIT, COUNT_NAME]) {
    const m = [...part.matchAll(re)].pop();
    if (m && !/[,;+]\s/.test(part.slice(m.index + m[0].length)) && !NOT_EATEN.test(part.slice(0, m.index + 1))) return { n: numOf(m[1]), unit: re !== COUNT_X };
  }
  const h = HALF.exec(part);
  return h && !/[,;+]\s/.test(part.slice(h.index + h[0].length)) ? { n: partOf(h[1]) } : inner ? countIn(inner) : null;
}
/** „2x Cheeseburger (je 300 kcal)“, „400 kcal das Stück, 2 Stück“: Stückwerte mal Anzahl, samt den Makros dahinter. */
function multiplyEach(line, previous, whole, seen, done) {
  let out = '';
  let from = 0;
  const found = [...line.matchAll(EACH)];
  found.forEach((m, i) => {
    const cut = line.slice(0, m.index).search(/kcal(?![\s\S]*kcal)/i);
    const before = line.slice(Math.max(from, cut < 0 ? 0 : cut + 4), m.index);
    const end = m.index + m[0].length;
    const next = line.slice(end).search(/\d[\d.,]*\s*kcal/i);
    const after = line.slice(end, next < 0 ? line.length : end + next);
    const portion = /(?:pro|je|per|das|die|\/)\s*(?:portion|serving)/iu.test(m[0]);
    let count = countIn(before);
    if (!count && (!/\p{L}/u.test(before) || /^\P{L}*(?:kalorien|kcal|energie|brennwert)\P{L}*$/iu.test(before)) && previous && !/\d\s*kcal/i.test(previous)) count = countIn(previous);
    if (!count && !portion && /^\s*[,(]/.test(after)) { const c = [...after.matchAll(COUNT_UNIT)][0]; if (c && !NOT_EATEN.test(after.slice(0, c.index + 1)) && !EATEN.test(after)) count = { n: numOf(c[1]) }; }
    if (!count || !(count.n > 0) || count.n === 1 || (portion && count.unit)) return;      // „4 Portionen, pro Portion 550 kcal“ ist ein Rezept
    const one = parseKcal(m[2] || m[3]);
    const all = Math.round(count.n * one);
    if (!(one > 0) || new RegExp(`(?:^|[^\\d.,])${all}\\s*kcal`, 'i').test(whole.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1'))) return;
    const macros = /^[^\n)]*/.exec(after)[0];
    const more = macros.replace(/(\d+(?:[.,]\d+)?)(?=\s*g(?!\p{L}))/giu, (v) => String(Math.round(count.n * parseNum(v) * 10) / 10).replace('.', ','));
    seen.push(`${fmtNum(count.n, 2)} × ${fmtNum(one, 0)}\u00a0kcal sind ${fmtNum(all, 0)}\u00a0kcal.`);
    done.push(count.n);
    out += `${line.slice(from, m.index)}${/\($/.test(m[0].slice(0, m[0].search(/\p{L}|\d/u))) ? ' (' : m[3] ? m[1] : /\p{L}\)?$|\d$|[xX×]$/u.test(line.slice(0, m.index).trim()) ? ': ' : ' '}${all} kcal${more}`;
    from = end + macros.length;
  });
  return out + line.slice(from);
}

// „Ich hatte 2 Portionen“, „2 Stück davon gegessen“, „nur die Hälfte“
const EATEN = /(?:^|[^\p{L}])(?:hatte|hattest|hatten|gegessen|gehabt|aß|ass|esse|genommen|nehme|nahm|verputzt|verdrückt|getrunken|trinke|davon|nur|ate|had)(?!\p{L})/iu;
const HALF = /(?:^|[^\p{L}\d])(halbe[nrsm]?|hälfte|1\/2|½|(?:ein(?:e[nm]?)?\s+)?(?:drittel|viertel)|1\/3|1\/4|geteilt)(?![\p{L}\d]|\s*(?:stunden?|std|jahr|liter|l)(?!\p{L}))/iu;
const partOf = (t) => (/drittel|1\/3/i.test(t) ? 1 / 3 : /viertel|1\/4/i.test(t) ? 0.25 : 0.5);
const FILL = new RegExp(`^(?:ich|du|wir|hab|habe|mir|die|der|das|den|ein|eine|einen|einem|etwa|ca|circa|heute|aber|und|noch|insgesamt|menge|anzahl|gegessene?|stück|leider|geschafft|durch|mit|${UNIT.replace('(?!\\p{L})', '')})$`, 'iu');
/** Mengen, die weder eingerechnet noch schon enthalten sind: [{ n, text, each }]. „2 Eier 150 kcal“ enthält die Menge, „Pizza 600 kcal, halbe gegessen“ nicht. */
function quantities(text, done, name, raw) {
  const out = [];
  const left = [...done];
  const used = (n) => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return i >= 0; };
  const list = [...energies(text), ...energies(raw)].map((x) => x.v);
  const inside = (n) => list.some((v) => list.some((w) => w !== v && Math.abs(w - n * v) <= Math.max(2, w * 0.02)));
  const title = named(name || '').map((w) => w.toLowerCase());
  let past = false;                                                           // stand schon eine Kalorienzahl davor?
  for (const l of text.split('\n')) {
    for (const m of l.matchAll(COUNT_X)) {
      const n = numOf(m[1]);
      const rest = l.slice(m.index + m[0].length);
      if (n === 1 || !(n > 0) || used(n) || inside(n) || /^\s*(?:(?:pro|täglich|am|in|die|der|wöchentlich)(?!\p{L})|\d+\s*(?:wdh|wiederholungen|kcal))/iu.test(rest) || ASIDE.test(l) || (/\d\s*kcal/i.test(l) === false && !past && !/\d\s*kcal/i.test(text))) continue;
      out.push({ n, text: `${fmtNum(n, 2)}x`, listed: true });
    }
    for (const part of l.split(/[.!?;]\s+|[.!?;]$|,\s+|\s[–-]\s|\s+(?:und|aber)\s+/u)) {
      if (/\d\s*kcal/i.test(part)) { past = true; continue; }
      if (NOT_EATEN.test(part.replace(/\d.*/, '')) || /[()]/.test(part) || tokenize(part).some((x) => x.t === 'label')) continue;
      const c = [...part.matchAll(COUNT_UNIT)][0] || [...part.matchAll(new RegExp(`${START}${NUM}(?=\\s+(?:davon|gegessen)(?!\\p{L})|\\s*$)`, 'giu'))].filter((m) => EATEN.test(part) || /davon/i.test(part.slice(m.index)))[0];
      const h = c ? null : HALF.exec(part);
      if (!c && !h) continue;
      const words = named(part.replace(new RegExp(UNIT, 'giu'), ' ')).filter((w) => !FILL.test(w) && !EATEN.test(w) && !WORDS[w.toLowerCase()] && !HALF.test(w) && !title.includes(w.toLowerCase()));
      if (words.length > (EATEN.test(part) ? 1 : 0) || (!past && !EATEN.test(part))) continue;
      const n = c ? numOf(c[1]) : partOf(h[1]);
      if (n === 1 || !(n > 0) || used(n)) continue;
      out.push({ n, other: words.length > 0, text: (c ? c[0] : /^h/i.test(h[1]) ? part.slice(h.index).replace(EATEN, ' ') : h[1]).replace(/^[^\p{L}\d½]+|\s+$/gu, '').replace(/\s+/g, ' ').slice(0, 30) });
    }
  }
  return out;
}
const scale = (vals, n) => { const v = Object.fromEntries(Object.entries(vals).map(([k, x]) => [k, k === 'kcal' ? Math.round(x * n) : Math.round(x * n * 10) / 10])); return sum([v]) && v; };
// Der Wert gilt ausdrücklich für eins: „1 Portion = 520 kcal“, „pro Stück 95 kcal“, „400 kcal das Stück“
const PER_ANY = '(?:pro|je|per)\\s+(?!(?:tag|woche|rezept|kilo)(?!\\p{L}))\\p{L}{2,}';
const FOR_ONE = new RegExp(`(?:^|[^\\p{L}\\d])(?:(?:1|eine?)\\s+${UNIT}|${PER_ANY})[^\\d\\n]{0,14}(?:\\([^)\\n]*\\)[^\\d\\n]{0,8})?(?:\\n[^\\d\\n]{0,14})?\\d[\\d.,]*\\s*kcal|kcal\\s*(?:(?:(?:das|die)\\s+|\\/\\s*)${UNIT}|${PER_ANY})`, 'iu');

/** „12 Nuggets“ neben „1 Nugget: 45 kcal“ und „Halbe Pizza, ganze 1200 kcal“: Der Wert gilt für eine andere Menge als die genannte. */
function otherSize(text) {
  const one = /(?:^|\n|[,.;]\s)[^\p{L}\d\n]*(?:1|eine?|einen)\s+(\p{L}[\p{L}-]{2,})[^\d\n]{0,14}\d[\d.]*\s*kcal/iu.exec(text);
  const stem = one ? one[1].toLowerCase().replace(/(?:en|e|s|n)$/, '') : '';
  for (const m of stem.length > 2 ? text.matchAll(new RegExp(`${START}${NUM}\\s+(\\p{L}[\\p{L}-]+)`, 'giu')) : []) {
    const before = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index + 1);
    if (numOf(m[1]) > 1 && m[2].toLowerCase().startsWith(stem) && !NOT_EATEN.test(before)) return [{ n: numOf(m[1]), text: `${m[1]} ${m[2]}` }];
  }
  const half = /(?:^|[^\p{L}])(halbe[nrs]?\s+\p{L}+)\P{L}{1,6}(?:(?:die|der|das|eine)\s+)?ganze[nrs]?(?!\p{L})[^\d\n]{0,20}\d[\d.]*\s*kcal/iu.exec(text);
  return half ? [{ n: 0.5, text: half[1] }] : [];
}

/** Endkontrolle für Mengen: eindeutig wird gerechnet, sonst steht die Menge im Hinweis und das Ergebnis dafür zur Wahl. */
function applyAmount(text, hit, done, raw) {
  const kcal = hit.vals.kcal;
  if (!(kcal > 0)) return hit;
  const add = (note, more = {}) => ({ ...hit, ...more, note: [hit.note, note].filter(Boolean).join('\n') });
  const single = energies(text).filter((x) => !PER100.test(x.line) && !BUDGET.test(x.line)).length < 2 || /für eine Portion/.test(hit.note);
  const all = quantities(text, done, hit.name, raw);
  if (!all.length && single && !done.length) all.push(...otherSize(text));
  if (all.length) {
    const [q] = all;
    // „Pancakes: 4 Stück, 520 kcal“ und „Ich hatte 3 davon“: drei von vier
    const whole = !q.listed && q.n > 0.99 && !FOR_ONE.test(text) ? [...text.split(/\n|,\s+|[.!?;]\s+/).filter((l) => !EATEN.test(l)).join('\n').matchAll(COUNT_UNIT)].map((m) => numOf(m[1])).find((n) => n > q.n) : 0;
    if (whole && all.length === 1) { q.n /= whole; q.text += ` von ${fmtNum(whole, 0)}`; }
    const says = [...new Set(all.map((x) => x.text))].join(', ');
    const vals = single && all.length === 1 && !q.other ? scale(hit.vals, q.n) : null;
    const times = q.n < 1 ? '' : `${fmtNum(q.n, 2)} × ${fmtNum(kcal, 0)}\u00a0kcal sind ${fmtNum(kcal * q.n, 0)}\u00a0kcal.`;
    if (vals && !q.listed && q.n > 1 && FOR_ONE.test(text)) { const { alt, ...rest } = hit; return { ...rest, vals, note: times, alt: { vals: hit.vals, label: `Nur eins: ${fmtNum(kcal, 0)} kcal`, note: `Menge im Text: ${says}. Gerechnet ist eins.` } }; }
    const note = `Menge im Text: ${says}. ${q.listed ? 'Die Kalorien sind so übernommen, wie sie dastehen.' : q.other ? 'Nicht eingerechnet.' : q.n < 1 ? 'Gerechnet ist alles.' : single ? 'Gerechnet ist eins.' : 'Nicht eingerechnet.'}`;
    return add(note, vals && !hit.alt ? { alt: { vals, label: q.n < 1 ? `Nur dieser Teil: ${fmtNum(vals.kcal, 0)} kcal` : `× ${fmtNum(q.n, 2)}: ${fmtNum(vals.kcal, 0)} kcal`, note: times || `Gerechnet für: ${says}.` } } : {});
  }
  // „Nudeln 250 g, 100 g = 150 kcal“: Der Wert gilt für 100 g, gegessen wurde eine andere Menge
  const flat = text;
  const per100 = single && (/100\s*(?:g|ml)\)?\s*(?:[:=]|sind|haben|hat)?\s*(?:ca\.?\s*)?(\d[\d.]*)\s*kcal/i.exec(flat) || /(\d[\d.]*)\s*kcal\s*(?:pro|je|per|auf|\/)\s*100\s*(?:g|ml)/i.exec(flat));
  const grams = per100 && Math.round(parseKcal(per100[1])) === Math.round(kcal) ? [...new Set([...flat.replace(per100[0], ' ').matchAll(/(?:^|[^\d.,])(\d{2,4})\s*(?:g|ml|gramm)(?!\p{L})(?!\s*(?:eiwei|protein|kohlenh|kh|fett|ew|ballast|zucker|carbs|fat|[EFKP](?!\p{L})))/giu)].filter((m) => !/(?:eiweiß|protein|kohlenhydrate|kh|fett|ew|ballaststoffe|zucker|carbs|fat)[ \t:=]*$/iu.test(flat.replace(per100[0], ' ').slice(0, m.index + 1))).map((m) => Number(m[1])))].filter((g) => g !== 100) : [];
  if (grams.length !== 1 || grams[0] < 10) return hit;
  const vals = scale(hit.vals, grams[0] / 100);
  return add(`Menge im Text: ${grams[0]} g. Gerechnet sind 100 g.`, vals && !hit.alt ? { alt: { vals, label: `Für ${grams[0]} g: ${fmtNum(vals.kcal, 0)} kcal`, note: `Gerechnet für ${grams[0]} g.` } } : {});
}

/** „3 x 150 kcal“, „150 kcal x 3“ und „2 Eier à 80 kcal“ ausrechnen. Steht das Ergebnis schon in der Zeile, bleibt sie, wie sie ist. */
function multiply(input) {
  const seen = [];
  const done = [];                                                            // schon eingerechnete Mengen
  const lines = input.replace(PER_UNIT, '$1 kcal').split('\n').map((line) => multiplyLine(line, seen));
  const text = lines.map((line, i) => multiplyEach(line, lines.slice(0, i).reverse().find((l) => l.trim()), input, seen, done)).join('\n');
  if (done.length && lines.some((l) => { const hit = !/\d\s*kcal/i.test(l) && parseLabels(l, tokenize(l)); return hit && hit.vals.kcal === undefined; })) seen.push('Die anderen Werte sind nicht malgenommen.');
  return { text, seen, done };
}
const INLINE_SUM = /(\d[\d.]*)(\s*kcal)?(\s*[)*]*\s*)([:=])\s*([^\n=]*)$/iu;
/** „Mittagessen 612 kcal: Reis 260 kcal, Hähnchen 280 kcal, Soße 72 kcal“ und „Frühstück 450 = 300 + 150“: Die Teile stehen hinter der Summe. */
function inlineSum(line, seen) {
  const m = INLINE_SUM.exec(line);
  const nums = m ? (m[2] ? [...m[5].matchAll(/(\d[\d.]*)\s*kcal/gi)].map((x) => x[1]) : m[4] === '=' && /^\d[\d.]*(?:\s*\+\s*\d[\d.]*)+\s*$/.test(m[5]) ? m[5].match(/\d[\d.]*/g) : []) : [];
  const all = m ? parseKcal(m[1]) : 0;
  const parts = nums.map((x) => parseKcal(x) || 0);
  if (parts.length < 2 || !(all > 0) || Math.abs(parts.reduce((a, b) => a + b, 0) - all) > Math.max(2, all * 0.02)) return line;
  seen.push(`${parts.map((v) => fmtNum(v, 0)).join(' + ')} sind Teile von ${fmtNum(all, 0)}\u00a0kcal.`);
  return `${line.slice(0, m.index)}${m[1]} kcal`;
}
function multiplyLine(raw, seen) {
  const input = /[:=]/.test(raw) ? (/\d\s*(?:kcal)?\s*=[^,;]*[,;]\s*\p{L}/iu.test(raw) ? raw.split(/[,;]\s+(?=\p{L}[^,;]*=)/u) : [raw]).map((l) => inlineSum(l, seen)).join('\n') : raw;
  const start = seen.length;
  const kcal = (n, v) => {
    const one = parseKcal(v);
    const count = parseNum(n);
    const all = Math.round(count * one);
    if (!(count > 0) || count === 1 || !(one > 0) || new RegExp(`(?:^|[^\\d.,])${all}\\s*kcal`, 'i').test(input.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1'))) return null;
    seen.push(`${fmtNum(count, 2)} × ${fmtNum(one, 0)}\u00a0kcal sind ${fmtNum(all, 0)}\u00a0kcal.`);
    return `${all} kcal`;
  };
  let text = input
    .replace(TIMES_KCAL, (m, before, n, v) => { const r = kcal(n, v); return r ? before + r : m; })
    .replace(KCAL_TIMES, (m, before, v, n) => { const r = kcal(n, v); return r ? before + r : m; });
  if (seen.slice(start).some((x) => x.includes('×'))) text = text.replace(TIMES_GRAM, (m, before, n, v) => `${before}${String(Math.round(parseNum(n) * parseNum(v) * 10) / 10).replace('.', ',')} g`);
  if (seen.length > start && /\d\s*g(?!\p{L})/iu.test(input) && !new RegExp(TIMES_GRAM.source, 'iu').test(input) && seen.slice(start).some((x) => x.includes('×'))) seen.push('Die anderen Werte sind nicht malgenommen.');
  return text;
}

// „Sport -300 kcal“ neben dem Essen ist verbrannt, nicht gegessen. Steht in jeder Zeile ein Strich, trennt er nur Name und Zahl.
const MINUS = /(?:^|[\s:|(])[-−–](?=\d[\d.,]*\s*(?:kcal|kalorien))/iu;
const BURNED = /^(?:sport(?:einheit|programm|lich)?|joggen|gejoggt|laufen|lauf|training|workout|krafttraining|cardio|radfahren|rad|schwimmen|spazier\p{L}*|gehen|bewegung|aktivität\p{L}*|schritte|verbrannt\p{L}*|verbrennung|minus|min|minuten|std|stunden?|km|beim|durch|abzüglich)$/iu;
const isBurned = (l) => { const w = named(l.replace(/(?:[:=(~≈]|\s-)?\s*(?:ca\.?\s*)?-?\d[\d.,]*\s*(?:kcal|kalorien).*$/iu, '')); return w.length > 0 && w.every((x) => BURNED.test(x)) && !w.every((x) => /^(?:min|minuten|std|stunden?|km|beim|durch|rad|gehen)$/iu.test(x)); };
const BALANCE = /^[^\p{L}\d]*(?:netto|bilanz|saldo|kalorienbilanz|kaloriendefizit|defizit|überschuss)(?!\p{L})/iu;

/** Alle Kalorienzahlen im Text: mit Einheit, hinter „Kalorien“ oder in einer Kalorien-Spalte. */
function energies(text) {
  const out = [];
  let col = -1;
  for (const l of commaTable(text.split('\n'))) {
    const cells = l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/[|\t;]/);
    if (cells.length > 1 && !/\d/.test(l) && /\p{L}/u.test(l)) col = cells.findIndex((c) => tokenize(c).some((x) => x.key === 'kcal'));
    const found = new Map();
    const add = (s, at) => { const v = parseKcal(s); if (v > 0) found.set(at, v); };
    for (const m of l.matchAll(/(\d+(?:[.,]\d+)*)\s*(?:kcal|kalorien|calories)(?!\p{L})/giu)) add(m[1], m.index);
    const words = tokenize(l);
    words.forEach((x, i) => { const y = words[i + 1]; if (x.key === 'kcal' && y && y.t === 'num' && !/\d\s*$/.test(l.slice(0, x.at))) add(y.s, y.at); });
    if (col >= 0 && cells.length > col && cells.length > 1 && !found.size) { const m = /\d+(?:[.,]\d+)*/.exec(cells[col]); if (m) add(m[0], l.indexOf(cells[col]) + m.index); }
    let from = 0;
    for (const [at, v] of [...found].sort((a, b) => a[0] - b[0])) {
      out.push({ v: Math.round(v), name: cells.length > 1 && col >= 0 ? cells.find((c, i) => i !== col && named(c).length) || '' : l.slice(from, at), line: l });
      from = at + /^[\d.,]+(?:\s*(?:kcal|kalorien|calories))?/i.exec(l.slice(at))[0].length;
    }
  }
  return out;
}
const thousands = (v) => String(v).replace(/\B(?=(?:\d{3})+$)/g, '.');

/** Letzte Stufe für jeden Weg: Jede Kalorienzahl ist gezählt, als Teil oder Summe erkannt oder steht im Hinweis. */
function audit(text, { known = [], ...hit }) {
  const tally = (list) => { const m = new Map(); for (const v of list) m.set(v, (m.get(v) || 0) + 1); return m; };
  const total = Math.round(hit.vals.kcal || 0);
  const used = tally(known.slice(1));                                         // known[0] ist das Ergebnis selbst
  const said = tally([...hit.note.matchAll(/\u00a0(\d[\d.]*)|(\d[\d.]*)\u00a0kcal/g)].map((m) => Number((m[1] || m[2]).replace(/\./g, ''))));
  const free = (v) => Math.max(used.get(v) || 0, said.get(v) || 0);
  const title = new Set(named(hit.name || '').map((w) => w.toLowerCase()));
  const count = new Map();
  let first = true;
  const missed = energies(text).filter(({ v, name, line }) => {
    if (v === total && !free(v)) {                                            // dieselbe Zahl noch einmal: nur melden, wenn ein anderes Essen davorsteht
      const words = named(name).map((w) => w.toLowerCase());
      const again = !first && words.length && words.length < 4 && !TOTAL.test(name) && !PER.test(line) && !RESULT.test(line) && !levelOf({ name }) && !words.some((w) => title.has(w));
      first = false;
      return again;
    }
    if (v === total) return false;
    count.set(v, (count.get(v) || 0) + 1);
    return count.get(v) > free(v);
  });
  if (!missed.length) return hit;
  const label = (x) => (/(?:pro|je|per)\s*100\s*(?:g|ml)|^[^\p{L}\d]*100\s*g/iu.test(x.line) ? 'pro 100 g' : cleanName(x.name.replace(/\([^)]*\)|\d[\d.,]*\s*kj(?!\p{L})|[()]/giu, ' ')).slice(0, 34));
  const list = missed.map((x) => `${label(x)}\u00a0${thousands(x.v)}`.trim());
  return { ...hit, note: [hit.note, `Auch im Text, nicht mitgezählt: ${list.join(', ')}.`].filter(Boolean).join('\n') };
}

/** Wie parseNutriText, dazu im Klartext, wie gerechnet wurde: { note, alt? } mit alt = alles zusammengezählt. */
export function readNutriText(input) {
  const { text, seen, done } = multiply(String(input || ''));
  const clean = normalize(text);
  const lines = clean.split('\n');
  const kcal = lines.filter((l) => /\d\s*(?:kcal|kalorien)/i.test(l));
  const minus = kcal.filter((l) => MINUS.test(l) || isBurned(l));
  const off = minus.length && minus.length < kcal.length ? lines.filter((l) => minus.includes(l) || (BALANCE.test(l) && kcal.includes(l))) : [];
  const read = off.length ? interpret(lines.filter((l) => !off.includes(l)).join('\n')) : null;
  const found = read || interpret(clean);
  if (!found) return null;
  const burned = read ? `Nicht verrechnet: ${off.flatMap((l) => energies(l)).map((x) => `${cleanName(x.name)}\u00a0${thousands(x.v)}`.trim()).join(', ')}.` : '';
  const { known, ...hit } = applyAmount(clean, { ...found, note: [seen.join(' '), found.note, burned].filter(Boolean).join('\n') }, done, String(input || ''));
  return audit(clean, { ...hit, known });
}

const normalize = (input) => tidyLines(splitItems(joinPairs(midRange(expandShort(unify(String(input || '').replace(/\s*\([^()\n]*\d\s*%[^()\n]*(?:ziel|bedarf|tag|RDA|NRV|empf)[^()\n]*\)/gi, '').replace(/\s+(?:je|à)\s+\d[^=\n]*=\s*(?=\d[^\n]*kcal)/gi, ': ').replace(/gesamt-?(?=(?:fett|eiweiß|eiweiss|protein|kohlenhydrate|ballaststoffe)(?!\p{L}))/giu, '').replace(/(?:\d[\d.,]*\s*(?:kcal|g)?\s*\+\s*)+\d[\d.,]*\s*(?:kcal|g)?\s*=\s*(?=\d)/gi, '').normalize('NFC').replace(/(^|[^\d.,])([1-9])[ \u00a0](?=\d{3}\s*kcal)/gi, '$1$2').replace(/\r\n?/g, '\n').replace(/(\d)[\u202f\u2009](?=\d{3}(?!\d))/g, '$1').trim()))))));

function interpret(text) {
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
    const grouped = groupSums(rows.map((x) => ({ ...x, total: TOTAL.test(x.name) })));
    const hit = grouped && fromGroups(grouped, 0);
    if (hit) return { name: cleanName(head || hit.name || ''), vals: hit.vals, ...explain(hit, text) };
    const total = rows.find((x) => TOTAL.test(x.name));
    const parts = rows.filter((x) => !TOTAL.test(x.name));
    const vals = total ? total.vals : sum(parts.map((x) => x.vals));
    if (vals && vals.kcal > 0) return { name: cleanName(head), vals, ...explain({ vals, how: total ? 'total' : 'sum', parts }, text) };
  }
  // „Du hast heute noch 650 kcal übrig“ neben dem Essen: nur das Essen lesen
  const talk = lines.filter((l) => BUDGET.test(l) && !tokenize(l).some((x) => x.t === 'label' && x.key !== 'kcal'));
  const food = lines.filter((l) => !talk.includes(l));
  if (talk.length && food.some((l) => /\d\s*kcal/i.test(l))) {
    const hit = interpret(food.join('\n'));
    const seen = talk.flatMap((l) => l.match(/\d[\d.]*(?=\s*kcal)/gi) || []);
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
