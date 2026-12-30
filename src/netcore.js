'use strict';
// The host side of an online battle, shared by a hosting phone (net.js) and the dedicated server
// (server/server.js). Whoever runs the battle keeps one "peer" per remote player and several times
// a second sends each of them what changed that they are allowed to see (a snapshot). Their orders
// come back as commands and are carried out for their own side only.
const NetCore = (() => {
  const ORE_EVERY = 5;         // ore changes go out with every fifth snapshot
  let hosting = false;         // true while this copy runs a battle for remote players
  let onOver = null;           // called when the battle ends (to send the result)

  // ---------------------------------------------------------------------------
  // Encoding: entity references become { $e: id }, numbers are rounded, rules and canvases stay home.
  const isEnt = (v) => v && typeof v === 'object' && v.def !== undefined && v.id !== undefined && !!v.kind;
  const round = (v) => Math.round(v * 100) / 100;
  // Unit and structure rules travel by name: { $d: ['u' or 'b', type] }.
  const DEF_OF = new Map();
  for (const t in UNIT_DEFS) DEF_OF.set(UNIT_DEFS[t], ['u', t]);
  for (const t in BUILD_DEFS) DEF_OF.set(BUILD_DEFS[t], ['b', t]);
  const defOf = (d) => (d[0] === 'u' ? UNIT_DEFS : BUILD_DEFS)[d[1]];
  const isCanvas = (v) => (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) || (v && typeof v.getContext === 'function');
  function rep(k, v) {
    if (k === 'sent' || k === 'path' || k === '_to') return undefined;
    if (DEF_OF.has(v)) return { $d: DEF_OF.get(v) };
    if (typeof v === 'number') return round(v);
    if (v && typeof v === 'object') {
      if (isEnt(v) && k !== '') return { $e: v.id };
      if (isCanvas(v)) return undefined;
      if (ArrayBuffer.isView(v)) return Array.from(v, round);
    }
    return v;
  }
  const pack = (v) => JSON.parse(JSON.stringify(v, rep) || 'null');
  function unpack(v) {
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = unpack(v[i]); return v; }
    if (v.$e !== undefined) return G.byId.get(v.$e) || null;
    if (v.$d !== undefined) return defOf(v.$d);
    for (const k in v) v[k] = unpack(v[k]);
    return v;
  }

  // ---------------------------------------------------------------------------
  // Fields a remote player never needs: the host's own timers and bookkeeping. `anim` (the walk
  // cycle) the remote copy keeps itself.
  const SKIP = new Set(['def', 'c4By', 'plantT', 'demoAt', 'rehunt', 'smokeT', 'clearT', 'burnBy', 'burnTick', 'unloadT', 'capU', 'raidCrew', 'apcBack', 'liftWait', 'cover', 'coverBan', 'healT', 'lowT', 'strafe', 'path', 'pathIdx', 'needPath', 'lastX', 'lastY', 'stuckN', 'stuckT', 'think', 'cd', 'cd2', 'extT', 'sent', 'fan', 'apT', 'apA', 'slideT', 'dockU', 'qSpot', 'qRef', 'dockBest', 'dockBan', 'aiMove', 'stallN', 'pathT', 'waitLeader', 'waitSince', 'waitBan',
    'smokeT', 'revealT', 'dmgSeen', 'dmgHp', 'dropT', 'dmgFxT', 'popK', 'popHold', 'anim', 'htimer', 'hcell', 'crowdT', 'cornerT', 'prog', 'squeezeT', 'nearBest', 'clankT', 'final', 'roll', 'rollTo', 'fireT', 'shotAt', 'twinNext', 'twinTarget', 'plumeT', 'flareT', 'jetOn', 'jetD', 'jetSeen', 'burnT', 'bayHold', 'lockOn', 'bayN', 'lock', 'detT', 'spotted', 'boardT']);   // fireT: the copy lights the flash itself from `shots`
  // Round 2: Smart Area Attack's bookkeeping stays on the host; a unit's stance and who commands it (the player or Auto Dispatch)
  // go to its owner, allies and spectators only, so an opponent cannot read them off a unit it sees.
  for (const k of ['saaBan', 'saaD', 'saaProg', 'saaShots', 'saaT']) SKIP.add(k);
  for (const k of ['wing', 'sortie', 'carrier', 'leg', 'homeT', 'landT', 'stockT', 'restocking', 'dock']) SKIP.add(k);   // the deck (deck, apron) travels, flight assignments stay on the host
  SKIP.add('planRT');   // (R3: world.js planDiscover's clock)
  const OWN = new Set(['cstance', 'manual', 'manualFrom', 'reserve', 'staged', 'spare']);
  const COARSE = new Set(['x', 'y', 'alt']);   // to a tenth of a pixel
  const OBJ = '\u0000';   // marks an object field, kept as JSON for comparing
  function field(v) {
    if (typeof v === 'number') return round(v);
    if (v === null || typeof v !== 'object') return v;
    if (isEnt(v)) return OBJ + JSON.stringify({ $e: v.id });
    return OBJ + JSON.stringify(v, rep);
  }
  // What a remote sidebar and debrief use of each side.
  const TEAM = ['id', 'faction', 'isAI', 'ally', 'credits', 'power', 'low', 'auto', 'focusSide', 'assist', 'assistSide', 'waiting', 'queues', 'stats', 'powers', 'powerPen', 'name', 'out', 'upgrades', 'research', 'labs', 'gen'];
  const teamJSON = (t) => JSON.stringify(Object.fromEntries(TEAM.map((k) => [k, k === 'credits' ? Math.round(t[k]) : t[k]])), rep);
  // To an opponent (not the side itself, not an ally, not a spectator or replay, P.all): only what that side could see of the other.
  // General Rank: the public rank alone (no XP, unspent points, choices bought or log: gen.pub marks the stand-in); no power charges,
  // research under way or research done. What the powers do still reaches them as effects, flights and shells they see.
  // (R3, dynamic fog: nor its credits, power, build queues, what it waits on, its Auto Dispatch and assist settings; its battle
  // statistics only once the battle is over, for the debrief. Before, an opponent's copy was sent them all the battle long.)
  const PRIVATE = ['powers', 'powerPen', 'upgrades', 'research', 'labs', 'credits', 'power', 'queues', 'waiting', 'auto', 'focusSide', 'assist', 'assistSide'];
  const pubGen = (g) => ({ pub: true, rank: g ? g.rank : 1, xp: 0, pts: 0, spent: {}, pk: 0, pv: 0, sg: 0, sp: 0, sw: [], log: [] });
  // (R4: its low power as the opponent last saw it, world.js lowSeen: a structure lost or built out of their sight does not show.)
  const teamPublicJSON = (t, P) => JSON.stringify(Object.fromEntries(TEAM.filter((k) => !PRIVATE.includes(k) && (k !== 'stats' || G.over)).map((k) => [k, k === 'gen' ? pubGen(t.gen) : k === 'low' && P && !P.all ? lowSeen(t.id, P.side) : t[k]])), rep);

  // A remote player: side is the side they command. full: the next snapshot carries everything and
  // their copy starts afresh (after a reconnect).
  // Set on a peer afterwards: watch (the whole map, a beaten player watching), all (everything, every side's news as it
  // changes, camouflage too: a spectator or a replay, which command no side), every (a snapshot every nth round: a
  // replay's 5 a second; the sounds and effects of the rounds between are kept for it).
  function peer(side, resync) {
    const p = { side, sent: new Map(), fogSent: new Uint8Array(NCELLS), oreSent: new Uint16Array(NCELLS), gemSent: new Uint8Array(NCELLS),
      teamSent: [], snapN: 0, full: !!resync };
    if (resync) p.oreSent.fill(0xffff);
    return p;
  }
  // What a side shares with: its own fog and units, and (in a team game) its allies'.
  const fogOf = (side) => G.fog[side];
  let ALL = null;
  const friendly = (team, side) => team === side || (typeof alliedSides === 'function' && alliedSides(team, side));

  // A remote player only needs what they can see: no news of the other sides, or of smoke, shots
  // and sounds, out in ground they have not uncovered. (A unit leaving their sight still gets the
  // snapshot that takes it out of sight.) Nothing is lost: what was held back goes out once uncovered.
  function snapshot(P, fx, ev) {
    const fog = fogOf(P.side);
    const view = P.watch ? (ALL && ALL.length === NCELLS ? ALL : (ALL = new Uint8Array(NCELLS).fill(1))) : fog;   // a beaten player watching sees everything
    // (Dynamic fog, 2026-12-21: what is happening is sent only where the player has live sight (world.js liveSight): units,
    // shots, effects, sounds and ore. An enemy unit leaving it is taken off the player's copy (r) and sent whole again when seen;
    // an enemy structure out of sight is left as last sent (the player's last-known picture), and its end is sent only once its
    // ground is in sight again. Uncovered ground (fog) is still sent as before.)
    const live = P.watch || P.all ? view : liveSight(P.side);
    const clampX = (v) => Math.max(0, Math.min(WORLD - 1, v));
    const seen = (x, y) => Number.isFinite(x) && Number.isFinite(y) && !!live[cellOfPos(clampX(x), clampX(y))];
    const bldSeen = (x) => typeof x.cx === 'number' && bldLive(live, x);
    function shown(x, last) {
      if (P.all || friendly(x.team, P.side)) return true;
      if (x.kind === 'unit' && x.inHouse && x.inHouse.kind === 'bld') return false;   // a crewed post's crew (world.js): never to an opponent
      // (R2: anything camouflaged from them (a Submarine diving, a Pillbox or emplacement closing up, a Convoy Screen) is not shown;
      // one on their copy is taken off it with its id alone (r), nothing else about it, wherever it is: below)
      if (camoHidden(x, P.side)) return false;
      if (x.kind === 'bld') return bldSeen(x);
      return seen(x.x, x.y);
    }
    const e = {}, r = [], sent = P.sent;
    // What the side remembers of enemy structures out of sight (world.js G.mem): a copy that has not been sent them yet (a
    // reconnect or a resync starts the copy afresh) is sent as remembered, not as it is now; destroyed ones still remembered too.
    const mem = !P.all && G.mem ? G.mem[allyOf(P.side)] : null;
    let list = G.entities;
    if (mem) { let extra = null; for (const id in mem) if (mem[id].kind === 'bld' && mem[id].alive && !sent.has(+id) && !(G.byId.get(+id) || {}).alive) (extra || (extra = [])).push(mem[id]); if (extra) list = G.entities.concat(extra); }
    for (const x0 of list) {
      if (!x0.alive) continue;
      let x = x0, last = sent.get(x.id), out = null;
      if (!shown(x, last)) {
        if (P.all || friendly(x.team, P.side) || (x.kind === 'bld' && !mem)) continue;
        // Out of their live sight, or camouflaged. A structure their side remembers: as remembered (sent only to a copy that has not
        // had it); one it does not (camouflage closed again, or never known): off their copy. A unit: off their copy.
        const rm = x.kind === 'bld' && !camoHidden(x, P.side) ? mem[x.id] : null;
        if (rm && rm.alive) { if (last) continue; x = rm; }
        else { if (last) { r.push(x.id); sent.delete(x.id); } continue; }
      }
      if (!last) sent.set(x.id, (last = {}));
      for (const k in x) {
        if (SKIP.has(k) || k === 'ghost') continue;
        // A Route Post's arrival time: to an opponent only once its warning shows (art.js ROUTE_CUE, 2.2 s ahead), so the
        // transfer is not known earlier than the cue shows it; to its owner, allies and spectators as it is set.
        if (OWN.has(k) && !P.all && !friendly(x.team, P.side)) continue;
        if (k === 'routeIn' && x[k] != null && !P.all && !friendly(x.team, P.side) && x[k] - G.t > ROUTE_CUE) continue;
        // An income structure's timers (round 17, income.js `inc`): to an opponent only the crate falling onto a Supply pad, which
        // they can see; never when the next payout is due.
        const v = k === 'inc' && x[k] && !P.all && !friendly(x.team, P.side) ? field(x[k].crate ? { crate: x[k].crate } : null)
          : COARSE.has(k) && typeof x[k] === 'number' ? Math.round(x[k] * 10) / 10 : field(x[k]);
        if (last[k] === v) continue;
        last[k] = v;
        (out || (out = {}))[k] = typeof v === 'string' && v[0] === OBJ ? JSON.parse(v.slice(1) || 'null') : v;
      }
      for (const k in last) if (!(k in x)) { delete last[k]; (out || (out = {}))[k] = null; }
      if (out) e[x.id] = out;
    }
    for (const [id, last] of sent) {
      const x = G.byId.get(id);
      if (x && x.alive) continue;
      if (!P.all && last.kind === 'bld' && last.team !== undefined && !friendly(last.team, P.side) && (mem ? !!(mem[id] && mem[id].alive) : !bldSeen(last))) continue;   // (gone out of sight: still standing for them while their side remembers it)
      r.push(id); sent.delete(id);
    }
    const s = { k: 's', t: round(G.t), e, r, p: G.projectiles.filter((p) => !p.dead && seen(p.x, p.y)).map(pack) };
    if (P.full) { s.full = true; P.full = false; }
    // Live sight from reconnaissance (Radar Sweeps, glimpses): the player's own copy draws its fog from it (world.js liveSight).
    if (!P.all) {
      const sw = (G.sweeps || []).filter((w) => w.until > G.t && friendly(w.team, P.side));
      const k = JSON.stringify(sw);
      if (k !== P.swSent) { s.sw = sw; P.swSent = k; }
    }
    // (a General Rank strike's target cue, `warnTeam`: also to the caster's side and friends wherever it is, rank.js genWarn)
    // (`onlyTeam`: a Radar Sweep's ring, to that side, its allies and spectators only)
    const near = fx.filter((f) => (f.onlyTeam === undefined || P.all || friendly(f.onlyTeam, P.side)) && (typeof f.x !== 'number' || seen(f.x, f.y) || (f.warnTeam !== undefined && friendly(f.warnTeam, P.side))));
    if (near.length) s.fx = near.map(pack);
    // Sounds and shakes where seen; announcer lines for this player only.
    // (R2: marks on the ground (what a death leaves, scorch, craters, dug ones too, rubble, wrecks baked in, foundations) go when
    // their spot is in this player's live sight, or their side saw the spot as it was made (ev._sa); one made out of sight waits in P.markWait and goes once they look there, so a
    // fight they never saw is not told by its marks. Each goes once; an aftermath item keeps its own birth time and life, and one
    // already over by then is dropped on arrival (aftermath.js amPut).)
    const myBit = 1 << (allyOf(P.side) & 31), decalAt = decalXY, saw = (v) => typeof v._sa === 'number' && !!(v._sa & myBit);
    const MW = P.markWait || (P.markWait = []);
    const mine = [];
    if (MW.length && !P.all) { let j = 0; for (const v of MW) { if (seen(...decalAt(v))) mine.push(v); else MW[j++] = v; } MW.length = j; }
    for (const v of ev) {
      const ok = v[0] === 's' ? seen(v[2], v[3]) : v[0] === 'k' ? seen(v[1], v[2]) : v[0] === 'e' ? !P.all && v[2] === P.side : v[0] === 'c' ? !P.all && v[4] === P.side
        : v[0] === 'd' ? (P.all || saw(v) || seen(...decalAt(v)) || (MW.push(v), false)) : true;   // (no announcer for a spectator or replay)
      if (ok) mine.push(v);
    }
    if (MW.length > MARK_WAIT) MW.splice(0, MW.length - MARK_WAIT);
    // (R3: a kept mark (G.keepMarks, a co-op battle's) notes each alliance it has gone to, so a continued battle sends each side only its own)
    if (!P.all) for (const v of mine) if (v[0] === 'd' && v._k) v._k[2] = (v._k[2] || 0) | myBit;
    if (mine.length) s.ev = mine.map((v) => (v[0] === 'e' ? (v.length > 3 ? ['e', v[1], v[3], v[4]] : ['e', v[1]]) : v[0] === 'c' ? ['c', v[1], v[2], v[3]] : v));
    // A replay's recorder: how long before this snapshot each event happened, in hundredths of a second (replay.js plays
    // them then; replays without `et` spread each snapshot's sounds instead).
    if (mine.length && P.times) s.et = mine.map((v) => Math.max(0, Math.round((s.t - (typeof v._t === 'number' ? v._t : s.t)) * 100)));
    // A Rebel player's own Hidden Route (world.js routeView): to that player only, whenever it changes; never to an opponent,
    // an ally or a spectator (the posts' own arrival cue, routeIn, goes with the post to whoever sees it).
    if (!P.all && G.teams[P.side] && G.teams[P.side].route) { const rv = JSON.stringify(routeView(G.teams[P.side])); if (rv !== P.routeSent) { s.rt = JSON.parse(rv); P.routeSent = rv; } }
    // Their own side (and allies) whenever it changes; the others now and then.
    for (let i = 0; i < G.teams.length; i++) {
      if (!P.all && !friendly(i, P.side) && P.snapN % 20 && !G.over && s.full !== true) continue;
      const tm = !P.all && !friendly(i, P.side) ? teamPublicJSON(G.teams[i], P) : teamJSON(G.teams[i]);
      if (tm === P.teamSent[i]) continue;
      (s.tm || (s.tm = []))[i] = JSON.parse(tm); P.teamSent[i] = tm;
    }
    const f = [];
    for (let i = 0; i < NCELLS; i++) if (fog[i] && !P.fogSent[i]) { P.fogSent[i] = 1; f.push(i); }
    if (f.length) s.fog = f;
    if (P.snapN++ % ORE_EVERY === 0) {
      const o = [];
      // (R2: in live sight as it is; elsewhere as the side last saw it (world.js G.oreMem), so a copy started afresh, a reconnect or
      // a resync, gets the remembered fields, never the ones mined out of sight since; R3: only on ground it has explored, the rest
      // its copy has from the map as it began: before, every cell went in a match's first snapshot and each resync, 0.3 to 2 MB)
      const om = !P.all && G.oreMem ? G.oreMem[allyOf(P.side)] : null;
      for (let i = 0; i < NCELLS; i++) {
        const ore = live[i] || !om ? G.ore[i] : om.ore[i], gem = live[i] || !om ? G.gem[i] : om.gem[i];
        if ((ore !== P.oreSent[i] || gem !== P.gemSent[i]) && (live[i] || (om && fog[i]))) { P.oreSent[i] = ore; P.gemSent[i] = gem; o.push(i, ore, gem); }
      }
      if (o.length) s.ore = o;
    }
    // Walls and gates: the cells that changed, where this player can see (with the ore, every fifth snapshot).
    if (G.wallEver && (P.snapN - 1) % ORE_EVERY === 0) {
      if (!P.wallSent || P.wallSent.length !== NCELLS) {
        P.wallSent = new Uint32Array(NCELLS);
        // The map's own wall: the remote copy laid it too (genLayoutMap), so only its changes are sent (a piece shot down
        // out of their sight still goes when they next see the cell).
        const d = WALLS.concrete, v0 = d.id | (WALL_NEUTRAL << 4) | (d.hp << 8);
        for (const c of mapWallCells(MAPS[G.mapId])) P.wallSent[c] = v0;
      }
      const w = [];
      // (R2: walls in live sight, and the side's own and allies' anywhere, as they are; elsewhere as last seen (world.js G.wallMem))
      const wm = !P.all && G.wallMem ? G.wallMem[allyOf(P.side)] : null;
      for (let i = 0; i < NCELLS; i++) {
        const now = live[i] || !wm || (G.wall[i] && friendly(G.wallTeam[i], P.side));
        const wi = now ? G.wall[i] : wm.w[i], wt = now ? G.wallTeam[i] : wm.t[i], wh = now ? G.wallHp[i] : wm.h ? wm.h[i] : G.wallHp[i];
        const v = wi | (wt << 4) | (wh << 8);
        if (v !== P.wallSent[i] && (now || wm)) { P.wallSent[i] = v; w.push(i, wi, wt, wh); }
      }
      if (w.length) s.wl = w;
    }
    // Bridge spans that can be destroyed: all of them whenever one changes (health, standing).
    if (G.spans && G.spans.length) {
      // (R3: each as this player's side knows it: as it is while any of its cells is in their live sight, else as last seen,
      // world.js spanKnown; before, every span's fall and health went to everyone wherever it was)
      const sp = JSON.stringify(G.spans.map((x0) => { const x = P.all || P.watch ? x0 : spanKnown(x0, P.side); return [Math.max(0, Math.ceil(x.hp)), x.alive ? 1 : 0]; }));
      if (sp !== P.spSent) { P.spSent = sp; s.sp = JSON.parse(sp); }
    }
    // Village houses: health (0: down), the side holding it and how many are in it, all of them whenever one changes.
    if (G.houses && G.houses.length) {
      // (R2: each as this player's side knows it: as it is in their live sight, else as last seen (world.js G.mem), else as the map
      // made it, held by nobody)
      const hm = !P.all && G.mem ? G.mem[allyOf(P.side)] || {} : null;
      const hk = (x) => { if (!hm || bldSeen(x)) return x; const r = hm[x.id]; return r || { alive: true, hp: x.maxHp || x.hp, team: -1, n: 0 }; };
      const hv = G.houses.map((x0) => { const x = hk(x0); return [x.alive ? Math.max(1, Math.ceil(x.hp)) : 0, x.team, x.n || 0]; }), key = hv.join(';');
      if (key !== P.hvSent) { P.hvSent = key; s.hv = hv; }
    }
    // The debrief's log as it grows (a sample every 15 s), so a phone that has to end the battle on its own
    // (it could not reconnect) still has its graphs. Each list goes from where this player's copy is.
    const L = G.log, ls = P.logSent || (P.logSent = [0, 0, 0]);
    // (R3: an opponent's columns (army, income, structures, refineries, trucks), its events, its fallen and its waves only once the
    // battle is over (the 'end' message carries the whole log); before, every side's were sent all the battle long.
    // R4: and nothing that tells of them: the copy's own counts (P.logAt) place what is sent, and only the side's own and its allies'
    // events and fallen go, so how many an opponent had is not told by the positions or by a message with nothing in it; once the
    // log is open (the end, a spectator, a beaten player watching) the whole of it goes again from the start.)
    const open = P.all || P.watch || !!G.over, fr = (i) => open || friendly(i, P.side);
    const smp = (x) => (open ? x : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Array.isArray(v) ? v.map((y, i) => (fr(i) ? y : null)) : v])));
    const mineOf = (x) => open || x.team === undefined || fr(x.team);
    const at = P.logAt || (P.logAt = [0, 0, 0]);
    if (open && !P.logOpen) { P.logOpen = true; ls[0] = ls[1] = ls[2] = 0; at[0] = at[1] = at[2] = 0; }
    if (L.samples.length > ls[0] || L.events.length > ls[1] || L.fallen.length > ls[2]) {
      const sN = L.samples.slice(ls[0]).map(smp), eN = L.events.slice(ls[1]).filter(mineOf), fN = L.fallen.slice(ls[2]).filter(mineOf).map(pack);
      if (sN.length || eN.length || fN.length) {
        s.log = { at: at.slice(), s: sN, e: eN, f: fN, w: open ? L.waves : L.waves.map((y, i) => (fr(i) ? y : 0)) };
        at[0] += sN.length; at[1] += eN.length; at[2] += fN.length;
      }
      P.logSent = [L.samples.length, L.events.length, L.fallen.length];
    }
    if (G.over) s.over = { winner: G.over.winner, t: round(G.over.t) };
    if (G.over && L.pt && !P.ptSent) { s.pt = L.pt; P.ptSent = true; }   // (the playtest record, rank.js: at the end only, for the debrief)
    return s;
  }
  // One round of snapshots: send(peer, snapshot) for each peer that can take one now (ready(peer)).
  // Effects and events since the last round go to every peer at once, then are forgotten.
  function snapshots(peers, send, ready = () => true) {
    const fx = G.effects.filter((f) => !f.sent);
    for (const f of fx) f.sent = true;
    const ev = events; events = [];
    for (const P of peers) {
      // A peer left out of this round keeps its sounds and effects for its next snapshot: a slower peer (every: a snapshot
      // every nth round) or one held (hold: the game server's rounds for its replay recorder alone, server.js tick).
      const skip = P.hold || (P.every > 1 && (P.round = (P.round || 0) + 1) % P.every);
      if (skip || P.fxq) { if (P.fxq) { P.fxq.push(...fx); P.evq.push(...ev); } else { P.fxq = fx.slice(); P.evq = ev.slice(); } }
      if (skip) continue;
      let f = fx, e = ev;
      if (P.fxq) { f = P.fxq; e = P.evq; P.fxq = P.evq = null; }
      if (P.every > 1 || ready(P)) send(P, snapshot(P, f, e));
    }
  }

  // What the battle sets off that a remote copy cannot work out: sounds, shakes, marks on the
  // ground and announcer lines. (Ones set off by eye candy the remote copy runs itself are left
  // out: G.inFx.)
  let events = [];
  // Each event keeps the battle time it happened at (ev._t: not sent, JSON leaves out an array's named properties); a replay's
  // recorder (a peer with `times`) writes them as `et`, so a replay plays each sound at its moment, not all at its snapshot.
  const queueEv = (ev) => { if (hosting && G && !G.inFx && events.length < 400) { ev._t = G.t; events.push(ev); } };
  const KEEP_MARKS = 8000, MARK_WAIT = 4000;   // (MARK_WAIT: marks held for a player until they look there, the newest so many)
  const decalXY = (v) => { const a = v[2]; let x = a[1], y = a[2]; if ((v[1] === 'bibDecal' || v[1] === 'rubble') && typeof a[3] === 'number') { x += a[3] / 2; y += a[4] / 2; } return [x, y]; };
  const DECALS = ['scorch', 'crater', 'rubble', 'bakeWreck', 'bibDecal', 'padDecal', 'amSpawn'];   // (amSpawn: aftermath.js, the host's candidates for what a death leaves)
  const ORIG = {};
  const root = typeof window !== 'undefined' ? window : globalThis;
  for (const n of DECALS) {
    ORIG[n] = root[n];
    root[n] = function (...a) {
      if (hosting) {
        const ev = ['d', n, a.map((v) => (v === G.tctx ? { $c: 't' } : v === G.dctx ? { $c: 'd' } : pack(v)))];
        // (R2: the alliances that see the spot as the mark is made, a bit each (world.js fogSeenBits): a death is seen by those
        // watching it, though the one that died was their only eyes there; the rest get the mark once they look there)
        if (typeof fogSeenBits === 'function') { const [x, y] = decalXY(ev); if (typeof x === 'number' && typeof y === 'number') { const b = fogSeenBits(x, y); if (b !== null) ev._sa = b; } }
        queueEv(ev);
        // The game server keeps the marks of a co-op battle (G.keepMarks, saved with it), so phones continuing it get its
        // scars back (server.js sends them with 'marks'); the newest KEEP_MARKS, about 60 B each.
        // (R3: with the alliances it has gone to, a bit each: [name, arguments, bits]; netcore snapshot sets them, server.js sends a
        // continued battle's marks to each side by them)
        if (G && G.keepMarks) { const k = [n, ev[2], 0]; ev._k = k; G.keepMarks.push(k); if (G.keepMarks.length > KEEP_MARKS) G.keepMarks.splice(0, G.keepMarks.length - KEEP_MARKS); }
      }
      return ORIG[n].apply(this, a);
    };
  }
  let hooked = false;
  function hook() {
    if (hooked) return;
    hooked = true;
    const sfx = hooks.sfx, shake = hooks.shake, over = hooks.gameOver, evaFor = hooks.evaFor, cashFor = hooks.cashFor;
    hooks.sfx = (n, x, y) => { queueEv(['s', n, Math.round(x), Math.round(y)]); sfx(n, x, y); };
    hooks.shake = (x, y, a) => { queueEv(['k', Math.round(x), Math.round(y), round(a)]); shake(x, y, a); };
    hooks.evaFor = (side, msg, x, y) => { if (hosting && events.length < 400) { const v = x == null ? ['e', msg, side] : ['e', msg, side, x, y]; v._t = G.t; events.push(v); } evaFor(side, msg, x, y); };   // (x, y: a combat alert's spot)
    hooks.cashFor = (side, x, y, n) => { if (hosting && events.length < 400) { const v = ['c', Math.round(x), Math.round(y), n, side]; v._t = G.t; events.push(v); } cashFor(side, x, y, n); };
    hooks.gameOver = (won) => { if (hosting && onOver) onOver(); over(won); };
  }
  const endMsg = () => ({ k: 'end', over: { winner: G.over.winner, t: G.over.t, how: G.over.how }, log: pack(G.log) });
  function reset() { events = []; }

  // ---------------------------------------------------------------------------
  // Orders from a remote player, for their own side only.
  const COMMANDS = ['commandMove', 'commandAttack', 'commandHunt', 'commandGuard', 'commandStop', 'startProduction', 'cancelProduction',
    'placeStructure', 'launchPower', 'deployFob', 'setAuto', 'setAssist', 'recallAlly', 'setRepair', 'sellStructure', 'commandRepair', 'sendCredits',
    'setPrimary', 'setRally', 'commandAttackGround', 'commandEngineer', 'placeWalls', 'sellWall', 'commandGarrison', 'commandExit', 'startResearch', 'cancelResearch',
    'commandBoard', 'commandAirAssault', 'commandUnload', 'commandUnloadAt', 'commandAttackMove', 'commandRoute', 'spendPoint', 'commandSeize', 'commandDeploy', 'commandTunnelOut', 'commandTunnelHold',
    'commandAreaAttack', 'setStance', 'commandRelease'];   // (smartattack.js: the host checks the targets again, saaEligible)
  const ORIGC = {};
  for (const f of COMMANDS) ORIGC[f] = root[f];
  // WHAT A REMOTE PLAYER'S ORDER IS CHECKED FOR (Round 3, "strict online command validation"). Every command has a contract
  // (CMD: one entry per argument); the whole message is checked against it BEFORE anything in the game is touched, and an
  // order that fails is dropped whole, without an error back (a modified client learns nothing from it). No command function
  // runs on arguments its contract did not pass, so a refused order changes nothing (tools/sim/online-commands.js compares the
  // whole game state before and after each). The rules are the game's own (the same functions the host's own orders go
  // through); the contract only refuses what an honest client never sends.
  //   units   a list of 1..CMD_LIST entity references, each a different id; every one that still exists must be a unit of the
  //           sender's side (anything else, a structure or another player's unit: refused). Ones that died on the way are
  //           left out (an honest race), and with none left the order is refused.
  //   x, y    finite numbers on the map (a cell's width of slack past the edge, then clamped onto it)
  //   foe     something the sender may attack: an enemy unit or structure its side is shown (fairTarget: the snapshots' rule),
  //           or a village house an enemy holds, on ground it has uncovered
  //   others  see each kind below. An argument the contract marks optional may be left out or null; no extra arguments.
  const CMD_LIST = 600, CMD_STR = 48;
  const sees = (side, x, y) => { const f = G.fog[side]; return !!f && Number.isFinite(x) && Number.isFinite(y) && !!f[cellOfPos(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)))]; };
  // An enemy unit or structure the side is shown: the one rule for orders (here), Smart Area Attack (saaEligible) and the
  // snapshots (shown, above), world.js sideSees.
  function fairTarget(side, x) {
    return !!x && !!x.alive && (x.kind === 'unit' || x.kind === 'bld') && x.team !== undefined && hostile(side, x.team) && sideSees(side, x);
  }
  const BAD = {};   // (the one value a check returns for "refuse the order")
  const ent = (v) => (v && typeof v === 'object' && !Array.isArray(v) && Number.isInteger(v.$e) ? G.byId.get(v.$e) || null : BAD);   // null: no such entity any more
  // (R2: an enemy structure the sender's side remembers and does not see now is ordered at as remembered, the picture its player
  // was shown, whatever has happened to it since: world.js fogResolve. So an order never tells the sender it is gone or taken.)
  const memEnt = (side, v) => {
    if (!v || typeof v !== 'object' || !Number.isInteger(v.$e) || !G.mem) return null;
    const m = G.mem[allyOf(side)], r = m && m[v.$e];
    return r && r.alive && !bldLive(liveSight(side), r) ? r : null;
  };
  const str = (v) => (typeof v === 'string' && v.length > 0 && v.length <= CMD_STR ? v : BAD);
  const key = (table) => (side, v) => (str(v) !== BAD && typeof table() === 'object' && table() && Object.prototype.hasOwnProperty.call(table(), v) ? v : BAD);
  const T = {
    team: (side, v) => (v && typeof v === 'object' && !Array.isArray(v) && v.$t !== undefined ? G.teams[side] : BAD),
    units: (side, v) => {
      if (!Array.isArray(v) || !v.length || v.length > CMD_LIST) return BAD;
      const out = [], had = new Set();
      for (const r of v) {
        const e = ent(r);
        if (e === BAD || had.has(r.$e)) return BAD;
        had.add(r.$e);
        if (!e || !e.alive) continue;
        if (e.kind !== 'unit' || e.team !== side || e.carrier) return BAD;
        out.push(e);
      }
      return out.length ? out : BAD;
    },
    unit: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'unit' && e.team === side ? e : BAD; },
    bld: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'bld' && e.team === side ? e : BAD; },
    x: (side, v) => (typeof v === 'number' && Number.isFinite(v) && v >= -CELL && v <= WORLD + CELL ? Math.max(0, Math.min(WORLD - 1, v)) : BAD),
    cell: (side, v) => (Number.isInteger(v) && v >= 0 && v < MAP ? v : BAD),
    int: (side, v) => (Number.isInteger(v) && Math.abs(v) < 1e9 ? v : BAD),
    amount: (side, v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e9 ? v : BAD),
    bool: (side, v) => (typeof v === 'boolean' ? v : BAD),
    foe: (side, v) => {
      const e = memEnt(side, v) || ent(v);
      if (!e || e === BAD) return BAD;
      if (e.kind === 'house') return e.alive && e.n > 0 && e.team >= 0 && hostile(side, e.team) && sees(side, e.x, e.y) ? e : BAD;
      return fairTarget(side, e) ? e : BAD;
    },
    foes: (side, v) => {   // Smart Area Attack's list: every entry a real reference, each once; those not (or no longer) fair are left out
      if (!Array.isArray(v) || !v.length || v.length > CMD_LIST) return BAD;
      const out = [], had = new Set();
      for (const r of v) { const e = memEnt(side, r) || ent(r); if (e === BAD || had.has(r.$e)) return BAD; had.add(r.$e); if (fairTarget(side, e)) out.push(e); }
      return out.length ? out : BAD;
    },
    // An Engineer's job: a structure (its own to repair, an enemy's it is shown to capture) or a bridge span on uncovered ground.
    job: (side, v) => {
      const e = memEnt(side, v) || ent(v);
      if (!e || e === BAD) return BAD;
      if (e.kind === 'span') return sees(side, e.x, e.y) ? e : BAD;
      if (e.kind !== 'bld' || !e.alive) return BAD;
      return friendly(e.team, side) || fairTarget(side, e) ? e : BAD;
    },
    house: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'house' && sees(side, e.x, e.y) ? e : BAD; },
    carrier: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'unit' && e.team === side && (e.def.lift || e.def.apc || e.def.ferry) ? e : BAD; },
    tunnel: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'bld' && e.team === side && !!e.def.route ? e : BAD; },
    tunnelId: (side, v) => { const e = Number.isInteger(v) ? G.byId.get(v) : null; return e && e.alive && e.kind === 'bld' && e.team === side && !!e.def.route ? v : BAD; },
    depot: (side, v) => { const e = ent(v); return e && e !== BAD && e.alive && e.kind === 'bld' && e.team === side && !!e.def.depot ? e : BAD; },
    hulk: (side, v) => (Number.isInteger(v) && (G.hulks || []).some((h) => h.id === v && h.alive && sees(side, h.x, h.y)) ? v : BAD),
    side: (side, v) => (Number.isInteger(v) && !!G.teams[v] && v !== side ? v : BAD),
    which: (side, v) => {
      if (v === 'all') return v;
      if (!Array.isArray(v) || !v.length || v.length > CMD_LIST) return BAD;
      const had = new Set();
      for (const n of v) { if (!Number.isInteger(n) || n < 0 || had.has(n)) return BAD; had.add(n); }
      return v.slice();
    },
    stance: (side, v) => (typeof STANCES !== 'undefined' && STANCES.includes(v) ? v : BAD),
    // something a side can put in a queue: a unit or structure of data.js that any faction may build (the game's own
    // startProduction then decides whether THIS side can: available)
    build: (side, v) => { if (str(v) === BAD) return BAD; const own = (t) => Object.prototype.hasOwnProperty.call(t, v) && Array.isArray(t[v].factions); return own(UNIT_DEFS) || own(BUILD_DEFS) ? v : BAD; },
    structure: (side, v) => (str(v) !== BAD && Object.prototype.hasOwnProperty.call(BUILD_DEFS, v) ? v : BAD),
    power: key(() => POWERS), wall: key(() => WALLS), upgrade: key(() => UPGRADES), id: (side, v) => str(v),
  };
  // (a trailing ? marks an argument that may be left out or null)
  const CMD = {
    commandMove: ['units', 'x', 'x'], commandAttackMove: ['units', 'x', 'x'], commandGuard: ['units', 'x', 'x'], commandAttackGround: ['units', 'x', 'x'],
    commandUnloadAt: ['units', 'x', 'x'], commandAttack: ['units', 'foe'], commandAreaAttack: ['units', 'foes'],
    commandHunt: ['units'], commandStop: ['units'], commandExit: ['units'], commandUnload: ['units'], commandDeploy: ['units'], commandRelease: ['units'],
    setStance: ['units', 'stance'], commandRepair: ['units', 'depot?'], commandEngineer: ['units', 'job'], commandGarrison: ['units', 'house'],
    commandBoard: ['units', 'carrier'], commandRoute: ['units', 'tunnel', 'tunnelId?'], commandSeize: ['units', 'hulk'],
    startProduction: ['team', 'build'], cancelProduction: ['team', 'build'], placeStructure: ['team', 'structure', 'cell', 'cell'],
    launchPower: ['team', 'power', 'x?', 'x?'], commandAirAssault: ['team', 'x', 'x'], deployFob: ['unit'],
    setAuto: ['team', 'bool', 'side?'], setAssist: ['team', 'bool', 'side?'], recallAlly: ['team', 'bool?'],
    setRepair: ['bld', 'bool'], sellStructure: ['bld'], setPrimary: ['bld'], setRally: ['bld', 'x?', 'x?'],
    sendCredits: ['team', 'side', 'amount'], placeWalls: ['team', 'wall', 'cell', 'cell', 'cell', 'cell'], sellWall: ['team', 'cell', 'cell'],
    startResearch: ['team', 'upgrade', 'bld?'], cancelResearch: ['team', 'upgrade'], spendPoint: ['team', 'id'],
    commandTunnelOut: ['team', 'tunnelId', 'which'], commandTunnelHold: ['team', 'tunnelId', 'which'],
  };
  // The checked arguments of an order, or null when it is refused. Reads the game, changes nothing.
  function checkCommand(side, m) {
    if (!m || typeof m !== 'object' || typeof m.f !== 'string' || !Object.prototype.hasOwnProperty.call(CMD, m.f) || !Array.isArray(m.a) || !G || !G.teams[side] || G.teams[side].out) return null;
    const spec = CMD[m.f];
    if (m.a.length > spec.length) return null;
    const a = [];
    for (let i = 0; i < spec.length; i++) {
      const opt = spec[i].endsWith('?'), kind = opt ? spec[i].slice(0, -1) : spec[i], v = m.a[i];
      if (v === undefined || v === null) { if (!opt) return null; a.push(v === null ? null : undefined); continue; }
      const r = T[kind](side, v);
      if (r === BAD) return null;
      a.push(r);
    }
    // a place is both numbers or neither (a rally point cleared, a power with no aim)
    for (let i = 0; i + 1 < spec.length; i++) if (spec[i] === 'x?' && spec[i + 1] === 'x?' && (a[i] == null) !== (a[i + 1] == null)) return null;
    if (m.f === 'setAuto' && a[2] != null && !hostile(side, a[2])) return null;
    if (m.f === 'setAssist' && a[2] != null && !friendly(a[2], side)) return null;
    while (a.length && a[a.length - 1] === undefined) a.pop();
    return a;
  }
  function applyCommand(side, m) {
    let a = null;
    try { a = checkCommand(side, m); } catch (_) { a = null; }
    if (!a) return false;
    // (the contract passed: the game's own function runs, as for the host's own orders. A fault inside it would be a bug of the
    // game, not of the message; it is caught so that one player's order cannot stop the battle for everyone, and reported.)
    try { ORIGC[m.f](...a); } catch (err) { if (typeof console !== 'undefined') console.error('order failed: ' + m.f + ': ' + (err && err.message)); return false; }
    return true;
  }
  for (const f of COMMANDS) if (!CMD[f]) throw new Error('netcore: no contract for ' + f);   // a new remote command must say what it takes

  return {
    peer, snapshots, hook, teamPublicJSON, reset, applyCommand, checkCommand, fairTarget, CMD, endMsg, pack, unpack, round, isEnt, ORIG, ORIGC, COMMANDS,
    get hosting() { return hosting; }, set hosting(v) { hosting = !!v; },
    set onOver(f) { onOver = f; },
  };
})();
if (typeof module !== 'undefined') module.exports = NetCore;
