// The Route Post case that used to fail sometimes (generals.js, the Rebel computer's home post lost and rebuilt, then a squad of 4
// Militia sent through the pair, on the Bridge map), one seed at a time, for the round 9 gather A/B (PRIVATE, rebels-art). Seeds 10, 13
// and 14 split the squad under today's rule. Env: SEED, MODE=rand (seeded Math.random; raw/clock/fixed: the round 8 probe modes),
// WAIT (ROUTE.wait: 0 = A, 4 = B), STUCK (ROUTE.stuck: 1 = C); unset = the game's default, the candidate B + C (WAIT=0 STUCK=0 for A). Prints the trace of the gather and the checks.
// WAIT=4 STUCK=1 MODE=rand SEED=13 node tools/sim/route-seeds.js <repo>
const vm = require('vm');
const root = require('path').resolve(process.argv[2]);
const headless = require(root + '/server/headless.js');
let failed = 0, passed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };
function world(f0, f1, seed = 7, pre = '') {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`${pre} newWorld('${f0}', 'normal', ${seed}, 0, false, 'bridge', [{ faction: '${f0}', ally: 0, ai: false }, { faction: '${f1}', ally: 1, ai: false }]);
    for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0], B = G.teams[1];
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy');
      for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { const x = cy.cx + dx, y = cy.cy + dy;
        if (canPlace(team, type, x, y, 0)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
    var open = (team) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy'); const mx = MAP / 2;
      return { x: (cy.cx + (mx - cy.cx) * 0.45) * CELL, y: (cy.cy + (mx - cy.cy) * 0.45) * CELL }; };
    var labAt = (team, at) => Object.values(labsOf(team)).find((r) => r && r.at === at);
    for (const f of G.fog) f.fill(1); 0`);
  return { ctx, run, step: (s) => run(`step(${s}); 0`) };
}
const MODE = process.env.MODE || 'raw', SEED = +process.env.SEED || 1;
// The Rebel computer's home Route Post lost (round 5, ai.js aiRouteNext): no new one for 90 s, none while its base is under attack
// (team.defending, world.js defendBase), then one at home again once the attack is over, linked to the forward post, and squads go
// through it again. The route decisions are driven here every 0.5 s (aiRoute, and aiRouteNext as the build order asks it), the rest of
// the computer off, so its other building cannot hold the queue.
{
  const PRE = (process.env.WAIT != null ? `ROUTE.wait = ${+process.env.WAIT}; ` : '') + (process.env.STUCK != null ? `ROUTE.stuck = ${+process.env.STUCK}; ` : '') + (MODE === 'fixed' || MODE === 'clock' ? 'clockFix = 0; ' : '') + (MODE === 'fixed' || MODE === 'rand' ? `(() => { let t = ${SEED * 7919}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();` : '');
  const { run, step } = world('rebels', 'allies', 7, PRE);
  run(`for (const t of ['barracks', 'refinery', 'refinery', 'factory', 'power', 'power']) place(A, t); A.credits = 20000; var o = open(A);
    G.fog[0].fill(1); var fwdAt = (() => { const fx = A.start.cx + (B.start.cx - A.start.cx) * 0.45, fy = A.start.cy + (B.start.cy - A.start.cy) * 0.45;
      for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.round(fx + dx), y = Math.round(fy + dy); if (canPlace(A, 'route', x, y, 1)) return [x, y]; } })();
    var P1 = place(A, 'route'); var P2 = addBuilding('route', A, fwdAt[0], fwdAt[1]); P2.buildT = 1; updatePower();
    G.t = 400; var homes = () => buildingsOf(0).filter((b) => b.def.route && !b.fwd && b.alive && Math.hypot(b.cx - A.start.cx, b.cy - A.start.cy) < AI_ROUTE.gap);
    var decide = () => { const c = {}; for (const b of buildingsOf(0)) c[b.type] = (c[b.type] || 0) + 1; return aiRouteNext(A, (t) => c[t] || 0, (t) => t); };
    var tick = (s, until) => { for (let i = 0; i < s * 2; i++) { step(0.5); aiRoute(A); if (until && until()) return true; } return false; };
    var cyA = buildingsOf(0).find((b) => b.type === 'cy');
    tick(3); var hid = A.routeAi.homeId;
    var foes = [0, 1, 2, 3, 4, 5].map((i) => { const u = addUnit('mcv', B, cyA.x + 60 + i * 20, cyA.y + 70); u.maxHp = u.hp = 1e7; setGuard(u, u.x, u.y); u.order.hold = true; return u; });
    kill(P1, null); var lostT = G.t, early = []; tick(100, () => { if (decide()) early.push(Math.round(G.t - lostT)); return false; }); 0`);
  ok(run(`hid === P1.id && A.routeAi.homeLost === 1`), 'staged: the computer knew its home post, then lost it');
  ok(run(`A.defending && early.length === 0 && homes().length === 0`), `for 100 s after, its base under attack: no new home post ordered (defending ${run('A.defending')}; orders ${run('JSON.stringify(early)')})`);
  run(`for (const u of foes) kill(u, null); var clearT = G.t, orderT = null; tick(120, () => { if (decide()) { orderT = G.t; return true; } return false; });
    var sp = orderT !== null ? aiFindSpot(A, 'route') : null, H = sp ? addBuilding('route', A, sp.cx, sp.cy) : null; if (H) H.buildT = 1; tick(2); 0`);
  ok(run(`orderT !== null && !A.defending && !!H && homes().length === 1 && homes()[0] === H`), `the attack over: a new home post ordered ${run('orderT === null ? "never" : Math.round(orderT - clearT) + " s after the attackers were gone"')}, and placed at home`);
  ok(run(`!!H && P2.alive && routePartner(A, H) === P2`), 'the new home post is linked to the forward post again');
  run(`var sent0 = A.routeAi.sent || 0; var taken = new Set(), sq = [0, 1, 2, 3].map((i) => { const c = nearestFreeCell(cellOfPos(H.x + 30 + i * 12, H.y + 50), 6, taken); taken.add(c); const p = cellCenter(c); const u = addUnit('militia', A, p.x, p.y); setGuard(u, u.x, u.y); u.staged = true; return u; });   // (on free cells: round 9 put two inside a Power Plant on seed 13, and the stuck rule let them in through it)
    routeOf(A).ready = 0; var outs = () => unitsOf(0).filter((u) => u.type === 'militia' && u.routeOut); var tt0 = G.t, TR = []; tick(60, () => { const g = routeOf(A).gather; if (g || TR.length < 30) TR.push(+(G.t - tt0).toFixed(1) + (g ? ' G' + g.units.length + ' w' + routeWaiting(A, g) + ' rid' + g.rid : ' -') + ' ' + sq.map((u) => u.alive ? [u.order.type, u.order.rid, +(Math.hypot(u.x - H.x, u.y - H.y) / CELL).toFixed(2), u.dest ? 'D' : 'S'].join(':') : 'in').join(' ')); return outs().length > 0; }); var tOut = G.t - tt0; tick(6); 0`);
  console.log(run('TR.join(String.fromCharCode(10))'));
  console.log('DIAG', run(`JSON.stringify({ tOut: Math.round(tOut), sq: sq.map((u) => [u.alive, u.order.type, +(Math.hypot(u.x - H.x, u.y - H.y) / CELL).toFixed(2), !!u.dest, u.needPath, u.stuckT && +u.stuckT.toFixed(2), (u.dest && +(Math.hypot(u.dest.x - u.x, u.dest.y - u.y)/CELL).toFixed(2)), H.w]),
    outs: outs().map((u) => [Math.round(Math.hypot(u.x - P2.x, u.y - P2.y) / CELL), u.order.type]), route: (() => { const r = routeOf(A); return { ready: Math.round(r.ready || 0), keys: Object.keys(r) }; })(),
    sent: A.routeAi.sent, ai: Object.keys(A.routeAi), aiState: JSON.stringify(A.routeAi).slice(0, 400) })`));
  ok(run(`(A.routeAi.sent || 0) > sent0 && sq.every((u) => !u.alive) && outs().length >= 1 && outs().every((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < 14 * CELL || u.order.type === 'hunt') && outs().some((u) => u.order.type === 'hunt')`),
    `it uses the pair again: a squad sent through (${run('(A.routeAi.sent || 0) - sent0')} sent), ${run('outs().length')} out at the forward post, on the attack (${run('JSON.stringify(outs().map((u) => u.order.type))')})`);
}
console.log(JSON.stringify({ MODE, SEED, passed, failed }));
