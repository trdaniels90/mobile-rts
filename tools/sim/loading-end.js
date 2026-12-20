// A battle that ends while the Loading card is still up (Phase 2.11, 6b): ui.js loading() returns at once when G.over, so a card
// already showing used to stay over the debrief (it takes the pointer: the debrief's buttons could not be pressed). The card is what a
// continued battle loads behind (a new skirmish loads in its lobby instead, BattleBoot). This starts a skirmish, saves it (the menu),
// reloads the page, presses Continue, waits for the card to show, ends the battle in the same moment (the enemy's production destroyed, the battle stepped
// with update(), which the card's hold does not stop), then checks: the card hidden, the debrief open, its Main Menu button the
// topmost element at its centre, and a tap on it back at the menu. Served from a fake origin, the game server off (?server=off),
// Supabase refused (nothing leaves the machine). Headless Chromium, PASS or FAIL.
//   node tools/sim/loading-end.js <repo>
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const root = path.resolve(process.argv[2] || '.');
  const b = await chromium.launch();
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
  for (const [name, opts, url] of [
    ['phone', { ...devices['iPhone 13 landscape'] }, 'https://rh.test/index.html?server=off'],
    ['PC (HUD4)', { viewport: { width: 1920, height: 1080 } }, 'https://rh.test/index.html?server=off'],
  ]) {
    const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/^(?!https:\/\/rh\.test\/)/, (r) => r.abort());   // nothing but the fake origin (no fonts, Supabase or game server)
    await p.route('https://rh.test/**', (r) => {
      const f = path.join(root, decodeURIComponent(new URL(r.request().url()).pathname).replace(/^\/$/, '/index.html'));
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await p.goto(url);
    await p.waitForSelector('#startBtn', { state: 'visible', timeout: 60000 });
    const tap = (sel) => (opts.hasTouch ? p.tap(sel) : p.click(sel));
    // A skirmish to continue: started in the lobby, loaded, saved by opening the menu, the page reloaded.
    await tap('#startBtn'); await tap('#maps [data-map-go]');
    await p.waitForFunction(() => typeof G === 'object' && G && !G.paused && !BattleBoot.hook && document.getElementById('menu').hidden, null, { timeout: 120000, polling: 250 });
    await p.evaluate(() => { for (let i = 0; i < 300; i++) update(1 / 30); document.getElementById('menuBtn').click(); });
    await p.waitForTimeout(1500);
    // (The card is a precondition, not what is tested: once in a while under heavy load a continued battle came up with no card at
    // all (seen on the PC page; the state is printed). Then the battle is saved again and continued again, up to three times.)
    let ended = null, tries = 0;
    for (; tries < 3 && !ended; tries++) {
      if (tries) { await p.evaluate(() => { window.__hold = false; document.getElementById('menuBtn').click(); }); await p.waitForTimeout(1500); }
      await p.reload();
      await p.waitForSelector('#continueBtn', { state: 'visible', timeout: 60000 });
      // The card shows 120 ms after the battle starts and stays while the art loads. A fast machine can be ready before it would show,
      // so the sprite sheets are reported not ready yet (the card then stays its LOAD_MAX, 3 s), and the battle is ended from inside the
      // page in the first frame the card is up (headless frames can be slow; a poll from outside could miss the window).
      await p.evaluate(() => {
        window.__oops = []; const o0 = Report.oops; Report.oops = function (w, e) { window.__oops.push(w + ': ' + (e && e.message)); return o0.apply(this, arguments); };
        const r0 = SpriteSheets.ready; SpriteSheets.ready = function () { return !window.__hold && r0.call(this); };
        window.__hold = true; window.__ended = null;
        const poll = () => {
          const d = document.getElementById('deploying');
          if (d && !d.hidden && getComputedStyle(d).display !== 'none' && typeof G === 'object' && G && !G.over && document.getElementById('menu').hidden) {
            for (const e of G.entities) if (e.alive && e.team === 1 && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy')) damage(e, 1e7, 'HE', null);
            for (let i = 0; i < 40 && !G.over; i++) { G.paused = false; update(1 / 30); }
            window.__ended = { up: !d.hidden, over: !!G.over, won: !!(G.over && G.over.won), at: Math.round(performance.now()) };
            window.__hold = false;
            return;
          }
          requestAnimationFrame(poll);
        };
        requestAnimationFrame(poll);
      });
      await tap('#continueBtn');
      try { await p.waitForFunction(() => window.__ended, null, { timeout: 60000, polling: 100 }); ended = await p.evaluate(() => window.__ended); } catch (e) { /* never shown */ }
      if (!ended) console.log('  (state: ' + await p.evaluate(() => JSON.stringify({ menu: document.getElementById('menu').hidden ? 'hidden' : 'shown', G: typeof G === 'object' && G ? { paused: G.paused, over: !!G.over, t: +G.t.toFixed(1) } : null, card: (() => { const d = document.getElementById('deploying'); return d ? (d.hidden ? 'hidden' : 'shown') : 'never made'; })(), boot: !!BattleBoot.hook, oops: window.__oops.slice(0, 4) })) + ')');
    }
    check(!!ended, `${name}: the Loading card showed after Continue (attempt ${tries})`);
    if (!ended) { await ctx.close(); continue; }
    check(ended.up && ended.over && ended.won, `${name}: the battle won while the card was up (${JSON.stringify(ended)})`);
    await p.waitForTimeout(2500);   // (the debrief opens after the end's own delay; frames run meanwhile)
    const st = await p.evaluate(() => {
      const d = document.getElementById('deploying'), cardUp = !!d && !d.hidden && getComputedStyle(d).display !== 'none';
      const btn = document.querySelector('.db-new'); if (!btn) return { cardUp, debrief: false };
      btn.scrollIntoView({ block: 'center' });   // (a phone's debrief scrolls)
      const r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
      return { cardUp, debrief: r.width > 0 && r.height > 0, hit: !!top && (top === btn || btn.contains(top)), topIs: top ? (top.id || top.className || top.tagName) : null };
    });
    check(!st.cardUp, `${name}: the Loading card hidden once the battle is over`);
    check(st.debrief, `${name}: the debrief is open`);
    check(st.hit, `${name}: the debrief's Main Menu button is the topmost element at its centre (found ${st.topIs})`);
    if (st.debrief) {
      let menu = false;
      try { await (opts.hasTouch ? p.tap('.db-new', { timeout: 8000 }) : p.click('.db-new', { timeout: 8000 })); await p.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 5000 }); menu = true; } catch (e) { /* the tap was taken by the card */ }
      check(menu, `${name}: Main Menu pressed: back at the menu`);
    }
    check(!errs.length, `${name}: no page errors${errs.length ? ' (' + errs.slice(0, 3).join(' | ') + ')' : ''}`);
    await ctx.close();
  }
  await b.close();
  console.log(bad ? `FAIL (${bad})` : 'PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
