// Round 17: secondary income (income.js). Headless, SCRIPTED (no AI; structures placed by the test).
// node tools/sim/income-r17.js <repo>
// 1. Trade Depot: nothing before a full 25 s cycle, $250 at 25 s and every 25 s after; no power needed; sold: stops.
// 2. Supply Drop Pad: no plane before 50 s; the plane flies to the pad, $500 when the crate lands; the next cycle starts as it
//    takes off; low power stops the timer; a plane shot down pays nothing and counts a missed delivery; a captured pad starts a
//    fresh cycle for its new owner and the old owner's plane in the air pays nothing.
// 3. Signals: four operators standing still set up (1.5 + 3 s) and earn $2.50 a second each ($600 a minute with four); a moving one
//    earns nothing; a dead one stops at once; no Bureau or low power: nothing; the fifth (queued ones counted) refused.
// 4. Save and continue mid-cycle, with a plane in the air and a crate falling: the totals match an uninterrupted run (no
//    duplicate payout).
// 5. Snapshots: the owner's peer gets the structures' timers (inc); an opponent's never does.
const vm = require('vm');
const root = process.argv[2];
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
  var plenty = () => { for (let i = 0; i < 3; i++) put('power'); };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  R.credits = 0;
  0`);
  return run;
}
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));

// 1. Trade Depot.
{
  const run = world('rebels');
  const r = J(run, `
    const b = put('tradedepot'), r = {}; R.credits = 0;
    step(24.8); r.at24 = R.credits; step(0.4); r.at25 = R.credits; step(25); r.at50 = R.credits;
    r.low = R.low; r.n = R.stats.income.tradeN;
    const t0 = R.stats.income.trade; b.sellT = 1.2; step(30); r.afterSell = 500 + R.stats.income.trade - t0;
    return r;`);
  console.log('trade', JSON.stringify(r));
  ok(r.at24 === 0 && r.at25 === 250 && r.at50 === 500 && r.n === 2, `Trade Depot: $0 before 25 s, $250 at 25 s, $500 at 50 s (${r.at24}/${r.at25}/${r.at50})`);
  ok(r.afterSell === 500, 'Trade Depot being sold pays nothing more');
}

// 2. Supply Drop Pad.
{
  const run = world('allies');
  const r = J(run, `
    plenty(); const b = put('supplypad'), r = {}; R.credits = 0; step(1);
    const planes = () => unitsOf(0).filter((u) => u.flight && u.flight.key === 'supply');
    step(48); r.plane48 = planes().length; r.cr48 = R.credits;
    step(2); r.plane50 = planes().length;
    let landT = null; const t0 = G.t; step(60, () => { if (R.credits > 0) { landT = G.t; return true; } });
    r.firstPayAt = Math.round(G.t); r.firstPay = R.credits; r.flight = Math.round(landT - t0); r.next = Math.round(b.inc.t);
    // low power: the timer stops
    for (const p of buildingsOf(0).filter((x) => x.type === 'power')) { p.alive = false; kill(p); }
    step(1); r.low = !!R.low; const tl = b.inc.t; step(20); r.timerHeld = Math.abs(b.inc.t - tl) < 0.01 && !planes().length;
    plenty(); step(1);
    // a plane shot down
    step(80, () => planes().length > 0); const p = planes()[0]; r.planeUp = !!p; const c0 = R.credits;
    const aa = addUnit('rifle', F, p.x, p.y); p.hp = 1; damage(p, 50, 'AP', aa, aa); r.planeDead = !p.alive;
    step(30); r.paidAfterShot = R.credits - c0; r.missed = R.stats.income.supplyLost;
    // captured: a fresh cycle for the new owner, and the old owner's plane pays nothing
    step(80, () => planes().length > 0); const p2 = planes()[0]; const c1 = R.credits, f0 = F.credits;
    captureBuilding(b, F); step(30);
    r.capOldPaid = R.credits - c1; r.capNewPaid = F.credits - f0; r.capFresh = b.inc && b.inc.owner === 1 && b.inc.t > 15; r.missed2 = R.stats.income.supplyLost;
    return r;`);
  console.log('supply', JSON.stringify(r));
  ok(r.plane48 === 0 && r.cr48 === 0 && r.plane50 === 1, 'Supply: no plane or credit before 50 s, a plane at 50 s');
  ok(r.firstPay === 500, `Supply: $500 when the crate lands (first payout at ${r.firstPayAt} s, ${r.flight} s after take-off)`);
  ok(r.low && r.timerHeld, 'Supply: low power stops the timer');
  ok(r.planeUp && r.planeDead && r.paidAfterShot === 0 && r.missed === 1, 'Supply: a plane shot down pays nothing, one missed delivery');
  ok(r.capOldPaid === 0 && r.capNewPaid === 0 && r.capFresh && r.missed2 === 2, 'Supply: captured pad: old owner\'s plane pays nothing, new owner starts a fresh cycle');
}

// 3. Signals.
{
  const run = world('soviets');
  const r = J(run, `
    plenty(); const bu = put('sigbureau'), r = {}; step(1);
    const br = put('barracks'); const ops = [];
    for (let i = 0; i < 4; i++) ops.push(addUnit('sigop', R, cy.x + 60 + i * 14, cy.y + 70));
    R.credits = 0; step(4.4); r.at44 = R.credits; r.states = ops.map((u) => u.sig.st).join(',');
    step(0.7); const c0 = R.credits; step(60); r.perMin = R.credits - c0; r.rate = R.sigRate;
    // a fifth refused, queued ones counted
    R.credits = 5000; r.fifth = startProduction(R, 'sigop');
    ops[0].alive = false; kill(ops[0]); R.credits = 0; r.fifthQueue = startProduction(R, 'sigop'); r.sixth = startProduction(R, 'sigop');
    R.queues.infantry = []; R.credits = 0;
    // one dead (above), one moving: two earn
    goTo(ops[1], ops[1].x + 300, ops[1].y); step(0.5); const c1 = R.credits; step(10); r.twoEarn = R.credits - c1; r.movingSt = ops[1].sig.st;
    // no Bureau: nothing
    bu.alive = false; kill(bu); step(0.2); const c2 = R.credits; step(10); r.noBureau = R.credits - c2;
    return r;`);
  console.log('signals', JSON.stringify(r));
  ok(r.at44 === 0 && r.states === 'setup,setup,setup,setup', 'Signals: nothing during the 1.5 s still + 3 s set-up');
  ok(Math.abs(r.perMin - 600) <= 3 && r.rate === 600, `Signals: four operators earn $${r.perMin} a minute (rate shown $${r.rate}/min)`);
  ok(r.fifth === 'limit' && r.fifthQueue === null && r.sixth === 'limit', `Signals: a fifth refused (${r.fifth}); after a death one may be queued, then the queue counts (${r.fifthQueue}/${r.sixth})`);
  ok(Math.abs(r.twoEarn - 50) <= 3 && r.movingSt === 'off', `Signals: one dead and one moving: two earn $${r.twoEarn} in 10 s`);
  ok(r.noBureau === 0, 'Signals: no Bureau, no income');
}

// 3b. An operator trained at a Barracks walks to the rally point and sets up there (its path keeps its last steps after it
//     arrives; round 17 regression).
{
  const run = world('soviets');
  const r = J(run, `
    plenty(); put('sigbureau'); const br = put('barracks'); step(1); R.credits = 5000;
    const res = startProduction(R, 'sigop'); let u = null;
    step(60, () => { u = unitsOf(0).find((x) => x.type === 'sigop'); return !!(u && u.sig && u.sig.st === 'on'); });
    return { res, st: u && u.sig && u.sig.st, t: Math.round(G.t) };`);
  console.log('trained', JSON.stringify(r));
  ok(r.res === null && r.st === 'on', `Signals: an operator trained at the Barracks sets up after it arrives (${r.st} at ${r.t} s)`);
}

// 4. Save and continue: no duplicate payout.
{
  const totals = [];
  for (const saveAt of [null, 49.5, 52, 53.6]) {
    const run = world('allies', 11);
    const r = J(run, `
      plenty(); put('supplypad'); const td = null; R.credits = 0;
      const sg = ${saveAt};
      if (sg) { step(sg); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; F = G.teams[1]; step(130 - sg); } else step(130);
      return { credits: R.credits, n: R.stats.income.supplyN, lost: R.stats.income.supplyLost, planes: unitsOf(0).filter((u) => u.flight).length };`);
    totals.push(r); console.log('save at', saveAt, JSON.stringify(r));
  }
  ok(totals.every((t) => t.credits === totals[0].credits && t.n === totals[0].n) && totals[0].n >= 2, `save/continue mid-cycle, mid-flight and mid-fall: same payouts as uninterrupted ($${totals.map((t) => t.credits).join('/')})`);
  const rr = [];
  for (const saveAt of [null, 12.5]) {
    const run = world('rebels', 11);
    rr.push(J(run, `put('tradedepot'); R.credits = 0; const sg = ${saveAt}; if (sg) { step(sg); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; step(60 - sg); } else step(60); return R.credits;`));
  }
  ok(rr[0] === rr[1] && rr[0] === 500, `Trade: save/continue mid-cycle pays the same (${rr.join('/')})`);
}

// 5. Snapshots.
{
  const run = world('rebels');
  const r = J(run, `
    const b = put('tradedepot'); step(1);
    const foeP = NetCore.peer(1, true), ownP = NetCore.peer(0, true); foeP.all = false; ownP.all = false; G.fog[1].fill(1);
    const got = {}; for (let i = 0; i < 3; i++) { update(1 / 30); NetCore.snapshots([foeP, ownP], (p, s) => { const e = s.e && s.e[b.id]; if (e) got[p.side] = e.inc && e.inc.t !== undefined ? 'inc' : 'no-inc'; }); }
    return got;`);
  console.log('snapshots', JSON.stringify(r));
  ok(r[0] === 'inc', 'owner\'s peer gets the Trade Depot\'s timer');
  ok(r[1] !== 'inc', 'opponent\'s peer never gets its timer (' + (r[1] || 'not sent') + ')');
}
console.log(fails ? fails + ' FAILED' : 'PASS');
process.exit(fails ? 1 : 0);
