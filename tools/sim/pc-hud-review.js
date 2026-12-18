// PC HUD review captures (owner's HUD round 2, 2026-12-17): full-screen battle shots of every HUD state, radar crops for
// early, mid and late battles, matched sidebar-width comparisons, motion clips and a HUD cost measurement.
// node tools/sim/pc-hud-review.js <repo> <out dir> <mode> [sizes] [factions] [query]
//   mode shots : per size and faction: bld, unit, mixed, large, radar-off, objectives, placement, combat; each at the
//                normal zoom (n: the old widest, z 2 at DPR 1) and the wide view's widest stop (w)
//   mode radar : radar crops of an early, a mid and a late battle (allies, rebels; 1920x1080)
//   mode width : the same placement and combat scenes with the sidebar as it is and narrower (--sbw override)
//   mode clips : two motion clips (webm, convert with ffmpeg): normal zoom and wide zoom
//   mode same  : identical saved states for before/after comparisons (round 4.1): variants as label=dir?query;...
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
// Fully loaded (Phase 2.4): the loading card gone AND every sprite sheet, ground tile and crag in, and the HUD's pictures
// decoded, steady for 1.5 s. (Before, only the card was watched: it had not yet appeared when the wait began, and the
// buildings setup() adds load their sheets afterwards, so early shots showed flat green ground and floating lights where
// buildings had not loaded.) Call it again after setup().
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  const why = [vis && 'card', typeof SpriteSheets !== 'undefined' && SpriteSheets.pending > 0 && 'sheets ' + SpriteSheets.pending, typeof G !== 'undefined' && G.ground && G.ground.missing > 0 && 'ground ' + G.ground.missing,
    typeof cliffsProgress === 'function' && cliffsProgress() < 1 && 'crags', [...document.querySelectorAll('#sidebar img, #cmdStrip img')].some((i) => !i.complete) && 'hud pictures',
    // (Phase 2.5: the radar's 1.1 s "coming online" static, lookfx.js lookRadar; setup()'s dome brings the radar online the moment
    // loading ends, and at software-GL frame rates the burst lasts about 2 s; shots taken in it showed static)
    (() => { const c = document.getElementById('lkStatic'); if (!c) return false; const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; for (let j = 3; j < d.length; j += 64) if (d[j]) return true; return false; })() && 'radar static'].filter(Boolean);
  const busy = why.length > 0; window.__loadWhy = why.join(', ');
  if (busy || window.__loadOkT === undefined) window.__loadOkT = now;
  return !busy && now - window.__loadOkT > 1500;
}, null, { timeout: 180000, polling: 100 }).catch(async () => { console.warn('  WARNING: not fully loaded after 180 s (' + await p.evaluate(() => window.__loadWhy).catch(() => '?') + '); shot taken anyway'); });   // (a battle continued from a save and paused, mode same, can leave two sprite sheets queued: unexplained, Phase 2.4)

