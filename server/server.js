'use strict';
// Red Horizon's dedicated game server. Players meet in a room (a 4-letter code), and the battle runs
// here instead of on a phone: every phone is a guest that sends its orders and draws the snapshots it
// is sent (src/netcore.js). Each room has its own copy of the game scripts (headless.js).
//
// Battles (BATTLES in src/maps.js): '1v1' (two players), '2v2' (four players, two a side), 'coop' (two
// players together against two computer sides), '3v3' (six players) and 'coop3' (three players against
// three computer sides). A room has up to six slots (sides); players sit in slots, and in co-op the other
// alliance is the computer's. Even slots (0, 2, 4) are one alliance (ally 0), odd slots the other.
// A battle is only offered on maps made for it (battleFits); ANY_BATTLE=1 lifts that, for tests.
//
// The server browser: GET /rooms lists the rooms still in their lobby with a place free (openRooms); a phone joins one
// by its code as before, so the code never has to be typed.
//
// Messages are the same JSON the phones send each other phone to phone (net.js), plus the room ones:
//   phone -> server: { k: 'create', name, v, gid, faction, map } | { k: 'join', code, name, v, gid }
//                    { k: 'lobby', faction, map } (leader, 1 v 1: side 0's faction)
//                    { k: 'setup', mode, map, diff } (leader) | { k: 'faction', slot, faction } | { k: 'prog', p } (lobby downloads, 0-100)
//                    { k: 'team' } (move to the other alliance) | { k: 'go' } (leader)
//                    { k: 'join', code, spec: true } (a spectator, R.specs) | { k: 'savereplay' } (keep the battle just played)
//                    (a battle loading, R.boot) { k: 'prog', p } (how far this phone has loaded it, 0-100) | { k: 'loaded' }
//                    { k: 'mate', slot } (leader, co-op: an open place on the players' team to the computer and back)
//                    { k: 'saves' } (leader, co-op: list saved battles) | { k: 'load', id } (leader: continue one; id null: a new battle)
//                    { k: 'chat', text, team } | { k: 'mark', x, y } (a map ping, to the sender's team) (chat.js; passed on by relayTalk)
//                    'c' orders | 'ping' | 'away' | 'back' | 'resume' | 'quit' | 'savequit' (co-op: save and leave, for everyone) | 'bye'
//   (create and join also carry pids: the player's ids, a signed-in account's and the phone's, for finding their saves)
//   server -> phone: { k: 'room', code, lead } | { k: 'err', why: 'none' | 'full' | 'version' | 'busy' }
//                    { k: 'lobby', faction, map, mode, diff, host, guest, slots, mine, ready }
//                    { k: 'start', seed, land, faction, match, map, side, sides, mode, diff }
//                    { k: 'saves', list } | { k: 'saved', by } (the battle was saved and the room closes) | { k: 'err', why: 'save' }
//                    { k: 'replay', ok } (the battle's replay was kept, or could not be)
//                    { k: 'boot', prog } (each slot's loading, 0-100, null for the computer) | { k: 'run' } (everyone has loaded: play)
//                    's' snapshots | 'end' | 'pong' | 'away' | 'resume' | 'left' | 'bye'
const http = require('http');
const vm = require('vm');
const { WebSocketServer } = require('ws');
const headless = require('./headless');
const zlib = require('zlib');

const PORT = +process.env.PORT || 8080;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const STEP = 1 / 30;            // simulation step, seconds (the phones step at most this much)
const SNAP = 0.1;               // seconds between snapshots
const SILENT = 6000;            // ms without a word from a phone: it has dropped
// The start of a battle (owner, 2026-11-29: a 3 v AI froze when one phone went quiet loading, the others held for minutes):
// for START_GRACE s a phone may be quiet for SILENT_START ms before it counts as dropped, and one that is gone (dropped or
// away) does not hold the battle: the others play on while its seat waits for it (WAIT_LIMIT, then the computer takes it).
const START_GRACE = process.env.START_GRACE !== undefined ? +process.env.START_GRACE : 90, SILENT_START = 30000;   // (START_GRACE=0: tests)
const early = (R) => !!R.battle && Date.now() - R.battle.t0 < START_GRACE * 1000;
const WAIT_LIMIT = +process.env.WAIT_LIMIT || 120;   // seconds to wait for a dropped player
// Loading in the lobby (owner, 2026-11-30): a new battle is held (R.boot) until every phone in it says it has loaded it
// (net.js bootDone), with a bar per player in the lobby, or BOOT_LIMIT s have gone; then everyone is sent 'run'.
const BOOT_LIMIT = +process.env.BOOT_LIMIT || 60;
// Spectators (owner, 2026-11-30: "a spectator slot for when players do online pvp game so someone can watch in real time"):
// up to SPEC_MAX a room (R.specs), joined in the lobby (the server browser's Watch); in battle they get the whole map live
// (a peer with `all`), command nothing, and never hold the battle.
const SPEC_MAX = 2;
// Replays (src/replay.js): every battle is recorded here (R.rec, the whole map 10 times a second, each sound with its time,
// gzipped as it goes in one-minute chunks that each play on their own); the last one is kept for REPLAY_KEEP minutes
// (R.lastRec) in case a player asks to keep it (savereplay), then its chunks are uploaded to Supabase storage and it is listed
// once all are there (supabase/replays-chunked.sql). REPLAY_STORE=mem (tests): kept in memory instead.
const REPLAY_KEEP = 15;
const IDLE_LIMIT = 30 * 60;     // a room nobody is in closes after this long (seconds)
const MAX_ROOMS = +process.env.MAX_ROOMS || 40;
const SPEED = +process.env.SPEED || 1;   // tests only: run battles faster than real time
const ANY_BATTLE = !!process.env.ANY_BATTLE;   // tests: any battle on any map with room for it
const DIFFS = ['easy', 'normal', 'hard'];
const SAVE_EVERY = +process.env.SAVE_EVERY || 120;   // seconds between autosaves of a co-op battle

const base = headless.load();
// Where each structure type's damage holes go (models.js damageSpots) is worked out from its model, 40-105 ms a type here
// (the server never draws, so it has no models). Each room has its own scripts, so every battle worked them out again
// as types appeared, one a second (world.js structureDamageFx): a stall of the whole server's loop each time, so
// snapshots to every room came late (2026-12-03). Worked out once here, at start, and given to each room.
const DMG_SPOTS = vm.runInContext(`(() => { const o = {}; for (const t of Object.keys(BUILD_DEFS)) { try { const s = damageSpots(t, 'allies'); o[t] = { s: s.slice(), maxZ: s.maxZ }; } catch (_) {} } return JSON.stringify(o); })()`, base);
const VERSION = base.get('VERSION');   // the game version this server runs
const BATTLES = base.get('BATTLES'), MODES = Object.keys(BATTLES);
const fits = (R, mode, map = R.map) => R.ctx.get('battleFits')(map, mode, ANY_BATTLE);
const rooms = new Map();
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------------------------------------------------------------------------
// Reports to the owner's stats page (Supabase, supabase/server.sql): a status beat every minute and a
// row per battle (when it starts and when it ends). Only with the SERVER_TOKEN secret set (Fly secret);
// without it (tests, a local run) nothing is sent.
const STARTED = new Date().toISOString();
const CPU_KIND = process.env.CPU_KIND || null;   // the machine size, as Fly names it
const SUPA = { url: process.env.SUPABASE_URL || 'https://yorrgemlhoxbxvyvzcwe.supabase.co/',
  key: process.env.SUPABASE_KEY || 'sb_publishable_FkCzdcgsEyqNy_UwmajBiQ_kp8V2Vi6', token: process.env.SERVER_TOKEN || '' };
function rpc(fn, p) {
  if (!SUPA.token || typeof fetch !== 'function') return Promise.resolve(false);
  return fetch(SUPA.url + 'rest/v1/rpc/' + fn, { method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { apikey: SUPA.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ p_token: SUPA.token, p }) })
    .then((r) => { if (!r.ok) log('report', fn, 'failed:', r.status); return r.ok; })
    .catch((e) => { log('report', fn, 'failed:', e && e.message); return false; });
}
// The same, for a function that answers (the saved battles).
function rpcJson(fn, p) {
  return fetch(SUPA.url + 'rest/v1/rpc/' + fn, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: SUPA.token, p }) })
    // coop_save_put and coop_save_drop answer nothing (an empty body): that is success, not a JSON error.
    .then((r) => { if (!r.ok) throw new Error(fn + ' ' + r.status); return r.text(); })
    .then((t) => (t ? JSON.parse(t) : null));
}

