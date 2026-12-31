/* PorHacer3 · Escribir: un editor de texto con dictado por voz
   Pulsas el micro y lo que dices se escribe donde está el cursor; vuelves a pulsar y para.
   Negrita, cursiva, subrayado, tamaño, listas, alinear, marcador, fotos (pegar o 📷) y deshacer.
   Se guarda solo en este aparato y se puede guardar como .docx (lo abren Word y Pages). */

const Escribir = {
  TAM: { peq:'15px', normal:'18px', grande:'24px', titulo:'32px' },
  lista(){ try{ return JSON.parse(lsGet('ph3-escritos') || '[]') || []; }catch(e){ return []; } },
  ponerLista(l){ try{ localStorage.setItem('ph3-escritos', JSON.stringify(l)); }catch(e){ toast('⚠️ No cabe más en este aparato: guarda alguno en .docx y bórralo'); throw e; } if(typeof Guardar !== 'undefined') Guardar.cambioEscribir(); },
  nombre(){ return ((App.ajustes && App.ajustes.nombreEscribir) || '').trim() || 'Escribir'; },
  actual(){ return this.lista().find(d => d.id === this.id) || null; },

  abrir(){
    soloVista('vEscribir');
    if(!this.id || !this.actual()){ const l = this.lista(); if(l.length){ l.sort((a, b) => b.cambiado - a.cambiado); this.id = l[0].id; } else this.nuevo(true); }
    this.cargar();
  },
  activa(){ return $('#vEscribir').classList.contains('activa'); },
  cargar(){
    const d = this.actual(); if(!d) return;
    $('#esTitulo').value = d.titulo || '';
    $('#esTexto').innerHTML = htmlSeguro(d.html);
    this.figs = JSON.parse(JSON.stringify(d.figs || [])); this.sel = null; this.hf = d.hf ? JSON.parse(JSON.stringify(d.hf)) : null; this.orient = d.orient || 'v'; this.tabs = (d.tabs || []).slice();
    this.portada = d.portada ? JSON.parse(JSON.stringify(d.portada)) : null;   // V20.21
    if(this.conPortada()) this.recursos().then(() => { this.paginar(); $('#esHojas') && ($('#esHojas').dataset.k = ''); this.paginar(); this.prepararPortadaJpg(); }).catch(() => {}); else this.prepararPortadaJpg();
    this.pintarFigs(); this.contar();
    requestAnimationFrame(() => { this.migrar(); this.paginar(); });
  },
  // ¿está vacío? (sin título, sin texto, sin fotos ni figuras)
  vacio(d){ return !d || (!(d.portada && d.portada.on) && !(d.titulo || '').trim() && !(d.figs || []).length && !/<img/i.test(d.html || '') && !(new DOMParser().parseFromString(d.html || '', 'text/html').body.textContent || '').replace(/[\s\u200b]/g, '')); },
  nuevo(silencio){
    this.guardarYa();
    const d = { id:nuevoId('es'), titulo:'', html:'', creado:Date.now(), cambiado:Date.now() };
    const l = this.lista(); l.push(d); this.ponerLista(l); this.id = d.id;
    if(!silencio){ this.cargar(); setTimeout(() => $('#esTexto').focus(), 100); toast('📝 Escrito nuevo'); }
  },
  // se guarda solo mientras escribes
  cambio(){ clearTimeout(this._t); if(!Voz.activo) $('#esEstado').textContent = '✏️ Escribiendo…'; this._t = setTimeout(() => this.guardarYa(), 700); this.contar(); clearTimeout(this._tp); this._tp = setTimeout(() => this.paginar(), 120); },
  guardarYa(){
    clearTimeout(this._t);
    const l = this.lista(), d = l.find(x => x.id === this.id); if(!d || !$('#esTexto')) return;
    const html = this.htmlLimpio(), tit = $('#esTitulo').value.trim(), figs = JSON.stringify(this.figs || []);
    const hf = JSON.stringify(this.hf || null), extra = JSON.stringify([this.orient || 'v', this.tabs || []]), por = JSON.stringify(this.portada || null);
    if(d.html === html && (d.titulo || '') === tit && JSON.stringify(d.figs || []) === figs && JSON.stringify(d.hf || null) === hf && JSON.stringify([d.orient || 'v', d.tabs || []]) === extra && JSON.stringify(d.portada || null) === por) { if(!Voz.activo) $('#esEstado').textContent = '✓ Guardado'; return; }
    d.html = html; d.titulo = tit; d.figs = JSON.parse(figs); d.hf = JSON.parse(hf); d.orient = this.orient || 'v'; d.tabs = (this.tabs || []).slice(); d.portada = JSON.parse(por); if(!d.portada) delete d.portada; d.cambiado = Date.now(); this.ponerLista(l);
    if(!Voz.activo) $('#esEstado').textContent = '✓ Guardado';
  },
  contar(){ const t = ($('#esTexto').innerText || '').trim(); const n = t ? t.split(/\s+/).length : 0; this._palabras = n + (n === 1 ? ' palabra' : ' palabras'); this.pintarPagina(); },

  /* ---------- Páginas (como en Word): hojas A4 una debajo de otra, con su número ----------
     El texto sigue siendo uno solo; si un párrafo no cabe al final de una hoja, pasa entero a la siguiente
     (se le pone un margen «data-salto» que no se guarda). */
  PAG_G: 22, PAG_M: 30, PAG_MB: 34,
  /* V20.20 · La hoja es un A4 DE VERDAD: 21 × 29,7 cm con letra de 12 y márgenes de 2,5 cm, igual que al imprimir
     (en la pantalla 18 px = 12 pt, así que la hoja mide 893 px de ancho). Se ve entera, ajustada al ancho de la pantalla.
     Con «🔍 Lupa» se hace más grande o más pequeña (dos dedos, ＋/－ o Ctrl + rueda); al quitar la lupa vuelve a verse entera. */
  A4W: 893, A4WH: 1263, LAT: 106,
  horizontal(){ return this.orient === 'h'; },
  anchoA4(){ return this.horizontal() ? this.A4WH : this.A4W; },
  medidas(){ const W = this.anchoA4(); return { W, H:Math.round(W * (this.horizontal() ? 210 / 297 : 297 / 210)), G:this.PAG_G }; },
  // cuánto se ha encogido o ampliado un elemento en la pantalla (1 = tamaño real)
  escalaDe(el){ if(!el || !el.offsetWidth) return 1; const r = el.getBoundingClientRect().width; return r ? r / el.offsetWidth : 1; },
  k(){ return this._k || 1; },
  ajustarVista(fx, fy){
    const P = $('#esPapel'), Hj = $('#esHoja'), R = $('#esReglaH'); if(!P || !Hj || !this.activa()) return;
    const W = this.anchoA4(), cs = getComputedStyle(Hj);
    const disp = Math.max(120, Hj.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
    const ajuste = Math.min(1, disp / W), viejo = this.k();   // en el ordenador, como mucho a tamaño real (como Word al 100 %)
    // el punto que hay debajo de los dedos (o en el centro) se queda en su sitio al ampliar
    const hr = Hj.getBoundingClientRect(); if(fx == null){ fx = hr.left + hr.width / 2; fy = hr.top + hr.height / 2; }
    const pr0 = P.getBoundingClientRect(), px = (fx - pr0.left) / viejo, py = (fy - pr0.top) / viejo;
    const k = this.lupa ? Math.max(0.25, Math.min(3, this._kLupa || ajuste)) : ajuste;
    this._k = k;
    P.style.width = W + 'px'; P.style.transformOrigin = '0 0'; P.style.transform = Math.abs(k - 1) < 0.001 ? '' : `scale(${k})`;
    const alto = P.offsetHeight, sobra = Math.max(0, disp - W * k);
    P.style.marginBottom = (alto * k - alto) + 'px'; P.style.marginRight = (W * k - W) + 'px'; P.style.marginLeft = (sobra / 2) + 'px';
    if(R){ R.style.width = W + 'px'; R.style.transformOrigin = '0 0'; R.style.transform = P.style.transform; R.style.marginRight = P.style.marginRight; R.style.marginLeft = P.style.marginLeft;
      R.style.marginBottom = (6 + 22 * k - 22) + 'px'; }
    if(this.lupa && Math.abs(k - viejo) > 0.001){ const pr1 = P.getBoundingClientRect(); Hj.scrollLeft += pr1.left + px * k - fx; Hj.scrollTop += pr1.top + py * k - fy; }
    Hj.classList.toggle('con-lupa', !!this.lupa);
    const z = $('#esZoomN'); if(z) z.textContent = Math.round(k * 100 / (ajuste || 1)) + ' %';
  },
  ponerLupa(on){
    this.lupa = !!on;
    const b = $('#esLupa'); if(b) b.classList.toggle('on', this.lupa);
    let z = $('#esZoom');
    if(this.lupa && !z){ z = document.createElement('div'); z.id = 'esZoom'; z.className = 'es-zoom';
      z.innerHTML = '<button type="button" data-z="-" aria-label="Más pequeña">－</button><span id="esZoomN"></span><button type="button" data-z="+" aria-label="Más grande">＋</button><button type="button" data-z="x" aria-label="Quitar la lupa">✕</button>';
      $('#vEscribir').appendChild(z);
      z.addEventListener('mousedown', e => e.preventDefault());
      z.onclick = e => { const b2 = e.target.closest('[data-z]'); if(!b2) return; const v = b2.dataset.z;
        if(v === 'x'){ this.ponerLupa(false); return; }
        this._kLupa = Math.max(0.25, Math.min(3, this.k() * (v === '+' ? 1.25 : 0.8))); this.ajustarVista(); }; }
    if(z) z.hidden = !this.lupa;
    if(this.lupa){ if(!this._kLupa) this._kLupa = Math.max(0.25, this.k() * 2); toast('🔍 Lupa: abre o cierra dos dedos sobre la hoja (o ＋ / －). Vuelve a tocar 🔍 para ver la hoja entera', null, null, 4000); }
    this.ajustarVista();
  },
  enlazarLupa(){
    const Hj = $('#esHoja'); if(!Hj || Hj._lupa) return; Hj._lupa = true;
    let P = null;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    Hj.addEventListener('touchstart', e => { if(!this.lupa || e.touches.length !== 2) return; P = { d0:dist(e.touches), k0:this.k() }; this._pellizcoLupa = true; }, { passive:true });
    Hj.addEventListener('touchmove', e => {
      if(!P || e.touches.length < 2) return; e.preventDefault();
      const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      this._kLupa = Math.max(0.25, Math.min(3, P.k0 * dist(e.touches) / Math.max(10, P.d0))); this.ajustarVista(cx, cy);
    }, { passive:false });
    const fin = e => { if(P && (!e.touches || e.touches.length < 2)){ P = null; setTimeout(() => { this._pellizcoLupa = false; }, 250); } };
    Hj.addEventListener('touchend', fin); Hj.addEventListener('touchcancel', fin);
    ['gesturestart', 'gesturechange'].forEach(t => Hj.addEventListener(t, e => { if(this.lupa) e.preventDefault(); }));
    Hj.addEventListener('wheel', e => { if(!(e.ctrlKey || e.metaKey)) return; e.preventDefault();
      if(!this.lupa){ this.lupa = true; const b = $('#esLupa'); if(b) b.classList.add('on'); this.ponerLupa(true); }
      this._kLupa = Math.max(0.25, Math.min(3, this.k() * Math.exp(-e.deltaY * 0.004))); this.ajustarVista(e.clientX, e.clientY); }, { passive:false });
  },
  anchoCm(){ return this.horizontal() ? 29.7 : 21; },
  htmlLimpio(){
    const c = $('#esTexto').cloneNode(true);
    c.querySelectorAll('[data-salto]').forEach(el => { el.style.marginTop = ''; el.removeAttribute('data-salto'); if(!el.getAttribute('style')) el.removeAttribute('style'); });
    return c.innerHTML;
  },
  paginar(){
    const T = $('#esTexto'), P = $('#esPapel'); if(!T || !P || !this.activa()) return;
    const { W, H, G } = this.medidas(), paso = H + G, { M, MB } = this.margenes();
    T.style.paddingTop = (M + (this.conPortada() ? paso : 0)) + 'px'; T.style.paddingBottom = MB + 'px'; T.style.paddingLeft = T.style.paddingRight = this.LAT + 'px';
    P.style.width = W + 'px';
    this.ajustarTabs(T, W / this.anchoCm());
    const n = Math.max(this.saltos(T, H, paso, M, MB), ...this.figs.map(f => Math.ceil((this.caja(f).y + this.caja(f).h + MB) / paso)));
    this._paginas = n; P.style.minHeight = (n * paso - G) + 'px';
    const hs = $('#esHojas'), clave = H + '|' + n + '|' + JSON.stringify(this.hf || null) + this.orient + '|' + JSON.stringify(this.portada || null);
    if(hs.dataset.k !== clave){ hs.dataset.k = clave; hs.innerHTML = Array.from({ length:n }, (_, i) => `<div class="es-pag" style="top:${i * paso}px;height:${H}px">${this.hojaHF(i, W)}</div>`).join(''); }
    this.reglas(W, H, n);
    this.ajustarVista();
    this.pintarPagina();
  },
  // si un párrafo no cabe al final de una hoja, pasa entero a la siguiente; devuelve cuántas hojas hacen falta
  saltos(T, H, paso, M, MB){
    T.querySelectorAll('[data-salto]').forEach(el => { el.style.marginTop = ''; el.removeAttribute('data-salto'); if(!el.getAttribute('style')) el.removeAttribute('style'); });
    for(const el of T.children){
      if(el.hasAttribute('data-saltopag')){   // V20.2: salto de página → empieza en la hoja siguiente
        const top = el.offsetTop, k = Math.floor(top / paso);
        if(top > k * paso + M + 2){ const extra = (k + 1) * paso + M - top; const mt = parseFloat(getComputedStyle(el).marginTop) || 0; el.style.marginTop = (mt + extra) + 'px'; el.setAttribute('data-salto', ''); }
        continue; }
      if(el.offsetHeight >= H - M - MB) continue;            // más alto que una hoja: no se puede mover
      const top = el.offsetTop, bot = top + el.offsetHeight, k = Math.floor(top / paso), fin = k * paso + H - MB;
      if(bot > fin){ const extra = (k + 1) * paso + M - top; const mt = parseFloat(getComputedStyle(el).marginTop) || 0; el.style.marginTop = (mt + extra) + 'px'; el.setAttribute('data-salto', ''); }
    }
    const rg = document.createRange(); rg.selectNodeContents(T); const rb = rg.getBoundingClientRect(), tb = T.getBoundingClientRect();
    const alto = rb.height ? (rb.bottom - tb.top) / this.escalaDe(T) : 0;   // hasta donde llega lo escrito (no el alto de la caja)
    return Math.max(1, Math.ceil((alto + MB) / paso));
  },
  /* ---------- Iconos del pie (sin color: toman el del texto del botón) ---------- */
  ICO_CARPETA: '<svg class="es-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9.5A1.5 1.5 0 0 0 19.5 8h-7.4l-2-2.5H4.5A1.5 1.5 0 0 0 3 7z"/></svg>',
  ICO_IMPRESORA: '<svg class="es-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3.5h10V9"/><rect x="3" y="9" width="18" height="8" rx="1.8"/><path d="M7 14h10v6.5H7z"/><circle cx="17.5" cy="11.8" r=".6"/></svg>',
  /* ---------- La barra de arriba: mantén pulsado un botón y arrástralo a otro sitio (el orden se guarda) ---------- */
  claveBoton(b){ return b.id || (b.dataset.c ? 'c:' + b.dataset.c : ''); },
  ordenBarra(){
    const B = $('#esBarra'); if(!B || B._orden) return; B._orden = true;
    const todos = () => [...B.children].filter(b => b.tagName === 'BUTTON');
    this._ordenBase = todos().map(b => this.claveBoton(b));
    let guard = []; try{ guard = JSON.parse(lsGet('ph3-es-barra') || '[]') || []; }catch(e){}
    if(guard.length){ const mapa = {}; todos().forEach(b => { mapa[this.claveBoton(b)] = b; });
      const orden = guard.filter(k => mapa[k]); this._ordenBase.forEach((k, i) => { if(!orden.includes(k)) orden.splice(Math.min(i, orden.length), 0, k); });
      orden.forEach(k => B.appendChild(mapa[k])); }
    let D = null;
    const fin = () => { if(!D) return; clearTimeout(D.t); const d = D; D = null;
      if(!d.on) return;
      d.b.classList.remove('moviendo'); B.classList.remove('arrastrando'); this._sinClic = true; setTimeout(() => { this._sinClic = false; }, 400);
      const o = todos().map(b => this.claveBoton(b)); lsSet('ph3-es-barra', o.join() === this._ordenBase.join() ? null : JSON.stringify(o));
      toast('↔️ Botón cambiado de sitio · se queda así', null, null, 1400); };
    B.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if(!b || b.parentElement !== B || (e.pointerType === 'mouse' && e.button)) return;
      D = { b, x:e.clientX, y:e.clientY, id:e.pointerId, on:false };
      D.t = setTimeout(() => { if(!D) return; D.on = true; b.classList.add('moviendo'); B.classList.add('arrastrando'); try{ navigator.vibrate && navigator.vibrate(15); }catch(_){}
        if(!lsGet('ph3-es-barra-av')){ lsSet('ph3-es-barra-av', '1'); toast('↔️ Ahora arrástralo a donde quieras', null, null, 1600); } }, 480); });
    addEventListener('pointermove', e => { if(!D || e.pointerId !== D.id) return;
      if(!D.on){ if(Math.hypot(e.clientX - D.x, e.clientY - D.y) > 8){ clearTimeout(D.t); D = null; } return; }
      e.preventDefault();
      const r = B.getBoundingClientRect(); if(e.clientX < r.left + 30) B.scrollLeft -= 10; else if(e.clientX > r.right - 30) B.scrollLeft += 10;
      const t = todos().find(x => { if(x === D.b) return false; const q = x.getBoundingClientRect(); return e.clientX >= q.left && e.clientX <= q.right; });
      if(t){ const q = t.getBoundingClientRect(); if(e.clientX < q.left + q.width / 2){ if(t.previousElementSibling !== D.b) B.insertBefore(D.b, t); } else if(t.nextElementSibling !== D.b) B.insertBefore(D.b, t.nextSibling); } }, { passive:false });
    addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
    B.addEventListener('touchmove', e => { if(D && D.on && e.cancelable) e.preventDefault(); }, { passive:false });
    B.addEventListener('contextmenu', e => { if(D) e.preventDefault(); });
    B.addEventListener('click', e => { if(this._sinClic){ e.stopPropagation(); e.preventDefault(); this._sinClic = false; } }, true);
  },
  ordenBarraDeSiempre(){
    lsSet('ph3-es-barra', null); const B = $('#esBarra'); if(!B || !this._ordenBase) return;
    const mapa = {}; [...B.children].forEach(b => { mapa[this.claveBoton(b)] = b; }); this._ordenBase.forEach(k => mapa[k] && B.appendChild(mapa[k]));
  },
  /* ---------- Hoja vertical u horizontal ---------- */
  menuHoja(){
    const p = popMio(`<h3 class="mp-h">📄 La hoja</h3>
      <div class="es-ori"><button data-or="v" class="${!this.horizontal() ? 'on' : ''}"><i class="v"></i>Vertical</button><button data-or="h" class="${this.horizontal() ? 'on' : ''}"><i class="h"></i>Horizontal</button></div>
      <p class="aj-ayuda" style="margin-top:8px">Se ve así en las hojas y sale así al imprimir, en el PDF y en el .docx.</p>
      <div class="mp-fila"><button class="mp-b mp-pri" data-x>Listo</button></div>`);
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; if(b.dataset.or){ this.orient = b.dataset.or; $$('[data-or]', p).forEach(x => x.classList.toggle('on', x === b)); this.paginar(); this.cambio(); toast(this.horizontal() ? '📄 Hoja horizontal' : '📄 Hoja vertical', null, null, 1200); } else cerrarPopMio(); };
  },
  /* ---------- Tamaño de la letra: en puntos (6 a 120) o pequeña / normal / grande / título ---------- */
  menuTam(){
    const t = this.tamAqui(), act = t.startsWith('pt:') ? +t.slice(3) : { peq:10, normal:12, grande:16, titulo:21 }[t] || 12;
    const nums = Array.from({ length:115 }, (_, i) => i + 6);
    const p = popMio(`<h3 class="mp-h">Aa Tamaño de la letra</h3>
      <div class="ab-tit">En puntos (pt) <small>· desliza y toca</small></div>
      <div class="es-pts"><div class="es-pts-c" id="ptsC">${nums.map(n => `<button data-pt="${n}" class="${n === act ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="ab-tit">O rápido</div>
      <div class="es-tams2">${[['peq','Pequeña'],['normal','Normal'],['grande','Grande'],['titulo','Título']].map(([k, n]) => `<button data-tam="${k}" class="${t === k ? 'on' : ''}" style="font-size:${this.TAM[k]}">${n}</button>`).join('')}</div>
      <div class="mp-fila"><button class="mp-b" data-x>Cerrar</button></div>`);
    const c = $('#ptsC', p), on = $('.on', c); if(on) setTimeout(() => { c.scrollLeft = on.offsetLeft - c.clientWidth / 2 + on.offsetWidth / 2; }, 30);
    p.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return;
      if(b.dataset.pt){ cerrarPopMio(); this.restaurarCursor(); this.cmd('tam', 'pt:' + b.dataset.pt); toast('Aa ' + b.dataset.pt + ' pt', null, null, 900); }
      else if(b.dataset.tam){ cerrarPopMio(); this.restaurarCursor(); this.cmd('tam', b.dataset.tam); }
      else cerrarPopMio(); };
  },
  /* ---------- Tabuladores: «⇥ Tab» salta al siguiente palito de la regla (o, si no hay, al siguiente centímetro) ---------- */
  ponerTab(){
    const e = $('#esTexto'), s = getSelection(); if(!s.rangeCount || !e.contains(s.getRangeAt(0).startContainer)) return;
    // a mano (no con insertHTML: al principio de un párrafo lo dejaba fuera)
    const r = s.getRangeAt(0); r.deleteContents();
    const sp = document.createElement('span'); sp.className = 'es-tab'; sp.contentEditable = 'false'; sp.textContent = '\u00a0';
    const z = document.createTextNode('\u200b'); r.insertNode(z); r.insertNode(sp);
    const q = document.createRange(); q.setStart(z, 1); q.collapse(true); s.removeAllRanges(); s.addRange(q);
    this.ajustarTabs(e, $('#esPapel').clientWidth / this.anchoCm()); this.cambio();
    if(!(this.tabs || []).length && !this._avisoTab){ this._avisoTab = true; toast('⇥ Salta de centímetro en centímetro. Para poner tus propios tabuladores, toca la regla de arriba (📏 Regla)', null, null, 4500); }
  },
  // cada tabulador ocupa justo hasta el siguiente palito (o centímetro)
  ajustarTabs(T, cmPx, tabsCm){
    const ts = $$('.es-tab', T); if(!ts.length) return;
    const stops = (tabsCm || this.tabs || []).map(c => c * cmPx).sort((a, b) => a - b), cs = getComputedStyle(T), x0 = T.getBoundingClientRect().left + (parseFloat(cs.paddingLeft) || 0);
    ts.forEach(t => { t.style.width = '0px'; });
    const kT = this.escalaDe(T), x0b = T.getBoundingClientRect().left + (parseFloat(cs.paddingLeft) || 0) * kT;
    ts.forEach(t => { const x = (t.getBoundingClientRect().left - x0b) / kT, sig = stops.find(v => v > x + 2); t.style.width = Math.max(4, (sig != null ? sig : (Math.floor(x / cmPx + 0.05) + 1) * cmPx) - x) + 'px'; });
  },
  // la regla de arriba: tocar = poner un palito; arrastrar un palito = moverlo; tirar hacia abajo = quitarlo
  enlazarRegla(){
    const rh = $('#esReglaH'); let D = null;
    const cmDe = x => { const r = rh.getBoundingClientRect(), cm = r.width / this.anchoCm(); return Math.max(0, Math.round((x - r.left - this.LAT * this.escalaDe(rh)) / cm * 4) / 4); };
    const pinta = () => this.reglas(this.medidas().W, this.medidas().H, this._paginas || 1);
    rh.addEventListener('pointerdown', e => {
      e.preventDefault(); const c = cmDe(e.clientX), ls = this.tabs = this.tabs || [];
      let i = ls.findIndex(v => Math.abs(v - c) < 0.4);
      if(i < 0 || e.target.closest('.rg-palo')){ ls.push(c); i = ls.length - 1; }
      D = { i, y:e.clientY, id:e.pointerId }; try{ rh.setPointerCapture(e.pointerId); }catch(_){} pinta();
    });
    rh.addEventListener('pointermove', e => { if(!D || e.pointerId !== D.id) return; this.tabs[D.i] = cmDe(e.clientX); rh.classList.toggle('quitar', e.clientY - D.y > 30); pinta(); });
    const fin = e => { if(!D) return; const quitar = e.clientY - D.y > 30, v = this.tabs[D.i];
      if(quitar) this.tabs.splice(D.i, 1); this.tabs = [...new Set(this.tabs)].sort((a, b) => a - b); D = null; rh.classList.remove('quitar');
      this.paginar(); this.cambio(); toast(quitar ? '⌐ Tabulador quitado' : '⌐ Tabulador a ' + String(v).replace('.', ',') + ' cm · tira hacia abajo para quitarlo', null, null, 1800); };
    rh.addEventListener('pointerup', fin); rh.addEventListener('pointercancel', fin);
  },
  /* ---------- Cabecera y pie de página ---------- */
  HF0(){ return { on:false, cab:'', pie:'', num:'abajo-centro', primera:true, alin:'centro' }; },
  margenes(){
    const h = this.hf || {}, on = !!h.on, arr = on && (h.cab || /^arriba/.test(h.num || '')), abj = on && (h.pie || /^abajo/.test(h.num || ''));
    return { M:arr ? 140 : this.LAT, MB:abj ? 140 : this.LAT };   // V20.20: igual que al imprimir (94/124 px en una hoja de 794)
  },
  // lo que lleva cada hoja: cabecera, pie y número (o, sin cabecera ni pie, solo el número de guía, que no se imprime)
  hojaHF(i, ancho){
    if(i === 0 && this.conPortada()) return this.portadaHtml(this.portada, ancho || this.anchoA4());   // V20.21: la portada, sin cabecera ni pie
    const h = this.hf || {};
    if(!h.on) return `<span class="es-guia">${i + 1}</span>`;
    if(i === 0 && h.primera === false) return '';
    const num = h.num && h.num !== 'no' ? h.num : '', al = 'al-' + (h.alin || 'centro');
    return (h.cab ? `<div class="es-pcab ${al} ${/^arriba/.test(num) ? 'con-num' : ''}">${htmlSeguro(h.cab)}</div>` : '')
      + (h.pie ? `<div class="es-ppie ${al} ${/^abajo/.test(num) ? 'con-num' : ''}">${htmlSeguro(h.pie)}</div>` : '')
      + (num ? `<span class="es-pnum ${num}">${i + 1}</span>` : '');
  },
  menuCabecera(){
    this.guardarYa();
    const h = this.hf = { ...this.HF0(), ...(this.hf || {}) };
    const NUMS = [['arriba-izq','↖'],['arriba-centro','⬆'],['arriba-der','↗'],['abajo-izq','↙'],['abajo-centro','⬇'],['abajo-der','↘']];
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">📑 Cabecera y pie</h3><button class="mp-b mp-pri ts-listo" data-x>✓ Volver</button></div>
      <label class="check"><input type="checkbox" id="hfOn" ${h.on ? 'checked' : ''}><span class="caja"></span><span>Poner cabecera y pie de página<small>Se ven en cada hoja, al imprimir, en el PDF y en el .docx</small></span></label>
      <div id="hfCuerpo" class="${h.on ? '' : 'hf-off'}">
        <div class="ab-tit">⬆ Cabecera <small>(hasta 3 líneas)</small></div>
        <div class="hf-ed" id="hfCab" contenteditable="true" data-ph="Escribe aquí la cabecera…">${htmlSeguro(h.cab)}</div>
        <div class="hf-bar"><button data-img="hfCab">📷 Imagen</button><button data-neg="hfCab"><b>B</b> Negrita</button><button data-vaciar="hfCab">🧹 Vaciar</button></div>
        <div class="ab-tit">⬇ Pie de página <small>(hasta 3 líneas)</small></div>
        <div class="hf-ed" id="hfPie" contenteditable="true" data-ph="Escribe aquí el pie de página…">${htmlSeguro(h.pie)}</div>
        <div class="hf-bar"><button data-img="hfPie">📷 Imagen</button><button data-neg="hfPie"><b>B</b> Negrita</button><button data-vaciar="hfPie">🧹 Vaciar</button></div>
        <div class="ab-tit">Alineación del texto</div>
        <div class="seg" id="hfAl">${[['izq','⇤ Izquierda'],['centro','↔ Centro'],['der','⇥ Derecha']].map(([v, t]) => `<button data-al="${v}" class="${h.alin === v ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="ab-tit">Número de página</div>
        <div class="hf-nums"><div class="hf-hoja">${NUMS.map(([v, ic]) => `<button data-num="${v}" class="hf-n ${v} ${h.num === v ? 'on' : ''}" aria-label="${v}">${h.num === v ? '1' : ic}</button>`).join('')}</div>
          <button data-num="no" class="hf-sin ${h.num === 'no' ? 'on' : ''}">Sin número</button></div>
        <label class="check"><input type="checkbox" id="hfPri" ${h.primera === false ? 'checked' : ''}><span class="caja"></span><span>Sin cabecera ni pie en la primera página<small>Como en una portada</small></span></label>
      </div>`, 'es-hf-pop');
    const cab = $('#hfCab', p), pie = $('#hfPie', p);
    const aplicar = () => { this.hf = { ...this.hf, on:$('#hfOn', p).checked, cab:cab.innerHTML.replace(/<br>$/, ''), pie:pie.innerHTML.replace(/<br>$/, ''), primera:!$('#hfPri', p).checked };
      if(!(cab.textContent.trim() || cab.querySelector('img'))) this.hf.cab = ''; if(!(pie.textContent.trim() || pie.querySelector('img'))) this.hf.pie = '';
      $('#hfCuerpo', p).classList.toggle('hf-off', !this.hf.on); this.paginar(); this.cambio(); };
    [cab, pie].forEach(ed => {
      ed.addEventListener('input', aplicar);
      ed.addEventListener('keydown', e => { if(e.key === 'Enter' && (ed.innerText.replace(/\n$/, '').split('\n').length >= 3)){ e.preventDefault(); toast('Como mucho 3 líneas'); } });
      ed.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    });
    $('#hfOn', p).onchange = aplicar; $('#hfPri', p).onchange = aplicar;
    p.addEventListener('mousedown', e => { if(e.target.closest('[data-neg]')) e.preventDefault(); });
    p.onclick = async e => {
      const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if('x' in d){ cerrarPopMio(); this.paginar(); return; }
      if(d.al){ this.hf.alin = d.al; $$('[data-al]', p).forEach(x => x.classList.toggle('on', x === b)); }
      else if(d.num){ this.hf.num = d.num; $$('[data-num]', p).forEach(x => { x.classList.toggle('on', x === b); if(x.classList.contains('hf-n')) x.textContent = x === b ? '1' : NUMS.find(n => n[0] === x.dataset.num)[1]; }); }
      else if(d.vaciar){ $('#' + d.vaciar, p).innerHTML = ''; }
      else if(d.neg){ const ed = $('#' + d.neg, p); ed.focus(); document.execCommand('bold'); }
      else if(d.img){ const ed = $('#' + d.img, p), fs = await elegirFotos(false, true); if(!fs.length) return;
        for(const f of fs){ try{ const src = await aligerarImg(f, 600, .8); const im = document.createElement('img'); im.src = src; ed.appendChild(im); }catch(er){ toast('⚠️ No se ha podido leer esa imagen'); } } }
      else return;
      if(!this.hf.on && (d.al || d.num || d.img)){ this.hf.on = true; $('#hfOn', p).checked = true; }
      aplicar();
    };
  },

  /* ---------- Tipo de letra y color de la letra ---------- */
  // Las letras que suelen tener el iPhone/iPad, el Mac, Windows y Android: se muestran solo las que hay en ESTE aparato.
  LETRAS: ['Arial','Arial Black','Arial Rounded MT Bold','Avenir','Avenir Next','Baskerville','Bodoni 72','Bradley Hand','Calibri','Cambria','Candara','Chalkboard SE','Chalkduster','Comic Sans MS','Consolas','Constantia','Copperplate','Corbel','Courier New','Didot','Futura','Garamond','Georgia','Gill Sans','Helvetica','Helvetica Neue','Hoefler Text','Impact','Lucida Grande','Marker Felt','Menlo','Noteworthy','Optima','Palatino','Papyrus','Roboto','Rockwell','Savoye LET','Segoe Print','Segoe Script','Segoe UI','Snell Roundhand','Tahoma','Times New Roman','Trebuchet MS','Verdana','American Typewriter','Apple Chancery','Brush Script MT','Noto Serif','Noto Sans','Droid Serif','Cochin','Charter','Big Caslon','Kailasa','Zapfino','Party LET','Luminari','Herculanum','Trattatello','Ink Free','Lucida Handwriting','Lucida Console','Book Antiqua','Century Gothic','Franklin Gothic Medium','Gabriola','Georgia Pro','Sitka Text','Bahnschrift'],
  hayLetra(f){
    try{
      const c = this._cvL || (this._cvL = document.createElement('canvas').getContext('2d')), txt = 'mmmmmmmmmlliWWOO@#0123';
      return ['monospace', 'serif', 'sans-serif'].some(base => { c.font = '40px ' + base; const a = c.measureText(txt).width; c.font = `40px "${f}", ${base}`; return c.measureText(txt).width !== a; });
    }catch(e){ return false; }
  },
  letrasAqui(){ if(!this._letras){ this._letras = this.LETRAS.filter(f => this.hayLetra(f)).sort((a, b) => a.localeCompare(b)); } return this._letras; },
  menuLetra(){
    const recientes = (() => { try{ return JSON.parse(lsGet('ph3-es-letras') || '[]'); }catch(e){ return []; } })();
    const fila = f => `<button class="es-fuente" data-font="${esc(f)}" style="font-family:'${esc(f)}',sans-serif">${esc(f)}</button>`;
    const pintar = (ls, q) => { const n = norm(q || ''); return ls.filter(f => !n || norm(f).includes(n)).map(fila).join('') || '<p class="aj-ayuda">No hay ninguna con ese nombre.</p>'; };
    const puedeTodas = 'queryLocalFonts' in window;
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">𝐀 Tipo de letra</h3><button class="mp-b mp-pri ts-listo" data-x>✓ Listo</button></div>
      <p class="aj-ayuda" style="margin:0 0 8px">Selecciona antes el texto (o elígela y escribe). Salen las letras que tiene <b>este aparato</b>.</p>
      <div class="gx-buscar" style="margin-bottom:8px"><span>🔍</span><input id="lfQ" type="search" placeholder="Buscar letra…" autocomplete="off"></div>
      ${recientes.length ? `<div class="ab-tit">Usadas hace poco</div><div class="es-fuentes">${recientes.map(fila).join('')}</div>` : ''}
      <div class="ab-tit">De este aparato <small id="lfN"></small></div>
      <button class="es-fuente es-fuente-def" data-font="">Normal (la de siempre)</button>
      <div class="es-fuentes" id="lfLista"></div>
      ${puedeTodas ? '<button class="sh-op" data-todas>🔍 Ver TODAS las letras de este ordenador</button>' : ''}`, 'es-hf-pop');
    let lista = this.letrasAqui();
    const re = () => { $('#lfLista', p).innerHTML = pintar(lista, $('#lfQ', p).value); $('#lfN', p).textContent = '(' + lista.length + ')'; };
    re(); $('#lfQ', p).oninput = re;
    p.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });
    p.onclick = async e => {
      const b = e.target.closest('button'); if(!b) return;
      if('x' in b.dataset){ cerrarPopMio(); return; }
      if('todas' in b.dataset){ try{ const fs = await window.queryLocalFonts(); lista = [...new Set([...lista, ...fs.map(f => f.family)])].sort((a, c) => a.localeCompare(c)); re(); toast('🔍 ' + lista.length + ' letras'); }catch(er){ toast('No se ha dado permiso para ver las letras'); } return; }
      if(b.dataset.font != null){
        const f = b.dataset.font; cerrarPopMio(); this.restaurarCursor();
        this.cmd('letra', f ? `"${f}"` : 'inherit');
        if(f){ const r = [f, ...recientes.filter(x => x !== f)].slice(0, 6); lsSet('ph3-es-letras', JSON.stringify(r)); }
        toast('𝐀 ' + (f || 'Letra normal'), null, null, 1200);
      }
    };
  },
  COLORES_LETRA: ['#000000','#434343','#666666','#999999','#b7b7b7','#d9d9d9',
    '#c4170f','#e5201c','#f08a1a','#f2c418','#3fae5a','#14b8a6','#2f80ed','#1a3fa8','#8b5cf6','#e84898',
    '#f4b3cf','#ffd5bf','#fbe3a0','#c8ead8','#cfe4f7','#ddd6f6',
    '#7a4e2d','#c49a6c','#a3cf3e','#0b6e4f','#7b1fa2','#ff6f61'],
  menuColor(){
    const recientes = (() => { try{ return JSON.parse(lsGet('ph3-es-colores') || '[]'); }catch(e){ return []; } })();
    const bot = c => `<button data-col="${c}" style="background:${c}" aria-label="${c}"></button>`;
    const p = popMio(`<h3 class="mp-h">🎨 Color de la letra</h3>
      <p class="aj-ayuda" style="margin:0 0 8px">Selecciona antes el texto (o elige el color y escribe).</p>
      ${recientes.length ? `<div class="ab-tit">Usados hace poco</div><div class="es-cols">${recientes.map(bot).join('')}</div>` : ''}
      <div class="ab-tit">Colores</div><div class="es-cols">${this.COLORES_LETRA.map(bot).join('')}</div>
      <div class="mp-fila" style="margin-top:12px"><label class="mp-b es-colotro">🎨 Otro color…<input type="color" id="ecOtro" value="#e5201c"></label><button class="mp-b" data-col="auto">Automático</button></div>
      <div class="mp-fila"><button class="mp-b mp-pri" data-x>Listo</button></div>`);
    const poner = c => { cerrarPopMio(); this.restaurarCursor(); this.cmd('color', c === 'auto' ? '#222222' : c);
      if(c !== 'auto'){ lsSet('ph3-es-colores', JSON.stringify([c, ...recientes.filter(x => x !== c)].slice(0, 8))); $('#esColMu').style.color = c; } else $('#esColMu').style.color = ''; };
    p.addEventListener('mousedown', e => { if(e.target.closest('button')) e.preventDefault(); });
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; if('x' in b.dataset){ cerrarPopMio(); return; } if(b.dataset.col) poner(b.dataset.col); };
    $('#ecOtro', p).onchange = ev => poner(ev.target.value);
  },

  /* ---------- ✨ Títulos bonitos: letras grandes, varios estilos y un color para cada letra ---------- */
  TIT_ESTILOS: [
    ['clasico', 'Clásico', 'Georgia,"Times New Roman",serif'],
    ['redondo', 'Redondo', 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Arial,sans-serif'],
    ['mano', 'A mano', '"Snell Roundhand","Segoe Script","Brush Script MT",cursive'],
    ['tiza', 'Divertido', '"Marker Felt","Chalkboard SE","Comic Sans MS",cursive'],
    ['fuerte', 'Grueso', 'Impact,"Arial Black","Helvetica Neue",sans-serif'],
    ['maquina', 'Máquina', '"American Typewriter","Courier New",monospace'],
    ['sombra', 'Con sombra', 'ui-rounded,"Arial Rounded MT Bold",Arial,sans-serif'],
    ['borde', 'Con borde', '"Arial Black",Impact,sans-serif']
  ],
  TIT_COLORES: ['#e5201c','#f08a1a','#f2c418','#3fae5a','#14b8a6','#2f80ed','#8b5cf6','#e84898','#c49a6c','#7a4e2d','#1c1c1e','#9aa0a6'],
  ARCOIRIS: ['#e5201c','#f08a1a','#f2c418','#3fae5a','#2f80ed','#8b5cf6','#e84898'],
  titHtml(t){
    const st = this.TIT_ESTILOS.find(e => e[0] === t.estilo) || this.TIT_ESTILOS[0], px = t.tam === 'enorme' ? 46 : t.tam === 'mediano' ? 28 : 36;
    const letras = [...(t.texto || '')].map((ch, i) => ch === ' ' ? ' ' : `<span style="color:${(t.colores || [])[i] || t.color || '#e5201c'}">${esc(ch)}</span>`).join('');
    return `<div class="es-tit tit-${st[0]}" contenteditable="false" data-tit="${esc(JSON.stringify(t))}" style="font-family:${st[2].replace(/"/g, "'")};font-size:${px}px;text-align:${t.alin || 'center'};font-weight:${st[0] === 'mano' ? 400 : 900}">${letras}</div>`;
  },
  tituloBonito(el, alAcabar){
    if(!el && !alAcabar) this.guardarCursor();
    let t = el ? (() => { try{ return JSON.parse(el.dataset.tit); }catch(e){ return null; } })() : null;
    t = t || { texto:'', estilo:'redondo', tam:'grande', color:'#e5201c', colores:[], alin:'center' };
    let sel = null;   // letra elegida (null = todas)
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">✨ ${el ? 'Cambiar el título' : 'Título bonito'}</h3><button class="mp-b mp-pri ts-listo" data-ok>✓ ${el ? 'Guardar' : 'Poner'}</button></div>
      <input class="mp-input" id="tbTxt" placeholder="Escribe el título…" maxlength="60" value="${esc(t.texto)}" autocomplete="off">
      <div class="tb-prev" id="tbPrev"></div>
      <p class="aj-ayuda" id="tbAyuda" style="text-align:center;margin:2px 0 8px">Toca una letra para darle su color, o elige un color para todas.</p>
      <div class="tb-cols" id="tbCols">${this.TIT_COLORES.map(c => `<button data-col="${c}" style="background:${c}" aria-label="Color"></button>`).join('')}<button data-arco class="tb-arco" aria-label="Arcoíris">🌈</button></div>
      <div class="ab-tit">Estilo</div>
      <div class="tb-est">${this.TIT_ESTILOS.map(([k, n, f]) => `<button data-est="${k}" class="tit-${k} ${t.estilo === k ? 'on' : ''}" style="font-family:${f.replace(/"/g, "'")}"><span>Aa</span><small>${n}</small></button>`).join('')}</div>
      <div class="ab-tit">Tamaño y posición</div>
      <div class="seg" id="tbTam">${[['mediano','Mediano'],['grande','Grande'],['enorme','Enorme']].map(([v, n]) => `<button data-tam="${v}" class="${t.tam === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="seg" id="tbAl" style="margin-top:8px">${[['left','⇤ Izquierda'],['center','↔ Centro'],['right','⇥ Derecha']].map(([v, n]) => `<button data-al="${v}" class="${(t.alin || 'center') === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${el ? '<button class="sh-op peligro" data-quitar style="margin-top:12px">🗑️ Quitar este título</button>' : ''}`, 'es-hf-pop');
    const prev = $('#tbPrev', p), txt = $('#tbTxt', p);
    const pintar = () => {
      const st = this.TIT_ESTILOS.find(e => e[0] === t.estilo) || this.TIT_ESTILOS[0];
      prev.className = 'tb-prev tit-' + st[0]; prev.style.fontFamily = st[2].replace(/"/g, "'"); prev.style.fontWeight = st[0] === 'mano' ? 400 : 900; prev.style.textAlign = t.alin || 'center';
      prev.innerHTML = t.texto ? [...t.texto].map((ch, i) => ch === ' ' ? '<span class="tb-esp"> </span>' : `<button data-l="${i}" class="${sel === i ? 'on' : ''}" style="color:${t.colores[i] || t.color}">${esc(ch)}</button>`).join('') : '<em>Tu título</em>';
      $('#tbAyuda', p).textContent = sel == null ? 'Toca una letra para darle su color, o elige un color para todas.' : 'Elige el color de la letra «' + [...t.texto][sel] + '» (toca otra vez la letra para elegir todas).';
    };
    txt.oninput = () => { const n = [...txt.value].length; t.texto = txt.value; t.colores = (t.colores || []).slice(0, n); if(sel != null && sel >= n) sel = null; pintar(); };
    p.onclick = e => {
      const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if(d.l != null){ sel = sel === +d.l ? null : +d.l; pintar(); return; }
      if(d.col){ if(sel == null){ t.color = d.col; t.colores = []; } else { t.colores[sel] = d.col; } pintar(); return; }
      if('arco' in d){ t.colores = [...t.texto].map((ch, i) => this.ARCOIRIS[i % this.ARCOIRIS.length]); sel = null; pintar(); return; }
      if(d.est){ t.estilo = d.est; $$('[data-est]', p).forEach(x => x.classList.toggle('on', x === b)); pintar(); return; }
      if(d.tam){ t.tam = d.tam; $$('[data-tam]', p).forEach(x => x.classList.toggle('on', x === b)); return; }
      if(d.al){ t.alin = d.al; $$('[data-al]', p).forEach(x => x.classList.toggle('on', x === b)); pintar(); return; }
      if('quitar' in d){ cerrarPopMio(); if(alAcabar){ alAcabar(null); return; } el.remove(); this.cambio(); toast('🗑️ Título quitado'); return; }
      if('ok' in d){
        if(!t.texto.trim()){ toast('Escribe el título'); txt.focus(); return; }
        cerrarPopMio();
        if(alAcabar){ alAcabar(t); return; }
        if(el){ el.outerHTML = this.titHtml(t); }
        else { this.restaurarCursor(); document.execCommand('insertHTML', false, this.titHtml(t) + '<div><br></div>'); }
        this.cambio(); toast('✨ Título ' + (el ? 'cambiado' : 'puesto') + '. Tócalo para cambiarlo', null, null, 2200);
      }
    };
    pintar(); if(!el) setTimeout(() => txt.focus(), 250);
  },

  /* ---------- Imprimir · PDF · .docx (botón «💾 Guardar ▾») ---------- */
  menuGuardar(){
    const p = popMio(`<h3 class="mp-h">📤 Exportar, importar o imprimir</h3>
      <button class="mp-op" data-g="importar"><span class="mp-ic">📥</span><span><b>Importar un documento</b><small>Word (.docx), Pages o PDF. Se abre con su formato para verlo y cambiarlo</small></span></button>
      <button class="mp-op" data-g="imp"><span class="mp-ic">🖨️</span><span><b>Imprimir</b><small>En hojas A4 de verdad, con letra de 12 (como Word), cabecera y pie</small></span></button>
      <button class="mp-op" data-g="pdf"><span class="mp-ic">📕</span><span><b>Guardar en PDF</b><small>Igual que al imprimir. Primero lo ves; después lo guardas o lo compartes</small></span></button>
      <button class="mp-op" data-g="docx"><span class="mp-ic">📄</span><span><b>Guardar en .docx</b><small>Para Word o Pages. El documento permanece abierto después de guardar</small></span></button>
      <div class="mp-fila"><button class="mp-b" data-x>Cancelar</button></div>`);
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; cerrarPopMio();
      if(b.dataset.g === 'importar') this.elegirArchivo(); else if(b.dataset.g === 'docx') this.docx(); else if(b.dataset.g === 'pdf') this.pdf(false); else if(b.dataset.g === 'imp') this.pdf(true); };
  },
  // cada hoja, como imagen y A TAMAÑO REAL (A4 con letra de 12, como en Word): en el móvil las hojas se ven con la letra
  // grande para poder escribir, así que al imprimir se vuelve a repartir el texto en hojas de verdad
  async hojasImagen(){
    if(!window.html2canvas) await cargarScript('html2canvas.min.js');
    this.guardarYa(); this.sel = null; this.pintarSel(); this.paginar();
    const T = $('#esTexto'), hz = this.horizontal(), A = hz ? 1123 : 794, HA = hz ? 794 : 1123, fz = 16 / 18, LAT = 94;
    const h = this.hf || {}, on = !!h.on, arr = on && (h.cab || /^arriba/.test(h.num || '')), abj = on && (h.pie || /^abajo/.test(h.num || ''));
    const M = arr ? 124 : 94, MB = abj ? 124 : 94;
    const marco = document.createElement('div'); marco.className = 'es-imprime';
    marco.style.cssText = `position:fixed;left:-${A + 6000}px;top:0;width:${A}px;height:${HA}px;overflow:hidden;background:#fff`;
    const papel = document.createElement('div'); papel.className = 'es-papel'; papel.style.cssText = `position:absolute;left:0;top:0;width:${A}px;margin:0;isolation:isolate`;
    const hs = document.createElement('div'); hs.className = 'es-hojas';
    const at = document.createElement('div'); at.className = 'es-capa es-atras';
    const de = document.createElement('div'); de.className = 'es-capa es-delante';
    const tx = T.cloneNode(true); tx.removeAttribute('id'); tx.removeAttribute('contenteditable');
    const PT = this.conPortada() ? HA : 0;   // V20.21: con portada, el texto empieza en la hoja 2
    tx.style.cssText = `padding:${M + PT}px ${LAT}px ${MB}px;font-size:16px`;
    tx.querySelectorAll('[style*="font-size"]').forEach(el => { const px = parseFloat(el.style.fontSize); if(px) el.style.fontSize = (px * fz).toFixed(1) + 'px'; });
    papel.append(hs, at, tx, de); marco.appendChild(papel); document.body.appendChild(marco);
    try{
      await Promise.all([...marco.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
      this.ajustarTabs(tx, A / this.anchoCm(), this.tabs);
      const n = this.saltos(tx, HA, HA, M, MB);
      // las figuras, junto al mismo párrafo que en la pantalla y a la misma escala que la letra
      const hijosT = [...T.children], hijosC = [...tx.children], padT = parseFloat(getComputedStyle(T).paddingLeft) || 18;
      for(const f of this.figs || []){
        let k = -1; hijosT.forEach((c, i) => { if(c.offsetTop <= f.y + 2) k = i; });
        const baseT = k >= 0 ? hijosT[k].offsetTop : (parseFloat(T.style.paddingTop) || 0), baseC = k >= 0 && hijosC[k] ? hijosC[k].offsetTop : M + PT;
        const g = { ...f, x:LAT + (f.x - padT) * fz, y:baseC + (f.y - baseT) * fz, w:f.w * fz, h:f.h * fz };
        const el = document.createElement('div'); el.className = 'es-fg'; this.estiloFig(el, g); (f.capa === 'detras' ? at : de).appendChild(el);
      }
      hs.innerHTML = Array.from({ length:n }, (_, i) => `<div class="es-pag" style="top:${i * HA}px;height:${HA}px">${this.hojaHF(i, A)}</div>`).join('');
      hs.querySelectorAll('.es-guia').forEach(x => x.remove());
      if(this.conPortada()) await this.portadaLista(hs);
      papel.style.minHeight = (n * HA) + 'px';
      const hojas = [];
      for(let i = 0; i < n; i++){
        papel.style.top = (-i * HA) + 'px';
        const cv = await html2canvas(marco, { scale:1.6, backgroundColor:'#ffffff', useCORS:true, logging:false, width:A, height:HA });
        hojas.push(cv.toDataURL('image/jpeg', 0.9));
      }
      return hojas;
    }finally{ marco.remove(); }
  },
  async pdf(imprimir){
    if(Voz.activo){ Voz.parar(); await new Promise(r => setTimeout(r, 400)); }
    this.guardarYa();   // V20.20: lo último que has escrito también cuenta (antes, si imprimías enseguida, decía «vacía»)
    const d = this.actual(); if(!d || this.vacio(d)){ toast('La hoja está vacía: no hay nada que ' + (imprimir ? 'imprimir' : 'guardar')); return; }
    const nom = (this.tituloDe(d) || 'Escrito').replace(/[\\/:*?"<>|…]/g, '').trim().slice(0, 60) || 'Escrito';
    toast(imprimir ? '🖨️ Preparando las hojas…' : '📕 Preparando el PDF…', null, null, 30000);
    try{
      const hojas = await this.hojasImagen();
      if(!window.jspdf) await cargarScript('jspdf.min.js');
      const hz = this.horizontal(), { jsPDF } = window.jspdf, doc = new jsPDF({ unit:'mm', format:'a4', orientation:hz ? 'landscape' : 'portrait', compress:true });
      hojas.forEach((h, i) => { if(i) doc.addPage('a4', hz ? 'landscape' : 'portrait'); doc.addImage(h, 'JPEG', 0, 0, hz ? 297 : 210, hz ? 210 : 297); });
      $('#toast').classList.remove('ver');
      // V20.20: al imprimir, primero la vista previa en A4; desde ahí «🖨 Imprimir» abre la ventana de imprimir
      // (donde se elige la impresora) o «✕ Cancelar» si no te gusta lo que ves
      verPdf(hojas, doc.output('blob'), nom + '.pdf', imprimir ? { imprimir:true, horizontal:hz } : null);
    }catch(e){ console.warn(e); toast('⚠️ No se ha podido preparar (¿sin internet la primera vez?)'); }
  },
  paginaActual(){
    const P = $('#esPapel'); if(!P) return 1; const { H, G } = this.medidas(), pr = P.getBoundingClientRect();
    let y = null; const s = getSelection();
    if(s.rangeCount && $('#esTexto').contains(s.anchorNode)){ const r = s.getRangeAt(0).getClientRects()[0] || (s.anchorNode.nodeType === 1 ? s.anchorNode.getBoundingClientRect() : s.anchorNode.parentElement.getBoundingClientRect()); if(r) y = r.top - pr.top; }
    if(y == null){ const h = $('#esHoja').getBoundingClientRect(); y = h.top + h.height / 2 - pr.top; }
    y = y / this.escalaDe(P);
    return Math.min(this._paginas || 1, Math.max(1, Math.floor(y / (H + G)) + 1));
  },
  pintarPagina(){ const c = $('#esCuenta'); if(!c) return; c.textContent = (this._palabras || '') + ' · Pág. ' + this.paginaActual() + ' de ' + (this._paginas || 1); },
  /* ---------- Reglas en centímetros (arriba y al lado), se ponen y se quitan con «📏 Regla» ---------- */
  reglaH(){ return lsGet('ph3-es-regla-h') === '1'; },
  reglaV(){ return lsGet('ph3-es-regla-v') === '1'; },
  reglas(W, H, n){
    const rh = $('#esReglaH'), rv = $('#esReglaV'), AC = this.anchoCm(), AL = this.horizontal() ? 21 : 29.7, cm = W / AC, mI = this.LAT / cm;   // margen del texto (2,5 cm)
    rh.hidden = !this.reglaH(); rv.hidden = !this.reglaV(); $('#esHoja').classList.toggle('con-regla-v', this.reglaV());
    if(this.reglaH()){
      let t = ''; const nT = Math.floor(AC * 2); for(let i = 0; i <= nT; i++){ const x = (i / 2) * cm, may = i % 2 === 0; t += `<line x1="${x.toFixed(1)}" y1="${may ? 9 : 14}" x2="${x.toFixed(1)}" y2="22"/>` + (may && i > 0 && i < nT ? `<text x="${x.toFixed(1)}" y="8">${i / 2}</text>` : ''); }
      const tabs = (this.tabs || []).map(c => { const x = this.LAT + c * cm; return `<path d="M${x.toFixed(1)} 22V12h6" class="rg-tab"/>`; }).join('');
      rh.innerHTML = `<svg width="${W}" height="22" viewBox="0 0 ${W} 22"><rect x="0" y="0" width="${(mI * cm).toFixed(1)}" height="22" class="rg-mar"/><rect x="${(W - mI * cm).toFixed(1)}" y="0" width="${(mI * cm).toFixed(1)}" height="22" class="rg-mar"/>${t}${tabs}</svg><span class="rg-palo" title="Arrastra para poner un tabulador">⌐</span>`;
      rh.style.width = W + 'px';
    }
    if(this.reglaV()){
      const paso = H + this.PAG_G, cmV = H / AL; let t = '';
      for(let p = 0; p < n; p++){ const y0 = p * paso;
        t += `<rect x="0" y="${y0}" width="20" height="${H}" class="rg-fondo"/><rect x="0" y="${y0}" width="20" height="${this.margenes().M}" class="rg-mar"/><rect x="0" y="${y0 + H - this.margenes().MB}" width="20" height="${this.margenes().MB}" class="rg-mar"/>`;
        const nV = Math.floor(AL * 2); for(let i = 0; i <= nV; i++){ const y = y0 + (i / 2) * cmV, may = i % 2 === 0; t += `<line x1="${may ? 9 : 14}" y1="${y.toFixed(1)}" x2="20" y2="${y.toFixed(1)}"/>` + (may && i > 0 && i < nV - 1 ? `<text x="7" y="${(y + 3).toFixed(1)}">${i / 2}</text>` : ''); } }
      const tot = n * paso - this.PAG_G;
      rv.innerHTML = `<svg width="20" height="${tot}" viewBox="0 0 20 ${tot}">${t}</svg>`; rv.style.height = tot + 'px';
    }
  },
  menuRegla(){
    const p = popMio(`<h3 class="mp-h">📏 Reglas</h3>
      <label class="check"><input type="checkbox" id="rgH" ${this.reglaH() ? 'checked' : ''}><span class="caja"></span><span>Regla de arriba<small>En centímetros, como en Word</small></span></label>
      <label class="check"><input type="checkbox" id="rgV" ${this.reglaV() ? 'checked' : ''}><span class="caja"></span><span>Regla al lado de la hoja<small>Vuelve a empezar en cada página</small></span></label>
      <div class="mp-fila"><button class="mp-b mp-pri" data-x>Listo</button></div>`);
    const ok = () => { lsSet('ph3-es-regla-h', $('#rgH', p).checked ? '1' : null); lsSet('ph3-es-regla-v', $('#rgV', p).checked ? '1' : null); $('#esRegla').classList.toggle('on', this.reglaH() || this.reglaV()); this.paginar(); };
    $('#rgH', p).onchange = ok; $('#rgV', p).onchange = ok;
    p.querySelector('[data-x]').onclick = () => cerrarPopMio();
  },
  tituloDe(d){ if(d.titulo) return d.titulo; const b = new DOMParser().parseFromString(d.html || '', 'text/html').body, pri = [...b.childNodes].find(n => (n.textContent || '').replace(/\u200b/g, '').trim()); const t = ((pri && pri.textContent) || '').replace(/\u200b/g, '').trim(); return t ? t.slice(0, 40) + (t.length > 40 ? '…' : '') : 'Sin título'; },

  /* ---------- Formato: cada botón se enciende (verde) y se apaga ---------- */
  MARCA: '#fff3a3',
  esMarca(c){ return /255,\s*243,\s*163/.test(c || '') || /#fff3a3/i.test(c || ''); },
  // sube desde el cursor buscando un estilo (marcador o tamaño)
  subir(prueba){
    const s = getSelection(), e = $('#esTexto'); if(!s.rangeCount) return null;
    const r = s.getRangeAt(0); let n = r.startContainer; if(!e.contains(n)) return null;
    if(n.nodeType === 1 && n.childNodes[r.startOffset]){ let k = n.childNodes[r.startOffset]; while(k.firstChild) k = k.firstChild; n = k; }   // con el párrafo entero seleccionado, mira lo de dentro
    for(; n && n !== e; n = n.parentNode) if(n.nodeType === 1 && prueba(n)) return n;
    return null;
  },
  marcaAqui(){ return this.subir(n => this.esMarca(n.style && n.style.backgroundColor)); },
  tamAqui(){ const n = this.subir(n => n.style && n.style.fontSize); if(!n) return 'normal'; const px = n.style.fontSize; return Object.keys(this.TAM).find(k => this.TAM[k] === px) || ('pt:' + Math.round(parseFloat(px) / 1.5)); },
  // con el cursor quieto (nada seleccionado), lo que escribas a partir de aquí lleva el estilo
  estiloAqui(estilo){
    const s = getSelection(), r = s.getRangeAt(0);
    const sp = document.createElement('span'); Object.assign(sp.style, estilo);
    const t = document.createTextNode('​'); sp.appendChild(t); r.insertNode(sp);
    const rr = document.createRange(); rr.setStart(t, 1); rr.collapse(true); s.removeAllRanges(); s.addRange(rr);
  },
  // …y para dejar de usarlo: se sale del trozo con ese estilo
  salirDe(nodo){
    const s = getSelection(), r = s.getRangeAt(0), resto = document.createRange();
    resto.setStart(r.startContainer, r.startOffset); resto.setEndAfter(nodo.lastChild || nodo);
    const frag = resto.extractContents(), t = document.createTextNode('​');
    nodo.after(t);
    if((frag.textContent || '').replace(/​/g, '')){ const cl = nodo.cloneNode(false); cl.appendChild(frag); t.after(cl); }
    if(!(nodo.textContent || '').replace(/​/g, '')) nodo.remove();
    const rr = document.createRange(); rr.setStart(t, 1); rr.collapse(true); s.removeAllRanges(); s.addRange(rr);
  },
  cmd(c, v){
    if(c==='undo' || c==='redo'){ Documentos.atras(this,c==='redo'); return; }
    if(c === 'sangria' || c === 'sinSangria'){ $('#esTexto').focus(); this.sangria(c === 'sangria' ? 1 : -1); this.pintarBarra(); return; }
    const e = $('#esTexto'); e.focus();
    const s = getSelection(); if(!s.rangeCount || !e.contains(s.getRangeAt(0).startContainer)){ const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
    const quieto = s.isCollapsed;
    if(c === 'tam'){
      const px = this.TAM[v] || (String(v).startsWith('pt:') ? (+String(v).slice(3) * 1.5) + 'px' : '18px');
      if(quieto) this.estiloAqui(v === 'titulo' ? { fontSize:px, fontWeight:'900' } : { fontSize:px });
      else {
        document.execCommand('styleWithCSS', false, false);
        document.execCommand('fontSize', false, '7');                      // marca lo seleccionado…
        $$('font[size="7"]', e).forEach(f => { const sp = document.createElement('span'); sp.style.fontSize = px; if(v === 'titulo') sp.style.fontWeight = '900'; while(f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp); });   // …y le pone el tamaño
      }
    } else if(c === 'marcar'){
      const ya = this.marcaAqui();
      if(quieto){ if(ya) this.salirDe(ya); else this.estiloAqui({ backgroundColor:this.MARCA }); }
      else {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('hiliteColor', false, ya ? 'transparent' : this.MARCA);
        document.execCommand('styleWithCSS', false, false);
        if(ya) $$('span', e).forEach(x => { if(/transparent|rgba\(0, 0, 0, 0\)/.test(x.style.backgroundColor)){ x.style.backgroundColor = ''; if(!x.getAttribute('style')){ x.replaceWith(...x.childNodes); } } });
      }
    } else if(c === 'letra' || c === 'color'){
      const est = c === 'letra' ? { fontFamily:v } : { color:v };
      if(quieto) this.estiloAqui(est);
      else { document.execCommand('styleWithCSS', false, true); document.execCommand(c === 'letra' ? 'fontName' : 'foreColor', false, v); document.execCommand('styleWithCSS', false, false); }
    } else if(c === 'limpiar'){
      if(quieto){ try{ s.modify('move', 'backward', 'paragraphboundary'); s.modify('extend', 'forward', 'paragraphboundary'); }catch(err){} }
      document.execCommand('removeFormat');
      const r = s.rangeCount ? s.getRangeAt(0) : null;
      if(r) $$('span[style], font', e).forEach(x => { if(r.intersectsNode(x)) x.replaceWith(...x.childNodes); });
      if(s.rangeCount) s.collapseToEnd();
      const fuera = this.subir(n => n.style && (n.style.fontSize || n.style.backgroundColor)); if(fuera) this.salirDe(fuera);
      $$('b,strong,i,em,u', e).forEach(x => { if(!(x.textContent || '').replace(/​/g, '')) x.remove(); });
      toast('🧹 Formato quitado' + (quieto ? ' de este párrafo' : ''), null, null, 1500);
    } else document.execCommand(c, false, v || null);
    this.pintarBarra(); this.cambio();
  },
  /* ---------- V20.2 · Más como Word: sangría, interlineado, tablas, buscar y reemplazar, salto de página ---------- */
  // los párrafos (bloques) que toca lo seleccionado; si hay texto suelto, se mete en su párrafo
  bloquesSel(){
    const e = $('#esTexto'), s = getSelection(); if(!s.rangeCount) return [];
    const r = s.getRangeAt(0); if(!e.contains(r.startContainer)) return [];
    const BLQ = /^(DIV|P|H[1-6]|UL|OL|TABLE|BLOCKQUOTE|PRE)$/;
    const envolver = n => {   // texto suelto en la hoja → su propio <div>
      let a = n, b = n; while(a.previousSibling && !(a.previousSibling.nodeType === 1 && BLQ.test(a.previousSibling.tagName))) a = a.previousSibling;
      while(b.nextSibling && !(b.nextSibling.nodeType === 1 && BLQ.test(b.nextSibling.tagName))) b = b.nextSibling;
      const d = document.createElement('div'); a.before(d); let x = a; while(x){ const sig = x === b ? null : x.nextSibling; d.appendChild(x); x = sig; } return d; };
    const deNodo = n => { let x = n; while(x && x.parentNode !== e){ if(x.nodeType === 1 && (x.tagName === 'LI' || x.tagName === 'TD')) return x.tagName === 'TD' ? (x.querySelector('div,p') || x) : x; x = x.parentNode; }
      if(!x) return null; if(x.nodeType === 3 || !BLQ.test(x.tagName)) return envolver(x); return x; };
    const ini = deNodo(r.startContainer), fin = deNodo(r.endContainer); if(!ini) return [];
    if(ini === fin) return [ini];
    const out = []; let hay = false;
    for(const c of e.querySelectorAll('div,p,h1,h2,h3,li,table,blockquote')){ if(c === ini) hay = true; if(hay && (c.parentNode === e || c.tagName === 'LI')) out.push(c); if(c === fin) break; }
    return out.length ? out : [ini];
  },
  sangria(d){
    const bs = this.bloquesSel(); if(!bs.length){ toast('Pon el cursor en el párrafo', null, null, 1200); return; }
    if(bs.some(b => b.tagName === 'LI')){ document.execCommand(d > 0 ? 'indent' : 'outdent'); }
    bs.filter(b => b.tagName !== 'LI').forEach(b => { const v = Math.max(0, (parseFloat(b.style.marginLeft) || 0) + d * 36); b.style.marginLeft = v ? v + 'px' : ''; if(!b.getAttribute('style')) b.removeAttribute('style'); });
    this.paginar(); this.cambio();
  },
  menuInter(){
    this.guardarCursor();
    const bs = this.bloquesSel(), act = bs[0] ? (bs[0].style.lineHeight || '') : '';
    const ops = [['1', 'Sencillo (1)'], ['1.15', '1,15'], ['1.5', '1,5'], ['2', 'Doble (2)'], ['', 'Normal de la app']];
    const p = popMio(`<h3 class="mp-h">↕ Interlineado</h3><p class="mp-p">El espacio entre las líneas del párrafo (o de lo que tengas seleccionado), como en Word.</p>
      ${ops.map(([v, t]) => `<button class="mp-op ${act === v ? 'on' : ''}" data-lh="${v}"><span class="mp-ic">↕</span><span><b>${t}</b></span></button>`).join('')}
      <div class="mp-fila"><button class="mp-b" data-x>Cerrar</button></div>`);
    p.onclick = e => { const b = e.target.closest('[data-lh],[data-x]'); if(!b) return; cerrarPopMio(); if(!('lh' in b.dataset)) return;
      this.restaurarCursor(); const v = b.dataset.lh;
      this.bloquesSel().forEach(x => { x.style.lineHeight = v; if(!x.getAttribute('style')) x.removeAttribute('style'); });
      this.paginar(); this.cambio(); toast('↕ Interlineado ' + (v ? v.replace('.', ',') : 'normal'), null, null, 1100); };
  },
  // ▦ Tabla: poner una nueva o, con el cursor dentro de una, añadir o quitar filas y columnas
  celdaAqui(){ const s = getSelection(); if(!s.rangeCount) return null; let n = s.getRangeAt(0).startContainer; while(n && n.id !== 'esTexto'){ if(n.tagName === 'TD' || n.tagName === 'TH') return n; n = n.parentNode; } return null; },
  ESTILO_TD: 'border:1px solid #8a8a8a;padding:3px 6px;vertical-align:top',
  menuTabla(){
    this.guardarCursor();
    const td = this.celdaAqui();
    let F = 3, C = 3;
    const pinta = () => {
      const p = popMio(`<h3 class="mp-h">▦ Tabla</h3>
        ${td ? `<p class="mp-p">Estás dentro de una tabla:</p>
          <div class="es-tbops">
            <button data-t="fArr">⬆ Fila arriba</button><button data-t="fAba">⬇ Fila debajo</button>
            <button data-t="cIzq">⬅ Columna a la izq.</button><button data-t="cDer">➡ Columna a la der.</button>
            <button data-t="fBor" class="peligro">✕ Quitar fila</button><button data-t="cBor" class="peligro">✕ Quitar columna</button>
            <button data-t="fondo">🎨 Color de la celda</button><button data-t="tBor" class="peligro">🗑 Quitar la tabla</button>
          </div><p class="mp-p" style="margin-top:12px">O pon otra tabla nueva:</p>` : '<p class="mp-p">¿Cuántas filas y columnas?</p>'}
        <div class="es-tbn"><span>Filas</span><button data-n="F-">−</button><b>${F}</b><button data-n="F+">＋</button></div>
        <div class="es-tbn"><span>Columnas</span><button data-n="C-">−</button><b>${C}</b><button data-n="C+">＋</button></div>
        <div class="mp-fila"><button class="mp-b" data-x>Cerrar</button><button class="mp-b mp-pri" data-t="nueva">▦ Poner tabla</button></div>`);
      p.onclick = ev => { const b = ev.target.closest('button'); if(!b) return;
        if(b.dataset.n){ const [k, s2] = [b.dataset.n[0], b.dataset.n[1]]; if(k === 'F') F = Math.max(1, Math.min(40, F + (s2 === '+' ? 1 : -1))); else C = Math.max(1, Math.min(10, C + (s2 === '+' ? 1 : -1))); pinta(); return; }
        if('x' in b.dataset){ cerrarPopMio(); return; }
        const t = b.dataset.t; if(!t) return; cerrarPopMio(); this.restaurarCursor();
        if(t === 'nueva') this.ponerTabla(F, C); else if(t === 'fondo') this.fondoCelda(td); else this.cambiarTabla(td, t); };
    };
    pinta();
  },
  ponerTabla(F, C){
    const e = $('#esTexto'), bs = this.bloquesSel(), td = `<td style="${this.ESTILO_TD}"><br></td>`;
    const html = `<table style="border-collapse:collapse;width:100%;table-layout:fixed">${Array.from({ length:F }, () => '<tr>' + td.repeat(C) + '</tr>').join('')}</table>`;
    const tmp = document.createElement('div'); tmp.innerHTML = html + '<div><br></div>';
    const tabla = tmp.firstChild, despues = tmp.lastChild;
    let ref = bs.length ? bs[bs.length - 1] : null; while(ref && ref.parentNode !== e) ref = ref.parentNode;
    if(ref){ const vacio = ref.tagName === 'DIV' && !ref.textContent.replace(/​/g, '').trim() && !ref.querySelector('img'); if(vacio){ ref.replaceWith(tabla); } else ref.after(tabla); }
    else e.appendChild(tabla);
    if(!tabla.nextSibling || tabla.nextSibling.tagName === 'TABLE') tabla.after(despues);
    const r = document.createRange(), s = getSelection(); r.setStart(tabla.rows[0].cells[0], 0); r.collapse(true); s.removeAllRanges(); s.addRange(r);
    this.paginar(); this.cambio(); toast('▦ Tabla de ' + F + ' × ' + C + ' puesta. Toca ▦ Tabla con el cursor dentro para cambiarla', null, null, 3000);
  },
  cambiarTabla(td, t){
    if(!td || !td.isConnected) return; const tr = td.parentNode, tabla = td.closest('table'), ci = td.cellIndex;
    const nuevaCelda = ref => { const c = document.createElement('td'); c.setAttribute('style', (ref && ref.getAttribute('style')) || this.ESTILO_TD); c.style.backgroundColor = ''; c.innerHTML = '<br>'; return c; };
    if(t === 'fArr' || t === 'fAba'){ const n = document.createElement('tr'); [...tr.cells].forEach(c => { const x = nuevaCelda(c); if(c.colSpan > 1) x.colSpan = c.colSpan; n.appendChild(x); }); t === 'fArr' ? tr.before(n) : tr.after(n); }
    else if(t === 'cIzq' || t === 'cDer'){ [...tabla.rows].forEach(r => { const c = r.cells[Math.min(ci, r.cells.length - 1)]; if(!c) return; const x = nuevaCelda(c); t === 'cIzq' ? c.before(x) : c.after(x); }); }
    else if(t === 'fBor'){ if(tabla.rows.length <= 1) return this.cambiarTabla(td, 'tBor'); tr.remove(); }
    else if(t === 'cBor'){ if(Math.max(...[...tabla.rows].map(r => r.cells.length)) <= 1) return this.cambiarTabla(td, 'tBor'); [...tabla.rows].forEach(r => { const c = r.cells[Math.min(ci, r.cells.length - 1)]; if(c && r.cells.length > 1) c.remove(); }); }
    else if(t === 'tBor'){ const html = tabla.outerHTML, sig = tabla.nextSibling; tabla.remove();
      toast('🗑 Tabla quitada', 'Deshacer', () => { const tmp = document.createElement('div'); tmp.innerHTML = html; const x = tmp.firstChild; if(sig && sig.isConnected) sig.before(x); else $('#esTexto').appendChild(x); this.paginar(); this.cambio(); }, 6000); }
    this.paginar(); this.cambio();
  },
  fondoCelda(td){
    if(!td) return; const cols = ['', '#fde2e2', '#fce4d6', '#fff2cc', '#e2f0d9', '#ddebf7', '#e4dfec', '#ededed', '#c9c9c9'];
    const p = popMio(`<h3 class="mp-h">🎨 Color de la celda</h3><div class="es-tbcols">${cols.map(c => `<button data-col="${c}" style="background:${c || '#fff'}">${c ? '' : '✕'}</button>`).join('')}</div><div class="mp-fila"><button class="mp-b" data-x>Cerrar</button></div>`);
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; cerrarPopMio(); if(b.dataset.col == null) return; td.style.backgroundColor = b.dataset.col; this.cambio(); };
  },
  // ⤓ Salto de página: lo de después empieza en una hoja nueva (también al imprimir, en el PDF y en el .docx)
  saltoPagina(){
    const e = $('#esTexto'), bs = this.bloquesSel(); let ref = bs.length ? bs[bs.length - 1] : null; while(ref && ref.parentNode !== e) ref = ref.parentNode;
    const d = document.createElement('div'); d.setAttribute('data-saltopag', ''); d.innerHTML = '<br>';
    if(ref) ref.after(d); else e.appendChild(d);
    const r = document.createRange(), s = getSelection(); r.setStart(d, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r);
    this.paginar(); this.cambio(); toast('⤓ Salto de página puesto', null, null, 1400);
  },
  // 🔍 Buscar y reemplazar (una barra encima de la hoja; no tapa el texto)
  buscar(){
    let b = $('#esBusca'); if(b){ b.remove(); this.marcarBusca([]); return; }
    b = document.createElement('div'); b.id = 'esBusca'; b.className = 'es-busca';
    b.innerHTML = `<div class="es-bf"><input id="esBQ" type="search" placeholder="Buscar…" autocomplete="off" enterkeyhint="search"><span id="esBN"></span><button data-b="ant" aria-label="Anterior">‹</button><button data-b="sig" aria-label="Siguiente">›</button><button data-b="x" aria-label="Cerrar">✕</button></div>
      <div class="es-bf"><input id="esBR" placeholder="Cambiar por…" autocomplete="off" enterkeyhint="done"><button data-b="uno">Cambiar</button><button data-b="todo">Todos</button></div>`;
    $('#esHoja').before(b);
    const q = $('#esBQ'), rp = $('#esBR'); this._bi = 0;
    q.oninput = () => { this._bi = 0; this.hallar(true); };
    q.onkeydown = ev => { if(ev.key === 'Enter'){ ev.preventDefault(); this.irHallado(1); } if(ev.key === 'Escape') this.buscar(); };
    rp.onkeydown = ev => { if(ev.key === 'Escape') this.buscar(); };
    b.addEventListener('mousedown', ev => { if(ev.target.closest('button')) ev.preventDefault(); });
    b.onclick = ev => { const k = ev.target.closest('[data-b]'); if(!k) return; const a = k.dataset.b;
      if(a === 'x') this.buscar(); else if(a === 'sig') this.irHallado(1); else if(a === 'ant') this.irHallado(-1);
      else if(a === 'uno') this.reemplazar(false); else if(a === 'todo') this.reemplazar(true); };
    setTimeout(() => q.focus(), 60);
  },
  hallar(ir){
    const q = ($('#esBQ') || {}).value || '', e = $('#esTexto'), out = [];
    if(q){ const nq = q.toLocaleLowerCase('es'), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for(let n = w.nextNode(); n; n = w.nextNode()){ const t = n.nodeValue.toLocaleLowerCase('es'); let i = t.indexOf(nq); while(i >= 0){ out.push({ n, i, l:q.length }); i = t.indexOf(nq, i + Math.max(1, nq.length)); } } }
    this._bres = out; if(this._bi >= out.length) this._bi = 0;
    $('#esBN').textContent = q ? (out.length ? (this._bi + 1) + ' de ' + out.length : 'No está') : '';
    this.marcarBusca(out); if(ir && out.length) this.verHallado();
    return out;
  },
  rangoDe(m){ const r = document.createRange(); r.setStart(m.n, m.i); r.setEnd(m.n, m.i + m.l); return r; },
  marcarBusca(ls){
    try{ if(window.CSS && CSS.highlights && window.Highlight){ CSS.highlights.delete('es-busca'); CSS.highlights.delete('es-busca-act');
      if(ls.length){ CSS.highlights.set('es-busca', new Highlight(...ls.map(m => this.rangoDe(m)))); if(ls[this._bi]) CSS.highlights.set('es-busca-act', new Highlight(this.rangoDe(ls[this._bi]))); } } }catch(e){}
  },
  verHallado(){
    const m = (this._bres || [])[this._bi]; if(!m) return;
    const r = this.rangoDe(m), h = $('#esHoja'), rc = r.getBoundingClientRect(), hc = h.getBoundingClientRect();
    if(rc.top < hc.top + 40 || rc.bottom > hc.bottom - 40) h.scrollTop += rc.top - hc.top - hc.height / 3;
    if(!(window.CSS && CSS.highlights)){ const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    this.marcarBusca(this._bres);
    $('#esBN').textContent = (this._bi + 1) + ' de ' + this._bres.length;
  },
  irHallado(d){ const ls = this.hallar(false); if(!ls.length) return; this._bi = (this._bi + d + ls.length) % ls.length; this.verHallado(); },
  reemplazar(todos){
    const ls = this.hallar(false), por = ($('#esBR') || {}).value || ''; if(!ls.length){ toast('No hay nada que cambiar', null, null, 1200); return; }
    const cambia = m => { m.n.nodeValue = m.n.nodeValue.slice(0, m.i) + por + m.n.nodeValue.slice(m.i + m.l); };
    if(todos){ [...ls].reverse().forEach(cambia); toast('✓ ' + ls.length + (ls.length === 1 ? ' cambio' : ' cambios'), null, null, 1500); this._bi = 0; }
    else { cambia(ls[this._bi]); }
    this.cambio(); this.paginar(); this.hallar(true);
  },
  pintarBarra(){
    const e = $('#esTexto'), s = getSelection(), dentro = s.rangeCount && e.contains(s.getRangeAt(0).startContainer);
    $$('#esBarra [data-c]').forEach(b => { const c = b.dataset.c; let on = false;
      if(dentro){ if(c === 'marcar') on = !!this.marcaAqui();
        else if(['bold','italic','underline','strikeThrough','superscript','subscript','insertUnorderedList','insertOrderedList','justifyCenter','justifyRight','justifyFull'].includes(c)){ try{ on = document.queryCommandState(c); }catch(err){} }
        else if(c === 'justifyLeft'){ try{ on = !document.queryCommandState('justifyCenter') && !document.queryCommandState('justifyRight') && !document.queryCommandState('justifyFull'); }catch(err){} } }
      b.classList.toggle('on', on); });
    const t = dentro ? this.tamAqui() : 'normal', sel = $('#esTam');
    sel.textContent = t === 'normal' ? 'Aa 12 pt ▾' : 'Aa ' + (t.startsWith('pt:') ? t.slice(3) + ' pt' : { peq:'Pequeña', grande:'Grande', titulo:'Título' }[t]) + ' ▾';
    sel.classList.toggle('on', t !== 'normal');
  },

  /* ---------- Fotos (pegar, arrastrar o con el botón 📷) ---------- */
  async ponerFotos(fs){
    const e = $('#esTexto'); e.focus();
    toast('📷 Poniendo la foto…', null, null, 3000);
    for(const f of fs){
      try{ const src = await aligerarImg(f, 1100, .72);
        document.execCommand('insertHTML', false, `<img src="${src}" data-w="100" alt="">&#8203;`); }
      catch(err){ toast('⚠️ No se ha podido poner esta imagen'); }
    }
    this.cambio();
  },
  async fotoBoton(){ const fs = await elegirFotos(false, true); if(fs.length){ this.restaurarCursor(); this.ponerFotos(fs); } },
  guardarCursor(){ const s = getSelection(); if(s.rangeCount && $('#esTexto').contains(s.getRangeAt(0).startContainer)) this._rango = s.getRangeAt(0).cloneRange(); },
  restaurarCursor(){ const e = $('#esTexto'); e.focus(); if(this._rango){ const s = getSelection(); s.removeAllRanges(); s.addRange(this._rango); } },
  menuFoto(im){
    if(im.dataset.forma) return;     // las figuras ya no van dentro del texto
    const hj = hojaMio('📷 Foto', `
      <div class="es-tams">${[['30','Pequeña'],['50','Mediana'],['100','Grande']].map(([w, t]) => `<button class="sh-op ${im.dataset.w === w ? 'on' : ''}" data-w="${w}">${t}</button>`).join('')}</div>
      <button class="sh-op peligro" data-a="quitar">🗑️ Quitar la foto</button>
      <button class="sh-btn" data-a="x">Cerrar</button>`);
    hj.onclick = ev => { const b = ev.target.closest('[data-w],[data-a]'); if(!b) return;
      if(b.dataset.w){ im.dataset.w = b.dataset.w; this.cambio(); }
      else if(b.dataset.a === 'quitar'){ im.remove(); this.cambio(); }
      cerrarHojaMio(); };
  },

  /* ---------- Iconos para poner en la hoja ---------- */
  ICONOS: '✅ 🎀 ❗️ ❓ ❌ 🧡 💛 💚 🩵 🩷 ❤️ 🟡 🟠 🟢 🔴 🔵 💡 🎁 🎈 ☕️ 🧶 🧵 🪡 🎄 🌿 ☘️ 🪴 🌟 ⭐️ ✨ 🔥 🍻 🥂 🎤 🎼 🚗 🛵 📷 🎞️ 📞 📀 📺 ⌛️ 🕰️ 💶 🪎 🛠️ ⚙️ 📧 ✉️ 🗑️ 📒 📙 📗 📘 📚 📖 📋 📎 ✏️'.split(' '),
  iconos(){
    this.guardarCursor();
    const hj = hojaMio('✅ Poner un icono', `<div class="es-iconos">${this.ICONOS.map(i => `<button data-i="${i}">${i}</button>`).join('')}</div>
      <button class="sh-btn" data-a="x">Cerrar</button>`, 'es-ico');
    hj.onclick = ev => { const b = ev.target.closest('[data-i],[data-a]'); if(!b) return;
      if(b.dataset.i){ this.restaurarCursor(); document.execCommand('insertText', false, b.dataset.i); this.guardarCursor(); this.cambio(); toast(b.dataset.i + ' puesto', null, null, 1200); }
      else cerrarHojaMio(); };
  },

  /* ---------- Figuras: van encima (o detrás) del texto, se mueven arrastrándolas
     y se hacen más grandes o más pequeñas tirando de las esquinas ---------- */
  COLORES: ['transparente','#e5201c','#f08a1a','#f2c418','#3fae5a','#2f80ed','#8b5adf','#e84898','#8a5a3c','#3a3a3c','#9aa0a6','#ffffff','#ffd6d4','#ffe8c7','#fff6bf','#d6f2dc','#d4e6fb','#e6dcfb','#fbd6e8','#efe3d6'],
  FORMAS: { cuadrado:'Cuadrado', redondeado:'Redondeado', ovalo:'Óvalo', redonda:'Redonda', linea:'Línea', flecha:'Flecha fina', flecha2:'Flecha llena', doble:'Doble flecha' },
  esLinea(t){ return t === 'linea' || t === 'flecha' || t === 'flecha2' || t === 'doble'; },
  // las líneas y flechas: una raya de lado a lado (se giran con «Girar»); la punta, abierta (como una V) o llena
  geoLinea(f, w, h, g){
    const y = h / 2, Lv = Math.max(9, g * 4.2), Ll = Math.max(10, g * 3.6), cab = [];
    let x1 = g / 2, x2 = w - g / 2;
    const v = (x, d) => cab.push({ v:[[x - d * Lv * .87, y - Lv * .5], [x, y], [x - d * Lv * .87, y + Lv * .5]] });
    if(f.tipo === 'flecha' || f.tipo === 'doble'){ x2 = w - g; v(x2, 1); }
    if(f.tipo === 'doble'){ x1 = g; v(x1, -1); }
    if(f.tipo === 'flecha2'){ const t = w - 1; cab.push({ llena:[[t, y], [t - Ll, y - Ll * .5], [t - Ll, y + Ll * .5]] }); x2 = t - Ll + 1; }
    return { y, x1, x2, cab };
  },
  svgLinea(f, w, h, g){
    const G = this.geoLinea(f, w, h, g), c = f.ribete === 'transparente' ? '#3a3a3c' : f.ribete, P = ps => ps.map(q => q.map(n => +n.toFixed(1)).join(',')).join(' ');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${+w.toFixed(1)}" height="${+h.toFixed(1)}" viewBox="0 0 ${+w.toFixed(1)} ${+h.toFixed(1)}" style="display:block;overflow:visible"><g fill="none" stroke="${c}" stroke-width="${g}" stroke-linecap="round" stroke-linejoin="round">`
      + `<line x1="${+G.x1.toFixed(1)}" y1="${G.y}" x2="${+G.x2.toFixed(1)}" y2="${G.y}"/>` + G.cab.map(k => k.v ? `<polyline points="${P(k.v)}"/>` : `<polygon points="${P(k.llena)}" fill="${c}"/>`).join('') + '</g></svg>';
  },
  figs: [], sel: null,
  FIGID: { papel:'#esPapel', atras:'#esAtras', delante:'#esDelante', boton:'#esForma' },   // dónde están (la hoja de cálculo usa los suyos)
  figSel(){ return this.figs.find(f => f.id === this.sel) || null; },
  estiloFig(el, f){
    if(!el) return;
    if(f.tipo === 'img' || f.tipo === 'tit'){
      Object.assign(el.style, { left:f.x + 'px', top:f.y + 'px', width:f.w + 'px', height:f.h + 'px', transform:f.giro ? `rotate(${f.giro}deg)` : '', border:'0', background:'transparent', borderRadius:'0' });
      el.classList.remove('es-fl'); el.classList.toggle('es-fimg', f.tipo === 'img'); el.classList.toggle('es-ftit', f.tipo === 'tit');
      if(f.tipo === 'img'){ if(!el.firstChild || el.firstChild.tagName !== 'IMG' || el.firstChild.getAttribute('src') !== f.src) el.innerHTML = `<img src="${esc(f.src)}" alt="" draggable="false">`; }
      else { el.innerHTML = this.titHtml(f.t || {}); const d = el.firstChild; if(d){ d.style.fontSize = Math.max(8, f.h * .78) + 'px'; d.style.margin = '0'; d.style.lineHeight = f.h + 'px'; d.style.whiteSpace = 'nowrap'; d.removeAttribute('contenteditable'); } }
      return;
    }
    el.classList.remove('es-fimg', 'es-ftit');
    if(this.esLinea(f.tipo)){
      Object.assign(el.style, { left:f.x + 'px', top:f.y + 'px', width:f.w + 'px', height:f.h + 'px', transform:f.giro ? `rotate(${f.giro}deg)` : '', border:'0', background:'transparent', borderRadius:'0' });
      el.innerHTML = this.svgLinea(f, f.w, f.h, f.grosor); el.classList.add('es-fl'); return;
    }
    el.innerHTML = ''; el.classList.remove('es-fl');
    const sin = f.ribete === 'transparente', br = f.tipo === 'redonda' || f.tipo === 'ovalo' ? '50%' : f.tipo === 'redondeado' ? Math.round(Math.min(f.w, f.h) * .2) + 'px' : '0';
    Object.assign(el.style, { left:f.x + 'px', top:f.y + 'px', width:f.w + 'px', height:f.h + 'px', transform:f.giro ? `rotate(${f.giro}deg)` : '',
      border:sin ? '0' : `${f.grosor}px solid ${f.ribete}`, background:f.relleno === 'transparente' ? 'transparent' : f.relleno, borderRadius:br });
  },
  ponerCaja(el, f){ if(el) Object.assign(el.style, { left:f.x + 'px', top:f.y + 'px', width:f.w + 'px', height:f.h + 'px', transform:f.giro ? `rotate(${f.giro}deg)` : '' }); },
  caja(f){ const a = (f.giro || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), W = f.w * c + f.h * s, H = f.w * s + f.h * c; return { x:f.x + f.w / 2 - W / 2, y:f.y + f.h / 2 - H / 2, w:W, h:H }; },
  pintarFigs(){
    const at = $(this.FIGID.atras), de = $(this.FIGID.delante); if(!at) return;
    at.innerHTML = ''; de.innerHTML = '';
    for(const f of this.figs){ const el = document.createElement('div'); el.className = 'es-fg'; el.dataset.id = f.id; this.estiloFig(el, f); (f.capa === 'detras' ? at : de).appendChild(el); }
    this.pintarSel();
  },
  pintarSel(){
    // (además de las esquinas, la bolita de arriba con ↻ gira la figura con el dedo)
    $$(this.FIGID.delante + ' .es-sel, ' + this.FIGID.delante + ' .es-mbar').forEach(x => x.remove());
    const f = this.figSel(); $(this.FIGID.boton).classList.toggle('on', !!f);
    if(!f){ this.sel = null; return; }
    const s = document.createElement('div'); s.className = 'es-sel'; this.ponerCaja(s, f);
    s.innerHTML = ['nw', 'ne', 'sw', 'se'].map(k => `<i class="es-h es-h-${k}" data-h="${k}"></i>`).join('') + '<i class="es-rot" data-rot aria-label="Girar"><b>↻</b></i><span class="es-gv"></span>';
    const b = document.createElement('div'); b.className = 'es-mbar';
    b.innerHTML = `<button data-capa="delante" class="${f.capa !== 'detras' ? 'on' : ''}">⬆️ Delante</button><button data-capa="detras" class="${f.capa === 'detras' ? 'on' : ''}">⬇️ Detrás</button><button data-quitar aria-label="Quitar la figura">🗑️</button>`;
    if(this.caja(f).y < 50) s.classList.add('rot-abajo');      // arriba del todo: la bolita de girar va abajo
    $(this.FIGID.delante).append(s, b); this.ponerBarra(b, f);
  },
  ponerBarra(b, f){
    if(!b) return; const r = this.caja(f), W = $(this.FIGID.papel).clientWidth, bw = b.offsetWidth || 220;
    const H = $(this.FIGID.papel).clientHeight; let top = r.y + r.h + 14; if(top > H - 50 && r.y > 110) top = r.y - 100;
    b.style.left = Math.max(4, Math.min(W - bw - 4, r.x + r.w / 2 - bw / 2)) + 'px'; b.style.top = top + 'px';
  },
  seleccionar(id){
    this.sel = id; this.pintarSel();
    if(id){ const a = document.activeElement; if(a && a.id === 'esTexto') a.blur();
      const n = +(lsGet('ph3-es-pista2') || 0); if(n < 3){ try{ localStorage.setItem('ph3-es-pista2', n + 1); }catch(e){}
        toast('Arrástrala para moverla · esquinas: tamaño · ↻ azul: girarla · «◻︎ Figura»: colores', null, null, 4500); } }
  },
  punto(ev){ const P = $(this.FIGID.papel), r = P.getBoundingClientRect(), k = this.escalaDe(P); return { x:(ev.clientX - r.left) / k, y:(ev.clientY - r.top) / k }; },
  // las figuras de detrás quedan debajo del texto: se cogen tocando su borde
  figEnBorde(p){
    for(const f of [...this.figs].reverse()){
      if(f.capa !== 'detras') continue;
      const g = (f.giro || 0) * Math.PI / 180, dx = p.x - (f.x + f.w / 2), dy = p.y - (f.y + f.h / 2);
      const lx = dx * Math.cos(g) + dy * Math.sin(g), ly = -dx * Math.sin(g) + dy * Math.cos(g);
      const tol = Math.max(9, (f.ribete === 'transparente' ? 0 : f.grosor) / 2 + 7), hw = f.w / 2, hh = f.h / 2;
      if(Math.abs(lx) > hw + tol || Math.abs(ly) > hh + tol) continue;
      let d;
      if(f.tipo === 'redonda' || f.tipo === 'ovalo') d = Math.abs(Math.hypot(lx / hw, ly / hh) - 1) * Math.min(hw, hh);
      else d = (Math.abs(lx) <= hw && Math.abs(ly) <= hh) ? Math.min(hw - Math.abs(lx), hh - Math.abs(ly)) : Math.max(Math.abs(lx) - hw, Math.abs(ly) - hh);
      if(d <= tol) return f;
    }
    return null;
  },
  cursorEn(x, y){
    const P = $(this.FIGID.papel), e = $('#esTexto'); P.classList.add('es-sinp');
    let r = null; try{ r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null; if(!r && document.caretPositionFromPoint){ const c = document.caretPositionFromPoint(x, y); if(c){ r = document.createRange(); r.setStart(c.offsetNode, c.offset); } } }catch(err){}
    P.classList.remove('es-sinp');
    e.focus(); if(r && e.contains(r.startContainer)){ const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  },
  figDown(ev){
    if(ev.button > 0 || ev.isPrimary === false || this._pellizco) return;
    const t = ev.target, P = $(this.FIGID.papel);
    if(t.closest('.es-mbar')) return;
    const p0 = this.punto(ev), hh = t.closest('.es-h'), rot = t.closest('.es-rot');
    let f = null, modo = 'mover';
    if(rot){ f = this.figSel(); modo = 'girar'; }
    else if(hh){ f = this.figSel(); modo = 'tam'; }
    else if(t.closest('.es-fg')) f = this.figs.find(x => x.id === t.closest('.es-fg').dataset.id);
    else if(t.closest('.es-sel')) f = this.figSel();
    else f = this.figEnBorde(p0);
    if(!f){ if(this.sel) this.seleccionar(null); return; }
    ev.preventDefault(); ev.stopPropagation();
    const ya = this.sel === f.id, sobreSel = !!t.closest('.es-sel') && !hh && !rot;
    if(!ya) this.seleccionar(f.id);
    const ini = { ...f }, h = hh ? hh.dataset.h : ''; let movido = false;
    const el = () => $(`.es-fg[data-id="${f.id}"]`, P);
    const mover = e => {
      if(e.pointerId !== ev.pointerId || this._pellizco) return;
      const p = this.punto(e), dx = p.x - p0.x, dy = p.y - p0.y;
      if(!movido && Math.hypot(dx, dy) < 5) return;
      movido = true; if(e.cancelable) e.preventDefault();
      if(modo === 'girar'){
        // el ángulo entre el centro de la figura y el dedo; se «engancha» a 0°, 45°, 90°… si estás muy cerca
        const cx = ini.x + ini.w / 2, cy = ini.y + ini.h / 2, a0 = Math.atan2(p0.y - cy, p0.x - cx), a1 = Math.atan2(p.y - cy, p.x - cx);
        let g = ini.giro + (a1 - a0) * 180 / Math.PI; g = ((g + 180) % 360 + 360) % 360 - 180;
        const im = Math.round(g / 45) * 45; if(Math.abs(g - im) < 4) g = im;
        f.giro = Math.round(g); const gv = $('.es-gv', P); if(gv){ gv.textContent = f.giro + '°'; gv.style.opacity = 1; gv.style.transform = `translate(-50%,-50%) rotate(${-f.giro}deg)`; }
      }
      else if(modo === 'mover'){ f.x = Math.round(Math.max(-f.w / 2, Math.min($(this.FIGID.papel).clientWidth - f.w / 2, ini.x + dx))); f.y = Math.round(Math.max(0, ini.y + dy)); }
      else {
        const g = (f.giro || 0) * Math.PI / 180, cs = Math.cos(g), sn = Math.sin(g);
        const lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs, sx = h.includes('e') ? 1 : -1, sy = h.includes('s') ? 1 : -1;
        const w = Math.max(18, ini.w + sx * lx), hgt = Math.max(18, ini.h + sy * ly);
        const ox = sx * (w - ini.w) / 2, oy = sy * (hgt - ini.h) / 2;          // la esquina contraria se queda quieta
        const cx = ini.x + ini.w / 2 + ox * cs - oy * sn, cy = ini.y + ini.h / 2 + ox * sn + oy * cs;
        f.w = Math.round(w); f.h = Math.round(hgt); f.x = Math.round(cx - f.w / 2); f.y = Math.round(cy - f.h / 2);
      }
      this.estiloFig(el(), f); this.ponerCaja($('.es-sel', P), f); this.ponerBarra($('.es-mbar', P), f);
    };
    const noScroll = e => { if(e.cancelable) e.preventDefault(); };
    const fin = e => {
      if(e.pointerId != null && e.pointerId !== ev.pointerId) return;
      this._figFin=null;
      removeEventListener('pointermove', mover); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); document.removeEventListener('touchmove', noScroll);
      const gv = $('.es-gv', P); if(gv) gv.style.opacity = 0;
      if(movido) this.cambioFigs();
      else if(ya && sobreSel && f.tipo !== 'tit' && e.type === 'pointerup'){ this.seleccionar(null); this.cursorEn(e.clientX, e.clientY); }   // tocarla otra vez: el cursor va ahí
    };
    this._figFin=()=>fin({type:'pointercancel'});
    addEventListener('pointermove', mover, { passive:false }); addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
    document.addEventListener('touchmove', noScroll, { passive:false });
  },
  cambioFigs(){ this.cambio(); },
  quitarFig(f){
    const i = this.figs.indexOf(f); if(i < 0) return; const copia = { ...f };
    this.figs.splice(i, 1); this.sel = null; this.pintarFigs(); this.cambioFigs();
    toast('🗑️ Figura quitada', 'Deshacer', () => { this.figs.splice(i, 0, copia); this.pintarFigs(); this.cambioFigs(); }, 6000);
  },
  // las figuras de antes (dentro del texto) pasan a ser figuras que se mueven
  migrar(){
    const P = $('#esPapel'), imgs = $$('#esTexto img[data-forma]'); if(!imgs.length || !P.clientWidth) return;
    const pr = P.getBoundingClientRect(), kP = this.escalaDe(P);
    for(const im of imgs){
      let o = {}; try{ o = JSON.parse(im.dataset.forma); }catch(e){}
      const r0 = im.getBoundingClientRect(); if(!r0.width) continue;
      const r = { left:pr.left + (r0.left - pr.left) / kP, top:pr.top + (r0.top - pr.top) / kP, width:r0.width / kP, height:r0.height / kP };
      const a0 = o.tipo === 'ovalo' ? 600 : 400, b0 = o.tipo === 'ovalo' ? 380 : 400, g = (+o.giro || 0) * Math.PI / 180;
      const k = r.width / (a0 * Math.abs(Math.cos(g)) + b0 * Math.abs(Math.sin(g)));
      const w = Math.round(a0 * k), h = Math.round(b0 * k);
      this.figs.push({ id:nuevoId('fg'), tipo:o.tipo || 'redondeado', ribete:o.ribete || '#e5201c', grosor:Math.max(1, Math.round((+o.grosor || 4) * 2 * k)), relleno:o.relleno || 'transparente', giro:+o.giro || 0, capa:'delante',
        x:Math.round(r.left - pr.left + r.width / 2 - w / 2), y:Math.round(r.top - pr.top + r.height / 2 - h / 2), w, h });
      const sig = im.nextSibling; if(sig && sig.nodeType === 3 && sig.nodeValue === '​') sig.remove(); im.remove();
    }
    this.pintarFigs(); this.cambio();
  },
  // dibujo de la figura (para el .docx)
  dibujarForma(f, k){
    k = k || 2; const W = Math.max(2, Math.round(f.w * k)), H = Math.max(2, Math.round(f.h * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const g = f.ribete === 'transparente' ? 0 : f.grosor * k, m = g / 2;
    if(this.esLinea(f.tipo)){
      const G = this.geoLinea(f, W, H, Math.max(1, f.grosor * k)), col = f.ribete === 'transparente' ? '#3a3a3c' : f.ribete;
      x.strokeStyle = x.fillStyle = col; x.lineWidth = Math.max(1, f.grosor * k); x.lineCap = x.lineJoin = 'round';
      x.beginPath(); x.moveTo(G.x1, G.y); x.lineTo(G.x2, G.y); x.stroke();
      G.cab.forEach(c => { const ps = c.v || c.llena; x.beginPath(); x.moveTo(ps[0][0], ps[0][1]); ps.slice(1).forEach(q => x.lineTo(q[0], q[1])); if(c.llena){ x.closePath(); x.fill(); } x.stroke(); });
      return c.toDataURL('image/png');
    }
    x.beginPath();
    if(f.tipo === 'redonda' || f.tipo === 'ovalo') x.ellipse(W / 2, H / 2, Math.max(1, W / 2 - m), Math.max(1, H / 2 - m), 0, 0, Math.PI * 2);
    else if(f.tipo === 'redondeado'){ const rr = Math.max(0, Math.min(W, H) * .2 - m); if(x.roundRect) x.roundRect(m, m, W - 2 * m, H - 2 * m, rr); else x.rect(m, m, W - 2 * m, H - 2 * m); }
    else x.rect(m, m, W - 2 * m, H - 2 * m);
    if(f.relleno !== 'transparente'){ x.fillStyle = f.relleno; x.fill(); }
    if(g){ x.lineWidth = g; x.strokeStyle = f.ribete; x.lineJoin = 'round'; x.stroke(); }
    return c.toDataURL('image/png');
  },
  // el botón «◻︎ Figura»: pone una nueva o, si hay una tocada, cambia sus colores
  figura(){
    const sel = this.figSel();
    if(!sel) this.guardarCursor();
    const F = Object.assign({ tipo:'redondeado', ribete:'#e5201c', grosor:4, relleno:'transparente', giro:0, capa:'delante' }, sel || {});
    const muestra = c => c === 'transparente' ? '<i class="es-transp"></i>' : `<i style="background:${c}"></i>`;
    const medidas = t => this.esLinea(t) ? [220, 40] : t === 'redonda' ? [110, 110] : t === 'ovalo' ? [220, 96] : t === 'cuadrado' ? [130, 130] : [230, 80];
    const prevHtml = () => { const [w0, h0] = sel ? [sel.w, sel.h] : medidas(F.tipo), k = Math.min(1, 150 / w0, 90 / h0);
      return `<div class="es-fprev"><i style="width:${Math.round(w0 * k)}px;height:${Math.round(h0 * k)}px;${this.cssForma(F, w0 * k, h0 * k)}"></i></div>`; };
    const pintar = () => {
      const hj = hojaMio(sel ? '✏️ Cambiar la figura' : '◻︎ Poner una figura', `
        ${prevHtml()}
        <div class="st-et">Forma</div>
        <div class="es-formas">${Object.entries(this.FORMAS).map(([k, t]) => { const [iw, ih] = this.esLinea(k) ? [34, 20] : k === 'ovalo' || k === 'redondeado' ? [34, 20] : [24, 24];
          return `<button data-tipo="${k}" class="${F.tipo === k ? 'on' : ''}"><i style="${this.cssForma({ tipo:k, ribete:'#3a3a3c', grosor:2, relleno:'transparente' }, iw, ih)};width:${iw}px;height:${ih}px"></i>${t}</button>`; }).join('')}</div>
        <div class="st-et">¿Delante o detrás del texto?</div>
        <div class="es-tams es-capas"><button class="sh-op ${F.capa !== 'detras' ? 'on' : ''}" data-capa="delante">⬆️ Delante</button><button class="sh-op ${F.capa === 'detras' ? 'on' : ''}" data-capa="detras">⬇️ Detrás</button></div>
        <div class="st-et">${this.esLinea(F.tipo) ? 'Color' : 'Ribete (borde)'}</div>
        <div class="es-cols">${this.COLORES.map(c => `<button data-rib="${c}" class="${F.ribete === c ? 'on' : ''}" aria-label="${c}">${muestra(c)}</button>`).join('')}</div>
        <div class="st-et">Grosor · <b id="esGrosorV">${F.grosor}</b></div>
        <div class="es-gros">${[1, 2, 3, 4, 6, 8, 12].map(g => `<button data-gr="${g}" class="${F.grosor === g ? 'on' : ''}" aria-label="Grosor ${g}"><i style="height:${g}px"></i><small>${g}</small></button>`).join('')}</div>
        <div class="es-grosor"><span>Fino</span><input type="range" min="1" max="20" value="${F.grosor}" id="esGrosor"><span>Grueso</span></div>
        ${this.esLinea(F.tipo) ? '' : `<div class="st-et">Relleno (dentro)</div>
        <div class="es-cols">${this.COLORES.map(c => `<button data-rel="${c}" class="${F.relleno === c ? 'on' : ''}" aria-label="${c}">${muestra(c)}</button>`).join('')}</div>`}
        <div class="st-et">Girar · <b id="esGiroV">${F.giro}°</b></div>
        <div class="es-giro"><button data-g="-15" aria-label="Girar a la izquierda">↺ 15°</button><input type="range" min="-180" max="180" value="${F.giro}" id="esGiro"><button data-g="15" aria-label="Girar a la derecha">↻ 15°</button><button data-g0 aria-label="Sin girar">0°</button></div>
        <p class="es-nota">${sel ? 'El tamaño se cambia en la hoja, tirando de las esquinas.' : 'Después, arrástrala donde quieras y tira de las esquinas para hacerla más grande o más pequeña.'}</p>
        <div class="mp-fila">${sel ? '<button class="mp-b mp-borrar" data-a="quitar" aria-label="Quitar">🗑️</button>' : ''}<button class="mp-b" data-a="x">Cancelar</button><button class="mp-b mp-pri" data-a="ok">${sel ? 'Guardar' : 'Poner'}</button></div>`, 'es-fig');
      $$('.es-cols', hj).forEach(deslizarLado);
      const prev = () => { $('.es-fprev', hj).outerHTML = prevHtml(); $('#esGiroV', hj).textContent = F.giro + '°'; $('#esGiro', hj).value = F.giro;
        $('#esGrosorV', hj).textContent = F.grosor; $('#esGrosor', hj).value = F.grosor; $$('[data-gr]', hj).forEach(x => x.classList.toggle('on', +x.dataset.gr === F.grosor)); };
      const gr = $('#esGrosor', hj); gr.oninput = () => { F.grosor = +gr.value; prev(); };
      const gi = $('#esGiro', hj); gi.oninput = () => { F.giro = +gi.value; prev(); };
      hj.onclick = ev => { const b = ev.target.closest('button'); if(!b) return; const d = b.dataset;
        if(d.gr){ F.grosor = +d.gr; prev(); }
        else if(d.g){ F.giro = Math.max(-180, Math.min(180, F.giro + +d.g)); prev(); }
        else if('g0' in d){ F.giro = 0; prev(); }
        else if(d.tipo){ const eraL = this.esLinea(F.tipo); F.tipo = d.tipo; if(this.esLinea(d.tipo) && !eraL && !sel && F.grosor === 4) F.grosor = 3; if(F.ribete === 'transparente' && this.esLinea(d.tipo)) F.ribete = '#e5201c'; pintar(); }
        else if(d.capa){ F.capa = d.capa; $$('[data-capa]', hj).forEach(x => x.classList.toggle('on', x === b)); }
        else if(d.rib){ F.ribete = d.rib; pintar(); }
        else if(d.rel){ F.relleno = d.rel; pintar(); }
        else if(d.a === 'ok'){
          if(this.esLinea(F.tipo) && F.ribete === 'transparente'){ toast('Elige un color para la línea'); return; }
          if(!this.esLinea(F.tipo) && F.ribete === 'transparente' && F.relleno === 'transparente'){ toast('Pon color al ribete o al relleno; si no, no se ve'); return; }
          cerrarHojaMio();
          if(sel){ const t0 = sel.tipo; Object.assign(sel, F);
            if(this.esLinea(F.tipo) && !this.esLinea(t0)){ const c = sel.y + sel.h / 2; sel.h = 40; sel.y = Math.round(c - 20); }
            else if(!this.esLinea(F.tipo) && this.esLinea(t0)){ const c = sel.y + sel.h / 2; sel.h = Math.round(Math.max(60, sel.w * .45)); sel.y = Math.round(c - sel.h / 2); }
            if(F.tipo !== t0 && (F.tipo === 'redonda' || F.tipo === 'cuadrado')) sel.h = sel.w = Math.round(Math.min(sel.w, sel.h)); }
          else { const n = this.nuevaFig(F, medidas(F.tipo)); this.figs.push(n); this.sel = n.id; }
          this.pintarFigs(); if(!sel) this.seleccionar(this.sel); this.cambioFigs(); }
        else if(d.a === 'quitar'){ cerrarHojaMio(); this.quitarFig(sel); }
        else cerrarHojaMio(); };
    };
    pintar();
  },
  cssForma(f, w, h){
    if(this.esLinea(f.tipo)) return `display:block;background:url('data:image/svg+xml,${encodeURIComponent(this.svgLinea(f, w, h, Math.max(1, f.grosor * Math.min(1, w / 120 + .4))))}') center/100% 100% no-repeat${f.giro ? ';transform:rotate(' + f.giro + 'deg)' : ''}`;
    const sin = f.ribete === 'transparente', br = f.tipo === 'redonda' || f.tipo === 'ovalo' ? '50%' : f.tipo === 'redondeado' ? Math.round(Math.min(w, h) * .2) + 'px' : '0';
    return `display:block;box-sizing:border-box;border:${sin ? '0' : Math.max(1, Math.round(f.grosor * Math.min(1, w / 120 + .4))) + 'px solid ' + f.ribete};background:${f.relleno === 'transparente' ? 'transparent' : f.relleno};border-radius:${br}${f.giro ? ';transform:rotate(' + f.giro + 'deg)' : ''}`;
  },
  // una figura nueva sale donde está el cursor (o en el centro de lo que se ve)
  nuevaFig(F, [w, h]){
    const P = $('#esPapel'), pr = P.getBoundingClientRect(), W = P.clientWidth; w = Math.min(w, W - 24);
    let x = (W - w) / 2, y = null;
    const kP = this.escalaDe(P);
    if(this._rango){ try{ const rr = this._rango.getClientRects()[0] || this._rango.startContainer.getBoundingClientRect && this._rango.startContainer.getBoundingClientRect(); if(rr && rr.height){ y = (rr.top - pr.top + rr.height / 2) / kP - h / 2; x = Math.min(Math.max(8, (rr.left - pr.left) / kP - 16), W - w - 8); } }catch(e){} }
    if(y === null){ const hj = $('#esHoja'), hr = hj.getBoundingClientRect(); y = (hr.top + hr.height / 2 - pr.top) / kP - h / 2; }
    return { id:nuevoId('fg'), tipo:F.tipo, ribete:F.ribete, grosor:F.grosor, relleno:F.relleno, giro:F.giro, capa:F.capa, x:Math.round(x), y:Math.round(Math.max(4, y)), w:Math.round(w), h:Math.round(h) };
  },

  /* ---------- Dictar ---------- */
  dictar(){
    const b = $('#esMic'), e = $('#esTexto');
    if(Voz.activo || Voz._sigueT){ Voz.parar(); setTimeout(() => this.cambio(), 300); return; }
    // el texto dictado entra donde está el cursor (si no, al final)
    e.focus();
    const sel = getSelection(); let r = sel.rangeCount ? sel.getRangeAt(0) : null;
    if(!r || !e.contains(r.startContainer)){ r = document.createRange(); r.selectNodeContents(e); r.collapse(false); }
    Voz.empezar(e, b, $('#esEstado'), { rango:r, idioma:this.idioma(), seguir:true });
  },
  idioma(){ return (App.ajustes && (App.ajustes.idiomaEscribir || App.ajustes.idiomaVoz)) || 'es-ES';
  },
  IDIOMAS: [['es-ES','ES','Español'], ['ca-ES','CAT','Català'], ['en-GB','EN','English']],
  pintarIdioma(){
    const v = this.idioma(), i = this.IDIOMAS.find(x => x[0] === v) || [v, v.slice(0,2).toUpperCase(), v];
    const b = $('#esIdioma'); if(!b) return;
    const tx = $('#esTexto'); if(tx) tx.lang = v.slice(0, 2);   // el corrector usa el mismo idioma
    b.innerHTML = '<span class="es-idi-ic">🌍</span><b>' + i[1] + '</b>'; b.title = 'Dictar en ' + i[2] + ' (toca para cambiar)'; b.setAttribute('aria-label', b.title);
  },
  async cambiarIdioma(){
    const v = this.idioma(), n = this.IDIOMAS.findIndex(x => x[0] === v), sig = this.IDIOMAS[(n + 1) % this.IDIOMAS.length];
    App.ajustes.idiomaEscribir = sig[0]; await guardarAjustes(); this.pintarIdioma();
    if(Voz.activo || Voz._sigueT){ Voz.parar(); setTimeout(() => this.dictar(), 700); }   // si estaba escuchando, sigue en el idioma nuevo
    toast('🎤 Ahora dicto en ' + sig[2]);
  },

  /* ---------- Mis escritos ---------- */
  misEscritos(){
    this.guardarYa();
    // los escritos vacíos no cuentan (ni salen en la lista)
    const todos = this.lista(), l = todos.filter(d => !this.vacio(d)).sort((a, b) => b.cambiado - a.cambiado);
    if(todos.some(d => this.vacio(d) && d.id !== this.id)) this.ponerLista(todos.filter(d => !this.vacio(d) || d.id === this.id));
    const p = popMio(`<h3 class="mp-h">📄 Mis escritos</h3>
      ${l.length ? `<div class="mp-notas">${l.map(d => `<button class="mp-nota es-it ${d.id === this.id ? 'on' : ''}" data-id="${d.id}"><span><b>${esc(this.tituloDe(d))}</b><small>${d.id === this.id ? '✏️ Abierto · ' : ''}${new Date(d.cambiado).toLocaleString('es-ES', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}</small></span><em data-borrar="${d.id}" aria-label="Borrar">🗑️</em></button>`).join('')}</div>`
        : `<p class="es-vacio">📭 No tienes ningún escrito guardado.<br>No hay nada que borrar.</p>`}
      <button class="mp-op" data-abrir><span class="mp-ic">📂</span><span><b>Abrir un archivo</b><small>Word (.docx), Pages o PDF</small></span></button>
      <div class="mp-fila"><button class="mp-b" data-x>Cerrar</button><button class="mp-b mp-pri" data-nuevo>＋ Nuevo escrito</button></div>`);
    p.onclick = async e => {
      const br = e.target.closest('[data-borrar]');
      if(br){ e.stopPropagation(); const d = this.lista().find(x => x.id === br.dataset.borrar); if(!d){ this.misEscritos(); return; }
        if(!await confirmarMio('Borrar escrito', `¿Borrar «${esc(this.tituloDe(d))}»? No se puede deshacer.`, 'Borrar')){ this.misEscritos(); return; }
        this.ponerLista(this.lista().filter(x => x.id !== d.id));
        if(this.id === d.id){ this.id = null; this.nuevo(true); this.cargar(); }
        toast('🗑️ Borrado'); this.misEscritos(); return; }
      const b = e.target.closest('[data-id],[data-nuevo],[data-x],[data-abrir]'); if(!b) return;
      if('abrir' in b.dataset){ cerrarPopMio(); this.elegirArchivo(); return; }
      cerrarPopMio();
      if(b.dataset.id){ this.guardarYa(); const ant = this.actual(); this.id = b.dataset.id; if(ant && this.vacio(ant) && ant.id !== this.id) this.ponerLista(this.lista().filter(x => x.id !== ant.id)); this.cargar(); }
      else if('nuevo' in b.dataset){ const ant = this.actual(); if(ant && this.vacio(ant)){ $('#esTexto').focus(); toast('📝 Ya tienes una hoja en blanco'); } else this.nuevo(); }
    };
  },

  /* ---------- Abrir un .docx o un PDF (entra como un escrito nuevo, para leerlo y cambiarlo) ---------- */
  // si ya hay un escrito abierto, primero se pregunta qué hacer con él
  elegirArchivo(){
    this.guardarYa();
    const d = this.actual();
    if(!d || this.vacio(d)){ this.pedirArchivo(null); return; }
    const p = popMio(`<h3 class="mp-h">📂 Abrir otro archivo</h3>
      <p class="es-preg">Tienes abierto <b>«${esc(this.tituloDe(d))}»</b>. ¿Qué hago con él?</p>
      <button class="mp-op" data-a="docx"><span class="mp-ic">📄</span><span><b>Guardarlo en .docx y quitarlo</b><small>Lo guardas en Archivos / Word y luego eliges el otro</small></span></button>
      <button class="mp-op" data-a="quitar"><span class="mp-ic">🗑️</span><span><b>Quitarlo sin guardar</b><small>Se borra de la app</small></span></button>
      <button class="mp-op" data-a="dejar"><span class="mp-ic">📄</span><span><b>Dejarlo en «Mis escritos»</b><small>Sigue guardado aquí para después</small></span></button>
      <div class="mp-fila"><button class="mp-b" data-a="x">Cancelar</button></div>`);
    p.onclick = async e => { const b = e.target.closest('[data-a]'); if(!b) return; const a = b.dataset.a; cerrarPopMio();
      if(a === 'quitar' || a === 'dejar') this.pedirArchivo(a === 'quitar' ? d.id : null);   // se abre ya el selector (y se quita cuando eliges)
      else if(a === 'docx'){ const ok = await this.docx(); if(ok){ const p2 = popMio(`<h3 class="mp-h">✓ Guardado</h3><p class="es-preg">Ahora elige el archivo que quieres abrir.</p>
          <div class="mp-fila"><button class="mp-b" data-x>Ahora no</button><button class="mp-b mp-pri" data-elegir>📂 Elegir archivo</button></div>`);
          p2.onclick = ev => { if(ev.target.closest('[data-elegir]')){ cerrarPopMio(); this.pedirArchivo(null); } else if(ev.target.closest('[data-x]')) cerrarPopMio(); }; } } };
  },
  pedirArchivo(quitarId){
    const i = document.createElement('input'); i.type = 'file';
    i.accept = '.docx,.pdf,.pages,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.apple.pages,application/x-iwork-pages-sffpages,application/msword';
    i.onchange = () => { const f = i.files[0]; i.remove(); if(f) this.abrirArchivo(f, quitarId); };
    i.style.display = 'none'; document.body.appendChild(i); i.click();
  },
  async abrirArchivo(f, quitarId){
    // V20.1: un .pages lleva dentro una copia en PDF (si la tiene, se abre esa); si no, se explica cómo pasarlo a Word
    if(/\.pages$/i.test(f.name)){
      let pdf = null;
      try{ const z = await LeerArchivo.unzip(await f.arrayBuffer()), n = z.nombres.find(x => /(^|\/)QuickLook\/Preview\.pdf$/i.test(x)) || z.nombres.find(x => /preview\.pdf$/i.test(x));
        if(n){ const b = await z.leer(n); if(b) pdf = new File([b], f.name.replace(/\.pages$/i, '') + '.pdf', { type:'application/pdf' }); } }catch(e){ console.warn(e); }
      if(pdf){ toast('📄 Este Pages lleva una copia en PDF: la abro', null, null, 2500); return this.abrirArchivo(pdf, quitarId); }
      popup({ tit:'📄 Archivo de Pages', html:'<p>Los archivos de Pages solo los sabe leer Pages. Para abrirlo aquí <b>con todo su formato</b>: en Pages, abre el documento › botón <b>⋯</b> (o Archivo) › <b>Exportar › Word</b>, guárdalo y luego impórtalo aquí. Así se abre igual que en Pages.</p>' });
      return;
    }
    if(/\.doc$/i.test(f.name)){ popup({ tit:'📄 Word antiguo (.doc)', html:'<p>Este es el formato antiguo de Word. Ábrelo en Word o Pages y guárdalo como <b>.docx</b>; luego impórtalo aquí.</p>' }); return; }
    // un PDF: ¿verlo tal cual (con fotos y diseño) o pasar solo su texto a un escrito?
    if((/\.pdf$/i.test(f.name) || f.type === 'application/pdf') && !this._pdfTexto){
      const v = await popup({ tit:'📕 ' + f.name, html:`<button class="opcion opc2" data-v="ver">📕 Verlo tal cual<small>Con sus fotos y su diseño. Puedes escribir encima, subrayar con marcador y traducir palabras</small></button>
          <button class="opcion opc2" data-v="texto">✍️ Pasar su texto a un escrito<small>Para cambiarlo. Solo el texto: sin fotos ni diseño</small></button>`,
        botones:[{ txt:'Cancelar', val:null }], alAbrir:(c, fin) => $$('[data-v]', c).forEach(b => b.onclick = () => fin(b.dataset.v)) });
      if(!v) return;
      if(v === 'ver'){ VisorPdf.cargar(f); return; }
    }
    const nom = f.name.replace(/\.(docx|pdf)$/i, '');
    toast('📂 Abriendo «' + f.name + '»…', null, null, 15000);
    let html = '';
    try{
      if(/\.pdf$/i.test(f.name) || f.type === 'application/pdf') html = await LeerArchivo.pdf(f);
      else if(/\.docx$/i.test(f.name)) html = await LeerArchivo.docx(f);
      else { popAviso('Abrir', 'Solo se pueden abrir archivos .docx y PDF. (Un .pages: en Pages, «Exportar a → Word».)'); return; }
    }catch(err){ console.warn(err); popAviso('Abrir', 'No se ha podido abrir este archivo. ¿Es un .docx o un PDF normal?'); return; }
    this.guardarYa();
    const figs = LeerArchivo.figs || []; LeerArchivo.figs = [];
    const extra = (/\.docx$/i.test(f.name) && LeerArchivo.extra) || {}; LeerArchivo.extra = null;
    let quitado = null;
    const l = this.lista().filter(x => { if(x.id === quitarId || (x.id === this.id && this.vacio(x))){ if(x.id === quitarId) quitado = x; return false; } return true; });
    const d = { id:nuevoId('es'), titulo:nom, html, figs:[], creado:Date.now(), cambiado:Date.now() };
    if(extra.orient) d.orient = extra.orient; if(extra.hf) d.hf = extra.hf;
    l.push(d); this.ponerLista(l); this.id = d.id;
    if(!this.activa()) soloVista('vEscribir');
    this.cargar(); $('#esHoja').scrollTop = 0;
    if(figs.length) requestAnimationFrame(() => this.colocarAnclas(figs));
    if(quitado) toast('📂 «' + f.name + '» abierto · «' + this.tituloDe(quitado) + '» quitado', 'Deshacer', () => { const l2 = this.lista(); l2.push(quitado); this.ponerLista(l2); toast('↩️ «' + this.tituloDe(quitado) + '» vuelve a estar en «Mis escritos»'); }, 8000);
    else toast('📂 «' + f.name + '» abierto. Ya puedes cambiarlo.');
  },
  // figuras que vienen de un .docx hecho aquí: se ponen junto a su párrafo
  colocarAnclas(figs){
    const P = $('#esPapel'), pr = P.getBoundingClientRect(), e = $('#esTexto'), pad = parseFloat(getComputedStyle(e).paddingLeft) || 18, er = e.getBoundingClientRect(), kP = this.escalaDe(P);
    for(const f of figs){
      const m = $(`#esTexto [data-ancla="${f.ancla}"]`); let top = (er.top - pr.top) / kP + (parseFloat(getComputedStyle(e).paddingTop) || 18);
      if(m){ const bl = m.closest('div,li,p') ; if(bl && e.contains(bl) && bl !== e) top = (bl.getBoundingClientRect().top - pr.top) / kP; m.remove(); }
      const { ancla, dx, dy, ...F } = f; this.figs.push({ ...F, id:nuevoId('fg'), x:Math.round((er.left - pr.left) / kP + pad + dx), y:Math.round(Math.max(0, top + dy)) });
    }
    $$('#esTexto [data-ancla]').forEach(x => x.remove());
    this.pintarFigs(); this.cambio();
  },

  salir(){ if(Voz.activo) Voz.parar(); this.guardarYa(); irA('portada'); },

  /* ---------- Guardar como .docx (Word y Pages lo abren) ---------- */
  async docx(){
    if(Voz.activo){ Voz.parar(); await new Promise(r => setTimeout(r, 400)); }
    this.guardarYa();
    const d = this.actual(); if(!d) return false;
    if(this.vacio(d)){ toast('La hoja está vacía: no hay nada que guardar'); return false; }
    this.sel = null; this.pintarSel();
    const limpio = t => (t || '').replace(/[\\/:*?"<>|…]/g, '').replace(/\.docx$/i, '').trim().slice(0, 60);
    const nom0 = limpio(this.tituloDe(d)) || 'Escrito';
    // nombre del archivo: se puede cambiar antes de guardar
    const nom = await popup({ tit:'📄 Guardar como .docx', html:`<p style="margin:0 0 8px">¿Cómo se llama el archivo?</p><div class="es-nomarch"><input id="esNomArch" value="${esc(nom0)}" maxlength="60" autocomplete="off" enterkeyhint="done"><span>.docx</span></div>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'📄 Guardar', cls:'btn-pri', val:c => limpio($('#esNomArch', c).value) || nom0 }],
      alAbrir:c => { const i = $('#esNomArch', c); setTimeout(() => { i.focus(); i.select(); }, 250); i.onkeydown = e => { if(e.key === 'Enter') $('#popBtns .btn-pri').click(); }; } });
    if(!nom) return false;
    let porImg = null; if(this.conPortada()){ toast('📕 Preparando la portada…', null, null, 20000); try{ porImg = await this.portadaJpg(); }catch(e){ console.warn(e); } $('#toast').classList.remove('ver'); }
    DocxSimple._portada = porImg;
    const hfD = porImg && this.hf && this.hf.on ? { ...this.hf, primera:false } : this.hf;
    const blob = new Blob([DocxSimple.crear(nom, $('#esTexto'), this.figs, $('#esPapel'), hfD, this.orient, this.tabs)], { type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const archivo = nom + '.docx';
    try{
      const f = new File([blob], archivo, { type:blob.type });
      if(navigator.canShare && navigator.canShare({ files:[f] }) && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)))){
        await navigator.share({ files:[f] }); this.quitarGuardado(d, archivo); return true; }   // solo el archivo (con «title» el iPhone guardaba también un .txt)
    }catch(e){ if(e && e.name === 'AbortError'){ toast('No se ha guardado: el escrito sigue aquí'); return false; } }
    descargar(blob, archivo); this.quitarGuardado(d, archivo); return true;
  },
  // Ya está guardado fuera: se quita de la app para que no ocupe espacio (con «Deshacer» unos segundos)
  quitarGuardado(d, archivo){
    const copia = JSON.parse(JSON.stringify(d));
    this.ponerLista(this.lista().filter(x => x.id !== d.id));
    this.id = null;
    const l = this.lista();
    this.nuevo(true);   // queda una hoja en blanco
    this.cargar();
    toast('📄 «' + archivo + '» guardado y quitado de la app', 'Deshacer', () => {
      const l2 = this.lista().filter(x => !(x.id === this.id && this.vacio(x))); l2.push(copia); this.ponerLista(l2); this.id = copia.id; this.cargar(); toast('↩️ El escrito vuelve a estar aquí'); }, 8000);
  },

  /* ---------- V20.21 · PORTADA: la primera hoja, sin cabecera ni pie, con una portada de serie, tu foto o en blanco,
     y un título grande con letra redondeada (Fredoka), del color y tamaño que quieras ---------- */
  PORTADAS: [
    { k:'p1', src:'portada1.jpg', nom:'Industria', color:'#ffffff', pos:'arriba', tam:96, mTop:170, letra:'montserrat' },
    { k:'p2', src:'portada2.jpg', nom:'Cintas', color:'#0f4c5c', pos:'centro', tam:92, letra:'playfair' },
    { k:'p3', src:'portada3.jpg', nom:'Buenas ideas', color:'#111111', pos:'arriba', tam:92, caja:'color', cajaCol:'#ffd60a', letra:'anton' },
    { k:'p4', src:'portada4.jpg', nom:'Antaño', color:'#e8c372', pos:'arriba', tam:92, mTop:210, letra:'cinzel' },
    { k:'p5', src:'portada5.jpg', nom:'Ideas', color:'#0f4c5c', pos:'arriba', tam:88, caja:'color', cajaCol:'#ffe14d', mTop:90, letra:'anton' },
    { k:'p6', src:'portada6.jpg', nom:'Alegría', color:'#0f5c55', pos:'arriba', tam:96, mTop:90, letra:'playfair' },
    { k:'p7', src:'portada7.jpg', nom:'Memorias', color:'#6b4226', pos:'arriba', tam:84, mTop:230, letra:'cinzel' },
    { k:'p8', src:'portada8.jpg', nom:'Recuerdos', color:'#3d3a36', pos:'arriba', tam:120, mTop:60, letra:'vibes' },
    { k:'p9', src:'portada9.jpg', nom:'Pensar', color:'#333333', pos:'arriba', tam:110, mTop:80, letra:'dancing' },
    { k:'p10', src:'portada10.jpg', nom:'Pensar en color', color:'#1f5f6b', pos:'arriba', tam:110, mTop:80, letra:'dancing' },
    { k:'p11', src:'portada11.jpg', nom:'English', color:'#14594a', pos:'arriba', tam:112, mTop:70, letra:'dancing' },
    { k:'p12', src:'portada12.jpg', nom:'Laberinto', color:'#1f6f78', pos:'arriba', tam:100, mTop:22, letra:'vibes' },
    { k:'p13', src:'portada13.jpg', nom:'Empieza aquí', color:'#333333', pos:'arriba', tam:128, mTop:110, letra:'vibes' },
    { k:'p14', src:'portada14.jpg', nom:'Marco verde', color:'#00706f', pos:'centro', tam:104, letra:'fredoka' }
  ],
  // tipos de letra del título (archivos letra-*.woff2, libres OFL): cada portada trae el que se parece al de su imagen
  LETRAS_POR: [
    { k:'fredoka', fam:"'Fredoka'", w:600, nom:'Redondeada' },
    { k:'montserrat', fam:"'LetraMontserrat'", w:600, nom:'Moderna' },
    { k:'playfair', fam:"'LetraPlayfair'", w:700, nom:'Elegante' },
    { k:'cinzel', fam:"'LetraCinzel'", w:600, nom:'Clásica' },
    { k:'anton', fam:"'LetraAnton'", w:400, nom:'Gruesa' },
    { k:'dancing', fam:"'LetraDancing'", w:600, nom:'Caligrafía' },
    { k:'vibes', fam:"'LetraVibes'", w:400, nom:'Caligrafía fina' },
    { k:'caveat', fam:"'LetraCaveat'", w:600, nom:'A mano' }
  ],
  letraPor(k){ return this.LETRAS_POR.find(x => x.k === k) || this.LETRAS_POR[0]; },
  COLORES_POR: ['#ffffff','#111111','#e63946','#f77f00','#ffd60a','#2a9d8f','#00b4d8','#0f4c5c','#3a0ca3','#9d4edd','#e8c372','#6b4226'],
  /* Las 14 portadas y las 8 letras van juntas en UN archivo (portadas.bin): se descarga la primera vez que hace falta
     y después la app lo guarda para usarlo sin internet. */
  LETRAS_ARCH: { 'fredoka.woff2':["Fredoka",600], 'letra-montserrat.woff2':["LetraMontserrat",600], 'letra-playfair.woff2':["LetraPlayfair",700], 'letra-cinzel.woff2':["LetraCinzel",600],
    'letra-anton.woff2':["LetraAnton",400], 'letra-dancing.woff2':["LetraDancing",600], 'letra-vibes.woff2':["LetraVibes",400], 'letra-caveat.woff2':["LetraCaveat",600] },
  recursos(){
    if(this._rec) return this._rec;
    this._url = {};
    this._rec = (async () => {
      const r = await fetch('portadas.bin?v=1'); if(!r.ok) throw new Error('portadas.bin ' + r.status);
      const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true);
      const idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
      let css = ''; const letras = [];
      for(const [nom, [o, l]] of Object.entries(idx)){
        const trozo = buf.slice(base + o, base + o + l);
        if(/\.jpg$/.test(nom)) this._url[nom] = URL.createObjectURL(new Blob([trozo], { type:'image/jpeg' }));
        else if(this.LETRAS_ARCH[nom]){ const [fam, w] = this.LETRAS_ARCH[nom], u = URL.createObjectURL(new Blob([trozo], { type:'font/woff2' }));
          css += `@font-face{font-family:'${fam}';font-style:normal;font-weight:${w};font-display:swap;src:url('${u}') format('woff2')}\n`; letras.push(w + ' 40px "' + fam + '"'); }
      }
      // como regla de estilo (no con FontFace): así también la ve la copia que hace html2canvas al pasar la portada a imagen
      const st = document.createElement('style'); st.id = 'porLetras'; st.textContent = css; document.head.appendChild(st);
      try{ await Promise.all(letras.map(f => document.fonts.load(f))); }catch(e){}
      return true;
    })().catch(e => { console.warn(e); this._rec = null; throw e; });
    return this._rec;
  },
  src(s){ return (this._url && this._url[s.src]) || s.src; },
  conPortada(){ return !!(this.portada && this.portada.on); },
  P0(){ const s = this.PORTADAS[0]; return { on:true, letra:s.letra || 'fredoka', fondo:s.k, titulo:($('#esTitulo') && $('#esTitulo').value.trim()) || 'Título', sub:'', color:s.color, tam:s.tam, pos:s.pos, caja:'no', cajaCol:'#ffffff', fotoTam:80, fotoPos:'centro', llenar:false }; },
  serie(k){ return this.PORTADAS.find(x => x.k === k); },
  portadaHtml(p, ancho){
    const z = ancho / 794, px = v => (v * z).toFixed(1) + 'px', s = this.serie(p.fondo);
    let fondo = '';
    if(s) fondo = `<img class="es-por-img" src="${this.src(s)}" alt="" style="left:0;top:0;width:100%;height:100%">`;
    else if(p.fondo === 'foto' && p.img){
      if(p.llenar) fondo = `<img class="es-por-img es-por-llena" src="${p.img}" alt="" style="left:0;top:0;width:100%;height:100%;object-fit:cover">`;
      else { const w = Math.max(10, Math.min(100, +p.fotoTam || 80)), hp = w * (p.ratio || 0.75) * 794 / 1123;
        const top = p.fotoPos === 'arriba' ? 6 : p.fotoPos === 'abajo' ? 94 - hp : (100 - hp) / 2;
        fondo = `<img class="es-por-img" src="${p.img}" alt="" style="left:${(100 - w) / 2}%;top:${Math.max(0, top)}%;width:${w}%;height:${Math.min(100, hp)}%">`; }
    }
    const L = this.letraPor(p.letra || 'fredoka');
    const caja = p.caja === 'clara' ? 'rgba(255,255,255,.86)' : p.caja === 'oscura' ? 'rgba(0,0,0,.58)' : p.caja === 'color' ? (p.cajaCol || '#ffffff') : '';
    const tit = esc(p.titulo || '').replace(/\n/g, '<br>'), sub = esc(p.sub || '');
    const t = tit || sub ? `<div class="es-por-caja" style="${caja ? `background:${caja};padding:${px(18)} ${px(34)};border-radius:${px(36)};` : ''}">`
      + (tit ? `<div class="es-por-tit" style="font-family:${L.fam},'Fredoka',sans-serif;font-weight:${L.w};font-size:${px(p.tam || 90)};color:${p.color || '#111'}${L.k === 'anton' || L.k === 'cinzel' ? ';letter-spacing:.02em' : ''}">${tit}</div>` : '')
      + (sub ? `<div class="es-por-sub" style="font-family:${L.fam},'Fredoka',sans-serif;font-weight:${L.w};font-size:${px(Math.max(16, (p.tam || 90) * (L.k === 'vibes' || L.k === 'dancing' || L.k === 'caveat' ? 0.42 : 0.34)))};color:${p.color || '#111'};margin-top:${px(10)}">${sub}</div>` : '') + '</div>' : '';
    const just = p.pos === 'arriba' ? 'flex-start' : p.pos === 'abajo' ? 'flex-end' : 'center';
    const top = s && s.mTop && p.pos === 'arriba' ? s.mTop : 70;   // en algunas portadas, el título empieza más abajo (dentro del marco)
    return `<div class="es-portada">${fondo}<div class="es-por-txt" style="justify-content:${just};padding:${px(top)} ${px(56)} ${px(70)}">${t}</div></div>`;
  },
  // antes de hacer las hojas: la letra cargada, las imágenes cargadas y la foto «llenar» recortada (html2canvas no sabe recortar)
  async portadaLista(raiz){
    try{ await this.recursos(); raiz.querySelectorAll('.es-por-img').forEach(im => { const k = (im.getAttribute('src') || '').split('?')[0]; if(this._url[k]) im.src = this._url[k]; }); }catch(e){}
    try{ const L = this.letraPor((this.portada || {}).letra); await Promise.all([document.fonts.load('600 60px Fredoka'), document.fonts.load(L.w + ' 60px ' + L.fam)]); }catch(e){}
    const ims = [...raiz.querySelectorAll('.es-por-img')];
    await Promise.all(ims.map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
    for(const im of raiz.querySelectorAll('.es-por-llena')){
      try{ const W = 1191, H = 1684, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
        const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); im.src = cv.toDataURL('image/jpeg', 0.9); im.style.objectFit = '';
        await new Promise(r => { if(im.complete) r(); else im.onload = im.onerror = r; }); }catch(e){}
    }
  },
  // la portada sola, como imagen (para el .docx)
  // ya hecha de antes (así, al guardar el .docx en el iPhone, la hoja de Compartir sale enseguida)
  async portadaJpg(){
    const k = JSON.stringify(this.portada || null);
    if(this._porJ && this._porJ.k === k) return this._porJ.b64;
    const b64 = await this.portadaJpg0(); this._porJ = { k, b64 }; return b64;
  },
  prepararPortadaJpg(){ clearTimeout(this._tPorJ); if(!this.conPortada()) return; this._tPorJ = setTimeout(() => { this.portadaJpg().catch(() => {}); }, 2500); },
  async portadaJpg0(){
    if(!window.html2canvas) await cargarScript('html2canvas.min.js');
    const m = document.createElement('div'); m.className = 'es-imprime';
    m.style.cssText = 'position:fixed;left:-9000px;top:0;width:794px;height:1123px;overflow:hidden;background:#fff';
    m.innerHTML = `<div class="es-pag" style="position:absolute;inset:0;height:1123px">${this.portadaHtml(this.portada, 794)}</div>`;
    document.body.appendChild(m);
    try{ await this.portadaLista(m); const cv = await html2canvas(m, { scale:1.5, backgroundColor:'#ffffff', useCORS:true, logging:false, width:794, height:1123 });
      return cv.toDataURL('image/jpeg', 0.88).split(',')[1]; }
    finally{ m.remove(); }
  },
  // poner o quitar la portada: el texto (y las figuras) bajan o suben una hoja
  ponerPortada(p){
    const antes = this.conPortada(); this.portada = p; const ahora = this.conPortada();
    if(antes !== ahora){ const { H, G } = this.medidas(), d = (H + G) * (ahora ? 1 : -1); (this.figs || []).forEach(f => { f.y = Math.max(0, f.y + d); }); this.pintarFigs(); }
    this.paginar(); this.cambio(); this.prepararPortadaJpg();
  },
  async menuPortada(){
    this.guardarYa();
    if(!this._url || !Object.keys(this._url).length){ toast('📕 Preparando las portadas…', null, null, 30000);
      try{ await this.recursos(); $('#toast').classList.remove('ver'); }catch(e){ toast('⚠️ No se han podido cargar las portadas. ¿Hay internet? (Solo hace falta la primera vez)'); return; } }
    const p = this.portada ? { ...this.P0(), ...this.portada, on:true } : this.P0();
    const mini = () => `<div class="por-mini">${this.portadaHtml(p, 150)}</div>`;
    const pop = popMio(`<div class="ts-cab"><h3 class="mp-h">📕 Portada</h3><button class="mp-b mp-pri ts-listo" data-x>✓ Listo</button></div>
      <div class="por-top"><div id="porVer">${mini()}</div><div class="por-txt">
        <div class="ab-tit">Título <small>(Intro = otra línea)</small></div><textarea id="porTit" rows="2" maxlength="120">${esc(p.titulo || '')}</textarea>
        <div class="ab-tit">Subtítulo <small>(si quieres)</small></div><input id="porSub" maxlength="90" value="${esc(p.sub || '')}" placeholder="Por ejemplo, tu nombre o la fecha"></div></div>
      <div class="ab-tit">Fondo</div>
      <div class="por-fondos">${this.PORTADAS.map(s => `<button data-f="${s.k}" class="${p.fondo === s.k ? 'on' : ''}" title="${esc(s.nom)}"><img src="${this.src(s)}" alt="${esc(s.nom)}"></button>`).join('')}
        <button data-f="foto" class="por-f-foto ${p.fondo === 'foto' ? 'on' : ''}">${p.img ? `<img src="${p.img}" alt="">` : ''}<span>📷 Tu foto</span></button>
        <button data-f="blanco" class="por-f-bl ${p.fondo === 'blanco' ? 'on' : ''}"><span>⬜ En blanco</span></button></div>
      <div id="porFoto" ${p.fondo === 'foto' ? '' : 'hidden'}>
        <label class="check"><input type="checkbox" id="porLlenar" ${p.llenar ? 'checked' : ''}><span class="caja"></span><span>La foto llena toda la hoja</span></label>
        <div id="porFotoTam" ${p.llenar ? 'hidden' : ''}><div class="ab-tit">Tamaño de la foto <b id="porFtN">${p.fotoTam}%</b></div><input type="range" id="porFt" min="20" max="100" value="${p.fotoTam}">
          <div class="seg" id="porFp">${[['arriba','⬆ Arriba'],['centro','↕ Centro'],['abajo','⬇ Abajo']].map(([v, t]) => `<button data-fp="${v}" class="${p.fotoPos === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <button class="mp-b" data-otra style="margin-top:8px">📷 Cambiar la foto</button></div>
      <div class="ab-tit">Tipo de letra</div>
      <div class="por-letras">${this.LETRAS_POR.map(L => `<button data-l="${L.k}" class="${(p.letra || 'fredoka') === L.k ? 'on' : ''}" style="font-family:${L.fam},sans-serif;font-weight:${L.w}"><b>Aa</b><small>${L.nom}</small></button>`).join('')}</div>
      <div class="ab-tit">Color del título</div>
      <div class="por-cols">${this.COLORES_POR.map(c => `<button data-c="${c}" style="background:${c}" class="${p.color === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<label class="por-otro" title="Otro color">🎨<input type="color" id="porCol" value="${p.color}"></label></div>
      <div class="ab-tit">Tamaño del título <b id="porTamN">${p.tam}</b></div>
      <div class="por-tam"><button data-t="-">A－</button><input type="range" id="porTam" min="24" max="200" value="${p.tam}"><button data-t="+">A＋</button></div>
      <div class="ab-tit">Dónde va el título</div>
      <div class="seg" id="porPos">${[['arriba','⬆ Arriba'],['centro','↕ Centro'],['abajo','⬇ Abajo']].map(([v, t]) => `<button data-pos="${v}" class="${p.pos === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="ab-tit">Caja con esquinas redondeadas detrás del título</div>
      <div class="seg" id="porCaja">${[['no','Sin caja'],['clara','Blanca'],['oscura','Oscura'],['color','De color']].map(([v, t]) => `<button data-caja="${v}" class="${(p.caja || 'no') === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="por-cols" id="porCajaCols" ${p.caja === 'color' ? '' : 'hidden'}>${this.COLORES_POR.map(c => `<button data-cc="${c}" style="background:${c}" class="${p.cajaCol === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<label class="por-otro">🎨<input type="color" id="porCajaCol" value="${p.cajaCol || '#ffffff'}"></label></div>
      <div class="mp-fila" style="margin-top:14px"><button class="mp-b" data-quitar>🗑 Quitar la portada</button></div>`, 'es-hf-pop es-por-pop');
    const pintar = () => { $('#porVer', pop).innerHTML = mini(); this.ponerPortada({ ...p }); };
    const marcar = (sel, b) => $$(sel, pop).forEach(x => x.classList.toggle('on', x === b));
    pintar();
    $('#porTit', pop).oninput = e => { p.titulo = e.target.value; pintar(); };
    $('#porSub', pop).oninput = e => { p.sub = e.target.value; pintar(); };
    $('#porTam', pop).oninput = e => { p.tam = +e.target.value; $('#porTamN', pop).textContent = p.tam; pintar(); };
    $('#porFt', pop).oninput = e => { p.fotoTam = +e.target.value; $('#porFtN', pop).textContent = p.fotoTam + '%'; pintar(); };
    $('#porLlenar', pop).onchange = e => { p.llenar = e.target.checked; $('#porFotoTam', pop).hidden = p.llenar; pintar(); };
    $('#porCol', pop).oninput = e => { p.color = e.target.value; marcar('[data-c]', null); pintar(); };
    $('#porCajaCol', pop).oninput = e => { p.cajaCol = e.target.value; marcar('[data-cc]', null); pintar(); };
    const foto = async () => { const fs = await elegirFotos(false, true); if(!fs.length) return false;
      try{ const src = await aligerarImg(fs[0], 1400, .82); const im = new Image(); im.src = src; await new Promise(r => { im.onload = im.onerror = r; });
        p.img = src; p.ratio = im.naturalWidth ? im.naturalHeight / im.naturalWidth : 0.75; p.fondo = 'foto';
        const b = $('[data-f="foto"]', pop); b.innerHTML = `<img src="${src}" alt=""><span>📷 Tu foto</span>`; marcar('[data-f]', b); $('#porFoto', pop).hidden = false; pintar(); return true; }
      catch(e){ toast('⚠️ No se ha podido leer esa foto'); return false; } };
    pop.onclick = async e => {
      const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if('x' in d){ cerrarPopMio(); this.paginar(); return; }
      if('quitar' in d){ cerrarPopMio(); this.ponerPortada(null); toast('📕 Portada quitada'); return; }
      if('otra' in d){ await foto(); return; }
      if(d.f){ if(d.f === 'foto' && !p.img){ await foto(); return; }
        p.fondo = d.f; marcar('[data-f]', b); $('#porFoto', pop).hidden = d.f !== 'foto';
        const s = this.serie(d.f); if(s){ p.letra = s.letra || 'fredoka'; marcar('[data-l]', $(`[data-l="${p.letra}"]`, pop)); p.color = s.color; p.pos = s.pos; p.tam = s.tam; p.caja = s.caja || 'no'; if(s.cajaCol) p.cajaCol = s.cajaCol;
          $('#porTam', pop).value = p.tam; $('#porTamN', pop).textContent = p.tam; marcar('[data-c]', $(`[data-c="${p.color}"]`, pop)); marcar('[data-pos]', $(`[data-pos="${p.pos}"]`, pop));
          marcar('[data-caja]', $(`[data-caja="${p.caja}"]`, pop)); $('#porCajaCols', pop).hidden = p.caja !== 'color'; }
      }
      else if(d.l){ p.letra = d.l; marcar('[data-l]', b); }
      else if(d.c){ p.color = d.c; marcar('[data-c]', b); $('#porCol', pop).value = d.c; }
      else if(d.cc){ p.cajaCol = d.cc; marcar('[data-cc]', b); $('#porCajaCol', pop).value = d.cc; }
      else if(d.t){ p.tam = Math.max(24, Math.min(200, p.tam + (d.t === '+' ? 8 : -8))); $('#porTam', pop).value = p.tam; $('#porTamN', pop).textContent = p.tam; }
      else if(d.pos){ p.pos = d.pos; marcar('[data-pos]', b); }
      else if(d.fp){ p.fotoPos = d.fp; marcar('[data-fp]', b); }
      else if(d.caja){ p.caja = d.caja; marcar('[data-caja]', b); $('#porCajaCols', pop).hidden = d.caja !== 'color'; }
      else return;
      pintar();
    };
  },

  iniciar(){
    const e = $('#esTexto');
    e.addEventListener('input', () => this.cambio());
    e.addEventListener('keyup', () => this.pintarBarra()); e.addEventListener('mouseup', () => this.pintarBarra());
    document.addEventListener('selectionchange', () => { if(this.activa()) this.pintarBarra(); });
    // al pegar, solo el texto (sin formatos raros)
    e.addEventListener('paste', ev => {
      ev.preventDefault();
      const cd = ev.clipboardData || window.clipboardData;
      const fotos = [...(cd.items || [])].filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile()).filter(Boolean);
      if(fotos.length){ this.ponerFotos(fotos); return; }
      document.execCommand('insertText', false, cd.getData('text/plain'));
    });
    // arrastrar una imagen desde el ordenador
    e.addEventListener('drop', ev => { const fs = [...(ev.dataTransfer.files || [])].filter(f => /^image\//.test(f.type)); if(fs.length){ ev.preventDefault(); this.ponerFotos(fs); } });
    // tocar una foto: cambiar su tamaño o quitarla
    e.addEventListener('click', ev => { const im = ev.target.closest('img'); if(im) this.menuFoto(im); });
    // figuras: tocar, arrastrar y tirar de las esquinas
    const P = $('#esPapel');
    P.addEventListener('pointerdown', ev => this.figDown(ev), true);
    P.addEventListener('click', ev => { const b = ev.target.closest('.es-mbar button'); if(!b) return; const f = this.figSel(); if(!f) return;
      if(b.dataset.capa){ f.capa = b.dataset.capa; this.pintarFigs(); this.cambioFigs(); toast(f.capa === 'detras' ? '⬇️ Detrás del texto (para cogerla, toca su borde)' : '⬆️ Delante del texto', null, null, 2200); }
      else if('quitar' in b.dataset) this.quitarFig(f); });
    document.addEventListener('keydown', ev => { if(!this.activa() || !this.sel) return; const a = document.activeElement;
      if(a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
      if(ev.key === 'Delete' || ev.key === 'Backspace'){ ev.preventDefault(); this.quitarFig(this.figSel()); }
      else if(ev.key === 'Escape') this.seleccionar(null); });
    e.addEventListener('focus', () => { if(this.sel) this.seleccionar(null); });
    $('#esTitulo').addEventListener('input', () => this.cambio());
    $('#esBarra').addEventListener('mousedown', ev => { if(ev.target.closest('button')) ev.preventDefault(); });   // que no se pierda lo seleccionado
    $('#esBarra').addEventListener('click', ev => { const b = ev.target.closest('button'); if(!b) return;
      if(b.id === 'esFoto'){ this.guardarCursor(); this.fotoBoton(); } else if(b.id === 'esForma') this.figura(); else if(b.id === 'esEmoji') this.iconos();
      else if(b.id === 'esInter') this.menuInter(); else if(b.id === 'esTabla') this.menuTabla(); else if(b.id === 'esSaltoP') this.saltoPagina(); else if(b.id === 'esBuscarB') this.buscar();
      else if(b.dataset.c) this.cmd(b.dataset.c, b.dataset.v); });
    ['esTam', 'esTabB'].forEach(id => { $('#' + id).addEventListener('pointerdown', () => this.guardarCursor()); $('#' + id).addEventListener('mousedown', ev => ev.preventDefault()); });
    $('#esTam').onclick = () => this.menuTam();
    $('#esTabB').onclick = () => { this.restaurarCursor(); this.ponerTab(); };
    $('#esHojaOr').onclick = () => this.menuHoja();
    // V20.20: la lupa, como botón redondo encima de la hoja (siempre a la vista, abajo a la derecha)
    { const L = $('#esLupa'); L.classList.add('es-lupa-f'); L.textContent = '🔍'; L.title = 'Lupa: ampliar o reducir la hoja'; $('#vEscribir').appendChild(L); L.addEventListener('mousedown', ev => ev.preventDefault()); }
    $('#esLupa').onclick = () => this.ponerLupa(!this.lupa); this.enlazarLupa();
    e.addEventListener('keydown', ev => { if(ev.key === 'Tab' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey){ ev.preventDefault(); this.ponerTab(); } });
    this.enlazarRegla();
    $('#esMis').onclick = () => this.misEscritos();
    $('#esAbrir').onclick = () => this.elegirArchivo();
    $('#esRegla').onclick = () => this.menuRegla(); $('#esRegla').classList.toggle('on', this.reglaH() || this.reglaV());
    addEventListener('resize', () => { clearTimeout(this._tp); this._tp = setTimeout(() => this.paginar(), 200); });
    $('#esHoja').addEventListener('scroll', () => { if(!this._tpp){ this._tpp = requestAnimationFrame(() => { this._tpp = null; this.pintarPagina(); }); } }, { passive:true });
    document.addEventListener('selectionchange', () => { if(this.activa()) this.pintarPagina(); });
    e.addEventListener('load', () => this.paginar(), true);   // las fotos, al cargarse, cambian el alto
    $('#esSalir').onclick = () => this.salir();
    $('#esDocx').onclick = () => this.menuGuardar();
    $('#esCabPie').onclick = () => this.menuCabecera();
    $('#esPortada').onclick = () => this.menuPortada();
    ['esLetra', 'esColor'].forEach(id => { $('#' + id).addEventListener('pointerdown', () => this.guardarCursor()); $('#' + id).addEventListener('mousedown', ev => ev.preventDefault()); });
    $('#esLetra').onclick = () => this.menuLetra(); $('#esColor').onclick = () => this.menuColor();
    $('#esPdfVisor').onclick = () => VisorPdf.abrir();
    $('#esTitBonito').addEventListener('pointerdown', () => this.guardarCursor()); $('#esTitBonito').onclick = () => this.tituloBonito(null);
    e.addEventListener('click', ev => { const t = ev.target.closest('.es-tit'); if(t){ ev.preventDefault(); this.tituloBonito(t); } });
    $('#esMic').addEventListener('mousedown', ev => ev.preventDefault());   // que no se pierda el cursor
    $('#esMic').onclick = () => this.dictar();
    $('#esMic').innerHTML = icIn('mic') + '<b>Dictar</b>';
    // V19 · idioma del dictado a mano (el navegador no sabe adivinarlo): ES → CAT → EN
    $('#esIdioma').addEventListener('mousedown', ev => ev.preventDefault());
    $('#esIdioma').onclick = () => this.cambiarIdioma();
    this.pintarIdioma();
    deslizarLado($('#esBarra'));
    $('#esDocx').innerHTML = this.ICO_CARPETA + this.ICO_IMPRESORA + '<span class="es-largo">Guardar · imprimir</span><span class="es-flechita">▾</span>';
    $('#esDocx').setAttribute('aria-label', 'Guardar o imprimir');
    this.ordenBarra();
    document.addEventListener('visibilitychange', () => { if(document.hidden) this.guardarYa(); });
  }
};

/* ---------- Un .docx sencillo hecho aquí mismo (sin internet) ---------- */
const DocxSimple = {
  x(s){ return String(s).replace(/\u200b/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
  // recorre el texto del editor y lo convierte en párrafos con su formato
  parrafos(raiz){
    const P = [];
    let cur = null;
    const nuevo = (extra, el) => { cur = { runs:[], jc:extra.jc || null, pre:extra.pre || '', el:el || null, anclas:[], niv:extra.niv || 0, pp:extra.pp || null }; P.push(cur); };
    const hx = v => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v || ''); return m ? [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('') : (/^#[0-9a-f]{6}$/i.test(v || '') ? v.slice(1) : null); };
    const andar = (n, f, extra) => {
      if(n.nodeType === 3){
        const partes = n.nodeValue.replace(/\u200b/g, '').split('\n');
        if(partes.length === 1 && !partes[0]) return;
        partes.forEach((t, i) => { if(i > 0) nuevo(extra); if(!cur) nuevo(extra); if(!cur.el) cur.el = n; if(t) cur.runs.push({ t, ...f }); });
        return;
      }
      if(n.nodeType !== 1) return;
      const tag = n.tagName, st = n.style || {}, g = { ...f };
      if(tag === 'B' || tag === 'STRONG' || /bold|[6-9]00/.test(st.fontWeight || '')) g.b = true;
      if(tag === 'I' || tag === 'EM' || st.fontStyle === 'italic') g.i = true;
      if(tag === 'U' || /underline/.test(st.textDecoration || st.textDecorationLine || '')) g.u = true;
      if(st.fontSize){ const px = parseFloat(st.fontSize); if(px) g.sz = Math.round(px * 4 / 3); }   // 18 px = 12 pt (igual que las figuras)
      if(st.color){ const m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(st.color); g.color = m ? [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, '0')).join('') : (/^#[0-9a-f]{6}$/i.test(st.color) ? st.color.slice(1) : g.color); }
      if(st.fontFamily){ g.font = st.fontFamily.split(',')[0].replace(/["']/g, '').trim(); if(/^ui-/.test(g.font)) g.font = 'Arial Rounded MT Bold'; }
      if(/^[6-9]00$/.test(st.fontWeight || '')) g.b = true;
      const bg = st.backgroundColor; if(bg && !/transparent|rgba\(0, 0, 0, 0\)/.test(bg)){ g.hl = true; g.fondo = hx(bg); }
      if(tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(st.textDecoration || st.textDecorationLine || '')) g.s = true;
      if(tag === 'SUP' || st.verticalAlign === 'super') g.va = 'superscript'; if(tag === 'SUB' || st.verticalAlign === 'sub') g.va = 'subscript';
      if(st.textTransform === 'uppercase') g.caps = true;
      if(n.hasAttribute && n.hasAttribute('data-saltopag')){ cur = null; P.push({ salto:true, runs:[], anclas:[] }); cur = null; return; }
      // V20.1: una tabla va entera, con sus celdas
      if(tag === 'TABLE'){ cur = null; P.push({ tabla:this.tablaDe(n), runs:[], anclas:[] }); cur = null; return; }
      if(tag === 'BR'){ nuevo(extra); return; }
      if(n.classList && n.classList.contains('es-tab')){ if(!cur) nuevo(extra); cur.runs.push({ tab:true, ...f }); return; }
      if(tag === 'IMG'){ const m = /^data:image\/(jpeg|jpg|png);base64,(.+)$/.exec(n.getAttribute('src') || ''); if(m){ nuevo({ ...extra, jc:'center', pre:'' }, n);   // cada foto en su propio párrafo, centrada
        cur.runs.push({ img:{ b64:m[2], ext:m[1] === 'png' ? 'png' : 'jpeg', w:n.naturalWidth || 800, h:n.naturalHeight || 600, pc:+(n.dataset.w || 100) } }); cur = null; } return; }
      const bloque = /^(DIV|P|LI|H1|H2|H3|BLOCKQUOTE)$/.test(tag);
      let ex = extra;
      if(bloque){
        ex = { ...extra, jc:(st.textAlign === 'center' ? 'center' : st.textAlign === 'right' ? 'right' : st.textAlign === 'justify' ? 'both' : extra.jc), pp:null };
        // sangrías, espacios y fondo del párrafo (los de un .docx importado)
        const px = v => parseFloat(v) || 0, pp = {};
        if(px(st.marginLeft)) pp.ml = px(st.marginLeft); if(px(st.textIndent)) pp.ti = px(st.textIndent);
        if(px(st.paddingTop)) pp.pt = px(st.paddingTop); if(px(st.paddingBottom)) pp.pb = px(st.paddingBottom);
        if(st.lineHeight && /^[\d.]+$/.test(st.lineHeight)) pp.lh = +st.lineHeight; else if(/px$/.test(st.lineHeight || '')) pp.lhpx = px(st.lineHeight);
        if(st.backgroundColor && hx(st.backgroundColor)) pp.bg = hx(st.backgroundColor);
        if(Object.keys(pp).length) ex.pp = pp;
        if(tag === 'LI'){ const pa = n.parentElement, ol = pa && pa.tagName === 'OL'; let niv = 0; for(let a = pa; a && a !== raiz; a = a.parentElement) if(/^(UL|OL)$/.test(a.tagName)) niv++;
          ex.niv = niv; const ini = ol ? (+pa.getAttribute('start') || 1) : 1, lt = (pa && pa.style.listStyleType) || '', k = [...pa.children].filter(c => c.tagName === 'LI').indexOf(n) + ini;
          const rom = v => { const t = [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]; let o = ''; for(const [n2, l] of t) while(v >= n2){ o += l; v -= n2; } return o; };
          ex.pre = ol ? (/alpha/.test(lt) ? String.fromCharCode(96 + ((k - 1) % 26) + 1) : /roman/.test(lt) ? rom(k) : k) + '. ' : (/circle/.test(lt) ? '◦  ' : /square/.test(lt) ? '▪  ' : '•  ');
          if(/upper/.test(lt)) ex.pre = ex.pre.toUpperCase(); }
        if(/^H/.test(tag)){ g.b = true; g.sz = tag === 'H1' ? 48 : 36; }
        const pri = n.firstElementChild; if(!(pri && pri === n.firstChild && /^(UL|OL|DIV|P)$/.test(pri.tagName))) nuevo(ex, n);   // un bloque que solo envuelve otro no hace párrafo vacío
      }
      [...n.childNodes].forEach(c => andar(c, g, ex));
      if(bloque) cur = null;
    };
    [...raiz.childNodes].forEach(c => andar(c, {}, {}));
    return P.filter((p, i) => p.tabla || p.salto || p.runs.length || p.pre || i < P.length - 1);
  },
  // V20.1: una tabla del editor → filas y celdas (con columnas y filas unidas)
  tablaDe(t){
    const filas = [...t.rows], ocup = [], out = [];
    let ncol = 0;
    filas.forEach((tr, i) => { let col = 0; ocup[i] = ocup[i] || []; const fila = [];
      for(const td of tr.cells){ while(ocup[i][col]) { fila.push({ sigue:true, col, span:ocup[i][col].span, ref:ocup[i][col].ref }); col += ocup[i][col].span; }
        const cs = +td.colSpan || 1, rs = +td.rowSpan || 1, c = { td, col, span:cs, rs, ps:this.parrafos(td) };
        for(let k = 1; k < rs; k++){ ocup[i + k] = ocup[i + k] || []; ocup[i + k][col] = { span:cs, ref:c }; }
        fila.push(c); col += cs; }
      while(ocup[i][col]){ fila.push({ sigue:true, col, span:ocup[i][col].span, ref:ocup[i][col].ref }); col += ocup[i][col].span; }
      ncol = Math.max(ncol, col); out.push(fila); });
    return { filas:out, ncol };
  },
  K: 8467,   // 1 px de la pantalla ≈ 2/3 de punto (18 px en pantalla = 12 pt en Word), en EMU
  // cada figura se engancha al párrafo que tiene al lado, a la misma distancia
  anclas(ps, figs, raiz, papel){
    if(!figs || !figs.length || !papel || !papel.clientWidth) return;
    const pr = papel.getBoundingClientRect(), rr = raiz.getBoundingClientRect(), cs = getComputedStyle(raiz), kP = Escribir.escalaDe(papel);
    const izq = (rr.left - pr.left) / kP + (parseFloat(cs.paddingLeft) || 0); let ult = (rr.top - pr.top) / kP + (parseFloat(cs.paddingTop) || 0);
    const tops = ps.map(p => { const n = p.el; let r = null;
      try{ if(n && n.nodeType === 3){ const g = document.createRange(); g.selectNodeContents(n); r = g.getClientRects()[0] || null; } else if(n) r = n.getBoundingClientRect(); }catch(e){}
      return r && (r.height || r.top) ? (ult = (r.top - pr.top) / kP) : ult; });
    for(const f of figs){ let k = 0; tops.forEach((t, i) => { if(t <= f.y + 2) k = i; }); ps[k].anclas.push({ f, dx:f.x - izq, dy:f.y - tops[k] }); }
  },
  dibujoAncla(a, n0){
    const f = a.f, m = /^data:image\/png;base64,(.+)$/.exec(Escribir.dibujarForma(f, 2)); if(!m) return '';
    this.fotos.push({ b64:m[1], ext:'png' }); const n = this.fotos.length, id = 'rIdImg' + n, K = this.K;
    const cx = Math.round(f.w * K), cy = Math.round(f.h * K), rot = (((Math.round(f.giro || 0)) % 360) + 360) % 360 * 60000;
    const info = this.x('PorHacer3:' + JSON.stringify({ tipo:f.tipo, ribete:f.ribete, grosor:f.grosor, relleno:f.relleno, giro:f.giro || 0, capa:f.capa, w:f.w, h:f.h, t:f.t })).replace(/"/g, '&quot;');
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251658240 + n}" behindDoc="${f.capa === 'detras' ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1">`
      + `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>${Math.round(a.dx * K)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${Math.round(a.dy * K)}</wp:posOffset></wp:positionV>`
      + `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${n}" name="Figura ${n}" descr="${info}"/><wp:cNvGraphicFramePr/>`
      + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:nvPicPr><pic:cNvPr id="${n}" name="figura${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm${rot ? ` rot="${rot}"` : ''}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  },
  dibujo(im){
    this.fotos = this.fotos || []; this.fotos.push(im); const n = this.fotos.length, id = 'rIdImg' + n;
    const ancho = Math.round(5760000 * im.pc / 100), alto = Math.round(ancho * im.h / im.w);   // 16 cm de ancho = 100 %
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${ancho}" cy="${alto}"/><wp:docPr id="${n}" name="Foto ${n}"/>`
      + `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">`
      + `<pic:nvPicPr><pic:cNvPr id="${n}" name="foto${n}.${im.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${ancho}" cy="${alto}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  },
  documento(tit, raiz, figs, papel){
    const run = r => r.img ? this.dibujo(r.img) : r.tab ? '<w:r><w:tab/></w:r>' : `<w:r><w:rPr><w:rFonts w:ascii="${this.x(r.font || 'Calibri')}" w:hAnsi="${this.x(r.font || 'Calibri')}" w:cs="${this.x(r.font || 'Calibri')}"/>${r.b ? '<w:b/>' : ''}${r.color ? `<w:color w:val="${r.color}"/>` : ''}${r.i ? '<w:i/>' : ''}${r.caps ? '<w:caps/>' : ''}${r.s ? '<w:strike/>' : ''}${r.u ? '<w:u w:val="single"/>' : ''}${r.hl ? (r.fondo && !/^ff(ff|f3)(00|a3)$/i.test(r.fondo) ? `<w:shd w:val="clear" w:color="auto" w:fill="${r.fondo}"/>` : '<w:highlight w:val="yellow"/>') : ''}<w:sz w:val="${r.sz || 24}"/>${r.va ? `<w:vertAlign w:val="${r.va}"/>` : ''}</w:rPr><w:t xml:space="preserve">${this.x(r.t)}</w:t></w:r>`;
    const T = v => Math.round(v / 0.075);   // px → twips
    const esp = q => !q ? '<w:spacing w:after="0" w:line="372" w:lineRule="atLeast"/>' : `<w:spacing w:before="${T(q.pt || 0)}" w:after="${T(q.pb || 0)}" ${q.lh ? `w:line="${Math.round(q.lh * 240)}" w:lineRule="auto"` : q.lhpx ? `w:line="${T(q.lhpx)}" w:lineRule="atLeast"` : 'w:line="372" w:lineRule="atLeast"'}/>`;
    const sang = p => { const q = p.pp || {}; if(p.pre) return `<w:ind w:left="${360 * (p.niv || 1)}" w:hanging="360"/>`; if(!q.ml && !q.ti) return ''; return `<w:ind w:left="${T(q.ml || 0)}"${q.ti > 0 ? ` w:firstLine="${T(q.ti)}"` : q.ti < 0 ? ` w:hanging="${T(-q.ti)}"` : ''}/>`; };
    const par = p => p.salto ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : p.tabla ? tbl(p.tabla) : `<w:p><w:pPr>${p.pp && p.pp.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${p.pp.bg}"/>` : ''}${esp(p.pp)}${p.runs.some(r => r.tab) ? this.tabsXml() : ''}${sang(p)}${p.jc ? `<w:jc w:val="${p.jc}"/>` : ''}</w:pPr>${(p.anclas || []).map(a => this.dibujoAncla(a)).join('')}${p.pre ? run({ t:p.pre, sz:p.runs[0] && p.runs[0].sz }) : ''}${p.runs.map(run).join('')}</w:p>`;
    // tabla: cada celda con sus párrafos (Word pide al menos un párrafo por celda y uno después de la tabla)
    const tbl = t => { const ancho = 9070, cw = Math.round(ancho / Math.max(1, t.ncol));
      return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="8A8A8A"/>`).join('')}</w:tblBorders><w:tblLayout w:type="autofit"/><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>`
        + `<w:tblGrid>${Array.from({ length:t.ncol }, () => `<w:gridCol w:w="${cw}"/>`).join('')}</w:tblGrid>`
        + t.filas.map(f => `<w:tr>${f.map(c => { const span = c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : '';
          if(c.sigue) return `<w:tc><w:tcPr><w:tcW w:w="${cw * c.span}" w:type="dxa"/>${span}<w:vMerge/></w:tcPr><w:p/></w:tc>`;
          const st = c.td.style, fondo = (() => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(st.backgroundColor || ''); return m ? [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('') : ''; })();
          const va = st.verticalAlign === 'middle' ? 'center' : st.verticalAlign === 'bottom' ? 'bottom' : '';
          const dentro = c.ps.length ? c.ps.map(par).join('') : '<w:p/>';
          return `<w:tc><w:tcPr><w:tcW w:w="${cw * c.span}" w:type="dxa"/>${span}${c.rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fondo}"/>` : ''}${va ? `<w:vAlign w:val="${va}"/>` : ''}</w:tcPr>${dentro}${/<\/w:tbl>$/.test(dentro) ? '<w:p/>' : ''}</w:tc>`; }).join('')}</w:tr>`).join('')
        + '</w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>'; };
    const ps = this.parrafos(raiz); if(!ps.length) ps.push({ runs:[], anclas:[] });
    this.anclas(ps, figs, raiz, papel);
    if(this._portada){ ps.unshift({ runs:[{ img:{ b64:this._portada, ext:'jpeg', w:794, h:1123, pc:100 } }], anclas:[] }, { salto:true }); this._portada = null; }   // V20.21
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${ps.map(par).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  },
  // los tabuladores de la regla (o, si no hay, uno en cada centímetro)
  tabsXml(){
    const ls = (this.tabsCm && this.tabsCm.length ? this.tabsCm : Array.from({ length:16 }, (_, i) => i + 1)).map(c => Math.round(c * 567));
    return '<w:tabs>' + ls.map(v => `<w:tab w:val="left" w:pos="${v}"/>`).join('') + '</w:tabs>';
  },
  // cabecera o pie (con su número de página) como parte de Word
  parteHF(tipo, html, num, al, run){
    const div = document.createElement('div'); div.innerHTML = htmlSeguro(html);
    div.querySelectorAll('img').forEach(im => { const w = im.naturalWidth || 300, h = im.naturalHeight || 100; im.dataset.w = Math.max(4, Math.min(100, Math.round(7.5 * w / h))); });
    const jc = al === 'izq' ? 'left' : al === 'der' ? 'right' : 'center', base = this.fotos.length;
    const ps = html ? this.parrafos(div) : [];
    const par = (runs, j) => `<w:p><w:pPr><w:jc w:val="${j}"/></w:pPr>${runs}</w:p>`;
    const txt = ps.map(p => par(p.runs.map(r => r.img ? this.dibujo(r.img) : run({ ...r, sz:r.sz || 20 })).join(''), p.runs.some(r => r.img) ? jc : (p.jc || jc))).join('');
    const pnum = num ? par('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>', /izq$/.test(num) ? 'left' : /der$/.test(num) ? 'right' : 'center') : '';
    const cuerpo = (tipo === 'hdr' ? pnum + txt : txt + pnum) || '<w:p/>';
    const raizTag = tipo === 'hdr' ? 'w:hdr' : 'w:ftr';
    const rels = this.fotos.slice(base).map((f, i) => `<Relationship Id="rIdImg${base + i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/foto${base + i + 1}.${f.ext}"/>`).join('');
    return { xml:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><${raizTag} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">${cuerpo}</${raizTag}>`,
      rels:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` };
  },
  crear(tit, raiz, figs, papel, hf, orient, tabs){
    const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    this.fotos = []; this.tabsCm = (tabs || []).slice().sort((a, b) => a - b);
    let doc = this.documento(tit, raiz, figs, papel); const fotos = this.fotos;
    if(orient === 'h') doc = doc.replace('<w:pgSz w:w="11906" w:h="16838"/>', '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>');
    // cabecera y pie (con número de página y «distinta en la primera página»)
    let tipos = '', relsHF = ''; const partes = {};
    if(hf && hf.on && (hf.cab || hf.pie || (hf.num && hf.num !== 'no'))){
      const run = r => `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.u ? '<w:u w:val="single"/>' : ''}<w:sz w:val="${r.sz || 20}"/></w:rPr><w:t xml:space="preserve">${this.x(r.t)}</w:t></w:r>`;
      const num = hf.num && hf.num !== 'no' ? hf.num : '';
      const Hd = this.parteHF('hdr', hf.cab, /^arriba/.test(num) ? num : '', hf.alin, run), Ft = this.parteHF('ftr', hf.pie, /^abajo/.test(num) ? num : '', hf.alin, run);
      partes['word/header1.xml'] = Hd.xml; partes['word/_rels/header1.xml.rels'] = Hd.rels; partes['word/footer1.xml'] = Ft.xml; partes['word/_rels/footer1.xml.rels'] = Ft.rels;
      const T = n => `<Override PartName="/word/${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${n.startsWith('header') ? 'header' : 'footer'}+xml"/>`;
      const R = (id, n) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${n.startsWith('header') ? 'header' : 'footer'}" Target="${n}.xml"/>`;
      let refs = '<w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/>';
      tipos = T('header1') + T('footer1'); relsHF = R('rIdH1', 'header1') + R('rIdF1', 'footer1');
      if(hf.primera === false){   // primera página sin cabecera ni pie
        const vacio = t => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${t} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p/></w:${t}>`;
        partes['word/header2.xml'] = vacio('hdr'); partes['word/footer2.xml'] = vacio('ftr');
        refs += '<w:headerReference w:type="first" r:id="rIdH2"/><w:footerReference w:type="first" r:id="rIdF2"/>';
        tipos += T('header2') + T('footer2'); relsHF += R('rIdH2', 'header2') + R('rIdF2', 'footer2');
        doc = doc.replace('</w:sectPr>', '<w:titlePg/></w:sectPr>');
      }
      doc = doc.replace('<w:sectPr>', '<w:sectPr>' + refs);
    }
    const F = {
      '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' + tipos + '</Types>',
      '_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
      'docProps/core.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${this.x(tit)}</dc:title><dc:creator>PorHacer3</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified></cp:coreProperties>`,
      'word/document.xml':doc,
      'word/_rels/document.xml.rels':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${fotos.map((f, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/foto${i + 1}.${f.ext}"/>`).join('')}${relsHF}</Relationships>`
    };
    fotos.forEach((f, i) => { F['word/media/foto' + (i + 1) + '.' + f.ext] = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)); });
    Object.assign(F, partes);
    return this.zip(F);
  },
  // ZIP sin comprimir (suficiente para un .docx de texto)
  crc(b){ let t = this._t; if(!t){ t = this._t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for(let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; },
  zip(F){
    const enc = new TextEncoder(), partes = [], central = []; let off = 0;
    const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    for(const [nom, txt] of Object.entries(F)){
      const n = enc.encode(nom), d = typeof txt === 'string' ? enc.encode(txt) : txt, c = this.crc(d);
      const loc = new Uint8Array([0x50,0x4b,3,4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)]);
      partes.push(loc, n, d);
      central.push(new Uint8Array([0x50,0x4b,1,2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), n);
      off += loc.length + n.length + d.length;
    }
    const tc = central.reduce((s, a) => s + a.length, 0), nF = Object.keys(F).length;
    const fin = new Uint8Array([0x50,0x4b,5,6, ...u16(0), ...u16(0), ...u16(nF), ...u16(nF), ...u32(tc), ...u32(off), ...u16(0)]);
    return new Blob([...partes, ...central, fin]);
  }
};

/* ---------- Leer .docx y PDF ---------- */
const LeerArchivo = {
  // abre el ZIP del .docx (sin librerías: el navegador sabe descomprimir)
  async unzip(buf){
    const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
    let fin = buf.byteLength - 22; while(fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
    if(fin < 0) throw new Error('zip');
    const n = v.getUint16(fin + 10, true); let p = v.getUint32(fin + 16, true); const out = {};
    for(let k = 0; k < n; k++){
      const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln));
      out[nom] = { met, tam, off };
      p += 46 + ln + le + lc;
    }
    const leer = async nom => { const x = out[nom]; if(!x) return null;
      const ini = x.off + 30 + v.getUint16(x.off + 26, true) + v.getUint16(x.off + 28, true), datos = u8.subarray(ini, ini + x.tam);
      if(x.met === 0) return datos;
      const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(s).arrayBuffer()); };
    return { nombres:Object.keys(out), leer };
  },
  figs: [], extra: null,
  // V20.1: lee el .docx con su formato (estilos del documento, letra, tamaño, colores, subrayado de color, tachado,
  // listas con números o puntos y niveles, sangrías, espacios, tablas, cuadros de texto, fotos, cabecera y pie, hoja horizontal)
  async docx(f){
    this.figs = []; this.extra = {};
    const z = await this.unzip(await f.arrayBuffer()), dec = new TextDecoder();
    const leerXml = async nom => { const b = await z.leer(nom); return b ? new DOMParser().parseFromString(dec.decode(b), 'application/xml') : null; };
    const doc = await leerXml('word/document.xml'); if(!doc) throw new Error('docx');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const hijos = (n, ln) => n ? [...n.childNodes].filter(c => c.localName === ln) : [];
    const hijo = (n, ln) => hijos(n, ln)[0] || null;
    const at = (n, a) => n ? (n.getAttributeNS(W, a) || n.getAttribute('w:' + a)) : null;
    const val = n => at(n, 'val');
    const on = n => !!n && !/^(0|false|off)$/i.test(val(n) || '');
    const esc2 = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rels = async parte => { const r = await leerXml(parte.replace(/([^/]+)$/, '_rels/$1.rels')), out = {}; if(r) [...r.getElementsByTagName('Relationship')].forEach(x => out[x.getAttribute('Id')] = { t:x.getAttribute('Target'), m:x.getAttribute('TargetMode') }); return out; };
    const tw = v => Math.round((+v || 0) * 0.075 * 10) / 10;   // twips → px (18 px = 12 pt, como el editor)
    // --- tema (letras del tema) ---
    const tema = {}; try{ const th = await leerXml('word/theme/theme1.xml'); if(th){ const lat = (q) => { const e = [...th.getElementsByTagName('*')].find(x => x.localName === q); const l = e && [...e.childNodes].find(x => x.localName === 'latin'); return l ? l.getAttribute('typeface') : ''; }; tema.major = lat('majorFont'); tema.minor = lat('minorFont'); } }catch(e){}
    // --- estilos ---
    const ST = {}, sx = await leerXml('word/styles.xml'); let defR = null, defP = null, defParaStyle = null;
    if(sx){
      const dd = [...sx.getElementsByTagNameNS(W, 'docDefaults')][0];
      if(dd){ defR = hijo(hijo(dd, 'rPrDefault'), 'rPr'); defP = hijo(hijo(dd, 'pPrDefault'), 'pPr'); }
      for(const s of sx.getElementsByTagNameNS(W, 'style')){ const id = at(s, 'styleId'); if(!id) continue;
        ST[id] = { tipo:at(s, 'type'), base:val(hijo(s, 'basedOn')), nombre:(val(hijo(s, 'name')) || '').toLowerCase(), pPr:hijo(s, 'pPr'), rPr:hijo(s, 'rPr'), tblPr:hijo(s, 'tblPr') };
        if(at(s, 'type') === 'paragraph' && (at(s, 'default') === '1' || at(s, 'default') === 'true')) defParaStyle = id; }
    }
    const cadena = id => { const out = []; let n = 0; while(id && ST[id] && n++ < 20){ out.unshift(ST[id]); id = ST[id].base; } return out; };
    // propiedades de letra: se van sumando (por defecto → estilo → directo)
    const leerR = (rPr, R) => { if(!rPr) return R;
      const g = ln => hijo(rPr, ln);
      if(g('b')) R.b = on(g('b')); if(g('i')) R.i = on(g('i'));
      if(g('u')) R.u = val(g('u')) && val(g('u')) !== 'none';
      if(g('strike')) R.s = on(g('strike')); if(g('dstrike')) R.s = on(g('dstrike'));
      if(g('caps')) R.caps = on(g('caps')); if(g('smallCaps')) R.sc = on(g('smallCaps'));
      if(g('vanish')) R.oculto = on(g('vanish'));
      if(g('sz')) R.sz = +val(g('sz'));
      if(g('color')){ const c = val(g('color')); R.color = c && /^[0-9a-f]{6}$/i.test(c) ? c : (c === 'auto' ? null : R.color); }
      if(g('highlight')){ const h = val(g('highlight')); R.hl = h && h !== 'none' ? h : null; }
      if(g('shd')){ const fl = at(g('shd'), 'fill'); if(fl && /^[0-9a-f]{6}$/i.test(fl) && fl.toUpperCase() !== 'FFFFFF') R.shd = fl; }
      if(g('vertAlign')){ const v = val(g('vertAlign')); R.va = v === 'superscript' ? 'sup' : v === 'subscript' ? 'sub' : null; }
      if(g('rFonts')){ const f = g('rFonts'), t = at(f, 'asciiTheme') || at(f, 'hAnsiTheme'); R.font = at(f, 'ascii') || at(f, 'hAnsi') || (t ? (/major/.test(t) ? tema.major : tema.minor) : '') || R.font; }
      if(g('rStyle') && ST[val(g('rStyle'))]) cadena(val(g('rStyle'))).forEach(s => leerR(s.rPr, R));
      return R; };
    // propiedades de párrafo
    const leerP = (pPr, P) => { if(!pPr) return P;
      const g = ln => hijo(pPr, ln);
      if(g('jc')){ const j = val(g('jc')); P.jc = j === 'both' || j === 'distribute' ? 'justify' : j === 'end' ? 'right' : j === 'start' ? 'left' : j; }
      if(g('ind')){ const n = g('ind'), l = at(n, 'left') ?? at(n, 'start'), fl = at(n, 'firstLine'), hg = at(n, 'hanging');
        if(l != null) P.ml = tw(l); if(fl != null) P.ti = tw(fl); if(hg != null) P.ti = -tw(hg); }
      if(g('spacing')){ const n = g('spacing'), b = at(n, 'before'), a = at(n, 'after'), ln = at(n, 'line'), lr = at(n, 'lineRule');
        if(b != null && at(n, 'beforeAutospacing') !== '1') P.pt = tw(b); if(a != null && at(n, 'afterAutospacing') !== '1') P.pb = tw(a);
        if(ln != null){ if(!lr || lr === 'auto') P.lh = Math.round(+ln / 240 * 100) / 100; else P.lhpx = tw(ln); } }
      if(g('shd')){ const fl = at(g('shd'), 'fill'); if(fl && /^[0-9a-f]{6}$/i.test(fl) && fl.toUpperCase() !== 'FFFFFF') P.bg = fl; }
      if(g('numPr')){ const np = g('numPr'); P.numId = val(hijo(np, 'numId')); P.ilvl = +(val(hijo(np, 'ilvl')) || 0); }
      if(g('pageBreakBefore') && on(g('pageBreakBefore'))) P.salto = true;
      if(g('pBdr')){ const b = g('pBdr'); P.bordes = ['top', 'bottom', 'left', 'right'].filter(l => { const e = hijo(b, l); return e && val(e) && val(e) !== 'none' && val(e) !== 'nil'; })
        .map(l => { const e = hijo(b, l), c = at(e, 'color'); return `border-${l}:${Math.max(1, Math.round((+at(e, 'sz') || 4) / 8))}px solid ${c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : '#9a9a9a'}`; }); }
      if(g('outlineLvl')) P.nivel = +val(g('outlineLvl'));
      return P; };
    // --- números y viñetas ---
    const NUM = {}, ABS = {}, nx = await leerXml('word/numbering.xml');
    if(nx){
      for(const a of nx.getElementsByTagNameNS(W, 'abstractNum')){ const lv = {};
        for(const l of hijos(a, 'lvl')) lv[+at(l, 'ilvl')] = { fmt:val(hijo(l, 'numFmt')) || 'decimal', start:+(val(hijo(l, 'start')) || 1), txt:val(hijo(l, 'lvlText')) || '', pPr:hijo(l, 'pPr'), rPr:hijo(l, 'rPr') };
        ABS[at(a, 'abstractNumId')] = lv; }
      for(const n of nx.getElementsByTagNameNS(W, 'num')){ const ov = {}; for(const o of hijos(n, 'lvlOverride')){ const so = hijo(o, 'startOverride'); if(so) ov[+at(o, 'ilvl')] = +val(so); }
        NUM[at(n, 'numId')] = { abs:val(hijo(n, 'abstractNumId')), ov }; }
    }
    const nivelDe = (numId, ilvl) => { const n = NUM[numId]; if(!n || numId === '0') return null; const l = (ABS[n.abs] || {})[ilvl] || { fmt:'decimal', start:1, txt:'' }; return { ...l, start:n.ov[ilvl] != null ? n.ov[ilvl] : l.start }; };
    const LST = { decimal:'decimal', lowerLetter:'lower-alpha', upperLetter:'upper-alpha', lowerRoman:'lower-roman', upperRoman:'upper-roman', decimalZero:'decimal-leading-zero' };
    const HL = { yellow:'#ffff00', green:'#00ff00', cyan:'#00ffff', magenta:'#ff00ff', blue:'#0000ff', red:'#ff0000', darkBlue:'#000080', darkCyan:'#008080', darkGreen:'#008000', darkMagenta:'#800080', darkRed:'#800000', darkYellow:'#808000', darkGray:'#808080', lightGray:'#c0c0c0', black:'#000000', white:'#ffffff' };
    const base = () => { const R = {}; leerR(defR, R); if(R.sz == null) R.sz = 20; return R; };
    const span = (t, R) => {
      if(R.oculto) return '';
      const st = [];
      if(R.font) st.push(`font-family:'${R.font.replace(/'/g, '')}'`);
      if(R.sz && R.sz !== 24) st.push('font-size:' + Math.round(R.sz * .75 * 10) / 10 + 'px');
      if(R.color && R.color.toUpperCase() !== '000000') st.push('color:#' + R.color);
      else if(R.link) st.push('color:#0563c1');
      if(R.hl && HL[R.hl]) st.push('background-color:' + HL[R.hl]); else if(R.shd) st.push('background-color:#' + R.shd);
      if(R.caps) st.push('text-transform:uppercase'); if(R.sc) st.push('font-variant:small-caps');
      if(st.length) t = `<span style="${st.join(';')}">${t}</span>`;
      if(R.va) t = `<${R.va}>${t}</${R.va}>`;
      if(R.s) t = `<s>${t}</s>`; if(R.u || R.link) t = `<u>${t}</u>`; if(R.i) t = `<i>${t}</i>`; if(R.b) t = `<b>${t}</b>`;
      return t; };
    const docRels = await rels('word/document.xml'), fotos = {};
    const foto = async (id, rl) => { const k = id; if(fotos[k] !== undefined) return fotos[k]; const t = rl[id] && rl[id].t; let src = '';
      if(t && rl[id].m !== 'External'){ const bytes = await z.leer('word/' + t.replace(/^\/?word\//, '')); if(bytes){ const ext = (t.split('.').pop() || 'png').toLowerCase();
        const tipo = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : 'image/png';
        if(/^(png|jpe?g|gif)$/.test(ext)) try{ src = await aligerarImg(new Blob([bytes], { type:tipo }), 1400, .8); }catch(e){} } }
      return fotos[k] = src; };
    const todosDe = n => [...n.getElementsByTagName('*')];
    // --- un párrafo → HTML (y lo que lleve dentro: fotos, cuadros de texto) ---
    const parrafo = async (p, rl, pEstiloBase) => {
      const pPr = hijo(p, 'pPr'), sid = val(hijo(pPr, 'pStyle')) || defParaStyle || pEstiloBase;
      const P = {}; leerP(defP, P); cadena(sid).forEach(s => leerP(s.pPr, P)); leerP(pPr, P);
      const Rp = base(); cadena(sid).forEach(s => leerR(s.rPr, Rp));
      const nomEst = (ST[sid] && ST[sid].nombre) || '';
      if(/^(heading 1|title)$/.test(nomEst) && !cadena(sid).some(s => s.rPr && hijo(s.rPr, 'sz'))){ Rp.sz = 48; Rp.b = true; }
      let ph = '', despues = '';
      const correr = async (n, link) => {
        for(const c of n.childNodes){
          const ln = c.localName;
          if(ln === 'r'){
            const R = { ...Rp, link }; leerR(hijo(c, 'rPr'), R);
            for(let k of c.childNodes){
              if(k.localName === 'AlternateContent'){ const ch = hijo(k, 'Choice') || hijo(k, 'Fallback'); k = ch && ch.firstElementChild ? ch.firstElementChild : k; }
              const kn = k.localName;
              if(kn === 't'){ const t = esc2(k.textContent); if(t) ph += span(t, R); }
              else if(kn === 'tab' || kn === 'ptab') ph += '<span class="es-tab" contenteditable="false">&nbsp;</span>';
              else if(kn === 'br' || kn === 'cr'){ if(at(k, 'type') === 'page') despues += '<div data-saltopag=""><br></div>'; else ph += '<br>'; }
              else if(kn === 'noBreakHyphen') ph += '‑';
              else if(kn === 'sym'){ const ch = at(k, 'char'); if(ch) ph += span('&#x' + ch.replace(/^F0/i, '') + ';', R); }
              else if(kn === 'drawing' || kn === 'pict' || kn === 'object'){
                const ts = todosDe(k), dp = ts.find(x => x.localName === 'docPr');
                if(dp && /^PorHacer3:/.test(dp.getAttribute('descr') || '')){
                  // una figura hecha aquí: vuelve a ser una figura que se mueve
                  const off = nom => { const q = ts.find(x => x.localName === nom); const o = q && [...q.getElementsByTagName('*')].find(x => x.localName === 'posOffset'); return o ? +o.textContent || 0 : 0; };
                  try{ const F = JSON.parse(dp.getAttribute('descr').slice(10)), n2 = this.figs.length;
                    this.figs.push({ ...F, ancla:n2, dx:off('positionH') / DocxSimple.K, dy:off('positionV') / DocxSimple.K }); ph += `<span data-ancla="${n2}"></span>`; }catch(e){}
                  continue;
                }
                // cuadro de texto: su contenido, en un recuadro debajo
                const tx = ts.find(x => x.localName === 'txbxContent');
                if(tx){ let h2 = ''; for(const q of hijos(tx, 'p')) h2 += await parrafo(q, rl); for(const q of hijos(tx, 'tbl')) h2 += await tabla(q, rl);
                  if(h2.replace(/<[^>]+>/g, '').trim()) despues += `<div style="border:1.5px solid #9a9a9a;border-radius:4px;padding:6px 10px;margin:6px 0">${h2}</div>`; }
                const bl = ts.find(x => x.localName === 'blip') || ts.find(x => x.localName === 'imagedata');
                const id = bl && (bl.getAttribute('r:embed') || bl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || bl.getAttribute('r:id'));
                if(id){ const src = await foto(id, rl); if(src){ const ex = ts.find(x => x.localName === 'extent'), cx = ex ? +ex.getAttribute('cx') : 0;
                  const pc = cx ? Math.max(5, Math.min(100, Math.round(cx / 5760000 * 100))) : 100; ph += `<img src="${src}" data-w="${pc}" style="width:${pc}%" alt="">`; } }
              }
            }
          }
          else if(ln === 'hyperlink') await correr(c, true);
          else if(/^(ins|smartTag|customXml|fldSimple|moveTo|sdt|sdtContent|dir|bdo)$/.test(ln)) await correr(c, link);
          // del, moveFrom, proofErr, bookmark…: no se ven
        }
      };
      await correr(p, false);
      // estilo del párrafo
      const st = [];
      if(P.jc && P.jc !== 'left') st.push('text-align:' + P.jc);
      if(P.ml && !P.numId) st.push('margin-left:' + P.ml + 'px');
      if(P.ti) st.push('text-indent:' + P.ti + 'px');
      if(P.pt) st.push('padding-top:' + P.pt + 'px'); if(P.pb) st.push('padding-bottom:' + P.pb + 'px');
      if(P.lh && Math.abs(P.lh - 1) > .04) st.push('line-height:' + P.lh); else if(P.lhpx) st.push('line-height:' + P.lhpx + 'px');
      if(P.bg) st.push('background-color:#' + P.bg); if(P.bordes && P.bordes.length) st.push(...P.bordes);
      // párrafo vacío: que conserve su altura con su tamaño de letra
      if(!ph.replace(/<span data-ancla="\d+"><\/span>/g, '')) ph += Rp.sz && Rp.sz !== 24 ? `<span style="font-size:${Math.round(Rp.sz * .75 * 10) / 10}px"><br></span>` : '<br>';
      const lista = P.numId && P.numId !== '0' ? nivelDe(P.numId, P.ilvl || 0) : null;
      return { html:ph, st:st.join(';'), lista, numId:P.numId, ilvl:P.ilvl || 0, salto:P.salto, despues, ml:P.ml };
    };
    // --- tablas ---
    const tabla = async (t, rl) => {
      const filas = hijos(t, 'tr'), grid = hijos(hijo(t, 'tblGrid'), 'gridCol').map(g => tw(at(g, 'w')));
      const tblPr = hijo(t, 'tblPr'), tsid = val(hijo(tblPr, 'tblStyle'));
      const bordes = !!(hijo(tblPr, 'tblBorders') || cadena(tsid).some(s => s.tblPr && hijo(s.tblPr, 'tblBorders')));
      const jc = val(hijo(tblPr, 'jc'));
      // celdas unidas hacia abajo (vMerge): se cuentan para poner rowspan
      const M = filas.map(tr => { let col = 0; return hijos(tr, 'tc').map(tc => { const pr = hijo(tc, 'tcPr'), span = +(val(hijo(pr, 'gridSpan')) || 1), vm = hijo(pr, 'vMerge');
        const o = { tc, col, span, vm:vm ? (val(vm) === 'restart' ? 'ini' : 'sigue') : null }; col += span; return o; }); });
      M.forEach((fila, i) => fila.forEach(c => { if(c.vm !== 'ini') return; let n = 1; for(let j = i + 1; j < M.length; j++){ const d = M[j].find(x => x.col === c.col); if(d && d.vm === 'sigue') n++; else break; } c.rs = n; }));
      let h = `<table style="border-collapse:collapse;${grid.length ? '' : 'width:100%;'}margin:4px ${jc === 'center' ? 'auto' : '0'}">`;
      for(const [i, fila] of M.entries()){
        h += '<tr>';
        for(const c of fila){ if(c.vm === 'sigue') continue;
          const pr = hijo(c.tc, 'tcPr'), shd = hijo(pr, 'shd'), fl = shd && at(shd, 'fill'), w = hijo(pr, 'tcW');
          const ancho = grid.length ? grid.slice(c.col, c.col + c.span).reduce((a, b) => a + b, 0) : (w && at(w, 'type') === 'dxa' ? tw(at(w, 'w')) : 0);
          const va = val(hijo(pr, 'vAlign'));
          const st = [`border:${bordes ? '1px solid #8a8a8a' : '1px dashed #d0d0d0'}`, 'padding:3px 6px', 'vertical-align:' + (va === 'center' ? 'middle' : va === 'bottom' ? 'bottom' : 'top')];
          if(ancho) st.push('width:' + ancho + 'px'); if(fl && /^[0-9a-f]{6}$/i.test(fl) && fl.toUpperCase() !== 'FFFFFF') st.push('background-color:#' + fl);
          h += `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rs > 1 ? ` rowspan="${c.rs}"` : ''} style="${st.join(';')}">${await bloques(c.tc, rl, tsid)}</td>`; }
        h += '</tr>';
      }
      return h + '</table>';
    };
    // --- una serie de párrafos y tablas (el cuerpo, una celda, la cabecera…) con sus listas ---
    const bloques = async (cont, rl, estTabla) => {
      let html = ''; const pila = []; const cuenta = {};
      const cerrarListas = (hasta) => { while(pila.length > hasta){ const t = pila.pop(); html += (t.li ? '</li>' : '') + `</${t.tag}>`; } };
      const hijosB = n => { const out = []; for(const c of n.childNodes){ if(c.localName === 'sdt') out.push(...hijosB(hijo(c, 'sdtContent') || c)); else if(/^(customXml|ins)$/.test(c.localName)) out.push(...hijosB(c)); else out.push(c); } return out; };
      for(const n of hijosB(cont)){
        if(n.localName === 'tbl'){ cerrarListas(0); html += await tabla(n, rl); continue; }
        if(n.localName !== 'p') continue;
        const q = await parrafo(n, rl);
        if(q.salto) html += '<div data-saltopag=""><br></div>';
        if(q.lista){
          const L = q.ilvl, tag = q.lista.fmt === 'bullet' || q.lista.fmt === 'none' ? 'ul' : 'ol', k = q.numId + ':' + L;
          // los niveles más profundos vuelven a empezar
          Object.keys(cuenta).forEach(x => { const [a, b] = x.split(':'); if(a === q.numId && +b > L) delete cuenta[x]; });
          cuenta[k] = (cuenta[k] || q.lista.start - 1) + 1;
          while(pila.length > L + 1) { const t = pila.pop(); html += (t.li ? '</li>' : '') + `</${t.tag}>`; }
          if(pila.length === L + 1 && (pila[L].tag !== tag || pila[L].num !== q.numId)) { const t = pila.pop(); html += (t.li ? '</li>' : '') + `</${t.tag}>`; }
          while(pila.length < L + 1){ const nuevo = { tag, num:q.numId, li:false };
            const tipo = tag === 'ol' ? LST[q.lista.fmt] || 'decimal' : (/[o○◦]/.test(q.lista.txt) ? 'circle' : /[§▪■]/.test(q.lista.txt) ? 'square' : 'disc');
            html += `<${tag} style="list-style-type:${tipo}"${tag === 'ol' && cuenta[k] > 1 ? ` start="${cuenta[k]}"` : ''}>`; pila.push(nuevo); }
          const top = pila[L]; if(top.li) html += '</li>';
          const ext = q.ml && q.ml - 54 * (L + 1) > 4 ? `margin-left:${Math.round(q.ml - 54 * (L + 1))}px` : '', stl = [q.st, ext].filter(Boolean).join(';');   // sangría de más (p. ej. «Lista con viñetas 2»)
          html += `<li${stl ? ` style="${stl}"` : ''}>${q.html}`; top.li = true;
          if(q.despues){ html += q.despues; }
          continue;
        }
        cerrarListas(0);
        html += `<div${q.st ? ` style="${q.st}"` : ''}>${q.html}</div>` + q.despues;
      }
      cerrarListas(0);
      return html;
    };
    const cuerpo = hijo(doc.documentElement, 'body') || doc.documentElement;
    const html = await bloques(cuerpo, docRels);
    // hoja horizontal, cabecera y pie
    try{
      const sp = [...cuerpo.childNodes].filter(c => c.localName === 'sectPr').pop() || [...doc.getElementsByTagNameNS(W, 'sectPr')].pop();
      if(sp){
        const pg = hijo(sp, 'pgSz'); if(pg && (at(pg, 'orient') === 'landscape' || +at(pg, 'w') > +at(pg, 'h'))) this.extra.orient = 'h';
        const parte = async tipo => { const ref = hijos(sp, tipo + 'Reference').find(r => (at(r, 'type') || 'default') === 'default'); if(!ref) return null;
          const rid = ref.getAttribute('r:id') || ref.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'), t = docRels[rid] && docRels[rid].t; if(!t) return null;
          const nom = 'word/' + t.replace(/^\/?word\//, ''), x = await leerXml(nom); if(!x) return null;
          const pag = [...x.getElementsByTagName('*')].some(e => (e.localName === 'instrText' && /\bPAGE\b/.test(e.textContent)) || (e.localName === 'fldSimple' && /\bPAGE\b/.test(at(e, 'instr') || '')));
          const pj = [...x.getElementsByTagNameNS(W, 'jc')][0];
          // sin el número de página (lo pone la app)
          [...x.getElementsByTagNameNS(W, 'fldSimple')].forEach(e => /\bPAGE\b/.test(at(e, 'instr') || '') && e.parentNode.removeChild(e));
          let h = await bloques(x.documentElement, await rels(nom));
          if(pag) h = h.replace(/(>)\s*\d{1,3}\s*(<)/, '$1$2');
          const txt = h.replace(/<br>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
          return { html:txt || /<img/.test(h) ? h : '', pag, jc:pj ? val(pj) : null }; };
        const cab = await parte('header'), pie = await parte('footer');
        if((cab && (cab.html || cab.pag)) || (pie && (pie.html || pie.pag))){
          const al = (cab && cab.html ? cab.jc : pie && pie.jc) || 'center';
          const pos = pie && pie.pag ? 'abajo' : cab && cab.pag ? 'arriba' : null, pj = (pie && pie.pag ? pie.jc : cab && cab.jc) || 'center';
          this.extra.hf = { on:true, cab:cab ? cab.html : '', pie:pie ? pie.html : '', num:pos ? pos + '-' + (pj === 'right' || pj === 'end' ? 'der' : pj === 'left' || pj === 'start' ? 'izq' : 'centro') : 'no',
            primera:!hijo(sp, 'titlePg'), alin:al === 'right' || al === 'end' ? 'der' : al === 'left' || al === 'start' ? 'izq' : 'centro' };
        }
      }
    }catch(e){ console.warn(e); }
    return html;
  },
  // PDF: se saca el texto, página por página (las imágenes y el diseño del PDF no se pueden cambiar)
  async pdf(f){
    const L = await Manual.lib();
    const pdf = await L.getDocument({ isEvalSupported:false, data:new Uint8Array(await f.arrayBuffer()) }).promise;
    const esc2 = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let html = '';
    for(let n = 1; n <= pdf.numPages; n++){
      const pg = await pdf.getPage(n), tc = await pg.getTextContent();
      const lineas = []; let y = null, act = '', tamMax = 0;
      for(const it of tc.items){
        if(!('str' in it)) continue;
        const yy = Math.round(it.transform[5]), h = Math.abs(it.transform[3]);
        if(y !== null && Math.abs(yy - y) > 3){ lineas.push({ t:act, h:tamMax }); act = ''; tamMax = 0; }
        act += it.str.replace(/[\uE000-\uF8FF\u25AA\u25CF\u2022\u00B7]/g, '•');   // las viñetas de los PDF salen como cuadraditos
        tamMax = Math.max(tamMax, h); y = yy;
        if(it.hasEOL){ lineas.push({ t:act, h:tamMax }); act = ''; tamMax = 0; y = null; }
      }
      if(act) lineas.push({ t:act, h:tamMax });
      if(n > 1) html += '<div><br></div>';
      // se juntan las líneas en párrafos: solo si la línea llega casi al final (el texto sigue en la siguiente)
      const largo = Math.max(1, ...lineas.map(l => l.t.trim().length));
      let par = '', hPar = 0, sigue = false;
      const cerrar = () => { if(par.trim()){ const t = esc2(par.trim()); html += hPar > 15 ? `<div><b><span style="font-size:24px">${t}</span></b></div>` : `<div>${t}</div>`; } par = ''; hPar = 0; };
      for(const l of lineas){
        const t = l.t.trim();
        if(!t){ cerrar(); sigue = false; continue; }
        if(!sigue || /^•/.test(t) || (par && Math.abs(l.h - hPar) > 2)) cerrar();
        par += (par && !/-$/.test(par) ? ' ' : '') + t; hPar = Math.max(hPar, l.h);
        sigue = t.length >= largo * 0.75 && !/[.:!?]$/.test(t);
      }
      cerrar();
    }
    try{ pdf.destroy(); }catch(e){}
    if(!html.replace(/<[^>]+>/g, '').trim()) html = '<div>Este PDF no tiene texto que se pueda leer (puede que sea una foto escaneada).</div>';
    return html;
  }
};
