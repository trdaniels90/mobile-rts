// PC wide view (test candidate, 2026-12-15; docs/NOTES.md "PC wide view"), in the browser with HD graphics on, through the real mouse.
//   node tools/sim/wide-view.js <repo> <out dir> [parts]      parts: zoom,input,edges,motion,bench (default: zoom,input,edges)
//  zoom   per screen (1080p at 100%, Taylor's 4K at 150%): the start (25% farther than the old widest), wheel stops out and in, the
//         limits, Options "Wide view" off and on (and kept after a reload), a window resize and a browser zoom change, HD off
//         (unchanged), a phone (unchanged)
//  input  at z 1.6 and 1.48 on both screens: click one soldier, click two overlapping soldiers, box-select a group of 26, right-click
//         attack, place a structure from the sidebar, set a rally point, click the radar
//  edges  the camera pushed past every edge and corner at the old widest, 25% and 35%: how much of the screen is past the map
//  motion frames of a slow pan at the three zooms and a wheel zoom, made into MP4s (ffmpeg)
//  bench  diag.js DiagZoom headless (software rendering: compare the zooms with each other only, never with real hardware)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
const [root0, out0, parts0] = process.argv.slice(2); const root = path.resolve(root0), out = path.resolve(out0 || '.'); fs.mkdirSync(out, { recursive: true });
const parts = (parts0 || 'zoom,input,edges').split(',');
let ok = true; const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
const SCREENS = [{ tag: '1080p-100', w: 1920, h: 1080, dpr: 1 }, { tag: '4k-150', w: 2560, h: 1440, dpr: 1.5 }];
const near = (a, b, e = 0.006) => Math.abs(a - b) < e;
async function open(b, S, o = {}) {
  const ctx = await b.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.dpr, ...(o.phone ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(({ hd, wide }) => { try { if (!sessionStorage.getItem('wv-init')) { sessionStorage.setItem('wv-init', '1'); localStorage.setItem('rh-hd', hd ? '1' : ''); if (wide !== undefined) localStorage.setItem('rh-wide', wide); } } catch (_) {} }, { hd: o.hd !== false, wide: o.wide });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html' + (o.q || ''));
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  if (o.noGame) return p;
  await start(p);
  return p;
}
async function start(p) {
  await p.evaluate(() => { __ps.mapId = 'bridge'; __ps.startGame(31); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(2500);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  // (the start-up overlay fades for a moment after that: wait until the battlefield itself is under the middle of the field)
  await p.waitForFunction(() => { const r = document.getElementById('game').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === document.getElementById('game'); }, null, { timeout: 30000, polling: 200 });
}
const frames = (p, n = 2) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const Z = (p) => p.evaluate(() => ({ z: __ps.cam.z, o: __ps.zoom.oldMin(), min: __ps.zoom.min(), wide: __ps.zoom.wide() }));
const mid = (p) => p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
async function wheel(p, dir, n = 1) { const m = await mid(p); await p.mouse.move(m.x, m.y); for (let i = 0; i < n; i++) { await p.mouse.wheel(0, dir > 0 ? -100 : 100); await frames(p, 2); } return (await Z(p)).z; }
const scr = (p, wx, wy, h = 0) => p.evaluate(({ wx, wy, h }) => { const r = document.getElementById('game').getBoundingClientRect(), [lx, ly] = liftPt(wx, wy, h), q = __ps.w2s(lx, ly); return { x: q.x + r.left, y: q.y + r.top }; }, { wx, wy, h });
const look = (p, wx, wy, z) => p.evaluate(({ wx, wy, z }) => { const cam = __ps.cam, c = document.getElementById('game'); cam.z = z; const [X, Y] = toView(wx, wy); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2; }, { wx, wy, z });

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // ---------------- zoom levels and settings
  if (parts.includes('zoom')) for (const S of SCREENS) {
    const p = await open(b, S), t = S.tag;
    let s = await Z(p);
    check(s.wide && near(s.o, 2) && near(s.z, s.o * 0.8), `${t}: wide view on with HD; starts at 25% farther (z ${s.z.toFixed(3)}, old widest ${s.o})`);
    const out1 = await wheel(p, -1), out2 = await wheel(p, -1);
    check(near(out1, 2 / 1.35) && near(out2, 2 / 1.35), `${t}: wheel out: 35% farther, then stays (${out1.toFixed(3)}, ${out2.toFixed(3)})`);
    const ins = []; for (let i = 0; i < 5; i++) ins.push(+(await wheel(p, 1)).toFixed(3));
    check(near(ins[0], 1.6) && near(ins[1], 2 / 1.15) && near(ins[2], 2) && ins[3] > 2 && ins[4] > ins[3], `${t}: wheel in: 25%, 15%, the old widest, then the old steps (${ins.join(', ')})`);
    let top = 0; for (let i = 0; i < 8; i++) top = await wheel(p, 1);
    const zmax = Math.max(1, Math.round(3.5 * Math.min(S.dpr, 3))) / Math.min(S.dpr, 3);   // (the old snap of Z_MAX: 4 at DPR 1, 3.33 at 1.5)
    check(near(top, zmax), `${t}: closest zoom unchanged (${top.toFixed(3)}, before ${zmax.toFixed(3)})`);
    const back = []; for (let i = 0; i < 12; i++) back.push(+(await wheel(p, -1)).toFixed(3));
    check(back.includes(2) && near(back[back.length - 1], 2 / 1.35), `${t}: from the closest back out passes the old widest and ends at 35% (${back.join(', ')})`);
    // Options: Wide view off and on
    await p.evaluate(() => document.getElementById('wideBtn').click()); await frames(p);
    s = await Z(p); const outOff = await wheel(p, -1, 2);
    check(!s.wide && near(s.z, 2) && near(outOff, 2) && (await p.evaluate(() => localStorage.getItem('rh-wide'))) === '0', `${t}: Wide view off: back to the old widest (z ${s.z.toFixed(3)}), the wheel stops there (${outOff.toFixed(3)})`);
    const lbl = await p.evaluate(() => { const b = document.getElementById('wideBtn'); return { text: b.textContent, hidden: b.hidden }; });
    check(!lbl.hidden && /off/.test(lbl.text), `${t}: the Options button shows it (${lbl.text})`);
    await p.reload(); await p.waitForFunction(() => window.__ps && __ps.startGame); await start(p);
    s = await Z(p);
    check(!s.wide && s.z >= 2 - 1e-6, `${t}: after a reload still off, a new battle starts at the old start (z ${s.z.toFixed(3)})`);
    await p.evaluate(() => document.getElementById('wideBtn').click()); await frames(p);
    await wheel(p, -1, 12); s = await Z(p);
    check(s.wide && near(s.z, 2 / 1.35), `${t}: on again, the wheel reaches 35% (${s.z.toFixed(3)})`);
    // a saved game's camera (any old zoom) is kept as it is
    const zs = S.dpr === 1 ? 3 : 8 / 3;   // (a zoom an old save can hold at this DPR: whole device pixels)
    const saved = await p.evaluate((zs) => { __ps.cam.z = zs; __ps.centerOn(WORLD / 2, WORLD / 2); return __ps.cam.z; }, zs);
    check(near(saved, zs), `${t}: an old saved zoom (${zs.toFixed(2)}) is kept (${saved.toFixed(3)})`);
    // resize and browser zoom
    await wheel(p, -1, 12);
    await p.setViewportSize({ width: Math.round(S.w * 0.7), height: Math.round(S.h * 0.8) }); await p.waitForTimeout(600); await frames(p);
    s = await Z(p); check(near(s.z, 2 / 1.35), `${t}: window resized: zoom kept (${s.z.toFixed(3)})`);
    await p.setViewportSize({ width: S.w, height: S.h }); await p.waitForTimeout(400);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: S.w, height: S.h, deviceScaleFactor: S.dpr * 1.25, mobile: false }); await p.waitForTimeout(1200); await frames(p, 3);
    s = await Z(p); const zz = await wheel(p, -1, 12), zi = await wheel(p, 1);
    check(s.z >= s.min - 1e-6 && near(zz, s.o / 1.35) && near(zi, s.o / 1.25), `${t}: browser zoom 125% (DPR ${S.dpr * 1.25}): old widest ${s.o.toFixed(3)}, stops follow it (${zz.toFixed(3)}, ${zi.toFixed(3)})`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    check(!p.errs.length, `${t}: no page errors ${p.errs.slice(0, 2).join(' | ')}`);
    await p.context().close();
  }
  if (parts.includes('zoom')) {
    const p = await open(b, SCREENS[0], { hd: false }); const s = await Z(p), w = await wheel(p, -1, 6);
    check(!s.wide && near(w, 2), `HD off: unchanged, starts at z ${s.z} and stops at ${w}`);
    await p.context().close();
    const q = await open(b, { w: 390, h: 844, dpr: 3 }, { phone: true }); const sq = await Z(q);
    check(!sq.wide && near(sq.min, 0.75), `phone: unchanged (wide ${sq.wide}, widest ${sq.min})`);
    await q.context().close();
  }
  // ---------------- input through the real mouse
  if (parts.includes('input')) for (const S of SCREENS) for (const zk of [1 / 1.25, 1 / 1.35]) {
    const p = await open(b, S), t = `${S.tag} z ${(2 * zk).toFixed(2)}`;
    const base = await p.evaluate(() => {
      for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
      const me = G.teams[G.me], cy = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === G.me), c = cellCenter(nearestFreeCell(cellOfPos(cy.x + 260, cy.y + 220), 14));
      me.credits = 50000;
      for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;   // (the enemy in view: an order on unexplored ground is a move)
      const ds = aiFindSpot(me, 'dome'); if (ds) { const d = addBuilding('dome', me, ds.cx, ds.cy); d.buildT = 1; }   // (a radar to click on)
      const mk = (type, side, x, y) => { const q = cellCenter(nearestFreeCell(cellOfPos(x, y), 10)); const u = addUnit(type, G.teams[side], q.x, q.y); setGuard(u, u.x, u.y); u.order.hold = true; return u; };
      const A = mk('rifle', G.me, c.x - 150, c.y - 60);
      const B = addUnit('rifle', me, c.x - 150, c.y + 40), C = addUnit('rifle', me, c.x - 145, c.y + 43); for (const u of [B, C]) { setGuard(u, u.x, u.y); u.order.hold = true; }
      const grp = []; for (let i = 0; i < 26; i++) grp.push(mk(i < 20 ? 'rifle' : 'mtank', G.me, c.x + 10 + (i % 6) * 22, c.y - 40 + Math.floor(i / 6) * 22));
      const foe = mk('htank', 1 - G.me, c.x + 330, c.y + 10); foe.cstance = 'holdfire'; foe.hp = foe.maxHp = 1e6;
      window.__T = { A, B, C, grp, foe, cy, c };
      return { c, cy: [cy.x, cy.y] };
    });
    await look(p, base.c.x + 60, base.c.y, 2 * zk); await frames(p, 3);
    const z = (await Z(p)).z;
    // one soldier
    let at = await p.evaluate(() => [__T.A.x, __T.A.y]); let q = await scr(p, at[0], at[1], 6);
    await p.mouse.move(q.x, q.y); await p.mouse.click(q.x, q.y); await frames(p);
    check(await p.evaluate(() => G.selection.length === 1 && G.selection[0] === __T.A), `${t}: a click on one soldier selects it`);
    // two overlapping
    at = await p.evaluate(() => [(__T.B.x + __T.C.x) / 2, (__T.B.y + __T.C.y) / 2]); q = await scr(p, at[0], at[1], 6);
    await p.mouse.click(q.x, q.y); await frames(p);
    check(await p.evaluate(() => G.selection.length === 1 && (G.selection[0] === __T.B || G.selection[0] === __T.C)), `${t}: a click on two overlapping soldiers selects one of them`);
    // box select the group
    const bb = await p.evaluate(() => { const xs = __T.grp.map((u) => u.x), ys = __T.grp.map((u) => u.y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
    const c1 = await scr(p, bb[0] - 14, bb[1] - 14), c2 = await scr(p, bb[2] + 14, bb[3] + 14), c3 = await scr(p, bb[0] - 14, bb[3] + 14), c4 = await scr(p, bb[2] + 14, bb[1] - 14);
    const x0 = Math.min(c1.x, c2.x, c3.x, c4.x), x1 = Math.max(c1.x, c2.x, c3.x, c4.x), y0 = Math.min(c1.y, c2.y, c3.y, c4.y) - 20, y1 = Math.max(c1.y, c2.y, c3.y, c4.y);
    await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up(); await frames(p);
    const boxed = await p.evaluate(() => ({ n: G.selection.length, all: __T.grp.every((u) => G.selection.includes(u)), extra: G.selection.filter((u) => !__T.grp.includes(u)).length }));
    check(boxed.all && boxed.n === 26, `${t}: box selection takes the 26 in the group (${boxed.n}, others ${boxed.extra})`);
    // attack: right-click the enemy tank
    at = await p.evaluate(() => [__T.foe.x, __T.foe.y]); q = await scr(p, at[0], at[1], 6);
    await p.mouse.move(q.x, q.y); await frames(p); await p.mouse.click(q.x, q.y, { button: 'right' }); await frames(p);
    const atk = await p.evaluate(() => __T.grp.filter((u) => u.order.type === 'attack' && u.order.target === __T.foe).length);
    check(atk === 26, `${t}: right-click on the enemy: ${atk} of 26 ordered to attack it`);
    // place a structure from the sidebar
    const place = await p.evaluate(async () => {
      __ps.setTab('build'); await new Promise((r) => setTimeout(r, 300));
      const cards = [...document.querySelectorAll('#tabGrid .cameo')].map((x) => x.dataset.type);
      const type = ['barracks', 'tent', 'hand'].find((k) => cards.includes(k)) || cards[0];
      return { type, cards };
    });
    await p.click(`#tabGrid .cameo[data-type="${place.type}"]`); await frames(p);
    await p.evaluate(() => { clockFix = 0; for (let i = 0; i < 30 * 90; i++) __ps.update(1 / 30); clockFix = null; for (const u of __T.grp) { setGuard(u, u.x, u.y); u.order.hold = true; } });
    await frames(p, 3);
    await p.click(`#tabGrid .cameo[data-type="${place.type}"]`); await frames(p);
    const placing = await p.evaluate(() => !!(G.place && G.place.type));
    const spot = await p.evaluate((type) => { const d = BUILD_DEFS[type], c = aiFindSpot(G.teams[G.me], type); return { x: (c.cx + d.w / 2) * CELL, y: (c.cy + d.h / 2) * CELL, n0: buildingsOf(G.me).filter((x) => x.type === type).length }; }, place.type);
    await look(p, spot.x, spot.y, 2 * zk); await frames(p, 3);   // (the spot the game would choose, in the middle of the screen at this zoom)
    q = await scr(p, spot.x, spot.y); await p.mouse.move(q.x - 4, q.y - 4); await p.mouse.move(q.x, q.y); await frames(p, 2); await p.mouse.click(q.x, q.y); await frames(p, 2);
    let placed = await p.evaluate(({ type, n0 }) => { const bs = buildingsOf(G.me).filter((x) => x.type === type); return { n: bs.length, n0, still: !!G.place, b: bs.length > n0 ? [bs[bs.length - 1].x, bs[bs.length - 1].y] : null }; }, { type: place.type, n0: spot.n0 });
    if (placed.still) { const ok2 = await p.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden) { b.click(); return true; } return false; }); await frames(p, 2); if (ok2) placed = await p.evaluate(({ type, n0 }) => { const bs = buildingsOf(G.me).filter((x) => x.type === type); return { n: bs.length, n0, still: !!G.place, b: bs.length > n0 ? [bs[bs.length - 1].x, bs[bs.length - 1].y] : null }; }, { type: place.type, n0: spot.n0 }); }
    const dist = placed.b ? Math.hypot(placed.b[0] - spot.x, placed.b[1] - spot.y) : 1e9;
    check(placing && placed.n === spot.n0 + 1 && dist < 40, `${t}: ${place.type} placed from the sidebar where clicked (${placing ? 'placing' : 'NOT placing'}, ${placed.n - spot.n0} new, ${Math.round(dist)} px off)`);
    // rally point: a Barracks (the Power Plant has none): select it with a click, RALLY, click the ground
    const bar = await p.evaluate(() => { const me = G.teams[G.me], c = aiFindSpot(me, 'barracks'), b = addBuilding('barracks', me, c.cx, c.cy); b.buildT = 1; return [b.x, b.y]; });
    await look(p, bar[0] + 60, bar[1] + 60, 2 * zk); await frames(p, 3);
    q = await scr(p, bar[0], bar[1], 8); await p.mouse.move(q.x - 5, q.y - 5); await p.mouse.move(q.x, q.y); await frames(p, 2); await p.mouse.click(q.x, q.y);
    const hasBtn = await p.waitForFunction(() => { const s = document.getElementById('selbar'), r = document.querySelector('#selBtns [data-act="rally"]'); return !s.hidden && !!r && (!s.classList.contains('anchored') || s.style.top); }, null, { timeout: 8000 }).then(() => true, () => false);
    await frames(p, 2);
    if (hasBtn) { await p.click('#selBtns [data-act="rally"]'); await frames(p); }
    const rp = { x: bar[0] + 120, y: bar[1] + 140 }; q = await scr(p, rp.x, rp.y);
    await p.mouse.click(q.x, q.y); await frames(p, 2);
    const r = await p.evaluate(({ bx, by }) => { const b = buildingsOf(G.me).find((x) => x.type === 'barracks' && Math.abs(x.x - bx) < 1 && Math.abs(x.y - by) < 1); return b && b.rally ? [b.rally.x, b.rally.y] : null; }, { bx: bar[0], by: bar[1] });
    const rd = r ? Math.hypot(r[0] - rp.x, r[1] - rp.y) : 1e9;
    check(hasBtn && rd < 30, `${t}: Barracks rally point set where clicked (${hasBtn ? 'RALLY button' : 'no RALLY button'}, ${rd > 1e8 ? 'none' : Math.round(rd) + ' px off'})`);
    // radar: click a spot, the camera centres there
    const goal = { x: 0.3 * 144 * 24, y: 0.7 * 144 * 24 };
    const rq = await p.evaluate((g) => { const rb = __ps.radarBox(), pt = __ps.radarPt(g.x, g.y), k = __ps.radarBS(); return { x: rb.left + pt[0] / k, y: rb.top + pt[1] / k }; }, goal);
    await p.mouse.click(rq.x, rq.y); await frames(p, 3);
    const cen = await p.evaluate(() => { const c = document.getElementById('game'), cam = __ps.cam, [x, y] = fromView(cam.x + c.clientWidth / cam.z / 2, cam.y + c.clientHeight / cam.z / 2); return { x, y, z: cam.z }; });
    const cd = Math.hypot(cen.x - goal.x, cen.y - goal.y);
    check(cd < 3 * 24 && near(cen.z, z), `${t}: a radar click centres the camera there (${Math.round(cd / 24 * 10) / 10} cells off, zoom kept ${cen.z.toFixed(3)})`);
    await p.screenshot({ path: path.join(out, `input-${S.tag}-${(2 * zk).toFixed(2)}.png`) });
    check(!p.errs.length, `${t}: no page errors ${p.errs.slice(0, 2).join(' | ')}`);
    await p.context().close();
  }
  // ---------------- camera boundaries
  if (parts.includes('edges')) for (const S of SCREENS) {
    const p = await open(b, S); const res = [];
    for (const [k, f] of [['old widest', 1], ['25%', 1 / 1.25], ['35%', 1 / 1.35]]) {
      const row = { k };
      for (const [nm, fx, fy] of [['NW', -1, -1], ['N', 0.5, -1], ['NE', 2, -1], ['E', 2, 0.5], ['SE', 2, 2], ['S', 0.5, 2], ['SW', -1, 2], ['W', -1, 0.5]]) {
        row[nm] = await p.evaluate(({ f, fx, fy }) => {
          __ps.cam.z = __ps.zoom.oldMin() * f; __ps.centerOn(WORLD * fx, WORLD * fy);
          const c = document.getElementById('game'), cam = __ps.cam, Wc = c.clientWidth, Hc = c.clientHeight; let n = 0, o = 0;
          for (let j = 0; j < 30; j++) for (let i = 0; i < 48; i++) { const [x, y] = fromView(cam.x + (i + 0.5) / 48 * Wc / cam.z, cam.y + (j + 0.5) / 30 * Hc / cam.z); n++; if (x < 0 || y < 0 || x > WORLD || y > WORLD) o++; }
          return Math.round(o / n * 100);
        }, { f, fx, fy });
        if (nm === 'NW' || nm === 'SE') { await frames(p, 3); await p.screenshot({ path: path.join(out, `edge-${S.tag}-${k.replace(/\W+/g, '')}-${nm}.png`) }); }
      }
      res.push(row);
    }
    console.log(`${S.tag}: % of the screen past the map edge`); for (const r of res) console.log('   ' + JSON.stringify(r));
    const worse = res.slice(1).some((r) => Object.keys(r).some((k) => k !== 'k' && r[k] > res[0][k] + 3));
    check(!worse, `${S.tag}: zoomed out, no edge or corner shows more than 3 points more past the map than at the old widest`);
    await p.context().close();
  }
  // ---------------- motion frames -> MP4
  if (parts.includes('motion')) {
    const S = SCREENS[1], p = await open(b, S);
    await p.evaluate(() => { G.paused = false; for (const t of G.teams) t.isAI = true; clockFix = 0; for (let i = 0; i < 30 * 60 * 6; i++) __ps.update(1 / 30); clockFix = null; for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true; });
    const at = await p.evaluate(() => { const b = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === G.me); return [b.x + 80, b.y]; });
    const clip = { x: 400, y: 240, width: 1280, height: 720 };
    // (the battle paused and the pointer in the middle of the field: only the camera moves, by the same small step each frame;
    // a pointer left at the window's corner edge-scrolls, and a running battle moves between slow software frames)
    await p.evaluate(() => { G.paused = true; }); { const m = await mid(p); await p.mouse.move(m.x, m.y); }
    for (const [k, f] of [['old-widest', 1], ['25', 1 / 1.25], ['35', 1 / 1.35]]) {
      if (process.env.WV_KEEP && fs.existsSync(path.join(out, `pan-${k}.mp4`))) continue; // (WV_KEEP=1: keep clips already made)
      const dir = path.join(out, 'pan-' + k); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
      await look(p, at[0], at[1], 2 * f); await frames(p, 4);
      for (let i = 0; i < 90; i++) { await p.evaluate(() => { __ps.cam.x += 0.55 / __ps.cam.z * 2; __ps.cam.y += 0.21 / __ps.cam.z * 2; }); await frames(p, 1); await p.screenshot({ path: path.join(dir, String(i).padStart(3, '0') + '.png'), clip }); }
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '30', '-i', path.join(dir, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, `pan-${k}.mp4`)]);
      fs.rmSync(dir, { recursive: true, force: true });
    }
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(out, 'pan-old-widest.mp4'), '-i', path.join(out, 'pan-25.mp4'), '-i', path.join(out, 'pan-35.mp4'), '-filter_complex',
      '[0]scale=960:-2,drawtext=text=old widest z 2.00:x=10:y=10:fontsize=28:fontcolor=yellow:box=1:boxcolor=black[a];[1]scale=960:-2,drawtext=text=25 pct farther z 1.60:x=10:y=10:fontsize=28:fontcolor=yellow:box=1:boxcolor=black[b2];[2]scale=960:-2,drawtext=text=35 pct farther z 1.48:x=10:y=10:fontsize=28:fontcolor=yellow:box=1:boxcolor=black[c];[a][b2][c]vstack=inputs=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(out, 'pan-compare.mp4')]);
    // wheel zoom through every stop and back, as the mouse does it (each notch held for 12 frames)
    const dir = path.join(out, 'wheel'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
    await look(p, at[0], at[1], 8 / 3); await frames(p, 3); let n = 0; const m = await mid(p); await p.mouse.move(m.x, m.y);
    for (const d of [-1, -1, -1, -1, -1, 1, 1, 1, 1, 1]) { await p.mouse.wheel(0, d > 0 ? -100 : 100); for (let i = 0; i < 12; i++) { await frames(p, 1); await p.screenshot({ path: path.join(dir, String(n++).padStart(3, '0') + '.png') }); } }
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '30', '-i', path.join(dir, '%03d.png'), '-vf', 'scale=1920:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(out, 'wheel-zoom.mp4')]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log('motion: pan-compare.mp4, wheel-zoom.mp4');
    await p.context().close();
  }
  // ---------------- the zoom test, headless (software rendering)
  if (parts.includes('bench')) for (const S of SCREENS) {
    const p = await open(b, S, { q: '?debug=1', noGame: true });
    const r = await p.evaluate(() => DiagZoom.start());
    console.log(`${S.tag} SOFTWARE zoom test:`, JSON.stringify(r && { gameT: r.gameT, units: r.units, armyN: r.armyN, rows: r.rows }));
    fs.writeFileSync(path.join(out, `bench-software-${S.tag}.json`), JSON.stringify(r, null, 1));
    check(!!(r && r.rows && r.rows.length === 3), `${S.tag}: the zoom test ran headless`);
    await p.context().close();
  }
  await b.close();
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
