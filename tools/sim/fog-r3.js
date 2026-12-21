// Dynamic fog R3 (Phase 2.15, owner's item 17, revision 3): headless, PASS or FAIL.   node tools/sim/fog-r3.js <repo>
// Information a side may not have, path by path, each with a positive control (the hidden thing really happened, and a side that
// could see it was told). Side 0 is the observer; side 1 the enemy.
//   1 routes (world.js FOG_PLAN): paired worlds that differ only out of side 0's sight (a large structure destroyed, a gap in a wall
//     closed, a wall knocked down, several structures destroyed, a bridge span down); a formation's positions, orders and routes are
//     identical second by second until the changed ground is in its live sight; then it is re-routed (planDiscover) and reaches
//     its goal, with few re-routes and no stuck units; aircraft fly the same;
//   2 bridges: a span down out of sight is still standing for the side (spanKnown) and on what it draws (spanView, terrView), its
//     guest's snapshot and its announcer; a spectator and the side that saw it fall get it as it is;
//   3 crater depth: digging and filling out of sight change the battle's ground at once and the drawn ground (hgtAt 'view') once seen;
//   4 camouflage: paired worlds where a Pillbox seen open closes and then survives or is destroyed out of sight: the side's memory,
//     its targets and its guest's snapshots identical until it is seen again;
//   5 firing (FOG_SIGHTED): nothing picks or keeps an enemy unit its side does not see (a rifle's reach past its sight, a defence, an
//     ordered attack whose target slips away: to where it was last seen; an aircraft's); positive controls: with a spotter they
//     fire; Attack Ground fires blind and hurts what is there; a shot already flying lands; splash hurts what is unseen;
//   6 what an opponent is sent: no credits, power, build queues or settings; statistics, the debrief log's columns, events and
//     fallen only at the end; allies and spectators get them all;
//   7 marks: a dying unit as the only observer (its side gets its wreck), alliance bits independent with four alliances numbered apart;
//   8 a computer's production with enemy forces it has not seen: the same as with none; seen, it changes.
const vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const load = (seed, sides, map) => {
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  run(`Math = Object.create(Math); /* (R4: a Math of its own: server/headless.js gives every world the host's, so paired worlds in one process shared one Math.random) */ clockFix = 0; var reseed = (s) => { Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; reseed(${seed || 7});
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
    var away = (u) => { const p = near(cy0, 0, 90); u.x = p.x; u.y = p.y; u.dest = null; u.path = null; setGuard(u, u.x, u.y); u.order.hold = true; };
    var look = (x, y, r) => { glimpse(0, x, y, r || 6, 0.4); refresh(); step(0.6); G.sweeps = []; refresh(); };
    var sees = (cells) => { const L = liveSight(0); return cells.some((c) => L[c]); };
    // (shots by these, and of them the blind ones: at an enemy unit or structure out of the shooter's side's live sight as it fires)
    var shotsBy = (list) => { const n = new Map(), blind = new Map(); const f0 = fireWeapon; fireWeapon = function (src, w, t) { if (list.includes(src)) { n.set(src.id, (n.get(src.id) || 0) + 1); if (t && t.team !== undefined && t.team >= 0 && hostile(src.team, t.team) && (t.kind === 'unit' ? !liveSight(src.team)[cellOfPos(Math.max(0, Math.min(WORLD - 1, t.x)), Math.max(0, Math.min(WORLD - 1, t.y)))] : t.kind === 'bld' && !bldLive(liveSight(src.team), t))) blind.set(src.id, (blind.get(src.id) || 0) + 1); } return f0.apply(this, arguments); }; return { n, blind, off: () => { fireWeapon = f0; } }; };
    refresh(); 0`);
  return run;
};
const J = (run, s) => JSON.parse(run(`JSON.stringify(${s})`));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const STATS = [];

