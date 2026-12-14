// The mouse scheme on a computer (ui.js, Options "Mouse"; review Round 2): node tools/sim/mouse-scheme.js <repo> [shots-prefix]
// With the real mouse (Playwright, 1400 x 800), the battle paused so orders are read as given.
// MODERN (the default for a new profile):
//  1 left click an own unit selects it; left click empty ground clears the selection and orders nothing
//  2 left drag box-selects; no order
//  3 right click the ground: the selection moves there (cursor 'move' beforehand)
//  4 right click a visible enemy: attack (cursor 'attack')
//  5 right click with nothing selected: nothing happens
//  6 right drag over enemies: Smart Area Attack, and no move order from the press or the release
//  7 right drag over empty ground: no order at all (no move, no attack)
//  8 contextual right clicks: Ore Truck on ore (harvest), Ore Truck on the Refinery (return), infantry on an APC (board),
//    a damaged tank on the Service Depot (repair), an Engineer on an enemy structure (capture)
//  9 a waiting Attack move (its key): left click gives it its spot; armed again, a right click calls it off and orders nothing
// 10 Esc clears the selection; Esc during a right drag calls it off
// 11 a right press that starts on the sidebar or the radar orders nothing, also when dragged onto the battlefield
// 12 a right drag let go outside the window (pointer capture): the box ends at the battlefield's edge, one order, no stuck drag
// 13 the window losing focus mid-drag: no order, no stuck drag
// 14 zoomed out and in (cam.z 1 and 3): a right click lands on the spot under the pointer
// LEGACY (Options, Mouse):
// 15 left click the ground moves, left click an enemy attacks, right click clears the selection: as before the change
// 16 both schemes gave the same order objects for the same click (move and attack compared)
// TOUCH: 17 a touch tap still selects and orders the one-finger way under the modern setting.
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const root = require('path').resolve(process.argv[2]), shots = process.argv[3] || '';
let ok = true;
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, hasTouch: false });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  const def = await p.evaluate(() => ({ stored: localStorage.getItem('rh-mouse'), label: document.getElementById('mouseBtn').textContent }));
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 180000, polling: 500 });
  check(def.stored === null && /modern/i.test(def.label), `a new profile: nothing stored, the Options button reads "${def.label}"`);
  const setup = (extra) => p.evaluate((extra) => {
    for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; e.hp = 0; }
    G.entities = G.entities.filter((e) => e.alive);
    G.fog[G.me].fill(1); G.selection = [];
    const cy = G.entities.find((e) => e.kind === 'bld' && e.team === G.me);
    let c = null;
    for (let r = 8; r < 40 && !c; r += 2) for (let a = 0; a < 24 && !c; a++) {
      const x = cy.x + Math.cos(a / 24 * 6.283) * r * CELL, y = cy.y + Math.sin(a / 24 * 6.283) * r * CELL; let clear = true;
      for (let j = -6; j <= 6 && clear; j++) for (let i = -8; i <= 8; i++) { const X = x + i * CELL, Y = y + j * CELL; if (!passableAt(X, Y) || G.ore[cellOfPos(X, Y)] > 0) { clear = false; break; } }
      if (clear) c = { x, y };
    }
    const mk = (type, team, n, dx, dy) => Array.from({ length: n }, (_, i) => { const u = addUnit(type, G.teams[team], c.x + dx + (i % 3) * 16, c.y + dy + Math.floor(i / 3) * 16); setGuard(u, u.x, u.y); return u; });
    const own = mk('mtank', G.me, 4, -110, -30).concat(mk('rocket', G.me, 2, -110, 20));
    const foe = mk('rifle', 1 - G.me, 5, 70, -30).concat(mk('htank', 1 - G.me, 2, 80, 30));
    for (const e of foe) e.order.hold = true;
    G.paused = true;
    const cam = __ps.cam, cv = document.getElementById('game'); cam.z = (extra && extra.z) || 2; const [X, Y] = toView(c.x, c.y); cam.x = X - cv.clientWidth / 2 / cam.z + 100 / cam.z; cam.y = Y - cv.clientHeight / 2 / cam.z; __ps.clampCam && __ps.clampCam();
    window.__c = c;
    return { own: own.map((u) => u.id), foe: foe.map((u) => u.id), c };
  }, extra || null);
  // Page pixels of a world point, or of an entity.
  const at = (x, y) => p.evaluate(([x, y]) => { const r = document.getElementById('game').getBoundingClientRect(), [sx, sy] = EditorHooks.w2s(x, y); return { x: r.left + sx, y: r.top + sy }; }, [x, y]);
  const atId = (id) => p.evaluate((id) => { const e = G.byId.get(id), r = document.getElementById('game').getBoundingClientRect(), [sx, sy] = EditorHooks.w2s(e.x, e.y); return { x: r.left + sx, y: r.top + sy, wx: e.x, wy: e.y }; }, id);
  const orders = (ids) => p.evaluate((ids) => ids.map((id) => { const u = G.byId.get(id); return { type: u.order.type, area: !!u.order.area, amove: !!u.order.amove, t: u.order.target ? u.order.target.id : null, x: u.order.x === undefined ? null : Math.round(u.order.x), y: u.order.y === undefined ? null : Math.round(u.order.y), dest: u.dest ? [Math.round(u.dest.x), Math.round(u.dest.y)] : null, hs: u.hs || null }; }), ids);
  const selIds = () => p.evaluate(() => G.selection.map((u) => u.id));
  const select = (ids) => p.evaluate((ids) => { G.selection = ids.map((id) => G.byId.get(id)); }, ids);
  const cursor = async (pt) => { await p.mouse.move(pt.x, pt.y); await p.waitForTimeout(450); return p.evaluate(() => __ps.cursorName()); };
  const click = async (pt, button = 'left') => { await p.mouse.move(pt.x, pt.y); await p.waitForTimeout(60); await p.mouse.down({ button }); await p.waitForTimeout(40); await p.mouse.up({ button }); await p.waitForTimeout(350); };
  const rdrag = async (a, z, opts = {}) => { await p.mouse.move(a.x, a.y); await p.mouse.down({ button: 'right' }); for (let i = 1; i <= 8; i++) { await p.mouse.move(a.x + (z.x - a.x) * i / 8, a.y + (z.y - a.y) * i / 8); await p.waitForTimeout(20); } await p.waitForTimeout(200); if (opts.mid) await opts.mid(); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(350); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  var foeBox = async (ids) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const id of ids) { const q = await atId(id); x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); } return { a: { x: x0 - 30, y: y0 - 30 }, z: { x: x1 + 30, y: y1 + 30 } }; };
  const gesture = () => p.evaluate(() => __ps.gestureType ? __ps.gestureType() : null);

  // 1
  let s = await setup();
  const o0 = await orders(s.own);
  await click(await atId(s.own[0]));
  let sel = await selIds();
  check(sel.length === 1 && sel[0] === s.own[0] && same(await orders(s.own), o0), `1 left click an own unit: selected ${JSON.stringify(sel)}, no order`);
  const ground = await at(s.c.x - 20, s.c.y + 90);
  await select(s.own); await click(ground);
  check((await selIds()).length === 0 && same(await orders(s.own), o0), '1 left click empty ground: selection cleared, no order');
  // 2
  { const ob = await foeBox(s.own); await p.mouse.move(ob.a.x, ob.a.y); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(ob.a.x + (ob.z.x - ob.a.x) * i / 6, ob.a.y + (ob.z.y - ob.a.y) * i / 6); await p.waitForTimeout(20); } await p.mouse.up(); await p.waitForTimeout(300); }
  sel = await selIds();
  check(sel.length >= 4 && same(await orders(s.own), o0), `2 left drag: ${sel.length} selected, no order`);
  // 3
  await select(s.own);
  const curMove = await cursor(ground);
  await click(ground, 'right');
  let o = await orders(s.own);
  const modernMove = o.map((x) => x.type);
  check(curMove === 'move' && o.every((x) => x.type === 'move') && (await selIds()).length === s.own.length, `3 right click the ground: cursor ${curMove}, orders ${JSON.stringify(modernMove)}, selection kept`);
  if (shots) await p.screenshot({ path: shots + '-move.png' });
  // 4
  const foePt = await atId(s.foe[5]);
  const curAtk = await cursor(foePt);
  await click(foePt, 'right');
  o = await orders(s.own);
  const modernAtk = o.map((x) => [x.type, x.t]);
  check(curAtk === 'attack' && o.every((x) => x.type === 'attack' && x.t === s.foe[5]), `4 right click an enemy: cursor ${curAtk}, ${o.filter((x) => x.type === 'attack').length}/${o.length} attack it`);
  if (shots) await p.screenshot({ path: shots + '-attack.png' });
  // 5
  s = await setup(); const o5 = await orders(s.own);
  await click(await at(s.c.x - 20, s.c.y + 90), 'right');
  check(same(await orders(s.own), o5) && (await selIds()).length === 0, '5 right click with nothing selected: nothing');
  // 6
  await select(s.own);
  let fb = await foeBox(s.foe);
  await rdrag(fb.a, fb.z);
  o = await orders(s.own);
  check(o.every((x) => x.area && s.foe.includes(x.t)) && !o.some((x) => x.type === 'move'), `6 right drag over enemies: ${o.filter((x) => x.area).length}/${o.length} on Smart Area Attack, no move order`);
  // 7
  s = await setup(); await select(s.own); const o7 = await orders(s.own);
  const e0 = await at(s.c.x - 60, s.c.y + 70), e1 = await at(s.c.x - 10, s.c.y + 120);
  await rdrag(e0, e1);
  check(same(await orders(s.own), o7), `7 right drag over empty ground: no order (${await p.evaluate(() => __ps.areaSaid)})`);
  // 8 contextual
  const cx = await p.evaluate(() => {
    const me = G.teams[G.me], c = window.__c, out = {};
    let oc = -1, best = 1e9; for (let k = 0; k < NCELLS; k++) if (G.ore[k] > 0) { const d = Math.hypot((cellX(k) + 0.5) * CELL - c.x, (cellY(k) + 0.5) * CELL - c.y); if (d < best) { best = d; oc = k; } }
    out.ore = { x: (cellX(oc) + 0.5) * CELL, y: (cellY(oc) + 0.5) * CELL };
    const cy = G.entities.find((e) => e.kind === 'bld' && e.team === G.me);
    const put = (t) => { for (let r = 3; r < 14; r++) for (let a = 0; a < 16; a++) { const bx = cy.cx + Math.round(Math.cos(a / 16 * 6.283) * r), by = cy.cy + Math.round(Math.sin(a / 16 * 6.283) * r); if (canPlace(me, t, bx, by)) { const b = addBuilding(t, me, bx, by); if (b) { b.buildT = 1; return b; } } } return null; };
    const ref = G.entities.find((e) => e.kind === 'bld' && e.team === G.me && e.type === 'refinery') || put('refinery');
    out.ref = ref ? ref.id : null;
    const hv = addUnit('harv', me, c.x - 40, c.y + 60); out.harv = hv.id;
    const apc = addUnit(UNIT_DEFS.apc ? 'apc' : 'btr', me, c.x + 10, c.y + 70); out.apc = apc.id; out.apcType = apc.type;
    const inf = addUnit('rifle', me, c.x - 10, c.y + 100); out.inf = inf.id;
    const tank = G.byId.get(G.selection.length ? G.selection[0].id : 0) || addUnit('mtank', me, c.x - 80, c.y + 80); tank.hp = tank.maxHp * 0.4; out.tank = tank.id;
    let depot = G.entities.find((e) => e.kind === 'bld' && e.team === G.me && e.def.depot) || put('depot'); out.depot = depot ? depot.id : null;
    const eng = addUnit(UNIT_DEFS.engineer ? 'engineer' : 'eng', me, c.x + 40, c.y - 60); out.eng = eng.id;
    const eb = G.entities.find((e) => e.kind === 'bld' && e.team !== G.me && e.alive); out.eb = eb.id;
    return out;
  });
  const look = async (pt) => p.evaluate(([x, y]) => { const cam = __ps.cam, cv = document.getElementById('game'); const [X, Y] = toView(x, y); cam.x = X - cv.clientWidth / 2 / cam.z + 100 / cam.z; cam.y = Y - cv.clientHeight / 2 / cam.z; }, [pt.x, pt.y]);
  await select([cx.harv]); await look(cx.ore);
  const hstate = () => p.evaluate((id) => { const u = G.byId.get(id); return JSON.stringify([u.order.type, u.hs, u.dest && [Math.round(u.dest.x), Math.round(u.dest.y)], u.field, u.oreAt, u.order.x, u.order.y]); }, cx.harv);
  const h0 = await hstate();
  const orePt = await at(cx.ore.x, cx.ore.y); const curH = await cursor(orePt); await click(orePt, 'right');
  let oh = (await orders([cx.harv]))[0]; const h1 = await hstate();
  check(curH === 'harvest' && h1 !== h0, `8 Ore Truck, right click ore: cursor ${curH}, sent (${h0} -> ${h1})`);
  if (cx.ref) { const r = await p.evaluate((id) => { const e = G.byId.get(id); return { x: e.x, y: e.y }; }, cx.ref); await look(r); await click(await at(r.x, r.y), 'right'); oh = (await orders([cx.harv]))[0]; check(oh.hs === 'return', `8 Ore Truck, right click the Refinery: ${oh.hs}`); }
  await look(s.c);
  await select([cx.inf]); await click(await atId(cx.apc), 'right');
  const ob = await p.evaluate((id) => { const u = G.byId.get(id); return { type: u.order.type, board: !!(u.boarding || u.order.board || u.order.carrier || u.order.type === 'board') }; }, cx.inf);
  check(ob.type !== 'guard' || ob.board, `8 infantry, right click the ${cx.apcType}: order ${ob.type}`);
  if (cx.depot) { const d = await p.evaluate((id) => { const e = G.byId.get(id); return { x: e.x, y: e.y }; }, cx.depot); await select([cx.tank]); await look(d); await click(await at(d.x, d.y), 'right'); const od = await p.evaluate((id) => { const u = G.byId.get(id); return u.order.type + (u.service || u.order.depot ? ' depot' : ''); }, cx.tank); check(/repair|depot|service/.test(od), `8 damaged tank, right click the Service Depot: ${od}`); } else console.log('    (no Service Depot in this start: skipped)');
  { const d = await p.evaluate((id) => { const e = G.byId.get(id); return { x: e.x, y: e.y }; }, cx.eb); await p.evaluate(() => { G.fog[G.me].fill(1); G.seen = G.fog[G.me]; }); await select([cx.eng]); await look(d); await p.waitForTimeout(300); await click(await at(d.x, d.y), 'right'); const oe = await p.evaluate((id) => { const u = G.byId.get(id); return u.order.type + ' ' + (u.order.target ? u.order.target.id : ''); }, cx.eng); check(/eng|capture|enter/.test(oe) && oe.endsWith(' ' + cx.eb), `8 Engineer, right click an enemy structure: ${oe}`); }
  // 9
  s = await setup(); await select(s.own);
  const g9 = await at(s.c.x - 20, s.c.y + 90);
  await p.mouse.move(g9.x, g9.y); await p.keyboard.press('q'); await p.waitForTimeout(300);
  const armed1 = await p.evaluate(() => __ps.cursorName());
  await click(g9);
  o = await orders(s.own);
  check(o.every((x) => x.amove), `9 Attack move armed (cursor ${armed1}), left click: ${o.filter((x) => x.amove).length}/${o.length} attack-moving`);
  s = await setup(); await select(s.own); const o9 = await orders(s.own);
  await p.keyboard.press('q'); await p.waitForTimeout(200); await click(await at(s.c.x - 20, s.c.y + 90), 'right');
  const cur9 = await cursor(await at(s.c.x - 20, s.c.y + 90));
  check(same(await orders(s.own), o9) && cur9 === 'move' && (await selIds()).length === s.own.length, `9 armed, then right click: called off, no order, selection kept (cursor back to ${cur9})`);
  // 10
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  check((await selIds()).length === 0, '10 Esc clears the selection');
  await select(s.own); fb = await foeBox(s.foe);
  await rdrag(fb.a, fb.z, { mid: () => p.keyboard.press('Escape') });
  check(same(await orders(s.own), o9), '10 Esc during a right drag: no order');
  // 11
  const side = await p.evaluate(() => { const r = document.getElementById('sidebar').getBoundingClientRect(), q = document.getElementById('radar').getBoundingClientRect(); return { sx: r.left + r.width / 2, sy: r.top + r.height * 0.7, rx: q.left + q.width / 2, ry: q.top + q.height / 2 }; });
  const camA = await p.evaluate(() => [__ps.cam.x, __ps.cam.y]);
  await click({ x: side.sx, y: side.sy }, 'right');
  await rdrag({ x: side.sx, y: side.sy }, fb.a);
  await p.evaluate(([x, y]) => { __ps.cam.x = x; __ps.cam.y = y; }, camA);
  await rdrag({ x: side.rx, y: side.ry }, fb.z);
  await p.evaluate(([x, y]) => { __ps.cam.x = x; __ps.cam.y = y; }, camA);
  check(same(await orders(s.own), o9), '11 right press on the sidebar and on the radar, also dragged onto the battlefield: no order');
  // 12
  await select(s.own); fb = await foeBox(s.foe);
  await p.mouse.move(fb.a.x, fb.a.y); await p.mouse.down({ button: 'right' }); for (let i = 1; i <= 8; i++) { await p.mouse.move(fb.a.x + (1500 - fb.a.x) * i / 8, fb.a.y + (900 - fb.a.y) * i / 8); await p.waitForTimeout(20); } await p.waitForTimeout(200); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(350);
  o = await orders(s.own);
  check(o.every((x) => x.area) && (await gesture()) === null, `12 right drag let go outside the window: ${o.filter((x) => x.area).length}/${o.length} ordered, no drag left over`);
  // 13
  s = await setup(); await select(s.own); const o13 = await orders(s.own); fb = await foeBox(s.foe);
  await p.mouse.move(fb.a.x, fb.a.y); await p.mouse.down({ button: 'right' }); await p.mouse.move(fb.z.x, fb.z.y, { steps: 6 }); await p.waitForTimeout(150);
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(100); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(300);
  check(same(await orders(s.own), o13) && (await gesture()) === null, '13 focus lost mid-drag: no order, no drag left over');
  // 14
  for (const z of [1, 3]) {
    s = await setup({ z }); await select(s.own);
    const want = { x: s.c.x - 20, y: s.c.y + 60 }; await click(await at(want.x, want.y), 'right');
    const got = await p.evaluate((ids) => { const us = ids.map((id) => G.byId.get(id)); const xs = us.map((u) => (u.order.x !== undefined ? u.order.x : u.dest ? u.dest.x : u.x)), ys = us.map((u) => (u.order.y !== undefined ? u.order.y : u.dest ? u.dest.y : u.y)); return { x: xs.reduce((a, b) => a + b) / xs.length, y: ys.reduce((a, b) => a + b) / ys.length, types: us.map((u) => u.order.type) }; }, s.own);
    const err = Math.hypot(got.x - want.x, got.y - want.y);
    check(got.types.every((t) => t === 'move') && err < 40, `14 zoom ${z}: the move lands ${err.toFixed(0)} px (world) from the spot under the pointer (the formation's middle)`);
  }
  // 15, 16 legacy
  await p.evaluate(() => { document.getElementById('mouseBtn').click(); });
  const lab = await p.evaluate(() => [localStorage.getItem('rh-mouse'), document.getElementById('mouseBtn').textContent]);
  s = await setup(); await select(s.own);
  const g15 = await at(s.c.x - 20, s.c.y + 90);
  const curL = await cursor(g15); await click(g15);
  o = await orders(s.own); const legacyMove = o.map((x) => x.type);
  const fp = await atId(s.foe[5]); await click(fp);
  o = await orders(s.own); const legacyAtk = o.map((x) => [x.type, x.t === s.foe[5] ? 'foe' : x.t]);
  await click(g15, 'right');
  check(lab[0] === 'legacy' && curL === 'move' && legacyMove.every((t) => t === 'move') && legacyAtk.every((x) => x[0] === 'attack' && x[1] === 'foe') && (await selIds()).length === 0, `15 legacy (${lab[1]}): left click moves and attacks, right click clears the selection`);
  check(same(legacyMove, modernMove) && legacyAtk.length === modernAtk.length && modernAtk.every((x) => x[0] === 'attack'), '16 both schemes gave the same orders for the same clicks');
  await p.evaluate(() => { document.getElementById('mouseBtn').click(); });
  // 17 touch under the modern setting
  s = await setup();
  const cdp = await ctx.newCDPSession(p);
  const touchTap = async (pt) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] }); await p.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(350); };
  await touchTap(await atId(s.own[0])); const tsel = await selIds();
  await touchTap(await at(s.c.x - 20, s.c.y + 90)); const to = (await orders([s.own[0]]))[0];
  check(tsel.length === 1 && to.type === 'move', `17 touch under the modern setting: tap selects (${tsel.length}), tap the ground moves (${to.type})`);
  check(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await b.close();
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
