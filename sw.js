// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v219';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=219', './estilos.css?v=219', './estilos3.css?v=219',
  './i18n.js?v=219', './iconos.js?v=219', './iconos-home.js?v=219', './mio.js?v=219', './agenda.js?v=219', './tickets.js?v=219', './gastos.js?v=219', './guardar.js?v=219', './aparatos.js?v=219', './pdfvisor.js?v=219', './sitios.js?v=219', './grabar.js?v=219', './estudio.js?v=219', './escribir.js?v=219', './celdas.js?v=219', './documentos.js?v=219', './edicion.js?v=219', './portada.js?v=219', './temas.js?v=219', './db.js?v=219', './firebase-config.js?v=219', './email-config.js?v=219', './nube.js?v=219',
  './correo.js?v=219', './audio.js?v=219', './fiesta.js?v=219', './avisos.js?v=219', './bloc.js?v=219', './listas.js?v=219', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=219', './videos.js?v=219', './voz.js?v=219', './calendario.js?v=219', './ajustes.js?v=219',
  './copias.js?v=219', './seguro.js?v=219', './app.js?v=219',
  './zoom.js?v=219', './pipeta.js?v=219', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=192', './calculadora-plus.html?v=219', './manual.bin?v=V20.24', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
