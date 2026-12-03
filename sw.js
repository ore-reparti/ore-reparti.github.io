// La pagina si prende sempre fresca dal sito (così si vede subito l'ultima versione); la copia salvata
// serve solo se manca la rete o il sito non risponde entro 4 secondi. I dati arrivano sempre dal server.
var CACHE = 'ld-montaggi-cb425425a3';
var FILE = ['./index.html', './manifest.webmanifest', './icona-180.png', './icona-192.png', './icona-512.png', './icona-maskable.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (chiavi) {
    return Promise.all(chiavi.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (/\.versione\.txt$/.test(new URL(req.url).pathname)) return;
  var pagina = req.mode === 'navigate';
  if (pagina && !/\/(index\.html)?$/.test(new URL(req.url).pathname)) return;
  var chiave = pagina ? './index.html' : req;
  if (pagina) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      var rete = fetch(req, { cache: 'no-cache' }).then(function (r) {
        if (r.ok) c.put(chiave, r.clone());
        return r;
      });
      var attesa = new Promise(function (ok) { setTimeout(ok, 4000); }).then(function () { return c.match(chiave); });
      return Promise.race([rete, attesa.then(function (s) { return s || rete; })]).catch(function () {
        return c.match(chiave).then(function (s) { return s || rete; });
      });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(chiave, { ignoreSearch: pagina }).then(function (salvata) {
      var rete = fetch(req).then(function (r) {
        if (r.ok) c.put(chiave, r.clone());
        return r;
      });
      if (salvata) {
        e.waitUntil(rete.catch(function () {}));
        return salvata;
      }
      return rete;
    });
  }));
});
