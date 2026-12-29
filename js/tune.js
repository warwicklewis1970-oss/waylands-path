// Waylands Path v5.20 - Threshold and Smoothing (like Wayland Forge's Vector trace sliders).
// Only used when he moves a slider: without opts.thr / opts.sm nothing here runs, so traces stay exactly as in v5.19.
// Threshold 10-245: how dark a pixel must be to count as ink (slide right = pick up fainter lines). The picture's grey is
//   re-mapped so the chosen threshold lands where the tracer's own automatic cut-off is, keeping soft (anti-aliased) edges.
// Smoothing 0-5: blur before tracing (rounder edges) and, for Smart trace, a looser curve fit (fewer points).
'use strict';
const TN = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lum = (d, i) => { const a = d[i + 3] / 255; return ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * a + (1 - a); };
  function otsu(img) { const H = new Float64Array(256), N = img.w * img.h, st = Math.max(1, Math.floor(Math.sqrt(N / 400000))); let n = 0;
    for (let y = 0; y < img.h; y += st) for (let x = 0; x < img.w; x += st) { H[Math.min(255, lum(img.data, (y * img.w + x) * 4) * 255 | 0)]++; n++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i]; let sB = 0, wB = 0, best = -1, th = 128;
    for (let i = 0; i < 256; i++) { wB += H[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * H[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = i; } }
    return th + 1; }
  // automatic threshold on the Forge 0-255 scale: { thr, invert }. invert = light lines on a dark background.
  function autoInfo(img, opts) { opts = opts || {}; try { const F = T.inkField(img, { mode: opts.mode || 'auto', invert: opts.invert });
      if (F && F.S) { const lv = F.invert ? 1 - F.S.level : F.S.level; return { thr: clamp(Math.round(lv * 255), 10, 245), invert: !!F.invert }; } } catch (e) { /* */ }
    return { thr: clamp(otsu(img), 10, 245), invert: false }; }
  const autoThr = (img, opts) => autoInfo(img, opts).thr;
  // re-map grey so the chosen threshold t lands on the tracer's own cut-off r (soft edges stay soft)
  function applyThr(img, thr, ref, invert) { let t = clamp(thr, 1, 254) / 255, r = clamp(ref, 2, 253) / 255; if (invert) { t = 1 - t; r = 1 - r; }
    const d = img.data, o = new Uint8ClampedArray(d.length);
    for (let i = 0; i < d.length; i += 4) { const g = lum(d, i); const v = g <= t ? r * g / t : r + (1 - r) * (g - t) / (1 - t); const q = Math.round(clamp(v, 0, 1) * 255); o[i] = o[i + 1] = o[i + 2] = q; o[i + 3] = 255; }
    return { data: o, w: img.w, h: img.h }; }
  // fast blur: 3 box passes (close to a Gaussian), sliding sums, O(pixels). Colour pictures keep their colours.
  function blur(img, sigma, colour) { if (!(sigma > 0.05)) return img; const w = img.w, h = img.h, d = img.data;
    const rad = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), n = 2 * rad + 1;
    const o = new Uint8ClampedArray(d.length);
    const channels = colour ? [0, 1, 2, 3] : [0];
    for (const ch of channels) { let src = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) { if (colour) src[i] = d[i * 4 + ch]; else { const a = d[i * 4 + 3] / 255; src[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) * a + 255 * (1 - a); } }
      let tmp = new Float32Array(w * h);
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < h; y++) { const off = y * w; let s = 0; for (let i = -rad; i <= rad; i++) s += src[off + clamp(i, 0, w - 1)];
          for (let x = 0; x < w; x++) { tmp[off + x] = s / n; s += src[off + Math.min(w - 1, x + rad + 1)] - src[off + Math.max(0, x - rad)]; } }
        for (let x = 0; x < w; x++) { let s = 0; for (let i = -rad; i <= rad; i++) s += tmp[clamp(i, 0, h - 1) * w + x];
          for (let y = 0; y < h; y++) { src[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + rad + 1) * w + x] - tmp[Math.max(0, y - rad) * w + x]; } } }
      for (let i = 0; i < w * h; i++) { const q = Math.round(src[i]); if (colour) o[i * 4 + ch] = q; else { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = q; o[i * 4 + 3] = 255; } } }
    return { data: o, w, h }; }
  const active = o => !!o && (o.thr != null || o.sm != null);
  // returns { img, opts } - opts gets smoothK for the Smart curve fit
  function prep(img, opts, lineArt) { if (!active(opts)) return { img, opts };
    let im = img; const o = Object.assign({}, opts);
    if (opts.thr != null && lineArt) { const ai = autoInfo(img, opts); im = applyThr(im, +opts.thr, ai.thr, ai.invert); }
    if (opts.sm != null && +opts.sm > 0 && opts.kind !== 'photo') { const s = clamp(+opts.sm, 0, 5); im = blur(im, s * 0.45 * Math.max(1, Math.max(img.w, img.h) / 1000) / (opts.tuneScale || 1), !lineArt); o.smoothK = 1 + 0.35 * s; }
    return { img: im, opts: o }; }
  return { autoInfo, autoThr, applyThr, blur, prep, active, otsu };
})();

// shrink a picture by averaging blocks (for the quick preview while a slider is dragged)
TN.shrink = (img, maxSide) => { const k = Math.max(img.w, img.h) / maxSide; if (k <= 1.05) return { img, k: 1 };
  const w = Math.max(1, Math.round(img.w / k)), h = Math.max(1, Math.round(img.h / k)), o = new Uint8ClampedArray(w * h * 4), d = img.data;
  for (let y = 0; y < h; y++) { const y0 = Math.floor(y * img.h / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * img.h / h));
    for (let x = 0; x < w; x++) { const x0 = Math.floor(x * img.w / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * img.w / w)); let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * img.w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; n++; }
      const j = (y * w + x) * 4; o[j] = r / n; o[j + 1] = g / n; o[j + 2] = b / n; o[j + 3] = a / n; } }
  return { img: { data: o, w, h }, k: img.w / w }; };
