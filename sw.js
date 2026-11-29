// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v207';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=207', './estilos3.css?v=207',
  './i18n.js?v=207', './iconos.js?v=207', './iconos-home.js?v=207', './mio.js?v=207', './agenda.js?v=207', './tickets.js?v=207', './gastos.js?v=207', './guardar.js?v=207', './aparatos.js?v=207', './pdfvisor.js?v=207', './sitios.js?v=207', './grabar.js?v=207', './estudio.js?v=207', './escribir.js?v=207', './celdas.js?v=207', './documentos.js?v=207', './edicion.js?v=207', './portada.js?v=207', './temas.js?v=207', './db.js?v=207', './firebase-config.js?v=207', './email-config.js?v=207', './nube.js?v=207',
  './correo.js?v=207', './audio.js?v=207', './fiesta.js?v=207', './avisos.js?v=207', './bloc.js?v=207', './listas.js?v=207', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=207', './pdf6.worker.min.js?v=207',
  './fotos.js?v=207', './videos.js?v=207', './voz.js?v=207', './calendario.js?v=207', './ajustes.js?v=207',
  './copias.js?v=207', './seguro.js?v=207', './app.js?v=207',
  './zoom.js?v=207', './pipeta.js?v=207', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=207', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
