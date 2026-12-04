'use strict';
// Keyboard actions and their keys (computers): one list read by the battle's key handler (ui.js), the Options → Controls
// page (below) and the Field Manual (manual.js), so all three always agree.
//
// A key is a KeyboardEvent.key, letters in lower case (' ' is Space). Each action has up to two keys (a main and an
// alternate). Reserved: Tab, F5 and F12 (the browser's), F11 (full screen), Enter (chat), Escape (always Cancel), the
// number keys 1 to 9 (control groups: Ctrl+number keeps the selection, the number picks it again, twice quickly centres
// the view on it) and the modifier keys. Gameplay keys never fire with Ctrl, Alt or Cmd held, nor while typing in a text
// field or while a key is being chosen on the Controls page.
//
// Saved on this device at once ('rh-keys': { at, binds }, only the actions changed from their defaults); signed in, also to
// the account (supabase/settings.sql: my_settings, set_keybinds) and back from it at sign-in, the newer edit winning (at:
// the edit's time in ms). Offline or if the account cannot be reached, this device's keys go on working and are sent later.
//
// PC test build (build-single-file.py --pctest, ?pcproto=1) for now: the Controls page, saved keys, the new order keys,
// control groups and Jump to alert. Elsewhere the defaults of the actions that were there before (pan, H, P, Esc, F6).
const Keys = (() => {
  const PCT = !!(typeof window !== 'undefined' && window.RH_BUILD && RH_BUILD.pctest) || (typeof location !== 'undefined' && /[?&]pcproto=1/.test(location.search));
  const NEW = PCT;   // the new actions and the Controls page (flip when the owner releases them)
  // id, name, group, default keys; test: only in the PC test build (F9); fixed: shown, not changed here.
  const ACTIONS = [
    { id: 'panUp', name: 'Scroll up', group: 'Camera', keys: ['w', 'ArrowUp'] },
    { id: 'panDown', name: 'Scroll down', group: 'Camera', keys: ['s', 'ArrowDown'] },
    { id: 'panLeft', name: 'Scroll left', group: 'Camera', keys: ['a', 'ArrowLeft'] },
    { id: 'panRight', name: 'Scroll right', group: 'Camera', keys: ['d', 'ArrowRight'] },
    { id: 'home', name: 'Centre on home', group: 'Camera', keys: ['h'] },
    { id: 'alert', name: 'Jump to combat alert (again: older ones)', group: 'Camera', keys: ['j'], isNew: true },
    { id: 'speed', name: 'Scroll speed (Slow, Normal, Fast)', group: 'Camera', keys: ['F6'] },
    { id: 'stop', name: 'Stop', group: 'Orders', keys: ['x'], isNew: true },
    { id: 'guard', name: 'Guard', group: 'Orders', keys: ['g'], isNew: true },
    { id: 'amove', name: 'Attack move', group: 'Orders', keys: ['q'], isNew: true },
    { id: 'span', name: 'Attack ground', group: 'Orders', keys: ['f'], isNew: true },
    { id: 'dropat', name: 'Unload at', group: 'Orders', keys: ['u'], isNew: true },
    { id: 'selScreen', name: 'Select all units on screen', group: 'Orders', keys: ['e'], isNew: true },
    { id: 'pause', name: 'Pause', group: 'Game', keys: ['p', ' '] },
    { id: 'cancel', name: 'Cancel or deselect', group: 'Game', keys: ['Escape'], fixed: true },
    { id: 'testFight', name: 'Test fight (PC test build)', group: 'Game', keys: ['F9'], test: true },
  ];
  const RESERVED = { Tab: 'the browser', F5: 'the browser', F12: 'the browser', F11: 'full screen', Enter: 'chat', Escape: 'Cancel',
    Shift: '', Control: '', Alt: '', Meta: '', CapsLock: '', ContextMenu: '' };
  for (let i = 1; i <= 9; i++) RESERVED[String(i)] = 'control groups';
  const shown = (a) => (!a.test || PCT) && (!a.isNew || NEW);
  const byId = new Map(ACTIONS.map((a) => [a.id, a]));
  const DEF = new Map(ACTIONS.map((a) => [a.id, a.keys.slice(0, 2)]));

  const load = () => { try { return JSON.parse(localStorage.getItem('rh-keys') || 'null'); } catch (_) { return null; } };
  let saved = NEW ? load() : null;   // { at, binds: { id: [k, k] } }
  if (!saved || typeof saved !== 'object' || !saved.binds) saved = { at: 0, binds: {} };
  const valid = (k) => typeof k === 'string' && k.length > 0 && k.length < 16 && !(k in RESERVED);
  function binds(id) {
    const a = byId.get(id);
    if (!a) return [];
    if (a.fixed) return DEF.get(id).slice();
    const o = saved.binds[id];
    return Array.isArray(o) ? [o[0] || '', o[1] || ''] : [DEF.get(id)[0] || '', DEF.get(id)[1] || ''];
  }
  // key → action id, for the key handler; rebuilt on every change.
  let map = new Map();
  function rebuild() {
    map = new Map();
    for (const a of ACTIONS) if (shown(a)) for (const k of binds(a.id)) if (k && !map.has(k)) map.set(k, a.id);
  }
  rebuild();
  const listeners = [];
  function changed(local) {
    rebuild();
    if (local) { saved.at = Date.now(); try { localStorage.setItem('rh-keys', JSON.stringify(saved)); } catch (_) {} push(); }
    for (const f of listeners) try { f(); } catch (_) {}
  }
  function setBinds(id, list) {
    const d = DEF.get(id), l = [list[0] || '', list[1] || ''];
    if (l[0] === (d[0] || '') && l[1] === (d[1] || '')) delete saved.binds[id]; else saved.binds[id] = l;
  }

  // The key of a keydown, as stored: letters in lower case; Shift+letter is the same key.
  const norm = (e) => (e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const LABEL = { ' ': 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace', Delete: 'Delete' };
  const label = (k) => (!k ? '' : LABEL[k] || (k.length === 1 ? k.toUpperCase() : k));
  const isNumpad = (e) => /^Numpad[1-9]$/.test(e.code || '');
  // The control group a key is: 1 to 9 (number row or keypad, whatever Shift does to it), or 0.
  const group = (e) => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || ''); return m ? +m[1] : /^[1-9]$/.test(e.key) ? +e.key : 0; };

  // ---- the account copy (supabase/settings.sql) ----
  let pushing = false, dirty = false;
  function acct() { return typeof Account === 'object' && Account.signedIn ? Account : null; }
  function call(fn, body) {
    const A = acct();
    if (!A) return Promise.resolve(null);
    return A.ready().then((t) => {
      if (!t) return null;
      return fetch(SUPABASE.url + 'rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: SUPABASE.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
        .then((r) => (r.ok ? r.json().catch(() => null).then((d) => ({ ok: true, d })) : null)).catch(() => null);
    }).catch(() => null);
  }
  function push() {
    if (!NEW || !acct()) return;
    if (pushing) { dirty = true; return; }
    pushing = true; dirty = false; status = 'saving';
    call('set_keybinds', { p_binds: saved.binds, p_at: saved.at }).then((r) => {
      pushing = false; status = r ? 'synced' : 'offline';
      if (r && r.d && typeof r.d === 'object' && +r.d.at > saved.at) take(r.d);   // the account had a newer edit
      if (dirty) push();
      for (const f of listeners) try { f(); } catch (_) {}
    });
  }
  function take(d) {
    const b = d && d.binds && typeof d.binds === 'object' ? d.binds : {};
    const clean = {};
    for (const id of Object.keys(b)) if (byId.has(id) && !byId.get(id).fixed && Array.isArray(b[id])) clean[id] = [valid(b[id][0]) ? b[id][0] : '', valid(b[id][1]) ? b[id][1] : ''];
    saved = { at: +d.at || 0, binds: clean };
    try { localStorage.setItem('rh-keys', JSON.stringify(saved)); } catch (_) {}
    changed(false);
  }
  // At sign-in and at start: the newer of this device's keys and the account's.
  let status = '';
  function sync() {
    if (!NEW || !acct()) { status = ''; return Promise.resolve(); }
    status = 'syncing';
    return call('my_settings').then((r) => {
      if (!r) { status = 'offline'; return; }
      const row = Array.isArray(r.d) ? r.d[0] : r.d;
      const at = row ? +row.keybinds_at || 0 : 0;
      if (row && at > saved.at) { take({ binds: row.keybinds, at }); status = 'synced'; }
      else if (saved.at > at) push();
      else status = 'synced';
      for (const f of listeners) try { f(); } catch (_) {}
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('load', () => {
      if (typeof Account === 'object') { let was = Account.signedIn; Account.onChange(() => { if (Account.signedIn && !was) sync(); was = Account.signedIn; }); }
      sync();
    });
    window.addEventListener('online', () => { if (dirty || status === 'offline') sync(); });
  }

  // ---- the Controls page (Options → Controls) ----
  let capture = null;   // { id, slot, el } while a key is being chosen
  let pending = null;   // { id, slot, key, other, oslot } while a swap waits for its answer
  function page(root) {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const groups = [];
    for (const a of ACTIONS) if (shown(a)) { let g = groups.find((x) => x.name === a.group); if (!g) groups.push(g = { name: a.group, list: [] }); g.list.push(a); }
    const slot = (a, i) => {
      const k = binds(a.id)[i], on = capture && capture.id === a.id && capture.slot === i;
      if (a.fixed) return i === 0 ? `<span class="kb-key kb-fixed">${esc(label(k))}</span>` : '';
      return `<button type="button" class="kb-key${on ? ' kb-cap' : ''}${k ? '' : ' kb-none'}" data-kb="${a.id}" data-slot="${i}" aria-label="${esc(a.name)}, ${i ? 'alternate' : 'main'} key: ${k ? esc(label(k)) : 'none'}">${on ? 'Press a key…' : k ? esc(label(k)) : '—'}</button>`;
    };
    let h = '<p class="kb-hint">Click a key, then press the new one. Esc cancels, Backspace clears it.</p>';
    if (pending) {
      const o = byId.get(pending.other);
      h += `<div class="kb-ask" role="alertdialog"><p><b>${esc(label(pending.key))}</b> is already ${esc(o.name)}. Swap them? ${esc(o.name)} gets ${pending.old ? '<b>' + esc(label(pending.old)) + '</b>' : 'no key'}.</p>`
        + '<button type="button" data-kbswap="1">Swap</button> <button type="button" data-kbswap="0">Cancel</button></div>';
    }
    for (const g of groups) {
      h += `<h3 class="kb-group">${esc(g.name)}</h3><table class="kb-table"><tr><th>Action</th><th>Key</th><th>Alternate</th></tr>`;
      for (const a of g.list) h += `<tr><td>${esc(a.name)}${a.fixed ? ' <small>(always Esc)</small>' : ''}</td><td>${slot(a, 0)}</td><td>${slot(a, 1)}</td></tr>`;
      h += '</table>';
    }
    if (NEW) h += '<h3 class="kb-group">Control groups</h3><table class="kb-table"><tr><td>Keep the selection as group 1 to 9</td><td colspan="2"><span class="kb-key kb-fixed">Ctrl+1</span> … <span class="kb-key kb-fixed">Ctrl+9</span></td></tr>'
      + '<tr><td>Select the group (twice quickly: go to it)</td><td colspan="2"><span class="kb-key kb-fixed">1</span> … <span class="kb-key kb-fixed">9</span></td></tr></table>';
    h += '<h3 class="kb-group">Mouse (fixed)</h3><table class="kb-table">'
      + [['Select', 'Left click a unit, or drag a box'], ['Order', 'Left click the ground or a target (the pointer shows the order)'], ['Add to selection', 'Shift + click or drag'],
        ['Deselect', 'Right click'], ['Cancel production', 'Right click the build icon'], ['Primary building', 'Double click'], ['Scroll', 'Hold the middle button and drag; rest the pointer at the edge'],
        ['Radar', 'Click or drag on the radar'], ['Zoom', 'Mouse wheel (towards the pointer)'], ['Map ping (team games)', 'Alt + click'], ['Chat', 'Enter (Shift + Enter: everyone)']]
        .map(([a, b]) => `<tr><td>${a}</td><td colspan="2">${b}</td></tr>`).join('') + '</table>';
    const st = !acct() ? 'Kept on this computer. Sign in (Profile) to keep them in your account too.' : status === 'synced' ? 'Kept on this computer and in your account.' : status === 'offline' ? 'Kept on this computer; your account could not be reached, it will be updated later.' : 'Kept on this computer; updating your account…';
    h += `<p class="kb-status" id="kbStatus">${st}</p><button type="button" class="track" data-kbreset="1">Reset to defaults</button>`;
    root.innerHTML = h;
  }
  let root = null;
  function render() { if (root) page(root); }
  function mount(el) {
    root = el;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.kbswap) { if (b.dataset.kbswap === '1' && pending) doSwap(); pending = null; render(); return; }
      if (b.dataset.kbreset) { saved.binds = {}; capture = null; pending = null; changed(true); render(); return; }
      if (b.dataset.kb) { pending = null; capture = capture && capture.id === b.dataset.kb && capture.slot === +b.dataset.slot ? null : { id: b.dataset.kb, slot: +b.dataset.slot }; render(); }
    });
    // While a key is being chosen this listener takes every key first (capture phase), so no gameplay key fires.
    window.addEventListener('keydown', (e) => {
      if (!capture) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const k = norm(e);
      if (k === 'Escape') { capture = null; render(); return; }
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(k)) return;   // (waiting for the key itself)
      const { id, slot: i } = capture;
      if (k === 'Backspace' || k === 'Delete') { const l = binds(id); l[i] = ''; setBinds(id, l); capture = null; changed(true); render(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || k in RESERVED || isNumpad(e)) { flash(k in RESERVED && RESERVED[k] ? `${label(k)} is kept for ${RESERVED[k]}` : `${label(k)} cannot be used`); return; }
      capture = null;
      const l = binds(id);
      if (l[i] === k) { render(); return; }
      let other = null, oslot = -1;
      for (const a of ACTIONS) if (shown(a) && !a.fixed) { const bl = binds(a.id); const j = bl.indexOf(k); if (j >= 0 && !(a.id === id && j === i)) { other = a.id; oslot = j; break; } }
      if (other && other !== id) { pending = { id, slot: i, key: k, other, oslot, old: l[i] }; render(); return; }
      if (other === id) l[oslot] = l[i];   // its own other slot: the two change places
      l[i] = k; setBinds(id, l); changed(true); render();
    }, true);
  }
  function doSwap() {
    const { id, slot: i, key, other, oslot, old } = pending;
    const l = binds(id), o = binds(other);
    o[oslot] = old || ''; l[i] = key;
    setBinds(other, o); setBinds(id, l); changed(true);
  }
  function flash(msg) { const s = root && root.querySelector('#kbStatus'); if (s) { s.textContent = msg; s.classList.add('kb-warn'); } }

  return {
    PCT, NEW, ACTIONS, RESERVED, norm, label, group, binds, shown, mount, render, sync,
    action: (k) => map.get(k) || null,                       // the action a key does now, or null
    held: (id, keys) => binds(id).some((k) => k && keys.has(k)),
    get capturing() { return !!capture; },
    get status() { return status; },
    get saved() { return saved; },
    onChange(f) { listeners.push(f); },
    cancelCapture() { capture = null; pending = null; },
  };
})();
