// Rebels prototype (headless, no browser): node tools/sim/rebels.js <repo> [minutes] [map] [seeds]
//   1. The Tunnel Network (since 2026-12-12; was the Hidden Routes' linked pair), staged: a transfer of 4 Militia and a Skirmisher
//      (each unit out exactly once, health and rank kept), sent straight back (no recharge), the destination destroyed underground
//      (back underground, then called out elsewhere), both tunnels destroyed (lost, counted), a blocked exit (they wait underground,
//      then come out), save and continue mid-transfer (freeze/thaw), and the whole-map snapshots a replay or an online copy gets.
//   2. Computer battles on one map: Allies v Soviets (the regression check), then Rebels v Allies and Rebels v Soviets, both
//      ways round: who won, when, what the Rebels built and mined, errors.
// Ends PASS or FAIL.
const vm = require('vm');
const [root, mins = '30', map = 'bridge', seedsArg = '1'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };

// --- 1. Hidden Routes ---------------------------------------------------------------------------
function routeWorld() {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', 4242, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: true }]);
    G.me = 0; G.teams[1].isAI = false; G.teams[1].auto = false;   // (no computer moves: a quiet staged field)
    var R = G.teams[0], mine = () => unitsOf(0).filter((u) => u.type !== 'technician' && !u.escaped), cy = buildingsOf(0)[0];
    // Two posts: one beside the base, one 30 cells toward the middle (uncovered for the test)
    var P1 = addBuilding('route', R, cy.cx + 5, cy.cy + 5); P1.buildT = 1;
    var tx = Math.round(cy.cx + (MID - cy.cx) * 0.5), ty = Math.round(cy.cy + (MID - cy.cy) * 0.5);
    var spot = null;
    for (let r = 0; r < 20 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = tx + dx, y = ty + dy; let free = true;
      for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) { const c = idx(x + i, y + j); if (!inMap(x + i, y + j) || G.block[c] || G.bld[c] || G.terr[c] === 4 || G.terr[c] === 5 || G.ore[c]) free = false; }
      if (free) spot = [x, y];
    }
    var P2 = addBuilding('route', R, spot[0], spot[1]); P2.buildT = 1;
    for (const e of G.entities) if (e.kind === 'unit' && e.alive && e.team === 0) e.alive = false;   // (the starting Militia out of the way)
    function squad() { const out = []; for (let i = 0; i < 4; i++) { const u = addUnit('militia', R, P1.x - 60 + i * 14, P1.y + 70); out.push(u); } const s = addUnit('skirm', R, P1.x + 40, P1.y + 80); out.push(s); for (const u of out) u.sq = 1; return out; }
    0`);
  const step = (sec) => { for (let i = 0; i < sec * 30; i++) ctx.get('update')(1 / 30); };
  return { ctx, run, step };
}
// Rewritten 2026-12-20 for the Tunnel Network (docs/NOTES.md "Tunnel Network: the Route Posts' overhaul", 2026-12-12): the linked
// pair's gather, transfer and 45 s recharge are gone; one shared network per side (team.route.net, one record a unit), sent with a
// destination (`to`) they come out there by themselves; no cooldown; a destination lost: back underground (go = 0) until called out
// elsewhere; the last tunnel lost: everyone underground lost and counted; no free exit cell: they wait underground (R.blk). The wider
// audit: tools/sim/tunnel-network.js (59 checks) and rebel-expansion.js tunnel.
function routes() {
  console.log('Tunnel Network');
  const net = `R.route && R.route.net ? R.route.net.length : 0`;
  // (all five in: the moment the last one goes underground, before the first is due out ROUTE.travel s after going in)
  const allIn = (run, step) => { for (let i = 0; i < 150 && run(net) < 5; i++) step(0.1); return run(net); };
  // A transfer
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); sq[0].hp = 23; sq[0].rank = 2; var ids0 = sq.map((u) => u.id); var lost0 = R.stats.lost, units0 = R.stats.units; commandRoute(sq, P1, P2.id); 0`);
    step(25);
    const r = run(`({ gone: ids0.every((id) => !G.byId.get(id) || !G.byId.get(id).alive), near2: mine().filter((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).map((u) => [u.type, u.hp, u.rank || 0]),
      all: mine().length, under: ${net}, lost: R.stats.lost - lost0, units: R.stats.units - units0 })`);
    ok(r.gone && r.near2.length === 5 && r.all === 5, `4 Militia and a Skirmisher out at the far tunnel, each once (${JSON.stringify(r.near2)})`);
    ok(r.near2.some((x) => x[0] === 'militia' && x[1] === 23 && x[2] === 2), 'health and rank kept');
    ok(!r.under && r.lost === 0 && r.units === 0, 'nothing left in the network, no losses, not counted as new units');
    // Sent straight back: no recharge any more (the pair's 45 s cooldown went with the overhaul)
    run(`var back = mine(); commandRoute(back, P2, P1.id); 0`);
    step(25);
    const b = run(`({ nearP1: mine().filter((u) => Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length, all: mine().length, under: ${net} })`);
    ok(b.nearP1 === 5 && b.all === 5 && !b.under, `sent straight back, no recharge: all 5 out at the first tunnel within 25 s (${JSON.stringify(b)})`);
  }
  // The destination destroyed while they are underground: back underground (not lost), then called out at the other tunnel
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1, P2.id); 0`);
    allIn(run, step); ok(run(`${net} === 5 && R.route.net.every((r) => r.go === P2.id)`), 'all 5 underground, queued for the far tunnel');
    run(`kill(P2); for (const u of unitsOf(0)) u.escaped = true; 0`);
    step(5);
    const h = run(`({ under: ${net}, queued: R.route.net.filter((r) => r.go).length, lost: R.stats.lost, out: mine().length })`);
    ok(h.under === 5 && h.queued === 0 && h.lost === 0 && h.out === 0, `destination destroyed: all 5 stay underground, no longer queued, none lost (${JSON.stringify(h)})`);
    run(`commandTunnelOut(R, P1.id, 'all'); 0`);
    step(10);
    const r = run(`({ near1: mine().filter((u) => Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length, all: mine().length, lost: R.stats.lost, left: ${net} })`);
    ok(r.near1 === 5 && r.all === 5 && r.lost === 0 && !r.left, `called out at the remaining tunnel: all 5 out there (${JSON.stringify(r)})`);
  }
  // Both tunnels destroyed: the last one gone, everyone underground is lost and counted
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1, P2.id); 0`);
    allIn(run, step); ok(run(`${net} === 5`), 'underground');
    run(`kill(P1); kill(P2); for (const u of unitsOf(0)) u.escaped = true; 0`);
    step(15);
    const r = run(`({ all: mine().length, lost: R.stats.lost, left: ${net} })`);
    ok(r.all === 0 && r.lost === 5 && !r.left, `both tunnels destroyed: all 5 lost and counted (${JSON.stringify(r)})`);
  }
  // Blocked exit: they wait underground (EXIT OBSTRUCTED), and come out once it is clear
  {
    const { run, step } = routeWorld();
    run(`var blocked = []; for (let y = P2.cy - 3; y < P2.cy + P2.h + 3; y++) for (let x = P2.cx - 3; x < P2.cx + P2.w + 3; x++) { const c = idx(x, y); if (!G.bld[c] && !G.block[c]) { G.block[c] = 1; blocked.push(c); } }
      var sq = squad(); commandRoute(sq, P1, P2.id); 0`);
    step(16);
    const a = run(`({ out: mine().length, waiting: ${net}, blk: !!R.route.blk[P2.id] })`);
    ok(a.out === 0 && a.waiting === 5 && a.blk, `exit blocked: all 5 wait underground, the exit marked obstructed (${JSON.stringify(a)})`);
    step(30);
    const a2 = run(`({ out: mine().length, waiting: ${net}, lost: R.stats.lost })`);
    ok(a2.out === 0 && a2.waiting === 5 && a2.lost === 0, `still blocked 30 s later: still safe underground (${JSON.stringify(a2)})`);
    run(`for (const c of blocked) G.block[c] = 0; 0`);
    step(10);
    const r = run(`({ near2: mine().filter((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).length, all: mine().length, lost: R.stats.lost, left: ${net}, blk: !!R.route.blk[P2.id] })`);
    ok(r.near2 === 5 && r.all === 5 && r.lost === 0 && !r.left && !r.blk, `cleared: all 5 come out at the far tunnel (${JSON.stringify(r)})`);
  }
  // Save and continue mid-transfer
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1, P2.id); 0`);
    allIn(run, step);
    run(`var st = SaveGame.freeze(G), inside = ${net}; SaveGame.adopt(st, MAP); R = G.teams[0]; P2 = G.byId.get(P2.id); 0`);
    step(15);
    const r = run(`({ inside, near2: mine().filter((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).length, all: mine().length })`);
    ok(r.inside === 5 && r.near2 === 5 && r.all === 5, `saved and continued underground: all 5 come out once (${JSON.stringify(r)})`);
  }
  // Snapshots (what a replay records and an online copy is sent)
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); var ids0 = sq.map((u) => u.id); var P = NetCore.peer(1, true); P.all = true; var removed = {}, added = {}, seenIds = new Set();
      function snap() { NetCore.snapshots([P], (p, s) => { for (const id of s.r) removed[id] = (removed[id] || 0) + 1; for (const id in s.e) if (!seenIds.has(+id)) { seenIds.add(+id); added[id] = (added[id] || 0) + 1; } }); }
      snap(); var before = new Set(seenIds); commandRoute(sq, P1, P2.id); 0`);
    for (let i = 0; i < 25 * 2; i++) { step(0.5); run('snap(); 0'); }
    const r = run(`({ rem: ids0.map((id) => removed[id] || 0), newIds: [...seenIds].filter((id) => !before.has(id) && G.byId.get(id) && G.byId.get(id).kind === 'unit' && G.byId.get(id).team === 0), twice: Object.values(added).some((n) => n > 1) })`);
    ok(r.rem.every((n) => n === 1), `each unit that went in is removed from the snapshots once (${r.rem})`);
    ok(r.newIds.length === 5 && !r.twice, `5 new units added once each as they come out (${r.newIds.length})`);
  }
}

