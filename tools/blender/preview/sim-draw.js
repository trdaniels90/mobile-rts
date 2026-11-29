// Drawing never touches the simulation: a seeded battle (Medium Tanks of both sides, Heavy Tanks, infantry; moving,
// pathfinding, fighting, the computer playing) stepped through update(), and after every step every unit drawn through
// art.js drawUnit (hull, turret, gun, their shadows, recoil, muzzle flash: the pre-rendered tanks' whole path) and every
// shot through its drawing hook, with the state of every unit and shot hashed before and after the drawing. Run with the
// pre-rendered tanks, then the same page switched to voxels (RHVeh.setPref) for the same check.
//   node tools/blender/preview/sim-draw.js [seconds]
const { chromium } = require('playwright');
const secs = +(process.argv[2] || 120);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] }), p = await b.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html?hd=1');
  await p.waitForFunction(() => RHVeh.ready('mtank'), null, { timeout: 30000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 0.5, null, { timeout: 120000 });
  for (const mode of ['sprite', 'voxel']) {
    const r = await p.evaluate(([secs, mode]) => {
      RHVeh.setPref(mode);
      G.paused = true;
      const native = Math.random; let s = 999; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      Math.random = rnd; newWorld('allies', 'normal', 555, 0, false, 'river'); G.paused = true;
      const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me), mine = [];
      for (let k = 0; k < 8; k++) mine.push(addUnit('mtank', me, base.x - 80 + (k % 4) * 26, base.y + 70 + Math.floor(k / 4) * 26));
      for (let k = 0; k < 4; k++) addUnit('htank', en, base.x + 260, base.y + 40 + k * 28);
      for (let k = 0; k < 3; k++) addUnit('mtank', en, base.x + 300, base.y + 60 + k * 28);
      Math.random = native;
      commandMove(mine, base.x + 240, base.y + 60);
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
      const state = () => JSON.stringify([G.entities.map((e) => [e.id, e.alive, e.x, e.y, e.face, e.tface, e.hp, e.order && e.order.type, e.shotAt, e.target && e.target.id]),
        G.projectiles.map((q) => [q.x, q.y, q.t, q.kind, q.x0, q.y0, q.h0, Object.keys(q).length]), G.t, G.teams.map((t) => t.credits)]);
      let checks = 0, changed = 0, drawnSprite = 0;
      for (let i = 0; i < secs * 30; i++) {
        Math.random = rnd; try { G.paused = false; update(1 / 30); } finally { G.paused = true; Math.random = native; }
        const before = state();
        for (const e of G.entities) if (e.alive && e.kind === 'unit') {
          g.setTransform(1, 0, 0, 1, 32 - e.x, 32 - e.y);
          drawUnit(g, e, G.t);
          if (e.type === 'mtank' && RHVeh.active(e.def) && RHVeh.hull(e, palFor(e.faction))) drawnSprite++;
        }
        for (const q of G.projectiles) if (q.h0 !== undefined) vehShotFix(q, q.x, q.y + 1);
        if (state() !== before) changed++;
        checks++;
      }
      return { mode, checks, changed, drawnSprite, t: G.t.toFixed(1), units: G.entities.filter((e) => e.kind === 'unit' && e.alive).length, shotsFired: G.entities.filter((e) => e.shotAt != null).length };
    }, [secs, mode]);
    console.log(JSON.stringify(r));
  }
  console.log(errs.length ? errs.slice(0, 5) : 'no page errors');
  await b.close();
})();
