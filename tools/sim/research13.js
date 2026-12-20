// Round 13 (private): the Soviet computer's Command Carrier (bought, given to an infantry group, set up, packed when the group moves,
// Command Relay only once it has the carrier), Radar Sweep's live sight against its permanent exploration, and the Auxiliary Rocket
// Rack test variant compared three ways (cannon only, 60 / 6 s, 40 / 8 s, the same tank otherwise) in duels and as the escort of a
// moving Mortar Truck column. Headless. node tools/sim/research13.js <repo> [section ...]
// Sections: carrier sweep rack escort mixed garrison record. With none given, all of them. Measurements are printed as JSON lines starting "M "; checks as ok/FAIL.
const vm = require('vm');
const root = process.argv[2];
const want = process.argv.slice(3);
const on = (k) => !want.length || want.includes(k);
const headless = require(root + '/server/headless.js');
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx); run('PT_ON = true');   // (the playtest record is private since 2026-12-15: switched on for this test)
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const M = (name, v) => console.log('M ' + name + ' ' + JSON.stringify(v));
run(`var seedRand = (s) => { let x = s >>> 0 || 1; Math.random = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }`);
// Two sides with no starting units; `spot` a free strip (33 x 11 cells) near side 0's yard. ai: side 0 is a computer player.
const world = (fa, fb, seed, ai) => run(`seedRand(${seed});
  newWorld('${fa}', 'normal', ${seed}, 0, false, undefined, [{ faction: '${fa}', ally: 0, ai: ${!!ai} }, { faction: '${fb}', ally: 1, ai: false }]);
  G.me = 1; for (const t of G.teams) { t.isAI = false; t.auto = false; } ${ai ? 'G.teams[0].isAI = true; G.teams[0].auto = true;' : ''}
  var A = G.teams[0], B = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  var spot = (() => { for (let d = 8; d < 70; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let k = -16; k <= 16 && ok; k++) for (let j = -5; j <= 5 && ok; j++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } })();
  var SX = (spot[0] + 0.5) * CELL, SY = (spot[1] + 0.5) * CELL;
  for (const t of G.teams) G.fog[t.id].fill(1);
  var research = (team, id) => { (team.upgrades || (team.upgrades = {}))[id] = true; applyResearch(team, id); };
  var place = (team, type) => { for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(team, type, cy.cx + dx, cy.cy + dy, 0)) { const b = addBuilding(type, team, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; } };
  0`);

