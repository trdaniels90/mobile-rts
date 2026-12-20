// The support powers' tray and its "All powers" panel in the tabbed sidebar (PC test build on a computer), in the
// browser (Playwright), at 1280x720 and 1920x1080.
// node tools/sim/pc-powers.js <repo> [shots dir]
// 1. The three powers of a normal base (Airfield): three slots headed SUPPORT POWERS, no MORE, the tray's height fixed (59 px, or with
//    the PC HUD its two rows at the interface scale).
// 2. Tooltips: left of the sidebar, inside the window, level with the slot: name, effect, target, then readiness (ready, or
//    charge percent and time left).
// 3. Six powers (three test entries put into POWERS): three slots and MORE ("+3"); its "n ready" badge counts the hidden
//    ready powers only, and goes when none is ready.
// 4. The panel, headed "All powers": above the tray, the grid and tray not moved, inside the window; rows in four columns
//    (icon, name, state of fixed width, pin), the state and pin columns at the same place on every row, "Paratroopers" and
//    its "46%" with room between, a long name wrapping without moving them; a tall list scrolls; Esc and a click outside
//    close it.
// 5. Pins: a power in the tray but not pinned says "In tray" with its pin not pressed; a pin's label and tooltip ("Pin to
//    tray" / "Unpin from tray"); a click on a pin changes the pin only (the panel stays, no power starts); a pinned power
//    takes the first slot, the order holds while charges change, at most three, unpinning; a new page keeps the pins.
// 6. From the panel: a charging power leaves the panel open and starts nothing; a ready one closes the panel as its
//    targeting starts; Esc calls the targeting off.
// With a shots dir: the tray and a tooltip, MORE with its badge, the open panel, at both sizes. Ends PASS or FAIL.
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
    if (typeof genOf === 'function') { const g = genOf(team); g.rank = 5; g.pts = 7; for (const id of ['observers', 'para', 'heavybomb']) spendPoint(team, id); }   // (General Rank: the Allies' Airfield powers are bought; Spy Plane and the basic drop are free)
    team.powers.spy = POWERS.spy.charge; team.powers.para = POWERS.para.charge * 0.46;
    G.paused = false;
  });
  await p.waitForTimeout(1000); await loaded(p); await hud(p);
  return p;
}
const tray = (p) => p.evaluate(() => ({ head: getComputedStyle(document.getElementById('powerRow'), '::before').content, slots: [...document.querySelectorAll('#powerRow .cameo')].map((b) => b.dataset.type), more: (() => { const m = document.querySelector('#powerRow [data-more]'); return m && { badge: m.querySelector('b').textContent, n: m.querySelector('small').textContent, ready: m.classList.contains('has-ready') }; })(), h: Math.round(document.getElementById('powerRow').getBoundingClientRect().height),
  // the height it should have: the old tray a fixed 59 px; the PC HUD's (body.hud2, style.css) its two grid rows, which grow with the interface scale
  want: document.body.classList.contains('hud2') ? (() => { const c = getComputedStyle(document.getElementById('powerRow')), r = c.gridTemplateRows.split(' ').map(parseFloat).filter((v) => v > 0);
    return Math.round(r.reduce((a, v) => a + v, 0) + (parseFloat(c.rowGap) || 0) * (r.length - 1) + ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((a, k) => a + (parseFloat(c[k]) || 0), 0)); })() : 59 }));
const rect = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x0: Math.round(r.left), y0: Math.round(r.top), x1: Math.round(r.right), y1: Math.round(r.bottom) }; }, sel);
const panelOpen = (p) => p.evaluate(() => { const m = document.getElementById('powerMore'); return !!m && !m.hidden; });
async function tip(p, sel) {
  await p.hover(sel); await p.waitForTimeout(400);
  return p.evaluate((sel) => {
    const t = document.getElementById('sbTip'), b = document.querySelector(sel).getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect();
    if (!t || t.hidden) return null; const r = t.getBoundingClientRect();
    return { text: t.innerText.replace(/\n+/g, ' | '), left: r.right <= s.left - 4 && r.left >= 0, inside: r.top >= 0 && r.bottom <= innerHeight, level: Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 2 || r.top <= 4 || r.bottom >= innerHeight - 4 };
  }, sel);
}
// The rows' columns: each part's box.
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('#powerMore .pw-row')].map((r) => {
  const b = (s) => { const e = r.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { x0: x.left, x1: x.right, y0: x.top, y1: x.bottom }; };
  const nm = r.querySelector('.pw-nm'), range = document.createRange(); range.selectNodeContents(nm.firstChild); const tr = range.getBoundingClientRect();
  return { type: r.querySelector('.pw-use').dataset.type, name: nm.firstChild.textContent, nameText: { x1: tr.right, h: tr.height }, st: b('.pw-st'), stText: r.querySelector('.pw-st').textContent, pin: b('.pw-pin'), row: b('.pw-use'),
    inTray: !!nm.querySelector('small'), pressed: r.querySelector('.pw-pin').getAttribute('aria-pressed'), label: r.querySelector('.pw-pin').getAttribute('aria-label'), title: r.querySelector('.pw-pin').title };
}));
async function shot(p, name, clip) { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, clip }); }
const addTest = (p, list) => p.evaluate((list) => { for (const [k, name, frac] of list) { POWERS[k] = { name, charge: 300, ready: name + ' ready', does: 'A test entry that stands in for a future power.', target: 'Any spot on the map.' }; G.teams[G.me].powers[k] = 300 * frac; } }, list);
const SIX = [['tst1', 'Test Power 1', 1], ['tst2', 'Orbital Recon Satellite Uplink', 0.3], ['tst3', 'Test Power 3', 1]];

