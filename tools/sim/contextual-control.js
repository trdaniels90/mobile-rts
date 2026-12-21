// Manual control across the contextual commands (Round 3, section 5). Headless, PASS or FAIL.
//   node tools/sim/contextual-control.js <repo>
// The rule: a unit the player has given an order is the player's until the player releases it; finishing the order does not
// release it. Each scenario starts from units the GAME holds (auto, staged at the base, as new units are), gives one
// contextual order, lets it finish, then runs 200 s with Auto Dispatch ON and the enemy base known, and checks the unit is
// still 'manual', never staged, never sent hunting, on the stance it had, and that RELEASE afterwards does hand it back.
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const LIB = `var after = (us, secs) => { let hunt = 0, staged = 0; me.auto = true; const at = us.map((u) => [u.x, u.y]); let worst = 0;
    for (let s = 0; s < (secs || 200); s++) { step(1); us.forEach((u, i) => { if (!u.alive) return; if (u.order.type === 'hunt') hunt++; if (u.staged) staged++; worst = Math.max(worst, Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL); }); }
    return { hunt, staged, worst: +worst.toFixed(1), ctl: [...new Set(us.map(unitControl))].join(), stance: [...new Set(us.map(stanceOf))].join(), alive: us.filter((u) => u.alive).length }; };
  var autoUnits = (type, n, at) => { const a = mk(type, 0, n, at); for (const u of a) u.staged = true; return a; };
  var release = (us) => { const n = commandRelease(us); step(5); return { n, ctl: [...new Set(us.map(unitControl))].join(), ord: [...new Set(us.map((u) => u.order.type))].join() }; };`;
// Phase 2.12: the cells scatterSpot's rule could accept for a unit leaving the pad at `near` (world.js scatterSpot: the side's
// non-defence buildings within BASE_REACH of it, all of them if none is; a point (half the larger side + 1 to + 5 cells) from a
// building's centre, snapped to its cell: in the map, freeCell, off ore, not reserved, roomyCell, not within 2.5 cells of a factory's
// exit). strict: only cells whose centre lies on that ring (each surely reachable by the draw: a subset); otherwise every cell the
// ring touches (a superset, half a cell's diagonal either side). Used to show normal parking available (strict > 0) or not (superset 0).
const PARK = `var parkCells = (team, near, strict) => {
    let mine = buildingsOf(team.id).filter((b) => !b.def.defense); const local = mine.filter((b) => Math.hypot(b.x - near.x, b.y - near.y) < BASE_REACH); if (local.length) mine = local;
    const half = strict ? 0 : CELL * Math.SQRT1_2 + 0.01, out = new Set();
    for (const b of mine) { const lo = (Math.max(b.w, b.h) / 2 + 1) * CELL - half, hi = (Math.max(b.w, b.h) / 2 + 5) * CELL + half, R = Math.ceil(hi / CELL) + 1, bx = Math.floor(b.x / CELL), by = Math.floor(b.y / CELL);
      for (let y = by - R; y <= by + R; y++) for (let x = bx - R; x <= bx + R; x++) { if (!inMap(x, y)) continue; const c = idx(x, y), p = cellCenter(c), r = Math.hypot(p.x - b.x, p.y - b.y); if (r < lo || r > hi) continue;
        if (!freeCell(c) || G.ore[c] || G.resv[c] || !roomyCell(c)) continue;
        if (mine.some((e) => e.def.exit && e.exitCell !== undefined && Math.hypot(x - cellX(e.exitCell), y - cellY(e.exitCell)) < 2.5)) continue;
        out.add(c); } }
    return out; };
  var ringCells = (team, near) => { let mine = buildingsOf(team.id).filter((b) => !b.def.defense); const local = mine.filter((b) => Math.hypot(b.x - near.x, b.y - near.y) < BASE_REACH); if (local.length) mine = local;
    const half = CELL * Math.SQRT1_2 + 0.01, out = new Set();
    for (const b of mine) { const lo = (Math.max(b.w, b.h) / 2 + 1) * CELL - half, hi = (Math.max(b.w, b.h) / 2 + 5) * CELL + half, R = Math.ceil(hi / CELL) + 1, bx = Math.floor(b.x / CELL), by = Math.floor(b.y / CELL);
      for (let y = by - R; y <= by + R; y++) for (let x = bx - R; x <= bx + R; x++) { if (!inMap(x, y)) continue; const c = idx(x, y), p = cellCenter(c), r = Math.hypot(p.x - b.x, p.y - b.y); if (r >= lo && r <= hi) out.add(c); } }
    return out; };`;
