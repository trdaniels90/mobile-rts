// Phase 2.15: the private offline phone preview checked before Taylor gets it (build-single-file.py --offline --diag).
//   node tools/sim/offline-preview-check.js <built index.html> [out dir]
// Served from 127.0.0.1 (a page's own address, as an artifact's is); every request to anywhere else is refused and counted, and the
// page's Content-Security-Policy violations are collected. Emulated iPhone 14 in landscape (Playwright's device: touch, DPR 3).
//   1 load, start a skirmish (Normal, one computer) and play a minute (real frames), open DIAG, Export (copy) and Save to file:
//     both must give the diagnostics as JSON; zero requests out, zero CSP violations, no page errors;
//   2 the menu's network paths: Play online (an alert, nothing sent), Replays, Leaderboard, Profile, Saved games: zero requests out
//     (what the page tried and its policy refused is listed, not hidden).
// Ends PASS or FAIL.
const { chromium, devices } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
(async () => {
  const file = path.resolve(process.argv[2]), out = path.resolve(process.argv[3] || path.dirname(file));
  fs.mkdirSync(out, { recursive: true });
  const html = fs.readFileSync(file);
  const srv = http.createServer((q, r) => { if (q.url === '/' || q.url.startsWith('/index.html')) { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(html); } else { r.writeHead(404); r.end(); } });
  await new Promise((res) => srv.listen(0, '127.0.0.1', res));
  const origin = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 14 landscape'], acceptDownloads: true });
  const p = await ctx.newPage();
  const outside = [], same = [], errs = [], dialogs = [];
  let phase = 1;
  await p.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) { same.push([phase, u.slice(origin.length)]); return r.continue(); } outside.push([phase, u]); return r.abort(); });
  p.on('pageerror', (e) => errs.push([phase, e.message]));
  p.on('dialog', (d) => { dialogs.push([phase, d.message()]); d.dismiss().catch(() => {}); });
  await p.addInitScript(() => { window.__csp = []; addEventListener('securitypolicyviolation', (e) => window.__csp.push([e.violatedDirective, e.blockedURI])); });
  const fails = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
  await p.goto(origin + '/');
  await p.waitForFunction(() => window.__ps && __ps.startGame && window.RH_BUILD, null, { timeout: 120000 });
  const build = await p.evaluate(() => ({ offline: !!RH_BUILD.offline, diag: !!RH_BUILD.diag, commit: RH_BUILD.commit, version: typeof VERSION !== 'undefined' ? VERSION : null, csp: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]') }));
  ok(build.offline && build.diag && build.csp, `the build: offline ${build.offline}, diagnostics ${build.diag}, policy in the page ${build.csp}, commit ${build.commit}, version ${build.version}`);
  // 1 a skirmish, a minute of real frames
  await p.evaluate(() => { __ps.mapId = 'bridge'; __ps.startGame(20261221, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  await p.evaluate(() => { G.teams[G.me].auto = true; });
  const t0 = await p.evaluate(() => G.t);
  await p.waitForFunction((t0) => G.t - t0 >= 60, t0, { timeout: 900000, polling: 2000 });
  const g = await p.evaluate(() => ({ t: Math.round(G.t), units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, fogDim: typeof __ps.fogCell === 'function' }));
  ok(g.t >= 60, `a skirmish played on its own clock: ${g.t} s, ${g.units} units`);
  await p.screenshot({ path: path.join(out, 'check-battle.png') });
  // DIAG: Export (copy) and Save to file
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'DIAG'); b.click(); });
  await p.waitForTimeout(500);
  const btns = await p.evaluate(() => [...document.querySelectorAll('button[data-a]')].map((x) => x.dataset.a));
  ok(btns.includes('export') && btns.includes('save') && !btns.includes('flush'), `DIAG panel: Export and Save to file, no Upload (${btns.filter((x) => ['export', 'save', 'flush'].includes(x)).join(', ')})`);
  const dbState = await p.evaluate(() => (DIAG && DIAG.export ? JSON.parse(DIAG.export()).session : null));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.evaluate(() => document.querySelector('button[data-a="save"]').click())]);
  const dlPath = path.join(out, 'check-' + dl.suggestedFilename()); await dl.saveAs(dlPath);
  let saved = null; try { saved = JSON.parse(fs.readFileSync(dlPath, 'utf8')); } catch (_) {}
  ok(saved && saved.session && Array.isArray(saved.snaps) && saved.snaps.length > 0, `Save to file: ${dl.suggestedFilename()}, ${Math.round(fs.statSync(dlPath).size / 1024)} KB, ${saved && saved.snaps ? saved.snaps.length : 0} snapshots`);
  await p.evaluate(() => document.querySelector('button[data-a="export"]').click());
  await p.waitForTimeout(1500);
  const copied = await p.evaluate(async () => { const ta = [...document.querySelectorAll('textarea')].pop(); if (ta && ta.value) return { via: 'text box', n: ta.value.length, json: (() => { try { JSON.parse(ta.value); return true; } catch (_) { return false; } })() }; try { const t = await navigator.clipboard.readText(); return { via: 'clipboard', n: t.length, json: (() => { try { JSON.parse(t); return true; } catch (_) { return false; } })() }; } catch (_) { return null; } });
  ok(copied && copied.json, `Export (copy): ${copied ? copied.via + ', ' + Math.round(copied.n / 1024) + ' KB of JSON' : 'nothing'}`);
  const csp1 = await p.evaluate(() => window.__csp.slice());
  ok(outside.filter((x) => x[0] === 1).length === 0, `phase 1: requests out of the page's own address: ${outside.filter((x) => x[0] === 1).length}`);
  ok(csp1.length === 0, `phase 1: policy violations: ${csp1.length}${csp1.length ? ' ' + JSON.stringify(csp1.slice(0, 5)) : ''}`);
  ok(errs.length === 0, `phase 1: page errors: ${errs.length}${errs.length ? ' ' + errs[0][1] : ''}`);
  console.log('     diagnostics session in the export:', JSON.stringify(dbState).slice(0, 160));
  // 2 the menu's network paths
  phase = 2;
  const tried = {};
  for (const id of ['onlineBtn', 'replaysBtn', 'boardBtn', 'profileBtn', 'savesBtn']) {
    const before = await p.evaluate(() => window.__csp.length), o0 = outside.length;
    await p.evaluate(() => { document.querySelectorAll('[data-a="close"]').forEach((x) => x.click()); if (typeof showMenu === 'function') showMenu('start'); document.getElementById('menu').hidden = false; });
    await p.evaluate((id) => { const b = document.getElementById(id); if (b) b.click(); }, id);
    await p.waitForTimeout(4000);
    const v = await p.evaluate((n) => window.__csp.slice(n), before);
    tried[id] = { outside: outside.length - o0, refusedByPolicy: v.map((x) => x[1]).filter((x, i, a) => a.indexOf(x) === i) };
    await p.keyboard.press('Escape').catch(() => {});
  }
  console.log('     menu paths:', JSON.stringify(tried));
  console.log('     dialogs:', JSON.stringify(dialogs));
  ok(outside.length === 0, `phase 2: requests out of the page's own address: ${outside.length}${outside.length ? ' ' + outside.slice(0, 3).map((x) => x[1]).join(' ') : ''}`);
  ok(dialogs.some((d) => /Online play is off/.test(d[1])), 'Play online: the offline alert, nothing opened');
  fs.writeFileSync(path.join(out, 'check-result.json'), JSON.stringify({ build, battle: g, diag: { buttons: btns, saved: !!saved, copied }, phase1: { outside: outside.filter((x) => x[0] === 1), csp: csp1, errors: errs }, menuPaths: tried, dialogs, sameOrigin: same.length, fails }, null, 1));
  await b.close(); srv.close();
  console.log(fails.length ? `FAIL (${fails.length})` : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
