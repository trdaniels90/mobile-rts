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
// R4 (Phase 2.16) additions:
//   navigation    EXCLUSIVE, the same scheme: findPath, pathField, pathFieldOn (R3: pathField calls it), planDiscover (R3), processPaths
//                 (the path queue: its own time without the findPath calls it makes); `nav` is their sum; `rest` is tick minus every
//                 wrapped part (fog, uncovering and navigation)
//   --phases      also wraps the step's main parts (update's phases: buildGrid, updateUnit, updateBuilding, separate, updateProjectiles,
//                 aiThink, launchGroups, updateProduction, ... see PHASES) the same way, and keeps the 12 slowest steps with each
//                 part's exclusive time in them and any garbage collection (Node's 'gc' performance entries) that overlapped them.
//                 More wrapped calls a step: the calibrated wrapper cost is reported and is larger in this mode.
//   --make-state f --at m   play the battle m minutes and write the frozen game (SaveGame.freeze) to f
//   --frozen f    matched workload: adopt that frozen game (made on one tree, the same file for every tree), then
//                 (1) fixed work on the identical state: revealAround, fogRemember, liveSight from cold, 600 route searches between fixed
//                     cells (3 repetitions of 200 different pairs, as side 0 would plan them: in R3 on side 0's knowledge) and a full
//                     snapshot per side; (2) --steps s seconds of play from that state (default 60: the trees start identical and
//                     part only slowly), timed as in the battle mode.
// The wrapper (wrap() below) and its calibration (calibrate()) are the whole profiler; nothing else is sampled.
const vm = require('vm'), path = require('path'), fs = require('fs'), zlib = require('zlib');
if (process.argv[2] === '--table') {   // (node fog-r3-perf.js --table a.json b.json ...: a markdown table of the runs)
  const rows = ['| Run | Measure (ms unless bytes) | mean | p50 | p95 | p99 | worst |', '|---|---|---|---|---|---|---|'];
  for (const f of process.argv.slice(3)) {
    const r = JSON.parse(fs.readFileSync(f, 'utf8')), tag = path.basename(f, '.json') + ' (' + r.map + ', ' + r.sides + ' sides, ' + r.minutes + ' min, ' + r.units + ' units)';
    const put = (n, s) => { if (s) rows.push(`| ${tag} | ${n} | ${s.mean} | ${s.p50} | ${s.p95} | ${s.p99} | ${s.worst} |`); };
    for (const k of ['tick', 'sim', 'rest', 'fogRemember', 'liveSight', 'revealAround', 'nav', 'findPath', 'pathField', 'pathFieldOn', 'planDiscover', 'processPaths']) if (r.ms) put(k + (k === 'tick' || k === 'sim' || k === 'rest' || k === 'nav' ? '' : ' (exclusive)') + ' per step', r.ms[k]);
    if (r.snapshot) { const s = r.snapshot; put('snapshot build per peer', s.perPeer.build); put('serialize per peer', s.perPeer.serialize); put('bytes per peer', s.perPeer.bytes); put('gzip bytes per peer (reference)', s.perPeer.gzipBytes); put('snapshot build per round (all peers)', s.perRound.build); put('bytes per round', s.perRound.bytes); put('full resync: build', s.full.build); put('full resync: bytes', s.full.bytes); }
    if (r.profiler) rows.push(`| ${tag} | profiler cost (in tick and sim) | ${r.profiler.msPerTick} ms/step, ${r.profiler.callsPerTick} calls/step | | | | |`);
  }
  console.log(rows.join('\n'));
  process.exit(0);
}
if (process.argv[2] === '--summary') {
  // node fog-r3-perf.js --summary <tag>=<a.json,b.json,...> ...: runs grouped (one group a tree and map), each measure as the mean over the
  // runs of each run's mean / p95 / p99 / worst, with the spread (smallest to largest run) in brackets.
  const groups = process.argv.slice(3).map((g) => { const i = g.indexOf('='); return [g.slice(0, i), g.slice(i + 1).split(',').filter(Boolean).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')))]; });
  const get = (r, k) => (k.startsWith('snap.') ? (r.snapshot ? { build: r.snapshot.perPeer.build, serialize: r.snapshot.perPeer.serialize, bytes: r.snapshot.perPeer.bytes, roundBytes: r.snapshot.perRound.bytes, fullBytes: r.snapshot.full.bytes, fullBuild: r.snapshot.full.build }[k.slice(5)] : null) : r.ms[k]);
  const f = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : Math.abs(v) >= 10 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3));
  const cell = (rs, k, q) => { const v = rs.map((r) => get(r, k)).filter(Boolean).map((s) => s[q]); if (!v.length) return '-'; const m = v.reduce((a, b) => a + b, 0) / v.length; return v.length > 1 ? `${f(m)} (${f(Math.min(...v))}-${f(Math.max(...v))})` : f(m); };
  const K = ['tick', 'sim', 'rest', 'fogRemember', 'liveSight', 'revealAround', 'nav', 'findPath', 'pathFieldOn', 'pathField', 'planDiscover', 'processPaths', 'snap.build', 'snap.serialize', 'snap.bytes', 'snap.roundBytes', 'snap.fullBuild', 'snap.fullBytes'];
  const out = ['| Measure (ms a step, bytes) | ' + groups.map(([g, rs]) => `${g} (${rs.length} run${rs.length > 1 ? 's' : ''}; units at the end ${rs.map((r) => r.units).join('/')})`).join(' | ') + ' |', '|---|' + groups.map(() => '---|').join('')];
  for (const k of K) for (const q of ['mean', 'p95', 'p99', 'worst']) { if (k.startsWith('snap.full') && q !== 'mean') continue; const cs = groups.map(([, rs]) => cell(rs, k, q)); if (cs.every((c) => c === '-')) continue; out.push(`| ${k} ${q} | ${cs.join(' | ')} |`); }
  out.push('| profiler cost ms a step (calibrated) | ' + groups.map(([, rs]) => f(rs.reduce((a, r) => a + r.profiler.msPerTick, 0) / rs.length)).join(' | ') + ' |');
  out.push('| garbage collection ms a run (count) | ' + groups.map(([, rs]) => rs.map((r) => r.gc ? `${f(r.gc.ms)} (${r.gc.count})` : '-').join(', ')).join(' | ') + ' |');
  if (groups.some(([, rs]) => rs.some((r) => r.bench))) {
    out.push('', '| Fixed work on the identical state (ms) | ' + groups.map(([g]) => g).join(' | ') + ' |', '|---|' + groups.map(() => '---|').join(''));
    const bm = (rs, fn) => { const v = rs.flatMap((r) => (r.bench ? fn(r.bench) || [] : [])); if (!v.length) return '-'; const m = v.reduce((a, b) => a + b, 0) / v.length; return `${f(m)} (${f(Math.min(...v))}-${f(Math.max(...v))})`; };
    out.push('| revealAround, one call | ' + groups.map(([, rs]) => bm(rs, (b) => b.revealAround)).join(' | ') + ' |');
    out.push('| fogRemember, one call (sight cold) | ' + groups.map(([, rs]) => bm(rs, (b) => b.fogRemember)).join(' | ') + ' |');
    out.push('| liveSight for every side, cold | ' + groups.map(([, rs]) => bm(rs, (b) => b.liveSightCold)).join(' | ') + ' |');
    out.push('| 200 route searches across the map | ' + groups.map(([, rs]) => bm(rs, (b) => b.findPath.map((x) => x.ms))).join(' | ') + ' |');
    out.push('| full snapshot per side, build | ' + groups.map(([, rs]) => bm(rs, (b) => [b.full.build.mean])).join(' | ') + ' |');
    out.push('| full snapshot per side, bytes | ' + groups.map(([, rs]) => bm(rs, (b) => [b.full.bytes.mean])).join(' | ') + ' |');
  }
  console.log(out.join('\n'));
  process.exit(0);
}
if (process.argv[2] === '--worst') {   // node fog-r3-perf.js --worst a.json ...: the slowest steps of each run, part by part
  for (const fl of process.argv.slice(3)) { const r = JSON.parse(fs.readFileSync(fl, 'utf8')); console.log(`\n${path.basename(fl)} (${r.map}, ${r.units} units, gc ${r.gc ? r.gc.ms + ' ms in ' + r.gc.count : '-'})`);
    for (const w of (r.worst || []).slice(0, 6)) console.log(`  ${w.ms} ms at ${w.t} s (${w.units} units, path queue ${w.pathQueue}, gc ${w.gcMs} ms, outside the parts ${w.unaccounted}): ${w.top.map(([k, v]) => k + ' ' + v).join(', ')}`); }
  process.exit(0);
}
const root = path.resolve(process.argv[2] || '.');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MAP = arg('map', 'lakes'), MIN = +arg('minutes', 15), SEED = +arg('seed', 41), NS = +arg('sides', 6), OUT = arg('json', null);
const PHASES = process.argv.includes('--phases'), MAKE = arg('make-state', null), AT = +arg('at', 10), FROZEN = arg('frozen', null), STEPS = +arg('steps', 60);
const { PerformanceObserver, performance: perf } = require('perf_hooks');
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
ctx.__gzip = (s) => zlib.gzipSync(s).length;
// Garbage collections in this process (Node's 'gc' entries, on the same clock as performance.now in the game's context).
const GC = []; const obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) GC.push([e.startTime, e.duration]); }); obs.observe({ entryTypes: ['gc'] });
const sides = NS === 6
  ? [['allies', 0], ['soviets', 0], ['rebels', 0], ['soviets', 1], ['allies', 1], ['rebels', 1]]
  : NS === 4 ? [['allies', 0], ['soviets', 0], ['rebels', 1], ['allies', 1]] : [['allies', 0], ['soviets', 1]];
