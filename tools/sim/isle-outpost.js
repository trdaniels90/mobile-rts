// The raider's Outposts across the sea (Twin Isles): a computer 1 v 1 where side 0 plays the raider (aiIsleRun). It should order
// a Mobile Outpost, carry it over in a Transport with a few escorts, set it up on the enemy's island and build a refinery
// beside it; side 1 (a turtle) must never try. Prints each step of the run as it happens. Headless.
// The party gathers on the beach and boards together; with 'ambush', enemy tanks turn up at the beach as they climb in: those
// aboard must come back out, and the Transport must not sail while the enemy is there.
// node tools/sim/isle-outpost.js <repo> [minutes, default 30] [difficulty, default hard] [seed] [ambush]
const vm = require('vm');
const [root, mins = '30', diff = 'hard', seed = '7', ambush = ''] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
run(`newWorld('allies', '${diff}', ${+seed}, 0, false, 'isles', [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }]); G.me = -1;
  G.teams[0].style = 'raider'; G.teams[1].style = 'turtle'; 0`);
const r = JSON.parse(run(`(() => {
  const land = aiLandmass(), homeOf = (t) => land[idx(t.start.cx, t.start.cy)], steps = [];
  let last = '-', other = null, refinery = null, tried1 = false, escorts = 0, gathered = 0, amb = null;
  for (let i = 0; i < ${+mins} * 60 * 10 && !(other && refinery); i++) {
    update(1 / 10);
    const P = G.teams[0].naval, R = P && P.run, st = R ? R.st : '-';
    if (st !== last) { steps.push(Math.round(G.t) + 's ' + st + (R && R.ship ? ' (cargo ' + (R.ship.cargo || []).length + ')' : '')); last = st; }
    if (R && R.st === 'drop') escorts = Math.max(escorts, unitsOf(0).filter((u) => u.isleDone && u.type !== 'fob').length);
    if (R && R.st === 'board' && R.ship && R.gx && !(R.ship.cargo || []).length) gathered = Math.max(gathered, (R.crewList || []).filter((u) => Math.hypot(u.x - R.gx, u.y - R.gy) < CELL * ISLE_GATHER_R).length);
    if (${!!ambush} && !amb && R && R.st === 'board' && R.ship && (R.ship.cargo || []).length >= 2) {
      amb = { t: G.t, cargo: R.ship.cargo.length, foes: [], out: null, sailedWithFoes: false };
      for (let k = 0; k < 3; k++) { const c = nearestFreeCell(cellOfPos(R.gx + CELL * (4 + k), R.gy + CELL * 4), 6), q = cellCenter(c); const e = addUnit('htank', G.teams[1], q.x, q.y); setGuard(e, q.x, q.y); amb.foes.push(e); }
      steps.push(Math.round(G.t) + 's ambush at the beach (cargo ' + amb.cargo + ')');
    }
    if (amb && amb.out === null && R && R.ship && !(R.ship.cargo || []).length) { amb.out = Math.round(G.t - amb.t); steps.push(Math.round(G.t) + 's all back out to fight'); }
    if (amb && R && R.st === 'sail' && amb.foes.some((e) => e.alive && R.ship && Math.hypot(e.x - R.ship.x, e.y - R.ship.y) < CELL * ISLE_THREAT)) amb.sailedWithFoes = true;
    if (G.teams[1].naval && G.teams[1].naval.run) tried1 = true;
    const outs = buildingsOf(0).filter((b) => b.type === 'outpost' && land[idx(b.cx, b.cy)] !== homeOf(G.teams[0]));
    if (outs.length && !other) { other = outs[0]; steps.push(Math.round(G.t) + 's Outpost up on the other island at ' + other.cx + ',' + other.cy); }
    if (other && !refinery && aiOutpostRefineries(G.teams[0], other) > 0) { refinery = true; steps.push(Math.round(G.t) + 's refinery beside it'); }
  }
  return JSON.stringify({ t: Math.round(G.t), steps, outpostThere: !!other, refineryThere: !!refinery, escortsLanded: escorts, gathered, turtleTried: tried1, ambush: amb && { cargo: amb.cargo, outAfter: amb.out, foesLeft: amb.foes.filter((e) => e.alive).length, sailedWithFoes: amb.sailedWithFoes } });
})()`));
console.log(r.steps.join('\n'));
console.log(JSON.stringify({ t: r.t, outpostThere: r.outpostThere, refineryThere: r.refineryThere, escortsLanded: r.escortsLanded, gathered: r.gathered, turtleTried: r.turtleTried, ambush: r.ambush }));
const ambOk = !ambush || (r.ambush && r.ambush.outAfter !== null && r.ambush.outAfter < 10 && !r.ambush.sailedWithFoes);
console.log(r.outpostThere && r.refineryThere && !r.turtleTried && r.gathered >= 4 && ambOk ? 'PASS' : 'FAIL');
