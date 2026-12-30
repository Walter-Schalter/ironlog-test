/* Ernährung: Barcode-Scanner und Open Food Facts. */

import { html, icon, uid, haptic } from './utils.js';
import { reportError, toast, Sheets } from './ui.js';
import { Actions } from './registry.js';
import { App } from './view-data.js';
import { NUTRI_KEYS, NUTRI_META, NUTRI_MAX_GRAMS, OFF_TIMEOUT_MS, ZXING_SRC, r1 } from './nutrition-logic.js';
import { Nutri } from './nutrition-store.js';
import { nutriDate } from './view-nutrition.js';
import { openAmountSheet, openFoodEditor } from './view-nutrition-sheets.js';

/* ---------- Barcode-Scanner + Open Food Facts --------------------------------------------- */
let zxingModule = null;
/** ZXing (Barcode-Erkennung ohne BarcodeDetector, z. B. iPhone) als Skript aus dem eigenen Ordner laden. */
function loadZxing() {
  if (window.ZXingBrowser) return Promise.resolve(window.ZXingBrowser);
  if (!zxingModule) {
    zxingModule = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ZXING_SRC;
      s.async = true;
      s.onload = () => (window.ZXingBrowser ? resolve(window.ZXingBrowser) : reject(new Error('ZXing nicht geladen')));
      s.onerror = () => reject(new Error('ZXing nicht erreichbar'));
      document.head.appendChild(s);
    }).catch((e) => { zxingModule = null; throw e; });
  }
  return zxingModule;
}

const OFF_HOSTS = ['https://de.openfoodfacts.org', 'https://world.openfoodfacts.org'];
const OFF_FIELDS = 'code,product_name,product_name_de,generic_name,brands,nutriments,serving_quantity,serving_size,product_quantity';

/** Open-Food-Facts-Produkt → Vorbelegung für den Prüf-Dialog (100-g-Werte, Portionen). */
export function offToPrefill(p, code) {
  const n = (p && p.nutriments) || {};
  const num = (...keys) => { for (const k of keys) { const v = Number(n[k]); if (n[k] !== '' && n[k] !== null && Number.isFinite(v) && v >= 0) return v; } return null; };
  let kcal = num('energy-kcal_100g');
  if (kcal === null) { const kj = num('energy-kj_100g', 'energy_100g'); if (kj !== null) kcal = kj / 4.184; }
  const per100 = { kcal, carbs: num('carbohydrates_100g'), protein: num('proteins_100g'), fat: num('fat_100g'), fiber: num('fiber_100g') };
  const portions = [];
  const sq = Number(p.serving_quantity);
  if (Number.isFinite(sq) && sq > 0 && sq <= NUTRI_MAX_GRAMS) portions.push({ id: uid('por'), label: 'Portion', grams: r1(sq) });
  const pq = Number(p.product_quantity);
  // Ohne Portionsangabe (sq = NaN) ergäbe Math.abs(pq - sq) > 0.5 immer false – dann fehlte auch die Packung
  if (Number.isFinite(pq) && pq > 0 && pq <= NUTRI_MAX_GRAMS && !(portions.length && Math.abs(pq - sq) <= 0.5)) portions.push({ id: uid('por'), label: 'Packung', grams: r1(pq) });
  const name = String(p.product_name_de || p.product_name || p.generic_name || '').trim().slice(0, 80);
  const brand = String(p.brands || '').split(',')[0].trim().slice(0, 60);
  const per = {};
  for (const k of NUTRI_KEYS) per[k] = per100[k] === null ? undefined : Math.min(per100[k], NUTRI_META[k].max);
  return { name, brand, barcode: String(code || p.code || '').replace(/\D/g, '').slice(0, 20), per100: per, portions };
}

/** fetch mit Zeitlimit; ein von außen übergebenes Signal (neue Eingabe, Sheet geschlossen) bricht ebenfalls ab. */
async function fetchJsonTimeout(url, outerSignal, ms = OFF_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const onOuter = () => ctrl.abort();
  if (outerSignal) { if (outerSignal.aborted) ctrl.abort(); else outerSignal.addEventListener('abort', onOuter, { once: true }); }
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', cache: 'no-store' });
    return { status: res.status, ok: res.ok, data: res.ok ? await res.json() : null };
  } finally {
    clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', onOuter);
  }
}

