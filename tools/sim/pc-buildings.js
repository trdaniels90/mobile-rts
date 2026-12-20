// Building controls on computers (PC test build), in the browser (Playwright), through the real mouse, keys and buttons.
// node tools/sim/pc-buildings.js <repo> [shots dir]
// 1. The structure panel: a structure selected, its panel stands just above it (no REPAIR or SELL in it; RALLY and
//    PRIMARY where they apply), follows it through a pan (held D) and a zoom (wheel), goes below it at the battlefield's
//    top edge, stays on the battlefield at the left edge and clear of the sidebar at the right, is hidden off the
//    battlefield and back when it returns, goes with Esc and when the structure is destroyed. Its buttons (PRIMARY, RALLY,
//    the close button) reach no battlefield click. A units' panel stays where it was.
// 1b. On the PC HUD (default): the command strip's PRIMARY and RALLY reach no battlefield click (a tank under each button is
//    neither selected nor ordered; no rally point set there); RALLY then waits for the next click, which sets the rally point.
// 2. Repair mode (REPAIR under the radar) during a fight: the wrench cursor over damaged structures of yours, three
//    repaired in a row without leaving the mode, the no cursor (and nothing done) over a whole one, an enemy's and bare
//    ground; repairs cost and heal. Called off by Esc, a right-click and the button again; ATTACK GROUND (F) and Attack
//    move (Q) end it, and it ends a waiting attack ground.
// 3. Sell mode (SELL) in a crowded base: the sell cursor, the structure under the pointer shown with its price, the first
//    click only picks it, a quick double click never sells, the second click sells it (and nothing round it) and ends the
//    mode; a pick lapses after 2.5 s; the Construction Yard, an enemy's structure and ground refused; Esc cancels.
// 4. Online (the game server in this process, two guests): Repair and Sell from a guest reach the server's battle; a
//    refused target sends nothing.
// 5. Touch screens (an emulated phone, with the test build and the release; on computers the release has it all since 2026.12.04.1): no REPAIR or SELL by the radar, the panel
//    keeps REPAIR and SELL and stays in its old place.
// With a shots dir: screenshots of the panel and the two modes (the mouse cursor drawn in). Needs npm install in server/
// for part 4. Ends PASS or FAIL.
const { chromium, devices } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '';
let ok = true;
let tagNow = '';
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${tagNow}${msg}`); };

async function newCtx(b, opts) {
  const ctx = await b.newContext(opts || { viewport: { width: 1400, height: 800 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  return ctx;
}
// The battle loaded: the Loading card gone and staying gone for 1.5 s.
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
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|net::|Fetch API cannot load file:.*portraits\/manifest\.json/.test(m.text())) p.errs.push(m.text().slice(0, 300)); });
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
// A base round the Construction Yard: two Power Plants, two Barracks, a Refinery, a War Factory, a turret, and an enemy
// Power Plant among them. window.__b: the structures by name.
const base = (p) => p.evaluate(() => {
  const team = G.teams[G.me], foe = G.teams.find((t) => t.id !== G.me); team.credits = 20000;
  const B = window.__b = { cy: buildingsOf(G.me).find((e) => e.type === 'cy') };
  for (const [n, t] of [['pp1', 'power'], ['bar1', 'barracks'], ['ref', 'refinery'], ['fac', 'factory'], ['pp2', 'power'], ['bar2', 'barracks'], ['tur', 'turret'], ['foe', 'power']]) {
    const at = aiFindSpot(team, t); if (!at) continue;
    const e = addBuilding(t, n === 'foe' ? foe : team, at.cx, at.cy); if (e) { e.buildT = 1; B[n] = e; }
  }
  G.paused = false;
  return Object.keys(B);
});
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// Put the camera so that a structure's screen box (then wait out any Loading card the new view brings up) has its `side` at `at` screen pixels from the battlefield's edge.
const look = (p, n, z, side, at) => p.evaluate(({ n, z, side, at }) => {
  const e = __b[n], cam = __ps.cam, c = document.getElementById('game'); cam.z = z;
  const f = __ps.fieldRect(), [x0, y0, x1, y1] = __ps.bldBox(e);
  cam.x = (x0 + x1) / 2 - (f.x0 + f.x1) / 2 / z; cam.y = (y0 + y1) / 2 - (f.y0 + f.y1) / 2 / z;   // (middle of the field)
  if (side === 'top') cam.y = y0 - (f.y0 + at) / z;
  if (side === 'bottom') cam.y = y1 - (f.y1 - at) / z;
  if (side === 'left') cam.x = x0 - (f.x0 + at) / z;
  if (side === 'right') cam.x = x1 - (f.x1 - at) / z;
  if (side === 'gone') cam.x = x1 + 80 / z;   // (the structure 80 px off the left of the screen)
}, { n, z, side, at }).then(() => p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 60000, polling: 50 }));
// The structure's screen box, the panel's box, the battlefield and the sidebar (client pixels).
const geo = (p, n) => p.evaluate((n) => {
  const e = __b[n], r = document.getElementById('game').getBoundingClientRect(), cam = __ps.cam, [a0, b0, a1, b1] = __ps.bldBox(e), f = __ps.fieldRect();
  const sb = document.getElementById('selbar'), s = sb.getBoundingClientRect(), side = document.getElementById('sidebar').getBoundingClientRect();
  return {
    b: { x0: r.left + (a0 - cam.x) * cam.z, y0: r.top + (b0 - cam.y) * cam.z, x1: r.left + (a1 - cam.x) * cam.z, y1: r.top + (b1 - cam.y) * cam.z },
    s: { x0: s.left, y0: s.top, x1: s.right, y1: s.bottom }, shown: !sb.hidden && sb.style.visibility !== 'hidden', anchored: sb.classList.contains('anchored'),
    f: { x0: r.left + f.x0, y0: r.top + f.y0, x1: r.left + f.x1, y1: r.top + f.y1 }, sideL: side.left,
    btns: [...document.querySelectorAll('#selBtns button')].map((x) => x.dataset.act),
  };
}, n);
// A point on a structure that no other structure's outline covers (clicks there can only mean that structure).
const scrOf = (p, n) => p.evaluate((n) => {
  const e = __b[n], r = document.getElementById('game').getBoundingClientRect(), cam = __ps.cam, [a0, b0, a1, b1] = __ps.bldBox(e);
  const others = G.entities.filter((o) => o.alive && o.kind === 'bld' && o !== e).map((o) => __ps.bldBox(o));
  for (const fy of [0.7, 0.55, 0.85, 0.4, 0.95, 0.25]) for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const X = a0 + (a1 - a0) * fx, Y = b0 + (b1 - b0) * fy;
    if (others.some(([c0, d0, c1, d1]) => X >= c0 - 7 && X <= c1 + 7 && Y >= d0 - 7 && Y <= d1 + 7)) continue;
    return { x: r.left + (X - cam.x) * cam.z, y: r.top + (Y - cam.y) * cam.z };
  }
  return { x: r.left + ((a0 + a1) / 2 - cam.x) * cam.z, y: r.top + ((b0 + b1) / 2 - cam.y) * cam.z };
}, n);
// Bare ground on the battlefield near the base: no structure or unit within reach.
const groundAt = (p) => p.evaluate(() => {
  const r = document.getElementById('game').getBoundingClientRect(), f = __ps.fieldRect();
  for (let k = 0; k < 600; k++) {
    const a = k * 2.4, d = 100 + k * 2, x = __b.cy.x + Math.cos(a) * d, y = __b.cy.y + Math.sin(a) * d;
    if (x < 0 || y < 0 || x >= WORLD || y >= WORLD || !passableAt(x, y)) continue;
    const [sx, sy] = EditorHooks.w2s(x, y);
    if (sx < f.x0 + 60 || sx > f.x1 - 60 || sy < f.y0 + 60 || sy > f.y1 - 60) continue;
    if (G.entities.some((e) => e.alive && (e.kind === 'bld' ? (() => { const [c0, d0, c1, d1] = __ps.bldBox(e), cam = __ps.cam, X = sx / cam.z + cam.x, Y = sy / cam.z + cam.y; return X >= c0 - 12 && X <= c1 + 12 && Y >= d0 - 12 && Y <= d1 + 12; })() : Math.hypot(e.x - x, e.y - y) < 50))) continue;
    return { x: r.left + sx, y: r.top + sy };
  }
  return null;
});
// Hover a spot: the cursor shown and resolveTap's prediction.
async function hover(p, at) {
  await p.mouse.move(at.x - 4, at.y - 3); await p.mouse.move(at.x, at.y); await frames(p, 3);
  return p.evaluate((at) => { const r = document.getElementById('game').getBoundingClientRect(); return { shown: __ps.cursorName(), pred: __ps.resolveTap(at.x - r.left, at.y - r.top, false, false).cur }; }, at);
}
// The orders the interface gives through the command functions (the ones a guest sends to the server too; called from
// ui.js, not the battle's own calls), and clicks on the battlefield.
const COMMANDS = ['commandMove', 'commandAttack', 'commandAttackGround', 'commandAttackMove', 'commandGuard', 'commandStop', 'setRepair', 'sellStructure', 'setPrimary', 'setRally', 'commandEngineer'];
const spy = (p) => p.evaluate((list) => {
  window.__calls = []; window.__canvasDowns = 0;
  if (!window.__spied) { window.__spied = true; document.getElementById('game').addEventListener('pointerdown', () => { window.__canvasDowns++; }, true); }
  for (const f of list) { const o = window[f]; if (!o || o.__spy) continue; window[f] = function (...a) { if (/ui\.js/.test((new Error().stack.split('\n')[2] || ''))) window.__calls.push(f); return o.apply(this, a); }; window[f].__spy = true; }
}, COMMANDS);
const calls = (p) => p.evaluate(() => { const c = { calls: window.__calls.slice(), downs: window.__canvasDowns }; window.__calls = []; window.__canvasDowns = 0; return c; });
// The HUD redraws the panel every sixth frame (a busy headless browser: about 1 s): wait for it.
const panel = (p, on = true) => p.waitForFunction((on) => { const s = document.getElementById('selbar'); return on ? !s.hidden && s.querySelector('#selBtns button') && (!s.classList.contains('anchored') || s.style.top) : s.hidden; }, on, { timeout: 10000 }).catch(() => {});
const near = (a, b, t = 3) => Math.abs(a - b) <= t;
// The mouse cursor drawn into a screenshot (Playwright leaves the system cursor out).
async function shot(p, name, at) {
  if (!shots) return;
  await p.evaluate((at) => {
    let im = document.getElementById('__cur'); if (!im) { im = document.createElement('img'); im.id = '__cur'; im.style.cssText = 'position:fixed;z-index:99;pointer-events:none;width:32px;height:32px;image-rendering:pixelated'; document.body.append(im); }
    const cs = getComputedStyle(document.getElementById('game')).cursor, u = /url\("?([^")]+)"?\)/.exec(cs), h = /\)\s*(\d+)\s+(\d+)\s*,[^,]*$/.exec(cs);
    if (u && h && at) { im.src = u[1]; im.style.left = at.x - h[1] + 'px'; im.style.top = at.y - h[2] + 'px'; im.hidden = false; } else im.hidden = true;
  }, at || null);
  await frames(p, 2);
  await p.screenshot({ path: `${shots}/${name}.png` });
  await p.evaluate(() => { const im = document.getElementById('__cur'); if (im) im.hidden = true; });
}

(async () => {
  const b = await chromium.launch();
  // ============ 1. the structure panel ============
  // Parts 1 to 3 on the old HUD (?hud=old): part 1 is its floating structure panel (#selbar), which the PC HUD (version 2;
  // round 4 by default for computers since release candidate 2.10) replaced with the command strip along the foot of the
  // battlefield (#cmdStrip: RALLY, PRIMARY..., "PC HUD, version 2" in docs/NOTES.md). Then parts 2 and 3 (REPAIR and SELL under
  // the radar, in both HUDs) again on the PC HUD as computers now get it.
  let ctx, p, at, g, c, h;
  for (const [q1, old1] of [['?pcproto=1&hud=old', true], ['?pcproto=1', false]]) {
  tagNow = old1 ? '[old HUD] ' : '[PC HUD] ';
  ctx = await newCtx(b); p = await open(ctx, q1);
  if (old1) {
  await base(p); await p.waitForTimeout(1000); await loaded(p); await spy(p);

  await look(p, 'bar1', 2, 'mid'); await frames(p);
  at = await scrOf(p, 'bar1');
  await p.mouse.move(at.x, at.y); await p.mouse.click(at.x, at.y); await panel(p); await frames(p, 2);
  g = await geo(p, 'bar1');
  const cx = (o) => (o.x0 + o.x1) / 2;
  check(g.shown && g.anchored && near(g.s.y1, g.b.y0 - 6, 2) && near(cx(g.s), cx(g.b), 2),
    `a Barracks selected: its panel just above it (panel bottom ${Math.round(g.s.y1)}, structure top ${Math.round(g.b.y0)}; centres ${Math.round(cx(g.s))} / ${Math.round(cx(g.b))})`);
  check(!g.btns.includes('repair') && !g.btns.includes('sell') && g.btns.includes('rally') && g.btns.includes('primary'),
    `the panel: no REPAIR or SELL; RALLY and PRIMARY (two Barracks) kept (${g.btns.join(' ')})`);
  // "Compact", revised criterion (owner, Phase 2.12): the old HUD's (?hud=old) floating structure panel may use two rows (the name and
  // health, then the buttons) if every command is visible, functional and not covered. History: the first rule (2026-12-04,
  // 3f72aa6c, for PRIMARY, RALLY and close) was "under 300 x 50 px", one row. The Barracks' panel has had RESEARCH too since paid
  // research per building (2026-12-08), and with four buttons the name and health no longer fit beside them under the panel's CSS cap
  // (#selbar.anchored max-width 340px, flex-wrap, both from 3f72aa6c): they wrap above the buttons, 340 x 64 px. The one-row check has
  // failed ever since (release candidate 2.10 and Phase 2.11: "BAD [old HUD] compact: 340 x 64 px", pc-buildings-2.log in the Phase
  // 2.11 evidence), on main too. Now: at most two rows and one row of buttons, at most 340 px wide (its CSS cap) and under 80 px tall,
  // every button visible and the topmost element at its centre, none overlapping, no text clipped, on screen and clear of the radar,
  // the sidebar and the structure; and each command works (PRIMARY, RALLY and close below; RESEARCH here: it opens the research panel).
  const usable = await p.evaluate(() => {
    const bs = [...document.querySelectorAll('#selbar #selBtns button')].filter((e) => e.getBoundingClientRect().width > 0), R = bs.map((e) => e.getBoundingClientRect());
    const covered = bs.filter((e, i) => { const h = document.elementFromPoint(R[i].left + R[i].width / 2, R[i].top + R[i].height / 2); return !(h === e || e.contains(h)); }).map((e) => e.dataset.act);
    const overlap = []; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) if (R[i].left < R[j].right - 0.5 && R[j].left < R[i].right - 0.5 && R[i].top < R[j].bottom - 0.5 && R[j].top < R[i].bottom - 0.5) overlap.push(bs[i].dataset.act + '/' + bs[j].dataset.act);
    const clipped = [...document.querySelectorAll('#selbar *')].filter((e) => e.getBoundingClientRect().width > 0 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.textContent.trim().slice(0, 16));
    const s = document.getElementById('selbar').getBoundingClientRect(), rd = document.getElementById('radar').getBoundingClientRect(), sd = document.getElementById('sidebar').getBoundingClientRect();
    const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const kids = [...document.getElementById('selbar').children].filter((e) => e.getBoundingClientRect().height > 0);
    return { acts: bs.map((e) => e.dataset.act), rows: new Set(kids.map((e) => Math.round(e.getBoundingClientRect().top))).size, btnRows: new Set(R.map((r) => Math.round(r.top))).size, covered, overlap, clipped, inView: s.left >= 0 && s.top >= 0 && s.right <= innerWidth && s.bottom <= innerHeight, onRadar: hits(s, rd), onSidebar: hits(s, sd) };
  });
  const wPx = Math.round(g.s.x1 - g.s.x0), hPx = Math.round(g.s.y1 - g.s.y0);
  check(usable.rows <= 2 && usable.btnRows === 1 && wPx <= 340 && hPx < 80 && !usable.covered.length && !usable.overlap.length && !usable.clipped.length && usable.inView && !usable.onRadar && !usable.onSidebar && near(g.s.y1, g.b.y0 - 6, 2),
    `compact (revised, Phase 2.12): ${wPx} x ${hPx} px in ${usable.rows} rows (name and health, then ${usable.btnRows} row of buttons): ${usable.acts.join(' ')} each the topmost element at its centre (covered: ${usable.covered.join() || 'none'}), no two overlapping (${usable.overlap.join() || 'none'}), no text clipped (${usable.clipped.join() || 'none'}), on screen ${usable.inView}, clear of the radar and sidebar (${!usable.onRadar && !usable.onSidebar}) and of the structure (6 px above it)`);
  // RESEARCH works from the panel (the research panel opens for this Barracks); PRIMARY, RALLY and close are checked below.
  if (usable.acts.includes('upgrades')) {
    await p.click('#selBtns [data-act="upgrades"]'); await frames(p, 3);
    const up = await p.evaluate(() => { const e = document.getElementById('upgrades'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; });
    check(up, `RESEARCH on the panel opens the research panel (${up})`);
    if (await p.$('#upgrades:not([hidden]) [data-b="close"]')) await p.click('#upgrades [data-b="close"]'); else await p.evaluate(() => { const e = document.getElementById('upgrades'); if (e) e.hidden = true; });   // (its own close button)
    await frames(p, 2);
    await look(p, 'bar1', 2, 'mid'); await frames(p); at = await scrOf(p, 'bar1'); await p.mouse.move(at.x, at.y); await p.mouse.click(at.x, at.y); await panel(p); await frames(p, 2); g = await geo(p, 'bar1');
  }
  await shot(p, 'panel', null);
  // panning (held D) and zooming (the wheel): the panel goes with the structure
  const before = g;
  await p.keyboard.down('d'); await p.waitForTimeout(350); await p.keyboard.up('d'); await frames(p, 3);
  g = await geo(p, 'bar1');
  check(Math.abs(cx(g.b) - cx(before.b)) > 100 && near(cx(g.s), cx(g.b), 2) && near(g.s.y1, g.b.y0 - 6, 2), `pan: the structure moved ${Math.round(cx(g.b) - cx(before.b))} px, the panel with it (centres ${Math.round(cx(g.s))} / ${Math.round(cx(g.b))})`);
  await look(p, 'bar1', 2, 'mid'); await frames(p);
  at = await scrOf(p, 'bar1'); await p.mouse.move(at.x, at.y + 40);
  const z0 = await p.evaluate(() => __ps.cam.z);
  await p.mouse.wheel(0, -120); await p.waitForTimeout(300); await frames(p, 3);
  g = await geo(p, 'bar1');
  const z1 = await p.evaluate(() => __ps.cam.z);
  check(z1 !== z0 && near(cx(g.s), cx(g.b), 2) && near(g.s.y1, g.b.y0 - 6, 2), `zoom ${z0} to ${z1}: the panel still just above the structure (bottom ${Math.round(g.s.y1)}, top ${Math.round(g.b.y0)})`);
  // the battlefield's edges
  await look(p, 'bar1', 2, 'top', 8); await frames(p); g = await geo(p, 'bar1');
  check(g.shown && near(g.s.y0, g.b.y1 + 6, 2) && g.s.y0 >= g.f.y0, `top edge: no room above, the panel just below the structure (panel top ${Math.round(g.s.y0)}, structure bottom ${Math.round(g.b.y1)})`);
  await look(p, 'bar1', 2, 'bottom', 8); await frames(p); g = await geo(p, 'bar1');
  check(g.shown && near(g.s.y1, g.b.y0 - 6, 2) && g.s.y1 <= g.f.y1, `bottom edge: above the structure, on the battlefield`);
  await look(p, 'bar1', 2, 'left', 4); await frames(p); g = await geo(p, 'bar1');
  check(g.shown && near(g.s.x0, g.f.x0 + 6, 1), `left edge: the panel kept on the battlefield (left ${Math.round(g.s.x0)}, field ${Math.round(g.f.x0)})`);
  await look(p, 'bar1', 2, 'right', 4); await frames(p); g = await geo(p, 'bar1');
  check(g.shown && g.s.x1 <= g.sideL - 6 + 1, `right edge: clear of the sidebar (panel right ${Math.round(g.s.x1)}, sidebar ${Math.round(g.sideL)})`);
  await look(p, 'bar1', 2, 'gone'); await frames(p); g = await geo(p, 'bar1');
  const goneHidden = !g.shown;
  await look(p, 'bar1', 2, 'mid'); await frames(p); g = await geo(p, 'bar1');
  check(goneHidden && g.shown, `off the battlefield: hidden (${goneHidden}); back in view: shown (${g.shown})`);
  // its buttons reach no battlefield click (a tank under the panel would be picked by one)
  await calls(p);
  await p.click('#selBtns [data-act="primary"]'); await frames(p);
  c = await calls(p); let sel = await p.evaluate(() => G.selection.length === 1 && G.selection[0] === __b.bar1);
  check(c.downs === 0 && c.calls.join() === 'setPrimary' && sel, `PRIMARY on the panel: ${c.calls.join() || 'nothing'}, ${c.downs} battlefield clicks, the Barracks still selected`);
  await p.click('#selBtns [data-act="rally"]'); await frames(p);
  c = await calls(p); const rally = await p.evaluate(() => !!(G.place && G.place.rally === __b.bar1));
  check(c.downs === 0 && rally, `RALLY on the panel: waits for the rally point (${rally}), ${c.downs} battlefield clicks`);
  await p.keyboard.press('Escape'); await p.click('#selBtns [data-act="close"]'); await panel(p, false);
  c = await calls(p); g = await geo(p, 'bar1');
  check(c.downs === 0 && c.calls.length === 0 && !g.shown, `the close button: the panel goes, no battlefield click (${c.downs}) or order (${c.calls.join() || 'none'})`);
  // Esc; destroyed
  at = await scrOf(p, 'bar2'); await look(p, 'bar2', 2, 'mid'); await frames(p); at = await scrOf(p, 'bar2');
  await p.mouse.click(at.x, at.y); await panel(p); const shownEsc = (await geo(p, 'bar2')).shown;
  await p.keyboard.press('Escape'); await panel(p, false); const goneEsc = !(await geo(p, 'bar2')).shown;
  await p.waitForTimeout(500); await p.mouse.click(at.x, at.y); await panel(p);
  const selB = await p.evaluate(() => G.selection.map((e) => e.type).join());
  await p.evaluate(() => kill(__b.bar2, null)); await panel(p, false);
  const goneDead = await p.evaluate(() => document.getElementById('selbar').hidden);
  check(shownEsc && goneEsc && selB === 'barracks' && goneDead, `Esc hides the panel (${goneEsc}); so does the structure's destruction (selected: ${selB}; hidden ${goneDead})`);
  // a units' panel: where it was
  await p.evaluate(() => { const t = G.teams[G.me]; G.selection = [0, 1].map((i) => addUnit('mtank', t, __b.cy.x + 60 + i * 20, __b.cy.y + 120)); });
  await panel(p);
  const uPanel = await p.evaluate(() => { const s = document.getElementById('selbar'); return { anchored: s.classList.contains('anchored'), left: s.style.left, top: Math.round(s.getBoundingClientRect().top), x: Math.round(s.getBoundingClientRect().left) }; });
  check(!uPanel.anchored && uPanel.left === '' && uPanel.top < 90 && uPanel.x < 30, `a units' panel stays in its old place at the top left (${JSON.stringify(uPanel)})`);
  await p.keyboard.press('Escape');

  } else {
  await base(p); await p.waitForTimeout(1000); await loaded(p); await spy(p);
  // ---- 1b. the PC HUD's command strip (Phase 2.11): PRIMARY and RALLY reach no battlefield click, as the old panel's above.
  // A Barracks of two selected with a real click, then the strip's PRIMARY and RALLY clicked with a tank of ours put on the
  // battlefield right under each button (a click passing through would select it, or order the Barracks' rally there).
  await look(p, 'bar1', 2, 'mid'); await frames(p);
  at = await scrOf(p, 'bar1'); await p.mouse.move(at.x, at.y); await p.mouse.click(at.x, at.y);
  await p.waitForFunction(() => { const s = document.getElementById('cmdStrip'); return s && !s.hidden && s.querySelector('[data-act="primary"]:not([disabled])') && s.querySelector('[data-act="rally"]:not([disabled])'); }, null, { timeout: 15000 }).catch(() => {});
  const under = (act) => p.evaluate((act) => {
    const btn = document.querySelector(`#cmdStrip [data-act="${act}"]`); if (!btn) return null;
    const br = btn.getBoundingClientRect(), x = br.left + br.width / 2, y = br.top + br.height / 2, r = document.getElementById('game').getBoundingClientRect(), cam = __ps.cam;
    const wx = (x - r.left) / cam.z + cam.x, wy = (y - r.top) / cam.z + cam.y;
    const u = addUnit('mtank', G.teams[G.me], wx, wy); setGuard(u, u.x, u.y); window.__under = u;
    const hit = document.elementFromPoint(x, y);
    return { x, y, onField: x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, top: hit === btn || btn.contains(hit), rallyBefore: JSON.stringify(__b.bar1.rally || null) };
  }, act);
  const state = () => p.evaluate(() => ({ sel: G.selection.map((e) => e === __b.bar1 ? 'bar1' : e === window.__under ? 'tank-under' : e.type).join(), tankOrder: window.__under ? window.__under.order.type : null, tankDest: !!(window.__under && window.__under.dest), rally: JSON.stringify(__b.bar1.rally || null), place: G.place ? (G.place.rally === __b.bar1 ? 'rally:bar1' : 'other') : null, primary: !!__b.bar1.primary }));
  await calls(p);
  let u1 = await under('primary'); await frames(p, 2);
  await p.click('#cmdStrip [data-act="primary"]'); await frames(p, 3);
  c = await calls(p); let s1 = await state();
  check(!!u1 && u1.onField && u1.top && c.downs === 0 && c.calls.join() === 'setPrimary' && s1.sel === 'bar1' && s1.primary && s1.tankOrder === 'guard' && !s1.tankDest && s1.rally === u1.rallyBefore,
    `command strip PRIMARY: ${c.calls.join() || 'nothing'}, ${c.downs} battlefield clicks, still selected: ${s1.sel}, the tank under the button (on the battlefield ${u1 && u1.onField}, button on top ${u1 && u1.top}) ${s1.tankOrder}, rally unchanged (${s1.rally})`);
  await p.evaluate(() => { if (window.__under) { window.__under.alive = false; G.byId.delete(window.__under.id); G.entities = G.entities.filter((e) => e.alive); } });
  await p.waitForFunction(() => { const s = document.getElementById('cmdStrip'); return s && !s.hidden && s.querySelector('[data-act="rally"]:not([disabled])'); }, null, { timeout: 10000 }).catch(() => {});
  let u2 = await under('rally'); await frames(p, 2);
  await p.click('#cmdStrip [data-act="rally"]'); await frames(p, 3);
  c = await calls(p); let s2 = await state();
  check(!!u2 && u2.onField && u2.top && c.downs === 0 && c.calls.length === 0 && s2.place === 'rally:bar1' && s2.sel === 'bar1' && s2.tankOrder === 'guard' && !s2.tankDest && s2.rally === u2.rallyBefore,
    `command strip RALLY: waits for the rally point (${s2.place}), ${c.downs} battlefield clicks, orders ${c.calls.join() || 'none'}, still selected: ${s2.sel}, the tank under the button ${s2.tankOrder}, no rally point set there (${s2.rally})`);
  // The next click on the ground is the one rally mode means: it sets the rally point there (setRally), and only that.
  const gr = await groundAt(p);
  if (gr) { await p.mouse.click(gr.x, gr.y); await frames(p, 3); c = await calls(p); const s3 = await state();
    check(c.calls.join() === 'setRally' && s3.rally !== u2.rallyBefore && !s3.place, `then a click on the ground sets the rally point (${c.calls.join() || 'nothing'}; ${s3.rally}) and ends rally mode (${s3.place})`); }
  await p.evaluate(() => { if (window.__under) { window.__under.alive = false; G.byId.delete(window.__under.id); G.entities = G.entities.filter((e) => e.alive); } window.__under = null; G.selection = []; });
  await p.keyboard.press('Escape'); await frames(p, 2); await calls(p);
  }
  // ============ 2. Repair mode, in a fight ============
  await p.evaluate(() => {
    const foe = G.teams.find((t) => t.id !== G.me), tt = foe.faction === 'soviets' ? 'htank' : 'mtank';
    window.__raid = [0, 1, 2].map((i) => { let x = __b.pp1.x - 160 + i * 30, y = __b.pp1.y + 140; while (!passableAt(x, y)) y += 8; return addUnit(tt, foe, x, y); });
    commandAttack(__raid, __b.pp1);
    for (const n of ['ref', 'fac', 'pp2']) __b[n].hp = Math.round(__b[n].maxHp * 0.4);
    // (The raid's target holds out through the test: once it fell the tanks went on to the next structure, often the Power Plant
    // part 3 sells, and on a slow machine that happened before part 3 began. Only the fight matters here, not its outcome.)
    __b.pp1.maxHp *= 20; __b.pp1.hp = Math.round(__b.pp1.maxHp * 0.6);
  });
  await look(p, 'ref', 1.5, 'mid'); await frames(p);
  await p.click('#repairBtn'); await frames(p);
  const rOn = await p.evaluate(() => ({ mode: __ps.fixMode, pressed: document.getElementById('repairBtn').getAttribute('aria-pressed'), tag: !document.getElementById('modeTag').hidden }));
  check(rOn.mode === 'repair' && rOn.pressed === 'true' && rOn.tag, `REPAIR: the mode is on, the button lit, the bar says so (${JSON.stringify(rOn)})`);
  const cred0 = await p.evaluate(() => G.teams[G.me].credits);
  const hp0 = await p.evaluate(() => ({ ref: __b.ref.hp, fac: __b.fac.hp, pp2: __b.pp2.hp }));
  const fixed = [];
  for (const n of ['ref', 'fac', 'pp2']) {
    await look(p, n, 1.5, 'mid'); await frames(p); at = await scrOf(p, n); h = await hover(p, at);
    if (n === 'ref') await shot(p, 'repair', at);
    await p.mouse.click(at.x, at.y); await frames(p, 2);
    fixed.push({ n, ...h, on: await p.evaluate((n) => __b[n].repairing, n), mode: await p.evaluate(() => __ps.fixMode) });
  }
  check(fixed.every((x) => x.shown === 'repair' && x.pred === 'repair' && x.on && x.mode === 'repair'), `three damaged structures in a row: wrench cursor, repairing, still in Repair mode (${JSON.stringify(fixed)})`);
  // invalid: a whole structure, an enemy's, bare ground
  await p.evaluate(() => { __b.tur.hp = __b.tur.maxHp; });
  await calls(p);
  const bad = [];
  for (const n of ['tur', 'foe']) { await look(p, n, 1.5, 'mid'); await frames(p); at = await scrOf(p, n); h = await hover(p, at); await p.mouse.click(at.x, at.y); await frames(p, 2); bad.push({ n, ...h, on: await p.evaluate((n) => __b[n].repairing, n) }); }
  at = await groundAt(p); h = await hover(p, at); await p.mouse.click(at.x, at.y); await frames(p, 2); bad.push({ n: 'ground', ...h });
  c = await calls(p);
  check(bad.every((x) => x.shown === 'invalid' && x.pred === 'invalid' && !x.on) && !c.calls.length && (await p.evaluate(() => __ps.fixMode)) === 'repair',
    `a whole structure, an enemy's and bare ground: the no cursor, nothing sent (${c.calls.join() || 'none'}), still in Repair mode (${JSON.stringify(bad)})`);
  await p.waitForTimeout(3000);
  const hp1 = await p.evaluate(() => ({ ref: __b.ref.hp, fac: __b.fac.hp, pp2: __b.pp2.hp, cred: G.teams[G.me].credits, raid: __raid.filter((u) => u.alive).length, hit: G.t - __b.pp1.hitT < 3 }));
  check(hp1.ref > hp0.ref && hp1.fac > hp0.fac && hp1.pp2 > hp0.pp2 && hp1.cred < cred0, `repairs heal and cost during the fight (HP ${JSON.stringify(hp0)} to ${JSON.stringify(hp1)}, credits ${cred0} to ${hp1.cred})`);
  // called off: Esc, a right-click, the button again
  const off = {};
  await p.keyboard.press('Escape'); off.esc = await p.evaluate(() => __ps.fixMode);
  await p.click('#repairBtn'); at = await groundAt(p); await p.mouse.click(at.x, at.y, { button: 'right' }); off.right = await p.evaluate(() => __ps.fixMode);
  await p.click('#repairBtn'); await p.click('#repairBtn'); off.again = await p.evaluate(() => __ps.fixMode);
  off.tag = await p.evaluate(() => document.getElementById('modeTag').hidden && !document.body.classList.contains('fix-repair'));
  check(off.esc === null && off.right === null && off.again === null && off.tag, `Repair mode called off by Esc, a right-click and the button again (${JSON.stringify(off)})`);
  // other aimed orders: F (attack ground) and Q (attack move) end it; Repair ends a waiting attack ground
  await p.evaluate(() => { const t = G.teams[G.me]; G.selection = [0, 1].map((i) => addUnit('mtank', t, __b.cy.x + 60 + i * 20, __b.cy.y + 150)); });
  await p.waitForTimeout(300);
  await p.click('#repairBtn'); await p.keyboard.press('f'); await frames(p, 2);
  at = await groundAt(p); const fNow = { mode: await p.evaluate(() => __ps.fixMode), aim: (await hover(p, at)).pred };
  await p.click('#repairBtn'); await frames(p, 2);
  const rNow = { mode: await p.evaluate(() => __ps.fixMode), aim: (await hover(p, at)).pred };
  await p.click('#sellBtn'); await p.keyboard.press('q'); await frames(p, 2);
  const qNow = { mode: await p.evaluate(() => __ps.fixMode), aim: (await hover(p, at)).pred };
  await p.keyboard.press('Escape');
  check(fNow.mode === null && fNow.aim === 'attackGround' && rNow.mode === 'repair' && rNow.aim === 'invalid' && qNow.mode === null && qNow.aim === 'attack',
    `another aimed order ends the mode: F gives attack ground (${JSON.stringify(fNow)}), REPAIR then drops it (${JSON.stringify(rNow)}), Q ends Sell (${JSON.stringify(qNow)})`);
  await p.evaluate(() => { G.selection = []; });

  // ============ 3. Sell mode in a crowded base ============
  await p.evaluate(() => {
    const t = G.teams[G.me];
    for (const u of __raid) if (u.alive) kill(u, null);
    for (const e of Object.values(__b)) e.repairing = false;   // (their cost would mix with the refund)
    window.__crowd = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; let x = __b.pp2.x + Math.cos(a) * 70, y = __b.pp2.y + Math.sin(a) * 70; if (passableAt(x, y)) __crowd.push(addUnit(i % 2 ? 'rifle' : 'mtank', t, x, y)); }
  });
  await look(p, 'pp2', 2, 'mid'); await frames(p);
  await p.click('#sellBtn'); await frames(p);
  const sOn = await p.evaluate(() => ({ mode: __ps.fixMode, pressed: document.getElementById('sellBtn').getAttribute('aria-pressed'), body: document.body.classList.contains('fix-sell'), tag: document.getElementById('modeTag').dataset.mode }));
  check(sOn.mode === 'sell' && sOn.pressed === 'true' && sOn.body && sOn.tag === 'sell', `SELL: the mode is on, the button lit red, the battlefield framed, the bar says so (${JSON.stringify(sOn)})`);
  // refused: the Construction Yard, an enemy's structure, ground
  await calls(p);
  const sBad = [];
  for (const n of ['cy', 'foe']) { await look(p, n, 2, 'mid'); await frames(p); at = await scrOf(p, n); h = await hover(p, at); await p.mouse.click(at.x, at.y); await frames(p, 2); sBad.push({ n, ...h, armed: await p.evaluate(() => { const l = document.getElementById('fixLabel'); return !!l && !l.hidden && /AGAIN/.test(l.textContent); }) }); }
  at = await groundAt(p); h = await hover(p, at); await p.mouse.click(at.x, at.y); await frames(p, 2); sBad.push({ n: 'ground', ...h });
  c = await calls(p);
  check(sBad.every((x) => x.shown === 'invalid' && x.pred === 'invalid' && !x.armed) && !c.calls.length, `the Construction Yard, an enemy's structure and ground refused, nothing sent (${JSON.stringify(sBad)})`);
  // the pick, the price, a double click, the confirming click
  await look(p, 'pp2', 2, 'mid'); await frames(p);
  at = await scrOf(p, 'pp2'); h = await hover(p, at);
  const price = await p.evaluate(() => Math.floor(__b.pp2.def.cost * 0.5 * __b.pp2.hp / __b.pp2.maxHp));
  const lab0 = await p.evaluate(() => { const l = document.getElementById('fixLabel'); return l && !l.hidden ? l.textContent : ''; });
  await p.mouse.click(at.x, at.y); await p.mouse.click(at.x, at.y); await frames(p, 2);   // (a double click: the second click too soon to count)
  const lab1 = await p.evaluate(() => document.getElementById('fixLabel').textContent);
  const quick = await p.evaluate(() => __b.pp2.sellT > 0), qc = await calls(p);
  check(h.shown === 'sell' && h.pred === 'sell' && lab0 === `SELL FOR $${price}` && lab1 === `CLICK AGAIN: SELL FOR $${price}` && !quick && qc.calls.length === 0,
    `the sell cursor; the price under the pointer ("${lab0}"); a double click only picks it ("${lab1}"), sells nothing (${!quick}, ${JSON.stringify(qc)})`);
  await p.waitForTimeout(700);
  await p.mouse.click(at.x, at.y); await frames(p, 2);
  c = await calls(p);
  const sold = await p.evaluate(() => ({ selling: __b.pp2.sellT > 0, mode: __ps.fixMode, others: Object.entries(__b).filter(([k, e]) => k !== 'pp2' && e.alive && e.sellT > 0).map(([k]) => k), crowd: __crowd.filter((u) => u.alive).length, n: __crowd.length }));
  const done = await p.waitForFunction(() => !__b.pp2.alive, null, { timeout: 20000 }).then(() => true, () => false);   // (1.2 s of battle time: longer on a slow machine)
  check(sold.selling && sold.mode === null && !sold.others.length && sold.crowd === sold.n && c.calls.join() === 'sellStructure' && done,
    `the confirming click sells the Power Plant only (${JSON.stringify(sold)}), Sell mode ends, the sale goes through (${done})`);
  // a pick lapses; Esc cancels (on the War Factory: the raid may have flattened the first Power Plant)
  await look(p, 'fac', 2, 'mid'); await frames(p); at = await scrOf(p, 'fac');
  await p.click('#sellBtn'); await hover(p, at); await p.mouse.click(at.x, at.y); await frames(p, 2); await shot(p, 'sell', at);
  await p.waitForTimeout(2700); await p.mouse.click(at.x, at.y); await frames(p, 2);
  const lapse = await p.evaluate(() => { const l = document.getElementById('fixLabel'); return { selling: __b.fac.sellT > 0, label: l.hidden ? '' : l.textContent }; });
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  const escPred = (await hover(p, at)).pred; await p.mouse.click(at.x, at.y); await frames(p, 2);
  const esc = await p.evaluate(() => ({ place: !!G.place, selling: __b.fac.sellT > 0, mode: __ps.fixMode, selected: G.selection.map((e) => e.type).join() }));
  check(!lapse.selling && /AGAIN/.test(lapse.label) && !esc.selling && esc.mode === null && esc.selected === 'factory',
    `a pick lapses after 2.5 s (a click then picks again: ${JSON.stringify(lapse)}); Esc cancels and the next click selects (${escPred}: ${JSON.stringify(esc)})`);
  // Repair ends Sell, Sell ends Repair; the button again
  await p.click('#sellBtn'); await p.click('#repairBtn'); const sw1 = await p.evaluate(() => __ps.fixMode);
  await p.click('#sellBtn'); const sw2 = await p.evaluate(() => __ps.fixMode); await p.click('#sellBtn'); const sw3 = await p.evaluate(() => __ps.fixMode);
  await p.click('#sellBtn'); at = await groundAt(p); await p.mouse.click(at.x, at.y, { button: 'right' }); const sw4 = await p.evaluate(() => __ps.fixMode);
  check(sw1 === 'repair' && sw2 === 'sell' && sw3 === null && sw4 === null, `switching: Sell then REPAIR (${sw1}), then SELL (${sw2}); SELL again (${sw3}) or a right-click (${sw4}) ends it`);
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 3).join(' | '));
  await ctx.close();
  }

  tagNow = '';
  // ============ 4. online ============
  const PORT4 = process.env.TEST_PORT || '18474';   // (TEST_PORT: another free port when 18474 is taken)
  process.env.PORT = PORT4; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const join = async () => { const cx = await newCtx(b); return open(cx, '?pcproto=1&server=' + encodeURIComponent('ws://localhost:' + PORT4), false); };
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
  // deployed first, as its DEPLOY would, so aiFindSpot has a yard to build by.)
  // (Since the same date every side starts with 4 infantry and 2 tanks on guard, START_FORCE: they are told to hold their fire, or they
  // shoot the enemy Power Plant this part puts in their base, the target the guest must be refused on.)
  R().run(`(() => { const m = unitsOf(${me}).find((u) => u.type === 'mcv'); if (m) deployFob(m); setStance(unitsOf(${me}), 'holdfire'); })()`); await A.waitForTimeout(1500);
  const ids = R().run(`(() => { const team = G.teams[${me}], foe = G.teams.find((t) => t.id !== ${me}); team.credits = 20000; const out = {};
    for (const [n, t] of [['a', 'power'], ['b', 'barracks'], ['foe', 'power']]) { const at = aiFindSpot(team, t); const e = addBuilding(t, n === 'foe' ? foe : team, at.cx, at.cy); e.buildT = 1; out[n] = e.id; }
    G.byId.get(out.a).hp = Math.round(G.byId.get(out.a).maxHp * 0.4); return out; })()`);
  await A.waitForFunction((ids) => ids.every((id) => G.byId.get(id)), [ids.a, ids.b, ids.foe], { timeout: 10000 });
  await A.evaluate((ids) => { window.__b = { a: G.byId.get(ids.a), b: G.byId.get(ids.b), foe: G.byId.get(ids.foe) }; G.fog[G.me].fill(1); }, ids);
  await loaded(A);
  await spy(A);
  await look(A, 'a', 2, 'mid'); await frames(A, 4);
  await A.click('#repairBtn'); at = await scrOf(A, 'a'); h = await hover(A, at); await A.mouse.click(at.x, at.y);
  let rep = false; for (let i = 0; i < 40 && !rep; i++) { await A.waitForTimeout(50); rep = !!R().G.byId.get(ids.a).repairing; }
  await look(A, 'foe', 2, 'mid'); await frames(A, 4); at = await scrOf(A, 'foe'); await calls(A);
  const hf = await hover(A, at); await A.mouse.click(at.x, at.y); await A.waitForTimeout(300); c = await calls(A);
  await A.keyboard.press('Escape');
  check(h.shown === 'repair' && rep && hf.pred === 'invalid' && !c.calls.length && !R().G.byId.get(ids.foe).repairing,
    `online: Repair from the guest reaches the server's battle (${rep}); an enemy's structure is refused and nothing is sent (${c.calls.join() || 'none'})`);
  await look(A, 'b', 2, 'mid'); await frames(A, 4); at = await scrOf(A, 'b');
  await A.click('#sellBtn'); await hover(A, at); await A.mouse.click(at.x, at.y); await A.waitForTimeout(700); await A.mouse.click(at.x, at.y);
  let gone = false; for (let i = 0; i < 40 && !gone; i++) { await A.waitForTimeout(50); const e = R().G.byId.get(ids.b); gone = !e || !e.alive || e.sellT > 0; }
  const aMode = await A.evaluate(() => __ps.fixMode);
  check(gone && aMode === null, `online: Sell from the guest (two clicks) sells the Barracks in the server's battle (${gone}); the mode ends (${aMode})`);
  for (const P of [A, B]) if (P.errs.length) check(false, 'online page errors: ' + P.errs.slice(0, 2).join(' | '));

  // ============ 5. touch screens and production ============
  for (const [name, opts, q] of [['phone (test build)', { ...devices['iPhone 13 landscape'] }, '?pcproto=1'], ['phone (release)', { ...devices['iPhone 13 landscape'] }, '']]) {
    ctx = await newCtx(b, opts); p = await open(ctx, q);
    await base(p); await p.waitForTimeout(1000); await loaded(p);
    await p.evaluate(() => { G.selection = [__b.bar1]; }); await panel(p);
    const t = await p.evaluate(() => { const s = document.getElementById('selbar'); return { keys: Object.keys(__b).join(), sel: G.selection.map((e) => e && e.type).join(), fix: !document.getElementById('fixBar').hidden, anchored: s.classList.contains('anchored'), left: s.style.left, btns: [...document.querySelectorAll('#selBtns button')].map((x) => x.dataset.act) }; });
    check(!t.fix && !t.anchored && t.left === '' && t.btns.includes('repair') && t.btns.includes('sell'), `${name}: no REPAIR or SELL by the radar, the panel as before with REPAIR and SELL (${JSON.stringify(t)})`);
    if (p.errs.length) check(false, `${name} page errors: ` + p.errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
