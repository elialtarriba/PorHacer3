/* PorHacer3 · Configuración, ordenada:
   - «Para toda la app»: General · Tema y colores · Cuenta y nube · Copias de seguridad
   - «Cada apartado»: PorHacer · Calendario · Listas · Agenda · Tickets · Sitios · Calculadora · Notas secretas
   En el móvil: primero el menú y al tocar, su página (con ‹ para volver). En pantalla ancha: menú a la izquierda y página a la derecha. */

const Ajustes = {
  pagina: null,
  PAGS: [
    { grupo:'Para toda la app' },
    { k:'general', ico:'portada',    t:'General',              s:'Qué se ve al abrir · idioma · micrófono' },
    { k:'tema',    ico:'paleta',     t:'Tema y colores',       s:'Los colores de toda la app' },
    { k:'cuenta',  ico:'ajustes',    t:'Cuenta y nube',        s:'Tu cuenta, tus tableros y dónde se guarda cada cosa' },
    { k:'donde',   ico:'guardar',    t:'Guardar: nube o aparato', s:'Dónde se guarda cada apartado' },
    { k:'aparatos', ico:'portada',   t:'Mis aparatos',         s:'Dónde está abierta tu cuenta · cerrar la sesión · quién usa la app', solo:'admin' },
    { k:'copias',  ico:'copia',      t:'Copias de seguridad',  s:'Copias automáticas · recuperar · quitar repetidos' },
    { grupo:'Cada apartado' },
    { k:'porhacer', ico:'tablero',    t:'Tareas',   s:'Colores, columnas, personas, al acabar, fotos y emails' },
    { k:'cal',      ico:'calendario', t:'Calendario Tareas',          s:'Cómo se ve al abrirlo · colores' },
    { k:'listas',   ico:'listas',     t:'Listas',              s:'El color de cada lista · sonidos' },
    { k:'agenda',   ico:'agenda',     t:'Agenda',              s:'Cómo se ve al abrirla · colores' },
    { k:'tickets',  ico:'tickets',    t:'Tickets',             s:'Colores de los tickets' },
    { k:'sitios',   ico:'sitios',     t:'Sitios',              s:'Colores · el color de cada casa' },
    { k:'calc',     ico:'calculadora',t:'Calculadora',         s:'La de siempre o la PlusMax · temas · sonido' },
    { k:'bloc',     ico:'bloc',       t:'Notas secretas',      s:'Contraseña y copia' },
    { k:'grabar',   ico:'grabar',     t:'Grabar',              s:'Dónde se guardan las notas · colores' },
    { k:'escribir', ico:'escribir',   t:'Escribir',            s:'El nombre del botón · cómo funciona' },
    { k:'webs',     ico:'web',        t:'Webs personales',     s:'Los botones «Personal» · web, usuario y contraseña' }
  ],
  // nombres de antes → página y apartado a abrir
  ANTES: { general:['general'], temas:['tema'], colores:['tema','colores'], tableros:['cuenta'], columnas:['porhacer','columnas'], personas:['porhacer','personas'],
    fiesta:['porhacer','fiesta'], mas:['porhacer'], bloc:['bloc'], calc:['calc'], copias:['copias'] },

  ancho(){ return matchMedia('(min-width: 760px)').matches; },
  abrir(t){
    this.pintarMenu();
    $('#ajGuardar').onclick = () => this.guardarTodo();
    TemaSec.aplicar('conf');
    abrir('ajustes');
    if(t) this.tab(t); else if(this.ancho()) this.ir(this.pagina || 'general'); else this.alMenu();
  },
  tab(t){ const [p, ac] = this.ANTES[t] || [t]; this.ir(p, ac); },
  refrescar(){ if($('#ajustes').classList.contains('abierto') && this.pagina) this.ir(this.pagina, null, true); },
  pintarMenu(){
    // V20.4: «Mis aparatos» solo sale a la administradora
    $('#ajMenu').innerHTML = this.PAGS.filter(p => !p.solo || this.puede(p)).map(p => p.grupo ? `<div class="aj-grupo">${p.grupo}</div>` :
      `<button class="aj-m ${p.k === this.pagina ? 'on' : ''}" data-p="${p.k}"><span class="aj-m-ico">${icono(p.ico)}</span><span class="aj-m-tx"><b>${p.t}</b><small>${p.s}</small></span><em>›</em></button>`).join('')
      + `<div class="pie-copy">PorHacer3 ${VERSION} · © Elisabeth Altarriba</div>`;
    $$('#ajMenu [data-p]').forEach(b => b.onclick = () => this.ir(b.dataset.p));
    $('#ajAtras').onclick = () => this.alMenu();
  },
  alMenu(){
    this.pagina = null; $('#ajustes').classList.remove('en-pagina'); $('#ajTit').textContent = 'Configuración'; $('#ajGuardar').hidden = false;
    $$('#ajMenu .aj-m').forEach(b => b.classList.remove('on')); $('#ajMenu').scrollTop = 0;
  },
  puede(P){ return !P.solo || (typeof Aparatos !== 'undefined' && Aparatos.esAdmin()); },
  ir(p, ac, quieto){
    const P = this.PAGS.find(x => x.k === p); if(!P || !this.puede(P)) return;
    const sc = $('#ajPagina').scrollTop;
    this.pagina = p; $('#ajustes').classList.add('en-pagina'); $('#ajTit').textContent = P.t;
    // en las páginas donde solo se exporta, se importa o se hace algo al momento, no hay nada que «Guardar»
    $('#ajGuardar').hidden = ['copias', 'bloc', 'cuenta', 'donde', 'aparatos'].includes(p);
    $$('#ajMenu .aj-m').forEach(b => b.classList.toggle('on', b.dataset.p === p));
    const cont = $('#ajPagina');
    cont.innerHTML = `<div class="aj-pcab"><span class="aj-m-ico">${icono(P.ico)}</span><div><h3>${P.t}</h3><small>${P.s}</small></div></div>` + this['p_' + p]();
    // los apartados que se despliegan: se abre uno cada vez
    $$('.aj-acord', cont).forEach(d => d.addEventListener('toggle', () => { if(d.open){ $$('.aj-acord', cont).forEach(o => { if(o !== d) o.open = false; }); this._ac = d.dataset.ac; } }));
    if(ac){ const d = $(`.aj-acord[data-ac="${ac}"]`, cont); if(d){ d.open = true; setTimeout(() => d.scrollIntoView({ block:'start', behavior:'smooth' }), 80); } }
    (this['e_' + p] || (() => {})).call(this, cont);
    cont.scrollTop = quieto ? sc : 0;
  },
  async guardar(){ await guardarAjustes(); },
  // Botón «💾 Guardar» de arriba: se guarda solo al cambiar cada cosa, pero así te aseguras
  marcarGuardado(){ const b = $('#ajGuardar'); if(!b) return; b.classList.add('ok'); b.querySelector('span').textContent = 'Guardado';
    clearTimeout(this._tg); this._tg = setTimeout(() => { b.classList.remove('ok'); b.querySelector('span').textContent = 'Guardar'; }, 1800); },
  async guardarTodo(){
    try{
      await guardarAjustes();
      if(typeof Nube !== 'undefined' && Nube.activa && Nube.esDueno && Nube.esDueno()) await Nube.subirConfig();
      if(typeof Listas !== 'undefined' && Listas.lsGuardar && Listas.modo !== 'nube') Listas.lsGuardar();
      toast('✅ Todo guardado' + ((typeof Nube !== 'undefined' && Nube.user) ? ' (también en la nube)' : ''));
    }catch(e){ console.warn(e); popAviso('Guardar', 'No se ha podido guardar: ' + e.message); }
  },

  /* ---------- Piezas ---------- */
  tarjeta(tit, html, ayuda){ return `<div class="aj-tarj"><h4>${tit}</h4>${ayuda ? `<p class="aj-ayuda">${ayuda}</p>` : ''}${html}</div>`; },
  acord(k, ico, tit, sub, html){ return `<details class="aj-acord" data-ac="${k}"><summary><span class="aj-ac-ico">${ico}</span><span class="aj-ac-tx"><b>${tit}</b><small>${sub}</small></span><em>›</em></summary><div class="aj-ac-c">${html}</div></details>`; },
  seg(id, ops, val){ return `<div class="seg aj-seg" id="${id}">${ops.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div>`; },
  enlazarSeg(id, fn){ $$('#' + id + ' button').forEach(b => b.onclick = async () => { $$('#' + id + ' button').forEach(x => x.classList.toggle('on', x === b)); await fn(b.dataset.v); }); },
  nota(txt){ return `<div class="aj-nota">${txt}</div>`; },
  enlace(p, txt){ return `<button class="aj-enlace" data-irp="${p}">${txt} ›</button>`; },
  enlazarEnlaces(cont){ $$('[data-irp]', cont).forEach(b => b.onclick = () => { const [p, ac] = b.dataset.irp.split(':'); this.ir(p, ac); }); },

  /* ---------- GENERAL ---------- */
  p_general(){
    const a = App.ajustes, ini = a.inicio === 'tablero' ? 'tareas' : (a.inicio || 'portada');
    const ops = [['portada','portada','Portada'],['tareas','tablero','Tareas'],['cal','calendario','Calendario Tareas'],['listas','listas','Listas'],['agenda','agenda','Agenda'],['tickets','tickets','Tickets'],['sitios','sitios','Sitios'],['calc','calculadora','Calculadora'],['grabar','grabar','Grabar']];
    const ID = (typeof I18N !== 'undefined') ? I18N.lang : 'es';
    const notaIdioma = { es:'Cambia los textos de la app (botones, menús, avisos). Lo que escribes tú no se traduce. Por ahora están traducidos la portada, los menús, Tareas y Configuración; el resto se irá añadiendo.',
      ca:'Canvia els textos de l’app (botons, menús, avisos). El que escrius tu no es tradueix. De moment estan traduïts la portada, els menús, Tasques i Configuració; la resta s’anirà afegint.',
      en:'Changes the app’s texts (buttons, menus, messages). What you write is not translated. For now the home screen, menus, Tasks and Settings are translated; the rest will follow.' }[ID];
    return this.tarjeta('🌐 Idioma de la app', '<div class="no-i18n">' + this.seg('ajIdioma', [['es','Castellano'],['ca','Català'],['en','English']], ID) + '</div>', '<span class="no-i18n">' + notaIdioma + '</span>')
      + this.tarjeta('🚪 Al abrir la app, ver…', `<div class="gen-inicio">${ops.map(([k, ic, t]) => `<button data-ini="${k}" class="${k === ini ? 'on' : ''}"><span>${icono(ic)}</span>${t}</button>`).join('')}</div>`, 'Lo primero que se ve al entrar en la app, en este aparato.')
      + (typeof Arranque !== 'undefined' ? Arranque.tarjeta() : '')
      + this.acord('colores', '🎨', 'Colores de la portada', 'Ahora: ' + TemaSec.nombre('portada'), TemaSec.rejilla('portada') + '<p class="aj-ayuda">Solo cambia la pantalla de inicio (también con el botón 🎨 de la portada).</p>')
      + this.tarjeta('👁 Botones de la portada', `<div class="gen-po">${[...Portada.SECC.map(s => [s.k, s.ico, s.k.startsWith('web') ? Webs.nombre(s.k) : s.k === 'escribir' ? Escribir.nombre() : s.t]), ['bloc', 'bloc', 'Notas secretas']].map(([k, ic, t]) => `<label class="check" style="margin-top:0"><input type="checkbox" data-pover="${k}" ${Portada.ocultos().includes(k) ? '' : 'checked'}><span class="caja"></span><span class="gen-po-t"><i>${icono(ic)}</i>${t}</span></label>`).join('')}</div>`,
          'Quita la marca de los que no uses y desaparecerán de la portada. Vuelve a marcarlos para que salgan otra vez. Lo que tengas guardado no se borra. <b>Configuración</b> siempre se ve.')
      + this.tarjeta('↕️ Orden de la portada', '<button class="btn-sec btn-ancho" id="ajOrden">↺ Volver al orden de siempre</button>', 'Para cambiar de sitio un botón de la portada, <b>mantenlo pulsado</b> un momento y <b>arrástralo</b> donde quieras.')
      + this.tarjeta('🎤 Idioma del micrófono', this.seg('ajVoz', [['es-ES','Castellano'],['ca-ES','Català'],['en-GB','English']], a.idiomaVoz),
        'Para dictar en las tareas, la agenda y las notas. Puedes decir «coma», «punto», «punto y aparte», «nueva línea».')
      + this.nota('Los <b>colores</b> de toda la app están en ' + this.enlace('tema', '🎨 Tema y colores') + ' · Tu <b>cuenta</b> y <b>dónde se guarda</b> cada cosa, en ' + this.enlace('cuenta', '☁️ Cuenta y nube'))
      + this.tarjeta('👤 Mis datos', '<button class="btn-sec btn-ancho" id="ajMisDatos">👤 Ver mis datos · cambiar la contraseña</button>', 'Tu usuario de entrada y tu contraseña (no se ve). Desde aquí puedes cambiarla o pedir un correo si la has olvidado.');
  },
  e_general(cont){
    const a = App.ajustes;
    $$('[data-ini]', cont).forEach(b => b.onclick = async () => { a.inicio = b.dataset.ini; await this.guardar(); $$('[data-ini]', cont).forEach(x => x.classList.toggle('on', x === b)); toast('🚪 Al abrir: ' + b.textContent.trim()); });
    if(typeof Arranque !== 'undefined') Arranque.enlazar();
    this.enlazarSeg('ajVoz', async v => { a.idiomaVoz = v; await this.guardar(); });
    this.enlazarSeg('ajIdioma', async v => { if(typeof I18N === 'undefined' || v === I18N.lang) return; toast({ es:'🌐 Castellano', ca:'🌐 Català', en:'🌐 English' }[v]); await I18N.poner(v); });
    $$('[data-pover]', cont).forEach(c => c.onchange = async () => {
      const k = c.dataset.pover, s = new Set(Portada.ocultos()); if(c.checked) s.delete(k); else s.add(k);
      a.poOcultos = [...s]; await this.guardar(); Portada.pintar();
      toast((c.checked ? '👁 Se ve: ' : '🙈 Escondido: ') + c.closest('label').textContent.trim()); });
    TemaSec.enlazar(cont, 'portada');
    $('#ajOrden').onclick = () => { Portada.ordenDeSiempre(); toast('↺ La portada vuelve al orden de siempre'); };
    $('#ajMisDatos').onclick = () => MisDatos.abrir();
    this.enlazarEnlaces(cont);
  },

  /* ---------- TEMA Y COLORES ---------- */
  p_tema(){
    const tk = Tickets.tema(), calc = Calc.actual || 'Como la app (PorHacer3)';
    const fila = (ico, t, v, p) => `<button class="aj-propio" data-irp="${p}"><span class="aj-ac-ico">${icono(ico)}</span><span class="aj-ac-tx"><b>${t}</b><small>${v}</small></span><em>›</em></button>`;
    return this.tarjeta('🎨 Tema de toda la app', '<div class="temas" id="ajTemas"></div>',
        'Cambia los colores de <b>toda la app</b>: la portada, las tareas, el calendario, la agenda, los botones y las ventanas.')
      + this.acord('colores', '🖌️', 'Cambiar cada color, uno a uno', 'Si quieres afinar el tema: el fondo, los botones, la letra…', '<div id="ajColores"></div>')
      + this.tarjeta('🧩 Apartados que pueden tener sus propios colores',
        fila('portada', 'Portada (pantalla de inicio)', 'Ahora: ' + TemaSec.nombre('portada') + ' · con el botón 🎨 de la portada', 'general:colores')
        + fila('tablero', 'Tareas', 'Ahora: ' + TemaSec.nombre('tareas'), 'porhacer:colores')
        + fila('calendario', 'Calendario Tareas', 'Ahora: ' + TemaSec.nombre('cal'), 'cal')
        + fila('agenda', 'Agenda', 'Ahora: ' + TemaSec.nombre('agenda'), 'agenda')
        + fila('listas', 'Listas', 'Cada lista tiene su color (o «Como la app»)', 'listas')
        + fila('tickets', 'Tickets', 'Ahora: ' + tk.name, 'tickets')
        + fila('sitios', 'Sitios', 'Ahora: ' + TemaSec.nombre('sitios') + ' · y cada casa su color', 'sitios')
        + fila('calculadora', 'Calculadora', 'Ahora: ' + calc, 'calc')
        + fila('grabar', 'Grabar', 'Ahora: ' + TemaSec.nombre('grabar'), 'grabar')
        + fila('ajustes', 'Configuración', 'Ahora: ' + TemaSec.nombre('conf') + ' · con el botón 🎨 de arriba', 'tema'),
        'Estos colores <b>solo cambian su apartado</b>. Si eliges «Como la app», siguen el tema de arriba.');
  },
  e_tema(cont){ this.temas(); this.colores(); this.enlazarEnlaces(cont); const c = $('[data-irp="tema"]', cont); if(c) c.onclick = () => TemaSec.elegir('conf'); },

  /* ---------- CUENTA Y NUBE ---------- */
  p_cuenta(){
    const u = MisDatos.usuario();
    return this.tarjeta('👤 Tu cuenta y tus tableros', '<div id="ajNube"></div>')
      // V20.7: cambiar la contraseña, a la vista
      + (u ? this.tarjeta('🔑 Contraseña y sesión', `<div class="aj-ayuda" style="margin:0 0 10px">Has entrado como <b>${esc(u.email || '')}</b></div>
          <button class="btn-pri btn-ancho" id="ajCambiarClave">🔑 Cambiar mi contraseña</button>
          <button class="btn-sec btn-ancho aj-salir" id="ajSalirCuenta" style="margin-top:10px">🚪 Salir de mi cuenta (cerrar sesión)</button>
          <button class="nube-link suave" id="ajOlvidoClave" style="margin-top:8px">¿No te acuerdas de la contraseña? Te enviamos un correo</button>`,
        '<b>Cambiar la contraseña</b>: te pide la actual y la nueva dos veces; luego se cierra la sesión y vuelves a entrar con la nueva. <b>Salir de mi cuenta</b>: sale la pantalla para volver a entrar con tu email y tu contraseña. No se borra nada.')
        : this.tarjeta('🔑 Entrar', `<button class="btn-pri btn-ancho" id="ajEntrarCuenta">Entrar con mi email y contraseña</button>`, 'Ahora no has entrado con tu cuenta.'))
      + this.nota('☁️ Dónde se guarda cada apartado (nube o este aparato): ' + this.enlace('donde', '☁️ Guardar ›'));
  },
  e_cuenta(cont){
    Nube.pintarTableros($('#ajNube'));
    const bc = $('#ajCambiarClave', cont); if(bc) bc.onclick = () => MisDatos.cambiar();
    const bo = $('#ajOlvidoClave', cont); if(bo) bo.onclick = () => MisDatos.olvido();
    // V20.8: salir y volver a entrar
    const bs = $('#ajSalirCuenta', cont); if(bs) bs.onclick = async () => {
      if(!await popConfirmar('🚪 Salir de mi cuenta', 'Se cerrará la sesión en este aparato y saldrá la pantalla para volver a entrar con tu email y tu contraseña. No se borra nada: lo de la nube vuelve al entrar y lo guardado en el aparato se queda.', 'Salir')) return;
      cerrar('ajustes'); lsSet('ph3-cache-tid', null); await Nube.auth.signOut(); };
    const be = $('#ajEntrarCuenta', cont); if(be) be.onclick = () => { cerrar('ajustes'); Nube.pantallaEntrar(); };
    this.enlazarEnlaces(cont);
  },


  /* ---------- GUARDAR: nube o este aparato, para cada apartado ---------- */
  DONDE: [['agenda','📒','Agenda'],['tickets','🧾','Tickets'],['gastos','💶','Gastos (de Tickets)'],['sitios','🏡','Sitios'],['listas','📝','Listas'],['grabar','🎙️','Grabar'],['escribir','✍️','Escribir'],['hojas','📊','Hojas de cálculo'],['bloc','🔒','Notas secretas'],['blocs','📓','Bloc de notas']],
  dondeDe(k){ return k === 'listas' ? Listas.donde() : Guardar.NUEVOS[k] ? Guardar.donde(k) : Mio.donde(k); },
  p_donde(){
    const fila = ([k, ic, t]) => { const d = this.dondeDe(k);
      return `<div class="gen-donde-f"><b>${ic} ${k === 'gastos' ? esc(Gastos.nombre()) + ' <small>(de Tickets)</small>' : t}</b><div class="seg" data-donde="${k}"><button data-v="nube" class="${d === 'nube' ? 'on' : ''}">☁️ Nube</button><button data-v="aparato" class="${d === 'aparato' ? 'on' : ''}">📱 Este aparato</button></div><div class="gd-otros" data-otros="${k}"></div></div>`; };
    return this.tarjeta('☁️ Siempre en la nube', `<div class="gd-fijos">${[['✅','Tareas'],['📅','Calendario Tareas'],['🧮','Calculadora'],['📖','Manual']].map(([i, t]) => `<span>${i} ${t}</span>`).join('')}</div>`,
        'Las tareas van con su tablero (para compartirlas y verlas en todos tus aparatos). La calculadora y el manual son parte de la app.')
      + this.tarjeta('📱 Tú eliges', `<div class="gen-donde">${this.DONDE.map(fila).join('')}</div>`,
        `<b>☁️ Nube</b>: en tu cuenta; solo lo ves tú y lo tienes en todos tus aparatos (las notas secretas van <b>cifradas</b> también en la nube). <b>📱 Este aparato</b>: no sale de este móvil u ordenador; para pasarlo a otro, haz una ${this.enlace('copias', '💾 copia')}. Siempre queda una copia en el aparato, para que funcione sin internet.${Mio.uid ? '' : ' <b>Ahora no has entrado con tu cuenta</b>: lo de «nube» se subirá al entrar.'}`)
      + this.tarjeta('💻 Tus aparatos', '<div id="gdAparatos"></div>',
        'Los móviles, tabletas y ordenadores donde has entrado con tu cuenta. Debajo de cada apartado de arriba ves cómo lo tiene cada uno. Desde aquí puedes pedirle a otro aparato que <b>cierre la sesión</b> o que <b>cambie</b> dónde guarda cada cosa: lo hará en cuanto esté abierto y con internet.');
  },
  /* ---------- V20.4 · MIS APARATOS: dónde está abierta tu cuenta (conectado o no) y cerrar la sesión ---------- */
  p_aparatos(){
    const adm = typeof Aparatos !== 'undefined' && Aparatos.esAdmin();
    return this.tarjeta('📱 Mis aparatos', '<div id="apLista"></div>',
        'Los móviles, tabletas y ordenadores donde está abierta <b>tu cuenta</b>. 🟢 <b>Conectado</b>: la app está abierta ahora. 🟡 la usaron hace poco. ⚪ <b>Desconectado</b>. «Cerrar sesión» se hace en cuanto ese aparato se abra con internet. Si ves alguno que no es tuyo: ciérrale la sesión y cambia la contraseña en ☁️ Cuenta y nube.')
      + (adm ? this.tarjeta('👥 Quién usa la app', '<div id="apUsuarios"><p class="aj-ayuda">Cargando…</p></div>',
        'Las cuentas que han entrado en PorHacer3 (con la versión V20.4 o más nueva) y cuándo la usaron por última vez. Solo lo ves tú, como administradora.') : '')
      + (adm ? this.tarjeta('🧊 Si la app se quedó colgada (este aparato)', (() => { let l = []; try{ l = JSON.parse(localStorage.getItem('ph3-cuelgues') || '[]'); }catch(e){}
          return l.length ? '<div class="aj-ayuda">' + l.map(c => `• <b>${new Date(c.cuando || 0).toLocaleString()}</b> · ${esc(c.tipo || '')} · en <b>${esc(c.en || '?')}</b> · ${esc(c.v || '')} · pantalla ${esc(c.pant || '')}`).join('<br>') + '</div>' : '<p class="aj-ayuda">Nada apuntado: no se ha colgado.</p>'; })(),
        'Cada vez que la app se queda parada o se cierra a la fuerza, aquí queda dónde estaba. Sirve para encontrar el fallo.') : '')
      + `<p class="aj-ayuda" style="margin:6px 4px">🔒 Este apartado solo lo ves tú (${esc(Aparatos.email())}). Las demás cuentas no lo tienen en el menú y la nube no les deja leer la lista.</p>`;
  },
  filaAparato(a, yo){
    const esYo = a.id === yo, p = a.pedir || {}, st = Aparatos.estado(a);
    const est = st === 'on' ? '🟢 Conectado ahora' : st === 'poco' ? '🟡 Abierta ' + Aparatos.hace(a.visto) : '⚪ Desconectado · usado ' + Aparatos.hace(a.visto);
    const pend = [a.cerrada ? '🚪 Sesión cerrada' : p.cerrar ? '⏳ Cerrará la sesión al abrirse' : '', p.donde ? '⏳ Cambios pendientes' : ''].filter(Boolean).join(' · ');
    return `<div class="gd-ap ap-${st} ${esYo ? 'yo' : ''}"><div class="gd-ap-cab"><span class="gd-ap-ico">${Aparatos.ICO[a.tipo] || '🔌'}</span><span class="gd-ap-tx"><b>${esc(a.nombre)}${esYo ? ' <em>· este aparato</em>' : ''}</b><small>${esYo ? '🟢 Este, ahora mismo' : est}${a.version ? ' · ' + esc(a.version) : ''}${pend ? ' · ' + pend : ''}</small></span></div>
      <div class="gd-ap-b">${esYo ? `<button data-apnom>✏️ Nombre</button>` : `${p.cerrar || a.cerrada ? '' : `<button data-apcerrar="${a.id}">🚪 Cerrar sesión</button>`}<button data-apolvidar="${a.id}" aria-label="Quitar de la lista">🗑 Quitar de la lista</button>`}</div></div>`;
  },
  pintarMisAparatos(){
    const box = $('#apLista'); if(!box) return;
    if(typeof Aparatos === 'undefined' || !Aparatos.uid()){ box.innerHTML = '<p class="aj-ayuda">Entra con tu cuenta (☁️ Cuenta y nube) para ver tus aparatos.</p>'; return; }
    const yo = Aparatos.id(), rec = Aparatos.lista.length ? Aparatos.recientes() : [{ id:yo, nombre:Aparatos.nombre(), tipo:Aparatos.tipo(), visto:Date.now() }], ant = Aparatos.antiguos();
    const on = rec.filter(a => Aparatos.estado(a) === 'on').length, otros = Aparatos.lista.filter(a => a.id !== yo && !Aparatos._fuera(a));
    box.innerHTML = `<div class="ap-res"><b>${rec.length}</b> ${rec.length === 1 ? 'aparato' : 'aparatos'} con la sesión abierta · <b>${on}</b> ${on === 1 ? 'conectado' : 'conectados'} ahora</div>`
      + rec.map(a => this.filaAparato(a, yo)).join('')
      // V20.6: los viejos, los que esperan cerrar y los ya cerrados no se ven (no se borran)
      + (otros.length ? `<button class="btn ap-todos" data-aptodos>🚪 Cerrar la sesión en todos los demás</button>` : '');
  },
  async pintarUsuarios(){
    const box = $('#apUsuarios'); if(!box) return;
    try{
      const ls = await Aparatos.usuarios(), yo = Aparatos.email();
      if(!$('#apUsuarios')) return;
      const st = u => { const m = (Date.now() - (u.visto || 0)) / 60000; return m < 15 ? '🟢 Ahora' : m < 1440 ? '🟡 Hoy' : '⚪ ' + Aparatos.hace(u.visto); };
      const mes = ls.filter(u => Date.now() - (u.visto || 0) < 30 * 864e5).length;
      box.innerHTML = `<div class="ap-res"><b>${ls.length}</b> ${ls.length === 1 ? 'cuenta' : 'cuentas'} · <b>${mes}</b> la han usado este mes</div>`
        + (ls.length ? ls.map(u => `<div class="gd-ap ${u.email === yo ? 'yo' : ''}"><div class="gd-ap-cab"><span class="gd-ap-ico">👤</span><span class="gd-ap-tx"><b>${esc(u.nombre || u.email || 'Sin email')}${u.email === yo ? ' <em>· tú</em>' : ''}</b><small>${u.nombre ? esc(u.email) + ' · ' : ''}${st(u)}${u.aparato ? ' · ' + esc(u.aparato) : ''}${u.version ? ' · ' + esc(u.version) : ''}</small></span></div></div>`).join('')
          : '<p class="aj-ayuda">Aún no hay nadie apuntado. Se apuntan al abrir la app con la versión nueva.</p>');
    }catch(e){
      box.innerHTML = `<p class="aj-ayuda">⚠️ Todavía no se puede ver. Falta <b>publicar las reglas nuevas</b> en Firebase (archivo <b>firestore.rules</b>): Firebase › Firestore Database › Reglas › pegar el contenido › Publicar.${/permission/i.test(e.code || e.message || '') ? '' : ' (' + esc(e.message || '') + ')'}</p>`;
    }
  },
  e_aparatos(cont){
    this.pintarMisAparatos(); this.pintarUsuarios();
    clearInterval(this._apT); this._apT = setInterval(() => { if(this.pagina !== 'aparatos' || !$('#apLista')){ clearInterval(this._apT); return; } this.pintarMisAparatos(); }, 20000);
    $('#apLista', cont).onclick = async e => { const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if('aptodos' in d){ const otros = Aparatos.lista.filter(a => a.id !== Aparatos.id() && !(a.pedir || {}).cerrar);
        if(!await popConfirmar('🚪 Cerrar la sesión en todos los demás', 'Se cerrará la sesión en los otros ' + otros.length + ' aparatos en cuanto se abran con internet. Este se queda abierto. Para volver a usar la nube allí, habrá que entrar otra vez con el email y la contraseña. No se borra nada.', 'Cerrar las sesiones')) return;
        let n = 0; for(const a of otros){ try{ await Aparatos.pedir(a.id, { 'pedir.cerrar':true }); n++; }catch(er){ console.warn(er); } }
        toast('⏳ Pedido en ' + n + (n === 1 ? ' aparato' : ' aparatos'), null, null, 2500); return; }
      // lo demás (nombre, cerrar sesión, quitar de la lista) funciona igual que en «Guardar: nube o aparato»
      await this.botonAparato(d); this.pintarMisAparatos();
    };
  },
  nomDonde(sec){ return { agenda:'la Agenda', tickets:'los Tickets', gastos:'«' + Gastos.nombre() + '»', sitios:'los Sitios', listas:'las Listas', grabar:'Grabar', escribir:'Escribir', hojas:'las Hojas de cálculo', bloc:'las Notas secretas', blocs:'el Bloc de notas' }[sec] || sec; },
  async aplicarDonde(sec, a, borrar){ if(Guardar.NUEVOS[sec]) await Guardar.cambiar(sec, a, borrar); else await Mio.cambiarDonde(sec, a, borrar); if(typeof Aparatos !== 'undefined') Aparatos.publicar(); },
  pintarAparatos(){
    const box = $('#gdAparatos'); if(!box) return;
    if(typeof Aparatos === 'undefined' || !Aparatos.uid()){ box.innerHTML = '<p class="aj-ayuda">Entra con tu cuenta (☁️ Cuenta y nube) para ver tus aparatos.</p>'; $$('[data-otros]').forEach(x => x.innerHTML = ''); return; }
    const yo = Aparatos.id(), ls = Aparatos.lista.length ? Aparatos.recientes() : [{ id:yo, nombre:Aparatos.nombre(), tipo:Aparatos.tipo(), visto:Date.now(), donde:Aparatos.dondeTodo() }], ant = Aparatos.antiguos();
    const ico = a => Aparatos.ICO[a.tipo] || '🔌';
    // debajo de cada apartado: cómo lo tiene cada aparato
    $$('[data-otros]').forEach(x => { const k = x.dataset.otros, n = ls.filter(a => a.donde && a.donde[k]);
      x.innerHTML = n.length > 1 || (n.length === 1 && n[0].id !== yo) ? `<small>En ${n.length} ${n.length === 1 ? 'aparato' : 'aparatos'} (☁️ nube · 💾 en el aparato):</small>` + n.map(a => `<span class="${a.id === yo ? 'yo' : ''}" title="${esc(a.nombre)}">${ico(a)} ${esc(a.nombre)} ${a.donde[k] === 'nube' ? '☁️' : '💾'}${a.pedir && a.pedir.donde && a.pedir.donde[k] ? ' ⏳' : ''}</span>`).join('') : ''; });
    box.innerHTML = ls.map(a => { const esYo = a.id === yo, p = a.pedir || {};
      const pend = [p.cerrar ? '⏳ Cerrará la sesión' : '', p.donde ? '⏳ Cambios pendientes' : ''].filter(Boolean).join(' · ');
      return `<div class="gd-ap ${esYo ? 'yo' : ''}"><div class="gd-ap-cab"><span class="gd-ap-ico">${ico(a)}</span><span class="gd-ap-tx"><b>${esc(a.nombre)}${esYo ? ' <em>· este aparato</em>' : ''}</b><small>${esYo ? 'Ahora mismo' : 'Usado ' + Aparatos.hace(a.visto)}${a.version ? ' · ' + esc(a.version) : ''}${pend ? ' · ' + pend : ''}</small></span></div>
        <div class="gd-ap-b">${esYo ? `<button data-apnom>✏️ Nombre</button>` : `<button data-apcambiar="${a.id}">⚙️ Nube o aparato</button><button data-apcerrar="${a.id}" ${p.cerrar ? 'disabled' : ''}>🚪 Cerrar sesión</button><button data-apolvidar="${a.id}">🗑</button>`}</div></div>`; }).join('')
;
    this.enlazarEnlaces(box);
  },
  async cambiarEnOtro(id){
    const a = Aparatos.lista.find(x => x.id === id); if(!a) return;
    const d = { ...(a.donde || {}), ...((a.pedir && a.pedir.donde) || {}) };
    const v = await popup({ tit:(Aparatos.ICO[a.tipo] || '🔌') + ' ' + a.nombre, html:`<p class="aj-ayuda" style="margin:0 0 8px">Cómo quieres que guarde cada cosa <b>ese aparato</b>. Lo cambiará en cuanto se abra con internet (y deja una copia en la nube).</p>
      <div class="gen-donde">${this.DONDE.map(([k, ic, t]) => `<div class="gen-donde-f"><b>${ic} ${t}</b><div class="seg" data-od="${k}"><button data-v="nube" class="${d[k] === 'nube' ? 'on' : ''}">☁️ Nube</button><button data-v="aparato" class="${d[k] === 'aparato' ? 'on' : ''}">📱 Ese aparato</button></div></div>`).join('')}</div>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'Pedir el cambio', cls:'btn-pri', val:c => Object.fromEntries($$('[data-od]', c).map(x => [x.dataset.od, ($('.on', x) || {}).dataset ? $('.on', x).dataset.v : d[x.dataset.od]])) }],
      alAbrir:c => $$('[data-od] button', c).forEach(b => b.onclick = () => $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b))) });
    if(!v) return;
    const cambios = Object.fromEntries(Object.entries(v).filter(([k, val]) => val && val !== (a.donde || {})[k]));
    if(!Object.keys(cambios).length){ toast('No has cambiado nada'); return; }
    try{ await Aparatos.pedir(id, Object.fromEntries(Object.entries(cambios).map(([k, val]) => ['pedir.donde.' + k, val]))); toast('⏳ Pedido. ' + a.nombre + ' lo cambiará en cuanto se abra', null, null, 3500); }
    catch(e){ console.warn(e); popAviso('No se ha podido', e.message || ''); }
  },
  async botonAparato(d){
      if('apnom' in d){ const v = await popup({ tit:'✏️ Nombre de este aparato', html:`<input id="apNom" value="${esc(Aparatos.nombre())}" maxlength="30">`, botones:[{ txt:'Cancelar', val:null }, { txt:'Guardar', cls:'btn-pri', val:c => $('#apNom', c).value.trim() }] });
        if(v){ lsSet('ph3-dev-nombre', v); await Aparatos.publicar(); this.pintarAparatos(); this.pintarMisAparatos(); } }
      else if(d.apcambiar) this.cambiarEnOtro(d.apcambiar);
      else if(d.apcerrar){ const a = Aparatos.lista.find(x => x.id === d.apcerrar); if(!a || !await popConfirmar('🚪 Cerrar la sesión', 'Se cerrará la sesión en «' + a.nombre + '» en cuanto se abra con internet. Para volver a usar la nube allí habrá que entrar otra vez con el email y la contraseña.', 'Cerrar la sesión')) return;
        try{ await Aparatos.pedir(a.id, { 'pedir.cerrar':true }); toast('⏳ Pedido: ' + a.nombre + ' cerrará la sesión'); }catch(er){ popAviso('No se ha podido', er.message || ''); } }
      else if(d.apolvidar){ const a = Aparatos.lista.find(x => x.id === d.apolvidar); if(!a || !await popConfirmar('🗑 Quitar de la lista', '¿Quitar «' + a.nombre + '» de la lista? (Si se vuelve a abrir con tu cuenta, aparecerá otra vez. Para que no pueda entrar, usa antes «Cerrar sesión».)', 'Quitar')) return;
        try{ await Aparatos.ref().doc(a.id).delete(); }catch(er){ popAviso('No se ha podido', er.message || ''); } }
  },
  e_donde(cont){
    this.enlazarEnlaces(cont);
    this.pintarAparatos();
    $('#gdAparatos', cont).onclick = async e => { const b = e.target.closest('button'); if(!b) return; this.botonAparato(b.dataset); };
    $$('[data-donde] button', cont).forEach(b => b.onclick = async () => {
      const sec = b.parentNode.dataset.donde, a = b.dataset.v, nom = { agenda:'la Agenda', tickets:'los Tickets', gastos:'«' + Gastos.nombre() + '»', sitios:'los Sitios', listas:'las Listas', grabar:'Grabar', escribir:'Escribir', hojas:'las Hojas de cálculo', bloc:'las Notas secretas', blocs:'el Bloc de notas' }[sec], n = ['agenda','gastos','grabar','escribir','blocs'].includes(sec) ? '' : 'n';
      const ahora = this.dondeDe(sec); if(ahora === a) return;
      let borrar = false;
      if(a === 'aparato'){
        const enNube = sec === 'listas' ? Listas.modo === 'nube' : Guardar.NUEVOS[sec] ? Guardar.enNube(sec) : Mio.enNube(sec);
        if(enNube){
          const v = await popup({ tit:'📱 Guardar ' + nom + ' en este aparato', html:`<p>Desde ahora ${nom} se guardará${n} solo en este aparato. ¿Qué hago con lo que hay en la nube?</p>
            <button class="opcion" data-v="dejar">☁️ Dejar también una copia en la nube</button><button class="opcion" data-v="borrar">🗑 Quitarlo de la nube</button>
            <p class="aj-ayuda" style="margin-top:10px">En tus otros aparatos ya no se verán los cambios que hagas aquí.</p>`,
            botones:[{ txt:'Cancelar', val:null }], alAbrir:(c, fin) => $$('[data-v]', c).forEach(x => x.onclick = () => fin(x.dataset.v)) });
          if(!v) return; borrar = v === 'borrar';
        }
      } else if(Mio.SECC.includes(sec) && Mio.uid && !Mio.falla){
        // V20.11: si la nube ya tiene cosas de otro aparato, se pregunta qué copia quieres (y antes se guardan las dos)
        const r = await this.preguntarNube(sec, nom); if(!r) return;
        if(r === 'hecho'){ this.ir('donde', null, true); Portada.pintar(); return; }
      } else if(!Mio.uid && !Guardar.uid()){
        if(!await popConfirmar('☁️ Guardar ' + nom + ' en la nube', 'Ahora no has entrado con tu cuenta. Se guardará' + n + ' en el aparato y se subirá' + n + ' a la nube cuando entres.', 'De acuerdo')) return;
      }
      toast('⏳ Pasando ' + nom + '…', null, null, 20000);
      try{ await this.aplicarDonde(sec, a, borrar); toast(a === 'nube' ? '☁️ ' + capital(nom) + ' se guarda' + n + ' en la nube' : '📱 ' + capital(nom) + ' se guarda' + n + ' en este aparato'); }
      catch(e){ console.warn(e); popAviso('No se ha podido cambiar', e.message || 'Inténtalo otra vez.'); }
      this.ir('donde', null, true); Portada.pintar();
    });
  },

  datosSeguro(sec, docs){ return sec === 'tickets' ? { tickets:docs, gastos:[], fotos:{} } : sec === 'gastos' ? { tickets:[], gastos:docs, fotos:{} } : sec === 'agenda' ? { agenda:docs, fotos:{} } : { sitios:docs, fotos:{} }; },
  async preguntarNube(sec, nom){
    const k = sec === 'gastos' || sec === 'tickets' ? 'tickets' : sec;
    let nube; try{ nube = await Mio.nubeDe(sec); }catch(e){ popAviso('No he podido mirar la nube', 'No he cambiado nada. ' + (e.message || '')); return null; }
    const aqui = Mio.todos(sec);
    const cuenta = l => sec === 'gastos' ? l.filter(x => x.tipo === 'gasto' || x.tipo === 'gx-c').length : sec === 'tickets' ? l.filter(x => !x.tipo).length : sec === 'agenda' ? l.reduce((s, d) => s + ((d.items || []).length), 0) : l.length;
    const nN = cuenta(nube), nA = cuenta(aqui);
    if(!nube.length || !aqui.length){ try{ await Seguro.instantanea(k, 'antes'); }catch(e){} return 'juntar'; }   // solo hay en un sitio: no hay nada que elegir
    const cifra = sec === 'gastos' && (nube.some(x => x.tipo === 'gastos-cifra') || aqui.some(x => x.tipo === 'gastos-cifra'));
    const v = await popup({ tit:'☁️ ' + capital(nom) + ' ya está en la nube', html:`<p>En la nube ya hay ${nom} de otro aparato (<b>${nN}</b>) y en este aparato hay <b>${nA}</b>. ¿Qué quieres que quede en la nube?</p>
        <button class="opcion" data-v="juntar">🔀 Juntar las dos <small class="ls-op-sub">no se borra nada; lo que es igual no se repite${cifra ? ' (con la misma contraseña)' : ''}</small></button>
        <button class="opcion" data-v="aqui">📱 La de este aparato <small class="ls-op-sub">sustituye lo que hay en la nube</small></button>
        <button class="opcion" data-v="nube">☁️ La de la nube <small class="ls-op-sub">lo de este aparato deja de verse aquí</small></button>
        <p class="aj-ayuda" style="margin-top:10px">🛟 Antes de cambiar nada se guardan <b>las dos</b> en una copia (Copias de seguridad › 🕒 Ver y recuperar).${cifra ? ' Al juntar vale la contraseña de la nube (la misma que usas en tus otros aparatos).' : ''}</p>`,
      botones:[{ txt:'Cancelar', val:null }], alAbrir:(c, fin) => $$('[data-v]', c).forEach(x => x.onclick = () => fin(x.dataset.v)) });
    if(!v) return null;
    try{ await Seguro.instantanea(k, 'antes'); await Seguro.guardarAntes(k, this.datosSeguro(sec, nube), nN); }
    catch(e){ console.warn(e); popAviso('No he podido hacer la copia', 'Por seguridad, no he cambiado nada. ' + (e.message || '')); return null; }
    if(v === 'juntar') return 'juntar';
    toast('⏳ Un momento…', null, null, 20000);
    try{
      if(v === 'aqui'){ await Mio.vaciarNubeDe(sec, new Set(aqui.map(x => x.id))); await this.aplicarDonde(sec, 'nube', false); toast('☁️ En la nube queda la de este aparato', null, null, 3000); }
      else { await Mio.usarNube(sec); if(typeof Aparatos !== 'undefined') Aparatos.publicar(); toast('☁️ Ahora ves la de la nube', null, null, 3000); }
      if(sec === 'gastos' && typeof Gastos !== 'undefined' && Gastos._olvidar) Gastos._olvidar();
    }catch(e){ console.warn(e); popAviso('No se ha podido acabar', (e.message || '') + ' Tienes las dos copias en Copias de seguridad › 🕒 Ver y recuperar.'); }
    return 'hecho';
  },

  /* ---------- COPIAS DE SEGURIDAD ---------- */
  p_copias(){
    const nNotas = Mio.todos('agenda').reduce((n, d) => n + (d.items || []).length, 0), nCasas = Mio.todos('sitios').filter(x => x.tipo === 'casa').length;
    const mia = `<div class="gen-que">${[['agenda','📒 Agenda', nNotas + (nNotas === 1 ? ' nota' : ' notas')],['tickets','🧾 Tickets', Mio.todos('tickets').filter(t => !t.tipo).length + ''],['gastos','💶 ' + esc(Gastos.nombre()), Gastos.cerrado() ? '🔒' : Gastos.todos().length + ''],['sitios','🏡 Sitios', nCasas + (nCasas === 1 ? ' casa' : ' casas')],['listas','📝 Listas', Listas.datos.length + '']].map(([k, t, n]) =>
        `<label class="check" style="margin-top:0"><input type="checkbox" data-que="${k}" checked><span class="caja"></span><span>${t}<small>${n}</small></span></label>`).join('')}</div>
      <div class="gen-btns"><button class="btn-pri" id="genExp">⬇️ Exportar copia</button><button class="btn-sec" id="genImp">⬆️ Importar copia</button></div>
      <input type="file" id="genImpIn" accept=".json,application/json" hidden>
      <p class="aj-ayuda" style="margin-top:10px">🏠 <b>¿Tienes cosas en HOME?</b> En HOME pulsa «⬇ Exportar copia» y aquí, «⬆️ Importar copia» con ese archivo (hogar-copia-….json): sus <b>casas, sitios y cosas</b> pasan a Sitios y sus <b>tickets</b> a Tickets, con las fotos.</p>`;
    // V19.6 · Copias seguras: por apartados, automáticas y sin repetir (seguro.js)
    const marca = Seguro.SECC.map(x => `<label class="check" style="margin-top:4px"><input type="checkbox" data-sg="${x.k}" checked><span class="caja"></span><span>${x.ico} ${x.t}</span></label>`).join('');
    return this.nota('💡 La app ya hace <b>sola</b> una copia de cada apartado cada día. Aun así, guarda de vez en cuando una copia en iCloud (por ejemplo en «Copies Seg»). <b>No subas nunca estos archivos a GitHub</b>: tienen tus datos.')
      + this.tarjeta('🛟 Copias automáticas', '<button class="btn-pri btn-ancho" id="sgAuto">🕒 Ver y recuperar</button>',
          'Cada día, al abrir la app, se guarda sola una copia de Tareas, Listas, Agenda, Tickets, Sitios, Notas secretas, Bloc de notas y Escribir: los últimos 14 días en este aparato y 10 días en tu cuenta. Si un día falta algo, recupéralo de aquí. (Las fotos y las grabaciones no van en estas copias.)')
      + this.tarjeta('💾 Hacer una copia', `<div class="sg-rapidas"><button class="btn-sec" id="sgTodo">☑️ Marcar todo</button><button class="btn-sec" id="sgNada">⬜️ Quitar todo</button></div><div class="gen-que">${marca}</div><div class="gen-btns"><button class="btn-pri" id="sgExp">⬇️ Guardar copia</button><button class="btn-sec" id="sgImp">⬆️ Recuperar de un archivo</button></div><input type="file" id="sgImpIn" accept=".json,application/json" hidden>`,
          'Marca lo que quieres guardar: todo, o solo un apartado. Se guarda <b>un solo archivo</b> (con todo marcado, <b>PorHacer_Todo_fecha.json</b>). Al recuperar eliges qué apartados y si <b>juntar</b> (nada se borra y <b>nada se repite</b>) o <b>dejarlo como en la copia</b>. También sirve para las copias de antes y para las de HOME.')
      + this.tarjeta('🧹 Quitar repetidos', '<button class="btn-sec btn-ancho" id="sgRep">🧹 Buscar repetidos</button>', 'Busca tickets, notas de la agenda, puntos de las listas, cosas de los sitios y tareas que estén dos veces. Te enseña cuántos hay antes de quitarlos.')
      + '<p class="cc-o">Otras copias:</p>'
      + this.acord('tareas', '📊', 'Espacio y copia de las tareas', 'Fotos, vídeos y audios de las tareas · espacio usado', '<div id="ajCopias"></div>')
      + this.acord('gastos', '💶', esc(Gastos.nombre()) + ' (de Tickets)', 'Solo esta lista, cifrada con una contraseña', `<p class="aj-ayuda">Se guarda <b>PorHacer_Gastos_fecha.json</b>, cifrado como las Notas secretas: <b>sin la contraseña nadie lo puede abrir</b>.</p>
          <div class="gen-btns"><button class="btn-pri" id="cgExp">⬇️ Exportar (cifrada)</button><button class="btn-sec" id="cgImp">⬆️ Importar</button></div><input type="file" id="cgImpIn" accept=".json,application/json" hidden>`);
  },
  e_copias(cont){
    this.enlazarEnlaces(cont);
    $('#cgExp', cont).onclick = () => CopiaGastos.exportar();
    $('#cgImp', cont).onclick = () => $('#cgImpIn', cont).click();
    $('#cgImpIn', cont).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if(f) CopiaGastos.importar(f); };
    const dT = $('.aj-acord[data-ac="tareas"]', cont); if(dT) dT.addEventListener('toggle', () => { if(dT.open) Copias.pintar(); });
    $('#sgAuto', cont).onclick = () => Seguro.verAutomaticas();
    $('#sgRep', cont).onclick = () => Seguro.quitarRepetidos();
    $('#sgExp', cont).onclick = ev => { const q = $$('[data-sg]', cont).filter(i => i.checked).map(i => i.dataset.sg); if(!q.length){ toast('Marca al menos un apartado'); return; } Seguro.exportar(q, ev.currentTarget); };
    const casillas = $$('[data-sg]', cont), texto = () => { const n = casillas.filter(i => i.checked).length; $('#sgExp', cont).textContent = n === casillas.length ? '⬇️ Guardar todo' : n ? '⬇️ Guardar ' + (n === 1 ? 'este apartado' : 'estos ' + n + ' apartados') : '⬇️ Guardar copia'; };
    casillas.forEach(i => i.onchange = texto); texto();
    $('#sgTodo', cont).onclick = () => { casillas.forEach(i => i.checked = true); texto(); };
    $('#sgNada', cont).onclick = () => { casillas.forEach(i => i.checked = false); texto(); };
    $('#sgImp', cont).onclick = () => $('#sgImpIn', cont).click();
    $('#sgImpIn', cont).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if(f) Seguro.importar(f); };
  },

  async importarHome(obj){
    const r = Mio.resumenHome(obj);
    if(!r.casas && !r.tickets){ popAviso('Copia de HOME', 'Esta copia de HOME no tiene casas ni tickets. En HOME, pulsa «⬇ Exportar copia» y elige el archivo nuevo.'); return; }
    const dia = obj.exportedAt ? ' del ' + new Date(obj.exportedAt).toLocaleDateString('es-ES') : '';
    const v = await popup({ tit:'🏠 Copia de HOME' + dia, html:`<p>¿Qué quieres pasar a PorHacer3?</p>
      ${r.casas ? `<label class="check"><input type="checkbox" id="hmSit" checked><span class="caja"></span><span>🏡 Sitios<small>${r.casas} ${r.casas === 1 ? 'casa' : 'casas'} · ${r.sitios} ${r.sitios === 1 ? 'sitio' : 'sitios'} · ${r.cosas} ${r.cosas === 1 ? 'cosa' : 'cosas'}, con sus fotos</small></span></label>` : ''}
      ${r.tickets ? `<label class="check"><input type="checkbox" id="hmTk" checked><span class="caja"></span><span>🧾 Tickets<small>${r.tickets} ${r.tickets === 1 ? 'ticket' : 'tickets'}, con sus fotos</small></span></label>` : ''}
      <p class="aj-ayuda" style="margin-top:8px">Se añade a lo que ya tienes. Lo que ya pasaste antes no se repite. Si una casa se llama igual que una tuya, sus sitios van dentro de la tuya. En HOME no se borra nada.</p>`,
      botones:[{ txt:'Cancelar', val:null }, { txt:'Pasar', cls:'btn-pri', val:c => ({ sit:!!($('#hmSit', c) || {}).checked, tk:!!($('#hmTk', c) || {}).checked }) }] });
    if(!v || (!v.sit && !v.tk)) return;
    toast('🏠 Pasando de HOME…', null, null, 60000);
    try{
      const txt = [];
      if(v.sit){ const s = await Mio.sitiosDesdeHome(obj, (i, t) => toast('🏡 Pasando sitios de HOME… ' + i + ' de ' + t, null, null, 60000));
        txt.push(s.casas + ' casas, ' + s.sitios + ' sitios y ' + s.cosas + ' cosas' + (s.ya ? ' (' + s.ya + ' ya estaban)' : '')); }
      if(v.tk){ const k = await Mio.desdeHome(obj, (i, t) => toast('🧾 Pasando tickets de HOME… ' + i + ' de ' + t, null, null, 60000));
        txt.push(k.nuevos + ' tickets' + (k.ya ? ' (' + k.ya + ' ya estaban)' : '')); }
      toast('✅ De HOME: ' + txt.join(' · '), null, null, 6000);
      this.ir('copias', 'mio', true);
    }catch(err){ console.warn(err); popAviso('Copia de HOME', 'No se ha podido pasar: ' + err.message); }
  },

  /* ---------- ESCRIBIR ---------- */
  p_escribir(){
    return this.tarjeta('✏️ Nombre del botón', `<label class="lbl">En la portada se llama<input id="ajEsNom" value="${esc((App.ajustes.nombreEscribir || '').trim())}" placeholder="Escribir" autocomplete="off"></label>
        <div class="web-btns"><button class="btn-pri" id="ajEsGuardar">💾 Guardar</button></div>`, 'Ponle el nombre que quieras: «Mis textos», «Diario», «Escribir»…')
      + this.tarjeta('🌍 Idioma en el que dictas', this.seg('ajEsIdi', [['es-ES','Español'],['ca-ES','Català'],['en-GB','English'],['fr-FR','Français']], Escribir.idioma()),
        'Es el idioma que escucha el botón 🎤 Dictar de «' + esc(Escribir.nombre()) + '». Puedes cambiarlo cuando quieras.')
      + this.tarjeta('🎤 Cómo funciona', `<ul class="aj-lista"><li>Pulsa <b>🎤 Dictar</b> y habla: se escribe donde está el cursor. Pulsa otra vez para parar.</li>
        <li>Puedes decir «coma», «punto», «punto y aparte» o «nueva línea» (en català: «coma», «punt», «punt i a part», «línia nova»; in English: «comma», «full stop», «new paragraph», «new line»; en français: «virgule», «point», «nouveau paragraphe», «à la ligne»).</li><li><b>B</b>, <i>I</i>, <u>S</u>, <b>ab</b> (marcador) y el tamaño se <b>encienden en verde</b>: lo que escribes sale así hasta que lo vuelves a pulsar. Si antes seleccionas un trozo, se lo pone (o se lo quita) a ese trozo.</li><li><b>✅ ▾</b>: iconos para poner en la hoja. <b>🧹 Sin formato</b>: quita negrita, colores y tamaños de lo seleccionado (o del párrafo donde está el cursor).</li><li><b>Fotos</b>: pégalas (copiar y pegar), arrástralas o usa 📷. Toca una foto para hacerla pequeña, mediana o grande, o quitarla.</li>
        <li>Se guarda solo, <b>en este aparato</b>. En «📄 Mis escritos» tienes todos.</li><li><b>◻︎ Figura</b>: cuadrado, redondeado, óvalo, redonda, <b>línea</b> o <b>flecha</b> (fina, llena o doble), con el color y el grosor que quieras, para remarcar lo que has escrito. <b>Arrástrala</b> para moverla, <b>tira de las esquinas</b> para hacerla más grande o más pequeña y <b>gírala</b> con la bolita azul <b>↻</b> de arriba. Puede ir <b>delante o detrás del texto</b>. Para cambiar colores, grosor o giro: tócala y pulsa «◻︎ Figura». Las de detrás se cogen tocando su borde.</li><li><b>📂 Abrir</b>: abre un <b>.docx</b> (Word o Pages) con su formato y fotos, o el texto de un <b>PDF</b>, para leerlo y cambiarlo.</li><li><b>💾 Guardar ▾</b>: Guardar y Guardar como; <b>✕ Cerrar</b> deja el apartado sin documento y pregunta si hay cambios. <b>📤 Exportar ▾</b>: 🖨️ <b>Imprimir</b>, 📕 <b>PDF</b> (en hojas A4 de verdad, con letra de 12, como Word) o 📄 <b>.docx</b> para Word y Pages (te pregunta el nombre; el documento sigue abierto después de guardarlo).</li><li><b>✨ Título</b>: títulos de letras grandes con varios estilos; toca una letra para darle su color (o 🌈). Tócalo en la hoja para cambiarlo.</li><li><b>📑 Cabecera y pie</b>: texto (hasta 3 líneas) e imágenes arriba y abajo de cada hoja, número de página en cualquier esquina o en medio, y si quieres, sin nada en la primera página.</li><li><b>📏 Regla</b>: regla de arriba y/o al lado. <b>Toca la regla de arriba</b> para poner un tabulador (⌐); arrástralo para moverlo y tira hacia abajo para quitarlo. <b>⇥ Tab</b> (o la tecla Tab) salta al siguiente; si no hay ninguno, de centímetro en centímetro.</li><li><b>Aa ▾</b>: el tamaño de la letra en puntos, de 6 a 120 (o pequeña, normal, grande, título).</li><li><b>📄 Hoja</b>: hojas en vertical u horizontal (también al imprimir, en el PDF y en el .docx).</li><li><b>⇤ y ↔</b>: alinear el párrafo a la izquierda o en el centro.</li><li><b>Mueve los botones de arriba</b>: mantén pulsado uno y arrástralo a otro sitio; se queda guardado.</li><li><b>𝐀 Letra ▾</b> y <b>🎨 Color ▾</b>: el tipo y el color de la letra (salen las letras que tiene tu aparato).</li><li><b>📕 PDF</b>: abre un PDF tal cual para leerlo, escribir encima con el dedo o el lápiz, subrayar con marcador (amarillo, verde, rosa, azul), traducir una palabra tocándola y guardarlo con tus marcas.</li></ul>`)
      + this.tarjeta('↔️ Botones de arriba', '<div class="web-btns"><button class="btn-sec" id="ajEsOrden">↺ Volver al orden de siempre</button></div>', 'Los botones de la barra se mueven manteniendo pulsado uno y arrastrándolo.')
      + this.nota('El idioma de los otros micros (tareas, agenda…) se elige en ' + this.enlace('general', '⚙️ General'));
  },
  e_escribir(cont){
    $('#ajEsOrden', cont).onclick = () => { Escribir.ordenBarraDeSiempre(); toast('↺ Botones en el orden de siempre'); };
    this.enlazarEnlaces && this.enlazarEnlaces(cont);
    this.enlazarSeg('ajEsIdi', async v => { App.ajustes.idiomaEscribir = v; await this.guardar(); toast('🎤 Dictar en ' + Voz.NOMBRES[v.slice(0,2)]); });
    $('#ajEsGuardar', cont).onclick = async () => { App.ajustes.nombreEscribir = $('#ajEsNom', cont).value.trim(); await this.guardar(); Portada.pintar(); toast('✏️ El botón se llama «' + Escribir.nombre() + '»'); };
  },

  /* ---------- WEBS PERSONALES (los botones «Personal» de la portada) ---------- */
  p_webs(){
    return this.tarjeta('🌐 Botones «Personal» (tus webs)', ['web1', 'web2'].map(k => { const w = Webs.de(k); return `<div class="web-cfg" data-web="${k}">
          <div class="web-cab"><span class="web-ic">${icono('web')}</span><b>${esc(Webs.nombre(k))}</b></div>
          <label class="lbl">Nombre del botón<input data-c="nombre" value="${esc(w.nombre || '')}" placeholder="${k === 'web1' ? 'Personal' : 'Personal 2'}" autocomplete="off"></label>
          <label class="lbl">Dirección de la web<input data-c="url" type="url" inputmode="url" value="${esc(w.url || '')}" placeholder="Ej.: www.miweb.com o http://…" autocomplete="off" autocapitalize="off"></label>
          <label class="lbl">Usuario (opcional)<input data-c="usuario" value="${esc(w.usuario || '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          <label class="lbl">Contraseña (opcional)<span class="web-clave"><input data-c="clave" type="password" value="${esc(w.clave || '')}" autocomplete="new-password"><button type="button" class="web-ojo" data-ojo aria-label="Ver la contraseña">👁</button></span></label>
          <div class="web-btns"><button class="btn-pri" data-wguardar>💾 Guardar</button><button class="btn-sec" data-wprobar>🌐 Probar</button></div></div>`; }).join(''),
          'Dos botones para la portada con <b>la web que quieras</b>. Al tocarlos se abre la web y, si has puesto la contraseña, se <b>copia</b> para que solo tengas que pegarla. Se guarda en este aparato y también <b>en tu cuenta de la nube</b> (solo la ves tú): si el iPhone lo pierde, se recupera solo al entrar.');
  },
  e_webs(cont){
    $$('.web-cfg', cont).forEach(f => {
      const k = f.dataset.web, leer = () => { const w = {}; $$('[data-c]', f).forEach(i => w[i.dataset.c] = i.value.trim()); return w; };
      $('[data-ojo]', f).onclick = () => { const i = $('[data-c="clave"]', f); i.type = i.type === 'password' ? 'text' : 'password'; };
      $('[data-wguardar]', f).onclick = async () => { const w = leer(); toast('🌐 Comprobando la web…', null, null, 4000);
        w.url = await Webs.arreglar(w.url); $('[data-c="url"]', f).value = w.url; Webs.poner(k, w); $('.web-cab b', f).textContent = Webs.nombre(k); Portada.pintar(); this.marcarGuardado();
        toast('🌐 «' + Webs.nombre(k) + '» guardado' + (w.url.startsWith('http://') ? ' · esta web no es segura (http)' : '')); };
      $('[data-wprobar]', f).onclick = () => { const w = leer(), antes = Webs.de(k);
        if(antes.url && antes.url.replace(/^https?:\/\//, '') === w.url.replace(/^https?:\/\//, '')) w.url = antes.url;   // la que ya se comprobó al guardar
        Webs.poner(k, w); Webs.abrir(k); };
    });
  },

  /* ---------- PORHACER (TAREAS) ---------- */
  p_porhacer(){
    const a = App.ajustes;
    return this.nota('Los <b>tableros</b> (crear, compartir, cambiar) están en ' + this.enlace('cuenta', '☁️ Cuenta y nube'))
      + this.acord('colores', '🎨', 'Colores de Tareas', 'Ahora: ' + TemaSec.nombre('tareas'), TemaSec.rejilla('tareas') + '<p class="aj-ayuda">Solo cambian <b>Tareas</b> (también con el botón 🎨 de arriba, dentro de Tareas).</p>')
      + this.acord('columnas', '🗂️', 'Columnas', 'Nombre, color, orden, mostrar u ocultar', '<div id="ajColumnas"></div>')
      + this.acord('personas', '👥', 'Personas', 'A quién se le pueden asignar tareas', '<div id="ajPersonas"></div>')
      + this.acord('fiesta', '🎉', 'Al acabar una tarea', 'Confeti, mensaje, música y email', '<div id="ajFiesta"></div>')
      + this.acord('fotos', '📷', 'Fotos y vídeos', 'Cuánto se aligeran al guardarlos',
        `<h5 class="aj-sub">Calidad de las fotos</h5>${this.seg('ajFoto', [['ligera','Ligera'],['normal','Normal'],['alta','Alta']], a.calidadFoto)}
         <p class="aj-ayuda">Ligera ≈ 150 KB · Normal ≈ 300 KB · Alta ≈ 700 KB por foto (una foto del móvil sin aligerar suele pesar 3-5 MB).</p>
         <h5 class="aj-sub">Calidad de los vídeos</h5>${this.seg('ajVid', [['ligera','Ligera'],['normal','Normal'],['alta','Alta']], a.calidadVideo)}
         <p class="aj-ayuda">Ligera ≈ 5 MB/min · Normal ≈ 10 MB/min · Alta ≈ 19 MB/min.</p>`)
      + this.acord('emails', '✉️', 'Emails', 'La firma de los emails que envía la app',
        `<input id="ajFirma" class="aj-input" placeholder="Por ejemplo: Elisabeth" value="${esc(a.firma || '')}"><p class="aj-ayuda">Sale al final de los emails de tareas y recordatorios.</p>`);
  },
  e_porhacer(cont){
    const a = App.ajustes;
    this.enlazarEnlaces(cont); TemaSec.enlazar(cont, 'tareas');
    this.columnas(); this.personas(); this.fiesta();
    this.enlazarSeg('ajFoto', async v => { a.calidadFoto = v; await this.guardar(); });
    this.enlazarSeg('ajVid', async v => { a.calidadVideo = v; await this.guardar(); });
    $('#ajFirma').onchange = async e => { a.firma = e.target.value.trim(); await this.guardar(); toast('✉️ Firma guardada'); };
  },

  /* ---------- CALENDARIO ---------- */
  p_cal(){
    return this.tarjeta('📅 Al abrir el calendario, ver…', this.seg('ajCalModo', [['dia','Día'],['mes','Mes'],['anio','Año']], App.ajustes.calModo || 'mes'),
        'El calendario muestra las tareas que tienen fecha. Si cambias de vista dentro del calendario, se recuerda.')
      + this.tarjeta('🎨 Colores de el Calendario Tareas', TemaSec.rejilla('cal'), 'Solo cambian <b>el Calendario Tareas</b> (también se cambian con el botón 🎨 de arriba, dentro del apartado). «Como la app» = el tema de toda la app.');
  },
  e_cal(cont){ this.enlazarEnlaces(cont); TemaSec.enlazar(cont, 'cal'); this.enlazarSeg('ajCalModo', async v => { App.ajustes.calModo = v; Cal.modo = v; await this.guardar(); }); },

  /* ---------- LISTAS ---------- */
  p_listas(){
    const a = App.ajustes;
    const filas = Listas.datos.map(l => { const act = Listas.colorDe(l), img = !!Listas.fondos[l.id];
      return `<div class="aj-lista"><b>📝 ${esc(l.nombre)}${img ? ' <small>(con imagen de fondo)</small>' : ''}</b>
        <div class="aj-muestras">${Listas.TEMAS.map(([k, n, g]) => `<button data-lista="${l.id}" data-t="${k}" class="${k === act && !img ? 'on' : ''}" title="${n}" style="background:${g || 'linear-gradient(180deg,var(--bg),var(--card))'}">${k === 'app' ? 'App' : ''}</button>`).join('')}</div></div>`; }).join('');
    return this.tarjeta('🎨 El color de cada lista', filas || '<p class="aj-ayuda">Aún no tienes listas.</p>',
        'Cada lista puede tener su color. «App» = como el tema de toda la app. La imagen de fondo se pone dentro de la lista, en ⚙️.')
      + this.tarjeta('🔊 Sonidos', this.seg('ajSonL', [['si','🔊 Con sonido'],['no','🔇 Sin sonido']], a.sonidoListas || 'si'), 'El «tilín» al marcar un punto como hecho y al ponerle la estrella ⭐.')
      + this.tarjeta('📨 Aviso al pasar un punto al PorHacer', this.seg('ajPopL', [['4','4 s'],['8','8 s'],['15','15 s'],['0','Hasta cerrarlo']], String(a.popupLista || '8')), 'Cuánto rato se ve la ventanita «¡Pasado al PorHacer!».');
  },
  e_listas(cont){
    const a = App.ajustes;
    $$('[data-lista]', cont).forEach(b => b.onclick = async () => {
      const l = Listas.datos.find(x => x.id === b.dataset.lista); if(!l) return;
      l.tema = { color:b.dataset.t, elegido:b.dataset.t !== 'app' }; if(Listas.fondos[l.id]) await Listas.ponerFondo(l, null);
      await Listas.guardar(l); this.ir('listas', null, true); toast('🎨 «' + l.nombre + '»: ' + (Listas.TEMAS.find(t => t[0] === b.dataset.t) || [])[1]);
    });
    this.enlazarSeg('ajSonL', async v => { a.sonidoListas = v; await this.guardar(); });
    this.enlazarSeg('ajPopL', async v => { a.popupLista = v; await this.guardar(); });
  },

  /* ---------- AGENDA ---------- */
  p_agenda(){
    return this.tarjeta('📒 Al abrir la agenda, ver…', this.seg('ajAgModo', [['dia','Día'],['mes','Mes'],['anio','Año']], Agenda.modo || 'mes'),
        'Si cambias de vista dentro de la agenda, se recuerda.')
      + this.tarjeta('↩️ Tiempo para «Deshacer»', this.seg('ajAgDesh', [[3,'3 s'],[5,'5 s'],[8,'8 s'],[10,'10 s'],[15,'15 s']], Agenda.segDeshacer()),
        'En la vista <b>Día</b>, <b>mantén pulsada una nota</b> y deslízala: ← a la izquierda (rojo) la <b>eliminas</b>; → a la derecha (naranja) la <b>cambias de día</b>. Durante estos segundos sale «Deshacer» por si te equivocas.')
      + this.tarjeta('🎨 Colores de la Agenda', TemaSec.rejilla('agenda'), 'Solo cambian <b>la Agenda</b> (también se cambian con el botón 🎨 de arriba, dentro del apartado). «Como la app» = el tema de toda la app.')
      + this.nota('Los colores de cada nota y de cada día se eligen en la misma agenda, al tocar el día.');
  },
  e_agenda(cont){ this.enlazarEnlaces(cont); TemaSec.enlazar(cont, 'agenda'); this.enlazarSeg('ajAgModo', async v => { Agenda.modo = v; lsSet('ph3-ag-modo', v); Agenda.pintar(); }); this.enlazarSeg('ajAgDesh', async v => { lsSet('ph3-ag-deshacer', v); toast('↩️ «Deshacer» durante ' + v + ' segundos'); }); },

  /* ---------- TICKETS ---------- */
  p_tickets(){
    const act = Tickets.tema().k;
    return this.tarjeta('🎨 Colores de los tickets', `<div class="tk-temas">${Tickets.TEMAS.map(t => `<button data-tkt="${t.k}" class="${t.k === act ? 'on' : ''}"><span class="tk-tm" style="${t.k === 'app' ? 'background:linear-gradient(135deg,var(--bg),var(--card));border-color:var(--accent)' : `background:linear-gradient(135deg,${t.bg},${t.soft});border-color:${t.acc}`}"><i style="background:${t.k === 'app' ? 'var(--accent)' : t.acc}"></i></span>${t.name}</button>`).join('')}</div>`,
      'Solo cambian la pantalla de los tickets y su PDF. «Como la app» = el tema de toda la app.')
      + this.tarjeta('🔒 Cifrado de «' + esc(Gastos.nombre()) + '»', '<div id="ajGxCif"></div>');
  },
  e_tickets(cont){ $$('[data-tkt]', cont).forEach(b => b.onclick = () => { lsSet('ph3-tk-tema', b.dataset.tkt); Tickets.ponerTema(); this.ir('tickets', null, true); }); GxCifra.pintar($('#ajGxCif', cont)); },

  /* ---------- SITIOS ---------- */
  p_sitios(){
    const cs = Sitios.casas();
    const filas = cs.map(h => { const p = Sitios.pal(h.color);
      return `<details class="aj-casa"><summary><span class="aj-casa-m" style="background:${p.shades[1]};border-color:${p.ac}">${Sitios.icoHtml(h, '🏠')}</span><span class="aj-ac-tx"><b>${esc(h.nombre)}</b><small>${esc(p.name || '')} · toca para cambiar</small></span><em>›</em></summary>
        <div class="st-pals">${PAL_KEYS.map(k => `<button data-casa="${h.id}" data-pal="${k}" class="${k === h.color ? 'on' : ''}" title="${esc(PALETTES[k].name)}" style="background:${PALETTES[k].shades[1]};border-color:${PALETTES[k].ac}"></button>`).join('')}</div></details>`; }).join('');
    return this.tarjeta('🎨 Colores de Sitios (fondo y botones)', TemaSec.rejilla('sitios'), 'El fondo de «Mis sitios», los botones y las ventanas. También se cambia con el botón 🎨 de arriba, dentro de Sitios. Dentro de cada casa manda el color de la casa.')
      + this.tarjeta('🏠 El color de cada casa', filas || '<p class="aj-ayuda">Aún no tienes casas. Créalas en Sitios.</p>',
      'Cada casa tiene su color: se ve en su tarjeta y dentro de la casa. También se cambia desde el ⋯ de cada casa.')
      + this.tarjeta('↩️ Deshacer al eliminar', this.seg('ajStDes', [['3','3 s'],['5','5 s'],['8','8 s'],['10','10 s'],['15','15 s'],['30','30 s']], String(Sitios.segDeshacer())),
      'Al deslizar una cosa a la izquierda se elimina, y sale «Deshacer» durante estos segundos.');
  },
  e_sitios(cont){ this.enlazarSeg('ajStDes', v => { lsSet('ph3-st-deshacer', v); toast('↩️ «Deshacer» durante ' + v + ' segundos', null, null, 1500); }); TemaSec.enlazar(cont, 'sitios'); $$('[data-casa]', cont).forEach(b => b.onclick = async () => { const h = Sitios.s(b.dataset.casa); if(!h) return; await Sitios.guardar({ ...h, color:b.dataset.pal }); this.ir('sitios', null, true); toast('🎨 ' + h.nombre + ': ' + PALETTES[b.dataset.pal].name); }); },

  /* ---------- CALCULADORA y NOTAS SECRETAS ---------- */
  p_calc(){ return '<div id="ajCalc"></div>'; },
  e_calc(){ Calc.pintarAjustes($('#ajCalc')); },
  p_grabar(){
    const n = Grabar.lista.length, t = Grabar.lista.reduce((s, x) => s + (x.size || 0), 0);
    return this.tarjeta('🎙️ Notas de voz', `<p class="aj-ayuda">Tienes <b>${n}</b> ${n === 1 ? 'nota' : 'notas'} (${tamTxt(t)}).</p>`,
      'Se guardan <b>solo en este aparato</b>, en mp3 ligero (unos 360 KB por minuto). Para tener una nota en otro sitio, deslízala a la <b>derecha</b> y guárdala en Archivos o Descargas.')
      + this.tarjeta('🎨 Colores de Grabar', TemaSec.rejilla('grabar'), 'Solo cambian <b>Grabar</b> (también se cambian con el botón 🎨 de arriba, dentro del apartado). «Como la app» = el tema de toda la app.');
  },
  e_grabar(cont){ TemaSec.enlazar(cont, 'grabar'); },
  p_bloc(){ return '<div id="ajBloc"></div>'; },
  e_bloc(){ Bloc.pintarAjustes($('#ajBloc')); },

  /* Temas rápidos */
  temas(){
    const a = App.ajustes;
    const titulo = g => `<h4 class="temas-grupo">${g === 'blanco' ? '⚪ Con fondo blanco' : g === 'home' ? '🏠 Como en HOME' : g === 'pastel' ? '🌸 Pasteles (como la agenda de HOME)' : g === 'especial' ? '✨ Especiales, con fondo de dos colores' : '🎨 Con fondo de color'}</h4>`;
    let grupoAnt = null;
    $('#ajTemas').innerHTML = Object.entries(TEMAS).map(([k, t]) => {
      const c = t.c, g = t.grupo || 'color', cab = g !== grupoAnt ? titulo(g) : ''; grupoAnt = g;
      return cab + `<button class="tema ${a.tema===k?'on':''}" data-k="${k}">
        <div class="prev" style="background:linear-gradient(180deg,${c.bg},${c.bg2})">
          <i style="background:${c.card};border-color:#e5484d"></i><i style="background:${c.card};border-color:#3b82f6"></i><i style="background:${c.card};border-color:#22a55a"></i>
          <em style="background:linear-gradient(180deg,${c.accent2},${c.accent});box-shadow:0 0 0 3px ${c.dark}"></em>
        </div><b>${esc(t.nombre)}</b></button>`;
    }).join('') + (a.tema === 'propio' ? '<p class="aj-ayuda" style="grid-column:1/-1">Ahora usas tus propios colores (cambiados uno a uno). Elige un tema para volver a empezar desde él.</p>' : '')
      + '<p class="aj-ayuda" style="grid-column:1/-1">Si quieres, más abajo puedes cambiar cada color uno a uno.</p>';
    $$('#ajTemas .tema').forEach(b => b.onclick = async () => {
      a.tema = b.dataset.k; a.colores = { ...TEMAS[a.tema].c };
      TemaSec.aplicar(TemaSec.actual); await this.guardar(); this.temas(); pintarTodo();
      toast('🎨 Tema «' + TEMAS[a.tema].nombre + '»');
    });
  },

  /* Colores uno a uno */
  colores(){
    const a = App.ajustes, cont = $('#ajColores');
    cont.innerHTML = '<div class="aj-sec"><h4>Cambia cada color</h4><p class="aj-ayuda">Los cambios se ven al momento. «Otro color…» abre el selector libre.</p><div id="ajListaCol"></div></div>'
      + '<button class="btn-sec btn-ancho" id="ajResetCol">↺ Volver a los colores del tema</button>';
    const l = $('#ajListaCol');
    PARTES_COLOR.forEach(([k, nombre]) => {
      const f = document.createElement('div'); f.className = 'aj-fila';
      f.innerHTML = `<span>${esc(nombre)}</span><div></div>`;
      l.appendChild(f);
      selColor(f.lastElementChild, a.colores[k], PALETA.filter(p => p[0]).concat([['blanco','Blanco','#ffffff']]), async v => {
        a.colores[k] = v || '#ffffff'; a.tema = 'propio'; TemaSec.aplicar(TemaSec.actual); await this.guardar(); pintarTodo();
      });
    });
    $('#ajResetCol').onclick = async () => {
      const base = TEMAS[a.tema] ? a.tema : 'grises';
      a.tema = base; a.colores = { ...TEMAS[base].c }; TemaSec.aplicar(TemaSec.actual); await this.guardar(); this.colores(); pintarTodo();
    };
  },

  /* Cada tablero tiene sus columnas: arriba se elige de qué tablero son las que se ven y se cambian */
  nomTablero(){ return (typeof Nube !== 'undefined' && Nube.activa && Nube.tablero) ? Nube.nombreTablero(Nube.tablero) : ''; },
  selTablero(){
    if(typeof Nube === 'undefined' || !Nube.activa) return `<div class="aj-sec"><h4>📋 Tablero</h4><p class="aj-ayuda">Estas son las columnas de las tareas de este aparato. Si entras con tu cuenta, cada tablero tiene las suyas.</p></div>`;
    const ts = [...Nube.misTableros(), ...Nube.compartidos()];
    return `<div class="aj-sec"><h4>📋 ¿De qué tablero?</h4><select id="ajColTab" class="aj-sel-tab">${ts.map(t => `<option value="${t.id}" ${t.id === Nube.tid ? 'selected' : ''}>${esc(Nube.nombreTablero(t))}${Nube.esDueno(t) ? '' : ' (compartido)'}</option>`).join('')}</select>
      <p class="aj-ayuda" style="margin-top:6px">Cada tablero tiene sus propias columnas. Al elegir otro, también se abre ese tablero en Tareas.</p></div>`;
  },
  /* Columnas: mostrar/ocultar, nombre, color del borde, orden, nuevas */
  columnas(){
    const a = App.ajustes, cont = $('#ajColumnas');
    cont.innerHTML = `${this.selTablero()}<div class="aj-sec"><h4>Borde de las tareas</h4>
        <label class="check" style="margin-top:0"><input type="checkbox" id="ajBorde" ${a.bordeColumna?'checked':''}><span class="caja"></span><span>El borde de cada tarea toma el color de su columna<small>Ej.: Nueva = rojo, En curso = azul, En pausa = naranja, Acabada = verde</small></span></label></div>
      <div class="aj-sec"><h4>Columnas${this.nomTablero() ? ' de «' + esc(this.nomTablero()) + '»' : ''}</h4><p class="aj-ayuda">👁 muestra u oculta · ↑↓ cambia el orden · ✓ = las tareas de esa columna cuentan como «acabadas» (se tachan y no salen como vencidas).</p><div id="ajListaCols"></div>
      <button class="btn-pri btn-ancho" id="ajNuevaCol">＋ Nueva columna</button></div>`;
    $('#ajBorde').onchange = async e => { a.bordeColumna = e.target.checked; await this.guardar(); pintarTodo(); };
    const st = $('#ajColTab'); if(st) st.onchange = async () => {
      const tid = st.value; if(!tid || tid === Nube.tid) return;
      st.disabled = true; toast('📋 Abriendo «' + st.selectedOptions[0].textContent + '»…', null, null, 3000);
      try{ await Nube.conectar(tid); }catch(e){ console.warn(e); }
      // espera a que lleguen las columnas de ese tablero
      const antes = JSON.stringify(a.columnas); let n = 0;
      await new Promise(ok => { const t = setInterval(() => { n++; if(JSON.stringify(App.ajustes.columnas) !== antes || n > 20){ clearInterval(t); ok(); } }, 150); });
      this.columnas(); toast('🗂️ Columnas de «' + this.nomTablero() + '»', null, null, 1800);
    };
    const l = $('#ajListaCols');
    a.columnas.forEach((c, i) => {
      const n = App.tareas.filter(t => t.colId === c.id).length;
      const f = document.createElement('div'); f.className = 'col-fila'; f.style.setProperty('--cc', c.color);
      f.innerHTML = `<div class="r1"><input class="nom" value="${esc(c.nombre)}" maxlength="30"><button class="ico-b ${c.visible?'':'off'}" data-a="ver" title="Mostrar / ocultar">${c.visible?'👁':'🙈'}</button></div>
        <div class="r2"><div class="selc"></div><button class="ico-b ${c.hecha?'':'off'}" data-a="hecha" title="Cuenta como acabada">✓</button><button class="ico-b" data-a="sube" ${i===0?'disabled':''}>↑</button><button class="ico-b" data-a="baja" ${i===a.columnas.length-1?'disabled':''}>↓</button><button class="ico-b peligro" data-a="borrar" title="Borrar columna" ${a.columnas.length<2?'disabled':''}>🗑</button></div>
        <p class="aj-ayuda" style="margin:6px 2px 0">${n} tarea${n===1?'':'s'}</p>`;
      l.appendChild(f);
      selColor(f.querySelector('.selc'), c.color, PALETA.filter(p => p[0]), async v => { c.color = v; f.style.setProperty('--cc', v); await this.guardar(); pintarTodo(); }, true);
      f.querySelector('.nom').onchange = async e => { c.nombre = e.target.value.trim() || c.nombre; await this.guardar(); pintarTodo(); };
      f.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
        const ac = b.dataset.a;
        if(ac === 'ver') c.visible = !c.visible;
        if(ac === 'hecha') c.hecha = !c.hecha;
        if(ac === 'sube' && i > 0) [a.columnas[i-1], a.columnas[i]] = [a.columnas[i], a.columnas[i-1]];
        if(ac === 'baja' && i < a.columnas.length-1) [a.columnas[i+1], a.columnas[i]] = [a.columnas[i], a.columnas[i+1]];
        if(ac === 'borrar'){
          const otras = a.columnas.filter(x => x.id !== c.id);
          let destino = otras[0].id;
          if(n){
            destino = await popup({ tit:'Borrar «'+c.nombre+'»', html:`<p>Tiene ${n} tarea${n>1?'s':''}. ¿A qué columna las paso?</p><select id="dest">${otras.map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}</select>`,
              botones:[{txt:'Cancelar', val:null}, {txt:'Borrar', cls:'btn-pri', val:cx => $('#dest',cx).value}] });
            if(!destino) return;
          } else if(!await popConfirmar('Borrar «'+c.nombre+'»', 'La columna está vacía. ¿La borro?', 'Borrar')) return;
          for(const t of App.tareas.filter(t => t.colId === c.id)){ t.colId = destino; await guardarTarea(t); }
          a.columnas = otras;
        }
        await this.guardar(); this.columnas(); pintarTodo();
      });
    });
    $('#ajNuevaCol').onclick = async () => {
      const v = await popup({ tit:'Nueva columna' + (this.nomTablero() ? ' en «' + this.nomTablero() + '»' : ''), html:'<input id="ncNom" placeholder="Nombre (p. ej. Esperando respuesta)" maxlength="30">',
        botones:[{txt:'Cancelar', val:null}, {txt:'Crear', cls:'btn-pri', val:cx => $('#ncNom',cx).value.trim()}],
        alAbrir: cx => setTimeout(() => $('#ncNom',cx).focus(), 200) });
      if(!v) return;
      const usados = a.columnas.map(c => c.color);
      const libre = ['#8b5cf6','#14b8a6','#e0708f','#b9875a','#0ea5e9','#84cc16','#d4cc9e'].find(c => !usados.includes(c)) || '#8b5cf6';
      a.columnas.push({ id:nuevoId('c'), nombre:v, color:libre, visible:true, hecha:false });
      await this.guardar(); this.columnas(); pintarTodo(); toast('🗂️ Columna «'+v+'» creada' + (this.nomTablero() ? ' en «' + this.nomTablero() + '»' : ''));
    };
  },

  /* Personas (nombre, apellidos, email) */
  personas(){
    const cont = $('#ajPersonas');
    const l = App.personas.slice().sort((a,b) => nombreP(a).localeCompare(nombreP(b)));
    const tb = (typeof Nube !== 'undefined' && Nube.activa) ? Nube.tablero : null;
    const acceso = p => { if(!tb || !p.email) return ''; const em = p.email.toLowerCase();
      if(em === tb.duenoEmail || Nube.aceptados(tb).includes(em)) return ' · ✅ en el tablero';
      if((tb.miembros||[]).includes(em)) return ' · ⏳ invitada'; return ' · sin acceso'; };
    const puedeInvitar = p => tb && Nube.esDueno(tb) && p.email && !(tb.miembros||[]).includes(p.email.toLowerCase());
    cont.innerHTML = `<div class="aj-sec"><h4>Personas ${tb ? 'de «' + esc(Nube.nombreTablero(tb)) + '»' : 'para asignar tareas'}</h4><p class="aj-ayuda">${tb ? 'Se apuntan solas cuando compartes el tablero o alguien acepta tu invitación. También puedes añadir a alguien solo para asignarle tareas y enviarle emails.' : 'Al asignar una tarea a alguien con email, puedes enviársela por email.'}</p>
      ${l.map(p => { const n = App.tareas.filter(t => t.personaId === p.id).length;
        return `<div class="per-fila" data-id="${p.id}"><span class="avatar" style="background:${colorPersona(p)}">${esc(iniciales(p))}</span><div><b>${esc(nombreP(p))}</b><small>${esc(p.email||'sin email')} · ${n} tarea${n===1?'':'s'}${acceso(p)}</small></div>${puedeInvitar(p) ? '<button class="ico-b" data-a="inv" title="Invitar al tablero">📬</button>' : ''}<button class="ico-b" data-a="edit">✏️</button><button class="ico-b peligro" data-a="del">🗑</button></div>`; }).join('') || '<div class="vacio" style="margin-bottom:10px">Aún no hay nadie. Añade a las personas con las que repartes tareas.</div>'}
      <button class="btn-pri btn-ancho" id="ajNuevaP">＋ Añadir persona</button>
      ${tb && Nube.esDueno(tb) ? '<button class="btn-sec btn-ancho" id="ajCompartir">👥 Compartir un tablero con alguien</button>' : ''}</div>`;
    const bc = $('#ajCompartir'); if(bc) bc.onclick = () => Nube.compartir();
    $('#ajNuevaP').onclick = async () => { if(await formPersona()){ this.personas(); pintarTodo(); } };
    $$('.per-fila', cont).forEach(f => f.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const p = persona(f.dataset.id);
      if(b.dataset.a === 'edit'){ if(await formPersona(p)){ this.personas(); pintarTodo(); } return; }
      if(b.dataset.a === 'inv'){ await Nube.compartir(Nube.tid, p); this.personas(); return; }
      if(!await popConfirmar('¿Quitar a '+p.nombre+'?', 'Sus tareas se quedarán sin asignar.', 'Quitar')) return;
      App.personas = App.personas.filter(x => x.id !== p.id); await DB.borrar('personas', p.id);
      for(const t of App.tareas.filter(t => t.personaId === p.id)){ t.personaId = ''; await guardarTarea(t); }
      if(App.filtro === 'p:'+p.id) App.filtro = 'todas';
      this.personas(); pintarTodo();
    }));
  },

  /* 🎉 Al acabar una tarea */
  fiesta(){
    const a = App.ajustes; a.fiesta = Fiesta.cfg(); const f = a.fiesta, cont = $('#ajFiesta');
    const seg = (id, ops, val) => `<div class="seg" id="${id}">${ops.map(([v,t]) => `<button data-v="${v}" class="${String(v)===String(val)?'on':''}">${t}</button>`).join('')}</div>`;
    const chk = (id, on, txt, sub) => `<label class="check" style="margin-top:0"><input type="checkbox" id="${id}" ${on?'checked':''}><span class="caja"></span><span>${txt}${sub ? '<small>' + sub + '</small>' : ''}</span></label>`;
    const auto = { 'es':'¡Muy bien!', 'ca':'Molt bé!', 'en':'Congratulations!' }[(a.idiomaVoz||'es').slice(0,2)];
    cont.innerHTML = `
      <div class="aj-sec"><h4>Fiesta al acabar una tarea</h4><div class="aj-fila">${chk('fsOn', f.activa, '🎉 Confeti y mensaje', 'Cuando una tarea pasa a «Acabada»')}</div></div>
      <div class="aj-sec"><h4>Cuánto dura el confeti</h4>${seg('fsSeg', [[3,'3 s'],[5,'5 s'],[8,'8 s'],[12,'12 s']], f.segundos)}</div>
      <div class="aj-sec"><h4>Mensaje</h4>
        <input id="fsMsg" class="nom" style="width:100%;height:46px;border-radius:13px;border:2px solid var(--line);background:var(--colbg);padding:0 12px;font-size:16px;font-weight:800" maxlength="30" placeholder="Automático: ${esc(auto)}" value="${esc(f.mensaje||'')}">
        <p class="aj-ayuda" style="margin-top:6px">Vacío = según el idioma (Configuración → Más): «¡Muy bien!», «Molt bé!» o «Congratulations!».</p></div>
      <div class="aj-sec"><div class="aj-fila">${chk('fsMus', f.musica, '🎺 Musiquita de enhorabuena', 'Suena con el confeti (si el móvil no está en silencio)')}</div></div>
      <div class="aj-sec"><h4>📧 Email de enhorabuena</h4>${seg('fsMail', [['preguntar','Preguntar'],['siempre','Siempre'],['nunca','Nunca']], f.email)}
        <p class="aj-ayuda" style="margin-top:6px">Se envía a las personas del tablero (menos a ti) diciendo que la tarea ya está acabada.</p></div>
      <button class="btn-pri btn-ancho" id="fsProbar">🎉 Probar ahora</button>`;
    const g = async () => { await this.guardar(); };
    $('#fsOn').onchange = e => { f.activa = e.target.checked; g(); };
    $('#fsMus').onchange = e => { f.musica = e.target.checked; g(); };
    $('#fsMsg').onchange = e => { f.mensaje = e.target.value.trim(); g(); };
    $$('#fsSeg button').forEach(b => b.onclick = () => { f.segundos = +b.dataset.v; g(); this.fiesta(); });
    $$('#fsMail button').forEach(b => b.onclick = () => { f.email = b.dataset.v; g(); this.fiesta(); });
    $('#fsProbar').onclick = () => { f.mensaje = $('#fsMsg').value.trim(); g(); cerrar('ajustes'); Fiesta.despertar(); if(f.activa) Fiesta.confeti(f.segundos); else Fiesta.soloMensaje(); if(f.musica) Fiesta.musica(); };
  }
};


/* ---------- MIS DATOS: usuario, contraseña (oculta), cambiarla o recuperarla ----------
   Firebase nunca guarda la contraseña de forma que se pueda ver: por eso sale como ●●●●●●●●.
   Para cambiarla pide la actual (así nadie con tu móvil desbloqueado puede cambiártela).
   Si la olvidas, Firebase envía su correo oficial con un enlace para poner una nueva. */
const MisDatos = {
  usuario(){ return (typeof Nube !== 'undefined' && Nube.user) ? Nube.user : null; },
  ojo(id){ return `<span class="md-pass"><input id="${id}" type="password" autocomplete="${id === 'mdAct' ? 'current-password' : 'new-password'}"><button type="button" class="md-ojo" data-ojo="${id}" title="Ver / ocultar">👁</button></span>`; },
  enlazarOjos(c){ $$('[data-ojo]', c).forEach(b => b.onclick = () => { const i = $('#' + b.dataset.ojo, c); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? '👁' : '🙈'; }); },
  async abrir(){
    const u = this.usuario();
    if(!u){ await popAviso('👤 Mis datos', 'No has iniciado sesión. Entra con tu email y contraseña en «Cuenta y nube» para ver tus datos.'); return; }
    const p = Nube.perfil, nom = p ? (p.nombre + (p.apellidos ? ' ' + p.apellidos : '')) : '';
    const v = await popup({ tit:'👤 Mis datos', html:`<div class="md-datos">
        ${nom ? `<div class="md-fila"><small>Nombre</small><b>${esc(nom)}</b></div>` : ''}
        <div class="md-fila"><small>Usuario de entrada (email)</small><b>${esc(u.email || '')}</b>${u.emailVerified === false ? '<em class="md-aviso">Sin verificar</em>' : '<em class="md-ok">✔ Verificado</em>'}</div>
        <div class="md-fila"><small>Contraseña</small><b class="md-puntos">●●●●●●●●</b></div>
        <p class="aj-ayuda" style="margin-top:6px">La contraseña no se puede ver: ni la app ni Google la guardan a la vista, solo una «huella» cifrada. Puedes cambiarla cuando quieras.</p>
        <button class="nube-link suave" id="mdOlvido">¿La has olvidado? Te enviamos un correo</button>
      </div>`,
      botones:[{ txt:'Cerrar', val:null }, { txt:'🔑 Cambiar', cls:'btn-pri', val:'cambiar' }],
      alAbrir:(c, fin) => { $('#mdOlvido', c).onclick = () => fin('olvido'); } });
    if(v === 'cambiar') this.cambiar();
    else if(v === 'olvido') this.olvido();
  },
  cambiar(){
    const u = this.usuario(); if(!u) return;
    popup({ tit:'🔑 Cambiar la contraseña', html:`<div class="md-form">
        <label>Contraseña actual</label>${this.ojo('mdAct')}
        <label>Contraseña nueva <small>(mínimo 6 letras o números)</small></label>${this.ojo('mdNue')}
        <label>Repite la nueva</label>${this.ojo('mdNue2')}
        <div class="nube-error" id="mdErr"></div>
        <button class="btn-pri btn-ancho" id="mdOk">Guardar la contraseña nueva</button>
        <button class="nube-link suave" id="mdOlv">No me acuerdo de la actual</button>
      </div>`,
      botones:[{ txt:'Cancelar', val:null }],
      alAbrir:(c, fin) => {
        this.enlazarOjos(c);
        const err = t => $('#mdErr', c).textContent = t;
        $('#mdOlv', c).onclick = () => { fin(null); this.olvido(); };
        $('#mdNue2', c).onkeydown = e => { if(e.key === 'Enter') $('#mdOk', c).click(); };
        setTimeout(() => $('#mdAct', c).focus(), 150);
        $('#mdOk', c).onclick = async () => {
          const a = $('#mdAct', c).value, n = $('#mdNue', c).value, n2 = $('#mdNue2', c).value;
          if(!a){ err('Escribe tu contraseña actual.'); return; }
          if(n.length < 6){ err('La nueva tiene que tener al menos 6 letras o números.'); return; }
          if(n !== n2){ err('Las dos contraseñas nuevas no son iguales.'); return; }
          if(n === a){ err('La nueva es igual que la actual.'); return; }
          $('#mdOk', c).disabled = true; err('');
          try{
            const cred = firebase.auth.EmailAuthProvider.credential(u.email, a);
            await u.reauthenticateWithCredential(cred);
            await u.updatePassword(n);
            fin(true);
            // V20.7: se cierra la sesión y hay que volver a entrar con la nueva
            await popup({ tit:'🔑 Contraseña cambiada', html:'<p>Ya está. Ahora se cerrará la sesión: vuelve a entrar con tu email y la <b>contraseña nueva</b>.</p><p style="margin-top:8px">En tus otros aparatos también te la pedirá. No se borra nada.</p>', botones:[{ txt:'Entendido', cls:'btn-pri', val:true }] });
            try{ lsSet('ph3-cache-tid', null); }catch(e2){}
            await Nube.auth.signOut();
          }catch(e){
            console.warn(e); $('#mdOk', c).disabled = false;
            const code = e && e.code || '';
            err(/wrong-password|invalid-credential|invalid-login/.test(code) ? 'La contraseña actual no es correcta.' : Nube.textoError(e));
          }
        };
      } });
  },
  async olvido(){
    const u = this.usuario(); if(!u || !u.email) return;
    const m = u.email;
    if(!await popConfirmar('📧 ¿Te envío el correo?', 'Te llegará un correo a ' + m + ' con un enlace para poner una contraseña nueva.', 'Enviar el correo')) return;
    try{
      const vuelta = { url: location.origin + location.pathname };
      try{ await Nube.auth.sendPasswordResetEmail(m, vuelta); }
      catch(e1){ if(/continue-uri|unauthorized-domain|invalid-continue/.test(e1.code || '')) await Nube.auth.sendPasswordResetEmail(m); else throw e1; }
      popup({ tit:'📧 Revisa tu correo', html:`<p>Te hemos enviado un correo a <b>${esc(m)}</b> con un enlace para poner una contraseña nueva.</p>
        <p style="margin-top:8px">• Mira también en <b>Spam / Correo no deseado</b> y en <b>Promociones</b>.<br>• Lo envía <b>noreply@porhacer-36f11.firebaseapp.com</b>.<br>• Puede tardar unos minutos.</p>
        <p style="margin-top:8px">Cuando la cambies, en los otros aparatos tendrás que volver a entrar con la nueva.</p>`,
        botones:[{ txt:'Entendido', cls:'btn-pri', val:true }] });
    }catch(e){ console.warn(e); popAviso('No se pudo enviar', Nube.textoError(e)); }
  }
};


/* ---------- Configuración › Tickets: el cifrado de «Gastos» ---------- */
const GxCifra = {
  pintar(box){
    if(!box) return;
    const on = Gastos.cifrado(), nom = esc(Gastos.nombre()), siempre = Gastos.pideSiempre();
    box.innerHTML = on
      ? `<p class="gxc-est on">🔒 <b>Cifrado activado.</b> Las notas y las fotos de ${nom} están cifradas en este aparato y en la nube. Para abrir la lista hay que escribir la contraseña.</p>
         <p class="aj-ayuda" style="margin:10px 0 4px">🔒 La contraseña se pide <b>siempre</b>, cada vez que abres la lista.</p>
         <button class="btn-sec btn-ancho" id="gxcCambiar" style="margin-top:12px">🔑 Cambiar la contraseña</button>
         <button class="nube-link suave" id="gxcOlvido">He olvidado la contraseña</button>
         <p class="aj-ayuda" style="margin-top:8px">💾 La <b>copia cifrada</b> de ${nom} está en ${Ajustes.enlace('copias', '📦 Copias de seguridad')}</p>`
      : `<p class="gxc-est">🔓 <b>Sin cifrar.</b> Cualquiera que coja tu móvil desbloqueado puede abrir ${nom}.</p>
         <p class="aj-ayuda" style="margin:8px 0">Si lo activas, todas las notas y fotos de ${nom} se guardan <b>cifradas</b> (como las Notas secretas), en el aparato y en la nube, y para abrir la lista hay que poner la contraseña.</p>
         <button class="btn-pri btn-ancho" id="gxcActivar">🔒 Activar el cifrado</button>`;
    const re = () => this.pintar(box);
    Ajustes.enlazarEnlaces(box);
    if(!on){ $('#gxcActivar', box).onclick = async () => { if(await this.activar()) re(); }; return; }
    $$('#gxcPedir button', box).forEach(b => b.onclick = () => { lsSet('ph3-gx-pedir', b.dataset.v === 'sesion' ? 'sesion' : null); $$('#gxcPedir button', box).forEach(x => x.classList.toggle('on', x === b)); toast(b.dataset.v === 'sesion' ? '🔓 Se pedirá una vez, hasta que cierres la app' : '🔒 Se pedirá cada vez que abras la lista'); });
    $('#gxcCambiar', box).onclick = async () => { if(await this.cambiar()) re(); };
    const bq = $('#gxcQuitar', box); if(bq) bq.onclick = async () => { if(await this.quitar()) re(); };
    $('#gxcOlvido', box).onclick = async () => { if(await this.olvido()) re(); };
  },
  // ventana con casillas de contraseña (con 👁); comprobar(valores) → '' o el error (puede ser async)
  pedir(tit, texto, campos, boton, comprobar){
    return popup({ tit, html:`<div class="md-form"><p class="aj-ayuda" style="margin:0 0 4px">${texto}</p>${campos.map(([id, l]) => `<label>${l}</label>${Gastos.campoPass(id, '')}`).join('')}<div class="nube-error" id="gxcErr"></div><button class="btn-pri btn-ancho" id="gxcOk">${boton}</button></div>`,
      botones:[{ txt:'Cancelar', val:null }],
      alAbrir:(c, fin) => {
        MisDatos.enlazarOjos(c);
        const ok = $('#gxcOk', c), ir = async () => { const v = campos.map(([id]) => $('#' + id, c).value); ok.disabled = true; $('#gxcErr', c).textContent = '';
          let e = ''; try{ e = await comprobar(v); }catch(x){ console.warn(x); e = 'No se ha podido: ' + (x.message || x); }
          ok.disabled = false; if(e) $('#gxcErr', c).textContent = e; else fin(v); };
        ok.onclick = ir; $$('input', c).forEach(i => i.onkeydown = e => { if(e.key === 'Enter') ir(); });
        setTimeout(() => { const i = $('input', c); i && i.focus(); }, 200);
      } });
  },
  nueva(a, b){ return !a ? 'Escribe la contraseña nueva.' : a.length < 8 ? 'Pon al menos 8 letras o números.' : a !== b ? 'Las dos contraseñas no son iguales.' : ''; },
  async activar(){
    if(!window.crypto || !crypto.subtle){ popAviso('Cifrado', 'Este navegador no permite cifrar. Abre la app desde su dirección https.'); return false; }
    const v = await this.pedir('🔒 Activar el cifrado', `Elige una contraseña para <b>${esc(Gastos.nombre())}</b>. <b>⚠️ Apúntala en un sitio seguro:</b> si la olvidas, nadie (ni tú, ni yo, ni Google) podrá volver a abrir estas notas.`,
      [['gxcN1', 'Contraseña nueva <small>(mínimo 4)</small>'], ['gxcN2', 'Repítela']], '🔒 Cifrar ahora', async ([a, b]) => {
        const e = this.nueva(a, b); if(e) return e;
        toast('🔒 Cifrando…', null, null, 20000); await Gastos.activarCifrado(a); return ''; });
    if(!v) return false;
    toast('🔒 ' + Gastos.nombre() + ' ya está cifrada', null, null, 3000); Gastos.pintarBoton(); return true;
  },
  async cambiar(){
    const v = await this.pedir('🔑 Cambiar la contraseña', `La contraseña de <b>${esc(Gastos.nombre())}</b>. En tus otros aparatos tendrás que abrirla con la nueva.`,
      [['gxcA', 'Contraseña actual'], ['gxcN1', 'Contraseña nueva <small>(mínimo 4)</small>'], ['gxcN2', 'Repite la nueva']], 'Guardar la contraseña nueva', async ([a, n1, n2]) => {
        if(!a) return 'Escribe la contraseña actual.';
        const k = await Gastos.probar(a); if(!k) return 'La contraseña actual no es correcta.';
        const e = this.nueva(n1, n2); if(e) return e; if(n1 === a) return 'La nueva es igual que la actual.';
        if(!Gastos.clave){ Gastos.clave = k; Gastos._sal = Mio.uno('gastos', Gastos.HDR).sal; }
        toast('🔑 Cifrando con la contraseña nueva…', null, null, 20000); await Gastos.cambiarClave(n1); if(Gastos.pideSiempre() && !Gastos.abierto()) Gastos._olvidar(); return ''; });
    if(!v) return false;
    toast('🔑 Contraseña de ' + Gastos.nombre() + ' cambiada', null, null, 3000); return true;
  },
  async quitar(){
    const v = await this.pedir('🔓 Quitar el cifrado', `Las notas de <b>${esc(Gastos.nombre())}</b> se guardarán <b>sin cifrar</b> y se podrán abrir sin contraseña. Escribe la contraseña para confirmarlo.`,
      [['gxcA', 'Contraseña']], '🔓 Quitar el cifrado', async ([a]) => {
        if(!a) return 'Escribe la contraseña.';
        const k = await Gastos.probar(a); if(!k) return 'Contraseña incorrecta.';
        if(!Gastos.clave){ Gastos.clave = k; Gastos._sal = Mio.uno('gastos', Gastos.HDR).sal; }
        await Gastos.quitarCifrado(); return ''; });
    if(!v) return false;
    toast('🔓 ' + Gastos.nombre() + ' ya no está cifrada'); Gastos.pintarBoton(); return true;
  },
  async olvido(){
    const v = await popup({ tit:'😟 He olvidado la contraseña', html:`<p>Lo siento: la contraseña <b>no se guarda en ningún sitio</b> (por eso es seguro), así que no se puede recuperar ni descifrar las notas sin ella.</p>
        <p style="margin-top:8px">• Si tienes una <b>copia cifrada</b> de Gastos con otra contraseña que sí recuerdes, puedes empezar de nuevo e importarla.<br>• Si no, la única opción es <b>borrar ${esc(Gastos.nombre())}</b> y empezar de cero.</p>`,
      botones:[{ txt:'Cancelar', val:false }, { txt:'🗑 Borrar y empezar', cls:'btn-pri', val:true }] });
    if(!v) return false;
    const ok = await popup({ tit:'⚠️ ¿Seguro?', html:`<p>Se borrarán <b>todas</b> las notas y fotos de ${esc(Gastos.nombre())}, en este aparato y en la nube. <b>No se puede deshacer.</b></p><p style="margin-top:8px">Escribe <b>BORRAR</b> para confirmarlo:</p><input id="gxcBorrar" autocomplete="off" autocapitalize="characters">`,
      botones:[{ txt:'Cancelar', val:false }, { txt:'Borrar todo', cls:'btn-pri', val:c => $('#gxcBorrar', c).value.trim().toUpperCase() === 'BORRAR' }] });
    if(!ok){ toast('No se ha borrado nada'); return false; }
    await Gastos.borrarTodo(); Gastos.pintarBoton(); toast('🗑 Gastos borrado. Ya puedes empezar de nuevo.'); return true;
  }
};
