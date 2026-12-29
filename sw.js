/* IRONLOG · Service Worker · Build 6.0.0-pulse
   ----------------------------------------------------------------------------
   Aufgabe: Die App startet auch ohne Netz (Studio-Keller) und aktualisiert
   sich selbst, sobald eine neue sw.js auf dem Server liegt.

   Grundsätze
   · Jede Fassung hat ihren eigenen Cache, der alle Dateien genau dieser Fassung
     enthält. Eine neue Fassung wird erst komplett geladen und übernimmt dann
     auf einmal. Reißt die Verbindung ab, bleibt alles beim Alten und der
     Browser versucht es später erneut. Alte und neue Dateien mischen sich nie.
   · Die App-Seite kommt sofort aus dem Cache. Im Hintergrund wird nachgesehen,
     ob der Server eine andere Fassung hat. Ist sie geladen, zeigt die App
     „Neue Version“ mit „Neu starten“.
   · „…/“ und „…/index.html“ sind dieselbe Seite (ein Cache-Eintrag).
   · In den Cache kommt nur, was sich als vollständige IRONLOG-Seite ausweist
     (Kennung <meta name="ironlog-build"> und abschließendes </html>). Fehler-
     seiten, abgebrochene Übertragungen oder WLAN-Anmeldeseiten ersetzen die
     App also nie.
   · Alles, was nicht zur App gehört, bleibt unberührt: fremde Adressen im
     selben Bereich gehen unverändert ans Netz, Caches anderer Seiten auf
     derselben Domain werden nicht angefasst.
   · Liefert der Server unter der App-Adresse dauerhaft eine andere Seite
     (z. B. weil die vorherige Version zurückgespielt wurde), gibt der
     Service Worker seine Kopie auf und überlässt die Adresse dem Server –
     aber erst, wenn sich das nach einigen Minuten bestätigt (eine einzelne
     veraltete Antwort direkt nach einem Upload kostet die Offline-Kopie nicht).
   Nutzerdaten (IndexedDB) fasst diese Datei an keiner Stelle an.
   ---------------------------------------------------------------------------- */
'use strict';

const BUILD = '6.0.0-pulse';
const SW_MARK = 'IRONLOG · Service Worker';
const SCOPE = self.registration.scope;                       // z. B. https://name.github.io/gym/
const FAMILY = 'ironlog-app:' + new URL(SCOPE).pathname;     // je Installationsort eigene Caches …
const CACHE = FAMILY + '@' + BUILD;                          // … und darin je Fassung einer
const ROOT_KEY = SCOPE;
const BUILD_HEADER = 'X-Ironlog-Build';
const FOREIGN_CONFIRM_MS = 12 * 60 * 1000;                   // länger als die Cache-Zeit von GitHub Pages (10 min)
/** Merkzettel im eigenen Cache: „unter dieser Adresse wurde eine andere Seite gesehen – seit wann?“ */
const foreignNoteKey = (key) => SCOPE + '__ironlog-sw__/foreign?page=' + encodeURIComponent(key);
const ASSETS = [
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'vendor/zxing-browser.min.js',
  'css/farben.css',
  'css/basis.css',
  'css/glut.css',
  'fonts/figtree.woff2',
  'css/training.css',
  'css/ernaehrung.css',
  'css/koerper.css',
  'css/fortschritt.css',
  'css/plan.css',
  'js/constants.js',
  'js/utils.js',
  'js/storage.js',
  'js/workout-math.js',
  'js/week-review.js',
  'js/charts.js',
  'js/heatmap.js',
  'js/recap.js',
  'js/meal-templates.js',
  'js/nutri-paste.js',
  'js/ui-motion.js',
  'js/glut.js',
  'js/training-logic.js',
  'js/trend.js',
  'js/state.js',
  'js/plan-logic.js',
  'js/backup.js',
  'js/ui.js',
  'js/registry.js',
  'js/dialogs.js',
  'js/view-training.js',
  'js/view-stats.js',
  'js/stats-parts.js',
  'js/progress-logic.js',
  'js/view-week.js',
  'js/view-exercise.js',
  'js/view-muscles.js',
  'js/view-history.js',
  'js/view-plan.js',
  'js/view-library.js',
  'js/view-data.js',
  'js/nutrition-logic.js',
  'js/body-logic.js',
  'js/nutrition-import.js',
  'js/nutrition-store.js',
  'js/view-nutrition.js',
  'js/view-nutri-goals.js',
  'js/goal-plan.js',
  'js/view-nutri-import.js',
  'js/nutri-parts.js',
  'js/view-nutrition-sheets.js',
  'js/view-scanner.js',
  'js/view-net-analysis.js',
  'js/view-nutrition-overview.js',
  'js/view-body.js',
  'js/view-body-sheets.js',
  'js/view-recap.js',
  'js/view-dailies.js',
  'js/app.js'
].map((path) => new URL(path, SCOPE).href);

