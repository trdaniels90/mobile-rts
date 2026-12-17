// Copper Bluffs (`bluffs`, ported from the RA2 terrain branch at 18d672b), headless. node tools/sim/bluffs.js <repo>
// Scripted checks, each ok or FAIL:
//  1 Layout: the map's fingerprint (terrain, blocking, cliffs, heights, ore, gems, roads, the bridge) is the same in every
//    world built for it, whoever plays which side, and other maps are untouched by it.
//  2 Factions: the Allies, the Soviets and the Rebels from both starts: the Construction Yard at the start, a Barracks, an
//    Ore Refinery and a War Factory placed beside it, and an Ore Truck that brings ore home (credits rise).
//  3 Crossings: the map as drawn (18d672b and the design picture) has ONE crossing, the central bridge, and no ford (no
//    ford cells, G.ford 0). A tank crosses by the bridge; with the bridge closed the banks are cut off (nothing else crosses).
//  4 Cliffs: the high ground is reached only by its ramps (with every ramp cell closed, no plateau is reachable from below),
//    and a tank sent up a plateau climbs a ramp.
//  5 Route Post: a Rebel post is legal on uncovered ground across the river, not on the bridge deck or the ford, not on
//    ground the side has not uncovered, not near an enemy structure, not on a cliff or the river.
//  6 Save and load: a frozen and thawed world keeps the map id, its fingerprint, the bridge and the ore.
//  7 The playtest record's strikes at a bridge (round 8, rank.js ptStrike): staged strikes on the deck judged empty, cleared,
//    stalled and crossed anyway; a strike elsewhere is not recorded.
//  8 Rebels v Soviets from each start (scripted Rebel player): with the Soviets holding the bridge, a scout sees the far bank from
//    the near shore (a Skirmisher), a legal forward Route Post goes down there, a squad goes through it and attacks the holders from behind.
const vm = require('vm');
const root = require('path').resolve(process.argv[2]);
const headless = require(root + '/server/headless.js');
let failed = 0, passed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };
const FAC = ['allies', 'soviets', 'rebels'];
function world(f0, f1, me = 0, seed = 7, map = 'bluffs') {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx); run('PT_ON = true');   // (the playtest record is private since 2026-12-15: switched on for this test)
  run(`${process.env.ROUTE_WAIT != null ? 'ROUTE.wait = ' + (+process.env.ROUTE_WAIT) + ';' : ''} newWorld('${me ? f1 : f0}', 'normal', ${seed}, ${me}, false, '${map}', [{ faction: '${f0}', ally: 0, ai: false }, { faction: '${f1}', ally: 1, ai: false }]);
    for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0], B = G.teams[1];
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy');
      for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { const x = cy.cx + dx, y = cy.cy + dy;
        if (canPlace(team, type, x, y, 1)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
    var hash = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= Math.round(a[i] * 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
    var finger = () => [G.mapId, MAP, hash(G.terr), hash(G.block), hash(G.cliff), hash(G.hgt), hash(G.ore), hash(G.gem || []),
      G.road ? G.road.length : 0, JSON.stringify(G.bridges.map((b) => [b.a.x, b.a.y, b.b.x, b.b.y]))].join('|');
    0`);
  return { ctx, run, step: (s) => run(`step(${s}); 0`), J: (s) => JSON.parse(run(`JSON.stringify(${s})`)) };
}

console.log('1 Layout');
const base = world('allies', 'soviets');
const F0 = base.run('finger()');
console.log('    ' + F0);
ok(base.run(`G.mapId`) === 'bluffs' && base.run('MAP') === 120, 'Copper Bluffs is 120 cells');
ok(base.run('G.bridges.length') === 1, 'one bridge (the central span)');
const sp = base.J('G.spawns');
console.log('    starts ' + JSON.stringify(sp));
let same = true;
for (const [f0, f1, me, seed] of [['rebels', 'soviets', 0, 7], ['soviets', 'rebels', 1, 7], ['allies', 'rebels', 1, 31], ['rebels', 'allies', 0, 99]]) {
  const w = world(f0, f1, me, seed);
  if (w.run('finger()') !== F0) { same = false; console.log('    differs: ' + [f0, f1, me, seed].join(' ') + ' ' + w.run('finger()')); }
}
ok(same, 'same fingerprint for any factions, side or seed (host and guest build the same map)');

