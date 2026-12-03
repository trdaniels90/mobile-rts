// Motion smoothness (diagnostics, ?motion probe in ui.js): records where the camera and one unit end up on the screen each
// frame, in device pixels, for four scenes on a fixed map and seed, and prints how evenly they move.
//   pan    W A S D pan over still ground: start, stop, straight then diagonal (camera only)
//   unit   one tank drives and turns, the camera still
//   follow a group of 8 tanks drives screen-right while the camera pans with it (D held)
//   fight  the same while a 40-unit test fight runs on screen
// Clock: 'virtual' (default) hands the game perfectly even frames at HZ (so what is left is the game's own presentation:
// rounding, steps, interpolation); 'real' uses the browser's own frames (this machine's timing: software WebGL here).
// node tools/sim/motion.js <repo> [hz=60] [dpr=1] [clock=virtual|real] [scenes=pan,unit,follow,fight] [extra query] [out.json]
const { chromium } = require('playwright');
const [root, HZ = '60', DPR = '1', CLOCK = 'virtual', SCENES = 'pan,unit,follow,fight', QUERY = '', OUT = ''] = process.argv.slice(2);
const hz = +HZ, virtual = CLOCK === 'virtual';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: +DPR });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co/, (r) => r.abort());
  if (virtual) await p.addInitScript((hz) => {
    // The game's frames come only when the test pumps them, exactly 1000/hz ms apart.
    let q = [], t = 0;
    window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
    window.cancelAnimationFrame = () => {};
    window.__pump = (n, each) => { if (!t) t = performance.now(); for (let i = 0; i < n; i++) { t += 1000 / hz; if (each) each(i); const c = q; q = []; for (const f of c) f(t); } };
  }, hz);
  await p.goto('file://' + root + '/index.html?motion' + (QUERY ? '&' + QUERY : ''));
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  // Waits n frames: pumped (virtual) or real.
  const frames = (n, script) => p.evaluate(async ({ n, script, virtual }) => {
    const ev = script ? new Function('i', script) : null;
    if (virtual) { __pump(n, ev); return; }
    await new Promise((res) => { let i = 0; const f = () => { if (ev) ev(i); if (++i >= n) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  }, { n, script, virtual });
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  // Until the Loading card has gone and the battle runs.
  for (let i = 0; i < 80; i++) { const t0 = await p.evaluate(() => G.t); await frames(30); if ((await p.evaluate(() => G.t)) > t0 + 0.3) break; }
  const env = await p.evaluate(() => ({ map: G.mapId, ua: navigator.userAgent.replace(/.*(HeadlessChrome\/[\d.]+).*/, '$1'), dpr: devicePixelRatio, z: __ps.cam.z, W: innerWidth, H: innerHeight, gl: typeof GLR === 'object' && !!GLR.lit, hd: typeof HD === 'object' && HD.on, gpu: (() => { try { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; } catch (_) { return 'none'; } })() }));
  const res = { env: { ...env, hz: virtual ? hz : 'real', clock: CLOCK, query: QUERY }, scenes: {} };
  // Puts the camera's middle at world (x, y) and clears the probe.
  const setup = (fn) => p.evaluate(fn);
  const key = (k, down) => `window.dispatchEvent(new KeyboardEvent('${down ? 'keydown' : 'keyup'}', { key: '${k}' }))`;
  // A screen-right heading in the world: the view's x axis (VIEW.c, -VIEW.s).
  const center = `const c = document.getElementById('game'), cam = __ps.cam; const [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / cam.z / 2; cam.y = Y - c.clientHeight / cam.z / 2;`;
  const clearArea = `for (const e of G.entities) if (e.kind === 'unit' && Math.hypot(e.x - WORLD / 2, e.y - WORLD / 2) < CELL * 30) { e.alive = false; e.hp = 0; } sweepDead && sweepDead();`;
  const want = SCENES.split(',');
  const F = (s) => Math.round(s * hz);   // seconds to frames (real clock: about)
  if (want.includes('pan')) {
    await setup(new Function(center + `__motion.track(null); __motion.clear();`));
    await frames(F(0.5));
    await frames(F(1.5), `if (i === 0) ${key('d', 1)}`); await frames(F(0.5), `if (i === 0) ${key('d', 0)}`);
    await frames(F(1.5), `if (i === 0) { ${key('w', 1)}; ${key('d', 1)}; }`); await frames(F(0.5), `if (i === 0) { ${key('w', 0)}; ${key('d', 0)}; }`);
    res.scenes.pan = await p.evaluate(() => __motion.rows);
  }
  const tank = `const team = G.teams[G.me], tt = team.faction === 'soviets' ? 'htank' : 'mtank';`;
  if (want.includes('unit')) {
    await setup(new Function(center + clearArea + tank + `const u = addUnit(tt, team, WORLD / 2 - CELL * 4, WORLD / 2); u.face = 0; window.__u = u; __motion.track(u); __motion.clear();
      commandMove([u], WORLD / 2 + CELL * 3, WORLD / 2);`));
    await frames(F(3.5));
    await p.evaluate(() => commandMove([__u], __u.x, __u.y + CELL * 6)); await frames(F(3.5));   // a quarter turn, then on
    res.scenes.unit = await p.evaluate(() => __motion.rows);
  }
  const group = `const vx = VIEW.c, vy = -VIEW.s, gx = WORLD / 2 - vx * CELL * 6, gy = WORLD / 2 - vy * CELL * 6, us = [];
    for (let i = 0; i < 8; i++) { const u = addUnit(tt, team, gx + (i % 4) * 18 - 30, gy + Math.floor(i / 4) * 22); u.face = Math.atan2(vy, vx); us.push(u); }
    window.__g = us; __motion.track(us[1]); commandMove(us, gx + vx * CELL * 40, gy + vy * CELL * 40);`;
  for (const sc of ['follow', 'fight']) {
    if (!want.includes(sc)) continue;
    await setup(new Function(center + clearArea + tank + group + (sc === 'fight' ? `
      const foe = G.teams.find((t) => t.id !== G.me && hostile(t.id, G.me)), fc = { x: WORLD / 2 + vx * CELL * 6, y: WORLD / 2 + vy * CELL * 6 };
      const army = (t, sx) => { const out = [], k = ['mtank', 'mtank', 'arty', 'rifle', 'rifle', 'grenadier', 'rocket']; for (let i = 0; i < 20; i++) out.push(addUnit(k[i % 7], t, fc.x + sx * (70 + (i % 4) * 14), fc.y + 40 - 60 + Math.floor(i / 4) * 26)); return out; };
      const a = army(team, -1), b = army(foe, 1); commandAttackMove(a, fc.x + 160, fc.y); commandAttackMove(b, fc.x - 160, fc.y);` : '') + `__motion.clear();`));
    // The tanks' speed on the screen, then the camera pans at about that speed... it cannot: W A S D is a fixed 875 px/s.
    // So the camera pans (D) in bursts while the group crosses, the way a player keeps up with it.
    await frames(F(1));
    await frames(F(1.2), `if (i === 0) ${key('d', 1)}`); await frames(F(0.8), `if (i === 0) ${key('d', 0)}`);
    await frames(F(1.2), `if (i === 0) ${key('d', 1)}`); await frames(F(0.8), `if (i === 0) ${key('d', 0)}`);
    res.scenes[sc] = await p.evaluate(() => __motion.rows);
  }
  res.errs = errs;
  if (OUT) require('fs').writeFileSync(OUT, JSON.stringify(res));
  console.log(JSON.stringify(res.env));
  for (const [k, rows] of Object.entries(res.scenes)) console.log(k, rows.length, 'frames');
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
