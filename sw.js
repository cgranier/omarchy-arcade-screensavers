// Keeps the arcade playable offline. The network always comes first, so a new
// release shows up on the next load; the saved copy is only used when the
// network fails or takes too long.
const CACHE = "omarchy-arcade-v1", CORE = ["./", "./icon.svg", "./webapp.js", "./manifest.webmanifest", "./shared/three.min.js"], PATIENCE = 5000;
const keyOf = (url) => { const u = new URL(url); u.search = u.hash = ""; u.pathname = u.pathname.replace(/\/index\.html$/, "/"); return u.href; };
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("omarchy-arcade-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || e.request.headers.has("range") || !/(\/|\.(html|js|svg|png|webmanifest))$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = keyOf(e.request.url), saved = await cache.match(key);
    const live = fetch(e.request).then((r) => { if (r.status === 200 && r.type === "basic" && !r.redirected) { const copy = r.clone(); e.waitUntil(cache.put(key, copy).catch(() => {})); } return r; });
    if (!saved) return live;
    return Promise.race([live, new Promise((ok) => setTimeout(ok, PATIENCE, saved))]).catch(() => saved);
  })());
});
