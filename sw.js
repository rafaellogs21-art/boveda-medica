const CACHE_NAME = "boveda-medica-shell-v5";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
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

function fetchConLimite(req, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(req, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Nunca interceptar la API de Google Apps Script ni dominios externos
  if (url.origin !== self.location.origin) return;

  // Navegación (index.html) y archivos del shell: abre al instante desde caché y actualiza en segundo plano
  if (req.mode === "navigate" || APP_SHELL.some((p) => url.pathname.endsWith(p.replace("./", "/")))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = (await cache.match(req, { ignoreSearch: true })) || (await cache.match("./index.html"));

        const updatePromise = fetchConLimite(req, 5000)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(updatePromise);
          return cached;
        }

        const fresh = await updatePromise;
        return fresh || new Response("Sin conexión. Abre la Bóveda una vez con Wi-Fi para guardar copia.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
    );
  }
});
