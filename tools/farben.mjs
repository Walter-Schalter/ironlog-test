/**
 * Erzeugt css/theme.css (Farbteil) aus wenigen Angaben je Schema: Farbton, Sättigung der Flächen und Akzent.
 * Alle Schemata haben dieselben Helligkeitsstufen (OKLCH), deshalb stimmen die Kontraste überall gleich.
 *   node tools/farben.mjs            → schreibt css/farben.css und meldet jeden Kontrast unter dem Soll
 */
import { writeFileSync } from 'node:fs';

const S = {
  graphit: { h: 250, c: 0.006, acc: [0.80, 0.135, 162] },
  ozean:   { h: 245, c: 0.030, acc: [0.76, 0.125, 235] },
  violett: { h: 305, c: 0.030, acc: [0.77, 0.125, 308] },
  limette: { h: 125, c: 0.014, acc: [0.87, 0.200, 125] },
  rot:     { h: 20,  c: 0.014, acc: [0.70, 0.185, 25] },
  gelb:    { h: 90,  c: 0.012, acc: [0.86, 0.165, 90] },
  orange:  { h: 60,  c: 0.012, acc: [0.755, 0.170, 54] },
  papier:  { h: 150, c: 0.006, acc: [0.48, 0.105, 158], light: true },
  sand:    { h: 82,  c: 0.016, acc: [0.45, 0.085, 190], light: true }
};
const lin = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
function rgb(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** In den sRGB-Raum holen: Sättigung senken, bis alle Kanäle passen */
function hex(L, C, H) {
  let c = C; let v = rgb(L, c, H);
  while (c > 0 && v.some((x) => x < -0.0005 || x > 1.0005)) { c -= 0.002; v = rgb(L, c, H); }
  return '#' + v.map((x) => Math.round(Math.min(1, Math.max(0, lin(Math.min(1, Math.max(0, x))))) * 255).toString(16).padStart(2, '0')).join('');
}
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let css = '/* Erzeugt von tools/farben.mjs – nicht von Hand ändern. Eine Akzentfarbe je Schema, Flächen im selben Farbton. */\n';
let bad = 0;
export const PALETTE = {};
for (const [id, s] of Object.entries(S)) {
  const n = (L, k = 1) => hex(L, s.c * k, s.h);
  const [aL, aC, aH] = s.acc;
  const t = s.light ? {
    bg: n(0.945, 1.2), 's1': n(0.99, 0.5), 's2': n(0.96, 1), 's3': n(0.915, 1.3), 's4': n(0.87, 1.5), line: n(0.885, 1.3), edge: n(0.60, 1.5),
    ink: n(0.23, 1.6), ink2: n(0.44, 1.6), ink3: n(0.505, 1.6), mark: n(0.80, 1.5),
    acc: hex(aL, aC, aH), 'acc-press': hex(aL - 0.06, aC, aH), 'on-acc': '#ffffff', 'acc-ink': hex(aL - 0.03, aC, aH), 'acc-soft': hex(0.93, aC * 0.3, aH),
    'status-strip': n(0.23, 1.6), good: hex(0.47, 0.12, 150), warn: hex(0.49, 0.11, 70), danger: hex(0.50, 0.19, 27), 'danger-soft': hex(0.93, 0.035, 27), 'on-danger': '#ffffff'
  } : {
    bg: n(0.155), 's1': n(0.205, 1.1), 's2': n(0.25, 1.2), 's3': n(0.30, 1.3), 's4': n(0.36, 1.3), line: n(0.29, 1.3), edge: n(0.60, 1.3),
    ink: n(0.96, 0.6), ink2: n(0.765, 1), ink3: n(0.685, 1), mark: n(0.36, 1.3),
    acc: hex(aL, aC, aH), 'acc-press': hex(aL - 0.07, aC, aH), 'on-acc': hex(0.17, 0.035, aH), 'acc-ink': hex(Math.max(aL, 0.75), aC, aH), 'acc-soft': hex(0.29, Math.min(0.05, aC * 0.3), aH),
    'status-strip': 'transparent', good: hex(0.80, 0.13, 150), warn: hex(0.83, 0.13, 85), danger: hex(0.735, 0.15, 22), 'danger-soft': hex(0.28, 0.05, 22), 'on-danger': hex(0.17, 0.04, 22)
  };
  PALETTE[id] = t;
  const need = (a, b, min) => { const k = contrast(t[a], t[b]); if (k < min) { bad++; console.log(`${id}: ${a} auf ${b} = ${k.toFixed(2)} (soll ${min})`); } };
  for (const b of ['bg', 's1', 's2', 's3']) { need('ink', b, 7); need('ink2', b, 4.5); }
  for (const b of ['bg', 's1', 's2']) for (const a of ['ink3', 'acc-ink', 'good', 'warn', 'danger']) need(a, b, 4.5);
  need('on-acc', 'acc', 4.5); need('acc-ink', 'acc-soft', 4.5); need('ink', 'acc-soft', 7); need('danger', 'danger-soft', 4.5); need('on-danger', 'danger', 4.5); need('edge', 's1', 3); need('ink3', 's3', 4.5);
  css += `${id === 'graphit' ? ':root, ' : ''}[data-theme="${id}"] { color-scheme: ${s.light ? 'only light' : 'dark'}; ${Object.entries(t).map(([k, v]) => `--${k}: ${v};`).join(' ')} }\n`;
}
writeFileSync(new URL('../css/farben.css', import.meta.url), css);
console.log(bad ? `${bad} Kontraste zu niedrig` : 'Alle Kontraste passen');
