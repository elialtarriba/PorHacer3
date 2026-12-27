/* PorHacer3 · Portada: la pantalla con todos los apartados.
   Cada apartado tiene un solo botón (arriba a la izquierda) para volver aquí. */

const VISTAS = { grabar:'vGrabar', calc:'vCalc', portada:'vPortada', tareas:'vTablero', listas:'vListas', cal:'vCal', agenda:'vAgenda', tickets:'vTickets', sitios:'vSitios', escribir:'vEscribir', hoja:'vCeldas' };
function soloVista(id){
  $$('.vista').forEach(v => v.classList.toggle('activa', v.id === id));
  TemaSec.aplicar(TemaSec.DE_VISTA[id] || null);
  const f = $('#fab'); if(f) f.style.display = id === 'vTablero' ? '' : 'none';
  document.body.dataset.vista = id;
}
function irA(sec){
  if(!VISTAS[sec]) sec = 'portada';
  { const a = document.activeElement; if(a && a.tagName === 'IFRAME'){ a.blur(); window.focus(); } }   // V20.24: al salir de la calculadora, el teclado vuelve a la app
  cerrarHojaMio();
  if(typeof Voz !== 'undefined' && Voz.activo) Voz.parar();
  if(sec !== 'escribir' && typeof Escribir !== 'undefined' && Escribir.id) Escribir.guardarYa();
  if(sec !== 'grabar' && typeof Grabar !== 'undefined'){ if(Grabar.rec){ Grabar.pulsar(); toast('⏹ Grabación parada y guardada'); } Grabar.parar(); }
  ({
    portada: () => { soloVista('vPortada'); Portada.pintar(true); },
    tareas:  () => { soloVista('vTablero'); pintarTodo(); },
    listas:  () => Listas.abrir(),
    cal:     () => Cal.abrir(),
    agenda:  () => Agenda.abrir(),
    tickets: () => Tickets.abrir(),
    sitios:  () => Sitios.abrir(),
    calc:    () => Calc.abrir(),
    grabar:  () => Grabar.abrir(),
    escribir:() => Escribir.abrir(),
    hoja:    () => Celdas.abrir()
  })[sec]();
  Portada.actual = sec;
}

/* V20.24 · El botón de los 4 cuadrados en las pantallas que se abren por encima (Traducción, Manual, Configuración, blocs, Gastos…):
   cierra bien lo que haya abierto (guardando y con su candado) y vuelve a la portada */
async function salirAPortada(){
  if(typeof Teams !== 'undefined') Teams.R = null;
  cerrarPopMio(); cerrarHojaMio();
  if($('#trV')) Traduce.cerrar();
  if($('#viV') && !await Video.cerrar()) return false;
  if($('#giV') && !await Gif.cerrar()) return false;
  if($('#foV') && !await Foto.cerrar()) return false;
  if($('#manualV')) Manual.cerrar();
  if($('#poAnio')) AnioPO.cerrar();
  try{ if(typeof Gastos !== 'undefined' && Gastos.abierto()) await Gastos.cerrar(); }catch(e){ console.warn(e); }
  try{ if($('#bloc').classList.contains('abierto')) await Bloc.cerrarBloc(); }catch(e){ console.warn(e); }
  if($('#ajustes').classList.contains('abierto')) cerrar('ajustes');
  irA('portada');
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-salir4]'); if(b){ e.preventDefault(); salirAPortada(); } });