// In the page: a base, armies, an enemy force; helpers on window.__R.
function setup(arg) {
  const { fac, scale } = arg;
  const team = G.teams[G.me], foeT = G.teams.find((t) => t.id !== G.me);
  team.credits = 30000;
  let cy = buildingsOf(G.me).find((e) => e.type === 'cy');
  if (!cy) { const m = G.entities.find((e) => e.team === G.me && e.alive && e.def && e.def.deploys === 'cy'); m.alive = false; cy = addBuilding('cy', team, Math.floor(m.x / CELL) - 1, Math.floor(m.y / CELL) - 1); cy.buildT = 1; }
  const plan = ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'helipad', 'tech', 'ops'];
  for (const t of plan) {
    if (!BUILD_DEFS[t] || (BUILD_DEFS[t].factions || []).length && !BUILD_DEFS[t].factions.includes(team.faction)) continue;
    const at = __ps.aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; }
  const avail = (tm, cls) => Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(tm.faction) && !UNIT_DEFS[k].naval && UNIT_DEFS[k].cls === cls && !UNIT_DEFS[k].harvester && !UNIT_DEFS[k].deploys && UNIT_DEFS[k].weapon);
  const inf = avail(team, 'inf'), veh = avail(team, 'veh');
  const spawn = (tm, list, x0, y0, cols) => { const a = []; let i = 0; for (const [t, n] of list) for (let k = 0; k < n; k++, i++) { const u = addUnit(t, tm, x0 + (i % cols) * 24, y0 + Math.floor(i / cols) * 24); if (u.hp) u.hp = u.maxHp * (0.35 + 0.65 * ((i * 37) % 10) / 10); a.push(u); } return a; };
  const mixed = spawn(team, [[inf[0], 8], [inf[1], 4], [inf[2], 2], [veh[0], 5], [veh[1], 3], [veh[2], 2]].filter(([t]) => t), cy.x + 160, cy.y + 60, 6);
  const big = [];
  // 120 units for every faction (72 infantry, 48 vehicles, shared over up to six types each; the Rebels have fewer types,
  // which gave them only 88 before Phase 2.1)
  const share = (types, n) => types.map((t, i) => [t, Math.floor(n / types.length) + (i < n % types.length ? 1 : 0)]);
  share(inf.slice(0, 6), 72).forEach((x) => big.push(x)); share(veh.slice(0, 6), 48).forEach((x) => big.push(x));
  const large = spawn(team, big, cy.x - 380, cy.y + 220, 14);
  for (const u of large) u.rank = (u.id % 7 === 0) ? 2 : (u.id % 5 === 0) ? 1 : 0;
  if (noPower(team) && UNIT_DEFS.rtruck) addUnit('rtruck', team, cy.x - 90, cy.y + 90);   // (the Rebels' radar)
  // round 3's single units: a veteran tank with a combat record, a soldier, an artillery piece; research done for the tank
  const TANK = { allies: 'mtank', soviets: 'htank', rebels: 'scrapjaw' }[team.faction], ARTY = { allies: 'arty', soviets: 'rbat', rebels: 'mortar' }[team.faction];
  const INF = { allies: 'rifle', soviets: 'rifle', rebels: 'militia' }[team.faction];
  const one = addUnit(TANK, team, cy.x + 120, cy.y - 70); one.rank = 2; one.kills = 7; one.killWorth = Math.round(VET.at[1] * one.def.cost + 0.45 * (VET.at[2] - VET.at[1]) * one.def.cost); one.hp = one.maxHp * 0.72;
  const inf1 = addUnit(INF, team, cy.x + 150, cy.y - 60); inf1.rank = 1; inf1.kills = 3; inf1.killWorth = Math.round(VET.at[0] * inf1.def.cost * 1.3);
  const arty1 = addUnit(ARTY, team, cy.x + 90, cy.y - 90); arty1.kills = 2; arty1.killWorth = Math.round(arty1.def.cost * 0.8);
  const UP = { allies: 'hulls', soviets: 'plating', rebels: 'workshop' }[team.faction]; if (UPGRADES[UP]) { team.upgrades = team.upgrades || {}; team.upgrades[UP] = true; }
  const RES = { allies: 'optics', soviets: 'reserve', rebels: 'fieldoptics' }[team.faction], bar = buildingsOf(G.me).find((e) => e.type === 'barracks');
  if (bar && UPGRADES[RES] && typeof startResearch === 'function') { try { startResearch(team, RES, bar); const L = labsOf(team)[bar.id]; if (L) L.progress = 0.38; } catch (e) {} }
  { const Q = [TANK, TANK, ARTY].filter((t) => UNIT_DEFS[t] && UNIT_DEFS[t].producer === 'factory'); for (const t of Q) __ps.startProduction(team, t); if (team.queues.vehicle && team.queues.vehicle[0]) team.queues.vehicle[0].progress = 0.45; }   // (the factory's queue: what it really builds)
  if (inf[0]) { __ps.startProduction(team, inf[0]); if (team.queues.infantry && team.queues.infantry[0]) team.queues.infantry[0].progress = 0.7; }
  for (const f of G.fog) if (f && f.fill) f.fill(1); G.shroudDirty = true;
  for (const t of G.teams) { t.isAI = false; t.auto = false; }
  G.paused = false;
  window.__R = { mixed, large, one, inf1, arty1, cy, team, foeT, avail, spawn,
    cam(x, y, z) { if (z) __ps.cam.z = z; __ps.centerOn(x, y); },
    sel(list) { G.selection = list.filter((e) => e.alive); },
  };
  return { inf: inf.slice(0, 3), veh: veh.slice(0, 3), n: { mixed: mixed.length, large: large.length } };
}

