// The Rebel Tunnel Network, the release audit's checks (Phase 2.9, 2026-12-19): node tools/sim/tunnel-network.js <repo>
// The mechanics as they are since the Route Posts' overhaul (2026-12-12; docs/NOTES.md "Tunnel Network"): one shared network per side,
// records in team.route.net, ROUTE.travel s underground, one out every ROUTE.gap s. rebel-expansion.js tunnel covers places, the full
// network, Evacuate All, an obstructed exit, the gun and an old save; this script covers the rest of the audit list: entry and exit of a
// mixed squad, the trip and the exit spacing, reloads and the power's charge, two networks (enemy and allied Rebels), destroyed entrances
// and destinations, units underground when tunnels fall, invalid destinations (direct and as an online order), ownership (a captured
// tunnel), save and load mid-trip against a run without one, determinism (the same battle twice, hashed), and entry from beyond reach past
// walls (the round 10 rule; from the retired route-obstacle.js). Ends PASS or FAIL.
const vm = require('vm');
const root = require('path').resolve(process.argv[2] || '.');
const headless = require(root + '/server/headless.js');
let fails = 0, passes = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (ok) passes++; else fails++; };

// A battle on a flat open stretch, no starting units; sides: [[faction, ally], ...]. Math.random seeded (determinism checks).
function world(seed, sides = [['rebels', 0], ['allies', 1]], map = 'bridge') {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`clockFix = 0; (() => { let t = ${seed * 7919}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();
    newWorld('${sides[0][0]}', 'normal', ${seed}, 0, false, '${map}', ${JSON.stringify(sides.map(([f, a]) => ({ faction: f, ally: a, ai: false })))});
    for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 0; }
    var R = G.teams[0], E = G.teams[1];
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false; G.entities = G.entities.filter((e) => e.alive);
    for (const f of G.fog) f.fill(1);
    var spot = null, bad0 = 1e9;
    for (let y0 = 4; y0 < MAP - 18; y0 += 2) for (let x0 = 4; x0 < MAP - 44; x0 += 2) {
      let bad = 0; for (let j = 0; j < 14 && bad < bad0; j++) for (let i = 0; i < 40; i++) { const c = idx(x0 + i, y0 + j); if (G.block[c] || G.bld[c] || G.terr[c] === 4 || G.terr[c] === 5 || (G.cliff && G.cliff[c])) bad++; }
      if (G.entities.some((e) => e.kind === 'bld' && Math.hypot(e.cx - x0 - 20, e.cy - y0 - 7) < 26)) bad += 50;
      if (bad < bad0) { bad0 = bad; spot = [x0, y0]; }
    }
    var at = (i, j) => ({ x: (spot[0] + i) * CELL + CELL / 2, y: (spot[1] + j) * CELL + CELL / 2 });
    var tun = (team, i, j) => { const b = addBuilding('route', team, spot[0] + i, spot[1] + j); b.buildT = 1; b.def = Object.assign({}, b.def, { weapon: null }); return b; };   // (gun off: these checks are about the network)
    var group = (list, team, i0, j0) => list.map((k, i) => { const p = at(i0 + (i % 4) * 1.5, j0 + Math.floor(i / 4) * 2); const u = addUnit(k, team, p.x, p.y); setGuard(u, u.x, u.y); return u; });
    var mine = (team) => unitsOf(team.id).filter((u) => !u.def.harvester);
    var near = (u, b, r = 4.5) => Math.hypot(u.x - b.x, u.y - b.y) < CELL * r;
    var outs = [];   // every unit that comes out: [time, type, tunnel id, unit id]
    var em0 = routeEmerge; routeEmerge = function (team, b, r, c) { const u = em0.apply(this, arguments); outs.push([+G.t.toFixed(3), r.type, b.id, u.id, r.n]); return u; };
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    var stepUntil = (f, max = 30) => { for (let i = 0; i < max * 30; i++) { if (f()) return true; update(1 / 30); } return f(); };
    0`);
  const step = (sec) => run(`for (let i = 0; i < ${Math.round(sec * 30)}; i++) update(1 / 30); 0`);
  return { run, step, ctx };
}

