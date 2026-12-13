// Copper Bay regression checks. Run with node tools/sim/copperbay.js <repo>.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const headless = require(require('node:path').resolve(process.argv[2], 'server/headless.js'));

function checkBay() {
  const map = MAPS.copperbay;
  assert.equal(MAP, 144);
  assert.equal(map.teamSize, 1);
  assert.equal(G.spawns.length, 2);
  assert.deepEqual(Object.keys(BATTLES).filter(mode => battleFits('copperbay', mode)), ['1v1']);
  assert(!G.weather && !map.daynight && !G.bridges.length && !G.ford.some(Boolean));
  assert.equal(navCells().sizes.length, 2, 'one body of water plus land');
  assert.equal(G.oreFields.length, 14);

  // Use the current mobile yard start on both sides, including the escorts.
  for (const t of G.teams) {
    const [mcv] = mcvsOf(t.id);
    assert(mcv && unitsOf(t.id).length === 7);
    const yard = deployFob(mcv);
    assert(yard && yard.cx === t.start.cx - 1 && yard.cy === t.start.cy - 1);
  }

  // Four-way routes are a conservative check. Closing the ramps must isolate just the tops.
  function distances(start, open) {
    const d = new Int32Array(NCELLS).fill(-1), queue = [start];
    d[start] = 0;
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      for (const n of [c - MAP, c + MAP, c - 1, c + 1]) {
        if (d[n] === -1 && open(n)) { queue.push(n); d[n] = d[c] + 1; }
      }
    }
    return d;
  }
  const free = c => !G.block[c], low = c => free(c) && G.hgt[c] < 0.5;
  const [west, east] = G.spawns.map(s => idx(s.cx, s.cy));
  const all = distances(west, free), flat = distances(west, low);
  assert(flat[east] > 0);
  // A seven-cell-wide disc can follow the entire ground route, even without the ramps.
  const wide = c => {
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const n = c + y * MAP + x;
      if (x * x + y * y <= 3.5 ** 2 && !low(n)) return false;
    }
    return true;
  };
  assert(distances(west, wide)[east] > 0, 'wide land route');
  assert.equal(distances(west, c => free(c) && cellY(c) >= 45)[east], -1, 'no southern shortcut');
  for (let c = 0; c < NCELLS; c++) {
    if (free(c)) assert(all[c] >= 0, 'isolated cell ' + c);
    if (G.ore[c]) assert(free(c));
    if (free(c) && G.hgt[c] >= HG_MAX - 0.5) assert.equal(flat[c], -1);
  }
  for (const m of map.mesas) for (const [x, y, dx, dy, w, length] of m.ramps) {
    let prev = HG_MAX;
    for (let j = 0; j <= length; j++) {
      const c = idx(Math.floor(x + dx * j), Math.floor(y + dy * j));
      assert(free(c) && G.hgt[c] <= prev && prev - G.hgt[c] < 7);
      prev = G.hgt[c];
    }
    assert.equal(prev, 0);
  }
  for (const { cx, cy } of G.spawns) {
    const team = G.teams.find(t => t.start.cx === cx);
    const d = distances(idx(cx, cy), free);
    assert(team && free(idx(cx, cy)));
    const fields = G.oreFields.filter(f => (f.cx < MAP / 2) === (cx < MAP / 2));
    let sites = 0;
    for (let y = cy - 18; y <= cy + 18; y++) for (let x = cx - 18; x <= cx + 18; x++) {
      if (canPlace(team, 'refinery', x, y, 1)) sites++;
    }
    assert(sites > 0);
    assert.equal(fields.filter(f => f.gem).length, 1);
    assert.equal(fields.filter(f => !f.gem).length, 6);
    assert.equal(fields.filter(f => G.hgt[idx(f.cx, f.cy)] === HG_MAX).length, 2);
    const trips = fields.map(f => {
      let amount = 0;
      for (let c = 0; c < NCELLS; c++) {
        if (Math.hypot(cellX(c) - f.cx, cellY(c) - f.cy) <= f.r) {
          assert.equal(!!G.gem[c], f.gem);
          amount += G.ore[c];
        }
      }
      assert.equal(amount, f.gem ? 14715 : 11023);
      return d[idx(f.cx, f.cy)];
    });
    console.log(cx, cy, 'refinery sites', sites, 'steps to field centres', trips.join(','));
  }
  return [G.terr, G.hgt, G.ore, G.gem].map(a => Array.from(a).join(',')).join('|');
}

let layout;
for (const [i, faction] of ['allies', 'rebels', 'soviets'].entries()) {
  const ctx = headless.load({ mcvStart: true });
  ctx.assert = assert;
  const current = vm.runInContext(`newWorld('${faction}', 'normal', ${7 + i}, ${i % 2}, false, 'copperbay',
    [0, 1].map(ally => ({ ally, faction: '${faction}', ai: false })));
    (${checkBay})()`, ctx);
  if (i) assert(current === layout, 'layout changed with seed, faction or side');
  layout = current;
}
console.log('Copper Bay OK');