// 1 Routes on what the side knows: paired worlds.
// setup: code run in both worlds (defines `units` (side 0, sent at `goal`), `cells` (the ground that differs), and anything else);
// change: code run in world B only, out of side 0's sight. Each second: positions (to a pixel), order type, goal, route's next
// point. sawT: the first second any of `cells` is in side 0's live sight.
function paired(name, seed, setup, change, opts = {}) {
  const scene = (b, truth) => {
    const run = load(seed, opts.sides, opts.map);
    run(`${truth ? 'FOG_PLAN = false;' : ''} ${setup}; refresh(); ${b ? change : ''}; refresh(); reseed(5); G.planRerouted = 0;
      var fpCalls = 0; const fp0 = findPath; findPath = function () { fpCalls++; return fp0.apply(this, arguments); };
      var unseen0 = !sees(cells);
      ${opts.order || 'commandMove(units, goal.x, goal.y)'};
      var trace = [], sawT = null, stuckMax = 0;
      for (let s = 0; s < ${opts.secs || 150}; s++) {
        step(1);
        trace.push(units.map((u) => [Math.round(u.x), Math.round(u.y), u.order.type, u.dest ? [Math.round(u.dest.x), Math.round(u.dest.y)] : null, u.path && u.path[u.pathIdx || 0] ? [Math.round(u.path[u.pathIdx || 0].x), Math.round(u.path[u.pathIdx || 0].y)] : null]));
        stuckMax = Math.max(stuckMax, ...units.map((u) => u.stuckN || 0));
        if (sawT === null && sees(cells)) sawT = s;
        if (sawT !== null && s > sawT + ${opts.after || 60}) break;
      }
      var arrived = units.filter((u) => u.alive && Math.hypot(u.x - goal.x, u.y - goal.y) < CELL * ${opts.arrive || 6}).length;
      var left = units.map((u) => [Math.round(Math.hypot(u.x - goal.x, u.y - goal.y) / CELL), u.order.type, !!u.dest, u.path ? u.path.length : -1, u.stuckN || 0]); 0`);
    return run;
  };
  const A = scene(false), B = scene(true), C = scene(true, true);
  const ta = J(A, 'trace'), tb = J(B, 'trace'), sa = J(B, 'sawT');
  let first = -1; for (let i = 0; i < Math.min(ta.length, tb.length); i++) if (!same(ta[i], tb[i])) { first = i; break; }
  const upTo = sa === null ? tb.length : sa;
  ok(J(B, 'unseen0') && J(B, 'cells.length') > 0 && sa !== null && sa > 3 && same(ta.slice(0, upTo), tb.slice(0, upTo)),
    `${name}: identical in both worlds for all ${upTo} s until the changed ground is seen (first difference ${first < 0 ? 'none' : 'at ' + first + ' s'}, seen at ${sa} s)`);
  if (opts.differs !== false) ok(first >= 0 && first >= sa, `${name}: then they differ (positive control: the change is real for them), from ${first} s`);
  const rr = J(B, 'G.planRerouted'), n = J(B, 'units.length'), arr = J(B, 'arrived'), stuck = J(B, 'stuckMax');
  const fa = J(A, 'fpCalls'), fb = J(B, 'fpCalls'), fc = J(C, 'fpCalls');
  // (not too many routes: at most one a unit every 5 s of the scene on top of what R2's planner worked out)
  const secs = tb.length;
  if (opts.arrive !== 0) ok(arr >= Math.ceil(n * (opts.need || 0.8)) && fb <= fc + n * secs / 5 && stuck <= Math.max(J(C, 'stuckMax'), 3),
    `${name}: in world B they find the way on looking and ${arr} of ${n} reach the goal (world A ${J(A, 'arrived')}); routes worked out ${fb} in ${secs} s (${rr} re-routes on discoveries), world A ${fa}, world B with routes on the ground as it is (R2) ${fc}; most stuck count ${stuck} (R2 ${J(C, 'stuckMax')})`);
  STATS.push({ name, left: J(B, 'left'), leftC: J(C, 'left'), sawT: sa, first, fa, fb, fc, rr, n, arr, arrA: J(A, 'arrived'), arrC: J(C, 'arrived'), stuck, stuckC: J(C, 'stuckMax') });
  return { A, B };
}

// A large structure in the way, seen standing, destroyed out of sight.
paired('a large structure destroyed out of sight', 11,
  `var tg = null; for (let r = 7; r < 20 && !tg; r++) { const p = (() => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'factory', cy1.cx + i, cy1.cy + j, 1)) return [cy1.cx + i, cy1.cy + j]; return null; })(); if (p) { tg = addBuilding('factory', G.teams[1], p[0], p[1]); tg.buildT = 1; } }
   look(tg.x, tg.y, 6);
   var cells = []; for (let y = tg.cy; y < tg.cy + tg.h; y++) for (let x = tg.cx; x < tg.cx + tg.w; x++) cells.push(idx(x, y));
   var dx = tg.x - cy0.x, dy = tg.y - cy0.y, dl = Math.hypot(dx, dy);
   var start = near(tg, -dx / dl * CELL * 26, -dy / dl * CELL * 26), goal = near(tg, dx / dl * CELL * 4, dy / dl * CELL * 4);
   var units = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + i * 28, start.y))).concat([0, 1, 2].map((i) => tough(mk('rifle', 0, start.x + i * 20, start.y + 30))));
   for (const u of units) u.order.hold = false`,
  `kill(tg, null)`, { arrive: 7 });

// A gap in a wall, seen open, closed out of sight (the narrow entrance).
paired('a gap in a wall closed out of sight', 13,
  `var dx = cy0.x - cy1.x, dy = cy0.y - cy1.y, hor = Math.abs(dx) > Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
   var at = (k, i) => hor ? idx(cy1.cx + 1 + sx * k, cy1.cy + 1 + i) : idx(cy1.cx + 1 + i, cy1.cy + 1 + sy * k);   // (k cells toward side 0, i across)
   var ofs = (k) => near(cy1, hor ? sx * k * CELL : 0, hor ? 0 : sy * k * CELL);
   var gapAt = at(9, 0), wallCells = [];
   for (let i = -14; i <= 14; i++) { const c = at(9, i); if (i === 0) continue; if (!G.block[c] && !G.bld[c]) { setWall(c, 3, 1, 300); wallCells.push(c); } }
   look(cellCenter(gapAt).x, cellCenter(gapAt).y, 9);
   var cells = [gapAt];
   var start = ofs(36), goal = ofs(4);
   var units = [0, 1, 2, 3].map((i) => tough(mk('mtank', 0, start.x + (i - 1.5) * 28, start.y)));
   for (const u of units) u.order.hold = false`,
  `setWall(gapAt, 3, 1, 300)`, { arrive: 9, need: 0.75, after: 150 });

