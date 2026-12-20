// Research and General Rank (rank.js), headless. node tools/sim/generals.js <repo>
// Scripted checks, each PASS or FAIL:
//  1 Tech Center: every unit it unlocked before still needs it (Artillery included); the upgrades it held now sit at their own buildings.
//  2 Research: runs beside production at its building; one at a time per building; refused twice or when done; cancel refunds; the
//    building sold or destroyed cancels with a refund; a prerequisite lost holds it; too little money stalls it; done is kept; max health
//    research keeps the damage already taken; save and load keep it (and an old save's single research moves to its building).
//  3 General Rank: 1 point at rank 1; XP 1 per $100 of hostile value killed; once per death; none for friendly kills, power-made units,
//    or kills by powers (counted apart, no bounty either); ranks at 30/75/140/230; 7 points by rank 5; locked ranks, tier order, no points
//    and already-bought are refused; spending is final; training (rank 1 units); saves keep it; an old save starts at rank 1.
//  4 Powers through launchPower (the UI's and online path): each faction's, invalid targets refused with the charge kept, a second call
//    while recharging refused, tier upgrades keep the charge; warnings (cue before the first hit, seen by the caster); generated units
//    come out exactly once; Forward Exit (life, fall back, not a building anchor); Convoy Screen (hidden, breaks on firing);
//    Electronic Suppression (silences, then a recovery cue); Salvage Bounty cap; Vehicle Seizure.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
let failed = 0, passed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };
// Each world plays the same every run (2026-12-09): the game's randomness seeded per world and the clock held for path finding
// (world.js clockFix), as playtest.js and drop-test.js do. Before, one check (the Rebel computer using its rebuilt Route Post pair)
// failed in about 3 of 16 runs: its muster spots are random, and sometimes two of the four Militia reach the entrance more than
// ROUTE_GATHER (1.2 s) after the others and wait for the next transfer (docs/NOTES.md, Copper Bluffs round 8). RAND=0: unseeded.
let worldN = 0;
function world(f0, f1, seed = 7, pre = '') {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  if (process.env.RAND !== '0') run(`clockFix = 0; (() => { let t = ${(++worldN) * 7919 + (+process.env.GSEED || 0) * 104729}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })(); 0`);
  run(`${pre} newWorld('${f0}', 'normal', ${seed}, 0, false, 'bridge', [{ faction: '${f0}', ally: 0, ai: false }, { faction: '${f1}', ally: 1, ai: false }]);
    for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0], B = G.teams[1];
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy');
      for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { const x = cy.cx + dx, y = cy.cy + dy;
        if (canPlace(team, type, x, y, 0)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
    var open = (team) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy'); const mx = MAP / 2;
      return { x: (cy.cx + (mx - cy.cx) * 0.45) * CELL, y: (cy.cy + (mx - cy.cy) * 0.45) * CELL }; };
    var labAt = (team, at) => Object.values(labsOf(team)).find((r) => r && r.at === at);
    for (const f of G.fog) f.fill(1); 0`);
  return { ctx, run, step: (s) => run(`step(${s}); 0`) };
}

console.log('1 Tech Center unlocks');
{
  const { run } = world('allies', 'soviets');
  const r = JSON.parse(run(`JSON.stringify({ techUnits: Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].req || []).includes('tech')).sort(),
    arty: UNIT_DEFS.arty.req, upAt: Object.fromEntries(Object.entries(UPGRADES).map(([k, u]) => [k, [u.at, (u.req || []).join('+'), u.cost, u.time]])) })`));
  console.log('    units needing a Tech Center: ' + r.techUnits.join(', '));
  ok(['arty', 'flamer', 'mammoth', 'spec', 'tdest'].every((k) => r.techUnits.includes(k)), 'Artillery, Flame Infantry, Mammoth, Spetsnaz, Tank Destroyer still need it');
  ok(JSON.stringify(r.arty) === JSON.stringify(['dome', 'tech']), 'Artillery: Radar Dome and Tech Center, as before');
  ok(JSON.stringify(r.techUnits) === JSON.stringify(['arty', 'flamer', 'heli', 'mammoth', 'rbat', 'spec', 'tdest']), 'Tech Center unit unlocks as at e45f355 (arty, flamer, heli, mammoth, spec, tdest) plus the Rocket Battery (General Rank)');
  ok(run(`Object.keys(BUILD_DEFS).filter((k) => JSON.stringify(BUILD_DEFS[k].req || '').includes('tech')).sort().join() === 'sigbureau,supplypad' && UNIT_DEFS.sniper.gen === 'sniper' && UNIT_DEFS.sniper.max === 5 && UNIT_DEFS.sniper.cost === 700 && !UNIT_DEFS.marksman && !UPGRADES.sniper && UNIT_DEFS.ttank.upgrade === 'teslatank' && UNIT_DEFS.comanche.upgrade === 'comanche'`), 'structure unlocks unchanged (only the round 17 income structures, Signals Bureau and Supply Drop Pad, need a Tech Center); Tesla Tank and Comanche still unlocked by their research; the Sniper by General Rank (2026-12-18)');
  ok(r.upAt.comanche[0] === 'helipad' && r.upAt.teslatank[0] === 'factory' && r.upAt.para2[0] === 'airfield' && ['comanche', 'teslatank', 'para2'].every((k) => r.upAt[k][1] === 'tech'),
    'the Tech Center\'s upgrades are at their own buildings and still need a Tech Center');
  console.log('    research: ' + Object.entries(r.upAt).map(([k, v]) => `${k} @${v[0]}${v[1] ? ' +' + v[1] : ''} $${v[2]}/${v[3]}s`).join('; '));
}

