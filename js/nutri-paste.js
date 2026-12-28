/* ==========================================================================
   ERNÄHRUNG: NÄHRWERTE AUS TEXT / ZWISCHENABLAGE LESEN
   ========================================================================== */

import { parseKcal, parseNum } from './utils.js';

const ORDER = ['kcal', 'carbs', 'protein', 'fat', 'fiber'];
const MAX = { kcal: 9000, carbs: 1000, protein: 1000, fat: 1000, fiber: 1000 };
const LABELS = {
  kalorien: 'kcal', kcal: 'kcal', kilokalorien: 'kcal', calories: 'kcal', energie: 'kcal', brennwert: 'kcal',
  kohlenhydrate: 'carbs', kohlenhydr: 'carbs', kohlenhydrat: 'carbs', kh: 'carbs', carbs: 'carbs', carbohydrates: 'carbs',
  eiweiß: 'protein', eiweiss: 'protein', ew: 'protein', protein: 'protein', proteine: 'protein',
  fett: 'fat', fette: 'fat', fat: 'fat',
  ballaststoffe: 'fiber', ballaststoff: 'fiber', fiber: 'fiber', fibre: 'fiber'
};
const labelOf = (word) => (Object.hasOwn(LABELS, word.toLowerCase()) ? LABELS[word.toLowerCase()] : '');
const toNum = (key, s) => (key === 'kcal' ? parseKcal(s) : parseNum(s));

/** Text in Wörter, Zahlen und Trenner zerlegen. Kommas zwischen Ziffern gehören zur Zahl. */
function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(/(\p{L}+)|(\d+(?:[.,]\d+)*)|([\n;|\t,])/gu)) {
    const end = m.index + m[0].length;
    if (m[3]) { out.push({ t: 'sep', at: m.index, end }); continue; }
    if (m[1]) {
      const key = labelOf(m[1]);
      out.push({ t: key ? 'label' : 'word', key, s: m[1].toLowerCase(), at: m.index, end, colon: /^[\s*_)]*[:=]/.test(text.slice(end)) });
      continue;
    }
    // Bezugsgrößen und andere Einheiten sind keine Nährwerte: „pro 100 g“, „5230 kJ“, „250 ml“
    const prev = out[out.length - 1];
    if (/^\s*(kj|mg|ml|%)/i.test(text.slice(end)) || (prev && prev.t === 'word' && /^(pro|je|per)$/.test(prev.s))) continue;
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
  return /\p{L}/u.test(name) && !labelOf(name) && !/^nährwerte?(?!\p{L})/iu.test(name) ? name.slice(0, 80).trim() : '';
}

/* ---------- Rezepte: mehrere Zutaten, dazu oft eine Summe ----------------------
   Vorsichtig: Nur wenn der Text klar Zutaten auflistet, wird gerechnet. Sonst bleibt es bei der einfachen Lesart unten. */
// „total“ nur vorn oder vor dem Doppelpunkt: „Fage Total 0 %“ ist ein Joghurt
const TOTAL = /(?:^|[^\p{L}])(?:gesamt|gesamte[nrs]?|insgesamt|summe|gesamtsumme|tagessumme|tagesgesamt|zusammen|zusammenfassung|ergeben|gesamt(?:nähr)?werte|gesamt(?:kalorien|aufnahme|energie|brennwert))(?!\p{L})|^[^\p{L}]*total(?!\p{L})|[^\p{L}]total[\s*]*:|^\s*=/iu;
const PER = /^[^\p{L}]*(?:nährwerte?\s+)?(?:(?:pro|je|per)(?!\p{L})|portion(?=\s*(?:[\d(:=]|$)))/iu;
// Was eine Portion hat, ist das, was gegessen wird; „pro 100 g“ nicht
const PORTION = /^[^\p{L}\d]*(?:nährwerte?\s+)?\(?(?:(?:pro|je|per)\s+(?:1\s+|eine\s+)?(?:portion|person)(?!\p{L})|(?:1|eine)\s+portion\s*(?:\([^)]*\)\s*)?[:=])/iu;
// Sätze und Angaben neben dem Essen: „Mit Käse eher 950 kcal“, „Tagesziel: 2.600 kcal“
const ASIDE = /bedarf|(?:^|[^\p{L}])(?:tages)?ziel|(?:^|[^\p{L}])rest(?!\p{L})|übrig|spar(?:st|t|en)|verbrauch|verbrenn|variante|version|option|alternativ/iu;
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
    keys.forEach((k, i) => { const m = k && !(k in vals) && /\d+(?:[.,]\d+)*/.exec(c[i] || ''); if (m) vals[k] = toNum(k, m[0]); });
    if (Object.keys(vals).length) rows.push({ vals, name: c[0], total: TOTAL.test(c[0]) });
  }
  const total = rows.find((r) => r.total);
  const parts = rows.filter((r) => !r.total).map((r) => r.vals);
  if (!rows.length) return null;
  const vals = total ? fill(total.vals, parts) : sum(parts);
  return vals && { vals, at, name: rows.length === 1 && !total ? rows[0].name : '' };
}
const SHORT_KEY = { P: 'protein', E: 'protein', F: 'fat', K: 'carbs', C: 'carbs' };

