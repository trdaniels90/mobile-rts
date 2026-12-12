// Round 23 (PRIVATE): unlimited secondary income validated through the ordinary game paths. Headless.
//   node tools/sim/income-six-r23.js <repo> [stack|edges|all]
//
// stack (SCRIPTED): six of each source, every one queued through the ordinary build queue (startProduction, then placeStructure
//   when ready, as the build button and the placement tap do), and for the Soviets 24 Operators through the Barracks queue
//   (the 25th refused 'limit'). Every payout is logged per building (a wrapper on incPay): each source pays once a cycle, and the
//   side's credits move by exactly what is logged. Then a save and continue at an odd moment (SaveGame.freeze / adopt, as the
//   menu's Save and Continue) gives the same payouts as an uninterrupted run.
// edges (SCRIPTED): a source sold, captured (an enemy Engineer, the ordinary capture) and destroyed between payouts; an Allied
//   plane inbound and a crate already falling when its pad is sold, captured or destroyed; Signals: a Bureau lost while Operators
//   are queued, low power, the surplus plate, and a Bureau rebuilt (the survivors stay alive and earn again).
const vm = require('vm');
const root = process.argv[2], mode = process.argv[3] || 'all';
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const FOE = { rebels: 'allies', allies: 'soviets', soviets: 'allies' };
const SRC = { allies: 'supplypad', soviets: 'sigbureau', rebels: 'tradedepot' };

