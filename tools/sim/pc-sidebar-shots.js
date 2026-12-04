// Screenshots of the tabbed sidebar on computers (PC test build) at normal play scale, the battlefield in view.
// node tools/sim/pc-sidebar-shots.js <repo> <out dir> [prefix]
// For each window size (1280x720, 1920x1080): the Build tab (a Power Plant ready to place, a second structure queue
// working) and the Vehicles tab (available cards, a tank in production with more queued, an APC queued, the jet
// unavailable with the Airfield's pads full), saved as
// <prefix>-<w>x<h>-build.png and <prefix>-<w>x<h>-vehicles.png. Prints page errors.
const { chromium } = require('playwright');
const root = process.argv[2], out = process.argv[3], prefix = process.argv[4] || 'sidebar';
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 90000, polling: 100 });
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('file://' + root + '/index.html?pcproto=1');
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate(() => {
      __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
      const s = document.getElementById('splash'); if (s) s.remove();
      const team = G.teams[G.me]; team.credits = 30000;
      for (const t of ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'helipad', 'airfield', 'dome', 'tech']) {
        const at = aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1;
      }
      G.paused = false;
    });
    await p.waitForTimeout(1000); await loaded(p);
    await p.evaluate(() => {
      const t = G.teams[G.me];
      __ps.startProduction(t, 'power'); t.queues.structure.progress = 0.999;
      __ps.startProduction(t, 'turret'); t.queues.defense.progress = 0.3;
      for (const k of ['mtank', 'mtank', 'apc']) __ps.startProduction(t, k); t.queues.vehicle[0].progress = 0.45;
      for (const k of ['rifle', 'rifle', 'rifle']) __ps.startProduction(t, k);
      if (t.queues.heli) { __ps.startProduction(t, (Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].cat === 'heli' && UNIT_DEFS[k].producer === 'helipad'))); }
      // the Airfield's pads all taken by jets: the jet card cannot be ordered (unavailable: PADS FULL)
      const jet = Object.keys(UNIT_DEFS).find((k) => UNIT_DEFS[k].cat === 'jet' && (UNIT_DEFS[k].factions || []).includes(t.faction));
      if (jet) for (let i = 0; i < 4; i++) spawnUnit(t, jet);
      for (const k of Object.keys(t.powers || {})) t.powers[k] = POWERS[k].charge * (k === 'spy' ? 1 : 0.4);
      // the view on the base, at the normal zoom
      const cy = buildingsOf(G.me).find((e) => e.type === 'cy'), f = __ps.fieldRect(), cam = __ps.cam, [sx, sy] = EditorHooks.w2s(cy.x, cy.y);
      cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z;
    });
    await p.waitForTimeout(1500); await loaded(p);
    for (const tab of ['build', 'vehicles']) {
      await p.click(`#tabBar [data-tab="${tab}"]`);
      await p.waitForTimeout(1500);
      await p.mouse.move(w / 3, h / 2);
      await p.screenshot({ path: `${out}/${prefix}-${w}x${h}-${tab}.png` });
      console.log(w, h, tab, 'cards fully in view', await p.evaluate(() => { const g = document.querySelector('#tabGrid').getBoundingClientRect(); return [...document.querySelectorAll('#tabGrid .cameo')].filter((c) => { const r = c.getBoundingClientRect(); return r.top >= g.top - 1 && r.bottom <= g.bottom + 1; }).length; }));
    }
    console.log(w, h, 'zoom', await p.evaluate(() => __ps.cam.z), errs.length ? errs : 'no page errors');
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
