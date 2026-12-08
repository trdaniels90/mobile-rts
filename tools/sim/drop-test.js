// Paratrooper drop sizes against one defended base (round 4, air candidate), headless. The Allies drop on the Soviet Construction Yard;
// the defender is the same every time: a SAM Site and an AA Gun's worth of anti-air (two SAM Sites), a Tesla Coil, two Flame Towers and a
// guard of 8 Rifle Infantry and 4 Grenadiers on Guard round the yard, at full power. Cases: 16 (Improved Drop III, one transport), 20
// (Airborne research, basic drop: two transports of 10) and 32 (Airborne with Improved Drop III: two of 16). Each case on `seeds` seeds;
// the same seed gives the same map and starts for every case. A measurement (no PASS or FAIL, except that nothing throws).
//   node tools/sim/drop-test.js <repo> [seeds=5] [map=bridge]
// Per drop: transports shot down (and the soldiers aboard lost), soldiers landed, soldiers killed in the air (still under the canopy),
// killed within 60 s of the drop, alive at 60 s, and what they destroyed (structures, defender's value lost).
const [root, seedsArg = '5', map = 'bridge', target = 'yard'] = process.argv.slice(2);   // target: yard (on the Construction Yard, inside the defences) or edge (the far side of its refinery, at the base's edge)
const vm = require('vm'), headless = require(root + '/server/headless.js');
const CASES = [{ n: 16, tier: 2, para2: false }, { n: 20, tier: 0, para2: true }, { n: 32, tier: 2, para2: true }];
const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v[Math.floor((v.length - 1) / 2)]; };
const out = {};
let thrown = 0;
for (const C of CASES) {
  out[C.n] = [];
  for (let s = 0; s < +seedsArg; s++) {
    const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
    try {
      run(`newWorld('allies', 'normal', ${5100 + s * 37}, 0, false, '${map}', [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]);
        for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0], B = G.teams[1];
        var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
        var place = (team, type, near, r0) => { const c = near; for (let d = r0 || 2; d < 30; d++) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, x = Math.round(c.cx + Math.cos(a) * d), y = Math.round(c.cy + Math.sin(a) * d);
          if (canPlace(team, type, x, y, 1)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
        var cyA = buildingsOf(0).find((b) => b.type === 'cy'), cyB = buildingsOf(1).find((b) => b.type === 'cy');
        for (const t of ['power', 'power', 'barracks', 'refinery', 'airfield']) place(A, t, cyA, 3);
        for (const t of ['apower', 'apower', 'apower', 'barracks', 'refinery', 'dome']) place(B, t, cyB, 3);
        for (const t of ['sam', 'sam', 'tesla', 'ftur', 'ftur']) place(B, t, cyB, 4);
        updatePower(); B.power.prod += 400;
        var guard = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, u = addUnit(i < 8 ? 'rifle' : 'grenadier', B, cyB.x + Math.cos(a) * 90, cyB.y + Math.sin(a) * 90); setGuard(u, u.x, u.y); guard.push(u); }
        for (const f of G.fog) f.fill(1);
        genOf(A).rank = 5; genOf(A).pts = 0; genOf(A).spent.para = ${C.tier}; if (${C.para2}) { A.upgrades = A.upgrades || {}; A.upgrades.para2 = true; }
        var X = { shot: 0, lostAboard: 0, landed: 0, air: 0, dead: 0, t0: 0, bld: 0, val: 0 };
        var dropped = 0; var dt = dropTroops; dropTroops = function (plane) { const n0 = unitsOf(0).filter((u) => u.gen).length; dt.apply(this, arguments); dropped++; X.landed += unitsOf(0).filter((u) => u.gen).length - n0; };
        var kl = kill; kill = function (e, by) {
          if (e && e.alive) {
            if (e.team === 0 && e.flight && e.flight.key === 'para' && !e.flight.done) { X.shot++; X.lostAboard += paraSquad(A).length; }
            if (e.team === 0 && e.gen && e.cls === 'inf') { if (G.t - X.t0 <= 60) X.dead++; if (e.chute > 0) X.air++; }
            if (e.team === 1 && e.kind === 'bld') { X.bld++; X.val += e.def.cost || 0; }
            if (e.team === 1 && e.kind === 'unit') X.val += e.def.cost || 0;
          }
          return kl.apply(this, arguments);
        };
        step(2); A.powers.para = POWERS.para.charge; X.t0 = G.t; var rf = buildingsOf(1).find((b) => b.type === 'refinery'), tg = '${target}' === 'edge' ? { x: rf.x + (rf.x - cyB.x) * 0.6, y: rf.y + (rf.y - cyB.y) * 0.6 } : { x: cyB.x, y: cyB.y };
        X.tgt = [Math.round(Math.hypot(tg.x - cyB.x, tg.y - cyB.y) / CELL)]; var ok = launchPower(A, 'para', tg.x, tg.y); 0`);
      run(`step(65); 0`);
      const r = JSON.parse(run(`JSON.stringify(Object.assign(X, { ok, squad: paraSquad(A).length, planes: ${C.para2} ? 2 : 1, alive: unitsOf(0).filter((u) => u.gen && u.cls === 'inf' && u.alive).length, cy: !!(cyB.alive) }))`));
      out[C.n].push(r);
      console.log(`drop ${C.n} seed ${s}: ${JSON.stringify(r)}`);
    } catch (e) { thrown++; console.log(`drop ${C.n} seed ${s}: ERROR ${e.message}`); }
  }
}
console.log(`\ntarget: ${target} (${map}, ${seedsArg} seeds)`);
console.log('drop  planes  shot down  soldiers lost aboard  landed  killed in the air  killed in 60 s  alive at 60 s  structures destroyed  defender value lost  (medians over seeds)');
for (const C of CASES) {
  const R = out[C.n], m = (k) => med(R.map((r) => r[k]));
  console.log(`${String(C.n).padEnd(5)} ${String(C.para2 ? 2 : 1).padEnd(7)} ${String(m('shot')).padEnd(10)} ${String(m('lostAboard')).padEnd(21)} ${String(m('landed')).padEnd(7)} ${String(m('air')).padEnd(18)} ${String(m('dead')).padEnd(15)} ${String(m('alive')).padEnd(14)} ${String(m('bld')).padEnd(21)} $${m('val')}   (yard destroyed ${R.filter((r) => !r.cy).length}/${R.length})`);
}
console.log(thrown ? `ERRORS: ${thrown}` : 'no errors');
process.exitCode = thrown ? 1 : 0;
