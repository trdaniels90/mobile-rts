// Rebels: a mixed Route Post drop on defenders who have scouted the exit, with standard Rocket Crew fire (the baseline) and
// with Ambush Salvo (data.js RC_AMBUSH switched on for the run). Headless. node tools/sim/rebels-drop.js <repo> [seeds] [map]
// Two posts 30 cells apart; the squad (2 Militia, 2 Rocket Crews, a Skirmisher: the route's 6 places) goes in at the first.
// Around the exit, 4 to 5 cells out and facing it, the defenders: an Allied Light Tank, 3 Rifle Infantry and a Rocket Soldier,
// the exit post uncovered to them (scouted). Each run follows the drop for 20 s after the first unit is out.
// Recorded per run: the warning the defenders get (the 2.2 s arrival cue on the post, ROUTE_CUE, before the first unit is out),
// when the defenders first fire, when the squad first hurts them, the squad's damage in the first 3, 6 and 10 s (the Rocket
// Crews' apart), the rockets fired in the first 3 s, the defenders' damage, and the losses at 20 s.
// Also the Scrapjaw check: it cannot be sent into a Route Post. Ends with a table; PASS or FAIL only for the Scrapjaw check.
const vm = require('vm');
const [root, seedsArg = '8', map = 'bridge'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
let failed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) failed++; };

function drop(seed, ambush) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx), step = (sec) => { for (let i = 0; i < Math.round(sec * 30); i++) ctx.get('update')(1 / 30); };
  run(`newWorld('rebels', 'normal', ${seed}, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
    var R = G.teams[0], A = G.teams[1]; R.auto = A.auto = false; R.isAI = A.isAI = false;
    if (${ambush}) UNIT_DEFS.rcrew.ambush = RC_AMBUSH; else delete UNIT_DEFS.rcrew.ambush;
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false; G.entities = G.entities.filter((e) => e.alive);
    var cy = buildingsOf(0).find((b) => b.type === 'cy'), MIDc = MAP / 2;
    var P1 = addBuilding('route', R, cy.cx + 5, cy.cy + 5); P1.buildT = 1;
    var tx = Math.round(cy.cx + (MIDc - cy.cx) * 0.6), ty = Math.round(cy.cy + (MIDc - cy.cy) * 0.6), spot = null;
    for (let r = 0; r < 40 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = tx + dx, y = ty + dy; let free = true;
      for (let j = -4; j < 6; j++) for (let i = -4; i < 6; i++) { const c = idx(x + i, y + j); if (!inMap(x + i, y + j) || G.block[c] || G.bld[c] || G.terr[c] === 4 || G.terr[c] === 5 || (G.cliff && G.cliff[c])) free = false; }
      if (free) spot = [x, y];
    }
    var P2 = addBuilding('route', R, spot[0], spot[1]); P2.buildT = 1;
    for (let j = -10; j < 12; j++) for (let i = -10; i < 12; i++) if (inMap(spot[0] + i, spot[1] + j)) G.fog[1][idx(spot[0] + i, spot[1] + j)] = 1;   // the exit scouted
    var ex = P2.x, ey = P2.y, defs = [];
    [['ltank', 0], ['rifle', 0.9], ['rifle', -0.9], ['rifle', 1.8], ['rocket', -1.8]].forEach(([k, a], i) => {
      const r = (k === 'ltank' ? 5 : 4) * CELL, ang = 0.6 + a * 0.5, u = addUnit(k, A, ex + Math.cos(ang) * r, ey + Math.sin(ang) * r);
      u.face = u.tface = Math.atan2(ey - u.y, ex - u.x); u.hold = true; defs.push(u); });
    var sq = [['militia', 0], ['militia', 1], ['rcrew', 2], ['rcrew', 3], ['skirm', 4]].map(([k, i]) => addUnit(k, R, P1.x - 50 + i * 16, P1.y + 70));
    var LOG = { cueAt: null, firstOut: null, defFire: null, sqHit: null, hits: [], defDmg: 0, rockets: [] };
    var mineIds = new Set(sq.map((u) => u.id));
    var dm0 = damage; damage = function (t, amount, wh, attacker) { const h = t.hp; const r = dm0.apply(this, arguments);
      if (attacker && h > t.hp) { const d = h - Math.max(0, t.hp);
        if (attacker.team === 0 && t.team === 1) { LOG.hits.push([G.t, d, attacker.type]); if (LOG.sqHit === null) LOG.sqHit = G.t; }
        if (attacker.team === 1 && t.team === 0 && t.kind === 'unit') LOG.defDmg += d; }
      return r; };
    var fw0 = fireWeapon; fireWeapon = function (src, w, t) { if (src.team === 1 && t && t.team === 0 && t.kind === 'unit' && LOG.defFire === null) LOG.defFire = G.t; if (src.type === 'rcrew') LOG.rockets.push(G.t); return fw0.apply(this, arguments); };
    commandRoute(sq, P1); 0`);
  // until the first unit is out (new Rebel units near the exit), noting when the cue starts
  for (let t = 0; t < 40; t += 1 / 30) {
    step(1 / 30);
    const s = run(`(() => { if (LOG.cueAt === null && P2.routeIn && P2.routeIn - G.t <= ROUTE_CUE) LOG.cueAt = G.t;
      const out = unitsOf(0).filter((u) => Math.hypot(u.x - ex, u.y - ey) < 3 * CELL);
      if (out.length && LOG.firstOut === null) LOG.firstOut = G.t; return LOG.firstOut !== null; })()`);
    if (s) break;
  }
  step(20);
  return run(`(() => { const t0 = LOG.firstOut, within = (s, f) => Math.round(LOG.hits.filter((h) => h[0] - t0 <= s && (!f || h[2] === f)).reduce((a, h) => a + h[1], 0));
    return { seed: ${seed}, ambush: ${ambush}, warning: LOG.cueAt !== null ? +(t0 - LOG.cueAt).toFixed(2) : null,
      defFire: LOG.defFire !== null ? +(LOG.defFire - t0).toFixed(2) : null, sqHit: LOG.sqHit !== null ? +(LOG.sqHit - t0).toFixed(2) : null,
      dmg3: within(3), dmg6: within(6), dmg10: within(10), rc3: within(3, 'rcrew'), rc6: within(6, 'rcrew'), rockets3: LOG.rockets.filter((x) => x - t0 <= 3).length,
      defDmg: Math.round(LOG.defDmg), defLost: defs.filter((u) => !u.alive).length, tankDead: !defs[0].alive, sqLeft: unitsOf(0).length }; })()`);
}

