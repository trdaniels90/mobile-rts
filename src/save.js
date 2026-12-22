'use strict';
// Save and continue a skirmish. Each device keeps an autosave (the skirmish under way, saved on its own when the menu
// opens, when the phone locks or switches apps, and every couple of minutes, and cleared when that game ends) and three
// save slots the player writes from the menu (Saved games), kept until overwritten or deleted. Kept in IndexedDB, which
// has room for them. Signed in, every save is also kept in the player's account (Supabase: the private bucket `saves`
// and the table `saves`, supabase/saves.sql), so it can be continued on any device: the newer copy of each slot wins.
//
// The whole of G is saved as a graph: every object once, with references between them kept
// ({ $r: n }), so a unit's target is the same unit again after loading. Unit and structure stats
// and the other tables in data.js are saved by name ({ $s: path }); number grids as base64. The
// ground is painted again from the seed, and the marks of battle on it (scorch marks, craters, wrecks,
// bodies) are in G.marks. Saves from before 2026.11.12 kept the ground as two pictures: they still load.
const SaveGame = (() => {
  const DB = 'red-horizon', STORE = 'save', KEY = 'skirmish';
  const ROOTS = { FACTIONS, WARHEADS, UNIT_DEFS, BUILD_DEFS, POWERS, DIFFICULTY };
  const STATIC = new Map();
  (function index(o, path) {
    if (!o || typeof o !== 'object' || STATIC.has(o)) return;
    STATIC.set(o, path);
    for (const k in o) index(o[k], path.concat(k));
  })(ROOTS, []);
  // Units since taken out of the game, loaded as the one that replaced them (the Scout Marksman went on 2026-12-18).
  const GONE = { marksman: 'sniper' };
  const fromPath = (path) => path.reduce((o, k, i) => o[i === 1 && path[0] === 'UNIT_DEFS' && GONE[k] ? GONE[k] : k], ROOTS);
  // Not saved: rebuilt on loading (byId, the canvases, what is drawn) or for this session only.
  const SKIP = new Set(['grid', 'byId', 'ground', 'terrainCanvas', 'tctx', 'decals', 'dctx', 'seen', 'selection', 'place', 'paused', 'inFx', 'shroudDirty']);
  const TYPED = { Uint8Array, Uint16Array, Int32Array, Float32Array, Float64Array, Int16Array, Uint32Array, Int8Array };

  function b64(a) {
    const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(type, s) {
    const bin = atob(s), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new TYPED[type](u.buffer);
  }

  // A plain object, from this realm or another: the game server (server/headless.js) runs the game in a vm context but hands
  // it Node's own JSON, so what netcore.js pack() makes there has the other realm's Object.prototype. Before 2026-12-02 those
  // were saved as null: every kept wreck mark of a saved co-op battle (G.keepMarks) lost its unit, and phones continuing it
  // failed drawing them (models.js hullSprite: d.type), which also turned off the resident ground.
  const plain = (v) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null || (Object.getPrototypeOf(p) === null && typeof p.constructor === 'function' && p.constructor.name === 'Object'); };
  function freeze(root) {
    const ids = new Map(), nodes = [];
    const enc = (v) => {
      if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? { $n: String(v) } : v;
      if (STATIC.has(v)) return { $s: STATIC.get(v) };
      if (ArrayBuffer.isView(v)) return TYPED[v.constructor.name] ? { $a: v.constructor.name, d: b64(v) } : null;
      if (!Array.isArray(v) && !plain(v)) return null;   // canvases, maps and the like
      let id = ids.get(v);
      if (id !== undefined) return { $r: id };
      ids.set(v, (id = nodes.length));
      nodes.push(null);
      if (Array.isArray(v)) nodes[id] = v.map(enc);
      else {
        const o = {};
        for (const k in v) if (v !== root || !SKIP.has(k)) { const x = v[k]; if (x !== undefined && typeof x !== 'function') o[k] = enc(x); }
        nodes[id] = o;
      }
      return { $r: id };
    };
    enc(root);
    return JSON.stringify(nodes);
  }
  function thaw(text) {
    const nodes = JSON.parse(text);
    const objs = nodes.map((n) => (Array.isArray(n) ? [] : {}));
    const dec = (v) => {
      if (v === null || typeof v !== 'object') return v;
      if (v.$r !== undefined) return objs[v.$r];
      if (v.$s !== undefined) return fromPath(v.$s);
      if (v.$a !== undefined) return unb64(v.$a, v.d);
      if (v.$n !== undefined) return Number(v.$n);
      return v;
    };
    nodes.forEach((n, i) => {
      const o = objs[i];
      if (Array.isArray(n)) for (let j = 0; j < n.length; j++) o[j] = dec(n[j]);
      else {
        // (SIMOPT.unitShape, world.js: a unit or structure is laid out as addUnit / addBuilding lay them out, its later fields after, so a
        // loaded battle's entities share one layout too; a field it does not have stays undefined, which reads as missing)
        if (typeof SIMOPT === 'object' && SIMOPT.unitShape && n.def && (n.kind === 'unit' || n.kind === 'bld')) for (const k of n.kind === 'unit' ? UNIT_BASE.concat(UNIT_LATE) : BLD_BASE.concat(BLD_LATE)) o[k] = undefined;
        for (const k in n) o[k] = dec(n[k]);
      }
      if (!Array.isArray(o) && GONE[o.type]) o.type = GONE[o.type];
      else if (Array.isArray(o)) for (let j = 0; j < o.length; j++) if (GONE[o[j]]) o[j] = GONE[o[j]];
    });
    return objs[0];
  }

  // IndexedDB, wrapped: every call resolves (to null on any failure) and never throws.
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (_) { res(null); }
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then((d) => d && new Promise((res) => {
      try {
        const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
        t.oncomplete = () => res(req ? req.result : true);
        t.onerror = t.onabort = () => res(null);
      } catch (_) { res(null); }
    }));
  }
  const put = (k, v) => tx('readwrite', (s) => s.put(v, k));
  const get = (k) => tx('readonly', (s) => s.get(k));

  // The slots: the autosave and three the player writes. The autosave keeps the key it always had.
  const SLOTS = ['auto', '1', '2', '3'];
  const lkey = (slot) => (!slot || slot === 'auto' ? KEY : 'slot' + slot);
  let pictures = null;   // a picture save under way
  // view: { faction, diffKey, cam, match } from the sidebar, the camera and the match report. slot: 'auto' or '1' to '3'.
  function save(view, slot = 'auto') {
    try {
      if (!G || G.over) return Promise.resolve(null);
      if (!SLOTS.includes(slot)) slot = 'auto';
      if (!G.saveId) G.saveId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);   // this battle, in every slot and device
      const t0 = performance.now();
      const state = freeze(G);
      const meta = { at: Date.now(), t: G.t, faction: view.faction, foe: G.teams[foeOf(G.me)].faction, diffKey: view.diffKey, version: VERSION, map: G.mapId, size: MAP, hbase: 1, match: view.match || null,
        slot, gid: G.saveId, device: Report.device || '', uid: Account.uid || '' };
      const rec = { meta, state, cam: view.cam, ms: Math.round(performance.now() - t0) };
      const k = lkey(slot);
      const done = put(k, rec).then(() => put(k + '-meta', meta)).then((r) => { push(slot, rec); return r; });
      // An old save's ground pictures stay while the game it was continued as needs them; otherwise they go.
      if (slot === 'auto' && !G.legacyGround && !pictures) pictures = tx('readwrite', (s) => s.delete(KEY + '-pictures')).then(() => { pictures = null; });
      return done;
    } catch (_) { return Promise.resolve(null); }
  }
  // The autosave's summary, for the menu, or null.
  // A save made on a different map size (before 2026.10.31.2: 112 cells) cannot be continued. Saves before
  // maps had their own sizes do not name their map; they were all 144 cells.
  const fits = (m) => !!(m && m.hbase && m.size === mapSize(m.map));
  const info = () => get(KEY + '-meta').then((m) => (fits(m) ? m : null));

  // ---------------------------------------------------------------------------
  // The account's copies. Each is gzipped text: a line of JSON { meta, cam }, then the saved state. Needs
  // CompressionStream (iPhone: iOS 16.4 and later); without it saves stay on the device.
  const CANZ = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const URL0 = typeof SUPABASE === 'object' ? SUPABASE.url : '';
  let cloudCache = null;   // { at, rows: { slot: meta } }: the account's list, kept a little while
  const jwtSub = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch (_) { return ''; } };
  async function auth() {
    if (!CANZ || !Account.signedIn) return null;
    const t = await Account.ready();
    if (!t) return null;
    const uid = Account.uid || jwtSub(t);
    return uid ? { uid, h: { apikey: SUPABASE.key, Authorization: 'Bearer ' + t } } : null;
  }
  const fileUrl = (a, slot) => URL0 + 'storage/v1/object/saves/' + a.uid + '/' + slot + '.rhs';
  async function setRow(a, slot, meta) {
    const r = await fetch(URL0 + 'rest/v1/saves?on_conflict=user_id,slot', { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, a.h),
      body: JSON.stringify({ slot, meta, updated_at: new Date().toISOString() }) });
    if (r.ok && cloudCache) cloudCache.rows[slot] = meta;
    return r.ok;
  }
  async function upload(slot, rec) {
    try {
      const a = await auth();
      if (!a) return false;
      const blob = await new Response(new Blob([JSON.stringify({ meta: rec.meta, cam: rec.cam }) + '\n' + rec.state]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
      const r = await fetch(fileUrl(a, slot), { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' }, a.h), body: blob });
      if (!r.ok) return false;
      return await setRow(a, slot, Object.assign({}, rec.meta, { bytes: blob.size }));
    } catch (_) { return false; }
  }
  // One upload a slot at a time; a newer save waiting replaces an older one waiting.
  const queue = {}, sent = {};   // sent: the newest save time sent up a slot from here this session
  function push(slot, rec) {
    if (!CANZ || !Account.signedIn) return Promise.resolve(false);
    sent[slot] = Math.max(sent[slot] || 0, rec.meta.at || 0);
    const q = queue[slot] || (queue[slot] = { run: null, next: null });
    q.next = rec;
    if (!q.run) q.run = (async () => { let ok = false; while (q.next) { const r = q.next; q.next = null; ok = await upload(slot, r); } q.run = null; return ok; })();
    return q.run;
  }
  // The account's list ({ slot: meta }), or null (signed out, offline).
  async function cloudList(fresh) {
    if (!fresh && cloudCache && Date.now() - cloudCache.at < 20000) return cloudCache.rows;
    try {
      const a = await auth();
      if (!a) return null;
      const r = await fetch(URL0 + 'rest/v1/saves?select=slot,meta', { headers: a.h });
      if (!r.ok) return null;
      const rows = {};
      for (const x of await r.json()) if (x && SLOTS.includes(x.slot) && x.meta) rows[x.slot] = x.meta;
      cloudCache = { at: Date.now(), rows };
      return rows;
    } catch (_) { return null; }
  }
  async function download(slot) {
    try {
      const a = await auth();
      if (!a) return null;
      const r = await fetch(URL0 + 'storage/v1/object/authenticated/saves/' + a.uid + '/' + slot + '.rhs', { headers: a.h });
      if (!r.ok || !r.body) return null;
      const text = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
      const nl = text.indexOf('\n'), head = JSON.parse(text.slice(0, nl));
      return { meta: head.meta, cam: head.cam, state: text.slice(nl + 1) };
    } catch (_) { return null; }
  }
  // A save gone from the account (deleted, or its battle over): the row stays as { gone, gid, at }, so another device's
  // older copy of the same battle goes too; the file is deleted. gid: only if the account's copy is of that battle.
  async function cloudGone(slot, gid) {
    try {
      const a = await auth();
      if (!a) return;
      const rows = await cloudList(true);
      const c = rows && rows[slot];
      if (!c || c.gone || (gid && c.gid !== gid)) return;
      await setRow(a, slot, { gone: true, gid: c.gid || '', at: Date.now() });
      await fetch(fileUrl(a, slot), { method: 'DELETE', headers: a.h });
    } catch (_) {}
  }
  // Account deletion (profile.js): every file goes.
  async function wipeCloud() {
    const a = await auth();
    if (!a) return;
    await Promise.all(SLOTS.map((s) => fetch(fileUrl(a, s), { method: 'DELETE', headers: a.h }).catch(() => {})));
    cloudCache = null;
  }
  const localClear = (slot) => Promise.all([tx('readwrite', (s) => s.delete(lkey(slot))), tx('readwrite', (s) => s.delete(lkey(slot) + '-meta'))]);

  // The Saved games list: for each slot, the newer of this device's copy and the account's, or null.
  // [{ slot, meta, where: 'device' | 'account' }]. A copy kept here that the account lacks or has older (saved offline)
  // goes up to the account.
  async function list() {
    const out = [], cloud = await cloudList();
    for (const slot of SLOTS) {
      let l = await get(lkey(slot) + '-meta');
      if (!fits(l)) l = null;
      const c = cloud && cloud[slot];
      if (c && c.gone && l && l.gid && l.gid === c.gid && l.at <= c.at) { await localClear(slot); l = null; }
      const cl = c && !c.gone && fits(c) ? c : null;
      if (cl && (!l || cl.at > l.at)) out.push({ slot, meta: cl, where: 'account' });
      else if (l) {
        out.push({ slot, meta: l, where: 'device' });
        if (cloud && l.uid && l.uid === Account.uid && (!c || c.at < l.at) && !((sent[slot] || 0) >= l.at)) get(lkey(slot)).then((rec) => { if (rec) push(slot, rec); });
      } else out.push({ slot, meta: null, where: null });
    }
    return out;
  }

  // A saved battle's state made a world again (not yet G, no ground): the parts that are not saved, and
  // fixes for saves from older versions. size: the map's size when it was saved.
  function revive(state, size) {
    setMapSize(size);
    const g = thaw(state);
    g.byId = new Map(g.entities.map((e) => [e.id, e]));
    for (const s of g.spans || []) { s.def = SPAN; g.byId.set(s.id, s); }   // bridge spans (world.js addSpan)
    for (const h of g.houses || []) { h.def = HOUSE; g.byId.set(h.id, h); }   // village houses (world.js genVillage)
    if (!g.wall || g.wall.length !== NCELLS) { g.wall = new Uint8Array(NCELLS); g.wallTeam = new Uint8Array(NCELLS); g.wallHp = new Uint16Array(NCELLS); g.wallN = 0; }   // walls (a save from before them)
    // Alliances (team games, 2026.11.05): a save from before has none, each side its own. Allies share
    // one fog array, which the save keeps as copies: join them up again.
    g.teams.forEach((t, i) => { if (t.ally === undefined) t.ally = i; });
    const fogs = new Map();
    g.fog = g.teams.map((t, i) => fogs.get(t.ally) || fogs.set(t.ally, g.fog[i]).get(t.ally));
    if (!g.log.waves || g.log.waves.length < g.teams.length) { g.log.waves = g.teams.map((t, i) => (g.log.waves && g.log.waves[i]) || 0); g.log.lastH = g.teams.map((t, i) => (g.log.lastH && g.log.lastH[i]) || 0); }
    // General Rank (rank.js, 2026-12-08): a save from before has none: strikes and abandoned vehicles empty, and each side starts at rank 1
    // with 1 point when its team.gen is first read (genOf); research there kept in team.research moves to its building (world.js labsOf).
    if (!g.strikes) g.strikes = [];
    if (!g.hulks) g.hulks = [];
    if (!g.scenario) g.scenario = { wrecks: g.hulks.length > 0 };   // (a save from before the test-scenario gate: wrecks on the map mean that scenario)
    g.pace = typeof genPaceSet === 'function' ? genPaceSet(g.pace || 'control') : g.pace;   // (rank.js pacing: a save from before it is control)
    if (typeof genDropSet === 'function') g.drop = genDropSet(g.drop || '32');   // (rank.js drop rule: a save from before it is 32)
    // The Sniper (2026-12-18): a General Rank choice now, no longer the Tech Center research "Sniper program". A save that had finished
    // the research gets the choice without spending a point; research still under way is refunded (its spent credits back) and does not
    // grant the choice (world.js labsOf no longer knows it).
    for (const t of g.teams) {
      if (t.upgrades && t.upgrades.sniper) { delete t.upgrades.sniper; if (t.gen) t.gen.spent.sniper = 1; else t.gen = { xp: 0, rank: 1, pts: 1, spent: { sniper: 1 }, pk: 0, pv: 0, sg: 0, sp: 0, sw: [], log: [] }; }
      for (const [k, r] of Object.entries(t.labs || {})) if (r && r.id === 'sniper') { t.credits += r.spent || 0; delete t.labs[k]; }
      if (t.research && t.research.id === 'sniper') { t.credits += t.research.spent || 0; t.research = null; }
    }
    g.seen = g.fog[g.me]; g.selection = []; g.place = null; g.paused = false; g.inFx = false; g.shroudDirty = true;
    return g;
  }
  // The game server (server.js): a saved online co-op battle made the battle again. Its ground has no marks
  // (the server keeps none), so the scars of the battle are not on the phones' ground after a reload.
  function adopt(state, size) {
    const g = revive(state, size);
    newGround(g, null);
    G = g;
    return g;
  }
  // Puts a saved game in G; resolves to { faction, diffKey, cam, match, meta } or null. from: 'account' to fetch the
  // account's copy first (it is then kept on this device too).
  async function load(slot = 'auto', from) {
    try {
      let rec = null;
      if (from === 'account') {
        rec = await download(slot);
        if (rec && fits(rec.meta)) { await put(lkey(slot), rec); await put(lkey(slot) + '-meta', rec.meta); }
      }
      if (!rec) rec = await get(lkey(slot));
      if (!rec || !fits(rec.meta)) return null;
      const g = revive(rec.state, rec.meta.size);
      // The ground, painted again with its marks of battle (G.marks). A save from before there were marks kept the
      // ground as two pictures: those are drawn instead of painting (and kept, legacyGround, while this game goes on).
      let legacy = null;
      if (!g.marks || g.legacyGround) {
        const pic = await get(KEY + '-pictures');
        if (pic && typeof createImageBitmap === 'function') {
          try {
            const [a, b] = await Promise.all([createImageBitmap(pic.ground), createImageBitmap(pic.decals)]);
            legacy = { g: a, d: b };
          } catch (_) { legacy = null; }
        }
        g.legacyGround = !!legacy;
      }
      newGround(g, legacy);
      g.weather = null; g.clearSky = true;   // (no weather in any battle, owner 2026-11-29: a game saved with rain continues dry)
      if (!g.saveId && rec.meta.gid) g.saveId = rec.meta.gid;
      G = g;
      return { faction: rec.meta.faction, diffKey: rec.meta.diffKey, cam: rec.cam, match: rec.meta.match, meta: rec.meta };
    } catch (_) { return null; }
  }
  // The autosave cleared (the battle won, lost, quit, or a new one started): here, and in the account if it holds this battle.
  function clear() {
    const gid = G && G.saveId;
    if (gid) cloudGone('auto', gid);
    return Promise.all([localClear('auto'), tx('readwrite', (s) => s.delete(KEY + '-pictures'))]);
  }
  // A slot deleted from the Saved games list: here and in the account.
  function remove(slot) {
    if (slot === 'auto') return Promise.all([localClear('auto'), tx('readwrite', (s) => s.delete(KEY + '-pictures')), cloudGone('auto')]);
    return Promise.all([localClear(slot), cloudGone(slot)]);
  }

  return { save, load, info, list, clear, remove, wipeCloud, freeze, thaw, adopt, revive, get synced() { return CANZ && Account.signedIn; }, get canSync() { return CANZ; } };
})();
