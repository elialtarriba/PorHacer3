// PorHacer3 · service worker: la app funciona sin conexión
const CACHE = 'porhacer3-v267';
const ARCHIVOS = [
  './', './index.html', './manifest.json', './traductor.js?v=231', './sinred.js?v=243', './portadas.bin?v=1', './proyectos.js?v=263', './subtitulos.js?v=261', './escucha.js?v=1', './sonidos.bin?v=1', './sonidos.js?v=264', './video.js?v=265', './arranque.js?v=232', './notitas.js?v=231', './video-textos.js?v=261', './video-cine.js?v=265', './video-mezcla.js?v=265', './video-zona.js?v=233', './video-motor.js?v=231', './video-gif.js?v=231', './video-aac.js?v=222', './gif.js?v=262', './foto-figuras.js?v=267', './foto-editor.js?v=267', './foto-imprimir.js?v=259', './foto-lienzo.js?v=239', './foto-ia.js?v=222', './foto-heic.js?v=222', './estilos.css?v=231', './estilos3.css?v=231',
  './i18n.js?v=231', './iconos.js?v=231', './iconos-home.js?v=231', './mio.js?v=263', './agenda.js?v=231', './tickets.js?v=231', './gastos.js?v=231', './guardar.js?v=231', './aparatos.js?v=231', './pdfvisor.js?v=231', './sitios.js?v=231', './grabar.js?v=236', './estudio.js?v=236', './escribir.js?v=263', './celdas.js?v=263', './documentos.js?v=231', './edicion.js?v=231', './portada.js?v=231', './temas.js?v=231', './db.js?v=231', './firebase-config.js?v=231', './email-config.js?v=231', './nube.js?v=231',
  './correo.js?v=231', './audio.js?v=231', './fiesta.js?v=231', './avisos.js?v=231', './bloc.js?v=254', './listas.js?v=254', './listas.png', './lame.min.js', './html2canvas.min.js', './jspdf.min.js', './pdf6.min.js?v=192', './pdf6.worker.min.js?v=192',
  './fotos.js?v=231', './videos.js?v=231', './voz.js?v=231', './calendario.js?v=231', './ajustes.js?v=231',
  './copias.js?v=231', './seguro.js?v=231', './app.js?v=267', './actualizar.js?v=250',
  './zoom.js?v=231', './pipeta.js?v=231', './purify.min.js', './firebase-app-compat.js', './firebase-auth-compat.js', './firebase-firestore-compat.js', './logo.png', './calculadora.html?v=223', './calc-sonidos.js?v=1', './calculadora-plus.html?v=223', './manual.bin?v=V28', './logo_elibi.jpg', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];
// V19: la librería de Firebase va dentro de la app (carpeta firebase/), así funciona sin internet desde el primer día

self.addEventListener('install', e => {
  // lo que no ha cambiado (mismo nombre y mismo ?v=) se coge de la versión anterior; lo demás se baja, con dos intentos
  const pon = async (c, u) => { if(/\?v=/.test(u)){ const h = await caches.match(u); if(h){ await c.put(u, h); return; } } for(let i = 0; i < 2; i++){ try{ await c.add(u); return; }catch(x){ await new Promise(r => setTimeout(r, 1500)); } } const h = await caches.match(u); if(h) await c.put(u, h); };
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ARCHIVOS.map(u => pon(c, u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => k !== CACHE && k.startsWith('porhacer3-') ? caches.delete(k) : null))).then(() => self.clients.claim()));
});
// Bajar un archivo hecho en la app como si viniera de internet (proyectos.js, baja()): para cuando el navegador no hace caso de la descarga normal
const BAJA = new Map();
self.addEventListener('message', e => { const b = e.data && e.data.baja; if(!b || !b.blob) return; BAJA.set(b.id, b); setTimeout(() => BAJA.delete(b.id), 600000); if(e.ports[0]) e.ports[0].postMessage('ya'); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  { const m = new URL(req.url).pathname.match(/\/_baja\/(\w+)\//), b = m && BAJA.get(m[1]); if(m){ e.respondWith(b ? new Response(b.blob, { headers:{ 'Content-Type':'application/octet-stream', 'Content-Length':String(b.blob.size), 'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(b.nom).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)) } }) : new Response('', { status:404 })); return; } }
  if(new URL(req.url).origin !== location.origin) return;
  if(/\.pdf$/i.test(new URL(req.url).pathname)) return;      // los PDF, directos de internet
  if(/(foto-(ia-motor|modelo-\d)|escucha-modelo-\d)\.bin$/.test(new URL(req.url).pathname)) return;   // muy grandes: los guardan foto-ia.js y escucha.js una sola vez, no con cada versión
  if(/\/sw\.js$/.test(new URL(req.url).pathname)) return;   // actualizar.js mira aquí si hay versión nueva: siempre de internet, nunca de lo guardado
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
