// Offline support: app shell is cached; trouble-code files are cached as they're used;
// NHTSA API calls go network-first with a cached fallback.
const VERSION = "jc-v36";
const API_CACHE = "jc-api";
const SHELL = [
  "./",
  "index.html",
  "css/app.css",
  "fonts/barlow-400.woff2",
  "fonts/barlow-500.woff2",
  "fonts/barlow-600.woff2",
  "fonts/barlow-condensed-600.woff2",
  "fonts/barlow-condensed-700.woff2",
  "fonts/jetbrains-mono.woff2",
  "js/app.js",
  "js/causes.js",
  "js/debug.js",
  "js/engines.js",
  "js/fixnotes.js",
  "js/maintenance.js",
  "js/obd.js",
  "js/parts.js",
  "js/scan.js",
  "js/terms.js",
  "js/vin.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "data/dtc/index.json",
  "data/dtc/files.json",
  "data/oem/files.json",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== API_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // App code (HTML/JS/CSS): network first so a new deploy shows up on the next load;
    // cached copy when offline. Data files: cache first (they rarely change).
    const isData = url.pathname.includes("/data/") || url.pathname.includes("/icons/") || url.pathname.includes("/vendor/");
    e.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (isData && hit) return hit;
        return fetch(req)
          .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
          .catch(() => hit || cache.match("index.html"));
      })
    );
  } else if (/(^|\.)nhtsa\.(gov|dot\.gov)$|fueleconomy\.gov$/.test(url.hostname)) {
    // API: serve a cached copy younger than 12 h straight away; otherwise go to the
    // network, falling back to any cached copy when offline. Keeps the newest ~80 responses.
    e.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const fresh = hit && Date.now() - +(hit.headers.get("x-cached-at") || 0) < 12 * 3600e3;
        if (fresh) return hit;
        const net = fetch(req).then(async (res) => {
          if (res.ok) {
            const body = await res.clone().blob();
            const h = new Headers(res.headers); h.set("x-cached-at", String(Date.now()));
            await cache.put(req, new Response(body, { status: res.status, headers: h }));
            const keys = await cache.keys();
            for (const k of keys.slice(0, Math.max(0, keys.length - 80))) cache.delete(k);
          }
          return res;
        });
        return net.catch(() => hit || Response.error());
      })
    );
  }
});
