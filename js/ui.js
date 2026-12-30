/* Oberflächen-Kern: Delegation, Zurück-Stapel, Toasts, Sheets, Formulare, Tabs, kleine Bausteine. */

import { $, $$, raw, html, cls, icon, clamp, prefersReducedMotion, haptic, patch } from './utils.js';
import { Storage } from './storage.js';
import { animateNumbers } from './ui-motion.js';
import { hasUnsavedEdits } from './training-logic.js';
import { S, Persist } from './state.js';
import { Actions, Changes, Inputs, Views } from './registry.js';

/* ==========================================================================
   05 · OBERFLÄCHEN-KERN
   Ereignis-Delegation, Zurück-Stapel (Android-Zurück / Wischgeste),
   Sheets & Dialoge, Toasts, Formular-Baukasten, Tab-Navigation.
   ========================================================================== */

/* ---------- Fehlerbehandlung ------------------------------------------------ */
export function reportError(err, context = '') {
  console.error('[IRONLOG]', context, err);
  try { toast('Da ist etwas schiefgelaufen. Deine Daten sind unverändert.', { type: 'error' }); } catch (_) { /* Toast noch nicht bereit */ }
}

function runHandler(table, name, el, event) {
  const fn = table[name];
  if (!fn) return;
  try {
    const res = fn(el, event);
    if (res && typeof res.catch === 'function') res.catch((e) => reportError(e, name));
  } catch (e) {
    reportError(e, name);
  }
}

/**
 * Mehrere Fenster: Hat ein anderes Fenster der App inzwischen gespeichert, ist der Stand dieses Fensters
 * veraltet. Dann wird er neu geladen, statt mit alten Kopien weiterzuarbeiten – außer hier wird gerade
 * gearbeitet (ungespeicherte Eingaben, offener Dialog): eigene Eingaben gehen vor.
 */
export function resyncIfStale() {
  if (!Storage.changedElsewhere() || document.visibilityState !== 'visible') return false;
  if (Persist.frozen || Persist.pending || hasUnsavedEdits() || Sheets.stack.length > 0) return false;
  window.location.reload();
  return true;
}

/**
 * Doppeltipp auf dieselbe Stelle: Rückt nach dem ersten Tipp etwas anderes unter den Finger (Liste rutscht nach, Fenster
 * geht zu), soll der zweite das nicht treffen. Wiederholtes Tippen auf denselben Knopf bleibt möglich.
 */
const DOUBLE_TAP_MS = 300;                                      // wie Android selbst
function guardDoubleTap() {
  let last = null;
  document.addEventListener('click', (e) => {
    if (!e.detail || e.target.closest('input, select, textarea, label')) return;      // Tastatur und Felder nie sperren
    const el = e.target.closest('button, a, [data-act]');
    const sig = el ? JSON.stringify(el.dataset) : '';
    const near = last && e.timeStamp - last.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 16;
    if (near && el && el !== last.el && sig !== last.sig) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    last = { t: e.timeStamp, x: e.clientX, y: e.clientY, el, sig };
  }, true);
}

export function initDelegation() {
  guardDoubleTap();
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    if (resyncIfStale()) return;      // veralteter Stand → erst neu laden, dann handeln
    runHandler(Actions, el.dataset.act, el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el) runHandler(Changes, el.dataset.change, el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el) runHandler(Inputs, el.dataset.input, el, e);
  });
  // Rote Meldung im Formular: Sobald du etwas änderst, ist sie erledigt. Vor allen anderen, damit ein Feld beim Tippen selbst neu melden kann
  document.addEventListener('input', (e) => {
    const error = e.target.form && e.target.form.querySelector('.form-error');
    if (error) error.hidden = true;
  }, true);
  // Zahlenfelder: beim Antippen alles markieren → neuer Wert überschreibt direkt
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement && el.hasAttribute('data-select-on-focus')) {
      requestAnimationFrame(() => {
        if (document.activeElement !== el) return;
        try { el.select(); el.setSelectionRange(0, el.value.length); } catch (_) { /* egal */ }
      });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && Sheets.stack.length) {
      const top = Sheets.top();
      if (top && top.opts.dismissible !== false) { e.preventDefault(); Sheets.close(top); }
      return;
    }
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.dataset.enter) {
      e.preventDefault();
      runHandler(Actions, e.target.dataset.enter, e.target, e);
    }
  });
}

/* ---------- Zurück-Stapel ----------------------------------------------------
   Offene Sheets und der Wechsel weg vom Training-Tab sollen von der
   Zurück-Taste/-Geste abgefangen werden: erst das Sheet schließen bzw. zum
   Training zurück, statt die ganze App zu beenden.

   Umsetzung mit GENAU EINEM „Wächter“-Eintrag in der Browser-History, solange
   irgendetwas offen ist. Das vermeidet Wettläufe zwischen history.back() und
   pushState(), wenn ein Dialog schließt und sofort der nächste aufgeht. */
