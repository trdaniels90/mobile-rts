// The raider's Outposts across the sea (Twin Isles): a computer 1 v 1 where side 0 plays the raider (aiIsleRun). It should order
// a Mobile Outpost, carry it over in a Transport with a few escorts, set it up on the enemy's island and build a refinery
// beside it; side 1 (a turtle) must never try. Prints each step of the run as it happens. Headless.
// node tools/sim/isle-outpost.js <repo> [minutes, default 30] [difficulty, default hard] [seed]
const vm = require('vm');
const [root, mins = '30', diff = 'hard', seed = '7'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
run(`newWorld('allies', '${diff}', ${+seed}, 0, false, 'isles', [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }]); G.me = -1;
  G.teams[0].style = 'raider'; G.teams[1].style = 'turtle'; 0`);
const r = JSON.parse(run(`(() => {
  const land = aiLandmass(), homeOf = (t) => land[idx(t.start.cx, t.start.cy)], steps = [];
  let last = '-', other = null, refinery = null, tried1 = false, escorts = 0;
  for (let i = 0; i < ${+mins} * 60 * 10 && !(other && refinery); i++) {
    update(1 / 10);
    const P = G.teams[0].naval, R = P && P.run, st = R ? R.st : '-';
    if (st !== last) { steps.push(Math.round(G.t) + 's ' + st + (R && R.ship ? ' (cargo ' + (R.ship.cargo || []).length + ')' : '')); last = st; }
    if (R && R.st === 'drop') escorts = Math.max(escorts, unitsOf(0).filter((u) => u.isleDone && u.type !== 'fob').length);
    if (G.teams[1].naval && G.teams[1].naval.run) tried1 = true;
    const outs = buildingsOf(0).filter((b) => b.type === 'outpost' && land[idx(b.cx, b.cy)] !== homeOf(G.teams[0]));
    if (outs.length && !other) { other = outs[0]; steps.push(Math.round(G.t) + 's Outpost up on the other island at ' + other.cx + ',' + other.cy); }
    if (other && !refinery && aiOutpostRefineries(G.teams[0], other) > 0) { refinery = true; steps.push(Math.round(G.t) + 's refinery beside it'); }
  }
  return JSON.stringify({ t: Math.round(G.t), steps, outpostThere: !!other, refineryThere: !!refinery, escortsLanded: escorts, turtleTried: tried1 });
})()`));
console.log(r.steps.join('\n'));
console.log(JSON.stringify({ t: r.t, outpostThere: r.outpostThere, refineryThere: r.refineryThere, escortsLanded: r.escortsLanded, turtleTried: r.turtleTried }));
console.log(r.outpostThere && r.refineryThere && !r.turtleTried ? 'PASS' : 'FAIL');
