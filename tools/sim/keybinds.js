// Keyboard actions, Options → Controls, control groups, combat alerts and account sync (keys.js), in the browser
// (Playwright), all through real key presses, clicks and the Controls page. node tools/sim/keybinds.js <repo>
// (the online part needs npm install in server/; it runs the game server in this process)
// 1. Single player, PC test build: Stop, Guard, Attack ground, Attack move (selection; none selected: every unit), Unload at,
//    Select all on screen; Esc lets an armed order go; control groups (Ctrl+1, 1, twice quickly: the view goes there; dead
//    and captured units left out); attack incidents from real damage (J: newest, then older, round again), a located alert kept
//    across a save and Continue; a text field takes the keys.
// 2. The Controls page: rebind (old key dead, new key works), Esc cancels, Tab refused, a clash asks (Cancel, Swap),
//    Backspace clears, kept after a reload, Reset to defaults.
// 3. Account sync against a mock of supabase/settings.sql (my_settings, set_keybinds, newest edit wins): a change is
//    sent; another computer signed in picks it up; the older side takes the newer; offline the keys still work.
// 4. Online (game server here, two guests): order keys reach the server's battle, control groups, a combat alert's spot
//    reaches the player and J goes there, and typing in chat gives no order.
// 5. Production (no test flag): no Controls button, the new keys do nothing, P still pauses.
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const root = process.argv[2];
let ok = true;
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
const UA = '11111111-1111-1111-1111-111111111111', UB = '22222222-2222-2222-2222-222222222222', UC = '33333333-3333-3333-3333-333333333333';
const USERS = { 'a@example.com': [UA, 'tok'], 'b@example.com': [UB, 'tokB'], 'c@example.com': [UC, 'tokC'] };
const TOK = { tok: UA, tokB: UB, tokC: UC };
const AUTH = { access: 'tok', refresh: 'ref', exp: Date.now() + 1e9, email: 'a@example.com', uid: UA };
const AUTH_C = { access: 'tokC', refresh: 'ref', exp: Date.now() + 1e9, email: 'c@example.com', uid: UC };

// The accounts (a mock of supabase/settings.sql as revised 2026-12-04, and enough of the rest for sign-in): one store
// per account, found by the request's token, shared by every context. The server's clock is this process's. net: offline
// (no answer), fail (answer set_keybinds with that HTTP status), refuse (answer it with null), hold ({ fn, uid } held back
// until hold.release()).
const clouds = {};
const cloudOf = (uid) => clouds[uid] || (clouds[uid] = { binds: null, at: 0, wrote: 0, sets: [] });
const net = { offline: false, fail: 0, refuse: false, hold: null };
const holdFor = (fn, uid) => { let release; const h = { fn, uid, done: new Promise((r) => { release = r; }) }; h.release = release; net.hold = h; return h; };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
async function mockSupabase(ctx) {
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, async (r) => {
    const u = r.request().url();
    if (net.offline) return r.abort();
    if (/auth\/v1\/verify/.test(u)) { const e = JSON.parse(r.request().postData() || '{}').email, x = USERS[e]; return x ? json(r, { access_token: x[1], refresh_token: 'ref', expires_in: 3600, user: { id: x[0], email: e } }) : json(r, {}, 400); }
    if (!/rpc\//.test(u)) return json(r, {});
    const uid = TOK[(r.request().headers().authorization || '').replace('Bearer ', '')];
    const fn = (/rpc\/(\w+)/.exec(u) || [])[1];
    if (net.hold && net.hold.fn === fn && net.hold.uid === uid) { const h = net.hold; net.hold = null; h.seen = true; await h.done; }
    if (fn === 'my_settings') { if (!uid) return json(r, null); const c = cloudOf(uid), now = Date.now(); return json(r, { binds: c.binds, at: c.at > now ? c.wrote : c.at, now }); }
    if (fn === 'set_keybinds') {
      if (!uid) return json(r, null);
      if (net.fail) return json(r, { message: 'error' }, net.fail);
      if (net.refuse) return json(r, null);
      const q = JSON.parse(r.request().postData() || '{}'), c = cloudOf(uid), now = Date.now();
      c.sets.push(q.p_binds);
      if (c.at > now) c.at = Math.min(c.wrote, now);   // (a future-dated row: back to when it was written)
      const at = Math.min(q.p_at, now), saved = !c.binds || c.at < at;
      if (saved) { c.binds = q.p_binds; c.at = at; c.wrote = now; }
      return json(r, { binds: c.binds, at: c.at, now, saved });
    }
    return json(r, []);
  });
}
async function newCtx(b, signedIn, fastMs = 0) {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 800 } });
  await mockSupabase(ctx);
  if (signedIn) await ctx.addInitScript((a) => { if (!localStorage.getItem('ps-auth') && !sessionStorage.getItem('signed-out')) localStorage.setItem('ps-auth', JSON.stringify(a)); }, signedIn === true ? AUTH : signedIn);
  if (fastMs) await ctx.addInitScript((ms) => { const real = Date.now; Date.now = () => real() + ms; }, fastMs);   // (a computer whose clock runs fast)
  return ctx;
}
// Sign A out, put a copy of A's keys on the computer, and sign A in again: Keys loads that copy and syncs it with the account.
// (Not a reload: headless Chromium sometimes reloads a file:// page before a fresh localStorage write is stored.)
async function relog(p, v) {
  await signOut(p); await p.waitForTimeout(200);
  await p.evaluate(({ k, v }) => localStorage.setItem(k, v), { k: 'rh-keys:' + UA, v });
  await signIn(p, 'a@example.com'); await p.evaluate(() => sessionStorage.removeItem('signed-out'));
}
const signIn = (p, email) => p.evaluate((e) => Account.verify(e, '123456'), email);
const signOut = (p) => p.evaluate(() => { sessionStorage.setItem('signed-out', '1'); Account.signOut(); });
const has = (list, key) => list.some((x) => x && x.stop && x.stop[0] === key);
async function open(ctx, q, start = true) {
  const p = await ctx.newPage();
  p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto('file://' + root + '/index.html' + q);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  if (start) {
    await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } const s = document.getElementById('splash'); if (s) s.remove(); });   // (the splash goes with the menu, skipped here)
    await p.waitForTimeout(1000);
    await loaded(p);
    await p.waitForTimeout(500);
    await p.evaluate(() => { G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true; });
  }
  return p;
}
// The battle loaded: the Loading card (ui.js showLoading) gone and staying gone for 1.5 s (it shows whenever loading
// falls behind, which on a busy machine can be after the first check).
const loaded = (p) => p.waitForFunction(() => {
  const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
  if (vis || window.__loadOkT === undefined) window.__loadOkT = now;
  return !vis && now - window.__loadOkT > 1500;
}, null, { timeout: 60000, polling: 100 });
const centre = (p, wx, wy, z) => p.evaluate(({ wx, wy, z }) => { const cam = __ps.cam, c = document.getElementById('game'); cam.z = z; const [X, Y] = toView(wx, wy); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2; }, { wx, wy, z });
const scr = (p, wx, wy) => p.evaluate(({ wx, wy }) => { const r = document.getElementById('game').getBoundingClientRect(), [x, y] = EditorHooks.w2s(wx, wy); return { x: x + r.left, y: y + r.top }; }, { wx, wy });
// The world point at the middle of the view.
const mid = (p) => p.evaluate(() => { const c = document.getElementById('game'), cam = __ps.cam; return { vx: cam.x + c.clientWidth / cam.z / 2, vy: cam.y + c.clientHeight / cam.z / 2 }; });
const viewOf = (p, x, y) => p.evaluate(({ x, y }) => { const [X, Y] = toView(x, y); return { vx: X, vy: Y }; }, { x, y });
const near = (a, b, tol = 3) => Math.abs(a.vx - b.vx) < tol && Math.abs(a.vy - b.vy) < tol;
// Spy on the world's command functions (the key handler calls them through their global names, as online does).
const spy = (p) => p.evaluate(() => {
  window.__calls = [];
  for (const f of ['commandStop', 'commandAttackMove', 'commandAttackGround', 'commandUnloadAt', 'commandGuard']) {
    const o = window[f]; if (typeof o !== 'function' || o.__spied) continue;
    window[f] = function (...a) { __calls.push([f, Array.isArray(a[0]) ? a[0].length : 0]); return o.apply(this, a); }; window[f].__spied = true;
  }
});
const calls = (p) => p.evaluate(() => { const c = __calls; window.__calls = []; return c; });
const key = async (p, k) => { await p.keyboard.press(k); await p.waitForTimeout(80); };
// Opens the Controls page through the menu (P, Options, Controls).
async function openControls(p) {
  await loaded(p);
  await key(p, 'p');
  await p.click('#menu [data-panel="main"] [data-view="options"], #menu [data-view="options"]:visible');
  await p.click('#controlsBtn');
  await p.waitForSelector('#kbPage .kb-table');
}
const slot = (p, id, i = 0) => p.click(`#kbPage [data-kb="${id}"][data-slot="${i}"]`);
const binds = (p, id) => p.evaluate((id) => Keys.binds(id), id);

