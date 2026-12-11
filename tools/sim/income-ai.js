// Round 17: secondary income in computer v computer battles (Hard in both seats), SIMULATED. Each faction pairing on each map given,
// starts swapped, with the income structures (`on`) or with them taken out of the game (`off`, the control: the same battles
// without them). For each side: when it starts and finishes its income structure (and its operators), the first payout, the income
// by source against the ore harvested, payouts missed (Supply planes shot down, operators killed or packed up), income structures
// lost; and each battle's result and length, to judge whether the extra money lets a side sit behind a bridge.
//   node tools/sim/income-ai.js <repo> [maps=bluffs,village] [pairs=allies-soviets,soviets-rebels,rebels-allies] [on|off] [minutes=30] [part i/n]
// Seeded as playtest.js (Math.random and the clock): a rerun gives the same battles.
const vm = require('vm');
const [root, mapsArg = 'bluffs,village', pairsArg = 'allies-soviets,soviets-rebels,rebels-allies', mode = 'on', minArg = '30', part = '0/1'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const [pi, pn] = part.split('/').map(Number);
const mm = (t) => (t === null || t === undefined ? '-' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
const games = [];
for (const map of mapsArg.split(',')) for (const pr of pairsArg.split(',')) for (const swap of [false, true]) { const [a, b] = pr.split('-'); games.push({ map, a: swap ? b : a, b: swap ? a : b, swap }); }
games.forEach((g, gi) => {
  if (gi % pn !== pi) return;
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  const rs = (1700 * 7919 + gi * 104729) >>> 0;
  run(`clockFix = 0; (() => { let t = ${rs}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();
    ${mode === 'off' ? "for (const k of ['supplypad', 'sigbureau', 'tradedepot']) BUILD_DEFS[k].factions = []; UNIT_DEFS.sigop.factions = [];" : ''}
    newWorld('${g.a}', 'hard', 1700, 0, false, '${g.map}', [{ faction: '${g.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${g.b}', ally: 1, ai: true, diff: 'hard' }]);
    G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
    var INC = G.teams.map(() => ({ queued: null, built: null, lostAt: [], ops: { first: null, max: 0, killed: 0, opSec: 0, onSec: 0 }, seen: new Set() }));
    var incWatch = () => {
      for (const t of G.teams) {
        const r = INC[t.id], q = t.queues.structure;
        if (q && ['supplypad', 'sigbureau', 'tradedepot'].includes(q.type) && r.queued === null) r.queued = G.t;
        for (const b of buildingsOf(t.id)) if (b.def.income && b.buildT >= 1 && !r.seen.has(b.id)) { r.seen.add(b.id); if (r.built === null) r.built = G.t; }
        for (const id of r.seen) { const b = G.byId.get(id); if ((!b || !b.alive || b.team !== t.id) && !r.lostAt.some((x) => x.id === id)) r.lostAt.push({ id, t: G.t }); }
        const ops = unitsOf(t.id).filter((u) => u.type === 'sigop');
        if (ops.length && r.ops.first === null) r.ops.first = G.t;
        r.ops.max = Math.max(r.ops.max, ops.length); r.ops.opSec += ops.length; r.ops.onSec += ops.filter((u) => u.sig && u.sig.st === 'on').length;
      }
    };
    0`);
  const t0 = Date.now();
  for (let i = 0; i < 30 * 60 * +minArg && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 30 === 0) run('incWatch()'); }
  const R = JSON.parse(run(`JSON.stringify({ t: G.t, over: G.over ? { t: G.over.t, w: G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') } : null,
    sides: G.teams.map((t) => ({ f: t.faction, harvested: Math.round(t.stats.harvested), inc: t.stats.income || null, q: INC[t.id].queued, b: INC[t.id].built,
      lost: INC[t.id].lostAt.map((x) => x.t), ops: INC[t.id].ops, killed: t.stats.killed, lostU: t.stats.lost, bldLost: t.stats.bldLost, credits: Math.round(t.credits),
      fallen: (G.log && G.log.fallen ? 0 : 0) })) })`));
  const name = `${g.a} v ${g.b} on ${g.map}${g.swap ? ' (swapped)' : ''} [${mode}]`;
  const end = R.over ? `won by ${R.over.w} at ${mm(R.over.t)}` : `no result at ${mm(R.t)}`;
  console.log(`\n${name}: ${end} (${Math.round((Date.now() - t0) / 1000)} s)`);
  for (const s of R.sides) {
    const inc = s.inc ? s.inc.supply + s.inc.signals + s.inc.trade : 0;
    const first = s.inc && s.inc.first ? Object.values(s.inc.first)[0] : null;
    console.log(`  ${s.f}: harvested $${s.harvested}, income $${inc}${s.inc ? ` (supply ${s.inc.supply} in ${s.inc.supplyN}, ${s.inc.supplyLost} missed; signals ${s.inc.signals}; trade ${s.inc.trade})` : ''}; queued ${mm(s.q)}, built ${mm(s.b)}, first payout ${mm(first)}${s.lost.length ? `, lost ${s.lost.map(mm).join(',')}` : ''}${s.ops.first !== null ? `; operators from ${mm(s.ops.first)}, most ${s.ops.max}, on the air ${Math.round(100 * s.ops.onSec / Math.max(1, s.ops.opSec))}% of operator time` : ''}`);
  }
  console.log('INCROW ' + JSON.stringify({ name, map: g.map, a: g.a, b: g.b, swap: g.swap, mode, end, R }));
});
