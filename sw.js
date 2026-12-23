// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v220';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=220', './video.js?v=220', './video-motor.js?v=220', './gif.js?v=220', './estilos.css?v=220', './estilos3.css?v=220',
  './i18n.js?v=220', './iconos.js?v=220', './iconos-home.js?v=220', './mio.js?v=220', './agenda.js?v=220', './tickets.js?v=220', './gastos.js?v=220', './guardar.js?v=220', './aparatos.js?v=220', './pdfvisor.js?v=220', './sitios.js?v=220', './grabar.js?v=220', './estudio.js?v=220', './escribir.js?v=220', './celdas.js?v=220', './documentos.js?v=220', './edicion.js?v=220', './portada.js?v=220', './temas.js?v=220', './db.js?v=220', './firebase-config.js?v=220', './email-config.js?v=220', './nube.js?v=220',
  './correo.js?v=220', './audio.js?v=220', './fiesta.js?v=220', './avisos.js?v=220', './bloc.js?v=220', './listas.js?v=220', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=220', './videos.js?v=220', './voz.js?v=220', './calendario.js?v=220', './ajustes.js?v=220',
  './copias.js?v=220', './seguro.js?v=220', './app.js?v=220',
  './zoom.js?v=220', './pipeta.js?v=220', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=192', './calculadora-plus.html?v=220', './manual.bin?v=V20.25', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
  if(/\.pdf$/i.test(new URL(req.url).pathname)) return;      // los PDF, directos de internet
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
