// PC controls (mouse and keyboard), in the browser (Playwright). node tools/sim/pc-controls.js <repo>
// 1. Keyboard panning (every build): two-second W A S D pans at zoom 2 and 4, straight and diagonal, at full speed and with
//    the CPU slowed 6x (a busy battle's frame rate): each moves PAN_SPEED.normal (875) screen pixels a second, within 15%.
//    A short tap (0.12 s) moves about its share, not a whole slow frame's worth.
// 2. Production cursors: over ground and an enemy, with and without a tank selected, the cursor shown (canvas style),
//    resolveTap's prediction and the order the click gives agree.
// 3. PC test build (?pcproto=1), all through the real mouse and buttons: move, attack, harvest (Ore Truck on ore), a
//    mixed selection over ore (move), ATTACK GROUND (button lit while it waits, then the click), an enemy wall (attack
//    ground), your own wall with nothing selected (select), UNLOAD AT (a loaded Transport, button, then the beach). Each:
//    the cursor's name = the prediction = the order given.
// 4. Edge scrolling (PC test build): at the field's left edge it pans left at ~875 px/s; by the sidebar only after its short
//    wait -> since the edge-scroll fix: by the sidebar's seam it stays still and beyond the sidebar at the window's right edge
//    it pans right (edge-scroll.js tests every edge); not in the middle, not over the sidebar, not with the menu open, not
//    with the window in the background.
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const root = process.argv[2];
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
async function open(b, q) {
  const p = await b.newPage({ viewport: { width: 1400, height: 800 } });
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto('file://' + root + '/index.html' + q);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(4000);
  await loaded(p);
  return p;
}
// The battle loaded: the Loading card (ui.js showLoading; full screen, it takes the pointer) gone and staying gone for 1.5 s. It shows
// whenever loading falls behind, which on a busy machine can be well after the start, so the checks below wait for it again.
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 60000, polling: 100 });
const centre = (p, wx, wy, z) => p.evaluate(({ wx, wy, z }) => { const cam = __ps.cam, c = document.getElementById('game'); cam.z = z; const [X, Y] = toView(wx, wy); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2; }, { wx, wy, z });
const scr = (p, wx, wy) => p.evaluate(({ wx, wy }) => { const r = document.getElementById('game').getBoundingClientRect(), [x, y] = EditorHooks.w2s(wx, wy); return { x: x + r.left, y: y + r.top }; }, { wx, wy });
// Hover, read the cursor and the prediction, click, then run `did` in the page.
async function order(p, at, did, mods) {
  await loaded(p);
  await p.mouse.move(at.x - 6, at.y - 6); await p.mouse.move(at.x, at.y); await p.waitForTimeout(250);
  const look = await p.evaluate((at) => { const r = document.getElementById('game').getBoundingClientRect(); return { pred: __ps.resolveTap(at.x - r.left, at.y - r.top, false, false).cur, shown: __ps.cursorName() }; }, at);
  // (the modern mouse, the default: an order is a right click; a command waiting for its spot, and a selection, a left click)
  const armed = await p.evaluate(() => __ps.aimArmed());
  await p.mouse.click(at.x, at.y, { button: !armed && ['move', 'attack', 'harvest', 'attackGround'].includes(look.shown) ? 'right' : 'left' }); await p.waitForTimeout(60);
  look.did = await p.evaluate(did);
  return look;
}
(async () => {
  const b = await chromium.launch();
  // ---- 1. panning
  let p = await open(b, '');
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
    const tap = await p.evaluate(async () => {   // a short tap moves 875 px/s for exactly as long as it was held, no more
      const cam = __ps.cam;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const x0 = cam.x, t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
      await new Promise((r) => setTimeout(r, 120));
      const held = performance.now() - t0;
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { px: Math.round((cam.x - x0) * cam.z), want: Math.round(875 * held / 1000), held: Math.round(held) };
    });
    check(Math.abs(tap.px - tap.want) <= Math.max(12, tap.want * 0.1), `short tap at CPU ${rate}x: held ${tap.held} ms, moved ${tap.px} px (875 px/s: ${tap.want})`);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.table(pans);
  // ---- 2. production cursors
  await p.evaluate(() => {
    G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    const cy = buildingsOf(G.me).find((e) => e.type === 'cy');
    for (const u of unitsOf(G.me).concat(unitsOf(1))) u.alive = false;
    window.__t = { cy, mine: addUnit('mtank', G.teams[G.me], cy.x + 60, cy.y + 110), foe: addUnit('mtank', G.teams[1], cy.x + 150, cy.y + 140) };   // (within the tank's 5 cells of sight: dynamic fog hides an enemy further off, and a click there is a move)
    for (let i = 0; i < 20; i++) update(1 / 30);   // (dynamic fog: the side's units look at what was just put down, as in play, before the pause)
    G.paused = true; G.selection = [];
  });
  let t = await p.evaluate(() => ({ x: __t.cy.x, y: __t.cy.y, mx: __t.mine.x, my: __t.mine.y, fx: __t.foe.x, fy: __t.foe.y }));
  await centre(p, t.cx = t.x + 120, t.y + 120, 3); await p.waitForTimeout(400);
  const ground = await scr(p, t.mx + 70, t.my - 60), foeAt = await scr(p, t.fx, t.fy);
  const prod = [
    ['nothing selected, ground', false, ground, 'arrow', () => G.selection.length === 0],
    ['tank, ground', true, ground, 'move', () => __t.mine.order && __t.mine.order.type === 'move' && !__t.mine.target],
    ['tank, enemy tank', true, foeAt, 'attack', () => __t.mine.target === __t.foe],
  ];
  for (const [name, sel, at, want, did] of prod) {
    await p.evaluate((sel) => { __t.mine.order = null; __t.mine.target = null; G.selection = sel ? [__t.mine] : []; }, sel);
    const r = await order(p, at, did);
    check(r.pred === want && r.shown === want && r.did, `production: ${name}: predicted ${r.pred}, shown ${r.shown}, order given ${r.did}`);
  }
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 2).join(' | '));
  await p.close();
  // ---- 3. the PC test build, through the real mouse and buttons
  p = await open(b, '?pcproto=1');
  t = await p.evaluate(() => {
    G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    const cy = buildingsOf(G.me).find((e) => e.type === 'cy'), me = G.teams[G.me];
    for (const u of unitsOf(G.me).concat(unitsOf(1))) u.alive = false;
    // ore within reach: the nearest seen ore cell to the yard
    let ore = -1, od = 1e9; for (let c = 0; c < NCELLS; c++) if (G.ore[c] > 0) { const p = cellCenter(c), d = Math.hypot(p.x - cy.x, p.y - cy.y); if (d < od && d > 120) { od = d; ore = c; } }
    const op = cellCenter(ore);
    const near = (x, y) => { let best = -1, bd = 1e9; for (let c = 0; c < NCELLS; c++) { const q = cellCenter(c), d = Math.hypot(q.x - x, q.y - y); if (d < bd && passableAt(q.x, q.y) && !G.ore[c] && !G.wall[c] && !G.block[c]) { bd = d; best = c; } } return cellCenter(best); };
    const a = near(op.x - 70, op.y - 30), w = near(op.x - 20, op.y + 80);
    const wc = cellOfPos(w.x, w.y); setWall(wc, WALLS.concrete.id, 1, WALLS.concrete.hp);
    const ow = near(op.x + 60, op.y + 80), owc = cellOfPos(ow.x, ow.y); setWall(owc, WALLS.concrete.id, G.me, WALLS.concrete.hp);
    window.__t = {
      op, wall: cellCenter(wc), own: cellCenter(owc),
      tank: addUnit('mtank', me, a.x, a.y), truck: addUnit('harv', me, a.x + 20, a.y + 10), foe: addUnit('mtank', G.teams[1], op.x + 30, op.y - 50),   // (in the tank's sight, as above)
    };
    for (let i = 0; i < 20; i++) update(1 / 30);   // (dynamic fog: the side's units look at what was just put down, as in play, before the pause)
    G.paused = true; G.selection = [];
    return { ox: op.x, oy: op.y };
  });
  await centre(p, t.ox, t.oy, 3); await p.waitForTimeout(600);
  const at = async (what) => { const w = await p.evaluate((what) => { const t = __t; return what === 'ore' ? t.op : what === 'foe' ? { x: t.foe.x, y: t.foe.y } : what === 'wall' ? t.wall : what === 'own' ? t.own : { x: t.tank.x + 40, y: t.tank.y - 60 }; }, what); return scr(p, w.x, w.y); };
  const reset = (sel) => p.evaluate((sel) => { for (const u of [__t.tank, __t.truck]) { u.order = null; u.target = null; u.hs = 'manual'; u.hcell = -1; } G.selection = sel.map((k) => __t[k]); }, sel);
  const cases = [
    ['tank over ground', ['tank'], 'ground', 'move', () => __t.tank.order && __t.tank.order.type === 'move' && !__t.tank.target],
    ['tank over enemy tank', ['tank'], 'foe', 'attack', () => __t.tank.target === __t.foe],
    ['Ore Truck over ore', ['truck'], 'ore', 'harvest', () => __t.truck.hs === 'seek' && __t.truck.hcell === cellOfPos(__t.op.x, __t.op.y)],
    ['tank + Ore Truck over ore', ['tank', 'truck'], 'ore', 'move', () => __t.tank.order && __t.tank.order.type === 'move' && __t.truck.hs === 'seek'],
    ['tank over enemy wall', ['tank'], 'wall', 'attackGround', () => !!(__t.tank.target && __t.tank.target.wall >= 0)],
    ['own wall, nothing selected', [], 'own', 'arrow', () => G.selection.length === 0],
  ];
  for (const [name, sel, where, want, did] of cases) {
    await reset(sel);
    const r = await order(p, await at(where), did);
    check(r.pred === want && r.shown === want && r.did, `test build: ${name}: predicted ${r.pred}, shown ${r.shown} (want ${want}), order given ${r.did}`);
  }
  // ATTACK GROUND through its button: lit while it waits, then the click
  await reset(['tank']); await p.waitForTimeout(400);
  await loaded(p); await p.click(':is(#selBtns, .cs-cmds, .cs-right) [data-act="span"] >> visible=true'); await p.waitForTimeout(400);
  const lit = await p.evaluate(() => { const b = [...document.querySelectorAll(':is(#selBtns, .cs-cmds, .cs-right) [data-act="span"]')].find((x) => x.offsetParent); return !!b && b.getAttribute('aria-pressed') === 'true' && (b.closest('#selBtns') ? b.classList.contains('cmd-ico-attackGround') : !!b.querySelector('svg')); });
  let r = await order(p, await at('ground'), () => !!(__t.tank.target && __t.tank.target.kind === 'spot'));
  check(lit && r.pred === 'attackGround' && r.shown === 'attackGround' && r.did, `test build: ATTACK GROUND button (lit with its icon ${lit}), then ground: shown ${r.shown}, order given ${r.did}`);
  // UNLOAD AT: a loaded Transport on the water by a beach, its button, then the beach
  const sea = await p.evaluate(() => {
    const cy = buildingsOf(G.me).find((e) => e.type === 'cy');
    let best = -1, bd = 1e9;
    for (let c = 0; c < NCELLS; c++) {
      if (G.terr[c] !== 4) continue;
      const x = cellX(c), y = cellY(c); let land = -1;
      for (const [dx, dy] of DIRS8) { const k = idx(x + dx * 2, y + dy * 2); if (inMap(x + dx * 2, y + dy * 2) && G.terr[k] !== 4 && passableAt(...Object.values(cellCenter(k)))) land = k; }
      let deep = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inMap(x + i, y + j) && G.terr[idx(x + i, y + j)] === 4) deep++;
      const q = cellCenter(c), d = Math.hypot(q.x - cy.x, q.y - cy.y);
      if (land >= 0 && deep >= 14 && d < bd) { bd = d; best = c; __t.beach = cellCenter(land); }
    }
    if (best < 0) return null;
    const q = cellCenter(best), lst = addUnit('lst', G.teams[G.me], q.x, q.y); setGuard(lst, q.x, q.y);
    lst.cargo = [0, 1, 2].map(() => ({ type: 'rifle', hp: 50, rank: 0, kills: 0, kw: 0, born: 0 }));
    __t.lst = lst; G.selection = [lst];
    return { x: q.x, y: q.y };
  });
  if (!sea) check(false, 'no water by a beach found for UNLOAD AT');
  else {
    await centre(p, sea.x, sea.y, 3); await p.waitForTimeout(800);
    await loaded(p); await p.click(':is(#selBtns, .cs-cmds, .cs-right) [data-act="dropat"] >> visible=true'); await p.waitForTimeout(400);
    const lit2 = await p.evaluate(() => { const b = [...document.querySelectorAll(':is(#selBtns, .cs-cmds, .cs-right) [data-act="dropat"]')].find((x) => x.offsetParent); return !!b && b.getAttribute('aria-pressed') === 'true' && (b.closest('#selBtns') ? b.classList.contains('cmd-ico-unload') : !!b.querySelector('svg')); });
    const beach = await p.evaluate(() => __t.beach);
    r = await order(p, await scr(p, beach.x, beach.y), () => __t.lst.order && __t.lst.order.type === 'move' && !!__t.lst.order.drop);
    check(lit2 && r.pred === 'unload' && r.shown === 'unload' && r.did, `test build: UNLOAD AT button (lit with its icon ${lit2}), then the beach: shown ${r.shown}, order given ${r.did}`);
  }
  // ---- 4. edge scrolling
  await p.evaluate(() => { G.paused = false; G.selection = []; });
  const mid = await p.evaluate(() => WORLD / 2); await centre(p, mid, mid, 3);   // (the map's middle: no map edge in the way)
  const edge = async (x, y, setup) => {
    await p.mouse.move(x + 30, y); await p.mouse.move(x, y);
    if (setup) await p.evaluate(setup);
    const r = await p.evaluate(async () => {   // between two frames' own timestamps (the view moves once a frame)
      const cam = __ps.cam, frame = () => new Promise((r) => requestAnimationFrame(r));
      await frame(); const t0 = await frame(), x0 = cam.x, y0 = cam.y;
      await new Promise((r) => setTimeout(r, 1000));
      const t1 = await frame();
      return { dx: Math.round((cam.x - x0) * cam.z), dy: Math.round((cam.y - y0) * cam.z), s: (t1 - t0) / 1000 };
    });
    await p.evaluate(() => { document.getElementById('menu').hidden = true; window.dispatchEvent(new Event('focus')); });
    await p.mouse.move(700, 400); await p.waitForTimeout(150); await centre(p, mid, mid, 3);
    return r;
  };
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  const field = await p.evaluate(() => { const g = document.getElementById('game').getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect(), tp = document.getElementById('topstrip').getBoundingClientRect(); return { left: g.left, right: s.left, top: tp.bottom, bottom: g.bottom, mid: (tp.bottom + g.bottom) / 2 }; });
  let e = await edge(field.left + 2, field.mid);
  check(e.dx < 0 && Math.abs(-e.dx / e.s / 875 - 1) < 0.2 && Math.abs(e.dy) < 5, `edge: left edge pans left at ${Math.round(-e.dx / e.s)} px/s`);
  e = await edge(field.right - 3, field.mid);
  check(!e.dx && !e.dy, `edge: by the sidebar's seam: still (${e.dx}, ${e.dy})`);
  e = await edge(await p.evaluate(() => innerWidth - 2), field.mid);
  check(e.dx > 0 && Math.abs(e.dx / e.s / 875 - 1) < 0.2 && Math.abs(e.dy) < 5, `edge: the window's right edge, beyond the sidebar, pans right at ${Math.round(e.dx / e.s)} px/s`);
  e = await edge(700, field.mid);
  check(!e.dx && !e.dy, `edge: middle of the field: still (${e.dx}, ${e.dy})`);
  e = await edge(field.right + 30, field.mid);
  check(!e.dx && !e.dy, `edge: over the sidebar: still (${e.dx}, ${e.dy})`);
  e = await edge(field.left + 2, field.mid, () => { document.getElementById('menu').hidden = false; });
  check(!e.dx && !e.dy, `edge: menu open: still (${e.dx}, ${e.dy})`);
  e = await edge(field.left + 2, field.mid, () => window.dispatchEvent(new Event('blur')));
  check(!e.dx && !e.dy, `edge: window in the background: still (${e.dx}, ${e.dy})`);
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 2).join(' | '));
  console.log(ok ? 'PASS' : 'FAIL');
  if (!ok) process.exitCode = 1;   // (the runner reads the exit code: a FAIL here used to count as a pass)
  await b.close();
})();
