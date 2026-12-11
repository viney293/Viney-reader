/* Hndrx e-reader service worker
   Keep this file beside index.html in the GitHub repository.
   Dynamic access data (keys.json, articles.json) is deliberately never cached.

   HOW TO FORCE EVERYONE TO GET NEW FILES:
   Change CACHE_NAME below (v5 -> v6 etc.) whenever you change the logo,
   cover or icons. Visitors then pick up the new files on their next visit.
*/
"use strict";

const CACHE_NAME = "hndrx-reader-v5";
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
    // stop the service worker from installing.
    await Promise.all(APP_SHELL.map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload" });
        if (response.ok) await cache.put(url, response);
      } catch (_) {
        // The reader still installs if an optional asset is unavailable.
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
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/keys.json") ||
      url.pathname.endsWith("/articles.json") ||
      url.pathname.endsWith("/sw.js")) return;

  // Page loads: always try the latest published reader first.
  // Fall back to the cached page only when the visitor is offline.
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

  // Images and other local files: show the cached copy instantly, but quietly
  // fetch a fresh copy in the background so changes (like a new logo) appear
  // on the next visit without needing a version bump.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    const refresh = fetch(request).then((response) => {
      if (response && response.ok && response.type === "basic") {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(refresh);
      return cached;
    }

    const response = await refresh;
    return response || new Response("", { status: 504, statusText: "Offline" });
  })());
});
