/* PorHacer · app principal: tablero de columnas, tareas y editor */

const VERSION = 'V22.9';
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

// HTML de documentos: filtrar antes de insertarlo en el DOM, también sin conexión.
function htmlSeguro(html){
  if(typeof DOMPurify==='undefined') return esc(html);
  return DOMPurify.sanitize(String(html||''),{USE_PROFILES:{html:true},FORBID_TAGS:['style','form','input','button','textarea','select','iframe','object','embed'],FORBID_ATTR:['id','name','srcset']});
}
/* ---------- Fechas ---------- */
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const iso = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const deIso = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const hoyIso = () => iso(new Date());
const sumaDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate()+n); return iso(d); };
const difDias = (a, b) => Math.round((deIso(b) - deIso(a)) / 86400000);
const fCorta = s => { if(!s) return ''; const d = deIso(s); return d.getDate()+' '+MESES[d.getMonth()].slice(0,3) + (d.getFullYear()!==new Date().getFullYear() ? ' '+String(d.getFullYear()).slice(2) : ''); };
const fLarga = s => { const d = deIso(s); return DIAS[d.getDay()]+', '+d.getDate()+' de '+MESES[d.getMonth()]+' de '+d.getFullYear(); };
function rango(t){ const a = t.ini || t.fin, b = t.fin || t.ini; if(!a) return null; return a <= b ? [a,b] : [b,a]; }

/* ---------- Estado ---------- */
const App = {
  ajustes: null, tareas: [], personas: [],
  filtro: 'todas', q: '',
  ed: null,                 // tarea que se está editando
  ignorarClick: false
};

function ajustesInicio(){
  return {
    id:'ajustes', tema:'grises', colores:{...TEMAS.grises.c},
    columnas: COLUMNAS_INICIO.map(c => ({...c})),
    bordeColumna:true, idiomaVoz:'es-ES', calidadFoto:'normal', calidadVideo:'normal',
    calModo:'mes', firma:'',
    fiesta:{ activa:true, segundos:5, musica:true, mensaje:'', email:'preguntar' }
  };
}
async function guardarAjustes(){
  try{ localStorage.setItem('ph3-inicio', App.ajustes.inicio || 'portada'); }catch(e){}   // copia de «Al abrir la app» (por si el navegador pierde la base de datos)
  await DB.poner('ajustes', App.ajustes);
  if(typeof Ajustes !== 'undefined' && Ajustes.marcarGuardado) Ajustes.marcarGuardado();
}
const columnas = () => App.ajustes.columnas;
const colDe = id => columnas().find(c => c.id === id) || columnas()[0];
const persona = id => App.personas.find(p => p.id === id);
const nombreP = p => p ? (p.nombre + (p.apellidos ? ' '+p.apellidos : '')) : '';
const iniciales = p => p ? ((p.nombre||'?')[0] + ((p.apellidos||'')[0]||'')).toUpperCase() : '';
function colorPersona(p){ const cs=['#e5484d','#3b82f6','#22a55a','#f59e0b','#8b5cf6','#e0708f','#b9875a','#14b8a6']; let h=0; for(const ch of (p?.id||'')) h=(h*31+ch.charCodeAt(0))>>>0; return cs[h%cs.length]; }
function colHecha(){ return columnas().find(c => c.id==='acabada') || columnas().find(c => c.hecha) || columnas()[columnas().length-1]; }
function bordeDe(t){ return App.ajustes.bordeColumna ? colDe(t.colId).color : (t.color ? mezcla(t.color,'#000',.25) : 'var(--line)'); }

