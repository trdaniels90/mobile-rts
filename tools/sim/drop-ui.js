// The drop size the player is shown (round 5; round 6: now and after the next tier), in a browser: an Allied side with an Airfield,
// Improved Drop tiers and the Airborne division; the Paratroopers power's tooltip and the Improved Drop choice in the General Rank panel
// give the real count, and it matches what a drop brings (rank.js paraSquad x transports). Each case with the playtest rule (B, 24: the
// page's default, no ?drop) and the rule before (A, 32: ?drop=32), on an emulated iPhone 13 (the panel: a phone has no tooltips) and in a
// 1440 x 900 browser window with a mouse (the panel and the tooltip).
//   node tools/sim/drop-ui.js <repo> [shots dir]     Ends PASS or FAIL.
const { chromium, devices } = require('playwright');
(async () => {
  const [root, shots] = process.argv.slice(2);
  const b = await chromium.launch();
  let fails = 0;
  const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
  // tier: Improved Drop points spent (0: the free basic drop); air: the Airborne division
  const CASES = [{ tier: 0, air: false, A: '10 → 13 soldiers; with Airborne 20 → 26', B: '10 → 13 soldiers; with Airborne 20 → 22' },
    { tier: 1, air: false, A: '13 → 16 soldiers; with Airborne 26 → 32', B: '13 → 16 soldiers; with Airborne 22 → 24' },
    { tier: 2, air: false, A: '16 soldiers; with Airborne 32', B: '16 soldiers; with Airborne 24' },
    { tier: 0, air: true, A: '20 → 26 soldiers with Airborne (2 transports × 10 → × 13)', B: '20 → 22 soldiers with Airborne (2 transports × 10 → × 11)' },
    { tier: 1, air: true, A: '26 → 32 soldiers with Airborne (2 transports × 13 → × 16)', B: '22 → 24 soldiers with Airborne (2 transports × 11 → × 12)' },
    { tier: 2, air: true, A: '32 soldiers with Airborne (2 transports × 16), the most', B: '24 soldiers with Airborne (2 transports × 12), the most' }];
  const DESC = { A: 'With the Airborne division (two transports): 20 / 26 / 32 (10 / 13 / 16 each).', B: 'With the Airborne division (two transports): 20 / 22 / 24 (10 / 11 / 12 each).' };
  for (const [opt, dev] of [['A', 'phone'], ['B', 'phone'], ['A', 'pc'], ['B', 'pc']]) {
    const p = await (await b.newContext(dev === 'phone' ? { ...devices['iPhone 13 landscape'] } : { viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html' + (opt === 'A' ? '?drop=32' : ''));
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
      const want = C[opt];
      const r = await p.evaluate((C) => {
        const team = G.teams[G.me], g = genOf(team);
        g.rank = 5; g.spent.para = C.tier; team.upgrades = team.upgrades || {}; if (C.air) team.upgrades.para2 = true; else delete team.upgrades.para2;
        const drop = paraSquad(team).length * paraPlanes(team);
        // the panel, on the Improved Drop choice
        window.openGeneral(); const tab = document.querySelector('#general [data-tab="3"]'); if (tab) tab.click();
        document.querySelector('#general [data-node="para"]').click();
        const panel = (document.querySelector('#general .gr-now') || {}).textContent || '', desc = (document.querySelector('#general .gr-ddesc') || {}).textContent || '';
        document.querySelector('#general [data-b="close"]').click();
        return { drop, panel, desc, rule: G.drop };
      }, C);
      // the tooltip: hover the power's slot in the tray
      let tip = '';
      if (dev === 'pc') {
        await p.mouse.move(5, 5); await p.waitForTimeout(150);
        for (const el of await p.$$('[data-type="pw:para"]')) if (await el.isVisible()) {
          await el.hover(); await p.waitForTimeout(300); tip = await p.evaluate(() => (document.getElementById('sbTip') && !document.getElementById('sbTip').hidden ? document.getElementById('sbTip').textContent : '')); break;
        }
      }
      const n = +want.match(/\d+/)[0], tipOk = dev === 'phone' || tip.includes(want);
      ok(r.drop === n && r.panel.includes(want) && tipOk && r.desc.includes(DESC[opt]) && r.rule === (opt === 'A' ? '32' : '24'), `${opt} ${dev}: Improved Drop ${['I (free)', 'II', 'III'][C.tier]}${C.air ? ' + Airborne' : ''}: rule ${r.rule}; a drop brings ${r.drop}; description ${r.desc.includes(DESC[opt]) ? 'right' : 'WRONG'}; panel "${r.panel}"${dev === 'pc' ? `; tooltip ${tip.includes(want) ? 'says ' + want : 'MISSING: ' + JSON.stringify(tip.slice(0, 160))}` : ''}`);
      if (shots && C.tier === 1 && C.air) {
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