console.log('2 Factions from both starts');
for (const f0 of FAC) for (const f1 of FAC) {
  if (f0 === f1 && f0 !== 'rebels') continue;
  for (const me of [0, 1]) {
    const w = world(f0, f1, me);
    const r = w.J(`(() => { const out = [];
      for (const t of G.teams) {
        const cy = buildingsOf(t.id).find((b) => b.type === 'cy'), s = G.spawns[t.id] || G.spawns[t.start];
        const types = ['barracks', 'refinery', 'factory'].concat(t.faction === 'rebels' ? [] : ['power']);
        if (t.faction !== 'rebels') place(t, 'power');
        const placed = ['barracks', 'refinery', 'factory'].map((k) => !!place(t, k));
        out.push({ f: t.faction, cy: cy ? [cy.cx, cy.cy] : null, placed, cash: t.credits });
      }
      return out; })()`);
    const startsOk = r.every((x) => x.cy) && Math.hypot(r[0].cy[0] - r[1].cy[0], r[0].cy[1] - r[1].cy[1]) > 50;
    // An Ore Truck from each refinery: credits must rise.
    const before = w.J('G.teams.map((t) => t.credits)');
    w.run(`for (const t of G.teams) { if (!unitsOf(t.id).some((u) => u.type === 'harv')) { const r = buildingsOf(t.id).find((b) => b.type === 'refinery'); if (r) addUnit('harv', t, (r.cx + 1.5) * CELL, (r.cy + 3) * CELL); } } 0`);
    w.step(150);
    const after = w.J('G.teams.map((t) => t.credits)');
    const harv = w.J(`G.teams.map((t) => unitsOf(t.id).filter((u) => u.type === 'harv').length)`);
    ok(startsOk && r.every((x) => x.placed.every(Boolean)) && after.every((c, i) => c > before[i]),
      `${f0} v ${f1}, seen by side ${me}: starts ${r.map((x) => x.cy.join(',')).join(' / ')}, base placed, ore brought home (credits ${before.join('/')} -> ${after.join('/')}, trucks ${harv.join('/')})`);
  }
}

console.log('3 Crossings');
{
  const w = world('allies', 'soviets');
  const geo = w.J(`(() => { const b = G.bridges[0];
    const deck = []; for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !G.block[c]) deck.push(c);
    const bx0 = Math.floor(Math.min(b.a.x, b.b.x) / CELL), bx1 = Math.floor(Math.max(b.a.x, b.b.x) / CELL), by = Math.floor(b.a.y / CELL);
    const onBridge = deck.filter((c) => cellX(c) >= bx0 - 1 && cellX(c) <= bx1 + 1 && Math.abs(cellY(c) - by) <= 3), ford = deck.filter((c) => !onBridge.includes(c));
    return { onBridge, ford, bx0, bx1, by, fordBox: ford.length ? [Math.min(...ford.map(cellX)), Math.min(...ford.map(cellY)), Math.max(...ford.map(cellX)), Math.max(...ford.map(cellY))] : null }; })()`);
  console.log(`    bridge deck ${geo.onBridge.length} cells (x ${geo.bx0}-${geo.bx1}, y ${geo.by}); ford ${geo.ford.length} cells at ${JSON.stringify(geo.fordBox)}`);
  ok(geo.onBridge.length > 0, 'the map has a bridge deck');
  ok(geo.ford.length === 0 && w.run('G.ford.reduce((a, b) => a + b, 0)') === 0, 'no ford on this map (as in the source and the design picture)');
  w.run(`var W = { x: (${geo.bx0} - 4) * CELL, y: (${geo.by} + 0.5) * CELL }, E = { x: (${geo.bx1} + 5) * CELL, y: (${geo.by} + 0.5) * CELL };
    var fixW = nearestFreeCell(cellOfPos(W.x, W.y), 6), fixE = nearestFreeCell(cellOfPos(E.x, E.y), 6); W = cellCenter(fixW); E = cellCenter(fixE);
    var deck = ${JSON.stringify(geo.onBridge)};
    var cross = () => { const u = addUnit('mtank', A, W.x, W.y); commandMove([u], E.x, E.y); let onDeck = 0, i = 0;
      for (; i < 120 * 30 && Math.hypot(u.x - E.x, u.y - E.y) > CELL * 1.5; i++) { update(1 / 30); if (deck.includes(cellOfPos(u.x, u.y))) onDeck++; }
      const res = { arrived: Math.hypot(u.x - E.x, u.y - E.y) <= CELL * 1.5, deckTicks: onDeck, s: Math.round(i / 30) }; u.alive = false; return res; }; 0`);
  ok(w.run('connected(fixW, fixE)'), 'the two banks connect');
  const c1 = w.J(`cross()`);
  ok(c1.arrived && c1.deckTicks > 0, `a tank crosses by the bridge deck (${JSON.stringify(c1)})`);
  // Infantry and an Ore Truck too, the other way.
  const c1b = w.J(`(() => { const out = {}; for (const t of ['rifle', 'harv']) { const u = addUnit(t, A, E.x, E.y); commandMove([u], W.x, W.y); let i = 0;
    for (; i < 120 * 30 && Math.hypot(u.x - W.x, u.y - W.y) > CELL * 1.5; i++) update(1 / 30); out[t] = Math.hypot(u.x - W.x, u.y - W.y) <= CELL * 1.5; u.alive = false; } return out; })()`);
  ok(c1b.rifle && c1b.harv, `a soldier and an Ore Truck cross back over the bridge (${JSON.stringify(c1b)})`);
  w.run(`for (const c of deck) G.block[c] = 1; 0`);
  ok(!w.run('connected(fixW, fixE)'), 'bridge closed: the banks are cut off (no ford or other crossing; the river and cliffs block)');
}

