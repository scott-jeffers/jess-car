// Offline support: app shell is cached; trouble-code files are cached as they're used;
// NHTSA API calls go network-first with a cached fallback.
const VERSION = "jc-v6";
const SHELL = [
  "./",
  "index.html",
  "css/app.css",
  "js/app.js",
  "js/engines.js",
  "js/maintenance.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "data/dtc/index.json",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // Stale-while-revalidate for our own files
    e.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const hit = await cache.match(req, { ignoreSearch: true });
        const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      })
    );
  } else if (/nhtsa\.(gov|dot\.gov)$/.test(url.hostname)) {
    // Network first, fall back to the last good response when offline
    e.respondWith(
      fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION + "-api").then((c) => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req))
    );
  }
});
