/* Ansicht Daten: Farbschema, Backup-Dateien, App und Werkzeuge, „Was ist neu?“. */

import { APP_VERSION, DAY_MS, THEME_KEY, TEST_THEME, THEMES, themeById, CHANGELOG } from './constants.js';
import {
  $, raw, html, cls, icon, toIso, todayIso, fmtDate, fmtAgo, fmtNum, plural, haptic, patch
} from './utils.js';
import { Storage } from './storage.js';
import { isWorkoutSession } from './workout-math.js';
import { openDay, refreshPristineDraft } from './training-logic.js';
import { S, adoptLocalStorageOrphans, dismissLocalStorageOrphans, Persist } from './state.js';
import {
  buildBackupPayload, parseBackup, restorePreUpdateSnapshot, applyBackup, hasDemoSessions, seedDemoSessions,
  removeDemoSessions, clearAllSessions, factoryReset
} from './backup.js';
import {
  reportError, toast, Sheets, confirmDialog, formSheet, switchTab, renderView, infoNote, isFoldOpen
} from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { choiceDialog } from './dialogs.js';
import { Nutri } from './nutrition-store.js';
import { openNutritionImport } from './view-nutrition.js';
import { restartApp } from './app.js';

/* ==========================================================================
   12 · DATEN
   Backup (Datei teilen/sichern, Text), Wiederherstellen mit Prüfung und
   Rückfrage, App-Installation, Speicherstatus und Werkzeuge.
   ========================================================================== */

/* ---------- Farbschema --------------------------------------------------------------------
   Reine Geräte-Einstellung (localStorage „ironlogtest_theme“), kein Teil des Backups. Die Farben selbst stehen
   im CSS ([data-theme]); hier nur Liste, Anwenden und Merken. */
export function storedTheme() {
  try { return themeById(localStorage.getItem(THEME_KEY) || TEST_THEME).id; } catch (_) { return THEMES[0].id; }
}
/** Schema anwenden: Attribute am <html>, Farbe der Browser-/Statusleiste, native Bedienelemente hell/dunkel. */
export function applyTheme(id, { persist = false } = {}) {
  const t = themeById(id);
  const root = document.documentElement;
  if (t.id === THEMES[0].id) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t.id);
  if (t.kind === 'light') root.setAttribute('data-kind', 'light'); else root.removeAttribute('data-kind');
  const css = window.getComputedStyle ? getComputedStyle(root) : null;
  const strip = css ? css.getPropertyValue('--status-strip').trim() : '';
  const bg = css ? css.getPropertyValue('--bg').trim() : '';
  const metaColor = document.querySelector('meta[name="theme-color"]');
  if (metaColor) metaColor.setAttribute('content', (strip && strip !== 'transparent' && App.isIos && App.isStandalone ? strip : bg) || '#000000');
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  // „only“: Chrome/WebView dürfen die Seite nicht selbst umfärben (Auto-Dunkelmodus, algorithmisches Abdunkeln)
  if (metaScheme) metaScheme.setAttribute('content', `only ${t.kind}`);
  if (persist) { try { localStorage.setItem(THEME_KEY, t.id); } catch (_) { /* gilt dann nur bis zum Schließen */ } }
  return t;
}
Actions['theme'] = (el) => {
  const t = applyTheme(el.dataset.id, { persist: true });
  haptic();
  renderView('data');
  toast(`Farbschema „${t.name}“`, { type: 'success', duration: 1400 });
};
/** Auswahl unter Daten: jede Kachel ist eine kleine Vorschau in ihren eigenen Farben. */
function themePickerMarkup() {
  const cur = document.documentElement.getAttribute('data-theme') || THEMES[0].id;
  const active = THEMES.find((t) => t.id === cur) || THEMES[0];
  const open = isFoldOpen('data-theme');
  return html`
    <section class="card" aria-labelledby="data-theme-title">
      <button type="button" class="card-head fold-toggle fold-theme-head" data-act="fold-card" data-fold="data-theme" aria-expanded="${open ? 'true' : 'false'}" aria-controls="fold-data-theme">
        <span class="fold-btn-text">
          <h3 class="card-title fold-theme-title" id="data-theme-title">
            <span class="fold-theme-dot" aria-hidden="true"></span>
            <span>${active.name}</span>
          </h3>
          <p class="card-sub">${active.note} · ${THEMES.length} Farbschemata</p>
        </span>
        ${icon('chevron-down', 'fold-chevron')}
      </button>
      ${open ? html`
        <div class="themes themes--inside" id="fold-data-theme" role="radiogroup" aria-label="Farbschema">
          ${THEMES.map((t) => html`
            <button type="button" class="${cls('theme-opt', t.id === cur && 'is-active')}" role="radio" aria-checked="${t.id === cur ? 'true' : 'false'}"
                    data-act="theme" data-id="${t.id}" data-theme="${t.id}" data-key="theme-${t.id}">
              <span class="theme-prev" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="theme-name">${t.name}${t.id === cur ? icon('check') : ''}</span>
              <span class="theme-sub">${t.note}</span>
            </button>`)}
        </div>` : ''}
    </section>`;
}

export const App = {
  installPrompt: null,
  isIos: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  isStandalone: false,
  persisted: null,
  updateReady: false,      // eine neue Fassung liegt bereit (Service Worker)
  updateAnnounced: false
};

export function detectStandalone() {
  const mm = (q) => (window.matchMedia ? window.matchMedia(q).matches : false);
  App.isStandalone = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)') || navigator.standalone === true;
  return App.isStandalone;
}

Views.data = {
  header() { return { title: 'Daten' }; },
  render() { patch($('#view-data'), dataMarkup()); }
};

