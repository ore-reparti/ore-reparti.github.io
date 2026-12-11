// La pagina si prende sempre fresca dal sito (così si vede subito l'ultima versione); la copia salvata
// serve solo se manca la rete o il sito non risponde entro 4 secondi. I dati arrivano sempre dal server.
var CACHE = 'ld-montaggi-3202a361bb';
var FILE = ['./index.html', './manifest.webmanifest', './icona-180.png', './icona-192.png', './icona-512.png', './icona-maskable.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (chiavi) {
    return Promise.all(chiavi.filter(function (k) { return k !== CACHE && k !== 'ld-numerino'; }).map(function (k) { return caches.delete(k); }));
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

// Notifiche push: il server manda { titolo, testo, pagina, tag }; toccandola si porta davanti l'app (o si apre la pagina giusta).
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { testo: e.data ? e.data.text() : '' }; }
  var url = new URL('./' + (d.pagina || ''), self.registration.scope).href;
  // Dove porta il tocco: i messaggi nella sezione Messaggi, le richieste di ferie e permessi nella loro scheda.
  var apri = /^(messaggio|messaggio-titolare|nota-titolare)$/.test(d.tag || '') ? 'messaggi' : /^Richiesta di/.test(d.titolo || '') ? 'ferie' : '';
  var opzioni = { body: d.testo || '', icon: 'icona-192.png', badge: 'icona-192.png', data: { url: url, apri: apri } };
  if (d.tag) { opzioni.tag = d.tag; opzioni.renotify = true; }
  // Le pagine dell'app già aperte lo sanno subito (es. la lista delle richieste si aggiorna da sola).
  var avvisaPagine = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (pagine) {
    pagine.forEach(function (p) { p.postMessage({ ldPush: d }); });
  }).catch(function () {});
  // Il numerino sull'icona dell'app: uno in più a ogni notifica (aprendo l'app si rimette giusto).
  var numerino = self.navigator && 'setAppBadge' in self.navigator ? caches.open('ld-numerino').then(function (c) {
    return c.match('n').then(function (r) { return r ? r.text() : '0'; }).then(function (t) {
      var n = (parseInt(t, 10) || 0) + 1;
      return Promise.all([c.put('n', new Response(String(n))), self.navigator.setAppBadge(n)]);
    });
  }).catch(function () {}) : Promise.resolve();
  e.waitUntil(Promise.all([self.registration.showNotification(d.titolo || 'LD Montaggi', opzioni), avvisaPagine, numerino]));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  var apri = (e.notification.data && e.notification.data.apri) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (finestre) {
    var uguale = finestre.filter(function (f) { return f.url.split('#')[0] === url; })[0];
    // Una finestra dell'app già aperta si porta davanti (niente lavoro perso) e va alla sezione giusta;
    // altrimenti si apre la pagina, che dopo l'accesso va da sola alla sezione.
    var aperta = uguale || finestre.filter(function (f) { return f.url.indexOf(self.registration.scope) === 0; })[0];
    if (aperta && 'focus' in aperta) {
      if (apri) aperta.postMessage({ ldApri: apri });
      return aperta.focus();
    }
    return self.clients.openWindow(url + (apri ? '#apri=' + apri : ''));
  }));
});
