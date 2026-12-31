/* PorHacer3 · «Lo mío»: Agenda, Tickets y Sitios (y dónde se guardan las Listas)
   Son tuyos, como las listas sencillas: no pertenecen a ningún tablero.
   En Configuración → General eliges, para cada apartado, DÓNDE se guarda:
   - ☁️ En la nube (Firebase, en tu cuenta: usuarios/{uid}/agenda, tickets, sitios, fotos). Lo ves en todos tus aparatos.
       Sin sesión se guarda en el aparato y se sube a tu cuenta al entrar.
   - 📱 Solo en este aparato (IndexedDB). No sale del móvil u ordenador; para pasarlo a otro, exportar/importar.
   Siempre hay copia en el aparato para que funcione sin internet.
   Las fotos van aparte (colección «fotos»), aligeradas, y cada una sabe de qué apartado es (campo «de»). */

const Mio = {
  SECC: ['agenda', 'tickets', 'gastos', 'sitios'],
  COLS: ['agenda', 'tickets', 'gastos', 'sitios', 'fotos'],
  datos: { agenda:{}, tickets:{}, gastos:{}, sitios:{}, fotos:{} },
  uid: null, falla: false, _subs: [], _oyentes: {}, _listo: false, _clave: null,

  /* ---------- ¿Dónde se guarda cada apartado? ---------- */
  donde(sec){
    const v = lsGet('ph3-donde-' + sec);
    if(sec === 'gastos' && !v) return lsGet('ph3-donde-tickets') === 'aparato' ? 'aparato' : 'nube';   // al principio, Gastos va donde iban los Tickets
    return v === 'aparato' ? 'aparato' : 'nube'; },
  enNube(sec){ return this.donde(sec) === 'nube' && !!this.uid && !this.falla; },
  // dueño de los datos en el almacén del aparato: «aparato» (elegido), el uid (copia de la nube) o «local» (sin sesión, se subirá)
  duenoDe(sec){ return this.donde(sec) === 'aparato' ? 'aparato' : (this.uid || 'local'); },
  secDeFoto(f){ return (f && this.SECC.includes(f.de)) ? f.de : 'agenda'; },
  get modo(){ return this.SECC.some(s => this.enNube(s)) ? 'nube' : 'local'; },

  /* ---------- Almacén del aparato (IndexedDB) ---------- */
  _db: null,
  idb(){
    if(this._db) return this._db;
    this._db = new Promise((ok, mal) => {
      const r = indexedDB.open('PorHacer3-mio', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('d'); r.result.createObjectStore('pend'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
    });
    return this._db;
  },
  async tx(store, modo, fn){
    const db = await this.idb();
    return new Promise((ok, mal) => {
      const t = db.transaction(store, modo), st = t.objectStore(store); let out;
      const r = fn(st); if(r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => ok(out); t.onerror = () => mal(t.error); t.onabort = () => mal(t.error);
    });
  },
  async leerRango(pre){
    const r = IDBKeyRange.bound(pre, pre + '￿');
    const vals = await this.tx('d', 'readonly', st => st.getAll(r)).catch(() => []);
    const ks = await this.tx('d', 'readonly', st => st.getAllKeys(r)).catch(() => []);
    return (ks || []).map((k, i) => ({ k, id:k.split('|')[2], v:vals[i] }));
  },
  async cargarAparato(){
    // V20.10: si el aparato «olvidó» que un apartado se guarda AQUÍ, pero aquí están sus datos, se vuelve a apuntar (no se mueve ni se borra nada)
    for(const sec of this.SECC){ try{
      if(this.donde(sec) !== 'aparato' && !lsGet('ph3-nube-elegida-' + sec) && (await this.leerRango('aparato|' + sec + '|')).length && !(await this.leerRango((this.uid || 'local') + '|' + sec + '|')).length){
        lsSet('ph3-donde-' + sec, 'aparato'); console.warn('mio: ' + sec + ' vuelve a «este aparato» (sus datos están aquí)'); } }catch(e){ console.warn(e); } }
    this.COLS.forEach(c => this.datos[c] = {});
    for(const sec of this.SECC) for(const x of await this.leerRango(this.duenoDe(sec) + '|' + sec + '|')) this.datos[sec][x.id] = x.v;
    // fotos de todos los dueños que tocan; cada una se queda si su apartado se guarda en ese dueño
    const duenos = [...new Set(this.SECC.map(s => this.duenoDe(s)))];
    for(const d of duenos) for(const x of await this.leerRango(d + '|fotos|')) if(this.duenoDe(this.secDeFoto(x.v)) === d) this.datos.fotos[x.id] = x.v;
  },
  guardarAparato(dueno, col, id, obj){ const k = dueno + '|' + col + '|' + id; return this.tx('d', 'readwrite', st => obj == null ? st.delete(k) : st.put(obj, k)).catch(e => console.warn('mio idb', e)); },
  async vaciarDueno(d){
    const pre = d + '|';
    await this.tx('d', 'readwrite', st => st.delete(IDBKeyRange.bound(pre, pre + '￿'))).catch(() => {});
  },

  /* ---------- Nube ---------- */
  ref(col){ return Nube.db.collection('usuarios').doc(this.uid).collection(col); },
  usuario(){ return (typeof Nube !== 'undefined' && Nube.user && Nube.user.emailVerified !== false) ? Nube.user.uid : null; },
  async vigilar(forzar){
    const u = this.usuario(), clave = u + '|' + this.SECC.map(s => this.donde(s)).join(',');
    if(this._listo && clave === this._clave && !forzar) return;
    if(this._ocupado) return; this._ocupado = true;
    try{
      const antes = this.uid;
      this._listo = true; this._clave = clave;
      this._subs.forEach(f => { try{ f(); }catch(e){} }); this._subs = [];
      if(antes && antes !== u) await this.vaciarDueno(antes);      // al salir de la cuenta no queda nada de la nube en el aparato
      this.uid = u; this.falla = false;
      await this.cargarAparato(); this.avisar();
      if(!u) return;
      // lo que hubiera en el aparato sin cuenta (de los apartados «en la nube») se sube una sola vez a tu cuenta
      const nube = this.SECC.filter(s => this.donde(s) === 'nube');
      if(nube.length && !lsGet('ph3-mio-subido-' + u)){
        try{
          for(const sec of nube) for(const x of await this.leerRango('local|' + sec + '|')){ await this.ref(sec).doc(x.id).set(limpioFS(x.v)); }
          for(const x of await this.leerRango('local|fotos|')) if(nube.includes(this.secDeFoto(x.v))) await this.ref('fotos').doc(x.id).set(limpioFS(x.v));
          await this.vaciarDueno('local');
          lsSet('ph3-mio-subido-' + u, '1');
        }catch(e){ console.warn('mio subir', e); }
      }
      if(!nube.length) return;
      // V19.6: lo que se borró a propósito (en cualquier aparato) queda apuntado en la nube («borrados»)
      this._lapidas = new Set();
      try{ (await this.ref('borrados').get()).docs.forEach(d => this._lapidas.add(d.id)); }catch(e){ console.warn('mio borrados', e); }
      this._resubidos = this._resubidos || new Set();
      [...nube, 'fotos'].forEach(col => {
        const mia = col === 'fotos' ? (v => nube.includes(this.secDeFoto(v))) : (() => true);
        this._subs.push(this.ref(col).onSnapshot(snap => {
          snap.docChanges().forEach(ch => {
            const id = ch.doc.id;
            if(ch.type === 'removed'){ const v0 = this.datos[col][id]; if(v0 && mia(v0)) this.quitadoEnNube(u, col, id, v0); }
            else { const v = ch.doc.data(); if(!mia(v)) return; this.datos[col][id] = v; this.guardarAparato(u, col, id, v); }
          });
          // V19.6 · Lo que está en el aparato y NO en la nube ya no se borra sin más (así se perdieron Sitios):
          // si se borró a propósito (apuntado en «borrados») se quita; si no, se vuelve a subir a la nube.
          if(!(snap.metadata && snap.metadata.fromCache)){ (this._servidor = this._servidor || {})[col] = true; const ids = new Set(snap.docs.map(d => d.id));
            Object.keys(this.datos[col]).forEach(id => { const v = this.datos[col][id]; if(ids.has(id) || !mia(v)) return;
              if(this._lapidas.has(col + '__' + id)){ delete this.datos[col][id]; this.guardarAparato(u, col, id, null); return; }
              const k = col + '__' + id; if(this._resubidos.has(k)) return; this._resubidos.add(k);
              console.warn('mio: se vuelve a subir lo que faltaba en la nube', col, id);
              this.ref(col).doc(id).set(limpioFS(v)).catch(e => console.warn('mio resubir', e)); }); }
          this.avisar(col);
        }, e => this.falloNube(e)));
      });
    } finally { this._ocupado = false; }
  },
  // V19.6 · Algo ha desaparecido de la nube: solo se quita del aparato si alguien lo borró a propósito
  async quitadoEnNube(u, col, id, v){
    const k = col + '__' + id;
    let borrado = this._lapidas && this._lapidas.has(k);
    if(!borrado){ try{ borrado = (await this.ref('borrados').doc(k).get()).exists; if(borrado) this._lapidas.add(k); }catch(e){ borrado = false; } }
    if(borrado){ if(this.datos[col][id]){ delete this.datos[col][id]; this.guardarAparato(u, col, id, null); this.avisar(col); } return; }
    this._resubidos = this._resubidos || new Set(); if(this._resubidos.has(k)) return; this._resubidos.add(k);
    console.warn('mio: ha desaparecido de la nube sin borrarlo; se vuelve a subir', col, id);
    this.ref(col).doc(id).set(limpioFS(v)).catch(e => console.warn('mio resubir', e));
  },
  falloNube(e){
    console.warn('mio', e);
    if(this.falla) return;
    this.falla = true;
    this._subs.forEach(f => { try{ f(); }catch(_){} }); this._subs = [];
    // V20.9: al cerrar la sesión la nube contesta «sin permiso»: no es un fallo de las reglas, no se avisa
    const uid = this.uid;
    if(e && e.code === 'permission-denied' && !this._avisado) setTimeout(() => {
      if(this._avisado || !uid || typeof Nube === 'undefined' || !Nube.user || Nube.user.uid !== uid) return; this._avisado = true;
      if(!(typeof Aparatos !== 'undefined' && Aparatos.esAdmin())) return;   // V20.10: los avisos técnicos, solo a la administradora
      popAviso('Guardado en este aparato', 'La nube no deja guardar la Agenda, los Tickets y los Sitios en tu cuenta (falta la regla de «usuarios» en Firebase). Mientras tanto se guardan en este aparato.'); }, 2000);
  },

  /* ---------- Leer y escribir ---------- */
  todos(col){ return Object.values(this.datos[col] || {}); },
  uno(col, id){ return (this.datos[col] || {})[id] || null; },
  secDe(col, obj){ return col === 'fotos' ? this.secDeFoto(obj) : col; },
  async poner(col, id, obj){
    obj = limpioFS(obj);
    const sec = this.secDe(col, obj);
    this.datos[col][id] = obj; this.avisar(col);
    await this.guardarAparato(this.duenoDe(sec), col, id, obj);
    if(this.enNube(sec)){
      this.ref(col).doc(id).set(obj).catch(e => { console.warn(e); toast(e && /exceeds|too large|size/i.test(e.message || '') ? '⚠️ Es demasiado grande para la nube: queda guardado en este aparato' : '⚠️ No se ha podido subir a la nube: queda guardado en este aparato y se subirá luego'); });
      const k = col + '__' + id; if(this._lapidas && this._lapidas.has(k)){ this._lapidas.delete(k); this.ref('borrados').doc(k).delete().catch(() => {}); }
    }
  },
  async quitar(col, id){
    const viejo = this.datos[col][id], sec = this.secDe(col, viejo);
    delete this.datos[col][id]; this.avisar(col);
    await this.guardarAparato(this.duenoDe(sec), col, id, null);
    if(this.enNube(sec)){
      const k = col + '__' + id; (this._lapidas = this._lapidas || new Set()).add(k);
      this.ref('borrados').doc(k).set({ col, id, t:Date.now() }).catch(() => {});
      this.ref(col).doc(id).delete().catch(e => console.warn(e));
    }
  },
  // fotos: se guardan aparte, con el apartado al que pertenecen; devuelve el id
  async ponerFoto(img, id, de){ id = id || nuevoId('f'); await this.poner('fotos', id, { img, t:Date.now(), de:de || 'agenda' }); return id; },
  foto(id){ const f = this.uno('fotos', id); return f ? f.img : ''; },
  async quitarFotos(ids){ for(const id of (ids || [])) if(id && this.datos.fotos[id]) await this.quitar('fotos', id); },

  // quién quiere enterarse de cambios (para volver a pintar)
  al(col, fn){ (this._oyentes[col] = this._oyentes[col] || []).push(fn); },
  avisar(col){
    clearTimeout(this._tAv); const cols = col ? [col] : this.COLS;
    this._pendAv = [...new Set([...(this._pendAv || []), ...cols])];
    this._tAv = setTimeout(() => { const c = this._pendAv; this._pendAv = []; c.forEach(k => (this._oyentes[k] || []).forEach(f => { try{ f(); }catch(e){ console.warn(e); } })); }, 30);
  },

  /* ---------- Cambiar dónde se guarda un apartado ---------- */
  // sec: agenda | tickets | sitios | listas · a: 'nube' | 'aparato' · borrarNube: al pasar al aparato, quitarlo también de la nube
  async cambiarDonde(sec, a, borrarNube){
    if(sec === 'listas') return this.cambiarDondeListas(a, borrarNube);
    if(this.donde(sec) === a) return;
    const docs = this.todos(sec), fotos = this.todos('fotos').filter(f => this.secDeFoto(f) === sec);
    const idsF = Object.keys(this.datos.fotos).filter(id => this.secDeFoto(this.datos.fotos[id]) === sec);
    const viejoDueno = this.duenoDe(sec), estabaEnNube = this.enNube(sec);
    if(a === 'aparato'){
      for(const d of docs) await this.guardarAparato('aparato', sec, d.id, d);
      for(const id of idsF) await this.guardarAparato('aparato', 'fotos', id, this.datos.fotos[id]);
      if(viejoDueno !== 'aparato'){ for(const d of docs) await this.guardarAparato(viejoDueno, sec, d.id, null); for(const id of idsF) await this.guardarAparato(viejoDueno, 'fotos', id, null); }
      if(estabaEnNube && borrarNube){ for(const d of docs) await this.ref(sec).doc(d.id).delete().catch(() => {}); for(const id of idsF) await this.ref('fotos').doc(id).delete().catch(() => {}); }
      lsSet('ph3-donde-' + sec, 'aparato'); lsSet('ph3-nube-elegida-' + sec, null);
    } else {
      lsSet('ph3-donde-' + sec, sec === 'gastos' ? 'nube' : null); lsSet('ph3-nube-elegida-' + sec, '1');
      const nuevo = this.duenoDe(sec), subir = !!this.uid && !this.falla;
      // V20.16 · Gastos: al juntar, lo que en la nube es más nuevo se queda; y la contraseña (gx__cifra) de la nube manda
      let yaNube = null;
      if(subir && sec === 'gastos'){ try{ yaNube = new Map((await this.nubeDe(sec)).map(x => [x.id, x])); }catch(e){ yaNube = null; } }
      for(const d of docs){
        const n = yaNube && yaNube.get(d.id);
        if(n && (d.id === 'gx__cifra' || (n.cambiado || 0) > (d.cambiado || 0))){ await this.guardarAparato(nuevo, sec, d.id, n); continue; }
        await this.guardarAparato(nuevo, sec, d.id, d); if(subir) await this.ref(sec).doc(d.id).set(limpioFS(d)); }
      for(const id of idsF){ const f = this.datos.fotos[id]; await this.guardarAparato(nuevo, 'fotos', id, f); if(subir) await this.ref('fotos').doc(id).set(limpioFS(f)); }
      for(const d of docs) await this.guardarAparato('aparato', sec, d.id, null);
      for(const id of idsF) await this.guardarAparato('aparato', 'fotos', id, null);
    }
    await this.vigilar(true);
    return { docs:docs.length, fotos:fotos.length };
  },
  /* V20.11 · Pasar a la nube cuando la nube YA tiene cosas de otro aparato */
  async nubeDe(sec){ return (await this.ref(sec).get()).docs.map(d => d.data()); },
  // «La de la nube»: lo de este aparato deja de verse aquí (antes se ha guardado una copia). Las fotos se quedan.
  async usarNube(sec){
    for(const x of await this.leerRango('aparato|' + sec + '|')) await this.guardarAparato('aparato', sec, x.id, null);
    lsSet('ph3-donde-' + sec, sec === 'gastos' ? 'nube' : null); lsSet('ph3-nube-elegida-' + sec, '1');
    await this.vigilar(true);
  },
  // «La de este aparato»: se quita de la nube lo que no está aquí (apuntado como borrado, para que otro aparato no lo vuelva a subir)
  async vaciarNubeDe(sec, quedan){
    for(const d of (await this.ref(sec).get()).docs){ if(quedan.has(d.id)) continue; const k = sec + '__' + d.id;
      await this.ref('borrados').doc(k).set({ col:sec, id:d.id, t:Date.now() }).catch(() => {}); await d.ref.delete().catch(() => {}); }
  },
  async cambiarDondeListas(a, borrarNube){
    if(typeof Listas === 'undefined') return;
    if(Listas.donde() === a) return;
    const datos = JSON.parse(JSON.stringify(Listas.datos)), fondos = { ...Listas.fondos }, estabaNube = Listas.modo === 'nube';
    const R = n => Nube.db.collection('usuarios').doc(this.uid).collection(n);
    if(a === 'aparato'){
      try{ localStorage.setItem('ph3-listas-aparato', JSON.stringify({ datos, fondos })); }catch(e){ throw new Error('No caben las imágenes de fondo de las listas en este aparato'); }
      if(estabaNube && borrarNube){ for(const l of datos) await R('listas').doc(l.id).delete().catch(() => {}); for(const id of Object.keys(fondos)) await R('fondos').doc(id).delete().catch(() => {}); }
      lsSet('ph3-donde-listas', 'aparato');
    } else {
      lsSet('ph3-donde-listas', null);
      if(this.uid){ for(const l of datos) await R('listas').doc(l.id).set(limpioFS(l)).catch(() => {});
        for(const [id, img] of Object.entries(fondos)) await R('fondos').doc(id).set({ img }).catch(() => {}); lsSet('ph3-listas-subidas-' + this.uid, '1'); }
      else { try{ localStorage.setItem('ph3-listas', JSON.stringify({ datos, fondos })); }catch(e){} }
      lsSet('ph3-listas-aparato', null);
    }
    Listas._iniciado = false; Listas.vigilar();
    return { docs:datos.length };
  },

  /* ---------- Copia: exportar e importar ---------- */
  async exportar(que){
    const out = { app:'PorHacer3', tipo:'copia-mia', fecha:new Date().toISOString(), version:VERSION };
    const fotosUsadas = new Set();
    const usa = ids => (ids || []).forEach(i => i && fotosUsadas.add(i));
    if(que.agenda){ out.agenda = this.todos('agenda'); out.agenda.forEach(d => (d.items || []).forEach(it => usa(it.fotos))); }
    if(que.tickets){ out.tickets = this.todos('tickets'); out.tickets.forEach(t => usa([t.foto, t.fotoProd, ...(t.fotos || [])])); }
    if(que.gastos){ out.gastos = this.todos('gastos'); out.gastos.forEach(t => usa(t.fotos)); }
    if(que.sitios){ out.sitios = this.todos('sitios'); out.sitios.forEach(s => { usa(s.fotos); usa([s.fotoCasa]); Object.values(s.cosas || {}).forEach(c => usa(c.fotos)); }); }
    if(que.listas && typeof Listas !== 'undefined'){ out.listas = Listas.datos; out.fondos = Listas.fondos; }
    if(fotosUsadas.size){ out.fotos = {}; fotosUsadas.forEach(id => { const f = this.uno('fotos', id); if(f) out.fotos[id] = f; }); }
    return out;
  },
  // Tickets de la app HOME (copia «hogar-copia-….json»): se pasan a los tickets de PorHacer3 sin repetir
  async desdeHome(obj, avance){
    const lista = (obj && Array.isArray(obj.tickets)) ? obj.tickets.filter(t => t && t.id) : [];
    const lig = async (src, max, q) => { if(!src) return null; try{ const b = await (await fetch(src)).blob(); return await aligerarImg(b, max, q); }catch(e){ return src; } };
    let n = 0, ya = 0;
    for(const t of lista){
      const id = 'home_' + t.id;
      if(this.uno('tickets', id)){ ya++; continue; }
      const foto = t.photo ? await this.ponerFoto(await lig(t.photo, 1400, .78), 'fh_' + t.id, 'tickets') : null;
      const fotoProd = t.prodPhoto ? await this.ponerFoto(await lig(t.prodPhoto, 1280, .75), 'fhp_' + t.id, 'tickets') : null;
      const fecha = /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? t.date : hoyIso();
      await this.poner('tickets', id, { id, fecha, titulo:(t.title || '').trim(), importe:(typeof t.amount === 'number' && !isNaN(t.amount)) ? t.amount : null,
        foto, mini:t.thumb || null, fotoProd, miniProd:t.prodThumb || null, creado:t.created || Date.now(), cambiado:Date.now(), deHome:true });
      n++; avance && avance(n + ya, lista.length);
    }
    return { nuevos:n, ya, total:lista.length };
  },
  // Cuenta lo que trae una copia de HOME (para preguntar antes)
  resumenHome(obj){
    const casas = Array.isArray(obj && obj.houses) ? obj.houses.filter(h => h && h.id) : [];
    const rooms = Object.values((obj && obj.rooms) || {}).filter(r => r && r.houseId);
    const cosas = rooms.reduce((n, r) => n + Object.keys(r.tasks || {}).length, 0);
    return { casas:casas.length, sitios:rooms.length, cosas, tickets:Array.isArray(obj && obj.tickets) ? obj.tickets.length : 0 };
  },
  // Casas, sitios y cosas de HOME → Sitios de PorHacer3 (con sus fotos). Lo que ya se pasó antes no se repite.
  async sitiosDesdeHome(obj, avance){
    const fotosH = (obj && obj.photos) || {}, ph = k => fotosH[k] || null;
    const lig = async src => { if(!src || !String(src).startsWith('data:')) return null; try{ const b = await (await fetch(src)).blob(); return await aligerarImg(b, 1280, .74); }catch(e){ return src; } };
    const nm = s => norm(String(s || '')).replace(/[^a-z0-9]/g, '');
    const casasYa = this.todos('sitios').filter(x => x.tipo === 'casa');
    const casaId = {};   // id de HOME → id en PorHacer3
    let nCasas = 0, nSitios = 0, nCosas = 0, ya = 0, paso = 0;
    const houses = Array.isArray(obj.houses) ? obj.houses.filter(h => h && h.id) : [];
    const rooms = Object.entries(obj.rooms || {}).filter(([, r]) => r && r.houseId);
    const total = houses.length + rooms.length;
    for(const h of houses){
      const id = 'home_' + h.id, mismo = casasYa.find(c => c.id === id || nm(c.nombre) === nm(h.name));
      if(mismo){ casaId[h.id] = mismo.id; ya++; avance && avance(++paso, total); continue; }
      const c = { id, tipo:'casa', nombre:String(h.name || 'Casa').toUpperCase(), emoji:h.emoji || '🏠', img:h.iconImage || null, color:(h.color && PALETTES[h.color]) ? h.color : 'verde',
        orden:casasYa.length + nCasas, creada:Date.now(), deHome:true };
      if(h.btnSitio) c.bSitio = h.btnSitio; if(h.btnCosa) c.bCosa = h.btnCosa;
      const portada = await lig(ph('ph_house_' + h.id)); if(portada) c.fotoCasa = await this.ponerFoto(portada, 'fhc_' + h.id, 'sitios');
      await this.poner('sitios', id, c); casaId[h.id] = id; nCasas++; avance && avance(++paso, total);
    }
    for(const [rid, r] of rooms){
      const id = 'home_' + rid, casa = casaId[r.houseId] || ('home_' + r.houseId);
      if(this.uno('sitios', id)){ ya++; avance && avance(++paso, total); continue; }
      const cosas = {};
      for(const [tid, t] of Object.entries(r.tasks || {})){
        const ids = [...(Array.isArray(t.photoIds) ? t.photoIds : []), ...(t.photoId ? [t.photoId] : [])].filter((v, i, a) => v && a.indexOf(v) === i);
        const fotos = []; for(const pid of ids){ const src = await lig(ph('ph_task_' + pid)); if(src) fotos.push(await this.ponerFoto(src, 'fht_' + pid, 'sitios')); }
        cosas[tid] = { texto:String(t.text || '').trim(), fotos, orden:t.order || 0, creada:Date.now() }; nCosas++;
      }
      let adj = []; try{ adj = JSON.parse(ph('ph_list_' + rid) || '[]'); }catch(e){}
      const fotos = []; for(const pid of adj){ const src = await lig(ph('ph_attach_' + pid)); if(src) fotos.push(await this.ponerFoto(src, 'fha_' + pid, 'sitios')); }
      await this.poner('sitios', id, { id, tipo:'sitio', casa, padre:r.parentId ? 'home_' + r.parentId : null, nombre:String(r.name || 'Sitio'), emoji:r.emoji || '📦', img:r.iconImage || null,
        orden:r.order || 0, cosas, fotos, creado:Date.now(), deHome:true });
      nSitios++; avance && avance(++paso, total);
    }
    return { casas:nCasas, sitios:nSitios, cosas:nCosas, ya };
  },
  async importar(obj, modo){       // modo: 'juntar' (añade y actualiza) o 'cambiar' (borra lo de antes)
    if(!obj || obj.tipo !== 'copia-mia') throw new Error('No es una copia de PorHacer3');
    for(const col of ['agenda', 'tickets', 'gastos', 'sitios']){
      if(!obj[col]) continue;
      if(modo === 'cambiar') for(const id of Object.keys(this.datos[col])) await this.quitar(col, id);
      for(const d of obj[col]) if(d && d.id) await this.poner(col, d.id, d);
    }
    const deFoto = {};
    (obj.agenda || []).forEach(d => (d.items || []).forEach(it => (it.fotos || []).forEach(f => deFoto[f] = 'agenda')));
    (obj.tickets || []).forEach(t => [t.foto, t.fotoProd].forEach(f => { if(f) deFoto[f] = 'tickets'; }));
    (obj.gastos || []).forEach(t => (t.fotos || []).forEach(f => { if(f) deFoto[f] = 'gastos'; }));
    (obj.sitios || []).forEach(x => [...(x.fotos || []), x.fotoCasa, ...Object.values(x.cosas || {}).flatMap(c => c.fotos || [])].forEach(f => { if(f) deFoto[f] = 'sitios'; }));
    for(const [id, f] of Object.entries(obj.fotos || {})) await this.poner('fotos', id, { ...f, de:f.de || deFoto[id] || 'agenda' });
    let nl = 0;
    if(obj.listas && typeof Listas !== 'undefined'){
      for(const l of obj.listas){ if(!l || !l.id) continue; nl++;
        const i = Listas.datos.findIndex(x => x.id === l.id); if(i >= 0) Listas.datos[i] = l; else Listas.datos.push(l);
        if(Listas.modo === 'nube') await Listas.ref('listas').doc(l.id).set(limpioFS(l)).catch(() => {}); }
      for(const [id, img] of Object.entries(obj.fondos || {})){ Listas.fondos[id] = img; if(Listas.modo === 'nube') await Listas.ref('fondos').doc(id).set({ img }).catch(() => {}); }
      if(Listas.modo !== 'nube') Listas.lsGuardar();
      Listas.pintar && Listas.pintar();
    }
    if(typeof Gastos !== 'undefined') setTimeout(() => Gastos.migrar(), 300);
    return { agenda:(obj.agenda || []).length, tickets:(obj.tickets || []).length, sitios:(obj.sitios || []).length, listas:nl };
  },

  iniciar(){
    this.vigilar();
    setInterval(() => this.vigilar(), 1500);
  }
};

/* ---------- Ayudas comunes para fotos ---------- */
// Aligera una imagen: lado mayor «max» px, calidad «q». Devuelve dataURL JPEG.
function aligerarImg(file, max, q){
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let d = c.toDataURL('image/jpeg', q);
      while(d.length > 900000 && q > 0.35){ q -= 0.1; d = c.toDataURL('image/jpeg', q); }   // que quepa en la nube
      ok(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('img')); };
    img.src = url;
  });
}
// Abre la cámara o la galería. Devuelve la lista de archivos elegidos.
function elegirFotos(camara, varias){
  return new Promise(ok => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if(varias) i.multiple = true;
    if(camara) i.setAttribute('capture', 'environment');
    i.style.display = 'none'; document.body.appendChild(i);
    let hecho = false; const fin = v => { if(hecho) return; hecho = true; i.remove(); ok(v); };
    i.onchange = () => fin([...i.files]);
    // Si se cancela: el aviso «cancel» del navegador. (Antes se miraba al volver a la app, pero en Chrome del iPhone
    // la foto de la cámara llega más tarde y se perdía.)
    i.addEventListener('cancel', () => fin([]));
    setTimeout(() => { if(!hecho && !(i.files && i.files.length)) i.remove(); }, 600000);
    i.click();
  });
}
// Ver una foto en grande: con dos dedos se hace grande o pequeña, con un dedo se mueve,
// dos toques seguidos amplían o vuelven al tamaño normal. Y se puede guardar en el aparato.
function verFotoGrande(src, nombre){
  if(!src) return;
  const v = document.createElement('div'); v.className = 'mio-foto-velo vfg';
  v.innerHTML = `<div class="vfg-zona"><img src="${src}" alt="" draggable="false"></div>
    <div class="vfg-barra"><button class="vfg-b" data-g aria-label="Guardar la foto">⬇️ Guardar</button><button class="vfg-b" data-menos aria-label="Más pequeña">－</button><button class="vfg-b" data-mas aria-label="Más grande">＋</button><button class="vfg-b vfg-x" data-x aria-label="Cerrar">✕</button></div>
    <p class="vfg-pista">🤏 Con dos dedos, más grande o más pequeña · dos toques: ampliar</p>`;
  document.body.appendChild(v);
  const zona = $('.vfg-zona', v), img = $('img', v);
  let k = 1, tx = 0, ty = 0;
  const pon = (anim) => { img.style.transition = anim ? 'transform .2s' : 'none'; img.style.transform = `translate(${tx}px,${ty}px) scale(${k})`; v.classList.toggle('ampliada', k > 1.02); };
  const limitar = () => { const r = zona.getBoundingClientRect(), w = img.offsetWidth * k, h = img.offsetHeight * k;
    const mx = Math.max(0, (w - r.width) / 2), my = Math.max(0, (h - r.height) / 2); tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); };
  // ampliar hacia un punto (cx, cy relativos al centro de la zona)
  const zoomA = (nk, cx, cy, anim) => { nk = Math.max(1, Math.min(6, nk)); tx = cx - (cx - tx) * nk / k; ty = cy - (cy - ty) * nk / k; k = nk; if(k <= 1.01){ k = 1; tx = ty = 0; } limitar(); pon(anim); };
  const centro = (x, y) => { const r = zona.getBoundingClientRect(); return [x - r.left - r.width / 2, y - r.top - r.height / 2]; };
  const P = new Map(); let ini = null, ultToque = 0, movio = false;
  zona.addEventListener('pointerdown', e => { e.preventDefault(); try{ zona.setPointerCapture(e.pointerId); }catch(_){} P.set(e.pointerId, { x:e.clientX, y:e.clientY }); movio = false;
    const ps = [...P.values()];
    if(ps.length === 2){ const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y); ini = { d, k, tx, ty, c:centro((ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2) }; }
    else ini = { x:e.clientX, y:e.clientY, tx, ty }; });
  zona.addEventListener('pointermove', e => { if(!P.has(e.pointerId) || !ini) return; P.set(e.pointerId, { x:e.clientX, y:e.clientY }); const ps = [...P.values()];
    if(ps.length >= 2 && ini.d){ const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), c = centro((ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2);
      const nk = Math.max(1, Math.min(6, ini.k * d / Math.max(10, ini.d)));
      tx = c[0] - (ini.c[0] - ini.tx) * nk / ini.k; ty = c[1] - (ini.c[1] - ini.ty) * nk / ini.k; k = nk; limitar(); pon(false); movio = true; }
    else if(ps.length === 1 && ini.x != null){ const dx = e.clientX - ini.x, dy = e.clientY - ini.y; if(Math.hypot(dx, dy) > 6) movio = true; if(k > 1){ tx = ini.tx + dx; ty = ini.ty + dy; limitar(); pon(false); } } });
  const suelta = e => { P.delete(e.pointerId);
    if(P.size === 1){ const q = [...P.values()][0]; ini = { x:q.x, y:q.y, tx, ty }; return; }
    if(P.size) return; ini = null; if(k <= 1.01){ k = 1; tx = ty = 0; pon(true); }
    if(!movio && e.type === 'pointerup'){ const n = Date.now(); if(n - ultToque < 320){ const [cx, cy] = centro(e.clientX, e.clientY); zoomA(k > 1.5 ? 1 : 2.6, cx, cy, true); ultToque = 0; } else ultToque = n; } };
  zona.addEventListener('pointerup', suelta); zona.addEventListener('pointercancel', suelta);
  zona.addEventListener('wheel', e => { e.preventDefault(); const [cx, cy] = centro(e.clientX, e.clientY); zoomA(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), cx, cy, false); }, { passive:false });
  const cerrarV = () => { v.remove(); document.removeEventListener('keydown', tecla); };
  const tecla = e => { if(e.key === 'Escape') cerrarV(); };
  document.addEventListener('keydown', tecla);
  v.addEventListener('click', async e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation();
    if('x' in b.dataset) cerrarV();
    else if('mas' in b.dataset) zoomA(k * 1.5, 0, 0, true);
    else if('menos' in b.dataset) zoomA(k / 1.5, 0, 0, true);
    else if('g' in b.dataset) guardarFoto(src, nombre); });
}
// Guardar una foto en el aparato (en el iPhone sale «Guardar imagen»)
async function guardarFoto(src, nombre){
  try{
    const blob = await (await fetch(src)).blob(), ext = /png/.test(blob.type) ? 'png' : 'jpg';
    const nom = (String(nombre || 'foto').replace(/[\\/:*?"<>|]/g, '').trim() || 'foto') + '.' + ext;
    const f = new File([blob], nom, { type:blob.type || 'image/jpeg' });
    if(navigator.canShare && navigator.canShare({ files:[f] }) && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)))){
      try{ await navigator.share({ files:[f] }); }catch(e){} return; }
    descargar(blob, nom); toast('⬇️ Foto guardada');
  }catch(e){ console.warn(e); toast('⚠️ No se ha podido guardar la foto'); }
}
// Filas que se borran deslizándolas a la IZQUIERDA (sale rojo con «Eliminar»).
// html de cada fila: <div class="desl-fila" data-id="…"><div class="desl-del"><span>🗑 Eliminar</span></div><button class="desl-cara …">…</button></div>
function deslizarBorrar(cont, alBorrar, op){
  op = op || {};   // op.alDerecha(id, fila): deslizar hacia la derecha (p. ej. mover). Hace falta un .desl-der en la fila
  let D = null; const UMBRAL = 100, UMBRAL2 = 190;   // op.alDerechaLejos(id, fila): deslizar MÁS a la derecha
  cont.addEventListener('pointerdown', e => { const cara = e.target.closest('.desl-cara'); if(!cara || e.button > 0 || e.target.closest('textarea,input,select,label') || cara.closest('.ed')) return; D = { cara, fila:cara.closest('.desl-fila'), x:e.clientX, y:e.clientY, dx:0, mov:false, id:e.pointerId }; });
  cont.addEventListener('pointermove', e => {
    if(!D || e.pointerId !== D.id) return;
    if(D.fila.classList.contains('vert')){ D = null; return; }   // V20.24: ya se está deslizando hacia arriba o abajo
    const der = op.alDerecha && D.fila.querySelector('.desl-der'), rdx = e.clientX - D.x, dx = der ? rdx : Math.min(0, rdx), dy = e.clientY - D.y;
    if(!D.mov){ if(Math.abs(rdx) < 8) return; if(Math.abs(dy) > Math.abs(rdx)){ D = null; return; } D.mov = true; try{ D.cara.setPointerCapture(e.pointerId); }catch(_){} D.fila.classList.add('desliza'); }
    D.dx = dx; D.cara.style.transform = `translateX(${dx}px)`; D.fila.classList.toggle('dir-der', dx > 0); D.fila.classList.toggle('listo', Math.abs(dx) > UMBRAL);
    if(op.alDerechaLejos) D.fila.classList.toggle('lejos', dx > UMBRAL2);   // V28: deslizar más a la derecha = otra acción
  });
  const suelta = () => {
    if(!D) return; const d = D; D = null; if(!d.mov) return;
    cont._sinClick = Date.now();
    if(d.dx < -UMBRAL){
      d.cara.style.transition = 'transform .2s'; d.cara.style.transform = 'translateX(-110%)';
      setTimeout(() => { d.fila.style.transition = 'height .2s, opacity .2s, margin .2s'; d.fila.style.height = d.fila.offsetHeight + 'px';
        requestAnimationFrame(() => { d.fila.style.height = '0'; d.fila.style.opacity = '0'; d.fila.style.marginTop = '0'; });
        setTimeout(() => d.fila.remove(), 230); alBorrar(d.fila.dataset.id, d.fila); }, 180);
      return;
    }
    const lejos = d.dx > UMBRAL2 && op.alDerechaLejos, aDer = !lejos && d.dx > UMBRAL && op.alDerecha;
    d.cara.style.transition = 'transform .25s'; d.cara.style.transform = '';
    setTimeout(() => { d.fila.classList.remove('desliza', 'listo', 'dir-der', 'lejos'); d.cara.style.transition = ''; }, 260);
    if(lejos) setTimeout(() => op.alDerechaLejos(d.fila.dataset.id, d.fila), 120);
    else if(aDer) setTimeout(() => op.alDerecha(d.fila.dataset.id, d.fila), 120);
  };
  cont.addEventListener('pointerup', suelta); cont.addEventListener('pointercancel', suelta);
  // después de deslizar no cuenta como «tocar»
  cont.addEventListener('click', e => { if(Date.now() - (cont._sinClick || 0) < 400){ e.stopPropagation(); e.preventDefault(); } }, true);
}
/* V20.24 · Deslizar una fila hacia ABAJO o hacia ARRIBA (Sitios: seleccionar / color). La fila necesita .desl-aba y .desl-arr.
   Con el dedo no puede chocar con desplazar la lista: si la lista cabe entera, vale desde cualquier punto de la fila;
   si es larga, se empieza desde el cuadradito de la izquierda o dejando el dedo quieto un momento. Con el ratón, siempre. */
