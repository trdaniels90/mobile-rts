// Dynamic fog, the expanded paired study of computer battles (Phase 2.15, item 8 prep; plan in docs/fog-ai-study-plan.md). No browser.
// Measures, never tunes: the computer is not changed. Run it on two checkouts with the same arguments: the games pair up by key.
//   node tools/sim/fog-ai-study2.js <repo> --out results.jsonl [--preset full|smoke] [--layouts 1v1,2v2,3v3] [--diffs normal,hard,easy,hard:normal]
//        [--seeds 11,23,37] [--maps1 bridge,river,village] [--maps2 twinlakes,city] [--maps3 lakes,berlin] [--minutes 30] [--jobs 3]
//   node tools/sim/fog-ai-study2.js --analyze base.jsonl other.jsonl > study.md
// A game: a map, a seed, two teams of computers (1, 2 or 3 sides each), each team's difficulty (`hard:normal`: team A Hard, team B
// Normal; `normal`: both), every lineup from both starts (team A on start 0, then on start 1). Lineups (each faction equally often):
//   1v1  allies v soviets, allies v rebels, soviets v rebels
//   2v2  allies+soviets v rebels+allies, soviets+rebels v allies+soviets, rebels+allies v soviets+rebels
//   3v3  allies+soviets+rebels v soviets+rebels+allies
// One JSON line a game: its key, the winning team (alliance) or none at the time limit, the end time, every side's stats at the end
// and every 5 minutes, each team's first enemy unit and structure destroyed, what is alive at the end. Resumable: games already in
// --out are skipped (a run stopped at its time limit is simply started again).
const path = require('path'), fs = require('fs'), cp = require('child_process'), vm = require('vm');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const LINEUPS = {
  '1v1': [['allies', 'soviets'], ['allies', 'rebels'], ['soviets', 'rebels']],
  '2v2': [['allies+soviets', 'rebels+allies'], ['soviets+rebels', 'allies+soviets'], ['rebels+allies', 'soviets+rebels']],
  '3v3': [['allies+soviets+rebels', 'soviets+rebels+allies']],
};
const keyOf = (g) => [g.map, g.seed, g.a, g.b, g.diff].join('|');

