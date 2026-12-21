// Dynamic fog R4 (Phase 2.16), headless, PASS or FAIL.   node tools/sim/fog-r4.js <repo> [--quick] [--json out.json]
// 1 Navigation at tick resolution: paired worlds (A nothing changed, B a change out of side 0's sight, C the same change with routes
//   planned on the true ground, R2) stepped together one tick (1/30 s) at a time. Every tick, for side 0's units (and an ally's):
//   positions unrounded, order type and spot (the formation slot), destination, next waypoint, target; and every route request
//   (findPath: the mover, start and end, unrounded) and order given. A and B must agree on all of it, tick by tick, until the first
//   tick the changed ground is in side 0's live sight (positive control: they differ after). Then, in B and C: completion time,
//   route requests, re-routes on discovery, stuck time, congestion (unit-seconds wanting to move but not moving), units failing
//   to arrive. Every world first waits 12 s after the change (A too), with the watched units held out of the world, and the crews
//   of what fell are taken away, so that the dust and fall of what was destroyed, drawn on the game's shared random numbers, is
//   over before the comparison starts (cosmetic, not knowledge: section 6 and the report).
// 2 Formations of 4, 12, 24, 48 and 96 at a narrow entrance closed out of sight, and at several structures destroyed out of sight.
// 3 Completion: a bridge span down out of sight with another bridge to cross (every unit arrives); helicopters to a reachable spot.
// 4 Decisions that read the ground for a side (R4: walkDistances with a side): a harvester's choice of field identical in paired
//   worlds when the way to a field is shut out of sight.
// 5 Silent credit: a kill the side did not see pays as before (credits, kills, rank, General XP) with nothing on screen (no cash
//   text, no promotion ring or line, not in the card's confirmed kills); a kill in sight shows them (positive control).
// 6 Camouflage: the 12 s right after a camouflaged Pillbox is destroyed out of sight: what side 0 knows, its targets and its guest's
//   snapshots identical; the cosmetic differences (effects drawn only where seen, the shared random numbers) listed apart.
const vm = require('vm'), path = require('path'), fs = require('fs');
const root = path.resolve(process.argv[2] || '.'), QUICK = process.argv.includes('--quick');
const COSMETIC = ['kill', 'edge', 'updateFall', 'dust'];   // (the draws of a structure's death that are only drawn: kill's explosions and seed, the collapse)
const JOUT = (process.argv.find((a, i) => process.argv[i - 1] === '--json')) || null;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const load = (seed, sides, map) => {
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  // (random numbers: RNG_G, the game's one stream, reseeded by reseed; with SPLIT on (this test only, the game is not changed), the
  // draws made by what is only drawn (COS: the dust, debris, fall and explosions of what is destroyed) come from a stream of their
  // own, so that what was destroyed out of sight cannot move the rest of the world through the shared numbers; gN counts the others)
  run(`Math = Object.create(Math); /* (a Math of its own: server/headless.js gives every world the host's, so paired worlds in one process would share one Math.random) */ clockFix = 0; var mb = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    var RNG_G = mb(${seed || 7}), COSG = mb(4242), SPLIT = false, gN = 0, nCos = 0, COS = ${JSON.stringify(COSMETIC)};
    var reseed = (s) => { RNG_G = mb(s); }; var R0 = () => RNG_G();
    Math.random = function () { if (SPLIT) { const f = (new Error().stack.split('\\n')[2] || '').trim().replace(/^at /, '').replace(/ .*/, ''); if (COS.includes(f)) { nCos++; return COSG(); } gN++; } return RNG_G(); };
    newWorld('allies', 'normal', 9, 0, false, ${map ? JSON.stringify(map) : sides ? "'village'" : 'undefined'}, ${sides ? JSON.stringify(sides) : 'undefined'});
    G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    for (const e of G.entities) G.byId.set(e.id, e);
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); if (typeof markFlush === 'function') markFlush(); };
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); refresh(); };
    var cy0 = buildingsOf(0).find((b) => b.type === 'cy'), cy1 = buildingsOf(1).find((b) => b.type === 'cy');
    var near = (b, dx, dy) => cellCenter(nearestFreeCell(cellOfPos(Math.max(0, Math.min(WORLD - 1, b.x + dx)), Math.max(0, Math.min(WORLD - 1, b.y + dy))), 12));
    var mk = (type, side, x, y) => { const p = cellCenter(nearestFreeCell(cellOfPos(x, y), 10)); const u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.order.hold = true; return u; };
    var tough = (u) => { u.hp = u.maxHp = 1e7; return u; };
    var look = (x, y, r) => { glimpse(0, x, y, r || 6, 0.4); refresh(); step(0.6); G.sweeps = []; refresh(); };
    var sees = (cells) => { const L = liveSight(0); return cells.some((c) => L[c]); };
    // a block of n units of side s round (x, y), mixed types, tough
    var army = (n, s, x, y, types) => { const out = []; const cols = Math.ceil(Math.sqrt(n)); for (let i = 0; i < n; i++) out.push(tough(mk((types || ['mtank', 'rifle', 'ltank', 'rocket'])[i % (types || [0, 0, 0, 0]).length], s, x + (i % cols - cols / 2) * 26, y + (Math.floor(i / cols) - cols / 2) * 26))); for (const u of out) u.order.hold = false; return out; };
    refresh(); 0`);
  return run;
};
const J = (run, s) => JSON.parse(run(`JSON.stringify(${s})`));
const RESULTS = [];

