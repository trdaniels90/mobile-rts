// Ships (naval units): the Naval Yard and Submarine Pen stand only in open water, ships stay on the water, a Gunboat finds and
// sinks a submerged Submarine with depth charges, torpedoes hit only ships and structures in the water, a ship never chases what
// it cannot reach, the Transport carries soldiers and vehicles across and puts them ashore, a forged order is refused, and the
// computer builds a yard and a fleet on its own. Headless. node tools/sim/naval.js <repo> [map] [minutes of the computer game]
const vm = require('vm');
const [root, map = 'twinlakes', mins = '20'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const out = {};
{
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('allies', 'normal', 7, 0, false, '${map}'); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; } 0`);
  Object.assign(out, JSON.parse(run(`(() => {
    const step = (s, f) => { for (let i = 0; i < s * 30; i++) { update(1 / 30); if (f) f(); } };
    const me = G.teams[0], foe = G.teams[1], r = {}, N = navCells();
    for (const t of G.teams) t.credits = 1e6;
    for (const c of G.fog[0].keys()) { G.fog[0][c] = 2; G.fog[1][c] = 2; }
    // The biggest water and a 3 x 3 spot in it next to land, near side 0.
    const big = N.sizes.indexOf(Math.max(...N.sizes.slice(1)));
    const cy0 = buildingsOf(0).find((b) => b.type === 'cy');
    let spot = null, bd = Infinity;
    for (let y = 2; y < MAP - 5; y++) for (let x = 2; x < MAP - 5; x++) {
      let ok = true; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3; i++) if (!N.cells[idx(x + i, y + j)] || N.body[idx(x + i, y + j)] !== big) ok = false;
      if (!ok) continue;
      let shore = false; for (let j = -2; j < 5; j++) for (let i = -2; i < 5; i++) if (inMap(x + i, y + j) && !N.cells[idx(x + i, y + j)] && !G.block[idx(x + i, y + j)]) shore = true;
      const d = Math.hypot(x - cy0.cx, y - cy0.cy);
      if (shore && d < bd) { bd = d; spot = { x, y }; }
    }
    r.bodies = N.sizes.length - 1; r.bigBody = N.sizes[big];
    r.yardNeeds = [available(me, 'navyard'), available(foe, 'subpen')];   // only a Construction Yard so far: not yet
    // A Power Plant on the shore beside the spot brings it into reach.
    let pw = null;
    for (let k = 0; k < 400 && !pw; k++) { const a = Math.random() * 7, rr = 3 + Math.random() * 5, x = Math.round(spot.x + Math.cos(a) * rr), y = Math.round(spot.y + Math.sin(a) * rr);
      if (inMap(x, y) && x > 1 && y > 1) { let ok = true; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const c = idx(x + i, y + j); if (G.block[c] || G.bld[c] || G.ore[c]) ok = false; } if (ok) { pw = addBuilding('power', me, x, y); pw.buildT = 1; } } }
    updatePower();
    r.yardAfterPower = available(me, 'navyard') && !available(me, 'subpen') && UNIT_DEFS.sub.factions.join() === 'soviets';
    r.placeWater = canPlace(me, 'navyard', spot.x, spot.y, 0);
    r.placeLandRefused = !canPlace(me, 'navyard', pw.cx, pw.cy + 3, 0) && !canPlace(me, 'power', spot.x, spot.y, 0);
    me.queues.structure = { type: 'navyard', progress: 1, spent: 1000, ready: true };
    const yard = placeStructure(me, 'navyard', spot.x, spot.y); step(3);
    r.yardPlaced = !!yard && yard.exitCell >= 0 && N.cells[yard.exitCell] === 1;
    // Production: each ship comes out on the water.
    r.queue = startProduction(me, 'gunboat') === null && me.queues.naval.length === 1;
    step(25);
    const gb = unitsOf(0).find((u) => u.type === 'gunboat');
    r.built = !!gb && N.cells[cellOfPos(gb.x, gb.y)] === 1;
    // Sailing: across the lake to its far end; every step on open water.
    let far = null, fd = 0;
    for (let c = 0; c < NCELLS; c++) if (N.body[c] === big && !G.bld[c]) { const p = cellCenter(c), d = Math.hypot(p.x - gb.x, p.y - gb.y); if (d > fd && d < CELL * 45) { fd = d; far = p; } }
    let dry = 0;
    commandMove([gb], far.x, far.y);
    step(60, () => { if (!N.cells[cellOfPos(gb.x, gb.y)]) dry++; });
    r.sailed = Math.round(Math.hypot(gb.x - far.x, gb.y - far.y) / CELL); r.dryCells = dry;
    // Ordered inland: it goes to the nearest water instead.
    commandMove([gb], cy0.x, cy0.y); step(30, () => { if (!N.cells[cellOfPos(gb.x, gb.y)]) dry++; });
    r.inlandStaysWet = dry === 0;
    // Submarine against Gunboat. The sub is hidden from side 0 until near; it torpedoes the Gunboat; depth charges sink it.
    let sp = null; for (let c = 0; c < NCELLS && !sp; c++) { const p = cellCenter(c), d = Math.hypot(p.x - gb.x, p.y - gb.y); if (N.body[c] === shipBody(gb) && navFree(c) && d > SUB_DETECT + CELL * 1.5 && d < CELL * 9 && distTo(p, yard) > SUB_DETECT + CELL * 2) sp = p; }
    const sub = addUnit('sub', foe, sp.x, sp.y); setGuard(sub, sp.x, sp.y);
    step(0.5);
    r.subHiddenFar = Math.hypot(sub.x - gb.x, sub.y - gb.y) > SUB_DETECT ? camoHidden(sub, 0) : 'near';
    r.rifleCannotHitSub = !canHit(UNIT_DEFS.rifle.weapon, sub) && !canHit(UNIT_DEFS.gunboat.weapon, sub) && canHit(UNIT_DEFS.gunboat.weapon2, sub);
    r.torpedoNaval = canHit(UNIT_DEFS.sub.weapon, gb) && !canHit(UNIT_DEFS.sub.weapon, cy0) && canHit(UNIT_DEFS.sub.weapon, yard);
    const gbHp0 = gb.hp;
    gb.hp = gb.maxHp = 5000;   // (so the fight lasts long enough to see both sides)
    commandMove([gb], sub.x, sub.y);
    let seen = false; step(40, () => { if (!camoHidden(sub, 0)) seen = true; });
    r.subSpotted = seen; r.subSunk = !sub.alive; r.gunboatHit = gb.hp < 5000; r.subDist = Math.round(Math.hypot(sub.x - gb.x, sub.y - gb.y)); r.subWhy = [shipBody(sub), shipBody(gb), sub.exposed, gb.order.type, !!gb.target, sub.target && sub.target.id === gb.id, Math.round(gb.x), Math.round(gb.y), Math.round(sub.x), Math.round(sub.y)];
    r.sinkFx = G.effects.some((f) => f.type === 'sink') || !sub.alive;
    // A ship does not go after a structure it cannot reach from its water.
    const ecy = buildingsOf(1).find((b) => b.type === 'cy');
    r.cannotReachFoeYard = !shipReach(gb, ecy, gb.def.weapon);
    // Transport: two tanks and three riflemen board from the shore, it sails, they land on the far side.
    const lst = addUnit('lst', me, yard.x, (yard.cy + yard.h) * CELL + CELL); { const s = waterSpot(yard.x, yard.y, 5, shipBody(gb)); lst.x = s.x; lst.y = s.y; }
    setGuard(lst, lst.x, lst.y);
    const shore = nearestFreeCell(cellOfPos(lst.x, lst.y), 8), sc = cellCenter(shore);
    const crew = [addUnit('mtank', me, sc.x, sc.y), addUnit('ltank', me, sc.x + 8, sc.y), addUnit('rifle', me, sc.x, sc.y + 8), addUnit('rifle', me, sc.x + 6, sc.y + 6), addUnit('rifle', me, sc.x - 6, sc.y - 6), addUnit('rifle', me, sc.x - 8, sc.y), addUnit('rifle', me, sc.x + 8, sc.y + 8), addUnit('rifle', me, sc.x - 8, sc.y + 8), addUnit('rifle', me, sc.x + 8, sc.y - 8), addUnit('rifle', me, sc.x - 8, sc.y - 8)];
    for (const u of crew) setGuard(u, u.x, u.y);
    commandBoard(crew, lst); step(30);
    r.ferryAboard = (lst.cargo || []).length; r.ferryVehicles = (lst.cargo || []).filter((c) => UNIT_DEFS[c.type].cls === 'veh').length; r.ferryLeftOut = crew.filter((u) => u.alive).length; r.leftWhy = crew.filter((u) => u.alive).map((u) => [u.type, u.order.type, Math.round(Math.hypot(u.x - lst.x, u.y - lst.y)), !!u.dest, u.needPath]);
    // Out in the middle: unload refused (no shore); then to a far shore and unload there.
    let mid = null, md = -1; for (let c = 0; c < NCELLS; c++) if (N.body[c] === big && G.terr[c] === 4) { let open = 0; const x = cellX(c), y = cellY(c); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (inMap(x + i, y + j) && G.terr[idx(x + i, y + j)] === 4) open++; if (open === 49 && Math.hypot(x - cellX(shore), y - cellY(shore)) < 30) { mid = cellCenter(c); break; } }
    if (mid) { lst.x = mid.x; lst.y = mid.y; setGuard(lst, mid.x, mid.y); commandUnload([lst]); step(2); r.unloadAtSeaRefused = lst.cargo.length === UNIT_DEFS.lst.carry; }
    let dock = null, dd0 = 0;   // a far point of the lake right by the shore
    for (let c = 0; c < NCELLS; c++) { if (N.body[c] !== big || G.terr[c] !== 4) continue; const x = cellX(c), y = cellY(c); let land = false; for (const [dx, dy] of DIRS8) if (inMap(x + dx, y + dy) && passableAt((x + dx + 0.5) * CELL, (y + dy + 0.5) * CELL)) land = true;
      const p = cellCenter(c), d = Math.hypot(p.x - lst.x, p.y - lst.y); if (land && d > dd0 && d < CELL * 40) { dd0 = d; dock = p; } }
    commandMove([lst], dock.x, dock.y); step(50, () => { if (!N.cells[cellOfPos(lst.x, lst.y)]) dry++; });
    const n0 = unitsOf(0).filter((u) => !u.def.naval).length;
    commandUnload([lst]); step(6);
    const landed = unitsOf(0).filter((u) => !u.def.naval).slice(n0);
    r.ferryUnloaded = landed.length; r.landedOnLand = landed.every((u) => G.terr[cellOfPos(u.x, u.y)] !== 4 && passableAt(u.x, u.y)); r.ferryDry = dry;
    // UNLOAD AT (an online order, through applyCommand): loaded again, sent back to the boarding shore by a tap on the land there,
    // it sails to the beach nearest that tap and lands them there; a tap far inland is refused.
    lst.cargo = [0, 1, 2].map(() => ({ type: 'rifle', hp: 50, rank: 0, kills: 0, kw: 0, born: 0 }));
    const n1 = unitsOf(0).filter((u) => !u.def.naval).length;
    r.unloadAtInlandRefused = commandUnloadAt([lst], cy0.x, cy0.y) === false || Math.hypot(lst.order.x - cy0.x, lst.order.y - cy0.y) < CELL * 11;
    NetCore.applyCommand(0, { f: 'commandUnloadAt', a: [[{ $e: lst.id }], sc.x, sc.y] });
    r.unloadAtOrder = lst.order.type === 'move' && !!lst.order.drop;
    step(60);
    const dropped = unitsOf(0).filter((u) => !u.def.naval).slice(n1);
    r.unloadAtLanded = dropped.length; r.unloadAtNear = dropped.every((u) => Math.hypot(u.x - sc.x, u.y - sc.y) < CELL * 12 && G.terr[cellOfPos(u.x, u.y)] !== 4);
    r.unloadAtWhy = [lst.order.type, !!lst.unload, (lst.cargo || []).length, Math.round(Math.hypot(lst.x - sc.x, lst.y - sc.y) / CELL)];
    // A forged order from side 1 for side 0's Transport is refused.
    lst.cargo = [{ type: 'rifle', hp: 50, rank: 0, kills: 0, kw: 0, born: 0 }];
    NetCore.applyCommand(1, { f: 'commandUnload', a: [[{ $e: lst.id }]] }); step(1);
    r.forgedRefused = lst.cargo.length === 1;
    // Sunk with soldiers aboard: all lost.
    const lost0 = me.stats.lost; damage(lst, 99999, 'AP', null); step(0.5);
    r.sunkWithCargo = me.stats.lost - lost0 === 2 && !lst.alive;
    // Under a bridge: through an opening between its piers, never through a pier.
    r.underBridge = 'no bridge';
    for (const br of G.bridges || []) {
      const L = Math.hypot(br.b.x - br.a.x, br.b.y - br.a.y), ux = (br.b.x - br.a.x) / L, uy = (br.b.y - br.a.y) / L, nx = -uy, ny = ux;
      const ok = (x, y) => { const c = cellOfPos(x, y); return G.terr[c] === 4 && N.cells[c]; };
      const mx = (br.a.x + br.b.x) / 2, my = (br.a.y + br.b.y) / 2;
      if (![1, -1].every((sd) => [3, 5, 7].every((d) => ok(mx + nx * CELL * d * sd, my + ny * CELL * d * sd)))) continue;
      const piers = pierCells(br), from = { x: mx + nx * CELL * 7, y: my + ny * CELL * 7 }, to = { x: mx - nx * CELL * 7, y: my - ny * CELL * 7 };
      const s2 = addUnit('destroyer', me, from.x, from.y); setGuard(s2, from.x, from.y); s2.hp = s2.maxHp = 1e6;
      let hitPier = 0; commandMove([s2], to.x, to.y);
      step(25, () => { if (piers.has(cellOfPos(s2.x, s2.y))) hitPier++; });
      r.underBridge = { piers: bridgePiers(br).length, crossed: Math.hypot(s2.x - to.x, s2.y - to.y) < CELL * 2, hitPier };
      s2.alive = false; break;
    }
    // A working Allied yard still needs a Tech Center. Give the fleet its two escorts and
    // let the Normal computer place the order, then follow it through production.
    r.carrierGate = !available(me, 'cvship');
    addBuilding('tech', me, cy0.cx + 4, cy0.cy).buildT = 1;
    addBuilding('power', me, cy0.cx + 4, cy0.cy + 4).buildT = 1;
    r.carrierGate = r.carrierGate && available(me, 'cvship') && !available(me, 'cvjet');
    const faction = me.faction;
    me.faction = 'soviets';
    r.carrierAlliesOnly = !available(me, 'cvship');
    me.faction = faction;
    addUnit('destroyer', me, far.x, far.y);
    step(1);
    aiFleet(me, { navyard: 1, tech: 1 }, me.credits, false);
    step(70);
    r.aiBuiltCarrier = unitsOf(0).some((u) => u.type === 'cvship' && u.deck === 3);
    // The yard destroyed: no rubble on the water, side keeps going.
    kill(yard, null); step(1);
    r.yardGone = !yard.alive;
    r.errors = 0;
    return JSON.stringify(r);
  })()`)));
}
// Missile Battleship. Use the same straight shore on Twin Lakes even when the main test runs on another map.
// Empty starts keep escorts and bases from spotting for the ship. Run in a separate VM with its own random stream.
function battleshipChecks() {
  const r = {}, d = UNIT_DEFS.mbship, w = d.weapon;
  const matches = (o, spec) => !!o && Object.keys(spec).every((k) => o[k] === spec[k]);
  r.hull = matches(d, { name: 'Missile Battleship', cls: 'veh', naval: true, cat: 'naval', producer: 'subpen', draw: 'ship', fixed: true,
    cost: 2400, hp: 800, armor: 'heavy', speed: 26, turn: 1.1, sight: 7, r: 16 }) && matches(d.size, { len: 50, wid: 16, tz: 9 });
  r.missiles = matches(w, { dmg: 250, burst: 4, gap: 0.4, rof: 12, range: 384, minRange: 72, wh: 'MSL', proj: 'v2', splash: 26, spread: 28 })
    && w.range <= NAV_NEAR * CELL && !d.weapon2 && !d.detect && matches(WARHEADS.MSL, { inf: 0.8, light: 0.48, heavy: 0.3, bld: 0.5, air: 0 });
  let me, foe, dry = 0;
  function reset() {
    Math.random = rng(18);
    newWorld('soviets', 'normal', 18, 0, false, 'twinlakes', null, true);
    [me, foe] = G.teams;
    me.auto = foe.auto = false;
    me.credits = foe.credits = 1e5;
  }
  const unit = (type, team, x, y = 51) => addUnit(type, team, x * CELL, y * CELL);
  const build = (type, team, x, y) => { const b = addBuilding(type, team, x, y); b.buildT = 1; return b; };
  const wet = (u) => !!navCells().cells[cellOfPos(u.x, u.y)];
  function step(ship, seconds, check) {
    for (let i = 0; i < seconds * 30; i++) {
      update(1 / 30);
      if (ship && !wet(ship)) dry++;
      if (check) check();
    }
  }

  reset();
  const pen = build('subpen', me, 42, 48);
  const refused = (t) => !available(t, 'mbship') && startProduction(t, 'mbship') === 'Not available' && !t.queues.naval.length;
  r.needsTech = d.req.join() === 'tech' && refused(me);
  // Give the opposition even the captured producer, so only the faction check can refuse it.
  build('subpen', foe, 50, 48); build('tech', foe, 64, 50);
  r.sovietsOnly = d.factions.join() === 'soviets' && refused(foe);
  build('tech', me, 64, 46);
  const queued = available(me, 'mbship') && startProduction(me, 'mbship') === null;
  updateProduction(me, buildTime(d) * 2);
  const built = unitsOf(me.id).find((u) => u.type === 'mbship');
  r.built = queued && !!built && wet(built) && cellOfPos(built.x, built.y) === pen.exitCell && !me.queues.naval.length;

  // A moving ship ordered to shell a spotted Power Plant near maximum range. An Engineer cannot help damage it.
  reset();
  const ship = unit('mbship', me, 46.5), plant = build('power', foe, 60, 50);
  unit('engineer', me, 64);
  ship.face = ship.tface = Math.PI;
  commandMove([ship], 40 * CELL, ship.y); step(ship, 1);
  const start = { x: ship.x, y: ship.y }, sailing = ship.moving, range = distTo(ship, plant);
  const shots = new Map();
  commandAttack([ship], plant);
  step(ship, 8, () => {
    for (const p of G.projectiles) if (p.from === ship && !shots.has(p)) {
      shots.set(p, { t: G.t, face: ship.face, x: ship.x, y: ship.y, moving: ship.moving, seen: bldLive(liveSight(me.id), plant) });
    }
  });
  const launches = [...shots.values()];
  r.spottedKill = range > 14 * CELL && range <= w.range && !plant.alive && ship.shots === 4 && launches.every((s) => s.seen);
  r.stopAndTurn = sailing && launches.length === 4 && launches.every((s) => !s.moving && Math.hypot(s.x - start.x, s.y - start.y) < 1
    && Math.abs(angDiff(s.face, Math.atan2(plant.y - s.y, plant.x - s.x))) < 0.08);
  r.salvo = shots.size === 4 && [...shots.keys()].every((p) => p.kind === 'lob' && p.style === 'v2' && p.w.wh === 'MSL')
    && launches.every((s, i) => !i || Math.abs(s.t - launches[i - 1].t - w.gap) < 0.034);
  // Project each tube mouth from missileBattleshipModel into the lob's starting screen coordinates.
  const mouths = [[20, -3, 13], [20, 3, 13], [11, -5, 16], [11, 5, 16]];
  r.fourTubes = shots.size === 4 && mouths.every(([f, side, z]) => [...shots].some(([p, s]) => {
    const c = Math.cos(s.face), a = Math.sin(s.face);
    return Math.hypot(p.sx - (s.x + c * f - a * side), p.sy - p.z - (s.y + a * f + c * side - z * VK)) < 1;
  }));

  // An explored, remembered structure in range but out of live sight. Then lose the spotter after missile one.
  reset();
  const target = build('power', foe, 60, 50), scout = unit('engineer', me, 64);
  step(null, 0.6); scout.alive = false; step(null, 0.6);
  const blind = unit('mbship', me, 45), seen = () => bldLive(liveSight(me.id), target);
  blind.face = blind.tface = blind.cd = 0;
  commandAttack([blind], target); step(blind, 2);
  r.noBlindFire = knownTo(me.id, target) && !seen() && distTo(blind, target) <= w.range && !blind.shots;
  const spot = unit('engineer', me, 64);
  commandAttack([blind], target);
  for (let i = 0; i < 120 && !blind.shots; i++) step(blind, 1 / 30);
  const started = seen() && blind.shots === 1 && !!blind.burst;
  spot.alive = false; step(blind, 2);
  r.lostSight = started && !seen() && blind.shots === 1;

  reset();
  const close = unit('mbship', me, 58), shore = build('power', foe, 60, 50);
  const inside = distTo(close, shore) < w.minRange;
  close.face = close.tface = close.cd = 0;
  commandAttack([close], shore);
  // Measure at launch: the crater left by a destroyed structure can change its height-adjusted distance.
  const distances = [];
  step(close, 12, () => { if (close.shots > distances.length) distances.push(distTo(close, shore)); });
  r.deadZone = inside && close.x < 58 * CELL && distances.length > 0 && distances.every((v) => v >= w.minRange);

  reset();
  // A centre-based retreat falls short against a four-cell building. Changing orders must also stop the fixed tubes.
  const siege = unit('mbship', me, 58), pad = build('helipad', foe, 60, 50);
  commandAttack([siege], pad);
  for (let i = 0; i < 360 && !siege.shots; i++) step(siege, 1 / 30);
  r.largeDeadZone = siege.shots === 1 && distTo(siege, pad) >= w.minRange && !!siege.burst;
  commandMove([siege], 48 * CELL, siege.y);
  step(siege, 2);
  r.cancelSalvo = siege.shots === 1 && !siege.burst && siege.moving;

  reset();
  const guard = unit('mbship', me, 45), heli = unit('heli', foe, 50);
  heli.alt = 30;
  commandAttack([guard], heli);
  r.refusesAircraft = isAirborne(heli) && !canTarget(guard, heli) && guard.order.type !== 'attack' && !guard.target;
  const inland = build('power', foe, 87, 50), messages = [];
  unit('engineer', me, 91); step(guard, 0.6);
  hooks.eva = (s) => messages.push(s);
  commandAttack([guard], inland); step(guard, 1);
  r.outOfReach = !shipReach(guard, inland, w) && !guard.target && guard.order.type === 'guard' && !guard.shots && messages.includes('Target out of reach');
  r.staysWet = dry === 0;

  // Let aiFleet order each ship and run the naval queue to completion. Easy needs a visible enemy ship
  // to get a third slot, otherwise its usual fleet cap would mask a wrong battleship choice.
  for (const [difficulty, total, limit] of [['easy', 3, 0], ['normal', 4, 1], ['hard', 6, 2]]) {
    reset();
    me.isAI = true; me.diffKey = difficulty;
    build('subpen', me, 42, 48);
    const tech = build('tech', me, 64, 50);
    if (difficulty === 'easy') unit('lst', foe, 47);
    G.t = 1;   // expire the empty world's cached sight
    const pick = (money) => {
      aiFleet(me, aiCount(me), money, false);
      const item = me.queues.naval[0];
      return item && item.type;
    };
    for (let i = 0; i < total; i++) {
      if (i === 2 && limit) {
        tech.sellT = 0.5;
        const noTech = pick(d.cost);
        cancelProduction(me, noTech);
        tech.sellT = 0;
        const short = pick(d.cost - 1);
        cancelProduction(me, short);
        r[difficulty + 'Gates'] = aiCount(me).sub === 2 && noTech === 'sub' && short === 'sub';
      }
      pick(d.cost);
      updateProduction(me, buildTime(d) * 2);
    }
    const fleet = unitsOf(me.id);
    r[difficulty + 'Fleet'] = fleet.length === total && fleet.every(wet) && fleet.filter((u) => u.type === 'mbship').length === limit
      && fleet.filter((u) => u.type === 'sub').length === total - limit && !pick(me.credits);
  }

  // Exercise the full AI decision with the prerequisites guaranteed. In the unrestricted match below
  // casualties, fleet limits or an unfinished tech tree can legitimately prevent a battleship order.
  reset();
  me.isAI = true;
  build('subpen', me, 42, 48);
  build('tech', me, 64, 50);
  unit('sub', me, 47);
  unit('sub', me, 50);
  G.t = 1;
  aiThink(me);
  const ordered = me.queues.naval[0] && me.queues.naval[0].type === 'mbship';
  for (let i = 0; i < 2 * buildTime(d) * 30 && me.queues.naval.length; i++) updateProduction(me, 1 / 30);
  r.computerBuilds = !!ordered && unitsOf(me.id).some((u) => u.type === 'mbship' && wet(u));

  // Follow a single real missile through the interception roll, then another all the way into open water.
  reset();
  const launcher = unit('mbship', me, 56), defended = build('power', foe, 60, 50);
  unit('sentinel', foe, 64);
  updateResearchFx(1 / 30);
  fireWeapon(launcher, w, defended);
  const missile = G.projectiles[0];
  Math.random = () => 0.1;   // a successful Sentinel roll in this VM
  updateProjectiles(missile.dur * 0.8);
  r.intercept = !!G.rfx && G.rfx.lobTry === 1 && G.rfx.lobHit === 1 && missile.dead && defended.hp === defended.maxHp;

  reset();
  const attacker = unit('mbship', me, 45), boat = unit('lst', foe, 50);
  fireWeapon(attacker, w, boat);
  const lob = G.projectiles[0], marks = [], spray = [];
  // Headless discards permanent marks. Observe calls before that happens.
  for (const name of ['scorch', 'crater', 'digCrater', 'waterSplash']) {
    const original = globalThis[name];
    globalThis[name] = (...args) => { (name === 'waterSplash' ? spray : marks).push(args); return original(...args); };
  }
  updateProjectiles(lob.dur);
  r.waterImpact = wetAt(lob.tx, lob.ty) && boat.hp < boat.maxHp && !marks.length && spray.some(([x, y]) => x === lob.tx && y === lob.ty);
  kill(attacker, null);
  r.sinks = G.effects.some((f) => f.type === 'sink' && f.ut === 'mbship');
  return r;
}
out.mbship = headless.load().get(`Math = Object.create(Math); (${battleshipChecks})()`);
// Use a separate Twin Lakes battle for the wing so there are no other spotters or warships.
// Find a land target beyond the shipReach flood but inside the carrier's 20-cell launch range.
{
  const ctx = headless.load();
  out.wing = JSON.parse(vm.runInContext(`(() => {
    newWorld('allies', 'normal', 7, 0, false, 'twinlakes');
    G.me = 0;
    for (const t of G.teams) { t.isAI = t.auto = false; t.credits = 1e6; }
    const me = G.teams[0], foe = G.teams[1], N = navCells(), big = N.sizes.indexOf(Math.max(...N.sizes.slice(1)));
    let launch, inland, move;
    for (let c = 0; c < NCELLS && !launch; c++) {
      if (N.body[c] !== big || !navFree(c)) continue;
      const x = cellX(c), y = cellY(c);
      for (const [dx, dy] of DIRS8.slice(0, 4)) {
        const tx = x + 18 * dx, ty = y + 18 * dy, d = idx(tx, ty), m = idx(x - 6 * dx, y - 6 * dy);
        if (!inMap(tx, ty) || !freeCell(d) || N.near[d] <= NAV_NEAR || N.body[m] !== big || !navFree(m)) continue;
        const p = cellCenter(d);
        if (G.entities.some(e => e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 12 * CELL)) continue;
        launch = cellCenter(c); inland = p; move = cellCenter(m); break;
      }
    }
    const r = {};
    let ship = addUnit('cvship', me, launch.x, launch.y);
    const jets = () => unitsOf(0).filter((u) => u.type === 'cvjet');
    const until = (seconds, condition) => {
      for (let i = 0; i < seconds * 30; i++) {
        update(1 / 30);
        if (condition && condition()) return true;
      }
      return false;
    };
    const air = addUnit('heli', foe, launch.x, launch.y);
    const sub = addUnit('sub', foe, move.x, move.y);
    commandAttack([ship], air);
    commandAttack([ship], sub);
    r.refused = ship.order.type !== 'attack' && !canTarget(ship, air) && !canTarget(ship, sub);
    air.alive = sub.alive = false;
    let tank = addUnit('htank', foe, inland.x, inland.y);
    tank.hp = tank.maxHp = 1e5;   // keep the same order alive through several sorties
    setStance([tank], 'holdfire');
    commandAttack([ship], tank);
    r.hidden = !until(3, () => jets().length) && tank.hp === tank.maxHp && !sideSees(0, tank);
    G.sweeps = [{ team: 0, x: tank.x, y: tank.y, r: 3, until: G.t + 180 }];
    setGuard(ship, ship.x, ship.y);
    setStance([ship], 'holdfire');
    until(1);
    r.holdFire = sideSees(0, tank) && !jets().length;
    setStance([ship], 'guard');
    commandAttack([ship], tank);
    const launched = [];
    until(4, () => {
      if (jets().length > launched.length) launched.push(G.t);
      return launched.length === 3;
    });
    SaveGame.adopt(SaveGame.freeze(G), MAP);
    ship = G.byId.get(ship.id);
    tank = G.byId.get(tank.id);
    const first = jets();
    r.saveInFlight = ship.wing.every((s) => first.some((j) => j.id === s.id && j.carrier === ship.id && j.target === tank));
    r.launch = first.length === 3 && !ship.deck && launched.slice(1).every((t, i) => Math.abs(t - launched[i] - 0.6) < 0.08);
    r.inlandStrike = until(15, () => tank.hp < tank.maxHp && first.every((u) => u.ammo === 0));
    // Home over the stern: every jet touches down on the landing lane, stops on the deck and ends on its own spot.
    const legs = new Map(), hullAt = (j) => { const c = Math.cos(ship.face), n = Math.sin(ship.face), x = j.x - ship.x, y = j.y - ship.y; return [x * c + y * n, y * c - x * n]; };
    let offDeck = 0;
    r.returned = until(20, () => {
      for (const j of jets()) if (j.leg) {
        legs.set(j.id, (legs.get(j.id) || '') + (legs.get(j.id) && legs.get(j.id).endsWith(j.leg.k) ? '' : ' ' + j.leg.k));
        const [x, y] = hullAt(j);
        if (j.leg.k !== 'land' && (Math.abs(x) > 42 || Math.abs(y) > 14)) offDeck++;
      }
      return !jets().length;
    });
    r.deckLanding = legs.size === 3 && [...legs.values()].every((v) => v === ' land roll taxi') && !offDeck && ship.apron === 7;
    const timers = ship.wing.map((s) => s.rearm);
    SaveGame.adopt(SaveGame.freeze(G), MAP);
    ship = G.byId.get(ship.id);
    tank = G.byId.get(tank.id);
    r.saveOnDeck = ship.wing.every((s, i) => !s.id && s.rearm > 0 && s.rearm === timers[i]);
    const landed = G.t;
    r.relaunch = until(16, () => jets().length === 3) && G.t - landed >= 11.9;
    const loss = G.t;
    for (const jet of jets().slice(1)) kill(jet, tank);
    commandMove([ship], move.x, move.y);
    r.recalled = until(10, () => !jets().length) && Math.hypot(ship.x - launch.x, ship.y - launch.y) > CELL;
    const funds = G.teams[0].credits;
    const firstReplacement = until(18, () => ship.deck === 2);
    r.replaced = firstReplacement && until(14, () => ship.deck === 3) && Math.abs(G.t - loss - 24) < 0.1 && G.teams[0].credits === funds;
    commandAttack([ship], tank);
    let dry = false;
    r.sailedIntoRange = until(18, () => {
      if (!N.cells[cellOfPos(ship.x, ship.y)]) dry = true;
      return jets().length === 3;
    }) && !dry && distTo(ship, tank) <= 20 * CELL;
    const wing = jets();
    kill(ship, null);
    until(2);
    r.sunk = wing.length === 3 && wing.every((u) => !u.alive) && !jets().length;
    return JSON.stringify(r);
  })()`, ctx));
}
// The carrier's limited wing (8 jets, restocked beside a Naval Yard) and MiGs parked at an Airfield taking off against its jets.
{
  const ctx = headless.load();
  out.stock = JSON.parse(vm.runInContext(`(() => {
    Math.random = rng(5);
    newWorld('allies', 'normal', 7, 0, false, 'twinlakes', null, true);
    G.me = 0;
    for (const t of G.teams) { t.isAI = t.auto = false; t.credits = 1e5; }
    const me = G.teams[0], foe = G.teams[1], N = navCells(), r = {};
    const at = (x, y) => ({ x: x * CELL, y: y * CELL });
    const build = (type, team, x, y) => { const b = addBuilding(type, team, x, y); b.buildT = 1; return b; };
    const jets = () => unitsOf(0).filter((u) => u.type === 'cvjet');
    const until = (seconds, condition) => { for (let i = 0; i < seconds * 30; i++) { update(1 / 30); if (condition && condition()) return true; } return false; };
    // The shore of the Missile Battleship checks: water west of x 59, land from 60 on.
    const ship = addUnit('cvship', me, 50 * CELL, 51 * CELL), W = ship.def.wing;
    const plant = build('power', foe, 62, 50);
    plant.hp = plant.maxHp = 1e6;
    G.sweeps = [{ team: 0, x: plant.x, y: plant.y, r: 4, until: G.t + 1e4 }];
    r.starts = W.stock === 8 && ship.deck === 3 && ship.spare === 5 && wingLeft(ship) === 8;
    // Every jet is shot down as it leaves the deck: eight in all, then nothing more and no sailing at the enemy.
    commandAttack([ship], plant);
    const lost = new Set();
    until(150, () => { for (const j of jets()) if (!j.leg) { lost.add(j.id); kill(j, plant); } return !wingLeft(ship); });
    const x = ship.x, y = ship.y;
    r.eightInAll = lost.size === 8 && !ship.deck && !ship.spare && ship.apron === 0;
    commandAttack([ship], plant);
    r.emptyWaits = !until(40, () => jets().length) && ship.order.type === 'guard' && Math.hypot(ship.x - x, ship.y - y) < CELL && !wingLeft(ship);
    // The computer sends it back to the yard. It fills up there in about 64 s, free.
    const yard = build('navyard', me, 40, 49), funds = me.credits;
    kill(plant, null);
    ship.manual = false;   // (the orders above were the player's)
    aiFleet(me, { navyard: 1 }, 0, false);
    r.aiReturns = ship.restocking && until(60, () => !!restockYard(ship));
    const t0 = G.t;
    r.restocked = until(120, () => wingLeft(ship) === 8 && ship.deck === 3) && G.t - t0 > 60 && G.t - t0 < 100 && ship.dock && ship.dock.st === 'moored' && ship.spare === 5 && me.credits === funds;
    r.neverOver = !until(20, () => wingLeft(ship) > 8);
    aiFleet(me, { navyard: 1 }, 0, false);
    r.aiReady = !ship.restocking;
    // Four more told to go to the yard: each takes a free side and lies along it, clear of the yard; with none left the last restocks nearby.
    const alongside = (u) => { const d = u.dock, across = d && d.k % 2 ? Math.abs(Math.cos(u.face)) : d && Math.abs(Math.sin(u.face)); return !!d && d.st === 'moored' && across < 0.05 && distTo(u, yard) > 14 && distTo(u, yard) < 22; };
    const more = [[34, 46], [46, 46], [34, 54], [46, 54]].map(([cx, cy]) => { const u = addUnit('cvship', me, cx * CELL, cy * CELL); u.spare = 0; return u; });
    commandMove(more, yard.x, yard.y);
    until(90);
    const moored = [ship, ...more].filter(alongside);
    r.sides = moored.length === 4 && new Set(moored.map((u) => u.dock.k)).size === 4;
    r.noneFree = until(60, () => more.every((u) => wingLeft(u) === 8));
    // A move order: it slides clear, then sails; the side is free again.
    const gone = more.find(alongside), k = gone.dock.k, face = gone.face, goal = at(28, 50);
    commandMove([gone], goal.x, goal.y);
    let cut = Infinity;
    r.castsOff = until(60, () => { cut = Math.min(cut, distTo(gone, yard)); return !gone.dest && !gone.needPath; }) && cut > 14 && !gone.dock && Math.hypot(gone.x - goal.x, gone.y - goal.y) < CELL * 2 && !!berthAt(gone, yard, k);
    for (const u of more) kill(u, null);
    // Away from the yard nothing is restocked.
    ship.spare = 2;
    yard.alive = false;
    r.onlyAtYard = !until(20, () => ship.spare !== 2);
    // A strike near a base with a MiG parked: it takes off, goes for the jets and shoots.
    const target = build('barracks', foe, 62, 50), field = build('airfield', foe, 70, 50);
    target.hp = target.maxHp = 1e6;
    const mig = unitsOf(1).find((u) => u.type === 'mig') || addUnit('mig', foe, field.x, field.y);
    until(20, () => mig.as === 'landed');
    const parked = mig.as === 'landed';
    commandAttack([ship], target);
    let chased = false, hit = false;
    until(40, () => { if (mig.order.type === 'attack' && mig.order.target.type === 'cvjet') chased = true; for (const j of jets()) if (j.hp < j.maxHp) hit = true; return chased && hit; });
    r.migTakesOff = parked && chased && hit;
    commandStop([ship]);
    r.migGoesHome = until(60, () => mig.alive && mig.as === 'landed' && !mig.scrambled);
    return JSON.stringify(r);
  })()`, ctx));
}
// The computer's anti-air against a carrier: sites it goes on to want on each difficulty, with nothing seen and with the ship or a jet in view.
{
  const ctx = headless.load();
  out.antiAir = JSON.parse(vm.runInContext(`(() => {
    const sites = (diff, what) => {
      Math.random = rng(5);
      newWorld('allies', diff, 7, 0, false, 'twinlakes', null, true);
      G.me = 0;
      const me = G.teams[0], foe = G.teams[1];
      me.isAI = me.auto = false;
      foe.credits = 1e6;
      const put = (type) => { for (let k = 0; k < NCELLS; k++) { const x = cellX(k), y = cellY(k), d = BUILD_DEFS[type]; let ok = x > 3 && y > 3 && x < MAP - 8 && y < MAP - 8;
        for (let j = 0; j < d.h && ok; j++) for (let i = 0; i < d.w; i++) if (!freeCell(idx(x + i, y + j))) ok = false;
        if (ok) { const b = addBuilding(type, foe, x, y); b.buildT = 1; return b; } } };
      for (const t of ['cy', 'refinery', 'refinery', 'refinery', 'barracks', 'factory', 'factory', 'dome', 'tech', 'airfield', 'helipad', 'depot', 'subpen', ...Array(12).fill('apower')]) put(t);
      updatePower();
      G.t = 600;
      if (what) {
        const s = addUnit('cvship', me, 50 * CELL, 51 * CELL), x = what === 'jet' ? 80 * CELL : s.x, y = what === 'jet' ? 80 * CELL : s.y;
        if (what === 'jet') { const j = addUnit('cvjet', me, x, y); j.carrier = s.id; j.as = 'fly'; s.wing[0].id = j.id; }
        G.sweeps = [{ team: 1, x, y, r: 3, until: G.t + 1e4 }];
        update(1 / 30);
      }
      let n = 0;
      for (let i = 0; i < 80; i++) for (const slot of ['structure', 'defense']) { const t = aiNextStructure(foe, aiCount(foe), slot); if (t === 'sam') n++; if (t) put(t); }
      return { sites: n, saw: !!foe.sawAir, inView: aiAirInView(foe) };
    };
    const r = {};
    for (const d of ['easy', 'normal', 'hard']) for (const w of ['', 'ship', 'jet']) r[d + (w && '-' + w)] = sites(d, w);
    return JSON.stringify(r);
  })()`, ctx));
}
// The computer: a 1 v 1 on its own, both sides computer.
{
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  // Fix the computer's random choices as well as the map for the 20-minute fleet check.
  run(`Math = Object.create(Math); Math.random = rng(11); newWorld('allies', 'normal', 11, 0, false, '${map}', [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }]); for (const t of G.teams) t.auto = true; G.me = -1; 0`);
  let err = null;
  const seen = {};
  try {
    for (let i = 0; i < +mins * 60 * 30 && !run('G.over'); i++) {
      ctx.get('update')(1 / 30);
      if (i % 300 === 0) {
        const s = JSON.parse(run(`JSON.stringify(G.entities.filter((e) => e.alive && (e.def.naval || e.def.water)).map((e) => e.id + e.type))`));
        for (const k of s) seen[k] = 1;
      }
    }
  } catch (e) { err = e.stack.split('\n').slice(0, 4).join(' | '); }
  const ids = Object.keys(seen);
  out.ai = JSON.parse(run(`JSON.stringify({ t: Math.round(G.t / 60), plans: G.teams.map((t) => t.naval && { ok: t.naval.ok, creep: t.naval.creep }),
    ships: G.teams.map((t) => unitsOf(t.id).filter((u) => u.def.naval).map((u) => u.type)), killed: G.teams.map((t) => t.stats.killed), over: G.over && G.over.winner })`));
  out.ai.everSeen = { yards: ids.filter((k) => /navyard|subpen/.test(k)).length, ships: ids.filter((k) => /gunboat|destroyer|sub$|mbship$/.test(k)).length };
  out.ai.battleshipsBuilt = run("G.log.built.filter(([, side, type]) => side === 1 && type === 'mbship').length");
  out.ai.err = err;
}
console.log(JSON.stringify(out, null, 1));
const want = ['yardAfterPower', 'placeWater', 'placeLandRefused', 'yardPlaced', 'queue', 'built', 'inlandStaysWet', 'subHiddenFar', 'rifleCannotHitSub', 'torpedoNaval', 'subSpotted', 'subSunk',
  'carrierGate', 'carrierAlliesOnly', 'aiBuiltCarrier', 'cannotReachFoeYard', 'unloadAtSeaRefused', 'landedOnLand', 'unloadAtInlandRefused', 'unloadAtOrder', 'unloadAtNear', 'forgedRefused', 'sunkWithCargo', 'yardGone'];
const bad = want.filter((k) => out[k] !== true);
for (const [k, ok] of Object.entries(out.mbship)) if (ok !== true) bad.push('mbship.' + k);
for (const [key, pass] of Object.entries(out.wing)) if (!pass) bad.push('wing.' + key);
for (const [key, pass] of Object.entries(out.stock)) if (!pass) bad.push('stock.' + key);
{
  const a = out.antiAir;
  if (a['easy-ship'].sites !== a.easy.sites) bad.push('antiAir.easy');
  for (const d of ['normal', 'hard']) for (const w of ['ship', 'jet']) if (!(a[d + '-' + w].saw && a[d + '-' + w].sites > a[d].sites) || a[d].saw) bad.push(`antiAir.${d}-${w}`);
}
if (out.dryCells || out.ferryDry || out.ferryAboard !== 8 || out.ferryVehicles !== 2 || out.ferryUnloaded !== 8 || out.unloadAtLanded !== 3 || out.yardNeeds.some(Boolean)) bad.push('ferry/dry/needs');
if (typeof out.underBridge === 'object' && (!out.underBridge.crossed || out.underBridge.hitPier || !out.underBridge.piers)) bad.push('underBridge');
if (out.ai.err || (out.ai.plans.some((p) => p && p.ok) && (!out.ai.everSeen.yards || !out.ai.everSeen.ships))) bad.push('ai');   // (on a map where its water reaches no enemy the computer builds no yard)
console.log(bad.length ? 'FAIL ' + bad.join(', ') : 'PASS');
if (bad.length) process.exitCode = 1;