/* ---------- Popups y avisos ---------- */
function abrir(id){ $('#'+id).classList.add('abierto'); }
function cerrar(id){ $('#'+id).classList.remove('abierto'); if(id === 'ajustes' && typeof TemaSec !== 'undefined') TemaSec.aplicar(TemaSec.DE_VISTA[document.body.dataset.vista] || null); }
let _toastT;
function toast(txt, accion, fn, ms=3200, grande=false, exacto=false){   // V28: exacto = dura justo «ms» aunque tenga botón
  const t = $('#toast'); t.classList.toggle('toast-grande', !!grande);   // V19.4: aviso grande (Deshacer en Listas)
  t.innerHTML = '<span>'+esc(txt)+'</span>' + (accion ? '<button>'+esc(accion)+'</button>' : '');
  if(accion) t.querySelector('button').onclick = () => { t.classList.remove('ver'); fn && fn(); };
  t.classList.add('ver'); clearTimeout(_toastT);
  _toastT = setTimeout(() => t.classList.remove('ver'), accion && !exacto ? Math.max(ms, 6000) : ms);
}
/* Con el ratón: arrastrar para mover las barras de pestañas y la rueda para ir de lado */
(function(){
  const SEL = '.tabs-scroll, .chips, .tabs, .notas-barra';
  let D = null;
  document.addEventListener('pointerdown', e => {
    if(e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = e.target.closest(SEL); if(el?.id === 'chipsCols') return; if(!el || el.scrollWidth <= el.clientWidth + 2) return;
    D = { el, x:e.clientX, sl:el.scrollLeft, movido:false };
  });
  document.addEventListener('pointermove', e => {
    if(!D) return; const dx = e.clientX - D.x;
    if(!D.movido && Math.abs(dx) < 6) return;
    D.movido = true; D.el.classList.add('arrastrando'); D.el.scrollLeft = D.sl - dx;
  });
  const fin = () => { if(!D) return; const d = D; D = null; d.el.classList.remove('arrastrando'); if(d.movido){ const parar = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', parar, { capture:true, once:true }); setTimeout(() => removeEventListener('click', parar, { capture:true }), 50); } };
  document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
  document.addEventListener('wheel', e => {
    const el = e.target.closest(SEL); if(!el || el.scrollWidth <= el.clientWidth + 2 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    el.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive:false });
})();
/* ---------- Pasar la hoja con el dedo (efecto de página, como en el calendario) ---------- */
function paginaEmpieza(cont, dir, cambio, fondo){
  const r = cont.getBoundingClientRect(), W = r.width, H = r.height;
  if(W < 10 || H < 10){ cambio(dir); return null; }
  // la hoja que se dobla va por encima de la ventana donde está (p. ej. el año a pantalla completa)
  let z = 700; for(let a = cont; a && a !== document.body; a = a.parentElement){ const zi = parseInt(getComputedStyle(a).zIndex); if(!isNaN(zi) && zi >= z) z = zi + 1; }
  const viejo = cont.cloneNode(true); viejo.removeAttribute('id'); $$('[id]', viejo).forEach(x => x.removeAttribute('id'));
  const scroll = cont.scrollTop;
  cambio(dir);
  const wrap = document.createElement('div'); wrap.className = 'curl-wrap';
  Object.assign(wrap.style, { left:r.left + 'px', top:r.top + 'px', width:W + 'px', height:H + 'px', zIndex:z });
  const old = document.createElement('div'); old.className = 'curl-old'; old.style.background = fondo || '#fff';
  Object.assign(viejo.style, { position:'absolute', inset:'0', width:'100%', height:'100%', overflow:'hidden', margin:'0', transform:'none' });
  old.appendChild(viejo);
  const mk = cl => { const d = document.createElement('div'); d.className = cl; return d; };
  const cast = mk('curl-strip'), oldShade = mk('curl-strip'), flap = mk('curl-strip'), rim = mk('curl-strip');
  wrap.append(cast, old, oldShade, flap, rim); document.body.appendChild(wrap);
  viejo.scrollTop = scroll;
  const raiz = getComputedStyle(document.documentElement), tone = raiz.getPropertyValue('--dark').trim() || '#3a3a3c';
  const paper = `color-mix(in srgb, ${tone}, #fff 88%)`;
  const X = x => dir > 0 ? x : W - x;
  const strip = (node, x0, x1, w, side, bg, clip) => {
    const sx0 = X(x0), sx1 = X(x1), sd = dir > 0 ? side : -side;
    node.style.left = (sd < 0 ? sx0 - w : sx0) + 'px'; node.style.width = Math.max(0, w) + 'px';
    node.style.transform = `skewX(${Math.atan((sx1 - sx0) / H) * 180 / Math.PI}deg)`;
    node.style.background = bg(sd < 0 ? '90deg' : '270deg'); node.style.clipPath = clip ? clip(sd) : 'none';
  };
  const ctx = { dir, W, H, p:0, wrap, revert: () => cambio(-dir) };
  ctx.render = p => {
    ctx.p = p;
    const tilt = Math.min(H, 700) * 0.24 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, p * 1.05))) * (p < .02 ? p / .02 : 1);
    const fx = (W + tilt) * (1 - p) - tilt * p, top = fx + tilt, bot = fx - tilt;
    const wT = Math.max(0, W - top) * 0.62, wB = Math.max(0, W - bot) * 0.62, wA = (wT + wB) / 2;
    old.style.clipPath = `polygon(${X(0)}px 0,${X(top)}px 0,${X(bot)}px ${H}px,${X(0)}px ${H}px)`;
    strip(flap, top, bot, wA, -1, deg => `linear-gradient(${deg}, color-mix(in srgb, ${paper}, ${tone} 38%) 0%, color-mix(in srgb, ${paper}, ${tone} 14%) 7%, ${paper} 22%, #ffffff 44%, ${paper} 62%, color-mix(in srgb, ${paper}, ${tone} 16%) 84%, color-mix(in srgb, ${paper}, ${tone} 34%) 100%)`,
      sd => sd < 0 ? `polygon(${wA - wT}px 0,100% 0,100% 100%,${wA - wB}px 100%)` : `polygon(0 0,${wT}px 0,${wB}px 100%,0 100%)`);
    strip(rim, top, bot, 3, -1, deg => `linear-gradient(${deg}, rgba(0,0,0,0), color-mix(in srgb, ${tone}, #000 8%))`);
    strip(cast, top, bot, 46 * (0.4 + 0.6 * Math.sin(Math.PI * p)), 1, deg => `linear-gradient(${deg === '90deg' ? '270deg' : '90deg'}, rgba(0,0,0,0), rgba(30,30,40,.22))`);
    const oT = top - wT, oB = bot - wB;
    strip(oldShade, oT, oB, 22, -1, deg => `linear-gradient(${deg === '90deg' ? '270deg' : '90deg'}, rgba(30,30,40,.15), rgba(0,0,0,0))`);
    oldShade.style.opacity = (oT < W * 0.98 && p > 0.01) ? 1 : 0;
  };
  ctx.render(0); return ctx;
}
function paginaA(ctx, target, dur, hecho){
  const from = ctx.p, t0 = performance.now(), d = Math.max(140, dur * Math.abs(target - from));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const frame = now => { const q = Math.min(1, (now - t0) / d); ctx.render(from + (target - from) * ease(q));
    if(q < 1){ requestAnimationFrame(frame); return; } ctx.wrap.remove(); if(target < 1) ctx.revert(); if(hecho) hecho(); };
  requestAnimationFrame(frame);
}
// zona: donde se desliza · o: { cont(), puede(dir), cambio(dir), fondo(), ignorar(target), soloDedo }
// Con el dedo usa eventos táctiles (más fiables en el iPhone); con el ratón, eventos de puntero.
function deslizarPaginas(zona, o){
  let D = null, pasando = false;
  const empezar = (x, y, t) => { if(pasando || (o.ignorar && o.ignorar(t))) return; D = { x, y, ctx:null, m:[[x, performance.now()]], v:0, no:false }; };
  const mover = (x, y) => {
    if(!D || D.no) return false;
    if(o.bloqueado && o.bloqueado() && !D.ctx){ D.no = true; return false; }   // p. ej. una nota cogida para deslizarla
    const dx = x - D.x, dy = y - D.y;
    if(!D.ctx){
      if(Math.abs(dx) < 8 && Math.abs(dy) < 8) return false;
      if(Math.abs(dy) > Math.abs(dx) * 1.3){ D.no = true; return false; }    // va claramente hacia arriba o abajo: es para desplazar
      if(Math.abs(dx) < 10) return false;
      const dir = dx < 0 ? 1 : -1;
      if(!o.puede(dir)){ D.no = true; return false; }
      pasando = true;
      D.ctx = paginaEmpieza(o.cont(), dir, o.cambio, o.fondo ? o.fondo() : '#fff'); if(!D.ctx){ pasando = false; D = null; return false; }
      try{ getSelection().removeAllRanges(); }catch(_){}
      setTimeout(() => { if(pasando && !D) pasando = false; }, 2500);   // por si algo se queda a medias, que no bloquee la siguiente
    }
    // velocidad de los últimos 120 ms (un gesto rápido basta para pasar la hoja)
    const now = performance.now(); D.m.push([x, now]); while(D.m.length > 2 && now - D.m[0][1] > 120) D.m.shift();
    D.v = (x - D.m[0][0]) / Math.max(16, now - D.m[0][1]);
    D.ctx.render(Math.max(0, Math.min(1, (D.ctx.dir > 0 ? -dx : dx) / (D.ctx.W * 0.55))));
    return true;
  };
  const acabar = e => { if(!D) return; const d = D; D = null; if(!d.ctx) return;
    const golpe = (d.ctx.dir > 0 ? -d.v : d.v) > 0.2, atras = (d.ctx.dir > 0 ? -d.v : d.v) < -0.25;
    // si el navegador corta el gesto (touchcancel), se acaba de pasar la hoja si ya iba empezada
    const pasa = !atras && (d.ctx.p > 0.18 || (golpe && d.ctx.p > 0.02) || (e && e.type === 'touchcancel' && d.ctx.p > 0.06));
    paginaA(d.ctx, pasa ? 1 : 0, 480, () => { pasando = false; }); };
  // dedo
  // OJO: al empezar a pasar la hoja se vuelve a pintar lo que hay debajo del dedo. El navegador sigue mandando
  // el movimiento y el «soltar» al trozo viejo (ya quitado de la página), así que no llegaban aquí: la hoja se
  // quedaba a medias y había que deslizar dos veces. Por eso se escuchan en el mismo trozo que se tocó.
  zona.addEventListener('touchstart', e => {
    if(e.touches.length !== 1){ D = null; return; }
    const t = e.touches[0], tg = e.target; empezar(t.clientX, t.clientY, tg);
    const mv = ev => { if(!D) return; const q = ev.touches[0]; if(q && mover(q.clientX, q.clientY) && ev.cancelable) ev.preventDefault(); };
    const fin = ev => { tg.removeEventListener('touchmove', mv); tg.removeEventListener('touchend', fin); tg.removeEventListener('touchcancel', fin); if(D) acabar(ev); };
    tg.addEventListener('touchmove', mv, { passive:false }); tg.addEventListener('touchend', fin); tg.addEventListener('touchcancel', fin);
  }, { passive:true });
  if(!getComputedStyle(zona).touchAction || getComputedStyle(zona).touchAction === 'auto') zona.style.touchAction = 'pan-y';   // lo de lado es para pasar la hoja
  // ratón
  if(!o.soloDedo){
    zona.addEventListener('pointerdown', e => { if(e.pointerType !== 'mouse' || e.button > 0) return; empezar(e.clientX, e.clientY, e.target); });
    addEventListener('pointermove', e => { if(e.pointerType === 'mouse' && D) mover(e.clientX, e.clientY); });
    addEventListener('pointerup', e => { if(e.pointerType === 'mouse') acabar(); });
  }
}
function popup({ tit, html, botones, alAbrir }){
  return new Promise(ok => {
    $('#popTit').textContent = tit || ''; $('#popTit').hidden = !tit;
    $('#popCuerpo').innerHTML = html || '';
    const bx = $('#popBtns'); bx.innerHTML = '';
    (botones || [{txt:'Vale', cls:'btn-pri', val:true}]).forEach(b => {
      const el = document.createElement('button');
      el.className = b.cls || 'btn-sec'; el.textContent = b.txt;
      el.onclick = () => {
        if(b.validar && !b.validar($('#popCuerpo'))) return;
        const v = typeof b.val === 'function' ? b.val($('#popCuerpo')) : b.val;
        cerrar('popup'); ok(v);
      };
      bx.appendChild(el);
    });
    abrir('popup');
    alAbrir && alAbrir($('#popCuerpo'), v => { cerrar('popup'); ok(v); });
  });
}
const popAviso = (tit, txt) => popup({ tit, html:'<p>'+esc(txt)+'</p>' });
const popConfirmar = (tit, txt, si='Sí', peligro) => popup({ tit, html:'<p>'+esc(txt)+'</p>',
  botones:[{txt:'Cancelar', val:false}, {txt:si, cls:'btn-pri', val:true}] }).then(v => {
    return v; });

/* ---------- Selector de color desplegable ---------- */
// recientes: nombre del ajuste donde se guardan los últimos colores personalizados (máx. 5); solo en Tareas
const MAX_RECIENTES = 12;
function coloresRecientes(clave){ const l = App.ajustes[clave]; return Array.isArray(l) ? l.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(-MAX_RECIENTES) : []; }
// Devuelve true si el color ha quedado en la lista. Con la lista llena, pregunta cuál sustituir.
async function guardarReciente(clave, color){
  color = color.toLowerCase();
  const l = coloresRecientes(clave);
  if(l.includes(color)) return true;
  if(l.length < MAX_RECIENTES){ l.push(color); }
  else {
    const i = await popup({ tit:'🎨 ¿Qué color sustituyo?',
      html:`<p>Ya tienes ${MAX_RECIENTES} colores personalizados. Toca el que quieras cambiar por el nuevo <span class="rc-nuevo" style="background:${esc(color)}"></span></p><div class="rc-sustituir">${l.map((c, n) => `<button type="button" data-n="${n}" style="background:${esc(c)}" aria-label="Sustituir ${esc(c)}"></button>`).join('')}</div>`,
      botones:[{ txt:'No guardarlo', val:null }],
      alAbrir:(cx, fin) => $$('[data-n]', cx).forEach(b => b.onclick = () => fin(+b.dataset.n)) });
    if(i == null) return false;
    l[i] = color;
  }
  App.ajustes[clave] = l; await guardarAjustes(); return true;
}
function selColor(cont, valor, paleta, alCambiar, conPersonalizado=true, recientes=null){
  cont.classList.add('sel-color');
  let val = valor || '';
  const pinta = () => {
    cont.innerHTML = `<button type="button"><span class="muestra" style="background:${val||'#fff'}"></span><span>${esc((paleta.find(p => p[0] && String(p[2]).toLowerCase()===String(val).toLowerCase()) || [null,nombreColor(val)])[1])}</span></button>
      <div class="paleta">${paleta.map(p => `<button type="button" data-c="${p[0]?p[2]:''}" class="${(p[0]?p[2]:'').toLowerCase()===String(val).toLowerCase()?'on':''}"><span class="muestra" style="background:${p[2]}"></span>${esc(p[1])}</button>`).join('')}
      ${recientes ? (() => { const r = coloresRecientes(recientes); return r.length ? `<div class="recientes"><small>Mis personalizados</small><div>${r.map(c => `<button type="button" data-rc="${esc(c)}" class="rc ${c===String(val).toLowerCase()?'on':''}" style="background:${esc(c)}" title="${esc(c)}" aria-label="Color ${esc(c)}"></button>`).join('')}</div></div>` : ''; })() : ''}
      ${conPersonalizado ? (recientes
        ? `<div class="pers pers-escoger"><input type="color" value="${val && val.startsWith('#') && val.length===7 ? val : '#cccccc'}"><span>Personalizado: toca el cuadro</span><button type="button" class="btn-pipeta">🧪 Buscar color</button><button type="button" class="btn-escoger">✓ Escoger este color</button></div>`
        : `<label class="pers"><input type="color" value="${val && val.startsWith('#') && val.length===7 ? val : '#cccccc'}"> Otro color…</label>`) : ''}</div>`;
    cont.firstElementChild.onclick = e => {
      e.stopPropagation();
      const ab = cont.classList.contains('abierto');
      $$('.sel-color.abierto').forEach(x => x.classList.remove('abierto'));
      if(!ab){ cont.classList.add('abierto'); const on = cont.querySelector('.paleta .on'); on && on.scrollIntoView({block:'nearest'}); }
    };
    $$('.paleta button', cont).forEach(b => b.onclick = e => { e.stopPropagation(); val = b.dataset.c; cont.classList.remove('abierto'); pinta(); alCambiar(val); });
    const ci = cont.querySelector('input[type=color]');
    if(ci && !recientes){ ci.onclick = e => e.stopPropagation(); ci.onchange = () => { val = ci.value; cont.classList.remove('abierto'); pinta(); alCambiar(val); }; }
    if(ci && recientes){
      // V19: el color personalizado no se aplica hasta pulsar «Escoger»; entonces pasa a «Mis personalizados» (máx. 5)
      const fila = ci.closest('.pers-escoger'), be = $('.btn-escoger', fila);
      fila.onclick = e => e.stopPropagation();
      ci.oninput = ci.onchange = () => be.classList.add('listo');
      $('.btn-pipeta', fila).onclick = async e => {
        e.stopPropagation(); cont.classList.remove('abierto');
        const c = typeof Pipeta !== 'undefined' ? await Pipeta.buscar() : null;
        if(!c) return;
        ci.value = c; be.classList.add('listo'); cont.classList.add('abierto');
        fila.scrollIntoView({ block:'nearest' }); toast('🧪 Color encontrado: pulsa «✓ Escoger este color»');
      };
      be.onclick = async e => { e.stopPropagation(); val = ci.value.toLowerCase(); cont.classList.remove('abierto'); const ok = await guardarReciente(recientes, val); pinta(); alCambiar(val); toast(ok ? '🎨 Color escogido y guardado en «Mis personalizados»' : '🎨 Color escogido (sin guardarlo en la lista)'); };
    }
    $$('[data-rc]', cont).forEach(b => b.onclick = e => { e.stopPropagation(); val = b.dataset.rc; cont.classList.remove('abierto'); pinta(); alCambiar(val); });
  };
  pinta();
  return { get valor(){ return val; }, poner(v){ val = v; pinta(); } };
}
// Paleta personal de tareas: persiste en ajustes y en las copias.
function paletaTareas(){
  const p = App.ajustes.paletaTareas;
  return Array.isArray(p) ? [['','Sin color','#ffffff'], ...p.filter(x => Array.isArray(x) && /^#[0-9a-f]{6}$/i.test(x[2])).map(x => [x[2], String(x[1]), x[2]])] : PALETA_TAREA;
}
function selectorColorTarea(valor){
  const cont = $('#edColor');
  const selector = selColor(cont, valor, paletaTareas(), v => { if(App.ed) App.ed.t.color = v; }, true, 'coloresRecientes');
  const herramientas = document.createElement('div'); herramientas.className = 'paleta-tarea-tools';
  herramientas.innerHTML = '<button type="button" class="mini-btn" title="Guardar este color, con un nombre, en mi paleta">＋ A mi paleta</button><button type="button" class="mini-btn" title="Ver y quitar colores de mi paleta">✎ Editar paleta</button>';
  cont.after(herramientas);
  herramientas.children[0].onclick = async () => {
    const color = selector.valor; if(!color){ toast('Escoge primero un color'); return; }
    const nombre = await popup({tit:'Guardar color en mi paleta', html:'<label class="lbl">Nombre<input id="palNombre" maxlength="40" value="'+esc(nombreColor(color))+'"></label>', botones:[{txt:'Cancelar',val:null},{txt:'Guardar',cls:'btn-pri',val:c=>$('#palNombre',c).value.trim()}]});
    if(!nombre) return;
    const p = paletaTareas().filter(x => x[0] && x[2].toLowerCase() !== color.toLowerCase()); p.push([color,nombre,color]);
    App.ajustes.paletaTareas = p; await guardarAjustes(); renovar(); toast('Color guardado en tu paleta');
  };
  herramientas.children[1].onclick = async () => {
    const p = paletaTareas().filter(x=>x[0]);
    const elegidos = await popup({tit:'Mi paleta de tareas',html:'<p>Desmarca los colores que quieras quitar. Las tareas conservan sus colores.</p>'+p.map((x,i)=>'<label class="check pal-item"><input type="checkbox" data-pal="'+i+'" checked><span class="caja"></span><span class="muestra pal-muestra" style="background:'+esc(x[2])+'"></span><span>'+esc(x[1])+'</span></label>').join(''), botones:[{txt:'Cancelar',val:null},{txt:'Guardar',cls:'btn-pri',val:c=>$$('[data-pal]:checked',c).map(e=>p[+e.dataset.pal])}]});
    if(!elegidos) return; App.ajustes.paletaTareas=elegidos; await guardarAjustes(); renovar();
  };
  function renovar(){ const v=selector.valor; herramientas.remove(); selColorTarea=selectorColorTarea(v); }
  return selector;
}
document.addEventListener('click', () => $$('.sel-color.abierto').forEach(x => x.classList.remove('abierto')));

/* ---------- Filtros ---------- */
function semanaActual(){ const d = new Date(); const dow = (d.getDay()+6)%7; d.setDate(d.getDate()-dow); const a = iso(d); return [a, sumaDias(a,6)]; }
function vencida(t){ return t.fin && t.fin < hoyIso() && !colDe(t.colId).hecha; }
function pasaFiltro(t){
  const h = hoyIso(), r = rango(t);
  switch(App.filtro){
    case 'hoy': if(!(r && r[0] <= h && h <= r[1])) return false; break;
    case 'vencidas': if(!vencida(t)) return false; break;
    case 'semana': { const [a,b] = semanaActual(); if(!(r && r[0] <= b && r[1] >= a)) return false; break; }
    case 'sinfecha': if(r) return false; break;
    case 'alta': if(t.prio !== 3) return false; break;
    default: if(App.filtro.startsWith('p:') && !asignadas(t).includes(App.filtro.slice(2))) return false;
  }
  if(App.q){
    const p = persona(t.personaId);
    const txt = norm([t.titulo, t.notas, nombreP(p), p?.email, asignadas(t).map(id => nombreP(persona(id))).join(' '), (t.subs||[]).map(s=>s.t).join(' '), colDe(t.colId).nombre].join(' '));
    if(!norm(App.q).split(/\s+/).every(w => txt.includes(w))) return false;
  }
  return true;
}
const FILTROS = [['todas','Todas','📋'],['hoy','Para hoy','☀️'],['semana','Esta semana','🗓️'],['vencidas','Vencidas','⏰'],['alta','Prioridad alta','🔥'],['sinfecha','Sin fecha','➖']];
function textoFiltro(){
  if(App.filtro.startsWith('p:')){ const p = persona(App.filtro.slice(2)); return p ? '👤 '+p.nombre : 'Todas'; }
  const f = FILTROS.find(x => x[0]===App.filtro); return f ? (f[0]==='todas' ? 'Todas' : f[2]+' '+f[1]) : 'Todas';
}
async function elegirFiltro(){
  const ops = FILTROS.map(f => `<button class="opcion ${App.filtro===f[0]?'on':''}" data-f="${f[0]}">${f[2]} ${f[1]}</button>`).join('')
    + (App.personas.length ? '<div class="lbl" style="margin-top:14px">Asignadas a</div>' + App.personas.map(p => `<button class="opcion ${App.filtro==='p:'+p.id?'on':''}" data-f="p:${esc(p.id)}"><span class="avatar" style="margin:0;background:${colorPersona(p)}">${esc(iniciales(p))}</span>${esc(nombreP(p))}</button>`).join('') : '');
  const v = await popup({ tit:'Ver tareas', html:ops, botones:[{txt:'Cerrar', val:null}],
    alAbrir:(c, fin) => $$('.opcion', c).forEach(b => b.onclick = () => fin(b.dataset.f)) });
  if(v){ App.filtro = v; pintarTodo(); }
}

/* ---------- Tablero ---------- */
function tareasDeCol(id){ return App.tareas.filter(t => t.colId === id && pasaFiltro(t)).sort((a,b) => (a.orden??0)-(b.orden??0) || a.creada-b.creada); }

function pintarChips(){
  $('#chipsCols').innerHTML = columnas().map(c => {
    const n = App.tareas.filter(t => t.colId===c.id && pasaFiltro(t)).length;
    return `<button class="chip ${c.visible?'':'oculta'}" data-c="${esc(c.id)}" title="${c.visible?'Ocultar':'Mostrar'} columna"><span class="bola" style="background:${esc(c.color)}"></span>${esc(c.nombre)}<span class="n">${n}</span><span class="ojo">${c.visible?'👁':'🙈'}</span></button>`;
  }).join('');
  $$('#chipsCols .chip').forEach(b => b.onclick = async () => {
    const c = colDe(b.dataset.c); c.visible = !c.visible;
    await guardarAjustes(); pintarTodo();
    if(c.visible){ const el = $(`.columna[data-c="${esc(c.id)}"]`); el && el.scrollIntoView({behavior:'smooth', inline:'start', block:'nearest'}); }
  });
  const fb = $('#btnFiltro'); $('#filtroTxt').textContent = textoFiltro(); fb.classList.toggle('activo', App.filtro !== 'todas');
}

function htmlTarjeta(t){
  const col = colDe(t.colId), p = persona(t.personaId), h = hoyIso(), r = rango(t);
  const subs = t.subs || [], hechos = subs.filter(s => s.ok).length;
  let meta = '';
  if(t.prio) meta += `<span class="tag prio${t.prio}">${['','Baja','Media','Alta'][t.prio]}</span>`;
  if(r){
    const txt = r[0]===r[1] ? fCorta(r[0]) : fCorta(r[0])+' → '+fCorta(r[1]);
    if(vencida(t)) meta += `<span class="tag vencida">⏰ ${txt}</span>`;
    else if(t.fin === h && !col.hecha) meta += `<span class="tag hoy">☀️ Hoy</span>`;
    else meta += `<span class="tag">📅 ${txt}</span>`;
  }
  const av = Avisos.proximo(t); if(av && !col.hecha) meta += `<span class="tag aviso" title="Aviso con sonido">🔔 ${Avisos.txt(av.f)}</span>`;
  if(subs.length) meta += `<span class="tag">☑️ ${hechos}/${subs.length}</span>`;
  if(t.nf) meta += `<span class="tag">📷 ${t.nf}</span>`;
  if(t.nv) meta += `<span class="tag">🎬 ${t.nv}</span>`;
  if(t.na) meta += `<span class="tag">🎙️ ${t.na}</span>`;
  if(t.emailEnviado || t.recordado) meta += `<span class="tag" title="Se le ha enviado por email">📧${t.recordado ? ' 🔔' : ''}</span>`;
  const comp = compartidaCon(t);
  const asg = asignadas(t).map(persona).filter(Boolean), extra = Math.max(0, comp.length - asg.length);
  if(asg.length || comp.length > 1) meta += `<button class="avatares" data-gente="${esc(t.id)}" title="${asg.length ? 'Asignada a ' + esc(asg.map(nombreP).join(', ')) : 'Con quién se comparte'}">${asg.slice(0, 3).map(q => `<span class="avatar" style="background:${colorPersona(q)}">${esc(iniciales(q))}</span>`).join('')}${asg.length > 3 ? `<span class="avatar mas">+${asg.length - 3}</span>` : extra && comp.length > 1 ? `<span class="avatar mas">+${extra}</span>` : ''}</button>`;
  const fondo = fondoTarea(t.color);
  return `<article class="tarjeta ${col.hecha?'hecha':''}" data-id="${esc(t.id)}" style="${fondo?'--tc:'+fondo+';':''}--tb:${bordeDe(t)}">
    <button class="t-check" aria-label="Marcar como acabada">${col.hecha?'✓':''}</button>
    <div class="t-tit">${esc(t.titulo || 'Sin título')}</div>
    ${t.notas ? `<div class="t-nota">${notaHtml(t)}</div>` : ''}
    ${meta ? `<div class="t-meta">${meta}</div>` : ''}
    ${subs.length ? `<div class="t-prog"><i style="width:${Math.round(hechos/subs.length*100)}%"></i></div>` : ''}
  </article>`;
}

function pintarTablero(){
  const vis = columnas().filter(c => c.visible);
  const tab = $('#tablero');
  const scroll = tab.scrollLeft;
  if(!vis.length){
    tab.innerHTML = `<div class="col-vacia" style="margin:auto;max-width:300px">Todas las columnas están ocultas.<br>Toca una de las etiquetas de arriba para verla.</div>`;
    return;
  }
  tab.innerHTML = vis.map(c => {
    const ts = tareasDeCol(c.id);
    return `<section class="columna" data-c="${esc(c.id)}" style="--cc:${esc(c.color)}">
      <div class="col-cab"><button type="button" class="col-mover" title="Arrastra para mover la columna" aria-label="Mover columna">⠿</button><span class="bola"></span><h3>${esc(c.nombre)}</h3><span class="n">${ts.length}</span>
        <button class="col-add" data-add="${esc(c.id)}" aria-label="Añadir tarea en ${esc(c.nombre)}">＋</button></div>
      <div class="col-lista">${ts.map(htmlTarjeta).join('') || `<div class="col-vacia">${App.q||App.filtro!=='todas' ? 'Nada con este filtro' : 'Sin tareas.<br>Arrastra aquí o pulsa ＋'}</div>`}</div>
    </section>`;
  }).join('');
  tab.scrollLeft = scroll;
}
function pintarTodo(){
  // V19.6.1 · Con el dedo encima del tablero no se redibuja (el iPhone deja de avisar si la tarjeta tocada desaparece).
  // Nunca se queda parado: si el dedo no se mueve en 4 s, se redibuja igual.
  if(App.tocando && Date.now() - App.tocando < 4000){ clearTimeout(App._repinta); App._repinta = setTimeout(pintarTodo, 250); return; }
  App.tocando = 0; clearTimeout(App._repinta);
  pintarChips(); pintarTablero();
  if($('#vCal').classList.contains('activa')) Cal.pintar();
}

async function contarMedia(){
  const [f, v, a] = await Promise.all(['fotos','videos','audios'].map(x => DB.resumen(x).catch(() => [])));
  App.tareas.forEach(t => { t.nf = 0; t.nv = 0; t.na = 0; });
  const idx = Object.fromEntries(App.tareas.map(t => [t.id, t]));
  f.forEach(x => { if(idx[x.tareaId]) idx[x.tareaId].nf++; });
  v.forEach(x => { if(idx[x.tareaId]) idx[x.tareaId].nv++; });
  a.forEach(x => { if(idx[x.tareaId]) idx[x.tareaId].na++; });
}
function limpiaTarea(t){ const c = {...t}; delete c.nf; delete c.nv; delete c.na; return c; }
/* ---------- Notas con negrita e iconos ---------- */
const ICONOS_NOTA = ['✅','❤️','❌','❗️','❓','🔴','🟢','🔵','🟡','🟠'];
// Del cuadro de notas saca: el texto normal (para buscar, emails…) y un HTML limpio que solo tiene <b>
function ricoLimpio(raiz){
  let html = '', txt = '';
  const bloque = n => /^(DIV|P|LI|UL|OL|H[1-6])$/.test(n.nodeName);
  const salto = () => { if(txt && !txt.endsWith('\n')){ html += '\n'; txt += '\n'; } };
  const walk = (n, neg) => {
    for(const c of n.childNodes){
      if(c.nodeType === 3){ const v = c.data.replace(/\u00a0/g, ' '); if(!v) continue; html += neg ? '<b>' + esc(v) + '</b>' : esc(v); txt += v; }
      else if(c.nodeType === 1){
        if(c.nodeName === 'BR'){ html += '\n'; txt += '\n'; continue; }
        const fw = (c.style && c.style.fontWeight) || '';
        const b = neg || /^(B|STRONG)$/.test(c.nodeName) || fw === 'bold' || +fw >= 600;
        if(bloque(c)) salto(); walk(c, b); if(bloque(c)) salto();
      }
    }
  };
  walk(raiz, false);
  html = html.replace(/<\/b><b>/g, '').replace(/\s+$/, ''); txt = txt.replace(/\s+$/, '');
  return { html, txt };
}
function ricoDesde(guardado){ const d = new DOMParser().parseFromString('<div>' + guardado + '</div>', 'text/html'); return ricoLimpio(d.body.firstChild); }
function notaHtml(t){ return t.notasHtml ? ricoDesde(t.notasHtml).html : esc(t.notas || ''); }
let _rangoNota = null;
function iniciarNotasRicas(){
  const el = $('#edNotas'), barra = $('#edNotasBarra');
  barra.innerHTML = '<button type="button" data-n="b" title="Negrita"><b>B</b></button><span class="bloc-sep"></span>' + ICONOS_NOTA.map(i => `<button type="button" data-i="${i}">${i}</button>`).join('');
  document.addEventListener('selectionchange', () => { const s = getSelection(); if(s.rangeCount && el.contains(s.anchorNode)){ _rangoNota = s.getRangeAt(0).cloneRange(); try{ $('[data-n=b]', barra).classList.toggle('on', document.queryCommandState('bold')); }catch(e){} } });
  ['mousedown', 'pointerdown'].forEach(ev => barra.addEventListener(ev, e => { if(e.target.closest('button')) e.preventDefault(); }));
  barra.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    el.focus();
    const s = getSelection();
    if(_rangoNota && el.contains(_rangoNota.startContainer)){ s.removeAllRanges(); s.addRange(_rangoNota); }
    else { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
    try{ document.execCommand('styleWithCSS', false, false); }catch(_){}
    if(b.dataset.n === 'b') document.execCommand('bold');
    else if(b.dataset.i) document.execCommand('insertText', false, b.dataset.i);
    try{ $('[data-n=b]', barra).classList.toggle('on', document.queryCommandState('bold')); }catch(_){}
  });
  // pegar: solo texto
  el.addEventListener('paste', e => { e.preventDefault(); const d = e.clipboardData || window.clipboardData; const fotos = Array.from(d.files || []).filter(f => f.type.startsWith('image/')); if(fotos.length) subirFotos(fotos); else document.execCommand('insertText', false, d.getData('text/plain')); });
}
/* ---------- Historial: todo lo que le pasa a una tarea ---------- */
function quienSoy(){ return (typeof Nube !== 'undefined' && Nube.user) ? Nube.nombreYo() : ''; }
function anotar(t, x){ if(!t || !x) return; t.hist = (Array.isArray(t.hist) ? t.hist : []).concat({ f:Date.now(), q:quienSoy(), x }).slice(-300); }
const fechaCorta = v => v ? new Date(v + 'T12:00').toLocaleDateString('es-ES', { day:'numeric', month:'short', year:'numeric' }) : 'sin fecha';
function cambiosTarea(a, b){
  const c = [], nomCol = id => colDe(id).nombre, nomP = id => { const p = persona(id); return p ? nombreP(p) : 'nadie'; };
  const corta = x => { x = (x || '').trim(); return x.length > 40 ? x.slice(0, 40) + '…' : x; };
  if((a.titulo||'') !== (b.titulo||'')) c.push('✏️ Título: «' + corta(a.titulo) + '» → «' + corta(b.titulo) + '»');
  if((a.notas||'') !== (b.notas||'') || (a.notasHtml||'') !== (b.notasHtml||'')) c.push('📝 Notas cambiadas');
  if(a.colId !== b.colId) c.push((colDe(b.colId).hecha ? '✅ ' : '➡️ ') + 'De «' + nomCol(a.colId) + '» a «' + nomCol(b.colId) + '»');
  if((a.ini||'') !== (b.ini||'')) c.push('📅 Inicio: ' + fechaCorta(a.ini) + ' → ' + fechaCorta(b.ini));
  if((a.fin||'') !== (b.fin||'')) c.push('🏁 Fin: ' + fechaCorta(a.fin) + ' → ' + fechaCorta(b.fin));
  if((a.personaId||'') !== (b.personaId||'')) c.push('👤 ' + (b.personaId ? 'Asignada a ' + nomP(b.personaId) : 'Ya no está asignada') + (a.personaId ? ' (antes: ' + nomP(a.personaId) + ')' : ''));
  if((a.prio||0) !== (b.prio||0)) c.push('⚑ Prioridad: ' + ['sin','baja','media','alta'][a.prio||0] + ' → ' + ['sin','baja','media','alta'][b.prio||0]);
  if((a.color||'') !== (b.color||'')) c.push('🎨 Color cambiado');
  c.push(...Avisos.cambios(a, b));
  const sa = a.subs || [], sb = b.subs || [], txt = l => l.map(x => x.t);
  sb.filter(x => !txt(sa).includes(x.t)).forEach(x => c.push('➕ Paso nuevo: «' + corta(x.t) + '»'));
  sa.filter(x => !txt(sb).includes(x.t)).forEach(x => c.push('➖ Paso quitado: «' + corta(x.t) + '»'));
  sb.forEach(x => { const y = sa.find(z => z.t === x.t); if(y && !!y.ok !== !!x.ok) c.push((x.ok ? '☑️ Paso hecho: «' : '⬜ Paso por hacer otra vez: «') + corta(x.t) + '»'); });
  return c;
}
// Lo que se apunta mientras la tarea está abierta (fotos, audios, recordatorios…)
function apuntar(x){ if(App.ed) (App.ed.pend = App.ed.pend || []).push(x); }
function lineaHist(h){
  const d = new Date(h.f);
  return `<li><time>${d.toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'})} · ${d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</time><span>${esc(h.x)}</span>${h.q ? `<small>${esc(h.q)}</small>` : ''}</li>`;
}
// Historial completo (las tareas antiguas, sin historial, muestran lo que se sabe)
function historialDe(t){
  const l = Array.isArray(t.hist) ? t.hist.slice() : [];
  if(!l.some(h => /^✨/.test(h.x)) && t.creada) l.unshift({ f:t.creada, x:'✨ Creada', q:'' });
  if(!l.length || l.length === 1){
    if(t.emailEnviado && !l.some(h => /^📧/.test(h.x))) l.push({ f:t.emailEnviado, x:'📧 Email enviado', q:'' });
    if(t.recordado && !l.some(h => /^🔔/.test(h.x))) l.push({ f:t.recordado, x:'🔔 Recordatorio enviado', q:'' });
    if(t.actualizada && t.actualizada - (t.creada||0) > 60000) l.push({ f:t.actualizada, x:'💾 Cambiada', q:'' });
  }
  return l.sort((a, b) => a.f - b.f);
}
function pintarHistorial(){
  const caja = $('#edMeta');
  if(!App.ed || App.ed.nueva){ caja.innerHTML = ''; caja.hidden = true; return; }
  const l = historialDe(App.ed.t).concat((App.ed.pend || []).map(x => ({ f:Date.now(), x, q:quienSoy(), nuevo:true })));
  caja.hidden = false;
  const ult = l.slice(-3).reverse();
  caja.innerHTML = `<div class="hist-cab"><b>📜 Historial</b><small>${l.length} ${l.length === 1 ? 'movimiento' : 'movimientos'}</small></div>
    <ul class="hist-lista">${ult.map(lineaHist).join('')}</ul>
    <button class="mini-btn hist-ver" id="edHistVer">📜 Ver todo el historial</button>`;
  $('#edHistVer').onclick = () => verHistorial(App.ed.t, l);
}
function verHistorial(t, l){
  l = l || historialDe(t);
  const dias = {};
  l.slice().reverse().forEach(h => { const k = new Date(h.f).toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'}); (dias[k] = dias[k] || []).push(h); });
  popup({ tit:'📜 Historial de la tarea',
    html:`<p class="hist-tarea"><i style="background:${esc(t.color || colDe(t.colId).color)}"></i>${esc(t.titulo || 'Sin título')}</p>
      <div class="hist-todo">${Object.entries(dias).map(([k, hs]) => `<div class="hist-dia">${esc(k)}</div><ul class="hist-lista">${hs.map(h => lineaHist(h).replace(/<time>[^·]*· /, '<time>')).join('')}</ul>`).join('')}</div>`,
    botones:[{ txt:'Cerrar', cls:'btn-pri', val:null }] });
}
/* V20.24 · Lo que acabas de mover o guardar manda durante unos segundos: si llega de la nube un aviso atrasado
   (de antes de tu cambio), no puede devolver la tarea a su columna de antes. */
const Recientes = {
  m: {}, MS: 12000,
  apuntar(t){ if(t && t.id) this.m[t.id] = { t:structuredClone(limpiaTarea(t)), hasta:Date.now() + this.MS }; },
  quitar(id){ delete this.m[id]; },
  una(d){ const r = d && this.m[d.id]; if(!r) return d;
    if(Date.now() > r.hasta || (d.actualizada || 0) > (r.t.actualizada || 0)){ delete this.m[d.id]; return d; }
    if((d.actualizada || 0) === (r.t.actualizada || 0)) return d;
    return structuredClone(r.t); },
  mezclar(docs){ return docs.map(d => this.una(d)); }
};
async function guardarTarea(t){ t.actualizada = Date.now(); Recientes.apuntar(t); await DB.poner('tareas', limpiaTarea(t)); }

// Marcar como acabada con el cuadradito de la tarjeta (y deshacer)
async function alternarHecha(id){
  const t = App.tareas.find(x => x.id === id); if(!t) return;
  const col = colDe(t.colId);
  if(col.hecha){ t.colId = (t.colPrev && columnas().some(c=>c.id===t.colPrev && !c.hecha)) ? t.colPrev : columnas()[0].id; delete t.hechaEn; }
  else { t.colPrev = t.colId; t.colId = colHecha().id; t.hechaEn = Date.now(); Fiesta.celebrar(t); }
  anotar(t, colDe(t.colId).hecha ? '✅ Marcada como acabada' : '↩️ Vuelve a «' + colDe(t.colId).nombre + '»');
  t.orden = -Date.now();
  await guardarTarea(t); pintarTodo();
  if(!(colDe(t.colId).hecha && Fiesta.cfg().activa)) toast(colDe(t.colId).hecha ? '✅ ¡Tarea acabada!' : '↩️ Vuelve a «'+colDe(t.colId).nombre+'»');
}

/* ---------- Con quién se comparte una tarea (las redondas con iniciales) ---------- */
// Personas del tablero abierto (quien lo comparte y quien ha aceptado) + la asignada
function compartidaCon(t){
  const lista = [];
  const p = persona(t.personaId); if(p) lista.push(p);
  if(typeof Nube !== 'undefined' && Nube.activa && Nube.tablero){
    const tb = Nube.tablero;
    const dentro = [...new Set([tb.duenoEmail, ...Nube.aceptados(tb)].map(e => (e||'').toLowerCase()).filter(Boolean))];
    for(const em of dentro){
      if(lista.some(x => (x.email||'').toLowerCase() === em)) continue;
      lista.push(App.personas.find(x => (x.email||'').toLowerCase() === em) || { id:'', nombre:em.split('@')[0], apellidos:'', email:em });
    }
  }
  return lista;
}
async function verGente(tid){
  const t = App.tareas.find(x => x.id === tid); if(!t) return;
  const gente = compartidaCon(t), yo = (typeof Nube !== 'undefined' && Nube.user) ? Nube.email() : '';
  const fila = (q, i) => {
    const asig = q.id && q.id === t.personaId, soy = (q.email||'').toLowerCase() === yo;
    const n = App.tareas.filter(x => q.id && x.personaId === q.id && !colDe(x.colId).hecha).length;
    return `<div class="gente-fila" data-i="${i}">
      <button class="gente-cab"><span class="avatar grande" style="background:${colorPersona(q)}">${esc(iniciales(q))}</span>
        <span class="gente-txt"><b>${esc(nombreP(q) || q.email)}${soy ? ' (tú)' : ''}</b><small>${asig ? '📌 Tiene asignada esta tarea' : q.email ? esc(q.email) : 'sin email'}</small></span><span class="gente-flecha">▾</span></button>
      <div class="gente-mas">
        ${q.email ? `<p>✉️ ${esc(q.email)}</p>` : ''}<p>📋 ${n} tarea${n === 1 ? '' : 's'} pendiente${n === 1 ? '' : 's'} en este tablero</p>
        <div class="gente-acc">
          ${!asig && q.id ? `<button class="mini-btn pri" data-acc="asignar">📌 Asignarle esta tarea</button>` : ''}
          ${q.id ? `<button class="mini-btn" data-acc="filtrar">👀 Ver sus tareas</button>` : ''}
          ${asig && q.email && !soy ? `<button class="mini-btn" data-acc="recordar">🔔 Recordatorio</button>` : ''}
        </div>
      </div></div>`;
  };
  const otros = gente.length - 1;
  await popup({ tit:'👥 ' + (otros > 0 ? 'Compartida con ' + gente.length + ' personas' : 'Asignada'),
    html:`<p class="gris" style="font-size:13.5px;margin-bottom:8px">«${esc(t.titulo)}»</p>
      <div class="gente-redondas">${gente.map((q, i) => `<button class="avatar grande" data-r="${i}" style="background:${colorPersona(q)}" title="${esc(nombreP(q))}">${esc(iniciales(q))}</button>`).join('')}</div>
      <div class="gente-lista">${gente.map(fila).join('')}</div>`,
    botones:[{ txt:'Cerrar', val:null }],
    alAbrir:(c, fin) => {
      const abrirFila = i => $$('.gente-fila', c).forEach(f => f.classList.toggle('abierta', f.dataset.i == i && !f.classList.contains('abierta')));
      $$('.gente-cab', c).forEach(b => b.onclick = () => abrirFila(b.closest('.gente-fila').dataset.i));
      $$('[data-r]', c).forEach(b => b.onclick = () => { abrirFila(b.dataset.r); const f = $(`.gente-fila[data-i="${b.dataset.r}"]`, c); f && f.scrollIntoView({ block:'nearest', behavior:'smooth' }); });
      $$('[data-acc]', c).forEach(b => b.onclick = async () => {
        const q = gente[+b.closest('.gente-fila').dataset.i];
        if(b.dataset.acc === 'asignar'){ t.personaId = q.id; anotar(t, '👤 Asignada a ' + q.nombre); await guardarTarea(t); pintarTodo(); fin(null); toast('📌 Asignada a ' + q.nombre); }
        if(b.dataset.acc === 'filtrar'){ App.filtro = 'p:' + q.id; pintarTodo(); fin(null); }
        if(b.dataset.acc === 'recordar'){ fin(null); await contarMedia(); Correo.recordatorio(t); t.recordado = Date.now(); anotar(t, '🔔 Recordatorio enviado a ' + q.nombre); await guardarTarea(t); pintarTodo(); }
      });
      if(gente.length === 1) abrirFila(0);
    } });
}

/* ---------- Arrastrar tarjetas entre columnas ---------- */
function iniciarArrastre(){
  const tab = $('#tablero');
  // V19.6.1 · dedo sobre el tablero o las etiquetas: se apunta para no redibujar debajo del dedo
  const tocar = () => { App.tocando = Date.now(); };
  tab.addEventListener('touchstart', tocar, { passive:true, capture:true });
  $('#chipsCols') && $('#chipsCols').addEventListener('touchstart', tocar, { passive:true, capture:true });
  document.addEventListener('touchmove', () => { if(App.tocando) App.tocando = Date.now(); }, { passive:true, capture:true });
  const soltarDedo = e => { if(App.tocando && (!e.touches || !e.touches.length)){ App.tocando = 0; setTimeout(pintarTodo, 30); } };
  document.addEventListener('touchend', soltarDedo, { capture:true }); document.addEventListener('touchcancel', soltarDedo, { capture:true });
  document.addEventListener('visibilitychange', () => { App.tocando = 0; });
  let st = null, bucle = null;

  // V19.4: quita restos de arrastres anteriores (fantasmas y huecos que se quedaban pegados)
  const limpiarRestos = () => { $$('body > .fantasma').forEach(g => g.remove()); $$('#tablero .hueco').forEach(h => h.remove()); $$('#tablero .tarjeta').forEach(c => { if(c.style.display === 'none') c.style.display = ''; }); };
  const empezar = (x, y) => {
    // V19.6.1: si el tablero se ha redibujado mientras pulsabas, se usa la tarjeta nueva (la misma tarea)
    let card = st.card;
    if(!card.isConnected){ const id = card.dataset.id; card = [...tab.querySelectorAll('.tarjeta')].find(c => c.dataset.id === id); if(!card){ st = null; return; } st.card = card; }
    const r = card.getBoundingClientRect();
    if(r.width < 30 || r.height < 10){ st = null; return; }
    limpiarRestos();
    st.activo = true; st.offX = x - r.left; st.offY = y - r.top; st.x = x; st.y = y;
    const g = card.cloneNode(true); g.classList.add('fantasma');
    g.style.width = r.width+'px'; g.style.left = r.left+'px'; g.style.top = r.top+'px';
    document.body.appendChild(g); st.ghost = g;
    st.hueco = document.createElement('div'); st.hueco.className = 'hueco'; st.hueco.style.height = r.height+'px';
    card.parentNode.insertBefore(st.hueco, card);
    card.style.display = 'none';
    tab.style.scrollSnapType = 'none';
    document.body.style.userSelect = 'none';
    if(navigator.vibrate) try{ navigator.vibrate(15); }catch(e){}
    bucle = requestAnimationFrame(autoScroll);
  };
  const autoScroll = () => {
    if(!st || !st.activo) return;
    const m = 50, W = innerWidth;
    if(st.x < m) tab.scrollLeft -= 14; else if(st.x > W - m) tab.scrollLeft += 14;
    const lista = st.lista;
    if(lista){ const r = lista.getBoundingClientRect(); if(st.y < r.top + 40) lista.scrollTop -= 10; else if(st.y > r.bottom - 40) lista.scrollTop += 10; }
    situar();
    bucle = requestAnimationFrame(autoScroll);
  };
  // V20.24: la columna se busca por su posición, no por «lo que hay debajo del ratón». Antes, si soltabas en el hueco entre dos
  // columnas, encima del aviso «Movida a…» o del botón «Nueva tarea», no encontraba ninguna y la tarea se quedaba donde estaba.
  const colEn = x => { let mejor = null, dist = Infinity;
    for(const c of $$('.columna', tab)){ const r = c.getBoundingClientRect(), d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; if(d < dist){ dist = d; mejor = c; } }
    return mejor; };
  const situar = () => {
    const col = colEn(st.x);
    $$('.columna.encima').forEach(c => c !== col && c.classList.remove('encima'));
    if(!col) return;
    col.classList.add('encima');
    const lista = col.querySelector('.col-lista'); st.lista = lista;
    st.hueco.style.setProperty('--cc', col.style.getPropertyValue('--cc'));
    $$('.tarjeta', tab).forEach(c => { if(c.dataset.id === st.card.dataset.id && c.style.display !== 'none') c.style.display = 'none'; });   // si se ha redibujado
    const cards = $$('.tarjeta', lista).filter(c => c.style.display !== 'none');
    let antes = null;
    for(const c of cards){ const r = c.getBoundingClientRect(); if(st.y < r.top + r.height/2){ antes = c; break; } }
    const vacia = lista.querySelector('.col-vacia'); if(vacia) vacia.style.display = 'none';
    if(antes){ if(st.hueco.nextSibling !== antes) lista.insertBefore(st.hueco, antes); }
    else if(st.hueco.parentNode !== lista || st.hueco.nextElementSibling && st.hueco.nextElementSibling.classList.contains('tarjeta')) lista.appendChild(st.hueco);
  };
  const mover = (x, y) => {
    st.x = x; st.y = y; App.tocando = Date.now();   // V20.20: mientras arrastras (también con el ratón) el tablero no se redibuja debajo (máx. 4 s quieto)
    st.ghost.style.left = (x - st.offX)+'px'; st.ghost.style.top = (y - st.offY)+'px';
  };
  const soltar = async () => {
    cancelAnimationFrame(bucle);
    // V20.20: si justo antes de soltar se ha redibujado el tablero, el hueco se vuelve a poner donde está el puntero
    if(st && st.hueco && !st.hueco.isConnected){ try{ situar(); }catch(e){} }
    else if(st && st.hueco){ try{ situar(); }catch(e){} }   // V20.21: siempre con el último punto (si sueltas muy deprisa, el hueco aún no había llegado)
    App.tocando = 0;
    const yo = st; st = null;
    const { card, hueco, ghost } = yo;
    ghost.remove(); tab.style.scrollSnapType = ''; document.body.style.userSelect = '';
    $$('.columna.encima').forEach(c => c.classList.remove('encima'));
    App.ignorarClick = true; setTimeout(() => App.ignorarClick = false, 80);
    const id = card.dataset.id, t = App.tareas.find(x => x.id === id);
    const lista = hueco.isConnected ? hueco.parentNode : null, col = lista && lista.closest('.columna');
    // V19.6.1: el orden se saca de dónde está el hueco (aunque el tablero se haya redibujado durante el arrastre)
    const ids = [];
    if(lista) for(const n of lista.children){ if(n === hueco) ids.push(id); else if(n.classList && n.classList.contains('tarjeta') && n.dataset.id !== id) ids.push(n.dataset.id); }
    hueco.remove(); limpiarRestos();
    if(t && col && ids.includes(id)){
      const antes = t.colId, nueva = col.dataset.c, cambiadas = [];
      ids.forEach((tid, i) => { const x = App.tareas.find(z => z.id === tid); if(x && (x.orden !== i || x.id === id)){ x.orden = i; cambiadas.push(x); } });
      if(antes !== nueva){
        if(!colDe(antes).hecha) t.colPrev = antes;
        t.colId = nueva;
        anotar(t, (colDe(nueva).hecha ? '✅ ' : '➡️ ') + 'De «' + colDe(antes).nombre + '» a «' + colDe(nueva).nombre + '»');
        if(colDe(nueva).hecha && !colDe(antes).hecha){ t.hechaEn = Date.now(); Fiesta.celebrar(t); }
        toast('Movida a «'+colDe(nueva).nombre+'»');
      }
      const ahora = Date.now(); cambiadas.forEach(x => { x.actualizada = ahora; Recientes.apuntar(x); });   // V20.24: antes de nada, para que un aviso atrasado de la nube no la devuelva
      pintarTodo();
      // V20.20: la tarea movida va la primera y todas se guardan de una vez (antes, una detrás de otra: mientras se
      // guardaban las demás, la nube podía volver a pintar la tarjeta en su columna de antes y había que repetirlo)
      cambiadas.sort((a, b) => (a.id === id ? -1 : b.id === id ? 1 : 0));
      try{ await DB.ponerVarios('tareas', cambiadas.map(limpiaTarea)); }
      catch(e){ console.warn(e); try{ for(const x of cambiadas) await guardarTarea(x); }catch(e2){ console.warn(e2); } }
    }
    pintarTodo();
  };
  const cancelar = () => {
    if(!st) return; clearTimeout(st.timer); App.tocando = 0;
    const yo = st; st = null;
    if(yo.activo){ cancelAnimationFrame(bucle); yo.ghost && yo.ghost.remove(); yo.hueco && yo.hueco.remove(); yo.card.style.display=''; tab.style.scrollSnapType=''; document.body.style.userSelect=''; }
    limpiarRestos(); pintarTodo();
  };

  // Ratón (ordenador)
  tab.addEventListener('mousedown', e => {
    if(e.button !== 0) return;
    const c = e.target.closest('.tarjeta'); if(!c) return;   // V20.24: también si la coges por la bolita (un clic sin mover sigue marcándola como hecha)
    if(!e.target.closest('input, textarea, select, [contenteditable="true"]')) e.preventDefault();   // V20.21: sin seleccionar texto ni arrastre del navegador
    st = { card:c, x0:e.clientX, y0:e.clientY };
  });
  tab.addEventListener('dragstart', e => { if(e.target.closest && e.target.closest('.tarjeta')) e.preventDefault(); });
  addEventListener('mousemove', e => {
    if(!st) return;
    if(!e.buttons){ if(st.activo) soltar(); else st = null; return; }   // se soltó el botón sin que llegara el mouseup
    if(!st.activo){ if(Math.hypot(e.clientX-st.x0, e.clientY-st.y0) < 7) return; empezar(st.x0, st.y0); if(!st) return; }
    e.preventDefault(); mover(e.clientX, e.clientY);
  });
  addEventListener('mouseup', e => { if(!st) return;
    // V20.24: un movimiento rapidísimo puede llegar sin ningún aviso de «ratón movido» entre pulsar y soltar
    if(!st.activo && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) >= 7){ empezar(st.x0, st.y0); if(!st) return; mover(e.clientX, e.clientY); }
    if(st.activo){ st.x = e.clientX; st.y = e.clientY; soltar(); } else st = null; });
  // Si el ratón se suelta fuera de la ventana o se cambia de ventana, no dejar nada colgado
  addEventListener('blur', () => { if(st && st.activo) cancelar(); else st = null; });
  addEventListener('keydown', e => { if(e.key === 'Escape' && st && st.activo) cancelar(); });

  // Dedo (móvil): mantener pulsado un momento y arrastrar
  tab.addEventListener('touchstart', e => {
    const c = e.target.closest('.tarjeta'); if(!c || e.touches.length > 1 || e.target.closest('.t-check')) return;
    const t = e.touches[0];
    st = { card:c, x0:t.clientX, y0:t.clientY };
    st.timer = setTimeout(() => { if(st && !st.activo){ empezar(st.x0, st.y0); if(st) mover(st.x0, st.y0); } }, 380);
  }, { passive:true });
  document.addEventListener('touchmove', e => {
    if(!st) return;
    const t = e.touches[0];
    if(!st.activo){ if(Math.hypot(t.clientX-st.x0, t.clientY-st.y0) > 8){ clearTimeout(st.timer); st = null; } return; }
    e.preventDefault(); mover(t.clientX, t.clientY);
  }, { passive:false });
  document.addEventListener('touchend', e => {
    if(!st) return; clearTimeout(st.timer);
    if(st.activo){ e.preventDefault(); soltar(); } else st = null;
  });
  document.addEventListener('touchcancel', cancelar);
  tab.addEventListener('contextmenu', e => { if(e.target.closest('.tarjeta')) e.preventDefault(); });

  // Clics
  tab.addEventListener('click', e => {
    if(App.ignorarClick) return;
    const chk = e.target.closest('.t-check'); if(chk){ e.stopPropagation(); alternarHecha(chk.closest('.tarjeta').dataset.id); return; }
    const gen = e.target.closest('[data-gente]'); if(gen){ e.stopPropagation(); verGente(gen.dataset.gente); return; }
    const add = e.target.closest('[data-add]'); if(add){ abrirEditor(null, add.dataset.add); return; }
    const c = e.target.closest('.tarjeta'); if(c) abrirEditor(c.dataset.id);
  });
}

/* ---------- Editor de tarea ---------- */
let selColorTarea = null;
/* Varias personas asignadas: la del desplegable es la principal (la del email); debajo, discretamente, todas */
function asignadas(t){ return [...new Set([t.personaId, ...(t.personas || [])].filter(id => id && persona(id)))]; }
function pintarAsig(){
  const as = (App.ed && App.ed.asig) || [], el = $('#edAsig'); if(!el) return;
  el.innerHTML = as.length ? `<span class="ed-asig-t">👥 ${as.length > 1 ? 'Asignada a ' + as.length + ':' : 'Asignada a:'}</span>${as.map(id => `<span class="ed-asig-c">${esc(nombreP(persona(id)))}<button type="button" data-quitarasig="${id}" aria-label="Quitar">✕</button></span>`).join('')}<small>Elige otra persona arriba para añadirla también</small>` : '';
}
function opcionesPersonas(sel){
  return '<option value="">— Nadie —</option>' + App.personas.slice().sort((a,b)=>nombreP(a).localeCompare(nombreP(b))).map(p => `<option value="${esc(p.id)}" ${p.id===sel?'selected':''}>${esc(nombreP(p))}${p.email?'':' (sin email)'}</option>`).join('');
}
function tabEditor(t){
  $$('#edTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $$('#editor .tab-pan').forEach(p => p.classList.toggle('on', p.dataset.p === t));
  $('#editor .hoja-scroll').scrollTop = 0;
  if(t === 'fotos') pintarFotos();
  if(t === 'videos') pintarVideos();
  if(t === 'audios') pintarAudios();
}

async function abrirEditor(id, colId){
  let t;
  if(id){ t = structuredClone(limpiaTarea(App.tareas.find(x => x.id === id))); App.ed = { t, nueva:false, mediaNueva:false }; }
  else {
    const primera = (colId && colDe(colId)) || columnas().find(c => c.id === 'nueva') || columnas().find(c => c.visible && !c.hecha) || columnas()[0];
    t = { id:nuevoId('t'), titulo:'', notas:'', colId:primera.id, color:'', prio:0, ini:'', fin:'', personaId:'', email:false, subs:[], creada:Date.now(), orden:-Date.now() };
    App.ed = { t, nueva:true, mediaNueva:false };
  }
  $('#edCab').textContent = App.ed.nueva ? 'Nueva tarea' : 'Editar tarea';
  $('#edTitulo').value = t.titulo; $('#edNotas').innerHTML = notaHtml(t); _rangoNota = null;
  $('#edCol').innerHTML = columnas().map(c => `<option value="${esc(c.id)}" ${c.id===t.colId?'selected':''}>${esc(c.nombre)}${c.visible?'':' (oculta)'}</option>`).join('');
  $$('.paleta-tarea-tools').forEach(e => e.remove());
  selColorTarea = selectorColorTarea(t.color);
  $$('#edPrio button').forEach(b => b.classList.toggle('on', +b.dataset.p === (t.prio||0)));
  $('#edIni').value = t.ini || ''; $('#edFin').value = t.fin || '';
  Avisos.pintarEditor(t);
  Listas.rotuloTarea(t);
  $('#edPersona').innerHTML = opcionesPersonas(t.personaId);
  App.ed.asig = asignadas(t); pintarAsig();
  $('#edEmail').checked = false;
  pintarSubs(); pintarDur(); pintarEmail(); pintarPunto();
  App.ed.pend = []; App.ed.acc = new Set(); pintarAcciones();
  pintarHistorial();
  pintarTableroTarea();
  $('#edBorrarFila').hidden = App.ed.nueva; $('#edDup').style.display = App.ed.nueva ? 'none' : '';
  await contarEditor();
  await pintarFotosNota();
  tabEditor('tarea');
  abrir('editor');
  if(App.ed.nueva) setTimeout(() => $('#edTitulo').focus(), 300);
}
function pintarPunto(){ $('#edPunto').style.background = colDe($('#edCol').value).color; }
// Las fechas vacías se ven como «Sin fecha» (Safari, si no, enseña la de hoy en gris)
function marcarFechas(){ for(const id of ['edIni','edFin']){ const i = $('#'+id); i.parentNode.classList.toggle('vacia', !i.value); } Avisos.marcar(); }
function pintarDur(){
  marcarFechas();
  const a = $('#edIni').value, b = $('#edFin').value, el = $('#edDur');
  if(a && b){
    const n = difDias(a, b);
    el.textContent = n < 0 ? '⚠️ La fecha fin es anterior al inicio (se cambiarán de orden al guardar)' : '⏱ Ocupa '+(n+1)+' día'+(n?'s':'') + (n>=7 ? ' ('+Math.floor((n+1)/7)+' sem.)' : '');
  } else el.textContent = a ? 'Solo inicio: se verá en el calendario ese día' : b ? 'Solo fecha fin: se verá en el calendario ese día' : '';
}
function pintarEmail(){
  const p = persona($('#edPersona').value);
  const fila = $('#edEmailFila');
  fila.classList.toggle('desactivado', !(p && p.email));
  if(!(p && p.email)) $('#edEmail').checked = false;
  $('#edEmailInfo').textContent = p ? (p.email ? (Correo.hayEmailJS() ? 'Se le enviará solo a ' : 'Se abrirá tu correo con todo listo para ') + p.email : 'Esta persona no tiene email') : 'Elige antes a quién se asigna';
  $('#edRecordar').disabled = false;
}
function pintarSubs(){
  const subs = App.ed.t.subs || [];
  const ok = subs.filter(s => s.ok).length;
  $('#edSubInfo').textContent = subs.length ? ok+' de '+subs.length+' hechos' : '(opcional) divide la tarea en pasos';
  $('#edProg').style.width = subs.length ? Math.round(ok/subs.length*100)+'%' : '0';
  $('#edProg').parentNode.style.display = subs.length ? '' : 'none';
  $('#edSubs').innerHTML = subs.map((s,i) => `<li class="${s.ok?'ok':''}" data-i="${i}"><button class="sc">${s.ok?'✓':''}</button><span>${esc(s.t)}</span><button class="sx" aria-label="Quitar">✕</button></li>`).join('');
}
function añadirSub(){
  const v = $('#edSubNuevo').value.trim(); if(!v) return;
  (App.ed.t.subs = App.ed.t.subs || []).push({ t:v, ok:false });
  $('#edSubNuevo').value = ''; pintarSubs(); $('#edSubNuevo').focus();
}
async function contarEditor(){
  const id = App.ed.t.id;
  const [f, v, a] = await Promise.all(['fotos','videos','audios'].map(x => DB.deTarea(x, id)));
  $('#nFotos').textContent = f.length || ''; $('#nVideos').textContent = v.length || ''; $('#nAudios').textContent = a.length || '';
  return { f, v, a };
}

/* Fotos y vídeos en el editor */
const _urls = [];
function urlDe(blob){ const u = URL.createObjectURL(blob); _urls.push(u); return u; }
function soltarUrls(){ while(_urls.length) URL.revokeObjectURL(_urls.pop()); }
async function pintarFotos(){
  const l = (await DB.deTarea('fotos', App.ed.t.id)).sort((a,b) => a.fecha-b.fecha);
  $('#nFotos').textContent = l.length || '';
  const tot = l.reduce((s,x) => s+x.size, 0), ori = l.reduce((s,x) => s+(x.original||x.size), 0);
  $('#fotosInfo').textContent = l.length ? `${l.length} foto${l.length>1?'s':''} · ocupan ${tamTxt(tot)}${ori>tot ? ' (sin aligerar serían '+tamTxt(ori)+')' : ''}` : 'Las fotos se aligeran solas antes de guardarse.';
  $('#galFotos').innerHTML = l.length ? l.map(f => `<div class="mini" data-id="${esc(f.id)}">${(f.mini||f.blob) ? `<img src="${urlDe(f.mini||f.blob)}" alt="">` : '<span class="play">⏳</span>'}<span class="pes">${tamTxt(f.size)}</span></div>`).join('') : '<div class="vacio">📷 Todavía no hay fotos en esta tarea</div>';
  $$('#galFotos .mini').forEach(m => m.onclick = () => verMedia('fotos', m.dataset.id));
}
async function pintarVideos(){
  const l = (await DB.deTarea('videos', App.ed.t.id)).sort((a,b) => a.fecha-b.fecha);
  $('#nVideos').textContent = l.length || '';
  const tot = l.reduce((s,x) => s+x.size, 0), ori = l.reduce((s,x) => s+(x.original||x.size), 0);
  $('#videosInfo').textContent = l.length ? `${l.length} vídeo${l.length>1?'s':''} · ocupan ${tamTxt(tot)}${ori>tot ? ' (sin aligerar serían '+tamTxt(ori)+')' : ''}` : 'Los vídeos se aligeran (tamaño y calidad) antes de guardarse. Tarda lo mismo que dura el vídeo.';
  $('#galVideos').innerHTML = l.length ? l.map(v => `<div class="mini" data-id="${esc(v.id)}">${v.poster ? `<img src="${urlDe(v.poster)}" alt="">` : ''}<span class="play">▶</span><span class="pes">${durTxt(v.dur)} · ${tamTxt(v.size)}</span></div>`).join('') : '<div class="vacio">🎬 Todavía no hay vídeos en esta tarea</div>';
  $$('#galVideos .mini').forEach(m => m.onclick = () => verMedia('videos', m.dataset.id));
}
async function pintarAudios(){
  const l = (await DB.deTarea('audios', App.ed.t.id)).sort((a,b) => a.fecha-b.fecha);
  $('#nAudios').textContent = l.length || '';
  const tot = l.reduce((s,x) => s+(x.size||0), 0);
  $('#audiosInfo').textContent = l.length ? `${l.length} nota${l.length>1?'s':''} de audio · ocupan ${tamTxt(tot)}` : 'Graba una nota de voz: la escuchas y decides si la guardas.';
  $('#listaAudios').innerHTML = l.length ? l.map(a => `<div class="audio-fila" data-id="${esc(a.id)}">
      <div class="audio-cab"><b>🎙️ ${new Date(a.fecha).toLocaleDateString('es-ES',{day:'numeric',month:'short'})} · ${new Date(a.fecha).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</b>
      <small>${durTxt(a.dur)} · ${tamTxt(a.size)}${a.autorNombre ? ' · ' + esc(a.autorNombre.split(' ')[0]) : ''}</small>
      <button class="ico-b peligro" data-borrar="${esc(a.id)}" aria-label="Borrar">🗑</button></div>
      ${a.blob ? `<audio controls preload="metadata" src="${urlDe(a.blob)}"></audio>` : `<button class="mini-btn" data-cargar="${esc(a.id)}">▶ Escuchar</button>`}
    </div>`).join('') : '<div class="vacio">🎙️ Todavía no hay notas de audio en esta tarea</div>';
  $$('#listaAudios [data-cargar]').forEach(b => b.onclick = async () => { b.textContent = '⏳ Cargando…'; const o = await DB.uno('audios', b.dataset.cargar); if(o && o.blob){ const au = document.createElement('audio'); au.controls = true; au.src = urlDe(o.blob); b.replaceWith(au); au.play().catch(()=>{}); } else b.textContent = '⚠️ No se pudo cargar'; });
  $$('#listaAudios [data-borrar]').forEach(b => b.onclick = async () => {
    if(!await popConfirmar('¿Borrar la nota de audio?', 'No se podrá recuperar.', 'Borrar')) return;
    await DB.borrar('audios', b.dataset.borrar); apuntar('🗑 Nota de audio borrada'); pintarHistorial(); pintarAudios(); contarMedia().then(pintarTodo);
  });
}
function pintarMedia(tipo){ ({ fotos:pintarFotos, videos:pintarVideos, audios:pintarAudios })[tipo](); }
let _visor = null;
async function verMedia(tipo, id){
  const o = await DB.uno(tipo, id); if(!o) return;
  _visor = { tipo, id };
  const u = o.blob ? urlDe(o.blob) : null;
  if(!u){ toast('⏳ Aún se está subiendo o no hay conexión. Prueba en un momento.'); return; }
  $('#visorCont').innerHTML = tipo === 'fotos' ? `<img src="${u}" alt="">` : `<video src="${u}" controls playsinline autoplay></video>`;
  $('#visorInfo').textContent = (o.w && o.h ? o.w+'×'+o.h+' · ' : '') + tamTxt(o.size) + (o.dur ? ' · '+durTxt(o.dur) : '');
  $('#visor').classList.add('abierto');
}
function cerrarVisor(){ const v = $('#visorCont video'); if(v) v.pause(); $('#visorCont').innerHTML = ''; $('#visor').classList.remove('abierto'); _visor = null; }

async function subirFotos(files){
  if(!files.length || !App.ed || App.ed.subiendoFotos) return;
  const ed = App.ed; ed.subiendoFotos = true;
  $('#edGuardar').disabled = true;
  try{
  App.ed.mediaNueva = true;
  $('#fotosInfo').textContent = 'Aligerando fotos…';
  const r = await guardarFotos(Array.from(files), App.ed.t.id, App.ajustes.calidadFoto, (i,n) => $('#fotosInfo').textContent = `Aligerando foto ${i} de ${n}…`);
  if(App.ed !== ed) return;
  await pintarFotos(); await pintarFotosNota(); tabEditor('tarea');
  if(r.n){ apuntar('📷 ' + r.n + (r.n > 1 ? ' fotos añadidas' : ' foto añadida')); pintarHistorial(); }
  if(r.n) toast(`📷 ${r.n} foto${r.n>1?'s':''}: de ${tamTxt(r.antes)} a ${tamTxt(r.despues)}`);
  } finally { ed.subiendoFotos = false; $('#edGuardar').disabled = false; }
}
async function subirVideo(file){
  if(!file) return;
  App.ed.mediaNueva = true;
  const caja = $('#vidProg'); caja.hidden = false;
  $('#vidProgTxt').textContent = `Aligerando vídeo (${tamTxt(file.size)})… no cierres la app`;
  $('#vidProgBar').style.width = '0';
  try{
    const r = await guardarVideo(file, App.ed.t.id, App.ajustes.calidadVideo, p => { $('#vidProgBar').style.width = Math.round(p*100)+'%'; });
    apuntar('🎬 Vídeo añadido'); pintarHistorial();
    toast(r.aligerado ? `🎬 Vídeo: de ${tamTxt(r.original)} a ${tamTxt(r.size)}` : '🎬 Vídeo guardado (ya era ligero)');
  }catch(e){
    if(e.message !== 'cancelado'){
      console.warn(e);
      const si = await popConfirmar('No se pudo aligerar', 'Este navegador no ha podido aligerar el vídeo. ¿Lo guardo tal cual ('+tamTxt(file.size)+')?', 'Guardar tal cual');
      if(si){ apuntar('🎬 Vídeo añadido'); pintarHistorial(); await DB.poner('videos', { id:nuevoId('v'), tareaId:App.ed.t.id, blob:file, poster:null, size:file.size, original:file.size, tipo:file.type, nombre:file.name, fecha:Date.now() }); }
    } else toast('Vídeo cancelado');
  }
  caja.hidden = true;
  await pintarVideos();
}

function leerEditor(){
  const t = App.ed.t;
  t.titulo = $('#edTitulo').value.trim();
  const rn = ricoLimpio($('#edNotas')); t.notas = rn.txt.trim();
  if(/<b>/.test(rn.html)) t.notasHtml = rn.html.trim(); else delete t.notasHtml;
  if(!t.titulo && t.notas) t.titulo = t.notas.split('\n')[0].slice(0, 80);
  t.colId = $('#edCol').value;
  t.color = selColorTarea.valor;
  t.prio = +($('#edPrio .on')?.dataset.p || 0);
  t.ini = $('#edIni').value; t.fin = $('#edFin').value;
  if(t.ini && t.fin && t.fin < t.ini){ const x = t.ini; t.ini = t.fin; t.fin = x; }
  { const as = (App.ed && App.ed.asig) || [], sel = $('#edPersona').value; t.personas = as.slice(); t.personaId = as.includes(sel) ? sel : (as[0] || ''); }
  Avisos.leerEditor(t, App.tareas.find(x => x.id === t.id));
  return t;
}

async function guardarEditor(){
  if(!App.ed || App.ed.subiendoFotos) return;
  const t = leerEditor();
  if(!t.titulo){ $('#edTitulo').focus(); toast('✏️ Escribe qué hay que hacer'); return; }
  const previa = App.tareas.find(x => x.id === t.id);
  if(previa && previa.colId !== t.colId){
    if(!colDe(previa.colId).hecha) t.colPrev = previa.colId;
    if(colDe(t.colId).hecha && !colDe(previa.colId).hecha){ t.hechaEn = Date.now(); setTimeout(() => Fiesta.celebrar(t), 350); }
    t.orden = -Date.now();
  }
  const enviar = $('#edEmail').checked;
  if(App.ed.nueva){ anotar(t, '✨ Creada en «' + colDe(t.colId).nombre + '»'); Avisos.cambios({}, t).forEach(x => anotar(t, x)); }
  else if(previa) cambiosTarea(previa, t).forEach(x => anotar(t, x));
  (App.ed.pend || []).forEach(x => anotar(t, x));
  if(enviar){ const p = persona(t.personaId); anotar(t, '📧 Email enviado' + (p ? ' a ' + nombreP(p) : '')); }
  if(enviar) t.emailEnviado = Date.now();
  if(App.ed.recordado) t.recordado = App.ed.recordado;
  await guardarTarea(t);
  const i = App.tareas.findIndex(x => x.id === t.id);
  if(i >= 0) App.tareas[i] = t; else App.tareas.push(t);
  Voz.parar(); cerrar('editor'); soltarUrls();
  await contarMedia(); pintarTodo();
  toast(App.ed.nueva ? '✨ Tarea creada' : '💾 Guardada');
  if(enviar) Correo.tarea(t);
  const acc = App.ed.acc ? [...App.ed.acc] : [];
  App.ed = null;
  if(acc.length) setTimeout(() => accionesTrasGuardar(t, acc), 350);
}
function pintarAcciones(){
  const A = (App.ed && App.ed.acc) || new Set();
  [['#edIcs','ics'],['#edTeams','teams'],['#edDup','dup'],['#edALista','lista']].forEach(([s, k]) => { const b = $(s); if(b){ b.classList.toggle('marcado', A.has(k)); b.setAttribute('aria-pressed', A.has(k)); } });
  const n = $('#edAccNota'); if(n) n.hidden = !A.size;
}
// Lo marcado se hace después de guardar, por orden: calendario, duplicar, lista y Teams
async function accionesTrasGuardar(t, acc0){
  const g = App.tareas.find(x => x.id === t.id) || t;
  // antes de hacerlo, se puede repensar: quitar alguno o cancelarlo todo
  const NOM = { ics:['📅','Al calendario del móvil','Se descarga el evento con sus avisos y se apunta también en tu Agenda'], dup:['⧉','Duplicar','Se crea una copia de la tarea'],
    lista:['📝','Pasar a una lista','Te preguntará a qué lista'], teams:['📹','Reunión de Teams','Se abre la reunión rellenada para enviarla'] };
  const orden = ['ics','dup','lista','teams'].filter(k => acc0.includes(k));
  const acc = await popup({ tit:'✓ Tarea guardada', html:`<p>«${esc(g.titulo || '')}». Ahora se hará lo que marcaste:</p>
      <div class="acc-lista">${orden.map(k => `<label class="check" style="margin-top:6px"><input type="checkbox" data-acc="${k}" checked><span class="caja"></span><span>${NOM[k][0]} ${NOM[k][1]}<small>${NOM[k][2]}</small></span></label>`).join('')}</div>
      <p class="aj-ayuda" style="margin-top:8px">Quita la marca de lo que ya no quieras.</p>`,
    botones:[{ txt:'Cancelar', val:null }, { txt:'Hacerlo', cls:'btn-pri', val:c => $$('[data-acc]', c).filter(x => x.checked).map(x => x.dataset.acc) }] });
  if(!acc || !acc.length){ toast('Cancelado: la tarea está guardada, sin hacer nada más'); return; }
  try{
    if(acc.includes('ics')) exportarIcs(g);
    if(acc.includes('dup')) await duplicarTarea(g);
    if(acc.includes('lista')) await Listas.desdeTarea(g);
    if(acc.includes('teams')) Teams.desdeTarea(App.tareas.find(x => x.id === t.id) || g);
  }catch(e){ console.warn(e); }
}
async function cancelarEditor(){
  if(App.ed?.subiendoFotos){ toast('Espera a que terminen de guardarse las fotos'); return; }
  Voz.parar();
  if(App.ed && !App.ed.nueva && (App.ed.pend || []).length){
    const o = App.tareas.find(x => x.id === App.ed.t.id);
    if(o){ App.ed.pend.forEach(x => anotar(o, x)); await guardarTarea(o); }
  }
  if(App.ed && App.ed.nueva && App.ed.mediaNueva){
    for(const x of ['fotos','videos','audios']) await DB.borrarDeTarea(x, App.ed.t.id);
  }
  cerrar('editor'); soltarUrls(); App.ed = null;
  await contarMedia(); pintarTodo();
}

/* Borrar (con una ventanita para confirmar y «Deshacer» unos segundos) */
async function borrarTarea(id){
  const t = (App.ed && App.ed.t && App.ed.t.id === id && !App.ed.nueva) ? App.tareas.find(x => x.id === id) : App.tareas.find(x => x.id === id);
  if(!t) return;
  const n = { fotos:0, videos:0, audios:0 }; let bytes = 0;
  for(const x of Object.keys(n)){ try{ const l = await DB.deTarea(x, id); n[x] = l.length; bytes += l.reduce((s, m) => s + (m.size || 0), 0); }catch(e){} }
  const col = colDe(t.colId), color = t.color || col.color;
  const trozos = [n.fotos && `📷 ${n.fotos} foto${n.fotos > 1 ? 's' : ''}`, n.videos && `🎬 ${n.videos} vídeo${n.videos > 1 ? 's' : ''}`, n.audios && `🎙️ ${n.audios} audio${n.audios > 1 ? 's' : ''}`].filter(Boolean);
  const subs = (t.subs || []).length;
  const ok = await popup({ tit:'',
    html:`<div class="borrar-pop">
      <div class="bp-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="bp-tapa" d="M4 6.5h16M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7"/><path d="M6 6.5l.9 12.6c.1 1 .9 1.9 2 1.9h6.2c1.1 0 1.9-.9 2-1.9L18 6.5M10 10.5v6.5M14 10.5v6.5"/></svg></div>
      <div class="bp-tit">¿Borrar esta tarea?</div>
      <div class="bp-tarjeta" style="--c:${esc(color)};--b:${esc(col.color)}">
        <b>${esc(t.titulo || 'Sin título')}</b>
        <span class="bp-col"><i></i>${esc(col.nombre)}</span>
      </div>
      <ul class="bp-lista">
        ${trozos.length ? `<li>Se borrarán también ${trozos.join(', ')}</li>` : ''}
        ${subs ? `<li>☑️ ${trozos.length ? 'y' : 'Se borrará con'} ${subs > 1 ? 'sus ' + subs + ' pasos' : 'su paso'}</li>` : ''}
        ${bytes ? `<li class="bp-libre">✨ Liberarás <b>${tamTxt(bytes)}</b> de espacio</li>` : ''}
        <li class="bp-nota">Tendrás unos segundos para deshacerlo.</li>
      </ul>
    </div>`,
    botones:[{ txt:'Cancelar', val:false }, { txt:'🗑 Sí, borrar', cls:'btn-borrar', val:true }] });
  if(!ok) return;
  App.tareas = App.tareas.filter(x => x.id !== id); Recientes.quitar(id);
  await DB.borrar('tareas', id);
  if(App.ed && App.ed.t && App.ed.t.id === id){ Voz.parar(); cerrar('editor'); soltarUrls(); App.ed = null; }
  pintarTodo();
  let deshecho = false;
  const tm = setTimeout(async () => { if(!deshecho){ for(const x of ['fotos','videos','audios']) await DB.borrarDeTarea(x, id); contarMedia().then(pintarTodo); } }, 7000);
  toast('🗑 Tarea borrada' + (bytes ? ' · ' + tamTxt(bytes) + ' liberados' : ''), 'Deshacer', async () => {
    deshecho = true; clearTimeout(tm);
    anotar(t, '↩️ Recuperada después de borrarla');
    App.tareas.push(t); await DB.poner('tareas', limpiaTarea(t)); pintarTodo(); toast('↩️ Recuperada');
  }, 7000);
}
async function duplicarTarea(o0){
  const o = (o0 && o0.id) ? o0 : leerEditor();
  const c = structuredClone(limpiaTarea(o));
  c.id = nuevoId('t'); c.titulo = o.titulo + ' (copia)'; c.creada = Date.now(); c.orden = -Date.now(); delete c.emailEnviado; delete c.recordado; delete c.avisos; delete c.deLista; c.hist = []; anotar(c, '⧉ Creada como copia de «' + o.titulo + '»');
  for(const tipo of ['fotos','videos','audios']){
    const l = (await DB.deTarea(tipo, o.id)).filter(x => x.blob);
    if(l.length) await DB.ponerVarios(tipo, l.map(x => ({...x, id:nuevoId(tipo[0]), tareaId:c.id})));
  }
  await guardarTarea(c); App.tareas.push(c);
  if(App.ed){ cerrar('editor'); soltarUrls(); App.ed = null; }
  await contarMedia(); pintarTodo();
  toast('⧉ Duplicada', 'Abrir', () => abrirEditor(c.id));
}

/* Mover la tarea a otro tablero (desplegable al final de la tarea) */
function pintarTableroTarea(){
  const fila = $('#edTabFila'), sel = $('#edTablero');
  const lista = (typeof Nube !== 'undefined' && Nube.activa) ? [...Nube.misTableros(), ...Nube.compartidos()] : [];
  fila.hidden = !App.ed || App.ed.nueva || lista.length < 2;
  if(fila.hidden) return;
  sel.innerHTML = lista.map(t => `<option value="${esc(t.id)}" ${t.id === Nube.tid ? 'selected' : ''}>📋 ${esc(Nube.nombreTablero(t))}${Nube.esDueno(t) ? '' : ' (de ' + esc((t.duenoNombre || t.duenoEmail || '').split(' ')[0]) + ')'}</option>`).join('');
}
async function cambiarTableroTarea(){
  const sel = $('#edTablero'), destino = sel.value;
  if(!App.ed || destino === Nube.tid) return;
  const t = leerEditor(), nom = Nube.nombreTablero(Nube.tableros[destino]);
  if(!t.titulo){ sel.value = Nube.tid; $('#edTitulo').focus(); toast('✏️ Escribe antes qué hay que hacer'); return; }
  const ok = await popConfirmar('¿Mover al tablero «' + nom + '»?', '«' + t.titulo + '» se moverá con sus fotos, vídeos y audios. Dejará de estar en este tablero y la verán las personas de «' + nom + '».', 'Mover');
  if(!ok){ sel.value = Nube.tid; return; }
  sel.disabled = true;
  try{
    const previa = App.tareas.find(x => x.id === t.id);
    if(previa) cambiosTarea(previa, t).forEach(x => anotar(t, x));
    (App.ed.pend || []).forEach(x => anotar(t, x)); App.ed.pend = [];
    anotar(t, '📋 Movida del tablero «' + Nube.nombreTablero(Nube.tablero) + '» a «' + nom + '»');
    await Nube.moverTarea(t, destino);
    Voz.parar(); cerrar('editor'); soltarUrls(); App.ed = null;
    App.tareas = App.tareas.filter(x => x.id !== t.id);
    await contarMedia(); pintarTodo();
    toast('📋 Movida a «' + nom + '»', 'Ir', () => Nube.conectar(destino), 6000);
  }catch(e){ console.warn(e); popAviso('No se pudo mover', Nube.textoError(e)); sel.value = Nube.tid; }
  sel.disabled = false;
}

/* Recordatorio por email (se puede enviar las veces que haga falta) */
async function enviarRecordatorio(){
  const t = leerEditor(), p0 = persona(t.personaId), con = App.personas.filter(p => p.email);
  const otro = !(p0 && p0.email);
  const v = await popup({ tit:'🔔 Recordatorio por email', html:`
    <label class="lbl">¿A quién?<select id="rcPara">${con.map(p => `<option value="${esc(p.id)}" ${p0 && p0.id === p.id ? 'selected' : ''}>${esc(nombreP(p))} · ${esc(p.email)}</option>`).join('')}<option value="__otro" ${otro ? 'selected' : ''}>✉️ Otro email…</option></select></label>
    <input id="rcMail" type="email" inputmode="email" placeholder="email@ejemplo.com" style="${otro ? '' : 'display:none'}">
    <label class="lbl" style="margin-top:10px">Tu mensaje (opcional)<textarea id="rcMsg" class="rc-msg" rows="3" placeholder="Por ejemplo: ¡Que no se te olvide, es para el viernes! 😊"></textarea></label>`,
    botones:[{ txt:'Cancelar', val:null }, { txt:'📧 Enviar', cls:'btn-pri',
      validar:c => { if($('#rcPara', c).value !== '__otro') return true; const m = $('#rcMail', c).value.trim(); if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)){ $('#rcMail', c).focus(); toast('✉️ Escribe un email correcto'); return false; } return true; },
      val:c => ({ id:$('#rcPara', c).value, mail:$('#rcMail', c).value.trim(), msg:$('#rcMsg', c).value.trim() }) }],
    alAbrir:c => { $('#rcPara', c).onchange = e => { $('#rcMail', c).style.display = e.target.value === '__otro' ? '' : 'none'; }; } });
  if(!v) return;
  const p = v.id === '__otro' ? { nombre:v.mail.split('@')[0], apellidos:'', email:v.mail } : persona(v.id);
  App.ed.recordado = Date.now();
  apuntar('🔔 Recordatorio enviado a ' + (nombreP(p) || p.email)); pintarHistorial();
  if(!App.ed.nueva){
    const o = App.tareas.find(x => x.id === t.id);
    if(o){ o.recordado = App.ed.recordado; await guardarTarea(o); pintarTodo(); }
  }
  await contarMedia();
  const o = App.tareas.find(x => x.id === t.id) || {};
  Correo.recordatorio({ ...t, nf:o.nf, nv:o.nv, na:o.na }, { p, mensaje:v.msg });
}

/* Añadir al calendario del móvil (.ics) */
function descargar(blob, nombre){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000);   // V20.20: 60 s (con 2 s, Safari a veces no llegaba a guardarlo)
}
function exportarIcs(t0){
  const t = (t0 && t0.id) ? t0 : leerEditor();
  // los avisos con sonido van como alarmas del calendario del móvil (suenan aunque la app esté cerrada)
  const avs = Avisos.mios(t).filter(a => a.f && !a.sonado && new Date(a.f).getTime() > Date.now()).sort((a, b) => a.f.localeCompare(b.f));
  const r = rango(t) || (avs.length ? [avs[0].f.slice(0, 10), avs[0].f.slice(0, 10)] : null);
  if(!r){ toast('📅 Pon antes una fecha o un aviso'); return; }
  const utc = f => new Date(f).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const alarmas = avs.flatMap(a => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + String(t.titulo || 'PorHacer').replace(/[,;\\]/g, ' ').replace(/\n/g, ' '), 'TRIGGER;VALUE=DATE-TIME:' + utc(a.f), 'END:VALARM']);
  const f = s => s.replace(/-/g,'');
  const e = s => String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[,;]/g, m => '\\'+m);
  const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PorHacer//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:'+t.id+'@porhacer','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',
    'DTSTART;VALUE=DATE:'+f(r[0]),'DTEND;VALUE=DATE:'+f(sumaDias(r[1],1)),
    'SUMMARY:'+e(t.titulo),'DESCRIPTION:'+e(t.notas),...alarmas,'END:VEVENT','END:VCALENDAR'].join('\r\n');
  if(avs.length) toast('📅 Con ' + avs.length + (avs.length > 1 ? ' avisos' : ' aviso') + ' que sonarán en el calendario del móvil');
  descargar(new Blob([ics], { type:'text/calendar' }), (t.titulo||'tarea').replace(/[^\w\- áéíóúñç]/gi,'').slice(0,40)+'.ics');
  aAgendaDesdeTarea(t, r[0], avs[0] && avs[0].f);
}
/* La app no puede leer el calendario del iPhone; por eso, al pasar una tarea al calendario del móvil,
   también se apunta en la Agenda de PorHacer3 (el día de inicio), una sola vez por tarea */
