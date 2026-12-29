// Waylands Path v5.19 - 🔍 Detail area and ⬚ Area save / export.
// Detail area: drag a box over part of the picture; that part is traced again from the stored picture with more enlargement and a finer fit.
//   Preview inside the box (old lines red dashed, new lines green) with ✓ Use / ✗ Cancel. On Use the lines inside the box are replaced;
//   lines crossing the box edge are cut exactly on the edge and the new ends are joined to the old ends there (no gaps, no doubled lines).
//   Detail areas are stored in the project and the .wayland.json (S.det) and put back after a re-trace.
// Area save / export: drag a box, then export / save / copy only what is inside it. Lines crossing the edge are cut at the box
//   (or left out with "Whole pieces only"). The box's bottom-left corner becomes the laser 0,0.
'use strict';
window.AA = (() => {
  const $ = id => document.getElementById(id);
  const A = { kind: null, box: null, drag: null, prev: null, red: null, busy: false, seq: 0, t: null, lvl: 3, sk: 'auto', whole: false, info: '', base: null, baseDet: null, pend: null, pendT: null, note: '' };
  const isTool = t => t === 'adetail' || t === 'asave';
  const canPic = () => !!(typeof srcImg !== 'undefined' && srcImg && S.src && S.src.kind === 'image');
  const boxPoly = b => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  const cloneDet = () => S.det ? JSON.parse(JSON.stringify(S.det)) : null;
  const kNow = () => kmm();
  // ---------- opening ----------
  function open(kind) { if (kind === 'adetail' && !canPic()) { toast('Detail area needs the original picture. Open the picture again to use it.', 3500); return; }
    if (!S.paths.length) { toast('Open a picture first'); return; } if (window.closeMenu) closeMenu(); A.kind = kind; setTool(kind); }
  function onTool(t) { if (!isTool(t)) { if (A.box || A.drag) { clearTimeout(A.t); stopDetTune(); A.thr = null; A.sm = null; A.tnAuto = false; A.box = null; A.drag = null; A.prev = null; A.red = null; A.seq++; A.busy = false; } A.kind = null; }
    else { A.kind = t; if (t === 'adetail') { A.base = S.paths; A.baseDet = cloneDet(); } } panel(); }
  function reset() { clearTimeout(A.t); stopDetTune(); A.thr = null; A.sm = null; A.tnAuto = false; A.qprev = false; A.box = null; A.drag = null; A.prev = null; A.red = null; A.seq++; A.busy = false; panel(); draw(); }

  // ---------- finger: drag a box; then drag the squares to resize or inside to move ----------
  function down(e, p, u, base) { if (A.box) { const st = CN.areaHit(boxPoly(A.box), u, e); if (st) return Object.assign(base, { aa: 'edit', st, restore: () => draw() }); return Object.assign(base, { aa: 'pan', tx: view.tx, ty: view.ty }); }
    return Object.assign(base, { aa: 1, restore: () => { A.drag = null; draw(); } }); }
  function move(g, p, u) { if (g.aa === 'edit') { const q = CN.areaDrag(g.st, g.u0, u), xs = q.map(v => v[0]), ys = q.map(v => v[1]);
      A.box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; A.prev = null; A.red = null; panel(); draw(); return; }
    if (g.aa === 'pan') { view.tx = g.tx + p[0] - g.p0[0]; view.ty = g.ty + p[1] - g.p0[1]; draw(); return; }
    A.drag = { x0: Math.min(g.u0[0], u[0]), y0: Math.min(g.u0[1], u[1]), x1: Math.max(g.u0[0], u[0]), y1: Math.max(g.u0[1], u[1]) }; draw(); }
  function up(g) { if (g.aa === 'edit') { if (g.moved) afterBox(); return; } if (g.aa === 'pan') return;
    const b = A.drag; A.drag = null; if (!g.moved || !b) { draw(); if (!g.moved) toast('Drag a box over the part you want'); return; }
    if ((b.x1 - b.x0) * view.s < 16 || (b.y1 - b.y0) * view.s < 16) { draw(); toast('That box is too small - drag a bigger box'); return; }
    A.box = b; A.prev = null; afterBox(); }
  function afterBox() { if (A.kind === 'adetail') run(); else { panel(); draw(); } showOpts(); }
  // phone: bring the buttons (✓ Use, Export this area…) into view once a box is drawn
  function showOpts() { setTimeout(() => { const el = $(A.kind === 'adetail' ? 'adUse' : 'asZip'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60); }

  // ---------- geometry ----------
  const shift = (p, dx, dy) => { for (const n of p.n) { n.x += dx; n.y += dy; if (n.i) { n.i[0] += dx; n.i[1] += dy; } if (n.o) { n.o[0] += dx; n.o[1] += dy; } } return p; };
  const skipOld = p => p.cut || p.hole || p.tx || p.kp;
  function insideOf(paths, b, outside) { const poly = boxPoly(b), lp = BZ.fromPoints(poly, true), pb = CN.pbox(poly), out = [];
    for (const p of paths) { if (p.n.length < 2) continue; if (!CN.touches(p, poly, lp, pb) && !(outside && false)) { if (!outside) continue; }
      out.push(...CN.trimPath(p, poly, lp, outside)); } return out; }
  const onEdge = (q, b, e) => (Math.abs(q[0] - b.x0) < e || Math.abs(q[0] - b.x1) < e || Math.abs(q[1] - b.y0) < e || Math.abs(q[1] - b.y1) < e) && q[0] >= b.x0 - e && q[0] <= b.x1 + e && q[1] >= b.y0 - e && q[1] <= b.y1 + e;
  function ends(p) { if (p.z) return []; return [{ n: p.n[0], q: [p.n[0].x, p.n[0].y] }, { n: p.n[p.n.length - 1], q: [p.n[p.n.length - 1].x, p.n[p.n.length - 1].y] }]; }
  const plen = p => { const f = BZ.flatten(p, 0.3); let L = 0; for (let i = 1; i < f.length; i++) L += Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]); return L; };
  // distance from a point to a path (flattened)
  function distTo(p, q) { const f = BZ.flatten(p, 0.2); let bd = Infinity; for (let i = 1; i < f.length; i++) bd = Math.min(bd, BZ.segD(q, f[i - 1], f[i])[0]); if (f.length === 1) bd = Math.hypot(q[0] - f[0][0], q[1] - f[0][1]); return bd; }

  // ---------- detail trace of the box ----------
  function crop(b, pad) { const W = srcImg.w, H = srcImg.h, x0 = Math.max(0, Math.floor(b.x0 - pad)), y0 = Math.max(0, Math.floor(b.y0 - pad)), x1 = Math.min(W, Math.ceil(b.x1 + pad)), y1 = Math.min(H, Math.ceil(b.y1 + pad));
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) { const sy = Math.min(H - 1, y0 + y); for (let x = 0; x < w; x++) { const sx = Math.min(W - 1, x0 + x), i = (sy * W + sx) * 4, j = (y * w + x) * 4; d[j] = srcImg.data[i]; d[j + 1] = srcImg.data[i + 1]; d[j + 2] = srcImg.data[i + 2]; d[j + 3] = srcImg.data[i + 3]; } }
    // white margin round the crop: lines cut by the crop edge would otherwise run along the picture edge and can be lost
    const m = 12, W2 = w + 2 * m, H2 = h + 2 * m, d2 = new Uint8ClampedArray(W2 * H2 * 4).fill(255);
    for (let y = 0; y < h; y++) d2.set(d.subarray(y * w * 4, (y + 1) * w * 4), ((y + m) * W2 + m) * 4);
    return { img: { data: d2, w: W2, h: H2 }, x0: x0 - m, y0: y0 - m }; }
  const UP = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 8 }, DET = { 1: 5, 2: 7, 3: 8, 4: 9, 5: 10 };
  async function traceBox(b, lvl, sk, tn, quick, lane) { const c = crop(b, 10); let im = c.img, kk = 1;
    if (quick && window.TN) { const q = TN.shrink(c.img, 420); im = q.img; kk = c.img.w / q.img.w; } // v5.20 quick preview while a slider is dragged
    const o = Object.assign({}, S.trace, { engine: 'smart', areaUp: quick ? 2 : UP[lvl] || 4, detail: DET[lvl] || 8 });
    // v5.20 Threshold / Smoothing for this box: its own values if set, otherwise the Trace panel's
    if (tn) { if (tn.tnAuto) { delete o.thr; delete o.sm; } else { if (tn.thr != null) o.thr = tn.thr; if (tn.sm != null) o.sm = tn.sm; } }
    if (sk && sk !== 'auto') o.smartKind = sk; else delete o.smartKind;
    if (sk === 'photo') o.poster = 1;
    if (quick && kk !== 1) o.tuneScale = kk;
    const r = lane ? await runTuneTrace(im, o, lane) : await runTrace(im, o); if (!r || r.error) throw new Error(r && r.error || 'tracing failed');
    const paths = r.paths.filter(p => !p.cut).map(p => { const q = BZ.clone(p); if (kk !== 1) for (const n of q.n) { n.x *= kk; n.y *= kk; if (n.i) { n.i[0] *= kk; n.i[1] *= kk; } if (n.o) { n.o[0] *= kk; n.o[1] *= kk; } } return shift(q, c.x0, c.y0); });
    return { paths, r, up: r.smart && r.smart.up || 1 }; }
  // replace the lines inside box b of `paths` with newP (already traced, in design units). Returns { paths, info }
  function splice(paths, b, newP, lw) { const poly = boxPoly(b), lp = BZ.fromPoints(poly, true), pb = CN.pbox(poly);
    const olds = paths.filter(p => !skipOld(p) && p.n.length >= 2 && CN.touches(p, poly, lp, pb));
    const oldIn = [], oldOut = []; for (const p of olds) { oldIn.push(...CN.trimPath(p, poly, lp, false)); oldOut.push(...CN.trimPath(p, poly, lp, true).map(q => ({ q, src: p }))); }
    let fresh = insideOf(newP, b, false);
    const eps = 0.05, tol = Math.max(1.5, (lw || 2) * 0.9);
    // 1. drop new pieces that run along the box edge and only repeat an old line outside it
    fresh = fresh.filter(p => { const f = BZ.flatten(p, 0.3); if (f.length < 2) return false; const band = Math.max(1.2, (lw || 2) * 0.6);
      const nearEdge = f.every(q => Math.min(Math.abs(q[0] - b.x0), Math.abs(q[0] - b.x1), Math.abs(q[1] - b.y0), Math.abs(q[1] - b.y1)) < band);
      if (!nearEdge || !oldOut.length) return true; let hit = 0; for (const q of f) if (oldOut.some(o => distTo(o.q, q) < band)) hit++; return hit < f.length * 0.6; });
    // 2. join: every old end on the edge is met by a new end (moved exactly onto it); new ends on the edge with no old line are dropped back to the old line if one passes close
    const oldEnds = []; for (const o of oldOut) for (const e of ends(o.q)) if (onEdge(e.q, b, eps)) oldEnds.push({ e, o, used: 0 });
    const newEnds = []; for (const p of fresh) for (const e of ends(p)) if (onEdge(e.q, b, eps)) newEnds.push({ e, p, done: false });
    let joined = 0;
    for (const oe of oldEnds) { let best = null, bd = tol; for (const ne of newEnds) { if (ne.done) continue; const d = Math.hypot(ne.e.q[0] - oe.e.q[0], ne.e.q[1] - oe.e.q[1]); if (d < bd) { bd = d; best = ne; } }
      if (best) { best.done = true; moveEnd(best.e.n, oe.e.q); joined++; oe.used = 1; } }
    // old ends still unmatched: continue the old line inward? If a new line passes close to the edge point, snap that new line's nearest end to it
    for (const oe of oldEnds) { if (oe.used) continue; let best = null, bd = tol; for (const ne of newEnds) { if (ne.done) continue; const d = Math.hypot(ne.e.q[0] - oe.e.q[0], ne.e.q[1] - oe.e.q[1]); if (d < bd * 2) { bd = d; best = ne; } }
      if (best) { best.done = true; moveEnd(best.e.n, oe.e.q); joined++; oe.used = 1; } }
    // new ends on the edge that met nothing: if an old outside line runs along / through that spot, snap onto it, otherwise cut the little tail back
    let dropped = 0; const drop = new Set();
    for (const ne of newEnds) { if (ne.done) continue; let bo = null, bd = tol; for (const o of oldOut) { const d = distTo(o.q, ne.e.q); if (d < bd) { bd = d; bo = o; } }
      if (bo) { ne.done = true; continue; }
      // nothing outside continues here: the new line ends on the edge in empty space. Keep it only if it is a real line of the picture.
    }
    // 3. layer: new lines take the layer of the old lines they replace
    const lyCount = new Map(); for (const p of olds) if (p.ly) lyCount.set(p.ly, (lyCount.get(p.ly) || 0) + 1);
    const mainLy = [...lyCount.entries()].sort((a, b2) => b2[1] - a[1])[0];
    for (const p of fresh) { delete p.kp; if (S.layers && !p.ly) { if (mainLy) p.ly = mainLy[0]; } if (!S.layers) { delete p.ly; delete p.col; } if (p.ly && S.layers && !S.layers.some(l => l.id === p.ly)) { const l = { id: p.ly, name: 'Detail colour', hide: 0, lock: 0, col: p.col }; S.layers.push(l); } }
    const oldSet = new Set(olds), out = [];
    for (const p of paths) { if (!oldSet.has(p)) { out.push(p); continue; } out.push(...CN.trimPath(p, poly, lp, true)); }
    out.push(...fresh.map(p => { p.kp = 1; return p; }));
    return { paths: out, info: { old: olds.length, oldIn: oldIn.length, added: fresh.length, joined, edgeEnds: oldEnds.length, unmatched: oldEnds.filter(o => !o.used).length } }; }
  function moveEnd(n, q) { const dx = q[0] - n.x, dy = q[1] - n.y; n.x = q[0]; n.y = q[1]; if (n.i) { n.i[0] += dx; n.i[1] += dy; } if (n.o) { n.o[0] += dx; n.o[1] += dy; } }

  async function run() { if (!A.box || !canPic()) return; const seq = ++A.seq; A.busy = true; const q = !!A.quick; A.quick = false; if (!q) A.prev = null; panel(); draw(); const t0 = Date.now();
    try { cancelTune('detTrace'); const lane = (q || TN.active(S.trace) || A.thr != null || A.sm != null || A.tnAuto) ? 'detTrace' : null; A.detQuick = q;
      const t = await traceBox(A.box, A.lvl, A.sk, tnOf(), q, lane);
      const stale = seq !== A.seq;
      if (stale && !(q && A.kind === 'adetail' && A.box && A.dragTune)) return;
      if (q) A.detQuick = false;
      if (!stale || q) { A.prev = insideOf(t.paths, A.box, false); A.red = insideOf(S.paths.filter(p => !skipOld(p)), A.box, false); }
      if (stale) { A.qprev = true; panel(); draw(); if (A.qAgain) { A.qAgain = false; run(); } return; }
      A.busy = false; if (q) { A.qprev = true; } else { A.qprev = false; A.tr = t; }
      A.info = q ? `quick preview: ${A.prev.length} new lines - the full detail trace follows when you let go` : `${A.prev.length} new lines, ${BZ.countNodes(A.prev)} points, enlarged ${t.up}× (${((Date.now() - t0) / 1000).toFixed(1)} s)`;
    } catch (e) { if (seq !== A.seq) return; A.detQuick = false; A.busy = false; A.prev = null; A.info = 'failed: ' + e.message; }
    panel(); draw(); }
  function stopDetTune() { A.qt = null; A.dragTune = false; A.detQuick = false; A.qAgain = false; cancelTune('detTrace'); }
  function soon() { clearTimeout(A.t); stopDetTune(); A.quick = false; if (A.box && A.kind === 'adetail') { A.busy = true; A.seq++; panel(); } A.t = setTimeout(run, 250); }
  function use() { if (A.busy || A.qprev) { toast('Wait for the preview to finish'); return; } if (!A.box || !A.prev) { toast('Drag a box over the part to improve first'); return; }
    if (!A.prev.length && !confirm('No lines were found in that box. Use it anyway and remove the lines inside the box?')) return;
    pushUndo(); const r = splice(S.paths, A.box, A.tr.paths, lw || 2); S.paths = r.paths;
    if (!S.det) S.det = []; const rec = { x0: A.box.x0, y0: A.box.y0, x1: A.box.x1, y1: A.box.y1, lvl: A.lvl, sk: A.sk };
    if (A.tnAuto) rec.tnAuto = 1; else { if (A.thr != null) rec.thr = A.thr; if (A.sm != null) rec.sm = A.sm; } S.det.push(rec);
    const n = S.det.length; reset(); changed();
    toast(`Detail area ${n} used: ${r.info.added} new lines in place of the old ones inside the box. Undo takes it back.`, 4500); }
  function cancel() { reset(); setTool('move'); }

  // ---------- re-trace keeps the detail areas ----------
  async function retraceKeep(record = true) { const had = S.det && S.det.length ? cloneDet() : null; await retrace(record);
    if (had && canPic() && S.paths.length) { await reapply(had); } };
  async function reapply(list) { $('busy').textContent = 'Putting your detail areas back…'; $('busy').hidden = false; let ok = 0;
    try { for (const d of list) { const b = { x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1 }; const t = await traceBox(b, d.lvl || 3, d.sk || 'auto', d); S.paths = splice(S.paths, b, t.paths, lw || 2).paths; ok++; } } catch (e) { /* keep what we have */ }
    S.det = list; $('busy').hidden = true; changed(); toast(`Traced again - your ${ok} detail area${ok === 1 ? ' was' : 's were'} put back.`, 4000); }
  function clearDet() { if (!S.det || !S.det.length) return; if (!confirm('Remove the detail areas and trace the whole picture again?')) return; delete S.det; retrace(true); }

  // ---------- area save / export ----------
  function pick(b, whole) { const poly = boxPoly(b), lp = BZ.fromPoints(poly, true), pb = CN.pbox(poly), out = []; let clipped = 0, left = 0;
    const cutOn = cutActive();
    for (const p of S.paths) { if (p.n.length < 2) continue; if (p.cut && !cutOn) continue; if (window.LY && LY.visOnlyOn && LY.visOnlyOn() && !LY.visible(p)) continue;
      const f = BZ.flatten(p, 0.3); const allIn = f.every(q => q[0] >= b.x0 - 1e-6 && q[0] <= b.x1 + 1e-6 && q[1] >= b.y0 - 1e-6 && q[1] <= b.y1 + 1e-6);
      if (allIn) { out.push(BZ.clone(p)); continue; }
      const anyIn = CN.touches(p, poly, lp, pb); if (!anyIn) continue;
      if (whole) { left++; continue; }
      const pcs = CN.trimPath(p, poly, lp, false); if (pcs.length) clipped++;
      for (const q of pcs) { if (p.cut) { q.cut = true; delete q.tabs; delete q.tabBase; } out.push(q); } }
    return { paths: out, clipped, left }; }
  function areaOut() { if (!A.box) throw new Error('Drag a box first'); const r = pick(A.box, A.whole); if (!r.paths.length) throw new Error('Nothing inside that box');
    const k = kNow(), b = A.box, art = r.paths.filter(p => !p.cut), cut = r.paths.filter(p => p.cut);
    const o = LZ.build({ name: (S.name || 'Untitled') + ' area', stamp: exportStamp(), art, cut, widthMm: 1, burn: { engrave: burnOf('engrave'), cut: burnOf('cut') }, smax: smax(), lineMm: S.lineMm, pxmm: 10, sheet: null, border: 0, box: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, k } });
    o.pick = r; o.mm = { w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k }; return o; }
  const originNote = o => `Only the area inside your box. Lines crossing the edge were ${A.whole ? `left out (${o.pick.left} whole piece${o.pick.left === 1 ? '' : 's'} only)` : `cut at the box edge (${o.pick.clipped} line${o.pick.clipped === 1 ? '' : 's'})`}. The box is ${f1(o.mm.w)} × ${f1(o.mm.h)} mm. The laser 0,0 is the bottom-left corner of the box (no border). Your full design is not changed.`;
  function showOut(html) { const el = $('aaOut'); if (el) el.innerHTML = html; }
  async function exportZip() { let o; try { o = areaOut(); } catch (e) { toast(e.message); return; } download(LZ.makeZip(o.files), o.zipName);
    showOut(`<div class="ok">${esc(o.zipName)} saved to Downloads.</div><div class="hint">${originNote(o)}</div>`); toast('Area saved: ' + o.zipName + '. Laser 0,0 = bottom-left corner of the box.', 5000); }
  function exportSvg() { let o; try { o = areaOut(); } catch (e) { toast(e.message); return; } download(new Blob([o.svgAll], { type: 'image/svg+xml' }), o.svgName);
    showOut(`<div class="ok">${esc(o.svgName)} saved to Downloads.</div><div class="hint">${originNote(o)}</div>`); }
  // build a stand-alone project of the area: box bottom-left -> design origin, same mm size, cropped picture
  async function areaState() { if (!A.box) throw new Error('Drag a box first'); const r = pick(A.box, A.whole); if (!r.paths.length) throw new Error('Nothing inside that box');
    const k = kNow(), b = A.box, st = JSON.parse(JSON.stringify(S)); st.paths = r.paths.map(p => { const q = JSON.parse(JSON.stringify(p)); return shift(q, -b.x0, -b.y0); });
    st.widthMm = (b.x1 - b.x0) * k; st.name = ((S.name || 'Untitled') + ' area').slice(0, 40); delete st.det; delete st.hist; delete st.pid; st.sheet = SHEET0();
    if (st.layers) { const ids = new Set(st.paths.map(p => p.ly)); st.layers = st.layers.filter(l => ids.has(l.id)); if (!st.layers.length) { delete st.layers; delete st.lyA; } else if (!ids.has(st.lyA)) st.lyA = st.layers[0].id; }
    if (srcEl && S.src && S.src.kind === 'image') { try { const x0 = Math.max(0, Math.floor(b.x0)), y0 = Math.max(0, Math.floor(b.y0)), w = Math.max(1, Math.min(srcImg.w, Math.ceil(b.x1)) - x0), h = Math.max(1, Math.min(srcImg.h, Math.ceil(b.y1)) - y0);
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(srcEl, x0 - b.x0, y0 - b.y0, w, h);
        st.src = { kind: 'image', w: Math.max(1, Math.round(b.x1 - b.x0)), h: Math.max(1, Math.round(b.y1 - b.y0)), url: c.toDataURL('image/png') }; } catch (e) { st.src = { kind: 'area' }; } }
    else st.src = { kind: 'area' };
    st.areaOf = { name: S.name, box: [b.x0, b.y0, b.x1, b.y1] }; return { st, r }; }
  async function areaDoc() { const { st, r } = await areaState(); const b = BZ.bbox(st.paths), k = b && b.w > 0 ? st.widthMm / Math.max(b.w, 1e-9) : 1;
    // keep the mm scale of the original: widthMm / box width
    const kk = kNow(); void k; return { doc: WD.fromPath(st, { kmm: kk, bbox: b, version: APP_VERSION, isOuter: () => false }), st, r }; }
  async function saveDesign() { try { const { doc } = await areaDoc(); downloadDesign(doc); showOut(`<div class="ok">${esc(WD.fileName(doc))} saved to Downloads.</div><div class="hint">Only the area inside your box, moved so the box starts at 0,0. Open it here, in Forge or in Post.</div>`); toast('Area saved as ' + WD.fileName(doc), 4000); } catch (e) { toast(e.message); } }
  async function saveProject() { try { const { st } = await areaState(); await saveNow(); const id = window.PJ ? PJ.newId() : null; st.pid = id; st.saved = Date.now();
      if (window.PJ) { if (PJ.uniqueName) { try { st.name = await PJ.uniqueName(st.name, id); } catch (e) { /* */ } } await PJ.putProj({ id, name: st.name, updated: st.saved, state: st }); PJ.listUI && PJ.listUI(); }
      showOut(`<div class="ok">Saved as a new project "${esc(st.name)}".</div><div class="hint">Find it in My projects on the start screen. The project you are working on now is not changed.</div>`); toast(`Saved as a new project "${st.name}" - see My projects`, 4500); } catch (e) { toast(e.message); } }
  async function sendTo(which) { try { const { doc } = await areaDoc();
      if (!confirm(`Send only the area inside the box to ${which === 'post' ? 'Waylands Post' : 'Wayland Forge'}?\n\nYour project here is kept just as it is.`)) return;
      await saveNow(); await FF.put(which === 'post' ? 'toPost' : 'toForge', { v: 2, from: 'waylands-path', name: doc.name, design: doc, t: Date.now() });
      location.href = new URL(which === 'post' ? '../waylands-post/?from=path' : '../wayland-forge/?from=path', location.href).href; } catch (e) { toast('Could not send: ' + e.message, 4000); } }
  function copyLayer() { if (!A.box) { toast('Drag a box first'); return; } const r = pick(A.box, A.whole); if (!r.paths.length) { toast('Nothing inside that box'); return; }
    pushUndo(); if (window.LY) LY.init(); const l = LY.add('Area copy'); for (const p of r.paths) { const q = BZ.clone(p); q.ly = l.id; delete q.kp; S.paths.push(q); }
    changed(); toast(`Copied ${r.paths.length} lines from the box onto the new layer "${l.name}". Hide a layer with 👁 if you don't want both burned.`, 5000); }

  // ---------- screen ----------
  function paint(px) { if (!isTool(tool)) return; const b = A.drag || A.box; if (!b) return; ctx.save();
    if (A.kind === 'adetail' && A.box && !A.drag) { ctx.strokeStyle = 'rgba(224,49,49,0.75)'; ctx.lineWidth = 2.4 * px; ctx.setLineDash([5 * px, 4 * px]); ctx.beginPath(); for (const q of A.red || []) tracePath(q); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 2 * px; ctx.beginPath(); for (const p of A.prev || []) tracePath(p); ctx.stroke(); }
    if (A.kind === 'asave' && A.box && !A.drag) { const r = pick(A.box, A.whole); ctx.strokeStyle = '#1c7ed6'; ctx.lineWidth = 2.4 * px; ctx.beginPath(); for (const p of r.paths) tracePath(p); ctx.stroke();
      // dim outside the box
      ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.fill('evenodd'); }
    ctx.restore();
    if (A.box && !A.drag) CN.areaPaint(boxPoly(A.box), px, A.kind === 'adetail' ? '#e8590c' : '#1c7ed6', A.kind === 'adetail' ? (A.busy ? 'tracing…' : A.prev ? 'preview' : '') : '');
    else { ctx.save(); ctx.strokeStyle = A.kind === 'adetail' ? '#e8590c' : '#1c7ed6'; ctx.lineWidth = 2 * px; ctx.setLineDash([8 * px, 5 * px]); ctx.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.restore(); } }
  // v5.20 Threshold / Smoothing of the current box
  const tnOf = () => ({ thr: A.thr, sm: A.sm, tnAuto: A.tnAuto });
  function boxKind() { if (A.sk && A.sk !== 'auto') return A.sk; const k = S.trace.smartKind || 'auto'; if (k !== 'auto') return k; return lastTr && lastTr.engine === 'smart' && lastTr.smart ? lastTr.smart.kind : 'line'; }
  let autoCache = null;
  function boxAutoThr() { if (!canPic()) return 128; const key = [A.box ? [A.box.x0, A.box.y0, A.box.x1, A.box.y1].join(',') : '', S.trace.mode, S.trace.invert].join('|');
    if (autoCache && autoCache.src === srcImg && autoCache.key === key) return autoCache.v;
    try { const c = A.box ? crop(A.box, 10).img : srcImg; const v = TN.autoInfo(c, S.trace).thr; autoCache = { src: srcImg, key, v }; return v; } catch (e) { return 128; } }
  function tunePanel() { if (!$('adThr')) return; const line = boxKind() === 'line';
    $('adThrRow').hidden = !line; $('adSmRow').hidden = boxKind() === 'photo'; $('adTnHint').hidden = false;
    const gThr = S.trace.thr, gSm = S.trace.sm;
    const at = boxAutoThr();
    const thr = A.tnAuto ? at : A.thr != null ? A.thr : gThr != null ? gThr : at;
    const sm = A.tnAuto ? 0 : A.sm != null ? A.sm : gSm != null ? gSm : 0;
    $('adThr').value = thr; $('adThrOut').textContent = (A.thr != null && !A.tnAuto) ? String(thr) : (gThr != null && !A.tnAuto) ? `${thr} (Trace)` : `${at} auto`;
    $('adSm').value = sm; $('adSmOut').textContent = (A.sm != null && !A.tnAuto) ? String(sm) : (gSm != null && !A.tnAuto && gSm > 0) ? `${sm} (Trace)` : '0 auto';
    const own = A.tnAuto || A.thr != null || A.sm != null; $('adTnAuto').disabled = !own && gThr == null && gSm == null;
    $('adUse').disabled = !A.box || A.busy || !A.prev || !!A.qprev; }
  function quickSoon() { if (A.box && A.kind === 'adetail') { if (!A.detQuick) cancelTune('detTrace'); A.seq++; A.dragTune = true; A.busy = true; A.quick = true; panel(); if (A.qt) return; A.qt = A.t = setTimeout(() => { A.qt = null; if (A.detQuick) { A.qAgain = true; return; } if (A.dragTune) run(); }, 140); } }
  function panel() { if (!$('adBox')) return; const det = A.kind === 'adetail';
    if (det) { $('adLvl').value = A.lvl; $('adLvlOut').textContent = ['', 'Less', 'Less+', 'Normal', 'More', 'Most'][A.lvl];
      document.querySelectorAll('[data-adsk]').forEach(x => x.classList.toggle('on', x.dataset.adsk === A.sk));
      $('adUse').disabled = !A.box || A.busy || !A.prev;
      $('adHint').innerHTML = !A.box ? '<b>🔍 Detail area:</b> drag a box over the part that needs more detail. It is traced again from your picture with more enlargement. Drag the squares to resize the box.'
        : A.busy ? '<b>Tracing this area in more detail…</b>' : `<b>Preview:</b> <span style="color:#2b8a3e"><b>green</b> = new lines</span>, <span style="color:#e03131"><b>red dashed</b> = old lines</span>. ${A.info}. Move <b>Detail</b> for more or less detail. Then tap <b>✓ Use</b>.`;
      const n = S.det ? S.det.length : 0; $('adList').hidden = !n; $('adList').innerHTML = n ? `${n} detail area${n > 1 ? 's' : ''} used in this design. They are kept when the picture is traced again. <button id="adClear" type="button">Remove them</button>` : '';
      const c = $('adClear'); if (c) c.onclick = clearDet; }
      if (det) tunePanel();
    if ($('asWhole')) $('asWhole').checked = A.whole;
    if (A.kind === 'asave') { const has = !!A.box; document.querySelectorAll('#asBox .aaacts button').forEach(x => { if (x.id !== 'asDone') x.disabled = !has; });
      let txt = '<b>⬚ Area save / export:</b> drag a box over the part you want. Then choose what to do with it.';
      if (has) { const r = pick(A.box, A.whole), k = kNow(); txt = `<b>Box:</b> ${f1((A.box.x1 - A.box.x0) * k)} × ${f1((A.box.y1 - A.box.y0) * k)} mm, ${r.paths.length} lines inside${r.clipped ? `, ${r.clipped} cut at the edge` : ''}${r.left ? `, ${r.left} crossing lines left out` : ''}. The laser 0,0 will be the bottom-left corner of the box.`; }
      $('asHint').innerHTML = txt; } }
  function wire() { if (!$('adBox')) return; const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
    on('adOpen', () => open('adetail')); on('adOpen2', () => open('adetail')); on('asOpen', () => open('asave')); on('asOpen2', () => open('asave'));
    on('adUse', use); on('adCancel', cancel); on('adAgain', reset);
    $('adLvl').addEventListener('input', e => { A.lvl = +e.target.value; panel(); }); $('adLvl').addEventListener('change', e => { A.lvl = +e.target.value; soon(); });
    document.querySelectorAll('[data-adsk]').forEach(x => x.onclick = () => { A.sk = x.dataset.adsk; panel(); if (A.box) soon(); });
    on('asZip', exportZip); on('asSvg', exportSvg); on('asDesign', saveDesign); on('asProj', saveProject); on('asForge', () => sendTo('forge')); on('asPost', () => sendTo('post')); on('asLayer', copyLayer);
    on('asAgain', reset); on('asDone', () => setTool('move'));
    $('asWhole').addEventListener('change', e => { A.whole = e.target.checked; panel(); draw(); });
    if ($('adThr')) { const th = $('adThr'), sm = $('adSm');
      th.addEventListener('input', e => { A.thr = Math.round(+e.target.value); A.tnAuto = false; tunePanel(); quickSoon(); });
      th.addEventListener('change', e => { A.thr = Math.round(+e.target.value); A.tnAuto = false; soon(); });
      sm.addEventListener('input', e => { A.sm = Math.round(+e.target.value); A.tnAuto = false; tunePanel(); quickSoon(); });
      sm.addEventListener('change', e => { A.sm = Math.round(+e.target.value); A.tnAuto = false; soon(); });
      $('adTnAuto').onclick = () => { A.thr = null; A.sm = null; A.tnAuto = true; panel(); if (A.box) soon(); }; }
    panel(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  return { A, open, onTool, down, move, up, paint, panel, use, splice, pick, reapply, retraceKeep, crop };
})();
