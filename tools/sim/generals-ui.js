// Research and General Rank in the browser (Playwright): PC at 1080p and 1440p (mouse) and EMULATED iPhones in landscape (touch).
// node tools/sim/generals-ui.js <repo> [shots dir]
// For each faction (Allies, Soviets, Rebels) on each screen:
//  1. the research card at a building: cost in credits, time, progress bar once started, Cancel;
//  2. the General Rank button (stars, XP, points) opens the round-3 panel: head (rank, XP bar, points, Close); the groups side by side on PC,
//     rank tabs on a phone (opens on 1★); a tile selected, Unlock asks to confirm in the fixed detail area without moving the tiles;
//     Confirm spends the point, the badge goes down; a locked capstone can be inspected (says rank 5, Unlock disabled); at rank 3 a
//     tiered power bought to Tier II (two pips);
//  3. the power the point bought appears in the sidebar's power row; a click (tap) on it starts targeting; a tap on the map launches it;
//     its cue is drawn; the charge starts again; a second launch while charging says Not available.
//  4. reach at rank 5: it opens on the 5★ group; every tile of every group on screen and tappable, Close on screen; the last capstone's
//     Confirm / Back / Close on screen and tappable; Back spends nothing;
//  5. a second building of the lab's type: its card shows the research under way at the first as "Under way at another ...";
//  6. an enemy strike's warning on this side's base, before the shells land and while they land (rig: rank.js genLaunch for the foe).
// Screens (SCREENS=, FACTIONS= to pick): PC 1920x1080 and 2560x1440 (mouse); EMULATED iPhone 13 landscape (750x342 CSS px) and iPhone SE
// (3rd gen) landscape (667x375), touch. No page errors. With a shots dir: gr-opening, gr-opening-confirm, gr-locked-capstone, gr-tier2,
// gr-tier2-confirm, gr-capstone-confirm, the research cards, the power and the warning cues, for each faction and screen.
const { chromium, devices } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '';
let bad = 0, good = 0;
const check = (c, m) => { console.log(`${c ? 'ok  ' : 'BAD '} ${m}`); if (c) good++; else bad++; };
const SCREENS = { p1080: { viewport: { width: 1920, height: 1080 } }, p1440: { viewport: { width: 2560, height: 1440 } }, iphone: { ...devices['iPhone 13 landscape'] }, se: { ...devices['iPhone SE (3rd gen) landscape'] } };
const PLAN = {
  allies: { blds: ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'power', 'airfield'], first: 'observers', rank3: 'para', rank3n: 1, power: 'spy', lab: 'barracks', res: 'optics' },
  soviets: { blds: ['power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'power', 'power'], first: 'siege', rank3: 'barrage', rank3n: 2, power: 'barrage', lab: 'barracks', res: 'reserve' },
  rebels: { blds: ['barracks', 'refinery', 'factory', 'depot'], first: 'fieldshop', rank3: 'tunnel', rank3n: 2, power: 'fieldshop', lab: 'depot', res: 'fieldserv' },
};
async function run(browser, faction, screen) {
  const ctx = await browser.newContext(SCREENS[screen]);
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
  const tag = `${faction}-${screen}`, tapOrClick = (sel) => (screen.startsWith('p') ? p.click(sel) : p.tap(sel));
  // 1 research card
  await p.evaluate((at) => { const b = buildingsOf(G.me).find((e) => e.type === at); window.openResearch(at); }, P.lab);
  await p.waitForTimeout(300);
  const card = await p.evaluate((id) => { const el = document.getElementById('upgrades'); return el && !el.hidden ? el.innerText : ''; }, P.res);
  check(/credits/.test(card) && /\d+ s/.test(card), `${tag}: research card lists cost in credits and time`);
  await tapOrClick(`#upgrades [data-sel="${P.res}"]`);   // (round 13 panel: select the row, then Research in the action area)
  await p.waitForTimeout(200);
  await tapOrClick(`#upgrades [data-up="${P.res}"]`);
  await p.waitForTimeout(1200);
  const prog = await p.evaluate(() => { const el = document.getElementById('upgrades'); return { bar: !!el.querySelector('.rs-row[data-state="progress"] .rs-bar i') && !!el.querySelector('.rs-dbar i'), cancel: !!el.querySelector('[data-cancel]:not([disabled])') }; });
  check(prog.bar && prog.cancel, `${tag}: under way: progress bar and Cancel`);
  if (shots) await p.screenshot({ path: `${shots}/research-${tag}.png` });
  await p.evaluate((at) => { document.getElementById('upgrades').hidden = true; const team = G.teams[G.me], a = __ps.aiFindSpot(team, at); const e = addBuilding(at, team, a.cx, a.cy); e.buildT = 1; updatePower();
    window.openResearch(buildingsOf(G.me).filter((b) => b.type === at).sort((x, y) => y.id - x.id)[0]); }, P.lab);
  await p.waitForTimeout(300);
  const card2 = await p.evaluate((id) => { document.querySelector(`#upgrades [data-sel="${id}"]`).click(); return document.getElementById('upgrades').innerText; }, P.res);
  check(/Under way at your other/.test(card2) && /ELSEWHERE \d+%/.test(card2), `${tag}: a second ${P.lab}: the research under way at the first shows as under way there`);
  if (shots) await p.screenshot({ path: `${shots}/research-second-${tag}.png` });
  await p.evaluate(() => { document.getElementById('upgrades').hidden = true; });
  // 2 General Rank panel (round 3: tiles in rank groups, a fixed detail area with the action and its confirm step; phones: rank tabs)
  const btn0 = await p.evaluate(() => { const b = document.getElementById('genBtn'); return { shown: !b.hidden && b.offsetWidth > 0, txt: b.innerText }; });
  check(btn0.shown && /★/.test(btn0.txt) && /0\/30/.test(btn0.txt) && /1/.test(btn0.txt), `${tag}: General Rank button: ${JSON.stringify(btn0.txt)}`);
  await tapOrClick('#genBtn');
  await p.waitForTimeout(300);
  const narrow = screen === 'iphone' || screen === 'se';
  const pan = await p.evaluate(() => { const el = document.getElementById('general'); return el && !el.hidden ? { txt: el.innerText, narrow: el.querySelector('.gr-panel').classList.contains('narrow'), tab: (el.querySelector('[data-tab][aria-selected="true"]') || {}).dataset, groups: [...el.querySelectorAll('.gr-group')].filter((g) => g.offsetWidth > 0).length, xp: !!el.querySelector('.gr-xpbar i') } : null; });
  check(pan && /RANK 1/.test(pan.txt) && /0 \/ 30 XP/.test(pan.txt) && pan.xp && /LOCKED · 5★/.test(pan.txt.replace(/\s+/g, ' ')) || (pan && narrow && /LOCKED/.test(pan.txt)), `${tag}: panel head: rank, XP bar, points; locked choices say their rank`);
  check(pan && pan.narrow === narrow && (narrow ? pan.groups === 1 && pan.tab && pan.tab.tab === '1' : pan.groups === 3), `${tag}: ${narrow ? 'rank tabs, one group shown, opens on 1★' : 'the three groups side by side'}`);
  const inside = await p.evaluate(() => { const r = document.querySelector('#general .gr-panel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; });
  check(inside, `${tag}: panel inside the screen`);
  const tilesAt = () => p.evaluate(() => [...document.querySelectorAll('#general .gr-tile')].filter((t) => t.offsetWidth > 0).map((t) => { const r = t.getBoundingClientRect(); return [t.dataset.node, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(); }).join('|'));
  await tapOrClick(`#general [data-node="${P.first}"]`); await p.waitForTimeout(150);
  if (shots) await p.screenshot({ path: `${shots}/gr-opening-${tag}.png` });
  const grid0 = await tilesAt();
  await tapOrClick(`#general [data-gen="${P.first}"]`);
  await p.waitForTimeout(200);
  const ask = await p.evaluate(() => (document.querySelector('#general .gr-ask') || {}).innerText || '');
  check(/This is final/.test(ask), `${tag}: Unlock asks to confirm ("${ask}")`);
  check(grid0 === await tilesAt(), `${tag}: the confirm step does not move the tiles`);
  const reachable = () => p.evaluate(() => { const q = (s) => document.querySelector(s), g = (s) => q(s).getBoundingClientRect(); const hit = (s) => { const r = g(s); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && e.closest('button') === q(s); };
    return ['#general [data-yes]', '#general [data-no]', '#general [data-b="close"]'].every((s) => { const r = g(s); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && hit(s); }); });
  check(await reachable(), `${tag}: Confirm, Back and Close on screen and tappable while confirming`);
  if (shots) await p.screenshot({ path: `${shots}/gr-opening-confirm-${tag}.png` });
  await tapOrClick(`#general [data-yes="${P.first}"]`);
  await p.waitForTimeout(400);
  await p.waitForFunction(() => document.querySelector('#genBtn .gen-pts').textContent === '', null, { timeout: 3000 }).catch(() => {});
  const after = await p.evaluate((id) => ({ tier: genTier(G.teams[G.me], id), pts: genOf(G.teams[G.me]).pts, badge: document.querySelector('#genBtn .gen-pts').textContent, state: document.querySelector(`#general [data-node="${id}"]`).dataset.state }), P.first);
  check(after.tier === 1 && after.pts === 0 && after.badge === '' && after.state === 'owned', `${tag}: Confirm spends the point (${P.first}); tile owned; badge cleared ${JSON.stringify(after)}`);
  // a locked capstone: inspectable before its rank, its action disabled
  if (narrow) { await tapOrClick('#general [data-tab="5"]'); await p.waitForTimeout(150); }
  const cap = await p.evaluate(() => genTree(G.teams[G.me]).filter((n) => n.rank === 5).pop().id);
  await tapOrClick(`#general [data-node="${cap}"]`); await p.waitForTimeout(150);
  const lock = await p.evaluate((id) => ({ state: document.querySelector(`#general [data-node="${id}"]`).dataset.state, det: document.querySelector('#general .gr-detail').innerText, dis: document.querySelector(`#general [data-gen="${id}"]`).disabled }), cap);
  check(lock.state === 'locked' && /Needs General rank 5/.test(lock.det) && lock.dis, `${tag}: locked capstone (${cap}) inspectable: says rank 5, Unlock disabled`);
  if (shots) await p.screenshot({ path: `${shots}/gr-locked-capstone-${tag}.png` });
  // rank 3: buy the tiered power up to tier II
  await p.evaluate(() => { genXp(G.teams[G.me], 75); });
  await p.waitForTimeout(400);
  if (narrow) { await tapOrClick('#general [data-tab="3"]'); await p.waitForTimeout(150); }
  for (let i = 0; i < P.rank3n; i++) {
    await tapOrClick(`#general [data-node="${P.rank3}"]`); await p.waitForTimeout(120);
    if (i === P.rank3n - 1 && shots) { await tapOrClick(`#general [data-gen="${P.rank3}"]`); await p.waitForTimeout(150); await p.screenshot({ path: `${shots}/gr-tier2-confirm-${tag}.png` }); }
    else { await tapOrClick(`#general [data-gen="${P.rank3}"]`); await p.waitForTimeout(150); }
    await tapOrClick(`#general [data-yes="${P.rank3}"]`); await p.waitForTimeout(300);
    if (i < P.rank3n - 1) { await p.evaluate(() => { const g = genOf(G.teams[G.me]); g.pts++; }); await p.waitForTimeout(400); }   // (a second point, as a later rank would give)
  }
  const t2 = await p.evaluate((id) => ({ tier: genTier(G.teams[G.me], id), name: genTierName(genNode(G.teams[G.me], id), genTier(G.teams[G.me], id)), pips: [...document.querySelectorAll(`#general [data-node="${id}"] .gr-pips i.on`)].length }), P.rank3);
  check(t2.name === 'II' && t2.pips === 2, `${tag}: rank 3: ${P.rank3} tier II bought from the panel, two pips lit ${JSON.stringify(t2)}`);
  if (shots) await p.screenshot({ path: `${shots}/gr-tier2-${tag}.png` });
  // 4 reach: rank 5 with points; every tile of every group on screen and tappable, Close throughout; the panel opens on 5★
  await p.evaluate(() => { genXp(G.teams[G.me], 400); });
  await p.waitForFunction(() => genOf(G.teams[G.me]).rank === 5, null, { timeout: 8000 }).catch(() => {});
  await tapOrClick('#general [data-b="close"]'); await p.waitForTimeout(100);
  await tapOrClick('#genBtn'); await p.waitForTimeout(300);
  check(await p.evaluate((n) => { const el = document.getElementById('general'), vis = [...el.querySelectorAll('.gr-group')].filter((g) => g.offsetWidth > 0).map((g) => g.dataset.rank); return n ? vis.join() === '5' && document.querySelector('[data-tab="5"]').getAttribute('aria-selected') === 'true' : vis.length === 3 && genOf(G.teams[G.me]).rank === 5; }, narrow), `${tag}: at rank 5 with points it opens on the 5★ group`);
  const pts0 = await p.evaluate(() => genOf(G.teams[G.me]).pts);
  for (const rk of [1, 3, 5]) {
    if (narrow) { await tapOrClick(`#general [data-tab="${rk}"]`); await p.waitForTimeout(150); }
    const r = await p.evaluate((rk) => { const on = (b) => b.top >= -0.5 && b.bottom <= innerHeight + 0.5 && b.left >= -0.5 && b.right <= innerWidth + 0.5;
      const tiles = [...document.querySelectorAll(`#general .gr-group[data-rank="${rk}"] .gr-tile`)];
      return { n: tiles.length, all: tiles.every((t) => { const b = t.getBoundingClientRect(); return on(b) && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2).closest('.gr-tile') === t; }), close: on(document.querySelector('#general [data-b="close"]').getBoundingClientRect()) }; }, rk);
    check(r.n > 0 && r.all && r.close, `${tag}: ${rk}★: all ${r.n} tiles on screen and tappable, Close on screen`);
  }
  await tapOrClick(`#general [data-node="${cap}"]`); await p.waitForTimeout(120);
  await tapOrClick(`#general [data-gen="${cap}"]`); await p.waitForTimeout(200);
  check(await reachable(), `${tag}: the last rank-5 tile (${cap}): Confirm, Back, Close on screen and tappable`);
  if (shots) await p.screenshot({ path: `${shots}/gr-capstone-confirm-${tag}.png` });
  await tapOrClick('#general [data-no="1"]'); await p.waitForTimeout(150);
  check(await p.evaluate((n) => !document.querySelector('#general .gr-ask') && genOf(G.teams[G.me]).pts === n, pts0), `${tag}: Back: nothing spent`);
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
    if (screen.startsWith('p')) await el.click(); else await el.tap();
    await p.waitForTimeout(300);
    check(await p.evaluate((k) => !!(G.place && G.place.power === k), P.power), `${tag}: a ${screen.startsWith('p') ? 'click' : 'tap'} on it starts targeting`);
    const s = await p.evaluate((t) => __ps.w2s(t.x, t.y), tgt);
    const box = await p.evaluate(() => { const c = document.querySelector('canvas#view') || document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await p.evaluate((s) => __ps.tap(s.x, s.y), s);
    if (!screen.startsWith('p')) { await p.waitForTimeout(200); await p.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden) b.click(); }); }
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
  for (const f of (process.env.FACTIONS || 'allies,soviets,rebels').split(',')) for (const sc of (process.env.SCREENS || 'p1080,p1440,iphone,se').split(',')) await run(browser, f, sc);
  await browser.close();
  console.log(`${good} ok, ${bad} bad`);
  console.log(bad ? 'FAIL' : 'PASS');
  process.exitCode = bad ? 1 : 0;
})();
