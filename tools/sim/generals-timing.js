// General Rank timings, headless: computer against computer (Hard), every pairing of Allies, Soviets and Rebels, up to 25 minutes.
// node tools/sim/generals-timing.js <repo> [seeds] [map]
// Per side: first armour (the first armed vehicle it fields, not an Ore Truck), first promotion (General rank 2), first strike
// (its first damaging command power: bombs, barrages, close air support, suppression), first capstone (its first rank-5 choice
// bought), the rank and XP at the end, kills by powers. A measurement of the computer's play: no PASS or FAIL (except that nothing throws).
const vm = require('vm');
const [root, seedsArg = '2', map = 'bridge'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const STRIKES = ['bomb', 'cas', 'barrage', 'saturate', 'suppress'];
const rows = [];
let thrown = 0;
for (const [a, b] of [['allies', 'soviets'], ['allies', 'rebels'], ['soviets', 'rebels']]) for (let s = 0; s < +seedsArg; s++) {
  const seed = 4100 + s * 61, ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  run(`newWorld('${a}', 'hard', ${seed}, 0, false, '${map}', [{ faction: '${a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${b}', ally: 1, ai: true, diff: 'hard' }]);
    G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
    var T = G.teams.map(() => ({ armour: null, strike: null }));
    var lp = launchPower; launchPower = function (team, key) { const r = lp.apply(this, arguments); if (r && ${JSON.stringify(STRIKES)}.includes(key) && T[team.id].strike === null) T[team.id].strike = [G.t, key]; return r; };
    var au = addUnit; addUnit = function (type, team) { const u = au.apply(this, arguments); const d = UNIT_DEFS[type]; if (d && d.cls === 'veh' && !d.harvester && (d.weapon || d.weapon2) && !d.scripted && T[team.id] && T[team.id].armour === null && G.t > 1) T[team.id].armour = [G.t, type]; return u; };
    0`);
  let err = null;
  try { for (let i = 0; i < 30 * 60 * 25 && !run('!!G.over'); i++) ctx.get('update')(1 / 30); } catch (e) { err = e.message; thrown++; }
  const r = JSON.parse(run(`JSON.stringify(G.teams.map((t, i) => { const g = genOf(t), cap = g.log.find((l) => l.id && GEN_TREE[t.faction].find((n) => n.id === l.id).rank === 5), pro = g.log.find((l) => l.rank === 2 && !l.id);
    return { f: t.faction, armour: T[i].armour, promo: pro ? pro.t : null, strike: T[i].strike, capstone: cap ? [cap.t, cap.id] : null, rank: g.rank, xp: Math.round(g.xp), pk: g.pk, spent: g.spent }; }))`));
  const end = run(`G.over ? 'won by ' + G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') + ' at ' + Math.round(G.over.t) + ' s' : 'no result at ' + Math.round(G.t) + ' s'`);
  console.log(`${a} v ${b} seed ${seed}: ${end}${err ? ' ERROR ' + err : ''}`);
  for (const x of r) { console.log('  ' + JSON.stringify(x)); rows.push(x); }
}
const mmss = (t) => (t === null || t === undefined ? '-' : `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`);
const med = (a) => { const v = a.filter((x) => x !== null && x !== undefined).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : null; };
console.log('\nfaction   sides  first armour (median)  first promotion  first strike  first capstone  reached rank 5');
for (const f of ['allies', 'soviets', 'rebels']) {
  const rs = rows.filter((x) => x.f === f);
  console.log(`${f.padEnd(9)} ${String(rs.length).padEnd(6)} ${mmss(med(rs.map((x) => x.armour && x.armour[0]))).padEnd(22)} ${mmss(med(rs.map((x) => x.promo))).padEnd(16)} ${mmss(med(rs.map((x) => x.strike && x.strike[0]))).padEnd(13)} ${mmss(med(rs.map((x) => x.capstone && x.capstone[0]))).padEnd(15)} ${rs.filter((x) => x.rank === 5).length}/${rs.length}`);
}
console.log(thrown ? `ERRORS: ${thrown}` : 'no errors');
process.exitCode = thrown ? 1 : 0;
