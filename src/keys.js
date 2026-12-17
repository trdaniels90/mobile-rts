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
// Saved on this device at once, one copy per account ('rh-keys:<uid>') and one for playing signed out ('rh-keys'), each
// { at, binds } (only the actions changed from their defaults), so one player's keys never become another's. Signed in,
// also to the account (supabase/settings.sql: my_settings, set_keybinds) and back from it at sign-in, the newer edit
// winning. at: the edit's time in ms on the server's clock (this computer's clock corrected by the server's `now`; the
// server also stamps no edit later than its own now, so a computer whose clock runs fast cannot block later edits).
// Every request belongs to the account it was made for (scope and gen): an answer that comes back after signing out or
// switching account is dropped. Offline, or if the account refuses a save, this computer's keys go on working and the
// Controls page says what happened.
//
// Since 2026.12.04.1 on every copy: the Controls page, saved keys, the new order keys, control groups and Jump to alert.
// Only the F9 test fight (test: true) stays in the PC test build (build-single-file.py --pctest, ?pcproto=1).
const Keys = (() => {
  const PCT = !!(typeof window !== 'undefined' && window.RH_BUILD && RH_BUILD.pctest) || (typeof location !== 'undefined' && /[?&]pcproto=1/.test(location.search));
  const NEW = true;   // the new actions and the Controls page (released to every computer 2026.12.04.1)
  // id, name, group, default keys; test: only in the PC test build (F9); fixed: shown, not changed here.
  const ACTIONS = [
    { id: 'panUp', name: 'Scroll up', group: 'Camera', keys: ['w', 'ArrowUp'] },
    { id: 'panDown', name: 'Scroll down', group: 'Camera', keys: ['s', 'ArrowDown'] },
    { id: 'panLeft', name: 'Scroll left', group: 'Camera', keys: ['a', 'ArrowLeft'] },
    { id: 'panRight', name: 'Scroll right', group: 'Camera', keys: ['d', 'ArrowRight'] },
    { id: 'home', name: 'Centre on home', group: 'Camera', keys: ['h'] },
    { id: 'alert', name: 'Jump to attack alert (again: the next one)', group: 'Camera', keys: ['j'], isNew: true,
      tip: 'Goes to the latest attack on your base or forces; press again to go round the others still going on. The alert lines at the top and the pings on the radar can be clicked too.' },
    { id: 'speed', name: 'Scroll speed (Slow, Normal, Fast)', group: 'Camera', keys: ['F6'] },
    { id: 'stop', name: 'Stop', group: 'Orders', keys: ['x'], isNew: true },
    { id: 'guard', name: 'Guard', group: 'Orders', keys: ['g'], isNew: true },
    { id: 'amove', name: 'Attack move', group: 'Orders', keys: ['q'], isNew: true },
    { id: 'span', name: 'Attack ground', group: 'Orders', keys: ['f'], isNew: true },
    { id: 'dropat', name: 'Unload at', group: 'Orders', keys: ['u'], isNew: true },
    { id: 'selScreen', name: 'Select all units on screen', group: 'Orders', keys: ['e'], isNew: true },
    { id: 'stance', name: 'Stance: Guard, Aggressive, Hold position, Hold fire', group: 'Orders', keys: ['v'], isNew: true },
    { id: 'release', name: 'Release to Auto Dispatch', group: 'Orders', keys: ['r'], isNew: true },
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

  // ---- where the keys are kept: per account ----
  const uidNow = () => (typeof Account === 'object' && Account.signedIn ? Account.uid || '' : '');
  const slotKey = (uid) => (uid ? 'rh-keys:' + uid : 'rh-keys');
  function load(uid) {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(slotKey(uid)) || 'null'); } catch (_) {}
    return s && typeof s === 'object' && s.binds && typeof s.binds === 'object' ? { at: +s.at || 0, binds: s.binds } : { at: 0, binds: {} };
  }
  let scope = '', gen = 0;   // whose keys these are ('' signed out), and a count of account changes (stale answers)
  let saved = NEW ? load('') : { at: 0, binds: {} };   // { at, binds: { id: [k, k] } }
  function store() { if (NEW) try { localStorage.setItem(slotKey(scope), JSON.stringify(saved)); } catch (_) {} }
  // The server's clock: this computer's plus skew (learned from every answer). Edits are stamped with it.
  let skew = 0;
  const nowMs = () => Date.now() + skew;
  function learn(r) { const n = r && r.d && +r.d.now; if (n > 0) skew = n - Date.now(); }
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
  function changed(local) {
    rebuild();
    if (local) { saved.at = nowMs(); store(); push(); }
    note();
  }
  function setBinds(id, list) {
    const d = DEF.get(id), l = [list[0] || '', list[1] || ''];
    if (l[0] === (d[0] || '') && l[1] === (d[1] || '')) delete saved.binds[id]; else saved.binds[id] = l;
  }

  // The key of a keydown, as stored: letters in lower case; Shift+letter is the same key.
  const norm = (e) => (e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const LABEL = { ' ': 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace', Delete: 'Delete' };
  const label = (k) => (!k ? '' : LABEL[k] || (k.length === 1 ? k.toUpperCase() : k));
  // The control group a key is: 1 to 9 (number row or keypad, by the physical key, whatever Shift or the layout makes
  // of it: Shift+1 on a US keyboard is '!', but still group 1), or 0. The one test for both play (ui.js) and choosing a
  // key below, so a key that plays as a group can never be bound to anything else.
  const group = (e) => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || ''); return m ? +m[1] : /^[1-9]$/.test(e.key) ? +e.key : 0; };

  // ---- the account copy (supabase/settings.sql) ----
  // status: '' (signed out), 'syncing', 'saving', 'synced', 'took' (the account's newer keys came in), 'offline' (not
  // reached), 'error' (the account answered with an error: code), 'rejected' (the account refused the save).
  let pushing = false, dirty = false, status = '', code = 0;
  const listeners = [];
  const note = () => { for (const f of listeners) try { f(); } catch (_) {} };
  // Signed in, out or as someone else since the keys in use were loaded: switch to that account's own copy. Requests
  // still under way for the last account are dropped when they answer (gen).
  function useScope() {
    const u = NEW ? uidNow() : '';
    if (u === scope) return false;
    scope = u; gen++;
    saved = NEW ? load(u) : { at: 0, binds: {} };
    pushing = false; dirty = false; status = ''; code = 0;
    if (capture || pending) { capture = null; pending = null; }
    rebuild(); note();
    return true;
  }
  // One request for the account the keys in use belong to. Resolves { stale } if it no longer is (signed out, or another
  // account), else { ok, status, d }; never rejects.
  function call(fn, body) {
    const uid = scope, g = gen;
    const live = () => g === gen && uid === scope && uidNow() === uid;
    if (!uid || typeof Account !== 'object') return Promise.resolve({ stale: true });
    return Promise.resolve(Account.ready()).then((tok) => {
      if (!live()) return { stale: true };
      if (!tok) return { ok: false, status: 401, d: null };
      return fetch(SUPABASE.url + 'rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: SUPABASE.key, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
        .then((r) => r.text().then((x) => { let d = null; try { d = x ? JSON.parse(x) : null; } catch (_) {} return { ok: r.ok, status: r.status, d }; }))
        .catch(() => ({ ok: false, status: 0, d: null }));
    }).catch(() => ({ ok: false, status: 0, d: null })).then((r) => (r.stale || live() ? r : { stale: true }));
  }
  const failed = (r) => { status = r.status === 0 ? 'offline' : 'error'; code = r.status; };
  function push() {
    if (!NEW || !scope) return;
    if (pushing) { dirty = true; return; }
    pushing = true; dirty = false; status = 'saving'; note();
    const sentAt = saved.at;
    call('set_keybinds', { p_binds: saved.binds, p_at: saved.at }).then((r) => {
      if (r.stale) return;   // (not for the keys in use now: useScope has reset everything)
      pushing = false;
      learn(r);
      const d = r.d && typeof r.d === 'object' && !Array.isArray(r.d) ? r.d : null;
      if (!r.ok) failed(r);
      else if (!d || !d.binds) { status = 'rejected'; code = 0; }
      else if (saved.at !== sentAt) dirty = true;   // edited again meanwhile: send that
      else if (d.saved) { saved.at = +d.at || saved.at; store(); status = 'synced'; }   // (the server's stamp)
      else { take(d); status = 'took'; }   // the account had a newer edit: that one wins
      if (dirty) push(); else note();
    });
  }
  function take(d) {
    const b = d && d.binds && typeof d.binds === 'object' ? d.binds : {};
    const clean = {};
    for (const id of Object.keys(b)) if (byId.has(id) && !byId.get(id).fixed && Array.isArray(b[id])) clean[id] = [valid(b[id][0]) ? b[id][0] : '', valid(b[id][1]) ? b[id][1] : ''];
    saved = { at: +d.at || 0, binds: clean };
    store();
    changed(false);
  }
  // At start, at sign-in and on switching account: the newer of this computer's copy for the account and the account's.
  function sync() {
    useScope();
    if (!NEW || !scope) { status = ''; note(); return Promise.resolve(); }
    status = 'syncing'; note();
    return call('my_settings').then((r) => {
      if (r.stale) return;
      learn(r);
      if (!r.ok) { failed(r); note(); return; }
      const d = r.d && typeof r.d === 'object' && !Array.isArray(r.d) ? r.d : {};
      const at = +d.at || 0, local = Math.min(saved.at, nowMs());   // (a copy stamped by a fast clock counts as now)
      if (d.binds && at > local) { take(d); status = 'synced'; }
      else if (saved.at && local > at) { push(); return; }
      else status = 'synced';
      note();
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('load', () => {
      if (typeof Account === 'object') Account.onChange(() => { if (uidNow() !== scope) sync(); });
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
      for (const a of g.list) h += `<tr${a.tip ? ` title="${esc(a.tip).replace(/"/g, '&quot;')}"` : ''}><td>${esc(a.name)}${a.tip ? ` <small class="kb-tip">${esc(a.tip)}</small>` : ''}${a.fixed ? ' <small>(always Esc)</small>' : ''}</td><td>${slot(a, 0)}</td><td>${slot(a, 1)}</td></tr>`;
      h += '</table>';
    }
    if (NEW) h += '<h3 class="kb-group">Control groups</h3><table class="kb-table"><tr><td>Keep the selection as group 1 to 9</td><td colspan="2"><span class="kb-key kb-fixed">Ctrl+1</span> … <span class="kb-key kb-fixed">Ctrl+9</span></td></tr>'
      + '<tr><td>Select the group (twice quickly: go to it)</td><td colspan="2"><span class="kb-key kb-fixed">1</span> … <span class="kb-key kb-fixed">9</span></td></tr></table>';
    h += '<h3 class="kb-group">Mouse (fixed)</h3><table class="kb-table">'
      + [['Select', 'Left click a unit, or drag a box'], ...((() => { try { return localStorage.getItem('rh-mouse') === 'legacy'; } catch (_) { return false; } })()
        ? [['Order (legacy mouse)', 'Left click the ground or a target (the pointer shows the order)'], ['Deselect', 'Right click']]
        : [['Order', 'Right click: the ground to move, an enemy to attack, or a transport, building, ore field or depot for its own action (the pointer shows the order)'], ['Deselect', 'Left click empty ground, or Esc'], ['Call off a waiting command', 'Right click, or Esc']]),
        ['Add to selection', 'Shift + click or drag'], ['Go to an attack', 'Click its line at the top, its arrow at the edge or its ping on the radar'], ['Mouse scheme', 'Options: Mouse (modern or legacy)'],
        ['Smart Area Attack', 'Drag with the right button over enemies'], ['Cancel production', 'Right click the build icon'], ['Primary building', 'Double click'], ['Scroll', 'Hold the middle button and drag; rest the pointer at the edge'],
        ['Radar', 'Click or drag on the radar'], ['Zoom', 'Mouse wheel (towards the pointer)'], ['Map ping (team games)', 'Alt + click'], ['Chat', 'Enter (Shift + Enter: everyone)']]
        .map(([a, b]) => `<tr><td>${a}</td><td colspan="2">${b}</td></tr>`).join('') + '</table>';
    const st = !scope ? 'Kept on this computer, for playing signed out (each account keeps its own). Sign in (Profile) to keep them in your account.'
      : status === 'synced' ? 'Kept on this computer and in your account.'
      : status === 'took' ? 'Your account had newer keys from another computer: they are in use now.'
      : status === 'offline' ? 'Kept on this computer; your account could not be reached, it will be updated later.'
      : status === 'error' ? `Kept on this computer and working; your account could not save them (error ${code}).`
      : status === 'rejected' ? 'Kept on this computer and working; your account refused to save them.'
      : 'Kept on this computer; updating your account…';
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
      if (e.repeat) return;   // (still held from before: wait for a fresh press)
      if (group(e)) { flash(`${/^Numpad/.test(e.code || '') ? 'Keypad ' : ''}${group(e)}${e.shiftKey ? ' (with Shift too)' : ''} is kept for control groups`); return; }   // (the same test as in play)
      if (e.ctrlKey || e.metaKey || e.altKey || k in RESERVED) { flash(k in RESERVED && RESERVED[k] ? `${label(k)} is kept for ${RESERVED[k]}` : `${label(k)} cannot be used`); return; }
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
    get scope() { return scope; },
    get saved() { return saved; },
    onChange(f) { listeners.push(f); },
    cancelCapture() { capture = null; pending = null; },
  };
})();
