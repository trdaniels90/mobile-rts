// Edge scrolling on computers, in the browser (Playwright), with the real mouse (page.mouse: real pointer events).
// node tools/sim/edge-scroll.js <repo>
// 1. Window 1280x720 (PC test build, the tabbed sidebar and the support powers tray): each of the four outer edges of the
//    game (left and bottom over the battlefield, top over the top strip, right beyond the sidebar) and the four corners pan
//    that way; the four sides at the same speed (within 15%), the corners on both axes.
// 2. Safe zones: the seam between the battlefield and the sidebar, the middle of the battlefield, a production card, a
//    tab, the radar and a support power leave the view still; a control at the outer edge pans only in the last 3 px.
// 3. It stops: the pointer back off the edge, out of the window, the window in the background, Options open, Edge
//    scroll off, a middle-mouse drag (which pans itself); the wheel still zooms.
// 4. Full screen (document.requestFullscreen): the four edges and a corner again.
// 5. Embedded (the game in a 1100x620 frame at 120,90 of a 1400x820 page): the frame's four edges pan, the pointer
//    leaving the frame for the page around it stops it.
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.resolve(process.argv[2] || '.');
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };

async function newCtx(b, opts) {
  const ctx = await b.newContext(opts || { viewport: { width: 1280, height: 720 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  return ctx;
}
// f: the page or the frame the game runs in.
async function startGame(f) {
  await f.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await f.evaluate(() => {
    __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    const s = document.getElementById('splash'); if (s) s.remove();
    G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    const team = G.teams[G.me]; team.credits = 30000;
    for (const t of ['power', 'power', 'barracks', 'refinery', 'factory', 'airfield', 'dome', 'tech']) {
      const at = aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1;
    }
    try { localStorage.setItem('rh-edge-scroll', '1'); } catch (_) {}
  });
  await f.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 90000 });
  await f.waitForTimeout(1200);
}
// The view on the middle of the map, whatever the window's size and zoom (clear of the map's edges, which hold the view).
const centre = (f) => f.evaluate(() => { const c = __ps.cam, v = document.getElementById('game'); const [X, Y] = toView(WORLD / 2, WORLD / 2); c.x = X - v.clientWidth / 2 / c.z; c.y = Y - v.clientHeight / 2 / c.z; return [c.x, c.y]; });
// The pan in 600 ms with the pointer at (x, y) (page coordinates; off = a point to come from, mid-battlefield).
async function panAt(page, f, x, y, off, ms = 600) {
  await page.mouse.move(off[0], off[1]); await page.waitForTimeout(120);
  const a = await centre(f);
  // The steady rate, from two readings of the camera and the game's clock after a short start (the browser's timing in
  // between does not count), as the distance over 600 ms; nothing moving reads 0.
  await page.mouse.move(x, y); await page.waitForTimeout(150);
  const read = () => f.evaluate(() => new Promise((res) => requestAnimationFrame((t) => res([__ps.cam.x, __ps.cam.y, t]))));   // (on a frame: after the game's step)
  const r0 = await read();
  await page.waitForTimeout(Math.max(100, ms - 150));
  const r1 = await read();
  const k = 600 / Math.max(1, r1[2] - r0[2]);
  return [(r1[0] - r0[0]) * k, (r1[1] - r0[1]) * k];
}
const sgn = (v) => (Math.abs(v) < 3 ? 0 : Math.sign(v));
const dirOk = (d, want) => sgn(d[0]) === want[0] && sgn(d[1]) === want[1];
const fmt = (d) => `(${d[0].toFixed(0)}, ${d[1].toFixed(0)})`;

// The four edges and corners of a game whose bounds on the page are r ({x0,y0,x1,y1}); m: how far in from the edge.
async function edges(page, f, r, label, m = 4) {
  const mx = (r.x0 + r.x1) / 2 - 150, my = (r.y0 + r.y1) / 2, off = [mx, my], spd = {};
  const cases = [
    ['left', [r.x0 + m, my], [-1, 0]], ['right', [r.x1 - 1 - Math.min(m, 2), my], [1, 0]],
    ['top', [mx, r.y0 + m], [0, -1]], ['bottom', [mx, r.y1 - 1 - m], [0, 1]],
    ['top-left', [r.x0 + 1, r.y0 + 1], [-1, -1]], ['top-right', [r.x1 - 2, r.y0 + 1], [1, -1]],
    ['bottom-left', [r.x0 + 1, r.y1 - 2], [-1, 1]], ['bottom-right', [r.x1 - 2, r.y1 - 2], [1, 1]],
  ];
  for (const [name, [x, y], want] of cases) {
    const d = await panAt(page, f, x, y, off);
    check(dirOk(d, want), `${label}: ${name} edge at (${x.toFixed(0)}, ${y.toFixed(0)}) pans ${fmt(d)}`);
    if (name.indexOf('-') < 0) spd[name] = Math.hypot(d[0], d[1]);
  }
  const v = Object.values(spd), lo = Math.min(...v), hi = Math.max(...v);
  check(lo > 0 && hi / lo < 1.15, `${label}: the four sides pan at the same speed (${Object.entries(spd).map(([k, s]) => k + ' ' + s.toFixed(0)).join(', ')})`);
}

(async () => {
  const b = await chromium.launch();
  // ============ 1-3. a browser window ============
  let ctx = await newCtx(b), p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto('file://' + root + '/index.html?pcproto=1'); await startGame(p);
  const W = 1280, H = 720, R = { x0: 0, y0: 0, x1: W, y1: H };
  const gr = await p.evaluate(() => __ps.gameRect());
  check(gr.x0 === 0 && gr.y0 === 0 && gr.x1 === W && gr.y1 === H, `the game's bounds are the window (${JSON.stringify(gr)})`);
  await edges(p, p, R, 'window');

  const L = await p.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    return { side: q('#sidebar'), card: q('#tabGrid .cameo'), tab: q('#tabBar button:not(.on)') || q('#tabBar button'), radar: q('#radar'), power: q('#powerRow .cameo'), auto: q('#autoBtn') };
  });
  const mid = [(L.side.l) / 2, H / 2];
  let d = await panAt(p, p, L.side.l - 5, H / 2, mid); check(dirOk(d, [0, 0]), `the seam: 5 px left of the sidebar stays still ${fmt(d)}`);
  d = await panAt(p, p, L.side.l + 5, H / 2, mid); check(dirOk(d, [0, 0]), `the seam: 5 px into the sidebar stays still ${fmt(d)}`);
  d = await panAt(p, p, mid[0], mid[1], [mid[0] + 40, mid[1]]); check(dirOk(d, [0, 0]), `the middle of the battlefield stays still ${fmt(d)}`);
  for (const k of ['card', 'tab', 'radar', 'power', 'auto']) {
    if (!L[k]) { check(false, `no ${k} found to hover`); continue; }
    d = await panAt(p, p, L[k].x, L[k].y, mid); check(dirOk(d, [0, 0]), `hovering the ${k} stays still ${fmt(d)}`);
  }
  // A control touching an outer edge: only the gutter pans. The radar's top and the AUTO button's foot, if they reach the edge zone.
  for (const [k, y, want] of [['radar', 6, -1], ['auto', H - 6, 1]]) {
    const el = L[k]; if (!el) continue;
    const on = await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('button, [role="button"], .cameo, #radar, [data-type]'), [el.x, y]);
    d = await panAt(p, p, el.x, y, mid);
    check(on ? dirOk(d, [0, 0]) : dirOk(d, [0, want]), `${k} at ${y}px: ${on ? 'a control, so still' : 'not a control, pans'} ${fmt(d)}`);
    d = await panAt(p, p, el.x, want < 0 ? 1 : H - 2, mid); check(dirOk(d, [0, want]), `${k}: the outer 3 px gutter pans ${fmt(d)}`);
  }
  // It stops as the pointer leaves the zone.
  await panAt(p, p, 4, H / 2, mid, 400); await p.mouse.move(60, H / 2); await p.waitForTimeout(80);
  let a = await p.evaluate(() => __ps.cam.x); await p.waitForTimeout(400); let c = await p.evaluate(() => __ps.cam.x);
  check(Math.abs(c - a) < 1, `back off the edge: the view stops at once (${(c - a).toFixed(1)})`);
  // Out of the window: the pointer crosses the window's edge.
  await panAt(p, p, 4, H / 2, mid, 300); await p.mouse.move(-30, H / 2); await p.waitForTimeout(80);
  a = await p.evaluate(() => __ps.cam.x); await p.waitForTimeout(400); c = await p.evaluate(() => __ps.cam.x);
  const outIn = await p.evaluate(() => __ps.edgePtr.in);
  check(Math.abs(c - a) < 1 && !outIn, `out of the window: it stops (${(c - a).toFixed(1)}, pointer in: ${outIn})`);
  // The window in the background.
  await panAt(p, p, 4, H / 2, mid, 300);
  const other = await ctx.newPage(); await other.bringToFront(); await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.waitForTimeout(80); a = await p.evaluate(() => __ps.cam.x); await p.waitForTimeout(400); c = await p.evaluate(() => __ps.cam.x);
  check(Math.abs(c - a) < 1, `the window in the background: it stops (${(c - a).toFixed(1)})`);
  await other.close(); await p.bringToFront(); await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  d = await panAt(p, p, 4, H / 2, mid); check(dirOk(d, [-1, 0]), `back in front: the left edge pans again ${fmt(d)}`);
  // Options open.
  await p.mouse.move(mid[0], mid[1]); await p.click('#menuBtn'); await p.waitForTimeout(200);
  const menuOpen = await p.evaluate(() => !document.getElementById('menu').hidden);
  await centre(p); a = await p.evaluate(() => [__ps.cam.x, __ps.cam.y]);
  for (const [x, y] of [[2, H / 2], [W - 2, H / 2], [W / 2, 2], [W / 2, H - 2], [2, 2]]) { await p.mouse.move(x, y); await p.waitForTimeout(250); }
  c = await p.evaluate(() => [__ps.cam.x, __ps.cam.y]);
  check(menuOpen && Math.abs(c[0] - a[0]) < 1 && Math.abs(c[1] - a[1]) < 1, `Options open (${menuOpen}): no edge pans`);
  await p.evaluate(() => { document.getElementById('menu').hidden = true; G.paused = false; });
  // Edge scroll off (the Options toggle).
  await p.evaluate(() => { document.getElementById('menu').hidden = false; });
  const was = await p.evaluate(() => __ps.edgeOn);
  await p.evaluate(() => { const bt = document.getElementById('edgeBtn'); bt.click(); document.getElementById('menu').hidden = true; G.paused = false; });
  const now = await p.evaluate(() => __ps.edgeOn);
  d = await panAt(p, p, 2, 2, mid); check(was && !now && dirOk(d, [0, 0]), `Edge scroll off: the corner stays still ${fmt(d)}`);
  await p.evaluate(() => document.getElementById('edgeBtn').click());
  check(await p.evaluate(() => __ps.edgeOn), 'Edge scroll back on');
  // Middle-mouse drag at the edge: the drag pans, the edge does not add to it.
  await p.mouse.move(400, 360); await centre(p); await p.mouse.down({ button: 'middle' });
  await p.mouse.move(4, 360, { steps: 6 }); a = await p.evaluate(() => __ps.cam.x); await p.waitForTimeout(400); c = await p.evaluate(() => __ps.cam.x);
  await p.mouse.up({ button: 'middle' });
  check(Math.abs(c - a) < 1, `middle-mouse drag held at the left edge: no edge pan while held (${(c - a).toFixed(1)})`);
  const dragged = await p.evaluate(() => __ps.cam.x - (toView(WORLD / 2, WORLD / 2)[0] - document.getElementById('game').clientWidth / 2 / __ps.cam.z));
  check(Math.abs(dragged) > 50, `middle-mouse drag still pans the view (${dragged.toFixed(0)})`);
  // Wheel zoom.
  await p.mouse.move(500, 360); const z0 = await p.evaluate(() => __ps.cam.z); await p.mouse.wheel(0, -300); await p.waitForTimeout(300);
  const z1 = await p.evaluate(() => __ps.cam.z); check(Math.abs(z1 - z0) > 0.01, `the wheel still zooms (${z0.toFixed(2)} → ${z1.toFixed(2)})`);
  await p.mouse.wheel(0, 300); await p.waitForTimeout(300);

  // ============ 4. full screen ============
  await p.mouse.click(500, 360); await p.evaluate(() => document.documentElement.requestFullscreen().catch(() => {}));
  await p.waitForTimeout(500);
  const fs1 = await p.evaluate(() => ({ fs: !!document.fullscreenElement, w: innerWidth, h: innerHeight, r: __ps.gameRect() }));
  check(fs1.fs, `full screen on (${fs1.w}x${fs1.h})`);
  await edges(p, p, fs1.r, 'full screen');
  await p.evaluate(() => document.exitFullscreen().catch(() => {}));
  for (const e of p.errs) check(false, 'page error: ' + e);
  await ctx.close();

  // ============ 5. embedded in a frame ============
  const host = path.join(os.tmpdir(), 'rh-edge-host.html');
  fs.writeFileSync(host, `<!doctype html><body style="margin:0;background:#334"><iframe id="g" src="file://${root}/index.html?pcproto=1" style="position:absolute;left:120px;top:90px;width:1100px;height:620px;border:0"></iframe></body>`);
  ctx = await newCtx(b, { viewport: { width: 1400, height: 820 } }); p = await ctx.newPage();
  await p.goto('file://' + host);
  const f = await (await p.$('#g')).contentFrame();
  await startGame(f);
  const fr = await f.evaluate(() => __ps.gameRect());
  check(fr.x0 === 0 && fr.y0 === 0 && fr.x1 === 1100 && fr.y1 === 620, `in a frame: the game's bounds are the frame (${JSON.stringify(fr)})`);
  await p.mouse.click(600, 400); await f.evaluate(() => window.dispatchEvent(new Event('focus')));
  const E = { x0: 120, y0: 90, x1: 1220, y1: 710 };
  await edges(p, f, E, 'frame');
  await panAt(p, f, E.x0 + 4, 400, [600, 400], 300); await p.mouse.move(60, 400); await p.waitForTimeout(80);
  a = await f.evaluate(() => __ps.cam.x); await p.waitForTimeout(400); c = await f.evaluate(() => __ps.cam.x);
  check(Math.abs(c - a) < 1, `out of the frame onto the page: it stops (${(c - a).toFixed(1)})`);
  await ctx.close();
  fs.unlinkSync(host);

  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