async function open(b, w, h, dpr, fac, q, video, pre = '') {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, recordVideo: video ? { dir: video, size: { width: w, height: h } } : undefined });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co|fly\.dev/, (r) => r.abort());
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + pre + '/index.html?' + ['hd=1', q].filter(Boolean).join('&'));   // (HD graphics on, as on Taylor's PC: the wide view needs it)
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate((fac) => {
    const foe = fac === 'soviets' ? 'allies' : 'soviets';
    __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: foe, ally: 1, ai: true, diff: 'easy' }]);
    document.getElementById('menu').hidden = true;
    const s = document.getElementById('splash'); if (s) s.remove();
  }, fac);
  await p.waitForTimeout(1500); await loaded(p);
  const info = await p.evaluate(setup, { fac });
  await p.waitForTimeout(500); await loaded(p);   // (the buildings and units setup() adds bring their own sheets)
  return { ctx, p, errs, info };
}
const dims = (p) => p.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
  const clip = [...document.querySelectorAll('#sidebar button, #cmdStrip button, #cmdStrip small, #sidebar small, #objPop *')]
    .filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && !/^(svg|i|u)$/i.test(e.tagName)).map((e) => (e.id || e.dataset.act || e.dataset.tab || e.textContent).trim().slice(0, 20));
  const cs = document.getElementById('cmdStrip'), field = __ps.field;
  // the portrait boxes as drawn (content box, CSS px): production card, strip portrait, a group's type tile (Phase 2.1 proofs)
  const pic = (sel) => { const e = document.querySelector(sel); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(), st = getComputedStyle(e);
    const px = (k) => parseFloat(st[k]) || 0; return [+(b.width - px('paddingLeft') - px('paddingRight') - px('borderLeftWidth') - px('borderRightWidth')).toFixed(1), +(b.height - px('paddingTop') - px('paddingBottom') - px('borderTopWidth') - px('borderBottomWidth')).toFixed(1)]; };
  const pics = { card: pic('#tabGrid .cameo img'), strip: pic('#cmdStrip .cs-pic'), tile: pic('#cmdStrip .cs-type img') };
  return { sidebar: r('#sidebar'), radar: r('#radar'), strip: r('#cmdStrip'), card: r('#tabGrid .cameo'), field: [field.W, field.H], pics,
    fieldPct: Math.round(field.W * (field.H - (cs && !cs.hidden ? cs.offsetHeight : 0)) / (innerWidth * innerHeight) * 100), clipped: clip };
});
let base;
const overlays = {};   // (mode same: a variant's own files)
(async () => {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
  const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]), f;
    const m = /^\/v\/([^/]+)(\/.*)$/.exec(u); if (m) { u = m[2]; const o = overlays[m[1]]; if (o && fs.existsSync(path.join(o, u))) { f = path.join(o, u); fs.readFile(f, (e, d) => { r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); return; } }
    f = path.join(root, u); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref();
  base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });

  if (mode === 'shots') for (const { w, h, dpr } of sizes) for (const fac of factions) {
    const { ctx, p, errs, info } = await open(b, w, h, dpr, fac, query);
    const tag = `${fac}-${w}x${h}@${dpr}`, report = {};
    const zs = await p.evaluate(() => ({ n: __ps.zoom.oldMin(), w: __ps.zoom.min() }));
    const shot = async (name, zoom, fn, settle = 700) => {
      await p.evaluate(fn); await p.waitForTimeout(settle); await loaded(p); await p.mouse.move(w * 0.35, h * 0.4);
      await p.screenshot({ path: `${out}/${tag}-${name}-${zoom}.png` }); report[name + '-' + zoom] = await dims(p);
    };
    for (const zk of ['n', 'w']) {
      await p.evaluate((z) => { __ps.cam.z = z; }, zs[zk]);
      await p.evaluate(() => { __ps.setTab('vehicles'); });
      await shot('bld', zk, () => { const f = buildingsOf(G.me).find((e) => e.type === 'factory'); __R.cam(f.x, f.y + 60); __R.sel([f]); });
      await shot('unit', zk, () => { __R.cam(__R.one.x, __R.one.y); __R.sel([__R.one]); });
      if (zk === 'n') {
        await shot('inf', zk, () => { __R.cam(__R.inf1.x, __R.inf1.y); __R.sel([__R.inf1]); });
        await shot('arty', zk, () => { __R.cam(__R.arty1.x, __R.arty1.y); __R.sel([__R.arty1]); });
        await shot('research', zk, () => { const f = buildingsOf(G.me).find((e) => e.type === 'barracks'); __R.cam(f.x, f.y + 60); __R.sel([f]); });
      }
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
      await p.evaluate(fn); await p.waitForTimeout(600); await p.evaluate(() => __ps.radarNow()); await p.waitForTimeout(100);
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
    // alerts: a base and a force under attack (G.alertLog, as notify fills it): the radar's pings
    await stage('alerts', () => { const M = MAP * CELL; G.alertLog = [{ x: __R.cy.x, y: __R.cy.y, t: G.t - 0.5, msg: 'Our base is under attack' }, { x: M * 0.5, y: M * 0.5, t: G.t - 0.3, msg: 'Unit lost' }]; });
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
    for (let i = 0; i < 2; i++) { const c = await at('#tabGrid .cameo:not(.dim)'); if (c) { await glide(c); await p.mouse.click(c[0], c[1]); await p.waitForTimeout(500); } }
    await p.evaluate(() => { __R.sel([__R.one]); __R.cam(__R.one.x, __R.one.y); }); await p.waitForTimeout(1500);
    await glide(await at('#cmdStrip .cc-k')); await glide(await at('#cmdStrip .cc-xp'));
    await p.evaluate(() => { const f = __R.foeT, e = __R.spawn(f, __R.avail(f, 'veh').slice(0, 2).map((t) => [t, 4]), __R.mixed[0].x + 240, __R.mixed[0].y - 30, 4); __R.sel(__R.mixed.concat([__R.one])); __R.cam(__R.mixed[0].x + 120, __R.mixed[0].y); });
    await p.waitForTimeout(500); const hb = await at('#cmdStrip [data-act="hunt"]'); if (hb) { await glide(hb); await p.mouse.click(hb[0], hb[1]); }
    await p.waitForTimeout(3500);
    await glide(await at('#objBtn')); const ob = await at('#objBtn'); await p.mouse.click(ob[0], ob[1]); await p.waitForTimeout(1500); await p.mouse.click(ob[0], ob[1]);
    await glide(await at('#radar')); const rd = await at('#radar'); await p.mouse.click(rd[0] + 20, rd[1] - 8); await p.waitForTimeout(1200);
    await ctx.close();
    const f = fs.readdirSync(vdir).find((n) => n.endsWith('.webm')); console.log('clip', fac, zk, path.join(vdir, f));
  }

  // input: the HUD must not take battlefield input it should not, nor drop any it should (round 3, item 9)
  if (mode === 'input') for (const { w, h, dpr } of sizes) {
    const { ctx, p, errs } = await open(b, w, h, dpr, factions[0], query);
    const res = [], ok = (name, pass, note) => res.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${note ? ': ' + note : ''}`);
    const geo = () => p.evaluate(() => { const s = document.getElementById('cmdStrip'), sb = document.getElementById('sidebar').getBoundingClientRect(), sr = s && !s.hidden ? s.getBoundingClientRect() : null; return { stripTop: sr ? sr.top : innerHeight, sideLeft: sb.left, cam: { x: __ps.cam.x, y: __ps.cam.y } }; });
    const w2s = (ex) => p.evaluate((sel) => { const u = eval(sel); const q = __ps.w2s(u.x, u.y), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, ex);
    await p.evaluate(() => { __ps.cam.z = __ps.zoom.start(); const u = __R.mixed[0]; __R.cam(u.x, u.y); __R.sel([]); }); await p.waitForTimeout(600);
    // 1. a drag from the battlefield ending over the strip: selects what the box covers, nothing in the strip is pressed
    let g = await geo();
    const box = await p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); const pts = __R.mixed.map((u) => { const q = __ps.w2s(u.x, u.y); return [q.x + r.left, q.y + r.top]; }); return [Math.min(...pts.map((q) => q[0])) - 30, Math.min(...pts.map((q) => q[1])) - 30]; });
    await p.mouse.move(box[0], box[1]); await p.mouse.down(); await p.mouse.move(box[0] + 300, h - 20, { steps: 15 }); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(500);
    let st = await p.evaluate(() => ({ n: G.selection.length, stance: G.selection.filter((u) => u.kind === 'unit').map((u) => stanceOf(u)).join() }));
    ok('drag from battlefield to over the strip selects', st.n > 0, `${st.n} selected`);
    // 2. a right-click order just above the strip moves; a right-click on the strip itself orders nothing
    g = await geo();
    const before = await p.evaluate(() => G.selection.map((u) => (u.dest ? Math.round(u.dest.x) : 'none')).join());
    await p.mouse.click(w * 0.3, g.stripTop + 20, { button: 'right' }); await p.waitForTimeout(300);
    const onStrip = await p.evaluate(() => G.selection.map((u) => (u.dest ? Math.round(u.dest.x) : 'none')).join());
    ok('right-click on the strip gives no order', before === onStrip);
    await p.mouse.click(w * 0.3, g.stripTop - 12, { button: 'right' }); await p.waitForTimeout(1500);
    const moved = await p.evaluate(() => G.selection.filter((u) => u.dest || u.path).length);
    ok('right-click just above the strip orders a move', moved > 0, `${moved} moving`);
    // 3. a left click on a strip button does not also reach the battlefield (selection kept, stance changed)
    const nSel = (await p.evaluate(() => G.selection.length)), tap = (sel, o) => p.locator(sel).first().click(Object.assign({ timeout: 30000, force: true }, o || {})).catch((e) => console.log('  (click failed: ' + sel + ')'));
    await tap('#cmdStrip [data-act="st_aggressive"]'); await p.waitForTimeout(300);
    st = await p.evaluate(() => ({ n: G.selection.length, s: [...new Set(G.selection.filter((u) => u.kind === 'unit').map((u) => stanceOf(u)))].join() }));
    ok('stance button sets the stance and keeps the selection', st.n === nSel && st.s === 'aggressive', `${st.n} kept, stance ${st.s}`);
    for (const a of ['stop', 'hunt']) { await tap(`#cmdStrip [data-act="${a}"]:not([disabled])`); await p.waitForTimeout(300); }
    const hunt = await p.evaluate(() => G.selection.filter((u) => u.order && /hunt|attack/.test(u.order.type)).length);
    ok('Stop then Attack from the strip order the selection', hunt > 0, `${hunt} attacking`);
    // 4. placement: the ghost over the strip does not place; a click on open ground does
    await p.evaluate(() => { __R.sel([]); __ps.setTab('build'); const t = __R.team; __ps.startProduction(t, 'power'); const q = t.queues.structure; if (q) { q.progress = 1; q.ready = true; } __R.cam(__R.cy.x, __R.cy.y + 200); });
    await p.waitForTimeout(500); await tap('#tabGrid .cameo.ready'); await p.waitForTimeout(300);
    const nPow = () => p.evaluate(() => buildingsOf(G.me).filter((e) => e.type === 'power').length);
    const p0 = await nPow();
    await p.mouse.click(g.sideLeft + 20, h * 0.5); await p.waitForTimeout(300);
    ok('placement: a click on the sidebar does not place', (await nPow()) === p0);
    // 5. edge scrolling over the strip's edge (bottom) and the sidebar's (right), and WASD
    await p.keyboard.press('Escape'); await p.evaluate(() => { __R.sel(__R.mixed); __R.cam(__R.cy.x, __R.cy.y); }); await p.waitForTimeout(400);
    for (const [name, x, y] of [['bottom edge, over the strip', w * 0.4, h - 1], ['right edge, over the sidebar', w - 1, h * 0.4]]) {
      g = await geo(); await p.mouse.move(x, y); await p.waitForTimeout(900); const g2 = await geo();
      ok('edge scroll at the ' + name, Math.hypot(g2.cam.x - g.cam.x, g2.cam.y - g.cam.y) > 5, `moved ${Math.round(Math.hypot(g2.cam.x - g.cam.x, g2.cam.y - g.cam.y))} px`);
      await p.mouse.move(w * 0.4, h * 0.4); await p.waitForTimeout(200);
    }
    for (const k of ['w', 'd']) { g = await geo(); await p.keyboard.down(k); await p.waitForTimeout(600); await p.keyboard.up(k); const g2 = await geo(); ok(`key ${k.toUpperCase()} scrolls`, Math.hypot(g2.cam.x - g.cam.x, g2.cam.y - g.cam.y) > 5, `moved ${Math.round(Math.hypot(g2.cam.x - g.cam.x, g2.cam.y - g.cam.y))} px`); }
    // 6. radar navigation: a click on the radar moves the camera
    g = await geo(); const rb = await (await p.$('#radar')).boundingBox(); await p.mouse.click(rb.x + rb.width * 0.7, rb.y + rb.height * 0.5); await p.waitForTimeout(400); const g3 = await geo();
    ok('radar click moves the camera', Math.hypot(g3.cam.x - g.cam.x, g3.cam.y - g.cam.y) > 20);
    // 7. rapid switching: 60 changes of selection, a frame apart; the strip follows the last one
    const sw = await p.evaluate(() => new Promise((res) => { const sets = [[__R.one], __R.mixed, [buildingsOf(G.me).find((e) => e.type === 'factory')], __R.large, [__R.inf1]]; let i = 0; const f = () => { __R.sel(sets[i % sets.length]); if (++i < 60) requestAnimationFrame(f); else setTimeout(() => res(document.querySelector('#cmdStrip .cs-name').textContent), 2500); }; f(); }));
    ok('rapid selection changes: the strip ends on the last selection', /Rifle|Militia|Infantry/.test(sw) || sw.includes(await p.evaluate(() => __R.inf1.def.name)), sw);
    // 8. a large army by box: every unit in the box
    await p.evaluate(() => { const u = __R.large[Math.floor(__R.large.length / 2)]; __ps.cam.z = __ps.zoom.min(); __R.cam(u.x, u.y); __R.sel([]); }); await p.waitForTimeout(600);
    const lb = await p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); const pts = __R.large.map((u) => { const q = __ps.w2s(u.x, u.y); return [q.x + r.left, q.y + r.top]; }); return [Math.min(...pts.map((q) => q[0])) - 20, Math.min(...pts.map((q) => q[1])) - 20, Math.max(...pts.map((q) => q[0])) + 20, Math.max(...pts.map((q) => q[1])) + 20]; });
    await p.mouse.move(lb[0], lb[1]); await p.mouse.down(); await p.mouse.move(lb[2], lb[3], { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(500);
    const big = await p.evaluate(() => ({ n: G.selection.filter((u) => __R.large.includes(u)).length, of: __R.large.filter((u) => u.alive).length }));
    ok('box-select of the large army', big.n >= big.of * 0.95, `${big.n} of ${big.of}`);
    await tap('#cmdStrip .cs-more'); await p.waitForTimeout(600);
    const rows = await p.$$('#csTypes .ct-row'); ok('the +N tile opens the type list', rows.length > 6, `${rows.length} types listed`);
    if (rows.length) { await p.locator('#csTypes .ct-row').last().click({ button: 'right', timeout: 30000 }); await p.waitForTimeout(600); }
    const after = await p.evaluate(() => new Set(G.selection.map((u) => u.type)).size); ok('right-click in the list drops that type', after === rows.length - 1, `${after} types left`);
    console.log(`input ${w}x${h}@${dpr}\n  ` + res.join('\n  ') + '\n  errors: ' + (errs.length ? errs.slice(0, 3) : 'none'));
    await ctx.close();
  }

  // edge: the land past the map at the wide view's widest, as it is and with ?edge=dark|clamp|both (round 3, item 10)
  // rclick: the right-click just above the strip, traced (round 4, item 13): what the press lands on, what the game makes of
  // it, and the units' orders over the next 6 s, at several distances above the strip and with a second try.
  if (mode === 'rclick') for (const { w, h, dpr } of sizes) {
    const { ctx, p, errs } = await open(b, w, h, dpr, factions[0], query);
    await p.evaluate(() => { __ps.cam.z = __ps.zoom.start(); const u = __R.mixed[0]; __R.cam(u.x, u.y); __R.sel(__R.mixed.slice()); }); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.__ev = []; for (const t of ['pointerdown', 'pointerup', 'contextmenu']) window.addEventListener(t, (e) => __ev.push(t + ':' + (e.target.id || e.target.className || e.target.tagName) + ':b' + e.button + ':' + e.clientX.toFixed(0) + ',' + e.clientY.toFixed(0)), true); });
    const st = () => p.evaluate(() => ({ sel: G.selection.length, moving: G.selection.filter((u) => u.dest || u.path).length, aim: __ps.aimArmed(), gesture: __ps.gestureType(), t: +G.t.toFixed(2) }));
    for (const dy of [-12, -4, -30, -12]) {
      await p.evaluate(() => { for (const u of G.selection) { u.dest = null; u.path = null; } __ev.length = 0; });
      const top = await p.evaluate(() => { const s = document.getElementById('cmdStrip'); return s && !s.hidden ? s.getBoundingClientRect().top : innerHeight; });
      const x = Math.round(w * 0.3), y = Math.round(top + dy);
      const at = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); const W = __ps.G && (() => { const r = document.getElementById('game').getBoundingClientRect(); return [x - r.left, y - r.top]; })(); return (e.id || e.className || e.tagName) + ' local ' + W; }, [x, y]);
      const t0 = Date.now(); await p.mouse.click(x, y, { button: 'right' });
      const trace = [];
      for (let i = 0; i < 12; i++) { const s = await st(); trace.push(`${Date.now() - t0}ms g${s.t} moving ${s.moving}/${s.sel} aim ${s.aim} gest ${s.gesture}`); if (s.moving) break; await p.waitForTimeout(500); }
      console.log(`rclick ${w}x${h}@${dpr} strip ${top.toFixed(1)} dy ${dy} at (${x},${y}) on ${at}`);
      console.log('   events', JSON.stringify(await p.evaluate(() => __ev)));
      for (const l of trace) console.log('   ' + l);
    }
    console.log('   errors:', errs.length ? errs.join(' | ') : 'none');
    await ctx.close();
  }
  if (mode === 'edge') for (const e of ['', 'edge=dark', 'edge=clamp', 'edge=both']) {
    const { w, h, dpr } = sizes[0];
    const { ctx, p } = await open(b, w, h, dpr, factions[0], [query, e].filter(Boolean).join('&'));
    await p.evaluate(() => { __ps.cam.z = __ps.zoom.min(); __R.sel([]); __R.cam(__R.cy.x - 600, __R.cy.y + 400); __ps.layout(); }); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/edge-${e ? e.slice(5) : 'now'}.png` });
    const c = await p.evaluate(() => { const g = __ps.cam, f = __ps.field; return { z: +g.z.toFixed(3), x: Math.round(g.x), y: Math.round(g.y) }; });
    console.log('edge', e || 'now', JSON.stringify(c));
    await ctx.close();
  }
  // same (round 4.1): identical states for before/after comparisons. One battle is set up once and saved (slots 3 and 2: the
  // scenes, and the combat's start); every variant loads that save with the game paused, the same camera numbers and the same
  // selection, so only the HUD differs. Combat: the save of its start, then the same seeded steps of the battle in each variant.
  // variants (argument 7): label=dir?query;label=dir?query... dir '.' is this checkout; another dir overlays it (its files
  // first, the rest from here), all served from one origin so the saved game is shared.
  if (mode === 'same') for (const { w, h, dpr } of sizes) for (const fac of factions) {
    const vs = (query || 'now=.?hud=r4').split(';').map((s) => { const i = s.indexOf('='), label = s.slice(0, i), rest = s.slice(i + 1), j = rest.indexOf('?'), dir = j < 0 ? rest : rest.slice(0, j), q = j < 0 ? '' : rest.slice(j + 1); return { label, dir, q: q || '' }; });
    for (const v of vs) overlays[v.label] = v.dir === '.' ? null : path.resolve(v.dir);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    if (process.env.HUDSCALE) await ctx.addInitScript((v) => { try { localStorage.setItem('rh-hud-scale', v); } catch (_) {} }, process.env.HUDSCALE);   // (Options → Interface scale: auto, 100, 125, 150)
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort()); await ctx.route(/supabase\.co|fly\.dev/, (r) => r.abort());
    const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const url = (v) => `${base}/v/${v.label}/index.html?${['hd=1', v.q].filter(Boolean).join('&')}`;
    // the battle, made once (in the first variant) and saved
    await p.goto(url(vs[0])); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate((fac) => { const foe = fac === 'soviets' ? 'allies' : 'soviets'; __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: foe, ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); }, fac);
    await p.waitForTimeout(1500); await loaded(p);
    await p.evaluate(setup, { fac });
    const zs = await p.evaluate(async (fac) => {
      G.paused = true;
      const ids = { one: __R.one.id, inf1: __R.inf1.id, arty1: __R.arty1.id, mixed: __R.mixed.map((u) => u.id), large: __R.large.map((u) => u.id),
        factory: buildingsOf(G.me).find((e) => e.type === 'factory').id, barracks: (buildingsOf(G.me).find((e) => e.type === 'barracks') || {}).id };
      localStorage.setItem('__same', JSON.stringify(ids));
      await SaveGame.save({ faction: fac, diffKey: 'easy', cam: { x: __ps.cam.x, y: __ps.cam.y, z: __ps.cam.z, view: 1 } }, '3');
      // the combat's start: the mixed army against an enemy force, then saved
      const f = __R.foeT, e = __R.spawn(f, __R.avail(f, 'inf').slice(0, 2).map((t) => [t, 8]).concat(__R.avail(f, 'veh').slice(0, 2).map((t) => [t, 4])), __R.mixed[0].x + 220, __R.mixed[0].y - 40, 6);
      for (const u of e) u.target = __R.mixed[0];
      __ps.commandMove(__R.mixed, __R.mixed[0].x + 200, __R.mixed[0].y - 20);
      await SaveGame.save({ faction: fac, diffKey: 'easy', cam: { x: __ps.cam.x, y: __ps.cam.y, z: __ps.cam.z, view: 1 } }, '2');
      return { n: __ps.zoom.oldMin() };
    }, fac);
    const tag = `${fac}-${w}x${h}@${dpr}`;
    for (const v of vs) {
      await p.goto(url(v)); await p.waitForFunction(() => window.__ps && __ps.continueMission, null, { timeout: 60000 });
      const go = async (slot) => { await p.evaluate(async (slot) => { document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); await __ps.continueMission(slot); G.paused = true; for (const t of G.teams) t.isAI = false; }, slot); await p.waitForTimeout(800); await loaded(p); await p.evaluate(() => { G.paused = true; }); };
      await go('3');
      const only = process.env.SCENES ? process.env.SCENES.split(',') : null;   // (SCENES=bld,unit: just those)
      const scene = async (name, fn, arg) => {
        if (only && !only.includes(name)) return;
        await p.evaluate(([fn, arg, z]) => {
          const ids = JSON.parse(localStorage.getItem('__same')), by = (id) => G.entities.find((e) => e.id === id), many = (l) => l.map(by).filter((e) => e && e.alive);
          const S = { one: by(ids.one), inf1: by(ids.inf1), arty1: by(ids.arty1), mixed: many(ids.mixed), large: many(ids.large), factory: by(ids.factory), barracks: by(ids.barracks) };
          __ps.cam.z = z; const at = (e, dx = 0, dy = 0) => { __ps.centerOn(e.x + dx, e.y + dy); __ps.cam.x = Math.round(__ps.cam.x); __ps.cam.y = Math.round(__ps.cam.y); };
          (0, eval)('(' + fn + ')')(S, at, arg);
          __ps.radarNow && __ps.radarNow();
        }, [fn.toString(), arg, zs.n]);
        await p.waitForTimeout(900); await loaded(p); await p.mouse.move(w * 0.35, h * 0.4); await p.waitForTimeout(200);
        await p.screenshot({ path: `${out}/${tag}-${name}-${v.label}.png` });
        const d = await dims(p); console.log(`  ${tag} ${v.label} ${name}: ${d.fieldPct}% clear, sidebar ${d.sidebar} strip ${d.strip} clipped [${d.clipped}] pics ${JSON.stringify(d.pics)}`);
      };
      await scene('bld', (S, at) => { __ps.setTab('vehicles'); at(S.factory, 0, 60); G.selection = [S.factory]; });
      await scene('bldtab', (S, at) => { __ps.setTab('build'); at(S.factory, 0, 60); G.selection = []; });   // (the structures tab)
      await scene('research', (S, at) => { at(S.barracks, 0, 60); G.selection = [S.barracks]; });
      await scene('unit', (S, at) => { at(S.one); G.selection = [S.one]; });
      await scene('inf', (S, at) => { __ps.setTab('infantry'); at(S.inf1); G.selection = [S.inf1]; });
      await scene('mixed', (S, at) => { __ps.setTab('vehicles'); at(S.mixed[0], 60, 40); G.selection = S.mixed; });
      await scene('large', (S, at) => { const u = S.large[Math.floor(S.large.length / 2)]; at(u); G.selection = S.large; });
      await scene('radaroff', (S, at) => { for (const e of G.entities) if (e.team === G.me && e.alive && (e.type === 'dome' || (e.def && e.def.radar))) e.alive = false; G.entities = G.entities.filter((e) => e.alive); at(S.one); G.selection = []; });
      await go('2');
      const pos = await p.evaluate(() => {
        const mr = Math.random; let seed = 7; Math.random = () => { let t = (seed = (seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        G.paused = false; try { for (let i = 0; i < 150; i++) __ps.update(1 / 30); } finally { Math.random = mr; G.paused = true; }
        let hsh = 0; for (const e of G.entities) if (e.alive && e.kind === 'unit') hsh = (hsh * 31 + Math.round(e.x) * 7 + Math.round(e.y) + Math.round(e.hp)) | 0; return { t: +G.t.toFixed(2), hsh };
      });
      await scene('combat', (S, at) => { at(S.mixed[0], 120, 0); G.selection = S.mixed; });
      console.log(`  ${tag} ${v.label} combat state: t ${pos.t} units hash ${pos.hsh}`);
    }
    console.log('  errors:', errs.length ? errs.slice(0, 3) : 'none');
    await ctx.close();
  }
  if (mode === 'cost') for (let q of (query ? query.split(',') : ['', 'hud=old'])) {   // (a query list compares those: hud=r3,hud=r4; label=dir?query serves dir over this checkout, as in mode same)
    const { w, h, dpr } = sizes[0];
    let pre = ''; const m = /^([a-z0-9]+)=([^?]+)\?(.*)$/i.exec(q); if (m) { overlays[m[1]] = m[2] === '.' ? null : path.resolve(m[2]); pre = '/v/' + m[1]; q = m[3]; }
    const { ctx, p } = await open(b, w, h, dpr, factions[0], q, null, pre);
    const r = await p.evaluate(() => new Promise((res) => {
      __R.sel(__R.large); const f = __R.foeT; __R.spawn(f, __R.avail(f, 'veh').slice(0, 3).map((t) => [t, 12]), __R.large[0].x + 300, __R.large[0].y, 8);
      const u = __R.large[40]; __R.cam(u.x, u.y); __ps.commandMove(__R.large, u.x + 260, u.y);
      let muts = 0; const mo = new MutationObserver((l) => { muts += l.length; }); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      const ft = []; let last = performance.now(), n = 0; const hc = __ps.hudCost; hc.n = 0; hc.ms = 0; hc.max = 0; hc.radar = 0;
      const step = (t) => { ft.push(t - last); last = t; if (++n < 120) requestAnimationFrame(step); else { mo.disconnect(); ft.sort((a, b) => a - b); res({ frames: n, muts, mutsPerFrame: +(muts / n).toFixed(2), medianMs: +ft[n >> 1].toFixed(1), p95Ms: +ft[Math.floor(n * 0.95)].toFixed(1), hudTicks: hc.n, hudMsPerTick: +(hc.ms / Math.max(1, hc.n)).toFixed(3), hudMaxMs: +hc.max.toFixed(2), radarMsPerTick: +((hc.radar || 0) / Math.max(1, hc.n)).toFixed(3) }); } };
      requestAnimationFrame(step);
    }));
    console.log('cost', (pre ? pre.slice(3) + ' ' : '') + (q || 'hud2'), JSON.stringify(r));
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