// The instrument, installed in a world before its units are ordered: route requests and orders logged per tick.
const INSTR = `var LOG = [], RR = []; const gtR = planDiscover; planDiscover = function (ally, cells) { const before = G.planRerouted || 0; const r = gtR.apply(this, arguments); if ((G.planRerouted || 0) > before) RR.push([+(G.t - T0).toFixed(2), (G.planRerouted || 0) - before, cells.length]); return r; }; const fp0 = findPath; var fpN = 0; var fpWhy = {}; findPath = function (sx, sy, tx, ty, rad) { fpN++; if (MOVER && watch.includes(MOVER)) { const w = (MOVER.planRT === G.t ? 'reroute' : '') + ':' + (new Error().stack.split('\\n').slice(2, 5).map((s) => s.trim().replace(/^at /, '').replace(/ .*/, '')).join('<')); fpWhy[w] = (fpWhy[w] || 0) + 1; } if (MOVER && watch.includes(MOVER)) LOG.push(['fp', MOVER.id, sx, sy, tx, ty, rad, PLAN ? 1 : 0]); return fp0.apply(this, arguments); };
  var goWhy = {}; const go0 = goTo; goTo = function (u, x, y) { if (watch.includes(u)) { LOG.push(['go', u.id, x, y]); const w = new Error().stack.split('\\n').slice(2, 4).map((s) => s.trim().replace(/^at /, '').replace(/ .*/, '')).join('<'); goWhy[w] = (goWhy[w] || 0) + 1; } return go0.apply(this, arguments); };
  var snap = () => JSON.stringify([watch.map((u) => [u.alive, u.x, u.y, u.order.type, u.order.x, u.order.y, u.dest ? [u.dest.x, u.dest.y] : null, u.path ? u.path.length : -1, u.pathIdx || 0, u.path && u.path[u.pathIdx || 0] ? [u.path[u.pathIdx || 0].x, u.path[u.pathIdx || 0].y] : null, u.target ? u.target.id : null, u.needPath ? 1 : 0]), LOG.splice(0)]);
  var meas = { stuckT: 0, jamT: 0, done: {} }; var last = new Map();
  var measure = (goalR) => { for (const u of watch) { if (!u.alive) continue; if (u.stuckN > 0) meas.stuckT += 1 / 30; const p = last.get(u.id); if (u.dest && p && Math.hypot(u.x - p[0], u.y - p[1]) < 0.05) meas.jamT += 1 / 30; last.set(u.id, [u.x, u.y]); const sl = slot.get(u.id); if (meas.done[u.id] === undefined && (sl ? Math.hypot(u.x - sl[0], u.y - sl[1]) < CELL * 1.5 && !u.dest : Math.hypot(u.x - goal.x, u.y - goal.y) < goalR)) meas.done[u.id] = G.t - T0; } };
  // (R4: arrival is each unit at its own place in the formation (its order's point as given, within 1.5 cells, and no longer moving);
  // a unit that never had one, a helicopter, by the goal radius)
  var slot = new Map(); var keepSlots = () => { for (const u of watch) if (!slot.has(u.id) && u.order && u.order.type === 'move' && u.order.x !== undefined && !isAirborne(u)) slot.set(u.id, [u.order.x, u.order.y]); };`;

