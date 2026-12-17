// PC HUD review captures (owner's HUD round 2, 2026-12-17): full-screen battle shots of every HUD state, radar crops for
// early, mid and late battles, matched sidebar-width comparisons, motion clips and a HUD cost measurement.
// node tools/sim/pc-hud-review.js <repo> <out dir> <mode> [sizes] [factions] [query]
//   mode shots : per size and faction: bld, unit, mixed, large, radar-off, objectives, placement, combat; each at the
//                normal zoom (n: the old widest, z 2 at DPR 1) and the wide view's widest stop (w)
//   mode radar : radar crops of an early, a mid and a late battle (allies, rebels; 1920x1080)
//   mode width : the same placement and combat scenes with the sidebar as it is and narrower (--sbw override)
//   mode clips : two motion clips (webm, convert with ffmpeg): normal zoom and wide zoom
//   mode cost  : the HUD's DOM work in a large battle, new HUD against ?hud=old
//   sizes: e.g. 1920x1080@1,2560x1440@1,2560x1440@1.5 (the last: a 4K screen at 150% Windows scaling)
// Served on localhost (WebGL on); the fog is lifted so the battlefield shows behind the HUD (radar-off keeps its rules).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3] || '.'), mode = process.argv[4] || 'shots';
const sizes = (process.argv[5] || '1920x1080@1,2560x1440@1,2560x1440@1.5').split(',').map((s) => { const [wh, d] = s.split('@'); const [w, h] = wh.split('x').map(Number); return { w, h, dpr: +(d || 1) }; });
const factions = (process.argv[6] || 'allies,soviets,rebels').split(',');
const query = process.argv[7] || '';
fs.mkdirSync(out, { recursive: true });
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 180000, polling: 100 });

// In the page: a base, armies, an enemy force; helpers on window.__R.
function setup(arg) {
  const { fac, scale } = arg;
  const team = G.teams[G.me], foeT = G.teams.find((t) => t.id !== G.me);
  team.credits = 30000;
  let cy = buildingsOf(G.me).find((e) => e.type === 'cy');
  if (!cy) { const m = G.entities.find((e) => e.team === G.me && e.alive && e.def && e.def.deploys === 'cy'); m.alive = false; cy = addBuilding('cy', team, Math.floor(m.x / CELL) - 1, Math.floor(m.y / CELL) - 1); cy.buildT = 1; }
  const plan = ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'helipad', 'tech'];
  for (const t of plan) {
    if (!BUILD_DEFS[t] || (BUILD_DEFS[t].factions || []).length && !BUILD_DEFS[t].factions.includes(team.faction)) continue;
    const at = __ps.aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; }
  const avail = (tm, cls) => Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(tm.faction) && !UNIT_DEFS[k].naval && UNIT_DEFS[k].cls === cls && !UNIT_DEFS[k].harvester && !UNIT_DEFS[k].deploys && UNIT_DEFS[k].weapon);
  const inf = avail(team, 'inf'), veh = avail(team, 'veh');
  const spawn = (tm, list, x0, y0, cols) => { const a = []; let i = 0; for (const [t, n] of list) for (let k = 0; k < n; k++, i++) { const u = addUnit(t, tm, x0 + (i % cols) * 24, y0 + Math.floor(i / cols) * 24); if (u.hp) u.hp = u.maxHp * (0.35 + 0.65 * ((i * 37) % 10) / 10); a.push(u); } return a; };
  const mixed = spawn(team, [[inf[0], 8], [inf[1], 4], [inf[2], 2], [veh[0], 5], [veh[1], 3], [veh[2], 2]].filter(([t]) => t), cy.x + 160, cy.y + 60, 6);
  const big = [];
  inf.slice(0, 6).forEach((t) => big.push([t, 12])); veh.slice(0, 6).forEach((t) => big.push([t, 8]));
  const large = spawn(team, big, cy.x - 380, cy.y + 220, 14);
  for (const u of large) u.rank = (u.id % 7 === 0) ? 2 : (u.id % 5 === 0) ? 1 : 0;
  if (noPower(team) && UNIT_DEFS.rtruck) addUnit('rtruck', team, cy.x - 90, cy.y + 90);   // (the Rebels' radar)
  const one = mixed.find((u) => u.cls === 'veh') || mixed[0]; one.rank = 2;
  if (veh[0]) { __ps.startProduction(team, veh[0]); __ps.startProduction(team, veh[0]); if (team.queues.vehicle && team.queues.vehicle[0]) team.queues.vehicle[0].progress = 0.45; }
  if (inf[0]) { __ps.startProduction(team, inf[0]); if (team.queues.infantry && team.queues.infantry[0]) team.queues.infantry[0].progress = 0.7; }
  for (const f of G.fog) if (f && f.fill) f.fill(1); G.shroudDirty = true;
  for (const t of G.teams) { t.isAI = false; t.auto = false; }
  G.paused = false;
  window.__R = { mixed, large, one, cy, team, foeT, avail, spawn,
    cam(x, y, z) { if (z) __ps.cam.z = z; __ps.centerOn(x, y); },
    sel(list) { G.selection = list.filter((e) => e.alive); },
  };
  return { inf: inf.slice(0, 3), veh: veh.slice(0, 3), n: { mixed: mixed.length, large: large.length } };
}