// --- 1. The Soviet computer's Command Carrier ----------------------------------------------------------------------------------
if (on('carrier')) {
  const rows = [];
  for (const seed of [1301, 1302, 1303]) {
    world('soviets', 'allies', seed, true);
    rows.push(JSON.parse(run(`(() => {
      const out = { seed: ${seed} }; A.credits = 6000;
      var grp = []; const s0 = step; step = (t, f) => s0(t, () => { if (A.credits < 3000) A.credits = 3000;
        if (grp.length) for (const u of unitsOf(0)) if (u.cls === 'inf' && !grp.includes(u)) { u.alive = false; G.byId.delete(u.id); }   // (only the test group: round 14's choice would rightly prefer the computer's own wave infantry)
        return f ? f() : false; });   // (money is not what is tested)
      for (const t of ['power', 'power', 'power', 'barracks', 'factory', 'refinery']) place(A, t);
      out.relayBefore = aiResUseful(A, 'relay');
      // An infantry group standing at a spot away from the yard (they guard there: not waves, the computer's waves are off by time)
      grp.length = 0; for (let i = 0; i < 6; i++) { const u = addUnit(i % 2 ? 'grenadier' : 'rifle', A, SX + (i % 3) * 16, SY + Math.floor(i / 3) * 16); setGuard(u, u.x, u.y); grp.push(u); }
      // 1. it orders a carrier, drives it to the group and sets up
      let car = null;
      out.ordered = step(60, () => !!A.queues.vehicle.find((i) => i.type === 'ccar') || unitsOf(0).some((u) => u.type === 'ccar'));
      out.orderT = Math.round(G.t);
      out.built = step(90, () => !!(car = unitsOf(0).find((u) => u.type === 'ccar')));
      out.relayAfterBuilt = aiResUseful(A, 'relay');
      if (!car) return JSON.stringify(Object.assign(out, { q: A.queues.vehicle.map((i) => i.type) }));
      out.deployed = step(90, () => car && car.alive && car.setup >= 1);
      const gx = grp.reduce((s, u) => s + u.x, 0) / grp.length, gy = grp.reduce((s, u) => s + u.y, 0) / grp.length;
      out.distToGroup = car ? +(Math.hypot(car.x - gx, car.y - gy) / CELL).toFixed(1) : null;
      out.healing = (() => { const u = grp[0]; u.hp = u.maxHp * 0.5; const h = u.hp; step(5); return +((u.hp - h) / u.maxHp * 100).toFixed(1); })();
      // 2. the group moves off 10 cells: the carrier packs up and follows, then sets up again where the group stops
      commandMove(grp, SX + 10 * CELL, SY);
      let packedT = null, noticeT = null; const t0 = G.t;
      step(40, () => { if (noticeT === null && !car.depWant) noticeT = G.t - t0; if (packedT === null && car.setup <= 0 && !car.depWant) packedT = G.t - t0; return false; });
      out.noticed = noticeT === null ? null : +noticeT.toFixed(1); out.packedAfter = packedT === null ? null : +packedT.toFixed(1);
      out.followed = +(Math.hypot(car.x - (SX + 11 * CELL), car.y - SY) / CELL).toFixed(1);
      out.redeployed = car.setup >= 1;
      out.packs = car.aiPacks || 0; out.deploys = car.aiDeploys || 0;
      // 3. one carrier only: no second ordered while it lives
      step(60); out.carList = unitsOf(0).filter((u) => u.type === "ccar").map((u) => [u.id, Math.round(u.x), Math.round(u.y)]); out.carriers = unitsOf(0).filter((u) => u.type === 'ccar').length + A.queues.vehicle.filter((i) => i.type === 'ccar').length;
      // 4. Command Relay: with a Tech Center and money, researched only now that the carrier is there
      place(A, 'tech'); const tr = G.t;
      out.relayStarted = step(300, () => !!labOf(A, 'relay') || hasUpgrade(A, 'relay'));
      out.relayAfter = Math.round(G.t - tr); out.researchedFirst = Object.keys(A.upgrades || {}).filter((k) => UPGRADES[k]);
      return JSON.stringify(out);
    })()`)));
  }
  // Command Relay never started without a carrier: the same base, no infantry, a Tech Center and money.
  world('soviets', 'allies', 1304, true);
  const noCar = JSON.parse(run(`(() => { A.credits = 9000; for (const t of ['power', 'power', 'power', 'power', 'factory', 'tech', 'refinery']) place(A, t);
    step(60); return JSON.stringify({ relay: !!labOf(A, 'relay') || hasUpgrade(A, 'relay'), carrier: unitsOf(0).some((u) => u.type === 'ccar') || A.queues.vehicle.some((i) => i.type === 'ccar'), other: Object.values(labsOf(A)).map((r) => r.id) }); })()`));
  for (const r of rows) M('carrier', r);
  M('carrier.noInfantry', noCar);
  ok(rows.every((r) => !r.relayBefore && r.ordered && r.built), 'the computer orders one Command Carrier once it has an infantry group (Relay not worth it before)');
  ok(rows.every((r) => r.relayAfterBuilt), 'Command Relay is considered once the carrier is on the field');
  ok(rows.every((r) => r.deployed && r.distToGroup <= 3), 'it drives to the group and sets up beside it (within 3 cells)');
  ok(rows.every((r) => r.healing > 5), 'set up, it heals the group');
  ok(rows.every((r) => r.noticed !== null && r.noticed <= 1.2 && r.packedAfter <= 3.5), 'when the group moves off it starts packing within a computer turn (1.2 s) and is packed 2 s later');
  ok(rows.every((r) => r.followed <= 3.5 && r.redeployed), 'it follows the group and sets up again where it stops');
  ok(rows.every((r) => r.carriers === 1), 'one carrier only');
  ok(rows.every((r) => r.relayStarted), 'with a Tech Center and money it researches Command Relay');
  ok(!noCar.relay && !noCar.carrier, 'no infantry group: no carrier, and no Command Relay');
}