function dataMarkup() {
  const demo = hasDemoSessions();
  const workouts = S.sessions.filter(isWorkoutSession).length;
  const backupSub = S.lastBackupAt
    ? `Letztes Backup: ${fmtAgo(S.lastBackupAt)} (${fmtDate(toIso(new Date(S.lastBackupAt)), 'numeric')})`
    : (S.sessions.length || Nutri.log.length ? 'Noch kein Backup erstellt' : 'Training, Plan, Ziele und Ernährung in einer Datei');
  // Safari löscht Website-Daten nach 7 Tagen ohne Besuch, solange die App nicht auf dem Home-Bildschirm liegt → früher erinnern
  const iosTab = App.isIos && !App.isStandalone && App.persisted !== true;
  const backupDays = iosTab ? 7 : 30;
  const backupOld = (S.sessions.length > 0 || Nutri.log.length > 0) && (!S.lastBackupAt || Date.now() - S.lastBackupAt > backupDays * DAY_MS);

  let storageTitle = 'Speicher';
  let storageSub = 'Daten liegen lokal auf diesem Gerät';
  let storageIcon = 'shield';
  let storageKind = 'accent';
  if (Storage.mode === 'memory') {
    storageSub = 'Dieser Browser erlaubt kein dauerhaftes Speichern – Eingaben gehen beim Schließen verloren.';
    storageIcon = 'alert'; storageKind = 'danger';
  } else if (Storage.mode === 'ls') {
    storageSub = 'Eingeschränkter Ersatzspeicher aktiv. Bitte regelmäßig ein Backup erstellen.';
    storageIcon = 'alert'; storageKind = 'warn';
  } else if (App.persisted === true) {
    storageSub = 'Lokal auf diesem Gerät, vor automatischem Löschen geschützt';
  } else if (App.persisted === false) {
    storageSub = App.isStandalone
      ? 'Lokal auf diesem Gerät gespeichert'
      : (App.isIos
        ? 'Im Safari-Tab gespeichert. Safari löscht diese Daten nach 7 Tagen ohne Besuch – auf dem Home-Bildschirm sind sie geschützt.'
        : 'Lokal im Browser gespeichert. Als App installiert sind die Daten besser geschützt.');
    storageKind = App.isStandalone ? 'accent' : (App.isIos ? 'warn' : 'plain');
  }

  let installRow = '';
  if (App.isStandalone) {
    installRow = html`
      <div class="row">
        <span class="row-icon row-icon--accent">${icon('phone')}</span>
        <span class="row-text"><span class="row-title">Als App installiert</span><span class="row-sub">Startet vom Home-Bildschirm, auch ohne Internet</span></span>
        <span class="row-end" style="color:var(--accent)">${icon('check')}</span>
      </div>`;
  } else if (App.installPrompt) {
    installRow = html`
      <button type="button" class="row" data-act="install-app">
        <span class="row-icon row-icon--accent">${icon('phone')}</span>
        <span class="row-text"><span class="row-title">App installieren</span><span class="row-sub">Auf den Home-Bildschirm legen – startet wie eine normale App</span></span>
        <span class="row-end">${icon('chevron-right')}</span>
      </button>`;
  } else {
    installRow = html`
      <button type="button" class="row" data-act="install-help">
        <span class="row-icon">${icon('phone')}</span>
        <span class="row-text"><span class="row-title">Zum Home-Bildschirm hinzufügen</span><span class="row-sub">So installierst du IRONLOG als App</span></span>
        <span class="row-end">${icon('chevron-right')}</span>
      </button>`;
  }

  return html`
    <section class="data-section" aria-labelledby="sec-backup">
      <h2 class="section-title" id="sec-backup">Backup</h2>
      ${backupOld ? html`
        <div class="notice notice--warn">
          ${icon('alert')}
          <div class="notice-text"><b>${S.lastBackupAt ? `Dein letztes Backup ist über ${iosTab ? 'eine Woche' : 'einen Monat'} alt` : 'Du hast noch kein Backup'}</b><span>${iosTab
            ? 'Safari löscht Website-Daten nach 7 Tagen ohne Besuch. Sichere ein Backup oder leg IRONLOG auf den Home-Bildschirm.'
            : 'Deine Trainings- und Ernährungsdaten liegen nur auf diesem Gerät.'}</span></div>
        </div>` : ''}
      ${S.lsOrphans ? html`
        <div class="notice notice--warn">
          ${icon('alert')}
          <div class="notice-text">
            <b>${plural(S.lsOrphans.sessions.length, 'weiterer Eintrag', 'weitere Einträge')} gefunden</b>
            <span>Aus einer früheren Sitzung, in der die Datenbank nicht erreichbar war.</span>
          </div>
          <button type="button" class="btn btn--sm btn--soft" data-act="ls-rescue">Ansehen</button>
        </div>` : ''}
      <div class="group">
        <button type="button" class="row" data-act="backup-export">
          <span class="row-icon row-icon--accent">${icon('download')}</span>
          <span class="row-text"><span class="row-title">Backup erstellen</span><span class="row-sub">${backupSub}</span></span>
          <span class="row-end">${icon('chevron-right')}</span>
        </button>
        <label class="row file-row">
          <span class="row-icon">${icon('upload')}</span>
          <span class="row-text"><span class="row-title">Backup aus Datei laden</span><span class="row-sub">Gesicherte .json-Datei auswählen</span></span>
          <span class="row-end">${icon('chevron-right')}</span>
          <input type="file" ${App.isIos ? '' : raw('accept=".json,.txt,application/json,text/plain"')} data-change="backup-file" aria-label="Backup-Datei auswählen">
        </label>
        <button type="button" class="row" data-act="nutri-import">
          <span class="row-icon">${icon('apple')}</span>
          <span class="row-text"><span class="row-title">Ernährung & Körper hinzufügen</span><span class="row-sub">JSON, IRONLOG-Backup oder Samsung-Health-CSV · vorhandene Daten bleiben</span></span>
          <span class="row-end">${icon('chevron-right')}</span>
        </button>
        <button type="button" class="row" data-act="backup-paste">
          <span class="row-icon">${icon('clipboard')}</span>
          <span class="row-text"><span class="row-title">Backup als Text einfügen</span><span class="row-sub">Kopierten Backup-Text wiederherstellen</span></span>
          <span class="row-end">${icon('chevron-right')}</span>
        </button>
        ${S.preUpdate ? html`
          <button type="button" class="row" data-act="preupdate-open">
            <span class="row-icon">${icon('shield')}</span>
            <span class="row-text">
              <span class="row-title">Sicherung vor dem Update</span>
              <span class="row-sub">Stand vom ${fmtDate(toIso(new Date(S.preUpdate.takenAt)), 'numeric')} · ${plural(S.preUpdate.sessions, 'Eintrag', 'Einträge')}</span>
            </span>
            <span class="row-end">${icon('chevron-right')}</span>
          </button>` : ''}
      </div>
      <div style="padding:0 6px">${infoNote('backup', 'IRONLOG speichert alles nur auf diesem Gerät – ohne Konto, ohne Cloud. Ein Backup schützt bei Handywechsel oder gelöschten Browserdaten und lässt sich auf einem anderen Gerät wieder einspielen.', 'Warum ein Backup?')}</div>
    </section>

    <section class="data-section" aria-labelledby="sec-theme">
      <h2 class="section-title" id="sec-theme">Farbschema</h2>
      ${themePickerMarkup()}
      ${/SamsungBrowser/i.test(navigator.userAgent) ? html`
        <div class="notice" data-key="samsung-dark">
          ${icon('alert')}
          <div class="notice-text"><b>Farben sehen anders aus oder alles ist dunkel?</b><span>Samsung Internet färbt Websites im Dunkelmodus selbst um – das kann IRONLOG nicht abschalten. Abhilfe: in Samsung Internet unter Einstellungen den Punkt „Dunkelmodus für Webinhalte erzwingen“ (je nach Version unter „Seitenansicht“ oder „Dunkelmodus“) ausschalten – oder IRONLOG in Chrome öffnen.</span></div>
        </div>` : ''}
    </section>

    <section class="data-section" aria-labelledby="sec-app">
      <h2 class="section-title" id="sec-app">App</h2>
      <div class="group">
        ${App.updateReady ? html`
          <button type="button" class="row" data-act="app-reload">
            <span class="row-icon row-icon--accent">${icon('refresh')}</span>
            <span class="row-text"><span class="row-title">Neue Version verfügbar</span><span class="row-sub">Tippen, um die App neu zu laden</span></span>
            <span class="row-end">${icon('chevron-right')}</span>
          </button>` : ''}
        ${installRow}
        <div class="row">
          <span class="${cls('row-icon', storageKind !== 'plain' && `row-icon--${storageKind}`)}">${icon(storageIcon)}</span>
          <span class="row-text"><span class="row-title">${storageTitle}</span><span class="row-sub">${storageSub}</span></span>
        </div>
      </div>
    </section>

    <section class="data-section" aria-labelledby="sec-tools">
      <h2 class="section-title" id="sec-tools">Werkzeuge</h2>
      <div class="group">
        <button type="button" class="row" data-act="demo-toggle">
          <span class="row-icon">${icon('flask')}</span>
          <span class="row-text">
            <span class="row-title">${demo ? 'Demo-Verlauf entfernen' : 'Demo-Verlauf laden'}</span>
            <span class="row-sub">${demo ? 'Löscht nur die Beispiel-Einheiten' : 'Beispiel-Einheiten zum Ausprobieren der Statistik'}</span>
          </span>
          <span class="row-end">${icon('chevron-right')}</span>
        </button>
        <button type="button" class="row is-danger" data-act="clear-sessions" ${S.sessions.length ? '' : raw('disabled')}>
          <span class="row-icon row-icon--danger">${icon('trash')}</span>
          <span class="row-text"><span class="row-title">Alle Einheiten löschen</span><span class="row-sub">Plan, Übungen und Geräte bleiben erhalten</span></span>
        </button>
        <button type="button" class="row is-danger" data-act="nutri-clear" ${Nutri.log.length || Nutri.foods.length || Nutri.goals.length || Nutri.weights.length ? '' : raw('disabled')}>
          <span class="row-icon row-icon--danger">${icon('apple')}</span>
          <span class="row-text"><span class="row-title">Ernährungsdaten löschen</span><span class="row-sub">Einträge, Lebensmittel, Ziele, Gewicht und Körperprofil – Training bleibt erhalten</span></span>
        </button>
        <button type="button" class="row is-danger" data-act="factory-reset">
          <span class="row-icon row-icon--danger">${icon('undo')}</span>
          <span class="row-text"><span class="row-title">Auf Werkseinstellungen zurücksetzen</span><span class="row-sub">Löscht alles und stellt den Start-Plan wieder her</span></span>
        </button>
      </div>
    </section>

    <p class="app-foot">
      <b>IRONLOG Test</b><br>
      <button type="button" class="text-btn app-foot-btn" data-act="changelog">Version ${APP_VERSION} · Was ist neu?</button><br>
      ${plural(workouts, 'Einheit', 'Einheiten')} · ${plural(S.exercises.length, 'Übung', 'Übungen')} · ${plural(S.machines.length, 'Gerät', 'Geräte')} · ${plural(Nutri.foods.length, 'Lebensmittel', 'Lebensmittel')}
    </p>`;
}

