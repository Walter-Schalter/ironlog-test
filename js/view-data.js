/* Einstellungen (hinter dem Zahnrad im Plan): Farbschema, Backup-Dateien, App und Werkzeuge, „Was ist neu?“. */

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
  reportError, toast, Sheets, confirmDialog, formSheet, switchTab, renderView, actionSheet
} from './ui.js';
import { Actions, Changes, Views } from './registry.js';
import { bandMarkup, ringMarkup } from './glut.js';
import { choiceDialog, lineRow } from './dialogs.js';
import { Nutri } from './nutrition-store.js';
import { openNutritionImport } from './view-nutri-import.js';
import { restartApp, checkForUpdate } from './app.js';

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
  applyTheme(el.dataset.id, { persist: true });
  haptic();
  renderView('data');
  if (themeSheet && !themeSheet.closed) themeSheet.setBody(themesMarkup());
};
/** Auswahl im Dialog: Jede Kachel zeigt das Schema in seinen eigenen Farben, ein Tipp gilt sofort. */
let themeSheet = null;
const activeTheme = () => themeById(document.documentElement.getAttribute('data-theme') || THEMES[0].id);
function themesMarkup() {
  const cur = activeTheme().id;
  return html`
    <div class="themes" role="radiogroup" aria-label="Farbschema">
      ${THEMES.map((t) => html`
        <button type="button" class="${cls('theme-opt', t.id === cur && 'is-active')}" role="radio" aria-checked="${t.id === cur ? 'true' : 'false'}"
                data-act="theme" data-id="${t.id}" data-key="theme-${t.id}">
          <span class="theme-prev" data-theme="${t.id}" ${raw(t.kind === 'light' ? 'data-kind="light"' : '')} aria-hidden="true">${ringMarkup(0.72)}</span>
          <span class="theme-name">${t.name}</span>
        </button>`)}
    </div>
    ${/SamsungBrowser/i.test(navigator.userAgent) ? html`
      <p class="field-hint" data-key="samsung-dark" style="margin-top:14px">Farben sehen falsch aus? Samsung Internet färbt Seiten im Dunkelmodus selbst um. Schalte dort in den Einstellungen „Dunkelmodus für Webinhalte erzwingen“ aus oder öffne IRONLOG in Chrome.</p>` : ''}`;
}
Actions['theme-open'] = () => { themeSheet = Sheets.open({ title: 'Farbschema', body: themesMarkup(), onClose() { themeSheet = null; } }); };

export const App = {
  installPrompt: null,
  isIos: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  isStandalone: false,
  persisted: null,
  updateReady: false,      // eine neue Fassung liegt bereit (Service Worker)
  updateAnnounced: false,
  updateCheck: { state: '', at: 0 }      // letzte Suche von Hand
};

export function detectStandalone() {
  const mm = (q) => (window.matchMedia ? window.matchMedia(q).matches : false);
  App.isStandalone = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)') || navigator.standalone === true;
  return App.isStandalone;
}

Views.data = {
  header() { return { title: 'Einstellungen', back: { act: 'sub-back', label: 'Zurück zum Plan' } }; },
  render() { patch($('#view-data'), dataMarkup()); }
};

/** Stand der Sicherung: Text und ob es Zeit für eine neue ist. Der Plan-Reiter weist mit derselben Auskunft darauf hin. */
export function backupState() {
  // Safari löscht Website-Daten nach 7 Tagen ohne Besuch, solange die App nicht auf dem Home-Bildschirm liegt → früher erinnern
  const iosTab = App.isIos && !App.isStandalone && App.persisted !== true;
  const first = [S.sessions, Nutri.log, Nutri.weights].flat().reduce((a, x) => (x.date < a ? x.date : a), '9');
  const has = first !== '9';
  const at = S.lastBackupAt;
  const since = at || Date.parse(first);         // noch nie gesichert: zählt ab dem ersten Eintrag
  const limit = at && !iosTab ? 30 : 7;
  return {
    iosTab, limit,
    left: at ? Math.max(0, Math.ceil(limit - (Date.now() - at) / DAY_MS)) : 0,      // so viele Tage gilt die Sicherung noch als frisch
    ago: at ? fmtAgo(at) : '',
    due: has && Date.now() - since > limit * DAY_MS,
    title: at ? `Zuletzt gesichert ${fmtAgo(at)}` : has ? 'Noch nie gesichert' : 'Backup'
  };
}