const bare = (url) => url.split(/[?#]/)[0];

/** Cache-Schlüssel einer Seite: ohne Query/Hash, „…/index.html“ zählt als „…/“. */
function pageKey(url) {
  const u = new URL(url);
  const path = u.pathname.endsWith('/index.html') ? u.pathname.slice(0, -'index.html'.length) : u.pathname;
  return u.origin + path;
}

/** Build-Kennung einer IRONLOG-Seite ('' = keine IRONLOG-Seite). Reihenfolge und Anführungszeichen der Attribute sind egal. */
function buildOf(text) {
  const tag = /<meta\b[^>]*\bname\s*=\s*["']?ironlog-build(?=["'\s>\/])[^>]*>/i.exec(text.slice(0, 16384));
  const m = tag && /\bcontent\s*=\s*["']?([^"'\s>]+)/i.exec(tag[0]);
  return m ? m[1].replace(/[^\w.+-]/g, '') : '';
}
/** Vollständig übertragen: das schließende </html> steht ganz am Ende (danach höchstens noch Leerraum oder ein Kommentar). */
const isCompleteHtml = (text) => { const i = text.toLowerCase().lastIndexOf('</html>'); return i >= 0 && i >= text.length - 1024; };

/** Seite vom Server holen und einordnen: app | foreign | error | other | offline. */
async function fetchDocument(key, cacheMode) {
  let res;
  try {
    res = await fetch(new Request(key, { cache: cacheMode, credentials: 'same-origin' }));
  } catch (_) {
    return { state: 'offline' };
  }
  if (res.type !== 'basic' || res.redirected) return { state: 'other' };
  if (!res.ok) return { state: 'error', status: res.status };
  let text;
  try { text = await res.text(); } catch (_) { return { state: 'offline' }; }      // Übertragung abgebrochen
  if (!/html/i.test(res.headers.get('Content-Type') || '') || !isCompleteHtml(text)) return { state: 'other' };
  const build = buildOf(text);
  return build ? { state: 'app', text, build } : { state: 'foreign' };
}

async function notifyUpdate(key) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    let same = false;
    try { same = pageKey(client.url) === key; } catch (_) { /* ungewöhnliche Adresse */ }
    if (same) client.postMessage({ type: 'UPDATE_READY' });
  }
}

/** Sich vollständig zurückziehen: eigener Cache weg, Abmeldung. (Ruft eine Seite danach erneut
    register('./sw.js') auf, bleibt die Anmeldung bestehen – dann reicht diese Datei nur noch durch.) */
async function retire() {
  try { await caches.delete(CACHE); } catch (_) { /* nichts zu löschen */ }
  await self.registration.unregister();
}

/**
 * Unter der App-Adresse liegt eine andere, vollständige Seite. Erst merken, und nur wenn es bei einer späteren
 * Prüfung (frühestens nach FOREIGN_CONFIRM_MS) immer noch so ist, die Adresse dem Server überlassen.
 */
async function stepAside(key) {
  if (!(await cachedPage(key))) {
    // Für diese Adresse liegt nichts (mehr) von uns vor. Wurde der Cache schon aufgegeben, Abmeldung nachholen.
    let cacheExists = true;
    try { cacheExists = await caches.has(CACHE); } catch (_) { /* unbekannt → nichts tun */ }
    if (!cacheExists && key === ROOT_KEY) await retire();
    return;
  }
  const cache = await caches.open(CACHE);
  const noteKey = foreignNoteKey(key);
  const note = await cache.match(noteKey);
  const since = note ? Number(await note.text()) : 0;
  const now = Date.now();
  if (!since || !Number.isFinite(since) || since > now) {      // erste Sichtung: nur merken, Kopie behalten
    await cache.put(noteKey, new Response(String(now), { headers: { 'Content-Type': 'text/plain' } }));
    return;
  }
  if (now - since < FOREIGN_CONFIRM_MS) return;                // noch nicht bestätigt

  let res;
  try { res = await fetch(new Request(self.location.href, { cache: 'no-store' })); } catch (_) { return; }
  if (res.status === 404 || res.status === 410) { await retire(); return; }    // auch sw.js wurde entfernt → App wurde ersetzt
  if (!res.ok || res.redirected) return;
  let text = '';
  try { text = await res.text(); } catch (_) { return; }
  if (!text.includes(SW_MARK)) return;
  // sw.js liegt noch auf dem Server, die Seite wurde aber dauerhaft ausgetauscht (z. B. vorherige Version zurückgespielt):
  // eigene Kopie aufgeben und offenen Fenstern anbieten, neu zu laden – sie bekommen dann die Seite des Servers.
  await cache.delete(key);
  await cache.delete(noteKey);
  await notifyUpdate(key);
}

/**
 * Nachsehen, ob unter der App-Adresse noch die App liegt. Eine neue Fassung wird hier nie einzeln übernommen: Der Browser
 * prüft bei jedem Start sw.js und installiert sie vollständig. (Hier kein registration.update(): Aus dem Service Worker
 * heraus verzögern Browser das um Minuten, und solange hängt der Wechsel.)
 */
async function refreshNow(key, cacheMode) {
  const doc = await fetchDocument(key, cacheMode);
  if (doc.state === 'foreign') { await stepAside(key); return 'foreign'; }
  if (doc.state !== 'app') return doc.state;
  if (await cachedPage(key)) await (await caches.open(CACHE)).delete(foreignNoteKey(key));   // die App-Seite ist (wieder) da → Merkzettel verwerfen
  return doc.build === BUILD ? 'same' : 'newer';
}

const inflight = new Map();
/** Wie refreshNow, aber nie parallel für dieselbe Seite und ohne je einen Fehler nach außen zu geben. */
function refreshPage(key, cacheMode = 'no-cache') {
  let job = inflight.get(key);
  if (!job) {
    job = refreshNow(key, cacheMode).catch(() => 'failed').then((result) => { inflight.delete(key); return result; });
    inflight.set(key, job);
  }
  return job;
}

/** Hinterlegte Seite (oder null). Legt – anders als caches.open – keinen leeren Cache an. */
async function cachedPage(key) {
  try { return (await caches.match(key, { cacheName: CACHE })) || null; } catch (_) { return null; }
}

/* ---------- Installation & Aktivierung -------------------------------------------- */
/** Eine Datei dieser Fassung holen. Die Kennung in der Adresse umgeht Zwischenspeicher, die nach einem Upload noch Altes liefern. */
async function fetchFile(url) {
  const res = await fetch(new Request(url + '?v=' + BUILD, { cache: 'no-store', credentials: 'same-origin' }));
  if (!res.ok || res.type !== 'basic' || res.redirected) throw new Error('Datei fehlt: ' + url);
  const body = await res.blob();                             // ganz übertragen, sonst Fehler
  return new Response(body, { status: 200, headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' } });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Alles oder nichts: Scheitert eine Datei, scheitert die Installation. Die bisherige Fassung läuft weiter,
    // beim nächsten Start versucht es der Browser erneut.
    const had = await caches.has(CACHE);
    try {
      const doc = await fetchDocument(ROOT_KEY + '?v=' + BUILD, 'no-store');
      if (doc.state !== 'app' || doc.build !== BUILD) throw new Error('Start-Seite passt nicht zu dieser Fassung');
      const files = await Promise.all(ASSETS.map(async (url) => [url, await fetchFile(url)]));
      const cache = await caches.open(CACHE);
      await Promise.all(files.map(([url, res]) => cache.put(url, res)));
      await cache.put(ROOT_KEY, new Response(doc.text, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', [BUILD_HEADER]: doc.build }
      }));
    } catch (err) {
      if (!had) await caches.delete(CACHE);
      throw err;
    }
    await self.skipWaiting();
  })());
});

