// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v203';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=203', './estilos3.css?v=203',
  './i18n.js?v=203', './iconos.js?v=203', './iconos-home.js?v=203', './mio.js?v=203', './agenda.js?v=203', './tickets.js?v=203', './gastos.js?v=203', './guardar.js?v=203', './aparatos.js?v=203', './pdfvisor.js?v=203', './sitios.js?v=203', './grabar.js?v=203', './estudio.js?v=203', './escribir.js?v=203', './celdas.js?v=203', './documentos.js?v=203', './edicion.js?v=203', './portada.js?v=203', './temas.js?v=203', './db.js?v=203', './firebase-config.js?v=203', './email-config.js?v=203', './nube.js?v=203',
  './correo.js?v=203', './audio.js?v=203', './fiesta.js?v=203', './avisos.js?v=203', './bloc.js?v=203', './listas.js?v=203', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=203', './pdf6.worker.min.js?v=203',
  './fotos.js?v=203', './videos.js?v=203', './voz.js?v=203', './calendario.js?v=203', './ajustes.js?v=203',
  './copias.js?v=203', './seguro.js?v=203', './app.js?v=203',
  './zoom.js?v=203', './pipeta.js?v=203', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=203', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
