// Round 24 (PRIVATE prototype, both modes): Signals Operators queued over the cap after a Bureau is lost are HELD (world.js opHeld).
// Headless, SCRIPTED. node tools/sim/signals-hold-r24.js <repo>
//  1 Two Bureaus, four Operators standing and earning; in the Barracks queue an Operator half trained, two more, and a Rifleman
//    behind them. One Bureau lost: the three Operators are held (progress and what was paid unchanged after 60 s, no credits
//    taken), the Rifleman trains, the four standing stay alive and earn ($600/min). The plate says so.
//  2 Cancel one held Operator: refunded exactly what was paid; the queue goes on.
//  3 Save and continue while held: still held, progress and paid kept.
//  4 The Bureau rebuilt through the queue: the held Operators finish, all six earn ($900/min).
//  5 Eight standing, set up, with two Bureaus; one lost: "4/4 earning (4 set up over the Bureau cap)", $600/min; rebuilt: 8/8.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const FOE = { rebels: 'allies', allies: 'soviets', soviets: 'allies' };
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


{
  const run = world('soviets', 9);
  const r = J(run, `const b1 = put('sigbureau'), b2 = put('sigbureau'); R.credits = 99999;
    for (let i = 0; i < 4; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
    step(6);
    const q0 = [startProduction(R, 'sigop'), startProduction(R, 'sigop'), startProduction(R, 'sigop'), startProduction(R, 'rifle')];
    step(60, () => R.queues.infantry[0].progress >= 0.5);
    const half = R.queues.infantry[0].progress;
    kill(b2); step(0.1);
    const snap = () => R.queues.infantry.filter((i) => i.type === 'sigop').map((i) => [Math.round(i.progress * 1000) / 1000, Math.round(i.spent * 100) / 100, opHeld(R, i)]);
    const before = snap(), cr0 = R.credits, sig0 = R.stats.income.signals;
    let rifle = false; step(60, () => { if (unitsOf(0).some((u) => u.type === 'rifle')) rifle = true; });
    const after = snap(), sigEarned = R.stats.income.signals - sig0;
    const spentOther = cr0 - R.credits + sigEarned;
    const alive = unitsOf(0).filter((u) => u.type === 'sigop').length, plate = incLabel(b1);
    const paidLast = R.queues.infantry.filter((i) => i.type === 'sigop').slice(-1)[0].spent, c1 = R.credits;
    const cancelled = cancelProduction(R, 'sigop'), refund = R.credits - c1, left = R.queues.infantry.filter((i) => i.type === 'sigop').length;
    const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0];
    step(10); const afterSave = R.queues.infantry.filter((i) => i.type === 'sigop').map((i) => [Math.round(i.progress * 1000) / 1000, Math.round(i.spent * 100) / 100, opHeld(R, i)]);
    const b3 = build('sigbureau'); let n = 4; const sent = new Set(unitsOf(0).filter((u) => u.type === 'sigop').map((u) => u.id));
    step(120, () => { for (const u of unitsOf(0)) if (u.type === 'sigop' && !sent.has(u.id)) { sent.add(u.id); const p = opsAt(0, n++); commandMove([u], p.x, p.y); } return sent.size >= 6 && unitsOf(0).filter((u) => u.type === 'sigop' && u.sig && u.sig.st === 'on').length >= 6; });
    step(2); R.credits = 99999; const s1 = R.stats.income.signals; step(60); const rate6 = R.stats.income.signals - s1;
    return { q0, half, before, after, rifle, spentOther: Math.round(spentOther), alive, plate: plate.main, sub: plate.sub, sigEarned, cancelled, refund: Math.round(refund * 100) / 100, paidLast: Math.round(paidLast * 100) / 100, left, afterSave,
      b3: typeof b3 === 'string' ? b3 : 'ok', ops: unitsOf(0).filter((u) => u.type === 'sigop').length, rate6, plate2: incLabel(b1).main, qLeft: R.queues.infantry.length };`);
  console.log(JSON.stringify(r));
  ok(r.q0.every((x) => x === null) && r.before.length === 3 && r.before.every((x) => x[2]), `one Bureau lost: the 3 queued Operators are held (${JSON.stringify(r.before)})`);
  ok(JSON.stringify(r.before) === JSON.stringify(r.after), `held 60 s: progress and paid unchanged (half-trained one at ${r.before[0][0]}, paid $${r.before[0][1]})`);
  ok(r.rifle && r.spentOther <= 101, `the Rifleman behind them trained (the queue took $${r.spentOther}, a Rifleman's price)`);
  ok(r.alive === 4 && Math.abs(r.sigEarned - 600) <= 3, `the 4 standing stay alive and earn $${r.sigEarned}/min`);
  ok(/4\/4 earning/.test(r.plate) && /3 held in the queue/.test(r.plate), `plate "${r.plate}"`);
  ok(r.cancelled && Math.abs(r.refund - r.paidLast) < 0.01 && r.left === 2, `cancel a held Operator: refunded $${r.refund} = paid $${r.paidLast}; ${r.left} left`);
  ok(JSON.stringify(r.afterSave) === JSON.stringify(r.before.slice(0, 2)), `save and continue: still held, progress and paid kept (${JSON.stringify(r.afterSave)})`);
  ok(r.b3 === 'ok' && r.ops === 6 && Math.abs(r.rate6 - 900) <= 3 && r.qLeft === 0, `Bureau rebuilt: the 2 held finish, ${r.ops} Operators earn $${r.rate6}/min; plate "${r.plate2}"`);
}
{
  const run = world('soviets', 9);
  const r = J(run, `const b1 = put('sigbureau'), b2 = put('sigbureau');
    for (let i = 0; i < 8; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
    step(6); kill(b2); step(1); const p1 = incLabel(b1).main; const s0 = R.stats.income.signals; step(60); const r1 = R.stats.income.signals - s0;
    put('sigbureau'); step(1); const p2 = incLabel(b1).main; const s1 = R.stats.income.signals; step(60); const r2 = R.stats.income.signals - s1;
    return { p1, r1, p2, r2, alive: unitsOf(0).filter((u) => u.type === 'sigop').length };`);
  console.log(JSON.stringify(r));
  ok(/4\/4 earning \(4 set up over the Bureau cap\)/.test(r.p1) && Math.abs(r.r1 - 600) <= 3, `eight set up, one Bureau left: "${r.p1}", $${r.r1}/min`);
  ok(/8\/8 earning$/.test(r.p2) && Math.abs(r.r2 - 1200) <= 3 && r.alive === 8, `rebuilt: "${r.p2}", $${r.r2}/min, all ${r.alive} alive`);
}
{
  const run = world('soviets', 9);
  const r = J(run, `const b1 = put('sigbureau'), b2 = put('sigbureau'); R.credits = 99999;
    for (let i = 0; i < 4; i++) addUnit('sigop', R, opsAt(0, i).x, opsAt(0, i).y);
    startProduction(R, 'sigop'); step(60, () => R.queues.infantry[0].progress >= 0.5);
    kill(b2); step(1); const it = R.queues.infantry[0], held = opHeld(R, it), paid = it.spent, c0 = R.credits;
    const ok1 = cancelProduction(R, 'sigop'); return { held, paid: Math.round(paid * 100) / 100, refund: Math.round((R.credits - c0) * 100) / 100, ok1, q: R.queues.infantry.length };`);
  console.log(JSON.stringify(r));
  ok(r.held && r.ok1 && r.refund === r.paid && r.paid > 100 && r.q === 0, `cancel a half-trained held Operator: refunded $${r.refund} = paid $${r.paid}`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
