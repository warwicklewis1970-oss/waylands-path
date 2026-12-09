// Waylands Path v5.16 - ✏️ Name tool: type a name, pick a font, it becomes real laser lines (etch, or cut).
// The name STAYS EDITABLE: every line of a name carries p.tx = its id, and the first one carries p.txt = the recipe
// { id, s: text, f: font, h: capital-letter height mm, sp: extra spacing mm, r: turn deg, x, y: centre (design units),
//   cut, fit: {w, h} mm (auto size to fit a space), ln: { pts, z, at, rev, below, gap } (follow a line) }.
// Re-typing removes the old letters and builds new ones from the recipe, so a saved design can be reopened and renamed.
// Designs without names never get any of this, so their laser files are unchanged.
'use strict';
window.TX = (() => {
  const $ = id => document.getElementById(id), r2 = v => Math.round(v * 100) / 100, f1 = v => (Math.round(v * 10) / 10).toString();
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  // Free fonts (SIL Open Font License 1.1), bundled so they work offline. See fonts/LICENSES-OFL.txt
  const FONTS = [
    { id: 'lilita', name: 'Lilita', file: 'LilitaOne-Regular.ttf', note: 'Bold, rounded' },
    { id: 'pacifico', name: 'Pacifico', file: 'Pacifico-Regular.ttf', note: 'Joined script - good to cut' },
    { id: 'vibes', name: 'Great Vibes', file: 'GreatVibes-Regular.ttf', note: 'Fancy script' },
    { id: 'abril', name: 'Abril', file: 'AbrilFatface-Regular.ttf', note: 'Classic' },
    { id: 'bebas', name: 'Bebas', file: 'BebasNeue-Regular.ttf', note: 'Tall capitals' },
    { id: 'stencil', name: 'Stencil', file: 'AllertaStencil-Regular.ttf', note: 'Stencil - letters stay in when cut' }
  ];
  const fontOf = id => FONTS.find(f => f.id === id) || FONTS[0];
  const T = { cur: null, ghost: null, want: null, k0: 0, lastPush: 0, lastKind: '', mode: 'idle', offer: null, box: null, rep: [], fonts: {}, loading: {}, otP: null, focusNext: false };
  const tol = e => (e && e.pointerType === 'mouse' ? 10 : 22) / view.s;
  const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  // ---------- fonts ----------
  const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('could not load ' + src)); document.head.appendChild(s); });
  // the font reader (opentype.js, MIT) and the outline joiner (Clipper, Boost licence) load the first time the Name tool is used
  function loadOT() { if (window.opentype && window.ClipperLib) return Promise.resolve(); if (T.otP) return T.otP;
    T.otP = Promise.all([window.opentype ? 0 : script('js/opentype.min.js'), window.ClipperLib ? 0 : script('js/clipper.min.js')]).catch(e => { T.otP = null; throw e; }); return T.otP; }
  function loadFont(id) { const F = fontOf(id); if (T.fonts[F.id]) return Promise.resolve(T.fonts[F.id]); if (T.loading[F.id]) return T.loading[F.id];
    T.loading[F.id] = loadOT().then(() => fetch('fonts/' + F.file)).then(r => { if (!r.ok) throw new Error('font missing'); return r.arrayBuffer(); }).then(buf => {
      const font = opentype.parse(buf), os2 = font.tables.os2 || {}; let cap = os2.sCapHeight;
      if (!(cap > 0)) { const g = font.charToGlyph('H'); const bb = g && g.getBoundingBox(); cap = bb && bb.y2 > 0 ? bb.y2 : font.unitsPerEm * 0.7; }
      const o = { font, cap, gp: new Map() }; T.fonts[F.id] = o; delete T.loading[F.id]; return o; }).catch(e => { delete T.loading[F.id]; throw e; });
    return T.loading[F.id]; }
  // ---------- geometry ----------
  // glyph outline (font units, y down) -> closed Bezier node lists
  function glyphContours(o, g) { if (o.gp.has(g.index)) return o.gp.get(g.index);
    const cmds = g.getPath(0, 0, o.font.unitsPerEm).commands, out = []; let cur = null, last = null;
    const close = () => { if (cur && cur.length > 1) { const a = cur[0], b = cur[cur.length - 1]; if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) { a.i = b.i; cur.pop(); } if (cur.length >= 2) out.push(cur); } cur = null; };
    for (const c of cmds) {
      if (c.type === 'M') { close(); cur = [{ x: c.x, y: c.y, i: null, o: null, s: 0 }]; last = [c.x, c.y]; }
      else if (!cur) continue;
      else if (c.type === 'L') { cur.push({ x: c.x, y: c.y, i: null, o: null, s: 0 }); last = [c.x, c.y]; }
      else if (c.type === 'Q') { const p0 = last, c1 = [p0[0] + 2 / 3 * (c.x1 - p0[0]), p0[1] + 2 / 3 * (c.y1 - p0[1])], c2 = [c.x + 2 / 3 * (c.x1 - c.x), c.y + 2 / 3 * (c.y1 - c.y)];
        cur[cur.length - 1].o = c1; cur.push({ x: c.x, y: c.y, i: c2, o: null, s: 0 }); last = [c.x, c.y]; }
      else if (c.type === 'C') { cur[cur.length - 1].o = [c.x1, c.y1]; cur.push({ x: c.x, y: c.y, i: [c.x2, c.y2], o: null, s: 0 }); last = [c.x, c.y]; }
      else if (c.type === 'Z') close(); }
    close(); o.gp.set(g.index, out); return out; }
  // lay the letters out in a row (font units): [{ g, x, adv }], total width
  function row(o, spec, sc) { const f = o.font, gl = f.stringToGlyphs(spec.s || ''), spU = (+spec.sp || 0) / T.k0 / sc; let x = 0; const out = [];
    gl.forEach((g, i) => { const adv = g.advanceWidth || 0; out.push({ g, x, adv }); x += adv + spU; if (i < gl.length - 1) { try { x += f.getKerningValue(g, gl[i + 1]) || 0; } catch (e) { /* no kerning */ } } });
    return { list: out, W: Math.max(0, x - (gl.length ? spU : 0)) }; }
  const mapNode = (nd, F) => { const q = F(nd.x, nd.y); return { x: q[0], y: q[1], i: nd.i ? F(nd.i[0], nd.i[1]) : null, o: nd.o ? F(nd.o[0], nd.o[1]) : null, s: 0 }; };
  // baseline polyline helpers (design units)
  function arcOf(pts, z) { const P = z ? pts.concat([pts[0]]) : pts.slice(), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, L, tot: L[L.length - 1] }; }
  function at(A, s, z) { const n = A.P.length; if (n < 2 || !(A.tot > 0)) return { p: A.P[0] || [0, 0], t: [1, 0] };
    if (z) { s = ((s % A.tot) + A.tot) % A.tot; }
    let i = 1; if (s <= 0) i = 1; else if (s >= A.tot) i = n - 1; else { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (A.L[m] < s) lo = m + 1; else hi = m; } i = lo; }
    const a = A.P[i - 1], b = A.P[i], l = (A.L[i] - A.L[i - 1]) || 1e-9, f = (s - A.L[i - 1]) / l, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    // smooth the direction a little over the neighbouring pieces so letters do not jump at corners of the flattened line
    const s1 = Math.max(z ? -Infinity : 0, s - A.tot * 0.004), s2 = Math.min(z ? Infinity : A.tot, s + A.tot * 0.004);
    const pt = (ss) => { let j = 1; if (z) ss = ((ss % A.tot) + A.tot) % A.tot; if (ss <= 0) j = 1; else if (ss >= A.tot) j = n - 1; else { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (A.L[m] < ss) lo = m + 1; else hi = m; } j = lo; } const aa = A.P[j - 1], bb = A.P[j], ll = (A.L[j] - A.L[j - 1]) || 1e-9, ff = (ss - A.L[j - 1]) / ll; return [aa[0] + (bb[0] - aa[0]) * ff, aa[1] + (bb[1] - aa[1]) * ff]; };
    const pa = pt(s1), pb = pt(s2); let tt = [pb[0] - pa[0], pb[1] - pa[1]]; const tl = Math.hypot(tt[0], tt[1]); tt = tl > 1e-9 ? [tt[0] / tl, tt[1] / tl] : t;
    return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], t: tt }; }
  function nearestArc(A, u) { let best = Infinity, bs = 0; for (let i = 1; i < A.P.length; i++) { const a = A.P[i - 1], b = A.P[i], v = [b[0] - a[0], b[1] - a[1]], L2 = v[0] * v[0] + v[1] * v[1]; let t = L2 ? ((u[0] - a[0]) * v[0] + (u[1] - a[1]) * v[1]) / L2 : 0; t = Math.max(0, Math.min(1, t)); const q = [a[0] + v[0] * t, a[1] + v[1] * t], d = Math.hypot(q[0] - u[0], q[1] - u[1]); if (d < best) { best = d; bs = A.L[i - 1] + (A.L[i] - A.L[i - 1]) * t; } } return { s: bs, d: best }; }
  // build the letters of a recipe as Path lines
  function build(o, spec) { const capU = (+spec.h || 10) / T.k0, sc = capU / o.cap, R = row(o, spec, sc), out = [];
    if (!R.list.length) return out;
    const ln = spec.ln && spec.ln.pts && spec.ln.pts.length > 1 ? spec.ln : null;
    if (!ln) { const a = (+spec.r || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), cx = +spec.x || 0, cy = +spec.y || 0;
      const F = (x, y) => { const lx = (x - R.W / 2) * sc, ly = (y + o.cap / 2) * sc; return [cx + lx * cs - ly * sn, cy + lx * sn + ly * cs]; };
      for (const it of R.list) out.push(glyphContours(o, it.g).map(c => ({ n: c.map(nd => mapNode(nd, (x, y) => F(x + it.x, y))), z: true }))); return merge(out); }
    let pts = ln.pts; if (ln.rev) pts = pts.slice().reverse(); const A = arcOf(pts, !!ln.z), s0 = (ln.rev ? A.tot - (+ln.at || 0) : (+ln.at || 0)) - R.W * sc / 2, gapU = (ln.gap == null ? 1 : +ln.gap) / T.k0;
    for (const it of R.list) { const sc0 = s0 + (it.x + it.adv / 2) * sc, q = at(A, sc0, !!ln.z), t = q.t, nU = [t[1], -t[0]];
      const off = ln.below ? -(gapU + capU) : gapU, P = [q.p[0] + nU[0] * off, q.p[1] + nU[1] * off];
      const F = (x, y) => { const lx = (x - it.adv / 2) * sc, ly = y * sc; return [P[0] + t[0] * lx - nU[0] * ly, P[1] + t[1] * lx - nU[1] * ly]; };
      out.push(glyphContours(o, it.g).map(c => ({ n: c.map(nd => mapNode(nd, F)), z: true }))); }
    return merge(out); }
  // Joined scripts (Pacifico, Great Vibes) overlap letter to letter. Letters that touch are joined into one clean outline,
  // so there are no lines across the joins (and cut letters come out in one piece). Letters that do not touch keep their exact curves.
  function merge(glyphs) { const G = glyphs.filter(g => g.length); if (G.length < 2 || !window.ClipperLib) return G.flat();
    const CL = ClipperLib, tolU = 0.015 / T.k0, M = 16 / tolU, toI = p => BZ.flatten(p, tolU).map(q => ({ X: Math.round(q[0] * M), Y: Math.round(q[1] * M) }));
    const polys = G.map(g => g.map(toI)), bbs = G.map(g => BZ.bbox(g)), par = G.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
    const area = P => P.reduce((a, q) => a + Math.abs(CL.Clipper.Area(q)), 0);
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { const a = bbs[i], b = bbs[j]; if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) continue;
      const c = new CL.Clipper(), sol = []; c.AddPaths(polys[i], CL.PolyType.ptSubject, true); c.AddPaths(polys[j], CL.PolyType.ptClip, true); c.Execute(CL.ClipType.ctIntersection, sol, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
      if (area(sol) > M * M * tolU * tolU * 4) par[find(i)] = find(j); }
    const groups = new Map(); G.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
    const out = []; for (const [, mem] of [...groups].sort((a, b) => a[1][0] - b[1][0])) {
      if (mem.length === 1) { out.push(...G[mem[0]]); continue; }
      const c = new CL.Clipper(), sol = []; for (const i of mem) c.AddPaths(polys[i], CL.PolyType.ptSubject, true); c.Execute(CL.ClipType.ctUnion, sol, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
      for (let P of sol) { P = CL.Clipper.CleanPolygon(P, 2); if (P.length < 3 || Math.abs(CL.Clipper.Area(P)) < M * M * tolU * tolU) continue; out.push({ n: P.map(q => ({ x: q.X / M, y: q.Y / M, i: null, o: null, s: 0 })), z: true }); } }
    return out; }
  // ---------- names in the design ----------
  const linesOf = id => S.paths.filter(p => p.tx === id);
  const specOf = id => { const p = S.paths.find(q => q.tx === id && q.txt); return p ? p.txt : null; };
  function ids() { const s = []; for (const p of S.paths) if (p.tx && p.txt && !s.includes(p.tx)) s.push(p.tx); return s; }
  const curSpec = () => T.want && T.want.id === T.cur ? T.want : T.ghost && T.ghost.id === T.cur ? T.ghost : specOf(T.cur);
  function boxOf(list) { const b = BZ.bbox(list); return b; }
  function hitText(u, e) { const t = tol(e) * 0.5; let best = null, ba = Infinity;
    for (const p of S.paths) { if (!p.tx || (window.LY && !LY.usable(p))) continue; const b = BZ.bbox([p]); if (!b) continue; if (u[0] >= b.x0 - t && u[0] <= b.x1 + t && u[1] >= b.y0 - t && u[1] <= b.y1 + t) { const a = (b.x1 - b.x0 + 2 * t) * (b.y1 - b.y0 + 2 * t); if (a < ba) { ba = a; best = p.tx; } } }
    if (best && !specOf(best)) return null; return best; }
  function plainHit(u, e) { let best = null; S.paths.forEach((p, pi) => { if (p.tx || p.n.length < 2) return; const r = BZ.nearest(p, u, 0.3); if (r && r.d <= tol(e) && (!best || r.d < best.d)) best = { pi, d: r.d, pt: r.pt }; }); return best; }
  function curK() { const b = bbAll(); if (b && b.w > 0) return S.widthMm / b.w; if (S.src && S.src.w) return S.widthMm / S.src.w; return 1; }
  function keepScale() { const b = bbAll(); if (!b || !(T.k0 > 0)) return; const w = T.k0 * b.w; if (Math.abs(w - S.widthMm) > 1e-9) { S.widthMm = w; if (window.HH) HH.sync(); syncInputs(); } }
  function undoPoint(kind) { const now = Date.now(); if (now - T.lastPush > 1500 || T.lastKind !== kind) { pushUndo(); undoSt[undoSt.length - 1]._w = S.widthMm; } T.lastPush = now; T.lastKind = kind; }
  // put a recipe into the design (replacing the old letters of that name)
  let seq = 0;
  async function apply(spec, kind) { const my = ++seq; T.want = spec; let o; try { o = await loadFont(spec.f); } catch (e) { if (my === seq) T.want = null; toast('Could not load that font: ' + (e.message || e)); return; } if (my !== seq) return; T.want = null;
    if (!(T.k0 > 0)) T.k0 = curK();
    let sp = Object.assign({}, spec); if (sp.fit && !sp.ln) sp.h = fitH(o, sp);
    const lines = (sp.s || '').trim() ? build(o, sp) : [];
    undoPoint(kind || 'type');
    const idx = S.paths.findIndex(p => p.tx === sp.id), oldLy = idx >= 0 ? S.paths[idx].ly : null; S.paths = S.paths.filter(p => p.tx !== sp.id);
    if (lines.length) { const store = Object.assign({}, sp); if (store.ln) store.ln = Object.assign({}, store.ln);
      lines.forEach((p, i) => { p.tx = sp.id; if (window.LY && LY.on()) p.ly = oldLy || LY.namesId(true); // v5.17: names go on the Names layer
        p.uid = 'tx' + sp.id; if (sp.cut) { p.cut = true; p.uc = 1; S.cutOn = true; } if (i === 0) p.txt = store; });
      S.paths.splice(idx >= 0 ? Math.min(idx, S.paths.length) : S.paths.length, 0, ...lines); T.ghost = null; }
    else T.ghost = Object.assign({}, spec);
    keepScale(); changed(); if (sp.fit && !sp.ln) { const hb = $('txH'); if (hb && document.activeElement !== hb) hb.value = r2(sp.h); }
    panel(); }
  // auto size: the largest letter height whose name fits inside the space (w x h mm)
  function fitH(o, sp) { const test = Object.assign({}, sp, { h: 10, r: 0, x: 0, y: 0, ln: null }), L = build(o, test), b = BZ.bbox(L); if (!b || !(b.w > 0)) return sp.h || 10;
    const wmm = b.w * T.k0, hmm = b.h * T.k0, k = Math.min(sp.fit.w / wmm, sp.fit.h / hmm); return Math.max(1, Math.min(300, r2(10 * k))); }
  // ---------- open / close a name ----------
  function open(id, focus) { if (T.cur && T.cur !== id) close(true); T.cur = id; T.k0 = curK(); T.lastPush = 0; T.mode = 'idle'; T.offer = null; const sp = curSpec(); if (sp) { put('wp-txfont', sp.f); zoomTo(specBox(sp)); } fill(); panel(); draw(); if (focus) focusIn(); }
  function close(quiet) { if (!T.cur) return; const had = specOf(T.cur); T.cur = null; T.ghost = null; T.want = null; T.mode = 'idle'; T.lastPush = 0; panel(); draw(); if (!quiet && had) toast('Name done. Tap 📤 Export when you are ready.', 2200); }
  // a small name on a phone screen: zoom in on it (only when it is too small to see well; Fit ⤢ goes back)
  function zoomTo(b) { if (!b) return; const r = cv.getBoundingClientRect(); if (!(r.width > 0)) return; const hpx = Math.max(b.h, 1) * view.s, wpx = b.w * view.s;
    if (hpx >= 26 || wpx >= r.width * 0.45) return; const ns = Math.min(80, Math.min(r.width * 0.7 / Math.max(b.w, 1e-6), r.height * 0.3 / Math.max(b.h, 1e-6)));
    if (!(ns > view.s)) return; view.s = ns; view.tx = r.width / 2 - (b.x0 + b.x1) / 2 * ns; view.ty = r.height * 0.45 - (b.y0 + b.y1) / 2 * ns; draw(); }
  function specBox(sp) { if (!sp) return null; const L = linesOf(sp.id); if (L.length) return BZ.bbox(L); const h = (sp.fit ? sp.fit.h : (+sp.h || 10) * 1.4) / (T.k0 || 1), w = sp.fit ? sp.fit.w / (T.k0 || 1) : h * 4; let c = [sp.x, sp.y]; if (sp.ln) { const A = arcOf(sp.ln.pts, !!sp.ln.z); c = at(A, +sp.ln.at || 0, !!sp.ln.z).p; } return { x0: c[0] - w / 2, x1: c[0] + w / 2, y0: c[1] - h / 2, y1: c[1] + h / 2, w, h }; }
  function focusIn() { const i = $('txIn'); if (!i) return; try { i.focus({ preventScroll: true }); i.select(); } catch (e) { /* */ } }
  function newAt(u, ln) { const h = +get('wp-txh', 10) || 10, f = fontOf(get('wp-txfont', 'lilita')).id; T.k0 = curK();
    const sp = { id: newId(), v: 1, s: '', f, h, sp: 0, r: 0, x: u[0], y: u[1], cut: !!(window.WP && WP.editKind === 'cut') };
    if (ln) sp.ln = ln; T.ghost = sp; T.cur = sp.id; T.lastPush = 0; T.mode = 'idle'; T.offer = null; zoomTo(specBox(sp)); fill(); panel(); draw(); focusIn(); }
  function lineRef(pi, u) { const p = S.paths[pi], pts0 = BZ.flatten(p, 0.25), pts = simplify(pts0, 0.15), A = arcOf(pts, !!p.z), s = nearestArc(A, u).s, q = at(A, s, !!p.z), rev = q.t[0] < -0.02;
    return { pts: pts.map(v => [Math.round(v[0] * 1000) / 1000, Math.round(v[1] * 1000) / 1000]), z: !!p.z, at: s, rev, below: false, gap: 1 }; }
  function simplify(pts, eps) { if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let md = -1, mi = -1; for (let i = a + 1; i < b; i++) { const d = BZ.segD(pts[i], pts[a], pts[b])[0]; if (d > md) { md = d; mi = i; } } if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    const o = pts.filter((_, i) => keep[i]); return o.length > 400 ? o.filter((_, i) => i % Math.ceil(o.length / 400) === 0 || i === o.length - 1) : o; }
  function edit(ch, kind) { const sp = curSpec(); if (!sp) return; const n = Object.assign({}, sp, ch); if (ch.ln !== undefined && ch.ln) n.ln = Object.assign({}, ch.ln); apply(n, kind); }
  function editLn(ch, kind) { const sp = curSpec(); if (!sp || !sp.ln) return; edit({ ln: Object.assign({}, sp.ln, ch) }, kind); }
  function del() { const sp = curSpec(); if (!sp) return; if (linesOf(sp.id).length) { pushUndo(); undoSt[undoSt.length - 1]._w = S.widthMm; S.paths = S.paths.filter(p => p.tx !== sp.id); keepScale(); changed(); } T.cur = null; T.ghost = null; panel(); draw(); toast('Name deleted. ↶ Undo brings it back.', 2200); }
  // ---------- replace an old name (lines, not editable): box round it, they go, a new name fits the same space ----------
  function repPick(a, b) { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const bw = x1 - x0, bh = y1 - y0, inB = q => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1;
    // a line is picked when it is inside the box - or nearly (most of it inside and not bigger than the box), so a letter poking out a little still counts
    T.rep = S.paths.filter(p => { if (p.hole || !p.n.length) return false; if (p.n.every(nd => inB([nd.x, nd.y]))) return true; const b = BZ.bbox([p]); if (!b || b.w > bw * 1.15 || b.h > bh * 1.6) return false;
      const f = BZ.flatten(p, Math.max(bw, bh) / 200); return f.filter(inB).length >= f.length * 0.75; }); }
  function repGo() { const list = T.rep.filter(p => S.paths.includes(p)); if (!list.length) { toast('Drag a box right round the old name first.'); return; }
    T.k0 = curK(); const b = BZ.bbox(list), allCut = list.every(p => p.cut), old = new Set(list), oldTx = [...new Set(list.map(p => p.tx).filter(Boolean))];
    pushUndo(); undoSt[undoSt.length - 1]._w = S.widthMm; T.lastPush = Date.now(); T.lastKind = 'rep';
    S.paths = S.paths.filter(p => !old.has(p) && !oldTx.includes(p.tx));
    const f = fontOf(get('wp-txfont', 'lilita')).id, fit = { w: r2(b.w * T.k0), h: r2(b.h * T.k0) };
    const sp = { id: newId(), v: 1, s: '', f, h: r2(Math.max(2, fit.h * 0.7)), sp: 0, r: 0, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, cut: allCut, fit };
    T.rep = []; T.mode = 'idle'; T.ghost = sp; T.cur = sp.id; keepScale(); changed(); zoomTo(specBox(sp)); fill(); panel(); draw(); focusIn();
    toast(`Old name removed (${list.length} line${list.length > 1 ? 's' : ''}). Type the new name - it fits the same space.`, 3200); }
  // ---------- gestures (the Name tool) ----------
  function down(e, p, u, base) { const g = Object.assign(base, { tg: 'tap', tx: view.tx, ty: view.ty });
    if (T.mode === 'replace') { g.tg = 'box'; return g; }
    if (T.mode === 'along') { return g; }
    const id = hitText(u, e); if (id) { g.tg = 'drag'; g.id = id; g.sp0 = Object.assign({}, specOf(id)); if (g.sp0.ln) { g.A = arcOf(g.sp0.ln.rev ? g.sp0.ln.pts.slice().reverse() : g.sp0.ln.pts, !!g.sp0.ln.z); g.sr = g.sp0.ln.rev ? g.A.tot - (+g.sp0.ln.at || 0) : (+g.sp0.ln.at || 0); g.lu = u; } }
    return g; }
  function move(g, p, u) {
    if (g.tg === 'box') { T.box = [g.u0, u]; repPick(g.u0, u); draw(); return; }
    if (g.tg === 'drag') { if (T.cur !== g.id) open(g.id); const sp = g.sp0;
      if (!sp.ln) edit({ x: sp.x + u[0] - g.u0[0], y: sp.y + u[1] - g.u0[1] }, 'move');
      else { const t = at(g.A, g.sr, !!sp.ln.z).t; g.sr += (u[0] - g.lu[0]) * t[0] + (u[1] - g.lu[1]) * t[1]; g.lu = u; editLn({ at: sp.ln.rev ? g.A.tot - g.sr : g.sr }, 'move'); } // slide along the line the way the finger goes
      return; }
    view.tx = g.tx + p[0] - g.p0[0]; view.ty = g.ty + p[1] - g.p0[1]; draw(); }
  function up(g, e) {
    if (g.tg === 'box') { if (!g.moved) { toast('Drag a box right round the old name.'); return; } T.box = null; panel(); draw(); return; }
    if (g.tg === 'drag') { if (!g.moved) { open(g.id, true); return; } panel(); return; }
    if (g.moved) return; const u = g.u0;
    if (T.mode === 'along') { const h = plainHit(u, e); if (!h) { toast('Tap right on a line for the name to follow.'); return; } T.mode = 'idle'; edit({ ln: lineRef(h.pi, u) }, 'along'); toast('The name follows that line. Drag the name to slide it along.', 2600); return; }
    if (T.cur) { close(); return; }
    const h = plainHit(u, e); if (h) { T.offer = { pi: h.pi, u }; panel(); draw(); return; }
    newAt(u); }
  function cancelG(g) { if (g && g.tg === 'box') { T.box = null; draw(); } }
  // ---------- screen ----------
  function paint(px) { if (tool !== 'text') return; const list = ids(); ctx.save();
    for (const id of list) { const L = linesOf(id), b = boxOf(L); if (!b) continue; const on = id === T.cur;
      ctx.setLineDash(on ? [] : [5 * px, 4 * px]); ctx.lineWidth = (on ? 2 : 1.3) * px; ctx.strokeStyle = on ? '#1971c2' : 'rgba(232,89,12,0.85)'; const m = 5 * px; ctx.strokeRect(b.x0 - m, b.y0 - m, b.w + 2 * m, b.h + 2 * m);
      if (on) { ctx.setLineDash([]); ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 2.2 * px; ctx.beginPath(); L.forEach(tracePath); ctx.stroke(); } }
    const sp = curSpec();
    if (sp && sp.ln) { ctx.setLineDash([6 * px, 5 * px]); ctx.strokeStyle = 'rgba(232,89,12,0.9)'; ctx.lineWidth = 2 * px; ctx.beginPath(); sp.ln.pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); if (sp.ln.z) ctx.closePath(); ctx.stroke(); }
    if (T.ghost && T.ghost.id === T.cur && !linesOf(T.cur).length) { const g = T.ghost; let c = [g.x, g.y]; if (g.ln) { const A = arcOf(g.ln.pts, !!g.ln.z); c = at(A, +g.ln.at || 0, !!g.ln.z).p; }
      if (g.fit) { const w = g.fit.w / T.k0, h = g.fit.h / T.k0; ctx.setLineDash([6 * px, 4 * px]); ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 1.6 * px; ctx.strokeRect(c[0] - w / 2, c[1] - h / 2, w, h); }
      ctx.setLineDash([]); ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 2.4 * px; const r = 12 * px; ctx.beginPath(); ctx.moveTo(c[0] - r, c[1]); ctx.lineTo(c[0] + r, c[1]); ctx.moveTo(c[0], c[1] - r); ctx.lineTo(c[0], c[1] + r); ctx.stroke(); }
    if (T.offer && S.paths[T.offer.pi]) { ctx.setLineDash([]); ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 3 * px; ctx.beginPath(); tracePath(S.paths[T.offer.pi]); ctx.stroke(); }
    if (T.mode === 'replace') { if (T.box) { const [a, b] = T.box; ctx.setLineDash([5 * px, 4 * px]); ctx.fillStyle = 'rgba(25,113,194,0.08)'; ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 1.4 * px; ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }
      if (T.rep.length) { ctx.setLineDash([]); ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 2.6 * px; ctx.beginPath(); T.rep.forEach(tracePath); ctx.stroke(); } }
    ctx.restore(); }
  // ---------- panel ----------
  function fonts() { const el = $('txFonts'); if (!el) return; const sp = curSpec(), cf = sp ? sp.f : fontOf(get('wp-txfont', 'lilita')).id, word = sp && sp.s && sp.s.trim() ? sp.s.trim().slice(0, 14) : null;
    el.innerHTML = FONTS.map(F => `<button type="button" data-txf="${F.id}" class="txf${F.id === cf ? ' on' : ''}" aria-pressed="${F.id === cf}" title="${F.note}"><span class="txfs" style="font-family:'WPF-${F.id}',serif">${(word || F.name).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])}</span><small>${F.name}</small></button>`).join(''); }
  function fill() { const sp = curSpec(); if (!sp) return; const i = $('txIn'); if (i && i.value !== sp.s) i.value = sp.s || ''; const h = $('txH'); if (h && document.activeElement !== h) h.value = r2(sp.h); const s2 = $('txSp'); if (s2 && document.activeElement !== s2) s2.value = r2(sp.sp || 0); const r = $('txR'); if (r && document.activeElement !== r) r.value = Math.round(sp.r || 0); const g = $('txGap'); if (g && sp.ln && document.activeElement !== g) g.value = r2(sp.ln.gap == null ? 1 : sp.ln.gap); fonts(); }
  function panel() { const box = $('txBox'); if (!box) return; const sp = curSpec(), ed = !!sp, hint = $('txHint');
    document.body.classList.toggle('tx-on', tool === 'text'); document.body.classList.toggle('tx-ed', tool === 'text' && ed);
    $('txEd').hidden = !ed; $('txIdle').hidden = ed || T.mode !== 'idle' || !!T.offer; $('txOffer').hidden = !T.offer || ed; $('txRepActs').hidden = T.mode !== 'replace'; $('txAlongActs').hidden = T.mode !== 'along';
    if (hint) hint.textContent = T.mode === 'replace' ? (T.rep.length ? `${T.rep.length} line${T.rep.length > 1 ? 's' : ''} picked (orange). Not all of it? Drag the box again.` : 'Drag a box right round the old name.')
      : T.mode === 'along' ? 'Tap the line the name should follow.'
      : T.offer ? 'Write the name along that line, or just here?'
      : ed ? '' : (ids().length ? 'Tap a name to change it, or tap an empty spot for a new one.' : 'Tap an empty spot to add a name.');
    if (hint) hint.hidden = !hint.textContent;
    if (ed) { $('txKind').querySelectorAll('button').forEach(b => { const on = (b.dataset.kind === 'cut') === !!sp.cut; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      $('txAlong').hidden = !!sp.ln; $('txStraight').hidden = !sp.ln; $('txAlongOpts').hidden = !sp.ln; $('txGapRow').hidden = !sp.ln; $('txRRow').hidden = !!sp.ln;
      const fr = $('txFitRow'); fr.hidden = !(sp.fit && !sp.ln); if (sp.fit) $('txFitInfo').textContent = `Auto size: fits the old name's space (${f1(sp.fit.w)} × ${f1(sp.fit.h)} mm).`;
      const L = linesOf(sp.id), b = BZ.bbox(L); $('txInfo').textContent = b ? `${L.length} line${L.length > 1 ? 's' : ''} · ${f1(b.w * T.k0)} × ${f1(b.h * T.k0)} mm · ${sp.cut ? 'CUT' : 'ETCH'}${(+sp.h || 10) < 2 ? ' · ⚠ very small letters - test burn first' : ''}` : 'Type the name';
      if (!$('txFonts').children.length || $('txFonts').dataset.for !== (sp.f + '|' + sp.s)) { $('txFonts').dataset.for = sp.f + '|' + sp.s; fonts(); } } }
  function onTool(t, prev) { if (t !== 'text') { if (T.cur) close(true); T.mode = 'idle'; T.offer = null; T.box = null; T.rep = []; document.body.classList.remove('tx-on', 'tx-ed'); return; }
    if (prev !== 'text') { T.k0 = curK(); panel(); const list = ids(); if (list.length && !T.cur) setTimeout(() => { if (tool !== 'text' || T.cur) return; open(list[list.length - 1], true); toast('Type the new name. Tap another name or an empty spot for more.', 2600); }, 0); } }
  function afterUndo() { if (!T.cur) return; T.lastPush = 0; if (!specOf(T.cur) && !(T.ghost && T.ghost.id === T.cur)) { T.cur = null; } else fill(); panel(); }
  const pending = () => !!(T.cur || T.mode !== 'idle' || T.offer);
  function step(id, d, lo, hi) { const el = $(id); const v = Math.max(lo, Math.min(hi, r2((+el.value || 0) + d))); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }
  function wire() { if (!$('txBox')) return;
    // a tap on the design must not take the typing box's focus away (keeps the keyboard up on a phone)
    const st = $('stage'); if (st) { st.addEventListener('touchend', e => { if (tool === 'text' && e.cancelable) e.preventDefault(); }, { passive: false }); st.addEventListener('mousedown', e => { if (tool === 'text') e.preventDefault(); }); }
    $('txIn').addEventListener('input', e => edit({ s: e.target.value.replace(/[\r\n]+/g, ' ') }, 'type'));
    $('txIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    $('txFonts').addEventListener('click', e => { const b = e.target.closest('[data-txf]'); if (!b) return; put('wp-txfont', b.dataset.txf); $('txFonts').querySelectorAll('[data-txf]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); edit({ f: b.dataset.txf }, 'font'); });
    $('txH').addEventListener('change', e => { const v = Math.max(1, Math.min(300, +e.target.value || 10)); put('wp-txh', v); edit({ h: v, fit: null }, 'size'); });
    $('txHm').onclick = () => { const v = +$('txH').value || 10; step('txH', v > 20 ? -2 : v > 6 ? -1 : -0.5, 1, 300); }; $('txHp').onclick = () => { const v = +$('txH').value || 10; step('txH', v >= 20 ? 2 : v >= 6 ? 1 : 0.5, 1, 300); };
    $('txSp').addEventListener('change', e => edit({ sp: Math.max(-5, Math.min(30, +e.target.value || 0)) }, 'sp'));
    $('txSpM').onclick = () => step('txSp', -0.2, -5, 30); $('txSpP').onclick = () => step('txSp', 0.2, -5, 30);
    $('txR').addEventListener('change', e => edit({ r: ((+e.target.value || 0) % 360) }, 'turn'));
    $('txRM').onclick = () => step('txR', -5, -360, 360); $('txRP').onclick = () => step('txR', 5, -360, 360);
    $('txGap').addEventListener('change', e => editLn({ gap: Math.max(-20, Math.min(50, +e.target.value || 0)) }, 'gap'));
    $('txGapM').onclick = () => step('txGap', -0.5, -20, 50); $('txGapP').onclick = () => step('txGap', 0.5, -20, 50);
    $('txKind').querySelectorAll('button').forEach(b => b.onclick = () => edit({ cut: b.dataset.kind === 'cut' }, 'kind'));
    $('txAlong').onclick = () => { T.mode = 'along'; panel(); draw(); toast('Tap the line the name should follow.', 2400); };
    $('txAlongNo').onclick = () => { T.mode = 'idle'; panel(); draw(); };
    $('txStraight').onclick = () => { const sp = curSpec(); if (!sp || !sp.ln) return; const L = linesOf(sp.id), b = BZ.bbox(L); edit({ ln: null, x: b ? (b.x0 + b.x1) / 2 : sp.x, y: b ? (b.y0 + b.y1) / 2 : sp.y, r: 0 }, 'along'); };
    $('txSide').onclick = () => { const sp = curSpec(); if (sp && sp.ln) editLn({ below: !sp.ln.below }, 'side'); };
    $('txRev').onclick = () => { const sp = curSpec(); if (sp && sp.ln) editLn({ rev: !sp.ln.rev }, 'rev'); };
    $('txFitOff').onclick = () => edit({ fit: null }, 'size');
    $('txDel').onclick = del;
    $('txDone').onclick = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); close(); };
    $('txNew').onclick = () => { if (T.cur) close(true); T.mode = 'idle'; T.offer = null; panel(); toast('Tap an empty spot on the design for the new name.', 2400); };
    $('txRep').onclick = () => { if (T.cur) close(true); T.mode = 'replace'; T.rep = []; T.box = null; panel(); draw(); toast('Drag a box right round the old name.', 2400); };
    $('txRepGo').onclick = repGo; $('txRepNo').onclick = () => { T.mode = 'idle'; T.rep = []; T.box = null; panel(); draw(); };
    $('txOfAlong').onclick = () => { const o = T.offer; if (!o || !S.paths[o.pi]) return; T.offer = null; newAt(o.u, lineRef(o.pi, o.u)); };
    $('txOfHere').onclick = () => { const o = T.offer; if (!o) return; T.offer = null; newAt(o.u); };
    $('txOfNo').onclick = () => { T.offer = null; panel(); draw(); };
    fonts(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  return { T, FONTS, loadFont, build, apply, open, close, newAt, del, ids, specOf, linesOf, hitText, down, move, up, cancelG, paint, panel, onTool, afterUndo, pending, repPick, repGo, lineRef, edit, editLn, get cur() { return T.cur; } };
})();
