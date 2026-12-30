/* Bild zum Teilen: eine Einheit als Karte (1080 × 1350 Pixel) im Stil „Glut“: Schwarz, glühende Muskeln, ein Lichtstück je Arbeitssatz. */

import { fmtDate, fmtNum } from './utils.js';
import { calcE1RM, calcSetVolume, fmtDurationShort, isWorkingSet, muscleSource, sessionPRs, shortSplitName } from './workout-math.js';
import { figureShapes } from './heatmap.js';

export const RECAP_STYLES = [
  { id: 'dark', label: 'Dunkel' },
  { id: 'light', label: 'Hell' },
  { id: 'clear', label: 'Für Fotos' }      // ohne Hintergrund, zum Auflegen auf ein eigenes Bild
];

const RECAP_ROWS = 7;

/**
 * Stellt alle Kennzahlen, Muskelanteile, PRs und Top-Übungen für eine Recap-Karte zusammen.
 */
export function buildRecapData({ session, sessions, exercises, machines, kcal = 0 }) {
  const exMap = new Map((exercises || []).map((e) => [e.id, e]));
  const machMap = new Map((machines || []).map((m) => [m.id, m]));
  const muscleSets = new Map();
  const topExercises = [];

  let totalSets = 0;
  let totalVolumeKg = 0;
  let hasPin = false;               // mit Pin-Geräten wäre „kg bewegt“ nur die halbe Wahrheit

  for (const entry of session.entries || []) {
    const ex = exMap.get(entry.exerciseId);
    const mach = machMap.get(entry.machineId);
    const unit = (mach && mach.unit) || entry.unit || 'kg';
    const cat = (muscleSource(ex, entry) || {}).category || 'Sonstiges';
    const name = (ex && ex.name) || entry.exerciseName || 'Übung';

    let entrySets = 0;
    let bestSet = null;
    let bestScore = -1;

    for (const s of entry.sets || []) {
      if (!isWorkingSet(s)) continue;
      entrySets++;
      totalSets++;
      if (unit === 'kg') totalVolumeKg += calcSetVolume(s); else hasPin = true;
      const score = calcE1RM(s.weight, s.reps, s.partials) || Number(s.reps) / 1000;      // bester Satz wie überall: geschätztes Maximum
      if (score > bestScore) { bestScore = score; bestSet = s; }
    }
    if (entrySets > 0) {
      muscleSets.set(cat, (muscleSets.get(cat) || 0) + entrySets);
      if (ex && Array.isArray(ex.secondaryCategories)) {
        for (const sec of ex.secondaryCategories) {
          if (sec && sec !== cat) muscleSets.set(sec, (muscleSets.get(sec) || 0) + entrySets * 0.5);
        }
      }
      topExercises.push({
        id: entry.exerciseId,
        name,
        sets: entrySets,
        unit,
        order: topExercises.length,
        volume: (entry.sets || []).reduce((acc, s) => acc + (isWorkingSet(s) ? calcSetVolume(s) : 0), 0),
        bestLabel: !bestSet ? `${entrySets} Sätze` : unit === 'pin' ? `Pin ${fmtNum(bestSet.weight)} × ${bestSet.reps}` : `${fmtNum(bestSet.weight)} kg × ${bestSet.reps}`
      });
    }
  }

  const muscles = Array.from(muscleSets.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, sets]) => ({ name, sets: Math.round(sets * 10) / 10 }));

  const prs = sessionPRs(sessions, session).map((p) => {
    const ex = exMap.get(p.exerciseId);
    // Gelöschte Übung: Name aus der Momentaufnahme der Einheit (wie bei den Top-Übungen)
    const snap = (session.entries || []).find((e) => e.exerciseId === p.exerciseId && e.exerciseName);
    return { ...p, name: (ex && ex.name) || (snap && snap.exerciseName) || 'Übung' };
  });

  return {
    splitTitle: shortSplitName(session.splitName),
    dateLabel: fmtDate(session.date, 'long'),
    durationLabel: session.duration > 0 ? fmtDurationShort(session.duration) : '–',
    sets: totalSets,
    exercises: topExercises.length,                                       // nur Übungen mit Arbeitssatz
    volumeKg: Math.round(totalVolumeKg),
    hasPin,
    kcal: Math.round(Number(kcal) || 0),
    prs,
    muscles,
    setGroups: topExercises.map((x) => x.sets),                           // alle Übungen, für das Lichtband
    // mehr Übungen, als aufs Bild passen: die mit den meisten Arbeitssätzen (bei Gleichstand das größere Volumen), in der Reihenfolge der Einheit
    topExercises: topExercises.slice().sort((x, y) => y.sets - x.sets || y.volume - x.volume || x.order - y.order)
      .slice(0, RECAP_ROWS).sort((x, y) => x.order - y.order).map(({ order, volume, ...rest }) => rest)
  };
}

