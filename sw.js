const PREFIX = 'cyberdrift-';
const CACHE = PREFIX + 'v2.3';
const ASSETS = ['./Jogo.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

// Resposta redirecionada não pode atender uma navegação: recria sem a marca
const clean = async (res) => res.redirected
  ? new Response(await res.blob(), { status: res.status, headers: res.headers })
  : res;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async (url) => {
      const res = await fetch(url, { cache: 'reload' });
      if (!res.ok) throw new Error('Falha no precache: ' + url);
      await cache.put(url, await clean(res));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Rede primeiro (deploy novo aparece na hora), cache quando offline
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await clean(await fetch(req));
      if (res.ok && !new URL(req.url).search) e.waitUntil(cache.put(req, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = await cache.match('./Jogo.html');
        if (page) return page;
      }
      throw err;
    }
  })());
});
