// Dynamic fog R4, the online information audit (Phase 2.16): headless, PASS or FAIL.   node tools/sim/fog-r4-online.js <repo>
// Paired worlds with the same permitted knowledge for side 0: A and B are the same battle, and B differs only out of side 0's live
// sight (an enemy unit moved, structures destroyed, sold and captured, a camouflaged Pillbox destroyed, credits, power, build
// queues, statistics, the debrief log, ore mined, walls put up, a village house taken, a shot fired and its sounds, effects and
// shakes, marks on the ground, a crater dug, the enemy's reconnaissance; on Twin Lakes a bridge span down). What the game's own
// snapshot engine (src/netcore.js) sends side 0's player is compared byte for byte, as JSON, between the worlds:
//   1 a copy that was watching as it happened (ordinary updates, every 0.1 s for 30 s);
//   2 a copy that joins after it (its first, full snapshot and its updates);
//   3 a reconnect (a fresh copy that keeps the marks still waiting for it, as server.js and net.js resetHost do);
//   4 a full resync (a fresh copy, nothing kept);
//   5 a co-op battle continued from a save (SaveGame.freeze, then adopted afresh; the marks each seat is given and those left
//     waiting split as server.js `start` does for a continued battle (rs), then its snapshots).
// Positive controls: a spectator (P.all, P.watch) gets the differences; side 0's player gets them once it looks; a span, an ore
// field and a wall seen in sight are sent.
// Where they differ, the first differing fields are printed: a leak (with what to look at in netcore.js).
const vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
// Random numbers: the game draws all of them from one stream (Math.random), so anything that happens out of sight (a collapse's
// dust, ore that cannot spread where a span fell) shifts the numbers everything else draws afterwards, and the worlds part by
// that alone, in things side 0 sees (an ore field's growth, a unit's idle turn). SPLIT (the default): each function that draws
// gets its own stream (by the caller's name), so the worlds part only where what side 0 is sent depends on what happened, not on
// how many numbers were drawn elsewhere. --shared: the one stream, as the game has it; its differences are printed and classed
// (not failed), to show what the coupling reaches.
const SHARED = process.argv.includes('--shared');
const HEAD = (seed) => `clockFix = 0;
  var mul = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  var hashS = (k) => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return h | 0; };
  var reseed = ${SHARED} ? (s) => { Math.random = mul(s); } : (s) => { const S = new Map(); Math.random = function () { const l = (new Error().stack || '').split(String.fromCharCode(10))[2] || '', k = (/at ([^ (]+)/.exec(l) || [0, '?'])[1]; let f = S.get(k); if (!f) S.set(k, f = mul(s ^ hashS(k))); return f(); }; };
  reseed(${seed});`;
const LIB = `
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); if (typeof markFlush === 'function') markFlush(); };
    var cy0 = buildingsOf(0).find((b) => b.type === 'cy'), cy1 = buildingsOf(1).find((b) => b.type === 'cy');
    var hidden0 = (x, y) => !liveSight(0)[cellOfPos(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)))];
    var mk = (type, side, x, y) => { const p = cellCenter(nearestFreeCell(cellOfPos(x, y), 10)); const u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.order.hold = true; u.cstance = 'holdfire'; u.hp = u.maxHp = 1e6; return u; };
    var place = (side, type, at, d0) => { for (let r = d0 || 4; r < 24; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[side], type, at.cx + i, at.cy + j, 1)) { const b = addBuilding(type, G.teams[side], at.cx + i, at.cy + j); b.buildT = 1; return b; } return null; };
    var snapJ = (P, s) => JSON.stringify(s);
    var round = (peers) => { const out = {}; NetCore.snapshots(peers, (P, s) => { out[P.tag] = JSON.stringify(s); }); return out; };`;
