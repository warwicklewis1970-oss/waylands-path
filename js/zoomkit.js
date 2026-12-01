// v5.14 zoom kit: a big 🔍 target zoom (tap or drag the crosshair to the spot, it zooms in there), − / + / ⤢ Fit buttons that are always on screen,
// an optional "buttons only" switch that turns pinch off, an optional loupe for aiming, and one-time tool help (? button).
// While 🔍 is on, touches only move the crosshair - they can never edit anything.
window.ZM = (() => {
  const $ = id => document.getElementById(id), B = document.body;
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } };
  const Z = { on: false, noPinch: get('wp-nopinch', '0') === '1', loupe: get('wp-loupe', '0') === '1', tx: 0, ty: 0, anim: 0 };
  const stageSize = () => { const r = cv.getBoundingClientRect(); return [r.width, r.height]; };
  // zoom by factor k; the point p (canvas px) ends up at the centre of the screen (toCentre) or stays where it is
  function zoom(k, p, toCentre, quick) {
    const [W, H] = stageSize(); const s0 = view.s, tx0 = view.tx, ty0 = view.ty, s1 = Math.max(0.05, Math.min(80, s0 * k)), kk = s1 / s0;
    const c = toCentre ? [W / 2, H / 2] : p, tx1 = c[0] - (p[0] - tx0) * kk, ty1 = c[1] - (p[1] - ty0) * kk;
    cancelAnimationFrame(Z.anim); if (quick || window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { view.s = s1; view.tx = tx1; view.ty = ty1; draw(); return s1 !== s0 * k; }
    const t0 = performance.now(), D = 180; const step = now => { const f = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - f, 3); view.s = s0 + (s1 - s0) * e; view.tx = tx0 + (tx1 - tx0) * e; view.ty = ty0 + (ty1 - ty0) * e; draw(); if (f < 1) Z.anim = requestAnimationFrame(step); };
    Z.anim = requestAnimationFrame(step); return Math.abs(s1 / s0 - k) > 1e-9;
  }
  const centre = () => { const [W, H] = stageSize(); return [W / 2, H / 2]; };
  function place(x, y) { Z.tx = x; Z.ty = y; const t = $('zmTarget'); if (t) { t.style.left = x + 'px'; t.style.top = y + 'px'; } }
  function ui() { const b = $('zmBtn'); if (b) { b.classList.toggle('on', Z.on); b.setAttribute('aria-pressed', String(Z.on)); } B.classList.toggle('zoomtool', Z.on); const t = $('zmTarget'); if (t) t.hidden = !Z.on;
    const np = $('setNoPinch'); if (np) np.checked = Z.noPinch; const lp = $('setLoupe'); if (lp) lp.checked = Z.loupe; }
  function enter() { if (window.CALM && CALM.st.place) CALM.cancelPlace(true); if (tool !== 'move') setTool('move'); Z.on = true; const c = centre(); place(c[0], c[1]); ui(); toast('Tap the spot you want to look at. The picture zooms in there.'); Z.idleT = Date.now(); }
  function exit() { if (!Z.on) return; Z.on = false; ui(); }
  function toggle() { Z.on ? exit() : enter(); }
  // gesture while 🔍 is on: the crosshair follows the finger, lifting the finger zooms in 2x there
  function down(e, p, u, base) { place(p[0], p[1]); Z.idleT = Date.now(); return Object.assign(base, { zm: true }); }
  function move(g, p) { g.moved = true; place(p[0], p[1]); }
  function up(g, e) { Z.idleT = Date.now(); const p = [Z.tx, Z.ty]; if (view.s >= 79.9) { toast('Zoomed in as far as it goes', 1500); return; } zoom(2, p, true); const c = centre(); place(c[0], c[1]); }
  function btnIn() { const p = Z.on ? [Z.tx, Z.ty] : centre(); zoom(2, p, Z.on); if (Z.on) { const c = centre(); place(c[0], c[1]); } }
  function btnOut() { zoom(0.5, centre(), false); }
  function btnFit() { cancelAnimationFrame(Z.anim); fit(); if (Z.on) { const c = centre(); place(c[0], c[1]); } }
  function onTool(t) { if (t !== 'move') exit(); }
  function tick() { if (Z.on && Date.now() - (Z.idleT || 0) > 30000) exit(); }
  // ---- loupe: a small magnified circle above the finger while you edit (off unless you switch it on in Menu › View & safety) ----
  let lp = null, lx = null;
  function loupeShow(e) { if (!Z.loupe || e.pointerType !== 'touch' || tool === 'move' || Z.on) return; lp = lp || $('loupe'); if (!lp) return; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dpr = cv.width / r.width, S0 = 44, D = 116;
    lx = lx || lp.getContext('2d'); lp.hidden = false; lx.clearRect(0, 0, D, D); lx.save(); lx.beginPath(); lx.arc(D / 2, D / 2, D / 2 - 2, 0, 7); lx.clip(); lx.fillStyle = '#f6f2ea'; lx.fillRect(0, 0, D, D);
    try { lx.drawImage(cv, (x - S0 / 2) * dpr, (y - S0 / 2) * dpr, S0 * dpr, S0 * dpr, 0, 0, D, D); const ik = $('ink'); if (ik && ik.width) lx.drawImage(ik, (x - S0 / 2) * (ik.width / r.width), (y - S0 / 2) * (ik.width / r.width), S0 * (ik.width / r.width), S0 * (ik.width / r.width), 0, 0, D, D); } catch (er) { /* */ }
    lx.restore(); lx.strokeStyle = '#082522'; lx.lineWidth = 3; lx.beginPath(); lx.arc(D / 2, D / 2, D / 2 - 2, 0, 7); lx.stroke(); lx.strokeStyle = '#e8590c'; lx.lineWidth = 1; lx.beginPath(); lx.moveTo(D / 2 - 7, D / 2); lx.lineTo(D / 2 + 7, D / 2); lx.moveTo(D / 2, D / 2 - 7); lx.lineTo(D / 2, D / 2 + 7); lx.stroke();
    let left = e.clientX - D / 2 + (e.clientX < 90 ? 70 : e.clientX > innerWidth - 90 ? -70 : 0), top = e.clientY - D - 56; if (top < r.top + 4) top = e.clientY + 56; lp.style.left = left + 'px'; lp.style.top = top + 'px'; }
  function loupeHide() { const l = $('loupe'); if (l) l.hidden = true; }
  // ---- one-time tool help + ? button ----
  function helpText() { const el = document.querySelector('#toolOpts .topts:not([hidden]) .t4h:not([id])') || document.querySelector('.topts:not([hidden]) .t4h:not([id])'); return el ? el.textContent.trim() : ''; }
  function onToolHelp(t) { if (t === 'move') return; setTimeout(() => { const k = 'toolhelp-' + t; let s = {}; try { s = JSON.parse(get('wp-hints-seen', '{}')); } catch (e) { s = {}; } if (s[k]) return; const h = helpText(); if (!h) return; s[k] = 1; put('wp-hints-seen', JSON.stringify(s)); toast.show((h.match(/^.*?[.!?](\s|$)/) || [h])[0].trim(), 2600); }, 60); }
  function wire() {
    $('zmBtn').onclick = toggle; $('zmIn').onclick = btnIn; $('zmOut').onclick = btnOut; $('zmFit').onclick = btnFit;
    const hb = $('helpTool'); if (hb) hb.onclick = () => { const on = !B.classList.contains('tool-help'); B.classList.toggle('tool-help', on); hb.classList.toggle('on', on); hb.setAttribute('aria-pressed', String(on)); };
    const np = $('setNoPinch'); if (np) np.onchange = () => { Z.noPinch = np.checked; put('wp-nopinch', Z.noPinch ? '1' : '0'); toast(Z.noPinch ? 'Pinch is off. Use 🔍, + and −.' : 'Pinch zoom is back on.', 2200); };
    const lq = $('setLoupe'); if (lq) lq.onchange = () => { Z.loupe = lq.checked; put('wp-loupe', Z.loupe ? '1' : '0'); loupeHide(); };
    cv.addEventListener('pointerdown', e => { B.classList.add('working'); toast.hide(); if (typeof gest !== 'undefined') loupeShow(e); });
    cv.addEventListener('pointermove', e => { if (Z.loupe && B.classList.contains('working') && typeof gest !== 'undefined' && gest && gest.moved) loupeShow(e); });
    // a tap on the drawing can make the panel grow, and the browser then "clicks" whatever button slid under your finger: swallow that ghost click
    let down = null, upAt = null; cv.addEventListener('pointerdown', () => { down = true; upAt = null; }, true);
    document.addEventListener('pointerup', e => { if (down) { down = null; upAt = { t: Date.now(), x: e.clientX, y: e.clientY }; } }, true);
    document.addEventListener('click', e => { if (upAt && e.target !== cv && Date.now() - upAt.t < 600 && Math.hypot(e.clientX - upAt.x, e.clientY - upAt.y) < 8) { e.stopPropagation(); e.preventDefault(); upAt = null; } }, true);
    const end = () => { B.classList.remove('working'); loupeHide(); setTimeout(toast.flush, 120); };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    setInterval(tick, 2000); ui();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  Object.assign(Z, { zoom, enter, exit, toggle, down, move, up, onTool, onToolHelp, place, ui, btnIn, btnOut, btnFit });
  return Z;
})();
