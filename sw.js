// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v199';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=199', './estilos3.css?v=199',
  './i18n.js?v=199', './iconos.js?v=199', './iconos-home.js?v=199', './mio.js?v=199', './agenda.js?v=199', './tickets.js?v=199', './gastos.js?v=199', './guardar.js?v=199', './aparatos.js?v=199', './pdfvisor.js?v=199', './sitios.js?v=199', './grabar.js?v=199', './estudio.js?v=199', './escribir.js?v=199', './celdas.js?v=199', './documentos.js?v=199', './edicion.js?v=199', './portada.js?v=199', './temas.js?v=199', './db.js?v=199', './firebase-config.js?v=199', './email-config.js?v=199', './nube.js?v=199',
  './correo.js?v=199', './audio.js?v=199', './fiesta.js?v=199', './avisos.js?v=199', './bloc.js?v=199', './listas.js?v=199', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=199', './pdf6.worker.min.js?v=199',
  './fotos.js?v=199', './videos.js?v=199', './voz.js?v=199', './calendario.js?v=199', './ajustes.js?v=199',
  './copias.js?v=199', './seguro.js?v=199', './app.js?v=199',
  './zoom.js?v=199', './pipeta.js?v=199', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=199', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