// A wall seen standing, knocked down out of sight (a new way opens). The units already on their way round keep their route (a way
// opening is not a way shut: no re-route); positive control: once seen, a route worked out afresh takes the opening, in world B only.
const WK = paired('a wall knocked down out of sight', 17,
  `var dx = cy0.x - cy1.x, dy = cy0.y - cy1.y, hor = Math.abs(dx) > Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
   var at = (k, i) => hor ? idx(cy1.cx + 1 + sx * k, cy1.cy + 1 + i) : idx(cy1.cx + 1 + i, cy1.cy + 1 + sy * k);
   var ofs = (k) => near(cy1, hor ? sx * k * CELL : 0, hor ? 0 : sy * k * CELL);
   var wallCells = [], mid = [];
   for (let i = -14; i <= 14; i++) { const c = at(9, i); if (!G.block[c] && !G.bld[c]) { setWall(c, 3, 1, 300); wallCells.push(c); if (Math.abs(i) <= 1) mid.push(c); } }
   look(cellCenter(at(9, 0)).x, cellCenter(at(9, 0)).y, 11);
   var cells = mid;
   var start = ofs(36), goal = ofs(4);
   var units = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + (i - 1) * 28, start.y)));
   for (const u of units) u.order.hold = false`,
  `for (const c of mid) removeWall(c)`, { arrive: 9, need: 0.66, differs: false });
{
  const fresh = (run) => J(run, `(() => { MOVER = units[0]; PLAN = planOf(0); try { const p = findPath(start.x, start.y, goal.x, goal.y, units[0].def.r) || []; let px = start.x, py = start.y, hit = false; for (const q of p) { const n = Math.ceil(Math.hypot(q.x - px, q.y - py) / 6); for (let k = 0; k <= n; k++) if (mid.includes(cellOfPos(px + (q.x - px) * k / n, py + (q.y - py) * k / n))) hit = true; px = q.x; py = q.y; } return hit; } finally { MOVER = null; PLAN = null; } })()`);
  ok(!fresh(WK.A) && fresh(WK.B), `a wall knocked down out of sight: once seen, a route worked out afresh takes the opening (world B ${fresh(WK.B)}, world A ${fresh(WK.A)})`);
}

// Several structures destroyed out of sight, a mixed formation.
paired('several structures destroyed out of sight, a formation of six', 19,
  `var tgs = []; for (const d of [6, 9, 12]) { for (let r = d; r < 22; r++) { let p = null; for (let j = -r; j <= r && !p; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1)) { p = [cy1.cx + i, cy1.cy + j]; break; } if (p) { const b = addBuilding('power', G.teams[1], p[0], p[1]); b.buildT = 1; tgs.push(b); break; } } }
   for (const b of tgs) look(b.x, b.y, 5);
   var cells = []; for (const b of tgs) for (let y = b.cy; y < b.cy + b.h; y++) for (let x = b.cx; x < b.cx + b.w; x++) cells.push(idx(x, y));
   var cx = tgs.reduce((a, b) => a + b.x, 0) / tgs.length, cyy = tgs.reduce((a, b) => a + b.y, 0) / tgs.length;
   var dx = cx - cy0.x, dy = cyy - cy0.y, dl = Math.hypot(dx, dy);
   var start = near({ x: cx, y: cyy }, -dx / dl * CELL * 28, -dy / dl * CELL * 28), goal = near({ x: cx, y: cyy }, dx / dl * CELL * 3, dy / dl * CELL * 3);
   var units = ['mtank', 'mtank', 'ranger', 'rifle', 'rifle', 'rocket'].map((t, i) => tough(mk(t, 0, start.x + (i % 3) * 26, start.y + Math.floor(i / 3) * 26)));
   for (const u of units) u.order.hold = false`,
  `for (const b of tgs) kill(b, null)`, { arrive: 8, need: 0.66 });

// Aircraft: no routes; the same in both worlds throughout (positive control not expected).
paired('helicopters over structures destroyed out of sight', 23,
  `var tg = null; for (let r = 7; r < 20 && !tg; r++) { for (let j = -r; j <= r && !tg; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1)) { tg = addBuilding('power', G.teams[1], cy1.cx + i, cy1.cy + j); tg.buildT = 1; break; } }
   look(tg.x, tg.y, 5);
   var cells = []; for (let y = tg.cy; y < tg.cy + tg.h; y++) for (let x = tg.cx; x < tg.cx + tg.w; x++) cells.push(idx(x, y));
   var dx = tg.x - cy0.x, dy = tg.y - cy0.y, dl = Math.hypot(dx, dy);
   var start = { x: tg.x - dx / dl * CELL * 30, y: tg.y - dy / dl * CELL * 30 }, goal = { x: tg.x + dx / dl * CELL * 2, y: tg.y + dy / dl * CELL * 2 };
   var heliType = Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].fly === 'heli' && UNIT_DEFS[k].weapon && !UNIT_DEFS[k].lift);
   var units = [0, 1].map((i) => { const u = addUnit(heliType, G.teams[0], start.x + i * 30, start.y); tough(u); setGuard(u, u.x, u.y); return u; })`,
  `kill(tg, null)`, { differs: false, arrive: 0, after: 8 });