function deslizarVertical(cont, op){
  let V = null; const UMBRAL = 38, TOPE = 48;
  const nueva = (t, x, y) => { const cara = t.closest && t.closest('.desl-cara'); if(!cara || t.closest('.st-mas,textarea,input,select')) return null;
    const fila = cara.closest('.desl-fila'); if(!fila || !fila.querySelector('.desl-aba')) return null; return { cara, fila, x, y, dy:0, on:false, libre:false }; };
  // ¿se ven todas las filas a la vez? (entonces no hace falta desplazar la lista)
  const cabe = () => { const fs = cont.querySelectorAll('.desl-fila'), c = cont.getBoundingClientRect(); return !!fs.length && fs[0].getBoundingClientRect().top >= c.top - 2 && fs[fs.length - 1].getBoundingClientRect().bottom <= c.bottom + 2; };
  const mover = dy => { V.dy = dy; const d = Math.max(-TOPE, Math.min(TOPE, dy));
    V.cara.style.transform = `translateY(${d}px)`; V.fila.classList.add('vert'); V.fila.classList.toggle('abajo', dy > 0); V.fila.classList.toggle('arriba', dy < 0); V.fila.classList.toggle('vlisto', Math.abs(dy) > UMBRAL); };
  const soltar = cancela => { if(!V) return; const v = V; V = null; clearTimeout(v.tm); v.cara.classList.remove('agarrada'); if(!v.on) return;
    cont._sinClick = Date.now(); v.cara.style.transition = 'transform .18s'; v.cara.style.transform = '';
    setTimeout(() => { v.fila.classList.remove('vert', 'abajo', 'arriba', 'vlisto'); v.cara.style.transition = '';
      if(cancela || Math.abs(v.dy) <= UMBRAL) return; const id = v.fila.dataset.id; v.dy > 0 ? op.alAbajo(id, v.fila) : op.alArriba(id, v.fila); }, 180); };
  cont.addEventListener('touchstart', e => { if(e.touches.length > 1){ soltar(true); return; } const t = e.touches[0]; V = nueva(e.target, t.clientX, t.clientY); if(!V) return;
    V.libre = cabe() || !!e.target.closest('.st-thumb');
    if(!V.libre){ const v = V; v.tm = setTimeout(() => { if(V !== v) return; v.libre = true; v.cara.classList.add('agarrada'); try{ navigator.vibrate && navigator.vibrate(12); }catch(_){} }, 260); } }, { passive:true });
  cont.addEventListener('touchmove', e => { if(!V) return; const t = e.touches[0], dx = t.clientX - V.x, dy = t.clientY - V.y;
    if(!V.on){
      if(V.libre && Math.abs(dy) >= Math.abs(dx) && e.cancelable) e.preventDefault();
      if(Math.hypot(dx, dy) < 8) return;
      if(!V.libre || Math.abs(dx) > Math.abs(dy)){ soltar(true); return; }
      V.on = true; }
    if(e.cancelable) e.preventDefault(); mover(dy); }, { passive:false });
  cont.addEventListener('touchend', () => soltar(false)); cont.addEventListener('touchcancel', () => soltar(true));
  cont.addEventListener('pointerdown', e => { if(e.pointerType !== 'mouse' || e.button) return; V = nueva(e.target, e.clientX, e.clientY); if(V) V.raton = true; });
  addEventListener('pointermove', e => { if(!V || !V.raton || e.pointerType !== 'mouse') return; if(!e.buttons){ soltar(true); return; } const dx = e.clientX - V.x, dy = e.clientY - V.y;
    if(!V.on){ if(Math.hypot(dx, dy) < 8) return; if(Math.abs(dx) > Math.abs(dy)){ V = null; return; } V.on = true; } mover(dy); });
  addEventListener('pointerup', e => { if(V && V.raton && e.pointerType === 'mouse') soltar(false); });
}
const icIn = n => `<span class="ic-in">${icono(n)}</span>`;
const capital = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const MESES_C = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function fechaBonita(k, conAnio){ const d = deIso(k); return capital(d.toLocaleDateString('es-ES', conAnio ? { weekday:'long', day:'numeric', month:'long', year:'numeric' } : { weekday:'long', day:'numeric', month:'long' })); }
function fechaCortaB(k){ return capital(deIso(k).toLocaleDateString('es-ES', { weekday:'short', day:'numeric', month:'short' })); }

