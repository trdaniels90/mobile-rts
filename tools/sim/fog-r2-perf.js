// Dynamic fog R2: what the fog costs the simulation and the host, measured apart from drawing (no browser, no GPU). Run it on
// several checkouts with the same arguments to compare them on the same battle start (each tree plays its own battle from there:
// the computer reads what it knows, so the battles part ways; the per-tick cost and the memory population are reported for each).
//   node tools/sim/fog-r2-perf.js <repo> [--map lakes] [--minutes 15] [--seed 41] [--sides 6] [--json out.json]
// Reports: ms per simulation tick (mean, p50, p95, p99, max) and the share of that in fogRemember and liveSight (when the tree has
// them); the memory population at the end (structures, houses, wall cells, ore cells remembered per alliance; marks waiting);
// microbenchmarks on that end state: fogRemember with a cold sight cache, liveSight for every side, one round of host snapshots
// for every side (NetCore, as a hosting phone or the game server does), and the drawing's per-frame fog loop over every cell (its
// CPU arithmetic only, copied from ui.js at R1 and at R2; the canvas upload and the GPU are not in it).
const vm = require('vm'), path = require('path'), fs = require('fs');
const root = path.resolve(process.argv[2] || '.');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MAP = arg('map', 'lakes'), MIN = +arg('minutes', 15), SEED = +arg('seed', 41), NS = +arg('sides', 6), OUT = arg('json', null);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
const sides = NS === 6
  ? [['allies', 0], ['soviets', 0], ['rebels', 0], ['soviets', 1], ['allies', 1], ['rebels', 1]]
  : [['allies', 0], ['soviets', 1]];