console.log('Scrapjaw and the Route Post');
{
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', 77, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
    var R = G.teams[0], cy = buildingsOf(0).find((b) => b.type === 'cy');
    var P1 = addBuilding('route', R, cy.cx + 5, cy.cy + 5); P1.buildT = 1; var P2 = addBuilding('route', R, cy.cx + 5, cy.cy - 9); P2.buildT = 1;
    var T = addUnit('scrapjaw', R, P1.x, P1.y + 80), M = addUnit('militia', R, P1.x + 20, P1.y + 80); commandRoute([T, M], P1); 0`);
  ok(run(`!routeUnit(T) && UNIT_DEFS.scrapjaw.noRoute && T.order.type !== 'route' && M.order.type === 'route'`), 'a Scrapjaw cannot be sent into a Route Post (a Militiaman with it can)');
  for (let i = 0; i < 30 * 12; i++) ctx.get('update')(1 / 30);
  ok(run(`T.alive && !R.route.transit.some((tr) => tr.units.some((u) => u.type === 'scrapjaw')) && !(R.route.gather && R.route.gather.units && R.route.gather.units.some((u) => u.type === 'scrapjaw'))`), 'it never goes underground');
}

console.log('\nRoute Post drop on a scouted exit: standard Rocket Crew fire, then Ambush Salvo');
const rows = [];
for (const amb of [false, true]) for (let s = 0; s < +seedsArg; s++) { const r = drop(7300 + s * 53, amb); rows.push(r); console.log('  ' + JSON.stringify(r)); }
const avg = (a, f) => (a.reduce((s, x) => s + (f(x) || 0), 0) / a.length);
const rng = (a, f) => { const v = a.map(f).filter((x) => x !== null); return v.length ? `${Math.min(...v).toFixed(1)}–${Math.max(...v).toFixed(1)}` : '-'; };
console.log('\nRocket Crew fire     warning (cue before 1st out)  defenders 1st shot after out  squad 1st hit after out  rockets in 3 s  dmg 3 s (RC)   dmg 6 s (RC)   dmg 10 s  defender dmg  defenders lost / 5  tank killed  squad left / 5');
for (const amb of [false, true]) {
  const rs = rows.filter((r) => r.ambush === amb);
  console.log(`${(amb ? 'Ambush Salvo' : 'standard').padEnd(20)} ${rng(rs, (r) => r.warning).padEnd(29)} ${rng(rs, (r) => r.defFire).padEnd(29)} ${rng(rs, (r) => r.sqHit).padEnd(24)} ${avg(rs, (r) => r.rockets3).toFixed(1).padEnd(15)} ${(avg(rs, (r) => r.dmg3).toFixed(0) + ' (' + avg(rs, (r) => r.rc3).toFixed(0) + ')').padEnd(14)} ${(avg(rs, (r) => r.dmg6).toFixed(0) + ' (' + avg(rs, (r) => r.rc6).toFixed(0) + ')').padEnd(14)} ${avg(rs, (r) => r.dmg10).toFixed(0).padEnd(9)} ${avg(rs, (r) => r.defDmg).toFixed(0).padEnd(13)} ${avg(rs, (r) => r.defLost).toFixed(1).padEnd(19)} ${(rs.filter((r) => r.tankDead).length + '/' + rs.length).padEnd(12)} ${avg(rs, (r) => r.sqLeft).toFixed(1)}`);
}
console.log(failed ? `FAIL (${failed})` : 'PASS');
process.exitCode = failed ? 1 : 0;