async function size(b, W, H, full) {
  const tag = `${W}x${H}: `;
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  let p = await open(ctx);
  await p.evaluate(() => localStorage.removeItem('rh-power-pins'));
  const clip = { x: W - 520, y: H - 360, width: 520, height: 360 }, tall = { x: W - 520, y: Math.max(0, H - 560), width: 520, height: Math.min(H, 560) };

  // ============ 1. three powers ============
  let t = await tray(p);
  check(t.slots.join() === 'pw:spy,pw:para,pw:bomb' && !t.more && Math.abs(t.h - t.want) <= 4 && /SUPPORT POWERS/.test(t.head), `${tag}three powers in three slots under SUPPORT POWERS, no MORE, the tray ${t.h} px high (${t.want})`);

  // ============ 2. tooltips ============
  const t1 = await tip(p, '#powerRow .cameo[data-type="pw:spy"]'), t2 = await tip(p, '#powerRow .cameo[data-type="pw:para"]');
  await shot(p, `pc-powers-tray-${W}x${H}`, clip);
  const order = (s) => s && /^Spy Plane \| Flies.*\| Target: .*\| Ready: click/.test(s);
  check(t1 && t1.left && t1.inside && t1.level && order(t1.text), `${tag}tooltip left of the sidebar, inside the window, level with the slot; effect, target, readiness ("${t1 && t1.text}")`);
  check(t2 && /Paratroopers \| .* \| Target: .* \| Charging 4\d%, ready in \d+:\d\d/.test(t2.text), `${tag}a charging power's tooltip: charge and time left ("${t2 && t2.text}")`);
  await p.mouse.move(300, 300); await p.waitForTimeout(200);

  // ============ 3. six powers: MORE ============
  await addTest(p, SIX); await hud(p);
  t = await tray(p);
  check(t.slots.join() === 'pw:spy,pw:para,pw:bomb' && t.more && t.more.n === '+3' && t.more.badge === '2 ready' && Math.abs(t.h - t.want) <= 4,
    `${tag}six powers: three slots and MORE (${t.more && t.more.n}) with "${t.more && t.more.badge}" (two hidden powers ready); the tray stays ${t.h} px (${t.want})`);
  await p.evaluate(() => { G.teams[G.me].powers.tst1 = 0; G.teams[G.me].powers.tst3 = 0; }); await hud(p);
  const t3 = await tray(p);
  await p.evaluate(() => { G.teams[G.me].powers.tst1 = 300; }); await hud(p);
  const t4 = await tray(p);
  check(t3.more.badge === '' && !t3.more.ready && t4.more.badge === '1 ready', `${tag}the badge goes when no hidden power is ready ("${t3.more.badge}"), and counts one ("${t4.more.badge}")`);
  await shot(p, `pc-powers-more-${W}x${H}`, clip);

  // ============ 4. the panel ============
  const grid0 = await rect(p, '#tabGrid'), row0 = await rect(p, '#powerRow');
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(300);
  const pan = await p.evaluate(() => { const m = document.getElementById('powerMore'), r = m.getBoundingClientRect(), tr = document.getElementById('powerRow').getBoundingClientRect(), ts = document.getElementById('topstrip').getBoundingClientRect(); return { head: m.querySelector('p').textContent, above: r.bottom <= tr.top + 1, top: r.top >= ts.bottom, left: Math.abs(r.right - tr.right) < 1 && r.width >= Math.min(248, innerWidth) - 1 }; });
  const grid1 = await rect(p, '#tabGrid'), row1 = await rect(p, '#powerRow');
  check(pan.head === 'All powers' && pan.above && pan.top && pan.left && JSON.stringify(grid0) === JSON.stringify(grid1) && JSON.stringify(row0) === JSON.stringify(row1),
    `${tag}MORE opens "${pan.head}" above the tray, inside the window; the grid and tray do not move`);
  const R = await rows(p);
  const same = (k) => R.every((r) => Math.abs(r[k].x0 - R[0][k].x0) < 0.5 && Math.abs(r[k].x1 - R[0][k].x1) < 0.5);
  const para = R.find((r) => r.type === 'pw:para'), long = R.find((r) => r.type === 'pw:tst2'), one = R.find((r) => r.type === 'pw:spy');
  const room = para.st.x0 + (para.st.x1 - para.st.x0) - 0;   // (the state is right-aligned in its column)
  const paraGap = await p.evaluate(() => { const r = document.querySelector('#powerMore .pw-use[data-type="pw:para"] .pw-st'), range = document.createRange(); range.selectNodeContents(r); return range.getBoundingClientRect().left; }) - para.nameText.x1;
  check(R.length === 6 && same('st') && same('pin') && /^\d+%$/.test(para.stText) && paraGap >= 6 && para.nameText.h < one.nameText.h * 1.5 && long.nameText.h > one.nameText.h * 1.5 && room > 0,
    `${tag}rows in four columns: the state and pin columns line up on all ${R.length} rows; "Paratroopers" and "${para.stText}" ${Math.round(paraGap)} px apart; "${long.name}" wraps (${Math.round(long.nameText.h)} px tall) and moves neither`);
  await shot(p, `pc-powers-panel-${W}x${H}`, tall);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const esc = !(await panelOpen(p));
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200); await p.mouse.click(300, 300); await p.waitForTimeout(200);
  check(esc && !(await panelOpen(p)), `${tag}Esc closes the panel; so does a click on the battlefield`);
  if (full) {
    await addTest(p, Array.from({ length: 20 }, (_, i) => ['tsx' + i, 'Extra Power ' + (i + 1), 0.5])); await hud(p);
    await p.click('#powerRow [data-more]'); await p.waitForTimeout(300);
    const tl = await p.evaluate(() => { const m = document.getElementById('powerMore'), r = m.getBoundingClientRect(), ts = document.getElementById('topstrip').getBoundingClientRect(); return { n: m.querySelectorAll('.pw-row').length, scrolls: m.scrollHeight > m.clientHeight, top: r.top >= ts.bottom, bottom: r.bottom <= innerHeight }; });
    check(tl.n === 26 && tl.scrolls && tl.top && tl.bottom, `${tag}twenty-six powers: the panel scrolls and stays inside the window`);
    await p.keyboard.press('Escape');
    await p.evaluate(() => { for (let i = 0; i < 20; i++) delete POWERS['tsx' + i]; }); await hud(p);
  }

  // ============ 5. pins ============
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200);
  let r5 = await rows(p);
  const spyRow = r5.find((r) => r.type === 'pw:spy');
  check(spyRow.inTray && spyRow.pressed === 'false' && spyRow.label === 'Pin Spy Plane to tray' && spyRow.title === 'Pin to tray',
    `${tag}Spy Plane: in the tray ("In tray") but not pinned (pin not pressed; "${spyRow.label}", tooltip "${spyRow.title}")`);
  await p.click('#powerMore .pw-pin[data-pin="pw:tst3"]'); await hud(p);
  r5 = await rows(p);
  const tst3 = r5.find((r) => r.type === 'pw:tst3'), tp = await tray(p), stored = await p.evaluate(() => localStorage.getItem('rh-power-pins'));
  const only = await p.evaluate(() => ({ open: !document.getElementById('powerMore').hidden, place: !!G.place }));
  check(tst3.pressed === 'true' && tst3.label === 'Unpin Test Power 3 from tray' && tst3.title === 'Unpin from tray' && tst3.inTray && tp.slots[0] === 'pw:tst3' && stored === '["pw:tst3"]' && only.open && !only.place,
    `${tag}a click on Test Power 3's pin pins it only (pressed, "${tst3.label}"; the panel stays open, no power starts); it takes the first slot (${tp.slots.join()}); stored ${stored}`);
  await p.mouse.move(W - 300, H / 2); await shot(p, `pc-powers-pinned-${W}x${H}`, tall);
  if (full) {
    await p.click('#powerMore .pw-pin[data-pin="pw:bomb"]'); await hud(p);
    const ta = await tray(p);
    await p.evaluate(() => { const t = G.teams[G.me]; t.powers.spy = 0; t.powers.bomb = POWERS.bomb.charge; t.powers.para = POWERS.para.charge; }); await hud(p);
    const tb = await tray(p);
    check(ta.slots.join() === 'pw:tst3,pw:bomb,pw:spy' && tb.slots.join() === ta.slots.join(), `${tag}two pins in pin order, then the rest (${ta.slots.join()}); charges changing move nothing`);
    await p.click('#powerMore .pw-pin[data-pin="pw:para"]'); await hud(p);
    await p.click('#powerMore .pw-pin[data-pin="pw:tst1"]'); await hud(p);
    const three = await p.evaluate(() => JSON.parse(localStorage.getItem('rh-power-pins')));
    check(three.join() === 'pw:tst3,pw:bomb,pw:para', `${tag}no more than three pins (${three.join()})`);
    await p.click('#powerMore .pw-pin[data-pin="pw:bomb"]'); await hud(p);
    const un = await p.evaluate(() => JSON.parse(localStorage.getItem('rh-power-pins'))), bombRow = (await rows(p)).find((r) => r.type === 'pw:bomb');
    check(un.join() === 'pw:tst3,pw:para' && bombRow.pressed === 'false', `${tag}unpinning Bombing Run (${un.join()}; its pin no longer pressed)`);
    await p.keyboard.press('Escape');
    // reload: a new page on this device
    await p.reload(); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate(() => {
      __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; }
      const s = document.getElementById('splash'); if (s) s.remove();
      const team = G.teams[G.me]; for (const t of ['power', 'power', 'barracks', 'refinery', 'factory', 'airfield']) { const at = aiFindSpot(team, t); if (at) { const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1; } }
      for (const k of Object.keys(team.powers)) team.powers[k] = 0; G.paused = false;
      if (typeof genOf === 'function') { const g = genOf(team); g.rank = 5; g.pts = 7; for (const id of ['observers', 'para', 'heavybomb']) spendPoint(team, id); }   // (General Rank)
    });
    await p.waitForTimeout(1000); await loaded(p);
    await addTest(p, SIX); await hud(p);
    const t5 = await tray(p);
    check(t5.slots.join() === 'pw:tst3,pw:para,pw:spy', `${tag}after a reload the pins hold (${t5.slots.join()})`);
    // the pin on a slot unpins it, and starts nothing
    await p.hover('#powerRow .cameo[data-type="pw:para"]'); await p.click('#powerRow .cameo[data-type="pw:para"] .pw-pin'); await hud(p);
    const t6 = await tray(p), place6 = await p.evaluate(() => !!G.place);
    check(!t6.slots.slice(0, 1).includes('pw:para') && t6.slots[0] === 'pw:tst3' && !place6, `${tag}the pin on a slot unpins it without starting the power (${t6.slots.join()})`);
  } else await p.keyboard.press('Escape');

  // ============ 6. using powers from the panel ============
  await p.evaluate(() => { const t = G.teams[G.me]; t.powers.tst2 = 90; t.powers.tst1 = 300; }); await hud(p);
  const hid = (await tray(p)).slots;
  await p.click('#powerRow [data-more]'); await p.waitForTimeout(200);
  await p.click('#powerMore .pw-use[data-type="pw:tst2"]'); await p.waitForTimeout(300);
  const charging = await p.evaluate(() => ({ open: !document.getElementById('powerMore').hidden, place: !!G.place }));
  check(charging.open && !charging.place, `${tag}a charging power picked in the panel: the panel stays open, nothing starts`);
  await p.click('#powerMore .pw-use[data-type="pw:tst1"]'); await p.waitForTimeout(300);
  const act = await p.evaluate(() => ({ place: G.place && G.place.power, open: !document.getElementById('powerMore').hidden }));
  await shot(p, `pc-powers-targeting-${W}x${H}`, { x: 0, y: 0, width: W, height: H });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const off = await p.evaluate(() => !G.place);
  check(!hid.includes('pw:tst1') && act.place === 'tst1' && !act.open && off, `${tag}a ready hidden power picked in the panel: the panel closes as targeting starts (${act.place}); Esc calls the targeting off (${off})`);
  if (p.errs.length) check(false, `${tag}page errors: ` + p.errs.slice(0, 3).join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await size(b, 1280, 720, true);
  await size(b, 1920, 1080, false);
  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
