/* Teil-Import Ernährung & Körper (reine Logik). */

import { pad2, toIso, isValidIso, parseNum, parseKcal, uid } from './utils.js';
import { parseJsonLenient } from './backup.js';
import { normFood, normNutriEntry, normGoalList, entryValues } from './nutrition-logic.js';
import {
  WEIGHT_MIN, WEIGHT_MAX, normWeight, mergeCheckins, normWeightList, normWeightGoals, normBodyProfile
} from './body-logic.js';

/* ---------- Teil-Import Ernährung & Körper (reine Logik, getestet in tests/) -------------
   Liest: IRONLOG-Backups (nur der Ernährungs-/Körperteil), JSON-Arrays mit Einträgen oder Gewichten und
   CSV-Dateien (Samsung Health: nutrition, food_intake, weight – oder eigene Tabellen mit Spaltenköpfen).
   Vorhandene Daten bleiben; Doppeltes wird erkannt und übersprungen.
   ------------------------------------------------------------------------------------------ */

/** CSV → Zeilen (Trennzeichen , ; oder Tab automatisch; Anführungszeichen und Zeilenumbrüche in Feldern). */
export function parseCsv(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const firstLines = src.split(/\r?\n/).slice(0, 3).join('\n');
  const count = (ch) => (firstLines.match(new RegExp(ch === '\t' ? '\t' : `\\${ch}`, 'g')) || []).length;
  const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === '') q = true;           // Anführungszeichen öffnen nur am Feldanfang (12" Pizza bleibt Text)
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  rows.delim = delim;
  return rows;
}

const IMPORT_FIELDS = {
  date: ['start_time', 'date', 'datum', 'day_time', 'create_time', 'time_stamp', 'timestamp', 'tag'],
  time: ['uhrzeit', 'clock', 'time'],
  offset: ['time_offset', 'offset'],
  name: ['name', 'food_name', 'title', 'lebensmittel', 'produkt', 'description'],
  meal: ['meal_type', 'mahlzeit', 'meal'],
  kcal: ['calorie', 'calories', 'kcal', 'energy', 'kalorien', 'energie'],
  carbs: ['carbohydrate', 'carbohydrates', 'carbs', 'kohlenhydrate', 'kh'],
  protein: ['protein', 'proteins', 'eiweiss', 'eiweiß'],
  fat: ['total_fat', 'fat', 'fett'],
  fiber: ['dietary_fiber', 'fiber', 'fibre', 'ballaststoffe'],
  grams: ['grams', 'gramm', 'menge', 'amount'],
  unit: ['unit', 'einheit'],
  kg: ['weight', 'gewicht', 'kg', 'body_weight'],
  note: ['comment', 'notiz', 'note']
};
const SAMSUNG_MEALS = { 100001: 'Frühstück', 100002: 'Mittagessen', 100003: 'Abendessen', 100004: 'Snack (vormittags)', 100005: 'Snack (nachmittags)', 100006: 'Snack (abends)' };

/** Spaltenname → Feld. Samsung-Präfixe wie „com.samsung.health.nutrition.calorie“ werden abgeschnitten. */
const headerKey = (header) => {
  const h = String(header || '').trim().toLowerCase().replace(/^.*\./, '');
  // „Eiweiß (g)“, „Kalorien [kcal]“: Einheit weg. „Gewicht (g)“ bleibt stehen, das ist die Portion und nicht das Körpergewicht.
  const unit = /\s*[([]\s*(g|kcal|kg)\s*[)\]]$/.exec(h);
  const name = unit ? h.slice(0, unit.index) : h;
  return (unit && unit[1] === 'g' && IMPORT_FIELDS.kg.includes(name) ? h : name).replace(/\s+/g, '_').replace(/[()]/g, '');
};
function importFieldOf(header) {
  const h = headerKey(header);
  for (const [field, names] of Object.entries(IMPORT_FIELDS)) {
    if (names.includes(h)) return field;
  }
  return null;
}

/**
 * Datum/Uhrzeit aus einem Zeitstempel: „2026-11-30 07:45:00.000“, ISO mit Z, „30.11.2026 07:45“, Unix-ms.
 * Samsung speichert UTC plus Spalte time_offset („UTC+0100“) → wird in Ortszeit umgerechnet.
 */
