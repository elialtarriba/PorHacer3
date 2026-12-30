/* PorHacer · Listas fáciles (al estilo de Microsoft To Do)
   Listas sencillas, tuyas, que no son de ningún tablero. Cada punto se puede
   marcar, poner como importante ⭐, deslizar a un lado para borrarlo o al otro
   para pasarlo como tarea al PorHacer (eligiendo el tablero).
   Se guardan en la nube, en tu cuenta (usuarios/{uid}/listas), y solo las ves tú.
   Si no hay sesión (o la nube no deja), se guardan en este aparato.            */

const Listas = {
  datos: [],            // [{ id, nombre, orden, creada, tema:{color}, modo, items:[{id,t,ok,imp,creado,hecho,env}] }]
  fondos: {},           // id → dataURL (imagen de fondo)
  actual: null,
  modo: 'local', uid: null, _subs: [], verHechos: true, reordenar: false,

  TEMAS: [
    ['app', 'Como la app', null],
    ['petroleo', 'Petróleo', 'linear-gradient(180deg,#2f6f73,#7fa9a6 60%,#d8c6bf)'],
    ['azul', 'Azul', 'linear-gradient(180deg,#2c5fa8,#76a7e0)'],
    ['lila', 'Lila', 'linear-gradient(180deg,#5b4a9e,#a593d8)'],
    ['rosa', 'Rosa', 'linear-gradient(180deg,#b04a74,#eaa1bd)'],
    ['rojo', 'Rojo', 'linear-gradient(180deg,#b3261e,#ef7a70)'],
    ['naranja', 'Naranja', 'linear-gradient(180deg,#c2581b,#f3a76b)'],
    ['amarillo', 'Amarillo', 'linear-gradient(180deg,#b38a06,#f6dc72)'],
    ['beige', 'Beige', 'linear-gradient(180deg,#8f7656,#ece1cd)'],
    ['verde', 'Verde', 'linear-gradient(180deg,#2c7a4b,#86c79b)'],
    ['oliva', 'Oliva', 'linear-gradient(180deg,#5d6b2d,#a8b56a)'],
    ['gris', 'Gris', 'linear-gradient(180deg,#3a3a3c,#8e8e93)'],
    ['noche', 'Noche', 'linear-gradient(180deg,#151a2e,#3c4a78)'],
    ['negro', 'Negro', 'linear-gradient(180deg,#050506,#4e4e54)'],
  ],
  ORDEN: [['manual', 'Como yo las ponga'], ['imp', 'Importancia ⭐'], ['alfa', 'Alfabético'], ['fecha', 'Fecha de creación']],

  /* ---------------- Guardar y cargar ---------------- */
  donde(){ return lsGet('ph3-donde-listas') === 'aparato' ? 'aparato' : 'nube'; },
  claveLs(){ return this.donde() === 'aparato' ? 'ph3-listas-aparato' : 'ph3-listas'; },
  lsGuardar(){ try{ localStorage.setItem(this.claveLs(), JSON.stringify({ datos:this.datos, fondos:this.fondos })); }catch(e){ toast('⚠️ No caben más imágenes de fondo en este aparato'); } },
  espejo(){ try{ localStorage.setItem('ph3-listas-espejo-' + (this.uid || ''), JSON.stringify({ t:Date.now(), datos:this.datos })); }catch(e){} },
  lsCargar(){ this.datos = []; this.fondos = {}; try{ const x = JSON.parse(localStorage.getItem(this.claveLs()) || 'null'); if(x){ this.datos = x.datos || []; this.fondos = x.fondos || {}; } }catch(e){} },
  ref(n){ return Nube.db.collection('usuarios').doc(this.uid).collection(n); },
  vigilar(){
    const u = (this.donde() !== 'aparato' && typeof Nube !== 'undefined' && Nube.user) ? Nube.user.uid : null;
    if(this._iniciado && u === this.uid && this._donde === this.donde()) return;
    this._donde = this.donde();
    this._iniciado = true;
    this._subs.forEach(f => { try{ f(); }catch(e){} }); this._subs = [];
    this.uid = u;
    if(!u){ this.modo = 'local'; this.lsCargar(); this.asegurar(); this.pintar(); return; }
    this.modo = 'nube';
    const subir = JSON.parse(localStorage.getItem('ph3-listas') || 'null');   // lo de sin sesión (no lo de «solo en este aparato»)   // lo que hubiera en el aparato, se sube una vez
    // Ojo: la primera respuesta puede venir de la memoria del aparato (vacía) antes que de la nube.
    // Solo cuando contesta la nube se mira si hay que crear «Mis cosas» (si no, cada aparato creaba la suya).
    let revisado = false;
    this._subs.push(this.ref('listas').onSnapshot({ includeMetadataChanges:true }, async snap => {
      this.datos = snap.docs.map(d => d.data()).sort((a, b) => (a.orden || 0) - (b.orden || 0)); if(!snap.metadata.fromCache || snap.docs.length) this.espejo();
      if(!revisado && !snap.metadata.fromCache){ revisado = true;
        if(subir && subir.datos && subir.datos.length && !localStorage.getItem('ph3-listas-subidas-' + u)){
          for(const l of subir.datos) if(!this.datos.some(x => x.id === l.id) && !this.datos.some(x => this.mismoNombre(x.nombre, l.nombre))) await this.ref('listas').doc(l.id).set(limpioFS(l));
          for(const [id, img] of Object.entries(subir.fondos || {})) await this.ref('fondos').doc(id).set({ img });
          localStorage.setItem('ph3-listas-subidas-' + u, '1'); return;
        }
        if(!this.datos.length){ await this.crear('Mis cosas', true); return; }
        if(await this.quitarRepetidas()) return;
      }
      this.pintar();
    }, e => this.falloNube(e)));
    this._subs.push(this.ref('fondos').onSnapshot(snap => { snap.docChanges().forEach(c => { if(c.type === 'removed') delete this.fondos[c.doc.id]; else this.fondos[c.doc.id] = c.doc.data().img; }); this.pintarFondo(); }, () => {}));
  },
  falloNube(e){
    console.warn('listas', e);
    this.modo = 'local'; this._falloNube = true; this.lsCargar();
    // V20.18: si había una copia más reciente de lo de la nube, se sigue con esa (no vuelven las listas viejas)
    try{ const e = JSON.parse(localStorage.getItem('ph3-listas-espejo-' + (this.uid || '')) || 'null'); if(e && (e.datos || []).length) this.datos = e.datos; }catch(_){}
    this.asegurar(); this.pintar();
    // V20.9: al cerrar la sesión la nube contesta «sin permiso»: eso NO es un fallo de las reglas, no se avisa.
    // Solo se avisa si, pasado un momento, sigues dentro con la misma cuenta.
    const uid = this.uid;
    if(e && e.code === 'permission-denied' && !this._avisado) setTimeout(() => {
      if(this._avisado || !uid || typeof Nube === 'undefined' || !Nube.user || Nube.user.uid !== uid) return; this._avisado = true;
      if(!(typeof Aparatos !== 'undefined' && Aparatos.esAdmin())) return;   // V20.10: los avisos técnicos, solo a la administradora
      popAviso('Listas en este aparato', 'Para que las listas se guarden en la nube (y las veas en todos tus aparatos) hay que añadir una regla nueva en Firebase. Mientras tanto, se guardan en este aparato.'); }, 2000);
  },
  asegurar(){ if(!this.datos.length){ this.datos.push(this.nueva('Mis cosas')); this.lsGuardar(); } else if(this.modo !== 'nube') this.quitarRepetidas(); },
  norm(n){ return String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '); },
  mismoNombre(a, b){ return this.norm(a) === this.norm(b); },
  // Listas con el mismo nombre: las vacías sobran y se quitan; si tienen puntos, se les pone un número
  async quitarRepetidas(){
    const grupos = {}; this.datos.forEach(l => (grupos[this.norm(l.nombre)] = grupos[this.norm(l.nombre)] || []).push(l));
    let cambios = 0;
    for(const g of Object.values(grupos)){
      if(g.length < 2) continue;
      g.sort((a, b) => (b.items || []).length - (a.items || []).length || (!!this.fondos[b.id]) - (!!this.fondos[a.id]) || (a.creada || 0) - (b.creada || 0));
      let n = 1;
      for(const l of g.slice(1)){
        if(!(l.items || []).length && !this.fondos[l.id]){ await this.borrar(l, true); cambios++; }
        else { n++; while(this.datos.some(x => this.mismoNombre(x.nombre, l.nombre + ' ' + n))) n++; l.nombre = l.nombre + ' ' + n; await this.guardar(l); cambios++; }
      }
    }
    if(cambios) this.pintar();
    return cambios;
  },
  // ¿ya hay otra lista con ese nombre?
  nombreLibre(nombre, menos){ return !this.datos.some(x => x.id !== menos && this.mismoNombre(x.nombre, nombre)); },
  nueva(nombre){ return { id:nuevoId('l'), nombre, orden:Date.now(), creada:Date.now(), tema:{ color:'app' }, modo:'manual', items:[] }; },
  async guardar(l){
    l.cambiada = Date.now();
    // V20.18: con la nube, lo que haces se ve AL MOMENTO; la nube lo recibe detrás (antes se esperaba a que contestara
    // el servidor y, con internet lento, el punto no salía, no se borraba ni salía el aviso)
    if(this.modo === 'nube'){ const id = l.id; this.ref('listas').doc(id).set(limpioFS(JSON.parse(JSON.stringify(l)))).catch(e => this.falloNube(e)); this.espejo(); }
    else this.lsGuardar();
    this.pintar();
  },
  async crear(nombre, silencio){
    const l = this.nueva(nombre);
    if(this.modo === 'nube'){ if(!this.datos.some(x => x.id === l.id)) this.datos.push(l); this.ref('listas').doc(l.id).set(limpioFS(l)).catch(e => { this.falloNube(e); if(!this.datos.some(x => x.id === l.id)) this.datos.push(l); this.lsGuardar(); }); this.espejo(); }
    else { this.datos.push(l); this.lsGuardar(); }
    this.actual = l.id; lsSet('ph3-lista', l.id); this.pintar();
    if(!silencio) toast('📝 Lista «' + nombre + '» creada');
    return l;
  },
  async borrar(l, silencio){
    if(this.modo === 'nube'){ this.ref('listas').doc(l.id).delete().catch(e => this.falloNube(e)); this.ref('fondos').doc(l.id).delete().catch(() => {}); }
    this.datos = this.datos.filter(x => x.id !== l.id); delete this.fondos[l.id];
    if(this.modo !== 'nube'){ if(!this.datos.length) this.datos.push(this.nueva('Mis cosas')); this.lsGuardar(); }
    else if(!this.datos.length && !silencio) await this.crear('Mis cosas', true);     // siempre queda una lista
    if(this.actual === l.id){ this.actual = null; lsSet('ph3-lista', null); }
    this.pintar();
  },
  async quitarLista(l){
    const n = (l.items || []).length;
    if(!await popConfirmar('¿Borrar la lista «' + l.nombre + '»?', n ? 'Se borrarán sus ' + n + ' puntos. No se puede deshacer.' : 'Está vacía.', 'Borrar')) return false;
    const unica = this.datos.length === 1;
    await this.borrar(l); toast(unica ? '🗑 Lista borrada (queda una lista vacía, «Mis cosas»)' : '🗑 Lista borrada'); return true;
  },
  async ponerFondo(l, img){
    if(img) this.fondos[l.id] = img; else delete this.fondos[l.id];
    if(this.modo === 'nube'){ try{ if(img) await this.ref('fondos').doc(l.id).set({ img }); else await this.ref('fondos').doc(l.id).delete(); }catch(e){ this.falloNube(e); } }
    else this.lsGuardar();
    this.pintarFondo();
  },
  // Al principio, los colores de la app (grises y rojo, como el icono); cambian si eliges otro tema
  colorDe(l){ return (l.tema && l.tema.elegido && l.tema.color) || 'app'; },
  lista(){ let l = this.datos.find(x => x.id === (this.actual || lsGet('ph3-lista'))); if(!l) l = this.datos[0]; if(l) this.actual = l.id; return l; },

  /* ---------------- Pantalla ---------------- */
  abrir(){
    soloVista('vListas');
    this.vigilar(); this.pintar();
  },
  cerrar(a){ $('#lsNuevo').blur(); irA(a === 'cal' ? 'cal' : (a || 'tareas')); },
  pintarFondo(){
    const l = this.lista(), v = $('#vListas'); if(!l) return;
    const t = this.TEMAS.find(x => x[0] === this.colorDe(l)) || this.TEMAS[0], img = this.fondos[l.id];
    v.style.backgroundImage = img ? `url(${img})` : (t[2] || ''); v.classList.toggle('ls-app', !img && !t[2]);
  },
  ordenados(l, hechos){
    const it = l.items.filter(x => !!x.ok === hechos);
    if(hechos) return it.sort((a, b) => (b.hecho || 0) - (a.hecho || 0));
    const m = l.modo || 'manual';
    if(m === 'alfa') it.sort((a, b) => a.t.localeCompare(b.t, 'es'));
    else if(m === 'fecha') it.sort((a, b) => (b.creado || 0) - (a.creado || 0));
    else it.sort((a, b) => (a.pos || 0) - (b.pos || 0));
    return [...it.filter(x => x.imp), ...it.filter(x => !x.imp)];      // los importantes ⭐, siempre arriba
  },
  pintar(){
    if(this._ordenando) return;     // V19.4: no repintar mientras se arrastra un punto
    if(!$('#vListas') || !$('#vListas').classList.contains('activa')) return;
    const l = this.lista(); if(!l) return;
    const d = new Date(), f = DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()];
    $('#lsTitulo').innerHTML = `<b>${esc(l.nombre)}</b><span class="ls-flecha">▾</span>`;
    $('#lsFecha').textContent = f.charAt(0).toUpperCase() + f.slice(1) + (this.modo === 'local' ? ' · en este aparato' : '');
    const pu = $('#lsPuntos'); if(pu){ pu.hidden = this.datos.length < 2; pu.innerHTML = this.datos.map(x => `<button class="${x.id === l.id ? 'on' : ''}" data-ir="${x.id}" title="${esc(x.nombre)}" aria-label="${esc(x.nombre)}"></button>`).join(''); }
    this.pintarFondo();
    const pend = this.ordenados(l, false), hechos = this.ordenados(l, true);
    const fila = (x, i, n) => `<div class="ls-item ${x.ok ? 'ok' : ''}" data-id="${x.id}" tabindex="0">
        <div class="ls-acc izq"><button data-pc="enviar">📋 Al PorHacer</button><button data-pc="completar">${x.ok ? "↶ Pendiente" : "✓ Completado"}</button></div><div class="ls-acc der"><button data-pc="completar">${x.ok ? "↶ Pendiente" : "✓ Completado"}</button><button data-pc="borrar">🗑 Borrar</button></div>
        <div class="ls-cara">
          <button class="ls-check" aria-label="${x.ok ? 'Desmarcar' : 'Marcar como hecho'}">${x.ok ? '✓' : ''}</button>
          <div class="ls-txt"><span>${esc(x.t)}</span>${x.env ? `<small>📋 En «${esc(x.env)}»</small>` : x.nota ? `<small>${esc(x.nota)}</small>` : ''}</div>
          ${this.reordenar && !x.ok ? `<button class="ls-mov" data-m="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="ls-mov" data-m="1" ${i === n - 1 ? 'disabled' : ''}>↓</button>`
            : `<span class="ls-pc"><button class="ls-pc-b" data-pc="enviar" title="Pasar al PorHacer">📋</button><button class="ls-pc-b" data-pc="borrar" title="Borrar">🗑</button></span>
               <button class="ls-estrella ${x.imp ? 'on' : ''}" aria-label="Importante">${x.imp ? '★' : '☆'}</button>`}
        </div></div>`;
    $('#lsCuerpo').innerHTML = (this.reordenar ? `<div class="ls-reord">↕ Ordena con las flechas <button class="mini-btn" id="lsReordOk">✓ Listo</button></div>` : '')
      + (pend.length ? pend.map((x, i) => fila(x, i, pend.length)).join('') : `<div class="ls-vacio">${hechos.length ? '🎉 ¡Todo hecho!' : 'Escribe arriba lo primero que quieras apuntar ✍️'}</div>`)
      + (hechos.length ? `<button class="ls-grupo" id="lsVerHechos">${this.verHechos ? '▾' : '▸'} Completado <i>${hechos.length}</i></button>` + (this.verHechos ? hechos.map((x, i) => fila(x, i, hechos.length)).join('') : '') : '');
    const r = $('#lsReordOk'); if(r) r.onclick = () => { this.reordenar = false; this.pintar(); };
    const vh = $('#lsVerHechos'); if(vh) vh.onclick = () => { this.verHechos = !this.verHechos; this.pintar(); };
  },
  item(id){ const l = this.lista(); return [l, l.items.find(x => x.id === id)]; },

  /* ---------------- Acciones con los puntos ---------------- */
  async anadir(txt){
    txt = txt.trim(); if(!txt) return;
    const l = this.lista(), min = Math.min(0, ...l.items.map(x => x.pos || 0));
    l.items.push({ id:nuevoId('i'), t:txt, ok:false, imp:false, creado:Date.now(), pos:min - 1 });
    await this.guardar(l);
  },
  async marcar(id){ const [l, x] = this.item(id); if(!x) return; x.ok = !x.ok; x.hecho = x.ok ? Date.now() : null; if(x.ok) this.sonido(); await this.guardar(l); },
  async estrella(id){ const [l, x] = this.item(id); if(!x) return; x.imp = !x.imp; if(x.imp) this.sonido('estrella'); await this.guardar(l); },
  async quitar(id){
    const [l, x] = this.item(id); if(!x) return;
    const i = l.items.indexOf(x); l.items.splice(i, 1); await this.guardar(l);
    this.avisoDeshacer('🗑 «' + x.t + '» borrado', async () => { const l2 = this.datos.find(z => z.id === l.id); if(l2 && !l2.items.some(z => z.id === x.id)){ l2.items.splice(i, 0, x); await this.guardar(l2); } }, 'Borrar ya');
  },
  // V20.19: aviso con «Deshacer» que dura 5 s, y un botón para quitarlo ya sin esperar
  avisoDeshacer(txt, deshacer, txtYa){
    toast(txt, '↶ Deshacer', deshacer, 5000, true, true);
    const t = $('#toast'), ya = document.createElement('button'); ya.className = 'toast-ya'; ya.textContent = txtYa || 'Vale';
    ya.onclick = () => { t.classList.remove('ver'); clearTimeout(_toastT); }; t.appendChild(ya);
  },
  async mover(id, dir){
    const l = this.lista(), pend = this.ordenados(l, false), i = pend.findIndex(x => x.id === id), j = i + dir;
    if(j < 0 || j >= pend.length) return;
    pend.forEach((x, k) => x.pos = k); pend[i].pos = j; pend[j].pos = i; l.modo = 'manual'; await this.guardar(l);
  },
  sonido(tipo){ if(App.ajustes.sonidoListas === 'no') return; try{ Fiesta.despertar(); const ac = Fiesta._ac; if(!ac) return; const t0 = ac.currentTime + .02;
    const notas = tipo === 'estrella' ? [[1046.5, 0], [1318.5, .07], [1568, .14], [2093, .21]] : [[880, 0], [1318.5, .08]];
    notas.forEach(([f, t]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t0 + t); g.gain.exponentialRampToValueAtTime(.12, t0 + t + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + t + .25); o.connect(g); g.connect(ac.destination); o.start(t0 + t); o.stop(t0 + t + .3); }); }catch(e){} },
  async editar(id){
    const [l, x] = this.item(id); if(!x) return;
    const v = await popup({ tit:'✏️ Punto de la lista', html:`<input id="lsEdT" value="${esc(x.t)}" maxlength="600"><input id="lsEdN" value="${esc(x.nota || '')}" placeholder="Nota (opcional)" maxlength="600">
      <label class="check" style="margin-top:10px"><input type="checkbox" id="lsEdI" ${x.imp ? 'checked' : ''}><span class="caja"></span><span>⭐ Importante</span></label>
      <div class="ls-ed-acc"><button class="mini-btn" data-v="enviar">📋 Pasar al PorHacer</button><button class="mini-btn peligro" data-v="borrar">🗑 Borrar</button></div>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'Guardar', cls:'btn-pri', val:c => ({ t:$('#lsEdT', c).value.trim(), nota:$('#lsEdN', c).value.trim(), imp:$('#lsEdI', c).checked }) }],
      alAbrir:(c, fin) => $$('[data-v]', c).forEach(b => b.onclick = () => fin(b.dataset.v)) });
    if(v === 'borrar') return this.quitar(id);
    if(v === 'enviar') return this.enviar(id);
    if(!v || !v.t) return;
    Object.assign(x, v); await this.guardar(l);
  },

  /* Pasar un punto como tarea al PorHacer, en el tablero que elijas */
  async enviar(id){
    const [l, x] = this.item(id); if(!x) return;
    const tabs = (typeof Nube !== 'undefined' && Nube.activa) ? [...Nube.misTableros(), ...Nube.compartidos()] : [];
    const v = await popup({ tit:'📋 Pasar al PorHacer', html:`<p class="ls-env-t">«${esc(x.t)}»</p>
      ${tabs.length ? `<label class="lbl">¿A qué tablero?<select id="lsEnvTab">${tabs.map(t => `<option value="${t.id}" ${t.id === Nube.tid ? 'selected' : ''}>📋 ${esc(Nube.nombreTablero(t))}</option>`).join('')}</select></label>` : '<p class="aj-ayuda">Irá al tablero que tienes abierto.</p>'}
      <p class="aj-ayuda" style="margin-top:8px">Se creará una tarea en la columna <b>«Nueva tarea»</b>${x.imp ? ' con prioridad <b>alta</b> ⭐' : ''}.</p>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="lsEnvQuitar" checked><span class="caja"></span><span>Quitarlo de la lista</span></label>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'📋 Pasar', cls:'btn-pri', val:c => ({ tab:tabs.length ? $('#lsEnvTab', c).value : null, quitar:$('#lsEnvQuitar', c).checked }) }] });
    if(!v) return;
    const t = { id:nuevoId('t'), titulo:x.t, notas:x.nota || '', colId:'nueva', color:'', prio:x.imp ? 3 : 0, ini:'', fin:'', personaId:'', subs:[], creada:Date.now(), orden:-Date.now() };
    t.deLista = { id:l.id, nombre:l.nombre };
    anotar(t, '📝 Viene de la lista sencilla «' + l.nombre + '»');
    let nombreTab = 'este tablero';
    try{
      if(!v.tab || v.tab === Nube.tid){
        if(!columnas().some(c => c.id === 'nueva')) t.colId = (columnas().find(c => c.visible && !c.hecha) || columnas()[0]).id;
        await guardarTarea(t); App.tareas.push(t); pintarTodo();
        if(v.tab) nombreTab = Nube.nombreTablero(Nube.tablero);
      } else {
        let cols = COLUMNAS_INICIO;
        try{ const cf = await Nube.colDe(v.tab, 'config').doc('tablero').get(); if(cf.exists && cf.data().columnas) cols = cf.data().columnas; }catch(e){}
        if(!cols.some(c => c.id === 'nueva')) t.colId = (cols.find(c => !c.hecha) || cols[0]).id;
        t.actualizada = Date.now();
        await Nube.colDe(v.tab, 'tareas').doc(t.id).set(limpioFS(t));
        nombreTab = Nube.nombreTablero(Nube.tableros[v.tab]);
      }
    }catch(e){ console.warn(e); popAviso('No se pudo pasar', 'No se ha podido crear la tarea. Prueba otra vez.'); return; }
    if(v.quitar) l.items = l.items.filter(z => z.id !== x.id); else x.env = nombreTab;
    await this.guardar(l);
    const ir = await this.avisoPasado(x.t, nombreTab);
    if(ir){ this.cerrar(); if(v.tab && v.tab !== Nube.tid) Nube.conectar(v.tab); }
  },

  /* Ventanita al pasar un punto al PorHacer (dura lo que digas en Configuración → Más) */
  avisoPasado(txt, tab){
    const seg = +(App.ajustes.popupLista || 8);
    return popup({ tit:'', html:`<div class="ls-pasado"><div class="lp-ico">📋</div><b>¡Pasado al PorHacer!</b>
        <p>«${esc(txt)}» ya es una tarea de <b>«${esc(tab)}»</b>.</p>${seg ? `<div class="lp-barra"><i style="animation-duration:${seg}s"></i></div>` : ''}</div>`,
      botones:[{ txt:'Seguir en la lista', val:false }, { txt:'📋 Ir al PorHacer', cls:'btn-pri', val:true }],
      alAbrir:(c, fin) => { if(seg){ const tm = setTimeout(() => { if($('#popup').classList.contains('abierto') && $('.ls-pasado', c)) fin(false); }, seg * 1000); } } });
  },
  /* Pasar una tarea del PorHacer a una lista (solo el título) */
  async desdeTarea(t0){
    const yaGuardada = !!(t0 && t0.id);           // viene de «Guardar» (con el botón marcado)
    if(!yaGuardada && !App.ed) return;
    const t = yaGuardada ? t0 : leerEditor(); if(!t.titulo){ $('#edTitulo').focus(); toast('✏️ Escribe antes qué hay que hacer'); return; }
    const esNueva = yaGuardada ? false : App.ed.nueva;
    this.vigilar();
    for(let i = 0; i < 20 && !this.datos.length; i++) await new Promise(r => setTimeout(r, 150));
    if(!this.datos.length) this.asegurar();
    const origen = t.deLista && this.datos.find(l => l.id === t.deLista.id);
    const v = await popup({ tit:'📝 Pasar a una lista', html:`<p class="ls-env-t">«${esc(t.titulo)}»</p>
      <label class="lbl">¿A qué lista?<select id="alLista">${this.datos.map(l => `<option value="${l.id}" ${origen && origen.id === l.id ? 'selected' : ''}>📝 ${esc(l.nombre)}${origen && origen.id === l.id ? ' (de donde venía)' : ''}</option>`).join('')}</select></label>
      <p class="aj-ayuda" style="margin-top:8px">Solo pasa el <b>título</b>${t.prio === 3 ? ', marcado como importante ⭐' : ''}.</p>
      ${esNueva ? '' : '<label class="check" style="margin-top:10px"><input type="checkbox" id="alQuitar" checked><span class="caja"></span><span>Quitar la tarea del tablero</span></label>'}`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'📝 Pasar', cls:'btn-pri', val:c => ({ id:$('#alLista', c).value, quitar:esNueva || ($('#alQuitar', c) && $('#alQuitar', c).checked) }) }] });
    if(!v) return;
    const l = this.datos.find(x => x.id === v.id); if(!l) return;
    const min = Math.min(0, ...l.items.map(x => x.pos || 0));
    l.items.push({ id:nuevoId('i'), t:t.titulo, ok:false, imp:t.prio === 3, creado:Date.now(), pos:min - 1 });
    await this.guardar(l);
    if(v.quitar){
      const id = t.id, nueva = esNueva;
      if(App.ed){ Voz.parar(); cerrar('editor'); soltarUrls(); App.ed = null; }
      if(!nueva){ App.tareas = App.tareas.filter(x => x.id !== id); await DB.borrar('tareas', id); for(const a of ['fotos','videos','audios']) await DB.borrarDeTarea(a, id).catch(() => {}); }
      await contarMedia(); pintarTodo();
    } else if(yaGuardada){ const g = App.tareas.find(x => x.id === t.id); if(g){ anotar(g, '📝 Copiada a la lista «' + l.nombre + '»'); await guardarTarea(g); } }
    else { apuntar('📝 Copiada a la lista «' + l.nombre + '»'); pintarHistorial(); }
    toast('📝 «' + t.titulo + '» está en la lista «' + l.nombre + '»', 'Ver', () => { if(App.ed) cancelarEditor(); this.actual = l.id; lsSet('ph3-lista', l.id); this.abrir(); }, 6000);
  },
  rotuloTarea(t){ const b = $('#edALista'); if(!b) return; const o = t && t.deLista && this.datos.find(l => l.id === t.deLista.id); b.textContent = o ? '📝 Devolver a «' + o.nombre + '»' : '📝 Pasar a una lista'; },

  /* ---------------- Deslizar (dedo o ratón) ---------------- */
  async accionDerecha(id){
    const [,x] = this.item(id); if(!x) return;
    const v = await popup({tit:'¿Qué quieres hacer?', html:'<p>'+esc(x.t)+'</p>', botones:[{txt:'Cancelar',val:null},{txt:'📋 Al PorHacer',val:'enviar'},{txt:x.ok?'↶ Pendiente':'✓ Completado',cls:'btn-pri',val:'completar'}]});
    if(v==='enviar') return this.enviar(id);
    if(v==='completar'){ this.verHechos=true; return this.marcar(id); }
  },
  iniciarDeslizar(){
    const cuerpo = $('#lsCuerpo'); let D = null, R = null;
    const ANCHO = 240;     // lo que se queda abierto al deslizar a medias
    const cerrarFilas = () => $$('.ls-item.a-izq, .ls-item.a-der', cuerpo).forEach(it => { it.classList.remove('a-izq','a-der'); $('.ls-cara',it).style.transform=''; });

    /* V19.4 · Mantener pulsado y arrastrar arriba/abajo para cambiar el orden (dedo y ratón) */
    const scroller = () => { let el = cuerpo; while(el && el !== document.body){ const o = getComputedStyle(el).overflowY; if((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) return el; el = el.parentElement; } return document.scrollingElement; };
    const empezarOrden = d => {
      const it = d.item; if(!it.isConnected || it.classList.contains('ok')) return;
      cerrarFilas();
      const r = it.getBoundingClientRect();
      R = { it, id:d.id, y0:d.y, y:d.y, agarre:d.y - r.top, sc:scroller(), bucle:0 };
      it.classList.add('ls-levanta'); cuerpo.classList.add('ls-ordenando'); this._ordenando = true;
      try{ d.cara.setPointerCapture(d.id); }catch(_){}
      if(navigator.vibrate) try{ navigator.vibrate(15); }catch(_){}
      const paso = () => { if(!R) return; const m = 70, H = innerHeight;
        if(R.y < m) R.sc.scrollTop -= 9; else if(R.y > H - m) R.sc.scrollTop += 9;
        colocar(); R.bucle = requestAnimationFrame(paso); };
      R.bucle = requestAnimationFrame(paso);
    };
    const colocar = () => {
      const it = R.it;
      const otros = $$('.ls-item:not(.ok)', cuerpo).filter(x => x !== it);
      let antes = null;
      for(const o of otros){ const r = o.getBoundingClientRect(); if(R.y < r.top + r.height/2){ antes = o; break; } }
      if(antes){ if(it.nextElementSibling !== antes) cuerpo.insertBefore(it, antes); }
      else if(otros.length){ const ult = otros[otros.length-1]; if(ult.nextElementSibling !== it) ult.after(it); }
      it.style.transform = '';
      const top = it.getBoundingClientRect().top;
      it.style.transform = `translateY(${R.y - R.agarre - top}px)`;
    };
    const acabarOrden = async (guardar) => {
      const r = R; R = null; cancelAnimationFrame(r.bucle);
      r.it.classList.remove('ls-levanta'); r.it.style.transform = ''; cuerpo.classList.remove('ls-ordenando'); this._ordenando = false;
      this._sinClick = Date.now();
      if(!guardar){ this.pintar(); return; }
      const l = this.lista(); if(!l) return;
      const ids = $$('.ls-item:not(.ok)', cuerpo).map(x => x.dataset.id);
      if((l.modo || 'manual') !== 'manual') l.modo = 'manual';
      ids.forEach((id, k) => { const x = l.items.find(z => z.id === id); if(x) x.pos = k; });
      await this.guardar(l); this.pintar();
    };
    // en el iPhone: mientras se ordena, la pantalla no se mueve con el dedo
    document.addEventListener('touchmove', e => { if(R) e.preventDefault(); }, { passive:false });
    cuerpo.addEventListener('contextmenu', e => { if(e.target.closest('.ls-cara')) e.preventDefault(); });

    cuerpo.addEventListener('pointerdown', e => {
      if(R || this.reordenar || e.button > 0 || e.target.closest('button')) return;
      const cara=e.target.closest('.ls-cara'); if(!cara) return;
      const it = cara.parentNode;
      const estaba = it.classList.contains('a-izq') || it.classList.contains('a-der'); cerrarFilas();
      D={cara,item:it,x:e.clientX,y:e.clientY,dx:0,mov:false,id:e.pointerId,estaba};
      if(!estaba && !it.classList.contains('ok')) D.timer = setTimeout(() => { if(D && !D.mov){ const d = D; D = null; empezarOrden(d); } }, 420);
    });
    document.addEventListener('pointermove', e => {
      if(R && e.pointerId === R.id){ e.preventDefault(); R.y = e.clientY; colocar(); return; }
      if(!D || e.pointerId!==D.id) return;
      const dx=e.clientX-D.x, dy=e.clientY-D.y;
      if(!D.mov){
        if(Math.abs(dx)<8 && Math.abs(dy)<8) return;
        clearTimeout(D.timer);
        if(Math.abs(dy)>Math.abs(dx)){D=null;return;}
        D.mov=true; try{D.cara.setPointerCapture(e.pointerId);}catch(_){} }
      D.dx=dx; D.cara.style.transform=`translateX(${dx}px)`;
      D.item.classList.toggle('a-izq',dx>0); D.item.classList.toggle('a-der',dx<0);
    });
    const fin = e => {
      if(R && e.pointerId === R.id){ try{ R.it.querySelector('.ls-cara').releasePointerCapture(e.pointerId); }catch(_){} acabarOrden(e.type !== 'pointercancel'); return; }
      if(!D || e.pointerId!==D.id) return; const d=D; D=null; clearTimeout(d.timer);
      try{d.cara.releasePointerCapture(e.pointerId);}catch(_){}
      d.cara.style.transform=''; d.item.classList.remove('a-izq','a-der');
      if(e.type==='pointercancel') return;
      if(!d.mov){if(!d.estaba) this.editar(d.item.dataset.id);return;}
      this._sinClick=Date.now(); const id=d.item.dataset.id, w=d.item.clientWidth;
      // Hacia la IZQUIERDA (V19.4): hasta el final = tachar y bajar a «Completado»; a medias = se queda abierto con «Tachar» y «Borrar»
      if(d.dx < -Math.max(200, w*.72)){ this.verHechos=true; const [, x0] = this.item(id), era = !!(x0 && x0.ok); this.marcar(id);
        // V20.19: también aquí sale el aviso para deshacer, por si te has equivocado
        if(x0) this.avisoDeshacer((era ? '↶ «' : '✓ «') + x0.t + (era ? '» vuelve a pendiente' : '» completado'), async () => { const [, x1] = this.item(id); if(x1 && !!x1.ok !== era) await this.marcar(id); }, 'Vale');
        return; }
      if(d.dx < -35){ d.item.classList.add('a-der'); d.cara.style.transform=`translateX(-${ANCHO}px)`; return; }
      // Hacia la derecha: como antes
      if(d.dx > Math.max(180,w*.72)){this.accionDerecha(id);return;}
      if(d.dx > 35){d.item.classList.add('a-izq'); d.cara.style.transform=`translateX(${ANCHO}px)`;}
    };
    document.addEventListener('pointerup',fin); document.addEventListener('pointercancel',fin);   // en todo el documento: aunque el dedo salga de la lista
    cuerpo.addEventListener('click', e => {
      if(Date.now()-(this._sinClick||0)<250) return;
      const it=e.target.closest('.ls-item'); if(!it) return; const id=it.dataset.id;
      if(e.target.closest('.ls-check')) this.marcar(id);
      else if(e.target.closest('.ls-estrella')) this.estrella(id);
      else if(e.target.closest('.ls-mov')) this.mover(id,+e.target.closest('.ls-mov').dataset.m);
      else if(e.target.closest('[data-pc]')){
        const acc=e.target.closest('[data-pc]').dataset.pc; cerrarFilas();
        if(acc==='borrar') this.quitar(id); else if(acc==='completar'){this.verHechos=true;this.marcar(id);} else this.enviar(id);
      }
    });
    // teclado (ordenador): con un punto enfocado, Supr borra y → lo pasa al PorHacer
    cuerpo.addEventListener('keydown', e => { const it = e.target.closest('.ls-item'); if(!it || e.target.tagName === 'BUTTON' && e.key === 'Enter') return;
      if(e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); this.quitar(it.dataset.id); } });
  },

  /* ---------------- Opciones (⋯) ---------------- */
  async opciones(){
    const l = this.lista();
    const v = await popup({ tit:'Opciones de lista', html:`
      <button class="opcion" data-v="renombrar">✏️ Cambiar el nombre</button>
      <button class="opcion" data-v="ordenar">⇅ Ordenar <small class="ls-op-sub">${esc((this.ORDEN.find(o => o[0] === (l.modo || 'manual')) || this.ORDEN[0])[1])}</small></button>
      <button class="opcion" data-v="reordenar">↕ Reordenar los puntos</button>
      <button class="opcion" data-v="tema">🎨 Cambiar tema y fondo</button>
      <button class="opcion" data-v="imprimir">🖨 Imprimir esta lista</button>
      <button class="opcion" data-v="copia">📤 Enviar una copia</button>
      <button class="opcion" data-v="limpiar">🧹 Borrar los completados</button>
      <button class="opcion" data-v="nueva">＋ Nueva lista</button>
      <button class="opcion peligro-op" data-v="borrar">🗑 Borrar esta lista</button>`,
      botones:[{ txt:'Listo', cls:'btn-pri', val:null }], alAbrir:(c, fin) => $$('[data-v]', c).forEach(b => b.onclick = () => fin(b.dataset.v)) });
    if(v === 'renombrar'){ const n = await this.pedirNombre('✏️ Nombre de la lista', l.nombre, l.id); if(n){ l.nombre = n; await this.guardar(l); } }
    if(v === 'ordenar'){ const o = await popup({ tit:'⇅ Ordenar por', html:this.ORDEN.map(([k, t]) => `<button class="opcion ${k === (l.modo || 'manual') ? 'on' : ''}" data-o="${k}">${t}</button>`).join(''), botones:[{ txt:'Cerrar', val:null }], alAbrir:(c, fin) => $$('[data-o]', c).forEach(b => b.onclick = () => fin(b.dataset.o)) }); if(o){ l.modo = o; await this.guardar(l); } }
    if(v === 'reordenar'){ if(l.modo !== 'manual'){ this.ordenados(l, false).forEach((x, k) => x.pos = k); l.modo = 'manual'; await this.guardar(l); } this.reordenar = true; this.pintar(); }
    if(v === 'tema') this.tema();
    if(v === 'imprimir') this.imprimir();
    if(v === 'copia') this.copia();
    if(v === 'limpiar'){ const n = l.items.filter(x => x.ok).length; if(n && await popConfirmar('¿Borrar ' + n + ' completado' + (n > 1 ? 's' : '') + '?', 'Se quitarán de la lista los puntos ya hechos.', 'Borrar')){ l.items = l.items.filter(x => !x.ok); await this.guardar(l); } }
    if(v === 'nueva'){ const n = await this.pedirNombre('＋ Nueva lista', ''); if(n) await this.crear(n); }
    if(v === 'borrar'){
      await this.quitarLista(l);
    }
  },
  pedirNombre(tit, val, menos){ return popup({ tit, html:`<input id="lsNom" value="${esc(val)}" placeholder="Por ejemplo: Compra, Ideas, Viaje…" maxlength="40"><p class="nube-error" id="lsNomErr" style="margin-top:6px"></p>`,
    botones:[{ txt:'Cancelar', val:null }, { txt:'Guardar', cls:'btn-pri',
      validar:c => { const n = $('#lsNom', c).value.trim(); if(!n){ $('#lsNom', c).focus(); return false; }
        if(!this.nombreLibre(n, menos)){ $('#lsNomErr', c).textContent = 'Ya tienes una lista que se llama «' + n + '». Ponle otro nombre.'; $('#lsNom', c).focus(); return false; } return true; },
      val:c => $('#lsNom', c).value.trim() || null }], alAbrir:c => setTimeout(() => $('#lsNom', c).focus(), 250) }); },
  // «Mis listas»: toca una para abrirla; deslízala a la IZQUIERDA para eliminarla (con «Deshacer»)
  async elegirLista(){
    const fila = l => `<div class="ls-fila" data-id="${l.id}"><div class="ls-fila-del"><span>🗑 Eliminar</span></div>
      <button class="opcion ls-fila-cara ${l.id === this.actual ? 'on' : ''}" data-l="${l.id}"><span class="ls-mini" style="background:${(this.TEMAS.find(t => t[0] === this.colorDe(l)) || this.TEMAS[0])[2] || 'linear-gradient(180deg,var(--tile1),var(--tile2))'}"></span>${esc(l.nombre)}<small class="ls-op-sub">${l.items.filter(x => !x.ok).length}</small></button></div>`;
    const v = await popup({ tit:'📝 Mis listas', html:`<div class="ls-filas">${this.datos.map(fila).join('')}</div><p class="ls-pista">👈 Desliza una lista a la izquierda para eliminarla</p>`
      + '<button class="opcion" data-l="+">＋ Nueva lista</button>', botones:[{ txt:'Cerrar', val:null }],
      alAbrir:(c, fin) => {
        let D = null, sinClick = 0; const UMBRAL = 100;
        $$('[data-l]', c).forEach(b => b.onclick = () => { if(Date.now() - sinClick < 400) return; fin(b.dataset.l); });
        const cont = $('.ls-filas', c);
        cont.addEventListener('pointerdown', e => { const cara = e.target.closest('.ls-fila-cara'); if(!cara || e.button > 0) return; D = { cara, fila:cara.parentNode, x:e.clientX, y:e.clientY, dx:0, mov:false, id:e.pointerId }; });
        cont.addEventListener('pointermove', e => {
          if(!D || e.pointerId !== D.id) return;
          const dx = Math.min(0, e.clientX - D.x), dy = e.clientY - D.y;
          if(!D.mov){ if(Math.abs(e.clientX - D.x) < 8) return; if(Math.abs(dy) > Math.abs(e.clientX - D.x)){ D = null; return; } D.mov = true; try{ D.cara.setPointerCapture(e.pointerId); }catch(_){} D.fila.classList.add('desliza'); }
          D.dx = dx; D.cara.style.transform = `translateX(${dx}px)`; D.fila.classList.toggle('listo', dx < -UMBRAL);
        });
        const suelta = async e => {
          if(!D) return; const d = D; D = null; if(!d.mov) return;
          sinClick = Date.now();
          if(d.dx < -UMBRAL){
            d.cara.style.transition = 'transform .2s'; d.cara.style.transform = 'translateX(-110%)';
            const l = this.datos.find(x => x.id === d.fila.dataset.id);
            setTimeout(async () => { d.fila.style.transition = 'height .2s, opacity .2s'; d.fila.style.height = d.fila.offsetHeight + 'px'; requestAnimationFrame(() => { d.fila.style.height = '0'; d.fila.style.opacity = '0'; });
              setTimeout(() => d.fila.remove(), 220); if(l) await this.eliminarConDeshacer(l);
              if(!$('.ls-fila', c)){ fin(null); } }, 180);
            return;
          }
          d.cara.style.transition = 'transform .25s'; d.cara.style.transform = '';
          setTimeout(() => { d.fila.classList.remove('desliza', 'listo'); d.cara.style.transition = ''; }, 260);
        };
        cont.addEventListener('pointerup', suelta); cont.addEventListener('pointercancel', suelta);
      } });
    if(v === '+'){ const n = await this.pedirNombre('＋ Nueva lista', ''); if(n) await this.crear(n); }
    else if(v){ this.actual = v; lsSet('ph3-lista', v); this.reordenar = false; this.pintar(); }
  },
  async eliminarConDeshacer(l){
    const copia = JSON.parse(JSON.stringify(l)), fondo = this.fondos[l.id], unica = this.datos.length === 1;
    await this.borrar(l);
    toast('🗑 «' + l.nombre + '» eliminada' + (unica ? ' (queda «Mis cosas»)' : ''), 'Deshacer', async () => {
      if(this.modo === 'nube'){ try{ await this.ref('listas').doc(copia.id).set(limpioFS(copia)); if(fondo) await this.ref('fondos').doc(copia.id).set({ img:fondo }); }catch(e){ this.falloNube(e); } }
      else { this.datos.push(copia); if(fondo) this.fondos[copia.id] = fondo; this.lsGuardar(); }
      this.actual = copia.id; lsSet('ph3-lista', copia.id); this.pintar(); toast('↩️ «' + copia.nombre + '» vuelve a estar');
    }, 7000);
  },
  async tema(){
    const l = this.lista(), act = this.colorDe(l), tieneImg = !!this.fondos[l.id];
    const v = await popup({ tit:'🎨 Tema de la lista', html:`<div class="ls-temas">${this.TEMAS.map(([k, n, g]) => `<button class="ls-tema ${k === act && !tieneImg ? 'on' : ''}" data-t="${k}" style="background:${g || 'linear-gradient(180deg,var(--bg),var(--bg2))'}"><span>${n}</span></button>`).join('')}</div>
      <div class="lbl" style="margin-top:12px">Imagen de fondo</div>
      <div class="ls-img-btns"><button class="mini-btn" data-t="__img">🖼️ Elegir una imagen</button>${tieneImg ? '<button class="mini-btn peligro" data-t="__sin">Quitar la imagen</button>' : ''}</div>
      <p class="aj-ayuda" style="margin-top:6px">La imagen se aligera antes de guardarse.</p>`,
      botones:[{ txt:'Cerrar', val:null }], alAbrir:(c, fin) => $$('[data-t]', c).forEach(b => b.onclick = () => fin(b.dataset.t)) });
    if(!v) return;
    if(v === '__img'){ $('#lsFondoIn').click(); return; }
    if(v === '__sin'){ await this.ponerFondo(l, null); return; }
    l.tema = { color:v, elegido:true }; if(tieneImg) await this.ponerFondo(l, null); await this.guardar(l);
  },
  async fondoDeArchivo(file){
    if(!file) return; const l = this.lista();
    try{
      const img = await new Promise((ok, mal) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const M = 1280, k = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight)); const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', .7)); }; im.onerror = mal; im.src = u; });
      await this.ponerFondo(l, img); toast('🖼️ Fondo puesto (' + tamTxt(img.length * .75) + ')');
    }catch(e){ toast('⚠️ No se pudo leer la imagen'); }
  },
  texto(l){ const p = this.ordenados(l, false), h = this.ordenados(l, true); return l.nombre + '\n\n' + p.map(x => '☐ ' + x.t + (x.imp ? ' ⭐' : '')).join('\n') + (h.length ? '\n\nCompletado:\n' + h.map(x => '☑ ' + x.t).join('\n') : ''); },
  async copia(){
    const l = this.lista(), txt = this.texto(l);
    if(navigator.share){ try{ await navigator.share({ title:l.nombre, text:txt }); return; }catch(e){ if(e.name === 'AbortError') return; } }
    const v = await popup({ tit:'📤 Enviar una copia', html:`<textarea class="ls-copia" readonly>${esc(txt)}</textarea>`, botones:[{ txt:'📋 Copiar', val:'copiar' }, { txt:'✉️ Por email', cls:'btn-pri', val:'mail' }] });
    if(v === 'copiar'){ try{ await navigator.clipboard.writeText(txt); toast('📋 Copiada'); }catch(e){ toast('No se pudo copiar'); } }
    if(v === 'mail') location.href = 'mailto:?subject=' + encodeURIComponent(l.nombre) + '&body=' + encodeURIComponent(txt.replace(/\n/g, '\r\n'));
  },
  // V24: con la vista previa de la app, como en Escribir. Antes llamaba a window.print() y en el Mac (Safari y la app del Dock) no salía nada
  imprimir(){
    const l = this.lista(), p = this.ordenados(l, false), h = this.ordenados(l, true), fila = (x, si) => `<div data-bloque style="display:flex;align-items:center;gap:15px;font-size:17px;padding:9px 0;border-bottom:1px solid #e5e5e5;${si ? 'color:#888;text-decoration:line-through' : 'color:#222'}"><span style="flex:none;box-sizing:border-box;width:19px;height:19px;border:1.6px solid #777;border-radius:50%;font-size:12px;line-height:16px;text-align:center">${si ? '✓' : ''}</span><span>${esc(x.t)}${x.imp ? ' ⭐' : ''}</span></div>`;
    return pdfDeHtml(`<div data-bloque style="font-size:29px;font-weight:900;color:#222;margin-bottom:20px;padding-bottom:10px;border-bottom:3px solid #e5201c">${esc(l.nombre)}</div>${p.map(x => fila(x)).join('')}${h.length ? `<div data-bloque style="font-size:17px;font-weight:900;color:#666;margin:26px 0 8px">Completado</div>${h.map(x => fila(x, true)).join('')}` : ''}`, l.nombre || 'Lista', '#ffffff', { imprimir:true, margen:45 });
  },

  /* ---------------- Arranque ---------------- */
  iniciar(){
        $('#lsVolver').innerHTML = icono('portada'); $('#lsCal').hidden = true; $('#lsOpc').innerHTML = icono('ajustes');
        $('#lsVolver').onclick = () => { $('#lsNuevo').blur(); irA('portada'); };
    $('#lsPuntos').onclick = e => { const b = e.target.closest('[data-ir]'); if(b){ this.actual = b.dataset.ir; lsSet('ph3-lista', b.dataset.ir); this.reordenar = false; this.pintar(); } };
    $('#lsOpc').onclick = () => this.opciones(); $('#lsTitulo').onclick = () => this.elegirLista();
    $('#lsFondoIn').onchange = e => { this.fondoDeArchivo(e.target.files[0]); e.target.value = ''; };
    const inp = $('#lsNuevo');
    inp.onkeydown = e => { if(e.key === 'Enter'){ e.preventDefault(); const t = inp.value; inp.value = ''; this.anadir(t); } };
    $('#lsMas').onclick = () => { if(inp.value.trim()){ const t = inp.value; inp.value = ''; this.anadir(t); } inp.focus(); };
    // tocar fuera del recuadro: se esconde el teclado
    $('#vListas').addEventListener('pointerdown', e => { if(!e.target.closest('.ls-add') && document.activeElement === inp) inp.blur(); });
    this.iniciarDeslizar();
    // pasar a la lista siguiente o anterior deslizando (fuera de los puntos)
    deslizarPaginas($('#vListas'), {
      ignorar: t => !!t.closest('.ls-item, input, .ls-reord, .ls-puntos'),
      puede: dir => { if(this.datos.length < 2) return false; const i = this.datos.findIndex(l => l.id === (this.lista() || {}).id); return this.datos[i + dir] !== undefined; },
      cont: () => $('#vListas'),
      fondo: () => { const v = getComputedStyle($('#vListas')); return v.backgroundImage !== 'none' ? v.backgroundImage + ' center/cover no-repeat, ' + v.backgroundColor : v.backgroundColor; },
      cambio: dir => { const i = this.datos.findIndex(l => l.id === (this.lista() || {}).id), l = this.datos[i + dir]; if(!l) return; this.actual = l.id; lsSet('ph3-lista', l.id); this.reordenar = false; this.pintar(); } });
    this.lsCargar();
    setInterval(() => this.vigilar(), 1500);
  }
};
