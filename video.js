/* PorHacer3 · V20.33 · VIDEO (módulo independiente: este archivo, su motor video-motor.js, video-textos.js para los textos, video-gif.js para el gif y, si hace falta, video-aac.js)
   Eliges un vídeo, lo cortas por donde quieras, le metes fotos o trozos de otros vídeos, cambias o quitas el sonido, y guardas en MP4 o en el formato que ya tenía.
   · Todo se hace dentro del aparato: el vídeo no se envía a ningún sitio y el original no se toca.
   · Todo va en el tiempo del vídeo NUEVO: v.tr = trozos seguidos { s:de dónde sale, a, b:desde y hasta en su original, en:dónde cae, ll:llenar la pantalla }.
     Al quitar un trozo, lo de detrás se junta con lo de delante. s puede ser el propio vídeo (v), otro vídeo, una foto ({ foto:true, img }) o un hueco en negro (una foto con hueco:true).
     Mantener pulsado un trozo (en la tira o en la lista) abre menuTrozo(): borrar y juntar, solo borrar (deja el hueco) o salir.
   · v.so (sonido por tramos, con volumen) y v.mu (audios añadidos) van también en ese tiempo; quitaRango() y mete() mueven todas las pistas a la vez.
     Tramo de v.so con q:true = eliminado (o llevado a otro sitio). Al arrastrar el sonido del vídeo, despega() lo saca y lo pone en v.mu con o:true: se ve en azul, en la pista del sonido, y se mueve, se corta y se calla como cualquier audio.
   · v.tx (textos y títulos, ver video-textos.js) igual; se dibujan en #viTx encima de la imagen, y al guardar se graban dentro. Con textos siempre se vuelve a grabar (mixto()).
   · La raya (v.pos) manda sobre el vídeo: a cada vídeo se le pide UN salto cada vez (buscar()). Cada origen tiene su <video> (el_).
   · Exacto: corta en el fotograma que marcas (la imagen se vuelve a grabar). Rápido: no vuelve a grabar la imagen, pero cada trozo empieza
     en el «fotograma clave» más cercano; solo si todo sale del mismo vídeo. El sonido se copia tal cual si no lo has tocado. */
