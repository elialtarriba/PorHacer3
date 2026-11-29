// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v201';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=201', './estilos3.css?v=201',
  './i18n.js?v=201', './iconos.js?v=201', './iconos-home.js?v=201', './mio.js?v=201', './agenda.js?v=201', './tickets.js?v=201', './gastos.js?v=201', './guardar.js?v=201', './aparatos.js?v=201', './pdfvisor.js?v=201', './sitios.js?v=201', './grabar.js?v=201', './estudio.js?v=201', './escribir.js?v=201', './celdas.js?v=201', './documentos.js?v=201', './edicion.js?v=201', './portada.js?v=201', './temas.js?v=201', './db.js?v=201', './firebase-config.js?v=201', './email-config.js?v=201', './nube.js?v=201',
  './correo.js?v=201', './audio.js?v=201', './fiesta.js?v=201', './avisos.js?v=201', './bloc.js?v=201', './listas.js?v=201', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=201', './pdf6.worker.min.js?v=201',
  './fotos.js?v=201', './videos.js?v=201', './voz.js?v=201', './calendario.js?v=201', './ajustes.js?v=201',
  './copias.js?v=201', './seguro.js?v=201', './app.js?v=201',
  './zoom.js?v=201', './pipeta.js?v=201', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=201', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];
// V19: la librería de Firebase va dentro de la app (carpeta firebase/), así funciona sin internet desde el primer día

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ARCHIVOS.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => k !== CACHE && k.startsWith('porhacer3-') ? caches.delete(k) : null))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  if(new URL(req.url).origin !== location.origin) return;
  if(/\.pdf$/i.test(new URL(req.url).pathname)) return;      // el manual (PDF): directo de internet, sin guardarlo
  // Archivos de la app: primero internet (versión nueva); si no hay o tarda, lo guardado
  e.respondWith(new Promise(ok => {
    let hecho = false;
    const deCache = async () => { const h = await caches.match(req, { ignoreSearch:req.mode === 'navigate' }); if(h) return h; if(req.mode === 'navigate') return (await caches.match('./index.html')) || Response.error(); return null; };
    const t = setTimeout(async () => { if(!hecho){ const h=await deCache(); if(h && !hecho){ hecho=true;ok(h); } } }, 3500);
    fetch(req).then(r => {
      if(r && r.ok && r.type === 'basic'){ const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      if(!hecho){ hecho = true; clearTimeout(t); ok(r); }
    }).catch(() => { if(!hecho){ hecho = true; clearTimeout(t); deCache().then(h=>ok(h||Response.error())); } });
  }));
});
