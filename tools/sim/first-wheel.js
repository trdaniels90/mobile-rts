// The first mouse-wheel movement of a battle, on computers (Phase 2.9 investigation, a regression check since release candidate 2.10).
// Each run: a fresh battle (faction, resolution and Interface scale vary), the loading card (#deploying, full screen, takes every
// input while art loads) checked GONE before any input, and nothing else on top of the production grid at the pointer; then at once
// (no wait) one wheel movement over the grid: the grid scrolls (native browser scrolling, no scripted glide) and the battlefield does
// not zoom; the last card is reachable, the arrows scroll, and a wheel over the battlefield zooms it.
//   node tools/sim/first-wheel.js <repo> [runs, default 6]      Ends PASS or FAIL.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const root = path.resolve(process.argv[2] || '.'), N = +process.argv[3] || 6;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.css': 'text/css', '.png': 'image/png' };
const CONFIGS = [[1920, 1080, '150'], [1920, 1080, '100'], [2560, 1440, '125'], [3840, 2160, '125']];
const FACS = ['allies', 'soviets', 'rebels'];
(async () => {
  const srv = http.createServer((rq, r) => { const f = path.join(root, decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const src = fs.readFileSync(path.join(root, 'tools/sim/pc-hud-review.js'), 'utf8');   // (its setup(): a mid-game base and production for the faction)
  const setupSrc = src.slice(src.indexOf('function setup(arg)'), src.indexOf('async function open('));
  const b = await chromium.launch(); const res = [];
  for (let i = 0; i < N; i++) {
    const fac = FACS[i % 3], [w, h, sc] = i < N / 2 ? CONFIGS[0] : CONFIGS[1 + (i % 3)];
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.route(/fonts\.|supabase\.co|fly\.dev/, (r) => r.abort());
    await ctx.addInitScript((v) => localStorage.setItem('rh-hud-scale', v), sc);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate((fac) => { __ps.startGame(7 + Date.now() % 97, [{ faction: fac, ally: 0, ai: false }, { faction: 'rebels', ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); }, fac);
    await p.waitForTimeout(400); await p.evaluate(new Function('fac', setupSrc + '; return setup({ fac });'), fac);
    const tab = ['build', 'vehicles', 'infantry'][i % 3];
    await p.evaluate((t) => { __ps.setTab(t); G.selection = []; window.__rb = 0; window.__wh = []; new MutationObserver(() => window.__rb++).observe(document.getElementById('tabGrid'), { childList: true });
      document.addEventListener('wheel', (e) => window.__wh.push([e.target.id || e.target.className, e.defaultPrevented]), true); }, tab);
    const tLoad = await p.evaluate(async () => { const t0 = performance.now(); for (let k = 0; k < 600; k++) { const d = document.getElementById('deploying'); if (!d || d.hidden) break; await new Promise((r) => setTimeout(r, 50)); } return Math.round(performance.now() - t0); });
    // No wait: the wheel goes the moment the loading card is gone. First, that it is gone and nothing covers the grid at the pointer.
    const pre = await p.evaluate(() => { const g = document.getElementById('tabGrid'), r = g.getBoundingClientRect(), d = document.getElementById('deploying');
      const x = r.x + r.width / 2, y = r.y + Math.min(r.height / 2, 200), top = document.elementFromPoint(x, y);
      return { x, y, over: g.scrollHeight - g.clientHeight, z: __ps.cam.z, rb: __rb, cardGone: !d || d.hidden || getComputedStyle(d).display === 'none' || getComputedStyle(d).visibility === 'hidden', onGrid: !!top && g.contains(top), top: top ? (top.id || top.className || top.tagName) : null }; });
    await p.mouse.move(pre.x, pre.y); await p.mouse.wheel(0, 200); await p.waitForTimeout(700);
    const post = await p.evaluate(() => ({ top: Math.round(document.getElementById('tabGrid').scrollTop), z: __ps.cam.z, rb: __rb, wh: __wh.length }));
    // then the arrows and the far end: every card reachable
    const end = await p.evaluate(async () => { const g = document.getElementById('tabGrid'); g.scrollTop = 1e5; await new Promise((r) => setTimeout(r, 150)); const cards = [...g.querySelectorAll('.cameo')], last = cards[cards.length - 1], gr = g.getBoundingClientRect(), lr = last ? last.getBoundingClientRect() : null;
      g.scrollTop = 0; const down = [...document.querySelectorAll('.sb-arrows [data-scroll]')].find((x) => +x.dataset.dir > 0 && x.offsetParent); if (down) down.click(); await new Promise((r) => setTimeout(r, 700));
      return { lastVisible: !!lr && lr.bottom <= gr.bottom + 1 && lr.top >= gr.top - 1, arrow: down ? Math.round(g.scrollTop) : null }; });
    // the battlefield still zooms with the wheel
    const fz = await p.evaluate(() => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(); return { x: r.x + 300, y: r.y + 300, z: __ps.cam.z }; });
    await p.mouse.move(fz.x, fz.y); await p.mouse.wheel(0, 200); await p.waitForTimeout(400); let z2 = await p.evaluate(() => __ps.cam.z);
    if (z2 === fz.z) { await p.mouse.wheel(0, -200); await p.waitForTimeout(400); z2 = await p.evaluate(() => __ps.cam.z); }
    const row = { i, cardGone: pre.cardGone, onGrid: pre.onGrid, top: pre.top, tLoad, fac, res: `${w}x${h}`, sc, tab, overflow: pre.over, first: post.top, ok: pre.over <= 0 || post.top > 0, rebuilds: post.rb - pre.rb, gridZoomed: post.z !== pre.z, lastVisible: end.lastVisible, arrow: end.arrow, fieldZoom: z2 !== fz.z, errs: errs.length };
    res.push(row); console.log(JSON.stringify(row));
    await ctx.close();
  }
  const bad = res.filter((r) => !r.cardGone || !r.onGrid || !r.ok || r.gridZoomed || !r.lastVisible || !r.fieldZoom || r.errs || (r.overflow > 0 && !r.arrow));
  console.log(`${res.length} starts, loading card gone before input ${res.filter((r) => r.cardGone).length}, grid under the pointer ${res.filter((r) => r.onGrid).length}, ${res.filter((r) => r.overflow > 0).length} with overflow, first wheel failed ${res.filter((r) => !r.ok).length}, battlefield zoomed by grid wheel ${res.filter((r) => r.gridZoomed).length}, problems ${bad.length}`);
  await b.close(); srv.close();
  const overflowed = res.filter((r) => r.overflow > 0).length;
  if (!overflowed) console.log('note: no run had more cards than fit, so the grid wheel was not exercised; use more runs');
  const ok = !bad.length && overflowed > 0;
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
