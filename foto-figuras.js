/* PorHacer3 · V27 · foto-figuras.js — flechas y figuras del botón «Foto» (módulo independiente: solo sabe dibujarlas y cambiarlas de forma; los botones están en foto-editor.js).
   Una figura va en F.tit, junto a los títulos: así se deshace, se recorta, se gira y se guarda en el .eliF igual que ellos. t.fig dice cuál es.
   { fig, x, y (centro, de 0 a 1), tam (ancho, en % del lado corto de la foto), pr (alto / ancho; en las líneas, cuánto se curva), giro, esp (del revés),
     rel (color de dentro, '' = transparente), rop (opacidad de dentro), bor (color del borde o de la línea, '' = sin), gro (grosor), ray ('' seguida, 'r' rayas, 'p' puntos), pta (tamaño de la punta, %), luz ('sombra' o ''), op } */
const FotoFig = (() => {
  // [clave, nombre, tipo, alto/ancho]. Tipo: 'l' línea con dos extremos · 'a' trazo abierto dentro de una caja · 'c' cerrada, con dentro y borde
  const GR = [
    ['Flechas', [['flecha', 'Flecha', 'l', 0], ['doble', 'Dos puntas', 'l', 0], ['curva', 'Curva', 'l', -.28], ['curva2', 'Curva doble', 'l', -.28], ['abierta', 'Punta abierta', 'l', 0], ['punto', 'Con punto', 'l', 0], ['codo', 'En ángulo', 'a', .6], ['vuelta', 'En círculo', 'a', 1], ['bloque', 'Gruesa', 'c', .55], ['bloque2', 'Gruesa doble', 'c', .45], ['gorda', 'Gruesa curva', 'c', .8], ['chevron', 'Ángulo', 'c', .9], ['senal', 'Señal', 'c', .5], ['linea', 'Línea', 'l', 0]]],
    ['Figuras', [['cuadrado', 'Cuadrado', 'c', 1], ['rect', 'Rectángulo', 'c', .6], ['redon', 'Redondeado', 'c', .6], ['circulo', 'Círculo', 'c', 1], ['ovalo', 'Óvalo', 'c', .6], ['triangulo', 'Triángulo', 'c', .87], ['trirec', 'Triángulo recto', 'c', .8], ['rombo', 'Rombo', 'c', 1], ['penta', 'Pentágono', 'c', .95], ['hexa', 'Hexágono', 'c', .87], ['octo', 'Octógono', 'c', 1], ['trape', 'Trapecio', 'c', .6], ['paral', 'Paralelogramo', 'c', .55], ['semi', 'Medio círculo', 'c', .5], ['anillo', 'Anillo', 'c', 1]]],
    ['Símbolos', [['estrella', 'Estrella', 'c', .95], ['estrella4', 'Brillo', 'c', 1], ['sello', 'Sello', 'c', 1], ['corazon', 'Corazón', 'c', .9], ['bocadillo', 'Bocadillo', 'c', .72], ['globo', 'Globo', 'c', .8], ['nube', 'Nube', 'c', .62], ['luna', 'Luna', 'c', 1.2], ['gota', 'Gota', 'c', 1.35], ['rayo', 'Rayo', 'c', 1.4], ['cruz', 'Cruz', 'c', 1], ['aspa', 'Aspa', 'c', 1], ['bien', 'Bien', 'c', .75]]]
  ], T = {}; GR.forEach(g => g[1].forEach(([k, n, t, p]) => { T[k] = { n, t, p }; })); T.foto = { n:'Foto', t:'c', p:1 };   // las fotos de las capas (V28) se mueven igual, pero las dibuja foto-editor.js
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), PI = Math.PI, U = (W, H) => Math.min(W, H), tipo = t => (T[t.fig] || T.rect).t;
  const nueva = (k, o) => ({ fig:k, texto:'', x:.5, y:.5, tam:T[k].t === 'l' ? 46 : 40, pr:T[k].p, giro:0, op:100, rel:'', rop:100, bor:'#e5201c', gro:8, ray:'', pta:100, luz:'', ...o });
  const medidas = (t, W, H) => { const u = U(W, H), w = u * t.tam / 100; return { u, w, h:w * Math.abs(t.pr), g:t.bor || tipo(t) !== 'c' ? Math.max(u * .0008, u * t.gro / 400) : 0 }; };
  // el dibujo de cada figura cerrada, en una caja de w × h con el centro en 0,0
  const pol = (x, l) => { l.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)); x.closePath(); }, reg = (n, a0) => Array.from({ length:n }, (_, i) => { const a = a0 + i * 2 * PI / n; return [Math.cos(a), Math.sin(a)]; }), encaja = (l, w, h) => { const X = l.map(p => p[0]), Y = l.map(p => p[1]), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y); return l.map(([x, y]) => [((x - a) / (b - a) - .5) * w, ((y - c) / (d - c) - .5) * h]); };
  const pic = (n, r, a0, w, h) => encaja(Array.from({ length:n * 2 }, (_, i) => { const a = a0 + i * PI / n, k = i % 2 ? r : 1; return [Math.cos(a) * k, Math.sin(a) * k]; }), w, h);
  function camino(x, k, w, h){
    const a = w / 2, b = h / 2, p = l => pol(x, l.map(([X, Y]) => [X * a, Y * b])), m = Math.min(w, h); x.beginPath();
    if(k === 'rect' || k === 'cuadrado') x.rect(-a, -b, w, h);
    else if(k === 'redon'){ const r = m * .22; x.moveTo(-a + r, -b); x.arcTo(a, -b, a, b, r); x.arcTo(a, b, -a, b, r); x.arcTo(-a, b, -a, -b, r); x.arcTo(-a, -b, a, -b, r); x.closePath(); }
    else if(k === 'circulo' || k === 'ovalo'){ x.ellipse(0, 0, a, b, 0, 0, PI * 2); x.closePath(); }
    else if(k === 'anillo'){ x.ellipse(0, 0, a, b, 0, 0, PI * 2); x.closePath(); x.moveTo(a * .56, 0); x.ellipse(0, 0, a * .56, b * .56, 0, 0, PI * 2, true); x.closePath(); }
    else if(k === 'semi'){ x.ellipse(0, b, a, h, 0, PI, PI * 2); x.closePath(); }
    else if(k === 'triangulo') p([[0, -1], [1, 1], [-1, 1]]); else if(k === 'trirec') p([[-1, -1], [1, 1], [-1, 1]]); else if(k === 'rombo') p([[0, -1], [1, 0], [0, 1], [-1, 0]]);
    else if(k === 'penta') pol(x, encaja(reg(5, -PI / 2), w, h)); else if(k === 'hexa') pol(x, encaja(reg(6, 0), w, h)); else if(k === 'octo') pol(x, encaja(reg(8, PI / 8), w, h));
    else if(k === 'trape') p([[-.55, -1], [.55, -1], [1, 1], [-1, 1]]); else if(k === 'paral') p([[-.5, -1], [1, -1], [.5, 1], [-1, 1]]);
    else if(k === 'bloque'){ const s = Math.max(-a * .2, a - h * .72); pol(x, [[-a, -b * .48], [s, -b * .48], [s, -b], [a, 0], [s, b], [s, b * .48], [-a, b * .48]]); }
    else if(k === 'bloque2'){ const s = Math.min(a * .85, h * .72); pol(x, [[-a, 0], [-a + s, -b], [-a + s, -b * .45], [a - s, -b * .45], [a - s, -b], [a, 0], [a - s, b], [a - s, b * .45], [-a + s, b * .45], [-a + s, b]]); }
    else if(k === 'gorda'){ x.moveTo(-a, b); x.bezierCurveTo(-a, -b * .35, -a * .45, -b * .62, a * .3, -b * .55); x.lineTo(a * .3, -b); x.lineTo(a, -b * .2); x.lineTo(a * .3, b * .55); x.lineTo(a * .3, b * .1); x.bezierCurveTo(-a * .25, b * .02, -a * .5, b * .3, -a * .5, b); x.closePath(); }
    else if(k === 'chevron') p([[-1, -1], [.1, -1], [1, 0], [.1, 1], [-1, 1], [-.1, 0]]); else if(k === 'senal'){ const s = Math.max(0, a - h * .55); pol(x, [[-a, -b], [s, -b], [a, 0], [s, b], [-a, b]]); }
    else if(k === 'estrella') pol(x, pic(5, .4, -PI / 2, w, h)); else if(k === 'sello') pol(x, pic(16, .84, -PI / 2, w, h));
    else if(k === 'estrella4'){ const c = .14; x.moveTo(0, -b); [[a, 0], [0, b], [-a, 0], [0, -b]].forEach(([X, Y], i) => { const s = [[1, -1], [1, 1], [-1, 1], [-1, -1]][i]; x.quadraticCurveTo(s[0] * a * c, s[1] * b * c, X, Y); }); x.closePath(); }
    else if(k === 'corazon'){ x.moveTo(0, b); x.bezierCurveTo(-a * .35, b * .55, -a, b * .15, -a, -b * .42); x.bezierCurveTo(-a, -b * .82, -a * .72, -b, -a * .48, -b); x.bezierCurveTo(-a * .24, -b, -a * .07, -b * .82, 0, -b * .55); x.bezierCurveTo(a * .07, -b * .82, a * .24, -b, a * .48, -b); x.bezierCurveTo(a * .72, -b, a, -b * .82, a, -b * .42); x.bezierCurveTo(a, b * .15, a * .35, b * .55, 0, b); x.closePath(); }
    else if(k === 'bocadillo'){ const r = m * .2, c = b * .52; x.moveTo(-a + r, -b); x.arcTo(a, -b, a, c, r); x.arcTo(a, c, -a, c, r); x.lineTo(-a * .1, c); x.lineTo(-a * .62, b); x.lineTo(-a * .5, c); x.arcTo(-a, c, -a, -b, Math.min(r, a * .45)); x.arcTo(-a, -b, a, -b, r); x.closePath(); }
    else if(k === 'globo'){ const c = -b * .16, e = b * .84, f = t => [Math.cos(t) * a, c + Math.sin(t) * e], t0 = PI * .62, t1 = PI * .78; x.moveTo(...f(t1)); x.ellipse(0, c, a, e, 0, t1, t0 + PI * 2); x.lineTo(-a * .8, b); x.closePath(); }
    else if(k === 'nube'){ const f = (X, Y, R, S, A, B) => x.ellipse(X * a, Y * b, R * a, S * b, 0, A, B); x.moveTo(-a * .62, b); f(-.62, .42, .38, .58, PI * .5, PI * 1.42); f(-.28, -.3, .36, .62, PI * 1.02, PI * 1.72); f(.22, -.36, .4, .64, PI * 1.25, PI * 1.98); f(.64, .36, .36, .64, PI * 1.42, PI * 2.5); x.closePath(); }
    else if(k === 'luna'){ x.moveTo(a * .55, -b); x.bezierCurveTo(-a * .55, -b, -a, -b * .5, -a, 0); x.bezierCurveTo(-a, b * .5, -a * .55, b, a * .55, b); x.bezierCurveTo(a * .72, b, a * .9, b * .95, a, b * .88); x.bezierCurveTo(a * .2, b * .72, -a * .15, b * .4, -a * .15, 0); x.bezierCurveTo(-a * .15, -b * .4, a * .2, -b * .72, a, -b * .88); x.bezierCurveTo(a * .9, -b * .95, a * .72, -b, a * .55, -b); x.closePath(); }
    else if(k === 'gota'){ x.moveTo(0, -b); x.bezierCurveTo(a * .25, -b * .5, a, -b * .1, a, b * .32); x.bezierCurveTo(a, b * .72, a * .55, b, 0, b); x.bezierCurveTo(-a * .55, b, -a, b * .72, -a, b * .32); x.bezierCurveTo(-a, -b * .1, -a * .25, -b * .5, 0, -b); x.closePath(); }
    else if(k === 'rayo') p([[.25, -1], [-1, .15], [-.12, .15], [-.45, 1], [1, -.28], [.1, -.28], [.75, -1]]);
    else if(k === 'cruz') p([[-.34, -1], [.34, -1], [.34, -.34], [1, -.34], [1, .34], [.34, .34], [.34, 1], [-.34, 1], [-.34, .34], [-1, .34], [-1, -.34], [-.34, -.34]]);
    else if(k === 'aspa') p([[-1, -.62], [-.62, -1], [0, -.38], [.62, -1], [1, -.62], [.38, 0], [1, .62], [.62, 1], [0, .38], [-.62, 1], [-1, .62], [-.38, 0]]);
    else if(k === 'bien') p([[-1, .12], [-.68, -.28], [-.26, .24], [.7, -1], [1, -.62], [-.24, 1]]);
    else x.rect(-a, -b, w, h);
  }
  // una punta en (X, Y) mirando hacia el ángulo a. abierta = solo dos rayas
  function punta(x, X, Y, a, L, g, abierta){ const c = Math.cos(a), s = Math.sin(a), q = (d, e) => [X + c * d - s * e, Y + s * d + c * e]; x.beginPath(); x.moveTo(...q(-L, -L * .52)); x.lineTo(...q(0, 0)); x.lineTo(...q(-L, L * .52)); if(abierta) x.stroke(); else { x.closePath(); x.lineWidth = g * .3; x.stroke(); x.fill(); x.lineWidth = g; } }
  function linea(x, t, w, h, g){   // las líneas y los trazos abiertos
    const k = t.fig, L = Math.max(g * 3.1, 1) * (t.pta || 100) / 100, cu = tipo(t) === 'l' ? t.pr * w * 2 : 0, ab = k === 'abierta', dos = k === 'doble' || k === 'curva2', una = dos || /^(flecha|curva|abierta|punto|codo|vuelta)$/.test(k), cor = L * .8; x.lineWidth = g; x.lineJoin = 'round'; x.lineCap = t.ray === 'r' ? 'butt' : 'round'; x.strokeStyle = x.fillStyle = t.bor || '#111111'; const raya = () => x.setLineDash(t.ray === 'r' ? [g * 3, g * 2] : t.ray === 'p' ? [.01, g * 2.2] : []);
    if(k === 'codo'){ const a = w / 2, b = h / 2, l = Math.min(cor, h * .95); raya(); x.beginPath(); x.moveTo(-a, -b); x.lineTo(a, -b); x.lineTo(a, b - l); x.stroke(); x.setLineDash([]); punta(x, a, b, PI / 2, L, g); return; }
    if(k === 'vuelta'){ const a = w / 2, b = h / 2, f = -PI * .06, d = Math.min(1.2, cor / Math.max(1, (a + b) / 2)); raya(); x.beginPath(); x.ellipse(0, 0, a, b, 0, -PI * 1.5, f - d); x.stroke(); x.setLineDash([]); const X = Math.cos(f) * a, Y = Math.sin(f) * b; punta(x, X, Y, Math.atan2(Y - Math.sin(f - d) * b, X - Math.cos(f - d) * a), L, g); return; }
    const a = w / 2, an = Math.atan2(-cu, a), sin = l => [Math.cos(an) * l, Math.sin(an) * l], [dx, dy] = sin(una && !ab ? Math.min(cor, w * (dos ? .45 : .9)) : 0); raya(); x.beginPath(); x.moveTo(-a + (dos ? dx : 0), dos ? -dy : 0); if(cu) x.quadraticCurveTo(0, cu, a - dx, -dy); else x.lineTo(a - dx, 0); x.stroke(); x.setLineDash([]);
    if(una) punta(x, a, 0, an, L, g, ab); if(dos) punta(x, -a, 0, PI - an, L, g); if(k === 'punto'){ x.beginPath(); x.arc(-a, 0, g * 1.5 * (t.pta || 100) / 100, 0, PI * 2); x.fill(); }
  }
  // x ya está en puntos de la foto (W × H). s = escala con la que está puesto x (la sombra no la sigue sola)
  function pinta(x, t, W, H, s){
    const { u, w, h, g } = medidas(t, W, H), k = tipo(t); x.save(); x.translate(t.x * W, t.y * H); x.rotate(t.giro * PI / 180); if(t.esp) x.scale(-1, 1); const som = () => { if(t.luz){ x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = u * .022 * s; x.shadowOffsetY = u * .008 * s; } }, sinS = () => { x.shadowColor = 'transparent'; x.shadowBlur = x.shadowOffsetY = 0; };
    if(k !== 'c'){ if(t.luz){ const c = document.createElement('canvas'), m = x.getTransform(); c.width = x.canvas.width; c.height = x.canvas.height; const y = c.getContext('2d'); y.setTransform(m); linea(y, t, w, h, g); x.setTransform(1, 0, 0, 1, 0, 0); som(); x.drawImage(c, 0, 0); c.width = c.height = 1; } else linea(x, t, w, h, g); x.restore(); return; }
    camino(x, t.fig, w, h); if(t.rel){ som(); const a = x.globalAlpha; x.globalAlpha = a * (t.rop == null ? 100 : t.rop) / 100; x.fillStyle = t.rel; x.fill('evenodd'); x.globalAlpha = a; sinS(); }
    if(t.bor){ if(!t.rel) som(); x.strokeStyle = t.bor; x.lineWidth = g; x.lineJoin = 'round'; if(t.ray === 'r') x.setLineDash([g * 3, g * 2]); else if(t.ray === 'p'){ x.lineCap = 'round'; x.setLineDash([.01, g * 2.2]); } x.stroke(); } x.restore();
  }
  // las bolas para cambiarla: [qué, x, y] desde el centro y sin girar. ho = hueco que se deja alrededor
  function asas(t, W, H, ho = 0){ const { w, h } = medidas(t, W, H), a = w / 2, b = h / 2, e = t.esp ? -1 : 1; if(tipo(t) === 'l') return [['ini', (-a - ho * 1.5) * e, 0], ['fin', (a + ho * 1.5) * e, 0], ...(/curva/.test(t.fig) ? [['cur', 0, t.pr * w]] : [])]; if(t.fig === 'foto') return [['esq', a + ho, b + ho], ['gi', 0, -b - ho * 2.6]]; return [['esq', a + ho, b + ho], ['an', a + ho, 0], ['al', 0, b + ho], ['gi', 0, -b - ho * 2.6]]; }
  // lo que ocupa: [x0, y0, x1, y1] desde el centro y sin girar
  function caja(t, W, H){ const { w, h, g } = medidas(t, W, H), a = w / 2, b = h / 2; if(tipo(t) === 'l'){ const c = t.pr * w; return [-a, Math.min(0, c) - g / 2, a, Math.max(0, c) + g / 2]; } return [-a, -b, a, b]; }
  const iman = v => { v = ((v + 540) % 360 + 360) % 360 - 180; for(const z of [0, 45, 90, 135, 180, -45, -90, -135, -180]) if(Math.abs(v - z) < 3) return z === -180 ? 180 : z; return Math.round(v * 2) / 2; };
  // arrastra una bola. o = cómo estaba al empezar; X, Y = dónde está ahora la bola, en puntos de la foto
  function cambia(t, o, q, X, Y, W, H){
    const { u, w, h } = medidas(o, W, H), a = o.giro * PI / 180, c = Math.cos(a), s = Math.sin(a), ox = o.x * W, oy = o.y * H, dx = X - ox, dy = Y - oy, lx = dx * c + dy * s, ly = -dx * s + dy * c, min = u * .025, pon = (px, py) => { t.x = (ox + px * c - py * s) / W; t.y = (oy + px * s + py * c) / H; };
    if(q === 'gi'){ t.giro = iman(Math.atan2(dy, dx) * 180 / PI + 90); return; }
    if(q === 'cur'){ t.pr = lim(ly / w, -1.3, 1.3); if(Math.abs(t.pr) < .02) t.pr = 0; return; }
    if(q === 'ini' || q === 'fin'){ const e = (q === 'ini' ? 1 : -1) * (o.esp ? -1 : 1), fx = ox + e * w / 2 * c, fy = oy + e * w / 2 * s; let vx = (X - fx) * -e, vy = (Y - fy) * -e; const d = Math.max(min * 2, Math.hypot(vx, vy)), g = iman(Math.atan2(vy, vx) * 180 / PI), r = g * PI / 180; t.giro = g; t.tam = d / u * 100; t.x = (fx - e * Math.cos(r) * d / 2) / W; t.y = (fy - e * Math.sin(r) * d / 2) / H; return; }
    let nw = w, nh = h; if(q === 'an') nw = Math.max(min, lx + w / 2); else if(q === 'al') nh = Math.max(min, ly + h / 2); else { const k = Math.max(min / Math.min(w, h), ((lx + w / 2) * w + (ly + h / 2) * h) / (w * w + h * h)); nw = w * k; nh = h * k; }
    if(q !== 'esq' && Math.abs(nw - nh) < u * .012) q === 'an' ? nw = nh : nh = nw; t.tam = nw / u * 100; t.pr = nh / nw; pon((nw - w) / 2, (nh - h) / 2);
  }
  // el dibujito del botón
  const icono = k => { const c = document.createElement('canvas'); c.width = 120; c.height = 84; const x = c.getContext('2d'), z = T[k], l = z.t === 'l', w = Math.min(92, 58 / Math.max(.01, z.p > 0 ? z.p : .01)); pinta(x, nueva(k, { x:.5, y:l && z.p ? .68 : .5, tam:(l ? 92 : w) / 84 * 100, bor:'#33333a', rel:z.t === 'c' ? '#ffd9d6' : '', gro:k === 'linea' ? 26 : 22, pta:115 }), 120, 84, 1); return c.toDataURL(); };
  const _ic = {}, img = k => _ic[k] || (_ic[k] = icono(k));
  return { GR, T, tipo, nueva, medidas, pinta, asas, caja, cambia, img, iman };
})();
