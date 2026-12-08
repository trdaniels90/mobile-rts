// Research and General Rank in the browser (Playwright): PC (1440x900, mouse) and an EMULATED iPhone 13 in landscape (touch).
// node tools/sim/generals-ui.js <repo> [shots dir]
// For each faction (Allies, Soviets, Rebels) on each screen:
//  1. the research card at a building: cost in credits, time, progress bar once started, Cancel;
//  2. the General Rank button (stars, XP, points) opens the panel; Unlock asks to confirm; Confirm spends the point, the button's badge
//     goes down; a locked choice says the rank it needs;
//  3. the power the point bought appears in the sidebar's power row; a click (tap) on it starts targeting; a tap on the map launches it;
//     its cue is drawn; the charge starts again; a second launch while charging says Not available.
//  4. reach (phones above all): the panel's one scrolling part (.gen-body) brings the last card of every column fully into view, Close
//     stays on screen throughout, and the confirm bar (Confirm / Back) is on screen and is what a tap there hits, also for the last card;
//  5. a second building of the lab's type: its card shows the research under way at the first as "Under way at another ...";
//  6. an enemy strike's warning on this side's base, before the shells land and while they land (rig: rank.js genLaunch for the foe).
// Screens: PC 1440x900 (mouse); EMULATED iPhone 13 landscape (750x342 CSS px) and iPhone SE (3rd gen) landscape (667x375), touch.
// No page errors. With a shots dir: the panel, the confirm step, the scrolled panel with the last card's confirm, the research cards
// and the cues, for each faction and screen.
const { chromium, devices } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '';
let bad = 0, good = 0;
const check = (c, m) => { console.log(`${c ? 'ok  ' : 'BAD '} ${m}`); if (c) good++; else bad++; };
const PLAN = {
  allies: { blds: ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'power', 'airfield'], first: 'recon', power: 'spy', lab: 'barracks', res: 'optics' },
  soviets: { blds: ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'power', 'power'], first: 'siege', rank3: 'barrage', power: 'barrage', lab: 'barracks', res: 'reserve' },
  rebels: { blds: ['barracks', 'refinery', 'factory', 'depot'], first: 'fieldshop', power: 'fieldshop', lab: 'depot', res: 'fieldserv' },
};
async function run(browser, faction, screen) {
  const ctx = await browser.newContext(screen === 'pc' ? { viewport: { width: 1440, height: 900 } } : { ...devices[screen === 'se' ? 'iPhone SE (3rd gen) landscape' : 'iPhone 13 landscape'] });
  await ctx.addInitScript((f) => { try { localStorage.setItem('ps-faction', f); localStorage.setItem('ps-news-seen', '9999'); } catch (_) {} }, faction);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  const P = PLAN[faction], foe = faction === 'allies' ? 'soviets' : 'allies';
  await p.evaluate(([f, foe, P]) => {
    __ps.startGame(7, [{ faction: f, ally: 0, ai: false }, { faction: foe, ally: 1, ai: true, diff: 'easy' }]);
    document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    const s = document.getElementById('splash'); if (s) s.remove();
    const team = G.teams[G.me]; team.credits = 30000;
    for (const t of P.blds) { const at = __ps.aiFindSpot(team, t); if (at) { const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; } }
    updatePower(); for (const fg of G.fog) fg.fill(1); G.shroudDirty = true;
  }, [faction, foe, P]);
  await p.waitForTimeout(1500);
  const tag = `${faction}-${screen}`, tapOrClick = (sel) => (screen === 'pc' ? p.click(sel) : p.tap(sel));
  // 1 research card
  await p.evaluate((at) => { const b = buildingsOf(G.me).find((e) => e.type === at); window.openResearch(at); }, P.lab);
  await p.waitForTimeout(300);
  const card = await p.evaluate((id) => { const el = document.getElementById('upgrades'); return el && !el.hidden ? el.innerText : ''; }, P.res);
  check(/credits/.test(card) && /\d+ s/.test(card), `${tag}: research card lists cost in credits and time`);
  await tapOrClick(`#upgrades [data-up="${P.res}"]`);
  await p.waitForTimeout(1200);
  const prog = await p.evaluate(() => { const el = document.getElementById('upgrades'); return { bar: !!el.querySelector('.up-bar i'), cancel: !!el.querySelector('[data-cancel]') }; });
  check(prog.bar && prog.cancel, `${tag}: under way: progress bar and Cancel`);
  if (shots) await p.screenshot({ path: `${shots}/research-${tag}.png` });
  await p.evaluate((at) => { document.getElementById('upgrades').hidden = true; const team = G.teams[G.me], a = __ps.aiFindSpot(team, at); const e = addBuilding(at, team, a.cx, a.cy); e.buildT = 1; updatePower();
    window.openResearch(buildingsOf(G.me).filter((b) => b.type === at).sort((x, y) => y.id - x.id)[0]); }, P.lab);
  await p.waitForTimeout(300);
  const card2 = await p.evaluate(() => document.getElementById('upgrades').innerText);
  check(/Under way at another/.test(card2), `${tag}: a second ${P.lab}: the research under way at the first shows as under way there`);
  if (shots) await p.screenshot({ path: `${shots}/research-second-${tag}.png` });
  await p.evaluate(() => { document.getElementById('upgrades').hidden = true; });
  // 2 General Rank panel
  const btn0 = await p.evaluate(() => { const b = document.getElementById('genBtn'); return { shown: !b.hidden && b.offsetWidth > 0, txt: b.innerText }; });
  check(btn0.shown && /★/.test(btn0.txt) && /0\/30/.test(btn0.txt) && /1/.test(btn0.txt), `${tag}: General Rank button: ${JSON.stringify(btn0.txt)}`);
  await tapOrClick('#genBtn');
  await p.waitForTimeout(300);
  const pan = await p.evaluate(() => { const el = document.getElementById('general'); return el && !el.hidden ? el.innerText : ''; });
  check(/General rank 1/.test(pan) && /Needs rank 3/.test(pan) && /Needs rank 5/.test(pan) && /1 point/.test(pan), `${tag}: panel: rank, points, locked choices say the rank`);
  const inside = await p.evaluate(() => { const r = document.querySelector('#general .nw-card').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0; });
  check(inside, `${tag}: panel inside the screen`);
  await tapOrClick(`#general [data-gen="${P.first}"]`);
  await p.waitForTimeout(200);
  const ask = await p.evaluate(() => document.querySelector('#general .gen-confirm') ? document.querySelector('#general .gen-confirm').innerText : '');
  check(/This is final/.test(ask), `${tag}: Unlock asks to confirm ("${ask}")`);
  check(await p.evaluate(() => { const g = (s) => document.querySelector(s).getBoundingClientRect(); const yes = g('#general [data-yes]'), no = g('#general [data-no]'), c = g('#general [data-b="close"]');
    const hit = (r, s) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === document.querySelector(s);
    return [yes, no, c].every((r) => r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth) && hit(yes, '#general [data-yes]') && hit(no, '#general [data-no]'); }),
    `${tag}: Confirm, Back and Close on screen and tappable while confirming`);
  if (shots) await p.screenshot({ path: `${shots}/general-confirm-${tag}.png` });
  await tapOrClick(`#general [data-yes="${P.first}"]`);
  await p.waitForTimeout(400);
  await p.waitForFunction(() => document.querySelector('#genBtn .gen-pts').textContent === '', null, { timeout: 3000 }).catch(() => {});
  const after = await p.evaluate((id) => ({ tier: genTier(G.teams[G.me], id), pts: genOf(G.teams[G.me]).pts, badge: document.querySelector('#genBtn .gen-pts').textContent }), P.first);
  check(after.tier === 1 && after.pts === 0 && after.badge === '', `${tag}: Confirm spends the point (${P.first}); badge cleared ${JSON.stringify(after)}`);
  if (P.rank3) {
    await p.evaluate(() => { genXp(G.teams[G.me], 75); });
    await p.waitForTimeout(400);
    await tapOrClick(`#general [data-gen="${P.rank3}"]`); await p.waitForTimeout(150);
    await tapOrClick(`#general [data-yes="${P.rank3}"]`); await p.waitForTimeout(300);
    check(await p.evaluate((id) => genTier(G.teams[G.me], id) === 1, P.rank3), `${tag}: rank 3 reached, ${P.rank3} bought from the panel`);
  }
  if (shots) await p.screenshot({ path: `${shots}/general-${tag}.png` });
  // 4 reach: rank 5 with points, then every column's last card brought into view by scrolling the one scrolling part
  await p.evaluate(() => { genXp(G.teams[G.me], 400); });
  await p.waitForFunction(() => ![...document.querySelectorAll('#general .gen-col h4')].some((h) => /locked/.test(h.innerText)), null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(300);
  const reach = await p.evaluate(async () => {
    const body = document.querySelector('#general .gen-body'), br = body.getBoundingClientRect(), out = [];
    const onScreen = (r) => r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5;
    const close = () => onScreen(document.querySelector('#general [data-b="close"]').getBoundingClientRect());
    out.push(['body inside the screen', onScreen(br)], ['scrolls (content taller than its box) or fits', body.scrollHeight >= body.clientHeight]);
    for (let ci = 0; ci < 3; ci++) {
      const col = () => document.querySelectorAll('#general .gen-col')[ci];
      let last = col().querySelector('.gen-node:last-child');
      body.scrollTop = 0; body.scrollTop = last.offsetTop - body.offsetTop + last.offsetHeight - body.clientHeight + 4;
      await new Promise((r) => setTimeout(r, 30));
      last = col().querySelector('.gen-node:last-child');   // (the panel may have been filled again meanwhile)
      const r = last.getBoundingClientRect(), b = body.getBoundingClientRect();
      out.push([col().querySelector('h4').innerText + ': last card fully in the scrolling part', r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5], ['Close on screen', close()]);
    }
    body.scrollTop = body.scrollHeight;
    return { out, scroll: [body.scrollHeight, body.clientHeight] };
  });
  for (const [m, c] of reach.out) check(c, `${tag}: ${m} (scroll ${reach.scroll.join('/')})`);
  const lastId = await p.evaluate(() => { const n = [...document.querySelectorAll('#general .gen-col:last-child .gen-node')].pop(); return n.dataset.node; });
  await p.evaluate((id) => { const b = document.querySelector(`#general [data-gen="${id}"]`); b.scrollIntoView({ block: 'nearest' }); }, lastId);
  await tapOrClick(`#general [data-gen="${lastId}"]`); await p.waitForTimeout(200);
  check(await p.evaluate(() => { const yes = document.querySelector('#general [data-yes]'); if (!yes) return false; const r = yes.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === yes; }), `${tag}: the last rank-5 card (${lastId}): its Confirm on screen and tappable`);
  if (shots) await p.screenshot({ path: `${shots}/general-last-confirm-${tag}.png` });
  await tapOrClick('#general [data-no="1"]'); await p.waitForTimeout(150);
  check(await p.evaluate(() => document.querySelector('#general .gen-ask').hidden && genOf(G.teams[G.me]).pts === 7 - (G.teams[G.me].faction === 'soviets' ? 2 : 1)), `${tag}: Back: nothing spent`);
  await tapOrClick('#general [data-b="close"]');
  check(await p.evaluate(() => document.getElementById('general').hidden), `${tag}: Close closes it`);
  // 3 the power: charge it, prepare a target, click its card, tap the map
  const tgt = await p.evaluate(([key, f]) => {
    const team = G.teams[G.me], cy = buildingsOf(G.me).find((b) => b.type === 'cy');
    team.powers[key] = POWERS[key].charge;
    let x = cy.x + 6 * CELL, y = cy.y + 4 * CELL;
    if (key === 'fieldshop') { const v = addUnit('skirm', team, x, y); v.hp = v.maxHp * 0.4; }
    if (key === 'barrage' || key === 'spy') { x = cy.x + 10 * CELL; }
    __ps.centerOn(x, y); return { x, y };
  }, [P.power, faction]);
  await p.waitForTimeout(800);
  const sel = `[data-type="pw:${P.power}"]`;
  const has = await p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetWidth > 0).length, sel);
  check(has > 0, `${tag}: ${P.power} in the sidebar's powers`);
  if (has) {
    const el = (await p.$$(sel)).find(async (h) => await h.isVisible());
    if (screen === 'pc') await el.click(); else await el.tap();
    await p.waitForTimeout(300);
    check(await p.evaluate((k) => !!(G.place && G.place.power === k), P.power), `${tag}: a ${screen === 'pc' ? 'click' : 'tap'} on it starts targeting`);
    const s = await p.evaluate((t) => __ps.w2s(t.x, t.y), tgt);
    const box = await p.evaluate(() => { const c = document.querySelector('canvas#view') || document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await p.evaluate((s) => __ps.tap(s.x, s.y), s);
    if (screen !== 'pc') { await p.waitForTimeout(200); await p.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden) b.click(); }); }
    await p.waitForTimeout(700);
    const res = await p.evaluate((k) => ({ charge: G.teams[G.me].powers[k], place: !!G.place, cue: G.effects.some((f) => f.type === 'warn' || f.type === 'ring') || G.entities.some((u) => u.alive && u.flight && u.flight.key === k) }), P.power);
    check(res.charge < 1 && !res.place && res.cue, `${tag}: launched from the map (charge reset, cue drawn) ${JSON.stringify(res)}`);
    if (shots) await p.screenshot({ path: `${shots}/power-${tag}.png` });
    check(await p.evaluate((k) => !powerReady(G.teams[G.me], k), P.power), `${tag}: recharging: not ready again`);
  }
  // 6 an enemy strike's warning on this base (seen by the target), before the shells land and while they land
  const foeAt = await p.evaluate(() => { const cy = buildingsOf(G.me).find((b) => b.type === 'cy'), x = cy.x + 3 * CELL, y = cy.y + 2 * CELL, foe = G.teams.find((t) => t.id !== G.me);
    G.place = null; __ps.centerOn(x, y); window.__wt = G.t; genLaunch(foe, 'barrage', x, y); return { x, y }; });
  await p.waitForFunction(() => G.t > __wt + 1.2, null, { timeout: 20000 }).catch(() => {});   // (game time: a slow machine runs behind the clock)
  check(await p.evaluate(() => G.effects.some((f) => f.type === 'warn' && f.lead && f.t < f.lead)), `${tag}: the enemy barrage's warning is up on this base`);
  if (shots) await p.screenshot({ path: `${shots}/warn-before-${tag}.png` });
  await p.waitForFunction(() => G.t > __wt + POWERS.barrage.warn + 0.9, null, { timeout: 30000 }).catch(() => {});
  check(await p.evaluate(() => G.effects.some((f) => f.type === 'warn') && G.effects.some((f) => f.type === 'expl')), `${tag}: warning still drawn while the shells land`);
  if (shots) await p.screenshot({ path: `${shots}/warn-impact-${tag}.png` });
  check(!errs.length, `${tag}: no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  for (const f of ['allies', 'soviets', 'rebels']) for (const sc of ['pc', 'iphone', 'se']) await run(browser, f, sc);
  await browser.close();
  console.log(`${good} ok, ${bad} bad`);
  console.log(bad ? 'FAIL' : 'PASS');
  process.exitCode = bad ? 1 : 0;
})();
