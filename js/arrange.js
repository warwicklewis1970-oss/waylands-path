// Waylands Path v5.17 - ⇹ Arrange: pick lines (tap to add / tap again to drop, or drag a box round them), then drag them,
// space them evenly (equal gaps or equal centres, across or down), set an exact gap in mm, line them up, size them,
// make evenly spaced copies (rows, hatching) or put them on another layer. Works on the active layer only (ETCH and CUT lines alike).
// Touching or nested lines move together as one piece; a typed name is always one piece and stays editable.
'use strict';
window.AR = (() => {
  const $ = id => document.getElementById(id), r2 = v => Math.round(v * 100) / 100, f1 = v => (Math.round(v * 10) / 10).toString();
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } };
  const A = { pick: new Set(), mode: get('wp-armode', 'gap') === 'ctr' ? 'ctr' : 'gap', gap: +get('wp-argap', 5) || 5, n: +get('wp-arn', 4) || 4, box: null };
  const tol = e => (e && e.pointerType === 'mouse' ? 10 : 22) / view.s;
  const ok = p => !!p && p.n && (p.n.length >= 2 || p.hole || p.slot) && (!window.LY || LY.editable(p));
  const picked = () => S.paths.filter(p => A.pick.has(p));
  function prune() { for (const p of [...A.pick]) if (!S.paths.includes(p) || !ok(p)) A.pick.delete(p); }
  function clear() { A.pick.clear(); A.box = null; panel(); draw(); }
  // the whole name, when a line of a typed name is picked
  const withName = p => p.tx ? S.paths.filter(q => q.tx === p.tx) : [p];
  function hit(u, e, only) { let best = null; S.paths.forEach(p => { if (!ok(p) || (only && !only(p))) return; const r = p.n.length >= 2 ? BZ.nearest(p, u, 0.3) : null; const d = r ? r.d : Infinity; if (d <= tol(e) && (!best || d < best.d)) best = { p, d }; });
    if (!best) { let inBox = null, ba = Infinity; S.paths.forEach(p => { if (!ok(p) || !p.tx) return; const b = BZ.bbox([p]); if (b && u[0] >= b.x0 && u[0] <= b.x1 && u[1] >= b.y0 && u[1] <= b.y1 && b.w * b.h < ba) { ba = b.w * b.h; inBox = p; } }); if (inBox) best = { p: inBox, d: 0 }; }
    return best ? best.p : null; }
  // pieces: picked lines that touch, or sit inside one another, move as one
  function items() { const P = picked(); if (!P.length) return []; const bb = P.map(p => BZ.bbox([p])), par = P.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i])), join = (i, j) => { par[find(i)] = find(j); };
    const fl = P.length <= 400 ? P.map(p => p.n.length >= 2 ? BZ.flatten(p, Math.max(bb[0] ? 0.5 : 0.5, 0.3)) : []) : null;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = bb[i], b = bb[j]; if (!a || !b) continue;
      if (P[i].tx && P[i].tx === P[j].tx) { join(i, j); continue; }
      const t = 1.5 / view.s; if (a.x1 < b.x0 - t || b.x1 < a.x0 - t || a.y1 < b.y0 - t || b.y1 < a.y0 - t) continue;
      const ins = (o, q) => o.x0 <= q.x0 && o.y0 <= q.y0 && o.x1 >= q.x1 && o.y1 >= q.y1; if (ins(a, b) || ins(b, a)) { join(i, j); continue; }
      if (!fl) { join(i, j); continue; } if (touch(fl[i], fl[j], t)) join(i, j); }
    const m = new Map(); P.forEach((p, i) => { const r = find(i); if (!m.has(r)) m.set(r, []); m.get(r).push(p); });
    return [...m.values()].map(ps => ({ ps, b: BZ.bbox(ps) })); }
  function touch(a, b, t) { if (!a.length || !b.length) return false; const st = Math.max(1, Math.floor(a.length / 120));
    for (let i = 0; i < a.length; i += st) for (let j = 1; j < b.length; j++) if (BZ.segD(a[i], b[j - 1], b[j])[0] <= t) return true; return false; }
  // move / size a line, keeping holes and slots their exact size, and a typed name editable
  function xform(p, F, s) { const mv = nd => { const q = F(nd.x, nd.y); const o = { x: q[0], y: q[1], i: nd.i ? F(nd.i[0], nd.i[1]) : null, o: nd.o ? F(nd.o[0], nd.o[1]) : null, s: nd.s }; return o; };
    p.n = p.n.map(mv); if (p.tabBase) p.tabBase = p.tabBase.map(mv);
    for (const k of ['hole', 'slot']) if (p[k] && p[k].cx != null) { const q = F(p[k].cx, p[k].cy); p[k].cx = q[0]; p[k].cy = q[1]; }
    if (p.txt) { const t = p.txt, q = F(+t.x || 0, +t.y || 0); t.x = q[0]; t.y = q[1]; if (s !== 1) { t.h = r2((+t.h || 10) * s); if (t.sp) t.sp = r2(t.sp * s); if (t.fit) t.fit = { w: r2(t.fit.w * s), h: r2(t.fit.h * s) }; }
      if (t.ln && t.ln.pts) { t.ln = Object.assign({}, t.ln, { pts: t.ln.pts.map(v => F(v[0], v[1])), at: (+t.ln.at || 0) * s }); if (s !== 1 && t.ln.gap != null) t.ln.gap = r2(t.ln.gap * s); } }
    delete p._tsig; }
  const shift = (ps, dx, dy) => { if (!dx && !dy) return; for (const p of ps) xform(p, (x, y) => [x + dx, y + dy], 1); };
  function keepW(k0) { const b = bbAll(); if (!b || !(k0 > 0)) return; const w = k0 * b.w; if (Math.abs(w - S.widthMm) > 1e-9) { S.widthMm = w; if (window.HH) HH.sync(); syncInputs(); } }
  function begin() { pushUndo(); undoSt[undoSt.length - 1]._w = S.widthMm; return kmm(); }
  function done(k0, msg) { keepW(k0); changed(); panel(); draw(); if (msg) toast(msg, 2000); }
  const need = n => { const it = items(); if (it.length < n) { toast(n > 2 ? 'Pick at least 3 pieces to space them evenly.' : 'Pick at least 2 pieces.'); return null; } return it; };
  // ---------- actions ----------
  function align(k) { const it = items(); if (!it.length) { toast('Pick lines first.'); return; } const all = BZ.bbox(picked()); if (it.length < 2) { toast('Pick 2 or more pieces to line them up.'); return; } const k0 = begin();
    for (const t of it) { const b = t.b; let dx = 0, dy = 0;
      if (k === 'l') dx = all.x0 - b.x0; else if (k === 'r') dx = all.x1 - b.x1; else if (k === 'c') dx = (all.x0 + all.x1) / 2 - (b.x0 + b.x1) / 2;
      else if (k === 't') dy = all.y0 - b.y0; else if (k === 'b') dy = all.y1 - b.y1; else if (k === 'm') dy = (all.y0 + all.y1) / 2 - (b.y0 + b.y1) / 2; shift(t.ps, dx, dy); }
    done(k0, 'Lined up ' + ({ l: 'on the left', c: 'on the centre', r: 'on the right', t: 'along the top', m: 'through the middle', b: 'along the bottom' })[k] + '.'); }
  const lo = (b, ax) => ax === 'x' ? b.x0 : b.y0, hi = (b, ax) => ax === 'x' ? b.x1 : b.y1, mid = (b, ax) => (lo(b, ax) + hi(b, ax)) / 2;
  function space(ax) { const it = need(3); if (!it) return; it.sort((a, b) => mid(a.b, ax) - mid(b.b, ax)); const k0 = begin(), n = it.length, f = it[0].b, l = it[n - 1].b;
    if (A.mode === 'ctr') { const c0 = mid(f, ax), step = (mid(l, ax) - c0) / (n - 1); it.forEach((t, i) => { const d = c0 + step * i - mid(t.b, ax); shift(t.ps, ax === 'x' ? d : 0, ax === 'y' ? d : 0); }); done(k0, `Centres spaced evenly, ${f1(Math.abs(step) * k0)} mm apart.`); return; }
    const sizes = it.reduce((a, t) => a + hi(t.b, ax) - lo(t.b, ax), 0), gap = (hi(l, ax) - lo(f, ax) - sizes) / (n - 1); let pos = lo(f, ax);
    it.forEach(t => { const d = pos - lo(t.b, ax); shift(t.ps, ax === 'x' ? d : 0, ax === 'y' ? d : 0); pos += hi(t.b, ax) - lo(t.b, ax) + gap; });
    done(k0, gap < 0 ? `Spaced evenly - they overlap by ${f1(-gap * k0)} mm.` : `Spaced evenly: ${f1(gap * k0)} mm gaps.`); }
  function gapSet(ax) { const it = need(2); if (!it) return; it.sort((a, b) => mid(a.b, ax) - mid(b.b, ax)); const k0 = begin(), g = A.gap / k0;
    if (A.mode === 'ctr') { const c0 = mid(it[0].b, ax); it.forEach((t, i) => { const d = c0 + g * i - mid(t.b, ax); shift(t.ps, ax === 'x' ? d : 0, ax === 'y' ? d : 0); }); done(k0, `Centres ${A.gap} mm apart.`); return; }
    let pos = lo(it[0].b, ax); it.forEach(t => { const d = pos - lo(t.b, ax); shift(t.ps, ax === 'x' ? d : 0, ax === 'y' ? d : 0); pos += hi(t.b, ax) - lo(t.b, ax) + g; }); done(k0, `${A.gap} mm gaps.`); }
  function copies(ax) { const P = picked(); if (!P.length) { toast('Pick a line (or a few) to copy.'); return; } const n = Math.max(1, Math.min(200, Math.round(A.n))), k0 = begin(), b = BZ.bbox(P), size = hi(b, ax) - lo(b, ax), step = A.mode === 'ctr' ? A.gap / k0 : size + A.gap / k0;
    if (!(step > 0)) { toast('Set a gap bigger than 0.'); return; } const made = [];
    for (let c = 1; c <= n; c++) { const ids = new Map(), cp = BZ.clone(P); for (const q of cp) { delete q.uid; delete q.xf; if (q.tx) { if (!ids.has(q.tx)) ids.set(q.tx, 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); q.tx = ids.get(q.tx); if (q.txt) q.txt.id = q.tx; } }
      shift(cp, ax === 'x' ? step * c : 0, ax === 'y' ? step * c : 0); made.push(...cp); }
    S.paths.push(...made); for (const q of made) A.pick.add(q); done(k0, `${n} cop${n > 1 ? 'ies' : 'y'} made, every ${f1(step * k0)} mm ${ax === 'x' ? 'across' : 'down'}.`); }
  function size(pct) { const P = picked(); if (!P.length) { toast('Pick lines first.'); return; } const s = pct / 100; if (!(s > 0) || s === 1) return; const k0 = begin(), b = BZ.bbox(P), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    for (const p of P) xform(p, (x, y) => [cx + (x - cx) * s, cy + (y - cy) * s], s); done(k0, `Size ${pct}% - now ${f1(b.w * s * k0)} × ${f1(b.h * s * k0)} mm.`); }
  function pickAll() { A.pick = new Set(S.paths.filter(ok)); panel(); draw(); toast(A.pick.size ? `Whole layer picked (${A.pick.size} lines). Drag to move, or Size.` : 'Nothing on this layer yet.', 2400); }
  // ---------- gestures ----------
  function down(e, p, u, base) { const g = Object.assign(base, { ag: 'box' }); const h = hit(u, e);
    if (h && A.pick.has(h)) { g.ag = 'move'; g.h = h; g.lu = u; g.snap = snap(); g.snap._w = S.widthMm; g.k0 = kmm(); } else if (h) { g.ag = 'tap'; g.h = h; } return g; }
  function move(g, p, u) { if (g.ag === 'move') { shift(picked(), u[0] - g.lu[0], u[1] - g.lu[1]); g.lu = u; draw(); return; } g.ag = 'box'; A.box = [g.u0, u]; draw(); }
  function up(g) { if (g.ag === 'move') { if (g.moved) { undoSt.push(g.snap); if (undoSt.length > 50) undoSt.shift(); redoSt = []; keepW(g.k0); changed(); panel(); } else { for (const q of withName(g.h)) A.pick.delete(q); panel(); draw(); } return; }
    if (g.ag === 'tap') { for (const q of withName(g.h)) A.pick.add(q); panel(); draw(); return; }
    if (!g.moved || !A.box) { if (!g.moved) toast('Tap right on a line to pick it, or drag a box round lines.'); return; }
    const [a, b] = A.box, x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); A.box = null; let n = 0;
    for (const q of S.paths) { if (!ok(q)) continue; const bb = BZ.bbox([q]); if (bb && bb.x0 >= x0 && bb.x1 <= x1 && bb.y0 >= y0 && bb.y1 <= y1) for (const r of withName(q)) { if (!A.pick.has(r)) n++; A.pick.add(r); } }
    panel(); draw(); if (!n) toast('Nothing fully inside the box (on this layer).'); }
  function cancelG(g) { if (g && g.ag === 'move' && g.moved && g.snap) { S.paths = g.snap; A.pick.clear(); } A.box = null; draw(); }
  // ---------- screen ----------
  function paint(px) { if (tool !== 'arr') return; ctx.save(); const P = picked();
    if (P.length) { ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 2.6 * px; ctx.beginPath(); P.forEach(tracePath); ctx.stroke();
      ctx.setLineDash([5 * px, 4 * px]); ctx.lineWidth = 1.2 * px; ctx.strokeStyle = 'rgba(232,89,12,0.9)'; const m = 4 * px; for (const t of items()) ctx.strokeRect(t.b.x0 - m, t.b.y0 - m, t.b.w + 2 * m, t.b.h + 2 * m); }
    if (A.box) { const [a, b] = A.box; ctx.setLineDash([5 * px, 4 * px]); ctx.fillStyle = 'rgba(25,113,194,0.08)'; ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 1.4 * px; ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }
    ctx.restore(); }
  function panel() { const box = $('arBox'); if (!box) return; prune(); const P = picked(), n = P.length, it = n ? items().length : 0, h = $('arHint');
    if (h) h.textContent = n ? `${n} line${n > 1 ? 's' : ''} picked · ${it} piece${it > 1 ? 's' : ''}${it ? ' · ' + (b => `${f1(b.w * kmm())} × ${f1(b.h * kmm())} mm`)(BZ.bbox(P)) : ''}` : (window.LY && LY.many() ? `Layer "${LY.act().name}": tap lines to pick them, or drag a box round them.` : 'Tap lines to pick them, or drag a box round them.');
    $('arCtl').hidden = !n; $('arClear').hidden = !n;
    box.querySelectorAll('[data-armode]').forEach(b => { const on = b.dataset.armode === A.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const s = $('arLySel'); if (s && window.LY) { const L = LY.list(); s.innerHTML = '<option value="">▤ Put on layer…</option>' + L.slice().reverse().map(l => `<option value="${l.id}">${l.name.replace(/[<&]/g, '')}</option>`).join('') + '<option value="new">＋ New layer</option>'; s.value = ''; }
    if (window.LY && LY.L.open) LY.ui(); }
  function onTool(t) { if (t !== 'arr') { A.pick.clear(); A.box = null; } else panel(); }
  function step(id, d, lo2, hi2) { const el = $(id); el.value = Math.max(lo2, Math.min(hi2, r2((+el.value || 0) + d))); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function wire() { if (!$('arBox')) return;
    $('arGap').value = A.gap; $('arN').value = A.n;
    $('arAll').onclick = pickAll; $('arClear').onclick = clear;
    $('arBox').querySelectorAll('[data-armode]').forEach(b => b.onclick = () => { A.mode = b.dataset.armode; put('wp-armode', A.mode); panel(); });
    $('arBox').querySelectorAll('[data-arsp]').forEach(b => b.onclick = () => space(b.dataset.arsp));
    $('arBox').querySelectorAll('[data-aral]').forEach(b => b.onclick = () => align(b.dataset.aral));
    $('arBox').querySelectorAll('[data-argap]').forEach(b => b.onclick = () => gapSet(b.dataset.argap));
    $('arBox').querySelectorAll('[data-arcp]').forEach(b => b.onclick = () => copies(b.dataset.arcp));
    $('arGap').addEventListener('change', e => { A.gap = Math.max(0, Math.min(1000, +e.target.value || 0)); e.target.value = A.gap; put('wp-argap', A.gap); });
    $('arGapM').onclick = () => step('arGap', A.gap > 10 ? -1 : -0.5, 0, 1000); $('arGapP').onclick = () => step('arGap', A.gap >= 10 ? 1 : 0.5, 0, 1000);
    $('arN').addEventListener('change', e => { A.n = Math.max(1, Math.min(200, Math.round(+e.target.value || 1))); e.target.value = A.n; put('wp-arn', A.n); });
    $('arNM').onclick = () => step('arN', -1, 1, 200); $('arNP').onclick = () => step('arN', 1, 1, 200);
    $('arSzM').onclick = () => size(90); $('arSzP').onclick = () => size(110);
    $('arPct').addEventListener('change', e => { const v = +e.target.value; e.target.value = 100; if (v > 0 && v !== 100) size(Math.max(1, Math.min(2000, v))); });
    $('arLySel').addEventListener('change', e => { const v = e.target.value; if (!v) return; LY.moveLines(picked(), v); });
    panel(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  return { A, picked, items, clear, prune, pickAll, align, space, gapSet, copies, size, down, move, up, cancelG, paint, panel, onTool, hit };
})();
