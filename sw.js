// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v228';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=228', './video.js?v=228', './video-textos.js?v=228', './video-motor.js?v=228', './video-gif.js?v=228', './video-aac.js?v=222', './gif.js?v=228', './foto-editor.js?v=228', './foto-ia.js?v=222', './foto-heic.js?v=222', './estilos.css?v=228', './estilos3.css?v=228',
  './i18n.js?v=228', './iconos.js?v=228', './iconos-home.js?v=228', './mio.js?v=228', './agenda.js?v=228', './tickets.js?v=228', './gastos.js?v=228', './guardar.js?v=228', './aparatos.js?v=228', './pdfvisor.js?v=228', './sitios.js?v=228', './grabar.js?v=228', './estudio.js?v=228', './escribir.js?v=228', './celdas.js?v=228', './documentos.js?v=228', './edicion.js?v=228', './portada.js?v=228', './temas.js?v=228', './db.js?v=228', './firebase-config.js?v=228', './email-config.js?v=228', './nube.js?v=228',
  './correo.js?v=228', './audio.js?v=228', './fiesta.js?v=228', './avisos.js?v=228', './bloc.js?v=228', './listas.js?v=228', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=228', './videos.js?v=228', './voz.js?v=228', './calendario.js?v=228', './ajustes.js?v=228',
  './copias.js?v=228', './seguro.js?v=228', './app.js?v=228',
  './zoom.js?v=228', './pipeta.js?v=228', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=223', './calc-sonidos.js?v=1', './calculadora-plus.html?v=223', './manual.bin?v=V20.33', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