const kept = (r, n, stance) => r.ctl === 'manual' && !r.hunt && !r.staged && r.alive === n && (!stance || r.stance === stance);
let run, r;
// Repair (the review's finding: commandRepair did not take the unit over, so endRepair handed it to Auto Dispatch).
run = world(); run(LIB); run(PARK);
r = J(run, `const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9;
  const res0 = {}; const a = autoUnits('mtank', 3, { x: cy0.x + 150, y: cy0.y + 150 }), others = autoUnits('mtank', GROUP_SIZE, { x: cy0.x - 140, y: cy0.y + 120 }); for (const u of a) u.hp = Math.round(u.maxHp * 0.3); setStance([a[2]], 'aggressive');
  /* Where each one waits after its repair, checked against the rule the game uses, not a radius (Phase 2.11): endRepair sends a
     unit the player holds to scatterSpot(team, u), called from where the unit stands as it leaves the pad. scatterSpot (world.js)
     picks a cell centre round one of the side's non-defence buildings within BASE_REACH of that place (all of them if none is),
     (half the building's larger side + 1 to + 5 cells) from its centre, in the map, free, off ore, not reserved, roomy, not within
     2.5 cells of a factory's exit, or else the rally point. The call is wrapped (counting only: the original picks) and its answer
     checked against those criteria in the same moment, from the same state; then the unit must be guarding exactly that spot and
     standing on it (within 1.5 cells) 200 s later. */
  const waits = new Map(), scatter0 = scatterSpot, inEnd = { u: null }, endRepair0 = endRepair;
  endRepair = function (u) { inEnd.u = u; try { return endRepair0(u); } finally { inEnd.u = null; } };
  scatterSpot = function (team, near) {
    const out = scatter0(team, near), u = inEnd.u;
    if (u && near === u) {
      let mine = buildingsOf(team.id).filter((b) => !b.def.defense); const local = mine.filter((b) => Math.hypot(b.x - near.x, b.y - near.y) < BASE_REACH); if (local.length) mine = local;
      const c = cellOfPos(out.x, out.y), rp = rallyPoint(team), half = CELL * Math.SQRT1_2 + 0.01;
      const ring = mine.filter((b) => { const r = Math.hypot(out.x - b.x, out.y - b.y), lo = (Math.max(b.w, b.h) / 2 + 1) * CELL, hi = (Math.max(b.w, b.h) / 2 + 5) * CELL; return r >= lo - half && r <= hi + half; });
      const atExit = mine.some((e) => e.def.exit && e.exitCell !== undefined && Math.hypot(cellX(c) - cellX(e.exitCell), cellY(c) - cellY(e.exitCell)) < 2.5);
      const centre = cellCenter(c), isCentre = centre.x === out.x && centre.y === out.y;
      const why = !isCentre ? 'not a cell centre' : !ring.length ? 'not round a building of this base' : !inMap(cellX(c), cellY(c)) ? 'off the map' : !freeCell(c) ? 'not free' : G.ore[c] ? 'on ore' : G.resv[c] ? 'reserved' : !roomyCell(c) ? 'not roomy' : atExit ? 'by an exit' : '';
      const fallback = out.x === rp.x && out.y === rp.y && !!why;   // (the rally point itself, and not a spot the rule found)
      waits.set(u, { x: out.x, y: out.y, valid: !why || fallback, why: why || 'ok', round: ring.map((b) => b.type).join('/'), fallback, cands: parkCells(team, near, true).size });
    }
    return out;
  };
  const was = a.map(unitControl).join(); me.auto = true; commandRepair(a, d); const now = a.map(unitControl).join();
  let done = -1; for (let s = 0; s < 400 && done < 0; s++) { step(1); if (a.every((u) => u.hp >= u.maxHp && u.order.type !== 'repair')) done = s; }
  scatterSpot = scatter0; endRepair = endRepair0; res0.spots = a.map((u) => { const w = waits.get(u); return w ? w.round + (w.fallback ? ' (rally point)' : '') : 'none'; }).join(', ');
  const res = after(a); Object.assign(res, res0); res.was = was; res.now = now; res.done = done; res.nearDepot = a.filter((u) => { const w = waits.get(u); return !!w && w.valid && u.order.type === 'guard' && u.order.x === w.x && u.order.y === w.y && Math.hypot(u.x - w.x, u.y - w.y) <= CELL * 1.5; }).length; res.why = a.map((u) => { const w = waits.get(u); return w ? (w.valid ? 'ok' : w.why) + '@' + Math.round(Math.hypot(u.x - w.x, u.y - w.y) / CELL * 10) / 10 + (u.order.x === w.x && u.order.y === w.y ? '' : ',moved-order') : 'no-endRepair-spot'; }).join(' '); res.pad = !d.svc; res.fallbacks = a.filter((u) => { const w = waits.get(u); return !w || w.fallback; }).length; res.cands = a.map((u) => { const w = waits.get(u); return w ? w.cands : -1; }).join('/'); res.farthest = Math.max(...a.map((u) => far(u, d))).toFixed(1); res.othersOut = others.filter((u) => u.order.type === 'hunt' || !inBase(me, u)).length;
  res.st2 = stanceOf(a[2]); res.rel = release(a.slice(0, 1)); res.keptAfter = a.slice(1).map(unitControl).join(); return res;`);
