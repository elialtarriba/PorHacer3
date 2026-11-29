// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v197';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=197', './estilos3.css?v=197',
  './i18n.js?v=197', './iconos.js?v=197', './iconos-home.js?v=197', './mio.js?v=197', './agenda.js?v=197', './tickets.js?v=197', './gastos.js?v=197', './guardar.js?v=197', './aparatos.js?v=197', './pdfvisor.js?v=197', './sitios.js?v=197', './grabar.js?v=197', './estudio.js?v=197', './escribir.js?v=197', './celdas.js?v=197', './documentos.js?v=197', './edicion.js?v=197', './portada.js?v=197', './temas.js?v=197', './db.js?v=197', './firebase-config.js?v=197', './email-config.js?v=197', './nube.js?v=197',
  './correo.js?v=197', './audio.js?v=197', './fiesta.js?v=197', './avisos.js?v=197', './bloc.js?v=197', './listas.js?v=197', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=197', './pdf6.worker.min.js?v=197',
  './fotos.js?v=197', './videos.js?v=197', './voz.js?v=197', './calendario.js?v=197', './ajustes.js?v=197',
  './copias.js?v=197', './seguro.js?v=197', './app.js?v=197',
  './zoom.js?v=197', './pipeta.js?v=197', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=197', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
