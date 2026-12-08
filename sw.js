// Lernapp service worker: keeps the app usable offline.
// Bump VERSION whenever an app file changes (index.html, app.js, app.css, icons, vendor),
// so phones fetch the new files. Card data in data/*.json does NOT need a bump:
// it is always fetched from the network first and only falls back to the cache offline.
const VERSION = "lernapp-v7";
const FILES = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./manifest.webmanifest",
  "./vendor/katex/katex.min.css",
  "./vendor/katex/katex.min.js",
  "./vendor/katex/auto-render.min.js",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/favicon.png"
];
const DATA = "lernapp-data";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // Card data: network first, so new cards from Claude show up right away.
  if (url.pathname.includes("/data/") && url.pathname.endsWith(".json")) {
    e.respondWith(
      fetch(e.request).then((r) => {
        if (r.ok) { const copy = r.clone(); caches.open(DATA).then((c) => c.put(url.pathname, copy)); }
        return r;
      }).catch(() => caches.open(DATA).then((c) => c.match(url.pathname)))
    );
    return;
  }
  // Everything else: cache first; card images and formula fonts are cached when first used.
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok && (url.pathname.includes("/data/") || url.pathname.includes("/vendor/"))) {
        const copy = r.clone(); caches.open(url.pathname.includes("/data/") ? DATA : VERSION).then((c) => c.put(e.request, copy));
      }
      return r;
    }))
  );
});
