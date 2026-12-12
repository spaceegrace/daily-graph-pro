// Network-first so updates show up right away; cached copy is the offline fallback.
// Only deletes this app's own old caches, so other apps on the same site (like Meal Pond) keep theirs.
const CACHE_PREFIX = "daily-graph-pro-";
const CACHE_NAME = CACHE_PREFIX + "v30";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./extras.js",
  "./cloud-config.js",
  "./cloud.js",
  "./nightscout.js",
  "./pond.js",
  "./manifest.json",
  "./frogicon.png",
  "./vendor/jspdf.umd.min.js",
  "./vendor/chart.umd.min.js",
  "./vendor/exceljs.min.js",
  "./vendor/FileSaver.min.js"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  // Only this app's own files: Google sign-in and Drive requests go straight to the network.
  if (new URL(event.request.url).origin !== self.location.origin) return;

  // cache: "no-cache" asks the server every time (a quick check when nothing changed), so the
  // browser's own cache can't hand back an old app.js next to a new index.html.
  event.respondWith(
    fetch(event.request.url, { cache: "no-cache", credentials: "same-origin" })
      .then(response => {
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
