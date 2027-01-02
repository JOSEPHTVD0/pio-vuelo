var CACHE = "piovuelo-v91";
var FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./css/events.css",
  "./js/firebase-config.js",
  "./js/i18n.js",
  "./js/data.js",
  "./js/events.js",
  "./js/tour.js",
  "./js/mp.js",
  "./js/audio.js",
  "./js/save.js",
  "./js/cloud.js",
  "./js/ads.js",
  "./js/fx.js",
  "./js/bg.js",
  "./js/entities.js",
  "./js/radar.js",
  "./js/game.js",
  "./js/ui.js",
  "./js/main.js",
  "./icons/pwa-192.png",
  "./icons/pwa-512.png",
  "./icons/pwa-maskable-192.png",
  "./icons/pwa-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", function (e) {
  // Se pide cada archivo con cache:'reload' (en vez de c.addAll(FILES), que
  // en algunos navegadores puede servirse del caché HTTP normal) para
  // garantizar que la versión nueva del service worker siempre guarda bytes
  // recién bajados del servidor, nunca una copia vieja que ya tuviera el
  // navegador por ahí.
  e.waitUntil(
    caches
      .open(CACHE)
      .then(function (c) {
        return Promise.all(
          FILES.map(function (url) {
            return fetch(url, { cache: "reload" })
              .then(function (res) {
                if (res && res.ok) return c.put(url, res);
              })
              .catch(function () {});
          }),
        );
      })
      .then(function () {
        return self.skipWaiting();
      }),
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (ks) {
        return Promise.all(
          ks
            .filter(function (k) {
              return k !== CACHE;
            })
            .map(function (k) {
              return caches.delete(k);
            }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  var url;

  /* Firebase, gstatic y cualquier API externa van SIEMPRE a la red.
     Si se cachean, el ranking puede quedarse congelado o fallar. */
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  /* Navegación: red primero y, si no hay conexión, la portada cacheada. */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) {
              c.put(req, copy);
            });
          }
          return res;
        })
        .catch(function () {
          return caches.match("./index.html");
        }),
    );
    return;
  }

  /* Estáticos del juego: caché primero. */
  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) {
            c.put(req, copy);
          });
        }
        return res;
      });
    }),
  );
});