if (process.argv.includes('--analyze')) {
  const [fa, fb] = process.argv.slice(process.argv.indexOf('--analyze') + 1);
  const load = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const A = load(fa), mB = new Map(load(fb).map((g) => [g.key, g]));
  const pairs = A.filter((g) => mB.has(g.key)).map((g) => [g, mB.get(g.key)]);
  const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
  const sign = (u, d) => { const n = u + d, k = Math.min(u, d); if (!n) return '-'; let s = 0; for (let i = 0; i <= k; i++) s += C(n, i); return Math.min(1, 2 * s / 2 ** n).toFixed(3); };
  const med = (v) => { const s = v.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const f1 = (x) => (x === null || x === undefined ? '-' : (+x).toFixed(1));
  const tot = (g, k) => g.end.reduce((a, s) => a + s[k], 0);
  const firstAny = (g, i) => { const v = g.first.map((f) => f[i]).filter((x) => x !== null); return v.length ? Math.min(...v) / 60 : null; };
  const MEAS = [['Games decided (1 = a winner)', (g) => (g.over ? 1 : 0)], ['Minutes to the end', (g) => g.t / 60], ['Units destroyed, all sides', (g) => tot(g, 'killed')],
    ['Structures destroyed, all sides', (g) => tot(g, 'bldKilled')], ['Credits harvested, all sides (thousands)', (g) => tot(g, 'harvested') / 1000], ['Units built, all sides', (g) => tot(g, 'units')],
    ['First enemy unit destroyed (minute)', (g) => firstAny(g, 0)], ['First enemy structure destroyed (minute)', (g) => firstAny(g, 1)],
    ['Ground explored at 10 min, mean of the teams (%)', (g) => (g.study && g.study.explored[0].length > 1 ? (g.study.explored[0][1] + g.study.explored[1][1]) / 2 : null)],
    ['Aiming at a unit out of the team\'s sight (% of aim samples)', (g) => (g.study && g.study.aimU[0] + g.study.aimU[1] ? 100 * (g.study.blindU[0] + g.study.blindU[1]) / (g.study.aimU[0] + g.study.aimU[1]) : null)],
    ['Aiming at a structure out of sight: remembered bases (% of aim samples)', (g) => (g.study && g.study.aimB[0] + g.study.aimB[1] ? 100 * (g.study.blindB[0] + g.study.blindB[1]) / (g.study.aimB[0] + g.study.aimB[1]) : null)],
    ['Ordered ground units that had not moved in 5 s (% of samples)', (g) => (g.study && g.study.moving[0] + g.study.moving[1] ? 100 * (g.study.stalled[0] + g.study.stalled[1]) / (g.study.moving[0] + g.study.moving[1]) : null)],
    ['Units alive at the end, all sides', (g) => g.alive.reduce((x, a) => x + a.units, 0)]];
  // (Phase 2.16) Each tree on its own: decided games and the winner by start, by faction, with 95% Wilson intervals.
  const wilson = (k, n) => { if (!n) return '-'; const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return `${(100 * p).toFixed(1)}% (${(100 * Math.max(0, c - h)).toFixed(1)} to ${(100 * Math.min(1, c + h)).toFixed(1)})`; };
  const treeTable = (name, G2) => {
    const o = [`## ${name}: ${G2.length} games, tree ${G2[0] && G2[0].tree}\n`, '| Group | Games | Decided | Won by the team on start 0 (of decided) |', '|---|---|---|---|'];
    const groups = new Map([['All', G2]]);
    for (const g of G2) for (const k of [g.layout, 'diff ' + g.diff, 'map ' + g.map]) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); }
    for (const [k, v] of groups) { const d = v.filter((g) => g.over); o.push(`| ${k} | ${v.length} | ${wilson(d.length, v.length)} | ${wilson(d.filter((g) => g.over.winner === 0).length, d.length)} |`); }
    o.push('', '| Lineup (team A first) | Decided games | Team A wins |', '|---|---|---|');
    const lin = new Map(); for (const g of G2) { const k = [g.a, g.b].sort().join(' v '); if (!lin.has(k)) lin.set(k, []); lin.get(k).push(g); }
    for (const [k, v] of lin) { const first = k.split(' v ')[0], d = v.filter((g) => g.over); o.push(`| ${k} | ${d.length} of ${v.length} | ${k.split(' v ')[0]}: ${wilson(d.filter((g) => (g.a === first ? 0 : 1) === g.over.winner).length, d.length)} |`); }
    o.push(''); return o;
  };
  const out = [`# Paired computer battles: ${path.basename(fa)} (baseline) against ${path.basename(fb)}\n`, `${pairs.length} paired games. Trees: ${A[0] && A[0].tree} against ${pairs[0] && pairs[0][1].tree}.\n`];
  out.push(...treeTable('Baseline ' + path.basename(fa), A), ...treeTable('Other ' + path.basename(fb), [...mB.values()]));
  const strata = new Map([['All games', pairs]]);
  for (const p of pairs) for (const k of [p[0].layout, 'diff ' + p[0].diff]) { if (!strata.has(k)) strata.set(k, []); strata.get(k).push(p); }
  for (const [name, P] of strata) {
    out.push(`## ${name} (${P.length} pairs)\n`, '| Measure | Baseline mean / median | Other mean / median | Median paired change | Pairs up / same / down | Sign test p |', '|---|---|---|---|---|---|');
    for (const [n, f] of MEAS) {
      const a = P.map(([x]) => f(x)).filter((v) => v !== null), b = P.map(([, y]) => f(y)).filter((v) => v !== null), d = P.map(([x, y]) => (f(x) === null || f(y) === null ? null : f(y) - f(x))).filter((v) => v !== null);
      const up = d.filter((x) => x > 0).length, dn = d.filter((x) => x < 0).length;
      out.push(`| ${n} | ${f1(mean(a))} / ${f1(med(a))} | ${f1(mean(b))} / ${f1(med(b))} | ${f1(med(d))} | ${up} / ${d.length - up - dn} / ${dn} | ${sign(up, dn)} |`);
    }
    out.push('');
  }
  let same = 0, flip = 0, onlyA = 0, onlyB = 0, none = 0;
  for (const [x, y] of pairs) { if (x.over && y.over) { if (x.over.winner === y.over.winner) same++; else flip++; } else if (x.over) onlyA++; else if (y.over) onlyB++; else none++; }
  out.push(`Same winner: ${same}; other winner: ${flip}; decided in the baseline only: ${onlyA}; in the other only: ${onlyB}; in neither: ${none}.`);
  out.push('\nSign tests are not corrected for the number of measures and strata: read one p near 0.05 among many as a cue to look, not a result.');
  console.log(out.join('\n'));
  process.exit(0);
}