const r = JSON.parse(run(`(() => {
  let s = ${SEED}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sides = ${JSON.stringify(sides)}.map(([f, a]) => ({ faction: f, ally: a, ai: true, diff: 'normal' }));
  newWorld('allies', 'normal', ${SEED}, 0, false, ${JSON.stringify(MAP)}, sides);
  for (const t of G.teams) { t.isAI = true; t.auto = true; }
  const has = (n) => typeof globalThis[n] === 'function';
  const acc = { fogRemember: 0, liveSight: 0 };
  const wrap = (n) => { if (!has(n)) return; const f = globalThis[n]; globalThis[n] = function () { const t0 = performance.now(); try { return f.apply(this, arguments); } finally { acc[n] += performance.now() - t0; } }; };
  wrap('fogRemember'); wrap('liveSight');
  const ticks = [], N = Math.round(${MIN} * 60 * 30);
  for (let i = 0; i < N && !G.over; i++) { const t0 = performance.now(); update(1 / 30); ticks.push(performance.now() - t0); }
  const sorted = ticks.slice().sort((a, b) => a - b), q = (p) => +sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))].toFixed(3);
  const total = ticks.reduce((a, b) => a + b, 0);
  const out = { tree: ${JSON.stringify(root)}, map: G.mapId, seed: ${SEED}, sides: G.teams.length, minutes: +(G.t / 60).toFixed(2), over: !!G.over, NCELLS,
    entities: G.entities.length, structures: G.entities.filter((e) => e.alive && e.kind === 'bld').length, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length,
    tick: { n: ticks.length, mean: +(total / ticks.length).toFixed(3), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) },
    share: { fogRemember: +(acc.fogRemember / total * 100).toFixed(2), liveSight: +(acc.liveSight / total * 100).toFixed(2) },
    msPerTick: { fogRemember: +(acc.fogRemember / ticks.length).toFixed(4), liveSight: +(acc.liveSight / ticks.length).toFixed(4) } };
  // The memory population at the end.
  if (G.mem) {
    out.memory = {};
    for (const a of Object.keys(G.mem)) {
      const m = G.mem[a], recs = Object.values(m);
      const W = G.wallMem && G.wallMem[a], O = G.oreMem && G.oreMem[a];
      let wallCells = 0, oreCells = 0, oreStale = 0;
      if (W) for (let c = 0; c < NCELLS; c++) if (W.w[c]) wallCells++;
      if (O) for (let c = 0; c < NCELLS; c++) if (O.ore[c]) { oreCells++; if (O.ore[c] !== G.ore[c]) oreStale++; }
      out.memory[a] = { structures: recs.filter((x) => x.kind === 'bld').length, houses: recs.filter((x) => x.kind === 'house').length, gone: recs.filter((x) => !G.byId.get(x.id) || !G.byId.get(x.id).alive).length,
        wallCells, oreCells, oreStale, bytes: (() => { try { return JSON.stringify(recs, (k, v) => (k === 'def' ? undefined : v)).length; } catch (e) { return 'not plain data: ' + String(e.message).slice(0, 40); } })() };   // (R1's shallow copies held live entities)
    }
    out.marksWaiting = (G.markWait || []).length;
  }
  // Microbenchmarks on the end state.
  const bench = (f, n) => { f(); const t0 = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t0) / n).toFixed(4); };
  const sides2 = G.teams.map((t) => t.id);
  if (has('fogRemember')) out.fogRememberColdMs = bench(() => { liveSightOf = { G: null, t: -1, m: {} }; fogRemember(); }, 200);
  if (has('liveSight')) out.liveSightAllSidesMs = bench(() => { liveSightOf = { G: null, t: -1, m: {} }; for (const id of sides2) liveSight(id); }, 200);
  if (typeof NetCore === 'object' && NetCore) {
    NetCore.hosting = true;
    const peers = sides2.map((id) => NetCore.peer(id, true));
    NetCore.snapshots(peers, () => {});   // (the first, full)
    let bytes = 0;
    out.snapshotRoundMs = bench(() => { NetCore.snapshots(peers, (P, s) => { bytes += JSON.stringify(s).length; }); update(1 / 30); }, 120);
    out.snapshotBytesPerRound = Math.round(bytes / 121);
    NetCore.hosting = false;
  }
  return JSON.stringify(out);
})()`));
// The drawing's fog loop, CPU arithmetic only, at R1 and R2 (copied from ui.js; the same cells and the same moments).
{
  const N = r.NCELLS, seen = new Uint8Array(N), live = new Uint8Array(N);
  for (let i = 0; i < N; i++) { seen[i] = (i * 2654435761 >>> 0) % 100 < 60 ? 1 : 0; live[i] = seen[i] && (i * 40503 >>> 0) % 100 < 20 ? 1 : 0; }
  const dim = 102, d = new Uint8ClampedArray(N * 4);
  const cur1 = new Uint8Array(N).fill(255);
  const r1 = (dt) => { const step = Math.max(1, Math.round(255 * dt / 0.5)); let dark = 0; for (let i = 0; i < N; i++) { const aim = !seen[i] ? 255 : live[i] ? 0 : dim, c = cur1[i]; if (c !== aim) { const n = c < aim ? Math.min(aim, c + step) : Math.max(aim, c - step); cur1[i] = n; d[i * 4 + 3] = n; } if (cur1[i]) dark++; } return dark; };
  const cur2 = new Uint8Array(N).fill(255), val = new Float32Array(N).fill(255), aimA = new Uint8Array(N).fill(255), rate = new Float32Array(N);
  const r2 = (dt) => { let dark = 0; for (let i = 0; i < N; i++) { const aim = !seen[i] ? 255 : live[i] ? 0 : dim; if (aim !== aimA[i]) { aimA[i] = aim; rate[i] = Math.max(1, Math.abs(aim - val[i])) / 0.5; } let v = val[i]; if (v !== aim) { v = v < aim ? Math.min(aim, v + rate[i] * dt) : Math.max(aim, v - rate[i] * dt); val[i] = v; } const n = Math.round(v); if (n !== cur2[i]) { cur2[i] = n; d[i * 4 + 3] = n; } if (n) dark++; } return dark; };
  const time = (f) => { for (let k = 0; k < 50; k++) { f(1 / 60); if (k % 10 === 0) for (let i = 0; i < N; i += 97) live[i] ^= seen[i]; } const t0 = process.hrtime.bigint(); for (let k = 0; k < 600; k++) { f(1 / 60); if (k % 6 === 0) for (let i = k % 97; i < N; i += 97) live[i] ^= seen[i]; } return +(Number(process.hrtime.bigint() - t0) / 1e6 / 600).toFixed(4); };
  r.drawFogLoopMs = { r1: time(r1), r2: time(r2), cells: N, note: 'CPU arithmetic of the per-frame fog loop only (no canvas upload, no GPU)' };
}
console.log(JSON.stringify(r, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