// 1. Entry, the trip and the exit: a mixed squad in at one tunnel, out at another.
{
  console.log('\n== 1. Entry, trip and exit ==');
  const { run, step } = world(1);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2);
    var sq = group(['militia', 'militia', 'militia', 'rocket', 'skirm'], R, 2, 7).filter(routeUnit); var units0 = R.stats.units; var ids = sq.map((u) => u.id); var tIn = {};
    commandRoute(sq, T1, T2.id); stepUntil(() => { for (const u of sq) if (!u.alive && tIn[u.id] == null) tIn[u.id] = G.t; return sq.every((u) => !u.alive); }); 0`);
  check(run(`sq.length === 5 && sq.every((u) => !u.alive) && routeOf(R).net.length === 5 && routeOf(R).net.every((r) => r.go === T2.id)`), `a mixed squad of 5 walks up and goes in, queued for the other tunnel (${run('sq.map((u) => u.type).join(", ")')})`);
  run(`var lastIn = Math.max(...Object.values(tIn)); stepUntil(() => !routeOf(R).net.length, 20); 0`);
  check(run(`outs.length === 5 && outs.every((o) => o[2] === T2.id)`), 'all five come out at the destination tunnel');
  check(run(`outs.every((o, i) => o[0] - tIn[sq[i] ? ids[i] : 0] >= 0) && (() => { const recs = outs.map((o) => o[0]); const firstIn = Math.min(...Object.values(tIn)); return Math.min(...recs) - firstIn >= ROUTE.travel - 1e-6; })()`), `nobody out before the ${run('ROUTE.travel')} s trip (first in ${run('Math.min(...Object.values(tIn)).toFixed(2)')} s, first out ${run('outs[0][0].toFixed(2)')} s)`);
  check(run(`outs.slice(1).every((o, i) => o[0] - outs[i][0] >= ROUTE.gap - 1e-6)`), `one at a time, ${run('ROUTE.gap')} s apart or more (${run('outs.map((o) => o[0].toFixed(2)).join(" ")')})`);
  check(run(`mine(R).length === 5 && new Set(mine(R).map((u) => u.id)).size === 5 && mine(R).every((u) => near(u, T2)) && R.stats.units === units0`), 'five units out, none doubled, beside the exit; the side\'s trained count unchanged by the trip');
  check(run(`mine(R).every((u) => u.order.type === 'guard' && u.manual)`), 'they come out the player\'s, holding where they stand (no automatic system takes them over)');
}

// 2. Recharge: a unit's reload survives the trip; the Tunnel Reinforcements power recharges; Rapid Deployment shortens the trip.
{
  console.log('\n== 2. Recharge ==');
  const { run, step } = world(2);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2); var u = group(['rocket'], R, 2, 7)[0]; u.cd = 6; commandRoute([u], T1, T2.id); stepUntil(() => !u.alive); var cdIn = u.cd, tIn = G.t;
    stepUntil(() => outs.length === 1, 10); var o = G.byId.get(outs[0][3]); 0`);
  check(run(`!!o && Math.abs((o.cd + (G.t - tIn)) - cdIn) < 0.1`), `reload not reset by the trip: ${run('cdIn.toFixed(1)')} s left going in, ${run('o.cd.toFixed(1)')} s left coming out ${run('(G.t - tIn).toFixed(1)')} s later`);
  run(`genXp(R, 400); spendPoint(R, 'tunnel'); R.powers.tunnel = POWERS.tunnel.charge; var ok1 = launchPower(R, 'tunnel', T1.x, T1.y), c0 = R.powers.tunnel; var ok2 = launchPower(R, 'tunnel', T1.x, T1.y); 0`);
  check(run(`ok1 && !ok2 && c0 < POWERS.tunnel.charge`), 'Tunnel Reinforcements: launched, then refused at once (recharging)');
  run(`step(POWERS.tunnel.charge - 2); var early = powerReady(R, 'tunnel'); step(3); 0`);
  check(run(`!early && powerReady(R, 'tunnel')`), `its charge: ready again after ${run('POWERS.tunnel.charge')} s, not before`);
  check(run(`outs.filter((o) => o[1] === 'militia').length === POWERS.tunnel.squad[0] && tunnelUsed(R) === 0`), 'its militia came out once and took no place in the network');
  const rapid = run(`GEN_TREE.rebels.some((n) => n.id === 'rapid')`);
  if (rapid) {
    run(`spendPoint(R, 'rapid'); var w = group(['militia'], R, 2, 7)[0]; commandRoute([w], T1, T2.id); stepUntil(() => !w.alive); var r = routeOf(R).net.find((x) => x.type === 'militia' && !x.free); 0`);
    check(run(`genFlag(R, 'rapid') && !!r && Math.abs(r.at - G.t - ROUTE.travel * 0.5) < 0.05`), 'Rapid Deployment (doctrine): the trip is halved');
  }
}

