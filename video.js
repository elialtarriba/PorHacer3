/* PorHacer3 · V20.25 · VIDEO (módulo independiente: este archivo y su motor, video-motor.js)
   Eliges uno o varios vídeos, los cortas por delante, por detrás o por el medio, y guardas el resultado en MP4 o en el formato que ya tenía.
   · Todo se hace dentro del aparato: el vídeo no se envía a ningún sitio y el original no se toca.
   · Exacto: corta en el fotograma que marcas (la imagen se vuelve a grabar; el sonido se copia tal cual).
   · Rápido: no vuelve a grabar nada (calidad intacta), pero cada trozo empieza en el «fotograma clave» más cercano. Si con el corte
     exacto no hace falta volver a grabar (por ejemplo, solo quitas el final), se usa solo el rápido. */
const Video = (() => {
  const L = [];                 // vídeos abiertos: { f, nom, url, dur, tr:[{a,b,ok}], sel, des:[], minis:[] }
  let n = 0, V = null, M = null, trabajo = null, soloQueda = false, pop = null, tecla = null, raf = 0;
  const q = (s, r) => (r || V).querySelector(s);
  const e_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const T = (t, d) => { t = Math.max(0, t); const x = d ? Math.floor(t * 10 + .001) : Math.round(t) * 10, s = Math.floor(x / 10), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') + (d ? ',' + x % 10 : ''); };
  const mb = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const act = () => L[n], quedan = v => v.tr.filter(x => x.ok), largo = v => quedan(v).reduce((s, x) => s + x.b - x.a, 0);
  const motor = async () => M || (M = await import('./video-motor.js?v=220'));

  const CSS = `#viV{position:fixed;inset:0;z-index:380;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 8px) 0 0;opacity:0;transition:opacity .2s}#viV.vi-si{opacity:1}#viV *{box-sizing:border-box}
#viV .vi-top{display:flex;align-items:center;gap:10px;padding:0 12px 8px;flex:none}#viV h2{flex:1;margin:0;font-size:22px;font-weight:900;color:var(--dark,#333)}
#viV .vi-c{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 14px;width:100%;max-width:900px;margin:0 auto}
#viV button{font-family:inherit}#viV .vb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:6px 8px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:14.5px;font-weight:800;line-height:1.15;text-align:center;box-shadow:0 3px 0 rgba(0,0,0,.12)}#viV .vb:active{transform:translateY(3px);box-shadow:none;filter:brightness(.92)}#viV .vb:disabled{opacity:.4}
#viV .vb.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}#viV .vb.osc{background:var(--dark,#333);border-color:transparent;color:#fff}
#viV .vi-vacio{max-width:460px;margin:7vh auto 0;text-align:center}#viV .vi-vacio svg{width:104px;height:104px}#viV .vi-vacio p{font-size:16px;line-height:1.45;margin:10px 6px 18px;font-weight:600}#viV .vi-vacio .vb{width:100%;min-height:58px;font-size:18px}
#viV .vi-fs{display:flex;gap:7px;overflow-x:auto;padding:2px 0 9px}#viV .vi-fs button{flex:none;max-width:190px;padding:8px 13px;border-radius:12px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);font-weight:800;font-size:13.5px;color:var(--ink,#222);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#viV .vi-fs .on{background:var(--dark,#333);color:#fff}
#viV .vi-pant{position:relative;background:#111;border-radius:16px;overflow:hidden;display:flex;justify-content:center}#viV .vi-pant video{display:block;width:100%;max-height:44vh;max-height:44dvh;object-fit:contain;background:#111}
#viV .vi-t{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.62);color:#fff;font-weight:800;font-size:14px;padding:4px 9px;border-radius:9px;font-variant-numeric:tabular-nums;pointer-events:none}#viV .vi-av{position:absolute;inset:auto 8px 8px auto;background:#b3170f;color:#fff;font-weight:800;font-size:13px;padding:4px 9px;border-radius:9px;pointer-events:none}
#viV .vi-tira{position:relative;height:66px;margin:14px 9px 4px;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none}#viV .vi-min{position:absolute;inset:0;border-radius:10px;overflow:hidden;display:flex;background:#55555c}#viV .vi-min canvas{flex:1 1 0;min-width:0;height:100%;object-fit:cover}
#viV .vi-tr{position:absolute;top:0;bottom:0;border:3px solid #2e9e57;border-radius:9px}#viV .vi-tr.no{border-color:#c62828;background:repeating-linear-gradient(135deg,rgba(120,0,0,.72) 0 9px,rgba(60,0,0,.72) 9px 18px)}#viV .vi-tr.sel{box-shadow:0 0 0 3px #ffc400;z-index:1}#viV .vi-tr b{position:absolute;left:4px;top:3px;background:rgba(0,0,0,.66);color:#fff;font-size:12px;min-width:19px;text-align:center;border-radius:6px;padding:1px 4px}
#viV .vi-ag{position:absolute;top:-9px;bottom:-9px;width:4px;margin-left:-2px;background:#fff;border-radius:3px;box-shadow:0 0 0 1.5px #111;z-index:2;pointer-events:none}#viV .vi-ag::before{content:'';position:absolute;left:50%;top:-5px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:var(--accent,#e5201c);border:2.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)}
#viV .vi-m{display:grid;grid-template-columns:1fr 1fr 1.5fr 1fr 1fr;gap:7px;margin-top:14px}#viV .vi-q{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-top:9px}
#viV .vi-l{display:flex;flex-direction:column;gap:7px;margin-top:14px}#viV .vi-l h3{margin:0 2px;font-size:15px;font-weight:900;color:var(--dark,#333)}#viV .vi-f{display:flex;align-items:center;gap:9px;padding:7px 8px 7px 11px;border-radius:14px;background:var(--card,#fff);border:2px solid var(--line,#d5d5da);cursor:pointer}#viV .vi-f.sel{border-color:#ffb300}#viV .vi-f span{flex:1;font-weight:800;font-size:15px;font-variant-numeric:tabular-nums}#viV .vi-f small{display:block;font-weight:700;font-size:12.5px;color:#23814a}#viV .vi-f.no small{color:#c62828}#viV .vi-f.no span{opacity:.75}#viV .vi-f .vb{min-height:40px;padding:4px 12px;flex:none}
#viV .vi-ay{margin:14px 2px 0;font-size:14px;line-height:1.5;color:var(--ink2,#66666c);font-weight:600}
#viV .vi-pie{flex:none;display:flex;gap:8px;align-items:center;padding:9px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#viV .vi-pie>*{flex:1}#viV .vi-pie .vi-qd{flex:1.1;font-size:13px;font-weight:700;line-height:1.25;color:var(--ink2,#66666c)}#viV .vi-qd b{display:block;font-size:17px;color:var(--ink,#222)}
#viV .vi-velo{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:flex-end;justify-content:center}#viV .vi-h{width:100%;max-width:560px;max-height:94%;overflow-y:auto;background:var(--card,#fff);border-radius:24px 24px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:11px}@media(min-width:700px){#viV .vi-velo{align-items:center}#viV .vi-h{border-radius:24px}}
#viV .vi-h h3{margin:0;font-size:20px;font-weight:900;color:var(--dark,#333)}#viV .vi-h p{margin:0;font-size:15px;line-height:1.45;font-weight:600}#viV .vi-h video{width:100%;max-height:46vh;background:#111;border-radius:14px}#viV .vi-o{display:flex;flex-direction:column;gap:7px}#viV .vi-o button{padding:11px 13px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);text-align:left;font-size:16px;font-weight:800;color:var(--ink,#222)}#viV .vi-o small{display:block;font-size:13px;font-weight:600;color:var(--ink2,#66666c);line-height:1.35;margin-top:2px}#viV .vi-o .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}#viV .vi-o button:disabled{opacity:.45}
#viV .vi-h input{width:100%;padding:12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font-size:17px;background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#viV .vi-dos{display:flex;gap:9px}#viV .vi-dos>*{flex:1}#viV .vi-ba{height:16px;border-radius:9px;background:var(--line,#ddd);overflow:hidden}#viV .vi-ba i{display:block;height:100%;width:0;background:#2e9e57;transition:width .2s}
@media(min-width:760px) and (min-height:600px){#viV .vi-pant video{max-height:48vh}}`;

  function abrir(){
    if(V) return;
    V = document.createElement('div'); V.id = 'viV';
    V.innerHTML = `<style>${CSS}</style><div class="vi-top"><h2>🎬 Video</h2><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div><div class="vi-c" id="viC"></div><div class="vi-pie" id="viP" hidden></div><input type="file" id="viIn" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" multiple hidden>`;
    document.body.appendChild(V); requestAnimationFrame(() => V && V.classList.add('vi-si'));
    q('#viIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; poner(fs); };
    V.addEventListener('click', clic);
    V.addEventListener('dragover', e => e.preventDefault()); V.addEventListener('drop', e => { e.preventDefault(); poner([...e.dataTransfer.files]); });
    tecla = e => { if(/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return; const h = q('.vi-velo'); if(e.key === 'Escape'){ if(h){ if(!trabajo) h.remove(); } else cerrar(); } else if(!h && act()){ if(e.key === ' '){ e.preventDefault(); play(); } if(e.key === 'ArrowLeft') ir(q('#viVid').currentTime - (e.shiftKey ? 1 : .1)); if(e.key === 'ArrowRight') ir(q('#viVid').currentTime + (e.shiftKey ? 1 : .1)); } };
    addEventListener('keydown', tecla);
    history.pushState({ video:1 }, ''); pop = () => { if(trabajo){ history.pushState({ video:1 }, ''); return; } cerrar(true); }; addEventListener('popstate', pop);
    pintar();
  }
  // Al salir no se pierde nada: los vídeos y sus cortes siguen aquí hasta que se cierre la app
  async function cerrar(atras){
    if(!V) return true;
    if(trabajo){ const s = await pregunta('¿Salir y parar?', 'Todavía se está preparando el vídeo. Si sales ahora, tendrás que volver a guardarlo.', 'Parar y salir'); if(!s) return false; if(trabajo) trabajo.parar = true; }
    cancelAnimationFrame(raf); removeEventListener('keydown', tecla); removeEventListener('popstate', pop);
    const x = V; V = null; const v = x.querySelector('#viVid'); if(v){ v.pause(); v.removeAttribute('src'); v.load(); }
    x.remove();
    if(!atras && history.state && history.state.video) history.back();
    return true;
  }
  const hoja = h => { const d = document.createElement('div'); d.className = 'vi-velo'; d.innerHTML = '<div class="vi-h">' + h + '</div>'; V.appendChild(d); return d; };
  const pregunta = (t, p, si, no) => new Promise(ok => { const d = hoja(`<h3>${t}</h3><p>${p}</p><div class="vi-dos">${no === false ? '' : `<button class="vb" data-no>${no || 'Cancelar'}</button>`}<button class="vb pri" data-si>${si || 'Vale'}</button></div>`); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); d.remove(); ok('si' in b.dataset); }; });
  const aviso = (t, p) => pregunta(t, p, 'Vale', false);

  async function poner(fs){
    fs = fs.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv|avi|3gp|ts)$/i.test(f.name)); if(!fs.length || !V) return;
    q('#viC').insertAdjacentHTML('afterbegin', '<p class="vi-ay" style="margin:0 0 8px">⏳ Abriendo…</p>');
    for(const f of fs){
      const url = URL.createObjectURL(f), dur = await new Promise(ok => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true; const t = setTimeout(() => ok(0), 15000);
        v.onloadedmetadata = () => { if(isFinite(v.duration) && v.duration){ clearTimeout(t); ok(v.duration); } else { v.ondurationchange = () => { if(isFinite(v.duration)){ clearTimeout(t); ok(v.duration); } }; v.currentTime = 1e7; } }; v.onerror = () => { clearTimeout(t); ok(0); }; v.src = url; v.load(); });
      if(!V) return;
      if(!dur){ URL.revokeObjectURL(url); await aviso('No se puede abrir', '«' + e_(f.name) + '» está en un formato que este navegador no sabe leer.'); if(!V) return; continue; }
      L.push({ f, nom:f.name.replace(/\.[^.]+$/, '') || 'Video', ext:(f.name.match(/\.([^.]+)$/) || [])[1] || '', url, dur, tr:[{ a:0, b:dur, ok:true }], sel:0, des:[], minis:[] }); n = L.length - 1;
    }
    pintar();
  }

  function pintar(){
    if(!V) return; const v = act(), C = q('#viC'), P = q('#viP'); cancelAnimationFrame(raf); soloQueda = false;
    P.hidden = !v; P.style.display = v ? '' : 'none';
    if(!v){ C.innerHTML = `<div class="vi-vacio">${icono('video')}<p>Elige un vídeo y quítale lo que no quieras: el principio, el final o un trozo del medio. Tu vídeo original no se toca.</p><button class="vb pri" data-vi="mas">＋ Elegir vídeos</button></div>`; return; }
    C.innerHTML = `<div class="vi-fs">${L.map((x, i) => `<button data-vi="ver" data-i="${i}" class="${i === n ? 'on' : ''}">🎬 ${e_(x.nom)}</button>`).join('')}<button data-vi="mas">＋ Otro</button><button data-vi="quita">✕ Quitar de aquí</button></div>
      <div class="vi-pant"><video id="viVid" playsinline webkit-playsinline preload="auto"></video><span class="vi-t" id="viT"></span><span class="vi-av" id="viAv" hidden>Este trozo se quita</span></div>
      <div class="vi-tira" id="viTira"><div class="vi-min" id="viMin"></div><div id="viTrs"></div><div class="vi-ag" id="viAg"></div></div>
      <div class="vi-m"><button class="vb" data-vi="mv" data-d="-1">−1 s</button><button class="vb" data-vi="mv" data-d="-0.1">−0,1</button><button class="vb osc" data-vi="play" id="viPlay">▶︎ Ver</button><button class="vb" data-vi="mv" data-d="0.1">+0,1</button><button class="vb" data-vi="mv" data-d="1">+1 s</button></div>
      <div class="vi-q"><button class="vb" data-vi="antes">⇤ Quitar lo de antes</button><button class="vb osc" data-vi="cortar">✂️ Cortar aquí</button><button class="vb" data-vi="despues">Quitar lo de después ⇥</button></div>
      <div class="vi-l" id="viL"></div>
      <p class="vi-ay"><b>Para quitar un trozo del medio:</b> pon la raya donde empieza y pulsa ✂️; ponla donde acaba y pulsa ✂️ otra vez; en la lista, pulsa 🗑 en ese trozo.</p>`;
    const vid = q('#viVid'); vid.src = v.url; vid.currentTime = Math.min(v.pos || .001, v.dur); vid.onplay = vid.onpause = () => { if(V) q('#viPlay').textContent = vid.paused ? '▶︎ Ver' : '⏸ Parar'; };
    vid.onseeked = vid.ontimeupdate = tiempo;
    const tira = q('#viTira'); let dedo = null; const a = e => { const r = tira.getBoundingClientRect(); ir((e.clientX - r.left) / r.width * v.dur); };
    tira.onpointerdown = e => { dedo = e.pointerId; try{ tira.setPointerCapture(dedo); }catch(x){} vid.pause(); a(e); }; tira.onpointermove = e => { if(e.pointerId === dedo) a(e); }; tira.onpointerup = tira.onpointercancel = e => { if(e.pointerId !== dedo) return; dedo = null; const i = v.tr.findIndex(x => vid.currentTime < x.b); if(i >= 0 && i !== v.sel){ v.sel = i; trozos(); } };
    trozos(); minis(v); tiempo();
    const bucle = () => { if(!V || !vid.isConnected) return; if(!vid.paused){ if(soloQueda){ const x = v.tr.find(x => vid.currentTime < x.b - .02); if(!x || (!x.ok && !v.tr.some(y => y.ok && y.a >= x.b))){ vid.pause(); soloQueda = false; } else if(!x.ok) vid.currentTime = v.tr.find(y => y.ok && y.a >= x.b).a + .001; } tiempo(); } raf = requestAnimationFrame(bucle); }; raf = requestAnimationFrame(bucle);
  }
  function trozos(){
    const v = act(), k = quedan(v).length, varios = v.tr.length > 1;
    q('#viTrs').innerHTML = v.tr.map((x, i) => `<div class="vi-tr${x.ok ? '' : ' no'}${varios && i === v.sel ? ' sel' : ''}" style="left:${x.a / v.dur * 100}%;width:${(x.b - x.a) / v.dur * 100}%">${varios ? '<b>' + (i + 1) + '</b>' : ''}</div>`).join('');
    q('#viL').innerHTML = varios ? '<h3>Trozos</h3>' + v.tr.map((x, i) => `<div class="vi-f${x.ok ? '' : ' no'}${i === v.sel ? ' sel' : ''}" data-vi="trozo" data-i="${i}"><span>${i + 1} · ${T(x.a, 1)} → ${T(x.b, 1)}<small>${x.ok ? '✓ Se queda' : '✕ Se quita'} · ${T(x.b - x.a, 1)}</small></span><button class="vb" data-vi="${x.ok ? 'fuera' : 'dentro'}" data-i="${i}" aria-label="${x.ok ? 'Quitar' : 'Volver a poner'} el trozo ${i + 1}">${x.ok ? '🗑 Quitar' : '↩︎ Ponerlo'}</button></div>`).join('') : '';
    q('#viP').innerHTML = `<div class="vi-qd">Quedará<b>${T(largo(v), 1)}</b>de ${T(v.dur, 1)}</div><button class="vb" data-vi="deshacer" ${v.des.length ? '' : 'disabled'}>↶ Deshacer</button><button class="vb" data-vi="queda" ${k ? '' : 'disabled'}>▶︎ Cómo queda</button><button class="vb pri" data-vi="guardar" ${k ? '' : 'disabled'}>💾 Guardar</button>`;
    tiempo();
  }
  function tiempo(){ if(!V) return; const v = act(), d = q('#viVid'); if(!v || !d) return; const t = v.pos = d.currentTime; q('#viT').textContent = T(t, 1) + ' / ' + T(v.dur, 1); q('#viAg').style.left = Math.min(100, t / v.dur * 100) + '%'; const x = v.tr.find(x => t < x.b); q('#viAv').hidden = !x || x.ok; }
  function ir(t){ const v = act(), d = q('#viVid'); soloQueda = false; d.currentTime = Math.max(0, Math.min(v.dur - .001, t)); tiempo(); }
  function play(){ const d = q('#viVid'); if(!d.paused){ d.pause(); return; } soloQueda = false; if(d.currentTime > act().dur - .1) d.currentTime = 0; d.play().catch(() => {}); }
  // miniaturas de la tira (una detrás de otra, para no cargar el móvil)
  async function minis(v){
    const caja = q('#viMin'); if(v.minis.length){ caja.append(...v.minis); return; }
    const k = Math.max(6, Math.min(16, Math.round(caja.clientWidth / 46))), d = document.createElement('video'); d.muted = true; d.playsInline = true; d.preload = 'auto'; d.src = v.url; d.load();
    const lista = Array.from({ length:k }, () => { const c = document.createElement('canvas'); c.width = 70; c.height = 90; return c; }); caja.append(...lista); v.minis = lista;
    for(let i = 0; i < k; i++){ if(!L.includes(v)) break; await new Promise(ok => { const t = setTimeout(ok, 2500); d.onseeked = () => { clearTimeout(t); ok(); }; d.currentTime = v.dur * (i + .5) / k; });
      try{ const c = lista[i], w = d.videoWidth, h = d.videoHeight, s = Math.max(c.width / w, c.height / h); if(w) c.getContext('2d').drawImage(d, (c.width - w * s) / 2, (c.height - h * s) / 2, w * s, h * s); }catch(e){} }
    d.removeAttribute('src'); d.load();
  }

  const cambia = (v, f) => { const a = JSON.stringify([v.tr, v.sel]); if(f() === false) return; v.des.push(a); if(v.des.length > 60) v.des.shift(); trozos(); };
  function corta(v, t){ const i = v.tr.findIndex(x => t > x.a + .05 && t < x.b - .05); if(i < 0) return false; const x = v.tr[i]; v.tr.splice(i, 1, { ...x, b:t }, { ...x, a:t }); v.sel = i + 1; return true; }
  async function clic(e){
    const b = e.target.closest('[data-vi]'); if(!b) return; const k = b.dataset.vi, v = act(), i = +b.dataset.i;
    if(k === 'mas') q('#viIn').click();
    else if(k === 'ver'){ n = i; pintar(); }
    else if(k === 'quita'){ if(v.tr.length > 1 && !await pregunta('¿Quitarlo de aquí?', 'Se pierden los cortes que has hecho. El vídeo original sigue en su sitio.', 'Quitar')) return; URL.revokeObjectURL(v.url); L.splice(n, 1); n = Math.max(0, n - 1); pintar(); }
    else if(k === 'play') play();
    else if(k === 'mv'){ q('#viVid').pause(); ir(q('#viVid').currentTime + +b.dataset.d); }
    else if(k === 'cortar' || k === 'antes' || k === 'despues'){ const d = q('#viVid'), t = d.currentTime; d.pause();
      if(k !== 'cortar' && (k === 'antes' ? t < .05 : t > v.dur - .05)){ toast(k === 'antes' ? 'Mueve la raya: antes no hay nada' : 'Mueve la raya: después no hay nada', null, null, 2200); return; }
      cambia(v, () => { const hecho = corta(v, t); if(k === 'cortar'){ if(!hecho){ toast('Aquí ya hay un corte. Mueve la raya a otro punto', null, null, 2200); return false; } return true; } v.tr.forEach(x => { if(k === 'antes' ? x.b <= t + .06 : x.a >= t - .06) x.ok = false; }); v.sel = Math.max(0, v.tr.findIndex(x => x.ok)); }); }
    else if(k === 'trozo'){ v.sel = i; ir(v.tr[i].a + .001); trozos(); }
    else if(k === 'fuera' || k === 'dentro') cambia(v, () => { v.sel = i; v.tr[i].ok = k === 'dentro'; });
    else if(k === 'deshacer'){ [v.tr, v.sel] = JSON.parse(v.des.pop()); trozos(); }
    else if(k === 'queda'){ const d = q('#viVid'); d.currentTime = quedan(v)[0].a + .001; soloQueda = true; d.play().catch(() => {}); }
    else if(k === 'guardar') guardar(v);
  }

  /* ---------- Guardar ---------- */
  const FORM = { mp4:'MP4', mov:'MOV', webm:'WebM', mkv:'MKV' };
  // los trozos que quedan, juntando los que van seguidos
  const tramos = v => quedan(v).reduce((r, x) => { const u = r[r.length - 1]; if(u && Math.abs(u.b - x.a) < .001) u.b = x.b; else r.push({ a:x.a, b:x.b }); return r; }, []);
  async function mirar(v){
    if(v.inf) return v.inf; const m = await motor(), inp = new m.Input({ formats:[m.MP4, m.QTFF, m.WEBM, m.MATROSKA, m.MPEG_TS], source:new m.BlobSource(v.f) });
    const fo = await inp.getFormat(), nf = fo === m.QTFF ? 'mov' : fo === m.MP4 ? 'mp4' : fo === m.WEBM ? 'webm' : fo === m.MATROSKA ? 'mkv' : '';
    const vt = (await inp.getVideoTracks())[0], at = (await inp.getAudioTracks())[0]; if(!vt || !await vt.getCodec()) throw new Error('sin imagen');
    const [cod, w, h, rot, deco, hdr] = [await vt.getCodec(), await vt.getCodedWidth(), await vt.getCodedHeight(), await vt.getRotation(), typeof VideoEncoder !== 'undefined' && await vt.canDecode().catch(() => false), await vt.hasHighDynamicRange().catch(() => false)];
    const cfg = await vt.getDecoderConfig(), kb = await vt.computePacketStats(120).catch(() => null);
    return v.inf = { inp, nf, vt, at, ac:at ? await at.getCodec() : null, cod, w, h, rot, deco, hdr, cfg, ini:await inp.getFirstTimestamp([vt]), rate:kb && kb.averageBitrate || v.f.size * 8 / v.dur };
  }
  async function guardar(v){
    q('#viVid').pause(); const esp = hoja('<h3>⏳ Mirando el vídeo…</h3>'); let I; try{ I = await mirar(v); }catch(e){ console.error(e); esp.remove(); if(V) await aviso('No se puede guardar', 'Este vídeo se puede ver, pero su formato no se puede cortar aquí.'); return; }
    esp.remove(); if(!V) return;
    const o = { f:I.nf || 'mp4', m:I.deco && !I.hdr ? 'exacto' : 'rapido' }, tr = tramos(v), nom = v.nom + ' cortado';
    const ff = I.nf && I.nf !== 'mp4' ? [[I.nf, 'Como estaba: ' + FORM[I.nf], 'El mismo formato que tu vídeo'], ['mp4', 'MP4', 'El que se abre en todas partes']] : I.nf ? [['mp4', 'MP4', 'El mismo formato que tu vídeo']] : [['mp4', 'MP4', 'El formato de tu vídeo solo se puede leer: se guarda en MP4']];
    const d = hoja(''), pinta = () => { const x = d.querySelector('input'); const nn = x ? x.value : nom; d.firstChild.innerHTML = `<h3>💾 Guardar el vídeo</h3><p>Quedará de ${T(largo(v), 1)}.</p><b>Nombre</b><input value="${e_(nn)}" maxlength="80" autocomplete="off">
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
    if(fallo){ if(o.m === 'exacto'){ if(await pregunta('No ha salido con el corte exacto', 'Este aparato no ha podido volver a grabar la imagen' + (o.f === 'webm' || o.f === 'mkv' ? ' en ' + FORM[o.f] : '') + '. ¿Lo hago con el corte rápido? No pierde calidad, pero el principio de cada trozo se puede mover un poco.', '⚡ Con el rápido') && V) hacer(v, I, tr, { ...o, m:'rapido' }); } else await aviso('No se ha podido guardar', fallo.message === 'audio' ? 'El sonido de este vídeo no cabe en ese formato. Prueba con el otro formato.' : 'Algo ha fallado al preparar el vídeo. Prueba con el otro formato o con un vídeo más corto.'); return; }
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
    // sonido: se copia tal cual; solo se convierte si no cabe en el formato nuevo
    let as = null, conv = false; if(I.at && I.ac){ const acs = fm.getSupportedAudioCodecs(), raro = (o.f === 'mp4' || o.f === 'mov') && !/^(aac|mp3|pcm)/.test(I.ac);
      if(acs.includes(I.ac) && !(raro && await m.canEncodeAudio('aac').catch(() => false))) as = new m.EncodedAudioPacketSource(I.ac);
      else { let c = null; for(const x of ['aac', 'opus', 'mp3', 'pcm-s16']) if(acs.includes(x) && await m.canEncodeAudio(x).catch(() => false)){ c = x; break; } if(!c) throw new Error('audio'); as = new m.AudioSampleSource({ codec:c, bitrate:192000 }); conv = true; }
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
      const sonido = async () => { if(!as) return; let pri = true, fina = 0; const cfg = await I.at.getDecoderConfig(), sk = new m.EncodedPacketSink(I.at);
        for(const p of pl){
          if(conv){ for await(const s of new m.AudioSampleSink(I.at).samples(p.a, p.b)){ let x = s; try{ alto(); const i = Math.max(0, Math.round((p.a - s.timestamp) * s.sampleRate)), f = Math.min(s.numberOfFrames, Math.round((p.b - s.timestamp) * s.sampleRate)); if(f <= i) continue; if(i || f < s.numberOfFrames) x = s.trim ? s.trim(i, f) : s; x.setTimestamp(Math.max(fina, Math.max(s.timestamp, p.a) - p.a + p.en)); fina = x.timestamp + x.duration; await as.add(x); } finally{ if(x !== s) x.close(); s.close(); } } continue; }
          const p0 = await sk.getPacket(p.a) || await sk.getFirstPacket(); if(!p0) continue;
          for await(const x of sk.packets(p0)){ alto(); const c = x.timestamp + x.duration / 2; if(c < p.a) continue; if(c >= p.b) break; const t = Math.max(fina, x.timestamp - p.a + p.en); fina = t + x.duration * .98; await as.add(x.clone({ timestamp:t }), pri ? { decoderConfig:cfg } : undefined); pri = false; } }
        as.close(); };
      await Promise.all([imagen(), sonido()]); await out.finalize();
    }catch(e){ try{ await out.cancel(); }catch(x){} throw e; }
    // se colocan los arreglos (tamaños que el formato apunta al final) y se junta todo
    for(const r of arreglos){ let i = 0; while(i < partes.length){ const p = partes[i], a = Math.max(r.p, p.p), b = Math.min(r.p + r.d.length, p.p + p.n); if(a < b){ p.b = new Blob([p.b.slice(0, a - p.p), r.d.slice(a - r.p, b - r.p), p.b.slice(b - p.p)]); } i++; } }
    return { blob:new Blob(partes.map(p => p.b), { type:tipo }), dur:total, copia };
  }
  return { abrir, cerrar, poner, _v:act, _ocupado:() => !!trabajo, get abierto(){ return !!V; } };
})();
