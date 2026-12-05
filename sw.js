const VERSION = '1.0.0';
const CACHE = 'moonfam-' + VERSION;
const FILES = [
  './', './index.html', './game.js', './manifest.json',
  './assets/bg.jpg',
  './assets/man.png', './assets/woman.png', './assets/boy.png', './assets/girl.png',
  './assets/man_blink.png', './assets/woman_blink.png', './assets/boy_blink.png', './assets/girl_blink.png',
  './assets/icon192.png', './assets/icon512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  e.respondWith(caches.match(e.request, {ignoreSearch:true}).then(r => r || fetch(e.request).then(resp => {
    const copy = resp.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return resp;
  }).catch(() => r)));
});
