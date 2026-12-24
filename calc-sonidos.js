/* PorHacer3 · calc-sonidos.js (V20.28) — los sonidos de las teclas, para las dos calculadoras. Se crean al momento: no hay archivos de sonido.
   El elegido es el mismo en las dos (ph3_calc_tono). Mientras no se elija ninguno, cada calculadora suena como siempre. Encender o apagar va aparte en cada una. */
window.CalcSon = (() => {
  const LISTA = [['plusmax', 'Clic', 'El de la PlusMax'], ['siempre', 'Toque suave', 'El de la calculadora de siempre'], ['teclado', 'Teclado', 'Tecla de ordenador'], ['maquina', 'Máquina de escribir', 'Golpe metálico']];
  let A = null;
  const guardado = () => { try{ return localStorage.getItem('ph3_calc_tono'); }catch(e){ return null; } };
  const actual = suyo => { const g = guardado(); return LISTA.some(x => x[0] === g) ? g : suyo; };
  const elegir = v => { try{ localStorage.setItem('ph3_calc_tono', v); }catch(e){} };
  // un golpe de ruido filtrado: t = cuándo, s = segundos, p = lo rápido que se apaga
  function ruido(x, a, t, s, p, tipo, hz, q, vol){ const n = Math.max(1, Math.floor(x.sampleRate * s)), b = x.createBuffer(1, n, x.sampleRate), d = b.getChannelData(0); for(let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, p); const r = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); r.buffer = b; f.type = tipo; f.frequency.value = hz; f.Q.value = q; g.gain.value = vol; r.connect(f); f.connect(g); g.connect(a); r.start(t); }
  function tono(x, a, t, s, de, hasta, vol, forma){ const o = x.createOscillator(), g = x.createGain(); o.type = forma || 'sine'; o.frequency.setValueAtTime(de, t); if(hasta !== de) o.frequency.exponentialRampToValueAtTime(hasta, t + s * .75); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + s); o.connect(g); g.connect(a); o.start(t); o.stop(t + s + .01); }
  function dibuja(x, a, v, t){
    if(v === 'siempre') tono(x, a, t, .05, 520, 230, .12);
    else if(v === 'teclado'){ ruido(x, a, t, .035, 5, 'lowpass', 1500, .7, .75); tono(x, a, t, .05, 210, 110, .3); ruido(x, a, t + .075, .018, 6, 'bandpass', 3600, 1.1, .3); }      // baja la tecla y, un poquito después, sube
    else if(v === 'maquina'){ ruido(x, a, t, .022, 4, 'highpass', 2600, .7, .3); tono(x, a, t, .07, 1870, 1870, .06, 'triangle'); tono(x, a, t, .05, 3140, 3140, .05); tono(x, a, t, .06, 150, 80, .3); ruido(x, a, t + .05, .02, 5, 'bandpass', 1900, 1.4, .22); }
    else { ruido(x, a, t, .03, 6, 'bandpass', 2600, .8, .55); tono(x, a, t, .055, 330, 120, .28); }
  }
  function toca(v){ try{ A = A || new (window.AudioContext || window.webkitAudioContext)(); const ya = () => { dibuja(A, A.destination, v, A.currentTime); window._clics = (window._clics || 0) + 1; window._tono = v; }; if(A.state === 'running') ya(); else A.resume().then(ya, () => {}); }catch(e){} }
  // el iPhone solo deja sonar después de un toque completo: aquí se despierta el sonido
  ['touchend', 'click'].forEach(ev => addEventListener(ev, () => { if(A && A.state !== 'running') A.resume().catch(() => {}); }, { passive:true }));
  return { LISTA, actual, elegir, toca, dibuja };
})();
