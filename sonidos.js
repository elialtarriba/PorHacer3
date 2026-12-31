/* PorHacer3 · V25 · sonidos.js — los sonidos para los vídeos (módulo independiente; lo usa video.js, que funciona sin él).
   sonidos.bin = 4 bytes con lo que mide el índice · índice JSON { nombre:[desde, bytes, segundos, se puede alargar, periodo exacto] } · los .mp3 seguidos.
   Los que se pueden alargar se repiten fundiendo el final con el principio, para que no se note la junta. hace(ctx, k, d) devuelve un AudioBuffer de d segundos.
   De dónde salen: aplausos, ovación, risas, puerta, cristal, lluvia, mar, trueno, pájaros, perro, gato, claxon, campanas, fuegos y reloj son grabaciones de freesound.org de dominio público (CC0),
   cogidas de los clips de github.com/karolpiczak/ESC-50. Los demás están hechos por ordenador para esta app. Cómo se hizo: haz.py, en la fuente del manual. */
const VSonidos = (() => {
  const G = [['Público', [['aplausos', '👏', 'Aplausos'], ['ovacion', '🙌', 'Ovación'], ['risas', '😂', 'Risas'], ['risa', '🤣', 'Una risa']]],
    ['Golpes y efectos', [['golpe', '💥', 'Golpe seco'], ['pop', '🫧', 'Pop'], ['fiu', '💨', 'Fiu, algo pasa'], ['cristal', '🔨', 'Cristal roto'], ['redoble', '🥁', 'Redoble'], ['chiste', '🎭', 'Ba dum tss'], ['tachan', '🎺', '¡Tachán!'], ['magia', '✨', 'Magia'], ['acierto', '✅', 'Acierto'], ['error', '❌', 'Error'], ['latido', '❤️', 'Latidos']]],
    ['Agua y naturaleza', [['chapuzon', '💦', 'Chapuzón'], ['mar', '🌊', 'Mar'], ['lluvia', '🌧', 'Lluvia'], ['trueno', '⛈', 'Trueno'], ['pajaros', '🐦', 'Pájaros'], ['perro', '🐶', 'Perro'], ['gato', '🐱', 'Gato']]],
    ['Cosas', [['puerta', '🚪', 'Llaman a la puerta'], ['timbre', '🔔', 'Timbre'], ['claxon', '🚗', 'Claxon'], ['campanas', '⛪️', 'Campanas'], ['reloj', '⏰', 'Reloj'], ['foto', '📸', 'Cámara de fotos'], ['silbato', '😗', 'Silbato'], ['fuegos', '🎆', 'Fuegos artificiales']]]];
  const T = G.flatMap(g => g[1]), de = k => T.find(x => x[0] === k), nombre = k => { const x = de(k); return x ? x[1] + ' ' + x[2] : 'Sonido'; };
  let P = null; const B = {};
  const carga = () => P || (P = (async () => { const r = await fetch('sonidos.bin?v=1'); if(!r.ok) throw new Error('sonidos ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0); return { b, ix:JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), n:4 + n }; })().catch(e => { P = null; throw e; }));
  const crudo = (c, k) => B[k] || (B[k] = carga().then(({ b, ix, n }) => c.decodeAudioData(b.slice(n + ix[k][0], n + ix[k][0] + ix[k][1]))).catch(e => { delete B[k]; throw e; }));
  async function hace(c, k, d){
    const f = await crudo(c, k), i = (await carga()).ix[k], sr = f.sampleRate, x = f.getChannelData(0); if(!i[3]) return f; d = Math.max(.3, d || 4);
    const per = i[4], X = Math.round((per ? .03 : .35) * sr), s = Math.round(.06 * sr), cabe = Math.min(x.length, Math.round(i[2] * sr)) - s - X - Math.round(.02 * sr), L = per ? Math.floor(cabe / sr / per) * Math.round(per * sr) : cabe, N = Math.round(d * sr), o = c.createBuffer(1, N, sr), y = o.getChannelData(0);
    for(let a = 0; a < N; a += L) for(let j = 0, m = Math.min(L + X, N - a); j < m; j++){ const e = a && j < X ? j / X : 1, z = j >= L ? 1 - (j - L) / X : 1; y[a + j] += x[s + j] * (per ? e * z : Math.sqrt(e * z)); } return o;
  }
  // la hoja para elegir. ok(k, d) = poner ese sonido, que dure d segundos. ctx() da el AudioContext despierto
  function elige(hoja, ctx, ok, donde){
    let k = '', d = 4, s = null, ix = null, turno = 0; const h = hoja(''), seg = x => String(x).replace('.', ',') + ' s', calla = () => { if(s) try{ s.stop(); }catch(e){} s = null; };
    const suena = async () => { calla(); const t = ++turno, c = ctx(); try{ const b = await hace(c, k, d); if(t !== turno || !h.isConnected) return; s = c.createBufferSource(); const g = c.createGain(); s.buffer = b; s.connect(g); g.connect(c.destination); if(ix && ix[k][3]){ const f = Math.min(1, d / 4); g.gain.setValueAtTime(1, c.currentTime + d - f); g.gain.linearRampToValueAtTime(0, c.currentTime + d); } s.start(); }catch(e){ console.warn('Sonidos:', e); mal(); } };
    const mal = () => { const p = h.querySelector('[data-mal]'); if(p) p.textContent = 'No se han podido abrir los sonidos. La primera vez hace falta internet.'; };
    const pinta = () => { const y = h.firstChild.scrollTop, l = k && ix && ix[k][3]; h.firstChild.innerHTML = `<h3>👏 Poner un sonido</h3><p>Toca uno para oírlo.</p><p data-mal style="color:#b3170f"></p><div class="vs-l">${G.map(([t, l]) => `<b>${t}</b><div class="vgs">${l.map(([q, e, n]) => `<button class="vg${q === k ? ' on' : ''}" data-s="${q}"><i style="font-style:normal;font-size:25px;line-height:31px">${e}</i><span>${n}</span></button>`).join('')}</div>`).join('')}</div><div class="vs-p">${l ? `<label class="vi-vo">Dura<input type="range" min="0.5" max="30" step="0.5" value="${d}" aria-label="Segundos que dura"><em>${seg(d)}</em></label>` : k && ix ? `<p>${nombre(k)} dura ${seg(Math.round(ix[k][2] * 10) / 10)}.</p>` : ''}<div class="vi-dos"><button class="vb" data-no>Cancelar</button><button class="vb pri" data-ok ${k ? '' : 'disabled'}>Ponerlo en ${donde}</button></div></div>`;
      h.firstChild.scrollTop = y; const r = h.querySelector('input'); if(r){ r.oninput = () => { d = +r.value; r.nextElementSibling.textContent = seg(d); }; r.onchange = suena; } };
    pinta(); carga().then(x => { ix = x.ix; if(h.isConnected) pinta(); }, e => { console.warn('Sonidos:', e); mal(); });
    h.onclick = e => { const b = e.target.closest('button'); if(!b) return; e.stopPropagation(); if(b.dataset.s){ k = b.dataset.s; pinta(); suena(); return; } calla(); turno++; h.remove(); if('ok' in b.dataset) ok(k, d); };
  }
  const largo = async k => !!(await carga()).ix[k][3];
  return { G, nombre, carga, hace, elige, largo, CSS:'#viV .vs-l{display:flex;flex-direction:column;gap:7px}#viV .vs-l .vgs{margin:0}#viV .vs-p{position:sticky;bottom:-18px;margin:0 -16px -18px;padding:10px 16px 18px;background:var(--card,#fff);border-top:1.5px solid var(--line,#d5d5da);display:flex;flex-direction:column;gap:8px}' };
})();
