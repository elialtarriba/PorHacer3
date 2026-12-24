/* PorHacer3 · V20.26 · VIDEO (módulo independiente: este archivo, su motor video-motor.js y, si hace falta, video-aac.js)
   Eliges uno o varios vídeos, los cortas por donde quieras, cambias o quitas el sonido, y guardas en MP4 o en el formato que ya tenía.
   · Todo se hace dentro del aparato: el vídeo no se envía a ningún sitio y el original no se toca.
   · La raya (v.pos) manda sobre el vídeo, no al revés: se mueve al instante y al vídeo se le pide UN salto cada vez (buscar()). En la V20.25
     cada movimiento del dedo pedía un salto, se amontonaban con los vídeos grandes del móvil y ni salía la imagen ni arrancaba «Ver».
   · Pistas: vídeo (v.tr), sonido del vídeo (v.so, tramos con volumen) y audios añadidos (v.mu). Todo en el tiempo del vídeo original.
   · Exacto: corta en el fotograma que marcas (la imagen se vuelve a grabar). Rápido: no vuelve a grabar la imagen, pero cada trozo empieza
     en el «fotograma clave» más cercano. El sonido se copia tal cual si no lo has tocado; si no, se mezcla y se vuelve a grabar. */
const Video = (() => {
  const L = [];
  let n = 0, V = null, M = null, trabajo = null, pop = null, tecla = null, raf = 0, pista = 'v';
  const q = (s, r) => (r || V).querySelector(s);
  const e_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const T = (t, d) => { t = Math.max(0, t); const x = d ? Math.floor(t * 10 + .001) : Math.round(t) * 10, s = Math.floor(x / 10), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') + (d ? ',' + x % 10 : ''); };
  const mb = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB', pc = v => Math.round(v * 100) + ' %';
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const act = () => L[n], quedan = v => v.tr.filter(x => x.ok), largo = v => quedan(v).reduce((s, x) => s + x.b - x.a, 0), lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const motor = async () => M || (M = await import('./video-motor.js?v=222'));
  // los trozos que quedan, juntando los que van seguidos, y dónde cae cada uno en el vídeo nuevo (en)
  const tramos = v => { let t = 0; return quedan(v).reduce((r, x) => { const u = r[r.length - 1]; if(u && Math.abs(u.b - x.a) < .001) u.b = x.b; else r.push({ a:x.a, b:x.b }); return r; }, []).map(x => { x.en = t; t += x.b - x.a; return x; }); };
  const aRes = (pl, t) => { for(const p of pl){ if(t < p.a) return p.en; if(t < p.b) return p.en + t - p.a; } const u = pl[pl.length - 1]; return u ? u.en + u.b - u.a : 0; };   // tiempo del original → del vídeo nuevo
  const aOri = (pl, r) => { for(const p of pl) if(r < p.en + p.b - p.a) return p.a + Math.max(0, r - p.en); const u = pl[pl.length - 1]; return u ? u.b : 0; };
  const totalPl = pl => { const u = pl[pl.length - 1]; return u ? u.en + u.b - u.a : 0; };
  const volDe = (v, t) => { const x = v.so.find(x => t < x.b) || v.so[v.so.length - 1]; return x ? x.v : 1; };
  const mudo = v => v.so.every(x => x.v === 0), tocado = v => v.mu.length > 0 || v.so.some(x => x.v !== 1);
  // cada audio añadido, colocado en el vídeo nuevo: { m, a, b }
  const musica = (v, pl) => { const tot = totalPl(pl); return v.mu.map(m => { const a = aRes(pl, m.en); return { m, a, b:Math.min(tot, a + (m.rep ? 1e9 : m.dur)) }; }).filter(x => x.b - x.a > .01); };

  const CSS = `#viV{position:fixed;inset:0;z-index:380;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 8px) 0 0;opacity:0;transition:opacity .2s}#viV.vi-si{opacity:1}#viV *{box-sizing:border-box}
#viV .vi-top{display:flex;align-items:center;gap:10px;padding:0 12px 8px;flex:none}#viV h2{flex:1;margin:0;font-size:22px;font-weight:900;color:var(--dark,#333)}
#viV .vi-c{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 14px;width:100%;max-width:980px;margin:0 auto}
#viV button{font-family:inherit}#viV .vb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:6px 8px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:14.5px;font-weight:800;line-height:1.15;text-align:center;box-shadow:0 3px 0 rgba(0,0,0,.12);touch-action:manipulation}#viV .vb:active{transform:translateY(3px);box-shadow:none;filter:brightness(.92)}#viV .vb:disabled{opacity:.4}
#viV .vb.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}#viV .vb.osc{background:var(--dark,#333);border-color:transparent;color:#fff}#viV .vb.an{width:100%}
#viV .vi-vacio{max-width:460px;margin:7vh auto 0;text-align:center}#viV .vi-vacio svg{width:104px;height:104px}#viV .vi-vacio p{font-size:16px;line-height:1.45;margin:10px 6px 18px;font-weight:600}#viV .vi-vacio .vb{width:100%;min-height:58px;font-size:18px}
#viV .vi-fs{flex:1;min-width:0;display:flex;gap:7px;overflow-x:auto;padding:2px 0;scrollbar-width:none}#viV .vi-fs::-webkit-scrollbar{display:none}#viV .vi-fs[hidden]{display:none}#viV .vi-fs button{flex:none;max-width:150px;padding:10px 12px;border-radius:12px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);font-weight:800;font-size:13.5px;color:var(--ink,#222);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#viV .vi-fs .on{background:var(--dark,#333);color:#fff}
#viV .vi-pant{position:relative;background:#111;border-radius:16px;overflow:hidden;height:25vh;height:25dvh;min-height:150px}
/* la imagen y la tira se quedan fijas; solo se desliza lo de abajo (en pantallas bajitas se desliza todo) */
@media(min-height:741px){#viV .vi-c.con{display:flex;flex-direction:column;overflow:hidden;padding-bottom:0}#viV .vi-c.con>*{flex:none}#viV .vi-c.con>#viPan{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:14px}}#viV .vi-pant video,#viV .vi-pant canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}#viV .vi-pant canvas{pointer-events:none}
#viV .vi-av{position:absolute;right:8px;bottom:8px;background:#b3170f;color:#fff;font-weight:800;font-size:13px;padding:4px 9px;border-radius:9px;pointer-events:none}
#viV .vi-m{display:grid;grid-template-columns:.8fr .9fr .9fr 1.6fr .9fr .9fr;gap:6px;margin-top:8px}#viV .vi-m .vb{padding:4px 2px;min-height:42px}
#viV .vi-r{display:flex;align-items:center;gap:7px;margin:7px 0 4px}#viV .vi-r b{flex:1;font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}#viV .vi-r b em{font-style:normal;font-size:21px;font-weight:900;color:var(--accent,#e5201c)}#viV .vi-r .vb{min-height:36px;padding:2px 12px;font-size:16px}
#viV #viLin{display:block;width:100%;border-radius:12px;background:#2b2b30;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#viV .vi-pes{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}#viV .vi-pes button{min-height:38px;border-radius:13px 13px 0 0;border:1.5px solid var(--line,#d5d5da);border-bottom:3px solid var(--line,#d5d5da);background:var(--bg,#eee);font-weight:800;font-size:14.5px;color:var(--ink2,#66666c)}#viV .vi-pes .on{background:var(--card,#fff);color:var(--dark,#333);border-bottom-color:var(--accent,#e5201c)}
#viV .vi-q{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-top:10px}#viV .vi-q.d{grid-template-columns:1fr 1fr}
#viV .vi-l{display:flex;flex-direction:column;gap:7px;margin-top:12px}#viV .vi-f{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 11px;border-radius:14px;background:var(--card,#fff);border:2px solid var(--line,#d5d5da);cursor:pointer;flex-wrap:wrap}#viV .vi-f.sel{border-color:#ffb300}#viV .vi-f span{flex:1;min-width:120px;font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}#viV .vi-f small{display:block;font-weight:700;font-size:12.5px;color:#23814a}#viV .vi-f.no small{color:#c62828}#viV .vi-f.no span{opacity:.75}#viV .vi-f .vb{min-height:40px;padding:4px 12px;flex:none}
#viV .vi-vo{flex:1 0 100%;display:flex;align-items:center;gap:9px;font-size:13.5px;font-weight:800}#viV .vi-vo em{font-style:normal;min-width:48px;text-align:right}#viV input[type=range]{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:34px;margin:0;background:linear-gradient(var(--dark,#444),var(--dark,#444)) center/100% 6px no-repeat;opacity:1}#viV input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)}#viV input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff}
#viV .vi-ch{flex:1 0 100%;display:flex;gap:7px;flex-wrap:wrap}#viV .vi-ch .vb{flex:1 1 30%;font-size:13.5px}#viV .vi-ch .on{background:#2e9e57;color:#fff;border-color:transparent}
#viV .vi-ay{margin:13px 2px 0;font-size:14px;line-height:1.5;color:var(--ink2,#66666c);font-weight:600}
#viV .vi-pie{flex:none;display:flex;gap:8px;align-items:center;padding:9px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#viV .vi-pie>*{flex:1}#viV .vi-pie .vi-qd{font-size:13px;font-weight:700;line-height:1.25;color:var(--ink2,#66666c)}#viV .vi-qd b{display:block;font-size:17px;color:var(--ink,#222)}
#viV .vi-velo{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:flex-end;justify-content:center}#viV .vi-h{width:100%;max-width:560px;max-height:94%;overflow-y:auto;background:var(--card,#fff);border-radius:24px 24px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:11px}@media(min-width:700px){#viV .vi-velo{align-items:center}#viV .vi-h{border-radius:24px}}
#viV .vi-h h3{margin:0;font-size:20px;font-weight:900;color:var(--dark,#333)}#viV .vi-h p{margin:0;font-size:15px;line-height:1.45;font-weight:600}#viV .vi-h video{width:100%;max-height:46vh;background:#111;border-radius:14px}#viV .vi-o{display:flex;flex-direction:column;gap:7px}#viV .vi-o button{padding:11px 13px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);text-align:left;font-size:16px;font-weight:800;color:var(--ink,#222)}#viV .vi-o small{display:block;font-size:13px;font-weight:600;color:var(--ink2,#66666c);line-height:1.35;margin-top:2px}#viV .vi-o .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}#viV .vi-o button:disabled{opacity:.45}
#viV .vi-h input:not([type=range]){width:100%;padding:12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font-size:17px;background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#viV .vi-dos{display:flex;gap:9px}#viV .vi-dos>*{flex:1}#viV .vi-ba{height:16px;border-radius:9px;background:var(--line,#ddd);overflow:hidden}#viV .vi-ba i{display:block;height:100%;width:0;background:#2e9e57;transition:width .2s}
/* ordenador y tableta en horizontal: el vídeo a la izquierda, los botones a la derecha y la tira debajo */
@media(min-width:900px) and (min-height:520px){#viV .vi-c.con{display:grid;grid-template-columns:minmax(0,1fr) 390px;grid-template-rows:minmax(150px,1fr) auto auto auto;column-gap:16px;max-width:1400px;overflow:hidden;padding-bottom:12px}#viV .vi-pant{height:auto;grid-area:1/1}#viV .vi-m{grid-area:2/1}#viV .vi-r{grid-area:3/1/4/3}#viV #viLin{grid-area:4/1/5/3}#viV .vi-pes{grid-area:1/2;align-self:start;margin-top:0}#viV .vi-c.con>#viPan{grid-area:1/2/3/3;margin-top:44px;min-height:0;overflow-y:auto;padding-right:4px}#viV .vi-top,#viV .vi-pie{padding-left:max(12px,calc(50vw - 690px));padding-right:max(12px,calc(50vw - 690px))}}`;

  function abrir(){
    if(V) return;
    V = document.createElement('div'); V.id = 'viV';
    V.innerHTML = `<style>${CSS}</style><div class="vi-top"><h2 id="viH">🎬 Video</h2><div class="vi-fs" id="viFs" hidden></div><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div><div class="vi-c" id="viC"></div><div class="vi-pie" id="viP" hidden></div><input type="file" id="viIn" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" multiple hidden><input type="file" id="viAu" accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.mp4,.mov" multiple hidden>`;
    document.body.appendChild(V); requestAnimationFrame(() => V && V.classList.add('vi-si'));
    q('#viIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; poner(fs); };
    q('#viAu').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; ponerAudio(fs); };
    V.addEventListener('click', clic);
    V.addEventListener('dragover', e => e.preventDefault()); V.addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files], au = fs.filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(f.name)); if(au.length && act()) ponerAudio(au); poner(fs.filter(f => !au.includes(f))); });
    tecla = e => { if(/INPUT|TEXTAREA/.test((e.target || {}).tagName || '') && e.target.type !== 'range') return; const h = q('.vi-velo'); if(e.key === 'Escape'){ if(h){ if(!trabajo) h.remove(); } else cerrar(); } else if(!h && act()){ if(e.key === ' '){ e.preventDefault(); if(document.activeElement && V.contains(document.activeElement)) document.activeElement.blur(); play(); } if(e.key === 'ArrowLeft') ir(act().pos - (e.shiftKey ? 1 : .1)); if(e.key === 'ArrowRight') ir(act().pos + (e.shiftKey ? 1 : .1)); } };
    addEventListener('keydown', tecla); addEventListener('resize', dibuja);
    history.pushState({ video:1 }, ''); pop = () => { if(trabajo){ history.pushState({ video:1 }, ''); return; } cerrar(true); }; addEventListener('popstate', pop);
    pintar();
  }
  // Al salir no se pierde nada: los vídeos y sus cortes siguen aquí hasta que se cierre la app
  async function cerrar(atras){
    if(!V) return true;
    if(trabajo){ const s = await pregunta('¿Salir y parar?', 'Todavía se está preparando el vídeo. Si sales ahora, tendrás que volver a guardarlo.', 'Parar y salir'); if(!s) return false; if(trabajo) trabajo.parar = true; }
    para(); cancelAnimationFrame(raf); removeEventListener('keydown', tecla); removeEventListener('popstate', pop); removeEventListener('resize', dibuja);
    const x = V, d = P.d; V = null; P.d = null; P.g = null; if(d){ d.removeAttribute('src'); d.load(); } if(P.ctx && P.ctx.state === 'running') P.ctx.suspend().catch(() => {});
    x.remove();
    if(!atras && history.state && history.state.video) history.back();
    return true;
  }
  const hoja = h => { const d = document.createElement('div'); d.className = 'vi-velo'; d.innerHTML = '<div class="vi-h">' + h + '</div>'; V.appendChild(d); return d; };
  const pregunta = (t, p, si, no) => new Promise(ok => { const d = hoja(`<h3>${t}</h3><p>${p}</p><div class="vi-dos">${no === false ? '' : `<button class="vb" data-no>${no || 'Cancelar'}</button>`}<button class="vb pri" data-si>${si || 'Vale'}</button></div>`); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); d.remove(); ok('si' in b.dataset); }; });
  const aviso = (t, p) => pregunta(t, p, 'Vale', false), nota = t => toast(t, null, null, 2600);

  async function poner(fs){
    fs = fs.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv|avi|3gp|ts)$/i.test(f.name)); if(!fs.length || !V) return;
    para(); q('#viC').insertAdjacentHTML('afterbegin', '<p class="vi-ay" style="margin:0 0 8px">⏳ Abriendo…</p>');
    for(const f of fs){
      const url = URL.createObjectURL(f), dur = await new Promise(ok => { const v = document.createElement('video'); let t = 0; const ya = x => { clearTimeout(t); v.onloadedmetadata = v.ondurationchange = v.onerror = null; v.removeAttribute('src'); v.load(); ok(x); }; v.preload = 'metadata'; v.muted = true; v.playsInline = true; t = setTimeout(() => ya(0), 15000);
        v.onloadedmetadata = () => { if(isFinite(v.duration) && v.duration) ya(v.duration); else { v.ondurationchange = () => { if(isFinite(v.duration)) ya(v.duration); }; v.currentTime = 1e7; } }; v.onerror = () => ya(0); v.src = url; v.load(); });
      if(!V) return;
      if(!dur){ URL.revokeObjectURL(url); await aviso('No se puede abrir', '«' + e_(f.name) + '» está en un formato que este navegador no sabe leer.'); if(!V) return; continue; }
      L.push({ f, nom:f.name.replace(/\.[^.]+$/, '') || 'Video', ext:(f.name.match(/\.([^.]+)$/) || [])[1] || '', url, dur, pos:0, tr:[{ a:0, b:dur, ok:true }], sel:0, so:[{ a:0, b:dur, v:1 }], sos:0, mu:[], mus:-1, des:[], minis:null, onda:null, z:1, off:0 }); n = L.length - 1; pista = 'v';
    }
    pintar();
  }

  /* ---------- Pantalla ---------- */
  function pintar(){
    if(!V) return; const v = act(), C = q('#viC'), Z = q('#viP'); cancelAnimationFrame(raf); P.son = false; P.d = null; P.g = null;
    Z.hidden = !v; Z.style.display = v ? '' : 'none';
    C.classList.toggle('con', !!v); q('#viH').hidden = !!v; q('#viH').style.display = v ? 'none' : ''; q('#viFs').hidden = !v; if(!v){ C.innerHTML = `<div class="vi-vacio">${icono('video')}<p>Elige un vídeo. Podrás quitarle trozos, quitar o cambiar el sonido y ponerle música. Tu vídeo original no se toca.</p><button class="vb pri" data-vi="mas">＋ Elegir vídeos</button></div>`; return; }
    q('#viFs').innerHTML = `${L.map((x, i) => `<button data-vi="ver" data-i="${i}" class="${i === n ? 'on' : ''}">🎬 ${e_(x.nom)}</button>`).join('')}<button data-vi="mas">＋ Otro</button><button data-vi="quita">✕ Quitar de aquí</button>`;
    C.innerHTML = `<div class="vi-pant"><video id="viVid" playsinline webkit-playsinline preload="auto"></video><canvas id="viFoto" hidden></canvas><span class="vi-av" id="viAv" hidden>Este trozo se quita</span></div>
      <div class="vi-m"><button class="vb" data-vi="ini" aria-label="Ir al principio">⏮</button><button class="vb" data-vi="mv" data-d="-1">−1 s</button><button class="vb" data-vi="mv" data-d="-0.1">−0,1</button><button class="vb osc" data-vi="play" id="viPlay">▶︎ Ver</button><button class="vb" data-vi="mv" data-d="0.1">+0,1</button><button class="vb" data-vi="mv" data-d="1">+1 s</button></div>
      <div class="vi-r"><b><em id="viT"></em> de ${T(v.dur, 1)}</b><button class="vb" data-vi="z" data-d="0.5" aria-label="Ver la tira más pequeña">🔍 −</button><button class="vb" data-vi="z" data-d="2" aria-label="Ver la tira más grande">🔍 ＋</button></div>
      <canvas id="viLin" role="slider" aria-label="Línea de tiempo: desliza para mover la raya"></canvas>
      <div class="vi-pes"><button data-vi="pista" data-p="v">🎬 Vídeo</button><button data-vi="pista" data-p="s">🔊 Sonido</button><button data-vi="pista" data-p="m">🎵 Música</button></div><div id="viPan"></div>`;
    const d = P.d = q('#viVid'); P.vuelo = false; P.quiere = null; d.muted = false; d.src = v.url; d.load();
    d.onloadedmetadata = () => { P.vuelo = false; P.quiere = null; buscar(); }; d.onseeked = () => { P.vuelo = false; clearTimeout(P.t); buscar(); };
    d.onpause = () => { if(P.d === d && P.son && !d.seeking && !d.ended) para(); }; d.onended = () => { const v = act(); if(P.son && v){ v.pos = v.dur; para(); tiempo(); } };
    d.onerror = () => { if(P.d === d && d.error) nota('Este vídeo no se puede ver aquí, pero sí cortar'); };
    lineaToques(q('#viLin')); panel(); ponFoto(); minis(v); onda(v); tiempo();
    const bucle = () => { if(!V || P.d !== d) return; if(P.son) paso(v, d); raf = requestAnimationFrame(bucle); }; raf = requestAnimationFrame(bucle);
  }
  function tiempo(){ if(!V) return; const v = act(); if(!v || !q('#viT')) return; q('#viT').textContent = T(v.pos, 1); const x = v.tr.find(x => v.pos < x.b); q('#viAv').hidden = !x || x.ok; dibuja(); }

  /* ---------- Ver el vídeo: la raya manda ---------- */
  const P = { d:null, son:false, lista:false, vuelo:false, quiere:null, arr:false, t:0, dentro:null, ctx:null, g:null, fu:[] };
  function ir(t){ const v = act(); if(!v) return; if(P.son) para(); v.pos = lim(t, 0, v.dur); tiempo(); ponFoto(); buscar(); }
  // Un salto cada vez: mientras el vídeo busca, solo se apunta el último sitio pedido
  function buscar(){
    const v = act(), d = P.d; if(!v || !d || P.vuelo || !d.readyState) return; const t = Math.min(v.pos, Math.max(0, v.dur - .02));
    if(P.son || (P.quiere === t && !P.basto)){ quitaFoto(); return; }
    P.quiere = t; P.basto = P.arr && !!d.fastSeek; P.vuelo = true; clearTimeout(P.t); P.t = setTimeout(() => { P.vuelo = false; if(act() && act().pos !== P.quiere) buscar(); }, 5000);
    try{ if(P.basto) d.fastSeek(t); else d.currentTime = t; }catch(e){ P.vuelo = false; }
  }
  // Mientras el vídeo busca se enseña enseguida la miniatura más cercana
  function ponFoto(){ const v = act(), c = V && q('#viFoto'); if(!c || !v.minis || !v.minis.length) return; const m = v.minis.reduce((a, b) => Math.abs(b.t - v.pos) < Math.abs(a.t - v.pos) ? b : a); if(!m.c) return; c.width = m.c.width; c.height = m.c.height; c.getContext('2d').drawImage(m.c, 0, 0); c.hidden = false; }
  const quitaFoto = () => { const c = V && q('#viFoto'); if(c) c.hidden = true; };
  function botonPlay(){ const b = V && q('#viPlay'); if(b) b.textContent = !P.son ? '▶︎ Ver' : P.lista ? '⏸ Parar' : '⏳ Parar'; }
  function sonidoListo(){ const A = window.AudioContext || window.webkitAudioContext; try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){} if(!P.ctx) P.ctx = new A(); if(P.ctx.state !== 'running') P.ctx.resume().catch(() => {}); return P.ctx; }
  function play(){
    const v = act(), d = P.d; if(!v || !d) return; if(P.son){ para(); buscar(); return; }
    const k = quedan(v); if(k.length && v.pos >= k[k.length - 1].b - .05 && !v.tr.some(x => !x.ok && x.a <= v.pos && v.pos < x.b - .05)) v.pos = k[0].a;
    const i = v.tr.findIndex(x => v.pos < x.b); P.dentro = i >= 0 && !v.tr[i].ok ? v.tr[i] : null;   // si la raya está en un trozo quitado, se ve igualmente
    if(tocado(v)){ const c = sonidoListo(); if(!P.g && v.so.some(x => x.v !== 0 && x.v !== 1)){ try{ const s = c.createMediaElementSource(d); P.g = c.createGain(); s.connect(P.g); P.g.connect(c.destination); }catch(e){ console.warn(e); } } } else if(P.g) sonidoListo();
    P.son = true; P.lista = false; P.ut = null; P.vuelo = false; clearTimeout(P.t); P.quiere = null; P.basto = false; if(Math.abs(d.currentTime - v.pos) > .03 || d.seeking) d.currentTime = v.pos;
    volumen(v, d); botonPlay(); const r = d.play(); r && r.catch(e => { if(P.d === d && P.son && e && e.name !== 'AbortError'){ para(); nota('No se puede reproducir aquí'); } });
  }
  function para(){ if(!P.son) return; P.son = false; musicaPara(); if(P.d) P.d.pause(); P.quiere = null; botonPlay(); }
  function volumen(v, d){ const x = P.dentro ? 1 : volDe(v, v.pos); if(P.g){ d.muted = false; P.g.gain.value = x; } else d.muted = x === 0; }
  function paso(v, d){   // en cada imagen mientras se ve
    if(d.seeking){ musicaPara(); return; } const t = d.currentTime, ya = performance.now();
    if(t !== P.ut){ if(P.ut != null && t > P.ut && !P.lista){ P.lista = true; botonPlay(); } P.ut = t; P.uh = ya; } else if(P.lista && ya - P.uh > 400){ P.lista = false; musicaPara(); botonPlay(); }   // ¿avanza de verdad? (Safari no siempre avisa)
    if(P.lista || Math.abs(t - v.pos) < .5) v.pos = lim(t, 0, v.dur); quitaFoto();
    const x = v.tr.find(x => t < x.b); if(x !== P.dentro) P.dentro = null;
    if(x && !x.ok && x !== P.dentro){ const s = v.tr.find(y => y.ok && y.a >= x.b - .001); if(!s){ v.pos = x.a; para(); tiempo(); return; } musicaPara(); P.ut = null; d.currentTime = s.a + .001; return; }
    volumen(v, d); if(v.mu.length && P.lista && !P.dentro) musicaSigue(v, t); else musicaPara(); tiempo(); sigueRaya(v);
  }
  function musicaPara(){ P.fu.forEach(s => { try{ s.stop(); }catch(e){} }); P.fu = []; P.m0 = null; }
  function musicaSigue(v, t){
    const c = P.ctx; if(!c || c.state !== 'running') return; const pl = tramos(v), r = aRes(pl, t);
    if(P.m0){ if(Math.abs(c.currentTime - P.m0.c - (r - P.m0.r)) < .12) return; musicaPara(); }
    P.m0 = { c:c.currentTime, r };
    musica(v, pl).forEach(({ m, a, b }) => { if(b <= r) return; const s = c.createBufferSource(), g = c.createGain(), en = c.currentTime + Math.max(0, a - r), ya = Math.max(0, r - a), f = m.f ? Math.min(1, (b - a) / 3) : 0, vv = x => m.v * (f ? Math.min(1, x / f, (b - a - x) / f) : 1);
      s.buffer = m.buf; if(m.rep){ s.loop = true; s.loopStart = m.de; s.loopEnd = m.de + m.dur; } s.connect(g); g.connect(c.destination); g.gain.setValueAtTime(Math.max(0, vv(ya)), en); if(f){ if(ya < f) g.gain.linearRampToValueAtTime(m.v, en + f - ya); const z = b - a - f; if(ya < z) g.gain.setValueAtTime(m.v, en + z - ya); g.gain.linearRampToValueAtTime(0, en + b - a - ya); }
      s.start(en, m.de + (m.rep ? ya % m.dur : ya)); s.stop(en + b - a - ya); P.fu.push(s); });
  }

  /* ---------- Línea de tiempo (un solo dibujo) ---------- */
  const MG = 16, FI = { r:26, v:58, s:42, m:36, e:5 }; let dibP = 0;
  const filas = v => { const f = []; v.mu.forEach((m, i) => { const a = m.en, b = finOri(v, m); let k = f.findIndex(z => z.every(([x, y]) => b <= x || a >= y)); if(k < 0){ k = f.length; f.push([]); } f[k].push([a, b]); m.fila = k; }); return Math.max(1, f.length); };
  const finOri = (v, m) => { const pl = tramos(v), t = totalPl(pl), r = aRes(pl, m.en) + (m.rep ? 1e9 : m.dur); return r >= t - .001 ? v.dur : aOri(pl, r); };
  const geo = v => { const W = q('#viLin').clientWidth, pps = (W - 2 * MG) * v.z / v.dur, vis = (W - 2 * MG) / pps; v.off = lim(v.off, 0, Math.max(0, v.dur - vis)); return { W, pps, vis, x:t => MG + (t - v.off) * pps, t:x => (x - MG) / pps + v.off }; };
  function sigueRaya(v){ if(v.z <= 1) return; const g = geo(v); if(v.pos < v.off || v.pos > v.off + g.vis * .92) v.off = v.pos - g.vis * .1; }
  const dibuja = () => { if(!dibP) dibP = requestAnimationFrame(() => { dibP = 0; dibujaYa(); }); };
  function dibujaYa(){
    const v = V && act(), c = V && q('#viLin'); if(!v || !c || !c.clientWidth) return; const nf = filas(v), H = FI.r + FI.v + FI.s + FI.e * 3 + (v.mu.length ? nf * (FI.m + FI.e) : 22 + FI.e), D = Math.min(3, devicePixelRatio || 1), g = geo(v);
    if(c.width !== Math.round(g.W * D) || c.height !== Math.round(H * D)){ c.width = Math.round(g.W * D); c.height = Math.round(H * D); c.style.height = H + 'px'; }
    const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.fillStyle = '#2b2b30'; x.fillRect(0, 0, g.W, H); x.font = '700 11px system-ui,sans-serif'; x.textBaseline = 'middle';
    const caja = (a, b, y, h) => { const X = Math.max(-9, g.x(a)), W = Math.min(g.W + 9, g.x(b)) - X; return [X, y, Math.max(1, W), h]; }, rr = (r, R) => { x.beginPath(); if(x.roundRect) x.roundRect(r[0], r[1], r[2], r[3], Math.min(R, r[2] / 2)); else x.rect(...r); };
    // regla
    const pa = [.1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(p => p * g.pps > 52) || 1200; x.fillStyle = '#c9c9d0'; for(let t = Math.floor(v.off / pa) * pa; t < v.off + g.vis + pa; t += pa){ if(t > v.dur + .001) break; const X = g.x(t); x.fillRect(X, 17, 1, 6); x.textAlign = t < pa / 2 ? 'left' : 'center'; x.fillText(T(t, pa < 1), X, 9); }
    // vídeo
    let y = FI.r; const Yv = y; x.save(); rr(caja(0, v.dur, y, FI.v), 9); x.clip(); x.fillStyle = '#55555c'; x.fillRect(0, y, g.W, FI.v);
    if(v.minis && v.minis.length){ const m0 = v.minis.find(m => m.c), an = m0 ? Math.max(26, FI.v * Math.min(1.5, m0.c.width / m0.c.height)) : 46; for(let i = Math.max(0, Math.floor((g.x(0) * -1) / an)); ; i++){ const X = g.x(0) + i * an; if(X > g.W || X > g.x(v.dur)) break; const t = g.t(X + an / 2), m = v.minis.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a); if(!m.c) continue; const s = Math.max(an / m.c.width, FI.v / m.c.height), w = an / s, h = FI.v / s; x.drawImage(m.c, (m.c.width - w) / 2, (m.c.height - h) / 2, w, h, X, y, an + .5, FI.v); } } x.restore();
    const raya = (r, col) => { x.save(); rr(r, 8); x.clip(); x.fillStyle = 'rgba(70,0,0,.66)'; x.fillRect(...r); x.strokeStyle = 'rgba(255,90,80,.55)'; x.lineWidth = 5; x.beginPath(); for(let k = r[0] - r[3]; k < r[0] + r[2] + 8; k += 15){ x.moveTo(k, r[1] + r[3]); x.lineTo(k + r[3], r[1]); } x.stroke(); x.restore(); };
    v.tr.forEach((t, i) => { const r = caja(t.a, t.b, y, FI.v); if(!t.ok) raya(r); x.lineWidth = 3; x.strokeStyle = pista === 'v' && v.tr.length > 1 && i === v.sel ? '#ffc400' : t.ok ? '#35b566' : '#d8372f'; rr([r[0] + 1.5, r[1] + 1.5, Math.max(1, r[2] - 3), r[3] - 3], 8); x.stroke(); if(v.tr.length > 1 && r[2] > 20){ x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(r[0] + 5, r[1] + 5, 17, 15); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(i + 1, r[0] + 13.5, r[1] + 13); } });
    // sonido del vídeo
    y += FI.v + FI.e; const Ys = y; x.save(); rr(caja(0, v.dur, y, FI.s), 8); x.clip(); x.fillStyle = '#16465c'; x.fillRect(0, y, g.W, FI.s);
    if(v.onda && v.onda.length){ const my = y + FI.s / 2, o = v.onda; for(let X = Math.max(0, g.x(0)); X < Math.min(g.W, g.x(v.dur)); X += 2){ const t = g.t(X), i = Math.floor(t * 50), j = Math.max(i + 1, Math.floor(g.t(X + 2) * 50)); let p = 0; for(let k = i; k < j; k++) p = Math.max(p, o[k] || 0); const vol = volDe(v, t), h = Math.max(1, Math.min(1, p / 255 * vol) * (FI.s - 8)); x.fillStyle = vol ? '#6fd0f5' : '#5d7c89'; x.fillRect(X, my - h / 2, 1.4, h); } }
    v.tr.filter(t => !t.ok).forEach(t => { x.fillStyle = 'rgba(43,43,48,.72)'; x.fillRect(...caja(t.a, t.b, y, FI.s)); }); x.restore();
    if(!v.onda || !v.onda.length){ x.fillStyle = '#cfe9f5'; x.textAlign = 'left'; x.fillText(v.onda ? '🔊 Este vídeo no tiene sonido' : '⏳ Leyendo el sonido…', Math.max(MG + 8, g.x(0) + 8), y + FI.s / 2); }
    else v.so.forEach((t, i) => { const r = caja(t.a, t.b, y, FI.s); if(!t.v) raya(r); x.lineWidth = 2.5; x.strokeStyle = pista === 's' && i === v.sos ? '#ffc400' : t.v ? '#2f8db3' : '#d8372f'; rr([r[0] + 1.5, r[1] + 1.5, Math.max(1, r[2] - 3), r[3] - 3], 7); x.stroke(); if(r[2] > 46 && t.v !== 1){ x.fillStyle = 'rgba(0,0,0,.7)'; x.textAlign = 'left'; const s = t.v ? pc(t.v) : '🔇', w = x.measureText(s).width; x.fillRect(Math.max(r[0], 0) + 5, y + 5, w + 8, 15); x.fillStyle = '#fff'; x.fillText(s, Math.max(r[0], 0) + 9, y + 13); } });
    // audios añadidos
    y += FI.s + FI.e; const Ym = y; if(!v.mu.length){ x.setLineDash([5, 4]); x.strokeStyle = '#77777f'; x.lineWidth = 1.5; rr([MG, y + 1, g.W - 2 * MG, 20], 7); x.stroke(); x.setLineDash([]); x.fillStyle = '#c9c9d0'; x.textAlign = 'left'; x.fillText('🎵 Aquí va la música o el sonido que añadas', MG + 10, y + 11.5); }
    v.mu.forEach((m, i) => { const yy = Ym + m.fila * (FI.m + FI.e), r = caja(m.en, finOri(v, m), yy, FI.m); x.save(); rr(r, 8); x.clip(); x.fillStyle = m.v ? '#6b3f86' : '#55505a'; x.fillRect(...r); const X0 = g.x(m.en), my = yy + FI.m / 2; x.fillStyle = '#e0b9f7'; for(let X = Math.max(0, X0); X < r[0] + r[2]; X += 2){ let t = (X - X0) / g.pps; if(m.rep) t %= m.dur; const p = m.onda[Math.floor((m.de + t) * 50)] || 0, h = Math.max(1, Math.min(1, p / 255 * m.v) * (FI.m - 8)); x.globalAlpha = .55; x.fillRect(X, my - h / 2, 1.4, h); } x.globalAlpha = 1;
      x.fillStyle = '#ffd54a'; x.fillRect(X0, yy, 20, FI.m); x.fillStyle = '#3a2a00'; x.textAlign = 'center'; x.font = '900 13px system-ui'; x.fillText('⇔', X0 + 10, my); x.font = '700 11px system-ui,sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left'; x.shadowColor = '#000'; x.shadowBlur = 3; x.fillText(m.nom, Math.max(X0 + 26, 8), my); x.shadowBlur = 0; x.restore(); x.lineWidth = 2.5; x.strokeStyle = pista === 'm' && i === v.mus ? '#ffc400' : '#9a6bb8'; rr([r[0] + 1, r[1] + 1, Math.max(1, r[2] - 2), r[3] - 2], 7); x.stroke(); });
    // la raya
    const X = g.x(v.pos); x.fillStyle = '#111'; x.fillRect(X - 2.5, 14, 5, H); x.fillStyle = '#fff'; x.fillRect(X - 1.5, 14, 3, H); x.beginPath(); x.arc(X, 14, 11, 0, 7); x.fillStyle = '#e5201c'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke();
    v._y = { Yv, Ys, Ym };
  }
  function lineaToques(c){
    const D = new Map(); let modo = null, x0 = 0, movido = false, pin = null, auto = 0;
    const pt = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const enBorde = X => { cancelAnimationFrame(auto); const v = act(), g = geo(v); if(v.z <= 1) return; const s = X < 26 ? -1 : X > g.W - 26 ? 1 : 0; if(!s) return; const k = () => { if(!modo) return; const v = act(); v.off += s * g.vis * .012; const h = geo(v); if(modo.k === 'raya'){ v.pos = lim(h.t(X), 0, v.dur); tiempo(); ponFoto(); buscar(); } else { modo.m.en = lim(h.t(X) - modo.d, 0, v.dur - .05); dibuja(); } auto = requestAnimationFrame(k); }; auto = requestAnimationFrame(k); };
    c.onpointerdown = e => { if(e.button) return; e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(x){} const v = act(), [X, Y] = pt(e); D.set(e.pointerId, [X, Y]);
      if(D.size === 2){ const [a, b] = [...D.values()], g = geo(v); if(modo && modo.k === 'raya') v.pos = modo.p0; modo = null; P.arr = false; pin = { d:Math.max(20, Math.abs(a[0] - b[0])), z:v.z, t:g.t((a[0] + b[0]) / 2) }; tiempo(); return; }
      if(D.size > 2) return; if(P.son) para(); x0 = X; movido = false; const g = geo(v), m = Y >= v._y.Ym - 2 ? v.mu.findIndex(m => { const y = v._y.Ym + m.fila * (FI.m + FI.e), a = g.x(m.en); return Y >= y - 2 && Y <= y + FI.m + 2 && X >= a - 8 && X <= a + 26; }) : -1;
      if(m >= 0 && Math.abs(X - g.x(v.pos)) > 4){ modo = { k:'mus', m:v.mu[m], d:g.t(X) - v.mu[m].en, antes:foto(v), i:m }; v.mus = m; pista = 'm'; dibuja(); return; }
      modo = { k:'raya', p0:v.pos }; P.arr = true; v.pos = lim(g.t(X), 0, v.dur); tiempo(); ponFoto(); buscar(); };
    c.onpointermove = e => { if(!D.has(e.pointerId)) return; const v = act(), [X, Y] = pt(e); D.set(e.pointerId, [X, Y]); if(pin && D.size >= 2){ const [a, b] = [...D.values()]; zoom(v, pin.z * Math.max(20, Math.abs(a[0] - b[0])) / pin.d, pin.t, (a[0] + b[0]) / 2); return; }
      if(!modo) return; if(Math.abs(X - x0) > 5) movido = true; const g = geo(v); if(modo.k === 'raya'){ v.pos = lim(g.t(X), 0, v.dur); tiempo(); ponFoto(); buscar(); } else if(movido){ let t = lim(g.t(X) - modo.d, 0, v.dur - .05); if(Math.abs(g.x(t) - g.x(v.pos)) < 7) t = v.pos; if(g.x(t) - g.x(0) < 6) t = 0; modo.m.en = t; dibuja(); } enBorde(X); };
    c.onpointerup = c.onpointercancel = e => { if(!D.has(e.pointerId)) return; const [X, Y] = pt(e); D.delete(e.pointerId); cancelAnimationFrame(auto); if(D.size < 2) pin = null; if(!modo) return; const k = modo, v = act(); modo = null; P.arr = false;
      if(k.k === 'mus'){ if(movido){ guardaDes(v, k.antes); } panel(); return; }
      if(!movido){ const p = Y >= v._y.Ym - 3 ? 'm' : Y >= v._y.Ys - 3 ? 's' : Y >= v._y.Yv ? 'v' : pista; if(p === 'm'){ const i = v.mu.findIndex(m => { const y = v._y.Ym + m.fila * (FI.m + FI.e); return Y >= y && Y <= y + FI.m && v.pos >= m.en && v.pos <= finOri(v, m); }); if(i >= 0) v.mus = i; } pista = p; }
      elige(v); buscar(); panel(); };
    c.onwheel = e => { e.preventDefault(); const v = act(), g = geo(v); if(e.ctrlKey || e.metaKey) zoom(v, v.z * Math.exp(-e.deltaY / 200), g.t(pt(e)[0]), pt(e)[0]); else { v.off += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / g.pps; dibuja(); } };
    c.oncontextmenu = e => e.preventDefault(); c.addEventListener('touchstart', e => e.preventDefault(), { passive:false });
  }
  function zoom(v, z, t, X){ const W = q('#viLin').clientWidth; v.z = lim(z, 1, Math.max(1, v.dur * 400 / (W - 2 * MG))); const pps = (W - 2 * MG) * v.z / v.dur; v.off = t - (X - MG) / pps; dibuja(); }
  function elige(v){ const i = v.tr.findIndex(x => v.pos < x.b), j = v.so.findIndex(x => v.pos < x.b); if(i >= 0) v.sel = i; if(j >= 0) v.sos = j; }

  /* ---------- Los botones de cada pista ---------- */
  function panel(){
    const v = act(), k = quedan(v).length, Q = q('#viPan'), y = q('#viC').scrollTop, y2 = Q.scrollTop, mis = Q.dataset.p === pista; Q.dataset.p = pista; V.querySelectorAll('.vi-pes button').forEach(b => b.classList.toggle('on', b.dataset.p === pista));
    if(pista === 'v') Q.innerHTML = `<div class="vi-q"><button class="vb" data-vi="antes">⇤ Quitar lo de antes</button><button class="vb osc" data-vi="cortar">✂️ Cortar aquí</button><button class="vb" data-vi="despues">Quitar lo de después ⇥</button></div>
      ${v.tr.length > 1 ? '<div class="vi-l">' + v.tr.map((x, i) => `<div class="vi-f${x.ok ? '' : ' no'}${i === v.sel ? ' sel' : ''}" data-vi="trozo" data-i="${i}"><span>${i + 1} · ${T(x.a, 1)} → ${T(x.b, 1)}<small>${x.ok ? '✓ Se queda' : '✕ Se quita'} · ${T(x.b - x.a, 1)}</small></span><button class="vb" data-vi="${x.ok ? 'fuera' : 'dentro'}" data-i="${i}" aria-label="${x.ok ? 'Quitar' : 'Volver a poner'} el trozo ${i + 1}">${x.ok ? '🗑 Quitar' : '↩︎ Ponerlo'}</button></div>`).join('') + '</div>' : ''}
      <p class="vi-ay">Desliza el dedo por la tira para poner la raya donde quieras. <b>▶︎ Ver</b> empieza siempre desde la raya. Con 🔍 ＋ o dos dedos, la tira se hace grande para afinar.</p>`;
    else if(pista === 's') Q.innerHTML = v.onda && !v.onda.length ? '<p class="vi-ay">Este vídeo no tiene sonido. En <b>🎵 Música</b> le puedes poner uno.</p>' : `<div class="vi-q d"><button class="vb osc" data-vi="scortar">✂️ Cortar el sonido aquí</button><button class="vb" data-vi="stodo">${mudo(v) ? '🔊 Volver a poner el sonido' : '🔇 Quitar todo el sonido'}</button></div>
      <div class="vi-l">${v.so.map((x, i) => `<div class="vi-f${x.v ? '' : ' no'}${i === v.sos ? ' sel' : ''}" data-vi="strozo" data-i="${i}"><span>${v.so.length > 1 ? i + 1 + ' · ' : ''}${T(x.a, 1)} → ${T(x.b, 1)}<small>${x.v ? '🔊 Se oye' : '🔇 En silencio'}</small></span><button class="vb" data-vi="ssil" data-i="${i}">${x.v ? '🔇 Silencio' : '🔊 Que se oiga'}</button>${i === v.sos ? `<label class="vi-vo">Volumen<input type="range" min="0" max="200" step="5" value="${Math.round(x.v * 100)}" data-vol="s" data-i="${i}"><em>${pc(x.v)}</em></label>` : ''}</div>`).join('')}</div>
      <p class="vi-ay"><b>Para quitar el sonido solo en un tramo:</b> pon la raya donde empieza y pulsa ✂️; ponla donde acaba y pulsa ✂️; en ese tramo, pulsa 🔇. La imagen no se corta.</p>`;
    else Q.innerHTML = `<div class="vi-q d"><button class="vb osc" data-vi="maudio">＋ Añadir música o sonido</button><button class="vb" data-vi="mcortar" ${v.mu.length ? '' : 'disabled'}>✂️ Cortar la música aquí</button></div>
      <div class="vi-l">${v.mu.map((m, i) => `<div class="vi-f${i === v.mus ? ' sel' : ''}${m.v ? '' : ' no'}" data-vi="mtrozo" data-i="${i}"><span>🎵 ${e_(m.nom)}<small>Empieza en ${T(m.en, 1)} · ${m.rep ? 'se repite hasta el final' : 'dura ' + T(m.dur, 1)}</small></span><button class="vb" data-vi="mquita" data-i="${i}">🗑 Quitar</button>${i === v.mus ? `<label class="vi-vo">Volumen<input type="range" min="0" max="200" step="5" value="${Math.round(m.v * 100)}" data-vol="m" data-i="${i}"><em>${pc(m.v)}</em></label><div class="vi-ch"><button class="vb" data-vi="maqui" data-i="${i}">📍 Que empiece en la raya</button><button class="vb${m.rep ? ' on' : ''}" data-vi="mrep" data-i="${i}">🔁 Repetir hasta el final</button><button class="vb${m.f ? ' on' : ''}" data-vi="mfun" data-i="${i}">〰️ Entrar y salir suave</button></div>` : ''}</div>`).join('')}</div>
      <p class="vi-ay">${v.mu.length ? 'Para moverla, arrastra la parte amarilla ⇔ de su barra. Si quieres quitar solo un tramo, córtala con ✂️ y quita ese trozo.' : 'Puedes añadir una canción, una grabación o el sonido de otro vídeo que tengas guardado en el aparato.'}</p>`;
    Q.querySelectorAll('[data-vol]').forEach(r => { let antes = null; r.oninput = () => { const v = act(); antes = antes || foto(v); const o = (r.dataset.vol === 's' ? v.so : v.mu)[+r.dataset.i]; o.v = +r.value / 100; r.nextElementSibling.textContent = pc(o.v); if(r.dataset.vol === 'm') musicaPara(); else if(P.son && !P.g && o.v && o.v !== 1) para(); dibuja(); }; r.onchange = () => { if(antes){ guardaDes(act(), antes); antes = null; panel(); } }; });
    q('#viC').scrollTop = y; Q.scrollTop = mis ? y2 : 0;
    q('#viP').innerHTML = `<div class="vi-qd">Quedará<b>${T(largo(v), 1)}</b>de ${T(v.dur, 1)}</div><button class="vb" data-vi="deshacer" ${v.des.length ? '' : 'disabled'}>↶ Deshacer</button><button class="vb pri" data-vi="guardar" ${k ? '' : 'disabled'}>💾 Guardar</button>`;
    tiempo();
  }
  // Deshacer: se guarda cómo estaban las tres pistas (los audios no se copian, solo se apuntan)
  const foto = v => ({ tr:v.tr.map(x => ({ ...x })), so:v.so.map(x => ({ ...x })), mu:v.mu.map(x => ({ ...x })), sel:v.sel, sos:v.sos, mus:v.mus, p:pista });
  const guardaDes = (v, a) => { v.des.push(a); if(v.des.length > 60) v.des.shift(); };
  const cambia = (v, f) => { if(P.son) para(); const a = foto(v); if(f() === false) return; guardaDes(v, a); panel(); };
  function corta(l, t){ const i = l.findIndex(x => t > x.a + .04 && t < x.b - .04); if(i < 0) return -1; const x = l[i]; l.splice(i, 1, { ...x, b:t }, { ...x, a:t }); return i + 1; }
  const YA = 'Ahí ya hay un corte. Mueve la raya a otro punto';
  async function clic(e){
    const b = e.target.closest('[data-vi]'); if(!b || (e.target.closest('.vi-vo') && b.classList.contains('vi-f'))) return; const k = b.dataset.vi, v = act(), i = +b.dataset.i;
    if(k === 'mas') q('#viIn').click();
    else if(k === 'ver'){ para(); n = i; pintar(); }
    else if(k === 'quita'){ if((v.tr.length > 1 || tocado(v)) && !await pregunta('¿Quitarlo de aquí?', 'Se pierden los cambios que has hecho. El vídeo original sigue en su sitio.', 'Quitar')) return; para(); URL.revokeObjectURL(v.url); L.splice(n, 1); n = Math.max(0, n - 1); pintar(); }
    else if(k === 'play') play();
    else if(k === 'ini') ir(quedan(v).length ? quedan(v)[0].a : 0);
    else if(k === 'mv') ir(Math.round((v.pos + +b.dataset.d) * 1000) / 1000);
    else if(k === 'z'){ const g = geo(v), X = v.pos >= v.off && v.pos <= v.off + g.vis ? g.x(v.pos) : g.W / 2; zoom(v, v.z * +b.dataset.d, g.t(X), X); }
    else if(k === 'pista'){ pista = b.dataset.p; elige(v); panel(); }
    else if(k === 'cortar' || k === 'antes' || k === 'despues'){ if(P.son) para(); const t = v.pos;
      if(k !== 'cortar' && (k === 'antes' ? t < .05 : t > v.dur - .05)){ nota(k === 'antes' ? 'La raya está al principio: antes no hay nada' : 'La raya está al final: después no hay nada'); return; }
      cambia(v, () => { const h = corta(v.tr, t); if(k === 'cortar'){ if(h < 0){ nota(t < .05 || t > v.dur - .05 ? 'Mueve la raya al sitio donde quieres cortar' : YA); return false; } v.sel = h; return true; } v.tr.forEach(x => { if(k === 'antes' ? x.b <= t + .05 : x.a >= t - .05) x.ok = false; }); v.sel = Math.max(0, v.tr.findIndex(x => x.ok)); }); }
    else if(k === 'trozo'){ ir(v.tr[i].a); v.sel = i; panel(); }
    else if(k === 'fuera' || k === 'dentro') cambia(v, () => { v.sel = i; v.tr[i].ok = k === 'dentro'; });
    else if(k === 'scortar') cambia(v, () => { const h = corta(v.so, v.pos); if(h < 0){ nota(v.pos < .05 || v.pos > v.dur - .05 ? 'Mueve la raya al sitio donde quieres cortar' : YA); return false; } v.sos = h; });
    else if(k === 'strozo'){ ir(v.so[i].a); v.sos = i; panel(); }
    else if(k === 'ssil') cambia(v, () => { v.sos = i; v.so[i].v = v.so[i].v ? 0 : 1; });
    else if(k === 'stodo') cambia(v, () => { const m = mudo(v); v.so.forEach(x => { x.v = m ? 1 : 0; }); });
    else if(k === 'maudio') q('#viAu').click();
    else if(k === 'mtrozo'){ v.mus = i; ir(v.mu[i].en); panel(); }
    else if(k === 'mquita') cambia(v, () => { v.mu.splice(i, 1); v.mus = Math.min(v.mus, v.mu.length - 1); });
    else if(k === 'maqui') cambia(v, () => { v.mu[i].en = Math.min(v.pos, v.dur - .05); });
    else if(k === 'mrep' || k === 'mfun') cambia(v, () => { const m = v.mu[i], c = k === 'mrep' ? 'rep' : 'f'; m[c] = !m[c]; });
    else if(k === 'mcortar') cambia(v, () => { const pl = tramos(v), r = aRes(pl, v.pos), en = musica(v, pl), z = en.find(z => z.m === v.mu[v.mus] && r > z.a + .04 && r < z.b - .04) || en.find(z => r > z.a + .04 && r < z.b - .04); if(!z){ nota('Pon la raya encima de la música, donde la quieres cortar'); return false; }
      const m = z.m, d = r - z.a, j = v.mu.indexOf(m), tot = z.b - z.a;   // si se repetía, cada trozo pasa a tener su propio audio ya repetido
      const base = m.rep ? { ...m, buf:repetido(m, tot), de:0, dur:tot, rep:false } : { ...m, dur:Math.min(m.dur, tot) }; if(m.rep) base.onda = picos(base.buf);
      v.mu.splice(j, 1, { ...base, dur:d }, { ...base, de:base.de + d, dur:base.dur - d, en:v.pos }); v.mus = j + 1; });
    else if(k === 'deshacer'){ para(); const a = v.des.pop(); Object.assign(v, { tr:a.tr, so:a.so, mu:a.mu, sel:a.sel, sos:a.sos, mus:a.mus }); pista = a.p; panel(); }
    else if(k === 'guardar') guardar(v);
  }

  /* ---------- Miniaturas y ondas ---------- */
  async function minis(v){
    if(v.minis) { dibuja(); return; } v.minis = []; const k = lim(Math.round(v.dur * 1.5), 10, 40), mete = (t, fu, w, h, rot) => { const g = rot % 180, W = g ? h : w, H = g ? w : h, s = Math.min(1, 300 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W * s)); c.height = Math.max(2, Math.round(H * s)); const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); x.drawImage(fu, -w * s / 2, -h * s / 2, w * s, h * s); v.minis.push({ t, c }); if(act() === v){ dibuja(); if(v.minis.length === 1 && P.vuelo) ponFoto(); } };
    try{   // con el motor: solo fotogramas clave, sin molestar al vídeo que se está viendo
      const I = await mirar(v), m = await motor(); if(!I.deco || typeof VideoDecoder === 'undefined') throw 0; const sk = new m.EncodedPacketSink(I.vt), hechas = new Set(); const libre = async () => { while(act() === v && V && (P.vuelo || P.son)) await new Promise(r => setTimeout(r, 200)); }; let sale = null, mal = null; const dec = new VideoDecoder({ output:f => { sale = f; }, error:e => { mal = e; } }); dec.configure(I.cfg);
      for(let i = 0; i < k && L.includes(v); i++){ const p = await sk.getKeyPacket(Math.max(I.ini, v.dur * (i + .5) / k), { verifyKeyPackets:true }); if(!p || hechas.has(p.timestamp)) continue; hechas.add(p.timestamp); await libre(); dec.decode(p.toEncodedVideoChunk()); await dec.flush(); if(mal) throw mal; if(sale){ mete(p.timestamp, sale, sale.displayWidth, sale.displayHeight, I.rot); sale.close(); sale = null; } await new Promise(r => setTimeout(r)); }
      dec.close();
      if(v.minis.length < 8 && v.dur < 120 && I.w * I.h < 2.6e6){ const ss = new m.VideoSampleSink(I.vt);   // vídeos con pocos fotogramas clave (los de WhatsApp, por ejemplo): se sacan más, aunque cueste un poco
        for(let i = 0; i < 12 && L.includes(v); i++){ const t = v.dur * (i + .5) / 12; if(v.minis.some(x => Math.abs(x.t - t) < v.dur / 30)) continue; await libre(); const f = await ss.getSample(Math.max(I.ini, t)); if(!f) continue; const c = document.createElement('canvas'); c.width = f.displayWidth; c.height = f.displayHeight; f.draw(c.getContext('2d'), 0, 0, f.displayWidth, f.displayHeight); mete(f.timestamp, c, f.displayWidth, f.displayHeight, 0); f.close(); await new Promise(r => setTimeout(r)); } }
      if(v.minis.length) return;
    }catch(e){ if(e) console.warn('miniaturas', e); }
    const d = document.createElement('video'); d.muted = true; d.playsInline = true; d.preload = 'auto'; d.src = v.url; d.load();
    for(let i = 0; i < Math.min(k, 14) && L.includes(v); i++){ const t = v.dur * (i + .5) / Math.min(k, 14); await new Promise(ok => { const z = setTimeout(ok, 2500); d.onseeked = () => { clearTimeout(z); ok(); }; d.currentTime = t; }); if(d.videoWidth && d.readyState > 1) try{ mete(t, d, d.videoWidth, d.videoHeight, 0); }catch(e){} }
    d.removeAttribute('src'); d.load();
  }
  // picos cada 20 ms, de 0 a 255
  const picosDe = (cs, r, o, i0) => { const p = r / 50, N = Math.ceil(cs[0].length / p); for(let i = 0; i < N; i++){ let m = 0; for(const c of cs){ const z = Math.min(c.length, Math.floor((i + 1) * p)); for(let j = Math.floor(i * p); j < z; j += 3){ const a = c[j] < 0 ? -c[j] : c[j]; if(a > m) m = a; } } o[i0 + i] = Math.min(255, Math.max(o[i0 + i] || 0, m * 255)); } return o; };
  const canales = b => Array.from({ length:Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
  const picos = b => picosDe(canales(b), b.sampleRate, new Uint8Array(Math.ceil(b.duration * 50) + 2), 0);
  async function onda(v){
    if(v.onda || v.leyendo) return; v.leyendo = true; const fin = o => { v.leyendo = false; v.onda = o; if(V && act() === v){ dibuja(); if(pista === 's') panel(); } };
    try{ const I = await mirar(v); if(!I.at || !I.ac) return fin([]); const o = new Uint8Array(Math.ceil(v.dur * 50) + 60);
      for(let t = 0; t < v.dur && L.includes(v); t += 20){ const s = await sonidoDe(I, t, Math.min(v.dur, t + 20)); picosDe(s.c, s.r, o, Math.round(t * 50)); if(!v.onda) v.onda = o; if(V && act() === v) dibuja(); await new Promise(r => setTimeout(r)); } fin(o);
    }catch(e){ console.warn('onda', e); fin(v.onda || new Uint8Array(1)); }
  }
  // El sonido del vídeo entre a y b, en crudo: { r, c:[izquierda, derecha] }
  async function sonidoDe(I, a, b){
    const m = await motor(), r = await I.at.getSampleRate(), ch = Math.min(2, await I.at.getNumberOfChannels()), N = Math.max(1, Math.round((b - a) * r)), c = Array.from({ length:ch }, () => new Float32Array(N));
    if(!Video._sinDeco && (typeof AudioDecoder !== 'undefined' || /^pcm/.test(I.ac)) && await I.at.canDecode().catch(() => false)){
      for await(const s of new m.AudioSampleSink(I.at).samples(a, b)){ try{ const i = Math.round((s.timestamp - a) * r), nf = s.numberOfFrames, tmp = new Float32Array(nf); for(let k = 0; k < ch; k++){ s.copyTo(tmp, { planeIndex:k, format:'f32-planar' }); const d = Math.max(0, -i), h = Math.min(nf, N - i); if(h > d) c[k].set(tmp.subarray(d, h), i + d); } } finally{ s.close(); } }
      return { r, c };
    }
    // sin ese decodificador (iPhone con iOS anterior al 26): se hace un audio pequeño con ese tramo y lo abre el propio navegador
    const sk = new m.EncodedPacketSink(I.at), p0 = await sk.getPacket(Math.max(0, a - .15)) || await sk.getFirstPacket(); if(!p0) return { r, c }; const web = /opus|vorbis/.test(I.ac), tg = new m.BufferTarget(), out = new m.Output({ format:web ? new m.WebMOutputFormat() : new m.Mp4OutputFormat({ fastStart:'in-memory' }), target:tg }), so = new m.EncodedAudioPacketSource(I.ac); out.addAudioTrack(so); await out.start(); const cfg = await I.at.getDecoderConfig(); let pri = true, fin = p0.timestamp;
    for await(const p of sk.packets(p0)){ if(p.timestamp >= b + .05) break; await so.add(p.clone({ timestamp:p.timestamp - p0.timestamp }), pri ? { decoderConfig:cfg } : undefined); pri = false; fin = p.timestamp + p.duration; } so.close(); await out.finalize();
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, buf = await new O(ch, 8, r).decodeAudioData(tg.buffer); let falta = fin - p0.timestamp - buf.duration; falta = falta > .005 && falta < .12 ? falta : 0;   // algunos navegadores se comen el arranque del AAC
    const i0 = Math.round((a - p0.timestamp - falta) * r); for(let k = 0; k < ch; k++){ const s = buf.getChannelData(Math.min(k, buf.numberOfChannels - 1)), d = Math.max(0, -i0); c[k].set(s.subarray(i0 + d, Math.max(i0 + d, Math.min(s.length, i0 + N))), d); } return { r, c };
  }

  /* ---------- Audios añadidos ---------- */
  async function ponerAudio(fs){
    const v = act(); if(!fs.length || !v) return; para(); const h = hoja('<h3>⏳ Leyendo el sonido…</h3>'), c = sonidoListo(); let mal = 0, puestos = 0;
    for(const f of fs){ let buf = null; try{ if(f.size < 150e6) buf = await c.decodeAudioData(await f.arrayBuffer()); }catch(e){}
      if(!buf) try{ buf = await audioDeVideo(f, c); }catch(e){ console.warn(e); }
      if(!V) return; if(!buf || buf.duration < .05){ mal++; continue; }
      if(!puestos) guardaDes(v, foto(v)); puestos++; v.mu.push({ nom:f.name.replace(/\.[^.]+$/, ''), buf, onda:picos(buf), de:0, dur:buf.duration, en:v.pos > v.dur - .1 ? 0 : v.pos, v:1, f:false, rep:false }); v.mus = v.mu.length - 1; }
    h.remove(); pista = 'm'; panel(); if(mal) await aviso('No se puede abrir', mal === fs.length ? 'Ese archivo no tiene un sonido que este navegador sepa leer. Prueba con un mp3 o un m4a.' : 'Alguno de los archivos no se ha podido leer.');
    if(puestos && V && v.onda && v.onda.length && !mudo(v)){ const s = await pregunta('¿Y el sonido del vídeo?', 'Puedes oír solo lo que has añadido, o las dos cosas a la vez.', '🔇 Solo lo nuevo', '🔊 Los dos'); if(s && V){ v.so.forEach(x => { x.v = 0; }); panel(); } }
  }
  async function audioDeVideo(f, c){ const m = await motor(), inp = new m.Input({ formats:[m.MP4, m.QTFF, m.WEBM, m.MATROSKA, m.MPEG_TS], source:new m.BlobSource(f) }), at = (await inp.getAudioTracks())[0]; if(!at) return null; const I = { at, ac:await at.getCodec() }, dur = await at.computeDuration(), s = await sonidoDe(I, 0, dur), b = c.createBuffer(s.c.length, s.c[0].length, s.r); s.c.forEach((x, i) => b.copyToChannel(x, i)); return b; }
  function repetido(m, t){ const b = m.buf, r = b.sampleRate, N = Math.round(t * r), o = P.ctx.createBuffer(b.numberOfChannels, Math.max(1, N), r), i0 = Math.round(m.de * r), k = Math.max(1, Math.round(m.dur * r)); for(let c = 0; c < b.numberOfChannels; c++){ const s = b.getChannelData(c).subarray(i0, i0 + k), d = o.getChannelData(c); for(let i = 0; i < N; i += s.length) d.set(s.subarray(0, Math.min(s.length, N - i)), i); } return o; }
  // Mezcla final por tramos de 10 s: sonido del vídeo (con sus volúmenes) + audios añadidos. pl = trozos del vídeo nuevo
  async function* mezcla(v, I, pl, alto){
    const r0 = I.at && I.ac ? await I.at.getSampleRate() : 48000, R = [32000, 44100, 48000].includes(r0) ? r0 : 48000, tot = totalPl(pl), O = window.OfflineAudioContext || window.webkitOfflineAudioContext, mu = [];
    for(const { m, a, b } of musica(v, pl)){ if(!m.v) continue; const len = m.rep ? m.dur : b - a, c = new O(2, Math.max(1, Math.ceil(len * R)), R), s = c.createBufferSource(); s.buffer = m.buf; s.connect(c.destination); s.start(0, m.de, len); const x = await c.startRendering(); mu.push({ m, a:Math.round(a * R), b:Math.round(b * R), c:[x.getChannelData(0), x.getChannelData(1)] }); alto(); }
    const N = Math.round(tot * R), T0 = 10 * R, ra = Math.round(.006 * R);
    for(let i = 0; i < N; i += T0){ alto(); const z = Math.min(N, i + T0), o = [new Float32Array(z - i), new Float32Array(z - i)];
      if(I.at && I.ac) for(const p of pl) for(const s of v.so){ if(!s.v) continue; const a = Math.max(p.a, s.a, p.a + i / R - p.en), b = Math.min(p.b, s.b, p.a + z / R - p.en); if(b - a < .0005) continue;
        let q = await sonidoDe(I, a, b); if(q.r !== R){ const c = new O(q.c.length, Math.max(1, Math.round((b - a) * R)), R), k = c.createBuffer(q.c.length, q.c[0].length, q.r), f = c.createBufferSource(); q.c.forEach((x, j) => k.copyToChannel(x, j)); f.buffer = k; f.connect(c.destination); f.start(); const y = await c.startRendering(); q = { c:canales(y) }; }
        const d = Math.round((p.en + a - p.a) * R) - i, ini = a === Math.max(p.a, s.a) && a > 0, fin = b === Math.min(p.b, s.b); for(let k = 0; k < 2; k++){ const x = q.c[Math.min(k, q.c.length - 1)], y = o[k], n1 = Math.min(x.length, y.length - d); for(let j = Math.max(0, -d); j < n1; j++){ let g = s.v; if(ini && j < ra) g *= j / ra; if(fin && x.length - j < ra) g *= (x.length - j) / ra; y[d + j] += x[j] * g; } } }
      for(const m of mu){ const a = Math.max(i, m.a), b = Math.min(z, m.b), len = m.b - m.a, f = m.m.f ? Math.min(R, len / 3) : ra; for(let k = 0; k < 2; k++){ const x = m.c[k], y = o[k]; for(let j = a; j < b; j++){ const t = j - m.a; y[j - i] += (x[m.m.rep ? t % x.length : t] || 0) * m.m.v * Math.min(1, t / f, (len - t) / f); } } }
      for(const y of o) for(let j = 0; j < y.length; j++){ const x = y[j]; if(x > .9) y[j] = .9 + .1 * Math.tanh((x - .9) * 5); else if(x < -.9) y[j] = -.9 + .1 * Math.tanh((x + .9) * 5); }   // si se pasa de fuerte, se redondea en vez de chirriar
      yield { R, t:i / R, c:o }; }
  }

  /* ---------- Guardar ---------- */
  const FORM = { mp4:'MP4', mov:'MOV', webm:'WebM', mkv:'MKV' };
  const mirar = v => v.infP || (v.infP = mira_(v).catch(e => { v.infP = null; throw e; }));
  async function mira_(v){
    const m = await motor(), inp = new m.Input({ formats:[m.MP4, m.QTFF, m.WEBM, m.MATROSKA, m.MPEG_TS], source:new m.BlobSource(v.f) });
    const fo = await inp.getFormat(), nf = fo === m.QTFF ? 'mov' : fo === m.MP4 ? 'mp4' : fo === m.WEBM ? 'webm' : fo === m.MATROSKA ? 'mkv' : '';
    const vt = (await inp.getVideoTracks())[0], at = (await inp.getAudioTracks())[0]; if(!vt || !await vt.getCodec()) throw new Error('sin imagen');
    const [cod, w, h, rot, deco, hdr] = [await vt.getCodec(), await vt.getCodedWidth(), await vt.getCodedHeight(), await vt.getRotation(), typeof VideoEncoder !== 'undefined' && await vt.canDecode().catch(() => false), await vt.hasHighDynamicRange().catch(() => false)];
    const cfg = await vt.getDecoderConfig(), kb = await vt.computePacketStats(120).catch(() => null);
    return { inp, nf, vt, at, ac:at ? await at.getCodec() : null, cod, w, h, rot, deco, hdr, cfg, ini:await inp.getFirstTimestamp([vt]), rate:kb && kb.averageBitrate || v.f.size * 8 / v.dur };
  }
  async function guardar(v){
    para(); const esp = hoja('<h3>⏳ Mirando el vídeo…</h3>'); let I; try{ I = await mirar(v); }catch(e){ console.error(e); esp.remove(); if(V) await aviso('No se puede guardar', 'Este vídeo se puede ver, pero su formato no se puede cortar aquí.'); return; }
    esp.remove(); if(!V) return;
    const o = { f:I.nf || 'mp4', m:I.deco && !I.hdr ? 'exacto' : 'rapido' }, tr = tramos(v), nom = v.nom + ' cortado';
    const ff = I.nf && I.nf !== 'mp4' ? [[I.nf, 'Como estaba: ' + FORM[I.nf], 'El mismo formato que tu vídeo'], ['mp4', 'MP4', 'El que se abre en todas partes']] : I.nf ? [['mp4', 'MP4', 'El mismo formato que tu vídeo']] : [['mp4', 'MP4', 'El formato de tu vídeo solo se puede leer: se guarda en MP4']];
    const d = hoja(''), pinta = () => { const x = d.querySelector('input'); const nn = x ? x.value : nom; d.firstChild.innerHTML = `<h3>💾 Guardar el vídeo</h3><p>Quedará de ${T(largo(v), 1)}${mudo(v) && !v.mu.length && I.ac ? ', sin sonido' : v.mu.length ? ', con ' + (mudo(v) || !I.ac ? 'el sonido nuevo' : 'su sonido y el nuevo') : ''}.</p><b>Nombre</b><input value="${e_(nn)}" maxlength="80" autocomplete="off">
      <b>Formato</b><div class="vi-o">${ff.map(([k, a, c]) => `<button data-f="${k}" class="${o.f === k ? 'on' : ''}">${a}<small>${c}</small></button>`).join('')}</div>
      <b>Corte</b><div class="vi-o"><button data-m="exacto" class="${o.m === 'exacto' ? 'on' : ''}" ${I.deco ? '' : 'disabled'}>🎯 Exacto<small>${I.deco ? 'Corta justo donde has marcado. Tarda más.' + (I.hdr ? ' Tu vídeo es HDR: los colores pueden cambiar un poco.' : '') : 'Este navegador no puede. Prueba con el iPhone al día, o con Chrome en el ordenador.'}</small></button><button data-m="rapido" class="${o.m === 'rapido' ? 'on' : ''}">⚡ Rápido<small>Muy rápido y sin perder calidad. El principio de cada trozo se puede mover un poco (normalmente, un segundo o menos).</small></button></div>
      <div class="vi-dos"><button class="vb" data-no>Cancelar</button><button class="vb pri" data-ok>Preparar</button></div>`; };
    pinta(); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; const s = b.dataset; if(s.f){ o.f = s.f; pinta(); } else if(s.m){ o.m = s.m; pinta(); } else if('no' in s) d.remove(); else { o.n = d.querySelector('input').value.replace(/[\\/:*?"<>|#%&]/g, ' ').trim() || 'Video'; d.remove(); hacer(v, I, tr, o); } };
  }
  async function hacer(v, I, tr, o){
    const w = trabajo = { parar:false }, d = hoja('<h3>🎬 Preparando el vídeo…</h3><p id="viPr">0 %</p><div class="vi-ba"><i></i></div><p style="font-size:13.5px">No cierres la app ni bloquees el móvil hasta que acabe.</p><button class="vb" data-parar>Cancelar</button>');
    d.querySelector('[data-parar]').onclick = () => { w.parar = true; }; let luz = null; try{ luz = await navigator.wakeLock.request('screen'); }catch(e){}
    let u = 0; const prog = p => { if(Date.now() - u < 120) return; u = Date.now(); p = Math.min(.99, p); d.querySelector('i').style.width = p * 100 + '%'; d.querySelector('#viPr').textContent = Math.round(p * 100) + ' %'; };
    let r = null, fallo = null; try{ r = await cortar(v, I, tr, o, w, prog); }catch(e){ if(!w.parar){ fallo = e; console.warn('Video:', e); } }
    try{ luz && luz.release(); }catch(e){} trabajo = null; d.remove(); if(!V) return;
    if(w.parar){ toast('Cancelado. Tus cortes siguen aquí', null, null, 2600); return; }
    if(fallo){ if(o.m === 'exacto' && fallo.message !== 'audio'){ if(await pregunta('No ha salido con el corte exacto', 'Este aparato no ha podido volver a grabar la imagen' + (o.f === 'webm' || o.f === 'mkv' ? ' en ' + FORM[o.f] : '') + '. ¿Lo hago con el corte rápido? No pierde calidad, pero el principio de cada trozo se puede mover un poco.', '⚡ Con el rápido') && V) hacer(v, I, tr, { ...o, m:'rapido' }); } else await aviso('No se ha podido guardar', fallo.message === 'audio' ? 'El sonido no cabe en ese formato. Prueba con el otro formato.' : 'Algo ha fallado al preparar el vídeo. Prueba con el otro formato o con un vídeo más corto.'); return; }
    const url = URL.createObjectURL(r.blob), nom = o.n + '.' + (o.f === I.nf && v.ext && !(o.f === 'mov' && !/^(mov|qt)$/i.test(v.ext)) && !(o.f === 'mp4' && !/^(mp4|m4v)$/i.test(v.ext)) ? v.ext.toLowerCase() : o.f);
    const h = hoja(`<h3>✅ Vídeo listo</h3><video src="${url}#t=0.001" controls playsinline></video><p>«${e_(nom)}» · ${T(r.dur, 1)} · ${mb(r.blob.size)}${r.copia ? '<br>Sin volver a grabar la imagen: misma calidad.' : ''}</p>${movil() ? '<p style="font-size:14px">Al pulsar Guardar, elige «Guardar vídeo» (va a Fotos) o «Guardar en Archivos».</p>' : ''}<div class="vi-dos"><button class="vb" data-no>Cerrar</button><button class="vb pri" data-ok>💾 Guardar</button></div>`);
    Video._ultimo = { blob:r.blob, nom, dur:r.dur, copia:r.copia };
    h.onclick = e => { const b = e.target.closest('button'); if(!b) return; if('ok' in b.dataset) sacar(r.blob, nom); else { h.remove(); URL.revokeObjectURL(url); } };
  }
  function sacar(blob, nom){
    const baja = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('💾 «' + nom + '» guardado (mira en Descargas)', null, null, 4000); };
    if(movil() && navigator.share && navigator.canShare){ const f = new File([blob], nom, { type:blob.type }); let si = false; try{ si = navigator.canShare({ files:[f] }); }catch(e){} if(si){ navigator.share({ files:[f] }).catch(e => { if(e && e.name !== 'AbortError') baja(); }); return; } }
    baja();
  }

  /* ---------- El corte ---------- */
  async function cortar(v, I, tr, o, w, prog){
    const m = await motor(), alto = () => { if(w.parar) throw new Error('parado'); }, ps = new m.EncodedPacketSink(I.vt), op = {};
    const cabe = !(o.f === 'mp4' || o.f === 'mov') || /^(avc|hevc)$/.test(I.cod);   // un MP4 con imagen de tipo web (VP9…) no se vería en todas partes: se vuelve a grabar
    let copia = o.m === 'rapido' && (cabe || !I.deco);
    // dónde empieza de verdad cada trozo si se copia sin volver a grabar
    const planes = []; for(const t of tr){ let k = await ps.getKeyPacket(Math.max(I.ini, t.a), { verifyKeyPackets:true }) || await ps.getFirstKeyPacket(); if(!k) break; const s = await ps.getNextKeyPacket(k, { verifyKeyPackets:true }); let c = k; if(s && s.timestamp < t.b - .1 && s.timestamp - t.a < t.a - k.timestamp) c = s; planes.push({ k:c, a:Math.max(t.a <= .001 ? I.ini : 0, c.timestamp), b:t.b, dif:Math.abs(c.timestamp - Math.max(I.ini, t.a)) }); alto(); }
    if(!copia && cabe && planes.length === tr.length && planes.every(p => p.dif < .021)) copia = true;   // los trozos ya empiezan en un fotograma clave: no hace falta volver a grabar
    if(copia && planes.length !== tr.length) throw new Error('sin fotogramas clave');
    const fm = { mp4:() => new m.Mp4OutputFormat({ fastStart:false }), mov:() => new m.MovOutputFormat({ fastStart:false }), webm:() => new m.WebMOutputFormat(), mkv:() => new m.MkvOutputFormat() }[o.f](), tipo = { mp4:'video/mp4', mov:'video/quicktime', webm:'video/webm', mkv:'video/x-matroska' }[o.f];
    // lo que sale se va guardando a trozos (así caben vídeos más largos que con un solo bloque de memoria)
    const partes = [], arreglos = []; let fin = 0;
    const out = new m.Output({ format:fm, target:new m.StreamTarget(new WritableStream({ write(c){ if(c.position === fin){ partes.push({ p:fin, n:c.data.length, b:new Blob([c.data]) }); fin += c.data.length; } else if(c.position > fin){ partes.push({ p:fin, n:c.position - fin, b:new Blob([new Uint8Array(c.position - fin)]) }, { p:c.position, n:c.data.length, b:new Blob([c.data]) }); fin = c.position + c.data.length; } else arreglos.push({ p:c.position, d:c.data.slice() }); } }), { chunked:true, chunkSize:4 << 20 }) });
    // imagen
    let vs; const vcs = fm.getSupportedVideoCodecs();
    if(copia){ if(!vcs.includes(I.cod)) throw new Error('imagen'); vs = new m.EncodedVideoPacketSource(I.cod); }
    else { const rate = Math.round(Math.min(60e6, Math.max(1.2e6, I.rate * 1.2))), w2 = I.w & ~1, h2 = I.h & ~1; let c = null, esc = null;
      for(const s of [1, 1920 / Math.max(I.w, I.h)]){ if(s >= 1 && esc !== null) break; esc = s; for(const x of (o.f === 'mp4' || o.f === 'mov' ? [...new Set([I.cod === 'hevc' ? 'hevc' : 'avc', 'avc', 'hevc', 'vp9'])] : [...new Set([I.cod, 'vp9', 'vp8', 'avc'])])) if(vcs.includes(x) && await m.canEncodeVideo(x, { width:Math.round(w2 * s / 2) * 2, height:Math.round(h2 * s / 2) * 2, bitrate:rate }).catch(() => false)){ c = x; break; } if(c) break; }
      if(!c) throw new Error('no se puede grabar'); const an = Math.round(w2 * esc / 2) * 2, al = Math.round(h2 * esc / 2) * 2;
      vs = new m.VideoSampleSource({ codec:c, bitrate:rate, keyFrameInterval:2, ...(an !== I.w || al !== I.h ? { transform:{ width:I.rot % 180 ? al : an, height:I.rot % 180 ? an : al, fit:'fill' } } : {}) }); op.gira = an === I.w && al === I.h; }
    out.addVideoTrack(vs, copia || op.gira ? { rotation:I.rot } : {});
    // sonido: se copia tal cual si no se ha tocado; si no, se mezcla. Si el navegador no sabe grabar AAC, se usa el de video-aac.js
    let as = null, conv = false; const mez = tocado(v), hay = v.mu.some(x => x.v) || (I.at && I.ac && !mudo(v)), acs = fm.getSupportedAudioCodecs(), mp = o.f === 'mp4' || o.f === 'mov';
    if(hay){ if(!mez && acs.includes(I.ac) && !(mp && !/^(aac|mp3|pcm)/.test(I.ac))) as = new m.EncodedAudioPacketSource(I.ac);
      else { let c = null; if(mp && (Video._sinAac || !await m.canEncodeAudio('aac', { numberOfChannels:2, sampleRate:48000, bitrate:160000 }).catch(() => false))) m.registerAacEncoder(); for(const x of mp ? ['aac'] : ['opus', 'vorbis', 'aac', 'pcm-s16']) if(acs.includes(x) && await m.canEncodeAudio(x, { numberOfChannels:2, sampleRate:48000, bitrate:160000 }).catch(() => false)){ c = x; break; } if(!c) throw new Error('audio'); as = new m.AudioSampleSource({ codec:c, bitrate:160000 }); conv = true; }
      out.addAudioTrack(as); }
    await out.start();
    let total = 0; const tot = tr.reduce((s, t) => s + t.b - t.a, 0);
    try{
      // 1.º dónde cae cada trozo en el vídeo nuevo
      const pl = []; let t0 = 0;
      for(let i = 0; i < tr.length; i++){
        if(!copia){ const a = Math.max(I.ini, tr[i].a), b = tr[i].b; pl.push({ a, b, en:t0 }); t0 += b - a; continue; }
        const p = planes[i]; let ult = p.k, cola = [], max = p.a, k = 0;   // último paquete que hace falta (los fotogramas pueden venir desordenados)
        for await(const x of ps.packets(p.k, undefined, { metadataOnly:true })){ alto(); if(x.timestamp < p.b - .001){ ult = x; k = 0; } else if(++k > 20) break; }
        for await(const x of ps.packets(p.k, undefined, { metadataOnly:true })){ if(x.timestamp >= p.a) max = Math.max(max, x.timestamp + x.duration); if(x.sequenceNumber >= ult.sequenceNumber) break; }
        pl.push({ a:p.a, b:max, en:t0, k:p.k, ult }); t0 += max - p.a;
      }
      total = t0;
      const imagen = async () => { let pri = true;
        for(const p of pl){
          if(copia){ for await(const x of ps.packets(p.k)){ alto(); if(x.timestamp >= p.a - 1e-6){ await vs.add(x.clone({ timestamp:x.timestamp - p.a + p.en }), pri ? { decoderConfig:I.cfg } : undefined); pri = false; prog((x.timestamp - p.a + p.en) / tot); } if(x.sequenceNumber >= p.ult.sequenceNumber) break; } }
          else { let k = true, ulti = -1; for await(const s of new m.VideoSampleSink(I.vt).samples(p.a, p.b)){ try{ alto(); const a = Math.max(p.a, s.timestamp), b = Math.min(p.b, s.timestamp + (s.duration || 1 / 30)); if(b - a > .0005 && a - p.a + p.en > ulti){ ulti = a - p.a + p.en; s.setTimestamp(ulti); s.setDuration(b - a); await vs.add(s, { keyFrame:k }); k = false; prog(ulti / tot); } } finally{ s.close(); } } } }
        vs.close(); };
      const sonido = async () => { if(!as) return;
        if(conv){ for await(const z of mezcla(v, I, pl, alto)){ const nf = z.c[0].length, d = new Float32Array(nf * 2); d.set(z.c[0]); d.set(z.c[1], nf); const s = new m.AudioSample({ data:d, format:'f32-planar', numberOfChannels:2, sampleRate:z.R, timestamp:z.t }); await as.add(s); s.close(); } as.close(); return; }
        let pri = true, fina = 0; const cfg = await I.at.getDecoderConfig(), sk = new m.EncodedPacketSink(I.at);
        for(const p of pl){
          const p0 = await sk.getPacket(p.a) || await sk.getFirstPacket(); if(!p0) continue;
          for await(const x of sk.packets(p0)){ alto(); const c = x.timestamp + x.duration / 2; if(c < p.a) continue; if(c >= p.b) break; const t = Math.max(fina, x.timestamp - p.a + p.en); fina = t + x.duration * .98; await as.add(x.clone({ timestamp:t }), pri ? { decoderConfig:cfg } : undefined); pri = false; } }
        as.close(); };
      await Promise.all([imagen(), sonido()]); await out.finalize();
    }catch(e){ try{ await out.cancel(); }catch(x){} throw e; }
    // se colocan los arreglos (tamaños que el formato apunta al final) y se junta todo
    for(const r of arreglos){ let i = 0; while(i < partes.length){ const p = partes[i], a = Math.max(r.p, p.p), b = Math.min(r.p + r.d.length, p.p + p.n); if(a < b){ p.b = new Blob([p.b.slice(0, a - p.p), r.d.slice(a - r.p, b - r.p), p.b.slice(b - p.p)]); } i++; } }
    return { blob:new Blob(partes.map(p => p.b), { type:tipo }), dur:total, copia };
  }
  return { abrir, cerrar, poner, ponerAudio, _v:act, _P:P, _ocupado:() => !!trabajo, get abierto(){ return !!V; } };
})();
