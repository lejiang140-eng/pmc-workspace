/* PMC 工作台免费公开版 · Service Worker（只缓存本站静态文件，不碰任何用户数据） */
const CACHE = 'pmc-share-v4.5a';
const SHELL = [
  './', 'index.html', 'privacy.html', 'manifest.webmanifest', 'icon.svg',
  'v25-share.css', 'v24-tokens.css', 'v24-ui.css', 'wb/style.css',
  'v25-local.js', 'v24-nav.js', 'v24-home.js', 'v24-composer.js', 'v24-vision.js', 'v24-fx.js',
  'wb/config.js', 'wb/app.js', 'wb/v22-theme.js', 'wb/v22-nav.js', 'wb/v22-store.js',
  'wb/v22-pages.js', 'wb/v22-p2.js', 'wb/v22-p3.js', 'wb/v22-p4.js', 'wb/v22-timeline.js', 'wb/v22-chat.js', 'wb/v22-nl.js', 'wb/v22-ai.js', 'wb/v22-ai-service.js', 'wb/v22-p5.js', 'wb/v22-calendar.js', 'wb/v22-qa.js',
  'wb/v22-eng.js', 'wb/v22-polish.js', 'wb/v22-palette.js', 'wb/v22-core.js', 'wb/v22-quickentry.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 跨域（含任何第三方接口）一律不缓存、不拦截

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('index.html')))
  );
});