// Paired worlds in lockstep. setup defines watch (units watched: side 0's and allies'), goal, cells, an order; change: B and C only.
const ONLY = (process.argv.find((a, i) => process.argv[i - 1] === '--only')) || null;   // (run only the scenes whose name holds this)
function lockstep(name, seed, setup, change, o = {}) {
  if (ONLY && !name.includes(ONLY)) { RESULTS.push({ name, skipped: true, A: {}, B: {}, C: {} }); return null; }
  const W = { A: load(seed, o.sides, o.map), B: load(seed, o.sides, o.map), C: load(seed, o.sides, o.map) };
  let burn = 0;
  for (const k of ['B', 'C', 'A']) burn = W[k](`${k === 'C' ? 'FOG_PLAN = false;' : ''} ${setup}; refresh(); SPLIT = true; var id0 = G.nextId, g0 = gN; ${k !== 'A' ? change : `for (let i = 0; i < ${burn}; i++) Math.random()`}; var nChange = gN - g0; for (const e of G.entities) if (e.kind === 'unit' && e.id >= id0 && !watch.includes(e)) e.alive = false; G.entities = G.entities.filter((e) => e.alive);   /* (the crews of what fell: B only) */
    var held = G.entities.filter((e) => watch.includes(e)); G.entities = G.entities.filter((e) => !watch.includes(e)); refresh(); step(${o.settle === undefined ? 12 : o.settle}); G.entities.push(...held); G.nextId = 900000; var gSettle = gN; reseed(5);   /* (the watched units held out of the world while the fall settles) */ G.planRerouted = 0; ${INSTR}; var unseen0 = !sees(cells); var T0 = G.t; ${o.order || 'commandMove(watch, goal.x, goal.y)'}; keepSlots(); nChange`) || burn;
  const maxT = o.secs || 240, goalR = (o.goalR || 6) * 24;
  let sawTick = null, firstDiff = null, diffAfter = null, tick = 0, doneTick = { B: null, C: null, A: null };
  for (; tick < maxT * 30; tick++) {
    const s = {};
    for (const k of ['A', 'B', 'C']) s[k] = W[k](`update(1 / 30); measure(${goalR}); snap()`);
    if (sawTick === null && W.B('(() => { const keep = liveSightOf; liveSightOf = { G: null, t: -1, m: {} }; const r = sees(cells); liveSightOf = keep; return r; })()')) sawTick = tick;   // (fresh sight, the world's cache untouched)
    if (firstDiff === null && s.A !== s.B) { firstDiff = tick; const a = JSON.parse(s.A), b = JSON.parse(s.B); diffAfter = []; a[0].forEach((u, i) => u.forEach((v, j) => { if (JSON.stringify(v) !== JSON.stringify(b[0][i][j]) && diffAfter.length < 6) diffAfter.push(['unit', i, 'field', j, v, b[0][i][j]]); })); if (JSON.stringify(a[1]) !== JSON.stringify(b[1])) diffAfter.push(['log', a[1].slice(0, 4), b[1].slice(0, 4)]); }
    for (const k of ['A', 'B', 'C']) if (doneTick[k] === null && W[k]('watch.every((u) => !u.alive || meas.done[u.id] !== undefined)')) doneTick[k] = tick;
    if (sawTick !== null && firstDiff !== null && doneTick.B !== null && doneTick.C !== null && (doneTick.A !== null || o.noA)) break;
    if (o.after && sawTick !== null && tick > sawTick + o.after * 30) break;
  }
  const M = (k) => J(W[k], `{ n: watch.length, fp: fpN, rr: G.planRerouted || 0, rrLog: typeof RR !== 'undefined' ? RR.slice(0, 30) : [], why: typeof goWhy !== 'undefined' ? goWhy : {}, stuck: +meas.stuckT.toFixed(1), jam: +meas.jamT.toFixed(1), arrived: Object.keys(meas.done).length, done: Object.values(meas.done).length ? +Math.max(...Object.values(meas.done)).toFixed(1) : null, unseen0 }`);
  const r = { name, sawT: sawTick === null ? null : +(sawTick / 30).toFixed(2), firstDiffT: firstDiff === null ? null : +(firstDiff / 30).toFixed(2), ranT: +(tick / 30).toFixed(1), A: M('A'), B: M('B'), C: M('C') };
  RESULTS.push(r);
  r.gSettle = [W.A("[SPLIT, gSettle, gN, nChange]"), W.B("[SPLIT, gSettle, gN, nChange]").join(), W.C("gSettle")]; r.cos = [W.A('nCos'), W.B('nCos')];
  const pre = sawTick !== null && r.B.unseen0 && (firstDiff === null || firstDiff >= sawTick);
  ok(pre, `${name}: A and B agree at every tick (positions unrounded, orders, slots, destinations, waypoints, targets, route requests) until the change is first in sight at ${r.sawT} s (first difference ${r.firstDiffT === null ? 'none' : r.firstDiffT + ' s'})${pre ? '' : ' ' + JSON.stringify(diffAfter)}`);
  if (o.differs !== false) ok(firstDiff !== null && firstDiff >= sawTick, `${name}: positive control: they differ once it is seen (from ${r.firstDiffT} s)`);
  console.log(`     ${name}: ${JSON.stringify({ A: r.A, B: r.B, C: r.C, gameplayDrawsBySettle: r.gSettle, cosmeticDraws: r.cos })}`);
  return { W, r };
}

// Scene builders (side 0 the observer; the change is near side 1's yard).
const gapScene = (n, full) => `var dx = cy0.x - cy1.x, dy = cy0.y - cy1.y, hor = Math.abs(dx) > Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
   var at = (k, i) => hor ? idx(cy1.cx + 1 + sx * k, cy1.cy + 1 + i) : idx(cy1.cx + 1 + i, cy1.cy + 1 + sy * k);
   var ofs = (k) => near(cy1, hor ? sx * k * CELL : 0, hor ? 0 : sy * k * CELL);
   var gapAt = at(9, 0), gap = [at(9, 0)${n > 12 ? ', at(9, 1), at(9, -1)' : ''}], wallCells = [];
   for (let i = -16; i <= 16; i++) { const c = at(9, i); if (gap.includes(c)) continue; if (!G.block[c] && !G.bld[c]) { setWall(c, 3, 1, 300); wallCells.push(c); } }
   look(cellCenter(gapAt).x, cellCenter(gapAt).y, 9);
   var cells = gap.slice(); var start = ofs(40), goal = ofs(4);
   var watch = army(${n}, 0, start.x, start.y)`;