ok(r.was === 'auto,auto,auto' && r.now === 'manual,manual,manual' && r.done >= 0 && kept(r, 3) && r.nearDepot === 3 && r.pad && r.othersOut >= 8 && r.st2 === 'aggressive',
  `repair: three damaged tanks the game held (${r.was}), ordered to the Service Depot with Auto Dispatch on: the player's from the order (${r.now}); repaired after ${r.done} s; 200 s later still ${r.ctl}, hunting ${r.hunt}, staged ${r.staged}, all three waiting on a spot the game's own rule (endRepair -> scatterSpot from the pad) could pick (${r.nearDepot}: ${r.why}; round ${r.spots}; at most ${r.farthest} cells from the depot), the pad free, the stance one of them had kept (${r.st2}); meanwhile ${r.othersOut} other waiting tanks went out with the waves`);
ok(r.rel.n === 1 && r.rel.ctl === 'auto' && r.rel.ord === 'hunt' && r.keptAfter === 'manual,manual', `repair: afterwards RELEASE on one of them hands it back (${r.rel.ctl}, ${r.rel.ord}); the other two stay the player's`);
ok(r.fallbacks === 0 && r.cands.split('/').every((n) => +n > 0), `repair, normal parking available (Phase 2.12): as each tank left the pad the rule had valid cells round the depot's base (${r.cands} cells on the ring, strict), and none of the three was sent to the rally-point fallback (${r.fallbacks} fallbacks): ${r.spots}`);
// Phase 2.12: the fallback. Parking deliberately unavailable: in the moment a repaired tank leaves the pad, every cell the rule's ring
// touches round the base's buildings is reserved (G.resv, a superset of what scatterSpot may draw; restored straight after). The rule
// must then answer rallyPoint(team), and the tank, still the player's, waits there. Normal parking is checked to exist just before.
run = world(); run(LIB); run(PARK);
r = J(run, `const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9;
  const a = autoUnits('mtank', 2, { x: cy0.x + 150, y: cy0.y + 150 }); for (const u of a) u.hp = Math.round(u.maxHp * 0.3);
  const rec = new Map(), scatter0 = scatterSpot, endRepair0 = endRepair, inEnd = { u: null };
  endRepair = function (u) {
    const team = G.teams[u.team], before = parkCells(team, u, true).size, ring = [...ringCells(team, u)], saved = ring.map((c) => G.resv[c]);
    for (const c of ring) G.resv[c] = 1;
    const after = parkCells(team, u, false).size;
    inEnd.u = u; let out;
    try { out = endRepair0(u); } finally { inEnd.u = null; ring.forEach((c, i) => { G.resv[c] = saved[i]; }); }
    const w = rec.get(u) || {}; w.before = before; w.after = after; w.ring = ring.length; rec.set(u, w); return out;
  };
  scatterSpot = function (team, near) { const out = scatter0(team, near); if (inEnd.u && near === inEnd.u) { const rp = rallyPoint(team); rec.set(near, Object.assign(rec.get(near) || {}, { x: out.x, y: out.y, rally: out.x === rp.x && out.y === rp.y })); } return out; };
  /* (Both are sent to the one rally point: the second settles beside the first, and world.js followPath then moves its guard spot to
     where it stopped ("Settled short of the exact point (beside a crowd)"), so the guard spot is checked within 1.5 cells.) */
  me.auto = true; commandRepair(a, d);
  let done = -1; for (let s = 0; s < 400 && done < 0; s++) { step(1); if (a.every((u) => u.hp >= u.maxHp && u.order.type !== 'repair')) done = s; }
  scatterSpot = scatter0; endRepair = endRepair0;
  const rp = rallyPoint(me), res = after(a); res.done = done;
  res.each = a.map((u) => { const w = rec.get(u) || {}; return { before: w.before, after: w.after, ring: w.ring, rally: !!w.rally, guardRally: u.order.type === 'guard' && Math.hypot(u.order.x - rp.x, u.order.y - rp.y) <= CELL * 1.5, ord: +(Math.hypot(u.order.x - rp.x, u.order.y - rp.y) / CELL).toFixed(1), near: +(Math.hypot(u.x - rp.x, u.y - rp.y) / CELL).toFixed(1) }; });
  return res;`);