const Video = (() => {
  const L = [];
  let n = 0, V = null, M = null, trabajo = null, pop = null, tecla = null, raf = 0, pista = 'v';
  const q = (s, r) => (r || V).querySelector(s);
  const e_ = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const T = (t, d) => { t = Math.max(0, t); const x = d ? Math.floor(t * 10 + .001) : Math.round(t) * 10, s = Math.floor(x / 10), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0') + (d ? ',' + x % 10 : ''); };
  const mb = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB', pc = v => Math.round(v * 100) + ' %';
  const movil = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const act = () => L[n], lim = (x, a, b) => Math.max(a, Math.min(b, x));
  const motor = async () => M || (M = await import('./video-motor.js?v=228'));
  // ---- los trozos ----
  const coloca = v => { let t = 0; v.tr.forEach(x => { x.en = t; t += x.b - x.a; }); v.tot = t; v.tx.forEach(z => { if(z.todo){ z.en = 0; z.dur = t; } }); v.pos = lim(v.pos, 0, t); };
  const fin_ = x => x.en + x.b - x.a, trozoEn = (v, t) => v.tr.find(x => t < fin_(x) - 1e-6) || v.tr[v.tr.length - 1];
  const mixto = v => v.tx.length > 0 || v.tr.some(x => x.s !== v), haySon = v => v.tr.some(x => !x.s.foto && x.s.onda && x.s.onda.length), enUso = s => !!V && !!act() && (act() === s || act().tr.some(x => x.s === s)), vivo = s => L.some(v => v === s || v.ins.includes(s));
  // juntando los que van seguidos en el original (para guardar)
  const tramos = v => v.tr.reduce((r, x) => { const u = r[r.length - 1]; if(u && u.s === x.s && !x.s.foto && u.ll === x.ll && Math.abs(u.b - x.a) < .001) u.b = x.b; else r.push({ ...x }); return r; }, []);
  const totalPl = pl => { const u = pl[pl.length - 1]; return u ? u.en + u.b - u.a : 0; };
  const volDe = (v, t) => { const x = v.so.find(x => t < x.b) || v.so[v.so.length - 1]; return x ? x.v : 1; };
  const mudo = v => v.so.every(x => x.v === 0), esS = v => !!(v.sm && v.mu[v.mus] && v.mu[v.mus].o), tocado = v => v.mu.length > 0 || v.so.some(x => x.v !== 1);
  // cada audio añadido, colocado en el vídeo nuevo: { m, a, b }
  const musica = v => v.mu.map(m => ({ m, a:m.en, b:Math.min(v.tot, m.en + (m.rep ? 1e9 : m.dur)) })).filter(x => x.b - x.a > .01);
  // quita del vídeo nuevo lo que hay entre x e y: se junta todo, también el sonido y la música
  function quitaRango(v, x, y){
    const d = y - x, resto = (l, corre) => l.flatMap(z => { const a = z[0], b = z[1], o = []; if(a < x - 1e-6) o.push([a, Math.min(b, x), z[2]]); if(b > y + 1e-6) o.push([Math.max(a, y), b, z[2]]); return o; }).filter(z => z[1] - z[0] > .002);
    v.tr = resto(v.tr.map(t => [t.en, fin_(t), t])).map(([a, b, t]) => ({ ...t, a:t.a + a - t.en, b:t.a + b - t.en }));
    v.so = resto(v.so.map(t => [t.a, t.b, t])).map(([a, b, t]) => ({ ...t, a:a >= y - 1e-6 ? a - d : a, b:b >= y - 1e-6 ? b - d : b }));
    const cola = y >= v.tot - .002, u = v.so.findIndex(z => Math.abs(z.a - x) < .002); if(u > 0 && v.so[u].v === v.so[u - 1].v && !v.so[u].q === !v.so[u - 1].q){ v.so[u - 1].b = v.so[u].b; v.so.splice(u, 1); } coloca(v); if(!v.so.length) v.so = [{ a:0, b:v.tot, v:1 }]; v.so[v.so.length - 1].b = v.tot;
    v.mu = v.mu.filter(m => !(cola && m.en >= x - .01 && m.en > 0)); v.mu.forEach(m => { if(m.en >= y) m.en -= d; else if(m.en > x) m.en = x; }); v.mus = Math.min(v.mus, v.mu.length - 1);
    const baja = t => t <= x ? t : t >= y ? t - d : x, st = v.tx[v.txs]; v.tx = v.tx.filter(z => { if(z.todo) return true; const a = baja(z.en), b = baja(z.en + z.dur); z.en = a; z.dur = b - a; return z.dur > .05; }); v.txs = v.tx.indexOf(st);
  }
  // mete trozos en el momento t (si cae en medio de un trozo, lo abre). son = volúmenes de lo que entra, contando desde 0
  function mete(v, t, tr, son){
    const b0 = [0, ...v.tr.map(fin_)].find(z => Math.abs(z - t) < .045); if(b0 != null) t = b0; else corta(v.tr, t, true); coloca(v);
    let i = v.tr.findIndex(x => x.en >= t - .001); if(i < 0) i = v.tr.length; const d = tr.reduce((s, x) => s + x.b - x.a, 0); v.tr.splice(i, 0, ...tr);
    let k = v.so.findIndex(x => t < x.b - 1e-6); if(k < 0) k = v.so.length - 1; const z = v.so[k];
    if(!z.q && son.every(x => x.v === z.v && !x.q)){ z.b += d; v.so.slice(k + 1).forEach(x => { x.a += d; x.b += d; }); }
    else { const an = v.so.slice(0, k), de = v.so.slice(k + 1); if(t > z.a + .002) an.push({ ...z, b:t }); if(t < z.b - .002) de.unshift({ ...z, a:t }); v.so = [...an, ...son.map(x => ({ a:x.a + t, b:x.b + t, v:x.v, q:x.q })), ...de.map(x => ({ ...x, a:x.a + d, b:x.b + d }))]; }
    v.mu.forEach(m => { if(m.en > 0 && m.en >= t - .001) m.en += d; }); v.tx.forEach(z => { if(!z.todo && z.en >= t - .001) z.en += d; }); coloca(v); v.so[v.so.length - 1].b = v.tot; v.sel = i; return i;
  }
  // quitar un trozo: con junta, lo de detrás se corre; sin junta, queda un hueco en negro de lo mismo que duraba
  const hueco = () => { const c = document.createElement('canvas'); c.width = c.height = 2; c.getContext('2d').fillRect(0, 0, 2, 2); return { foto:true, hueco:true, img:c, nom:'Hueco', dur:1e6, minis:[], onda:[] }; };
  function borra(v, i, junta){
    const x = v.tr[i], de = x.en; if(!v.tr.some((t, k) => k !== i && !t.s.hueco)){ nota('Es lo único que queda. Pon antes otra cosa'); return; }
    cambia(v, () => { if(junta){ quitaRango(v, de, fin_(x)); v.pos = Math.min(de, v.tot); v.sel = Math.min(i, v.tr.length - 1); } else { const d = x.b - x.a, s = hueco(); v.ins.push(s); v.tr[i] = { s, a:0, b:d, en:de, ll:true }; v.pos = de + .001; v.sel = i; } });
    nota(junta ? 'Quitado y juntado. Con ↶ Deshacer vuelve' : 'Borrado. Queda el hueco; con ↶ Deshacer vuelve');
  }
  function menuTrozo(i){
    const v = act(), x = v && v.tr[i]; if(!x || !V || q('.vi-velo')) return; if(P.son) para(); try{ navigator.vibrate && navigator.vibrate(15); }catch(e){}
    pista = 'v'; v.sel = i; panel(); const solo = !v.tr.some((t, k) => k !== i && !t.s.hueco);
    const d = hoja(`<h3>${x.s.hueco ? '⬛ Hueco' : 'Trozo ' + (i + 1)} · dura ${T(x.b - x.a, 1)}</h3>` + (solo ? '<p>Ahora mismo es lo único que hay. Para quitar solo una parte, pon la raya donde empieza y pulsa ✂️, y luego donde acaba y ✂️ otra vez. Después mantén pulsado ese trozo.</p>' : x.s.hueco
      ? '<div class="vi-o"><button data-t="f">📷 Poner una foto en el hueco<small>Dura lo mismo que el hueco</small></button><button data-t="v">🎬 Poner un vídeo en el hueco<small>Entero o solo un trozo</small></button><button data-t="junta">⇥⇤ Quitar el hueco y juntar<small>Lo de detrás se pega a lo de delante</small></button></div>'
      : `<div class="vi-o"><button data-t="junta">${IC('juntar')}Borrar y juntar<small>Lo de detrás se pega a lo de delante</small></button><button data-t="solo">${IC('hueco')}Solo borrar<small>Queda el hueco, en negro y sin sonido. Luego puedes poner ahí una foto u otro vídeo</small></button></div>`) + '<button class="vb" data-t="">Salir</button>');
    d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); if(performance.now() - largoT < 350) return; d.remove(); const t = b.dataset.t; if(t === 'junta' || t === 'solo') borra(v, i, t === 'junta'); else if(t){ rell = x; q(t === 'f' ? '#viIf' : '#viIv').click(); } };
  }
  // al tocar un trozo de sonido (del vídeo o añadido): volumen, cortar, callar y eliminar
  function menuSon(z){
    const v = act(); if(!z || !V || q('.vi-velo')) return; const mu = v.mu.includes(z), n = mu ? v.mu.filter(m => !m.o === !z.o).indexOf(z) + 1 : v.so.indexOf(z) + 1, a = mu ? z.en : z.a, b = mu ? finM(v, z) : z.b; let antes = null;
    if(z.q){ const d = hoja(`<h3>🔊 Aquí no hay sonido</h3><p>Lo has eliminado o lo has llevado a otro sitio.</p><div class="vgs" style="grid-template-columns:1fr">${bo('suena', 'Volver a poner el que había', 'x', 'data-t="vuelve"')}</div><button class="vb" data-t="">Salir</button>`); d.onclick = e => { const x = e.target.closest('button'); if(!x) return; e.stopPropagation(); d.remove(); if(x.dataset.t) cambia(v, () => { z.q = false; z.v = 1; }); }; return; }
    const d = hoja(''), pinta = () => { d.firstChild.innerHTML = `<h3>${mu && !z.o ? '🎵 ' + e_(z.nom) : '🔊 Sonido del vídeo' + (v.so.length > 1 || z.o ? ' · trozo ' + n : '')}</h3><p style="margin:0">${T(a, 1)} → ${T(b, 1)}. Para moverlo, arrástralo en la tira.</p><label class="vi-vo">Volumen<input type="range" min="0" max="200" step="5" value="${Math.round(z.v * 100)}" aria-label="Volumen"><em>${pc(z.v)}</em></label><div class="vgs d">${bo(mu && !z.o ? 'mcortar' : 'scortar', 'Cortar aquí<br>' + T(v.pos, 1), 'x', 'data-t="corta"')}${bo(z.v ? 'mudo' : 'suena', z.v ? 'Callarlo' : 'Que se oiga', 'x', 'data-t="calla"')}${bo('quitar', 'Eliminar', 'x', 'data-t="quita"')}</div><button class="vb" data-t="">Salir</button>`;
      const r = d.querySelector('input'); r.oninput = () => { antes = antes || foto(v); z.v = +r.value / 100; r.nextElementSibling.textContent = pc(z.v); dibuja(); }; r.onchange = () => { if(antes){ guardaDes(v, antes); antes = null; panel(); pinta(); } }; }; pinta();
    d.onclick = e => { const x = e.target.closest('button'); if(!x) return; e.stopPropagation(); const t = x.dataset.t; if(t === 'calla'){ cambia(v, () => { z.v = z.v ? 0 : 1; }); pinta(); return; } d.remove(); if(t === 'quita') borraSon(v, z); else if(t === 'corta') clic({ target:{ closest:s => s === '[data-vi]' ? { dataset:{ vi:mu ? 'mcortar' : 'scortar' } } : null } }); };
  }
  function borraSon(v, z){ cambia(v, () => { if(v.mu.includes(z)){ v.mu.splice(v.mu.indexOf(z), 1); v.mus = Math.min(v.mus, v.mu.length - 1); v.sm = false; } else { z.q = true; z.v = 0; } }); nota('Sonido eliminado. Con ↶ Deshacer vuelve'); }
  // el sonido del vídeo se saca de su sitio y pasa a ser un audio suelto, que empieza en «en»
  async function despega(v, z, en){
    const h = hoja('<h3>⏳ Moviendo el sonido…</h3>'); let buf = null; try{
      if(z.b - z.a > 900) throw new Error('largo'); const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, R = 44100, c = new O(2, Math.max(1, Math.round((z.b - z.a) * R)), R);
      for(const t of v.tr){ const a = Math.max(z.a, t.en), b = Math.min(z.b, fin_(t)); if(t.s.foto || b - a < .01) continue; const I = await mirar(t.s); if(!I.at || !I.ac) continue; const y = await sonidoDe(I, t.a + a - t.en, t.a + b - t.en), k = c.createBuffer(y.c.length, y.c[0].length, y.r), f = c.createBufferSource(); y.c.forEach((x, j) => k.copyToChannel(x, j)); f.buffer = k; f.connect(c.destination); f.start(a - z.a); }
      buf = await c.startRendering();
    }catch(e){ console.warn('Video, sonido:', e); h.remove(); if(V) await aviso('No se ha podido mover el sonido', e.message === 'largo' ? 'Es un trozo muy largo. Córtalo antes y mueve solo la parte que quieras.' : 'Este navegador no sabe leer por dentro el sonido de este vídeo.'); return; }
    h.remove(); if(!V || !v.so.includes(z)) return; cambia(v, () => { v.mu.push({ nom:'Sonido', o:true, buf, onda:picos(buf), de:0, dur:buf.duration, en, v:z.v, f:false, rep:false }); z.v = 0; z.q = true; v.mus = v.mu.length - 1; v.sm = true; pista = 's'; });
  }
  let largoT = 0, rell = null;   // cuándo se soltó la pulsación larga · hueco que se va a rellenar
  const sonEntre = (v, x, y) => v.so.map(z => ({ a:Math.max(x, z.a) - x, b:Math.min(y, z.b) - x, v:z.v, q:z.q })).filter(z => z.b - z.a > .002);

  const CSS = `#viV{position:fixed;inset:0;z-index:380;background:var(--bg,#eef0f3);color:var(--ink,#222);display:flex;flex-direction:column;box-sizing:border-box;padding:calc(env(safe-area-inset-top) + 8px) 0 0;opacity:0;transition:opacity .2s}#viV.vi-si{opacity:1}#viV *{box-sizing:border-box}
#viV .vi-top{display:flex;align-items:center;gap:10px;padding:0 12px 8px;flex:none}#viV h2{flex:1;margin:0;font-size:22px;font-weight:900;color:var(--dark,#333)}
#viV .vi-c{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 14px;width:100%;max-width:980px;margin:0 auto}
#viV button{font-family:inherit}#viV .vb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:6px 8px;border-radius:14px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);color:var(--dark,#333);font-size:14.5px;font-weight:800;line-height:1.15;text-align:center;box-shadow:0 3px 0 rgba(0,0,0,.12);touch-action:manipulation}#viV .vb:active{transform:translateY(3px);box-shadow:none;filter:brightness(.92)}#viV .vb:disabled{opacity:.4}
#viV .vb.pri{background:var(--accent,#e5201c);border-color:transparent;color:#fff}#viV .vb.osc{background:var(--dark,#333);border-color:transparent;color:#fff}#viV .vb.an{width:100%}
#viV .vi-vacio{max-width:460px;margin:7vh auto 0;text-align:center}#viV .vi-vacio svg{width:104px;height:104px}#viV .vi-vacio p{font-size:16px;line-height:1.45;margin:10px 6px 18px;font-weight:600}#viV .vi-vacio .vb{width:100%;min-height:58px;font-size:18px}
#viV .vi-fs{flex:1;min-width:0;display:flex;gap:7px;overflow-x:auto;padding:2px 0;scrollbar-width:none}#viV .vi-fs::-webkit-scrollbar{display:none}#viV .vi-fs[hidden]{display:none}#viV .vi-fs button{flex:none;max-width:150px;padding:10px 12px;border-radius:12px;background:var(--card,#fff);border:1.5px solid var(--line,#d5d5da);font-weight:800;font-size:13.5px;color:var(--ink,#222);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#viV .vi-fs .on{background:var(--dark,#333);color:#fff}
#viV .vi-pant{position:relative;background:#111;border-radius:16px;overflow:hidden;height:24vh;height:24dvh;min-height:150px}
/* la imagen y la tira se quedan fijas; solo se desliza lo de abajo (en pantallas bajitas se desliza todo) */
@media(min-height:741px){#viV .vi-c.con{display:flex;flex-direction:column;overflow:hidden;padding-bottom:0}#viV .vi-c.con>*{flex:none}#viV .vi-c.con>#viPan{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:14px}}#viV .vi-pant .vi-mar video,#viV .vi-pant canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}#viV .vi-pant canvas{pointer-events:none}
#viV .vi-av{position:absolute;right:8px;bottom:8px;background:#b3170f;color:#fff;font-weight:800;font-size:13px;padding:4px 9px;border-radius:9px;pointer-events:none}
#viV .vi-m{display:grid;grid-template-columns:.8fr .95fr .95fr 1.35fr .95fr .95fr .85fr .85fr;gap:5px;margin-top:8px}#viV .vi-m .vb{padding:4px 1px;min-height:44px;font-size:13px;white-space:nowrap}#viV .vi-m #viPlay{font-size:15px}@media(max-width:350px){#viV .vi-m{gap:3px}#viV .vi-m .vb{font-size:11px}#viV .vi-m #viPlay{font-size:12px}#viV .vg{font-size:11.5px}}
#viV .vi-r{display:flex;align-items:center;gap:7px;margin:7px 0 4px}#viV .vi-r b{flex:1;font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}#viV .vi-r b em{font-style:normal;font-size:21px;font-weight:900;color:var(--accent,#e5201c)}#viV .vi-r .vb{min-height:36px;padding:2px 12px;font-size:16px}
#viV #viLin{margin-top:8px;display:block;width:100%;border-radius:12px;background:#2b2b30;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#viV .vi-pes{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:8px}#viV .vi-pes button{padding:2px 1px;min-height:41px;border-radius:13px 13px 0 0;border:1.5px solid var(--line,#d5d5da);border-bottom:3px solid var(--line,#d5d5da);background:var(--bg,#eee);font-weight:800;font-size:13px;line-height:1.2;color:var(--ink2,#66666c)}#viV .vi-pes i{display:block;font-style:normal;font-size:15px}#viV .vi-pes .on{background:var(--card,#fff);color:var(--dark,#333);border-bottom-color:var(--accent,#e5201c)}
#viV .vi-q{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-top:10px}#viV .vi-q.d{grid-template-columns:1fr 1fr}
#viV .vi-l{display:flex;gap:7px;margin-top:9px;overflow-x:auto;padding:2px 1px 5px;scrollbar-width:none}#viV .vi-l::-webkit-scrollbar{display:none}#viV .vi-f{position:relative;flex:none;display:flex;flex-direction:column;justify-content:center;min-width:78px;max-width:170px;padding:4px;border-radius:13px;background:var(--card,#fff);border:3px solid var(--line,#d5d5da);cursor:pointer;color:var(--ink,#222);text-align:center;font-size:12.5px;font-weight:800;line-height:1.2}#viV .vi-f canvas{display:block;width:78px;height:44px;border-radius:7px;background:#222}#viV .vi-f u{position:absolute;left:7px;top:7px;min-width:18px;padding:0 4px;border-radius:5px;background:rgba(0,0,0,.72);color:#fff;font-size:12px;text-decoration:none}#viV .vi-f b{display:block;padding:3px 6px 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}#viV .vi-f small{padding:2px 4px 1px;font-size:12px;font-weight:700;color:var(--ink2,#66666c);white-space:nowrap}#viV .vi-f[data-vi="trozo"]{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}#viV .vi-f.sel{border-color:#ffb300}
#viV .vi-vo{flex:1 0 100%;display:flex;align-items:center;gap:9px;font-size:13.5px;font-weight:800}#viV .vi-vo em{font-style:normal;min-width:48px;text-align:right}#viV input[type=range]{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:34px;margin:0;background:linear-gradient(var(--dark,#444),var(--dark,#444)) center/100% 6px no-repeat;opacity:1}#viV input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)}#viV input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:var(--accent,#e5201c);border:3px solid #fff}
#viV .vi-ch{flex:1 0 100%;display:flex;gap:7px;flex-wrap:wrap}#viV .vi-ch .vb{flex:1 1 30%;font-size:13.5px}#viV .vi-ch .on{background:#2e9e57;color:#fff;border-color:transparent}
#viV .vi-mar{position:absolute;overflow:hidden;background:#000}#viV .vi-mar video,#viV .vi-mar canvas{visibility:hidden}#viV .vi-mar .ve{visibility:visible}#viV .vi-pant .vi-mar .ll{object-fit:cover}#viV .vi-ins{width:100%;margin-bottom:0}#viV .vi-pant #viTx{pointer-events:none;inset:auto;z-index:1}#viV .vi-pant #viTx.vivo{pointer-events:auto;touch-action:none;cursor:grab}#viV .vi-donde{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}#viV .vi-pre{width:100%;height:30vh;background:#111;border-radius:14px;object-fit:contain}
#viV .vgs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:7px}#viV .vgs.d{grid-template-columns:repeat(3,minmax(0,1fr))}#viV .vg{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;min-width:0;min-height:62px;padding:4px 1px 4px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--card,#fff);color:var(--dark,#333);font-weight:800;font-size:12.5px;line-height:1.08;text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.1);touch-action:manipulation}#viV .vg:active{transform:translateY(2px);box-shadow:none}#viV .vg svg{width:42px;height:31px;flex:none}#viV .vg span{overflow-wrap:anywhere}#viV .vg:disabled{opacity:.35}#viV .vg.on{border-color:#2e9e57;background:#e3f5e9;color:#1d5a35}
#viV .vi-que{display:flex;align-items:center;gap:8px;margin:7px 2px -3px;font-size:14px;font-weight:900;color:var(--dark,#333)}#viV .vi-que small{font-size:13px;font-weight:700;color:var(--ink2,#66666c)}#viV .vi-caj{margin-top:9px;padding:10px 11px;border-radius:14px;background:var(--card,#fff);border:2px solid var(--line,#d5d5da);display:flex;flex-direction:column;gap:9px}#viV .vi-caj h4{margin:0 0 -3px;font-size:13.5px;font-weight:900}#viV .vi-caj .vgs{margin-top:0}#viV .vi-caj.vt-ed{padding:10px 12px;flex:none}#viV .vi-vol{display:flex;align-items:center;gap:12px;margin-top:8px;font-size:16px}#viV .vi-vol .vb{min-height:38px;padding:4px 14px}#viV .vi-fs button{max-width:100%!important}
#viV .vi-pes [data-p=v]{--cp:#35b566}#viV .vi-pes [data-p=t]{--cp:#d98e1f}#viV .vi-pes [data-p=s]{--cp:#2f8db3}#viV .vi-pes [data-p=m]{--cp:#9a6bb8}#viV .vi-pes button{border-bottom:5px solid var(--cp)!important}#viV .vi-pes .on{background:var(--cp)!important;color:#fff!important}
#viV .vi-top .vi-des{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;width:66px;height:44px;border-radius:13px;border:1.5px solid var(--line,#d5d5da);background:var(--card,#fff);color:var(--ink,#222);font-weight:800;font-size:11.5px;line-height:1.05}#viV .vi-des i{font-style:normal;font-size:18px}#viV .vi-des:disabled{opacity:.35}#viV .vi-des[hidden]{display:none}
#viV .vi-pie svg{width:42px;height:28px}#viV .vi-pie .vb svg{margin:-2px 0 -1px}#viV .vi-qd em{display:block;font-style:normal;font-size:21px;font-weight:900;line-height:1.1;color:var(--accent,#e5201c);font-variant-numeric:tabular-nums}
#viV .vi-ay{margin:13px 2px 0;font-size:14px;line-height:1.5;color:var(--ink2,#66666c);font-weight:600}
#viV .vi-pie{flex:none;display:flex;gap:8px;align-items:center;padding:9px 12px calc(env(safe-area-inset-bottom) + 10px);background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da)}#viV .vi-pie>*{flex:1}#viV .vi-pie .vi-qd{font-size:13px;font-weight:700;line-height:1.25;color:var(--ink2,#66666c)}#viV .vi-pie .vb{flex-direction:column;gap:1px;font-size:13.5px;min-width:0;min-height:48px;padding:3px 3px}#viV .vi-pie .vb i{font-style:normal;font-size:18px;line-height:1.1}#viV .vi-pie .pri{flex:1.15}#viV .vi-qd b{display:block;font-size:17px;color:var(--ink,#222)}
#viV .vi-velo{position:absolute;inset:0;z-index:5;background:rgba(20,20,26,.5);display:flex;align-items:flex-end;justify-content:center}#viV .vi-h{width:100%;max-width:560px;max-height:94%;overflow-y:auto;background:var(--card,#fff);border-radius:24px 24px 0 0;padding:18px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:11px}@media(min-width:700px){#viV .vi-velo{align-items:center}#viV .vi-h{border-radius:24px}}
#viV .vi-h h3{margin:0;font-size:20px;font-weight:900;color:var(--dark,#333)}#viV .vi-h p{margin:0;font-size:15px;line-height:1.45;font-weight:600}#viV .vi-h video{width:100%;max-height:46vh;background:#111;border-radius:14px}#viV .vi-o{display:flex;flex-direction:column;gap:7px}#viV .vi-o button{padding:11px 13px;border-radius:14px;border:2px solid var(--line,#d5d5da);background:var(--bg,#f2f2f5);text-align:left;font-size:16px;font-weight:800;color:var(--ink,#222)}#viV .vi-o small{display:block;font-size:13px;font-weight:600;color:var(--ink2,#66666c);line-height:1.35;margin-top:2px}#viV .vi-o .on{border-color:var(--accent,#e5201c);box-shadow:0 0 0 1px var(--accent,#e5201c)}#viV .vi-o button:disabled{opacity:.45}
#viV .vi-h input:not([type=range]){width:100%;padding:12px;border-radius:12px;border:1.5px solid var(--line,#bbb);font-size:17px;background:var(--bg,#fff);color:inherit;-webkit-user-select:text;user-select:text}#viV .vi-o button:has(>svg){position:relative;padding-left:68px;min-height:62px}#viV .vi-o button>svg{position:absolute;left:9px;top:50%;width:50px;height:40px;margin-top:-20px}#viV .vi-tres{flex-direction:row}#viV .vi-tres button{flex:1;min-width:0;padding:10px 9px}#viV .vi-gif{display:block;max-width:100%;max-height:46vh;margin:0 auto;border-radius:14px;background:#111}#viV .vi-dos{display:flex;gap:9px}#viV .vi-dos>*{flex:1}#viV .vi-ba{height:16px;border-radius:9px;background:var(--line,#ddd);overflow:hidden}#viV .vi-ba i{display:block;height:100%;width:0;background:#2e9e57;transition:width .2s}
/* ordenador y tableta en horizontal: el vídeo a la izquierda, los botones a la derecha y la tira debajo */
@media(min-width:900px) and (min-height:520px){#viV .vi-c.con{display:grid;grid-template-columns:minmax(0,1fr) 390px;grid-template-rows:minmax(150px,1fr) auto auto auto;column-gap:16px;max-width:1400px;overflow:hidden;padding-bottom:12px}#viV .vi-pant{height:auto;grid-area:1/1}#viV .vi-m{grid-area:2/1}#viV #viLin{grid-area:4/1/5/3;margin-top:9px}#viV .vi-pes{grid-area:1/2;align-self:start;margin-top:0}#viV .vi-c.con>#viPan{grid-area:1/2/3/3;margin-top:58px;min-height:0;overflow-y:auto;padding-right:4px}#viV .vi-top,#viV .vi-pie{padding-left:max(12px,calc(50vw - 690px));padding-right:max(12px,calc(50vw - 690px))}}`;

  const TX = typeof VTexto === 'undefined' ? null : VTexto;   // si faltara video-textos.js, Video funciona igual, sin textos
  /* ---------- Los dibujos de los botones: verde = vídeo, naranja = textos, azul = sonido, morado = música, rojo = la raya o lo que se quita ---------- */
  const IC = (() => {
    const G = '#35b566', B = '#4aa3ff', O = '#d98e1f', Z = '#2f8db3', M = '#9a6bb8', R = '#e5201c', Y = '#ffc400', b = (x, w, c, o) => `<rect x="${x}" y="11" width="${w}" height="16" rx="3" fill="${c}" ${o || ''}/>`, ray = x => `<path d="M${x} 6V32" stroke="${R}" stroke-width="2.4"/><circle cx="${x}" cy="6" r="3.2" fill="${R}"/>`, ln = (d, c, w) => `<path d="${d}" fill="none" stroke="${c || 'currentColor'}" stroke-width="${w || 2.6}" stroke-linecap="round" stroke-linejoin="round"/>`, mas = (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${R}"/><path d="M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
    const tij = '<g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="19" cy="31" r="3.1"/><circle cx="29" cy="31" r="3.1"/><path d="M20.8 28.4L28 14M27.2 28.4L20 14"/></g>', eq = `<path d="M8 9l8 8M16 9l-8 8" stroke="#fff" stroke-width="2.6" stroke-linecap="round" transform="translate(0 6)"/>`, A = (x, y, z, c) => `<text x="${x}" y="${y}" font-size="${z}" font-weight="900" font-family="system-ui,sans-serif" text-anchor="middle" fill="${c || 'currentColor'}">A</text>`, nota = (x, c) => `<path d="M${x} 25V9l10-2v15" fill="none" stroke="${c}" stroke-width="2.6"/><circle cx="${x - 3}" cy="25.5" r="3.6" fill="${c}"/><circle cx="${x + 7}" cy="22.5" r="3.6" fill="${c}"/>`, alt = '<path d="M9 15h6l8-6v20l-8-6H9z" fill="currentColor"/>', ondas = (x0, c) => [5, 11, 16, 8].map((h, i) => `<rect x="${x0 + i * 4}" y="${19 - h / 2}" width="2.6" height="${h}" rx="1" fill="${c}"/>`).join('');
    const I = {
      mas:b(5, 30, G) + '<g fill="#fff" opacity=".85"><rect x="8" y="13" width="3" height="3"/><rect x="8" y="22" width="3" height="3"/><rect x="15" y="13" width="3" height="3"/><rect x="15" y="22" width="3" height="3"/></g>' + mas(36, 12),
      cortar:`<rect x="3" y="8" width="17" height="13" rx="3" fill="${G}"/><rect x="28" y="8" width="17" height="13" rx="3" fill="${G}"/>` + tij,
      antes:b(4, 18, R, 'opacity=".8"') + eq.replace('translate(0 6)', 'translate(1 6)') + b(26, 18, G) + ray(24), despues:b(4, 18, G) + b(26, 18, R, 'opacity=".8"') + eq.replace('translate(0 6)', 'translate(23 6)') + ray(24),
      juntar:b(2, 12, G) + b(34, 12, G) + ln('M17 19h6M20 16l3 3-3 3M31 19h-6M28 16l-3 3 3 3', R, 2.4), hueco:b(2, 12, G) + `<rect x="17.2" y="12" width="13.6" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3.4 2.6"/>` + b(34, 12, G),
      izq:b(4, 17, Y) + b(26, 17, G, 'opacity=".45"') + ln('M34 6H14M18 2.5L14 6l4 3.5'), der:b(5, 17, G, 'opacity=".45"') + b(27, 17, Y) + ln('M14 6h20M30 2.5L34 6l-4 3.5'),
      llena:'<rect x="6" y="7" width="36" height="24" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>' + ln('M12 17v-5h6M36 21v5h-6M12 12l7 5M36 26l-7-5', G, 2.4), dura:b(5, 38, B) + ln('M11 19h26M15 15l-4 4 4 4M33 15l4 4-4 4', '#fff', 2.4),
      foto:'<rect x="7" y="9" width="34" height="22" rx="4" fill="#4aa3ff"/><circle cx="16" cy="16" r="3" fill="#ffe14a"/><path d="M9 29l10-9 6 5 6-7 9 11z" fill="#fff"/>', video:b(6, 36, G).replace('y="11"', 'y="8"').replace('height="16"', 'height="22"') + '<path d="M20 13.5v11l10-5.5z" fill="#fff"/>',
      pini:b(4, 11, B) + b(18, 26, G), pmed:b(4, 13, G) + b(19, 10, B) + b(31, 13, G), pfin:b(4, 26, G) + b(33, 11, B),
      scortar:ondas(3, Z) + ondas(31, Z) + tij, mudo:alt + ln('M29 14l9 10M38 14l-9 10', R, 3), suena:alt + ln('M28 14c3 3 3 7 0 10M33 10c5 5 5 13 0 18', Z), vol:alt + ln('M29 19h13'),
      musica:nota(18, M) + mas(36, 12), mcortar:'<g transform="translate(-6 -4) scale(.8)">' + nota(18, M) + '</g><g transform="translate(24 -4) scale(.8)">' + nota(12, M) + '</g>' + tij, mini:ln('M22 19H4', '#aaa', 2) + b(24, 20, M) + ray(24), mrep:ln('M12 22v-4a5 5 0 0 1 5-5h18M31 8l5 5-5 5M36 17v4a5 5 0 0 1-5 5H13M17 31l-5-5 5-5', M, 2.8), mfun:`<path d="M3 28L15 11H33L45 28z" fill="${M}"/>`,
      quitar:`<path d="M13 12h22l-2 20a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2z" fill="${R}"/><path d="M10 9.5h28M20 9V6h8v3" fill="none" stroke="${R}" stroke-width="2.8" stroke-linecap="round"/><path d="M20.5 17v11M27.5 17v11" stroke="#fff" stroke-width="2.2"/>`,
      texto:A(19, 30, 27, O) + mas(36, 12), titulo:`<ellipse cx="20" cy="17" rx="16" ry="11" fill="none" stroke="${R}" stroke-width="2.6" transform="rotate(-6 20 17)"/>` + A(20, 23, 16) + ln('M34 24l9 7M43 24.500V31h-6.500', O, 2.6),
      escribe:'<path d="M9 31l2.500-8L30 5l6 6-18.500 18z" fill="#ffc400" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' + ln('M24 32h16'), letra:`<text x="15" y="28" font-size="24" font-family="Georgia,serif" font-weight="700" text-anchor="middle" fill="currentColor">A</text><text x="34" y="28" font-size="25" font-family="'VidDancing',cursive" font-weight="600" text-anchor="middle" fill="${O}">a</text>`,
      negrita:A(24, 30, 28), cursiva:'<g transform="skewX(-14) translate(8 0)">' + A(24, 30, 26) + '</g>', tam:A(12, 29, 15) + A(31, 29, 30, O), color:'<circle cx="17" cy="14" r="9" fill="#e5201c"/><circle cx="31" cy="14" r="9" fill="#1f6feb" opacity=".88"/><circle cx="24" cy="25" r="9" fill="#ffc400" opacity=".88"/>', adorno:`<path d="M38 12C30 3 8 6 6 18s22 16 32 8 4-20-16-19" fill="none" stroke="${R}" stroke-width="2.6" stroke-linecap="round"/>` + A(23, 24, 16), flecha:ln('M8 9c2 14 12 18 28 17M29 19l8 7-9 6', R, 3.4),
      cuando:b(4, 40, '#c9c9d0') + b(15, 18, O) + ln('M15 31V7M33 31V7', 'currentColor', 1.8), aparece:'<g opacity=".25">' + A(9, 27, 18) + '</g><g opacity=".55">' + A(22, 28, 21) + '</g>' + A(37, 29, 25, O), copia:`<rect x="8" y="7" width="20" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="18" y="14" width="21" height="18" rx="3" fill="${O}"/>`,
      golpe:A(24, 31, 30, O), suave:'<g opacity=".3">' + A(14, 29, 24) + '</g>' + A(32, 29, 24, O), dibuja:`<ellipse cx="22" cy="18" rx="17" ry="11" fill="none" stroke="${R}" stroke-width="2.8" stroke-dasharray="66 40" stroke-linecap="round"/><path d="M36 30l3-7 4 3z" fill="currentColor"/>`, palabra:`<rect x="4" y="13" width="17" height="11" rx="3" fill="${O}"/><rect x="25" y="13" width="17" height="11" rx="3" fill="none" stroke="${O}" stroke-width="1.8" stroke-dasharray="3 2.4"/>` + ln('M4 31h38', '#c9c9d0', 2.4), enfoca:[5, 3.6, 2.2].map((z, i) => `<circle cx="${10 + i * 1}" cy="19" r="${z * 2}" fill="${O}" opacity=".16"/>`).join('') + ln('M21 19h6M24.500 16l3 3-3 3', '#8a8a92', 2) + A(37, 28, 24, O), sube:A(12, 32, 17) + A(26, 27, 17) + A(39, 21, 17, O) + ln('M39 35V26M36 29l3-3 3 3', O, 2), crece:A(9, 28, 9) + A(20, 28, 16) + A(36, 29, 27, O), seva:A(12, 28, 24, O) + ln('M22 19h6M25.500 16l3 3-3 3', '#8a8a92', 2) + `<circle cx="38" cy="19" r="8.500" fill="${O}" opacity=".18"/><circle cx="38" cy="19" r="5" fill="${O}" opacity=".18"/>`, sesuave:A(14, 29, 24, O) + '<g opacity=".3">' + A(33, 29, 24) + '</g>', prueba:'<circle cx="24" cy="19" r="14" fill="currentColor"/><path d="M20 12.500v13l11-6.500z" fill="#fff"/>', embellece:A(19, 31, 26, O) + `<path d="M37 4l2 5.500 5.500 2-5.500 2-2 5.500-2-5.500-5.500-2 5.500-2z" fill="${Y}"/><path d="M39 23l1.200 3.300 3.300 1.200-3.300 1.200-1.200 3.300-1.200-3.300-3.300-1.200 3.300-1.200z" fill="${R}"/>`, letras:`<text x="5" y="26" font-size="19" font-weight="900" font-family="system-ui" fill="${O}">Ab</text>` + ln('M37 10v18', 'currentColor', 2.4),
      desde:b(24, 20, O) + ln('M4 19h14', '#aaa', 2) + ray(24), hasta:b(4, 20, O) + ln('M30 19h14', '#aaa', 2) + ray(24), todo:b(4, 40, O) + ln('M10 19h28M14 15l-4 4 4 4M34 15l4 4-4 4', '#fff', 2.4), gif:'<rect x="5" y="7" width="38" height="24" rx="5" fill="#6b3fd4"/><text x="24" y="24.500" font-size="15" font-weight="900" font-family="system-ui" text-anchor="middle" fill="#fff">GIF</text>'
    };
    return k => `<svg viewBox="0 0 48 38" aria-hidden="true">${I[k] || ''}</svg>`;
  })();
  // un botón con su dibujo: ic = dibujo, n = nombre corto, m = datos
  const bo = (ic, n, k, m = '', cl = '') => `<button class="vg ${cl}" data-vi="${k}" ${m}>${IC(ic)}<span>${n}</span></button>`;
  function abrir(){
    if(V) return;
    V = document.createElement('div'); V.id = 'viV';
    V.innerHTML = `<style>${CSS}${TX ? TX.CSS : ''}</style><div class="vi-top"><h2 id="viH">🎬 Video</h2><div class="vi-fs" id="viFs" hidden></div><button class="vi-des" id="viDes" data-vi="deshacer" hidden><i>↶</i>Deshacer</button><button class="ibtn btn-sal4" data-salir4 title="Salir a la portada" aria-label="Salir a la portada">${icono('portada')}</button></div><div class="vi-c" id="viC"></div><div class="vi-pie" id="viP" hidden></div><input type="file" id="viIn" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" multiple hidden><input type="file" id="viIv" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" hidden><input type="file" id="viIf" accept="image/*,.heic,.heif" multiple hidden><input type="file" id="viAu" accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.mp4,.mov" multiple hidden>`;
    document.body.appendChild(V); requestAnimationFrame(() => V && V.classList.add('vi-si'));
    q('#viIn').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; poner(fs); };
    q('#viIv').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if(f) insertaVideo(f); }; q('#viIf').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; insertaFotos(fs); };
    q('#viAu').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; ponerAudio(fs); };
    V.addEventListener('click', clic);
    let ll = 0, lx = 0, ly = 0, hecho = false; const fila = e => { const f = e.target.closest && e.target.closest('.vi-f[data-vi="trozo"]'); return f && !e.target.closest('button,label,input') ? f : null; }, noL = () => clearTimeout(ll);
    V.addEventListener('pointerdown', e => { noL(); hecho = false; const f = !e.button && e.isPrimary && fila(e); if(!f) return; lx = e.clientX; ly = e.clientY; const i = +f.dataset.i; ll = setTimeout(() => { hecho = true; menuTrozo(i); }, 480); });
    V.addEventListener('pointermove', e => { if(Math.abs(e.clientX - lx) > 8 || Math.abs(e.clientY - ly) > 8) noL(); }); ['pointerup', 'pointercancel'].forEach(k => V.addEventListener(k, () => { noL(); if(hecho){ hecho = false; largoT = performance.now(); } })); V.addEventListener('contextmenu', e => { if(fila(e)) e.preventDefault(); });
    V.addEventListener('dragover', e => e.preventDefault()); V.addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files], au = fs.filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(f.name)); if(au.length && act()) ponerAudio(au); poner(fs.filter(f => !au.includes(f))); });
    tecla = e => { if(/INPUT|TEXTAREA/.test((e.target || {}).tagName || '') && e.target.type !== 'range') return; const h = q('.vi-velo'); if(e.key === 'Escape'){ if(h){ if(!trabajo) h.remove(); } else cerrar(); } else if(!h && act()){ if((e.key === 'Delete' || e.key === 'Backspace') && pista === 't' && act().tx[act().txs]){ e.preventDefault(); clicTx('txquita', null, act(), act().txs); return; } if(e.key === ' '){ e.preventDefault(); if(document.activeElement && V.contains(document.activeElement)) document.activeElement.blur(); play(); } if(e.key === 'ArrowLeft') ir(act().pos - (e.shiftKey ? 1 : .1)); if(e.key === 'ArrowRight') ir(act().pos + (e.shiftKey ? 1 : .1)); } };
    addEventListener('keydown', tecla); addEventListener('resize', alCambiar);
    if(TX) TX.preparar().then(() => { if(V && act()) pintaTx(); }); history.pushState({ video:1 }, ''); pop = () => { if(trabajo){ history.pushState({ video:1 }, ''); return; } cerrar(true); }; addEventListener('popstate', pop);
    pintar();
  }
  // Al salir no se pierde nada: los vídeos y sus cortes siguen aquí hasta que se cierre la app
  async function cerrar(atras){
    if(!V) return true;
    if(trabajo){ const s = await pregunta('¿Salir y parar?', 'Todavía se está preparando el vídeo. Si sales ahora, tendrás que volver a guardarlo.', 'Parar y salir'); if(!s) return false; if(trabajo) trabajo.parar = true; }
    para(); cancelAnimationFrame(raf); removeEventListener('keydown', tecla); removeEventListener('popstate', pop); removeEventListener('resize', alCambiar);
    const x = V; sueltaEl(); V = null; P.x = null; if(P.ctx && P.ctx.state === 'running') P.ctx.suspend().catch(() => {});
    x.remove();
    if(!atras && history.state && history.state.video) history.back();
    return true;
  }
  const hoja = h => { const d = document.createElement('div'); d.className = 'vi-velo'; d.innerHTML = '<div class="vi-h">' + h + '</div>'; V.appendChild(d); return d; };
  const pregunta = (t, p, si, no) => new Promise(ok => { const d = hoja(`<h3>${t}</h3><p>${p}</p><div class="vi-dos">${no === false ? '' : `<button class="vb" data-no>${no || 'Cancelar'}</button>`}<button class="vb pri" data-si>${si || 'Vale'}</button></div>`); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); d.remove(); ok('si' in b.dataset); }; });
  const aviso = (t, p) => pregunta(t, p, 'Vale', false), nota = t => toast(t, null, null, 2600);

  // cuánto dura un vídeo (0 = no se puede abrir)
  const mide = url => new Promise(ok => { const v = document.createElement('video'); let t = 0; const ya = x => { clearTimeout(t); v.onloadedmetadata = v.ondurationchange = v.onerror = null; v.removeAttribute('src'); v.load(); ok(x); }; v.preload = 'metadata'; v.muted = true; v.playsInline = true; t = setTimeout(() => ya(0), 15000);
    v.onloadedmetadata = () => { if(isFinite(v.duration) && v.duration) ya(v.duration); else { v.ondurationchange = () => { if(isFinite(v.duration)) ya(v.duration); }; v.currentTime = 1e7; } }; v.onerror = () => ya(0); v.src = url; v.load(); });
  const origen = (f, url, dur) => ({ f, nom:f.name.replace(/\.[^.]+$/, '') || 'Video', ext:(f.name.match(/\.([^.]+)$/) || [])[1] || '', url, dur, minis:null, onda:null });
  async function poner(fs){
    fs = fs.filter(f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|mkv|avi|3gp|ts)$/i.test(f.name)); if(!fs.length || !V) return;
    para(); q('#viC').insertAdjacentHTML('afterbegin', '<p class="vi-ay" style="margin:0 0 8px">⏳ Abriendo…</p>');
    for(const f of fs){
      const url = URL.createObjectURL(f), dur = await mide(url);
      if(!V) return;
      if(!dur){ URL.revokeObjectURL(url); await aviso('No se puede abrir', '«' + e_(f.name) + '» está en un formato que este navegador no sabe leer.'); if(!V) return; continue; }
      const v = Object.assign(origen(f, url, dur), { pos:0, ins:[], sel:0, so:[{ a:0, b:dur, v:1 }], sos:0, mu:[], mus:-1, tx:[], txs:-1, des:[], z:1, off:0 }); v.tr = [{ s:v, a:0, b:dur, ll:false }]; coloca(v); L.push(v); n = L.length - 1; pista = 'v';
    }
    pintar();
  }

  /* ---------- Insertar una foto o un trozo de otro vídeo ---------- */
  function insertar(){
    para(); const v = act(); let w = v.pos < .1 ? 'ini' : v.pos > v.tot - .1 ? 'fin' : 'raya'; const d = hoja(''), pinta = () => { d.firstChild.innerHTML = `<h3>＋ Añadir al vídeo</h3><b>1. ¿Dónde lo pongo?</b><div class="vgs d">${[['ini', 'pini', 'Delante'], ['raya', 'pmed', 'En la raya<br>' + T(v.pos, 1)], ['fin', 'pfin', 'Detrás']].map(([k, i, a]) => `<button data-w="${k}" class="vg${w === k ? ' on' : ''}">${IC(i)}<span>${a}</span></button>`).join('')}</div><b>2. ¿Qué añado?</b><div class="vgs" style="grid-template-columns:1fr 1fr"><button class="vg" data-q="v">${IC('video')}<span>Un vídeo</span></button><button class="vg" data-q="f">${IC('foto')}<span>Fotos</span></button></div><button class="vb" data-no>Cancelar</button>`; }; pinta();
    d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); if(b.dataset.w){ w = b.dataset.w; pinta(); return; } d.remove(); rell = null; if(!b.dataset.q) return; if(w !== 'raya') v.pos = w === 'ini' ? 0 : v.tot; tiempo(); buscar(); q(b.dataset.q === 'f' ? '#viIf' : '#viIv').click(); };
  }
  async function leeFoto(f){
    const u = URL.createObjectURL(f); let i = new Image(), w, h, c0; i.src = u; try{ await i.decode(); w = i.naturalWidth; h = i.naturalHeight; c0 = i; }catch(e){ if(typeof Foto === 'undefined' || !Foto.leer) throw e; const r = await Foto.leer(f); c0 = r.c; w = r.w; h = r.h; }   // .heic en Chrome: lo sabe abrir el botón Foto
    const e = Math.min(1, 2560 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * e)); c.height = Math.max(2, Math.round(h * e)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c0, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const k = 300 / Math.max(c.width, c.height), m = document.createElement('canvas'); m.width = Math.max(2, c.width * k); m.height = Math.max(2, c.height * k); m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); return { foto:true, img:c, nom:f.name.replace(/\.[^.]+$/, '') || 'Foto', dur:1e6, minis:[{ t:0, c:m }], onda:[] };
  }
  async function insertaFotos(fs){
    const v = act(); if(!fs.length || !v || !V) return; const h = hoja('<h3>⏳ Abriendo…</h3>'), S = []; let mal = 0; for(const f of fs){ try{ S.push(await leeFoto(f)); }catch(e){ console.warn(e); mal++; } } h.remove(); if(!V) return;
    if(S.length){ v.ins.push(...S); let i = 0; const he = rell; rell = null; const hi = v.tr.indexOf(he); if(hi >= 0){ const d = (he.b - he.a) / S.length; cambia(v, () => { v.tr.splice(hi, 1, ...S.map(s => ({ s, a:0, b:d, en:0, ll:false }))); }); irA(v, hi); nota('✅ Puesto en el hueco'); } else cambia(v, () => { i = mete(v, v.pos, S.map(s => ({ s, a:0, b:3, ll:false })), [{ a:0, b:3 * S.length, v:1 }]); }); if(hi < 0) irA(v, i); if(hi < 0) nota(S.length > 1 ? '✅ Fotos puestas: 3 segundos cada una' : '✅ Foto puesta: 3 segundos. Abajo puedes cambiarlo'); }
    if(mal) await aviso('No se puede abrir', 'Alguna foto está en un formato que este navegador no sabe leer. Prueba con .jpg o .png.');
  }
  const irA = (v, i) => { v.pos = v.tr[i].en + .001; v.sel = i; pista = 'v'; panel(); tiempo(); buscar(); };
  async function insertaVideo(f){
    const v = act(), he = rell; rell = null; if(!v || !V) return; const esp = hoja('<h3>⏳ Abriendo…</h3>'), url = URL.createObjectURL(f), dur = await mide(url); esp.remove(); if(!V) return; if(!dur){ URL.revokeObjectURL(url); aviso('No se puede abrir', '«' + e_(f.name) + '» está en un formato que este navegador no sabe leer.'); return; }
    const paso = dur > 60 ? .1 : .05, r = [0, dur], d = hoja(`<h3>🎬 ¿Qué trozo quieres?</h3><video class="vi-pre" src="${url}" playsinline webkit-playsinline preload="auto"></video><label class="vi-vo">Desde<input type="range" min="0" max="${dur}" step="${paso}" value="0" data-r="0" aria-label="Desde"><em></em></label><label class="vi-vo">Hasta<input type="range" min="0" max="${dur}" step="${paso}" value="${dur}" data-r="1" aria-label="Hasta"><em></em></label><p id="viDu"></p><div class="vi-dos"><button class="vb" data-ve>▶︎ Ver el trozo</button></div><div class="vi-dos"><button class="vb" data-no>Cancelar</button><button class="vb pri" data-ok>＋ Insertar</button></div>`), z = d.querySelector('video'), R = [...d.querySelectorAll('input')]; let vuelo = false, quiere = null, hasta = false;
    const di = () => { R.forEach((x, i) => { x.value = r[i]; x.nextElementSibling.textContent = T(r[i], 1); }); d.querySelector('#viDu').innerHTML = `Entrará un trozo de <b>${T(r[1] - r[0], 1)}</b>`; }, salta = () => { if(vuelo || quiere == null) return; const t = quiere; quiere = null; vuelo = true; z.currentTime = Math.min(t, dur - .03); };
    z.onseeked = () => { vuelo = false; salta(); }; z.onloadedmetadata = () => { quiere = 0; salta(); }; z.ontimeupdate = () => { if(hasta && z.currentTime >= r[1]) { z.pause(); hasta = false; } }; z.onpause = z.onplay = () => { d.querySelector('[data-ve]').textContent = z.paused ? '▶︎ Ver el trozo' : '⏸ Parar'; };
    R.forEach((x, i) => { x.oninput = () => { hasta = false; z.pause(); r[i] = +x.value; if(i) r[0] = Math.min(r[0], Math.max(0, r[1] - .2)), r[1] = Math.max(r[1], Math.min(dur, .2)); else r[1] = Math.max(r[1], Math.min(dur, r[0] + .2)), r[0] = Math.min(r[0], Math.max(0, dur - .2)); di(); quiere = r[i]; salta(); }; }); di();
    d.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); if('ve' in b.dataset){ if(!z.paused){ z.pause(); return; } vuelo = false; quiere = null; z.currentTime = r[0]; hasta = true; z.play().catch(() => {}); return; }
      z.pause(); z.removeAttribute('src'); z.load(); d.remove(); if('no' in b.dataset){ URL.revokeObjectURL(url); return; }
      const s = origen(f, url, dur); v.ins.push(s); let i = 0; cambia(v, () => { const hu = v.tr.indexOf(he) >= 0 ? he : null, t0 = hu && { a:hu.en, b:fin_(hu), l:v.tx }; if(hu) v.tx = []; i = mete(v, hu ? hu.en : v.pos, [{ s, a:r[0], b:r[1], ll:false }], [{ a:0, b:r[1] - r[0], v:1 }]); if(hu){ quitaRango(v, hu.en, fin_(hu)); v.sel = i; v.tx = t0.l; const dif = r[1] - r[0] - (t0.b - t0.a); v.tx.forEach(z => { if(!z.todo && z.en >= t0.b - .001) z.en += dif; else if(!z.todo && z.en > t0.a) z.en = Math.min(z.en, t0.b + dif - .1); }); } }); el_(s); irA(v, i); minis(s); onda(s); nota('✅ Trozo puesto'); };
  }

  /* ---------- Pantalla ---------- */
  function pintar(){
    if(!V) return; const v = act(), C = q('#viC'), Z = q('#viP'); cancelAnimationFrame(raf); P.son = false; P.x = null; sueltaEl();
    Z.hidden = !v; Z.style.display = v ? '' : 'none';
    C.classList.toggle('con', !!v); q('#viH').hidden = !!v; q('#viH').style.display = v ? 'none' : ''; q('#viFs').hidden = q('#viDes').hidden = !v; if(!v){ C.innerHTML = `<div class="vi-vacio">${icono('video')}<p>Elige un vídeo. Podrás quitarle trozos, meterle fotos u otros vídeos, cambiar el sonido y ponerle música. Tu vídeo original no se toca.</p><button class="vb pri" data-vi="mas">＋ Elegir vídeos</button></div>`; return; }
    q('#viFs').innerHTML = `<button data-vi="cuales" class="on" aria-label="Cambiar de vídeo o empezar otro">🎬 ${e_(v.nom)} ▾</button>`;
    C.innerHTML = `<div class="vi-pant"><div class="vi-mar" id="viMar"><canvas id="viImg"></canvas></div><canvas id="viFoto" hidden></canvas><canvas id="viTx"></canvas></div>
      <div class="vi-m"><button class="vb" data-vi="ini" aria-label="Ir al principio">⏮</button><button class="vb" data-vi="mv" data-d="-1" aria-label="Un segundo atrás">−1 s</button><button class="vb" data-vi="mv" data-d="-0.1" aria-label="Un poquito atrás">−0,1</button><button class="vb osc" data-vi="play" id="viPlay">▶︎ Ver</button><button class="vb" data-vi="mv" data-d="0.1" aria-label="Un poquito adelante">+0,1</button><button class="vb" data-vi="mv" data-d="1" aria-label="Un segundo adelante">+1 s</button><button class="vb" data-vi="z" data-d="0.5" aria-label="Ver la tira más pequeña">🔍−</button><button class="vb" data-vi="z" data-d="2" aria-label="Ver la tira más grande">🔍+</button></div>
      <canvas id="viLin" role="slider" aria-label="Línea de tiempo: desliza para mover la raya"></canvas>
      <div class="vi-pes"><button data-vi="pista" data-p="v"><i>🎬</i>Vídeo</button><button data-vi="pista" data-p="t"><i>🔤</i>Textos</button><button data-vi="pista" data-p="s"><i>🔊</i>Sonido</button><button data-vi="pista" data-p="m"><i>🎵</i>Música</button></div><div id="viPan"></div>`;
    const mar = q('#viMar'); el_(v).d.id = 'viVid'; lineaToques(q('#viLin')); if(TX) txToques(q('#viTx')); marco(); panel(); ponFoto(); buscar(); [...new Set([v, ...v.tr.map(x => x.s)])].forEach(s => { if(!s.foto){ el_(s); minis(s); onda(s); } }); tiempo();
    const bucle = () => { if(!V || q('#viMar') !== mar) return; if(P.son) paso(v); raf = requestAnimationFrame(bucle); }; raf = requestAnimationFrame(bucle);
  }
  function tiempo(){ if(!V) return; const v = act(); if(!v || !q('#viT')) return; q('#viT').textContent = T(v.pos, 1); q('#viTo').textContent = T(v.tot, 1); dibuja(); pintaTx(); }

  /* ---------- Cada origen tiene su <video>; se enseña el que toca ---------- */
  function el_(s){
    if(s.el) return s.el; const d = document.createElement('video'), E = s.el = { d, vuelo:false, quiere:null, basto:false, t:0, g:null }; d.playsInline = true; d.setAttribute('playsinline', ''); d.setAttribute('webkit-playsinline', ''); d.preload = 'auto'; q('#viMar').prepend(d); d.src = s.url; d.load();
    d.onloadedmetadata = () => { E.vuelo = false; E.quiere = null; if(act() === s){ s.fw = d.videoWidth; s.fh = d.videoHeight; marco(); } buscar(); }; d.onseeked = () => { E.vuelo = false; clearTimeout(E.t); buscar(); };
    d.onpause = () => { if(s.el === E && P.son && P.x && P.x.s === s && !d.seeking && !d.ended && !E.cambia) para(); }; d.onended = () => { if(P.son && P.x && P.x.s === s) pasa(act()); };
    d.onerror = () => { if(s.el === E && d.error) nota('Este vídeo no se puede ver aquí, pero sí cortar'); }; return E;
  }
  function sueltaEl(){ L.forEach(v => [v, ...v.ins].forEach(s => { const E = s.el; if(!E) return; s.el = null; clearTimeout(E.t); E.d.onpause = E.d.onended = E.d.onseeked = E.d.onerror = E.d.onloadedmetadata = null; E.d.pause(); E.d.removeAttribute('src'); E.d.load(); E.d.remove(); })); }
  // el marco tiene la forma del vídeo principal: lo que insertes se verá igual que al guardar
  function marco(){ const v = act(), m = V && q('#viMar'); if(!v || !m) return; const W = m.parentNode.clientWidth, H = m.parentNode.clientHeight, r = v.fw && v.fh ? v.fw / v.fh : W / H, w = Math.min(W, H * r), h = w / r; Object.assign(m.style, { width:w + 'px', height:h + 'px', left:(W - w) / 2 + 'px', top:(H - h) / 2 + 'px' }); const X = q('#viTx'); if(X){ Object.assign(X.style, { width:w + 'px', height:h + 'px', left:(W - w) / 2 + 'px', top:(H - h) / 2 + 'px' }); pintaTx(); } if(P.ve && P.ve.s.foto) muestra(P.ve, true); }
  const alCambiar = () => { marco(); dibuja(); };
  function dibujaFoto(x, W, H, t){   // foto entera sobre ella misma borrosa, o llenando la pantalla
    const i = t.s.img, k = Math.max(W / i.width, H / i.height), cubre = (c, a) => a.drawImage(i, (W - i.width * k) / 2 * c, (H - i.height * k) / 2 * c, i.width * k * c, i.height * k * c); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if(t.s.hueco){ x.fillStyle = '#000'; x.fillRect(0, 0, W, H); return; } if(t.ll){ cubre(1, x); return; } const e = 36 / Math.max(W, H), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = Math.max(2, Math.round(W * e)); a.height = Math.max(2, Math.round(H * e)); const ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; cubre(a.width / W, ax); b.width = a.width * 5; b.height = a.height * 5; const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, b.width, b.height);
    x.drawImage(b, 0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, W, H); const s = Math.min(W / i.width, H / i.height); x.drawImage(i, (W - i.width * s) / 2, (H - i.height * s) / 2, i.width * s, i.height * s);
  }
  function muestra(t, ya){
    const m = V && q('#viMar'); if(!m || !t) return; const c = q('#viImg'), an = P.ve; P.ve = t; if(!ya && an && an.s === t.s && P.vll === t.ll && (t.s.foto ? c : t.s.el.d).classList.contains('ve')) return; P.vll = t.ll;
    m.querySelectorAll('.ve').forEach(x => x.classList.remove('ve')); if(t.s.foto){ const D = Math.min(2, devicePixelRatio || 1); c.width = Math.max(2, m.clientWidth * D); c.height = Math.max(2, m.clientHeight * D); dibujaFoto(c.getContext('2d'), c.width, c.height, t); c.classList.add('ve'); } else { const d = el_(t.s).d; d.classList.toggle('ll', t.ll); d.classList.add('ve'); }
  }

  /* ---------- Ver el vídeo: la raya manda ---------- */
  const P = { son:false, lista:false, arr:false, x:null, ve:null, ctx:null, fu:[], get d(){ const v = act(), t = this.x || (v && trozoEn(v, v.pos)); return t && t.s.el ? t.s.el.d : null; } };
  function ir(t){ const v = act(); if(!v) return; if(P.son) para(); v.pos = lim(t, 0, v.tot); tiempo(); ponFoto(); buscar(); }
  // Un salto cada vez: mientras el vídeo busca, solo se apunta el último sitio pedido
  function buscar(){
    const v = act(); if(!V || !v || P.son) return; const x = trozoEn(v, v.pos); if(x.s.foto){ muestra(x); quitaFoto(); return; }
    const E = el_(x.s), d = E.d; if(!d.readyState) return; muestra(x); if(E.vuelo) return; const t = Math.max(0, Math.min(x.a + v.pos - x.en, x.b - .02, x.s.dur - .02));
    if(E.quiere === t && !E.basto){ quitaFoto(); return; }
    E.quiere = t; E.basto = P.arr && !!d.fastSeek; E.vuelo = true; clearTimeout(E.t); E.t = setTimeout(() => { E.vuelo = false; buscar(); }, 5000);
    try{ if(E.basto) d.fastSeek(t); else d.currentTime = t; }catch(e){ E.vuelo = false; }
  }
  // Mientras el vídeo busca se enseña enseguida la miniatura más cercana
  function ponFoto(){ const v = act(), c = V && q('#viFoto'); if(!c) return; const x = trozoEn(v, v.pos), l = !x.s.foto && x.s.minis; if(!l || !l.length || x.ll){ c.hidden = true; return; } const t = x.a + v.pos - x.en, m = l.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a); if(!m.c) return; c.width = m.c.width; c.height = m.c.height; c.getContext('2d').drawImage(m.c, 0, 0); const M = q('#viMar').style; c.style.cssText = `left:${M.left};top:${M.top};width:${M.width};height:${M.height}`; c.hidden = false; }
  const quitaFoto = () => { const c = V && q('#viFoto'); if(c) c.hidden = true; };
  function botonPlay(){ const b = V && q('#viPlay'); if(b) b.textContent = !P.son ? '▶︎ Ver' : P.lista ? '⏸ Parar' : '⏳ Parar'; }
  function sonidoListo(){ const A = window.AudioContext || window.webkitAudioContext; try{ if(navigator.audioSession) navigator.audioSession.type = 'playback'; }catch(e){} if(!P.ctx) P.ctx = new A(); if(P.ctx.state !== 'running') P.ctx.resume().catch(() => {}); return P.ctx; }
  function play(){
    const v = act(); if(!v) return; if(P.son){ para(); buscar(); return; } if(v.pos >= v.tot - .05) v.pos = 0;
    const S = [...new Set(v.tr.map(x => x.s))].filter(s => !s.foto), x = trozoEn(v, v.pos), c = tocado(v) || S.some(s => s.el && s.el.g) ? sonidoListo() : null, gana = v.so.some(z => z.v !== 0 && z.v !== 1);
    // el iPhone solo deja sonar los vídeos que se han puesto en marcha con un toque: aquí se despiertan todos los que van a salir
    S.forEach(s => { const E = el_(s); E.calla = false; if(gana && c && !E.g){ try{ const m = c.createMediaElementSource(E.d); E.g = c.createGain(); m.connect(E.g); E.g.connect(c.destination); }catch(e){ console.warn(e); } } if(s !== x.s && !E.listo){ E.listo = true; const r = E.d.play(); E.d.pause(); if(r) r.catch(() => {}); } });
    P.son = true; arranca(v, x);
  }
  // empieza a verse el trozo x desde v.pos
  function arranca(v, x){
    P.x = x; P.lista = false; P.ut = null; P.uh = P.em = performance.now(); P.ne = 0; [...new Set(v.tr.map(t => t.s))].forEach(s => { if(s.el && s !== x.s && !s.el.d.paused) s.el.d.pause(); }); 
    if(x.s.foto){ muestra(x); quitaFoto(); P.h0 = performance.now(); P.p0 = v.pos; P.lista = true; botonPlay(); return; }
    const E = el_(x.s), d = E.d, t = x.a + v.pos - x.en; E.listo = true; E.vuelo = false; clearTimeout(E.t); E.quiere = null; E.basto = false; E.pre = null; const salta = Math.abs(d.currentTime - t) > .045 || d.seeking; if(salta && Math.abs(d.currentTime - t) > .001) d.currentTime = t; muestra(x);
    volumen(v, E); botonPlay(); const mal = e => { if(P.x !== x || !P.son || !e || e.name === 'AbortError') return; if(e.name === 'NotAllowedError' && !d.muted){ d.muted = true; E.calla = true; const r = d.play(); if(r) r.catch(mal); return; } para(); nota('No se puede reproducir aquí'); }, r = d.play(); r && r.catch(mal);   // si el móvil no deja que suene, al menos se ve
  }
  function pasa(v){   // se acaba un trozo: viene el siguiente
    const x = P.x, y = v.tr[v.tr.indexOf(x) + 1]; if(!y){ v.pos = v.tot; para(); tiempo(); return; }
    v.pos = y.en; if(y.s === x.s && !y.s.foto && Math.abs(y.a - x.b) < .002 && !y.s.el.d.ended){ P.x = y; muestra(y); return; }
    if(y.s === x.s && !y.s.foto) musicaPara(); arranca(v, y);
  }
  function para(){ if(!P.son) return; const x = P.x; P.son = false; P.x = null; musicaPara(); if(x && x.s.el){ x.s.el.d.pause(); x.s.el.quiere = null; } botonPlay(); buscar(); }
  function volumen(v, E){ const x = volDe(v, v.pos); if(E.g){ E.d.muted = false; E.g.gain.value = x; } else E.d.muted = x === 0 || !!E.calla; }
  function paso(v){   // en cada imagen mientras se ve
    const x = P.x, ya = performance.now(); if(!x || !v.tr.includes(x)){ para(); return; } const f = fin_(x);
    if(x.s.foto){ const t = P.p0 + (ya - P.h0) / 1000; v.pos = Math.min(t, f); if(t >= f){ pasa(v); return; } }
    else {
      const E = x.s.el, d = E.d; if(d.seeking){ if(P.lista) musicaPara(); return; } const t = d.currentTime;
      if(t !== P.ut){ if(P.ut != null && t > P.ut && !P.lista){ P.lista = true; botonPlay(); } P.ut = t; P.uh = ya; } else if(P.lista && ya - P.uh > 400){ P.lista = false; musicaPara(); botonPlay(); }   // ¿avanza de verdad? (Safari no siempre avisa)
      if(ya - (P.uh || ya) > 700 && ya - P.em > 700 && P.ne < 6){ P.em = ya; P.ne++; d.currentTime = t + (P.ne % 2 ? .002 : -.001); const r = d.play(); if(r) r.catch(() => {}); return; }   // se ha quedado parado al empezar: un empujoncito
      const r = x.en + t - x.a; if(P.lista || Math.abs(r - v.pos) < .5) v.pos = lim(r, x.en, f); quitaFoto(); if(t >= x.b - .012 && (P.lista || Math.abs(t - x.b) < .3)){ pasa(v); return; } volumen(v, E);
    }
    // el siguiente, si es otro vídeo, se coloca un poco antes: así entra sin esperar
    const y = v.tr[v.tr.indexOf(x) + 1]; if(y && !y.s.foto && y.s !== x.s && f - v.pos < 1.6){ const E = el_(y.s); if(E.pre !== y && E.d.readyState){ E.pre = y; if(Math.abs(E.d.currentTime - y.a) > .045) E.d.currentTime = y.a; } }
    if(v.mu.length && P.lista) musicaSigue(v, v.pos); else musicaPara(); tiempo(); sigueRaya(v);
  }
  function musicaPara(){ P.fu.forEach(s => { try{ s.stop(); }catch(e){} }); P.fu = []; P.m0 = null; }
  function musicaSigue(v, r){
    const c = P.ctx; if(!c || c.state !== 'running') return;
    if(P.m0){ if(Math.abs(c.currentTime - P.m0.c - (r - P.m0.r)) < .12) return; musicaPara(); }
    P.m0 = { c:c.currentTime, r };
    musica(v).forEach(({ m, a, b }) => { if(b <= r) return; const s = c.createBufferSource(), g = c.createGain(), en = c.currentTime + Math.max(0, a - r), ya = Math.max(0, r - a), f = m.f ? Math.min(1, (b - a) / 3) : 0, vv = x => m.v * (f ? Math.min(1, x / f, (b - a - x) / f) : 1);
      s.buffer = m.buf; if(m.rep){ s.loop = true; s.loopStart = m.de; s.loopEnd = m.de + m.dur; } s.connect(g); g.connect(c.destination); g.gain.setValueAtTime(Math.max(0, vv(ya)), en); if(f){ if(ya < f) g.gain.linearRampToValueAtTime(m.v, en + f - ya); const z = b - a - f; if(ya < z) g.gain.setValueAtTime(m.v, en + z - ya); g.gain.linearRampToValueAtTime(0, en + b - a - ya); }
      s.start(en, m.de + (m.rep ? ya % m.dur : ya)); s.stop(en + b - a - ya); P.fu.push(s); });
  }

  /* ---------- Línea de tiempo (un solo dibujo) ---------- */
  const MG = 16, FI = { r:26, v:52, t:27, s:36, m:32, e:4 }; let dibP = 0;
  const filas_ = (l, fin) => { const f = []; l.forEach(m => { const a = m.en, b = fin(m); let k = f.findIndex(z => z.every(([x, y]) => b <= x || a >= y)); if(k < 0){ k = f.length; f.push([]); } f[k].push([a, b]); m.fila = k; }); return Math.max(1, f.length); }, filas = v => filas_(v.mu.filter(m => !m.o), m => finM(v, m)), filasS = v => { const f = [haySon(v) ? v.so.filter(z => !z.q).map(z => [z.a, z.b]) : []]; v.mu.filter(m => m.o).forEach(m => { const a = m.en, b = finM(v, m); let k = f.findIndex(z => z.every(([x, y]) => b <= x + .01 || a >= y - .01)); if(k < 0){ k = f.length; f.push([]); } f[k].push([a, b]); m.fila = k; }); return f.length; }, filasT = v => filas_(v.tx, t => Math.min(v.tot, t.en + t.dur));
  const finM = (v, m) => Math.min(v.tot, m.en + (m.rep ? 1e9 : m.dur));
  const geo = v => { const W = q('#viLin').clientWidth, pps = (W - 2 * MG) * v.z / v.tot, vis = (W - 2 * MG) / pps; v.off = lim(v.off, 0, Math.max(0, v.tot - vis)); return { W, pps, vis, x:t => MG + (t - v.off) * pps, t:x => (x - MG) / pps + v.off }; };
  function sigueRaya(v){ if(v.z <= 1) return; const g = geo(v); if(v.pos < v.off || v.pos > v.off + g.vis * .92) v.off = v.pos - g.vis * .1; }
  const dibuja = () => { if(!dibP) dibP = requestAnimationFrame(() => { dibP = 0; dibujaYa(); }); };
  function dibujaYa(){
    const v = V && act(), c = V && q('#viLin'); if(!v || !c || !c.clientWidth) return; const nf = filas(v), ht = v.tx.length ? filasT(v) * (FI.t + FI.e) : 18 + FI.e, hs = filasS(v) * (FI.s + FI.e), hm = v.mu.some(m => !m.o), H = FI.r + FI.v + ht + hs + FI.e * 2 + (hm ? nf * (FI.m + FI.e) : 18 + FI.e), D = Math.min(3, devicePixelRatio || 1), g = geo(v);
    if(c.width !== Math.round(g.W * D) || c.height !== Math.round(H * D)){ c.width = Math.round(g.W * D); c.height = Math.round(H * D); c.style.height = H + 'px'; }
    const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.fillStyle = '#2b2b30'; x.fillRect(0, 0, g.W, H); x.font = '700 11px system-ui,sans-serif'; x.textBaseline = 'middle';
    const caja = (a, b, y, h) => { const X = Math.max(-9, g.x(a)), W = Math.min(g.W + 9, g.x(b)) - X; return [X, y, Math.max(1, W), h]; }, rr = (r, R) => { x.beginPath(); if(x.roundRect) x.roundRect(r[0], r[1], r[2], r[3], Math.min(R, r[2] / 2)); else x.rect(...r); };
    // regla
    const pa = [.1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(p => p * g.pps > 52) || 1200; x.fillStyle = '#c9c9d0'; for(let t = Math.floor(v.off / pa) * pa; t < v.off + g.vis + pa; t += pa){ if(t > v.tot + .001) break; const X = g.x(t); x.fillRect(X, 17, 1, 6); x.textAlign = t < pa / 2 ? 'left' : 'center'; x.fillText(T(t, pa < 1), X, 9); }
    // vídeo
    let y = FI.r; const Yv = y, corre = (t, h, f) => { const X0 = g.x(t.en), X1 = g.x(fin_(t)); if(X1 < 0 || X0 > g.W) return; x.save(); rr(caja(t.en, fin_(t), y, h), 9); x.clip(); f(X0, X1); x.restore(); };
    v.tr.forEach(t => corre(t, FI.v, (X0, X1) => { x.fillStyle = '#55555c'; x.fillRect(Math.max(0, X0), y, Math.min(g.W, X1) - Math.max(0, X0), FI.v); if(t.s.hueco){ x.fillStyle = '#000'; x.fillRect(Math.max(0, X0), y, Math.min(g.W, X1) - Math.max(0, X0), FI.v); if(X1 - X0 > 58){ x.fillStyle = '#a9a9b2'; x.textAlign = 'center'; x.fillText('hueco', (Math.max(0, X0) + Math.min(g.W, X1)) / 2, y + FI.v / 2 + 6); } return; } const l = t.s.minis; if(!l || !l.length) return; const m0 = l.find(m => m.c), an = m0 ? Math.max(26, FI.v * Math.min(1.5, m0.c.width / m0.c.height)) : 46;
      for(let i = Math.max(0, Math.floor(-X0 / an)); ; i++){ const X = X0 + i * an; if(X > g.W || X > X1) break; const q = t.a + (X + an / 2 - X0) / g.pps, m = l.reduce((a, b) => Math.abs(b.t - q) < Math.abs(a.t - q) ? b : a); if(!m.c) continue; const s = Math.max(an / m.c.width, FI.v / m.c.height), w = an / s, h = FI.v / s; x.drawImage(m.c, (m.c.width - w) / 2, (m.c.height - h) / 2, w, h, X, y, an + .5, FI.v); } }));
    const raya = (r, col) => { x.save(); rr(r, 8); x.clip(); x.fillStyle = 'rgba(70,0,0,.66)'; x.fillRect(...r); x.strokeStyle = 'rgba(255,90,80,.55)'; x.lineWidth = 5; x.beginPath(); for(let k = r[0] - r[3]; k < r[0] + r[2] + 8; k += 15){ x.moveTo(k, r[1] + r[3]); x.lineTo(k + r[3], r[1]); } x.stroke(); x.restore(); };
    v.tr.forEach((t, i) => { const r = caja(t.en, fin_(t), y, FI.v), su = v.tr.length > 1 && pista === 'v' && i === v.sel; x.lineWidth = 3; x.setLineDash(t.s.hueco ? [6, 4] : []); x.strokeStyle = su ? '#ffc400' : t.s.hueco ? '#a9a9b2' : t.s === v ? '#35b566' : '#4aa3ff'; rr([r[0] + 1.5, r[1] + 1.5, Math.max(1, r[2] - 3), r[3] - 3], 8); x.stroke(); x.setLineDash([]); if(v.tr.length > 1 && r[2] > 20){ const an = t.s.foto && !t.s.hueco && r[2] > 42 ? 36 : 17; x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(r[0] + 5, r[1] + 5, an, 15); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(an > 20 ? i + 1 + ' 📷' : i + 1, r[0] + 5 + an / 2, r[1] + 13); } });
    // textos
    y += FI.v + FI.e; const Yt = y; if(!v.tx.length){ x.setLineDash([5, 4]); x.strokeStyle = '#77777f'; x.lineWidth = 1.5; rr([MG, y + 1, g.W - 2 * MG, 16], 6); x.stroke(); x.setLineDash([]); x.fillStyle = '#c9c9d0'; x.textAlign = 'left'; x.fillText('🔤 Aquí van los textos y los títulos', MG + 10, y + 9.5); }
    v.tx.forEach((t, i) => { const yy = Yt + t.fila * (FI.t + FI.e), r = caja(t.en, Math.min(v.tot, t.en + t.dur), yy, FI.t), su = pista === 't' && i === v.txs; x.save(); rr(r, 7); x.clip(); x.fillStyle = '#8a5a12'; x.fillRect(...r); if(su){ x.fillStyle = '#ffc400'; x.fillRect(r[0], yy, 11, FI.t); x.fillRect(r[0] + r[2] - 11, yy, 11, FI.t); } x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText((t.ado || t.fle ? '✨ ' : '') + (TX.vacio(t) ? 'Dibujo' : t.txt.replace(/\n/g, ' ')), Math.max(r[0], 0) + (su ? 16 : 7), yy + FI.t / 2 + .5); x.restore(); x.lineWidth = 2.5; x.strokeStyle = su ? '#ffc400' : '#d69a3a'; rr([r[0] + 1, r[1] + 1, Math.max(1, r[2] - 2), r[3] - 2], 6); x.stroke(); });
    // sonido del vídeo
    y += ht; const Ys = y; let lee = false;
    v.tr.forEach(t => corre(t, FI.s, (X0, X1) => { x.fillStyle = t.s.foto ? '#2f3b41' : '#16465c'; x.fillRect(Math.max(0, X0), y, Math.min(g.W, X1) - Math.max(0, X0), FI.s); const o = t.s.onda; if(!t.s.foto && !o) lee = true; if(!o || !o.length) return; const my = y + FI.s / 2;
      for(let X = Math.max(0, X0); X < Math.min(g.W, X1); X += 2){ const q = g.t(X), z = t.a + q - t.en, i = Math.floor(z * 50), j = Math.max(i + 1, Math.floor((z + 2 / g.pps) * 50)); let p = 0; for(let k = i; k < j; k++) p = Math.max(p, o[k] || 0); const vol = volDe(v, q), h = Math.max(1, Math.min(1, p / 255 * vol) * (FI.s - 8)); x.fillStyle = vol ? '#6fd0f5' : '#5d7c89'; x.fillRect(X, my - h / 2, 1.4, h); } }));
    if(!haySon(v)){ if(v.mu.some(m => m.o && !m.fila)){} else { x.fillStyle = '#cfe9f5'; x.textAlign = 'left'; x.fillText(lee ? '⏳ Leyendo el sonido…' : '🔊 Este vídeo no tiene sonido', Math.max(MG + 8, g.x(0) + 8), y + FI.s / 2); } }
    else v.so.forEach((t, i) => { const r = caja(t.a, t.b, y, FI.s), su = pista === 's' && !esS(v) && i === v.sos; if(t.q){ x.fillStyle = '#2b2b30'; x.fillRect(r[0] - .5, r[1] - .5, r[2] + 1, r[3] + 1); x.setLineDash([5, 4]); x.lineWidth = 1.5; x.strokeStyle = su ? '#ffc400' : '#77777f'; rr([r[0] + 1.5, r[1] + 1.5, Math.max(1, r[2] - 3), r[3] - 3], 7); x.stroke(); x.setLineDash([]); return; } if(!t.v) raya(r); x.lineWidth = 2.5; x.strokeStyle = su ? '#ffc400' : t.v ? '#2f8db3' : '#d8372f'; rr([r[0] + 1.5, r[1] + 1.5, Math.max(1, r[2] - 3), r[3] - 3], 7); x.stroke(); if(r[2] > 46 && t.v !== 1){ x.fillStyle = 'rgba(0,0,0,.7)'; x.textAlign = 'left'; const s = t.v ? pc(t.v) : '🔇', w = x.measureText(s).width; x.fillRect(Math.max(r[0], 0) + 5, y + 5, w + 8, 15); x.fillStyle = '#fff'; x.fillText(s, Math.max(r[0], 0) + 9, y + 13); } });
    // audios añadidos
    y += hs; const Ym = y; if(!hm){ x.setLineDash([5, 4]); x.strokeStyle = '#77777f'; x.lineWidth = 1.5; rr([MG, y + 1, g.W - 2 * MG, 16], 6); x.stroke(); x.setLineDash([]); x.fillStyle = '#c9c9d0'; x.textAlign = 'left'; x.fillText('🎵 Aquí va la música o el sonido que añadas', MG + 10, y + 9.5); }
    v.mu.forEach((m, i) => { const yy = m.o ? Ys + m.fila * (FI.s + FI.e) : Ym + m.fila * (FI.m + FI.e), al = m.o ? FI.s : FI.m, r = caja(m.en, finM(v, m), yy, al), su = (m.o ? pista === 's' && esS(v) : pista === 'm') && i === v.mus; x.save(); rr(r, 8); x.clip(); x.fillStyle = m.o ? (m.v ? '#1d5f80' : '#4b5257') : m.v ? '#6b3f86' : '#55505a'; x.fillRect(...r); const X0 = g.x(m.en), my = yy + al / 2; x.fillStyle = m.o ? '#8fdcfa' : '#e0b9f7'; for(let X = Math.max(0, X0); X < r[0] + r[2]; X += 2){ let t = (X - X0) / g.pps; if(m.rep) t %= m.dur; const p = m.onda[Math.floor((m.de + t) * 50)] || 0, h = Math.max(1, Math.min(1, p / 255 * m.v) * (al - 8)); x.globalAlpha = .55; x.fillRect(X, my - h / 2, 1.4, h); } x.globalAlpha = 1;
      x.fillStyle = '#ffd54a'; x.fillRect(X0, yy, 20, al); x.fillStyle = '#3a2a00'; x.textAlign = 'center'; x.font = '900 13px system-ui'; x.fillText('⇔', X0 + 10, my); x.font = '700 11px system-ui,sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left'; x.shadowColor = '#000'; x.shadowBlur = 3; x.fillText((m.v ? m.v === 1 ? '' : pc(m.v) + ' ' : '🔇 ') + m.nom, Math.max(X0 + 26, 8), my); x.shadowBlur = 0; x.restore(); x.lineWidth = 2.5; x.strokeStyle = su ? '#ffc400' : m.o ? (m.v ? '#4db4dc' : '#d8372f') : m.v ? '#9a6bb8' : '#d8372f'; rr([r[0] + 1, r[1] + 1, Math.max(1, r[2] - 2), r[3] - 2], 7); x.stroke(); });
    if(v._g){ const G = v._g, R = caja(G.en, Math.min(v.tot, G.en + G.d), Ys, FI.s); x.globalAlpha = .82; x.fillStyle = '#ffc400'; rr(R, 8); x.fill(); x.globalAlpha = 1; x.fillStyle = '#3a2a00'; x.textAlign = 'left'; x.fillText('⇔ ' + T(G.en, 1), Math.max(R[0], 0) + 9, Ys + FI.s / 2); }
    // la raya
    const X = g.x(v.pos); x.fillStyle = '#111'; x.fillRect(X - 2.5, 14, 5, H); x.fillStyle = '#fff'; x.fillRect(X - 1.5, 14, 3, H); x.beginPath(); x.arc(X, 14, 11, 0, 7); x.fillStyle = '#e5201c'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke();
    v._y = { Yv, Yt, Ys, Ym };
  }
  function lineaToques(c){
    const D = new Map(); let modo = null, x0 = 0, y0 = 0, movido = false, pin = null, auto = 0, lar = 0, largo = false;
    const pt = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const enBorde = X => { cancelAnimationFrame(auto); const v = act(), g = geo(v); if(v.z <= 1) return; const s = X < 26 ? -1 : X > g.W - 26 ? 1 : 0; if(!s) return; const k = () => { if(!modo) return; const v = act(); v.off += s * g.vis * .012; const h = geo(v); if(modo.k === 'raya'){ v.pos = lim(h.t(X), 0, v.tot); tiempo(); ponFoto(); buscar(); } else { modo.m.en = lim(h.t(X) - modo.d, 0, v.tot - .05); dibuja(); } auto = requestAnimationFrame(k); }; auto = requestAnimationFrame(k); };
    c.onpointerdown = e => { if(e.button) return; e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(x){} const v = act(), [X, Y] = pt(e); D.set(e.pointerId, [X, Y]); clearTimeout(lar);
      if(D.size === 2){ const [a, b] = [...D.values()], g = geo(v); if(modo && modo.k === 'raya') v.pos = modo.p0; modo = null; P.arr = false; pin = { d:Math.max(20, Math.abs(a[0] - b[0])), z:v.z, t:g.t((a[0] + b[0]) / 2) }; tiempo(); return; }
      if(D.size > 2) return; if(P.son) para(); x0 = X; y0 = Y; movido = false; const g = geo(v), m = v.mu.map((m, i) => i).filter(i => { const m = v.mu[i], h = m.o ? FI.s : FI.m, y = (m.o ? v._y.Ys : v._y.Ym) + m.fila * (h + FI.e); return Y >= y - 2 && Y <= y + h + 2 && X >= g.x(m.en) - 6 && X <= Math.max(g.x(finM(v, m)), g.x(m.en) + 20) + 4; }).sort((a, b) => (b === v.mus) - (a === v.mus))[0];
      if(m != null){ modo = { k:'mus', m:v.mu[m], d:g.t(X) - v.mu[m].en, antes:foto(v), i:m }; v.mus = m; v.sm = !!v.mu[m].o; pista = v.sm ? 's' : 'm'; dibuja(); return; }
      if(pista === 's' && !esS(v) && haySon(v) && Y >= v._y.Ys - 2 && Y <= v._y.Ys + FI.s + 2){ const z = v.so[v.sos], t = g.t(X); if(z && !z.q && t >= z.a && t <= z.b){ modo = { k:'so', z, i:v.sos, d:t - z.a }; return; } }
      const ti = Y >= v._y.Yt - 2 && Y < v._y.Ys - 3 ? v.tx.map((t, i) => i).filter(i => { const t = v.tx[i], y = v._y.Yt + t.fila * (FI.t + FI.e); return Y >= y - 2 && Y <= y + FI.t + 2 && X >= g.x(t.en) - 9 && X <= g.x(t.en + t.dur) + 9; }).sort((a, b) => (b === v.txs) - (a === v.txs))[0] : null;
      if(ti != null){ const t = v.tx[ti], A = g.x(t.en), B = g.x(t.en + t.dur), su = pista === 't' && ti === v.txs, m = Math.min(15, (B - A) / 3); modo = { k:'tx', t, i:ti, lado:su && X < A + m ? 'a' : su && X > B - m ? 'b' : '', d:g.t(X) - t.en, en:t.en, fin:t.en + t.dur, antes:foto(v) }; return; }
      modo = { k:'raya', p0:v.pos }; P.arr = true; const T0 = g.t(X); if(Y >= v._y.Yv && Y < v._y.Yt - 3 && T0 >= 0 && T0 <= v.tot) lar = setTimeout(() => { if(!modo || movido || D.size !== 1) return; modo = null; P.arr = false; largo = true; cancelAnimationFrame(auto); const k = v.tr.indexOf(trozoEn(v, lim(T0, 0, v.tot - .001))); v.pos = lim(v.pos, v.tr[k].en + .001, fin_(v.tr[k]) - .001); buscar(); menuTrozo(k); }, 480); v.pos = lim(g.t(X), 0, v.tot); tiempo(); ponFoto(); buscar(); };
    c.onpointermove = e => { if(!D.has(e.pointerId)) return; const v = act(), [X, Y] = pt(e); D.set(e.pointerId, [X, Y]); if(pin && D.size >= 2){ const [a, b] = [...D.values()]; zoom(v, pin.z * Math.max(20, Math.abs(a[0] - b[0])) / pin.d, pin.t, (a[0] + b[0]) / 2); return; }
      if(!modo) return; if(Math.abs(X - x0) > 5 || Math.abs(Y - y0) > 12){ movido = true; clearTimeout(lar); } const g = geo(v);
      if(modo.k === 'tx'){ if(!movido) return; const t = modo.t, pega = z => Math.abs(g.x(z) - g.x(v.pos)) < 7 ? v.pos : Math.abs(g.x(z) - g.x(0)) < 6 ? 0 : Math.abs(g.x(z) - g.x(v.tot)) < 6 ? v.tot : z; t.todo = false; if(modo.lado === 'a'){ t.en = lim(pega(g.t(X)), 0, modo.fin - .3); t.dur = modo.fin - t.en; } else if(modo.lado === 'b') t.dur = lim(pega(g.t(X)), t.en + .3, v.tot) - t.en; else t.en = lim(pega(g.t(X) - modo.d), 0, Math.max(0, v.tot - Math.min(t.dur, v.tot))); tiempo(); return; }
      if(modo.k === 'so'){ if(!movido) return; const z = modo.z; let t = lim(g.t(X) - modo.d, 0, v.tot - .05); if(Math.abs(g.x(t) - g.x(v.pos)) < 7) t = v.pos; else if(g.x(t) - g.x(0) < 6) t = 0; v._g = { en:t, d:z.b - z.a }; dibuja(); return; }
      if(modo.k === 'raya'){ v.pos = lim(g.t(X), 0, v.tot); tiempo(); ponFoto(); buscar(); } else if(movido){ let t = lim(g.t(X) - modo.d, 0, v.tot - .05); if(Math.abs(g.x(t) - g.x(v.pos)) < 7) t = v.pos; if(g.x(t) - g.x(0) < 6) t = 0; modo.m.en = t; dibuja(); } enBorde(X); };
    c.onpointerup = c.onpointercancel = e => { if(!D.has(e.pointerId)) return; const [X, Y] = pt(e); D.delete(e.pointerId); cancelAnimationFrame(auto); clearTimeout(lar); if(largo){ largo = false; largoT = performance.now(); return; } if(D.size < 2) pin = null; if(!modo) return; const k = modo, v = act(); modo = null; P.arr = false;
      if(k.k === 'tx'){ v.txs = k.i; pista = 't'; if(movido) guardaDes(v, k.antes); else { const t = k.t; v.pos = lim(geo(v).t(X), t.en + .001, Math.max(t.en + .001, t.en + t.dur - .02)); elige(v); tiempo(); ponFoto(); buscar(); } panel(); return; }
      const pon = (a, b) => { v.pos = lim(geo(v).t(X), a + .001, Math.max(a + .001, b - .001)); tiempo(); ponFoto(); buscar(); };
      if(k.k === 'mus'){ if(movido){ guardaDes(v, k.antes); panel(); } else { pon(k.m.en, finM(v, k.m)); panel(); if(e.type === 'pointerup') menuSon(k.m); } return; }
      if(k.k === 'so'){ const G = v._g; v._g = null; if(movido && G && e.type === 'pointerup' && Math.abs(G.en - k.z.a) > .02) despega(v, k.z, G.en); else if(!movido){ pon(k.z.a, k.z.b); panel(); if(e.type === 'pointerup') menuSon(k.z); } dibuja(); return; }
      if(!movido){ const p = Y >= v._y.Ym - 3 ? 'm' : Y >= v._y.Ys - 3 ? 's' : Y >= v._y.Yt - 3 ? 't' : Y >= v._y.Yv ? 'v' : pista; pista = p; elige(v); buscar(); panel(); if(p === 's' && e.type === 'pointerup' && haySon(v) && Y >= v._y.Ys - 3 && Y <= v._y.Ys + FI.s + 2) menuSon(v.so[v.sos]); return; }
      elige(v); buscar(); panel(); };
    c.onwheel = e => { e.preventDefault(); const v = act(), g = geo(v); if(e.ctrlKey || e.metaKey) zoom(v, v.z * Math.exp(-e.deltaY / 200), g.t(pt(e)[0]), pt(e)[0]); else { v.off += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / g.pps; dibuja(); } };
    c.oncontextmenu = e => e.preventDefault(); c.addEventListener('touchstart', e => e.preventDefault(), { passive:false });
  }
  function zoom(v, z, t, X){ const W = q('#viLin').clientWidth; v.z = lim(z, 1, Math.max(1, v.tot * 400 / (W - 2 * MG))); const pps = (W - 2 * MG) * v.z / v.tot; v.off = t - (X - MG) / pps; dibuja(); }
  function elige(v){ const i = v.tr.findIndex(x => v.pos < fin_(x)), j = v.so.findIndex(x => v.pos < x.b); if(i >= 0) v.sel = i; if(j >= 0) v.sos = j; v.sm = false; }

  /* ---------- Los botones de cada pista ---------- */
  function panel(){
    const v = act(), Q = q('#viPan'), y = q('#viC').scrollTop, y2 = Q.scrollTop, mis = Q.dataset.p === pista; Q.dataset.p = pista; V.querySelectorAll('.vi-pes button').forEach(b => b.classList.toggle('on', b.dataset.p === pista));
    const t = v.tr[v.sel] || v.tr[0], i = v.tr.indexOf(t), va = v.tr.length > 1;
    if(pista === 't') panelTx(v, Q);
    else if(pista === 'v') Q.innerHTML = `<div class="vgs">${bo('mas', 'Añadir', 'insertar')}${bo('cortar', 'Cortar', 'cortar')}${bo('antes', 'Quitar lo de antes', 'antes')}${bo('despues', 'Quitar lo de después', 'despues')}</div>
      ${va ? `<div class="vi-que">${t.s.hueco ? 'Hueco' : t.s.foto ? 'Foto' : 'Trozo'} ${i + 1} <small>${T(t.en, 1)} → ${T(fin_(t), 1)}</small></div><div class="vgs">${bo('juntar', t.s.hueco ? 'Quitar el hueco' : 'Borrar y juntar', 'fuera', `data-i="${i}"`)}${t.s.hueco ? bo('foto', 'Foto aquí', 'hf') + bo('video', 'Vídeo aquí', 'hv') : bo('hueco', 'Solo borrar', 'dejah')}${bo('izq', 'Ponerlo antes', 'mueve', `data-d="-1" data-i="${i}" ${i ? '' : 'disabled'}`)}${bo('der', 'Ponerlo después', 'mueve', `data-d="1" data-i="${i}" ${i < v.tr.length - 1 ? '' : 'disabled'}`)}${t.s !== v && !t.s.hueco ? bo('llena', 'Llenar la pantalla', 'llena', `data-i="${i}"`, t.ll ? 'on' : '') : ''}</div>${t.s.foto ? `<div class="vi-caj"><label class="vi-vo">Dura<input type="range" min="0.5" max="${Math.max(15, t.b)}" step="0.5" value="${t.b}" data-du="${i}" aria-label="Segundos que dura"><em>${String(Math.round(t.b * 10) / 10).replace('.', ',')} s</em></label></div>` : ''}<div class="vi-l">${v.tr.map((x, k) => `<div class="vi-f${k === i ? ' sel' : ''}" data-vi="trozo" data-i="${k}"><canvas width="156" height="88"></canvas><u>${k + 1}</u><small>${T(x.b - x.a, 1)}</small></div>`).join('')}</div>` : '<p class="vi-ay">Desliza el dedo por la tira para poner la raya roja, y pulsa <b>Cortar</b> donde empieza y donde acaba lo que no quieres.</p>'}`;
    else if(pista === 's'){ const mv = esS(v), a = mv ? v.mu[v.mus] : v.so[v.sos] || v.so[0], j = mv ? v.mus : v.so.indexOf(a), O = v.mu.map((m, k) => [m, k]).filter(([m]) => m.o), S = haySon(v) ? v.so : [], va = S.length + O.length > 1, todo = [...S.filter(x => !x.q), ...O.map(o => o[0])], cal = todo.every(x => !x.v);
      Q.innerHTML = !haySon(v) && !O.length && v.tr.every(x => x.s.foto || x.s.onda) ? '<p class="vi-ay">Este vídeo no tiene sonido. En <b>🎵 Música</b> le puedes poner uno.</p>' : `<div class="vgs">${bo('scortar', 'Cortar el sonido', mv ? 'mcortar' : 'scortar')}${bo(a.v ? 'mudo' : 'suena', a.q ? 'Volver a ponerlo' : a.v ? 'Callar este trozo' : 'Que se oiga', mv ? 'msil' : 'ssil', `data-i="${j}"`)}${bo('quitar', 'Eliminar', mv ? 'mquita' : 'squita', `data-i="${j}" ${a.q ? 'disabled' : ''}`)}${va && todo.length ? bo(cal ? 'suena' : 'mudo', cal ? 'Que se oiga todo' : 'Callarlo todo', 'stodo') : ''}${mv ? bo('mini', 'Empieza en la raya', 'maqui', `data-i="${j}"`) + bo('mfun', 'Entra y sale suave', 'mfun', `data-i="${j}"`, a.f ? 'on' : '') : ''}</div>
      ${a.q ? '' : `<div class="vi-caj"><label class="vi-vo">Volumen<input type="range" min="0" max="200" step="5" value="${Math.round(a.v * 100)}" data-vol="${mv ? 'm' : 's'}" data-i="${j}"><em>${pc(a.v)}</em></label></div>`}${va ? `<div class="vi-l">${S.map((x, k) => `<div class="vi-f${!mv && k === j ? ' sel' : ''}" data-vi="strozo" data-i="${k}"><b>${x.q ? '⬚' : x.v ? '🔊' : '🔇'} ${k + 1}</b><small>${x.q ? 'vacío' : T(x.a, 1) + ' → ' + T(x.b, 1)}</small></div>`).join('')}${O.map(([x, k], q) => `<div class="vi-f${mv && k === j ? ' sel' : ''}" data-vi="mtrozo" data-i="${k}"><b>${x.v ? '🔊' : '🔇'} movido ${q + 1}</b><small>${T(x.en, 1)} → ${T(finM(v, x), 1)}</small></div>`).join('')}</div>` : ''}<p class="vi-ay">En la tira: <b>toca</b> el sonido azul para cortarlo, callarlo o eliminarlo, y <b>arrastra</b> el trozo amarillo para llevarlo a otro sitio. La imagen no se corta.</p>`; }
    else { const M = v.mu.map((m, k) => [m, k]).filter(([m]) => !m.o); if(!M.some(([, k]) => k === v.mus)) v.mus = M.length ? M[0][1] : v.mu.length ? v.mus : -1; const m = M.length ? v.mu[v.mus] : null, j = v.mus; Q.innerHTML = `<div class="vgs">${bo('musica', 'Añadir música', 'maudio')}${bo('mcortar', 'Cortar la música', 'mcortar', m ? '' : 'disabled')}${m ? `${bo(m.v ? 'mudo' : 'suena', m.v ? 'Callar este trozo' : 'Que se oiga', 'msil', `data-i="${j}"`)}${bo('quitar', 'Eliminar', 'mquita', `data-i="${j}"`)}${bo('mini', 'Empieza en la raya', 'maqui', `data-i="${j}"`)}${bo('mrep', 'Repetir hasta el final', 'mrep', `data-i="${j}"`, m.rep ? 'on' : '')}${bo('mfun', 'Entra y sale suave', 'mfun', `data-i="${j}"`, m.f ? 'on' : '')}` : ''}</div>${m ? `<div class="vi-caj"><label class="vi-vo">Volumen<input type="range" min="0" max="200" step="5" value="${Math.round(m.v * 100)}" data-vol="m" data-i="${j}"><em>${pc(m.v)}</em></label></div><div class="vi-l">${M.map(([x, k]) => `<div class="vi-f${k === j ? ' sel' : ''}" data-vi="mtrozo" data-i="${k}"><b>${x.v ? '🎵' : '🔇'} ${e_(x.nom)}</b><small>${T(x.en, 1)} → ${T(finM(v, x), 1)}</small></div>`).join('')}</div>` : ''}
      <p class="vi-ay">${m ? 'En la tira: <b>arrastra</b> la música para moverla, y <b>tócala</b> para cortarla, callarla o eliminarla.' : 'Una canción, una grabación o el sonido de otro vídeo.'}</p>`; }
    if(pista === 'v') pintaTrozos(v); const se = Q.querySelector('.vi-l .sel'); if(se) se.parentNode.scrollLeft = se.offsetLeft - se.parentNode.offsetLeft - se.parentNode.clientWidth / 2 + se.offsetWidth / 2;
    Q.querySelectorAll('[data-vol]').forEach(r => { let antes = null; r.oninput = () => { const v = act(); antes = antes || foto(v); const o = (r.dataset.vol === 's' ? v.so : v.mu)[+r.dataset.i]; o.v = +r.value / 100; r.nextElementSibling.textContent = pc(o.v); if(r.dataset.vol === 'm') musicaPara(); else if(P.son && !P.g && o.v && o.v !== 1) para(); dibuja(); }; r.onchange = () => { if(antes){ guardaDes(act(), antes); antes = null; panel(); } }; });
    Q.querySelectorAll('[data-du]').forEach(r => { let antes = null; r.oninput = () => { const v = act(), i = +r.dataset.du; if(P.son) para(); antes = antes || foto(v); duraFoto(v, i, +r.value); r.nextElementSibling.textContent = r.value.replace('.', ',') + ' s'; v.pos = v.tr[i].en + .001; tiempo(); }; r.onchange = () => { if(antes){ guardaDes(act(), antes); antes = null; panel(); } }; });
    q('#viC').scrollTop = y; Q.scrollTop = mis ? y2 : 0;
    q('#viDes').disabled = !v.des.length; q('#viP').innerHTML = `<div class="vi-qd"><em id="viT"></em>de <span id="viTo"></span></div><button class="vb" data-vi="gif">${IC('gif')}Hacer gif</button><button class="vb pri" data-vi="guardar"><i>💾</i>Guardar</button>`;
    tiempo();
  }
  // la miniatura de cada trozo, en su tarjeta
  function pintaTrozos(v){ if(!V || pista !== 'v') return; V.querySelectorAll('.vi-f[data-vi="trozo"] canvas').forEach((c, k) => { const t = v.tr[k], x = c.getContext('2d'); if(!t) return; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); if(t.s.hueco) return; const l = (t.s.minis || []).filter(m => m.c); if(!l.length) return; const q = t.s.foto ? 0 : (t.a + t.b) / 2, m = l.reduce((a, b) => Math.abs(b.t - q) < Math.abs(a.t - q) ? b : a).c, e = Math.max(c.width / m.width, c.height / m.height); x.drawImage(m, (c.width - m.width * e) / 2, (c.height - m.height * e) / 2, m.width * e, m.height * e); }); }
  // Deshacer: se guarda cómo estaban las tres pistas (los audios no se copian, solo se apuntan)
  const foto = v => ({ tr:v.tr.map(x => ({ ...x })), so:v.so.map(x => ({ ...x })), mu:v.mu.map(x => ({ ...x })), sm:v.sm, tx:v.tx.map(x => ({ ...x })), txs:v.txs, sel:v.sel, sos:v.sos, mus:v.mus, p:pista });
  // alargar o acortar una foto: se añade o se quita por su final
  function duraFoto(v, i, d){ const x = v.tr[i], f = fin_(x), dif = d - (x.b - x.a); if(Math.abs(dif) < .01) return; if(dif < 0) quitaRango(v, f + dif, f); else { x.b += dif; const k = v.so.findIndex(z => f - .01 < z.b), z = v.so[k < 0 ? v.so.length - 1 : k]; z.b += dif; v.so.slice(v.so.indexOf(z) + 1).forEach(o => { o.a += dif; o.b += dif; }); v.mu.forEach(m => { if(m.en >= f - .001) m.en += dif; }); v.tx.forEach(m => { if(!m.todo && m.en >= f - .001) m.en += dif; }); coloca(v); } }
  const guardaDes = (v, a) => { v.des.push(a); if(v.des.length > 60) v.des.shift(); };
  const cambia = (v, f) => { if(P.son) para(); const a = foto(v); if(f() === false) return; guardaDes(v, a); coloca(v); panel(); ponFoto(); buscar(); };
  function corta(l, t, tr){ const de = x => tr ? x.en : x.a, i = l.findIndex(x => t > de(x) + .04 && t < de(x) + x.b - x.a - .04); if(i < 0) return -1; const x = l[i], p = tr ? x.a + t - x.en : t; l.splice(i, 1, { ...x, b:p }, x.s && x.s.foto ? { ...x, a:0, b:x.b - p } : { ...x, a:p }); return i + 1; }
  const YA = 'Ahí ya hay un corte. Mueve la raya a otro punto';
  async function clic(e){
    const b = e.target.closest('[data-vi]'); if(!b || (e.target.closest('.vi-vo') && b.classList.contains('vi-f'))) return; if(performance.now() - largoT < 350) return; const k = b.dataset.vi, v = act(), i = +b.dataset.i;
    if(k[0] === 't' && k[1] === 'x'){ clicTx(k, b, v, i); return; }
    if(k === 'cuales'){ para(); const d = hoja(`<h3>🎬 Tus vídeos</h3><div class="vi-o">${L.map((x, j) => `<button data-j="${j}" class="${j === n ? 'on' : ''}">🎬 ${e_(x.nom)}<small>${T(x.tot, 1)}${j === n ? ' · es el que tienes abierto' : ''}</small></button>`).join('')}</div><div class="vgs d">${bo('video', 'Empezar otro', 'mas')}${bo('quitar', 'Cerrar este', 'quita')}</div><button class="vb" data-no>Salir</button>`); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; d.remove(); if(b.dataset.j != null){ e.stopPropagation(); n = +b.dataset.j; pintar(); } else if('no' in b.dataset) e.stopPropagation(); else { e.stopPropagation(); clic({ target:b }); } }; return; }
    if(k === 'mas') q('#viIn').click();
    else if(k === 'ver'){ para(); n = i; pintar(); }
    else if(k === 'quita'){ if(v.des.length && !await pregunta('¿Quitarlo de aquí?', 'Se pierden los cambios que has hecho. El vídeo original sigue en su sitio.', 'Quitar')) return; para(); sueltaEl(); [v, ...v.ins].forEach(s => s.url && URL.revokeObjectURL(s.url)); L.splice(n, 1); n = Math.max(0, n - 1); pintar(); }
    else if(k === 'play') play();
    else if(k === 'ini') ir(0);
    else if(k === 'mv') ir(Math.round((v.pos + +b.dataset.d) * 1000) / 1000);
    else if(k === 'z'){ const g = geo(v), X = v.pos >= v.off && v.pos <= v.off + g.vis ? g.x(v.pos) : g.W / 2; zoom(v, v.z * +b.dataset.d, g.t(X), X); }
    else if(k === 'pista'){ pista = b.dataset.p; subT = ''; elige(v); panel(); }
    else if(k === 'insertar') insertar();
    else if(k === 'cortar') cambia(v, () => { const h = corta(v.tr, v.pos, true); if(h < 0){ nota(v.pos < .05 || v.pos > v.tot - .05 ? 'Mueve la raya al sitio donde quieres cortar' : YA); return false; } v.sel = h; });
    else if(k === 'antes' || k === 'despues'){ if(P.son) para(); const t = v.pos, an = k === 'antes'; if(an ? t < .05 : t > v.tot - .05){ nota(an ? 'La raya está al principio: antes no hay nada' : 'La raya está al final: después no hay nada'); return; }
      cambia(v, () => { if(an){ quitaRango(v, 0, t); v.pos = 0; v.off = 0; } else quitaRango(v, t, v.tot); v.sel = an ? 0 : v.tr.length - 1; }); }
    else if(k === 'trozo'){ ir(v.tr[i].en + .001); v.sel = i; panel(); }
    else if(k === 'fuera'){ if(v.tr.length > 1) borra(v, i, true); }
    else if(k === 'dejah') borra(v, v.sel, false);
    else if(k === 'hf' || k === 'hv'){ rell = v.tr[v.sel]; q(k === 'hf' ? '#viIf' : '#viIv').click(); }
    else if(k === 'mueve'){ { const foto0 = foto(v); cambia(v, () => { const x = { ...v.tr[i] }, s = sonEntre(v, x.en, fin_(x)), j = i + +b.dataset.d, o = v.tr[j], mu = v.mu.map(m => m.en), d = x.b - x.a, a = o.en, z = o.b - o.a, tx = v.tx, dx = j > i ? z : -z, dO = j > i ? -d : d; tx.forEach(m => { if(!m.todo) m.en += m.en >= x.en - .001 && m.en < x.en + d - .001 ? dx : m.en >= a - .001 && m.en < a + z - .001 ? dO : 0; }); v.tx = []; quitaRango(v, x.en, fin_(x)); v.mu = foto0.mu; v.mu.forEach((m, k) => { m.en = mu[k]; }); const y = j > i ? a - d + z : a, mm = v.mu; v.mu = []; const h = mete(v, y, [x], s); v.mu = mm; v.mus = foto0.mus; v.tx = tx; v.txs = foto0.txs; v.pos = v.tr[h].en + .001; }); } }
    else if(k === 'llena') cambia(v, () => { v.sel = i; v.tr[i].ll = !v.tr[i].ll; v.pos = lim(v.pos, v.tr[i].en + .001, fin_(v.tr[i]) - .01); });
    else if(k === 'scortar') cambia(v, () => { const h = corta(v.so, v.pos); if(h < 0){ nota(v.pos < .05 || v.pos > v.tot - .05 ? 'Mueve la raya al sitio donde quieres cortar' : YA); return false; } v.sos = h; });
    else if(k === 'strozo'){ ir(v.so[i].a); v.sos = i; panel(); }
    else if(k === 'ssil') cambia(v, () => { v.sos = i; v.so[i].v = v.so[i].v ? 0 : 1; v.so[i].q = false; });
    else if(k === 'squita') borraSon(v, v.so[i]);
    else if(k === 'msil') cambia(v, () => { v.mu[i].v = v.mu[i].v ? 0 : 1; });
    else if(k === 'stodo') cambia(v, () => { const l = [...v.so.filter(x => !x.q), ...v.mu.filter(m => m.o)], m = l.every(x => !x.v); l.forEach(x => { x.v = m ? 1 : 0; }); });
    else if(k === 'maudio') q('#viAu').click();
    else if(k === 'mtrozo'){ ir(v.mu[i].en); v.mus = i; v.sm = !!v.mu[i].o; panel(); }
    else if(k === 'mquita') cambia(v, () => { v.mu.splice(i, 1); v.mus = Math.min(v.mus, v.mu.length - 1); v.sm = false; });
    else if(k === 'maqui') cambia(v, () => { v.mu[i].en = Math.min(v.pos, v.tot - .05); });
    else if(k === 'mrep' || k === 'mfun') cambia(v, () => { const m = v.mu[i], c = k === 'mrep' ? 'rep' : 'f'; m[c] = !m[c]; });
    else if(k === 'mcortar') cambia(v, () => { const r = v.pos, en = musica(v).filter(z => !z.m.o === !(v.mu[v.mus] && v.mu[v.mus].o)), z = en.find(z => z.m === v.mu[v.mus] && r > z.a + .04 && r < z.b - .04) || en.find(z => r > z.a + .04 && r < z.b - .04); if(!z){ nota('Pon la raya encima de la música, donde la quieres cortar'); return false; }
      const m = z.m, d = r - z.a, j = v.mu.indexOf(m), tot = z.b - z.a;   // si se repetía, cada trozo pasa a tener su propio audio ya repetido
      const base = m.rep ? { ...m, buf:repetido(m, tot), de:0, dur:tot, rep:false } : { ...m, dur:Math.min(m.dur, tot) }; if(m.rep) base.onda = picos(base.buf);
      v.mu.splice(j, 1, { ...base, dur:d }, { ...base, de:base.de + d, dur:base.dur - d, en:v.pos }); v.mus = j + 1; });
    else if(k === 'deshacer'){ para(); const a = v.des.pop(); Object.assign(v, { tr:a.tr, so:a.so, mu:a.mu, tx:a.tx, txs:a.txs, sel:a.sel, sos:a.sos, mus:a.mus, sm:a.sm }); pista = a.p; coloca(v); panel(); ponFoto(); buscar(); }
    else if(k === 'guardar') guardar(v);
    else if(k === 'gif') aGif(v);
  }

  /* ---------- Textos y títulos (los dibuja video-textos.js) ---------- */
  let subT = ''; let txG = null, txVacio = true;   // gesto en marcha sobre la imagen
  function pintaTx(){
    const v = V && act(), c = V && q('#viTx'); if(!c || !v || !TX) return; const W = c.clientWidth, H = c.clientHeight, D = Math.min(3, devicePixelRatio || 1); if(!W) return; c.classList.toggle('vivo', !P.son && v.tx.length > 0); if(!v.tx.length && txVacio) return;
    if(c.width !== Math.round(W * D) || c.height !== Math.round(H * D)){ c.width = Math.round(W * D); c.height = Math.round(H * D); } const x = c.getContext('2d'); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); txVacio = !v.tx.length; const t = pista === 't' && !P.son ? v.tx[v.txs] : null; if(EN && EN.t === t && t){ TX.dibuja(x, W, H, v.pos, v.tx.filter(z => z !== t), v.tot, null); TX.dibuja(x, W, H, EN.s, [t], v.tot, null); return; } TX.dibuja(x, W, H, v.pos, v.tx, v.tot, t);
    if(!t || !TX.activo(t, v.pos, v.tot)) return; const m = asas(t, W, H); x.save(); x.translate(t.x * W, t.y * H); x.rotate(t.g); x.setLineDash([6, 4]); x.lineWidth = 1.5; x.strokeStyle = '#000'; x.strokeRect(-m.a, -m.b, m.a * 2, m.b * 2); x.lineDashOffset = 5; x.strokeStyle = '#ffc400'; x.strokeRect(-m.a, -m.b, m.a * 2, m.b * 2); x.restore();
    const bola = (p, s) => { x.beginPath(); x.arc(p[0], p[1], 11, 0, 7); x.fillStyle = '#ffc400'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = '#222'; x.font = '900 13px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, p[0], p[1] + .5); }; bola(m.esq, '⤡'); if(m.pun) bola(m.pun, '◎');
    if(txG && txG.k === 'mueve'){ x.fillStyle = '#ffc400'; if(t.x === .5) x.fillRect(W / 2 - .5, 0, 1, H); if(t.y === .5) x.fillRect(0, H / 2 - .5, W, 1); }
  }
  // enseña en la imagen, sin mover la raya, cómo aparece (o cómo se va) el texto
  let EN = null; function ensaya(v, t, salida){
    if(!v.tx.includes(t) || !V) return; if(P.son) para(); const a = TX.ini(t), b = TX.fin(t, v.tot), de = salida ? Math.max(a, b - 1.3) : a, hasta = salida ? b - .001 : Math.min(b - .001, a + TX.tarda(t) + (t.bri ? 1.5 : .5)), t0 = performance.now(), E = EN = { t, s:de };
    const k = () => { if(EN !== E) return; const s = de + (performance.now() - t0) / 1000; if(!V || P.son || txG || pista !== 't' || act() !== v || v.tx[v.txs] !== t || s > hasta + (salida ? .35 : 0)){ EN = null; pintaTx(); return; } E.s = Math.min(s, salida ? b + .01 : hasta); pintaTx(); requestAnimationFrame(k); }; k();
  }
  // si el texto dura menos de lo que tarda en aparecer, se alarga
  function cabe(v, t){ const f = TX.tarda(t) + .9; if(t.todo || t.dur >= f) return; const d = Math.min(f, v.tot - t.en); if(d > t.dur + .05){ t.dur = d; nota('He alargado el texto para que dé tiempo a que salga entero'); } }
  function asas(t, W, H){ const c = TX.caja(t, W, H), a = Math.max(16, c.hw + 6), b = Math.max(14, c.hh + 6), gi = (x, y) => [t.x * W + x * Math.cos(t.g) - y * Math.sin(t.g), t.y * H + x * Math.sin(t.g) + y * Math.cos(t.g)], es = [[a, b], [a, -b], [-a, b], [-a, -b]].map(p => gi(...p)), fuera = p => Math.max(0, 11 - p[0], p[0] - W + 11) + Math.max(0, 11 - p[1], p[1] - H + 11); const e = es.reduce((m, p) => fuera(p) < fuera(m) - .5 ? p : m); return { a, b, esq:[lim(e[0], 11, W - 11), lim(e[1], 11, H - 11)], pun:TX.conPunta(t) ? [lim(t.px * W, 11, W - 11), lim(t.py * H, 11, H - 11)] : null }; }
  function txToques(c){
    const D = new Map(), pt = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, dis = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    c.onpointerdown = e => { if(e.button) return; e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(x){} const v = act(), p = pt(e), W = c.clientWidth, H = c.clientHeight; D.set(e.pointerId, p); const t0 = pista === 't' ? v.tx[v.txs] : null;
      if(D.size === 2 && t0 && TX.activo(t0, v.pos, v.tot)){ const [a, b] = [...D.values()]; txG = { k:'dos', t:t0, d:Math.max(12, dis(a, b)), an:Math.atan2(b[1] - a[1], b[0] - a[0]), tam:t0.tam, g:t0.g, antes:txG ? txG.antes : foto(v), mov:true }; return; } if(D.size > 1) return;
      if(t0 && TX.activo(t0, v.pos, v.tot)){ const m = asas(t0, W, H), de = m.esq ? dis(p, m.esq) : 99, dp = m.pun ? dis(p, m.pun) : 99, ce = [t0.x * W, t0.y * H]; if(Math.min(de, dp) < 22){ txG = dp < de ? { k:'punta', t:t0, antes:foto(v), p } : { k:'esq', t:t0, antes:foto(v), p, d:Math.max(8, dis(p, ce)), an:Math.atan2(p[1] - ce[1], p[0] - ce[0]), tam:t0.tam, g:t0.g }; return; } }
      const l = v.tx.filter(t => TX.activo(t, v.pos, v.tot)).reverse(), da = t => { const m = asas(t, W, H), dx = p[0] - t.x * W, dy = p[1] - t.y * H, X = dx * Math.cos(-t.g) - dy * Math.sin(-t.g), Y = dx * Math.sin(-t.g) + dy * Math.cos(-t.g); return Math.abs(X) < m.a + 5 && Math.abs(Y) < m.b + 5; }, t = (t0 && l.includes(t0) && da(t0) ? t0 : null) || l.find(da);
      if(!t){ if(t0){ v.txs = -1; subT = ''; panel(); } return; } const ya = t === t0; v.txs = v.tx.indexOf(t); const cambiaP = pista !== 't' || !ya; txG = { k:'mueve', t, antes:foto(v), p, x:t.x, y:t.y, px:t.px, py:t.py, ya }; if(cambiaP){ pista = 't'; panel(); } pintaTx(); };
    c.onpointermove = e => { if(!D.has(e.pointerId)) return; const p = pt(e), W = c.clientWidth, H = c.clientHeight; D.set(e.pointerId, p); const G = txG; if(!G) return; const t = G.t;
      if(G.k === 'dos'){ if(D.size < 2) return; const [a, b] = [...D.values()]; t.tam = lim(G.tam * dis(a, b) / G.d, 2, 60); t.g = recto(G.g + Math.atan2(b[1] - a[1], b[0] - a[0]) - G.an); }
      else { if(!G.mov && dis(p, G.p) < 4) return; G.mov = true; if(G.k === 'mueve'){ const pega = z => Math.abs(z - .5) < .018 ? .5 : lim(z, 0, 1); t.x = pega(G.x + (p[0] - G.p[0]) / W); t.y = pega(G.y + (p[1] - G.p[1]) / H); if(t.ado === 'bocadillo' && !t.fle){ t.px = lim(G.px + t.x - G.x, 0, 1); t.py = lim(G.py + t.y - G.y, 0, 1); } } else if(G.k === 'punta'){ t.px = lim(p[0] / W, 0, 1); t.py = lim(p[1] / H, 0, 1); } else { const ce = [t.x * W, t.y * H]; t.tam = lim(G.tam * dis(p, ce) / G.d, 2, 60); t.g = recto(G.g + Math.atan2(p[1] - ce[1], p[0] - ce[0]) - G.an); } } pintaTx(); };
    c.onpointerup = c.onpointercancel = e => { if(!D.has(e.pointerId)) return; D.delete(e.pointerId); const G = txG; if(!G || (G.k === 'dos' && D.size)) return; txG = null; D.clear(); const v = act(); if(G.mov){ guardaDes(v, G.antes); panel(); } else if(G.k === 'mueve' && G.ya && e.type === 'pointerup') clicTx('txescribe', null, v, v.txs); pintaTx(); };
    c.oncontextmenu = e => e.preventDefault(); c.addEventListener('touchstart', e => e.preventDefault(), { passive:false });
  }
  const recto = g => { g = Math.atan2(Math.sin(g), Math.cos(g)); const k = Math.round(g / (Math.PI / 4)) * Math.PI / 4; return Math.abs(g - k) < .06 ? k : g; };
  function panelTx(v, Q){
    if(!TX){ Q.innerHTML = '<p class="vi-ay">Falta el archivo video-textos.js en GitHub.</p>'; return; } const on = b => b ? ' on' : '', bar = (k, n, a, b, s, u) => { const t = v.tx[v.txs]; return `<label class="vi-vo"><span>${n}</span><input type="range" min="${a}" max="${b}" step="${s}" value="${t[k]}" data-tr="${k}" aria-label="${n}"></label>`; };
    const t = v.tx[v.txs], su = (k, ic, n) => bo(ic, n, 'txsub', `data-k="${k}"`, subT === k ? 'on' : ''), op = (k, x, ic, n) => bo(ic, n, 'txpon', `data-k="${k}" data-v="${x}"`, on(t[k] === (k === 'som' ? (x === '1' ? true : x === 'neon' ? 'neon' : false) : x)).trim());
    const CA = !t ? '' : subT === 'tam' ? bar('tam', 'Tamaño', 2, 40, .5) : subT === 'color' ? `<h4>Color de la letra</h4>${TX.colores('col', t.col)}<h4>Borde de la letra</h4>${TX.colores('bor', t.bor, 'Sin borde')}${t.ado || t.fle ? '<h4>Color del adorno</h4>' + TX.colores('acol', t.acol) : ''}<div class="vt-3"><button class="vb${on(!t.som)}" data-vi="txpon" data-k="som" data-v="">Sin sombra</button><button class="vb${on(t.som === true)}" data-vi="txpon" data-k="som" data-v="1">Sombra</button><button class="vb${on(t.som === 'neon')}" data-vi="txpon" data-k="som" data-v="neon">Neón</button></div>`
      : subT === 'ado' ? `<button class="vb" data-vi="txado">⭕ Cambiar: ${TX.ADO.find(a => a[0] === t.ado)[1]}</button>${t.ado ? TX.colores('acol', t.acol) + bar('gr', 'Grosor', 1, 14, .5) + bar('ex', 'Espacio', 0, 30, .5) : ''}` : subT === 'fle' ? `<button class="vb" data-vi="txfle">↗ Cambiar: ${TX.FLE.find(a => a[0] === t.fle)[1]}</button>${t.fle ? TX.colores('acol', t.acol) + bar('gr', 'Grosor', 1, 14, .5) + '<p class="vi-ay" style="margin:0">Arrastra la bola ◎ en la imagen hasta donde quieras que señale.</p>' : ''}`
      : subT === 'cuando' ? `<div class="vgs d">${bo('desde', 'Empieza en la raya', 'txini')}${bo('hasta', 'Acaba en la raya', 'txfin')}${bo('todo', 'Todo el vídeo', 'txtodo', '', t.todo ? 'on' : '')}</div>` : subT === 'ent' ? `<div class="vgs">${TX.ENT.map(([k, n]) => op('ent', k, { fija:'golpe', escribe:'letras' }[k] || k, n)).join('')}</div>${t.ent === 'fija' ? '' : `<label class="vi-vo"><span>Rapidez</span>🐢<input type="range" min="1" max="10" step="0.5" value="${t.rap || 6}" data-tr="rap" aria-label="Rapidez: a la izquierda, lento; a la derecha, rápido">🐇</label><p class="vi-ay" id="viRap" style="margin:-4px 0 0;text-align:center">${TX.diceRap(t)}</p>`}<h4>Cómo se va</h4><div class="vgs">${TX.SAL.map(([k, n]) => bo({ fija:'golpe', suave:'sesuave', enfoca:'seva' }[k], n, 'txpon', `data-k="sal" data-v="${k}"`, (t.sal || 'suave') === k ? 'on' : '')).join('')}${bo('prueba', 'Ver cómo queda', 'txensaya')}</div>`
      : subT === 'bel' ? `<h4>Degradado</h4>${TX.degradados(t.deg)}<label class="vi-vo"><span>Relieve</span><input type="range" min="0" max="10" step="0.5" value="${t.rel || 0}" data-tr="rel" aria-label="Relieve"></label><label class="vi-vo"><span>Difuminar</span><input type="range" min="0" max="10" step="0.5" value="${t.dif || 0}" data-tr="dif" aria-label="Difuminar las letras"></label><button class="vb${on(t.bri)}" data-vi="txpon" data-k="bri">✨ Brillo que pasa${t.bri ? ': puesto' : ''}</button>${t.rel ? '<h4>Color del relieve</h4>' + TX.colores('rcol', t.rcol, 'Automático') : ''}` : '';
    const ti = v.tx.length ? `<div class="vi-l">${v.tx.map((x, i) => `<div class="vi-f${i === v.txs ? ' sel' : ''}" data-vi="txver" data-i="${i}"><b>${TX.vacio(x) ? (x.fle ? '↗ Flecha' : '⭕ Dibujo') : e_(x.txt.replace(/\n/g, ' '))}</b><small>${x.todo ? 'Todo el vídeo' : T(x.en, 1) + ' → ' + T(Math.min(v.tot, x.en + x.dur), 1)}</small></div>`).join('')}</div>` : '';
    if(t && CA) Q.innerHTML = `<div class="vi-vol"><button class="vb" data-vi="txsub" data-k="${subT}">‹ Volver</button><b>${{ tam:'Tamaño', color:'Colores', ado:'Adorno', fle:'Flecha', cuando:'Cuándo sale', ent:'Cómo aparece', bel:'Embellecer' }[subT]}</b></div><div class="vi-caj vt-ed">${CA}</div>`;
    else Q.innerHTML = `<div class="vgs">${bo('texto', 'Texto', 'txnuevo')}${bo('titulo', 'Título especial', 'txtitulo')}${t ? bo('escribe', 'Escribir', 'txescribe') + bo('letra', 'Letra', 'txletra') + su('tam', 'tam', 'Tamaño') + su('color', 'color', 'Colores') + su('bel', 'embellece', 'Embellecer') + su('ado', 'adorno', 'Adorno') + su('fle', 'flecha', 'Flecha') + su('cuando', 'cuando', 'Cuándo sale') + su('ent', 'aparece', 'Cómo aparece') + bo('copia', 'Otro igual', 'txcopia') + bo('quitar', 'Quitar', 'txquita') + (TX.deApp(t.fu) ? '' : bo('negrita', 'Negrita', 'txpon', 'data-k="ng"', t.ng ? 'on' : '') + bo('cursiva', 'Cursiva', 'txpon', 'data-k="cu"', t.cu ? 'on' : '')) : ''}</div>${ti}
      <p class="vi-ay">${t ? 'En la imagen: arrastra el texto para moverlo. Con la bola ⤡ o dos dedos lo haces grande o lo giras. En la tira: arrastra su barra, y sus puntas amarillas para que dure más o menos.' : v.tx.length ? 'Toca un texto para cambiarlo.' : 'El texto sale donde está la raya roja. Después lo mueves con el dedo por la imagen.'}</p>`;
    let antes = null; const ya = () => { antes = antes || foto(v); if(P.son) para(); }, fin = () => { if(antes){ guardaDes(v, antes); antes = null; panel(); } };
    Q.querySelectorAll('[data-tr]').forEach(r => { r.oninput = () => { ya(); t[r.dataset.tr] = +r.value; if(r.dataset.tr === 'rap') q('#viRap').textContent = TX.diceRap(t); aVer(v, t); pintaTx(); }; r.onchange = () => { if(r.dataset.tr === 'rap') cabe(v, t); fin(); if(r.dataset.tr === 'rap') ensaya(v, t); }; });
    Q.querySelectorAll('[data-cs]').forEach(z => { z.onclick = e => { const b = e.target.closest('[data-c]'); if(!b) return; e.stopPropagation(); ya(); t[z.dataset.cs] = b.dataset.c; if(z.dataset.cs === 'col') t.deg = ''; aVer(v, t); fin(); }; const c = z.querySelector('input'); c.oninput = () => { ya(); t[z.dataset.cs] = c.value; if(z.dataset.cs === 'col') t.deg = ''; aVer(v, t); pintaTx(); }; c.onchange = fin; });
  }
  // si la raya está fuera del texto que se cambia, se lleva encima para que se vea
  function aVer(v, t){ if(TX.activo(t, v.pos, v.tot)) return; v.pos = Math.min(t.en + Math.min(.5, t.dur / 2), v.tot); elige(v); tiempo(); ponFoto(); buscar(); }
  function ponTx(v, o){
    const poner = (o, txt) => { cambia(v, () => { let en = v.pos; if(en > v.tot - .4) en = Math.max(0, v.tot - 4); const t = TX.nuevo({ ...o, txt }, en, Math.min(4, v.tot - en)); v.tx.push(t); v.txs = v.tx.length - 1; cabe(v, t); pista = 't'; subT = ''; }); aVer(v, v.tx[v.txs]); ensaya(v, v.tx[v.txs]); };
    if(o && o.txt === '') poner(o, ''); else TX.escribe(hoja, { txt:o ? o.txt : '' }, true, x => { if(x) poner(o || {}, x); });
  }
  function clicTx(k, b, v, i){
    if(k === 'txsub'){ const x = b.dataset.k, t = v.tx[v.txs]; if((x === 'ado' && !t.ado) || (x === 'fle' && !t.fle)){ subT = x; clicTx(x === 'ado' ? 'txado' : 'txfle', b, v, NaN); return; } subT = subT === x ? '' : x; panel(); return; }
    if(P.son) para(); if(k === 'txver' && i === v.txs) return; const t = v.tx[isNaN(i) ? v.txs : i], T1 = f => { cambia(v, f); if(v.tx.includes(t)) aVer(v, t); };
    if(k === 'txnuevo') ponTx(v); else if(k === 'txtitulo') TX.eligeTitulo(hoja, o => ponTx(v, o)); else if(!t) return;
    else if(k === 'txver'){ v.txs = i; subT = ''; aVer(v, t); panel(); }
    else if(k === 'txquita'){ cambia(v, () => { const s = v.tx[v.txs]; v.tx.splice(v.tx.indexOf(t), 1); v.txs = v.tx.indexOf(s); if(v.txs < 0) v.txs = -1; }); nota('Quitado. Con ↶ Deshacer vuelve'); }
    else if(k === 'txescribe') TX.escribe(hoja, t, false, x => { if(x == null || x === t.txt) return; if(!x.trim() && !t.ado && !t.fle){ nota('Para quitarlo, pulsa 🗑 Quitar'); return; } T1(() => { t.txt = x; }); });
    else if(k === 'txcopia') cambia(v, () => { v.tx.push({ ...t, x:lim(t.x + .06, 0, 1), y:lim(t.y + .1, 0, 1) }); v.txs = v.tx.length - 1; });
    else if(k === 'txletra') TX.eligeLetra(hoja, t, f => T1(() => { t.fu = f; }));
    else if(k === 'txado' || k === 'txfle'){ const c = k === 'txado' ? 'ado' : 'fle'; TX.eligeAdorno(hoja, t, c, x => T1(() => { if(TX.vacio(t) && !x && !(c === 'ado' ? t.fle : t.ado)){ nota('Sin texto hace falta un adorno o una flecha'); return false; } t[c] = x; if(x && t.ent === 'suave') t.ent = 'dibuja'; if(TX.conPunta(t) && Math.hypot(t.px - t.x, t.py - t.y) < .15){ t.px = lim(t.x + (t.x > .5 ? -.25 : .25), .05, .95); t.py = lim(t.y + (t.y > .5 ? -.3 : .3), .05, .95); } })); }
    else if(k === 'txpon') T1(() => { const c = b.dataset.k, x = b.dataset.v; t[c] = x == null ? !t[c] : c === 'som' ? (x === '1' ? true : x === 'neon' ? 'neon' : false) : x; if(c === 'ent') cabe(v, t); if(c === 'deg' && x && t.col === '#111111') t.som = true; });
    else if(k === 'txini') T1(() => { if(v.pos > v.tot - .3){ nota('La raya está al final'); return false; } const f = t.todo ? v.tot : t.en + t.dur; t.todo = false; t.en = v.pos; t.dur = f - v.pos > .3 ? f - v.pos : Math.min(4, v.tot - v.pos); });
    else if(k === 'txfin') T1(() => { if(v.pos < .3){ nota('La raya está al principio'); return false; } const a = t.todo ? 0 : t.en; t.todo = false; t.en = v.pos - a > .3 ? a : Math.max(0, v.pos - 4); t.dur = v.pos - t.en; });
    else if(k === 'txtodo') T1(() => { t.todo = !t.todo; if(!t.todo){ t.en = Math.min(v.pos, Math.max(0, v.tot - 4)); t.dur = Math.min(4, v.tot - t.en); } });
    if(k === 'txensaya' || (k === 'txpon' && /^(ent|sal|bri)$/.test(b.dataset.k) && t)) ensaya(v, t, k === 'txpon' && b.dataset.k === 'sal');
  }

  /* ---------- Miniaturas y ondas ---------- */
  async function minis(v){
    if(v.minis) { dibuja(); return; } v.minis = []; const k = lim(Math.round(v.dur * 1.5), 10, 40), mete = (t, fu, w, h, rot) => { const g = rot % 180, W = g ? h : w, H = g ? w : h, s = Math.min(1, 300 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W * s)); c.height = Math.max(2, Math.round(H * s)); const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); x.drawImage(fu, -w * s / 2, -h * s / 2, w * s, h * s); v.minis.push({ t, c }); if(enUso(v)){ dibuja(); if(act().tr.length > 1) pintaTrozos(act()); if(v.minis.length === 1 && v.el && v.el.vuelo && act() === v) ponFoto(); } };
    try{   // con el motor: solo fotogramas clave, sin molestar al vídeo que se está viendo
      const I = await mirar(v), m = await motor(); if(!I.deco || typeof VideoDecoder === 'undefined') throw 0; const sk = new m.EncodedPacketSink(I.vt), hechas = new Set(); const libre = async () => { while(enUso(v) && ((v.el && v.el.vuelo) || P.son)) await new Promise(r => setTimeout(r, 200)); }; let sale = null, mal = null; const dec = new VideoDecoder({ output:f => { sale = f; }, error:e => { mal = e; } }); dec.configure(I.cfg);
      for(let i = 0; i < k && vivo(v); i++){ const p = await sk.getKeyPacket(Math.max(I.ini, v.dur * (i + .5) / k), { verifyKeyPackets:true }); if(!p || hechas.has(p.timestamp)) continue; hechas.add(p.timestamp); await libre(); dec.decode(p.toEncodedVideoChunk()); await dec.flush(); if(mal) throw mal; if(sale){ mete(p.timestamp, sale, sale.displayWidth, sale.displayHeight, I.rot); sale.close(); sale = null; } await new Promise(r => setTimeout(r)); }
      dec.close();
      if(v.minis.length < 8 && v.dur < 120 && I.w * I.h < 2.6e6){ const ss = new m.VideoSampleSink(I.vt);   // vídeos con pocos fotogramas clave (los de WhatsApp, por ejemplo): se sacan más, aunque cueste un poco
        for(let i = 0; i < 12 && vivo(v); i++){ const t = v.dur * (i + .5) / 12; if(v.minis.some(x => Math.abs(x.t - t) < v.dur / 30)) continue; await libre(); const f = await ss.getSample(Math.max(I.ini, t)); if(!f) continue; const c = document.createElement('canvas'); c.width = f.displayWidth; c.height = f.displayHeight; f.draw(c.getContext('2d'), 0, 0, f.displayWidth, f.displayHeight); mete(f.timestamp, c, f.displayWidth, f.displayHeight, 0); f.close(); await new Promise(r => setTimeout(r)); } }
      if(v.minis.length) return;
    }catch(e){ if(e) console.warn('miniaturas', e); }
    const d = document.createElement('video'); d.muted = true; d.playsInline = true; d.preload = 'auto'; d.src = v.url; d.load();
    for(let i = 0; i < Math.min(k, 14) && vivo(v); i++){ const t = v.dur * (i + .5) / Math.min(k, 14); await new Promise(ok => { const z = setTimeout(ok, 2500); d.onseeked = () => { clearTimeout(z); ok(); }; d.currentTime = t; }); if(d.videoWidth && d.readyState > 1) try{ mete(t, d, d.videoWidth, d.videoHeight, 0); }catch(e){} }
    d.removeAttribute('src'); d.load();
  }
  // picos cada 20 ms, de 0 a 255
  const picosDe = (cs, r, o, i0) => { const p = r / 50, N = Math.ceil(cs[0].length / p); for(let i = 0; i < N; i++){ let m = 0; for(const c of cs){ const z = Math.min(c.length, Math.floor((i + 1) * p)); for(let j = Math.floor(i * p); j < z; j += 3){ const a = c[j] < 0 ? -c[j] : c[j]; if(a > m) m = a; } } o[i0 + i] = Math.min(255, Math.max(o[i0 + i] || 0, m * 255)); } return o; };
  const canales = b => Array.from({ length:Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
  const picos = b => picosDe(canales(b), b.sampleRate, new Uint8Array(Math.ceil(b.duration * 50) + 2), 0);
  async function onda(v){
    if(v.onda || v.leyendo) return; v.leyendo = true; const fin = o => { v.leyendo = false; v.onda = o; if(enUso(v)){ dibuja(); if(pista === 's') panel(); } };
    try{ const I = await mirar(v); if(!I.at || !I.ac) return fin([]); const o = new Uint8Array(Math.ceil(v.dur * 50) + 60);
      for(let t = 0; t < v.dur && vivo(v); t += 20){ const s = await sonidoDe(I, t, Math.min(v.dur, t + 20)); picosDe(s.c, s.r, o, Math.round(t * 50)); if(!v.onda) v.onda = o; if(enUso(v)) dibuja(); await new Promise(r => setTimeout(r)); } fin(o);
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
      if(!puestos) guardaDes(v, foto(v)); puestos++; v.mu.push({ nom:f.name.replace(/\.[^.]+$/, ''), buf, onda:picos(buf), de:0, dur:buf.duration, en:v.pos > v.tot - .1 ? 0 : v.pos, v:1, f:false, rep:false }); v.mus = v.mu.length - 1; }
    h.remove(); pista = 'm'; panel(); if(mal) await aviso('No se puede abrir', mal === fs.length ? 'Ese archivo no tiene un sonido que este navegador sepa leer. Prueba con un mp3 o un m4a.' : 'Alguno de los archivos no se ha podido leer.');
    if(puestos && V && haySon(v) && !mudo(v)){ const s = await pregunta('¿Y el sonido del vídeo?', 'Puedes oír solo lo que has añadido, o las dos cosas a la vez.', '🔇 Solo lo nuevo', '🔊 Los dos'); if(s && V){ v.so.forEach(x => { x.v = 0; }); panel(); } }
  }
  async function audioDeVideo(f, c){ const m = await motor(), inp = new m.Input({ formats:[m.MP4, m.QTFF, m.WEBM, m.MATROSKA, m.MPEG_TS], source:new m.BlobSource(f) }), at = (await inp.getAudioTracks())[0]; if(!at) return null; const I = { at, ac:await at.getCodec() }, dur = await at.computeDuration(), s = await sonidoDe(I, 0, dur), b = c.createBuffer(s.c.length, s.c[0].length, s.r); s.c.forEach((x, i) => b.copyToChannel(x, i)); return b; }
  function repetido(m, t){ const b = m.buf, r = b.sampleRate, N = Math.round(t * r), o = P.ctx.createBuffer(b.numberOfChannels, Math.max(1, N), r), i0 = Math.round(m.de * r), k = Math.max(1, Math.round(m.dur * r)); for(let c = 0; c < b.numberOfChannels; c++){ const s = b.getChannelData(c).subarray(i0, i0 + k), d = o.getChannelData(c); for(let i = 0; i < N; i += s.length) d.set(s.subarray(0, Math.min(s.length, N - i)), i); } return o; }
  // Mezcla final por tramos de 10 s: sonido de cada trozo (con sus volúmenes) + audios añadidos. pl = trozos ya colocados: { I, a, b, en, a0, e0 } (a0 y e0 = como estaban en la tira)
  async function* mezcla(v, I, pl, alto){
    const r0 = I.at && I.ac ? await I.at.getSampleRate() : 48000, R = [32000, 44100, 48000].includes(r0) ? r0 : 48000, tot = totalPl(pl), O = window.OfflineAudioContext || window.webkitOfflineAudioContext, mu = [];
    const cae = t => { const p = pl.find(p => t < p.e0 + p.b0 - p.a0 - 1e-6) || pl[pl.length - 1]; return Math.min(tot, Math.max(0, p.en + t - p.e0)); };
    for(const { m, a, b } of musica(v).map(z => { const a = cae(z.a); return { m:z.m, a, b:Math.min(tot, a + (z.m.rep ? 1e9 : z.m.dur)) }; })){ if(!m.v || b - a < .01) continue; const len = m.rep ? m.dur : b - a, c = new O(2, Math.max(1, Math.ceil(len * R)), R), s = c.createBufferSource(); s.buffer = m.buf; s.connect(c.destination); s.start(0, m.de, len); const x = await c.startRendering(); mu.push({ m, a:Math.round(a * R), b:Math.round(b * R), c:[x.getChannelData(0), x.getChannelData(1)] }); alto(); }
    const N = Math.round(tot * R), T0 = 10 * R, ra = Math.round(.006 * R);
    for(let i = 0; i < N; i += T0){ alto(); const z = Math.min(N, i + T0), o = [new Float32Array(z - i), new Float32Array(z - i)];
      for(const p of pl) if(p.I && p.I.at && p.I.ac) for(const w of v.so){ if(!w.v) continue; const f0 = p.e0 + p.b0 - p.a0, s = { v:w.v, a:w.a <= p.e0 + .001 ? -1e9 : w.a - p.e0 + p.a0, b:w.b >= f0 - .001 ? 1e9 : w.b - p.e0 + p.a0 }; if(w.b <= p.e0 + .001 || w.a >= f0 - .001) continue; const a = Math.max(p.a, s.a, p.a + i / R - p.en), b = Math.min(p.b, s.b, p.a + z / R - p.en); if(b - a < .0005) continue;
        let q = await sonidoDe(p.I, a, b); if(q.r !== R){ const c = new O(q.c.length, Math.max(1, Math.round((b - a) * R)), R), k = c.createBuffer(q.c.length, q.c[0].length, q.r), f = c.createBufferSource(); q.c.forEach((x, j) => k.copyToChannel(x, j)); f.buffer = k; f.connect(c.destination); f.start(); const y = await c.startRendering(); q = { c:canales(y) }; }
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
    return { inp, nf, vt, at, ac:at ? await at.getCodec() : null, cod, w, h, rot, deco, hdr, cfg, ini:await inp.getFirstTimestamp([vt]), fps:kb && kb.averagePacketRate || 30, rate:kb && kb.averageBitrate || v.f.size * 8 / v.dur };
  }
  async function guardar(v){
    para(); const esp = hoja('<h3>⏳ Mirando el vídeo…</h3>'); let I, deco = true; const mx = mixto(v); try{ I = await mirar(v); for(const s of new Set(v.tr.map(x => x.s))) if(!s.foto) deco = (await mirar(s)).deco && deco; if(mx && typeof VideoEncoder === 'undefined') deco = false; }catch(e){ console.error(e); esp.remove(); if(V) await aviso('No se puede guardar', 'Uno de los vídeos se puede ver, pero su formato no se puede cortar aquí.'); return; }
    esp.remove(); if(!V) return; if(mx && !deco){ await aviso('Aquí no se puede guardar', 'Este navegador no sabe juntar textos, fotos y vídeos distintos. Prueba con el iPhone al día, o con Chrome en el ordenador.'); return; }
    const o = { f:I.nf || 'mp4', m:mx || (I.deco && !I.hdr) ? 'exacto' : 'rapido' }, tr = tramos(v), nom = v.nom + ' cortado';
    const ff = I.nf && I.nf !== 'mp4' ? [[I.nf, 'Como estaba: ' + FORM[I.nf], 'El mismo formato que tu vídeo'], ['mp4', 'MP4', 'El que se abre en todas partes']] : I.nf ? [['mp4', 'MP4', 'El mismo formato que tu vídeo']] : [['mp4', 'MP4', 'El formato de tu vídeo solo se puede leer: se guarda en MP4']];
    const d = hoja(''), pinta = () => { const x = d.querySelector('input'); const nn = x ? x.value : nom; d.firstChild.innerHTML = `<h3>💾 Guardar el vídeo</h3><p>Quedará de ${T(v.tot, 1)}${mudo(v) && !v.mu.length && haySon(v) ? ', sin sonido' : v.mu.length && v.mu.every(m => m.o) ? ', con el sonido como lo has puesto' : v.mu.length ? ', con ' + (mudo(v) || !haySon(v) ? 'el sonido nuevo' : 'su sonido y el nuevo') : ''}.</p><b>Nombre</b><input value="${e_(nn)}" maxlength="80" autocomplete="off">
      <b>Formato</b><div class="vi-o">${ff.map(([k, a, c]) => `<button data-f="${k}" class="${o.f === k ? 'on' : ''}">${a}<small>${c}</small></button>`).join('')}</div>
      ${mx ? `<p style="font-size:14px">${v.tr.some(x => x.s !== v && !x.s.hueco) ? 'Como has metido fotos u otros vídeos' : v.tx.length ? 'Como has puesto textos' : 'Como hay huecos'}, se vuelve a grabar todo junto.${v.tr.some(x => x.s.hueco) ? ' Los huecos se verán en negro.' : ''} Puede tardar más o menos lo que dura el vídeo.${I.hdr ? ' Tu vídeo es HDR: los colores pueden cambiar un poco.' : ''}</p>` : `<b>Corte</b><div class="vi-o"><button data-m="exacto" class="${o.m === 'exacto' ? 'on' : ''}" ${I.deco ? '' : 'disabled'}>🎯 Exacto<small>${I.deco ? 'Corta justo donde has marcado. Tarda más.' + (I.hdr ? ' Tu vídeo es HDR: los colores pueden cambiar un poco.' : '') : 'Este navegador no puede. Prueba con el iPhone al día, o con Chrome en el ordenador.'}</small></button><button data-m="rapido" class="${o.m === 'rapido' ? 'on' : ''}">⚡ Rápido<small>Muy rápido y sin perder calidad. El principio de cada trozo se puede mover un poco (normalmente, un segundo o menos).</small></button></div>`}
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
    if(fallo){ if(o.m === 'exacto' && fallo.message !== 'audio' && !mixto(v)){ if(await pregunta('No ha salido con el corte exacto', 'Este aparato no ha podido volver a grabar la imagen' + (o.f === 'webm' || o.f === 'mkv' ? ' en ' + FORM[o.f] : '') + '. ¿Lo hago con el corte rápido? No pierde calidad, pero el principio de cada trozo se puede mover un poco.', '⚡ Con el rápido') && V) hacer(v, I, tr, { ...o, m:'rapido' }); } else await aviso('No se ha podido guardar', fallo.message === 'audio' ? 'El sonido no cabe en ese formato. Prueba con el otro formato.' : 'Algo ha fallado al preparar el vídeo. Prueba con el otro formato o con un vídeo más corto.'); return; }
    const url = URL.createObjectURL(r.blob), nom = o.n + '.' + (o.f === I.nf && v.ext && !(o.f === 'mov' && !/^(mov|qt)$/i.test(v.ext)) && !(o.f === 'mp4' && !/^(mp4|m4v)$/i.test(v.ext)) ? v.ext.toLowerCase() : o.f);
    const h = hoja(`<h3>✅ Vídeo listo</h3><video src="${url}#t=0.001" controls playsinline></video><p>«${e_(nom)}» · ${T(r.dur, 1)} · ${mb(r.blob.size)}${r.copia ? '<br>Sin volver a grabar la imagen: misma calidad.' : ''}</p>${movil() ? '<p style="font-size:14px">Al pulsar Guardar, elige «Guardar vídeo» (va a Fotos) o «Guardar en Archivos».</p>' : ''}<div class="vi-dos"><button class="vb" data-no>Cerrar</button><button class="vb pri" data-ok>💾 Guardar</button></div>`);
    Video._ultimo = { blob:r.blob, nom, dur:r.dur, copia:r.copia };
    h.onclick = e => { const b = e.target.closest('button'); if(!b) return; if('ok' in b.dataset) sacar(r.blob, nom); else { h.remove(); URL.revokeObjectURL(url); } };
  }
  /* ---------- Hacer un gif: se repite sin parar y no lleva sonido ---------- */
  const GT = { p:['Pequeño', 320], m:['Mediano', 480], g:['Grande', 640] }, GM = { n:['Normal', 10], s:['Suave', 16] }, GMAX = 60;
  async function aGif(v){
    para(); if(v.tot > GMAX + .05){ await aviso('Es muy largo para un gif', `Dura ${T(v.tot, 1)} y un gif puede durar como mucho 1 minuto. Quita trozos hasta dejarlo más corto y vuelve a pulsar «Hacer gif».`); return; }
    const esp = hoja('<h3>⏳ Mirando el vídeo…</h3>'); let I, si = typeof VideoDecoder !== 'undefined'; try{ I = await mirar(v); for(const s of new Set(v.tr.map(x => x.s))) if(!s.foto) si = await (await mirar(s)).vt.canDecode().catch(() => false) && si; }catch(e){ console.warn(e); si = false; } esp.remove(); if(!V) return;
    if(!si){ await aviso('Aquí no se puede hacer el gif', 'Este navegador no sabe leer la imagen de ese vídeo por dentro. Prueba con el iPhone al día, o con Chrome en el ordenador.'); return; }
    const g = I.rot % 180, W0 = g ? I.h : I.w, H0 = g ? I.w : I.h, med = t => { const e = Math.min(1, GT[t][1] / Math.max(W0, H0)); return [Math.max(2, Math.round(W0 * e)), Math.max(2, Math.round(H0 * e))]; };
    const o = { t:v.tot > 20 ? 'p' : 'm', m:'n' }, d = hoja(''), pinta = () => { const x = d.querySelector('input'), nn = x ? x.value : v.nom;
      d.firstChild.innerHTML = `<h3>🎞️ Hacer un gif</h3><p>Sale lo que tienes ahora en la tira: ${T(v.tot, 1)}. Se repite sin parar y no lleva sonido.</p><b>Nombre</b><input value="${e_(nn)}" maxlength="80" autocomplete="off"><b>Tamaño</b><div class="vi-o vi-tres">${Object.keys(GT).map(k => `<button data-gt="${k}" class="${o.t === k ? 'on' : ''}">${GT[k][0]}<small>${med(k).join(' × ')}</small></button>`).join('')}</div>
        <b>Movimiento</b><div class="vi-o vi-tres">${Object.keys(GM).map(k => `<button data-gm="${k}" class="${o.m === k ? 'on' : ''}">${GM[k][0]}<small>${k === 'n' ? 'Pesa menos' : 'Más fluido, pesa más'}</small></button>`).join('')}</div>${v.tot > 12 ? '<p style="font-size:14px">Un gif pesa mucho más que un vídeo. Con más de 10 o 12 segundos puede costar enviarlo: mejor «Pequeño», o déjalo más corto.</p>' : ''}<div class="vi-dos"><button class="vb" data-no>Cancelar</button><button class="vb pri" data-ok>Hacer el gif</button></div>`; };
    pinta(); d.onclick = e => { const b = e.target.closest('button'); if(!b) return; const s = b.dataset; if(s.gt){ o.t = s.gt; pinta(); } else if(s.gm){ o.m = s.gm; pinta(); } else if('no' in s) d.remove(); else { o.n = (d.querySelector('input').value.replace(/[\\/:*?"<>|#%&]/g, ' ').trim() || 'Gif') + '.gif'; d.remove(); [o.W, o.H] = med(o.t); hazGif(v, o); } };
  }
  async function hazGif(v, o){
    const w = trabajo = { parar:false }, d = hoja('<h3>🎞️ Haciendo el gif…</h3><p id="viPr">0 %</p><div class="vi-ba"><i></i></div><p style="font-size:13.5px">No cierres la app ni bloquees el móvil hasta que acabe.</p><button class="vb" data-parar>Cancelar</button>'); d.querySelector('[data-parar]').onclick = () => { w.parar = true; };
    let luz = null; try{ luz = await navigator.wakeLock.request('screen'); }catch(e){} let blob = null, mal = null, W = null;
    try{
      const m = await motor(), tr = tramos(v), fps = GM[o.m][1], N = Math.max(1, Math.round(v.tot * fps)), c = document.createElement('canvas'); c.width = o.W; c.height = o.H; const x = c.getContext('2d', { willReadFrequently:true, alpha:false }); x.imageSmoothingQuality = 'high'; let ba = x; if(v.tx.length){ await TX.preparar(); const z = document.createElement('canvas'); z.width = o.W; z.height = o.H; ba = z.getContext('2d', { alpha:false }); ba.imageSmoothingQuality = 'high'; }
      W = new Worker('./video-gif.js?v=228'); let espera = 0, avisa = null, gif = null, err = null; W.onmessage = e => { if(e.data.gif) gif = e.data.gif; else if(e.data.mal) err = e.data.mal; else espera--; if(avisa) avisa(); }; W.onerror = e => { err = e.message || 'worker'; if(avisa) avisa(); };
      const hasta = async f => { while(!f() && !err && !w.parar) await new Promise(r => { avisa = r; setTimeout(r, 500); }); if(err) throw new Error(err); if(w.parar) throw new Error('parado'); }; W.postMessage({ W:o.W, H:o.H });
      let k = 0, cs = 0; const una = async () => { await hasta(() => espera < 3); if(ba !== x){ x.drawImage(ba.canvas, 0, 0); TX.dibuja(x, o.W, o.H, (k + .5) * v.tot / N, v.tx, v.tot); } const px = x.getImageData(0, 0, o.W, o.H).data.buffer, z = Math.round((k + 1) * v.tot * 100 / N); espera++; W.postMessage({ px, cs:Math.max(2, z - cs) }, [px]); cs = z; k++; const p = Math.min(99, Math.round(k / N * 100)); d.querySelector('i').style.width = p + '%'; d.querySelector('#viPr').textContent = p + ' %'; };
      for(const [ti, t] of tr.entries()){ const ts = [], f = fin_(t), ult = ti === tr.length - 1; for(let j = k; j < N; j++){ const q = (j + .5) * v.tot / N; if(q >= f && !ult) break; ts.push(q - t.en + t.a); } if(!ts.length) continue;
        if(t.s.foto){ dibujaFoto(ba, o.W, o.H, t); for(let j = 0; j < ts.length; j++) await una(); continue; }
        const Ii = await mirar(t.s); ba.fillStyle = '#000'; ba.fillRect(0, 0, o.W, o.H);
        for await(const s of new m.VideoSampleSink(Ii.vt).samplesAtTimestamps(ts.map(q => Math.max(Ii.ini, q)))){ if(s) try{ const sw = s.displayWidth, sh = s.displayHeight, e = (t.ll ? Math.max : Math.min)(o.W / sw, o.H / sh), a = t.s === v ? o.W : sw * e, b = t.s === v ? o.H : sh * e; if(a < o.W - .5 || b < o.H - .5){ ba.fillStyle = '#000'; ba.fillRect(0, 0, o.W, o.H); } s.draw(ba, (o.W - a) / 2, (o.H - b) / 2, a, b); } finally{ s.close(); } await una(); } }
      W.postMessage({ fin:true }); await hasta(() => gif); blob = new Blob([gif], { type:'image/gif' }); Video._ultGif = { blob, n:k, W:o.W, H:o.H, nom:o.n };
    }catch(e){ if(!w.parar){ mal = e; console.warn('Video, gif:', e); } }
    if(W) W.terminate(); try{ luz && luz.release(); }catch(e){} trabajo = null; d.remove(); if(!V) return; if(w.parar){ toast('Cancelado. Tus cortes siguen aquí', null, null, 2600); return; } if(mal){ await aviso('No se ha podido hacer el gif', 'Prueba con «Pequeño» o déjalo más corto.'); return; }
    const u = URL.createObjectURL(blob), h = hoja(`<h3>✅ Gif listo</h3><img class="vi-gif" src="${u}" alt="Tu gif"><p>«${e_(o.n)}» · ${o.W} × ${o.H} · ${T(v.tot, 1)} · ${mb(blob.size)}</p>${blob.size > 15e6 ? '<p style="font-size:14px">Pesa bastante. Si no te deja enviarlo, hazlo más pequeño o más corto.</p>' : ''}${movil() ? '<p style="font-size:14px">Al pulsar Guardar, elige «Guardar imagen» (va a Fotos), «Guardar en Archivos» o envíalo.</p>' : ''}<div class="vi-dos"><button class="vb" data-no>Cerrar</button><button class="vb pri" data-ok>💾 Guardar</button></div>`);
    h.onclick = e => { const b = e.target.closest('button'); if(!b) return; if('ok' in b.dataset) sacar(blob, o.n); else { h.remove(); URL.revokeObjectURL(u); } };
  }
  function sacar(blob, nom){
    const baja = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('💾 «' + nom + '» guardado (mira en Descargas)', null, null, 4000); };
    if(movil() && navigator.share && navigator.canShare){ const f = new File([blob], nom, { type:blob.type }); let si = false; try{ si = navigator.canShare({ files:[f] }); }catch(e){} if(si){ navigator.share({ files:[f] }).catch(e => { if(e && e.name !== 'AbortError') baja(); }); return; } }
    baja();
  }

  /* ---------- El corte ---------- */
  // lo que sale se va guardando a trozos (así caben vídeos más largos que con un solo bloque de memoria); al final se colocan los tamaños que el formato apunta
  function salida(m, fm){
    const partes = [], arreglos = []; let fin = 0;
    const out = new m.Output({ format:fm, target:new m.StreamTarget(new WritableStream({ write(c){ if(c.position === fin){ partes.push({ p:fin, n:c.data.length, b:new Blob([c.data]) }); fin += c.data.length; } else if(c.position > fin){ partes.push({ p:fin, n:c.position - fin, b:new Blob([new Uint8Array(c.position - fin)]) }, { p:c.position, n:c.data.length, b:new Blob([c.data]) }); fin = c.position + c.data.length; } else arreglos.push({ p:c.position, d:c.data.slice() }); } }), { chunked:true, chunkSize:4 << 20 }) });
    return { out, blob(tipo){ for(const r of arreglos){ let i = 0; while(i < partes.length){ const p = partes[i], a = Math.max(r.p, p.p), b = Math.min(r.p + r.d.length, p.p + p.n); if(a < b){ p.b = new Blob([p.b.slice(0, a - p.p), r.d.slice(a - r.p, b - r.p), p.b.slice(b - p.p)]); } i++; } } return new Blob(partes.map(p => p.b), { type:tipo }); } };
  }
  // Sonido vuelto a grabar. Si el navegador no sabe grabar AAC, se usa el de video-aac.js
  async function fuenteSonido(m, fm, mp){ let c = null; const acs = fm.getSupportedAudioCodecs(); if(mp && (Video._sinAac || !await m.canEncodeAudio('aac', { numberOfChannels:2, sampleRate:48000, bitrate:160000 }).catch(() => false))) m.registerAacEncoder(); for(const x of mp ? ['aac'] : ['opus', 'vorbis', 'aac', 'pcm-s16']) if(acs.includes(x) && await m.canEncodeAudio(x, { numberOfChannels:2, sampleRate:48000, bitrate:160000 }).catch(() => false)){ c = x; break; } if(!c) throw new Error('audio'); return new m.AudioSampleSource({ codec:c, bitrate:160000 }); }
  async function echaSonido(m, as, v, I, pl, alto){ for await(const z of mezcla(v, I, pl, alto)){ const nf = z.c[0].length, d = new Float32Array(nf * 2); d.set(z.c[0]); d.set(z.c[1], nf); const s = new m.AudioSample({ data:d, format:'f32-planar', numberOfChannels:2, sampleRate:z.R, timestamp:z.t }); await as.add(s); s.close(); } as.close(); }
  const FM = (m, f) => ({ mp4:() => new m.Mp4OutputFormat({ fastStart:false }), mov:() => new m.MovOutputFormat({ fastStart:false }), webm:() => new m.WebMOutputFormat(), mkv:() => new m.MkvOutputFormat() }[f]()), TIPO = { mp4:'video/mp4', mov:'video/quicktime', webm:'video/webm', mkv:'video/x-matroska' };
  // Fotos y vídeos distintos: cada imagen se dibuja en un lienzo con la forma del vídeo principal y se graba todo seguido
  async function juntar(v, I, tr, o, w, prog){
    const m = await motor(), alto = () => { if(w.parar) throw new Error('parado'); }, mp = o.f === 'mp4' || o.f === 'mov', fm = FM(m, o.f), sal = salida(m, fm), out = sal.out, vcs = fm.getSupportedVideoCodecs(), g = I.rot % 180, W0 = g ? I.h : I.w, H0 = g ? I.w : I.h; let c = null, W, H, rate;
    for(const e of [1, 1920 / Math.max(W0, H0)]){ if(e > 1) break; W = Math.max(2, Math.round(W0 * e / 2) * 2); H = Math.max(2, Math.round(H0 * e / 2) * 2); rate = Math.round(lim(Math.max(I.rate * 1.6, W * H * 3), 2e6, 40e6)); for(const x of mp ? ['avc', 'hevc', 'vp9'] : ['vp9', 'vp8', 'avc']) if(vcs.includes(x) && await m.canEncodeVideo(x, { width:W, height:H, bitrate:rate }).catch(() => false)){ c = x; break; } if(c) break; }
    if(!c) throw new Error('no se puede grabar'); const li = document.createElement('canvas'); li.width = W; li.height = H; const x = li.getContext('2d', { alpha:false }); x.imageSmoothingQuality = 'high';
    const vs = new m.CanvasSource(li, { codec:c, bitrate:rate, keyFrameInterval:2 }), fps = lim(Math.round(I.fps), 24, 60); out.addVideoTrack(vs);
    const pl = []; let t0 = 0; for(const t of tr){ const Ii = t.s.foto ? null : await mirar(t.s), a = Ii ? Math.max(Ii.ini, t.a) : t.a; pl.push({ s:t.s, ll:t.ll, I:Ii, a, b:t.b, en:t0, a0:t.a, b0:t.b, e0:t.en }); t0 += t.b - a; } const tot = t0;
    let as = null; if(musica(v).some(z => z.m.v) || (!mudo(v) && pl.some(p => p.I && p.I.at && p.I.ac))){ as = await fuenteSonido(m, fm, mp); out.addAudioTrack(as); }
    if(v.tx.length) await TX.preparar(); await out.start();
    // pinta la imagen con sus textos y la graba; si una imagen dura mucho y hay un texto moviéndose, se reparte en varias
    const echa = async (base, t, d, tl, k) => { const l = v.tx.filter(z => TX.ini(z) < tl + d && TX.fin(z, v.tot) > tl - .001), n = l.length && d * fps > 1.5 ? Math.ceil(d * fps - .3) : 1; for(let i = 0; i < n; i++){ alto(); base(); if(l.length) TX.dibuja(x, W, H, Math.min(v.tot, tl + (i + .5) * d / n), l, v.tot); await vs.add(t + i * d / n, d / n, { keyFrame:k && !i }); } };
    try{
      const imagen = async () => { for(const p of pl){ let k = true;
          if(p.s.foto){ dibujaFoto(x, W, H, p); let b = null; if(v.tx.length){ b = document.createElement('canvas'); b.width = W; b.height = H; b.getContext('2d').drawImage(li, 0, 0); } const N = Math.max(1, Math.round((p.b - p.a) * fps)), d = (p.b - p.a) / N; for(let i = 0; i < N; i++){ alto(); await echa(() => { if(b) x.drawImage(b, 0, 0); }, p.en + i * d, d, p.e0 + i * d, k); k = false; prog((p.en + i * d) / tot); } continue; }
          let ulti = -1; for await(const s of new m.VideoSampleSink(p.I.vt).samples(p.a, p.b)){ try{ alto(); const a = Math.max(p.a, s.timestamp), b = Math.min(p.b, s.timestamp + (s.duration || 1 / 30)), t = a - p.a + p.en; if(b - a > .0005 && t > ulti){ ulti = t; const sw = s.displayWidth, sh = s.displayHeight, e = (p.ll ? Math.max : Math.min)(W / sw, H / sh), dw = sw * e, dh = sh * e; await echa(() => { x.fillStyle = '#000'; if(dw < W - .5 || dh < H - .5) x.fillRect(0, 0, W, H); s.draw(x, (W - dw) / 2, (H - dh) / 2, dw, dh); }, t, b - a, p.e0 + a - p.a0, k); k = false; prog(t / tot); } } finally{ s.close(); } } }
        vs.close(); };
      await Promise.all([imagen(), as ? echaSonido(m, as, v, I, pl, alto) : 0]); await out.finalize();
    }catch(e){ try{ await out.cancel(); }catch(y){} throw e; }
    return { blob:sal.blob(TIPO[o.f]), dur:tot, copia:false };
  }
  async function cortar(v, I, tr, o, w, prog){
    if(mixto(v)) return juntar(v, I, tr, o, w, prog);
    const m = await motor(), alto = () => { if(w.parar) throw new Error('parado'); }, ps = new m.EncodedPacketSink(I.vt), op = {};
    const cabe = !(o.f === 'mp4' || o.f === 'mov') || /^(avc|hevc)$/.test(I.cod);   // un MP4 con imagen de tipo web (VP9…) no se vería en todas partes: se vuelve a grabar
    let copia = o.m === 'rapido' && (cabe || !I.deco);
    // dónde empieza de verdad cada trozo si se copia sin volver a grabar
    const planes = []; for(const t of tr){ let k = await ps.getKeyPacket(Math.max(I.ini, t.a), { verifyKeyPackets:true }) || await ps.getFirstKeyPacket(); if(!k) break; const s = await ps.getNextKeyPacket(k, { verifyKeyPackets:true }); let c = k; if(s && s.timestamp < t.b - .1 && s.timestamp - t.a < t.a - k.timestamp) c = s; planes.push({ k:c, a:Math.max(t.a <= .001 ? I.ini : 0, c.timestamp), b:t.b, dif:Math.abs(c.timestamp - Math.max(I.ini, t.a)) }); alto(); }
    if(!copia && cabe && planes.length === tr.length && planes.every(p => p.dif < .021)) copia = true;   // los trozos ya empiezan en un fotograma clave: no hace falta volver a grabar
    if(copia && planes.length !== tr.length) throw new Error('sin fotogramas clave');
    const fm = FM(m, o.f), tipo = TIPO[o.f];
    const sal = salida(m, fm), out = sal.out;
    // imagen
    let vs; const vcs = fm.getSupportedVideoCodecs();
    if(copia){ if(!vcs.includes(I.cod)) throw new Error('imagen'); vs = new m.EncodedVideoPacketSource(I.cod); }
    else { const rate = Math.round(Math.min(60e6, Math.max(1.2e6, I.rate * 1.2))), w2 = I.w & ~1, h2 = I.h & ~1; let c = null, esc = null;
      for(const s of [1, 1920 / Math.max(I.w, I.h)]){ if(s >= 1 && esc !== null) break; esc = s; for(const x of (o.f === 'mp4' || o.f === 'mov' ? [...new Set([I.cod === 'hevc' ? 'hevc' : 'avc', 'avc', 'hevc', 'vp9'])] : [...new Set([I.cod, 'vp9', 'vp8', 'avc'])])) if(vcs.includes(x) && await m.canEncodeVideo(x, { width:Math.round(w2 * s / 2) * 2, height:Math.round(h2 * s / 2) * 2, bitrate:rate }).catch(() => false)){ c = x; break; } if(c) break; }
      if(!c) throw new Error('no se puede grabar'); const an = Math.round(w2 * esc / 2) * 2, al = Math.round(h2 * esc / 2) * 2;
      vs = new m.VideoSampleSource({ codec:c, bitrate:rate, keyFrameInterval:2, ...(an !== I.w || al !== I.h ? { transform:{ width:I.rot % 180 ? al : an, height:I.rot % 180 ? an : al, fit:'fill' } } : {}) }); op.gira = an === I.w && al === I.h; }
    out.addVideoTrack(vs, copia || op.gira ? { rotation:I.rot } : {});
    // sonido: se copia tal cual si no se ha tocado; si no, se mezcla. Si el navegador no sabe grabar AAC, se usa el de video-aac.js
    let as = null, conv = false; const mez = tocado(v), hay = musica(v).some(x => x.m.v) || (I.at && I.ac && !mudo(v)), acs = fm.getSupportedAudioCodecs(), mp = o.f === 'mp4' || o.f === 'mov';
    if(hay){ if(!mez && acs.includes(I.ac) && !(mp && !/^(aac|mp3|pcm)/.test(I.ac))) as = new m.EncodedAudioPacketSource(I.ac);
      else { as = await fuenteSonido(m, fm, mp); conv = true; }
      out.addAudioTrack(as); }
    await out.start();
    let total = 0; const tot = tr.reduce((s, t) => s + t.b - t.a, 0);
    try{
      // 1.º dónde cae cada trozo en el vídeo nuevo
      const pl = []; let t0 = 0;
      for(let i = 0; i < tr.length; i++){
        if(!copia){ const a = Math.max(I.ini, tr[i].a), b = tr[i].b; pl.push({ a, b, en:t0, I, a0:tr[i].a, b0:tr[i].b, e0:tr[i].en }); t0 += b - a; continue; }
        const p = planes[i]; let ult = p.k, cola = [], max = p.a, k = 0;   // último paquete que hace falta (los fotogramas pueden venir desordenados)
        for await(const x of ps.packets(p.k, undefined, { metadataOnly:true })){ alto(); if(x.timestamp < p.b - .001){ ult = x; k = 0; } else if(++k > 20) break; }
        for await(const x of ps.packets(p.k, undefined, { metadataOnly:true })){ if(x.timestamp >= p.a) max = Math.max(max, x.timestamp + x.duration); if(x.sequenceNumber >= ult.sequenceNumber) break; }
        pl.push({ a:p.a, b:max, en:t0, k:p.k, ult, I, a0:tr[i].a, b0:tr[i].b, e0:tr[i].en }); t0 += max - p.a;
      }
      total = t0;
      const imagen = async () => { let pri = true;
        for(const p of pl){
          if(copia){ for await(const x of ps.packets(p.k)){ alto(); if(x.timestamp >= p.a - 1e-6){ await vs.add(x.clone({ timestamp:x.timestamp - p.a + p.en }), pri ? { decoderConfig:I.cfg } : undefined); pri = false; prog((x.timestamp - p.a + p.en) / tot); } if(x.sequenceNumber >= p.ult.sequenceNumber) break; } }
          else { let k = true, ulti = -1; for await(const s of new m.VideoSampleSink(I.vt).samples(p.a, p.b)){ try{ alto(); const a = Math.max(p.a, s.timestamp), b = Math.min(p.b, s.timestamp + (s.duration || 1 / 30)); if(b - a > .0005 && a - p.a + p.en > ulti){ ulti = a - p.a + p.en; s.setTimestamp(ulti); s.setDuration(b - a); await vs.add(s, { keyFrame:k }); k = false; prog(ulti / tot); } } finally{ s.close(); } } } }
        vs.close(); };
      const sonido = async () => { if(!as) return;
        if(conv){ await echaSonido(m, as, v, I, pl, alto); return; }
        let pri = true, fina = 0; const cfg = await I.at.getDecoderConfig(), sk = new m.EncodedPacketSink(I.at);
        for(const p of pl){
          const p0 = await sk.getPacket(p.a) || await sk.getFirstPacket(); if(!p0) continue;
          for await(const x of sk.packets(p0)){ alto(); const c = x.timestamp + x.duration / 2; if(c < p.a) continue; if(c >= p.b) break; const t = Math.max(fina, x.timestamp - p.a + p.en); fina = t + x.duration * .98; await as.add(x.clone({ timestamp:t }), pri ? { decoderConfig:cfg } : undefined); pri = false; } }
        as.close(); };
      await Promise.all([imagen(), sonido()]); await out.finalize();
    }catch(e){ try{ await out.cancel(); }catch(x){} throw e; }
    return { blob:sal.blob(tipo), dur:total, copia };
  }
  return { abrir, cerrar, poner, ponerAudio, insertaFotos, _v:act, _fin:fin_, _P:P, _ocupado:() => !!trabajo, get abierto(){ return !!V; } };
})();
