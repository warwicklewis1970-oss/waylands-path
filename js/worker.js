// Waylands Path - tracing (line art or v5.2 photo) runs here so the screen stays smooth while sliders move.
// It says "ready" once its scripts load; if that never comes, the app traces on the main screen instead.
importScripts('bez.js', 'trace.js', 'tune.js', 'smart.js');
self.onmessage = e => { const { id } = e.data; let { img, opts } = e.data;
  try { if (opts.engine !== 'smart' && TN.active(opts)) { const q = TN.prep(img, opts, opts.kind !== 'photo'); img = q.img; opts = q.opts; } // v5.20
  const r = opts.engine === 'smart' ? SM.smart(img, opts) : T.run(img, opts); self.postMessage(Object.assign({ id }, r)); }
  catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); } };
self.postMessage({ ready: true });