console.log('4 Cliffs and ramps');
{
  const w = world('allies', 'soviets');
  const r = w.J(`(() => { const hi = [], ramp = [], low = []; let maxH = 0;
    for (let c = 0; c < NCELLS; c++) maxH = Math.max(maxH, G.hgt[c]);
    for (let c = 0; c < NCELLS; c++) { if (G.block[c]) continue; const h = G.hgt[c]; if (h >= maxH - 0.5) hi.push(c); else if (h > 0.5) ramp.push(c); else low.push(c); }
    const seen = (closed) => { const s = new Uint8Array(NCELLS), q = [low[0]]; s[low[0]] = 1; while (q.length) { const c = q.pop(), x = cellX(c), y = cellY(c);
      for (let k = 0; k < 4; k++) { const nx = x + DIRS8[k][0], ny = y + DIRS8[k][1]; if (!inMap(nx, ny)) continue; const n = idx(nx, ny);
        if (s[n] || G.block[n] || closed.has(n)) continue; s[n] = 1; q.push(n); } } return s; };
    const open = seen(new Set()), shut = seen(new Set(ramp));
    // Steps between neighbours (4-way, passable): the largest height jump with no ramp in between.
    let jump = 0; for (let c = 0; c < NCELLS; c++) { if (G.block[c]) continue; const x = cellX(c), y = cellY(c);
      for (const [dx, dy] of [[1, 0], [0, 1]]) { if (!inMap(x + dx, y + dy)) continue; const n = idx(x + dx, y + dy); if (G.block[n]) continue; jump = Math.max(jump, Math.abs(G.hgt[n] - G.hgt[c])); } }
    return { maxH, hi: hi.length, ramp: ramp.length, low: low.length, hiReach: hi.filter((c) => open[c]).length, hiReachShut: hi.filter((c) => shut[c]).length,
      cliff: [...G.cliff].filter(Boolean).length, cliffOpen: (() => { let n = 0; for (let c = 0; c < NCELLS; c++) if (G.cliff[c] && !G.block[c]) n++; return n; })(), jump, hi0: hi.find((c) => open[c]), lowC: low[0] }; })()`);
  console.log(`    heights: top ${r.maxH}, plateau ${r.hi} cells, ramps ${r.ramp}, low ${r.low}; cliff cells ${r.cliff} (${r.cliffOpen} passable); biggest step between open neighbours ${r.jump.toFixed(1)}`);
  ok(r.hiReach > 0, `the plateaus are reachable from the low ground (${r.hiReach} of ${r.hi} cells)`);
  ok(r.hiReachShut === 0, 'with the ramps closed, no plateau cell is reachable: the cliffs block');
  ok(r.cliffOpen === 0, 'every cliff cell blocks movement');
  // A tank sent from the low ground to a plateau cell climbs a ramp.
  const up = w.J(`(() => { const to = cellCenter(${r.hi0}), low = []; for (let c = 0; c < NCELLS; c++) { if (G.block[c] || G.hgt[c] > 0.5) continue; const d = Math.hypot(cellX(c) - cellX(${r.hi0}), cellY(c) - cellY(${r.hi0})); if (d > 12) low.push([d, c]); }
    low.sort((p, q) => p[0] - q[0]); const best = (low.find(([, c]) => connected(c, ${r.hi0})) || low[0])[1];
    const from = cellCenter(best);
    const u = addUnit('mtank', A, from.x, from.y); commandMove([u], to.x, to.y); let ramp = 0, i = 0;
    for (; i < 90 * 30 && Math.hypot(u.x - to.x, u.y - to.y) > CELL; i++) { update(1 / 30); const h = G.hgt[cellOfPos(u.x, u.y)]; if (h > 0.5 && h < ${r.maxH} - 0.5) ramp++; }
    return { arrived: Math.hypot(u.x - to.x, u.y - to.y) <= CELL, startH: G.hgt[cellOfPos(from.x, from.y)], rampTicks: ramp, s: Math.round(i / 30) }; })()`);
  ok(up.arrived && up.rampTicks > 0, `a tank drives up onto a plateau by a ramp (${JSON.stringify(up)})`);
}

