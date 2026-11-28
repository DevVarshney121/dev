const CACHE_NAME = "elite-stay-pg-v14";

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
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE))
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

// Network-First strategy for pages/assets, aur /api/ + /admin/ ko kabhi cache nahi karna
// taaki Admin Dashboard se kiye gaye updates turant visitors ko dikhein.
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  if (
    event.request.method !== "GET" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && url.origin === self.location.origin) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