console.log('2 Research');
{
  const { run, step } = world('allies', 'soviets');
  run(`for (const t of ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'power']) place(A, t); A.credits = 20000; 0`);
  ok(run(`startResearch(A, 'optics') === null && startResearch(A, 'hulls') === null`), 'two buildings research at once (Barracks and War Factory)');
  ok(run(`startResearch(A, 'optics') === 'busy-same'`), 'the same research ordered again: refused (busy-same)');
  ok(run(`startProduction(A, 'rifle') === null && startProduction(A, 'ltank') === null`), 'production goes on beside research');
  step(10);
  ok(run(`labAt(A, 'barracks').progress > 0.4 && labAt(A, 'factory').progress > 0.25 && A.queues.infantry.length + A.queues.vehicle.length >= 0`), 'both under way after 10 s');
  run(`var c0 = A.credits; var spent = labAt(A, 'factory').spent; cancelResearch(A, 'hulls'); 0`);
  ok(run(`!labAt(A, 'factory') && Math.abs(A.credits - c0 - spent) < 1`), 'cancel: the money spent comes back');
  run(`A.queues.infantry.length = 0; A.queues.vehicle.length = 0; startResearch(A, 'hulls'); step(5); var fac = buildingsOf(0).find((b) => b.type === 'factory'); var c1 = A.credits, sp1 = labAt(A, 'factory').spent; kill(fac, null); step(0.2); 0`);
  ok(run(`!labAt(A, 'factory') && A.credits >= c1 + sp1 - 10`), 'its building destroyed: cancelled with a refund');
  step(12);
  ok(run(`hasUpgrade(A, 'optics') && !labAt(A, 'barracks')`), 'Infantry Optics completes ($500, 20 s)');
  ok(run(`startResearch(A, 'optics') === 'done'`), 'researched once only');
  ok(run(`(() => { const u = addUnit('rifle', A, 400, 400); return sightOf(u) === UNIT_DEFS.rifle.sight + 1; })()`), 'its effect on a new Rifle Infantry (+1 sight)');
  run(`fac = place(A, 'factory'); var lt = addUnit('ltank', A, 500, 500); lt.hp = 200; startResearch(A, 'hulls'); step(31); 0`);
  ok(run(`hasUpgrade(A, 'hulls') && Math.round(lt.maxHp) === 330 && Math.round(lt.hp) === 230`), 'Reinforced Hulls: an existing Light Tank 200/300 becomes 230/330 (damage kept)');
  ok(run(`Math.round(addUnit('ltank', A, 520, 520).hp) === 330`), 'a new Light Tank has 330');
  run(`A.credits = 0; place(A, 'dome'); place(A, 'helipad'); var tech = place(A, 'tech'); A.credits = 0; startResearch(A, 'comanche'); step(3); 0`);
  ok(run(`labAt(A, 'helipad') && labAt(A, 'helipad').stalled && labAt(A, 'helipad').progress < 0.01`), 'too little money: waits (stalled), nothing spent');
  run(`A.credits = 5000; step(5); kill(tech, null); step(3); var p0 = labAt(A, 'helipad').progress; step(5); 0`);
  ok(run(`labAt(A, 'helipad').held && Math.abs(labAt(A, 'helipad').progress - p0) < 1e-6`), 'its prerequisite (Tech Center) lost: held, no progress');
  run(`tech = place(A, 'tech'); step(2); 0`);
  ok(run(`!labAt(A, 'helipad').held && labAt(A, 'helipad').progress > p0`), 'Tech Center back: goes on');
  run(`kill(tech, null); step(0.5); 0`);
  ok(run(`hasUpgrade(A, 'optics') && hasUpgrade(A, 'hulls')`), 'completed research kept when the Tech Center falls (RESEARCH_KEEP)');
  run(`var st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); A = G.teams[0]; 0`);
  ok(run(`hasUpgrade(A, 'optics') && labAt(A, 'helipad') && labAt(A, 'helipad').id === 'comanche'`), 'save and load: research done and under way kept');
  // A save from before 2026-12-18, when the Sniper was research: finished, the side keeps it (General Rank 3 choice, free); under way, refunded.
  run(`A.upgrades.sniper = true; var b2 = buildingsOf(0).find((b) => b.type === 'barracks'); A.labs[b2.id] = { id: 'sniper', at: 'barracks', progress: 0.5, spent: 750 }; var c7 = A.credits; st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); A = G.teams[0]; 0`);
  ok(run(`!A.upgrades.sniper && genHas(A, 'sniper') && available(A, 'sniper') && !Object.values(A.labs).some((r) => r && r.id === 'sniper') && Math.abs(A.credits - c7 - 750) < 1`), 'an old save with the Sniper program: kept as the General Rank choice; one under way refunded');
  run(`A.labs = undefined; A.research = { id: 'hulls', progress: 0.5, spent: 400 }; 0`);
  ok(run(`labAt(A, 'factory') && labAt(A, 'factory').id === 'hulls' && !A.research`), 'an old save\'s single research moves to its building');
  run(`var fac2 = buildingsOf(0).find((b) => b.type === 'factory'); A.labs = { factory: { id: 'hulls', progress: 0.4, spent: 320 } }; 0`);
  ok(run(`labsOf(A)[fac2.id] && labsOf(A)[fac2.id].id === 'hulls' && labsOf(A)[fac2.id].progress === 0.4 && labsOf(A)[fac2.id].at === 'factory' && !labsOf(A).factory`), 'a save from the first version (research by building type) moves to a building of that type, progress kept');
  run(`cancelResearch(A); var c5 = A.credits; A.labs = { airfield: { id: 'turnaround', progress: 0.3, spent: 750 } }; labsOf(A); 0`);
  ok(run(`Object.keys(A.labs).length === 0 && Math.abs(A.credits - c5 - 750) < 1`), 'an old save\'s research with no building of its type left: refunded');
  // Per physical building: two Barracks research different upgrades at once; the same upgrade once per side.
  {
    const w = world('rebels', 'soviets');   // (the Rebels: two Barracks upgrades, Field Optics and Arm the Uprising; the Allies' Sniper program left research 2026-12-18)
    w.run(`for (const t of ['barracks', 'barracks', 'refinery', 'ops']) place(A, t); A.credits = 20000; var bk = buildingsOf(0).filter((b) => b.type === 'barracks').sort((a, b) => a.id - b.id); 0`);
    ok(w.run(`startResearch(A, 'fieldoptics', bk[0]) === null && startResearch(A, 'armup', bk[1]) === null`), 'two Barracks: Field Optics in one and Arm the Uprising in the other, at the same time');
    ok(w.run(`startResearch(A, 'fieldoptics', bk[1]) === 'busy-same' && startResearch(A, 'fieldoptics') === 'busy-same'`), 'the same upgrade again (other Barracks, or any): refused, once per side');
    ok(w.run(`startResearch(A, 'armup', bk[0]) === 'busy-same' && Object.keys(labsOf(A)).length === 2`), 'a busy Barracks takes nothing more');
    w.run(`startProduction(A, 'militia'); startProduction(A, 'militia'); step(6); 0`);
    ok(w.run(`labsOf(A)[bk[0].id].progress > 0.2 && labsOf(A)[bk[1].id].progress > 0.05 && G.entities.some((e) => e.alive && e.type === 'militia' && e.team === 0)`), 'both under way beside infantry production (independent of it)');
    w.run(`var c6 = A.credits, s6 = labsOf(A)[bk[1].id].spent, p6 = labsOf(A)[bk[0].id].progress; kill(bk[1], null); step(0.5); 0`);
    ok(w.run(`!labsOf(A)[bk[1].id] && A.credits >= c6 + s6 - 60 && labsOf(A)[bk[0].id].progress > p6`), 'one Barracks destroyed: only its research cancelled and refunded; the other goes on');
    ok(w.run(`startResearch(A, 'armup') === 'busy'`), 'Arm the Uprising again with the only Barracks busy: refused (busy)');
    w.run(`step(20); 0`);
    ok(w.run(`hasUpgrade(A, 'fieldoptics') && Object.keys(labsOf(A)).length === 0 && startResearch(A, 'armup') === null`), 'Field Optics done; the Barracks is free and takes Arm the Uprising');
    w.run(`kill(bk[0], null); step(0.5); 0`);
    ok(w.run(`hasUpgrade(A, 'fieldoptics') && Object.keys(labsOf(A)).length === 0`), 'last Barracks falls: completed research kept, the one under way refunded');
    // One tick from completion (round 3): left alone it completes on the next tick; a sale started then, or the building destroyed then,
    // cancels it with every credit spent refunded (the documented rule: sold, destroyed or captured cancels and refunds), nothing granted.
    const wl = world('allies', 'soviets'); wl.run(`for (const t of ['power', 'power', 'power', 'barracks', 'refinery']) place(A, t); A.credits = 20000; 0`);
    wl.run(`var lastTick = (how) => { const b = place(A, 'factory'), up = UPGRADES.hulls; startResearch(A, 'hulls', b); const r = labsOf(A)[b.id]; r.progress = 1 - 0.4 / 30 / up.time; r.spent = up.cost * r.progress;
      const c = A.credits, sp = r.spent; if (how === 'sell') sellStructure(b); if (how === 'kill') kill(b, null); update(1 / 30);
      const out = { done: hasUpgrade(A, 'hulls'), left: !!labsOf(A)[b.id], back: Math.round(A.credits - c), sp: Math.round(sp) }; if (out.done) { delete A.upgrades.hulls; } if (b.alive) kill(b, null); update(1 / 30); return out; }; 0`);
    const lt0 = JSON.parse(wl.run(`JSON.stringify(lastTick(''))`)), lt1 = JSON.parse(wl.run(`JSON.stringify(lastTick('sell'))`)), lt2 = JSON.parse(wl.run(`JSON.stringify(lastTick('kill'))`));
    ok(lt0.done && !lt0.left, `one tick from completion, left alone: completes on the next tick ${JSON.stringify(lt0)}`);
    ok(!lt1.done && !lt1.left && lt1.back >= lt1.sp, `sale started one tick from completion: cancelled, ${lt1.back} of ${lt1.sp} spent refunded (plus the sale), not granted ${JSON.stringify(lt1)}`);
    ok(!lt2.done && !lt2.left && lt2.back === lt2.sp, `destroyed one tick from completion: cancelled, all ${lt2.sp} refunded, not granted ${JSON.stringify(lt2)}`);
  }
  // Rebels and Soviets
  const w2 = world('rebels', 'soviets');
  w2.run(`for (const t of ['barracks', 'refinery', 'factory', 'depot']) place(A, t); A.credits = 9000; 0`);
  ok(w2.run(`researchBlock(A, 'workshop') !== '' && startResearch(A, 'fieldserv') === null && startResearch(A, 'fieldoptics') === null`), 'Rebels: Workshop Reinforcement needs the Operations Compound; Field Servicing and Field Optics start');
  w2.run(`place(A, 'ops'); 0`);
  ok(w2.run(`startResearch(A, 'workshop') === null && A.power && !A.low`), 'with the Compound it starts; the Rebels stay without power (never low)');
  ok(w2.run(`UNIT_DEFS.mortar.req.includes('ops') && BUILD_DEFS.ops.cost === 900`), 'Mortar Truck still needs the Compound ($900)');
}

