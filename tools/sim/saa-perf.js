// Smart Area Attack: what it costs (review Round 3, section 20). Headless (Node), so these are simulation times on this
// machine's CPU with no drawing; compare them with each other and with the 33 ms of one simulation step, not with a PC.
//   node tools/sim/saa-perf.js <repo>
// For each size (attackers x targets): the order itself the first time in a fresh runtime (cold: nothing compiled, nothing
// cached), the same order given again (warm: the code is compiled; the scores are NOT kept between orders, each order and
// each upkeep pass builds its own table and drops it), the quarter-second upkeep pass while the engagement runs (reassignment
// as targets die), four engagements at once, and proof that nothing of the table outlives the pass that made it.
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const SIZES = [[12, 8], [40, 20], [100, 40], [200, 60], [300, 100]];
const now = `var ms = () => Number(process_hr()) / 1e6;`;
const rows = [];
let fails = 0;
for (const [nu, nt] of SIZES) {
  const run = world({ map: 'bluffs' }); run.constructor;   // a fresh runtime per size, so "cold" is cold
  const vm = require('vm'); const ctx = run('this'); ctx.process_hr = () => process.hrtime.bigint();
  run(now);
  const r = J(run, `const a = spot(0.42), b = spot(0.56); const types = ['mtank', 'rifle', 'rocket', 'arty'];
    const us = []; for (let i = 0; i < ${nu}; i++) us.push(mk(types[i % 4], 0, 1, { x: a.x + (i % 12) * 26, y: a.y + Math.floor(i / 12) * 26 })[0]);
    const es = []; for (let i = 0; i < ${nt}; i++) es.push(mk(['mtank', 'rifle', 'htank', 'rocket'][i % 4], 1, 1, { x: b.x + (i % 10) * 28, y: b.y + Math.floor(i / 10) * 28 })[0]);
    for (const e of es) e.cstance = 'holdfire';
    let t = ms(); const r1 = commandAreaAttack(us, es); const cold = ms() - t;
    const warm = []; for (let k = 0; k < 9; k++) { t = ms(); commandAreaAttack(us, es); warm.push(ms() - t); } warm.sort((x, y) => x - y);
    const memoAfter = saaMemo === null || saaMemo === undefined;
    // upkeep: 30 s of battle; each pass of saaManage timed (it runs every SAA_TICK)
    const om = saaManage; const pass = []; saaManage = function () { const t0 = ms(); const v = om.apply(this, arguments); pass.push(ms() - t0); return v; };
    const stepT = []; let dead0 = es.filter((e) => !e.alive).length;
    for (let i = 0; i < 900; i++) { const t0 = ms(); update(1 / 30); stepT.push(ms() - t0); }
    saaManage = om; pass.sort((x, y) => x - y); stepT.sort((x, y) => x - y);
    const q = (L, p) => L.length ? L[Math.min(L.length - 1, Math.floor(L.length * p))] : 0;
    return { assigned: r1.assigned, cold, warm: warm[4], warmWorst: warm[8], memoAfter, passes: pass.length, passAvg: pass.reduce((s, x) => s + x, 0) / Math.max(1, pass.length), pass95: q(pass, 0.95), passWorst: q(pass, 1),
      step50: q(stepT, 0.5), step95: q(stepT, 0.95), stepWorst: q(stepT, 1), killed: es.filter((e) => !e.alive).length - dead0, left: Object.keys(G.saa || {}).length };`);
  rows.push([nu, nt, r]);
  if (!r.memoAfter) fails++;
}
const f = (x) => x.toFixed(2);
console.log('attackers x targets | assigned | order cold ms | order warm ms (median of 9, worst) | upkeep pass ms avg / p95 / worst (passes) | whole step ms p50 / p95 / worst | targets destroyed in 30 s');
for (const [nu, nt, r] of rows) console.log(`${nu} x ${nt} | ${r.assigned} | ${f(r.cold)} | ${f(r.warm)} (${f(r.warmWorst)}) | ${f(r.passAvg)} / ${f(r.pass95)} / ${f(r.passWorst)} (${r.passes}) | ${f(r.step50)} / ${f(r.step95)} / ${f(r.stepWorst)} | ${r.killed}`);
// Four engagements at once, and the same army with no engagement (plain attack-move) for the cost of the feature itself.
{
  const mkRun = () => { const run = world({ map: 'bluffs' }); run('this').process_hr = () => process.hrtime.bigint(); run(now); return run; };
  const scene = (saa) => `const groups = []; for (let g = 0; g < 4; g++) { const a = spot(0.30 + g * 0.05, (g - 1.5) * 260), b = spot(0.55 + g * 0.04, (g - 1.5) * 260);
      const us = []; for (let i = 0; i < 40; i++) us.push(mk(['mtank', 'rifle', 'rocket', 'arty'][i % 4], 0, 1, { x: a.x + (i % 8) * 26, y: a.y + Math.floor(i / 8) * 26 })[0]);
      const es = []; for (let i = 0; i < 20; i++) es.push(mk(['mtank', 'rifle', 'htank'][i % 3], 1, 1, { x: b.x + (i % 5) * 28, y: b.y + Math.floor(i / 5) * 28 })[0]); for (const e of es) e.cstance = 'holdfire';
      groups.push([us, es]); }
    let order = 0; for (const [us, es] of groups) { const t = ms(); ${saa ? 'commandAreaAttack(us, es)' : 'commandAttackMove(us, es[0].x, es[0].y)'}; order += ms() - t; }
    const n0 = Object.keys(G.saa || {}).length; const om = saaManage; const pass = []; saaManage = function () { const t0 = ms(); const v = om.apply(this, arguments); pass.push(ms() - t0); return v; };
    const stepT = []; for (let i = 0; i < 900; i++) { const t0 = ms(); update(1 / 30); stepT.push(ms() - t0); } saaManage = om; pass.sort((x, y) => x - y); stepT.sort((x, y) => x - y);
    const q = (L, p) => L[Math.min(L.length - 1, Math.floor(L.length * p))];
    return { n0, order, passAvg: pass.reduce((s, x) => s + x, 0) / pass.length, passWorst: q(pass, 1), step50: q(stepT, 0.5), step95: q(stepT, 0.95), stepWorst: q(stepT, 1), stepAvg: stepT.reduce((s, x) => s + x, 0) / stepT.length };`;
  const a = J(mkRun(), scene(true)), b = J(mkRun(), scene(false));
  console.log(`four engagements at once (4 x 40 attackers on 4 x 20 targets, 30 s): ${a.n0} engagements; the four orders ${f(a.order)} ms together; upkeep pass ${f(a.passAvg)} ms on average, worst ${f(a.passWorst)}; whole step ${f(a.stepAvg)} ms on average, p50 ${f(a.step50)}, p95 ${f(a.step95)}, worst ${f(a.stepWorst)}`);
  console.log(`the same armies sent by attack-move instead (no engagement): orders ${f(b.order)} ms; upkeep pass ${f(b.passAvg)} ms on average, worst ${f(b.passWorst)}; whole step ${f(b.stepAvg)} ms on average, p50 ${f(b.step50)}, p95 ${f(b.step95)}, worst ${f(b.stepWorst)}`);
  if (a.n0 !== 4) fails++;
}
console.log(`the score table never outlives its pass (saaMemo is empty after every order, at every size): ${fails ? 'NO' : 'yes'}; the staleness cases themselves (research, veterancy, a target changing) are in saa-timing.js`);
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
