// The tabbed sidebar on computers (PC test build), in the browser (Playwright), through the real mouse and buttons.
// node tools/sim/pc-sidebar.js <repo> [shots dir]
// 1. Layout (1400x800): radar, then REPAIR and SELL, then the four tabs (Build, Defense, Infantry, Vehicles), then the
//    active tab's cards in two columns, the support powers in a fixed row under them on every tab.
// 2. What each tab holds: Build the structure queue's structures, Defense the defence queue's and the walls, Infantry the
//    infantry queue's units, Vehicles the vehicle, helicopter, jet and naval units under a heading per producer.
// 3. Production through the tabs: a Power Plant from Build, a Gun Turret from Defense at the same time (two queues), two
//    Riflemen (count 2) and a tank; switching tabs back and forth never stops or resets a queue; cost, progress, count,
//    ON HOLD (no money: the card and its tab) shown.
// 4. A structure ready while another tab is open: its tab marked READY; back on Build the card says READY, a click starts
//    placing it, switching tabs keeps the placement, a click on the ground places it; a right-click on the battlefield
//    calls placing off (the structure stays ready).
// 5. Right-click on cards cancels: one of two Riflemen, the tank, the ready Gun Turret (refunds).
// 6. REPAIR and SELL keep working with the tabs (pc-buildings.js tests them in full): a mode survives a tab switch.
// 7. A short window (1280x600): every part on screen, at least two rows of cards in view, the arrows scroll the grid.
// 8. Online (the game server in this process, two guests): a guest's clicks on the Build and Defense tabs start both
//    queues in the server's battle, and switching tabs leaves them running there.
// 9. Touch screens (an emulated phone, with the test build and the release; on computers the release has it all since 2026.12.04.1): no tabs, the two columns as before.
// With a shots dir: screenshots of each tab and the short window. Needs npm install in server/ for part 8. Ends PASS or FAIL.
const { chromium, devices } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '';
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };

async function newCtx(b, opts) {
  const ctx = await b.newContext(opts || { viewport: { width: 1400, height: 800 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  return ctx;
}
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 90000, polling: 100 });
async function open(ctx, q, start = true) {
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  // (Not an error of the page's: on a page opened from a file Chromium logs the round 4 HUD's fetch of portraits/manifest.json, which
  // file:// cannot serve; ui.js catches it and the HUD shows the production pictures instead, as for any missing portrait.)
  p.on('console', (m) => { if ((m.type() === 'error' || /^\[sidebar\]/.test(m.text())) && !/favicon|net::|Fetch API cannot load file:.*portraits\/manifest\.json/.test(m.text())) p.errs.push(m.text().slice(0, 300)); });
  await p.goto('file://' + root + '/index.html' + q);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  if (start) {
    await p.evaluate(() => {
      __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
      const s = document.getElementById('splash'); if (s) s.remove();
      G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    });
    await loaded(p);
  }
  return p;
}
// A full base: power, Barracks, Refinery, War Factory, Helicopter Base, Airfield, Radar Dome, Tech Center (every tab
// filled, support powers on).
const base = (p) => p.evaluate(() => {
  const team = G.teams[G.me]; team.credits = 30000;
  for (const t of ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'helipad', 'airfield', 'dome', 'tech']) {
    const at = aiFindSpot(team, t); if (!at) continue;
    const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1;
  }
  for (const k of Object.keys(team.powers || {})) team.powers[k] = 0;
  G.paused = false;
});
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// Click a tab, and wait for the HUD to show its cards (it redraws every 0.1 s of play: about 1 s headless).
async function tab(p, t) {
  await p.click(`#tabBar [data-tab="${t}"]`);
  await p.waitForFunction((t) => __ps.tab === t && document.querySelector('#tabGrid').children.length > 0, t, { timeout: 10000 });
  await frames(p, 2);
}
const card = (p, type) => p.locator(`#tabGrid .cameo[data-type="${type}"]`);
// The HUD's next redraw.
const hud = (p) => p.evaluate(() => new Promise((r) => { const t0 = performance.now(); const f = () => (performance.now() - t0 > 1300 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
const qs = (p) => p.evaluate(() => {
  const t = G.teams[G.me], q = t.queues;
  return { s: q.structure && { type: q.structure.type, p: q.structure.progress, ready: !!q.structure.ready }, d: q.defense && { type: q.defense.type, p: q.defense.progress, ready: !!q.defense.ready },
    inf: (q.infantry || []).map((i) => i.type), veh: (q.vehicle || []).map((i) => i.type), place: G.place && (G.place.type || G.place.power || G.place.wall || 'other'), credits: t.credits };
});
const tabSt = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tabBar [data-tab]')].map((b) => [b.dataset.tab, (b.dataset.st || '') + (getComputedStyle(b.querySelector('b')).display !== 'none' ? '+READY' : '')])));
const cardSt = (p, type) => p.evaluate((type) => { const c = document.querySelector(`#tabGrid .cameo[data-type="${type}"]`); return c && { st: c.querySelector('.st').textContent, ct: c.querySelector('.ct').textContent, cost: c.querySelector('.cost').textContent, clock: !c.querySelector('.clock').hidden }; }, type);
const box = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, vis: getComputedStyle(e).display !== 'none' && !e.hidden && r.height > 0 }; }, sel);
async function shot(p, name, clip) { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, clip }); }

