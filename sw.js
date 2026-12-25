const CACHE_NAME = "boveda-medica-shell-v6";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: "no-cache" }))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchConLimite(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal, cache: "no-cache" }).finally(() => clearTimeout(timer));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const esPagina = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");

  // Red primero con límite de 2.5 s: siempre trae cambios nuevos y nunca se congela con datos móviles
  if (esPagina) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetchConLimite(req.url, 2500);
          if (fresh && fresh.ok) {
            await cache.put("./", fresh.clone());
            await cache.put("./index.html", fresh.clone());
            return fresh;
          }
        } catch (_) {}

        const cached = (await cache.match("./index.html")) || (await cache.match("./")) || (await cache.match(req, { ignoreSearch: true }));
        if (cached) return cached;

        return new Response("Sin conexión. Abre la Bóveda una vez con Wi-Fi para guardar copia.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
    );
    return;
  }

  if (APP_SHELL.some((p) => url.pathname.endsWith(p.replace("./", "/")))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const update = fetchConLimite(req.url, 3000)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(update);
          return cached;
        }
        return (await update) || new Response("", { status: 504 });
      })
    );
  }
});