async function aAgendaDesdeTarea(t, dia, aviso){
  try{
    if(typeof Agenda === 'undefined' || !dia) return;
    const items = [...Agenda.notas(dia)];
    const txt = '📋 ' + (t.titulo || 'Tarea') + (t.notas ? ' — ' + String(t.notas).slice(0, 200) : '');
    const ya = items.find(it => it.tarea === t.id);
    if(ya){ ya.texto = txt; if(aviso) ya.aviso = aviso; }
    else items.push({ id:nuevoId('n'), texto:txt, color:'azul', fotos:[], creada:Date.now(), tarea:t.id, ...(aviso ? { aviso } : {}) });
    await Agenda.guardarDia(dia, items);
    toast('📒 También apuntada en tu Agenda el ' + fechaCortaB(dia), 'Ver', () => { irA('agenda'); Agenda.ponerModo('dia'); Agenda.irDia(dia); }, 5000);
  }catch(e){ console.warn('agenda desde tarea', e); }
}

/* Persona rápida desde el editor */
async function formPersona(p){
  const v = await popup({ tit: p ? 'Editar persona' : 'Nueva persona',
    html:`<input id="pNom" placeholder="Nombre" value="${esc(p?.nombre||'')}"><input id="pApe" placeholder="Apellidos" value="${esc(p?.apellidos||'')}"><input id="pMail" type="email" inputmode="email" placeholder="Email" value="${esc(p?.email||'')}">`,
    botones:[{txt:'Cancelar', val:null}, {txt:'Guardar', cls:'btn-pri',
      validar: c => { if(!$('#pNom',c).value.trim()){ $('#pNom',c).focus(); return false; } const m = $('#pMail',c).value.trim(); if(m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)){ $('#pMail',c).focus(); toast('✉️ Ese email no parece correcto'); return false; } return true; },
      val: c => ({ nombre:$('#pNom',c).value.trim(), apellidos:$('#pApe',c).value.trim(), email:$('#pMail',c).value.trim() }) }],
    alAbrir: c => setTimeout(() => $('#pNom',c).focus(), 200) });
  if(!v) return null;
  const obj = p ? Object.assign(p, v) : { id:nuevoId('p'), ...v, creada:Date.now() };
  await DB.poner('personas', obj);
  if(!p) App.personas.push(obj);
  return obj;
}

