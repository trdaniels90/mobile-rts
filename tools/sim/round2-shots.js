// Round 2 review pictures: the real game in the browser (PC size 1366 x 768, the game's own default zoom for that window), staged
// on Copper Bluffs. Every picture is the implemented game, not a mock-up; the mouse pictures use real mouse events.
//   node tools/sim/round2-shots.js <repo> <out dir> [video]      (video: also record the controls as out/controls.webm)
// Headless Chromium draws WebGL in software, so pictures are right but nothing here says anything about speed.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const [root0, out, video] = process.argv.slice(2); const root = path.resolve(root0); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 }, video ? { recordVideo: { dir: out, size: { width: 1366, height: 768 } } } : {}));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => { try { localStorage.setItem('rh-aftermath', 'standard'); } catch (_) {} if (typeof amSetLevel === 'function') amSetLevel('standard'); __ps.mapId = 'bluffs'; __ps.startGame(11); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  const zoom = await p.evaluate(() => {
    for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    for (const e of G.entities) if (e.kind === 'bld') e.hp = e.maxHp = 1e9;
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    const br = G.bridges[0], ux = br.b.x - br.a.x, uy = br.b.y - br.a.y, L = Math.hypot(ux, uy), dx = ux / L, dy = uy / L;
    window.S = { br, dx, dy, mid: { x: (br.a.x + br.b.x) / 2, y: (br.a.y + br.b.y) / 2 }, land: (k, side) => ({ x: br.b.x + dx * (260 + k * 0) - dy * side, y: br.b.y + dy * 260 + dx * side }) };
    S.near = (x, y) => cellCenter(nearestFreeCell(cellOfPos(Math.max(40, Math.min(WORLD - 40, x)), Math.max(40, Math.min(WORLD - 40, y))), 12));
    S.mk = (type, side, n, x, y, gap) => { const out = [], g = gap || 16; for (let i = 0; i < n; i++) { const q = S.near(x + (i % 5) * g, y + Math.floor(i / 5) * g), u = addUnit(UNIT_DEFS[type] ? type : 'rifle', G.teams[side], q.x, q.y); setGuard(u, u.x, u.y); u.staged = false; out.push(u); } return out; };
    S.ff = (s) => { for (let i = 0; i < Math.round(s * 30); i++) __ps.update(1 / 30); };
    S.clear = () => { for (const e of G.entities) if (e.kind === 'unit') e.alive = false; S.ff(0.2); };
    S.wipe = () => { S.clear(); G.aftermath = []; if (typeof amSweep === 'function') amSweep(); G.effects = []; };
    S.me = () => G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team === G.me);
    S.foe = () => G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team !== G.me);
    return __ps.cam.z;
  });
  const shot = async (name, clip) => { await p.waitForTimeout(700); await p.screenshot(Object.assign({ path: path.join(out, name + '.png') }, clip ? { clip } : {})); console.log('shot', name); };
  const ev = (f, a) => p.evaluate(f, a);
  const scr = (x, y) => p.evaluate(([x, y]) => { const r = document.querySelector('canvas').getBoundingClientRect(), s = __ps.w2s(x, y); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
  const boxSel = async () => { const bb = await ev(() => { const r = document.querySelector('canvas').getBoundingClientRect(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const u of S.me()) { const s = __ps.w2s(u.x, u.y); a = Math.min(a, s.x); b = Math.min(b, s.y); c = Math.max(c, s.x); d = Math.max(d, s.y); } return { x0: r.left + a - 18, y0: r.top + b - 22, x1: r.left + c + 18, y1: r.top + d + 14 }; });
    for (let k = 0; k < 4; k++) { await p.mouse.move(bb.x0, bb.y0); await p.waitForTimeout(150); await p.mouse.down(); await p.mouse.move((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, { steps: 4 }); await p.mouse.move(bb.x1, bb.y1, { steps: 4 }); if (await ev(() => __ps.gestureType()) === 'box') break; await p.mouse.up(); await p.waitForTimeout(500); }   // (the page's first press after loading is sometimes missed in headless Chromium: try again)
    return bb; };
  console.log('zoom', zoom, 'video', !!video);
  const open = await ev(() => { const q = { x: S.br.b.x + S.dx * 330, y: S.br.b.y + S.dy * 330 }; return q; });
  const side = (d) => ({ x: open.x, y: open.y + d });

  if (!video && !process.env.UI_ONLY) {   // (UI_ONLY=1: only the control and interface pictures)
    // 1 infantry aftermath -------------------------------------------------------------------------------------------------
    await ev((o) => { const a = S.mk('rifle', 0, 14, o.x - 150, o.y - 20).concat(S.mk('grenadier', 0, 4, o.x - 150, o.y + 40), S.mk('rocket', 0, 4, o.x - 170, o.y + 60)), e = S.mk('rifle', 1, 14, o.x + 110, o.y - 20).concat(S.mk('flamer', 1, 4, o.x + 110, o.y + 40), S.mk('grenadier', 1, 4, o.x + 130, o.y + 60));
      commandAttackMove(a, o.x + 120, o.y); commandAttackMove(e, o.x - 140, o.y); __ps.centerOn(o.x, o.y); S.ff(8); }, open);
    await shot('01a-infantry-fight');
    await ev(() => { S.ff(40); S.clear(); S.ff(4); }); await shot('01b-infantry-aftermath');
    // 2 vehicle aftermath, 5 explosion and burning wreck ---------------------------------------------------------------------
    await ev((o) => { S.wipe(); const a = S.mk('mtank', 0, 8, o.x - 190, o.y - 30, 30).concat(S.mk('ltank', 0, 4, o.x - 190, o.y + 50, 30)), e = S.mk('htank', 1, 8, o.x + 120, o.y - 30, 30).concat(S.mk('v2rl', 1, 2, o.x + 200, o.y + 50, 30));
      commandAttackMove(a, o.x + 120, o.y); commandAttackMove(e, o.x - 160, o.y); S.ff(10); }, open);
    await shot('05a-vehicle-battle-explosions');
    await ev(() => { let n = 0; for (let i = 0; i < 900 && n < 1; i++) { const before = (G.aftermath || []).filter((a) => a.k === 'wreck' && a.burn > 0).length; __ps.update(1 / 30); if ((G.aftermath || []).filter((a) => a.k === 'wreck' && a.burn > 0).length > before) n++; } S.ff(1.2); });
    await shot('05b-burning-wreck');
    await ev(() => { S.ff(30); S.clear(); S.ff(5); }); await shot('02-vehicle-aftermath');
    // 7 Low, Standard, High: the same thirty deaths in the same places -----------------------------------------------------------
    for (const lv of ['low', 'standard', 'high']) {
      await ev(([o, lv]) => { S.wipe(); amSetLevel(lv); const us = S.mk('rifle', 0, 12, o.x - 120, o.y - 40, 18).concat(S.mk('mtank', 0, 6, o.x - 20, o.y - 40, 34), S.mk('rifle', 1, 8, o.x - 110, o.y + 40, 18), S.mk('htank', 1, 4, o.x - 10, o.y + 50, 34));
        const sh = S.mk('arty', 1, 1, o.x + 300, o.y)[0]; for (const u of us) kill(u, sh, 'HE'); sh.alive = false; S.ff(7); }, [open, lv]);
      await shot('07-effects-' + lv);
    }
    await ev(() => { amSetLevel('standard'); S.wipe(); });
    // 3 a large mixed battle, 4 the bridge after sustained fighting, 6 minutes later ------------------------------------------------
    await ev(() => { const { br, dx, dy, mid } = S; const A = ['mtank', 'rifle', 'rifle', 'rocket', 'ltank', 'rifle', 'grenadier', 'arty', 'rifle', 'mtank'], B = ['htank', 'rifle', 'rifle', 'rocket', 'htank', 'rifle', 'flamer', 'grenadier', 'v2rl', 'rifle'];
      window.wave = (n) => { const a = [], e = []; for (let i = 0; i < n; i++) { const c = i % 10, r = Math.floor(i / 10); for (const s of [0, 1]) { const sg = s ? 1 : -1, bx = (s ? br.b.x : br.a.x) + sg * dx * (150 + r * 16), by = (s ? br.b.y : br.a.y) + sg * dy * (150 + r * 16); const q = S.near(bx - dy * (c - 4.5) * 15, by + dx * (c - 4.5) * 15); (s ? e : a).push(addUnit((s ? B : A)[i % 10], G.teams[s], q.x, q.y)); } }
        commandAttackMove(a, br.b.x + dx * 200, br.b.y + dy * 200); commandAttackMove(e, br.a.x - dx * 200, br.a.y - dy * 200); };
      wave(60); __ps.centerOn(mid.x, mid.y); S.ff(14); });
    await shot('03-large-mixed-battle');
    await ev(() => { for (let k = 0; k < 14; k++) { S.ff(6); const a = S.me().length, e = S.foe().length; if (a < 45 || e < 45) wave(Math.max(0, 60 - Math.min(a, e)) >> 1); } });
    await shot('04a-bridge-sustained-fighting');
    await ev(() => { S.clear(); S.ff(6); }); await shot('04b-bridge-after-fighting');
    await ev(() => { S.ff(200); }); await shot('06-several-minutes-later');
    await ev(() => { S.wipe(); });
  }
  // 8 right-click move and attack, 9 the Smart Area Attack rectangle, 10 the assignment --------------------------------------------
  await ev((o) => { S.wipe(); const a = S.mk('mtank', 0, 5, o.x - 230, o.y - 20, 32).concat(S.mk('rifle', 0, 5, o.x - 230, o.y + 30, 18), S.mk('rocket', 0, 4, o.x - 230, o.y + 55, 18));
    const e = S.mk('htank', 1, 4, o.x + 150, o.y - 60, 34).concat(S.mk('rifle', 1, 8, o.x + 140, o.y + 20, 18)); for (const x of e) { x.order.hold = true; x.hp = x.maxHp = x.maxHp * 30; x.cd = 1e9; } __ps.centerOn(o.x, o.y); S.ff(1); }, open);
  if (video) await p.waitForTimeout(1500);
  const bb = await boxSel(); if (!video) await shot('08a-left-drag-box-select'); else { await p.waitForTimeout(1200); console.log('bb', JSON.stringify(bb), 'gesture', await ev(() => __ps.gestureType() + ' own ' + S.me().length + ' dep ' + (document.getElementById('deploying') ? document.getElementById('deploying').hidden : 'none') + ' top ' + (document.elementFromPoint(400, 300) || {}).tagName + '#' + (document.elementFromPoint(400, 300) || {}).id)); }
  await p.mouse.up(); await p.waitForTimeout(400); console.log('first box selected', await ev(() => G.selection.length));
  let q = await scr(open.x - 60, open.y + 100); await p.mouse.move(q.x, q.y, { steps: 6 }); await p.mouse.click(q.x, q.y, { button: 'right' });
  if (!video) await shot('08b-right-click-move'); else await p.waitForTimeout(2500);
  const tg = await ev(() => { const t = S.foe().find((u) => u.type === 'htank'); return { x: t.x, y: t.y }; }); q = await scr(tg.x, tg.y); await p.mouse.move(q.x, q.y, { steps: 6 }); if (!video) await shot('08c-hover-enemy-attack-cursor'); await p.mouse.click(q.x, q.y, { button: 'right' });
  if (!video) await shot('08d-right-click-attack'); else await p.waitForTimeout(2500);
  const fb = await ev(() => { const r = document.querySelector('canvas').getBoundingClientRect(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const u of S.foe()) { const s = __ps.w2s(u.x, u.y); a = Math.min(a, s.x); b = Math.min(b, s.y); c = Math.max(c, s.x); d = Math.max(d, s.y); } return { x0: r.left + a - 24, y0: r.top + b - 28, x1: r.left + c + 24, y1: r.top + d + 20 }; });
  await p.mouse.move(fb.x0, fb.y0, { steps: 5 }); await p.mouse.down({ button: 'right' }); await p.mouse.move((fb.x0 + fb.x1) / 2, (fb.y0 + fb.y1) / 2, { steps: 6 }); await p.mouse.move(fb.x1, fb.y1, { steps: 6 });
  if (!video) await shot('09-smart-area-attack-rectangle'); else await p.waitForTimeout(900);
  await p.mouse.up({ button: 'right' }); await p.waitForTimeout(250);
  if (!video) await shot('10a-area-attack-confirmed-assignment'); else await p.waitForTimeout(1200);
  const asg = await ev(() => S.me().map((u) => u.type + '>' + (u.order.target ? u.order.target.type : u.order.type)).sort().join(' '));
  console.log('assignment', asg, '| said:', await ev(() => JSON.stringify(__ps.areaSaid) + ' sel ' + G.selection.length + ' foes ' + S.foe().length + ' saa ' + JSON.stringify(Object.values(G.saa || {}).map((A) => A.ids.length))));
  await ev(() => { for (const x of S.foe()) { x.hp = x.maxHp = UNIT_DEFS[x.type].hp; x.cd = 0; } });
  if (video) { await p.waitForTimeout(14000); await ev(() => { S.ff(0.1); }); await p.waitForTimeout(6000); }
  else { await ev(() => S.ff(5)); await shot('10b-area-attack-under-way'); }
  // 11 Auto Dispatch, 12 stances, 13 Release, 14 rally reserves, the Mouse option ------------------------------------------------------
  if (!video) {
    const sb = await ev(() => { const s = document.getElementById('sidebar').getBoundingClientRect(); return { x: Math.max(0, s.left - 420), y: 0, width: Math.min(1366, s.width + 420), height: 768 }; });
    const ab = await ev(() => { const s = document.getElementById('autoBtn').getBoundingClientRect(); return { x: Math.max(0, s.left - 60), y: Math.max(0, s.top - 40), width: Math.min(420, 1366 - Math.max(0, s.left - 60)), height: s.height + 80 }; });
    await ev((o) => { S.wipe(); S.mk('mtank', 0, 6, o.x - 200, o.y, 32); S.ff(0.5); }, open);
    await p.keyboard.press('Escape'); await shot('11a-auto-dispatch-off-full-screen'); await shot('11b-auto-dispatch-off', ab);
    await p.click('#autoBtn'); await p.waitForTimeout(300); await shot('11c-auto-dispatch-picker'); await p.click('#autoPick [data-pick="near"]'); await ev(() => { for (const u of S.me()) u.staged = true; S.ff(0.5); }); await shot('11d-auto-dispatch-on', ab);
    console.log('auto label', await ev(() => document.getElementById('autoBtn').innerText.replace(/\s+/g, ' ') + ' | tooltip: ' + document.getElementById('autoBtn').title));
    await p.click('#autoBtn'); await p.waitForTimeout(200); if (await ev(() => { const k = document.getElementById('autoPick'); return k && !k.hidden; })) await p.click('#autoPick [data-pick="off"]'); await ev(() => { G.rules = { noAutoDispatch: true }; S.ff(0.3); }); await shot('11e-auto-dispatch-not-in-this-match', ab); await ev(() => { G.rules = null; S.ff(0.2); });
    // stances
    await ev((o) => { S.wipe(); S.mk('mtank', 0, 6, o.x - 200, o.y, 32); __ps.centerOn(o.x, o.y); S.ff(0.5); }, open); console.log('box', JSON.stringify(await boxSel()), await ev(() => JSON.stringify({ g: __ps.gestureType(), aim: __ps.aimArmed(), pick: !!(document.getElementById('autoPick') && !document.getElementById('autoPick').hidden), n: S.me().length }))); await p.mouse.up(); await p.waitForTimeout(400); console.log('second box selected', await ev(() => G.selection.length + ' own alive ' + S.me().length + ' selectable ' + S.me().filter((u) => !u.inHouse).length + ' time ' + G.t.toFixed(1)));   // (the first six went out with the wave when Auto Dispatch came on) await p.mouse.up(); await p.waitForTimeout(400);
    console.log('errs', JSON.stringify(errs.slice(0, 3)));
    console.log('sel state', await ev(() => { const b = document.querySelector('[data-act="stance"]'); const chain = []; for (let e = b; e && e !== document.body; e = e.parentElement) chain.push((e.id || e.className || e.tagName) + ':' + getComputedStyle(e).display + ':' + (e.hidden ? 'H' : '') + ':' + Math.round(e.getBoundingClientRect().width)); return JSON.stringify({ sel: G.selection.length, chain, paused: G.paused }); }));
    const selClip = await ev(() => { const s = document.querySelector('[data-act="stance"]').parentElement.getBoundingClientRect(); return { x: Math.max(0, s.left - 10), y: Math.max(0, s.top - 10), width: Math.min(1366 - Math.max(0, s.left - 10), s.width + 20), height: s.height + 20 }; });
    await shot('12a-stance-button-full-screen'); await shot('12b-stance-guard', selClip);
    for (const n of ['hold', 'holdfire', 'aggressive']) { await p.click('[data-act="stance"]'); await p.waitForTimeout(250); const t = await ev(() => document.querySelector('[data-act="stance"]').textContent); await shot('12c-stance-' + t.replace(/[^A-Za-z]+/g, '-').toLowerCase(), selClip); }
    await p.click('[data-act="stance"]');
    console.log('stance tooltip', await ev(() => document.querySelector('[data-act="stance"]').title));
    // release: move them by hand, then the button is offered
    q = await scr(open.x - 120, open.y + 90); await p.mouse.click(q.x, q.y, { button: 'right' }); await ev(() => S.ff(3)); await p.waitForTimeout(300);
    await shot('13a-release-button-full-screen'); const relClip = await ev(() => { const s = document.querySelector('[data-act="release"]').parentElement.getBoundingClientRect(); return { x: Math.max(0, s.left - 10), y: Math.max(0, s.top - 10), width: Math.min(1366 - Math.max(0, s.left - 10), s.width + 20), height: s.height + 20 }; });
    await shot('13b-release-button', relClip);
    console.log('release tooltip', await ev(() => document.querySelector('[data-act="release"]').title), '| control before', await ev(() => [...new Set(S.me().map(unitControl))].join()));
    await p.click('[data-act="release"]'); await p.waitForTimeout(300); await shot('13c-after-release', relClip.height ? await ev(() => { const s = document.querySelector('[data-act="stance"]').parentElement.getBoundingClientRect(); return { x: Math.max(0, s.left - 10), y: Math.max(0, s.top - 10), width: Math.min(1366 - Math.max(0, s.left - 10), s.width + 20), height: s.height + 20 }; }) : undefined);
    console.log('control after', await ev(() => [...new Set(S.me().map(unitControl))].join()));
    // rally reserves
    const fac = await ev(() => { S.wipe(); const me = G.teams[G.me], cy = buildingsOf(G.me).find((b) => b.type === 'cy'); let f = buildingsOf(G.me).find((b) => b.type === 'factory');
      if (!f) { for (let d = 3; d < 30 && !f; d++) for (let dy = -d; dy <= d && !f; dy++) for (let dx = -d; dx <= d && !f; dx++) if (canPlace(me, 'factory', cy.cx + dx, cy.cy + dy, 0)) { f = addBuilding('factory', me, cy.cx + dx, cy.cy + dy); f.buildT = 1; } }
      const r = S.near(f.x + 7 * CELL, f.y + 4 * CELL); setRally(f, r.x, r.y); setAuto(me, true); for (let i = 0; i < 6; i++) { spawnUnit(me, 'mtank', f); S.ff(2.5); } S.ff(12); __ps.centerOn((f.x + r.x) / 2, (f.y + r.y) / 2); return { x: f.x, y: f.y, rx: r.x, ry: r.y, ctl: S.me().map(unitControl).join(), orders: S.me().map((u) => u.order.type).join() }; });
    console.log('rally', JSON.stringify(fac));
    q = await scr(fac.x, fac.y); await p.mouse.click(q.x, q.y); await p.waitForTimeout(400); await shot('14a-rally-point-reserves-factory-selected');
    await p.keyboard.press('Escape'); await boxSel(); await p.mouse.up(); await p.waitForTimeout(400); await shot('14b-rally-point-reserves-selected-auto-dispatch-on');
    await ev(() => { S.ff(60); }); await shot('14c-reserves-one-minute-later-still-there');
    console.log('rally later', await ev(() => S.me().map(unitControl).join() + ' ' + S.me().map((u) => u.order.type).join()));
    // the Mouse option
    await p.keyboard.press('Escape'); await ev(() => { const m = document.getElementById('mouseBtn'); let e = m; while (e && e !== document.body) { if (e.hidden) e.hidden = false; e = e.parentElement; } m.scrollIntoView({ block: 'center' }); });
    await shot('15-options-mouse-setting'); console.log('mouse option', await ev(() => document.getElementById('mouseBtn').innerText + ' | ' + document.getElementById('mouseBtn').title));
  }
  console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await ctx.close(); await b.close();
  if (video) { const f = fs.readdirSync(out).find((x) => x.endsWith('.webm')); if (f) console.log('video', path.join(out, f)); }
})().catch((e) => { console.log('ERROR', e.stack); process.exit(1); });
