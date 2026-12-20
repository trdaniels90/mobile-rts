// The private Windows diagnostics package, checked on Linux (Phase 2.10): node tools/windows-diag/test-package.js <url> <outdir>
// <url>: the package's game folder served (launcher/serve.ps1 under pwsh, or launcher/serve.py, or python3 -m http.server).
// Headless Chromium (software rendering: the NUMBERS MEAN NOTHING, only that it all runs) loads <url>?diagquick=1 (2 s windows),
// starts the extended benchmark from the DIAG panel, follows its reloads (cold, HUD 4, HUD 3, report) and checks: no page errors,
// every request the page makes answered (no 404: the package holds every asset a computer loads), the report, JSON and CSV
// downloaded, every scene for both HUDs, the cold load really missing the HTTP cache, then the click test with real (trusted)
// mouse input for Event Timing. Ends PASS or FAIL. About 4-6 minutes.
// The warm loads really warm (Phase 2.12): checked only with NO_PUBLIC_CACHE=1 (tools/sim/no-public.js), because the default
// safeguard routes requests through Playwright, which turns the browser's HTTP cache off: every "warm" load then downloads
// everything again (that was the Phase 2.11 finding, 54 cold against 55 warm). Without it the check is reported as SKIP, never PASS.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [url, out] = process.argv.slice(2);
if (!url || !out) { console.error('usage: test-package.js <url> <outdir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const fails = [], skips = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [], bad = [], reqs = new Set(); let cold = 0;
  page.on('pageerror', (e) => errs.push(String(e && e.message)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_INTERNET|net::ERR_(NAME|PROXY|TUNNEL|CONNECTION)|supabase|Failed to load resource: net::ERR_(NAME|PROXY|TUNNEL)/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  page.on('response', (r) => { const u = r.url(); if (!u.startsWith(new URL(url).origin)) return; reqs.add(u.split('?')[0]); if (/[?&]rhcold=/.test(u)) cold++; if (r.status() >= 400) bad.push(r.status() + ' ' + u); });
  const t0 = Date.now();
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'diagquick=1');
  await page.waitForFunction(() => window.__ps && !(document.getElementById('splash') && !document.getElementById('splash').classList.contains('gone')), null, { timeout: 120000 });
  ok(await page.evaluate(() => !!(window.RH_BUILD && RH_BUILD.diag && DIAG.on)), 'the diagnostics build, diagnostics on');
  ok(await page.evaluate(() => document.body.classList.contains('hud4')), 'HUD 4 by default on a computer');
  await page.click('text=DIAG');
  ok(await page.isVisible('button[data-a="hudbench"]') && await page.isVisible('button[data-a="hudxbench"]'), 'DIAG panel: quick and extended benchmark buttons');
  await page.click('button[data-a="hudxbench"]');
  const huds = [];
  // follow the reloads: note which HUD each load shows
  page.on('load', async () => { try { await page.waitForFunction(() => document.body && document.body.classList.contains('hud2'), null, { timeout: 60000 }); huds.push(await page.evaluate(() => (document.body.classList.contains('hud4') ? 'r4' : 'r3') + ' ' + location.search)); } catch (_) {} });
  await page.waitForSelector('#rhHudxOut', { timeout: 15 * 60000 });
  console.log(`extended run (test durations): ${Math.round((Date.now() - t0) / 1000)} s; loads: ${huds.join(' | ')}`);
  const text = await page.$eval('#rhHudxOut textarea', (t) => t.value);
  fs.writeFileSync(path.join(out, 'report.txt'), text);
  ok(/SOFTWARE RENDERING/.test(text.split('\n')[0]), 'software rendering named on the first line');
  ok(/TEST RUN/.test(text), 'the test switch named in the report');
  const dl = async (k) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(`#rhHudxOut button[data-k="${k}"]`)]); const p = path.join(out, d.suggestedFilename()); await d.saveAs(p); return p; };
  const jp = await dl('json'), cp = await dl('csv');
  const R = JSON.parse(fs.readFileSync(jp, 'utf8')), rows = fs.readFileSync(cp, 'utf8').trim().split(/\r?\n/);
  console.log('downloads:', path.basename(jp), path.basename(cp));
  for (const h of ['r4', 'r3']) {
    const H = R.huds[h] || { windows: [] };
    ok(H.windows.length === 15, `HUD ${h}: 15 scene windows (3 factions x 5) (${H.windows.length})`);
    ok(H.hud && H.hud.hud === h, `HUD ${h}: the page really showed HUD ${h} (${H.hud && H.hud.hud})`);
    ok(H.windows.every((w) => w.n > 0 && w.fps > 0 && w.p99 > 0), `HUD ${h}: every window has frames`);
    ok(H.windows.filter((w) => w.sel).every((w) => w.sel.n >= 2), `HUD ${h}: rapid selection changed the selection (${H.windows.filter((w) => w.sel).map((w) => w.sel.n).join(', ')} changes in 2 s, software rendering)`);
    ok(H.windows.some((w) => w.mix && / [1-9]\d* aircraft/.test(w.mix)), `HUD ${h}: the max mixed selection holds aircraft (${(H.windows.find((w) => w.mix) || {}).mix})`);
    ok(H.restarts.length >= 2 && H.restarts.every((r) => r.tLoad > 0), `HUD ${h}: restarts with faction switching timed`);
  }
  ok(R.huds.r4.factions.every((f) => f.pics > 0 && f.decMs != null), 'HUD 4: portraits held and decoded per faction');
  ok(rows.length === 31, `CSV: header and 30 rows (${rows.length})`);
  ok(R.loads.cold && R.loads['warm-r4'] && R.loads['warm-r3'], 'loads: cold, warm HUD 4, warm HUD 3');
  ok(cold > 20 && R.loads.cold.afterBattle.fromNetwork > R.loads['warm-r4'].afterBattle.fromNetwork, `cold load missed the HTTP cache (${cold} cache-busted requests; network ${R.loads.cold.afterBattle.fromNetwork} cold vs ${R.loads['warm-r4'].afterBattle.fromNetwork} warm)`);
  const lw = (k) => { const l = R.loads[k] || {}; return `${k}: downloaded ${l.downloaded}, revalidated ${l.revalidated}, cache ${l.fromCache}, ${l.networkMB} MB`; };
  if (process.env.NO_PUBLIC_CACHE) {
    for (const k of ['warm-r4', 'warm-r3']) ok(R.loads[k] && R.loads[k].downloaded === 0 && R.loads[k].fromCache > 0, `warm load really warm at the measuring point (${lw(k)}; cold ${lw('cold')})`);
    ok(R.loads.cold.downloaded > 20 && R.loads.cold.revalidated === 0, `cold load downloaded its files (${lw('cold')})`);
  } else skips.push('warm load really warm'), console.log(`SKIP warm load really warm: the browser's HTTP cache is off under the default safeguard (Playwright request interception); run with NO_PUBLIC_CACHE=1 (${lw('warm-r4')})`);
  ok(R.env && R.env.webgl && R.env.refresh && R.env.refresh.frames > 5 && R.env.browserName, `environment: GPU "${R.env.gpu}", ${R.env.browserName}, refresh ~${R.env.refresh.estimateHz} Hz, dpr ${R.env.dpr}, isolated ${R.env.crossOriginIsolated}`);
  ok(R.env.software === true, 'headless SwiftShader flagged as software');
  ok(Object.values(R.errors).every((v) => v === 0), 'no errors counted by the run (' + JSON.stringify(R.errors) + ')');
  ok(await page.evaluate(() => !sessionStorage.getItem('rh-hudx') && !!localStorage.getItem('rh-hudx-last')), 'run state cleared; result kept for the DIAG panel');
  // the click test, with real (trusted) mouse input
  await page.click('#rhHudxOut button[data-k="close"]');
  const ct = page.evaluate(() => DiagHudX.clickTest(40));
  await page.waitForFunction(() => DIAG && DiagHudX.running && [...document.querySelectorAll('div')].some((d) => /^Click test:/.test(d.textContent)), null, { timeout: 120000 });
  for (let i = 0; i < 12; i++) {   // (drags on the battlefield and clicks: trusted input through the DevTools protocol)
    await page.mouse.move(700 + i * 20, 500); await page.mouse.down(); await page.mouse.move(800 + i * 20, 600, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(120); }
  const lat = await ct;
  ok(lat && lat.interactions >= 12, `click test: ${lat && lat.interactions} interactions seen, ${lat && lat.over16} at 16 ms or more (p95 ${lat && lat.p95} ms)`);
  const t2 = await page.evaluate(() => DiagHudX.text); fs.writeFileSync(path.join(out, 'report-with-clicks.txt'), t2);
  ok(/MEASURED presentation latency \(PerformanceEventTiming/.test(t2), 'report: measured presentation latency from Event Timing, separate from the estimate');
  ok(bad.length === 0, `every request answered (${reqs.size} distinct files)` + (bad.length ? ': ' + bad.slice(0, 10).join(', ') : ''));
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
  fs.writeFileSync(path.join(out, 'requests.txt'), [...reqs].sort().join('\n'));
  await b.close();
  console.log(fails.length ? `FAIL (${fails.length})` : skips.length ? `PASS with ${skips.length} SKIP (not checked: ${skips.join(', ')})` : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