const gapClose = `for (const c of gap) setWall(c, 3, 1, 300)`;
const structScene = (n) => `var tgs = []; for (const d of [6, 9, 12]) { for (let r = d; r < 22; r++) { let p = null; for (let j = -r; j <= r && !p; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1)) { p = [cy1.cx + i, cy1.cy + j]; break; } if (p) { const b = addBuilding('power', G.teams[1], p[0], p[1]); b.buildT = 1; tgs.push(b); break; } } }
   for (const b of tgs) look(b.x, b.y, 5);
   var cells = []; for (const b of tgs) for (let y = b.cy; y < b.cy + b.h; y++) for (let x = b.cx; x < b.cx + b.w; x++) cells.push(idx(x, y));
   var cx = tgs.reduce((a, b) => a + b.x, 0) / tgs.length, cyy = tgs.reduce((a, b) => a + b.y, 0) / tgs.length;
   var dx = cx - cy0.x, dy = cyy - cy0.y, dl = Math.hypot(dx, dy);
   var start = near({ x: cx, y: cyy }, -dx / dl * CELL * 30, -dy / dl * CELL * 30), goal = near({ x: cx, y: cyy }, dx / dl * CELL * 3, dy / dl * CELL * 3);
   var watch = army(${n}, 0, start.x, start.y)`;
const structKill = `for (const b of tgs) kill(b, null)`;

console.log('== 1 the six R3 scenes at tick resolution ==');
lockstep('a large structure destroyed out of sight', 11,
  `var tg = null; for (let r = 7; r < 20 && !tg; r++) { const p = (() => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'factory', cy1.cx + i, cy1.cy + j, 1)) return [cy1.cx + i, cy1.cy + j]; return null; })(); if (p) { tg = addBuilding('factory', G.teams[1], p[0], p[1]); tg.buildT = 1; } }
   look(tg.x, tg.y, 6);
   var cells = []; for (let y = tg.cy; y < tg.cy + tg.h; y++) for (let x = tg.cx; x < tg.cx + tg.w; x++) cells.push(idx(x, y));
   var dx = tg.x - cy0.x, dy = tg.y - cy0.y, dl = Math.hypot(dx, dy);
   var start = near(tg, -dx / dl * CELL * 26, -dy / dl * CELL * 26), goal = near(tg, dx / dl * CELL * 4, dy / dl * CELL * 4);
   var watch = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + i * 28, start.y))).concat([0, 1, 2].map((i) => tough(mk('rifle', 0, start.x + i * 20, start.y + 30))));
   for (const u of watch) { u.order.hold = false; u.cstance = 'holdfire'; }`, `kill(tg, null)`, { goalR: 7 });
lockstep('a gap in a wall closed out of sight (4)', 13, gapScene(4), gapClose, { goalR: 9 });
lockstep('a wall knocked down out of sight', 17,
  `var dx = cy0.x - cy1.x, dy = cy0.y - cy1.y, hor = Math.abs(dx) > Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
   var at = (k, i) => hor ? idx(cy1.cx + 1 + sx * k, cy1.cy + 1 + i) : idx(cy1.cx + 1 + i, cy1.cy + 1 + sy * k);
   var ofs = (k) => near(cy1, hor ? sx * k * CELL : 0, hor ? 0 : sy * k * CELL);
   var mid = [];
   for (let i = -14; i <= 14; i++) { const c = at(9, i); if (!G.block[c] && !G.bld[c]) { setWall(c, 3, 1, 300); if (Math.abs(i) <= 1) mid.push(c); } }
   look(cellCenter(at(9, 0)).x, cellCenter(at(9, 0)).y, 11);
   var cells = mid; var start = ofs(36), goal = ofs(4);
   var watch = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + (i - 1) * 28, start.y))); for (const u of watch) u.order.hold = false`,
  `for (const c of mid) removeWall(c)`, { goalR: 9, differs: false });
lockstep('several structures destroyed out of sight (6, mixed)', 19, structScene(6), structKill, { goalR: 8 });
lockstep('helicopters over a structure destroyed out of sight', 23,
  `var tg = null; for (let r = 7; r < 20 && !tg; r++) { for (let j = -r; j <= r && !tg; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1)) { tg = addBuilding('power', G.teams[1], cy1.cx + i, cy1.cy + j); tg.buildT = 1; break; } }
   look(tg.x, tg.y, 5);
   var cells = []; for (let y = tg.cy; y < tg.cy + tg.h; y++) for (let x = tg.cx; x < tg.cx + tg.w; x++) cells.push(idx(x, y));
   var dx = tg.x - cy0.x, dy = tg.y - cy0.y, dl = Math.hypot(dx, dy);
   var start = { x: tg.x - dx / dl * CELL * 30, y: tg.y - dy / dl * CELL * 30 }, goal = { x: tg.x + dx / dl * CELL * 2, y: tg.y + dy / dl * CELL * 2 };
   var heliType = Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].fly === 'heli' && UNIT_DEFS[k].weapon && !UNIT_DEFS[k].lift);
   var watch = [0, 1].map((i) => { const u = addUnit(heliType, G.teams[0], start.x + i * 30, start.y); tough(u); setGuard(u, u.x, u.y); u.cstance = 'holdfire'; return u; })`,
  `kill(tg, null)`, { goalR: 4, differs: false });