export const Back = {
  stack: [],
  seq: 0,
  guard: false,      // liegt unser Wächter-Eintrag gerade in der History?
  releasing: false,  // läuft gerade unser eigenes history.back()?
  timer: null,

  init() {
    // Die App merkt sich die Scroll-Position je Ansicht selbst. Ohne diese Zeile stellt der Browser nach dem
    // Entfernen des Zurück-Wächters (history.back) die beim Anlegen gemerkte Position wieder her – die Ansicht
    // sprang dadurch nach dem Schließen eines Dialogs oder nach einem Tab-Wechsel an eine alte Stelle.
    try { history.scrollRestoration = 'manual'; } catch (_) { /* nicht unterstützt */ }
    window.addEventListener('popstate', () => {
      if (this.releasing) {            // unser eigenes Aufräumen
        this.releasing = false;
        this.guard = false;
        this.sync();
        return;
      }
      this.guard = false;              // Nutzer hat „Zurück“ ausgelöst → Wächter ist verbraucht
      const top = this.stack.pop();
      if (top) { try { top.onBack(); } catch (e) { reportError(e, 'back'); } }
      this.sync();                     // ist noch etwas offen, Wächter erneut setzen
    });
  },

  push(onBack) {
    const id = ++this.seq;
    this.stack.push({ id, onBack });
    this.sync();
    return id;
  },

  /** Eintrag entfernen, weil etwas per Button/Code geschlossen wurde. */
  remove(id) {
    const i = this.stack.findIndex((x) => x.id === id);
    if (i < 0) return;
    this.stack.splice(i, 1);
    this.sync();
  },

  sync() {
    if (this.releasing) return;        // erst das laufende Zurück abwarten
    clearTimeout(this.timer);
    const need = this.stack.length > 0;
    if (need && !this.guard) {
      try { history.pushState({ ironlog: 'guard' }, ''); this.guard = true; } catch (_) { /* z. B. file:// */ }
    } else if (!need && this.guard) {
      // leicht verzögert: „schließen → sofort wieder öffnen“ soll die History nicht anfassen
      this.timer = setTimeout(() => {
        if (this.stack.length === 0 && this.guard && !this.releasing) {
          this.releasing = true;
          try { history.back(); } catch (_) { this.releasing = false; this.guard = false; }
        }
      }, 80);
    }
  }
};

/* ---------- Tastatur-Abstand --------------------------------------------------
   Fixierte Elemente (Sheets, Toasts) würden auf iOS von der Bildschirmtastatur
   verdeckt. --kb enthält die Höhe des verdeckten Bereichs. */
export function initViewportTracking() {
  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    const hidden = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    // kleine Werte = Browserleisten; bei Pinch-Zoom schrumpft der sichtbare Bereich ebenfalls → keine Tastatur
    const zoomed = Math.abs((vv.scale || 1) - 1) > 0.01;
    const kb = !zoomed && hidden > 80 ? hidden : 0;
    document.documentElement.style.setProperty('--kb', `${kb}px`);
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    document.documentElement.classList.toggle('kb-open', kb > 0);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
}

/* ---------- Toasts ----------------------------------------------------------- */
const TOAST_ICONS = { success: 'check-circle', error: 'alert', warn: 'alert', info: 'info' };
let toastTimer = null;

/**
 * Kurze Rückmeldung am unteren Rand. Optional mit EINER Aktion (z. B. „Rückgängig“).
 * Für alles Wichtige gibt es Dialoge – Toasts verschwinden von selbst.
 */
export function toast(message, { type = 'info', action = null, duration = null } = {}) {
  const host = $('#toast-root');
  if (!host) return;
  clearTimeout(toastTimer);
  host.innerHTML = html`
    <div class="${cls('toast', `toast--${type}`, action && String(message).length > 34 && 'toast--stack')}">
      ${icon(TOAST_ICONS[type] || 'info', 'toast-icon')}
      <span class="toast-msg">${message}</span>
      ${action ? html`<button type="button" class="toast-action" data-toast-action>${action.label}</button>` : ''}
    </div>`.s;
  const el = host.firstElementChild;
  // Offener, hoher Dialog: Die Meldung steht über seinem Hauptknopf, Kopf und Kreuz bleiben frei
  const layer = Sheets.top();
  const tops = layer ? [...layer.el.querySelectorAll('.panel-foot, .btn--primary, .nscan-manual')].map((x) => x.getBoundingClientRect()).filter((r) => r.height && r.top < window.innerHeight) : [];
  const lift = tops.length ? Math.max(0, window.innerHeight - Math.min(...tops.map((r) => r.top))) : 0;
  document.documentElement.style.setProperty('--toast-lift', `${lift}px`);
  // Kurzer Dialog: Darüber ist Platz, dort verdeckt sie gar nichts
  document.documentElement.classList.toggle('toast-top', Boolean(layer) && layer.el.querySelector('.panel').getBoundingClientRect().top > 140);
  const hide = () => {
    if (!el.isConnected) return;
    el.classList.add('is-leaving');
    setTimeout(() => { if (el.isConnected) el.remove(); }, 200);
  };
  if (action) {
    el.querySelector('[data-toast-action]').addEventListener('click', () => {
      clearTimeout(toastTimer);
      hide();
      try { action.run(); } catch (e) { reportError(e, 'toast-action'); }
    });
  }
  const arm = () => { toastTimer = setTimeout(hide, duration || (action ? 10000 : 4000)); }; // mit Aktion bewusst lange sichtbar
  arm();
  swipeAway(el, { onHold: () => clearTimeout(toastTimer), onStay: arm });
}

