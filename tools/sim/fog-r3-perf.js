// Dynamic fog R3 (Phase 2.15, item 7): the fog's cost, measured part by part, with no browser (the container's CPU, not a phone or a
// GPU; compare trees with each other only). Corrects fog-r2-perf.js, whose fogRemember time included the liveSight it calls.
//   node tools/sim/fog-r3-perf.js <repo> [--map lakes] [--minutes 15] [--seed 41] [--sides 6] [--json out.json]
// One battle from the same start on each tree (the computers act on what they know, so the battles part ways later), all sides the
// computer, stepped at 30 a second. Each step:
//   tick          the whole update(1/30)
//   sim           tick minus the exclusive fog time below (the rest of the simulation)
//   fogRemember   EXCLUSIVE: time inside fogRemember minus the time of the wrapped calls made inside it (liveSight, revealAround)
//   liveSight     EXCLUSIVE likewise (it is cached for 0.25 s: most steps cost nothing, the cost lands on the step that fills it)
//   revealAround  EXCLUSIVE (the uncovering of ground, there before the dynamic fog)
// Exclusive time: each wrapped function keeps a stack frame; on return its own time is its time minus its children's (wrapped
// calls only), and its whole time is added to its parent's children. The wrappers' own cost (a performance.now pair a call) is
// estimated from a calibration and reported (calls a step x cost a call); it is inside `tick` and `sim`, not inside the fog parts.
// Every third step (SNAP, 0.1 s, as the game server does) one round of host snapshots for every side (NetCore, as a hosting phone
// or the game server), per peer:
//   build         NetCore's snapshot construction for that peer (time to its send call)
//   serialize     JSON.stringify of it
//   bytes         the text sent (the server sends it as is; gzip bytes are given for reference only)
// After the battle: one full (resync) snapshot per side (build, serialize, bytes), and the memory population.
// Every measure: mean, p50, p95, p99, worst. Drawing is in fog-r3-render.js (browser, software rendering).
const vm = require('vm'), path = require('path'), fs = require('fs'), zlib = require('zlib');
if (process.argv[2] === '--table') {   // (node fog-r3-perf.js --table a.json b.json ...: a markdown table of the runs)
  const rows = ['| Run | Measure (ms unless bytes) | mean | p50 | p95 | p99 | worst |', '|---|---|---|---|---|---|---|'];
  for (const f of process.argv.slice(3)) {
    const r = JSON.parse(fs.readFileSync(f, 'utf8')), tag = path.basename(f, '.json') + ' (' + r.map + ', ' + r.sides + ' sides, ' + r.minutes + ' min, ' + r.units + ' units)';
    const put = (n, s) => { if (s) rows.push(`| ${tag} | ${n} | ${s.mean} | ${s.p50} | ${s.p95} | ${s.p99} | ${s.worst} |`); };
    for (const k of ['tick', 'sim', 'fogRemember', 'liveSight', 'revealAround']) put(k + (k === 'tick' || k === 'sim' ? '' : ' (exclusive)') + ' per step', r.ms[k]);
    if (r.snapshot) { const s = r.snapshot; put('snapshot build per peer', s.perPeer.build); put('serialize per peer', s.perPeer.serialize); put('bytes per peer', s.perPeer.bytes); put('gzip bytes per peer (reference)', s.perPeer.gzipBytes); put('snapshot build per round (all peers)', s.perRound.build); put('bytes per round', s.perRound.bytes); put('full resync: build', s.full.build); put('full resync: bytes', s.full.bytes); }
    rows.push(`| ${tag} | profiler cost (in tick and sim) | ${r.profiler.msPerTick} ms/step, ${r.profiler.callsPerTick} calls/step | | | | |`);
  }
  console.log(rows.join('\n'));
  process.exit(0);
}
const root = path.resolve(process.argv[2] || '.');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MAP = arg('map', 'lakes'), MIN = +arg('minutes', 15), SEED = +arg('seed', 41), NS = +arg('sides', 6), OUT = arg('json', null);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
ctx.__gzip = (s) => zlib.gzipSync(s).length;
const sides = NS === 6
  ? [['allies', 0], ['soviets', 0], ['rebels', 0], ['soviets', 1], ['allies', 1], ['rebels', 1]]
  : NS === 4 ? [['allies', 0], ['soviets', 0], ['rebels', 1], ['allies', 1]] : [['allies', 0], ['soviets', 1]];
