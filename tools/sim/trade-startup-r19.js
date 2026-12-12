// Round 19: the Trade Depot start-up candidate (`?tradeup=1`, income.js TRADE_STARTUP). Headless, SCRIPTED (no computer player;
// depots placed finished by the test, so "completion" is the moment of placing).
// node tools/sim/trade-startup-r19.js <repo>
//  1 Default (off): the first payment 25 s after completion, then every 25 s (unchanged).
//  2 Candidate: nothing before 175 s, $250 at 175, 200, 225 s; the owner's plate shows the start-up.
//  3 Destroyed during the start-up (at 100 s), rebuilt 30 s later: the start-up waits while there is no depot, the new one pays
//    after the rest of it (50 s) plus 25 s = 75 s.
//  4 Destroyed after the start-up (after the first payment), rebuilt: the new one pays after the standard 25 s.
//  5 Captured during the start-up (at 100 s) by a side that never had one: the new owner serves its own whole start-up (first
//    payment 175 s after the capture); the old owner gets nothing more from it and keeps its 50 s left for its next depot.
//  6 Save and continue during the start-up, at the moment it ends and mid-cycle: the same payments as uninterrupted, the option
//    kept by the save.
//  7 Snapshots: the owner's peer gets the start-up left (inc.up); an opponent's never does.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
function world(fac, seed, up) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`RESEARCH_TEST.tradeUp = ${!!up}; newWorld('${fac}', 'normal', ${seed || 7}, 0, false, undefined, [{ faction: '${fac}', ally: 0, ai: false }, { faction: '${fac === 'soviets' ? 'allies' : 'soviets'}', ally: 1, ai: false }]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var R = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  var free = (w, h, from) => { for (let d = from || 4; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let j = -1; j <= h && ok; j++) for (let k = -1; k <= w && ok; k++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } };
  var put = (type, team) => { const d = BUILD_DEFS[type], p = free(d.w, d.h); const b = addBuilding(type, team || R, p[0], p[1]); b.buildT = 1; return b; };
  var plenty = () => { for (let i = 0; i < 3; i++) put('power'); };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  R.credits = 0;
  0`);
  return run;
}
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
// the times (s after the call) of each trade payment of side T within s seconds
const PAYS = `var pays = (T, s) => { const out = [], t0 = G.t; let last = T.stats.income ? T.stats.income.trade : 0; step(s, () => { const v = T.stats.income ? T.stats.income.trade : 0; if (v > last) { out.push(Math.round(G.t - t0)); last = v; } }); return out; }; 0`;

{ // 1
  const run = world('rebels', 7, false); run(PAYS);
  const r = J(run, `put('tradedepot'); return { up: !!G.tradeUp, p: pays(R, 80) };`);
  console.log('default', JSON.stringify(r));
  ok(!r.up && r.p.join() === '25,50,75', `default: first payment 25 s after completion, then every 25 s (${r.p})`);
}
{ // 2
  const run = world('rebels', 7, true); run(PAYS);
  const r = J(run, `const b = put('tradedepot'); step(60); const plate = incLabel(b).main; return { up: !!G.tradeUp, p: pays(R, 170).map((t) => t + 60), plate };`);
  console.log('candidate', JSON.stringify(r));
  ok(r.up && r.p.join() === '175,200,225', `candidate: first payment 175 s after completion, then every 25 s (${r.p})`);
  ok(/Setting up trade/.test(r.plate) && /1:5[56]/.test(r.plate), `the owner's plate during the start-up: "${r.plate}"`);
}
{ // 3
  const run = world('rebels', 7, true); run(PAYS);
  const r = J(run, `const b = put('tradedepot'); step(100); const paid0 = R.credits; kill(b); const left = R.tradeUp; step(30); const held = R.tradeUp;
    put('tradedepot'); return { paid0, left: Math.round(left), held: Math.round(held), p: pays(R, 110) };`);
  console.log('destroyed during start-up', JSON.stringify(r));
  ok(r.paid0 === 0 && r.left === 50 && r.held === 50 && r.p[0] === 75 && r.p[1] === 100, `destroyed at 100 s: 50 s of start-up kept while no depot stands, the rebuilt one pays 75 s after completion (${r.p})`);
}
{ // 4
  const run = world('rebels', 7, true); run(PAYS);
  const r = J(run, `const b = put('tradedepot'); const first = pays(R, 180); kill(b); step(10); put('tradedepot'); return { first, p: pays(R, 60) };`);
  console.log('destroyed after start-up', JSON.stringify(r));
  ok(r.first[0] === 175 && r.p.join() === '25,50', `destroyed after the start-up: the rebuilt depot pays after the standard 25 s (${r.p})`);
}
{ // 5
  const run = world('rebels', 7, true); run(PAYS);
  const r = J(run, `const b = put('tradedepot'); step(100); F.credits = 0; captureBuilding(b, F); const r0 = R.credits;
    const fp = pays(F, 200); const oldPaid = R.credits - r0; const rLeft = Math.round(R.tradeUp);
    put('tradedepot'); const rp = pays(R, 80);
    return { fp, oldPaid, rLeft, rp };`);
  console.log('captured during start-up', JSON.stringify(r));
  ok(r.fp[0] === 175 && r.oldPaid === 0, `captured at 100 s: the new owner's first payment 175 s after the capture, the old owner paid nothing (${r.fp})`);
  ok(r.rLeft === 50 && r.rp[0] === 75, `the old owner keeps 50 s of start-up; its next depot pays 75 s after completion (${r.rp})`);
}
{ // 6
  const res = [];
  for (const sg of [null, 100, 150, 187]) {
    const run = world('rebels', 11, true);
    res.push(J(run, `put('tradedepot'); R.credits = 0; const sg = ${sg}; if (sg) { step(sg); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; step(260 - sg); } else step(260);
      return { c: R.credits, n: R.stats.income.tradeN, up: !!G.tradeUp, left: R.tradeUp };`));
  }
  console.log('save/continue', JSON.stringify(res));
  ok(res.every((x) => x.c === res[0].c && x.n === res[0].n && x.up) && res[0].c === 1000, `save and continue at 100 s, 150 s and 187 s: the same payments as uninterrupted, option kept ($${res.map((x) => x.c).join('/')})`);
}
{ // 7
  const run = world('rebels', 7, true);
  const r = J(run, `
    const b = put('tradedepot'); step(1);
    const foeP = NetCore.peer(1, true), ownP = NetCore.peer(0, true); foeP.all = false; ownP.all = false; G.fog[1].fill(1);
    const got = {}; for (let i = 0; i < 3; i++) { update(1 / 30); NetCore.snapshots([foeP, ownP], (p, s) => { const e = s.e && s.e[b.id]; if (e) got[p.side] = e.inc && e.inc.up !== undefined ? Math.round(e.inc.up) : 'none'; }); }
    return got;`);
  console.log('snapshots', JSON.stringify(r));
  ok(typeof r[0] === 'number' && r[0] > 140, `the owner's peer gets the start-up left (${r[0]} s)`);
  ok(r[1] === 'none' || r[1] === undefined, `an opponent's peer never gets it (${r[1]})`);
}
console.log(fails ? fails + ' FAILED' : 'PASS');
process.exit(fails ? 1 : 0);