/** Prüfziffer von EAN-8, UPC und EAN-13; andere Längen lassen sich nicht prüfen. */
const validEan = (code) => !/^(?:\d{8}|\d{12,13})$/.test(code)
  || [...code].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0;

/**
 * Fragt Open Food Facts nach den 100-g-Werten – zuerst die deutsche Instanz (deutsche Namen),
 * dann world als Rückfall. Rückgabe: { ok, prefill } | { ok:false, reason }
 */
async function fetchOpenFoodFacts(code) {
  if (!navigator.onLine) return { ok: false, head: 'Du bist offline', reason: 'Ohne Internet lässt sich das Produkt nicht suchen. Die Werte bitte von der Verpackung eintragen.' };
  let reached = false;
  let timedOut = false;
  for (const host of OFF_HOSTS) {
    try {
      const r = await fetchJsonTimeout(`${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
      if (r.status === 404) { reached = true; continue; }
      if (!r.ok) continue;
      reached = true;
      const p = r.data && r.data.product;
      if (!p || r.data.status === 0) continue;
      return { ok: true, prefill: offToPrefill(p, code) };
    } catch (err) {
      if (err && err.name === 'AbortError') timedOut = true;
    }
  }
  if (reached && !validEan(code)) return { ok: false, head: 'Barcode prüfen', reason: 'Eine Ziffer stimmt nicht. Vergleich ihn noch einmal oder trag die Werte von der Verpackung ein.' };
  if (reached) return { ok: false, reason: 'Open Food Facts kennt diesen Barcode nicht. Die Werte bitte von der Verpackung eintragen.' };
  return { ok: false, head: 'Suche nicht möglich', reason: timedOut ? 'Open Food Facts antwortet nicht. Die Werte bitte von der Verpackung eintragen.' : 'Open Food Facts ist gerade nicht erreichbar. Die Werte bitte von der Verpackung eintragen.' };
}

/**
 * Online-Vorschläge zur Textsuche (de.openfoodfacts.org). Treffer ohne Kalorien und Barcodes, die schon lokal
 * gespeichert sind, fallen heraus. Wirft bei Abbruch AbortError.
 */
export async function searchOpenFoodFacts(query, signal) {
  const url = `${OFF_HOSTS[0]}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=12&fields=${OFF_FIELDS}`;
  const r = await fetchJsonTimeout(url, signal, 12000);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const list = Array.isArray(r.data && r.data.products) ? r.data.products : [];
  const seen = new Set();
  const out = [];
  for (const p of list) {
    const pre = offToPrefill(p, p.code);
    if (!pre.name || !(pre.per100.kcal > 0)) continue;
    if (pre.barcode && (Nutri.foodByBarcode(pre.barcode) || seen.has(pre.barcode))) continue;
    if (pre.barcode) seen.add(pre.barcode);
    out.push(pre);
  }
  return out;
}

/** Ein erkannter oder eingetippter Barcode: lokal → sonst Open Food Facts → Prüf-Dialog. */
async function handleBarcode(code, { mode = 'track', date = nutriDate(), onPick = null } = {}) {
  const clean = String(code || '').replace(/\D/g, '');
  if (clean.length < 6) { toast('Das ist keine gültige Barcode-Nummer.', { type: 'warn' }); return; }
  const known = Nutri.foodByBarcode(clean);
  if (known) {
    if (mode === 'pick') { if (onPick) onPick(known); }
    else openAmountSheet({ food: known, date });
    return;
  }
  const wait = Sheets.open({
    title: 'Produkt wird gesucht …',
    subtitle: `Barcode ${clean}`,
    dismissible: true,
    body: html`<div class="nwait"><span class="nspinner" aria-hidden="true"></span><p class="hint">Abfrage bei Open Food Facts</p></div>`
  });
  const res = await fetchOpenFoodFacts(clean);
  if (wait.closed) return;          // abgebrochen
  wait.close();
  if (res.ok) {
    openFoodEditor({ prefill: res.prefill, source: 'off', then: mode === 'pick' ? 'pick' : 'track', date, onPick });
  } else {
    openFoodEditor({ prefill: { barcode: clean, reason: res.reason, head: res.head }, source: 'notfound', then: mode === 'pick' ? 'pick' : 'track', date, onPick });
  }
}

/**
 * Kamera öffnet sich erst hier (auf Knopfdruck) und schließt sofort nach dem ersten erkannten Code oder
 * beim Schließen des Sheets. Erkennung: BarcodeDetector (Android/Chrome) – sonst ZXing aus dem
 * Offline-Cache (vendor/zxing-browser.min.js). Die Nummer lässt sich immer auch eintippen.
 */
export function openScanner({ mode = 'track', date = nutriDate(), onPick = null } = {}) {
  let stream = null;
  let stopped = false;
  let loopTimer = 0;
  let zxControls = null;
  let hintTimer = 0;
  const stop = () => {
    clearTimeout(hintTimer);
    stopped = true;
    clearTimeout(loopTimer);
    try { if (zxControls) zxControls.stop(); } catch (_) { /* egal */ }
    zxControls = null;
    if (stream) { for (const t of stream.getTracks()) { try { t.stop(); } catch (_) { /* egal */ } } }
    stream = null;
  };

  const handle = Sheets.open({
    title: 'Barcode scannen',
    subtitle: 'Strichcode ins Feld halten · etwa 15 bis 25\u00a0cm\u00a0Abstand',
    className: 'layer--scan',
    body: html`
      <div class="nscan">
        <div class="nscan-view">
          <video class="nscan-video" playsinline muted autoplay aria-hidden="true"></video>
          <span class="nscan-frame" aria-hidden="true"></span>
          <button type="button" class="nscan-torch" aria-pressed="false" aria-label="Licht einschalten" hidden>${icon('flash')}</button>
          <p class="nscan-status" role="status">Kamera wird gestartet …</p>
        </div>
        <form class="nscan-manual" novalidate>
          <input class="input num" type="text" inputmode="numeric" autocomplete="off" placeholder="Nummer eintippen" aria-label="Barcode-Nummer" enterkeyhint="search" maxlength="20">
          <button type="submit" class="btn btn--soft">Suchen</button>
        </form>
      </div>`,
    onClose: stop,
    onMount(el, h) {
      const video = el.querySelector('video');
      const status = el.querySelector('.nscan-status');
      const setStatus = (t) => { status.textContent = t; status.hidden = !t; };
      const found = (code) => {
        if (stopped) return;
        stop();                              // Kamera sofort aus
        haptic('success');
        h.close();
        handleBarcode(code, { mode, date, onPick }).catch((e) => reportError(e, 'barcode'));
      };
      el.querySelector('.nscan-manual').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = e.target.querySelector('input').value;
        if (String(v).replace(/\D/g, '').length < 6) { toast('Bitte die komplette Nummer unter dem Strichcode eintippen.', { type: 'warn' }); return; }
        found(v);
      });

      (async () => {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          setStatus('Kamera wird hier nicht unterstützt. Bitte die Nummer eintippen.');
          return;
        }
        try {
          // Höhere Auflösung: Der Strichcode kann weiter weg sein – dort, wo die Kamera noch scharf stellt
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
          // iPhone Pro (ab 13 Pro): Die normale Rückkamera stellt erst ab ca. 20 cm scharf. Die „Dual-Weitwinkel“- bzw.
          // „Triple“-Kamera wechselt nah dran selbst auf Makro – wenn Safari sie anbietet, nehmen wir sie.
          if (App.isIos && navigator.mediaDevices.enumerateDevices) {
            try {
              const cams = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'videoinput');
              const cur = stream.getVideoTracks()[0];
              const curId = cur && cur.getSettings ? cur.getSettings().deviceId : '';
              const macro = cams.find((x) => /dual[\s-]*wi?de|dual[\s-]*weit|triple|dreifach/i.test(x.label || ''));
              if (macro && macro.deviceId && macro.deviceId !== curId && !stopped) {
                const first = stream;
                const next = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: macro.deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
                // Wurde der Scanner inzwischen geschlossen, hat stop() die erste Kamera schon beendet – die zweite muss auch aus
                if (first) first.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) { /* egal */ } });
                if (stopped) { next.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) { /* egal */ } }); return; }
                stream = next;
              }
            } catch (_) { /* bei der ersten Kamera bleiben */ }
          }
        } catch (err) {
          const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
          const wv = /;\s*wv\)/.test(navigator.userAgent);
          setStatus(wv
            ? 'Die Android-App gibt die Kamera nicht frei. Bitte die Nummer eintippen. (Für den Scanner braucht die App eine Kamera-Freigabe.)'
            : denied ? (App.isIos
              ? 'Kamera nicht erlaubt. In den iPhone-Einstellungen unter „Safari › Kamera“ auf „Fragen“ oder „Erlauben“ stellen und IRONLOG neu öffnen oder die Nummer eintippen.'
              : 'Kein Kamerazugriff erlaubt. Bitte die Nummer eintippen oder den Zugriff in den Einstellungen erlauben.')
            : 'Kamera nicht verfügbar. Bitte die Nummer eintippen.');
          return;
        }
        if (stopped) { stop(); return; }
        video.srcObject = stream;
        // Licht/Blitz nur anbieten, wenn Kamera und Browser „torch“ können
        const track = stream.getVideoTracks()[0];
        const torchBtn = el.querySelector('.nscan-torch');
        try {
          const caps = track && typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
          // Dauer-Autofokus und leichter Zoom (wo möglich): Man hält das Handy weiter weg, der Code bleibt trotzdem groß
          const tune = {};
          if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) tune.focusMode = 'continuous';
          if (caps && caps.zoom && Number(caps.zoom.max) >= 1.5 && Number(caps.zoom.min) <= 1) tune.zoom = Math.min(2, Number(caps.zoom.max));
          if (Object.keys(tune).length) track.applyConstraints({ advanced: [tune] }).catch(() => {});
          if (caps && caps.torch && torchBtn) {
            torchBtn.hidden = false;
            let on = false;
            torchBtn.addEventListener('click', async () => {
              try {
                await track.applyConstraints({ advanced: [{ torch: !on }] });
                on = !on;
                torchBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
                torchBtn.setAttribute('aria-label', on ? 'Licht ausschalten' : 'Licht einschalten');
                haptic();
              } catch (_) {
                torchBtn.hidden = true;
                toast('Licht wird von dieser Kamera nicht unterstützt.');
              }
            });
          }
        } catch (_) { /* ohne Licht weiter */ }
        try { await video.play(); } catch (_) { /* autoplay greift trotzdem */ }
        setStatus('');

        // ZXing: immer verfügbar (liegt im Offline-Cache) – einzige Erkennung auf dem iPhone, sonst Rückfallebene.
        // Gelesen wird ein mittlerer Streifen des Kamerabilds (dort liegt der Rahmen) etwa 8× pro Sekunde, nur EAN/UPC
        // und „gründlich“ – schneller und treffsicherer als das ganze Bild alle 0,5 s nach allen Codearten zu durchsuchen.
        let zxStarted = false;
        const startZxing = async () => {
          if (zxStarted || stopped) return;
          zxStarted = true;
          try {
            if (!detector) setStatus('Scanner wird geladen …');
            const mod = await loadZxing();
            if (stopped) return;
            const F = mod.BarcodeFormat;
            const hints = new Map([[2 /* POSSIBLE_FORMATS */, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E]], [3 /* TRY_HARDER */, true]]);
            const reader = new (mod.BrowserMultiFormatOneDReader || mod.BrowserMultiFormatReader)(hints);
            if (!detector) setStatus('');
            const canvas = document.createElement('canvas');
            const ctx2 = canvas.getContext('2d', { willReadFrequently: true });
            let round = 0;
            let zxTimer = 0;
            zxControls = { stop() { clearTimeout(zxTimer); } };
            const scan = () => {
              if (stopped) return;
              const vw = video.videoWidth; const vh = video.videoHeight;
              if (vw && vh && video.readyState >= 2) {
                // abwechselnd breiter und engerer Streifen um die Bildmitte, auf höchstens 1280 px Breite
                const wide = round++ % 2 === 0;
                const sw = Math.round(vw * (wide ? 0.9 : 0.6)); const sh = Math.round(vh * (wide ? 0.5 : 0.32));
                const sx = Math.round((vw - sw) / 2); const sy = Math.round((vh - sh) / 2);
                const scale = Math.min(1, 1280 / sw);
                canvas.width = Math.round(sw * scale); canvas.height = Math.round(sh * scale);
                ctx2.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
                try {
                  const result = reader.decodeFromCanvas(canvas);
                  const text = String(result && (result.getText ? result.getText() : result.text) || '');
                  if (/^\d{6,14}$/.test(text)) { found(text); return; }
                } catch (_) { /* in diesem Bild kein Strichcode */ }
              }
              zxTimer = setTimeout(scan, 120);
            };
            scan();
          } catch (_) {
            if (!detector) setStatus('Automatisches Erkennen konnte nicht geladen werden. Bitte die Nummer eintippen.');
          }
        };
        // Nach ein paar Sekunden ohne Treffer: Tipp zum Abstand (häufigster Grund – zu nah, die Kamera stellt nicht scharf)
        hintTimer = setTimeout(() => { if (!stopped && !status.textContent) setStatus('Unscharf? Etwas weiter weg halten (15 bis 25 cm) oder die Nummer unten eintippen.'); }, 6000);

        let detector = null;
        if ('BarcodeDetector' in window) {
          try {
            // Leere Liste = der Browser kennt die Schnittstelle, kann aber nichts erkennen (z. B. ohne Google-Play-Dienste)
            const all = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
            const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function' ? await window.BarcodeDetector.getSupportedFormats() : null;
            const want = supported ? all.filter((f) => supported.includes(f)) : all;
            if (want.length) detector = new window.BarcodeDetector({ formats: want });
          } catch (_) { detector = null; }
        }
        if (detector) {
          let fails = 0;
          const startedAt = Date.now();
          const tick = async () => {
            if (stopped) return;
            try {
              if (video.readyState >= 2) {
                const codes = await detector.detect(video);
                fails = 0;
                const hit = codes && codes.find((c) => /^\d{6,14}$/.test(String(c.rawValue || '')));
                if (hit) { found(hit.rawValue); return; }
              }
            } catch (_) {
              // Schlägt die eingebaute Erkennung wiederholt fehl, übernimmt ZXing allein
              if (++fails >= 5) { detector = null; startZxing(); return; }
            }
            // Meldet die eingebaute Erkennung nach einigen Sekunden nichts (Barcode-Modul fehlt oder lädt noch), liest ZXing zusätzlich mit
            if (!zxStarted && Date.now() - startedAt > 7000) startZxing();
            loopTimer = setTimeout(tick, 180);
          };
          tick();
          return;
        }
        await startZxing();
      })().catch((e) => { setStatus('Kamera nicht verfügbar. Bitte die Nummer eintippen.'); console.warn('[IRONLOG] Scanner:', e); });
    }
  });
  return handle;
}

Actions['nutri-scan'] = () => openScanner({ mode: 'track', date: nutriDate() });


/**
 * Enter in einem Zwischenfeld soll nicht das ganze Formular absenden (implizites Submit löst sonst den ersten
 * Submit-Knopf aus, z. B. „Speichern & eintragen“) – stattdessen zum nächsten Feld springen bzw. Tastatur schließen.
 */
export function enterMovesOn(root, selector) {
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches(selector)) return;
    e.preventDefault();
    const fields = Array.from(root.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([disabled]), textarea'));
    const next = fields[fields.indexOf(e.target) + 1];
    if (next && next.matches(selector)) next.focus(); else e.target.blur();
  });
}
