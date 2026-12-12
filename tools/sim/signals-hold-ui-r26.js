const { chromium, devices } = require('playwright');
// Round 26 (PRIVATE): the Signals Operator cameo when held, polished for phones (style.css: ON HOLD on one line, the saved progress
// as a bar under it). EMULATED: headless Chromium, the game's normal zoom: desktop (1366 x 768), iPhone 13 landscape, iPhone SE
// landscape. A skirmish as the Soviets on the default map, the computer switched off; the test places a Tech Center, Barracks and two
// Signals Bureaus, finished, and four Operators standing, set up. The first Operator is trained to about half, then a Bureau destroyed.
//   node tools/sim/signals-hold-ui-r26.js <repo> <outDir>
// On each screen: ON HOLD on one line inside the cameo, the bar visible (its width the saved progress, not under the label or the
// name), checked from the page's own layout.
//  cancel (phones): queue an Operator; held (a Rifleman queued behind it); a press and hold on the Operator cameo (the phone's cancel, ui.js: 550 ms, by
//    touch): the half-trained Operator refunded exactly what was paid (the queue's record and the cash).
//  resume (every screen): queue an Operator; held (three Riflemen queued behind it); the Rifleman trains behind it while it keeps its progress; a Bureau
//    placed again: the same queue item (the same object) goes on from its saved progress.
// Screenshots: <screen>-<check>-<state>.png.
(async () => {
  const root = require('path').resolve(process.argv[2]), out = process.argv[3];
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  let fails = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const SCREENS = { desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 }, iphone13: devices['iPhone 13 landscape'], iphoneSE: devices['iPhone SE landscape'] };
  const runs = [];
  for (const s of Object.keys(SCREENS)) { if (s !== 'desktop') runs.push([s, 'cancel']); runs.push([s, 'resume']); }
  for (const [scr, check] of runs.filter(([s, c]) => !process.env.ONLY || process.env.ONLY === s + ' ' + c)) {
    const phone = scr !== 'desktop', tag = `${scr} ${check}:`;
    const ctx = await b.newContext({ ...SCREENS[scr] });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html');
    const tap = (sel) => (phone ? p.tap(sel) : p.click(sel));
    await tap('#startBtn'); await p.selectOption('#maps select[data-slot="0"][data-k="faction"]', 'soviets'); await p.waitForTimeout(300); await tap('#maps [data-map-go]');
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 30000 });
    const zoom0 = await p.evaluate(() => G.teams[G.me].faction);
    const setup = await p.evaluate((check) => {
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
      const q = ['sigop'];
      const r = q.map((t) => startProduction(T, t));
      window.__R26 = { b1: b1.id, b2: b2.id, item: T.queues.infantry[0] };
      return { r, ops: unitsOf(T.id).filter((u) => u.type === 'sigop').length, f: T.faction };
    }, check);
    ok(setup.f === 'soviets' && setup.r.every((x) => x === null) && setup.ops === 4, `${tag} set up as the Soviets, queue accepted`);
    await p.waitForFunction(() => { const q = G.teams[G.me].queues.infantry[0]; return q && q.type === 'sigop' && q.progress >= 0.45; }, null, { timeout: 120000 });
    // the Bureau lost, then Riflemen queued behind the held Operator (queued now so that they cannot finish before it is held)
    const rq = await p.evaluate((n) => { kill(G.byId.get(window.__R26.b2)); const T = G.teams[G.me]; return Array.from({ length: n }, () => startProduction(T, 'rifle')); }, check === 'cancel' ? 1 : 3);
    ok(rq.every((x) => x === null), `${tag} Bureau destroyed; Riflemen queued behind the Operator`);
    if (await p.locator('[data-tab="infantry"]').first().isVisible()) await tap('[data-tab="infantry"]');   // (phones: no tabs, one strip)
    await p.waitForTimeout(800);
    const frame = () => p.evaluate(() => { const b1 = G.byId.get(window.__R26.b1); if (b1) UIBridge.lookAt(b1.x + 60, b1.y + 20); const el = document.querySelector('.cameo[data-type="sigop"]'); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); }).then(() => p.waitForTimeout(400));
    const shot = async (st) => { await frame(); await p.screenshot({ path: `${out}/${scr}-${check}-${st}.png` }); };
    // the held cameo's layout: label on one line inside the cameo; the bar (.clock::after) visible, as wide as the saved progress,
    // clear of the label and the name
    const layout = () => p.evaluate(() => {
      const el = document.querySelector('.cameo[data-type="sigop"]'), st = el.querySelector('.st'), nm = el.querySelector('.nm'), clock = el.querySelector('.clock');
      const r = el.getBoundingClientRect(), sr = st.getBoundingClientRect(), nr = nm.getBoundingClientRect(), cs = getComputedStyle(st);
      const a = getComputedStyle(clock, '::after'), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
      const bt = parseFloat(a.top), bh = parseFloat(a.height), bw = parseFloat(a.width), cr = clock.getBoundingClientRect();
      const bar = { top: cr.top + bt, bottom: cr.top + bt + bh, w: bw, h: bh, full: cr.width };
      return { text: st.textContent, cls: el.className, cameo: [Math.round(r.width), Math.round(r.height)], label: [Math.round(sr.width), Math.round(sr.height)], lines: Math.round(sr.height / lh),
        fits: st.scrollWidth <= st.clientWidth + 1 && sr.left >= r.left - 0.5 && sr.right <= r.right + 0.5, font: cs.fontSize,
        bar: { shown: a.content !== 'none' && a.display !== 'none' && bh >= 2 && a.backgroundColor !== 'rgba(0, 0, 0, 0)', h: bh, frac: Math.round(bw / (parseFloat(getComputedStyle(clock, '::before').width) || cr.width) * 1000) / 1000, top: Math.round(bt),
          clearOfLabel: bar.top >= sr.bottom - 0.5 || bar.bottom <= sr.top + 0.5, clearOfName: bar.bottom <= nr.top + 0.5, inside: bar.top >= r.top && bar.bottom <= r.bottom },
        p: +getComputedStyle(clock).getPropertyValue('--p') };
    });
    const q = () => p.evaluate(() => { const T = G.teams[G.me]; return { q: T.queues.infantry.map((i) => ({ t: i.type, p: Math.round(i.progress * 1000) / 1000, spent: Math.round(i.spent * 100) / 100, held: opHeld(T, i), same: i === window.__R26.item })), credits: T.credits, zoom: null }; });
    const L = await layout(), Q1 = await q();
    console.log(tag, 'held', JSON.stringify(L), JSON.stringify(Q1.q));
    ok(Q1.q[0].same && Q1.q[0].held && /ON HOLD/.test(L.text), `${tag} the Operator is held, cameo "${L.text}"`);
    ok(L.lines === 1 && L.fits, `${tag} ON HOLD on one line inside the cameo (cameo ${L.cameo.join('x')}, label ${L.label.join('x')}, ${L.font})`);
    ok(L.bar.shown && L.bar.inside && L.bar.clearOfLabel && L.bar.clearOfName && Math.abs(L.bar.frac - Q1.q[0].p) < 0.02, `${tag} saved-progress bar visible under the label: ${L.bar.h}px high, ${Math.round(L.bar.frac * 100)}% wide = progress ${Q1.q[0].p}`);
    await shot('1-held');
    if (check === 'cancel') {
      const paid = Q1.q[0].spent, c0 = Q1.credits;
      // the phone's cancel: press and hold the cameo (touch pointer events on the cameo for 0.8 s)
      // (the refund read at the cancel itself: the Operators earn and the Rifleman spends meanwhile)
      await p.evaluate(() => { const f = cancelProduction; window.__cx = []; cancelProduction = function (team, type) { const q = team.queues.infantry || [], it = [...q].reverse().find((i) => i.type === type), c0 = team.credits;
        const r = f.apply(this, arguments); window.__cx.push({ type, spent: it ? it.spent : null, same: it === window.__R26.item, delta: team.credits - c0 }); return r; }; });
      await p.evaluate(() => { const el = document.querySelector('.cameo[data-type="sigop"]'), r = el.getBoundingClientRect(), o = { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        window.__pd = performance.now(); el.dispatchEvent(new PointerEvent('pointerdown', o)); });
      await p.waitForTimeout(800);
      const Q2 = await p.evaluate(() => { const el = document.querySelector('.cameo[data-type="sigop"]'), T = G.teams[G.me]; el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 7 }));
        return { q: T.queues.infantry.map((i) => ({ t: i.type, spent: Math.round(i.spent * 100) / 100 })), credits: T.credits }; });
      const cx = await p.evaluate(() => window.__cx);
      console.log(tag, 'cancel', JSON.stringify({ paid, cx, q: Q2.q }));
      ok(!Q2.q.some((i) => i.t === 'sigop') && cx.length === 1 && cx[0].same, `${tag} press and hold cancelled the held Operator (one cancel, the held item)`);
      ok(Math.abs(cx[0].delta - paid) < 0.005, `${tag} refund $${cx[0].delta.toFixed(2)} = paid $${paid.toFixed(2)}`);
      await shot('2-cancelled');
    } else {
      // training behind it
      await p.waitForFunction(() => { const r = G.teams[G.me].queues.infantry.find((i) => i.type === 'rifle'); return r && r.progress > 0.5; }, null, { timeout: 60000 });
      const L2 = await layout(), Q2 = await q();
      console.log(tag, 'behind', JSON.stringify(L2.bar), JSON.stringify(Q2.q));
      const r = Q2.q.find((i) => i.t === 'rifle');
      ok(Q2.q[0].same && Q2.q[0].held && Q2.q[0].p === Q1.q[0].p && Q2.q[0].spent === Q1.q[0].spent && r && r.p >= 0.5, `${tag} a Rifleman trains behind it (${r && r.p}) while it keeps ${Q2.q[0].p} ($${Q2.q[0].spent})`);
      ok(L2.bar.shown && Math.abs(L2.bar.frac - Q1.q[0].p) < 0.02 && L2.lines === 1, `${tag} its bar still shows the saved ${Math.round(L2.bar.frac * 100)}%`);
      await shot('2-training-behind');
      if (phone) {   // (the phone strip is short: the Rifleman's cameo, scrolled to, in a second picture)
        await p.evaluate(() => document.querySelector('.cameo[data-type="rifle"]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
        await p.screenshot({ path: `${out}/${scr}-${check}-2-training-behind-rifle.png` });
      }
      // a Bureau placed again: the same item goes on from its saved progress
      const saved = Q1.q[0].p;
      const R = await p.evaluate(() => { const T = G.teams[G.me], cy = buildingsOf(T.id).find((x) => x.type === 'cy');
        for (let d = 2; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
          if (canPlace(T, 'sigbureau', cy.cx + dx, cy.cy + dy, 1)) { const x = addBuilding('sigbureau', T, cy.cx + dx, cy.cy + dy); x.buildT = 1; updatePower(); return true; } } return false; });
      await p.waitForFunction(() => { const i = window.__R26.item; return i.progress > 0.5 && !opHeld(G.teams[G.me], i); }, null, { timeout: 30000 }).catch(() => {});
      const first = await p.evaluate(() => { const i = window.__R26.item; return { p: Math.round(i.progress * 1000) / 1000, inQ: G.teams[G.me].queues.infantry.includes(i) }; });
      await p.waitForTimeout(1200);
      const L3 = await layout(), Q3 = await q();
      console.log(tag, 'resumed', JSON.stringify({ first, text: L3.text, bar: L3.bar }), JSON.stringify(Q3.q));
      const it = Q3.q.find((i) => i.same);
      ok(R && first.inQ && it && !it.held && it.p > saved && first.p - saved < 0.1, `${tag} with a Bureau back the same queue item goes on from ${saved} (${first.p}, then ${it && it.p})`);
      ok(!/ON HOLD/.test(L3.text), `${tag} the cameo no longer says ON HOLD ("${L3.text}")`);
      await shot('3-resumed');
    }
    ok(!errs.length, `${tag} no page errors ${JSON.stringify(errs.slice(0, 2))}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
