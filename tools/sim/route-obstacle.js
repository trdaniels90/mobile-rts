// Route Post stuck rule near an obstacle, and save/load mid-gather (round 10, PRIVATE: local branch rebels-art). Headless, Copper
// Bluffs, the Rebels from each start, world() from route-gather.js.
// The stuck rule (ROUTE.stuck = 1, world.js updateRouteEnter) lets a unit that has made no progress for a second in once it is within
// 1.5 cells of the post's normal reach, as the older rule does for a settled one (no path left). Round 10 guards both with routeLineClear: nothing that blocks movement (another building, a wall,
// a cliff) may stand on the straight line from the unit to the post. Cases, a lone Militia ordered to the post from a cell 2 to 3.4
// cells from the post's edge:
//   behind    concrete wall pieces on the lines between it and the post (to its centre and to its nearest edge); it can walk round them. Pinned as wedged (stuckN 1) for 2 s.
//             It must not go in through the wall: only once it has come round to the post (clear line, or within normal reach).
//   enclosed  the same, and wall pieces all round it: it can never reach the post, and must never go in (30 s).
//   wedged    a clear line to the post, pinned as wedged: the stuck rule still lets it in at once (the case the rule is for).
// Each with the candidate (B + C, guard on), without the guard (routeLineClear always true: round 9's rules), and A (no stuck rule, guard on).
//   save      the 4 Militia + 2 Rocket Crew squad, saved and continued (SaveGame.freeze / adopt) just after the first one is in:
//             the gather (its first-in time t0, its order number rid) survives, and all 6 still leave in one transfer within 4 s.
// node tools/sim/route-obstacle.js <repo>
const root = require('path').resolve(process.argv[2] || '.');
process.argv[2] = root;
const { world, SQUAD } = require('./route-gather.js');
let passed = 0, failed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };

// Finds a direction where a cell in the band (beyond normal reach, within reach + 1.5 cells) has free cells between it and the post,
// and lays concrete on those (and, enclosed, all round the unit's cell). Returns the Militia, ordered to the post.
const SETUP = (kind) => `(() => {
  const reach = CELL * (Math.max(H.w, H.h) / 2 + 1.2), WALL = WALLS.concrete.id;
  for (let a = 0; a < 32; a++) for (const f of [0.5, 0.9, 1.2]) {
    const ang = a * Math.PI / 16, c = cellOfPos(H.x + Math.cos(ang) * (reach + f * CELL), H.y + Math.sin(ang) * (reach + f * CELL));
    if (c < 0 || !freeCell(c)) continue;
    const p = cellCenter(c), dd = Math.hypot(p.x - H.x, p.y - H.y);
    if (dd <= reach + 0.2 * CELL || dd >= reach + 1.4 * CELL) continue;
    // the cells on the line from it to the post, short of the post
    // (to its centre and to the nearest point of its footprint, the one routeLineClear looks along)
    const x0 = H.cx * CELL + 1, y0 = H.cy * CELL + 1, ex = Math.min(Math.max(p.x, x0), x0 + H.w * CELL - 2), ey = Math.min(Math.max(p.y, y0), y0 + H.h * CELL - 2);
    const line = []; let bad = false;
    for (const [tx, ty] of [[H.x, H.y], [ex, ey]]) { const n = Math.ceil(Math.hypot(tx - p.x, ty - p.y) / (CELL / 4));
      for (let i = 1; i < n; i++) { const k = cellOfPos(p.x + (tx - p.x) * i / n, p.y + (ty - p.y) * i / n); if (G.bld[k] === H.id) break; if (k === c) continue;
        if (!freeCell(k)) { bad = true; break; } if (!line.includes(k)) line.push(k); } }
    if (bad || (${kind === 'wedged'} ? false : !line.length)) continue;
    const walls = ${kind === 'wedged'} ? [] : line.slice();
    if (${kind === 'enclosed'}) { const x = c % MAP, y = (c / MAP) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = idx(x + dx, y + dy); if (k !== c && G.bld[k] !== H.id && !walls.includes(k)) walls.push(k); } }
    // it has to be able to walk round (behind) or not (enclosed): checked after the walls are laid
    for (const k of walls) if (!G.bld[k] && !G.block[k]) setWall(k, WALL, RB.id, 300);
    const out = nearestFreeCell(cellOfPos(H.x, H.y + (Math.max(H.h, H.w) / 2 + 1) * CELL), 6), canGo = connected(c, out);
    if (${kind === 'behind'} && !canGo) { for (const k of walls) setWall(k, 0, 0, 0); continue; }
    if (${kind === 'enclosed'} && canGo) { for (const k of walls) setWall(k, 0, 0, 0); continue; }
    const u = addUnit('militia', RB, p.x, p.y); setGuard(u, u.x, u.y);
    var T = u; globalThis.T = u; globalThis.ent = null; globalThis.walls = walls.length;
    // log the moment it goes in: how far from the post, and whether its line to the post was clear
    if (!globalThis._re0) globalThis._re0 = routeEnter;
    routeEnter = function (team, w, P, q) { const lc = routeLineClear0(w, P), d = Math.hypot(P.x - w.x, P.y - w.y); const r = _re0(team, w, P, q);
      if (r !== false && w === T && !ent && !w.routeOut) ent = { t: +(G.t - t0).toFixed(1), d: +(d / CELL).toFixed(2), clear: lc, inReach: d < reach }; return r; };
    commandRoute([u], H); return { d: +(dd / CELL).toFixed(2), reach: +(reach / CELL).toFixed(2), walls: walls.length };
  }
  return null; })()`;

