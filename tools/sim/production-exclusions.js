// The units production.js leaves out (its EXCLUDED list), each checked here the way it really enters a battle (Phase 2.12). Headless,
// PASS or FAIL.   node tools/sim/production-exclusions.js <repo>
//   1 Not trainable in a normal battle by any faction, even with every producer built, every research done and every General Rank
//     choice bought: available() false and startProduction() 'Not available' for pilot, technician, chinook, halo, spyplane,
//     transport, a10, su25, bomber, scrapjawR and salvager (the Salvager's choice is in the Rebel tree only in the wrecks scenario).
//   2 pilot: a helicopter shot down over land: a pilot of its side parachutes down, lands, walks to a structure and is recovered
//     (+PILOT_BOUNTY). A jet shot down: the ejection seat, then a pilot. (No other test covers the pilot.)
//   3 technician: structures sold (world.js escapeSurvivors, sold: the staff always walk out; 1 in 3 a Technician), Allies and Rebels.
//   4 support aircraft: each Airfield power launched (spy, para, bomb, cas) sends its own scripted plane: spyplane, transport, bomber,
//     a10 (Allies) / su25 (Soviets); scripted, not counted as trained. Fuller behaviour: generals.js (powers), cas.js, drop-test.js.
//   5 scrapjawR: a Rebel Scrapjaw trained after the Auto Rocket Rack research comes out with the scrapjawR def (world.js rackDef);
//     one already in the field takes it too. Fuller: research13.js (the rack), smart-attack.js, research12.js (saves).
//   6 chinook / halo: on hold (data.js TRANSPORTS false): factions []; setTransports(true) gives the Allies the Chinook and the
//     Soviets the Halo at the Helicopter Base, trainable and produced; setTransports(false) takes them away again. Fuller: transport.js.
//   7 salvager: generals.js (the wrecks scenario: Vehicle Seizure bought, a Salvager seizes a hulk).
const vm = require('vm'); const root = require('path').resolve(process.argv[2]);
const load = () => { const ctx = require(root + '/server/headless.js').load(); const run = (s) => vm.runInContext(s, ctx);
  run(`(() => { let s = 2612; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(); 0`);
  return run; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const EXCL = ['pilot', 'technician', 'chinook', 'halo', 'spyplane', 'transport', 'a10', 'su25', 'bomber', 'scrapjawR', 'salvager'];
const SETUP = (faction, map) => `newWorld('${faction}', 'normal', 7, 0, false, '${map || 'lake'}');
  for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 1e6; }
  for (const e of G.entities) if (e.team === 1 && e.kind === 'unit') e.alive = false;
  var me = G.teams[0], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
  var place = (type) => { for (let r = 3; r < 18; r++) for (let a = 0; a < 6.28; a += 0.3) { const cx = Math.round(cy.cx + Math.cos(a) * r), cyy = Math.round(cy.cy + Math.sin(a) * r);
    if (canPlace(me, type, cx, cyy, 1)) { const b = addBuilding(type, me, cx, cyy); b.buildT = 1; return b; } } return null; };
  var blds = {}; for (const t of ['power', 'power', 'power', 'power', 'refinery', 'barracks', 'factory', 'helipad', 'airfield', 'dome', 'depot', 'tech', 'sigbureau', 'ops'])
    if (BUILD_DEFS[t] && defOf(t).factions.includes('${faction}')) blds[t] = place(t);
  updatePower(); step(0.5);
  var made = []; var addUnit0 = addUnit; addUnit = function (type, team, x, y) { const u = addUnit0(type, team, x, y); if (u) made.push(u); return u; };
  0`;
// 1 Not trainable, with everything unlocked.
for (const faction of ['allies', 'soviets', 'rebels']) {
  const run = load(); run(SETUP(faction));
  const r = J(run, `for (const k of Object.keys(UPGRADES)) (me.upgrades || (me.upgrades = {}))[k] = true;
    genXp(me, 1e7); const tree = (GEN_TREE[me.faction] || []), bought = []; for (let pass = 0; pass < 3; pass++) for (const n of tree) if (!genHas(me, n.id) && spendPoint(me, n.id) === null) bought.push(n.id);
    const res = {}; for (const k of ${JSON.stringify(EXCL)}) res[k] = { av: available(me, k), sp: startProduction(me, k), fac: (UNIT_DEFS[k].factions || []).join() };
    return { bought: bought.length, tree: tree.length, seize: !!genNode(me, 'seize'), res };`);
  const wrong = Object.entries(r.res).filter(([, v]) => v.av || v.sp !== 'Not available').map(([k, v]) => k + ':' + JSON.stringify(v));
  ok(!wrong.length && r.bought > 0 && !r.seize, `${faction}: with every producer, every research and ${r.bought} of ${r.tree} General Rank choices bought, none of the ${EXCL.length} excluded units can be trained (available false, startProduction 'Not available'); Vehicle Seizure (Salvager) not in the normal tree (${r.seize})${wrong.length ? ': ' + wrong.join(' ') : ''}`);
}
// 2 Pilot.
{
  const run = load(); run(SETUP('allies'));
  const r = J(run, `const sp = (() => { for (let d = 6; d < 40; d++) for (let a = 0; a < 6.28; a += 0.4) { const x = cy.x + Math.cos(a) * d * CELL, y = cy.y + Math.sin(a) * d * CELL, c = cellOfPos(x, y); if (inMap(cellX(c), cellY(c)) && freeCell(c) && !wetAt(x, y) && nearestFreeCell(c, 4) >= 0) return { x, y }; } })();
    const h = addUnit('heli', me, sp.x, sp.y); h.alt = 40; h.as = 'air'; const m0 = made.length, c0 = me.credits; kill(h, null, 'AP');
    const p = made.slice(m0).find((u) => u.type === 'pilot'); if (!p) return { pilot: false };
    const chute0 = p.chute; let landed = -1, rec = -1; for (let s = 0; s < 240 && rec < 0; s++) { step(0.5); if (landed < 0 && !p.chute) landed = s / 2; if (!p.alive) rec = s / 2; }
    const recovered = !p.alive && Math.round(me.credits - c0) >= PILOT_BOUNTY;
    const j = addUnit('jet', me, sp.x, sp.y); j.alt = 60; j.as = 'air'; const m1 = made.length; kill(j, null, 'AP'); let jp = null; for (let s = 0; s < 20 && !jp; s++) { step(0.25); jp = made.slice(m1).find((u) => u.type === 'pilot'); }
    return { pilot: true, team: p.team, chute0: +chute0.toFixed(2), landed, rec, recovered, jetPilot: !!jp, counted: me.stats.units };`);
  ok(r.pilot && r.team === 0 && r.chute0 > 0 && r.landed >= 0 && r.recovered, `pilot: a helicopter shot down over land: a pilot of its side under a chute (${r.chute0} s), landed after ${r.landed} s, walked to a structure and was recovered after ${r.rec} s (+PILOT_BOUNTY: ${r.recovered})`);
  ok(r.jetPilot, `pilot: a jet shot down: the ejection seat, then a pilot (${r.jetPilot})`);
}
// 3 Technician.
for (const faction of ['allies', 'rebels']) {
  const run = load(); run(SETUP(faction));
  const r = J(run, `const pw = []; for (let i = 0; i < 6; i++) { const b = place('power'); if (b) pw.push(b); } updatePower(); step(0.2); const m0 = made.length;
    for (const b of pw) sellStructure(b); step(6);
    const out = made.slice(m0); return { sold: pw.length, types: out.map((u) => u.type), tech: out.filter((u) => u.type === 'technician' && u.team === 0 && u.alive).length };`);
  ok(r.sold >= 4 && r.tech >= 1 && r.types.every((t) => t === 'technician' || t === (faction === 'rebels' ? 'militia' : 'rifle')), `technician (${faction}): ${r.sold} structures sold, the staff walk out (${r.types.join(', ')}): ${r.tech} Technician(s) of this side`);
}
// 4 Support aircraft. One battle per power, its own General Rank choice bought first (several are one choice of two at their rank).
for (const faction of ['allies', 'soviets']) {
  const want = { spy: 'spyplane', para: 'transport', bomb: 'bomber', cas: faction === 'allies' ? 'a10' : 'su25' };
  for (const [key, type] of Object.entries(want)) {
    const run = load(); run(SETUP(faction));
    const x = J(run, `for (const k of Object.keys(UPGRADES)) (me.upgrades || (me.upgrades = {}))[k] = true; genXp(me, 1e7);
      const ord = GEN_TREE[me.faction].slice().sort((a, b) => (b.power === '${key}') - (a.power === '${key}'));
      for (let pass = 0; pass < 3; pass++) for (const n of ord) if (!genHas(me, n.id)) spendPoint(me, n.id);
      const cy1 = buildingsOf(1).find((b) => b.type === 'cy') || buildingsOf(1)[0], tx = (cy.x + cy1.x) / 2, ty = (cy.y + cy1.y) / 2;
      me.powers['${key}'] = 1e6; const u0 = me.stats.units, m0 = made.length; const okL = launchPower(me, '${key}', tx, ty); step(0.2);
      const planes = made.slice(m0).filter((u) => u.cls === 'air');
      return { launched: !!okL, ready: !okL ? powerReady(me, '${key}') : null, planes: [...new Set(planes.map((u) => u.type))].join(), scripted: planes.every((u) => u.def.scripted), fac: planes.every((u) => !(u.def.factions || []).length), counted: me.stats.units - u0 };`);
    ok(x.launched && x.planes.split(',').includes(type) && x.scripted && x.fac && x.counted === 0, `support aircraft (${faction}): the ${key} power sends ${x.planes || 'nothing'} (want ${type}; scripted ${x.scripted}, factions [] ${x.fac}, counted as trained ${x.counted}; launched ${x.launched}${x.launched ? '' : ', ready ' + x.ready})`);
  }
}
// 5 scrapjawR.
{
  const run = load(); run(SETUP('rebels'));
  const r = J(run, `const old = addUnit('scrapjaw', me, cy.x + 120, cy.y + 120); const d0 = old.def === UNIT_DEFS.scrapjaw; (me.upgrades || (me.upgrades = {})).rack = true; applyResearch(me, 'rack'); const d1 = old.def === UNIT_DEFS.scrapjawR;
    const m0 = made.length; const e = startProduction(me, 'scrapjaw'); for (let s = 0; s < 120 && !made.slice(m0).some((u) => u.type === 'scrapjaw'); s++) step(1);
    const n = made.slice(m0).find((u) => u.type === 'scrapjaw'); return { e, d0, d1, newRack: !!n && n.def === UNIT_DEFS.scrapjawR, type: n && n.type };`);
  ok(r.e === null && r.d0 && r.d1 && r.newRack && r.type === 'scrapjaw', `scrapjawR: after the Auto Rocket Rack a Scrapjaw in the field takes the rack def (${r.d0} -> ${r.d1}) and a Scrapjaw trained afterwards comes out a 'scrapjaw' with the scrapjawR def (${r.newRack}); scrapjawR itself is never queued`);
}
// 6 chinook / halo.
for (const [faction, type] of [['allies', 'chinook'], ['soviets', 'halo']]) {
  const run = load(); run(SETUP(faction));
  const r = J(run, `const off = { fac: UNIT_DEFS.${type}.factions.length, av: available(me, '${type}'), T: TRANSPORTS };
    setTransports(true); const on = { fac: UNIT_DEFS.${type}.factions.join(), av: available(me, '${type}'), sp: startProduction(me, '${type}') };
    const m0 = made.length; for (let s = 0; s < 200 && !made.slice(m0).some((u) => u.type === '${type}'); s++) step(1); on.made = made.slice(m0).some((u) => u.type === '${type}');
    setTransports(false); const back = { fac: UNIT_DEFS.${type}.factions.length, av: available(me, '${type}') }; return { off, on, back };`);
  ok(r.off.T === false && r.off.fac === 0 && !r.off.av && r.on.fac === faction && r.on.av && r.on.sp === null && r.on.made && r.back.fac === 0 && !r.back.av,
    `${type} (${faction}): on hold (TRANSPORTS ${r.off.T}, factions [], not available); setTransports(true): ${r.on.fac}, available, queued (${r.on.sp}) and produced (${r.on.made}); off again: not available (${r.back.av})`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
