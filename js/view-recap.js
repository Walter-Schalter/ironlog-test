/* Workout-Recap-Karte. */

import { html, cls, icon, haptic } from './utils.js';
import { weightOn, sessionEnergy } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { RECAP_STYLES, buildRecapData, renderRecapCanvas, exportRecapPng, recapAccent, loadRecapFont } from './recap.js';
import { sessionSummary } from './training-logic.js';
import { S } from './state.js';
import { toast, Sheets } from './ui.js';
import { Actions } from './registry.js';
import { App } from './view-data.js';

/** Bild-Datei fürs Teilen-Menü des Handys – null, wo der Browser keine Bilder teilen kann. */
function recapShareFile(blob, filename) {
  if (!blob || !(navigator.canShare && navigator.share)) return null;
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch (_) { return null; }
}

function openRecapStudio(session) {
  if (!session) return;
  let style = document.documentElement.dataset.kind === 'light' ? 'light' : 'dark';
  const burned = sessionEnergy(session, weightOn(Nutri.weights, session.date)).kcal;
  const data = buildRecapData({
    session,
    kcal: burned ? Math.max(10, Math.round(burned / 10) * 10) : 0,        // auf Zehner, wie im Verlauf
    sessions: S.sessions,
    exercises: S.exercises,
    machines: S.machines
  });
  const themeAcc = window.getComputedStyle ? getComputedStyle(document.documentElement).getPropertyValue('--acc') : '';
  const filename = `ironlog-recap-${session.date}.png`;
  // Teilen-Menü, wo es Bilder annimmt (auf Android zusätzlich „Speichern“). WebView-App und iPhone ohne Bild-Teilen:
  // das fertige Bild anzeigen – dort bewirkt ein Download nichts. Sonst als PNG herunterladen.
  const canShare = Boolean(recapShareFile(new Blob(['x'], { type: 'image/png' }), filename));
  const inlineOnly = !canShare && (App.isIos || /;\s*wv\)/.test(navigator.userAgent));

  Sheets.open({
    title: 'Training teilen',
    className: 'layer--tall',
    body: html`
      <div class="recap-sheet">
        <div class="seg" role="group" aria-label="Aussehen" style="--seg-n:${RECAP_STYLES.length};--seg-i:${RECAP_STYLES.findIndex((st) => st.id === style)}">
          ${RECAP_STYLES.map((st) => html`<button type="button" class="${cls('seg-btn', st.id === style && 'is-active')}" data-recap-style="${st.id}">${st.label}</button>`)}
        </div>
        <div class="${cls('recap-preview-wrap', `is-${style}`)}">
          <canvas class="recap-canvas" id="recap-canvas"></canvas>
        </div>
        <p class="recap-hint" role="status" hidden></p>
      </div>`,
    footer: html`
      <div class="${cls(canShare && !App.isIos && 'btn-row')}">
        <button type="button" class="btn btn--primary btn--lg btn--block" data-recap-export>${canShare
          ? html`${icon('share')}Bild teilen` : inlineOnly ? html`${icon('image')}Bild anzeigen` : html`${icon('download')}Bild speichern`}</button>
        ${canShare && !App.isIos ? html`<button type="button" class="btn btn--lg btn--block" data-recap-export="save">${icon('download')}Speichern</button>` : ''}
      </div>`,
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
          img.alt = `Training als Bild: ${data.splitTitle}`;
          img.src = String(fr.result);                  // data:-Adresse: lässt sich auf dem iPhone in die Fotos sichern
          canvas.hidden = true;
          canvas.after(img);
          shown = img;
          hint.textContent = App.isIos
            ? 'Bild gedrückt halten und „In Fotos sichern“ wählen.'
            : 'Hier kann die App keine Bilder speichern. Mach ein Bildschirmfoto oder öffne IRONLOG im Browser.';
          hint.hidden = false;
          res();
        };
        fr.onerror = () => res();
        fr.readAsDataURL(png);
      });
      const draw = () => {
        hideImage();
        renderRecapCanvas(canvas, data, { style, accent: recapAccent(themeAcc, style === 'light') });
        blob = null;
        try { canvas.toBlob((b) => { blob = b; }, 'image/png'); } catch (_) { /* Export meldet den Fehler */ }
      };
      draw();
      loadRecapFont().then((late) => { if (late && canvas.isConnected && !shown) draw(); });
      el.addEventListener('click', async (e) => {
        const sb = e.target.closest('[data-recap-style]');
        if (sb) {
          style = sb.dataset.recapStyle;
          const idx = Math.max(0, RECAP_STYLES.findIndex((st) => st.id === style));
          const seg = el.querySelector('.seg');
          el.querySelector('.recap-preview-wrap').className = `recap-preview-wrap is-${style}`;
          if (seg) seg.style.setProperty('--seg-i', String(idx));
          el.querySelectorAll('[data-recap-style]').forEach((b) => b.classList.toggle('is-active', b.dataset.recapStyle === style));
          draw();
          haptic();
          return;
        }
        const go = e.target.closest('[data-recap-export]');
        if (!go || busy) return;
        busy = true;
        try {
          if ((canShare && go.dataset.recapExport !== 'save') || inlineOnly) {
            const png = blob || await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG-Erzeugung fehlgeschlagen'))), 'image/png'));
            if (inlineOnly) { await showImage(png); return; }
            try {
              await navigator.share({ files: [recapShareFile(png, filename)], title: 'Mein Training' });
              haptic('success');
              toast('Geteilt', { type: 'success' });
            } catch (err) {
              // Abbrechen im Teilen-Menü: nichts tun. Jeder andere Fehler (z. B. Safari lässt das Teilen nicht zu):
              // kein stiller Download, sondern das Bild zum Gedrückt-halten.
              if (!err || err.name !== 'AbortError') await showImage(png);
            }
            return;
          }
          await exportRecapPng(canvas, filename);
          haptic('success');
          toast('Bild gespeichert', { type: 'success' });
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
  if (d && d.editDirty) { toast('Speichere zuerst deine Änderungen. Das Bild zeigt die gespeicherte Einheit.', { type: 'warn' }); return; }
  if (sess) openRecapStudio(sess);
};

Actions['log-recap'] = (el) => {
  const sess = S.sessions.find((s) => s.id === el.dataset.id);
  if (sess) openRecapStudio(sess);
};