/* ---------- Backup erstellen ------------------------------------------------------ */
function markBackupDone() {
  S.lastBackupAt = Date.now();
  Storage.bg(Storage.setMeta('lastBackupAt', S.lastBackupAt));
  if (S.ui.tab === 'data') renderView('data');
}

/**
 * Download per Link. Gibt nur zurück, ob der Download ANGESTOSSEN werden konnte – ob die Datei wirklich
 * ankommt, kann eine Web-App nicht prüfen (Android-PWAs verschlucken Downloads je nach Browser still).
 * Der Link bleibt kurz im Dokument und die Blob-Adresse lange gültig, damit langsame Geräte sie noch lesen.
 */
function downloadTextFile(filename, text, mime = 'application/json') {
  try {
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); }, 1500);
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return true;
  } catch (err) {
    console.warn('[IRONLOG] Download nicht möglich:', err);
    return false;
  }
}


/* ---------- Android-App (WebView-Hülle) ------------------------------------------------
   In einer selbst gebauten Android-App (WebView) gibt es weder Downloads noch Teilen-Menü noch
   „Speichern unter“, und die Kamera nur, wenn die App sie freigibt. Stellt die App die Brücke
   window.IronlogNative bereit, speichert IRONLOG darüber direkt als Datei.
   ------------------------------------------------------------------------------------------ */
/** Android-WebView erkennt man am „; wv)“ im User-Agent (Chrome-Tabs/TWA haben das nicht). */
const isAndroidWebView = () => /;\s*wv\)/.test(navigator.userAgent) || Boolean(window.IronlogNative);
const nativeBridge = () => (window.IronlogNative && typeof window.IronlogNative.saveFile === 'function' ? window.IronlogNative : null);
let nativeSaveCallback = null;
/** Rückmeldung der Android-Seite: window.__ironlogNativeSaved(true|false, "Dateiname" | "Fehlertext") */
window.__ironlogNativeSaved = (ok, info) => {
  const cb = nativeSaveCallback;
  nativeSaveCallback = null;
  if (cb) { try { cb(Boolean(ok), String(info || '')); } catch (e) { console.warn('[IRONLOG] Native-Rückmeldung:', e); } }
};

