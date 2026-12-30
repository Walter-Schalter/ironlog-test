/* Liniendiagramm als SVG, ohne fremde Bibliothek: eine Linie, dazu auf Wunsch Punkte und eine Ziellinie. Antippen zeigt den Wert. */

import { DAY_MS, MONTHS_SHORT } from './constants.js';
import { clamp, esc, fmtDate } from './utils.js';

function niceStep(span, target) {
  const rawStep = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const n = rawStep / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * mag;
}

/** Runde Achse. minSpan: So weit reicht sie mindestens, damit fast gleiche Werte nicht wie ein Sprung aussehen (80,4 bis 80,41 kg). */
function niceScale(min, max, target = 4, minSpan = 0) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { lo: 0, hi: 1, ticks: [0, 1] };
  let lo = min;
  let hi = max;
  if (lo === hi) { const pad = Math.max(1, Math.abs(lo) * 0.1); lo -= pad; hi += pad; }
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const pad = (hi - lo) * 0.08;
  const step = niceStep(hi - lo + 2 * pad, target);
  let a = Math.floor((lo - pad) / step) * step;
  const b = Math.ceil((hi + pad) / step) * step;
  if (min >= 0 && a < 0) a = 0;
  const ticks = [];
  for (let v = a; v <= b + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { lo: a, hi: b, ticks };
}

function timeTicks(xMin, xMax, maxTicks) {
  const start = new Date(xMin);
  const end = new Date(xMax);
  const out = (list, fmt) => list.filter((t) => t >= xMin && t <= xMax).map((t) => ({ t, label: fmt(new Date(t)) }));
  const dayFmt = (d) => `${d.getDate()}.${d.getMonth() + 1}.`;
  const monFmt = (d) => (d.getMonth() === 0 ? `${MONTHS_SHORT[0]} ${String(d.getFullYear()).slice(-2)}` : MONTHS_SHORT[d.getMonth()]);
  const candidates = [];

  for (const stepDays of [1, 2, 7, 14]) {
    const list = [];
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12);
    if (stepDays >= 7) while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
    for (; d.getTime() <= xMax; d.setDate(d.getDate() + stepDays)) list.push(d.getTime());
    candidates.push(out(list, dayFmt));
  }
  for (const stepMonths of [1, 3, 6]) {
    const list = [];
    const d = new Date(start.getFullYear(), start.getMonth(), 1, 12);
    while (d.getMonth() % stepMonths !== 0) d.setMonth(d.getMonth() + 1);
    for (; d.getTime() <= xMax; d.setMonth(d.getMonth() + stepMonths)) list.push(d.getTime());
    candidates.push(out(list, monFmt));
  }
  const years = [];
  for (let y = start.getFullYear(); y <= end.getFullYear() + 1; y++) years.push(new Date(y, 0, 1, 12).getTime());
  candidates.push(out(years, (d) => String(d.getFullYear())));

  return candidates.find((c) => c.length >= 2 && c.length <= maxTicks) || candidates.find((c) => c.length <= maxTicks && c.length >= 1) || [];
}

/**
 * series: [{ id, name?, kind?: 'line' | 'dots', points: [{ t, y, date, tip? }] }]
 * minSpan: so weit reicht die Achse mindestens
 * goal:   { y, label } – waagerechte Ziellinie; liegt sie weit außerhalb der Werte, bleibt sie weg.
 */
export function renderLineChart(host, cfg) {
  if (!host) return;
  host._cfg = cfg;
  if (!host._ro && 'ResizeObserver' in window) {
    host._ro = new ResizeObserver(() => {
      if (host._cfg && host.isConnected && host.clientWidth && host.clientWidth !== host._w) drawLineChart(host);
    });
    host._ro.observe(host);
  }
  if (!host._bound) bindChartEvents(host);
  drawLineChart(host);
}