const root = path.resolve(process.argv[2] || '.');
if (process.argv.includes('--one')) {   // (one game in this process: --one <json of the game>)
  const g = JSON.parse(arg('one'));
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  const [dA, dB] = g.diff.includes(':') ? g.diff.split(':') : [g.diff, g.diff];
  const sides = g.a.split('+').map((f) => ({ faction: f, ally: 0, ai: true, diff: dA })).concat(g.b.split('+').map((f) => ({ faction: f, ally: 1, ai: true, diff: dB })));
  const t0 = Date.now();
  const res = JSON.parse(run(`(() => {
    if (typeof clockFix !== 'undefined') clockFix = 0;   // (path finding's time budget off the wall clock: the same battle on every machine and under any load)
    let s = ${+g.seed}; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const sides = ${JSON.stringify(sides)};
    newWorld(sides[0].faction, ${JSON.stringify(dA)}, ${+g.seed}, 0, false, ${JSON.stringify(g.map)}, sides);
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    const allyOfT = (k) => G.teams[k].ally;
    const first = [[null, null], [null, null]], prev = [[0, 0], [0, 0]];
    const tk = (a, k) => G.teams.filter((t) => t.ally === a).reduce((x, t) => x + t.stats[k], 0);
    const marks = [], N = Math.round(${+g.minutes} * 60 * 30);
    // (Phase 2.16) Samples every 5 s, worked out here the same way on every tree (not by the tree's own fog code): each team's
    // sight (circles of def.sight from its units and structures), ground explored, units aiming at a target out of their team's
    // sight (a unit, or a structure: attacks on remembered bases), units ordered somewhere that have not moved, units by kind.
    const S = { samples: 0, explored: [[], []], blindU: [0, 0], blindB: [0, 0], aimU: [0, 0], aimB: [0, 0], stalled: [0, 0], moving: [0, 0], last: new Map() };
    const sightOfTeam = (a) => { const v = new Uint8Array(NCELLS); for (const e of G.entities) { if (!e.alive || !e.def || G.teams[e.team].ally !== a) continue; const r = (e.def.sight || (e.kind === 'bld' ? 4 : 0)); if (!r) continue; const cx = e.x / CELL, cy = e.y / CELL; for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(MAP - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(MAP - 1, Math.ceil(cx + r)); x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) v[y * MAP + x] = 1; } return v; };
    const sample = () => {
      S.samples++;
      const sv = [sightOfTeam(0), sightOfTeam(1)];
      for (const a of [0, 1]) { let n = 0; for (const t of G.teams) if (t.ally === a) { const f = G.fog[t.id]; for (let c = 0; c < f.length; c++) if (f[c]) n++; break; } S.explored[a].push(Math.round(100 * n / NCELLS)); }
      for (const u of G.entities) {
        if (!u.alive || u.kind !== 'unit' || !G.teams[u.team]) continue;
        const a = G.teams[u.team].ally; if (a !== 0 && a !== 1) continue;
        const tg = u.target;
        if (tg && tg.alive && G.teams[tg.team] && G.teams[tg.team].ally !== a) {
          const seen = tg.kind === 'bld' ? (() => { for (let y = tg.cy; y < tg.cy + tg.h; y++) for (let x = tg.cx; x < tg.cx + tg.w; x++) if (sv[a][y * MAP + x]) return true; return false; })() : !!sv[a][Math.max(0, Math.min(MAP - 1, (tg.y / CELL) | 0)) * MAP + Math.max(0, Math.min(MAP - 1, (tg.x / CELL) | 0))];
          if (tg.kind === 'bld') { S.aimB[a]++; if (!seen) S.blindB[a]++; } else { S.aimU[a]++; if (!seen) S.blindU[a]++; }
        }
        const p = S.last.get(u.id);
        if (u.dest && !u.def.fly) { S.moving[a]++; if (p && Math.hypot(u.x - p[0], u.y - p[1]) < 3) S.stalled[a]++; }
        S.last.set(u.id, [u.x, u.y]);
      }
    };
    for (let i = 1; i <= N && !G.over; i++) {
      update(1 / 30);
      if (i % 30 === 0) for (const a of [0, 1]) { if (first[a][0] === null && tk(a, 'killed') > prev[a][0]) first[a][0] = Math.round(G.t); if (first[a][1] === null && tk(a, 'bldKilled') > prev[a][1]) first[a][1] = Math.round(G.t); }
      if (i % 150 === 0) sample();
      if (i % (5 * 60 * 30) === 0) marks.push({ m: Math.round(G.t / 60), s: G.teams.map((t) => Object.assign({ ally: t.ally }, t.stats)) });
    }
    return JSON.stringify({ t: Math.round(G.t), over: G.over ? { winner: G.over.winner } : null, end: G.teams.map((t) => Object.assign({ ally: t.ally, faction: t.faction, diff: t.diffKey || null }, t.stats)), first, marks, study: { samples: S.samples, explored: S.explored.map((v) => v.filter((x, k) => k % 12 === 11)), blindU: S.blindU, blindB: S.blindB, aimU: S.aimU, aimB: S.aimB, stalled: S.stalled, moving: S.moving },
      byKind: G.teams.map((t) => { const k = {}; for (const e of G.entities) if (e.alive && e.kind === 'unit' && e.team === t.id) { const c = e.def.fly ? 'air' : e.def.naval ? 'naval' : e.cls || 'other'; k[c] = (k[c] || 0) + 1; } return k; }),
      alive: G.teams.map((t) => ({ units: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team === t.id).length, structures: G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === t.id).length })) });
  })()`));
  const tree = (() => { try { return cp.execSync('git -C ' + JSON.stringify(root) + ' rev-parse --short HEAD').toString().trim(); } catch (_) { return '?'; } })();
  console.log(JSON.stringify(Object.assign({ key: keyOf(g), tree }, g, { wallS: Math.round((Date.now() - t0) / 1000) }, res)));
  process.exit(0);
}