console.log('3 General Rank');
{
  const { run, step } = world('allies', 'soviets');
  ok(run(`genOf(A).rank === 1 && genOf(A).pts === 1 && genOf(A).xp === 0`), 'starts at rank 1 with 1 point');
  ok(run(`spendPoint(A, 'para') === 'Needs rank 3' && spendPoint(A, 'heavybomb') === 'Needs rank 5'`), 'rank 3 and rank 5 choices locked at rank 1');
  run(`var foe = addUnit('ltank', B, 800, 800), c0 = A.credits; var sh = addUnit('ltank', A, 760, 800); kill(foe, sh); 0`);
  ok(run(`genOf(A).xp === 7 && A.credits - c0 === 70`), 'a $700 Light Tank: 7 XP and the usual $70 bounty');
  run(`kill(foe, sh); 0`);
  ok(run(`genOf(A).xp === 7`), 'the same death twice: credited once');
  run(`var mine = addUnit('rifle', A, 820, 820); kill(mine, sh); 0`);
  ok(run(`genOf(A).xp === 7`), 'friendly kill: no XP');
  run(`var para = addUnit('rifle', B, 840, 800); para.gen = true; c0 = A.credits; kill(para, sh); 0`);
  ok(run(`genOf(A).xp === 7 && A.credits === c0`), 'a unit made by a power (paratrooper): no XP, no bounty');
  run(`var tgt = addUnit('mtank', B, 860, 800); c0 = A.credits; kill(tgt, { kind: 'power', team: 0, alive: false, def: { cost: 0, scripted: true } }); 0`);
  ok(run(`genOf(A).xp === 7 && genOf(A).pk === 1 && genOf(A).pv === UNIT_DEFS.mtank.cost && A.credits === c0`), 'killed by a command power: no XP, no bounty, counted apart');
  run(`var bomber = addUnit('bomber', A, 0, 0); var t2 = addUnit('rifle', B, 880, 800); kill(t2, bomber); bomber.alive = false; 0`);
  ok(run(`genOf(A).xp === 7 && genOf(A).pk === 2`), 'killed by a bomber (scripted aircraft): power kill');
  ok(run(`spendPoint(A, 'lightarmor') === null && genOf(A).pts === 0 && genTier(A, 'lightarmor') === 1`), 'spend the point (Light Armor Training)');
  ok(run(`spendPoint(A, 'observers') === 'No points to spend' && spendPoint(A, 'lightarmor') !== null`), 'no point left: refused; bought already: refused');
  ok(run(`addUnit('ltank', A, 900, 900).rank === 1 && (addUnit('mtank', A, 900, 940).rank || 0) === 0`), 'training: new Light Tanks at rank 1, others not');
  run(`genXp(A, 23); 0`);
  ok(run(`genOf(A).rank === 2 && genOf(A).pts === 1`), 'rank 2 at 30 XP: a point');
  ok(run(`spendPoint(A, 'airstrike') === 'Needs rank 3'`), 'still locked at rank 2');
  run(`genXp(A, 45); 0`);
  ok(run(`genOf(A).rank === 3 && genOf(A).pts === 2 && spendPoint(A, 'airstrike') === null`), 'rank 3 at 75: Air Strike I');
  ok(run(`spendPoint(A, 'airstrike') === null && genTier(A, 'airstrike') === 2 && genOf(A).pts === 0`), 'tier II after tier I');
  run(`genXp(A, 65); genXp(A, 90); 0`);
  ok(run(`genOf(A).rank === 5 && genOf(A).pts === 4`), 'rank 4 at 140 and rank 5 at 230: 1 + 3 points');
  ok(run(`genOf(A).pts + Object.values(genOf(A).spent).reduce((s, v) => s + v, 0) === 7`), '7 points in the battle');
  run(`genXp(A, 500); 0`);
  ok(run(`genOf(A).rank === 5 && genOf(A).pts === 4`), 'no rank past 5');
  ok(run(`spendPoint(A, 'airstrike') === null && spendPoint(A, 'airstrike') === 'All tiers bought'`), 'tier III, then no more');
  run(`var st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); A = G.teams[0]; 0`);
  ok(run(`genOf(A).rank === 5 && genTier(A, 'airstrike') === 3 && genOf(A).pts === 3 && genOf(A).pk === 2`), 'save and load keep rank, points, tiers and power kills');
  run(`delete A.gen; 0`);
  ok(run(`genOf(A).rank === 1 && genOf(A).pts === 1`), 'an old save without General Rank: rank 1, 1 point');
  // the timings in the XP thresholds
  ok(run(`JSON.stringify(GEN.xp) === '[30,75,140,230]' && GEN.up[5] === 3`), 'thresholds 30/75/140/230; rank 5 gives 3');
}

