// Checks that the 3D view agrees with the battle (r3d/README.md "Heights, the bridge and clicks agree"):
//  1. clicks: for sampled cells (every bridge and ford cell, slopes, bluff tops, banks) and three camera spots and zooms,
//     a cell's middle drawn on the screen and tapped there lands in that same cell (R3D.s2w, as ui.js's taps use it);
//  2. heights: units on bridge cells stand on the deck, on the ford in its dip, elsewhere on the drawn ground;
//  3. picking: a tap on a unit's drawn body picks that unit (ui.js resolveTap through the game's own pick);
//  4. taps while the camera eases (the camera as drawn), and on a fresh crater (the mesh follows hgtAt);
//  5. ?r3d=off: the 2D game starts a battle with no errors.
//   node r3d/tools/check.js   (serve the repo on 127.0.0.1:8765 first)
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let fails = 0;
  const say = (ok, msg) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.clock.install();
    await page.goto('http://127.0.0.1:8765/index.html', { waitUntil: 'load' });
    for (let i = 0; i < 200; i++) { await page.clock.runFor(50); if (await page.evaluate(() => !!(window.__ps && window.__ps.G))) break; }
    await page.evaluate(() => { __ps.startGame(77); document.getElementById('menu').hidden = true; G.paused = false; G.seen.fill(1); G.shroudDirty = true; });
    await page.clock.runFor(500);
    const r = await page.evaluate(() => {
      const ps = __ps, out = { clicks: 0, wrong: [], kinds: {}, heights: [] };
      const cells = [];
      for (let c = 0; c < NCELLS; c++) {
        const t = G.terr[c], fd = G.ford && G.ford[c], br = t === 5 && !fd;
        if (G.block[c] || t >= 4 && !br && !fd) continue;
        const x = cellX(c), y = cellY(c);
        const slope = Math.abs(hgtAt((x + 1.5) * CELL, (y + 0.5) * CELL) - hgtAt((x - 0.5) * CELL, (y + 0.5) * CELL));
        const kind = br ? 'bridge' : fd ? 'ford' : slope > 4 ? 'slope' : hgtAt((x + 0.5) * CELL, (y + 0.5) * CELL) > 25 ? 'bluff' : 'low';
        if (kind === 'bridge' || kind === 'ford' || (x * 7 + y * 13) % 11 === 0) cells.push([c, kind]);
      }
      const views = [[40, 39, 2.2], [24, 37, 1.5], [40, 67, 3]];
      for (const [vx0, vy0, z] of views) {
        ps.cam.z = z;
        const [vx, vy] = toView(vx0 * CELL, vy0 * CELL);
        ps.cam.x = vx - innerWidth / z / 2; ps.cam.y = vy - innerHeight / z / 2;
        R3D.s2w(0, 0, ps.cam, innerWidth, innerHeight);   // (places the camera)
        for (const [c, kind] of cells) {
          const x = (cellX(c) + 0.5) * CELL, y = (cellY(c) + 0.5) * CELL;
          const [sx, sy, sz] = R3D.toScreen(x, R3D.pickY(x, y), y);
          if (sx < 4 || sy < 4 || sx > innerWidth - 4 || sy > innerHeight - 4 || sz > 1) continue;
          const w = R3D.s2w(sx, sy, ps.cam, innerWidth, innerHeight);
          // hidden behind nearer ground (a ridge between it and the camera): the tap rightly meets the ridge
          const cp = R3D.camera.position, hy = R3D.pickY(w.x, w.y);
          if (cellOfPos(w.x, w.y) !== c && Math.hypot(w.x - cp.x, hy - cp.y, w.y - cp.z) < Math.hypot(x - cp.x, R3D.pickY(x, y) - cp.y, y - cp.z) - 2) { out.hidden = (out.hidden || 0) + 1; continue; }
          out.clicks++; out.kinds[kind] = (out.kinds[kind] || 0) + 1;
          if (cellOfPos(w.x, w.y) !== c) out.wrong.push([kind, cellX(c), cellY(c), Math.round(w.x / CELL * 10) / 10, Math.round(w.y / CELL * 10) / 10]);
        }
      }
      // heights: deck on the bridge, the ford's dip, the drawn ground elsewhere
      for (const [c, kind] of cells) {
        const x = (cellX(c) + 0.5) * CELL, y = (cellY(c) + 0.5) * CELL, u = R3D.unitY(x, y), g = R3D.groundY(x, y);
        if (kind === 'bridge') out.heights.push(['bridge', +u.toFixed(2), +g.toFixed(1)]);
        else if (Math.abs(u - g) > 0.05) out.heights.push([kind, cellX(c), cellY(c), +u.toFixed(2), +g.toFixed(2)]);
      }
      return out;
    });
    say(r.wrong.length === 0, `clicks: ${r.clicks} taps on cell middles over 3 views (${JSON.stringify(r.kinds)}; ${r.hidden || 0} hidden behind nearer ground), ${r.wrong.length} landed in another cell ${JSON.stringify(r.wrong.slice(0, 6))}`);
    const br = r.heights.filter((h) => h[0] === 'bridge'), other = r.heights.filter((h) => h[0] !== 'bridge');
    say(br.length > 0 && br.every((h) => h[1] > 0 && h[1] - h[2] > 10), `bridge: units on ${br.length} deck cells stand at the deck (${br[0] && br[0][1]}), the channel ${br[0] && br[0][2]} under it`);
    say(other.every((h) => h[0] === 'ford'), `ground: off the bridge, units stand on the drawn ground except in the ford (${other.length} ford cells lower by the wade: ${JSON.stringify(other.slice(0, 2))})`);
    // picking: a tank of yours, tapped where it is drawn
    const pk = await page.evaluate(() => {
      const me = G.teams[G.me], u = addUnit('ltank', me, 40.5 * CELL, 38.5 * CELL);
      const [vx, vy] = toView(u.x, u.y); __ps.cam.z = 2; __ps.cam.x = vx - innerWidth / 4; __ps.cam.y = vy - innerHeight / 4;
      return { id: u.id };
    });
    await page.clock.runFor(300);
    const pr = await page.evaluate((id) => {
      const u = G.byId.get(id), [sx, sy] = R3D.toScreen(u.x, R3D.unitY(u.x, u.y) + 5, u.y);
      __ps.tap(sx, sy, false, false);
      return { sel: G.selection.map((e) => e.id), sx: Math.round(sx), sy: Math.round(sy) };
    }, pk.id);
    say(pr.sel.length === 1 && pr.sel[0] === pk.id, `picking: a tap on the tank drawn on the bridge at (${pr.sx}, ${pr.sy}) selects it (${JSON.stringify(pr.sel)})`);
    // taps while the camera is still easing to a new height (from the valley to the bluff): toScreen is the frame as
    // drawn, and a tap must use that same camera (not step its easing on)
    await page.evaluate(() => { const [vx, vy] = toView(40 * CELL, 50 * CELL); __ps.cam.z = 2; __ps.cam.x = vx - innerWidth / 4; __ps.cam.y = vy - innerHeight / 4; });
    await page.clock.runFor(1500);
    await page.evaluate(() => { const [vx, vy] = toView(12 * CELL, 36 * CELL); __ps.cam.x = vx - innerWidth / 4; __ps.cam.y = vy - innerHeight / 4; });
    await page.clock.runFor(40);
    const ez = await page.evaluate(() => {
      let n = 0, wrong = 0;
      for (let cy = 26; cy < 47; cy++) for (let cx = 2; cx < 23; cx++) {
        const c = idx(cx, cy); if (G.block[c] || G.terr[c] >= 4) continue;
        const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, [sx, sy, sz] = R3D.toScreen(x, R3D.pickY(x, y), y);
        if (sx < 4 || sy < 4 || sx > innerWidth - 4 || sy > innerHeight - 4 || sz > 1) continue;
        for (let r = 0; r < 3; r++) { const w = R3D.s2w(sx, sy, __ps.cam, innerWidth, innerHeight); n++; if (cellOfPos(w.x, w.y) !== c) wrong++; }
      }
      return { n, wrong };
    });
    say(ez.n > 50 && ez.wrong === 0, `easing camera: ${ez.n} repeated taps while the camera eases onto the bluff, ${ez.wrong} in another cell`);
    // a crater (world.js digCrater changes hgtAt): the drawn ground follows, and taps on it land in their cells
    const cr = await page.evaluate(() => {
      const x = 30.5 * CELL, y = 48.5 * CELL, before = R3D.groundY(x, y);
      digCrater(x, y, 14);
      return { before, after: R3D.groundY(x, y) };
    });
    await page.clock.runFor(100);
    const cr2 = await page.evaluate(() => {
      const gw = R3D.world.ground, n = gw.n, P = gw.P, STEP = 8; let worst = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i - P) * STEP, y = (j - P) * STEP; if (Math.hypot(x - 30.5 * CELL, y - 48.5 * CELL) > 3 * CELL) continue;
        worst = Math.max(worst, Math.abs(gw.pos[(j * n + i) * 3 + 1] - R3D.groundY(x, y)));
      }
      const [vx, vy] = toView(30.5 * CELL, 48.5 * CELL); __ps.cam.z = 2; __ps.cam.x = vx - innerWidth / 4; __ps.cam.y = vy - innerHeight / 4;
      R3D.s2w(0, 0, __ps.cam, innerWidth, innerHeight);
      let n2 = 0, wrong = 0;
      for (let cy = 45; cy < 52; cy++) for (let cx = 27; cx < 34; cx++) {
        const c = idx(cx, cy); if (G.block[c] || G.terr[c] >= 4) continue;
        const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, [sx, sy] = R3D.toScreen(x, R3D.pickY(x, y), y), w = R3D.s2w(sx, sy, __ps.cam, innerWidth, innerHeight);
        n2++; if (cellOfPos(w.x, w.y) !== c) wrong++;
      }
      return { worst, n2, wrong };
    });
    say(cr.after < cr.before - 2 && cr2.worst < 0.01 && cr2.wrong === 0, `crater: the ground fell ${(cr.before - cr.after).toFixed(1)}, the drawn mesh follows it (worst gap ${cr2.worst.toFixed(3)}), ${cr2.n2} taps on it, ${cr2.wrong} in another cell`);
    // the shroud is rebuilt only when what is uncovered changes, not every frame
    const sb0 = await page.evaluate(() => R3D.stats.shroudBuilds);
    await page.clock.runFor(1000);
    const sb1 = await page.evaluate(() => R3D.stats.shroudBuilds);
    await page.evaluate(() => { G.seen.fill(0); revealCircle(12, 36, 6, G.seen); G.shroudDirty = true; });
    await page.clock.runFor(200);
    const sb2 = await page.evaluate(() => R3D.stats.shroudBuilds);
    say(sb1 === sb0 && sb2 > sb1, `shroud: ${sb1 - sb0} rebuilds over 1 s of unchanged frames, ${sb2 - sb1} after the uncovered area changed`);
    say(errs.length === 0, '3D page: no errors ' + errs.slice(0, 3).join(' | '));
  }
  {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto('http://127.0.0.1:8765/index.html?r3d=off', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ps && window.__ps.G, null, { timeout: 60000 });
    const r = await page.evaluate(() => { __ps.startGame(5); document.getElementById('menu').hidden = true; G.paused = false; return { map: G.mapId, r3d: R3D.on, maps: MAP_LIST.length }; });
    await page.waitForFunction(() => G.t > 0.5, null, { timeout: 90000 }).catch(() => {});
    const t = await page.evaluate(() => G.t);
    say(!r.r3d && r.map !== 'copper' && t > 0.5 && errs.length === 0 && !(await page.evaluate(() => MAP_LIST.includes('copper'))), `?r3d=off: the 2D game on ${r.map} (${r.maps} maps, Copper Bluffs not offered), ran ${t.toFixed(1)} s, errors: ${errs.length ? errs.slice(0, 3).join(' | ') : 'none'}`);
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
