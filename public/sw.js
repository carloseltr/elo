const CACHE = "elo-public-v1";
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/community.jpg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("elo-public-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  const publicCatalog = /^\/api\/library\/(search|items\/[^/]+|licenses)$/.test(
    url.pathname,
  );
  if (url.pathname.startsWith("/api/") && !publicCatalog) return;
  if (
    !publicCatalog &&
    event.request.mode !== "navigate" &&
    !url.pathname.startsWith("/assets/") &&
    !PRECACHE.includes(url.pathname)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(event.request);
        if (
          response.ok &&
          (publicCatalog ||
            url.pathname.startsWith("/assets/") ||
            PRECACHE.includes(url.pathname))
        )
          await cache.put(event.request, response.clone());
        return response;
      } catch (error) {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          const shell = await caches.match("/");
          if (shell) return shell;
        }
        throw error;
      }
    })(),
  );
});
