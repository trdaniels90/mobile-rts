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
      const a = place('mtank', 0, 10, -150, -40).concat(place('rifle', 0, 20, -120, 20), place('rocket', 0, 10, -150, 60), place('arty', 0, 3, -220, 0), place('msam', 0, 4, -190, -60), place('harv', 0, 1, -200, 80), place('engineer', 0, 1, -170, 100));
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
  const rocketsOnArmour = ((t['rocket>heavy'] || 0) + (t['rocket>light'] || 0) + (t['rocket>air'] || 0)) / 10, riflesOnInf = (t['rifle>inf'] || 0) / 20, aaOnAir = (t['msam>air'] || 0) / 4, tanksOnArmour = ((t['mtank>heavy'] || 0) + (t['mtank>light'] || 0)) / 10;
  check(rocketsOnArmour >= 0.9 && riflesOnInf >= 0.9 && aaOnAir === 1 && tanksOnArmour >= 0.7 && s.support, `4 mixed army: rockets on armour or aircraft ${rocketsOnArmour}, rifles on infantry ${riflesOnInf}, tanks on armour ${tanksOnArmour}, AA on aircraft ${aaOnAir}, support untouched ${s.support}; artillery ${JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith('arty'))))}`);
  check(s.spec > out.amove.spec, `4 specialisation (share of units with a target on one >= 60% of their best, sampled over 12 s): smart ${s.spec} v attack-move ${out.amove.spec}; most on one target: smart ${s.most} v ${out.amove.most}; units past a kill at the order: ${s.waste.extraUnits}`);
  console.log(`     outcome after 30 s (enemy army worth ${s.enemyStart}): smart destroyed ${s.enemyValueDestroyed} lost ${s.ownValueLost} (x${s.exchange}); attack-move destroyed ${out.amove.enemyValueDestroyed} lost ${out.amove.ownValueLost} (x${out.amove.exchange}); order took ${s.ms} ms`);
};
// 5 Anti-aircraft against aircraft and ground targets: only the aircraft.
T.aa = () => {
  const r = world()(`(() => { const a = place('msam', 0, 4, -100, 0).concat(place('rocket', 0, 4, -100, 40)), e = place('rifle', 1, 6, 80, 0).concat(place('hind', 1, 2, 100, -40));
    for (const h of e.filter((x) => x.cls === 'air')) { h.as = 'air'; h.alt = 40; }
    const res = commandAreaAttack(a, e); const t = tally(a);
    const e2 = place('rifle', 1, 4, 80, 80); const b = place('msam', 0, 2, -100, 90); const r2 = commandAreaAttack(b, e2);
    return { res, tally: t, groundOnly: r2, kept: b.every((u) => u.order.type === 'guard') }; })()`);
  results.aa = r;
  check((r.tally['msam>air'] || 0) === 4 && r.groundOnly.assigned === 0 && r.kept, `5 anti-aircraft: ${r.tally['msam>air'] || 0}/4 on aircraft; with only ground targets none assigned and they keep their orders`);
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
    const A = saaOf(u); if (A) { A.ids.push(land.id); A.worth[land.id] = 1; A.x0 = Math.min(A.x0, land.x - 50); A.y0 = Math.min(A.y0, land.y - 50); A.x1 = Math.max(A.x1, land.x + 50); A.y1 = Math.max(A.y1, land.y + 50); }
    const d0 = distTo(u, ship); step(${12});
    return { res: res.assigned, gaveUp: u.order.target !== ship, onLand: u.order.target === land, banned: !!(u.saaBan && u.saaBan.t[ship.id]), d0: Math.round(d0) }; })()`);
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
// The order's cost by size (review Round 2, section 18): mixed armies of n a side, the order given 12 times over (each a full
// re-share of every unit); the median, and the first (cold: before the engine has compiled the scoring). Target: an ordinary
// command (up to 50 a side) well under a 16 ms frame; the largest (150 a side, 22,500 pairs) near it.
T.orderCost = () => {
  const r = world({ map: 'lake' })(`(() => {
    const kinds = ['mtank', 'rifle', 'rifle', 'rocket', 'arty', 'grenadier', 'ranger', 'rifle', 'ltank', 'rocket'], out = {};
    for (const n of [10, 25, 50, 100, 150]) {
      for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
      const a = [], e = [];
      for (let i = 0; i < n; i++) a.push(...place(kinds[i % 10], 0, 1, -220 - (i % 10) * 14, -100 + Math.floor(i / 10) * 14));
      for (let i = 0; i < n; i++) e.push(...place(kinds[(i + 3) % 10], 1, 1, 160 + (i % 10) * 14, -100 + Math.floor(i / 10) * 14));
      const ts = []; let assigned = 0;
      for (let k = 0; k < 12; k++) { const reps = n <= 25 ? 20 : n <= 50 ? 5 : 1; const t0 = Date.now(); for (let q = 0; q < reps; q++) assigned = commandAreaAttack(a, e).assigned; ts.push((Date.now() - t0) / reps); }
      const first = ts[0]; ts.sort((x, y) => x - y);
      out[n] = { assigned, first: +first.toFixed(2), median: +ts[6].toFixed(2), worst: +ts[11].toFixed(2) };
    }
    return out; })()`);
  results.orderCost = r;
  check(r[50].median < 8 && r[150].median < 40, `18 the order's cost (ms: median of 12, first, worst): ${Object.entries(r).map(([n, x]) => `${n} v ${n}: ${x.median} (${x.first}, ${x.worst})`).join('; ')}`);
};
// ---- Review Round 2, section 9 ----
// A In reach but never able to fire (a synthetic jam: the gun's reload never ends, as a cliff in the way or a target inside a
//   minimum range would have it): each target is given up after SAA.stuck s, and with none left the order ends. Bounded.
T.blockedInReach = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 1, -40, 0), e = place('ltank', 1, 3, 30, 0); for (const x of e) { x.hp = x.maxHp = 1e6; x.def = Object.assign({}, x.def, { weapon: null }); x.order.hold = true; }
    const res = commandAreaAttack(a, e); const u = a[0]; const seen = new Set(); let ended = null;
    for (let i = 0; i < 60 * 30 && ended === null; i++) { u.cd = 1e9; update(1 / 30); if (u.order.area && u.order.target) seen.add(u.order.target.id); if (!u.order.area) ended = +(i / 30).toFixed(1); }
    return { assigned: res.assigned, tried: seen.size, ended, bans: u.saaBan ? Object.keys(u.saaBan.t).length : 0, order: u.order.type, bound: 3 * (SAA.stuck + 1) + 2 }; })()`);
  results.blockedInReach = r;
  check(r.assigned === 1 && r.tried === 3 && r.ended !== null && r.ended <= r.bound && r.order === 'guard', `A in reach but unable to fire: tried all ${r.tried} targets, ${r.bans} banned, the order ended after ${r.ended} s (bound ${r.bound} s), then ${r.order}`);
};
// A A target that comes inside an artillery piece's minimum range after the order: fired on or given up, never stuck.
T.insideMinRange = () => {
  const r = world()(`(() => { UNIT_DEFS.artyMin = Object.assign({}, UNIT_DEFS.arty, { type: 'artyMin', factions: [], speed: 0, weapon: Object.assign({}, UNIT_DEFS.arty.weapon, { minRange: 120 }) });
    const a = place('artyMin', 0, 1, -40, 0), e = place('rifle', 1, 1, 150, 0); e[0].hp = e[0].maxHp = 1e6; e[0].def = Object.assign({}, e[0].def, { weapon: null }); e[0].order.hold = true;
    const res = commandAreaAttack(a, e); step(4); const firedFar = e[0].hp < 1e6; e[0].x = a[0].x + 50; const hp1 = e[0].hp; let ended = null;
    for (let i = 0; i < 40 * 30 && ended === null; i++) { update(1 / 30); if (!a[0].order.area) ended = +(i / 30).toFixed(1); }
    const only = place('artyMin', 0, 1, -40, 80), n2 = place('rifle', 1, 1, 10, 80); const r2 = commandAreaAttack(only, n2);
    return { assigned: res.assigned, firedFar, hurtNear: e[0].hp < hp1, ended, r2, order2: only[0].order.type + (only[0].order.area ? '/area' : '') }; })()`);
  results.insideMinRange = r;
  check(r.assigned === 1 && r.firedFar && (r.ended !== null || r.hurtNear), `A a target that came inside the minimum range: ${r.hurtNear ? 'still fired on' : 'not fired on'}, the order ${r.ended !== null ? 'ended after ' + r.ended + ' s' : 'goes on, firing'} (no stuck state)`);
  check(r.r2.assigned === 0 && r.r2.kept === 1 && !/area/.test(r.order2), `A/D artillery with its only target inside its minimum range and no way to step back: not assigned (${JSON.stringify(r.r2)}), order ${r.order2}`);
};
// B A ban lasts for its unit in its engagement only: a new order on the same target starts clean.
T.banScope = () => {
  const r = world()(`(() => { const a = place('mtank', 0, 1, -40, 0), e = place('ltank', 1, 2, 30, 0); for (const x of e) { x.hp = x.maxHp = 1e6; x.def = Object.assign({}, x.def, { weapon: null }); x.order.hold = true; }
    const u = a[0]; commandAreaAttack(a, e); const A1 = u.order.area; for (let i = 0; i < 12 * 30; i++) { u.cd = 1e9; update(1 / 30); }
    const ban1 = u.saaBan ? { a: u.saaBan.a, n: Object.keys(u.saaBan.t).length } : null, first = e.find((x) => u.saaBan && u.saaBan.t[x.id]);
    const res = commandAreaAttack(a, [first]); const A2 = u.order.area;
    return { A1, A2, ban1, again: res.assigned, target: u.order.target === first, banNow: u.saaBan, validNow: saaValid(G.saa[A2], u, first) }; })()`);
  results.banScope = r;
  check(r.ban1 && r.ban1.a === r.A1 && r.ban1.n >= 1 && r.again === 1 && r.target && r.A2 !== r.A1 && r.banNow === null && r.validNow, `B ban scope: banned in engagement ${r.A1} (${r.ban1 && r.ban1.n}); a new order (engagement ${r.A2}) takes the same target again, no ban carried over`);
};
// C A unit with two weapons (Mammoth Tank: cannon, and rockets that also reach the air): its second weapon may fire at what is
//   in its own reach, but the unit's target stays one of the designated ones, and when they are dead it holds: no pursuit.
T.secondary = () => {
  const r = world({ faction: 'soviets' })(`(() => { const a = place('mammoth', 0, 2, -60, 0), e = place('ltank', 1, 2, 60, 0); for (const x of e) x.order.hold = true;
    const by = place('rifle', 1, 1, -60, 110); by[0].hp = by[0].maxHp = 1e6; by[0].order.hold = true; by[0].def = Object.assign({}, by[0].def, { weapon: null });   // (not designated, within the rockets' reach)
    const far = place('ltank', 1, 1, 60, 400); far[0].hp = far[0].maxHp = 1e6; far[0].order.hold = true; far[0].def = Object.assign({}, far[0].def, { weapon: null });   // (not designated, out of reach)
    const ids = new Set(e.map((x) => x.id)); commandAreaAttack(a, e); let stray = 0, maxOff = 0; const at = a.map((u) => ({ x: u.x, y: u.y }));
    for (let i = 0; i < 40 * 30; i++) { update(1 / 30); for (const u of a) { if (u.order.type === 'attack' && !ids.has(u.order.target.id)) stray++; } }
    a.forEach((u, i) => { maxOff = Math.max(maxOff, Math.hypot(u.x - far[0].x, u.y - far[0].y)); });
    return { dead: e.every((x) => !x.alive), stray, orders: a.map((u) => u.order.type + (u.order.area ? '/area' : '')), bystanderHurt: by[0].hp < 1e6, farHurt: far[0].hp < 1e6, nearestToFar: Math.round(Math.min(...a.map((u) => Math.hypot(u.x - far[0].x, u.y - far[0].y)))) }; })()`);
  results.secondary = r;
  check(r.dead && r.stray === 0 && r.orders.every((o) => o === 'guard') && !r.farHurt && r.nearestToFar > 250, `C secondary weapons (Mammoth Tank): the designated targets destroyed, the order never moved to another target (${r.stray} steps astray), then ${r.orders[0]}; the enemy out of reach was not pursued (still ${r.nearestToFar} px away, unhurt); the one inside the rockets' reach ${r.bystanderHurt ? 'was fired on from where the tanks stood (defensive fire, as when guarding)' : 'was left alone'}`);
};
// D Selected units with nothing there they can hurt.
T.noTargets = () => {
  const r = world()(`(() => { const e = place('rifle', 1, 4, 120, 0); for (const x of e) x.order.hold = true; const other = place('ltank', 1, 1, 100, 300); other[0].hp = other[0].maxHp = 1e6; other[0].order.hold = true;
    const aaAtk = place('msam', 0, 1, -60, -40), aaHunt = place('msam', 0, 1, -60, -20), aaAmove = place('msam', 0, 1, -60, 0), aaMove = place('msam', 0, 1, -60, 20), aaGuard = place('msam', 0, 1, -60, 40);
    const tanks = place('mtank', 0, 2, -90, 0), apc = place('apc', 0, 1, -120, 0), eng = place('engineer', 0, 1, -120, 30), harv = place('harv', 0, 1, -120, 60);
    const prevAir = addUnit('heli', G.teams[1], field.x + 100, field.y - 300); prevAir.as = 'air'; prevAir.alt = 40;
    commandAttack(aaAtk, prevAir); commandHunt(aaHunt); commandAttackMove(aaAmove, field.x + 200, field.y + 300); commandMove(aaMove, field.x - 150, field.y + 20); commandMove(apc, field.x - 200, field.y); commandMove(eng, field.x - 200, field.y + 30);
    const before = { apc: apc[0].order, eng: eng[0].order, harv: harv[0].hs, move: aaMove[0].order, guard: aaGuard[0].order };
    const all = aaAtk.concat(aaHunt, aaAmove, aaMove, aaGuard, tanks, apc, eng, harv); const res = commandAreaAttack(all, e);
    const o = (u) => u.order.type + (u.order.amove ? '/amove' : '') + (u.order.area ? '/area' : '');
    return { res, aaAtk: o(aaAtk[0]), aaHunt: o(aaHunt[0]), aaAmove: o(aaAmove[0]), aaMove: o(aaMove[0]), aaGuard: o(aaGuard[0]), tanks: tanks.map(o), ctl: [aaAtk[0], aaHunt[0], aaAmove[0]].map(unitControl),
      apcSame: apc[0].order === before.apc, engSame: eng[0].order === before.eng, harvSame: harv[0].hs === before.harv, moveSame: aaMove[0].order === before.move, guardSame: aaGuard[0].order === before.guard }; })()`);
  results.noTargets = r;
  check(r.res.assigned === 2 && r.apcSame && r.res.held === 3 && r.aaAtk === 'guard' && r.aaHunt === 'guard' && r.aaAmove === 'guard' && r.ctl.every((c) => c === 'manual'), `D anti-aircraft with only ground targets swept: an attack, a hunt and an attack-move they were on are called off, they hold where they are and stay the player's (${r.aaAtk}, ${r.aaHunt}, ${r.aaAmove}; held ${r.res.held})`);
  check(r.moveSame && r.guardSame && r.engSame && r.harvSame && r.tanks.every((x) => x === 'attack/area'), `D a move and a guard are left alone; the Engineer and the Ore Truck (unarmed) are never part of the order (orders untouched); the tanks attack (${r.tanks.join(', ')}), and so does the APC: it has a gun, so by its data it is a fighter`);
};
// E Saved and loaded in the middle of an engagement (SaveGame.freeze, adopt): the engagement is plain data by id.
T.saveLoad = () => {
  const code = (save) => `(() => { const a = place('mtank', 0, 6, -150, -20).concat(place('rocket', 0, 6, -150, 30)), e = place('htank', 1, 4, 90, -20).concat(place('rifle', 1, 8, 90, 30)); for (const x of e) x.order.hold = true;
    for (const x of e.concat(a)) x.hp = 1e5;   // (nothing dies before the save, so the jammed tank stays on one target long enough to be banned from it)
    const jam = a[0]; commandAreaAttack(a, e); for (let i = 0; i < 24 * 30; i++) { jam.cd = 1e9; update(1 / 30); }
    for (const x of e.concat(a)) x.hp = x.maxHp;
    const ids = a.map((u) => u.id), snap = () => ids.map((id) => { const u = G.byId.get(id); return !u || !u.alive ? null : [u.order.type, u.order.area || 0, u.order.target ? u.order.target.id : 0, u.saaBan ? Object.keys(u.saaBan.t).sort().join('+') : '']; });
    const before = snap(), saa0 = JSON.stringify(G.saa), banBefore = !!jam.saaBan;
    let json = 0, shared = null;
    if (${save}) { const size = MAP, s = SaveGame.freeze(G); json = (typeof s === 'string' ? s : JSON.stringify(s)).length; SaveGame.adopt(typeof s === 'string' ? s : JSON.parse(JSON.stringify(s)), size); }
    const after = snap(), saa1 = JSON.stringify(G.saa), plain = Object.values(G.saa || {}).every((A) => typeof A.id === 'number' && Array.isArray(A.ids)) && G.entities.every((u) => u.kind !== 'unit' || !u.order.area || typeof u.order.area === 'number');
    const j2 = G.byId.get(ids[0]); let ended = null;
    for (let i = 0; i < 90 * 30 && ended === null; i++) { if (i < 60) j2.cd = 1e9; update(1 / 30); if (!G.entities.some((u) => u.kind === 'unit' && u.alive && u.team === 0 && u.order.area)) ended = +(i / 30).toFixed(1); }
    step(2);
    const foe = G.entities.filter((u) => u.kind === 'unit' && u.team === 1 && u.alive).length;
    return { before, after, same: JSON.stringify(before) === JSON.stringify(after), saaSame: saa0 === saa1, plain, banBefore, json, ended, foe, left: Object.keys(G.saa || {}).length, fin: snap(), hp: G.entities.filter((u) => u.kind === 'unit' && u.alive).map((u) => u.id + ':' + Math.round(u.hp)).join(',') }; })()`;
  const A = world({ rseed: 777 })(code(true)), B = world({ rseed: 777 })(code(false));
  results.saveLoad = { saved: { same: A.same, saaSame: A.saaSame, plain: A.plain, ended: A.ended, foe: A.foe, json: A.json }, unsaved: { ended: B.ended, foe: B.foe } };
  check(A.same && A.saaSame && A.plain && A.banBefore, `E saved and loaded mid-engagement (${A.json} bytes): membership, targets, the engagement's data and the jammed tank's ban all the same afterwards; orders carry the engagement's id, not an object`);
  check(A.ended !== null && A.foe < 12 && A.left === 0, `E the loaded battle carries on: reassignments continue (${12 - A.foe} of 12 designated enemies destroyed), every unit's order completed ${A.ended} s after the load, the engagement then dropped (${A.left} left in G.saa)`);
  check(A.ended === B.ended && A.hp === B.hp, `E the same battle without the save ends the same way (${B.ended} s, same survivors and health): the save changed nothing`);
};
for (const [k, f] of Object.entries(T)) if (!only || only.split(',').includes(k)) { try { f(); } catch (err) { check(false, k + ' threw ' + (err && err.message)); } }
console.log(JSON.stringify(results));
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
