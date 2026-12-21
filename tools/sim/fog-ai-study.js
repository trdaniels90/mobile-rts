// Dynamic fog R2: a deterministic paired study of the computer's battles (owner's Phase 2.14, B11). No browser.
//   node tools/sim/fog-ai-study.js <repo> --out results.jsonl [--maps bridge,river,village] [--seeds 11,23,37]
//        [--pairs allies-soviets,allies-rebels,soviets-rebels] [--minutes 30] [--jobs 3] [--diff normal]
// Each game: two computer sides on Normal, the given map and seed; every pairing of factions is played from both starts (the sides
// swapped: the first faction on start 0, then on start 1). The same list run on two checkouts gives paired games (same map, seed,
// factions and starts), so a change in the computer's information shows as a change in the pairs, not in noise between seeds.
// Per game, one JSON line: the winner (or none at the time limit), the time of the end, and every 5 minutes each side's units
// killed and lost, structures destroyed and lost, credits harvested, units built, the first time it destroyed an enemy unit and an
// enemy structure. The computer is not changed: this measures, it does not tune.
const path = require('path'), fs = require('fs'), cp = require('child_process'), vm = require('vm');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(process.argv[2] || '.');
if (process.argv.includes('--one')) {   // (a single game in this process: --one map,seed,fA,fB,minutes,diff)
  const [map, seed, fA, fB, min, diff] = arg('one').split(',');
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  const t0 = Date.now();
  const res = JSON.parse(run(`(() => {
    clockFix = 0;   // (path finding's time budget stood still: the same battle on every machine and under any load, world.js clockFix)
    let s = ${+seed}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    newWorld(${JSON.stringify(fA)}, ${JSON.stringify(diff)}, ${+seed}, 0, false, ${JSON.stringify(map)}, [{ faction: ${JSON.stringify(fA)}, ally: 0, ai: true, diff: ${JSON.stringify(diff)} }, { faction: ${JSON.stringify(fB)}, ally: 1, ai: true, diff: ${JSON.stringify(diff)} }]);
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    const first = [[null, null], [null, null]], prev = G.teams.map((t) => [t.stats.killed, t.stats.bldKilled]);
    const marks = [];
    const N = Math.round(${+min} * 60 * 30);
    for (let i = 1; i <= N && !G.over; i++) {
      update(1 / 30);
      if (i % 30 === 0) G.teams.forEach((t, k) => { if (first[k][0] === null && t.stats.killed > prev[k][0]) first[k][0] = Math.round(G.t); if (first[k][1] === null && t.stats.bldKilled > prev[k][1]) first[k][1] = Math.round(G.t); });
      if (i % (5 * 60 * 30) === 0) marks.push({ m: Math.round(G.t / 60), s: G.teams.map((t) => Object.assign({}, t.stats)) });
    }
    return JSON.stringify({ t: Math.round(G.t), over: G.over ? { winner: G.over.winner } : null, end: G.teams.map((t) => Object.assign({}, t.stats)), first, marks,
      alive: G.teams.map((t) => ({ units: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team === t.id).length, structures: G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === t.id).length })) });
  })()`));
  const tree = (() => { try { return cp.execSync('git -C ' + JSON.stringify(root) + ' rev-parse --short HEAD').toString().trim(); } catch (_) { return '?'; } })();
  console.log(JSON.stringify(Object.assign({ tree, map, seed: +seed, factions: [fA, fB], diff, minutes: +min, wallS: Math.round((Date.now() - t0) / 1000) }, res)));
  process.exit(0);
}
const maps = arg('maps', 'bridge,river,village').split(','), seeds = arg('seeds', '11,23,37').split(',').map(Number);
const pairs = arg('pairs', 'allies-soviets,allies-rebels,soviets-rebels').split(',').map((p) => p.split('-'));
const MIN = +arg('minutes', 30), JOBS = +arg('jobs', 3), DIFF = arg('diff', 'normal'), OUT = path.resolve(arg('out', 'fog-ai-study.jsonl'));
const games = [];
for (const m of maps) for (const s of seeds) for (const [a, b] of pairs) { games.push([m, s, a, b]); games.push([m, s, b, a]); }
const done = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => { const j = JSON.parse(l); return [j.map, j.seed, ...j.factions].join(','); }) : []);
const todo = games.filter((g) => !done.has(g.join(',')));
console.log(`${games.length} games, ${todo.length} to play, ${JOBS} at a time, up to ${MIN} min each, on ${root}`);
let next = 0, running = 0;
const start = () => {
  while (running < JOBS && next < todo.length) {
    const g = todo[next++]; running++;
    const c = cp.spawn(process.execPath, [__filename, root, '--one', [...g, MIN, DIFF].join(',')], { stdio: ['ignore', 'pipe', 'inherit'] });
    let o = ''; c.stdout.on('data', (d) => { o += d; });
    c.on('close', (code) => {
      running--;
      const line = o.split('\n').filter((l) => l.startsWith('{')).pop();
      if (code === 0 && line) { fs.appendFileSync(OUT, line + '\n'); const j = JSON.parse(line); console.log(`${g.join(' ')}: ${j.over ? 'won by ' + j.factions[j.over.winner] : 'no winner'} at ${Math.round(j.t / 60)} min (${j.wallS} s)`); }
      else console.log(`${g.join(' ')}: FAILED (exit ${code})`);
      if (next >= todo.length && !running) console.log('done'); else start();
    });
  }
};
start();
