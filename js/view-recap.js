/* Workout-Recap-Karte. */

import { html, cls, icon, haptic } from './utils.js';
import { RECAP_STYLES, buildRecapData, renderRecapCanvas, exportRecapPng, recapAccent } from './recap.js';
import { sessionSummary } from './training-logic.js';
import { S } from './state.js';
import { toast, Sheets } from './ui.js';
import { Actions } from './registry.js';
import { App } from './view-data.js';
import { weightOn, sessionEnergy } from './body-logic.js';
import { Nutri } from './nutrition-store.js';

/* ==========================================================================
   15 · IRONLOG 4.0 POWER FEATURES (Heatmap, Recap, Vorlagen)
   ========================================================================== */

/** Bild-Datei fürs Teilen-Menü des iPhones („Bild sichern“ legt die Karte in die Fotos) – null, wo das nicht geht. */
function recapShareFile(blob, filename) {
  if (!blob || !App.isIos || !(navigator.canShare && navigator.share)) return null;
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch (_) { return null; }
}

function openRecapStudio(session) {
  if (!session) return;
  let style = 'oled';
  const energy = sessionEnergy(session, weightOn(Nutri.weights, session.date));
  const data = buildRecapData({
    session,
    sessions: S.sessions,
    exercises: S.exercises,
    machines: S.machines,
    kcal: energy.kcal
  });
  // Die Karte ist immer dunkel: Akzente der hellen Farbschemata werden dafür aufgehellt
  const accent = recapAccent(window.getComputedStyle ? getComputedStyle(document.documentElement).getPropertyValue('--accent') : '');
  const filename = `ironlog-recap-${session.date}.png`;
  // iPhone: Teilen-Menü (zuverlässig auch in der Home-Bildschirm-App). Android-App (WebView) und iPhone ohne Bild-Teilen:
  // das fertige Bild anzeigen – dort bewirkt ein Download nichts. Sonst wie bisher als PNG herunterladen.
  const canShare = Boolean(recapShareFile(new Blob(['x'], { type: 'image/png' }), filename));
  const inlineOnly = !canShare && (App.isIos || /;\s*wv\)/.test(navigator.userAgent));

  Sheets.open({
    title: 'Workout-Recap',
    subtitle: `${data.splitTitle} · ${data.dateLabel}`,
    className: 'layer--tall',
    body: html`
      <div class="recap-sheet">
        <div class="recap-styles" role="group" aria-label="Kartenstil" style="--seg-n:${RECAP_STYLES.length};--seg-i:0">
          ${RECAP_STYLES.map((st) => html`<button type="button" class="${cls('recap-style-btn', st.id === style && 'is-active')}" data-recap-style="${st.id}">${st.label}</button>`)}
        </div>
        <div class="recap-preview-wrap">
          <canvas class="recap-canvas" id="recap-canvas"></canvas>
        </div>
        <p class="recap-hint" role="status" hidden></p>
      </div>`,
    footer: html`<button type="button" class="btn btn--primary btn--lg btn--block" data-recap-export>${canShare
      ? html`${icon('share')}Recap teilen oder sichern`
      : inlineOnly ? html`${icon('image')}Recap als Bild anzeigen` : html`${icon('download')}Recap als PNG speichern`}</button>`,
    onMount(el) {
      const canvas = el.querySelector('#recap-canvas');
      const hint = el.querySelector('.recap-hint');
      let blob = null;                                  // fertiges Bild liegt bereit – Teilen muss direkt auf das Antippen folgen
      let shown = null;                                 // angezeigtes Bild (Gedrückt-halten-Weg)
      let busy = false;                                 // ein Export zur Zeit – ein Doppeltipp startet keinen zweiten
      const hideImage = () => { if (shown) { shown.remove(); shown = null; } canvas.hidden = false; hint.hidden = true; hint.textContent = ''; };
      const showImage = (png) => new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => {
          hideImage();
          const img = document.createElement('img');
          img.className = 'recap-canvas recap-img';
          img.alt = `Recap-Karte: ${data.splitTitle}`;
          img.src = String(fr.result);                  // data:-Adresse: lässt sich auf dem iPhone in die Fotos sichern
          canvas.hidden = true;
          canvas.after(img);
          shown = img;
          hint.textContent = App.isIos
            ? 'Bild gedrückt halten und „In Fotos sichern“ wählen.'
            : 'Diese App kann hier keine Bilder speichern – mach ein Bildschirmfoto der Karte oder öffne IRONLOG im Browser.';
          hint.hidden = false;
          res();
        };
        fr.onerror = () => res();
        fr.readAsDataURL(png);
      });
      const draw = () => {
        hideImage();
        renderRecapCanvas(canvas, data, { style, accent });
        blob = null;
        try { canvas.toBlob((b) => { blob = b; }, 'image/png'); } catch (_) { /* Export meldet den Fehler */ }
      };
      draw();
      el.addEventListener('click', async (e) => {
        const sb = e.target.closest('[data-recap-style]');
        if (sb) {
          style = sb.dataset.recapStyle;
          const idx = Math.max(0, RECAP_STYLES.findIndex((st) => st.id === style));
          const seg = el.querySelector('.recap-styles');
          if (seg) seg.style.setProperty('--seg-i', String(idx));
          el.querySelectorAll('[data-recap-style]').forEach((b) => b.classList.toggle('is-active', b.dataset.recapStyle === style));
          draw();
          haptic();
          return;
        }
        if (!e.target.closest('[data-recap-export]') || busy) return;
        busy = true;
        try {
          if (canShare || inlineOnly) {
            const png = blob || await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG-Erzeugung fehlgeschlagen'))), 'image/png'));
            if (inlineOnly) { await showImage(png); return; }
            try {
              await navigator.share({ files: [recapShareFile(png, filename)], title: 'IRONLOG Workout-Recap' });
              haptic('success');
              toast('Recap geteilt', { type: 'success' });
            } catch (err) {
              // Abbrechen im Teilen-Menü: nichts tun. Jeder andere Fehler (z. B. Safari lässt das Teilen nicht zu):
              // kein stiller Download, sondern das Bild zum Gedrückt-halten.
              if (!err || err.name !== 'AbortError') await showImage(png);
            }
            return;
          }
          await exportRecapPng(canvas, filename);
          haptic('success');
          toast('Recap-PNG heruntergeladen', { type: 'success' });
        } catch (_) {
          toast('Export nicht möglich', { type: 'warn' });
        } finally {
          busy = false;
        }
      });
    }
  });
}

/** Arbeitssätze der gespeicherten Fassung der geöffneten Einheit (Recap nur, wenn es etwas zu zeigen gibt). */
export function savedWorkSets(d) {
  const sess = d && d.editingSessionId ? S.sessions.find((s) => s.id === d.editingSessionId) : null;
  return sess ? sessionSummary(sess).sets : 0;
}

Actions['open-recap'] = () => {
  const d = S.draft;
  const sess = d && d.editingSessionId ? S.sessions.find((s) => s.id === d.editingSessionId) : null;
  if (d && d.editDirty) { toast('Speichere zuerst deine Änderungen – der Recap zeigt die gespeicherte Einheit.', { type: 'warn' }); return; }
  if (sess) openRecapStudio(sess);
};

Actions['log-recap'] = (el) => {
  const sess = S.sessions.find((s) => s.id === el.dataset.id);
  if (sess) openRecapStudio(sess);
};
