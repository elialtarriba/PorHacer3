/* PorHacer3 · V20.22 · TRADUCCIÓN (módulo independiente)
   Hablas (o escribes) en castellano, catalán o inglés → se escribe en una hoja → se traduce al idioma que elijas.
   📋 Copiar lo dicho, la traducción o todo junto. 🔊 Escuchar con voz inglesa del Reino Unido o de EE. UU. (o castellano / catalán).
   · El dictado usa el mismo micro que Escribir (Voz).
   · La traducción: en el ordenador con Chrome, si el navegador trae su traductor (funciona SIN internet una vez descargado), se usa ese;
     si no, el traductor de Google por internet (y si falla, MyMemory).
   · Las voces son las del aparato (funcionan sin internet). */
const Traduce = {
  IDI: {
    es:{ nom:'Castellano', ban:'🇪🇸', voz:'es-ES' },
    ca:{ nom:'Català', ban:'🏳️', voz:'ca-ES' },
    en:{ nom:'English', ban:'🇬🇧', voz:'en-GB' }
  },
  K:'ph3-traduce',
  conf(){ try{ return { de:'es', a:'en', lento:false, ...(JSON.parse(lsGet(this.K) || '{}') || {}) }; }catch(e){ return { de:'es', a:'en', lento:false }; } },
  guardarConf(c){ lsSet(this.K, JSON.stringify(c)); },
  historial(){ try{ return JSON.parse(lsGet(this.K + '-hist') || '[]') || []; }catch(e){ return []; } },

  abrir(){
    if($('#trV')) return;
    const c = this.c = this.conf();
    const ult = (() => { try{ return JSON.parse(lsGet(this.K + '-ahora') || 'null'); }catch(e){ return null; } })();
    const v = document.createElement('div'); v.id = 'trV'; v.className = 'tr-v';
    v.innerHTML = `
      <div class="tr-top"><button class="tr-b tr-hist" data-hist aria-label="Anteriores">🕘</button><h2>🌐 Traducción</h2><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div>
      <div class="tr-idis">
        <select id="trDe" aria-label="Hablo en">${this.opciones(c.de)}</select>
        <button class="tr-swap" data-swap aria-label="Cambiar los idiomas">⇄</button>
        <select id="trA" aria-label="Traducir al">${this.opciones(c.a)}</select>
      </div>
      <div class="tr-cuerpo">
        <div class="tr-caja">
          <div class="tr-cab"><span id="trDeN"></span><span class="tr-est" id="trEst"></span></div>
          <textarea id="trTxt" placeholder="Pulsa 🎤 y habla… o escribe aquí" spellcheck="true"></textarea>
          <div class="tr-bots" id="trBotsDe"></div>
        </div>
        <div class="tr-caja tr-res">
          <div class="tr-cab"><span id="trAN"></span><span class="tr-est" id="trEst2"></span></div>
          <div id="trRes" class="tr-res-t" tabindex="0"></div>
          <div class="tr-bots" id="trBotsA"></div>
        </div>
      </div>
      <div class="tr-pie">
        <button class="tr-b" data-nueva>🧹 Nueva</button>
        <button class="tr-mic" id="trMic" aria-label="Hablar">🎤</button>
        <button class="tr-b" data-todo>📋 Todo</button>
      </div>`;
    document.body.appendChild(v); requestAnimationFrame(() => v.classList.add('tr-ver'));
    const T = $('#trTxt', v);
    if(ult && ult.t){ T.value = ult.t; }
    this.pintarIdis();
    if(ult && ult.r && ult.a === c.a && ult.t === T.value) this.ponerRes(ult.r); else if(T.value.trim()) setTimeout(() => { if(!this._pregunta && $('#trV')) this.traducirYa(); }, 0);
    T.addEventListener('input', () => { this.guardarAhora(); clearTimeout(this._t); $('#trEst2').textContent = T.value.trim() ? '…' : ''; this._t = setTimeout(() => this.traducirYa(), Voz.activo ? 900 : 650); });
    $('#trDe', v).onchange = e => { this.cambiarIdi('de', e.target.value); };
    $('#trA', v).onchange = e => { this.cambiarIdi('a', e.target.value); };
    $('#trMic', v).onclick = () => this.microfono();
    v.addEventListener('click', e => {
      const b = e.target.closest('button'); if(!b) return; const d = b.dataset;
      if('x' in d) this.cerrar();
      else if('swap' in d) this.intercambiar();
      else if('nueva' in d) this.nueva();
      else if('todo' in d) this.copiar('todo');
      else if('hist' in d) this.verHistorial();
      else if(d.cp) this.copiar(d.cp);
      else if(d.oir) this.oir(d.oir, d.voz);
      else if('lento' in d){ this.c.lento = !this.c.lento; this.guardarConf(this.c); this.pintarBotones(); toast(this.c.lento ? '🐢 Leerá despacio' : '🔊 Leerá a velocidad normal', null, null, 1400); }
      else if('voces' in d) this.elegirVoz(d.voces);
    });
    this._tecla = e => { if(e.key === 'Escape' && !$('#popup.abierto') && !$('.mp-velo')) this.cerrar(); }; addEventListener('keydown', this._tecla);
    history.pushState({ traduce:1 }, ''); this._pop = () => this.cerrar(true); addEventListener('popstate', this._pop);
    if(ult && (ult.t || '').trim()) this.preguntarNueva(ult.t);
    try{ speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => this.pintarBotones(); }catch(e){}
  },
  // V20.24: al entrar, si quedaba algo de la última vez, pregunta si quieres empezar en blanco
  async preguntarNueva(t){
    this._pregunta = true;
    const v = await popup({ tit:'🌐 Traducción', html:`<p>¿Quieres empezar de nuevo, con la hoja en blanco?</p><p class="tr-antes">«${esc(t.trim().slice(0, 110))}${t.trim().length > 110 ? '…' : ''}»</p><p class="aj-ayuda">Lo de antes no se pierde: queda en 🕘 Anteriores.</p>`,
      botones:[{ txt:'Seguir', val:false }, { txt:'🧹 Empezar de nuevo', cls:'btn-pri', val:true }] });
    this._pregunta = false; if(!$('#trV')) return;
    if(v) this.nueva(); else if(!this._res) this.traducirYa();
  },
  opciones(sel){ return Object.entries(this.IDI).map(([k, x]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${x.ban} ${x.nom}</option>`).join(''); },
  cerrar(desdeAtras){
    const v = $('#trV'); if(!v) return;
    if(Voz.activo) Voz.parar(); try{ speechSynthesis.cancel(); }catch(e){}
    this.alHistorial(); this.guardarAhora();
    removeEventListener('keydown', this._tecla); removeEventListener('popstate', this._pop);
    if(!desdeAtras) try{ history.back(); }catch(e){}
    v.classList.remove('tr-ver'); setTimeout(() => v.remove(), 200);
  },
  guardarAhora(){ const T = $('#trTxt'); if(!T) return; lsSet(this.K + '-ahora', JSON.stringify({ t:T.value, r:this._res || '', a:this.c.a })); },
  cambiarIdi(cual, v){
    const c = this.c; c[cual] = v;
    if(c.de === c.a){ c[cual === 'de' ? 'a' : 'de'] = Object.keys(this.IDI).find(k => k !== v && k !== (cual === 'de' ? c.a : c.de)) || (v === 'en' ? 'es' : 'en'); }
    this.guardarConf(c); this.pintarIdis();
    if(cual === 'de' && Voz.activo){ Voz.parar(); setTimeout(() => this.microfono(), 400); }
    this.traducirYa();
  },
  intercambiar(){
    const c = this.c, T = $('#trTxt'); [c.de, c.a] = [c.a, c.de]; this.guardarConf(c);
    if(Voz.activo) Voz.parar();
    if(this._res){ T.value = this._res; }   // lo traducido pasa arriba y se traduce al revés
    this.pintarIdis(); this.traducirYa();
  },
  pintarIdis(){
    const c = this.c; $('#trDe').innerHTML = this.opciones(c.de); $('#trA').innerHTML = this.opciones(c.a);
    $('#trDeN').textContent = 'Lo que dices · ' + this.IDI[c.de].nom; $('#trAN').textContent = 'Traducción · ' + this.IDI[c.a].nom;
    $('#trTxt').lang = c.de; $('#trRes').lang = c.a;
    this.pintarBotones();
  },
  botonesVoz(cual, idi){
    if(idi === 'en') return `<button class="tr-b" data-oir="${cual}" data-voz="en-GB">🇬🇧 UK</button><button class="tr-b" data-oir="${cual}" data-voz="en-US">🇺🇸 EE. UU.</button>`;
    return `<button class="tr-b" data-oir="${cual}" data-voz="${this.IDI[idi].voz}">🔊 Escuchar</button>`;
  },
  pintarBotones(){
    const c = this.c; if(!$('#trV')) return;
    $('#trBotsDe').innerHTML = `<button class="tr-b" data-cp="de">📋 Copiar</button>${this.botonesVoz('de', c.de)}`;
    $('#trBotsA').innerHTML = `<button class="tr-b" data-cp="a">📋 Copiar</button>${this.botonesVoz('a', c.a)}<button class="tr-b tr-lento ${c.lento ? 'on' : ''}" data-lento aria-label="Leer despacio">🐢</button><button class="tr-b" data-voces="${c.a}" aria-label="Elegir la voz">⚙️</button>`;
  },

  /* ---------- Micrófono ---------- */
  microfono(){
    const T = $('#trTxt'), b = $('#trMic');
    if(Voz.activo){ Voz.parar(); return; }
    try{ speechSynthesis.cancel(); }catch(e){}
    Voz.empezar(T, b, $('#trEst'), { idioma:this.IDI[this.c.de].voz, seguir:true });
  },

  /* ---------- Traducir ---------- */
  async traducirYa(){
    const T = $('#trTxt'); if(!T) return;
    const txt = T.value.trim(), c = this.c, n = ++this._n || (this._n = 1);
    if(!txt){ this.ponerRes(''); $('#trEst2').textContent = ''; return; }
    if(c.de === c.a){ this.ponerRes(txt); return; }
    $('#trEst2').textContent = '⏳';
    const r = await this.traducir(txt, c.de, c.a);
    if(n !== this._n || !$('#trV')) return;      // ya hay otra más nueva
    if(r && r.no){ $('#trEst2').textContent = ''; return; }
    if(r && r.t){ this.ponerRes(r.t); $('#trEst2').textContent = r.local ? '✓ en este aparato' : '✓'; setTimeout(() => { if($('#trEst2') && /✓/.test($('#trEst2').textContent)) $('#trEst2').textContent = r.local ? '📴 sin internet' : ''; }, 1500); }
    else { $('#trEst2').textContent = '⚠️ Sin traducir: ¿hay internet?'; }
    this.guardarAhora();
  },
  ponerRes(t){ this._res = t; const R = $('#trRes'); if(R) R.textContent = t; },
  _trad: {},
  async local(de, a){
    // Traductor del propio navegador (Chrome en el ordenador): sin internet una vez descargado el idioma.
    // Nunca se espera por él: si aún no está descargado, se descarga por detrás y mientras tanto se usa internet.
    try{
      const API = self.Translator; if(!API || !API.availability) return null;
      const k = de + '>' + a, ya = this._trad[k]; if(ya === false || ya === 'bajando') return null; if(ya) return ya;
      const espera = (pr, ms) => Promise.race([pr, new Promise(r => setTimeout(() => r('tarde'), ms))]);
      const disp = await espera(API.availability({ sourceLanguage:de, targetLanguage:a }), 1500);
      if(disp === 'unavailable' || disp === 'no' || disp === 'tarde'){ if(disp !== 'tarde') this._trad[k] = false; return null; }
      if(disp === 'available' || disp === 'readily'){ const t = await espera(API.create({ sourceLanguage:de, targetLanguage:a }), 3000); if(t && t !== 'tarde'){ this._trad[k] = t; return t; } return null; }
      if(navigator.userActivation && navigator.userActivation.isActive){   // se puede descargar: por detrás
        this._trad[k] = 'bajando';
        API.create({ sourceLanguage:de, targetLanguage:a }).then(t => { this._trad[k] = t; }, () => { this._trad[k] = false; });
      }
      return null;
    }catch(e){ return null; }
  },
  async traducir(txt, de, a){
    const loc = await this.local(de, a);
    if(loc){ try{ const t = await loc.translate(txt); if(t) return { t, local:true }; }catch(e){} }
    if(lsGet('ph3-traduce-ok') !== '1'){
      // un solo aviso aunque sigas escribiendo mientras está abierto
      if(!this._permiso) this._permiso = popConfirmar('🌐 Traducción', 'Para traducir, el texto se envía a un traductor de internet (Google Translate o, si falla, MyMemory). No lo uses con cosas privadas. Solo se avisa esta vez.', 'Entendido, traducir').finally(() => { setTimeout(() => { this._permiso = null; }, 0); });
      const si = await this._permiso;
      if(!si) return { no:true }; lsSet('ph3-traduce-ok', '1');
    }
    const pedir = url => { const ac = window.AbortController ? new AbortController() : null; const tm = setTimeout(() => ac && ac.abort(), 8000); return fetch(url, ac ? { signal:ac.signal } : {}).finally(() => clearTimeout(tm)); };
    // los textos largos, a trozos (por frases), para no pasarse del tamaño
    const trozos = []; let cur = '';
    for(const f of txt.split(/(?<=[.!?\n])\s+/)){ if((cur + ' ' + f).length > 1200 && cur){ trozos.push(cur); cur = f; } else cur = cur ? cur + ' ' + f : f; }
    if(cur) trozos.push(cur);
    const uno = async q => {
      try{ const r = await pedir('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + de + '&tl=' + a + '&dt=t&q=' + encodeURIComponent(q));
        if(r.ok){ const j = await r.json(); const t = (j[0] || []).map(x => x[0]).join(''); if(t) return t; } }catch(e){}
      try{ const r = await pedir('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q.slice(0, 480)) + '&langpair=' + de + '|' + a);
        if(r.ok){ const j = await r.json(); const t = j && j.responseData && j.responseData.translatedText; if(t) return t; } }catch(e){}
      return null; };
    const out = [];
    for(const q of trozos){ const t = await uno(q); if(t == null) return null; out.push(t); }
    return { t:out.join(' ') };
  },

  /* ---------- Copiar ---------- */
  async copiar(que){
    const o = ($('#trTxt').value || '').trim(), r = (this._res || '').trim();
    const t = que === 'de' ? o : que === 'a' ? r : [o, r].filter(Boolean).join('\n\n');
    if(!t){ toast('No hay nada que copiar'); return; }
    let ok = false;
    try{ if(navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(t); ok = true; } }catch(e){}
    if(!ok){ const x = document.createElement('textarea'); x.value = t; x.setAttribute('readonly', ''); x.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(x); x.select(); try{ ok = document.execCommand('copy'); }catch(e){} x.remove(); }
    toast(ok ? '📋 Copiado: ' + (que === 'de' ? 'lo que has dicho' : que === 'a' ? 'la traducción' : 'todo (lo dicho y la traducción)') : '⚠️ No se ha podido copiar', null, null, 1800);
    this.alHistorial();
  },

  /* ---------- Voces ---------- */
  // la mejor voz del aparato para ese idioma: primero las «naturales» / mejoradas, luego las de Google, luego cualquiera
  voces(lang){
    let vs = []; try{ vs = speechSynthesis.getVoices() || []; }catch(e){}
    const L = lang.toLowerCase(), base = L.slice(0, 2);
    const de = vs.filter(v => (v.lang || '').toLowerCase().replace('_', '-') === L);
    const lista = de.length ? de : (base === 'en' ? [] : vs.filter(v => (v.lang || '').toLowerCase().startsWith(base)));
    const nota = v => { const n = v.name || ''; let p = 0;
      if(/premium|enhanced|mejorad|natural|neural|online/i.test(n)) p += 10;
      if(/siri/i.test(n)) p += 8;
      if(/google/i.test(n)) p += 5;
      if(/^(daniel|kate|serena|arthur|martha|stephanie|samantha|ava|allison|evan|zoe|nathan|susan|tom|libby|sonia|ryan|aria|jenny|guy)/i.test(n)) p += 3;
      if(/compact|eloquence|novelty|bad news|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|reed|sandy|eddy/i.test(n)) p -= 20;
      if(v.localService) p += 1; return p; };
    return lista.sort((a, b) => nota(b) - nota(a));
  },
  voz(lang){ const elegida = lsGet('ph3-traduce-voz-' + lang), vs = this.voces(lang); return (elegida && vs.find(v => v.name === elegida)) || vs[0] || null; },
  oir(cual, lang){
    const t = cual === 'de' ? ($('#trTxt').value || '').trim() : (this._res || '').trim();
    if(!t){ toast('No hay nada que leer'); return; }
    try{
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t); u.lang = lang; const v = this.voz(lang); if(v) u.voice = v;
      u.rate = this.c.lento ? 0.7 : 0.95;
      if(!v && lang.startsWith('en')) toast('🔊 Este aparato no tiene voz ' + (lang === 'en-GB' ? 'del Reino Unido' : 'de EE. UU.') + ': leo con la que hay', null, null, 2500);
      speechSynthesis.speak(u);
    }catch(e){ toast('⚠️ Este aparato no puede leer en voz alta'); }
  },
  elegirVoz(idi){
    const langs = ['en-GB', 'en-US', ...[...new Set([this.c.de, this.c.a])].filter(x => x !== 'en').map(x => this.IDI[x].voz)];
    const fila = lang => { const vs = this.voces(lang), el = this.voz(lang);
      return `<div class="ab-tit">${lang === 'en-GB' ? '🇬🇧 Inglés del Reino Unido' : lang === 'en-US' ? '🇺🇸 Inglés de EE. UU.' : '🔊 ' + (this.IDI[lang.slice(0, 2)] || {}).nom}</div>`
        + (vs.length ? `<div class="tr-voces">${vs.map(v => `<button class="tr-voz ${el && el.name === v.name ? 'on' : ''}" data-lang="${lang}" data-nom="${esc(v.name)}">${esc(v.name.replace(/\s*\(.*?\)\s*$/, ''))}<small>${esc(v.name.match(/\((.*?)\)/) ? v.name.match(/\((.*?)\)/)[1] : (v.localService ? 'en el aparato' : 'por internet'))}</small></button>`).join('')}</div>`
          : `<p class="tr-nota">Este aparato no tiene ninguna voz de este idioma.</p>`); };
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">⚙️ Voz</h3><button class="mp-b mp-pri ts-listo" data-x>✓ Listo</button></div>
      ${langs.map(fila).join('')}
      <p class="tr-nota">Toca una voz para oírla y quedártela. Las más humanas son las «Mejorada», «Premium» o «Natural».<br>
      <b>iPhone / iPad:</b> Ajustes › Accesibilidad › Contenido leído › Voces › Inglés › elige una voz del Reino Unido o de EE. UU. y descarga la versión «Mejorada» o «Premium». Luego vuelve aquí.<br>
      <b>Ordenador (Edge):</b> las voces «Natural» de Microsoft suenan muy humanas.</p>`, 'tr-voz-pop');
    p.onclick = e => { const b = e.target.closest('button'); if(!b) return;
      if('x' in b.dataset){ cerrarPopMio(); return; }
      if(b.dataset.nom){ lsSet('ph3-traduce-voz-' + b.dataset.lang, b.dataset.nom); $$(`.tr-voz[data-lang="${b.dataset.lang}"]`, p).forEach(x => x.classList.toggle('on', x === b));
        try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(b.dataset.lang.startsWith('en') ? 'Hello! This is how I sound.' : b.dataset.lang.startsWith('ca') ? 'Hola! Així és com sono.' : '¡Hola! Así es como sueno.'); u.lang = b.dataset.lang; const v = this.voces(b.dataset.lang).find(x => x.name === b.dataset.nom); if(v) u.voice = v; u.rate = this.c.lento ? 0.7 : 0.95; speechSynthesis.speak(u); }catch(er){} } };
  },

  /* ---------- Nueva y anteriores ---------- */
  nueva(){
    if(Voz.activo) Voz.parar(); try{ speechSynthesis.cancel(); }catch(e){}
    this.alHistorial(); this._n = (this._n || 0) + 1;   // si venía una traducción de camino, ya no vale
    $('#trTxt').value = ''; this.ponerRes(''); $('#trEst2').textContent = ''; this.guardarAhora();
    setTimeout(() => $('#trTxt').focus(), 50);
  },
  alHistorial(){
    const o = (($('#trTxt') || {}).value || '').trim(), r = (this._res || '').trim(); if(!o || !r) return;
    const h = this.historial().filter(x => x.o !== o);
    h.unshift({ o, r, de:this.c.de, a:this.c.a, t:Date.now() }); lsSet(this.K + '-hist', JSON.stringify(h.slice(0, 30)));
  },
  verHistorial(){
    this.alHistorial();
    const h = this.historial();
    const p = popMio(`<div class="ts-cab"><h3 class="mp-h">🕘 Anteriores</h3><button class="mp-b mp-pri ts-listo" data-x>✓ Volver</button></div>
      ${h.length ? `<div class="tr-hlista">${h.map((x, i) => `<button class="tr-h" data-i="${i}"><b>${esc(x.o.slice(0, 90))}</b><span>${this.IDI[x.de] ? this.IDI[x.de].ban : ''} → ${this.IDI[x.a] ? this.IDI[x.a].ban : ''} ${esc(x.r.slice(0, 90))}</span></button>`).join('')}</div>
        <div class="mp-fila" style="margin-top:12px"><button class="mp-b" data-borrar>🗑 Borrar la lista</button></div>` : '<p class="tr-nota">Aún no hay ninguna. Las traducciones se guardan aquí (las 30 últimas, solo en este aparato).</p>'}`, 'tr-hist-pop');
    p.onclick = async e => { const b = e.target.closest('button'); if(!b) return;
      if('x' in b.dataset){ cerrarPopMio(); return; }
      if('borrar' in b.dataset){ if(await popConfirmar('🗑 Borrar la lista', '¿Quitar todas las traducciones anteriores de este aparato?', 'Borrar')){ lsSet(this.K + '-hist', null); cerrarPopMio(); toast('Lista borrada'); } return; }
      if(b.dataset.i != null){ const x = h[+b.dataset.i]; cerrarPopMio(); if(Voz.activo) Voz.parar();
        this.c.de = x.de; this.c.a = x.a; this.guardarConf(this.c); this.pintarIdis(); $('#trTxt').value = x.o; this.ponerRes(x.r); this.guardarAhora(); } };
  }
};