/** Weiche Linie durch alle Punkte, ohne über sie hinauszuschwingen (monoton, Fritsch-Carlson): Sie zeigt nie Werte, die es nicht gab. */
export function smoothPath(p) {
  const n = p.length;
  if (n < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${q[0]} ${q[1]}`).join('');
  const s = [];
  for (let i = 0; i < n - 1; i++) s.push((p[i + 1][1] - p[i][1]) / ((p[i + 1][0] - p[i][0]) || 1e-6));
  const m = p.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  const r = (v) => Math.round(v * 10) / 10;
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    d += `C${r(p[i][0] + h)} ${r(p[i][1] + m[i] * h)} ${r(p[i + 1][0] - h)} ${r(p[i + 1][1] - m[i + 1] * h)} ${p[i + 1][0]} ${p[i + 1][1]}`;
  }
  return d;
}

function drawLineChart(host) {
  const cfg = host._cfg;
  const series = cfg.series.filter((s) => s.points.length > 0);
  host._w = host.clientWidth;
  host._active = -1;

  if (!series.length) {
    host.removeAttribute('tabindex');
    host.removeAttribute('role');
    host.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'chart-empty';
    empty.textContent = cfg.emptyText || 'Keine Daten im gewählten Zeitraum.';
    host.appendChild(empty);
    host._geo = null;
    return;
  }

  const W = Math.max(240, host.clientWidth || 320);
  const H = cfg.height || 220;
  const all = series.flatMap((s) => s.points);
  let lo = Math.min(...all.map((p) => p.y));
  let hi = Math.max(...all.map((p) => p.y));
  const reach = Math.max((hi - lo) * 1.2, Math.abs(hi) * 0.02);
  const goal = cfg.goal && cfg.goal.y >= lo - reach && cfg.goal.y <= hi + reach ? cfg.goal : null;
  if (goal) { lo = Math.min(lo, goal.y); hi = Math.max(hi, goal.y); }
  const y = niceScale(lo, hi, 4, cfg.minSpan);
  const yLabels = y.ticks.map(cfg.formatTick);
  // Die Achse steht rechts, so beginnt die Linie genau an der Kante der Karte
  const mL = 0;
  const mR = Math.ceil(Math.max(...yLabels.map((l) => l.length)) * 6.6) + 8;
  const mT = cfg.endLabel === false ? 12 : 24;
  const mB = 28;
  const pw = W - mL - mR;
  const ph = H - mT - mB;
  const xMin = cfg.xMin;
  const xMax = Math.max(cfg.xMax, xMin + DAY_MS);
  const sx = (t) => mL + ((t - xMin) / (xMax - xMin)) * pw;
  const sy = (v) => mT + (1 - (v - y.lo) / (y.hi - y.lo || 1)) * ph;
  const r1 = (n) => Math.round(n * 10) / 10;
  const main = series.find((q) => q.kind !== 'dots') || series[0];

  const gid = `cl-${host.id || 'part'}`;
  let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true"><defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${mL}" x2="${W - mR}" y1="0" y2="0"><stop class="g-acc" offset="0"/><stop class="g-acc2" offset="1"/></linearGradient></defs>`;
  y.ticks.forEach((v, i) => {
    const yy = r1(sy(v));
    svg += `<line class="chart-grid" x1="${mL}" x2="${W - mR}" y1="${yy}" y2="${yy}"/>`;
    svg += `<text class="chart-tick" x="${W}" y="${yy + 4}" text-anchor="end">${esc(yLabels[i])}</text>`;
  });
  const ticks = timeTicks(xMin, xMax, Math.max(2, Math.floor(pw / 58)));
  ticks.forEach((tk) => {
    const xx = r1(sx(tk.t));
    const anchor = xx < mL + 18 ? 'start' : xx > W - mR - 18 ? 'end' : 'middle';
    svg += `<text class="chart-tick" x="${xx}" y="${H - 8}" text-anchor="${anchor}">${esc(tk.label)}</text>`;
  });

  if (goal) {
    const gy = r1(sy(goal.y));
    svg += `<line class="chart-goal" x1="${mL}" x2="${W - mR}" y1="${gy}" y2="${gy}"/><text class="chart-goal-label" x="${mL + 2}" y="${gy - 5}">${esc(goal.label)}</text>`;
  }
  series.forEach((s) => {
    const pts = s.points.map((p) => [r1(sx(p.t)), r1(sy(p.y))]);
    if (s.kind === 'dots') { pts.forEach((p) => { svg += `<circle class="chart-raw" cx="${p[0]}" cy="${p[1]}" r="2.2"/>`; }); return; }
    if (pts.length > 1 && s === main) svg += `<path class="chart-area" d="${smoothPath(pts)}V${H - mB}H${pts[0][0]}Z"/>`;
    if (pts.length > 1) svg += `<path class="chart-line" style="stroke:url(#${gid})" d="${smoothPath(pts)}"/>`;
    const few = pts.length <= 26 && series.length === 1;
    pts.forEach((p, i) => { if (few || i === pts.length - 1) svg += `<circle class="chart-dot${i === pts.length - 1 ? ' is-end' : ''}" cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 6.5 : 2.6}"/>`; });
  });

  const last = main.points[main.points.length - 1];
  const lx = sx(last.t);
  const nearEnd = lx > W - mR - 30;
  // Der Wert steht über dem Punkt, außer die Linie liefe dort durch die Zahl und darunter wäre mehr Platz
  const end = Math.min(W - mR + 4, lx + 8);         // rechter Rand der Zahl
  const xy = main.points.map((p) => [sx(p.t), sy(p.y)]);
  const hits = (top, bottom) => {
    const [from, to] = nearEnd ? [end - 56, end] : [lx - 30, lx + 30];
    let n = series.filter((q) => q.kind === 'dots').flatMap((q) => q.points).filter((p) => sx(p.t) > from && sx(p.t) < to && sy(p.y) > top && sy(p.y) < bottom).length * 3;
    for (let i = 1; i < xy.length; i++) for (let k = 0; k <= 20; k++) {
      const x = xy[i - 1][0] + ((xy[i][0] - xy[i - 1][0]) * k) / 20;
      const yy = xy[i - 1][1] + ((xy[i][1] - xy[i - 1][1]) * k) / 20;
      if (x > from && x < to && yy > top && yy < bottom) n++;
    }
    return n;
  };
  const ly = sy(last.y);
  // Platz für die Zahl: über, unter, weiter über oder weiter unter dem letzten Punkt, wo am wenigsten im Weg ist
  const spot = [ly - 11, ly + 22, ly - 26, ly + 37].filter((b) => b >= 13 && b < H - mB - 2)
    .map((b, i) => ({ b, n: hits(b - 14, b + 3) + i * 0.5 })).sort((a, b) => a.n - b.n)[0];
  if (cfg.endLabel !== false) svg += `<text class="chart-endlabel" x="${r1(nearEnd ? end : lx)}" y="${r1(spot ? spot.b : 13)}" text-anchor="${nearEnd ? 'end' : 'middle'}">${esc(cfg.formatValue(last.y, last))}</text>`;

  svg += `<g class="chart-active" visibility="hidden"><line class="chart-cross" y1="${mT - 6}" y2="${H - mB}"/>`;
  series.forEach((s) => { svg += `<circle class="chart-dot${s.kind === 'dots' ? ' is-raw' : ''}" r="5.5" data-series="${esc(s.id)}"/>`; });
  svg += '</g></svg>';

  host.innerHTML = `${svg}<div class="chart-tip" role="status"></div>`;

  const xs = Array.from(new Set(all.map((p) => p.t))).sort((a, b) => a - b);
  host._geo = { W, H, mL, mR, mT, mB, sx, sy, xs, series, y };
  host.setAttribute('tabindex', '0');
  host.setAttribute('role', 'group');
  const first = all.reduce((a, p) => (p.t < a.t ? p : a), all[0]);
  const lastP = all.reduce((a, p) => (p.t >= a.t ? p : a), all[0]);
  host.setAttribute('aria-label',
    `${cfg.label || 'Verlauf'}: ${all.length} Messpunkte von ${fmtDate(first.date, 'numeric')} bis ${fmtDate(lastP.date, 'numeric')}. `
    + 'Mit den Pfeiltasten links und rechts einzelne Werte ansehen. Alle Werte stehen auch in der Liste darunter.');
}

function setChartActive(host, idx) {
  const geo = host._geo;
  if (!geo) return;
  const group = host.querySelector('.chart-active');
  const tip = host.querySelector('.chart-tip');
  const endLabel = host.querySelector('.chart-endlabel');
  if (idx < 0 || idx >= geo.xs.length) {
    host._active = -1;
    if (group) group.setAttribute('visibility', 'hidden');
    if (tip) tip.classList.remove('is-on');
    if (endLabel) endLabel.removeAttribute('visibility');
    return;
  }
  if (endLabel) endLabel.setAttribute('visibility', 'hidden');
  if (idx === host._active) return;
  host._active = idx;
  const t = geo.xs[idx];
  const x = geo.sx(t);
  group.setAttribute('visibility', 'visible');
  const cross = group.querySelector('.chart-cross');
  cross.setAttribute('x1', x);
  cross.setAttribute('x2', x);

  const rows = [];
  geo.series.forEach((s, i) => {
    const dot = group.querySelectorAll('circle')[i];
    const hits = s.points.filter((q) => q.t === t);
    const p = hits.length ? hits[hits.length - 1] : null;
    if (!p) { dot.setAttribute('visibility', 'hidden'); return; }
    dot.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', geo.sy(p.y));
    rows.push({ s, p });
  });

  tip.textContent = '';
  const dateEl = document.createElement('div');
  dateEl.className = 'chart-tip-date';
  dateEl.textContent = rows.length ? fmtDate(rows[0].p.date, 'medium') : '';
  tip.appendChild(dateEl);
  rows.forEach(({ s, p }) => {
    const row = document.createElement('div');
    row.className = 'chart-tip-row';
    const key = document.createElement('span');
    key.className = 'chart-tip-key';
    if (s.kind === 'dots') key.classList.add('is-raw');
    const val = document.createElement('span');
    val.className = 'chart-tip-val';
    val.textContent = host._cfg.formatValue(p.y, p);
    row.append(key, val);
    if (geo.series.length > 1) {
      const name = document.createElement('span');
      name.className = 'chart-tip-name';
      name.textContent = s.name;
      row.appendChild(name);
    }
    tip.appendChild(row);
    if (geo.series.length === 1 && p.tip) {
      const extra = document.createElement('div');
      extra.className = 'chart-tip-extra';
      extra.textContent = p.tip;
      tip.appendChild(extra);
    }
  });
  tip.classList.add('is-on');
  const tw = tip.offsetWidth;
  const left = x > geo.W / 2 ? x - tw - 12 : x + 12;
  tip.style.transform = `translate3d(${Math.round(clamp(left, 0, Math.max(0, host.clientWidth - tw)))}px, 0, 0)`;
}

function bindChartEvents(host) {
  host._bound = true;
  const pick = (e) => {
    const geo = host._geo;
    if (!geo) return;
    const rect = host.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (geo.W / rect.width);
    let best = 0;
    let bestDist = Infinity;
    geo.xs.forEach((t, i) => {
      const dist = Math.abs(geo.sx(t) - x);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    setChartActive(host, best);
  };
  host.addEventListener('pointerdown', pick);
  host.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) pick(e); });
  host.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') setChartActive(host, -1); });
  host.addEventListener('keydown', (e) => {
    const geo = host._geo;
    if (!geo) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = host._active < 0 ? (e.key === 'ArrowLeft' ? geo.xs.length : -1) : host._active;
      setChartActive(host, clamp(cur + (e.key === 'ArrowRight' ? 1 : -1), 0, geo.xs.length - 1));
    } else if (e.key === 'Escape') {
      setChartActive(host, -1);
    }
  });
  host.addEventListener('focus', () => { if (host._geo && host._active < 0 && host.matches(':focus-visible')) setChartActive(host, host._geo.xs.length - 1); });
  host.addEventListener('blur', () => setChartActive(host, -1));
}
