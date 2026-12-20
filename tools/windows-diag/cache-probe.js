// Where the extended benchmark's "warm" loads really get their files (Phase 2.12): node tools/windows-diag/cache-probe.js <package> <outdir> [ps1|py]
// <package>: a folder made by make-package.sh. Starts its launcher (launcher/serve.py, or launcher/serve.ps1 under pwsh when "ps1"
// is given and pwsh is on the PATH or in $PWSH) with request logging, runs the extended benchmark in test mode (?diagquick=1) in
// headless Chromium and records three independent views of every load (cold, warm-up, warm HUD 4, warm HUD 3, report):
//   1. the browser's network log (Chrome DevTools Protocol: status, fromDiskCache, served from the memory cache, request headers sent),
//   2. the page's own Resource Timing (transferSize, encodedBodySize) for its whole life, saved as the page leaves,
//   3. the launcher's request log (what really reached the server, 200 or 304, conditional or not),
// and the benchmark's own load counters (R.loads). Writes probe.json and probe.txt. Software rendering: load counts only, no speed.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { spawn } = require('child_process');
const INCOG = process.argv.includes('--incognito');
const [pkg, out, kind = 'py'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!pkg || !out) { console.error('usage: cache-probe.js <package> <outdir> [ps1|py] [--incognito]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const logFile = path.resolve(out, `server-${kind}.log`); try { fs.unlinkSync(logFile); } catch (_) {}
const port = +process.env.PROBE_PORT || 18684 + Math.floor(Math.random() * 6);   // (18684-18689 unless PROBE_PORT)
const pwsh = process.env.PWSH || 'pwsh';
const srv = kind === 'ps1' ? spawn(pwsh, ['-NoProfile', '-File', path.join(pkg, 'launcher', 'serve.ps1'), '-Port', String(port), '-NoBrowser', '-Log', logFile], { stdio: ['ignore', 'pipe', 'pipe'] })
  : spawn('python3', [path.join(pkg, 'launcher', 'serve.py'), String(port), '--no-browser', '--log=' + logFile], { stdio: ['ignore', 'pipe', 'pipe'] });
srv.stdout.on('data', (d) => process.stdout.write('[server] ' + d)); srv.stderr.on('data', (d) => process.stdout.write('[server] ' + d));
const url = (kind === 'ps1' ? `http://localhost:${port}/` : `http://127.0.0.1:${port}/`);
(async () => {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(url + 'package-info.json'); if (r.ok) break; } catch (_) {} await new Promise((r) => setTimeout(r, 500)); }
  // A browser profile on disk (as Chrome or Edge on the owner's PC: an HTTP cache on disk) unless --incognito: Playwright's usual
  // context, whose HTTP cache lives in memory only.
  const LA = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'], CO = { viewport: { width: 1920, height: 1080 }, acceptDownloads: true };
  const prof = INCOG ? null : fs.mkdtempSync(path.join(require('os').tmpdir(), 'rh-probe-'));
  const b = INCOG ? await chromium.launch({ args: LA }) : null;
  const ctx = INCOG ? await b.newContext(CO) : await chromium.launchPersistentContext(prof, Object.assign({ args: LA }, CO));
  // (2) each document saves its Resource Timing as it leaves (and the last one is read at the end)
  await ctx.addInitScript(() => {
    const dump = () => { try { const n = performance.getEntriesByType('navigation')[0] || {}; const k = 'rhprobe-' + Date.now();
      localStorage.setItem(k, JSON.stringify({ url: location.href, nav: { type: n.type, transferSize: n.transferSize, encodedBodySize: n.encodedBodySize },
        res: performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin)).map((e) => ({ u: e.name.slice(location.origin.length), t: e.initiatorType, ts: e.transferSize, eb: e.encodedBodySize, db: e.decodedBodySize, st: Math.round(e.startTime), rs: e.responseStatus })) })); } catch (_) {} };
    addEventListener('pagehide', dump); window.__rhProbeDump = dump;
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
  // (1) the network log, per document: a new main-frame document starts a new load
  const loads = []; let cur = null; const byId = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!e.request.url.startsWith(new URL(url).origin)) return;
    if (e.type === 'Document' && (!e.frameId || e.frameId === e.loaderId || true)) { cur = { url: e.request.url.slice(new URL(url).origin.length), t: Date.now(), reqs: [] }; loads.push(cur); }
    const r = { id: e.requestId, u: e.request.url.slice(new URL(url).origin.length), type: e.type, t: Date.now(), hdr: {} }; byId.set(e.requestId, r); if (cur) cur.reqs.push(r);
  });
  cdp.on('Network.requestWillBeSentExtraInfo', (e) => { const r = byId.get(e.requestId); if (r) { const h = e.headers || {}; r.hdr = { cc: h['Cache-Control'] || h['cache-control'], ims: h['If-Modified-Since'] || h['if-modified-since'] }; } });
  cdp.on('Network.requestServedFromCache', (e) => { const r = byId.get(e.requestId); if (r) r.memory = true; });
  cdp.on('Network.responseReceived', (e) => { const r = byId.get(e.requestId); if (r) { r.status = e.response.status; r.disk = !!e.response.fromDiskCache; r.sw = !!e.response.fromServiceWorker; r.prefetch = !!e.response.fromPrefetchCache; r.rcc = e.response.headers['Cache-Control'] || e.response.headers['cache-control']; } });
  cdp.on('Network.loadingFinished', (e) => { const r = byId.get(e.requestId); if (r) r.bytes = e.encodedDataLength; });
  cdp.on('Network.loadingFailed', (e) => { const r = byId.get(e.requestId); if (r) r.failed = e.errorText; });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message)));
  await page.goto(url + '?diagquick=1');
  await page.waitForFunction(() => window.__ps && !(document.getElementById('splash') && !document.getElementById('splash').classList.contains('gone')), null, { timeout: 120000 });
  await page.click('text=DIAG'); await page.click('button[data-a="hudxbench"]');
  await page.waitForSelector('#rhHudxOut', { timeout: 15 * 60000 });
  await page.waitForTimeout(1500);
  const R = await page.evaluate(() => DiagHudX.result);
  await page.evaluate(() => window.__rhProbeDump());
  const stash = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('rhprobe-')).sort().map((k) => JSON.parse(localStorage.getItem(k))));
  await ctx.close(); if (b) await b.close(); srv.kill(); if (prof) fs.rmSync(prof, { recursive: true, force: true });
  await new Promise((r) => setTimeout(r, 500));
  // (3) the server's log, split by the document requests it saw
  const slog = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => { const [t, m, p, s, c] = l.split(' '); return { t: +t, m, p, s: +s, c }; }) : [];
  const sl = []; for (const x of slog) { if (/^\/(\?|index\.html)/.test(x.p) || x.p === '/') sl.push({ doc: x, reqs: [] }); if (sl.length) sl[sl.length - 1].reqs.push(x); }
  const names = ['start', 'cold', 'warm-up (prime)', 'warm HUD 4', 'warm HUD 3', 'report'];
  const S = loads.map((L, i) => {
    const q = L.reqs.filter((r) => r.type !== 'Document' || r === L.reqs[0]);
    const net = q.filter((r) => !r.memory && !r.disk && !r.sw && !r.failed && r.status);
    const st = stash[i] || null, res = st ? st.res : [];
    const S2 = sl[i] || { reqs: [] };
    return { load: names[i] || 'load ' + i, url: L.url, navType: st && st.nav.type,
      browser: { requests: q.length, memoryCache: q.filter((r) => r.memory).length, diskCache: q.filter((r) => r.disk).length, network200: net.filter((r) => r.status === 200).length, network304: net.filter((r) => r.status === 304).length, other: net.filter((r) => r.status !== 200 && r.status !== 304).length, failed: q.filter((r) => r.failed).length,
        networkList: net.map((r) => `${r.status} ${r.type} ${r.u}${r.hdr.cc ? ' [sent Cache-Control: ' + r.hdr.cc + ']' : ''}${r.hdr.ims ? ' [conditional]' : ''}`) },
      page: { entries: res.length, transferSizeGt0: res.filter((e) => e.ts > 0).length, of_which_headersOnly304: res.filter((e) => e.ts > 0 && e.eb > 0 && e.ts < 1024 && e.ts < e.eb).length,
        transferSize0: res.filter((e) => e.ts === 0).length, list: res.filter((e) => e.ts > 0).map((e) => `${e.ts}B (body ${e.eb}B) ${e.t} ${e.u}`) },
      server: { requests: S2.reqs.length, s200: S2.reqs.filter((x) => x.s === 200).length, s304: S2.reqs.filter((x) => x.s === 304).length, conditional: S2.reqs.filter((x) => x.c === 'cond').length, list: S2.reqs.map((x) => `${x.s} ${x.c} ${x.p}`) } };
  });
  const counters = R && R.loads ? Object.fromEntries(Object.entries(R.loads).map(([k, l]) => [k, { atStart: { fromNetwork: l.fromNetwork, fromCache: l.fromCache, requests: l.requests, networkMB: l.networkMB }, afterBattle: { fromNetwork: l.afterBattle.fromNetwork, fromCache: l.afterBattle.fromCache, requests: l.afterBattle.requests, networkMB: l.afterBattle.networkMB } }])) : null;
  const pkgInfo = JSON.parse(fs.readFileSync(path.join(pkg, 'game', 'package-info.json'), 'utf8'));
  fs.writeFileSync(path.join(out, 'probe.json'), JSON.stringify({ launcher: kind, profile: INCOG ? 'incognito (HTTP cache in memory)' : 'on disk', url, pkgInfo, counters, loads: S, errors: errs }, null, 1));
  const T = [`cache probe: launcher ${kind} (${url}), browser profile ${INCOG ? 'incognito (HTTP cache in memory, as Playwright\'s usual context)' : 'on disk (as Chrome or Edge on a PC)'}, package ${JSON.stringify(pkgInfo)}`, 'benchmark counters (R.loads, fromNetwork = Resource Timing transferSize > 0):', JSON.stringify(counters, null, 1), ''];
  for (const s of S) {
    T.push(`== ${s.load}: ${s.url} (navigation type ${s.navType})`);
    T.push(`  browser (CDP): ${s.browser.requests} requests; memory cache ${s.browser.memoryCache}, disk cache ${s.browser.diskCache}, network 200 ${s.browser.network200}, network 304 ${s.browser.network304}, other ${s.browser.other}, failed ${s.browser.failed}`);
    T.push(`  page (Resource Timing, whole life): ${s.page.entries} entries; transferSize>0 ${s.page.transferSizeGt0} (of which headers-only, a 304: ${s.page.of_which_headersOnly304}); transferSize 0 ${s.page.transferSize0}`);
    T.push(`  server log: ${s.server.requests} requests; 200 ${s.server.s200}, 304 ${s.server.s304}; conditional ${s.server.conditional}`);
    if (s.load !== 'start' && s.load !== 'cold') for (const l of s.browser.networkList) T.push('    net: ' + l);
  }
  T.push('', 'page errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  fs.writeFileSync(path.join(out, 'probe.txt'), T.join('\n') + '\n');
  console.log(T.join('\n'));
  process.exit(0);
})().catch((e) => { console.error(e); try { srv.kill(); } catch (_) {} process.exit(1); });