/* ---------- Arranque ---------- */
function pintarCabecera(){
  const b = $('#btnTablero'); if(!b) return;
  const on = typeof Nube !== 'undefined' && Nube.activa;
  const guardado = lsGet('ph3-tab-nombre');      // el último tablero: se ve aunque la nube aún esté conectando
  b.hidden = !on && !guardado; $('#hoyTxt').hidden = !b.hidden;
  if(on){ const nom = Nube.nombreTablero(Nube.tablero || Nube.tableros[Nube.tid]), n = Nube.invitaciones().length; lsSet('ph3-tab-nombre', nom);
    b.innerHTML = '📋 ' + esc(nom) + ' <span>▾</span>' + (n ? ' <i>' + n + '</i>' : ''); b.classList.remove('esperando'); }
  else if(guardado){ b.innerHTML = '📋 ' + esc(guardado) + ' <span>⏳</span>'; b.classList.add('esperando'); }
}
function fechaCabecera(){ const d = new Date(); const tx = DIAS[d.getDay()]+', '+d.getDate()+' de '+MESES[d.getMonth()]; $('#hoyTxt').textContent = tx.charAt(0).toUpperCase()+tx.slice(1); }
function eventos(){
  $('#btnCal').innerHTML = icono('calendario');
  { const bi = $('#btnImgNota'); if(bi) bi.onclick = () => $('#inFotos').click(); }
  $('#btnAjustes').innerHTML = icono('ajustes');
  $('#btnAjustes2').innerHTML = icono('ajustes');
  $('#icoBuscar').innerHTML = icono('buscar');
  $('#icoAjCab').innerHTML = icono('ajustes');
  $$('.mic').forEach(m => m.innerHTML = icono('mic'));
  $('#verTxt').textContent = VERSION;

  $('#fab').onclick = () => abrirEditor(null);
  $('#btnCal').onclick = () => Cal.abrir();
  $('#btnAjustes').onclick = $('#btnAjustes2').onclick = () => Ajustes.abrir();
  $('#btnFiltro').onclick = elegirFiltro;
  const q = $('#q');
  q.oninput = () => { App.q = q.value.trim(); $('.buscar').classList.toggle('con', !!q.value); pintarTodo(); };
  q.onkeydown = e => { if(e.key === 'Enter') q.blur(); };
  $('#qx').onclick = () => { q.value = ''; q.oninput(); };

  $$('[data-cerrar]').forEach(b => b.onclick = () => b.dataset.cerrar === 'editor' ? cancelarEditor() : (cerrar(b.dataset.cerrar), b.dataset.cerrar==='ajustes' && pintarTodo()));
  $$('.velo').forEach(v => v.addEventListener('click', e => { if(e.target === v && v.id !== 'editor' && v.id !== 'nube'){ v.id==='popup' ? null : cerrar(v.id); } }));

  // Editor
  $$('#edTabs button').forEach(b => b.onclick = () => tabEditor(b.dataset.t));
  $$('#edPrio button').forEach(b => b.onclick = () => { $$('#edPrio button').forEach(x => x.classList.remove('on')); b.classList.add('on'); });
  $('#edCol').onchange = pintarPunto;
  $('#edIni').onchange = $('#edFin').onchange = pintarDur;
  $$('#edAviso1, #edAviso2').forEach(i => { i.addEventListener('input', () => Avisos.marcar()); i.addEventListener('change', () => { Avisos.marcar(); if(i.value){ Avisos.pedirPermiso(); Fiesta.despertar(); } $('#edAvisoInfo' + i.id.slice(-1)).textContent = ''; }); });
  $$('.aviso-rapido [data-av]').forEach(b => b.onclick = e => { e.preventDefault();
    const i = !$('#edAviso1').value ? $('#edAviso1') : !$('#edAviso2').value ? $('#edAviso2') : null;
    if(!i){ toast('Ya tienes los 2 avisos. Quita uno con ✕'); return; }
    const d = new Date(); if(b.dataset.av === '1h'){ d.setMinutes(d.getMinutes() + 60); } else { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
    i.value = iso(d) + 'T' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); i.dispatchEvent(new Event('change')); });
  $$('#edIni, #edFin').forEach(i => i.addEventListener('input', pintarDur));
  $$('.fecha-x').forEach(b => b.onclick = e => { e.preventDefault(); $('#'+b.dataset.x).value = ''; pintarDur(); });
  $('#edPersona').onchange = () => { const v = $('#edPersona').value, A = App.ed && App.ed.asig; if(A){ if(!v) A.length = 0; else if(!A.includes(v)){ A.push(v); if(A.length > 1) toast('👥 También asignada a ' + nombreP(persona(v)), null, null, 1600); } pintarAsig(); } pintarEmail(); };
  $('#edAsig').onclick = e => { const b = e.target.closest('[data-quitarasig]'); if(!b || !App.ed) return; App.ed.asig = App.ed.asig.filter(x => x !== b.dataset.quitarasig);
    if($('#edPersona').value === b.dataset.quitarasig) $('#edPersona').value = App.ed.asig[0] || ''; pintarAsig(); pintarEmail(); };
  $('#edNuevaPersona').onclick = async () => { const p = await formPersona(); if(p){ $('#edPersona').innerHTML = opcionesPersonas(p.id); if(App.ed && !App.ed.asig.includes(p.id)) App.ed.asig.push(p.id); pintarAsig(); pintarEmail(); if(p.email) $('#edEmail').checked = true; } };
  $('#edSubAdd').onclick = añadirSub;
  $('#edSubNuevo').onkeydown = e => { if(e.key === 'Enter'){ e.preventDefault(); añadirSub(); } };
  $('#edSubs').onclick = e => {
    const li = e.target.closest('li'); if(!li) return; const i = +li.dataset.i, s = App.ed.t.subs;
    if(e.target.closest('.sx')) s.splice(i, 1); else if(e.target.closest('.sc')) s[i].ok = !s[i].ok; else return;
    pintarSubs();
  };
  $('#edGuardar').onclick = guardarEditor;
  $('#edBorrar').onclick = () => borrarTarea(App.ed.t.id);
  // Estos 4 botones se MARCAN; lo que hacen se hace al pulsar «Guardar» (y entonces te pregunta lo que haga falta)
  [['#edIcs','ics'],['#edTeams','teams'],['#edDup','dup'],['#edALista','lista']].forEach(([s, k]) => $(s).onclick = () => {
    if(!App.ed) return; const A = App.ed.acc; A.has(k) ? A.delete(k) : A.add(k); pintarAcciones();
    toast(A.has(k) ? '✓ Se hará al guardar' : 'Desmarcado', null, null, 1400); });
  $('#edRecordar').onclick = enviarRecordatorio;
  $('#edTablero').onchange = cambiarTableroTarea;
  $('#edHoy').onclick = () => { const h = hoyIso(); $('#edIni').value = h; $('#edFin').value = h; pintarDur(); toast('☀️ Fecha: hoy'); };
  $('#btnGrabarAudio').onclick = async () => { if(await Audios.grabar(App.ed.t.id)){ App.ed.mediaNueva = true; apuntar('🎙️ Nota de audio añadida'); pintarHistorial(); pintarAudios(); contarMedia().then(pintarTodo); } };
  $('#btnTablero').onclick = () => { if(!Nube.activa){ toast(Nube.user ? '⏳ Conectando con la nube… prueba en un momento' : '⏳ Conectando con la nube… (si tarda, mira si hay internet)'); return; } Nube.elegirTablero(); };
  $('#edTitulo').onkeydown = e => { if(e.key === 'Enter'){ e.preventDefault(); $('#edNotas').focus(); } };
  $$('.mic').forEach(m => m.onclick = () => Voz.empezar($('#'+m.dataset.mic), m, $('#vozEstado')));

  $('#inCam').onchange = e => { subirFotos(e.target.files); e.target.value = ''; };
  $('#inFotos').onchange = e => { subirFotos(e.target.files); e.target.value = ''; };
  $('#inGrabar').onchange = e => { subirVideo(e.target.files[0]); e.target.value = ''; };
  $('#inVideos').onchange = e => { subirVideo(e.target.files[0]); e.target.value = ''; };
  $('#vidCancelar').onclick = cancelarVideo;

  $('#visorX').onclick = cerrarVisor;
  $('#visorBorrar').onclick = async () => {
    if(!_visor) return; const { tipo, id } = _visor;
    if(!await popConfirmar(tipo==='fotos' ? '¿Borrar la foto?' : '¿Borrar el vídeo?', 'No se podrá recuperar.', 'Borrar')) return;
    await DB.borrar(tipo, id); apuntar(tipo === 'fotos' ? '🗑 Foto borrada' : '🗑 Vídeo borrado'); pintarHistorial(); cerrarVisor();
    tipo === 'fotos' ? (pintarFotos(), pintarFotosNota()) : pintarVideos();
    contarMedia().then(pintarTodo);
  };
  addEventListener('keydown', e => {
    if(e.key !== 'Escape') return;
    if($('#visor').classList.contains('abierto')) cerrarVisor();
    else if($('#popup').classList.contains('abierto')) cerrar('popup');
    else if($('#editor').classList.contains('abierto')) cancelarEditor();
    else if($('#ajustes').classList.contains('abierto')){ cerrar('ajustes'); pintarTodo(); }
  });
  // Evitar el zoom con doble toque en iPhone
  // Evitar el zoom con doble toque, pero SOLO si son dos toques seguidos en el mismo sitio (no al acabar de desplazar, ni en botones)
  let ult = 0, ux = 0, uy = 0, sx = 0, sy = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; if(t){ sx = t.clientX; sy = t.clientY; } }, { passive:true });
  document.addEventListener('touchend', e => {
    const t = e.changedTouches[0], n = Date.now(); if(!t) return;
    const toque = Math.hypot(t.clientX - sx, t.clientY - sy) < 10;
    if(!toque){ ult = 0; return; }                                   // era un desplazamiento: no cuenta
    if(n - ult < 300 && Math.hypot(t.clientX - ux, t.clientY - uy) < 30 && !e.target.closest('input,textarea,select,button,summary,label,a,[contenteditable]')) e.preventDefault();
    ult = n; ux = t.clientX; uy = t.clientY;
  }, { passive:false });
  document.addEventListener('visibilitychange', () => { if(!document.hidden){ fechaCabecera(); pintarTodo(); } });
}

