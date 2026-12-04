const { chromium } = require('playwright');
const fs = require('fs');
// The ground test in a browser (ui.js #groundtest, docs/NOTES.md "Remaster prototype"): for each run, a fresh page (cold:
// no cache) at <url>?<query>#groundtest, a skirmish on <map>, then the game's own pan and card. Prints the card and writes
// <out>/<name>.json (the card, RM.groundPath, bytes fetched per asset folder, errors).
//   node tools/look/ground-test.js <url of the game, http> <out dir> name=map:query [name=map:query ...]
//   e.g. bridge-base=bridge: bridge-rm=bridge:remaster=terrain river-base=river: river-rm=river:remaster=terrain
//   river-rm-nobake=river:remaster=terrain&nobake (the remaster bake answering 404: the fallback, painted live)
// VIEW=phone (default: 844 x 390 at 3x, touch, so the phone's ground path: compressed, resident) or VIEW=desk (1600 x 900).
// CPU=n slows the CPU n times, NET=mbps limits downloads (to see which loading stage stretches on a slower device).
// Headless Chrome draws with SwiftShader (software), so its times only compare runs with each other.
const [url, out, ...runs] = process.argv.slice(2), VIEW = process.env.VIEW || 'phone';
const VP = { desk: [1600, 900, 1, false], phone: [844, 390, 3, true] }[VIEW];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  for (const r of runs) {
    const [name, spec] = r.split(/=(.*)/s), [map, q0 = ''] = spec.split(/:(.*)/s);
    const nobake = /(^|&)nobake\b/.test(q0), q = q0.replace(/&?\bnobake\b/, '').replace(/^&/, '');   // (nobake: the remaster bake made unavailable, 404)
    const ctx = await b.newContext({ viewport: { width: VP[0], height: VP[1] }, deviceScaleFactor: VP[2], hasTouch: VP[3], isMobile: VP[3], serviceWorkers: process.env.SW ? 'allow' : 'block' });   // (no offline cache by default: a cold first visit, and NET throttling reaches every download)
    const p = await ctx.newPage(), errs = [], bytes = {};
    // CPU=n: the CPU slowed n times (a phone's main thread); NET=mbps: the download limited to that (Chrome DevTools Protocol).
    if (process.env.CPU || process.env.NET) {
      const cdp = await ctx.newCDPSession(p);
      if (process.env.CPU) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU });
      if (process.env.NET) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: +process.env.NET * 125000, uploadThroughput: 1e6 }); }
    }
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|fonts|supabase/i.test(m.text()) && errs.push(m.text()));
    p.on('response', async (res) => { try { const dir = new URL(res.url()).pathname.split('/').filter(Boolean)[0] || '/'; if (!/^(sprites|sprites-hd|normals|normals-hd|grounds|grounds-rm|cliffs|cliffs-rm|cliffs-hd)$/.test(dir)) return; bytes[dir] = (bytes[dir] || 0) + (await res.body()).length; } catch (_) {} });
    // (phone: a phone's memory class, so art.js GROUND_ROOMY is off and the phone's ground path is taken)
    if (VP[3]) await p.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 4 }); });
    await p.addInitScript(() => { let s = 7; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); try { localStorage.clear(); } catch (_) {} });
    await p.route(/fonts|supabase|fly\.dev/, (x) => x.abort());
    if (nobake) await p.route(/\/(grounds-rm|cliffs-rm)\//, (x) => x.fulfill({ status: 404, body: '' }));
    await p.goto(url + (q ? '?' + q : '') + '#groundtest'); await p.waitForTimeout(1200);
    await p.click('#startBtn');
    const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
    await go(); await p.click(`#maps [data-map="${map}"]`); await go();
    await p.click('#maps [data-map-go]');
    await p.waitForFunction(() => window.__groundtest, null, { timeout: 400000, polling: 250 });
    const res = await p.evaluate(() => ({ card: window.__groundtest, path: RM.groundPath() }));
    Object.assign(res, { name, map, q, view: VIEW, bytes, errs });
    await p.screenshot({ path: `${out}/${name}.png` });
    fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(res, null, 1));
    console.log(`\n== ${name} (${map}, ${q || 'no switch'}, ${VIEW})\n${res.card}\nbytes ${JSON.stringify(bytes)}${errs.length ? '\nERRORS ' + errs.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }
  await b.close();
})();