ok(r.done >= 0 && r.each.length === 2 && r.each.every((e) => e.before > 0 && e.after === 0 && e.rally && e.guardRally && e.near <= 2.5) && kept(r, 2),
  `repair, parking deliberately unavailable (Phase 2.12): with every cell of the ring round the base reserved as the tank leaves the pad (valid cells before ${r.each.map((e) => e.before).join('/')}, after ${r.each.map((e) => e.after).join('/')}), scatterSpot answers the rally point (${r.each.map((e) => e.rally).join('/')}); 200 s later both still guard it (${r.each.map((e) => e.guardRally).join('/')}; guard spot ${r.each.map((e) => e.ord).join('/')} cells from it), standing within ${r.each.map((e) => e.near).join('/')} cells, ${r.ctl}, hunting ${r.hunt}, staged ${r.staged}`);
// Phase 2.12, measured (not asserted: the game's rule is sampled): with parking scarce rather than absent (every ring cell reserved
// except a few) scatterSpot still draws only 14 random points, so it can answer the rally point although a valid cell exists.
run = world(); run(LIB); run(PARK);
r = J(run, `const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9; const u = mk('mtank', 0, 1, { x: d.x, y: d.y + 60 })[0];
  const ring = [...ringCells(me, u)], ok0 = [...parkCells(me, u, true)], out = {};
  for (const keep of [1, 3, 10, 30, 'all']) { const open = keep === 'all' ? new Set(ring) : new Set(ok0.slice(0, keep * 7).filter((_, i) => i % 7 === 0)); const saved = ring.map((c) => G.resv[c]); for (const c of ring) if (!open.has(c)) G.resv[c] = 1;
    const valid = parkCells(me, u, false).size, rp = rallyPoint(me); let fb = 0; for (let k = 0; k < 200; k++) { const s = scatterSpot(me, u); if (s.x === rp.x && s.y === rp.y) fb++; }
    ring.forEach((c, i) => { G.resv[c] = saved[i]; }); out[keep] = { valid, fallbackPer200: fb }; }
  return out;`);
