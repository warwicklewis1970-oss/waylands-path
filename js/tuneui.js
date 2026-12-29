// Waylands Path v5.20 - Threshold and Smoothing sliders in ☰ Menu › 2 · Trace, with a live preview while dragging.
// Values are stored in S.trace.thr / S.trace.sm only once he moves a slider, so untouched designs stay exactly as in v5.19.
// While dragging: a quick trace of a smaller copy of the picture (shown in blue, nothing is changed yet). On release: the full trace.
'use strict';
window.TU = (() => {
  const $ = id => document.getElementById(id);
  const P = { prev: null, seq: 0, t: null, busy: false, auto: null, autoFor: null, drag: false };
  const hasPic = () => !!(typeof srcImg !== 'undefined' && srcImg && S.src && S.src.kind === 'image');
  function kindNow() { const e = S.trace.engine || 'classic'; if (S.trace.kind === 'photo') return 'photo';
    if (e === 'smart') { const k = S.trace.smartKind || 'auto'; if (k !== 'auto') return k; return lastTr && lastTr.engine === 'smart' && lastTr.smart ? lastTr.smart.kind : 'line'; }
    return 'line'; }
  function autoThr() { if (!hasPic()) return 128; if (P.autoFor !== srcImg) { try { P.auto = TN.autoInfo(srcImg, S.trace).thr; } catch (e) { P.auto = 128; } P.autoFor = srcImg; } return P.auto; }
  function sync() { if (!$('tnBox')) return; const k = kindNow(), line = k === 'line', photo = k === 'photo';
    $('tnBox').hidden = photo; $('tnThrRow').hidden = !line;
    const at = autoThr(), thr = S.trace.thr != null ? S.trace.thr : at, sm = S.trace.sm != null ? S.trace.sm : 0;
    $('tnThr').value = thr; $('tnThrOut').textContent = S.trace.thr != null ? String(thr) : `${at} auto`;
    $('tnSm').value = sm; $('tnSmOut').textContent = S.trace.sm != null && sm > 0 ? String(sm) : '0 auto';
    const on = S.trace.thr != null || S.trace.sm != null; $('tnAuto').disabled = !on;
    $('tnAuto').textContent = on ? '↺ Auto (back to what Smart trace picked)' : '↺ Auto (in use)';
    $('tnNote').textContent = P.busy ? 'Quick preview…' : P.prev ? 'Quick preview (blue). The full trace follows when you let go.' : '';
    if (!line && !photo) $('tnHint').innerHTML = '<b>Smoothing</b>: more = rounder, fewer points. (Threshold is for black-and-white line art, so it is hidden for colour.)';
    else $('tnHint').innerHTML = '<b>Threshold</b>: slide right to pick up fainter lines, left for only the darkest. <b>Smoothing</b>: more = rounder, fewer points.'; }
  function paint(px) { if (!P.prev) return; if (P.src && P.src !== srcImg) { P.prev = null; return; } ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.82)'; if (S.src && S.src.w) ctx.fillRect(0, 0, S.src.w, S.src.h);
    ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 1.8 * px; ctx.beginPath(); for (const p of P.prev) tracePath(p); ctx.stroke(); ctx.restore(); }
  const scaleP = (p, k) => { for (const n of p.n) { n.x *= k; n.y *= k; if (n.i) { n.i[0] *= k; n.i[1] *= k; } if (n.o) { n.o[0] *= k; n.o[1] *= k; } } return p; };
  async function quick() { if (!hasPic()) return; const seq = ++P.seq; P.busy = true; sync();
    try { if (P.smallFor !== srcImg) { P.small = TN.shrink(srcImg, 640); P.smallFor = srcImg; } const s = P.small; const o = Object.assign({}, S.trace); if (o.engine === 'smart' && kindNow() !== 'line') delete o.thr; if (s.k !== 1) o.tuneScale = s.k;
      const src = srcImg; const r = await runTuneTrace(s.img, o, 'mainPreview'); if (seq !== P.seq || src !== srcImg) return; P.busy = false;
      if (r && !r.error) { P.prev = r.paths.map(p => scaleP(BZ.clone(p), s.k)); } } catch (e) { if (seq !== P.seq) return; P.busy = false; }
    sync(); draw(); }
  function soon() {
    // stop an earlier full slider trace: the slider is moving again
    if (tuneLanes.mainFull && tuneLanes.mainFull.cur) { cancelTune('mainFull'); traceSeq++; document.getElementById('busy').hidden = true; }
    P.src = srcImg;
    // debounce, but keep showing previews during a continuous drag
    const wait = P.t ? clearTimeout(P.t) : null;
    const now = Date.now(); if (!P.first) P.first = now;
    if (!P.running) P.seq++;
    P.t = setTimeout(() => { P.t = null; P.first = 0; if (P.running) { P.again = true; return; } launch(); }, Math.min(140, Math.max(0, 400 - (now - P.first)))); }
  function launch() { P.running = true; P.again = false; quick().finally(() => { P.running = false; if (P.again) { P.again = false; if (!P.t && P.drag) launch(); } }); }
  function clearPrev() { clearTimeout(P.t); P.t = null; P.first = 0; P.again = false; P.seq++; cancelTune('mainPreview'); P.prev = null; P.busy = false; P.drag = false; }
  async function full() { clearPrev(); sync(); draw(); if (!hasPic()) return;
    tuneFullNext = true; try { await retrace(true); } finally { tuneFullNext = false; } // retrace itself puts stored detail areas back
    sync(); }
  function onRetrace() { if (P.prev || P.busy || P.t) { clearPrev(); } }
  function setThr(v) { S.trace.thr = Math.round(+v); }
  function setSm(v) { S.trace.sm = Math.round(+v); }
  function wire() { if (!$('tnBox')) return;
    const thr = $('tnThr'), sm = $('tnSm');
    thr.addEventListener('input', e => { setThr(e.target.value); P.drag = true; sync(); soon(); });
    thr.addEventListener('change', e => { setThr(e.target.value); P.drag = false; full(); });
    sm.addEventListener('input', e => { setSm(e.target.value); P.drag = true; sync(); soon(); });
    sm.addEventListener('change', e => { setSm(e.target.value); P.drag = false; full(); });
    $('tnAuto').onclick = () => { if (S.trace.thr == null && S.trace.sm == null) return; delete S.trace.thr; delete S.trace.sm; full(); toast('Threshold and Smoothing back to Auto'); };
    sync(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  return { P, sync, paint, clearPrev, kindNow, autoThr, onRetrace };
})();