const load = (seed, sides, map) => {
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  ctx.Math = Object.create(Math);   // (server/headless.js hands every world this process's own Math: two worlds stepped in turn would draw from one stream)
  run(`${HEAD(seed)}
    newWorld('allies', 'normal', 9, 0, false, ${JSON.stringify(map)}, ${JSON.stringify(sides)});
    G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 20000; }
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    G.byId = new Map(); for (const e of G.entities) G.byId.set(e.id, e);
    NetCore.hook(); NetCore.hosting = true; G.keepMarks = [];
    ${LIB} refresh(); 0`);
  return { ctx, run };
};
const J = (W, s) => JSON.parse(W.run(`JSON.stringify(${s})`));
// The first differences between two snapshot strings: top-level keys, and for entities the ids and fields.
function diff(a, b) {
  if (a === b) return null;
  const A = JSON.parse(a || 'null'), B = JSON.parse(b || 'null'), out = [];
  if (!A || !B) return ['one side has no snapshot'];
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = JSON.stringify(A[k]), y = JSON.stringify(B[k]);
    if (x === y) continue;
    if (k === 'e' && A.e && B.e) {
      for (const id of new Set([...Object.keys(A.e), ...Object.keys(B.e)])) {
        const p = A.e[id] || {}, q = B.e[id] || {};
        const f = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((g) => JSON.stringify(p[g]) !== JSON.stringify(q[g]));
        if (f.length) out.push(`e[${id}](${(p.type || q.type || '?')}).${f.slice(0, 6).join(',')}: ${f.slice(0, 3).map((g) => JSON.stringify(p[g]) + ' vs ' + JSON.stringify(q[g])).join('; ').slice(0, 220)}`);
      }
    } else if (k === 'tm' && A.tm && B.tm) {
      for (let i = 0; i < Math.max(A.tm.length, B.tm.length); i++) { const p = A.tm[i] || {}, q = B.tm[i] || {}; const f = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((g) => JSON.stringify(p[g]) !== JSON.stringify(q[g])); if (f.length) out.push(`tm[${i}].${f.join(',')}: ${f.slice(0, 3).map((g) => JSON.stringify(p[g]) + ' vs ' + JSON.stringify(q[g])).join('; ').slice(0, 220)}`); }
    } else if ((k === 'ore' || k === 'wl') && Array.isArray(A[k]) && Array.isArray(B[k])) {
      const n = k === 'ore' ? 3 : 4, ma = new Map(), mb = new Map();
      for (let i = 0; i < A[k].length; i += n) ma.set(A[k][i], A[k].slice(i + 1, i + n).join('/'));
      for (let i = 0; i < B[k].length; i += n) mb.set(B[k][i], B[k].slice(i + 1, i + n).join('/'));
      const d = [...new Set([...ma.keys(), ...mb.keys()])].filter((c) => ma.get(c) !== mb.get(c));
      out.push(`${k} cells ${d.slice(0, 8).map((c) => c + ':' + ma.get(c) + ' vs ' + mb.get(c)).join(', ')}${d.length > 8 ? ' (' + d.length + ')' : ''}`);
    } else out.push(`${k}: ${(x || 'undefined').slice(0, 160)} vs ${(y || 'undefined').slice(0, 160)}`);
  }
  return out.length ? out : ['(order only)'];
}
// Runs `steps` ticks in both worlds, a snapshot round every `every` ticks for the given peers (by tag); returns per tag the rounds
// in A and B and the first difference.
function both(A, B, tags, steps, every, between) {
  const res = {}; for (const t of tags) res[t] = { n: 0, same: 0, first: null, at: null, keys: new Set() };
  for (let i = 1; i <= steps; i++) {
    for (const W of [A, B]) W.run('update(1 / 30); 0');
    if (between) between(i);
    if (i % every) continue;
    const ra = J(A, `round([${tags.map((t) => 'PEER.' + t).join(',')}])`), rb = J(B, `round([${tags.map((t) => 'PEER.' + t).join(',')}])`);
    for (const t of tags) { const d = diff(ra[t], rb[t]); res[t].n++; if (!d) res[t].same++; else { if (!res[t].first) { res[t].first = d; res[t].at = J(A, 'Math.round(G.t * 10) / 10'); } for (const x of d) res[t].keys.add(x.replace(/\[\d+\]/, '[]').split(':')[0]); } }
  }
  return res;
}
const say = (r) => `${r.same} of ${r.n} rounds identical${r.first ? `; first difference at ${r.at} s: ${r.first.slice(0, 6).join(' | ')}; all differing fields: ${[...r.keys].join(', ')}` : ''}`;

