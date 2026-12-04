/* Hndrx e-reader service worker
   Keep this file beside index.html in the GitHub repository.
   Dynamic access data is deliberately never cached.
*/
"use strict";

const CACHE_NAME = "hndrx-reader-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./hndrx-e-reader.png",
  "./cover3d.jpg",
  "./cover.jpg",
  "./icons/favicon-16.png",
  "./icons/favicon-32.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache each item separately so one optional/missing image does not
    // prevent the service worker from installing.
    await Promise.all(APP_SHELL.map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload" });
        if (response.ok) await cache.put(url, response);
      } catch (_) {
        // The reader can still install if an optional asset is unavailable.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((name) => {
      // Remove the previous Vineys cache and older Hndrx caches.
      if ((name.startsWith("vineys-reader-") ||
           name.startsWith("hndrx-reader-")) && name !== CACHE_NAME) {
        return caches.delete(name);
      }
    }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept external requests, access checks, or live JSON data.
  // In particular, keys.json must always be fetched fresh.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/keys.json") ||
      url.pathname.endsWith("/articles.json") ||
      url.pathname.endsWith("/sw.js")) return;

  // For page navigation, prefer the latest published reader.
  // Use the cached page only when the visitor is offline.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put("./index.html", response.clone());
        }
        return response;
      } catch (_) {
        const cached = await caches.match("./index.html");
        return cached || new Response(
          "Hndrx e-reader is unavailable offline. Please reconnect and try again.",
          {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          }
        );
      }
    })());
    return;
  }

  // Cache-first for local static assets, with a network fallback.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  })());
});
