// Garder VERSION identique à APP_VERSION dans app.js
const VERSION = "v7";
const CACHE_NAME = `mes-films-cache-${VERSION}`;
const ASSETS = ["./", "./index.html", "./style.css", "./app.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", event => {
  // cache:"reload" ignore le cache HTTP du navigateur : on récupère toujours les fichiers à jour
  event.waitUntil(caches.open(CACHE_NAME).then(cache => Promise.all(ASSETS.map(url =>
    fetch(new Request(url, { cache: "reload" })).then(r => r.ok ? cache.put(url, r) : null).catch(() => null)
  ))));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});

// Réseau d'abord (toujours la dernière version en ligne), cache en secours hors connexion
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => caches.match(event.request, { ignoreSearch: true }).then(cached => cached || caches.match("./index.html")))
  );
});