function storageInfo() {
  if (Storage.mode === 'memory') return { bad: true, text: 'Dieser Browser speichert nichts dauerhaft. Eingaben gehen beim Schließen verloren.' };
  if (Storage.mode === 'ls') return { bad: true, text: 'Nur eingeschränkter Ersatzspeicher. Sichere regelmäßig ein Backup.' };
  if (App.persisted === true) return { text: 'Auf diesem Gerät, geschützt' };
  if (App.isStandalone || App.persisted === null) return { text: 'Auf diesem Gerät' };
  if (App.isIos) return { bad: true, text: 'Safari löscht die Daten nach 7 Tagen ohne Besuch. Auf dem Home-Bildschirm sind sie geschützt.' };
  return { text: 'In diesem Browser. Als App besser geschützt.' };
}

/** Feste Zeile „Nach Updates suchen“: Das Ergebnis steht direkt darunter und verfällt nach fünf Minuten. */
const UPDATE_TEXT = {
  search: 'Suche läuft', load: 'Neue Version wird geladen', current: 'Du hast die neueste Version',
  offline: 'Kein Internet', failed: 'Hat nicht geklappt, versuch es später nochmal', none: 'Hier nicht möglich, öffne IRONLOG neu'
};
const updateBusy = () => ['search', 'load'].includes(App.updateCheck.state);
function updateRow() {
  const { state, at } = App.updateCheck;
  const text = App.updateReady ? 'Neue Version ist da, tippe zum Neustart' : updateBusy() || Date.now() - at < 300000 ? UPDATE_TEXT[state] : '';
  const busy = updateBusy() && !App.updateReady;
  return html`
    <button type="button" class="${cls('row', busy && 'is-busy')}" data-act="update-check" aria-busy="${busy ? 'true' : 'false'}">
      <span class="row-icon">${icon('refresh')}</span>
      <span class="row-text"><span class="row-title">Nach Updates suchen</span><span class="${cls('row-sub', App.updateReady && 'is-acc', ['offline', 'failed', 'none'].includes(state) && !App.updateReady && 'is-warn')}" role="status">${text || ''}</span></span>
      <span class="row-end">${busy ? '' : state === 'current' && text && !App.updateReady ? icon('check') : icon('chevron-right')}</span>
    </button>`;
}
Actions['update-check'] = () => {
  if (App.updateReady) return restartApp();
  if (updateBusy()) return undefined;
  haptic();
  return checkForUpdate((state) => {
    App.updateCheck = { state, at: Date.now() };
    if (S.ui.tab === 'data') renderView('data');
  });
};