/** Meldung wegwischen: zur Seite, oder dorthin, wo sie herkam (unten, bei kurzem Dialog oben). Zu kurz gewischt, federt sie zurück. */
function swipeAway(el, { onHold, onStay }) {
  let from = null;
  let axis = '';
  let d = 0;
  const up = document.documentElement.classList.contains('is-locked') && document.documentElement.classList.contains('toast-top') ? -1 : 1;
  const place = (v) => { el.style.transform = axis === 'x' ? `translate3d(${v}px, 0, 0)` : `translate3d(0, ${v}px, 0)`; };
  el.addEventListener('pointerdown', (e) => {
    if (from || el.classList.contains('is-leaving') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    from = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    axis = ''; d = 0;
  });
  el.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (!axis) {
      if (Math.hypot(dx, dy) < 8) return;                                   // noch ein Tipp, z. B. auf „Rückgängig“
      axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      onHold();
      el.classList.add('is-dragging');
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }
    }
    d = axis === 'x' ? dx : dy * up > 0 ? dy : dy * 0.2;                    // in die falsche Richtung nur ein Stück
    place(d);
    el.style.opacity = String(Math.max(0.25, 1 - Math.abs(d) / (axis === 'x' ? el.offsetWidth : 160)));
  });
  const end = (e) => {
    if (!from || e.pointerId !== from.id) return;
    const fast = Math.abs(d) / Math.max(1, performance.now() - from.t) > 0.5;
    from = null;
    if (!axis) return;
    el.classList.remove('is-dragging');
    const right = axis === 'x' || d * up > 0;
    if (e.type === 'pointerup' && right && Math.abs(d) > (fast ? 20 : axis === 'x' ? 80 : 28)) {
      el.classList.add('is-leaving');
      place(Math.sign(d) * (axis === 'x' ? window.innerWidth : 90));
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 200);
    } else {
      el.style.transform = 'none';
      el.style.opacity = '';
      onStay();
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (axis) { e.stopPropagation(); e.preventDefault(); } }, true);      // Wischen über „Rückgängig“ löst es nicht aus
}

/* ---------- Sheets & Dialoge --------------------------------------------------
   Ein Stapel modaler Ebenen. Jede Ebene: role="dialog", Fokus wird hinein-
   und beim Schließen zurückgesetzt, der Hintergrund ist „inert“ (nicht
   bedienbar, nicht scrollbar), Escape/Zurück/Tippen daneben schließt. */