// ------------------------------------------------------------------------------------------------------------------------------
// Village, three sides, three alliances: side 0 the observer; side 1 the enemy whose base changes out of side 0's sight; side 2
// another enemy (captures one of side 1's structures). Both worlds made the same way, then B changed.
const SIDES = [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 2 }];
const SETUP = `
  var T1 = G.teams[1], at1 = { cx: cy1.cx, cy: cy1.cy };
  var pw = place(1, 'power', at1, 4), rf = place(1, 'refinery', at1, 6), bx = place(1, 'barracks', at1, 8);
  var pb = place(1, 'pillbox', at1, 5);
  var hu = mk('mtank', 1, cy1.x + 60, cy1.y + 90), sh = mk('rifle', 1, cy1.x - 70, cy1.y + 70), cr = mk('engineer', 2, cy1.x + 120, cy1.y - 90);
  var scout = mk('ltank', 0, cy0.x + 80, cy0.y + 80);
  // side 0 sees the enemy base once (it remembers the structures, the Pillbox open), then looks away
  pb.exposed = true; pb.revealT = 99;
  var oreAt = null; { let bd = Infinity; for (let c = 0; c < NCELLS; c++) if (G.ore[c] > 0) { const x = (c % MAP + 0.5) * CELL, y = (((c / MAP) | 0) + 0.5) * CELL, d = Math.hypot(x - cy1.x, y - cy1.y); if (d < bd && hidden0(x, y)) { bd = d; oreAt = { x, y }; } } }
  var home = { x: scout.x, y: scout.y };
  if (oreAt) { scout.x = oreAt.x; scout.y = oreAt.y; refresh(); for (let i = 0; i < 15; i++) update(1 / 30); refresh(); }   // (the scout drives over an ore field by the enemy base, then home)
  scout.x = home.x; scout.y = home.y; setGuard(scout, scout.x, scout.y);
  glimpse(0, cy1.x, cy1.y, 10, 0.6); refresh(); for (let i = 0; i < 30; i++) update(1 / 30); refresh();
  var knew = Object.keys(G.mem[G.teams[0].ally] || {}).length;
  pb.exposed = false; pb.revealT = -1; G.sweeps = []; for (let i = 0; i < 30; i++) update(1 / 30); refresh();
  // what will change: hidden ore cells the side has seen, hidden free cells for walls, a house out of its sight
  var oreC = []; for (let c = 0; c < NCELLS && oreC.length < 6; c++) if (G.ore[c] > 0 && G.fog[0][c] && !liveSight(0)[c]) oreC.push(c);
  var wallC = []; for (let r = 9; r < 20 && wallC.length < 3; r++) { const c = idx(cy1.cx + r, cy1.cy - 3); if (freeCell(c) && !liveSight(0)[c] && !G.bld[c]) wallC.push(c); }
  var house = (G.houses || []).filter((h) => h.alive && !bldLive(liveSight(0), h)).sort((a, b) => Math.hypot(a.x - cy1.x, a.y - cy1.y) - Math.hypot(b.x - cy1.x, b.y - cy1.y))[0] || null;
  var allHidden = [pw, rf, bx, pb, hu, sh, cr].every((e) => e.kind === 'bld' ? !bldLive(liveSight(0), e) : hidden0(e.x, e.y));
  var PEER = { early: NetCore.peer(0, true), spec: NetCore.peer(0, true) }; PEER.early.tag = 'early'; PEER.spec.tag = 'spec'; PEER.spec.all = true; PEER.spec.watch = true;
  round([PEER.early, PEER.spec]); 0`;
const CHANGE = `
  hu.x = cy1.x - 110; hu.y = cy1.y - 60; setGuard(hu, hu.x, hu.y);
  kill(pw, null); sellStructure(rf); captureBuilding(bx, G.teams[2]); kill(pb, null);
  T1.credits += 7777; startProduction(T1, 'power'); T1.stats.built += 3; logEvent(1, 'hidden');
  for (const c of oreC) G.ore[c] = 0;
  for (const c of wallC) setWall(c, WALLS.concrete.id, 1, 300);
  if (house) { house.team = 1; house.n = 2; }
  fireWeapon(sh, sh.def.weapon, hu); hooks.sfx('explode', sh.x, sh.y); hooks.shake(sh.x, sh.y, 4);
  G.effects.push({ type: 'ring', x: sh.x, y: sh.y, t: 0, life: 1.5, color: 'rgba(255,255,255,0.8)' });
  scorch(G.tctx, cy1.x + 40, cy1.y + 40, 18, 7); digCrater(cy1.x - 30, cy1.y + 50, 30);
  glimpse(1, cy0.x, cy0.y, 6, 2);`;