function dataMarkup() {
  const b = backupState();
  const store = storageInfo();
  const theme = activeTheme();
  const install = App.isStandalone ? '' : App.installPrompt
    ? lineRow('Als App installieren', '', 'install-app', { ic: 'phone' })
    : lineRow('Zum Home-Bildschirm', '', 'install-help', { ic: 'phone' });
  return html`
    ${App.updateReady ? html`<button type="button" class="btn btn--tonal btn--lg btn--block" data-act="app-reload">${icon('refresh')}Neue Version laden</button>` : ''}
    ${orphans() ? html`
      <div class="notice notice--warn">
        ${icon('alert')}
        <div class="notice-text"><b>${plural(orphans().count, 'weiterer Eintrag', 'weitere Einträge')} gefunden</b><span>Aus einer früheren Sitzung, in der die Datenbank nicht erreichbar war.</span></div>
        <button type="button" class="btn btn--sm btn--soft" data-act="ls-rescue">Ansehen</button>
      </div>` : ''}
    <section class="${cls('box lit safe', b.due && 'is-due', b.left > 0 && 'is-fresh')}" aria-labelledby="sec-backup">
      <h2 class="safe-title" id="sec-backup">${b.ago ? html`<span>Zuletzt gesichert</span> <b>${b.ago}</b>` : b.title === 'Backup' ? 'Noch nichts zu sichern' : b.title}</h2>
      ${b.ago ? html`${bandMarkup(b.left / b.limit, { className: 'safe-band' })}` : ''}
      ${b.iosTab && b.due ? html`<p class="safe-text">Safari löscht Website-Daten nach 7 Tagen ohne Besuch. Sichere ein Backup oder leg IRONLOG auf den Home-Bildschirm.</p>` : b.ago && !b.left ? html`<p class="safe-text">Zeit für ein neues Backup</p>` : ''}
      <button type="button" class="btn btn--primary btn--lg btn--block" data-act="backup-export">${icon('download')}Backup sichern</button>
    </section>
    <div class="box lines">
      <label class="row file-row">
        <span class="row-icon">${icon('upload')}</span>
        <span class="row-text"><span class="row-title">Backup laden</span></span>
        <span class="row-end">${icon('chevron-right')}</span>
        <input type="file" ${App.isIos ? '' : raw('accept=".json,.txt,application/json,text/plain"')} data-change="backup-file" aria-label="Backup-Datei auswählen">
      </label>
      ${lineRow('Backup als Text einfügen', '', 'backup-paste', { ic: 'clipboard' })}
      ${S.preUpdate ? lineRow('Sicherung vor dem Update', `${fmtDate(toIso(new Date(S.preUpdate.takenAt)), 'numeric')}, ${plural(S.preUpdate.sessions, 'Eintrag', 'Einträge')}`, 'preupdate-open', { ic: 'history' }) : ''}
    </div>

    <section class="box lines">
      <div class="list-head"><h2>App</h2></div>
      ${lineRow('Farbschema', '', 'theme-open', { ic: 'sliders', end: html`<span>${theme.name}</span><i class="theme-dot"></i>` })}
      ${lineRow('Was ist neu?', '', 'changelog', { ic: 'info', end: html`<span>${APP_VERSION}</span>` })}
      ${updateRow()}
      ${install}
      <div class="row">
        <span class="row-icon">${icon('shield')}</span>
        <span class="row-text"><span class="row-title">${App.isStandalone ? 'Installiert, Daten lokal' : 'Speicher'}</span><span class="${cls('row-sub', store.bad && 'is-warn')}">${store.text}</span></span>
      </div>
    </section>

    <section class="box lines">
      <div class="list-head"><h2>Daten</h2></div>
      ${lineRow('Ernährung übernehmen', 'Samsung Health, JSON, Backup', 'nutri-import', { ic: 'download' })}
      ${hasDemoSessions() ? lineRow('Beispiel-Trainings entfernen', '', 'demo-toggle', { ic: 'flask' }) : lineRow('Beispiel-Trainings laden', '', 'demo-toggle', { ic: 'flask' })}
      ${lineRow('Daten löschen', '', 'delete-menu', { ic: 'trash', danger: true })}
    </section>`;
}