const r = JSON.parse(run(`(() => {
  let s = ${SEED}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  if (typeof clockFix !== 'undefined') clockFix = 0;   // (path finding's time budget off the wall clock: the same battle on every run)
  const sides = ${JSON.stringify(sides)}.map(([f, a]) => ({ faction: f, ally: a, ai: true, diff: 'normal' }));
  newWorld('allies', 'normal', ${SEED}, 0, false, ${JSON.stringify(MAP)}, sides);
  for (const t of G.teams) { t.isAI = true; t.auto = true; }
  G.me = -1;   // (as the game server: nobody on this copy is the viewer)
  const now = () => performance.now();
  const has = (n) => typeof globalThis[n] === 'function';
  const WR = ['fogRemember', 'liveSight', 'revealAround'].filter(has);
  const self = {}, calls = {}, stack = [];
  for (const n of WR) {
    self[n] = 0; calls[n] = 0;
    const f = globalThis[n];
    globalThis[n] = function () {
      calls[n]++; const t0 = now(); stack.push(0);
      try { return f.apply(this, arguments); }
      finally { const dt = now() - t0, ch = stack.pop(); self[n] += dt - ch; if (stack.length) stack[stack.length - 1] += dt; }
    };
  }
  // The wrappers' cost a call (calibration: an empty function wrapped the same way).
  const cal = (() => { let k = 0; const f = () => 0, g = function () { k++; const t0 = now(); stack.push(0); try { return f(); } finally { const dt = now() - t0, ch = stack.pop(); if (stack.length) stack[stack.length - 1] += dt; } };
    const N = 200000, t0 = now(); for (let i = 0; i < N; i++) g(); const t1 = now(); for (let i = 0; i < N; i++) f(); return Math.max(0, ((t1 - t0) - (now() - t1)) / N); })();
  const S = { tick: [], sim: [] }; for (const n of WR) S[n] = [];
  const P = { build: [], serialize: [], bytes: [], gzip: [], roundBuild: [], roundBytes: [] };
  const nc = typeof NetCore === 'object' && NetCore;
  let peers = null;
  if (nc) { nc.hosting = true; if (nc.hook) nc.hook(); peers = G.teams.map((t) => nc.peer(t.id, true)); }
  const N = Math.round(${MIN} * 60 * 30);
  let callsTot = 0;
  for (let i = 0; i < N && !G.over; i++) {
    const before = {}; for (const n of WR) before[n] = self[n];
    const c0 = WR.reduce((a, n) => a + calls[n], 0);
    const t0 = now(); update(1 / 30); const dt = now() - t0;
    let fog = 0; for (const n of WR) { const d = self[n] - before[n]; S[n].push(d); if (n !== 'revealAround') fog += d; }
    S.tick.push(dt); S.sim.push(dt - fog);
    callsTot += WR.reduce((a, n) => a + calls[n], 0) - c0;
    if (nc && i % 3 === 2) {
      let last = now(), rb = 0, rB = 0; const r0 = last;
      nc.snapshots(peers, (Pe, snap) => {
        const t1 = now(); P.build.push(t1 - last); rb += t1 - last;
        const txt = JSON.stringify(snap); const t2 = now(); P.serialize.push(t2 - t1);
        P.bytes.push(txt.length); rB += txt.length; if (i % 30 === 29) P.gzip.push(__gzip(txt));
        last = now();
      });
      P.roundBuild.push(rb); P.roundBytes.push(rB);
    }
  }
  const st = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), q = (p) => +b[Math.min(b.length - 1, Math.floor(p * b.length))].toFixed(4);
    return { n: a.length, mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(4), p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: +b[b.length - 1].toFixed(4) }; };
  const out = { tree: ${JSON.stringify(root)}, map: G.mapId, seed: ${SEED}, sides: G.teams.length, minutes: +(G.t / 60).toFixed(2), over: !!G.over, NCELLS,
    units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, structures: G.entities.filter((e) => e.alive && e.kind === 'bld').length,
    wrapped: WR, profiler: { usPerCall: +(cal * 1000).toFixed(3), callsPerTick: +(callsTot / S.tick.length).toFixed(1), msPerTick: +(cal * callsTot / S.tick.length).toFixed(4), note: 'inside tick and sim, not inside the fog parts' },
    ms: {}, snapshot: null };
  for (const k in S) out.ms[k] = st(S[k]);
  if (nc) {
    out.snapshot = { perPeer: { build: st(P.build), serialize: st(P.serialize), bytes: st(P.bytes), gzipBytes: st(P.gzip) }, perRound: { build: st(P.roundBuild), bytes: st(P.roundBytes) } };
    // A full (resync) snapshot for each side, at the end.
    const full = { build: [], serialize: [], bytes: [] };
    for (const t of G.teams) { const pe = nc.peer(t.id, true); let t0 = now(); nc.snapshots([pe], (Pe, snap) => { const t1 = now(); full.build.push(t1 - t0); const txt = JSON.stringify(snap); full.serialize.push(now() - t1); full.bytes.push(txt.length); }); }
    out.snapshot.full = { build: st(full.build), serialize: st(full.serialize), bytes: st(full.bytes) };
    nc.hosting = false;
  }
  if (G.mem) {
    out.memory = {};
    for (const a of Object.keys(G.mem)) {
      const recs = Object.values(G.mem[a]), W = G.wallMem && G.wallMem[a], O = G.oreMem && G.oreMem[a];
      let wallCells = 0, oreCells = 0; if (W) for (let c = 0; c < NCELLS; c++) if (W.w[c]) wallCells++; if (O) for (let c = 0; c < NCELLS; c++) if (O.ore[c]) oreCells++;
      let bytes; try { bytes = JSON.stringify(recs, (k, v) => (k === 'def' ? undefined : v)).length; } catch (e) { bytes = 'not plain data'; }
      out.memory[a] = { structures: recs.filter((x) => x.kind === 'bld').length, houses: recs.filter((x) => x.kind === 'house').length, wallCells, oreCells, bytes };
    }
    out.marksWaiting = (G.markWait || []).length;
  }
  return JSON.stringify(out);
})()`));
console.log(JSON.stringify(r, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
