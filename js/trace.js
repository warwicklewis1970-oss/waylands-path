// Waylands Path v5.6 - line-drawing tracer (own code, no libraries). Line drawings only (AI line art, logos, colouring-page style).
// v5.6: trace the ink as sub-pixel contours (marching squares + tight corner-preserving Bezier fit), not a thinned centre-line.
// Pictures are enlarged first so star tips, rings and faces stay sharp. Both edges of a thick stroke are kept. The grey cut
// follows the real outer outline. Photo tracing is unchanged.
'use strict';
const T = (() => {
  const VERSION = 3.3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function grey(rgba, w, h) { const g = new Float32Array(w * h);
    for (let i = 0, p = 0; i < g.length; i++, p += 4) { const a = rgba[p + 3] / 255; // transparent = white (never burns)
      const v = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255; g[i] = v * a + (1 - a); }
    return g; }
  function percentile(g, q) { const H = new Uint32Array(256); for (const v of g) H[Math.max(0, Math.min(255, v * 255 | 0))]++;
    let s = 0, t = q * g.length; for (let i = 0; i < 256; i++) { s += H[i]; if (s >= t) return i / 255; } return 1; }
  function autoContrast(g) { const lo = percentile(g, 0.01), hi = percentile(g, 0.99), r = Math.max(0.05, hi - lo), o = new Float32Array(g.length);
    for (let i = 0; i < g.length; i++) o[i] = Math.max(0, Math.min(1, (g[i] - lo) / r)); return o; }
  function otsu(g) { const H = new Float64Array(256); for (const v of g) H[Math.max(0, Math.min(255, v * 255 | 0))]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i]; let sB = 0, wB = 0, best = 0, th = 128;
    for (let i = 0; i < 256; i++) { wB += H[i]; if (!wB) continue; const wF = g.length - wB; if (!wF) break; sB += i * H[i];
      const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = i; } }
    return (th + 0.5) / 255; }
  function blur(g, w, h, s) { if (s < 0.3) return g.slice(); const r = Math.ceil(s * 3), k = new Float32Array(2 * r + 1); let ks = 0;
    for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-i * i / (2 * s * s)); ks += k[i + r]; } for (let i = 0; i < k.length; i++) k[i] /= ks;
    const t = new Float32Array(w * h), o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let i = -r; i <= r; i++) { const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i; a += g[y * w + xx] * k[i + r]; } t[y * w + x] = a; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let i = -r; i <= r; i++) { const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i; a += t[yy * w + x] * k[i + r]; } o[y * w + x] = a; }
    return o; }
  // paper lighting: estimate the paper brightness everywhere (blocks -> fill strokes -> smooth fit for blocks covered by ink), divide it out
  function paperBg(g, w, h) { const B = Math.max(8, Math.round(Math.max(w, h) / 60)), gw = Math.ceil(w / B), gh = Math.ceil(h / B), m = new Float32Array(gw * gh);
    for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) { const H = new Uint32Array(64); let n = 0;
      for (let y = by * B; y < Math.min(h, by * B + B); y++) for (let x = bx * B; x < Math.min(w, bx * B + B); x++) { H[Math.min(63, g[y * w + x] * 64 | 0)]++; n++; }
      let s = 0, k = 63; for (; k > 0; k--) { s += H[k]; if (s >= n * 0.1) break; } m[by * gw + bx] = (k + 0.5) / 64; } // 90th percentile = the paper
    const filt = (a, r, mx) => { const o = new Float32Array(a.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let v = mx ? 0 : 1;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const q = a[yy * gw + xx]; v = mx ? Math.max(v, q) : Math.min(v, q); } o[y * gw + x] = v; } return o; };
    let c = filt(filt(m, 1, true), 1, false);
    // least-squares cubic surface through the paper blocks (upper envelope), used where a block is covered by a big dark shape
    const terms = (x, y) => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y], nt = 10; let keep = new Uint8Array(c.length).fill(1), fit = null;
    for (let it = 0; it < 5; it++) { const A = Array.from({ length: nt }, () => new Float64Array(nt + 1));
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (!keep[i]) continue; const t = terms(x / gw - 0.5, y / gh - 0.5);
        for (let a = 0; a < nt; a++) { for (let b = 0; b < nt; b++) A[a][b] += t[a] * t[b]; A[a][nt] += t[a] * c[i]; } }
      for (let a = 0; a < nt; a++) A[a][a] += 1e-6;
      for (let col = 0; col < nt; col++) { let pr = col; for (let r = col + 1; r < nt; r++) if (Math.abs(A[r][col]) > Math.abs(A[pr][col])) pr = r; [A[col], A[pr]] = [A[pr], A[col]];
        const pv = A[col][col] || 1e-12; for (let r = 0; r < nt; r++) { if (r === col) continue; const f = A[r][col] / pv; for (let k = col; k <= nt; k++) A[r][k] -= f * A[col][k]; } }
      const co = A.map((r, i) => r[nt] / (r[i] || 1e-12)); fit = (x, y) => terms(x / gw - 0.5, y / gh - 0.5).reduce((s2, t, i) => s2 + t * co[i], 0);
      let kept = 0; for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x, f = fit(x, y); keep[i] = c[i] >= f - 0.05 - (it < 2 ? 0.1 : 0) ? 1 : 0; kept += keep[i]; } if (kept < 10) break; }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x, f = fit(x, y); if (c[i] < f * 0.8) c[i] = Math.min(1, Math.max(c[i], f)); }
    c = blur(c, gw, gh, 0.8); const bg = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / B - 0.5)), y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) { const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / B - 0.5)), x0 = fx | 0, x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
        bg[y * w + x] = (c[y0 * gw + x0] * (1 - tx) + c[y0 * gw + x1] * tx) * (1 - ty) + (c[y1 * gw + x0] * (1 - tx) + c[y1 * gw + x1] * tx) * ty; } }
    return bg; }
  // light paper: divide out the lighting, then anything fainter than the "remove faint lines" level is paper
  function flattenPaper(g, w, h, faint) { const bg = paperBg(g, w, h), o = new Float32Array(w * h), thr = 0.06 + 0.04 * clamp(faint, 0, 10);
    for (let i = 0; i < o.length; i++) { const v = Math.min(1, g[i] / Math.max(0.04, bg[i])); o[i] = 1 - v < thr ? 1 : v; } return o; }
  // colour photo of paper: white-balance each channel against its own paper brightness, then keep the brightest -
  // blue / red ruled lines and margins nearly vanish even under warm lamp light; black or grey pen and pencil stay dark
  function flattenPaperRGB(rgba, w, h, faint) { const N = w * h, out = new Float32Array(N), ch = new Float32Array(N), thr = 0.06 + 0.04 * clamp(faint, 0, 10);
    for (let c = 0; c < 3; c++) { for (let i = 0, p = 0; i < N; i++, p += 4) { const a = rgba[p + 3] / 255; ch[i] = rgba[p + c] / 255 * a + (1 - a); }
      const bg = paperBg(ch, w, h); for (let i = 0; i < N; i++) { const v = Math.min(1, ch[i] / Math.max(0.04, bg[i])); if (!c || v > out[i]) out[i] = v; } }
    for (let i = 0; i < N; i++) if (1 - out[i] < thr) out[i] = 1; return out; }
  // which border sides are mostly dark
  function sidesDark(dark, w, h) { const f = [0, 0, 0, 0]; for (let x = 0; x < w; x++) { f[0] += dark[x]; f[1] += dark[(h - 1) * w + x]; } for (let y = 0; y < h; y++) { f[2] += dark[y * w]; f[3] += dark[y * w + w - 1]; }
    return [f[0] / w, f[1] / w, f[2] / h, f[3] / h]; }
  // share of mid-tones: photos have lots, line drawings / logos have few
  function removeSpecks(m, w, h, minArea) { if (minArea < 1) return 0; const seen = new Uint8Array(w * h), st = new Int32Array(w * h); let removed = 0;
    for (let i = 0; i < m.length; i++) { if (!m[i] || seen[i]) continue; let n = 0, top = 0; st[top++] = i; seen[i] = 1; const comp = [];
      while (top) { const p = st[--top]; comp.push(p); n++; const x = p % w, y = (p / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx; if (m[q] && !seen[q]) { seen[q] = 1; st[top++] = q; } } }
      if (n < minArea) { for (const p of comp) m[p] = 0; removed++; } }
    return removed; }
  // fill enclosed background holes smaller than maxArea (stops tiny pin-holes turning into tiny loops)
  function fillSmallHoles(m, w, h, maxArea) { const seen = new Uint8Array(w * h), st = new Int32Array(w * h);
    for (let i = 0; i < m.length; i++) { if (m[i] || seen[i]) continue; let top = 0, edge = false; st[top++] = i; seen[i] = 1; const comp = [];
      while (top) { const p = st[--top]; comp.push(p); const x = p % w, y = (p / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) edge = true;
        for (const q of [p - 1, p + 1, p - w, p + w]) { if (q < 0 || q >= m.length || (q === p - 1 && !x) || (q === p + 1 && x === w - 1)) continue; if (!m[q] && !seen[q]) { seen[q] = 1; st[top++] = q; } } }
      if (!edge && comp.length <= maxArea) for (const p of comp) m[p] = 1; } }
  // Solid dots (pupils, a nose, full stops) would thin down to nothing, so they are taken out and kept as small outlines instead.
  function thin(m, w, h) { // Zhang-Suen; border pixels cleared first
    for (let x = 0; x < w; x++) { m[x] = 0; m[(h - 1) * w + x] = 0; } for (let y = 0; y < h; y++) { m[y * w] = 0; m[y * w + w - 1] = 0; }
    const del = []; let changed = true;
    while (changed) { changed = false;
      for (let pass = 0; pass < 2; pass++) { del.length = 0;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!m[i]) continue;
          const p2 = m[i - w], p3 = m[i - w + 1], p4 = m[i + 1], p5 = m[i + w + 1], p6 = m[i + w], p7 = m[i + w - 1], p8 = m[i - 1], p9 = m[i - w - 1];
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
          const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2); if (A !== 1) continue;
          if (pass === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue; del.push(i); }
        if (del.length) { changed = true; for (const i of del) m[i] = 0; } } }
    // remove staircase corner pixels so diagonal lines don't look like junctions
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!m[i]) continue;
      const N = m[i - w], E = m[i + 1], S = m[i + w], W = m[i - 1], NE = m[i - w + 1], SE = m[i + w + 1], SW = m[i + w - 1], NW = m[i - w - 1];
      if ((N && E && !S && !W && !SW) || (E && S && !N && !W && !NW) || (S && W && !N && !E && !NE) || (W && N && !S && !E && !SE)) m[i] = 0; }
    return m; }
  const NB = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]; // 4-neighbours first
  function contoursIso(f, w, h, level) { const W = w + 2, H = h + 2, v = new Float32Array(W * H).fill(level + 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[(y + 1) * W + x + 1] = f[y * w + x];
    const nbA = new Int32Array(W * H * 2).fill(-1), nbB = new Int32Array(W * H * 2).fill(-1);
    const link = (a, c) => { if (nbA[a] < 0) nbA[a] = c; else nbB[a] = c; if (nbA[c] < 0) nbA[c] = a; else nbB[c] = a; };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x, a = v[i], b = v[i + 1], c2 = v[i + W + 1], d = v[i + W];
      const c = (a < level) * 8 + (b < level) * 4 + (c2 < level) * 2 + (d < level); if (!c || c === 15) continue;
      const T_ = 2 * i, B_ = 2 * (i + W), L_ = 2 * i + 1, R_ = 2 * (i + 1) + 1, mid = (a + b + c2 + d) / 4 < level;
      switch (c) { case 1: case 14: link(L_, B_); break; case 2: case 13: link(B_, R_); break; case 3: case 12: link(L_, R_); break;
        case 4: case 11: link(T_, R_); break; case 6: case 9: link(T_, B_); break; case 7: case 8: link(L_, T_); break;
        case 5: if (mid) { link(L_, T_); link(B_, R_); } else { link(L_, B_); link(T_, R_); } break;
        case 10: if (mid) { link(T_, R_); link(L_, B_); } else { link(L_, T_); link(B_, R_); } break; } }
    const pt = k => { const e = k >> 1, x = e % W, y = (e / W) | 0, a = v[e];
      if (k & 1) { const b = v[e + W], t = b === a ? 0.5 : Math.max(0, Math.min(1, (level - a) / (b - a))); return [x - 0.5, y - 0.5 + t]; }
      const b = v[e + 1], t = b === a ? 0.5 : Math.max(0, Math.min(1, (level - a) / (b - a))); return [x - 0.5 + t, y - 0.5]; };
    const seen = new Uint8Array(W * H * 2), loops = [];
    for (let k = 0; k < nbA.length; k++) { if (nbA[k] < 0 || seen[k]) continue; const loop = []; let prev = -1, cur = k;
      while (cur >= 0 && !seen[cur]) { seen[cur] = 1; loop.push(pt(cur)); const nx = nbA[cur] !== prev ? nbA[cur] : nbB[cur]; prev = cur; cur = nx; }
      if (loop.length > 2) { loop.push(loop[0].slice()); loops.push(loop); } }
    return loops; }
  // Canny edges: blur, Sobel, thin to the ridge (non-maximum suppression), keep strong edges plus weak ones touching them.
  // Each edge pixel also gets a sub-pixel offset to the true gradient peak.
  function prep(img, maxDim) { const sc = Math.min(1, maxDim / Math.max(img.w, img.h)), w = Math.max(8, Math.round(img.w * sc)), h = Math.max(8, Math.round(img.h * sc));
    const d = resample(img, w, h); let na = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 242) na++;
    return { d, w, h, sc, hasAlpha: na > w * h * 0.01 }; }
  function resample(img, w, h) { if (w === img.w && h === img.h) return img.data; const o = new Float32Array(w * h * 4), c = new Float32Array(w * h), fx = img.w / w, fy = img.h / h;
    for (let y = 0; y < img.h; y++) { const ty = Math.min(h - 1, (y / fy) | 0); for (let x = 0; x < img.w; x++) { const tx = Math.min(w - 1, (x / fx) | 0), t = ty * w + tx, s = (y * img.w + x) * 4;
      o[t * 4] += img.data[s]; o[t * 4 + 1] += img.data[s + 1]; o[t * 4 + 2] += img.data[s + 2]; o[t * 4 + 3] += img.data[s + 3]; c[t]++; } }
    const r = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const n = c[i] || 1; for (let k = 0; k < 4; k++) r[i * 4 + k] = o[i * 4 + k] / n; } return r; }
  // Euclidean distance transform (Felzenszwalb) of "distance to nearest set pixel", squared, in px^2
  function edt(m, w, h) { const INF = 1e20, f = new Float64Array(Math.max(w, h)), d = new Float64Array(w * h), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1), o = new Float64Array(Math.max(w, h));
    const one = n => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) k--; else break; } while (k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; o[q] = (q - p) * (q - p) + f[p]; } };
    for (let i = 0; i < w * h; i++) d[i] = m[i] ? 0 : INF;
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = d[y * w + x]; one(h); for (let y = 0; y < h; y++) d[y * w + x] = o[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = d[y * w + x]; one(w); for (let x = 0; x < w; x++) d[y * w + x] = o[x]; }
    return d; }
  function fillHoles(m, w, h) { const out = new Uint8Array(w * h).fill(1), st = new Int32Array(w * h); let top = 0;
    const push = i => { if (!m[i] && out[i]) { out[i] = 0; st[top++] = i; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (top) { const p = st[--top], x = p % w; if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w); }
    return out; }
  // Outer cut: grow the artwork mask by off px, close gaps up to bridge px, fill holes, take the outside edge.  // morphology with the distance transform (radius in px)
  const dil = (m, w, h, r) => { const d = edt(m, w, h), o = new Uint8Array(w * h), rr = r * r; for (let i = 0; i < o.length; i++) o[i] = d[i] <= rr ? 1 : 0; return o; };
  const inv = m => { const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = m[i] ? 0 : 1; return o; };
  const ero = (m, w, h, r) => inv(dil(inv(m), w, h, r));
  const close = (m, w, h, r) => ero(dil(m, w, h, r), w, h, r);
  function comps(m, w, h, minArea) { const lab = new Int32Array(w * h).fill(-1), st = new Int32Array(w * h), sizes = []; let id = 0;
    for (let i = 0; i < m.length; i++) { if (!m[i] || lab[i] >= 0) continue; let top = 0, n = 0; st[top++] = i; lab[i] = id;
      while (top) { const p = st[--top]; n++; const x = p % w; for (const q of [p - 1, p + 1, p - w, p + w]) { if (q < 0 || q >= m.length || (q === p - 1 && !x) || (q === p + 1 && x === w - 1)) continue; if (m[q] && lab[q] < 0) { lab[q] = id; st[top++] = q; } } }
      sizes.push(n); id++; }
    return { lab, sizes, big: sizes.filter(s => s >= minArea).length }; }
  function keepBig(m, w, h, minArea) { const c = comps(m, w, h, minArea); for (let i = 0; i < m.length; i++) if (m[i] && c.sizes[c.lab[i]] < minArea) m[i] = 0; return c.big; }
  // typical drawn line width: dark runs with light on both sides, horizontal and vertical
  function lineWidth(dark, w, h) { const runs = [];
    const scan = (n, len, at) => { for (let a = 0; a < n; a++) { let st = -1; for (let b = 0; b < len; b++) { const v = dark[at(a, b)]; if (v && st < 0) st = b; if (!v && st >= 0) { if (st > 0) runs.push(b - st); st = -1; } } } };
    scan(h, w, (y, x) => y * w + x); scan(w, h, (x, y) => y * w + x); if (!runs.length) return 3; runs.sort((a, b) => a - b);
    return clamp(runs[Math.floor(runs.length * 0.4)], 1.5, 80); }
  // remove skeleton pixels that are not needed to keep it connected (so only true junctions have 3+ neighbours)
  function tidySkeleton(S, w, h) { const off = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]; let ch = true, guard = 0;
    while (ch && guard++ < 6) { ch = false;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!S[i]) continue; const nb = []; for (const [dx, dy] of off) if (S[i + dy * w + dx]) nb.push([dx, dy]);
        if (nb.length < 2) continue; const seen = [0], used = new Uint8Array(nb.length); used[0] = 1;
        while (seen.length) { const a = nb[seen.pop()]; nb.forEach((b, j) => { if (!used[j] && Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1) { used[j] = 1; seen.push(j); } }); }
        if (used.every(Boolean) && nb.length >= 2) { // removable only if it is not a line end
          if (nb.length === 2 && Math.abs(nb[0][0] - nb[1][0]) + Math.abs(nb[0][1] - nb[1][1]) > 1) continue; S[i] = 0; ch = true; } } } }
  // skeleton pixels -> graph {nodes:[{x,y}], edges:[{a,b,pts}]}
  function skelGraph(S, w, h) { const N = w * h, cnt = new Uint8Array(N), NB = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!S[i]) continue; let c = 0; for (const o of NB) if (S[i + o]) c++; cnt[i] = c; }
    const cl = new Int32Array(N).fill(-1), nodes = [], pix = i => [i % w + 0.5, ((i / w) | 0) + 0.5], st = [];
    for (let i = 0; i < N; i++) { if (!S[i] || cnt[i] === 2 || cl[i] >= 0) continue; const id = nodes.length, mem = []; cl[i] = id; st.push(i);
      while (st.length) { const p = st.pop(); mem.push(p); for (const o of NB) { const q = p + o; if (S[q] && cnt[q] !== 2 && cl[q] < 0) { cl[q] = id; st.push(q); } } }
      let sx = 0, sy = 0; for (const p of mem) { const q = pix(p); sx += q[0]; sy += q[1]; } nodes.push({ x: sx / mem.length, y: sy / mem.length, mem }); }
    const used = new Uint8Array(N), edges = [];
    const walk = (a, p, q) => { const pts = [[nodes[a].x, nodes[a].y]]; let prev = p, cur = q;
      for (;;) { used[cur] = 1; pts.push(pix(cur)); let nxt = -1, end = -1;
        for (const o of NB) { const r = cur + o; if (!S[r] || r === prev) continue; if (cl[r] >= 0) { if (!(cl[r] === a && pts.length === 2 && r === p)) end = cl[r]; } else if (!used[r]) nxt = r; }
        if (end >= 0 && (nxt < 0 || pts.length > 2)) { pts.push([nodes[end].x, nodes[end].y]); edges.push({ a, b: end, pts }); return; }
        if (nxt < 0) { edges.push({ a, b: -1, pts }); return; } prev = cur; cur = nxt; } };
    nodes.forEach((nd, a) => { for (const p of nd.mem) for (const o of NB) { const q = p + o; if (S[q] && cnt[q] === 2 && !used[q] && cl[q] < 0) walk(a, p, q); } });
    for (let i = 0; i < N; i++) { if (!S[i] || used[i] || cl[i] >= 0) continue; const id = nodes.length, q = pix(i); nodes.push({ x: q[0], y: q[1], mem: [i] }); cl[i] = id; used[i] = 1;
      for (const o of NB) { const r = i + o; if (S[r] && !used[r] && cl[r] < 0) { walk(id, i, r); break; } } }
    for (const e of edges) if (e.b < 0) { const L = e.pts[e.pts.length - 1]; e.b = nodes.length; nodes.push({ x: L[0], y: L[1], mem: [] }); }
    for (const n of nodes) delete n.mem; return { nodes, edges }; }
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const plen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += D(p[i - 1], p[i]); return L; };
  function degrees(g) { const d = new Int32Array(g.nodes.length); for (const e of g.edges) { d[e.a]++; d[e.b]++; } return d; }
  function compact(g) { g.edges = g.edges.filter(e => !e.dead); }
  // join edges through nodes that have exactly two edge ends
  function mergeDeg2(g) { let ch = true; while (ch) { ch = false; const deg = degrees(g);
      for (let n = 0; n < g.nodes.length; n++) { if (deg[n] !== 2 || g.nodes[n].keep) continue; const es = g.edges.filter(e => !e.dead && (e.a === n || e.b === n)); if (es.length !== 2) continue;
        const [e1, e2] = es; const p1 = e1.b === n ? e1.pts : e1.pts.slice().reverse(), o1 = e1.b === n ? e1.a : e1.b, p2 = e2.a === n ? e2.pts : e2.pts.slice().reverse(), o2 = e2.a === n ? e2.b : e2.a;
        e1.pts = p1.concat(p2.slice(1)); e1.a = o1; e1.b = o2; e2.dead = true; ch = true; deg[n] = 0; } compact(g); } }
  function setNode(g, n, x, y) { g.nodes[n].x = x; g.nodes[n].y = y; for (const e of g.edges) { if (e.a === n) e.pts[0] = [x, y]; if (e.b === n) e.pts[e.pts.length - 1] = [x, y]; } }
  // the drawing's ends near junctions bend into the blob; straighten the last bit into the node
  function straightenJunctions(g, r) { const deg = degrees(g);
    for (const e of g.edges) { const cutEnd = (rev) => { const p = rev ? e.pts.slice().reverse() : e.pts; const n0 = p[0]; let j = 1; while (j < p.length - 2 && D(p[j], n0) < r) j++; const q = [n0].concat(p.slice(j)); return rev ? q.reverse() : q; };
      if (deg[e.a] >= 3 && e.pts.length > 4) e.pts = cutEnd(false); if (deg[e.b] >= 3 && e.pts.length > 4) e.pts = cutEnd(true); } }
  function prune(g, spur, speck) { for (let it = 0; it < 4; it++) { const deg = degrees(g); let any = false;
      for (const e of g.edges) { const L = plen(e.pts), ea = deg[e.a] === 1, eb = deg[e.b] === 1;
        if (e.a !== e.b && ((ea && !eb) || (!ea && eb)) && L < spur) { e.dead = true; any = true; } else if (e.a !== e.b && ea && eb && L < speck) { e.dead = true; any = true; } else if (e.a === e.b && L < Math.max(8, spur * 0.35)) { e.dead = true; any = true; } } // v5.5: a small closed loop is an eye, a ring or a hole - not dirt
      compact(g); mergeDeg2(g); if (!any) break; } }
  function collapseClose(g, r) { const deg = degrees(g);
    for (const e of g.edges) { if (e.dead || e.a === e.b || deg[e.a] < 3 || deg[e.b] < 3 || plen(e.pts) > r) continue; const A = g.nodes[e.a], B = g.nodes[e.b], x = (A.x + B.x) / 2, y = (A.y + B.y) / 2;
      e.dead = true; const keep = e.a, gone = e.b; for (const f of g.edges) { if (f.dead) continue; if (f.a === gone) f.a = keep; if (f.b === gone) f.b = keep; } setNode(g, keep, x, y); }
    compact(g); }
  // a junction blob pulls the meeting point towards the side line; put it back on the line that runs straight through
  function centreJunctions(g, lw) { const deg = degrees(g), inc = new Map(); g.edges.forEach((e, i) => { for (const end of [0, 1]) { const n = end ? e.b : e.a; if (!inc.has(n)) inc.set(n, []); inc.get(n).push({ i, end }); } });
    for (const [n, list] of inc) { if (deg[n] < 3) continue; const N0 = [g.nodes[n].x, g.nodes[n].y];
      const arms = list.map(({ i, end }) => { const p = end ? g.edges[i].pts.slice().reverse() : g.edges[i].pts, pts = []; let s = 0; for (let k = 1; k < p.length; k++) { s += D(p[k - 1], p[k]); if (s > lw * 3.2) break; if (s >= lw * 1.1) pts.push(p[k]); } return pts; });
      let best = null; for (let a = 0; a < arms.length; a++) for (let b = a + 1; b < arms.length; b++) { if (arms[a].length < 2 || arms[b].length < 2) continue; const pts = arms[a].concat(arms[b]);
        let mx = 0, my = 0; for (const q of pts) { mx += q[0]; my += q[1]; } mx /= pts.length; my /= pts.length; let sxx = 0, syy = 0, sxy = 0; for (const q of pts) { const dx = q[0] - mx, dy = q[1] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
        const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang); let err = 0; for (const q of pts) err = Math.max(err, Math.abs((q[0] - mx) * uy - (q[1] - my) * ux));
        const da = [arms[a][arms[a].length - 1][0] - N0[0], arms[a][arms[a].length - 1][1] - N0[1]], db = [arms[b][arms[b].length - 1][0] - N0[0], arms[b][arms[b].length - 1][1] - N0[1]];
        const cosab = (da[0] * db[0] + da[1] * db[1]) / ((Math.hypot(...da) * Math.hypot(...db)) || 1); if (cosab > -0.94 || err > Math.max(1, lw * 0.2)) continue;
        if (!best || err < best.err) best = { err, mx, my, ux, uy }; }
      if (!best) continue; const t = (N0[0] - best.mx) * best.ux + (N0[1] - best.my) * best.uy, px = best.mx + best.ux * t, py = best.my + best.uy * t;
      if (Math.hypot(px - N0[0], py - N0[1]) < lw * 0.7) setNode(g, n, px, py); } }
  // split edge at point index (insert a node). returns node id
  function splitEdge(g, e, j, pt) { const id = g.nodes.length; g.nodes.push({ x: pt[0], y: pt[1] }); const A = e.pts.slice(0, j + 1).concat([pt]), B = [pt].concat(e.pts.slice(j + 1));
    g.edges.push({ a: id, b: e.b, pts: B }); e.pts = A; e.b = id; return id; }
  function rayHit(g, from, dir, maxD, skip) { let best = null;
    for (const e of g.edges) { if (e.dead) continue; const p = e.pts;
      for (let j = 1; j < p.length; j++) { if (skip && skip(e, j)) continue; const a = p[j - 1], b = p[j], s = [b[0] - a[0], b[1] - a[1]], den = dir[0] * s[1] - dir[1] * s[0]; if (Math.abs(den) < 1e-9) continue;
        const u = ((a[0] - from[0]) * s[1] - (a[1] - from[1]) * s[0]) / den, v = ((a[0] - from[0]) * dir[1] - (a[1] - from[1]) * dir[0]) / den;
        if (u > 0.01 && u <= maxD && v >= 0 && v <= 1 && (!best || u < best.u)) best = { u, e, j: j - 1, pt: [from[0] + dir[0] * u, from[1] + dir[1] * u] }; } }
    return best; }
  function endDir(p, arm) { const a = p[0]; let j = 1; while (j < p.length - 1 && D(p[j], a) < arm) j++; const b = p[j], l = D(a, b) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; }
  // close gaps: a loose end that points at another line within maxD is extended to stop exactly on it
  function closeGaps(g, maxD, arm, needInk) { let n = 0; for (let pass = 0; pass < 2; pass++) { const deg = degrees(g), ends = [];
      g.edges.forEach(e => { if (deg[e.a] === 1) ends.push({ e, end: 0 }); if (deg[e.b] === 1 && e.a !== e.b) ends.push({ e, end: 1 }); });
      for (const en of ends) { const e = en.e; if (e.dead) continue; const p = en.end ? e.pts.slice().reverse() : e.pts, nid = en.end ? e.b : e.a; if (degrees(g)[nid] !== 1) continue;
        const dir = endDir(p, arm), from = p[0], L = plen(e.pts);
        const hit = rayHit(g, from, dir, maxD, (f, j) => f === e && (L < arm * 4 || (en.end ? plen(f.pts.slice(j)) < arm * 3 : plen(f.pts.slice(0, j + 2)) < arm * 3)));
        if (!hit) continue; if (needInk && !needInk(from, hit.pt)) continue; let tgt; const f = hit.e, A = f.pts[0], B = f.pts[f.pts.length - 1];
        if (D(hit.pt, A) < arm * 0.7) tgt = f.a; else if (D(hit.pt, B) < arm * 0.7) tgt = f.b; else tgt = splitEdge(g, f, hit.j, hit.pt);
        const T_ = g.nodes[tgt]; if (en.end) e.pts.push([T_.x, T_.y]), e.b = tgt; else e.pts.unshift([T_.x, T_.y]), e.a = tgt; n++; } }
    return n; }
  // pair edges through each junction by straightness so a line carries on through a crossing; returns chains of points + junction points
  function chains(g, arm, maxTurn) { const ends = new Map(); g.edges.forEach((e, i) => { for (const end of [0, 1]) { const n = end ? e.b : e.a; if (!ends.has(n)) ends.set(n, []); ends.get(n).push({ i, end }); } });
    const deg = degrees(g), pair = new Map(), key = (i, end) => i * 2 + end, cos = Math.cos((180 - maxTurn) * Math.PI / 180);
    for (const [n, list] of ends) { if (list.length < 2) continue; const dirs = list.map(({ i, end }) => { const p = end ? g.edges[i].pts.slice().reverse() : g.edges[i].pts; const d = endDir(p, arm); return [-d[0], -d[1]]; });
      const cand = []; for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const c = dirs[a][0] * dirs[b][0] + dirs[a][1] * dirs[b][1]; if (c <= cos || list.length === 2) cand.push([c, a, b]); }
      cand.sort((x, y) => x[0] - y[0]); const done = new Set(); for (const [, a, b] of cand) { if (done.has(a) || done.has(b)) continue; done.add(a); done.add(b); pair.set(key(list[a].i, list[a].end), list[b]); pair.set(key(list[b].i, list[b].end), list[a]); } }
    const usedE = new Uint8Array(g.edges.length), out = [];
    const isJ = n => deg[n] >= 3;
    for (let s = 0; s < g.edges.length; s++) { if (usedE[s]) continue; // walk back to a chain start
      let i = s, end = 0, guard = 0; for (;;) { const pr = pair.get(key(i, end)); if (!pr || pr.i === s && guard > 0 || guard++ > g.edges.length) break; i = pr.i; end = 1 - pr.end; if (i === s) break; }
      const pts = [], forced = []; let ci = i, cend = end, closed = false, g2 = 0;
      for (;;) { usedE[ci] = 1; const e = g.edges[ci], p = cend === 0 ? e.pts : e.pts.slice().reverse(); const far = cend === 0 ? e.b : e.a;
        if (pts.length) pts.push(...p.slice(1)); else pts.push(...p);
        const pr = pair.get(key(ci, cend === 0 ? 1 : 0)); if (!pr || usedE[pr.i] || g2++ > g.edges.length) { if (pr && pr.i === i && pr.end === end) closed = true; break; }
        if (isJ(far)) forced.push([g.nodes[far].x, g.nodes[far].y]); ci = pr.i; cend = pr.end; }
      out.push({ pts, forced, closed, a: [pts[0][0], pts[0][1]] }); }
    return out; }
  function edtPts(pts, w, h) { const m = new Uint8Array(w * h); for (const [x, y] of pts) { const xi = Math.floor(x), yi = Math.floor(y); if (xi >= 0 && yi >= 0 && xi < w && yi < h) m[yi * w + xi] = 1; } return edt(m, w, h); }
  // a line that carries on through junctions should be one even straight line: pull slightly-off junction nodes onto it
  function alignThrough(paths, maxDeg, iters) { const keyOf = nd => nd.x.toFixed(3) + ',' + nd.y.toFixed(3), lim = Math.sin(maxDeg * Math.PI / 180);
    for (let it = 0; it < iters; it++) { const groups = new Map(); for (const p of paths) for (const nd of p.n) { const k = keyOf(nd); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(nd); }
      for (const p of paths) { const n = p.n; for (let j = 1; j < n.length - 1; j++) { const a = n[j - 1], b = n[j], c = n[j + 1]; if (a.o || b.i || b.o || c.i) continue;
          const vx = c.x - a.x, vy = c.y - a.y, L = Math.hypot(vx, vy); if (L < 1e-6) continue; const t = ((b.x - a.x) * vx + (b.y - a.y) * vy) / (L * L); if (t <= 0 || t >= 1) continue;
          const px = a.x + vx * t, py = a.y + vy * t, off = Math.hypot(b.x - px, b.y - py), r = Math.min(t, 1 - t) * L; if (off > r * lim) continue;
          const grp = groups.get(keyOf(b)) || [b], dx = px - b.x, dy = py - b.y; for (const q of grp) BZ.moveNode(q, dx, dy); groups.set(keyOf(b), grp); } } } }
  // snap nearly level / upright straight runs (one value for the whole run); junction nodes shared with other lines move with them
  function snapHV(paths, deg, minLen) { const th = Math.tan(deg * Math.PI / 180), keyOf = nd => nd.x.toFixed(3) + ',' + nd.y.toFixed(3);
    for (const axis of [1, 0]) for (let it = 0; it < 2; it++) { const groups = new Map(); for (const p of paths) for (const nd of p.n) { const k = keyOf(nd); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(nd); }
      const runs = [];
      for (const p of paths) { const m = BZ.nseg(p); let run = null;
        const ok = k => { const sg = BZ.seg(p, k); if (!sg.line) return false; const dx = Math.abs(sg.b.x - sg.a.x), dy = Math.abs(sg.b.y - sg.a.y); return axis ? dy <= dx * th : dx <= dy * th; };
        for (let k = 0; k < m; k++) { if (ok(k)) { if (!run) run = [k, k]; else run[1] = k; } else { if (run) runs.push([p, run]); run = null; } } if (run) runs.push([p, run]); }
      const plan = [];
      for (const [p, [k0, k1]] of runs) { const nodes = []; for (let k = k0; k <= k1 + 1; k++) nodes.push(p.n[k % p.n.length]); const a = nodes[0], z = nodes[nodes.length - 1];
        const L = axis ? Math.abs(z.x - a.x) : Math.abs(z.y - a.y); if (L < minLen) continue; const span = axis ? Math.abs(z.y - a.y) : Math.abs(z.x - a.x); if (span > L * th) continue;
        let sum = 0, w = 0; for (let i = 1; i < nodes.length; i++) { const q0 = nodes[i - 1], q1 = nodes[i], l = axis ? Math.abs(q1.x - q0.x) : Math.abs(q1.y - q0.y); sum += (axis ? q0.y + q1.y : q0.x + q1.x) / 2 * l; w += l; }
        plan.push([nodes, w ? sum / w : (axis ? a.y : a.x), L]); }
      plan.sort((x, y) => x[2] - y[2]); // longer runs win: applied last
      for (const [nodes, v] of plan) { const done = new Set(); for (const nd of nodes) { const k = keyOf(nd); if (done.has(k)) continue; done.add(k); const grp = groups.get(k) || [nd]; for (const q of grp) BZ.moveNode(q, axis ? 0 : v - q.x, axis ? v - q.y : 0); groups.delete(k); groups.set(keyOf(nd), grp); } } } }
  // every loose line end that touches another line ends exactly on a point of that line (added if needed)
  function settleEnds(paths, tolU) { const same = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6; let n = 0;
    for (const p of paths) { if (p.z || p.cut) continue; for (const j of [0, p.n.length - 1]) { const nd = p.n[j]; if (paths.some(q => q !== p && q.n.some(m => same(m, nd)))) continue;
        let best = null; for (const q of paths) { if (q === p) continue; const r = BZ.nearest(q, [nd.x, nd.y], 0.2); if (r && r.d < tolU && (!best || r.d < best.r.d)) best = { q, r }; }
        if (!best) continue; const { q, r } = best, s = BZ.seg(q, r.k); let tgt;
        if (Math.hypot(s.a.x - r.pt[0], s.a.y - r.pt[1]) < tolU * 0.6) tgt = s.a; else if (Math.hypot(s.b.x - r.pt[0], s.b.y - r.pt[1]) < tolU * 0.6) tgt = s.b; else { const jj = BZ.insertNode(q, r.k, r.t); tgt = q.n[jj]; tgt.s = 0; }
        BZ.moveNode(nd, tgt.x - nd.x, tgt.y - nd.y); n++; } } return n; }
  function upscale(d, w, h, W, H) { const o = new Uint8ClampedArray(W * H * 4), fx = w / W, fy = h / H;
    for (let y = 0; y < H; y++) { const sy = Math.max(0, Math.min(h - 1.001, (y + 0.5) * fy - 0.5)), y0 = sy | 0, ty = sy - y0;
      for (let x = 0; x < W; x++) { const sx = Math.max(0, Math.min(w - 1.001, (x + 0.5) * fx - 0.5)), x0 = sx | 0, tx = sx - x0, a = (y0 * w + x0) * 4, b = a + 4, c = a + w * 4, e = c + 4, t = (y * W + x) * 4;
        for (let k = 0; k < 4; k++) o[t + k] = (d[a + k] * (1 - tx) + d[b + k] * tx) * (1 - ty) + (d[c + k] * (1 - tx) + d[e + k] * tx) * ty; } }
    return o; }
  // square max / min filters (separable, radius r)
  function runF(src, w, h, r, isMax) { const t = new Float32Array(w * h), o = new Float32Array(w * h), cmp = isMax ? (a, b) => a > b : (a, b) => a < b;
    const pass = (inp, out, n, len, idx) => { const q = new Int32Array(len), val = new Float32Array(len);
      for (let a = 0; a < n; a++) { let hd = 0, tl = 0; for (let b = 0; b < len + r; b++) { if (b < len) { const v = inp[idx(a, b)]; while (tl > hd && !cmp(val[tl - 1], v)) tl--; q[tl] = b; val[tl] = v; tl++; }
          const c = b - r; if (c < 0) continue; while (q[hd] < c - r) hd++; out[idx(a, c)] = val[hd]; } } };
    pass(src, t, h, w, (y, x) => y * w + x); pass(t, o, w, h, (x, y) => y * w + x); return o; }
  const maxF = (g, w, h, r) => runF(g, w, h, r, true), minF = (g, w, h, r) => runF(g, w, h, r, false);
  // a straight line that bends in its last few pixels where it meets another line: carry the straight on to that line instead
  function unhook(paths, lwU) { const same = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6; let n = 0;
    for (const p of paths) { if (p.z || p.cut || p.n.length < 3) continue;
      for (const head of [true, false]) { const m = p.n.length, n0 = head ? p.n[0] : p.n[m - 1], n1 = head ? p.n[1] : p.n[m - 2], n2 = head ? p.n[2] : p.n[m - 3];
        const ln = Math.hypot(n1.x - n2.x, n1.y - n2.y), lh = Math.hypot(n0.x - n1.x, n0.y - n1.y);
        const straight12 = head ? !n1.o && !n2.i : !n2.o && !n1.i; if (!straight12 || lh > lwU * 2.2 || ln < lh * 2 || ln < lwU * 2) continue;
        const dir = [(n1.x - n2.x) / ln, (n1.y - n2.y) / ln], hd = [(n0.x - n1.x) / lh, (n0.y - n1.y) / lh], ang = Math.acos(clamp(dir[0] * hd[0] + dir[1] * hd[1], -1, 1)) * 180 / Math.PI;
        if (ang < 1.5 || ang > 35) continue;
        const sharers = []; for (const q of paths) { if (q === p) continue; const j = q.n.findIndex(m2 => same(m2, n0)); if (j >= 0) sharers.push({ q, j }); }
        if (sharers.length > 1) continue; let tgt = null;
        if (sharers.length === 1) { const q = sharers[0].q, a = [n1.x, n1.y], b = [n1.x + dir[0] * (lh * 3 + lwU), n1.y + dir[1] * (lh * 3 + lwU)];
          let best = null; for (const c of BZ.crossings(q, a, b)) if (!best || c.u < best.u) best = c; if (!best) continue;
          const jj = BZ.insertNode(q, best.k, best.t); const nd = q.n[jj]; nd.x = best.pt[0]; nd.y = best.pt[1]; nd.s = 0; nd.keep = true; tgt = nd;
          const old = q.n.findIndex(m2 => same(m2, n0)); if (old > 0 && old < q.n.length - 1 && !q.n[old].i && !q.n[old].o) { const pa = q.n[old - 1], pb = q.n[old + 1]; if (!pa.o && !pb.i) q.n.splice(old, 1); } }
        else tgt = { x: n1.x + dir[0] * lh * Math.cos(ang * Math.PI / 180), y: n1.y + dir[1] * lh * Math.cos(ang * Math.PI / 180) };
        n0.x = tgt.x; n0.y = tgt.y; n0.i = n0.o = null; if (head) n1.i = null; else n1.o = null; n++; } }
    return n; }
  // ---------- the tracer ----------
  function lineArt(img, opts = {}) { const t0 = Date.now(), detail = clamp(+opts.detail || 5, 1, 10), cornerS = clamp(+opts.corners || 5, 1, 10);
    const P = prep(img, 3200); let { d, w, h } = P, up = 1;
    // enlarge so star tips, rings and faces have enough pixels for a tight contour (even a 1080 px picture is doubled)
    const big = Math.max(w, h), target = 2400; if (big < target) { const sc = Math.min(3, target / big); const W2 = Math.round(w * sc), H2 = Math.round(h * sc); d = upscale(d, w, h, W2, H2); up = W2 / w; w = W2; h = H2; }
    const back = 1 / (P.sc * up), N = w * h;
    // mode: 'auto' | 'normal' (dark lines on light paper) | 'light' (light lines on dark). Old projects: invert box = 'light'.
    const mode = opts.mode === 'normal' || opts.mode === 'light' ? opts.mode : opts.mode === 'auto' ? 'auto' : opts.invert ? 'light' : 'auto', faint = opts.faint == null ? 4 : +opts.faint;
    const flip = a => { for (let i = 0; i < a.length; i++) a[i] = 1 - a[i]; return a; };
    let g = blur(autoContrast(mode === 'light' ? flip(grey(d, w, h)) : grey(d, w, h)), w, h, 0.6), th = otsu(g); let dark = new Uint8Array(N);
    for (let i = 0; i < N; i++) dark[i] = g[i] < th ? 1 : 0;
    // dark surround (cream shapes on a dark background, like AI tower art) only in Auto, and only if every side of the picture is dark -
    // a shadow across a photo of paper darkens one or two sides, never all four
    const sd = sidesDark(dark, w, h), darkBg = mode === 'auto' && Math.min(...sd) > 0.6 && (sd[0] + sd[1] + sd[2] + sd[3]) / 4 > 0.75;
    if (!darkBg) { g = blur(autoContrast(mode === 'light' ? flattenPaper(flip(grey(d, w, h)), w, h, faint) : flattenPaperRGB(d, w, h, faint)), w, h, 0.6);
      th = otsu(g); for (let i = 0; i < N; i++) dark[i] = g[i] < th ? 1 : 0; }
    // faint thin lines: darker than their close surroundings even if not darker than the global threshold
    let inkAt = null; { let s0 = 0, n0 = 0, s1 = 0, n1 = 0; for (let i = 0; i < N; i++) { if (g[i] < th) { s0 += g[i]; n0++; } else { s1 += g[i]; n1++; } } const lo = n0 ? s0 / n0 : 0, hi = n1 ? s1 / n1 : 1;
      if (hi - lo > 0.16) { const R = Math.round(clamp(lineWidth(dark, w, h) * 1.1, 2, 25)), cl = minF(maxF(g, w, h, R), w, h, R), lim = (hi - lo) * 0.3, mid = lo + (hi - lo) * 0.75;
        for (let i = 0; i < N; i++) if (!dark[i] && cl[i] - g[i] > lim && g[i] < mid) dark[i] = 1;
        // how much a pixel (or its neighbours) looks like a faint line: used to decide whether a gap in a line is real
        inkAt = (x, y) => { let b = 0; const xi = Math.round(x), yi = Math.round(y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = xi + dx, yy = yi + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const i = yy * w + xx; b = Math.max(b, (cl[i] - g[i]) / (hi - lo), g[i] < th ? 1 : 0); } return b; }; } }
    const inkAlong = (a, b) => { if (!inkAt) return 0; const n = Math.max(2, Math.ceil(D(a, b))); let ok = 0; for (let k = 0; k <= n; k++) if (inkAt(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) > 0.18) ok++; return ok / (n + 1); };
    const minArea0 = 0; let lw = lineWidth(dark, w, h); const minArea = Math.max(40, N * 0.0015 / (up * up));
    // design area: everything inside the outer edge of the artwork
    let region;
    if (darkBg) { const light = inv(dark); removeSpecks(light, w, h, Math.max(8, lw * lw)); region = fillHoles(close(light, w, h, lw * 0.6 + 1), w, h); }
    else { const bg = new Uint8Array(N), st = []; const push = i => { if (!dark[i] && !bg[i]) { bg[i] = 1; st.push(i); } };
      for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
      while (st.length) { const p = st.pop(), x = p % w; if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < N - w) push(p + w); }
      region = fillHoles(inv(bg), w, h); }
    let parts = keepBig(region, w, h, minArea);
    for (const k of [1.5, 2.5, 4]) { if (parts <= 1) break; const c = fillHoles(close(region, w, h, lw * k), w, h); const n = comps(c, w, h, minArea).big; if (n < parts) { region = c; parts = keepBig(region, w, h, minArea); } }
    // ink inside the design -> centre lines
    const L = new Uint8Array(N); for (let i = 0; i < N; i++) L[i] = dark[i] && region[i] ? 1 : 0;
    // v5.6: only drop real pin-prick dirt. Keep eyes, smiles, rings and the little circles by a slot.
    removeSpecks(L, w, h, Math.max(10 * up * up, 16)); fillSmallHoles(L, w, h, Math.max(4, Math.min(16, lw * lw * 0.04)));
    const dbg = opts.debug ? { w, h, dark: dark.slice(), region: region.slice(), ink: L.slice() } : null;

    // ---- etch: sub-pixel contours of the ink (both edges of every stroke, rings, faces) ----
    const ff = new Float32Array(N); for (let i = 0; i < N; i++) ff[i] = L[i] ? 0 : 1;
    const minFeat = Math.max(22 * up * up, 28), minPer = 14 * up, loopLen = l => { let s = 0; for (let i = 1; i < l.length; i++) s += D(l[i - 1], l[i]); return s; };
    const etchLoops = contoursIso(blur(ff, w, h, 0.35), w, h, 0.5).filter(l => Math.abs(area(l)) > minFeat && loopLen(l) > minPer);
    if (dbg) dbg.etchN = etchLoops.length;

    // ---- cut: the real outer outline of the design, not a coarse blob and not inset into the stroke ----
    const cutMask = darkBg ? dil(region, w, h, 0.8) : region, cf = new Float32Array(N); for (let i = 0; i < N; i++) cf[i] = cutMask[i] ? 0 : 1;
    const loops = contoursIso(blur(cf, w, h, 0.35), w, h, 0.5).filter(l => Math.abs(area(l)) > minArea).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));

    // the outer ink loop sits on the same path as the cut - don't etch it as well (the grey cut is that edge)
    const cutPts = []; for (const l of loops) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.max(1, Math.ceil(D(a, b))); for (let k = 0; k < n; k++) cutPts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
    const dc = cutPts.length ? edtPts(cutPts, w, h) : null, dcut = q => { if (!dc) return 1e9; const x = clamp(Math.floor(q[0]), 0, w - 1), y = clamp(Math.floor(q[1]), 0, h - 1); return Math.sqrt(dc[y * w + x]); };
    const nearCut = Math.max(1.2, Math.min(lw * 0.35, 6));
    const keepEtch = [];
    for (const l of etchLoops) { let s = 0, n = 0, close = 0; for (let i = 0; i < l.length; i += Math.max(1, (l.length / 80) | 0)) { s += dcut(l[i]); n++; if (dcut(l[i]) < nearCut) close++; } if (n && s / n < nearCut && close / n > 0.7) continue; keepEtch.push(l); }

    // tight, corner-preserving fit: almost no pre-smoothing, low tolerance, corners kept at star tips
    const arm = Math.max(3, Math.min(8, lw * 0.22)), corner = 22 + (5 - cornerS) * 1.6;
    const tol = Math.max(0.4, Math.min(0.9, 0.55 + (10 - detail) * 0.035)), opt = { tol, lineTol: Math.max(0.45, Math.min(1.05, tol * 1.15)), arm, corner, smooth: 0.7, minStraight: Math.max(14, lw * 1.2), straightDev: Math.max(0.4, tol * 0.5) };
    const paths = [];
    for (const l of keepEtch) { const p = BZ.fromPolyline(l, Object.assign({}, opt, { closed: true })); if (p && p.n.length >= 2) paths.push(p); }
    const cuts = loops.slice(0, opts.allCuts ? loops.length : 1).map(l => { const p = BZ.fromPolyline(l, Object.assign({}, opt, { closed: true, tol: Math.max(0.25, Math.min(0.6, tol)), lineTol: Math.max(0.3, Math.min(0.7, tol * 1.1)), corner: Math.min(corner, 20) })); if (p) p.cut = true; return p; }).filter(Boolean);

    if (opts.straighten !== false) snapHV(paths.concat(cuts), 3.2, Math.max(18, lw * 1.4));
    for (const p of paths.concat(cuts)) { if (back !== 1) for (const nd of p.n) { nd.x *= back; nd.y *= back; if (nd.i) nd.i = [nd.i[0] * back, nd.i[1] * back]; if (nd.o) nd.o = [nd.o[0] * back, nd.o[1] * back]; } }
    return { paths: paths.concat(cuts), lw: lw * back, darkBg, mode, parts, w: img.w, h: img.h, ms: Date.now() - t0, gaps: 0, nodes: BZ.countNodes(paths), cutNodes: BZ.countNodes(cuts), solids: 0, dbg }; }
  function area(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; }
  // outline around the lines at a distance (used when there is no traced edge, e.g. an imported SVG)
  function outerCut(mask, w, h, off, bridge) { const R = dil(mask, w, h, off + bridge), F = fillHoles(R, w, h), C = ero(F, w, h, bridge), C2 = fillHoles(C, w, h), f = new Float32Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = C2[i] ? 0 : 1; return contoursIso(blur(f, w, h, 1), w, h, 0.5).filter(p => Math.abs(area(p)) > 20); }
  // ================= v5.2 PHOTO mode: a real photo -> a clean line drawing =================
  // smooth the photo (Smoothness) -> local contrast (Contrast) -> Canny edges (Detail sets how many) -> thin to 1 px -> line graph (same tidying as line art: spurs, specks, small gaps) ->
  // drop short bits (Ignore small bits) -> smooth + simplify -> Bezier paths.
  // (A plain-background remover was tried and dropped: on silver/grey objects it ate the subject's outline.) Runs in the same worker as line art, no server.
  const PHOTO0 = { detail: 5, smooth: 5, minLen: 4, contrast: 5 };
  function photo(img, opts = {}) { const t0 = Date.now(), o = {}; for (const k in PHOTO0) o[k] = clamp(opts[k] == null || !isFinite(+opts[k]) ? PHOTO0[k] : +opts[k], 0, 10);
    const X = Object.assign({ res: 1000, sig0: 0.8, sigK: 0.35, sf0: 0.025, sfK: 0.014, lc: 1, score: 0.8, minL0: 4, minLK: 4 }, opts._ || {});
    const P = prep(img, X.res), { d, w, h } = P, N = w * h, back = 1 / P.sc, diag = Math.hypot(w, h);
    // 1) grey + contrast: global stretch, then a share of local contrast so faces/fur in shade still show
    let g = autoContrast(grey(d, w, h)); if (o.contrast > 0) { const bg = blur(g, w, h, diag / 40), k = o.contrast / 10 * X.lc, gain = 1 + k * 1.5;
      for (let i = 0; i < N; i++) g[i] = clamp(0.5 + (g[i] - bg[i]) * gain + (bg[i] - 0.5) * (1 - k * 0.6), 0, 1); }
    // 2) smooth away texture/noise: stronger Smoothness = only bigger, cleaner shapes
    const sig = (X.sig0 + o.smooth * X.sigK) * diag / 1250; g = blur(g, w, h, sig);
    // 3) gradient (Sobel) + thin it to its ridge (non-maximum suppression)
    const mag = new Float32Array(N), dir = new Uint8Array(N);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
      const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1], gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
      mag[i] = Math.hypot(gx, gy); let a = Math.atan2(gy, gx) * 180 / Math.PI; if (a < 0) a += 180; dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3; }
    const nms = new Float32Array(N), OFF = [[1, 0], [1, 1], [0, 1], [-1, 1]];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, m = mag[i]; if (m <= 0) continue; const [dx, dy] = OFF[dir[i]];
      if (m >= mag[i + dy * w + dx] && m > mag[i - dy * w - dx]) nms[i] = m; }
    // 4) hysteresis: Detail = what share of the ridge pixels count as strong edges
    const vals = []; for (let i = 0; i < N; i++) if (nms[i] > 0) vals.push(nms[i]); vals.sort((a, b) => a - b);
    const q = f => vals.length ? vals[clamp(Math.floor(vals.length * f), 0, vals.length - 1)] : 1, hi = q(1 - (X.sf0 + o.detail * X.sfK)), lo = Math.max(hi * 0.45, q(0.35));
    const E = new Uint8Array(N), st = []; for (let i = 0; i < N; i++) if (nms[i] >= hi) { E[i] = 1; st.push(i); }
    while (st.length) { const i = st.pop(); for (const nb of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) { const j = i + nb; if (j >= 0 && j < N && !E[j] && nms[j] >= lo) { E[j] = 1; st.push(j); } } }
    // 6) one pixel wide lines, then the same line graph as line art
    for (let x = 0; x < w; x++) { E[x] = 0; E[(h - 1) * w + x] = 0; } for (let y = 0; y < h; y++) { E[y * w] = 0; E[y * w + w - 1] = 0; }
    // v5.3 'Trace an area': thresholds stay those of the whole photo (so skin / fur texture is not promoted), only edges in the area are kept
    if (opts.area) { const A = opts.area, m = 3, ax0 = Math.max(0, Math.floor(A.x0 * P.sc) - m), ay0 = Math.max(0, Math.floor(A.y0 * P.sc) - m), ax1 = Math.min(w - 1, Math.ceil(A.x1 * P.sc) + m), ay1 = Math.min(h - 1, Math.ceil(A.y1 * P.sc) + m);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < ax0 || x > ax1 || y < ay0 || y > ay1) E[y * w + x] = 0; }
    thin(E, w, h); tidySkeleton(E, w, h);
    const gr = skelGraph(E, w, h), px = diag / 1250, arm = 3 * px, minL = (X.minL0 + o.minLen * X.minLK) * px;
    mergeDeg2(gr); prune(gr, minL * 0.35, minL * 0.6); collapseClose(gr, 1.5 * px); mergeDeg2(gr);
    const gaps = closeGaps(gr, (2 + o.detail * 0.3) * px, arm); mergeDeg2(gr); prune(gr, minL * 0.35, minL);
    // 7) smooth and simplify each line, drop the short ones
    const sm = Math.round(1 + o.smooth * 0.5), tol = (0.5 + o.smooth * 0.14) * px, corner = 40 - o.smooth * 1.5, paths = [];
    const smooth = (pts, closed) => { if (pts.length < 5 || sm < 1) return pts; const n = pts.length, out = []; for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) { out.push(pts[i]); continue; }
        let sx = 0, sy = 0, c = 0; for (let k = -sm; k <= sm; k++) { let j = i + k; if (closed) j = (j + n) % n; else if (j < 0 || j >= n) continue; sx += pts[j][0]; sy += pts[j][1]; c++; } out.push([sx / c, sy / c]); } return out; };
    const magAt = q => { const x = clamp(Math.round(q[0]), 0, w - 1), y = clamp(Math.round(q[1]), 0, h - 1); return mag[y * w + x]; };
    for (const c of chains(gr, arm, 40)) { const L = plen(c.pts); if (L < minL * 0.5) continue; let sc = 0; for (const q of c.pts) sc += magAt(q); sc = sc / c.pts.length * L; if (sc < hi * minL * X.score) continue; const p = BZ.fromPolyline(smooth(c.pts, c.closed), { tol, lineTol: tol * 1.2, arm, corner, smooth: arm * 0.5, minStraight: 12 * px, closed: c.closed, forced: [] }); if (!p) continue; paths.push(p); }
    for (const p of paths) if (back !== 1) for (const nd of p.n) { nd.x *= back; nd.y *= back; if (nd.i) nd.i = [nd.i[0] * back, nd.i[1] * back]; if (nd.o) nd.o = [nd.o[0] * back, nd.o[1] * back]; }
    return { paths, lw: 1.5 * px * back, darkBg: false, mode: 'photo', parts: 1, w: img.w, h: img.h, ms: Date.now() - t0, gaps, nodes: BZ.countNodes(paths), cutNodes: 0, solids: 0, photo: o, dbg: opts.debug ? { w, h, edges: E } : null }; }
  // =====================================================================================================
  // v5.12  EXACT OUTLINE tracer for black-and-white / line-art pictures
  //   no blur, no paper flattening, no straightening guesses: the edge is found where the picture crosses half-way between ink and paper
  //   (to a fraction of a pixel), small pictures are enlarged with a smooth (bicubic) curve first so even hard-edged pixel art gets clean
  //   curves, sharp corners are rebuilt to a true point, then curves / straight lines are fitted tightly. The old tracer (lineArt) is untouched.
  // =====================================================================================================
  function bwStats(g, w, h) { const n = g.length, H = new Uint32Array(256); let mid = 0;
    for (let i = 0; i < n; i++) { const v = g[i]; H[Math.max(0, Math.min(255, v * 255 | 0))]++; if (v > 0.2 && v < 0.8) mid++; }
    const th = otsu(g), tb = Math.round(th * 255 - 0.5); let nl = 0, nh = 0; for (let i = 0; i < 256; i++) { if (i <= tb) nl += H[i]; else nh += H[i]; }
    const med = (a, b, tot) => { let s = 0; for (let i = a; i <= b; i++) { s += H[i]; if (s >= tot / 2) return i / 255; } return b / 255; };
    const lo = nl ? med(0, tb, nl) : 0, hi = nh ? med(tb + 1, 255, nh) : 1, level = (lo + hi) / 2;
    // how many edge pixels are in-between greys (soft, anti-aliased edges) vs hard stairs
    let ed = 0, soft = 0; const lv = level;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, a = g[i] < lv; for (const j of [x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) { if (j < 0 || (g[j] < lv) === a) continue; ed += 2; if (g[i] > 0.12 && g[i] < 0.88) soft++; if (g[j] > 0.12 && g[j] < 0.88) soft++; } }
    const dark = nl / n, inkFrac = Math.min(nl, nh) / n;
    return { th, lo, hi, level, sep: hi - lo, midFrac: mid / n, dark, inkFrac, soft: ed ? soft / ed : 0, edges: ed,
      clean: (hi - lo) > 0.45 && mid / n < 0.12 && inkFrac > 0.0008 }; }
  // smooth (Catmull-Rom) enlargement of a grey picture by a whole number u
  function cubicUp(g, w, h, u) { const W = w * u, H = h * u, wt = (t) => [-0.5 * t * t * t + t * t - 0.5 * t, 1.5 * t * t * t - 2.5 * t * t + 1, -1.5 * t * t * t + 2 * t * t + 0.5 * t, 0.5 * t * t * t - 0.5 * t * t];
    const mk = (N, n) => { const idx = new Int32Array(N * 4), wg = new Float32Array(N * 4); for (let X = 0; X < N; X++) { const s = (X + 0.5) / u - 0.5, i0 = Math.floor(s), c = wt(s - i0); for (let k = 0; k < 4; k++) { idx[X * 4 + k] = Math.max(0, Math.min(n - 1, i0 - 1 + k)); wg[X * 4 + k] = c[k]; } } return { idx, wg }; };
    const mx = mk(W, w), my = mk(H, h), tmp = new Float32Array(W * h), out = new Float32Array(W * H);
    for (let y = 0; y < h; y++) { const row = y * w; for (let X = 0; X < W; X++) { const b = X * 4; tmp[y * W + X] = g[row + mx.idx[b]] * mx.wg[b] + g[row + mx.idx[b + 1]] * mx.wg[b + 1] + g[row + mx.idx[b + 2]] * mx.wg[b + 2] + g[row + mx.idx[b + 3]] * mx.wg[b + 3]; } }
    for (let Y = 0; Y < H; Y++) { const b = Y * 4, r0 = my.idx[b] * W, r1 = my.idx[b + 1] * W, r2 = my.idx[b + 2] * W, r3 = my.idx[b + 3] * W, c0 = my.wg[b], c1 = my.wg[b + 1], c2 = my.wg[b + 2], c3 = my.wg[b + 3];
      for (let X = 0; X < W; X++) out[Y * W + X] = tmp[r0 + X] * c0 + tmp[r1 + X] * c1 + tmp[r2 + X] * c2 + tmp[r3 + X] * c3; }
    return out; }
  const lenOf = l => { let s = 0; for (let i = 1; i < l.length; i++) s += D(l[i - 1], l[i]); return s; };
  // closed polyline resampled at an even step (first point is not repeated)
  function resClosed(l, step) { const p = l.slice(); if (p.length > 2 && D(p[0], p[p.length - 1]) < 1e-9) p.pop(); const n = p.length, o = [p[0].slice()]; let acc = 0;
    for (let i = 0; i < n; i++) { let a = p[i]; const b = p[(i + 1) % n]; let L = D(a, b); while (acc + L >= step) { const t = (step - acc) / L, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(q); a = q; L = D(a, b); acc = 0; } acc += L; }
    if (o.length > 2 && D(o[0], o[o.length - 1]) < step * 0.4) o.pop(); return o; }
  // total-least-squares line through points: {c: centre, d: unit direction, rms}
  function fitLine(pts) { let cx = 0, cy = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length; let sxx = 0, sxy = 0, syy = 0;
    for (const q of pts) { const x = q[0] - cx, y = q[1] - cy; sxx += x * x; sxy += x * y; syy += y * y; } const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), d = [Math.cos(th), Math.sin(th)]; let e = 0;
    for (const q of pts) { const r = (q[0] - cx) * -d[1] + (q[1] - cy) * d[0]; e += r * r; } return { c: [cx, cy], d, rms: Math.sqrt(e / pts.length) }; }
  // Find the true corners of a closed outline and rebuild each one as a sharp point (the smooth enlargement rounds every corner a little).
  // Returns the new outline and the corner points to keep as nodes.
  function sharpen(l, u, armW, degTh, bl) { bl = bl || 0; const step = Math.max(0.5, Math.min(1, armW / 4)), p = resClosed(l, step), n = p.length; if (n < 12) return { pts: p, forced: [] };
    const k = Math.max(2, Math.round(armW / step)), th = degTh * Math.PI / 180, ang = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = p[(i - k + n) % n], b = p[(i + k) % n], c = p[i], v1 = [c[0] - a[0], c[1] - a[1]], v2 = [b[0] - c[0], b[1] - c[1]], l1 = Math.hypot(v1[0], v1[1]) || 1, l2 = Math.hypot(v2[0], v2[1]) || 1;
      ang[i] = Math.acos(clamp((v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2), -1, 1)); }
    const cand = []; for (let i = 0; i < n; i++) { if (ang[i] < th) continue; let mx = true; for (let j = -k; j <= k && mx; j++) { if (!j) continue; const q = ang[(i + j + n) % n]; if (q > ang[i] || (q === ang[i] && j < 0)) mx = false; } if (mx) cand.push(i); }
    if (!cand.length) return { pts: p, forced: [] };
    const k0 = Math.max(2, Math.round((1.3 + 2.2 * bl) * u / step)), k1 = Math.max(k0 + 4, Math.round((4.5 + 3 * bl) * u / step)), maxShift = (2.8 + 2 * bl) * u, rep = new Map(), kill = new Uint8Array(n), forced = [];
    for (const i of cand) { const near = cand.some(j => j !== i && Math.min(Math.abs(j - i), n - Math.abs(j - i)) < k1 + k0); if (near) continue;
      const A = [], B = []; for (let j = k0; j <= k1; j++) { A.push(p[(((i - j) % n) + n) % n]); B.push(p[(i + j) % n]); }
      const la = fitLine(A), lb = fitLine(B); if (la.rms > 0.28 * u + 0.25 || lb.rms > 0.28 * u + 0.25) continue;
      const det = la.d[0] * lb.d[1] - la.d[1] * lb.d[0]; if (Math.abs(det) < 0.2) continue;
      const t = ((lb.c[0] - la.c[0]) * lb.d[1] - (lb.c[1] - la.c[1]) * lb.d[0]) / det, M = [la.c[0] + la.d[0] * t, la.c[1] + la.d[1] * t];
      if (D(M, p[i]) > maxShift) continue;
      for (let j = -k0 + 1; j < k0; j++) kill[(i + j + n) % n] = 1; rep.set(i, M); forced.push(M); }
    const out = []; for (let i = 0; i < n; i++) { if (rep.has(i)) out.push(rep.get(i)); else if (!kill[i]) out.push(p[i]); } return { pts: out, forced }; }
  function exactArt(img, opts = {}) { const t0 = Date.now(), detail = clamp(+opts.detail || 5, 1, 10), cornerS = clamp(+opts.corners || 5, 1, 10);
    const P = prep(img, 3000); let w = P.w, h = P.h; const g0 = grey(P.d, w, h), S = bwStats(g0, w, h);
    // which is ink? Auto: dark lines on light paper, unless the picture is mostly dark all round the edge (light shapes on dark)
    let ring = 0, rn = 0; const lv = S.level; for (let x = 0; x < w; x++) { ring += (g0[x] < lv) + (g0[(h - 1) * w + x] < lv); rn += 2; } for (let y = 1; y < h - 1; y++) { ring += (g0[y * w] < lv) + (g0[y * w + w - 1] < lv); rn += 2; }
    const mode = opts.mode === 'normal' || opts.mode === 'light' ? opts.mode : opts.mode === 'auto' ? 'auto' : opts.invert ? 'light' : 'auto';
    const darkBg = mode === 'auto' && ring / rn > 0.6 && S.dark > 0.4, invert = mode === 'light' || darkBg;
    const f0 = invert ? g0.map(v => 1 - v) : g0, level = invert ? 1 - S.level : S.level, aliased = S.soft < 0.25;
    // enlarge small pictures (hard-edged ones always) so the contour has plenty of points; never beyond about 4 million points
    const big = Math.max(w, h); let u = clamp(Math.round(2400 / big), 1, 4); if (aliased && u < 2 && big <= 1800) u = 2; while (u > 1 && w * h * u * u > 4.4e6) u--;
    let F = u > 1 ? cubicUp(f0, w, h, u) : f0; const W = w * u, H = h * u, back = 1 / (P.sc * u), N = W * H;
    // hard-edged (stair-stepped) pictures: a very light smoothing takes the steps out of diagonals and curves; the corner rebuild below puts sharp corners back
    const m0 = new Uint8Array(w * h); for (let i = 0; i < m0.length; i++) m0[i] = f0[i] < level ? 1 : 0; const strokeSrc = lineWidth(m0, w, h), bl = aliased ? clamp((strokeSrc - 1.5) * 0.35, 0, 0.7) : 0; if (bl) F = blur(F, W, H, bl * u);
    // all ink edges, where the picture crosses half-way
    const minArea = Math.max(0.4, 2 + (5 - detail) * 0.4) * u * u, minPer = Math.max(2.5, 3 - (detail - 5) * 0.3) * u;
    const raw = contoursIso(F, W, H, level).map(l => l.map(q => [clamp(q[0], 0, W), clamp(q[1], 0, H)])); const loops = raw.filter(l => Math.abs(area(l)) >= minArea && lenOf(l) >= minPer).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
    // ---- the outside cut ----
    // low-resolution ink mask just to find out whether the design is one piece (or several parts that need joining)
    const f = Math.max(1, Math.ceil(Math.max(W, H) / 1100)), wl = Math.ceil(W / f), hl = Math.ceil(H / f), NL = wl * hl, ink = new Uint8Array(NL);
    for (let y = 0; y < H; y++) { const yl = (y / f) | 0; for (let x = 0; x < W; x++) if (F[y * W + x] < level) ink[yl * wl + ((x / f) | 0)] = 1; }
    const bg = new Uint8Array(NL), st = []; const push = i => { if (!ink[i] && !bg[i]) { bg[i] = 1; st.push(i); } };
    for (let x = 0; x < wl; x++) { push(x); push((hl - 1) * wl + x); } for (let y = 0; y < hl; y++) { push(y * wl); push(y * wl + wl - 1); }
    while (st.length) { const p = st.pop(), x = p % wl; if (x > 0) push(p - 1); if (x < wl - 1) push(p + 1); if (p >= wl) push(p - wl); if (p < NL - wl) push(p + wl); }
    let region = fillHoles(inv(bg), wl, hl); const minPartL = Math.max(12, NL * 0.0015); let parts = keepBig(region, wl, hl, minPartL); const lwL = lineWidth(invert ? inv(ink) : ink, wl, hl), lw = lwL * f;   // width of the drawn LINES (dark), also when the shapes are light on dark
    // one piece: its outer edge is the cut line (and is not etched twice). Pieces close together (leaves, a ground strip...) are joined into one cut line the way v5.11 did.
    // Pieces far apart: no cut is made here - Make cut (Size & cut) goes round them with your own settings, and nothing is thrown away.
    let blob = null;
    for (const k of [1.5, 2.5, 4]) { if (parts <= 1) break; const c = fillHoles(close(region, wl, hl, lwL * k), wl, hl), n = comps(c, wl, hl, minPartL).big; if (n < parts) { region = c; parts = keepBig(region, wl, hl, minPartL); blob = region; } }
    let cutLoop = null, dropped = [], etchLoops = loops, cutTol = null;
    if (parts <= 1 && !blob && loops.length) { cutLoop = loops[0]; etchLoops = loops.slice(1); dropped.push(cutLoop); }
    else if (parts <= 1 && blob) { // joined: cut round the joined shape, ink loops lying on it are not etched twice
      const cf = new Float32Array(NL); for (let i = 0; i < NL; i++) cf[i] = region[i] ? 0 : 1;
      const bl = contoursIso(blur(cf, wl, hl, 0.35), wl, hl, 0.5).filter(l => Math.abs(area(l)) > minPartL).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
      if (bl[0]) { cutLoop = bl[0].map(q => [q[0] * f, q[1] * f]); cutTol = f;
        const cutPts = []; for (let i = 1; i < cutLoop.length; i++) { const a = cutLoop[i - 1], b = cutLoop[i], n = Math.max(1, Math.ceil(D(a, b) / f)); for (let k = 0; k < n; k++) cutPts.push([(a[0] + (b[0] - a[0]) * k / n) / f, (a[1] + (b[1] - a[1]) * k / n) / f]); }
        const dc = edtPts(cutPts, wl, hl), dcut = q => { const x = clamp(Math.floor(q[0] / f), 0, wl - 1), y = clamp(Math.floor(q[1] / f), 0, hl - 1); return Math.sqrt(dc[y * wl + x]); }, near = Math.max(1.2, Math.min(lwL * 0.35, 6)) + 1.3;   // + the low-resolution mask is up to one of its pixels fatter
        etchLoops = []; for (const l of loops) { let sm = 0, n = 0, c2 = 0; for (let i = 0; i < l.length; i += Math.max(1, (l.length / 80) | 0)) { const d = dcut(l[i]); sm += d; n++; if (d < near) c2++; } if (n && sm / n < near && c2 / n > 0.7) dropped.push(l); else etchLoops.push(l); } } }
    // ---- fit curves and straight lines, sharp corners kept ----
    const aliasPad = aliased ? 1 + 1.8 * Math.min(1, strokeSrc / 4) : 1, tolSrc = clamp(0.2 * aliasPad * (1 + (5 - detail) * 0.18), 0.09, 0.9), tol = Math.max(0.3, tolSrc * u), arm = clamp((0.85 + (aliased ? 0.8 * bl / 0.7 : 0)) * u, 2.2, 8), cornerDeg = clamp(30 + (aliased ? 8 * bl / 0.7 : 0) + (5 - cornerS) * 2.2, 14, 60);
    const opt = { tol, lineTol: tol * 1.15, arm, corner: cornerDeg, smooth: 0.7, minStraight: Math.max(9, 3 * u), straightDev: Math.max(0.3, tol * 0.5) };
    const fit = (l, o2) => { const s = sharpen(l, u, arm, cornerDeg, bl), p = BZ.fromPolyline(s.pts, Object.assign({ closed: true }, opt, o2 || {}, { forced: s.forced })); return p && p.n.length >= 2 ? p : null; };
    const paths = []; for (const l of etchLoops) { const p = fit(l); if (p) paths.push(p); }
    const cuts = []; if (cutLoop) { const p = cutTol ? fit(cutLoop, { tol: cutTol * 0.9, lineTol: cutTol, arm: Math.max(arm, cutTol * 2), smooth: cutTol * 1.2, corner: 38, minStraight: cutTol * 6, straightDev: cutTol * 0.5 }) : fit(cutLoop, { tol: Math.max(0.25, tol * 0.8), lineTol: Math.max(0.3, tol), smooth: 0.7 }); if (p) { p.cut = true; cuts.push(p); } }
    const all = paths.concat(cuts), sc = nd => { nd.x *= back; nd.y *= back; if (nd.i) nd.i = [nd.i[0] * back, nd.i[1] * back]; if (nd.o) nd.o = [nd.o[0] * back, nd.o[1] * back]; };
    for (const p of all) for (const nd of p.n) sc(nd);
    return { paths: all, lw: lw * back, darkBg, mode: invert ? (darkBg ? 'auto' : 'light') : mode, parts, w: img.w, h: img.h, ms: Date.now() - t0, gaps: 0, nodes: BZ.countNodes(paths), cutNodes: BZ.countNodes(cuts), solids: 0, engine: 'exact', clean: S.clean, aliased, up: u,
      dropped: opts.keepDropped ? dropped.map(l => l.map(q => [q[0] * back, q[1] * back])) : undefined, dbg: opts.debug ? { w: W, h: H, level, wl, hl, f, region, parts, lwL, blob: !!blob, invert } : null }; }
  // ---- v5.12 CENTRE LINE: one line down the middle of every pen stroke (for hair-thin drawings, where an outline would be a double line) ----
  function centreArt(img, opts = {}) { const t0 = Date.now(), detail = clamp(+opts.detail || 5, 1, 10), cornerS = clamp(+opts.corners || 5, 1, 10);
    const P = prep(img, 3000); const w0 = P.w, h0 = P.h, g0 = grey(P.d, w0, h0), S = bwStats(g0, w0, h0), lv0 = S.level;
    let ring = 0, rn = 0; for (let x = 0; x < w0; x++) { ring += (g0[x] < lv0) + (g0[(h0 - 1) * w0 + x] < lv0); rn += 2; } for (let y = 1; y < h0 - 1; y++) { ring += (g0[y * w0] < lv0) + (g0[y * w0 + w0 - 1] < lv0); rn += 2; }
    const mode = opts.mode === 'normal' || opts.mode === 'light' ? opts.mode : opts.mode === 'auto' ? 'auto' : opts.invert ? 'light' : 'auto', darkBg = mode === 'auto' && ring / rn > 0.6 && S.dark > 0.4, invert = mode === 'light' || darkBg;
    const f0 = invert ? g0.map(v => 1 - v) : g0, inkV = invert ? 1 - S.hi : S.lo, paperV = invert ? 1 - S.lo : S.hi, lvl = inkV + 0.64 * (paperV - inkV);   // ink = at least about a third covered, so faint hairlines are kept
    const big = Math.max(w0, h0); let u = clamp(Math.round(2400 / big), 1, 4); if (u < 2 && big <= 1800) u = 2; while (u > 1 && w0 * h0 * u * u > 4.4e6) u--;
    const F = u > 1 ? cubicUp(f0, w0, h0, u) : f0, w = w0 * u, h = h0 * u, N = w * h, back = 1 / (P.sc * u), E = new Uint8Array(N); for (let i = 0; i < N; i++) E[i] = F[i] < lvl ? 1 : 0;
    const lwSrc = lineWidth(E, w, h) / u;
    thin(E, w, h); tidySkeleton(E, w, h);
    const px = u, gr = skelGraph(E, w, h), arm = 3 * px, minL = (9 - detail * 0.7) * px;
    mergeDeg2(gr); prune(gr, minL * 0.35, minL * 0.6); collapseClose(gr, 1.5 * px); mergeDeg2(gr); const gaps = closeGaps(gr, (1.5 + detail * 0.25) * px, arm); mergeDeg2(gr); prune(gr, minL * 0.35, minL * 0.6);
    const sm = Math.max(1, Math.round(0.7 * px)), tol = (0.3 + (10 - detail) * 0.03) * px, corner = 38 - cornerS * 1.6, paths = [];
    const smooth = (pts, closed) => { if (pts.length < 5 || sm < 1) return pts; const n = pts.length, out = []; for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) { out.push(pts[i]); continue; }
        let sx = 0, sy = 0, c = 0; for (let k = -sm; k <= sm; k++) { let j = i + k; if (closed) j = (j + n) % n; else if (j < 0 || j >= n) continue; sx += pts[j][0]; sy += pts[j][1]; c++; } out.push([sx / c, sy / c]); } return out; };
    for (const c of chains(gr, arm, 40)) { const L = plen(c.pts); if (L < minL * 0.5) continue; const q = c.pts.map(a => [a[0] + 0.5, a[1] + 0.5]);
      const p = BZ.fromPolyline(smooth(q, c.closed), { tol, lineTol: tol * 1.2, arm, corner, smooth: arm * 0.4, minStraight: 8 * px, closed: c.closed, forced: [] }); if (!p) continue; paths.push(p); }
    for (const p of paths) for (const nd of p.n) { nd.x *= back; nd.y *= back; if (nd.i) nd.i = [nd.i[0] * back, nd.i[1] * back]; if (nd.o) nd.o = [nd.o[0] * back, nd.o[1] * back]; }
    return { paths, lw: lwSrc / P.sc, darkBg, mode: invert ? (darkBg ? 'auto' : 'light') : mode, parts: 1, w: img.w, h: img.h, ms: Date.now() - t0, gaps, nodes: BZ.countNodes(paths), cutNodes: 0, solids: 0, engine: 'centre', clean: S.clean, up: u, dbg: null }; }
  // =====================================================================================================================
  // v5.15 SHARP - a tracer that keeps straight lines straight, corners sharp and misses nothing.
  //   * every stroke is measured: hair-thin pen lines (< ~2.7 px) get ONE centre line, thicker strokes and filled shapes get their exact outline
  //   * both kinds are rebuilt from straight pieces: lines are fitted to the real pixels (sub-pixel), joined by their intersections (true corners),
  //     near-horizontal / vertical lines are made exactly horizontal / vertical; only genuinely curved runs become curves
  //   * nothing is filtered away at Detail 10; lower Detail simplifies (bigger tolerance, short bits dropped)
  // =====================================================================================================================
  const bil = (f, w, h, x, y) => { x -= 0.5; y -= 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, X0 = clamp(x0, 0, w - 1), X1 = clamp(x0 + 1, 0, w - 1), Y0 = clamp(y0, 0, h - 1) * w, Y1 = clamp(y0 + 1, 0, h - 1) * w;
    return (f[Y0 + X0] * (1 - tx) + f[Y0 + X1] * tx) * (1 - ty) + (f[Y1 + X0] * (1 - tx) + f[Y1 + X1] * tx) * ty; };
  const erC = (m, w, h) => { const o = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = m[i] & m[i - 1] & m[i + 1] & m[i - w] & m[i + w]; } return o; };
  const diC = (m, w, h) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = m[i] | (x > 0 ? m[i - 1] : 0) | (x < w - 1 ? m[i + 1] : 0) | (y > 0 ? m[i - w] : 0) | (y < h - 1 ? m[i + w] : 0); } return o; };
  // ink field: 1 = full ink, 0 = paper (light, evened out, polarity decided)
  function inkField(img, opts) { const P = prep(img, 3000), w = P.w, h = P.h; let g0 = grey(P.d, w, h);
    const bd = []; for (let x = 0; x < w; x += 3) { bd.push(g0[x], g0[(h - 1) * w + x]); } for (let y = 0; y < h; y += 3) { bd.push(g0[y * w], g0[y * w + w - 1]); } bd.sort((a, b) => a - b); const med = bd[bd.length >> 1] || 1;
    if (med > 0.3) { const bg = paperBg(g0, w, h); let lo = 9, hi = 0; for (let i = 0; i < bg.length; i += 97) { lo = Math.min(lo, bg[i]); hi = Math.max(hi, bg[i]); }
      if (hi - lo > 0.07 || hi < 0.8) { const o = new Float32Array(g0.length); for (let i = 0; i < o.length; i++) o[i] = Math.min(1, g0[i] / Math.max(0.05, bg[i])); g0 = o; } }
    const S = bwStats(g0, w, h); let ring = 0, rn = 0; const lv = S.level;
    for (let x = 0; x < w; x++) { ring += (g0[x] < lv) + (g0[(h - 1) * w + x] < lv); rn += 2; } for (let y = 1; y < h - 1; y++) { ring += (g0[y * w] < lv) + (g0[y * w + w - 1] < lv); rn += 2; }
    const mode = opts.mode === 'normal' || opts.mode === 'light' ? opts.mode : opts.mode === 'auto' ? 'auto' : opts.invert ? 'light' : 'auto', darkBg = mode === 'auto' && ring / rn > 0.6 && S.dark > 0.4, invert = mode === 'light' || darkBg;
    const f0 = invert ? g0.map(v => 1 - v) : g0; let inkV = invert ? 1 - S.hi : S.lo; const paperV = invert ? 1 - S.lo : S.hi; { const pq = percentile(f0, 0.004); if (pq < inkV && paperV - pq > 0.2) inkV = pq; }
    const den = Math.max(0.1, paperV - inkV), d = new Float32Array(f0.length);
    for (let i = 0; i < d.length; i++) d[i] = clamp((paperV - f0[i]) / den, 0, 1);
    return { d, w, h, sc: P.sc, S, invert, darkBg, mode: invert ? (darkBg ? 'auto' : 'light') : mode, aliased: S.soft < 0.25 }; }
  // measure every skeleton edge's pen width and split the ink into "thick" (outline) and "thin" (centre line) parts
  function splitInk(d, w, h, thr, dbgW) { const N = w * h, M = new Uint8Array(N), Mh = new Uint8Array(N); let any = 0; for (let i = 0; i < N; i++) { M[i] = d[i] > 0.4 ? 1 : 0; Mh[i] = d[i] > 0.5 ? 1 : 0; any |= M[i]; }
    if (!any) return { thick: null, thin: d, nThick: 0, nThin: 0, W: 0, Wthin: 1.5 };
    const thinW = [], Sk = M.slice(); thin(Sk, w, h); tidySkeleton(Sk, w, h); const gr = skelGraph(Sk, w, h), kind = new Uint8Array(N), widths = [];   // kind: 1 thin skeleton, 2 thick skeleton
    let nThick = 0, nThin = 0; const dg = degrees(gr);
    const EL = [];
    for (const e of gr.edges) { const p = e.pts, n = p.length, ws = [], k0 = n > 8 ? 2 : 0;
      for (let i = k0; i < n - k0; i++) { const a = p[Math.max(0, i - 2)], b = p[Math.min(n - 1, i + 2)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty); if (tl < 1e-6) continue; const nx = -ty / tl, ny = tx / tl; let s = bil(d, w, h, p[i][0], p[i][1]);
        for (const sg of [-1, 1]) for (let t = 0.5; t <= 7; t += 0.5) { const v = bil(d, w, h, p[i][0] + nx * t * sg, p[i][1] + ny * t * sg); if (v < 0.08) break; s += v; }
        ws.push(s * 0.5); }
      if (!ws.length) continue; ws.sort((a, b) => a - b); const W = ws[ws.length >> 1], short = n < 9, isThick = short ? (W >= thr + 0.7 && dg[e.a] === 1 && dg[e.b] === 1) : W >= thr; if (short && !isThick) continue; EL.push({ p, n, W, isThick, short }); }
    for (const { p, n, W, isThick } of EL) { if (dbgW) dbgW.push([Math.round(p[n >> 1][0]), Math.round(p[n >> 1][1]), n, +W.toFixed(2)]); if (n >= 6) widths.push([W, n]); if (isThick) nThick += n; else { nThin += n; thinW.push([W, n]); }
      for (const q of p) { const x = Math.floor(q[0]), y = Math.floor(q[1]); if (x >= 0 && y >= 0 && x < w && y < h) kind[y * w + x] = isThick ? 2 : 1; } }
    const wmed = a => { a.sort((x, y) => x[0] - y[0]); let t = 0, c = 0; for (const x of a) t += x[1]; for (const x of a) { c += x[1]; if (c >= t / 2) return x[0]; } return 1.5; }, Wthin = clamp(wmed(thinW), 1, 2.7);
    if (!nThick) return { thick: null, thin: d, nThick: 0, nThin, W: 0, Wthin };
    // thick body = ink at least 3 px wide, only the pieces that belong to a thick stroke
    let T0 = diC(erC(Mh, w, h), w, h); const c = comps(T0, w, h, 0), keep = new Uint8Array(c.sizes.length);
    for (let i = 0; i < N; i++) if (kind[i] === 2 && T0[i]) keep[c.lab[i]] = 1; for (let i = 0; i < N; i++) if (kind[i] === 2 && !T0[i]) { for (const o of [-1, 1, -w, w]) if (T0[i + o]) keep[c.lab[i + o]] = 1; }
    const has1 = new Uint8Array(c.sizes.length), seen = new Uint8Array(c.sizes.length); for (let i = 0; i < N; i++) if (T0[i]) { seen[c.lab[i]] = 1; if (kind[i] === 1) has1[c.lab[i]] = 1; } for (let k = 0; k < keep.length; k++) if (seen[k] && !has1[k]) keep[k] = 1;   // solid blobs (dots, stars, diamonds) have no skeleton edge of their own
    const body = new Uint8Array(N); for (let i = 0; i < N; i++) if (T0[i] && keep[c.lab[i]]) body[i] = 1; const bodyD = diC(body, w, h);
    // nearest-stroke labelling of the remaining ink (thin lines keep their own pixels, thick strokes theirs)
    const lab = new Uint8Array(N), q = new Int32Array(N); let qh = 0, qt = 0; for (let i = 0; i < N; i++) if (kind[i]) { lab[i] = kind[i]; q[qt++] = i; }
    while (qh < qt) { const p = q[qh++], x = p % w, y = (p / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (lab[j] || d[j] <= 0.06) continue; lab[j] = lab[p]; q[qt++] = j; } }
    const tk = new Float32Array(N), tn = new Float32Array(N); for (let i = 0; i < N; i++) { const isT = body[i] || lab[i] === 2 || (bodyD[i] && !(lab[i] === 1 && d[i] >= 0.5)); if (d[i] > 0) { if (isT) tk[i] = d[i]; else tn[i] = d[i]; } }
    widths.sort((a, b) => a[0] - b[0]); let tot = 0, acc = 0; for (const x of widths) tot += x[1]; let Wm = 0; for (const x of widths) { acc += x[1]; if (acc >= tot / 2) { Wm = x[0]; break; } }
    return { thick: tk, thin: tn, nThick, nThin, W: Wm, Wthin }; }
  // ---- fit one centre-line chain with straight pieces + curves ----
  const isect = (A, B) => { const det = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(det) < 0.05) return null; const t = ((B.c[0] - A.c[0]) * B.d[1] - (B.c[1] - A.c[1]) * B.d[0]) / det; return [A.c[0] + A.d[0] * t, A.c[1] + A.d[1] * t]; };
  const projOn = (L, q) => { const t = (q[0] - L.c[0]) * L.d[0] + (q[1] - L.c[1]) * L.d[1]; return [L.c[0] + L.d[0] * t, L.c[1] + L.d[1] * t]; };
  const angB = (A, B) => Math.acos(Math.min(1, Math.abs(A.d[0] * B.d[0] + A.d[1] * B.d[1]))) * 180 / Math.PI;
  const perp = (L, q) => Math.abs((q[0] - L.c[0]) * -L.d[1] + (q[1] - L.c[1]) * L.d[0]);
  // P: points (source px), rel: 1 = trustworthy (away from junctions). Returns BZ-style nodes or null.
  function fitChain(P, rel, closed, o) { const n = P.length; if (n < 2) return null; const tau = o.tau, lw = o.lw; let P2 = P, R2 = Array.from(rel), wrapGap = false;
    if (closed) { let s = -1; for (let i = 0; i < n; i++) if (!rel[i]) { s = i; break; }
      if (s >= 0) { P2 = P.slice(s).concat(P.slice(0, s)); R2 = Array.from(rel.slice(s)).concat(Array.from(rel.slice(0, s))); wrapGap = true; }
      else { let bi = 0, bd = -1; for (let i = 0; i < n; i++) { const dd = D(P[i], P[0]); if (dd > bd) { bd = dd; bi = i; } } P2 = P.slice(bi).concat(P.slice(0, bi)); P2.push(P2[0]); R2 = new Array(P2.length).fill(1); } }
    const m = P2.length, runs = []; for (let i = 0; i < m;) { if (!R2[i]) { i++; continue; } let j = i; while (j + 1 < m && R2[j + 1]) j++; runs.push([i, j]); i = j + 1; }
    if (!runs.length) return null;
    const segs = []; runs.forEach((r, ri) => { let br = [r[0], r[1]], st = [[r[0], r[1]]];
      if (closed && !wrapGap && r[0] === 0 && r[1] === m - 1) { let fm = 1, fd = -1; for (let i = 1; i < m - 1; i++) { const dd = D(P2[i], P2[0]); if (dd > fd) { fd = dd; fm = i; } } br = [0, fm, m - 1]; st = [[0, fm], [fm, m - 1]]; }
      while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; let mx = -1, mi = -1; const A = P2[a], B = P2[b], vx = B[0] - A[0], vy = B[1] - A[1], L = Math.hypot(vx, vy) || 1;
        for (let i = a + 1; i < b; i++) { const e = Math.abs((P2[i][0] - A[0]) * vy - (P2[i][1] - A[1]) * vx) / L; if (e > mx) { mx = e; mi = i; } } if (mx > tau) { br.push(mi); st.push([a, mi], [mi, b]); } }
      br.sort((x, y) => x - y); for (let k = 0; k + 1 < br.length; k++) segs.push({ rg: [[br[k], br[k + 1]]], run: ri }); });
    const joint = (i, side) => { const j = side ? i + 1 : i - 1; if (j >= 0 && j < segs.length) return segs[j].run === segs[i].run ? 1 : 2; if (!closed) return 0; return wrapGap ? 2 : 1; };
    const trimOf = t => t === 1 ? lw * 0.9 + 0.6 : t === 2 ? 0.3 : 0;
    const ptsOf = s => { const out = []; for (const [a, b] of s.rg) for (let k = a; k <= b; k++) out.push(P2[k]); return out; };
    const fitSeg = i => { const s = segs[i], pp = ptsOf(s), t0 = trimOf(joint(i, 0)), t1 = trimOf(joint(i, 1)); let tot = 0; const c = [0]; for (let k = 1; k < pp.length; k++) { tot += D(pp[k], pp[k - 1]); c.push(tot); }
      let sel = pp; if (t0 || t1) { const q = pp.filter((_, k) => c[k] >= t0 && c[k] <= tot - t1); if (q.length >= 3 && tot - t0 - t1 >= 1.2) sel = q; }
      s.pp = pp; s.first = pp[0]; s.last = pp[pp.length - 1]; s.len = D(s.first, s.last); s.line = sel.length >= 2 ? fitLine(sel) : { c: pp[0], d: [1, 0], rms: 0 }; if (sel.length === 2 || s.len < 1e-6) { const v = [s.last[0] - s.first[0], s.last[1] - s.first[1]], l = Math.hypot(v[0], v[1]) || 1; s.line = { c: [(s.first[0] + s.last[0]) / 2, (s.first[1] + s.last[1]) / 2], d: [v[0] / l, v[1] / l], rms: 0 }; } };
    segs.forEach((_, i) => fitSeg(i));
    const cutL = lw * 2 + 2.5; let guard = 0, ch = true;
    while (ch && guard++ < 80) { ch = false;
      for (let i = 0; i + 1 < segs.length && !ch; i++) { const s = segs[i], t = segs[i + 1];
        if (s.len < 2 || t.len < 2) continue; if (angB(s.line, t.line) < 6) { const comb = s.pp.concat(t.pp), tl = fitLine(comb); let mxd = 0; for (const q of comb) mxd = Math.max(mxd, perp(tl, q)); if (mxd <= tau * 1.5) { segs.splice(i, 2, { rg: s.rg.concat(t.rg), run: s.run }); fitSeg(i); if (i > 0) fitSeg(i - 1); if (i + 1 < segs.length) fitSeg(i + 1); ch = true; } } }
      for (let i = 1; i + 1 < segs.length && !ch; i++) for (const k of [1, 2, 3]) { if (i + k >= segs.length) break; let tot = 0, same = true; for (let q = 0; q < k; q++) { tot += segs[i + q].len; if (segs[i + q].run !== segs[i - 1].run || segs[i + q].run !== segs[i + k].run) same = false; }
        const pv = segs[i - 1], nx = segs[i + k]; if (!same || tot > cutL * (k === 1 ? 1 : k === 2 ? 1.3 : 1.6) || pv.len < 3 || nx.len < 3 || angB(pv.line, nx.line) < 20) continue;
        segs.splice(i, k); fitSeg(i - 1); fitSeg(i); ch = true; break; } }
    // snap to exact horizontal / vertical where the pixels allow it
    for (const s of segs) { if (s.len < 6) continue; const L = s.line, ax = Math.abs(L.d[1]) < Math.abs(L.d[0]) ? [1, 0] : [0, 1], ang = Math.acos(Math.min(1, Math.abs(L.d[0] * ax[0] + L.d[1] * ax[1]))) * 180 / Math.PI; if (ang > o.snapDeg) continue;
      let mxd = 0; for (const q of s.pp) mxd = Math.max(mxd, perp({ c: L.c, d: ax }, q)); if (mxd <= tau * 1.4 + 0.12) s.line = { c: L.c, d: ax, rms: L.rms }; }
    for (const s of segs) if ((s.last[0] - s.first[0]) * s.line.d[0] + (s.last[1] - s.first[1]) * s.line.d[1] < 0) s.line = { c: s.line.c, d: [-s.line.d[0], -s.line.d[1]], rms: s.line.rms };
    // curves: runs of short pieces turning the same way by small angles
    const turn = (A, B) => Math.atan2(A.d[0] * B.d[1] - A.d[1] * B.d[0], A.d[0] * B.d[0] + A.d[1] * B.d[1]) * 180 / Math.PI, cur = new Array(segs.length).fill(0);
    for (let i = 0; i + 2 < segs.length;) { const minC = Math.max(4, lw * 2.5); if (segs[i].len > o.curveLen || segs[i].len < minC) { i++; continue; } let j = i, sgn = 0; while (j + 1 < segs.length && segs[j + 1].len <= o.curveLen && segs[j + 1].len >= minC && segs[j + 1].run === segs[i].run) { const t = turn(segs[j].line, segs[j + 1].line); if (Math.abs(t) > 42) break; if (Math.abs(t) > 3) { if (sgn && Math.sign(t) !== sgn) break; sgn = Math.sign(t); } j++; }
      if (j - i >= 2 && sgn) { for (let k = i; k <= j; k++) cur[k] = 1; i = j + 1; } else i++; }
    // items
    const items = []; for (let i = 0; i < segs.length;) { if (cur[i]) { let j = i; while (j + 1 < segs.length && cur[j + 1]) j++; const pts = []; for (let k = i; k <= j; k++) for (const q of segs[k].pp) if (!pts.length || D(pts[pts.length - 1], q) > 1e-9) pts.push(q); items.push({ curve: pts, first: pts[0], last: pts[pts.length - 1], t0: joint(i, 0), t1: joint(j, 1) }); i = j + 1; }
      else { items.push({ line: segs[i].line, first: segs[i].first, last: segs[i].last, t0: joint(i, 0), t1: joint(i, 1) }); i++; } }
    const N = items.length; if (!N) return null;
    const vert = (A, B, type) => { if (A.line && B.line) { const ang = angB(A.line, B.line), I = ang >= 6 ? isect(A.line, B.line) : null, jm = type === 2 ? lw * 3 + 6 : lw * 2 + 2.5;
        if (I && D(I, A.last) <= jm && D(I, B.first) <= jm) return [I]; const a = projOn(A.line, A.last), b = projOn(B.line, B.first); return D(a, b) < 0.25 ? [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]] : [a, b]; }
      if (A.line) return [projOn(A.line, B.first)]; if (B.line) return [projOn(B.line, A.last)]; return [[(A.last[0] + B.first[0]) / 2, (A.last[1] + B.first[1]) / 2]]; };
    const wrap = closed && N >= 1, Jn = []; // joints
    for (let k = 0; k <= N; k++) { if (k === 0) Jn.push(wrap ? vert(items[N - 1], items[0], items[0].t0) : [items[0].line ? projOn(items[0].line, items[0].first) : items[0].first]);
      else if (k === N) Jn.push(wrap ? Jn[0] : [items[N - 1].line ? projOn(items[N - 1].line, items[N - 1].last) : items[N - 1].last]); else Jn.push(vert(items[k - 1], items[k], items[k].t0)); }
    const mk = q => ({ x: q[0], y: q[1], i: null, o: null, s: 0 }), out = []; let pendIn = null;
    for (let k = 0; k < N; k++) { const first = out.length; for (const q of Jn[k]) out.push(mk(q)); if (pendIn && out[first]) { out[first].i = pendIn; pendIn = null; } const it = items[k];
      if (it.curve) { const a = out[out.length - 1], b = Jn[k + 1][0], pp = it.curve.slice(); pp[0] = [a.x, a.y]; pp[pp.length - 1] = b;
        const bp = pp.length >= 4 ? BZ.fromPolyline(pp, { closed: false, tol: tau * 1.1, lineTol: tau * 1.1, arm: 3, corner: 85, smooth: 0.6, minStraight: 1e6 }) : null;
        if (bp && bp.n.length >= 2) { const bn = bp.n; a.o = bn[0].o; for (let q = 1; q < bn.length - 1; q++) out.push({ x: bn[q].x, y: bn[q].y, i: bn[q].i, o: bn[q].o, s: bn[q].s }); pendIn = bn[bn.length - 1].i; } } }
    if (!wrap) { const first = out.length; for (const q of Jn[N]) out.push(mk(q)); if (pendIn && out[first]) out[first].i = pendIn; } else if (pendIn) out[0].i = pendIn;
    const res = []; for (const nd of out) { const l = res[res.length - 1]; if (l && Math.abs(l.x - nd.x) < 1e-6 && Math.abs(l.y - nd.y) < 1e-6 && !l.o && !nd.i) { if (nd.o) l.o = nd.o; continue; } res.push(nd); }
    if (wrap && res.length > 1) { const a = res[0], b = res[res.length - 1]; if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && !b.o) { if (b.i) a.i = b.i; res.pop(); } }
    return res.length >= 2 ? { n: res, z: !!wrap } : null; }
  // ---- thin pen lines: one centre line each ----
  function thinTrace(td, w, h, o) { const detail = o.detail, big = Math.max(w, h); let u = clamp(Math.round(2400 / big), 2, 4); while (u > 1 && w * h * u * u > 5.2e6) u--;
    const U = cubicUp(td, w, h, u), W = w * u, H = h * u, N = W * H, E = new Uint8Array(N); for (let i = 0; i < N; i++) E[i] = U[i] > 0.25 ? 1 : 0;
    keepBig(E, W, H, u * u * (0.5 + (10 - detail) * 0.35)); thin(E, W, H); tidySkeleton(E, W, H);
    const px = u, arm = 3 * px, minL = (9 - detail * 0.7) * px, gr = skelGraph(E, W, H);
    mergeDeg2(gr); prune(gr, minL * 0.35, minL * 0.6); collapseClose(gr, 1.5 * px); mergeDeg2(gr); const gaps = closeGaps(gr, (1.2 + detail * 0.2) * px, arm); mergeDeg2(gr); prune(gr, minL * 0.35, minL * 0.6);
    const deg = degrees(gr), J = []; gr.nodes.forEach((nd, i) => { if (deg[i] >= 3) J.push([nd.x / u, nd.y / u]); });
    const lw = o.lw, zone = lw * 0.5 + 1.1, alias = o.aliased ? 2.2 : 1, tau = (0.2 + (10 - detail) * 0.07) * alias, snapDeg = 0.8 + (10 - detail) * 0.15, paths = [];
    const cell = 8, gmap = new Map(); for (const q of J) { const k = (q[0] / cell | 0) + ',' + (q[1] / cell | 0); if (!gmap.has(k)) gmap.set(k, []); gmap.get(k).push(q); }
    const nearJ = (x, y) => { const cx = x / cell | 0, cy = y / cell | 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = gmap.get((cx + a) + ',' + (cy + b)); if (l) for (const q of l) if (Math.hypot(q[0] - x, q[1] - y) < zone) return true; } return false; };
    const sample = (x, y) => bil(U, W, H, x * u, y * u);
    for (const c of chains(gr, arm, 40)) { const raw = c.pts; if (raw.length < 2) continue; let P = [], prev = null; for (const a of raw) { const q = [a[0] / u, a[1] / u]; if (prev && Math.abs(q[0] - prev[0]) + Math.abs(q[1] - prev[1]) < 1e-6) continue; P.push(q); prev = q; }
      if (c.closed && P.length > 2 && D(P[0], P[P.length - 1]) < 1e-6) P.pop(); const n = P.length; if (n < 2) continue;
      // sub-pixel ridge: slide each point across the line to the centre of its ink profile
      const R = P.map((q, i) => { const a = P[Math.max(0, i - 4)], b = P[Math.min(n - 1, i + 4)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty); if (tl < 1e-6) return q; tx /= tl; ty /= tl; const nx = -ty, ny = tx; let sw = 0, st = 0;
        for (const sg of [-1, 1]) for (let t = sg > 0 ? 0 : 0.2; t <= 1.8; t += 0.2) { const v = sample(q[0] + nx * t * sg, q[1] + ny * t * sg); if (v < 0.1) break; sw += v - 0.1; st += (v - 0.1) * t * sg; }
        if (sw < 1e-6) return q; const sh = st / sw; return Math.abs(sh) < 1.5 ? [q[0] + nx * sh, q[1] + ny * sh] : q; });
      const rel = new Uint8Array(n); for (let i = 0; i < n; i++) rel[i] = nearJ(P[i][0], P[i][1]) ? 0 : 1;
      const fc = fitChain(R, rel, !!c.closed, { tau, lw, snapDeg, curveLen: 16 }); if (o.dbg) o.dbg.push({ n, closed: !!c.closed, rel: rel.reduce((a, b) => a + b, 0), a: P[0], b: P[n - 1], fc: !!fc }); if (!fc) continue;
      const nd = fc.n; let len = 0; for (let i = 1; i < nd.length; i++) len += D([nd[i].x, nd[i].y], [nd[i - 1].x, nd[i - 1].y]); if (len < (9 - detail) * 0.35 + 0.4 && !fc.z) continue;
      paths.push({ n: nd, z: fc.z, thinLine: true, ju: [!c.closed && nearJ(P[0][0], P[0][1]), !c.closed && nearJ(P[n - 1][0], P[n - 1][1])] }); }
    return { paths, gaps, up: u, field: (x, y) => bil(td, w, h, x, y) }; }
  // ---- ends: a loose end of a thin line runs to the line it meets, or to where the ink really stops ----
  function finishEnds(paths, targets, field, o) { const lw = o.lw, maxExt = lw * 1.5 + 3, segsT = [];
    const flat = (p) => BZ.flatten(p, 0.3); targets.forEach((p, ti) => { const f = flat(p); for (let i = 0; i + 1 < f.length; i++) segsT.push({ a: f[i], b: f[i + 1], own: p }); if (p.z && f.length > 1) segsT.push({ a: f[f.length - 1], b: f[0], own: p }); });
    for (const p of paths) { if (p.z || p.n.length < 2) continue;
      for (const end of [0, 1]) { const nd = end ? p.n[p.n.length - 1] : p.n[0], nb = end ? p.n[p.n.length - 2] : p.n[1]; let dx, dy; const hnd = end ? nd.i : nd.o; if (hnd) { dx = nd.x - hnd[0]; dy = nd.y - hnd[1]; } else { dx = nd.x - nb.x; dy = nd.y - nb.y; }
        const dl = Math.hypot(dx, dy); if (dl < 1e-6) continue; dx /= dl; dy /= dl;
        let best = null; for (const s of segsT) { if (s.own === p) continue; const ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], den = dx * ey - dy * ex, sl = Math.hypot(ex, ey); if (sl < 1e-6 || Math.abs(den) / sl < 0.35) continue;   // not within 20 degrees of parallel
          const t = ((s.a[0] - nd.x) * ey - (s.a[1] - nd.y) * ex) / den, u2 = ((s.a[0] - nd.x) * dy - (s.a[1] - nd.y) * dx) / den; if (t < -1.2 || t > maxExt || u2 < -0.5 / sl || u2 > 1 + 0.5 / sl) continue; if (!best || Math.abs(t) < Math.abs(best.t)) best = { t, pt: [nd.x + dx * t, nd.y + dy * t] }; }
        let tgt = best ? best.t : null;
        if (tgt == null) { // where the ink really stops
          let ref = []; for (let t = -2; t <= -0.6; t += 0.4) ref.push(field(nd.x + dx * t, nd.y + dy * t)); ref.sort((a, b) => a - b); const vref = ref[ref.length >> 1]; if (vref < 0.2) continue; let tt = -1.5, last = null;
          for (let t = -1.5; t <= 2.6; t += 0.1) { const v = field(nd.x + dx * t, nd.y + dy * t); if (v >= vref * 0.5) { last = t; } else if (last != null && t > last + 0.45) break; }
          if (last == null) continue; const v0 = field(nd.x + dx * last, nd.y + dy * last), v1 = field(nd.x + dx * (last + 0.1), nd.y + dy * (last + 0.1)); tt = last + (v0 === v1 ? 0 : clamp((v0 - vref * 0.5) / (v0 - v1), 0, 1) * 0.1); tgt = tt; }
        if (Math.abs(tgt) > 3.4) continue; nd.x += dx * tgt; nd.y += dy * tgt; if (hnd) { hnd[0] += dx * tgt; hnd[1] += dy * tgt; } } } }
  // ---- thick outlines: exact horizontal / vertical where the picture says so, edges placed by the real pixel grey levels ----
  function polishThick(paths, d, w, h, o) { const snapDeg = o.snapDeg; let moved = 0;
    for (const p of paths) { const n = p.n, M = n.length; if (M < 3) continue; const segN = p.z ? M : M - 1, L = new Array(segN).fill(null);
      for (let k = 0; k < segN; k++) { const a = n[k], b = n[(k + 1) % M]; if (a.o || b.i) continue; const vx = b.x - a.x, vy = b.y - a.y, len = Math.hypot(vx, vy); if (len < 5) continue; let dx = vx / len, dy = vy / len, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const ax = Math.abs(dx) > Math.abs(dy) ? [1, 0] : [0, 1], ang = Math.acos(Math.min(1, Math.abs(dx * ax[0] + dy * ax[1]))) * 180 / Math.PI; let snapped = false;
        if (ang <= snapDeg && len * Math.sin(ang * Math.PI / 180) <= 0.7) { dx = ax[0] * Math.sign(vx * ax[0] + vy * ax[1] || 1); dy = ax[1] * Math.sign(vx * ax[0] + vy * ax[1] || 1); snapped = true; }
        // edge position from the grey levels along the normal (ink side found from the ends of the profile)
        let line = { c: [cx, cy], d: [dx, dy], snapped };
        if (len >= 7 && o.refine) { const nx = -dy, ny = dx, shifts = []; for (let s = 1.5; s <= len - 1.5; s += 1) { const bx = a.x + (b.x - a.x) * s / len, by = a.y + (b.y - a.y) * s / len, T = 2.4, sample = t => bil(d, w, h, bx + nx * t, by + ny * t);
            const lo = sample(-T), hi = sample(T); if (Math.abs(hi - lo) < 0.6) continue; let sum = 0; for (let t = -T; t < T - 1e-9; t += 0.2) sum += (sample(t) + sample(t + 0.2)) * 0.1;
            const e = hi > lo ? T - sum : -T + sum; shifts.push(e); }
          if (shifts.length >= 3) { shifts.sort((x, y) => x - y); const md = shifts[shifts.length >> 1]; const nxv = -dy, nyv = dx; if (Math.abs(md) < 0.75) { // measured edge position relative to the current line (through the start point)
              const cur = 0; line = { c: [cx + nxv * (md - cur), cy + nyv * (md - cur)], d: [dx, dy], snapped, refined: true }; } } }
        L[k] = line; }
      const nodeNew = n.map((nd, i) => { const kp = (i - 1 + M) % M, kn = i % M, lp = (p.z || i > 0) ? L[kp] : null, ln = (p.z || i < M - 1) ? L[kn] : null; if (lp && ln) { const I = isect(lp, ln); if (I && angB(lp, ln) >= 12 && D(I, [nd.x, nd.y]) < 2.2) return I; }
        const one = ln || lp; if (one && !(ln && lp)) return projOn(one, [nd.x, nd.y]); if (lp && ln) { const a1 = projOn(lp, [nd.x, nd.y]), a2 = projOn(ln, [nd.x, nd.y]); return [(a1[0] + a2[0]) / 2, (a1[1] + a2[1]) / 2]; } return null; });
      n.forEach((nd, i) => { const q = nodeNew[i]; if (!q) return; const dx = q[0] - nd.x, dy = q[1] - nd.y; if (Math.hypot(dx, dy) > 2.5) return; nd.x = q[0]; nd.y = q[1]; if (nd.i) { nd.i[0] += dx; nd.i[1] += dy; } if (nd.o) { nd.o[0] += dx; nd.o[1] += dy; } moved++; }); }
    return moved; }
  function sharpArt(img, opts = {}) { const t0 = Date.now(), detail = clamp(6 + 0.4 * clamp(+opts.detail || 5, 1, 10), 1, 10), // v5.15: the slider only trims the very smallest specks; the default (5) already keeps every real line and dash, 10 keeps everything
     cornerS = clamp(+opts.corners || 5, 1, 10);
    const F = inkField(img, opts), d = F.d, w = F.w, h = F.h, sp = splitInk(d, w, h, 2.4, opts.dbgW), back = 1 / F.sc; let paths = [], parts = 1, gaps = 0, cutNodes = 0, up = 1;
    const snapDeg = 0.8 + (10 - detail) * 0.15, lwT = sp.Wthin || 1.5;
    if (sp.thick) { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = Math.round((1 - sp.thick[i]) * 255); data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
      const r = exactArt({ data, w, h }, Object.assign({}, opts, { mode: 'normal', engine: 'exact', detail, corners: cornerS })); parts = r.parts; up = r.up; for (const p of r.paths) { p.thick = true; paths.push(p); }
      polishThick(paths, d, w, h, { snapDeg, refine: true }); }
    const thickPaths = paths.slice(); let nThin = 0;
    if (sp.nThin || !sp.thick) { const tt = thinTrace(sp.thin, w, h, { detail, cornerS, lw: lwT, aliased: F.aliased, dbg: opts.dbg }); gaps = tt.gaps; up = Math.max(up, tt.up);
      finishEnds(tt.paths, thickPaths.concat(tt.paths), tt.field, { lw: lwT }); for (const p of tt.paths) { paths.push(p); nThin++; } }
    for (const p of paths) for (const nd of p.n) { nd.x *= back; nd.y *= back; if (nd.i) nd.i = [nd.i[0] * back, nd.i[1] * back]; if (nd.o) nd.o = [nd.o[0] * back, nd.o[1] * back]; }
    for (const p of paths) if (p.cut) cutNodes += p.n.length;
    return { paths, lw: (sp.W || lwT) * back, lwThin: lwT * back, darkBg: F.darkBg, mode: F.mode, parts, w: img.w, h: img.h, ms: Date.now() - t0, gaps, nodes: BZ.countNodes(paths), cutNodes, solids: 0, engine: 'sharp', clean: F.S.clean, aliased: F.aliased, up, thinLines: nThin, thickPaths: thickPaths.length, dbg: null }; }
  // one entry point. v5.12: engine 'exact' = exact outline tracer; 'auto' = exact if the picture is clean black-and-white, otherwise the older tracer;
  // anything else (old saved projects have no engine) = the older tracer, exactly as before
  function isClean(img) { const P = prep(img, 1200), g = grey(P.d, P.w, P.h), S = bwStats(g, P.w, P.h); const m = new Uint8Array(g.length), inv_ = S.dark > 0.5; for (let i = 0; i < g.length; i++) m[i] = (g[i] < S.level) !== inv_ ? 1 : 0;
    S.stroke = lineWidth(m, P.w, P.h) / P.sc; return S; }
  // v5.15: is this line art (dark pen lines on light paper, or the reverse)?  Decided after the lighting is evened out, so a phone photo of a drawing counts; a shaded photograph does not.
  function isLineArt(img) { const sm = { data: img.data, w: img.w, h: img.h }; const F = inkField(sm, { mode: 'auto' }), d = F.d; let mid = 0, ink = 0; for (let i = 0; i < d.length; i++) { const v = d[i]; if (v > 0.2 && v < 0.8) mid++; if (v > 0.5) ink++; }
    const n = d.length; return { ok: F.S.sep > 0.2 && mid / n < 0.16 && ink / n > 0.0004 && ink / n < 0.6, mid: mid / n, ink: ink / n, sep: F.S.sep }; }
  const run = (img, opts = {}) => { if (opts.kind === 'photo') return photo(img, opts.photo || {});
    if (opts.engine === 'sharp') return sharpArt(img, opts);
    if (opts.engine === 'exact') return exactArt(img, opts);
    if (opts.engine === 'centre') return centreArt(img, opts);
    // v5.15 Auto: line art goes to the new tracer; anything shaded keeps the older tracer, as before
    if (opts.engine === 'auto') { const L = isLineArt(img); if (L.ok) return sharpArt(img, opts); const r = lineArt(img, opts); r.engine = 'classic'; r.clean = false; return r; }
    // v5.12 Auto, kept as a fallback ("Previous tracer"): clean black-and-white = exact outline, hair-thin = centre line, otherwise the old tracer
    if (opts.engine === 'v512') { const S = isClean(img); if (S.clean) return S.stroke <= 2.1 ? centreArt(img, opts) : exactArt(img, opts); const r = lineArt(img, opts); r.engine = 'classic'; r.clean = false; return r; }
    return lineArt(img, opts); };
  return { VERSION, run, lineArt, exactArt, centreArt, sharpArt, isLineArt, inkField, splitInk, fitChain, isClean, photo, PHOTO0, outerCut, grey, otsu, blur, thin, edt, fillHoles, contoursIso, lineWidth, skelGraph, area };
})();
if (typeof module !== 'undefined') module.exports = T;