console.log('5 Route Post across the river');
{
  const w = world('rebels', 'soviets');
  w.run(`place(A, 'barracks'); 0`);
  const r = w.J(`(() => { const d = BUILD_DEFS.route, fog = G.fog[A.id], b = G.bridges[0], by = Math.floor(b.a.y / CELL);
    const myCy = buildingsOf(A.id).find((x) => x.type === 'cy'), enCy = buildingsOf(B.id).find((x) => x.type === 'cy');
    const bx = Math.floor((b.a.x + b.b.x) / 2 / CELL);
    // Which bank is ours? Find the side of the river (west or east of the bridge middle) the Construction Yard is on.
    const ourWest = myCy.cx < bx;
    const uncover = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inMap(x, y)) fog[idx(x, y)] = 1; };
    fog.fill(0);
    const far = (cx, cy) => !inMap(cx, cy) || cx < 2 || cy < 2;
    // A spot over the river from our base, beyond the bridge, away from the enemy base.
    let across = null;
    for (let d = 3; d < 30 && !across; d++) for (let dy = -6; dy <= 6 && !across; dy++) { const cx = ourWest ? Math.ceil(Math.max(b.a.x, b.b.x) / CELL) + d : Math.floor(Math.min(b.a.x, b.b.x) / CELL) - d - 2, cy = by + dy;
      if (far(cx, cy)) continue; let fine = true; for (let y = cy; y < cy + 2; y++) for (let x = cx; x < cx + 2; x++) { const c = idx(x, y); if (G.block[c] || G.terr[c] === 5 || G.terr[c] === 4 || G.ore[c] > 0 || G.cliff[c]) fine = false; }
      if (fine && Math.hypot(cx - enCy.cx, cy - enCy.cy) > 16) across = [cx, cy]; }
    const res = { ourWest, across, bridgeMid: [bx, by] };
    res.coveredNo = canPlace(A, 'route', across[0], across[1], 0);
    uncover(across[0] - 1, across[1] - 1, across[0] + 2, across[1] + 2);
    res.uncoveredYes = canPlace(A, 'route', across[0], across[1], 0);
    // The deck and the ford: uncovered, but not allowed.
    const deck = []; for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !G.block[c]) deck.push(c);
    fog.fill(1);
    res.deckNo = deck.every((c) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dy]) => !canPlace(A, 'route', cellX(c) + dx, cellY(c) + dy, 0)));
    // River and cliff cells.
    const water = [], cliff = []; for (let c = 0; c < NCELLS; c++) { if (G.terr[c] === 4) water.push(c); if (G.cliff[c]) cliff.push(c); }
    res.waterNo = water.filter((_, i) => i % 7 === 0).every((c) => !canPlace(A, 'route', cellX(c), cellY(c), 0));
    res.cliffNo = cliff.filter((_, i) => i % 3 === 0).every((c) => !canPlace(A, 'route', cellX(c), cellY(c), 0));
    // Near the enemy base: within ROUTE.clear of an enemy structure.
    res.nearEnemyNo = !canPlace(A, 'route', enCy.cx - 4, enCy.cy, 0) && !canPlace(A, 'route', enCy.cx + enCy.w + 2, enCy.cy, 0);
    // Placed for real, and a second across too.
    const p1 = addBuilding('route', A, across[0], across[1]); p1.buildT = 1;
    res.placedOnFar = (ourWest ? p1.cx > bx : p1.cx < bx);
    return res; })()`);
  console.log('    ' + JSON.stringify(r));
  ok(r.across && r.uncoveredYes, `legal on uncovered ground across the river (${r.across})`);
  ok(r.coveredNo === false, 'refused on ground the side has not uncovered');
  ok(r.deckNo, 'refused on the bridge deck');
  ok(r.waterNo && r.cliffNo, 'refused on the river and on cliffs');
  ok(r.nearEnemyNo, 'refused near an enemy structure');
  ok(r.placedOnFar, 'built on the far bank');
}