// --- 2. Radar Sweep: 5 s of live sight, then exploration only ------------------------------------------------------------------
if (on('sweep')) {
  world('rebels', 'soviets', 1310);
  const r = JSON.parse(run(`(() => {
    const out = {}; for (const t of G.teams) G.fog[t.id].fill(0);
    addUnit('rtruck', A, SX - 12 * CELL, SY); research(A, 'sweep'); A.powers.sweep = POWERS.sweep.charge;
    const tx = SX + 10 * CELL, ty = SY, foe = addUnit('htank', B, tx, ty); setGuard(foe, tx, ty); foe.def = Object.assign({}, foe.def, { weapon: null });
    const seen = () => liveSight(0)[idx(Math.floor(foe.x / CELL), Math.floor(foe.y / CELL))] > 0;
    out.before = { explored: G.fog[0][idx(Math.floor(tx / CELL), Math.floor(ty / CELL))] > 0, live: !!seen() };
    launchPower(A, 'sweep', tx, ty); step(1);
    out.at1 = { explored: G.fog[0][idx(Math.floor(tx / CELL), Math.floor(ty / CELL))] > 0, live: !!seen() };
    step(3); out.at4 = { live: !!seen() };
    step(2); out.at6 = { explored: G.fog[0][idx(Math.floor(tx / CELL), Math.floor(ty / CELL))] > 0, live: !!seen() };
    step(60); out.at66 = { explored: G.fog[0][idx(Math.floor(tx / CELL), Math.floor(ty / CELL))] > 0, live: !!seen() };
    return JSON.stringify(out);
  })()`));
  M('sweep', r);
  ok(!r.before.explored && !r.before.live, 'before: the spot is unexplored and not in sight');
  ok(r.at1.explored && r.at1.live && r.at4.live, 'during the 5 s: explored and in live sight (moving units seen)');
  ok(r.at6.explored && !r.at6.live && r.at66.explored && !r.at66.live, 'after 5 s: no live sight; the exploration stays (a minute later too)');
}

