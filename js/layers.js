// Waylands Path v5.17 - Layers. S.layers = [{ id, name, hide, lock }] (list order = drawing order, last on top), S.lyA = active layer id,
// every line carries p.ly. Nothing is written until you make a second layer, rename, hide or lock one, so designs that never use
// layers keep exactly the same project, .wayland.json and laser files. Edits only touch the active layer (others are faded and
// locked while a tool is open). Export takes every layer unless "Export visible layers only" is ticked (S.lyVisOnly).
'use strict';
window.LY = (() => {
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const L = { open: false, menu: null };
  const on = () => Array.isArray(S.layers) && S.layers.length > 0;
  const list = () => on() ? S.layers : [{ id: 'L1', name: 'Layer 1', hide: 0, lock: 0 }];
  const act = () => on() ? (S.layers.find(l => l.id === S.lyA) || S.layers[0]) : list()[0];
  const lyOf = p => (on() && p.ly && S.layers.some(l => l.id === p.ly)) ? p.ly : act().id;
  const layer = id => list().find(l => l.id === id) || act();
  const newId = () => 'y' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
  // first real use: everything goes on Layer 1; names typed with the Name tool get their own "Names" layer
  function init() { if (on()) return; S.layers = [{ id: 'L1', name: 'Layer 1', hide: 0, lock: 0 }]; S.lyA = 'L1';
    if (S.paths.some(p => p.tx)) { S.layers.push({ id: 'N1', name: 'Names', hide: 0, lock: 0 }); }
    for (const p of S.paths) p.ly = p.tx ? 'N1' : 'L1'; }
  // lines made since the last change (Draw, shapes, clones…) belong to the active layer; lost layers come back (after an undo)
  function stamp() { if (!on()) return; const ids = new Set(S.layers.map(l => l.id));
    for (const p of S.paths) { if (!p.ly) p.ly = p.tx ? namesId(true) : act().id; else if (!ids.has(p.ly)) { const g = (S.lyGone || []).find(x => x.id === p.ly); S.layers.push({ id: p.ly, name: g ? g.name : 'Layer ' + (S.layers.length + 1), hide: 0, lock: 0 }); ids.add(p.ly); } } }
  function namesId(make) { if (!on()) return null; let l = S.layers.find(x => x.id === 'N1' || x.name === 'Names'); if (!l && make) { l = { id: 'N1', name: 'Names', hide: 0, lock: 0 }; if (S.layers.some(x => x.id === 'N1')) l.id = newId(); S.layers.push(l); } return l ? l.id : act().id; }
  const many = () => on() && S.layers.length > 1;
  const visible = p => !on() || !layer(lyOf(p)).hide;
  const faded = p => many() && EDIT_TOOLS.includes(tool) && tool !== 'text' && lyOf(p) !== act().id;
  const drawn = p => visible(p) && !faded(p);
  const editable = p => { if (!on()) return true; const l = layer(lyOf(p)); return lyOf(p) === act().id && !l.hide && !l.lock; };
  const usable = p => { if (!on()) return true; const l = layer(lyOf(p)); return !l.hide && !l.lock; }; // Name tool: any layer that is shown and unlocked
  const visOnlyOn = () => on() && !!S.lyVisOnly && S.layers.some(l => l.hide);
  const expFilter = a => visOnlyOn() ? a.filter(visible) : a;
  // v5.18: colour layers from Smart colour trace are shown in their colour on screen (laser files stay the same)
  const colOf = p => { if (!on() || !p.ly) return null; const l = S.layers.find(x => x.id === p.ly); return l && l.col ? l.col : null; };
  function paintColours(px) { if (!on() || !S.layers.some(l => l.col)) return false; const groups = new Map();
    for (const p of S.paths) { if (p.cut || !drawn(p)) continue; const c = colOf(p) || '#1d1d1d'; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(p); }
    ctx.save(); ctx.lineWidth = 1.6 * px; for (const [c, ps] of groups) { ctx.strokeStyle = c; ctx.beginPath(); ps.forEach(tracePath); ctx.stroke(); } ctx.restore(); return true; }
  function paintFaded(px) { if (!many() || !EDIT_TOOLS.includes(tool) || tool === 'text') return; ctx.save(); ctx.globalAlpha = 0.22; ctx.lineWidth = 1.4 * px;
    ctx.strokeStyle = '#555'; ctx.beginPath(); S.paths.forEach(p => { if (!p.cut && visible(p) && faded(p)) tracePath(p); }); ctx.stroke();
    ctx.strokeStyle = '#e03131'; ctx.beginPath(); S.paths.forEach(p => { if (p.cut && visible(p) && faded(p)) tracePath(p); }); ctx.stroke(); ctx.restore(); }
  // ---------- actions ----------
  const after = (msg) => { changed(); ui(); draw(); if (msg) toast(msg, 2200); };
  function add(name) { init(); const l = { id: newId(), name: name || ('Layer ' + (S.layers.length + 1)), hide: 0, lock: 0 }; S.layers.push(l); S.lyA = l.id; after('New layer "' + l.name + '" - new lines go on it.'); return l; }
  function setActive(id) { init(); S.lyA = id; const l = layer(id); if (window.AR) AR.clear(); after(`Editing layer "${l.name}"${l.lock ? ' (locked)' : l.hide ? ' (hidden)' : ''}.`); }
  function toggle(id, k) { init(); const l = S.layers.find(x => x.id === id); if (!l) return; l[k] = l[k] ? 0 : 1; if (window.AR) AR.prune(); after(k === 'hide' ? (l.hide ? `"${l.name}" hidden` : `"${l.name}" shown`) : (l.lock ? `"${l.name}" locked` : `"${l.name}" unlocked`)); }
  function rename(id) { init(); const l = S.layers.find(x => x.id === id); if (!l) return; const v = prompt('Layer name', l.name); if (v == null) return; const t = v.trim().slice(0, 40); if (!t) return; l.name = t; after(); }
  function moveUp(id, d) { init(); const i = S.layers.findIndex(x => x.id === id), j = i + d; if (i < 0 || j < 0 || j >= S.layers.length) return; const t = S.layers[i]; S.layers[i] = S.layers[j]; S.layers[j] = t; after(); }
  function remove(id) { init(); if (S.layers.length < 2) { toast('This is the only layer - it cannot be deleted.'); return; } const l = S.layers.find(x => x.id === id); if (!l) return;
    const n = S.paths.filter(p => lyOf(p) === id).length; if (!confirm(`Delete layer "${l.name}"${n ? ` and its ${n} line${n > 1 ? 's' : ''}` : ''}? (↶ Undo brings the lines back)`)) return;
    pushUndo(); undoSt[undoSt.length - 1]._w = S.widthMm; const k0 = kmm(); S.paths = S.paths.filter(p => lyOf(p) !== id); S.layers = S.layers.filter(x => x !== l); S.lyGone = (S.lyGone || []).filter(x => x.id !== l.id).concat([{ id: l.id, name: l.name }]).slice(-20); if (S.lyA === id) S.lyA = S.layers[0].id; keepW(k0); L.menu = null; after(`Layer "${l.name}" deleted.`); }
  function keepW(k0) { const b = bbAll(); if (b && k0 > 0) { const w = k0 * b.w; if (Math.abs(w - S.widthMm) > 1e-9) { S.widthMm = w; syncInputs(); } } }
  // put the picked lines on a layer (from Arrange or the Select tool)
  function moveLines(paths, id) { if (!paths.length) { toast('Pick lines first with ⇹ Arrange.'); return; } init(); if (id === 'new') id = (() => { const l = { id: newId(), name: 'Layer ' + (S.layers.length + 1), hide: 0, lock: 0 }; S.layers.push(l); return l.id; })();
    pushUndo(); for (const p of paths) p.ly = id; S.lyA = id; if (window.AR) AR.clear(); after(`${paths.length} line${paths.length > 1 ? 's' : ''} moved to "${layer(id).name}".`); }
  function pickLayer(id) { if (!window.AR) return; if (layer(id).lock) { toast('That layer is locked - unlock it first.'); return; } init(); S.lyA = id; setTool('arr'); AR.pickAll(); close(); }
  function setVisOnly(v) { S.lyVisOnly = v ? 1 : 0; if (typeof exSummary === 'function') exSummary(); if (typeof lzWhat === 'function') lzWhat(); }
  // ---------- the Layers sheet (slim; the tools step aside while it is open) ----------
  function ui() { const b = $('lyBtn'); if (b) { b.innerHTML = `▤ <span class="lyname">${esc(act().name)}</span>`; b.classList.toggle('on', L.open); b.setAttribute('aria-expanded', String(L.open)); }
    document.body.classList.toggle('ly-open', L.open); const el = $('lyList'); if (!el || !L.open) { expUI(); return; }
    const rows = list().slice().reverse(); const cnt = id => S.paths.filter(p => lyOf(p) === id).length, picked = window.AR ? AR.picked().length : 0;
    el.innerHTML = rows.map(l => { const a = l.id === act().id; return `<div class="lyrow${a ? ' act' : ''}${l.hide ? ' hid' : ''}" data-ly="${l.id}">
      <button type="button" data-lyk="hide" class="lyic" aria-pressed="${!l.hide}" title="${l.hide ? 'Hidden - tap to show' : 'Shown - tap to hide'}">${l.hide ? '🚫' : '👁'}</button>
      <button type="button" data-lyk="lock" class="lyic" aria-pressed="${!!l.lock}" title="${l.lock ? 'Locked - tap to unlock' : 'Tap to lock'}">${l.lock ? '🔒' : '🔓'}</button>
      <button type="button" data-lyk="act" class="lynm">${a ? '✎ ' : ''}${l.col ? `<i class="lycol" style="background:${esc(l.col)}"></i> ` : ''}${esc(l.name)} <small>${cnt(l.id)}</small></button>
      <button type="button" data-lyk="menu" class="lyic" aria-expanded="${L.menu === l.id}" title="More">⋯</button></div>${L.menu === l.id ? `<div class="lymenu" data-ly="${l.id}">
      <button type="button" data-lyk="pick">✥ Move / size layer</button>${picked ? `<button type="button" data-lyk="here">⇢ Put ${picked} picked here</button>` : ''}
      <button type="button" data-lyk="ren">✎ Rename</button><button type="button" data-lyk="up" aria-label="Move up">▲</button><button type="button" data-lyk="dn" aria-label="Move down">▼</button>
      <button type="button" data-lyk="del" class="danger">🗑 Delete</button></div>` : ''}`; }).join('');
    expUI(); }
  function expUI() { const r = $('lyExpRow'); if (!r) return; const hid = on() ? S.layers.filter(l => l.hide) : []; r.hidden = !hid.length; const c = $('lyVisOnly'); if (c) c.checked = !!S.lyVisOnly;
    const n = $('lyExpNote'); if (n) n.textContent = hid.length ? (S.lyVisOnly ? `Hidden layer${hid.length > 1 ? 's' : ''} (${hid.map(l => l.name).join(', ')}) will NOT be burned.` : `All layers are exported, hidden ones too (${hid.map(l => l.name).join(', ')}).`) : ''; }
  function open(v) { L.open = v == null ? !L.open : !!v; if (!L.open) L.menu = null; ui(); }
  const close = () => open(false);
  function wire() { if (!$('lyBtn')) return;
    $('lyBtn').onclick = () => open();
    $('lyClose').onclick = close; $('lyAdd').onclick = () => add();
    $('lyList').addEventListener('click', e => { const b = e.target.closest('[data-lyk]'); if (!b) return; const id = b.closest('[data-ly]').dataset.ly, k = b.dataset.lyk;
      if (k === 'hide') toggle(id, 'hide'); else if (k === 'lock') toggle(id, 'lock'); else if (k === 'act') setActive(id); else if (k === 'menu') { L.menu = L.menu === id ? null : id; ui(); }
      else if (k === 'ren') rename(id); else if (k === 'up') moveUp(id, 1); else if (k === 'dn') moveUp(id, -1); else if (k === 'del') remove(id); else if (k === 'pick') pickLayer(id); else if (k === 'here') moveLines(AR.picked(), id); });
    const c = $('lyVisOnly'); if (c) c.addEventListener('change', () => { setVisOnly(c.checked); expUI(); });
    ui(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  return { paintColours, colOf, L, on, list, act, lyOf, layer, init, stamp, namesId, many, visible, faded, drawn, editable, usable, visOnlyOn, expFilter, paintFaded, add, setActive, toggle, rename, moveUp, remove, moveLines, pickLayer, setVisOnly, ui, open, close };
})();