export const Sheets = {
  stack: [],
  seq: 0,

  top() { return this.stack[this.stack.length - 1] || null; },

  /**
   * opts: { title, subtitle, body, footer, variant: 'sheet' | 'dialog',
   *         dismissible, className, onMount(el, handle), onClose(result) }
   */
  open(opts) {
    const root = $('#sheet-root');
    const staleToast = $('#toast-root');
    if (staleToast) staleToast.textContent = ''; // alte Meldungen sollen kein neues Sheet überlagern
    const id = `layer-${++this.seq}`;
    const variant = opts.variant || 'sheet';
    const wrap = document.createElement('div');
    wrap.className = cls('layer', `layer--${variant}`, opts.className);
    wrap.id = id;
    wrap.innerHTML = html`
      <div class="layer-backdrop" data-act="layer-dismiss"></div>
      <section class="panel" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1">
        ${variant === 'sheet' ? html`<div class="panel-grab" aria-hidden="true"><i></i></div>` : ''}
        <header class="panel-head">
          <div class="panel-titles">
            <h2 class="panel-title" id="${id}-title">${opts.title || ''}</h2>
            ${opts.subtitle ? html`<p class="panel-sub">${opts.subtitle}</p>` : ''}
          </div>
          ${opts.dismissible === false ? '' : html`
            <button type="button" class="round" data-act="layer-close" aria-label="Schließen">${icon('x')}</button>`}
        </header>
        <div class="panel-body">${opts.body || ''}</div>
        ${opts.footer ? html`<footer class="panel-foot">${opts.footer}</footer>` : ''}
      </section>`.s;

    const handle = {
      id, el: wrap, opts, closed: false, result: undefined,
      restoreFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      backId: null,
      close: (result) => Sheets.close(handle, result),
      body: () => wrap.querySelector('.panel-body'),
      setBody: (markup) => { patch(wrap.querySelector('.panel-body'), markup); }
    };

    // Hintergrund sperren
    const below = this.top();
    if (below) below.el.setAttribute('inert', '');
    $('#app').setAttribute('inert', '');
    document.documentElement.classList.add('is-locked');

    root.appendChild(wrap);
    this.stack.push(handle);
    handle.backId = Back.push(() => Sheets._dispose(handle));

    if (variant === 'sheet') initSheetDrag(handle);
    if (typeof opts.onMount === 'function') opts.onMount(wrap, handle);

    // Fokus: gewünschtes Feld oder das Panel selbst (synchron, damit iOS die Tastatur zeigt)
    const auto = wrap.querySelector('[data-autofocus]');
    const panel = wrap.querySelector('.panel');
    try { (auto || panel).focus({ preventScroll: true }); } catch (_) { /* egal */ }
    if (auto && typeof auto.select === 'function' && auto.dataset.autofocus === 'select') { try { auto.select(); } catch (_) { /* egal */ } }

    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('is-open')));
    return handle;
  },

  close(handle = this.top(), result) {
    if (!handle || handle.closed) return;
    // Ebenen darüber zuerst schließen
    while (this.top() && this.top() !== handle) this.close(this.top());
    handle.result = result;
    const backId = handle.backId;
    this._dispose(handle);
    Back.remove(backId);
  },

  closeAll() {
    while (this.top()) this.close(this.top());
  },

  _dispose(handle) {
    if (handle.closed) return;
    handle.closed = true;
    const i = this.stack.indexOf(handle);
    if (i >= 0) this.stack.splice(i, 1);
    const el = handle.el;
    el.classList.remove('is-open');
    el.classList.add('is-closing');
    el.setAttribute('inert', '');
    const below = this.top();
    if (below) below.el.removeAttribute('inert');
    else {
      $('#app').removeAttribute('inert');
      document.documentElement.classList.remove('is-locked');
    }
    const done = () => { if (el.isConnected) el.remove(); };
    setTimeout(done, prefersReducedMotion() ? 0 : 280);
    const rf = handle.restoreFocus;
    if (rf && rf.isConnected && typeof rf.focus === 'function' && !(rf instanceof HTMLInputElement)) {
      try { rf.focus({ preventScroll: true }); } catch (_) { /* egal */ }
    }
    if (typeof handle.opts.onClose === 'function') {
      try { handle.opts.onClose(handle.result); } catch (e) { reportError(e, 'sheet-close'); }
    }
  }
};

Actions['layer-close'] = (el) => {
  const layer = el.closest('.layer');
  const handle = Sheets.stack.find((h) => h.el === layer);
  if (handle) Sheets.close(handle);
};
Actions['layer-dismiss'] = (el) => {
  const layer = el.closest('.layer');
  const handle = Sheets.stack.find((h) => h.el === layer);
  if (handle && handle.opts.dismissible !== false) Sheets.close(handle);
};

/** Sheet am Griff / Kopfbereich nach unten ziehen zum Schließen. */
function initSheetDrag(handle) {
  if (handle.opts.dismissible === false) return;
  const panel = handle.el.querySelector('.panel');
  const zones = [handle.el.querySelector('.panel-grab'), handle.el.querySelector('.panel-head')].filter(Boolean);
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;

  const onMove = (e) => {
    if (!dragging) return;
    const rawDy = e.clientY - startY;
    const dy = rawDy < 0 ? rawDy * 0.16 : rawDy;
    const now = performance.now();
    if (now > lastT) velocity = (e.clientY - lastY) / (now - lastT);
    lastY = e.clientY; lastT = now;
    panel.style.transform = `translate3d(0, ${dy}px, 0)`;
  };
  const onEnd = (e) => {
    if (!dragging) return;
    dragging = false;
    panel.classList.remove('is-dragging');
    const dy = Math.max(0, e.clientY - startY);
    panel.style.transform = '';
    if (dy > Math.min(140, panel.offsetHeight * 0.35) || (velocity > 0.6 && dy > 24)) Sheets.close(handle);
  };
  for (const zone of zones) {
    zone.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, select, a')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      startY = lastY = e.clientY;
      lastT = performance.now();
      velocity = 0;
      panel.classList.add('is-dragging');
      try { zone.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }
    });
    zone.addEventListener('pointermove', onMove);
    zone.addEventListener('pointerup', onEnd);
    zone.addEventListener('pointercancel', onEnd);
  }
}