const CHANGED = `[!!pw.alive, rf.sellT > 0 || !rf.alive, bx.team, !!pb.alive, Math.round(T1.credits), oreC.length, wallC.length, !!house, G.projectiles.length]`;

function village() {
  console.log((SHARED ? '(one random stream, as the game has it: differences classed, not failed)\n' : '') + '== Village, three sides: an enemy base changed out of side 0\'s sight');
  const A = load(61, SIDES, 'village'), B = load(61, SIDES, 'village');
  for (const W of [A, B]) W.run(SETUP);
  ok(J(A, 'knew') > 0 && J(A, 'allHidden') && J(B, 'allHidden') && J(A, 'oreC.length') > 0 && J(A, 'wallC.length') > 0,
    `the scene: side 0 remembers ${J(A, 'knew')} enemy structures, everything that changes is out of its live sight (ore cells ${J(A, 'oreC.length')}, wall cells ${J(A, 'wallC.length')}, a house ${J(A, '!!house')})`);
  // B changes; both then use the same id counter and random numbers again
  B.run(CHANGE + '; 0');
  for (const W of [A, B]) W.run('G.nextId = Math.max(G.nextId, 90000); reseed(13); 0');
  ok(!same(J(A, CHANGED), J(B, CHANGED)), `positive control: B really differs (A ${JSON.stringify(J(A, CHANGED))}, B ${JSON.stringify(J(B, CHANGED))})`);
  for (const W of [A, B]) W.run(`PEER.late = NetCore.peer(0, true); PEER.late.tag = 'late'; 0`);
  // 1, 2: 30 s, a round every 3 ticks
  const r1 = both(A, B, ['early', 'late', 'spec'], 900, 3);
  ok(!r1.early.first, `1 the copy that watched: ${say(r1.early)}`);
  ok(!r1.late.first, `2 the copy that joined after: ${say(r1.late)}`);
  ok(!!r1.spec.first, `positive control: a spectator is sent the differences (${r1.spec.n - r1.spec.same} of ${r1.spec.n} rounds differ; first at ${r1.spec.at} s: ${(r1.spec.first || []).slice(0, 2).join(' | ').slice(0, 200)})`);
  const waits = J(B, 'PEER.early.markWait.length');
  // 3 reconnect: a fresh copy keeping the marks still waiting; 4 a full resync: a fresh copy, nothing kept
  for (const W of [A, B]) W.run(`PEER.re = NetCore.peer(0, true); PEER.re.tag = 're'; PEER.re.markWait = PEER.early.markWait; PEER.rs = NetCore.peer(0, true); PEER.rs.tag = 'rs'; 0`);
  const r3 = both(A, B, ['re', 'rs'], 150, 3);
  ok(!r3.re.first, `3 a reconnect (${waits} marks waiting for it in B, kept): ${say(r3.re)}`);
  ok(!r3.rs.first, `4 a full resync: ${say(r3.rs)}`);
  // 5 a co-op battle continued from a save
  const C = {};
  for (const [k, W] of [['A', A], ['B', B]]) {
    const state = W.run('SaveGame.freeze(G)');
    const N = require(root + '/server/headless.js').load(); N.Math = Object.create(Math); N.__state = state; const run = (s) => vm.runInContext(s, N);
    run(`${HEAD(13)} newWorld('allies', 'normal', 9, 0, false, 'village', ${JSON.stringify(SIDES)}); SaveGame.adopt(__state, MAP); G.me = 0; NetCore.hook(); NetCore.hosting = true; ${LIB}
      // (as server.js start does for a continued battle, rs: each seat the marks it had been sent, the others wait in its snapshots)
      var bit = 1 << (allyOf(0) & 31), given = [], wait = [];
      for (const m of G.keepMarks || []) { if (m.length < 3 || (m[2] & bit)) { given.push([m[0], m[1]]); continue; } const ev = ['d', m[0], m[1]]; ev._k = m; wait.push(ev); }
      var PEER = { co: NetCore.peer(0, true), cs: NetCore.peer(0, true) }; PEER.co.tag = 'co'; PEER.co.markWait = wait; PEER.cs.tag = 'cs'; PEER.cs.all = true; PEER.cs.watch = true;
      G.nextId = Math.max(G.nextId, 95000); reseed(17); 0`);
    C[k] = { run };
  }
  ok(same(J(C.A, 'given'), J(C.B, 'given')), `5 continued from a save: the marks given to side 0's seat are the same (${J(C.A, 'given.length')} / ${J(C.B, 'given.length')}; waiting ${J(C.A, 'wait.length')} / ${J(C.B, 'wait.length')}, kept ${J(C.A, '(G.keepMarks || []).length')} / ${J(C.B, '(G.keepMarks || []).length')})`);
  const r5 = both(C.A, C.B, ['co', 'cs'], 150, 3);
  ok(!r5.co.first, `5 and its snapshots: ${say(r5.co)}`);
  ok(!!r5.cs.first, `positive control: a spectator of the continued battle gets the differences (first: ${(r5.cs.first || []).slice(0, 2).join(' | ').slice(0, 200)})`);
  // Positive control: side 0 looks (a long glimpse over the enemy base): now the copies differ, in what changed.
  for (const W of [A, B]) W.run('glimpse(0, cy1.x, cy1.y, 12, 5); 0');
  const r6 = both(A, B, ['early'], 60, 3);
  ok(!!r6.early.first, `positive control: once side 0 looks, it is sent what changed (first: ${(r6.early.first || []).slice(0, 4).join(' | ').slice(0, 300)})`);
}

