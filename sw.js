// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v229';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=229', './video.js?v=229', './arranque.js?v=229', './notitas.js?v=229', './video-textos.js?v=229', './video-motor.js?v=229', './video-gif.js?v=229', './video-aac.js?v=222', './gif.js?v=229', './foto-editor.js?v=229', './foto-ia.js?v=222', './foto-heic.js?v=222', './estilos.css?v=229', './estilos3.css?v=229',
  './i18n.js?v=229', './iconos.js?v=229', './iconos-home.js?v=229', './mio.js?v=229', './agenda.js?v=229', './tickets.js?v=229', './gastos.js?v=229', './guardar.js?v=229', './aparatos.js?v=229', './pdfvisor.js?v=229', './sitios.js?v=229', './grabar.js?v=229', './estudio.js?v=229', './escribir.js?v=229', './celdas.js?v=229', './documentos.js?v=229', './edicion.js?v=229', './portada.js?v=229', './temas.js?v=229', './db.js?v=229', './firebase-config.js?v=229', './email-config.js?v=229', './nube.js?v=229',
  './correo.js?v=229', './audio.js?v=229', './fiesta.js?v=229', './avisos.js?v=229', './bloc.js?v=229', './listas.js?v=229', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=229', './videos.js?v=229', './voz.js?v=229', './calendario.js?v=229', './ajustes.js?v=229',
  './copias.js?v=229', './seguro.js?v=229', './app.js?v=229',
  './zoom.js?v=229', './pipeta.js?v=229', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=223', './calc-sonidos.js?v=1', './calculadora-plus.html?v=223', './manual.bin?v=V20.34', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
