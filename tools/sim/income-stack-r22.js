// Round 22 (owner, 2026-12-12, single player and online): no limit on income sources, no overall ceiling. Headless, SCRIPTED (no
// computer player; buildings placed finished by the test), plus a SIMULATED check that the computer adds sources when rich.
// node tools/sim/income-stack-r22.js <repo> [ai]
//  1 Rebels: two Trade Depots pay $250 every 25 s each ($1,200 a minute together); a third can be queued (no 'limit').
//  2 Allies: two Supply Drop Pads, each with its own plane: $500 each every 50 s plus the flight.
//  3 Soviets: Signals Operators are capped at 4 for each finished Signals Bureau (queued counted): one Bureau 4, two Bureaus 8;
//    eight set up earn 8 x $150 a minute; a Bureau lost idles the extra four (earnings back to 4 x $150), and the plate says so.
//  4 Save and continue with two depots and eight Operators: the same payments as uninterrupted.
//  ai: Hard computer battles (SIMULATED), 20 min: how many income sources each side builds (Easy 1, Normal 2, Hard 3 at most).
const vm = require('vm');
const root = process.argv[2], mode = process.argv[3] || '';
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
function world(fac, seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('${fac}', 'normal', ${seed || 7}, 0, false, undefined, [{ faction: '${fac}', ally: 0, ai: false }, { faction: '${fac === 'soviets' ? 'allies' : 'soviets'}', ally: 1, ai: false }]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var R = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  var free = (w, h, from) => { for (let d = from || 4; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let j = -1; j <= h && ok; j++) for (let k = -1; k <= w && ok; k++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } };
  var put = (type, team) => { const d = BUILD_DEFS[type], p = free(d.w, d.h); const b = addBuilding(type, team || R, p[0], p[1]); b.buildT = 1; return b; };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  for (let i = 0; i < 6; i++) put('apower');
  R.credits = 0;
  0`);
  return run;
}
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const inc = (k) => `(R.stats.income ? R.stats.income.${k} : 0)`;

if (mode !== 'ai') {
  { // 1
    const run = world('rebels', 7);
    const r = J(run, `put('ops'); put('depot'); const a = put('tradedepot'), b = put('tradedepot');
      const placeOk = BUILD_DEFS.tradedepot.max === undefined; step(60.1); const at60 = ${inc('trade')};
      return { placeOk, at60, nA: a.inc && a.inc.owner === 0, nB: b.inc && b.inc.owner === 0 };`);
    console.log('rebels', JSON.stringify(r));
    ok(r.placeOk, 'Trade Depot has no per-side limit');
    ok(r.at60 === 1000, `two Trade Depots: $1,000 in the first 60 s (2 x $250 at 25 s and 50 s), got $${r.at60}`);
  }
  { // 2
    const run = world('allies', 7);
    const r = J(run, `put('tech'); put('airfield'); put('supplypad'); put('supplypad'); step(130); return { got: ${inc('supply')}, n: R.stats.income ? R.stats.income.supplyN : 0, lost: R.stats.income ? R.stats.income.supplyLost : 0 };`);
    console.log('allies', JSON.stringify(r));
    ok(r.n >= 4 && r.lost === 0 && r.got === r.n * 500, `two Supply Drop Pads, each with its own plane: ${r.n} crates, $${r.got} in 130 s (one pad gives 2)`);
  }
  { // 3
    const run = world('soviets', 7);
    const r = J(run, `put('tech'); put('barracks'); const b1 = put('sigbureau');
      const cap1 = unitMax(R, 'sigop'); R.credits = 99999;
      const q = []; for (let i = 0; i < 6; i++) q.push(startProduction(R, 'sigop'));
      const b2 = put('sigbureau'); const cap2 = unitMax(R, 'sigop');
      // eight Operators standing by the base (placed, so the test does not wait for training)
      for (const l of Object.values(R.queues)) if (Array.isArray(l)) l.length = 0;
      for (let i = 0; i < 8; i++) addUnit('sigop', R, cy.x + (i - 4) * 14, cy.y + 90);
      step(6); R.credits = 0; const s0 = ${inc('signals')}; step(60); const eight = ${inc('signals')} - s0;
      kill(b2); step(1); const plate = incLabel(b1); const s1 = ${inc('signals')}; step(60); const four = ${inc('signals')} - s1;
      return { cap1, cap2, q, eight, four, plate: plate.main, sub: plate.sub, capAfter: unitMax(R, 'sigop') };`);
    console.log('soviets', JSON.stringify(r));
    ok(r.cap1 === 4 && r.cap2 === 8, `Operators: cap 4 with one Bureau, 8 with two (${r.cap1}, ${r.cap2})`);
    ok(r.q.slice(0, 4).every((x) => x === null) && r.q[4] === 'limit', `one Bureau: the 5th Operator in the queue is refused (${r.q})`);
    ok(Math.abs(r.eight - 1200) <= 3, `eight set up with two Bureaus: $${r.eight} a minute (8 x $150)`);
    ok(Math.abs(r.four - 600) <= 3 && r.capAfter === 4 && /4\/4/.test(r.plate) && /over the Bureau cap/.test(r.plate), `a Bureau lost: $${r.four} a minute (4 x $150); plate "${r.plate}"`);
  }
  { // 4
    const res = [];
    for (const sg of [null, 37]) {
      const run = world('rebels', 11);
      res.push(J(run, `put('ops'); put('depot'); put('tradedepot'); put('tradedepot'); R.credits = 0; const sg = ${sg};
        if (sg) { step(sg); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; step(120 - sg); } else step(120);
        return { got: ${inc('trade')}, n: R.stats.income.tradeN };`));
    }
    console.log('save', JSON.stringify(res));
    ok(res[0].got === res[1].got && res[0].got === 2000, `save and continue with two depots: $${res[1].got} as uninterrupted $${res[0].got}`);
  }
}
if (mode === 'ai') {
  // SIMULATED: Hard v Hard, 20 minutes, the three factions; how many income sources each builds.
  const pairs = [['rebels', 'allies'], ['soviets', 'rebels'], ['allies', 'soviets']];
  for (const [a, b] of pairs) {
    const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
    run(`newWorld('${a}', 'hard', 21, 0, false, undefined, [{ faction: '${a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${b}', ally: 1, ai: true, diff: 'hard' }]); G.me = 0; for (const t of G.teams) { t.isAI = true; t.diffKey = 'hard'; } 0`);
    const out = [];
    for (let m = 5; m <= 20; m += 5) {
      run(`for (let i = 0; i < 300 * 30 && !G.over; i++) update(1 / 30); 0`);
      out.push(J(run, `return { m: ${m}, over: !!G.over, sides: G.teams.map((t) => ({ f: t.faction, cr: Math.round(t.credits), td: buildingsOf(t.id).filter((x) => x.type === 'tradedepot').length, sp: buildingsOf(t.id).filter((x) => x.type === 'supplypad').length, sb: buildingsOf(t.id).filter((x) => x.type === 'sigbureau').length, ops: unitsOf(t.id).filter((u) => u.type === 'sigop').length, inc: t.stats.income ? Math.round(t.stats.income.trade + t.stats.income.supply + t.stats.income.signals) : 0 })) };`));
      if (out[out.length - 1].over) break;
    }
    console.log('AI', a, 'v', b, JSON.stringify(out));
    const last = out[out.length - 1].sides;
    ok(last.every((s) => s.td <= 3 && s.sp <= 3 && s.sb <= 3), `${a} v ${b}: no side above Hard's 3 income buildings`);
  }
}
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