Actions['delete-menu'] = async () => {
  const nutri = Nutri.log.length || Nutri.foods.length || Nutri.goals.length || Nutri.weights.length;
  const choice = await actionSheet({
    title: 'Daten löschen',
    subtitle: 'Vor jedem Schritt wird noch einmal gefragt.',
    actions: [
      { value: 'clear-sessions', label: 'Alle Trainings', icon: 'dumbbell', hint: 'Plan, Übungen und Geräte bleiben', danger: true, disabled: !S.sessions.length },
      { value: 'nutri-clear', label: 'Ernährung und Körper', icon: 'apple', hint: 'Essen, Ziele, Gewicht, Maße, Dailys. Training bleibt', danger: true, disabled: !nutri },
      { value: 'factory-reset', label: 'Alles zurücksetzen', icon: 'undo', hint: 'Danach ist die App wie neu, mit dem Start-Plan', danger: true }
    ]
  });
  if (choice) Actions[choice]();
};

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

  /** Mögliche Wege in der Reihenfolge ihrer Verlässlichkeit; der erste ist der Hauptknopf. */
  const viaText = canShareText && ['share-text', 'share', 'Als Text teilen'];
  const viaCopy = canCopyWhole && ['copy', 'copy', 'Als Text kopieren'];
  const viaParts = parts && ['parts', 'layers', `In ${parts.length} Teilen kopieren`];
  const onlyCopy = inWebView && !native;             // dort ist Kopieren der einzige sichere Weg
  const ways = () => [
    ...(onlyCopy ? [viaParts, viaCopy] : []),
    native && ['native', 'file', st.nativeBusy ? 'Speicherort wählen …' : 'Als Datei speichern', st.nativeBusy],
    !native && canSavePicker() && ['save', 'file', 'Speichern unter …'],
    shareFile && ['share', 'share', 'Teilen / in Dateien sichern'],
    !(native || inWebView || (App.isIos && App.isStandalone && shareFile)) && ['download', 'download', 'Herunterladen'],
    viaText,
    ...(onlyCopy ? [] : [viaCopy, viaParts])
  ].filter(Boolean);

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
        <div class="notice-text"><b>${st.pendingCopy === 'parts' ? `Alle ${parts.length} Teile kopiert` : 'Text kopiert'}, noch nicht gesichert</b><span>${st.pendingCopy === 'parts'
          ? 'Liegen alle Teile der Reihe nach in einer Notiz?'
          : 'Jetzt in eine Notiz oder Nachricht an dich selbst einfügen. Ist der Text dort angekommen?'}</span></div>
      </div>
      <div class="btn-row bk-confirm-btns">
        <button type="button" class="btn btn--primary" data-bk="copy-yes">${icon('check')}Ja, eingefügt</button>
        <button type="button" class="btn btn--soft" data-bk="copy-no">Noch nicht</button>
      </div>` : ''}
    ${inWebView && !native ? html`
      <div class="notice notice--warn" style="margin-bottom:12px">${icon('info')}<div class="notice-text"><b>Hier geht nur Kopieren</b><span>Diese App-Hülle kann keine Dateien herunterladen. Nutze „Als Text kopieren“ oder öffne IRONLOG im Browser (walter-schalter.github.io/ironlog-test).</span></div></div>` : ''}
    ${ways().map((w, i) => (i ? '' : html`<button type="button" class="${cls('btn btn--lg btn--block', st.pendingDownload || st.pendingCopy ? 'btn--tonal' : 'btn--primary')}" data-bk="${w[0]}" style="margin-top:${st.status || st.pendingDownload || st.pendingCopy ? '14px' : '0'}" ${w[3] ? raw('disabled') : ''}>${icon(w[1])}${w[2]}</button>`))}
    <div class="menu-list bk-ways">${ways().slice(1).map((w) => html`
      <button type="button" class="menu-item" data-bk="${w[0]}">${icon(w[1], 'menu-icon')}<span class="menu-label">${w[2]}</span></button>`)}</div>
    ${parts && st.showParts ? html`
      <div class="bk-parts">
        <p class="hint">Teile der Reihe nach kopieren und nacheinander in <b>eine</b> Notiz einfügen. Zum Laden alles zusammen unter „Backup als Text einfügen“ einfügen.</p>
        <div class="bk-parts-grid">
          ${parts.map((_, i) => html`<button type="button" class="${cls('btn btn--soft bk-part', st.copied.has(i) && 'is-done')}" data-bk="part" data-i="${i}">
            ${st.copied.has(i) ? icon('check') : ''}Teil ${i + 1}/${parts.length}</button>`)}
        </div>
      </div>` : ''}
    <button type="button" class="text-btn text-btn--muted bk-showtext" data-bk="text">${st.showText ? 'Text ausblenden' : 'Backup-Text anzeigen'}</button>
    ${st.showText ? html`<textarea class="backup-area" readonly aria-label="Backup als Text">${json.length > 400000 ? json.slice(0, 400000) + '\n… (gekürzt, bitte „Als Text kopieren“ oder eine Datei nutzen)' : json}</textarea>` : ''}`;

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
          } catch (err) { fail('„Speichern unter …“ wird hier nicht unterstützt. Bitte „Herunterladen“ oder „Teilen“ nutzen.'); rerender(); return; }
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
            ? 'Dann bitte „Teilen / in Dateien sichern“ nutzen, dort „In Dateien sichern“ bzw. Google Drive wählen oder den Text kopieren.'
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
            if (!ok) { fail(`Teil ${i + 1} konnte nicht kopiert werden. Bitte nochmal tippen.`); rerender(); return; }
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

