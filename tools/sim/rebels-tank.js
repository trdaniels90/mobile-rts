// Rebels: the Scrapjaw light tank (PLAYTEST values), headless. node tools/sim/rebels-tank.js <repo> [seeds] [map]
// 1. Duels: one Scrapjaw against one Allied Light Tank, side by side 7 cells apart, each told to attack the other (seeds runs);
//    for reference the same against a Medium Tank and a Soviet Heavy Tank (the heavier armour that comes later).
// 2. Escort: a Rebel group (2 Mortar Trucks, 4 Militia, 2 Rocket Crews, and either 2 Scrapjaws or the same money in 2
//    Skirmishers and a Rocket Crew) attack-moves on a defending group from 28 cells away. Defenders, by tier: early Allies
//    (2 Light Tanks, 4 Rifle, 1 Rocket), mid Allies (2 Medium Tanks, 4 Rifle, 2 Rocket), Soviet armour (2 Heavy Tanks, 4 Rifle,
//    1 Rocket). Up to 120 s. Per run: who is left, mortars alive, the Scrapjaws' damage (to vehicles and to infantry) and
//    survival, and how much each side's guns did.
// Ends with the tables; a measurement, no PASS or FAIL (except that nothing throws).
// A/B: SJ_HP=270 node tools/sim/rebels-tank.js ... runs it all with the Scrapjaw's health set to 270 (the only change).
const vm = require('vm');
const [root, seedsArg = '6', map = 'bridge'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');

function world(seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', ${seed}, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
    var R = G.teams[0], A = G.teams[1]; R.auto = A.auto = false; R.isAI = A.isAI = false; G.teams.forEach((t) => (t.credits = 0));
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false; G.entities = G.entities.filter((e) => e.alive);
    for (const f of G.fog) f.fill(1);
    ${process.env.SJ_HP ? `UNIT_DEFS.scrapjaw.hp = ${+process.env.SJ_HP};` : ''}
    // open ground: the 40 x 14 cell strip with the fewest blocked cells, away from both bases
    var spot = null, bad0 = 1e9;
    for (let y0 = 4; y0 < MAP - 18; y0 += 2) for (let x0 = 4; x0 < MAP - 44; x0 += 2) {
      let bad = 0; for (let j = 0; j < 14 && bad < bad0; j++) for (let i = 0; i < 40; i++) { const c = idx(x0 + i, y0 + j); if (G.block[c] || G.bld[c] || G.terr[c] === 4 || G.terr[c] === 5 || (G.cliff && G.cliff[c])) bad++; }
      if (G.entities.some((e) => e.kind === 'bld' && Math.hypot(e.cx - x0 - 20, e.cy - y0 - 7) < 26)) bad += 50;
      if (bad < bad0) { bad0 = bad; spot = [x0, y0]; }
    }
    var at = (i, j) => ({ x: (spot[0] + i) * CELL + CELL / 2, y: (spot[1] + j) * CELL + CELL / 2 });
    var DMG = {}; var dm0 = damage;
    damage = function (t, amount, wh, attacker) { const h = t.hp; const r = dm0.apply(this, arguments);
      if (attacker && attacker.type && t.hp !== undefined && h > t.hp) { const k = attacker.type + '>' + (t.cls === 'inf' ? 'inf' : t.kind === 'bld' ? 'bld' : 'veh'); DMG[k] = (DMG[k] || 0) + (h - Math.max(0, t.hp)); }
      return r; };
    0`);
  const step = (sec) => { for (let i = 0; i < sec * 30; i++) ctx.get('update')(1 / 30); };
  return { run, step };
}

function duel(foe, seed, flip) {
  const { run, step } = world(seed);
  run(`var me = addUnit('scrapjaw', R, at(${flip ? 27 : 20}, 7).x, at(0, 7).y), en = addUnit('${foe}', ${foe === 'htank' ? 'G.teams[1]' : 'A'}, at(${flip ? 20 : 27}, 7).x, at(0, 7).y);
    ${foe === 'htank' ? "en.faction = 'soviets';" : ''}
    me.face = me.tface = Math.atan2(en.y - me.y, en.x - me.x); en.face = en.tface = me.face + Math.PI;
    commandAttack([me], en); commandAttack([en], me); 0`);
  let t = 0;
  for (; t < 90 && run('me.alive && en.alive'); t += 0.5) step(0.5);
  return run(`({ foe: '${foe}', seed: ${seed}, won: me.alive && !en.alive, lost: !me.alive && en.alive, t: ${t}, myHp: Math.max(0, Math.round(me.hp)), foeHp: Math.max(0, Math.round(en.hp)), foeMax: en.maxHp })`);
}

const TIERS = {
  early: { f: 'allies', units: ['ltank', 'ltank', 'rifle', 'rifle', 'rifle', 'rifle', 'rocket'] },
  mid: { f: 'allies', units: ['mtank', 'mtank', 'rifle', 'rifle', 'rifle', 'rifle', 'rocket', 'rocket'] },
  heavy: { f: 'soviets', units: ['htank', 'htank', 'rifle', 'rifle', 'rifle', 'rifle', 'rocket'] },
};
function escort(tier, withTanks, seed) {
  const { run, step } = world(seed);
  const T = TIERS[tier];
  const mine = ['mortar', 'mortar', 'militia', 'militia', 'militia', 'militia', 'rcrew', 'rcrew'].concat(withTanks ? ['scrapjaw', 'scrapjaw'] : ['skirm', 'skirm', 'rcrew']);
  run(`G.teams[1].faction = '${T.f}';
    var mine = ${JSON.stringify(mine)}.map((k, i) => { const p = at(2 + (i % 4) * 1.5, 4 + Math.floor(i / 4) * 2); const u = addUnit(k, R, p.x, p.y); u.face = u.tface = 0; return u; });
    var foes = ${JSON.stringify(T.units)}.map((k, i) => { const p = at(32 + (i % 3) * 1.5, 4 + Math.floor(i / 3) * 2.5); const u = addUnit(k, A, p.x, p.y); u.faction = '${T.f}'; u.face = u.tface = Math.PI; return u; });
    var goal = at(33, 7); var tanks = mine.filter((u) => u.type === 'scrapjaw'), morts = mine.filter((u) => u.type === 'mortar');
    for (const u of mine) commandAttackMove([u], goal.x + (u.type === 'mortar' ? -60 : 0), goal.y); 0`);
  let t = 0;
  for (; t < 120 && run('mine.some((u) => u.alive) && foes.some((u) => u.alive)'); t += 1) {
    step(1);
    // the mortars keep to the back: attack the nearest foe once it is in their reach, else follow the group
    run(`for (const m of morts) if (m.alive) { const f = foes.filter((u) => u.alive).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]; if (f && Math.hypot(f.x - m.x, f.y - m.y) < m.def.weapon.range - 8 && m.target !== f) commandAttack([m], f); }
      for (const u of mine) if (u.alive && u.type !== 'mortar' && !u.target && (!u.order || u.order.type !== 'attackMove')) commandAttackMove([u], goal.x, goal.y); 0`);
  }
  return run(`(() => { const sum = (pre) => Math.round(Object.entries(DMG).filter(([k]) => pre.some((p) => k.startsWith(p + '>'))).reduce((s, [, v]) => s + v, 0));
    return { tier: '${tier}', tanks: ${withTanks}, seed: ${seed}, t: ${t}, mineLeft: mine.filter((u) => u.alive).length, foesLeft: foes.filter((u) => u.alive).length,
      foeArmourLeft: foes.filter((u) => u.alive && u.cls === 'veh').length, mortarsAlive: morts.filter((u) => u.alive).length, tanksAlive: tanks.filter((u) => u.alive).length,
      tankToVeh: Math.round(DMG['scrapjaw>veh'] || 0), tankToInf: Math.round(DMG['scrapjaw>inf'] || 0), mortarDmg: sum(['mortar']), rcrewDmg: sum(['rcrew']),
      rebelDmg: sum(['scrapjaw', 'mortar', 'militia', 'rcrew', 'skirm']), foeDmg: sum(${JSON.stringify([...new Set(T.units)])}) }; })()`);
}

const seeds = +seedsArg;
console.log('Duels (Scrapjaw against one tank, 7 cells apart, each attacking the other)');
const D = {};
for (const foe of ['ltank', 'mtank', 'htank']) for (let s = 0; s < seeds; s++) { const r = duel(foe, 5100 + s * 37, s % 2 === 1); (D[foe] = D[foe] || []).push(r); console.log('  ' + JSON.stringify(r)); }
console.log('\nEscort (2 Mortar Trucks, 4 Militia, 2 Rocket Crews, plus 2 Scrapjaws or 2 Skirmishers and a Rocket Crew)');
const E = [];
for (const tier of Object.keys(TIERS)) for (const tanks of [true, false]) for (let s = 0; s < seeds; s++) { const r = escort(tier, tanks, 6100 + s * 41); E.push(r); console.log('  ' + JSON.stringify(r)); }

const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
console.log('\nScrapjaw health ' + (process.env.SJ_HP || '240 (data.js)'));
console.log('Duels           won  lost  draw  avg time  Scrapjaw HP left (of ' + (process.env.SJ_HP || 240) + ')  foe HP left');
for (const [foe, rs] of Object.entries(D)) console.log(`  v ${foe.padEnd(6)}      ${String(rs.filter((r) => r.won).length).padEnd(4)} ${String(rs.filter((r) => r.lost).length).padEnd(5)} ${String(rs.filter((r) => !r.won && !r.lost).length).padEnd(5)} ${avg(rs, (r) => r.t).toFixed(1).padEnd(9)} ${avg(rs, (r) => r.myHp).toFixed(0).padEnd(26)} ${avg(rs, (r) => r.foeHp).toFixed(0)} of ${rs[0].foeMax}`);
console.log('\nEscort  tier   group          Rebels won  foes left (armour)  mortars alive  Scrapjaws alive  Scrapjaw dmg veh / inf  mortar dmg  Rocket Crew dmg  Rebel dmg  foe dmg');
for (const tier of Object.keys(TIERS)) for (const tanks of [true, false]) {
  const rs = E.filter((r) => r.tier === tier && r.tanks === tanks);
  console.log(`        ${tier.padEnd(6)} ${(tanks ? '2 Scrapjaws' : '2 Skirm + RC').padEnd(14)} ${(rs.filter((r) => !r.foesLeft).length + '/' + rs.length).padEnd(11)} ${avg(rs, (r) => r.foesLeft).toFixed(1)} (${avg(rs, (r) => r.foeArmourLeft).toFixed(1)})${' '.repeat(10)} ${avg(rs, (r) => r.mortarsAlive).toFixed(1).padEnd(14)} ${tanks ? avg(rs, (r) => r.tanksAlive).toFixed(1).padEnd(16) : '-'.padEnd(16)} ${tanks ? (avg(rs, (r) => r.tankToVeh).toFixed(0) + ' / ' + avg(rs, (r) => r.tankToInf).toFixed(0)).padEnd(23) : '-'.padEnd(23)} ${avg(rs, (r) => r.mortarDmg).toFixed(0).padEnd(11)} ${avg(rs, (r) => r.rcrewDmg).toFixed(0).padEnd(16)} ${avg(rs, (r) => r.rebelDmg).toFixed(0).padEnd(10)} ${avg(rs, (r) => r.foeDmg).toFixed(0)}`);
}
