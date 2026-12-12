const { chromium, devices } = require('playwright');
// Round 27 (PRIVATE): checks the iPhone kit package before it goes to Taylor. EMULATED (headless Chromium, iPhone 13 landscape
// profile, the package served over HTTP as the phone gets it). Not a device result: the physical checks stay PENDING.
//   node tools/kit/check-r27.js <http://host:port/> <outDir> [iphone13|iphoneSE]
//  hold-resume: tap the Operator cameo (a real tap) -> about half -> "Lose a Bureau" -> held -> tap the Rifleman cameo -> it
//    trains behind -> "Rebuild Bureau" -> the same item resumes from its saved progress (the kit's record).
//  hold-cancel: the same up to held -> press and hold the Operator cameo (touch pointer events, 0.8 s) -> the kit's record: refund
//    equal to what was paid.
//  late: the Round 25 save loads, the camera goes to the fight, the 30 s measure completes (headless has no GPU: the kit labels
//    it NOT ACTIVE, so this run checks the kit only, not performance).
(async () => {
  const [base, out, devName = 'iphone13'] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const dev = devName === 'iphoneSE' ? devices['iPhone SE landscape'] : devices['iPhone 13 landscape'];
  const b = await chromium.launch();
  let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const page = async () => { const ctx = await b.newContext({ ...dev }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.route(/fonts\.|supabase\.co|fly\.dev/, (r) => r.abort()); return { ctx, p, errs }; };
  const tapCameo = async (p, type) => { await p.waitForSelector(`.cameo[data-type="${type}"]`, { state: 'attached', timeout: 20000 }).catch(async () => { await p.screenshot({ path: `${out}/debug-no-${type}.png` }); }); await p.evaluate((t) => document.querySelector(`.cameo[data-type="${t}"]`).scrollIntoView({ block: 'center' }), type); await p.waitForTimeout(200); await p.tap(`.cameo[data-type="${type}"]`); };
  const toHeld = async (p, tag) => {
    await p.goto(base + 'kit27.html?case=hold');
    await p.waitForFunction(() => window.KIT27 && KIT27.hold && G && G.teams[G.me].faction === 'soviets', null, { timeout: 60000 });
    await tapCameo(p, 'sigop');
    await p.waitForFunction(() => KIT27.state && KIT27.state.progress >= 0.45, null, { timeout: 120000 });
    await p.tap('#k-lose');
    await p.waitForFunction(() => KIT27.state && KIT27.state.heldAt !== null, null, { timeout: 10000 });
    const s = await p.evaluate(() => KIT27.state);
    ok(s.held && s.heldAt > 0.4, `${tag}: "Lose a Bureau" put the Operator on hold at ${(s.heldAt * 100).toFixed(1)}%`);
    return s;
  };
  // hold-resume
  { const { ctx, p, errs } = await page(); const tag = devName + ' hold-resume';
    const s1 = await toHeld(p, tag);
    await p.screenshot({ path: `${out}/${devName}-kit-1-held.png` });
    await tapCameo(p, 'rifle');
    await p.waitForFunction(() => { const r = G.teams[G.me].queues.infantry.find((i) => i.type === 'rifle'); return r && r.progress > 0.3; }, null, { timeout: 30000 });
    const s2 = await p.evaluate(() => KIT27.state);
    ok(s2.held && s2.behind >= 1 && Math.abs(s2.progress - s1.heldAt) < 1e-9, `${tag}: a Rifleman trains behind it; the Operator stays at ${(s2.progress * 100).toFixed(1)}%`);
    await p.screenshot({ path: `${out}/${devName}-kit-2-training-behind.png` });
    await p.tap('#k-build');
    await p.waitForFunction(() => KIT27.state && KIT27.state.resumedFrom !== null && KIT27.state.resumedTo > KIT27.state.resumedFrom + 0.05, null, { timeout: 30000 });
    const s3 = await p.evaluate(() => KIT27.state), txt = await p.evaluate(() => document.body.lastElementChild.innerText || '');
    ok(Math.abs(s3.resumedFrom - s3.heldAt) < 0.02 && s3.inQ, `${tag}: the same item resumed from ${(s3.resumedFrom * 100).toFixed(1)}% (held at ${(s3.heldAt * 100).toFixed(1)}%), now ${(s3.resumedTo * 100).toFixed(1)}%`);
    ok(/Saved progress kept: YES/.test(await p.innerText('#kit27')), `${tag}: the kit box says "Saved progress kept: YES"`);
    await p.screenshot({ path: `${out}/${devName}-kit-3-resumed.png` });
    ok(!errs.length, `${tag}: no page errors ${JSON.stringify(errs.slice(0, 2))}`);
    await ctx.close(); }
  // hold-cancel
  { const { ctx, p, errs } = await page(); const tag = devName + ' hold-cancel';
    await toHeld(p, tag);
    await p.evaluate(() => { const el = document.querySelector('.cameo[data-type="sigop"]'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 9, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); });
    await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('.cameo[data-type="sigop"]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 9 })));
    await p.waitForTimeout(500);
    const c = await p.evaluate(() => KIT27.state.cancels);
    ok(c.length === 1 && c[0].theOne && Math.abs(c[0].back - c[0].paid) < 0.005 && c[0].paid > 50, `${tag}: press and hold cancelled the held Operator; paid $${c[0] && c[0].paid.toFixed(2)}, refunded $${c[0] && c[0].back.toFixed(2)}`);
    { const bx = await p.innerText('#kit27'); ok(/refunded \$[\d.]+ · EQUAL/.test(bx) && !/NOT EQUAL/.test(bx), `${tag}: the kit box says EQUAL`); }
    await p.screenshot({ path: `${out}/${devName}-kit-4-cancelled.png` });
    ok(!errs.length, `${tag}: no page errors ${JSON.stringify(errs.slice(0, 2))}`);
    await ctx.close(); }
  // late
  { const { ctx, p, errs } = await page(); const tag = devName + ' late';
    await p.goto(base + 'kit27.html?case=late');
    await p.waitForFunction(() => window.KIT27 && KIT27.result, null, { timeout: 150000 });
    const r = await p.evaluate(() => KIT27.result);
    console.log(tag, JSON.stringify(r));
    ok(r.units > 100 && r.gameSecs > 5, `${tag}: the save loaded (${r.units} units) and the battle ran ${r.gameSecs.toFixed(1)} s during the 30 s measure`);
    ok(typeof r.fps === 'number' && /Frame rate/.test(r.settings) && (!r.glOn || r.soft) && /SOFTWARE|NOT ACTIVE/.test(await p.innerText('#kit27')), `${tag}: the result and graphics settings are shown ("${r.settings}"); WebGL ${r.glOn ? (r.soft ? 'active, SOFTWARE renderer: labelled by the kit, not a result' : 'active') : 'NOT active: labelled, not a result'}`);
    await p.screenshot({ path: `${out}/${devName}-kit-5-late.png` });
    ok(!errs.length, `${tag}: no page errors ${JSON.stringify(errs.slice(0, 2))}`);
    await ctx.close(); }
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