async function iniciar(){
  try{
    App.ajustes = await DB.uno('ajustes', 'ajustes');
    if(!App.ajustes){ App.ajustes = ajustesInicio(); await guardarAjustes(); }
    App.ajustes = Object.assign(ajustesInicio(), App.ajustes); limpiarDato(App.ajustes.columnas, 'columnas');
    aplicarTema(App.ajustes.colores);
    // V19.5: idioma guardado en la cuenta → también en este aparato (una sola vez)
    try{ if(App.ajustes.idioma && !localStorage.getItem('ph3-idioma')){ localStorage.setItem('ph3-idioma', App.ajustes.idioma); if(App.ajustes.idioma !== 'es'){ location.reload(); return; } } }catch(e){}
    [App.tareas, App.personas] = await Promise.all([DB.todos('tareas'), DB.todos('personas')]);
    App.tareas.forEach(t => limpiarDato(t)); App.personas.forEach(p => limpiarDato(p));
    await contarMedia();
  }catch(e){
    console.error(e);
    App.ajustes = App.ajustes || ajustesInicio(); aplicarTema(App.ajustes.colores);
    setTimeout(() => popAviso('Atención', 'No se pudo abrir el almacén de datos del navegador. Si estás en modo privado, abre la app en una ventana normal.'), 900);
  }
  eventos(); iniciarArrastre(); iniciarOrdenColumnas(); iniciarOrdenEtiquetas(); fechaCabecera();
  Cal.iniciar();
  Avisos.iniciar();
  Bloc.iniciar();
  Listas.iniciar();
  if(typeof Seguro !== 'undefined') Seguro.iniciar();
  iniciarNotasRicas();
  pintarTodo();
  setTimeout(() => $('#splash').classList.add('fuera'), 900);
  setTimeout(() => document.body.classList.add('ya'), 1800);
  pedirPersistencia();
  Nube.iniciar();
  Calc.iniciar(); Mio.iniciar(); Grabar.iniciar(); Escribir.iniciar(); if(typeof Celdas !== 'undefined') Celdas.iniciar(); if(typeof Guardar !== 'undefined') Guardar.iniciar(); if(typeof Aparatos !== 'undefined') Aparatos.iniciar(); if(typeof VisorPdf !== 'undefined') VisorPdf.iniciar(); Agenda.iniciar(); Tickets.iniciar(); Sitios.iniciar(); Portada.iniciar(); if(typeof Webs !== 'undefined') Webs.iniciar();
  if(typeof Notitas !== 'undefined') Notitas.iniciar(); if(typeof Arranque !== 'undefined'){ Arranque.primera(); Arranque.iniciar(); } if(typeof Actualizar !== 'undefined') Actualizar.iniciar();
  let ini = App.ajustes.inicio; try{ const c = localStorage.getItem('ph3-inicio'); if(c && (!ini || ini === 'portada')) ini = c; }catch(e){}
  irA({ tablero:'tareas' }[ini] || ini || 'portada', true);
  $('#nubeEstado').onclick = () => { if(!Nube.user) Nube.pantallaEntrar(); else Nube.explicarEstado(); };
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
document.addEventListener('DOMContentLoaded', iniciar);

/* V15.3 · iPhone: después de escribir con el teclado, a veces la página se queda «subida» un poco.
   Se ve bien, pero los toques caen más abajo de donde tocas: los botones de arriba (y «Fecha actual»)
   parecen no hacer nada. Aquí se vuelve a poner la página en su sitio en cuanto se cierra el teclado. */
(function(){
  const editando = () => { const a = document.activeElement; return !!(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)); };
  const recolocar = () => {
    if(editando()) return;
    const se = document.scrollingElement || document.documentElement;
    if(window.scrollY || window.scrollX || se.scrollTop || document.body.scrollTop){ window.scrollTo(0, 0); se.scrollTop = 0; document.body.scrollTop = 0; }
  };
  addEventListener('focusout', () => { setTimeout(recolocar, 80); setTimeout(recolocar, 400); });
  if(window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(recolocar, 120));
  addEventListener('scroll', () => { if(!editando()) setTimeout(recolocar, 150); }, { passive:true });
  addEventListener('pageshow', recolocar);
  addEventListener('orientationchange', () => setTimeout(recolocar, 350));
  document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(recolocar, 150); });
  // por si acaso: al tocar la pantalla sin teclado abierto
  addEventListener('touchstart', () => { if(!editando()) recolocar(); }, { passive:true, capture:true });
})();