// 3. Two networks: an enemy Rebel side and an allied Rebel side keep their own.
{
  console.log('\n== 3. Multiple networks ==');
  const { run, step } = world(3, [['rebels', 0], ['rebels', 1], ['rebels', 0]], 'lakes');
  run(`var F = G.teams[2]; var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2), ET = tun(E, 16, 2), FT = tun(F, 16, 10);
    var a = group(['militia', 'militia'], R, 2, 7), e = group(['militia'], E, 16, 7), f = group(['militia'], F, 18, 7);
    commandRoute(a, T1); commandRoute(e, ET); commandRoute(f, FT); stepUntil(() => a.every((u) => !u.alive) && !e[0].alive && !f[0].alive, 15); 0`);
  check(run(`routeOf(R).net.length === 2 && routeOf(E).net.length === 1 && routeOf(F).net.length === 1 && tunnelUsed(R) === 2 && tunnelUsed(E) === 1`), 'three Rebel sides, three networks: each counts only its own (2, 1, 1)');
  run(`var x = group(['militia'], R, 14, 7)[0]; commandRoute([x], ET); commandRoute([x], FT); step(4); 0`);
  check(run(`x.alive && routeOf(R).net.length === 2 && x.order.type !== 'route'`), 'a unit cannot go into an enemy\'s or an ally\'s tunnel');
  run(`commandTunnelOut(R, ET.id, 'all'); commandTunnelOut(R, FT.id, 'all'); commandTunnelOut(E, T1.id, 'all'); step(5); 0`);
  check(run(`routeOf(R).net.length === 2 && routeOf(R).net.every((r) => !r.go) && routeOf(E).net.length === 1 && !routeOf(E).net[0].go && !outs.length`), 'nobody can be called out at another side\'s tunnel, enemy or ally');
  run(`commandTunnelOut(R, T2.id, 'all'); commandTunnelOut(F, FT.id, 'all'); step(5); 0`);
  check(run(`outs.filter((o) => o[2] === T2.id).length === 2 && outs.filter((o) => o[2] === FT.id).length === 1 && routeOf(E).net.length === 1`), 'each side deploys its own at its own tunnel; the enemy\'s stays underground');
  check(run(`!G.over`), 'the battle still on (three sides)');
}

