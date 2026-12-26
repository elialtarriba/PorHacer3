/* PorHacer3 · foto-editor.js (V20.30) — botón «Foto», independiente: abre .heic, .jpg y .png, quita el fondo (foto-ia.js), retoca la piel, pone títulos, recorta, cambia el tamaño y guarda en .png o .jpg.
   La foto no sale del aparato. Aquí no se toca nada de la app: si se quita este archivo y su baldosa, todo lo demás sigue igual. */
const Foto = (() => {
  const O0 = { pin:26, pinP:22, fuerza:70, borde:35, ext:'png', cal:.92, jpg:'#ffffff' }, O = { ...O0 };
  try{ Object.assign(O, JSON.parse(localStorage.getItem('ph3-foto') || '{}')); }catch(e){}
  const TOPE = 12.6e6, LADO = 4096, MAS = 2048;   // puntos y lado como mucho (el iPhone no deja lienzos más grandes) · lado del recorte
  let F = null;      // la foto: { w, h, foto:lienzo, ant:como estaba (en pequeño), mas:recorte tal cual, masV:recorte con el borde elegido, limp:bordes sin el color del fondo viejo, fondo, color, bdes, otra, tit:[], sal:[ancho, alto] }
  let V = null, pes = 'q', her = 'mover', herP = 'mover', sel = null, rec = null, des = [], ocupado = null, pop = null, tecla = null, verAntes = false, uid = 1, ladoIA = 1024;
  const vis = { s:1, x:0, y:0, min:1 };   // cómo se ve: puntos de pantalla por punto de foto y dónde cae la esquina
  const q = s => V.querySelector(s), guardaO = () => { try{ localStorage.setItem('ph3-foto', JSON.stringify(O)); }catch(e){} }, lim = (x, a, b) => Math.max(a, Math.min(b, x)), espera = ms => new Promise(r => setTimeout(r, ms));
  const e_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const mb = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB', nota = (t, ms) => toast(t, null, null, ms || 2800);
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const ctx = (c, lee) => { const x = c.getContext('2d', lee ? { willReadFrequently:true } : undefined); x.imageSmoothingQuality = 'high'; return x; };
  // reduce por mitades: así no salen dientes al hacerla mucho más pequeña
  function reduce(c, w, h){ w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); let a = c; while(a.width > w * 2 && a.height > h * 2){ const b = lienzo(a.width / 2, a.height / 2); ctx(b).drawImage(a, 0, 0, b.width, b.height); a = b; } const r = lienzo(w, h); ctx(r).drawImage(a, 0, 0, w, h); return r; }

  /* ---------- Deshacer ---------- */
  const peso = c => c ? c.width * c.height * 4 : 0;
  let cambios = 0;   // para saber si hay algo sin guardar
  function apunta(vuelve, b, clase){ cambios++; if(clase && des.length && des[des.length - 1].clase === clase) return; des.push({ vuelve, b:b || 0, clase }); const tope = movil() ? 110e6 : 320e6; let s = des.reduce((a, d) => a + d.b, 0); while(des.length > 1 && (s > tope || des.length > 60)) s -= des.shift().b; botones(); }
  const apuntaTodo = () => { const a = F, t = JSON.stringify(F.tit); apunta(() => { F = a; F.tit = JSON.parse(t); encaja(); }, peso(a.foto) + peso(a.mas) * 2); };
  const apuntaTit = clase => { const t = JSON.stringify(F.tit), s = sel; apunta(() => { F.tit = JSON.parse(t); sel = F.tit.some(z => z.id === s) ? s : null; }, 0, clase); };
  function deshacer(){ if(ocupado || !des.length || !F) return; rec = null; cambios++; des.pop().vuelve(); panel(); botones(); pronto(); }

  /* ---------- Abrir: jpg, png, heic… ---------- */
  const esHeic = b => { const t = String.fromCharCode(...b.subarray(4, 12)); return /^ftyp(hei|hev|mif1|msf1|avif)/.test(t); };
  const heic = f => new Promise(async (ok, mal) => { const b = await f.arrayBuffer(), w = new Worker('foto-heic.js?v=222'), u = new Uint8Array(b), cab = u.subarray(0, 60000);
    // las fotos del iPhone llevan los colores «Display P3»: se apunta para que no salgan apagados
    let p3 = false; const N = 'Display P3', z = i => { for(let j = 0; j < N.length; j++) if(cab[i + j * 2] !== N.charCodeAt(j)) return false; return true; }; for(let i = 0; i < cab.length - 22 && !p3; i++) if(cab[i] === 68 && z(i)) p3 = true;
    w.onerror = e => { w.terminate(); mal(new Error(e.message || 'heic')); }; w.onmessage = e => { w.terminate(); const d = e.data; if(d.error) return mal(new Error(d.error)); try{ const c = lienzo(d.w, d.h); let x = null, im = null; if(p3) try{ x = c.getContext('2d', { colorSpace:'display-p3' }); im = new ImageData(d.px, d.w, d.h, { colorSpace:'display-p3' }); }catch(_){ x = null; } if(!x){ x = c.getContext('2d'); im = new ImageData(d.px, d.w, d.h); } x.putImageData(im, 0, 0); ok(c); }catch(err){ mal(err); } }; w.postMessage(b, [b]); });
  async function leer(f){
    const u = URL.createObjectURL(f); try{ const i = new Image(); i.src = u; await i.decode(); if(i.naturalWidth) return { c:i, w:i.naturalWidth, h:i.naturalHeight, fin:() => URL.revokeObjectURL(u) }; }catch(e){} URL.revokeObjectURL(u);
    if(!esHeic(new Uint8Array(await f.slice(0, 16).arrayBuffer()))) throw new Error('no es una foto'); const c = await heic(f); return { c, w:c.width, h:c.height, fin(){} };
  }
  const aLienzo = (r, area, lado) => { const e = Math.min(1, lado / Math.max(r.w, r.h), Math.sqrt(area / (r.w * r.h))), c = lienzo(r.w * e, r.h * e); ctx(c).drawImage(r.c, 0, 0, c.width, c.height); r.fin(); return c; };
  async function poner(f){
    if(!f || !V || ocupado) return; const h = tapa('⏳ Abriendo la foto…'); ocupado = {}; await espera(30);
    try{ const c = aLienzo(await leer(f), TOPE, LADO), e = Math.min(1, 1400 / Math.max(c.width, c.height)); des = []; sel = null; rec = null; her = herP = 'mover'; F = { w:c.width, h:c.height, foto:c, ant:reduce(c, c.width * e, c.height * e), mas:null, masV:null, limp:null, fondo:'nada', color:'#ffffff', bdes:null, otra:null, tit:[], sal:null, nombre:(f.name || '').replace(/\.[^.]+$/, '') }; F.guardada = huella(); }
    catch(e){ console.warn('Foto:', e); nota('No se ha podido abrir esa foto. Tiene que ser .heic, .jpg o .png', 4000); }
    ocupado = null; h.remove(); if(V){ if(F && pes === 't') letras(); pintar(); }
  }

  /* ---------- Desenfoque rápido y retoque de la piel ---------- */
  // desenfoque rápido (tres pasadas de media): plano Float32 w×h
  const _caja = (a, b, w, h, r) => { const k = 1 / (2 * r + 1); // horizontal a→b traspuesto
    for(let y = 0; y < h; y++){ const f = y * w; let s = a[f] * (r + 1); for(let x = 0; x < r; x++) s += a[f + Math.min(w - 1, x)];
      for(let x = 0; x < w; x++){ s += a[f + Math.min(w - 1, x + r)] - a[f + Math.max(0, x - r - 1)]; b[x * h + y] = s * k; } } };
  const borra = (a, w, h, s) => { if(s < .3) return a.slice(); let p = a, q = new Float32Array(w * h), t = new Float32Array(w * h); const n = 3, wi = Math.sqrt(12 * s * s / n + 1); let wl = Math.floor(wi); if(wl % 2 === 0) wl--; const m = Math.round((12 * s * s - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
    for(let i = 0; i < n; i++){ const r = ((i < m ? wl : wl + 2) - 1) / 2; _caja(p, q, w, h, r); _caja(q, t, h, w, r); if(p === a) p = new Float32Array(w * h); const z = p; p = t; t = z; } return p; };
  /* Arrugas y marcas. No es un desenfoque: busca los surcos (más oscuros que la piel de al lado), los rellena con el tono de su alrededor y les pone encima el grano de piel de un trozo vecino.
     Lo que no es surco se queda como estaba, con sus poros. px = RGBA del trozo; mk = pincel 0..1; r = radio del pincel; f = fuerza 0..1; modo 'arruga' | 'mancha' */
  const retocaPiel = (px, w, h, mk, r, f, modo, lado = 1e9) => {
    const n = w * h, C = [0, 1, 2].map(c => { const a = new Float32Array(n); for(let i = 0; i < n; i++) a[i] = px[i * 4 + c]; return a; }), L = new Float32Array(n);
    for(let i = 0; i < n; i++) L[i] = .3 * C[0][i] + .59 * C[1][i] + .11 * C[2][i];
    const sb = Math.max(2.5, Math.min(r * .42, lado * .012)), sf = Math.max(.7, Math.min(2.2, r * .05));
    // tono de la piel sin contar los surcos
    const Ls = borra(L, w, h, sf); let B = borra(L, w, h, sb), W = new Float32Array(n).fill(1);
    const tau = i => 3 + B[i] * .022;
    for(let v = 0; v < 3; v++){ const wL = new Float32Array(n); for(let i = 0; i < n; i++){ let d = B[i] - Ls[i]; if(modo === 'mancha') d = Math.abs(d); else if(d < 0) d *= -.55; const q = Math.max(0, d) / tau(i); W[i] = 1 / (1 + q * q * q); wL[i] = L[i] * W[i]; }
      const a = borra(wL, w, h, sb), b = borra(W, w, h, sb); for(let i = 0; i < n; i++) B[i] = a[i] / Math.max(1e-3, b[i]); }
    const den = borra(W, w, h, sb), base = C.map(c => { const z = new Float32Array(n); for(let i = 0; i < n; i++) z[i] = c[i] * W[i]; const a = borra(z, w, h, sb); for(let i = 0; i < n; i++) a[i] /= Math.max(1e-3, den[i]); return a; });
    // cuánto de surco tiene cada punto
    let k = new Float32Array(n); for(let i = 0; i < n; i++){ let d = B[i] - Ls[i]; if(modo === 'mancha') d = Math.abs(d); else if(d < 0) d *= -.6; const t = tau(i) * .62, q = (d - t) / (t * 1.9); k[i] = q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q); const z = (B[i] - Ls[i]) / (B[i] + 8); if(modo !== 'mancha' && z > .4) k[i] *= Math.max(0, 1 - (z - .4) / .16); }   // el pelo y las pestañas (muy oscuros) no son arrugas
    { const g = borra(k, w, h, sf * 1.6); for(let i = 0; i < n; i++) k[i] = Math.min(1, Math.max(k[i], g[i] * 1.35)); k = borra(k, w, h, sf * .7); }
    // grano de la piel (todo lo que no es el tono) y trozos vecinos de donde copiarlo: los que tengan menos surcos
    const fino = C.map((c, q) => { const a = new Float32Array(n); for(let i = 0; i < n; i++) a[i] = c[i] - base[q][i]; return a; });
    const P = []; for(let y = 0; y < h; y += Math.max(2, r >> 3)) for(let x = 0; x < w; x += Math.max(2, r >> 3)){ const i = y * w + x; if(mk[i] * k[i] > .15) P.push(x, y); }
    const cand = []; for(const R of [.5, .8, 1.2, 1.7]) for(let a = 0; a < 16; a++){ const dx = Math.round(Math.cos(a * Math.PI / 8) * R * r), dy = Math.round(Math.sin(a * Math.PI / 8) * R * r); let s = 0, c = 0; for(let j = 0; j < P.length; j += 2){ const x = P[j] + dx, y = P[j + 1] + dy; c++; if(x < 0 || y < 0 || x >= w || y >= h){ s += 2; continue; } const i = y * w + x; s += k[i] * 2 + Math.min(2, Math.abs(B[i] - B[P[j + 1] * w + P[j]]) / 40); } cand.push([s / Math.max(1, c) + R * .05, dx, dy]); }
    cand.sort((a, b) => a[0] - b[0]); cand.length = 6;
    if(!cand.length) return px;
    const out = new Uint8ClampedArray(px), tope = v => v > 26 ? 26 : v < -26 ? -26 : v;
    for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = y * w + x, q = mk[i] * k[i] * f; if(q < .004) continue;
      let j = i, kj = 2; for(const c of cand){ const X = x + c[1], Y = y + c[2]; if(X < 0 || Y < 0 || X >= w || Y >= h) continue; const z = Y * w + X; if(k[z] < kj - .12){ kj = k[z]; j = z; if(kj < .12) break; } }
      const g = kj > 1 ? 0 : 1 - kj;
      for(let c = 0; c < 3; c++){ const nuevo = base[c][i] + tope(fino[c][j]) * g; out[i * 4 + c] = C[c][i] + (nuevo - C[c][i]) * q; } }
    return out;
  };

  /* ---------- Quitar el fondo ---------- */
  function preguntaIA(w, h, px, cada){ return new Promise((ok, mal) => { const t = new Worker('foto-ia.js?v=222', { type:'module' }); ocupado.para = () => { t.terminate(); mal(new Error('parado')); };
    t.onerror = e => { t.terminate(); mal(new Error(e.message || 'no se puede')); }; t.onmessage = e => { const d = e.data; if(d.mascara || d.error) t.terminate(); if(d.error) mal(new Error(d.error)); else if(d.mascara) ok(d); else cada(d); };   // al acabar se cierra: así devuelve la memoria
    t.postMessage({ w, h, px, urls:['foto-ia-motor.bin?v=1', ...Array.from({ length:8 }, (_, i) => `foto-modelo-${i + 1}.bin?v=1`)], pesos:[3.8, ...Array(8).fill(5.53)] }); }); }
  async function quitarFondo(){
    if(ocupado || !F) return; const h = tapa('✨ Quitando el fondo…', true); ocupado = {}; let bien = false; const di = t => { const p = h.querySelector('p'); if(p) p.textContent = t; }, ba = v => { const i = h.querySelector('i'); if(i) i.style.width = v * 100 + '%'; };
    try{
      try{ if(localStorage.getItem('ph3-foto-ia')){ ladoIA = 768; localStorage.setItem('ph3-foto-ia768', '1'); } if(localStorage.getItem('ph3-foto-ia768')) ladoIA = 768; localStorage.setItem('ph3-foto-ia', '1'); }catch(e){}   // si la vez anterior el aparato se quedó sin memoria, se hace a menos tamaño
      const n = ladoIA, p = reduce(F.foto, n, n), px = ctx(p, true).getImageData(0, 0, n, n).data; let reloj = null;
      const r = await preguntaIA(n, n, px, d => { if(d.baja != null){ di(d.baja < 1 ? 'La primera vez se baja lo que hace falta (48 MB). Después queda guardado en este aparato.' : 'Preparando…'); ba(d.baja); } else if(d.piensa){ di('Buscando qué es la persona o el objeto y qué es el fondo…'); let v = 0; ba(0); reloj = setInterval(() => { v += (1 - v) * .035; ba(v); }, 250); } }).finally(() => clearInterval(reloj));
      if(!V || !F) return; if(r.fuerza < .25) nota('No veo claro qué quieres dejar. Prueba con el pincel', 4500); else {
        di('Repasando los bordes…'); await espera(20); const a = lienzo(n, n), ax = ctx(a), im = ax.createImageData(n, n); for(let i = 0; i < n * n; i++) im.data[i * 4 + 3] = r.mascara[i]; ax.putImageData(im, 0, 0);
        apuntaTodo(); const e = Math.min(1, MAS / Math.max(F.w, F.h)), W = Math.round(F.w * e), H = Math.round(F.h * e), m = lienzo(W, H); ctx(m, true).drawImage(a, 0, 0, W, H); afina(m); F = { ...F, mas:m, limp:null, masV:null, bdes:null }; borde(); limpia(); bien = true; her = 'mover'; }
    }catch(e){ if(e.message !== 'parado'){ console.warn('Foto:', e); const fa = /falta ([\w.-]+)/.exec(e.message); nota(fa && navigator.onLine !== false ? 'Falta el archivo ' + fa[1] + ' en GitHub. Mientras tanto, puedes borrar el fondo con el pincel' : navigator.onLine === false || /fetch|load|falta/i.test(e.message) ? 'Para quitar el fondo la primera vez hace falta internet. También puedes borrarlo con el pincel' : 'No se ha podido quitar el fondo en este aparato. Puedes borrarlo con el pincel', 5000); } }
    try{ localStorage.removeItem('ph3-foto-ia'); }catch(e){} ocupado = null; h.remove(); if(V){ panel(); botones(); pronto(); if(bien) nota('✅ Fondo quitado. Si falta o sobra algo, repásalo con los pinceles', 3600); }
  }
  // Ajusta el recorte al dibujo de la foto (pelo, dedos…): dentro del borde dudoso mira los colores de verdad
  function afina(m){
    const w = m.width, h = m.height, n = w * h, x = ctx(m, true), im = x.getImageData(0, 0, w, h), d = ctx(reduce(F.foto, w, h), true).getImageData(0, 0, w, h).data, P = new Float32Array(n), I = new Float32Array(n), s = Math.max(1.5, Math.max(w, h) / 420), ep = .0008;
    for(let i = 0; i < n; i++){ P[i] = im.data[i * 4 + 3] / 255; I[i] = (.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]) / 255; }
    const por = (a, b) => { const r = new Float32Array(n); for(let i = 0; i < n; i++) r[i] = a[i] * b[i]; return borra(r, w, h, s); }, mI = borra(I, w, h, s), mP = borra(P, w, h, s), II = por(I, I), IP = por(I, P), A = new Float32Array(n), B = new Float32Array(n);
    for(let i = 0; i < n; i++){ A[i] = (IP[i] - mI[i] * mP[i]) / (II[i] - mI[i] * mI[i] + ep); B[i] = mP[i] - A[i] * mI[i]; } const a = borra(A, w, h, s), b = borra(B, w, h, s);
    // manchas flojas lejos de lo que se queda (un arbusto, una sombra…): fuera
    const D = new Float32Array(n); for(let i = 0; i < n; i++) D[i] = P[i] > .62 ? 1 : 0; const cerca = borra(D, w, h, Math.max(w, h) * .011); for(let i = 0; i < n; i++) if(P[i] < .62){ const c = lim(cerca[i] * 14, 0, 1); P[i] *= c; mP[i] *= c; }
    for(let i = 0; i < n; i++){ const duda = lim(4 * mP[i] * (1 - mP[i]) * 1.6, 0, 1), g = lim((a[i] * I[i] + b[i] - .06) / .88, 0, 1), v = P[i] + (g - P[i]) * duda * .75; im.data[i * 4 + 3] = v < .03 ? 0 : v > .97 ? 255 : v * 255; }
    x.putImageData(im, 0, 0);
  }
  // Del recorte guardado (mas) al que se ve (masV), con el borde nítido o suave. z = solo un trozo [x, y, w, h]
  function borde(z){
    if(!F || !F.mas) return; const m = F.mas, W = m.width, H = m.height, v = O.borde, bl = v > 35 ? Math.pow((v - 35) / 65, 1.6) * Math.max(W, H) * .012 : 0, mar = Math.ceil(bl * 3 + 3);
    if(!F.masV || F.masV.width !== W || F.masV.height !== H){ F.masV = lienzo(W, H); z = null; } const [x0, y0, x1, y1] = z ? [lim(z[0] - mar, 0, W), lim(z[1] - mar, 0, H), lim(z[0] + z[2] + mar, 0, W), lim(z[1] + z[3] + mar, 0, H)].map(Math.round) : [0, 0, W, H], w = x1 - x0, h = y1 - y0; if(w < 1 || h < 1) return;
    const im = ctx(m, true).getImageData(x0, y0, w, h), d = im.data, n = w * h, k = v < 35 ? 1 + Math.pow((35 - v) / 35, 2) * 9 : 1; let P = new Float32Array(n); for(let i = 0; i < n; i++) P[i] = d[i * 4 + 3]; if(v < 35) P = borra(P, w, h, .7 * (35 - v) / 35); else if(bl > .3) P = borra(P, w, h, bl);
   // el suave se come hacia dentro, para que no asome el fondo viejo
    const o = new ImageData(w, h), t = o.data, tt = bl > .3 ? Math.min(1, bl / 4) : 0, cen = 127.5 + 63.75 * tt, kk = bl > .3 ? 1 + tt : k; for(let i = 0; i < n; i++) t[i * 4 + 3] = (P[i] - cen) * kk + 127.5; ctx(F.masV, true).putImageData(o, x0, y0);
  }
  // El color del fondo viejo se queda pegado al borde: aquí se calcula el color que tendría la persona sin él
  function limpia(){
    if(!F || !F.mas) return; const m = F.mas, w = m.width, h = m.height, n = w * h, a = ctx(m, true).getImageData(0, 0, w, h).data, fo = ctx(reduce(F.foto, w, h), true).getImageData(0, 0, w, h), d = fo.data, s = Math.max(2, Math.max(w, h) / 330), D = new Float32Array(n), E = new Float32Array(n);
    for(let i = 0; i < n; i++){ const v = a[i * 4 + 3] / 255; D[i] = v > .96 ? 1 : 0; E[i] = v < .04 ? 1 : 0; } const dD = borra(D, w, h, s), dE = borra(E, w, h, s), out = new ImageData(w, h), t = out.data;
    for(let c = 0; c < 3; c++){ const A = new Float32Array(n), B = new Float32Array(n); for(let i = 0; i < n; i++){ A[i] = d[i * 4 + c] * D[i]; B[i] = d[i * 4 + c] * E[i]; } const fA = borra(A, w, h, s), fB = borra(B, w, h, s);
      for(let i = 0; i < n; i++){ const v = a[i * 4 + 3] / 255; if(dD[i] < .002) continue; if(v <= .005){ t[i * 4 + c] = fA[i] / dD[i]; if(c === 0) t[i * 4 + 3] = 255; continue; } if(v > .96 && dE[i] < .03) continue; const F0 = fA[i] / dD[i], I = d[i * 4 + c]; let r = I; if(v < .985 && dE[i] > .004){ r = (I - (1 - v) * fB[i] / dE[i]) / Math.max(.12, v); r = lim(r, 0, 255); const pe = lim(v * 1.25 - .1, 0, 1); r = F0 + (r - F0) * pe; } t[i * 4 + c] = r; if(c === 0) t[i * 4 + 3] = v < .985 ? 255 : 0; } }
    const l = lienzo(w, h); ctx(l).putImageData(out, 0, 0); F.limp = l;
  }
  const conMas = () => { if(F.mas) return; const e = Math.min(1, MAS / Math.max(F.w, F.h)), m = lienzo(F.w * e, F.h * e), x = ctx(m, true); x.fillRect(0, 0, m.width, m.height); F.mas = m; F.masV = null; borde(); };
  // Fondo desenfocado: se difumina lo de detrás sin que se manche con el color de la persona
  function fondoDes(){
    if(F.bdes) return F.bdes; const e = 480 / Math.max(F.w, F.h), w = Math.max(2, Math.round(F.w * e)), h = Math.max(2, Math.round(F.h * e)), n = w * h, d = ctx(reduce(F.foto, w, h), true).getImageData(0, 0, w, h), a = ctx(reduce(F.mas, w, h), true).getImageData(0, 0, w, h).data, k = new Float32Array(n); for(let i = 0; i < n; i++) k[i] = Math.pow(1 - a[i * 4 + 3] / 255, 3) + 1e-5;
    const s = 9, D = borra(k, w, h, s), D2 = borra(k, w, h, 60); for(let c = 0; c < 3; c++){ const z = new Float32Array(n); for(let i = 0; i < n; i++) z[i] = d.data[i * 4 + c] * k[i]; const A = borra(z, w, h, s), B = borra(z, w, h, 60); for(let i = 0; i < n; i++){ const t = lim(D[i] * 6, 0, 1); d.data[i * 4 + c] = A[i] / D[i] * t + B[i] / D2[i] * (1 - t); } }
    const c = lienzo(w, h); ctx(c).putImageData(d, 0, 0); return F.bdes = c;
  }

  /* ---------- Títulos ---------- */
  const LETRAS = [['Redondeada', '600 1px FotoFredoka'], ['Moderna', '600 1px FotoMontserrat'], ['Elegante', '700 1px FotoPlayfair'], ['Clásica', '600 1px FotoCinzel'], ['Gruesa', '400 1px FotoAnton'], ['Caligrafía', '600 1px FotoDancing'], ['Fina', '400 1px FotoVibes'], ['A mano', '600 1px FotoCaveat'], ['Normal', '800 1px system-ui, Arial, sans-serif'], ['Libro', '700 1px Georgia, serif'], ['Máquina', '700 1px "Courier New", monospace'], ['Cómic', '700 1px "Comic Sans MS", "Chalkboard SE", FotoFredoka, cursive'], ['Cartel', '900 1px Impact, "Arial Black", FotoAnton, sans-serif']];
  let _let = null; const letras = () => _let || (_let = (async () => {   // van dentro de portadas.bin (el archivo de las portadas de Escribir); si no está, quedan las letras del aparato
    const r = await fetch('portadas.bin?v=1'); if(!r.ok) throw new Error('letras'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), ix = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    await Promise.all([['fredoka', 'Fredoka', 600], ['letra-montserrat', 'Montserrat', 600], ['letra-playfair', 'Playfair', 700], ['letra-cinzel', 'Cinzel', 600], ['letra-anton', 'Anton', 400], ['letra-dancing', 'Dancing', 600], ['letra-vibes', 'Vibes', 400], ['letra-caveat', 'Caveat', 600]].map(async ([a, f, w]) => { const p = ix[a + '.woff2']; if(!p) return; const t = new FontFace('Foto' + f, b.slice(4 + n + p[0], 4 + n + p[0] + p[1]), { weight:String(w) }); await t.load(); document.fonts.add(t); })); pronto(); })().catch(e => { console.warn(e); _let = null; }));
  const ESTILOS = [['Sencillo', { color:'#ffffff', color2:'', borde:'', caja:'', luz:'sombra' }], ['Contorno', { color:'#ffffff', color2:'', borde:'#111111', caja:'', luz:'' }], ['Oro', { color:'#fff1b0', color2:'#c8860a', borde:'#5a3700', caja:'', luz:'sombra' }], ['Rosa', { color:'#ffd1e3', color2:'#e0387f', borde:'#ffffff', caja:'', luz:'sombra' }], ['Neón', { color:'#ffffff', color2:'', borde:'', caja:'', luz:'#ff2fa8' }], ['Mar', { color:'#c9f6ff', color2:'#1177c9', borde:'#ffffff', caja:'', luz:'sombra' }], ['Etiqueta', { color:'#ffffff', color2:'', borde:'', caja:'#d8372f', luz:'' }], ['Pastel', { color:'#6a4a3a', color2:'', borde:'', caja:'#fff3cf', luz:'' }]];
  const conLetra = (e, px) => (LETRAS.find(l => l[0] === e.letra) || LETRAS[0])[1].replace('1px', px + 'px');
  const _mx = lienzo(4, 4).getContext('2d');
  function caja(e, W, H){   // reparte el texto en líneas que quepan
    const x = _mx, px = Math.max(4, Math.min(W, H) * e.tam / 250); x.font = conLetra(e, px); const L = []; for(const l of String(e.texto || '').split('\n')){ let a = ''; for(const p of l.split(' ')){ const b = a ? a + ' ' + p : p; if(a && x.measureText(b).width > W * .94){ L.push(a); a = p; } else a = b; } L.push(a); } return { px, L, w:Math.max(px * .5, ...L.map(l => x.measureText(l).width)), h:L.length * px * 1.14 }; }
  let _tl = null;
  function titulo(x, e, W, H, s){   // s = escala con la que ya está puesto x (la sombra no la sigue sola)
    if(!String(e.texto || '').trim()) return; const b = caja(e, W, H), dibuja = (x, op) => { x.save(); x.translate(e.x * W, e.y * H); x.rotate(e.giro * Math.PI / 180); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = conLetra(e, b.px); x.globalAlpha = op;
      if(e.caja){ const p = b.px * .3; x.fillStyle = e.caja; x.beginPath(); const R = [-b.w / 2 - p * 1.4, -b.h / 2 - p * .55, b.w + p * 2.8, b.h + p * 1.1]; x.roundRect ? x.roundRect(...R, b.px * .32) : x.rect(...R); x.fill(); }
      b.L.forEach((l, i) => { const y = (i - (b.L.length - 1) / 2) * b.px * 1.14 + b.px * .04; let r = e.color; if(e.color2){ r = x.createLinearGradient(0, y - b.px * .42, 0, y + b.px * .42); r.addColorStop(.1, e.color); r.addColorStop(.95, e.color2); }
        if(e.luz){ const neon = e.luz !== 'sombra'; x.shadowColor = neon ? e.luz : 'rgba(0,0,0,.6)'; x.shadowBlur = b.px * (neon ? .42 : .16) * s; x.shadowOffsetY = neon ? 0 : b.px * .055 * s; if(neon){ x.fillStyle = e.luz; x.fillText(l, 0, y); x.shadowBlur = b.px * .13 * s; x.fillText(l, 0, y); x.fillText(l, 0, y); } }
        if(e.borde){ x.strokeStyle = e.borde; x.lineWidth = b.px * .15; x.strokeText(l, 0, y); x.shadowColor = 'transparent'; } x.fillStyle = r; x.fillText(l, 0, y); x.shadowColor = 'transparent'; }); x.restore(); };
    const op = e.op / 100; if(op >= 1){ dibuja(x, 1); return; }
    // con transparencia se dibuja entero aparte y se pone de una vez: así no se ve el borde por debajo de la letra
    const c = x.canvas; if(!_tl) _tl = lienzo(4, 4); if(_tl.width !== c.width || _tl.height !== c.height){ _tl.width = c.width; _tl.height = c.height; } const y = _tl.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, c.width, c.height); y.setTransform(x.getTransform()); dibuja(y, 1); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = op; x.drawImage(_tl, 0, 0); x.restore();
  }
  const elTit = () => F && F.tit.find(t => t.id === sel) || null;

  /* ---------- Dibujar ---------- */
  let _cap = null, _cuad = null;
  function escena(x, W, H, s, ox, oy, pantalla){   // W×H = lienzo · s = escala · ox, oy = esquina de la foto
    const w = F.w * s, h = F.h * s, antes = pantalla && verAntes; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.save(); x.beginPath(); x.rect(ox, oy, w, h); x.clip();
    if(antes) x.drawImage(F.ant, ox, oy, w, h);
    else if(!F.mas) x.drawImage(F.foto, ox, oy, w, h);
    else {
      if(F.fondo === 'color'){ x.fillStyle = F.color; x.fillRect(ox, oy, w, h); } else if(F.fondo === 'desenf') x.drawImage(fondoDes(), ox, oy, w, h); else if(F.fondo === 'foto' && F.otra){ const k = Math.max(w / F.otra.width, h / F.otra.height), a = F.otra.width * k, b = F.otra.height * k; x.drawImage(F.otra, ox + (w - a) / 2, oy + (h - b) / 2, a, b); }
      else if(pantalla){ if(!_cuad){ _cuad = lienzo(24, 24); const y = _cuad.getContext('2d'); y.fillStyle = '#f3f3f6'; y.fillRect(0, 0, 24, 24); y.fillStyle = '#d3d3da'; y.fillRect(0, 0, 12, 12); y.fillRect(12, 12, 12, 12); } x.fillStyle = x.createPattern(_cuad, 'repeat'); x.fillRect(ox, oy, w, h); }
      if(!_cap) _cap = lienzo(4, 4); if(_cap.width !== W || _cap.height !== H){ _cap.width = W; _cap.height = H; } const y = ctx(_cap); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, W, H); y.drawImage(F.foto, ox, oy, w, h); if(F.limp) y.drawImage(F.limp, ox, oy, w, h); y.globalCompositeOperation = 'destination-in'; y.drawImage(F.masV, ox, oy, w, h); y.globalCompositeOperation = 'source-over'; x.drawImage(_cap, 0, 0);
      if(pantalla && pes === 'q' && her === 'pon'){ x.globalAlpha = .3; x.drawImage(F.foto, ox, oy, w, h); x.globalAlpha = 1; }   // para ver qué se puede recuperar
    }
    if(!antes){ x.translate(ox, oy); x.scale(s, s); F.tit.forEach(t => titulo(x, t, F.w, F.h, s)); } x.restore();
  }
  const CSS = `#foV{position:fixed;inset:0;z-index:380;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 8px) 0 0;opacity:0;transition:opacity .2s}#foV.fo-si{opacity:1}#foV *{box-sizing:border-box}
#foV .fo-top{display:flex;align-items:center;gap:10px;padding:0 12px 8px;flex:none}#foV h2{flex:1;margin:0;font-size:22px;font-weight:900;color:var(--dark,#333)}#foV button{font-family:inherit}
#foV .fo-c{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 16px;width:100%;max-width:760px;margin:0 auto}
#foV .gb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:6px 10px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:15px;font-weight:800;line-height:1.15;box-shadow:0 3px 0 rgba(0,0,0,.12)}#foV .gb:active{transform:translateY(3px);box-shadow:none;filter:brightness(.92)}#foV .gb:disabled{opacity:.4}#foV .gb.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}
#foV .fo-vacio{max-width:460px;margin:7vh auto 0;text-align:center}#foV .fo-vacio svg{width:104px;height:104px}#foV .fo-vacio p{font-size:16px;line-height:1.45;margin:10px 6px 18px;font-weight:600}#foV .fo-vacio .gb{width:100%;min-height:58px;font-size:18px}
#foV .fo-pant{position:relative;border-radius:16px;overflow:hidden;display:flex;justify-content:center;background:repeating-conic-gradient(#d9d9de 0 25%,#eeeef1 0 50%) 0 0/22px 22px}#foV .fo-pant canvas{display:block;max-width:100%;max-height:29vh;max-height:29dvh;touch-action:none}#foV .fo-n{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.62);color:#fff;font-weight:800;font-size:13.5px;padding:4px 9px;border-radius:9px}#foV .fo-pa{position:absolute;right:8px;bottom:8px;min-height:36px!important;padding:3px 12px!important}
#foV .fo-ed{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:2px 0 6px}#foV .fo-ed .gb{padding:4px;font-size:13px;flex-direction:column;gap:1px;min-height:52px}#foV .fo-ed .gb span{font-size:18px}
#foV .fo-s{background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);border-radius:18px;padding:13px 14px;margin-top:11px}#foV .fo-s h3{margin:0 0 9px;font-size:16px;font-weight:900;color:var(--dark,#333);display:flex;justify-content:space-between;gap:8px}#foV .fo-s h3 em{font-style:normal;color:var(--accent,#e5201c)}#foV .fo-s p{margin:8px 0 0;font-size:13px;font-weight:600;color:var(--ink2,#66666c);line-height:1.35}
#foV .fo-o{display:flex;gap:7px}#foV .fo-o button{flex:1;min-height:44px;padding:5px 4px;border-radius:12px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);font-size:13.5px;font-weight:800;color:var(--ink,#222);line-height:1.15}#foV .fo-o .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}
#foV input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:36px;margin:2px 0 0;background:linear-gradient(var(--dark,#444),var(--dark,#444)) center/100% 7px no-repeat;border-radius:4px;opacity:1}#foV input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)}#foV input[type=range]::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff}#foV .fo-lr{display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--ink2,#66666c)}#foV .fo-col{display:flex;align-items:center;gap:10px;margin-top:9px;font-size:14px;font-weight:700}#foV .fo-col input{width:46px;height:36px;border:0;padding:0;background:none}
#foV .fo-pie{flex:none;display:flex;gap:9px;align-items:center;padding:9px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#foV .fo-pie>*{flex:1}#foV .fo-pie div{font-size:13px;font-weight:700;line-height:1.25;color:var(--ink2,#66666c)}#foV .fo-pie div b{display:block;font-size:16px;color:var(--ink,#222)}
#foV .fo-velo{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:flex-end;justify-content:center}#foV .fo-h{width:100%;max-width:560px;max-height:94%;overflow-y:auto;background:var(--card,#fff);border-radius:24px 24px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:11px}@media(min-width:700px){#foV .fo-velo{align-items:center}#foV .fo-h{border-radius:24px}}
#foV .fo-h h3{margin:0;font-size:20px;font-weight:900;color:var(--dark,#333)}#foV .fo-h p{margin:0;font-size:15px;line-height:1.45;font-weight:600}#foV .fo-h img{max-width:100%;max-height:48vh;object-fit:contain;border-radius:12px;align-self:center}#foV .fo-h input[type=text]{width:100%;padding:12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font-size:17px;background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#foV .fo-dos{display:flex;gap:9px}#foV .fo-dos>*{flex:1}#foV .fo-ba{height:16px;border-radius:9px;background:var(--line,#ddd);overflow:hidden}#foV .fo-ba i{display:block;height:100%;width:0;background:#2e9e57}
#foV .fo-pie .gb{min-width:0;font-size:14.5px}#foV .gb.on{background:#2e9e57;color:#fff;border-color:transparent}
#foV .fo-pes{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:2px}#foV .fo-pes button{min-height:46px;padding:3px 1px;border-radius:13px 13px 0 0;border:1.5px solid var(--line,#d5d5da);border-bottom:3px solid var(--line,#d5d5da);background:var(--bg,#eee);font-weight:800;font-size:12.5px;line-height:1.15;color:var(--ink2,#66666c)}#foV .fo-pes span{display:block;font-size:16px}#foV .fo-pes .on{background:var(--card,#fff);color:var(--dark,#333);border-bottom-color:var(--accent,#e5201c)}
#foQ h3{margin:12px 2px 8px;font-size:16px;font-weight:900;color:var(--dark,#333)}#foQ h4{margin:12px 0 6px;font-size:14px;font-weight:900;color:var(--dark,#333)}#foQ .fo-ed .gb{font-size:12.5px}#foQ .fo-en{border:0;background:none;color:var(--accent,#e5201c);font-weight:800;font-size:13px;text-decoration:underline;padding:4px}
#foV .fo-q3{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:7px}#foV .fo-q3.d{grid-template-columns:1fr 1fr 1fr;margin-top:9px}#foV .fo-q3 .gb{font-size:13.5px;padding:5px}#foV .fo-ay{margin:12px 2px;font-size:14px;line-height:1.45;font-weight:600;color:var(--ink2,#66666c)}#foV .fo-h8{height:8px}#foV .fo-o{flex-wrap:nowrap}
#foV .fo-b{display:flex;align-items:center;gap:10px;margin-top:9px;font-size:14px;font-weight:800}#foV .fo-b span{flex:none;width:74px}#foV .fo-b input{flex:1;min-width:0;margin:0}#foV .fo-b em{font-style:normal;min-width:36px;text-align:right}
#foV .fo-cs{display:flex;flex-wrap:wrap;gap:7px;align-items:center}#foV .fo-cc{position:relative;width:32px;height:32px;border-radius:50%;border:2px solid rgba(0,0,0,.25);padding:0;flex:none}#foV .fo-cs .on{box-shadow:0 0 0 2px var(--card,#fff),0 0 0 5px var(--accent,#e5201c)}#foV .fo-otro{background:conic-gradient(red,#ff0,#0c0,#0cf,#00f,#f0f,red);overflow:visible;cursor:pointer}#foV .fo-otro input{position:absolute;inset:0;width:100%;height:100%;opacity:0;padding:0;border:0}#foV .fo-cx{height:32px;padding:0 12px;border-radius:16px;border:2px solid var(--line,#ccc);background:var(--bg,#eee);font-weight:800;font-size:13px;color:var(--ink,#222)}
#foV .fo-ls{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:7px}#foV .fo-let{min-height:44px;border-radius:12px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);color:var(--ink,#222);padding:2px 4px;overflow:hidden;white-space:nowrap}#foV .fo-let.on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}
#foV textarea{width:100%;padding:10px 12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font:700 17px/1.3 inherit;font-size:17px;font-family:inherit;background:var(--bg,#fff);color:inherit;resize:none;-webkit-user-select:text;user-select:text}

#foV .fo-c.con{display:flex;flex-direction:column;overflow:hidden;padding-bottom:0}#foV .fo-iz{flex:1;min-height:0;display:flex}#foV .fo-pant{flex:1;min-height:0;min-width:0;background:#2a2a30;position:relative;display:block}#foV .fo-pant #foL{position:absolute;inset:0;width:100%;height:100%;max-height:none;max-width:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#foV .fo-de{flex:none;height:min(43vh,372px);height:min(43dvh,372px);display:flex;flex-direction:column;margin-top:7px}#foV #foQ{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:9px 1px 16px}
#foV .fo-zo{position:absolute;right:8px;bottom:8px;display:flex;gap:6px}#foV .fo-zo button,#foV .fo-ant{height:38px;min-width:38px;border-radius:12px;border:0;background:rgba(255,255,255,.92);color:#222;font-weight:900;font-size:17px;box-shadow:0 1px 5px rgba(0,0,0,.35)}#foV .fo-ant{position:absolute;left:8px;bottom:8px;padding:0 11px;font-size:13.5px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#foV .fo-ant.on{background:#ffb300}
#foV .fo-lup{display:none;position:absolute;top:8px;width:114px;height:114px;border-radius:50%;overflow:hidden;border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.5);pointer-events:none}#foV .fo-lup canvas{display:block;width:108px;height:108px;max-height:none}#foV .fo-haz::after{content:'Retocando…';position:absolute;left:50%;top:10px;transform:translateX(-50%);background:rgba(0,0,0,.7);color:#fff;font-weight:800;font-size:13px;padding:5px 12px;border-radius:10px}
#foV .fo-gr{width:100%;font-size:17px;min-height:50px}#foV .fo-he{display:grid;gap:6px;margin-top:9px}#foV .fo-he:first-child{margin-top:0}#foV .fo-he button{min-height:50px;padding:3px 1px;border-radius:13px;border:2px solid var(--line,#d5d5da);background:var(--card,#fff);font-weight:800;font-size:12px;color:var(--ink,#222);line-height:1.2}#foV .fo-he span{display:block;font-size:17px}#foV .fo-he .on{border-color:#ffb300;background:#fff1c9;color:#222;box-shadow:0 0 0 1px #ffb300}
#foV .fo-q2{display:flex;gap:7px;margin-bottom:9px}#foV .fo-q2 .gb{flex:1;font-size:14px}#foV .fo-peq{font-size:13.5px!important;color:var(--ink2,#66666c);font-weight:600}#foQ h4:first-child{margin-top:0}
#foV .fo-me{display:flex;align-items:flex-end;gap:9px;margin-top:11px}#foV .fo-me label{flex:1;font-size:13px;font-weight:800}#foV .fo-me label{min-width:0}#foV .fo-me input{display:block;min-width:0;width:100%;margin-top:3px;padding:9px;font-size:17px;font-weight:800;border-radius:12px;border:1.5px solid var(--line,#bbb);background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#foV .fo-me button{width:46px;height:44px;border-radius:12px;border:2px solid var(--line,#ccc);background:var(--bg,#eee);font-size:18px}#foV .fo-me .on{border-color:var(--accent,#e5201c)}
#foV .fo-gu{display:flex;flex-direction:column;gap:11px}#foV .fo-mu{align-self:center;max-width:100%;min-height:120px;border-radius:12px;background:repeating-conic-gradient(#d3d3da 0 25%,#f3f3f6 0 50%) 0 0/20px 20px;display:flex}#foV .fo-mu img{max-width:100%;max-height:38vh}
#foV .fo-lim .fo-zo,#foV .fo-lim .fo-ant{display:none}
@media(max-height:700px){#foV .fo-top{padding-bottom:4px}#foV .fo-de{height:42vh;height:42dvh}#foV .fo-pes button{min-height:40px}#foV .fo-pes span{display:inline;font-size:14px;margin-right:2px}}
@media(min-width:900px),(orientation:landscape) and (max-height:520px){#foV .fo-c.con{flex-direction:row;gap:14px;max-width:1500px;padding-bottom:10px}#foV .fo-de{width:min(392px,48%);height:auto;margin:0}#foV .fo-pie{justify-content:flex-end}#foV .fo-pie>*{flex:0 0 190px}}
@media(max-width:350px){#foV .fo-s{padding:11px 9px}#foV .fo-o{gap:4px}#foV .fo-o button{font-size:12px}}
@media(orientation:landscape) and (max-height:520px){#foV .fo-top h2{font-size:17px}#foV .fo-pie{padding-top:5px;padding-bottom:calc(env(safe-area-inset-bottom) + 5px)}#foV .fo-pie .gb{min-height:38px}}
`;

  /* ---------- Pantalla ---------- */
  const PES = [['q', '✂️', 'Fondo'], ['p', '🪄', 'Piel'], ['t', '🔤', 'Títulos'], ['m', '📐', 'Tamaño']];
  function pintar(){
    if(!V) return; const C = q('#foC'), Z = q('#foP'), con = !!F; Z.style.display = con ? '' : 'none'; C.classList.toggle('con', con);
    if(!con){ C.innerHTML = `<div class="fo-vacio">${icono('foto')}<p>Elige una foto para quitarle el fondo, retocar la piel, ponerle un título bonito o cambiar su tamaño.</p><button class="gb pri" data-fo="mas">＋ Elegir una foto</button>${pes !== 'q' ? `<p>👉 Al elegirla se abre en <b>${{ p:'Piel', t:'Títulos', m:'Tamaño' }[pes]}</b>.</p>` : ''}<p class="fo-peq">Vale .heic (iPhone), .jpg y .png. La foto no sale de tu aparato y la original no se toca.</p></div>`; return; }
    C.innerHTML = `<div class="fo-iz"><div class="fo-pant" id="foZ"><canvas id="foL"></canvas><div class="fo-lup" id="foLu"><canvas width="220" height="220"></canvas></div><div class="fo-zo"><button data-fo="z-" aria-label="Alejar">－</button><button data-fo="z0" aria-label="Ver entera">⤢</button><button data-fo="z+" aria-label="Acercar">＋</button></div><button class="fo-ant" id="foA">👁 Antes</button></div></div>
      <div class="fo-de"><div class="fo-pes">${PES.map(([k, i, t]) => `<button data-fo="pes" data-v="${k}"><span>${i}</span>${t}</button>`).join('')}</div><div id="foQ"></div></div>`;
    Z.innerHTML = '<button class="gb" data-fo="mas">🖼 Otra foto</button><button class="gb" data-fo="deshacer" id="foD">↶ Deshacer</button><button class="gb pri" data-fo="guardar">💾 Guardar</button>';
    toques(q('#foL')); const a = q('#foA'), ve = v => e => { e.preventDefault(); verAntes = v; a.classList.toggle('on', v); pronto(); }; a.onpointerdown = ve(true); a.onpointerup = a.onpointerleave = a.onpointercancel = ve(false); a.oncontextmenu = e => e.preventDefault();
    new ResizeObserver(() => { if(V && F && q('#foL')) encaja(true); }).observe(q('#foZ')); panel(); botones(); encaja();
  }
  const botones = () => { const d = V && q('#foD'); if(d) d.disabled = !des.length; };
  const tapa = (t, para) => { const d = hoja(`<h3>${t}</h3><p></p><div class="fo-ba"><i></i></div>${para ? '<button class="gb" data-parar>Cancelar</button>' : ''}`); if(!para) d.querySelector('.fo-ba').remove(); else d.querySelector('[data-parar]').onclick = () => ocupado && ocupado.para && ocupado.para(); return d; };
  // coloca la foto entera en la pantalla (si = solo si cambia el hueco: respeta el zoom que haya)
  function encaja(si){ const z = V && q('#foZ'); if(!z || !F) return; const w = z.clientWidth, h = z.clientHeight; if(w < 10 || h < 10) return; const dp = Math.min(2, devicePixelRatio || 1), L = q('#foL'), W = Math.round(w * dp), H = Math.round(h * dp), eraMin = vis.s <= vis.min * 1.01 || vis.f !== F.foto; if(L.width !== W || L.height !== H){ L.width = W; L.height = H; } vis.dp = dp; const m = rec ? 26 : 8; vis.min = Math.min((w - m * 2) / F.w, (h - m * 2) / F.h);
    if(!si || eraMin){ vis.s = vis.min; vis.x = (w - F.w * vis.s) / 2; vis.y = (h - F.h * vis.s) / 2; } vis.f = F.foto; sujeta(); pronto(); }
  function sujeta(){ const z = q('#foZ'), w = z.clientWidth, h = z.clientHeight; vis.s = lim(vis.s, vis.min * .9, Math.max(vis.min * 2, 12)); const a = F.w * vis.s, b = F.h * vis.s; vis.x = a <= w ? (w - a) / 2 : lim(vis.x, w - a - 40, 40); vis.y = b <= h ? (h - b) / 2 : lim(vis.y, h - b - 40, 40); }
  function acerca(f, cx, cy){ const a = vis.s; vis.s = lim(vis.s * f, vis.min * .9, Math.max(vis.min * 2, 12)); const k = vis.s / a; vis.x = cx - (cx - vis.x) * k; vis.y = cy - (cy - vis.y) * k; sujeta(); pronto(); }
  let sucio = 0; const pronto = () => { if(!sucio) sucio = requestAnimationFrame(() => { sucio = 0; pintaL(); }); };
  let dedo = null, trazo = null;   // dedo = dónde está el puntero (para el círculo del pincel) · trazo = lo que se está pintando
  const esPincel = () => !rec && (pes === 'q' ? her === 'quita' || her === 'pon' : pes === 'p' ? herP !== 'mover' : false), radio = () => pes === 'p' ? O.pinP : O.pin;
  function pintaL(){
    const L = V && q('#foL'); if(!L || !F) return; q('#foZ').classList.toggle('fo-lim', !!rec || pes === 't'); const x = L.getContext('2d'), d = vis.dp || 1; escena(x, L.width, L.height, vis.s * d, vis.x * d, vis.y * d, true); x.setTransform(d, 0, 0, d, 0, 0);
    if(verAntes) return; if(trazo && trazo.capa){ x.globalAlpha = .38; x.drawImage(trazo.capa, 0, 0, L.width / d, L.height / d); x.globalAlpha = 1; }
    const t = pes === 't' && elTit(); if(t){ const b = caja(t, F.w, F.h), s = vis.s; x.save(); x.translate(vis.x + t.x * F.w * s, vis.y + t.y * F.h * s); x.rotate(t.giro * Math.PI / 180); const w = b.w * s / 2 + 9, h = b.h * s / 2 + 7; for(const [c, a, g] of [['rgba(0,0,0,.55)', [], 3], ['#fff', [6, 5], 1.6]]){ x.strokeStyle = c; x.setLineDash(a); x.lineWidth = g; x.strokeRect(-w, -h, w * 2, h * 2); } x.setLineDash([]); x.fillStyle = '#ffb300'; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(w, h, 12, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#222'; x.font = '900 14px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('⤡', w, h + .5); x.restore(); }
    if(rec){ const r = pan(rec), W = L.width / d, H = L.height / d; x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.rect(0, 0, W, H); x.rect(r.x, r.y, r.w, r.h); x.fill('evenodd'); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(r.x, r.y, r.w, r.h); x.globalAlpha = .5; x.lineWidth = 1; x.beginPath(); for(const k of [1 / 3, 2 / 3]){ x.moveTo(r.x + r.w * k, r.y); x.lineTo(r.x + r.w * k, r.y + r.h); x.moveTo(r.x, r.y + r.h * k); x.lineTo(r.x + r.w, r.y + r.h * k); } x.stroke(); x.globalAlpha = 1; x.fillStyle = '#ffb300'; for(const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]){ x.beginPath(); x.arc(r.x + r.w * a, r.y + r.h * b, 10, 0, 7); x.fill(); x.lineWidth = 2.5; x.stroke(); } }
    if(esPincel() && dedo){ if(dedo.toca && trazo) lupa(); for(const [c, g] of [['rgba(0,0,0,.7)', 3], ['#fff', 1.5]]){ x.strokeStyle = c; x.lineWidth = g; x.beginPath(); x.arc(dedo.x, dedo.y, radio(), 0, 7); x.stroke(); } }
    const lu = q('#foLu'), ve = esPincel() && dedo && dedo.toca && trazo; if(lu){ lu.style.display = ve ? 'block' : 'none'; if(ve){ const r = dedo.x < 190 && dedo.y < 170; lu.style.left = r ? 'auto' : '8px'; lu.style.right = r ? '8px' : 'auto'; } }
  }
  function lupa(){ const L = q('#foL'), y = q('#foLu canvas').getContext('2d'), d = vis.dp, n = 110 * d / 1.6; y.fillStyle = '#222'; y.fillRect(0, 0, 220, 220); y.drawImage(L, dedo.x * d - n / 2, dedo.y * d - n / 2, n, n, 0, 0, 220, 220); y.lineWidth = 3; y.strokeStyle = '#fff'; y.beginPath(); y.arc(110, 110, radio() * 3.2, 0, 7); y.stroke(); }   // el dedo tapa: aquí se ve lo que hay debajo
  const pan = r => ({ x:vis.x + r.x * vis.s, y:vis.y + r.y * vis.s, w:r.w * vis.s, h:r.h * vis.s });

  /* ---------- Dedos y ratón ---------- */
  function toques(L){
    const P = new Map(); let g = null, espacio = false; const en = e => { const r = L.getBoundingClientRect(); return { x:e.clientX - r.left, y:e.clientY - r.top, toca:e.pointerType !== 'mouse' }; }, foto = p => [(p.x - vis.x) / vis.s, (p.y - vis.y) / vis.s];
    const dosD = () => { const [a, b] = [...P.values()]; return { d:Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), x:(a.x + b.x) / 2, y:(a.y + b.y) / 2, r:Math.atan2(b.y - a.y, b.x - a.x) }; };
    const enTit = (p, mar) => { for(let i = F.tit.length - 1; i >= 0; i--){ const t = F.tit[i], b = caja(t, F.w, F.h), s = vis.s, dx = p.x - vis.x - t.x * F.w * s, dy = p.y - vis.y - t.y * F.h * s, a = -t.giro * Math.PI / 180, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a), w = b.w * s / 2 + 9, h = b.h * s / 2 + 7; if(t.id === sel && Math.hypot(X - w, Y - h) < (p.toca ? 26 : 16)) return { t, asa:true }; if(Math.abs(X) < w + mar && Math.abs(Y) < h + mar) return { t }; } return null; };
    L.oncontextmenu = e => e.preventDefault();
    L.onpointerdown = e => {
      if(!F || ocupado) return; e.preventDefault(); if(document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); try{ L.setPointerCapture(e.pointerId); }catch(_){} const p = en(e); P.set(e.pointerId, p); dedo = p;
      if(P.size === 2){ if(trazo) deja(true); const d = dosD(), t = pes === 't' && elTit(), z = t && enTit(d, 30); g = z && z.t === t ? { que:'pelliT', t, d, tam:t.tam, giro:t.giro, x:t.x, y:t.y } : { que:'pelli', d }; if(g.que === 'pelliT') apuntaTit(); pronto(); return; }
      if(P.size > 2) return;
      if(e.button === 1 || e.button === 2 || espacio){ g = { que:'mueve', p }; return; }
      if(rec){ const r = pan(rec), c = [[0, 0], [1, 0], [0, 1], [1, 1]].find(([a, b]) => Math.hypot(p.x - r.x - r.w * a, p.y - r.y - r.h * b) < 30); g = c ? { que:'esq', c, r:{ ...rec } } : p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h ? { que:'rec', p, r:{ ...rec } } : null; return; }
      if(esPincel()){ empieza(foto(p)); g = { que:'pinta' }; pronto(); return; }
      if(pes === 't'){ const z = enTit(p, p.toca ? 12 : 4); if(z){ if(sel !== z.t.id){ sel = z.t.id; panel(); } const t = z.t; g = z.asa ? { que:'asa', t, tam:t.tam, giro:t.giro, a:Math.atan2(p.y - vis.y - t.y * F.h * vis.s, p.x - vis.x - t.x * F.w * vis.s), d:Math.hypot(p.y - vis.y - t.y * F.h * vis.s, p.x - vis.x - t.x * F.w * vis.s) } : { que:'tit', t, p, x:t.x, y:t.y }; pronto(); return; } }
      g = { que:'mueve', p, toque:true };
    };
    L.onpointermove = e => {
      const p = en(e); if(!P.has(e.pointerId)){ if(e.pointerType === 'mouse'){ dedo = p; if(esPincel()) pronto(); L.style.cursor = esPincel() ? 'none' : pes === 't' && F && enTit(p, 4) ? 'move' : 'grab'; } return; } const a = P.get(e.pointerId); P.set(e.pointerId, p); if(P.size === 1) dedo = p; if(!g) return;
      if(P.size === 2 && (g.que === 'pelli' || g.que === 'pelliT')){ const d = dosD(); if(g.que === 'pelli'){ vis.x += d.x - g.d.x; vis.y += d.y - g.d.y; acerca(d.d / g.d.d, d.x, d.y); g.d = d; } else { g.t.tam = lim(g.tam * d.d / g.d.d, 2, 160); let v = (d.r - g.d.r) * 180 / Math.PI; v = ((v + 540) % 360) - 180; g.t.giro = imanG(g.giro + (Math.abs(v) < 6 ? 0 : v)); g.t.x = lim(g.x + (d.x - g.d.x) / vis.s / F.w, 0, 1); g.t.y = lim(g.y + (d.y - g.d.y) / vis.s / F.h, 0, 1); barrasT(); pronto(); } return; }
      if(P.size > 1) return;
      if(g.que === 'mueve'){ if(g.toque && Math.hypot(p.x - g.p.x, p.y - g.p.y) > 5) g.toque = false; vis.x += p.x - a.x; vis.y += p.y - a.y; sujeta(); }
      else if(g.que === 'pinta'){ const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (l.length ? l : [e]).forEach(z => sigue(foto(en(z)))); }
      else if(g.que === 'tit' || g.que === 'asa'){ if(!g.ya){ if(g.que === 'tit' && Math.hypot(p.x - g.p.x, p.y - g.p.y) < 3) return; g.ya = true; apuntaTit(); }
        if(g.que === 'tit'){ let x = g.x + (p.x - g.p.x) / vis.s / F.w, y = g.y + (p.y - g.p.y) / vis.s / F.h; if(Math.abs(x - .5) * F.w * vis.s < 5) x = .5; if(Math.abs(y - .5) * F.h * vis.s < 5) y = .5; g.t.x = lim(x, 0, 1); g.t.y = lim(y, 0, 1); }
        else { const X = p.x - vis.x - g.t.x * F.w * vis.s, Y = p.y - vis.y - g.t.y * F.h * vis.s; g.t.tam = lim(g.tam * Math.hypot(X, Y) / Math.max(6, g.d), 2, 160); const v = (Math.atan2(Y, X) - g.a) * 180 / Math.PI; g.t.giro = imanG(g.giro + v); barrasT(); } }
      else if(g.que === 'esq') esquina(g, foto(p)); else if(g.que === 'rec'){ rec.x = lim(g.r.x + (p.x - g.p.x) / vis.s, 0, F.w - rec.w); rec.y = lim(g.r.y + (p.y - g.p.y) / vis.s, 0, F.h - rec.h); }
      pronto();
    };
    const fin = e => { if(!P.delete(e.pointerId)) return; if(g && g.que === 'pinta' && trazo) deja(e.type === 'pointercancel'); if(g && g.que === 'mueve' && g.toque && pes === 't' && sel != null){ sel = null; panel(); } if(e.pointerType !== 'mouse' && !P.size) dedo = null; g = P.size === 1 && g && /pelli/.test(g.que) ? { que:'nada' } : null; pronto(); };
    L.onpointerup = fin; L.onpointercancel = fin; L.onpointerleave = e => { if(!P.has(e.pointerId)){ dedo = null; pronto(); } };
    L.onwheel = e => { if(!F) return; e.preventDefault(); const p = en(e); acerca(Math.exp(-lim(e.deltaY, -120, 120) * (e.ctrlKey ? .01 : .0032)), p.x, p.y); };
    V._espacio = v => { espacio = v; };
  }
  const imanG = v => { v = ((v + 540) % 360) - 180; return Math.abs(v) < 3 ? 0 : Math.round(v); };
  function esquina(g, [X, Y]){ const r = g.r, [a, b] = g.c, fx = a ? r.x : r.x + r.w, fy = b ? r.y : r.y + r.h, min = Math.max(16, Math.min(F.w, F.h) * .04); X = lim(X, 0, F.w); Y = lim(Y, 0, F.h); let w = Math.max(min, a ? X - fx : fx - X), h = Math.max(min, b ? Y - fy : fy - Y); if(rec.p){ const mw = a ? F.w - fx : fx, mh = b ? F.h - fy : fy; w = Math.min(Math.max(w, h * rec.p), mw, mh * rec.p); h = w / rec.p; } rec.w = w; rec.h = h; rec.x = a ? fx : fx - w; rec.y = b ? fy : fy - h; }

  /* ---------- Pinceles ---------- */
  function empieza(p){
    if(pes === 'q'){ const habia = !!F.mas; conMas(); const e = F.mas.width / F.w; trazo = { t:'q', habia, e, r:Math.max(.6, radio() / vis.s * e), p:null, z:[1e9, 1e9, -1e9, -1e9], antes:reduceNo(F.mas) }; }
    else { const L = q('#foL'); trazo = { t:'p', r:Math.max(1.5, radio() / vis.s), p:null, L:[], z:[1e9, 1e9, -1e9, -1e9], capa:lienzo(L.width, L.height) }; }
    sigue(p);
  }
  const reduceNo = c => { const b = lienzo(c.width, c.height); ctx(b, true).drawImage(c, 0, 0); return b; };
  function sello(x, X, Y, r, c0, c1){ const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c0); g.addColorStop(.62, c0); g.addColorStop(1, c1); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }
  function sigue(p){
    const t = trazo; if(!t) return; const a = t.p || p, d = Math.hypot(p[0] - a[0], p[1] - a[1]), paso = (t.t === 'q' ? t.r / t.e : t.r) * .22, n = Math.max(1, Math.ceil(d / paso)); if(t.p && d < paso * .3) return;
    for(let i = t.p ? 1 : n; i <= n; i++){ const X = a[0] + (p[0] - a[0]) * i / n, Y = a[1] + (p[1] - a[1]) * i / n;
      if(t.t === 'q'){ const x = X * t.e, y = Y * t.e, r = t.r; for(const c of [F.mas, F.masV]){ const k = ctx(c, true); k.globalCompositeOperation = her === 'quita' ? 'destination-out' : 'source-over'; sello(k, x, y, r, '#000', 'rgba(0,0,0,0)'); k.globalCompositeOperation = 'source-over'; } marca(t, x, y, r + 2); }
      else { t.L.push(X, Y); marca(t, X, Y, t.r); const k = t.capa.getContext('2d'), s = vis.dp; k.globalCompositeOperation = 'source-over'; k.fillStyle = '#ffb300'; k.beginPath(); k.arc((vis.x + X * vis.s) * s, (vis.y + Y * vis.s) * s, radio() * s, 0, 7); k.fill(); } }
    t.p = p;
  }
  const marca = (t, x, y, r) => { const z = t.z; z[0] = Math.min(z[0], x - r); z[1] = Math.min(z[1], y - r); z[2] = Math.max(z[2], x + r); z[3] = Math.max(z[3], y + r); };
  function deja(cancela){
    const t = trazo; trazo = null; if(!t) return;
    if(t.t === 'q'){ const vuelve = () => { if(!t.habia){ F.mas = F.masV = F.limp = F.bdes = null; return; } F.mas = t.antes; F.bdes = null; borde(); limpia(); }; if(cancela){ if(!t.habia){ F.mas = F.masV = null; } else { F.mas = t.antes; borde([t.z[0], t.z[1], t.z[2] - t.z[0], t.z[3] - t.z[1]]); } pronto(); return; }
      apunta(vuelve, peso(t.antes)); F.bdes = null; borde([t.z[0], t.z[1], t.z[2] - t.z[0], t.z[3] - t.z[1]]); clearTimeout(V._lim); V._lim = setTimeout(() => { if(V && F && !trazo){ limpia(); pronto(); } }, 350); if(!t.habia) panel(); pronto(); return; }
    if(cancela){ pronto(); return; } const h = q('#foZ'); h.classList.add('fo-haz'); pronto(); requestAnimationFrame(() => setTimeout(() => { try{ piel(t); }catch(e){ console.warn('Foto:', e); } if(V && h) h.classList.remove('fo-haz'); pronto(); }, 0));
  }
  function piel(t){
    const mar = Math.ceil(Math.min(t.r * 2, F.w * .06) + 6), x0 = Math.floor(lim(t.z[0] - mar, 0, F.w)), y0 = Math.floor(lim(t.z[1] - mar, 0, F.h)), x1 = Math.ceil(lim(t.z[2] + mar, 0, F.w)), y1 = Math.ceil(lim(t.z[3] + mar, 0, F.h)), w = x1 - x0, h = y1 - y0; if(w < 4 || h < 4) return;
    const x = ctx(F.foto), im = x.getImageData(x0, y0, w, h), e = Math.min(1, 700 / Math.max(w, h)), c = lienzo(w * e, h * e), k = c.getContext('2d', { willReadFrequently:true }); k.lineCap = k.lineJoin = 'round'; k.lineWidth = t.r * 1.5 * e; k.beginPath(); for(let i = 0; i < t.L.length; i += 2) k[i ? 'lineTo' : 'moveTo']((t.L[i] - x0) * e, (t.L[i + 1] - y0) * e); k.lineTo((t.L[t.L.length - 2] - x0) * e + .01, (t.L[t.L.length - 1] - y0) * e); k.stroke();
    const n = w * h, g = lienzo(w, h), y = ctx(g, true); y.drawImage(c, 0, 0, w, h); const a = y.getImageData(0, 0, w, h).data; let m = new Float32Array(n); for(let i = 0; i < n; i++) m[i] = a[i * 4 + 3] / 255; m = borra(m, w, h, t.r * .17);
    const f = O.fuerza / 100, d = im.data; let o;
    if(herP === 'arruga' || herP === 'mancha') o = retocaPiel(d, w, h, m, t.r, Math.min(1, f * 1.05), herP, Math.max(F.w, F.h));
    else { o = new Uint8ClampedArray(d); const s = herP === 'difumina' ? Math.max(1, t.r * .28 * (.25 + f)) : Math.max(2, Math.min(t.r * .34, Math.max(F.w, F.h) * .009)), sf = Math.max(.8, Math.min(2.4, s * .16));
      for(let q = 0; q < 3; q++){ const A = new Float32Array(n); for(let i = 0; i < n; i++) A[i] = d[i * 4 + q]; const G = borra(A, w, h, s); if(herP === 'difumina'){ for(let i = 0; i < n; i++) if(m[i] > .004) o[i * 4 + q] = A[i] + (G[i] - A[i]) * m[i]; } else { const N = borra(A, w, h, sf); for(let i = 0; i < n; i++) if(m[i] > .004){ const z = N[i] - G[i], b = 1 / (1 + Math.pow(Math.abs(z) / (6 + G[i] * .07), 4)); o[i * 4 + q] = A[i] - z * b * f * .85 * m[i]; } } } }   // «Alisar» quita manchas de tono y deja el poro y los bordes
    const viejo = new ImageData(d.slice(), w, h); for(let i = 3; i < o.length; i += 4) o[i] = d[i]; x.putImageData(new ImageData(o, w, h), x0, y0); F.bdes = null; if(F.limp) limpia(); const fo = F.foto; apunta(() => { ctx(fo).putImageData(viejo, x0, y0); F.bdes = null; if(F.limp) limpia(); }, n * 4);
  }

  /* ---------- Paneles ---------- */
  const barra = (k, n, v, a, b, u, id) => `<label class="fo-b"><span>${n}</span><input type="range" data-e="${k}" min="${a}" max="${b}" value="${Math.round(v)}" aria-label="${n}"><em>${Math.round(v)}${u || ''}</em></label>`;
  const op = (acc, v0, l) => `<div class="fo-o">${l.map(([v, t]) => `<button data-fo="${acc}" data-v="${v}" class="${String(v0) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const PAL = ['#ffffff', '#111111', '#e5201c', '#ff8a00', '#ffd21f', '#2e9e57', '#1fa7e0', '#2446c8', '#8b3fd1', '#ff4f9a', '#f7e3cf'];
  const colores = (k, v, otros) => `<div class="fo-cs">${(otros || []).map(([a, t]) => `<button class="fo-cx${v === a ? ' on' : ''}" data-fo="col" data-k="${k}" data-v="${a}">${t}</button>`).join('')}${PAL.map(c => `<button class="fo-cc${v === c ? ' on' : ''}" data-fo="col" data-k="${k}" data-v="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}<label class="fo-cc fo-otro" aria-label="Otro color"><input type="color" data-c="${k}" value="${/^#/.test(v) ? v : '#ffffff'}"></label></div>`;
  const herr = (acc, v0, l) => `<div class="fo-he" style="grid-template-columns:repeat(${l.length},1fr)">${l.map(([v, i, t]) => `<button data-fo="${acc}" data-v="${v}" class="${v0 === v ? 'on' : ''}"><span>${i}</span>${t}</button>`).join('')}</div>`;
  function panel(){
    if(!V || !F) return; const Q = q('#foQ'), y = Q.dataset.p === pes ? Q.scrollTop : 0; Q.dataset.p = pes; V.querySelectorAll('.fo-pes button').forEach(b => b.classList.toggle('on', b.dataset.v === pes)); let h = '';
    if(pes === 'q'){
      h = `<button class="gb pri fo-gr" data-fo="ia">✨ ${F.mas ? 'Volver a quitar el fondo' : 'Quitar el fondo'}</button>${herr('her', her, [['mover', '✋', 'Mover'], ['quita', '🧽', 'Borrar'], ['pon', '🖌', 'Recuperar']])}${barra('pin', 'Pincel', O.pin, 4, 80)}`;
      if(F.mas) h += `<div class="fo-s"><h3>Borde <em id="foBt">${txtB()}</em></h3><input type="range" data-e="borde" min="0" max="100" value="${O.borde}" aria-label="Borde"><div class="fo-lr"><span>Sin suavidad</span><span>Muy suave</span></div></div>
        <div class="fo-s"><h3>Qué pongo detrás</h3>${op('fondo', F.fondo, [['nada', 'Nada'], ['color', 'Color'], ['desenf', 'Borroso'], ['foto', 'Otra foto']])}${F.fondo === 'color' ? '<div class="fo-h8"></div>' + colores('fondo', F.color) : ''}</div>`;
      else h += '<p class="fo-ay">Toca el botón rojo y se quita solo. Después puedes repasar con los pinceles, pellizcando para acercarte.</p>'; }
    else if(pes === 'p') h = `${herr('herP', herP, [['mover', '✋', 'Mover'], ['arruga', '〰️', 'Arrugas'], ['mancha', '🔘', 'Manchas'], ['alisa', '✨', 'Alisar'], ['difumina', '💧', 'Difuminar']])}${barra('pinP', 'Pincel', O.pinP, 4, 80)}${barra('fuerza', 'Fuerza', O.fuerza, 10, 100, '%')}<p class="fo-ay">${{ mover:'Acércate pellizcando y elige una herramienta.', arruga:'Pasa por encima de la arruga con un pincel un poco más ancho que ella. Se rellena el surco y la piel conserva sus poros. Con 60–80 % queda más natural que con 100 %.', mancha:'Para granitos, marcas y lunares: un toque encima.', alisa:'Iguala el tono de la piel sin borrar los poros. Pásalo suave por mejillas y frente.', difumina:'Difumina de verdad lo que toques: para fondos, matrículas o fotos de detrás. En la cara se nota; para eso usa Arrugas.' }[herP]}</p>`;
    else if(pes === 't'){ const t = elTit(); h = `<div class="fo-q2"><button class="gb${F.tit.length ? '' : ' pri'}" data-fo="tNuevo">＋ Nuevo título</button>${t ? '<button class="gb" data-fo="tCopia">⧉ Copiar</button><button class="gb" data-fo="tBorra">🗑 Quitar</button>' : ''}</div>`;
      if(!t) h += `<p class="fo-ay">${F.tit.length ? 'Toca un título de la foto para cambiarlo.' : 'Escribe un título, elige un estilo y arrástralo por la foto.'}</p>`;
      else h += `<textarea data-t="texto" rows="2" maxlength="200" placeholder="Escribe el título">${e_(t.texto)}</textarea><h4>Estilo</h4><div class="fo-ls">${ESTILOS.map(([n, s], i) => `<button data-fo="tEst" data-v="${i}" class="fo-let" style="font-weight:900;font-size:15px;background:${s.caja || '#7d8794'};${s.color2 ? `background-image:linear-gradient(${s.color},${s.color2})` : ''};color:${s.color2 ? (s.borde === '#ffffff' ? '#fff' : s.borde) : s.color};text-shadow:${s.luz && s.luz !== 'sombra' ? `0 0 8px ${s.luz},0 0 4px ${s.luz}` : s.borde === '#111111' ? '-1px -1px #111,1px 1px #111,1px -1px #111,-1px 1px #111' : 'none'}">${n}</button>`).join('')}</div><h4>Letra</h4><div class="fo-ls">${LETRAS.map(([n, f]) => `<button data-fo="tLet" data-v="${n}" class="fo-let${t.letra === n ? ' on' : ''}" style="font:${e_(f.replace('1px', '16px'))}">${n}</button>`).join('')}</div>${barra('t.tam', 'Tamaño', t.tam, 2, 160)}${barra('t.op', 'Opacidad', t.op, 5, 100, '%')}${barra('t.giro', 'Inclinado', t.giro, -180, 180, '°')}<h4>Color de la letra</h4>${colores('t.color', t.color2 ? '-' : t.color)}<h4>Borde de la letra</h4>${colores('t.borde', t.borde, [['', 'Sin']])}<h4>Caja de detrás</h4>${colores('t.caja', t.caja, [['', 'Sin']])}<h4>Sombra o luz</h4>${colores('t.luz', t.luz, [['', 'Sin'], ['sombra', 'Sombra']])}`; }
    else if(rec) h = `<h4>Forma del recorte</h4>${op('recP', rec.p ? rec.pn : 'libre', [['libre', 'Libre'], ['1', '1:1'], ['4:5', '4:5'], ['3:4', '3:4']])}<div class="fo-h8"></div>${op('recP', rec.pn, [['4:3', '4:3'], ['16:9', '16:9'], ['9:16', '9:16'], ['foto', 'Como la foto']])}<p class="fo-ay">Arrastra las esquinas amarillas o mueve el recuadro.</p><div class="fo-q2"><button class="gb" data-fo="recNo">Dejarlo</button><button class="gb pri" data-fo="recSi">✓ Recortar</button></div>`;
    else { const [w, h2] = salida(), l = Math.max(w, h2), M = Math.max(F.w, F.h); h = `<div class="fo-q2 tres"><button class="gb" data-fo="recorta">✂️ Recortar</button><button class="gb" data-fo="gira">↻ Girar</button><button class="gb" data-fo="espejo">⇋ Espejo</button></div><div class="fo-s"><h3>Tamaño al guardar <em>${w} × ${h2}</em></h3>${op('lado', F.sal ? l : 0, [[0, 'Original'], [2048, 'Grande'], [1280, 'Mediana'], [800, 'Pequeña']])}<div class="fo-me"><label>Ancho<input type="number" inputmode="numeric" data-m="0" min="1" max="8000" value="${w}"></label><button data-fo="junto" class="${F.suelto ? '' : 'on'}" aria-label="Mantener la forma">${F.suelto ? '🔓' : '🔒'}</button><label>Alto<input type="number" inputmode="numeric" data-m="1" min="1" max="8000" value="${h2}"></label></div><p id="foMt">${txtM()}</p></div>`; }
    Q.innerHTML = h; Q.scrollTop = y;
  }
  const txtB = () => O.borde < 8 ? 'Sin suavidad' : O.borde < 28 ? 'Nítido' : O.borde <= 42 ? 'Natural' : O.borde < 75 ? 'Suave' : 'Muy suave', salida = () => F.sal || [F.w, F.h];
  const txtM = () => { const [w, h] = salida(); return `La foto tiene ${F.w} × ${F.h} puntos. ` + (F.suelto ? 'Con el candado abierto puedes estirarla.' : Math.max(w, h) > Math.max(F.w, F.h) * 1.01 ? 'Al hacerla más grande no gana detalle.' : 'Con el candado cerrado no se deforma.'); };
  const barrasT = () => { const t = elTit(); if(!t || !V) return; [['t.tam', t.tam, ''], ['t.giro', t.giro, '°']].forEach(([k, v, u]) => { const i = q(`[data-e="${k}"]`); if(i){ i.value = v; i.nextElementSibling.textContent = Math.round(v) + u; } }); };

  /* ---------- Recortar, girar, espejo ---------- */
  function geo(w, h, pon, tit){   // pon(x, escala) coloca el lienzo viejo en el nuevo
    apuntaTodo(); const v = F, otro = (c, k) => { if(!c) return null; const r = lienzo(w * k, h * k), x = ctx(r, c !== v.foto); pon(x, k, c, r); return r; }, em = v.mas ? v.mas.width / v.w : 1, ea = v.ant.width / v.w, lm = Math.min(v.w, v.h), ln = Math.min(w, h);
    F = { ...v, w:Math.round(w), h:Math.round(h), foto:otro(v.foto, 1), ant:otro(v.ant, ea), mas:otro(v.mas, em), masV:null, limp:null, bdes:null, sal:null, suelto:false, tit:v.tit.map(t => ({ ...t, ...tit(t), tam:t.tam * lm / ln })) }; F.w = F.foto.width; F.h = F.foto.height; borde(); limpia(); encaja(); panel();
  }
  const gira = () => { const v = F; geo(v.h, v.w, (x, k, c, r) => { x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0, r.height, r.width); }, t => ({ x:1 - t.y, y:t.x })); };
  const espejo = () => { const v = F; geo(v.w, v.h, (x, k, c, r) => { x.translate(r.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0, r.width, r.height); }, t => ({ x:1 - t.x })); };
  function recortar(){ const r = rec, v = F; rec = null; const x0 = Math.round(r.x), y0 = Math.round(r.y), w = Math.max(1, Math.min(v.w - x0, Math.round(r.w))), h = Math.max(1, Math.min(v.h - y0, Math.round(r.h))); geo(w, h, (x, k, c, z) => x.drawImage(c, -x0 * k, -y0 * k, c.width, c.height), t => ({ x:(t.x * v.w - x0) / w, y:(t.y * v.h - y0) / h })); }
  function formaRec(n){ const p = { 'libre':0, '1':1, '4:5':.8, '3:4':.75, '4:3':4 / 3, '16:9':16 / 9, '9:16':9 / 16, 'foto':F.w / F.h }[n]; rec.pn = n; rec.p = p; if(p){ let w = F.w * .92, h = w / p; if(h > F.h * .92){ h = F.h * .92; w = h * p; } Object.assign(rec, { w, h, x:(F.w - w) / 2, y:(F.h - h) / 2 }); } }

  /* ---------- Guardar ---------- */
  function monta(tipo){ const [w, h] = salida(), k = lienzo(w, h), x = ctx(k); if(tipo === 'jpg'){ x.fillStyle = O.jpg; x.fillRect(0, 0, w, h); }
    let c = lienzo(F.w, F.h), y = c.getContext('2d'); escena(y, F.w, F.h, 1, 0, 0, false); if(_cap){ _cap.width = _cap.height = 1; } if(_tl){ _tl.width = _tl.height = 1; } x.drawImage(w < F.w || h < F.h ? reduce(c, w, h) : c, 0, 0, w, h); c.width = c.height = 1; return k; }
  const aBlob = (c, t) => new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('blob')), t === 'png' ? 'image/png' : 'image/jpeg', O.cal));
  async function guardar(yFuera){
    if(ocupado || !F) return false; let acaba; const fin = new Promise(ok => { acaba = ok; }); if(rec){ rec = null; panel(); } if(F.tit.length) await letras(); const hoy = new Date(), nom = (F.nombre && !/^(image|IMG_?\d*|[\da-f-]{20,})$/i.test(F.nombre) ? F.nombre : 'Foto ' + hoy.getDate() + '-' + (hoy.getMonth() + 1) + '-' + hoy.getFullYear()), h = hoja(`<h3>💾 Guardar la foto</h3><div class="fo-gu"></div>`), z = h.querySelector('.fo-gu'); let blob = null, u = null, vez = 0, nombre = nom;
    const trans = () => F.mas && F.fondo === 'nada';
    const pon = async () => { const n = ++vez; blob = null; const [w, h2] = salida(); z.innerHTML = `<div class="fo-mu"><img alt="Tu foto" ${u ? `src="${u}"` : ''}></div>${op('ext', O.ext, [['png', '.png'], ['jpg', '.jpg']])}<p class="fo-peq">${O.ext === 'png' ? (trans() ? 'Guarda el fondo transparente.' : 'La mejor calidad. Pesa más.') : trans() ? 'En .jpg no puede haber transparencia: detrás irá este color.' : 'Pesa menos. Va bien para enviarla.'}</p>${O.ext === 'jpg' ? (trans() ? colores('jpg', O.jpg) : '') + op('cal', O.cal, [[.97, 'Máxima'], [.92, 'Buena'], [.78, 'Ligera']]) : ''}<input type="text" value="${e_(nombre)}" maxlength="80" aria-label="Nombre" autocomplete="off"><p id="foPe">Preparando…</p>${movil() ? '<p class="fo-peq">Al pulsar Guardar, elige «Guardar imagen» (va a Fotos) o «Guardar en Archivos».</p>' : ''}<div class="fo-dos"><button class="gb" data-no>Cerrar</button><button class="gb pri" data-ok disabled>💾 Guardar</button></div>`;
      await espera(40); try{ const c = monta(O.ext), b = await aBlob(c, O.ext); c.width = c.height = 1; if(n !== vez || !h.isConnected) return; blob = b; if(u) URL.revokeObjectURL(u); u = URL.createObjectURL(b); z.querySelector('img').src = u; z.querySelector('#foPe').innerHTML = `<b>${w} × ${h2}</b> · ${mb(b.size)}`; z.querySelector('[data-ok]').disabled = false; Foto._ultimo = { blob:b, w, h:h2, ext:O.ext }; }catch(e){ console.warn('Foto:', e); if(n === vez && h.isConnected) z.querySelector('#foPe').textContent = 'No se ha podido preparar. Prueba con un tamaño más pequeño (📐 Tamaño).'; } };
    h.oninput = e => { if(e.target.type === 'text') nombre = e.target.value; }; h.onchange = e => { if(e.target.dataset.c === 'jpg'){ O.jpg = e.target.value; guardaO(); pon(); } };
    h.onclick = e => { e.stopPropagation(); const b = e.target.closest('button'); if(e.target === h || (b && 'no' in b.dataset)){ vez++; h.remove(); if(u) URL.revokeObjectURL(u); acaba(false); return; } if(!b) return; if('ok' in b.dataset){ if(blob) sacar(blob, (nombre.replace(/[\\/:*?"<>|#%&]/g, ' ').trim() || 'Foto') + '.' + O.ext).then(si => { if(!si || !F) return; F.guardada = huella(); if(yFuera){ vez++; h.remove(); if(u) URL.revokeObjectURL(u); acaba(true); } }); return; } const v = b.dataset.v; if(b.dataset.fo === 'ext') O.ext = v; else if(b.dataset.fo === 'cal') O.cal = +v; else if(b.dataset.fo === 'col') O.jpg = v; else return; guardaO(); pon(); };
    pon(); return fin;
  }
  async function sacar(blob, nom){   // true = guardada
    const baja = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('💾 «' + nom + '» guardado (mira en Descargas)', null, null, 4000); };
    if(movil() && navigator.share && navigator.canShare){ const f = new File([blob], nom, { type:blob.type }); let si = false; try{ si = navigator.canShare({ files:[f] }); }catch(e){} if(si){ try{ await navigator.share({ files:[f] }); return true; }catch(e){ if(e && e.name === 'AbortError') return false; } } }
    baja(); return true;
  }

  /* ---------- Botones ---------- */
  const pide = para => { const i = q('#foIn'); i.dataset.para = para; i.click(); };
  function clic(e){ const b = e.target.closest('[data-fo]'); if(!b || b.disabled) return; const k = b.dataset.fo, v = b.dataset.v; hazlo(k, v, b.dataset.k); }
  function hazlo(k, v, c){
    if(k === 'mas'){ if(F && des.length){ const h = hoja('<h3>¿Abrir otra foto?</h3><p>Lo que has hecho en esta se perderá si no la has guardado.</p><div class="fo-dos"><button class="gb" data-no>Volver</button><button class="gb pri" data-si>Abrir otra</button></div>'); h.onclick = e => { const b = e.target.closest('button'); if(!b) return; h.remove(); if('si' in b.dataset) pide('foto'); }; } else pide('foto'); return; }
    if(!F || ocupado) return; const z = () => { const r = q('#foZ'); return [r.clientWidth / 2, r.clientHeight / 2]; };
    if(k === 'pes'){ pes = v; if(rec && v !== 'm'){ rec = null; encaja(true); } if(v === 't') letras(); panel(); pronto(); }
    else if(k === 'z+') acerca(1.5, ...z()); else if(k === 'z-') acerca(1 / 1.5, ...z()); else if(k === 'z0') encaja();
    else if(k === 'deshacer') deshacer(); else if(k === 'guardar') guardar(); else if(k === 'ia') quitarFondo();
    else if(k === 'her'){ her = v; panel(); pronto(); } else if(k === 'herP'){ herP = v; panel(); pronto(); }
    else if(k === 'fondo'){ if(v === 'foto' && (!F.otra || F.fondo === 'foto')){ pide('fondo'); return; } deF(); F.fondo = v; panel(); pronto(); }
    else if(k === 'col') color(c, v);
    else if(k === 'tNuevo'){ apuntaTit(); const t = { id:uid++, texto:'Mi título', letra:'Redondeada', tam:30, op:100, giro:0, x:.5, y:F.tit.length % 2 ? .2 : .82, ...ESTILOS[0][1] }; F.tit.push(t); sel = t.id; panel(); pronto(); if(!movil()){ const a = q('textarea'); a.focus(); a.select(); } }
    else if(k === 'tCopia' || k === 'tBorra'){ const t = elTit(); if(!t) return; apuntaTit(); if(k === 'tCopia'){ const n = { ...t, id:uid++, y:lim(t.y + .1, 0, 1) }; F.tit.push(n); sel = n.id; } else { F.tit = F.tit.filter(x => x !== t); sel = null; } panel(); pronto(); }
    else if(k === 'tEst' || k === 'tLet'){ const t = elTit(); if(!t) return; apuntaTit(); if(k === 'tEst') Object.assign(t, ESTILOS[v][1]); else t.letra = v; panel(); pronto(); }
    else if(k === 'gira') gira(); else if(k === 'espejo') espejo();
    else if(k === 'recorta'){ rec = { x:F.w * .06, y:F.h * .06, w:F.w * .88, h:F.h * .88, p:0, pn:'libre' }; panel(); encaja(); } else if(k === 'recP'){ formaRec(v); panel(); pronto(); } else if(k === 'recNo'){ rec = null; panel(); encaja(); } else if(k === 'recSi') recortar();
    else if(k === 'lado'){ v = +v; const M = Math.max(F.w, F.h); F.suelto = false; F.sal = v ? [Math.max(1, Math.round(F.w * v / M)), Math.max(1, Math.round(F.h * v / M))] : null; panel(); } else if(k === 'junto'){ F.suelto = !F.suelto; if(!F.suelto && F.sal) F.sal[1] = Math.max(1, Math.round(F.sal[0] * F.h / F.w)); panel(); }
  }
  const deF = clase => { const a = { fondo:F.fondo, color:F.color, otra:F.otra }; apunta(() => { Object.assign(F, a); }, 0, clase); };
  function color(k, v, clase){ if(k === 'fondo'){ deF(clase); F.color = v; } else { const t = elTit(); if(!t) return; apuntaTit(clase); t[k.slice(2)] = v; if(k === 't.color') t.color2 = ''; } if(!clase) panel(); pronto(); }
  function mueveBarra(e){
    const i = e.target, k = i.dataset.e; if(i.dataset.t){ const t = elTit(); if(t){ apuntaTit('texto' + t.id); t.texto = i.value; pronto(); } return; } if(i.dataset.c && i.dataset.c !== 'jpg'){ color(i.dataset.c, i.value, 'color' + i.dataset.c); return; }
    if(i.dataset.m){ const n = Math.round(+i.value), o = +i.dataset.m; if(!(n > 0)) return; const s = [...salida()]; s[o] = n; if(!F.suelto) s[1 - o] = Math.max(1, Math.round(o ? n * F.w / F.h : n * F.h / F.w)); const pasa = Math.max(s[0] / 8000, s[1] / 8000, Math.sqrt(s[0] * s[1] / 16e6)); if(pasa > 1){ s[0] = Math.max(1, Math.floor(s[0] / pasa)); s[1] = Math.max(1, Math.floor(s[1] / pasa)); } F.sal = s; if(!F.suelto || pasa > 1){ const u = q(`[data-m="${1 - o}"]`); if(u) u.value = s[1 - o]; } q('#foQ h3 em').textContent = s[0] + ' × ' + s[1]; q('#foMt').textContent = pasa > 1 ? `Es demasiado grande: como mucho saldrá a ${s[0]} × ${s[1]}.` : txtM(); return; }
    if(!k) return; const v = +i.value; if(i.nextElementSibling && i.nextElementSibling.tagName === 'EM') i.nextElementSibling.textContent = v + (/fuerza|t\.op/.test(k) ? '%' : k === 't.giro' ? '°' : '');
    if(k.startsWith('t.')){ const t = elTit(); if(t){ apuntaTit(k + t.id); t[k.slice(2)] = v; pronto(); } return; }
    O[k] = v; guardaO(); if(k === 'borde'){ q('#foBt').textContent = txtB(); if(!V._bo) V._bo = setTimeout(() => { V && (V._bo = 0, borde(), pronto()); }, 60); } else if(k === 'pin' || k === 'pinP'){ const z = q('#foZ'); dedo = { x:z.clientWidth / 2, y:z.clientHeight / 2 }; pronto(); clearTimeout(V._pi); V._pi = setTimeout(() => { if(V && !trazo){ dedo = null; pronto(); } }, 900); }
  }

  /* ---------- Entrar y salir ---------- */
  const hoja = h => { const d = document.createElement('div'); d.className = 'fo-velo'; d.innerHTML = '<div class="fo-h">' + h + '</div>'; V.appendChild(d); return d; };
  function abrir(ir){   // ir: pestaña pedida desde el manual (q, p, t, m); sin foto todavía, se abre al elegirla
    if(V) return; pes = /^[qptm]$/.test(ir) ? ir : 'q'; V = document.createElement('div'); V.id = 'foV';
    V.innerHTML = `<style>${CSS}</style><div class="fo-top"><h2>📷 Foto</h2><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div><div class="fo-c" id="foC"></div><div class="fo-pie" id="foP" style="display:none"></div><input type="file" id="foIn" accept="image/*,.heic,.heif" hidden>`;
    document.body.appendChild(V); requestAnimationFrame(() => V && V.classList.add('fo-si'));
    q('#foIn').onchange = async e => { const f = e.target.files[0], para = e.target.dataset.para; e.target.value = ''; if(!f) return; if(para !== 'fondo') return poner(f); const h = tapa('⏳ Abriendo la foto…'); try{ const c = aLienzo(await leer(f), 4e6, 2400); deF(); F.otra = c; F.fondo = 'foto'; }catch(err){ nota('No se ha podido abrir esa foto'); } h.remove(); if(V){ panel(); pronto(); } };
    V.addEventListener('click', clic); V.addEventListener('input', mueveBarra); V.addEventListener('change', () => { des.forEach(d => { d.clase = null; }); }); V.addEventListener('dragover', e => e.preventDefault()); V.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if(f && (!F || !des.length || confirm('¿Abrir esta foto y dejar la que tienes?'))) poner(f); });
    tecla = e => { const h = q('.fo-velo'), escribe = /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '') && !/range|button/.test((e.target || {}).type || ''); if(e.key === ' ' && !escribe && V._espacio){ V._espacio(e.type === 'keydown'); if(!h && F) e.preventDefault(); return; } if(e.type === 'keyup' || escribe) return; if(e.key === 'Escape'){ if(h){ const no = h.querySelector('[data-no], [data-r=""]'); if(no) no.click(); else if(!ocupado) h.remove(); } else if(rec){ hazlo('recNo'); } else cerrar(); } else if(!h && (e.ctrlKey || e.metaKey) && /^z$/i.test(e.key)){ e.preventDefault(); deshacer(); } else if(!h && (e.key === 'Delete' || e.key === 'Backspace') && pes === 't' && elTit()){ e.preventDefault(); hazlo('tBorra'); } }; addEventListener('keydown', tecla); addEventListener('keyup', tecla);
    history.pushState({ foto:1 }, ''); pop = () => cerrar(true); addEventListener('popstate', pop);
    pintar();
  }
  // Al salir pregunta: guardarla o salir sin guardar. Al salir se vacía: la próxima vez empieza de cero. Devuelve false si se queda
  let saliendo = null; const huella = () => cambios + '|' + JSON.stringify([F && F.sal, F && F.tit]);
  function cerrar(atras){ if(!V) return Promise.resolve(true); if(atras) history.pushState({ foto:1 }, ''); if(saliendo) return saliendo;   // «atrás» ya ha gastado su paso: se repone por si se queda
    return saliendo = (async () => { if(F && F.guardada !== huella()){ const r = await preguntaSalir(); if(r === 'guardar'){ if(!await guardar(true)) return false; } else if(r !== 'salir') return false; } if(V) fuera(); return true; })().finally(() => { saliendo = null; }); }
  const preguntaSalir = () => new Promise(ok => { V.querySelectorAll('.fo-velo').forEach(x => { if(!ocupado) x.remove(); }); const h = hoja('<h3>¿Quieres guardar la foto?</h3><p>Si sales sin guardar, se pierde lo que has hecho aquí. Tu foto original no cambia.</p><button class="gb pri" data-r="guardar">💾 Guardarla</button><button class="gb" data-r="salir">Salir sin guardar</button><button class="gb" data-r="">Seguir con la foto</button>'); h.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); h.remove(); ok(b.dataset.r); }; });
  function fuera(){ if(ocupado && ocupado.para) ocupado.para(); ocupado = null; trazo = null; dedo = null; verAntes = false; removeEventListener('keydown', tecla); removeEventListener('keyup', tecla); removeEventListener('popstate', pop); const x = V; V = null; x.remove(); F = null; des = []; sel = null; rec = null; pes = 'q'; her = herP = 'mover'; [_cap, _tl].forEach(c => { if(c) c.width = c.height = 1; }); if(history.state && history.state.foto) history.back(); }
  return { abrir, cerrar, poner, hazlo, leer, get _F(){ return F; }, _vis:vis, _O:O, _piel:retocaPiel, get abierto(){ return !!V; } };
})();
