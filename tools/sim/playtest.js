// The private two-player playtest's record (round 6), with the computer (Hard) playing both seats as stand-ins for the two testers: one
// faction pairing on Bridge and/or River, each battle twice with the starts swapped, at the playtest's rules (candidate pace, drop rule
// 24) or the rules before (control, 32). Prints the game's own playtest record (rank.js ptRec / ptLines: first combat, each side's
// first rank-3 power and first capstone used, drops, Refineries destroyed by a drop) for each battle, checks the record is kept through a
// save and load, and sums up. Seeded (Math.random and the clock, as generals-timing.js): a rerun gives the same battles.
//   node tools/sim/playtest.js <repo> [maps=bridge,river] [factions=allies,soviets] [rules=candidate/24] [minutes=25] [part i/n]
//   rules: candidate/24 (the playtest) or control/32 (the rules before)
const vm = require('vm');
const [root, mapsArg = 'bridge,river', facArg = 'allies,soviets', rules = 'candidate/24', minArg = '25', part = '0/1'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const [pace, drop] = rules.split('/'), [fa, fb] = facArg.split(','), [pi, pn] = part.split('/').map(Number);
const mm = (t) => (t === null || t === undefined ? '-' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
const games = [];
// SEEDS=n (round 8): each map and start n times, with different seeds (the first is the seed used before).
for (const map of mapsArg.split(',')) for (let k = 0; k < (+process.env.SEEDS || 1); k++) for (const swap of [false, true]) games.push({ map, a: swap ? fb : fa, b: swap ? fa : fb, swap, k });
const rows = [];
let errors = 0;
games.forEach((g, gi) => {
  if (gi % pn !== pi) return;
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx); run('PT_ON = true');   // (the playtest record is private since 2026-12-15: switched on for this test)
  const rs = (4100 * 7919 + (g.k ? gi + 1000 * g.k : gi) * 104729 + (g.map === 'river' ? 17 : 0)) >>> 0;   // (k 0: the seeds used before SEEDS)
  run(`clockFix = 0; (() => { let t = ${rs}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();
    GEN_PACE.pick = '${pace}'; GEN_DROP.pick = '${drop}';
    newWorld('${g.a}', 'hard', 4100, 0, false, '${g.map}', [{ faction: '${g.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${g.b}', ally: 1, ai: true, diff: 'hard' }]);
    G.teams.forEach((t) => { t.isAI = true; t.auto = true; }); 0`);
  const t0 = Date.now();
  let saved = null;
  for (let i = 0; i < 30 * 60 * +minArg && !run('!!G.over'); i++) {
    ctx.get('update')(1 / 30);
    if (i === 30 * 60 * 12) saved = run(`(() => { const a = JSON.stringify(G.log.pt); const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); return a === JSON.stringify(G.log.pt) && G.pace === '${pace}' && G.drop === '${drop}'; })()`);
  }
  const P = JSON.parse(run('JSON.stringify(G.log.pt || null)'));
  const ov = JSON.parse(run(`JSON.stringify(G.over ? { t: G.over.t, w: G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') } : { now: G.t })`));
  const end = ov.w ? `won by ${ov.w} at ${mm(ov.t)}` : `no result at ${mm(ov.now)}`;
  const name = `${g.a} v ${g.b} on ${g.map}${g.swap ? ' (swapped)' : ''}${g.k ? ` seed ${g.k + 1}` : ''}`;
  if (!P || P.pace !== pace || P.drop !== drop || saved === false) errors++;
  console.log(`\n${name}: ${end} (${Math.round((Date.now() - t0) / 1000)} s)${saved === null ? '' : saved ? '; the record kept through a save and load at 12:00' : '; RECORD LOST IN A SAVE'}`);
  for (const l of JSON.parse(run('JSON.stringify(ptLines(G.log.pt))'))) console.log('  ' + l);
  rows.push({ name, g, P, end });
  console.log('PTROW ' + JSON.stringify({ name, map: g.map, swap: g.swap, a: g.a, b: g.b, end, P }));
});
// Summary by faction: first combat, first rank-3 power used and first capstone used (time of day, and after first combat), drops and the
// Refineries they destroyed.
console.log(`\n${rules}, ${facArg}, ${mapsArg}: ${rows.length} battles`);
for (const f of [fa, fb]) {
  const sides = rows.flatMap((r) => r.P.sides.map((s, i) => (s === f ? { r, i } : null)).filter(Boolean));
  const fr = (k) => sides.map(({ r, i }) => r.P.first[i][k]);
  console.log(`  ${f}: first rank-3 power ${fr('r3').map((u, j) => (u ? `${u.name} ${mm(u.t)} (+${mm(u.t - sides[j].r.P.combat.t)})` : 'none')).join(', ')}`);
  console.log(`  ${f}: first capstone ${fr('cap').map((u, j) => (u ? `${u.name} ${mm(u.t)} (+${mm(u.t - sides[j].r.P.combat.t)})` : 'none')).join(', ')}`);
  const dr = sides.flatMap(({ r, i }) => r.P.drops.filter((d) => d.side === i)), rf = sides.flatMap(({ r, i }) => r.P.refineries.filter((x) => x.by === i));
  const lost = sides.flatMap(({ r, i }) => r.P.refineries.filter((x) => x.side === i));
  console.log(`  ${f}: drops ${dr.length} (${dr.map((d) => d.n).join(', ') || '-'}); Refineries destroyed by its drops ${rf.length}; its own Refineries lost to drops ${lost.length}`);
  const sk = sides.flatMap(({ r, i }) => (r.P.strikes || []).filter((x) => x.side === i)), n = (k) => sk.filter((x) => x.res === k).length;
  console.log(`  ${f}: strikes at a bridge ${sk.length} (cleared ${n('cleared')}, stalled ${n('stalled')}, crossed anyway ${n('crossed')}, nobody crossing ${n('empty')}${sk.some((x) => !x.res) ? `, unjudged ${sk.filter((x) => !x.res).length}` : ''})`);
}
console.log(`  first combat: ${rows.map((r) => mm(r.P.combat && r.P.combat.t)).join(', ')}`);
console.log(errors ? `FAIL (${errors})` : 'no errors');
process.exit(errors ? 1 : 0);
