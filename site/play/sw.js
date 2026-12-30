// 離線遊玩：把遊戲存進手機。開啟時先拿網路上的最新版，3 秒內拿不到就用存好的
const NAME = 'baseball-game-__VERSION__', FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// 1.8.2 以前的頁面不會自己換新：這次接手時直接幫它重新開啟。1.8.3 起由遊戲自己在主選單更新，不打斷比賽
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(n => n.startsWith('baseball-game-') && n !== NAME); let stale = false;
  for (const n of old) { try { const r = await (await caches.open(n)).match('./'); if (r && !(await r.text()).includes('version.json')) stale = true; } catch { /* 讀不到就照一般流程 */ } await caches.delete(n); }
  await self.clients.claim(); if (stale) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
// 新版抓到後換掉舊的一份；檔案沒變時伺服器只回「沒變」，不會重新下載
const fresh = async c => { const r = await fetch('./', { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error('bad'); await c.put('./', r.clone()); return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/version.json')) return;
  if (e.request.mode === 'navigate') {
    const net = caches.open(NAME).then(fresh); e.waitUntil(net.catch(() => {}));
    return e.respondWith((async () => { const c = await caches.open(NAME), old = await c.match('./'); if (!old) return net; return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 3000))]); })());
  }
  e.respondWith(caches.open(NAME).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