// --- 2. Computer battles -----------------------------------------------------------------------------
function battle(a, b, seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('${a}', 'normal', ${seed}, 0, false, '${map}', [{ faction: '${a}', ally: 0, ai: true, diff: 'normal' }, { faction: '${b}', ally: 1, ai: true, diff: 'normal' }]); ${process.env.OPS_TIME ? 'BUILD_DEFS.ops.time = ' + (+process.env.OPS_TIME) + '; ' : ''}for (const t of G.teams) t.auto = true; G.me = -1;
    var made = [{}, {}], first = [{}, {}]; var add0 = addUnit; addUnit = function (type, team, x, y) { const u = add0(type, team, x, y); made[team.id][type] = (made[team.id][type] || 0) + 1; if (first[team.id][type] === undefined) first[team.id][type] = Math.round(G.t); return u; };
    var add1 = addBuilding; addBuilding = function (type, team, x, y) { const b = add1.apply(null, arguments); if (first[team.id]['B' + type] === undefined) first[team.id]['B' + type] = Math.round(G.t); return b; }; 0`);
  const t0 = Date.now();
  let err = null;
  try { for (let i = 0; i < +mins * 60 * 30 && !run('G.over'); i++) ctx.get('update')(1 / 30); } catch (e) { err = e.stack.split('\n').slice(0, 3).join(' | '); }
  const r = run(`({ t: Math.round(G.t / 6) / 10, winner: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join() : 'none',
    sides: G.teams.map((t) => ({ f: t.faction, units: unitsOf(t.id).length, blds: buildingsOf(t.id).length, killed: t.stats.killed, lost: t.stats.lost, mined: Math.round(t.stats.harvested), waves: G.log.waves[t.id], push: (G.log.events.find((e) => e.kind === 'mortarPush' && e.team === t.id) || null), first: { mortar: first[t.id].mortar, dome: first[t.id].Bdome, ops: first[t.id].Bops, factory: first[t.id].Bfactory, rtruck: first[t.id].rtruck }, radar: typeof hasRadar === 'function' ? hasRadar(t) : null, made: made[t.id] })) })`);
  return Object.assign(r, { cpu: Math.round((Date.now() - t0) / 1000), err });
}
function battles() {
  console.log(`Computer battles (Normal, ${map}, up to ${mins} min)`);
  const pairs = process.env.PAIRS ? process.env.PAIRS.split(',').map((p) => p.split(':')) : [['allies', 'soviets'], ['rebels', 'allies'], ['allies', 'rebels'], ['rebels', 'soviets'], ['soviets', 'rebels']];
  for (let s = 0; s < +seedsArg; s++) for (const [a, b] of pairs) {
    const r = battle(a, b, 900 + s * 7919);
    console.log('  ' + JSON.stringify(r));
    ok(!r.err, `${a} v ${b}: no errors`);
    for (const side of r.sides) if (side.f === 'rebels') {
      const roster = ['militia', 'rcrew', 'skirm', 'scrapjaw', 'mortar'].filter((k) => side.made && side.made[k]);
      ok(side.mined > 0, `${a} v ${b}: the Rebels mined ore ($${side.mined})`);
      ok(roster.length >= 4, `${a} v ${b}: the Rebels built ${roster.join(', ')}`);
    }
  }
}

// --- 3. The no-power, Radar Truck spec (2026-12-04): skipped on a tree without it (the prototype, for the mortar timing) ---
function spec() {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  if (!run('!!BUILD_DEFS.ops')) { console.log('Spec: (not in this tree)'); return; }
  console.log('No power, Radar Truck, Operations Compound');
  run(`newWorld('rebels', 'normal', 4242, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: true }]);
    G.me = 0; G.teams[1].isAI = false; G.teams[1].auto = false; var R = G.teams[0], cy = buildingsOf(0)[0]; 0`);
  const step = (sec) => { for (let i = 0; i < sec * 30; i++) ctx.get('update')(1 / 30); };
  ok(run(`!available(R, 'power') && !available(R, 'apower') && !available(R, 'dome')`), 'no Power Plants or Radar Dome for the Rebels');
  ok(run(`available(R, 'refinery') && available(R, 'barracks')`), 'Ore Yard and Barracks need only the Field Headquarters');
  ok(run(`nameOf('factory', 'rebels') === 'Vehicle Works' && nameOf('cy', 'rebels') === 'Field Headquarters' && nameOf('factory', 'allies') === 'War Factory'`), 'Rebel names for shared structures');
  run(`for (const [t, dx] of [['barracks', 5], ['route', 9], ['pillbox', 13], ['aagun', 15], ['factory', -9]]) addBuilding(t, R, cy.cx + dx, cy.cy + 5).buildT = 1; updatePower(); 0`);
  ok(run(`!R.low && R.power.use === 0`), 'structures and defences run without power (never low)');
  ok(run(`available(R, 'remp') && !available(R, 'pillbox') && !available(R, 'aagun') && BUILD_DEFS.remp.cost === 800 && BUILD_DEFS.remp.hp === 400 && BUILD_DEFS.remp.power === 0 && BUILD_DEFS.remp.camo && BUILD_DEFS.remp.crew.n === 3 && BUILD_DEFS.remp.crew.type === 'rcrew'`), 'Crewed Rocket Emplacement (camouflaged, three Rocket Crews), no Pillbox or AA Gun for the Rebels (round 11)');
  ok(run(`available(R, 'ops') && !available(R, 'mortar')`), 'Operations Compound open with a Vehicle Works; Mortar Truck not yet');
  run(`addBuilding('ops', R, cy.cx - 9, cy.cy - 6).buildT = 1; 0`);
  ok(run(`available(R, 'mortar') && available(R, 'rtruck')`), 'Mortar Truck open with Vehicle Works + Operations Compound; Radar Truck at the Vehicle Works');
  ok(run(`!hasRadar(R)`), 'no radar without a Radar Truck');
  run(`var T = addUnit('rtruck', R, cy.x + 80, cy.y + 80); 0`);
  // (Since the Tunnel Network, 2026-12-12, "all standard Rebel units in, vehicles included": the Radar Truck and the Scrapjaw use it.)
  ok(run(`hasRadar(R) && routeUnit(T) && !T.def.weapon`), 'a Radar Truck gives radar, is unarmed and can use the Tunnel Network');
  run(`var SJ = addUnit('scrapjaw', R, cy.x + 110, cy.y + 80); 0`);
  ok(run(`routeUnit(SJ) && routeSlots(SJ) === 3 && available(R, 'scrapjaw') && SJ.def.weapon.wh === 'AP' && !SJ.def.fixed && SJ.def.armor === 'heavy'`), 'the Scrapjaw: built at the Vehicle Works, a turning gun with tank shells, heavy armour, three places in the Tunnel Network');
  run(`kill(SJ); 0`);
  run(`kill(T); 0`); step(1);
  ok(run(`!hasRadar(R)`), 'losing the last truck takes the radar off');
  run(`addUnit('rtruck', R, cy.x + 80, cy.y + 80); 0`);
  ok(run(`hasRadar(R)`), 'a replacement brings it back');
  // The AI replaces a lost truck
  run(`R.isAI = true; R.auto = true; R.credits = 5000; for (const u of unitsOf(0)) if (u.def.radar) kill(u); 0`);
  step(40);
  ok(run(`unitsOf(0).some((u) => u.def.radar)`), 'the computer builds a new Radar Truck after losing its last');
  ok(run(`G.teams[1].faction !== 'rebels' && available(G.teams[1], 'power') && !available(G.teams[1], 'rtruck')`), 'Allies unchanged: Power Plants, no Radar Truck');
}

if (!process.env.BATTLES_ONLY) { routes(); spec(); }
battles();
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
