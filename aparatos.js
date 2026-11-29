/* PorHacer3 · «Tus aparatos»
   Cada aparato en el que entras con tu cuenta se apunta en la nube (usuarios/{uid}/aparatos/{id}) con su nombre,
   cuándo se usó por última vez y dónde guarda cada apartado (nube o aparato).
   Desde Configuración › Guardar puedes ver en cuántos aparatos tienes cada cosa y, desde otro aparato,
   pedirle que cierre la sesión o que cambie dónde guarda algo: lo hace en cuanto se abre o está conectado. */

const Aparatos = {
  lista: [], _sub: null, _uid: null,
  // V20.4: los que llevan más de 30 días sin usarse van a «Antiguos» (NO se borran) y no cuentan en los recuadros
  DIAS: 30,
  // quién puede ver la lista de las personas que usan la app (y así está también en firestore.rules)
  ADMIN: ['elialtarriba@gmail.com', 'lisaltarriba@gmail.com'],
  email(){ try{ return ((Nube.auth.currentUser || {}).email || '').toLowerCase(); }catch(e){ return ''; } },
  esAdmin(){ return this.ADMIN.includes(this.email()); },
  // V20.5: los que ya cerraron la sesión o la tienen que cerrar van aparte (no se borran)
  _fuera(a){ return !!(a.cerrada || (a.pedir || {}).cerrar); },
  recientes(){ const lim = Date.now() - this.DIAS * 864e5, yo = this.id(); return this.lista.filter(a => a.id === yo || ((a.visto || 0) >= lim && !this._fuera(a))); },
  antiguos(){ const lim = Date.now() - this.DIAS * 864e5, yo = this.id(); return this.lista.filter(a => a.id !== yo && (a.visto || 0) < lim && !this._fuera(a)); },
  esperando(){ const yo = this.id(); return this.lista.filter(a => a.id !== yo && !a.cerrada && (a.pedir || {}).cerrar); },
  cerradas(){ const yo = this.id(); return this.lista.filter(a => a.id !== yo && a.cerrada); },
  // 🟢 conectado ahora · 🟡 abierto hace poco · ⚪ desconectado
  estado(a){ const m = (Date.now() - (a.visto || 0)) / 60000; if(a.id === this.id() || (a.activo !== false && m < 2.5)) return 'on'; if(m < 60) return 'poco'; return 'off'; },
  id(){ let i = lsGet('ph3-dev-id'); if(!i){ i = 'ap_' + nuevoId('d'); lsSet('ph3-dev-id', i); } return i; },
  tipo(){
    const u = navigator.userAgent || '', toque = navigator.maxTouchPoints > 1;
    if(/iPhone/.test(u)) return 'iphone';
    if(/iPad/.test(u) || (/Macintosh/.test(u) && toque)) return 'ipad';
    if(/Android/.test(u)) return /Mobile/.test(u) ? 'android' : 'tablet';
    if(/Macintosh|Mac OS X/.test(u)) return 'mac';
    if(/Windows/.test(u)) return 'pc';
    return 'otro';
  },
  ICO: { iphone:'📱', android:'📱', ipad:'📲', tablet:'📲', mac:'💻', pc:'🖥️', otro:'🔌' },
  NOM: { iphone:'iPhone', android:'Móvil Android', ipad:'iPad', tablet:'Tablet', mac:'Mac', pc:'Ordenador (Windows)', otro:'Otro aparato' },
  navegador(){ const u = navigator.userAgent || ''; return /Edg\//.test(u) ? 'Edge' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : ''; },
  nombre(){ return lsGet('ph3-dev-nombre') || (this.NOM[this.tipo()] + (['mac', 'pc', 'otro'].includes(this.tipo()) && this.navegador() ? ' · ' + this.navegador() : '')); },
  uid(){ return typeof Guardar !== 'undefined' ? Guardar.uid() : null; },
  ref(){ return Nube.db.collection('usuarios').doc(this.uid()).collection('aparatos'); },
  dondeTodo(){ const o = {}; Ajustes.DONDE.forEach(([k]) => { try{ o[k] = Ajustes.dondeDe(k); }catch(e){} }); return o; },

  async publicar(activo){
    if(!this.uid()) return;
    activo = activo !== false && !document.hidden;
    try{ await this.ref().doc(this.id()).set({ id:this.id(), nombre:this.nombre(), tipo:this.tipo(), visto:Date.now(), activo, cerrada:false, version:typeof VERSION !== 'undefined' ? VERSION : '', donde:this.dondeTodo() }, { merge:true }); }
    catch(e){ console.warn('aparatos', e); }
    this.publicarUso();
  },
  // V20.4 · «Quién usa la app»: cada cuenta apunta (solo en su ficha) su email y cuándo usó la app. Solo la administradora lo ve.
  async publicarUso(){
    const u = this.uid(); if(!u || (this._usoT && Date.now() - this._usoT < 10 * 60000)) return; this._usoT = Date.now();
    try{ const cu = Nube.auth.currentUser || {};
      await Nube.db.collection('usoApp').doc(u).set({ uid:u, email:(cu.email || '').toLowerCase(), nombre:cu.displayName || '', visto:Date.now(), version:typeof VERSION !== 'undefined' ? VERSION : '', aparato:this.nombre() }, { merge:true }); }
    catch(e){ /* sin las reglas nuevas publicadas, no se puede: no pasa nada */ }
  },
  async usuarios(){ const sn = await Nube.db.collection('usoApp').get(); return sn.docs.map(d => d.data()).filter(Boolean).sort((a, b) => (b.visto || 0) - (a.visto || 0)); },
  vigilar(){
    const u = this.uid();
    if(u === this._uid) return;
    this._uid = u;
    if(this._sub){ try{ this._sub(); }catch(e){} this._sub = null; }
    this.lista = [];
    if(!u) return;
    this.publicar();
    this._sub = this.ref().onSnapshot(snap => {
      this.lista = snap.docs.map(d => d.data()).filter(Boolean).sort((a, b) => (b.visto || 0) - (a.visto || 0));
      const yo = this.lista.find(a => a.id === this.id());
      if(yo && yo.pedir) this.obedecer(yo.pedir);
      if(typeof Ajustes !== 'undefined' && Ajustes.pagina === 'donde' && $('#gdAparatos')) Ajustes.pintarAparatos();
      if(typeof Ajustes !== 'undefined' && Ajustes.pagina === 'aparatos' && $('#apLista')) Ajustes.pintarMisAparatos();
    }, e => console.warn('aparatos', e));
  },
  // lo que ha pedido otro aparato
  async obedecer(p){
    if(this._obedeciendo) return; this._obedeciendo = true;
    try{
      await this.ref().doc(this.id()).update({ pedir:null });
      if(p.donde) for(const [sec, a] of Object.entries(p.donde)){
        if(a !== 'nube' && a !== 'aparato' || Ajustes.dondeDe(sec) === a) continue;
        try{ await Ajustes.aplicarDonde(sec, a, false); toast((a === 'nube' ? '☁️ ' : '📱 ') + 'Desde otro aparato: ' + Ajustes.nomDonde(sec) + ' ahora se guarda en ' + (a === 'nube' ? 'la nube' : 'este aparato'), null, null, 4000); }catch(e){ console.warn(e); }
      }
      await this.publicar();
      if(p.cerrar){ try{ await this.ref().doc(this.id()).set({ cerrada:true, cerradaEn:Date.now(), activo:false }, { merge:true }); }catch(e){}
        toast('🚪 Se ha cerrado la sesión desde otro aparato', null, null, 5000); lsSet('ph3-cache-tid', null); setTimeout(() => Nube.auth.signOut(), 600); }
    }catch(e){ console.warn('aparatos', e); }
    this._obedeciendo = false;
  },
  pedir(id, campos){ return this.ref().doc(id).update(campos); },
  hace(t){
    if(!t) return 'nunca'; const m = Math.round((Date.now() - t) / 60000);
    return m < 2 ? 'ahora mismo' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : m < 2880 ? 'ayer' : 'hace ' + Math.round(m / 1440) + ' días';
  },
  iniciar(){
    setTimeout(() => this.vigilar(), 2500);
    setInterval(() => this.vigilar(), 3000);
    // V20.4: mientras la app está abierta y a la vista, avisa cada minuto (para saber si está conectada); al esconderla, avisa que se va
    setInterval(() => { if(!document.hidden) this.publicar(); }, 60000);
    document.addEventListener('visibilitychange', () => this.publicar(!document.hidden));
    addEventListener('pagehide', () => this.publicar(false));
  }
};