// 4. Destroyed entrances and destinations; units underground when tunnels fall.
{
  console.log('\n== 4. Destroyed tunnels ==');
  const { run, step } = world(4);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2), T3 = tun(R, 16, 2); var w = group(['militia', 'skirm'], R, 10, 9); commandRoute(w, T1); step(0.5); kill(T1, null); step(3); 0`);
  check(run(`w.every((u) => u.alive && u.order.type !== 'route') && !routeOf(R).net.length`), 'the entrance destroyed while they walk to it: they stop, alive, above ground');
  run(`var v = group(['militia', 'militia', 'militia'], R, 14, 7); commandRoute(v, T3, T2.id); stepUntil(() => v.every((u) => !u.alive), 15); var lost0 = R.stats.lost; kill(T2, null); step(5); 0`);
  check(run(`routeOf(R).net.length === 3 && routeOf(R).net.every((r) => !r.go) && R.stats.lost === lost0 && !outs.length`), 'the destination destroyed mid-trip: they stay underground, nobody lost');
  run(`commandTunnelOut(R, T3.id, 'all'); step(4); 0`);
  check(run(`!routeOf(R).net.length && outs.length === 3 && outs.every((o) => o[2] === T3.id)`), 'called out at the tunnel left: all three, once');
  run(`for (const u of mine(R)) u.alive = false; G.entities = G.entities.filter((e) => e.alive); var y = group(['militia', 'militia', 'skirm'], R, 14, 7); commandRoute(y, T3); stepUntil(() => y.every((u) => !u.alive), 15);
    commandTunnelOut(R, T3.id, 'all'); var lost1 = R.stats.lost, out1 = outs.length; kill(T3, null); step(5); 0`);
  check(run(`!routeOf(R).net.length && R.stats.lost - lost1 === 3 && outs.length === out1`), 'the last tunnel destroyed with 3 on their way out: all 3 lost, counted once, none comes out later');
  run(`var T4 = tun(R, 8, 2); step(5); 0`);
  check(run(`!routeOf(R).net.length && outs.length === out1`), 'a new tunnel afterwards: the lost do not come back');
}

// 5. Invalid destinations, directly and as an online order (netcore's contract).
{
  console.log('\n== 5. Invalid destinations ==');
  const { run, step } = world(5, [['rebels', 0], ['rebels', 1]]);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2), ET = tun(E, 16, 2); var pw = place = null; var plant = buildingsOf(R.id).find((b) => !b.def.route);
    var U = tun(R, 22, 9); U.buildT = 0.4; var cue0 = ET.routeIn; 0`);
  run(`var a = group(['militia'], R, 2, 7); commandRoute(a, U); step(3); 0`);
  check(run(`a[0].alive && a[0].order.type !== 'route'`), 'a tunnel still going up takes nobody');
  run(`var b = group(['militia', 'militia', 'militia', 'militia'], R, 2, 7); commandRoute([b[0]], T1, ET.id); commandRoute([b[1]], T1, plant.id); commandRoute([b[2]], T1, T1.id); commandRoute([b[3]], T1, 999999); stepUntil(() => b.every((u) => !u.alive), 15); step(5); 0`);
  check(run(`routeOf(R).net.length === 4 && routeOf(R).net.every((r) => !r.go) && !outs.length && ET.routeIn === cue0`), 'a destination that is an enemy tunnel, another building, the entrance itself or no entity: they wait underground; no cue on the enemy\'s tunnel');
  run(`U.buildT = 0.4; commandTunnelOut(R, U.id, 'all'); var goU = routeOf(R).net.some((r) => r.go); commandTunnelOut(R, plant.id, 'all'); commandTunnelOut(R, 999999, 'all'); step(4); 0`);
  check(run(`!goU && routeOf(R).net.length === 4 && !outs.length`), 'called out at a building that is not a tunnel, a missing id or an unfinished tunnel: nothing happens');
  // as online orders from side 0's player
  run(`var ref = (e) => ({ $e: e.id }); var c = group(['militia'], R, 2, 7)[0];
    var chk = (f, a) => NetCore.checkCommand(0, { f, a }); 0`);
  const r = run(`JSON.stringify({
    good: !!chk('commandRoute', [[ref(c)], ref(T1)]), goodTo: !!chk('commandRoute', [[ref(c)], ref(T1), T2.id]),
    enemyEntrance: !!chk('commandRoute', [[ref(c)], ref(ET)]), enemyTo: !!chk('commandRoute', [[ref(c)], ref(T1), ET.id]), plantTo: !!chk('commandRoute', [[ref(c)], ref(T1), plant.id]),
    junkTo: !!chk('commandRoute', [[ref(c)], ref(T1), 999999]), outEnemy: !!chk('commandTunnelOut', [{ $t: 0 }, ET.id, 'all']), outOwn: !!chk('commandTunnelOut', [{ $t: 0 }, T2.id, 'all']), holdEnemy: !!chk('commandTunnelHold', [{ $t: 0 }, ET.id, 'all']) })`);
  const o = JSON.parse(r);
  check(o.good && o.goodTo && o.outOwn && !o.enemyEntrance && !o.enemyTo && !o.plantTo && !o.junkTo && !o.outEnemy && !o.holdEnemy, `online orders: own tunnels pass; an enemy's tunnel (entrance, destination, call-out, hold), another building or a junk id as destination are dropped ${r}`);
}

