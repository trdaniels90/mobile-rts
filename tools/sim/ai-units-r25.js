// Round 25 (PRIVATE): Hard's unit-count cap, 100 (current) against 120 (TEST ONLY, never in data.js), with the Round 25 candidate's
// army worth of $45,000 for Hard (data.js). Headless, SIMULATED (computer v computer, both sides Hard with the same count cap).
// The count cap changed for production only: wave timing (the planner's hold, full and keep, measured against the army cap in
// aiLaunch) is held at 100 for both, as are income rates and the 1/2/3 income policy. Matched starts (same map seed and random stream).
//   node tools/sim/ai-units-r25.js <repo> [minutes=25] [maps=bluffs,village] [seeds=1,2,3] [part=0/1] [outDir] [saveDir]
// Per side as ai-cap-r24.js, plus units per launch; per battle the simulation's own cost late in the battle (ms per update over the
// last 5 minutes, wall clock, this machine) and the units on the map. [saveDir]: the battle frozen at 24:00 (SaveGame.freeze) for a
// rendered frame-time check (frame-late-r25.js).
const vm = require('vm'), fs = require('fs');
const [root, minArg = '25', mapArg = 'bluffs,village', seedArg = '1,2,3', part = '0/1', outDir = '', saveDir = ''] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const [pi, pn] = part.split('/').map(Number);
const MIN = +minArg;
const seedRand = (s) => `(() => { let t = ${s >>> 0}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;
const pairs = [['soviets', 'rebels'], ['rebels', 'allies'], ['allies', 'soviets']];
const jobs = [];
for (const map of mapArg.split(',')) for (const seed of seedArg.split(',').map(Number)) for (const [a, b] of pairs) for (const cap of [100, 120]) jobs.push({ map, seed, a, b, cap });
jobs.forEach((j, ji) => {
  if (ji % pn !== pi) return;
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  const t0 = Date.now();
  run(`DIFFICULTY.hard.ai.armyUnits = ${j.cap};
    ${seedRand(5000 + j.seed * 977 + j.a.length * 13)}
    newWorld('${j.a}', 'hard', ${100 + j.seed}, 0, false, '${j.map}', [{ faction: '${j.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${j.b}', ally: 1, ai: true, diff: 'hard' }]); G.me = 0;
    for (const t of G.teams) { t.isAI = true; t.diffKey = 'hard'; }
    var S = G.teams.map(() => ({ cr: [], capW: 0, capN: 0, n: 0, wait: [], launches: [], low: 0, stall: 0, deep: 0, far: 0, seen: new Set(), seenFar: new Set(), lostKey: [], alive: new Map() }));
    var START = G.teams.map((t) => ({ x: (t.start.cx + 0.5) * CELL, y: (t.start.cy + 0.5) * CELL }));
    var BM = G.bridges && G.bridges.length && '${j.map}' === 'bluffs' ? { x: (G.bridges[0].a.x + G.bridges[0].b.x) / 2 } : null;
    var proj = (u, s) => { const a = START[s], b = START[1 - s], dx = b.x - a.x, dy = b.y - a.y; return ((u.x - a.x) * dx + (u.y - a.y) * dy) / (dx * dx + dy * dy); };
    var KEY = new Set(['cy', 'factory', 'barracks', 'refinery']);
    for (const e of G.entities) if (e.alive && S[e.team]) S[e.team].alive.set(e.id, e);
    { const L = aiLaunch; aiLaunch = function (team, ready) { const w = team.waves || 0, A = aiOf(team), keepU = A.armyUnits; A.armyUnits = Math.round(100 * (A.armyMul || 1)); let r; try { r = L.apply(this, arguments); } finally { A.armyUnits = keepU; } if ((team.waves || 0) > w) S[team.id].launches.push([Math.round(G.t), team.lastSent || 0]); return r; };
    }
    { const f = aiSend; aiSend = function (team, units) { if (units && units.length) team.lastSent = Math.max(team.lastSent && team.lastSentT === G.t ? team.lastSent : 0, units.length); team.lastSentT = G.t; return f.apply(this, arguments); }; }
    { const f = aiPincerStart; aiPincerStart = function (team, units) { team.lastSent = units.length; team.lastSentT = G.t; return f.apply(this, arguments); }; }
    { const f = aiApproachStart; aiApproachStart = function (team, units) { team.lastSent = units.length; team.lastSentT = G.t; return f.apply(this, arguments); }; }
    var tick = (dt) => { for (const t of G.teams) { const s = S[t.id]; if (t.low) { s.low += dt; if (t.credits < 500) s.stall += dt; } } };
    var sample = () => { for (const t of G.teams) { const s = S[t.id], A = aiOf(t), army = G.entities.filter((e) => e.alive && e.team === t.id && e.kind === 'unit' && !e.def.harvester);
        const worth = army.reduce((a, e) => a + e.def.cost, 0); s.n++; if (worth > (A.armyWorth || 28000)) s.capW++; if (army.length > (A.armyUnits || 100)) s.capN++;
        s.wait.push(t.waiting || 0); if (G.t >= 600) s.cr.push(Math.round(t.credits)); } };
    var watch = () => { for (const e of G.entities) { if (!e.alive || !S[e.team]) continue; const s = S[e.team]; if (!s.alive.has(e.id)) s.alive.set(e.id, e);
        if (e.kind === 'unit' && !e.def.harvester && e.def.cost && !isAirborne(e)) {
          if (!s.seen.has(e.id) && proj(e, e.team) > 0.8) { s.seen.add(e.id); s.deep++; }
          if (BM && !s.seenFar.has(e.id) && Math.sign(e.x - BM.x) === -Math.sign(START[e.team].x - BM.x) && Math.abs(e.x - BM.x) > 6 * CELL) { s.seenFar.add(e.id); s.far++; } } }
      for (const s of S) for (const [id, e] of s.alive) if (!e.alive) { s.alive.delete(id); if (e.kind === 'bld' && KEY.has(e.type)) s.lostKey.push([e.type, Math.round(G.t)]); } };
    0`);
  let lateMs = 0, lateN = 0, units = 0, saved = false; const upd = ctx.get('update');
  for (let i = 0; i < 30 * 60 * MIN && !run('!!G.over'); i++) { const late = i >= 30 * 60 * (MIN - 5); const h0 = late ? process.hrtime.bigint() : 0n; upd(1 / 30); if (late) { lateMs += Number(process.hrtime.bigint() - h0) / 1e6; lateN++; }
    if (saveDir && !saved && i === 30 * 60 * (MIN - 1)) { saved = true; fs.writeFileSync(`${saveDir}/late-${j.map}-${j.seed}-${j.a}-${j.b}-${j.cap}.json`, run(`JSON.stringify({ map: G.mapId, t: G.t, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, state: SaveGame.freeze(G) })`)); } run('tick(1 / 30)'); if (i % 15 === 0) run('watch()'); if (i % 450 === 0) run('sample()'); }
  run('watch()');
  units = +run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`);
  const R = JSON.parse(run(`JSON.stringify({ t: Math.round(G.t), unitsEnd: ${units}, msPerUpdate: ${lateN ? Math.round(lateMs / lateN * 100) / 100 : null}, over: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.id) : null, sides: G.teams.map((t) => { const s = S[t.id];
    const med = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    const gaps = s.launches.slice(1).map((l, i) => l[0] - s.launches[i][0]);
    return { f: t.faction, crMean: s.cr.length ? Math.round(s.cr.reduce((a, b) => a + b, 0) / s.cr.length) : 0, crEnd: Math.round(t.credits), capW: Math.round(100 * s.capW / Math.max(1, s.n)), capN: Math.round(100 * s.capN / Math.max(1, s.n)),
      waitMed: med(s.wait), launches: s.launches.length, committed: s.launches.reduce((a, l) => a + l[1], 0), perLaunch: s.launches.length ? Math.round(s.launches.reduce((a, l) => a + l[1], 0) / s.launches.length) : 0, gapMed: med(gaps), deep: s.deep, far: s.far, lostKey: s.lostKey.map((k) => k[0]), low: Math.round(s.low), stall: Math.round(s.stall) }; }) })`));
  const row = { ...j, ...R, secs: Math.round((Date.now() - t0) / 1000) };
  console.log(JSON.stringify(row));
  if (outDir) fs.writeFileSync(`${outDir}/units-${j.map}-${j.seed}-${j.a}-${j.b}-${j.cap}.json`, JSON.stringify(row));
});