export function importDateTime(rawDate, rawTime = '', rawOffset = '') {
  const v = String(rawDate || '').trim();
  if (!v) return null;
  let y, mo, d, hh = 12, mi = 0;
  let m;
  if (/^\d{12,13}$/.test(v)) {
    const dt = new Date(Number(v));
    return { date: toIso(dt), time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}` };
  } else if ((m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/))) {
    [, y, mo, d] = m; if (m[4] !== undefined) { hh = +m[4]; mi = +m[5]; }
    if (/Z$|[+-]\d{2}:?\d{2}$/.test(v)) {                  // echter Zeitstempel mit Zone → Ortszeit
      const dt = new Date(v.replace(' ', 'T'));
      if (!Number.isNaN(dt.getTime())) return { date: toIso(dt), time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}` };
    }
  } else if ((m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/))) {
    [, d, mo, y] = m; if (m[4] !== undefined) { hh = +m[4]; mi = +m[5]; }
  } else return null;
  const tm = String(rawTime || '').match(/^(\d{1,2}):(\d{2})/);
  if (tm) { hh = +tm[1]; mi = +tm[2]; }
  const off = String(rawOffset || '').match(/([+-])(\d{2}):?(\d{2})/);
  if (!isValidIso(`${y}-${pad2(+mo)}-${pad2(+d)}`) || hh > 23 || mi > 59) return null;    // z. B. 31.02. ablehnen statt überrollen
  let dt = new Date(Date.UTC(+y, +mo - 1, +d, hh, mi));
  if (off) {
    // Wert war UTC → Ortszeit laut Offset der Aufnahme
    const sign = off[1] === '-' ? -1 : 1;
    dt = new Date(dt.getTime() + sign * ((+off[2]) * 60 + (+off[3])) * 60000);
  }
  const iso = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  if (!isValidIso(iso)) return null;
  return { date: iso, time: `${pad2(dt.getUTCHours())}:${pad2(dt.getUTCMinutes())}` };
}

/** Ein Datensatz (Objekt mit beliebigen Feldnamen) → Ernährungseintrag oder Check-in. */
function importRecord(rec, opts = {}) {
  // Je Feld gewinnt die Spalte mit dem besten Namen (Reihenfolge in IMPORT_FIELDS), z. B. start_time vor create_time
  const f = {};
  const rank = {};
  for (const [k, v] of Object.entries(rec || {})) {
    const field = importFieldOf(k);
    if (!field || v === undefined || v === null || String(v).trim() === '') continue;
    const r = IMPORT_FIELDS[field].indexOf(headerKey(k));
    if (rank[field] === undefined || r < rank[field]) { f[field] = v; rank[field] = r; }
  }
  // IRONLOG-eigene Felder direkt übernehmen
  if (rec && rec.per100 && typeof rec.per100 === 'object' && rec.grams !== undefined) {
    const e = normNutriEntry({ ...rec, id: rec.id || uid('ne'), createdAt: rec.createdAt || Date.now() });
    return e ? { type: 'entry', value: e } : null;
  }
  const when = importDateTime(f.date, f.time, f.offset);
  if (!when) return null;
  const num = (v) => { const n = parseNum(v); return n === null || n < 0 ? null : n; };
  // Tabellen mit „;“ stammen aus deutschem Excel: „2.100“ kcal ist dort ein Tausenderpunkt
  const kcal = num(opts.deNumbers ? parseKcal(typeof f.kcal === 'string' ? f.kcal : String(f.kcal === undefined ? '' : f.kcal)) : f.kcal);
  const vals = { kcal: kcal || 0, carbs: num(f.carbs) || 0, protein: num(f.protein) || 0, fat: num(f.fat) || 0, fiber: num(f.fiber) || 0 };
  const hasFood = kcal !== null && (kcal > 0 || vals.protein > 0 || vals.carbs > 0 || vals.fat > 0);
  const kg = num(f.kg);
  if (!hasFood && kg !== null && kg >= WEIGHT_MIN && kg <= WEIGHT_MAX) {
    // Mehrere Wägungen am selben Tag: unabhängig von der Zeilenreihenfolge zählt die früheste (morgens)
    const [hh, mi] = String(when.time || '00:00').split(':').map(Number);
    const c = normWeight({ id: uid('bw'), date: when.date, kg, note: f.note || '', createdAt: 1440 - ((hh || 0) * 60 + (mi || 0)) });
    return c ? { type: 'checkin', value: c } : null;
  }
  if (!hasFood) return null;
  const mealName = SAMSUNG_MEALS[String(f.meal || '').trim()] || (f.meal && !/^\d+$/.test(String(f.meal)) ? String(f.meal) : '');
  const name = String(f.name || '').trim() || mealName || 'Importiert';
  // Werte gelten für den ganzen Eintrag → wie „Schnell eintragen“ (je Portion), Gramm nur als Info
  const e = normNutriEntry({
    id: uid('ne'), date: when.date, time: when.time, createdAt: Date.now(), name: name.slice(0, 80),
    grams: 100, per100: vals, quick: true
  });
  return e ? { type: 'entry', value: e } : null;
}