const PRESET = arg('preset', 'full');
const smoke = PRESET === 'smoke';
const layouts = arg('layouts', '1v1,2v2,3v3').split(','), diffs = arg('diffs', smoke ? 'hard:normal' : 'normal,hard,easy,hard:normal').split(',');
const seeds = arg('seeds', smoke ? '11' : '11,23,37').split(',').map(Number);
const mapsBy = { '1v1': arg('maps1', smoke ? 'bridge' : 'bridge,river,village').split(','), '2v2': arg('maps2', smoke ? 'twinlakes' : 'twinlakes,city').split(','), '3v3': arg('maps3', 'lakes,berlin').split(',') };
const MIN = +arg('minutes', smoke ? 3 : 30), JOBS = +arg('jobs', 3), OUT = path.resolve(arg('out', 'fog-ai-study2.jsonl'));
let games = [];
for (const L of layouts) for (const map of mapsBy[L]) for (const seed of seeds) for (const diff of diffs) for (const [a, b] of LINEUPS[L]) {
  for (const [x, y] of [[a, b], [b, a]]) games.push({ layout: L, map, seed, a: x, b: y, diff: diff.includes(':') && x !== a ? diff.split(':').reverse().join(':') : diff, minutes: MIN });
}
if (smoke) games = games.filter((g, i, all) => all.findIndex((h) => h.layout === g.layout) === i).slice(0, 3);   // (one game per layout)
const done = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).key) : []);
const todo = games.filter((g) => !done.has(keyOf(g)));
console.log(`${games.length} games, ${todo.length} to play, ${JOBS} at a time, up to ${MIN} min each, on ${root}`);
let next = 0, running = 0;
const start = () => {
  while (running < JOBS && next < todo.length) {
    const g = todo[next++]; running++;
    const c = cp.spawn(process.execPath, [__filename, root, '--one', JSON.stringify(g)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let o = ''; c.stdout.on('data', (d) => { o += d; });
    c.on('close', (code) => {
      running--;
      const line = o.split('\n').filter((l) => l.startsWith('{')).pop();
      if (code === 0 && line) { fs.appendFileSync(OUT, line + '\n'); const j = JSON.parse(line); console.log(`${j.key}: ${j.over ? 'won by team ' + j.over.winner : 'no winner'} at ${Math.round(j.t / 60)} min (${j.wallS} s)`); }
      else console.log(`${keyOf(g)}: FAILED (exit ${code})`);
      if (next >= todo.length && !running) console.log('done'); else start();
    });
  }
};
start();
