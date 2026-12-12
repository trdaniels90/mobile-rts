// Round 23 (PRIVATE): why the computer banks money late in long battles. Diagnosis only: nothing in the AI is changed. Headless,
// SIMULATED (computer v computer, Hard).
//   node tools/sim/ai-spend-r23.js <repo> [minutes=30] [map=] [logfile]
// 1. Every structure decision (aiNextStructure, both queues) logs the side's income structures live, queued (being built) and
//    ready to place, and what it picked; the tick a finished one is placed logs them too (placeStructure). Checked: the count,
//    with the pick, never goes over A.econ.incMax (Hard 3). The full log is written as JSON lines to [logfile].
// 2. Every 30 s, for each side with over $10,000: what held its spending back: the army cap (units or worth), "saving" (starved,
//    an Outpost first), queues full (A.queue per queue), nothing left to build (aiNextStructure null), research; and whether
//    units were being produced but held at home (team.waiting against the planner's hold, the attack timer).
const vm = require('vm'), fs = require('fs');
const [root, minArg = '30', mapArg = '', logFile = ''] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const MIN = +minArg;
const pairs = [['rebels', 'allies'], ['soviets', 'rebels'], ['allies', 'soviets']];
const out = logFile ? fs.createWriteStream(logFile) : null;
let fails = 0;
for (const [a, b] of pairs) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('${a}', 'hard', 21, 0, false, ${mapArg ? `'${mapArg}'` : 'undefined'}, [{ faction: '${a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${b}', ally: 1, ai: true, diff: 'hard' }]); G.me = 0;
    for (const t of G.teams) { t.isAI = true; t.diffKey = 'hard'; }
    var INC = { rebels: 'tradedepot', allies: 'supplypad', soviets: 'sigbureau' };
    var DLOG = [], SAMPLES = [], OVER = [], deciding = null;
    var incState = (team) => { const t = INC[team.faction], q = team.queues.structure;
      return { live: buildingsOf(team.id).filter((x) => x.type === t).length, queued: q && q.type === t && !q.ready ? 1 : 0, ready: q && q.type === t && q.ready ? 1 : 0 }; };
    { const f = aiNextStructure; aiNextStructure = function (team, c, slot) { const r = f.apply(this, arguments), s = incState(team), max = aiOf(team).econ.incMax;
        const tot = s.live + s.queued + s.ready + (r === INC[team.faction] ? 1 : 0);
        const e = { t: Math.round(G.t * 10) / 10, side: team.id, f: team.faction, ev: 'decide', slot, pick: r, ...s, cr: Math.round(team.credits) };
        DLOG.push(e); if (tot > max) OVER.push(e); return r; }; }
    { const f = placeStructure; placeStructure = function (team, type) { const r = f.apply(this, arguments);
        if (r && team.isAI && type === INC[team.faction]) { const s = incState(team); const e = { t: Math.round(G.t * 10) / 10, side: team.id, f: team.faction, ev: 'placed', type, ...s, cr: Math.round(team.credits) }; DLOG.push(e); if (s.live + s.queued + s.ready > aiOf(team).econ.incMax) OVER.push(e); }
        return r; }; }
    var lastId = {}, sample = () => { for (const team of G.teams) {
      const A = aiOf(team), army = G.entities.filter((e) => e.alive && e.team === team.id && e.kind === 'unit' && !e.def.harvester), worth = army.reduce((s, e) => s + e.def.cost, 0);
      const maxId = Math.max(0, ...unitsOf(team.id).map((u) => u.id)), made = unitsOf(team.id).filter((u) => u.id > (lastId[team.id] || 0) && !u.def.harvester).length; lastId[team.id] = maxId;
      const c = aiCount(team);
      const free = !team.queues.structure, next = free ? aiNextStructure(team, c, 'structure') : 'busy:' + team.queues.structure.type;
      const cap = A.armyUnits || 100, capW = A.armyWorth || 28000;
      SAMPLES.push({ t: Math.round(G.t), side: team.id, f: team.faction, cr: Math.round(team.credits), units: army.length, cap, worth, capW,
        cappedN: army.length > cap, cappedW: worth > capW, inf: team.queues.infantry.length, veh: team.queues.vehicle.length, qmax: A.queue,
        heli: team.queues.heli.length, jet: team.queues.jet.length, next, made, waiting: team.waiting || 0, holdN: Math.round(cap * A.hold), attackIn: team.attackAt === undefined ? null : Math.round(team.attackAt - G.t),
        waves: team.waves || 0, research: Object.keys(team.research || {}).length, starved: aiStarved(team), defending: !!team.defending,
        bld: buildingsOf(team.id).length, inc: incState(team), barracks: c.barracks || 0, factory: c.factory || 0 });
    } };
    0`);
  for (let s = 0; s < MIN * 60; s += 30) {
    run(`for (let i = 0; i < 30 * 30 && !G.over; i++) update(1 / 30); sample(); 0`);
    if (run('G.over')) break;
  }
  const R = JSON.parse(run(`JSON.stringify({ over: !!G.over, t: Math.round(G.t), winner: G.over ? G.winner : null, dlog: DLOG.length, overN: OVER.length, overs: OVER.slice(0, 5), samples: SAMPLES, placed: DLOG.filter((e) => e.ev === 'placed') })`));
  if (out) { for (const e of JSON.parse(run('JSON.stringify(DLOG)'))) out.write(JSON.stringify({ pair: a + '-' + b, ...e }) + '\n'); for (const e of R.samples) out.write(JSON.stringify({ pair: a + '-' + b, ev: 'sample', ...e }) + '\n'); }
  console.log(`\n${a} v ${b}: ${R.t} s${R.over ? ' (over)' : ''}; ${R.dlog} structure decisions logged; over incMax: ${R.overN}`);
  for (const e of R.placed) console.log(`  placed ${e.type} at ${e.t} s: live ${e.live}, queued ${e.queued}, ready ${e.ready}, $${e.cr}`);
  if (R.overN) { fails++; console.log('  OVER: ' + JSON.stringify(R.overs)); }
  // Rich samples: the blockers.
  const rich = R.samples.filter((x) => x.cr > 10000);
  console.log(`  samples with over $10,000: ${rich.length} of ${R.samples.length}`);
  for (const x of rich.filter((_, i) => i % 3 === 0)) {
    const why = [];
    if (x.cappedN) why.push(`army cap by count ${x.units}/${x.cap}`);
    if (x.cappedW) why.push(`army cap by worth $${x.worth}/$${x.capW}`);
    if (x.inf >= x.qmax && x.veh >= x.qmax) why.push('both queues full');
    if (x.starved) why.push('starved');
    if (x.next === null) why.push('no structure wanted');
    console.log(`  ${Math.floor(x.t / 60)}:${String(x.t % 60).padStart(2, '0')} side ${x.side} ${x.f}: $${x.cr}, army ${x.units} units $${x.worth}, queues inf ${x.inf} veh ${x.veh} (max ${x.qmax}), made ${x.made} in 30 s, at home ${x.waiting} (hold ${x.holdN}), attack in ${x.attackIn} s, waves ${x.waves}, next build ${x.next}, inc ${x.inc.live}+${x.inc.queued}+${x.inc.ready} | ${why.join('; ') || 'no cap hit'}`);
  }
}
if (out) out.end();
console.log(fails ? `FAIL (${fails} pairings went over incMax)` : 'PASS (never over incMax)');
process.exitCode = fails ? 1 : 0;