// ---- The profiler, in the game's context (read this part in full) ----
run(`var __P = (() => {
  const now = () => performance.now();
  const has = (n) => typeof globalThis[n] === 'function';
  const self = {}, calls = {}, stack = [];
  // wrap(n): replaces the global function n (the game's scripts call each other through the global object, so every call goes through
  // the wrapper) by one that counts the call, notes the time, pushes a frame for its children, calls the original, and on the way out:
  //   own time = its time - the time of the wrapped calls made inside it (its frame);  its whole time is added to its parent's frame.
  // So each part's time is exclusive and the parts never count the same millisecond twice. Unwrapped code inside a wrapped function
  // counts as that function's own time.
  function wrap(n) {
    if (!has(n) || self[n] !== undefined) return false;
    self[n] = 0; calls[n] = 0;
    const f = globalThis[n];
    globalThis[n] = function () {
      calls[n]++; const t0 = now(); stack.push(0);
      try { return f.apply(this, arguments); }
      finally { const dt = now() - t0, ch = stack.pop(); self[n] += dt - ch; if (stack.length) stack[stack.length - 1] += dt; }
    };
    return true;
  }
  // calibrate(): the wrapper's own cost a call, measured by wrapping an empty function the same way and timing 200,000 calls of it
  // against 200,000 plain calls. That cost is not inside any part (it falls in the caller's own time, i.e. in tick/sim/rest).
  function calibrate() { const f = () => 0, g = function () { const t0 = now(); stack.push(0); try { return f(); } finally { const dt = now() - t0, ch = stack.pop(); if (stack.length) stack[stack.length - 1] += dt; } };
    let best = Infinity; for (let r = 0; r < 3; r++) { const N = 200000, t0 = now(); for (let i = 0; i < N; i++) g(); const t1 = now(); for (let i = 0; i < N; i++) f(); best = Math.min(best, Math.max(0, ((t1 - t0) - (now() - t1)) / N)); } return best; }
  const st = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), q = (p) => +b[Math.min(b.length - 1, Math.floor(p * b.length))].toFixed(4);
    return { n: a.length, mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(4), p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: +b[b.length - 1].toFixed(4) }; };
  return { now, wrap, calibrate, self, calls, st };
})(); 0`);
// FOG, NAV: always; PHASES: update's main parts (with --phases).
const FOG = ['fogRemember', 'liveSight', 'revealAround'], NAV = ['findPath', 'pathField', 'pathFieldOn', 'planDiscover', 'processPaths'];
const PH = ['buildGrid', 'saaStep', 'updateUnit', 'updateBuilding', 'separate', 'tickWipe', 'updateProjectiles', 'updateGen', 'updateSmokes', 'updateProduction', 'updateResearch', 'updatePowers', 'updateIncome', 'updateDoors', 'updateResearchFx', 'updateSquads', 'updatePower', 'markFlush', 'growOre', 'aiThink', 'launchGroups', 'updateReserves', 'checkWin', 'logSample', 'stuckWatch', 'pileWatch', 'lightningStrikes', 'stormStrikes', 'updateEffects', 'sweepDead', 'rollCredits'];
// The timed stepping, shared by the battle and the frozen modes: returns the per-step distributions, snapshot costs and the slowest steps.
const STEP = `function __steps(N, snaps) {
  const WR = Object.keys(__P.self), FOG = ${JSON.stringify(FOG)}, NAV = ${JSON.stringify(NAV)};
  const S = { tick: [], sim: [], rest: [], nav: [] }; for (const n of WR) S[n] = [];
  const P = { build: [], serialize: [], bytes: [], gzip: [], roundBuild: [], roundBytes: [] };
  const nc = typeof NetCore === 'object' && NetCore; let peers = null;
  if (nc && snaps) { nc.hosting = true; if (nc.hook) nc.hook(); peers = G.teams.map((t) => nc.peer(t.id, true)); }
  let callsTot = 0; const worst = [];
  for (let i = 0; i < N && !G.over; i++) {
    const before = {}; for (const n of WR) before[n] = __P.self[n];
    const c0 = WR.reduce((a, n) => a + __P.calls[n], 0);
    const t0 = __P.now(); update(1 / 30); const dt = __P.now() - t0;
    let fog = 0, nav = 0, all = 0; const part = {};
    for (const n of WR) { const d = __P.self[n] - before[n]; S[n].push(d); part[n] = d; all += d; if (FOG.includes(n) && n !== 'revealAround') fog += d; if (NAV.includes(n)) nav += d; }
    S.tick.push(dt); S.sim.push(dt - fog); S.rest.push(dt - all); S.nav.push(nav);
    callsTot += WR.reduce((a, n) => a + __P.calls[n], 0) - c0;
    if (worst.length < 12 || dt > worst[worst.length - 1].ms) {
      const top = Object.entries(part).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, +v.toFixed(2)]);
      worst.push({ step: i, t: +G.t.toFixed(2), t0, ms: +dt.toFixed(2), unaccounted: +(dt - all).toFixed(2), top, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, pathQueue: G.pathQueue ? G.pathQueue.length : null });
      worst.sort((a, b) => b.ms - a.ms); if (worst.length > 12) worst.pop();
    }
    if (peers && i % 3 === 2) {
      let last = __P.now(), rb = 0, rB = 0;
      nc.snapshots(peers, (Pe, snap) => {
        const t1 = __P.now(); P.build.push(t1 - last); rb += t1 - last;
        const txt = JSON.stringify(snap); const t2 = __P.now(); P.serialize.push(t2 - t1);
        P.bytes.push(txt.length); rB += txt.length; if (i % 30 === 29) P.gzip.push(__gzip(txt));
        last = __P.now();
      });
      P.roundBuild.push(rb); P.roundBytes.push(rB);
    }
  }
  const ms = {}; for (const k in S) ms[k] = __P.st(S[k]);
  const out = { ms, steps: S.tick.length, callsPerTick: +(callsTot / Math.max(1, S.tick.length)).toFixed(1), worst, snapshot: null };
  if (peers) {
    out.snapshot = { perPeer: { build: __P.st(P.build), serialize: __P.st(P.serialize), bytes: __P.st(P.bytes), gzipBytes: __P.st(P.gzip) }, perRound: { build: __P.st(P.roundBuild), bytes: __P.st(P.roundBytes) } };
    out.snapshot.full = __full();
  }
  if (nc) nc.hosting = false;
  return out;
}
function __full() {   // one full (resync) snapshot for each side: build, serialize, bytes
  const nc = NetCore, full = { build: [], serialize: [], bytes: [] }; const h = nc.hosting; nc.hosting = true; if (nc.hook) nc.hook();
  for (const t of G.teams) { const pe = nc.peer(t.id, true); const t0 = __P.now(); nc.snapshots([pe], (Pe, snap) => { const t1 = __P.now(); full.build.push(t1 - t0); const txt = JSON.stringify(snap); full.serialize.push(__P.now() - t1); full.bytes.push(txt.length); }); }
  nc.hosting = h; return { build: __P.st(full.build), serialize: __P.st(full.serialize), bytes: __P.st(full.bytes) };
}
function __memory() {
  if (!G.mem) return null; const out = {};
  for (const a of Object.keys(G.mem)) {
    const recs = Object.values(G.mem[a]), W = G.wallMem && G.wallMem[a], O = G.oreMem && G.oreMem[a];
    let wallCells = 0, oreCells = 0; if (W) for (let c = 0; c < NCELLS; c++) if (W.w[c]) wallCells++; if (O) for (let c = 0; c < NCELLS; c++) if (O.ore[c]) oreCells++;
    let bytes; try { bytes = JSON.stringify(recs, (k, v) => (k === 'def' ? undefined : v)).length; } catch (e) { bytes = 'not plain data'; }
    out[a] = { structures: recs.filter((x) => x.kind === 'bld').length, houses: recs.filter((x) => x.kind === 'house').length, wallCells, oreCells, bytes };
  }
  return out;
}; 0`;
run(STEP);
const seedRng = (s) => `Math = Object.create(Math);   // (headless.js hands every context the host's Math: this world gets its own, so reseeding it touches no other world)
  { let s = ${s}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  if (typeof clockFix !== 'undefined') clockFix = 0;   // (path finding's time budget off the wall clock: the same battle on every run)
`;
const newBattle = `${seedRng(SEED)}
  newWorld('allies', 'normal', ${SEED}, 0, false, ${JSON.stringify(MAP)}, ${JSON.stringify(sides)}.map(([f, a]) => ({ faction: f, ally: a, ai: true, diff: 'normal' })));
  for (const t of G.teams) { t.isAI = true; t.auto = true; }
  G.me = -1;   // (as the game server: nobody on this copy is the viewer)
`;
const wrapAll = (list) => run(`${JSON.stringify(list)}.filter((n) => __P.wrap(n)).length`);
let r;
if (MAKE) {
  run(`${newBattle}; for (let i = 0; i < ${Math.round(AT * 60 * 30)} && !G.over; i++) update(1 / 30); 0`);
  fs.writeFileSync(MAKE, run('JSON.stringify(SaveGame.freeze(G))'));
  console.log(JSON.stringify({ made: MAKE, tree: root, map: run('G.mapId'), t: run('Math.round(G.t)'), units: run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`), bytes: fs.statSync(MAKE).size }));
  process.exit(0);
}
if (FROZEN) {
  // Matched workload: the same frozen game in every tree.
  ctx.__state = JSON.parse(fs.readFileSync(FROZEN, 'utf8'));
  run(`${seedRng(SEED)} newWorld('allies', 'normal', ${SEED}, 0, false, ${JSON.stringify(MAP)}); SaveGame.adopt(__state, MAP); for (const t of G.teams) { t.isAI = true; t.auto = true; } G.me = -1; 0`);
  const wrapped = wrapAll(FOG.concat(NAV, PHASES ? PH : []));
  const cal = +run('__P.calibrate()');
  const bench = JSON.parse(run(`(() => {
    const T = (f) => { const t0 = __P.now(); f(); return __P.now() - t0; }, out = {};
    const cold = () => { if (typeof liveSightOf !== 'undefined') liveSightOf = { G: null, t: -1, m: {} }; };
    out.revealAround = [0, 1, 2].map(() => T(() => revealAround()));
    if (typeof fogRemember === 'function') out.fogRemember = [0, 1, 2].map(() => T(() => { cold(); fogRemember(); }));
    out.liveSightCold = [0, 1, 2].map(() => T(() => { cold(); for (const t of G.teams) liveSight(t.id); }));
    // route searches between fixed cells (a fixed generator, the same pairs on every tree), as side 0's units would ask for them
    let s = 99; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const free = (c) => !G.block[c] && !G.bld[c]; const pick = () => { for (;;) { const c = Math.floor(rnd() * NCELLS); if (free(c)) return c; } };
    const pairs = []; for (let i = 0; i < 600; i++) pairs.push([pick(), pick()]);
    const plan = typeof planOf === 'function' ? planOf(0) : null;
    out.findPath = [0, 1, 2].map((rep) => { let ok = 0; const ms = T(() => { for (const [a, b] of pairs.slice(rep * 200, rep * 200 + 200)) { const A = cellCenter(a), B = cellCenter(b);
      if (plan) PLAN = plan; try { const p = findPath(A.x, A.y, B.x, B.y, 8); if (p && p.length) ok++; } finally { if (plan) PLAN = null; } } }); return { ms, found: ok }; });
    out.planned = plan ? 'on side 0 knowledge (R3)' : 'on the ground as it is';
    out.full = __full();
    return JSON.stringify(out); })()`));
  // reset the parts' counters, then play on from the same state
  run('for (const k in __P.self) { __P.self[k] = 0; __P.calls[k] = 0; } 0');
  const play = JSON.parse(run(`JSON.stringify(__steps(${Math.round(STEPS * 30)}, true))`));
  r = { mode: 'frozen', tree: root, state: FROZEN, map: run('G.mapId'), sides: run('G.teams.length'), steps: play.steps, minutes: +(STEPS / 60).toFixed(2), units: run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`), NCELLS: run('NCELLS'),
    wrapped, profiler: { usPerCall: +(cal * 1000).toFixed(3), callsPerTick: play.callsPerTick, msPerTick: +(cal * play.callsPerTick).toFixed(4), note: 'inside tick, sim and rest, not inside the parts' },
    bench, ms: play.ms, snapshot: play.snapshot, worst: play.worst };
} else {
  run(`${newBattle}; 0`);
  const wrapped = wrapAll(FOG.concat(NAV, PHASES ? PH : []));
  const cal = +run('__P.calibrate()');
  const play = JSON.parse(run(`JSON.stringify(__steps(${Math.round(MIN * 60 * 30)}, true))`));
  r = { mode: 'battle', tree: root, map: run('G.mapId'), seed: SEED, sides: run('G.teams.length'), minutes: +run('(G.t / 60).toFixed(2)'), over: run('!!G.over'), NCELLS: run('NCELLS'),
    units: run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`), structures: run(`G.entities.filter((e) => e.alive && e.kind === 'bld').length`),
    wrapped, phases: PHASES, profiler: { usPerCall: +(cal * 1000).toFixed(3), callsPerTick: play.callsPerTick, msPerTick: +(cal * play.callsPerTick).toFixed(4), note: 'inside tick, sim and rest, not inside the parts' },
    ms: play.ms, snapshot: play.snapshot, worst: play.worst, memory: JSON.parse(run('JSON.stringify(__memory())')), marksWaiting: +run('(G.markWait || []).length') };
}
// garbage collection: total, and what overlapped each of the slowest steps
setTimeout(() => {   // (the gc entries reach the observer on the event loop, after the synchronous run)
  obs.disconnect();
  r.gc = { count: GC.length, ms: +GC.reduce((a, g) => a + g[1], 0).toFixed(1), worst: GC.length ? +Math.max(...GC.map((g) => g[1])).toFixed(1) : 0 };
  for (const w of r.worst || []) { const o = GC.filter(([s, d]) => s < w.t0 + w.ms && s + d > w.t0); w.gcMs = +o.reduce((a, g) => a + g[1], 0).toFixed(1); delete w.t0; }
  console.log(JSON.stringify(Object.assign({}, r, { worst: (r.worst || []).slice(0, 5) }), null, 1));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(r, null, 1));
}, 500);