// A two-sided world, no computer, no starting units; the tested side (0) gets its prerequisites (placed finished) and power.
function world(fac, seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('${fac}', 'normal', ${seed || 7}, 0, false, undefined, [{ faction: '${fac}', ally: 0, ai: false }, { faction: '${FOE[fac]}', ally: 1, ai: false }]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var R = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var PAY = [];
  { const ip = incPay; incPay = function (team, src, amt, at) { PAY.push({ t: G.t, team: team.id, src, amt, b: at ? at.id : null }); return ip.apply(this, arguments); }; }
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  var spot = (type, team) => { const T = team || R, c0 = buildingsOf(T.id).find((b) => b.type === 'cy') || cy; for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue; const x = c0.cx + dx, y = c0.cy + dy; if (canPlace(T, type, x, y, 1)) return [x, y]; } return null; };
  var put = (type, team) => { const p = spot(type, team); const b = addBuilding(type, team || R, p[0], p[1]); b.buildT = 1; updatePower(); return b; };
  // The ordinary way: queue it, wait for it to be ready (credits kept up so money never holds it), place it, wait for it to stand.
  var build = (type, team) => { const T = team || R; const r = startProduction(T, type); if (r) return 'refused: ' + r;
    step(600, () => { if (T.credits < 3000) { T.topUp = (T.topUp || 0) + 20000 - T.credits; T.credits = 20000; } return !!(T.queues[catOf(type)] && T.queues[catOf(type)].ready); });
    const p = spot(type, T); const b = placeStructure(T, type, p[0], p[1]); if (!b) return 'not placed';
    step(120, () => b.buildT >= 1); return b; };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  if ('${fac}' !== 'rebels') for (let i = 0; i < 12; i++) put('power');
  for (const k of ['barracks', 'refinery', 'factory', 'dome', 'tech', 'airfield', 'ops', 'depot']) if (BUILD_DEFS[k].factions.includes('${fac}') && available(R, k)) put(k);
  for (const k of ['barracks', 'refinery', 'factory', 'dome', 'tech', 'airfield', 'ops', 'depot']) if (BUILD_DEFS[k].factions.includes('${fac}') && available(R, k) && !buildingsOf(0).some((b) => b.type === k)) put(k);
  for (const u of unitsOf(0).concat(unitsOf(1))) { u.alive = false; G.byId.delete(u.id); } G.entities = G.entities.filter((e) => e.alive);
  var incOf = (T) => { const s = (T || R).stats.income; return s ? s.supply + s.signals + s.trade : 0; };
  var payBy = (id) => PAY.filter((p) => p.b === id);
  var opsAt = (n0, n) => { const B = buildingsOf(0).find((b) => b.type === 'sigbureau') || cy; return { x: B.x + 70 + ((n0 + n) % 6) * 18, y: B.y + 60 + Math.floor((n0 + n) / 6) * 18 }; };
  0`);
  return run;
}

if (mode === 'stack' || mode === 'all') {
  // --- Rebels: six Trade Depots ---
  {
    const run = world('rebels', 7);
    const r = J(run, `const bs = []; for (let i = 0; i < 6; i++) { const b = build('tradedepot'); if (typeof b === 'string') return { err: b, i }; bs.push(b); }
      const t0 = G.t; R.credits = 0; R.topUp = 0; const p0 = PAY.length, i0 = incOf();
      step(300);
      const per = bs.map((b) => payBy(b.id).filter((p) => p.t > t0).length), gaps = bs.map((b) => { const ts = payBy(b.id).map((p) => p.t); let mn = 99, mx = 0; for (let i = 1; i < ts.length; i++) { mn = Math.min(mn, ts[i] - ts[i - 1]); mx = Math.max(mx, ts[i] - ts[i - 1]); } return [Math.round(mn * 10) / 10, Math.round(mx * 10) / 10]; });
      return { n: bs.length, per, gaps, got: incOf() - i0, credits: Math.round(R.credits), logged: PAY.slice(p0).reduce((a, p) => a + p.amt, 0), seventh: startProduction(R, 'tradedepot') };`);
    console.log('rebels six', JSON.stringify(r));
    ok(!r.err && r.n === 6, `six Trade Depots built through the queue (${r.err || 'ok'})`);
    ok(r.per && r.per.every((x) => x === 12) && r.gaps.every((g) => g[0] >= 24.9 && g[1] <= 25.1), `each depot paid 12 times in 300 s, 25 s apart (${JSON.stringify(r.per)}, gaps ${JSON.stringify(r.gaps)})`);
    ok(r.got === 18000 && r.credits === 18000 && r.logged === 18000, `six depots: $${r.got} in 5 min; credits moved by $${r.credits}, payouts logged $${r.logged} (expected $18,000)`);
    ok(r.seventh === null, `a seventh can be queued (${r.seventh})`);
  }
  // --- Allies: six Supply Drop Pads ---
  {
    const run = world('allies', 7);
    const r = J(run, `const bs = []; for (let i = 0; i < 6; i++) { const b = build('supplypad'); if (typeof b === 'string') return { err: b, i }; bs.push(b); }
      const t0 = G.t, i0 = incOf(), n0 = R.stats.income ? R.stats.income.supplyN : 0; R.credits = 0;
      let maxPlanes = 0, twoOnePad = 0;
      step(320, () => { const pl = unitsOf(0).filter((u) => u.flight && u.flight.key === 'supply' && u.alive); maxPlanes = Math.max(maxPlanes, pl.length);
        const by = {}; for (const u of pl) by[u.flight.pad] = (by[u.flight.pad] || 0) + 1; if (Object.values(by).some((v) => v > 1)) twoOnePad++; });
      const per = bs.map((b) => payBy(b.id).filter((p) => p.t > t0).length), S = R.stats.income;
      return { n: bs.length, per, got: incOf() - i0, crates: S.supplyN - n0, lost: S.supplyLost, credits: Math.round(R.credits), maxPlanes, twoOnePad, power: [R.power.prod, R.power.use] };`);
    console.log('allies six', JSON.stringify(r));
    ok(!r.err && r.n === 6, `six Supply Drop Pads built through the queue (${r.err || 'ok'})`);
    ok(r.per && r.per.every((x) => x >= 5 && x <= 6) && r.lost === 0, `each pad delivered 5 or 6 crates in 320 s with no loss (${JSON.stringify(r.per)})`);
    ok(r.got === r.crates * 500 && r.credits === r.got, `credits moved by $${r.credits} = ${r.crates} crates x $500`);
    ok(r.maxPlanes <= 6 && r.twoOnePad === 0, `one plane at a time for each pad (at most ${r.maxPlanes} in the air, ${r.twoOnePad} frames with two for one pad)`);
  }
  // --- Soviets: six Bureaus, 24 Operators ---
  {
    const run = world('soviets', 7);
    const r = J(run, `const bs = []; for (let i = 0; i < 6; i++) { const b = build('sigbureau'); if (typeof b === 'string') return { err: b, i }; bs.push(b); }
      const cap = unitMax(R, 'sigop'); R.credits = 99999; const q = [];
      for (let i = 0; i < 25; i++) q.push(startProduction(R, 'sigop'));
      let n = 0; const sent = new Set();
      const q2 = []; let more = 0;
      step(900, () => { for (const u of unitsOf(0)) if (u.type === 'sigop' && !sent.has(u.id)) { const p = opsAt(0, n++); sent.add(u.id); commandMove([u], p.x, p.y); }
        if (R.queues.infantry.length < 5 && more < 25) { const x = startProduction(R, 'sigop'); q2.push(x); more++; }
        if (R.credits < 5000) R.credits = 99999;
        return sent.size >= 24 && unitsOf(0).filter((u) => u.type === 'sigop' && u.sig && u.sig.st === 'on').length >= 24; });
      step(3); const ops = unitsOf(0).filter((u) => u.type === 'sigop'), on = ops.filter((u) => u.sig && u.sig.st === 'on').length;
      R.credits = 0; const i0 = incOf(); step(60); const minute = incOf() - i0;
      const last = startProduction(R, 'sigop'), plate = incLabel(bs[0]);
      return { n: bs.length, cap, firstQ: q, extra: q2.filter((x) => x === 'limit').length, ops: ops.length, on, minute, credits: Math.round(R.credits), last, plate: plate.main, sub: plate.sub };`);
    console.log('soviets six', JSON.stringify({ ...r, firstQ: r.firstQ && r.firstQ.join(',') }));
    ok(!r.err && r.n === 6 && r.cap === 24, `six Signals Bureaus built through the queue, Operator cap 24 (${r.err || r.cap})`);
    ok(r.firstQ && r.firstQ.slice(0, 20).every((x) => x === null) && r.firstQ[20] === 'full', `the Barracks queue takes 20 at a time (the 21st: '${r.firstQ && r.firstQ[20]}')`);
    ok(r.ops === 24 && r.on === 24 && r.last === 'limit', `24 Operators trained and set up; the 25th refused '${r.last}'`);
    ok(Math.abs(r.minute - 3600) <= 3 && r.credits === r.minute, `24 Operators earn $${r.minute} a minute (24 x $150); credits moved by $${r.credits}; plate "${r.plate}" ${r.sub}`);
  }
  // --- Save and continue with six sources of each kind (a save at an odd moment) ---
  for (const fac of ['rebels', 'allies', 'soviets']) {
    const res = [];
    for (const sg of [null, 41.7]) {
      const run = world(fac, 11);
      res.push(J(run, `const src = '${SRC[fac]}'; for (let i = 0; i < 6; i++) put(src);
        if (src === 'sigbureau') for (let i = 0; i < 24; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
        R.credits = 0; const sg = ${sg};
        if (sg) { step(sg); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; step(180 - sg); } else step(180);
        return { got: incOf(), credits: Math.round(R.credits) };`));
    }
    console.log('save ' + fac, JSON.stringify(res));
    ok(res[0].got === res[1].got && res[1].credits === res[1].got && res[0].got > 0, `${fac}: save and continue with six sources: $${res[1].got} as uninterrupted $${res[0].got} (credits $${res[1].credits})`);
  }
}

if (mode === 'edges' || mode === 'all') {
  // Trade Depot sold, captured, destroyed 12 s into its 25 s cycle (between payouts); the depot beside it keeps paying.
  for (const how of ['sold', 'captured', 'destroyed']) {
    const run = world('rebels', 9);
    const r = J(run, `const a = put('tradedepot'), b = put('tradedepot'); R.credits = 0; step(25.5);
      const paidA = payBy(a.id).length; step(12);
      if ('${how}' === 'sold') sellStructure(a);
      else if ('${how}' === 'destroyed') kill(a);
      else { const e = addUnit('engineer', F, a.x + 60, a.y + 40); e.order = null; captureBuilding(a, F); e.alive = false; }
      step(1.5); const t1 = G.t; step(60);
      const mine = PAY.filter((p) => p.b === a.id && p.team === 0 && p.t > t1).length, theirs = PAY.filter((p) => p.b === a.id && p.team === 1).map((p) => Math.round((p.t - t1 + 1.5) * 10) / 10);
      return { paidA, mine, theirs, b: payBy(b.id).length, alive: a.alive, team: a.team };`);
    console.log('depot ' + how, JSON.stringify(r));
    ok(r.mine === 0 && r.b === 3, `Trade Depot ${how} mid-cycle: its old owner gets nothing more (${r.mine}); the other depot paid ${r.b} times in 99 s (25, 50, 75)`);
    if (how === 'captured') ok(r.theirs.length === 2 && Math.abs(r.theirs[0] - 25) <= 0.2, `captured: it pays its new owner from a fresh 25 s cycle (${JSON.stringify(r.theirs)} s after capture)`);
  }
  // Supply Drop Pad: plane inbound or crate falling, then the pad sold, captured or destroyed.
  for (const phase of ['plane', 'crate']) for (const how of ['sold', 'captured', 'destroyed']) {
    const run = world('allies', 9);
    const r = J(run, `const a = put('supplypad'); R.credits = 0; step(50.5);
      if ('${phase}' === 'crate') step(60, () => !!a.inc.crate); else step(3);
      const st = { plane: !!a.inc.plane, crate: !!a.inc.crate };
      const n0 = R.stats.income ? R.stats.income.supplyN : 0, lost0 = R.stats.income ? R.stats.income.supplyLost : 0;
      if ('${how}' === 'sold') sellStructure(a); else if ('${how}' === 'destroyed') kill(a); else captureBuilding(a, F);
      step(30); const S = R.stats.income || {};
      const pl = G.entities.filter((u) => u.alive && u.flight && u.flight.key === 'supply').length;
      return { st, paid: (S.supplyN || 0) - n0, lost: (S.supplyLost || 0) - lost0, credits: Math.round(S.supply || 0), refund: Math.round(R.credits - (S.supply || 0)), F: Math.round(F.stats.income ? F.stats.income.supply : 0), planesLeft: pl };`);
    console.log(`pad ${phase} ${how}`, JSON.stringify(r));
    ok(r.st[phase] && r.paid === 0 && r.credits === 0 && r.F === 0, `pad ${how} with the ${phase === 'plane' ? 'plane inbound' : 'crate falling'}: nobody is paid (owner income +$${r.credits}, captor +$${r.F}; sale refund $${r.refund})`);
    ok(r.lost === 1, `  ...and it is counted as a missed delivery (${r.lost})`);
  }
  // Signals.
  {
    const run = world('soviets', 9);
    const r = J(run, `const b1 = put('sigbureau'), b2 = put('sigbureau'); R.credits = 99999;
      for (let i = 0; i < 4; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
      const q = []; for (let i = 0; i < 4; i++) q.push(startProduction(R, 'sigop'));
      step(1); kill(b2); const capAfter = unitMax(R, 'sigop'), queued = R.queues.infantry.length;
      let n = 4; const sent = new Set(unitsOf(0).filter((u) => u.type === 'sigop').map((u) => u.id));
      step(90, () => { for (const u of unitsOf(0)) if (u.type === 'sigop' && !sent.has(u.id)) { sent.add(u.id); const p = opsAt(0, n++); commandMove([u], p.x, p.y); } });
      const ops1 = unitsOf(0).filter((u) => u.type === 'sigop').length, on1 = unitsOf(0).filter((u) => u.type === 'sigop' && u.sig && u.sig.st === 'on').length;
      R.credits = 0; let i0 = incOf(); step(60); const rateLoss = incOf() - i0, plate1 = incLabel(b1).main, spentQ = queued;
      // low power: sell the power plants down
      const pw = buildingsOf(0).filter((b) => b.type === 'power' || b.type === 'apower'); for (const p of pw) { p.alive = false; G.byId.delete(p.id); } G.entities = G.entities.filter((e) => e.alive); updatePower();
      step(2); i0 = incOf(); step(30); const low = incOf() - i0, plateLow = incLabel(b1).main, lowFlag = !!R.low;
      for (let i = 0; i < 12; i++) put('power'); step(2); i0 = incOf(); step(30); const back = incOf() - i0;
      // a Bureau rebuilt through the queue
      const b3 = build('sigbureau'); R.credits = 99999;   // (round 24: the held Operators train now)
      step(120, () => { for (const u of unitsOf(0)) if (u.type === 'sigop' && !sent.has(u.id)) { sent.add(u.id); const p = opsAt(0, n++); commandMove([u], p.x, p.y); } return unitsOf(0).filter((u) => u.type === 'sigop' && u.sig && u.sig.st === 'on').length >= 8; });
      R.credits = 0; step(2); i0 = incOf(); step(60); const rebuilt = incOf() - i0;
      const opsEnd = unitsOf(0).filter((u) => u.type === 'sigop').length, plate2 = incLabel(b1).main;
      return { q, capAfter, queued, ops1, on1, rateLoss, plate1, low, plateLow, lowFlag, back, rebuilt, opsEnd, plate2, cap3: unitMax(R, 'sigop') };`);
    console.log('signals', JSON.stringify(r));
    ok(r.q.every((x) => x === null) && r.capAfter === 4, `two Bureaus: 4 standing + 4 queued accepted; one Bureau lost: cap ${r.capAfter}`);
    ok(r.ops1 === 4, `round 24: the 4 Operators queued before the loss are held (the other Bureau stands): ${r.ops1} Operators, ${r.on1} set up; all alive`);
    ok(Math.abs(r.rateLoss - 600) <= 3 && /4 held in the queue/.test(r.plate1), `with one Bureau they earn $${r.rateLoss}/min (4 x $150); plate "${r.plate1}"`);
    ok(r.lowFlag && r.low === 0 && /LOW POWER/.test(r.plateLow), `low power: $${r.low} in 30 s; plate "${r.plateLow}"`);
    ok(Math.abs(r.back - 300) <= 3, `power back: $${r.back} in 30 s (4 x $2.50 a second)`);
    ok(Math.abs(r.rebuilt - 1200) <= 3 && r.opsEnd === 8 && r.cap3 === 8 && !/over the Bureau cap/.test(r.plate2), `a Bureau rebuilt through the queue: all 8 earn again, $${r.rebuilt}/min; ${r.opsEnd} alive; plate "${r.plate2}"`);
  }
  // Signals: the only Bureau lost while Operators are queued: the queue holds, the standing ones stay alive and idle.
  {
    const run = world('soviets', 9);
    const r = J(run, `const b1 = put('sigbureau'); R.credits = 99999;
      for (let i = 0; i < 2; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
      startProduction(R, 'sigop'); startProduction(R, 'sigop'); step(1); const prog0 = R.queues.infantry[0] && R.queues.infantry[0].progress;
      kill(b1); step(30); const held = R.queues.infantry.length, prog1 = R.queues.infantry[0] && R.queues.infantry[0].progress;
      const alive = unitsOf(0).filter((u) => u.type === 'sigop').length; R.credits = 0; const i0 = incOf(); step(30); const idle = incOf() - i0;
      const plate = null;
      R.credits = 99999; const b2 = build('sigbureau'); let n = 2; const sent = new Set(unitsOf(0).filter((u) => u.type === 'sigop').map((u) => u.id));
      step(60, () => { for (const u of unitsOf(0)) if (u.type === 'sigop' && !sent.has(u.id)) { sent.add(u.id); const p = opsAt(0, n++); commandMove([u], p.x, p.y); } });
      return { held, prog0, prog1, alive, idle, after: unitsOf(0).filter((u) => u.type === 'sigop').length, q: R.queues.infantry.length };`);
    console.log('signals only bureau lost', JSON.stringify(r));
    ok(r.held === 2 && r.alive === 2 && r.idle === 0, `the only Bureau lost: the 2 queued Operators wait (${r.held} in the queue, progress ${r.prog0} then ${r.prog1}); the 2 standing stay alive, earning $${r.idle}`);
    ok(r.after === 4 && r.q === 0, `Bureau rebuilt: the queued ones finish (${r.after} Operators, queue ${r.q})`);
  }
}
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
