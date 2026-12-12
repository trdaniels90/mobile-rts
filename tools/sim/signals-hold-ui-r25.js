const { chromium, devices } = require('playwright');
// Round 25 (PRIVATE): the Signals Operator hold (round 24, world.js opHeld) in the rendered UI. EMULATED: headless Chromium, a
// desktop window (1366 x 768) and an emulated iPhone 13 (landscape). A skirmish as the Soviets on the default map (the computer
// switched off); the test places a Tech Center, Barracks and two Signals Bureaus finished beside the yard, four Operators standing.
//   node tools/sim/signals-hold-ui-r25.js <repo> <outDir>
//  desktop: queue Operator x3 and a Rifleman; the first Operator trained to about half; one Bureau destroyed.
//    1-held: the Infantry tab: the Operator cameo ON HOLD with its progress, the Rifleman training; the Bureau plate.
//    2-training: later, the Rifleman further on, the held Operator's progress unchanged.
//    right click on the Operator cameo (the sidebar's cancel): the last queued Operator is cancelled, refunded exactly its paid.
//    3-resumed: a Bureau placed again: the held Operators train (the half-trained one first); the plate.
//  iphone: queue an Operator and a Rifleman, the Operator to about half, one Bureau destroyed: 1-held; then press and hold the
//    Operator cameo (cancel): the half-trained Operator refunded exactly what was paid: 2-cancelled; a new Operator queued
//    (held), a Bureau placed again: 3-resumed.
(async () => {
  const root = require('path').resolve(process.argv[2]), out = process.argv[3];
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  for (const dev of ['desktop', 'iphone']) {
    const ctxOpts = dev === 'desktop' ? { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 } : { ...devices['iPhone 13 landscape'] };
    const ctx = await b.newContext(ctxOpts);
    await ctx.addInitScript(() => { try { localStorage.setItem('ps-faction', 'soviets'); localStorage.setItem('ps-diff', 'easy'); } catch (_) {} });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html');
    const tap = (sel) => (dev === 'iphone' ? p.tap(sel) : p.click(sel));
    await tap('#startBtn'); await p.selectOption('#maps select[data-slot="0"][data-k="faction"]', 'soviets'); await p.waitForTimeout(300); await tap('#maps [data-map-go]');
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 30000 });
    console.log(dev, 'faction', await p.evaluate(() => G.teams.map((t) => t.faction)));
    const setup = await p.evaluate((dev) => {
      const T = G.teams[G.me], F = G.teams.find((t) => t !== T);
      F.isAI = false; F.auto = false; T.auto = false;
      const cy = buildingsOf(T.id).find((x) => x.type === 'cy');
      const spot = (type, d0) => { for (let d = d0; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue; if (canPlace(T, type, cy.cx + dx, cy.cy + dy, 1)) return [cy.cx + dx, cy.cy + dy]; } };
      const put = (type, d0) => { const q = spot(type, d0 || 3); const x = addBuilding(type, T, q[0], q[1]); x.buildT = 1; updatePower(); return x; };
      for (let i = 0; i < 4; i++) put('power', 5);
      for (const k of ['barracks', 'refinery', 'dome', 'tech']) if (!buildingsOf(T.id).some((x) => x.type === k)) put(k, 4);
      const b1 = put('sigbureau', 2), b2 = put('sigbureau', 2);
      for (let i = 0; i < 4; i++) { const u = addUnit('sigop', T, b1.x - 30 + i * 16, b1.y + 44); u.sig = { st: 'on', t: 0 }; }
      T.credits = 50000;
      const q = dev === 'desktop' ? ['sigop', 'sigop', 'sigop', 'rifle', 'rifle', 'rifle'] : ['sigop', 'rifle', 'rifle', 'rifle'];
      const r = q.map((t) => startProduction(T, t));
      window.__R25 = { b1: b1.id, b2: b2.id };
      return { r, ops: unitsOf(T.id).filter((u) => u.type === 'sigop').length };
    }, dev);
    ok(setup.r.every((x) => x === null) && setup.ops === 4, `${dev}: set up, queue accepted (${setup.r})`);
    await p.waitForFunction(() => { const q = G.teams[G.me].queues.infantry[0]; return q && q.type === 'sigop' && q.progress >= 0.45; }, null, { timeout: 120000 });
    await p.evaluate(() => { kill(G.byId.get(window.__R25.b2)); });
    await tap('[data-tab="infantry"]').catch(() => {});
    await p.waitForTimeout(1500);
    const frame = () => p.evaluate(() => { const b1 = G.byId.get(window.__R25.b1); if (b1) UIBridge.lookAt(b1.x + 60, b1.y + 20); const el = document.querySelector('.cameo[data-type="sigop"]'); if (el) el.scrollIntoView({ block: 'center' }); }).then(() => p.waitForTimeout(400));
    const state = () => p.evaluate(() => {
      const T = G.teams[G.me], q = T.queues.infantry, b1 = G.byId.get(window.__R25.b1);
      const cam = document.querySelector('.cameo[data-type="sigop"]'), rif = document.querySelector('.cameo[data-type="rifle"]');
      const st = (el) => el ? { st: (el.querySelector('.st') || {}).textContent || el.textContent.trim().slice(0, 40), p: getComputedStyle(el.querySelector('.clock') || el).getPropertyValue('--p'), cls: el.className } : null;
      return { q: q.map((i) => [i.type, Math.round(i.progress * 1000) / 1000, Math.round(i.spent * 100) / 100, opHeld(T, i)]), plate: b1 ? incLabel(b1) : null, sigop: st(cam), rifle: st(rif), credits: Math.round(T.credits * 100) / 100,
        ops: unitsOf(T.id).filter((u) => u.type === 'sigop').length };
    });
    const s1 = await state();
    await frame(); await p.screenshot({ path: `${out}/${dev}-1-held.png` });
    console.log(dev, 'held', JSON.stringify(s1));
    ok(s1.q[0][0] === 'sigop' && s1.q[0][3] && s1.sigop && /ON HOLD/.test(s1.sigop.st), `${dev}: the Operator cameo says ON HOLD; held at ${s1.q[0][1]} ($${s1.q[0][2]} paid)`);
    ok(+s1.sigop.p > 0.4, `${dev}: the held Operator's progress is visible on its cameo (--p ${s1.sigop.p})`);
    ok(s1.plate && /held in the queue/.test(s1.plate.main), `${dev}: Bureau plate "${s1.plate && s1.plate.main}" ${s1.plate && s1.plate.sub}`);
    await p.waitForFunction(() => { const r = G.teams[G.me].queues.infantry.find((i) => i.type === 'rifle'); return !r || r.progress > 0.5; }, null, { timeout: 60000 });
    const s2 = await state();
    if (dev === 'desktop') await frame(); await p.screenshot({ path: `${out}/${dev}-2-training.png` });
    console.log(dev, 'training', JSON.stringify(s2));
    ok(s2.q[0][1] === s1.q[0][1] && s2.q[0][2] === s1.q[0][2], `${dev}: while the Rifleman trains the held Operator stays at ${s2.q[0][1]} ($${s2.q[0][2]})`);
    ok(s2.ops === 4, `${dev}: the four standing Operators are alive (${s2.ops})`);
    // cancel through the sidebar
    const sigs = s2.q.filter((i) => i[0] === 'sigop'), paid = sigs[sigs.length - 1][2], c0 = await p.evaluate(() => G.teams[G.me].credits);
    if (dev === 'desktop') await p.click('.cameo[data-type="sigop"]', { button: 'right' });
    else { const box = await p.locator('.cameo[data-type="sigop"]').boundingBox(); await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
      await p.evaluate(() => { const el = document.querySelector('.cameo[data-type="sigop"]'); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); });
      await p.waitForTimeout(800); await p.evaluate(() => { const el = document.querySelector('.cameo[data-type="sigop"]'); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }); }
    await p.waitForTimeout(300);
    const c1 = await p.evaluate(() => G.teams[G.me].credits), s3 = await state();
    // (credits also move by the Rifleman's training meanwhile: measure the refund from the queue's own record)
    const refunded = Math.round((sigs.reduce((a, i) => a + i[2], 0) - s3.q.filter((i) => i[0] === 'sigop').reduce((a, i) => a + i[2], 0)) * 100) / 100;
    console.log(dev, 'cancel', JSON.stringify({ paid, refunded, credits: [Math.round(c0 * 100) / 100, Math.round(c1 * 100) / 100], q: s3.q }));
    ok(s3.q.filter((i) => i[0] === 'sigop').length === sigs.length - 1 && Math.abs(refunded - paid) < 0.01, `${dev}: sidebar cancel removed one Operator, refunded $${refunded} = paid $${paid}`);
    if (dev === 'iphone') await frame(); await p.screenshot({ path: `${out}/${dev}-2-cancelled.png` });
    if (dev === 'iphone') { const r = await p.evaluate(() => startProduction(G.teams[G.me], 'sigop')); ok(r === 'limit', `iphone: a new Operator order at the cap is refused (${r})`); }
    // capacity back: a Bureau placed again
    await p.evaluate(() => { const T = G.teams[G.me], cy = buildingsOf(T.id).find((x) => x.type === 'cy');
      for (let d = 2; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue; if (canPlace(T, 'sigbureau', cy.cx + dx, cy.cy + dy, 1)) { const x = addBuilding('sigbureau', T, cy.cx + dx, cy.cy + dy); x.buildT = 1; updatePower(); return; } } });
    if (dev === 'iphone') { await p.waitForTimeout(300); const r = await p.evaluate(() => startProduction(G.teams[G.me], 'sigop')); ok(r === null, `iphone: with a Bureau back a new Operator order is accepted (${r})`); }
    await p.waitForTimeout(2500);
    const s4 = await state();
    await frame(); await p.screenshot({ path: `${out}/${dev}-3-resumed.png` });
    console.log(dev, 'resumed', JSON.stringify(s4));
    ok(s4.q.length && s4.q.find((i) => i[0] === 'sigop') && !s4.q.find((i) => i[0] === 'sigop')[3] && s4.q.find((i) => i[0] === 'sigop')[1] > (dev === 'desktop' ? s1.q[0][1] : 0) && !/ON HOLD/.test(s4.sigop.st), `${dev}: capacity back: the Operator trains again (${JSON.stringify(s4.q[0])}), cameo "${s4.sigop.st}"; plate "${s4.plate.main}"`);
    ok(!errs.length, `${dev}: no page errors ${JSON.stringify(errs.slice(0, 3))}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