/* ---------- Hoja que sale desde abajo (menús) y popups propios ---------- */
function hojaMio(tit, html, clase){
  cerrarHojaMio();
  const v = document.createElement('div'); v.className = 'mio-velo'; v.id = 'mioVelo';
  v.innerHTML = `<div class="mio-hoja ${clase || ''}" role="dialog"><div class="mio-asa"></div>${tit ? `<h3>${tit}</h3>` : ''}<div class="mio-hoja-c">${html}</div></div>`;
  fueraVelo(v, () => cerrarHojaMio());
  document.body.appendChild(v); requestAnimationFrame(() => v.classList.add('mio-ver'));
  return v.querySelector('.mio-hoja');
}
function cerrarHojaMio(){ const v = $('#mioVelo'); if(v) v.remove(); }
// Ventana centrada (como los popups de HOME)
function popMio(html, clase){
  cerrarPopMio();
  const v = document.createElement('div'); v.className = 'mio-velo mio-velo-c'; v.id = 'mioPop';
  v.innerHTML = `<div class="mio-pop ${clase || ''}" role="dialog">${html}</div>`;
  fueraVelo(v, () => { if(v._alCerrar) v._alCerrar(); cerrarPopMio(); });
  document.body.appendChild(v); requestAnimationFrame(() => v.classList.add('mio-ver'));
  return v.querySelector('.mio-pop');
}
function cerrarPopMio(){ const v = $('#mioPop'); if(v) v.remove(); }
function confirmarMio(tit, txt, si){
  return new Promise(ok => {
    const p = popMio(`<h3 class="mp-h">${tit}</h3><p class="mp-p">${txt}</p><div class="mp-fila"><button class="mp-b" data-n>Cancelar</button><button class="mp-b mp-peligro" data-s>${si || 'Borrar'}</button></div>`);
    p.querySelector('[data-n]').onclick = () => { cerrarPopMio(); ok(false); };
    p.querySelector('[data-s]').onclick = () => { cerrarPopMio(); ok(true); };
    p.parentNode._alCerrar = () => ok(false);
  });
}
// Crea un PDF (A4) a partir de un trozo de página hecho a medida y lo comparte o descarga
async function pdfDeHtml(html, nombre, papel, op){   // V20: op.alTocar(clave) → lo marcado con data-toca se puede tocar en la vista previa
  papel = papel || '#ffffff';
  toast('📄 Preparando el PDF…', null, null, 20000);
  try{
    if(!window.html2canvas) await cargarScript('html2canvas.min.js');
    if(!window.jspdf) await cargarScript('jspdf.min.js');
  }catch(e){ toast('⚠️ No se pudo preparar el PDF (¿sin internet la primera vez?)'); return; }
  const z = document.createElement('div');
  z.style.cssText = `position:fixed;left:-10000px;top:0;width:794px;background:${papel};padding:40px 42px;box-sizing:border-box;font-family:Arial,Helvetica,sans-serif`;
  z.innerHTML = html; document.body.appendChild(z);
  try{
    await Promise.all([...z.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    // que las filas y los bloques no se corten entre dos hojas: si uno cae en el corte, pasa entero a la hoja siguiente
    const H = Math.floor(794 * 297 / 210), mg = op && op.margen || 0;   // V24: op.margen = espacio arriba y abajo en cada hoja · op.imprimir = la vista previa sale con el botón de imprimir
    for(let vuelta = 0; vuelta < 400; vuelta++){
      const zr = z.getBoundingClientRect(); let movido = false;
      for(const el of z.querySelectorAll('tr:not([data-sp]), img, [data-bloque]')){
        const r = el.getBoundingClientRect(), top = r.top - zr.top, alto = r.height;
        if(alto < 4 || alto > H * 0.9 || el.closest('tr[data-sp]')) continue;
        const dentro = top % H;
        if(dentro + alto > H - (mg || 2) && dentro > 2){
          const falta = H - dentro + (mg || 6);
          if(el.tagName === 'TR'){ const sp = document.createElement('tr'); sp.dataset.sp = '1'; sp.innerHTML = `<td colspan="20" style="height:${falta}px;padding:0;border:0"></td>`; el.before(sp); }
          else { el.style.marginTop = (parseFloat(getComputedStyle(el).marginTop) + falta) + 'px'; }
          movido = true; break;
        }
      }
      if(!movido) break;
    }
    const cv = await html2canvas(z, { scale:2, backgroundColor:papel, useCORS:true, logging:false });
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit:'mm', format:'a4', compress:true });
    const pw = 210, ph = 297, altoPag = Math.floor(cv.width * ph / pw), hojas = [];
    for(let y = 0, n = 0; y < cv.height; y += altoPag, n++){
      if(n) doc.addPage();
      const trozo = document.createElement('canvas'); trozo.width = cv.width; trozo.height = altoPag;   // cada hoja, entera (A4)
      const tx = trozo.getContext('2d'); tx.fillStyle = papel; tx.fillRect(0, 0, trozo.width, trozo.height); tx.drawImage(cv, 0, -y);
      const jpg = trozo.toDataURL('image/jpeg', 0.88); hojas.push(jpg);
      doc.addImage(jpg, 'JPEG', 0, 0, pw, ph);
    }
    const blob = doc.output('blob'); nombre = String(nombre || 'documento').replace(/[^\w\- áéíóúñç]/gi, '').trim().slice(0, 50) + '.pdf';
    // zonas que se pueden tocar (en % de cada hoja)
    let zonas = null;
    if(op && op.alTocar){ const zr = z.getBoundingClientRect(), esc2 = cv.width / zr.width, Hz = altoPag / esc2; zonas = [];
      z.querySelectorAll('[data-toca]').forEach(el => { const r = el.getBoundingClientRect(), top = r.top - zr.top, hoja = Math.floor(top / Hz);
        if(r.height < 2 || hoja >= hojas.length) return;
        zonas.push({ k:el.dataset.toca, hoja, x:(r.left - zr.left) / zr.width * 100, y:(top - hoja * Hz) / Hz * 100, w:r.width / zr.width * 100, h:Math.min(r.height, Hz * (hoja + 1) - top) / Hz * 100 }); }); }
    $('#toast').classList.remove('ver');
    verPdf(hojas, blob, nombre, zonas ? { zonas, alTocar:op.alTocar, pista:op.pista } : op && op.imprimir ? { imprimir:true } : null);      // primero se ve; se guarda solo si quieres
  }catch(e){ console.warn(e); toast('⚠️ No se pudo hacer el PDF'); }
  finally{ z.remove(); }
}

