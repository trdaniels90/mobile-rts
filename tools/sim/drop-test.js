// Paratrooper drop sizes against one defended base (round 4, air candidate), headless. The Allies drop on the Soviet Construction Yard,
// at the edge of its base, or on its expansion; the defender is the same every time: a SAM Site and an AA Gun's worth of anti-air (two SAM Sites), a Tesla Coil, two Flame Towers and a
// guard of 8 Rifle Infantry and 4 Grenadiers on Guard round the yard, at full power; and a lightly defended expansion a third of the way
// toward the Allies: a Refinery, one Flame Tower and 2 Rifle Infantry on Guard (round 4). Cases: 16 (Improved Drop III, one transport), 20
// (Airborne research, basic drop: two transports of 10) and 32 (Airborne with Improved Drop III: two of 16). Each case on `seeds` seeds;
// the same seed gives the same map and starts for every case. A measurement (no PASS or FAIL, except that nothing throws).
//   node tools/sim/drop-test.js <repo> [seeds=5] [map=bridge] [target=yard|edge|exp]
// Per drop: transports shot down (and the soldiers aboard lost), soldiers landed, soldiers killed in the air (still under the canopy),
// killed within 60 s of the drop, alive at 60 s, and what they destroyed (structures, defender's value lost, damage done). The defender's
// time to react: from the power's launch, when a transport is first within sight of anything of the defender's, when the first soldier
// lands, when the defender first hits a soldier; react = first sighted to first landed.
const [root, seedsArg = '5', map = 'bridge', target = 'yard'] = process.argv.slice(2);   // target: yard (on the Construction Yard, inside the defences), edge (the far side of its refinery, at the base's edge) or exp (its expansion's refinery)
const vm = require('vm'), headless = require(root + '/server/headless.js');
// (round 5: 24 is option B, each of two transports carrying 12 at the top tier; round 6: rank.js GEN_DROPS, G.drop '24' or '32')
const CASES = [{ n: 16, tier: 2, para2: false }, { n: 20, tier: 0, para2: true }, { n: 32, tier: 2, para2: true }, { n: 24, tier: 2, para2: true, drop: '24' }];
const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v[Math.floor((v.length - 1) / 2)]; };
const out = {};
let thrown = 0;
for (const C of CASES) {
  out[C.n] = [];
  for (let s = 0; s < +seedsArg; s++) {
    const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
    try {
      // (round 5: the game's randomness seeded per seed, the same for every case, and the clock held for path finding: world.js clockFix)
      run(`clockFix = 0; (() => { let t = ${(5100 + s * 37) * 7919}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })(); 0`);
      run(`newWorld('allies', 'normal', ${5100 + s * 37}, 0, false, '${map}', [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]);
        for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0], B = G.teams[1];
        var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
        var place = (team, type, near, r0) => { const c = near; for (let d = r0 || 2; d < 30; d++) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, x = Math.round(c.cx + Math.cos(a) * d), y = Math.round(c.cy + Math.sin(a) * d);
          if (canPlace(team, type, x, y, 1)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
        var cyA = buildingsOf(0).find((b) => b.type === 'cy'), cyB = buildingsOf(1).find((b) => b.type === 'cy');
        for (const t of ['power', 'power', 'barracks', 'refinery', 'airfield']) place(A, t, cyA, 3);
        for (const t of ['apower', 'apower', 'apower', 'barracks', 'refinery', 'dome']) place(B, t, cyB, 3);
        for (const t of ['sam', 'sam', 'tesla', 'ftur', 'ftur']) place(B, t, cyB, 4);
        var free = (type, x, y) => { const d = BUILD_DEFS[type]; if (x < 2 || y < 2 || x + d.w > MAP - 2 || y + d.h + 2 > MAP - 2) return false;
          for (let j = y - 1; j < y + d.h + 2; j++) for (let i = x - 1; i < x + d.w + 1; i++) { const c = idx(i, j); if (G.block[c] || G.bld[c] || G.ore[c] > 0 || G.terr[c] === 4 || G.terr[c] === 5) return false; } return true; };
        var putFar = (type, c) => { for (let d = 0; d < 20; d++) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, x = Math.round(c.cx + Math.cos(a) * d), y = Math.round(c.cy + Math.sin(a) * d);
          if (free(type, x, y)) { const b = addBuilding(type, B, x, y); b.buildT = 1; return b; } } return null; };
        var ex = { cx: Math.round(cyB.cx + (cyA.cx - cyB.cx) / 3), cy: Math.round(cyB.cy + (cyA.cy - cyB.cy) / 3) }, exRef = putFar('refinery', ex), exTur = putFar('ftur', { cx: exRef.cx + 4, cy: exRef.cy });
        for (let i = 0; i < 2; i++) { const u = addUnit('rifle', B, exRef.x + (i ? 40 : -40), exRef.y + 50); setGuard(u, u.x, u.y); }
        updatePower(); B.power.prod += 400;
        var guard = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, u = addUnit(i < 8 ? 'rifle' : 'grenadier', B, cyB.x + Math.cos(a) * 90, cyB.y + Math.sin(a) * 90); setGuard(u, u.x, u.y); guard.push(u); }
        for (const f of G.fog) f.fill(1);
        G.drop = '${C.drop || '32'}'; genOf(A).rank = 5; genOf(A).pts = 0; genOf(A).spent.para = ${C.tier}; if (${C.para2}) { A.upgrades = A.upgrades || {}; A.upgrades.para2 = true; }
        var X = { shot: 0, lostAboard: 0, landed: 0, air: 0, dead: 0, t0: 0, bld: 0, val: 0, dmg: 0, seen: null, land: null, hit: null };
        var watch = () => { if (X.seen === null) for (const p of G.entities) { if (!p.alive || p.team !== 0 || !p.flight || p.flight.key !== 'para') continue;
            if (G.entities.some((e) => e.alive && e.team === 1 && Math.hypot(e.x - p.x, e.y - p.y) < ((e.def && e.def.sight) || 5) * CELL)) { X.seen = G.t - X.t0; break; } }
          if (X.land === null && unitsOf(0).some((u) => u.gen && u.cls === 'inf' && !(u.chute > 0))) X.land = G.t - X.t0; };
        step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); watch(); } };
        var dm = damage; damage = function (t, amount, wh, att) { const hp = t && t.alive ? t.hp : 0, r = dm.apply(this, arguments);
          if (t && att && att.team === 1 && t.team === 0 && t.gen && X.hit === null) X.hit = G.t - X.t0;
          if (t && att && att.team === 0 && att.gen && t.team === 1) X.dmg += Math.max(0, hp - Math.max(0, t.alive ? t.hp : 0)); return r; };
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
        step(2); A.powers.para = POWERS.para.charge; X.t0 = G.t; var rf = buildingsOf(1).find((b) => b.type === 'refinery' && b !== exRef), tg = '${target}' === 'exp' ? { x: exRef.x, y: exRef.y } : '${target}' === 'edge' ? { x: rf.x + (rf.x - cyB.x) * 0.6, y: rf.y + (rf.y - cyB.y) * 0.6 } : { x: cyB.x, y: cyB.y };
        X.tgt = [Math.round(Math.hypot(tg.x - cyB.x, tg.y - cyB.y) / CELL)]; var ok = launchPower(A, 'para', tg.x, tg.y); 0`);
      run(`step(65); 0`);
      const r = JSON.parse(run(`JSON.stringify(Object.assign(X, { ok, squad: paraSquad(A).length, planes: ${C.para2} ? 2 : 1, alive: unitsOf(0).filter((u) => u.gen && u.cls === 'inf' && u.alive).length, cy: !!(cyB.alive), exp: !!(exRef && exRef.alive), ref: !!(rf && rf.alive), sent: paraSquad(A).length * (${C.para2} ? 2 : 1), dmg: Math.round(X.dmg), seen: X.seen === null ? null : +X.seen.toFixed(1), land: X.land === null ? null : +X.land.toFixed(1), hit: X.hit === null ? null : +X.hit.toFixed(1), react: X.seen !== null && X.land !== null ? +(X.land - X.seen).toFixed(1) : null }))`));
      out[C.n].push(r);
      console.log(`drop ${C.n} seed ${s}: ${JSON.stringify(r)}`);
    } catch (e) { thrown++; console.log(`drop ${C.n} seed ${s}: ERROR ${e.message}`); }
  }
}
console.log(`\ntarget: ${target} (${map}, ${seedsArg} seeds)`);
console.log('drop  planes  shot down  soldiers lost aboard  landed  killed in the air  killed in 60 s  alive at 60 s  structures destroyed  defender value lost  damage done  sighted / landed / first hit / react (s)  (medians over seeds)');
for (const C of CASES) {
  const R = out[C.n], m = (k) => med(R.map((r) => r[k]));
  console.log(`${String(C.n).padEnd(5)} ${String(C.para2 ? 2 : 1).padEnd(7)} ${String(m('shot')).padEnd(10)} ${String(m('lostAboard')).padEnd(21)} ${String(m('landed')).padEnd(7)} ${String(m('air')).padEnd(18)} ${String(m('dead')).padEnd(15)} ${String(m('alive')).padEnd(14)} ${String(m('bld')).padEnd(21)} $${String(m('val')).padEnd(19)} ${String(m('dmg')).padEnd(12)} ${m('seen')} / ${m('land')} / ${m('hit')} / ${m('react')}   (yard destroyed ${R.filter((r) => !r.cy).length}/${R.length}, refinery destroyed: main ${R.filter((r) => !r.ref).length}/${R.length}, expansion ${R.filter((r) => !r.exp).length}/${R.length}; soldiers sent ${m('sent')})`);
}
console.log(thrown ? `ERRORS: ${thrown}` : 'no errors');
process.exitCode = thrown ? 1 : 0;