const BR = `var crosses = (s, a, b) => { MOVER = null; PLAN = null; const p = findPath(a.x, a.y, b.x, b.y, 8) || []; let px = a.x, py = a.y, hit = false; for (const q of p) { for (let k = 0; k <= 20; k++) if (s.cells.includes(cellOfPos(px + (q.x - px) * k / 20, py + (q.y - py) * k / 20))) hit = true; px = q.x; py = q.y; } return hit && p.length > 0; };
   var reach = (a, b) => { MOVER = null; PLAN = null; const p = findPath(a.x, a.y, b.x, b.y, 8); return !!(p && p.length && Math.hypot(p[p.length - 1].x - b.x, p[p.length - 1].y - b.y) < CELL * 2); };
   var best = null; for (const s of G.spans) { const mx = s.cx + Math.floor(s.w / 2); for (const [k, dir] of [[20, -1], [18, -1], [16, -1], [14, -1], [12, -1], [20, 1], [18, 1], [16, 1], [14, 1], [12, 1]]) { const a = dir < 0 ? idx(mx, s.cy - k) : idx(mx, s.cy + s.h - 1 + k), b = dir < 0 ? idx(mx, s.cy + s.h + 6) : idx(mx, s.cy - 7); if (cellY(a) < 1 || cellY(a) > MAP - 2 || !freeCell(a) || !freeCell(b)) continue; if (!crosses(s, cellCenter(a), cellCenter(b))) continue; const keep = s.alive; s.alive = false; for (const c of s.cells) G.block[c] = 1; const alt = reach(cellCenter(a), cellCenter(b)); for (const c of s.cells) G.block[c] = 0; s.alive = keep; if (alt && (!best || k > best.k)) best = { s, k, a, b }; } }
   var sp = best.s, mid = cellCenter(sp.cells[Math.floor(sp.cells.length / 2)]), mx = sp.cx + Math.floor(sp.w / 2), start = cellCenter(best.a), goal = cellCenter(best.b);
   look(mid.x, mid.y, 8); var cells = sp.cells.slice();
   var watch = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + i * 28, start.y))); for (const u of watch) u.order.hold = false;
   var wy = goal.y > start.y ? (sp.cy + sp.h + 1) * CELL + 12 : (sp.cy - 2) * CELL + 12, watcher = tough(mk('rifle', 1, mx * CELL + 12, wy)); watcher.cstance = 'holdfire'`;
console.log('== 3 completion: a bridge with another to cross; helicopters ==');
lockstep('a bridge span down out of sight, another bridge to cross (all arrive)', 29, BR, `breakSpan(sp, watcher)`, { map: 'twinlakes', sides: [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }], goalR: 4, secs: 400, noA: false });
{ const r = RESULTS[RESULTS.length - 1]; if (!r.skipped) ok(r.B.arrived === r.B.n && r.C.arrived === r.C.n, `bridge completion: every unit arrives by the other bridge (B ${r.B.arrived}/${r.B.n} in ${r.B.done} s, R2 rules ${r.C.arrived}/${r.C.n} in ${r.C.done} s; unchanged A ${r.A.done} s)`); }
{ const r = RESULTS[4]; if (!r.skipped) ok(r.B.arrived === r.B.n && r.A.arrived === r.A.n, `helicopter completion: both reach a reachable spot in both worlds (A ${r.A.arrived}/${r.A.n} in ${r.A.done} s, B ${r.B.arrived}/${r.B.n} in ${r.B.done} s)`); }
for (const r of RESULTS.slice(0, 4).filter((r) => !r.skipped)) ok(r.B.arrived === r.B.n || (r.name.includes('gap') && r.B.arrived >= r.B.n * 0.75), `${r.name}: completion in B: ${r.B.arrived} of ${r.B.n} arrive (in ${r.B.done} s; R2 rules ${r.C.arrived} in ${r.C.done} s; unchanged ${r.A.arrived} in ${r.A.done} s); stuck ${r.B.stuck} unit-s (R2 ${r.C.stuck}), jammed ${r.B.jam} unit-s (R2 ${r.C.jam})`);

console.log('== 2 formations of 4, 12, 24, 48, 96 ==');
const SIZES = QUICK ? [4, 24] : [4, 12, 24, 48, 96];
for (const n of SIZES) {
  lockstep(`narrow entrance closed out of sight, ${n} units`, 31 + n, gapScene(n), gapClose, { goalR: 6 + Math.sqrt(n) * 1.2, secs: 300, differs: n <= 24 ? undefined : false });
  lockstep(`several structures destroyed out of sight, ${n} units`, 37 + n, structScene(n), structKill, { goalR: 6 + Math.sqrt(n) * 1.2, secs: 300, differs: false });
}
// an allied army (side 2, ally of side 0) marching with side 0's: both watched
lockstep('allied armies (side 0 and its ally side 2) past structures destroyed out of sight', 41,
  `${structScene(8)}; var mate = army(8, 2, start.x + 60, start.y + 60); watch = watch.concat(mate)`, structKill,
  { sides: [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 0 }], goalR: 10, secs: 300, differs: false });

