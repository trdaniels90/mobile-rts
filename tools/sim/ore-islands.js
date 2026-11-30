// Ore Trucks only use a refinery they can drive to (world.js nearestRefinery, landOf). Twin Isles: a full truck on its own beach,
// with a refinery across the strait nearer as the crow flies than its home one, unloads at home; with only the one across the
// water it waits where it is (and says so) instead of driving to the shore facing it. Rivergate City: a truck crosses a bridge to
// its only refinery while the span stands, and not once it is down. Headless. node tools/sim/ore-islands.js <repo>
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
const out = {};
{
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('allies', 'normal', 7, 0, false, 'isles'); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 1e6; } 0`);
  Object.assign(out, JSON.parse(run(`(() => {
    const step = (s, f) => { for (let i = 0; i < s * 30; i++) { update(1 / 30); if (f) f(); } };
    const me = G.teams[0], r = {}, L = landOf();
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    const home = L[idx(me.start.cx, me.start.cy)];
    // The beach on the strait nearest the middle of the map, on its own island, and the land facing it across the strait.
    let beach = -1, bd = Infinity, across = -1, ad = Infinity;
    for (let c = 0; c < NCELLS; c++) { if (!L[c] || G.block[c]) continue; let wet = false; for (const [dx, dy] of DIRS8) { const x = cellX(c) + dx, y = cellY(c) + dy; if (inMap(x, y) && G.terr[idx(x, y)] === 4) wet = true; } if (!wet) continue;
      const d = Math.hypot(cellX(c) - MAP / 2, cellY(c) - MAP / 2); if (L[c] === home && d < bd) { bd = d; beach = c; } if (L[c] !== home && d < ad) { ad = d; across = c; } }
    const spot = (c0, land) => { for (let r = 3; r < 30; r++) for (let a = 0; a < 6.3; a += 0.25) { const x = Math.round(cellX(c0) + Math.cos(a) * r), y = Math.round(cellY(c0) + Math.sin(a) * r); if (L[idx(x, y)] !== land) continue; let ok = true; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const c = idx(x + i, y + j); if (G.block[c] || G.bld[c] || G.ore[c] || G.terr[c] === 4) ok = false; } const ex = idx(x + 1, y + 2); if (ok && !G.block[ex] && L[ex] === land) return { x, y: y - 1 }; } return null; };
    const farHome = spot(idx(me.start.cx, me.start.cy), home), there = spot(across, L[across]);
    const refHome = addBuilding('refinery', me, farHome.x, farHome.y); refHome.buildT = 1;
    const refThere = addBuilding('refinery', me, there.x, there.y); refThere.buildT = 1;
    updatePower();
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;   // (the free trucks)
    const b = cellCenter(beach);
    r.crowFlies = [Math.round(Math.hypot(b.x - refHome.x, b.y - refHome.y) / CELL), Math.round(Math.hypot(b.x - refThere.x, b.y - refThere.y) / CELL)];   // home, across
    r.acrossIsNearer = r.crowFlies[1] < r.crowFlies[0];
    const t1 = addUnit('harv', me, b.x, b.y); t1.load = t1.def.capacity; t1.hs = 'return';
    const c0 = me.credits;
    let atShore = 0;
    step(120, () => { if (t1.hs === 'return' && Math.hypot(t1.x - b.x, t1.y - b.y) < CELL * 2 && G.t > 20) atShore++; });
    r.pickedHome = t1.ref === refHome; r.unloadedHome = me.credits > c0; r.stuckAtShore = atShore > 30 * 60;
    // Only the refinery across the water: it waits where it is, and the player is told.
    const said = []; const say0 = hooks.evaFor, eva0 = hooks.eva; hooks.evaFor = (side, m) => { said.push(m); return say0(side, m); }; hooks.eva = (m) => { said.push(m); return eva0(m); };
    kill(refHome, null); step(1);
    t1.x = b.x - CELL * 8 * 0; t1.load = t1.def.capacity; t1.hs = 'return'; t1.dest = null; t1.path = null;
    const p0 = { x: t1.x, y: t1.y };
    step(20);
    r.waits = t1.hs === 'wait' || t1.hs === 'return'; r.stayedPut = Math.hypot(t1.x - p0.x, t1.y - p0.y) < CELL * 2; r.told = said.includes('Ore Truck cannot reach a refinery');
    // A truck on the far island uses the refinery there.
    const t2 = addUnit('harv', me, cellCenter(across).x, cellCenter(across).y); t2.load = t2.def.capacity; t2.hs = 'return';
    const c1 = me.credits; step(90);
    r.farTruckUsesFarRefinery = t2.ref === refThere && me.credits > c1;
    return JSON.stringify({ isles: r });
  })()`)));
}
{
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('allies', 'normal', 7, 0, false, 'city'); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 1e6; } 0`);
  Object.assign(out, JSON.parse(run(`(() => {
    const step = (s) => { for (let i = 0; i < s * 30; i++) update(1 / 30); };
    const me = G.teams[0], r = {};
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    for (const b of buildingsOf(me.id)) if (b.type === 'refinery') kill(b, null);
    const L = landOf(), sp = G.spans.find((s) => s.alive);
    // the two banks at this span's ends
    const xs = sp.cells.map(cellX), ys = sp.cells.map(cellY), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const west = idx(x0 - 2, Math.round((y0 + y1) / 2)), east = idx(x1 + 2, Math.round((y0 + y1) / 2));
    r.oneLandWhileUp = L[west] === L[east];
    // a refinery on the east bank only, a full truck on the west bank
    let ref = null; for (let rr = 3; rr < 25 && !ref; rr++) for (let a = -1.2; a < 1.2 && !ref; a += 0.2) { const x = Math.round(cellX(east) + Math.cos(a) * rr), y = Math.round(cellY(east) + Math.sin(a) * rr); if (canPlace(me, 'refinery', x, y, 0) || true) { let ok = true; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const c = idx(x + i, y + j); if (G.block[c] || G.bld[c] || G.terr[c] === 4 || G.ore[c]) ok = false; } if (ok) { ref = addBuilding('refinery', me, x, y); ref.buildT = 1; } } }
    updatePower(); for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    const w = cellCenter(west), t = addUnit('harv', me, w.x, w.y); t.load = t.def.capacity; t.hs = 'return';
    const c0 = me.credits; step(150);
    r.crossesBridge = t.ref === ref && me.credits > c0;
    // every span is destroyed (the river has three bridges): the banks are two pieces of land; a full truck on the west bank waits
    for (const q of G.spans) setSpan(q, false);
    r.twoLandsWhenDown = landOf()[west] !== landOf()[east];
    t.x = w.x; t.y = w.y; t.load = t.def.capacity; t.hs = 'return'; t.dest = null; t.path = null; t.ref = null;
    step(15);
    r.waitsWhenDown = t.hs === 'wait' || (t.hs === 'return' && !t.dest); r.stayedWest = Math.hypot(t.x - w.x, t.y - w.y) < CELL * 3;
    // one rebuilt: it goes again
    setSpan(sp, true); const c1 = me.credits; step(150);
    r.goesAgainWhenRebuilt = me.credits > c1;
    return JSON.stringify({ city: r });
  })()`)));
}
console.log(JSON.stringify(out, null, 1));
const ok = (o) => Object.entries(o).every(([k, v]) => k === 'crowFlies' || v === true || (k === 'stuckAtShore' && v === false));
console.log(ok(out.isles) && ok(out.city) ? 'PASS' : 'FAIL');
