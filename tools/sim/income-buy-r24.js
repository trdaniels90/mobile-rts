// Round 24 (PRIVATE): what a side gives up to stack income. Headless, SIMULATED (computer v computer, Hard), Copper Bluffs from a
// fresh start with equal starting cash: both sides buy everything through normal production. Not human PvP.
//   node tools/sim/income-buy-r24.js <repo> [minutes=25] [seeds=1,2] [part=0/1] [outDir]
// The tested side (slot 0) is given a build target of 1, 3 or 6 income sources (A.econ.incMax for it alone, with incRich lowered to
// $1,500 so it pursues the target once its first two defences stand); the other side keeps a target of 1. Factions: Rebels v
// Soviets, Allies v Rebels, Soviets v Allies (tested side first); both starts (RESEARCH_TEST.pstart 0 and 1).
// Recorded for the tested side: what it spent on income (structures, and Operators for the Soviets), its income from them, the
// cash tied up (spend not yet earned back, at its peak) and when it was paid back; the window to punish it (from the first income
// spend to payback): enemy launches in that window, the first hit on an income source and sources lost; and how the money went
// after payback: army against defences (replacements included). For both sides: army and defence spending, deep crossings (80% of
// the way to the enemy start), far-bank crossings, key structures lost and the result.
const vm = require('vm'), fs = require('fs');
const [root, minArg = '25', seedArg = '1,2', part = '0/1', outDir = ''] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const [pi, pn] = part.split('/').map(Number);
const MIN = +minArg;
const seedRand = (s) => `(() => { let t = ${s >>> 0}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;
const pairs = [['rebels', 'soviets'], ['allies', 'rebels'], ['soviets', 'allies']];
const jobs = [];
for (const seed of seedArg.split(',').map(Number)) for (const [a, b] of pairs) for (const ps of [0, 1]) for (const n of [1, 3, 6]) jobs.push({ seed, a, b, ps, n });
jobs.forEach((j, ji) => {
  if (ji % pn !== pi) return;
  if (outDir && fs.existsSync(`${outDir}/buy-${j.seed}-${j.a}-${j.b}-s${j.ps}-n${j.n}.json`)) return;   // (done already: a restarted batch picks up)
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  const t0 = Date.now();
  run(`RESEARCH_TEST.pstart = ${j.ps};
    ${seedRand(7000 + j.seed * 331 + j.a.length * 17 + j.ps * 3)}
    newWorld('${j.a}', 'hard', ${200 + j.seed}, 0, false, 'bluffs', [{ faction: '${j.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${j.b}', ally: 1, ai: true, diff: 'hard' }]); G.me = 0;
    for (const t of G.teams) { t.isAI = true; t.diffKey = 'hard'; }
    G.teams[1].credits = G.teams[0].credits;
    var TGT = [${j.n}, 1];
    { const f = aiOf, cache = new Map(); aiOf = function (team) { const A = f(team); if (!team || team.id === undefined || !A.econ) return A;
        const k = team.id + ':' + (A.econ === undefined ? '' : A.econ.refineries) + ':' + A.armyWorth; let B = cache.get(k);
        if (!B || B.base !== A) { B = Object.assign({}, A, { econ: Object.assign({}, A.econ, { incMax: TGT[team.id], incRich: team.id === 0 ? 1500 : A.econ.incRich }) }); B.base = A; cache.set(k, B); }
        return B; }; }
    var INC = { rebels: 'tradedepot', allies: 'supplypad', soviets: 'sigbureau' };
    var START = G.teams.map((t) => ({ x: (t.start.cx + 0.5) * CELL, y: (t.start.cy + 0.5) * CELL }));
    var BM = { x: (G.bridges[0].a.x + G.bridges[0].b.x) / 2 };
    var proj = (u, s) => { const a = START[s], b = START[1 - s], dx = b.x - a.x, dy = b.y - a.y; return ((u.x - a.x) * dx + (u.y - a.y) * dy) / (dx * dx + dy * dy); };
    var KEY = new Set(['cy', 'factory', 'barracks', 'refinery']);
    var W = G.teams.map(() => ({ incSpend: 0, army: 0, def: 0, other: 0, armyAfter: 0, defAfter: 0, deep: 0, far: 0, seen: new Set(), seenD: new Set(), seenF: new Set(), lostKey: [], alive: new Map(), launches: [], incLost: [], firstHit: null, peak: 0, payback: null, firstSpend: null, built: 0 }));
    var ids0 = new Set(G.entities.map((e) => e.id));
    for (const e of G.entities) if (e.alive && W[e.team]) W[e.team].alive.set(e.id, e);
    var incomeOf = (t) => { const s = t.stats.income; return s ? s.supply + s.signals + s.trade : 0; };
    { const L = aiLaunch; aiLaunch = function (team) { const w = team.waves || 0; const r = L.apply(this, arguments); if ((team.waves || 0) > w) W[team.id].launches.push(Math.round(G.t)); return r; }; }
    var watch = () => {
      for (const e of G.entities) {
        if (!e.alive || !W[e.team]) continue; const w = W[e.team];
        if (!w.alive.has(e.id)) w.alive.set(e.id, e);
        if (!ids0.has(e.id) && !w.seen.has(e.id) && (e.kind === 'unit' || e.buildT >= 1)) {
          w.seen.add(e.id); const c = e.def.cost || 0, paid = w.payback !== null, t = G.teams[e.team];
          if (e.type === INC[t.faction] || e.type === 'sigop') { w.incSpend += c; w.built += e.type === 'sigop' ? 0 : 1; if (w.firstSpend === null) w.firstSpend = Math.round(G.t); }
          else if (e.kind === 'bld') { if (e.def.defense || e.def.antiAir) { w.def += c; if (paid) w.defAfter += c; } else w.other += c; }
          else if (!e.gen && !e.flight && !e.def.harvester && e.type !== 'mcv') { w.army += c; if (paid) w.armyAfter += c; }
        }
        if (e.kind === 'bld' && e.type === INC[G.teams[e.team].faction] && w.firstHit === null && e.hp < e.maxHp - 1) w.firstHit = Math.round(G.t);
        if (e.kind === 'unit' && !e.def.harvester && e.def.cost && !isAirborne(e)) {
          if (!w.seenD.has(e.id) && proj(e, e.team) > 0.8) { w.seenD.add(e.id); w.deep++; }
          if (!w.seenF.has(e.id) && Math.sign(e.x - BM.x) === -Math.sign(START[e.team].x - BM.x) && Math.abs(e.x - BM.x) > 6 * CELL) { w.seenF.add(e.id); w.far++; }
        }
      }
      for (const w of W) for (const [id, e] of w.alive) if (!e.alive) { w.alive.delete(id);
        if (e.kind === 'bld') { if (KEY.has(e.type)) w.lostKey.push([e.type, Math.round(G.t)]); if (e.type === INC[G.teams[e.team].faction]) w.incLost.push(Math.round(G.t)); } }
      for (const t of G.teams) { const w = W[t.id], out = w.incSpend - incomeOf(t); if (out > w.peak) w.peak = out;
        if (out > 0) w.payback = null; else if (w.payback === null && w.incSpend > 0) w.payback = Math.round(G.t);   // (even on everything spent so far: the last time it got there)
        if (!w.hist || G.t - w.hist[w.hist.length - 1][0] >= 5) (w.hist || (w.hist = [])).push([G.t, w.army, w.def]); }
    };
    0`);
  for (let i = 0; i < 30 * 60 * MIN && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 15 === 0) run('watch()'); }
  run('watch()');
  const R = JSON.parse(run(`JSON.stringify({ t: Math.round(G.t), over: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.id) : null, sides: G.teams.map((t) => { const w = W[t.id], foe = W[1 - t.id];
    const win = w.firstSpend === null ? null : [w.firstSpend, w.payback === null ? Math.round(G.t) : w.payback];
    const at = w.payback === null ? null : (w.hist || []).filter((h) => h[0] <= w.payback).slice(-1)[0] || [0, 0, 0];
    w.armyAfter = at ? w.army - at[1] : 0; w.defAfter = at ? w.def - at[2] : 0;
    return { f: t.faction, target: TGT[t.id], built: w.built, maxStanding: null, incSpend: w.incSpend, income: Math.round(incomeOf(t)), peakTied: Math.round(w.peak), firstSpend: w.firstSpend, payback: w.payback,
      foeLaunchesInWindow: win ? foe.launches.filter((x) => x >= win[0] && x <= win[1]).length : 0, firstHit: w.firstHit, incLost: w.incLost, army: w.army, def: w.def, armyAfter: w.armyAfter, defAfter: w.defAfter,
      launches: w.launches.length, deep: w.deep, far: w.far, lostKey: w.lostKey.map((k) => k[0]), credits: Math.round(t.credits), standing: buildingsOf(t.id).filter((b) => b.type === INC[t.faction]).length }; }) })`));
  const row = { ...j, ...R, secs: Math.round((Date.now() - t0) / 1000) };
  console.log(JSON.stringify(row));
  if (outDir) fs.writeFileSync(`${outDir}/buy-${j.seed}-${j.a}-${j.b}-s${j.ps}-n${j.n}.json`, JSON.stringify(row));
});