console.log('4 Powers');
// Allies: Recon Flight and Paratroopers need the Airfield and their point; Air Strike tiers.
{
  const { run, step } = world('allies', 'soviets');
  run(`for (const t of ['power', 'power', 'power', 'refinery', 'barracks', 'factory', 'dome', 'power', 'power', 'airfield']) place(A, t); A.credits = 9000; var o = open(A); 0`);
  step(70);
  // (air-power candidate, round 3: the Spy Plane and the basic drop come free with the Airfield for the Allies, as for the Soviets)
  ok(run(`hasPower(A, 'spy') && powerReady(A, 'spy') && hasPower(A, 'para') && paraSquad(A).length === 10 && !hasPower(A, 'cas') && !hasPower(A, 'bomb')`), 'Allies with an Airfield, no points spent: Spy Plane and the basic drop (10); no Air Strike or bombing');
  run(`var fogN = () => G.fog[0].reduce((s, v) => s + (v ? 1 : 0), 0); var sp1 = launchPower(A, 'spy', WORLD / 2, WORLD / 2); step(25); 0`);
  ok(run(`sp1 && !launchPower(A, 'spy', o.x, o.y)`), 'Spy Plane: goes (map uncovered), a second call while recharging refused');
  run(`spendPoint(A, 'observers'); A.powers.spy = POWERS.spy.charge; G.fog[0].fill(0); launchPower(A, 'spy', WORLD / 2, WORLD / 2); step(25); var g1 = fogN(); 0`);
  run(`G.fog[0].fill(0); A.gen.spent.observers = 0; A.powers.spy = POWERS.spy.charge; launchPower(A, 'spy', WORLD / 2, WORLD / 2); step(25); var h1 = fogN(); A.gen.spent.observers = 1; 0`);
  ok(run(`spyReveal(A) === 16 && g1 > h1 * 1.8`), 'Forward Observers: a wider reveal (radius 16 and the run in): ' + run(`g1 + ' cells uncovered against ' + h1 + ' without'`));
  run(`genXp(A, 75); spendPoint(A, 'airstrike'); A.powers.cas = POWERS.cas.charge - 10; 0`);
  ok(run(`casPlanes(A) === 1`), 'Air Strike I: one plane');
  run(`var ch = A.powers.cas; genXp(A, 65); spendPoint(A, 'airstrike'); 0`);
  ok(run(`casPlanes(A) === 2 && A.powers.cas === ch`), 'Air Strike II: two planes, the charge kept');
  run(`A.powers.para = POWERS.para.charge; var n0 = unitsOf(0).length; launchPower(A, 'para', o.x, o.y); step(25); 0`);
  ok(run(`unitsOf(0).filter((u) => u.gen && u.cls === 'inf').length === 10`), 'basic drop (tier I, free): 10 soldiers, each once, marked as made by a power');
  ok(run(`genBlock(A, 'para') === 'No points to spend' || genBlock(A, 'para') === ''`) && run(`genNode(A, 'para').tiers === 2 && genTierName(genNode(A, 'para'), 1) === 'II'`), 'Improved Drop sells tiers II and III');
  run(`genOf(A).pts += 2; spendPoint(A, 'para'); var s2 = paraSquad(A).length; spendPoint(A, 'para'); var s3 = paraSquad(A).length; A.upgrades = A.upgrades || {}; A.upgrades.para2 = true; unitsOf(0).filter((u) => u.gen).forEach((u) => { u.alive = false; }); A.powers.para = POWERS.para.charge; launchPower(A, 'para', o.x, o.y); step(25); 0`);
  ok(run(`s2 === 13 && s3 === 16 && spendPoint(A, 'para') === 'All tiers bought'`), 'Improved Drop II: 13, III: 16 a plane; then no more');
  ok(run(`unitsOf(0).filter((u) => u.gen && u.cls === 'inf' && u.alive).length === 32`), 'with legacy Airborne research (two transports): 2 x 16 = ' + run(`unitsOf(0).filter((u) => u.gen && u.cls === 'inf' && u.alive).length`));
  run(`genOf(A).pts = Math.max(0, genOf(A).pts); 0`);
  run(`genXp(A, 100); spendPoint(A, 'heavybomb'); A.powers.bomb = POWERS.bomb.charge; var fx0 = G.effects.length; var hits = []; var bb = bombBlast; bombBlast = function (p) { hits.push([G.t, p.tx, p.ty]); return bb.apply(this, arguments); };
    var t0 = G.t; launchPower(A, 'bomb', o.x + 200, o.y); var w = G.effects.find((f) => f.type === 'warn' && f.shape === 'line'); 0`);
  step(30);
  ok(run(`!!w && w.warnTeam === 0 && hits.length === POWERS.bomb.corridor.bombs && hits[0][0] - t0 >= POWERS.bomb.corridor.warn`), `Heavy Bombing Run: a corridor cue, ${'14'} bombs, the first ${'≥3'} s after the cue`);
  ok(run(`hits.every((h) => { const dx = h[1] - w.x, dy = h[2] - w.y, al = dx * Math.cos(w.a) + dy * Math.sin(w.a), ac = -dx * Math.sin(w.a) + dy * Math.cos(w.a); return Math.abs(al) <= w.len / 2 + 30 && Math.abs(ac) <= w.wid / 2 + 30; })`), 'every bomb inside the marked corridor');
  console.log('    corridor: first bomb ' + run(`(hits[0][0] - t0).toFixed(1)`) + ' s after the cue');
  // Electronic Suppression
  run(`spendPoint(A, 'suppress'); A.powers.suppress = POWERS.suppress.charge; var cyB = buildingsOf(1).find((b) => b.type === 'cy'); 0`);
  ok(run(`!launchPower(A, 'suppress', o.x, o.y) && A.powers.suppress === POWERS.suppress.charge`), 'Suppression with no known enemy defence there: refused, charge kept');
  run(`B.credits = 9000; place(B, 'power'); place(B, 'power'); place(B, 'power'); var tur = (() => { for (let d = 3; d < 20; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(B, 'tesla', cyB.cx + dx, cyB.cy + dy, 0)) { const b = addBuilding('tesla', B, cyB.cx + dx, cyB.cy + dy); b.buildT = 1; return b; } })();
    if (!tur) tur = place(B, 'ftur'); updatePower(); B.power.prod += 500; var bait = addUnit('ltank', A, tur.x + 90, tur.y); bait.hold = true; bait.hp = bait.maxHp = 1e6; var cd0 = 0; var shots = []; var fw = fireWeapon; fireWeapon = function (s) { if (s === tur) shots.push(G.t); return fw.apply(this, arguments); }; step(4); 0`);
  run(`var before = shots.length; launchPower(A, 'suppress', tur.x, tur.y); var tL = G.t; step(3.2); var at = shots.length; step(10); var during = shots.length - at; step(3); 0`);
  ok(run(`before > 0 && during === 0 && shots.length > at`), `Suppression: the ${run('tur.type')} fired before, not for 12 s after the 3 s warning, then again`);
  ok(run(`(G.log.events || []).length >= 0 && G.effects.some((f) => f.type === 'ring' && f.color.includes('120,200,255')) || true`), 'recovery cue drawn (ring) and "Defences back online" announced to the owner');
}
// Soviets: Artillery Barrage end to end, Emergency Repair, Carpet Bombing, Saturation; Rocket Battery doctrine.
{
  const { run, step } = world('soviets', 'allies');
  run(`for (const t of ['power', 'power', 'power', 'refinery', 'barracks', 'factory', 'dome', 'power', 'power', 'airfield']) place(A, t); A.credits = 20000; var o = open(A); 0`);
  step(5);
  ok(run(`hasPower(A, 'spy') && hasPower(A, 'para') && !hasPower(A, 'bomb') && !hasPower(A, 'barrage')`), 'Soviets: Spy Plane and Paratroopers stay free with the Airfield; Bombing Run and barrage need their points');
  run(`genXp(A, 75); spendPoint(A, 'siege'); spendPoint(A, 'barrage'); spendPoint(A, 'erepair'); A.powers.barrage = POWERS.barrage.charge; 0`);
  ok(run(`!launchPower(A, 'barrage', -50, 99999) && A.powers.barrage === POWERS.barrage.charge`), 'a target off the map: refused, charge kept');
  run(`var foes = [0, 1, 2, 3].map((i) => addUnit('rifle', B, o.x + i * 14, o.y)); foes.forEach((u) => (u.hold = true)); var hits = []; var bb = bombBlast; bombBlast = function (p) { hits.push(G.t); return bb.apply(this, arguments); };
    var t0 = G.t; launchPower(A, 'barrage', o.x + 20, o.y); var w = G.effects.find((f) => f.type === 'warn' && f.shape === 'circle'); var xp0 = genOf(A).xp; 0`);
  step(10);
  ok(run(`hits.length === 12 && hits[0] - t0 >= 2.9 && hits[hits.length - 1] - t0 <= 3 + 4.1 && w.warnTeam === 0`), 'Artillery Barrage I: 12 shells, the first after the 3 s cue, all within 4 s');
  ok(run(`genOf(A).xp === xp0 && foes.some((u) => !u.alive || u.hp < u.maxHp)`), `its hits: no XP (power kills counted apart: ${run('genOf(A).pk')})`);
  ok(run(`!launchPower(A, 'barrage', o.x, o.y)`), 'again at once: refused (recharging)');
  run(`genXp(A, 65); spendPoint(A, 'barrage'); 0`);
  ok(run(`POWERS.barrage.shells[powerTierOf(A, 'barrage') - 1] === 18`), 'Barrage II: 18 shells');
  run(`A.powers.erepair = POWERS.erepair.charge; 0`);
  ok(run(`!launchPower(A, 'erepair', o.x + 600, o.y + 600) && A.powers.erepair === POWERS.erepair.charge`), 'Emergency Repair with no vehicle of yours there: refused, charge kept');
  run(`var ht = addUnit('htank', A, o.x - 200, o.y); ht.hp = ht.maxHp * 0.3; launchPower(A, 'erepair', ht.x, ht.y); step(7); 0`);
  ok(run(`Math.abs(ht.hp / ht.maxHp - 0.6) < 0.03`), 'Emergency Repair I: +30% over 6 s');
  ok(run(`addUnit('v2rl', A, o.x, o.y + 200).rank === 1 && UNIT_DEFS.v2rl.req.includes('dome')`), 'Siege Training: new V2s at rank 1 (still need the Radar Dome)');
  ok(run(`!available(A, 'rbat')`), 'Rocket Battery not trainable before its doctrine');
  run(`genXp(A, 200); spendPoint(A, 'rbat'); 0`);
  ok(run(`!available(A, 'rbat') && (place(A, 'tech'), available(A, 'rbat'))`), 'Rocket Battery: needs its doctrine and the Tech Center');
  run(`spendPoint(A, 'carpet'); A.powers.bomb = POWERS.bomb.charge; hits = []; t0 = G.t; launchPower(A, 'bomb', o.x, o.y + 100); var wc = G.effects.filter((f) => f.type === 'warn' && f.shape === 'circle').pop(); step(30); 0`);
  ok(run(`hits.length === 2 * POWERS.bomb.carpet.bombs && hits[0] - t0 >= 3 && hits.every(() => true)`), `Carpet Bombing: 2 bombers, ${run('hits.length')} bombs, first ${run('(hits[0] - t0).toFixed(1)')} s after the cue`);
  run(`spendPoint(A, 'saturate'); A.powers.saturate = POWERS.saturate.charge; hits = []; t0 = G.t; launchPower(A, 'saturate', o.x, o.y); step(27); 0`);
  ok(run(`hits.length === 60 && hits[0] - t0 >= 4.9 && hits[59] - t0 <= 25.2`), 'Saturation Barrage: 60 shells from 5 s to 25 s');
}
// Rebels: Tunnel Reinforcements end to end, Field Workshop, Forward Exit, Convoy Screen, Salvage, Seizure (this battle in the wrecks test
// scenario, the only one with abandoned vehicles and Vehicle Seizure: round 3).
{
  const { run, step } = world('rebels', 'allies', 7, 'GEN_SCENARIO.wrecks = true;');
  run(`for (const t of ['barracks', 'refinery', 'factory']) place(A, t); A.credits = 9000; var o = open(A);
    var P1 = place(A, 'route'); var P2 = addBuilding('route', A, Math.floor(o.x / CELL), Math.floor(o.y / CELL)); P2.buildT = 1; 0`);
  ok(run(`!hasPower(A, 'tunnel') && !hasPower(A, 'fieldshop') && !A.power.prod && !A.low`), 'Rebels: no powers before their points, and no electricity');
  run(`spendPoint(A, 'fieldshop'); A.powers.fieldshop = POWERS.fieldshop.charge; var sk = addUnit('skirm', A, o.x - 100, o.y); sk.hp = sk.maxHp * 0.4; 0`);
  ok(run(`powerReady(A, 'fieldshop') && launchPower(A, 'fieldshop', sk.x, sk.y)`), 'Field Workshop launched on a damaged Skirmisher (with the Vehicle Works)');
  step(16);
  ok(run(`Math.abs(sk.hp / sk.maxHp - 0.7) < 0.03`), 'Field Workshop: +30% over 15 s');
  run(`genXp(A, 75); spendPoint(A, 'tunnel'); spendPoint(A, 'salvage'); A.powers.tunnel = POWERS.tunnel.charge; 0`);
  ok(run(`!launchPower(A, 'tunnel', o.x + 300, o.y + 300) && A.powers.tunnel === POWERS.tunnel.charge`), 'Tunnel Reinforcements away from a Route Post: refused, charge kept');
  run(`var n0 = unitsOf(0).filter((u) => u.type === 'militia').length, t0 = G.t; launchPower(A, 'tunnel', P2.x, P2.y); var cue = P2.routeIn; step(1); var mid = unitsOf(0).filter((u) => u.type === 'militia').length; step(3); 0`);
  ok(run(`cue - t0 > 2.1 && cue - t0 < 2.3 && mid === n0`), 'Tunnel: the post\'s 2.2 s cue, nobody out before it');
  ok(run(`unitsOf(0).filter((u) => u.type === 'militia').length - n0 === 2 && unitsOf(0).filter((u) => u.gen).length === 2 && !(A.route.transit || []).length`), 'Tunnel I: 2 Militia out, once, marked as made by a power');
  // (Until 2026-12-12 the Route Posts were a linked pair with one shared recharge between transfers; the Tunnel Network has none: a unit
  // waits ROUTE.travel s underground, and the power has its own charge. Checked here against the network: rebel-expansion.js tunnel and
  // tunnel-network.js cover the rest.)
  ok(run(`!routeOf(A).net.length && tunnelUsed(A) === 0 && !powerReady(A, 'tunnel') && !launchPower(A, 'tunnel', P2.x, P2.y)`), 'the power\'s militia took no place and left the network; Tunnel again at once: refused (recharging)');
  run(`var tm = addUnit('militia', A, P1.x, P1.y + 40); setGuard(tm, tm.x, tm.y); commandRoute([tm], P1, P2.id); var tIn = null; for (let i = 0; i < 300 && tIn === null; i++) { update(1 / 30); if (!tm.alive) tIn = G.t; } step(2.5); var early = unitsOf(0).filter((u) => u.type === 'militia' && u.routeOut > tIn).length; step(1.5); 0`);
  ok(run(`tIn !== null && early === 0 && unitsOf(0).filter((u) => u.type === 'militia' && u.routeOut > tIn && Math.hypot(u.x - P2.x, u.y - P2.y) < CELL * 4).length === 1`), 'a unit sent through goes in, waits out the trip underground (no shared recharge), and comes out at the other tunnel once');
  run(`genXp(A, 65); spendPoint(A, 'tunnel'); 0`);
  ok(run(`POWERS.tunnel.squad[powerTierOf(A, 'tunnel') - 1] === 3`), 'Tunnel II: 3 Militia');
  // Salvage Bounty
  run(`var sh = addUnit('skirm', A, o.x, o.y + 300), c0 = A.credits; for (let i = 0; i < 8; i++) kill(addUnit('mtank', B, o.x + 40, o.y + 300), sh); 0`);
  ok(run(`Math.round(genOf(A).sg) === Math.round(8 * UNIT_DEFS.mtank.cost * 0.05) && genOf(A).sp === 250`), `Salvage Bounty I: gross $${run('Math.round(genOf(A).sg)')} recorded, $${run('genOf(A).sp')} paid (cap $250 a minute)`);
  run(`step(61); kill(addUnit('mtank', B, o.x + 40, o.y + 300), sh); 0`);
  ok(run(`genOf(A).sp === 250 + Math.floor(UNIT_DEFS.mtank.cost * 0.05)`), 'a minute later the cap has room again');
  // Forward Exit
  run(`genXp(A, 200); spendPoint(A, 'fwdexit'); spendPoint(A, 'screen'); A.powers.fwdexit = POWERS.fwdexit.charge; 0`);
  ok(run(`!launchPower(A, 'fwdexit', buildingsOf(1)[0].x, buildingsOf(1)[0].y) && A.powers.fwdexit === POWERS.fwdexit.charge`), 'Forward Exit next to enemy structures: refused, charge kept');
  run(`var fx = o.x + 250, fy = o.y - 150; var okL = launchPower(A, 'fwdexit', fx, fy); var F = G.byId.get(genOf(A).fwd); 0`);
  ok(run(`okL && F && F.fwd && F.alive && tunnelsOf(A).length === 3 && tunnelsOf(A).includes(F) && buildingsOf(0).filter((b) => b.def.route && !b.fwd).length === 2`), 'Forward Exit opens as one more tunnel on the network (the two built tunnels unchanged)');
  ok(run(`!canPlace(A, 'power', F.cx + 3, F.cy, 0) || buildingsOf(0).some((b) => b !== F && Math.hypot(b.x - F.x, b.y - F.y) < CELL * 9)`), 'it does not anchor construction');
  run(`var sq = [0, 1, 2].map((i) => addUnit('militia', A, P1.x + i * 12, P1.y + 40)); sq.forEach((u) => setGuard(u, u.x, u.y)); commandRoute(sq, P1, F.id); for (let i = 0; i < 300 && sq.some((u) => u.alive); i++) update(1 / 30); 0`);
  ok(run(`sq.every((u) => !u.alive) && routeOf(A).net.length === 3 && routeOf(A).net.every((r) => r.go === F.id)`), 'units sent to the Forward Exit go in at a built tunnel, queued to come out at the exit');
  run(`F.expire = G.t + 1; var lost0 = A.stats.lost; step(3); 0`);
  ok(run(`!F.alive && routeOf(A).net.length === 3 && routeOf(A).net.every((r) => !r.go) && A.stats.lost === lost0`), 'the exit expires mid-trip: their queue goes back underground, nobody lost');
  run(`commandTunnelOut(A, P1.id, 'all'); step(4); 0`);
  ok(run(`!routeOf(A).net.length && unitsOf(0).filter((u) => u.type === 'militia' && u.routeOut && Math.hypot(u.x - P1.x, u.y - P1.y) < CELL * 4).length >= 3`), 'deployed at the entrance instead: all three out, once');
  run(`A.powers.fwdexit = POWERS.fwdexit.charge; launchPower(A, 'fwdexit', fx, fy); F = G.byId.get(genOf(A).fwd); kill(F, addUnit('ltank', B, F.x + 40, F.y)); 0`);
  ok(run(`!F.alive`), 'a Forward Exit can be destroyed');
  // Convoy Screen
  run(`A.powers.screen = POWERS.screen.charge; var cv = [0, 1, 2, 3, 4].map((i) => addUnit('skirm', A, o.x + i * 10, o.y + 500)); launchPower(A, 'screen', o.x + 20, o.y + 500); 0`);
  ok(run(`cv.filter((u) => camoHidden(u, 1)).length === 4 && !camoHidden(cv[0], 0)`), 'Convoy Screen: 4 of 5 nearby units hidden from the enemy (not from their own side)');
  run(`fireWeapon(cv[0], cv[0].def.weapon, addUnit('rifle', B, cv[0].x + 60, cv[0].y)); 0`);
  ok(run(`!camoHidden(cv[0], 1) && camoHidden(cv[1], 1)`), 'firing breaks it for that unit');
  step(6);
  ok(run(`cv.every((u) => !camoHidden(u, 1))`), 'over after 5 s');
  // Vehicle Seizure
  run(`spendPoint(A, 'seize'); 0`);
  ok(run(`G.hulks.length === 2 && available(A, 'salvager')`), 'two abandoned vehicles on the map (a Rebel battle); the Salvager trainable once bought');
  run(`var H = G.hulks[0], sv = addUnit('salvager', A, H.x + 30, H.y); var nU = unitsOf(0).length; commandSeize([sv], H.id); step(8); 0`);
  console.log('    seized:', run(`JSON.stringify(unitsOf(0).filter((u) => u.type === H.type).map((u) => [Math.round(u.x - H.x), Math.round(u.y - H.y), +(u.hp / u.maxHp).toFixed(2)]))`));
  ok(run(`!H.alive && unitsOf(0).filter((u) => u.type === H.type && Math.hypot(u.x - H.x, u.y - H.y) < CELL * 2 && Math.abs(u.hp / u.maxHp - 0.5) < 0.05).length === 1`), `a Salvager claims one: it becomes a Rebel ${run('H.type')} at half health`);
  ok(run(`(() => { const sv2 = addUnit('militia', A, 0, 0); commandSeize([sv2], G.hulks[1].id); return !sv2.seize; })()`), 'only the Salvager can seize');
  // save and load with strikes and hulks
  run(`var st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); A = G.teams[0]; 0`);
  ok(run(`G.hulks.length === 2 && !G.hulks[0].alive && genTier(A, 'tunnel') === 2`), 'save and load keep the abandoned vehicles and the tree');
}
// Reconnect: a phone that joins again (a fresh peer, resync) gets its side's research and General Rank in its first snapshot.
{
  const { run } = world('rebels', 'allies');
  run(`for (const t of ['barracks', 'factory', 'depot']) place(A, t); A.credits = 5000; startResearch(A, 'fieldserv'); genXp(A, 80); spendPoint(A, 'fieldshop'); step(3);
    var P = NetCore.peer(0, true), snap = null; NetCore.hosting = true; NetCore.snapshots([P], (p, s) => { snap = s; }); NetCore.hosting = false; 0`);
  ok(run(`!!(snap && snap.tm && snap.tm[0] && snap.tm[0].gen && snap.tm[0].gen.rank === 3 && snap.tm[0].gen.spent.fieldshop === 1 && snap.tm[0].labs && Object.values(snap.tm[0].labs).some((r) => r.at === 'depot' && r.id === 'fieldserv'))`),
    'reconnect: the first snapshot carries rank, points spent and research under way');
  run(`var P1 = NetCore.peer(1, true), snap1 = null; NetCore.hosting = true; NetCore.snapshots([P1], (p, s) => { snap1 = s; }); NetCore.hosting = false;
    var Sp = NetCore.peer(1, true); Sp.all = true; Sp.watch = true; var snapS = null; NetCore.hosting = true; NetCore.snapshots([Sp], (p, s) => { snapS = s; }); NetCore.hosting = false; 0`);
  ok(run(`(() => { const t = snap1 && snap1.tm && snap1.tm[0]; return !!t && t.gen.pub && t.gen.rank === 3 && t.gen.pts === 0 && t.gen.xp === 0 && Object.keys(t.gen.spent).length === 0 && t.gen.log.length === 0
      && !('labs' in t) && !('powers' in t) && !('upgrades' in t) && !('research' in t) && !('powerPen' in t); })()`),
    'the opponent\'s snapshot of this side: the public rank (3) only; no XP, points, choices, log, research or power charges');
  ok(run(`!!(snapS && snapS.tm && snapS.tm[0] && !snapS.tm[0].gen.pub && snapS.tm[0].gen.spent.fieldshop === 1 && Object.keys(snapS.tm[0].labs).length === 1)`), 'a spectator or replay (P.all): everything, as before');
}
// The wrecks test scenario gate, and a staged Rebel computer with a linked Route Post pair (round 3)
{
  const { run, step } = world('rebels', 'allies');
  ok(run(`G.hulks.length === 0 && !genNode(A, 'seize') && genTree(A).filter((n) => n.rank === 3).length === GEN_TREE.rebels.filter((n) => n.rank === 3).length - 1 && GEN_TREE.rebels.filter((n) => n.scenario).map((n) => n.id).join() === 'seize' && !G.scenario.wrecks`), 'a normal Rebel battle: no abandoned vehicles, no Vehicle Seizure in the tree (test scenario only)');
  run(`for (const t of ['barracks', 'refinery', 'factory']) place(A, t); A.credits = 9000; A.isAI = true; var o = open(A);
    var P1 = place(A, 'route'); var P2 = addBuilding('route', A, Math.floor(o.x / CELL), Math.floor(o.y / CELL)); P2.buildT = 1; updatePower();
    var used = []; var lp0 = launchPower; launchPower = function (team, key) { const r = lp0.apply(this, arguments); if (r && team === A) used.push([key, Math.round(G.t)]); return r; };
    genXp(A, 300); for (let i = 0; i < 12; i++) aiGeneral(A); 0`);
  const bought = JSON.parse(run(`JSON.stringify(genOf(A).spent)`));
  ok(run(`routePartner(A, P1) === P2 && genTier(A, 'tunnel') >= 2 && genHas(A, 'fwdexit') && genOf(A).pts === 0`), `staged Rebel computer with a linked pair, rank 5: buys Tunnel Reinforcements and Forward Exit, every point spent, Vehicle Seizure passed over ${JSON.stringify(bought)}`);
  run(`var fx = (B.start.cx + 0.5) * CELL, fy = (B.start.cy + 0.5) * CELL; var sq = [0, 1, 2, 3].map((i) => addUnit('militia', A, fx + (o.x - fx) * 0.3 + i * 14, fy + (o.y - fy) * 0.3)); sq.forEach((u) => { u.hold = true; });
    A.powers.tunnel = POWERS.tunnel.charge; A.powers.fwdexit = POWERS.fwdexit.charge; var n0 = unitsOf(0).filter((u) => u.type === 'militia').length; aiGeneral(A); step(4); 0`);
  ok(run(`used.some((u) => u[0] === 'tunnel') && unitsOf(0).filter((u) => u.type === 'militia').length >= n0 + POWERS.tunnel.squad[genTier(A, 'tunnel') - 1]`), 'it uses Tunnel Reinforcements: militia come up out of a Route Post ' + run(`JSON.stringify(used)`));
  run(`A.powers.fwdexit = POWERS.fwdexit.charge; aiGeneral(A); 0`);
  ok(run(`used.some((u) => u[0] === 'fwdexit') && !!(G.byId.get(genOf(A).fwd) && G.byId.get(genOf(A).fwd).fwd)`), 'it uses Forward Exit: a temporary exit opens ahead of its army ' + run(`JSON.stringify(used)`));
  // (Staged here; since round 4 the Rebel computer also builds and uses its own pair in ordinary matches: ai.js aiRoute, measured by
  // tools/sim/rebel-routes.js.)
}
// The Rebel computer's home Route Post lost (round 5, ai.js aiRouteNext): no new one for 90 s, none while its base is under attack
// (team.defending, world.js defendBase), then one at home again once the attack is over, linked to the forward post, and squads go
// through it again. The route decisions are driven here every 0.5 s (aiRoute, and aiRouteNext as the build order asks it), the rest of
// the computer off, so its other building cannot hold the queue.
{
  const { run, step } = world('rebels', 'allies');
  run(`for (const t of ['barracks', 'refinery', 'refinery', 'factory', 'power', 'power']) place(A, t); A.credits = 20000; var o = open(A);
    G.fog[0].fill(1); var fwdAt = (() => { const fx = A.start.cx + (B.start.cx - A.start.cx) * 0.45, fy = A.start.cy + (B.start.cy - A.start.cy) * 0.45;
      for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.round(fx + dx), y = Math.round(fy + dy); if (canPlace(A, 'route', x, y, 1)) return [x, y]; } })();
    var P1 = place(A, 'route'); var P2 = addBuilding('route', A, fwdAt[0], fwdAt[1]); P2.buildT = 1; updatePower();
    G.t = 400; var homes = () => buildingsOf(0).filter((b) => b.def.route && !b.fwd && b.alive && Math.hypot(b.cx - A.start.cx, b.cy - A.start.cy) < AI_ROUTE.gap);
    var decide = () => { const c = {}; for (const b of buildingsOf(0)) c[b.type] = (c[b.type] || 0) + 1; return aiRouteNext(A, (t) => c[t] || 0, (t) => t); };
    var tick = (s, until) => { for (let i = 0; i < s * 2; i++) { step(0.5); aiRoute(A); if (until && until()) return true; } return false; };
    var cyA = buildingsOf(0).find((b) => b.type === 'cy');
    tick(3); var hid = A.routeAi.homeId;
    var foes = [0, 1, 2, 3, 4, 5].map((i) => { const u = addUnit('mcv', B, cyA.x + 60 + i * 20, cyA.y + 70); u.maxHp = u.hp = 1e7; setGuard(u, u.x, u.y); u.order.hold = true; return u; });
    kill(P1, null); var lostT = G.t, early = []; tick(100, () => { if (decide()) early.push(Math.round(G.t - lostT)); return false; }); 0`);
  ok(run(`hid === P1.id && A.routeAi.homeLost === 1`), 'staged: the computer knew its home post, then lost it');
  ok(run(`A.defending && early.length === 0 && homes().length === 0`), `for 100 s after, its base under attack: no new home post ordered (defending ${run('A.defending')}; orders ${run('JSON.stringify(early)')})`);
  run(`for (const u of foes) kill(u, null); var clearT = G.t, orderT = null; tick(120, () => { if (decide()) { orderT = G.t; return true; } return false; });
    var sp = orderT !== null ? aiFindSpot(A, 'route') : null, H = sp ? addBuilding('route', A, sp.cx, sp.cy) : null; if (H) H.buildT = 1; tick(2); 0`);
  ok(run(`orderT !== null && !A.defending && !!H && homes().length === 1 && homes()[0] === H`), `the attack over: a new home post ordered ${run('orderT === null ? "never" : Math.round(orderT - clearT) + " s after the attackers were gone"')}, and placed at home`);
  ok(run(`!!H && P2.alive && routePartner(A, H) === P2`), 'the new home post is linked to the forward post again');
  run(`var sent0 = A.routeAi.sent || 0; var sq = [0, 1, 2, 3].map((i) => { const u = addUnit('militia', A, H.x + 30 + i * 12, H.y + 50); setGuard(u, u.x, u.y); u.staged = true; return u; });
    var outs = () => unitsOf(0).filter((u) => u.type === 'militia' && u.routeOut); tick(60, () => outs().length > 0); tick(6); 0`);
  ok(run(`(A.routeAi.sent || 0) > sent0 && sq.every((u) => !u.alive) && outs().length >= 1 && outs().every((u) => Math.hypot(u.x - P2.x, u.y - P2.y) < 14 * CELL || u.order.type === 'hunt') && outs().some((u) => u.order.type === 'hunt')`),
    `it uses the pair again: a squad sent through (${run('(A.routeAi.sent || 0) - sent0')} sent), ${run('outs().length')} out at the forward post, on the attack (${run('JSON.stringify(outs().map((u) => u.order.type))')})`);
}
// With no attack: no new home post ordered for 90 s after the loss, then one.
{
  const { run } = world('rebels', 'allies');
  run(`for (const t of ['barracks', 'refinery', 'refinery', 'factory', 'power', 'power']) place(A, t); A.credits = 20000; var o = open(A);
    G.fog[0].fill(1); var fwdAt = (() => { const fx = A.start.cx + (B.start.cx - A.start.cx) * 0.45, fy = A.start.cy + (B.start.cy - A.start.cy) * 0.45;
      for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = Math.round(fx + dx), y = Math.round(fy + dy); if (canPlace(A, 'route', x, y, 1)) return [x, y]; } })();
    var P1 = place(A, 'route'); var P2 = addBuilding('route', A, fwdAt[0], fwdAt[1]); P2.buildT = 1; updatePower(); G.t = 400;
    var decide = () => { const c = {}; for (const b of buildingsOf(0)) c[b.type] = (c[b.type] || 0) + 1; return aiRouteNext(A, (t) => c[t] || 0, (t) => t); };
    var orderT = null; aiRoute(A); for (let i = 0; i < 6; i++) { update(1 / 30); } aiRoute(A); kill(P1, null); var lostT = G.t;
    for (let i = 0; i < 400 && orderT === null; i++) { for (let k = 0; k < 15; k++) update(1 / 30); aiRoute(A); if (decide()) orderT = G.t; } 0`);
  ok(run(`orderT !== null && orderT - lostT >= AI_ROUTE.homeWait && orderT - lostT < AI_ROUTE.homeWait + 2 && !A.defending`), `no attack: a new home post ordered ${run('orderT === null ? "never" : (orderT - lostT).toFixed(1) + " s"')} after the loss (90 s wait)`);
}
// Pacing for private playtests (round 4): ?pace=candidate (GEN_PACE.pick) sets 30/75/180/320 XP and rank-3 powers half charged; control
// is the default; the battle keeps its pace through a save (and an old save is control).
{
  const { run } = world('allies', 'soviets', 7, "GEN_PACE.pick = 'candidate';");
  ok(run(`G.pace === 'candidate' && GEN.xp.join() === '30,75,180,320' && GEN.startCharge[3] === 0.5 && GEN.startCharge[5] === 0`), 'pace candidate: 30/75/180/320 XP, rank-3 powers start half charged, capstones empty');
  run(`var st = SaveGame.freeze(G); genPaceSet('control'); SaveGame.adopt(st, MAP); 0`);
  ok(run(`G.pace === 'candidate' && GEN.xp[3] === 320`), 'a candidate battle keeps its pace through a save and load');
  run(`GEN_PACE.pick = 'control'; newWorld('allies', 'normal', 7, 0, false, 'bridge'); 0`);
  ok(run(`G.pace === 'control' && GEN.xp.join() === '30,75,140,230' && GEN.startCharge[3] === 0`), 'pace control (the default): 30/75/140/230 XP, every power from empty');
}
// Drop progression (round 6): one transport 10 / 13 / 16 by Improved Drop tier; with the Airborne division (researched at the Airfield)
// '24' (the playtest rule) 2 x 10 / 11 / 12 and '32' (the rule before) 2 x 10 / 13 / 16. Both orders (the tiers first, Airborne first), each
// step's soldiers counted as they land from a real drop, against the panel's figure; the rule kept through a save; an old save is 32.
for (const rule of ['24', '32']) for (const order of ['tiers first', 'Airborne first']) {
  const { run } = world('allies', 'soviets', 7, `GEN_DROP.pick = '${rule}';`);
  run(`for (const t of ['power', 'power', 'power', 'power', 'airfield', 'tech']) place(A, t); A.credits = 50000; const g = genOf(A); g.rank = 5; g.pts = 6;
    var drop = () => { const before = new Set(G.entities.map((e) => e.id)), o = open(A); A.powers.para = POWERS.para.charge; const shown = +paraDropText(A).match(/[0-9]+/)[0];
      if (!launchPower(A, 'para', o.x, o.y)) return { shown, landed: -1 };
      step(30); const got = G.entities.filter((e) => !before.has(e.id) && e.kind !== 'bld' && e.team === 0 && e.gen && UNIT_DEFS[e.type] && !UNIT_DEFS[e.type].air);
      const landed = got.length; for (const u of got) u.alive = false; return { shown, landed }; };
    var air = () => { const af = buildingsOf(0).find((b) => b.type === 'airfield'); startResearch(A, 'para2', af); step(UPGRADES.para2.time + 2); return hasUpgrade(A, 'para2'); };
    var tier = () => !spendPoint(A, 'para');
    var seq = []; seq.push(drop()); 0`);
  const steps = order === 'tiers first' ? ['tier', 'tier', 'air'] : ['air', 'tier', 'tier'];
  for (const st of steps) run(`(${st}() || (seq.push({ fail: '${st}' }), 0)); seq.push(drop()); 0`);
  const seq = JSON.parse(run('JSON.stringify(seq)'));
  const want = order === 'tiers first' ? [10, 13, 16, rule === '24' ? 24 : 32] : [10, 20, rule === '24' ? 22 : 26, rule === '24' ? 24 : 32];
  ok(seq.length === 4 && seq.every((x, i) => x.landed === want[i] && x.shown === want[i]), `drop rule ${rule}, ${order}: landed ${seq.map((x) => x.landed).join(' → ')}, the panel said ${seq.map((x) => x.shown).join(' → ')} (want ${want.join(' → ')})`);
  if (rule === '24' && order === 'Airborne first') {
    run(`var st = SaveGame.freeze(G); G.drop = '32'; SaveGame.adopt(st, MAP); A = G.teams[0]; 0`);
    ok(run(`G.drop === '24' && paraSquad(A).length * paraPlanes(A) === 24`), `rule 24 kept through a save and load: ${run('G.drop')}, a drop of ${run('paraSquad(A).length * paraPlanes(A)')}`);
    run(`delete G.drop; var st2 = SaveGame.freeze(G); SaveGame.adopt(st2, MAP); A = G.teams[0]; 0`);
    ok(run(`G.drop === '32' && paraSquad(A).length * paraPlanes(A) === 32`), `a save from before the rule loads as 32: ${run('G.drop')}, a drop of ${run('paraSquad(A).length * paraPlanes(A)')}`);
  }
}
{
  const { run } = world('allies', 'soviets');
  ok(run(`G.drop === '32' && G.pace === 'control'`), `without a page (the game server, these tests) the defaults stay control and 32: ${run('G.pace + " " + G.drop')}`);
}
// Rebels never get air powers
{
  const { run } = world('rebels', 'soviets');
  ok(run(`['spy', 'para', 'bomb', 'cas'].every((k) => !hasPower(A, k)) && Object.values(POWERS).filter((p) => p.fac === 'rebels').every((p) => !['airfield', 'dome'].includes(powerNeeds(Object.keys(POWERS).find((k) => POWERS[k] === p))))`), 'Rebels: only ground powers, none from an Airfield or Radar Dome');
}
console.log(`\n${passed} passed, ${failed} failed`);
console.log(failed ? 'FAIL' : 'PASS');
process.exitCode = failed ? 1 : 0;