/**
 * Beliebigen Import-Text lesen. Rückgabe: { ok, source, entries, foods, checkins, skipped, error }
 */
export function parseNutritionImport(text) {
  const out = { ok: false, source: '', kind: '', entries: [], foods: [], checkins: [], goals: [], profile: null, weightGoals: null, skipped: 0, error: '' };
  const t = String(text || '').trim();
  if (!t) { out.error = 'Die Datei ist leer.'; return out; }
  if (t[0] === '{' || t[0] === '[') {
    let parsed;
    try { parsed = parseJsonLenient(t); } catch (_) { out.error = 'Die Daten sind unvollständig oder beschädigt.'; return out; }
    const data = parsed && !Array.isArray(parsed) && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (data && !Array.isArray(data) && data.nutrition && typeof data.nutrition === 'object') {
      out.source = 'IRONLOG-Backup (nur Ernährung & Körper)';
      const n = data.nutrition;
      out.entries = (Array.isArray(n.entries) ? n.entries : []).map(normNutriEntry).filter(Boolean);
      out.foods = (Array.isArray(n.foods) ? n.foods : []).map(normFood).filter(Boolean);
      out.checkins = normWeightList(n.weights);
      out.goals = normGoalList(n.goals);
      out.profile = n.profile && typeof n.profile === 'object' ? normBodyProfile(n.profile) : null;
      out.weightGoals = n.weightGoals && typeof n.weightGoals === 'object' ? normWeightGoals(n.weightGoals) : null;
      out.kind = 'ironlog';
      out.skipped = (Array.isArray(n.entries) ? n.entries.length : 0) - out.entries.length;
    } else {
      const list = Array.isArray(data) ? data
        : [...(Array.isArray(data.entries) ? data.entries : []), ...(Array.isArray(data.weights) ? data.weights : []), ...(Array.isArray(data.checkins) ? data.checkins : [])];
      out.source = 'JSON-Liste';
      for (const rec of list) {
        if (rec && typeof rec === 'object' && rec.m && rec.date && rec.kg === undefined) {          // Check-in nur mit Maßen
          const c = normWeight({ ...rec, id: rec.id || uid('bw') }); if (c) { out.checkins.push(c); continue; }
        }
        const r = importRecord(rec);
        if (!r) { out.skipped++; continue; }
        if (r.type === 'entry') out.entries.push(r.value); else out.checkins.push(r.value);
      }
    }
  } else {
    let rows = parseCsv(t);
    // Samsung Health: erste Zeile ist eine Kennung („com.samsung.health.nutrition,6313007,…“)
    // (Tabellenprogramme füllen die Kennungszeile beim Speichern mit Trennzeichen auf – leere Zellen zählen nicht.)
    const delim = rows.delim;
    const first = rows[0] || [];
    if (/^com\.samsung\./i.test(String(first[0] || '').trim()) && first.filter((x) => String(x).trim() !== '').length <= 3 && !first.some((h) => importFieldOf(h) === 'date')) {
      const type = String(first[0]).trim().replace(/^com\.samsung\.(s?health)\./i, '');
      out.source = `Samsung Health (${type})`;
      out.kind = type;
      // Nur Mahlzeiten und Gewicht: Schritte, Training oder Tagesübersichten enthalten ebenfalls „calorie“ – das sind verbrannte Kalorien
      if (!/^(nutrition|food_intake|weight)$/.test(type)) {
        out.error = `Samsung-Datei „${type}“ enthält keine Mahlzeiten oder Gewichte, übersprungen. Passend sind „nutrition“, „food_intake“ und „weight“.`;
        return out;
      }
      rows = rows.slice(1);
    } else out.source = 'CSV-Tabelle';
    if (rows.length < 2) { out.error = 'Keine Datenzeilen gefunden.'; return out; }
    const head = rows[0];
    if (!head.some((h) => importFieldOf(h) === 'date')) { out.error = 'Keine Datumsspalte gefunden (z. B. „start_time“ oder „Datum“).'; return out; }
    for (const r of rows.slice(1)) {
      const rec = {};
      head.forEach((h, i) => { rec[h] = r[i]; });
      const x = importRecord(rec, { deNumbers: delim === ';' });
      if (!x) { out.skipped++; continue; }
      if (x.type === 'entry') out.entries.push(x.value); else out.checkins.push(x.value);
    }
  }
  out.checkins = normWeightList(out.checkins);
  out.ok = out.entries.length + out.foods.length + out.checkins.length > 0;
  if (!out.ok && !out.error) out.error = 'Keine verwertbaren Ernährungs- oder Gewichtsdaten gefunden.';
  return out;
}