/** Ob „Speichern unter …“ (File System Access) verfügbar ist – dann ist der Erfolg wirklich bestätigt. */
const canSavePicker = () => typeof window.showSaveFilePicker === 'function' && window.isSecureContext !== false;

/** Ob das System-Teilen-Menü Dateien annimmt. */
function shareableBackupFile(json, filename) {
  if (!(navigator.canShare && navigator.share)) return null;
  const candidates = [];
  try {
    candidates.push(new File([json], filename, { type: 'application/json' }));
    candidates.push(new File([json], filename.replace(/\.json$/, '.txt'), { type: 'text/plain' }));
  } catch (_) { return null; }
  return candidates.find((f) => { try { return navigator.canShare({ files: [f] }); } catch (_) { return false; } }) || null;
}

/**
 * Sichern-Dialog für eine Backup-Datei. Erfolg wird NUR gemeldet, wenn er bestätigt ist:
 *  · „Speichern unter …“ – nach dem Schreiben bestätigt
 *  · Teilen – nach Abschluss des Teilen-Menüs bestätigt
 *  · Herunterladen – nur angestoßen; der Nutzer bestätigt selbst, ob die Datei da ist
 *  · Kopieren – nach dem Schreiben in die Zwischenablage bestätigt
 * Kein automatischer Download nach einem fehlgeschlagenen Teilen: ohne frische Nutzeraktion blockieren
 * Browser diesen still – genau das führte zur falschen Meldung „heruntergeladen“.
 */
