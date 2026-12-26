// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v227';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=227', './video.js?v=227', './video-textos.js?v=227', './video-motor.js?v=227', './video-gif.js?v=227', './video-aac.js?v=222', './gif.js?v=227', './foto-editor.js?v=227', './foto-ia.js?v=222', './foto-heic.js?v=222', './estilos.css?v=227', './estilos3.css?v=227',
  './i18n.js?v=227', './iconos.js?v=227', './iconos-home.js?v=227', './mio.js?v=227', './agenda.js?v=227', './tickets.js?v=227', './gastos.js?v=227', './guardar.js?v=227', './aparatos.js?v=227', './pdfvisor.js?v=227', './sitios.js?v=227', './grabar.js?v=227', './estudio.js?v=227', './escribir.js?v=227', './celdas.js?v=227', './documentos.js?v=227', './edicion.js?v=227', './portada.js?v=227', './temas.js?v=227', './db.js?v=227', './firebase-config.js?v=227', './email-config.js?v=227', './nube.js?v=227',
  './correo.js?v=227', './audio.js?v=227', './fiesta.js?v=227', './avisos.js?v=227', './bloc.js?v=227', './listas.js?v=227', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=227', './videos.js?v=227', './voz.js?v=227', './calendario.js?v=227', './ajustes.js?v=227',
  './copias.js?v=227', './seguro.js?v=227', './app.js?v=227',
  './zoom.js?v=227', './pipeta.js?v=227', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=223', './calc-sonidos.js?v=1', './calculadora-plus.html?v=223', './manual.bin?v=V20.32', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
  if(/foto-(ia-motor|modelo-\d)\.bin$/.test(new URL(req.url).pathname)) return;   // 48 MB: los guarda foto-ia.js una sola vez, no con cada versión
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