/* Fotos de la misma tarea, junto a la descripción (sin reconstruir el editor). */
async function pintarFotosNota(){
  const ed = App.ed; if(!ed) return;
  const fotos = await DB.deTarea('fotos', ed.t.id);
  if(App.ed !== ed) return;
  const caja = $('#edFotosNota');
  caja.innerHTML = fotos.sort((a,b) => a.fecha-b.fecha).map(f => `<div class="nota-foto"><button type="button" data-verfoto="${esc(f.id)}" aria-label="Ver foto en grande">${f.mini || f.blob ? `<img src="${urlDe(f.mini || f.blob)}" alt="Foto de la tarea">` : '⏳'}</button><button type="button" data-quitarfoto="${esc(f.id)}" aria-label="Eliminar foto">✕</button></div>`).join('');
  caja.onclick = async e => {
    const ver = e.target.closest('[data-verfoto]'); if(ver){ verMedia('fotos', ver.dataset.verfoto); return; }
    const b = e.target.closest('[data-quitarfoto]'); if(!b) return;
    if(!await popConfirmar('¿Eliminar esta foto?', 'Se quitará de esta tarea.', 'Eliminar') || App.ed !== ed) return;
    await DB.borrar('fotos', b.dataset.quitarfoto); apuntar('🗑 Foto borrada');
    await pintarFotosNota(); await contarEditor(); pintarHistorial();
  };
}
/* Arrastre de columnas desde la cabecera: dedo, lápiz y ratón. */
function iniciarOrdenColumnas(){
  const tab = $('#tablero'); let d = null, frame, guardando = false, sinClick = 0;
  const mover = () => {
    if(!d || !d.mov) return;
    const r = tab.getBoundingClientRect();
    const borde = Math.min(65, r.width / 5);
    if(d.x < r.left+borde) tab.scrollLeft -= 10;
    else if(d.x > r.right-borde) tab.scrollLeft += 10;
    // La columna que se mueve nunca tapa la detección de las otras.
    const otras = $$('.columna', tab).filter(c => c.dataset.c !== d.colId);   // V19.6.1: por id (el tablero puede redibujarse)
    const destino = otras.find(c => { const q=c.getBoundingClientRect(); return d.x < q.left+q.width/2; });
    // No mover nodos bajo el dedo: Safari puede cancelar el gesto al recolocarlos.
    d.antes=destino || null;
    $$('.col-destino',tab).forEach(c=>c.classList.remove('col-destino'));
    const marca=destino || otras[otras.length-1];if(marca)marca.classList.add('col-destino');
    d.fantasma.textContent='⠿ '+$('h3',d.cab).textContent+' · '+(destino?'antes de '+$('h3',destino).textContent:'al final');
    d.fantasma.style.left = Math.max(4,Math.min(innerWidth-d.fantasma.offsetWidth-4,d.x-d.dx))+'px';
    d.fantasma.style.top = Math.max(4,d.y-d.dy)+'px';
    frame = requestAnimationFrame(mover);
  };
  const empezar = e => {
    const cab=e.target.closest('.col-cab');
    if(!cab || e.target.closest('.col-add') || (e.pointerType==='mouse' && e.button!==0) || e.isPrimary===false || d || guardando) return;
    e.preventDefault();
    const col=cab.closest('.columna'),r=cab.getBoundingClientRect();
    d={col,cab,colId:col.dataset.c,id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,mov:false};
    // Capturar en el tablero estable: la cabecera cambiará de posición en el DOM.
    if(e.pointerType!=='touch')try{tab.setPointerCapture(e.pointerId);}catch(_){}
  };
  const desplazar = e => {
    if(!d || e.pointerId!==d.id) return;
    d.x=e.clientX;d.y=e.clientY;
    if(!d.mov && Math.hypot(d.x-d.x0,d.y-d.y0)>6){
      d.mov=true;tab.classList.add('ordenando-columnas');d.col.classList.add('col-moviendo');
      const g=document.createElement('div');g.className='col-fantasma';g.textContent='⠿ '+$('h3',d.cab).textContent;
      g.style.width=Math.min(d.col.offsetWidth,280)+'px';document.body.appendChild(g);d.fantasma=g;mover();
    }
    if(d.mov && e.cancelable)e.preventDefault();
  };
  const fin = async e => {
    if(!d || (e.pointerId!=null && e.pointerId!==d.id)) return;
    const anterior=columnas().slice(),actual=d;d=null;cancelAnimationFrame(frame);
    try{tab.releasePointerCapture(actual.id);}catch(_){}
    actual.fantasma?.remove();actual.col.classList.remove('col-moviendo');tab.classList.remove('ordenando-columnas');
    $$('.col-destino',tab).forEach(c=>c.classList.remove('col-destino'));
    if(!actual.mov){if(e.type==='pointerup')toast('Arrastra la cabecera a izquierda o derecha. Mantén el dedo en el borde para seguir avanzando.');return;}
    sinClick=Date.now()+400;
    if(e.type==='pointerup'){
      // V19.6.1: el nuevo orden se calcula con los ids, sin mover nodos (si el tablero se había redibujado, antes podía repetir o perder una columna)
      const orden=$$('.columna',tab).map(c=>c.dataset.c).filter((x,k,a)=>x!==actual.colId && a.indexOf(x)===k);
      const pos=actual.antes?orden.indexOf(actual.antes.dataset.c):-1;
      if(pos>=0)orden.splice(pos,0,actual.colId);else orden.push(actual.colId);
      const vis=anterior.filter(c=>c.visible), visibles=orden.map(id=>vis.find(c=>c.id===id)).filter(Boolean);
      if(visibles.length!==vis.length){pintarTodo();return;}   // por si acaso: si algo no cuadra, no se cambia nada
      let i=0;
      App.ajustes.columnas=anterior.map(c=>c.visible?visibles[i++]:c);guardando=true;
      try{await guardarAjustes();toast('↔️ Orden de columnas guardado');}
      catch(err){App.ajustes.columnas=anterior;toast('No se ha podido guardar el orden');}
      finally{guardando=false;}
    }
    pintarTodo();
  };
  // Touch Events para el dedo (Safari/iOS); Pointer Events para ratón y lápiz.
  tab.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')empezar(e);});
  addEventListener('pointermove',e=>{if(e.pointerType!=='touch')desplazar(e);},{passive:false});
  addEventListener('pointerup',e=>{if(e.pointerType!=='touch')fin(e);});
  addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')fin(e);});
  const tactil=(e,t)=>({target:e.target,pointerType:'touch',pointerId:'t'+t.identifier,button:0,isPrimary:true,clientX:t.clientX,clientY:t.clientY,cancelable:e.cancelable,preventDefault:()=>e.preventDefault()});
  tab.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;empezar(tactil(e,e.touches[0]));},{passive:false});
  addEventListener('touchmove',e=>{if(!d || typeof d.id!=='string')return;const t=Array.from(e.touches).find(t=>'t'+t.identifier===d.id);if(t)desplazar(tactil(e,t));},{passive:false});
  const finTouch=e=>{if(!d || typeof d.id!=='string')return;const t=Array.from(e.changedTouches).find(t=>'t'+t.identifier===d.id);if(t){if(e.cancelable)e.preventDefault();fin({pointerId:d.id,type:e.type==='touchend'?'pointerup':'pointercancel'});}};
  addEventListener('touchend',finTouch,{passive:false});addEventListener('touchcancel',finTouch,{passive:false});
  tab.addEventListener('lostpointercapture',e=>{if(d)fin({type:'pointercancel',pointerId:e.pointerId});});
  addEventListener('blur',()=>fin({type:'pointercancel'}));
  tab.addEventListener('touchmove',e=>{if(d && e.cancelable)e.preventDefault();},{passive:false});
  tab.addEventListener('contextmenu',e=>{if(e.target.closest('.col-cab'))e.preventDefault();});
  tab.addEventListener('click',e=>{if(Date.now()<sinClick || e.target.closest('.col-mover')){e.preventDefault();e.stopPropagation();}},true);
}

