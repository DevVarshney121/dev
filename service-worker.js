const CACHE_NAME = "elite-stay-pg-v15";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./about.html",
  "./rooms.html",
  "./facilities.html",
  "./gallery.html",
  "./contact.html",
  "./property.html",
  "./manifest.json",
  "./images/pwa-192.png",
  "./images/pwa-512.png",
  "./css/style.css",
  "./js/main.js",
  "./js/home-cms.js",
  "./js/about-cms.js",
  "./js/rooms-cms.js",
  "./js/facilities-cms.js",
  "./js/gallery-cms.js",
  "./js/contact-cms.js"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE)).catch(() => {})
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Network-First strategy ONLY for same-origin website pages/assets.
// Cross-origin CDNs (FontAwesome, Supabase, Formspree), /api/, aur /admin/ browser directly load karega.
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin")
  ) {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.status === 200) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return networkResponse;
      } catch {
        const cached = await caches.match(event.request);
        return cached || Response.error();
      }
    })()
  );
});