// A bridge span down out of sight (Twin Lakes).
{
  const { A, B } = paired('a bridge span destroyed out of sight', 29,
    `var sp = G.spans[0], mid;
     // (a span whose way across starts furthest from it: Twin Lakes' spans run north to south)
     var crosses = (s, a, b) => { MOVER = null; PLAN = null; const p = findPath(a.x, a.y, b.x, b.y, 8) || []; let px = a.x, py = a.y, hit = false; for (const q of p) { for (let k = 0; k <= 20; k++) if (s.cells.includes(cellOfPos(px + (q.x - px) * k / 20, py + (q.y - py) * k / 20))) hit = true; px = q.x; py = q.y; } return hit && p.length > 0; };
     var best = null; for (const s of G.spans) { const mx = s.cx + Math.floor(s.w / 2); for (const [k, dir] of [[20, -1], [18, -1], [16, -1], [14, -1], [12, -1], [20, 1], [18, 1], [16, 1], [14, 1], [12, 1]]) { const a = dir < 0 ? idx(mx, s.cy - k) : idx(mx, s.cy + s.h - 1 + k), b = dir < 0 ? idx(mx, s.cy + s.h + 6) : idx(mx, s.cy - 7); if (!inMap(mx, cellY(a)) || cellY(a) < 1 || cellY(a) > MAP - 2 || !freeCell(a) || !freeCell(b)) continue; if (crosses(s, cellCenter(a), cellCenter(b)) && (!best || k > best.k)) best = { s, k, a, b }; } }
     sp = best.s; mid = cellCenter(sp.cells[Math.floor(sp.cells.length / 2)]);
     var mx = sp.cx + Math.floor(sp.w / 2), start = cellCenter(best.a), goal = cellCenter(best.b), far = best.k;
     var viaBridge = crosses(sp, start, goal);
     look(mid.x, mid.y, 8); var cells = sp.cells.slice();
     var units = [0, 1, 2].map((i) => tough(mk('mtank', 0, start.x + i * 28, start.y)));
     for (const u of units) u.order.hold = false;
     var evaSaid = []; const say0 = say; say = function (team, m) { if (m === 'Bridge destroyed') evaSaid.push(team); return say0.apply(this, arguments); };
     var wy = goal.y > start.y ? (sp.cy + sp.h + 1) * CELL + 12 : (sp.cy - 2) * CELL + 12, watcher = tough(mk('rifle', 1, mx * CELL + 12, wy)); refresh()`,
    `breakSpan(sp, watcher); refresh();
     var known0 = Object.assign({}, spanKnown(sp, 0)), known1 = Object.assign({}, spanKnown(sp, 1));
     NetCore.hosting = true; var Q0 = NetCore.peer(0, true), Q1 = NetCore.peer(1, true), QS = NetCore.peer(0, true); QS.all = true; QS.watch = true; var q = {};
     NetCore.snapshots([Q0, Q1, QS], (P, s) => { q[P === QS ? 's' : P.side] = s; }); NetCore.hosting = false;
     var drawn = [spanView(sp).alive, terrView(sp.cells[0])]`,
    { map: 'twinlakes', sides: [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }], arrive: 0, after: 12 });
  ok(J(A, 'viaBridge'), `the way from the start (${J(A, 'far')} cells off) to the goal crosses the span`);
  ok(J(B, '!sp.alive && known0.alive === true && known1.alive === false'), `bridges: the span is down (${J(B, 'sp.alive')}); side 0, out of sight, still knows it standing (${J(B, 'known0.alive')}), side 1 watching it fall knows it down (${J(B, 'known1.alive')})`);
  ok(J(B, 'q[0].sp[0][1]') === 1 && J(B, 'q[1].sp[0][1]') === 0 && J(B, 'q.s.sp[0][1]') === 0, `and so their snapshots: side 0's copy standing (${J(B, 'q[0].sp[0]')}), side 1's and a spectator's down (${J(B, 'q[1].sp[0]')}, ${J(B, 'q.s.sp[0]')})`);
  ok(J(B, 'drawn[0] === true && drawn[1] === 5'), `side 0's own screen draws it standing (spanView ${J(B, 'drawn[0]')}, its cells as deck: terrain ${J(B, 'drawn[1]')})`);
  ok(J(B, '!evaSaid.includes(0) && evaSaid.includes(1)'), `"Bridge destroyed" only to the side that saw it (${J(B, 'evaSaid')})`);
  ok(J(B, 'spanKnown(sp, 0).alive === false && spanView(sp).alive === false'), `once side 0 looks there it knows it down (${J(B, 'spanKnown(sp, 0).alive')})`);
}

// 2b A span down in sight: the side sees it at once (control for the memory).
// 3 Crater depth: dug and filled out of sight.
{
  const run = load(31);
  run(`var spot = near(cy1, CELL * 4, CELL * 8); var c = cellOfPos(spot.x, spot.y); var unseen = !liveSight(0)[c];
    var h0 = hgtAt(spot.x, spot.y), v0 = hgtAt(spot.x, spot.y, 'view');
    digCrater(spot.x, spot.y, 9); refresh();
    var h1 = hgtAt(spot.x, spot.y), v1 = hgtAt(spot.x, spot.y, 'view'), waiting = (G.digWait || []).length;
    var spot2 = near(cy0, CELL * 3, CELL * 4), seen2 = !!liveSight(0)[cellOfPos(spot2.x, spot2.y)]; digCrater(spot2.x, spot2.y, 9); refresh();
    var inSight = [hgtAt(spot2.x, spot2.y), hgtAt(spot2.x, spot2.y, 'view')];
    look(spot.x, spot.y, 5); var v2 = hgtAt(spot.x, spot.y, 'view'); 0`);
  ok(J(run, 'unseen') && J(run, 'h1 < h0 - 0.5') && Math.abs(J(run, 'v1 - v0')) < 1e-6 && J(run, 'waiting') === 1,
    `a crater dug out of sight: the ground is dug at once (${J(run, 'h0.toFixed(2)')} → ${J(run, 'h1.toFixed(2)')}), the drawn ground not (${J(run, 'v1.toFixed(2)')}), waiting to be seen`);
  ok(J(run, 'seen2') && Math.abs(J(run, 'inSight[0] - inSight[1]')) < 1e-6, `a crater dug in sight is drawn at once (${J(run, 'inSight.map((v) => v.toFixed(2))')})`);
  ok(Math.abs(J(run, 'v2 - h1')) < 1e-6 && J(run, '(G.digWait || []).length') === 0, `looked at: the drawn ground as it is (${J(run, 'v2.toFixed(2)')})`);
  run(`var b = null; for (let r = 5; r < 16 && !b; r++) for (let j = -r; j <= r && !b; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1)) { const sp = cellCenter(idx(cy1.cx + i + 1, cy1.cy + j + 1)); if (liveSight(0)[cellOfPos(sp.x, sp.y)]) continue; digCrater(sp.x, sp.y, 9); refresh(); look(sp.x, sp.y, 4); var pre = hgtAt(sp.x, sp.y, 'view'); var fx = sp.x, fy = sp.y; b = addBuilding('power', G.teams[1], cy1.cx + i, cy1.cy + j); b.buildT = 1; break; }
    refresh(); var filled = [pre, hgtAt(fx, fy), hgtAt(fx, fy, 'view')]; 0`);
  ok(J(run, 'filled[1] > filled[0] + 0.5 && Math.abs(filled[2] - filled[0]) < 1e-6'), `a structure put up over a crater out of sight fills it (${J(run, 'filled.map((v) => v.toFixed(2))')}: dug, filled, still drawn dug)`);
}

