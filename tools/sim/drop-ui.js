// The drop size the player is shown (round 5), in a browser: an Allied side with an Airfield, Improved Drop tiers and the Airborne
// division; the Paratroopers power's tooltip and the Improved Drop choice in the General Rank panel give the real count, and it matches
// what a drop brings (rank.js paraSquad x transports). Each case with the current rules (A, the default) and with ?drop=24 (B), on an
// emulated iPhone 13 (the panel: a phone has no tooltips) and in a 1440 x 900 browser window with a mouse (the panel and the tooltip).
//   node tools/sim/drop-ui.js <repo> [shots dir]     Ends PASS or FAIL.
const { chromium, devices } = require('playwright');
(async () => {
  const [root, shots] = process.argv.slice(2);
  const b = await chromium.launch();
  let fails = 0;
  const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
  // tier: Improved Drop points spent (0: the free basic drop); air: the Airborne division
  const CASES = [{ tier: 0, air: false, A: '10 soldiers' }, { tier: 2, air: false, A: '16 soldiers' }, { tier: 0, air: true, A: '2 transports × 10 = 20 soldiers' },
    { tier: 1, air: true, A: '2 transports × 13 = 26 soldiers', B: '2 transports × 12 = 24 soldiers' }, { tier: 2, air: true, A: '2 transports × 16 = 32 soldiers', B: '2 transports × 12 = 24 soldiers' }];
  for (const [opt, dev] of [['A', 'phone'], ['B', 'phone'], ['A', 'pc'], ['B', 'pc']]) {
    const p = await (await b.newContext(dev === 'phone' ? { ...devices['iPhone 13 landscape'] } : { viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html' + (opt === 'B' ? '?drop=24' : ''));
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate(() => {
      __ps.startGame(7, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'easy' }]);
      document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove();
      const team = G.teams[G.me];
      for (const t of ['power', 'power', 'power', 'barracks', 'refinery', 'airfield']) { const at = __ps.aiFindSpot(team, t); if (at) { const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; } }
      updatePower(); team.powers.para = POWERS.para.charge;
    });
    await p.waitForTimeout(1500);
    for (const C of CASES) {
      const want = (opt === 'B' && C.B) || C.A;
      const r = await p.evaluate((C) => {
        const team = G.teams[G.me], g = genOf(team);
        g.rank = 5; g.spent.para = C.tier; team.upgrades = team.upgrades || {}; if (C.air) team.upgrades.para2 = true; else delete team.upgrades.para2;
        const drop = paraSquad(team).length * paraPlanes(team);
        // the panel, on the Improved Drop choice
        window.openGeneral(); const tab = document.querySelector('#general [data-tab="3"]'); if (tab) tab.click();
        document.querySelector('#general [data-node="para"]').click();
        const panel = (document.querySelector('#general .gr-now') || {}).textContent || '';
        document.querySelector('#general [data-b="close"]').click();
        return { drop, panel };
      }, C);
      // the tooltip: hover the power's slot in the tray
      let tip = '';
      if (dev === 'pc') {
        await p.mouse.move(5, 5); await p.waitForTimeout(150);
        for (const el of await p.$$('[data-type="pw:para"]')) if (await el.isVisible()) {
          await el.hover(); await p.waitForTimeout(300); tip = await p.evaluate(() => (document.getElementById('sbTip') && !document.getElementById('sbTip').hidden ? document.getElementById('sbTip').textContent : '')); break;
        }
      }
      const n = +want.match(/(\d+) soldiers/)[1], tipOk = dev === 'phone' || tip.includes(want);
      ok(r.drop === n && r.panel.includes(want) && tipOk, `${opt} ${dev}: Improved Drop ${['I (free)', 'II', 'III'][C.tier]}${C.air ? ' + Airborne' : ''}: a drop brings ${r.drop}; panel "${r.panel}"${dev === 'pc' ? `; tooltip ${tip.includes(want) ? 'says ' + want : 'MISSING: ' + JSON.stringify(tip.slice(0, 160))}` : ''}`);
      if (shots && C.tier === 2 && C.air) {
        await p.evaluate(() => { window.openGeneral(); const tab = document.querySelector('#general [data-tab="3"]'); if (tab) tab.click(); document.querySelector('#general [data-node="para"]').click(); });
        await p.waitForTimeout(400); await p.screenshot({ path: `${shots}/drop-panel-${opt}-${dev}.png` });
        await p.evaluate(() => document.querySelector('#general [data-b="close"]').click());
      }
    }
    ok(!errs.length, `${opt} ${dev}: no page errors${errs.length ? ' ' + errs.slice(0, 2).join(' | ') : ''}`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
