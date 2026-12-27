/* PorHacer3 · V21 · arranque.js — cómo se abre la app (módulo independiente):
   · En el ordenador, con la app puesta en el Dock o en la barra: la ventana se abre ocupando toda la pantalla.
     Un navegador no deja poner la pantalla completa de verdad sin un toque: por eso, si no deja agrandar la ventana, se pone con el primer clic.
   · Siempre se empieza por la portada; y si vuelves después de un buen rato, también. */
const Arranque = {
  RATO: 5 * 60 * 1000, _oculta: 0, _pend: false,
  cfg(k, def){ return lsGet('ph3-arr-' + k) || def; },
  // el ordenador, con la app abierta como app (no en una pestaña)
  esApp(){ try{ return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches; }catch(e){ return false; } },
  esOrdenador(){ try{ return matchMedia('(pointer: fine)').matches && !/iPhone|iPad|Android/.test(navigator.userAgent) && !(navigator.standalone !== undefined && navigator.maxTouchPoints > 1); }catch(e){ return false; } },
  // la primera vez con esta versión, «Al abrir la app» vuelve a la portada (lo pidió Elisabeth). Después se puede cambiar en Configuración
  primera(){ if(lsGet('ph3-arr-v34')) return; lsSet('ph3-arr-v34', '1'); if(App.ajustes && App.ajustes.inicio && App.ajustes.inicio !== 'portada'){ App.ajustes.inicio = 'portada'; Promise.resolve(guardarAjustes()).catch(e => console.warn(e)); } try{ localStorage.setItem('ph3-inicio', 'portada'); }catch(e){} },
  iniciar(){
    this.ventana();
    document.addEventListener('visibilitychange', () => { if(document.hidden){ this._oculta = Date.now(); return; } if(this._oculta && Date.now() - this._oculta > this.RATO && this.cfg('volver', 'si') === 'si') this.aCasa(); this._oculta = 0; });
    addEventListener('pageshow', e => { if(e.persisted) this.aCasa(); });   // la ventana se cerró y el navegador la ha recuperado tal como estaba
    addEventListener('click', () => { if(!this._pend) return; this._pend = false; this.completa(); }, true);
  },
  // no se sale si hay algo a medias: un vídeo, una foto, una grabación, una tarea abierta…
  ocupada(){ return !!($('#viV') || $('#giV') || $('#foV') || (typeof Grabar !== 'undefined' && Grabar.rec) || (typeof Voz !== 'undefined' && Voz.activo) || App.ed || $$('.abierto').some(e => !['ajustes', 'bloc'].includes(e.id))); },
  aCasa(){ if(document.body.dataset.vista === 'vPortada' && !$('#trV') && !$('#manualV') && !$$('.abierto').length) return; if(!this.ocupada()) salirAPortada(); },
  ventana(){
    const m = this.cfg('ventana', 'grande'); if(m === 'no' || !this.esApp() || !this.esOrdenador()) return;
    if(m === 'completa'){ this._pend = true; return; }
    // Safari recuerda la sesión al volver a abrir desde el Dock: por eso se mira el tamaño de la ventana cada vez, y no si ya se hizo. Al recargar no se toca
    try{ const n = performance.getEntriesByType('navigation')[0]; if(n && n.type === 'reload') return; }catch(e){}
    const s = screen, grande = () => outerWidth >= s.availWidth * .92 && outerHeight >= s.availHeight * .85, crece = () => { if(!grande()) try{ moveTo(s.availLeft || 0, s.availTop || 0); resizeTo(s.availWidth, s.availHeight); }catch(e){} };
    crece(); [250, 900].forEach(t => setTimeout(crece, t)); setTimeout(() => { if(!grande()){ this._pend = true; toast('Haz un clic y se pone a pantalla completa', null, null, 5000); } }, 1600);
  },
  completa(){ const d = document, e = d.documentElement; if(d.fullscreenElement || d.webkitFullscreenElement) return; const f = e.requestFullscreen || e.webkitRequestFullscreen; if(f) try{ const p = f.call(e); if(p && p.catch) p.catch(() => {}); }catch(x){} },
  tarjeta(){
    return Ajustes.tarjeta('🖥 Al abrir en el ordenador', Ajustes.seg('arrVen', [['grande', 'Ventana grande'], ['completa', 'Pantalla completa'], ['no', 'Como estaba']], this.cfg('ventana', 'grande')) + '<button class="btn-sec btn-ancho" id="arrYa" style="margin-top:10px">⛶ Pantalla completa ahora</button>',
      'Para la app puesta en el Dock o en la barra. «Pantalla completa» se pone con tu primer clic, porque el navegador no deja hacerlo antes. Se sale con la tecla Esc.')
      + Ajustes.tarjeta('🏠 Volver a la portada', Ajustes.seg('arrVol', [['si', 'Sí'], ['no', 'No']], this.cfg('volver', 'si')), 'Si vuelves a la app después de más de 5 minutos, sale la portada. No lo hace si tienes algo a medias, como un vídeo o una tarea abierta.');
  },
  enlazar(){ Ajustes.enlazarSeg('arrVen', v => { lsSet('ph3-arr-ventana', v); toast('✅ La próxima vez que abras la app'); }); Ajustes.enlazarSeg('arrVol', v => { lsSet('ph3-arr-volver', v); toast('✅ Guardado'); }); $('#arrYa').onclick = () => this.completa(); }
};