// ---------------------------------------------------------------------------
// Saved co-op battles (2 v AI, 3 v AI): supabase/coop-saves.sql, gzipped JSON of the whole battle (save.js),
// about 200 KB. Without the token (tests, a local run) they are kept in memory, until the server stops.
const Saves = (() => {
  const mem = new Map();
  const online = () => !!SUPA.token && typeof fetch === 'function';
  return {
    put: (rec) => (online() ? rpcJson('coop_save_put', rec) : Promise.resolve(mem.set(rec.id, Object.assign({ saved_at: new Date().toISOString() }, rec)))),
    list: (pids) => (online() ? rpcJson('coop_save_list', { pids })
      : Promise.resolve([...mem.values()].filter((r) => r.pids.some((x) => pids.includes(x))).sort((a, b) => (a.saved_at < b.saved_at ? 1 : -1)).slice(0, 8)
        .map(({ id, saved_at, version, mode, map, difficulty, game_t, players }) => ({ id, saved_at, version, mode, map, difficulty, game_t, players })))),
    get: (id) => (online() ? rpcJson('coop_save_get', { id }) : Promise.resolve(mem.get(id) || null)),
    drop: (id) => (online() ? rpcJson('coop_save_drop', { id }).catch(() => null) : Promise.resolve(mem.delete(id))),
    mem,
  };
})();
const isCoop = (R) => !!(BATTLES[R.mode] && BATTLES[R.mode].coop);
// Saves the battle now (co-op only). Resolves true once it is stored.
function saveBattle(R) {
  const G = R.G, B = R.battle;
  if (!isCoop(R) || !G || G.over || !B || !R.saveId) return Promise.resolve(false);
  if (R.saving) return R.saving;
  let text;
  try { text = R.run('SaveGame.freeze(G)'); } catch (e) { noteError(R, 'save', e); return Promise.resolve(false); }
  // Each side as the battle began (who played it), with this phone's id where a player sits there now or did.
  const players = B.sides.map((x, i) => {
    const s = R.seats.find((o) => o.side === i);
    return { faction: x.faction, ally: x.ally, ai: !!x.ai && !x.human, mate: !!x.mate, name: x.name || null, pids: (s && s.pids && s.pids.length ? s.pids : x.pids) || [] };
  });
  const rec = { id: R.saveId, version: VERSION, mode: R.mode, map: B.map, difficulty: B.diff, game_t: Math.round(G.t), players,
    pids: [].concat(...players.map((x) => x.pids)), match: R.match };
  const at = Date.now();
  R.saving = new Promise((res) => zlib.gzip(text, (err, z) => {
    if (err) { res(false); return; }
    rec.state = z.toString('base64');
    Saves.put(rec).then(() => { log(R.code, 'saved', R.saveId, Math.round(rec.state.length / 1024) + ' KB', Date.now() - at, 'ms'); res(true); })
      .catch((e) => { noteError(R, 'save', e); res(false); });
  })).finally(() => { R.saving = null; });
  R.savedAt = Date.now();
  return R.saving;
}

// Step times over the last minute, every battle together (for the status beat).
const stepStat = { n: 0, ms: 0, max: 0 };
// The whole process's CPU use since the last beat, in % of one core (Fly limits a shared CPU to 6.25%).
let cpuMark = { at: process.hrtime.bigint(), use: process.cpuUsage() };
function cpuPct(mark) {
  const now = process.hrtime.bigint(), use = process.cpuUsage(mark.use);
  const wall = Number(now - mark.at) / 1000;   // microseconds
  return wall > 0 ? +((use.user + use.system) / wall * 100).toFixed(1) : null;
}
function beat() {
  const battles = [...rooms.values()].filter((r) => r.phase === 'battle');
  const players = [...rooms.values()].reduce((n, r) => n + r.seats.filter((s) => s.ws).length, 0);
  const p = { version: VERSION, started_at: STARTED, rooms: rooms.size, battles: battles.length, players,
    mem_mb: Math.round(process.memoryUsage().rss / 1048576),
    step_ms: stepStat.n ? +(stepStat.ms / stepStat.n).toFixed(2) : null, step_max_ms: stepStat.n ? +stepStat.max.toFixed(1) : null,
    cpu_pct: cpuPct(cpuMark), cpu: CPU_KIND };
  cpuMark = { at: process.hrtime.bigint(), use: process.cpuUsage() };
  stepStat.n = 0; stepStat.ms = 0; stepStat.max = 0;
  return rpc('server_beat', p);
}
// A battle's row. how: 'win' (destroyed), 'quit', 'left', or 'abandoned' (every player gone, no winner).
function reportBattle(R, how, winner) {
  const B = R.battle;
  if (!B) return;
  const G = R.G, secs = Math.max(1, (Date.now() - B.t0) / 1000);
  const perf = { steps: B.steps, step_ms: B.steps ? +(B.stepMs / B.steps).toFixed(2) : null, step_max_ms: +B.stepMax.toFixed(1),
    slow_steps: B.slow, peak_units: B.peak, snap_kb_s: +(B.bytes / 1024 / secs / Math.max(1, B.seats)).toFixed(1),
    snap_max_kb: +(B.snapMax / 1024).toFixed(1), held_s: Math.round(B.heldMs / 1000),
    cpu_pct: cpuPct(B.cpu), cpu_peak_pct: B.cpuPeak, cpu: CPU_KIND };
  const players = B.sides.map((x, i) => {
    const s = R.seats.find((o) => o.side === i);
    return { side: i, ally: x.ally, faction: x.faction, name: x.ai ? null : x.name, ai: !!x.ai, style: (G && G.teams[i] && G.teams[i].isAI && G.teams[i].style) || null, left: !!(s && s.left), took_over: !x.ai && !!(G && G.teams[i] && G.teams[i].isAI) };
  });
  const done = how !== undefined;
  return rpc('server_battle', { id: B.id, code: R.code, version: VERSION, mode: R.mode, map: B.map, difficulty: B.diff, players,
    started_at: B.at, ended_at: done ? new Date().toISOString() : null, duration_s: done && G ? Math.round(G.t) : null,
    winner: done && winner !== undefined && winner !== null ? winner : null, how: done ? how : null,
    errors: B.errors.length ? B.errors : null, perf: done ? perf : null });
}
// An online 1 v 1 that ended (a win, a surrender, or a player who left and did not come back): both players' ratings move
// (supabase/record.sql rate_1v1, which rates it only when both are signed in, and once). Not a battle closed unfinished.
function rate1v1(R, winner) {
  const B = R.battle, G = R.G;
  if (!B || R.mode !== '1v1' || !G || (winner !== 0 && winner !== 1)) return;
  const seatOf = (won) => R.seats.find((s) => G.teams[s.side] && !B.sides[s.side].ai && (G.teams[s.side].ally === winner) === won);
  const w = seatOf(true), l = seatOf(false);
  if (!w || !l || w === l) return;
  rpc('rate_1v1', { id: B.id, win: w.pids || [], lose: l.pids || [] });
}
function noteError(R, where, e) {
  log(R.code, where, 'error', e && e.stack);
  const B = R.battle;
  if (!B) return;
  const msg = where + ': ' + String((e && e.message) || e).slice(0, 200);
  const old = B.errors.find((x) => x.msg === msg);
  if (old) old.n++;
  else if (B.errors.length < 6) B.errors.push({ msg, at: G_t(R), n: 1, stack: String((e && e.stack) || '').split('\n').slice(1, 4).join(' | ').slice(0, 400) });
}
const G_t = (R) => (R.G ? Math.round(R.G.t) : 0);