const Portada = {
  actual: 'portada',
  SECC: [
    { k:'tareas',  t:'Tareas',   ico:'tablero',    c:'var(--accent)' },
    { k:'cal',     t:'Calendario Tareas', ico:'calendario', c:'var(--dark)' },
    { k:'listas',  t:'Listas',     ico:'listas',     c:'var(--dark)' },
    { k:'agenda',  t:'Agenda',     ico:'agenda',     c:'var(--accent)' },
    { k:'tickets', t:'Tickets',    ico:'tickets',    c:'var(--accent)' },
    { k:'sitios',  t:'Sitios',     ico:'sitios',     c:'var(--dark)' },
    { k:'calc',    t:'Calculadora', ico:'calculadora', c:'var(--dark)' },
    { k:'grabar',  t:'Grabar',      ico:'grabar',      c:'var(--accent)' },
    { k:'escribir',t:'Escribir',    ico:'escribir',    c:'var(--dark)' },
    { k:'teams',   t:'Reunión de Teams', ico:'teams',    c:'var(--dark)' },
    { k:'web1',    t:'Personal',   ico:'web',        c:'var(--accent)' },
    { k:'web2',    t:'Personal 2', ico:'web',        c:'var(--dark)' },
    { k:'manual',  t:'Manual',     ico:'manual',     c:'var(--accent)' },
    { k:'hoja',    t:'Hoja de cálculo', ico:'hoja',  c:'var(--dark)' },
    { k:'blocn',   t:'Bloc de notas', ico:'blocn',   c:'var(--accent)' },
    { k:'traduce', t:'Traducción', ico:'traduce', c:'var(--dark)' },
    { k:'video',   t:'Video',  ico:'video',  c:'var(--accent)' },
    { k:'gif',     t:'Gif',    ico:'gif',    c:'var(--dark)' },
    { k:'foto',    t:'Foto',   ico:'foto',   c:'var(--accent)' }
  ],
  saludo(){
    const h = new Date().getHours(), n = (typeof Nube !== 'undefined' && Nube.perfil && Nube.perfil.nombre) || '';
    const s = h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    return s + (n ? ', ' + n : '') + ' ' + (h < 6 ? '🌙' : h < 13 ? '☀️' : h < 20 ? '🌤️' : '🌙');
  },
  // lo que se ve en pequeño en cada baldosa
  // Si no pones http:// o https://, mira si la web funciona con https (segura); si no, usa http
  async arreglar(u){
    u = String(u || '').trim(); if(!u || /^[a-z]+:\/\//i.test(u)) return u;
    const prueba = url => Promise.race([fetch(url, { mode:'no-cors', cache:'no-store' }).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 4000))]);
    if(await prueba('https://' + u)) return 'https://' + u;
    return 'http://' + u;          // no responde con https: es una web sin conexión segura
  },
  info(k){
    const hoy = hoyIso(), pl = (n, a, b) => n + ' ' + (n === 1 ? a : b);
    if(k === 'video') return 'Cortar, sonido y música';
    if(k === 'gif') return 'Hacer y cambiar gifs';
    if(k === 'foto') return 'Quitar fondo, piel y títulos';
    if(k === 'traduce') return 'Habla y traduce · 🇪🇸 🏳️ 🇬🇧';
    if(k === 'blocn'){ const n = (Bloc.libres && Bloc.libres.blocs.length) || +(lsGet('ph3-blocs-n') || 0); return n ? pl(n, 'bloc', 'blocs') + ' · sin contraseña' : 'Notas sin contraseña'; }
    try{
      if(k === 'tareas'){
        const pend = App.tareas.filter(t => !colDe(t.colId).hecha);
        const deHoy = pend.filter(t => { const r = rango(t); return r && r[0] <= hoy && hoy <= r[1]; }).length;
        return pend.length ? pl(pend.length, 'pendiente', 'pendientes') + (deHoy ? ' · ' + deHoy + ' hoy' : '') : 'Todo hecho ✨';
      }
      if(k === 'cal'){ const m = hoyIso().slice(0, 7), n = App.tareas.filter(t => { const r = rango(t); return r && r[0].slice(0, 7) <= m && m <= r[1].slice(0, 7); }).length; return n ? pl(n, 'tarea', 'tareas') + ' este mes' : 'Tus tareas por días'; }
      if(k === 'listas'){ const n = Listas.datos.length, p = Listas.datos.reduce((s, l) => s + (l.items || []).filter(i => !i.ok).length, 0); return pl(n, 'lista', 'listas') + (p ? ' · ' + pl(p, 'punto', 'puntos') : ''); }
      if(k === 'agenda'){ const d = Mio.uno('agenda', hoy), n = d ? (d.items || []).filter(i => !i.hecha).length : 0; return n ? pl(n, 'nota', 'notas') + ' hoy' : 'Nada para hoy'; }
      if(k === 'tickets'){ const m = hoy.slice(0, 7), ts = Mio.todos('tickets').filter(t => !t.tipo && (t.fecha || '').startsWith(m)), tot = ts.reduce((s, t) => s + (t.importe || 0), 0);
        return ts.length ? pl(ts.length, 'ticket', 'tickets') + (tot ? ' · ' + dinero(tot) : '') : 'Ninguno este mes'; }
      if(k === 'calc') return 'Cuentas, % e IVA';
      if(k === 'teams') return Teams.proxima();
      if(k === 'web1' || k === 'web2') return Webs.info(k);
      if(k === 'manual') return 'Cómo funciona todo';
      if(k === 'guardar'){ const n = ['agenda','tickets','gastos','sitios'].filter(s => Mio.donde(s) === 'nube').length + (Listas.donde() === 'nube' ? 1 : 0) + Object.keys(Guardar.NUEVOS).filter(s => Guardar.donde(s) === 'nube').length; return '☁️ ' + n + ' en la nube · 📱 ' + (8 - n) + ' aquí'; }
      if(k === 'hoja'){ const n = Celdas.lista().filter(d => !Celdas.vacio(d)).length; return n ? pl(n, 'hoja', 'hojas') : 'Números y sumas'; }
      if(k === 'escribir'){ const n = Escribir.lista().length; return n ? pl(n, 'escrito', 'escritos') : 'Escribe o dicta'; }
      if(k === 'grabar'){ const n = Grabar.lista.length; return n ? pl(n, 'nota de voz', 'notas de voz') : 'Notas de voz'; }
      if(k === 'sitios'){ const s = Mio.todos('sitios'), casas = s.filter(x => x.tipo === 'casa').length, cosas = s.reduce((n, x) => n + Object.keys(x.cosas || {}).length, 0);
        return casas ? pl(casas, 'casa', 'casas') + ' · ' + pl(cosas, 'cosa', 'cosas') : 'Empieza por tu casa'; }
    }catch(e){}
    return '';
  },
  pintar(entrar){
    if(!$('#vPortada').classList.contains('activa') || this._moviendo) return;
    const d = new Date();
    $('#poSaludo').textContent = this.saludo();
    const agHoy = Mio.uno('agenda', hoyIso()), nNotas = agHoy ? (agHoy.items || []).filter(i => !i.hecha).length : 0;
    const tHoy = App.tareas.filter(t => { if(colDe(t.colId).hecha) return false; const r = rango(t); return r && r[0] <= hoyIso() && hoyIso() <= r[1]; }).length;
    const hHoy = `
      <button class="po-nube po-nube2" data-nube aria-label="Conexión"></button>
      <div class="po-hoy-izq"><span class="po-dia"><b>${d.getDate()}</b><span>${MESES_C[d.getMonth()].slice(0, 3)}</span></span>
      <div class="po-hoy-tx"><b>${capital(DIAS[d.getDay()])}</b><small>${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}</small>
        <div class="po-hoy-chips">
          <button data-ir="tareas">✅ ${tHoy ? tHoy + (tHoy === 1 ? ' tarea' : ' tareas') + ' hoy' : 'Sin tareas hoy'}</button>
          <button data-ir="agenda">📒 ${nNotas ? nNotas + (nNotas === 1 ? ' nota' : ' notas') : 'Agenda libre'}</button>
        </div></div></div>
      <div class="po-reloj po-reloj2" aria-label="Reloj del mundo" role="button" title="Toca para elegir el país">${this.svgReloj('pw')}<span class="po-rel-n" id="pwNom"></span></div>
      <div class="po-reloj po-reloj1" aria-label="Reloj">${this.svgReloj('po')}<span class="po-rel-n">Aquí</span></div>`;
    if(hHoy !== this._hHoy){ $('#poHoy').innerHTML = hHoy; this._hHoy = hHoy; }   // solo si ha cambiado algo (si no, las baldosas «parpadean»)
    this.pintarNube();
    const r2 = $('#poHoy .po-reloj2'); if(r2) r2.onclick = () => this.elegirZona();
    this.reloj();
    const pd = $('#poHoy .po-dia'); if(pd){ pd.setAttribute('role', 'button'); pd.title = 'Ver el año de la agenda'; pd.onclick = () => AnioPO.abrir(); }
    const rl = $('#poHoy .po-reloj1'); if(rl){ rl.setAttribute('role', 'button'); rl.title = 'Toca para grabar una nota de voz'; rl.onclick = () => { if(this.horizontal()){ toast('🌍 Para elegir el país, toca el reloj del medio', null, null, 2200); return; } this.grabarYa(); }; }
    const g = $('#poRejilla');
    const dial = `<svg viewBox="0 0 100 100" aria-hidden="true" class="po-dialito">
          <circle cx="50" cy="50" r="46" class="d-aro"/>
          <g class="d-giro"><circle cx="50" cy="50" r="36" class="d-cara"/>
            ${Array.from({ length:24 }, (_, j) => `<line x1="50" y1="${j % 6 ? 17 : 15}" x2="50" y2="22" transform="rotate(${j * 15} 50 50)" class="d-marca"/>`).join('')}
            <circle cx="50" cy="50" r="13" class="d-pomo"/><rect x="47.5" y="26" width="5" height="16" rx="2.5" class="d-aguja"/></g></svg>
        <svg viewBox="0 0 40 48" aria-hidden="true" class="po-candadito"><path class="c-arco" d="M11 22v-7a9 9 0 0 1 18 0v7" fill="none" stroke-width="5" stroke-linecap="round"/><rect x="5" y="21" width="30" height="24" rx="7" class="c-cuerpo"/><circle cx="20" cy="31" r="3.4" class="c-ojo"/></svg>`;
    const baldosa = (k, i) => k === 'bloc' ? `
      <button class="po-b po-bloc" data-k="bloc" data-bloc style="--c:var(--dark);--i:${i}" aria-label="Notas secretas">
        <span class="po-ico">${dial}</span>
        <b>Notas secretas</b><small>${(typeof Bloc !== 'undefined' && Bloc.existe && Bloc.existe()) ? 'Cifradas, con contraseña' : 'Escribe en secreto'}</small>
        <span class="po-flecha">›</span>
      </button>` : k === 'conf' ? `
      <button class="po-b po-conf" data-k="conf" data-conf style="--c:var(--accent);--i:${i}">
        <span class="po-ico po-engranaje">${icono('ajustes')}</span>
        <b>Configuración</b><small>Al abrir · temas · copias</small>
        <span class="po-flecha">›</span>
      </button>` : (S => `
      <button class="po-b" data-k="${S.k}" data-ir="${S.k}" style="--c:${S.c};--i:${i}">
        <span class="po-ico">${icono(S.ico)}</span>
        <b>${esc(S.k.startsWith('web') ? Webs.nombre(S.k) : S.k === 'escribir' ? Escribir.nombre() : S.t)}</b><small>${esc(this.info(S.k))}</small>
        <span class="po-flecha">›</span>
      </button>`)(this.SECC.find(x => x.k === k));
    const hRej = this.orden().map(baldosa).join('');
    if(hRej !== this._hRej || !g.children.length){
      const tpl = document.createElement('div'); tpl.innerHTML = hRej;
      const viejas = [...g.children].map(x => x.dataset.k).join(), nuevas = [...tpl.children].map(x => x.dataset.k).join();
      if(viejas === nuevas && g.children.length){   // mismas baldosas: solo se cambian los textos (sin volver a animarlas)
        [...tpl.children].forEach((n, i) => { const o = g.children[i]; ['b', 'small'].forEach(t => { const a = $(t, o), b2 = $(t, n); if(a && b2 && a.innerHTML !== b2.innerHTML) a.innerHTML = b2.innerHTML; }); });
      } else g.innerHTML = hRej;
      this._hRej = hRej;
    }
    $('#poCajaSitio').innerHTML = '';
    $$('#vPortada [data-ir]').forEach(b => b.onclick = e => { if(Date.now() - (this._soltado || 0) < 600) return; if(b.dataset.ir === 'teams') Teams.nueva(); else if(b.dataset.ir.startsWith('web')) Webs.abrir(b.dataset.ir); else if(b.dataset.ir === 'manual') abrirManual(); else if(b.dataset.ir === 'guardar') Ajustes.abrir('donde'); else if(b.dataset.ir === 'blocn') Bloc.abrirLibre(); else if(b.dataset.ir === 'traduce') Traduce.abrir(); else if(b.dataset.ir === 'video') Video.abrir(); else if(b.dataset.ir === 'gif') Gif.abrir(); else if(b.dataset.ir === 'foto') Foto.abrir(); else this.entrarEn(b.dataset.ir, b); });
    $('#vPortada [data-conf]').onclick = e => { if(Date.now() - (this._soltado || 0) < 600) return; const b = e.currentTarget; b.classList.add('girando'); setTimeout(() => { b.classList.remove('girando'); Ajustes.abrir(); }, 420); };
    const bc = $('#vPortada [data-bloc]'); if(bc) bc.onclick = () => { if(Date.now() - (this._soltado || 0) < 600) return; this.abrirCaja(bc); };
    if(entrar){ const v = $('#vPortada'); v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra'); clearTimeout(this._tEntra); this._tEntra = setTimeout(() => v.classList.remove('entra'), 1600); }   // la animación de entrada, una sola vez
  },
  /* ---------- Orden de las baldosas (mantener pulsado y arrastrar) ---------- */
  orden(){
    const def = [...this.SECC.map(s => s.k), 'bloc', 'conf'];
    let o = []; try{ o = JSON.parse(lsGet('ph3-po-orden') || '[]'); }catch(e){}
    o = o.filter(k => def.includes(k)); def.forEach(k => { if(!o.includes(k)) o.splice(k === 'conf' ? o.length : k === 'bloc' ? (o.includes('conf') ? o.indexOf('conf') : o.length) : Math.min(o.length, def.indexOf(k)), 0, k); });
    const ocultos = this.ocultos();
    return o.filter(k => k === 'conf' || !ocultos.includes(k));
  },
  ocultos(){ return (App.ajustes && Array.isArray(App.ajustes.poOcultos)) ? App.ajustes.poOcultos : []; },
  ordenDeSiempre(){ lsSet('ph3-po-orden', null); this.pintar(); },
  // Tocar el reloj: va a Grabar y empieza a grabar enseguida
  grabarYa(){
    if(typeof Grabar === 'undefined') return;
    irA('grabar');
    if(!Grabar.rec){ Grabar.pulsar(); toast('🎙 Grabando… pulsa «Parar» cuando acabes'); }
  },
  iniciarMover(){
    const g = $('#poRejilla'), sc = $('.po-scroll'); let D = null, raf = null;
    const levantar = () => {
      if(!D) return; D.on = true; this._moviendo = true;
      try{ navigator.vibrate && navigator.vibrate(18); }catch(e){}
      const r = D.el.getBoundingClientRect(); D.dx = D.x - r.left; D.dy = D.y - r.top;
      const f = D.el.cloneNode(true); f.classList.add('po-fantasma'); f.removeAttribute('data-ir'); f.removeAttribute('data-k');
      Object.assign(f.style, { width:r.width + 'px', height:r.height + 'px' }); document.body.appendChild(f); D.f = f;
      D.el.classList.add('po-hueco'); g.classList.add('ordenando'); colocar(D.x, D.y);
    };
    const colocar = (x, y) => { D.f.style.transform = `translate(${x - D.dx}px,${y - D.dy}px) scale(1.06) rotate(-2deg)`; };
    const auto = () => { if(!D || !D.on) return; const r = sc.getBoundingClientRect(); if(D.cy < r.top + 70) sc.scrollTop -= 9; else if(D.cy > r.bottom - 70) sc.scrollTop += 9; raf = requestAnimationFrame(auto); };
    const empezar = (x, y, t) => { const el = t.closest && t.closest('#poRejilla .po-b'); if(!el) return; D = { x, y, cx:x, cy:y, el, on:false, t:setTimeout(levantar, 380) }; this._moviendo = true; };
    const mover = (x, y) => {
      if(!D) return false;
      if(!D.on){ if(Math.hypot(x - D.x, y - D.y) > 10){ clearTimeout(D.t); D = null; this._moviendo = false; } return false; }
      D.cx = x; D.cy = y; colocar(x, y); if(!raf) raf = requestAnimationFrame(auto);
      const sobre = document.elementFromPoint(x, y), b = sobre && sobre.closest && sobre.closest('#poRejilla .po-b');
      if(b && b !== D.el){ const hs = [...g.children], i = hs.indexOf(D.el), j = hs.indexOf(b); if(i < j) b.after(D.el); else b.before(D.el); }
      return true;
    };
    const acabar = () => {
      if(!D) return; clearTimeout(D.t); cancelAnimationFrame(raf); raf = null;
      if(D.on){ D.f.remove(); D.el.classList.remove('po-hueco'); g.classList.remove('ordenando'); this._soltado = Date.now(); this._moviendo = false;
        let antes = []; try{ antes = JSON.parse(lsGet('ph3-po-orden') || '[]'); }catch(e){}
        const vis = [...g.children].map(b => b.dataset.k).filter(Boolean);
        lsSet('ph3-po-orden', JSON.stringify([...new Set([...vis, ...antes.filter(k => !vis.includes(k))])])); toast('↕️ Orden guardado'); }
      D = null; this._moviendo = false;
    };
    g.addEventListener('touchstart', e => { if(e.touches.length === 1) empezar(e.touches[0].clientX, e.touches[0].clientY, e.target); }, { passive:true });
    g.addEventListener('touchmove', e => { if(D && mover(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault(); }, { passive:false });
    g.addEventListener('touchend', acabar); g.addEventListener('touchcancel', acabar);
    g.addEventListener('pointerdown', e => { if(e.pointerType === 'mouse' && e.button === 0) empezar(e.clientX, e.clientY, e.target); });
    addEventListener('pointermove', e => { if(e.pointerType === 'mouse' && D) mover(e.clientX, e.clientY); });
    addEventListener('pointerup', e => { if(e.pointerType === 'mouse') acabar(); });
    g.addEventListener('contextmenu', e => { if(e.target.closest('.po-b')) e.preventDefault(); });
  },
  // Reloj de agujas pequeñito
  svgReloj(p){
    const marcas = Array.from({ length:60 }, (_, k) => `<line x1="100" y1="${k % 5 ? 12 : 10}" x2="100" y2="${k % 5 ? 17 : 22}" transform="rotate(${k * 6} 100 100)" class="${k % 5 ? 'rm' : 'rM'}"/>`).join('');
    const nums = Array.from({ length:12 }, (_, k) => { const n = k + 1, ang = n * 30 * Math.PI / 180; return `<text x="${(100 + 67 * Math.sin(ang)).toFixed(1)}" y="${(100 - 67 * Math.cos(ang) + 7).toFixed(1)}" class="${n % 3 ? 'rn' : 'rn rn3'}">${n}</text>`; }).join('');
    return `<svg viewBox="0 0 200 200" id="${p}Reloj" aria-hidden="true">
          <circle cx="100" cy="100" r="96" class="r-aro"/><circle cx="100" cy="100" r="88" class="r-cara"/>
          ${marcas}${nums}
          <rect x="70" y="128" width="60" height="20" rx="10" class="r-digf"/><text x="100" y="143" class="r-dig" id="${p}Dig"></text>
          <line x1="100" y1="112" x2="100" y2="54" class="r-h" id="${p}H"/>
          <line x1="100" y1="116" x2="100" y2="34" class="r-m" id="${p}M"/>
          <g id="${p}S"><line x1="100" y1="124" x2="100" y2="26" class="r-s"/><circle cx="100" cy="26" r="4" class="r-sp"/></g>
          <circle cx="100" cy="100" r="7" class="r-c"/><circle cx="100" cy="100" r="2.6" fill="#fff"/>
        </svg>`;
  },
  // la hora de una zona (o la de aquí)
  horaEn(tz){
    const d = new Date();
    if(!tz) return { h:d.getHours(), m:d.getMinutes(), s:d.getSeconds(), dia:0 };
    try{
      const f = new Intl.DateTimeFormat('en-GB', { timeZone:tz, hour:'2-digit', minute:'2-digit', second:'2-digit', year:'numeric', month:'2-digit', day:'2-digit', hourCycle:'h23' });
      const o = {}; f.formatToParts(d).forEach(x => o[x.type] = x.value);
      const alli = Date.UTC(+o.year, +o.month - 1, +o.day), aqui = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
      return { h:+o.hour % 24, m:+o.minute, s:+o.second, dia:Math.round((alli - aqui) / 864e5) };
    }catch(e){ return { h:d.getHours(), m:d.getMinutes(), s:d.getSeconds(), dia:0 }; }
  },
  moverAgujas(p, t, extra){
    const H = $('#' + p + 'H'); if(!H) return;
    const m = t.m + t.s / 60, h = (t.h % 12) + m / 60;
    H.setAttribute('transform', `rotate(${h * 30} 100 100)`); $('#' + p + 'M').setAttribute('transform', `rotate(${m * 6} 100 100)`); $('#' + p + 'S').setAttribute('transform', `rotate(${t.s * 6} 100 100)`);
    $('#' + p + 'Dig').textContent = String(t.h).padStart(2, '0') + ':' + String(t.m).padStart(2, '0') + (extra || '');
  },
  // Reloj de agujas (y el del mundo, que se ve con el móvil en horizontal)
  reloj(){
    clearInterval(this._r);
    const pon = () => { const r = $('#poReloj'); if(!r || !$('#vPortada').classList.contains('activa')){ clearInterval(this._r); return; }
      this.moverAgujas('po', this.horaEn(null));
      const z = this.zona(), t = this.horaEn(z.tz);
      this.moverAgujas('pw', t, t.dia > 0 ? ' +1' : t.dia < 0 ? ' −1' : '');
      const n = $('#pwNom'); if(n && n.textContent !== z.nombre) n.textContent = z.nombre; };
    pon(); this._r = setInterval(pon, 1000);
  },
  ZONAS: [['Europe/London','Londres'],['Europe/Lisbon','Lisboa'],['Europe/Paris','París'],['Europe/Berlin','Berlín'],['Europe/Rome','Roma'],['Europe/Athens','Atenas'],['Europe/Moscow','Moscú'],['Atlantic/Canary','Canarias'],
    ['America/New_York','Nueva York'],['America/Chicago','Chicago'],['America/Denver','Denver'],['America/Los_Angeles','Los Ángeles'],['America/Mexico_City','Ciudad de México'],['America/Bogota','Bogotá'],['America/Lima','Lima'],['America/Caracas','Caracas'],['America/Santiago','Santiago de Chile'],['America/Argentina/Buenos_Aires','Buenos Aires'],['America/Sao_Paulo','São Paulo'],['America/Havana','La Habana'],['America/Toronto','Toronto'],['America/Anchorage','Alaska'],['Pacific/Honolulu','Hawái'],
    ['Africa/Casablanca','Casablanca'],['Africa/Cairo','El Cairo'],['Africa/Johannesburg','Johannesburgo'],['Africa/Lagos','Lagos'],['Africa/Nairobi','Nairobi'],
    ['Asia/Dubai','Dubái'],['Asia/Jerusalem','Jerusalén'],['Asia/Istanbul','Estambul'],['Asia/Kolkata','India'],['Asia/Bangkok','Bangkok'],['Asia/Shanghai','China'],['Asia/Hong_Kong','Hong Kong'],['Asia/Singapore','Singapur'],['Asia/Manila','Manila'],['Asia/Seoul','Seúl'],['Asia/Tokyo','Tokio'],
    ['Australia/Perth','Perth'],['Australia/Sydney','Sídney'],['Pacific/Auckland','Nueva Zelanda']],
  zona(){ try{ const z = JSON.parse(lsGet('ph3-reloj2') || 'null'); if(z && z.tz) return z; }catch(e){} return { tz:'America/New_York', nombre:'Nueva York' }; },
  elegirZona(){
    const act = this.zona().tz, todas = (() => { try{ return Intl.supportedValuesOf('timeZone'); }catch(e){ return []; } })();
    const hora = tz => { const t = this.horaEn(tz); return String(t.h).padStart(2, '0') + ':' + String(t.m).padStart(2, '0') + (t.dia > 0 ? ' (+1)' : t.dia < 0 ? ' (−1)' : ''); };
    const fila = (tz, n) => `<button class="opcion opc2 pz-f ${tz === act ? 'on' : ''}" data-tz="${esc(tz)}" data-nom="${esc(n)}"><span>${esc(n)}</span><small>${hora(tz)}</small></button>`;
    popup({ tit:'🌍 Reloj del mundo', html:`<p class="aj-ayuda pz-ayuda" style="margin:0 0 8px">Elige la ciudad o el país (o búscalo). Se ve con el móvil en horizontal, en el reloj del medio.</p>
        <input id="pzQ" type="search" placeholder="Buscar ciudad o país…" autocomplete="off" style="margin-bottom:8px">
        <div class="pz-lista" id="pzLista">${this.ZONAS.map(([tz, n]) => fila(tz, n)).join('')}</div>`,
      botones:[{ txt:'Cerrar', val:null }],
      alAbrir:(c, fin) => {
        const lista = $('#pzLista', c), q = $('#pzQ', c);
        const pintar = () => { const t = norm(q.value.trim());
          if(!t){ lista.innerHTML = this.ZONAS.map(([tz, n]) => fila(tz, n)).join(''); return; }
          const nuestras = this.ZONAS.filter(([tz, n]) => norm(n + ' ' + tz).includes(t));
          const otras = todas.filter(tz => norm(tz.replace(/_/g, ' ')).includes(t) && !nuestras.some(z => z[0] === tz)).slice(0, 40).map(tz => [tz, tz.split('/').pop().replace(/_/g, ' ')]);
          lista.innerHTML = [...nuestras, ...otras].map(([tz, n]) => fila(tz, n)).join('') || '<p class="aj-ayuda">No encuentro esa ciudad. Prueba en inglés (por ejemplo «New York»).</p>'; };
        q.oninput = pintar;
        lista.onclick = e => { const b = e.target.closest('[data-tz]'); if(!b) return; lsSet('ph3-reloj2', JSON.stringify({ tz:b.dataset.tz, nombre:b.dataset.nom })); fin(true); this.reloj(); toast('🌍 ' + b.dataset.nom + ': ' + hora(b.dataset.tz), null, null, 1600); };
      } });
  },
  horizontal(){ return matchMedia('(orientation: landscape) and (max-height: 540px)').matches; },
  /* La nubecita: verde con internet, roja sin internet */
  enLinea(){ return navigator.onLine !== false; },
  pintarNube(){
    const on = this.enLinea(), svg = `<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M8.5 22h16a6.5 6.5 0 0 0 .9-12.94A9 9 0 0 0 8.1 7.6 7.2 7.2 0 0 0 8.5 22z"/>${on ? '<path d="M11 14.5l3.4 3.2L21 11" class="pn-ok"/>' : '<path d="M12.5 11l7 7M19.5 11l-7 7" class="pn-ok"/>'}</svg>`;
    $$('[data-nube]').forEach(b => { b.classList.toggle('off', !on); b.innerHTML = svg; b.title = on ? 'Conectada a internet' : 'Sin conexión'; b.setAttribute('aria-label', b.title);
      b.onclick = e => { e.stopPropagation(); toast(on ? '☁️ Conectada a internet: lo que guardas en la nube se sube al momento' : '⚠️ Sin conexión: se guarda en el aparato y se sube solo cuando vuelva internet', null, null, 3500); }; });
  },
  // Al tocar una baldosa: se hunde y un círculo de su color llena la pantalla
  entrarEn(sec, boton){
    if(this._yendo) return; this._yendo = true;
    const r = boton.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const c = getComputedStyle(boton).getPropertyValue('--c').trim() || 'var(--accent)';
    const o = document.createElement('div'); o.className = 'po-onda';
    o.style.setProperty('--x', x + 'px'); o.style.setProperty('--y', y + 'px'); o.style.setProperty('--c', c);
    document.body.appendChild(o);
    boton.classList.add('pulsado');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){ o.remove(); this._yendo = false; irA(sec); return; }
    requestAnimationFrame(() => o.classList.add('crece'));
    setTimeout(() => { irA(sec); o.classList.add('fuera'); }, 330);
    setTimeout(() => { o.remove(); boton.classList.remove('pulsado'); this._yendo = false; }, 800);
  },
  // La caja fuerte: gira la rueda, se abre el candado y aparece el bloc
  abrirCaja(b){
    b = b || $('#vPortada [data-bloc]'); if(!b || b.classList.contains('abriendo')) return;
    b.classList.add('abriendo');
    try{ Fiesta.despertar(); const ac = Fiesta._ac; if(ac){ const t0 = ac.currentTime + .02;
      [0, .11, .22, .33, .5].forEach((dt, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = i === 4 ? 880 : 1900 - i * 140;
        g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(i === 4 ? 0.08 : 0.04, t0 + dt + .005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + (i === 4 ? .25 : .04));
        o.connect(g).connect(ac.destination); o.start(t0 + dt); o.stop(t0 + dt + .3); }); } }catch(e){}
    try{ navigator.vibrate && navigator.vibrate([12, 60, 12, 60, 12, 120, 30]); }catch(e){}
    setTimeout(() => Bloc.abrir(), 950);
    setTimeout(() => b.classList.remove('abriendo'), 1700);
  },
  iniciar(){
    $$('[data-portada]').forEach(b => { b.innerHTML = icono('portada'); b.onclick = () => irA('portada'); });
    $$('[data-salir4]').forEach(b => { b.innerHTML = icono('portada'); });
    $$('[data-temasec]').forEach(b => { b.innerHTML = icono('paleta'); b.onclick = () => TemaSec.elegir(b.dataset.temasec); });
    this.iniciarMover();
    Mio.al('grabar', () => this.pintar());
    $('#lsVolver').innerHTML = icono('portada');
    $('#verTxt2').textContent = VERSION;
    addEventListener('online', () => { this.pintarNube(); toast('☁️ Vuelve a haber conexión', null, null, 1600); }); addEventListener('offline', () => { this.pintarNube(); toast('⚠️ Sin conexión a internet', null, null, 2000); });
    this.pintarNube();
    matchMedia('(orientation: landscape)').addEventListener && matchMedia('(orientation: landscape)').addEventListener('change', () => this.reloj());
    Mio.al('agenda', () => this.pintar()); Mio.al('tickets', () => this.pintar()); Mio.al('sitios', () => this.pintar());
    document.addEventListener('visibilitychange', () => { if(!document.hidden) this.pintar(); });
    setInterval(() => { if(Listas.datos.length !== this._nl){ this._nl = Listas.datos.length; this.pintar(); } }, 3000);
  }
};
function dinero(n){ return (n || 0).toLocaleString('es-ES', { style:'currency', currency:'EUR' }); }

/* ---------- Calculadora (la de la carpeta CALCULADORA, dentro de PorHacer3) ---------- */
const Calc = {
  _carga: null, actual: null,
  win(){ const f = $('#calcFrame'); return f && f.contentWindow; },
  cargar(){
    if(this._carga) return this._carga;
    this._carga = new Promise(ok => {
      const f = $('#calcFrame');
      f.addEventListener('load', () => setTimeout(() => ok(this.win()), 60), { once:true });
      f.src = 'calculadora.html?v=223';
    });
    return this._carga;
  },
  // V20.24 · Hay dos calculadoras: la de siempre y la PlusMax (se elige en Configuración › Calculadora). La PlusMax va en su propio marco.
  cual(){ return lsGet('ph3-calc-cual') === 'plusmax' ? 'plusmax' : 'normal'; },
  marcoPlus(){ let f = $('#calcFrameP'); if(!f){ f = document.createElement('iframe'); f.id = 'calcFrameP'; f.title = 'Calculadora PlusMax'; f.src = 'calculadora-plus.html?v=223'; $('#vCalc').appendChild(f); } return f; },
  abrir(){ soloVista('vCalc'); const plus = this.cual() === 'plusmax'; if(plus) this.marcoPlus(); else this.cargar();
    $('#calcFrame').hidden = plus; const f = $('#calcFrameP'); if(f) f.hidden = !plus;
    setTimeout(() => { try{ (plus ? f : $('#calcFrame')).contentWindow.focus(); }catch(e){} }, 300); },
  alCambiar(t){ this.actual = t && t.name; },
  temaApp(){ const w = this.win(); try{ if(w && w.alCambiarTemaApp) w.alCambiarTemaApp(); }catch(e){} try{ const f = $('#calcFrameP'); if(f && f.contentWindow.PlusMax) f.contentWindow.PlusMax.aplicaTema(); }catch(e){} },
  // V20.25 · Espera a que la PlusMax esté cargada en su marco
  async plusLista(){ const f = this.marcoPlus(); if(!$('#vCalc').classList.contains('activa')) f.hidden = this.cual() !== 'plusmax'; for(let i = 0; i < 100; i++){ try{ if(f.contentWindow.PlusMax) return f.contentWindow.PlusMax; }catch(e){} await new Promise(r => setTimeout(r, 60)); } return null; },
  // Configuración → 🧮 Calculadora: los temas de la calculadora
  async pintarAjustes(cont){
    if(!cont.children.length || !$('.pmx, .calc-temas', cont)) cont.innerHTML = '<p class="aj-ayuda">Cargando la calculadora…</p>';
    // V20.25 · Con la PlusMax puesta, sale su configuración: es la misma que tiene ella dentro, en el botón ☰
    if(this.cual() === 'plusmax'){ const P = await this.plusLista();
      if(P){ cont.innerHTML = '<div class="aj-sec"></div><button class="btn-pri btn-ancho" id="calcIr">' + icIn('calculadora') + 'Abrir la calculadora</button>'; P.pintarAjustes(cont.firstChild, () => { ponerCalc('normal', Portada.actual === 'calc'); this.pintarAjustes(cont); toast('🧮 Calculadora de siempre puesta'); }); $('#calcIr').onclick = () => { cerrar('ajustes'); irA('calc'); }; return; } }
    const w = await this.cargar();
    let guardado = null; try{ guardado = JSON.parse(w.lsGet('ph3_calc_theme') || 'null'); }catch(e){}
    const temas = w.CALCULATOR_THEMES.map((t, i) => ({ t, de:'f', i })), propios = (w.getCustomThemes ? w.getCustomThemes() : []).map((t, i) => ({ t, de:'p', i }));
    const nom = guardado ? guardado.name : w.CALCULATOR_THEMES[0].name;
    const caja = ({ t, de, i }) => { const v = t.app ? Object.assign({}, t, w.temaDeLaApp() || {}) : t;
      return `<button class="calc-tema ${t.name === nom ? 'on' : ''}" data-de="${de}" data-i="${i}">
        <span class="calc-mini" style="background:linear-gradient(180deg,${v.shellTop},${v.shellBottom})"><i style="background:${v.display}"></i><em style="background:${v.numTop};border-color:${v.numShadow}"></em><em style="background:${v.opBottom};border-color:${v.opShadow}"></em><em style="background:${v.clearBottom};border-color:${v.clearShadow}"></em><em style="background:${v.accent}"></em></span>
        <b>${esc(t.name)}</b></button>`; };
    const plus = this.cual() === 'plusmax', sonido = lsGet('ph3_calc_sound') === '1';
    cont.innerHTML = `<div class="aj-sec"><h4>🧮 ¿Qué calculadora quieres?</h4>
      <div class="calc-cual"><button class="${plus ? '' : 'on'}" data-cual="normal"><span class="cc-n"><i></i><em></em><em></em><em></em><em></em></span><b>La de siempre</b><small>Con temas, descuento, aumento e IVA</small></button>
        <button class="${plus ? 'on' : ''}" data-cual="plusmax"><span class="cc-p"><i></i><em></em><em></em><em></em><em></em></span><b>Calculadora PlusMax</b><small>Con temas, memoria, GT e IVA</small></button></div></div>
      <div class="aj-sec"><h4>🔊 Sonido de las teclas</h4><div class="dos-op calc-son"><button class="${sonido ? 'on' : ''}" data-son="1">🔊 Con sonido</button><button class="${sonido ? '' : 'on'}" data-son="0">🔇 En silencio</button></div>
      <div class="dos-op calc-son calc-tonos">${w.CalcSon.LISTA.map(([v, n, d]) => `<button class="${sonido && w.CalcSon.actual('siempre') === v ? 'on' : ''}" data-tono="${v}">${n}<small>${d}</small></button>`).join('')}</div></div>
      <div class="aj-sec"><h4>🧮 Temas de la calculadora${plus ? ' de siempre' : ''}</h4><p class="aj-ayuda">«Como la app» toma los colores del tema que tengas puesto (gris, blanco y rojo, HOME…). En la calculadora, el botón 🎨 tiene además el Modo Diseño para crear los tuyos.</p>
      <div class="calc-temas">${temas.map(caja).join('')}</div>
      ${propios.length ? `<h4 style="margin-top:14px">Mis diseños</h4><div class="calc-temas">${propios.map(caja).join('')}</div>` : ''}</div>
      <button class="btn-pri btn-ancho" id="calcIr">${icIn('calculadora')}Abrir la calculadora</button>`;
    $$('[data-cual]', cont).forEach(b => b.onclick = () => { ponerCalc(b.dataset.cual); if(Portada.actual === 'calc') Calc.abrir(); this.pintarAjustes(cont); toast('🧮 ' + (b.dataset.cual === 'plusmax' ? 'Calculadora PlusMax puesta' : 'Calculadora de siempre puesta')); });
    $$('[data-son]', cont).forEach(b => b.onclick = () => { if((b.dataset.son === '1') !== sonido) w.toggleCalculatorSound(); this.pintarAjustes(cont); });
    $$('[data-tono]', cont).forEach(b => b.onclick = () => { w.ponerTono(b.dataset.tono); const s = cont.closest('.aj-pagina, #ajPagina'), y = s ? s.scrollTop : 0; this.pintarAjustes(cont).then(() => { if(s) s.scrollTop = y; }); });
    $$('.calc-tema', cont).forEach(b => b.onclick = () => {
      const t = b.dataset.de === 'f' ? w.CALCULATOR_THEMES[+b.dataset.i] : w.getCustomThemes()[+b.dataset.i];
      w.setCalculatorTheme(t); this.pintarAjustes(cont); toast('🧮 Calculadora: ' + t.name);
    });
    $('#calcIr').onclick = () => { cerrar('ajustes'); irA('calc'); };
  },
  iniciar(){
    window.App = App;            // para que la calculadora (en su marco) lea los colores de la app
    const orig = aplicarTema;
    aplicarTema = function(c){ orig(c); Calc.temaApp(); };
  }
};

function confCalc(){ Ajustes.abrir('calc'); }   // el ☰ de la calculadora de siempre
function ponerCalc(c, abrirla){ lsSet('ph3-calc-cual', c === 'plusmax' ? 'plusmax' : null); if(abrirla) Calc.abrir(); }
function iconoPortada(){ return icono('portada'); }

/* ---------- Colores propios de cada apartado (Tareas, Calendario, Agenda, Grabar) ----------
   Cada uno puede tener su tema o «Como la app». Al entrar en el apartado se ponen sus colores
   (también en sus ventanas) y al salir vuelven los de toda la app. Se guarda en este aparato. */
const TemaSec = {
  NOMBRES: { escribir:'Escribir', tareas:'Tareas', cal:'Calendario Tareas', agenda:'Agenda', grabar:'Grabar', sitios:'Sitios', hoja:'Hoja de cálculo', conf:'Configuración', portada:'Portada' },
  DE_VISTA: { vPortada:'portada', vTablero:'tareas', vCal:'cal', vAgenda:'agenda', vGrabar:'grabar', vSitios:'sitios', vEscribir:'escribir', vCeldas:'hoja' },
  actual: null,
  de(sec){ const k = ((App.ajustes && App.ajustes.temaSec) || {})[sec]; return k && TEMAS[k] ? k : null; },
  colores(sec){ const k = sec && this.de(sec); return k ? TEMAS[k].c : App.ajustes.colores; },
  aplicar(sec){ if(!App.ajustes) return; this.actual = sec; aplicarTema(this.colores(sec)); },
  nombre(sec){ const k = this.de(sec); return k ? TEMAS[k].nombre : 'Como la app'; },
  rejilla(sec){
    const act = this.de(sec) || '', titulo = g => `<h4 class="temas-grupo">${g === 'blanco' ? '⚪ Con fondo blanco' : g === 'home' ? '🏠 Como en HOME' : g === 'pastel' ? '🌸 Pasteles (como la agenda de HOME)' : g === 'especial' ? '✨ Especiales, con fondo de dos colores' : '🎨 Con fondo de color'}</h4>`;
    const prev = c => `<div class="prev" style="background:linear-gradient(180deg,${c.bg},${c.bg2})"><i style="background:${c.card};border-color:#e5484d"></i><i style="background:${c.card};border-color:#3b82f6"></i><i style="background:${c.card};border-color:#22a55a"></i><em style="background:linear-gradient(180deg,${c.accent2},${c.accent});box-shadow:0 0 0 3px ${c.dark}"></em></div>`;
    let g0 = null;
    return `<div class="temas ts-temas"><button class="tema ${act ? '' : 'on'}" data-ts="">${prev(App.ajustes.colores)}<b>Como la app</b></button>`
      + Object.entries(TEMAS).map(([k, t]) => { const g = t.grupo || 'color', cab = g !== g0 ? titulo(g) : ''; g0 = g;
        return cab + `<button class="tema ${act === k ? 'on' : ''}" data-ts="${k}">${prev(t.c)}<b>${esc(t.nombre)}</b></button>`; }).join('') + '</div>';
  },
  async poner(sec, k){
    App.ajustes.temaSec = { ...(App.ajustes.temaSec || {}) }; if(k) App.ajustes.temaSec[sec] = k; else delete App.ajustes.temaSec[sec];
    await guardarAjustes();
    if(this.actual === sec) this.aplicar(sec);
    if(sec === 'tareas' || sec === 'cal') pintarTodo();
    toast('🎨 ' + this.NOMBRES[sec] + ': ' + this.nombre(sec));
  },
  enlazar(cont, sec, alCambiar){ $$('[data-ts]', cont).forEach(b => b.onclick = async () => { await this.poner(sec, b.dataset.ts); $$('[data-ts]', cont).forEach(x => x.classList.toggle('on', x === b)); alCambiar && alCambiar(); }); },
  // ventana desde el propio apartado (botón 🎨 de arriba)
  elegir(sec){
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">🎨 Colores de ${this.NOMBRES[sec]}</h3><button class="mp-b mp-pri ts-listo" data-x2>✓ Listo</button></div>
      <p class="mp-p">Solo cambian <b>${this.NOMBRES[sec]}</b>. «Como la app» = el tema de toda la app.</p>
      ${this.rejilla(sec)}
      <div class="mp-fila"><button class="mp-b" data-toda>🎨 Tema de toda la app</button><button class="mp-b mp-pri" data-x>Listo</button></div>`, 'ts-pop');
    this.enlazar(p, sec);
    p.querySelector('[data-x]').onclick = () => cerrarPopMio();
    p.querySelector('[data-x2]').onclick = () => cerrarPopMio();
    p.querySelector('[data-toda]').onclick = () => { cerrarPopMio(); Ajustes.abrir('temas'); };
  }
};

/* ---------- El año de la agenda a pantalla completa (tocando la fecha de la portada) ----------
   Toca un día para abrirlo en la Agenda. Dos toques seguidos (o la ✕) lo cierran.
   Deslizando de lado se pasa de año con la hoja que se dobla, como en la Agenda. */
const AnioPO = {
  y: new Date().getFullYear(),
  abierto(){ return !!$('#poAnio'); },
  abrir(){
    if(this.abierto()) return;
    this.y = new Date().getFullYear();
    const v = document.createElement('div'); v.id = 'poAnio'; v.className = 'po-anio';
    v.innerHTML = `<div class="pa-top"><span class="pa-marca">${icono('agenda')}Agenda</span><button class="pa-x" data-x aria-label="Cerrar">✕</button><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div>
      <div class="pa-cuerpo" id="paCuerpo"></div><div class="pa-ayuda">Toca un día para abrirlo · desliza para cambiar de año · dos toques para cerrar</div>`;
    document.body.appendChild(v);
    this.pintar();
    requestAnimationFrame(() => v.classList.add('pa-ver'));
    let ult = 0, tm = null, tu = 0, tx = 0, ty = 0, sx = 0, sy = 0;
    // dos toques con el dedo (en el iPhone el 2.º toque fuera de un botón no llega como «click»)
    v.addEventListener('touchstart', e => { const t = e.touches[0]; if(t){ sx = t.clientX; sy = t.clientY; } }, { passive:true });
    v.addEventListener('touchend', e => { const t = e.changedTouches[0], n = Date.now(); if(!t || e.target.closest('.pa-top, .pa-cab')) return;
      if(Math.hypot(t.clientX - sx, t.clientY - sy) > 10){ tu = 0; return; }
      if(n - tu < 360 && Math.hypot(t.clientX - tx, t.clientY - ty) < 40){ clearTimeout(tm); tu = 0; ult = 0; if(e.cancelable) e.preventDefault(); this.cerrar(); return; }
      tu = n; tx = t.clientX; ty = t.clientY; }, { passive:false });
    v.addEventListener('dblclick', e => { if(!e.target.closest('.pa-top, .pa-cab')){ clearTimeout(tm); this.cerrar(); } });
    v.addEventListener('click', e => {
      const b = e.target.closest('button');
      if(b && 'x' in b.dataset){ this.cerrar(); return; }
      if(b && b.dataset.mv){ this.pasar(+b.dataset.mv); return; }
      if(Date.now() - (this._desliz || 0) < 400) return;
      const ahora = Date.now();
      if(ahora - ult < 360){ clearTimeout(tm); ult = 0; this.cerrar(); return; }
      ult = ahora;
      const d = e.target.closest('[data-k]'), m = e.target.closest('[data-mes]');
      clearTimeout(tm);
      if(d || m) tm = setTimeout(() => { this.cerrar(); irA('agenda');
        if(d){ Agenda.ponerModo('dia'); Agenda.irDia(d.dataset.k); }
        else { Agenda.mes = new Date(this.y, +m.dataset.mes, 1); Agenda.ponerModo('mes'); } }, 380);
    });
    deslizarPaginas($('#paCuerpo'), { puede: () => true, cont: () => $('#paCuerpo .pa-hoja'),
      fondo: () => { const k = $('#paCuerpo .pa-hoja'); return k ? getComputedStyle(k).backgroundColor : '#fff'; },
      cambio: dir => { this._desliz = Date.now(); this.y += dir; this.pintar(); } });
    this._tecla = e => { if(e.key === 'Escape') this.cerrar(); else if(e.key === 'ArrowRight') this.pasar(1); else if(e.key === 'ArrowLeft') this.pasar(-1); };
    addEventListener('keydown', this._tecla);
  },
  pintar(){
    const c = $('#paCuerpo'); if(!c) return;
    const hoy = new Date();
    // el año va dentro de la hoja: así el título también se dobla al pasar la página
    const tit = `Año ${this.y}${this.y === hoy.getFullYear() ? '<small>Hoy, ' + hoy.getDate() + ' de ' + MESES[hoy.getMonth()] + '</small>' : '<small>&nbsp;</small>'}`;
    c.innerHTML = `<div class="pa-hoja"><div class="pa-cab"><button class="flecha" data-mv="-1" aria-label="Año anterior">‹</button><div class="pa-tit">${tit}</div><button class="flecha" data-mv="1" aria-label="Año siguiente">›</button></div><div class="ag-anio pa-meses">${MESES_C.map((n, m) => `<div class="ag-mini ${this.y === hoy.getFullYear() && m === hoy.getMonth() ? 'ahora' : ''}"><button class="ag-mini-t" data-mes="${m}">${n}</button>${Agenda.rejilla(this.y, m, true)}</div>`).join('')}</div></div>`;
  },
  pasar(dir){
    const h = $('#paCuerpo .pa-hoja');
    if(!h || matchMedia('(prefers-reduced-motion: reduce)').matches){ this.y += dir; this.pintar(); return; }
    const ctx = paginaEmpieza(h, dir, d => { this.y += d; this.pintar(); }, getComputedStyle(h).backgroundColor);
    if(ctx) paginaA(ctx, 1, 760);
  },
  cerrar(){
    const v = $('#poAnio'); if(!v) return;
    removeEventListener('keydown', this._tecla);
    v.classList.remove('pa-ver'); setTimeout(() => v.remove(), 220);
  }
};

/* ---------- Reunión de Teams ----------
   Se escribe aquí la reunión: se apunta en Tareas y/o en la Agenda ese día (con aviso)
   y se abre Teams con la reunión nueva ya rellenada, para enviarla. */
const Teams = {
  lista(){ try{ return JSON.parse(lsGet('ph3-teams') || '[]'); }catch(e){ return []; } },
  proxima(){
    const ahora = Date.now(), l = this.lista().filter(r => new Date(r.k + 'T' + r.h).getTime() > ahora - 3600000).sort((a, b) => (a.k + a.h) < (b.k + b.h) ? -1 : 1)[0];
    return l ? 'Próxima: ' + (l.k === hoyIso() ? 'hoy' : fechaCortaB(l.k)) + ' ' + l.h : 'Crea una reunión';
  },
  horaSig(){ const d = new Date(Date.now() + 30 * 60000); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); },
  nueva(dia){
    let donde = { tarea:true, agenda:true }; try{ donde = Object.assign(donde, JSON.parse(lsGet('ph3-tm-donde') || '{}')); }catch(e){}
    this.R = { titulo:'', k:dia || hoyIso(), h:this.horaSig(), dur:+(lsGet('ph3-tm-dur') || 30), quien:'', notas:'', aviso:lsGet('ph3-tm-aviso') ?? '10', ...donde };
    this.pintar(true);
  },
  // Desde una tarea (botón «📹 Reunión de Teams» al lado de «Al calendario del móvil»)
  desdeTarea(t0){
    const yaGuardada = !!(t0 && t0.id);
    const t = yaGuardada ? t0 : leerEditor();
    const tit = String(t.titulo || '').replace(/^📹\s*/, '').replace(/\s*·\s*\d{1,2}:\d{2}$/, '').trim();
    if(!tit){ if(!yaGuardada) $('#edTitulo').focus(); toast('Escribe antes el título de la tarea'); return; }
    const av = (t.avisos || []).map(a => a.f).filter(Boolean).sort()[0];
    const p = persona(t.personaId);
    const notas = (!yaGuardada && $('#edNotas')) ? $('#edNotas').innerText.trim() : String(t.notas || '').trim();
    this.R = { titulo:tit, k:(t.teams && t.ini) || t.ini || (av ? av.slice(0, 10) : hoyIso()), h:(t.teams && t.teams.h) || (av ? av.slice(11, 16) : this.horaSig()),
      dur:(t.teams && t.teams.dur) || +(lsGet('ph3-tm-dur') || 30), quien:p && p.email ? p.email : '', notas:notas.replace(/^📹 Reunión de Teams.*\n?/, ''),
      aviso:'', tarea:false, agenda:false, deTarea:t.id };
    this.pintar(false);
  },
  leer(){ const R = this.R; if(!R) return; const v = id => { const e = $('#' + id); return e ? e.value : null; };
    if(v('tmTit') != null) R.titulo = v('tmTit'); if(v('tmHora')) R.h = v('tmHora'); if(v('tmQuien') != null) R.quien = v('tmQuien'); if(v('tmNotas') != null) R.notas = v('tmNotas'); },
  pintar(foco){
    const R = this.R; if(!R) return; this.leer();
    const man = sumaDias(hoyIso(), 1), chip = (on, attr, t) => `<button class="tm-chip ${on ? 'on' : ''}" ${attr}>${t}</button>`;
    const pers = (App.personas || []).filter(x => x.email);
    const p = popMio(`<div class="tm-cab"><span class="tm-ic">${icono('teams')}</span><div><h3 class="mp-h">Reunión de Teams</h3><small>Se apunta aquí y se abre Teams para enviarla</small></div><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div>
      <input class="mp-input" id="tmTit" placeholder="¿De qué es la reunión? Ej.: Claustro, tutoría…" value="${esc(R.titulo)}" autocomplete="off">
      <div class="tm-et">📅 Día</div>
      <div class="tm-fila">${chip(R.k === hoyIso(), 'data-dia="' + hoyIso() + '"', 'Hoy')}${chip(R.k === man, 'data-dia="' + man + '"', 'Mañana')}<label class="tm-chip tm-fecha ${R.k !== hoyIso() && R.k !== man ? 'on' : ''}">📅 ${fechaCortaB(R.k)}<input type="date" id="tmDia" value="${R.k}"></label></div>
      <div class="tm-et">🕐 Hora y duración</div>
      <div class="tm-fila"><input type="time" class="tm-hora" id="tmHora" value="${R.h}">${[15, 30, 45, 60, 90].map(m => chip(R.dur === m, 'data-dur="' + m + '"', m < 60 ? m + ' min' : m === 60 ? '1 h' : '1 h 30')).join('')}</div>
      <div class="tm-et">👥 Invitar (opcional)</div>
      <input class="mp-input" id="tmQuien" type="email" inputmode="email" multiple placeholder="Emails, separados por comas" value="${esc(R.quien)}" autocomplete="off">
      ${pers.length ? `<div class="tm-fila tm-pers">${pers.map(x => { const on = (R.quien || '').split(/[,;\s]+/).includes(x.email); return chip(on, 'data-mail="' + esc(x.email) + '"', (on ? '✓ ' : '＋ ') + esc(x.nombre)); }).join('')}</div>
      <div class="tm-nota">${App.personas.some(x => x.email && (R.quien || '').split(/[,;\s]+/).includes(x.email)) ? '👤 En Tareas, la tarea quedará <b>asignada</b> a ' + esc(App.personas.find(x => x.email && (R.quien || '').split(/[,;\s]+/).includes(x.email)).nombre) + '.' : 'Toca una persona para invitarla (y asignarle la tarea).'}</div>` : ''}
      <textarea class="mp-input tm-notas" id="tmNotas" placeholder="Notas o temas a tratar (opcional)">${esc(R.notas)}</textarea>
      <div class="tm-et">📝 Apuntarla en PorHacer3</div>
      <div class="tm-fila">${R.deTarea ? '<span class="tm-chip on" style="cursor:default">✓ Es esta tarea</span>' : chip(R.tarea, 'data-en="tarea"', (R.tarea ? '✓ ' : '') + '✅ Tareas')}${chip(R.agenda, 'data-en="agenda"', (R.agenda ? '✓ ' : '') + '📒 Agenda')}</div>
      <div class="tm-et">⏰ Aviso</div>
      <div class="tm-fila">${[['', 'Sin aviso'], ['0', 'A la hora'], ['10', '10 min antes'], ['30', '30 min antes']].map(([v, t]) => chip(R.aviso === v, 'data-av="' + v + '"', t)).join('')}</div>
      <div class="mp-fila"><button class="mp-b" data-x>Cancelar</button><button class="mp-b mp-pri tm-crear" data-crear>📹 Crear en Teams</button></div>`, 'tm-pop');
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if(d.dia){ this.leer(); R.k = d.dia; this.pintar(); }
      else if(d.dur){ this.leer(); R.dur = +d.dur; lsSet('ph3-tm-dur', d.dur); this.pintar(); }
      else if(d.en){ this.leer(); R[d.en] = !R[d.en]; if(!R.deTarea) lsSet('ph3-tm-donde', JSON.stringify({ tarea:R.tarea, agenda:R.agenda })); this.pintar(); }
      else if(d.av != null && 'av' in d){ this.leer(); R.aviso = d.av; lsSet('ph3-tm-aviso', d.av); this.pintar(); }
      else if(d.mail){ this.leer(); const l = R.quien.split(/[,;\s]+/).filter(Boolean); R.quien = (l.includes(d.mail) ? l.filter(x => x !== d.mail) : [...l, d.mail]).join(', ');
        $('#tmQuien').value = R.quien; this.pintar(); }   // (antes se volvía a leer el recuadro vacío y no hacía nada)
      else if('crear' in d) this.crear();
      else if('x' in d){ this.R = null; cerrarPopMio(); } };
    const di = $('#tmDia'); if(di) di.onchange = () => { if(di.value){ this.leer(); R.k = di.value; this.pintar(); } };
    if(foco) setTimeout(() => { const t = $('#tmTit'); t && t.focus(); }, 150);
  },
  url(R, ini, fin){
    const off = -ini.getTimezoneOffset(), z = (off >= 0 ? '+' : '-') + String(Math.floor(Math.abs(off) / 60)).padStart(2, '0') + ':' + String(Math.abs(off) % 60).padStart(2, '0');
    const f = d => iso(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':00' + z;
    const q = [['subject', R.titulo], ['startTime', f(ini)], ['endTime', f(fin)]];
    const quien = R.quien.split(/[,;\s]+/).filter(x => x.includes('@')); if(quien.length) q.push(['attendees', quien.join(',')]);
    if(R.notas.trim()) q.push(['content', R.notas.trim()]);
    return 'https://teams.microsoft.com/l/meeting/new?' + q.map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  },
  async crear(){
    const R = this.R; if(!R) return; this.leer();
    R.titulo = R.titulo.trim(); if(!R.titulo){ $('#tmTit') && $('#tmTit').focus(); toast('Escribe de qué es la reunión'); return; }
    if(!/^\d{2}:\d{2}$/.test(R.h)){ toast('Pon la hora'); return; }
    const ini = new Date(R.k + 'T' + R.h), fin = new Date(ini.getTime() + R.dur * 60000);
    const hh = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    // 1) Teams, enseguida (tiene que ser con el mismo toque, si no el navegador lo bloquea)
    const url = this.url(R, ini, fin);
    let w = null; try{ w = window.open(url, '_blank'); }catch(e){}
    // 2) Apuntarla en PorHacer3
    let aviso = '';
    if(R.aviso !== ''){ const a = new Date(ini.getTime() - (+R.aviso) * 60000); aviso = iso(a) + 'T' + hh(a); }
    const quien = R.quien.split(/[,;\s]+/).filter(x => x.includes('@'));
    const det = `📹 Reunión de Teams · ${R.h}–${hh(fin)}` + (quien.length ? '\n👥 ' + quien.join(', ') : '') + (R.notas.trim() ? '\n' + R.notas.trim() : '');
    const hecho = [];
    try{
      if(R.tarea){
        const t = { id:nuevoId('t'), titulo:'📹 ' + R.titulo + ' · ' + R.h, notas:det, colId:'nueva', color:'#c4e6f8', prio:0, ini:R.k, fin:R.k, personaId:'', subs:[], creada:Date.now(), orden:-Date.now(), teams:{ h:R.h, dur:R.dur, url } };
        if(!columnas().some(c => c.id === 'nueva')) t.colId = (columnas().find(c => c.visible && !c.hecha) || columnas()[0]).id;
        const asig = (App.personas || []).find(x => x.email && quien.includes(x.email)); if(asig) t.personaId = asig.id;   // asignada a la primera persona invitada
        if(aviso) t.avisos = [{ id:nuevoId('av'), f:aviso, de:(typeof Nube !== 'undefined' && Nube.user && Nube.user.email) || '' }];
        anotar(t, '📹 Reunión de Teams el ' + fechaCortaB(R.k) + ' a las ' + R.h);
        await guardarTarea(t); App.tareas.push(t); pintarTodo(); hecho.push('Tareas');
      }
      if(R.agenda){
        const n = { id:nuevoId('n'), creada:Date.now(), texto:'📹 ' + R.h + ' ' + R.titulo + ' (Teams, ' + (R.dur < 60 ? R.dur + ' min' : R.dur / 60 + ' h').replace('.5 h', ' h 30') + ')', color:'azul', hecha:false, fotos:[] };
        if(aviso){ n.aviso = aviso; n.avisoVisto = false; }
        await Agenda.guardarDia(R.k, [...Agenda.notas(R.k), n]); hecho.push('Agenda');
      }
    }catch(e){ console.warn(e); popAviso('Reunión de Teams', 'No se ha podido apuntar en PorHacer3: ' + e.message); }
    if(R.deTarea && !App.ed){
      // ya guardada: se actualiza la tarea directamente
      const g = App.tareas.find(x => x.id === R.deTarea);
      if(g){ if(!g.ini) g.ini = R.k; if(!g.fin) g.fin = R.k; g.teams = { h:R.h, dur:R.dur, url };
        anotar(g, '📹 Reunión de Teams el ' + fechaCortaB(R.k) + ' a las ' + R.h + (quien.length ? ' con ' + quien.join(', ') : ''));
        await guardarTarea(g); pintarTodo(); hecho.push('la tarea'); }
    }
    if(R.deTarea && App.ed){
      // la tarea abierta: se le ponen el día y el aviso, y queda apuntado en su historial (se guarda al pulsar «Guardar»)
      if(!$('#edIni').value){ $('#edIni').value = R.k; } if(!$('#edFin').value){ $('#edFin').value = R.k; } if(typeof pintarDur === 'function') pintarDur();
      App.ed.t.teams = { h:R.h, dur:R.dur, url };
      if(typeof apuntar === 'function') apuntar('📹 Reunión de Teams el ' + fechaCortaB(R.k) + ' a las ' + R.h + (quien.length ? ' con ' + quien.join(', ') : ''));
      hecho.push('la tarea (pulsa Guardar)');
    }
    const l = this.lista().filter(r => new Date(r.k + 'T' + r.h).getTime() > Date.now() - 86400000); l.push({ k:R.k, h:R.h, t:R.titulo }); lsSet('ph3-teams', JSON.stringify(l.slice(-30)));
    this.R = null; cerrarPopMio(); Portada.pintar();
    popup({ tit:'📹 Reunión apuntada', html:`<p><b>${esc(R.titulo)}</b><br>${esc(fechaBonita(R.k, true))} · ${R.h}–${hh(fin)}</p>
      <p class="aj-ayuda">${hecho.length ? 'Está en ' + hecho.join(' y ') + (aviso ? ', con aviso' : '') + '.' : 'No la has apuntado en PorHacer3.'}</p>
      <p class="aj-ayuda">${w ? 'Se ha abierto <b>Teams</b> con la reunión rellenada: revisa y pulsa <b>Enviar</b> (o Guardar).' : 'Pulsa el botón para abrir <b>Teams</b> con la reunión rellenada, y allí pulsa <b>Enviar</b>.'}</p>
      <a class="btn-pri btn-ancho tm-abrir" href="${url}" target="_blank" rel="noopener">📹 Abrir Teams</a>`, botones:[{ txt:'Hecho', cls:'btn-sec', val:true }] });
  }
};

/* ---------- Botones «Personal» (dos webs a tu gusto) ----------
   Nombre, dirección, usuario y contraseña se guardan en este aparato.
   V20.2: el nombre, la dirección, el usuario y la contraseña se guardan también en tu cuenta de la nube
   (usuarios/{uid}/ajustes/webs): si el iPhone pierde lo guardado (p. ej. al volver a poner la app en la pantalla de inicio),
   se recuperan solos al entrar. */
const Webs = {
  de(k){ try{ return JSON.parse(lsGet('ph3-' + k) || '{}') || {}; }catch(e){ return {}; } },
  poner(k, w, sinSubir){ lsSet('ph3-' + k, JSON.stringify(w)); if(!sinSubir) this.subir(); },
  _ref(){ try{ return (typeof Mio !== 'undefined' && Mio.uid && typeof Nube !== 'undefined' && Nube.db) ? Nube.db.collection('usuarios').doc(Mio.uid).collection('ajustes').doc('webs') : null; }catch(e){ return null; } },
  // (solo la ve tu cuenta: las reglas de la nube no dejan leer usuarios/{uid} a nadie más)
  paraNube(w){ return { nombre:(w && w.nombre) || '', url:(w && w.url) || '', usuario:(w && w.usuario) || '', clave:(w && w.clave) || '' }; },
  subir(){ const r = this._ref(); if(!r) return; r.set({ web1:this.paraNube(this.de('web1')), web2:this.paraNube(this.de('web2')), cambiado:Date.now() }).catch(e => console.warn(e)); },
  async sincronizar(){
    const r = this._ref(); if(!r || this._sinc) return !!this._sinc; this._sinc = true;
    try{
      const d = (await r.get()).data() || {}; let cambio = false, subir = false;
      for(const k of ['web1', 'web2']){
        const loc = this.de(k), nube = d[k] || {};
        if(!loc.url && nube.url){ this.poner(k, { ...this.paraNube(nube), clave:nube.clave || loc.clave || '' }, true); cambio = true; }
        else if(loc.url && nube.url === loc.url && !loc.clave && nube.clave){ this.poner(k, { ...loc, clave:nube.clave }, true); cambio = true; }
        else if(loc.url && ['url', 'nombre', 'usuario', 'clave'].some(c => (nube[c] || '') !== (loc[c] || ''))) subir = true;
      }
      if(subir) this.subir();
      if(cambio){ if(typeof Portada !== 'undefined' && Portada.pintar) Portada.pintar(); toast('🌐 Tus botones «Personal» se han recuperado de la nube', null, null, 3000); }
    }catch(e){ console.warn(e); this._sinc = false; return false; }
    return true;
  },
  iniciar(){ let n = 0; const t = setInterval(async () => { if(++n > 90 || await this.sincronizar()) clearInterval(t); }, 2000); },
  nombre(k){ return (this.de(k).nombre || '').trim() || (k === 'web1' ? 'Personal' : 'Personal 2'); },
  url(k){ let u=String(this.de(k).url||'').trim(); if(!u)return ''; if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u='https://'+u; try{const x=new URL(u);return ['http:','https:'].includes(x.protocol)?x.href:'';}catch(e){return '';} },
  // Si no pones http:// o https://, mira si la web funciona con https (segura); si no, usa http
  async arreglar(u){
    u = String(u || '').trim(); if(!u || /^[a-z]+:\/\//i.test(u)) return u;
    const prueba = url => Promise.race([fetch(url, { mode:'no-cors', cache:'no-store' }).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 4000))]);
    if(await prueba('https://' + u)) return 'https://' + u;
    return 'http://' + u;          // no responde con https: es una web sin conexión segura
  },
  info(k){ const u = this.url(k); if(!u) return 'Toca para configurarla'; try{ return new URL(u).hostname.replace(/^www\./, ''); }catch(e){ return u; } },
  copiar(t){
    try{ if(navigator.clipboard && window.isSecureContext){ navigator.clipboard.writeText(t).catch(() => {}); return; } }catch(e){}
    const x = document.createElement('textarea'); x.value = t; x.setAttribute('readonly', ''); x.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(x); x.select(); try{ document.execCommand('copy'); }catch(e){} x.remove();
  },
  abrir(k){
    const w = this.de(k), u = this.url(k);
    if(!u){ toast('🌐 Pon primero la dirección de la web'); Ajustes.abrir('webs'); return; }
    // la contraseña se copia (para pegarla al entrar) y se abre la web, todo con el mismo toque
    if(w.clave) this.copiar(w.clave);
    // iPhone/iPad con la app instalada: una web sin «https» se queda en blanco dentro de la app → se abre en Safari
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const pwa = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    // V20.21: en el iPhone/iPad con la app en la pantalla de inicio, TODAS las webs se abren en Safari de verdad
    // (dentro de la app, algunas webs — de empresa, con inicio de sesión o que no se dejan abrir «dentro» de otra — se quedaban en blanco)
    if(ios && pwa){
      if(w.clave || w.usuario) toast((w.usuario ? '👤 ' + w.usuario + ' · ' : '') + (w.clave ? '🔑 Contraseña copiada: pégala al entrar' : ''), null, null, 6000);
      location.href = 'x-safari-' + u;
      setTimeout(() => { if(document.hidden) return;   // si Safari no se ha abierto, se ofrece abrirla aquí
        const p = popMio(`<h3 class="mp-h">🌐 ${esc(this.nombre(k))}</h3><p style="margin:0 2px 12px;line-height:1.4">No se ha podido abrir en Safari. ¿La abro aquí?</p><div class="mp-fila"><button class="mp-b" data-x>Cancelar</button><button class="mp-b mp-pri" data-si>Abrir</button></div>`);
        p.onclick = ev => { if(ev.target.closest('[data-si]')){ cerrarPopMio(); const v2 = window.open(u, '_blank'); if(!v2) location.href = u; } else if(ev.target.closest('[data-x]')) cerrarPopMio(); }; }, 1800);
      return;
    }
    const v = window.open(u, '_blank'); try{ if(v) v.opener = null; }catch(e){}
    if(w.clave || w.usuario) toast((w.usuario ? '👤 ' + w.usuario + ' · ' : '') + (w.clave ? '🔑 Contraseña copiada: pégala al entrar' : ''), null, null, 6000);
    if(!v) location.href = u;
  }
};

/* ---------- Manual (V20.24): un botón por apartado, cada uno con su propio manual ----------
   Todo va en manual.bin: [4 bytes: largo del índice][índice JSON][archivos]. Dentro hay un archivo .html por apartado y sus imágenes.
   Se amplía y se reduce con dos dedos (o Ctrl + rueda, o － ＋) y «1:1» lo deja como estaba. En el índice, tocar un tema lleva a él. */
const Manual = {
  // PDF.js: lo usa el visor de PDF de Escribir
  async lib(){
    if(window.pdfjsLib) return window.pdfjsLib;
    // V19: PDF.js 6.5 (archivos pdf6.min.js y pdf6.worker.min.js, versión «legacy», funciona también en iPhone/Safari antiguos). Sin el fallo CVE-2024-4367.
    const L = await import('./pdf6.min.js?v=192');
    L.GlobalWorkerOptions.workerSrc = './pdf6.worker.min.js?v=192';
    window.pdfjsLib = L;
    return L;
  },
  // V20.28 · «Ir a…»: cada tema del manual lleva a su sitio de la app. Solo abre pantallas: no crea ni cambia nada.
  // Texto del botón y destino en _NO_SUBIR_manual_fuente/textos.js. «conf:página:apartado|título» abre Configuración por ese punto.
  DEST: {
    portada: () => irA('portada'), anio: () => AnioPO.abrir(), teams: () => Teams.nueva(), web1: () => Webs.abrir('web1'), blocn: () => Bloc.abrirLibre(), bloc: () => Bloc.abrir(), traduce: () => Traduce.abrir(), conf: () => Ajustes.abrir(),
    tarea: () => { irA('tareas'); abrirEditor(null); }, caltab: () => { irA('cal'); Cal.elegirTableros(); }, listaop: () => { irA('listas'); Listas.opciones(); }, agnota: () => { irA('agenda'); Agenda.editor(hoyIso(), null); }, agdia: () => { irA('agenda'); Agenda.elegirDia(hoyIso()); Agenda.ponerModo('dia'); }, agbus: () => { irA('agenda'); Agenda.buscar(); },
    tinuevo: () => { irA('tickets'); Tickets.nuevo(); }, tires: () => { irA('tickets'); Tickets.buscarPdf(); }, gastos: () => { irA('tickets'); Gastos.abrir(); }, stsel: () => { irA('sitios'); Sitios.abrirLista('sel'); }, stcol: () => { irA('sitios'); Sitios.abrirLista('color'); }, sttodo: () => { irA('sitios'); Sitios.abrirLista(''); },
    video: () => Video.abrir(), gif: x => { Gif.abrir(); if(x && Gif._F.length) Gif.hazlo('pes', { dataset:{ v:x } }); }, foto: x => Foto.abrir(x),
    // La PlusMax o la de siempre: si no es la que tienes puesta, no se cambia sola; te lleva a donde se elige
    calc: async x => { if(x && (x === 'normal') !== (Calc.cual() === 'normal')){ Ajustes.abrir('calc'); toast(x === 'normal' ? '🧮 Ahora tienes la PlusMax. Aquí puedes elegir la de siempre' : '🧮 Para usarla, elige aquí la PlusMax', null, null, 5000); return true; }
      irA('calc'); if(x && x !== 'normal' && x !== 'plus'){ const P = await Calc.plusLista(); if(P && P.abre && document.body.dataset.vista === 'vCalc') setTimeout(() => P.abre(x), 200); } }
  },
  FORM: ['tarea', 'agnota', 'tinuevo', 'teams', 'web1', 'tires', 'agbus', 'gastos', 'bloc', 'caltab', 'listaop', 'anio', 'traduce'],   // abren una ventana donde se escribe o se pregunta: sin aviso encima
  async va(d, tema){
    const [k, ...x] = d.split(':'), resto = x.join(':'); this._volver = { parte:this.parte, tema, y:$('#manCuerpo') ? $('#manCuerpo').scrollTop : 0 }; const v = this._volver;
    $('#toast').classList.remove('ver'); if(await salirAPortada() === false) return; await new Promise(r => setTimeout(r, 380));      // espera a que el botón «atrás» quede en su sitio
    let dicho = false;
    try{ if(k === 'conf' && resto){ const [pag, tit] = resto.split('|'), [pg, ac] = pag.split(':'); Ajustes.abrir(pg); if(ac) Ajustes.ir(pg, ac); if(tit) this.senala(tit); }
      else if(this.DEST[k]) dicho = await this.DEST[k](resto) === true; else irA(k); }catch(e){ console.warn('Manual:', e); irA('portada'); }
    if(!dicho && !this.FORM.includes(k)) toast('📖 Aquí es', 'Volver al manual', () => this.vuelve(v), 7000);
  },
  senala(t){ const busca = q => $$(q).find(x => x.textContent.includes(t)), e = busca('#ajPagina h4, #ajPagina summary') || busca('#ajPagina button, #ajPagina p'); if(!e) return; const c = /BUTTON|P/.test(e.tagName) ? e : e.closest('.aj-tarj, details') || e; setTimeout(() => { c.scrollIntoView({ block:'start', behavior:'smooth' }); c.classList.add('man-aqui'); setTimeout(() => c.classList.remove('man-aqui'), 2600); }, 120); },
  async vuelve(v){ if(!$('#manualV')){ if(await salirAPortada() === false) return; await new Promise(r => setTimeout(r, 380)); await this.abrir(); } await this.verParte(v.parte); const c = $('#manCuerpo'); if(c) c.scrollTop = v.y; const el = v.tema && $(`[data-tema="${v.tema}"]`); if(el) el.classList.add('man-aqui'); },
  _paq: null, k: 1, parte: null,
  paquete(){
    if(this._paq) return this._paq;
    this._paq = (async () => {
      const r = await fetch('manual.bin?v=' + encodeURIComponent(VERSION)); if(!r.ok) throw new Error('manual ' + r.status);
      const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0), ix = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
      return { partes:ix.partes, trozo:(nom, tipo) => { const x = ix.archivos[nom]; return x ? new Blob([new Uint8Array(b, 4 + n + x[0], x[1])], { type:tipo }) : null; } };
    })();
    this._paq.catch(() => { this._paq = null; });
    return this._paq;
  },
  // el nombre que tiene ese botón en tu portada (Escribir y Personal se pueden cambiar)
  nombre(p){ try{ if(p.k === 'escribir') return Escribir.nombre(); if(p.k === 'web1' || p.k === 'web2') return Webs.nombre(p.k); }catch(e){} return p.t; },
  async abrir(){
    if($('#manualV')) return;
    const v = document.createElement('div'); v.id = 'manualV'; v.className = 'man-v';
    v.innerHTML = `<div class="man-top"><button class="man-b" data-partes hidden aria-label="Volver a los botones del manual">‹</button><b class="man-tit" id="manTit">📖 Manual</b>
        <button class="man-b man-ind" data-ind hidden>☰ Índice</button><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div>
      <div class="man-cuerpo" id="manCuerpo"><div class="man-cargando">📖 Abriendo el manual…</div></div>
      <div class="man-zoom" id="manZoom" hidden><button data-z="-" aria-label="Más pequeño">－</button><button data-z="1" id="manUno">Tamaño normal</button><button data-z="+" aria-label="Más grande">＋</button></div>`;
    document.body.appendChild(v); requestAnimationFrame(() => v.classList.add('man-ver'));
    this._tecla = e => { if(e.key === 'Escape') this.parte ? this.verPartes() : this.cerrar(); }; addEventListener('keydown', this._tecla);
    history.pushState({ manual:1 }, '');
    this._pop = () => { if(this.parte){ history.pushState({ manual:1 }, ''); this.verPartes(); } else this.cerrar(true); }; addEventListener('popstate', this._pop);
    v.addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if('partes' in d) this.verPartes(); else if('ind' in d) this.irA(0); else if(d.parte) this.verParte(d.parte);
      else if(d.z) this.zoom(d.z === '1' ? 1 : this.k * (d.z === '+' ? 1.25 : .8)); else if(d.sec != null) this.irA(+d.sec); else if(d.va) this.va(d.va, +d.t || 0); else if('vuelve' in d && this._volver) this.vuelve(this._volver); });
    this.gestos($('#manCuerpo'));
    this.parte = null; await this.verPartes();
  },
  async verPartes(){
    const c = $('#manCuerpo'); if(!c) return; this.parte = null; this.soltarUrls();
    $('#manTit').textContent = '📖 Manual'; $('#manualV [data-partes]').hidden = true; $('#manualV [data-ind]').hidden = true; $('#manZoom').hidden = true;
    try{
      const q = await this.paquete(); if(!$('#manualV')) return;
      const vo = this._volver, vp = vo && q.partes.find(p => p.k === vo.parte);
      c.innerHTML = `${vp ? `<button class="man-va man-seguir" data-vuelve>📖 Seguir leyendo: ${esc(this.nombre(vp))}</button>` : ''}<p class="man-que">¿Qué parte quieres leer?</p><div class="man-partes">${q.partes.map(p => `<button data-parte="${esc(p.k)}"><span class="man-ic">${p.k === 'bloc' ? icono('bloc') : icono(p.ico)}</span><span class="man-tx"><b>${esc(this.nombre(p))}</b><small>${esc(p.s)}</small></span></button>`).join('')}</div><p class="man-ver">Manual de la ${esc(VERSION)}</p>`;
      c.scrollTop = 0; c.scrollLeft = 0;
    }catch(e){ console.warn(e); c.innerHTML = '<div class="man-cargando">No se ha podido abrir el manual. ¿Hay internet?</div>'; }
  },
  async verParte(k){
    const q = await this.paquete(), p = q.partes.find(x => x.k === k), c = $('#manCuerpo'); if(!p || !c) return;
    this.soltarUrls(); this.parte = k;
    const html = await q.trozo(p.f + '.html', 'text/html').text(); if(this.parte !== k || !$('#manualV')) return;
    $('#manTit').textContent = this.nombre(p); $('#manualV [data-partes]').hidden = false; $('#manualV [data-ind]').hidden = false; $('#manZoom').hidden = false;
    c.innerHTML = '<div class="man-caja"><article class="man-doc" id="manDoc"></article></div>';
    const d = $('#manDoc'); d.innerHTML = html;
    this._urls = []; $$('img[data-img]', d).forEach(i => { const b = q.trozo(i.dataset.img, 'image/jpeg'); if(b){ const u = URL.createObjectURL(b); this._urls.push(u); i.onload = () => this.medir(); i.src = u; } });
    this.k = 1; this.medir(); c.scrollTop = 0; c.scrollLeft = 0; this.marcarUno();
  },
  soltarUrls(){ (this._urls || []).forEach(u => URL.revokeObjectURL(u)); this._urls = []; },
  // el texto se coloca una sola vez al ancho de la pantalla y se amplía entero, como una hoja
  medir(){ const c = $('#manCuerpo'), d = $('#manDoc'); if(!c || !d) return; const W = Math.min(c.clientWidth, 820); d.style.width = W + 'px'; d.style.transform = `scale(${this.k})`;
    const x = d.parentNode; x.style.width = Math.round(W * this.k) + 'px'; x.style.height = Math.round(d.offsetHeight * this.k) + 'px'; },
  zoom(k, px, py){
    const c = $('#manCuerpo'), d = $('#manDoc'); if(!d) return; k = Math.max(.5, Math.min(4, k)); if(Math.abs(k - 1) < .04) k = 1;
    const r = c.getBoundingClientRect(), a = d.parentNode.getBoundingClientRect(); px = px == null ? r.left + r.width / 2 : px; py = py == null ? r.top + r.height / 3 : py;
    const fx = (px - a.left) / this.k, fy = (py - a.top) / this.k;       // el punto del texto que hay bajo los dedos se queda donde está
    this.k = k; this.medir(); const n = d.parentNode.getBoundingClientRect(); c.scrollLeft += n.left + fx * k - px; c.scrollTop += n.top + fy * k - py; this.marcarUno();
  },
  marcarUno(){ const b = $('#manUno'); if(b){ b.classList.toggle('on', this.k !== 1); b.textContent = this.k === 1 ? 'Tamaño normal' : '↺ Tamaño normal'; } },
  gestos(c){
    let P = null, ult = 0, ux = 0, uy = 0, fin = 0;
    const dos = e => { const [a, b] = e.touches; return { d:Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x:(a.clientX + b.clientX) / 2, y:(a.clientY + b.clientY) / 2 }; };
    c.addEventListener('touchstart', e => { if(e.touches.length === 2 && $('#manDoc')){ e.preventDefault(); const p = dos(e); P = { ...p, k:this.k }; } }, { passive:false });
    c.addEventListener('touchmove', e => { if(!P || e.touches.length !== 2) return; e.preventDefault(); const p = dos(e); c.scrollLeft -= p.x - P.x; c.scrollTop -= p.y - P.y; P.x = p.x; P.y = p.y; this.zoom(P.k * p.d / P.d, p.x, p.y); }, { passive:false });
    c.addEventListener('touchend', e => { if(P){ if(e.touches.length < 2){ P = null; fin = Date.now(); } return; }
      // doble toque en el texto → volver a la app (como antes)
      const t = e.changedTouches[0]; if(!t || e.touches.length || !this.parte || e.target.closest('button') || Date.now() - fin < 600) return; const n = Date.now();
      if(n - ult < 320 && Math.hypot(t.clientX - ux, t.clientY - uy) < 40){ e.preventDefault(); this.cerrar(); return; } ult = n; ux = t.clientX; uy = t.clientY; }, { passive:false });
    ['gesturestart', 'gesturechange'].forEach(t => c.addEventListener(t, e => e.preventDefault(), { passive:false }));   // Safari: que no amplíe toda la app
    c.addEventListener('dblclick', e => { if(this.parte && !e.target.closest('button') && Date.now() - fin > 600) this.cerrar(); });
    c.addEventListener('wheel', e => { if(!(e.ctrlKey || e.metaKey) || !$('#manDoc')) return; e.preventDefault(); this.zoom(this.k * Math.exp(-e.deltaY * .004), e.clientX, e.clientY); }, { passive:false });
    this._med = () => { if(this.parte) this.medir(); }; addEventListener('resize', this._med);
  },
  // 0 = el índice (arriba del todo); 1, 2, 3… = cada tema
  irA(n){ const c = $('#manCuerpo'), d = $('#manDoc'); if(!d) return; const el = n ? $(`[data-tema="${n}"]`, d) : null; const y = el ? el.offsetTop * this.k - 10 : 0;
    c.scrollTo({ left:0, top:Math.max(0, y), behavior:Math.abs(c.scrollTop - y) > 1800 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if(el){ el.classList.remove('man-aqui'); void el.offsetWidth; el.classList.add('man-aqui'); } },
  cerrar(desdeAtras){
    const v = $('#manualV'); if(!v) return;
    removeEventListener('keydown', this._tecla); removeEventListener('popstate', this._pop); removeEventListener('resize', this._med);
    if(!desdeAtras && history.state && history.state.manual) history.back();
    this.parte = null; this.soltarUrls();
    v.id = 'manualFuera'; v.classList.remove('man-ver'); setTimeout(() => v.remove(), 200);
  }
};
function abrirManual(){ Manual.abrir(); }
