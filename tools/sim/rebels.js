// Rebels prototype (headless, no browser): node tools/sim/rebels.js <repo> [minutes] [map] [seeds]
//   1. Hidden Routes, staged: a transfer of 4 Militia and a Skirmisher (each unit out exactly once, health and rank kept, the
//      cooldown), units sent while it recharges wait, an exit destroyed underground (back out of the entrance), both posts
//      destroyed (lost, counted), a blocked exit (the rest wait, then turn back), save and continue mid-transfer (freeze/thaw),
//      and the whole-map snapshots a replay or an online copy gets (each transferred unit removed once, its new self added once).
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
function routes() {
  console.log('Hidden Routes');
  // A transfer
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); sq[0].hp = 23; sq[0].rank = 2; var ids0 = sq.map((u) => u.id); var lost0 = R.stats.lost, units0 = R.stats.units; commandRoute(sq, P1); 0`);
    step(25);
    const r = run(`({ gone: ids0.every((id) => !G.byId.get(id) || !G.byId.get(id).alive), near2: mine().filter((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).map((u) => [u.type, u.hp, u.rank || 0]),
      all: mine().length, transit: R.route.transit.length, gather: !!R.route.gather, ready: Math.round(R.route.ready - G.t), lost: R.stats.lost - lost0, units: R.stats.units - units0 })`);
    ok(r.gone && r.near2.length === 5 && r.all === 5, `4 Militia and a Skirmisher out at the far post, each once (${JSON.stringify(r.near2)})`);
    ok(r.near2.some((x) => x[0] === 'militia' && x[1] === 23 && x[2] === 2), 'health and rank kept');
    ok(!r.transit && !r.gather && r.lost === 0 && r.units === 0, 'nothing left in the route, no losses, not counted as new units');
    ok(r.ready > 0 && r.ready <= 45, `cooldown running (${r.ready} s left)`);
    // Sent back while it recharges: they wait by P2, then go once ready
    run(`var back = mine(); commandRoute(back, P2); 0`);
    step(5);
    const w = run(`({ waiting: mine().filter((u) => u.order.type === 'route').length, inside: R.route.transit.length + (R.route.gather ? 1 : 0) })`);
    ok(w.waiting === 5 && w.inside === 0, 'sent while recharging: they wait by the post');
    step(45);
    const b = run(`({ nearP1: mine().filter((u) => Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length, all: mine().length })`);
    ok(b.nearP1 === 5 && b.all === 5, 'once recharged they go through, back to the first post');
  }
  // Exit destroyed underground
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1); 0`);
    step(5); ok(run('R.route.transit.length === 1 && R.route.transit[0].units.length === 5'), 'all 5 underground');
    run(`kill(P2); for (const u of unitsOf(0)) u.escaped = true; 0`);
    step(15);
    const r = run(`({ near1: mine().filter((u) => Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length, all: mine().length, lost: R.stats.lost, left: R.route.transit.length })`);
    ok(r.near1 === 5 && r.all === 5 && r.lost === 0 && !r.left, `exit destroyed underground: all 5 back out of the entrance (${JSON.stringify(r)})`);
  }
  // Both posts destroyed
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1); 0`);
    step(5); ok(run('R.route.transit.length === 1'), 'underground');
    run(`kill(P1); kill(P2); for (const u of unitsOf(0)) u.escaped = true; 0`);
    step(15);
    const r = run(`({ all: mine().length, lost: R.stats.lost, left: R.route.transit.length + (R.route.gather ? 1 : 0) })`);
    ok(r.all === 0 && r.lost === 5 && !r.left, `both posts destroyed: all 5 lost and counted (${JSON.stringify(r)})`);
  }
  // Blocked exit
  {
    const { run, step } = routeWorld();
    run(`for (let y = P2.cy - 2; y < P2.cy + P2.h + 2; y++) for (let x = P2.cx - 2; x < P2.cx + P2.w + 2; x++) { const c = idx(x, y); if (!G.bld[c]) G.block[c] = 1; }
      var sq = squad(); commandRoute(sq, P1); 0`);
    step(16);
    const a = run(`({ out: mine().length, waiting: R.route.transit.reduce((s, t) => s + t.units.length, 0) })`);
    ok(a.out === 0 && a.waiting === 5, `exit blocked: all 5 wait underground (${JSON.stringify(a)})`);
    step(30);
    const r = run(`({ near1: mine().filter((u) => Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length, all: mine().length, lost: R.stats.lost })`);
    ok(r.near1 === 5 && r.all === 5 && r.lost === 0, `still blocked after ${20} s: they turn back and come out of the entrance (${JSON.stringify(r)})`);
  }
  // Save and continue mid-transfer
  {
    const { ctx, run, step } = routeWorld();
    run(`var sq = squad(); commandRoute(sq, P1); 0`);
    step(5);
    run(`var st = SaveGame.freeze(G), inside = R.route.transit.reduce((s, t) => s + t.units.length, 0); SaveGame.adopt(st, MAP); R = G.teams[0]; P2 = G.byId.get(P2.id); 0`);
    step(15);
    const r = run(`({ inside, near2: mine().filter((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).length, all: mine().length })`);
    ok(r.inside === 5 && r.near2 === 5 && r.all === 5, `saved and continued underground: all 5 come out once (${JSON.stringify(r)})`);
  }
  // Snapshots (what a replay records and an online copy is sent)
  {
    const { run, step } = routeWorld();
    run(`var sq = squad(); var ids0 = sq.map((u) => u.id); var P = NetCore.peer(1, true); P.all = true; var removed = {}, added = {}, seenIds = new Set();
      function snap() { NetCore.snapshots([P], (p, s) => { for (const id of s.r) removed[id] = (removed[id] || 0) + 1; for (const id in s.e) if (!seenIds.has(+id)) { seenIds.add(+id); added[id] = (added[id] || 0) + 1; } }); }
      snap(); var before = new Set(seenIds); commandRoute(sq, P1); 0`);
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
  ok(run(`available(R, 'remp') && available(R, 'pillbox') && !available(R, 'aagun') && BUILD_DEFS.remp.cost === 800 && BUILD_DEFS.remp.hp === 400 && BUILD_DEFS.remp.weapon.range === 195 && BUILD_DEFS.remp.weapon.ground === false && BUILD_DEFS.remp.power === 0`), 'Rocket Emplacement in place of the AA Gun ($800, 400 HP, range 195, air only, no power); Pillbox kept');
  ok(run(`(() => { const a = BUILD_DEFS.aagun.weapon, r = BUILD_DEFS.remp.weapon; return a.dmg / a.rof === r.dmg / r.rof && a.wh === r.wh; })()`), 'Rocket Emplacement: the AA Gun damage output');
  ok(run(`available(R, 'ops') && !available(R, 'mortar')`), 'Operations Compound open with a Vehicle Works; Mortar Truck not yet');
  run(`addBuilding('ops', R, cy.cx - 9, cy.cy - 6).buildT = 1; 0`);
  ok(run(`available(R, 'mortar') && available(R, 'rtruck')`), 'Mortar Truck open with Vehicle Works + Operations Compound; Radar Truck at the Vehicle Works');
  ok(run(`!hasRadar(R)`), 'no radar without a Radar Truck');
  run(`var T = addUnit('rtruck', R, cy.x + 80, cy.y + 80); 0`);
  ok(run(`hasRadar(R) && !routeUnit(T) && !T.def.weapon`), 'a Radar Truck gives radar, is unarmed and stays out of Hidden Routes');
  run(`var SJ = addUnit('scrapjaw', R, cy.x + 110, cy.y + 80); 0`);
  ok(run(`!routeUnit(SJ) && available(R, 'scrapjaw') && SJ.def.weapon.wh === 'AP' && !SJ.def.fixed && SJ.def.armor === 'heavy'`), 'the Scrapjaw: built at the Vehicle Works, a turning gun with tank shells, heavy armour, kept out of Hidden Routes');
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