function openBackupSaveSheet({ json, filename, title = 'Backup sichern', subtitle = '', intro = '', countsAsBackup = true }) {
  const sizeKb = Math.max(1, Math.round(new Blob([json]).size / 1024));
  const native = nativeBridge();
  const inWebView = isAndroidWebView();
  const shareFile = native ? null : shareableBackupFile(json, filename);
  const st = { status: null, msg: '', pendingDownload: false, pendingCopy: null, showText: false, nativeBusy: false, showParts: false, copied: new Set() };
  const canCopyWhole = json.length <= 400000;        // darüber verschluckt die Zwischenablage den Text auf manchen Geräten still
  // Große Backups in Teilen kopieren: Android verschluckt Texte ab ca. 1 MB in Zwischenablage/Teilen still
  const PART = 150000;
  const parts = json.length > PART ? Array.from({ length: Math.ceil(json.length / PART) }, (_, i) => json.slice(i * PART, (i + 1) * PART)) : null;
  // Als Text teilen (wenn Dateien nicht gehen) – nur für kleinere Backups, sonst kommt beim Empfänger nichts an
  const canShareText = !native && !shareFile && typeof navigator.share === 'function' && json.length < 400000;
  const done = (msg) => {
    st.status = 'ok';
    st.msg = msg;
    st.pendingDownload = false;
    st.pendingCopy = null;
    if (countsAsBackup) markBackupDone();
    haptic('success');
  };
  const fail = (msg) => { st.status = 'error'; st.msg = msg; haptic('warn'); };

  const body = () => html`
    ${intro ? html`<p class="form-intro" style="margin-bottom:14px">${intro}</p>` : ''}
    ${st.status ? html`
      <div class="${cls('notice', st.status === 'error' && 'notice--warn', st.status === 'ok' && 'notice--ok')}" role="status">
        ${icon(st.status === 'ok' ? 'check' : 'alert')}<div class="notice-text"><b>${st.status === 'ok' ? 'Gesichert' : 'Hat nicht geklappt'}</b><span>${st.msg}</span></div>
      </div>` : ''}
    ${st.pendingDownload ? html`
      <div class="notice bk-confirm" role="status">
        ${icon('download')}
        <div class="notice-text"><b>Download angestoßen</b><span>Ist „${filename}“ in deinen Downloads bzw. in „Dateien“ angekommen?</span></div>
      </div>
      <div class="btn-row bk-confirm-btns">
        <button type="button" class="btn btn--primary" data-bk="dl-yes">${icon('check')}Ja, Datei ist da</button>
        <button type="button" class="btn btn--soft" data-bk="dl-no">Nein</button>
      </div>` : ''}
    ${st.pendingCopy ? html`
      <div class="notice bk-confirm" role="status">
        ${icon('copy')}
        <div class="notice-text"><b>${st.pendingCopy === 'parts' ? `Alle ${parts.length} Teile kopiert` : 'Text kopiert'} – noch nicht gesichert</b><span>${st.pendingCopy === 'parts'
          ? 'Liegen alle Teile der Reihe nach in einer Notiz?'
          : 'Jetzt in eine Notiz oder Nachricht an dich selbst einfügen. Ist der Text dort angekommen?'}</span></div>
      </div>
      <div class="btn-row bk-confirm-btns">
        <button type="button" class="btn btn--primary" data-bk="copy-yes">${icon('check')}Ja, eingefügt</button>
        <button type="button" class="btn btn--soft" data-bk="copy-no">Noch nicht</button>
      </div>` : ''}
    ${inWebView && !native ? html`
      <div class="notice notice--warn" style="margin-bottom:12px">${icon('info')}<div class="notice-text"><b>Android-App ohne Speicher-Brücke</b><span>Diese App-Hülle kann keine Dateien herunterladen. Nutze „Als Text kopieren“ – oder öffne IRONLOG im Browser (walter-schalter.github.io/ironlog-test). Dafür bräuchte die App-Hülle eine Speicher-Brücke.</span></div></div>` : ''}
    <div class="btn-stack" style="margin-top:${st.status || st.pendingDownload || st.pendingCopy ? '14px' : '0'}">
      ${native ? html`<button type="button" class="btn btn--primary btn--lg" data-bk="native" ${st.nativeBusy ? raw('disabled') : ''}>${icon('file')}${st.nativeBusy ? 'Speicherort wählen …' : 'Als Datei speichern'}</button>` : ''}
      ${!native && canSavePicker() ? html`<button type="button" class="btn btn--primary btn--lg" data-bk="save">${icon('file')}Speichern unter …</button>` : ''}
      ${shareFile ? html`<button type="button" class="btn ${canSavePicker() ? 'btn--soft' : 'btn--primary'} btn--lg" data-bk="share">${icon('share')}Teilen / in Dateien sichern</button>` : ''}
      ${native || inWebView || (App.isIos && App.isStandalone && shareFile) ? '' : html`<button type="button" class="btn ${canSavePicker() || shareFile ? 'btn--soft' : 'btn--primary'} btn--lg" data-bk="download">${icon('download')}Herunterladen</button>`}
      ${canShareText ? html`<button type="button" class="btn btn--soft btn--lg" data-bk="share-text">${icon('share')}Als Text teilen</button>` : ''}
      ${canCopyWhole ? html`<button type="button" class="btn ${inWebView && !native && !parts ? 'btn--primary' : 'btn--soft'} btn--lg" data-bk="copy">${icon('copy')}Als Text kopieren</button>` : ''}
      ${parts ? html`<button type="button" class="btn ${inWebView && !native ? 'btn--primary' : 'btn--soft'} btn--lg" data-bk="parts">${icon('layers')}In ${parts.length} Teilen kopieren</button>` : ''}
    </div>
    ${parts && st.showParts ? html`
      <div class="bk-parts">
        <p class="hint">Teile der Reihe nach kopieren und nacheinander in <b>eine</b> Notiz einfügen. Zum Laden alles zusammen unter „Backup als Text einfügen“ einfügen.</p>
        <div class="bk-parts-grid">
          ${parts.map((_, i) => html`<button type="button" class="${cls('btn btn--soft bk-part', st.copied.has(i) && 'is-done')}" data-bk="part" data-i="${i}">
            ${st.copied.has(i) ? icon('check') : ''}Teil ${i + 1}/${parts.length}</button>`)}
        </div>
      </div>` : ''}
    <button type="button" class="text-btn text-btn--muted bk-showtext" data-bk="text">${st.showText ? 'Text ausblenden' : 'Backup-Text anzeigen (zum manuellen Markieren)'}</button>
    ${st.showText ? html`<textarea class="backup-area" readonly aria-label="Backup als Text">${json.length > 400000 ? json.slice(0, 400000) + '\n… (gekürzt – bitte „Als Text kopieren“ oder eine Datei nutzen)' : json}</textarea>` : ''}`;

  Sheets.open({
    title,
    subtitle: subtitle || `${fmtNum(sizeKb, 0)} KB · ${filename}`,
    body: body(),
    onMount(el, handle) {
      const rerender = () => { if (!handle.closed) handle.setBody(body()); };
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bk]');
        if (!b) return;
        e.preventDefault();
        const what = b.dataset.bk;
        if (what === 'native') {
          // Android-App: Speichern-Dialog des Systems (Speicherzugriffs-Framework) über die Brücke
          if (!native || st.nativeBusy) return;
          st.nativeBusy = true;
          nativeSaveCallback = (ok, info) => {
            st.nativeBusy = false;
            if (ok) done(`Gespeichert${info ? ` als „${info}“` : ''}.`);
            else if (info !== 'abgebrochen') fail(info || 'Speichern fehlgeschlagen. Bitte „Als Text kopieren“ nutzen.');
            rerender();
          };
          try { native.saveFile(filename, 'application/json', json); }
          catch (err) { nativeSaveCallback = null; st.nativeBusy = false; fail('Die App-Brücke hat nicht reagiert. Bitte „Als Text kopieren“ nutzen.'); }
          rerender();
          // Wächter: Ist die App wieder sichtbar und meldet sich die Brücke 8 s lang nicht, wird der Knopf freigegeben.
          // (Solange der Speichern-Dialog offen ist, ist die Seite verdeckt – dann läuft die Zeit nicht.)
          let visibleSince = Date.now();
          const onVis = () => { visibleSince = Date.now(); };
          document.addEventListener('visibilitychange', onVis);
          const watch = setInterval(() => {
            if (!st.nativeBusy || handle.closed) { clearInterval(watch); document.removeEventListener('visibilitychange', onVis); return; }
            if (document.visibilityState === 'visible' && Date.now() - visibleSince > 8000) {
              st.nativeBusy = false;
              fail('Keine Rückmeldung der App. Bitte noch einmal versuchen oder den Text kopieren.');
              rerender();
            }
          }, 1000);
          return;
        }
        if (what === 'save') {
          // Synchron im Tipp starten (Nutzeraktion), Erfolg erst nach dem Schreiben melden
          let picker;
          try {
            picker = window.showSaveFilePicker({ suggestedName: filename, types: [{ description: 'IRONLOG Backup', accept: { 'application/json': ['.json'] } }] });
          } catch (err) { fail('„Speichern unter …“ wird hier nicht unterstützt – bitte „Herunterladen“ oder „Teilen“ nutzen.'); rerender(); return; }
          picker.then(async (fh) => {
            const w = await fh.createWritable();
            await w.write(new Blob([json], { type: 'application/json' }));
            await w.close();
            done(`Gespeichert als „${fh.name || filename}“.`);
            rerender();
          }).catch((err) => {
            if (err && err.name === 'AbortError') return;          // abgebrochen – keine Meldung
            fail('Speichern fehlgeschlagen. Bitte „Herunterladen“ oder „Als Text kopieren“ nutzen.');
            rerender();
          });
        } else if (what === 'share') {
          if (!shareFile) return;
          // Wichtig: synchron im Tipp aufrufen – nach einem await verwerfen Browser die Berechtigung
          let p;
          try { p = navigator.share({ files: [shareFile], title: 'IRONLOG Backup' }); } catch (err) { p = Promise.reject(err); }
          p.then(() => { done('Über das Teilen-Menü gesichert.'); rerender(); })
            .catch((err) => {
              if (err && err.name === 'AbortError') return;          // Teilen abgebrochen – keine Meldung
              fail('Das Teilen-Menü hat die Datei nicht angenommen. Bitte „Herunterladen“ oder „Als Text kopieren“ nutzen.');
              rerender();
            });
        } else if (what === 'download') {
          if (downloadTextFile(filename, json)) {
            st.status = null;
            st.pendingDownload = true;
          } else {
            fail('Der Browser lässt hier keinen Download zu. Bitte „Teilen“ oder „Als Text kopieren“ nutzen.');
          }
          rerender();
        } else if (what === 'dl-yes') {
          done(`„${filename}“ ist gespeichert.`);
          rerender();
        } else if (what === 'dl-no') {
          st.pendingDownload = false;
          fail(shareFile
            ? 'Dann bitte „Teilen / in Dateien sichern“ nutzen – dort „In Dateien sichern“ bzw. Google Drive wählen – oder den Text kopieren.'
            : 'Dann bitte „Als Text kopieren“ nutzen und den Text z. B. in eine Notiz oder Nachricht an dich selbst einfügen.');
          rerender();
        } else if (what === 'copy') {
          copyTextAsync(json, el).then((ok) => {
            if (ok) { st.status = null; st.pendingCopy = 'whole'; haptic(); }
            else fail('Kopieren nicht möglich. Bitte „Backup-Text anzeigen“ und den Text manuell markieren.');
            rerender();
          });
        } else if (what === 'copy-yes') {
          done(st.pendingCopy === 'parts'
            ? `Alle ${parts.length} Teile liegen in deiner Notiz.`
            : 'Backup-Text liegt in deiner Notiz bzw. Nachricht.');
          rerender();
        } else if (what === 'copy-no') {
          st.pendingCopy = null;
          st.status = null;
          rerender();
        } else if (what === 'text') {
          st.showText = !st.showText;
          rerender();
        } else if (what === 'parts') {
          st.showParts = !st.showParts;
          rerender();
        } else if (what === 'part') {
          const i = Number(b.dataset.i);
          copyTextAsync(parts[i], el).then((ok) => {
            if (!ok) { fail(`Teil ${i + 1} konnte nicht kopiert werden – bitte nochmal tippen.`); rerender(); return; }
            st.copied.add(i);
            haptic();
            st.status = null;
            if (st.copied.size === parts.length) st.pendingCopy = 'parts';
            rerender();
          });
        } else if (what === 'share-text') {
          let pr;
          try { pr = navigator.share({ title: 'IRONLOG Backup', text: json }); } catch (err) { pr = Promise.reject(err); }
          pr.then(() => { done('Als Text geteilt.'); rerender(); }).catch((err) => {
            if (err && err.name === 'AbortError') return;
            fail('Teilen nicht möglich. Bitte „Als Text kopieren“ nutzen.');
            rerender();
          });
        }
      });
    }
  });
}