(async () => {
  const b = await chromium.launch();
  // ============ 1. single player: the order keys, groups, alerts ============
  let ctx = await newCtx(b, false);
  let p = await open(ctx, '?pcproto=1');
  await spy(p);
  let t = await p.evaluate(() => {
    const me = G.teams[G.me], foe = G.teams.find((x) => x.id !== G.me);
    for (const u of unitsOf(G.me).concat(unitsOf(foe.id))) u.alive = false;
    const c = { x: WORLD / 2, y: WORLD / 2 };
    const spot = (dx, dy) => { for (let r = 0; r < 30; r++) for (let a = 0; a < 8; a++) { const x = c.x + dx + Math.cos(a) * r * 8, y = c.y + dy + Math.sin(a) * r * 8; if (passableAt(x, y)) return { x, y }; } return { x: c.x + dx, y: c.y + dy }; };
    const tanks = [0, 1, 2].map((i) => { const s = spot(-40 + i * 22, 0); return addUnit('mtank', me, s.x, s.y); });
    const s4 = spot(-40, 40), extra = addUnit('mtank', me, s4.x, s4.y);
    const s5 = spot(-60, -500), far = addUnit('mtank', me, s5.x, s5.y);   // off screen
    const s6 = spot(220, 40), enemy = addUnit('mtank', foe, s6.x, s6.y);
    window.__t = { tanks, extra, far, enemy, c };
    G.selection = []; G.paused = true;   // (still: the group's middle and the camera do not drift; keys and clicks still give orders)
    return { cx: c.x, cy: c.y };
  });
  await centre(p, t.cx, t.cy, 3); await p.waitForTimeout(400);
  const ground = await scr(p, t.cx + 60, t.cy - 70);
  const sel = (what) => p.evaluate((w) => { G.selection = w === 'tanks' ? __t.tanks.slice() : []; }, what);
  // Stop
  await sel('tanks'); await key(p, 'x');
  let c = await calls(p);
  check(c.length === 1 && c[0][0] === 'commandStop' && c[0][1] === 3, `X: Stop for the 3 selected tanks (${JSON.stringify(c)})`);
  await sel(''); await key(p, 'x'); c = await calls(p);
  check(c.length === 0, 'X with nothing selected: no order');
  // Guard: the next click is the area
  await sel('tanks'); await key(p, 'g');
  let g = await p.evaluate(() => !!(G.place && G.place.guard && G.place.guard.length === 3));
  const under = await p.evaluate((at) => { const e = document.elementFromPoint(at.x, at.y); return e ? (e.id || e.className || e.tagName) + (e.id ? '' : ' in ' + (e.parentElement && (e.parentElement.id || e.parentElement.className))) + ' src=' + String(e.src || '').slice(0, 60) + ' style=' + (e.getAttribute('style') || '').slice(0, 120) : ''; }, ground);
  if (!/^game /.test(under)) console.log('note: under the click point with Guard armed:', under);
  await p.mouse.move(ground.x - 5, ground.y - 5); await p.mouse.move(ground.x, ground.y); await p.waitForTimeout(100);
  await p.mouse.click(ground.x, ground.y); await p.waitForTimeout(100); c = await calls(p);
  check(g && c.some((x) => x[0] === 'commandGuard' && x[1] === 3), `G: Guard waits for its click (${g}), then guards there (${JSON.stringify(c)})`);
  // Attack ground: the button lights, the cursor, the click; Esc lets it go
  await sel('tanks'); await p.waitForTimeout(250); await key(p, 'f'); await p.waitForTimeout(250);
  let lit = await p.evaluate(() => { const b = [...document.querySelectorAll(':is(#selBtns, .cs-cmds, .cs-right) [data-act="span"]')].find((x) => x.offsetParent); return !!b && b.getAttribute('aria-pressed') === 'true'; });
  await p.mouse.move(ground.x, ground.y); await p.waitForTimeout(150);
  let cur = await p.evaluate(() => __ps.cursorName());
  await p.mouse.click(ground.x, ground.y); await p.waitForTimeout(100); c = await calls(p);
  const spotT = await p.evaluate(() => __t.tanks.every((u) => u.target && u.target.kind === 'spot'));
  check(lit && cur === 'attackGround' && spotT, `F: Attack ground (button lit ${lit}, cursor ${cur}, tanks fire at the spot ${spotT})`);
  await sel('tanks'); await key(p, 'f'); await key(p, 'Escape');
  g = await p.evaluate((at) => { const r = document.getElementById('game').getBoundingClientRect(); return { cur: __ps.resolveTap(at.x - r.left, at.y - r.top, false, false).cur, sel: G.selection.length }; }, ground);
  check(g.cur === 'move' && g.sel === 3, `Esc lets Attack ground go and keeps the selection (${JSON.stringify(g)})`);
  // Attack move: the selection only; with nothing selected every unit (as the AUTO picker)
  await sel('tanks'); await key(p, 'q'); await p.mouse.move(ground.x, ground.y); await p.waitForTimeout(150);
  cur = await p.evaluate(() => __ps.cursorName());
  await p.mouse.click(ground.x, ground.y); await p.waitForTimeout(100); c = await calls(p);
  check(cur === 'attack' && c.length === 1 && c[0][0] === 'commandAttackMove' && c[0][1] === 3, `Q with 3 tanks selected: Attack move for those 3 only (cursor ${cur}, ${JSON.stringify(c)})`);
  await sel(''); await key(p, 'q'); await p.mouse.click(ground.x, ground.y); await p.waitForTimeout(100); c = await calls(p);
  check(c.length === 1 && c[0][0] === 'commandAttackMove' && c[0][1] === 5, `Q with nothing selected: every unit (5) (${JSON.stringify(c)})`);
  // key repeat: Q held down (one press, then the keyboard's repeats) arms Attack move once, not on-off-on-off
  await sel('tanks'); await p.keyboard.down('q'); for (let i = 0; i < 3; i++) { await p.waitForTimeout(40); await p.keyboard.down('q'); } await p.keyboard.up('q'); await p.waitForTimeout(60);
  g = await p.evaluate((at) => { const r = document.getElementById('game').getBoundingClientRect(); return __ps.resolveTap(at.x - r.left, at.y - r.top, false, false).cur; }, ground);
  await key(p, 'Escape'); c = await calls(p);
  check(g === 'attack' && c.length === 0, `repeat: Q held (1 press + 3 repeats) arms Attack move once (cursor ${g})`);
  // key repeat: a held pan key goes on panning at the same speed
  const pr = await p.evaluate(async () => {
    G.paused = false; const cam = __ps.cam, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frame(); const x0 = cam.x, t0 = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
    while (performance.now() - t0 < 600) { await new Promise((r) => setTimeout(r, 33)); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', repeat: true })); }
    const held = performance.now() - t0; window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', code: 'KeyD' })); await frame();
    const x1 = cam.x; await new Promise((r) => setTimeout(r, 300)); await frame(); G.paused = true;
    return { px: Math.round((x1 - x0) * cam.z), want: Math.round(875 * held / 1000), after: Math.round((cam.x - x1) * cam.z) };
  });
  check(Math.abs(pr.px - pr.want) <= pr.want * 0.15 && pr.after === 0, `repeat: D held with repeats pans on at 875 px/s (${pr.px} px, want ${pr.want}) and stops on release (${pr.after} px after)`);
  // key repeat with Ctrl, Alt or Cmd held: an arrow held through the keyboard's repeats never pans (as its first press)
  for (const mod of ['Control', 'Alt', 'Meta']) {
    await p.evaluate(() => { G.paused = false; }); await p.waitForTimeout(100);
    const c0 = await p.evaluate(() => [__ps.cam.x, __ps.cam.y]);
    await p.keyboard.down(mod); await p.keyboard.down('ArrowRight');
    for (let i = 0; i < 12; i++) { await p.waitForTimeout(33); await p.keyboard.down('ArrowRight'); }
    await p.keyboard.up('ArrowRight'); await p.keyboard.up(mod); await p.waitForTimeout(150);
    const c1 = await p.evaluate(() => { G.paused = true; return [__ps.cam.x, __ps.cam.y]; });
    check(c1[0] === c0[0] && c1[1] === c0[1], `repeat: ${mod}+→ held (1 press + 12 repeats) leaves the camera (moved ${Math.round(c1[0] - c0[0])}, ${Math.round(c1[1] - c0[1])})`);
  }
  await centre(p, t.cx, t.cy, 3); await p.waitForTimeout(150);
  // Select all on screen
  await sel(''); await key(p, 'e');
  g = await p.evaluate(() => ({ n: G.selection.length, hasFar: G.selection.includes(__t.far), foe: G.selection.some((u) => u.team !== G.me) }));
  check(g.n === 4 && !g.hasFar && !g.foe, `E: selects the 4 tanks on screen, not the one off screen nor the enemy (${JSON.stringify(g)})`);
  // Unload at: a loaded Transport by a beach (as pc-controls.js)
  const sea = await p.evaluate(() => {
    let best = -1, bd = 1e9, beach = null;
    for (let c = 0; c < NCELLS; c++) {
      if (G.terr[c] !== 4) continue;
      const x = cellX(c), y = cellY(c); let land = -1;
      for (const [dx, dy] of DIRS8) { const k = idx(x + dx * 2, y + dy * 2); if (inMap(x + dx * 2, y + dy * 2) && G.terr[k] !== 4 && passableAt(...Object.values(cellCenter(k)))) land = k; }
      let deep = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inMap(x + i, y + j) && G.terr[idx(x + i, y + j)] === 4) deep++;
      const q = cellCenter(c), d = Math.hypot(q.x - WORLD / 2, q.y - WORLD / 2);
      if (land >= 0 && deep >= 14 && d < bd) { bd = d; best = c; beach = cellCenter(land); }
    }
    if (best < 0) return null;
    const q = cellCenter(best), lst = addUnit('lst', G.teams[G.me], q.x, q.y); setGuard(lst, q.x, q.y);
    lst.cargo = [0, 1, 2].map(() => ({ type: 'rifle', hp: 50, rank: 0, kills: 0, kw: 0, born: 0 }));
    __t.lst = lst; __t.beach = beach; G.selection = [lst];
    return { x: q.x, y: q.y, bx: beach.x, by: beach.y };
  });
  if (!sea) check(false, 'no water by a beach for Unload at');
  else {
    await centre(p, sea.x, sea.y, 3); await p.waitForTimeout(400);
    await key(p, 'u'); await p.waitForTimeout(250);
    lit = await p.evaluate(() => { const b = [...document.querySelectorAll(':is(#selBtns, .cs-cmds, .cs-right) [data-act="dropat"]')].find((x) => x.offsetParent); return !!b && b.getAttribute('aria-pressed') === 'true'; });
    const bp = await scr(p, sea.bx, sea.by);
    await p.mouse.move(bp.x, bp.y); await p.waitForTimeout(150); cur = await p.evaluate(() => __ps.cursorName());
    await p.mouse.click(bp.x, bp.y); await p.waitForTimeout(100); c = await calls(p);
    const drop = await p.evaluate(() => !!(__t.lst.order && __t.lst.order.drop));
    check(lit && cur === 'unload' && c.some((x) => x[0] === 'commandUnloadAt') && drop, `U: Unload at (button lit ${lit}, cursor ${cur}, order ${drop})`);
    await p.evaluate(() => { __t.lst.alive = false; });
    await centre(p, t.cx, t.cy, 3); await p.waitForTimeout(200);
  }
  // Control groups
  await sel('tanks'); await p.keyboard.press('Control+1'); await p.waitForTimeout(80);
  await sel(''); await key(p, '1');
  g = await p.evaluate(() => G.selection.length);
  check(g === 3, `Ctrl+1 then 1: the group of 3 is selected again (${g})`);
  // key repeat: 1 held picks the group once; the repeats are not a double press, so the view stays put
  await centre(p, t.cx + 400, t.cy + 300, 3); await p.waitForTimeout(500);
  const b4 = await mid(p);
  await sel(''); await p.keyboard.down('1'); for (let i = 0; i < 4; i++) { await p.waitForTimeout(40); await p.keyboard.down('1'); } await p.keyboard.up('1'); await p.waitForTimeout(80);
  const held1 = await mid(p); g = await p.evaluate(() => G.selection.length);
  check(g === 3 && near(b4, held1), `repeat: 1 held (1 press + 4 repeats) selects group 1 (${g}) and leaves the view (${near(b4, held1)})`);
  await p.waitForTimeout(450); await sel(''); await key(p, '1'); await p.waitForTimeout(60); await key(p, '1'); await p.waitForTimeout(150);
  const twice = await mid(p);
  check(!near(b4, twice), `two deliberate presses of 1 still centre the view on the group (moved ${!near(b4, twice)})`);
  // Ctrl+1 still keeps the selection as group 1 (after the repeat handling): 2 tanks now
  await p.waitForTimeout(450);
  await p.evaluate(() => { G.selection = G.selection.slice(0, 2); }); await p.keyboard.press('Control+1'); await p.waitForTimeout(80);
  await sel(''); await p.waitForTimeout(450); await key(p, '1'); g = await p.evaluate(() => G.selection.length);
  check(g === 2, `Ctrl+1 keeps the current selection (2 tanks) as group 1 (${g} selected by 1)`);
  await p.waitForTimeout(450); await sel('tanks'); await p.keyboard.press('Control+1'); await p.waitForTimeout(450);   // (group 1 back to the 3 tanks)
  await p.waitForTimeout(450);
  await sel(''); await p.keyboard.press('Shift+1'); await p.waitForTimeout(80); g = await p.evaluate(() => G.selection.length);
  await p.waitForTimeout(450); await sel('');
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true })));
  const g2 = await p.evaluate(() => G.selection.length);
  check(g === 3 && g2 === 3, `Shift+1 in play is group 1, by its physical key (Playwright ${g}; key '!' code Digit1: ${g2})`);
  await p.waitForTimeout(450);
  await centre(p, t.cx + 400, t.cy + 300, 3); await p.waitForTimeout(100);
  const before = await mid(p);
  await key(p, '1'); await p.waitForTimeout(450); await key(p, '1');   // (not quick: stays)
  const slow = await mid(p);
  await p.keyboard.press('1'); await p.waitForTimeout(120); await p.keyboard.press('1'); await p.waitForTimeout(80);
  const after = await mid(p), want = await p.evaluate(() => { const l = __t.tanks; const [X, Y] = toView(l.reduce((s, u) => s + u.x, 0) / 3, l.reduce((s, u) => s + u.y, 0) / 3); return { vx: X, vy: Y }; });
  check(near(before, slow) && near(after, want), `1 twice quickly centres the view on the group (slow presses stay put ${near(before, slow)}; quick: ${near(after, want)})`);
  await p.evaluate(() => { __t.tanks[0].alive = false; __t.tanks[1].team = 1 - G.me; });   // one dead, one taken over
  await sel(''); await key(p, '1');
  g = await p.evaluate(() => G.selection.map((u) => u.id));
  const left = await p.evaluate(() => [__t.tanks[2].id]);
  check(JSON.stringify(g) === JSON.stringify(left), `1 after one tank died and one changed sides: only the one still yours (${g})`);
  await p.evaluate(() => { __t.tanks[1].team = G.me; });
  await sel(''); await p.keyboard.press('Control+2'); await key(p, '2');
  check((await p.evaluate(() => G.selection.length)) === 0, 'Ctrl+2 with nothing selected clears group 2');
  // Attack alerts from real damage (alerts.js since 2026-12-17: one incident per place, kept KEEP s after its last hit; the old
  // five-entry G.alertLog holds only the other located alerts now, Unit lost and the like): Ore Trucks hit in six places far apart
  await p.evaluate(() => { G.paused = false; });   // (the battle clock has to run: incidents are seen and kept in battle time, and a pause stops them)
  await p.waitForTimeout(300);
  const alerts = await p.evaluate(() => {
    const me = G.teams[G.me], att = __t.enemy, out = [];
    // six open places, each more than two incident radii from the others (alerts.js GROUP_R: hits closer than that are one incident)
    const far = 2.2 * Alerts.T.GROUP_R, pts = [];
    for (let r = 500; r <= 1100 && pts.length < 6; r += 150) for (let a = 0; a < 24 && pts.length < 6; a++) {
      const x = WORLD / 2 + Math.cos(a * Math.PI / 12) * r, y = WORLD / 2 + Math.sin(a * Math.PI / 12) * r;
      if (passableAt(x, y) && pts.every(([px, py]) => Math.hypot(px - x, py - y) > far)) pts.push([x, y]);
    }
    for (const [x, y] of pts) {
      me.cool = {};
      const u = addUnit('harv', me, x, y);
      damage(u, 1, 'SA', att, att);
      out.push({ x: Math.round(u.x), y: Math.round(u.y), id: u.id });
    }
    return { out, st: { t: +G.t.toFixed(2), me: G.me, hp: out.map((o) => { const u = G.byId.get(o.id); return u ? [+u.hp.toFixed(0), +u.hitT.toFixed(2), u.alive] : null; }) } };
  });
  await p.waitForTimeout(600);
  const incs = await p.evaluate(() => Alerts.list.map((i) => [Math.round(i.x), Math.round(i.y)]));
  check(incs.length === 6 && alerts.out.every((o) => incs.some((i) => Math.abs(i[0] - o.x) <= 2 && Math.abs(i[1] - o.y) <= 2)), `real damage to Ore Trucks in six places: six incidents, each at its truck (${JSON.stringify(incs)} for ${JSON.stringify(alerts.out.map((o) => [o.x, o.y]))}, ${JSON.stringify(alerts.st)})`);
  const jumps = [];
  for (let i = 0; i < 7; i++) { await key(p, 'j'); const m = await mid(p); jumps.push(m); }
  let jOk = true;
  for (let i = 0; i < 7; i++) { const a = alerts.out[5 - (i % 6)], w = await viewOf(p, a.x, a.y); if (!near(jumps[i], w, 4)) jOk = false; }
  check(jOk, 'J: the newest incident, then the five older ones, then the newest again');
  await p.evaluate(() => { G.paused = true; });
  // a located alert of the other kind (a unit lost) is kept across a save and Continue, and J goes there once the incidents are gone
  const lost = await p.evaluate(() => {
    const me = G.teams[G.me], att = __t.enemy; me.cool = {}; let x = WORLD / 2 + 300, y = WORLD / 2 + 300; while (!passableAt(x, y)) x += 8;
    const u = addUnit('rifle', me, x, y); damage(u, 9999, 'HE', att, att);
    return { x: Math.round(u.x), y: Math.round(u.y), alive: u.alive };
  });
  await p.waitForTimeout(400);
  const logged = await p.evaluate(() => (G.alertLog || []).map((a) => [Math.round(a.x), Math.round(a.y), a.msg]));
  const saved = await p.evaluate(async () => { const c = __ps.cam; await SaveGame.save({ faction: G.teams[G.me].faction, diffKey: 'normal', cam: { x: c.x, y: c.y, z: c.z, view: VIEW.rot }, match: null }); G.alertLog = []; return !!(await SaveGame.info()); });
  await p.evaluate(async () => { await __ps.continueMission('auto'); });
  await p.waitForTimeout(1500);
  g = await p.evaluate(() => (G.alertLog || []).length);
  const incAfter = await p.evaluate(() => Alerts.list.length);
  await key(p, 'j');
  const afterLoad = await mid(p), l0 = logged[0], wLost = l0 ? await viewOf(p, l0[0], l0[1]) : { vx: -1, vy: -1 };
  check(!lost.alive && logged.length >= 1 && saved && g === logged.length && incAfter === 0 && near(afterLoad, wLost, 4),
    `a unit lost is logged (${JSON.stringify(logged[0])}), kept across a save and Continue (${g} of ${logged.length}); the incidents are not (${incAfter}); J goes to it`);
  // a text field takes the keys
  await spy(p);
  await p.evaluate(() => { const i = document.createElement('input'); i.id = 'tf'; i.style.cssText = 'position:fixed;left:10px;top:10px;z-index:99'; document.body.append(i); G.selection = unitsOf(G.me).filter((u) => u.def.weapon).slice(0, 3); });
  await p.click('#tf'); await p.keyboard.type('xgqfue1j'); await p.waitForTimeout(150);
  g = await p.evaluate(() => ({ place: !!G.place, n: G.selection.length }));
  c = await calls(p);
  check(c.length === 0 && !g.place && g.n === 3, `typing "xgqfue1j" in a text field gives no order (${JSON.stringify(c)}, ${JSON.stringify(g)})`);
  await p.evaluate(() => document.getElementById('tf').remove());
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 2).join(' | '));
  await ctx.close();

  // ============ 2. the Controls page ============
  ctx = await newCtx(b, false);
  p = await open(ctx, '?pcproto=1');
  await spy(p);
  await openControls(p);
  const rows = await p.evaluate(() => document.querySelectorAll('#kbPage [data-kb]').length / 2);
  const mouse = await p.evaluate(() => document.getElementById('kbPage').textContent.includes('Mouse wheel'));
  check(rows >= 14 && mouse, `Controls page lists ${rows} changeable actions with main and alternate keys, and the mouse (${mouse})`);
  await slot(p, 'stop'); await key(p, 'z');
  check((await binds(p, 'stop'))[0] === 'z', 'Stop rebound to Z on the page');
  await slot(p, 'stop'); await key(p, 'Escape');
  g = await p.evaluate(() => ({ cap: Keys.capturing, view: document.getElementById('menu').dataset.view, hidden: document.getElementById('menu').hidden }));
  check((await binds(p, 'stop'))[0] === 'z' && !g.cap && g.view === 'controls' && !g.hidden, `Esc cancels choosing a key (menu stays: ${JSON.stringify(g)})`);
  await slot(p, 'stop'); await key(p, 'Tab');
  const tabMsg = await p.evaluate(() => document.getElementById('kbStatus').textContent);
  await key(p, 'Escape');
  check((await binds(p, 'stop'))[0] === 'z' && /browser/.test(tabMsg), `Tab refused ("${tabMsg}")`);
  // the control-group keys, by the same test as in play: Shift+1 (! on a US keyboard), the digit row and the keypad
  for (const [k, name] of [['Shift+1', 'Shift+1 (!)'], ['Digit5', '5 on the digit row'], ['Numpad1', 'keypad 1'], ['Shift+Numpad7', 'Shift + keypad 7']]) {
    await slot(p, 'stop'); await p.keyboard.press(k); await p.waitForTimeout(60);
    const m = await p.evaluate(() => document.getElementById('kbStatus').textContent), cap = await p.evaluate(() => Keys.capturing);
    await key(p, 'Escape');
    check((await binds(p, 'stop'))[0] === 'z' && /control groups/.test(m) && cap, `${name} refused as a binding ("${m}")`);
  }
  {   // the event a US keyboard sends for Shift+1: key '!', code Digit1
    await slot(p, 'stop');
    await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true, bubbles: true })));
    const m = await p.evaluate(() => document.getElementById('kbStatus').textContent);
    await key(p, 'Escape');
    check((await binds(p, 'stop'))[0] === 'z' && /control groups/.test(m), `'!' from the 1 key (US Shift+1) refused as a binding ("${m}")`);
  }
  // a clash: Guard to Z (Stop's): Cancel, then Swap
  await slot(p, 'guard'); await key(p, 'z');
  const ask = await p.evaluate(() => { const a = document.querySelector('#kbPage .kb-ask'); return a ? a.textContent : ''; });
  await p.click('#kbPage [data-kbswap="0"]');
  check(/Stop/.test(ask) && (await binds(p, 'guard'))[0] === 'g' && (await binds(p, 'stop'))[0] === 'z', `a clash names the other action ("${ask.slice(0, 60)}…"); Cancel keeps both`);
  await slot(p, 'guard'); await key(p, 'z'); await p.click('#kbPage [data-kbswap="1"]');
  const sw = [(await binds(p, 'guard'))[0], (await binds(p, 'stop'))[0]];
  check(sw[0] === 'z' && sw[1] === 'g', `Swap: Guard Z, Stop G (${sw})`);
  // Backspace clears an alternate
  await slot(p, 'pause', 1); await key(p, 'Backspace');
  check((await binds(p, 'pause'))[1] === '', 'Backspace clears Pause\'s alternate (Space)');
  // in the battle: old keys dead, new keys work
  await key(p, 'p'); await p.waitForTimeout(300);
  await p.evaluate(() => { G.selection = unitsOf(G.me).filter((u) => u.def.weapon).slice(0, 2); if (!G.selection.length) G.selection = [addUnit('mtank', G.teams[G.me], WORLD / 2, WORLD / 2)]; });
  await key(p, 'x'); c = await calls(p);
  const xDead = c.length === 0;
  await key(p, 'g'); c = await calls(p);
  const gStop = c.length === 1 && c[0][0] === 'commandStop';
  await key(p, 'z');
  const zGuard = await p.evaluate(() => !!(G.place && G.place.guard));
  await key(p, 'Escape');
  await key(p, ' ');
  const spaceDead = await p.evaluate(() => document.getElementById('menu').hidden);
  check(xDead && gStop && zGuard && spaceDead, `in battle: X does nothing (${xDead}), G stops (${gStop}), Z guards (${zGuard}), Space no longer pauses (${spaceDead})`);
  // kept after a reload
  await p.reload(); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  const kept = [(await binds(p, 'stop'))[0], (await binds(p, 'guard'))[0], (await binds(p, 'pause'))[1]];
  check(kept[0] === 'g' && kept[1] === 'z' && kept[2] === '', `kept after a reload (${JSON.stringify(kept)})`);
  // Reset to defaults
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; });
  await p.waitForTimeout(2000);
  await openControls(p);
  await p.click('#kbPage [data-kbreset]');
  const reset = [(await binds(p, 'stop'))[0], (await binds(p, 'guard'))[0], (await binds(p, 'pause'))[1], await p.evaluate(() => JSON.stringify(Keys.saved.binds))];
  check(reset[0] === 'x' && reset[1] === 'g' && reset[2] === ' ' && reset[3] === '{}', `Reset to defaults (${JSON.stringify(reset)})`);
  if (p.errs.length) check(false, 'page errors: ' + p.errs.slice(0, 2).join(' | '));
  await ctx.close();

  // ============ 3. account sync (mock of supabase/settings.sql) ============
  const ctxA = await newCtx(b, true);
  let A = await open(ctxA, '?pcproto=1');
  await A.waitForTimeout(500);
  await openControls(A); await slot(A, 'stop'); await key(A, 'i');
  await A.waitForTimeout(600);
  check(cloudOf(UA).binds && cloudOf(UA).binds.stop[0] === 'i' && cloudOf(UA).at > 0, `computer A: Stop to I is sent to the account (${JSON.stringify(cloudOf(UA).binds)})`);
  const st = await A.evaluate(() => document.getElementById('kbStatus').textContent);
  check(/in your account/.test(st), `the page says so ("${st}")`);
  const ctxB = await newCtx(b, true);
  let B = await open(ctxB, '?pcproto=1', false);
  await B.waitForTimeout(1200);
  check((await binds(B, 'stop'))[0] === 'i', 'computer B, signed in: picks up Stop I from the account');
  // B edits later: newer, so A takes it at its next sign-in check (a reload)
  await B.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; }); await B.waitForTimeout(1500);
  await openControls(B); await slot(B, 'home'); await key(B, 'k'); await B.waitForTimeout(600);
  await A.reload(); await A.waitForFunction(() => window.__ps && __ps.startGame); await A.waitForTimeout(1200);
  check((await binds(A, 'home'))[0] === 'k' && (await binds(A, 'stop'))[0] === 'i', 'B\'s newer change (Home K) reaches A; A\'s own (Stop I) stays');
  // A has an older local copy: the account's newer one wins; a newer local copy is sent up
  await A.waitForFunction(() => Keys.status === 'synced', null, { timeout: 10000 });
  await relog(A, JSON.stringify({ at: 5, binds: { stop: ['b', ''] } }));
  await A.waitForTimeout(1200);
  check((await binds(A, 'stop'))[0] === 'i' && cloudOf(UA).binds.stop[0] === 'i', 'an older copy on the computer gives way to the account\'s newer one');
  await A.waitForFunction(() => Keys.status === 'synced', null, { timeout: 10000 });   // (the last check's sync done: its save would overwrite the copy below)
  const future = Date.now() + 1500;
  await relog(A, JSON.stringify({ at: future, binds: { stop: ['n', ''] } }));
  for (let i = 0; i < 60 && cloudOf(UA).binds.stop[0] !== 'n'; i++) await A.waitForTimeout(100);
  const nw = cloudOf(UA).binds.stop[0] === 'n' && cloudOf(UA).at <= Date.now();
  check(nw, 'a newer copy on the computer is sent to the account (stamped no later than the server\'s now)');
  // offline: the change is kept on the computer and works; the account is updated when it can be reached
  net.offline = true;
  await A.waitForTimeout(2000);   // (the edit below is newer than the account's copy)
  await A.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; }); await A.waitForTimeout(1500);
  await spy(A);
  await openControls(A); await slot(A, 'stop'); await key(A, 'm'); await A.waitForTimeout(800);
  const offMsg = await A.evaluate(() => document.getElementById('kbStatus').textContent);
  await key(A, 'p'); await A.waitForTimeout(200);
  await A.evaluate(() => { G.selection = [addUnit('mtank', G.teams[G.me], WORLD / 2, WORLD / 2)]; });
  await key(A, 'm'); c = await calls(A);
  check(c.length === 1 && c[0][0] === 'commandStop' && /could not be reached/.test(offMsg), `offline: Stop on M works at once; "${offMsg}"`);
  net.offline = false;
  await A.evaluate(() => window.dispatchEvent(new Event('online'))); await A.waitForTimeout(800);
  check(cloudOf(UA).binds.stop[0] === 'm', 'back online: the account gets Stop M');
  for (const P of [A, B]) if (P.errs.length) check(false, 'page errors: ' + P.errs.slice(0, 2).join(' | '));

  // ---- account isolation: each account and signed out keep their own keys; late answers are dropped ----
  const seen = async (h) => { for (let i = 0; i < 100 && !h.seen; i++) await A.waitForTimeout(50); return !!h.seen; };
  await A.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; }); await A.waitForTimeout(1500);
  await openControls(A);
  // signing out while A's save is under way
  let h = holdFor('set_keybinds', UA);
  await slot(A, 'stop'); await key(A, 'o'); await seen(h);
  await signOut(A); await A.waitForTimeout(200);
  const out1 = { scope: await A.evaluate(() => Keys.scope), stop: (await binds(A, 'stop'))[0] };
  h.release(); await A.waitForTimeout(700);
  const out2 = { stop: (await binds(A, 'stop'))[0], status: await A.evaluate(() => Keys.status), guest: await A.evaluate(() => localStorage.getItem('rh-keys')) };
  check(out1.scope === '' && out1.stop === 'x' && out2.stop === 'x' && out2.status === '' && !/"o"/.test(out2.guest || '') && cloudOf(UA).binds.stop[0] === 'o',
    `signed out during A's save: the signed-out keys are in use (Stop ${out1.stop}), A's late answer changes nothing here (Stop ${out2.stop}, status "${out2.status}"); the save reached A's own account`);
  // signed out, keys of their own
  await slot(A, 'stop'); await key(A, 'l'); await A.waitForTimeout(300);
  const anyL = Object.values(clouds).some((c) => has(c.sets, 'l'));
  check((await binds(A, 'stop'))[0] === 'l' && !anyL, 'signed out: Stop L kept on the computer, sent to no account');
  // switching from A to B while A's my_settings is under way (and A's account has newer keys meanwhile)
  h = holdFor('my_settings', UA);
  await signIn(A, 'a@example.com'); await seen(h);
  const stopA = (await binds(A, 'stop'))[0];
  Object.assign(cloudOf(UA), { binds: { stop: ['t', ''] }, at: Date.now(), wrote: Date.now() });
  await signOut(A); await signIn(A, 'b@example.com'); await A.waitForTimeout(500);
  h.release(); await A.waitForTimeout(900);
  const bNow = { scope: await A.evaluate(() => Keys.scope), stop: (await binds(A, 'stop'))[0] };
  const leakB = ['o', 't', 'l', 'm', 'n', 'i'].filter((k) => has(cloudOf(UB).sets, k));
  check(stopA === 'o' && bNow.scope === UB && bNow.stop === 'x' && !leakB.length,
    `A to B with A's answer late: A had its own Stop O; B starts from its own (Stop ${bNow.stop}), A's answer is dropped, none of A's or the signed-out keys reach B (${leakB.join(',') || 'none'})`);
  await slot(A, 'stop'); await key(A, 'b'); await A.waitForTimeout(600);
  check(cloudOf(UB).binds && cloudOf(UB).binds.stop[0] === 'b' && cloudOf(UA).binds.stop[0] === 't', 'B\'s edit (Stop B) goes to B only; A\'s account keeps its own');
  // switching back from B to A while B's save is under way
  h = holdFor('set_keybinds', UB);
  await slot(A, 'stop'); await key(A, 'z'); await seen(h);
  await signOut(A); await signIn(A, 'a@example.com'); await A.waitForTimeout(800);
  h.release(); await A.waitForTimeout(800);
  const aBack = { scope: await A.evaluate(() => Keys.scope), stop: (await binds(A, 'stop'))[0], local: await A.evaluate((u) => JSON.parse(localStorage.getItem('rh-keys:' + u) || '{}'), UA) };
  check(aBack.scope === UA && aBack.stop === 't' && aBack.local.binds.stop[0] === 't' && !has(cloudOf(UA).sets, 'z') && !has(cloudOf(UA).sets, 'b'),
    `B to A with B's save late: A's own keys (Stop ${aBack.stop}, from its account), B's answer dropped, nothing of B's sent to A`);
  await signOut(A); await A.waitForTimeout(300);
  check((await binds(A, 'stop'))[0] === 'l', 'signed out again: the signed-out keys (Stop L) are back');

  // ---- clocks: a computer whose clock is an hour fast, and an account row stamped in the future ----
  const ctxF = await newCtx(b, AUTH_C, 3600000), ctxN = await newCtx(b, AUTH_C);
  const F = await open(ctxF, '?pcproto=1'); await F.waitForTimeout(800);
  await openControls(F); await slot(F, 'stop'); await key(F, 'k'); await F.waitForTimeout(700);
  const fAt = await F.evaluate(() => Keys.saved.at);
  check(cloudOf(UC).binds && cloudOf(UC).binds.stop[0] === 'k' && cloudOf(UC).at <= Date.now() && Math.abs(fAt - Date.now()) < 5000,
    `fast clock: the edit is stamped on the server's clock (${Math.round((fAt - Date.now()) / 1000)} s off, not an hour)`);
  const N = await open(ctxN, '?pcproto=1'); await N.waitForTimeout(1200);
  const nGot = (await binds(N, 'stop'))[0];
  await openControls(N); await slot(N, 'stop'); await key(N, 'n'); await N.waitForTimeout(700);
  check(nGot === 'k' && cloudOf(UC).binds.stop[0] === 'n', `a later edit on a computer with the right clock wins (picked up K, then Stop N kept: ${cloudOf(UC).binds.stop[0]})`);
  await F.reload(); await F.waitForFunction(() => window.__ps && __ps.startGame); await F.waitForTimeout(1200);
  check((await binds(F, 'stop'))[0] === 'n', 'the fast computer takes the newer edit at its next check');
  Object.assign(cloudOf(UC), { at: Date.now() + 86400000, wrote: Date.now() - 60000 });   // (a row written a minute ago, stamped a day ahead)
  await slot(N, 'stop'); await key(N, 'y'); await N.waitForTimeout(700);
  check(cloudOf(UC).binds.stop[0] === 'y' && cloudOf(UC).at <= Date.now(), 'a future-dated row recovers: the next edit is kept');
  // the account refuses, or answers with an error: the keys keep working here and the page says so
  net.refuse = true;
  await slot(N, 'stop'); await key(N, 'c'); await N.waitForTimeout(700);
  const refMsg = await N.evaluate(() => document.getElementById('kbStatus').textContent);
  await key(N, 'p'); await N.waitForTimeout(300); await spy(N);
  await N.evaluate(() => { G.selection = [addUnit('mtank', G.teams[G.me], WORLD / 2, WORLD / 2)]; });
  await key(N, 'c'); c = await calls(N);
  net.refuse = false;
  check(/refused/.test(refMsg) && c.length === 1 && c[0][0] === 'commandStop' && cloudOf(UC).binds.stop[0] === 'y', `refused save: "${refMsg}"; Stop on C works`);
  net.fail = 500;
  await openControls(N); await slot(N, 'stop'); await key(N, 'i'); await N.waitForTimeout(700);
  const errMsg = await N.evaluate(() => document.getElementById('kbStatus').textContent);
  net.fail = 0;
  check(/error 500/.test(errMsg) && (await binds(N, 'stop'))[0] === 'i', `server error: "${errMsg}"; Stop on I kept here`);
  for (const P of [F, N]) if (P.errs.length) check(false, 'page errors: ' + P.errs.slice(0, 2).join(' | '));
  await ctxF.close(); await ctxN.close();
  await ctxA.close(); await ctxB.close();

  // ============ 4. online: the game server here, two guests ============
  process.env.PORT = '18473'; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const join = async () => { const cx = await newCtx(b, false); const P = await open(cx, '?pcproto=1&server=' + encodeURIComponent('ws://localhost:18473'), false); return P; };
  A = await join(); B = await join();
  for (const P of [A, B]) await P.click('#onlineBtn');
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await B.click(`[data-on=joinroom][data-v="${code}"]`);
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.click('[data-on=start]');
  await A.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && !G.boot, null, { timeout: 60000 });
  await A.waitForTimeout(6000);
  const me = await A.evaluate(() => G.me);
  R().run(`const team = G.teams[${me}], tt = team.faction === 'soviets' ? 'htank' : 'mtank'; globalThis.__on = [0, 1, 2].map((i) => { let x = WORLD / 2 - 40 + i * 24, y = WORLD / 2; while (!passableAt(x, y)) y += 8; return addUnit(tt, team, x, y); });
    for (const u of __on) commandMove([u], u.x + 600, u.y + 600);`);
  const ids = R().G.entities.filter((e) => e.kind === 'unit' && e.team === me).slice(-3).map((e) => e.id);
  await A.waitForFunction((ids) => ids.every((id) => G.byId.get(id)), ids, { timeout: 8000 });
  await centre(A, R().G.byId.get(ids[0]).x, R().G.byId.get(ids[0]).y, 3); await A.waitForTimeout(400);
  await A.evaluate((ids) => { G.selection = ids.map((id) => G.byId.get(id)); }, ids);
  await key(A, 'x'); await A.waitForTimeout(800);
  const stopped = ids.every((id) => { const u = R().G.byId.get(id); return u && u.order && u.order.type === 'guard'; });
  check(stopped, 'online: X on the guest stops the 3 tanks in the server\'s battle');
  await A.evaluate((ids) => { G.selection = ids.map((id) => G.byId.get(id)); }, ids);
  await key(A, 'q');
  const gp = await scr(A, R().G.byId.get(ids[0]).x + 80, R().G.byId.get(ids[0]).y - 80);
  await A.mouse.click(gp.x, gp.y);
  let amoved = false;   // (polled: a tank can reach a point this close and finish the order before a fixed wait ends)
  for (let i = 0; i < 40 && !amoved; i++) { await A.waitForTimeout(50); amoved = ids.every((id) => { const u = R().G.byId.get(id); return u && u.order && u.order.amove; }); }
  check(amoved, 'online: Q then a click attack-moves the selected tanks on the server');
  await A.evaluate((ids) => { G.selection = ids.map((id) => G.byId.get(id)); }, ids);
  await A.keyboard.press('Control+3'); await A.evaluate(() => { G.selection = []; }); await key(A, '3');
  check((await A.evaluate(() => G.selection.length)) === 3, 'online: Ctrl+3, then 3 selects the group again');
  // a combat alert on the server reaches this player with its spot; J goes there
  const hitAt = R().run(`(() => { const team = G.teams[${me}], foe = G.teams.find((t) => t.id !== ${me}); team.cool = {}; let x = WORLD / 2 + 500, y = WORLD / 2 - 300; while (!passableAt(x, y)) x += 8;
    const h = addUnit('harv', team, x, y), a = addUnit(foe.faction === 'soviets' ? 'htank' : 'mtank', foe, x + 200, y); damage(h, 1, 'SA', a, a); return { x: Math.round(h.x), y: Math.round(h.y) }; })()`);
  await A.waitForTimeout(1500);
  const got = await A.evaluate(() => { const i = Alerts.list.slice().sort((a, b) => b.last - a.last)[0]; return i ? { x: Math.round(i.x), y: Math.round(i.y) } : null; });
  const ha = hitAt || got;
  await key(A, 'j');
  const ja = await mid(A), jw = ha ? await viewOf(A, ha.x, ha.y) : { vx: -1, vy: -1 };
  check(got && ha && Math.abs(got.x - ha.x) <= 1 && Math.abs(got.y - ha.y) <= 1 && near(ja, jw, 4), `online: the hit on the server makes an incident on this guest at its spot (${JSON.stringify(got)}) and J goes there`);
  // typing in chat gives no order: nothing goes out through the guest's command functions (the ones that send to the server)
  await spy(A);
  await A.evaluate((ids) => { G.selection = ids.map((id) => G.byId.get(id)); }, ids);
  await key(A, 'Enter'); await A.waitForTimeout(300);
  const chatOpen = await A.evaluate(() => { const a = document.activeElement; return !!a && a.tagName === 'INPUT'; });
  await A.keyboard.type('xgqfue3j'); await A.waitForTimeout(500);
  c = await calls(A);
  g = await A.evaluate(() => ({ place: !!G.place, n: G.selection.length, aim: __ps.resolveTap(400, 300, false, false).cur }));
  await key(A, 'Escape');
  check(chatOpen && c.length === 0 && !g.place && g.n === 3 && g.aim !== 'attackGround', `online: typing "xgqfue3j" in chat (open ${chatOpen}) gives no order (${JSON.stringify(c)}) and keeps the selection (${JSON.stringify(g)})`);
  for (const P of [A, B]) if (P.errs.length) check(false, 'page errors: ' + P.errs.slice(0, 2).join(' | '));

  // ============ 5. without the test flag (released 2026.12.04.1): the same keys, no F9 test fight ============
  ctx = await newCtx(b, false);
  p = await open(ctx, '');
  await spy(p);
  await p.evaluate(() => { G.selection = [addUnit('mtank', G.teams[G.me], WORLD / 2, WORLD / 2)]; });
  await key(p, 'x'); c = await calls(p);
  const btn = await p.evaluate(() => document.getElementById('controlsBtn').hidden);
  const f9 = await p.evaluate(() => Keys.ACTIONS.filter((a) => Keys.shown(a)).some((a) => a.id === 'testFight'));
  await key(p, 'p'); const paused = await p.evaluate(() => !document.getElementById('menu').hidden);
  check(c.length > 0 && !btn && !f9 && paused, `release: X gives an order (${JSON.stringify(c)}), Controls button shown (${!btn}), no F9 test fight (${!f9}), P pauses (${paused})`);
  await ctx.close();

  console.log(ok ? 'PASS' : 'FAIL');
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