// Ver un PDF antes de guardarlo: ocupa toda la pantalla, se pasa hacia abajo y con dos dedos se amplía.
function verPdf(hojas, blob, nombre, op){
  const v = document.createElement('div'); v.className = 'vpd' + (op && op.imprimir ? ' vpd-impr' : '');
  v.innerHTML = (op && op.imprimir
    ? `<div class="vpd-top"><button class="vpd-b vpd-cancel" data-x>✕ Cancelar</button><b>${op.papel != null ? op.papel : 'A4'}</b><button class="vpd-b" data-g aria-label="Guardar en PDF">📤 PDF</button><button class="vpd-b vpd-g vpd-print" data-imp>🖨 Imprimir</button></div>`
    : `<div class="vpd-top"><button class="vpd-b vpd-x" data-x aria-label="Cerrar">✕</button><b>${esc(nombre)}</b><button class="vpd-b" data-imp aria-label="Imprimir">🖨</button><button class="vpd-b vpd-g" data-g>📤 Guardar</button></div>`)
    + `
    <div class="vpd-zona"><div class="vpd-hojas">${hojas.map((h, i) => op && op.zonas ? `<div class="vpd-hoja"><img src="${h}" alt="Hoja ${i + 1}" draggable="false">${op.zonas.filter(z => z.hoja === i).map(z => `<button class="vpd-toca" data-toca="${esc(z.k)}" style="left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%" aria-label="Ver"></button>`).join('')}</div>` : `<img src="${h}" alt="Hoja ${i + 1}" draggable="false">`).join('')}</div></div>
    <div class="vpd-pie"><button class="vpd-b" data-menos aria-label="Más pequeño">－</button><span class="vpd-n">${op && op.pista ? op.pista : op && op.imprimir && esMacSafari() ? 'Así saldrá en el papel. Al pulsar «🖨 Imprimir» te digo cómo' : op && op.imprimir ? 'Así saldrá en el papel. Toca «🖨 Imprimir» y elige la impresora' : `${hojas.length} ${hojas.length === 1 ? 'hoja' : 'hojas'} · 🤏 dos dedos para ampliar`}</span><button class="vpd-b" data-mas aria-label="Más grande">＋</button></div>`;
  document.body.appendChild(v);
  const zonaImp = prepararImpresion(hojas, nombre, op && op.horizontal, op && op.medida);   // V20.20: listo para imprimir al momento
  const zona = $('.vpd-zona', v), hs = $('.vpd-hojas', v); let k = 1;
  // ampliar cambiando el ancho de las hojas: así se mueve con el dedo de forma normal (arriba, abajo y a los lados)
  const zoom = (nk, fx, fy) => {
    nk = Math.max(1, Math.min(5, nk)); const r = zona.getBoundingClientRect();
    fx = fx == null ? r.width / 2 : fx; fy = fy == null ? r.height / 2 : fy;
    const px = (zona.scrollLeft + fx) / k, py = (zona.scrollTop + fy) / k;
    k = nk; hs.style.width = (k * 100) + '%';
    zona.scrollLeft = px * k - fx; zona.scrollTop = py * k - fy; v.classList.toggle('ampliado', k > 1.02);
  };
  const P = new Map(); let ini = null;
  zona.addEventListener('pointerdown', e => { if(e.pointerType !== 'touch') return; P.set(e.pointerId, e); if(P.size === 2){ const [a, b] = [...P.values()]; const r = zona.getBoundingClientRect(); ini = { d:Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k, fx:(a.clientX + b.clientX) / 2 - r.left, fy:(a.clientY + b.clientY) / 2 - r.top }; } });
  zona.addEventListener('pointermove', e => { if(!P.has(e.pointerId)) return; P.set(e.pointerId, e); if(P.size === 2 && ini){ const [a, b] = [...P.values()]; zoom(ini.k * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / Math.max(10, ini.d), ini.fx, ini.fy); } });
  const fuera = e => { P.delete(e.pointerId); if(P.size < 2) ini = null; };
  zona.addEventListener('pointerup', fuera); zona.addEventListener('pointercancel', fuera);
  zona.addEventListener('wheel', e => { if(!e.ctrlKey) return; e.preventDefault(); const r = zona.getBoundingClientRect(); zoom(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top); }, { passive:false });
  let ult = 0; zona.addEventListener('click', e => { const n = Date.now(); if(n - ult < 320){ const r = zona.getBoundingClientRect(); zoom(k > 1.5 ? 1 : 2.5, e.clientX - r.left, e.clientY - r.top); ult = 0; } else ult = n; });
  const cerrarV = () => { v.remove(); document.removeEventListener('keydown', tecla); zonaImp.quitar(); };
  // V23.1: los avisos van dentro de la vista previa (el toast quedaba tapado por detrás)
  const aviso = (t, bt, hace) => { let a = $('.vpd-av', v); if(a) a.remove(); a = document.createElement('div'); a.className = 'vpd-av'; a.setAttribute('role', 'status'); a.style.cssText = 'flex:none;display:flex;align-items:center;gap:12px;padding:12px 14px;background:#fff1c9;color:#2a2000;font-size:15px;font-weight:700;line-height:1.4'; a.innerHTML = `<span style="flex:1">${t}</span>${bt ? `<button class="vpd-b vpd-g" data-av>${bt}</button>` : ''}<button class="vpd-b" data-avx aria-label="Cerrar el aviso">✕</button>`; v.insertBefore(a, $('.vpd-pie', v)); a.addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); a.remove(); if('av' in b.dataset) hace(); }); };
  const desdeAqui = async () => { if(!await zonaImp.imprimir() && v.isConnected) aviso('¿No ha salido la ventana de imprimir? Guarda el PDF, ábrelo con <b>Vista Previa</b> y pulsa <b>Archivo › Imprimir</b>.', '📤 Guardar el PDF', guardaPc); };
  /* V24.5 · En el Mac, Safari sube la hoja unos 14 mm al imprimir (22 con cabeceras y pies) y la corta por arriba: no hace caso de los márgenes de la página, y desde aquí no se puede cambiar.
     Vista Previa sí respeta el tamaño y el sitio del PDF. Por eso ahí «Imprimir» guarda el PDF y dice los pasos. El nombre lleva la hora, para no abrir uno viejo. */
  const porVistaPrevia = () => {
    const h = new Date(), n = nombre.replace(/\.pdf$/i, '') + ' ' + h.getHours() + '-' + String(h.getMinutes()).padStart(2, '0') + '-' + String(h.getSeconds()).padStart(2, '0') + '.pdf'; descargar(blob, n);
    aviso(`<b>En el Mac se imprime desde Vista Previa</b>: Safari corta la hoja por arriba.<br>1. El PDF ya está en <b>Descargas</b>: «${esc(n)}». Ábrelo con doble clic.<br>2. Pulsa <b>⌘ P</b> y elige el papel${op && op.papelI ? ' <b>' + op.papelI + '</b>' : ''}.<br>3. En la escala, deja <b>100 %</b>, no «Ajustar», y pulsa Imprimir.`, 'Imprimir desde aquí igualmente', desdeAqui); const b = $('.vpd-av [data-av]', v); if(b) b.classList.remove('vpd-g');
  };
  // guardar en el ordenador: si el navegador sabe preguntar dónde (Chrome, Edge), lo pregunta; Safari, Firefox y la app del Dock no dejan preguntar: va a Descargas
  const guardaPc = async () => {
    if(window.showSaveFilePicker){ try{ const h = await showSaveFilePicker({ suggestedName:nombre, types:[{ description:'PDF', accept:{ 'application/pdf':['.pdf'] } }] }), w = await h.createWritable(); await w.write(blob); await w.close(); aviso(`✅ Guardado: «${esc(h.name)}»`); return; }catch(err){ if(err.name === 'AbortError') return; console.warn('PDF:', err); } }
    descargar(blob, nombre); aviso(`✅ «${esc(nombre)}» está en tu carpeta <b>Descargas</b>.<br><small>Ábrelo con doble clic para verlo, imprimirlo o guardarlo en otra carpeta.</small>`);
  };
  const tecla = e => { if(e.key === 'Escape') cerrarV(); };
  document.addEventListener('keydown', tecla);
  v.addEventListener('click', async e => { const tz = e.target.closest('.vpd-toca'); if(tz && op && op.alTocar){ op.alTocar(tz.dataset.toca); return; }
    const b = e.target.closest('.vpd-b'); if(!b) return;
    if('x' in b.dataset) cerrarV();
    else if('mas' in b.dataset) zoom(k * 1.4); else if('menos' in b.dataset) zoom(k / 1.4);
    else if('imp' in b.dataset){
      // V20.21: en el iPhone y el iPad, la app de la pantalla de inicio no puede abrir la ventana de imprimir (no hacía nada).
      // Se abre la hoja de Compartir con el PDF: ahí está «Imprimir», que deja elegir la impresora.
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const file = new File([blob], nombre, { type:'application/pdf' });
      if(ios && navigator.canShare && navigator.canShare({ files:[file] })){
        toast('🖨 En la hoja que sale, baja y toca «Imprimir»', null, null, 5000);
        try{ await navigator.share({ files:[file] }); }catch(err){ if(err.name !== 'AbortError') aviso('No se ha podido abrir la hoja de Compartir. Pulsa «📤» para guardar el PDF y ábrelo para imprimirlo.'); }
      } else if(esMacSafari()) porVistaPrevia(); else desdeAqui();
    }
    else if('g' in b.dataset){
      const file = new File([blob], nombre, { type:'application/pdf' });
      if(matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files:[file] })){
        try{ await navigator.share({ files:[file] }); toast('📄 PDF «' + nombre + '» listo'); }catch(err){ if(err.name !== 'AbortError') guardaPc(); }
      } else guardaPc();
    } });
}
/* V20.20 · Imprimir unas hojas (imágenes A4) desde la MISMA ventana de la app.
   Antes se imprimía desde un marco escondido y, en el iPhone con la app en la pantalla de inicio, no salía nada.
   Ahora las hojas se preparan al abrir la vista previa y, al tocar «🖨 Imprimir», se llama a imprimir al momento
   (el iPhone, el iPad y el ordenador sacan su ventana de imprimir, donde se elige la impresora). */
