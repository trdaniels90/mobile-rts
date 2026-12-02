// PC controls (mouse and keyboard, 2026-12-02), in the browser (Playwright):
// 1. Keyboard panning: two-second W A S D pans at zoom 2 and 4, straight and diagonal, at full speed and with the CPU slowed
//    6x (a busy battle's frame rate). Each must move the view PAN_SPEED.normal (875) screen pixels a second, within 15%.
// 2. Battlefield cursors: with the mouse over ground and over an enemy, with and without a unit selected, the cursor shown
//    (canvas style) and resolveTap's prediction agree, and the click then gives that very order.
// Ends PASS or FAIL. node tools/sim/pc-controls.js <repo>
const { chromium } = require('playwright');
const root = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(5000);
  let ok = true;
  const cdp = await p.context().newCDPSession(p);
  const pans = [];
  for (const rate of [1, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await p.waitForTimeout(1000);
    for (const z of [2, 4]) for (const dir of [['d'], ['w', 'a']]) {
      const r = await p.evaluate(async ({ z, dir }) => {
        const cam = __ps.cam, c = document.getElementById('game');
        cam.z = z; const [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const x0 = cam.x, y0 = cam.y, z0 = cam.z; let n = 0, run = true; const tick = () => { n++; if (run) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
        const t0 = performance.now();
        for (const k of dir) window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
        await new Promise((r) => setTimeout(r, 2000));
        for (const k of dir) window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
        const s = (performance.now() - t0) / 1000; run = false;
        return { zoom: z0, fps: Math.round(n / s), pxPerSec: Math.round(Math.hypot(cam.x - x0, cam.y - y0) * z0 / s) };
      }, { z, dir });
      const good = Math.abs(r.pxPerSec / 875 - 1) <= 0.15;
      ok = ok && good;
      pans.push({ cpu: rate + 'x', keys: dir.join('+'), ...r, good });
    }
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.table(pans);
  // Cursors and orders (the battle paused so nothing moves between the look and the click).
  const setup = await p.evaluate(() => {
    G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    const cy = buildingsOf(G.me).find((e) => e.type === 'cy'), cam = __ps.cam, c = document.getElementById('game');
    for (const u of unitsOf(G.me).concat(unitsOf(1))) u.alive = false;
    window.__t = { mine: addUnit('mtank', G.teams[G.me], cy.x + 60, cy.y + 110), foe: addUnit('mtank', G.teams[1], cy.x + 200, cy.y + 140) };
    cam.z = 3; const [X, Y] = toView(cy.x + 120, cy.y + 120); cam.x = X - c.clientWidth / 3 / 2; cam.y = Y - c.clientHeight / 3 / 2;
    G.paused = true; G.selection = [];
    return true;
  });
  await p.waitForTimeout(500);
  const spot = (what) => p.evaluate((what) => {
    const t = __t, r = document.getElementById('game').getBoundingClientRect();
    const [x, y] = what === 'foe' ? EditorHooks.w2s(t.foe.x, t.foe.y) : EditorHooks.w2s(t.mine.x + 70, t.mine.y - 60);
    return { x: x + r.left, y: y + r.top };
  }, what);
  const cases = [
    { name: 'nothing selected, ground', sel: false, at: 'ground', want: 'arrow', check: () => G.selection.length === 0 },
    { name: 'tank selected, ground', sel: true, at: 'ground', want: 'move', check: () => __t.mine.order && __t.mine.order.type === 'move' && !__t.mine.target },
    { name: 'tank selected, enemy tank', sel: true, at: 'foe', want: 'attack', check: () => __t.mine.target === __t.foe },
  ];
  const shown = {};
  for (const k of cases) {
    await p.evaluate((sel) => { __t.mine.order = null; __t.mine.target = null; G.selection = sel ? [__t.mine] : []; }, k.sel);
    const s = await spot(k.at);
    await p.mouse.move(s.x - 5, s.y - 5); await p.mouse.move(s.x, s.y);
    await p.waitForTimeout(300);
    const look = await p.evaluate((s) => { const r = document.getElementById('game').getBoundingClientRect(); return { pred: __ps.resolveTap(s.x - r.left, s.y - r.top, false, false).cur, css: document.getElementById('game').style.cursor }; }, s);
    await p.mouse.click(s.x, s.y);
    const did = await p.evaluate(`(${k.check.toString()})()`);
    const good = look.pred === k.want && !!look.css && did;
    shown[k.want] = look.css;
    ok = ok && good;
    console.log(`${good ? 'ok  ' : 'BAD '} ${k.name}: predicted ${look.pred} (want ${k.want}), cursor set ${!!look.css}, click gave that order ${did}`);
  }
  const distinct = new Set(Object.values(shown)).size === Object.keys(shown).length;
  console.log(`cursors differ by order: ${distinct}`); ok = ok && distinct;
  if (errs.length) { ok = false; console.log('page errors', errs.slice(0, 3)); }
  console.log(ok ? 'PASS' : 'FAIL');
  await b.close();
})();
