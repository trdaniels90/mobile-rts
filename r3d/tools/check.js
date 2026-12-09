// Checks that the 3D view agrees with the battle (r3d/README.md "Heights, the bridge and clicks agree"):
//  1. clicks: for sampled cells (every bridge and ford cell, slopes, bluff tops, banks) and three camera spots and zooms,
//     a cell's middle drawn on the screen and tapped there lands in that same cell (R3D.s2w, as ui.js's taps use it);
//  2. heights: units on bridge cells stand on the deck, on the ford in its dip, elsewhere on the drawn ground;
//  3. picking: a tap on a unit's drawn body picks that unit (ui.js resolveTap through the game's own pick);
//  4. taps while the camera eases (the camera as drawn), and on a fresh crater (the mesh follows hgtAt);
//  5. the drawn geometry as the reference: taps just inside and outside the bridge's approaches and parapet edges and the
//     ford's edges, in several views, land where a ray meets the meshes on screen (ground triangles, the deck, the water
//     where it shows); units on the deck and its approaches stand on the drawn surface; taps during screen shake; the
//     water's depth after a crater is dug and filled at the ford's shore;
//  6. ?r3d=off: the 2D game starts a battle with no errors.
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
        else if (Math.abs(u - R3D.meshY(x, y)) > 0.05) out.heights.push([kind, cellX(c), cellY(c), +u.toFixed(2), +R3D.meshY(x, y).toFixed(2)]);
      }
      return out;
    });
    say(r.wrong.length === 0, `clicks: ${r.clicks} taps on cell middles over 3 views (${JSON.stringify(r.kinds)}; ${r.hidden || 0} hidden behind nearer ground), ${r.wrong.length} landed in another cell ${JSON.stringify(r.wrong.slice(0, 6))}`);
    const br = r.heights.filter((h) => h[0] === 'bridge'), other = r.heights.filter((h) => h[0] !== 'bridge');
    say(br.length > 0 && br.every((h) => h[1] > 0 && h[1] - h[2] > 10), `bridge: units on ${br.length} deck cells stand at the deck (${br[0] && br[0][1]}), the channel ${br[0] && br[0][2]} under it`);
    say(other.length === 0, `ground: off the bridge, units stand on the drawn ground's triangles, the ford's dip included (${other.length} cells off: ${JSON.stringify(other.slice(0, 2))})`);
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
      const gw = R3D.world.ground, n = gw.n; let worst = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = gw.xs[i], y = gw.xs[j]; if (Math.hypot(x - 30.5 * CELL, y - 48.5 * CELL) > 3 * CELL) continue;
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
    // ---- the drawn geometry as the reference ----
    // __disp: where a ray through screen point (sx, sy) of camera `cam` first meets what is drawn: the ground's triangles,
    // the bridge's meshes (not its shadow-only boxes) and the water where it shows (its depth over 0 at the hit)
    await page.evaluate(() => {
      const T = THREE, rc = new T.Raycaster(), w = R3D.world;
      const solid = [...w.ground.chunks, ...w.bridges.children.filter((o) => o.layers.isEnabled(0))];
      const depthAt = (hit) => { const d = w.water.geometry.attributes.depth, f = hit.face, b = hit.barycoord; return d.array[f.a] * b.x + d.array[f.b] * b.y + d.array[f.c] * b.z; };
      window.__ray = (o, dir) => {
        rc.set(o, dir); rc.layers.set(0);
        const hs = rc.intersectObjects(solid, false), hw = rc.intersectObject(w.water, false).filter((h) => depthAt(h) > 0);
        const h = [...hs, ...hw].sort((a, b) => a.distance - b.distance)[0];
        return h ? { x: h.point.x, y: h.point.z, h: h.point.y, what: h.object === w.water ? 'water' : w.ground.chunks.includes(h.object) ? 'ground' : 'bridge' } : null;
      };
      window.__disp = (sx, sy, cam) => { rc.setFromCamera(new T.Vector2(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2), cam); return __ray(rc.ray.origin.clone(), rc.ray.direction.clone()); };
      // world points just inside and outside the edges of each deck (both approaches, both parapets) and of the ford
      window.__edges = () => {
        const pts = [], d = R3D.decks()[0], off = [-6, -3, -1.2, 1.2, 3, 6];
        const [x0, y0, x1, y1] = d.ax === 'x' ? [d.x0, d.y0, d.x1, d.y1] : [d.y0, d.x0, d.y1, d.x1];
        const P = (a, b, what) => pts.push(d.ax === 'x' ? [a, b, what] : [b, a, what]);
        for (const o of off) for (const f of [0.23, 0.55, 0.81]) { P(x0 + o, y0 + (y1 - y0) * f, 'approach A'); P(x1 + o, y0 + (y1 - y0) * f, 'approach B'); }
        for (const o of [...off, 2.0, 2.8]) for (const f of [0.27, 0.55, 0.79]) { P(x0 + (x1 - x0) * f, y0 + o, 'parapet A'); P(x0 + (x1 - x0) * f, y1 + o, 'parapet B'); }
        let fx0 = MAP, fy0 = MAP, fx1 = 0, fy1 = 0;
        for (let c = 0; c < NCELLS; c++) if (G.ford[c]) { fx0 = Math.min(fx0, cellX(c)); fy0 = Math.min(fy0, cellY(c)); fx1 = Math.max(fx1, cellX(c) + 1); fy1 = Math.max(fy1, cellY(c) + 1); }
        for (const o of off) for (const f of [0.23, 0.55, 0.81]) {
          pts.push([fx0 * CELL + o, (fy0 + (fy1 - fy0) * f) * CELL, 'ford west'], [fx1 * CELL + o, (fy0 + (fy1 - fy0) * f) * CELL, 'ford east']);
          pts.push([(fx0 + (fx1 - fx0) * f) * CELL, fy0 * CELL + o, 'ford north'], [(fx0 + (fx1 - fx0) * f) * CELL, fy1 * CELL + o, 'ford south']);
        }
        return pts;
      };
    });
    const views = [[40, 39, 2.2], [40, 39, 3.2], [37, 36, 1.6], [40, 67.5, 3], [43, 70, 2]];
    const ed = { n: 0, worst: 0, bad: [], what: {}, kinds: {} };
    for (const [vx0, vy0, z] of views) {
      await page.evaluate(([vx0, vy0, z]) => { const [vx, vy] = toView(vx0 * CELL, vy0 * CELL); __ps.cam.z = z; __ps.cam.x = vx - innerWidth / z / 2; __ps.cam.y = vy - innerHeight / z / 2; }, [vx0, vy0, z]);
      await page.clock.runFor(1500);   // (the camera settles; each frame is drawn)
      const r2 = await page.evaluate(() => {
        const out = { n: 0, worst: 0, bad: [], what: {}, kinds: {} };
        for (const [x, y, kind] of __edges()) {
          const [sx, sy, sz] = R3D.toScreen(x, R3D.pickY(x, y), y);
          if (sx < 4 || sy < 4 || sx > innerWidth - 4 || sy > innerHeight - 4 || sz > 1) continue;
          const w = R3D.s2w(sx, sy, __ps.cam, innerWidth, innerHeight), d = __disp(sx, sy, R3D.camera);
          if (!d) continue;
          const e = Math.hypot(w.x - d.x, w.y - d.y);
          out.n++; out.worst = Math.max(out.worst, e); out.what[d.what] = (out.what[d.what] || 0) + 1; out.kinds[kind] = (out.kinds[kind] || 0) + 1;
          if (e > 0.6 || cellOfPos(w.x, w.y) !== cellOfPos(d.x, d.y)) out.bad.push([kind, +x.toFixed(1), +y.toFixed(1), +e.toFixed(2), d.what]);
        }
        return out;
      });
      ed.n += r2.n; ed.worst = Math.max(ed.worst, r2.worst); ed.bad.push(...r2.bad);
      for (const k in r2.what) ed.what[k] = (ed.what[k] || 0) + r2.what[k];
      for (const k in r2.kinds) ed.kinds[k] = (ed.kinds[k] || 0) + r2.kinds[k];
    }
    say(ed.n > 300 && ed.bad.length === 0, `edges: ${ed.n} taps over ${views.length} views just inside and outside the bridge's approaches and parapets and the ford's edges ${JSON.stringify(ed.kinds)}: each lands within ${ed.worst.toFixed(3)} px of where a ray meets the drawn meshes ${JSON.stringify(ed.what)} and in its cell; ${ed.bad.length} off ${JSON.stringify(ed.bad.slice(0, 5))}`);
    // units on the deck and its approaches stand on the drawn surface (a ray straight down: the road on the deck, the
    // ground off it); points under the parapets are left out (no unit drives there)
    const st = await page.evaluate(() => {
      const d = R3D.decks()[0], T = THREE; let n = 0, worst = 0, at = null;
      for (let a = -12; a <= (d.ax === 'x' ? d.x1 - d.x0 : d.y1 - d.y0) + 12; a += 1.37) for (let b = 3.1; b <= (d.ax === 'x' ? d.y1 - d.y0 : d.x1 - d.x0) - 3; b += 3) {
        const x = d.ax === 'x' ? d.x0 + a : d.x0 + b, y = d.ax === 'x' ? d.y0 + b : d.y0 + a;
        const h = __ray(new T.Vector3(x, 300, y), new T.Vector3(0, -1, 0));
        if (!h || h.what === 'water') continue;
        const e = Math.abs(h.h - R3D.unitY(x, y)); n++;
        if (e > worst) { worst = e; at = [+x.toFixed(1), +y.toFixed(1), +h.h.toFixed(2), +R3D.unitY(x, y).toFixed(2), h.what]; }
      }
      return { n, worst, at };
    });
    say(st.n > 400 && st.worst < 0.02, `deck heights: units at ${st.n} spots on the deck and 12 px past each end stand on the drawn surface (worst ${st.worst.toFixed(4)} ${JSON.stringify(st.at)})`);
    // screen shake: the frame is drawn with the camera shaken; a tap on it is read through that same camera
    const sk = await page.evaluate(() => { const [vx, vy] = toView(40 * CELL, 39 * CELL); __ps.cam.z = 2.2; __ps.cam.x = vx - innerWidth / 2.2 / 2; __ps.cam.y = vy - innerHeight / 2.2 / 2; return 0; });
    await page.clock.runFor(1500);
    await page.evaluate(() => hooks.shake(40 * CELL, 39 * CELL, 12));
    // (the shake's offset is random each frame: test on a frame drawn clearly off its place)
    for (let k = 0; k < 12; k++) { await page.clock.runFor(17); if (await page.evaluate(() => R3D.shakeOff() > 1)) break; }
    const sh = await page.evaluate(() => {
      let n = 0, worst = 0;
      // the size the frame was drawn at (ui.js's W x H), as its taps pass it; the camera as drawn, copied before any tap
      const { W, H } = R3D.drawnView(), still = R3D.camera.clone(), T = THREE, rc = new T.Raycaster();
      for (let sy = 60; sy < H - 60; sy += 40) for (let sx = 60; sx < W - 60; sx += 40) {
        const w = R3D.s2w(sx, sy, __ps.cam, W, H);
        rc.setFromCamera(new T.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), still);
        const d = __ray(rc.ray.origin.clone(), rc.ray.direction.clone());
        if (!d) continue;
        n++; worst = Math.max(worst, Math.hypot(w.x - d.x, w.y - d.y));
      }
      return { n, worst, shake: +R3D.shakeOff().toFixed(2) };
    });
    say(sh.n > 200 && sh.worst < 0.6 && sh.shake > 0.3, `shake: the camera drawn ${sh.shake} px off its place by the shake; ${sh.n} taps on that frame land within ${sh.worst.toFixed(3)} px of the drawn ground`);
    // the water at the ford's shore follows a crater dug there, and one filled again
    const fordCheck = async (label, act) => {
      await page.evaluate(act);
      await page.clock.runFor(100);
      return page.evaluate((label) => {
        const w = R3D.world, gw = w.ground, k = w.water.userData.k, dep = w.water.geometry.attributes.depth.array;
        let worst = 0, wet = 0;
        for (let v = 0; v < k.length; v++) { const e = Math.abs(dep[v] - (-4 - gw.ys[k[v]])); worst = Math.max(worst, e); if (dep[v] > 0) wet++; }
        const [vx, vy] = toView(38 * CELL, 67.5 * CELL); __ps.cam.z = 3; __ps.cam.x = vx - innerWidth / 6; __ps.cam.y = vy - innerHeight / 6;
        return { label, worst, wet, y: +R3D.meshY(38 * CELL - 4, 67.5 * CELL).toFixed(2) };
      }, label);
    };
    // Land or water at the ford's shore (r3d.js s2w): a tap lands on the water's surface where the drawn depth is above 0 (the
    // shallows and the foam included), on the ground elsewhere. Taps on a lattice over the shore and pairs 1 px either side of
    // every place the drawn ground crosses the water's surface, before a crater is dug there, after, and after it is filled:
    // each lands where a ray meets the meshes on screen, on the same surface (water or ground).
    const tapsAt = () => page.evaluate(() => {
      let n = 0, worst = 0, water = 0, shore = 0, mis = [];
      const tapAt = (x, y, isShore) => {
        const [sx, sy, sz] = R3D.toScreen(x, R3D.pickY(x, y), y);
        if (sx < 4 || sy < 4 || sx > innerWidth - 4 || sy > innerHeight - 4 || sz > 1) return;
        const w = R3D.s2w(sx, sy, __ps.cam, innerWidth, innerHeight), d = __disp(sx, sy, R3D.camera);
        if (!d || d.what === 'bridge') return;
        n++; if (isShore) shore++; if (d.what === 'water') water++;
        worst = Math.max(worst, Math.hypot(w.x - d.x, w.y - d.y));
        if (!!w.water !== (d.what === 'water')) mis.push([Math.round(x), Math.round(y), d.what]);
      };
      for (let y = 66 * CELL; y < 69.5 * CELL; y += 5) for (let x = 36 * CELL; x < 40 * CELL; x += 5) tapAt(x, y, false);
      for (let y = 65 * CELL; y < 70.5 * CELL; y += 3) for (let x = 35 * CELL; x < 41 * CELL; x += 1) {
        const a = R3D.meshY(x, y) < -4, b = R3D.meshY(x + 2, y) < -4;
        if (a !== b) { tapAt(x, y, true); tapAt(x + 2, y, true); }
      }
      return { n, worst, water, shore, mis: mis.slice(0, 4), nmis: mis.length };
    });
    const f0 = await fordCheck('before', () => 0);
    await page.clock.runFor(300);
    const t0 = await tapsAt();
    const f1 = await fordCheck('dug', () => digCrater(38 * CELL - 4, 67.5 * CELL, 18));
    await page.clock.runFor(1500);
    const t1 = await tapsAt();
    const f2 = await fordCheck('filled', () => fillCraters(36, 66, 3, 3));
    await page.clock.runFor(1500);
    const t2 = await tapsAt();
    say(f1.y < f0.y - 2 && f1.worst < 1e-4 && f1.wet > f0.wet && f2.y > f1.y && f2.worst < 1e-4 && f2.wet < f1.wet,
      `ford shore: a crater dug there (ground ${f0.y} -> ${f1.y}) puts water over it (${f0.wet} -> ${f1.wet} wet points), filled (${f2.y}) takes it away (${f2.wet}); depth = surface less drawn ground everywhere (worst ${Math.max(f1.worst, f2.worst).toExponential(1)})`);
    for (const [lbl, t] of [['before the crater', t0], ['crater dug', t1], ['crater filled', t2]]) {
      say(t.n > 200 && t.shore > 20 && t.worst < 0.6 && t.nmis === 0,
        `ford shore taps, ${lbl}: ${t.n} taps (${t.shore} in pairs 1 px either side of the shoreline, ${t.water} on water) within ${t.worst.toFixed(3)} px of the drawn meshes; land or water as drawn: ${t.nmis} wrong ${JSON.stringify(t.mis)}`);
    }
    // 7. an aircraft in flight is picked where it is drawn; a captured structure is redrawn as its new owner's
    const air = await page.evaluate(() => {
      const me = G.teams[G.me], u = addUnit('jet', me, 40.5 * CELL, 55.5 * CELL);
      u.as = 'fly'; u.alt = JET_ALT; u.speedCur = 0; u.order = null; window.__jet = u;
      __ps.cam.z = 2; const [vx, vy] = toView(u.x, u.y); __ps.cam.x = vx - 540 / 2; __ps.cam.y = vy - 680 / 2 / 2;
      const foe = G.teams[1 - G.me], b = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === foe.id);
      window.__cap = b; return { bt: b && b.type };
    });
    await page.clock.runFor(200);
    const a7 = await page.evaluate(() => {
      const u = __jet, o = R3D.world.objs.get(u.id); if (!o) return null;
      const p = o.root.position, [sx, sy] = R3D.toScreen(p.x, p.y + 5, p.z), dv = R3D.viewOf(sx, sy), sp = R3D.unitSpot(u, 0);
      return { px: Math.hypot(sp[0] - dv[0], sp[1] - dv[1]) * __ps.cam.z, air: isAirborne(u), alt: u.alt };
    });
    say(a7 && a7.air && a7.px < 0.5, `aircraft in flight (alt ${a7 && a7.alt}): its pick spot is ${a7 ? a7.px.toFixed(2) : '?'} px from where it is drawn`);
    const c7 = await page.evaluate(() => {
      const b = __cap; if (!b) return null;
      const [vx, vy] = toView((b.cx + b.w / 2) * CELL, (b.cy + b.h / 2) * CELL); __ps.cam.x = vx - 540; __ps.cam.y = vy - 340;
      window.__rig0 = null; return true;
    });
    await page.clock.runFor(200);
    // (the batches: every mesh of a rig is one instance in the batch for its geometry, material, layers and shadow flag)
    await page.evaluate(() => {
      window.__keys = (o) => { const ks = {}; o.root.traverse((m) => { if (m.isMesh) { const k = m.geometry.id + '|' + m.material.id + '|' + m.layers.mask + '|' + (m.castShadow ? 1 : 0); ks[k] = (ks[k] || 0) + 1; } }); return ks; };
      window.__counts = () => { const c = {}; for (const [k, b] of R3D.world.batches) c[k] = b.n; return c; };
    });
    const r0 = await page.evaluate(() => { const o = R3D.world.objs.get(__cap.id); window.__rig0 = o; window.__k0 = __keys(o); window.__c0 = __counts(); return o && o.owner; });
    await page.evaluate(() => captureBuilding(__cap, G.teams[G.me]));
    await page.clock.runFor(200);
    const r1 = await page.evaluate(() => {
      const o = R3D.world.objs.get(__cap.id), k1 = __keys(o), c1 = __counts();
      // the old owner's batches lose this structure's instances, the new owner's gain them (others unchanged meanwhile)
      let lost = 0, gained = 0, oldKeys = 0, newKeys = 0, bad = [];
      for (const [k, n] of Object.entries(__k0)) if (!(k in k1)) { oldKeys++; const d = (__c0[k] || 0) - (c1[k] || 0); if (d === n) lost += n; else bad.push(['old', k, __c0[k], c1[k], n]); }
      for (const [k, n] of Object.entries(k1)) if (!(k in __k0)) { newKeys++; const d = (c1[k] || 0) - (__c0[k] || 0); if (d === n) gained += n; else bad.push(['new', k, __c0[k], c1[k], n]); }
      return { owner: o && o.owner, fresh: !!o && o !== __rig0, want: __cap.team + '/' + __cap.faction, lost, gained, oldKeys, newKeys, bad: bad.slice(0, 3) };
    });
    say(!!c7 && !!r0 && r1.fresh && r1.owner === r1.want && r0 !== r1.owner && r1.oldKeys > 0 && r1.newKeys > 0 && r1.lost > 0 && r1.gained > 0 && !r1.bad.length,
      `captured ${air.bt}: rig ${r0} rebuilt as ${r1.owner} (fresh rig: ${r1.fresh}); the old owner's ${r1.oldKeys} batches lost its ${r1.lost} instances, the new owner's ${r1.newKeys} batches gained ${r1.gained} ${JSON.stringify(r1.bad)}`);
    // 8. walls and gates (G.wall, not entities) are drawn, follow a piece built or destroyed, and the line being dragged out shows
    const w0 = await page.evaluate(() => {
      ensureWalls();
      const cy = G.entities.find((e) => e.alive && e.type === 'cy' && e.team === G.me);
      let row = null;
      for (let dy = 4; dy < 14 && !row; dy++) for (let dx = 0; dx < 8 && !row; dx++) {
        const x0 = cy.cx + dx, y0 = cy.cy + cy.h + dy, cs = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => idx(x0 + k, y0));
        if (cs.every((c) => G.terr[c] <= 1 && !G.block[c] && !G.bld[c] && !G.wall[c])) row = cs;
      }
      const t = G.me;
      setWall(row[0], 3, t, 300); setWall(row[1], 3, t, 300); setWall(row[2], 1, t, 100);
      setWall(row[3], 6, t, 600); setWall(row[4], 4, t, 600); setWall(row[5], 6, t, 600); setWall(row[6], 2, t, 40);
      window.__wrow = row; G.seen.fill(1); G.shroudDirty = true;
      const [vx, vy] = toView((cellX(row[3]) + 0.5) * CELL, (cellY(row[3]) + 0.5) * CELL); __ps.cam.z = 3; __ps.cam.x = vx - 540 / 3; __ps.cam.y = vy - 340 / 3;
      return row.length;
    });
    await page.clock.runFor(300);
    const wn = () => page.evaluate(() => { const m = R3D.world.walls.children[0]; return m ? m.count : 0; });
    const n1 = await wn();
    await page.screenshot({ path: '/tmp/claude-0/s/903845970226/scratchpad/walls.png' });
    await page.evaluate(() => removeWall(__wrow[0]));
    await page.clock.runFor(300);
    const n2 = await wn();
    await page.evaluate(() => { const r = __wrow, c = r[7]; G.place = { wall: 'concrete', ax: cellX(c), ay: cellY(c) + 1, bx: cellX(c) + 3, by: cellY(c) + 1 }; });
    await page.clock.runFor(300);
    const gp = await page.evaluate(() => { const n = R3D.world.ghost.children.length; G.place = null; return n; });
    await page.clock.runFor(300);
    const gp2 = await page.evaluate(() => R3D.world.ghost.children.length);
    say(n1 > 7 && n2 > 0 && n2 < n1 && gp === 4 && gp2 === 0, `walls: 7 pieces (concrete, sandbags, a gate, wire) drawn as ${n1} boxes; one destroyed: ${n2}; a wall line being dragged out shows ${gp} cells, gone when placing ends (${gp2})`);
    // 8b. a crater under walls: they stand on the new ground when it is dug, and again when it is filled
    const wallBase = () => page.evaluate(() => {
      const m = R3D.world.walls.children[0]; if (!m) return null;
      const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
      let worst = 0, n = 0, y = null;
      for (const c of __wrow.slice(1, 3)) {
        const x = (cellX(c) + 0.5) * CELL, z = (cellY(c) + 0.5) * CELL;
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, M); M.decompose(P, Q, S);
          if (Math.abs(P.x - x) < 1e-3 && Math.abs(P.z - z) < 1e-3) { n++; worst = Math.max(worst, Math.abs(P.y + 4 - R3D.unitY(x, z))); if (c === __wrow[1]) y = R3D.unitY(x, z); }
        }
      }
      return { n, worst, y };
    });
    await page.evaluate(() => { const r = __wrow; for (let c = 0; c < NCELLS; c++) if (G.wall[c]) setWall(c, 0, 0, 0); setWall(r[1], 3, G.me, 300); setWall(r[2], 3, G.me, 300); });
    await page.clock.runFor(300);
    const wb0 = await wallBase();
    await page.evaluate(() => { const c = __wrow[1]; digCrater((cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL, 18); });
    await page.clock.runFor(300);
    const wb1 = await wallBase();
    await page.evaluate(() => { const c = __wrow[1]; fillCraters(cellX(c) - 2, cellY(c) - 2, 5, 5); });
    await page.clock.runFor(300);
    const wb2 = await wallBase();
    say(wb0 && wb1 && wb2 && wb0.n === 2 && wb1.n === 2 && wb2.n === 2 && wb1.y < wb0.y - 2 && Math.abs(wb2.y - wb0.y) < 0.01 && Math.max(wb0.worst, wb1.worst, wb2.worst) < 1e-3,
      `walls on a crater: the ground under a wall ${wb0 && wb0.y.toFixed(2)} -> dug ${wb1 && wb1.y.toFixed(2)} -> filled ${wb2 && wb2.y.toFixed(2)}; its posts stand on it each time (worst ${wb0 && Math.max(wb0.worst, wb1.worst, wb2.worst).toExponential(1)})`);
    await page.evaluate(() => { for (let c = 0; c < NCELLS; c++) if (G.wall[c]) setWall(c, 0, 0, 0); });
    // 9. a diagonal gate's barrier lies along the line of its cells (world.js gateStep: 7 steps +x +y, 8 steps -x +y)
    const dirs = [];
    for (const id of [7, 8]) {
      await page.evaluate((id) => { for (let c = 0; c < NCELLS; c++) if (G.wall[c]) setWall(c, 0, 0, 0); const c = __wrow[3] + MAP * 2, st = gateStep(id); setWall(c - st, 6, G.me, 600); setWall(c, id, G.me, 600); setWall(c + st, 6, G.me, 600); }, id);
      await page.clock.runFor(200);
      dirs.push(await page.evaluate((id) => {
        const m = R3D.world.walls.children[0], M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), boxes = [];
        for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(P, Q, S); boxes.push({ ax: new THREE.Vector3(1, 0, 0).applyQuaternion(Q), len: S.x }); }
        const bar = boxes.sort((a, b) => b.len - a.len)[0], want = id === 7 ? [1, 1] : [-1, 1], n = Math.hypot(...want);
        return Math.abs(bar.ax.x * want[0] / n + bar.ax.z * want[1] / n);   // 1: along the gate's cells
      }, id));
    }
    await page.evaluate(() => { for (let c = 0; c < NCELLS; c++) if (G.wall[c]) setWall(c, 0, 0, 0); });
    say(dirs.every((d) => d > 0.999), `diagonal gates: each barrier lies along its cells (|cos| ${dirs.map((d) => d.toFixed(3)).join(', ')})`);
    // 10. the minimap's shroud follows G.seen in the 3D view (map view: the radar shows without a dome)
    const mm = await page.evaluate(() => {
      const s = new Uint8Array(NCELLS); for (let c = 0; c < NCELLS; c++) s[c] = cellX(c) < MAP / 2 ? 1 : 0;
      window.__seenWas = G.seen; G.seen = s; G.shroudDirty = true; return true;
    });
    await page.clock.runFor(800);
    const px = await page.evaluate(() => {
      const r = document.getElementById('radar'), x = r.getContext('2d'), W = r.width, H = r.height;
      const lum = (fx) => { let t = 0, n = 0; for (let j = 2; j < 8; j++) for (let i = 2; i < 8; i++) { const d = x.getImageData(Math.floor(W * fx) + i, Math.floor(H * (j / 10 + 0.3)), 1, 1).data; t += d[0] + d[1] + d[2]; n++; } return t / n; };
      const out = { seen: lum(0.2), unseen: lum(0.75) };
      G.seen = __seenWas; G.shroudDirty = true; return out;
    });
    say(px.unseen < px.seen / 3 && px.seen > 60, `minimap: unexplored half dark (brightness ${px.unseen.toFixed(0)}), explored half shows the map (${px.seen.toFixed(0)})`);
    // 10b. drawing never moves the battle's random numbers (Codex, candidate 4): a structure on screen destroyed, its chain of
    // blasts (queued for draw over about a second), the battle paused so only drawing runs: the battle's Math.random, counted
    // from just after the kill, must not be called at all from the 3D view's code
    const rq = await page.evaluate(() => {
      const { W, H } = R3D.drawnView(), w = R3D.s2w(W / 2, H / 2, __ps.cam, W, H), cx = Math.floor(w.x / CELL), cy = Math.floor(w.y / CELL);
      window.__rb = addBuilding('power', G.teams[1 - G.me], cx - 1, cy - 1);
      return { cx, cy };
    });
    await page.clock.runFor(300);
    const rq1 = await page.evaluate(() => {
      const drawn = R3D.world.objs.has(__rb.id);
      G.paused = true; __rb.hp = 0; kill(__rb, null);   // (as damage() does)
      // (calls from the 3D view's code, r3d/, counted apart from the rest: the 2D interface's own, such as the radar's static,
      // made once per radar size, are not the 3D view's)
      const real = Math.random; let n = 0, other = 0;
      window.__rnReal = real; Math.random = function () { if (/\/r3d\//.test(new Error().stack)) n++; else other++; return real(); }; window.__rn = () => [n, other];
      return { drawn };
    });
    await page.clock.runFor(60);
    const rqQ = await page.evaluate(() => R3D.world.later.length);
    await page.clock.runFor(1500);
    const rq2 = await page.evaluate(() => { const [n, other] = __rn(), out = { n, other, left: R3D.world.later.length }; Math.random = __rnReal; G.paused = false; return out; });
    say(rq1.drawn && rqQ > 0 && rq2.left === 0 && rq2.n === 0,
      `random numbers: a Power Plant on screen destroyed (drawn first: ${rq1.drawn}), ${rqQ} blasts queued for draw then all drawn (${rq2.left} left), 1.5 s of frames with the battle paused: the battle's Math.random called ${rq2.n} times from the 3D view (${rq2.other} from the 2D interface)`);
    // 10c. a new battle releases the last one's GPU resources (Codex, candidate 4): four battles in a row, each drawn a while;
    // the geometries and textures three.js holds must not grow from one to the next
    const mem = [];
    for (let i = 0; i < 4; i++) {
      await page.evaluate((i) => { __ps.startGame(300 + i); document.getElementById('menu').hidden = true; G.paused = false; G.seen.fill(1); G.shroudDirty = true; }, i);
      await page.clock.runFor(1500);
      mem.push(await page.evaluate(() => ({ ...R3D.memory(), disposed: R3D.world.disposed || 0 })));
    }
    await page.evaluate(() => { __ps.startGame(77); document.getElementById('menu').hidden = true; G.paused = false; G.seen.fill(1); G.shroudDirty = true; });
    await page.clock.runFor(1500);
    say(mem[3].geometries <= mem[1].geometries && mem[3].textures <= mem[1].textures,
      `battle teardown: geometries / textures held after each of 4 battles ${mem.map((m) => m.geometries + ' / ' + m.textures + ' (baked ' + m.baked + ')').join(', ')}; not growing`);
    // 10d. a power's target, a guard order's reach and a rally point being placed are drawn (Codex, candidate 4: the 2D
    // draw that showed them does not run): G.place set at the screen's middle, the overlay read where the circle's edge and
    // the rally flag are projected; red (the power) or green (rally) pixels there
    const marks = [];
    for (const kind of ['cas', 'para', 'rally']) {
      await page.evaluate((kind) => {
        const { W, H } = R3D.drawnView(), w = R3D.s2w(W / 2, H / 2, __ps.cam, W, H);
        const b = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === G.me && e.exitCell !== undefined) || G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === G.me);
        if (b && b.exitCell === undefined) b.exitCell = b.cy * MAP + b.cx;
        G.place = kind === 'rally' ? { rally: b, x: w.x, y: w.y } : { power: kind, x: w.x, y: w.y };
      }, kind);
      await page.clock.runFor(200);
      marks.push(await page.evaluate((kind) => {
        const m = R3D.world.placeMark, c = document.getElementById('game'), x = c.getContext('2d'), k = c.width / R3D.drawnView().W;
        if (!m) return { kind, drawn: false };
        // (rally: the flag; a power: each point of its circle on screen, the battlefield's part of it, left of the sidebar)
        const { W, H } = R3D.drawnView(), sb = document.getElementById('sidebar'), right = sb && sb.offsetWidth < W * 0.6 ? W - sb.offsetWidth : W;
        const pts = kind === 'rally' ? [[m.at[0] + 3, m.at[1] - 11]] : m.pts.filter(([a, b]) => a > 4 && b > 44 && a < right - 4 && b < H - 4);
        const red = (d, i) => d[i] > 200 && d[i + 1] < 130, green = (d, i) => d[i + 1] > 180 && d[i] < 140;
        let hit = 0;
        for (const [px, py] of pts) {
          const d = x.getImageData(Math.round(px * k) - 3, Math.round(py * k) - 3, 7, 7).data;
          let any = false; for (let i = 0; i < d.length; i += 4) if (kind === 'rally' ? green(d, i) : red(d, i)) any = true;
          if (any) hit++;
        }
        G.place = null;
        return { kind, drawn: true, r: m.r, n: pts.length, hit };
      }, kind));
    }
    say(marks.every((m) => m.drawn && m.n > 0 && m.hit >= m.n * 0.5), `placement marks: ${marks.map((m) => `${m.kind} ${m.drawn ? (m.r ? 'radius ' + m.r + ', ' : '') + m.hit + ' of ' + m.n + ' projected points on screen marked' : 'not drawn'}`).join('; ')} (a power's circle is dashed)`);
    // 10e. ships float (Codex, candidate 4): a Gunboat on open water and one under the bridge's deck, a Submarine submerged
    // and surfaced: each drawn at the water's surface (never the riverbed or the deck), its hull through the surface, and
    // picked where it is drawn
    const nav = await page.evaluate(() => {
      const open = [];
      for (let c = 0; c < NCELLS; c++) { const x = cellX(c), y = cellY(c); if ([0, 1, -1].every((d) => G.terr[c + d] === 4 && G.terr[c + d * MAP] === 4) && !(G.ford && G.ford[c])) open.push(c); }
      const c = open[Math.floor(open.length / 2)], d = R3D.decks()[0], foe = G.teams[1 - G.me];
      window.__nav = [
        ['gunboat, open water', addUnit('gunboat', G.teams[G.me], (cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL)],
        ['gunboat, under the deck', addUnit('gunboat', G.teams[G.me], (d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2)],
        ['submarine, submerged (yours: an enemy sub is hidden)', addUnit('sub', G.teams[G.me], (cellX(c) + 2.5) * CELL, (cellY(c) + 0.5) * CELL)],
        ['submarine, surfaced', Object.assign(addUnit('sub', foe, (cellX(c) - 1.5) * CELL, (cellY(c) + 0.5) * CELL), { exposed: 5 })],
      ];
      for (const [, u] of __nav) { u.order = null; u.path = null; }
      const [, u0] = __nav[0], [vx, vy] = toView(u0.x, u0.y), fw = innerWidth < 600 ? innerWidth : innerWidth - 200;
      G.seen.fill(1); G.shroudDirty = true; __ps.cam.z = 2; __ps.cam.x = vx - fw / 4; __ps.cam.y = vy - innerHeight / 4;
      return { open: open.length };
    });
    await page.clock.runFor(400);
    const navR = await page.evaluate(() => __nav.map(([lbl, u]) => {
      const o = R3D.world.objs.get(u.id);
      if (!o) return { lbl, drawn: false };
      o.root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(o.root), p = o.root.position, [sx, sy] = R3D.toScreen(p.x, p.y + 5, p.z), dv = R3D.viewOf(sx, sy), sp = R3D.unitSpot(u, 0);
      return { lbl, drawn: true, y: +p.y.toFixed(2), lo: +b.min.y.toFixed(1), hi: +b.max.y.toFixed(1), pick: +(Math.hypot(sp[0] - dv[0], sp[1] - dv[1]) * __ps.cam.z).toFixed(3) };
    }));
    await page.evaluate(() => { for (const [, u] of __nav) u.alive = false; });
    const WLv = -4;
    say(navR.every((r) => r.drawn && r.pick < 0.01 && (r.lbl.startsWith('submarine, submerged') ? r.hi < WLv + 1.5 && r.hi > WLv - 8 : r.lo < WLv && r.lo > WLv - 6 && r.hi > WLv + 2)),
      `ships: ${navR.map((r) => r.drawn ? `${r.lbl} at ${r.y} (hull ${r.lo} to ${r.hi}, water ${WLv}), picked ${r.pick} px from where drawn` : `${r.lbl} not drawn`).join('; ')}`);
    // 10f. a ship's shells fly above the water (Codex, candidate 4): a Gunboat on open water fires at an enemy tank on the
    // nearest bank; every shell drawn over the flight stays above the water's surface (it was drawn on the riverbed's line)
    const gb = await page.evaluate(() => {
      for (const e of G.entities) if (e.kind === 'unit' && e.alive) e.alive = false;   // (only these two)
      let c = -1;
      const near = [...Array(NCELLS).keys()].sort((a, b) => Math.hypot(cellX(a) - MAP / 2, cellY(a) - MAP / 2) - Math.hypot(cellX(b) - MAP / 2, cellY(b) - MAP / 2));
      for (const i of near) if (c < 0 && [0, 1, -1].every((d) => G.terr[i + d] === 4 && G.terr[i + d * MAP] === 4) && !(G.ford && G.ford[i])) {
        for (let r = 2; r <= 4 && c < 0; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const j = i + dx + dy * MAP; if (c < 0 && G.terr[j] !== 4 && G.terr[j] !== 5 && G.terr[j] !== 3) c = i, window.__land = j; }
      }
      if (c < 0) return null;
      window.__gb = addUnit('gunboat', G.teams[G.me], (cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL);
      window.__gt = addUnit('htank', G.teams[1 - G.me], (cellX(__land) + 0.5) * CELL, (cellY(__land) + 0.5) * CELL);
      __gt.hp = __gt.maxHp = 1e6;
      window.__ys = []; G.paused = false;
      // every drawn frame: where each of the Gunboat's shells is drawn (a shell lives about a tenth of a second)
      const look = () => { if (!__gb.alive) return; for (const p of G.projectiles) if (p.from === __gb && p.kind !== 'depth') { const s = R3D.world.shots.get(p); if (s) __ys.push(s[1]); } requestAnimationFrame(look); };
      requestAnimationFrame(look);
      return { water: c, land: __land };
    });
    let gbS = null;
    if (gb) {
      for (let i = 0; i < 30 && (await page.evaluate(() => __ys.length)) < 12; i++) await page.clock.runFor(500);
      gbS = await page.evaluate(() => { const out = { n: __ys.length, min: Math.min(...__ys), max: Math.max(...__ys), dbg: JSON.stringify({ t: +G.t.toFixed(2), paused: G.paused, tgt: __gb.target && __gb.target.type, hp: __gt.hp | 0, proj: G.projectiles.length, gb: [__gb.x | 0, __gb.y | 0, __gb.alive], gt: [__gt.x | 0, __gt.y | 0, __gt.alive], ord: __gb.order }) }; __gb.alive = false; __gt.alive = false; return out; });
    }
    say(gbS && gbS.n > 3 && gbS.min > -4 + 1, `ship's shells: a Gunboat firing at a tank on the bank, ${gbS ? gbS.n : 0} shell positions drawn from ${gbS && gbS.min.toFixed(1)} to ${gbS && gbS.max.toFixed(1)} (the water at -4, the riverbed near -24)${gbS && gbS.n > 3 ? '' : ' ' + (gbS && gbS.dbg)}`);
    // 11. the playable map's edge: taps on the decorative rim's drawn triangles (or on nothing) give no order; taps on the map
    // just inside its edge give one, at the point a ray meets the drawn meshes. Each edge, from just inside to the rim past it.
    const rim = await page.evaluate(() => {
      const me = G.teams[G.me], u = addUnit('htank', me, 40 * CELL, 40 * CELL); G.selection = [u];
      window.__rimPts = [];
      return true;
    });
    const rims = [];
    for (const [ex, ey, nx, ny, lbl] of [[0, 40, 1, 0, 'west'], [80, 40, -1, 0, 'east'], [40, 0, 0, 1, 'north'], [40, 80, 0, -1, 'south']]) {
      await page.evaluate(([ex, ey, nx, ny]) => {
        const [vx, vy] = toView((ex + nx * 3) * CELL, (ey + ny * 3) * CELL); __ps.cam.z = 2.2; __ps.cam.x = vx - innerWidth / 2.2 / 2; __ps.cam.y = vy - innerHeight / 2.2 / 2;
      }, [ex, ey, nx, ny]);
      await page.clock.runFor(200);
      rims.push(await page.evaluate(([ex, ey, nx, ny, lbl]) => {
        const T = THREE, rc = new T.Raycaster(), chunks = R3D.world.ground.chunks, { W, H } = R3D.drawnView();
        const drawnY = (x, z) => { rc.set(new T.Vector3(x, 500, z), new T.Vector3(0, -1, 0)); const h = rc.intersectObjects(chunks, false)[0]; return h ? h.point.y : null; };
        let n = 0, inN = 0, outN = 0, worst = 0, wrong = [];
        // world points across the edge: 40 px inside to 60 px out on the rim, every 1.5 px near the edge, at 3 places along it
        const offs = []; for (let o = -60; o <= 40; o += Math.abs(o) < 6 ? 0.75 : 4) offs.push(o);
        for (const along of [-120, 7, 133]) for (const o of offs) {
          const x = ex * CELL + nx * o + Math.abs(ny) * along, z = ey * CELL + ny * o + Math.abs(nx) * along, h = drawnY(x, z);
          if (h === null) continue;
          const [sx, sy, sz] = R3D.toScreen(x, h, z);
          if (sx < 4 || sy < 4 || sx > W - 4 || sy > H - 4 || sz > 1) continue;
          // (at the size ui.js draws and taps at, as its taps reach the 3D view)
          const w = R3D.s2w(sx, sy, __ps.cam, W, H);
          rc.setFromCamera(new T.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), R3D.camera);
          const d = __ray(rc.ray.origin.clone(), rc.ray.direction.clone());
          if (!d || d.what === 'bridge') continue;
          const onMap = d.x >= 0 && d.y >= 0 && d.x < WORLD && d.y < WORLD, cur = __ps.resolveTap(sx, sy).cur;
          n++; if (onMap) inN++; else outN++;
          worst = Math.max(worst, Math.hypot(w.x - d.x, w.y - d.y));
          if (onMap === !!w.off || (onMap ? cur === 'invalid' : cur !== 'invalid')) wrong.push([lbl, +o.toFixed(2), Math.round(d.x), Math.round(d.y), cur, !!w.off]);
        }
        return { lbl, n, inN, outN, worst, wrong };
      }, [ex, ey, nx, ny, lbl]));
    }
    const rw = rims.flatMap((r) => r.wrong);
    say(rims.every((r) => r.inN > 20 && r.outN > 20) && rw.length === 0 && Math.max(...rims.map((r) => r.worst)) < 0.6,
      `map edge: ${rims.map((r) => `${r.lbl} ${r.inN} in / ${r.outN} on the rim`).join(', ')}: every tap lands within ${Math.max(...rims.map((r) => r.worst)).toFixed(3)} px of where a ray meets the drawn triangles (the rim's included); inside gives an order, the rim none: ${rw.length} wrong ${JSON.stringify(rw.slice(0, 4))}`);
    // 12. the governor (r3d.js govern), fed made-up frames: a temporary slowdown on a 60 Hz screen and at a 30 fps cap, it
    // steps down and then all the way back up; a scene too heavy for the top tier at a 30 fps cap settles one tier down
    // without bouncing.
    const gv = await page.evaluate(() => {
      const secs = (tiers, frame, from, to) => { let t = 0, out = []; for (let i = 0; i < tiers.length; i++) { t += frame(i, tiers[i])[0]; if (t >= from * 1000 && t < to * 1000) out.push(tiers[i]); } return out; };
      // A: 60 Hz; 8 s at 20 fps (draw 40 ms), then 60 fps with room (draw 5 ms) for 90 s
      const fA = (i, l) => (i < 160 ? [50, 40] : [16.7, 5]);
      const A = R3D.govTest(fA, 160 + 60 * 90);
      // B: a 30 fps cap; 8 s at 20 fps, then frames on time with the draw at 8 ms for 120 s
      const fB = (i, l) => (i < 160 ? [50, 40] : [33.3, 8]);
      const B = R3D.govTest(fB, 160 + 30 * 120);
      // C: a 30 fps cap, a scene that runs at 22 fps at the top tier (scale 1) and on time at any tier below, for 5 minutes
      const fC = (i, l) => (l === 0 ? [45, 14] : [33.3, 8]);
      const C = R3D.govTest(fC, 30 * 300);
      const last = (r, f, s) => secs(r.tiers, f, s[0], s[1]);
      return {
        A: { max: Math.max(...A.tiers), end: A.tiers[A.tiers.length - 1], log: A.log },
        B: { max: Math.max(...B.tiers), end: B.tiers[B.tiers.length - 1], log: B.log },
        C: { changes: C.log.length, lateChanges: C.log.filter(([t]) => t > 180).length, end: C.tiers[C.tiers.length - 1], log: C.log, wait: C.wait },
      };
    });
    say(gv.A.max >= 1 && gv.A.end === 0, `governor, 60 Hz: a slowdown takes it to tier ${gv.A.max}, then it steps back to tier ${gv.A.end} ${JSON.stringify(gv.A.log)}`);
    say(gv.B.max >= 1 && gv.B.end === 0, `governor, 30 fps cap: a slowdown takes it to tier ${gv.B.max}, frames on time with headroom bring it back to tier ${gv.B.end} ${JSON.stringify(gv.B.log)}`);
    // (each try back up to the top tier is undone at the next window, and the next try waits three times as long)
    const tries = gv.C.log.filter(([, l]) => l === 0).map(([t]) => t), spaced = tries.slice(2).every((t, i) => t - tries[i + 1] >= 2.5 * (tries[i + 1] - tries[i]));
    say(gv.C.end === 1 && tries.length <= 4 && spaced && gv.C.log.every(([t, l], i) => l === 1 || (gv.C.log[i + 1] && gv.C.log[i + 1][0] - t <= 2.5)),
      `governor, 30 fps cap, too heavy for the top tier: settles at tier ${gv.C.end}; ${tries.length} tries back up in 5 minutes at ${tries.join(', ')} s, each undone within one window, each wait three times the last (next wait ${gv.C.wait} windows) ${JSON.stringify(gv.C.log)}`);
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
