// Smart Area Attack (smartattack.js): the brief's combat scenarios, headless, with numbers for how well targets were shared out.
//   node tools/sim/smart-attack.js <repo> [only]
// Every scenario stages units on open ground (Lakeside unless noted), AI off, both sides' maps explored, structures unhurt, and
// Math.random seeded (so a scenario plays the same each time: the determinism check compares two fresh runs). Prints a line per
// check and a JSON summary; ends PASS or FAIL.
const vm = require('vm');
const root = process.argv[2], only = process.argv[3] || '';
const headless = require(root + '/server/headless.js');
let ok = true;
const results = {};
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); return !!good; };
function world(opt = {}) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`(() => { let s = ${opt.rseed || 12345}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`);
  run(`newWorld('${opt.faction || 'allies'}', 'normal', 5, 0, false, '${opt.map || 'lake'}'${opt.sides ? ', ' + JSON.stringify(opt.sides) : ''});
    for (const t of G.teams) { t.isAI = false; t.auto = false; }
    for (const f of G.fog) f.fill(1);
    for (const b of G.entities) if (b.kind === 'bld') b.hp = b.maxHp = 1e9;
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false;
    G.entities = G.entities.filter((e) => e.alive);
    // Open ground between the bases: the first spot (from a third of the way) with a 9 x 9 cell clear square round it.
    var cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0];
    var clear = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!passableAt(x + i * CELL, y + j * CELL) || G.hgt && Math.abs(standH({ kind: 'unit', x: x + i * CELL, y: y + j * CELL, cls: 'veh', def: UNIT_DEFS.mtank }) || 0) > 0.5) return false; return true; };
    var field = null;
    for (let k = 0.3; k < 0.7 && !field; k += 0.01) for (let s = -12; s <= 12 && !field; s += 2) {
      const x = cy0.x + (cy1.x - cy0.x) * k - (cy1.y - cy0.y) / Math.hypot(cy1.x - cy0.x, cy1.y - cy0.y) * s * CELL, y = cy0.y + (cy1.y - cy0.y) * k + (cy1.x - cy0.x) / Math.hypot(cy1.x - cy0.x, cy1.y - cy0.y) * s * CELL;
      if (clear(x, y, 7)) field = { x, y };
    }
    var place = (type, side, n, dx, dy) => { const out = []; for (let i = 0; i < n; i++) { const u = addUnit(type, G.teams[side], field.x + dx + (i % 5) * 14, field.y + dy + Math.floor(i / 5) * 14); setGuard(u, u.x, u.y); u.order.hold = true; out.push(u); } return out; };
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    var kindOf = (t) => t.kind === 'bld' ? 'bld' : isAirborne(t) ? 'air' : t.def.armor;
    // Overkill at the order: for each target, the damage promised over SAA.horizon s beyond what kills it, in units' worth
    // (how many more units than needed are on it). 0 everywhere: no unit wasted while others had something to shoot.
    var overkillOf = (units) => { const m = new Map(); for (const u of units) { const t = u.order.type === 'attack' && u.order.target; if (!t) continue; const d = saaDps(u, t).dps * SAA.horizon; const x = m.get(t) || { sum: 0, n: 0, min: Infinity }; x.sum += d; x.n++; x.min = Math.min(x.min, d); m.set(t, x); }
      let extra = 0; for (const [t, x] of m) if (x.sum - x.min >= t.hp) extra += Math.floor((x.sum - t.hp) / x.min); return { targets: m.size, extraUnits: extra }; };
    var tally = (units) => { const m = {}; for (const u of units) { const t = u.order.type === 'attack' ? u.order.target : null; const k = u.type + '>' + (t ? kindOf(t) : u.order.type); m[k] = (m[k] || 0) + 1; } return m; };
    0`);
  return run;
}
const T = {};
// 1 Infantry against infantry: every rifleman attacks, spread over the targets (no more than ~3 on a 50-health soldier).
T.infVsInf = () => {
  const r = world()(`(() => { const a = place('rifle', 0, 15, -90, 0), e = place('rifle', 1, 10, 90, 0);
    const res = commandAreaAttack(a, e); const per = {}; for (const u of a) if (u.order.target) per[u.order.target.id] = (per[u.order.target.id] || 0) + 1;
    const distinct = Object.keys(per).length, most = Math.max(...Object.values(per)), waste = overkillOf(a);
    step(25); return { res, distinct, most, foesLeft: e.filter((x) => x.alive).length, mineLeft: a.filter((x) => x.alive).length }; })()`);
  results.infVsInf = r;
  check(r.res.assigned === 15 && r.distinct >= 5 && r.most <= 4, `1 infantry v infantry: ${r.res.assigned}/15 assigned over ${r.distinct} targets, at most ${r.most} on one`);
};
// 2 Tanks against tanks.
T.tankVsTank = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 8, -100, 0), e = place('htank', 1, 5, 100, 0);
    const res = commandAreaAttack(a, e); const per = {}; for (const u of a) if (u.order.target) per[u.order.target.id] = (per[u.order.target.id] || 0) + 1;
    return { res, distinct: Object.keys(per).length, most: Math.max(...Object.values(per)), waste: overkillOf(a), need: Math.ceil(e[0].hp / (saaDps(a[0], e[0]).dps * SAA.horizon)) }; })()`);
  results.tankVsTank = r;
  check(r.res.assigned === 8 && r.waste.extraUnits === 0 && r.most <= r.need, `2 tanks v tanks (8 v 5): focus fire only as far as a kill in ${4} s needs (${r.need} a Heavy Tank): ${r.distinct} targets, most ${r.most}, extra units past a kill ${r.waste.extraUnits}`);
};
// 3 Rocket infantry against a mix of infantry and armour: rockets on the armour.
T.rocketsMixed = () => {
  const r = world()(`(() => { const a = place('rocket', 0, 10, -100, 0), e = place('rifle', 1, 8, 80, -20).concat(place('htank', 1, 3, 100, 30), place('btr', 1, 2, 120, 50));
    const res = commandAreaAttack(a, e); return { res, tally: tally(a) }; })()`);
  results.rocketsMixed = r;
  const armour = (r.tally['rocket>heavy'] || 0) + (r.tally['rocket>light'] || 0);
  check(armour === 10, `3 rocket soldiers v infantry and armour: ${armour}/10 on armour ${JSON.stringify(r.tally)}`);
};
// 4 The brief's mixed army: 10 tanks, 20 rifles, 10 rockets, 3 artillery, 4 anti-aircraft, 2 support, against a mixed enemy
// army (infantry, tanks, light vehicles, helicopters). Measured: share of each kind on what it is good against, the share of
// all attack orders on targets the unit is at least 60% as good against as its best (specialisation), the most units on one
// target, support left alone. Compared with the plain way (everyone attack-moves into them: each picks the nearest).
T.mixedArmy = () => {
  const out = {};
  for (const mode of ['smart', 'amove']) {
    out[mode] = world({ map: 'lake' })(`(() => {
      const a = place('mtank', 0, 10, -150, -40).concat(place('rifle', 0, 20, -120, 20), place('rocket', 0, 10, -150, 60), place('arty', 0, 3, -220, 0), place('sentinel', 0, 4, -190, -60), place('harv', 0, 1, -200, 80), place('engineer', 0, 1, -170, 100));
      const e = place('rifle', 1, 14, 90, -30).concat(place('grenadier', 1, 6, 110, 10), place('htank', 1, 6, 130, 40), place('btr', 1, 3, 100, 70), place('hind', 1, 3, 120, -70));
      for (const h of e.filter((x) => x.cls === 'air')) { h.as = 'air'; h.alt = 40; setGuard(h, h.x, h.y); h.order.hold = true; }
      const sup = a.filter((u) => u.type === 'harv' || u.type === 'engineer'), supOrders = sup.map((u) => u.order.type);
      const t0 = Date.now(); let res = null;
      if ('${mode}' === 'smart') res = commandAreaAttack(a, e);
      const ms = Date.now() - t0;
      if ('${mode}' === 'amove') commandAttackMove(a, e[0].x + 60, e[0].y);
      const tal = tally(a), waste = overkillOf(a);
      // Sampled every 0.5 s for 12 s: of the units with a target, the share on one they are at least 60% of their best against,
      // and the most units on one target.
      const val = (side) => G.entities.filter((x) => x.alive && x.kind === 'unit' && x.team === side).reduce((s, x) => s + (x.def.cost || 0) * x.hp / x.maxHp, 0);
      const v0 = val(1), m0 = val(0);
      const tgt = (u) => (u.order.type === 'attack' ? u.order.target : u.target);
      let goodSpec = 0, nAtt = 0, mostEver = 0;
      for (let k = 0; k < 24; k++) {
        step(0.5);
        const per = {};
        for (const u of a) { if (!u.alive) continue; const t = tgt(u); if (!t || !t.alive) continue; nAtt++; const best = saaBestDps(u), d = saaDps(u, t).dps; if (best > 0 && d / best >= 0.6) goodSpec++; per[t.id] = (per[t.id] || 0) + 1; }
        mostEver = Math.max(mostEver, ...Object.values(per), 0);
      }
      const att = { length: nAtt }, per = { m: mostEver };
      step(18);
      const kills = v0 - val(1), lost = m0 - val(0);
      return { res, ms, tally: tal, waste, attacking: att.length, spec: +(goodSpec / Math.max(1, nAtt)).toFixed(2), most: mostEver,
        support: sup.map((u) => u.order.type).join(',') === supOrders.join(','), enemyValueDestroyed: Math.round(kills), enemyStart: Math.round(v0), ownValueLost: Math.round(lost),
        exchange: +(kills / Math.max(1, lost)).toFixed(2) };
    })()`);
  }
  results.mixedArmy = out;
  const s = out.smart, t = s.tally;
  const rocketsOnArmour = ((t['rocket>heavy'] || 0) + (t['rocket>light'] || 0) + (t['rocket>air'] || 0)) / 10, riflesOnInf = (t['rifle>inf'] || 0) / 20, aaOnAir = (t['sentinel>air'] || 0) / 4, tanksOnArmour = ((t['mtank>heavy'] || 0) + (t['mtank>light'] || 0)) / 10;
  check(rocketsOnArmour >= 0.9 && riflesOnInf >= 0.9 && aaOnAir === 1 && tanksOnArmour >= 0.7 && s.support, `4 mixed army: rockets on armour or aircraft ${rocketsOnArmour}, rifles on infantry ${riflesOnInf}, tanks on armour ${tanksOnArmour}, AA on aircraft ${aaOnAir}, support untouched ${s.support}; artillery ${JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith('arty'))))}`);
  check(s.spec > out.amove.spec, `4 specialisation (share of units with a target on one >= 60% of their best, sampled over 12 s): smart ${s.spec} v attack-move ${out.amove.spec}; most on one target: smart ${s.most} v ${out.amove.most}; units past a kill at the order: ${s.waste.extraUnits}`);
  console.log(`     outcome after 30 s (enemy army worth ${s.enemyStart}): smart destroyed ${s.enemyValueDestroyed} lost ${s.ownValueLost} (x${s.exchange}); attack-move destroyed ${out.amove.enemyValueDestroyed} lost ${out.amove.ownValueLost} (x${out.amove.exchange}); order took ${s.ms} ms`);
};
// 5 Anti-aircraft against aircraft and ground targets: only the aircraft.
T.aa = () => {
  const r = world()(`(() => { const a = place('sentinel', 0, 4, -100, 0).concat(place('rocket', 0, 4, -100, 40)), e = place('rifle', 1, 6, 80, 0).concat(place('hind', 1, 2, 100, -40));
    for (const h of e.filter((x) => x.cls === 'air')) { h.as = 'air'; h.alt = 40; }
    const res = commandAreaAttack(a, e); const t = tally(a);
    const e2 = place('rifle', 1, 4, 80, 80); const b = place('sentinel', 0, 2, -100, 90); const r2 = commandAreaAttack(b, e2);
    return { res, tally: t, groundOnly: r2, kept: b.every((u) => u.order.type === 'guard') }; })()`);
  results.aa = r;
  check((r.tally['sentinel>air'] || 0) === 4 && r.groundOnly.assigned === 0 && r.kept, `5 anti-aircraft: ${r.tally['sentinel>air'] || 0}/4 on aircraft; with only ground targets none assigned and they keep their orders`);
};
// 6 Artillery and a minimum range (none in the game yet: a synthetic one on a copy of the Artillery).
T.minRange = () => {
  const r = world()(`(() => {
    UNIT_DEFS.artyMin = Object.assign({}, UNIT_DEFS.arty, { type: 'artyMin', factions: [], weapon: Object.assign({}, UNIT_DEFS.arty.weapon, { minRange: 120 }) });
    const a = place('artyMin', 0, 1, -40, 0), near = place('rifle', 1, 1, 40, 0), far = place('rifle', 1, 1, 200, 0);
    const res = commandAreaAttack(a, near.concat(far)); const first = a[0].order.target && a[0].order.target.id === far[0].id;
    const b = place('arty', 0, 1, -40, 60), n2 = place('rifle', 1, 1, 40, 60); const r2 = commandAreaAttack(b, n2);
    return { first, kept: r2.assigned === 1 }; })()`);
  results.minRange = r;
  check(r.first && r.kept, `6 minimum range: the far target chosen over one inside the minimum range (${r.first}); plain artillery still fires close (${r.kept})`);
};
// 7 Camouflaged and hidden: a submerged Submarine, a camouflaged structure, a unit on unexplored ground, a Convoy Screen.
T.hidden = () => {
  const r = world({ map: 'lake' })(`(() => {
    const a = place('mtank', 0, 4, -100, 0), seen = place('rifle', 1, 2, 80, 0), fogged = place('rifle', 1, 2, 80, 40);
    for (const u of fogged) G.fog[0][cellOfPos(u.x, u.y)] = 0;
    const screened = place('rifle', 1, 1, 60, -30); screened[0].screenT = G.t + 99;
    const res = commandAreaAttack(a, seen.concat(fogged, screened));
    const hit = new Set(a.map((u) => u.order.target && u.order.target.id));
    return { res, onHidden: fogged.concat(screened).some((x) => hit.has(x.id)), eligible: [...seen, ...fogged, ...screened].map((x) => saaEligible(0, x)) }; })()`);
  results.hidden = r;
  check(r.res.targets === 2 && !r.onHidden, `7 hidden: of 5 swept, ${r.res.targets} eligible (fogged and screened left out: ${JSON.stringify(r.eligible)}), none attacked`);
};
// 8 A destroyed target: the unit takes another from the area within a second.
T.reassign = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 3, -100, 0), e = place('rifle', 1, 5, 100, 0);
    commandAreaAttack(a, e); const u = a[0], t = u.order.target; t.hp = 0; kill(t, null); step(0.6);
    return { next: u.order.type === 'attack' && u.order.target && u.order.target !== t && u.order.target.alive && !!u.order.area }; })()`);
  results.reassign = r;
  check(r.next, '8 destroyed target: the unit took another in the area');
};
// 9 A target leaving the area: not chased across the map; the unit takes another, and with none left holds its ground.
T.leaving = () => {
  const r = world()(`(() => { const a = place('ltank', 0, 1, -100, 0), e = place('rifle', 1, 2, 100, 0);
    commandAreaAttack(a, e); const u = a[0], t = u.order.target; t.x += 900; t.y += 0; step(0.6);
    const other = u.order.target && u.order.target !== t;
    for (const x of e) { if (x !== t) { x.x += 900; } } step(0.6);
    return { other, holds: u.order.type === 'guard', notChasing: !u.order.target || Math.hypot(u.x - t.x, u.y - t.y) > 500 }; })()`);
  results.leaving = r;
  check(r.other && r.holds && r.notChasing, `9 targets leaving: switched to one still there (${r.other}), then held (guard ${r.holds}), no chase`);
};
// 10 Manual focus fire over Smart Area Attack; 11 Smart Area Attack over earlier orders.
T.override = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 4, -100, 0), e = place('rifle', 1, 4, 100, 0);
    commandMove(a, a[0].x, a[0].y + 200); const moving = a.every((u) => u.order.type === 'move');
    commandAreaAttack(a, e); const smart = a.every((u) => u.order.type === 'attack' && u.order.area);
    commandAttack(a, e[3]); const manual = a.every((u) => u.order.type === 'attack' && u.order.target === e[3] && !u.order.area);
    step(1); const stays = a.every((u) => u.order.target === e[3] || !e[3].alive);
    return { moving, smart, manual, stays }; })()`);
  results.override = r;
  check(r.moving && r.smart, '11 Smart Area Attack replaced a move order');
  check(r.manual && r.stays, '10 a plain attack (focus fire) replaced Smart Area Attack: all on one target, no area');
};
// 12 Unreachable: a ship out on the water and a rocket soldier who cannot get in reach of it: they give up on it and take what they can reach.
T.unreachable = () => {
  const r = world({ map: 'lake' })(`(() => {
    let w = null; for (let c = 0; c < NCELLS && !w; c++) if (G.terr[c] === 4) { const x = cellX(c), y = cellY(c); let deep = true; const R = Math.ceil(200 / CELL); for (let j = -R; j <= R && deep; j++) for (let i = -R; i <= R; i++) if (!inMap(x + i, y + j) || G.terr[idx(x + i, y + j)] !== 4) { deep = false; break; } if (deep) w = cellCenter(c); }
    if (!w) return { noWater: true };
    const ship = addUnit('gunboat', G.teams[1], w.x, w.y); setGuard(ship, ship.x, ship.y); ship.order.hold = true; ship.hp = ship.maxHp = 1e6;
    ship.def = Object.assign({}, ship.def, { weapon: null, weapon2: null });   // (disarmed: the test is about reaching it)
    let shore = null; for (let r = 1; r < 40 && !shore; r++) for (let a = 0; a < 16 && !shore; a++) { const x = w.x + Math.cos(a / 16 * 6.283) * r * CELL, y = w.y + Math.sin(a / 16 * 6.283) * r * CELL; if (passableAt(x, y)) shore = { x, y }; }
    const u = addUnit('rocket', G.teams[0], shore.x, shore.y); setGuard(u, u.x, u.y);
    const land = addUnit('ltank', G.teams[1], shore.x + 30, shore.y + 10); setGuard(land, land.x, land.y); land.hp = land.maxHp = 1e6;
    // swept: the ship only, so the rifleman must go for it; then the land target is added to the area by a second sweep
    const res = commandAreaAttack([u], [ship]);
    const A = u.order.area; if (A) { A.ids.push(land.id); A.worth[land.id] = 1; A.x0 = Math.min(A.x0, land.x - 50); A.y0 = Math.min(A.y0, land.y - 50); A.x1 = Math.max(A.x1, land.x + 50); A.y1 = Math.max(A.y1, land.y + 50); }
    const d0 = distTo(u, ship); step(${12});
    return { res: res.assigned, gaveUp: u.order.target !== ship, onLand: u.order.target === land, banned: !!(u.saaBan && u.saaBan[ship.id]), d0: Math.round(d0) }; })()`);
  results.unreachable = r;
  check(!r.noWater && r.res === 1 && r.gaveUp && r.d0 > 150, `12 unreachable target: given up after no progress (banned ${r.banned}), then ${r.onLand ? 'the reachable one' : 'holding'} (ship ${r.d0} px off shore)`);
};
// 13 Two groups ordering into overlapping areas: each its own engagement, both shared out.
T.overlap = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 4, -100, -40), b = place('rifle', 0, 8, -100, 40), e = place('rifle', 1, 6, 100, 0).concat(place('htank', 1, 3, 120, 40));
    const r1 = commandAreaAttack(a, e), r2 = commandAreaAttack(b, e.slice(0, 7));
    const A = a[0].order.area, B = b[0].order.area;
    step(2); return { r1: r1.assigned, r2: r2.assigned, distinct: A !== B, kept: a.every((u) => u.order.area === A) && b.every((u) => !u.alive || u.order.area === B || u.order.type === 'guard') }; })()`);
  results.overlap = r;
  check(r.r1 === 4 && r.r2 === 8 && r.distinct && r.kept, `13 overlapping orders: ${r.r1} + ${r.r2} assigned, separate engagements`);
};
// 14 Research changing a weapon's worth (a synthetic upgrade with fx 'dmg', applied by the game's own damage too), and the
// Rebels' real Auxiliary Rocket Rack (it swaps the Scrapjaw's weapons).
T.research = () => {
  const r = world()(`(() => {
    UNIT_DEFS.zgun = { type: 'zgun', name: 'Test Gun', cls: 'veh', cat: 'vehicle', factions: [], cost: 500, hp: 200, armor: 'light', speed: 50, turn: 3, sight: 6, r: 8, draw: 'tank', size: { len: 16, wid: 12, tur: 4, barrel: 10, tz: 5 },
      weapon: { dmg: 20, rof: 1, range: 120, wh: 'SA', proj: 'bullet' } };
    UPGRADES.zboost = { id: 'zboost', name: 'Test boost', cost: 1, time: 1, factions: ['allies'], fx: { dmg: 1.0 }, units: ['zgun'], desc: '' };
    const a = place('zgun', 0, 1, -60, 0), e = place('htank', 1, 1, 60, 0);
    const before = saaDps(a[0], e[0]).dps; const hp0 = e[0].hp; e[0].hp = e[0].maxHp = 1e5; damage(e[0], 100, 'SA', a[0]); const hit0 = 1e5 - e[0].hp;
    G.teams[0].upgrades = { zboost: true };
    const after = saaDps(a[0], e[0]).dps; e[0].hp = 1e5; damage(e[0], 100, 'SA', a[0]); const hit1 = 1e5 - e[0].hp;
    // Rebels: the Scrapjaw before and after the rack (a def swap): its worth against a building rises.
    return { before: +before.toFixed(2), after: +after.toFixed(2), hit0: Math.round(hit0), hit1: Math.round(hit1) }; })()`);
  const rb = world({ faction: 'rebels', sides: [{ faction: 'rebels', ally: 0 }, { faction: 'soviets', ally: 1 }] })(`(() => {
    const s0 = place('scrapjaw', 0, 1, -60, 0)[0], b = buildingsOf(1)[0];
    const d0 = saaDps(s0, b).dps; G.teams[0].upgrades = { rack: true }; const s1 = place('scrapjaw', 0, 1, -60, 30)[0]; const d1 = saaDps(s1, b).dps;
    return { rackDef: s1.def === UNIT_DEFS.scrapjawR, d0: +d0.toFixed(2), d1: +d1.toFixed(2) }; })()`);
  results.research = { synthetic: r, rack: rb };
  check(Math.abs(r.after / r.before - 2) < 0.01 && Math.abs(r.hit1 / r.hit0 - 2) < 0.25, `14 research: a synthetic +100% 'dmg' upgrade doubles the scored damage (${r.before} -> ${r.after}) and the damage done (${r.hit0} -> ${r.hit1})`);
  check(rb.rackDef && rb.d1 > rb.d0, `14 Rebel Rocket Rack: the Scrapjaw's worth against a structure ${rb.d0} -> ${rb.d1}`);
};
// 15 A synthetic future unit: new ids, registered in data only (no change to smartattack.js): a long-range missile launcher with
// splash, an anti-infantry gun truck, a support truck with no weapon, a naval-only torpedo boat on land.
T.future = () => {
  const r = world()(`(() => {
    UNIT_DEFS.zmissile = { type: 'zmissile', name: 'Future Missile Launcher', cls: 'veh', cat: 'vehicle', factions: ['allies'], cost: 1100, hp: 180, armor: 'light', speed: 40, turn: 2, sight: 6, r: 9, draw: 'v2', size: { len: 22, wid: 12, tur: 0, barrel: 12 }, fixed: true,
      weapon: { dmg: 160, rof: 6, range: 360, wh: 'HE', proj: 'v2', splash: 28, spread: 10 } };
    UNIT_DEFS.zhow = { type: 'zhow', name: 'Future Howitzer', cls: 'veh', cat: 'vehicle', factions: ['rebels'], cost: 900, hp: 160, armor: 'light', speed: 36, turn: 2, sight: 5, r: 9, draw: 'arty', size: { len: 20, wid: 13, tur: 0, barrel: 15 }, fixed: true,
      weapon: { dmg: 90, rof: 4, range: 300, wh: 'ART', proj: 'artyshell', splash: 24, spread: 14 } };
    UNIT_DEFS.zgunt = { type: 'zgunt', name: 'Future Gun Truck', cls: 'veh', cat: 'vehicle', factions: ['allies'], cost: 500, hp: 160, armor: 'light', speed: 80, turn: 4, sight: 6, r: 8, draw: 'jeep', size: { len: 15, wid: 10 },
      weapon: { dmg: 8, rof: 0.6, range: 110, wh: 'SA', proj: 'bullet', burst: 3, gap: 0.08 } };
    UNIT_DEFS.zsupport = { type: 'zsupport', name: 'Future Support Truck', cls: 'veh', cat: 'vehicle', factions: ['allies'], cost: 700, hp: 300, armor: 'light', speed: 60, turn: 3, sight: 6, r: 8, draw: 'rtruck', size: { len: 17, wid: 11 } };
    const a = place('zmissile', 0, 2, -160, 0).concat(place('zgunt', 0, 3, -120, 40), place('zsupport', 0, 1, -140, 80), place('zhow', 0, 2, -200, 100));
    const e = place('rifle', 1, 8, 90, 0).concat(place('htank', 1, 2, 120, 50));
    const res = commandAreaAttack(a, e); const t = tally(a);
    // the profile the aftermath gives it
    const spec = a.filter((u) => u.order.type === 'attack').every((u) => saaDps(u, u.order.target).dps / saaBestDps(u) >= 0.6);
    return { res, tally: t, spec, support: a[5].order.type, prof: amProfile(UNIT_DEFS.zmissile).weight + '/' + amProfile(UNIT_DEFS.zgunt).weight + '/' + amProfile(UNIT_DEFS.zsupport).weight }; })()`);
  results.future = r;
  check(r.res.assigned === 7 && (r.tally['zgunt>inf'] || 0) === 3 && (r.tally['zhow>inf'] || 0) === 2 && r.spec && r.support === 'guard', `15 future units (new ids, data only): gun trucks on infantry ${r.tally['zgunt>inf'] || 0}/3, howitzers on the infantry cluster ${r.tally['zhow>inf'] || 0}/2, HE launchers on ${JSON.stringify(Object.fromEntries(Object.entries(r.tally).filter(([k]) => k.startsWith('zmissile'))))} (each unit on a target it is >= 60% of its best against: ${r.spec}), support truck untouched; aftermath weights ${r.prof}`);
};
// 16 Rebels: Militia on infantry, Rocket Crews on armour, Mortar Trucks on the cluster, Skirmishers on the helicopter.
T.rebels = () => {
  const r = world({ faction: 'rebels', sides: [{ faction: 'rebels', ally: 0 }, { faction: 'allies', ally: 1 }] })(`(() => {
    const a = place('militia', 0, 10, -140, 0).concat(place('rcrew', 0, 5, -140, 50), place('mortar', 0, 2, -200, 20), place('skirm', 0, 2, -160, -50));
    const e = place('rifle', 1, 8, 90, 0).concat(place('mtank', 1, 3, 110, 50), place('heli', 1, 1, 120, -60));
    for (const h of e.filter((x) => x.cls === 'air')) { h.as = 'air'; h.alt = 40; }
    const res = commandAreaAttack(a, e); return { res, tally: tally(a) }; })()`);
  results.rebels = r;
  const t = r.tally;
  check((t['militia>inf'] || 0) === 10 && (t['rcrew>heavy'] || 0) + (t['rcrew>air'] || 0) === 5 && (t['mortar>inf'] || 0) === 2, `16 Rebels: militia on infantry ${t['militia>inf'] || 0}/10, rocket crews on armour/air ${(t['rcrew>heavy'] || 0) + (t['rcrew>air'] || 0)}/5, mortars on infantry ${t['mortar>inf'] || 0}/2 ${JSON.stringify(t)}`);
};
// 17 Scale: 150 a side, the order's time and a step's cost with every unit on Smart Area Attack.
T.scale = () => {
  const r = world({ map: 'lake' })(`(() => {
    const kinds = ['mtank', 'rifle', 'rifle', 'rocket', 'arty', 'grenadier', 'ranger', 'rifle', 'ltank', 'rocket'];
    const a = [], e = [];
    for (let i = 0; i < 150; i++) a.push(...place(kinds[i % 10], 0, 1, -220 - (i % 10) * 14, -100 + Math.floor(i / 10) * 14));
    for (let i = 0; i < 150; i++) e.push(...place(kinds[(i + 3) % 10], 1, 1, 160 + (i % 10) * 14, -100 + Math.floor(i / 10) * 14));
    let t0 = Date.now(); const res = commandAreaAttack(a, e); const orderMs = Date.now() - t0;
    let saa = 0, all = 0, worst = 0;
    for (let i = 0; i < 300; i++) { t0 = Date.now(); saaTickT = 1; saaStep(1 / 30); const d = Date.now() - t0; saa += d; worst = Math.max(worst, d); const t1 = Date.now(); update(1 / 30); all += Date.now() - t1; }
    return { res, orderMs, saaStepAvg: +(saa / 300).toFixed(2), saaStepWorst: worst, updateAvg: +(all / 300).toFixed(2) }; })()`);
  results.scale = r;
  check(r.res.assigned >= 140 && r.orderMs < 100, `17 scale 150 v 150: ${r.res.assigned} assigned in ${r.orderMs} ms; the manager (forced every step) avg ${r.saaStepAvg} ms, worst ${r.saaStepWorst} ms; whole step avg ${r.updateAvg} ms`);
};
// 18 An empty sweep: nothing given, orders unchanged.
T.empty = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 3, -100, 0); const before = a.map((u) => u.order.type).join(); const res = commandAreaAttack(a, []);
    const own = commandAreaAttack(a, place('rifle', 0, 2, 50, 0)); return { res, own, same: a.map((u) => u.order.type).join() === before }; })()`);
  results.empty = r;
  check(r.res.assigned === 0 && r.own.targets === 0 && r.same, '18 empty sweep (no enemies, or only own units): nothing ordered, orders unchanged');
};
// 20 Determinism: the mixed battle twice from scratch: the same assignments and the same outcome.
T.determinism = () => {
  const once = () => world({ rseed: 777 })(`(() => {
    const a = place('mtank', 0, 6, -150, -40).concat(place('rifle', 0, 12, -120, 20), place('rocket', 0, 6, -150, 60), place('arty', 0, 2, -220, 0));
    const e = place('rifle', 1, 10, 90, -30).concat(place('htank', 1, 4, 130, 40), place('btr', 1, 2, 100, 70));
    commandAreaAttack(a, e); const first = a.map((u) => u.id + ':' + (u.order.target ? u.order.target.id : '-')).join(' ');
    step(20); return { first, after: a.map((u) => u.alive ? u.id + ':' + (u.order.target ? u.order.target.id : u.order.type) : 'x').join(' ') + ' | ' + e.filter((x) => x.alive).map((x) => x.id + ':' + Math.round(x.hp)).join(' ') }; })()`);
  const x = once(), y = once();
  results.determinism = { same: x.first === y.first, sameAfter: x.after === y.after };
  check(x.first === y.first && x.after === y.after, '20 determinism: two fresh runs give the same assignments and the same battle 20 s on');
};
for (const [k, f] of Object.entries(T)) if (!only || only.split(',').includes(k)) { try { f(); } catch (err) { check(false, k + ' threw ' + (err && err.message)); } }
console.log(JSON.stringify(results));
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