/** Fenster mit Eingaben ohne Speichern geschlossen: ein Tipp holt alles zurück. */
export const toastUnsaved = (reopen) => toast('Nicht gespeichert', { duration: 7000, action: { label: 'Weiter eintragen', run: reopen } });

/* ---- Bestätigung -----------------------------------------------------------
   Ersetzt confirm(): klare Überschrift, Folgen im Text, benannte Buttons.
   Rückgabe: Promise<boolean> */
export function confirmDialog({ title, message = '', details = null, confirmLabel = 'OK', cancelLabel = 'Abbrechen', danger = false, final = false, iconName = null }) {
  return new Promise((resolve) => {
    Sheets.open({
      title,
      variant: 'sheet',
      className: 'layer--confirm',
      body: html`
        ${iconName ? html`<div class="confirm-icon ${danger ? 'is-danger' : ''}">${icon(iconName)}</div>` : ''}
        ${message ? html`<p class="confirm-msg">${message}</p>` : ''}
        ${details || ''}
        <div class="btn-stack">
          <button type="button" class="btn ${final ? 'btn--danger' : danger ? 'btn--danger-soft' : 'btn--primary'} btn--lg btn--wrap" data-confirm="yes">${confirmLabel}</button>
          ${cancelLabel ? html`<button type="button" class="btn ${danger ? 'btn--soft' : 'btn--ghost'} btn--lg" data-confirm="no">${cancelLabel}</button>` : ''}
        </div>`,
      onMount(el, handle) {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-confirm]');
          if (b) handle.close(b.dataset.confirm === 'yes');
        });
      },
      onClose(result) { resolve(result === true); }
    });
  });
}

/**
 * Vor Änderungen an Plan, Übungen und Geräten: Hat ein anderes Fenster gespeichert, während hier ein Dialog offen war,
 * sind die Kopien hier alt und würden dessen Änderungen überschreiben. Dann sagt die App das und lädt neu, statt zu speichern.
 */
let staleOpen = false;
export function changedInOtherWindow() {
  if (!Storage.changedElsewhere()) return false;
  if (staleOpen) return true;
  staleOpen = true;
  Sheets.closeAll();
  confirmDialog({
    title: 'In einem anderen Fenster geändert',
    iconName: 'refresh',
    message: 'IRONLOG ist zweimal offen, und dort wurde gerade gespeichert. Damit davon nichts verloren geht, lädt dieses Fenster neu. Deine letzte Änderung hier bitte danach noch einmal machen.',
    confirmLabel: 'Neu laden',
    cancelLabel: null
  }).then(async () => {
    await Promise.resolve(Persist.pending ? Persist.draftNow() : null).catch(() => {});
    window.location.reload();
  });
  return true;
}

/* ---- Auswahl-Menü (ersetzt die Reihen winziger Icon-Buttons) ---------------
   actions: [{ value, label, icon, danger, disabled, hint }] · Rückgabe: Promise<value|null> */
export function actionSheet({ title, subtitle = '', actions }) {
  return new Promise((resolve) => {
    Sheets.open({
      title,
      subtitle,
      variant: 'sheet',
      className: 'layer--menu',
      body: html`
        <div class="menu-list">
          ${actions.filter(Boolean).map((a) => (a.separator ? html`<div class="menu-sep" role="separator"></div>` : html`
            <button type="button" class="${cls('menu-item', a.danger && 'is-danger', a.selected && 'is-selected')}" data-value="${a.value}"
                    ${a.disabled ? raw('disabled') : ''} ${a.selected ? raw('aria-current="true"') : ''}>
              ${a.icon ? icon(a.icon, 'menu-icon') : ''}
              <span class="menu-label">${a.label}${a.hint ? html`<small>${a.hint}</small>` : ''}</span>
              ${a.selected ? icon('check', 'menu-check') : ''}
            </button>`))}
        </div>`,
      onMount(el, handle) {
        el.addEventListener('click', (e) => {
          const b = e.target.closest('[data-value]');
          if (b && !b.disabled) handle.close(b.dataset.value);
        });
      },
      onClose(result) { resolve(typeof result === 'string' ? result : null); }
    });
  });
}

/* ---- Formular-Sheet (ersetzt prompt()-Ketten) ------------------------------
   fields: [{ name, label, type: text|textarea|select|choice|stepper|switch|custom,
              value, placeholder, options: [{value,label}], required, hint,
              min, max, autofocus, render, read }]
   Rückgabe: Promise<{…werte} | null> */