console.log('== 4 a harvester field, chosen on what its side knows ==');
{
  const pair = ['A', 'B'].map((k) => { const run = load(43); run(`var ref = buildingsOf(0).find((b) => b.type === 'refinery') || (() => { for (let r = 3; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (canPlace(G.teams[0], 'refinery', cy0.cx + i, cy0.cy + j, 1)) { const b = addBuilding('refinery', G.teams[0], cy0.cx + i, cy0.cy + j); b.buildT = 1; return b; } })();
      var fields = G.oreFields.slice().sort((a, b) => Math.hypot(a.cx - ref.cx, a.cy - ref.cy) - Math.hypot(b.cx - ref.cx, b.cy - ref.cy));
      var hidden = fields.find((f) => !G.fog[0][idx(Math.round(f.cx), Math.round(f.cy))]) || fields[fields.length - 1];
      var ring = []; ${k === 'B' ? 'for (let a = 0; a < 6.3; a += 0.05) { const r = hidden.r + 2, c = idx(Math.round(hidden.cx + Math.cos(a) * r), Math.round(hidden.cy + Math.sin(a) * r)); if (!G.block[c] && !G.bld[c] && !G.wall[c] && !G.fog[0][c] && !liveSight(0)[c]) { setWall(c, 3, 1, 300); ring.push(c); } }' : ''} refresh();
      var h = mk('harv', 0, ref.x, ref.y + 40); h.field = null; h.fieldPick = false; var pickT = pickField(h), pickF = pickT ? [pickT.cx, pickT.cy] : null;
      FOG_PLAN = false; var pickTruth = pickField(h); FOG_PLAN = true; var pickTruthF = pickTruth ? [pickTruth.cx, pickTruth.cy] : null; 0`); return run; });
  const [A, B] = pair;
  ok(JSON.stringify(J(A, 'pickF')) === JSON.stringify(J(B, 'pickF')), `a truck's field, with the way to an unexplored field walled off out of sight in B (${J(B, 'ring.length')} wall pieces): the same choice in both worlds (${JSON.stringify(J(A, 'pickF'))} / ${JSON.stringify(J(B, 'pickF'))}); on the true ground (R3) B would pick ${JSON.stringify(J(B, 'pickTruthF'))}`);
}

console.log('== 5 silent credit for a kill the side did not see ==');
{
  const run = load(47);
  run(`var fx = []; const cf = cashFx; cashFx = function (x, y, n) { fx.push(['cash', Math.round(x), Math.round(y), n]); return cf.apply(this, arguments); };
    var said = []; const nf = notify; notify = function (team, k, m) { if (team && team.id === 0) said.push(k + ':' + m); return nf.apply(this, arguments); };
    var arty = tough(mk('arty', 0, cy0.x + 200, cy0.y + 200)); arty.order.hold = false;
    var spot = (d) => { for (let a = 0; a < 6.28; a += 0.2) { const x = arty.x + Math.cos(a) * d, y = arty.y + Math.sin(a) * d; if (x > 0 && y > 0 && x < WORLD && y < WORLD && passableAt(x, y) && !liveSight(0)[cellOfPos(x, y)]) return { x, y }; } return null; };
    var p = spot(CELL * 9); var foe = mk('mtank', 1, p.x, p.y); foe.hp = 1; foe.order.hold = true; refresh(); var unseen = !liveSight(0)[cellOfPos(foe.x, foe.y)];
    arty.killWorth = VET.at[0] * arty.def.cost - 1; var g0r = genOf(G.teams[0]); g0r.xp = GEN.xp[g0r.rank - 1] - 1; var grank0 = g0r.rank; var cr0 = G.teams[0].credits, gen0 = typeof genOf === 'function' ? genOf(G.teams[0]).xp : 0, rk0 = arty.rank || 0;
    commandAttackGround([arty], foe.x, foe.y); for (let i = 0; i < 30 * 12 && foe.alive; i++) update(1 / 30);
    var r1 = { dead: !foe.alive, unseen, credits: Math.round(G.teams[0].credits - cr0), gen: typeof genOf === 'function' ? +(genOf(G.teams[0]).xp - gen0).toFixed(2) : null, rank: (arty.rank || 0) - rk0, kills: arty.kills || 0, hk: arty.hk || 0, cash: fx.length, promo: said.filter((s) => s.startsWith('promo')).length, killed: G.teams[0].stats.killed, ring: G.effects.filter((e) => e.type === 'ring').length, genRank: genOf(G.teams[0]).rank - grank0, genLine: said.filter((s) => s.startsWith('genrank')).length };
    fx.length = 0; said.length = 0;
    var foe2 = mk('mtank', 1, arty.x + CELL * 4, arty.y); foe2.hp = 1; foe2.order.hold = true; arty.killWorth = VET.at[1] * arty.def.cost - 1; refresh(); var seen2 = !!liveSight(0)[cellOfPos(foe2.x, foe2.y)]; var cr1 = G.teams[0].credits;
    commandAttack([arty], foe2); for (let i = 0; i < 30 * 12 && foe2.alive; i++) update(1 / 30);
    var r2 = { dead: !foe2.alive, seen2, credits: Math.round(G.teams[0].credits - cr1), kills: arty.kills, hk: arty.hk || 0, cash: fx.length, promo: said.filter((s) => s.startsWith('promo')).length };
    0`);
  const r1 = J(run, 'r1'), r2 = J(run, 'r2');
  ok(r1.dead && r1.unseen && r1.credits > 0 && r1.kills === 1 && r1.rank === 1 && r1.killed === 1 && r1.hk === 1 && r1.cash === 0 && r1.promo === 0 && r1.ring === 0 && r1.genRank === 1 && r1.genLine === 0,
    `a kill out of sight (Attack Ground): credited as before (bounty $${r1.credits}, kills ${r1.kills}, rank +${r1.rank}, General XP +${r1.gen} and General rank +${r1.genRank}, statistics ${r1.killed}) and silent (cash text ${r1.cash}, promotion line ${r1.promo}, ring ${r1.ring}, General rank line ${r1.genLine}; counted apart on its card: ${r1.hk})`);
  ok(r2.dead && r2.seen2 && r2.credits > 0 && r2.cash > 0 && r2.promo > 0 && r2.hk === 1, `positive control: a kill in sight shows the cash text (${r2.cash}) and the promotion line (${r2.promo}); its card counts it (kills ${r2.kills}, of them unseen ${r2.hk})`);
}

