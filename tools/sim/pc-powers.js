// The support powers' tray in the tabbed sidebar (PC test build on a computer), in the browser (Playwright).
// node tools/sim/pc-powers.js <repo> [shots dir]
// 1. The three powers of a normal base (Airfield): three slots, no MORE, the tray's height fixed.
// 2. Tooltips: beside the sidebar (left of it, inside the window, level with the slot): name, what it does, what it targets,
//    and ready / charging (percent and time left).
// 3. Test entries (extra powers put into POWERS for the test) past four: three slots and MORE ("+n"); MORE says "n ready" only
//    when powers it hides are ready, with the right count.
// 4. MORE opens a panel above the tray, growing upward over the grid (the grid and tray do not move), inside the window,
//    scrolling when the list is taller than the room; Esc and a click outside close it.
// 5. Pins: pinning a hidden power puts it in the first slot; slots keep their order while charges change; the pins are
//    kept on the device (a new page has them); no more than three.
// 6. A power started from the panel: the panel closes and the power waits for its target, as from a slot; a right-click
//    calls it off.
// With a shots dir: the tray with three powers and a tooltip, MORE with its badge, the open panel. Ends PASS or FAIL.
const { chromium } = require('playwright');
const root = process.argv[2], shots = process.argv[3] || '';
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 90000, polling: 100 });
const hud = (p) => p.evaluate(() => new Promise((r) => { const t0 = performance.now(); const f = () => (performance.now() - t0 > 1300 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
async function open(ctx) {
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto('file://' + root + '/index.html?pcproto=1');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => {
    __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    const s = document.getElementById('splash'); if (s) s.remove();
    const team = G.teams[G.me]; team.credits = 30000;
    for (const t of ['power', 'power', 'barracks', 'refinery', 'factory', 'airfield', 'dome']) { const at = aiFindSpot(team, t); if (at) { const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; } }
    for (const k of Object.keys(team.powers)) team.powers[k] = 0;
    team.powers.spy = POWERS.spy.charge; team.powers.para = POWERS.para.charge * 0.4;
    G.paused = false;
  });
  await p.waitForTimeout(1000); await loaded(p); await hud(p);
  return p;
}
const tray = (p) => p.evaluate(() => ({ slots: [...document.querySelectorAll('#powerRow .cameo')].map((b) => b.dataset.type), more: (() => { const m = document.querySelector('#powerRow [data-more]'); return m && { badge: m.querySelector('b').textContent, n: m.querySelector('small').textContent, ready: m.classList.contains('has-ready') }; })(), h: Math.round(document.getElementById('powerRow').getBoundingClientRect().height) }));
const rect = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x0: Math.round(r.left), y0: Math.round(r.top), x1: Math.round(r.right), y1: Math.round(r.bottom) }; }, sel);
async function tip(p, sel) {
  await p.hover(sel); await p.waitForTimeout(400);
  return p.evaluate((sel) => {
    const t = document.getElementById('sbTip'), b = document.querySelector(sel).getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect();
    if (!t || t.hidden) return null; const r = t.getBoundingClientRect();
    return { text: t.innerText.replace(/\n+/g, ' | '), left: r.right <= s.left - 4 && r.left >= 0, inside: r.top >= 0 && r.bottom <= innerHeight, level: Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 2 || r.top <= 4 || r.bottom >= innerHeight - 4 };
  }, sel);
}
async function shot(p, name, clip) { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, clip }); }
// Extra powers for the test: charged to `ready` of their charge (1 = ready).
const addTest = (p, list) => p.evaluate((list) => { for (const [k, name, frac] of list) { POWERS[k] = { name, charge: 300, ready: name + ' ready', does: 'A test entry that stands in for a future power.', target: 'Any spot on the map.' }; G.teams[G.me].powers[k] = 300 * frac; } }, list);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  let p = await open(ctx);
  await p.evaluate(() => localStorage.removeItem('rh-power-pins'));

  // ============ 1. three powers ============
  let t = await tray(p);
  check(t.slots.join() === 'pw:spy,pw:para,pw:bomb' && !t.more && t.h === 59, `three powers in three slots, no MORE, the tray ${t.h} px high (${t.slots.join()})`);

  // ============ 2. tooltips ============
  const t1 = await tip(p, '#powerRow .cameo[data-type="pw:spy"]'), t2 = await tip(p, '#powerRow .cameo[data-type="pw:para"]');
  await shot(p, 'pc-powers-tray', { x: 760, y: 360, width: 520, height: 360 });
  check(t1 && t1.left && t1.inside && t1.level && /Spy Plane/.test(t1.text) && /Target:/.test(t1.text) && /Ready: click/.test(t1.text),
    `the Spy Plane tooltip: left of the sidebar, inside the window, level with the slot ("${t1 && t1.text}")`);
  check(t2 && t2.left && /Paratroopers/.test(t2.text) && /Target:/.test(t2.text) && /Charging \d+%, ready in \d+:\d\d/.test(t2.text), `the Paratroopers tooltip shows the charge and time left ("${t2 && t2.text}")`);
  await p.mouse.move(300, 300); await p.waitForTimeout(200);
  check(await p.evaluate(() => document.getElementById('sbTip').hidden), 'the tooltip goes when the pointer leaves');

  // ============ 3. test entries past four: MORE ============
  await addTest(p, [['tst1', 'Test Power 1', 1], ['tst2', 'Test Power 2', 0.3], ['tst3', 'Test Power 3', 1]]);
  await hud(p);
  t = await tray(p);
  // slots: spy, para, bomb; hidden: tst1 (ready), tst2, tst3 (ready) -> "2 ready"
  check(t.slots.join() === 'pw:spy,pw:para,pw:bomb' && t.more && t.more.n === '+3' && t.more.badge === '2 ready' && t.h === 59,
    `six powers: three slots and MORE (${t.more && t.more.n}), its badge "${t.more && t.more.badge}" (two hidden ready); the tray stays ${t.h} px`);
  await p.evaluate(() => { G.teams[G.me].powers.tst1 = 0; G.teams[G.me].powers.tst3 = 0; }); await hud(p);
  const t3 = await tray(p);
  check(t3.more && t3.more.badge === '' && !t3.more.ready, `no badge when none of the hidden powers is ready ("${t3.more && t3.more.badge}")`);
  await p.evaluate(() => { G.teams[G.me].powers.tst1 = 300; }); await hud(p);
  await shot(p, 'pc-powers-more', { x: 760, y: 360, width: 520, height: 360 });

  // ============ 4. the panel ============
  const grid0 = await rect(p, '#tabGrid'), row0 = await rect(p, '#powerRow');
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(300);
  const pan = await p.evaluate(() => { const m = document.getElementById('powerMore'), r = m.getBoundingClientRect(), tr = document.getElementById('powerRow').getBoundingClientRect(), ts = document.getElementById('topstrip').getBoundingClientRect(); return { shown: !m.hidden, rows: [...m.querySelectorAll('.pw-row')].map((x) => x.dataset.type), above: r.bottom <= tr.top + 1, top: r.top >= ts.bottom, left: Math.round(r.left) === Math.round(tr.left), w: Math.round(r.width) === Math.round(tr.width) }; });
  const grid1 = await rect(p, '#tabGrid'), row1 = await rect(p, '#powerRow');
  check(pan.shown && pan.rows.length === 6 && pan.above && pan.top && pan.left && pan.w && JSON.stringify(grid0) === JSON.stringify(grid1) && JSON.stringify(row0) === JSON.stringify(row1),
    `MORE opens a panel of all six powers above the tray, as wide as it, inside the window; the grid and tray do not move`);
  const pt = await tip(p, '#powerMore .pw-row[data-type="pw:tst2"]');
  check(pt && pt.left && /Test Power 2/.test(pt.text) && /Charging/.test(pt.text), `a panel row has the same tooltip ("${pt && pt.text}")`);
  await p.mouse.move(1180, 300);
  await shot(p, 'pc-powers-panel', { x: 760, y: 200, width: 520, height: 520 });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const esc = await p.evaluate(() => document.getElementById('powerMore').hidden);
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200); await p.mouse.click(500, 300); await p.waitForTimeout(200);
  const out = await p.evaluate(() => ({ hidden: document.getElementById('powerMore').hidden, place: !!G.place }));
  check(esc && out.hidden, `Esc closes the panel (${esc}); so does a click on the battlefield (${out.hidden})`);
  // a tall list scrolls and stays in the window
  await addTest(p, Array.from({ length: 9 }, (_, i) => ['tsx' + i, 'Extra Power ' + (i + 1), 0.5]));
  await hud(p);
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(300);
  const tall = await p.evaluate(() => { const m = document.getElementById('powerMore'), r = m.getBoundingClientRect(), ts = document.getElementById('topstrip').getBoundingClientRect(); return { n: m.querySelectorAll('.pw-row').length, scrolls: m.scrollHeight > m.clientHeight, top: r.top >= ts.bottom, bottom: r.bottom <= innerHeight }; });
  check(tall.n === 15 && tall.scrolls && tall.top && tall.bottom, `fifteen powers: the panel scrolls and stays inside the window (${JSON.stringify(tall)})`);
  await p.keyboard.press('Escape');
  await p.evaluate(() => { for (let i = 0; i < 9; i++) delete POWERS['tsx' + i]; }); await hud(p);

  // ============ 5. pins ============
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200);
  await p.click('#powerMore .pw-pin[data-pin="pw:tst3"]'); await hud(p);
  let tp = await tray(p);
  const stored = await p.evaluate(() => localStorage.getItem('rh-power-pins'));
  check(tp.slots[0] === 'pw:tst3' && stored === '["pw:tst3"]', `pinning Test Power 3 (hidden) puts it in the first slot (${tp.slots.join()}); kept on the device (${stored})`);
  await p.click('#powerMore .pw-pin[data-pin="pw:bomb"]'); await hud(p);
  tp = await tray(p);
  await p.evaluate(() => { const t = G.teams[G.me]; t.powers.spy = 0; t.powers.bomb = POWERS.bomb.charge; t.powers.tst3 = 300; t.powers.para = POWERS.para.charge; }); await hud(p);
  const tq = await tray(p);
  check(tp.slots.join() === 'pw:tst3,pw:bomb,pw:spy' && tq.slots.join() === tp.slots.join(), `two pins in pin order, then the rest (${tp.slots.join()}); charges changing move nothing (${tq.slots.join()})`);
  await p.click('#powerMore .pw-pin[data-pin="pw:para"]'); await hud(p);
  await p.click('#powerMore .pw-pin[data-pin="pw:tst1"]'); await hud(p);
  const four = await p.evaluate(() => JSON.parse(localStorage.getItem('rh-power-pins')));
  check(four.length === 3 && !four.includes('pw:tst1'), `no more than three pins (${four.join()})`);
  await p.keyboard.press('Escape');
  // a new page on this device keeps them
  const p2 = await open(ctx);
  await addTest(p2, [['tst1', 'Test Power 1', 1], ['tst2', 'Test Power 2', 0.3], ['tst3', 'Test Power 3', 1]]); await hud(p2);
  const t5 = await tray(p2);
  check(t5.slots.join() === 'pw:tst3,pw:bomb,pw:para', `a new page has the pins (${t5.slots.join()})`);
  // a pin on a slot: unpin from the tray itself
  await p2.hover('#powerRow .cameo[data-type="pw:para"]'); await p2.click('#powerRow .cameo[data-type="pw:para"] .pw-pin'); await hud(p2);
  const t6 = await tray(p2), place6 = await p2.evaluate(() => !!G.place);
  check(!t6.slots.includes('pw:para') && !place6, `the pin on a slot unpins it without starting the power (${t6.slots.join()})`);
  await p2.close();

  // ============ 6. starting a power from the panel ============
  await p.evaluate(() => { localStorage.setItem('rh-power-pins', '[]'); });
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200);
  for (const k of ['pw:tst3', 'pw:bomb', 'pw:para']) { const on = await p.evaluate((k) => document.querySelector(`#powerMore .pw-pin[data-pin="${k}"]`).getAttribute('aria-pressed') === 'true', k); if (on) { await p.click(`#powerMore .pw-pin[data-pin="${k}"]`); await hud(p); } }
  await p.evaluate(() => { G.teams[G.me].powers.tst1 = 300; }); await hud(p);
  const hiddenNow = (await tray(p)).slots;
  await p.click('#powerMore .pw-row[data-type="pw:tst1"]'); await p.waitForTimeout(300);
  const act = await p.evaluate(() => ({ place: G.place && G.place.power, panel: document.getElementById('powerMore').hidden }));
  await p.mouse.click(500, 300, { button: 'right' }); await p.waitForTimeout(200);
  const off = await p.evaluate(() => !G.place);
  check(!hiddenNow.includes('pw:tst1') && act.place === 'tst1' && act.panel && off, `a hidden power started from the panel waits for its target (${act.place}) and the panel closes; a right-click calls it off (${off})`);

  for (const P of [p]) if (P.errs.length) check(false, 'page errors: ' + P.errs.slice(0, 3).join(' | '));
  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
