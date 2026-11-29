// The simulation is the same with pre-rendered vehicles and with voxels: one battle (Medium Tanks of both sides, Heavy
// Tanks, infantry; moving, pathfinding round each other, fighting; the computer opponent playing) run twice, ?veh=sprite
// and ?veh=voxel, with Math.random seeded and the clock frozen inside every update() (pathfinding has a time budget) and
// the game's own frame loop held, then the
// state compared (every unit's place, facings, health, orders' kind; shots, credits, the computer's money and buildings).
//   node tools/blender/preview/sim-ab.js [seconds of battle]
const { chromium } = require('playwright'); const crypto = require('crypto');
const secs = +(process.argv[2] || 90);
async function run(b, mode) {
  const p = await b.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html?hd=1&veh=' + mode);
  if (mode === 'sprite') await p.waitForFunction(() => RHVeh.ready('mtank'), null, { timeout: 30000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 0.5, null, { timeout: 120000 });
  const r = await p.evaluate((secs) => {
    G.paused = true;   // (the page's loop no longer steps the battle: only this does, seeded)
    let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, native = Math.random;
    let fake = 0; const pnow = performance.now.bind(performance);
    // (also the clock: world.js gives pathfinding a time budget a step, so a faster or slower moment changes paths; frozen
    // inside each step, both runs do the same work)
    const step = (dt) => { Math.random = rnd; fake += 33; performance.now = () => fake; try { G.paused = false; update(dt); } finally { G.paused = true; Math.random = native; performance.now = pnow; } };
    Math.random = rnd;
    newWorld('allies', 'normal', 777, 0, false, 'river');   // (the world made inside the seeded section: the same starts)
    G.paused = true;
    const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me);
    const mine = [];
    for (let k = 0; k < 8; k++) { const u = addUnit('mtank', me, base.x - 80 + (k % 4) * 26, base.y + 70 + Math.floor(k / 4) * 26); mine.push(u); }
    for (let k = 0; k < 6; k++) addUnit('rifle', me, base.x - 40 + k * 8, base.y + 120);
    for (let k = 0; k < 4; k++) addUnit('htank', en, base.x + 260, base.y + 40 + k * 28);
    for (let k = 0; k < 3; k++) addUnit('mtank', en, base.x + 300, base.y + 60 + k * 28);
    Math.random = native;
    commandMove(mine, base.x + 240, base.y + 60);
    // Drawn as it goes (hullSprite and friends are the wrapped ones): every 3rd step, each unit's pictures asked for, so a
    // drawing path that touched the simulation would show.
    for (let i = 0; i < secs * 30; i++) {
      step(1 / 30);
      if (i % 3 === 0) for (const e of G.entities) if (e.alive && e.kind === 'unit') { const pal = palFor(e.faction); hullSprite(e, pal); turretSprite(e, pal); if (typeof barrelSprite === 'function') barrelSprite(e, pal); }
    }
    const units = G.entities.filter((e) => e.kind === 'unit').map((e) => [e.id, e.type, e.team, e.alive, Math.round(e.x * 100), Math.round(e.y * 100), Math.round((e.face || 0) * 1000), Math.round((e.tface || 0) * 1000), Math.round(e.hp * 10), e.order && e.order.type]);
    const blds = G.entities.filter((e) => e.kind === 'bld').map((e) => [e.id, e.type, e.team, e.alive, Math.round(e.hp)]);
    return { t: G.t, units, blds, shots: G.projectiles.length, credits: G.teams.map((t) => Math.round(t.credits || 0)), sprite: typeof RHVeh !== 'undefined' && RHVeh.active({ type: 'mtank' }) };
  }, secs);
  await p.close();
  const h = crypto.createHash('sha1').update(JSON.stringify({ units: r.units, blds: r.blds, shots: r.shots, credits: r.credits })).digest('hex').slice(0, 16);
  return { ...r, h, errs };
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const [ma, mb] = (process.env.MODES || 'sprite,voxel').split(','), A = await run(b, ma), B = await run(b, mb);
  await b.close();
  const alive = (r) => r.units.filter((u) => u[3]).length;
  console.log(`pre-rendered (drawn from sprites: ${A.sprite}): t ${A.t.toFixed(1)} s, ${A.units.length} units (${alive(A)} alive), state ${A.h}`);
  console.log(`voxel        (drawn from sprites: ${B.sprite}): t ${B.t.toFixed(1)} s, ${B.units.length} units (${alive(B)} alive), state ${B.h}`);
  let diff = 0; A.units.forEach((u, i) => { if (JSON.stringify(u) !== JSON.stringify(B.units[i])) { if (diff++ < 5) console.log('differs:', JSON.stringify(u), JSON.stringify(B.units[i])); } });
  console.log(A.h === B.h ? 'IDENTICAL: the simulation does not depend on how vehicles are drawn' : `DIFFERENT (${diff} units)`, A.errs.concat(B.errs).slice(0, 3));
})();
