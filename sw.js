// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v198';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './estilos.css?v=198', './estilos3.css?v=198',
  './i18n.js?v=198', './iconos.js?v=198', './iconos-home.js?v=198', './mio.js?v=198', './agenda.js?v=198', './tickets.js?v=198', './gastos.js?v=198', './guardar.js?v=198', './aparatos.js?v=198', './pdfvisor.js?v=198', './sitios.js?v=198', './grabar.js?v=198', './estudio.js?v=198', './escribir.js?v=198', './celdas.js?v=198', './documentos.js?v=198', './edicion.js?v=198', './portada.js?v=198', './temas.js?v=198', './db.js?v=198', './firebase-config.js?v=198', './email-config.js?v=198', './nube.js?v=198',
  './correo.js?v=198', './audio.js?v=198', './fiesta.js?v=198', './avisos.js?v=198', './bloc.js?v=198', './listas.js?v=198', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=198', './pdf6.worker.min.js?v=198',
  './fotos.js?v=198', './videos.js?v=198', './voz.js?v=198', './calendario.js?v=198', './ajustes.js?v=198',
  './copias.js?v=198', './seguro.js?v=198', './app.js?v=198',
  './zoom.js?v=198', './pipeta.js?v=198', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=198', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
