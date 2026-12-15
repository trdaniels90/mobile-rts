// Sandstorm Launcher (the Rebel "SCUD") on Attack move, against the Soviet V2 as the reference (owner's list 2026-12-15, item 16).
// For each launcher, alone and in a mixed group with two tanks: it heads for the spot, stops to fire at a target that comes into
// range, never fires inside its minimum range, moves on after the target dies, and holds the spot at the end. Also a manual
// attack order on a target too close (inside the dead zone): it backs off or picks a firing spot, never sits there.
// Headless. node tools/sim/scud-amove.js <repo>
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
function scenario(type, mixed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', 5); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; } G.fog[0].fill(1); G.fog[1].fill(1); 0`);
  return run(`(() => {
    const step = (s, f) => { for (let i = 0; i < s * 30; i++) { update(1 / 30); if (f) f(); } };
    const me = G.teams[0], cy = buildingsOf(0).find((b) => b.type === 'cy'), ecy = buildingsOf(1).find((b) => b.type === 'cy'), res = { type: ${JSON.stringify(type)}, mixed: ${mixed} };
    for (const b of G.entities) if (b.kind === 'bld') b.hp = b.maxHp = 1e9;
    for (const u of unitsOf(0).concat(unitsOf(1))) u.alive = false;
    const dx = ecy.x - cy.x, dy = ecy.y - cy.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const l = addUnit(${JSON.stringify(type)}, me, cy.x + 80, cy.y + 100); setGuard(l, l.x, l.y);
    const ox = l.x, oy = l.y, dest = { x: ox + ux * 1100, y: oy + uy * 1100 };
    const group = [l];
    if (${mixed}) for (let i = 0; i < 2; i++) { const u = addUnit('mtank', me, cy.x + 110 + i * 24, cy.y + 130); setGuard(u, u.x, u.y); group.push(u); }
    // two targets along the route: a tank that stands still, then (after the first dies) another farther on
    const tgt = (k) => { const u = addUnit('mtank', G.teams[1], ox + ux * k - uy * 30, oy + uy * k + ux * 30); setGuard(u, u.x, u.y); u.order.hold = true; u.cstance = 'holdfire'; u.hp = u.maxHp = 400; return u; };
    const a = tgt(500), b = tgt(1250);
    const w = l.def.weapon, min = w.minRange || 0, max = w.range;
    commandAttackMove(group, dest.x, dest.y);
    res.amove = !!(l.order && l.order.amove);
    const start = Math.hypot(l.x - dest.x, l.y - dest.y);
    let shots = 0, tooClose = 0, firedFrom = [], movedAfterA = false, aDeadAt = null, maxStill = 0, still = 0, lx = l.x, ly = l.y;
    const n0 = { v: G.projectiles.length };
    const watch = () => {
      for (const p of G.projectiles) if (p.from === l && !p._seen) { p._seen = true; shots++; const t = [a, b].reduce((m, e) => Math.hypot(e.x - l.x, e.y - l.y) < Math.hypot(m.x - l.x, m.y - l.y) ? e : m);
        const d = Math.hypot(p.tx - l.x, p.ty - l.y); firedFrom.push(Math.round(d)); if (d < min - 20) tooClose++; }
      const mv = Math.hypot(l.x - lx, l.y - ly) > 0.3; lx = l.x; ly = l.y;
      if (!a.alive && aDeadAt === null) aDeadAt = G.t;
      if (aDeadAt !== null && mv && G.t - aDeadAt < 40) movedAfterA = true;
      still = mv ? 0 : still + 1 / 30; if (l.alive && l.order && l.order.amove && !l.target) maxStill = Math.max(maxStill, still);
    };
    step(120, watch);
    res.killedA = !a.alive; res.killedB = !b.alive; res.shots = shots; res.tooClose = tooClose; res.firedFrom = firedFrom.slice(0, 6).join(',');
    res.movedAfterA = movedAfterA; res.maxIdleOnAmove = Math.round(maxStill * 10) / 10;
    res.progress = Math.round(start - Math.hypot(l.x - dest.x, l.y - dest.y));
    res.arrived = Math.hypot(l.x - dest.x, l.y - dest.y) < 160; res.holding = l.order && l.order.type === 'guard' && !l.order.amove;
    res.min = min; res.max = max;
    // Manual attack inside the dead zone: target 60 px away. It must not stand there doing nothing for the whole time.
    const c = addUnit('mtank', G.teams[1], l.x + 60, l.y + 20); setGuard(c, c.x, c.y); c.order.hold = true; c.cstance = 'holdfire'; c.hp = c.maxHp = 400;
    commandAttack([l], c);
    const p0 = { x: l.x, y: l.y }; let s2 = shots; step(40, watch);
    res.deadZoneBackedOff = Math.hypot(l.x - p0.x, l.y - p0.y) > 20; res.deadZoneShots = shots - s2; res.deadZoneHit = !c.alive || c.hp < c.maxHp;
    return res;
  })()`);
}
const out = [];
for (const t of (process.argv[3] || 'sandstorm,v2rl').split(',')) for (const m of [false, true]) out.push(scenario(t, m));
let ok = true;
for (const r of out) {
  // (maxIdleOnAmove and killedB are reported, not judged: setting up and packing count as idle, and the Sandstorm's spread misses a lone tank often)
  const pass = r.amove && r.killedA && r.tooClose === 0 && r.movedAfterA && r.arrived && r.holding && r.deadZoneHit;
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify(r));
}
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
