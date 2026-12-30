/* PorHacer3 · foto-imprimir.js (V23) — «🖨 Imprimir» del botón Foto: una hoja (DIN A4, A5, A6 o foto de 15 × 10 cm) en la que se ponen fotos con su medida en centímetros, se copian, se pegan y se imprimen (o se guardan en PDF).
   Todo va en milímetros sobre la hoja. H = lo que hay puesto: { id, im (qué foto), x, y, w, h, g (cuartos de vuelta), lib (1 = medida libre, sin seguir la forma de la foto), mod:'rec' (recorta) | 'est' (estira), enc (qué parte se ve al recortar, 0 a 100), fijo }.
   IM = las fotos: { c:lienzo entero, m:lienzo pequeño para la pantalla }. Copiar no repite la foto en la memoria. La hoja se vacía al salir de Foto (Foto.fuera llama a vacia()).
   Guardar (V24.3): un .eliF de tipo «hoja», con cada foto entera una sola vez y la lista H. guarda() y abreEli().
   Lo abre foto-editor.js; las hojas se imprimen con verPdf() de mio.js, como en Escribir. */
const HojaFotos = (() => {
  const O = { pap:'a4', hz:0, sep:2, linea:0 }; try{ Object.assign(O, JSON.parse(localStorage.getItem('ph3-hojaf') || '{}')); }catch(e){}
  const guardaO = () => { try{ localStorage.setItem('ph3-hojaf', JSON.stringify(O)); }catch(e){} };
  const MIN = 8, PPP = 300, TOPE = 300;   // lado más pequeño de una foto · puntos por pulgada · fotos como mucho
  const CHIPS = [['8 × 5', 80, 50], ['9 × 13', 130, 90], ['10 × 15', 150, 100], ['13 × 18', 180, 130], ['5 × 5', 50, 50], ['Carnet', 26, 32, 1]];
  let V = null, H = [], IM = new Map(), sel = null, clip = null, des = [], uid = 1, clave = '', pend = false, haciendo = false, tecla = null, pega = null, _tp = 0, nomH = '';
  const PR = () => typeof Proyectos === 'undefined' ? null : Proyectos, e_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  // papeles: [ancho, alto] en vertical, en mm · mar = margen al que no llegan muchas impresoras (las de fotos llegan más al borde)
  const PAP = { a4:{ t:'DIN A4', n:'DIN A4', c:'A4', m:[210, 297], mar:5 }, a5:{ t:'DIN A5', n:'DIN A5', c:'A5', m:[148, 210], mar:5 }, a6:{ t:'DIN A6', n:'DIN A6', c:'A6', m:[105, 148], mar:3 }, f15:{ t:'Foto 15 × 10', n:'15x10', c:'', m:[100, 150], mar:3 } }, pap = () => PAP[O.pap] || PAP.a4, mar = () => pap().mar;
  const vis = { s:1, x:0, y:0, min:1, dp:1 };
  const q = s => V.querySelector(s), lim = (v, a, b) => Math.max(a, Math.min(b, v)), nota = (t, ms) => toast(t, null, null, ms || 3000), hoja = () => { const [a, b] = pap().m; return O.hz ? [b, a] : [a, b]; }, el = () => H.find(i => i.id === sel) || null;
  const cm = mm => String(+(mm / 10).toFixed(1)).replace('.', ','), espera = ms => new Promise(r => setTimeout(r, ms)), lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  // reduce por mitades, para que no salgan dientes
  function reduce(c, w, h, sx = 0, sy = 0, sw = c.width, sh = c.height){ let a = c, b = [sx, sy, sw, sh]; while(b[2] > w * 2 && b[3] > h * 2){ const n = lienzo(b[2] / 2, b[3] / 2), y = n.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, ...b, 0, 0, n.width, n.height); a = n; b = [0, 0, n.width, n.height]; } const r = lienzo(w, h), x = r.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, ...b, 0, 0, r.width, r.height); return r; }

  /* ---------- Deshacer ---------- */
  const foto_ = () => ({ H:JSON.stringify(H), sel, hz:O.hz, pap:O.pap });
  function apunta(clase){ pend = true; if(clase && des.length && des[des.length - 1].clase === clase) return; des.push({ ...foto_(), clase }); if(des.length > 80) des.shift(); }
  function deshacer(){ if(!des.length) return; const a = des.pop(); H = JSON.parse(a.H); sel = H.some(i => i.id === a.sel) ? a.sel : null; const gira = O.hz !== a.hz || O.pap !== a.pap; O.hz = a.hz; O.pap = a.pap; guardaO(); panel(); if(gira) encaja(); pronto(); }

  /* ---------- Medidas y sitio ---------- */
  const forma = i => { const f = IM.get(i.im).c; return i.g % 2 ? f.height / f.width : f.width / f.height; };
  // pone la medida sin salirse de la hoja. eje: qué lado manda cuando sigue la forma de la foto
  function mide(i, w, h, eje){ const [W, A] = hoja(); if(i.lib){ i.w = lim(w, MIN, W); i.h = lim(h, MIN, A); return; } const r = forma(i); let a = eje === 'h' ? h * r : w; a = Math.min(a, W, A * r); a = Math.max(a, MIN, MIN * r); if(a > W || a / r > A) a = Math.min(W, A * r); i.w = a; i.h = a / r; }
  const dentro = i => { const [W, A] = hoja(); i.x = lim(i.x, 0, Math.max(0, W - i.w)); i.y = lim(i.y, 0, Math.max(0, A - i.h)); };
  // primer hueco libre, de arriba abajo y de izquierda a derecha, dejando la separación elegida. null = no cabe
  function hueco(w, h, desde = 0){
    const [W, A] = hoja(), s = O.sep, e = .01, mx = Math.min(mar(), (W - w) / 2), my = Math.min(mar(), (A - h) / 2); if(mx < -e || my < -e) return null;
    const ys = [...new Set([my, ...H.map(i => +(i.y + i.h + s).toFixed(3))])].filter(y => y >= Math.max(my, desde) - e && y + h <= A - my + e).sort((a, b) => a - b);
    for(const y of ys){ let x = mx; while(x + w <= W - mx + e){ const c = H.find(i => x < i.x + i.w + s - e && x + w > i.x - s + e && y < i.y + i.h + s - e && y + h > i.y - s + e); if(!c) return [x, y]; x = c.x + c.w + s; } } return null;
  }

  /* ---------- Poner, copiar, pegar ---------- */
  // mm = [ancho, alto] si ya se sabe la medida
  function mete(c, mm){
    const T = movil() ? 2400 : 3600, k = Math.min(1, T / Math.max(c.width, c.height)), f = k < 1 ? reduce(c, c.width * k, c.height * k) : c, p = Math.min(1, 640 / Math.max(f.width, f.height)), id = uid++; IM.set(id, { c:f, m:reduce(f, f.width * p, f.height * p) });
    const i = { id:uid++, im:id, x:mar(), y:mar(), w:0, h:0, g:0, lib:0, mod:'rec', enc:50, fijo:0 }, r = f.width / f.height, L = mm ? Math.max(...mm) : 100; let z = null;
    for(const l of mm ? [L] : [L, 70, 50]){ mide(i, r >= 1 ? l : l * r); z = hueco(i.w, i.h); if(z) break; }
    if(z) [i.x, i.y] = z; else { nota('No queda sitio libre: la he puesto encima. Muévela o hazla más pequeña', 4500); dentro(i); } H.push(i); sel = i.id; return i;
  }
  async function anade(fs){
    fs = [...fs].filter(Boolean); if(!fs.length || haciendo) return; if(PR()){ const x = fs.find(f => PR().esEli(f)); if(x) return abreEli(x); } haciendo = true; const t = tapa('⏳ Abriendo…'); apunta(); let mal = 0; await espera(30);
    for(const f of fs){ if(H.length >= TOPE) break; try{ const r = await Foto.leer(f), T = movil() ? 2400 : 3600, k = Math.min(1, T / Math.max(r.w, r.h)), c = lienzo(r.w * k, r.h * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.c, 0, 0, c.width, c.height); r.fin(); if(!V) break; mete(c); }catch(e){ console.warn('Hoja:', e); mal++; } }
    haciendo = false; t.remove(); if(!V) return; if(mal === fs.length) des.pop(); if(mal) nota('No se ha podido abrir ' + (mal === 1 ? 'una foto' : mal + ' fotos') + '. Vale .heic, .jpg y .png', 4500); panel(); pronto();
  }
  function copiar(){ const i = el(); if(!i){ nota('Toca antes la foto que quieres copiar'); return; } clip = { ...i }; try{ navigator.clipboard && navigator.clipboard.writeText('Foto de la hoja · PorHacer3').catch(() => {}); }catch(e){} panel(); nota('⧉ Copiada. Pulsa «Pegar» tantas veces como quieras'); }
  const cabe = () => { const c = clip || el(); return c ? hueco(c.w, c.h) : null; };
  function pegar(){ if(!clip){ nota('Toca una foto y pulsa «Copiar»'); return; } const z = H.length < TOPE && cabe(); if(!z){ nota(`Ya no cabe otra de ${cm(clip.w)} × ${cm(clip.h)} cm en la hoja`, 3500); return; } apunta(); const n = { ...clip, id:uid++, x:z[0], y:z[1] }; H.push(n); sel = n.id; panel(); pronto(); }
  function llenar(){ const b = el() || clip; if(!b){ nota('Toca antes la foto con la que quieres llenar la hoja'); return; } let z, n = 0, y = 0; const era = foto_(); while(H.length < TOPE && (z = hueco(b.w, b.h, y))){ y = z[1]; H.push({ ...b, id:uid++, x:z[0], y:z[1] }); n++; } if(!n){ nota(`Ya no cabe otra de ${cm(b.w)} × ${cm(b.h)} cm`, 3500); return; } des.push(era); pend = true; panel(); pronto(); nota(`✅ ${n === 1 ? 'Ha cabido 1 más' : 'Han cabido ' + n + ' más'}`); }
  function quitar(){ const i = el(); if(!i) return; apunta(); H = H.filter(x => x !== i); sel = null; panel(); pronto(); }

  /* ---------- Dibujar ---------- */
  // f = lienzo de la foto · k = puntos por milímetro
  function trozo(i, f){ const [a, b] = i.g % 2 ? [i.h, i.w] : [i.w, i.h]; if(i.mod === 'est' || !i.lib) return { a, b, s:[0, 0, f.width, f.height] }; const k = Math.max(a / f.width, b / f.height), sw = Math.min(f.width, a / k), sh = Math.min(f.height, b / k); return { a, b, s:[(f.width - sw) * i.enc / 100, (f.height - sh) * i.enc / 100, sw, sh] }; }
  function una(x, i, k, f, ya){ const t = trozo(i, f); x.save(); x.translate((i.x + i.w / 2) * k, (i.y + i.h / 2) * k); x.rotate(i.g * Math.PI / 2); if(ya) x.drawImage(ya, -t.a * k / 2, -t.b * k / 2, t.a * k, t.b * k); else x.drawImage(f, ...t.s, -t.a * k / 2, -t.b * k / 2, t.a * k, t.b * k); x.restore(); }
  const raya = (x, i, k, g) => { x.strokeStyle = '#8a8a8a'; x.lineWidth = g; x.strokeRect(i.x * k, i.y * k, i.w * k, i.h * k); };
  let sucio = 0; const pronto = () => { if(!sucio) sucio = requestAnimationFrame(() => { sucio = 0; pinta(); }); };
  let g = null;   // lo que se está haciendo con el dedo o el ratón
  function pinta(){
    const L = V && q('#fhL'); if(!L) return; const x = L.getContext('2d'), d = vis.dp, s = vis.s, [W, A] = hoja(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, L.width, L.height); x.setTransform(d, 0, 0, d, vis.x * d, vis.y * d); x.imageSmoothingQuality = 'high';
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(3, 4, W * s, A * s); x.fillStyle = '#fff'; x.fillRect(0, 0, W * s, A * s); x.save(); x.beginPath(); x.rect(0, 0, W * s, A * s); x.clip(); x.setLineDash([4, 4]); x.strokeStyle = '#b9c3d6'; x.lineWidth = 1; x.strokeRect(mar() * s, mar() * s, (W - mar() * 2) * s, (A - mar() * 2) * s); x.setLineDash([]);
    H.forEach(i => { const f = IM.get(i.im); una(x, i, s, i.w * s * d > 700 || i.h * s * d > 700 ? f.c : f.m); if(O.linea) raya(x, i, s, .7); }); x.restore();
    if(g && g.guias){ x.strokeStyle = '#e5201c'; x.lineWidth = 1; x.beginPath(); g.guias.forEach(([e, v]) => { if(e === 'x'){ x.moveTo(v * s, 0); x.lineTo(v * s, A * s); } else { x.moveTo(0, v * s); x.lineTo(W * s, v * s); } }); x.stroke(); }
    const i = el(); if(!i) return; const X = i.x * s, Y = i.y * s, w = i.w * s, h = i.h * s; for(const [c, n] of [['#fff', 4], [i.fijo ? '#1d7a40' : '#ff9d00', 2.5]]){ x.strokeStyle = c; x.lineWidth = n; x.strokeRect(X, Y, w, h); }
    if(!i.fijo) for(const [a, b] of ESQ){ x.beginPath(); x.arc(X + w * a, Y + h * b, lim(Math.min(w, h) * .2, 5, 9), 0, 7); x.fillStyle = '#ffb300'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); }
    const t = (i.fijo ? '📌 ' : '') + cm(i.w) + ' × ' + cm(i.h) + ' cm', gr = g && /asa|pelli/.test(g.que); x.font = `900 ${gr ? 19 : 14}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const l = x.measureText(t).width + 18, a = gr ? 32 : 24, cx = lim(X + w / 2, l / 2 + 2 - vis.x, L.width / d - vis.x - l / 2 - 2), abajo = Y + h + a + 12 + vis.y < L.height / d, cy = h > a * 3 && w > l + 24 ? Y + h / 2 : abajo ? Y + h + a / 2 + 11 : Y - a / 2 - 11; x.fillStyle = i.fijo ? '#1d7a40' : 'rgba(20,20,26,.86)'; x.beginPath(); x.roundRect ? x.roundRect(cx - l / 2, cy - a / 2, l, a, 9) : x.rect(cx - l / 2, cy - a / 2, l, a); x.fill(); x.fillStyle = '#fff'; x.fillText(t, cx, cy + 1);
  }
  const ESQ = [[0, 0], [1, 0], [0, 1], [1, 1]];
  function encaja(si){ const z = V && q('#fhZ'); if(!z) return; const w = z.clientWidth, h = z.clientHeight, [W, A] = hoja(); if(w < 20 || h < 20) return; const L = q('#fhL'), d = Math.min(2, devicePixelRatio || 1), era = vis.s <= vis.min * 1.01; vis.dp = d; L.width = Math.round(w * d); L.height = Math.round(h * d); vis.min = Math.min((w - 72) / W, (h - 24) / A); if(!si || era) vis.s = vis.min; sujeta(); pronto(); }
  function sujeta(){ const z = q('#fhZ'), w = z.clientWidth, h = z.clientHeight, [W, A] = hoja(); vis.s = lim(vis.s, vis.min, vis.min * 8); const a = W * vis.s, b = A * vis.s; vis.x = a <= w - 20 ? Math.max(10, Math.min((w - a) / 2, w - a - 54)) : lim(vis.x, w - a - 24, 24); vis.y = b <= h - 20 ? (h - b) / 2 : lim(vis.y, h - b - 24, 24); }
  function acerca(f, cx, cy){ const a = vis.s; vis.s = lim(a * f, vis.min, vis.min * 8); const k = vis.s / a; vis.x = cx - (cx - vis.x) * k; vis.y = cy - (cy - vis.y) * k; sujeta(); pronto(); }

  /* ---------- Dedos y ratón ---------- */
  function toques(L){
    const P = new Map(), en = e => { const r = L.getBoundingClientRect(); return { x:e.clientX - r.left, y:e.clientY - r.top, toca:e.pointerType !== 'mouse' }; }, mm = p => [(p.x - vis.x) / vis.s, (p.y - vis.y) / vis.s], dos = () => { const [a, b] = [...P.values()]; return { d:Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), x:(a.x + b.x) / 2, y:(a.y + b.y) / 2 }; };
    const sobre = p => { const [x, y] = mm(p); for(let n = H.length - 1; n >= 0; n--){ const i = H[n]; if(x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + i.h) return i; } return null; };
    const asa = p => { const i = el(); if(!i || i.fijo) return null; const X = vis.x + i.x * vis.s, Y = vis.y + i.y * vis.s, w = i.w * vis.s, h = i.h * vis.s, R = p.toca ? 24 : 14, en_ = Math.min(R, Math.min(w, h) * .32); let m = null, dm = 1e9; for(const c of ESQ){ const dx = p.x - X - w * c[0], dy = p.y - Y - h * c[1], d = Math.hypot(dx, dy), metido = (c[0] ? dx < 0 : dx > 0) && (c[1] ? dy < 0 : dy > 0); if(d < (metido ? Math.max(9, en_) : R) && d < dm){ m = c; dm = d; } } return m; };
    L.oncontextmenu = e => e.preventDefault();
    L.onpointerdown = e => {
      if(haciendo) return; e.preventDefault(); const f = document.activeElement; if(f && f !== document.body) f.blur(); try{ L.setPointerCapture(e.pointerId); }catch(_){} const p = en(e); P.set(e.pointerId, p);
      if(P.size === 2){ const i = el(), d = dos(), s = i && !i.fijo && d.x > vis.x + i.x * vis.s - 30 && d.x < vis.x + (i.x + i.w) * vis.s + 30 && d.y > vis.y + i.y * vis.s - 30 && d.y < vis.y + (i.y + i.h) * vis.s + 30; if(s && !(g && g.ya)) apunta(); g = s ? { que:'pelliF', i, d, w:i.w, h:i.h, cx:i.x + i.w / 2, cy:i.y + i.h / 2 } : { que:'zoom', d }; pronto(); return; }
      if(P.size > 2) return; const c = asa(p); if(c){ const i = el(); g = { que:'asa', c, i, p, w:i.w, h:i.h, fx:c[0] ? i.x : i.x + i.w, fy:c[1] ? i.y : i.y + i.h, dx:(vis.x + (i.x + i.w * c[0]) * vis.s) - p.x, dy:(vis.y + (i.y + i.h * c[1]) * vis.s) - p.y }; pronto(); return; }
      const i = sobre(p); if(i){ if(sel !== i.id){ sel = i.id; panel(); } g = { que:'mueve', i, p, x:i.x, y:i.y }; } else g = { que:'hoja', p, u:p }; pronto();
    };
    L.onpointermove = e => {
      const p = en(e); if(!P.has(e.pointerId)){ if(e.pointerType === 'mouse'){ const c = asa(p); L.style.cursor = c ? (c[0] === c[1] ? 'nwse-resize' : 'nesw-resize') : sobre(p) ? 'move' : 'default'; } return; } P.set(e.pointerId, p); if(!g) return;
      if(P.size === 2){ const d = dos(); if(g.que === 'zoom'){ vis.x += d.x - g.d.x; vis.y += d.y - g.d.y; acerca(d.d / g.d.d, d.x, d.y); g.d = d; } else if(g.que === 'pelliF'){ const k = d.d / g.d.d, i = g.i; mide(i, Math.round(g.w * k), Math.round(g.h * k)); i.x = g.cx - i.w / 2; i.y = g.cy - i.h / 2; dentro(i); refresca(); pronto(); } return; } if(P.size > 1) return;
      const [W, A] = hoja();
      if(g.que === 'hoja'){ if(Math.hypot(p.x - g.p.x, p.y - g.p.y) > 5) g.ya = true; vis.x += p.x - g.u.x; vis.y += p.y - g.u.y; g.u = p; sujeta(); }
      else if(g.que === 'asa'){ if(!g.ya){ if(Math.hypot(p.x - g.p.x, p.y - g.p.y) < 2) return; g.ya = true; apunta(); } const i = g.i, x = lim((p.x + g.dx - vis.x) / vis.s, 0, W), y = lim((p.y + g.dy - vis.y) / vis.s, 0, A), mw = g.c[0] ? W - g.fx : g.fx, mh = g.c[1] ? A - g.fy : g.fy; let w = Math.max(MIN, g.c[0] ? x - g.fx : g.fx - x), h = Math.max(MIN, g.c[1] ? y - g.fy : g.fy - y);
        // de milímetro en milímetro, para poder clavar la medida
        if(i.lib) mide(i, Math.min(mw, Math.round(w)), Math.min(mh, Math.round(h))); else { const r = forma(i); w = Math.min(Math.max(w, h * r), mw, mh * r); const n = Math.floor(w + .5); mide(i, n > mw || n / r > mh ? w : n); } i.x = g.c[0] ? g.fx : g.fx - i.w; i.y = g.c[1] ? g.fy : g.fy - i.h; dentro(i); refresca(); }
      else if(g.que === 'mueve'){ if(!g.ya){ if(Math.hypot(p.x - g.p.x, p.y - g.p.y) < (p.toca ? 6 : 3)) return; g.ya = true; apunta(); } const i = g.i, tol = 6 / vis.s, s = O.sep, otras = H.filter(z => z !== i); g.guias = [];
        // se engancha a los márgenes, al centro y a las otras fotos
        const im = (v, n, T, e, a, b) => { let m = null; const C = [[mar(), mar()], [T - mar() - n, T - mar()], [(T - n) / 2, T / 2]]; otras.forEach(z => { C.push([z[a], z[a]], [z[a] + z[b] - n, z[a] + z[b]], [z[a] + z[b] + s, z[a] + z[b] + s], [z[a] - s - n, z[a] - s]); }); C.forEach(([t, l]) => { const d = Math.abs(v - t); if(d < tol && (!m || d < m[0])) m = [d, t, l]; }); if(m){ g.guias.push([e, m[2]]); return m[1]; } return Math.round(v * 2) / 2; };
        i.x = im(g.x + (p.x - g.p.x) / vis.s, i.w, W, 'x', 'x', 'w'); i.y = im(g.y + (p.y - g.p.y) / vis.s, i.h, A, 'y', 'y', 'h'); dentro(i); }
      pronto();
    };
    const fin = e => { if(!P.delete(e.pointerId)) return; if(g && g.que === 'hoja' && !g.ya && e.type === 'pointerup' && sel != null){ sel = null; panel(); } else if(g && g.que !== 'hoja') refresca(); g = P.size === 1 ? { que:'nada' } : null; pronto(); };
    L.onpointerup = fin; L.onpointercancel = fin;
    L.onwheel = e => { e.preventDefault(); const p = en(e); acerca(Math.exp(-lim(e.deltaY, -120, 120) * (e.ctrlKey ? .01 : .003)), p.x, p.y); };
  }

  /* ---------- Pantalla ---------- */
  const CSS = `#fhV{position:fixed;inset:0;z-index:390;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding-top:calc(env(safe-area-inset-top) + 8px)}#fhV *{box-sizing:border-box}#fhV button,#fhV input{font-family:inherit}