// --- 3. and 4. The rack, three ways ----------------------------------------------------------------------------------------------
const VARIANTS = [['cannon', null], ['r60x6', { dmg: 60, rof: 6 }], ['r40x8', { dmg: 40, rof: 8 }]];   // (round 14: the game candidate is r40x8; r60x6 kept for comparison)
const setVariant = (w) => w ? `G.tests.rack = true; UNIT_DEFS.scrapjawR.weapon2 = Object.assign({}, RACK0, ${JSON.stringify(w)}); research(A, 'rack');` : '';
run(`var RACK0 = Object.assign({}, UNIT_DEFS.scrapjawR.weapon2)`);
if (on('rack')) {
  ok(run(`RACK0.dmg === 40 && RACK0.rof === 8 && !UPGRADES.rack.test`), 'in the game (2026-12-12): 40 damage every 8 s, no ?rack=1 needed');
  const duel = (w, foe, n, m, seed) => {
    world('rebels', 'allies', seed);
    return JSON.parse(run(`(() => {
      ${setVariant(w)}
      const mine = [], theirs = [];
      for (let i = 0; i < ${n}; i++) { const u = addUnit('scrapjaw', A, SX + (i % 3) * 18, SY + Math.floor(i / 3) * 18); setGuard(u, u.x, u.y); mine.push(u); }
      const fb = '${foe}';
      if (fb === 'bld') { const b = addBuilding('power', B, Math.floor(SX / CELL) + 5, Math.floor(SY / CELL)); b.buildT = 1; theirs.push(b); }
      else for (let i = 0; i < ${m}; i++) { const u = addUnit(fb, B, SX + 95 + (i % 3) * 18, SY + Math.floor(i / 3) * 18); setGuard(u, u.x, u.y); theirs.push(u); }
      if (fb === 'bld') commandAttack(mine, theirs[0]);
      let t = 0;
      step(120, () => { t += 1 / 30; return theirs.every((e) => !e.alive) || mine.every((e) => !e.alive); });
      return JSON.stringify({ won: theirs.every((e) => !e.alive), t: +t.toFixed(1), lost: mine.filter((e) => !e.alive).length, hpLeft: Math.round(mine.reduce((s, e) => s + (e.alive ? e.hp : 0), 0)),
        w2: mine[0].def.weapon2 ? [mine[0].def.weapon2.dmg, mine[0].def.weapon2.rof] : null, hp: mine[0].maxHp, gun: mine[0].def.weapon.dmg });
    })()`));
  };
  const cases = [['ranger', 3, 2, '3 v 2 Rangers'], ['ltank', 3, 2, '3 v 2 Light Tanks'], ['mtank', 3, 2, '3 v 2 Medium Tanks'], ['htank', 4, 2, '4 v 2 Heavy Tanks'], ['bld', 3, 1, 'a Power Plant']];
  for (const [foe, n, m, label] of cases) {
    const out = { label };
    for (const [k, w] of VARIANTS) {
      const rs = [1101, 1102, 1103, 1104, 1105].map((seed) => duel(w, foe, n, m, seed));
      const avg = (f) => +(rs.reduce((s, x) => s + f(x), 0) / rs.length).toFixed(1);
      out[k] = { wins: rs.filter((x) => x.won).length + '/' + rs.length, t: avg((x) => x.t), lost: avg((x) => x.lost), hpLeft: avg((x) => x.hpLeft) };
      ok(rs.every((x) => x.hp === 240 && x.gun === 28 && JSON.stringify(x.w2) === JSON.stringify(w ? [w.dmg, w.rof] : null)), `${label}, ${k}: the same tank (240 hp, 28 cannon), rocket ${w ? w.dmg + ' / ' + w.rof + ' s' : 'none'}`);
    }
    M('rack.case', out);
  }
}
if (on('escort')) {
  // A moving column: 2 Mortar Trucks behind 3 Scrapjaws, ordered (attack-move) 26 cells along the strip; a raiding party (2 Light Tanks,
  // 2 Rangers) comes the other way to hit it. Mortars alive at the end, Scrapjaws lost, damage the column dealt (with the rack's share)
  // and the damage the mortars took. 8 seeds a variant.
  const raid = (w, seed) => {
    world('rebels', 'allies', seed);
    return JSON.parse(run(`(() => {
      ${setVariant(w)} A.upgrades.ops = 1;
      const x0 = SX - 13 * CELL, x1 = SX + 13 * CELL, esc = [], mor = [], foe = [];
      for (let i = 0; i < 3; i++) esc.push(addUnit('scrapjaw', A, x0 + 30, SY + (i - 1) * 22));
      for (let i = 0; i < 2; i++) mor.push(addUnit('mortar', A, x0, SY + (i - 0.5) * 24));
      for (const [t, k] of [['ltank', 0], ['ltank', 1], ['ranger', 2], ['ranger', 3]]) foe.push(addUnit(t, B, x1 - (k % 2) * 20, SY + (k - 1.5) * 20));
      commandAttackMove(esc.concat(mor), x1, SY); commandAttackMove(foe, x0, SY);
      const hp0 = new Map(foe.map((e) => [e, e.maxHp])), m0 = mor.reduce((s, e) => s + e.maxHp, 0);
      let rk = 0; const seen = new Set();
      let t = 0;
      step(150, () => {
        t += 1 / 30;
        for (const p of G.projectiles) if (!seen.has(p) && p.from && p.from.type === 'scrapjaw' && p.w === p.from.def.weapon2) { seen.add(p); rk++; }
        return foe.every((e) => !e.alive) || esc.concat(mor).every((e) => !e.alive);
      });
      const dealt = foe.reduce((s, e) => s + (e.alive ? e.maxHp - e.hp : e.maxHp), 0);
      return JSON.stringify({ won: foe.every((e) => !e.alive), t: +t.toFixed(1), mortarsAlive: mor.filter((e) => e.alive).length,
        mortarDmg: Math.round(m0 - mor.reduce((s, e) => s + (e.alive ? e.hp : 0), 0)), escLost: esc.filter((e) => !e.alive).length,
        foeLost: foe.filter((e) => !e.alive).length, dealt: Math.round(dealt), rockets: rk });
    })()`));
  };
  const out = {};
  for (const [k, w] of VARIANTS) {
    const rs = [1401, 1402, 1403, 1404, 1405, 1406, 1407, 1408].map((seed) => raid(w, seed));
    const avg = (f) => +(rs.reduce((s, x) => s + f(x), 0) / rs.length).toFixed(2);
    out[k] = { wins: rs.filter((x) => x.won).length + '/8', mortarsAlive: avg((x) => x.mortarsAlive) + ' of 2', mortarsBothAlive: rs.filter((x) => x.mortarsAlive === 2).length + '/8',
      mortarDmg: avg((x) => x.mortarDmg), escortsLost: avg((x) => x.escLost) + ' of 3', raidersKilled: avg((x) => x.foeLost) + ' of 4', dealt: avg((x) => x.dealt), t: avg((x) => x.t), rockets: avg((x) => x.rockets) };
    if (w) ok(rs.some((x) => x.rockets > 0), `${k}: the escorts fire the rack on the move`);
    else ok(rs.every((x) => x.rockets === 0), 'cannon only: no rockets');
  }
  M('escort', out);
}
// --- 5. Round 14: a mixed-force playtest against heavier armour (cannon only against the 40 / 8 s candidate, 60 / 6 s for comparison)
// Rebels: 4 Scrapjaws, 4 Rocket Crews, 2 Mortar Trucks, 3 Skirmishers attack-move 26 cells along the strip; Soviets: 2 Heavy Tanks, a
// Mammoth Tank, 4 Riflemen and 2 Grenadiers come the other way (first try: 3 Heavy Tanks, the Rebels lost 8/8 in every variant). "Swap": the same force with 2 Rocket Crews traded for 1 Scrapjaw
// ($500 for $600), to see whether rack Scrapjaws can take the Rocket Crews' place against armour. Per run: who won, mortars alive,
// losses by type, and the damage dealt to the heavy armour by Scrapjaw cannon, Scrapjaw rocket, Rocket Crew and the rest. 8 seeds.
if (on('mixed')) {
  run(`var dmgLog = null, dmg0 = damage; damage = function (t, amount, wh, attacker, from) {
    const h = t.hp; dmg0.apply(null, arguments);
    if (dmgLog && attacker && t.kind === 'unit' && (t.type === 'htank' || t.type === 'mammoth') && attacker.team === 0) {
      const k = attacker.type === 'scrapjaw' ? (amount > 36 ? 'rack' : 'cannon') : attacker.type;   // (the rocket's 40 or 60 against the cannon's 28, veterancy at most x1.25)
      dmgLog[k] = (dmgLog[k] || 0) + Math.max(0, h - Math.max(0, t.hp));
    }
  }; 0`);
  const fight = (w, swap, seed) => {
    world('rebels', 'soviets', seed);
    return JSON.parse(run(`(() => {
      ${setVariant(w)}
      dmgLog = {};
      const x0 = SX - 13 * CELL, x1 = SX + 13 * CELL, mine = [], foe = [];
      const put = (t, team, x, y, list) => { const u = addUnit(t, team, x, y); list.push(u); return u; };
      const sj = ${swap ? 5 : 4}, rc = ${swap ? 2 : 4};
      for (let i = 0; i < sj; i++) put('scrapjaw', A, x0 + 50, SY + (i - (sj - 1) / 2) * 22, mine);
      for (let i = 0; i < rc; i++) put('rcrew', A, x0 + 30, SY + (i - (rc - 1) / 2) * 14, mine);
      for (let i = 0; i < 3; i++) put('skirm', A, x0 + 40, SY + (i - 1) * 30 + 6, mine);
      const mor = [put('mortar', A, x0, SY - 12, mine), put('mortar', A, x0, SY + 12, mine)];
      for (let i = 0; i < 2; i++) put('htank', B, x1, SY + (i - 0.5) * 24, foe);
      put('mammoth', B, x1 + 30, SY, foe);
      for (let i = 0; i < 6; i++) put(i < 4 ? 'rifle' : 'grenadier', B, x1 + 50, SY + (i - 2.5) * 12, foe);
      commandAttackMove(mine, x1, SY); commandAttackMove(foe, x0, SY);
      let t = 0;
      step(180, () => { t += 1 / 30; return foe.every((e) => !e.alive) || mine.every((e) => !e.alive); });
      const lost = {}; for (const e of mine) if (!e.alive) lost[e.type] = (lost[e.type] || 0) + 1;
      const armour = foe.filter((e) => e.type === 'htank' || e.type === 'mammoth');
      return JSON.stringify({ won: foe.every((e) => !e.alive), t: +t.toFixed(1), mortarsAlive: mor.filter((e) => e.alive).length, lost, armourKilled: armour.filter((e) => !e.alive).length,
        foeLeft: foe.filter((e) => e.alive).length, dmg: dmgLog, cost: mine.reduce((s, e) => s + e.def.cost, 0) });
    })()`));
  };
  const rowsOut = [];
  for (const [label, w, swap] of [['cannon only', null, false], ['40 / 8 s', { dmg: 40, rof: 8 }, false], ['60 / 6 s', { dmg: 60, rof: 6 }, false],
    ['cannon only, swap', null, true], ['40 / 8 s, swap', { dmg: 40, rof: 8 }, true]]) {
    const rs = [1501, 1502, 1503, 1504, 1505, 1506, 1507, 1508].map((seed) => fight(w, swap, seed));
    const avg = (f) => +(rs.reduce((s, x) => s + f(x), 0) / rs.length).toFixed(2);
    const dk = ['cannon', 'rack', 'rcrew', 'mortar', 'skirm'], dTot = avg((x) => dk.reduce((s, k) => s + (x.dmg[k] || 0), 0));
    const share = {}; for (const k of dk) share[k] = Math.round(100 * avg((x) => x.dmg[k] || 0) / (dTot || 1)) + '%';
    const out = { label, cost: rs[0].cost, wins: rs.filter((x) => x.won).length + '/8', t: avg((x) => x.t), mortarsAlive: avg((x) => x.mortarsAlive) + ' of 2',
      bothMortars: rs.filter((x) => x.mortarsAlive === 2).length + '/8', scrapjawsLost: avg((x) => x.lost.scrapjaw || 0), rcrewLost: avg((x) => x.lost.rcrew || 0),
      skirmLost: avg((x) => x.lost.skirm || 0), armourKilled: avg((x) => x.armourKilled) + ' of 3', armourDmgShare: share };
    rowsOut.push(out);
    M('mixed', out);
    if (w) ok(rs.some((x) => (x.dmg.rack || 0) > 0), `${label}: the rack hits the heavy armour`); else ok(rs.every((x) => !x.dmg.rack), `${label}: no rack damage`);
  }
}
// Round 15: the carrier and village houses (Crossroads Village). Soldiers in a house are out of the aura's reach, so the carrier leaves
// them out of its groups: given a full house and a smaller group in the open it takes the group in the open; when that group goes into
// a house too, a carrier set up away from the base packs up and heads home instead of staying beside the house.
if (on('garrison')) {
  run(`seedRand(1701); newWorld('soviets', 'normal', 1701, 0, false, 'village', [{ faction: 'soviets', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
    G.me = 1; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    var A = G.teams[0], step = (s, f)  /* (aiCarrier as the computer's: its orders are not a player's, takeOver) */ => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (i % 30 === 0) { A.isAI = true; aiCarrier(A); A.isAI = false; } if (f && f() === true) return true; } return false; };
    for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
    for (const t of G.teams) G.fog[t.id].fill(1);
    var hs = G.houses.filter((h) => h.alive && h.cap >= 4 && !inBase(A, h)).sort((a, b) => b.cap - a.cap), H = hs[0], H2 = hs.find((h) => h !== H && Math.hypot(h.x - H.x, h.y - H.y) > 12 * CELL);
    var free = (x, y) => { const c = nearestFreeCell(cellOfPos(x, y), 8); return cellCenter(c); };
    var inside = [], open = [];
    for (let i = 0; i < Math.min(H.cap, 6); i++) { const p = free(H.x + 2 * CELL, H.y + 2 * CELL); inside.push(addUnit('rifle', A, p.x, p.y)); }
    commandGarrison(inside, H);
    0`);
  const nIn = +run(`step(40, () => inside.every((u) => u.inHouse === H)); inside.filter((u) => u.inHouse === H).length`);
  const r = JSON.parse(run(`(() => {
    const far = free(H2.x + 2 * CELL, H2.y + 2 * CELL);
    for (let i = 0; i < 4; i++) { const p = free(far.x + (i % 2) * CELL, far.y + Math.floor(i / 2) * CELL); open.push(addUnit('rifle', A, p.x, p.y)); }
    for (const u of open) setGuard(u, u.x, u.y);
    const p0 = free(H.x, H.y + 3 * CELL), car = addUnit('ccar', A, p0.x, p0.y); setGuard(car, car.x, car.y);
    step(60, () => car.setup >= 1 && !car.dest);
    const ids = new Set(car.aiGrp || []), cx = open.reduce((s, u) => s + u.x, 0) / 4, cy = open.reduce((s, u) => s + u.y, 0) / 4;
    const first = { inGroup: [...ids].filter((id) => inside.some((u) => u.id === id)).length, openInGroup: open.filter((u) => ids.has(u.id)).length,
      set: +(car.setup || 0).toFixed(2), toOpen: +(Math.hypot(car.x - cx, car.y - cy) / CELL).toFixed(1), toHouse: +(Math.hypot(car.x - H.x, car.y - H.y) / CELL).toFixed(1), inBase: inBase(A, car),
      dbg: { dest: !!car.dest, np: !!car.needPath, dw: !!car.depWant, deploys: car.aiDeploys || 0, order: car.order.type, manual: !!car.manual, mov: open.filter((u) => u.dest || u.needPath).length, planner: !!aiOf(A).planner } };
    commandGarrison(open, H2);
    step(40, () => open.every((u) => u.inHouse === H2));
    step(30);
    return JSON.stringify({ first, openIn: open.filter((u) => u.inHouse === H2).length, after: { grp: (car.aiGrp || []).length, set: +(car.setup || 0).toFixed(2), dep: !!car.depWant, home: car.aiHome || 0,
      moving: !!(car.dest || car.needPath), toHouse2: +(Math.hypot(car.x - H2.x, car.y - H2.y) / CELL).toFixed(1), inBase: inBase(A, car) } });
  })()`));
  M('garrison', Object.assign({ houseCap: +run('H.cap'), inHouse: nIn }, r));
  ok(nIn >= 4, `${nIn} riflemen went into a house of ${run('H.cap')}`);
  ok(r.first.inGroup === 0 && r.first.openInGroup === 4, `the carrier's group is the 4 in the open, none of the ${nIn} in the house (${r.first.openInGroup} / ${r.first.inGroup})`);
  ok(r.first.set >= 1 && r.first.toOpen <= 2.5, `it set up by them: ${r.first.toOpen} cells from them, ${r.first.toHouse} from the full house`);
  ok(r.after.grp === 0 && r.after.set < 1 && r.after.home >= 1, `when they go into a house too it packs up and heads home (group ${r.after.grp}, set ${r.after.set}, home orders ${r.after.home}, ${r.after.toHouse2} cells from that house)`);
}
// Round 15: the playtest record's rack comparison (rank.js G.log.pt.armor) in one mixed fight each way: the rack's research, the first
// brush with heavy armour, Rocket Crews bought after it, Mortars lost, and the damage to heavy armour split by weapon (cannon AP, rack AT).
if (on('record')) {
  for (const w of [null, { dmg: 40, rof: 8 }]) {
    world('rebels', 'soviets', 1601);
    const r = JSON.parse(run(`(() => {
      ${setVariant(w)}
      G.log.pt.armor = null; ptArm(0);   // (the battle began before the test's switch; in a game ?rack=1 is set before it starts)
      ptBuy(A, 'rcrew');
      const x0 = SX - 13 * CELL, x1 = SX + 13 * CELL, mine = [], foe = [];
      const put = (t, team, x, y, list) => { const u = addUnit(t, team, x, y); list.push(u); return u; };
      for (let i = 0; i < 4; i++) put('scrapjaw', A, x0 + 50, SY + (i - 1.5) * 22, mine);
      for (let i = 0; i < 4; i++) put('rcrew', A, x0 + 30, SY + (i - 1.5) * 14, mine);
      const mor = [put('mortar', A, x0, SY - 12, mine), put('mortar', A, x0, SY + 12, mine)];
      for (let i = 0; i < 3; i++) put('htank', B, x1, SY + (i - 1) * 24, foe);
      commandAttackMove(mine, x1, SY); commandAttackMove(foe, x0, SY);
      step(150, () => foe.every((e) => !e.alive) || mine.every((e) => !e.alive));
      ptBuy(A, 'rcrew'); ptBuy(A, 'mortar');
      const S = G.log.pt.armor.sides[0];
      return JSON.stringify({ S, rack: G.log.pt.armor.rack, mortDead: mor.filter((e) => !e.alive).length, lines: ptLines(G.log.pt).slice(-2) });
    })()`));
    M('record', r);
    const tag = w ? 'rack 40 / 8 s' : 'cannon only';
    // The rack has been offered in every battle since 2026-12-12 (world.js newWorld: G.tests = { rack: true }; docs/NOTES.md, Round 12
    // table, `rack` row), so the record's header says "rack offered" in both runs; a cannon-only side shows as "rack not researched".
    ok(r.rack === true && r.lines[0].includes('rack offered (40 damage / 8 s)') && r.lines[1].includes(w ? 'rack researched' : 'rack not researched'), `${tag}: the record says which test it was (${r.lines[0]}; ${r.lines[1].split(';')[0]})`);
    ok(w ? r.S.rackDone !== null : r.S.rackDone === null, `${tag}: the rack's research time ${w ? 'recorded' : 'absent'} (${r.S.rackDone})`);
    ok(r.S.met !== null && r.S.buy.rcrew === 2 && r.S.rcAfter === 1 && r.S.buy.mortar === 1, `${tag}: first brush with armour at ${r.S.met} s; Rocket Crews bought before and after it counted apart`);
    ok(r.S.mortLost === r.mortDead, `${tag}: Mortars lost ${r.S.mortLost} (dead ${r.mortDead})`);
    ok((r.S.dmg.cannon || 0) > 0 && (r.S.dmg.rcrew || 0) > 0 && (w ? (r.S.dmg.rack || 0) > 0 : !r.S.dmg.rack), `${tag}: damage to heavy armour split by weapon ${JSON.stringify(r.S.dmg)}`);
  }
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