console.log('note scarce parking (cells left open -> valid cells by the rule, rally-point answers in 200 calls): ' + JSON.stringify(r));
run = world(); run(LIB);
r = J(run, `const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9; const a = autoUnits('mtank', 2, { x: cy0.x + 150, y: cy0.y + 150 }); for (const u of a) u.hp = Math.round(u.maxHp * 0.5);
  G.teams[0].isAI = true; commandRepair(a, d, false); const ai = a.map((u) => !!u.manual).join(); G.teams[0].isAI = false;
  setStance(a, 'hold'); commandRepair(a, d); let done = -1; for (let s = 0; s < 400 && done < 0; s++) { step(1); if (a.every((u) => u.hp >= u.maxHp && u.order.type !== 'repair')) done = s; } const res = after(a); res.ai = ai; res.done = done; return res;`);
ok(r.ai === 'false,false' && r.done >= 0 && kept(r, 2, 'hold'), `repair: the computer's own repairs (ai.js) take nothing over (${r.ai}); a Hold Position unit sent to repair comes off the pad still on Hold Position (${r.stance}), ${r.ctl}`);
// The Tunnel Network (Rebels).
run = world({ faction: 'rebels', sides: [{ faction: 'rebels', ally: 0 }, { faction: 'soviets', ally: 1 }] }); run(LIB);
r = J(run, `const t1 = addBuilding('route', me, cy0.cx + 6, cy0.cy + 8), p2 = spot(0.45), c2 = cellOfPos(p2.x, p2.y), t2 = addBuilding('route', me, cellX(c2), cellY(c2)); for (const t of [t1, t2]) { t.buildT = 1; t.hp = t.maxHp = 1e9; }
  const a = autoUnits('militia', 4, { x: t1.x + 60, y: t1.y + 70 }).concat(autoUnits('scrapjaw', 2, { x: t1.x + 60, y: t1.y + 110 })); setStance(a.slice(0, 2), 'holdfire'); const ids = a.map((u) => u.id);
  me.auto = true; const sent = NetCore.applyCommand(0, { f: 'commandRoute', a: [a.map((u) => ({ $e: u.id })), { $e: t1.id }, t2.id] });
  let inN = 0; for (let s = 0; s < 120; s++) { step(1); inN = routeOf(me).net.length; if (!a.some((u) => u.alive)) break; }
  const under = routeOf(me).net.length, held0 = NetCore.applyCommand(0, { f: 'commandTunnelHold', a: [{ $t: 0 }, t2.id, 'all'] }); step(8); const stillUnder = routeOf(me).net.length;
  const out0 = NetCore.applyCommand(0, { f: 'commandTunnelOut', a: [{ $t: 0 }, t2.id, 'all'] });
  for (let s = 0; s < 90 && routeOf(me).net.length; s++) step(1);
  const out = unitsOf(0).filter((u) => u.alive && !ids.includes(u.id)); const res = after(out); res.sent = sent; res.under = under; res.held0 = held0; res.stillUnder = stillUnder; res.out0 = out0; res.n = out.length;
  res.nearExit = out.filter((u) => far(u, t2) < 8).length; res.stances = out.map(stanceOf).sort().join(); res.rel = release(out.filter((u) => stanceOf(u) === 'guard').slice(0, 2)); return res;`);
