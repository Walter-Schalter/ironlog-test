/* Gewichtstrend: Niveau und Tempo gemeinsam aus allen Wiegungen geschätzt. Reine Rechnung, keine Oberfläche.
   Modell („lokaler linearer Trend“, Kalman-Filter mit Rückwärtsglättung nach Rauch, Tung und Striebel):
   Das wahre Gewicht ändert sich mit einem Tempo, das sich selbst nur langsam ändert; jede Wiegung liegt zufällig daneben
   (Wasser, Mageninhalt, Uhrzeit). Dadurch läuft der Trend nicht hinterher, unregelmäßiges Wiegen stört nicht, und die
   Unsicherheit des Tempos ergibt sich mit. Vergleich mit den alten Verfahren: docs/umbau/RECHNUNGEN.md */

export const TREND = {
  noiseKg: 0.45,       // übliche Streuung einer Wiegung, wird an die eigenen Werte angepasst …
  noiseMin: 0.25,      // … innerhalb dieser Grenzen
  noiseMax: 1,
  levelStep: 0.03,     // Eigenbewegung des Gewichts je Tag (kg)
  rateStep: 0.007,     // Änderung des Tempos je Tag (kg/Tag)
  rateStart: 0.15,     // Unsicherheit des Tempos bei der ersten Wiegung (kg/Tag)
  outlier: 2           // ab so vielen Standardabweichungen zählt eine Wiegung weniger
};

function run(pts, noise) {
  const r2 = noise * noise;
  const ql = TREND.levelStep * TREND.levelStep;
  const qr = TREND.rateStep * TREND.rateStep;
  // Tippfehler gleich bei der ersten Wiegung: mit dem mittleren der ersten Werte starten
  const mid = pts.slice(0, 5).map((p) => p.y).sort((a, b) => a - b)[Math.floor(Math.min(5, pts.length) / 2)];
  let m = [pts.length >= 3 && Math.abs(pts[0].y - mid) > TREND.outlier * 2 * noise ? mid : pts[0].y, 0];
  let P = [r2, 0, TREND.rateStart * TREND.rateStart];             // Varianzen: Niveau, gemeinsam, Tempo
  const steps = [{ d: 0, m, P, mp: m, Pp: P, z: 0 }];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.max(pts[i].x - pts[i - 1].x, 1e-6);
    const mp = [m[0] + m[1] * d, m[1]];
    const Pp = [P[0] + 2 * d * P[1] + d * d * P[2] + ql * d + (qr * d * d * d) / 3, P[1] + d * P[2] + (qr * d * d) / 2, P[2] + qr * d];
    const e = pts[i].y - mp[0];
    const z = e / Math.sqrt(Pp[0] + r2);
    const over = Math.abs(z) / TREND.outlier;
    const before = steps[i - 1].z;
    const again = Math.abs(before) > 1 && before * z > 0 && Math.abs(z) < 4 * Math.abs(before);   // zweimal ähnlich weit in dieselbe Richtung: das ist kein Zufall
    const s = Pp[0] + r2 * (over > 1 && !again ? over * over : 1);   // einzelner Ausreißer: Messung gilt als ungenauer
    const k = [Pp[0] / s, Pp[1] / s];
    m = [mp[0] + k[0] * e, mp[1] + k[1] * e];
    P = [Pp[0] - k[0] * Pp[0], Pp[1] - k[0] * Pp[1], Pp[2] - k[1] * Pp[1]];
    steps.push({ d, m, P, mp, Pp, z });
  }
  return steps;
}

/**
 * points: [{ x: Tag, y: kg }] zeitlich sortiert, je Tag höchstens einer.
 * Rückgabe: { level, rate (kg/Tag), rateSe, noise, curve: [kg je Punkt] } am letzten Punkt; null ohne Punkte.
 */
export function fitTrend(points) {
  if (!points.length) return null;
  let noise = TREND.noiseKg;
  let steps = run(points, noise);
  if (points.length >= 8) {
    // Streuung der eigenen Wiegungen: typische Abweichung von der Vorhersage (Median, damit Ausreißer nicht zählen)
    for (let k = 0; k < 2; k++) {
      const z = steps.slice(2).map((s) => Math.abs(s.z)).sort((a, b) => a - b);
      const scale = z[Math.floor(z.length / 2)] / 0.6745;
      const trust = Math.min(1, z.length / 30);                    // wenige Werte: näher am üblichen Wert bleiben
      noise = Math.min(TREND.noiseMax, Math.max(TREND.noiseMin, noise * Math.pow(scale || 0.1, trust)));
      steps = run(points, noise);
    }
  }
  const last = steps[steps.length - 1];
  const curve = new Array(points.length);
  let ms = last.m;
  curve[points.length - 1] = ms[0];
  for (let i = points.length - 2; i >= 0; i--) {                    // rückwärts glätten: auch frühere Punkte kennen, was danach kam
    const { m, P } = steps[i];
    const { d, mp, Pp } = steps[i + 1];
    const det = Pp[0] * Pp[2] - Pp[1] * Pp[1];
    const a = P[0] + d * P[1];                                      // P · Fᵀ
    const b = P[1] + d * P[2];
    const g00 = (a * Pp[2] - P[1] * Pp[1]) / det;
    const g01 = (P[1] * Pp[0] - a * Pp[1]) / det;
    const g10 = (b * Pp[2] - P[2] * Pp[1]) / det;
    const g11 = (P[2] * Pp[0] - b * Pp[1]) / det;
    const dl = ms[0] - mp[0];
    const dr = ms[1] - mp[1];
    ms = [m[0] + g00 * dl + g01 * dr, m[1] + g10 * dl + g11 * dr];
    curve[i] = ms[0];
  }
  return { level: last.m[0], rate: last.m[1], rateSe: Math.sqrt(last.P[2]), noise, curve };
}