/** Text in die Zwischenablage; true nur bei bestätigtem Erfolg. Große Texte ohne sichtbares Textfeld. */
function copyTextAsync(text, scope = document.body) {
  const legacy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
      scope.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) { return false; }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true, () => legacy());
  }
  return Promise.resolve(legacy());
}

/** Für ältere Aufrufer: Teilen-/Speichern-Dialog statt stiller Automatik. */
function shareBackupFile(json, filename) {
  openBackupSaveSheet({ json, filename, title: 'Datei sichern', countsAsBackup: false });
}

function copyText(text, fallbackEl = null) {
  copyTextAsync(text, (fallbackEl && fallbackEl.parentNode) || document.body).then((ok) => {
    if (ok) toast('Text kopiert', { type: 'success' });
    else toast('Kopieren nicht möglich – bitte den Text manuell markieren.', { type: 'warn' });
  });
}

Actions['backup-export'] = () => {
  // Kompakt (ohne Einrückung): deutlich kleiner, schneller zu teilen und zu kopieren – Import liest beides
  const json = JSON.stringify(buildBackupPayload());
  const filename = `ironlog-backup-${todayIso()}.json`;
  const sizeKb = Math.max(1, Math.round(new Blob([json]).size / 1024));
  openBackupSaveSheet({
    json, filename,
    title: 'Backup erstellen',
    subtitle: `${plural(S.sessions.length, 'Eintrag', 'Einträge')} im Verlauf · ${plural(Nutri.log.length, 'Ernährungseintrag', 'Ernährungseinträge')} · ${fmtNum(sizeKb, 0)} KB`,
    intro: (Nutri.loaded ? '' : 'Achtung: Die Ernährungsdaten konnten gerade nicht gelesen werden und fehlen in diesem Backup. ') + 'Das Backup enthält Verlauf, Trainingsplan, Übungen, Geräte, Ziele, Ernährung und Körper-Check-ins. Bewahre es außerhalb dieses Geräts auf, z. B. in Google Drive oder per Nachricht an dich selbst. Als gesichert zählt es erst, wenn das Speichern bestätigt ist.'
  });
};