ok(r.sent && r.under === 6 && r.held0 && r.stillUnder === 6 && r.out0 && r.n === 6 && kept(r, 6) && r.nearExit === 6 && r.stances === 'guard,guard,guard,guard,holdfire,holdfire',
  `tunnel (orders through the online host's entry point): six auto units sent in (${r.under} underground), held underground (${r.stillUnder}), then called out at the far tunnel: ${r.n} come out the player's (${r.ctl}), on the stances they went in with (${r.stances}); 200 s with Auto Dispatch on: hunting ${r.hunt}, staged ${r.staged}, all ${r.nearExit} still at the exit (moved at most ${r.worst} cells)`);
ok(r.rel.n === 2 && r.rel.ctl === 'auto', `tunnel: RELEASE afterwards hands two of them back (${r.rel.ctl}, ${r.rel.ord})`);
// A transport: board, drive, unload.
run = world(); run(LIB);
r = J(run, `const p = { x: cy0.x + 150, y: cy0.y + 150 }, apc = autoUnits('apc', 1, p)[0], inf = autoUnits('rifle', 4, { x: p.x + 40, y: p.y + 40 }, 16); setStance(inf.slice(0, 2), 'hold'); const ids = inf.map((u) => u.id);
  me.auto = true; commandBoard(inf, apc); for (let s = 0; s < 60 && (apc.cargo || []).length < 4; s++) step(1); const aboard = (apc.cargo || []).length;
  const q = spot(0.3); commandMove([apc], q.x, q.y); for (let s = 0; s < 120 && apc.dest; s++) step(1); commandUnload([apc]); for (let s = 0; s < 30 && (apc.cargo || []).length; s++) step(1);
  const out = unitsOf(0).filter((u) => u.alive && u.cls === 'inf' && !ids.includes(u.id)); const res = after(out.concat([apc])); res.aboard = aboard; res.n = out.length; res.stances = out.map(stanceOf).sort().join(); res.apc = unitControl(apc) + '/' + apc.order.type; res.nearDrop = out.filter((u) => far(u, q) < 8).length; return res;`);
ok(r.aboard === 4 && r.n === 4 && r.hunt === 0 && r.staged === 0 && r.stances === 'guard,guard,hold,hold' && r.nearDrop === 4 && /guard$/.test(r.apc), `transport: four auto riflemen board an APC, ride and are unloaded: they come out the player's on the stances they boarded with (${r.stances}); 200 s with Auto Dispatch on: hunting ${r.hunt}, staged ${r.staged}, all ${r.nearDrop} still where they were set down; the APC itself: ${r.apc}`);
// Deploy and pack up (Soviet Command Carrier), garrison and exit, an Engineer's job, attack ground, guard, stance.
run = world({ faction: 'soviets' }); run(LIB);
r = J(run, `const p = { x: cy0.x + 150, y: cy0.y + 150 }, c = autoUnits('ccar', 2, p); me.auto = true; commandDeploy(c); step(6); const up = c.map((u) => u.setup >= 1).join(); const r1 = after(c, 60); commandDeploy(c); step(6); const r2 = after(c, 60); return { up, r1, r2, down: c.map((u) => !(u.setup > 0)).join() };`);
ok(r.up === 'true,true' && r.r1.ctl === 'manual' && !r.r1.staged && r.r2.ctl === 'manual' && !r.r2.staged && r.down === 'true,true', `deploy and pack up (Command Carrier): the player's after DEPLOY (${r.r1.ctl}) and after PACK UP (${r.r2.ctl}), never staged`);
run = world({ map: 'village' }); run(LIB);
r = J(run, `const h = G.houses.filter((x) => x.alive).sort((a, b) => Math.hypot(a.x - cy0.x, a.y - cy0.y) - Math.hypot(b.x - cy0.x, b.y - cy0.y))[0];
  const inf = autoUnits('rifle', 3, { x: h.x + 50, y: h.y + 60 }, 16); setStance([inf[0]], 'aggressive'); me.auto = true; commandGarrison(inf, h); for (let s = 0; s < 60 && !inf.every((u) => u.inHouse); s++) step(1);
  const inside = inf.filter((u) => u.inHouse).length, ctlIn = [...new Set(inf.map(unitControl))].join(); const r1 = after(inf, 120); const stillIn = inf.filter((u) => u.inHouse).length; commandExit(inf); step(2); const res = after(inf); res.inside = inside; res.ctlIn = ctlIn; res.stillIn = stillIn; res.st0 = stanceOf(inf[0]); return res;`);