export function formSheet({ title, subtitle = '', intro = '', fields, submitLabel = 'Speichern', danger = false, extra = null, validate = null, onMount: onFormMount = null }) {
  return new Promise((resolve) => {
    const fid = `form-${++Sheets.seq}`;
    const fieldHtml = (f) => {
      const id = `${fid}-${f.name}`;
      if (f.type === 'custom') return f.render(id);
      const hint = f.hint ? html`<p class="field-hint">${f.hint}</p>` : '';
      if (f.type === 'select') {
        return html`
          <div class="field">
            <label class="field-label" for="${id}">${f.label}</label>
            <div class="select-wrap">
              <select class="input" id="${id}" name="${f.name}">
                ${f.options.map((o) => html`<option value="${o.value}" ${String(o.value) === String(f.value) ? raw('selected') : ''}>${o.label}</option>`)}
              </select>
              ${icon('chevron-down', 'select-chevron')}
            </div>
            ${hint}
          </div>`;
      }
      if (f.type === 'choice') {
        return html`
          <fieldset class="field">
            <legend class="field-label">${f.label}</legend>
            <div class="choice" role="radiogroup">
              ${f.options.map((o) => html`
                <label class="choice-opt">
                  <input type="radio" name="${f.name}" value="${o.value}" ${String(o.value) === String(f.value) ? raw('checked') : ''}>
                  <span><b>${o.label}</b>${o.hint ? html`<small>${o.hint}</small>` : ''}</span>
                </label>`)}
            </div>
            ${hint}
          </fieldset>`;
      }
      if (f.type === 'stepper') {
        return html`
          <div class="field">
            <label class="field-label" for="${id}">${f.label}</label>
            <div class="stepper" data-stepper data-min="${f.min ?? 0}" data-max="${f.max ?? 99}">
              <button type="button" class="stepper-btn" data-step="-1" aria-label="Weniger">${icon('minus')}</button>
              <input class="stepper-input" id="${id}" name="${f.name}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off"
                     value="${f.value ?? 0}" data-select-on-focus>
              <button type="button" class="stepper-btn" data-step="1" aria-label="Mehr">${icon('plus')}</button>
            </div>
            ${hint}
          </div>`;
      }
      if (f.type === 'switch') {
        return html`
          <label class="switch-row">
            <span class="switch-text"><b>${f.label}</b>${f.hint ? html`<small>${f.hint}</small>` : ''}</span>
            <input type="checkbox" class="switch" name="${f.name}" ${f.value ? raw('checked') : ''}>
          </label>`;
      }
      if (f.type === 'textarea') {
        return html`
          <div class="field">
            <label class="field-label" for="${id}">${f.label}</label>
            <textarea class="input input--area" id="${id}" name="${f.name}" rows="${f.rows || 6}" placeholder="${f.placeholder || ''}"
              autocomplete="off" autocapitalize="off" spellcheck="false" ${f.autofocus ? raw('data-autofocus') : ''}>${f.value || ''}</textarea>
            ${hint}
          </div>`;
      }
      return html`
        <div class="field">
          <label class="field-label" for="${id}">${f.label}</label>
          <input class="input" id="${id}" name="${f.name}" type="text" value="${f.value ?? ''}" placeholder="${f.placeholder || ''}"
                 autocomplete="off" autocapitalize="sentences" enterkeyhint="done" maxlength="${f.maxlength || 80}" ${f.inputmode ? raw(`inputmode="${f.inputmode}"`) : ''}
                 ${f.autofocus ? raw(`data-autofocus="${f.autofocus === 'select' ? 'select' : '1'}"`) : ''}>
          ${hint}
        </div>`;
    };

    Sheets.open({
      title,
      subtitle,
      variant: 'sheet',
      body: html`
        <form class="form" id="${fid}" novalidate>
          ${intro ? html`<p class="form-intro">${intro}</p>` : ''}
          ${fields.filter(Boolean).map(fieldHtml)}
          <p class="form-error" role="alert" hidden></p>
          <button type="submit" class="btn ${danger ? 'btn--danger' : 'btn--primary'} btn--lg btn--block">${submitLabel}</button>
          ${extra || ''}
        </form>`,
      onMount(el, handle) {
        const form = el.querySelector('form');
        const errEl = el.querySelector('.form-error');
        if (typeof onFormMount === 'function') onFormMount(form, el, handle);
        el.addEventListener('click', (e) => {
          const step = e.target.closest('[data-step]');
          if (step) {
            const box = step.closest('[data-stepper]');
            const input = box.querySelector('input');
            const next = clamp((parseInt(input.value, 10) || 0) + Number(step.dataset.step), Number(box.dataset.min), Number(box.dataset.max));
            input.value = String(next);
            haptic();
          }
          const ex = e.target.closest('[data-form-extra]');
          if (ex) handle.close({ __extra: ex.dataset.formExtra });
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const values = {};
          for (const f of fields.filter(Boolean)) {
            if (f.type === 'custom') { if (typeof f.read === 'function') f.read(form, values); }
            else if (f.type === 'switch') values[f.name] = form.elements[f.name].checked;
            else if (f.type === 'choice') values[f.name] = (form.querySelector(`input[name="${f.name}"]:checked`) || {}).value ?? f.value;
            else if (f.type === 'stepper') values[f.name] = clamp(parseInt(form.elements[f.name].value, 10) || 0, f.min ?? 0, f.max ?? 99);
            else values[f.name] = String(form.elements[f.name].value || '').trim();
          }
          let error = null;
          const missing = fields.filter(Boolean).find((f) => f.required && !values[f.name]);
          if (missing) error = `Bitte „${missing.label}“ ausfüllen.`;
          if (!error && typeof validate === 'function') error = validate(values);
          if (error) {
            errEl.textContent = error;
            errEl.hidden = false;
            haptic('warn');
            const bad = missing ? form.elements[missing.name] : null;
            if (bad && bad.focus) bad.focus();
            return;
          }
          handle.close(values);
        });
      },
      onClose(result) { resolve(result && typeof result === 'object' ? result : null); }
    });
  });
}