/* ---------- Backup laden ----------------------------------------------------------- */
async function startImport(text) {
  const res = parseBackup(text);
  if (!res.ok) {
    await choiceDialog({
      title: 'Backup konnte nicht gelesen werden',
      iconName: 'alert',
      danger: true,
      message: res.error,
      options: [{ value: 'ok', label: 'Verstanden', kind: 'soft' }]
    });
    return false;
  }
  if (res.data.nutrition && (res.data.nutrition.entries.length || (res.data.nutrition.weights || []).length)) {
    const way = await choiceDialog({
      title: 'Wie soll das Backup geladen werden?',
      iconName: 'upload',
      message: 'Du kannst alles ersetzen oder nur Ernährung und Körper-Check-ins zu deinen jetzigen Daten hinzufügen.',
      options: [
        { value: 'merge', label: 'Nur Ernährung & Körper hinzufügen', kind: 'primary' },
        { value: 'replace', label: 'Alles ersetzen (Training + Ernährung)', kind: 'soft' },
        { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
      ]
    });
    if (way === 'merge') { openNutritionImport({ presetText: text, presetName: 'Backup' }); return false; }
    if (way !== 'replace') return false;
  }
  const c = res.counts;
  const exported = res.exportedAt && !Number.isNaN(Date.parse(res.exportedAt)) ? fmtDate(toIso(new Date(res.exportedAt)), 'numeric') : null;
  const ok = await confirmDialog({
    title: 'Backup wiederherstellen?',
    iconName: 'upload',
    danger: true,
    message: `Alle aktuellen Daten auf diesem Gerät werden durch das Backup${exported ? ` vom ${exported}` : ''} ersetzt.`,
    details: html`
      <ul class="confirm-list">
        <li><span>Einträge im Verlauf</span><b>${S.sessions.length} → ${c.sessions}</b></li>
        <li><span>Übungen</span><b>${S.exercises.length} → ${c.exercises}</b></li>
        <li><span>Geräte</span><b>${S.machines.length} → ${c.machines}</b></li>
        <li><span>Trainingstage</span><b>${S.splits.length} → ${c.splits}</b></li>
        ${c.nutriEntries === null
          ? html`<li><span>Ernährung</span><b>bleibt unverändert</b></li>`
          : html`<li><span>Ernährungseinträge</span><b>${Nutri.log.length} → ${c.nutriEntries}</b></li>
                 <li><span>Lebensmittel</span><b>${Nutri.foods.length} → ${c.foods}</b></li>
                 <li><span>Körper-Check-ins</span><b>${c.weights === null ? 'bleiben unverändert' : `${Nutri.weights.length} → ${c.weights}`}</b></li>`}
      </ul>
      ${res.dropped > 0 ? html`<p class="hint" style="margin:-8px 0 20px">${plural(res.dropped, 'beschädigter Datensatz wird', 'beschädigte Datensätze werden')} übersprungen.</p>` : ''}`,
    confirmLabel: 'Daten ersetzen'
  });
  if (!ok) return false;
  try {
    await applyBackup(res.data);
  } catch (e) {
    reportError(e, 'import');
    return false;
  }
  S.ui.historyOpen.clear();
  S.ui.planOpen.clear();
  S.ui.libOpen.clear();
  S.ui.folds.clear();
  S.ui.prog.exerciseId = null;
  S.ui.prog.weekMonday = null;
  S.ui.prog.compareMonday = null;
  S.ui.prog.exFilter = 'all';
  S.ui.prog.exOpen.clear();
  S.ui.prog.grpClosed.clear();
  S.ui.nutri.open.clear();
  Sheets.closeAll();
  switchTab('workout');
  toast(`Backup geladen · ${plural(c.sessions, 'Eintrag', 'Einträge')}`, { type: 'success' });
  return true;
}

Changes['backup-file'] = (el) => {
  const file = el.files && el.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { el.value = ''; startImport(String(reader.result || '')).catch((e) => reportError(e, 'import')); };
  reader.onerror = () => { el.value = ''; toast('Die Datei konnte nicht gelesen werden.', { type: 'error' }); };
  reader.readAsText(file);
};

Actions['backup-paste'] = async () => {
  const values = await formSheet({
    title: 'Backup als Text einfügen',
    submitLabel: 'Backup prüfen',
    fields: [{ name: 'json', label: 'Backup-Text', type: 'textarea', placeholder: '{"app":"IRONLOG_GYM_TRACKER", …}', required: true, rows: 7, hint: 'Füge den kompletten kopierten Text ein. In Teilen kopiert? Alle Teile der Reihe nach in dieses Feld einfügen – Zeilenumbrüche dazwischen sind egal. Vor dem Ersetzen siehst du eine Zusammenfassung.' }]
  });
  if (values) await startImport(values.json);
};

/* ---------- Sicherung vor dem Update / Ersatzspeicher-Fund ---------------------------- */
Actions['preupdate-open'] = async () => {
  const snap = await Storage.getMeta('preUpdateSnapshot');
  if (!snap || !snap.payload) { S.preUpdate = null; renderView('data'); return; }
  const json = JSON.stringify(snap.payload, null, 2);
  const date = toIso(new Date(snap.takenAt));
  Sheets.open({
    title: 'Sicherung vor dem Update',
    subtitle: `Stand vom ${fmtDate(date, 'long')}`,
    body: html`
      <p class="form-intro" style="margin-bottom:16px">Beim ersten Start dieser Version wurde der komplette vorherige Datenstand automatisch gesichert. Deine Daten wurden unverändert übernommen – die Sicherung ist nur ein zusätzliches Netz.</p>
      <div class="btn-stack">
        <button type="button" class="btn btn--primary btn--lg" data-pu="file">${icon('share')}Als Datei sichern</button>
        <button type="button" class="btn btn--soft btn--lg" data-pu="restore">${icon('undo')}Diesen Stand wiederherstellen</button>
        <button type="button" class="btn btn--ghost btn--lg" data-pu="remove">Sicherung entfernen</button>
      </div>`,
    onMount(el, handle) {
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-pu]');
        if (!b) return;
        if (b.dataset.pu === 'file') {
          openBackupSaveSheet({ json, filename: `ironlog-vor-update-${date}.json`, title: 'Sicherung vor dem Update', countsAsBackup: false });
        } else if (b.dataset.pu === 'restore') {
          const n = ((snap.payload.data || {}).sessions || []).length;
          const ok = await confirmDialog({
            title: 'Stand vor dem Update wiederherstellen?',
            iconName: 'undo',
            danger: true,
            message: `Alle aktuellen Daten auf diesem Gerät werden durch den gesicherten Stand vom ${fmtDate(date, 'numeric')} ersetzt – unverändert, Datensatz für Datensatz. Alles, was du seitdem eingetragen hast, geht dabei verloren.`,
            details: html`<ul class="confirm-list"><li><span>Einträge im Verlauf</span><b>${S.sessions.length} → ${n}</b></li></ul>`,
            confirmLabel: 'Gesicherten Stand zurückspielen'
          });
          if (!ok) return;
          try {
            await restorePreUpdateSnapshot(snap);
          } catch (err) {
            reportError(err, 'restore-snapshot');
            return;
          }
          window.location.reload();
        } else if (b.dataset.pu === 'remove') {
          const ok = await confirmDialog({
            title: 'Sicherung entfernen?',
            iconName: 'trash',
            danger: true,
            message: 'Die automatische Sicherung des Standes vor dem Update wird gelöscht. Deine aktuellen Daten bleiben unverändert.',
            confirmLabel: 'Sicherung entfernen'
          });
          if (!ok) return;
          S.preUpdate = null;
          Storage.bg(Storage.setMeta('preUpdateSnapshot', null));
          handle.close();
          renderView('data');
          toast('Sicherung entfernt');
        }
      });
    }
  });
};

Actions['ls-rescue'] = async () => {
  const o = S.lsOrphans;
  if (!o) return;
  const dates = o.sessions.map((s) => s.date).sort();
  const choice = await choiceDialog({
    title: `${plural(o.sessions.length, 'Eintrag', 'Einträge')} übernehmen?`,
    iconName: 'history',
    message: `Zeitraum: ${fmtDate(dates[0], 'numeric')} bis ${fmtDate(dates[dates.length - 1], 'numeric')}. Die Einträge werden zusätzlich in deinen Verlauf aufgenommen – es wird nichts ersetzt oder gelöscht.`,
    options: [
      { value: 'adopt', label: 'In den Verlauf übernehmen', kind: 'primary' },
      { value: 'dismiss', label: 'Nicht übernehmen und ausblenden', kind: 'soft' },
      { value: 'later', label: 'Später entscheiden', kind: 'ghost' }
    ]
  });
  if (choice === 'adopt') {
    const n = adoptLocalStorageOrphans();
    refreshPristineDraft();
    renderView('data');
    toast(`${plural(n, 'Eintrag', 'Einträge')} übernommen`, { type: 'success' });
  } else if (choice === 'dismiss') {
    dismissLocalStorageOrphans();
    renderView('data');
  }
};