/** Caches früherer Fassungen dieser App entfernen – und nur diese. */
async function dropLegacyCaches() {
  const origin = self.location.origin + '/';
  const startPages = [SCOPE, SCOPE + 'index.html'];
  for (const name of await caches.keys()) {
    if (name === CACHE) continue;
    if (name === FAMILY || name.startsWith(FAMILY + '@')) {
      if (!self.registration.installing) await caches.delete(name);      // lädt schon die nächste Fassung, räumt sie selbst auf
      continue;
    }
    const cache = await caches.open(name);
    const urls = (await cache.keys()).map((req) => bare(req.url)).filter((url) => url.startsWith(origin));
    const ours = urls.some((url) => startPages.includes(url)) && urls.every((url) => url.startsWith(SCOPE));
    if (ours) await caches.delete(name);
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try { await dropLegacyCaches(); } catch (_) { /* aufräumen ist optional */ }
    await self.clients.claim();
  })());
});

/* ---------- Nachrichten der App ------------------------------------------------------
   CLIENT_READY { url, build, check }  – die App meldet sich nach dem Start (und wenn sie
                                         nach längerer Zeit wieder in den Vordergrund kommt)
   PRECACHE_PAGE { url }               – gleiche Bedeutung, von Fassung 2.0 ohne Build-Kennung */