/* ---------- Tab-Navigation --------------------------------------------------- */
const TABS = {
  workout: { title: 'Training' },
  nutrition: { title: 'Ernährung' },
  body: { title: 'Körper' },
  stats: { title: 'Fortschritt' },
  plan: { title: 'Plan' },
  data: { title: 'Einstellungen', under: 'plan' }     // liegt hinter dem Zahnrad im Plan, nicht in der Leiste
};
const tabScroll = {};        // gemerkte Scroll-Position je Tab
let tabBackId = null;

/** Unterseite innerhalb eines Reiters (z. B. Ernährung › Ziele): Die Zurück-Taste ruft onBack auf. */
let subBackId = null;
let subBack = null;
export function enterSub(onBack) {
  leaveSub();
  subBack = onBack;
  subBackId = Back.push(() => { subBackId = null; onBack(); });
}
export function leaveSub() {
  if (subBackId === null) return;
  const id = subBackId;
  subBackId = null;
  Back.remove(id);
}
Actions['sub-back'] = () => { if (subBackId === null) return; haptic(); leaveSub(); subBack(); };
Actions['open-data'] = () => { haptic(); switchTab('data'); enterSub(() => switchTab('plan')); };

export function switchTab(tab, { fromBack = false, keepScroll = false } = {}) {
  if (!TABS[tab]) return;
  const prev = S.ui.tab;
  if (prev !== tab) {
    tabScroll[prev] = window.scrollY;
    leaveSub();
    if (Views[prev] && Views[prev].leave) Views[prev].leave();
  }
  S.ui.tab = tab;

  for (const name of Object.keys(TABS)) {
    const view = $(`#view-${name}`);
    if (!view) continue;
    const active = name === tab;
    view.hidden = !active;
    view.classList.toggle('is-entering', active && prev !== tab);
  }
  $$('.tab').forEach((btn) => {
    const active = btn.dataset.tab === (TABS[tab].under || tab);
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });

  renderView(tab);
  if (prev !== tab) window.scrollTo(0, keepScroll ? (tabScroll[tab] || 0) : 0);

  // Zurück führt von jedem Tab zuerst zum Training
  if (!fromBack) {
    if (tab !== 'workout' && tabBackId === null) {
      tabBackId = Back.push(() => { tabBackId = null; switchTab('workout', { fromBack: true }); });
    } else if (tab === 'workout' && tabBackId !== null) {
      const id = tabBackId;
      tabBackId = null;
      Back.remove(id);
    }
  }
}

export function renderView(tab = S.ui.tab) {
  const view = Views[tab];
  if (!view) return;
  try {
    view.render();
    renderAppBar();
    const viewEl = $(`#view-${tab}`);
    animateNumbers(viewEl);
  } catch (e) {
    reportError(e, `render:${tab}`);
    // Nie eine leere Seite: Kopfzeile trotzdem zeigen und sagen, wie es weitergeht
    try { renderAppBar(); } catch (_) { /* bleibt, wie sie war */ }
    const el = $(`#view-${tab}`);
    if (el && !el.firstElementChild) patch(el, html`<section class="box pad" data-key="render-error"><p class="box-text"><b>Diese Seite lässt sich gerade nicht anzeigen.</b> Deine Daten sind gespeichert. Starte IRONLOG neu und sichere im Plan über das Zahnrad ein Backup.</p><button type="button" class="btn btn--block" style="margin-top:14px" data-act="app-reload">Neu starten</button></section>`);
  }
}

/** Breite einer großen Zahl in Ziffern, ein Komma zählt halb. */
export const amountLen = (v, placeholder = '') => {
  const t = String(v || '') || String(placeholder || '');
  return t ? Math.max(1, t.length - 0.5 * (t.match(/[,.]/g) || []).length) : 1;
};

