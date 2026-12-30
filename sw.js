"use strict";

const PREFIX = "cyberdrift-";
const CACHE = PREFIX + "v2.4";

const BASE = self.registration.scope;
const APP_URL = new URL("./", BASE).href;

const PRECACHE_URLS = [
  APP_URL,
  new URL("manifest.webmanifest", BASE).href,
  new URL("icon.svg", BASE).href,
  new URL("icon-192.png", BASE).href,
  new URL("icon-512.png", BASE).href
];

function clean(response) {
  return Boolean(
    response &&
    response.ok &&
    !response.redirected &&
    response.type !== "opaque"
  );
}

async function precache() {
  const cache = await caches.open(CACHE);

  const results = await Promise.allSettled(
    PRECACHE_URLS.map(async (url) => {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "follow"
      });

      if (!clean(response)) {
        throw new Error("Resposta inválida para cache: " + url);
      }

      await cache.put(url, response.clone());
    })
  );

  const appCached = await cache.match(APP_URL);
  if (!appCached) {
    await caches.delete(CACHE);
    throw new Error("Não foi possível guardar a página principal.");
  }

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.warn(
        "[Cyber Drift] Recurso não pré-guardado:",
        PRECACHE_URLS[index],
        result.reason
      );
    }
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precache();
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const response = await fetch(request);
          if (clean(response)) {
            await cache.put(request, response.clone());
            if (url.href === APP_URL) {
              await cache.put(APP_URL, response.clone());
            }
          }
          return response;
        } catch (error) {
          const fallback = await cache.match(APP_URL);
          if (fallback) return fallback;
          return new Response(
            "CYBER DRIFT: PULSE está offline. Abre o jogo novamente quando houver ligação.",
            {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" }
            }
          );
        }
      })()
    );
    return;
  }

  const isStatic =
    ["script", "style", "image", "font"].includes(request.destination) ||
    url.pathname.endsWith("/manifest.webmanifest");

  if (!isStatic) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (clean(response)) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        return new Response("", { status: 504 });
      }
    })()
  );
});