/* V18.3: las etiquetas superiores gobiernan el orden de las columnas.
   Dedo: mantener como en Gastos; deslizamiento rápido desplaza la fila.
   Ratón/lápiz: arrastre directo. No cambiar el nodo tocado hasta soltar. */
function iniciarOrdenEtiquetas(){
  const box=$('#chipsCols');let d=null,temporizador=null,frame=null,bloqueo=0,guardando=false;
  const botones=()=>$$('.chip',box);
  const limpiar=()=>{clearTimeout(temporizador);cancelAnimationFrame(frame);box.classList.remove('ordenando-etiquetas');botones().forEach(b=>b.classList.remove('chip-agarrado','chip-destino'));};
  const dibujar=()=>{
    if(!d?.arr)return;
    const r=box.getBoundingClientRect();
    if(d.x<r.left+35)box.scrollLeft-=7;else if(d.x>r.right-35)box.scrollLeft+=7;
    const otros=botones().filter(b=>b.dataset.c!==d.b.dataset.c);   // V19.6.1: por id
    d.antes=otros.find(b=>{const q=b.getBoundingClientRect();return d.x<q.left+q.width/2;})||null;
    botones().forEach(b=>b.classList.remove('chip-destino'));
    (d.antes||otros[otros.length-1])?.classList.add('chip-destino');
    d.g.style.left=Math.max(4,Math.min(innerWidth-d.g.offsetWidth-4,d.x-d.dx))+'px';
    d.g.style.top=Math.max(4,d.y-24)+'px';
    frame=requestAnimationFrame(dibujar);
  };
  const levantar=()=>{
    if(!d || d.pan)return;
    d.arr=true;bloqueo=Date.now()+700;if(!d.touch)try{box.setPointerCapture(d.id);}catch(_){}box.classList.add('ordenando-etiquetas');d.b.classList.add('chip-agarrado');
    const g=document.createElement('div');g.className='col-fantasma';g.textContent='↔ '+colDe(d.b.dataset.c).nombre;
    g.style.width=Math.min(d.b.offsetWidth,260)+'px';document.body.appendChild(g);d.g=g;dibujar();
  };
  const empezar=(target,x,y,id,touch)=>{
    const b=target.closest('.chip');if(!b || d || guardando)return;
    bloqueo=0;
    d={b,x,y,x0:x,y0:y,lx:x,id,touch,dx:x-b.getBoundingClientRect().left,arr:false,pan:false};
    if(touch)temporizador=setTimeout(levantar,280);
  };
  const mover=(x,y,id,e)=>{
    if(!d || d.id!==id)return;
    d.x=x;d.y=y;const mov=Math.hypot(x-d.x0,y-d.y0)>7;
    if(!d.arr && mov){
      clearTimeout(temporizador);
      if(d.touch){d.pan=true;bloqueo=Date.now()+700;}else levantar();
    }
    if(d.pan)box.scrollLeft-=x-d.lx;
    d.lx=x;if(e.cancelable)e.preventDefault();
  };
  const terminar=async(id,cancelar=false)=>{
    if(!d || d.id!==id)return;
    const a=d;d=null;limpiar();a.g?.remove();if(!a.touch&&a.arr)try{box.releasePointerCapture(a.id);}catch(_){}
    if(a.pan || a.arr)bloqueo=Date.now()+700;
    if(!a.arr || cancelar)return;
    const anterior=columnas().slice(),orden=anterior.filter(c=>c.id!==a.b.dataset.c),col=anterior.find(c=>c.id===a.b.dataset.c);
    const i=a.antes?orden.findIndex(c=>c.id===a.antes.dataset.c):orden.length;
    if(!col || i<0)return;
    orden.splice(i,0,col);if(orden.every((c,i)=>c.id===anterior[i].id))return;
    App.ajustes.columnas=orden;guardando=true;
    try{await guardarAjustes();toast('↔️ Etiquetas y columnas ordenadas');}
    catch(e){App.ajustes.columnas=anterior;toast('No se pudo guardar el orden');}
    finally{guardando=false;pintarTodo();}
  };
  box.addEventListener('touchstart',e=>{if(e.touches.length!==1){if(d)terminar(d.id,true);return;}const t=e.touches[0];empezar(e.target,t.clientX,t.clientY,'t'+t.identifier,true);},{passive:true});
  addEventListener('touchmove',e=>{if(!d?.touch)return;const t=Array.from(e.touches).find(t=>'t'+t.identifier===d.id);if(t)mover(t.clientX,t.clientY,d.id,e);},{passive:false});
  const finTouch=e=>{if(!d?.touch)return;const t=Array.from(e.changedTouches).find(t=>'t'+t.identifier===d.id);if(t){if((d.arr||d.pan)&&e.cancelable)e.preventDefault();terminar(d.id,e.type==='touchcancel');}};
  addEventListener('touchend',finTouch,{passive:false});addEventListener('touchcancel',finTouch,{passive:false});
  box.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0)return;empezar(e.target,e.clientX,e.clientY,e.pointerId,false);});
  addEventListener('pointermove',e=>{if(e.pointerType!=='touch')mover(e.clientX,e.clientY,e.pointerId,e);},{passive:false});
  addEventListener('pointerup',e=>{if(e.pointerType!=='touch')terminar(e.pointerId);});
  addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')terminar(e.pointerId,true);});
  addEventListener('blur',()=>{if(d)terminar(d.id,true);});
  box.addEventListener('click',e=>{if(Date.now()<bloqueo || guardando){e.preventDefault();e.stopImmediatePropagation();}},true);
  box.addEventListener('contextmenu',e=>e.preventDefault());
}

