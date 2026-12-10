// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v218';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=217', './estilos.css?v=209', './estilos3.css?v=209',
  './i18n.js?v=209', './iconos.js?v=209', './iconos-home.js?v=209', './mio.js?v=209', './agenda.js?v=209', './tickets.js?v=209', './gastos.js?v=209', './guardar.js?v=209', './aparatos.js?v=209', './pdfvisor.js?v=209', './sitios.js?v=209', './grabar.js?v=209', './estudio.js?v=209', './escribir.js?v=209', './celdas.js?v=209', './documentos.js?v=209', './edicion.js?v=209', './portada.js?v=209', './temas.js?v=209', './db.js?v=209', './firebase-config.js?v=209', './email-config.js?v=209', './nube.js?v=209',
  './correo.js?v=209', './audio.js?v=209', './fiesta.js?v=209', './avisos.js?v=209', './bloc.js?v=209', './listas.js?v=209', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=209', './pdf6.worker.min.js?v=209',
  './fotos.js?v=209', './videos.js?v=209', './voz.js?v=209', './calendario.js?v=209', './ajustes.js?v=209',
  './copias.js?v=209', './seguro.js?v=209', './app.js?v=209',
  './zoom.js?v=209', './pipeta.js?v=209', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=209', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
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