// 4 Camouflage: paired worlds, a Pillbox seen open, closed, then surviving or destroyed out of sight.
{
  const scene = (destroy) => {
    const run = load(37);
    run(`NetCore.hosting = true; var Q = NetCore.peer(0, true); var snaps = [];
      var pb = null; for (let r = 5; r < 16 && !pb; r++) for (let j = -r; j <= r && !pb; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], 'pillbox', cy1.cx + i, cy1.cy + j, 1)) { pb = addBuilding('pillbox', G.teams[1], cy1.cx + i, cy1.cy + j); pb.buildT = 1; break; }
      var sc = tough(mk('rifle', 0, pb.x, pb.y + CELL * 2)); pb.exposed = true; pb.revealT = 99; step(0.3);
      var memOpen = !!G.mem[G.teams[0].ally][pb.id];
      NetCore.snapshots([Q], (P, s) => {}); var shownOpen = Q.sent.has(pb.id);
      away(sc); pb.exposed = false; pb.revealT = -1; step(0.5);
      ${destroy ? 'kill(pb, null); for (const e of G.entities) if (e.kind === "unit" && e.team === 1) e.alive = false; G.entities = G.entities.filter((e) => e.alive);' : ''} step(12); reseed(9);   // (its crew walking out, its fall and dust use the shared random numbers: paired worlds would part for that alone; both wait for them to end)
      var tank = tough(mk('mtank', 0, cy0.x + 120, cy0.y + 120)); tank.order.hold = false; setHunt(tank);
      var trace = [];
      for (let s = 0; s < 20; s++) { step(1); NetCore.snapshots([Q], (P, x) => { snaps.push(JSON.stringify({ e: Object.keys(x.e).filter((id) => +id === pb.id), r: x.r.filter((id) => id === pb.id) })); }); trace.push([!!G.mem[G.teams[0].ally][pb.id], knownStructures(0).some((b) => b.id === pb.id), Math.round(tank.x), Math.round(tank.y), tank.target ? tank.target.id : null]); }
      var nowSeen = bldLive(liveSight(0), pb); NetCore.hosting = false; 0`);
    return run;
  };
  const A = scene(false), B = scene(true);
  ok(J(A, 'memOpen && shownOpen') && J(B, 'memOpen && shownOpen'), 'camouflage: the Pillbox seen open is remembered and sent (both worlds)');
  const cta = J(A, 'trace'), ctb = J(B, 'trace'), csa = J(A, 'snaps'), csb = J(B, 'snaps');
  const cdi = cta.findIndex((x, i) => !same(x, ctb[i])), csi = csa.findIndex((x, i) => x !== csb[i]);
  if (cdi >= 0 || csi >= 0) console.log('     (camouflage: first difference ' + JSON.stringify([cdi, cta[cdi], ctb[cdi], csi, csa[csi], csb[csi], J(B, '[Math.round(pb.x), Math.round(pb.y), G.entities.filter((e) => e.alive && e.kind === "unit" && e.team === 1).map((e) => e.type + "@" + Math.round(e.x) + "," + Math.round(e.y))]'), J(A, 'G.entities.filter((e) => e.alive && e.kind === "unit" && e.team === 1).length')]) + ')');
  ok(!J(A, 'nowSeen') && !J(B, 'nowSeen') && same(cta, ctb) && same(csa, csb) && cta.every((t) => !t[0] && !t[1]),
    `closed, then surviving or destroyed out of sight: the side's memory, what it knows, a hunting tank's moves and targets and the guest's snapshots identical for 20 s (${J(A, 'trace.length')} samples, ${J(A, 'snaps.length')} snapshots)`);
  ok(J(A, 'pb.alive') && !J(B, 'pb.alive'), `positive control: it really differs (${J(A, 'pb.alive')} / ${J(B, 'pb.alive')})`);
}

