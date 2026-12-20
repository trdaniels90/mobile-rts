// Release packaging checks for the PC HUD's portraits (release candidate 2.10): run before a release, nothing is published.
//   1 the desktop apps (Windows and Mac build from the same copy, desktop/scripts/prep.js): every portrait in portraits/manifest.json
//     is in the copy, and so is every file the page's scripts load;
//   2 the single-file build (scripts/build-single-file.py), served with the asset folders beside it: a battle starts on a computer
//     with the round 4 HUD, the portraits manifest and pictures load (first use), no page errors;
//   3 portraits missing (requests refused): the battle still starts, the production cards show the production pictures, no errors;
//   4 the HUD fallbacks: ?hud=r3 and localStorage rh-hud=r3 (round 3: no portraits asked for), ?hud=old (the old HUD);
//   5 the service worker (the web copy only: a single-file build registers none): its cache is named for VERSION; a returning player whose copy has an older version's cache gets the new
//     cache and the old one is cleared, and a portrait asked for again is answered from the new cache.
// node tools/sim/release-package.js <repo>      Ends PASS or FAIL. About 3 minutes.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), cp = require('child_process');
const root = path.resolve(process.argv[2] || '.');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-pkg-'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'portraits/manifest.json'), 'utf8'));
const files = [...new Set(Object.values(manifest.items).map((e) => e.file))];

// 1 The desktop copy.
{
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'desktop/package.json'), 'utf8'));
  ok(/prep/.test(pkg.scripts.dist) && /prep/.test(pkg.scripts['dist:mac']) && pkg.build.files.includes('game/**/*'), 'Windows and Mac builds both copy the game with prep.js into game/ and package all of it');
  const gf = require(path.join(root, 'desktop/scripts/game-files.js')), out = path.join(tmp, 'desktop-game');
  let err = null; try { gf.copyGame(out); } catch (e) { err = e.message; }
  ok(!err, `the copy is complete for the page's scripts${err ? ': ' + err : ''}`);
  const miss = files.filter((f) => !fs.existsSync(path.join(out, 'portraits', f)));
  ok(gf.DIRS.includes('portraits') && fs.existsSync(path.join(out, 'portraits/manifest.json')) && !miss.length, `all ${files.length} portrait files and the manifest are in the desktop copy${miss.length ? ' (missing ' + miss.slice(0, 5).join(', ') + ')' : ''}`);
  const sz = files.reduce((s, f) => s + fs.statSync(path.join(root, 'portraits', f)).size, 0);
  console.log(`     portraits: ${files.length} files, ${(sz / 1048576).toFixed(1)} MB`);
  fs.rmSync(out, { recursive: true, force: true });
}