function newCode() {
  for (let n = 0; n < 1000; n++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += LETTERS[(Math.random() * LETTERS.length) | 0];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const newId = () => Math.random().toString(36).slice(2, 10);
const uuid = () => require('crypto').randomUUID();
const send = (ws, o) => { if (ws && ws.readyState === 1) try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (_) {} };
const clean = (s) => String(s || 'Commander').replace(/[\u0000-\u001f]/g, '').slice(0, 20) || 'Commander';
// A player's ids: a signed-in account's and the phone's (either finds their saves).
const pidsOf = (m) => (Array.isArray(m.pids) ? m.pids : []).filter((x) => typeof x === 'string').map((x) => x.replace(/[^\w-]/g, '').slice(0, 64)).filter(Boolean).slice(0, 2);
const same = (a, b) => !!(a && b && a.some((x) => b.includes(x)));
const other = (f) => (f === 'allies' ? 'soviets' : 'allies');
// The Rebels: released 2026-12-12 (owner: single player and online, every battle size). REBELS_TEST=1 still marks a private
// test server (its lobby can pick the General Rank pacing and drop candidates below).
const REBELS_TEST = process.env.REBELS_TEST === '1';
// Any faction may meet any other, the same one too (owner, 2026-12-15); 'random' is given a faction when the battle starts.
const FACTION_KEYS = ['allies', 'soviets', 'rebels'];
const faction = (f) => (FACTION_KEYS.includes(f) || f === 'random' ? f : 'allies');
const resolveFaction = (f) => (FACTION_KEYS.includes(f) ? f : FACTION_KEYS[(Math.random() * FACTION_KEYS.length) | 0]);

// ---------------------------------------------------------------------------
// A room: seats (index 0 is the leader, who picks the battle and map), slots, and a battle once started.
function makeRoom(code) {
  const ctx = headless.load({ mcvStart: true });
  const run = (s) => vm.runInContext(s, ctx);
  run(`for (const [t, v] of Object.entries(${DMG_SPOTS})) { const s = v.s; s.maxZ = v.maxZ; dmgSpotCache.set(t, s); } 0`);
  const NetCore = ctx.get('NetCore');
  const R = { code, ctx, run, NetCore, update: ctx.get('update'), get G() { return ctx.get('G'); },
    seats: [], specs: [], phase: 'lobby', mode: '1v1', diff: 'normal', map: ctx.get('DEFAULT_MAP'), slots: null,
    emptySince: Date.now(), snapT: 0, waitSince: 0, held: false, timer: null };
  setMode(R, '1v1', 'allies');
  NetCore.hook();
  NetCore.onOver = () => {
    broadcastSnaps(R, true);
    const end = JSON.stringify(NetCore.endMsg());
    for (const s of R.seats.concat(R.specs)) send(s.ws, end);
    recEnd(R);
    log(code, 'battle over, winner alliance', R.G.over.winner, R.G.over.how || '', 'at', Math.round(R.G.t), 's');
    reportBattle(R, R.G.over.how || 'win', R.G.over.winner);
    rate1v1(R, R.G.over.winner);
    if (R.saveId) { Saves.drop(R.saveId); R.saveId = null; }   // a battle that is over cannot be continued
    R.battle = null;
    setTimeout(() => backToLobby(R), 0);
  };
  rooms.set(code, R);
  warmDamage(R);
  return R;
}
// The first time a structure type is damaged, the game builds its damaged model (damageSpots), about 0.2 s
// of work that stalls the battle. A new room does them in the background, one every quarter second.
function warmDamage(R) {
  const types = Object.keys(R.ctx.get('BUILD_DEFS'));
  const next = () => {
    if (!rooms.has(R.code) || !types.length) return;
    const t = types.shift();
    try { R.run(`damageSpots(${JSON.stringify(t)}, 'allies')`); } catch (_) {}
    setTimeout(next, 250).unref();
  };
  setTimeout(next, 250).unref();
}
function closeRoom(R, why) {
  clearInterval(R.timer);
  if (R.phase === 'battle' && R.battle && !(R.G && R.G.over)) {
    if (why !== 'saved') saveBattle(R);   // a co-op battle everyone left can still be continued
    reportBattle(R, why === 'saved' ? 'saved' : 'abandoned', null);
  }
  R.battle = null;
  for (const s of R.seats.concat(R.specs)) { send(s.ws, { k: 'bye' }); try { s.ws && s.ws.close(); } catch (_) {} }
  recDrop(R);
  rooms.delete(R.code);
  log(R.code, 'closed:', why, '| rooms', rooms.size);
}

// The slots of a battle. f: alliance 0's faction (alliance 1 gets the other).
function setMode(R, mode, f) {
  f = faction(f || (R.slots && R.slots[0].faction), mode);
  const B = BATTLES[mode], n = B.size * 2;
  const old = R.slots || [];
  R.slots = [];
  for (let i = 0; i < n; i++) {
    const ally = i % 2, ai = !!B.coop && ally === 1;
    R.slots.push({ ally, faction: old[i] && mode !== '1v1' ? faction(old[i].faction, mode) : ally ? (mode === '1v1' && old[i] && R.mode === '1v1' && R.seats.length > 1 ? faction(old[i].faction) : other(f)) : f, ai });   // (1 v 1: the other side starts on the other faction, then keeps what its player picks)
  }
  R.mode = mode;
  // Seat the players again, in the order they came.
  for (const s of R.seats) s.slot = undefined;
  for (const s of R.seats) s.slot = freeSlot(R);
}
// Continue a saved co-op battle: its battle, map, difficulty and sides. Each player sits in the place they had
// (by pid), anyone else in a free one; a place whose player is not here can be given to the computer (mate).
function loadSave(R, rec) {
  R.resume = { id: rec.id, t: rec.game_t || 0, map: rec.map, players: rec.players, state: rec.state, match: rec.match || null };
  R.mode = rec.mode; R.map = rec.map; R.diff = DIFFS.includes(rec.difficulty) ? rec.difficulty : 'normal';
  R.slots = rec.players.map((x) => ({ ally: x.ally, faction: faction(x.faction, rec.mode), ai: !!x.ai, mate: !!x.mate && !!x.ai, had: x.ai ? null : x.name, human: !x.ai, pids: Array.isArray(x.pids) ? x.pids : [] }));
  for (const s of R.seats) s.slot = undefined;
  for (const s of R.seats) { const i = R.slots.findIndex((x, j) => same(s.pids, x.pids) && !x.ai && !R.seats.some((o) => o.slot === j)); if (i >= 0) s.slot = i; }
  for (const s of R.seats) if (s.slot === undefined) s.slot = freeSlot(R);
  // Never leave the leader without a place: they take the first human place (a computer teammate's, if need be).
  if (R.seats[0] && R.seats[0].slot === undefined) {
    const i = R.slots.findIndex((x, j) => x.ally === 0 && (!x.ai || x.mate) && !R.seats.some((o) => o.slot === j));
    if (i >= 0) { R.slots[i].ai = false; R.slots[i].mate = false; R.seats[0].slot = i; }
  }
}
function unloadSave(R) {
  if (!R.resume) return;
  R.resume = null;
  setMode(R, R.mode);
}
const humanSlots = (R) => R.slots.map((x, i) => i).filter((i) => !R.slots[i].ai);
function freeSlot(R, ally) {
  for (const i of humanSlots(R)) if ((ally === undefined || R.slots[i].ally === ally) && !R.seats.some((s) => s.slot === i)) return i;
  return undefined;
}
const ready = (R) => humanSlots(R).every((i) => R.seats.some((s) => s.slot === i && s.ws));
function lobbyMsg(R, me) {
  const by = (i) => R.seats.find((s) => s.slot === i);
  const [h, g] = R.seats;
  return { k: 'lobby', mode: R.mode, diff: R.diff, map: R.map, faction: R.slots[0].faction,
    host: h ? { name: h.name } : null, guest: g ? { name: g.name } : null,
    slots: R.slots.map((x, i) => ({ ally: x.ally, faction: x.faction, ai: x.ai, mate: !!x.mate, name: by(i) ? by(i).name : null, had: x.had || null, prog: by(i) && by(i).prog !== undefined ? by(i).prog : null })),
    mine: me && !me.spec ? me.slot : null, players: R.seats.length, ready: ready(R),
    spec: !!(me && me.spec), specs: R.specs.map((x) => x.name), specMax: SPEC_MAX,
    resume: R.resume ? { id: R.resume.id, t: R.resume.t } : null, rebels: true, random: true };
}
function sendLobby(R) { for (const s of R.seats.concat(R.specs)) send(s.ws, lobbyMsg(R, s)); }
function removeSpec(R, s) { R.specs = R.specs.filter((x) => x !== s); try { s.ws && s.ws.close(); } catch (_) {} s.ws = null; if (R.phase === 'lobby') sendLobby(R); }

function start(R) {
  if (R.phase !== 'lobby' || !ready(R) || R.loading) return;
  const rs = R.resume;
  let seed = (Math.random() * 1e9) | 0, match = newId();
  const { ctx, NetCore } = R;
  const seat = (i) => R.seats.find((x) => x.slot === i);
  const name = (i) => { const s = seat(i); return s ? s.name : null; };
  // human: a player's side the computer plays this time (they could not come); it stays theirs in the save.
  const sides = R.slots.map((x, i) => ({ faction: resolveFaction(x.faction), ally: x.ally, ai: x.ai, mate: !!x.mate, name: name(i) || (x.ai && x.had) || null,
    human: !!(rs && x.ai && x.human), pids: (seat(i) && seat(i).pids.length ? seat(i).pids : x.pids) || [] }));
  const diff = BATTLES[R.mode].coop ? R.diff : 'normal';
  if (rs) {
    // A saved battle, made again from its save; then each side goes to whoever plays it now.
    try {
      ctx.__save = zlib.gunzipSync(Buffer.from(rs.state, 'base64')).toString();
      R.run(`SaveGame.adopt(__save, mapSize(${JSON.stringify(rs.map)})); delete globalThis.__save; G.weather = null; G.clearSky = true; 0`);   // (no weather or storms online, even in a battle saved with some)
    } catch (e) {
      log(R.code, 'saved battle failed to load', e && e.stack);
      for (const s of R.seats) send(s.ws, { k: 'err', why: 'save' });
      unloadSave(R); sendLobby(R);
      return;
    }
    seed = R.G.battleSeed !== undefined ? R.G.battleSeed : R.G.seed; match = rs.match || match;
    R.G.teams.forEach((t, i) => {
      const x = sides[i];
      if (x.ai) { t.isAI = true; t.auto = true; } else { if (t.isAI) t.auto = false; t.isAI = false; t.name = x.name; }
    });
    R.G.hold = false;
    R.saveId = rs.id;
    R.resume = null;
  } else {
    // Nobody on this copy is "me": every side is a remote player or the computer.
    R.run(`GEN_PACE.pick = ${JSON.stringify(R.pace || 'control')}; GEN_DROP.pick = ${JSON.stringify(R.drop || '32')}; 0`);
    ctx.get('newWorld')(sides[0].faction, diff, seed, 0, true, R.map, sides);
    for (const t of R.G.teams) if (t.isAI) t.auto = true;
    R.saveId = isCoop(R) ? uuid() : null;
    R.G.keepMarks = [];   // the marks of battle (netcore.js): for a save, and for a spectator who comes in late
  }
  R.match = match;
  R.G.me = -1;   // so every side's announcer lines go out to its player (hooks.evaFor)
  R.savedAt = Date.now();
  NetCore.reset();
  NetCore.hosting = true;
  R.seats.forEach((s) => { s.side = s.slot; s.peer = NetCore.peer(s.side, !!rs); s.away = false; s.left = false; });
  R.phase = 'battle'; R.snapT = 0; R.waitSince = 0; R.held = false; R.last = Date.now();
  R.boot = { t0: Date.now() };
  for (const s of R.seats) { s.load = 0; s.loaded = false; }
  R.battle = { id: uuid(), at: new Date().toISOString(), t0: Date.now(), map: R.map, diff, sides, seats: R.seats.length,
    steps: 0, stepMs: 0, stepMax: 0, slow: 0, peak: 0, bytes: 0, snapMax: 0, heldMs: 0, errors: [],
    cpu: { at: process.hrtime.bigint(), use: process.cpuUsage() }, cpuMin: { at: process.hrtime.bigint(), use: process.cpuUsage() }, cpuPeak: 0 };
  reportBattle(R);
  const pub = sides.map(({ faction, ally, ai, mate, name }) => ({ faction, ally, ai, mate, name }));
  // Spectators: the whole map, no side of their own (side 0's view of the rules, which is all a snapshot needs). R.specStart
  // is kept for spectators who come in after the start (specLate).
  R.specStart = JSON.stringify({ k: 'start', seed, land: R.G.seed, faction: sides[0].faction, match, map: R.map, side: 0, sides: pub, mode: R.mode, diff, pace: R.G.pace || 'control', drop: R.G.drop || '32', spec: true });
  for (const s of R.specs) { s.peer = specPeer(R); send(s.ws, R.specStart); }
  recStart(R, seed, pub.map((x) => Object.assign({}, x, { diff: x.ai ? diff : undefined })));
  R.seats.forEach((s) => send(s.ws, { k: 'start', seed, land: R.G.seed, faction: sides[0].faction, match, map: R.map, side: s.side, sides: pub, mode: R.mode, diff,
    pace: R.G.pace || 'control', drop: R.G.drop || '32', save: R.saveId, resume: rs ? Math.round(R.G.t) : undefined }));
  // A continued battle: its scorch marks, craters and wrecks, for the phones to put on their ground again.
  // (R3, dynamic fog: each side gets the marks it had been sent (a bit per alliance on each, netcore); the others wait for it in its
  // snapshots' queue (P.markWait) until it looks there. A mark kept before R3 has no bits and goes to everyone, as before.)
  if (rs) {
    if (!R.G.keepMarks) R.G.keepMarks = [];   // (a save from before marks were kept)
    R.seats.forEach((s) => {
      const bit = 1 << (R.run(`allyOf(${s.side | 0})`) & 31), list = [], wait = s.peer.markWait || (s.peer.markWait = []);
      for (const m of R.G.keepMarks) {
        if (m.length < 3 || (m[2] & bit)) { list.push([m[0], m[1]]); continue; }
        const ev = ['d', m[0], m[1]]; ev._k = m; wait.push(ev);
      }
      send(s.ws, JSON.stringify({ k: 'marks', list }));
    });
  }
  clearInterval(R.timer);
  R.timer = setInterval(() => tick(R), Math.round(STEP * 1000 / Math.max(1, SPEED)));
  log(R.code, rs ? 'saved battle continued at ' + Math.round(R.G.t) + ' s:' : 'battle started:', R.mode, sides.map((x) => (x.ai ? 'computer' : x.name) + '/' + x.ally).join(', '), 'on', R.map);
}
// Each place's loading (null: the computer's, or nobody's), for the bars in the lobby.
function specPeer(R, resync) { const P = R.NetCore.peer(0, !!resync); P.watch = true; P.all = true; return P; }
// A spectator coming into a battle already under way (owner, 2026-12-01: "can someone join a match thats already in
// progress to spectate"; live, no delay): the start, then the marks of battle so far; they load the map on their own while
// the battle goes on (nobody waits for them), and say 'loaded': then a full snapshot and 'run' (see the messages). While
// the players are still loading they simply load with them.
function specLate(R, s) {
  s.peer = null;
  send(s.ws, R.specStart);
  send(s.ws, JSON.stringify({ k: 'marks', list: R.G.keepMarks || [] }));
  if (R.boot) { s.peer = specPeer(R, true); sendBoot(R); }
}
function sendBoot(R) {
  const prog = R.slots.map((x, i) => { const s = R.seats.find((o) => o.slot === i && !o.left); return s ? (s.loaded ? 100 : s.load || 0) : null; });
  for (const s of R.seats.concat(R.specs)) send(s.ws, { k: 'boot', prog });
}
function run(R, why) {
  const now = Date.now();
  R.boot = null; R.last = now; R.snapT = 0;
  if (R.battle) R.battle.t0 = now;   // (the start's grace counts from here)
  for (const s of R.seats.concat(R.specs)) { s.heard = Math.max(s.heard, now - 1000); send(s.ws, { k: 'run' }); }
  log(R.code, 'loaded:', why);
}
function backToLobby(R) {
  clearInterval(R.timer); R.timer = null; R.boot = null;
  R.phase = 'lobby';
  R.NetCore.hosting = false;
  R.saveId = null;
  // Anyone who left during the battle loses their seat now.
  R.seats = R.seats.filter((s) => s.ws && !s.left);
  if (!R.seats.length) { closeRoom(R, 'empty after battle'); return; }
  for (const s of R.seats) { s.peer = null; if (s.slot === undefined) s.slot = freeSlot(R); }
  R.specs = R.specs.filter((x) => x.ws);
  for (const s of R.specs) s.peer = null;
  R.specStart = null;
  recDrop(R);
  sendLobby(R);
}

// ---------------------------------------------------------------------------
// Replays: the recording (R.rec), the last battle's (R.lastRec), and keeping it.
// A recording is one-minute chunks (src/replay.js "Recording, in chunks"), 10 snapshots a second (every round: owner,
// 2026-12-03). Each chunk is its own gzip with a header and a whole first snapshot; R.rec.parts holds the finished ones.
const CHUNK_S = 60;
function recPeer(R) { const P = R.NetCore.peer(0, true); P.watch = true; P.all = true; P.times = true; return P; }
function recHead(R) { const r = R.rec; return JSON.stringify(Object.assign({ k: 'rh-replay', v: VERSION, mode: R.mode, map: R.map, seed: r.seed, land: R.G.seed, sides: r.sides, t0: Math.round(R.G.t * 100) / 100, T0: r.T0, chunk: r.k, cs: CHUNK_S })); }
function recOpen(R) {
  const r = R.rec, gz = zlib.createGzip(), bufs = [];
  gz.on('data', (c) => bufs.push(c));
  gz.on('error', () => {});
  r.gz = gz; r.bufs = bufs; r.P = recPeer(R); r.nextChunk = r.T0 + (r.k + 1) * CHUNK_S;
  recLine(R, recHead(R));
}
function recClose(r) {
  const gz = r.gz, bufs = r.bufs;
  return new Promise((res) => { gz.on('end', () => res(Buffer.concat(bufs))); gz.end(); gz.resume(); });
}
function recStart(R, seed, sides) {
  recDrop(R);
  R.recT = 0;
  R.rec = { k: 0, parts: [], seed, sides, size: 0, T0: Math.round(R.G.t * 100) / 100, t0: R.G.t,
    meta: { mode: R.mode, map: R.map, battle: R.match || null, players: sides.map(({ name, faction, ally, ai, diff }) => ({ name: ai ? null : name, faction, ally, ai, diff })) } };
  recOpen(R);
}
// Before a round of snapshots: a minute is up, so the chunk is closed and the next begins.
function recRotate(R) {
  const r = R.rec;
  if (!r || R.G.t < r.nextChunk) return;
  r.parts[r.k] = recClose(r);
  r.k++;
  recOpen(R);
}
function recLine(R, txt) {
  const r = R.rec;
  if (!r) return;
  r.gz.write(txt + '\n');
  r.size += txt.length;
  if (r.size > 1500e6) recDrop(R);   // (a battle of many hours: not kept)
}
function recDrop(R) { if (R.rec) { try { R.rec.gz.destroy(); } catch (_) {} R.rec = null; } }
function recEnd(R) {
  const r = R.rec, G = R.G;
  if (!r) return;
  R.rec = null;
  if (G && G.over) {
    const line = JSON.stringify({ k: 'end', over: { winner: G.over.winner, t: Math.round(G.over.t * 100) / 100, how: G.over.how || null } });
    r.gz.write(line + '\n');
  }
  r.parts[r.k] = recClose(r);
  const meta = Object.assign({}, r.meta, { duration_s: Math.round((G ? G.t : 0) - r.t0), winner: G && G.over ? G.over.winner : null });
  const K = { meta, at: Date.now(), waiters: [], id: uuid(), up: new Set() };
  K.ready = Promise.all(r.parts).then((parts) => { K.parts = parts; K.bytes = parts.reduce((a, b) => a + b.length, 0); });
  R.lastRec = K;
  setTimeout(() => { if (R.lastRec === K && !K.saving) R.lastRec = null; }, REPLAY_KEEP * 60000).unref();
}
const replayMem = new Map();   // (REPLAY_STORE=mem: tests)
// Every chunk to storage (replays/c/<id>/<k>.rhr, insert only: one already there from an earlier try counts), each tried
// 3 times, then the row (replay_add_chunked checks every chunk is there). K.id and K.up last as long as K: asking again
// after a failure sends only the chunks still missing and lists the replay once.
async function putReplay(K) {
  await K.ready;
  if (process.env.REPLAY_STORE === 'mem') { replayMem.set(K.id, { parts: K.parts, meta: K.meta }); return K.id; }
  if (typeof fetch !== 'function') return null;
  const h = { apikey: SUPA.key };
  for (let k = 0; k < K.parts.length; k++) {
    for (let a = 0; a < 3 && !K.up.has(k); a++) {
      if (a) await new Promise((res) => setTimeout(res, 1000 * a));
      try {
        const up = await fetch(SUPA.url + 'storage/v1/object/replays/c/' + K.id + '/' + k + '.rhr', { method: 'POST', signal: AbortSignal.timeout(60000),
          headers: Object.assign({ 'Content-Type': 'application/octet-stream' }, h), body: K.parts[k] });
        const t = up.ok ? '' : await up.text().catch(() => '');
        if (up.ok || up.status === 409 || /Duplicate|already exists/i.test(t)) K.up.add(k);
        else log('replay chunk', k, 'upload failed:', up.status);
      } catch (e) { log('replay chunk', k, 'upload failed:', e && e.message); }
    }
    if (!K.up.has(k)) return null;
  }
  const a = await fetch(SUPA.url + 'rest/v1/rpc/replay_add_chunked', { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: JSON.stringify({ p: Object.assign({ id: K.id, version: VERSION, device_id: 'server', chunks: K.parts.length, chunk_s: CHUNK_S }, K.meta) }) }).catch(() => null);
  if (!a || !a.ok) { log('replay listing failed:', a && a.status); return null; }
  return K.id;
}
// A player (or spectator) asks to keep the battle just played: uploaded once, however many ask.
function saveReplay(R, s) {
  const K = R.lastRec;
  if (!K) { send(s.ws, { k: 'replay', ok: false }); return; }
  if (K.saved) { send(s.ws, { k: 'replay', ok: true }); return; }
  K.waiters.push(s);
  if (K.saving) return;
  K.saving = putReplay(K).catch((e) => { log(R.code, 'replay save failed', e && e.message); return null; }).then((id) => {
    K.saving = null;
    if (id) { K.saved = id; log(R.code, 'replay kept', id, K.parts.length + ' chunks', Math.round(K.bytes / 1024) + ' KB'); }
    for (const o of K.waiters) send(o.ws, { k: 'replay', ok: !!id });
    K.waiters = [];
  });
}

// live: the players and spectators get this round; rec: the replay recorder does (a peer left out keeps its sounds and
// effects for its next round: netcore.js `hold`).
function broadcastSnaps(R, all, live = true, rec = true) {
  const seats = R.seats.concat(R.specs).filter((s) => s.ws && s.peer);
  const of = new Map(seats.map((s) => [s.peer, s]));
  if (rec) recRotate(R);
  const B = R.battle, rp = R.rec && R.rec.P;
  for (const s of seats) s.peer.hold = !live;
  if (rp) rp.hold = !rec;
  R.NetCore.snapshots(seats.map((s) => s.peer).concat(rp ? [rp] : []), (P, snap) => {
    const txt = typeof snap === 'string' ? snap : JSON.stringify(snap);
    if (P === rp) { recLine(R, txt); return; }
    if (B) { B.bytes += txt.length; if (txt.length > B.snapMax) B.snapMax = txt.length; }
    send(of.get(P).ws, txt);
  }, (P) => P === rp || all || of.get(P).ws.bufferedAmount <= 512 * 1024);
}

// A player who has gone for good (surrendered, or did not come back). In a 1 v 1 they lose. In a team
// game the computer takes over their side, and their alliance loses only once none of its players is left.
function handOver(R, s, how) {
  const G = R.G;
  if (!G || G.over) return;
  s.left = true;
  const otherAlly = (side) => (G.teams[side].ally === 0 ? 1 : 0);
  if (R.mode === '1v1') { R.run(`endBattle(${otherAlly(s.side)}, '${how}')`); return; }
  const t = G.teams[s.side];
  t.isAI = true; t.auto = true;
  for (const o of R.seats) if (o !== s) send(o.ws, { k: 'left', name: s.name, side: s.side });
  // Their battle is over (a loss): send them the battle's log, or their debrief and stats would have no graphs.
  send(s.ws, { k: 'end', over: { winner: otherAlly(s.side), t: G.t, how }, log: R.NetCore.pack(G.log) });
  log(R.code, s.name, how === 'quit' ? 'surrendered' : how === 'out' ? 'was beaten and left' : 'left', ': the computer takes side', s.side);
  const stay = R.seats.some((o) => !o.left && G.teams[o.side].ally === t.ally);
  if (!stay) R.run(`endBattle(${otherAlly(s.side)}, '${how}')`);
}

function tick(R) {
  const now = Date.now(), G = R.G;
  let dt = Math.min(0.25, (now - R.last) / 1000) * SPEED;
  R.last = now;
  if (R.phase !== 'battle' || !G || G.over || R.quitting) return;
  if (R.boot) {
    // Loading: nothing moves until every phone still here has loaded (or BOOT_LIMIT); a quiet one has until SILENT_START.
    for (const s of R.seats) if (s.ws && now - s.heard > SILENT_START) { log(R.code, s.name, 'silent while loading: dropped'); drop(R, s); }
    const live = R.seats.filter((s) => s.ws && !s.left);
    if (live.every((s) => s.loaded)) run(R, 'everyone');
    else if (now - R.boot.t0 > BOOT_LIMIT * 1000 / SPEED) run(R, 'waited ' + BOOT_LIMIT + ' s for ' + live.filter((s) => !s.loaded).map((s) => s.name).join(', '));
    return;
  }
  // Phones that have gone quiet have dropped.
  const grace = early(R);
  for (const s of R.seats) if (s.ws && now - s.heard > (grace ? SILENT_START : SILENT)) { log(R.code, s.name, 'silent: dropped'); drop(R, s); }
  const missing = R.seats.filter((s) => !s.left && (!s.ws || s.away));
  if (grace && missing.length) {
    // (the others play on: the seat waits, counted from when it went)
    if (!R.waitSince) R.waitSince = now;
    if ((now - R.waitSince) / 1000 > WAIT_LIMIT) {
      if (missing.length === R.seats.filter((s) => !s.left).length) { closeRoom(R, 'abandoned: every player left'); return; }
      R.waitSince = 0;
      for (const s of missing) handOver(R, s, 'left');
    }
  } else if (!missing.length && !R.held) R.waitSince = 0;
  G.hold = missing.length > 0 && !grace;
  if (G.hold) {
    if (R.battle) R.battle.heldMs += now - (R.lastHold || now);
    R.lastHold = now;
    if (!R.held) for (const o of R.seats) if (!missing.includes(o)) send(o.ws, { k: 'away' });   // (held only now: after the start's grace)
    R.held = true;
    if (!R.waitSince) { R.waitSince = now; if (R.saveId) saveBattle(R); }   // someone dropped: keep the battle as it is now
    if ((now - R.waitSince) / 1000 > WAIT_LIMIT) {
      // Waited long enough: those still away are gone. If every player has gone, nobody won: close
      // the room with no result (no computer takeover, no winner sent to anyone).
      if (missing.length === R.seats.filter((s) => !s.left).length) { closeRoom(R, 'abandoned: every player left'); return; }
      G.hold = false; R.waitSince = 0;
      for (const s of missing) handOver(R, s, 'left');
    }
    return;
  }
  R.lastHold = 0;
  if (R.held) { R.held = false; R.waitSince = 0; for (const s of R.seats) send(s.ws, { k: 'resume' }); }
  const t0 = process.hrtime.bigint(), stepped = dt;
  try {
    while (dt > 0) { const step = Math.min(dt, STEP); dt -= step; R.update(step); }
  } catch (e) { noteError(R, 'update', e); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6, B = R.battle;
  stepStat.n++; stepStat.ms += ms; if (ms > stepStat.max) stepStat.max = ms;
  if (B) {
    B.steps++; B.stepMs += ms; if (ms > B.stepMax) B.stepMax = ms; if (ms > STEP * 1000) B.slow++;
    if (B.steps % 30 === 0 && R.G) { let n = 0; for (const e of R.G.entities) if (e.alive) n++; if (n > B.peak) B.peak = n; }
    if (B.steps % 1800 === 0) {   // about a minute: the busiest minute's CPU use
      const c = cpuPct(B.cpuMin); if (c > B.cpuPeak) B.cpuPeak = c;
      B.cpuMin = { at: process.hrtime.bigint(), use: process.cpuUsage() };
    }
  }
  if (R.saveId && now - R.savedAt > SAVE_EVERY * 1000 / SPEED) saveBattle(R);
  // Players' snapshots: every third turn of the loop (SNAP / STEP), as released. The loop's timer fires late (about every
  // 44 ms, not 33), so that is about 7.5 a second, and at a 3 v 3's peak six players' snapshots are the server's biggest cost
  // (30-65 ms a round in this container), so it is left as it was. The replay recorder (R.rec) gets its own: every SNAP of
  // battle time, carrying the remainder (owner, 2026-12-03: replays at 10 a second); its snapshot costs 7-12 ms at a peak.
  const live = (R.snapT -= STEP * SPEED) <= 0;
  if (live) R.snapT = SNAP;
  const rec = !!(R.rec && (R.recT -= stepped) <= 0);
  if (rec) R.recT = Math.max(0, R.recT + SNAP);
  if (live || rec) { try { broadcastSnaps(R, false, live, rec); } catch (e) { noteError(R, 'snapshot', e); } }
}

// A phone's connection went away. In a battle its seat is kept for it to come back.
function drop(R, s) {
  if (s.spec) { if (R.phase === 'battle' && s.peer) s.ws = null; else removeSpec(R, s); return; }   // (a spectator watching may come back; one still loading frees the place)
  const ws = s.ws;
  s.ws = null;
  try { ws && ws.close(); } catch (_) {}
  if (R.phase === 'battle') {
    if (!s.left && !early(R)) { R.held = true; for (const o of R.seats) if (o !== s) send(o.ws, { k: 'away' }); }
    return;
  }
  removeSeat(R, s);
}
function removeSeat(R, s) {
  const wasLead = R.seats[0] === s;
  R.seats = R.seats.filter((x) => x !== s);
  if (!R.seats.length) { closeRoom(R, 'empty'); return; }
  if (wasLead) log(R.code, 'leader left:', R.seats[0].name, 'leads now');
  sendLobby(R);
}
function leave(R, s) {
  if (R.phase === 'battle' && !R.G.over) {
    handOver(R, s, 'quit');   // leaving a battle is surrendering
    s.ws = null;
    return;
  }
  s.ws = null;
  if (R.phase === 'lobby') removeSeat(R, s);
}

// Chat and map pings between players (src/chat.js): chat to everyone or to the sender's team, pings to the team only,
// with the sender's name and side put on here. At most 12 a player in 10 seconds.
function allyOfSeat(R, s) {
  if (R.phase === 'battle' && R.G && R.G.teams[s.side]) return R.G.teams[s.side].ally;
  const x = R.slots[s.slot];
  return x ? x.ally : -1;
}
function relayTalk(R, s, m) {
  const now = Date.now();
  s.talk = (s.talk || []).filter((t) => now - t < 10000);
  if (s.talk.length >= 12) return;
  s.talk.push(now);
  const team = m.k === 'mark' || !!m.team, ally = allyOfSeat(R, s);
  let out;
  if (m.k === 'chat') {
    const text = String(m.text == null ? '' : m.text).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 160);
    if (!text) return;
    out = { k: 'chat', from: s.name, side: s.side, team, text };
  } else {
    const x = Number(m.x), y = Number(m.y);
    if (!isFinite(x) || !isFinite(y)) return;
    out = { k: 'mark', from: s.name, side: s.side, x: Math.round(x), y: Math.round(y) };
  }
  for (const o of R.seats) if (o !== s && o.ws && !o.left && (!team || allyOfSeat(R, o) === ally)) send(o.ws, out);
}

// Connection ownership (Phase 2.15): a seat (or a spectator's place) belongs to the socket that took it last. Each take
// raises the seat's generation (seat.gen) and the socket remembers the one it took (st.gen). A socket that is no longer the
// seat's (superseded by a reconnect, or let go: drop, leave) changes nothing: no order, lobby choice, away/back, chat or
// ping, save, quit or replay; its frames are counted and dropped. A ping is still answered (only the answer, nothing kept).
function owns(ws, st) { return !!st.seat && st.seat.ws === ws && st.gen === st.seat.gen; }
let staleDropped = 0;
function onMessage(ws, m, st) {
  const R = st.room, s = st.seat;
  if (R && s && !owns(ws, st)) {
    if (m.k === 'ping') { send(ws, { k: 'pong', t: m.t }); return; }
    staleDropped++; s.staleDropped = (s.staleDropped || 0) + 1;
    if (s.staleDropped <= 3 || s.staleDropped % 100 === 0) log(R.code, s.name, 'message from a superseded connection dropped:', String(m.k).slice(0, 12), '(gen', st.gen, 'of', s.gen + ')');
    return;
  }
  if (m.k === 'ping') { send(ws, { k: 'pong', t: m.t }); if (s) s.heard = Date.now(); return; }
  if (!R) {
    if (m.v !== VERSION) { send(ws, { k: 'err', why: 'version', v: VERSION }); ws.close(); return; }
    if (m.k === 'create') {
      if (rooms.size >= MAX_ROOMS) { send(ws, { k: 'err', why: 'busy' }); ws.close(); return; }
      const code = newCode();
      if (!code) { send(ws, { k: 'err', why: 'busy' }); ws.close(); return; }
      const room = makeRoom(code);
      setMode(room, '1v1', m.faction);
      room.map = room.ctx.get('validMap')(m.map);
      room.pace = REBELS_TEST && ['control', 'candidate'].includes(m.pace) ? m.pace : 'control';
      room.drop = REBELS_TEST && ['24', '32'].includes(String(m.drop)) ? String(m.drop) : '32';   // (the drop rule, rank.js GEN_DROPS, the same way)   // (General Rank pacing for private playtests: the creator's ?pace=, only on a private test server)
      const seat = { gid: String(m.gid || newId()), pids: pidsOf(m), name: clean(m.name), ws, heard: Date.now(), slot: 0 };
      room.seats.push(seat);
      st.room = room; st.seat = seat; st.gen = seat.gen = 1;
      send(ws, { k: 'room', code, lead: true });
      sendLobby(room);
      log(code, 'created by', seat.name, '| rooms', rooms.size);
    } else if (m.k === 'join') {
      const room = rooms.get(String(m.code || '').toUpperCase());
      if (!room) { send(ws, { k: 'err', why: 'none' }); ws.close(); return; }
      // A spectator: in the lobby, while a place is free; one whose connection dropped in battle comes back to it.
      const sp = room.specs.find((x) => x.gid === String(m.gid));
      if (sp) {
        if (sp.ws && sp.ws !== ws) try { sp.ws.close(); } catch (_) {}
        sp.ws = ws; sp.heard = Date.now(); st.room = room; st.seat = sp; st.gen = sp.gen = (sp.gen || 0) + 1;
        send(ws, { k: 'room', code: room.code, lead: false });
        if (room.phase === 'battle' && sp.peer) { sp.peer = specPeer(room, true); if (room.boot) sendBoot(room); else send(ws, { k: 'run' }); }
        else if (room.phase === 'battle' && room.specStart) specLate(room, sp);   // (went away while still loading)
        else sendLobby(room);
        return;
      }
      if (m.spec) {
        const late = room.phase === 'battle';
        if (late ? !room.specStart || !room.G || room.G.over : room.phase !== 'lobby') { send(ws, { k: 'err', why: 'none' }); ws.close(); return; }
        if (room.specs.length >= SPEC_MAX) { send(ws, { k: 'err', why: 'full' }); ws.close(); return; }
        const spec = { gid: String(m.gid || newId()), pids: pidsOf(m), name: clean(m.name), ws, heard: Date.now(), spec: true };
        room.specs.push(spec);
        st.room = room; st.seat = spec; st.gen = spec.gen = 1;
        send(ws, { k: 'room', code: room.code, lead: false });
        if (late) specLate(room, spec); else sendLobby(room);
        log(room.code, spec.name, late ? 'watches, from ' + Math.round(room.G.t) + ' s' : 'watches');
        return;
      }
      // The same phone coming back (after a dropped connection) takes its own seat again.
      let seat = room.seats.find((x) => x.gid === String(m.gid));
      if (seat && !seat.left) {
        if (seat.ws && seat.ws !== ws) try { seat.ws.close(); } catch (_) {}
        seat.ws = ws; seat.heard = Date.now(); seat.away = false;
        st.room = room; st.seat = seat; st.gen = seat.gen = (seat.gen || 0) + 1;
        send(ws, { k: 'room', code: room.code, lead: room.seats[0] === seat });
        if (room.phase === 'battle' && seat.peer) {
          const was = seat.peer;
          seat.peer = room.NetCore.peer(seat.side, true);   // a full snapshot starts its copy afresh
          if (was && was.markWait) seat.peer.markWait = was.markWait;   // (R3: the marks still waiting for them keep waiting, not lost or sent)
          if (room.boot) sendBoot(room); else send(ws, { k: 'run' });   // (its copy may have missed the start)
        } else sendLobby(room);
        log(room.code, seat.name, 'is back');
        return;
      }
      if (seat) { send(ws, { k: 'err', why: 'none' }); ws.close(); return; }   // left the battle: it goes on without them
      const pids = pidsOf(m);
      let slot = room.phase === 'lobby' && room.resume ? room.slots.findIndex((x, j) => same(pids, x.pids) && !x.ai && !room.seats.some((o) => o.slot === j)) : -1;
      if (slot < 0) slot = room.phase === 'lobby' ? freeSlot(room) : undefined;
      if (slot === undefined) { send(ws, { k: 'err', why: 'full' }); ws.close(); return; }
      seat = { gid: String(m.gid || newId()), pids, name: clean(m.name), ws, heard: Date.now(), slot };
      room.seats.push(seat);
      st.room = room; st.seat = seat; st.gen = seat.gen = 1;
      send(ws, { k: 'room', code: room.code, lead: false });
      sendLobby(room);
      log(room.code, seat.name, 'joined');
    }
    return;
  }
  s.heard = Date.now();
  if (m.k === 'savereplay') { saveReplay(R, s); return; }
  if (s.spec) {   // (a spectator commands nothing, and never holds the battle)
    if (m.k === 'bye') removeSpec(R, s);
    else if (m.k === 'loaded' && R.phase === 'battle' && !R.boot && !s.peer && R.specStart) { s.peer = specPeer(R, true); send(s.ws, { k: 'built', list: (R.G.log && R.G.log.built) || [] }); send(s.ws, { k: 'run' }); }   // (late: loaded; 'built': the build order so far, for the observer panel)
    return;
  }
  const lead = R.seats[0] === s, lobby = R.phase === 'lobby';
  if (m.k === 'chat' || m.k === 'mark') { relayTalk(R, s, m); return; }
  if (lobby && R.resume && (m.k === 'lobby' || m.k === 'setup' || m.k === 'faction' || m.k === 'team')) { sendLobby(R); return; }   // a saved battle's sides are fixed
  if (m.k === 'saves' && lead && lobby) {
    const pids = [].concat(...R.seats.map((o) => o.pids));
    if (!pids.length) { send(ws, { k: 'saves', list: [] }); return; }
    Saves.list(pids).then((list) => send(ws, { k: 'saves', list: (list || []).filter((x) => BATTLES[x.mode] && BATTLES[x.mode].coop) }))
      .catch((e) => { log(R.code, 'saves list failed', e && e.message); send(ws, { k: 'saves', list: [], failed: true }); });
    return;
  }
  if (m.k === 'load' && lead && lobby) {
    if (!m.id) { unloadSave(R); sendLobby(R); return; }
    R.loading = true;
    Saves.get(String(m.id)).then((rec) => {
      R.loading = false;
      if (!rooms.has(R.code) || R.phase !== 'lobby') return;
      if (!rec || !rec.state || !BATTLES[rec.mode] || !BATTLES[rec.mode].coop || !Array.isArray(rec.players) || rec.players.length !== BATTLES[rec.mode].size * 2
        || R.seats.length > BATTLES[rec.mode].players) { send(ws, { k: 'err', why: 'save' }); return; }
      loadSave(R, rec);
      sendLobby(R);
    }).catch((e) => { R.loading = false; log(R.code, 'load failed', e && e.message); send(ws, { k: 'err', why: 'save' }); });
    return;
  }
  if (m.k === 'savequit' && R.phase === 'battle' && R.saveId && !R.G.over && !s.left) {
    log(R.code, s.name, 'saves and leaves');
    R.quitting = true;
    const done = (ok) => {
      if (!rooms.has(R.code) || R.phase !== 'battle') return;
      if (!ok) { R.quitting = false; send(ws, { k: 'err', why: 'save' }); return; }
      for (const o of R.seats) send(o.ws, { k: 'saved', by: s.name });
      closeRoom(R, 'saved');
    };
    (R.saving || Promise.resolve()).then(() => saveBattle(R)).then(done);
    return;
  }
  if (m.k === 'lobby' && lead && lobby) {
    // (1 v 1, as phone to phone: side 0's faction and the map)
    R.slots[0].faction = faction(m.faction, R.mode); if (R.mode !== '1v1') R.slots[1].faction = other(R.slots[0].faction);
    for (let i = 2; i < R.slots.length; i++) R.slots[i].faction = R.slots[i % 2].faction;
    const map = R.ctx.get('validMap')(m.map);
    if (fits(R, R.mode, map)) R.map = map;
    sendLobby(R);
  } else if (m.k === 'setup' && lead && lobby) {
    // A new map and battle together are checked together; a map the battle does not fit is refused.
    const map = m.map ? R.ctx.get('validMap')(m.map) : R.map;
    if (MODES.includes(m.mode) && m.mode !== R.mode && R.seats.length <= BATTLES[m.mode].players && fits(R, m.mode, map)) setMode(R, m.mode);
    if (m.map && fits(R, R.mode, map)) R.map = map;
    if (DIFFS.includes(m.diff)) R.diff = m.diff;
    sendLobby(R);
  } else if (m.k === 'faction' && lobby) {
    const i = +m.slot, x = R.slots[i];
    if (x && (s.slot === i || (lead && x.ai))) {
      x.faction = faction(m.faction, R.mode);
      sendLobby(R);
    }
  } else if (m.k === 'prog' && lobby) {
    // How much of the battle's pictures this phone has downloaded in the lobby (net.js Preload), 0-100, shown under its name.
    const p = Math.max(0, Math.min(100, Math.round(+m.p) || 0));
    if (p !== s.prog) { s.prog = p; sendLobby(R); }
  } else if (m.k === 'mate' && lead && lobby && BATTLES[R.mode].coop) {
    // Co-op with fewer friends than places: the leader gives an open place on the players' team to a
    // computer teammate (or back to a player). Slot 0 is always the leader's.
    const i = +m.slot, x = R.slots[i];
    if (x && i > 0 && x.ally === 0 && !R.seats.some((o) => o.slot === i)) { x.ai = !x.ai; x.mate = x.ai; sendLobby(R); }
    else if (x && R.resume && x.ally === 0 && !R.seats.some((o) => o.slot === i)) { x.ai = !x.ai; x.mate = x.ai; sendLobby(R); }   // (a saved battle: any open place)
  } else if (m.k === 'team' && lobby && BATTLES[R.mode].size > 1 && !BATTLES[R.mode].coop) {
    const to = freeSlot(R, R.slots[s.slot].ally === 0 ? 1 : 0);
    if (to !== undefined) { s.slot = to; sendLobby(R); }
  } else if (m.k === 'prog' && R.boot) {
    const p = Math.max(0, Math.min(100, Math.round(+m.p) || 0));
    if (p !== s.load) { s.load = p; sendBoot(R); }
  } else if (m.k === 'loaded' && R.boot) {
    if (!s.loaded) { s.loaded = true; s.load = 100; sendBoot(R); }
  } else if (m.k === 'go' && lead) start(R);
  else if (m.k === 'c' && R.phase === 'battle' && !R.boot && !R.G.hold && s.peer && !s.left) R.NetCore.applyCommand(s.side, m);
  else if (m.k === 'away' && R.phase === 'battle') { s.away = true; if (!early(R)) { R.held = true; for (const o of R.seats) if (o !== s) send(o.ws, { k: 'away' }); } }
  else if (m.k === 'back' || m.k === 'resume') s.away = false;
  else if (m.k === 'quit' && R.phase === 'battle' && !R.G.over && !s.left) handOver(R, s, m.how === 'out' ? 'out' : 'quit');
  else if (m.k === 'watch' && R.phase === 'battle' && s.peer && R.G.teams[s.side].out) s.peer.watch = true;   // beaten, watching: the whole map
  else if (m.k === 'bye') leave(R, s);
}

// ---------------------------------------------------------------------------
// The server browser (net.js Online): rooms in their lobby with a place free, leader's name first.
function openRooms() {
  const list = [];
  for (const R of rooms.values()) {
    if (!R.seats.length || R.loading) continue;
    if (R.phase === 'battle') {   // a battle under way: listed while a spectator place is free (Watch only)
      if (!R.specStart || !R.G || R.G.over || R.specs.length >= SPEC_MAX) continue;
      const on = R.seats.filter((s) => !s.left).length;
      list.push({ code: R.code, name: R.seats[0].name, mode: R.mode, map: R.map, diff: R.diff, players: on, max: on, resume: false, spec: R.specs.length, specMax: SPEC_MAX, battle: Math.round(R.G.t) });
      continue;
    }
    if (R.phase !== 'lobby') continue;
    const need = humanSlots(R).length, have = R.seats.length;
    if (have >= need && R.specs.length >= SPEC_MAX) continue;
    list.push({ code: R.code, name: R.seats[0].name, mode: R.mode, map: R.map, diff: R.diff, players: have, max: need, resume: !!R.resume, spec: R.specs.length, specMax: SPEC_MAX });
  }
  return list.slice(0, 50);
}
const server = http.createServer((req, res) => {
  if (req.url && req.url.split('?')[0] === '/rooms') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ version: VERSION, rooms: openRooms() }));
    return;
  }
  // A health check, and a little to look at.
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify({ ok: true, game: 'red-horizon', version: VERSION, rooms: rooms.size,
    battles: [...rooms.values()].filter((r) => r.phase === 'battle').length }));
});
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', (ws) => {
  const st = { room: null, seat: null };
  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data.toString()); } catch (_) { return; }
    if (!m || typeof m !== 'object') return;
    try { onMessage(ws, m, st); } catch (e) { log('message error', e && e.stack); }
  });
  ws.on('close', () => { if (st.room && st.seat && st.seat.ws === ws) drop(st.room, st.seat); });
  ws.on('error', () => {});
});
// Rooms nobody is in close in the end.
setInterval(() => {
  const now = Date.now();
  for (const R of rooms.values()) {
    const empty = R.seats.every((s) => !s.ws);
    if (!empty) R.emptySince = now;
    else if ((now - R.emptySince) / 1000 > (R.phase === 'battle' ? WAIT_LIMIT + 10 : IDLE_LIMIT)) closeRoom(R, 'idle');
  }
}, 10000);
server.listen(PORT, () => {
  log('Red Horizon server', VERSION, 'listening on', PORT, SUPA.token ? '(reporting to the stats page)' : '(not reporting)');
  beat();
  setInterval(beat, 60000).unref();
});
module.exports = { rooms, server, Saves, replayMem, staleCount: () => staleDropped };
