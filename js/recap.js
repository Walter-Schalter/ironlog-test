/* Bild zum Teilen: eine Einheit als Karte (1080 × 1350 Pixel) im Stil der App, ein Punkt je Arbeitssatz. */

import { fmtDate, fmtNum } from './utils.js';
import { calcE1RM, calcSetVolume, fmtDurationShort, isWorkingSet, muscleSource, sessionPRs, shortSplitName } from './workout-math.js';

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
    // mehr Übungen, als aufs Bild passen: die mit den meisten Arbeitssätzen (bei Gleichstand das größere Volumen), in der Reihenfolge der Einheit
    topExercises: topExercises.slice().sort((x, y) => y.sets - x.sets || y.volume - x.volume || x.order - y.order)
      .slice(0, RECAP_ROWS).sort((x, y) => x.order - y.order).map(({ order, volume, ...rest }) => rest)
  };
}

const INK = {
  dark: { bg: '#040507', ink: '#f5f6f8', ink2: '#a9b0bc', line: 'rgba(255,255,255,0.09)', tile: 'rgba(255,255,255,0.055)', glow: ['42', '24'], tint: '26' },
  light: { bg: '#fbfaf7', ink: '#16181a', ink2: '#565b60', line: 'rgba(20,22,26,0.12)', tile: 'rgba(255,255,255,0.75)', glow: ['24', '16'], tint: '17' },
  clear: { bg: null, ink: '#ffffff', ink2: '#ffffff', line: 'rgba(255,255,255,0.45)', tile: 'rgba(0,0,0,0.28)', glow: null, tint: '00' }
};

/** Zeichnet die Karte auf ein Canvas. Oben Tag und Eckdaten, darunter jede Übung mit bestem Satz und einem Punkt je Satz. */
export function renderRecapCanvas(canvas, data, { style = 'dark', accent = '#3ddc97' } = {}) {
  if (!canvas || !data) return;
  const W = 1080;
  const H = 1350;
  const L = 88;
  const R = W - 88;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = INK[style] || INK.dark;
  const font = (weight, size) => { ctx.font = `${weight} ${size}px -apple-system, system-ui, Roboto, "Segoe UI", sans-serif`; };
  const text = (t, x, y, { color = c.ink, align = 'left' } = {}) => { ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y); };
  const fit = (t, w) => { let v = String(t); if (ctx.measureText(v).width <= w) return v; while (v.length > 1 && ctx.measureText(`${v}…`).width > w) v = v.slice(0, -1); return `${v.trimEnd()}…`; };
  ctx.clearRect(0, 0, W, H);
  if (c.bg) { ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H); }
  const box = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  // Farbiger Schein oben rechts und unten links, dazu ein feiner Rahmen, wie auf den Karten der App
  if (c.glow) {
    for (const [x, y, r, a] of [[880, 130, 760, c.glow[0]], [150, 1240, 640, c.glow[1]]]) {
      const g = ctx.createRadialGradient(x, y, 30, x, y, r);
      g.addColorStop(0, `${accent}${a}`);
      g.addColorStop(1, `${accent}00`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 2;
    box(36, 36, W - 72, H - 72, 48);
    ctx.stroke();
  }
  // Auf Fotos sorgt ein weicher Schatten für Lesbarkeit
  if (style === 'clear') { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 2; }

  // Kopf
  font(500, 34);
  text(data.dateLabel, L, 128, { color: c.ink2 });
  let size = 108;
  font(680, size);
  while (size > 64 && ctx.measureText(data.splitTitle).width > R - L) { size -= 6; font(680, size); }
  text(fit(data.splitTitle, R - L), L - 3, 238);
  // Kennzahlen als Kacheln: nur, was es wirklich gibt
  const tiles = [
    [data.sets === 1 ? 'SATZ' : 'SÄTZE', String(data.sets)],
    data.durationLabel !== '–' && ['DAUER', data.durationLabel],
    data.volumeKg > 0 && !data.hasPin && ['BEWEGT', `${fmtNum(data.volumeKg, 0)} kg`],
    data.kcal > 0 && ['ENERGIE', `≈ ${fmtNum(data.kcal, 0)} kcal`]
  ].filter(Boolean);
  const gap = 16;
  const tw = (R - L - gap * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([label, value], i) => {
    const x = L + i * (tw + gap);
    box(x, 286, tw, 124, 28);
    ctx.fillStyle = c.tile;
    ctx.fill();
    if (c.glow) { ctx.strokeStyle = c.line; ctx.lineWidth = 2; ctx.stroke(); }
    font(700, 24);
    text(label, x + 26, 332, { color: c.ink2 });
    let s = 46;
    font(760, s);
    while (s > 28 && ctx.measureText(value).width > tw - 48) { s -= 2; font(760, s); }
    text(value, x + 26, 387, { color: i === 0 ? accent : c.ink });
  });

  // Übungen: gleichmäßig verteilt, bei wenigen aber nicht auseinandergezogen
  const rows = data.topExercises;
  const more = data.exercises - rows.length;
  const top = 440;
  const bottom = H - 150 - (more > 0 ? 44 : 0);
  const rowH = Math.min(136, (bottom - top) / Math.max(1, rows.length));
  const best = new Set(data.prs.map((x) => x.exerciseId));
  rows.forEach((ex, i) => {
    const y = top + i * rowH;
    if (i) { ctx.fillStyle = c.line; ctx.fillRect(L, y, R - L, 2); }
    font(620, 42);
    const mid = y + rowH / 2;
    const w = ctx.measureText(ex.bestLabel).width;
    text(ex.bestLabel, R, mid - 4, { align: 'right' });
    const room = R - L - w - 40;                                    // lange Namen erst kleiner, dann gekürzt
    let nameSize = 42;
    while (nameSize > 32 && ctx.measureText(ex.name).width > room) { nameSize -= 1; font(620, nameSize); }
    text(fit(ex.name, room), L, mid - 4);
    for (let k = 0; k < Math.min(ex.sets, 24); k++) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(L + 10 + k * 30 + Math.floor(k / 5) * 12, mid + 28, 9, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (best.has(ex.id)) {
      font(680, 26);
      const bw = ctx.measureText('Neuer Bestwert').width + 32;
      box(R - bw, mid + 10, bw, 38, 19);
      ctx.fillStyle = `${accent}${c.tint}`;
      ctx.fill();
      text('Neuer Bestwert', R - 16, mid + 38, { color: accent, align: 'right' });
    }
  });
  if (more > 0) {
    font(500, 32);
    text(`und ${more} weitere ${more === 1 ? 'Übung' : 'Übungen'}`, L, top + rows.length * rowH + 34, { color: c.ink2 });
  }

  // Fuß: trainierte Muskeln und Absender
  ctx.fillStyle = c.line;
  ctx.fillRect(L, H - 142, R - L, 2);
  font(680, 32);
  const mark = 'IRONLOG';
  const mw = ctx.measureText(mark).width;
  text(mark, R, H - 82, { align: 'right' });
  box(R - mw - 24, H - 108, 9, 30, 4.5);
  ctx.fillStyle = accent;
  ctx.fill();
  font(500, 32);
  let line = '';
  for (const m of data.muscles) { const next = `${line}${line ? '  ·  ' : ''}${m.name} ${fmtNum(m.sets, 1)}`; if (ctx.measureText(next).width > R - L - mw - 64) break; line = next; }
  text(line, L, H - 82, { color: c.ink2 });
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