async function clientReady(client, data) {
  const url = typeof data.url === 'string' ? data.url : (client && client.url) || '';
  if (!url.startsWith(SCOPE)) return;
  const key = pageKey(url);
  if (data.check) await refreshPage(key);
  try { await caches.delete(FAMILY); } catch (_) { /* aufräumen ist optional: Fassungen bis 4.14 legen ihren Cache beim Ablösen manchmal noch einmal an */ }
  if (!client || typeof data.build !== 'string' || !data.build) return;
  const hit = await cachedPage(key);
  const build = hit ? hit.headers.get(BUILD_HEADER) : '';
  // Die App läuft mit einer anderen Fassung als der, die bereits für den nächsten Start bereitliegt
  if (build && build !== data.build) client.postMessage({ type: 'UPDATE_READY' });
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'CLIENT_READY' && data.type !== 'PRECACHE_PAGE') return;
  event.waitUntil(clientReady(event.source, data).catch(() => {}));
});

/* ---------- Anfragen ------------------------------------------------------------------ */
function offlineResponse() {
  return new Response('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IRONLOG</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#000;color:#f1f4fa;font-family:system-ui,sans-serif;text-align:center;padding:24px"><div><h1 style="font-size:20px">Keine Verbindung</h1><p style="color:#a6b0c2">IRONLOG wurde auf diesem Gerät noch nicht vollständig geladen. Bitte einmal mit Internet öffnen.</p></div></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function servePage(event) {
  const key = pageKey(event.request.url);
  const hit = await cachedPage(key);
  if (hit) {
    event.waitUntil(refreshPage(key));
    return hit;
  }
  // Keine IRONLOG-Seite hinterlegt: die Anfrage geht unverändert ans Netz (echte Antwort inkl. 404 und Weiterleitungen)
  if (key !== ROOT_KEY) return fetch(event.request);
  try { return await fetch(event.request); } catch (_) { return offlineResponse(); }
}

async function serveAsset(event, url) {
  let hit = null;
  try { hit = (await caches.match(url, { cacheName: CACHE, ignoreVary: true })) || null; } catch (_) { /* ohne Cache weiter */ }
  return hit || fetch(event.request);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  if (req.mode === 'navigate') { event.respondWith(servePage(event)); return; }
  const url = bare(req.url);
  if (ASSETS.includes(url)) event.respondWith(serveAsset(event, url));
});
