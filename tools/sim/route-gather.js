// Route Post gather, A/B (round 9, PRIVATE: local branch rebels-art). Round 10: B + C (wait 4, stuck 1) is the game's default now
// (data.js ROUTE; ?gather=a in the address for A); this script still sets each variant itself. Headless, Copper Bluffs, the Rebels from each start.
// A: ROUTE.wait = 0, today's rule (the group leaves ROUTE_GATHER = 1.2 s after the last one went in).
// B: ROUTE.wait = 4, the capped gather (world.js routeWaiting): it also waits for squad mates of the same route order still on their
//    way, at most 4 s from the first one in; it leaves at once when full or when none of them is still coming.
// Cases, both variants, both starts:
//   squad    4 Militia + 2 Rocket Crews sent together by a player (the Rocket Crews a little behind, as in bluffs.js section 8)
//   ai s10/13/14  the same squad sent by the Rebel computer (ai.js aiRoute, its random muster spots), Math.random seeded 10, 13, 14
//   distant  4 Militia, and a fifth of the same order 30 cells away: not waited for
//   cancel   4 Militia + 2 Rocket Crews; the Rocket Crews are given another order as the first Militia goes in: not waited for
//   second   3 Militia sent; while they gather, a second order (2 Militia close by, 1 Rocket Crew far off): the close ones join,
//            the group does not wait for the far one
//   full     8 Militia: 6 go (ROUTE.room), 2 wait; the route recharges ROUTE.cool s after the group leaves (both kept as they were)
// Also C, ROUTE.stuck = 1 (world.js updateRouteEnter: a unit wedged by the post, no progress for a second, counts as there), with A and
// with B. Prints one line per case and variant (the gather: first in to leaving, who went, all out after); the checks are about B, and that A
// is as before. node tools/sim/route-gather.js <repo>
const vm = require('vm');
const root = require('path').resolve(process.argv[2] || '.');
const headless = require(root + '/server/headless.js');
let passed = 0, failed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };
const rand = (seed) => `(() => { let t = ${seed * 7919}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;

function world(rebSide, wait, stuck, seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const f = rebSide ? ['soviets', 'rebels'] : ['rebels', 'soviets'];
  run(`clockFix = 0; ${rand(seed)} ROUTE.wait = ${wait}; ROUTE.stuck = ${stuck};
    newWorld('${f[0]}', 'normal', 7, 0, false, 'bluffs', [{ faction: '${f[0]}', ally: 0, ai: false }, { faction: '${f[1]}', ally: 1, ai: false }]);
    for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const fg of G.fog) fg.fill(1);
    var RB = G.teams[${rebSide}], cy = buildingsOf(RB.id).find((b) => b.type === 'cy');
    var place = (type, fx, fy) => { for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.round(fx + dx), y = Math.round(fy + dy);
      if (canPlace(RB, type, x, y, 1)) { const b = addBuilding(type, RB, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
    place('barracks', cy.cx + 3, cy.cy + 3); var H = place('route', cy.cx + 1, cy.cy + 5);
    var P2 = place('route', cy.cx + (60 - cy.cx) * 0.45, cy.cy + (58 - cy.cy) * 0.45);
    var R = routeOf(RB); G.t = 400; R.ready = 0;
    // The log: each gather from its first one in to leaving.
    // (a group can form and leave within one step under B, so each new transfer is logged, with the first-in time its gather kept)
    var log = [], t0 = G.t, lastG = null;
    var watch = () => { if (R.gather) lastG = R.gather;
      for (const tr of R.transit) if (!tr.seen) { tr.seen = 1; const f = lastG && lastG.units === tr.units ? lastG.t0 : G.t;
        log.push({ first: +(f - t0).toFixed(2), gather: +(G.t - f).toFixed(2), went: tr.units.map((r) => r.type), ready: +(R.ready - G.t).toFixed(1) }); } };
    // A unit far off (25 to 35 cells from the post, on ground connected to it).
    var mkFar = (type) => { const h = nearestFreeCell(cellOfPos(H.x, H.y + 2 * CELL), 4); for (let r = 25; r <= 35; r++) for (let a = 0; a < 16; a++) {
      const c = cellOfPos(H.x + Math.cos(a * Math.PI / 8) * r * CELL, H.y + Math.sin(a * Math.PI / 8) * r * CELL);
      if (c >= 0 && c < NCELLS && freeCell(c) && connected(h, c)) { const p = cellCenter(c), u = addUnit(type, RB, p.x, p.y); setGuard(u, u.x, u.y); return u; } } return null; };
    var step = (s, each) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); watch(); if (each) each(); } };
    var outs = () => unitsOf(RB.id).filter((u) => u.routeOut);
    var used = new Set(), mk = (type, dx, dy) => { const c = nearestFreeCell(cellOfPos(H.x + dx, H.y + dy), 8, used); used.add(c); const p = cellCenter(c); const u = addUnit(type, RB, p.x, p.y); setGuard(u, u.x, u.y); return u; };   // (on a free cell, one each: never inside a building)
    var runTo = (n, cap, each) => { let k = 0; for (; k < cap * 30 && outs().length < n; k++) { update(1 / 30); watch(); if (each) each(); } return +(k / 30).toFixed(1); };
    0`);
  return { run, J: (s) => JSON.parse(run(`JSON.stringify(${s})`)) };
}
// (strung out as a squad on the move: the Militia about 3 cells from the post, the slower Rocket Crews about 6)
const SQUAD = `[0, 1, 2, 3].map((i) => mk('militia', (i - 1.5) * 14, 3 * CELL)).concat([0, 1].map((i) => mk('rcrew', (i - 0.5) * 16, 6 * CELL)))`;
module.exports = { world, SQUAD };
if (require.main !== module) return;   // (route-obstacle.js uses world() and SQUAD)
const sum = (r) => `${r.log.map((l) => `[${l.went.join('+')} after ${l.gather} s]`).join(' ')}; all ${r.n} out ${r.all < 0 ? 'never' : 'after ' + r.all + ' s'}`;
const res = {};
for (const side of [0, 1]) for (const [V, wait, stuck] of [['A', 0, 0], ['B', 4, 0], ['A+stuck', 0, 1], ['B+stuck', 4, 1]]) {
  const tag = (c) => `${V} Rebels side ${side + 1} ${c}`, R = (res[`${side}${V}`] = {});
  // squad
  { const w = world(side, wait, stuck, 1); R.squad = w.J(`(() => { const sq = ${SQUAD}; commandRoute(sq, H); const all = runTo(6, 120); return { log, n: 6, all: outs().length >= 6 ? all : -1 }; })()`); console.log(`${tag('squad')}: ${sum(R.squad)}`); }
  // AI muster, seeds 10, 13, 14
  for (const s of [10, 13, 14]) { const w = world(side, wait, stuck, s);
    R['ai' + s] = w.J(`(() => { const sq = ${SQUAD}; for (const u of sq) u.staged = true; aiRoute(RB);
      let k = 0; const all = runTo(6, 150, () => { if (++k % 15 === 0) aiRoute(RB); }); return { log, n: 6, all: outs().length >= 6 ? all : -1, sent: RB.routeAi.sent || 0 }; })()`);
    console.log(`${tag('ai seed ' + s)}: ${sum(R['ai' + s])} (sent ${R['ai' + s].sent})`); }
  // distant straggler
  { const w = world(side, wait, stuck, 1); R.distant = w.J(`(() => { const sq = [0, 1, 2, 3].map((i) => mk('militia', (i - 1.5) * 14, (2.5 + i * 0.5) * CELL)); const far = mkFar('militia'); const far0 = Math.round(Math.hypot(far.x - H.x, far.y - H.y) / CELL);
      commandRoute(sq.concat([far]), H); step(20); return { log, n: 5, all: -1, farDist: far0, farOrder: far.alive ? far.order.type : 'in' }; })()`); console.log(`${tag('distant')}: ${sum(R.distant)}; the far one started ${R.distant.farDist} cells off; 20 s later: ${R.distant.farOrder} (waiting for the recharge)`); }
  // cancelled straggler
  { const w = world(side, wait, stuck, 1); R.cancel = w.J(`(() => { const sq = ${SQUAD}; commandRoute(sq, H); let done = false;
      step(20, () => { if (!done && sq.some((u) => !u.alive)) { done = true; commandMove(sq.filter((u) => u.type === 'rcrew'), H.x + 5 * CELL, H.y + 6 * CELL); } });
      return { log, n: 4, all: -1, rcrew: sq.filter((u) => u.type === 'rcrew').map((u) => u.alive && u.order.type) }; })()`); console.log(`${tag('cancel')}: ${sum(R.cancel)}; the Rocket Crews: ${R.cancel.rcrew}`); }
  // a second order during the gather
  { const w = world(side, wait, stuck, 1); R.second = w.J(`(() => { const o1 = [2, 3, 4].map((d) => mk('militia', 0, d * CELL)); commandRoute(o1, H); let o2 = null;
      step(20, () => { if (!o2 && o1.some((u) => !u.alive)) { o2 = [mk('militia', -2 * CELL, 0), mk('militia', 2 * CELL, 0), mk('rcrew', 0, -6 * CELL)]; commandRoute(o2, H); } });
      return { log, n: 6, all: -1, rid: o2.map((u) => u.order.rid || 0), o2: o2.map((u) => u.type + ':' + (u.alive ? u.order.type : 'in')) }; })()`); console.log(`${tag('second')}: ${sum(R.second)}; second order after: ${R.second.o2.join(', ')}`); }
  // capacity and recharge
  { const w = world(side, wait, stuck, 1); R.full = w.J(`(() => { const sq = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => mk('militia', (i % 4 - 1.5) * 12, 40 + (i >> 2) * 14)); commandRoute(sq, H); step(15); return { log, n: 8, all: -1, waiting: sq.filter((u) => u.alive && u.order.type === 'route').length }; })()`);
    console.log(`${tag('full')}: ${sum(R.full)}; still waiting ${R.full.waiting}; recharge after leaving ${R.full.log[0] && R.full.log[0].ready} s`); }
}
console.log('Checks');
for (const side of [0, 1]) for (const VB of ['B', 'B+stuck']) {
  const A = res[`${side}A`], B = res[`${side}${VB}`], s = `${VB} side ${side + 1}:`;
  const firstN = (r) => (r.log[0] ? r.log[0].went.length : 0);
  ok(firstN(B.squad) === 6 && B.squad.log[0].gather <= 4.01, `${s} B takes the whole squad in one transfer (${B.squad.log[0] && B.squad.log[0].went.join('+')}, gathered ${B.squad.log[0] && B.squad.log[0].gather} s; A took ${firstN(A.squad)} first)`);
  ok(B.squad.all >= 0 && (A.squad.all < 0 || B.squad.all <= A.squad.all), `${s} B has all 6 out after ${B.squad.all} s (A: ${A.squad.all < 0 ? 'not within 120 s' : A.squad.all + ' s'})`);
  for (const sd of [10, 13, 14]) ok(firstN(B['ai' + sd]) === 6, `${s} computer muster, seed ${sd}: B one transfer of 6 (A: ${A['ai' + sd].log.map((l) => l.went.length).join(' then ')})`);
  ok(B.distant.log.length >= 1 && firstN(B.distant) === 4 && B.distant.log[0].gather < 4, `${s} distant straggler not waited for: 4 left after ${B.distant.log[0] && B.distant.log[0].gather} s, the far one (${B.distant.farDist} cells) waits for the next transfer`);
  ok(firstN(B.cancel) === 4 && B.cancel.log[0].gather < 4 && B.cancel.rcrew.every((t) => t === 'move' || t === 'guard'), `${s} cancelled stragglers not waited for: 4 Militia left after ${B.cancel.log[0] && B.cancel.log[0].gather} s (A ${A.cancel.log[0] && A.cancel.log[0].gather} s); Rocket Crews on their new order`);
  const g2 = B.second.log[0] || { went: [], gather: 99 };
  ok(g2.went.filter((t) => t === 'militia').length === 5 && !g2.went.includes('rcrew') && g2.gather < 4.01, `${s} second order: its 2 close Militia joined (${g2.went.join('+')}), not waited for its far Rocket Crew (left after ${g2.gather} s)`);
  ok(firstN(B.full) === 6 && B.full.waiting === 2 && B.full.log[0].ready === 45 && firstN(A.full) === 6 && A.full.log[0].ready === 45, `${s} capacity and recharge kept: 6 of 8 go, 2 wait, recharge 45 s (A and B)`);
  ok(A.distant.log[0] && A.distant.log[0].gather >= 1.2 && A.distant.log[0].gather < 1.3 + 3, `${s} A as before: the group leaves ${A.distant.log[0] && A.distant.log[0].gather} s after the first in (1.2 s after the last)`);
}
console.log(`${passed} ok, ${failed} failed: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