/** Wörter, die etwas benennen (keine Einheit, kein „Kalorien“). */
const named = (s) => (s.match(/\p{L}+/gu) || []).filter((w) => !NO_NAME.test(w) && !labelOf(w));
// Überschriften, die keine Zutat sind: „Eine Portion enthält“, „Ganze Packung“
const SECTION_NO = /(?:^|[^\p{L}])(?:pro|je|per|\p{L}*portion\p{L}*|\p{L}*packung|enth[aä]lt\p{L}*|nährwert\p{L}*|\p{L}*schätzung|makros)(?!\p{L})/iu;

/** Eine Zeile einordnen: Zutat, Summe, Angabe ohne Namen („Kalorien: 650“) oder nichts davon. */
function readLine(l) {
  if (PER.test(l) || PORTION.test(l)) return { kind: 'per' };
  if (ASIDE.test(l)) return { kind: 'aside' };
  if (ASIDE_START.test(l) && !RESULT.test(l)) {
    // „Das Gericht hat etwa 480 kcal“ zählt nur, wenn es zur Summe der Zutaten passt
    const said = /^[^\p{L}]*(?:das|dies\p{L}*|damit|die|der|so|also|du|hier)(?!\p{L})/iu.test(l) && parseLabels(l, tokenize(l));
    return { kind: 'aside', said: said ? said.vals : null };
  }
  if (!/\d/.test(l.replace(/\([^)]*\)/g, ''))) return { kind: TOTAL.test(l) && named(l.replace(/\([^)]*\)/g, '')).filter((w) => !FILLER.test(w)).length < 2 ? 'head' : 'text' };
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
    : words.length <= 3 ? { kind: 'item', vals: hit.vals, name: hit.name } : { kind: 'text', said: hit.vals };
}

/** Einrückung einer Zeile: ohne Zeichen, dann „1.“, dann „-“; Leerzeichen davor zählen dazu. */
const depth = (l) => /^\s*/.exec(l)[0].length * 3 + (/^\s*[-–•*+]\s/.test(l) ? 2 : /^\s*\d+[.)]\s/.test(l) ? 1 : 0);
const near = (all, parts, low = 0.9) => parts.length > 1 && all > 0 && sum(parts) && sum(parts).kcal >= all * low && sum(parts).kcal <= all * 1.1;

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
    if (!i && !under.length && items.length > 2) {                             // alles gleich weit links: Leerzeile dahinter oder nur oben Makros
      const gap = (k) => lines.slice(items[k].at + 1, items[k + 1].at).some((l) => !/\d/.test(l));
      const macros = (v) => Object.keys(v).length > 1;
      if ((gap(0) && !items.slice(1, -1).some((y, k) => gap(k + 1))) || (macros(x.vals) && !items.slice(1).some((y) => macros(y.vals)))) { under = items.slice(1); low = 0.9; }
    }
    if (near(x.vals.kcal, under.map((y) => y.vals), low)) { out.push({ ...x, vals: fill(x.vals, under.map((y) => y.vals)), whole: true }); i += under.length; } else out.push(x);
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
    if (names[i]) { x.kind = 'item'; x.section = true; under.forEach((u) => { u.kind = 'used'; }); }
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
  if (!items.length) return null;
  const start = (at) => Math.min(at, items[0].at);
  const portion = info.findIndex((x, i) => x.kind === 'per' && PORTION.test(lines[i]) && block(i));
  const total = info.findIndex((x) => x.kind === 'total');
  const head = info.findIndex((x, i) => x.kind === 'head' && block(i));       // „Gesamt:“ als Überschrift, Werte darunter
  if (portion >= 0 && (portion < items[0].at || (total < 0 && head < 0))) return { vals: block(portion), at: start(portion) };
  // „Chicken Bowl“ mit eigenen Werten, darunter höchstens noch die Aufschlüsselung: Es gelten die Werte des Gerichts
  if (items[0].section && !items.some((x, i) => i && x.section)) {
    const all = head >= 0 ? block(head).kcal : total >= 0 ? info[total].vals.kcal : items[0].vals.kcal;
    if (items.length === 1 || Math.abs(all - items[0].vals.kcal) <= Math.max(2, all * 0.05)) return null;
  }
  if (head >= 0) return { vals: fill(block(head), parts), at: start(head) };
  if (total >= 0) return { vals: fill({ ...block(total), ...info[total].vals }, parts), at: start(total) };
  const said = info.findIndex((x) => x.said && near(x.said.kcal, parts));       // ein ganzer Satz nennt die Summe
  if (said >= 0) return { vals: fill({ ...block(said), ...info[said].said }, parts), at: start(said) };
  if (items.length === 1 && items[0].whole) {
    const under = info.findIndex((x, i) => i > items[0].at && x.kind === 'macros');
    return { vals: { ...(under >= 0 ? info[under].vals : {}), ...items[0].vals }, at: items[0].at, name: items[0].name.replace(/\s+(?:hat|haben|hatte|enthält|enthalten|liefert|ist|sind)[\s*:]*(?:(?:ca|circa|etwa|ungefähr|rund)\.?|[~≈])?[\s*]*$/i, '') };
  }
  if (items.length < 2) return null;
  const bare = info.findIndex((x, i) => x.kind === 'bare' && !info.slice(0, i).some((y) => y.kind === 'per'));
  if (bare >= 0) {
    let from = bare;
    while (from > 0 && info[from - 1].kind === 'macros') from--;
    const vals = block(from);
    if (vals) return { vals: fill(vals, parts), at: start(from) };
  }
  // Erste Zeile nennt das ganze Gericht: „Hähnchen mit Reis (ca. 425 kcal)“, darunter die Zutaten
  if (items.length > 2 && items[0].at === 0 && !depth(lines[0])) {
    const rest = sum(parts.slice(1));
    if (rest && Math.abs(rest.kcal - parts[0].kcal) <= Math.max(2, rest.kcal * 0.01)) return { vals: fill(parts[0], parts.slice(1)), at: 0, name: items[0].name };
  }
  const vals = sum(parts);
  return vals && { vals, at: items[0].at };
}

