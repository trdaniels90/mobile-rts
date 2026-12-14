// Smart Area Attack's controls in the browser (Playwright): node tools/sim/area-attack-ui.js <repo> [shots-prefix] [query]
// With the real mouse on a computer layout (1400 x 800):
// 1. Right-drag over enemies with tanks and rocket soldiers selected: mid-drag the attack-area cursor shows; on release every
//    selected fighter has a Smart Area Attack order, on a target that was in the box.
// 2. A right-click that does not move is an ordinary order (a move: the modern mouse), never an area attack.
// 3. A right-drag over empty ground: no order changes ("No targets in that area" shown).
// 4. Esc during a drag calls it off: no order.
// 5. A drag ending over the sidebar: the box stops at the battlefield's edge, the order is still given and no sidebar
//    button is pressed (production unchanged).
// 6. A drag with nothing selected: no order; the selection stays empty.
// 7. The Options buttons: Battlefield effects cycles Standard -> High -> Low -> Standard (amLevel), Assignment lines on/off.
// 8. No page errors. With shots-prefix: screenshots at 2x (drag with the highlighted targets, the confirmation, the
//    "no targets" word, the assignment lines). query: e.g. ?gl=off for the 2D renderer.
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '', query = process.argv[4] || '';
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: shots ? 2 : 1 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + root + '/index.html' + query);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 180000, polling: 500 });   // (the HD pictures at 2x: the Loading card first)
  // A clear patch of ground near the player's base, seen; own army on one side, enemies on the other.
  const setup = () => p.evaluate(() => {
    for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; e.hp = 0; }
    G.entities = G.entities.filter((e) => e.alive);
    G.fog[G.me].fill(1);
    const cy = G.entities.find((e) => e.kind === 'bld' && e.team === G.me);
    let c = null;
    for (let r = 8; r < 40 && !c; r += 2) for (let a = 0; a < 24 && !c; a++) {
      const x = cy.x + Math.cos(a / 24 * 6.283) * r * CELL, y = cy.y + Math.sin(a / 24 * 6.283) * r * CELL; let clear = true;
      for (let j = -5; j <= 5 && clear; j++) for (let i = -7; i <= 7; i++) { const X = x + i * CELL, Y = y + j * CELL; if (!passableAt(X, Y)) { clear = false; break; } }
      if (clear) c = { x, y };
    }
    const mk = (type, team, n, dx, dy) => Array.from({ length: n }, (_, i) => { const u = addUnit(type, G.teams[team], c.x + dx + (i % 3) * 16, c.y + dy + Math.floor(i / 3) * 16); setGuard(u, u.x, u.y); return u; });
    const own = mk('mtank', G.me, 4, -110, -30).concat(mk('rocket', G.me, 4, -110, 20));
    const foe = mk('rifle', 1 - G.me, 5, 70, -30).concat(mk('htank', 1 - G.me, 2, 80, 30));
    for (const e of foe) e.order.hold = true;
    G.paused = true;   // (still: the orders are read as given)
    G.selection = own.slice();
    const cam = __ps.cam, cv = document.getElementById('game'); cam.z = 2; const [X, Y] = toView(c.x, c.y); cam.x = X - cv.clientWidth / 4 / 2 - 60; cam.y = Y - cv.clientHeight / 2 / 2;
    return { own: own.map((u) => u.id), foe: foe.map((u) => u.id), c };
  });
  // The enemies' box on the screen (page pixels), and a patch of empty ground well below it.
  const foeBox = (ids) => p.evaluate((ids) => { const r = document.getElementById('game').getBoundingClientRect(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const id of ids) { const e = G.byId.get(id), [x, y] = EditorHooks.w2s(e.x, e.y); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { a: { x: r.left + x0 - 30, y: r.top + y0 - 30 }, z: { x: r.left + x1 + 30, y: r.top + y1 + 30 }, e0: { x: r.left + x0 - 20, y: r.top + y1 + 110 }, e1: { x: r.left + x1 + 20, y: r.top + y1 + 200 } }; }, ids);
  const orders = (ids) => p.evaluate((ids) => ids.map((id) => { const u = G.byId.get(id); return { type: u.order.type, area: !!u.order.area, t: u.order.target ? u.order.target.id : null }; }), ids);
  async function drag(a, z, opts = {}) {
    await p.mouse.move(a.x, a.y); await p.mouse.down({ button: 'right' });
    for (let i = 1; i <= 8; i++) { await p.mouse.move(a.x + (z.x - a.x) * i / 8, a.y + (z.y - a.y) * i / 8); await p.waitForTimeout(20); }
    await p.waitForTimeout(150);
    const mid = await p.evaluate(() => __ps.cursorName());
    if (opts.dbg) console.log(await p.evaluate(() => JSON.stringify({ f: __ps.fieldRect(), side: document.getElementById('sidebar').getBoundingClientRect(), canvas: document.getElementById('game').getBoundingClientRect() })));
    if (opts.shot) await p.screenshot({ path: opts.shot });
    if (opts.esc) await p.keyboard.press('Escape');
    await p.mouse.up({ button: 'right' });
    return mid;
  }
  // 1
  let s = await setup();
  let fb = await foeBox(s.foe);
  const mid = await drag(fb.a, fb.z, { shot: shots && shots + '-drag.png' });
  await p.waitForTimeout(120);
  if (shots) await p.screenshot({ path: shots + '-confirm.png' });
  let o = await orders(s.own);
  check(mid === 'attackArea' && o.every((x) => x.area && s.foe.includes(x.t)), `1 right-drag: cursor ${mid}, ${o.filter((x) => x.area).length}/${o.length} on Smart Area Attack, targets ${JSON.stringify(o.map((x) => x.t))}`);
  if (shots) {
    await p.evaluate(() => document.getElementById('saaLinesBtn').click());
    await p.evaluate(() => { G.paused = false; for (let i = 0; i < 20; i++) update(1 / 30); G.paused = true; });
    await p.waitForTimeout(300); await p.screenshot({ path: shots + '-lines.png' });
    await p.evaluate(() => document.getElementById('saaLinesBtn').click());
  }
  // 2
  s = await setup();
  const at = (await foeBox(s.foe)).e0;
  await p.mouse.move(at.x, at.y); await p.mouse.down({ button: 'right' }); await p.mouse.move(at.x + 4, at.y + 3); await p.mouse.up({ button: 'right' });
  o = await orders(s.own);
  const sel = await p.evaluate(() => G.selection.length);
  // (the modern mouse, the default since Round 2: a right click orders a move and keeps the selection; mouse-scheme.js has the rest)
  check(sel === s.own.length && o.every((x) => !x.area && x.type === 'move'), `2 right-click without a drag: an ordinary move order, never an area attack (${o.map((x) => x.type).join(' ')}); selection kept (${sel})`);
  // 3
  s = await setup();
  fb = await foeBox(s.foe);
  await drag(fb.e0, fb.e1);
  await p.waitForTimeout(150);
  if (shots) await p.screenshot({ path: shots + '-empty.png' });
  o = await orders(s.own);
  const fx = await p.evaluate(() => __ps.areaSaid);
  check(o.every((x) => !x.area && x.type === 'guard') && fx === 'No targets in that area', `3 right-drag over empty ground: no order changed, "${fx}" shown`);
  // 4
  s = await setup();
  fb = await foeBox(s.foe);
  await drag(fb.a, fb.z, { esc: true });
  o = await orders(s.own);
  check(o.every((x) => !x.area && x.type === 'guard'), '4 Esc during the drag: called off, no order');
  // 5
  s = await setup();
  const prodBefore = await p.evaluate(() => JSON.stringify(Object.values(G.teams[G.me].queues).map((q) => q && q.type)));
  const side = await p.evaluate(() => { const r = document.getElementById('sidebar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 }; });
  const start = (await foeBox(s.foe)).a;
  await drag(start, { x: side.x, y: Math.min(side.y, start.y + 200) });
  o = await orders(s.own);
  const prodAfter = await p.evaluate(() => JSON.stringify(Object.values(G.teams[G.me].queues).map((q) => q && q.type)));
  check(o.some((x) => x.area) && prodBefore === prodAfter, `5 drag ending over the sidebar: order given (${o.filter((x) => x.area).length}), sidebar untouched (${prodBefore === prodAfter})`);
  // 6
  s = await setup();
  await p.evaluate(() => { G.selection = []; });
  fb = await foeBox(s.foe);
  await drag(fb.a, fb.z);
  o = await orders(s.own);
  check(o.every((x) => !x.area) && (await p.evaluate(() => G.selection.length)) === 0, '6 drag with nothing selected: no order');
  // 7
  const lv = await p.evaluate(() => { const r = [amLevel]; for (let i = 0; i < 3; i++) { document.getElementById('aftermathBtn').click(); r.push(amLevel); } const l0 = document.getElementById('saaLinesBtn').textContent; document.getElementById('saaLinesBtn').click(); const l1 = document.getElementById('saaLinesBtn').textContent; document.getElementById('saaLinesBtn').click(); return { r, l0, l1, label: document.getElementById('aftermathBtn').textContent }; });
  check(lv.r.join() === 'standard,high,low,standard' && /off/.test(lv.l0) && /on/.test(lv.l1), `7 Options: effects ${lv.r.join(' -> ')} ("${lv.label}"), lines "${lv.l0}" -> "${lv.l1}"`);
  check(!errs.length, `8 page errors: ${errs.length ? errs.slice(0, 3).join(' | ') : 'none'}`);
  await b.close();
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