ok(r.inside === 3 && r.stillIn === 3 && kept(r, 3) && r.st0 === 'aggressive', `garrison and exit: three auto riflemen sent into a house stay in it (${r.stillIn} after 120 s with Auto Dispatch on), and after EXIT are the player's (${r.ctl}; hunting ${r.hunt}, staged ${r.staged}); stance kept (${r.st0})`);
run = world(); run(LIB);
r = J(run, `const p = spot(0.3), x = {}; me.auto = true;
  const each = (name, f) => { const a = autoUnits('mtank', 2, { x: cy0.x + 150 + Object.keys(x).length * 70, y: cy0.y + 160 }); f(a); step(3); const r0 = after(a, 60); x[name] = r0.ctl + (r0.staged ? '/STAGED' : '') + (r0.hunt && name !== 'ATTACK button' ? '/HUNT' : ''); };
  each('move', (a) => commandMove(a, p.x, p.y)); each('attack move', (a) => commandAttackMove(a, p.x, p.y + 60)); each('guard', (a) => commandGuard(a, p.x, p.y + 120)); each('attack ground', (a) => commandAttackGround(a, p.x + 200, p.y));
  each('stop', (a) => commandStop(a)); each('ATTACK button', (a) => commandHunt(a));
  const e = tough(mk('htank', 1, 2, { x: p.x + 300, y: p.y + 200 })); for (const u of e) u.cstance = 'holdfire'; if (typeof glimpse === 'function') glimpse(0, e[0].x, e[0].y, 6, 600);   // (fog R3: in the player's sight, as anything they order at is; before, the attack order took tanks there to see them for the next)
  each('attack', (a) => commandAttack(a, e[0])); each('Smart Area Attack', (a) => commandAreaAttack(a, e));
  const eng = autoUnits('engineer', 1, { x: cy0.x + 100, y: cy0.y + 220 }); const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = Math.round(d.maxHp * 0.5); commandEngineer(eng, d); x['engineer'] = unitControl(eng[0]);
  const st = autoUnits('mtank', 2, { x: cy0.x - 150, y: cy0.y + 160 }); setStance(st, 'hold'); step(2); const rs = after(st, 60); x['stance only (Hold Position)'] = rs.ctl + '/staged ' + rs.staged + '/hunting ' + rs.hunt + '/moved ' + rs.worst; return x;`);