console.log('== 6 camouflage: the 12 s after a concealed Pillbox is destroyed ==');
{
  // world A: nothing; B: the Pillbox destroyed out of sight; A2: nothing, but one gameplay random number drawn at that moment (as
  // the survivors' roll in B). mode 'shared': the game as it is, one random stream; 'split' (in this test only, the game is not
  // changed): the draws for what is only drawn (dust, debris, the fall, the explosions) on a stream of their own.
  const COSMETIC = ['kill', 'edge', 'updateFall', 'dust', 'collapseFx', 'debrisFx'];
  const scene = (what, mode, burn) => {
    const run = load(37);
    run(`NetCore.hosting = true; var Q = NetCore.peer(0, true);
      var pb = null; for (let r = 5; r < 16 && !pb; r++) for (let j = -r; j <= r && !pb; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'pillbox', cy1.cx + i, cy1.cy + j, 1)) { pb = addBuilding('pillbox', G.teams[1], cy1.cx + i, cy1.cy + j); pb.buildT = 1; break; }
      var sc = tough(mk('rifle', 0, pb.x, pb.y + CELL * 2)); pb.exposed = true; pb.revealT = 99; step(0.3); NetCore.snapshots([Q], () => {});
      sc.x = cy0.x + 60; sc.y = cy0.y + 60; sc.dest = null; setGuard(sc, sc.x, sc.y); pb.exposed = false; pb.revealT = -1; step(2.5); NetCore.snapshots([Q], () => {});   // (past the 2 s glimpse its exposure gave side 0)
      var sweepsLeft = (G.sweeps || []).filter((w) => w.until > G.t).length, inSight = !!liveSight(0)[cellOfPos(pb.x, pb.y)];
      var tank = tough(mk('mtank', 0, cy0.x + 120, cy0.y + 120)); tank.order.hold = false; setHunt(tank); reseed(9);
      var R0 = Math.random, cs = 4242, cos = () => { cs = (cs + 0x6d2b79f5) | 0; let q = Math.imul(cs ^ (cs >>> 15), cs | 1); q ^= q + Math.imul(q ^ (q >>> 7), q | 61); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }, nCos = 0;
      var COS = ${JSON.stringify(COSMETIC)}, gN = 0;
      ${mode === 'split' ? "Math.random = function () { const f = (new Error().stack.split('\\n')[2] || '').trim().replace(/^at /, '').replace(/ .*/, ''); if (COS.includes(f)) { nCos++; return cos(); } gN++; return R0(); };" : ''}
      var nKill = 0, id0 = G.nextId; ${what === 'B' ? 'kill(pb, null);' : what === 'B2' ? "{ const g0 = gN; kill(pb, null); nKill = gN - g0; for (const e of G.entities) if (e.kind === 'unit' && e.id >= id0) e.alive = false; G.entities = G.entities.filter((e) => e.alive); }" : what === 'A2' ? `for (let i = 0; i < ${burn}; i++) R0();` : ''}
      var know = [], fxs = [], snaps = [];
      for (let k = 0; k < 12 * 30; k++) { update(1 / 30); if (k % 3 === 0) { NetCore.snapshots([Q], (P, x) => snaps.push(JSON.stringify(x))); }
        know.push(JSON.stringify([!!G.mem[G.teams[0].ally][pb.id], knownStructures(0).map((b) => b.id).sort(), tank.target ? tank.target.id : null, tank.order.type, tank.order.target ? tank.order.target.id : null, Object.keys(G.mem[G.teams[0].ally]).length]));
        fxs.push(G.effects.length); }
      Math.random = R0; var pos = [tank.x, tank.y]; NetCore.hosting = false; 0`);
    return run;
  };
  const cmp = (X, Y) => { const a = J(X, 'snaps'), b = J(Y, 'snaps'); const i = a.findIndex((x, k) => x !== b[k]); let why = ''; if (i >= 0) { const x = JSON.parse(a[i]), y = JSON.parse(b[i]); why = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => k + ' ' + String(JSON.stringify(x[k])).slice(0, 160) + ' / ' + String(JSON.stringify(y[k])).slice(0, 160)).join(' | '); } return { i, n: a.length, why, bytesA: a.join('').length, bytesB: b.join('').length }; };
  const A = scene('A', 'shared'), B = scene('B', 'shared');
  ok(J(B, '!inSight && sweepsLeft === 0'), `the Pillbox is out of side 0's sight when it falls (in sight ${J(B, 'inSight')}, glimpses left ${J(B, 'sweepsLeft')})`);
  const ka = J(A, 'know'), kb = J(B, 'know'), kd = ka.findIndex((x, i) => x !== kb[i]);
  ok(kd < 0, `camouflage, the 12 s after (${ka.length} ticks): side 0's memory, the structures it knows, a hunting tank's targets and orders identical every tick (first difference ${kd < 0 ? 'none' : (kd / 30).toFixed(2) + ' s: ' + ka[kd] + ' / ' + kb[kd]})`);
  const sh = cmp(A, B);
  console.log(`     one shared random stream (the game as it is): guest snapshots ${sh.i < 0 ? 'identical' : 'first differ at ' + (sh.i * 0.1).toFixed(1) + ' s: ' + sh.why}; the hunting tank ends at ${J(A, 'pos').map((v) => v.toFixed(1))} / ${J(B, 'pos').map((v) => v.toFixed(1))}; effects in the world differ from ${(J(A, 'fxs').findIndex((x, i) => x !== J(B, 'fxs')[i]) / 30).toFixed(2)} s (drawn for nobody)`);
  const As = scene('A', 'split'), Bs = scene('B', 'split'), B2 = scene('B2', 'split'), A2 = scene('A2', 'split', J(B2, 'nKill'));
  const sp = cmp(As, Bs), sp2 = cmp(A2, B2);
  console.log(`     cosmetic draws on their own stream: A / B ${sp.i < 0 ? 'identical' : 'first differ at ' + (sp.i * 0.1).toFixed(1) + ' s: ' + sp.why}; ${J(Bs, 'nCos')} cosmetic draws in B`);
  ok(sp2.i < 0, `with the cosmetic draws on their own stream, side 0's guest snapshots in B2 (the Pillbox destroyed out of sight, its ${J(B2, 'nKill')} gameplay draws (the survivors' rolls) made and its crew taken away) and A2 (nothing destroyed, the same ${J(B2, 'nKill')} draws made) are byte-identical for 12 s (${sp2.n} snapshots, ${sp2.bytesB} bytes${sp2.i < 0 ? '' : '; first difference ' + sp2.why})`);
  ok(J(A, 'pb.alive') && !J(B, 'pb.alive'), `positive control: it really differs (${J(A, 'pb.alive')} / ${J(B, 'pb.alive')})`);
  CAMO = { shared: sh, split: sp, split2: sp2 };
}
var CAMO;