console.log('6 Save and load');
{
  const w = world('rebels', 'soviets', 1);
  w.step(20);
  const before = w.run('finger()');
  const r = w.J(`(() => { const ore0 = G.ore.reduce((a, b) => a + b, 0), size = MAP, s = SaveGame.freeze(G), json = typeof s === 'string' ? s : JSON.stringify(s);
    newWorld('allies', 'normal', 3, 0, false, 'river'); const other = G.mapId;
    SaveGame.adopt(s, size);
    return { other, map: G.mapId, ore: G.ore.reduce((a, b) => a + b, 0) === ore0, me: G.me, bytes: json.length }; })()`);
  const after = w.run('finger()');
  ok(r.other === 'river' && r.map === 'bluffs' && after === before && r.ore && r.me === 1, `a saved Copper Bluffs battle loads as Copper Bluffs, same layout and ore, same side (${r.bytes} bytes)`);
  if (after !== before) console.log('    before ' + before + '\n    after  ' + after);
  w.step(10);
  ok(w.run('G.entities.filter((e) => e.alive).length') > 0, 'the loaded battle runs on');
}

console.log('7 Playtest record: strikes at the bridge');
{
  const w = world('allies', 'soviets');
  // Staged: the Soviets (side 2) strike the deck while Allied units are on it, in four ways; the record judges each 30 s later.
  const r = w.J(`(() => { ptRec(); const b = G.bridges[0], mx = (b.a.x + b.b.x) / 2, y = b.a.y, out = {};
    const put = (n, x) => Array.from({ length: n }, (_, i) => { const u = addUnit('mtank', A, x + i * 10, y + (i % 2 ? 10 : -10)); setGuard(u, u.x, u.y); u.order.hold = true; return u; });
    // (A destroyed tank may leave crew on the deck: the staging clears every side-1 unit off the bridge.)
    const sweep = () => { for (const e of unitsOf(A.id)) if (e.alive && ptInZone(b, e.x, e.y)) { e.alive = false; e.hp = 0; } };
    const run1 = (tag, set, after) => { const us = set(); ptStrike(B, 'barrage', mx, y); if (after) { after(us); sweep(); } const S = G.log.pt.strikes[G.log.pt.strikes.length - 1]; for (let i = 0; i < 31 * 30; i++) update(1 / 30);
      out[tag] = { n: S.n, res: S.res, killed: S.killed, crossed: S.crossed }; for (const u of us) if (u.alive) kill(u, null); sweep(); for (let i = 0; i < 30; i++) update(1 / 30); sweep(); };
    run1('empty', () => []);
    run1('cleared', () => put(3, mx - 30), (us) => { for (const u of us) kill(u, null); });
    run1('stalled', () => put(2, mx - 20));
    run1('crossed', () => { const us = put(2, mx - 20); const east = Math.max(b.a.x, b.b.x) + 8 * CELL; commandMove(us, east, y); return us; });
    // Off the bridge: not recorded.
    const n0 = G.log.pt.strikes.length; ptStrike(B, 'barrage', (A.start.cx + 0.5) * CELL, (A.start.cy + 0.5) * CELL); out.offBridge = G.log.pt.strikes.length - n0;
    out.lines = ptLines(G.log.pt).filter((l) => l.startsWith('Strikes at a bridge'));
    return out; })()`);
  console.log('    ' + JSON.stringify(r));
  ok(r.empty.n === 0 && r.empty.res === 'empty', 'a strike on an empty deck: "nobody crossing"');
  ok(r.cleared.n === 3 && r.cleared.res === 'cleared' && r.cleared.killed === 3, 'units on the deck all killed: "cleared"');
  ok(r.stalled.n === 2 && r.stalled.res === 'stalled', 'units still on the deck, none across: "stalled"');
  ok(r.crossed.n === 2 && r.crossed.res === 'crossed' && r.crossed.crossed >= 1, 'units that drove on across: "crossed anyway"');
  ok(r.offBridge === 0, 'a strike away from the bridge is not recorded');
  ok(r.lines.length === 1 && /4 \(cleared 1, stalled 1, crossed anyway 1, nobody crossing 1\)/.test(r.lines[0]), 'the debrief line sums them up');
}

