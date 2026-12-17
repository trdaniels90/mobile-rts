// Screenshots of the PC sidebar and the selection panel in a battle (owner's list of 2026-12-15, items 7 and 8).
// node tools/sim/pc-hud-shots.js <repo> <out dir> [sizes] [factions] [query]
//   sizes: 1920x1080@1,2560x1440@1,2560x1440@1.5 (the default: 1080p, 1440p, 4K at 150%); factions: allies,soviets,rebels
//   query: extra address switches (e.g. hud=old for the sidebar as it was)
// Per size and faction: <out>/hud-<faction>-<w>x<h>@<dpr>-army.png (a mixed army of 24 selected, the Vehicles tab, a tank in
// production) and -bld.png (the War Factory selected). Prints page errors and the sizes of the sidebar, radar and cards.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3] || '.');
const sizes = (process.argv[4] || '1920x1080@1,2560x1440@1,2560x1440@1.5').split(',').map((s) => { const [wh, d] = s.split('@'); const [w, h] = wh.split('x').map(Number); return { w, h, dpr: +(d || 1) }; });
const factions = (process.argv[5] || 'allies,soviets,rebels').split(',');
const query = process.argv[6] || '';
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 120000, polling: 100 });
(async () => {
  // served on localhost like a hosted page (WebGL on, the baked ground loads); file:// left the battlefield black
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  for (const { w, h, dpr } of sizes) for (const fac of factions) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await ctx.route(/supabase\.co|fly\.dev/, (r) => r.abort());
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base + '/index.html' + (query ? '?' + query : ''));
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate((fac) => {
      const foe = fac === 'soviets' ? 'allies' : 'soviets';
      __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: foe, ally: 1, ai: true, diff: 'easy' }]);
      document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
      const s = document.getElementById('splash'); if (s) s.remove();
    }, fac);
    await p.waitForTimeout(1500); await loaded(p);
    const info = await p.evaluate(() => {
      const team = G.teams[G.me]; team.credits = 30000;
      let cy = buildingsOf(G.me).find((e) => e.type === 'cy');
      if (!cy) {   // (a start with the Mobile Construction Yard: set it up where it stands)
        const m = G.entities.find((e) => e.team === G.me && e.alive && e.def && e.def.deploys === 'cy');
        if (!m) throw new Error('no base: ' + G.entities.length + ' entities');
        m.alive = false; cy = addBuilding('cy', team, Math.floor(m.x / CELL) - 1, Math.floor(m.y / CELL) - 1); cy.buildT = 1;
      }
      for (const t of ['power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'tech', 'helipad']) {
        if (!BUILD_DEFS[t]) continue; const at = __ps.aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1;
      }
      // an army beside the base: the side's soldiers and vehicles, 24 in all
      const mine = Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(team.faction) && !UNIT_DEFS[k].naval && UNIT_DEFS[k].cls !== 'air' && !UNIT_DEFS[k].harvester && !UNIT_DEFS[k].deploys && UNIT_DEFS[k].weapon);
      const inf = mine.filter((k) => UNIT_DEFS[k].cls === 'inf').slice(0, 3), veh = mine.filter((k) => UNIT_DEFS[k].cls === 'veh').slice(0, 3);
      const army = [], plan = [[inf[0], 8], [inf[1], 4], [inf[2], 2], [veh[0], 5], [veh[1], 3], [veh[2], 2]].filter(([t]) => t);
      let i = 0;
      for (const [t, n] of plan) for (let k = 0; k < n; k++, i++) { const u = addUnit(t, team, cy.x + 160 + (i % 6) * 26, cy.y + 60 + Math.floor(i / 6) * 26); if (u.hp) u.hp = u.maxHp * (0.4 + 0.6 * ((i * 37) % 10) / 10); army.push(u); }
      const veht = veh[0];
      if (veht) { __ps.startProduction(team, veht); __ps.startProduction(team, veht); if (team.queues.vehicle[0]) team.queues.vehicle[0].progress = 0.45; }
      G.paused = false;
      for (const f of G.fog) if (f && f.fill) f.fill(1); G.shroudDirty = true;   // (the whole map seen: a battlefield, not shroud, behind the HUD)
      const f = __ps.fieldRect(), cam = __ps.cam, [sx, sy] = EditorHooks.w2s(cy.x + 120, cy.y + 40);
      cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z;
      window.__army = army;
      return { plan: plan.map(([t, n]) => t + 'x' + n).join(' ') };
    });
    await p.waitForTimeout(800);
    const tag = `${fac}-${w}x${h}@${dpr}`;
    const tab = await p.$('#tabBar [data-tab="vehicles"]'); if (tab) await tab.click();
    await p.evaluate(() => { G.selection = window.__army.slice(); });
    await p.waitForTimeout(900); await p.mouse.move(w * 0.3, h * 0.45);
    await p.screenshot({ path: `${out}/hud-${tag}-army.png` });
    const dims = await p.evaluate(() => {
      const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
      const card = document.querySelector('#tabGrid .cameo'); const cb = card && card.getBoundingClientRect();
      return { sidebar: r('sidebar'), radar: r('radar'), selbar: r('selbar'), cmdStrip: r('cmdStrip'), card: cb ? [Math.round(cb.width), Math.round(cb.height)] : null,
        overflow: [...document.querySelectorAll('#sidebar button, #selbar button, #cmdStrip button')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 1)).map((e) => (e.id || e.dataset.act || e.dataset.tab || e.textContent).slice(0, 24)) };
    });
    await p.evaluate(() => { const fct = buildingsOf(G.me).find((e) => e.type === 'factory') || buildingsOf(G.me).find((e) => e.type === 'barracks'); G.selection = fct ? [fct] : []; });
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/hud-${tag}-bld.png` });
    const ob = await p.$('#objBtn'); if (ob) { await ob.click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/hud-${tag}-obj.png` }); await ob.click(); }
    console.log(tag, info.plan, JSON.stringify(dims), errs.length ? errs.slice(0, 3) : 'no page errors');
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
