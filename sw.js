/* Vineys Reader service worker.
   Network-first for the reader page prevents an old cached index.html from
   keeping the app stuck on an outdated version. Other requests (including
   keys.json and the payment verification endpoint) pass straight to network.
*/
const CACHE_NAME = "vineys-reader-shell-v2";
const BASE_URL = new URL("./", self.registration.scope);
const INDEX_URL = new URL("index.html", BASE_URL).href;

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith("vineys-reader-") && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle page navigations to this reader's own origin.
  if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetch(request, { cache: "no-store" });
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(INDEX_URL, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await caches.match(INDEX_URL);
      if (cached) return cached;
      return new Response(
        "Vineys Reader is offline and no saved copy is available. Please reconnect and reload the page.",
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }
  })());
});