const res = {};
for (const side of [0, 1]) for (const [V, wait, stuck, guard] of [['B+C', 4, 1, 1], ['B+C no guard', 4, 1, 0], ['A', 0, 0, 1]]) {
  for (const kind of ['behind', 'enclosed', 'wedged']) {
    const w = world(side, wait, stuck, 1);
    w.run(`var routeLineClear0 = routeLineClear; ${guard ? '' : 'routeLineClear = () => true;'} 0`);
    const s = w.J(SETUP(kind));
    if (!s) { ok(false, `${V} side ${side + 1} ${kind}: no spot found`); continue; }
    const r = w.J(`(() => { const pin = ${kind === 'enclosed' ? 0 : 2}; let k = 0;
      step(${kind === 'enclosed' ? 30 : 20}, () => { if (k++ < pin * 30 && T.alive && T.order.type === 'route') T.stuckN = Math.max(T.stuckN, 1); });
      return { ent, wentIn: !!ent || T.routeOut || !T.alive }; })()`);
    res[`${side} ${V} ${kind}`] = r;
    const e = r.ent;
    console.log(`${V} Rebels side ${side + 1} ${kind}: start ${s.d} cells from the post's centre (normal reach ${s.reach}), ${s.walls} wall pieces; ` +
      (e ? `went in after ${e.t} s, ${e.d} cells off, line to the post ${e.clear ? 'clear' : 'BLOCKED'}${e.inReach ? ', within normal reach' : ''}` : 'never went in'));
  }
}
console.log('Save and continue mid-gather');
for (const side of [0, 1]) {
  const w = world(side, 4, 1, 1);
  const r = w.J(`(() => { const sq = ${SQUAD}; commandRoute(sq, H); let k = 0;
    while (!R.gather && k++ < 600) { update(1 / 30); watch(); }
    const before = { t0: +(R.gather.t0 - t0).toFixed(2), rid: R.gather.rid, ord: R.ord, n: R.gather.units.length };
    const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP);
    RB = G.teams[${side}]; R = routeOf(RB); H = G.byId.get(H.id); lastG = R.gather;
    const after = { t0: R.gather && +(R.gather.t0 - t0).toFixed(2), rid: R.gather && R.gather.rid, ord: R.ord, n: R.gather && R.gather.units.length,
      waiting: R.gather ? routeWaiting(RB, R.gather) : null };
    const all = runTo(6, 60); return { before, after, log, all: outs().length >= 6 ? all : -1 }; })()`);
  console.log(`Rebels side ${side + 1}: before save ${JSON.stringify(r.before)}, after load ${JSON.stringify(r.after)}; ${r.log.map((l) => `[${l.went.join('+')} after ${l.gather} s]`).join(' ')}; all out after ${r.all} s`);
  res['save' + side] = r;
}
console.log('Checks');
for (const side of [0, 1]) {
  const g = (V, k) => res[`${side} ${V} ${k}`] || {}, s = `side ${side + 1}:`;
  const b = g('B+C', 'behind').ent;
  ok(b && (b.clear || b.inReach), `${s} candidate, behind a wall: not let in through it (${b ? `went in after ${b.t} s, ${b.d} cells off, line ${b.clear ? 'clear' : 'blocked'}` : 'never'})`);
  ok(!g('B+C', 'enclosed').wentIn, `${s} candidate, walled in: never goes in (${g('B+C', 'enclosed').wentIn ? 'went in' : 'stayed out'} for 30 s)`);
  const wd = g('B+C', 'wedged').ent;
  ok(wd && wd.clear && !wd.inReach && wd.t <= 1.5, `${s} candidate, wedged with a clear line: the stuck rule still lets it in (${wd ? `after ${wd.t} s, ${wd.d} cells off` : 'never'})`);
  const nb = g('B+C no guard', 'behind').ent, ne = g('B+C no guard', 'enclosed');
  console.log(`  (without the guard: behind ${nb ? `went in after ${nb.t} s, line ${nb.clear ? 'clear' : 'BLOCKED'}` : 'never'}; walled in ${ne.wentIn ? 'WENT IN' : 'stayed out'}; ` +
    `A: behind ${g('A', 'behind').ent ? `after ${g('A', 'behind').ent.t} s, line ${g('A', 'behind').ent.clear ? 'clear' : 'blocked'}` : 'never'}, walled in ${g('A', 'enclosed').wentIn ? 'WENT IN' : 'stayed out'})`);
  const sv = res['save' + side];
  ok(sv.after.t0 === sv.before.t0 && sv.after.rid === sv.before.rid && sv.after.ord === sv.before.ord && sv.after.n === sv.before.n, `${s} save mid-gather keeps the gather (first in ${sv.after.t0} s, order ${sv.after.rid}, ${sv.after.n} in)`);
  ok(sv.log.length === 1 && sv.log[0].went.length === 6 && sv.log[0].gather <= 4.01 && sv.log[0].ready === 45, `${s} after loading, all 6 leave in one transfer (${sv.log.map((l) => l.went.length + ' after ' + l.gather + ' s').join(', ')}), recharge ${sv.log[0] && sv.log[0].ready} s`);
}
console.log(`${passed} ok, ${failed} failed: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