console.log('== 7 the placing preview judges by what the side knows ==');
{
  const run = load(53);
  run(`var spot = null; for (let r = 4; r < 9 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let i = -r; i <= r; i++) { const x = cy0.cx + i, y = cy0.cy + j; if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[0], 'power', x, y, 0) && !liveSight(0)[idx(x, y)] && !liveSight(0)[idx(x + 1, y + 1)]) { spot = [x, y]; break; } }
    var res = { spot: !!spot };
    if (spot) {
      var foe = mk('rifle', 1, (spot[0] + 1) * CELL, (spot[1] + 1) * CELL); foe.order.hold = true; refresh();
      res.hidden = !liveSight(0)[cellOfPos(foe.x, foe.y)];
      res.preview = canPlace(G.teams[0], 'power', spot[0], spot[1], 0, true); res.truth = canPlace(G.teams[0], 'power', spot[0], spot[1], 0);
      G.teams[0].queues.structure = { type: 'power', ready: true, prog: 1, spent: 0 }; res.placed = placeStructure(G.teams[0], 'power', spot[0], spot[1]);
      var eye = mk('rifle', 0, foe.x + CELL * 2, foe.y); refresh(); res.seenPreview = canPlace(G.teams[0], 'power', spot[0], spot[1], 0, true);
    } 0`);
  const r = J(run, 'res');
  ok(r.spot && r.hidden && r.preview === true && r.truth === false && r.placed === false, `an enemy soldier out of sight inside the build zone: the preview does not turn red (${r.preview}; the true check ${r.truth}), and placing there fails (${r.placed}: 'Cannot build there')`);
  ok(r.seenPreview === false, `positive control: once in sight it turns the preview red (${r.seenPreview})`);
}

if (JOUT) fs.writeFileSync(JOUT, JSON.stringify({ routes: RESULTS, camo: CAMO }, null, 1));
console.log('results: ' + JSON.stringify(RESULTS.map((r) => [r.name, r.sawT, r.firstDiffT, r.B, r.C])));
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
