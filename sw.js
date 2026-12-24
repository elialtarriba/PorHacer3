// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v224';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=224', './video.js?v=224', './video-motor.js?v=222', './video-aac.js?v=222', './gif.js?v=224', './foto-editor.js?v=224', './foto-ia.js?v=222', './foto-heic.js?v=222', './estilos.css?v=224', './estilos3.css?v=224',
  './i18n.js?v=224', './iconos.js?v=224', './iconos-home.js?v=224', './mio.js?v=224', './agenda.js?v=224', './tickets.js?v=224', './gastos.js?v=224', './guardar.js?v=224', './aparatos.js?v=224', './pdfvisor.js?v=224', './sitios.js?v=224', './grabar.js?v=224', './estudio.js?v=224', './escribir.js?v=224', './celdas.js?v=224', './documentos.js?v=224', './edicion.js?v=224', './portada.js?v=224', './temas.js?v=224', './db.js?v=224', './firebase-config.js?v=224', './email-config.js?v=224', './nube.js?v=224',
  './correo.js?v=224', './audio.js?v=224', './fiesta.js?v=224', './avisos.js?v=224', './bloc.js?v=224', './listas.js?v=224', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=224', './videos.js?v=224', './voz.js?v=224', './calendario.js?v=224', './ajustes.js?v=224',
  './copias.js?v=224', './seguro.js?v=224', './app.js?v=224',
  './zoom.js?v=224', './pipeta.js?v=224', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=223', './calc-sonidos.js?v=1', './calculadora-plus.html?v=223', './manual.bin?v=V20.29', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
