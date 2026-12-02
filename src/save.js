'use strict';
// Save and continue a skirmish. One slot per device: the most recent skirmish, saved on its own
// (when the menu opens, when the phone locks or switches apps, and every couple of minutes) and
// cleared when that game ends. Kept in IndexedDB, which has room for it.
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
  const fromPath = (path) => path.reduce((o, k) => o[k], ROOTS);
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
      else for (const k in n) o[k] = dec(n[k]);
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

  let pictures = null;   // a picture save under way
  // view: { faction, diffKey, cam, match } from the sidebar, the camera and the match report.
  function save(view) {
    try {
      if (!G || G.over) return Promise.resolve(null);
      const t0 = performance.now();
      const state = freeze(G);
      const meta = { at: Date.now(), t: G.t, faction: view.faction, foe: G.teams[foeOf(G.me)].faction, diffKey: view.diffKey, version: VERSION, map: G.mapId, size: MAP, hbase: 1, match: view.match || null };
      const done = put(KEY, { meta, state, cam: view.cam, ms: Math.round(performance.now() - t0) }).then(() => put(KEY + '-meta', meta));
      // An old save's ground pictures stay while the game it was continued as needs them; otherwise they go.
      if (!G.legacyGround && !pictures) pictures = tx('readwrite', (s) => s.delete(KEY + '-pictures')).then(() => { pictures = null; });
      return done;
    } catch (_) { return Promise.resolve(null); }
  }
  // The saved game's summary, for the menu, or null.
  // A save made on a different map size (before 2026.10.31.2: 112 cells) cannot be continued. Saves before
  // maps had their own sizes do not name their map; they were all 144 cells.
  const fits = (m) => m && m.hbase && m.size === mapSize(m.map);
  const info = () => get(KEY + '-meta').then((m) => (fits(m) ? m : null));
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
  // Puts the saved game in G; resolves to { faction, diffKey, cam } or null.
  async function load() {
    try {
      const rec = await get(KEY);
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
      G = g;
      return { faction: rec.meta.faction, diffKey: rec.meta.diffKey, cam: rec.cam, match: rec.meta.match };
    } catch (_) { return null; }
  }
  const clear = () => Promise.all([tx('readwrite', (s) => s.delete(KEY)), tx('readwrite', (s) => s.delete(KEY + '-meta')), tx('readwrite', (s) => s.delete(KEY + '-pictures'))]);

  return { save, load, info, clear, freeze, thaw, adopt };
})();