#fhV .t{display:flex;align-items:center;gap:10px;padding:0 12px 8px;flex:none}#fhV h2{flex:1;margin:0;font-size:21px;font-weight:900;color:var(--dark,#333)}
#fhV .c{flex:1;min-height:0;display:flex;flex-direction:column;width:100%;max-width:760px;margin:0 auto;padding:0 12px}#fhZ{flex:1;min-height:0;min-width:0;position:relative;border-radius:16px;overflow:hidden;background:#74747c}#fhL{position:absolute;inset:0;width:100%;height:100%;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#fhV .zo{position:absolute;right:7px;bottom:7px;display:flex;flex-direction:column;gap:6px}#fhV .zo button{width:38px;height:38px;border-radius:12px;border:0;background:rgba(255,255,255,.93);color:#222;font-weight:900;font-size:17px;box-shadow:0 1px 5px rgba(0,0,0,.35)}
#fhQ{flex:none;height:min(44vh,390px);height:min(44dvh,390px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:9px 1px 14px}
#fhV .b{display:flex;align-items:center;justify-content:center;gap:5px;min-height:46px;min-width:0;padding:5px 7px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:14px;font-weight:800;line-height:1.15;box-shadow:0 3px 0 rgba(0,0,0,.12)}#fhV .b:active{transform:translateY(3px);box-shadow:none}#fhV .b:disabled{opacity:.4}#fhV .b.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}#fhV .b.fi{background:#1d7a40;border-color:transparent;color:#fff}#fhV .an{width:100%;font-size:16px;min-height:50px}
#fhV .g2,#fhV .g3,#fhV .g4{display:grid;gap:7px;margin-top:8px}#fhV .g2{grid-template-columns:1fr 1fr}#fhV .g3{grid-template-columns:repeat(3,1fr)}
#fhV h4{margin:13px 0 6px;font-size:14px;font-weight:900;color:var(--dark,#333)}#fhV .s{background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);border-radius:18px;padding:12px 13px;margin-top:10px}#fhV .s h4:first-child{margin-top:0}
#fhV .me{display:flex;align-items:flex-end;gap:9px}#fhV .me label{flex:1;min-width:0;font-size:13px;font-weight:800}#fhV .me input{display:block;width:100%;margin-top:3px;padding:9px;font-size:19px;font-weight:900;border-radius:12px;border:1.5px solid var(--line,#bbb);background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#fhV .me input:disabled{opacity:.55}#fhV .me button{flex:none;width:48px;height:46px;border-radius:12px;border:2px solid var(--line,#ccc);background:var(--bg,#eee);font-size:18px}#fhV .me button:disabled{opacity:.45}
#fhV .o{display:flex;flex-wrap:wrap;gap:7px}#fhV .o button{flex:1 0 auto;min-height:42px;padding:4px 10px;border-radius:12px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);font-size:13.5px;font-weight:800;color:var(--ink,#222)}#fhV .o .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}#fhV .o button:disabled{opacity:.45}
#fhV .p{margin:9px 2px 0;font-size:13.5px;line-height:1.4;font-weight:600;color:var(--ink2,#66666c)}#fhAv:empty{display:none}#fhAv{margin-top:9px;padding:9px 11px;border-radius:12px;background:#fff1c9;color:#3a2c00;font-size:13.5px;font-weight:700;line-height:1.35}
#fhV input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:36px;margin:4px 0 0;background:linear-gradient(var(--dark,#444),var(--dark,#444)) center/100% 7px no-repeat;border-radius:4px;opacity:1}#fhV input[type=range]:disabled{opacity:.35}#fhV input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)}#fhV input[type=range]::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff}
#fhV .pie{flex:none;display:flex;gap:9px;padding:9px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#fhV .pie>*{flex:1}#fhV .pie .pri{flex:1.5}
#fhV .ve{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:center;justify-content:center}#fhV .ve>p{background:var(--card,#fff);padding:20px 26px;border-radius:18px;font-size:17px;font-weight:800}#fhV .vg{background:var(--card,#fff);width:calc(100% - 24px);max-width:460px;border-radius:22px;padding:18px 16px;display:flex;flex-direction:column;gap:11px}#fhV .vg h3{margin:0;font-size:20px;font-weight:900}#fhV .vg p{margin:0;font-size:14.5px;line-height:1.4;font-weight:600}#fhV .vg label{font-size:13px;font-weight:800}#fhV .vg input{display:block;width:100%;margin-top:4px;padding:11px;font-size:17px;border-radius:12px;border:1.5px solid var(--line,#bbb);background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}
@media(min-width:900px),(orientation:landscape) and (max-height:520px){#fhV .c{flex-direction:row;gap:14px;max-width:1500px;padding-bottom:10px}#fhQ{width:min(392px,48%);height:auto;padding-top:0}#fhV .pie{justify-content:flex-end}#fhV .pie>*,#fhV .pie .pri{flex:0 0 200px}}`;
  const tapa = t => { const d = document.createElement('div'); d.className = 've'; d.innerHTML = '<p>' + t + '</p>'; V.appendChild(d); return d; };
  const op = (k, v0, l, no) => `<div class="o">${l.map(([v, t]) => `<button data-h="${k}" data-v="${v}" class="${String(v0) === String(v) ? 'on' : ''}"${no ? ' disabled' : ''}>${t}</button>`).join('')}</div>`;
  const grande = i => { const [W, A] = hoja(); return i.lib ? W : Math.min(W, A * forma(i)); };
  // lo que conviene saber de la foto elegida
  function avisos(){ const i = el(), a = [], [W, A] = hoja(), e = .2; if(!i) return ''; const f = IM.get(i.im).c, t = trozo(i, f), pp = Math.min(t.s[2] / t.a, t.s[3] / t.b) * 25.4; if(pp < 120) a.push('A este tamaño puede salir borrosa: la foto es pequeña.'); if(H.some(z => z !== i && i.x < z.x + z.w - e && i.x + i.w > z.x + e && i.y < z.y + z.h - e && i.y + i.h > z.y + e)) a.push('Está montada encima de otra foto.'); if(i.x < mar() - e || i.y < mar() - e || i.x + i.w > W - mar() + e || i.y + i.h > A - mar() + e) a.push('Pasa de la línea de puntos: muchas impresoras no llegan al borde del papel.'); return a.map(t => '⚠️ ' + t).join('<br>'); }
  function panel(){
    if(!V) return; const Q = q('#fhQ'), i = el(), y = Q.scrollTop, c = clip, no = i && i.fijo, chip = (w, h) => i && Math.abs(i.w - w) < .3 && Math.abs(i.h - h) < .3;
    const cab = q('h2'); if(cab) cab.textContent = '🖨 Imprimir en ' + pap().t.replace('Foto ', ''); let h = `<h4 style="margin-top:0">Tamaño del papel</h4>${op('pap', O.pap, Object.entries(PAP).map(([k, p]) => [k, p.t.replace('DIN ', '')]))}<div style="height:9px"></div><button class="b an${H.length ? '' : ' pri'}" data-h="mas">＋ Añadir fotos</button>`;
    if(H.length) h += `<div class="g3"><button class="b" data-h="copia"${i ? '' : ' disabled'}>⧉ Copiar</button><button class="b" data-h="pega"${c ? '' : ' disabled'}>📋 Pegar</button><button class="b" data-h="llena"${i || c ? '' : ' disabled'}>▦ Llenar la hoja</button></div>`;
    if(i){ const r = forma(i), corta = i.lib && Math.abs(i.w / i.h / r - 1) > .005;
      h += `<div class="s"><h4>Medida en centímetros</h4><div class="me"><label>Ancho<input type="text" inputmode="decimal" autocomplete="off" data-m="w" value="${cm(i.w)}"${no ? ' disabled' : ''}></label><button data-h="junto" aria-label="${i.lib ? 'Medida libre. Volver a la forma de la foto' : 'Sigue la forma de la foto. Poner ancho y alto por separado'}"${no ? ' disabled' : ''}>${i.lib ? '🔓' : '🔒'}</button><label>Alto<input type="text" inputmode="decimal" autocomplete="off" data-m="h" value="${cm(i.h)}"${no ? ' disabled' : ''}></label></div>
        <input type="range" data-m="t" min="${MIN}" max="${Math.round(grande(i))}" step="1" value="${Math.round(i.w)}" aria-label="Más grande o más pequeña"${no ? ' disabled' : ''}>
        <button class="b an${no ? ' fi' : ''}" data-h="fija">${no ? '📌 Tamaño fijado · tocar para soltarlo' : '📌 Fijar este tamaño'}</button><div id="fhAv">${avisos()}</div>
        ${no ? '' : `<h4>Medidas hechas</h4><div class="o">${CHIPS.map(([t, a, b, fi], n) => { if(!fi && r < 1) [a, b] = [b, a]; if(!cabeP(a, b)) return ''; return `<button data-h="chip" data-v="${n}" class="${chip(a, b) ? 'on' : ''}">${t}</button>`; }).join('')}<button data-h="todo">Toda la hoja</button></div>`}
        ${corta && !no ? `<h4>La foto no tiene esa forma</h4>${op('mod', i.mod, [['rec', 'Recortar lo que sobra'], ['est', 'Estirarla']])}${i.mod === 'rec' ? `<label class="p" style="display:block">Qué parte se ve<input type="range" data-m="enc" min="0" max="100" value="${i.enc}"></label>` : ''}` : ''}</div>
        <div class="g2"><button class="b" data-h="gira">↻ Girar</button><button class="b" data-h="quita">🗑 Quitar</button></div>`; }
    else h += `<p class="p">${H.length ? 'Toca una foto de la hoja para cambiar su medida, copiarla o quitarla.' : 'Pon una foto, dale la medida que quieras y cópiala tantas veces como quepa en la hoja.'}</p>`; if(!H.length && PR()) h += '<button class="b an" data-h="abre" style="margin-top:9px">📂 Abrir una hoja guardada (.eliF)</button>';
    h += `<div class="s"><h4>La hoja</h4>${op('hz', O.hz, [[0, '▯ Vertical'], [1, '▭ Horizontal']])}<h4>Separación entre las fotos</h4>${op('sep', O.sep, [[0, 'Nada'], [2, '2 mm'], [5, '5 mm'], [10, '1 cm']])}<h4>Raya fina para recortar</h4>${op('linea', O.linea, [[0, 'Sin raya'], [1, 'Con raya']])}${H.length ? `<div class="g2"${PR() ? '' : ' style="grid-template-columns:1fr"'}>${PR() ? '<button class="b" data-h="abre">📂 Abrir otra hoja</button>' : ''}<button class="b" data-h="vacia">🧹 Vaciar la hoja</button></div>` : ''}</div>`;
    Q.innerHTML = h; Q.scrollTop = y; botones();
  }
  const cabeP = (a, b) => { const [W, A] = hoja(); return a <= W + .1 && b <= A + .1; };   // medidas que caben en este papel
  const botones = () => { q('[data-h="deshacer"]').disabled = !des.length; q('[data-h="imprime"]').disabled = !H.length; if(q('[data-h="guarda"]')) q('[data-h="guarda"]').disabled = !H.length; };
  // pone al día los números sin rehacer el panel (mientras se arrastra o se escribe)
  function refresca(){ const i = el(); if(!V || !i) return; const f = document.activeElement; [['w', i.w], ['h', i.h]].forEach(([k, v]) => { const u = q(`[data-m="${k}"]`); if(u && u !== f) u.value = cm(v); }); const t = q('[data-m="t"]'); if(t && t !== f) t.value = Math.round(i.w); if(q('#fhAv')) q('#fhAv').innerHTML = avisos(); V.querySelectorAll('[data-h="chip"]').forEach(b => { let [, a, c, fi] = CHIPS[b.dataset.v]; if(!fi && forma(i) < 1) [a, c] = [c, a]; b.classList.toggle('on', Math.abs(i.w - a) < .3 && Math.abs(i.h - c) < .3); }); botones(); }
  function hazlo(k, v){
    if(haciendo) return; const i = el();
    if(k === 'mas') q('#fhIn').click(); else if(k === 'abre') q('#fhEl').click(); else if(k === 'guarda') guarda(); else if(k === 'copia') copiar(); else if(k === 'pega') pegar(); else if(k === 'llena') llenar(); else if(k === 'quita') quitar(); else if(k === 'deshacer') deshacer(); else if(k === 'imprime') imprime(); else if(k === 'sale') cierra();
    else if(k === 'z+' || k === 'z-'){ const z = q('#fhZ'); acerca(k === 'z+' ? 1.5 : 1 / 1.5, z.clientWidth / 2, z.clientHeight / 2); } else if(k === 'z0') encaja();
    else if(k === 'pap'){ if(v === O.pap || !PAP[v]) return; apunta(); O.pap = v; if(!H.length) O.hz = /f15|a6/.test(v) ? 1 : 0; guardaO(); recoloca(); panel(); encaja(); } else if(k === 'hz'){ if(+v === O.hz) return; apunta(); O.hz = +v; guardaO(); recoloca(); panel(); encaja(); } else if(k === 'sep' || k === 'linea'){ O[k] = +v; guardaO(); panel(); pronto(); }
    else if(k === 'vacia'){ apunta(); H = []; sel = null; clip = null; panel(); pronto(); nota('Hoja vacía. Con «Deshacer» vuelve todo'); }
    else if(!i) return; else if(k === 'fija'){ apunta(); i.fijo = i.fijo ? 0 : 1; panel(); pronto(); }
    else if(k === 'gira'){ apunta(); const cx = i.x + i.w / 2, cy = i.y + i.h / 2, [W, A] = hoja(); const m = mar() - .1, bien = i.x >= m && i.y >= m && i.x + i.w <= W - m && i.y + i.h <= A - m; i.g = (i.g + 1) % 4; [i.w, i.h] = [i.h, i.w]; const z = Math.min(1, W / i.w, A / i.h); i.w *= z; i.h *= z; if(z < 1) i.fijo = 0; i.x = cx - i.w / 2; i.y = cy - i.h / 2; dentro(i); if(bien){ const M = mar(); if(i.w <= W - M * 2) i.x = lim(i.x, M, W - M - i.w); if(i.h <= A - M * 2) i.y = lim(i.y, M, A - M - i.h); } panel(); pronto(); }
    else if(i.fijo) return; else if(k === 'junto'){ apunta(); i.lib = i.lib ? 0 : 1; if(!i.lib) mide(i, i.w, i.h); dentro(i); panel(); pronto(); if(i.lib) nota('🔓 Ahora puedes poner el ancho y el alto que quieras'); }
    else if(k === 'mod'){ apunta(); i.mod = v; panel(); pronto(); }
    else if(k === 'chip'){ let [, a, b, fi] = CHIPS[v]; if(!fi && forma(i) < 1) [a, b] = [b, a]; apunta(); i.lib = 1; mide(i, a, b); suSitio(i); panel(); pronto(); }
    else if(k === 'todo'){ apunta(); const [W, A] = hoja(); i.lib = 1; mide(i, W, A); i.x = i.y = 0; panel(); pronto(); }
  }
  // al cambiar de medida de golpe: si ahora pisa a otra foto o se sale, se busca otro sitio
  function suSitio(i){ dentro(i); const [W, A] = hoja(), e = .2, o = H.filter(z => z !== i), choca = o.some(z => i.x < z.x + z.w - e && i.x + i.w > z.x + e && i.y < z.y + z.h - e && i.y + i.h > z.y + e); if(!choca && i.x >= Math.min(mar(), (W - i.w) / 2) - e && i.y >= Math.min(mar(), (A - i.h) / 2) - e && i.x + i.w <= W - mar() + e && i.y + i.h <= A - mar() + e) return; const t = H; H = o; const z = hueco(i.w, i.h); H = t; if(z) [i.x, i.y] = z; }
  // al girar la hoja: las que se salen se ponen en un hueco
  function recoloca(){ const [W, A] = hoja(), l = H; H = l.filter(i => i.x + i.w <= W + .1 && i.y + i.h <= A + .1); let mal = 0; l.filter(i => !H.includes(i)).forEach(i => { const k = Math.min(1, W / i.w, A / i.h); if(k < 1){ i.w *= k; i.h *= k; i.fijo = 0; } const z = hueco(i.w, i.h); if(z) [i.x, i.y] = z; else { dentro(i); mal++; } H.push(i); });
    if(mal){ const t = H; H = []; const n = []; for(const i of l){ const z = hueco(i.w, i.h); if(!z) break; const c = { ...i, x:z[0], y:z[1] }; n.push(c); H.push(c); } if(n.length === l.length) mal = 0; else H = t; }   // si poniéndolas todas otra vez caben, mejor
    if(mal) nota(mal === 1 ? 'Una foto no cabe en su sitio y ha quedado encima de otra' : mal + ' fotos no caben y han quedado encima de otras', 4500); }
  function escribe(e){ const u = e.target, k = u.dataset.m, i = el(); if(!k || !i || (i.fijo && k !== 'enc')) return; if(k === 'enc'){ apunta('enc' + i.id); i.enc = +u.value; pronto(); return; }
    const n = k === 't' ? +u.value : parseFloat(String(u.value).replace(',', '.')) * 10; if(!(n >= MIN)) return; apunta(k + i.id); if(k === 't'){ const z = n / i.w; mide(i, n, i.h * z); } else if(k === 'w') mide(i, n, i.h, 'w'); else mide(i, i.w, n, 'h'); dentro(i); refresca(); pronto(); }

  /* ---------- Guardar la hoja para seguir otro día (.eliF) ---------- */
  const conHueco = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for(let i = 3; i < d.length; i += 4) if(d[i] < 250) return true; return false; };
  async function reune(nom){
    const usa = [...new Set(H.map(i => i.im))], arch = {}; for(const [n, id] of usa.entries()){ const f = IM.get(id); if(!f.b){ const p = conHueco(f.m); f.b = await new Promise((ok, mal) => f.c.toBlob(b => b ? ok(b) : mal(new Error('foto')), p ? 'image/png' : 'image/jpeg', .95)); } arch['f' + n] = f.b; }
    const [W, A] = hoja(), k = 280 / Math.max(W, A), c = lienzo(W * k, A * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); H.forEach(i => una(x, i, k, IM.get(i.im).m));
    return { tipo:'hoja', nom, mini:PR().mini(c), datos:{ v:1, pap:O.pap, hz:O.hz, sep:O.sep, linea:O.linea, n:usa.length, H:H.map(i => ({ ...i, im:usa.indexOf(i.im) })) }, arch };
  }
  // true = guardada; false = se ha cerrado sin guardar
  async function guarda(){
    if(haciendo || !H.length || !PR()) return false; haciendo = true; const t = tapa('💾 Preparando la hoja…'); await espera(30); let b = null, nom = nomH || 'Hoja de fotos'; try{ b = PR().empaqueta(await reune(nom)); }catch(e){ console.warn('Hoja:', e); } haciendo = false; t.remove(); if(!V) return false; if(!b){ nota('No se ha podido preparar. Prueba otra vez', 4000); return false; }
    HojaFotos._eli = b; const estaba = JSON.stringify([H, O]), kb = b.size > 1048576 ? (b.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b.size / 1024)) + ' KB', d = document.createElement('div'); d.className = 've'; d.innerHTML = `<div class="vg"><h3>💾 Guardar la hoja</h3><p>Para seguir otro día: al abrirla podrás quitar fotos, moverlas, copiarlas y cambiar sus tamaños.</p><label>Nombre<input type="text" maxlength="80" autocomplete="off" value="${e_(nom)}"></label><p>Es un archivo <b>.eliF</b> y ocupa <b>${kb}</b>. Solo se abre con PorHacer3.${movil() ? ' Al pulsar Guardar, elige «Guardar en Archivos».' : ''}</p><div class="g2"><button class="b" data-no>Cerrar</button><button class="b pri" data-ok>💾 Guardar</button></div></div>`; V.appendChild(d);
    return new Promise(ok => { const fin = si => { d.remove(); ok(si); }; d._fin = fin; d.onclick = async e => { const z = e.target.closest('button'); if(!z) return; e.stopPropagation(); if('no' in z.dataset){ fin(false); return; } const n = PR().limpio(d.querySelector('input').value) || nom; if(await PR().guardaArchivo(b, n + '.eliF')){ nomH = n; if(estaba === JSON.stringify([H, O])) pend = false; fin(true); } }; });
  }
  // pone la hoja guardada en lugar de la que hay; con «Deshacer» vuelve la de antes
  async function abreEli(f){
    if(haciendo || !V || !PR()) return; haciendo = true; const t = tapa('⏳ Abriendo la hoja…'); await espera(30);
    try{ const { ficha, datos:d, arch } = await PR().desempaqueta(f, 'hoja'), N = []; for(let n = 0; n < d.n; n++){ const b = arch['f' + n], u = URL.createObjectURL(b), i = new Image(); i.src = u; try{ await i.decode(); const c = lienzo(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); const p = Math.min(1, 640 / Math.max(c.width, c.height)), id = uid++; IM.set(id, { c, m:reduce(c, c.width * p, c.height * p), b }); N.push(id); } finally{ URL.revokeObjectURL(u); } }
      if(V){ const habia = H.length; apunta(); H = d.H.map(i => ({ ...i, id:uid++, im:N[i.im] })); O.pap = PAP[d.pap] ? d.pap : 'a4'; O.hz = d.hz ? 1 : 0; O.sep = +d.sep || 0; O.linea = d.linea ? 1 : 0; guardaO(); sel = null; clip = null; nomH = ficha.nom || ''; pend = false; if(habia) nota('Hoja abierta. Con «Deshacer» vuelve la que tenías', 3800); } }
    catch(e){ console.warn('Hoja:', e); nota(e && e.claro || 'No se ha podido abrir. Puede que el archivo no esté entero', 5000); } haciendo = false; t.remove(); if(V){ panel(); encaja(); pronto(); }
  }

  /* ---------- Imprimir o PDF ---------- */
  function monta(){
    const [W, A] = hoja(), k = PPP / 25.4, c = lienzo(W * k, A * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; let u = '', m = null;
    // las copias iguales se preparan una sola vez
    const cl = i => [i.im, i.w.toFixed(2), i.h.toFixed(2), i.g % 2, i.lib, i.mod, i.enc].join(); const orden = H.map((i, n) => [i, n]);
    orden.forEach(([i]) => { const f = IM.get(i.im).c, t = trozo(i, f), z = cl(i); if(z !== u){ if(m && m !== f) m.width = m.height = 1; m = reduce(f, t.a * k, t.b * k, ...t.s); u = z; } una(x, i, k, f, m); if(O.linea) raya(x, i, k, 1.5); }); if(m) m.width = m.height = 1; return c;
  }
  async function imprime(){
    if(haciendo || !H.length) return; haciendo = true; const t = tapa('🖨 Preparando la hoja…'); await espera(40);
    try{ if(!window.jspdf) await cargarScript('jspdf.min.js'); const c = monta(), j = c.toDataURL('image/jpeg', .94); c.width = c.height = 1; if(j.length < 2000) throw new Error('lienzo'); const { jsPDF } = window.jspdf, d = new jsPDF({ unit:'mm', format:pap().m, orientation:O.hz ? 'landscape' : 'portrait', compress:true }), [W, A] = hoja(); d.addImage(j, 'JPEG', 0, 0, W, A); try{ d.viewerPreferences({ PrintScaling:'None' }); }catch(e){}
      if(V){ const b = d.output('blob'); verPdf([j], b, `Fotos ${pap().n}.pdf`, { imprimir:true, horizontal:!!O.hz, medida:pap().m, papel:pap().c, pista:esWebKit() && !movil() ? `En la impresora: papel <b>${papI()}</b>, orientación <b>Vertical</b>, <b>100 %</b> y <b>sin cabeceras ni pies de página</b>${O.hz ? '. La hoja saldrá girada: es normal' : ''}` : `En la impresora elige papel <b>${papI()}</b> y <b>Tamaño real</b> o <b>100 %</b>` }); HojaFotos._ultimo = b; } }
    catch(e){ console.warn('Hoja:', e); nota('No se ha podido preparar la hoja en este aparato', 4500); } haciendo = false; t.remove();
  }

  /* ---------- Entrar y salir ---------- */
  const papI = () => ({ a4:'A4', a5:'A5', a6:'A6', f15:'10 × 15 cm' })[O.pap] || 'A4';
  // una foto o un lienzo con su medida, y la hoja vacía: si mide justo como un papel, ese; si no cabe en el que hay, el primero en el que quepa
  function paraEsta(M){
    const g = Math.max(...M), p = Math.min(...M), justo = Object.keys(PAP).find(k => Math.abs(PAP[k].m[0] - p) < 1 && Math.abs(PAP[k].m[1] - g) < 1), cabe = k => p <= PAP[k].m[0] + .5 && g <= PAP[k].m[1] + .5; if(justo) O.pap = justo; else if(!cabe(O.pap)) O.pap = ['f15', 'a6', 'a5', 'a4'].find(cabe) || 'a4';
    const [W, A] = hoja(); if(M[0] > W + .5 || M[1] > A + .5 || justo) O.hz = M[0] > M[1] ? 1 : 0; guardaO();
  }
  // f = la foto que hay abierta en Foto: { c, k (cuál es), mm }. Si ya está puesta, no se repite
  function abrir(f){
    if(V) return; V = document.createElement('div'); V.id = 'fhV'; V.innerHTML = `<style>${CSS}</style><div class="t"><h2>🖨 Imprimir</h2><button class="b" data-h="sale" aria-label="Volver a Foto">✕ Volver</button></div><div class="c"><div id="fhZ"><canvas id="fhL"></canvas><div class="zo"><button data-h="z+" aria-label="Acercar">＋</button><button data-h="z0" aria-label="Ver la hoja entera">⤢</button><button data-h="z-" aria-label="Alejar">－</button></div></div><div id="fhQ"></div></div><div class="pie"><button class="b" data-h="deshacer">↶ Deshacer</button>${PR() ? '<button class="b" data-h="guarda">💾 Guardar</button>' : ''}<button class="b pri" data-h="imprime">🖨 Imprimir o PDF</button></div><input type="file" id="fhIn" accept="image/*,.heic,.heif" multiple hidden><input type="file" id="fhEl" hidden>`;
    document.body.appendChild(V); V.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if(b && !b.disabled) hazlo(b.dataset.h, b.dataset.v); }); V.addEventListener('input', escribe); V.addEventListener('focusin', e => { if(e.target.type === 'text') setTimeout(() => { try{ e.target.select(); }catch(_){} }, 0); });
    V.addEventListener('change', e => { des.forEach(d => { d.clase = null; }); if(e.target.dataset.m) panel(); }); V.addEventListener('dragover', e => e.preventDefault()); V.addEventListener('drop', e => { e.preventDefault(); anade(e.dataTransfer.files); }); q('#fhIn').onchange = e => { const l = [...e.target.files]; e.target.value = ''; anade(l); }; q('#fhEl').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if(f) abreEli(f); };
    tecla = e => { if(document.querySelector('.vpd')) return; const vg = q('.ve [data-no]'); if(vg){ if(e.key === 'Escape'){ vg.click(); e.preventDefault(); } else if(e.key === 'Enter' && e.target.tagName === 'INPUT'){ q('.ve [data-ok]').click(); e.preventDefault(); } e.stopPropagation(); return; } const txt = e.target && e.target.type === 'text' && e.target.tagName === 'INPUT', m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if(e.key === 'Escape'){ if(txt) e.target.blur(); else cierra(); } else if(txt){ if(e.key === 'Enter') e.target.blur(); return; } else if(m && k === 'c') copiar(); else if(m && k === 'v'){ clearTimeout(_tp); _tp = setTimeout(pegar, 90); return; } else if(m && k === 'z') deshacer(); else if(m && k === 'p') imprime(); else if(e.key === 'Delete' || e.key === 'Backspace') quitar();
      else if(/^Arrow/.test(e.key) && el() && !(e.target && e.target.type === 'range')){ const i = el(); apunta('flecha' + i.id); i.x += e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; i.y += e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; dentro(i); refresca(); pronto(); } else return; e.preventDefault(); e.stopPropagation(); };
    // ⌘V: si lo último copiado es una imagen de otro sitio, se añade; si no, se pega la foto de la hoja
    pega = e => { if(e.target && e.target.type === 'text') return; const f = [...(e.clipboardData && e.clipboardData.files || [])].filter(f => /^image\//.test(f.type)); clearTimeout(_tp); e.preventDefault(); if(f.length) anade(f); else pegar(); };
    addEventListener('keydown', tecla, true); document.addEventListener('paste', pega);
    if(f && f.k !== clave){ clave = f.k; const era = foto_(), p = pend, M = f.mm; if(M && !H.length) paraEsta(M); mete(f.c, M); if(M && Math.max(...M) > Math.max(...hoja()) + .5) nota('Es más grande que un ' + pap().t + ': la he encogido para que quepa', 4500); if(H.length > 1){ des.push(era); pend = true; } else pend = p; } toques(q('#fhL')); new ResizeObserver(() => { if(V) encaja(true); }).observe(q('#fhZ')); panel(); encaja();
  }
  function cierra(){ if(!V || haciendo) return; removeEventListener('keydown', tecla, true); document.removeEventListener('paste', pega); clearTimeout(_tp); const x = V, vg = q('.ve [data-ok]') && q('.ve'); V = null; g = null; x.remove(); if(vg && vg._fin) vg._fin(false); }
  function vacia(){ haciendo = false; cierra(); IM.forEach(f => { f.c.width = f.c.height = f.m.width = f.m.height = 1; }); IM.clear(); H = []; des = []; sel = null; clip = null; clave = ''; nomH = ''; pend = false; }
  return { abrir, guarda, abreEli, cierra, vacia, hazlo, anade, monta, get abierto(){ return !!V; }, get pendiente(){ return pend && H.length > 0; }, get _H(){ return H; }, _vis:vis, _O:O };
})();