(async () => {
  const b = await chromium.launch();
  let ctx = await newCtx(b), p = await open(ctx, '?pcproto=1');
  await base(p); await p.waitForTimeout(1000); await loaded(p);
  await tab(p, 'build'); await hud(p);

  // ============ 1. layout ============
  const L = await p.evaluate(() => {
    const r = (id) => { const e = document.querySelector(id), b = e.getBoundingClientRect(); return { y0: b.top, y1: b.bottom, x0: b.left, x1: b.right, vis: !e.hidden && getComputedStyle(e).display !== 'none' && b.height > 0 }; };
    const cards = [...document.querySelectorAll('#tabGrid .cameo')].map((c) => Math.round(c.getBoundingClientRect().left));
    return { radar: r('.sb-radar'), fix: r('#fixBar'), tabs: r('#tabBar'), grid: r('#tabGrid'), pow: r('#powerRow'), stripL: r('#stripL'), stripR: r('#stripR'), cols: [...new Set(cards)].length, n: cards.length,
      powers: [...document.querySelectorAll('#powerRow .cameo')].map((c) => c.dataset.type), tabsN: document.querySelectorAll('#tabBar [data-tab]').length, labels: [...document.querySelectorAll('#tabBar small')].map((s) => s.textContent).join() };
  });
  check(L.radar.y1 <= L.fix.y0 && L.fix.vis && L.fix.y1 <= L.tabs.y0 && L.tabs.y1 <= L.grid.y0 && L.grid.y1 <= L.pow.y0 && L.pow.vis && !L.stripL.vis && !L.stripR.vis && L.tabsN === 4,
    `radar, then REPAIR/SELL, then the tabs (${L.labels}), the grid and the powers row under it; the old strips hidden`);
  check(L.cols === 2 && L.n >= 6, `the Build tab's ${L.n} cards in two columns (${L.cols})`);
  check(L.powers.length >= 1 && L.powers.every((t) => /^(pw|as):/.test(t)), `support powers in their own row (${L.powers.join()})`);
  for (const t of ['build', 'defense', 'infantry', 'vehicles']) { await tab(p, t); await shot(p, `tab-${t}`, { x: 1400 - 190, y: 0, width: 190, height: 800 }); }

  // ============ 2. contents ============
  const C = {};
  for (const t of ['build', 'defense', 'infantry', 'vehicles']) {
    await tab(p, t);
    C[t] = await p.evaluate(() => [...document.querySelectorAll('#tabGrid > *')].map((e) => (e.classList.contains('grp') ? 'hd:' + e.textContent : e.dataset.type)));
    C[t + 'Pow'] = await p.evaluate(() => [...document.querySelectorAll('#powerRow .cameo')].map((c) => c.dataset.type).join());
  }
  const cats = await p.evaluate((C) => ({
    build: C.build.every((k) => catOf(k) === 'structure'), defense: C.defense.every((k) => k.startsWith('wl:') || catOf(k) === 'defense') && C.defense.some((k) => k.startsWith('wl:')),
    inf: C.infantry.every((k) => UNIT_DEFS[k].cat === 'infantry'),
    veh: (() => { let prod = null; for (const k of C.vehicles) { if (k.startsWith('hd:')) { prod = Object.keys(BUILD_DEFS).find((b) => BUILD_DEFS[b].name === k.slice(3)); continue; } if (!prod || UNIT_DEFS[k].producer !== prod || UNIT_DEFS[k].cat === 'infantry') return false; } return true; })(),
    heads: C.vehicles.filter((k) => k.startsWith('hd:')).map((k) => k.slice(3)),
    all: (() => { const t = G.teams[G.me], l = __ps.stripTypes(t, 'L').filter((k) => !/^(pw|as):/.test(k)).sort().join(), r = __ps.stripTypes(t, 'R').sort().join(); return l === [...C.build, ...C.defense].sort().join() && r === [...C.infantry, ...C.vehicles.filter((k) => !k.startsWith('hd:'))].sort().join(); })(),
  }), C);
  check(cats.build && cats.defense && cats.inf && cats.veh && cats.all,
    `Build: structures (${C.build.length}); Defense: defences and walls (${C.defense.length}); Infantry (${C.infantry.length}); Vehicles under ${cats.heads.join(', ')}; together the same cards as the old strips`);
  check(C.buildPow === C.defensePow && C.defensePow === C.infantryPow && C.infantryPow === C.vehiclesPow && C.buildPow, `the powers row is the same on every tab (${C.buildPow})`);

  // ============ 3. production through the tabs ============
  await tab(p, 'build'); const c0 = await cardSt(p, 'power');
  await card(p, 'power').click(); await tab(p, 'defense'); await card(p, 'turret').click();
  await tab(p, 'infantry'); for (let i = 0; i < 5; i++) await card(p, 'rifle').click();
  await tab(p, 'vehicles'); for (let i = 0; i < 3; i++) await card(p, 'mtank').click(); await hud(p);
  let q = await qs(p);
  check(c0.cost === '$' + (await p.evaluate(() => BUILD_DEFS.power.cost)) && q.s && q.s.type === 'power' && q.d && q.d.type === 'turret' && q.inf.length >= 4 && q.inf.every((k) => k === 'rifle') && q.veh.length >= 2,
    `cards start production: Power Plant (${c0.cost}) and Gun Turret at once (Build and Defense queues), five Riflemen, three tanks (${JSON.stringify(q)})`);
  const prog = [q];
  for (const t of ['build', 'infantry', 'defense', 'vehicles', 'build', 'infantry']) { await tab(p, t); await p.waitForTimeout(300); prog.push(await qs(p)); }
  const rising = prog.every((x, i) => !i || (x.s.p >= prog[i - 1].s.p && x.d.p >= prog[i - 1].d.p && x.s.type === 'power' && x.d.type === 'turret')) && (prog.at(-1).s.p > prog[0].s.p || prog.at(-1).s.ready) && prog.at(-1).d.p > prog[0].d.p;
  const inf = await cardSt(p, 'rifle'), tsBusy = await tabSt(p);
  check(rising && prog.at(-1).inf.length >= 1 && !prog.at(-1).place,
    `six tab switches: both structure queues keep their item and keep going (${prog.map((x) => x.s.p.toFixed(2) + '/' + x.d.p.toFixed(2)).join(' ')})`);
  check(inf && +inf.ct >= 2 && +inf.ct === prog.at(-1).inf.length && inf.clock && /busy|ready/.test(tsBusy.build) && /busy|ready/.test(tsBusy.defense) && tsBusy.infantry === 'busy' && tsBusy.vehicles === 'busy',
    `the Rifleman card shows count ${inf && inf.ct} and progress; each tab shows its queue busy (${JSON.stringify(tsBusy)})`);
  // ON HOLD: no money
  const cr = await p.evaluate(() => { const t = G.teams[G.me], c = t.credits; t.credits = 0; t.shown = 0; return c; });
  await tab(p, 'vehicles'); await hud(p); await hud(p);
  const hold = await cardSt(p, 'mtank'), tsHold = await tabSt(p);
  await p.evaluate((c) => { G.teams[G.me].credits = c; }, cr);
  check(hold && hold.st === 'ON HOLD' && tsHold.vehicles === 'hold', `no money: the tank card says ON HOLD (${hold && hold.st}), its tab shows it on hold (${tsHold.vehicles})`);

  // ============ 4. ready in the background; placing ============
  await p.evaluate(() => { G.teams[G.me].queues.structure.progress = 0.995; G.teams[G.me].queues.defense.progress = 0.995; });
  await tab(p, 'infantry');
  await p.waitForFunction(() => G.teams[G.me].queues.structure.ready && G.teams[G.me].queues.defense.ready, null, { timeout: 20000 });
  await hud(p);
  const tsReady = await tabSt(p);
  if (shots) await shot(p, 'tab-ready', { x: 1400 - 190, y: 0, width: 190, height: 800 });
  check(tsReady.build === 'ready+READY' && tsReady.defense === 'ready+READY' && tsReady.infantry !== 'ready+READY', `on the Infantry tab: Build and Defense marked READY (${JSON.stringify(tsReady)})`);
  await tab(p, 'build'); await hud(p);
  const rc = await cardSt(p, 'power');
  await card(p, 'power').click(); await frames(p);
  const pl0 = (await qs(p)).place;
  await tab(p, 'vehicles'); await tab(p, 'defense'); const pl1 = (await qs(p)).place;
  // right-click on the battlefield: placing called off, the Power Plant stays ready
  const mid = await p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(), f = __ps.fieldRect(); return { x: r.left + (f.x0 + f.x1) / 2, y: r.top + (f.y0 + f.y1) / 2 }; });
  await p.mouse.move(mid.x, mid.y); await p.mouse.click(mid.x, mid.y, { button: 'right' }); await frames(p);
  const rq = await qs(p);
  check(rc.st === 'READY' && pl0 === 'power' && pl1 === 'power' && !rq.place && rq.s && rq.s.ready, `the card says READY; a click starts placing it; two tab switches keep placing (${pl1}); a right-click on the battlefield calls it off and it stays ready`);
  // place it on the ground
  await tab(p, 'build'); await card(p, 'power').click(); await frames(p);
  const spot = {}; await p.evaluate(() => {
    const team = G.teams[G.me], at = aiFindSpot(team, 'power'), d = BUILD_DEFS.power, x = (at.cx + d.w / 2) * CELL, y = (at.cy + d.h / 2) * CELL, cam = __ps.cam, f = __ps.fieldRect();
    const [sx, sy] = EditorHooks.w2s(x, y); cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z;   // (the camera works on the screen's terms: move it by the spot's offset from the middle)
    window.__pp = buildingsOf(G.me).filter((e) => e.type === 'power').length; window.__spot = [x, y];
  });
  await frames(p, 3);
  const spot2 = await p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(), [sx, sy] = EditorHooks.w2s(__spot[0], __spot[1]); return { x: r.left + sx, y: r.top + sy }; });
  spot.x = spot2.x; spot.y = spot2.y; await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 60000 });
  await p.mouse.move(spot.x - 5, spot.y); await p.mouse.move(spot.x, spot.y); await frames(p, 2);
  await p.mouse.click(spot.x, spot.y); await frames(p, 3);
  const placed = await p.evaluate(() => ({ n: buildingsOf(G.me).filter((e) => e.type === 'power').length - __pp, q: !!G.teams[G.me].queues.structure, place: !!G.place }));
  if (placed.n !== 1) console.log('  place debug', JSON.stringify(await p.evaluate(() => ({ place: G.place, cam: [__ps.cam.x, __ps.cam.y, __ps.cam.z] }))));
  check(placed.n === 1 && !placed.q && !placed.place, `a click on the ground places the Power Plant (${JSON.stringify(placed)})`);

  // ============ 5. right-click on cards ============
  // (no money while cancelling: the queues hold still, so the counts are exact, and any credits after are refunds)
  await tab(p, 'infantry'); await p.evaluate(() => { G.teams[G.me].credits = 0; });
  for (let i = 0; i < 3; i++) await card(p, 'rifle').click();
  await tab(p, 'vehicles'); await card(p, 'mtank').click(); await tab(p, 'infantry');
  const i0 = (await qs(p)).inf.length;
  await card(p, 'rifle').click({ button: 'right' }); await frames(p);
  const i1 = (await qs(p)).inf.length;
  await tab(p, 'vehicles'); for (let k = 0; k < 6 && (await qs(p)).veh.length; k++) { await card(p, 'mtank').click({ button: 'right' }); await frames(p); }
  await tab(p, 'defense'); await card(p, 'turret').click({ button: 'right' }); await frames(p);
  const after = await qs(p);
  check(i0 >= 3 && i1 === i0 - 1 && !after.veh.length && !after.d && after.credits > 0,
    `right-click cancels: a Rifleman (${i0} -> ${i1}), the tanks (${after.veh.length} left), the ready Gun Turret (${!after.d}); refunded ($0 -> $${Math.round(after.credits)})`);
  await p.evaluate(() => { const t = G.teams[G.me]; t.queues.infantry = []; t.credits = 20000; });

  // ============ 6. Repair and Sell with the tabs ============
  await p.click('#repairBtn'); await tab(p, 'build'); const m1 = await p.evaluate(() => __ps.fixMode);
  await p.click('#sellBtn'); await tab(p, 'vehicles'); const m2 = await p.evaluate(() => __ps.fixMode);
  await p.keyboard.press('Escape'); const m3 = await p.evaluate(() => __ps.fixMode);
  await p.click('#repairBtn'); await card(p, 'mtank').click(); const m4 = await p.evaluate(() => __ps.fixMode);
  await p.mouse.click(mid.x, mid.y, { button: 'right' }); const m5 = await p.evaluate(() => __ps.fixMode);
  check(m1 === 'repair' && m2 === 'sell' && m3 === null && m4 === 'repair' && m5 === null,
    `Repair and Sell stay on through a tab switch (${m1}, ${m2}); Esc (${m3}) and a right-click (${m5}) end them; building a unit leaves the mode alone (${m4})`);
  await p.evaluate(() => { const t = G.teams[G.me]; t.queues.vehicle = []; });
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 3).join(' | '));
  await ctx.close();

  // ============ 7. a short window ============
  // The 2.5 rows are the old sidebar's rule (this test's own, 2026-12-04): checked with ?hud=old, the HUD as it was (still every
  // computer's fallback). The PC HUD (version 2, round 4 on by default for computers since release candidate 2.10: a full-height
  // sidebar, a larger diamond radar and the interface scale, "PC HUD, version 2" in docs/NOTES.md) has no rule for rows in a short
  // window: there everything must be on screen and the grid must scroll; the rows in view are measured and reported.
  for (const [q7, old7] of [['?pcproto=1&hud=old', true], ['?pcproto=1', false]]) {
  ctx = await newCtx(b, { viewport: { width: 1280, height: 600 } }); p = await open(ctx, q7);
  await base(p); await p.waitForTimeout(1000); await loaded(p); await tab(p, 'vehicles'); await hud(p);
  const S = await p.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { y0: b.top, y1: b.bottom, h: b.height }; };
    const g = document.getElementById('tabGrid'), cam = g.querySelector('.cameo').getBoundingClientRect();
    return { radar: r('.sb-radar'), fix: r('#fixBar'), tabs: r('#tabBar'), grid: r('#tabGrid'), pow: r('#powerRow'), arrows: r('.sb-arrows'), side: r('#sidebar'), camH: cam.height, rows: g.clientHeight / (cam.height + 3), scroll: g.scrollHeight > g.clientHeight };
  });
  if (shots) await shot(p, 'short-window', { x: 1280 - 190, y: 0, width: 190, height: 600 });
  await p.click('.sb-arrows [data-scroll="L"][data-dir="1"]'); await p.waitForTimeout(500);
  const st1 = await p.evaluate(() => document.getElementById('tabGrid').scrollTop);
  const tag7 = old7 ? 'old HUD (?hud=old)' : 'PC HUD round 4 (default)';
  if (old7) check(S.arrows.y1 <= 600 && S.side.y1 <= 600 && S.fix.h > 0 && S.tabs.h > 0 && S.pow.h > 0 && S.rows >= 2.5 && S.radar.h < 150,
    `1280x600, ${tag7}: everything on screen (sidebar to ${Math.round(S.side.y1)}), a smaller radar (${Math.round(S.radar.h)} px), ${S.rows.toFixed(1)} rows of cards in view`);
  else check(S.arrows.y1 <= 600 && S.side.y1 <= 600 && S.fix.h > 0 && S.tabs.h > 0 && S.pow.h > 0 && S.rows >= 1 && S.scroll,
    `1280x600, ${tag7}: everything on screen (sidebar to ${Math.round(S.side.y1)}), radar ${Math.round(S.radar.h)} px, ${S.rows.toFixed(1)} rows of cards in view (measured; the rest by scrolling)`);
  check(!S.scroll || st1 > 0, `${tag7}: the down arrow scrolls the grid (${st1})`);
  if (p.errs.length) check(false, `${tag7} short window page errors: ` + p.errs.slice(0, 3).join(' | '));
  await ctx.close();
  }

  // ============ 8. online ============
  const PORT8 = process.env.TEST_PORT || '18475';   // (TEST_PORT: another free port when 18475 is taken)
  process.env.PORT = PORT8; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const join = async () => { const cx = await newCtx(b); return open(cx, '?pcproto=1&server=' + encodeURIComponent('ws://localhost:' + PORT8), false); };
  const A = await join(), B = await join();
  for (const P of [A, B]) await P.click('#onlineBtn');
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await B.click(`[data-on=joinroom][data-v="${code}"]`);
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.click('[data-on=start]');
  await A.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && !G.boot, null, { timeout: 60000 });
  await loaded(A); await A.waitForTimeout(3000);
  const me = await A.evaluate(() => G.me);
  // (The server gives the real start, 2026-12-13, "C&C-style start" in docs/NOTES.md: the side's Mobile Construction Yard is
  // deployed first, as its DEPLOY would, so the base below has a yard to stand by.)
  R().run(`(() => { const m = unitsOf(${me}).find((u) => u.type === 'mcv'); if (m) deployFob(m); })()`); await A.waitForTimeout(1500);
  R().run(`(() => { const team = G.teams[${me}]; team.credits = 20000; for (const k of ['power', 'barracks']) { const at = aiFindSpot(team, k); const e = addBuilding(k, team, at.cx, at.cy); e.buildT = 1; } })()`);
  await A.waitForTimeout(1500); await loaded(A);
  await tab(A, 'build'); await card(A, 'power').click(); await tab(A, 'defense');
  await A.waitForFunction(() => document.querySelector('#tabGrid .cameo:not([data-type^="wl:"])'), null, { timeout: 20000 });
  const dType = await A.evaluate(() => document.querySelector('#tabGrid .cameo:not([data-type^="wl:"])').dataset.type); await card(A, dType).click();
  let srv = null; for (let i = 0; i < 60; i++) { await A.waitForTimeout(100); srv = R().run(`(() => { const q = G.teams[${me}].queues; return JSON.stringify({ s: q.structure && q.structure.type, d: q.defense && q.defense.type, sp: q.structure && q.structure.progress, dp: q.defense && q.defense.progress }); })()`); if (JSON.parse(srv).s && JSON.parse(srv).d) break; }
  const s0 = JSON.parse(srv);
  for (const t of ['infantry', 'vehicles', 'build', 'defense']) await tab(A, t);
  await A.waitForTimeout(1000);
  const s1 = JSON.parse(R().run(`(() => { const q = G.teams[${me}].queues; return JSON.stringify({ s: q.structure && q.structure.type, d: q.defense && q.defense.type, sp: q.structure && q.structure.progress, dp: q.defense && q.defense.progress }); })()`));
  const aSt = await tabSt(A);
  check(s0.s === 'power' && s0.d === dType && s1.s === 'power' && s1.d === dType && s1.sp > s0.sp && s1.dp > s0.dp && /busy|ready/.test(aSt.build) && /busy|ready/.test(aSt.defense),
    `online: the guest's Build and Defense clicks start both queues in the server's battle (${JSON.stringify(s0)}); after four tab switches they still run there (${JSON.stringify(s1)}); the guest's tabs show them (${aSt.build}, ${aSt.defense})`);
  for (const P of [A, B]) if (P.errs.length) check(false, 'online page errors: ' + P.errs.slice(0, 2).join(' | '));

  // ============ 9. touch screens and production ============
  for (const [name, opts, q] of [['phone (test build)', { ...devices['iPhone 13 landscape'] }, '?pcproto=1'], ['phone (release)', { ...devices['iPhone 13 landscape'] }, '']]) {
    ctx = await newCtx(b, opts); p = await open(ctx, q);
    await base(p); await p.waitForTimeout(1000); await loaded(p); await hud(p);
    const t = await p.evaluate(() => ({ tabs: !document.getElementById('tabBar').hidden, grid: !document.getElementById('tabGrid').hidden, cls: document.body.classList.contains('pc-tabs'),
      L: document.querySelectorAll('#stripL .cameo').length, R: document.querySelectorAll('#stripR .cameo').length }));
    check(!t.tabs && !t.grid && !t.cls && t.L > 0 && t.R > 0, `${name}: no tabs, the two columns as before (${t.L} and ${t.R} cards)`);
    if (p.errs.length) check(false, `${name} page errors: ` + p.errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