console.log('8 Rebels v Soviets, the bridge held: scout, forward Route Post, out behind them (scripted player, both starts)');
for (const [f0, f1] of [['rebels', 'soviets'], ['soviets', 'rebels']]) {
  const w = world(f0, f1, f0 === 'rebels' ? 0 : 1);
  const r = w.J(`(() => { const RB = G.teams.find((t) => t.faction === 'rebels'), SO = G.teams.find((t) => t !== RB), b = G.bridges[0], out = { start: [RB.start.cx, RB.start.cy] };
    // The banks: open ground with the deck closed.
    const deck = new Uint8Array(NCELLS); for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5) deck[c] = 1;
    const BANK = new Int16Array(NCELLS).fill(-1), size = []; let n = 0;
    for (let c0 = 0; c0 < NCELLS; c0++) { if (BANK[c0] >= 0 || G.block[c0] || deck[c0]) continue; const q = [c0]; BANK[c0] = n; let k = 0;
      while (q.length) { const c = q.pop(); k++; for (let i = 0; i < 4; i++) { const nx = cellX(c) + DIRS8[i][0], ny = cellY(c) + DIRS8[i][1]; if (!inMap(nx, ny)) continue; const m = idx(nx, ny); if (BANK[m] >= 0 || G.block[m] || deck[m]) continue; BANK[m] = n; q.push(m); } }
      size.push(k); n++; }
    const HB = BANK[nearestFreeCell(idx(RB.start.cx, RB.start.cy + 3), 6)], FB = size.map((k, i) => [k, i]).filter(([, i]) => i !== HB).sort((p, q) => q[0] - p[0])[0][1];
    // Ends of the deck: which is the Rebels'.
    const ends = [b.a, b.b], mine = Math.hypot(b.a.x - (RB.start.cx + 0.5) * CELL, b.a.y - (RB.start.cy + 0.5) * CELL) < Math.hypot(b.b.x - (RB.start.cx + 0.5) * CELL, b.b.y - (RB.start.cy + 0.5) * CELL) ? 0 : 1;
    const near = ends[mine], far = ends[1 - mine], dir = Math.sign(far.x - near.x), mx = (b.a.x + b.b.x) / 2;
    // Base: Barracks and a home Route Post.
    place(RB, 'barracks'); const home = place(RB, 'route');
    // The Soviets hold the bridge: riflemen and a Heavy Tank on the deck's far half, and a Rebel picket on the near approach (contested).
    const holders = [0, 1, 2, 3].map((i) => addUnit('rifle', SO, mx + dir * (20 + (i % 2) * 18), b.a.y + (i < 2 ? -14 : 14))).concat([addUnit('htank', SO, far.x + dir * 10, far.y)]);
    holders.forEach((u) => { setGuard(u, u.x, u.y); u.order.hold = true; });
    const picket = [0, 1, 2].map((i) => addUnit('militia', RB, near.x - dir * (40 + i * 14), near.y + (i - 1) * 16));
    commandAttackMove(picket, mx, b.a.y);
    // Scout: a Skirmisher (sight 7) drives to the near-bank spot 9-20 cells from the bridge (out of the holders' reach) that looks
    // over the most far-bank ground, and looks across.
    const sc0 = nearestFreeCell(idx(RB.start.cx, RB.start.cy + 3), 6); let spot = null, best = 0; for (let c = 0; c < NCELLS; c += 1) { if (BANK[c] !== HB || cellX(c) % 2 || cellY(c) % 2 || !connected(sc0, c)) continue; const d = Math.hypot(cellX(c) * CELL - mx, cellY(c) * CELL - b.a.y) / CELL; if (d < 9 || d > 20) continue;
      let k = 0; for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const x = cellX(c) + dx, y = cellY(c) + dy; if (dx * dx + dy * dy <= 49 && inMap(x, y) && BANK[idx(x, y)] === FB) k++; }
      if (k > best) { best = k; spot = c; } }
    const sc = cellCenter(spot), scout = addUnit('skirm', RB, cellCenter(sc0).x, cellCenter(sc0).y); commandMove([scout], sc.x, sc.y);
    const fog = G.fog[RB.id], farSeen = () => { let k = 0; for (let c = 0; c < NCELLS; c++) if (BANK[c] === FB && fog[c]) k++; return k; };
    out.farSeen0 = farSeen();
    let t = 0; for (; t < 240 * 30 && Math.hypot(scout.x - sc.x, scout.y - sc.y) > CELL * 2 && scout.alive; t++) update(1 / 30);
    for (let i = 0; i < 60; i++) update(1 / 30);
    out.scoutS = Math.round(t / 30); out.scoutAlive = scout.alive; out.scoutAt = [cellX(spot), cellY(spot)]; out.farSeen = farSeen();
    // A forward post: uncovered far-bank ground the side may build on, at least 10 cells from the bridge's middle, the nearest such.
    let fp = null, fd = 1e9; for (let c = 0; c < NCELLS; c++) { if (BANK[c] !== FB || !fog[c]) continue; const x = cellX(c), y = cellY(c), d = Math.hypot(x * CELL - mx, y * CELL - b.a.y) / CELL;
      if (d < 10 || d >= fd) continue; if (canPlace(RB, 'route', x, y, 0)) { fd = d; fp = [x, y]; } }
    out.fwd = fp; out.fwdFromBridge = fp ? +fd.toFixed(1) : null;
    if (!fp) return out;
    out.legal = canPlace(RB, 'route', fp[0], fp[1], 0) && [0, 1].every((dy) => [0, 1].every((dx) => BANK[idx(fp[0] + dx, fp[1] + dy)] === FB));
    const P2 = addBuilding('route', RB, fp[0], fp[1]); P2.buildT = 1; updatePower();
    out.linked = routePartner(RB, home) === P2;
    // The squad goes in at home while the bridge is still fought over, comes out behind the holders and attacks them.
    const taken = new Set(), at = (dx, dy) => { const c = nearestFreeCell(cellOfPos(home.x + dx, home.y + dy), 8, taken); taken.add(c); return cellCenter(c); };   // (free cells only, never inside a building)
    const sq = [0, 1, 2, 3].map((i) => { const p = at((i - 1.5) * 12, 44); return addUnit('militia', RB, p.x, p.y); }).concat([0, 1].map((i) => { const p = at((i - 0.5) * 14, 58); return addUnit('rcrew', RB, p.x, p.y); }));
    out.sqFrom = sq.map((u) => Math.round(Math.hypot(u.x - home.x, u.y - home.y) / CELL * 10) / 10);
    routeOf(RB).ready = 0; commandRoute(sq, home);
    const hp0 = holders.reduce((a, u) => a + Math.max(0, u.hp), 0), outs = () => unitsOf(RB.id).filter((u) => u.routeOut);
    let te = 0; for (; te < 90 * 30 && !outs().length; te++) update(1 / 30);
    out.emergeS = Math.round(te / 30); out.out = outs().length;
    out.contested = holders.filter((u) => u.alive && ptInZone(b, u.x, u.y)).length + ' holders in the bridge zone, picket alive ' + picket.filter((u) => u.alive).length;
    for (let i = 0; i < 60; i++) update(1 / 30);
    out.left = sq.filter((u) => u.alive).map((u) => (typeof u.type === 'string' ? u.type : u.type.id) || '?').join(', ') || 'none'; out.out = outs().length; out.outOnFar = outs().filter((u) => BANK[cellOfPos(u.x, u.y)] === FB).length;
    const live = holders.filter((u) => u.alive); commandAttackMove(outs(), live.length ? live[0].x : mx, live.length ? live[0].y : b.a.y);
    for (let i = 0; i < 45 * 30; i++) update(1 / 30);
    out.dmg = Math.round(hp0 - holders.reduce((a, u) => a + Math.max(0, u.alive ? u.hp : 0), 0)); out.killed = holders.filter((u) => !u.alive).length + '/' + holders.length;
    out.squadAlive = outs().filter((u) => u.alive).length + '/' + sq.length; out.postAlive = P2.alive;
    return out; })()`);
  console.log(`    Rebels at ${r.start}: ` + JSON.stringify(r));
  const tag = `Rebels at ${r.start} (${f0 === 'rebels' ? 'side 1' : 'side 2'})`;
  ok(r.scoutAlive && r.farSeen >= r.farSeen0 + 15, `${tag}: a Skirmisher scouts the far bank from the near shore (${r.farSeen0} -> ${r.farSeen} far-bank cells uncovered, ${r.scoutS} s walk)`);
  ok(!!r.fwd && r.legal && r.linked, `${tag}: a legal forward Route Post on the far bank at ${r.fwd} (${r.fwdFromBridge} cells from the bridge), linked to the home post`);
  ok(r.out === 6 && r.outOnFar === 6, `${tag}: the whole squad comes out on the far bank (${r.out} of 6 after ${r.emergeS} s; left at home: ${r.left}; contested: ${r.contested})`);
  ok(r.dmg > 0, `${tag}: and attacks the bridge holders from behind (damage ${r.dmg}, holders killed ${r.killed}, squad alive ${r.squadAlive}, post standing ${r.postAlive})`);
}

