// Round 20 grey ground tile repro (EMULATED, Playwright; PRIVATE handoff to the RA2 renderer work). Serve the repo, then:
//   node tools/sim/grey-tile-r20.js http://127.0.0.1:8765 <outdir> phone 1      (Q='&gl=rgba' or Q='&gl=noresident' for the other paths, CONTROL=1 for a clean deploy)
// Based on the Round 18 validation run: the SE-start emplacement fight, then an MCV deploy beside the yard; captures +1..+30 s.
// Round 18 item 1 (EMULATED): an ordinary skirmish from the menu (Skirmish → Copper Bluffs → Rebels → Start Game, the computer
// on Normal). Round 20: CONTROL=1 skips the fight (a clean deploy); captures at +1..+30 s after the deploy., at the start's normal zoom. node val1.js <base url> <outdir> <pc|phone> <pstart 0|1>
//  HQ: the Field Headquarters at the start, and a yard deployed from an MCV.
//  Emplacement (staged: placed by the test beside trees and rocks near the base, finished): real mouse clicks (PC) or taps
//  (phone) to select it and to deselect it (empty ground; PC also right-click); owner idle and selected; the opponent's view
//  (the view switched to side 1) idle, firing at a helicopter, re-camouflaged; the crew fires at air and ground targets, a
//  crewman gains veterancy, the crew stays inside under the net and unhurt while the post takes damage, and goes with it.
const { chromium, devices } = require('playwright');
const [base, out, dev, ps] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(dev === 'pc' ? { viewport: { width: 1600, height: 900 } } : devices['iPhone 13 landscape']);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  await p.goto(base + '/index.html?pstart=' + ps + (process.env.Q || '')); await p.waitForSelector('#startBtn', { state: 'visible', timeout: 60000 });
  const press = async (sel) => (dev === 'pc' ? p.click(sel) : p.tap(sel));
  await press('#startBtn'); await press('#maps [data-map=bluffs]');
  await p.selectOption('#maps select[data-slot="0"][data-k="faction"]', 'rebels');
  await press('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 3, null, { timeout: 120000 });
  await p.waitForTimeout(dev === 'pc' ? 15000 : 20000);   // (the baked ground and crags arrive)
  const R = { dev, pstart: +ps, z: await p.evaluate(() => __ps.cam.z) };
  const canvasAt = await p.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(); return { x: c.left, y: c.top }; });
  const W = dev === 'pc' ? 460 : 300, H = dev === 'pc' ? 300 : 200;
  const shot = async (name, x, y) => {
    await p.waitForTimeout(350);
    const s = await p.evaluate(([x, y]) => __ps.w2s(x, y), [x, y]);
    await p.screenshot({ path: `${out}/${dev}-s${ps}-${name}.png`, clip: { x: Math.max(0, canvasAt.x + s.x - W / 2), y: Math.max(0, canvasAt.y + s.y - H / 2 - 12), width: W, height: H } });
  };
  const centre = (x, y) => p.evaluate(([x, y]) => __ps.centerOn(x, y), [x, y]);
  const press2 = async (x, y, right) => {   // a real click or tap at a world spot
    const s = await p.evaluate(([x, y]) => __ps.w2s(x, y), [x, y]), X = canvasAt.x + s.x, Y = canvasAt.y + s.y;
    if (dev === 'pc') { await p.mouse.move(X, Y); await p.waitForTimeout(60); await p.mouse.down({ button: right ? 'right' : 'left' }); await p.waitForTimeout(70); await p.mouse.up({ button: right ? 'right' : 'left' }); }
    else await p.touchscreen.tap(X, Y);
    await p.waitForTimeout(300);
  };
  // The HQ at the start
  const cy = await p.evaluate(() => { const c = buildingsOf(G.me).find((b) => b.type === 'cy'); window.__cy = c; G.teams[1].isAI = false; G.teams[1].auto = false; return { x: c.x, y: c.y, cell: [c.cx, c.cy] }; });
  R.cy = cy.cell; await centre(cy.x, cy.y + 8); await shot('hq-start', cy.x, cy.y + 8);
  if (!process.env.CONTROL) {
  // The emplacement beside trees and rocks, near the base
  const pos = await p.evaluate(() => {
    const trees = G.ground.trees || [], rocks = G.ground.rocks || [], T = G.teams[G.me]; let best = null, bs = -1;
    for (let dy = -18; dy <= 18; dy++) for (let dx = -18; dx <= 18; dx++) {
      const cx = __cy.cx + dx, cy = __cy.cy + dy; if (Math.hypot(dx, dy) < 6 || !canPlace(T, 'remp', cx, cy, 0)) continue;
      const x = (cx + 1) * CELL, y = (cy + 1) * CELL;
      const nt = trees.filter((t) => Math.hypot(t.x - x, t.y - y) < 60).length, nr = rocks.filter((r) => Math.hypot(r.x - x, r.y - y) < 80).length;
      const sc = Math.min(nt, 6) * 2 + Math.min(nr, 3) * 3 - Math.hypot(dx, dy) * 0.1; if (sc > bs) { bs = sc; best = [cx, cy, nt, nr]; }
    }
    const post = addBuilding('remp', T, best[0], best[1]); post.buildT = 1; window.__post = post;
    return { cell: best.slice(0, 2), trees: best[2], rocks: best[3], x: post.x, y: post.y };
  });
  R.post = pos;
  await p.waitForTimeout(1200);
  await centre(pos.x, pos.y);
  const st = () => p.evaluate(() => ({ sel: G.selection.includes(__post), selN: G.selection.length, hiddenToFoe: camoHidden(__post, 1), exposed: !!__post.exposed }));
  await shot('owner-idle', pos.x, pos.y); R.ownerIdle = await st();
  await press2(pos.x, pos.y); R.clickSelects = (await st()).sel; await shot('owner-selected', pos.x, pos.y);
  // empty ground: three cells off, a cell with nothing on it
  const empty = await p.evaluate(() => { for (let d = 3; d < 9; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const cx = __post.cx + dx, cy = __post.cy + dy, c = idx(cx, cy); if (inMap(cx, cy) && !G.bld[c] && !G.block[c] && !G.entities.some((e) => e.alive && e.kind === 'unit' && Math.hypot(e.x - (cx + 0.5) * CELL, e.y - (cy + 0.5) * CELL) < 24)) return { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL }; } });
  await press2(empty.x, empty.y); R.emptyDeselects = !(await st()).sel;
  if (dev === 'pc') { await press2(pos.x, pos.y); const a = (await st()).sel; await press2(pos.x, pos.y, true); R.rightClickDeselects = a && !(await st()).sel; }
  await shot('owner-idle-after', pos.x, pos.y);
  // The opponent's view
  await p.evaluate(() => { G.selection = []; revealCircle(__post.cx + 1, __post.cy + 1, 9, G.fog[1]); G.shroudDirty = true; __ps.viewSide(1); });
  await centre(pos.x, pos.y); await shot('foe-idle', pos.x, pos.y); R.foeIdle = await st();
  // An enemy helicopter (unarmed for the test) in reach: the crew fire, the position shows; it falls, a crewman gains rank
  await p.evaluate(() => {
    const crew = crewOf(__post); window.__crew = crew; window.__shots = crew.map(() => ({ air: 0, ground: 0 })); window.__last = crew.map((c) => (c.cd || 0) + (c.cd2 || 0));
    window.__watch = setInterval(() => { crew.forEach((c, i) => { const k = (c.cd || 0) + (c.cd2 || 0); if (k > __last[i] + 0.01) { const t = c.target; __shots[i][t && t.cls === 'air' ? 'air' : 'ground']++; } __last[i] = k; }); }, 30);
    const h = addUnit('heli', G.teams[1], __post.x + 140, __post.y - 30); h.alt = HELI_ALT; h.as = 'fly'; h.def = Object.assign({}, h.def, { weapon: null, weapon2: null }); setGuard(h, h.x, h.y); window.__heli = h;
  });
  const airShots0 = await p.evaluate(() => __shots.map((s) => s.air + s.ground));
  await p.waitForFunction(() => __post.exposed && !camoHidden(__post, 1), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(250); await centre(pos.x, pos.y); await shot('foe-firing', pos.x, pos.y); R.foeFiring = await st();
  await p.waitForFunction(() => !__heli.alive, null, { timeout: 40000 }).catch(() => {});
  R.air = await p.evaluate(() => ({ heliDown: !__heli.alive, shots: __shots.map((s) => s.air + s.ground), ranks: __crew.map((c) => c.rank || 0), kills: __crew.map((c) => c.kills || 0), inside: __crew.every((c) => c.inHouse === __post) }));
  R.recamoLog = [];
  for (let i = 0; i < 8 && !(await p.evaluate(() => camoHidden(__post, 1))); i++) {
    R.recamoLog.push(await p.evaluate(() => ({ t: Math.round(G.t), rv: +(__post.revealT || 0).toFixed(1), crew: __crew.map((c) => [c.target ? c.target.type + '/' + c.target.team + '@' + Math.round(Math.hypot(c.target.x - __post.x, c.target.y - __post.y)) : '-', +(c.cd || 0).toFixed(1), +(c.cd2 || 0).toFixed(1)]),
      near: G.entities.filter((e) => e.alive && e.kind === 'unit' && hostile(e.team, 0) && Math.hypot(e.x - __post.x, e.y - __post.y) < 260).map((e) => e.type + (isAirborne(e) ? '^' : '') + '@' + Math.round(Math.hypot(e.x - __post.x, e.y - __post.y))) })));
    await p.waitForTimeout(5000);
  }
  await p.waitForFunction(() => camoHidden(__post, 1), null, { timeout: 40000 }).catch(() => {});
  R.inReach = await p.evaluate(() => G.entities.filter((e) => e.alive && e.team === 1 && Math.hypot(e.x - __post.x, e.y - __post.y) < 200).map((e) => e.type + '@' + Math.round(Math.hypot(e.x - __post.x, e.y - __post.y))));
  await p.waitForTimeout(400); await centre(pos.x, pos.y); await shot('foe-recamo', pos.x, pos.y); R.foeRecamo = await st();
  await p.evaluate(() => __ps.viewSide(0)); await centre(pos.x, pos.y);
  // Ground: an enemy tank that the crew cannot kill quickly, shooting the post until it falls
  await p.evaluate(() => {
    const t = addUnit('htank', G.teams[1], __post.x + 110, __post.y + 10); t.hp = t.maxHp = 60000; window.__tank = t;
    window.__hp0 = __post.hp; window.__crewHp = __crew.map((c) => c.hp); window.__minCrew = __crew.map((c) => c.hp);
    window.__w2 = setInterval(() => { if (__post.alive) __crew.forEach((c, i) => { __minCrew[i] = Math.min(__minCrew[i], c.hp); }); window.__postMid = window.__postMid || (__post.hp < __hp0 / 2 ? { hp: Math.round(__post.hp), crewHp: __crew.map((c) => Math.round(c.hp)), inside: __crew.every((c) => c.alive && c.inHouse === __post) } : null); }, 30);
    commandAttack([t], __post);
  });
  await p.waitForTimeout(3000); await centre(pos.x, pos.y); await shot('owner-under-fire', pos.x, pos.y);
  await p.waitForFunction(() => !__post.alive, null, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(500);
  const atGround = R.air.shots; R.ground = await p.evaluate((a) => ({ postDown: !__post.alive, shots: __shots.map((s, i) => s.air + s.ground - a[i]), tankHurt: Math.round(__tank.maxHp - __tank.hp), crewMinHpBeforeFall: __minCrew.map(Math.round), crewFull: __crewHp.map(Math.round), atHalf: window.__postMid, crewAfter: __crew.filter((c) => c.alive).length }), atGround);
  }
  // MCV deployed during play, then the HQ it makes
  const mcv = await p.evaluate(() => {
    const T = G.teams[G.me];
    for (let d = 7; d < 30; d++) for (let a = 0; a < 16; a++) {
      const cx = Math.round(__cy.cx + 1 + Math.cos(a * Math.PI / 8) * d), cy = Math.round(__cy.cy + 1 + Math.sin(a * Math.PI / 8) * d);
      if (!canPlace(T, 'cy', cx - 1, cy - 1, 0)) continue;
      const m = addUnit('mcv', T, (cx + 0.5) * CELL, (cy + 0.5) * CELL); const b2 = deployFob(m);
      return { at: [cx, cy], made: !!b2 };
    }
  });
  // Round 20: timed captures through the first 30 s after the deploy (the iPhone check records the same window)
  const y2 = await p.evaluate(() => { const l = buildingsOf(G.me).filter((e) => e.type === 'cy'); const n = l[l.length - 1]; return { n: l.length, x: n.x, y: n.y, cell: [n.cx, n.cy], built: n.buildT }; });
  R.mcv = { ...mcv, yards: y2.n, cell: y2.cell }; R.resAt = [];
  const tDep = Date.now(); await centre(y2.x, y2.y + 8);
  for (const at of [1, 3, 6, 10, 15, 20, 30]) {
    const wait = at * 1000 - (Date.now() - tDep); if (wait > 0) await p.waitForTimeout(wait);
    await centre(y2.x, y2.y + 8); await shot('dep-' + String(at).padStart(2, '0') + 's', y2.x, y2.y + 8);
    R.resAt.push({ at, wall: Math.round((Date.now() - tDep) / 100) / 10, ...(await p.evaluate(() => GLR.resStats && GLR.resStats())) });
  }
  await p.screenshot({ path: `${out}/${dev}-s${ps}-full-end.png` });
  R.marksNear = await p.evaluate(() => { const l = buildingsOf(G.me).filter((e) => e.type === 'cy'); const n = l[l.length - 1]; return { yard: [n.cx, n.cy], marks: (G.marks || []).map((m, i) => [i, m[1], m.slice(3).map((v) => Math.round(v / CELL))]) }; });
  R.errs = errs.slice(0, 3);
  console.log(JSON.stringify(R));
  await b.close();
})();