const direct = ['move', 'attack move', 'guard', 'attack ground', 'stop', 'ATTACK button', 'attack', 'Smart Area Attack', 'engineer'];
ok(direct.every((k) => r[k] === 'manual') && /^auto\/staged 0\/hunting 0\/moved 0/.test(r['stance only (Hold Position)']), `every other order, from auto units with Auto Dispatch on: ${direct.map((k) => k + ' ' + r[k]).join(', ')}. A stance alone does not take a unit over (${r['stance only (Hold Position)']}): Hold Position keeps it out of every automatic movement all the same`);
// Fog R4: the scene above keeps the target in the player's sight (a glimpse). The same orders at an enemy the side has never seen
// (FOG_SIGHTED on its own): ATTACK on it, and Smart Area Attack on a group of them, do not chase it (no route to where it really is,
// no shot); the same orders once it has been seen close on it and fire (positive control); and an enemy seen, then gone out of sight
// while it moves on, is followed only to where it was last seen.
for (const mode of ['never seen', 'seen', 'seen then hidden']) {
  run = world(); run(LIB);
  r = J(run, `const p = spot(0.3); me.auto = true;
    const e = tough(mk('htank', 1, 2, { x: p.x + 300, y: p.y + 200 })); for (const u of e) u.cstance = 'holdfire';
    const sees = () => { liveSightOf = { G: null, t: -1, m: {} }; return e.map((u) => !!liveSight(0)[cellOfPos(u.x, u.y)]); };
    const out = {}, shots = { n: 0 }; const fw = fireWeapon; fireWeapon = function (src, w, tgt) { if (src && src.team === 0 && tgt && tgt.team === 1) shots.n++; return fw.apply(this, arguments); };
    const blindAtStart = sees().every((v) => !v);
    if ('${mode}' !== 'never seen') glimpse(0, e[0].x, e[0].y, 6, '${mode}' === 'seen' ? 600 : 2);
    if ('${mode}' === 'seen then hidden') step(0.5);
    const seenAtOrder = sees();
    const last = { x: e[0].x, y: e[0].y };
    for (const [name, f] of [['attack', (a) => commandAttack(a, e[0])], ['Smart Area Attack', (a) => commandAreaAttack(a, e)]]) {
      const a = tough(autoUnits('mtank', 2, { x: cy0.x + 150 + Object.keys(out).length * 70, y: cy0.y + 160 }));
      const d0 = Math.min(...a.map((u) => far(u, e[0]))); shots.n = 0;
      f(a);
      if ('${mode}' === 'seen then hidden') { step(3); for (const u of e) { u.x += 260; u.y -= 40; setGuard(u, u.x, u.y); } }
      step(40);
      const d1 = Math.min(...a.map((u) => far(u, e[0]))), dLast = Math.min(...a.map((u) => far(u, last)));
      out[name] = { d0: +d0.toFixed(1), d1: +d1.toFixed(1), toLast: +dLast.toFixed(1), shots: shots.n, ctl: [...new Set(a.map(unitControl))].join(), order: [...new Set(a.map((u) => u.order.type))].join() };
      for (const u of a) { u.alive = false; } G.entities = G.entities.filter((x) => x.alive); G.byId = new Map(G.entities.map((x) => [x.id, x]));
      if ('${mode}' === 'seen then hidden') { for (const u of e) { u.x -= 260; u.y += 40; setGuard(u, u.x, u.y); } glimpse(0, e[0].x, e[0].y, 6, 2); step(0.5); }
    }
    fireWeapon = fw; out.blindAtStart = blindAtStart; out.seenAtOrder = seenAtOrder; return out;`);
  console.log('     ' + mode + ': ' + JSON.stringify(r));
  const A = r.attack, S = r['Smart Area Attack'];
  if (mode === 'never seen') {
    ok(r.blindAtStart && r.seenAtOrder.every((v) => !v) && A.shots === 0 && S.shots === 0 && A.d1 > A.d0 - 3 && S.d1 > S.d0 - 3,
      `an attack order on a never-seen unit does not chase it (FOG_SIGHTED): ATTACK ${A.d0} -> ${A.d1} cells, ${A.shots} shots; Smart Area Attack ${S.d0} -> ${S.d1} cells, ${S.shots} shots`);
  } else if (mode === 'seen') {
    ok(A.d1 < A.d0 - 5 && S.d1 < S.d0 - 5 && A.shots > 0 && S.shots > 0, `positive control: the same orders with the target in sight close on it and fire (ATTACK ${A.d0} -> ${A.d1} cells, ${A.shots} shots; Smart Area Attack ${S.d0} -> ${S.d1}, ${S.shots} shots)`);
  } else {
    ok(r.seenAtOrder[0] && A.toLast < 6 && A.d1 > 6 && A.shots === 0, `seen, then out of sight while it moves on: ATTACK goes to where it was last seen (${A.toLast} cells from there) and not to where it is (${A.d1} cells; ${A.shots} shots)`);
  }
}
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