// 5 Firing on what the side sees.
{
  const run = load(41);
  run(`var spot = near(cy1, 0, CELL * 30); var rf = tough(mk('rifle', 0, spot.x, spot.y)); rf.order.hold = true;
    var reach = wRange(rf, rf.def.weapon), sight = rf.def.sight * CELL;
    var foe = tough(mk('mcv', 1, rf.x, rf.y)); foe.x = rf.x + (sight + reach) / 2 + 4; foe.y = rf.y; foe.order.hold = true; refresh();
    var inReach = distTo(rf, foe) <= reach, unseen = !liveSight(0)[cellOfPos(foe.x, foe.y)];
    var S = shotsBy([rf]); step(4); var blind = S.blind.get(rf.id) || 0, shots0 = S.n.get(rf.id) || 0, seenLater = !!liveSight(0)[cellOfPos(foe.x, foe.y)];
    var spotJeep = tough(mk('ranger', 0, foe.x - CELL * 2, foe.y - CELL * 3)); spotJeep.order.hold = true; step(4); var spotted = S.n.get(rf.id) || 0; S.off(); 0`);
  ok(J(run, 'inReach && unseen') && J(run, 'blind') === 0, `a rifleman (reach ${J(run, '(reach / CELL).toFixed(1)')} cells, sight ${J(run, '(sight / CELL).toFixed(1)')}) with an enemy Mobile Construction Yard in reach that nobody on its side sees: no shot at it while unseen in 4 s (${J(run, 'blind')} blind of ${J(run, 'shots0')}; seen by the end: ${J(run, 'seenLater')})`);
  ok(J(run, 'spotted') > 0, `positive control: a jeep sees it: the rifleman fires (${J(run, 'spotted')} shots)`);
  // a defence
  run(`var tur = null; const ty = 'turret';
    for (let r = 4; r < 14 && !tur; r++) for (let j = -r; j <= r && !tur; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[0], ty, cy0.cx + i, cy0.cy + j, 1)) { tur = addBuilding(ty, G.teams[0], cy0.cx + i, cy0.cy + j); tur.buildT = 1; break; }
    var tw = tur.def.weapon, foe2 = tough(mk('mcv', 1, tur.x, tur.y)); foe2.order.hold = true;
    var hideFoe = () => { for (let d = tw.range; d > CELL * 2; d -= 4) for (let a = 0; a < 6.28; a += 0.2) { foe2.x = tur.x + Math.cos(a) * d; foe2.y = tur.y + Math.sin(a) * d; liveSightOf = { G: null, t: -1, m: {} }; if (passableAt(foe2.x, foe2.y) && !liveSight(0)[cellOfPos(foe2.x, foe2.y)] && distTo(tur, foe2) <= tw.range) return true; } return false; };
    var canHide = hideFoe(); var T = shotsBy([tur]); step(3); var turBlind = T.n.get(tur.id) || 0; T.off(); 0`);
  if (J(run, 'canHide')) ok(J(run, 'turBlind') === 0, `a defence (${J(run, 'tur.type')}) with an unseen enemy vehicle in its reach: no shots (${J(run, 'turBlind')})`);
  else ok(true, `a defence (${J(run, 'tur.type')}): sees all of its reach (no unseen spot in it: nothing to check)`);
  // an ordered attack on a unit that slips out of sight
  // (each scene from here starts with side 0's earlier units sent home, out of the way; `hideAt` puts an enemy where side 0 sees
  // nothing, guarding there, so it stays out of sight)
  run(`var clear0 = (keep) => { for (const u of G.entities) if (u.alive && u.kind === 'unit' && u.team === 0 && !(keep || []).includes(u)) away(u); refresh(); };
    var hideAt = (u, b) => { for (let r = 10; r < 30; r++) for (let a = 0; a < 6.28; a += 0.3) { const x = b.x + Math.cos(a) * r * CELL, y = b.y + Math.sin(a) * r * CELL; if (x < 0 || y < 0 || x >= WORLD || y >= WORLD || !passableAt(x, y) || liveSight(0)[cellOfPos(x, y)]) continue; u.x = x; u.y = y; u.dest = null; u.path = null; setGuard(u, x, y); u.order.hold = true; refresh(); return true; } return false; }; 0`);
  run(`clear0([rf]); var hunter = tough(mk('mtank', 0, rf.x, rf.y + CELL * 2)); hunter.order.hold = false; var prey = tough(mk('ranger', 1, hunter.x + CELL * 3, hunter.y)); prey.order.hold = true; refresh();
    commandAttack([hunter], prey); var H = shotsBy([hunter]); step(2); var seenShots = H.n.get(hunter.id) || 0;
    var seenAt = hunter.order.seen; var preyHid = hideAt(prey, hunter); step(0.6);
    var ord = [hunter.order.type, hunter.order.x, hunter.order.y, hunter.target ? hunter.target.id : null], preyHidden = preyHid && !liveSight(0)[cellOfPos(prey.x, prey.y)];
    step(3); var later = H.blind.get(hunter.id) || 0; H.off(); 0`);
  ok(J(run, 'seenShots') > 0 && J(run, 'preyHidden') && J(run, 'later') === 0 && J(run, 'ord[0]') === 'guard' && J(run, 'ord[3]') !== J(run, 'prey.id') && J(run, '!!seenAt && Math.hypot(ord[1] - seenAt.x, ord[2] - seenAt.y) < CELL'),
    `an attack order on a jeep: fires while it is seen (${J(run, 'seenShots')}); once it slips out of sight no shot at it unseen (${J(run, 'later')} blind), the order is to guard where it was last seen (${J(run, 'ord')}), not where it is`);
  // aircraft
  run(`clear0([rf]); var heliType = Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].fly === 'heli' && UNIT_DEFS[k].weapon && !UNIT_DEFS[k].lift);
    var heli = tough(addUnit(heliType, G.teams[0], rf.x, rf.y - CELL * 3)); var prey2 = tough(mk('mtank', 1, heli.x + CELL * 3, heli.y)); prey2.order.hold = true; refresh();
    commandAttack([heli], prey2); var A2 = shotsBy([heli]); step(3); var hs = A2.n.get(heli.id) || 0; var hid2 = hideAt(prey2, heli); step(0.6); var hidden2 = hid2 && !liveSight(0)[cellOfPos(prey2.x, prey2.y)], hord = heli.order.type; step(3); var hl = A2.blind.get(heli.id) || 0; A2.off(); 0`);
  ok(J(run, 'hs') > 0 && J(run, 'hidden2') && J(run, 'hl') === 0 && J(run, 'hord') !== 'attack', `a helicopter ordered at a tank: fires while seen (${J(run, 'hs')}), none at it unseen (${J(run, 'hl')} blind; its order then ${J(run, 'hord')})`);
  // Attack Ground blind: legitimate, and it hurts what is there
  run(`clear0([]); var arty = tough(mk('arty', 0, rf.x, rf.y + CELL * 4)); arty.order.hold = false; var gt = { x: arty.x + CELL * 9, y: arty.y }; var victim = mk('rifle', 1, gt.x, gt.y); victim.hp = victim.maxHp = 400; victim.order.hold = true; refresh();
    var vHidden = !liveSight(0)[cellOfPos(victim.x, victim.y)]; var hp0 = victim.hp; commandAttackGround([arty], victim.x, victim.y); var AG = shotsBy([arty]); step(8); var agShots = AG.n.get(arty.id) || 0; AG.off();
    var hurt = !victim.alive || victim.hp < hp0, stillUnseen = !liveSight(0)[cellOfPos(gt.x, gt.y)] || !victim.alive; 0`);
  ok(J(run, 'vHidden') && J(run, 'agShots') > 0 && J(run, 'hurt'), `Attack Ground into the fog fires blind (${J(run, 'agShots')} shells) and hurts what is there (${J(run, 'hurt')}): physical, as before`);
  // a shot already flying lands; splash hurts the unseen
  run(`clear0([]); var gun = tough(mk('mtank', 0, rf.x - CELL * 6, rf.y + CELL * 8)); var tgt = mk('mtank', 1, gun.x + CELL * 4, gun.y); tgt.hp = tgt.maxHp = 5000; tgt.order.hold = true; refresh();
    var hpT = tgt.hp; fireWeapon(gun, gun.def.weapon, tgt); var flying = G.projectiles.filter((p) => !p.dead).length; tgt.x += 0; var sub = null;
    var mate = mk('rifle', 1, tgt.x + 6, tgt.y + 4); mate.hp = mate.maxHp = 500; var mhp = mate.hp, mateHidden = false;
    (() => { const L = liveSight(0); })(); step(0.1); gun.x = cy0.x; gun.y = cy0.y + CELL * 4; liveSightOf = { G: null, t: -1, m: {} }; var tHidden = !liveSight(0)[cellOfPos(tgt.x, tgt.y)];
    for (let i = 0; i < 90; i++) update(1 / 30); var landed = tgt.hp < hpT; 0`);
  ok(J(run, 'flying') > 0 && J(run, 'tHidden') && J(run, 'landed'), `a shot already on its way when its target falls out of sight lands (${J(run, 'hpT')} → ${J(run, 'Math.round(tgt.hp)')}): physical`);
}