// 6. Ownership: only the Rebels build tunnels; enemy units cannot use a Rebel tunnel; a captured tunnel.
{
  console.log('\n== 6. Ownership and faction ==');
  const { run, step } = world(6);
  check(run(`!available(E, 'route') && BUILD_DEFS.route.factions.join() === 'rebels'`), 'the Allies cannot build a Tunnel Network');
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2); var foe = group(['rifle'], E, 4, 8)[0]; foe.hold = true; commandRoute([foe], T1); step(3); 0`);
  check(run(`foe.alive && !routeOf(R).net.length && !(E.route && E.route.net && E.route.net.length)`), 'an enemy unit cannot be sent into a Rebel tunnel');
  run(`foe.alive = false; G.entities = G.entities.filter((e) => e.alive); var w = group(['militia', 'militia'], R, 2, 7); commandRoute(w, T1, T2.id); stepUntil(() => w.every((u) => !u.alive), 15); var lost0 = R.stats.lost;
    captureBuilding(T2, E); step(5); 0`);
  check(run(`T2.team === E.id && routeOf(R).net.length === 2 && routeOf(R).net.every((r) => !r.go) && R.stats.lost === lost0 && !outs.length`), 'their destination captured by the enemy mid-trip: back underground, nobody lost, nobody comes out on the enemy\'s side');
  run(`var cap = group(['rifle'], E, 26, 8)[0]; commandRoute([cap], T2); stepUntil(() => !cap.alive, 10); 0`);
  const capUse = run(`JSON.stringify({ captorUses: !cap.alive && !!(E.route && E.route.net && E.route.net.length === 1), rebelsStill: routeOf(R).net.length })`);
  console.log('  captured tunnel: ' + capUse + ' (the captor gets its own one-tunnel network, as any captured building works for its captor)');
  run(`kill(T1, null); step(2); 0`);
  check(run(`!routeOf(R).net.length && R.stats.lost - lost0 === 2`), 'the Rebels\' last own tunnel destroyed (the captured one no longer theirs): their 2 underground are lost');
}

// 7. Save and load mid-trip, against the same battle without the save.
function tripRun(save) {
  const { run, step } = world(7);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2); var sq = group(['militia', 'militia', 'skirm', 'rocket', 'militia', 'scrapjaw'], R, 2, 7).filter(routeUnit); sq[2].rank = 2; sq[2].hp = 61; sq[3].cd = 4;
    commandRoute(sq, T1, T2.id); stepUntil(() => sq.every((u) => !u.alive), 20); step(1.2); 0`);
  const mid = run(`JSON.stringify(routeOf(R).net.map((r) => [r.type, r.go === T2.id, +(r.at - G.t).toFixed(2)]))`);
  if (save) run(`(() => { const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; T1 = G.byId.get(T1.id); T2 = G.byId.get(T2.id); })(); 0`);
  run(`stepUntil(() => !routeOf(R).net.length, 20); step(1); 0`);
  return { mid, outs: run(`JSON.stringify(outs.map((o) => o.slice(0, 3)))`), units: run(`JSON.stringify(mine(R).map((u) => [u.type, Math.round(u.x), Math.round(u.y), Math.round(u.hp), u.rank, +(u.cd || 0).toFixed(2)]).sort())`) };
}
{
  console.log('\n== 7. Save and load ==');
  const a = tripRun(false), b = tripRun(true);
  check(a.mid === b.mid && JSON.parse(a.mid).length >= 4, `${JSON.parse(a.mid).length} underground at the save (type, queued for the exit, s left of the trip): ${a.mid}`);
  check(a.outs === b.outs, `saved and loaded mid-trip: the same units out at the same times at the same tunnel (${JSON.parse(b.outs).length})`);
  check(a.units === b.units, 'and the same units above ground afterwards (place, health, rank, reload)');
}