/* V20.15 · Vigía: si la app se queda colgada de verdad, queda apuntado (solo lo ve la administradora, en Mis aparatos).
   V20.20: ya NO sale ningún aviso al abrir la app. Antes salía «se quedó colgada» cada vez que el iPhone cerraba la app
   por su cuenta (al pasar a segundo plano o al quitarla de la lista de apps): eso es normal y no es un cuelgue.
   Ahora solo se apunta un parón de verdad: la app a la vista y sin responder más de 9 s seguidos. */
(() => {
  const L = 'ph3-cuelgues';
  const leer = k => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(e){ return null; } };
  const poner = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  const donde = () => { try{ return [...document.querySelectorAll('.abierto[id], .velo.abierto, .vista.activa[id]')].map(e => e.id || e.className.split(' ')[0]).slice(0, 4).join(' › ') || 'portada'; }catch(e){ return '?'; } };
  const apuntar = c => { const l = leer(L) || []; l.unshift({ ...c, v:typeof VERSION !== 'undefined' ? VERSION : '', ua:navigator.userAgent.slice(0, 120), pant:screen.width + 'x' + screen.height }); poner(L, l.slice(0, 10)); };
  try{ localStorage.removeItem('ph3-latido'); }catch(e){}
  // los «no se cerró bien» de antes no eran cuelgues: se quitan de la lista
  try{ const l = leer(L); if(Array.isArray(l)){ const b = l.filter(c => c && !/no se cerró bien/.test(c.tipo || '')); if(b.length !== l.length) poner(L, b); } }catch(e){}
  let ult = Date.now(), visto = Date.now();
  // al volver de segundo plano se empieza a contar de nuevo (el iPhone para la app mientras no se ve)
  document.addEventListener('visibilitychange', () => { ult = Date.now(); visto = Date.now(); });
  addEventListener('pageshow', () => { ult = Date.now(); visto = Date.now(); });
  addEventListener('focus', () => { ult = Date.now(); });
  setInterval(() => {
    const ahora = Date.now();
    if(!document.hidden && ahora - ult > 9000 && ahora - visto > 15000) apuntar({ tipo:'parón de ' + Math.round((ahora - ult) / 1000) + ' s', cuando:ult, en:donde() });
    ult = ahora;
  }, 2000);
})();