// The single-file build, served as index.html with everything else from the repository (as a host serves it beside its folders).
const built = path.join(tmp, 'index.html');
cp.execFileSync('python3', [path.join(root, 'scripts/build-single-file.py'), built], { stdio: 'ignore' });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css', '.etc': 'application/octet-stream' };
const VERSION = /VERSION\s*=\s*RELEASES\[0\]\.v|v:\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/version.js'), 'utf8'))[1];
let fakeVersion = null;   // (section 5: what version.js says, as if the server had an older or newer release)
const srv = http.createServer((rq, r) => {
  let u = decodeURIComponent(rq.url.split('?')[0]); if (u === '/') u = '/index.html';
  if (u === '/src/version.js' && fakeVersion) { const s = fs.readFileSync(path.join(root, 'src/version.js'), 'utf8').replace(`v: '${VERSION}'`, `v: '${fakeVersion}'`); r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(s); return; }
  const f = u === '/index.html' ? built : u === '/web.html' ? path.join(root, 'index.html') : path.join(root, u);   // (web.html: the repository's own page, as GitHub Pages serves it)
  if (!f.startsWith(root) && f !== built) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch();
  // A battle on a computer; what it asked for of portraits/, and what the cards show.
  async function battle(q, opt = {}) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    await ctx.route(/fonts\.|supabase\.co|fly\.dev/, (r) => r.abort());
    if (opt.noPortraits) await ctx.route(/\/portraits\//, (r) => r.abort());
    if (opt.ls) await ctx.addInitScript((v) => localStorage.setItem('rh-hud', v), opt.ls);
    const p = await ctx.newPage(), errs = [], asked = [], got = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    p.on('request', (r) => { if (/\/portraits\//.test(r.url())) asked.push(r.url()); });
    p.on('response', (r) => { if (/\/portraits\/.+\.webp/.test(r.url()) && r.ok()) got.push(r.url()); });
    await p.goto(base + 'index.html' + q);
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate(() => { __ps.startGame(11, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return G && G.entities.length && (!d || d.hidden || getComputedStyle(d).display === 'none'); }, null, { timeout: 120000 });
    // (a battle may start with an MCV: set it up, so the structures tab has cards)
    const start = await p.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); return G.entities.filter((e) => e.alive && e.team === G.me).map((e) => e.type).join(); });
    if (process.env.DBG) console.log('start:', start);
    await p.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy' && e.buildT >= 1), null, { timeout: 120000 }).catch(() => {});
    await p.evaluate(() => { __ps.setTab('build'); }); await p.waitForTimeout(2500);
    const st = await p.evaluate(() => ({ imgs: [...document.querySelectorAll('#tabGrid .cameo img')].map((x) => x.currentSrc || x.src || ''),
      n: document.querySelectorAll('#tabGrid .cameo').length, tab: __ps.tab, mine: G.entities.filter((e) => e.alive && e.team === G.me && e.kind === 'bld').map((e) => e.type).join(), hud2: !!document.querySelector('.cs-cmds, .cs-right'), old: !!document.getElementById('selBtns') && !document.querySelector('.cs-cmds, .cs-right'), t: G.t }));
    await ctx.close();
    return Object.assign(st, { errs, asked: asked.length, manifest: asked.some((u) => /manifest\.json/.test(u)), got: got.length });
  }
  // 2 First use, the round 4 HUD by default.
  const a = await battle('');
  ok(a.manifest && a.got > 0 && a.imgs.some((u) => /\/portraits\//.test(u)) && !a.errs.length, `the single-file build on a computer: round 4 HUD by default, portraits manifest and ${a.got} portraits loaded on first use (${a.imgs.filter((u) => /\/portraits\//.test(u)).length} of ${a.imgs.length} structure cards show one), no errors${a.errs.length ? ': ' + a.errs[0] : ''}`);
  // 3 Portraits missing.
  if (process.env.DBG) console.log(JSON.stringify(a));
  const m = await battle('', { noPortraits: true });
  if (process.env.DBG) { console.log(JSON.stringify(m)); process.exit(0); }
  ok(!m.errs.length && m.got === 0 && m.imgs.length > 0 && m.imgs.every((u) => u && !/\/portraits\//.test(u)) && m.t > 0, `portraits missing (every request refused): the battle runs, ${m.imgs.length} production cards with the production pictures, no errors${m.errs.length ? ': ' + m.errs[0] : ''}`);
  // 4 The HUD fallbacks.
  const r3 = await battle('?hud=r3'), l3 = await battle('', { ls: 'r3' }), old = await battle('?hud=old'), r4 = await battle('?hud=r4', { ls: 'r3' });
  ok(!r3.asked && r3.hud2 && !r3.errs.length, `?hud=r3: round 3 (the new sidebar, no portraits asked for: ${r3.asked})`);
  ok(!l3.asked && l3.hud2 && !l3.errs.length, `localStorage rh-hud=r3 (no address needed, e.g. the Windows app): round 3 (${l3.asked} portrait requests)`);
  ok(!old.asked && !old.hud2 && !old.errs.length, `?hud=old: the HUD as it was (no command card, no portraits)`);
  ok(r4.manifest && !r4.errs.length, '?hud=r4 overrides a saved r3');
  // 5 The service worker: a returning player.
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route(/fonts\.|supabase\.co|fly\.dev/, (r) => r.abort());
    const p = await ctx.newPage();
    fakeVersion = '2026.12.17.3';   // the copy they have: an older release (any version but this one)
    await p.goto(base + 'web.html'); await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 60000 }).catch(() => {});
    if (!await p.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller))) { await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 }); }
    const pic = base + 'portraits/' + files[0];
    await p.evaluate((u) => fetch(u).then((r) => r.blob()), pic); await p.waitForTimeout(800);
    const k1 = await p.evaluate(() => caches.keys());
    fakeVersion = null;   // the new release goes up
    await p.reload(); await p.waitForTimeout(1500);
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r && r.update())); await p.waitForTimeout(4000);
    await p.reload(); await p.waitForTimeout(3000);
    await p.evaluate((u) => fetch(u).then((r) => r.blob()), pic); await p.waitForTimeout(800);
    const k2 = await p.evaluate(() => caches.keys());
    const inNew = await p.evaluate(([c, u]) => caches.open(c).then((x) => x.match(u)).then((h) => !!h), ['red-horizon-' + VERSION, pic]);
    ok(k1.includes('red-horizon-2026.12.17.3'), `a returning player's copy: cache ${JSON.stringify(k1)}`);
    ok(k2.includes('red-horizon-' + VERSION) && !k2.includes('red-horizon-2026.12.17.3'), `after the update: only the new version's cache (${JSON.stringify(k2)}), the old one cleared`);
    ok(inNew, 'a portrait used again is kept in the new cache (offline next time)');
    await ctx.close();
  }
  await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
