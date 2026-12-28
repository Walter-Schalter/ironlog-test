/* Fortschritt: Kraftentwicklung je Übung, Übersicht und Regelmäßigkeit. Reine Rechnung, keine Oberfläche. */

import { addDays, dayIndex, meanOf } from './utils.js';
import { splitWeekdays } from './workout-math.js';

export const STRENGTH = {
  window: 28,      // Tage je Vergleichszeitraum
  best: 2,         // so viele beste Einheiten zählen je Zeitraum (ein einzelner Ausreißer entscheidet nicht)
  minCount: 2,     // so viele Einheiten braucht jede Seite, sonst gibt es kein Urteil
  minPct: 2.5      // darunter gilt „gleich geblieben“ (wie im Wochenvergleich)
};

/**
 * Kraftentwicklung an einem Gerät: Ø der zwei besten Einheiten (geschätztes 1RM) der letzten vier Wochen gegen die vier
 * Wochen davor. Beide Seiten nehmen gleich viele Einheiten (die jüngsten): Wer öfter trainiert, hätte sonst schon durch
 * Zufall das höhere Beste, wer nach dem Urlaub einmal da war, das niedrigere. Fehlt der ältere Zeitraum, zählen die vier Wochen vor der letzten Einheit davor (höchstens 16 Wochen her).
 * state: up | same | down | new (kein Vergleich) | noload (nie eine Last eingetragen) | idle (seit über vier Wochen nicht trainiert)
 */
export function strengthTrend(points, today) {
  const pts = points.filter((p) => p.date <= today);
  const last = pts[pts.length - 1] || null;
  const out = { state: 'new', pct: null, cur: null, prev: null, last, since: null, until: null };
  if (!last) return out;
  const from = addDays(today, -(STRENGTH.window - 1));
  if (last.date < from) return { ...out, state: 'idle' };
  const top = (list, n = list.length) => meanOf(list.slice(-n).map((p) => p.e1rm).sort((a, b) => b - a).slice(0, STRENGTH.best));
  const older = pts.filter((p) => p.date < from);
  const now = pts.filter((p) => p.date >= from);
  out.cur = top(now);
  const ref = older[older.length - 1];
  if (!ref || dayIndex(today) - dayIndex(ref.date) > 112) return out;
  const refTo = ref.date;
  const refFrom = addDays(refTo, -(STRENGTH.window - 1));
  const base = older.filter((p) => p.date >= refFrom);
  const n = Math.min(now.length, base.length);
  if (n < STRENGTH.minCount) return out;
  out.cur = top(now, n);
  out.prev = top(base, n);
  out.since = base[0].date;
  out.until = refTo;
  if (!(out.prev > 0)) return out.cur > 0 ? out : { ...out, state: 'noload' };
  out.pct = Math.round(((out.cur - out.prev) / out.prev) * 1000) / 10;
  out.state = out.pct >= STRENGTH.minPct ? 'up' : out.pct <= -STRENGTH.minPct ? 'down' : 'same';
  return out;
}

/** Das Gerät, um das es geht: zuletzt benutzt; bei Gleichstand das mit mehr Einheiten. */
export function mainGroup(groups) {
  const t = (g) => g.points[g.points.length - 1].t;
  return groups.slice().sort((a, b) => t(b) - t(a) || b.points.length - a.points.length)[0] || null;
}

/** So viele Trainings sind je Woche geplant (Tage im Plan mit Übungen; mehrere Wochentage zählen mehrfach). */
export function plannedPerWeek(splits) {
  return (splits || []).filter((s) => !s.isRest && s.items && s.items.length).reduce((n, s) => n + (splitWeekdays(s).size || 1), 0);
}