Actions['backup-export'] = () => {
  // Kompakt (ohne Einrückung): deutlich kleiner, schneller zu teilen und zu kopieren – Import liest beides
  const json = JSON.stringify(buildBackupPayload());
  const filename = `ironlog-backup-${todayIso()}.json`;
  const sizeKb = Math.max(1, Math.round(new Blob([json]).size / 1024));
  openBackupSaveSheet({
    json, filename,
    title: 'Backup erstellen',
    subtitle: `${plural(S.sessions.filter(isWorkoutSession).length, 'Training', 'Trainings')} · ${fmtNum(sizeKb, 0)} KB`,
    intro: (Nutri.loaded ? '' : 'Achtung: Die Ernährungsdaten konnten gerade nicht gelesen werden und fehlen in diesem Backup. ') + 'Enthält alles. Bewahre es außerhalb dieses Geräts auf, z. B. in Google Drive.'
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
  // Neues Handy oder frisch geleerte App: Es gibt nichts zu behalten, also auch nichts zu fragen
  const empty = Nutri.loaded && !S.sessions.length && !Nutri.log.length && !Nutri.weights.length && !Nutri.foods.length;
  if (!empty && res.data.nutrition && (res.data.nutrition.entries.length || (res.data.nutrition.weights || []).length)) {
    const way = await choiceDialog({
      title: 'Wie soll das Backup geladen werden?',
      iconName: 'upload',
      message: 'Alles laden bringt den kompletten Stand aus dem Backup zurück, auch das Training, und ersetzt, was jetzt in der App ist. Oder du nimmst nur Ernährung und Körper dazu und behältst alles, auch deine Dailys, wie sie jetzt sind.',
      options: [
        { value: 'replace', label: 'Alles laden', kind: 'soft' },
        { value: 'merge', label: 'Nur Ernährung und Körper dazunehmen', kind: 'soft' },
        { value: 'cancel', label: 'Abbrechen', kind: 'ghost' }
      ]
    });
    if (way === 'merge') { openNutritionImport({ presetText: text, presetName: 'Backup' }); return false; }
    if (way !== 'replace') return false;
  }
  const c = res.counts;
  const exported = res.exportedAt && !Number.isNaN(Date.parse(res.exportedAt)) ? fmtDate(toIso(new Date(res.exportedAt)), 'numeric') : null;
  const ok = await confirmDialog({
    title: empty ? 'Backup laden?' : 'Backup wiederherstellen?',
    iconName: 'upload',
    danger: !empty,
    message: empty ? `Hier ist noch nichts eingetragen. Das Backup${exported ? ` vom ${exported}` : ''} wird komplett geladen, auch der Trainingsplan.` : `Alle aktuellen Daten auf diesem Gerät werden durch das Backup${exported ? ` vom ${exported}` : ''} ersetzt.`,
    details: html`
      <ul class="confirm-list confirm-list--lines">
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
    confirmLabel: empty ? 'Alles laden' : 'Daten ersetzen'
  });
  if (!ok) return false;
  try {
    await applyBackup(res.data);
  } catch (e) {
    reportError(e, 'import');
    return false;
  }
  S.ui.prog.exerciseId = null;
  S.ui.prog.weekMonday = null;
  S.ui.prog.compareMonday = null;
  S.ui.prog.exFilter = 'all';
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
    fields: [{ name: 'json', label: 'Backup-Text', type: 'textarea', placeholder: '{"app":"IRONLOG_GYM_TRACKER", …}', required: true, rows: 7, hint: 'Füge den kompletten kopierten Text ein. In Teilen kopiert? Alle Teile der Reihe nach in dieses Feld einfügen. Zeilenumbrüche dazwischen sind egal. Vor dem Ersetzen siehst du eine Zusammenfassung.' }]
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
      <p class="form-intro" style="margin-bottom:16px">Beim ersten Start dieser Version wurde der komplette vorherige Datenstand automatisch gesichert. Deine Daten wurden unverändert übernommen. Die Sicherung ist nur ein zusätzliches Netz.</p>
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
            message: `Alle aktuellen Daten auf diesem Gerät werden durch den gesicherten Stand vom ${fmtDate(date, 'numeric')} ersetzt, unverändert, Datensatz für Datensatz. Alles, was du seitdem eingetragen hast, geht dabei verloren.`,
            details: html`<ul class="confirm-list confirm-list--lines"><li><span>Einträge im Verlauf</span><b>${S.sessions.length} → ${n}</b></li></ul>`,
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

/** Was nur im Ersatzspeicher liegt: Trainings, Essen und Gewicht zusammen. */
function orphans() {
  const sessions = S.lsOrphans ? S.lsOrphans.sessions : [];
  const food = Nutri.lsOrphans();
  const f = food || { entries: [], checkins: [] };
  const all = [...sessions, ...f.entries, ...f.checkins];
  return all.length ? {
    food,
    count: all.length,
    dates: all.map((x) => x.date).sort(),
    parts: [sessions.length ? plural(sessions.length, 'Training', 'Trainings') : '', f.entries.length ? `${fmtNum(f.entries.length, 0)}-mal Essen` : '', f.checkins.length ? `${fmtNum(f.checkins.length, 0)}-mal Gewicht` : ''].filter(Boolean).join(', ')
  } : null;
}
Actions['ls-rescue'] = async () => {
  const o = orphans();
  if (!o) return;
  const dates = o.dates;
  const choice = await choiceDialog({
    title: `${plural(o.count, 'Eintrag', 'Einträge')} übernehmen?`,
    iconName: 'history',
    message: `Zeitraum: ${fmtDate(dates[0], 'numeric')} bis ${fmtDate(dates[dates.length - 1], 'numeric')}. ${o.parts}. Sie kommen zu deinen Daten dazu. Es wird nichts ersetzt oder gelöscht.`,
    options: [
      { value: 'adopt', label: 'Übernehmen', kind: 'primary' },
      { value: 'dismiss', label: 'Nicht übernehmen und ausblenden', kind: 'soft' },
      { value: 'later', label: 'Später entscheiden', kind: 'ghost' }
    ]
  });
  if (choice === 'adopt') {
    if (o.food) await Nutri.importMerge(o.food);
    adoptLocalStorageOrphans();
    dismissLocalStorageOrphans();
    refreshPristineDraft();
    renderView('data');
    toast(`${plural(o.count, 'Eintrag', 'Einträge')} übernommen`, { type: 'success' });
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
    title: 'IRONLOG als App',
    body: App.isIos ? html`
      <ol class="steps">
        <li>Öffne diese Seite in <b>Safari</b>.</li>
        <li>Tippe auf <b>Teilen</b> (Quadrat mit Pfeil nach oben).</li>
        <li>Wähle <b>„Zum Home-Bildschirm“</b> und bestätige mit <b>Hinzufügen</b>.</li>
      </ol>
      <p class="hint" style="margin-top:16px">Wichtig: Die App auf dem Home-Bildschirm hat auf dem iPhone einen eigenen Speicher. Wenn du schon im Browser Einheiten eingetragen hast, erstelle vorher ein Backup und lade es in der installierten App.</p>` : html`
      <ol class="steps">
        <li>Öffne das <b>Browser-Menü</b> (meist ⋮).</li>
        <li>Wähle <b>„App installieren“</b> bzw. <b>„Zum Startbildschirm hinzufügen“</b>.</li>
        <li>Bestätige. IRONLOG erscheint wie eine normale App.</li>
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
    title: 'Beispiel-Trainings laden?',
    iconName: 'flask',
    message: 'Es werden 32 Beispiel-Einträge der letzten Wochen in deinen Verlauf eingefügt. Sie sind als „Demo“ markiert und lassen sich hier jederzeit wieder entfernen, deine echten Einheiten bleiben unberührt.',
    confirmLabel: 'Beispiele laden'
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
    title: S.sessions.length === 1 ? 'Den einen Eintrag löschen?' : `Alle ${S.sessions.length} Einträge löschen?`,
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
  renderView('data');
  toast('Alle Einträge gelöscht');
};

Actions['factory-reset'] = async () => {
  const first = await choiceDialog({
    title: 'Alles zurücksetzen?',
    iconName: 'alert',
    danger: true,
    message: 'Verlauf, Trainingsplan, Übungen, Geräte, Wochenziele, Ernährung, Gewicht und Maße werden gelöscht. Der mitgelieferte Start-Plan wird wiederhergestellt.',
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
    final: true,
    message: 'Dieser Schritt lässt sich nicht rückgängig machen.',
    confirmLabel: 'Ja, alles zurücksetzen'
  });
  if (!sure) return;
  await factoryReset();
  S.ui.prog.exerciseId = null;
  S.ui.prog.weekMonday = null;
  S.ui.prog.compareMonday = null;
  S.ui.prog.exFilter = 'all';
  switchTab('workout');
  toast('IRONLOG wurde zurückgesetzt');
};

/* ---------- Was ist neu (Changelog) --------------------------------------------------------- */
Actions['changelog'] = () => {
  /** „Training: Offen ist …“ → der Bereich steht als kleine Überschrift davor. */
  const line = (t) => {
    const m = /^([^:.„]{3,26}): (.+)$/s.exec(t);
    return m ? html`<li><b>${m[1]}</b><span class="sr-only">: </span>${m[2].charAt(0).toUpperCase() + m[2].slice(1)}</li>` : html`<li>${t}</li>`;
  };
  const item = (c, i) => html`
    <section class="${cls('clog-item', !i && 'is-now')}">
      <h3 class="clog-v">${c.v}<small>${fmtDate(c.date, 'numeric')}</small></h3>
      <ul>${c.items.map(line)}</ul>
    </section>`;
  const body = (all) => html`
    <div class="clog">${(all ? CHANGELOG : CHANGELOG.slice(0, 5)).map(item)}</div>
    ${all ? '' : html`<button type="button" class="btn btn--block" data-clog-all style="margin-top:20px">Ältere Versionen</button>`}`;
  Sheets.open({
    title: 'Was ist neu?',
    subtitle: `Du nutzt Version ${APP_VERSION}`,
    className: 'layer--tall',
    body: body(false),
    onMount(el, handle) { el.addEventListener('click', (e) => { if (e.target.closest('[data-clog-all]')) handle.setBody(body(true)); }); }
  });
};