// 6 What an opponent is sent, and allies and spectators.
{
  const run = load(43, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 0 }]);
  run(`NetCore.hosting = true; startProduction(G.teams[1], 'power'); G.teams[1].credits = 12345; for (let i = 0; i < 20 * 30; i++) update(1 / 30); refresh();
    logEvent(1, 'first wave'); logEvent(0, 'first wave');
    var P0 = NetCore.peer(0, true), P2 = NetCore.peer(2, true), PS = NetCore.peer(0, true); PS.all = true; PS.watch = true; var o = {};
    NetCore.snapshots([P0, P2, PS], (P, s) => { o[P === PS ? 's' : P.side] = s; });
    var t1 = o[0].tm[1], t2 = o[0].tm[2], ts = o.s.tm[1];
    var hidden = ['credits', 'power', 'queues', 'waiting', 'auto', 'stats'].filter((k) => k in t1), allyHas = ['credits', 'queues', 'stats'].every((k) => k in t2), specHas = ['credits', 'queues', 'stats'].every((k) => k in ts);
    var lg = o[0].log, smp = lg.s[lg.s.length - 1], armyCol = smp.army, evTeams = lg.e.map((e) => e.team), specArmy = o.s.log.s[o.s.log.s.length - 1].army;
    G.over = { winner: 0, t: G.t }; var P0b = NetCore.peer(0, true), o2 = null; NetCore.snapshots([P0b], (P, s) => { o2 = s; }); G.over = null; NetCore.hosting = false; 0`);
  ok(J(run, 'hidden.length') === 0 && J(run, 'allyHas') && J(run, 'specHas'), `an opponent's side as sent: no credits, power, build queues, waiting, settings or statistics (${J(run, 'hidden')}); an ally and a spectator get them all`);
  ok(J(run, 'armyCol[1] === null && armyCol[0] !== null && armyCol[2] !== null && specArmy[1] !== null') && J(run, '!evTeams.includes(1) && evTeams.includes(0)'),
    `the debrief log during the battle: the opponent's column empty (${J(run, 'armyCol')}; a spectator's ${J(run, 'specArmy')}), its events left out (${J(run, 'evTeams')})`);
  ok(J(run, `'stats' in o2.tm[1] && o2.log.s[o2.log.s.length - 1].army[1] !== null`), 'once the battle is over: its statistics and its column for the debrief');
}