// 8. Determinism: the same battle twice (seeded), whole state hashed; the owner's and the opponent's online view.
function hashRun() {
  const { run, step } = world(8, [['rebels', 0], ['soviets', 1]]);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2), T3 = tun(R, 16, 10); var sq = group(['militia', 'militia', 'militia', 'skirm', 'rocket', 'scrapjaw', 'militia'], R, 2, 7).filter(routeUnit);
    var foes = group(['rifle', 'rifle', 'e3'].filter((k) => UNIT_DEFS[k]), E, 30, 8); commandRoute(sq.slice(0, 4), T1, T2.id); commandRoute(sq.slice(4), T1); step(6); commandTunnelOut(R, T3.id, 'all'); step(4); kill(T2, null); step(6); 0`);
  return run(`(() => { let h = 0; const s = JSON.stringify({ t: G.t.toFixed(4), net: routeOf(R).net, lost: R.stats.lost, outs, u: G.entities.filter((e) => e.alive).map((e) => [e.id, e.type, Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.hp * 100)]) });
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h + ':' + s.length; })()`);
}
{
  console.log('\n== 8. Determinism and online view ==');
  const h1 = hashRun(), h2 = hashRun();
  check(h1 === h2, `the same battle twice: identical state (${h1} / ${h2})`);
  const { run, step } = world(9, [['rebels', 0], ['allies', 1]]);
  run(`var T1 = tun(R, 2, 2), T2 = tun(R, 30, 2); var sq = group(['militia', 'militia'], R, 2, 7); commandRoute(sq, T1, T2.id); stepUntil(() => sq.every((u) => !u.alive), 15);
    var P0 = NetCore.peer(0, true), P1 = NetCore.peer(1, true), s0 = null, s1 = null; NetCore.hosting = true; NetCore.snapshots([P0, P1], (p, s) => { if (p === P0) s0 = s; else s1 = s; }); NetCore.hosting = false; 0`);
  check(run(`!!(s0 && s0.rt && s0.rt.net.length === 2) && !(s1 && s1.rt)`), 'online: the owner\'s snapshot carries its network (2 underground); the opponent\'s carries none');
  check(run(`typeof updateRoutes === 'function' && /G\\.remote/.test(String(update))`), 'only the simulating side (host or game server) runs the network; a guest shows the host\'s view');
}

// 9. Entry from beyond normal reach (the round 10 rule, kept by the network: world.js updateRouteEnter, routeLineClear): a unit that has
// settled, or is wedged (ROUTE.stuck), within 1.5 cells of a tunnel's reach goes in only with a clear line to it. Ported from the retired
// route-obstacle.js (it tested the old linked pair): a lone Militia 2-3.4 cells from the tunnel's edge, walls on its line (it can walk
// round), walled in all round (it never can), and wedged with a clear line (the stuck rule lets it in at once).
{
  console.log('\n== 9. Entry from beyond reach: walls and wedged units ==');
  for (const kind of ['behind', 'enclosed', 'wedged']) {
    const { run } = world(9);
    const s = run(`(() => { var H = tun(R, 18, 6); globalThis.H = H; const reach = CELL * (Math.max(H.w, H.h) / 2 + 1.2), WALL = WALLS.concrete.id;
      for (let a = 0; a < 32; a++) for (const f of [0.5, 0.9, 1.2]) {
        const ang = a * Math.PI / 16, c = cellOfPos(H.x + Math.cos(ang) * (reach + f * CELL), H.y + Math.sin(ang) * (reach + f * CELL));
        if (c < 0 || !freeCell(c)) continue;
        const p = cellCenter(c), dd = Math.hypot(p.x - H.x, p.y - H.y);
        if (dd <= reach + 0.2 * CELL || dd >= reach + 1.4 * CELL) continue;
        const x0 = H.cx * CELL + 1, y0 = H.cy * CELL + 1, ex = Math.min(Math.max(p.x, x0), x0 + H.w * CELL - 2), ey = Math.min(Math.max(p.y, y0), y0 + H.h * CELL - 2);
        const line = []; let bad = false;
        for (const [tx, ty] of [[H.x, H.y], [ex, ey]]) { const n = Math.ceil(Math.hypot(tx - p.x, ty - p.y) / (CELL / 4));
          for (let i = 1; i < n; i++) { const k = cellOfPos(p.x + (tx - p.x) * i / n, p.y + (ty - p.y) * i / n); if (G.bld[k] === H.id) break; if (k === c) continue;
            if (!freeCell(k)) { bad = true; break; } if (!line.includes(k)) line.push(k); } }
        if (bad || ('${kind}' === 'wedged' ? false : !line.length)) continue;
        const walls = '${kind}' === 'wedged' ? [] : line.slice();
        if ('${kind}' === 'enclosed') { const x = c % MAP, y = (c / MAP) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = idx(x + dx, y + dy); if (k !== c && G.bld[k] !== H.id && !walls.includes(k)) walls.push(k); } }
        for (const k of walls) if (!G.bld[k] && !G.block[k]) setWall(k, WALL, R.id, 300);
        const out = nearestFreeCell(cellOfPos(H.x, H.y + (Math.max(H.h, H.w) / 2 + 1) * CELL), 6), canGo = connected(c, out);
        if ('${kind}' === 'behind' && !canGo) { for (const k of walls) setWall(k, 0, 0, 0); continue; }
        if ('${kind}' === 'enclosed' && canGo) { for (const k of walls) setWall(k, 0, 0, 0); continue; }
        const u = addUnit('militia', R, p.x, p.y); setGuard(u, u.x, u.y);
        globalThis.T = u; globalThis.ent = null; const t0 = G.t;
        const re0 = routeEnter; routeEnter = function (team, w, P) { const lc = routeLineClear(w, P), d = Math.hypot(P.x - w.x, P.y - w.y); const r = re0.apply(this, arguments);
          if (r !== false && w === T && !ent) ent = { t: +(G.t - t0).toFixed(1), d: +(d / CELL).toFixed(2), clear: lc, inReach: d < reach }; return r; };
        commandRoute([u], H); return { d: +(dd / CELL).toFixed(2), reach: +(reach / CELL).toFixed(2), walls: walls.length };
      }
      return null; })()`);
    if (!s) { check(false, `${kind}: no spot found beside the tunnel`); continue; }
    const r = run(`(() => { const pin = ${kind === 'enclosed' ? 0 : 2}; let k = 0;
      for (let i = 0; i < ${kind === 'enclosed' ? 30 : 20} * 30; i++) { if (k++ < pin * 30 && T.alive && T.order.type === 'route') T.stuckN = Math.max(T.stuckN || 0, 1); update(1 / 30); }
      return { ent, wentIn: !!ent || !T.alive }; })()`);
    const e = r.ent, how = e ? `went in after ${e.t} s, ${e.d} cells off, line ${e.clear ? 'clear' : 'blocked'}${e.inReach ? ', within normal reach' : ''}` : 'never went in';
    const where = `(start ${s.d} cells from the centre, reach ${s.reach}, ${s.walls} wall pieces; ${how})`;
    if (kind === 'behind') check(!!e && (e.clear || e.inReach), `behind a wall it can walk round: not let in through the wall ${where}`);
    if (kind === 'enclosed') check(!r.wentIn, `walled in all round: never goes in, 30 s ${where}`);
    if (kind === 'wedged') check(!!e && e.clear && !e.inReach && e.t <= 1.5, `wedged with a clear line, beyond normal reach: the stuck rule lets it in at once ${where}`);
  }
}

console.log(`\n${passes} passed, ${fails} failed`);
console.log(fails ? 'FAIL' : 'PASS');
process.exitCode = fails ? 1 : 0;