async function open(b, w, h, dpr, fac, q, video) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, recordVideo: video ? { dir: video, size: { width: w, height: h } } : undefined });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co|fly\.dev/, (r) => r.abort());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/index.html?' + ['hd=1', q].filter(Boolean).join('&'));   // (HD graphics on, as on Taylor's PC: the wide view needs it)
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate((fac) => {
    const foe = fac === 'soviets' ? 'allies' : 'soviets';
    __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: foe, ally: 1, ai: true, diff: 'easy' }]);
    document.getElementById('menu').hidden = true;
    const s = document.getElementById('splash'); if (s) s.remove();
  }, fac);
  await p.waitForTimeout(1500); await loaded(p);
  const info = await p.evaluate(setup, { fac });
  return { ctx, p, errs, info };
}
const dims = (p) => p.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
  const clip = [...document.querySelectorAll('#sidebar button, #cmdStrip button, #cmdStrip small, #sidebar small, #objPop *')]
    .filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && !/^(svg|i|u)$/i.test(e.tagName)).map((e) => (e.id || e.dataset.act || e.dataset.tab || e.textContent).trim().slice(0, 20));
  const cs = document.getElementById('cmdStrip'), field = __ps.field;
  return { sidebar: r('#sidebar'), radar: r('#radar'), strip: r('#cmdStrip'), card: r('#tabGrid .cameo'), field: [field.W, field.H],
    fieldPct: Math.round(field.W * (field.H - (cs && !cs.hidden ? cs.offsetHeight : 0)) / (innerWidth * innerHeight) * 100), clipped: clip };
});
let base;
(async () => {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref();
  base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });

  if (mode === 'shots') for (const { w, h, dpr } of sizes) for (const fac of factions) {
    const { ctx, p, errs, info } = await open(b, w, h, dpr, fac, query);
    const tag = `${fac}-${w}x${h}@${dpr}`, report = {};
    const zs = await p.evaluate(() => ({ n: __ps.zoom.oldMin(), w: __ps.zoom.min() }));
    const shot = async (name, zoom, fn, settle = 700) => {
      await p.evaluate(fn); await p.waitForTimeout(settle); await p.mouse.move(w * 0.35, h * 0.4);
      await p.screenshot({ path: `${out}/${tag}-${name}-${zoom}.png` }); report[name + '-' + zoom] = await dims(p);
    };
    for (const zk of ['n', 'w']) {
      await p.evaluate((z) => { __ps.cam.z = z; }, zs[zk]);
      await p.evaluate(() => { __ps.setTab('vehicles'); });
      await shot('bld', zk, () => { const f = buildingsOf(G.me).find((e) => e.type === 'factory'); __R.cam(f.x, f.y + 60); __R.sel([f]); });
      await shot('unit', zk, () => { __R.cam(__R.one.x, __R.one.y); __R.sel([__R.one]); });
      await shot('mixed', zk, () => { __R.cam(__R.mixed[0].x + 60, __R.mixed[0].y + 40); __R.sel(__R.mixed); });
      await shot('large', zk, () => { const u = __R.large[Math.floor(__R.large.length / 2)]; __R.cam(u.x, u.y); __R.sel(__R.large); });
      if (zk === 'n') {
        await shot('objectives', zk, () => { __R.sel([]); document.getElementById('objBtn') && document.getElementById('objBtn').click(); }, 500);
        await p.evaluate(() => { const o = document.getElementById('objBtn'); if (o && o.getAttribute('aria-expanded') === 'true') o.click(); });
      }
    }
    // placement: a Power Plant ready, its card clicked, the ghost over the battlefield (normal zoom)
    await p.evaluate((z) => { __ps.cam.z = z; __R.cam(__R.cy.x + 100, __R.cy.y); __R.sel([]); __ps.setTab('build'); }, zs.n);
    const pw = await p.evaluate(() => { const t = __R.team, type = BUILD_DEFS.power && BUILD_DEFS.power.factions.includes(t.faction) ? 'power' : 'barracks'; __ps.startProduction(t, type); const q = t.queues.structure; if (q) { q.progress = 1; q.ready = true; } return type; });
    await p.waitForTimeout(600);
    const card = await p.$(`#tabGrid .cameo[data-type="${pw}"]`); if (card) await card.click();
    await p.mouse.move(w * 0.42, h * 0.55); await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${tag}-placement-n.png` }); report['placement-n'] = await dims(p);
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // combat: the mixed army against an enemy force, after a few seconds of battle
    await p.evaluate(() => {
      const f = __R.foeT, e = __R.spawn(f, __R.avail(f, 'inf').slice(0, 2).map((t) => [t, 8]).concat(__R.avail(f, 'veh').slice(0, 2).map((t) => [t, 4])), __R.mixed[0].x + 220, __R.mixed[0].y - 40, 6);
      for (const u of e) { u.target = __R.mixed[0]; }
      __R.sel(__R.mixed); __ps.commandMove(__R.mixed, __R.mixed[0].x + 200, __R.mixed[0].y - 20);
      __R.cam(__R.mixed[0].x + 120, __R.mixed[0].y);
    });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${out}/${tag}-combat-n.png` }); report['combat-n'] = await dims(p);
    // radar offline: the dome gone (low power for nobody): the radar box with its line
    await p.evaluate(() => { for (const e of buildingsOf(G.me)) if (e.type === 'dome') { e.alive = false; } for (const e of G.entities) if (e.team === G.me && e.def && e.def.radar) e.alive = false; G.entities = G.entities.filter((e) => e.alive); __R.sel([]); });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${tag}-radaroff-n.png` }); report['radaroff-n'] = await dims(p);
    report.offText = await p.evaluate(() => { const e = document.querySelector('.rd-off'); return e ? e.textContent : null; });
    console.log(tag, JSON.stringify(info), JSON.stringify(zs));
    for (const [k, v] of Object.entries(report)) console.log('  ', k, typeof v === 'string' ? v : `field ${v.field} (${v.fieldPct}% of the screen clear) sidebar ${v.sidebar} strip ${v.strip} card ${v.card} clipped [${v.clipped}]`);
    console.log('   errors:', errs.length ? errs.slice(0, 3) : 'none');
    await ctx.close();
  }

  if (mode === 'radar') for (const fac of factions) {
    const { w, h, dpr } = sizes[0];
    const { ctx, p } = await open(b, w, h, dpr, fac, query);
    const stage = async (name, fn) => {
      await p.evaluate(fn); await p.waitForTimeout(1200);
      const r = await p.evaluate(() => { const b = document.querySelector('#sidebar .sb-radar').getBoundingClientRect(); return { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 }; });
      await p.screenshot({ path: `${out}/radar-${fac}-${name}.png`, clip: r });
    };
    // early: own base, a few units, most of the map unexplored
    await stage('early', () => {
      for (const f of G.fog) if (f && f.fill) f.fill(0);
      const { cy } = __R; for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) { const cx = Math.floor(cy.x / CELL) + x, cyy = Math.floor(cy.y / CELL) + y; if (cx >= 0 && cyy >= 0 && cx < MAP && cyy < MAP) G.fog[G.me][cyy * MAP + cx] = 1; }
      for (const u of __R.large) u.alive = false; G.entities = G.entities.filter((e) => e.alive); G.shroudDirty = true; __R.cam(__R.cy.x, __R.cy.y);
    });
    // mid: half the map known, two armies in the field
    await stage('mid', () => {
      const f = G.fog[G.me]; for (let i = 0; i < f.length; i++) if ((i % MAP) + Math.floor(i / MAP) < MAP * 1.05) f[i] = 1;
      const foe = __R.foeT, c = MAP * CELL / 2;
      __R.spawn(__R.team, __R.avail(__R.team, 'veh').slice(0, 3).map((t) => [t, 8]), c - 300, c - 100, 6);
      __R.spawn(foe, __R.avail(foe, 'veh').slice(0, 3).map((t) => [t, 8]), c + 200, c + 60, 6);
      G.shroudDirty = true; __R.cam(c, c);
    });
    // late: the whole map known, several formations of both sides across it
    await stage('late', () => {
      for (const f of G.fog) if (f && f.fill) f.fill(1);
      const foe = __R.foeT, M = MAP * CELL;
      for (const [x, y, tm] of [[0.3, 0.3, __R.team], [0.45, 0.6, __R.team], [0.7, 0.35, foe], [0.65, 0.7, foe], [0.5, 0.5, foe], [0.25, 0.7, __R.team]])
        __R.spawn(tm, __R.avail(tm, 'inf').slice(0, 2).map((t) => [t, 10]).concat(__R.avail(tm, 'veh').slice(0, 2).map((t) => [t, 6])), x * M, y * M, 8);
      G.shroudDirty = true; __R.cam(M * 0.45, M * 0.55);
    });
    await ctx.close();
  }

  if (mode === 'width') for (const { w, h, dpr } of sizes) for (const sbw of ['', 'clamp(256px, 24vh, 360px)']) {
    const fac = factions[0];
    const { ctx, p } = await open(b, w, h, dpr, fac, query);
    if (sbw) { await p.addStyleTag({ content: `body.hud2 { --sbw: ${sbw} !important; }` }); await p.evaluate(() => __ps.layout()); }
    const tag = `width-${w}x${h}@${dpr}-${sbw ? 'narrow' : 'current'}`;
    await p.evaluate(() => { __ps.cam.z = __ps.zoom.start(); __R.cam(__R.mixed[0].x + 60, __R.mixed[0].y + 20); __R.sel(__R.mixed); });
    await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${tag}-army.png` });
    const d = await dims(p);
    await p.evaluate(() => { __R.sel([]); __ps.setTab('build'); const t = __R.team; __ps.startProduction(t, BUILD_DEFS.power.factions.includes(t.faction) ? 'power' : 'barracks'); const q = t.queues.structure; if (q) { q.progress = 1; q.ready = true; } });
    await p.waitForTimeout(500);
    const card = await p.$('#tabGrid .cameo.ready'); if (card) await card.click();
    await p.mouse.move(w * 0.4, h * 0.5); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${tag}-place.png` });
    console.log(tag, `field ${d.field} (${d.fieldPct}% clear with the strip up) sidebar ${d.sidebar} card ${d.card} clipped [${d.clipped}]`);
    await ctx.close();
  }

  if (mode === 'clips') for (const [fac, zk] of [[factions[0], 'n'], [factions[1] || factions[0], 'w']]) {
    const { w, h } = sizes[0];
    const vdir = path.join(out, 'vid-' + fac + '-' + zk); fs.mkdirSync(vdir, { recursive: true });
    const { ctx, p } = await open(b, w, h, 1, fac, query, vdir);
    await p.evaluate((zk) => { __ps.cam.z = zk === 'n' ? __ps.zoom.oldMin() : __ps.zoom.min(); __R.cam(__R.cy.x + 120, __R.cy.y + 60); __ps.setTab('vehicles'); }, zk);
    await p.waitForTimeout(800);
    const at = async (sel) => { const e = await p.$(sel); if (!e) return null; const r = await e.boundingBox(); return r && [r.x + r.width / 2, r.y + r.height / 2]; };
    const glide = async (pt) => { if (pt) { await p.mouse.move(pt[0], pt[1], { steps: 12 }); await p.waitForTimeout(500); } };
    await p.evaluate(() => { __R.sel(__R.mixed); }); await p.waitForTimeout(900);
    for (const s of ['[data-act="hunt"]', '[data-act="span"]', '[data-act="st_aggressive"]']) await glide(await at('#cmdStrip ' + s));
    const ag = await at('#cmdStrip [data-act="st_aggressive"]'); if (ag) { await p.mouse.click(ag[0], ag[1]); await p.waitForTimeout(700); }
    const ty = await at('#cmdStrip .cs-type'); if (ty) { await glide(ty); await p.mouse.click(ty[0], ty[1]); await p.waitForTimeout(900); }
    await p.evaluate(() => { __R.sel(__R.large); const u = __R.large[40]; __R.cam(u.x, u.y); }); await p.waitForTimeout(1200);
    for (let i = 0; i < 24; i++) { await p.evaluate(() => { __ps.cam.x += 9; __ps.cam.y += 3; }); await p.waitForTimeout(60); }
    await p.evaluate(() => { const f = buildingsOf(G.me).find((e) => e.type === 'factory'); __R.cam(f.x, f.y + 60); __R.sel([f]); }); await p.waitForTimeout(1200);
    await glide(await at('#cmdStrip [data-act="rally"]'));
    await glide(await at('#objBtn')); const ob = await at('#objBtn'); await p.mouse.click(ob[0], ob[1]); await p.waitForTimeout(1500); await p.mouse.click(ob[0], ob[1]);
    await glide(await at('#radar')); const rd = await at('#radar'); await p.mouse.click(rd[0] + 20, rd[1] - 8); await p.waitForTimeout(1200);
    await ctx.close();
    const f = fs.readdirSync(vdir).find((n) => n.endsWith('.webm')); console.log('clip', fac, zk, path.join(vdir, f));
  }

  if (mode === 'cost') for (const q of ['', 'hud=old']) {
    const { w, h, dpr } = sizes[0];
    const { ctx, p } = await open(b, w, h, dpr, factions[0], q);
    const r = await p.evaluate(() => new Promise((res) => {
      __R.sel(__R.large); const f = __R.foeT; __R.spawn(f, __R.avail(f, 'veh').slice(0, 3).map((t) => [t, 12]), __R.large[0].x + 300, __R.large[0].y, 8);
      const u = __R.large[40]; __R.cam(u.x, u.y); __ps.commandMove(__R.large, u.x + 260, u.y);
      let muts = 0; const mo = new MutationObserver((l) => { muts += l.length; }); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      const ft = []; let last = performance.now(), n = 0;
      const step = (t) => { ft.push(t - last); last = t; if (++n < 300) requestAnimationFrame(step); else { mo.disconnect(); ft.sort((a, b) => a - b); res({ frames: n, muts, mutsPerFrame: +(muts / n).toFixed(2), medianMs: +ft[n >> 1].toFixed(1), p95Ms: +ft[Math.floor(n * 0.95)].toFixed(1) }); } };
      requestAnimationFrame(step);
    }));
    console.log('cost', q || 'hud2', JSON.stringify(r));
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
