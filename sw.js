/* STARK service worker: lets the app install on a phone/PC ("Add to Home screen") and run fully offline.
   Every app file is saved on first load. Online: the fresh copy is used (and saved again). Offline or on a very slow
   connection (> 3 s): the saved copy is used at once, so the Calculator, chat history, tasks and notes always open.
   Only this app's own files are touched. */
const CACHE = 'stark-shell-v11';
const SHELL = ['./', 'index.html', 'css/stark.css', 'js/button-actions.js', 'js/assistant-core.js', 'js/file-attachments.js', 'js/translation-text.js', 'js/translations.js', 'js/offline-knowledge.js', 'js/calculator-engine.js', 'js/calculator-screen.js', 'js/popup-dialogs.js', 'js/device-sync.js', 'js/e2e.js', 'js/learn.js', 'js/pc-control-screen.js',
  'manifest.webmanifest', 'icons/icon128.png', 'icons/icon192.png', 'icons/icon512.png'];
const SLOW_MS = 3000;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return;   // the sync server's answers are never cached
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? cache.match('index.html') : null));
    if (self.navigator && self.navigator.onLine === false) { const m = await saved(); if (m) return m; }
    const net = fetch(r).then(res => { if (res && res.ok) cache.put(r, res.clone()).catch(() => {}); return res; });
    try {
      return await Promise.race([net, new Promise((_, no) => setTimeout(no, SLOW_MS))]);
    } catch (_) {
      const m = await saved(); if (m) return m;
      try { return await net; } catch (__) { return Response.error(); }
    }
  })());
});
