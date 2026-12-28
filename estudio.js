/* PorHacer3 · V21.3 · Cortar y juntar audios (se abre desde Grabar). Todo se hace en el aparato; la grabación original solo cambia si se confirma al guardar.
   · T = los trozos de la línea: { buf, a, b (desde y hasta, en su audio), en (dónde cae en la línea), nom }. Entre dos trozos puede haber hueco: suena en silencio.
   · pos = la raya. sel = trozo elegido. mov = se está moviendo un trozo: { p, s (dónde empezaría), t (dónde se mete), libre (cabe en un hueco) }.
   · Deslizar = llevar la raya. Tocar un trozo = menú (mover, borrar…). Dejar el dedo quieto encima = cogerlo para arrastrar.
   · leer(), mp3() y buffer() los usa también grabar.js. El M4A lo hace video-motor.js (y video-aac.js si el navegador no sabe). */
const Estudio = {
  T:[], des:[], pos:0, sel:null, mov:null, z:1, off:0, son:null, ocupado:false, modificado:false, original:null, el:null,
  async leer(blob){
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try{
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(Math.min(2,buf.numberOfChannels), Math.ceil(buf.duration*44100),44100);
      const s = off.createBufferSource(); s.buffer=buf; s.connect(off.destination); s.start();
      return await off.startRendering();
    }finally{ await ctx.close(); }
  },
  buffer(canales, longitud, sr=44100){ return new AudioBuffer({numberOfChannels:canales,length:longitud,sampleRate:sr}); },
  wav(buf){
    const nc=buf.numberOfChannels, ab=new ArrayBuffer(44+buf.length*nc*2), v=new DataView(ab);
    const str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
    str(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,nc,true);v.setUint32(24,buf.sampleRate,true);v.setUint32(28,buf.sampleRate*nc*2,true);v.setUint16(32,nc*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,ab.byteLength-44,true);
    const datos=Array.from({length:nc},(_,c)=>buf.getChannelData(c));let p=44;
    for(let i=0;i<buf.length;i++)for(let c=0;c<nc;c++){const x=Math.max(-1,Math.min(1,datos[c][i]));v.setInt16(p,x<0?x*32768:x*32767,true);p+=2;}
    return new Blob([ab],{type:'audio/wav'});
  },
  async mp3(buf, kbps=128, avance){
    if(!await Audios.cargarLame()) throw Error('No se pudo cargar el conversor MP3.');
    const nc=Math.min(2,buf.numberOfChannels), enc=new lamejs.Mp3Encoder(nc,buf.sampleRate,kbps), partes=[];
    const datos=Array.from({length:nc},(_,c)=>buf.getChannelData(c));
    for(let i=0;i<buf.length;i+=1152){
      const pcm=datos.map(d=>{const out=new Int16Array(Math.min(1152,buf.length-i));for(let j=0;j<out.length;j++){const x=Math.max(-1,Math.min(1,d[i+j]));out[j]=x<0?x*32768:x*32767;}return out;});
      const b=enc.encodeBuffer(pcm[0],pcm[1]);if(b.length)partes.push(new Uint8Array(b));
      if(i%(1152*100)===0){ if(avance) avance(i/buf.length); await new Promise(r=>setTimeout(r,0)); }
    }
    const fin=enc.flush();if(fin.length)partes.push(new Uint8Array(fin));return new Blob(partes,{type:'audio/mpeg'});
  },
  async m4a(buf, kbps=128, avance){
    const m = await import('./video-motor.js?v=231'), nc = Math.min(2, buf.numberOfChannels), o = { numberOfChannels:nc, sampleRate:buf.sampleRate, bitrate:kbps * 1000 }; if(!await m.canEncodeAudio('aac', o).catch(() => false)) m.registerAacEncoder(); if(!await m.canEncodeAudio('aac', o).catch(() => false)) throw Error('Este navegador no sabe hacer archivos M4A. Elige MP3 o WAV.');
    const tg = new m.BufferTarget(), out = new m.Output({ format:new m.Mp4OutputFormat({ fastStart:'in-memory' }), target:tg }), as = new m.AudioSampleSource({ codec:'aac', bitrate:kbps * 1000 }), N = buf.sampleRate; out.addAudioTrack(as); await out.start();
    try{ for(let i = 0; i < buf.length; i += N){ const n = Math.min(N, buf.length - i), d = new Float32Array(n * nc); for(let c = 0; c < nc; c++) d.set(buf.getChannelData(c).subarray(i, i + n), c * n); const s = new m.AudioSample({ data:d, format:'f32-planar', numberOfChannels:nc, sampleRate:N, timestamp:i / N }); await as.add(s); s.close(); if(avance) avance(i / buf.length); } as.close(); await out.finalize(); }catch(e){ try{ await out.cancel(); }catch(x){} throw e; }
    return new Blob([tg.buffer], { type:'audio/mp4' });
  },
  async limpiar(buf){
    const off=new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(buf.numberOfChannels,buf.length,buf.sampleRate);
    const src=off.createBufferSource();src.buffer=buf;
    const hp=off.createBiquadFilter();hp.type='highpass';hp.frequency.value=80;
    const lp=off.createBiquadFilter();lp.type='lowpass';lp.frequency.value=10000;
    src.connect(hp);hp.connect(lp);lp.connect(off.destination);src.start();return await off.startRendering();
  },

  /* ---------- La línea ---------- */
  fin:p => p.en + p.b - p.a,
  tot(){ return this.T.reduce((m, p) => Math.max(m, this.fin(p)), 0); },
  en_(t){ return this.T.find(p => t >= p.en - 1e-6 && t < this.fin(p) - 1e-6); },
  orden(){ this.T.sort((a, b) => a.en - b.en); this.pos = Math.max(0, Math.min(this.pos, this.tot())); if(!this.T.includes(this.sel)) this.sel = null; },
  foto(){ return { T:this.T.map(p => ({ ...p })), sel:this.T.indexOf(this.sel), pos:this.pos }; },
  cambia(f){ this.para(); const a = this.foto(); if(f() === false) return false; this.des.push(a); if(this.des.length > 200) this.des.shift(); this.modificado = true; this.orden(); this.pinta(); return true; },
  deshacer(){ const a = this.des.pop(); if(!a) return; this.para(); this.T = a.T; this.sel = this.T[a.sel] || null; this.pos = a.pos; this.mov = null; this.modificado = true; this.orden(); this.pinta(); },
  corta(t){ const p = this.en_(t); if(!p || t - p.en < .02 || this.fin(p) - t < .02) return null; const q = { ...p, a:p.a + t - p.en, en:t }; p.b = q.a; this.T.push(q); this.orden(); return q; },
  // hace sitio en t para algo que dura d: si no cabe en el hueco, lo de detrás se corre
  sitio(t, d){ const p = this.en_(t); if(p && t - p.en > .001){ if(!this.corta(t)) t = t - p.en < this.fin(p) - t ? p.en : this.fin(p); } const l = this.T.filter(q => q.en >= t - .001), n = l.length ? Math.min(...l.map(q => q.en)) : 1e9, f = d - (n - t); if(f > 0) l.forEach(q => { q.en += f; }); return t; },
  saca(p, junta){ const f = this.fin(p), d = p.b - p.a; this.T.splice(this.T.indexOf(p), 1); if(junta) this.T.forEach(q => { if(q.en >= f - .001) q.en -= d; }); },
  dejaHueco(p){ return this.T.some(q => q !== p && q.en >= this.fin(p) - .001); },
  huecos(){ const l = [...this.T].sort((a, b) => a.en - b.en); let t = 0; const o = []; l.forEach(p => { if(p.en - t > .02) o.push([t, p.en]); t = this.fin(p); }); return o; },

  /* ---------- Abrir y cerrar ---------- */
  CSS:`#esV{position:fixed;inset:0;z-index:320;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding-top:calc(env(safe-area-inset-top) + 8px)}#esV *{box-sizing:border-box}#esV button{font-family:inherit}#esV [hidden]{display:none!important}
#esV .top_{display:flex;align-items:center;gap:8px;padding:0 12px 8px;flex:none}#esV h2{flex:1;margin:0;font-size:20px;font-weight:900;color:var(--dark,#333);line-height:1.15}#esV .cu{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 14px;width:100%;max-width:980px;margin:0 auto}
#esV .eb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:6px 10px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:15px;font-weight:800;line-height:1.15;text-align:center;box-shadow:0 3px 0 rgba(0,0,0,.12);touch-action:manipulation}#esV .eb:active{transform:translateY(3px);box-shadow:none}#esV .eb:disabled,#esV .eg:disabled{opacity:.38}#esV .eb.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}#esV .eb.osc{background:var(--dark,#333);border-color:transparent;color:#fff}
#esV .tm{display:flex;align-items:baseline;justify-content:center;gap:8px;font-weight:800;font-size:15px;margin:2px 0 6px}#esV .tm em{font-style:normal;font-size:30px;font-weight:900;color:var(--accent,#e5201c);font-variant-numeric:tabular-nums}
#esV #esL{display:block;width:100%;height:190px;border-radius:14px;background:#2b2b30;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#esV .tr_{display:grid;grid-template-columns:.8fr .95fr .95fr 1.5fr .95fr .95fr .85fr .85fr;gap:5px;margin-top:9px}#esV .tr_ .eb{padding:4px 1px;font-size:13px;white-space:nowrap;min-width:0}#esV .tr_ .osc{font-size:15px}@media(max-width:350px){#esV .tr_{gap:3px}#esV .tr_ .eb{font-size:11px}}
#esV .gs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:11px}#esV .eg{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:68px;min-width:0;padding:6px 2px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--card,#fff);color:var(--dark,#333);font-weight:800;font-size:13.5px;line-height:1.1;text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.1);touch-action:manipulation}#esV .eg i{font-style:normal;font-size:23px;line-height:1.1}#esV .eg:active{transform:translateY(2px);box-shadow:none}
#esV .ay{margin:12px 2px 0;font-size:14.5px;line-height:1.45;font-weight:600;color:var(--ink2,#66666c)}#esV .av{margin-top:11px;padding:12px;border-radius:14px;background:#fff3c4;border:2px solid #ffc400;color:#3a2a00;font-weight:800;font-size:15px;line-height:1.35}#esV .av div{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:9px}#esV .av .eb{font-size:13.5px;padding:4px}
#esV .ru{display:flex;gap:10px;align-items:center;margin-top:14px;padding:12px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);font-weight:800;font-size:15px}#esV .ru input{-webkit-appearance:auto;appearance:auto;width:26px;height:26px;flex:none;margin:0;accent-color:var(--accent,#e5201c);opacity:1;position:static}#esV .ru small{display:block;font-weight:600;font-size:13px;color:var(--ink2,#66666c);line-height:1.35;margin-top:2px}
#esV .va{max-width:460px;margin:5vh auto 0;text-align:center}#esV .va p{font-size:16px;line-height:1.45;font-weight:600;margin:0 6px 16px}#esV .va .eb{width:100%;min-height:58px;font-size:18px;margin-top:10px}#esV .pie{flex:none;padding:10px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#esV .pie .eb{width:100%;max-width:956px;margin:0 auto;min-height:52px;font-size:17px}
#esV .ve{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:flex-end;justify-content:center}#esV .ho{width:100%;max-width:560px;max-height:94%;overflow-y:auto;background:var(--card,#fff);border-radius:24px 24px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:11px}@media(min-width:700px){#esV .ve{align-items:center}#esV .ho{border-radius:24px}}#esV .ho h3{margin:0;font-size:20px;font-weight:900;color:var(--dark,#333);overflow-wrap:anywhere}#esV .ho p{margin:0;font-size:15px;line-height:1.45;font-weight:600}#esV .ho b{font-size:15px}
#esV .op{display:flex;flex-direction:column;gap:7px}#esV .op button{position:relative;padding:12px 13px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);text-align:left;font-size:16.5px;font-weight:800;color:var(--ink,#222)}#esV .op small{display:block;font-size:13px;font-weight:600;color:var(--ink2,#66666c);line-height:1.35;margin-top:2px}#esV .op .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}#esV .op em{position:absolute;right:13px;top:12px;font-style:normal;font-weight:900;color:var(--accent,#e5201c);font-variant-numeric:tabular-nums}#esV .fi button{flex:1;text-align:center;padding:10px 6px}#esV .fi{flex-direction:row}
#esV .ho input[type=text]{width:100%;padding:12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font-size:17px;background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#esV .ds{display:flex;gap:9px}#esV .ds>*{flex:1}#esV .ba{height:16px;border-radius:9px;background:var(--line,#ddd);overflow:hidden}#esV .ba i{display:block;height:100%;width:0;background:#2e9e57}#esV audio{width:100%}`,
  t_(t, d = true){ t = Math.max(0, t); const x = Math.floor(t * 10 + .001), s = Math.floor(x / 10), m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') + (d ? ',' + x % 10 : ''); },
  mb:b => b >= 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB',
  q(s){ return this.el.querySelector(s); },
  hoja(h){ $('#toast').classList.remove('ver'); const d = document.createElement('div'); d.className = 've'; d.innerHTML = '<div class="ho">' + h + '</div>'; this.el.appendChild(d); return d; },
  // una hoja con botones: devuelve el data-v del que se pulse ('' = salir)
  elige(h){ return new Promise(ok => { const d = this.hoja(h); d.onclick = e => { const b = e.target.closest('button'); if(!b && e.target !== d) return; e.stopPropagation(); if(!b && Date.now() - (this._t || 0) < 400) return; d.remove(); ok(b ? b.dataset.v || '' : ''); }; }); },
  async abrir(id, convertir = false){
    if(Grabar.rec || Grabar._pasando || Grabar._pidiendo){ toast('Para la grabación antes de abrirlo'); return; } if(this.el) return; Grabar.parar();
    Object.assign(this, { T:[], des:[], pos:0, sel:null, mov:null, z:1, off:0, son:null, ocupado:false, modificado:false, conv:convertir }); this.original = id ? Grabar.lista.find(n => n.id === id) || null : null;
    const V = this.el = document.createElement('section'); V.id = 'esV'; V.setAttribute('role', 'dialog'); V.setAttribute('aria-label', 'Cortar y juntar audios');
    V.innerHTML = `<style>${this.CSS}</style><div class="top_"><h2>${convertir ? '⇄ Convertir audio' : '✂️ Cortar audio'}</h2><button class="eb" data-e="deshacer" id="esD" hidden>↶ Deshacer</button><button class="eb" data-e="cerrar">✕ Volver</button></div><div class="cu" id="esC"></div><div class="pie" id="esP" hidden><button class="eb pri" data-e="guardar">💾 Guardar: MP3, M4A o WAV</button></div><input type="file" id="esF" accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.opus,.flac,.aiff,.aif,.webm,.mp4,.mov" multiple hidden>`;
    document.body.appendChild(V); V.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if(b && !this.ocupado) this.accion(b.dataset.e, b); });
    this.q('#esF').onchange = e => { const f = [...e.target.files]; e.target.value = ''; this.meteArchivos(f.map(x => ({ blob:x, nom:x.name.replace(/\.[^.]+$/, '') }))); };
    this.tecla = e => { if($('#popup').classList.contains('abierto')) return; const h = this.q('.ve'), tx = /INPUT|TEXTAREA/.test((e.target || {}).tagName || '') && e.target.type === 'text'; if(e.key === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); if(this.ocupado) return; if(h) h.click(); else if(this.mov){ this.mov = null; this.pinta(); } else this.cerrar(); } else if(!h && !tx && this.T.length){ if(e.key === ' '){ e.preventDefault(); this.play(); } else if(e.key === 'ArrowLeft' || e.key === 'ArrowRight'){ e.preventDefault(); this.ir(this.pos + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : .1)); } else if((e.key === 'Delete' || e.key === 'Backspace') && this.sel){ e.preventDefault(); this.borra(this.sel); } } };
    this.cambioT = () => this.dibuja(); addEventListener('keydown', this.tecla, true); addEventListener('resize', this.cambioT); this.pinta();
    if(this.original){ this.dest = 'fin'; await this.meteArchivos([{ blob:this.original.blob, nom:this.original.nombre || 'Grabación' }]); this.des = []; this.modificado = false; if(this.el) this.pinta(); }
  },
  async cerrar(){
    if(this.ocupado || !this.el) return; if(this.modificado && this.T.length){ const r = await this.elige('<h3>¿Guardar antes de salir?</h3><p>Si sales sin guardar, se pierden los cortes. El audio original sigue en su sitio.</p><div class="op"><button data-v="g">💾 Guardar…</button><button data-v="s">Salir sin guardar</button></div><button class="eb" data-v="">Seguir aquí</button>'); if(!this.el || !r) return; if(r === 'g'){ this.guardar(); return; } }
    this.para(); if(this.ctx){ this.ctx.close().catch(() => {}); this.ctx = null; } removeEventListener('keydown', this.tecla, true); removeEventListener('resize', this.cambioT); if(this.url) URL.revokeObjectURL(this.url); this.url = null; this.el.remove(); this.el = null; this.T = []; this.des = []; this.sel = this.mov = null;
  },

  /* ---------- Añadir ---------- */
  async anadir(){
    this.para(); if(!this.T.length) this.dest = 'fin'; else { const r = await this.elige(`<h3>＋ Añadir un audio</h3><p>¿Dónde lo pongo?</p><div class="op"><button data-v="ini">⏮ Delante de todo</button><button data-v="raya">📍 En la raya<small>En ${this.t_(this.pos)}. Lo de detrás se corre</small></button><button data-v="fin">⏭ Detrás de todo</button></div><button class="eb" data-v="">Cancelar</button>`); if(!r || !this.el) return; this.dest = r; }
    const l = Grabar.lista; if(!l.length){ this.q('#esF').click(); return; }
    const d = this.hoja(`<h3>＋ ¿Cuál?</h3><button class="eb pri" data-v="f">📁 Un archivo del móvil o el ordenador</button><b>O una de tus grabaciones</b><div class="op">${[...l].reverse().map(n => `<button data-v="${esc(n.id)}">🎙️ ${esc(n.nombre || Grabar.cuando(n.fecha))}<small>${this.t_(n.dur || 0, false)}</small></button>`).join('')}</div><button class="eb" data-v="">Cancelar</button>`);
    d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); d.remove(); const v = b.dataset.v; if(v === 'f') this.q('#esF').click(); else if(v){ const n = l.find(n => n.id === v); if(n) this.meteArchivos([{ blob:n.blob, nom:n.nombre || 'Grabación' }]); } };
  },
  async meteArchivos(fs){
    if(!fs.length || this.ocupado) return; this.ocupado = true; const h = this.hoja('<h3>⏳ Abriendo el audio…</h3><p>Si es largo, tarda un poco.</p>'), l = [], mal = []; await new Promise(r => setTimeout(r, 40));
    for(const f of fs){ try{ const buf = await this.leer(f.blob); if(buf.duration < .02) throw 0; l.push({ buf, a:0, b:buf.duration, en:0, nom:f.nom }); }catch(e){ console.warn(e); mal.push(f.nom); } } h.remove(); this.ocupado = false; if(!this.el) return;
    if(l.length) this.cambia(() => { const d = l.reduce((s, p) => s + p.b, 0); let t = this.sitio(this.dest === 'ini' ? 0 : this.dest === 'raya' ? this.pos : this.tot(), d); this.pos = t; l.forEach(p => { p.en = t; t += p.b; this.T.push(p); }); this.sel = l[0]; });
    if(mal.length) await this.elige(`<h3>No se puede abrir</h3><p>${mal.map(x => '«' + esc(x) + '»').join(', ')}: este navegador no sabe leer ese formato. Prueba con MP3, M4A o WAV.</p><button class="eb pri" data-v="">Vale</button>`);
  },

  /* ---------- Pantalla ---------- */
  pinta(){
    if(!this.el) return; const C = this.q('#esC'), hay = this.T.length > 0; this.q('#esP').hidden = !hay; const D = this.q('#esD'); D.hidden = !hay && !this.des.length; D.disabled = !this.des.length;
    if(!hay){ C.innerHTML = `<div class="va"><div style="font-size:74px">${this.conv ? '🎵' : '✂️'}</div><p>${this.conv ? 'Elige un audio y guárdalo en MP3, M4A o WAV. Antes de guardar verás lo que pesa en cada formato.' : 'Elige un audio. Podrás cortarlo por donde quieras, borrar partes, moverlas de sitio y juntar varios audios.'}</p><button class="eb pri" data-e="anadir">＋ Elegir un audio</button></div>`; return; }
    if(!this.q('#esL')){ C.innerHTML = `<div class="tm"><em id="esT"></em><span id="esTo"></span></div><canvas id="esL" role="slider" aria-label="Línea del audio: desliza para mover la raya"></canvas><div class="tr_"><button class="eb" data-e="ini" aria-label="Ir al principio">⏮</button><button class="eb" data-e="mv" data-d="-1">−1 s</button><button class="eb" data-e="mv" data-d="-0.1">−0,1</button><button class="eb osc" data-e="play" id="esPl">▶︎ Oír</button><button class="eb" data-e="mv" data-d="0.1">+0,1</button><button class="eb" data-e="mv" data-d="1">+1 s</button><button class="eb" data-e="z" data-d="0.5" aria-label="Ver la línea más pequeña">🔍−</button><button class="eb" data-e="z" data-d="2" aria-label="Ver la línea más grande">🔍+</button></div><div id="esB"></div><label class="ru"><input type="checkbox" id="esR"><span>Quitar ruido grave y siseo<small>Para voz. No quita otras voces ni todos los ruidos. Púlsalo y escucha cómo queda.</small></span></label>`; this.toques(this.q('#esL')); this.q('#esR').onchange = () => { this.modificado = true; if(this.son){ this.para(); this.play(); } }; }
    const n = this.T.length, h = this.huecos(); this.q('#esB').innerHTML = this.mov ? `<div class="av">↔️ Arrastra el trozo amarillo hasta donde lo quieras. La raya verde dice dónde caerá.<div><button class="eb" data-e="m_ini">⏮ Al principio</button><button class="eb" data-e="m_fin">Al final ⏭</button><button class="eb" data-e="m_no">Cancelar</button></div></div>` : `<div class="gs"><button class="eg" data-e="cortar"><i>✂️</i>Cortar aquí</button><button class="eg" data-e="mover" ${n > 1 && this.sel ? '' : 'disabled'}><i>↔️</i>Mover</button><button class="eg" data-e="borrar" ${n > 1 && this.sel ? '' : 'disabled'}><i>🗑</i>Borrar</button><button class="eg" data-e="anadir"><i>＋</i>Añadir audio</button></div>${h.length ? `<button class="eb" data-e="juntar" style="width:100%;margin-top:9px">⇥⇤ Quitar ${h.length > 1 ? 'los ' + h.length + ' huecos' : 'el hueco'} y juntarlo todo</button>` : ''}<p class="ay">${n < 2 ? 'Desliza el dedo por la línea para llevar la raya roja. Pulsa <b>Cortar aquí</b> donde empieza lo que no quieres y otra vez donde acaba. Después toca ese trozo.' : '<b>Toca un trozo</b> para moverlo o borrarlo. También puedes dejar el dedo quieto encima y arrastrarlo.'}</p>`;
    this.tiempo();
  },
  tiempo(){ if(!this.el || !this.q('#esT')) return; this.q('#esT').textContent = this.t_(this.pos); this.q('#esTo').textContent = 'de ' + this.t_(this.tot()); this.dibuja(); },
  ir(t){ if(this.son) this.para(); this.pos = Math.max(0, Math.min(t, this.tot())); this.veRaya(); this.tiempo(); },
  geo(){ const W = this.q('#esL').clientWidth, M = 16, T = Math.max(.1, this.tot()) * (this.mov ? 1.18 : 1), pps = (W - 2 * M) * this.z / T, vis = (W - 2 * M) / pps; this.off = Math.max(0, Math.min(this.off, T - vis)); return { W, pps, vis, x:t => M + (t - this.off) * pps, t:x => (x - M) / pps + this.off }; },
  zoom(z, t, X){ const W = this.q('#esL').clientWidth - 32, T = Math.max(.1, this.tot()); this.z = Math.max(1, Math.min(z, Math.max(1, T * 600 / W))); this.off = t - (X - 16) / (W * this.z / T); this.dibuja(); },
  veRaya(){ if(this.z <= 1) return; const g = this.geo(); if(this.pos < this.off || this.pos > this.off + g.vis * .94) this.off = this.pos - g.vis * .12; },
  // lo fuerte que suena cada centésima de segundo
  picos(buf){ const P = this._p || (this._p = new WeakMap()); let o = P.get(buf); if(o) return o; const p = buf.sampleRate / 100, N = Math.ceil(buf.length / p); o = new Uint8Array(N); for(let c = 0; c < buf.numberOfChannels; c++){ const d = buf.getChannelData(c); for(let i = 0; i < N; i++){ let m = 0; const z = Math.min(d.length, (i + 1) * p); for(let j = i * p | 0; j < z; j += 2){ const a = d[j] < 0 ? -d[j] : d[j]; if(a > m) m = a; } const v = Math.min(255, m * 255); if(v > o[i]) o[i] = v; } } P.set(buf, o); return o; },
  onda(x, p, X0, X1, y, h, g, col){
    const a = Math.max(0, X0), z = Math.min(g.W, X1), P = this.picos(p.buf), sr = p.buf.sampleRate, d = p.buf.getChannelData(0), fino = g.pps > 160; x.fillStyle = col; for(let X = Math.floor(a); X < z; X += 2){ const t = p.a + (X - X0) / g.pps, u = t + 2 / g.pps; let m = 0; if(fino){ for(let i = Math.max(0, t * sr | 0), e = Math.min(d.length, u * sr | 0); i < e; i += 2) m = Math.max(m, Math.abs(d[i])); } else for(let i = Math.max(0, t * 100 | 0), e = Math.max(i + 1, u * 100 | 0); i < e && i < P.length; i++) m = Math.max(m, P[i] / 255); const H = Math.max(1.5, Math.min(1, m) * (h - 12)); x.fillRect(X, y + (h - H) / 2, 1.5, H); }
  },
  dibuja(){ if(!this._r) this._r = requestAnimationFrame(() => { this._r = 0; this.dibujaYa(); }); },
  dibujaYa(){
    const c = this.el && this.q('#esL'); if(!c || !c.clientWidth) return; const D = Math.min(3, devicePixelRatio || 1), H = c.clientHeight, g = this.geo(); if(c.width !== Math.round(g.W * D) || c.height !== Math.round(H * D)){ c.width = Math.round(g.W * D); c.height = Math.round(H * D); } const x = c.getContext('2d'), Y = 34, h = H - Y - 10, M = this.mov; x.setTransform(D, 0, 0, D, 0, 0); x.fillStyle = '#2b2b30'; x.fillRect(0, 0, g.W, H); x.font = '700 11.5px system-ui,sans-serif'; x.textBaseline = 'middle';
    const pa = [.05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(p => p * g.pps > 56) || 1200, T = this.tot(); x.fillStyle = '#c9c9d0'; for(let i = Math.floor(this.off / pa); i * pa < this.off + g.vis + pa; i++){ const t = i * pa; if(t > T + .001) break; const X = g.x(t); x.fillRect(X, 21, 1, 7); x.textAlign = t < pa / 2 ? 'left' : 'center'; x.fillText(this.t_(t, pa < 1), X, 11); }
    const caja = (a, b) => { x.beginPath(); if(x.roundRect) x.roundRect(a, Y, Math.max(2, b - a), h, 9); else x.rect(a, Y, Math.max(2, b - a), h); };
    this.huecos().forEach(([a, b]) => { const A = g.x(a), B = g.x(b); if(B < 0 || A > g.W) return; x.setLineDash([5, 4]); x.strokeStyle = '#8a8a92'; x.lineWidth = 1.5; caja(A + 1.5, B - 1.5); x.stroke(); x.setLineDash([]); if(B - A > 46){ x.fillStyle = '#b9b9c2'; x.textAlign = 'center'; x.fillText('silencio', (Math.max(0, A) + Math.min(g.W, B)) / 2, Y + h / 2); } });
    const pieza = (p, i, X0, su, al) => { const X1 = X0 + (p.b - p.a) * g.pps; if(X1 < -4 || X0 > g.W + 4) return; x.save(); x.globalAlpha = al; caja(X0 + .7, X1 - .7); x.save(); x.clip(); x.fillStyle = su ? '#6b5200' : i % 2 ? '#3a2d63' : '#16465c'; x.fillRect(Math.max(0, X0), Y, Math.min(g.W, X1) - Math.max(0, X0), h); this.onda(x, p, X0, X1, Y, h, g, su ? '#ffd54a' : i % 2 ? '#c3a8ff' : '#6fd0f5'); if(X1 - X0 > 26 && this.T.length > 1){ const s = (i + 1) + (X1 - X0 > 110 ? ' · ' + p.nom : ''), a = Math.min(x.measureText(s).width + 10, X1 - X0 - 8), L = Math.max(X0, 0) + 5; x.fillStyle = 'rgba(0,0,0,.72)'; x.fillRect(L, Y + 5, a, 17); x.fillStyle = '#fff'; x.textAlign = 'left'; x.save(); x.beginPath(); x.rect(L, Y + 5, a - 3, 17); x.clip(); x.fillText(s, L + 5, Y + 14); x.restore(); } x.restore(); x.lineWidth = su ? 3 : 2; x.strokeStyle = su ? '#ffc400' : i % 2 ? '#a98bf0' : '#4db4dc'; caja(X0 + 1.5, X1 - 1.5); x.stroke(); x.restore(); };
    this.T.forEach((p, i) => { if(!M || p !== M.p) pieza(p, i, g.x(p.en), p === this.sel && this.T.length > 1, 1); }); if(M){ const i = this.T.indexOf(M.p); if(M.s == null) pieza(M.p, i, g.x(M.p.en), true, 1); else { pieza(M.p, i, g.x(M.p.en), true, .22); pieza(M.p, i, g.x(M.s), true, .82); const X = g.x(M.t); x.fillStyle = '#35e06f'; x.fillRect(X - 2.5, 20, 5, H); x.beginPath(); x.moveTo(X - 10, 18); x.lineTo(X + 10, 18); x.lineTo(X, 32); x.fill(); } }
    if(!M){ const X = g.x(this.pos); x.fillStyle = '#111'; x.fillRect(X - 2.5, 16, 5, H); x.fillStyle = '#fff'; x.fillRect(X - 1.5, 16, 3, H); x.beginPath(); x.arc(X, 16, 12, 0, 7); x.fillStyle = '#e5201c'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); }
  },

  /* ---------- El dedo ---------- */
  toques(c){
    const D = new Map(); let G = null, pin = null, lar = 0, aut = 0; const pt = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const lleva = X => { if(!G) return; const g = this.geo(); if(G.k === 'raya'){ this.pos = Math.max(0, Math.min(g.t(X), this.tot())); this.tiempo(); } else if(G.k === 'mov'){ this.apunta(g.t(X), G.d, g); this.dibuja(); } };
    const borde = X => { cancelAnimationFrame(aut); if(this.z <= 1) return; const W = c.clientWidth, s = X < 28 ? -1 : X > W - 28 ? 1 : 0; if(!s) return; const k = () => { if(!G || !G.mv) return; this.off += s * this.geo().vis * .012; lleva(X); aut = requestAnimationFrame(k); }; aut = requestAnimationFrame(k); };
    c.onpointerdown = e => { if(e.button || this.ocupado) return; e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(x){} const [X, Y] = pt(e); D.set(e.pointerId, X); clearTimeout(lar); if(this.son) this.para(); const g = this.geo();
      if(D.size === 2){ const [a, b] = [...D.values()]; if(G && G.k === 'raya') this.pos = G.p0; if(this.mov) this.mov.s = null; G = null; pin = { d:Math.max(20, Math.abs(a - b)), z:this.z, t:g.t((a + b) / 2) }; this.tiempo(); return; } if(D.size > 2) return;
      const t = g.t(X), p = Y > 30 ? this.en_(t) : null; if(this.mov){ const M = this.mov.p; G = { k:'mov', d:t >= M.en && t <= this.fin(M) ? t - M.en : (M.b - M.a) / 2, X, mv:false }; return; }
      G = { k:'raya', p0:this.pos, X, Y, mv:false, t, p }; if(p && this.T.length > 1) lar = setTimeout(() => { if(!G || G.mv || D.size !== 1) return; try{ navigator.vibrate && navigator.vibrate(15); }catch(x){} this.sel = p; this.mov = { p, s:null }; G = { k:'mov', d:t - p.en, X, mv:false, lar:true }; this.pinta(); }, 430); };
    c.onpointermove = e => { if(!D.has(e.pointerId)) return; const [X] = pt(e); D.set(e.pointerId, X); if(pin && D.size >= 2){ const [a, b] = [...D.values()]; this.zoom(pin.z * Math.max(20, Math.abs(a - b)) / pin.d, pin.t, (a + b) / 2); return; } if(!G) return; if(!G.mv && Math.abs(X - G.X) < 6) return; G.mv = true; clearTimeout(lar); lleva(X); borde(X); };
    c.onpointerup = c.onpointercancel = e => { if(!D.has(e.pointerId)) return; const [X] = pt(e); D.delete(e.pointerId); clearTimeout(lar); cancelAnimationFrame(aut); if(D.size < 2) pin = null; const k = G; G = null; if(!k) return; this._t = Date.now();
      if(k.k === 'mov'){ if(k.mv && e.type === 'pointerup') this.suelta(); else if(this.mov){ this.mov.s = null; this.dibuja(); } return; }
      if(k.mv) return; if(e.type !== 'pointerup'){ this.pos = k.p0; this.tiempo(); return; } this.pos = Math.max(0, Math.min(this.geo().t(X), this.tot())); if(k.Y <= 30 || this.T.length < 2 && !this.huecos().length){ this.sel = k.p || this.sel; this.pinta(); return; } this.sel = k.p; this.pinta(); if(k.p) this.menu(k.p); else this.menuHueco(k.t); };
    c.onwheel = e => { e.preventDefault(); const g = this.geo(), X = pt(e)[0]; if(e.ctrlKey || e.metaKey) this.zoom(this.z * Math.exp(-e.deltaY / 200), g.t(X), X); else { this.off += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / g.pps; this.dibuja(); } }; c.oncontextmenu = e => e.preventDefault(); c.addEventListener('touchstart', e => e.preventDefault(), { passive:false });
  },

  /* ---------- Mover y borrar ---------- */
  // dónde caería el trozo que se arrastra: en un hueco donde cabe, en una unión o en medio de otro trozo
  apunta(t, d, g){
    const M = this.mov, p = M.p, L = p.b - p.a, o = this.T.filter(q => q !== p), pega = 9 / g.pps; let s = Math.max(0, t - d); for(const q of o){ if(Math.abs(s - this.fin(q)) < pega) s = this.fin(q); else if(Math.abs(s + L - q.en) < pega) s = Math.max(0, q.en - L); } if(s < pega) s = 0; const f = Math.max(0, ...o.map(this.fin)); if(s > f && s - f < Math.max(44, g.W * .13) / g.pps) s = f;   // cerca del final se pega al final
    M.s = s; M.libre = o.every(q => s >= this.fin(q) - .001 || s + L <= q.en + .001); if(M.libre){ M.t = s; return; }
    t = Math.max(0, t); const q = o.find(q => t >= q.en && t < this.fin(q)), dl = q && this.fin(q) - q.en, im = 16 / g.pps; M.t = !q ? t : t - q.en < Math.min(im, dl / 3) ? q.en : this.fin(q) - t < Math.min(im, dl / 3) ? this.fin(q) : t;
    if(!q){ const n = o.filter(z => Math.abs(z.en - t) < im || Math.abs(this.fin(z) - t) < im)[0]; if(n) M.t = Math.abs(n.en - t) < im ? n.en : this.fin(n); }
  },
  async suelta(){
    const M = this.mov; if(!M || M.s == null) return; const p = M.p; if(M.libre && !this.T.some(q => q !== p && q.en > Math.min(p.en, M.s) - .001 && q.en < Math.max(p.en, M.s))){ this.mov = null; if(Math.abs(M.s - p.en) < .005){ this.pinta(); return; } this.cambia(() => { p.en = M.s; this.sel = p; this.pos = p.en; }); return; }
    await this.lleva(p, M.t);
  },
  async lleva(p, t){
    const f = this.fin(p), d = p.b - p.a; if(t >= p.en - .001 && t <= f + .001){ this.mov = null; this.pinta(); toast('Se queda donde estaba'); return; } let junta = true; if(this.dejaHueco(p)){ const r = await this.elige('<h3>¿Y el hueco que deja?</h3><div class="op"><button data-v="j">⇥⇤ Juntar<small>Lo de detrás se pega a lo de delante</small></button><button data-v="h">⬚ Dejarlo en silencio<small>Todo lo demás se queda en su momento</small></button></div><button class="eb" data-v="">No moverlo</button>'); if(!this.el) return; if(!r){ this.mov = null; this.pinta(); return; } junta = r === 'j'; }
    this.mov = null; this.cambia(() => { this.saca(p, junta); if(junta && t >= f - .001) t -= d; const q = { ...p }; q.en = this.sitio(t, d); this.T.push(q); this.sel = q; this.pos = q.en; }); toast('✅ Movido. Con ↶ Deshacer vuelve a su sitio');
  },
  async menu(p){
    const i = this.T.indexOf(p) + 1, r = await this.elige(`<h3>Trozo ${i} · dura ${this.t_(p.b - p.a)}</h3><p>¿Qué quieres hacer con él?</p><div class="op"><button data-v="m">↔️ Moverlo a otro sitio</button><button data-v="b">🗑 Borrarlo</button><button data-v="o">▶︎ Oír solo este trozo</button><button data-v="c">✂️ Cortarlo por la raya<small>En ${this.t_(this.pos)}</small></button></div><button class="eb" data-v="">Nada, salir</button>`); if(!this.el || !this.T.includes(p)) return;
    if(r === 'm'){ this.mov = { p, s:null }; this.pinta(); } else if(r === 'b') this.borra(p); else if(r === 'o'){ this.pos = p.en; this.play(this.fin(p)); } else if(r === 'c') this.cortarAqui();
  },
  async borra(p){
    if(this.T.length < 2){ toast('Es lo único que hay. Corta antes la parte que no quieres'); return; } this.para(); let r = 'j'; if(this.dejaHueco(p)){ r = await this.elige(`<h3>🗑 Borrar ${this.t_(p.b - p.a)}</h3><p>¿Junto lo que queda?</p><div class="op"><button data-v="j">⇥⇤ Borrar y juntar<small>Lo de detrás se pega a lo de delante</small></button><button data-v="h">⬚ Borrar y dejarlo como está<small>Queda un silencio de lo mismo que duraba</small></button></div><button class="eb" data-v="">No borrar</button>`); if(!r || !this.el || !this.T.includes(p)) return; }
    this.cambia(() => { const t = p.en; this.saca(p, r === 'j'); this.pos = Math.min(t, this.tot()); this.sel = null; }); toast('🗑 Borrado. Con ↶ Deshacer vuelve');
  },
  async menuHueco(t){ const h = this.huecos().find(([a, b]) => t >= a && t <= b); if(!h) return; const r = await this.elige(`<h3>⬚ Silencio de ${this.t_(h[1] - h[0])}</h3><div class="op"><button data-v="j">⇥⇤ Quitarlo y juntar</button></div><button class="eb" data-v="">Dejarlo</button>`); if(r && this.el) this.cambia(() => { this.T.forEach(p => { if(p.en >= h[1] - .001) p.en -= h[1] - h[0]; }); this.pos = h[0]; }); },
  cortarAqui(){ let q = null; if(!this.cambia(() => { q = this.corta(this.pos); if(!q) return false; this.sel = q; })){ toast(this.pos < .05 || this.pos > this.tot() - .05 ? 'Lleva la raya al sitio donde quieres cortar' : this.en_(this.pos) ? 'Ahí ya hay un corte' : 'Ahí hay silencio: no hay nada que cortar'); return; } toast('✂️ Cortado en ' + this.t_(this.pos)); },
  accion(k, b){
    if(k !== 'play' && k !== 'z' && this.son) this.para(); const s = this.sel;
    if(k === 'cerrar') this.cerrar(); else if(k === 'deshacer') this.deshacer(); else if(k === 'guardar') this.guardar(); else if(k === 'anadir') this.anadir(); else if(k === 'play') this.play(); else if(k === 'ini') this.ir(0); else if(k === 'mv') this.ir(Math.round((this.pos + +b.dataset.d) * 1000) / 1000);
    else if(k === 'z'){ const g = this.geo(), X = this.pos >= this.off && this.pos <= this.off + g.vis ? g.x(this.pos) : g.W / 2; this.zoom(this.z * +b.dataset.d, g.t(X), X); } else if(k === 'cortar') this.cortarAqui(); else if(k === 'mover' && s){ this.mov = { p:s, s:null }; this.pinta(); } else if(k === 'borrar' && s) this.borra(s);
    else if(k === 'm_no'){ this.mov = null; this.pinta(); } else if((k === 'm_ini' || k === 'm_fin') && this.mov) this.lleva(this.mov.p, k === 'm_ini' ? 0 : this.tot()); else if(k === 'juntar') this.cambia(() => { let t = 0; this.orden(); this.T.forEach(p => { p.en = t; t += p.b - p.a; }); });
  },

  /* ---------- Oír ---------- */
  play(hasta){
    if(this.son){ this.para(); return; } const tot = hasta || this.tot(); if(this.pos >= tot - .03) this.pos = 0; try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){} const A = window.AudioContext || window.webkitAudioContext, c = this.ctx || (this.ctx = new A()), S = this.son = { l:[], p0:this.pos, t0:null, tot };
    const va = () => { if(this.son !== S) return; const t0 = S.t0 = c.currentTime + .06; let sal = c.destination; if(this.q('#esR').checked){ const a = c.createBiquadFilter(), b = c.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = 80; b.type = 'lowpass'; b.frequency.value = 10000; a.connect(b); b.connect(c.destination); sal = a; S.f = [a, b]; }
      this.T.forEach(p => { const f = Math.min(this.fin(p), tot); if(f <= S.p0 + .001 || p.en >= tot) return; const s = c.createBufferSource(), d = Math.max(0, S.p0 - p.en); s.buffer = p.buf; s.connect(sal); s.start(t0 + Math.max(0, p.en - S.p0), p.a + d, f - p.en - d); S.l.push(s); }); const k = () => { if(this.son !== S || !this.el) return; this.pos = Math.min(tot, S.p0 + Math.max(0, c.currentTime - t0)); this.veRaya(); this.tiempo(); if(this.pos >= tot - .001){ this.para(); return; } requestAnimationFrame(k); }; k(); };
    this.q('#esPl').textContent = '⏸ Parar'; if(c.state === 'running') va(); else c.resume().then(va).catch(() => { this.para(); toast('No se puede reproducir aquí'); });
  },
  para(){ const S = this.son; if(!S) return; this.son = null; S.l.forEach(s => { try{ s.stop(); }catch(e){} }); const b = this.el && this.q('#esPl'); if(b) b.textContent = '▶︎ Oír'; },

  /* ---------- Guardar ---------- */
  async resultado(){
    const l = [...this.T].sort((a, b) => a.en - b.en), sr = 44100, nc = Math.max(...l.map(p => p.buf.numberOfChannels)), out = this.buffer(nc, Math.max(1, Math.round(this.tot() * sr)), sr);
    l.forEach((p, i) => { const an = l[i - 1], de = l[i + 1], sigue = (x, y) => x && y && x.buf === y.buf && Math.abs(x.b - y.a) < .0005 && Math.abs(this.fin(x) - y.en) < .0005, i0 = Math.round(p.a * sr), en = Math.round(p.en * sr), F = 132; for(let c = 0; c < nc; c++){ const x = p.buf.getChannelData(Math.min(c, p.buf.numberOfChannels - 1)), y = out.getChannelData(c), n = Math.min(Math.round((p.b - p.a) * sr), x.length - i0, y.length - en); y.set(x.subarray(i0, i0 + n), en); const m = Math.min(F, n >> 1); if(!sigue(an, p) && p.a > 0) for(let j = 0; j < m; j++) y[en + j] *= j / m; if(!sigue(p, de) && p.b < p.buf.duration - .001) for(let j = 0; j < m; j++) y[en + n - 1 - j] *= j / m; } });   // 3 ms de entrada y salida en cada corte, para que no haga «clic»
    return this.q('#esR').checked ? await this.limpiar(out) : out;
  },
  FO:{ mp3:['MP3', 'El que se abre en todas partes'], m4a:['M4A', 'El del iPhone y el Mac. Suena un poco mejor que el MP3 con el mismo peso'], wav:['WAV', 'Sin perder nada de calidad, pero pesa mucho'] },
  peso(f, k){ const d = this.tot(), nc = Math.max(...this.T.map(p => p.buf.numberOfChannels)); return f === 'wav' ? 44 + Math.round(d * 44100) * nc * 2 : d * k * 125 + (f === 'm4a' ? d * 180 + 900 : 0); },
  guardar(){
    this.para(); this.mov = null; this.pinta(); const o = { f:'mp3', k:128 }, nom0 = (this.original && this.original.nombre) || (this.T[0] && this.T[0].nom) || 'Mi audio', d = this.hoja(''), pinta = () => { const i = d.querySelector('input'), n = i ? i.value : nom0; d.firstChild.innerHTML = `<h3>💾 Guardar el audio</h3><p>Quedará de ${this.t_(this.tot())}.</p><b>Nombre</b><input type="text" value="${esc(n)}" maxlength="80" autocomplete="off"><b>Formato y lo que pesa</b><div class="op">${Object.entries(this.FO).map(([k, [a, b]]) => `<button data-f="${k}" class="${o.f === k ? 'on' : ''}">${a}<em>${k === 'wav' ? '' : 'unos '}${this.mb(this.peso(k, o.k))}</em><small>${b}</small></button>`).join('')}</div>${o.f === 'wav' ? '' : `<b>Calidad</b><div class="op fi"><button data-k="64" class="${o.k === 64 ? 'on' : ''}">Ligera<small>Para voz</small></button><button data-k="128" class="${o.k === 128 ? 'on' : ''}">Normal<small>128 kbps</small></button><button data-k="192" class="${o.k === 192 ? 'on' : ''}">Alta<small>192 kbps</small></button></div>`}<div class="ds"><button class="eb" data-no>Cancelar</button><button class="eb pri" data-ok>Preparar</button></div>`; }; pinta();
    d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); const s = b.dataset; if(s.f){ o.f = s.f; pinta(); } else if(s.k){ o.k = +s.k; pinta(); } else if('no' in s) d.remove(); else { o.n = d.querySelector('input').value.replace(/[\\/:*?"<>|#%&]/g, ' ').trim() || 'Mi audio'; d.remove(); this.hacer(o); } };
  },
  async hacer(o){
    if(this.ocupado) return; this.ocupado = true; let alto = false, u = 0; const d = this.hoja(`<h3>🎵 Preparando el ${this.FO[o.f][0]}…</h3><p id="esPr">0 %</p><div class="ba"><i></i></div><button class="eb" data-x>Cancelar</button>`); d.querySelector('[data-x]').onclick = e => { e.stopPropagation(); alto = true; }; const av = p => { if(alto) throw Error('parado'); if(Date.now() - u < 100) return; u = Date.now(); d.querySelector('i').style.width = p * 100 + '%'; d.querySelector('#esPr').textContent = Math.round(p * 100) + ' %'; }; let blob = null, dur = 0, mal = null; await new Promise(r => setTimeout(r, 40));
    try{ const buf = await this.resultado(); dur = buf.duration; av(0); blob = o.f === 'wav' ? this.wav(buf) : o.f === 'm4a' ? await this.m4a(buf, o.k, av) : await this.mp3(buf, o.k, av); }catch(e){ if(!alto){ mal = e; console.warn('Audio:', e); } } d.remove(); this.ocupado = false; if(!this.el) return; if(alto){ toast('Cancelado. Tus cortes siguen aquí'); return; } if(mal){ await this.elige(`<h3>No se ha podido guardar</h3><p>${/M4A|MP3/.test(mal.message) ? esc(mal.message) : 'Prueba con otro formato o con un audio más corto.'}</p><button class="eb pri" data-v="">Vale</button>`); return; }
    this.listo(o, blob, dur);
  },
  listo(o, blob, dur){
    if(this.url) URL.revokeObjectURL(this.url); const url = this.url = URL.createObjectURL(blob), nom = o.n + '.' + o.f, gordo = blob.size > 15e6; Estudio._ultimo = { blob, nom, dur }; let ya = false; const d = this.hoja(`<h3>✅ Audio listo</h3><p>«${esc(nom)}» · ${this.t_(dur)} · <b>${this.mb(blob.size)}</b></p><audio controls src="${url}"></audio><div class="op"><button data-v="f">📤 Guardarlo fuera de la app<small>${matchMedia('(pointer:coarse)').matches ? 'En Archivos, o enviarlo por WhatsApp o correo' : 'En la carpeta que quieras'}</small></button><button data-v="n">🎙️ Guardarlo en Grabar<small>${gordo ? 'Pesa mucho: ocupará bastante sitio. Mejor en MP3 o M4A' : 'Como una nota de voz nueva'}</small></button>${this.original ? '<button data-v="s">♻️ Cambiar la grabación que tenías<small>La de antes se pierde</small></button>' : ''}</div><button class="eb" data-v="">Cerrar</button>`);
    d.onclick = async e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); const v = b.dataset.v; if(!v){ d.querySelector('audio').pause(); d.remove(); return; } if(v === 'f'){ if(await this.sacar(blob, nom)) this.modificado = false; return; } if(ya) return;
      if(v === 's' && !b.dataset.si){ b.dataset.si = '1'; b.innerHTML = '♻️ ¿Seguro? Toca otra vez para cambiarla<small>La grabación de antes no se podrá recuperar</small>'; return; } ya = true; const og = this.original, n = { ...(v === 's' ? og : {}), id:v === 's' ? og.id : nuevoId('g'), fecha:v === 's' ? og.fecha : Date.now(), nombre:o.n, blob, dur, size:blob.size, tipo:blob.type, ext:o.f, fmt:true }; try{ await Grabar.poner(n); this.modificado = false; if(v === 's') this.original = n; Grabar.pintar(); b.innerHTML = '✅ Guardado en Grabar'; b.disabled = true; toast('🎙️ Guardado en Grabar'); }catch(x){ console.warn(x); toast('No cabe en el aparato. Guárdalo fuera de la app'); } ya = false; };
  },
  // true si se ha guardado o enviado
  async sacar(blob, nom){
    const ext = nom.split('.').pop(), T = { mp3:'audio/mpeg', m4a:'audio/mp4', wav:'audio/wav' }[ext] || blob.type; if(window.showSaveFilePicker){ try{ const h = await showSaveFilePicker({ suggestedName:nom, types:[{ description:'Audio ' + ext.toUpperCase(), accept:{ [T]:['.' + ext] } }] }), w = await h.createWritable(); await w.write(blob); await w.close(); toast('💾 Guardado'); return true; }catch(e){ if(e.name === 'AbortError') return false; } }
    const f = new File([blob], nom, { type:T }); if(matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files:[f] })){ try{ await navigator.share({ files:[f] }); return true; }catch(e){ if(e.name === 'AbortError') return false; } } descargar(blob, nom); toast('⬇️ «' + nom + '» guardado'); return true;
  }
};