console.log('9 Ore moved off the crag rims (MAPS.bluffs oreMove): each start harvests the moved cells');
{
  const MOVED = { NW: [[15, 53], [15, 52]], SE: [[91, 62], [96, 66], [98, 57], [90, 69], [91, 69], [91, 68], [92, 70]] }, OLD = [[14,48],[13,50],[88,63],[101,66],[100,67],[89,68],[90,71],[91,71],[92,71]];
  const w0 = world('allies', 'soviets');
  const lay = w0.J(`(() => { const MV = ${JSON.stringify(MOVED)}, O = ${JSON.stringify(OLD)}; return { moved: Object.values(MV).flat().map(([x, y]) => [G.ore[idx(x, y)], G.gem[idx(x, y)], G.block[idx(x, y)], G.hgt[idx(x, y)]]), old: O.map(([x, y]) => G.ore[idx(x, y)]),
    sides: (() => { const s = [0, 0]; for (let c = 0; c < NCELLS; c++) if (G.ore[c] && !G.gem[c]) { const d = G.spawns.map((p) => Math.hypot(cellX(c) - p.cx, cellY(c) - p.cy)); s[d[0] <= d[1] ? 0 : 1] += G.ore[c]; } return s; })() }; })()`);
  ok(lay.moved.every(([o, g, b, h]) => o === 375 && !g && !b && h === 30) && lay.old.every((o) => o === 0), `the nine cells moved: each new cell ore 375, open, on the plateau (height 30); the old cells empty`);
  ok(lay.sides[0] === 28500 && lay.sides[1] === 39375, `ore by nearest start unchanged: NW ${lay.sides[0]} (28,500), SE ${lay.sides[1]} (39,375)`);
  // Each start: an Ore Truck sent to the moved cells one after another (a player tapping each); each must be mined, and ore brought home.
  for (const side of [0, 1]) {
    const w = world('allies', 'soviets');
    const r = w.J(`(() => { const t = G.teams[${side}], cells = ${JSON.stringify([...MOVED.NW, ...MOVED.SE])}.map(([x, y]) => idx(x, y));
      place(t, 'power'); const ref = place(t, 'refinery'); const h = addUnit('harv', t, (ref.cx + 1.5) * CELL, (ref.cy + 3) * CELL);
      const c0 = t.credits, h0 = t.stats.harvested || 0, got = []; let k = 0;
      for (const c of cells) { const t0 = G.t; let n = 0; commandMove([h], cellCenter(c).x, cellCenter(c).y);
        for (; n < 300 * 30 && !(G.oreMinedT[c] >= t0); n++) { update(1 / 30); if (n % 900 === 899 && h.hcell !== c && !(G.oreMinedT[c] >= t0)) commandMove([h], cellCenter(c).x, cellCenter(c).y); }
        got.push(G.oreMinedT[c] >= t0 ? Math.round(G.t - t0) : -1); k += n; }
      for (let i = 0; i < 200 * 30 && (t.stats.harvested || 0) === h0; i++) update(1 / 30);
      return { got, gain: t.credits - c0, harvested: (t.stats.harvested || 0) - h0, alive: h.alive }; })()`);
    ok(r.got.every((s) => s >= 0) && r.harvested > 0, `start ${side + 1}: an Ore Truck mines each moved cell when sent (seconds to reach and mine each: ${r.got.join(', ')}) and brings ore home (+${r.harvested} harvested)`);
  }
}

console.log(`${passed} ok, ${failed} failed: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