/** „1.250–1.450 kcal“, „30 bis 40 g Eiweiß“: Es zählt die Mitte. */
function midRange(text) {
  const mid = (key, a, b) => {
    const [x, y] = [toNum(key, a), toNum(key, b)];
    if (x === null || y === null || !(y > x) || y > x * 2) return null;
    return key === 'kcal' ? String(Math.round((x + y) / 2)) : String(Math.round((x + y) * 5) / 10).replace('.', ',');
  };
  return text.replace(/(^|[^\d.,–-])(\d[\d.,]*)\s*(?:kcal|g)?\s*(?:[–-]|bis)\s*(\d[\d.,]*)(?=\s*(kcal|g)(?!\p{L}))/giu, (all, pre, a, b, unit, at, whole) => {
    const kcal = unit.toLowerCase() === 'kcal';
    const label = (t) => /(\p{L}+)$/u.exec(t.replace(/[\s:=*~≈]+$|[\s:=*~≈]*(?:ca|circa|etwa)\.?\s*[~≈]?$/giu, ''));
    const before = label(whole.slice(0, at + pre.length));
    const after = /^\s*g\s+(\p{L}+)/iu.exec(whole.slice(at + all.length));
    if (!kcal && !(before && labelOf(before[1])) && !(after && labelOf(after[1]))) return all;    // „Reis (150–200 g)“ ist eine Menge
    const m = mid(kcal ? 'kcal' : 'fat', a, b);
    return m === null ? all : pre + m;
  });
}

/**
 * Liest einen Eintrag aus Text. Rückgabe: { name, vals: { kcal?, carbs?, protein?, fat?, fiber? } } oder null.
 * Nicht genannte Nährwerte fehlen in vals (gelten als 0).
 */
export function parseNutriText(input) {
  const text = midRange(expandShort(String(input || '').replace(/gesamt-?(?=(?:fett|eiweiß|eiweiss|protein|kohlenhydrate|ballaststoffe)(?!\p{L}))/giu, '').replace(/(?:\d[\d.,]*\s*(?:kcal|g)?\s*\+\s*)+\d[\d.,]*\s*(?:kcal|g)?\s*=\s*(?=\d)/gi, '').normalize('NFC').replace(/(^|[^\d.,])([1-9])[ \u00a0](?=\d{3}\s*kcal)/gi, '$1$2').replace(/\r\n?/g, '\n').replace(/(\d)[\u202f\u2009](?=\d{3}(?!\d))/g, '$1').trim()));
  if (!text) return null;
  const lines = text.split('\n');
  const recipe = lines.length > 1 ? parseRecipe(lines) : null;
  if (recipe && Object.values(recipe.vals).some((v) => v > 0)) {
    const title = lines.slice(0, recipe.at).find((l) => cleanName(l) && !PER.test(l) && !/^[^\p{L}]*(?:zutaten|zubereitung|nährwerte?)(?!\p{L})/iu.test(l));
    return { name: cleanName((recipe.name || title || '').replace(/\s*\((?:[^)]*kcal[^)]*\)|\s*ca\.?\s*$)/i, '')), vals: recipe.vals };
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
  return { name: rest ? hit.name : cleanName(hit.name), vals: hit.vals };
}