/* ---------- App ---------------------------------------------------------------------- */
Actions['install-app'] = async () => {
  const p = App.installPrompt;
  if (!p) return;
  p.prompt();
  try {
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') App.installPrompt = null;
  } catch (_) { /* egal */ }
  renderView('data');
};

Actions['install-help'] = () => {
  Sheets.open({
    title: 'Als App installieren',
    body: App.isIos ? html`
      <ol class="steps">
        <li>Öffne diese Seite in <b>Safari</b>.</li>
        <li>Tippe auf <b>Teilen</b> (Quadrat mit Pfeil nach oben).</li>
        <li>Wähle <b>„Zum Home-Bildschirm“</b> und bestätige mit <b>Hinzufügen</b>.</li>
      </ol>
      <p class="hint" style="margin-top:16px">Wichtig: Die App auf dem Home-Bildschirm hat auf dem iPhone einen eigenen Speicher. Wenn du schon im Browser Einheiten eingetragen hast, erstelle vorher ein Backup und lade es in der installierten App.</p>` : html`
      <ol class="steps">
        <li>Öffne das <b>Browser-Menü</b> (meist ⋮ oben rechts).</li>
        <li>Wähle <b>„App installieren“</b> bzw. <b>„Zum Startbildschirm hinzufügen“</b>.</li>
        <li>Bestätige – IRONLOG erscheint wie eine normale App.</li>
      </ol>
      <p class="hint" style="margin-top:16px">Die Installation funktioniert, wenn die Seite über eine sichere Adresse (https) geöffnet ist.</p>`
  });
};

Actions['app-reload'] = () => { restartApp(); };

/* ---------- Werkzeuge ---------------------------------------------------------------- */
Actions['demo-toggle'] = async () => {
  if (hasDemoSessions()) {
    const n = removeDemoSessions();
    if (S.draft && S.draft.editingSessionId && !S.sessions.some((s) => s.id === S.draft.editingSessionId)) openDay(todayIso());
    else refreshPristineDraft();
    Persist.draftNow();
    renderView('data');
    toast(`${plural(n, 'Demo-Eintrag', 'Demo-Einträge')} entfernt`);
    return;
  }
  const ok = await confirmDialog({
    title: 'Demo-Verlauf laden?',
    iconName: 'flask',
    message: 'Es werden 32 Beispiel-Einträge der letzten Wochen in deinen Verlauf eingefügt. Sie sind als „Demo“ markiert und lassen sich hier jederzeit wieder entfernen – deine echten Einheiten bleiben unberührt.',
    confirmLabel: 'Demo-Verlauf laden'
  });
  if (!ok) return;
  const n = seedDemoSessions();
  refreshPristineDraft();
  Persist.draftNow();
  renderView('data');
  toast(`${plural(n, 'Demo-Eintrag', 'Demo-Einträge')} geladen`, { type: 'success' });
};

Actions['clear-sessions'] = async () => {
  const choice = await choiceDialog({
    title: `Alle ${S.sessions.length} Einträge löschen?`,
    iconName: 'trash',
    danger: true,
    message: 'Der komplette Verlauf inklusive aller abgehakten Tage und angefangenen Entwürfe wird gelöscht. Plan, Übungen und Geräte bleiben erhalten. Das lässt sich nicht rückgängig machen.',
    options: [
      { value: 'backup', label: 'Zuerst Backup erstellen', kind: 'soft' },
      { value: 'delete', label: 'Alle Einträge löschen', kind: 'danger' },
      { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
    ]
  });
  if (choice === 'backup') { Actions['backup-export'](); return; }
  if (choice !== 'delete') return;
  await clearAllSessions();
  S.ui.historyOpen.clear();
  renderView('data');
  toast('Alle Einträge gelöscht');
};

Actions['factory-reset'] = async () => {
  const first = await choiceDialog({
    title: 'Alles zurücksetzen?',
    iconName: 'alert',
    danger: true,
    message: 'Verlauf, Trainingsplan, Übungen, Geräte, Wochenziele und alle Ernährungsdaten werden gelöscht; der mitgelieferte Start-Plan wird wiederhergestellt.',
    options: [
      { value: 'backup', label: 'Zuerst Backup erstellen', kind: 'soft' },
      { value: 'next', label: 'Weiter zum Zurücksetzen', kind: 'danger-soft' },
      { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
    ]
  });
  if (first === 'backup') { Actions['backup-export'](); return; }
  if (first !== 'next') return;
  const sure = await confirmDialog({
    title: 'Wirklich alles löschen?',
    iconName: 'trash',
    danger: true,
    message: 'Dieser Schritt lässt sich nicht rückgängig machen.',
    confirmLabel: 'Ja, alles zurücksetzen'
  });
  if (!sure) return;
  await factoryReset();
  S.ui.historyOpen.clear();
  S.ui.planOpen.clear();
  S.ui.libOpen.clear();
  S.ui.folds.clear();
  S.ui.prog.exerciseId = null;
  S.ui.prog.weekMonday = null;
  S.ui.prog.compareMonday = null;
  S.ui.prog.exFilter = 'all';
  S.ui.prog.exOpen.clear();
  S.ui.prog.grpClosed.clear();
  switchTab('workout');
  toast('IRONLOG wurde zurückgesetzt');
};

/* ---------- Was ist neu (Changelog) --------------------------------------------------------- */
Actions['changelog'] = () => {
  Sheets.open({
    title: 'Was ist neu?',
    subtitle: `Du nutzt Version ${APP_VERSION}`,
    className: 'layer--tall',
    body: html`
      <div class="clog">
        ${CHANGELOG.map((c) => html`
          <section class="clog-item">
            <h3 class="clog-v num">${c.v}<small>${fmtDate(c.date, 'numeric')}</small></h3>
            <ul>${c.items.map((t) => html`<li>${t}</li>`)}</ul>
          </section>`)}
      </div>`
  });
};