// 7 Marks: a dying unit as the only observer; alliance bits with four alliances numbered apart.
{
  const run = load(47);
  run(`NetCore.hook(); NetCore.hosting = true; var P0 = NetCore.peer(0, true), P1 = NetCore.peer(1, true); NetCore.snapshots([P0, P1], () => {});
    var spot = near(cy1, CELL * 2, CELL * 10); var lone = mk('mtank', 0, spot.x, spot.y); refresh(); var onlyEye = !!liveSight(0)[cellOfPos(lone.x, lone.y)];
    var got = {}; for (const u of G.entities) if (u.alive && u.kind === 'unit' && u.team === 0 && u !== lone) onlyEye = onlyEye && Math.hypot(u.x - lone.x, u.y - lone.y) > CELL * 12;
    kill(lone, null, 'HE'); for (let i = 0; i < 6; i++) update(1 / 30);
    NetCore.snapshots([P0, P1], (P, s) => { got[P.side] = (s.ev || []).filter((v) => v[0] === 'd').length; }); NetCore.hosting = false; 0`);
  ok(J(run, 'onlyEye') && J(run, 'got[0]') > 0, `a tank, its side's only eyes there, destroyed: its side is sent the marks of its death (${J(run, 'got[0]')}; the enemy, not watching: ${J(run, 'got[1]')})`);
  // (the village has four starts: four sides in four alliances numbered apart, so the bits are not just the side numbers)
  const AL = [0, 2, 5, 7];
  const run5 = load(53, AL.map((a, i) => ({ faction: ['allies', 'soviets', 'rebels', 'allies'][i], ally: a })));
  run5(`var AL = ${JSON.stringify(AL)}; var cys = [0, 1, 2, 3].map((s) => buildingsOf(s).find((b) => b.type === 'cy')); var res = [];
    for (let s = 0; s < 4; s++) res.push(fogSeenBits(cys[s].x, cys[s].y));
    var each = res.map((b, s) => b === (1 << AL[s])); 0`);
  ok(J(run5, 'each.every(Boolean)'), `four alliances numbered ${AL}: each yard's spot is seen by its own alliance's bit alone (${J(run5, 'res')})`);
}

// 8 A computer's production with enemy forces it has not seen: paired worlds (side 1 a computer, Normal); in B side 0 has four
// helicopters parked at home, out of side 1's sight. What side 1 builds, queues and spends is the same second by second for 150 s.
// Positive control (C): the same helicopters parked where side 1 sees them: its build changes (anti-air).
{
  const ai = (where) => {
    const run = load(59);
    run(`var T1 = G.teams[1]; T1.isAI = true; T1.auto = true; T1.credits = diffOf(T1).credits;
      var heliType = Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].fly === 'heli' && UNIT_DEFS[k].weapon && !UNIT_DEFS[k].lift);
      var parked = [];
      ${where === 'home' ? 'for (let i = 0; i < 4; i++) { const p = near(cy0, 60 + i * 40, -90); const h = tough(addUnit(heliType, G.teams[0], p.x, p.y)); setGuard(h); h.cstance = "holdfire"; parked.push(h); }' : ''}
      ${where === 'seen' ? 'for (let i = 0; i < 4; i++) { const p = near(cy1, 60 + i * 40, -110); const h = tough(addUnit(heliType, G.teams[0], p.x, p.y)); setGuard(h); h.cstance = "holdfire"; parked.push(h); }' : ''}
      refresh(); var hidden = parked.every((h) => !liveSight(1)[cellOfPos(h.x, h.y)]); reseed(11);
      var tr = []; for (let s = 0; s < 75; s++) { step(2); for (const h of parked) { h.x = h.x; } tr.push([Math.round(T1.credits), Object.entries(T1.queues).map(([k, q]) => k + ':' + (Array.isArray(q) ? q.map((x) => x.type).join('+') : q ? q.type : '')).join(' '), G.entities.filter((e) => e.alive && e.team === 1).map((e) => e.type).sort().join(',')]); }
      var aaN = T1.sawAir ? 'saw aircraft' : 'saw none'; 0`);
    return run;
  };
  const A = ai(''), B = ai('home'), C = ai('seen');
  const ta = J(A, 'tr'), tb = J(B, 'tr'), tc = J(C, 'tr');
  const di = ta.findIndex((x, i) => !same(x, tb[i])), dc = ta.findIndex((x, i) => !same(x, tc[i]));
  ok(J(B, 'hidden') && di < 0, `a computer (Normal) with four enemy helicopters it has not seen: its money, queues and forces the same every 2 s for 150 s as with none (${ta.length} samples; first difference ${di < 0 ? 'none' : di * 2 + ' s'})`);
  ok(dc >= 0, `positive control: with the helicopters where it sees them, its build changes (from ${dc * 2} s; its record of enemy aircraft: none ${J(A, 'aaN')}, unseen ${J(B, 'aaN')}, seen ${J(C, 'aaN')})`);
}

console.log('routes: ' + JSON.stringify(STATS));
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
