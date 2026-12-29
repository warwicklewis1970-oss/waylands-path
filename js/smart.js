// Waylands Path v5.18 - ✨ Smart trace. Runs only when the chosen tracer is "smart"; every older tracer is untouched.
// 1. Smooth curves: the Sharp trace result (straight lines snapped, sharp corners rebuilt) is re-fitted with cubic Bézier curves,
//    keeping its corner nodes and straight lines, so there are far fewer points and the curves are smooth.
// 2. Auto-detect: line art / black and white, colour illustration, or photo.
// 3. Colour illustration: a few main colours, each colour on its own layer; neighbouring colours share one edge (no gaps, no double lines).
// 4. Small pictures (< ~1000 px) are enlarged on the device with an edge-preserving upscale before tracing.
'use strict';
const SM = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // ---------------- curve re-fit ----------------
  // samples along the path; flags: 1 = keep exactly (true corner / end), 2 = straight-line node (may be merged if it is gentle)
  let CURU = 1;
  function flatSamples(p, step, o) { o = o || {}; const n = p.n, N = n.length, ns = BZ.nseg(p), pts = [], cor = [], nid = [];
    for (let k = 0; k < ns; k++) { const s = BZ.seg(p, k), a = k; pts.push([n[a].x, n[a].y]); cor.push(0); nid.push(a); const tmp = [];
      if (s.line) { const L = D(s.C[0], s.C[3]), m = Math.floor(L / step); for (let j = 1; j < m; j++) { const t = j / m; tmp.push([s.C[0][0] + (s.C[3][0] - s.C[0][0]) * t, s.C[0][1] + (s.C[3][1] - s.C[0][1]) * t]); } }
      else { const fl = BZ.flatten({ n: [{ x: s.C[0][0], y: s.C[0][1], i: null, o: s.a.o, s: 0 }, { x: s.C[3][0], y: s.C[3][1], i: s.b.i, o: null, s: 0 }], z: false }, 0.01); for (let j = 1; j < fl.length - 1; j++) tmp.push(fl[j]); }
      for (const q of tmp) { pts.push(q); cor.push(0); nid.push(-1); } }
    if (!p.z) { pts.push([n[N - 1].x, n[N - 1].y]); cor.push(1); nid.push(N - 1); }
    // tangent just before / after a node
    const segPts = k => { const s = BZ.seg(p, k); if (s.line) return [s.C[0], s.C[3]]; const fl = BZ.flatten({ n: [{ x: s.C[0][0], y: s.C[0][1], i: null, o: s.a.o, s: 0 }, { x: s.C[3][0], y: s.C[3][1], i: s.b.i, o: null, s: 0 }], z: false }, 0.01); return fl; };
    const tanIn = k => { const kk = (k - 1 + ns) % ns; if (!p.z && k === 0) return null; const fl = segPts(kk), e = fl[fl.length - 1]; let j = fl.length - 2; while (j > 0 && D(fl[j], e) < 1.2) j--; return [e[0] - fl[j][0], e[1] - fl[j][1]]; };
    const tanOut = k => { if (!p.z && k === N - 1) return null; const fl = segPts(k % ns), e = fl[0]; let j = 1; while (j < fl.length - 1 && D(fl[j], e) < 1.2) j++; return [fl[j][0] - e[0], fl[j][1] - e[1]]; };
    const cth = (o.cornerDeg || 38) * Math.PI / 180;
    for (let i = 0; i < pts.length; i++) { const k = nid[i]; if (k < 0) continue; const nd = n[k];
      if (!p.z && (k === 0 || k === N - 1)) { cor[i] = 1; continue; }
      if (nd.s) continue;
      const ti = tanIn(k), to = tanOut(k); if (!ti || !to) { cor[i] = 1; continue; }
      const an = Math.acos(clamp((ti[0] * to[0] + ti[1] * to[1]) / ((Math.hypot(...ti) || 1) * (Math.hypot(...to) || 1)), -1, 1));
      if (an >= cth) cor[i] = 1; else if (p._lines && p._lines[k]) cor[i] = 2; }
    return { pts, cor }; }
  const node = (x, y, i = null, o = null, s = 0) => ({ x, y, i, o, s });
  // fit one run of points (ends fixed) with as few cubics as the tolerance allows
  function fitRun(d, tol, arm) {
    const n = d.length; if (n < 3) return [{ line: true, a: d[0], b: d[n - 1] }];
    // straight?
    let dev = 0; for (let i = 1; i < n - 1; i++) dev = Math.max(dev, BZ.segD(d[i], d[0], d[n - 1])[0]);
    if (dev <= tol * 0.45) return [{ line: true, a: d[0], b: d[n - 1] }];
    const cs = BZ.fitCubic(d, tol, null, null, arm);
    return cs.map(C => ({ C })); }
  function refit(p, o) { const tol = o.tol, step = o.step || 0.35;
    const { pts, cor } = flatSamples(p, step, o); const n = pts.length; if (n < 4) return p;
    const idx = []; for (let i = 0; i < n; i++) if (cor[i] === 1) idx.push(i);
    // extra corners: sharp turns the old tracer marked smooth (rare) - geometric check on a small arm
    const arm = o.arm || 2.2, degTh = o.corner || 48, th = degTh * Math.PI / 180, extra = [];
    if (!o.extraCorners) { return refitRuns(p, pts, idx, tol, arm); }
    const walk = (i, dir) => { let j = i, s = 0; for (;;) { const k = p.z ? (j + dir + n) % n : j + dir; if (k < 0 || k >= n || k === i) return -1; s += D(pts[j], pts[k]); j = k; if (s >= arm) return j; } };
    for (let i = 0; i < n; i++) { if (cor[i]) continue; const a = walk(i, -1), b = walk(i, 1); if (a < 0 || b < 0) continue;
      const v1 = [pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]], v2 = [pts[b][0] - pts[i][0], pts[b][1] - pts[i][1]], l1 = Math.hypot(...v1) || 1, l2 = Math.hypot(...v2) || 1;
      const an = Math.acos(clamp((v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2), -1, 1)); if (an >= th) extra.push([i, an]); }
    const taken = new Set(idx); extra.sort((x, y) => y[1] - x[1]);
    for (const [i] of extra) { let ok = true; for (const j of taken) { let dd = Math.abs(i - j); if (p.z) dd = Math.min(dd, n - dd); if (dd < arm / step * 1.5) { ok = false; break; } } if (ok) { taken.add(i); idx.push(i); } }
    return refitRuns(p, pts, idx, tol, arm); }
  function refitRuns(p, pts, idx, tol, arm) { const n = pts.length;
    idx.sort((a, b) => a - b);
    let runs = [];
    if (p.z) { if (!idx.length) { runs.push(pts.concat([pts[0]])); } else { for (let s = 0; s < idx.length; s++) { const a = idx[s], b = idx[(s + 1) % idx.length]; const r = []; let i = a; r.push(pts[a]); do { i = (i + 1) % n; r.push(pts[i]); } while (i !== b); runs.push(r); } } }
    else { const ii = [0].concat(idx.filter(i => i > 0 && i < n - 1), [n - 1]); for (let s = 0; s + 1 < ii.length; s++) runs.push(pts.slice(ii[s], ii[s + 1] + 1)); }
    const out = []; const start = runs.length ? runs[0][0] : pts[0]; out.push(node(start[0], start[1]));
    for (let r = 0; r < runs.length; r++) { const run = runs[r]; if (run.length < 2) continue;
      const pieces = fitRun(run, tol, Math.max(1.2, arm));
      pieces.forEach((pc, j) => { const last = out[out.length - 1]; const endPt = pc.line ? pc.b : pc.C[3];
        const closesLoop = p.z && r === runs.length - 1 && j === pieces.length - 1;
        if (pc.line) { last.o = null; if (closesLoop) { out[0].i = null; return; } out.push(node(endPt[0], endPt[1])); }
        else { last.o = pc.C[1].slice(); if (closesLoop) { out[0].i = pc.C[2].slice(); out[0].s = 1; return; } out.push(node(endPt[0], endPt[1], pc.C[2].slice(), null, j < pieces.length - 1 ? 1 : 0)); } });
      // corner at the end of this run
      if (!(p.z && r === runs.length - 1)) { const e = out[out.length - 1]; if (e) e.s = 0; }
    }
    if (out.length < 2) return p;
    const q = Object.assign({}, p, { n: out }); return q; }
  function refitAll(paths, o) { let before = 0, after = 0; const res = paths.map(p => { before += p.n.length; if (p.tx || p.n.length < 4) { after += p.n.length; return p; }
      CURU = o.u || 1; let q; try { q = refit(p, Object.assign({}, o, p.cut ? { tol: o.tol * 0.8 } : {})); } catch (e) { q = p; } after += q.n.length; return q; });
    return { paths: res, before, after }; }
  // ---------------- image helpers ----------------
  function rgbOf(img) { const N = img.w * img.h, r = new Float32Array(N), g = new Float32Array(N), b = new Float32Array(N), d = img.data;
    for (let i = 0; i < N; i++) { const a = d[i * 4 + 3] / 255; r[i] = d[i * 4] * a + 255 * (1 - a); g[i] = d[i * 4 + 1] * a + 255 * (1 - a); b[i] = d[i * 4 + 2] * a + 255 * (1 - a); } return { r, g, b }; }
  function shrink(img, maxDim) { const s = Math.min(1, maxDim / Math.max(img.w, img.h)); if (s >= 1) return img; const w = Math.max(1, Math.round(img.w * s)), h = Math.max(1, Math.round(img.h * s));
    const C = rgbOf(img), o = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) { const y0 = Math.floor(y / s), y1 = Math.min(img.h, Math.max(y0 + 1, Math.floor((y + 1) / s))); for (let x = 0; x < w; x++) { const x0 = Math.floor(x / s), x1 = Math.min(img.w, Math.max(x0 + 1, Math.floor((x + 1) / s))); let r = 0, g = 0, b = 0, c = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = yy * img.w + xx; r += C.r[i]; g += C.g[i]; b += C.b[i]; c++; } const j = (y * w + x) * 4; o[j] = r / c; o[j + 1] = g / c; o[j + 2] = b / c; o[j + 3] = 255; } }
    return { data: o, w, h }; }
  // what kind of picture? -> {kind: 'line'|'colour'|'photo', ...}
  function detect(img0) { const img = shrink(img0, 700), w = img.w, h = img.h, N = w * h, C = rgbOf(img);
    const lum = new Float32Array(N), sat = new Float32Array(N); for (let i = 0; i < N; i++) { lum[i] = (C.r[i] * 0.299 + C.g[i] * 0.587 + C.b[i] * 0.114); const mx = Math.max(C.r[i], C.g[i], C.b[i]), mn = Math.min(C.r[i], C.g[i], C.b[i]); sat[i] = mx > 1 ? (mx - mn) / mx : 0; }
    // background = median of the border
    const br = [], bgc = [], bb = []; for (let x = 0; x < w; x++) { for (const y of [0, h - 1]) { const i = y * w + x; br.push(C.r[i]); bgc.push(C.g[i]); bb.push(C.b[i]); } } for (let y = 1; y < h - 1; y++) { for (const x of [0, w - 1]) { const i = y * w + x; br.push(C.r[i]); bgc.push(C.g[i]); bb.push(C.b[i]); } }
    const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; }; const BG = [med(br), med(bgc), med(bb)];
    let fg = 0, col = 0, mid = 0; const hist = new Map();
    for (let i = 0; i < N; i++) { const dd = Math.hypot(C.r[i] - BG[0], C.g[i] - BG[1], C.b[i] - BG[2]); const isFg = dd > 60; if (isFg) { fg++; if (sat[i] > 0.25) col++;
        const code = ((C.r[i] / 32) | 0) * 64 + ((C.g[i] / 32) | 0) * 8 + ((C.b[i] / 32) | 0); hist.set(code, (hist.get(code) || 0) + 1); }
      if (sat[i] < 0.25 && lum[i] > 0.15 * 255 && lum[i] < 0.85 * 255) mid++; }
    let ncol = 0; for (const v of hist.values()) if (v > 0.01 * Math.max(1, fg)) ncol++;
    const colFrac = fg ? col / fg : 0, midFrac = mid / N;
    // distinct colours overall (for pictures whose background is coloured, e.g. a sticker on a coloured card)
    const all = new Map(); for (let i = 0; i < N; i++) { const code = ((C.r[i] / 24) | 0) * 121 + ((C.g[i] / 24) | 0) * 11 + ((C.b[i] / 24) | 0); all.set(code, (all.get(code) || 0) + 1); }
    let nall = 0, top = [...all.values()].sort((a, b) => b - a); let acc = 0; for (const v of top) { acc += v; nall++; if (acc > 0.97 * N) break; }
    let coloured = 0; for (let i = 0; i < N; i++) if (sat[i] > 0.25) coloured++;
    const colourAny = coloured / N > 0.04;
    let kind;
    if (!colourAny) kind = midFrac > 0.45 ? 'photo' : 'line';
    else if (nall <= 14 && midFrac < 0.35) kind = 'colour';
    else if (colFrac > 0.15 && ncol <= 10 && midFrac < 0.4) kind = 'colour';
    else kind = 'photo';
    return { kind, colFrac, ncol, nall, midFrac, colourAny }; }
  // ---------------- edge-preserving upscale ----------------
  // enlarged with a smooth (cubic) scale, then a few steps that pull pixels towards the side of the edge they belong to,
  // so edges get crisp and stay in place, while flat areas stay clean (no stair steps, no ringing).
  function upscaleRGB(img, u, o0) { const w = img.w, h = img.h, W = w * u, H = h * u, C = rgbOf(img);
    const up = c => cubicUpRGB(c, w, h, u); const R = [up(C.r), up(C.g), up(C.b)];
    pmSmooth(R, W, H, 2 * u, 40);
    // hard stair-stepped (aliased) or JPEG-blocky edges: soften by about half a source pixel first, so the steps become a smooth ramp
    if (o0 && o0.aliased) gaussRGB(R, W, H, 0.55 * u);
    return R; }
  function cubicUpRGB(g, w, h, u) { const W = w * u, H = h * u, wt = t => [-0.5 * t * t * t + t * t - 0.5 * t, 1.5 * t * t * t - 2.5 * t * t + 1, -1.5 * t * t * t + 2 * t * t + 0.5 * t, 0.5 * t * t * t - 0.5 * t * t];
    const mk = (Nn, n) => { const idx = new Int32Array(Nn * 4), wg = new Float32Array(Nn * 4); for (let X = 0; X < Nn; X++) { const s = (X + 0.5) / u - 0.5, i0 = Math.floor(s), c = wt(s - i0); for (let k = 0; k < 4; k++) { idx[X * 4 + k] = clamp(i0 - 1 + k, 0, n - 1); wg[X * 4 + k] = c[k]; } } return { idx, wg }; };
    const mx = mk(W, w), my = mk(H, h), tmp = new Float32Array(W * h), out = new Float32Array(W * H);
    for (let y = 0; y < h; y++) { const row = y * w; for (let X = 0; X < W; X++) { const b = X * 4; tmp[y * W + X] = g[row + mx.idx[b]] * mx.wg[b] + g[row + mx.idx[b + 1]] * mx.wg[b + 1] + g[row + mx.idx[b + 2]] * mx.wg[b + 2] + g[row + mx.idx[b + 3]] * mx.wg[b + 3]; } }
    for (let Y = 0; Y < H; Y++) { const b = Y * 4, r0 = my.idx[b] * W, r1 = my.idx[b + 1] * W, r2 = my.idx[b + 2] * W, r3 = my.idx[b + 3] * W, c0 = my.wg[b], c1 = my.wg[b + 1], c2 = my.wg[b + 2], c3 = my.wg[b + 3];
      for (let X = 0; X < W; X++) out[Y * W + X] = tmp[r0 + X] * c0 + tmp[r1 + X] * c1 + tmp[r2 + X] * c2 + tmp[r3 + X] * c3; }
    for (let i = 0; i < out.length; i++) out[i] = clamp(out[i], 0, 255); return out; }
  // edge-directed smoothing (Perona-Malik): smooth along edges, not across them, so jagged stair edges relax into straight/curved
  // edges while corners stay. Colours move together, guided by brightness.
  function pmSmooth(R, W, H, iters, K) { for (let it = 0; it < iters; it++) { const [r, g, b] = R, L = new Float32Array(W * H);
      for (let i = 0; i < L.length; i++) L[i] = 0.299 * r[i] + 0.587 * g[i] + 0.114 * b[i];
      const d = [new Float32Array(L.length), new Float32Array(L.length), new Float32Array(L.length)];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, li = L[i];
        for (const j of [i - 1, i + 1, i - W, i + W]) { const dl = L[j] - li, c = 1 / (1 + (dl * dl) / (K * K)) * 0.24; if (c < 0.01) continue;
          for (let k = 0; k < 3; k++) d[k][i] += c * (R[k][j] - R[k][i]); } }
      for (let k = 0; k < 3; k++) for (let i = 0; i < L.length; i++) R[k][i] = clamp(R[k][i] + d[k][i], 0, 255); } }
  function gaussRGB(R, W, H, sgm) { const r = Math.ceil(sgm * 3), k = new Float32Array(2 * r + 1); let ks = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sgm * sgm)); k[i + r] = v; ks += v; } for (let i = 0; i < k.length; i++) k[i] /= ks;
    for (let c = 0; c < 3; c++) { const g = R[c], t = new Float32Array(W * H), o = new Float32Array(W * H);
      for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) { let s = 0;
          if (x >= r && x < W - r) { for (let i = -r; i <= r; i++) s += g[row + x + i] * k[i + r]; } else { for (let i = -r; i <= r; i++) s += g[row + clamp(x + i, 0, W - 1)] * k[i + r]; } t[row + x] = s; } }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0;
          if (y >= r && y < H - r) { for (let i = -r; i <= r; i++) s += t[(y + i) * W + x] * k[i + r]; } else { for (let i = -r; i <= r; i++) s += t[clamp(y + i, 0, H - 1) * W + x] * k[i + r]; } o[y * W + x] = s; } R[c] = o; } }
  // aliased = the ink/paper changes happen in one hard step (no grey pixels along the edges)
  function isAliased(img) { const C = rgbOf(img), w = img.w, h = img.h, N = w * h, L = new Float32Array(N); for (let i = 0; i < N; i++) L[i] = (0.299 * C.r[i] + 0.587 * C.g[i] + 0.114 * C.b[i]) / 255;
    const H = new Uint32Array(256); for (let i = 0; i < N; i++) H[Math.min(255, L[i] * 255 | 0)]++;
    const pct = q => { let acc = 0; for (let k = 0; k < 256; k++) { acc += H[k]; if (acc >= q * N) return k / 255; } return 1; }; const lo = pct(0.02), hi = pct(0.98); if (hi - lo < 0.2) return false;
    let edge = 0, soft = 0; const a = lo + 0.15 * (hi - lo), b = hi - 0.15 * (hi - lo);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let mn = L[i], mx = L[i];
      if (x + 1 < w) { mn = Math.min(mn, L[i + 1]); mx = Math.max(mx, L[i + 1]); } if (y + 1 < h) { mn = Math.min(mn, L[i + w]); mx = Math.max(mx, L[i + w]); }
      if (mx - mn < 0.2 * (hi - lo)) continue; edge++;
      // a soft edge has a neighbour pixel in between
      let m = false; for (const j of [i, i + 1, i + w]) if (j < N && L[j] > a && L[j] < b) m = true; if (m) soft++; }
    return edge > 20 && soft / edge < 0.35; }
  function toImg(R, W, H) { const o = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { o[i * 4] = Math.round(R[0][i]); o[i * 4 + 1] = Math.round(R[1][i]); o[i * 4 + 2] = Math.round(R[2][i]); o[i * 4 + 3] = 255; } return { data: o, w: W, h: H }; }
  function scalePaths(paths, s) { for (const p of paths) for (const nd of p.n) { nd.x *= s; nd.y *= s; if (nd.i) nd.i = [nd.i[0] * s, nd.i[1] * s]; if (nd.o) nd.o = [nd.o[0] * s, nd.o[1] * s]; } }
  // ---------------- colour illustration ----------------
  function lab(r, g, b) { const f = c => { c /= 255; return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92; }; r = f(r); g = f(g); b = f(b);
    let X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const q = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; X = q(X); Y = q(Y); Z = q(Z); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; }
  function kmeans(px, K, iters) { // px: array of [L,a,b]; kmeans++ init
    const n = px.length, C = [px[(Math.random() * n) | 0].slice()];
    const dmin = new Float64Array(n).fill(Infinity);
    while (C.length < K) { let sum = 0; const c = C[C.length - 1]; for (let i = 0; i < n; i++) { const d = (px[i][0] - c[0]) ** 2 + (px[i][1] - c[1]) ** 2 + (px[i][2] - c[2]) ** 2; if (d < dmin[i]) dmin[i] = d; sum += dmin[i]; }
      let t = Math.random() * sum, j = 0; while (j < n - 1 && t > dmin[j]) { t -= dmin[j]; j++; } C.push(px[j].slice()); }
    const as = new Int32Array(n);
    for (let it = 0; it < iters; it++) { const S = C.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { let bj = 0, bd = Infinity; for (let j = 0; j < C.length; j++) { const c = C[j], d = (px[i][0] - c[0]) ** 2 + (px[i][1] - c[1]) ** 2 + (px[i][2] - c[2]) ** 2; if (d < bd) { bd = d; bj = j; } } as[i] = bj; S[bj][0] += px[i][0]; S[bj][1] += px[i][1]; S[bj][2] += px[i][2]; S[bj][3]++; }
      for (let j = 0; j < C.length; j++) if (S[j][3]) C[j] = [S[j][0] / S[j][3], S[j][1] / S[j][3], S[j][2] / S[j][3]]; }
    return { C, as }; }
  // ---------------- main ----------------
  function smart(img, opts) { if (typeof TN !== 'undefined' && TN.active(opts)) { const det0 = detect(img); const want0 = opts.kind === 'photo' ? 'photo' : opts.smartKind && opts.smartKind !== 'auto' ? opts.smartKind : det0.kind; const q = want0 === 'photo' ? { img, opts } : TN.prep(img, opts, want0 === 'line'); img = q.img; opts = Object.assign({}, q.opts, { smartKind: want0 }); opts.tunedDetected = det0.kind; } // v5.20 Threshold / Smoothing
    const t0 = Date.now(), info = { }; const det = detect(img); const want = opts.kind === 'photo' ? 'photo' : opts.smartKind && opts.smartKind !== 'auto' ? opts.smartKind : det.kind;
    info.detected = opts.tunedDetected || det.kind; info.kind = want; const big = Math.max(img.w, img.h);
    let src = img, u = 1;
    if (big < 1000 && want !== 'photo') { u = big < 300 ? 4 : big < 520 ? 3 : 2; while (u > 1 && img.w * img.h * u * u > 6e6) u--; }
    if (opts.areaUp && want !== 'photo') { u = opts.areaUp; while (u > 1 && img.w * img.h * u * u > 9e6) u--; } // v5.19 detail area: enlarge the crop more
    if (u > 1) { src = toImg(upscaleRGB(img, u, { aliased: isAliased(img) }), img.w * u, img.h * u); info.up = u; info.from = [img.w, img.h]; }
    let r;
    if (want === 'colour' || (want === 'photo' && opts.poster)) { r = colourTrace(src, opts, want === 'photo'); r.engine = 'smart'; }
    else if (want === 'photo') { r = T.photo(src, opts.photo || {}); r.engine = 'smart'; r.photoTrace = true; }
    else { r = T.sharpArt(src, opts); r.engine = 'smart';
      const tolUp = u * clamp(0.36 * Math.sqrt(Math.max(1, Math.max(img.w, img.h) / 1000)), 0.32, 0.6); // source px, times the enlargement
      const f = refitAll(r.paths, { tol: (opts.areaUp ? tolUp * 0.6 : tolUp) * (opts.smoothK || 1), arm: 2.2 * u, corner: 50, u }); info.nodesBefore = f.before; r.paths = f.paths; info.tol = tolUp; }
    if (u > 1) { scalePaths(r.paths, 1 / u); if (r.lw) r.lw /= u; if (r.lwThin) r.lwThin /= u; }
    r.w = img.w; r.h = img.h; r.nodes = BZ.countNodes(r.paths); r.smart = info; r.ms = Date.now() - t0; return r; }
  // ---------------- colour illustration: shared-edge planar map ----------------
  function labelColours(R, W, H, K, poster) { const N = W * H, px = [], st = Math.max(1, Math.floor(Math.sqrt(N / 40000)));
    const Ls = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const c = lab(R[0][i], R[1][i], R[2][i]); Ls[i * 3] = c[0]; Ls[i * 3 + 1] = c[1]; Ls[i * 3 + 2] = c[2]; }
    for (let y = 0; y < H; y += st) for (let x = 0; x < W; x += st) { const i = y * W + x; px.push([Ls[i * 3], Ls[i * 3 + 1], Ls[i * 3 + 2]]); }
    let seed = 12345; const rnd = Math.random; Math.random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    let C; try { C = kmeans(px, K, 25).C; } finally { Math.random = rnd; }
    // merge centres that are almost the same colour
    let merged = true; while (merged && C.length > 2) { merged = false; outer: for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const d = Math.hypot(C[i][0] - C[j][0], C[i][1] - C[j][1], C[i][2] - C[j][2]); if (d < (poster ? 6 : 9)) { C.splice(j, 1); merged = true; break outer; } } }
    const lab_ = new Int16Array(N);
    for (let i = 0; i < N; i++) { let bj = 0, bd = Infinity; for (let j = 0; j < C.length; j++) { const d = (Ls[i * 3] - C[j][0]) ** 2 + (Ls[i * 3 + 1] - C[j][1]) ** 2 + (Ls[i * 3 + 2] - C[j][2]) ** 2; if (d < bd) { bd = d; bj = j; } } lab_[i] = bj; }
    // colours back to RGB (average of members)
    const sum = C.map(() => [0, 0, 0, 0]); for (let i = 0; i < N; i++) { const s = sum[lab_[i]]; s[0] += R[0][i]; s[1] += R[1][i]; s[2] += R[2][i]; s[3]++; }
    const rgb = sum.map(s => s[3] ? [Math.round(s[0] / s[3]), Math.round(s[1] / s[3]), Math.round(s[2] / s[3])] : [0, 0, 0]);
    return { lab: lab_, K: C.length, rgb, area: sum.map(s => s[3]) }; }
  // majority filter on labels (3x3) removes speckles and single-pixel jaggies
  function majority(Lb, W, H, passes) { for (let p = 0; p < passes; p++) { const o = Lb.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, cnt = new Map(); let best = Lb[i], bc = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = Lb[i + dy * W + dx], c = (cnt.get(v) || 0) + 1; cnt.set(v, c); if (c > bc) { bc = c; best = v; } }
        if (bc >= 5) o[i] = best; } Lb.set(o); } }
  // small regions join the neighbour they share the longest border with
  function despeckle(Lb, W, H, minA) { const N = W * H, comp = new Int32Array(N).fill(-1), st = new Int32Array(N); let nc = 0; const info = [];
    for (let s = 0; s < N; s++) { if (comp[s] >= 0) continue; const id = nc++, v = Lb[s]; let sp = 0, area = 0; st[sp++] = s; comp[s] = id; const cells = [];
      while (sp) { const p = st[--sp]; cells.push(p); area++; const x = p % W; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) { if (q < 0 || q >= N || comp[q] >= 0 || Lb[q] !== v) continue; comp[q] = id; st[sp++] = q; } }
      info.push({ v, area, cells }); }
    const order = info.map((c, i) => i).filter(i => info[i].area < minA).sort((a, b) => info[a].area - info[b].area);
    for (const id of order) { const c = info[id]; if (c.area >= minA) continue; const cnt = new Map();
      for (const p of c.cells) { const x = p % W; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) { if (q < 0 || q >= N) continue; const o = comp[q]; if (o !== id) cnt.set(o, (cnt.get(o) || 0) + 1); } }
      let bo = -1, bc = 0; for (const [o, k] of cnt) if (k > bc) { bc = k; bo = o; } if (bo < 0) continue;
      const nv = info[bo].v; for (const p of c.cells) { Lb[p] = nv; comp[p] = bo; } info[bo].cells = info[bo].cells.concat(c.cells); info[bo].area += c.area; c.area = 0; }
    return nc; }
  function colourTrace(img, opts, poster) { const t0 = Date.now(), W = img.w, H = img.h, N = W * H, R0 = rgbOf(img), R = [R0.r, R0.g, R0.b];
    const K = clamp(Math.round(+opts.colours || (poster ? 5 : 6)), 2, 8);
    pmSmooth(R, W, H, 3, 30);
    const LC = labelColours(R, W, H, K, poster), Lb = LC.lab;
    majority(Lb, W, H, 2);
    const u = Math.max(W, H) / 1000; despeckle(Lb, W, H, Math.max(12, Math.round(30 * u * u)));
    // background = the label most common around the border
    const bc = new Array(LC.K).fill(0); for (let x = 0; x < W; x++) { bc[Lb[x]]++; bc[Lb[(H - 1) * W + x]]++; } for (let y = 0; y < H; y++) { bc[Lb[y * W]]++; bc[Lb[y * W + W - 1]]++; }
    let bg = 0; for (let j = 1; j < LC.K; j++) if (bc[j] > bc[bg]) bg = j;
    // crack edges between neighbouring pixels of different labels; outside the picture counts as background
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? bg : Lb[y * W + x];
    const VW = W + 1, edges = []; // edges: {a, b, l, r} vertex ids, labels on each side
    const vid = (x, y) => y * VW + x;
    for (let y = 0; y <= H; y++) for (let x = 0; x < W; x++) { const A = at(x, y - 1), B = at(x, y); if (A !== B) edges.push([vid(x, y), vid(x + 1, y), A, B]); }
    for (let y = 0; y < H; y++) for (let x = 0; x <= W; x++) { const A = at(x - 1, y), B = at(x, y); if (A !== B) edges.push([vid(x, y), vid(x, y + 1), A, B]); }
    const adj = new Map(); edges.forEach((e, i) => { for (const v of [e[0], e[1]]) { if (!adj.has(v)) adj.set(v, []); adj.get(v).push(i); } });
    const used = new Uint8Array(edges.length), chains = [];
    const isNode = v => { const a = adj.get(v); if (a.length !== 2) return true; const e1 = edges[a[0]], e2 = edges[a[1]]; const s1 = [e1[2], e1[3]].sort().join(), s2 = [e2[2], e2[3]].sort().join(); return s1 !== s2; };
    const vpt = v => [v % VW, (v / VW) | 0];
    const walk = (ei, v0) => { const pts = [vpt(v0)]; let e = ei, v = v0; const E0 = edges[ei];
      for (;;) { used[e] = 1; const E = edges[e]; v = E[0] === v ? E[1] : E[0]; pts.push(vpt(v)); if (v === v0 || isNode(v)) break; const nx = adj.get(v).find(j => j !== e && !used[j]); if (nx == null) break; e = nx; }
      return pts; };
    for (const [v, a] of adj) { if (!isNode(v)) continue; for (const ei of a) if (!used[ei]) { const pts = walk(ei, v); const E = edges[ei]; chains.push({ pts, A: E[2], B: E[3], closed: false }); } }
    for (let ei = 0; ei < edges.length; ei++) if (!used[ei]) { const pts = walk(ei, edges[ei][0]); chains.push({ pts, A: edges[ei][2], B: edges[ei][3], closed: true }); }
    // fit each chain once (so both sides share exactly the same curve)
    const tol = 1.1 * Math.max(1, Math.max(W, H) / 1200), paths = [], lum = LC.rgb.map(c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]);
    for (const ch of chains) { if (ch.pts.length < 2) continue; let pts = ch.pts;
      // smooth the staircase a little, ends (junctions) fixed
      pts = smoothChain(pts, ch.closed);
      let p;
      if (ch.closed) p = BZ.fromPolyline(pts, { closed: true, tol, lineTol: tol, arm: 3, corner: 60, smooth: 0 });
      else p = BZ.fromPolyline(pts, { closed: false, tol, lineTol: tol, arm: 3, corner: 60, smooth: 0 });
      if (!p || p.n.length < 2) continue;
      if (ch.closed && p.n.length > 2 && Math.abs(p.n[0].x - p.n[p.n.length - 1].x) < 1e-9 && Math.abs(p.n[0].y - p.n[p.n.length - 1].y) < 1e-9) { p.n.pop(); p.z = true; }
      try { p = refit(p, { tol: tol * 1.1, arm: 2.5, cornerDeg: 42 }); } catch (e) { /* keep */ }
      // owner: the non-background side; otherwise the darker colour
      let own; if (ch.A === bg) own = ch.B; else if (ch.B === bg) own = ch.A; else own = lum[ch.A] <= lum[ch.B] ? ch.A : ch.B;
      p.cl = own; p.cb = [ch.A, ch.B]; paths.push(p); }
    // layers: one per colour that owns lines (background never a layer)
    const hex = c => '#' + c.map(v => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('');
    const owners = [...new Set(paths.map(p => p.cl))].sort((a, b) => LC.area[b] - LC.area[a]);
    const layers = owners.map((c, i) => ({ id: 'C' + (i + 1), name: colourName(LC.rgb[c]) + (i ? '' : ''), col: hex(LC.rgb[c]), hide: 0, lock: 0, k: c }));
    for (const p of paths) { const l = layers.find(x => x.k === p.cl); p.ly = l.id; p.col = l.col; delete p.cl; }
    layers.forEach(l => delete l.k);
    // give duplicate colour names a number
    const seen = {}; for (const l of layers) { seen[l.name] = (seen[l.name] || 0) + 1; } const cnt = {}; for (const l of layers) if (seen[l.name] > 1) { cnt[l.name] = (cnt[l.name] || 0) + 1; l.name += ' ' + cnt[l.name]; }
    return { paths, lw: 1.5, layers, bg: hex(LC.rgb[bg]), nColours: LC.K, colour: true, mode: 'colour', parts: 1, ms: Date.now() - t0, gaps: 0, solids: 0 }; }
  function smoothChain(pts, closed) { const n = pts.length; if (n < 5) return pts; const o = pts.map(q => q.slice());
    for (let it = 0; it < 3; it++) { const s = o.map(q => q.slice()); for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue; const a = s[(i - 1 + n) % n], b = s[i], c = s[(i + 1) % n];
        o[i] = [b[0] * 0.5 + (a[0] + c[0]) * 0.25, b[1] * 0.5 + (a[1] + c[1]) * 0.25]; } } return o; }
  function colourName(c) { const [L, A, B] = lab(c[0], c[1], c[2]), ch = Math.hypot(A, B); if (ch < 12) return L < 25 ? 'Black' : L > 85 ? 'White' : L > 55 ? 'Light grey' : 'Grey';
    let h = Math.atan2(B, A) * 180 / Math.PI; if (h < 0) h += 360;
    const nm = h < 20 ? 'Pink' : h < 45 ? 'Red' : h < 75 ? 'Orange' : h < 100 ? 'Yellow' : h < 160 ? 'Green' : h < 200 ? 'Teal' : h < 265 ? 'Blue' : h < 320 ? 'Purple' : 'Pink';
    return (L < 30 ? 'Dark ' : L > 80 ? 'Light ' : '') + nm.toLowerCase().replace(/^./, s => s.toUpperCase()); }
  return { smart, detect, refit, refitAll, upscaleRGB };
})();
