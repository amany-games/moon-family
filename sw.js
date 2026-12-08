const VERSION = '1.18.0';
const CACHE = 'moonfam-' + VERSION;
const FILES = [
  './', './index.html', './game.js', './manifest.json',
  './assets/bg.jpg',
  './assets/man.png', './assets/woman.png', './assets/boy.png', './assets/girl.png',
  './assets/babyboy.png', './assets/babygirl.png', './assets/teenboy.png', './assets/teengirl.png',
  './assets/man_mid.png', './assets/woman_mid.png', './assets/man_old.png', './assets/woman_old.png',
  './assets/man2.png', './assets/woman2.png',
  './assets/man_blink.png', './assets/woman_blink.png', './assets/boy_blink.png', './assets/girl_blink.png',
  './assets/babyboy_blink.png', './assets/babygirl_blink.png', './assets/teenboy_blink.png', './assets/teengirl_blink.png',
  './assets/man_mid_blink.png', './assets/woman_mid_blink.png', './assets/man_old_blink.png', './assets/woman_old_blink.png',
  './assets/man2_blink.png', './assets/woman2_blink.png',
  './assets/story_bg.jpg',
  './assets/icon192.png', './assets/icon512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f=>fetch(new Request(f,{cache:'reload'})).then(r=>{ if(!r.ok) throw new Error(f); return c.put(f,r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const code = e.request.mode==='navigate' || /\.(html|js|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (code){
    e.respondWith(fetch(new Request(e.request,{cache:'no-cache'})).then(resp => {
      const copy = resp.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return resp;
    }).catch(() => caches.match(e.request, {ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(e.request, {ignoreSearch:true}).then(r => r || fetch(e.request).then(resp => {
    const copy = resp.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return resp;
  }).catch(() => r)));
});
