/* Service worker : garde l'appli, les photos et les morceaux de carte déjà vus dispo hors ligne */
const CACHE = "ziyarat-v10";
const TILES = "ziyarat-tuiles-v4";
const MAX_TILES = 1500;
const BASE = new URL("./", self.location.href).href;
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png",
  "./photos/badr.jpg", "./photos/chifa.jpg", "./photos/hamza.jpg", "./photos/hira.jpg",
  "./photos/houdaybiyyah.jpg", "./photos/rawhah.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELL.map((u) => cache.add(new URL(u, BASE)).catch(() => {})));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "trim-tiles") trimTiles();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE && k !== TILES).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

async function trimTiles() {
  const cache = await caches.open(TILES);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Morceaux de carte : avec du réseau, on laisse le navigateur les charger lui-même
  // (les serveurs de carte refusent souvent les demandes relayées par le service worker).
  // Sans réseau, on sert ceux que l'appli a déjà mis de côté.
  if (/(^|\.)(tile\.openstreetmap\.org|tile\.openstreetmap\.fr|tile\.opentopomap\.org)$/.test(url.hostname)) {
    if (self.navigator.onLine) return;
    event.respondWith(
      (async () => {
        const cache = await caches.open(TILES);
        return (await cache.match(req.url, { ignoreVary: true })) || new Response("", { status: 504 });
      })()
    );
    return;
  }

  // Photos des lieux ajoutés (Supabase) : cache d'abord, pour les revoir hors ligne
  if (url.hostname.endsWith(".supabase.co") && url.pathname.includes("/storage/v1/object/public/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })()
    );
    return;
  }

  if (url.origin !== self.location.origin && !url.hostname.endsWith("fonts.gstatic.com") && !url.hostname.endsWith("fonts.googleapis.com")) return;

  // Appli : réseau d'abord, cache en secours (pour l'ouvrir sans connexion)
  event.respondWith(
    (async () => {
      try {
        // Pages HTML : on passe outre le cache du navigateur pour toujours avoir la dernière version
        const res = req.mode === "navigate" ? await fetch(req.url, { cache: "no-cache", credentials: "same-origin" }) : await fetch(req);
        if (res.ok) {
          const cache = await caches.open(CACHE);
          cache.put(req, res.clone());
        }
        return res;
      } catch {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === "navigate") {
          const shell = (await caches.match("./index.html")) || (await caches.match("./"));
          if (shell) return shell;
        }
        throw new Error("hors ligne");
      }
    })()
  );
});