/** Fingerabdruck eines Eintrags, um Doppeltes auch ohne gleiche ID zu erkennen. */
const entrySignature = (e) => `${e.date}|${e.time}|${String(e.name).toLowerCase()}|${Math.round(entryValues(e).kcal)}`;

/**
 * Zusammenführen ohne Überschreiben. Rückgabe: neue Listen + Zählung.
 * Einträge: neue IDs und neue Fingerabdrücke kommen dazu. Lebensmittel: nur unbekannte IDs/Barcodes.
 * Check-ins: gleiches Datum → vorhandene Werte bleiben, fehlende Felder werden ergänzt.
 */
export function mergeNutritionImport(current, incoming) {
  const ids = new Set(current.log.map((e) => e.id));
  const sigs = new Set(current.log.map(entrySignature));
  const addEntries = [];
  let dupEntries = 0;
  for (const e of incoming.entries) {
    const sig = entrySignature(e);
    if (ids.has(e.id) || sigs.has(sig)) { dupEntries++; continue; }
    ids.add(e.id);                 // gleich aussehende Einträge INNERHALB des Imports bleiben (z. B. 2× derselbe Shake)
    addEntries.push(e);
  }
  const foodIds = new Set(current.foods.map((f) => f.id));
  const codes = new Set(current.foods.map((f) => f.barcode).filter(Boolean));
  const addFoods = incoming.foods.filter((f) => !foodIds.has(f.id) && !(f.barcode && codes.has(f.barcode)));
  const byDate = new Map(current.weights.map((c) => [c.date, c]));
  const checkinIds = new Set(current.weights.map((c) => c.id));
  let newCheckins = 0;
  let filledCheckins = 0;
  for (const c of incoming.checkins) {
    const cur = byDate.get(c.date);
    if (!cur) {
      // Dieselbe ID an einem anderen Tag (Check-in wurde auf einem Gerät umdatiert): neue ID, sonst träfe Bearbeiten/Löschen beide
      const add = checkinIds.has(c.id) ? { ...c, id: uid('bw') } : c;
      checkinIds.add(add.id);
      byDate.set(c.date, add);
      newCheckins++;
      continue;
    }
    const merged = mergeCheckins(c, { ...cur, createdAt: cur.createdAt });       // vorhandene Werte gewinnen
    const sameM = (a = {}, b = {}) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
    if (merged.kg !== cur.kg || !sameM(merged.m, cur.m)) {
      byDate.set(c.date, { ...merged, id: cur.id });
      filledCheckins++;
    }
  }
  return {
    addEntries,
    addFoods,
    weights: normWeightList(Array.from(byDate.values())),
    counts: { entries: addEntries.length, dupEntries, foods: addFoods.length, newCheckins, filledCheckins }
  };
}