// Twin Lakes, two sides: a bridge span destroyed out of side 0's sight.
function bridge() {
  console.log('== Twin Lakes: a bridge span down out of side 0\'s sight');
  const S2 = [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }];
  const A = load(67, S2, 'twinlakes'), B = load(67, S2, 'twinlakes');
  const setup = `var sp = (G.spans || []).filter((s) => !s.cells.some((c) => liveSight(0)[c])).sort((a, b) => Math.hypot(a.cx * CELL - cy0.x, a.cy * CELL - cy0.y) - Math.hypot(b.cx * CELL - cy0.x, b.cy * CELL - cy0.y))[0];
    var PEER = { early: NetCore.peer(0, true), spec: NetCore.peer(0, true) }; PEER.early.tag = 'early'; PEER.spec.tag = 'spec'; PEER.spec.all = true; PEER.spec.watch = true;
    round([PEER.early, PEER.spec]); 0`;
  for (const W of [A, B]) W.run(setup);
  ok(J(A, '!!sp') && J(A, 'G.spans.length') > 0, `the scene: ${J(A, 'G.spans.length')} spans, one out of side 0's sight`);
  B.run('breakSpan(sp, null); 0');
  for (const W of [A, B]) W.run('G.nextId = Math.max(G.nextId, 90000); reseed(19); PEER.late = NetCore.peer(0, true); PEER.late.tag = "late"; 0');
  ok(J(A, 'sp.alive') && !J(B, 'sp.alive'), 'positive control: the span is down in B only');
  const r = both(A, B, ['early', 'late', 'spec'], 300, 3);
  ok(!r.early.first && !r.late.first, `the copy that watched (${say(r.early)}) and one that joined after (${say(r.late)})`);
  ok(!!r.spec.first && /sp/.test((r.spec.first || []).join()), `positive control: a spectator is sent the span down (${(r.spec.first || []).slice(0, 2).join(' | ').slice(0, 160)})`);
  for (const W of [A, B]) W.run('glimpse(0, sp.cx * CELL + sp.w * CELL / 2, sp.cy * CELL + sp.h * CELL / 2, 8, 3); 0');
  const r2 = both(A, B, ['early'], 30, 3);
  ok(!!r2.early.first && /sp/.test((r2.early.first || []).join()), `positive control: once side 0 looks there, the span down is sent (${(r2.early.first || []).slice(0, 2).join(' | ').slice(0, 160)})`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

village();
bridge();
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