/** Eine Menge als große Zahl in der Mitte, links Minus, rechts Plus. Ein Tipp auf die Zahl öffnet die Tastatur. step: Schrittweite der Knöpfe (data-n="step"). */
export const amountBox = ({ id, label, value, unit, input, step, placeholder = '0', name = '', focus = true, stepLabel = '' }) => html`
  <div class="amt" style="--len:${amountLen(value, placeholder)}">
    <button type="button" class="amt-btn" data-n="step" data-d="${-step}" aria-label="${stepLabel} weniger">${icon('minus')}</button>
    <span class="amt-val"><label class="sr-only" for="${id}">${label}</label>
      <input class="input num" id="${id}" ${name ? raw(`name="${name}"`) : ''} type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${value}" placeholder="${placeholder}"
             ${focus ? raw('data-autofocus="select"') : ''} data-select-on-focus data-n-input="${input}"><span class="amt-unit" aria-hidden="true">${unit}</span></span>
    <button type="button" class="amt-btn" data-n="step" data-d="${step}" aria-label="${stepLabel} mehr">${icon('plus')}</button>
  </div>`;

/** Runder Knopf im Kopf, links wie rechts dieselbe Form. */
export const roundBtn = (iconName, label, act, attrs = '') => html`<button type="button" class="round" data-act="${act}" ${raw(attrs)} aria-label="${label}">${icon(iconName)}</button>`;

/**
 * Kopfzeile, auf jeder Seite gleich hoch: links ein runder Knopf (lead, auf Unterseiten Zurück), in der Mitte Titel und Unterzeile,
 * rechts ein runder Knopf oder die Uhr (actions). back: { act, label, attrs }.
 */
function renderAppBar() {
  const tab = S.ui.tab;
  const view = Views[tab] || {};
  const info = typeof view.header === 'function' ? view.header() : {};
  const title = $('#bar-title');
  patch($('#bar-lead'), info.back
    ? html`<button type="button" class="round bar-back" data-act="${info.back.act || 'sub-back'}" ${raw(info.back.attrs || '')} aria-label="${info.back.label || 'Zurück'}">${icon('chevron-left')}</button>`
    : (info.lead || ''));
  title.classList.remove('is-long');
  patch(title, info.titleMarkup || html`<span>${info.title || TABS[tab].title}</span>`);
  const sub = $('#bar-sub');
  patch(sub, info.subMarkup || html`${info.subtitle || ''}`);
  sub.hidden = !info.subMarkup && !info.subtitle;
  patch($('#bar-actions'), info.actions || '');
  patch($('#bar-extra'), info.extra || '');
  $('#bar-extra').hidden = !info.extra;
  // Passt der Name nicht in eine Zeile, bekommt er zwei kleinere
  const inner = title.querySelector('.bar-pick') || title;
  title.classList.add('is-measuring');                                 // der Pfeil hängt über den Rand und zählt nicht mit
  const arrow = title.querySelector('.bar-pick .icon') ? 40 : 0;          // Platz für den Pfeil, links wie rechts
  const long = inner.scrollWidth > inner.clientWidth + 1 || title.scrollWidth > title.clientWidth + 1 || (arrow > 0 && inner.offsetWidth + arrow > title.parentElement.clientWidth);
  title.classList.remove('is-measuring');
  title.classList.toggle('is-long', long);
  const bar = $('#appbar');
  const planTab = $('.tab[data-tab="plan"]');
  if (planTab && Views.plan && Views.plan.note) planTab.classList.toggle('has-note', Views.plan.note());
  if (bar && bar.offsetHeight) document.documentElement.style.setProperty('--bar-h', `${bar.offsetHeight}px`);
}

Actions['tab'] = (el) => {
  const tab = el.dataset.tab;
  if (tab === S.ui.tab && subBackId !== null) { haptic(); leaveSub(); subBack(); return; }
  if (tab === S.ui.tab) { window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); return; }
  haptic();
  switchTab(tab, { keepScroll: true });
};

/* ---------- Kleine Bausteine -------------------------------------------------- */
/** Segment-Umschalter mit gleitender Markierung. */
export function segmented({ act, value, options, label, small = false }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return html`
    <div class="${cls('seg', small && 'seg--sm')}" role="group" aria-label="${label}" style="--seg-n:${options.length};--seg-i:${idx}">
      ${options.map((o) => html`
        <button type="button" class="${cls('seg-btn', o.value === value && 'is-active')}" aria-pressed="${o.value === value ? 'true' : 'false'}"
                data-act="${act}" data-v="${o.value}">${o.label}</button>`)}
    </div>`;
}

export function emptyState({ iconName = 'info', title, text = '', action = null }) {
  return html`
    <div class="empty">
      <div class="empty-icon">${icon(iconName)}</div>
      <h3 class="empty-title">${title}</h3>
      ${text ? html`<p class="empty-text">${text}</p>` : ''}
      ${action || ''}
    </div>`;
}
