/* PorHacer3 · «Gastos»: una lista dentro de Tickets (como los Recordatorios del iPhone)
   Cada nota: varias líneas, fotos, una banderita de color (se pulsa y va cambiando: amarillo,
   naranja, verde, azul, rosa y sin color) y fechas que se ponen donde está el cursor.
   La redonda la marca como hecha: se va al final, tachada. Deslizar a la izquierda la borra.
   Se guarda con los Tickets (misma colección, tipo «gasto»), así va a la nube y a las copias. */

const Gastos = {
  COLORES: [['', 'Sin color', 'transparent'], ['amarillo', 'Amarillo', '#f2c418'], ['naranja', 'Naranja', '#f08a1a'], ['verde', 'Verde', '#3fae5a'], ['azul', 'Azul', '#2f80ed'], ['rosa', 'Rosa', '#e84898'], ['marronclaro', 'Marrón claro', '#c49a6c'], ['lima', 'Lima', '#a3cf3e'], ['rosapastel', 'Rosa pastel', '#f4b3cf']],
  q: '', filtro: '', editando: null,

  /* ---------- Datos ---------- */
  meta(){ return this._uno('gx__meta') || { id:'gx__meta', tipo:'gastos-meta', nombre:'Gastos' }; },
  nombre(){ if(this.cerrado()) return lsGet('ph3-gx-nombre') || 'Gastos'; const m = this._uno('gx__meta'), n = ((m && m.nombre) || '').trim() || 'Gastos'; if(m && lsGet('ph3-gx-nombre') !== n) lsSet('ph3-gx-nombre', n); return n; },
  todos(){ return this._items().filter(x => x.tipo === 'gasto'); },
  /* Pestañas (por ejemplo, los 12 meses): cada nota es de una pestaña; las de antes, de la primera */
  /* V20.15: cada pestaña es su propio registro (gx__tab__<id>), así dos aparatos no se pisan las pestañas.
     (Antes todas iban dentro de gx__meta y el último aparato que guardaba borraba las que había creado el otro.) */
  TABP: 'gx__tab__',
  tabs(){
    const rs = this._items().filter(x => x.tipo === 'gastos-tab');
    if(!rs.length) return this.meta().tabs || [];
    return rs.sort((a, b) => ((a.pos || 0) - (b.pos || 0)) || ((a.creado || 0) - (b.creado || 0)))
      .map(x => { const t = { id:x.tab, nombre:x.nombre, pos:x.pos || 0, creado:x.creado || 0 }; if(x.color) t.color = x.color; return t; });
  },
  // guarda la lista de pestañas: solo se escribe la que cambia; la que ya no está se borra (con lápida, para que no vuelva)
  async guardarTabs(ts){
    const ya = new Map(this._items().filter(x => x.tipo === 'gastos-tab').map(x => [x.tab, x])), ahora = Date.now();
    for(const [i, t] of ts.entries()){
      const o = ya.get(t.id), rec = { id:this.TABP + t.id, tipo:'gastos-tab', tab:t.id, nombre:t.nombre || 'Pestaña', color:t.color || '', pos:i, creado:(o && o.creado) || t.creado || ahora, cambiado:ahora };
      if(!o || o.nombre !== rec.nombre || (o.color || '') !== rec.color || (o.pos || 0) !== i) await this._poner(rec.id, rec);
    }
    for(const id of ya.keys()) if(!ts.some(t => t.id === id)) await this._quitar(this.TABP + id);
    // copia dentro de gx__meta, por si algún aparato aún tiene la versión de antes
    const m = this.meta(); m.tabs = ts.map(t => { const x = { id:t.id, nombre:t.nombre }; if(t.color) x.color = t.color; return x; }); m.cambiado = ahora; await this._poner(m.id, m);
  },
  // las pestañas que solo están en gx__meta (de antes, o de un aparato con la versión vieja) pasan a ser registros
  async pasarTabs(){
    const m = this._cache.get('gx__meta'); if(!m || !(m.tabs || []).length) return 0;
    const tiene = new Set(this._items().filter(x => x.tipo === 'gastos-tab').map(x => x.tab)), lap = Mio._lapidas || new Set(), base = tiene.size;
    let n = 0;
    for(const [i, t] of m.tabs.entries()){
      if(!t || !t.id || tiene.has(t.id) || lap.has('gastos__' + this.TABP + t.id)) continue;
      await this._poner(this.TABP + t.id, { id:this.TABP + t.id, tipo:'gastos-tab', tab:t.id, nombre:t.nombre || 'Pestaña', color:t.color || '', pos:base + i, creado:Date.now(), cambiado:Date.now() }); n++;
    }
    return n;
  },
  tabDe(x){ const ts = this.tabs(); return x.tab && ts.some(t => t.id === x.tab) ? x.tab : (ts[0] ? ts[0].id : ''); },
  tabActiva(){ const ts = this.tabs(), a = lsGet('ph3-gx-tab'); const r = ts.some(t => t.id === a) ? a : (ts[0] ? ts[0].id : ''); if(r && r !== a) lsSet('ph3-gx-tab', r); return r; },
  deTab(){ const a = this.tabActiva(); return this.todos().filter(x => !a || this.tabDe(x) === a); },
  uno(id){ const x = this._uno(id); return x && x.tipo === 'gasto' ? x : null; },
  async poner(x){ x.cambiado = Date.now(); await this._poner(x.id, x); },
  color(c){ return (this.COLORES.find(x => x[0] === (c || '')) || this.COLORES[0]); },

  /* ---------- Cifrado (opcional, se activa en Configuración › Tickets) ----------
     Con el cifrado puesto, cada nota (y cada foto) se guarda cifrada con AES-GCM y una clave sacada de tu contraseña
     (PBKDF2, como las Notas secretas). En el aparato y en la nube solo hay letras sin sentido; la contraseña no se guarda
     en ningún sitio. Abierta la lista, las notas descifradas viven solo en la memoria (this._cache). */
  HDR: 'gx__cifra', VERIF: 'PorHacer3-gastos-ok',
  _cache: new Map(), _ct: new Map(), _fotos: new Map(), _fct: new Map(), clave: null, _sal: null,
  cifrado(){ return !!Mio.uno('gastos', this.HDR); },
  cerrado(){ return this.cifrado() && !this.clave; },
  _items(){ return this.cifrado() ? [...this._cache.values()] : Mio.todos('gastos').filter(x => x.tipo !== 'gx-c' && x.tipo !== 'gastos-cifra'); },
  _uno(id){ return this.cifrado() ? (this._cache.get(id) || null) : Mio.uno('gastos', id); },
  async _enc(obj, clave){ const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, clave || this.clave, new TextEncoder().encode(JSON.stringify(obj))); return { iv:Bloc.b64(iv), ct:Bloc.b64(ct) }; },
  async _dec(d, clave){ const pt = await crypto.subtle.decrypt({ name:'AES-GCM', iv:Bloc.deb64(d.iv) }, clave || this.clave, Bloc.deb64(d.ct)); return JSON.parse(new TextDecoder().decode(pt)); },
  async _poner(id, obj){
    if(!this.cifrado()){ await Mio.poner('gastos', id, obj); return; }
    if(!this.clave) throw new Error('Gastos está cerrado con contraseña');
    this._cache.set(id, obj);
    const e = await this._enc(obj); this._ct.set(id, e.ct);
    await Mio.poner('gastos', id, { id, tipo:'gx-c', iv:e.iv, ct:e.ct, cambiado:obj.cambiado || Date.now() });
  },
  async _quitar(id){ this._cache.delete(id); this._ct.delete(id); await Mio.quitar('gastos', id); },
  fotoSrc(f){ return this.cifrado() ? (this._fotos.get(f) || '') : Mio.foto(f); },
  async ponerFoto(img){
    if(!this.cifrado()) return Mio.ponerFoto(img, null, 'gastos');
    const id = nuevoId('f'), e = await this._enc(img); this._fotos.set(id, img); this._fct.set(id, e.ct);
    await Mio.poner('fotos', id, { img:'', iv:e.iv, ct:e.ct, t:Date.now(), de:'gastos' }); return id;
  },
  async ponerFotoCon(id, img, t){
    if(!this.cifrado()){ await Mio.poner('fotos', id, { img, t:t || Date.now(), de:'gastos' }); return; }
    const e = await this._enc(img); this._fotos.set(id, img); this._fct.set(id, e.ct); await Mio.poner('fotos', id, { img:'', iv:e.iv, ct:e.ct, t:t || Date.now(), de:'gastos' });
  },
  _olvidar(){ this._noLeidas = new Set(); this.clave = null; this._sal = null; this._cache.clear(); this._ct.clear(); this._fotos.clear(); this._fct.clear(); },
  // pone al día lo descifrado con lo que hay guardado (y cifra lo que llegue sin cifrar)
  sync(){ this._cola = (this._cola || Promise.resolve()).then(() => this._sync()).catch(e => console.warn('gastos cifrado', e)); return this._cola; },
  async _sync(){
    const h = Mio.uno('gastos', this.HDR);
    if(!h){ if(this.clave) this._olvidar(); return; }
    if(!this.clave) return;
    if(h.sal !== this._sal){        // se cambió la contraseña en otro aparato
      this._olvidar(); if(this.abierto()){ const v = $('#gx'); v && v.classList.remove('abierto'); }
      toast('🔒 La contraseña de ' + (lsGet('ph3-gx-nombre') || 'Gastos') + ' ha cambiado en otro aparato. Vuelve a abrirla con la nueva.', null, null, 6000); this.pintarBoton(); return;
    }
    const vistos = new Set();
    for(const r of Mio.todos('gastos')){
      if(r.id === this.HDR) continue; vistos.add(r.id);
      if(r.tipo === 'gx-c'){ if(this._ct.get(r.id) === r.ct) continue; try{ this._cache.set(r.id, await this._dec(r)); this._ct.set(r.id, r.ct); (this._noLeidas || (this._noLeidas = new Set())).delete(r.id); }catch(e){ (this._noLeidas || (this._noLeidas = new Set())).add(r.id); /* de otra clave: se arregla en reparar() */ } }
      else if(r.tipo === 'gasto' || r.tipo === 'gastos-meta' || r.tipo === 'gastos-tab'){ const ya = this._cache.get(r.id); if(!ya || (r.cambiado || 0) >= (ya.cambiado || 0)) await this._poner(r.id, { ...r }); else await this._poner(r.id, ya); }
    }
    for(const id of [...this._cache.keys()]) if(!vistos.has(id)){ this._cache.delete(id); this._ct.delete(id); }
    for(const id of [...(this._noLeidas || [])]) if(!vistos.has(id)) this._noLeidas.delete(id);
    if(await this.pasarTabs() && this.abierto()) this.pintarSiSePuede();
    for(const [id, f] of Object.entries(Mio.datos.fotos || {})){
      if(!f || f.de !== 'gastos') continue;
      if(f.ct){ if(this._fct.get(id) === f.ct) continue; try{ this._fotos.set(id, await this._dec(f)); this._fct.set(id, f.ct); }catch(e){} }
      else if(f.img){ const e = await this._enc(f.img); this._fotos.set(id, f.img); this._fct.set(id, e.ct); await Mio.poner('fotos', id, { img:'', iv:e.iv, ct:e.ct, t:f.t || Date.now(), de:'gastos' }); }
    }
  },
  async probar(pass, h){ h = h || Mio.uno('gastos', this.HDR); const sal = Bloc.deb64(h.sal), clave = await Bloc.derivar(pass, sal); try{ if(await this._dec(h.ver, clave) === this.VERIF) return clave; }catch(e){} return null; },
  campoPass(id, ph){ return `<span class="md-pass"><input id="${id}" type="password" placeholder="${ph}" autocomplete="off"><button type="button" class="md-ojo" data-ojo="${id}">👁</button></span>`; },
  // pide la contraseña para abrir; devuelve true si ya está abierto
  async desbloquear(){
    if(!this.cerrado()) return true;
    if(!window.crypto || !crypto.subtle){ popAviso('Gastos', 'Este navegador no permite descifrar. Abre la app desde su dirección https.'); return false; }
    const h = Mio.uno('gastos', this.HDR);
    const clave = await popup({ tit:'🔒 ' + (lsGet('ph3-gx-nombre') || 'Gastos'), html:`<p class="aj-ayuda" style="margin:0 0 6px">Esta lista está <b>cifrada</b>. Escribe su contraseña para abrirla.</p>${this.campoPass('gxPass', 'Contraseña')}<div class="nube-error" id="gxPErr"></div>`,
      botones:[{ txt:'Cancelar', val:null }],
      alAbrir:(c, fin) => {
        MisDatos.enlazarOjos(c);
        const bx = document.createElement('button'); bx.className = 'btn-pri btn-ancho'; bx.textContent = '🔓 Abrir'; bx.style.marginTop = '10px'; $('#gxPErr', c).after(bx);
        const ir = async () => { const p = $('#gxPass', c).value; if(!p){ $('#gxPErr', c).textContent = 'Escribe la contraseña.'; return; }
          bx.disabled = true; $('#gxPErr', c).textContent = ''; const k = await this.probar(p, h); bx.disabled = false;
          if(k){ this._passRep = p; fin(k); } else { $('#gxPErr', c).textContent = 'Contraseña incorrecta.'; $('#gxPass', c).select(); } };
        bx.onclick = ir; $('#gxPass', c).onkeydown = e => { if(e.key === 'Enter') ir(); };
        setTimeout(() => $('#gxPass', c).focus(), 200);
      } });
    if(!clave) return false;
    this.clave = clave; this._sal = h.sal; await this.sync(); this.pintarBoton();
    const pr = this._passRep; this._passRep = null; if(pr) setTimeout(() => this.reparar(pr), 600);
    return true;
  },
  /* V20.15 · Reparar al abrir (no se borra nada):
     1) notas cifradas con otra clave (de otro aparato): se prueban las claves de las copias con tu misma contraseña y se vuelven a cifrar con la buena;
     2) notas cuya pestaña ha desaparecido: la pestaña vuelve, con su nombre sacado de las copias. */
  huerfanas(){ const ts = new Set(this.tabs().map(t => t.id)); return [...new Set(this.todos().map(x => x.tab).filter(t => t && !ts.has(t)))]; },
  async metasDeCopias(pass, claves){
    const out = []; let cs = []; try{ cs = await Seguro.lista('tickets'); }catch(e){}
    const clavePara = async h => { if(!h || !h.sal) return null; if(claves.has(h.sal)) return claves.get(h.sal); let k = null; try{ k = await this.probar(pass, h); }catch(e){} claves.set(h.sal, k); return k; };
    for(const c of cs){
      let d; try{ d = JSON.parse(c.datos); }catch(e){ continue; }
      const gs = (d && d.gastos) || [], k = await clavePara(gs.find(x => x.id === this.HDR)), tabs = [];
      for(const r of gs){
        let x = r; if(r.tipo === 'gx-c'){ if(!k || !(r.id === 'gx__meta' || r.id.startsWith(this.TABP))) continue; try{ x = await this._dec(r, k); }catch(e){ continue; } }
        if(x.tipo === 'gastos-meta') (x.tabs || []).forEach(t => tabs.push(t));
        else if(x.tipo === 'gastos-tab') tabs.push({ id:x.tab, nombre:x.nombre, color:x.color });
      }
      out.push({ t:c.t || 0, tabs, gastos:gs, k });
    }
    return out.sort((a, b) => b.t - a.t);
  },
  async reparar(pass){
    if(this._reparando || !this.clave) return; this._reparando = true;
    try{
      const noLeidas = [...(this._noLeidas || [])], hs = this.huerfanas();
      if(!noLeidas.length && !hs.length) return;
      const claves = new Map([[this._sal, this.clave]]), copias = await this.metasDeCopias(pass, claves);
      let arregladas = 0;
      for(const id of noLeidas){
        const r = Mio.uno('gastos', id); if(!r || r.tipo !== 'gx-c' || this._cache.has(id)) continue;
        for(const k of new Set(claves.values())){ if(!k || k === this.clave) continue;
          try{ const d = await this._dec(r, k); await this._poner(id, d); this._noLeidas.delete(id); arregladas++; break; }catch(e){} }
      }
      const hs2 = this.huerfanas(), vuelven = [];
      if(hs2.length){
        const ts = [...this.tabs()];
        for(const id of hs2){ let t = null; for(const c of copias){ t = c.tabs.find(x => x && x.id === id); if(t) break; }
          ts.push({ id, nombre:(t && t.nombre) || 'Pestaña recuperada', ...(t && t.color ? { color:t.color } : {}) }); vuelven.push((t && t.nombre) || 'Pestaña recuperada'); }
        await this.guardarTabs(ts);
      }
      if(arregladas || vuelven.length){
        if(this.abierto()) this.pintarSiSePuede();
        toast('🛟 ' + [vuelven.length ? 'Vuelve' + (vuelven.length > 1 ? 'n' : '') + ': ' + vuelven.map(n => '«' + n + '»').join(', ') : '', arregladas ? arregladas + (arregladas === 1 ? ' nota arreglada' : ' notas arregladas') : ''].filter(Boolean).join(' · '), null, null, 6000);
      }
      if(noLeidas.length - arregladas > 0 && typeof Aparatos !== 'undefined' && Aparatos.esAdmin()) console.warn('Gastos: notas que no se pueden leer', noLeidas.length - arregladas);
    }catch(e){ console.warn('gastos reparar', e); }
    finally{ this._reparando = false; }
  },
  /* V20.15 · Recuperar pestañas que estaban en las copias y ahora no están (con sus notas). No se borra nada. */
  async recuperarTabs(){
    const nom = lsGet('ph3-gx-nombre') || 'Gastos';
    const pass = await popup({ tit:'🛟 Recuperar pestañas', html:`<p class="aj-ayuda" style="margin:0 0 6px">Busco en las copias de seguridad las pestañas que ya no están. Escribe la contraseña de ${esc(nom)}.</p>${this.campoPass('gxRP', 'Contraseña')}<div class="nube-error" id="gxRPErr"></div>`,
      botones:[{ txt:'Cancelar', val:null }],
      alAbrir:(c, fin) => { MisDatos.enlazarOjos(c); const b = document.createElement('button'); b.className = 'btn-pri btn-ancho'; b.textContent = '🔎 Buscar'; b.style.marginTop = '10px'; $('#gxRPErr', c).after(b);
        const ir = async () => { const p = $('#gxRP', c).value; if(!p) return; b.disabled = true; const k = await this.probar(p); b.disabled = false; if(k) fin(p); else $('#gxRPErr', c).textContent = 'Contraseña incorrecta.'; };
        b.onclick = ir; $('#gxRP', c).onkeydown = e => { if(e.key === 'Enter') ir(); }; setTimeout(() => $('#gxRP', c).focus(), 200); } });
    if(!pass) return;
    toast('🔎 Buscando en las copias…', null, null, 3000);
    const claves = new Map([[this._sal, this.clave]]), copias = await this.metasDeCopias(pass, claves);
    const ya = new Set(this.tabs().map(t => t.id)), vistas = new Map();
    for(const c of copias) for(const t of c.tabs) if(t && t.id && !ya.has(t.id) && !vistas.has(t.id)) vistas.set(t.id, { t, c });
    if(!vistas.size){ popAviso('🛟 Recuperar pestañas', 'En las copias no hay ninguna pestaña que no tengas ahora.'); return; }
    const lista = [...vistas.values()];
    const v = await popup({ tit:'🛟 Pestañas que no están', html:`<p class="aj-ayuda" style="margin:0 0 8px">Marca las que quieres que vuelvan (con sus notas de la copia). Lo que tienes ahora no se toca.</p>
      ${lista.map(({ t, c }, i) => `<label style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" data-rt="${i}"><b>📑 ${esc(t.nombre || 'Pestaña')}</b><small style="opacity:.7">copia del ${new Date(c.t).toLocaleDateString()}</small></label>`).join('')}`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'🛟 Recuperar', cls:'btn-pri', val:c => $$('[data-rt]', c).filter(x => x.checked).map(x => +x.dataset.rt) }] });
    const elegidas = v || []; if(!elegidas.length) return;
    const ts = [...this.tabs()]; let notas = 0;
    for(const i of elegidas){ const { t, c } = lista[i]; ts.push({ id:t.id, nombre:t.nombre || 'Pestaña', ...(t.color ? { color:t.color } : {}) });
      for(const r of c.gastos){ if(r.id === this.HDR || r.id === 'gx__meta' || r.id.startsWith(this.TABP) || this._cache.has(r.id)) continue;
        let x = r; if(r.tipo === 'gx-c'){ if(!c.k) continue; try{ x = await this._dec(r, c.k); }catch(e){ continue; } }
        if(x.tipo === 'gasto' && x.tab === t.id){ await this._poner(x.id, x); notas++; } } }
    await this.guardarTabs(ts); this.pintar();
    toast('🛟 Recuperado: ' + elegidas.length + (elegidas.length === 1 ? ' pestaña' : ' pestañas') + (notas ? ' y ' + notas + (notas === 1 ? ' nota' : ' notas') : ''), null, null, 5000);
  },
  pideSiempre(){ return true; },   // V20.12: SIEMPRE se pide la contraseña al abrir (decisión de Elisabeth)
  /* ---------- V20.12 · La puerta: a Gastos no se entra NUNCA sin contraseña ---------- */
  async buscarCifrado(){
    const H = this.HDR, cur = Mio.donde('gastos');
    const tiene = async pre => { try{ return (await Mio.leerRango(pre + '|gastos|')).some(x => x.id === H); }catch(e){ return false; } };
    const enNube = async () => { try{ return Mio.uid ? (await Mio.ref('gastos').doc(H).get()).exists : false; }catch(e){ return false; } };
    if(cur !== 'aparato'){ if(await tiene('aparato')) return 'aparato'; if(await enNube()) return 'espera'; }
    else if(Mio.uid && (await tiene(Mio.uid) || await enNube())) return 'nube';
    return null;
  },
  async esperarCifrado(ms){ const fin = Date.now() + ms; while(Date.now() < fin){ if(this.cifrado()) return true; await new Promise(r => setTimeout(r, 300)); } return this.cifrado(); },
  async irAlSitio(d){
    if(d === 'aparato'){ lsSet('ph3-donde-gastos', 'aparato'); lsSet('ph3-nube-elegida-gastos', null); await Mio.vigilar(true); }
    else if(d === 'nube'){ if(Mio.todos('gastos').length){ try{ await Seguro.instantanea('tickets', 'antes'); }catch(e){} } await Mio.usarNube('gastos'); }
    return this.esperarCifrado(10000);
  },
  async ponerContrasena(texto){
    const nom = lsGet('ph3-gx-nombre') || 'Gastos';
    const pass = await popup({ tit:'🔒 ' + nom + ': pon una contraseña', html:`<div class="md-form"><p class="aj-ayuda" style="margin:0 0 6px">${texto}</p>
        <label>Contraseña nueva</label>${this.campoPass('gxN1', '')}<label>Repítela</label>${this.campoPass('gxN2', '')}<div class="nube-error" id="gxNErr"></div></div>`,
      botones:[{ txt:'Cancelar', val:null }],
      alAbrir:(c, fin) => { MisDatos.enlazarOjos(c);
        const b = document.createElement('button'); b.className = 'btn-pri btn-ancho'; b.textContent = '🔒 Guardar y abrir'; b.style.marginTop = '10px'; $('#gxNErr', c).after(b);
        b.onclick = () => { const a = $('#gxN1', c).value, z = $('#gxN2', c).value;
          if(a.length < 4){ $('#gxNErr', c).textContent = 'Mínimo 4 letras o números.'; return; } if(a !== z){ $('#gxNErr', c).textContent = 'Las dos no son iguales.'; return; } fin(a); };
        setTimeout(() => $('#gxN1', c).focus(), 200); } });
    if(!pass) return false;
    await this.activarCifrado(pass); this.pintarBoton(); return true;
  },
  async puerta(){
    if(this.cifrado()) return this.cerrado() ? await this.desbloquear() : true;
    if(!window.crypto || !crypto.subtle){ popAviso('Gastos', 'Este navegador no permite cifrar. Abre la app desde su dirección https.'); return false; }
    const nom = lsGet('ph3-gx-nombre') || 'Gastos';
    toast('🔎 Buscando ' + nom + '…', null, null, 4000);
    const d = await this.buscarCifrado();
    if(d){
      const ok = await popConfirmar('🔒 ' + nom, 'He encontrado tus ' + nom + ' con contraseña ' + (d === 'aparato' ? 'guardados en este aparato' : 'en la nube') + '. Los abro de ahí (no se borra nada).', 'Buscar y abrir');
      if(!ok) return false;
      if(!await this.irAlSitio(d)){ popAviso(nom, 'Aún no han llegado. Espera un momento (mira que haya internet) y vuelve a abrir ' + esc(nom) + '.'); return false; }
      return await this.desbloquear();
    }
    const hay = Mio.todos('gastos').some(x => x.tipo === 'gasto');
    if(hay) return await this.ponerContrasena('Para abrir ' + esc(nom) + ' hace falta contraseña, siempre. Pon una: todas las notas y fotos se guardarán <b>cifradas</b>.');
    const v = await popup({ tit:'🔒 ' + nom, html:`<p>No encuentro tus ${esc(nom)} en este aparato ni en la nube.</p>
        <p style="margin-top:8px">Si tenías notas, <b>recupéralas de una copia</b>: Copias de seguridad › 🕒 Ver y recuperar › «Tickets (y Gastos)» de otro día › Juntar.</p>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'🛟 Ir a las copias', val:'copias' }, { txt:'🔒 Empezar de cero', cls:'btn-pri', val:'nuevo' }] });
    if(v === 'copias'){ Ajustes.abrir('copias'); return false; }
    if(v === 'nuevo') return await this.ponerContrasena('Para usar ' + esc(nom) + ' hace falta contraseña, siempre.');
    return false;
  },
  async activarCifrado(pass){
    const datos = Mio.todos('gastos').filter(x => x.tipo === 'gasto' || x.tipo === 'gastos-meta').map(x => ({ ...x }));
    const sal = crypto.getRandomValues(new Uint8Array(16)), clave = await Bloc.derivar(pass, sal);
    this._olvidar(); this.clave = clave; this._sal = Bloc.b64(sal); datos.forEach(x => this._cache.set(x.id, x));
    await Mio.poner('gastos', this.HDR, { id:this.HDR, tipo:'gastos-cifra', sal:this._sal, ver:await this._enc(this.VERIF), cambiado:Date.now() });
    await this.sync();
  },
  async cambiarClave(pass){
    await this.sync();
    const sal = crypto.getRandomValues(new Uint8Array(16)), clave = await Bloc.derivar(pass, sal);
    const notas = [...this._cache.entries()], fotos = [...this._fotos.entries()];
    this.clave = clave; this._sal = Bloc.b64(sal); this._ct.clear(); this._fct.clear();
    await Mio.poner('gastos', this.HDR, { id:this.HDR, tipo:'gastos-cifra', sal:this._sal, ver:await this._enc(this.VERIF), cambiado:Date.now() });
    for(const [id, x] of notas) await this._poner(id, x);
    for(const [id, img] of fotos){ const e = await this._enc(img); this._fct.set(id, e.ct); const f = Mio.uno('fotos', id); await Mio.poner('fotos', id, { img:'', iv:e.iv, ct:e.ct, t:(f && f.t) || Date.now(), de:'gastos' }); }
  },
  async quitarCifrado(){
    await this.sync();
    const notas = [...this._cache.entries()], fotos = [...this._fotos.entries()];
    await Mio.quitar('gastos', this.HDR); this._olvidar();
    for(const [id, x] of notas) await Mio.poner('gastos', id, x);
    for(const [id, img] of fotos){ const f = Mio.uno('fotos', id); await Mio.poner('fotos', id, { img, t:(f && f.t) || Date.now(), de:'gastos' }); }
  },
  async borrarTodo(){
    const ids = Mio.todos('gastos').map(x => x.id), fs = Object.keys(Mio.datos.fotos || {}).filter(k => (Mio.datos.fotos[k] || {}).de === 'gastos');
    this._olvidar(); for(const id of ids) await Mio.quitar('gastos', id); await Mio.quitarFotos(fs); lsSet('ph3-gx-nombre', null);
  },
  global(){ return !!(this.q.trim() || this.filtro); },   // buscando o filtrando: se ven las notas de todas las pestañas
  ordenados(){
    const q = norm(this.q.trim()), t = (q || this.filtro) ? this.todos() : this.deTab();   // al buscar o filtrar por color: en todas las pestañas
    const ok = x => (!this.filtro || x.color === this.filtro) && (!q || norm((x.texto || '') + ' ' + this.importes(x).map(i => dinero(i.imp)).join(' ')).includes(q));
    const pend = t.filter(x => !x.ok && ok(x)).sort((a, b) => (b.orden || b.creado || 0) - (a.orden || a.creado || 0));
    const hechos = t.filter(x => x.ok && ok(x)).sort((a, b) => (b.hecho || 0) - (a.hecho || 0));
    return { pend, hechos };
  },

  /* ---------- Pantalla ---------- */
  async abrir(){
    if(!await this.puerta()) return;
    let v = $('#gx');
    if(!v){
      v = document.createElement('div'); v.id = 'gx'; v.className = 'gx';
      v.innerHTML = `<div class="gx-top">
          <button class="gx-cerrar" data-gxcerrar aria-label="Cerrar la lista">‹ Cerrar</button>
          <input class="gx-tit" id="gxTit" maxlength="40" aria-label="Nombre de la lista" autocomplete="off">
          <button class="gx-mas" data-nueva aria-label="Añadir una nota">＋</button>
          <button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button>
        </div>
        <div class="gx-buscar gx-buscar-arriba"><span>🔍</span><input id="gxQ" type="search" placeholder="Buscar en todas las pestañas…" autocomplete="off" enterkeyhint="search"></div>
        <div class="gx-filtros gx-filtros-arriba">
          <div class="gx-cols" id="gxCols"></div>
        </div>
        <div class="gx-tabs" id="gxTabs"></div>
        <div class="gx-total" id="gxTotal" hidden></div>
        <div class="gx-cuerpo" id="gxCuerpo"></div>`;
      document.body.appendChild(v);
      this.enlazar(v); this.arrastrarTabs($('#gxTabs', v));
    }
    this.q = ''; this.filtro = ''; this.editando = null;
    $('#gxQ').value = ''; $('#gxTit').value = this.nombre();
    v.classList.add('abierto'); this.pintar();
    if(Mio.todos('tickets').some(x => x.tipo === 'gasto' || x.tipo === 'gastos-meta')) this.migrar();   // por si quedaba alguna de antes
  },
  abierto(){ const v = $('#gx'); return !!(v && v.classList.contains('abierto')); },
  async cerrar(){ await this.guardarEdicion(); const v = $('#gx'); if(v) v.classList.remove('abierto'); if(this.cifrado() && this.pideSiempre()){ this._olvidar(); this.pintarBoton(); } Tickets.pintar && Tickets.pintar(); },
  /* Pestañas como las de una agenda de papel: de colores, con las esquinas de arriba redondeadas */
  TAB_COLS: [['#f0c4e0','Rosa'],['#ff9fbf','Fresa'],['#ddd6f6','Lila'],['#ffd5bf','Melocotón'],['#f8c9c4','Salmón'],['#c8ead8','Menta'],
    ['#cfe4f7','Cielo'],['#fbe3a0','Vainilla'],['#d5eab4','Pistacho'],['#e4d2f2','Lavanda'],['#eadcc8','Arena'],['#bfe6e3','Agua']],
  colorTab(t, i){ return t.color || this.TAB_COLS[i % this.TAB_COLS.length][0]; },
  pintarTabs(){
    const ts = this.tabs(), a = this.tabActiva(), n = id => this.todos().filter(x => !x.ok && this.tabDe(x) === id).length;
    const box = $('#gxTabs'), ia = ts.findIndex(t => t.id === a);
    box.style.setProperty('--tca', ia >= 0 ? this.colorTab(ts[ia], ia) : 'var(--line)');
    box.innerHTML = ts.map((t, i) => `<button class="gx-tab ${t.id === a ? 'on' : ''}" data-tab="${t.id}" style="--tc:${this.colorTab(t, i)};z-index:${t.id === a ? 50 : ts.length - i}">${esc(t.nombre)}${n(t.id) ? `<small>${n(t.id)}</small>` : ''}${t.id === a ? '<em>▾</em>' : ''}</button>`).join('')
      + `<button class="gx-tab gx-tab-mas" data-tabnueva>＋ ${ts.length ? 'Pestaña' : 'Crear pestañas'}</button>` + (ts.length ? '<button class="gx-tab gx-tab-mas" data-tabcolores>🎨 Colores</button>' : '') + '<button class="gx-tab gx-tab-mas" data-tabrecuperar>🛟 Recuperar</button>';
    const on = $('#gxTabs .gx-tab.on'); if(on && !this._tabVisto){ on.scrollIntoView({ inline:'center', block:'nearest' }); this._tabVisto = true; }
  },
  /* Mover pestañas: mantener pulsada un momento (se levanta), arrastrar y soltar. El orden se guarda.
     Con el dedo, la fila de pestañas se desplaza «a mano» para que el móvil no se lleve el gesto. */
  arrastrarTabs(box){
    let tm = null, drag = null, sx = 0, sy = 0, lx = 0, lt = 0, vel = 0, movido = false, scr = null, inercia = null;
    const parar = () => { clearTimeout(tm); tm = null; };
    const levantar = t => { tm = null; drag = { el:t }; this._noClick = true; t.classList.add('arr'); box.classList.add('arrastrando');
      try{ navigator.vibrate && navigator.vibrate(18); }catch(e){} };
    const empezar = (t, x, y) => { sx = lx = x; sy = y; lt = Date.now(); vel = 0; movido = false; parar(); cancelAnimationFrame(inercia); tm = setTimeout(() => levantar(t), 280); };
    const mover = x => {
      const otras = $$('.gx-tab[data-tab]', box).filter(o => o !== drag.el);
      const antes = otras.find(o => { const r = o.getBoundingClientRect(); return x < r.left + r.width / 2; });
      const ref = antes || $('.gx-tab-mas', box); if(drag.el.nextElementSibling !== ref) box.insertBefore(drag.el, ref);
      const R = box.getBoundingClientRect(); clearInterval(scr); scr = null;
      if(x < R.left + 40 || x > R.right - 40){ const d = x < R.left + 40 ? -9 : 9; scr = setInterval(() => { box.scrollLeft += d; }, 30); }
    };
    const soltar = async () => {
      parar(); clearInterval(scr); scr = null;
      if(movido){ this._noClick = true; setTimeout(() => { if(!drag) this._noClick = false; }, 120); }
      if(!drag){
        // un poco de inercia al soltar después de desplazar
        if(movido && Math.abs(vel) > .2){ let v = vel * 16; const paso = () => { box.scrollLeft -= v; v *= .93; if(Math.abs(v) > .5) inercia = requestAnimationFrame(paso); }; inercia = requestAnimationFrame(paso); }
        return; }
      const el = drag.el; drag = null; el.classList.remove('arr'); box.classList.remove('arrastrando');
      setTimeout(() => { this._noClick = false; }, 120);
      const ts = this.tabs(), nuevo = $$('.gx-tab[data-tab]', box).map(o => ts.find(t => t.id === o.dataset.tab)).filter(Boolean);
      if(nuevo.length === ts.length && nuevo.some((t, i) => t.id !== ts[i].id)){
        // cada pestaña conserva su color al cambiar de sitio
        await this.guardarTabs(nuevo.map(t => ({ ...t, color:this.colorTab(t, ts.indexOf(t)) }))); toast('↔️ Pestaña movida. El orden queda guardado', null, null, 1300);
      }
      this.pintarTabs();
    };
    // dedo
    box.addEventListener('touchstart', e => { const t = e.target.closest('.gx-tab[data-tab]'); if(t && e.touches.length === 1) empezar(t, e.touches[0].clientX, e.touches[0].clientY); else parar(); }, { passive:true });
    box.addEventListener('touchmove', e => {
      if(!tm && !drag && !movido && !e.target.closest('.gx-tab[data-tab]')) return;
      const p = e.touches[0]; e.preventDefault();
      if(drag){ mover(p.clientX); return; }
      const dx = p.clientX - lx, now = Date.now(); box.scrollLeft -= dx; vel = dx / Math.max(1, now - lt); lx = p.clientX; lt = now;
      if(Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10){ movido = true; parar(); }
    }, { passive:false });
    box.addEventListener('touchend', soltar); box.addEventListener('touchcancel', soltar);
    // ratón
    box.addEventListener('mousedown', e => { const t = e.target.closest('.gx-tab[data-tab]'); if(t && e.button === 0) empezar(t, e.clientX, e.clientY); });
    box.addEventListener('mousemove', e => { if(drag){ e.preventDefault(); mover(e.clientX); } else if(tm && (Math.abs(e.clientX - sx) > 6 || Math.abs(e.clientY - sy) > 6)) parar(); });
    document.addEventListener('mouseup', () => { if(drag || tm) soltar(); });
    box.addEventListener('contextmenu', e => { if(e.target.closest('.gx-tab')) e.preventDefault(); });
  },
  // 🎨 Colores: todas las pestañas, para cambiar el color de cada una
  coloresTabs(){
    const ts = this.tabs();
    const p = popMio(`<h3 class="mp-h">🎨 Colores de las pestañas</h3><p class="mp-p">Toca una pestaña para elegir su color.</p>
      <div class="gx-mc-tabs">${ts.map((t, i) => `<button data-ct="${t.id}" style="--tc:${this.colorTab(t, i)}"><span>📑 ${esc(t.nombre)}</span><small>${t.color ? (this.TAB_COLS.find(c => c[0] === t.color) || ['', 'Elegido'])[1] : 'Automático'}</small></button>`).join('')}</div>
      <div class="mp-fila"><button class="mp-b mp-pri" data-x>Listo</button></div>`);
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return; if(b.dataset.ct){ this.colorDeTab(b.dataset.ct, true); } else cerrarPopMio(); };
  },
  async colorDeTab(id, volver){
    const ts = this.tabs(), i = ts.findIndex(x => x.id === id); if(i < 0) return;
    const act = this.colorTab(ts[i], i);
    const p = popMio(`<h3 class="mp-h">🎨 Color de «${esc(ts[i].nombre)}»</h3>
      <div class="gx-tcols">${this.TAB_COLS.map(([c, n]) => `<button data-c="${c}" class="${c === act ? 'on' : ''}" style="--tc:${c}" title="${n}"><i></i><span>${n}</span></button>`).join('')}</div>
      <div class="mp-fila"><button class="mp-b" data-c="auto">Automático</button><button class="mp-b mp-pri" data-c="x">Listo</button></div>`);
    p.onclick = async e => { const b = e.target.closest('[data-c]'); if(!b) return; const c = b.dataset.c; cerrarPopMio(); if(c === 'x'){ if(volver) this.coloresTabs(); return; }
      const t2 = [...this.tabs()], j = t2.findIndex(x => x.id === id); if(j < 0) return;
      t2[j] = { ...t2[j] }; if(c === 'auto') delete t2[j].color; else t2[j].color = c;
      await this.guardarTabs(t2); this.pintarTabs(); toast('🎨 Color cambiado', null, null, 1000); if(volver) this.coloresTabs(); };
  },
  pedirNombreTab(tit, val){
    return new Promise(ok => {
      const usados = this.tabs().map(t => norm(t.nombre));
      const p = popMio(`<h3 class="mp-h">${tit}</h3><input class="mp-input" id="gxTabNom" value="${esc(val || '')}" placeholder="Nombre de la pestaña" maxlength="30" autocomplete="off">
        <div class="mp-p" style="margin-top:10px">O toca un mes:</div>
        <div class="gx-meses">${MESES_C.map(m => `<button data-mes="${m}" class="${usados.includes(norm(m)) ? 'usado' : ''}">${m}</button>`).join('')}</div>
        <button class="mp-op" data-doce><span class="mp-ic">📅</span><span><b>Crear los 12 meses de golpe</b><small>Enero, Febrero… Diciembre (los que falten)</small></span></button>
        <div class="mp-fila"><button class="mp-b" data-x>Cancelar</button><button class="mp-b mp-pri" data-ok>Guardar</button></div>`);
      if(val) $('[data-doce]', p).remove();
      p.parentNode._alCerrar = () => ok(null);
      const i = $('#gxTabNom', p); setTimeout(() => i.focus(), 150);
      i.onkeydown = e => { if(e.key === 'Enter') $('[data-ok]', p).click(); };
      p.onclick = e => { const b = e.target.closest('button'); if(!b) return;
        if(b.dataset.mes){ i.value = b.dataset.mes; return; }
        const fin = v => { p.parentNode._alCerrar = null; cerrarPopMio(); ok(v); };
        if('doce' in b.dataset) fin('__12');
        else if('ok' in b.dataset){ const v = i.value.trim(); if(!v){ i.focus(); return; } fin(v); }
        else if('x' in b.dataset) fin(null); };
    });
  },
  async nuevaTab(){
    await this.guardarEdicion();
    const n = await this.pedirNombreTab('＋ Nueva pestaña', ''); if(!n) return;
    const ts = [...this.tabs()];
    if(n === '__12'){ for(const mes of MESES_C) if(!ts.some(t => norm(t.nombre) === norm(mes))) ts.push({ id:'tb_' + nuevoId('t'), nombre:mes });
      await this.guardarTabs(ts);
      const hoy = ts.find(t => norm(t.nombre) === norm(MESES_C[new Date().getMonth()])); if(hoy) lsSet('ph3-gx-tab', hoy.id);
      this.pintar(); toast('📅 Pestañas de los 12 meses creadas'); return; }
    if(ts.some(t => norm(t.nombre) === norm(n))){ toast('Ya hay una pestaña «' + n + '»'); return; }
    const t = { id:'tb_' + nuevoId('t'), nombre:n }; ts.push(t); await this.guardarTabs(ts);
    lsSet('ph3-gx-tab', t.id); this._tabVisto = false; this.pintar(); toast('📑 Pestaña «' + n + '» creada');
  },
  async opcionesTab(id){
    const t = this.tabs().find(x => x.id === id); if(!t) return;
    const n = this.todos().filter(x => this.tabDe(x) === id).length;
    const p = popMio(`<h3 class="mp-h">📑 ${esc(t.nombre)}</h3>
      <button class="mp-op" data-a="nom"><span class="mp-ic">✏️</span><span><b>Cambiar el nombre</b></span></button>
      <button class="mp-op" data-a="color"><span class="mp-ic">🎨</span><span><b>Color de la pestaña</b></span></button>
      <button class="mp-op" data-a="izq"><span class="mp-ic">⬅️</span><span><b>Mover a la izquierda</b></span></button>
      <button class="mp-op" data-a="der"><span class="mp-ic">➡️</span><span><b>Mover a la derecha</b></span></button>
      <button class="mp-op" data-a="borrar"><span class="mp-ic">🗑️</span><span><b>Borrar la pestaña</b><small>${n ? 'Y sus ' + n + (n === 1 ? ' nota' : ' notas') : 'Está vacía'}</small></span></button>
      <div class="mp-fila"><button class="mp-b" data-a="x">Cerrar</button></div>`);
    p.onclick = async e => { const b = e.target.closest('[data-a]'); if(!b) return; const a = b.dataset.a; cerrarPopMio();
      const ts = [...this.tabs()], i = ts.findIndex(x => x.id === id);
      if(a === 'nom'){ const v = await this.pedirNombreTab('✏️ Nombre de la pestaña', t.nombre); if(v && v !== '__12'){ ts[i] = { ...ts[i], nombre:v }; await this.guardarTabs(ts); this.pintar(); } }
      else if(a === 'color') this.colorDeTab(id);
      else if(a === 'izq' || a === 'der'){ const j = a === 'izq' ? i - 1 : i + 1; if(j < 0 || j >= ts.length) return; [ts[i], ts[j]] = [ts[j], ts[i]]; await this.guardarTabs(ts); this.pintar(); }
      else if(a === 'borrar'){
        if(!await confirmarMio('Borrar pestaña', n ? `¿Borrar la pestaña «${esc(t.nombre)}» y sus ${n} ${n === 1 ? 'nota' : 'notas'}?` : `¿Borrar la pestaña «${esc(t.nombre)}»?`, 'Borrar')) return;
        const notas = this.todos().filter(x => this.tabDe(x) === id), copiaTabs = [...ts];
        for(const x of notas) await this._quitar(x.id);
        await this.guardarTabs(ts.filter(x => x.id !== id)); this.pintar();
        toast('🗑 Pestaña borrada', 'Deshacer', async () => { await this.guardarTabs(copiaTabs); for(const x of notas) await this._poner(x.id, x); lsSet('ph3-gx-tab', id); this.pintar(); toast('↩️ La pestaña vuelve a estar'); }, 6000);
        setTimeout(() => { notas.forEach(x => { if(!this.uno(x.id)) Mio.quitarFotos(x.fotos || []); }); }, 8000);
      } };
  },
  pintarCols(){
    const n = c => this.todos().filter(x => !x.ok && (x.color || '') === c).length;   // en todas las pestañas
    // V20.13: lista desplegable con todas las pestañas, para saltar rápido de una a otra
    const ts = this.tabs(), act = this.global() ? '' : this.tabActiva(), np = id => this.todos().filter(x => !x.ok && this.tabDe(x) === id).length;
    const sel = ts.length > 1 ? `<label class="gx-tabsel" aria-label="Ir a una pestaña"><span>📑</span><select id="gxTabSel">${act ? '' : '<option value="" selected>Pestañas…</option>'}${ts.map(t => `<option value="${t.id}" ${t.id === act ? 'selected' : ''}>${esc(t.nombre)}${np(t.id) ? ' (' + np(t.id) + ')' : ''}</option>`).join('')}</select><em>▾</em></label>` : '';
    $('#gxCols').innerHTML = sel + `<button data-f="" class="${!this.filtro ? 'on' : ''}">Todas</button>` + this.COLORES.slice(1).map(([c, t, h]) =>
      `<button data-f="${c}" class="${this.filtro === c ? 'on' : ''}" aria-label="${t}"><i style="background:${h}"></i>${n(c) || ''}</button>`).join('');
    const s = $('#gxTabSel');
    if(s) s.onchange = async () => { const id = s.value; if(!id) return; await this.guardarEdicion(); this.filtro = ''; this.q = ''; const q = $('#gxQ'); if(q) q.value = '';
      lsSet('ph3-gx-tab', id); this.pintar(); const on = $('#gxTabs .gx-tab.on'); if(on) on.scrollIntoView({ inline:'center', block:'nearest', behavior:'smooth' }); };
  },
  /* ---------- Cada nota: «¿Qué es?» (con su importe) y debajo sus líneas; cada importe con su casilla para tacharlo ---------- */
  RE_IMP: /^(.*?)\s*(\d+(?:[.,]\d{1,2})?)\s*€\s*$/,
  titulo(x){ return ((x.texto || '').split('\n')[0] || ''); },
  lineasDe(x){
    if(Array.isArray(x.lineas)) return x.lineas;
    return (x.texto || '').split('\n').slice(1).map(t => { const m = t.match(this.RE_IMP); return m ? { t:m[1], imp:this.numero(m[2]), ok:false } : { t, imp:null, ok:false }; });   // las notas de antes
  },
  importes(x){ const out = []; if(x.importe != null) out.push({ imp:x.importe, ok:!!x.okTit }); this.lineasDe(x).forEach(l => { if(l.imp != null) out.push({ imp:l.imp, ok:!!l.ok }); }); return out; },
  sumas(x){ const l = this.importes(x); return { n:l.length, todo:l.reduce((a, i) => a + i.imp, 0), pend:l.filter(i => !i.ok).reduce((a, i) => a + i.imp, 0) }; },
  casilla(k, imp, ok, ed){ return `<span class="gx-imp">${dinero(imp)}</span><button class="gx-tick ${ok ? 'on' : ''}" ${ed ? 'data-etick' : `data-tachar="${k}"`} aria-label="${ok ? 'Quitar la marca' : 'Marcar (tachar)'}">${ok ? '✓' : ''}</button>`; },
  filaEd(l){
    return `<div class="gx-lrow ${l.ok ? 'tach' : ''}"><span class="gx-lasa" aria-label="Coger y arrastrar para mover la línea">⠿</span><textarea class="gx-lt" rows="1" placeholder="Otra línea…" enterkeyhint="next">${esc(l.t || '')}</textarea>
      <label class="gx-impw"><input class="gx-limp" inputmode="decimal" enterkeyhint="next" placeholder="0,00" value="${l.imp != null ? l.imp.toFixed(2).replace('.', ',') : ''}" autocomplete="off"><span>€</span></label>
      <button class="gx-tick ${l.ok ? 'on' : ''}" data-etick aria-label="Marcar (tachar)" ${l.imp == null ? 'hidden' : ''}>${l.ok ? '✓' : ''}</button><button class="gx-lx" data-lborr aria-label="Borrar la línea">✕</button></div>`;
  },
  fila(x){
    const tit = this.titulo(x), ls = this.lineasDe(x), c = this.color(x.color), fotos = (x.fotos || []).map(f => ({ f, s:this.fotoSrc(f) })).filter(o => o.s);
    const ed = this.editando === x.id, S = this.sumas(x);
    const tots = S.n >= 2 ? `<div class="gx-tots"><small>Total ${dinero(S.todo)}</small><b>${dinero(S.pend)}</b></div>` : '';
    const fondo = x.fondo && x.color ? ` gx-fondo" style="--gxf:${c[2]}` : '';
    return `<div class="desl-fila gx-fila ${x.ok ? 'ok' : ''} ${ed ? 'ed' : ''}${fondo}" data-id="${x.id}"><div class="desl-del"><span>🗑 Eliminar</span></div><div class="desl-der"><span>↔️ Mover / copiar</span></div>
      <div class="desl-cara gx-cara">
        <button class="gx-check" data-check aria-label="${x.ok ? 'Desmarcar' : 'Marcar como hecha'}"></button>
        <div class="gx-cont">
          ${tots}${this.global() && this.tabs().length ? (tb => tb ? `<span class="gx-tabde" style="--tc:${this.colorTab(tb, this.tabs().indexOf(tb))}">📑 ${esc(tb.nombre)}</span>` : '')(this.tabs().find(t => t.id === this.tabDe(x))) : ''}
          ${ed ? `<div class="gx-erow ${x.okTit ? 'tach' : ''}"><textarea class="gx-t1" id="gxT1" rows="1" placeholder="¿Qué es?" enterkeyhint="next">${esc(tit)}</textarea>
                 <label class="gx-impw"><input class="gx-imp-in" id="gxImp" inputmode="decimal" enterkeyhint="next" placeholder="0,00" value="${x.importe != null ? x.importe.toFixed(2).replace('.', ',') : ''}" autocomplete="off"><span>€</span></label>
                 <button class="gx-tick ${x.okTit ? 'on' : ''}" data-etick id="gxTickT" aria-label="Marcar (tachar)" ${x.importe == null ? 'hidden' : ''}>${x.okTit ? '✓' : ''}</button></div>
                 <div class="gx-lineas" id="gxLineas">${[...ls, { t:'', imp:null, ok:false }].map(l => this.filaEd(l)).join('')}</div>`
               : `<div class="gx-ver" data-editar>
                   <div class="gx-l1 ${x.okTit && x.importe != null ? 'tach' : ''}">${tit ? `<b>${esc(tit)}</b>` : '<b class="gx-vacia">Nota vacía</b>'}${x.importe != null ? this.casilla('t', x.importe, x.okTit) : ''}</div>
                   ${ls.map((l, i) => `<div class="gx-li ${l.ok && l.imp != null ? 'tach' : ''}"><span class="gx-ltx">${esc(l.t) || '&nbsp;'}</span>${l.imp != null ? this.casilla(i, l.imp, l.ok) : ''}</div>`).join('')}</div>`}
          ${fotos.length ? `<div class="gx-fotos">${fotos.map(o => `<span class="gx-foto"><img src="${o.s}" alt="" data-ver="${o.f}">${ed ? `<button data-quitarfoto="${o.f}" aria-label="Quitar foto">✕</button>` : ''}</span>`).join('')}</div>` : ''}
          ${ed ? `<div class="gx-herr">
              <button class="gx-hb" data-hoy aria-label="Poner la fecha de hoy">📅</button>
              <button class="gx-hb gx-band" data-bandera aria-label="Color de la banderita" style="--bc:${c[2]}">${this.svgBandera(c[2])}</button>
              <button class="gx-hb" data-iconos aria-label="Poner un icono">✅</button>
              <button class="gx-hb gx-hbt" data-ins="€" aria-label="Poner €">€</button>
              <button class="gx-hb gx-hbt" data-ins="." aria-label="Poner un punto">.</button>
              <button class="gx-hb gx-hbt" data-lista aria-label="Lista con números o puntos">1≡</button>
              <button class="gx-hb" data-foto aria-label="Añadir foto">📷</button>
              <button class="gx-hb gx-intro" data-intro aria-label="Siguiente (como la tecla Intro)">↵ Siguiente</button>
              <button class="gx-hb gx-listo" data-listo>Listo</button>
            </div>` : ''}
        </div>
        ${!ed && x.color ? `<span class="gx-flag" aria-label="${c[1]}">${this.svgBandera(c[2])}</span>` : ''}
      </div></div>`;
  },
  svgBandera(col){ const r = col === 'transparent'; return `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 21V4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 4h11l-2 4 2 4H5" fill="${r ? 'none' : col}" stroke="${r ? 'currentColor' : col}" stroke-width="2" stroke-linejoin="round"/></svg>`; },
  pintar(){
    if(!$('#gx')) return;
    const c = $('#gxCuerpo'), sc = c.scrollTop, { pend, hechos } = this.ordenados(), total = this.deTab().length;
    this.pintarTabs(); this.pintarCols();
    const busc = this.global(), nRes = pend.length + hechos.length, tb = this.tabs().find(t => t.id === this.tabActiva());
    const queBusca = [this.q.trim() ? '«' + esc(this.q.trim()) + '»' : '', this.filtro ? 'color ' + esc(this.color(this.filtro)[1].toLowerCase()) : ''].filter(Boolean).join(' y ');
    c.innerHTML = (busc ? `<p class="gx-bus-pista">🔎 ${nRes ? nRes + (nRes === 1 ? ' nota' : ' notas') + ' con ' + queBusca + ' en todas las pestañas · toca una para ir a ella' : 'No hay ninguna nota con ' + queBusca + ' en ninguna pestaña'}</p>` : '')
      + pend.map(x => this.fila(x)).join('')
      + (hechos.length ? `<div class="gx-sep">✓ Hechas · ${hechos.length}</div>` + hechos.map(x => this.fila(x)).join('') : '')
      + (busc ? '' : `<button class="gx-nada gx-nueva-abajo" data-nueva>Pulsa <b>＋</b> para añadir ${total ? 'otra nota' : 'tu primera nota'}${tb ? ' en «' + esc(tb.nombre) + '»' : ''}</button>`)
      + (total || busc ? '<p class="desl-pista">👈 Desliza una nota a la izquierda para eliminarla · a la derecha 👉 para moverla o copiarla · ✋ mantenla pulsada y arrástrala para ponerla más arriba o más abajo</p>' : '');
    c.scrollTop = sc;
    $$('#gxCuerpo textarea').forEach(t => this.auto(t));
    // arriba: la suma de todo lo que se ve y lo que falta (lo no tachado de las notas sin hacer)
    const vis = [...pend, ...hechos], todo = vis.reduce((a, x) => a + this.sumas(x).todo, 0), falta = pend.reduce((a, x) => a + this.sumas(x).pend, 0), hay = vis.some(x => this.sumas(x).n);
    const tt = $('#gxTotal'); if(tt){ tt.hidden = !hay; tt.innerHTML = hay ? `Total: <b>${dinero(todo)}</b>${falta !== todo ? ` · sin tachar: <b>${dinero(falta)}</b>` : ''}` : ''; }
  },
  // deslizar una nota a la derecha: moverla o copiarla a otra pestaña
  moverCopiar(id){
    const x = this.uno(id); if(!x) return;
    const ts = this.tabs(); if(!ts.length){ toast('Crea antes alguna pestaña (＋ Pestaña)'); return; }
    let modo = 'mover';
    const p = popMio(`<h3 class="mp-h">↔️ «${esc(this.titulo(x) || 'Nota')}»</h3>
      <div class="seg gx-mc-seg"><button data-modo="mover" class="on">↔️ Trasladar a</button><button data-modo="copiar">⧉ Copiar a</button></div>
      <p class="mp-p" id="gxMcAyuda" style="margin:8px 2px">La nota se va a la pestaña que elijas.</p>
      <div class="gx-mc-tabs">${ts.map((t, i) => `<button data-to="${t.id}" style="--tc:${this.colorTab(t, i)}" ${t.id === this.tabDe(x) ? 'class="actual"' : ''}><span>📑 ${esc(t.nombre)}</span>${t.id === this.tabDe(x) ? '<small>Ahora está aquí</small>' : ''}</button>`).join('')}</div>
      <div class="mp-fila"><button class="mp-b" data-x>Cancelar</button></div>`);
    p.onclick = async e => {
      const b = e.target.closest('button'); if(!b) return;
      if(b.dataset.modo){ modo = b.dataset.modo; $$('[data-modo]', p).forEach(o => o.classList.toggle('on', o === b)); $('#gxMcAyuda', p).textContent = modo === 'mover' ? 'La nota se va a la pestaña que elijas.' : 'Se hace una copia en la pestaña que elijas; la nota sigue aquí.'; return; }
      if('x' in b.dataset){ cerrarPopMio(); return; }
      const to = b.dataset.to; if(!to) return;
      const tn = (ts.find(t => t.id === to) || {}).nombre || '';
      if(modo === 'mover'){ if(to === this.tabDe(x)){ toast('Ya está en «' + tn + '»'); return; } cerrarPopMio(); x.tab = to; x.orden = Date.now(); await this.poner(x); this.pintar(); toast('↔️ Trasladada a «' + tn + '»', 'Ir', () => { lsSet('ph3-gx-tab', to); this.pintar(); }, 5000); }
      else { cerrarPopMio(); const c = JSON.parse(JSON.stringify(x)); c.id = 'gx_' + nuevoId('g'); c.tab = to; c.creado = c.orden = Date.now(); c.fotos = [];
        for(const f of x.fotos || []){ const src = this.fotoSrc(f); if(src) c.fotos.push(await this.ponerFoto(src)); }
        await this.poner(c); this.pintar(); toast('⧉ Copiada a «' + tn + '»', 'Ir', () => { lsSet('ph3-gx-tab', to); this.pintar(); }, 5000); }
    };
  },
  // desde la búsqueda: ir a la pestaña de la nota, quitar la búsqueda y señalarla
  irANota(id){
    const x = this.uno(id); if(!x) return;
    const tb = this.tabDe(x); if(tb) lsSet('ph3-gx-tab', tb);
    this.q = ''; $('#gxQ').value = ''; this.filtro = ''; this._tabVisto = false; this.pintar();
    const f = $(`#gxCuerpo .gx-fila[data-id="${id}"]`);
    if(f){ f.scrollIntoView({ block:'center', behavior:'smooth' }); f.classList.add('gx-brilla'); setTimeout(() => f.classList.remove('gx-brilla'), 2200); }
    const t = this.tabs().find(t => t.id === tb); if(t) toast('📑 ' + t.nombre, null, null, 1300);
  },
  auto(t){ t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; },

  /* ---------- Editar ---------- */
  async nueva(){
    await this.guardarEdicion();
    const x = { id:'gx_' + nuevoId('g'), tipo:'gasto', texto:'', lineas:[], ok:false, color:'', fotos:[], creado:Date.now(), orden:Date.now() };
    const vis = $('#gxTabs .gx-tab.on'), tb = (vis && vis.dataset.tab) || this.tabActiva(); if(tb){ x.tab = tb; lsSet('ph3-gx-tab', tb); }   // en la pestaña que se ve
    await this.poner(x);
    this.q = ''; $('#gxQ').value = ''; this.filtro = '';
    this.editar(x.id); $('#gxCuerpo').scrollTop = 0;
  },
  editar(id, foco){
    if(this.editando === id) return;
    this.editando = id; this.pintar();
    const t1 = $('#gxT1'), lts = $$('#gxLineas .gx-lt'), conTexto = lts.filter(t => t.value.trim());
    const f = foco || (t1 && !t1.value.trim() ? t1 : conTexto.length ? conTexto[conTexto.length - 1] : t1);
    if(f){ f.focus(); try{ f.setSelectionRange(f.value.length, f.value.length); }catch(e){} this._focoEl = f; }
  },
  async guardarEdicion(){
    const id = this.editando; if(!id) return;
    const x = this.uno(id); if(!x) { this.editando = null; return; }
    const v = this.leerCampos(x); this.editando = null;
    if(!v.texto.trim() && v.importe == null && !v.lineas.some(l => l.imp != null) && !(x.fotos || []).length){ await this._quitar(x.id); return; }     // nota vacía: fuera
    if(this.aplicar(x, v)) await this.poner(x);
  },
  aplicar(x, v){
    const antes = JSON.stringify([x.texto, x.importe != null ? x.importe : null, !!x.okTit, x.lineas || null]);
    x.texto = v.texto; if(v.importe == null){ delete x.importe; delete x.okTit; } else { x.importe = v.importe; x.okTit = v.okTit; } x.lineas = v.lineas;
    return antes !== JSON.stringify([x.texto, x.importe != null ? x.importe : null, !!x.okTit, x.lineas]);
  },
  // lo que hay escrito en la nota que se edita
  leerCampos(x){
    const t1 = $('#gxT1');
    if(!t1) return { texto:x.texto || '', importe:x.importe != null ? x.importe : null, okTit:!!x.okTit, lineas:this.lineasDe(x) };
    const tit = t1.value.replace(/\n/g, ' ').trim(), imp = this.numero($('#gxImp').value);
    const lineas = $$('#gxLineas .gx-lrow').map(r => ({ t:$('.gx-lt', r).value.replace(/\n/g, ' ').replace(/\s+$/, ''), imp:this.numero($('.gx-limp', r).value), ok:$('.gx-tick', r).classList.contains('on') }))
      .filter(l => l.t.trim() || l.imp != null).map(l => ({ ...l, ok:l.imp != null && l.ok }));
    const texto = [tit, ...lineas.map(l => l.t + (l.imp != null ? ' ' + l.imp.toFixed(2).replace('.', ',') + ' €' : ''))].join('\n').replace(/\s+$/, '');
    return { texto, importe:imp, okTit:imp != null && $('#gxTickT').classList.contains('on'), lineas };
  },
  numero(v){ v = String(v || '').replace(/[€\s]/g, ''); if(!v) return null; if(/,/.test(v)) v = v.replace(/\./g, '').replace(',', '.'); const n = parseFloat(v); return isNaN(n) ? null : Math.round(n * 100) / 100; },
  formatoImp(im){ const n = this.numero(im.value); im.value = n == null ? '' : n.toFixed(2).replace('.', ',');
    const tk = im.closest('.gx-lrow, .gx-erow').querySelector('.gx-tick'); if(tk){ tk.hidden = n == null; if(n == null){ tk.classList.remove('on'); tk.textContent = ''; } } },
  // Intro: del texto salta a su importe; del importe (con o sin número) baja a la línea siguiente
  teclas(e){
    const t = e.target, fila = t.closest && t.closest('.gx-lrow');
    if(e.key === 'Backspace' && t.classList.contains('gx-lt') && !t.value && fila && $$('#gxLineas .gx-lrow').length > 1 && !$('.gx-limp', fila).value){
      e.preventDefault(); const prev = fila.previousElementSibling; fila.remove(); const f = prev ? $('.gx-lt', prev) : $('#gxT1'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); this._focoEl = f; return; }
    if(e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if(t.id === 'gxT1'){ const im = $('#gxImp'); if(t.value.trim()){ im.focus(); im.select(); } else this.irA($('#gxLineas .gx-lt')); }
    else if(t.id === 'gxImp'){ this.formatoImp(t); this.irA($('#gxLineas .gx-lt')); }
    else if(t.classList.contains('gx-lt')){ const im = $('.gx-limp', fila); im.focus(); im.select(); }
    else if(t.classList.contains('gx-limp')){
      this.formatoImp(t);
      let sig = fila.nextElementSibling;
      if(!sig || $('.gx-lt', sig).value.trim()){
        const m = $('.gx-lt', fila).value.match(this.RE_NUM), pre = m ? (+m[1] + 1) + '. ' : this.RE_PTO.test($('.gx-lt', fila).value) ? '• ' : '';   // la lista sigue
        fila.insertAdjacentHTML('afterend', this.filaEd({ t:pre, imp:null, ok:false })); sig = fila.nextElementSibling;
      }
      this.irA($('.gx-lt', sig));
    }
  },
  irA(t){ if(!t) return; t.focus(); t.setSelectionRange(t.value.length, t.value.length); this._focoEl = t; this.auto(t); },
  async tachar(id, k){
    const x = this.uno(id); if(!x) return;
    if(k === 't') x.okTit = !x.okTit;
    else { const ls = this.lineasDe(x).map(l => ({ ...l })), l = ls[+k]; if(!l) return; l.ok = !l.ok; x.lineas = ls; }
    await this.poner(x); this.pintar();
  },
  async marcar(id){
    await this.guardarEdicion();
    const x = this.uno(id); if(!x) return;
    x.ok = !x.ok; x.hecho = x.ok ? Date.now() : null; if(!x.ok) x.orden = Date.now();
    await this.poner(x); this.pintar();
  },
  /* La banderita: al tocarla salen los colores; se elige uno y, si quieres, «toda la nota de color» */
  banderaTap(id){
    const x = this.uno(id); if(!x) return;
    const pal = $('#gxPaleta'); if(pal){ pal.remove(); return; }
    const herr = $(`#gxCuerpo .gx-fila[data-id="${id}"] .gx-herr`); if(!herr) return;
    const d = document.createElement('div'); d.className = 'gx-paleta'; d.id = 'gxPaleta';
    d.innerHTML = this.COLORES.map(([k, n, h]) => `<button data-pcol="${k}" class="${(x.color || '') === k ? 'on' : ''}" aria-label="${n}" title="${n}"><i style="background:${h === 'transparent' ? '#fff' : h}">${k ? '' : '✕'}</i></button>`).join('')
      + `<label class="gx-pfondo"><input type="checkbox" id="gxPFondo" ${x.fondo && x.color ? 'checked' : ''}><span>🎨 Toda la nota de color</span></label>`;
    herr.after(d);
    d.addEventListener('pointerdown', e => { if(e.target.closest('button')) e.preventDefault(); });
    d.onclick = async e => { const b = e.target.closest('[data-pcol]'); if(!b) return; await this.bandera(id, 'poner', b.dataset.pcol); $$('[data-pcol]', d).forEach(o => o.classList.toggle('on', o === b)); };
    $('#gxPFondo', d).onchange = async ev => { const y = this.uno(id); if(!y) return; if(!y.color){ ev.target.checked = false; toast('Primero elige un color'); return; } if(!!y.fondo !== ev.target.checked) await this.bandera(id, 'fondo'); };
  },
  async bandera(id, que, col){
    const x = this.uno(id); if(!x) return;
    this.aplicar(x, this.leerCampos(x));
    let msg;
    if(que === 'poner'){ x.color = col || ''; if(!x.color) x.fondo = false; msg = x.color ? '🚩 ' + this.color(x.color)[1] : 'Sin color'; }
    else if(que === 'fondo'){
      if(!x.color){ x.fondo = false; msg = 'Primero elige un color (dos toques en la banderita)'; }
      else { x.fondo = !x.fondo; msg = x.fondo ? '🎨 Toda la nota en ' + this.color(x.color)[1].toLowerCase() : 'La nota vuelve a ser blanca'; }
    } else {
      const i = this.COLORES.findIndex(c => c[0] === (x.color || '')); x.color = this.COLORES[(i + 1) % this.COLORES.length][0];
      if(!x.color) x.fondo = false;
      msg = x.color ? '🚩 ' + this.color(x.color)[1] : 'Sin color';
    }
    await this.poner(x);
    const c = this.color(x.color), b = $('#gxCuerpo .gx-band'); if(b){ b.innerHTML = this.svgBandera(c[2]); b.style.setProperty('--bc', c[2]); }
    const f = $(`#gxCuerpo .gx-fila[data-id="${id}"]`); if(f){ f.classList.toggle('gx-fondo', !!(x.fondo && x.color)); f.style.setProperty('--gxf', c[2]); }
    this.pintarCols();
    toast(msg, null, null, que === 'fondo' ? 1600 : 1000);
  },
  // poner un texto donde está el cursor
  foco(){ const f = this._focoEl; return f && document.body.contains(f) ? f : ($('#gxLineas .gx-lt') || $('#gxT1')); },
  insertar(txt){
    const t = this.foco(); if(!t) return;
    const a = t.selectionStart != null ? t.selectionStart : t.value.length, b = t.selectionEnd != null ? t.selectionEnd : a;
    t.value = t.value.slice(0, a) + txt + t.value.slice(b); t.focus(); t.setSelectionRange(a + txt.length, a + txt.length); if(t.tagName === 'TEXTAREA') this.auto(t);
  },
  ponerHoy(){ const d = new Date(); this.insertar(String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(2)); },
  iconos(){
    const t = this.foco(); const sel = t ? [t.selectionStart, t.selectionEnd] : null;
    const hj = hojaMio('✅ Poner un icono', `<div class="es-iconos">${Escribir.ICONOS.map(i => `<button data-i="${i}">${i}</button>`).join('')}</div><button class="sh-btn" data-a="x">Cerrar</button>`, 'es-ico');
    hj.onclick = ev => { const b = ev.target.closest('[data-i],[data-a]'); if(!b) return;
      if(b.dataset.i){ const t2 = this.foco(); if(t2 && sel) t2.setSelectionRange(sel[0], sel[1]); this.insertar(b.dataset.i); const t3 = this.foco(); if(t3){ sel[0] = sel[1] = t3.selectionStart; t3.blur(); } toast(b.dataset.i + ' puesto', null, null, 900); }
      else { cerrarHojaMio(); const t4 = this.foco(); if(t4) t4.focus(); } };
  },
  /* ---------- V20 · Líneas de la nota: subir, bajar y borrar (con Deshacer) ---------- */
  lineaVacia(fila){ return !$('.gx-lt', fila).value.trim() && !$('.gx-limp', fila).value.trim(); },
  // si todas las líneas son una lista con números, se vuelven a numerar 1. 2. 3.
  renumerar(textos){ const ll = textos.filter(t => t.trim()); if(!ll.length || !ll.every(t => this.RE_NUM.test(t))) return textos; let n = 0; return textos.map(t => t.trim() ? (++n) + '. ' + t.replace(this.RE_NUM, '') : t); },
  renumerarEd(){ const ts = $$('#gxLineas .gx-lt'), nv = this.renumerar(ts.map(t => t.value)); ts.forEach((t, i) => { if(t.value !== nv[i]){ t.value = nv[i]; this.auto(t); } }); },
  moverLinea(b, dir){
    const fila = b.closest('.gx-lrow'); if(!fila || this.lineaVacia(fila)) return;
    const otra = dir < 0 ? fila.previousElementSibling : fila.nextElementSibling;
    if(!otra || this.lineaVacia(otra)){ toast(dir < 0 ? 'Ya es la primera' : 'Ya es la última', null, null, 900); return; }
    if(dir < 0) otra.before(fila); else otra.after(fila);
    this.renumerarEd();
    fila.classList.remove('gx-lbrilla'); void fila.offsetWidth; fila.classList.add('gx-lbrilla');
    fila.scrollIntoView({ block:'nearest', behavior:'smooth' });
  },
  textoDe(tit, lineas){ return [tit, ...lineas.map(l => l.t + (l.imp != null ? ' ' + l.imp.toFixed(2).replace('.', ',') + ' €' : ''))].join('\n').replace(/\s+$/, ''); },
  async borrarLinea(b, id){
    const fila = b.closest('.gx-lrow'), x = this.uno(id); if(!fila || !x) return;
    if(this.lineaVacia(fila)) return;
    const filas = $$('#gxLineas .gx-lrow'), idx = filas.slice(0, filas.indexOf(fila)).filter(f => !this.lineaVacia(f)).length;
    const dato = { t:$('.gx-lt', fila).value.replace(/\s+$/, ''), imp:this.numero($('.gx-limp', fila).value), ok:$('.gx-tick', fila).classList.contains('on') }; dato.ok = dato.imp != null && dato.ok;
    fila.style.transition = 'opacity .18s'; fila.style.opacity = '0';
    await new Promise(r => setTimeout(r, 180));
    fila.remove(); if(!$$('#gxLineas .gx-lrow').length) $('#gxLineas').insertAdjacentHTML('beforeend', this.filaEd({ t:'', imp:null, ok:false }));
    this.renumerarEd();
    this.aplicar(x, this.leerCampos(x)); await this.poner(x);
    toast('🗑 Línea borrada: «' + (dato.t.replace(this.RE_NUM, '').replace(this.RE_PTO, '') || dinero(dato.imp)) + '»', 'Deshacer', async () => {
      const y = this.uno(id); if(!y) return;
      if(this.editando === id) this.aplicar(y, this.leerCampos(y));
      const ls = this.lineasDe(y).map(l => ({ ...l })); ls.splice(Math.min(idx, ls.length), 0, dato);
      const tx = this.renumerar(ls.map(l => l.t)); ls.forEach((l, i) => l.t = tx[i]);
      y.lineas = ls; y.texto = this.textoDe(this.titulo(y), ls);
      await this.poner(y); this.pintar(); toast('↩️ La línea vuelve a estar', null, null, 1200);
    }, 5000);
  },
  // Lista en las líneas de debajo: 1.ª vez números (1. 2. 3.), 2.ª vez puntos (•), 3.ª vez nada
  RE_NUM: /^(\d+)\.\s/, RE_PTO: /^•\s/,
  lista(){
    const ts = $$('#gxLineas .gx-lt').filter(t => t.value.replace(this.RE_NUM, '').replace(this.RE_PTO, '').trim());
    if(!ts.length){ toast('Escribe primero alguna línea debajo'); return; }
    const modo = ts.every(t => this.RE_NUM.test(t.value)) ? 'pto' : ts.every(t => this.RE_PTO.test(t.value)) ? 'nada' : 'num';
    ts.forEach((t, i) => { const l = t.value.replace(this.RE_NUM, '').replace(this.RE_PTO, ''); t.value = modo === 'num' ? (i + 1) + '. ' + l : modo === 'pto' ? '• ' + l : l; this.auto(t); });
    const f = this.foco(); if(f) f.focus();
    toast(modo === 'num' ? '1. 2. 3. Lista con números' : modo === 'pto' ? '• Lista con puntos' : 'Sin lista', null, null, 1100);
  },
  async foto(id){
    const x = this.uno(id); if(!x) return; this.aplicar(x, this.leerCampos(x));
    const fs = await elegirFotos(false, true); if(!fs.length) return;
    toast('📷 Guardando foto…');
    for(const f of fs){ try{ const fid = await this.ponerFoto(await aligerarImg(f, 1400, .75)); x.fotos = [...(x.fotos || []), fid]; }catch(e){ toast('⚠️ No se ha podido añadir esa imagen'); } }
    await this.poner(x); this.pintar();
  },
  async quitarFoto(id, f){
    const x = this.uno(id); if(!x) return; this.aplicar(x, this.leerCampos(x));
    if(!await confirmarMio('Borrar foto', '¿Seguro que quieres borrar esta foto de la nota?', 'Borrar')){ return; }
    x.fotos = (x.fotos || []).filter(o => o !== f); await this.poner(x); await Mio.quitarFotos([f]); this.pintar();
  },
  async borrar(id){
    if(this.editando === id) this.editando = null;
    const x = this.uno(id); if(!x) return;
    await this._quitar(id); this.pintarCols();
    // V20.13: con el nombre de la nota, 5 segundos, y «Borrar ya» para no esperar
    const nom = (this.titulo(x) || 'Nota').trim().slice(0, 40) || 'Nota';
    toast('🗑 «' + nom + '» eliminada', 'Deshacer', async () => { await this._poner(x.id, x); this.pintar(); toast('↩️ «' + nom + '» vuelve a estar'); }, 5000, false, true);
    const tt = $('#toast'), ya = document.createElement('button'); ya.className = 'toast-ya'; ya.textContent = 'Borrar ya';
    ya.onclick = () => { tt.classList.remove('ver'); clearTimeout(_toastT); if(!this.uno(id)) Mio.quitarFotos(x.fotos || []); };
    tt.appendChild(ya);
    setTimeout(() => { if(!this.uno(id)) Mio.quitarFotos(x.fotos || []); }, 7000);
    setTimeout(() => this.pintar(), 260);
  },
  async renombrar(){
    const i = $('#gxTit'), n = i.value.trim() || 'Gastos'; i.value = n;
    if(n === this.nombre()) return;
    const m = this.meta(); m.nombre = n; await this._poner(m.id, m);
    this.pintarBoton(); toast('✏️ La lista se llama «' + n + '»', null, null, 1500);
  },
  pintarBoton(){ const b = $('#tkGastos'); if(b) b.innerHTML = `${this.cifrado() ? '🔒' : '💶'} <span>${esc(this.nombre())}</span>`; },

  /* ---------- V20.3 · Arrastrar para ordenar ----------
     Notas: mantener pulsada la nota un momento (se levanta) y arrastrarla arriba o abajo.
     Líneas de una nota (al editarla): coger el asa ⠿ de la izquierda y arrastrar. */
  // V20.14: con el dedo en la pantalla no se redibuja la lista (si no, el gesto de deslizar se perdía y la nota «volvía»)
  pintarSiSePuede(){ if(this._dedo){ this._pintarLuego = true; return; } this.pintar(); },
  enlazarArrastre(c){
    c.addEventListener('pointerdown', () => { this._dedo = true; this._dedoT = Date.now(); }, true);
    const soltar = () => { if(!this._dedo) return; this._dedo = false;
      if(this._pintarLuego){ this._pintarLuego = false; setTimeout(() => { if(this.abierto() && !this.editando && !this._ordenando && !this._dedo) this.pintar(); }, 400); } };
    document.addEventListener('pointerup', soltar, true); document.addEventListener('pointercancel', soltar, true);
    let D = null, R = null;
    const scr = () => c.scrollHeight > c.clientHeight ? c : document.scrollingElement;
    const bucle = () => { if(!R) return; const r = c.getBoundingClientRect(), m = 70, top = Math.max(r.top, 0), bot = Math.min(r.bottom, innerHeight);
      if(R.y < top + m) scr().scrollTop -= 10; else if(R.y > bot - m) scr().scrollTop += 10;
      colocar(); R.raf = requestAnimationFrame(bucle); };
    // las notas que se pueden ordenar: las de sin hacer (las de antes de «✓ Hechas»)
    const grupo = () => { if(R.tipo === 'linea') return $$('#gxLineas .gx-lrow').filter(x => x === R.el || !this.lineaVacia(x));
      const out = []; for(const n of c.children){ if(n.classList.contains('gx-sep')) break; if(n.classList.contains('gx-fila')) out.push(n); } return out; };
    const colocar = () => {
      const el = R.el, otros = grupo().filter(x => x !== el); let antes = null;
      for(const o of otros){ const r = o.getBoundingClientRect(); if(R.y < r.top + r.height / 2){ antes = o; break; } }
      if(antes){ if(el.nextElementSibling !== antes) antes.before(el); }
      else if(otros.length){ const ult = otros[otros.length - 1]; if(ult.nextElementSibling !== el) ult.after(el); }
      el.style.transform = ''; const top = el.getBoundingClientRect().top; el.style.transform = `translateY(${R.y - R.agarre - top}px)`;
    };
    const empezar = (el, tipo, y, pid, cap) => {
      const r = el.getBoundingClientRect(); R = { el, tipo, y, agarre:y - r.top, pid }; R.ini = grupo().indexOf(el);
      el.classList.add('gx-lev'); c.classList.add('gx-ordenando'); this._ordenando = true;
      try{ (cap || el).setPointerCapture(pid); }catch(_){}
      if(navigator.vibrate) try{ navigator.vibrate(15); }catch(_){}
      R.raf = requestAnimationFrame(bucle);
    };
    const acabar = async ok => {
      const r = R; R = null; cancelAnimationFrame(r.raf);
      r.el.classList.remove('gx-lev'); r.el.style.transform = ''; c.classList.remove('gx-ordenando'); this._ordenando = false; this._sinClick = Date.now();
      R = { tipo:r.tipo, el:r.el }; const ls = grupo(); R = null;
      if(!ok){ this.pintar(); return; }
      if(ls.indexOf(r.el) === r.ini) return;
      if(r.tipo === 'linea'){ this.renumerarEd(); r.el.classList.remove('gx-lbrilla'); void r.el.offsetWidth; r.el.classList.add('gx-lbrilla'); return; }
      // notas: se reparten sus «orden» (de mayor a menor) en el orden nuevo; las otras pestañas no cambian
      const xs = ls.map(f => this.uno(f.dataset.id)).filter(Boolean);
      const vals = xs.map(x => x.orden || x.creado || 0).sort((a, b) => b - a);
      for(let k = 1; k < vals.length; k++) if(vals[k] >= vals[k - 1]) vals[k] = vals[k - 1] - 1;
      for(const [k, x] of xs.entries()) if((x.orden || x.creado || 0) !== vals[k]){ x.orden = vals[k]; await this.poner(x); }
      this.pintar(); toast('↕️ Nota movida', null, null, 1000);
    };
    // en el iPhone: mientras se arrastra, la pantalla no se mueve con el dedo
    document.addEventListener('touchmove', e => { if(R) e.preventDefault(); }, { passive:false });
    c.addEventListener('contextmenu', e => { if(e.target.closest('.gx-cara') && !e.target.closest('.ed')) e.preventDefault(); });
    c.addEventListener('pointerdown', e => {
      if(R){ if(e.pointerId !== R.pid) return; acabar(true); return; }
      if(e.button > 0) return;
      // asa de una línea: se coge enseguida
      const asa = e.target.closest('.gx-lasa');
      if(asa){ e.preventDefault(); const row = asa.closest('.gx-lrow'); if(row && !this.lineaVacia(row)) empezar(row, 'linea', e.clientY, e.pointerId, asa); return; }
      // nota: mantener pulsada un momento
      const cara = e.target.closest('.gx-cara'); if(!cara || cara.closest('.ed') || this.editando || this.global()) return;
      if(e.target.closest('button,textarea,input,a,img,label,.gx-band')) return;
      const fila = cara.closest('.gx-fila'); if(!fila || fila.classList.contains('ok')) return;
      D = { fila, x:e.clientX, y:e.clientY, pid:e.pointerId, t:setTimeout(() => { if(D){ const d = D; D = null; empezar(d.fila, 'nota', d.y, d.pid, d.fila.querySelector('.gx-cara')); } }, 450) };
    });
    // mientras se arrastra, el «deslizar de lado» de la nota no se entera
    c.addEventListener('pointermove', e => { if(R && e.pointerId === R.pid){ e.stopPropagation(); e.preventDefault(); R.y = e.clientY; colocar(); } }, true);
    document.addEventListener('pointermove', e => {
      if(R && e.pointerId === R.pid){ e.preventDefault(); R.y = e.clientY; colocar(); return; }
      if(D && e.pointerId === D.pid && (Math.abs(e.clientX - D.x) > 8 || Math.abs(e.clientY - D.y) > 8)){ clearTimeout(D.t); D = null; }
    });
    const fin = e => { if(D && e.pointerId === D.pid){ clearTimeout(D.t); D = null; } if(R && e.pointerId === R.pid) acabar(e.type !== 'pointercancel'); };
    document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
    // V20.15: si el botón del ratón ya no está pulsado, o la ventana pierde el foco, se suelta todo (antes la app se podía quedar «congelada»)
    const soltarTodo = () => { if(D){ clearTimeout(D.t); D = null; } if(R){ const r = R; try{ (r.el && r.el.releasePointerCapture) && r.el.releasePointerCapture(r.pid); }catch(_){} acabar(false); } this._dedo = false; };
    this._soltarTodo = soltarTodo;
    document.addEventListener('pointermove', e => { if(R && e.pointerType === 'mouse' && e.buttons === 0) soltarTodo(); }, true);
    window.addEventListener('blur', soltarTodo); window.addEventListener('pagehide', soltarTodo);
    document.addEventListener('visibilitychange', () => { if(document.hidden) soltarTodo(); });
    setInterval(() => { if(this._dedo && !R && !D && Date.now() - (this._dedoT || 0) > 8000){ this._dedo = false; if(this._pintarLuego){ this._pintarLuego = false; if(this.abierto() && !this.editando) this.pintar(); } } }, 3000);
    // después de soltar no cuenta como toque (no se abre la nota)
    c.addEventListener('click', e => { if(Date.now() - (this._sinClick || 0) < 350){ e.stopPropagation(); e.preventDefault(); } }, true);
  },
  enlazar(v){
    const c = $('#gxCuerpo', v);
    this.enlazarArrastre(c);
    v.addEventListener('click', async e => {
      const b = e.target.closest('button,[data-editar],img[data-ver]'); if(!b) return;
      if(b.dataset.ver){ verFotoGrande(b.src); return; }
      const fila = b.closest('.gx-fila'), id = fila && fila.dataset.id, d = b.dataset;
      if('gxcerrar' in d) this.cerrar();
      else if('nueva' in d) this.nueva();
      else if(d.f !== undefined && b.closest('#gxCols')){ this.filtro = d.f; await this.guardarEdicion(); this.pintar(); }
      else if('check' in d) this.marcar(id);
      else if(d.tachar !== undefined) this.tachar(id, d.tachar);
      else if('etick' in d){ b.classList.toggle('on'); b.textContent = b.classList.contains('on') ? '✓' : ''; b.closest('.gx-lrow, .gx-erow').classList.toggle('tach', b.classList.contains('on')); }
      else if('editar' in d){ await this.guardarEdicion(); if(this.global()) this.irANota(id); else this.editar(id); }
      else if('bandera' in d) this.banderaTap(id);
      else if('intro' in d){ const f = this.foco(); if(f) this.teclas({ key:'Enter', target:f, preventDefault(){} }); }
      else if('foto' in d) this.foto(id);
      else if('hoy' in d) this.ponerHoy();
      else if(d.ins) this.insertar(d.ins);
      else if('iconos' in d) this.iconos();
      else if('lista' in d) this.lista();
      else if('lsub' in d) this.moverLinea(b, -1);
      else if('lbaj' in d) this.moverLinea(b, 1);
      else if('lborr' in d) this.borrarLinea(b, id);
      else if(d.tab){ if(this._noClick) return; await this.guardarEdicion(); if(d.tab === this.tabActiva()) this.opcionesTab(d.tab); else { lsSet('ph3-gx-tab', d.tab); this.pintar(); } }
      else if('tabnueva' in d) this.nuevaTab();
      else if('tabcolores' in d) this.coloresTabs();
      else if('tabrecuperar' in d) this.recuperarTabs();
      else if(d.quitarfoto) this.quitarFoto(id, d.quitarfoto);
      else if('listo' in d){ await this.guardarEdicion(); this.pintar(); }
    });
    // tocar fuera de la nota que se edita: se guarda
    v.addEventListener('pointerdown', async e => { if(this.editando && !e.target.closest('.gx-fila.ed, .gx-mas, [data-gxcerrar]') && !$('#mioVelo')){ await this.guardarEdicion(); if(!e.target.closest('.gx-fila, #gxCols, #gxQ, #gxTabs')) this.pintar(); } });
    c.addEventListener('input', e => { const t = e.target; if(t.tagName === 'TEXTAREA'){ if(/\n/.test(t.value)) t.value = t.value.replace(/\n/g, ' '); this.auto(t); }
      if(t.id === 'gxImp' || t.classList.contains('gx-limp')){ const tk = t.closest('.gx-lrow, .gx-erow').querySelector('.gx-tick'); if(tk) tk.hidden = this.numero(t.value) == null; } });
    c.addEventListener('focusin', e => { if(e.target.closest('.gx-fila.ed') && /TEXTAREA|INPUT/.test(e.target.tagName)) this._focoEl = e.target; });
    c.addEventListener('focusout', e => { if(e.target.id === 'gxImp' || e.target.classList.contains('gx-limp')) this.formatoImp(e.target); });
    c.addEventListener('keydown', e => this.teclas(e));
    c.addEventListener('contextmenu', e => { if(e.target.closest('.gx-band')) e.preventDefault(); });
    // los botones de debajo de la nota no quitan el cursor del texto (así el teclado no se esconde)
    c.addEventListener('pointerdown', e => { const b = e.target.closest('.gx-herr button, .gx-lrow .gx-lx, .gx-lasa'); if(b && !b.matches('[data-listo],[data-foto]')) e.preventDefault(); });
    c.addEventListener('mousedown', e => { if(e.target.closest('.gx-herr button, .gx-lrow .gx-lx, .gx-lasa')) e.preventDefault(); });
    deslizarBorrar(c, id => this.borrar(id), { alDerecha: id => this.moverCopiar(id) });
    const q = $('#gxQ', v); q.oninput = () => { this.q = q.value; this.pintar(); };
    const t = $('#gxTit', v); t.onchange = () => this.renombrar(); t.onkeydown = e => { if(e.key === 'Enter') t.blur(); };
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && this.abierto() && !$('#mioPop') && !$('.vfg')) this.cerrar(); });
    Mio.al('gastos', async () => { if(this.clave || this.cifrado()) await this.sync(); this.pintarBoton(); if(this.abierto() && !this.editando && !this._ordenando) this.pintarSiSePuede(); });
    Mio.al('tickets', () => this.migrar());
    Mio.al('fotos', async () => { if(this.clave) await this.sync(); if(this.abierto() && !this.editando && !this._ordenando) this.pintarSiSePuede(); });
  },
  // antes, las notas de Gastos se guardaban con los Tickets: se pasan a su propio apartado (con sus fotos)
  async migrar(){
    if(this._migrando || this.cerrado()) return;
    const viejas = Mio.todos('tickets').filter(x => x.tipo === 'gasto' || x.tipo === 'gastos-meta'); if(!viejas.length) return;
    this._migrando = true;
    try{
      for(const x of viejas){
        const ya = this._uno(x.id);
        if(x.tipo === 'gastos-meta' && ya){ /* ya hay una lista: se queda la nueva */ }
        else if(!ya || (x.cambiado || 0) > (ya.cambiado || 0)) await this._poner(x.id, x);
        for(const f of x.fotos || []){ const fo = Mio.uno('fotos', f); if(fo && fo.de !== 'gastos') await Mio.poner('fotos', f, { ...fo, de:'gastos' }); }
        await Mio.quitar('tickets', x.id);
      }
    }catch(e){ console.warn('gastos migrar', e); }
    this._migrando = false; this.pintarBoton(); if(this.abierto() && !this.editando && !this._ordenando) this.pintarSiSePuede();
  },
  iniciar(){
    setTimeout(() => this.migrar(), 2500);
    const caja = $('#vTickets .tk-buscar'); if(!caja || $('#tkGastos')) return;
    const b = document.createElement('button'); b.id = 'tkGastos'; b.className = 'tk-gastos-b'; b.title = 'Lista de gastos';
    caja.insertBefore(b, $('#tkTema')); b.onclick = () => this.abrir();
    this.pintarBoton();
    if(!$('#gx')) Mio.al('gastos', () => { if(!$('#gx')) this.pintarBoton(); });   // al llegar los datos (cifrada o no)
  }
};
