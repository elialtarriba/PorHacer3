/* PorHacer3 · V22.8 · actualizar.js — avisa cuando hay una versión nueva (módulo independiente).
   · Lee sw.js de internet y mira la versión que lleva escrita (manual.bin?v=V…). Por eso en cada versión hay que cambiarla ahí, y sw.js se sube el último.
   · La etiqueta de la versión de la portada: verde con ✓ = al día; amarilla «Actualizar» = hay una nueva; roja = no se ha podido comprobar. Al tocarla, comprueba.
   · El aviso con botones solo le sale a la administradora. Nunca se actualiza sola: podría haber algo a medias. */
const Actualizar = {
  nueva:'', dia:false, _ult:0, _luego:0, _va:false,
  num(v){ const m = /V(\d+)(?:\.(\d+))?/.exec(v || ''); return m ? +m[1] * 10000 + +(m[2] || 0) : 0; },
  async lee(url){ const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try{ const r = await fetch(url, { cache:'no-store', signal:c.signal }); if(!r.ok) throw new Error(r.status); return await r.text(); } finally { clearTimeout(t); } },
  // true = se ha podido comprobar
  async mira(){
    if(!location.protocol.startsWith('http')) return false; this._ult = Date.now();
    try{ const m = /manual\.bin\?v=(V[\d.]+)/.exec(await this.lee('sw.js')); if(!m) throw new Error('sin versión'); const hay = this.num(m[1]) > this.num(VERSION); this.nueva = hay ? m[1] : ''; this.dia = !hay; this.pinta(); return true; }
    catch(e){ this.dia = false; this.pinta(); return false; }
  },
  pinta(){
    const p = $('#verTxt2'); if(!p) return; p.classList.toggle('al-dia', this.dia); p.classList.toggle('hay-nueva', !!this.nueva);
    p.textContent = this.nueva ? '↻ Actualizar' : VERSION + (this.dia ? ' ✓' : ''); p.setAttribute('aria-label', this.nueva ? `Hay una versión nueva: ${this.nueva}. Tienes la ${VERSION}. Actualizar` : this.dia ? VERSION + ', la última versión' : VERSION + '. Comprobar si es la última');
    if(!this.nueva){ const a = $('#acAviso'); if(a) a.remove(); return; }
    if(Date.now() > this._luego && typeof Aparatos !== 'undefined' && Aparatos.esAdmin()) this.aviso();
  },
  // algo que se perdería al volver a cargar
  medias(){ return (typeof Arranque !== 'undefined' && Arranque.ocupada()) || $$('.abierto').some(e => e.id !== 'ajustes'); },
  aviso(tx, si, no){
    let a = $('#acAviso'); if(a && !tx) return; if(!a){ a = document.createElement('div'); a.id = 'acAviso'; a.setAttribute('role', 'status'); document.body.appendChild(a); }
    a.innerHTML = `<p>${tx || `<b>Hay una versión nueva: ${this.nueva}</b><br>Aquí tienes la ${VERSION}.`}</p><div>${no === false ? '' : `<button data-no>${no || 'Luego'}</button>`}<button class="si" data-si>${si || '↻ Actualizar'}</button></div>`;
    a.querySelector('[data-si]').onclick = () => this.pide(!!tx); const n = a.querySelector('[data-no]'); if(n) n.onclick = () => { this._luego = Date.now() + 3 * 3600 * 1000; a.remove(); };
  },
  pide(seguro){
    if(!seguro && this.medias()){ this.aviso('<b>Tienes algo a medias.</b><br>Guárdalo antes: si actualizas ahora, se pierde lo que no hayas guardado.', 'Actualizar igualmente', 'Seguir aquí'); return; } this.hazlo(seguro);
  },
  async hazlo(seguro){
    if(this._va) return; this._va = true; const a = $('#acAviso') || (this.aviso('…'), $('#acAviso')), mal = t => { this._va = false; a.innerHTML = `<p>${t}</p><div><button class="si">Vale</button></div>`; a.querySelector('button').onclick = () => { this._luego = Date.now() + 10 * 60 * 1000; a.remove(); }; };
    a.innerHTML = '<p><b>Actualizando…</b></p>';
    try{ // se mira que esté todo publicado antes de volver a cargar
      const h = await this.lee('index.html'), m = /src="(app\.js\?v=\d+)"/.exec(h), v = m && /const VERSION = '(V[\d.]+)'/.exec(await this.lee(m[1])); if(!v || this.num(v[1]) < this.num(this.nueva)){ mal('<b>Todavía se está publicando.</b><br>Prueba otra vez dentro de unos minutos.'); return; }
    }catch(e){ mal('<b>No se ha podido actualizar.</b><br>Mira si hay internet y prueba otra vez.'); return; }
    try{ sessionStorage.setItem('ph3-act', this.nueva); }catch(e){}
    try{ if(!seguro && !this.medias()) salirAPortada(); }catch(e){ console.warn(e); }   // guarda lo que haya abierto
    try{ await Promise.race([fetch('./', { cache:'reload' }), new Promise(r => setTimeout(r, 6000))]); const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if(r) r.update().catch(() => {}); }catch(e){}
    setTimeout(() => location.reload(), 900);
  },
  async toca(){
    if(this.nueva){ this.aviso(); const a = $('#acAviso'); if(a) this.pide(false); return; } toast('Comprobando…', null, null, 8000);
    if(!await this.mira()) toast(`Tienes la ${VERSION}. No he podido comprobar si es la última`, null, null, 4000); else if(this.nueva){ toast('Hay una versión nueva', null, null, 1500); this.aviso(); } else toast(`✅ Tienes la última versión, la ${VERSION}`, null, null, 3500);
  },
  iniciar(){
    const s = document.createElement('style'); s.textContent = `#verTxt2{cursor:pointer;white-space:nowrap}#verTxt2.al-dia{background:#1d7a40;color:#fff}#verTxt2.hay-nueva{background:#ffc400;color:#2a2000}
#acAviso{position:fixed;z-index:100000;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 10px);width:min(430px,calc(100vw - 24px));box-sizing:border-box;padding:13px 14px;border-radius:16px;background:#2b2b30;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.45);font-size:15.5px;line-height:1.4}#acAviso p{margin:0}#acAviso div{display:flex;gap:8px;margin-top:11px}#acAviso button{flex:1;min-height:46px;padding:6px 10px;border-radius:12px;border:1.5px solid #8a8a92;background:none;color:#fff;font:inherit;font-weight:800;cursor:pointer}#acAviso .si{background:#ffc400;border-color:#ffc400;color:#2a2000}`; document.head.appendChild(s);
    const p = $('#verTxt2'); if(p){ p.setAttribute('role', 'button'); p.tabIndex = 0; p.onclick = e => { e.stopPropagation(); this.toca(); }; p.onkeydown = e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); this.toca(); } }; }
    let q = ''; try{ q = sessionStorage.getItem('ph3-act') || ''; sessionStorage.removeItem('ph3-act'); }catch(e){}
    if(q) setTimeout(() => toast(this.num(VERSION) >= this.num(q) ? `✅ Actualizada: ya tienes la ${VERSION}` : 'No se ha actualizado. Cierra la app del todo y ábrela dos veces', null, null, 5000), 1800);
    setTimeout(() => this.mira(), 3000); [9000, 25000].forEach(t => setTimeout(() => this.pinta(), t));   // la cuenta puede tardar en entrar
    setInterval(() => { if(!document.hidden) this.mira(); }, 30 * 60 * 1000); document.addEventListener('visibilitychange', () => { if(!document.hidden && Date.now() - this._ult > 5 * 60 * 1000) this.mira(); }); addEventListener('online', () => setTimeout(() => this.mira(), 1500));
  }
};