/* V23.1 · En el ordenador se manda desde un marco aparte, preparado de antemano. Safari (y la app puesta en el Dock del Mac) no imprime una página mientras tenga algo bajando,
   y la conexión con la nube está siempre abierta: window.print() se quedaba esperando para siempre, sin decir nada. El marco no tiene conexiones, así que imprime.
   Por si algún navegador imprime la página en vez del marco, la página también lleva la hoja (#zonaImprimir) mientras la vista previa está abierta: en papel no puede salir otra cosa. */
/* V24.4 · Safari y la app del Dock no hacen caso del tamaño ni de la orientación de la hoja (@page), y cambian la escala por su cuenta:
     – si lo que se imprime es más ancho que 1,25 veces el papel (en puntos), lo encoge hasta que quepa;
     – si es más estrecho, lo imprime a 0,8 puntos por píxel en vez de 0,75: un 6,67 % más grande.
   Por eso ahí todo va multiplicado por 0,9375 (0,75 / 0,8) y siempre de pie: la hoja horizontal se gira. Así mide lo mismo en cualquier papel que sea igual o más ancho que la hoja. */
// Safari en el Mac, también la app puesta en el Dock (no el iPad, que dice ser un Mac pero tiene pantalla táctil)
const esMacSafari = () => esWebKit() && !/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);
const esWebKit = () => /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|OPR|Android/.test(navigator.userAgent);
function prepararImpresion(hojas, nombre, horizontal, medida){   // medida = [ancho, alto] del papel en vertical, en mm. Sin ella, DIN A4
  const wk = esWebKit(), hz = !!horizontal, gira = wk && hz, [PA, PH] = medida || [210, 297], pg = medida ? `${hz && !gira ? PH : PA}mm ${hz && !gira ? PA : PH}mm` : `A4 ${hz && !gira ? 'landscape' : 'portrait'}`, k = wk ? .9375 : 1, mm = v => (v * k).toFixed(3) + 'mm', tit = String(nombre || 'PorHacer3').replace(/\.pdf$/i, '');
  // cada hoja es una caja del tamaño del papel (un pelo menos de alto: con la medida justa, Safari añadía otra en blanco); la imagen va dentro, sin cambiar la escala
  const W = hz && !gira ? PH : PA, A = hz && !gira ? PA : PH, una = hojas.length === 1, caja = (x, i) => `<div class="hj" style="position:relative;overflow:hidden;margin:0;padding:0;width:${mm(W)};height:${mm(A - .3)};${una ? 'max-height:100%;' : ''}${i < hojas.length - 1 ? 'break-after:page;page-break-after:always' : ''}"><img src="${x}" alt="" style="position:absolute;display:block;margin:0;max-width:none;max-height:none;top:0;${gira ? `left:${mm(PA)};width:${mm(PH)};height:${mm(PA)};transform-origin:0 0;transform:rotate(90deg)` : `left:0;width:${mm(W)};height:${mm(A)}`}"></div>`, cuerpo = hojas.map(caja).join('');
  const f = document.createElement('iframe'); f.id = 'marcoImprimir'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'; document.body.appendChild(f);
  const d = f.contentDocument; d.open();
  d.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(tit)}</title><style>@page{size:${pg};margin:0}html,body{margin:0;padding:0;background:#fff${una ? ';height:100%;overflow:hidden' : ''}}</style></head><body>${cuerpo}</body></html>`); d.close();
  let z = document.getElementById('zonaImprimir'); if(!z){ z = document.createElement('div'); z.id = 'zonaImprimir'; z.setAttribute('aria-hidden', 'true'); document.body.appendChild(z); } z.innerHTML = cuerpo;
  let st = document.getElementById('zonaImprimirPag'); if(!st){ st = document.createElement('style'); st.id = 'zonaImprimirPag'; document.head.appendChild(st); } st.textContent = `@media print{@page{size:${pg};margin:0}${una ? 'html,body.imprimiendo-hojas,#zonaImprimir{height:100%!important;min-height:0!important;overflow:hidden!important}' : ''}#zonaImprimir img{page-break-after:auto;break-after:auto}}`; document.body.classList.add('imprimiendo-hojas');
  // se espera a que las imágenes estén listas del todo: si no, a veces salía la hoja en blanco
  const listo = Promise.all([...d.images, ...z.querySelectorAll('img')].map(async i => { if(!i.complete) await new Promise(ok => { i.onload = i.onerror = ok; }); try{ await i.decode(); }catch(e){} })); let usado = false, ya = false; listo.then(() => { ya = true; });
  return {
    // devuelve true si es seguro que se ha abierto la ventana de imprimir (Safari no siempre lo dice)
    async imprimir(){
      if(!ya) await listo; const v = f.contentWindow; if(!v) return false; usado = true; let abre = false; const si = () => { abre = true; }; v.addEventListener('beforeprint', si); addEventListener('beforeprint', si); const t = document.title, t0 = performance.now(); document.title = tit;
      try{ v.focus(); v.print(); }catch(e){ console.warn('Imprimir:', e); } f.blur(); window.focus(); if(performance.now() - t0 > 500) abre = true; for(let n = 0; n < 20 && !abre; n++) await new Promise(ok => setTimeout(ok, 100)); document.title = t; v.removeEventListener('beforeprint', si); removeEventListener('beforeprint', si); return abre;
    },
    quitar(){ f.id = ''; z.innerHTML = ''; st.textContent = ''; document.body.classList.remove('imprimiendo-hojas'); if(usado) setTimeout(() => f.remove(), 120000); else f.remove(); }   // si se está imprimiendo, no se quita todavía
  };
}
// Imprimir unas hojas (imágenes A4): una por página
function imprimirHojas(hojas, nombre, horizontal){
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentDocument;
  d.open(); d.write(`<!doctype html><html><head><title>${esc(nombre || 'PorHacer3')}</title><style id="hz"></style><style>html,body{margin:0;padding:0}img{display:block;object-fit:contain;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${hojas.map(h => `<img src="${h}">`).join('')}</body></html>`); d.close();
  const ir = () => { try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(e){ toast('⚠️ No se ha podido imprimir: usa «📤 Guardar» y luego Imprimir'); } setTimeout(() => f.remove(), 60000); };
  const imgs = [...d.images]; Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))).then(() => {
    // hoja horizontal o vertical (si no se dice, se mira la primera imagen)
    const hz = horizontal != null ? horizontal : !!(imgs[0] && imgs[0].naturalWidth > imgs[0].naturalHeight);
    d.getElementById('hz').textContent = `@page{size:A4 ${hz ? 'landscape' : 'portrait'};margin:0}img{width:${hz ? '297mm' : '210mm'};height:${hz ? '210mm' : '297mm'}}`;
    setTimeout(ir, 200); });
}
// Una fila que se desliza de lado: con el dedo ya va sola; con el ratón, arrastrando (y sin que cuente como clic)
function deslizarLado(el){
  if(!el || el._lado) return; el._lado = true;
  let D = null;
  const marcar = () => { el.classList.toggle('mas-der', el.scrollLeft + el.clientWidth < el.scrollWidth - 4); el.classList.toggle('mas-izq', el.scrollLeft > 4); };
  el.addEventListener('scroll', marcar, { passive:true }); setTimeout(marcar, 60);
  el.addEventListener('pointerdown', e => { if(e.pointerType !== 'mouse' || e.button) return; D = { x:e.clientX, s:el.scrollLeft, mov:false }; });
  addEventListener('pointermove', e => { if(!D || el.classList.contains('arrastrando')) return; const dx = e.clientX - D.x; if(Math.abs(dx) > 5) D.mov = true; if(D.mov){ el.scrollLeft = D.s - dx; e.preventDefault(); } });
  addEventListener('pointerup', () => { if(D && D.mov){ const quita = ev => { ev.stopPropagation(); ev.preventDefault(); }; el.addEventListener('click', quita, { capture:true, once:true }); setTimeout(() => el.removeEventListener('click', quita, true), 50); } D = null; });
  el.addEventListener('wheel', e => { if(Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth){ el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive:false });
}

/* Cerrar una ventana tocando fuera, pero SOLO si el toque empezó y acabó fuera.
   (Al seleccionar texto, o cuando sale el teclado del móvil y la ventana se mueve, el «toque» podía caer fuera y cerraba la nota.) */
let _vpCambio = 0;
if(window.visualViewport) visualViewport.addEventListener('resize', () => { _vpCambio = Date.now(); });
addEventListener('resize', () => { _vpCambio = Date.now(); });
document.addEventListener('focusin', e => { if(e.target.matches && e.target.matches('input,textarea,[contenteditable]')) _vpCambio = Date.now(); });
function fueraVelo(v, cerrar){
  let empezo = false;
  v.addEventListener('pointerdown', e => { empezo = e.target === v; });
  v.addEventListener('click', e => {
    if(e.target !== v) return;
    const conTexto = (() => { try{ return String(getSelection()).length > 0; }catch(_){ return false; } })();
    if(!empezo || conTexto || Date.now() - _vpCambio < 800){ empezo = false; return; }
    empezo = false; cerrar();
  });
}