const INK = {
  dark: { bg: '#000000', ink: '#f8f6f4', ink2: '#aaa6a3', line: 'rgba(255,255,255,0.11)', body: '#0c0c0d', edge: '#3b3a3c', hot: '#ffd9a8', ash: '#000000' },
  light: { bg: '#fbfaf7', ink: '#16181a', ink2: '#565b60', line: 'rgba(20,22,26,0.13)', body: '#f1eee8', edge: '#c9c4ba', hot: '#ffffff', ash: '#fbfaf7' },
  clear: { bg: null, ink: '#ffffff', ink2: '#ffffff', line: 'rgba(255,255,255,0.45)', body: 'rgba(0,0,0,0.42)', edge: 'rgba(255,255,255,0.6)', hot: '#ffd9a8', ash: '#000000' }
};
/** Schrift der Karte vor dem Zeichnen laden (Canvas wartet nicht von selbst darauf). true, wenn sie erst jetzt dazukam. */
export async function loadRecapFont() {
  const fonts = typeof document !== 'undefined' && document.fonts;
  if (!fonts || !fonts.load || fonts.check('700 40px Inter', 'Aä')) return false;
  try { await fonts.load('700 40px Inter', 'Aä'); return true; } catch (_) { return false; }
}
/** Mischt zwei Farben (#rrggbb), t = Anteil der ersten. */
const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('')}`;

/** Zeichnet die Karte auf ein Canvas: links Tag und Name, rechts die glühenden Muskeln, darunter ein Lichtband und jede Übung mit ihrem besten Satz. */
export function renderRecapCanvas(canvas, data, { style = 'dark', accent = '#3ddc97' } = {}) {
  if (!canvas || !data) return;
  const W = 1080;
  const H = 1350;
  const L = 84;
  const R = W - 84;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = INK[style] || INK.dark;
  const dark = style !== 'light';
  const font = (weight, size) => {
    ctx.font = `${weight} ${size}px Inter, -apple-system, system-ui, Roboto, "Segoe UI", sans-serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(size >= 60 ? -0.035 : size >= 36 ? -0.015 : 0) * size}px`;
  };
  const text = (t, x, y, { color = c.ink, align = 'left' } = {}) => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y); };
  const width = (t) => ctx.measureText(t).width;
  const fit = (t, w) => { let v = String(t); if (width(v) <= w) return v; while (v.length > 1 && width(`${v}…`) > w) v = v.slice(0, -1); return `${v.trimEnd()}…`; };
  const box = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  // Auf Fotos sorgt ein weicher Schatten für Lesbarkeit, sonst glüht nur, was Licht ist
  const calm = () => { const f = style === 'clear'; ctx.shadowColor = f ? 'rgba(0,0,0,0.6)' : 'transparent'; ctx.shadowBlur = f ? 18 : 0; ctx.shadowOffsetY = f ? 2 : 0; };
  const glow = (blur, a = 'b0') => { ctx.shadowColor = style === 'dark' ? `${accent}${a}` : 'transparent'; ctx.shadowBlur = blur; ctx.shadowOffsetY = 0; };
  ctx.clearRect(0, 0, W, H);
  if (c.bg) { ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H); }

  // Figur rechts oben: heller, je mehr Sätze der Muskel in dieser Einheit hatte
  const F = figureShapes();
  const most = Math.max(1, ...data.muscles.map((m) => m.sets));
  const heat = new Map(data.muscles.map((m) => [m.name, m.sets / most]));
  const scale = 1.14;
  const figW = 160 * scale;
  [['front', R - figW * 2 - 6], ['back', R - figW + 12]].forEach(([side, x]) => {
    ctx.save();
    ctx.translate(x, 46);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = c.edge;
    calm();
    F.base.forEach((d) => { const p = new Path2D(d); ctx.fillStyle = c.body; ctx.fill(p); ctx.shadowColor = 'transparent'; ctx.stroke(p); });
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 0.6;
    F.lines[side].forEach((d) => ctx.stroke(new Path2D(d)));
    ctx.globalAlpha = 1;
    F[side].forEach((g) => {
      const h = heat.get(g.id) || 0;
      g.shapes.forEach((s) => {
        const p = new Path2D(s.d);
        if (!h) { ctx.globalAlpha = 0.75; ctx.stroke(p); ctx.globalAlpha = 1; return; }
        const fill = ctx.createRadialGradient(s.cx, s.cy, 0, s.cx, s.cy, s.r);
        fill.addColorStop(0, h > 0.66 ? mix(accent, c.hot, 0.6) : mix(accent, c.ash, 0.45 + h * 0.6));
        fill.addColorStop(1, h > 0.66 ? accent : mix(accent, c.ash, 0.22 + h * 0.5));
        glow(h > 0.66 ? 20 : 8, h > 0.66 ? 'a0' : '50');
        ctx.fillStyle = fill;
        ctx.fill(p);
      });
      ctx.shadowColor = 'transparent';
      if (h) {
        ctx.save();
        ctx.strokeStyle = dark ? 'rgba(38,12,0,0.3)' : 'rgba(255,255,255,0.32)';
        ctx.lineCap = 'round';
        g.fibres.forEach((d) => ctx.stroke(new Path2D(d)));
        ctx.restore();
      }
    });
    ctx.restore();
  });
  calm();

  // Kopf links: Tag, darunter der Name in höchstens zwei, bei sehr langen Namen drei Zeilen
  const headW = R - figW * 2 - 6 - L - 14;
  font(500, 32);
  const [day, date] = data.dateLabel.split(/, (.+)/);
  text(day, L, 118, { color: c.ink2 });
  if (date) text(date, L, 160, { color: c.ink2 });
  const wrap = (t, n = 2) => {
    const words = t.split(' ');
    let best = [t];
    let least = width(t);
    for (let i = 1; i < words.length; i++) {
      const rest = words.slice(i).join(' ');
      const next = [words.slice(0, i).join(' '), ...(n > 2 ? wrap(rest, n - 1) : [rest])];
      const w = Math.max(...next.map(width));
      if (w < least - 1) { least = w; best = next; }
    }
    return best;
  };
  let size = 116;
  font(750, size);
  let lines = [data.splitTitle];
  while (width(lines[0]) > headW && size > 84) { size -= 4; font(750, size); }
  if (width(lines[0]) > headW) {
    size = 104;
    font(750, size);
    lines = wrap(data.splitTitle);
    while (size > 48 && Math.max(...lines.map(width)) > headW) { size -= 4; font(750, size); }
    if (Math.max(...lines.map(width)) > headW) {                          // zwei Zeilen reichen nicht: drei, sonst wird doppelt gekürzt
      size = 84;
      font(750, size);
      lines = wrap(data.splitTitle, 3);
      while (size > 40 && Math.max(...lines.map(width)) > headW) { size -= 4; font(750, size); }
    }
  }
  const foot = 470;                                                        // Grundlinie: Name und Füße der Figur stehen auf einer Höhe
  lines.forEach((t, i) => text(fit(t, headW), L - 4, foot - (lines.length - 1 - i) * size * 1.0));

  // Lichtband über die ganze Breite, wie der Balken über dem Training
  const band = ctx.createLinearGradient(L, 0, R, 0);
  band.addColorStop(0, accent);
  band.addColorStop(1, dark ? mix(accent, c.hot, 0.55) : accent);
  glow(26);
  ctx.fillStyle = band;
  box(L, 534, R - L, 14, 7);
  ctx.fill();
  calm();

  // Eckdaten: große Zahl, kleine Einheit, nur was es wirklich gibt
  const hours = /^(\d+) Std\.(?: (\d+) Min\.)?/.exec(data.durationLabel);
  const facts = [
    [String(data.sets), data.sets === 1 ? 'Satz' : 'Sätze'],
    data.durationLabel !== '–' && [hours ? `${hours[1]}:${(hours[2] || '0').padStart(2, '0')}` : data.durationLabel.replace(/\D+$/, ''), hours ? 'Std.' : data.durationLabel.replace(/^\d+\s*/, '')],
    data.volumeKg > 0 && !data.hasPin && [fmtNum(data.volumeKg, 0), 'kg bewegt'],
    data.kcal > 0 && [`≈ ${fmtNum(data.kcal, 0)}`, 'kcal']
  ].filter(Boolean);
  const measure = (n) => facts.map(([v, u]) => { font(720, n); const a = width(v); font(500, n * 0.5); return [a, a + 10 + width(u)]; });
  let num = 60;
  while (num > 40 && measure(num).reduce((a, [, w]) => a + w, 0) + (facts.length - 1) * 40 > R - L) num -= 2;
  const ws = measure(num);
  const spare = Math.min(84, facts.length > 1 ? (R - L - ws.reduce((a, [, w]) => a + w, 0)) / (facts.length - 1) : 0);
  let x = L;
  facts.forEach(([v, u], i) => {
    font(720, num); text(v, x, 632);
    font(500, num * 0.5); text(u, x + ws[i][0] + 10, 632, { color: c.ink2 });
    x += ws[i][1] + spare;
  });

  // Übungen: gleichmäßig verteilt, bei wenigen aber nicht auseinandergezogen
  const rows = data.topExercises;
  const more = data.exercises - rows.length;
  const top = 672;
  const bottom = H - 140 - (more > 0 ? 50 : 0);
  const rowH = Math.min(96, (bottom - top) / Math.max(1, rows.length));
  const best = new Set(data.prs.map((p) => p.exerciseId));
  rows.forEach((ex, i) => {
    const y = top + i * rowH;
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = c.line;
    ctx.fillRect(L, y, R - L, 1.5);
    calm();
    const base = y + rowH / 2 + 13;
    font(680, 37);
    const w = width(ex.bestLabel);
    text(ex.bestLabel, R, base, { align: 'right' });
    let end = R - w - 34;
    if (best.has(ex.id)) {                                                  // neuer Bestwert: das Wort leuchtet
      font(650, 27);
      text('Bestwert', end + 10, base, { color: accent, align: 'right' });
      end -= width('Bestwert') + 20;
    }
    const room = end - L;                                                   // lange Namen erst kleiner, dann gekürzt
    let nameSize = 37;
    font(560, nameSize);
    while (nameSize > 29 && width(ex.name) > room) { nameSize -= 1; font(560, nameSize); }
    text(fit(ex.name, room), L, base);
  });
  if (more > 0) {
    font(500, 30);
    text(`und ${more} weitere ${more === 1 ? 'Übung' : 'Übungen'}`, L, top + rows.length * rowH + 36, { color: c.ink2 });
  }

  // Fuß: trainierte Muskeln und Absender mit seinem Lichtstrich
  font(750, 32);
  const mark = 'IRONLOG';
  const mw = width(mark);
  text(mark, R, H - 76, { align: 'right' });
  glow(18);
  box(R - mw - 24, H - 101, 8, 28, 4);
  ctx.fillStyle = accent;
  ctx.fill();
  calm();
  font(500, 29);
  let line = '';
  for (const m of data.muscles) { const next = `${line}${line ? '  ·  ' : ''}${m.name} ${fmtNum(m.sets, 1)}`; if (width(next) > R - L - mw - 64) break; line = next; }
  text(line, L, H - 76, { color: c.ink2 });
  ctx.shadowColor = 'transparent';
}

/**
 * Akzentfarbe für die Karte: bei gleichem Farbton so weit aufgehellt (dunkle Karte, Kontrast ≥ 6 : 1) oder abgedunkelt
 * (helle Karte, ≥ 4,5 : 1), bis sie lesbar ist. Gibt immer #rrggbb zurück.
 */
export function recapAccent(hex, onLight = false) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return onLight ? '#0b7a4b' : '#3ddc97';
  const rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const lum = (c) => { const f = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const enough = onLight
    ? (c) => (lum([251 / 255, 250 / 255, 247 / 255]) + 0.05) / (lum(c) + 0.05) >= 4.5
    : (c) => (lum(c) + 0.05) / (lum([4 / 255, 5 / 255, 7 / 255]) + 0.05) >= 6;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const toHex = (c) => `#${c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('')}`;
  if (enough(rgb)) return toHex(rgb);
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(max + min - 1));
  let hue = 0;
  if (max !== min) {
    if (max === rgb[0]) hue = ((rgb[1] - rgb[2]) / (max - min) + 6) % 6;
    else if (max === rgb[1]) hue = (rgb[2] - rgb[0]) / (max - min) + 2;
    else hue = (rgb[0] - rgb[1]) / (max - min) + 4;
  }
  const fromHsl = (l) => { const c = (1 - Math.abs(2 * l - 1)) * sat; const x = c * (1 - Math.abs((hue % 2) - 1)); const b = l - c / 2; const [r, g, bl] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hue) % 6]; return [r + b, g + b, bl + b]; };
  if (onLight) { for (let l = (max + min) / 2 - 0.02; l >= 0.05; l -= 0.02) { const c = fromHsl(l); if (enough(c)) return toHex(c); } return '#16181a'; }
  for (let l = (max + min) / 2 + 0.02; l <= 0.9; l += 0.02) { const c = fromHsl(l); if (enough(c)) return toHex(c); }
  return '#3ddc97';
}

export async function exportRecapPng(canvas, filename = 'ironlog-recap.png') {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') { reject(new Error('Canvas fehlt')); return; }
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('PNG-Erzeugung fehlgeschlagen')); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve(blob);
    }, 'image/png');
  });
}
