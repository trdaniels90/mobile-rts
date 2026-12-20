// Start every artifact of one assembled release (tools/sim/assemble-artifacts.py's destination) on 127.0.0.1 (Phase 2.12):
//   node tools/sim/artifact-run.js <assembled dir> [--port 18690]
// The server from its tarball (node server/server.js, its health version), then with that server: the web copy as Pages serves it,
// owner.html and diag.html with the web copy's folders beside them (as the artifacts publish them), and desktop/game as the app
// loads it; each must report the version in BUILD-INFO.json, start a skirmish whose clock runs, and raise no page error. PASS or FAIL.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const E = require('./lib/release-env.js');
const DIR = path.resolve(process.argv[2]); const PORT = +((process.argv.indexOf('--port') > 0 && process.argv[process.argv.indexOf('--port') + 1]) || 18690);
const info = JSON.parse(fs.readFileSync(path.join(DIR, 'BUILD-INFO.json'), 'utf8')), V = info.version;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  console.log(`${DIR}: ${info.label} ${V} from ${info.commit}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-art-')); const tgz = fs.readdirSync(DIR).find((f) => /^server-.*\.tar\.gz$/.test(f));
  cp.execFileSync('tar', ['xzf', path.join(DIR, tgz), '-C', tmp]);
  const S = await E.gameServer(path.join(tmp, 'app'), PORT + 9, path.join(tmp, 'server.log'));
  ok(S.health.version === V, `server from ${tgz}: health ${JSON.stringify(S.health)}`);
  const b = await chromium.launch(E.LAUNCH), rt = E.realtime(), W = E.web(PORT); await W.listen();
  const web = path.join(DIR, 'web');
  for (const [tag, root, file, diag] of [['web copy', web, null, false], ['owner build', web, path.join(DIR, 'owner.html'), false], ['diagnostics build', web, path.join(DIR, 'diag.html'), true], ['desktop copy', path.join(DIR, 'desktop', 'game'), null, false]]) {
    W.root = root; W.files = file ? { '/index.html': file } : null;
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, serviceWorkers: 'block' }); await E.isolate(ctx, rt);
    const p = await E.openGame(ctx, W.base + 'index.html?server=' + encodeURIComponent(S.url), tag);
    const bad = []; p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(W.base)) bad.push(r.status() + ' ' + r.url().slice(W.base.length)); });
    await E.skirmish(p); const t1 = await p.evaluate(() => G.t); await p.waitForTimeout(4000);
    const s = await p.evaluate(() => ({ v: VERSION, tag: document.getElementById('versionTag').textContent, build: window.RH_BUILD ? { commit: RH_BUILD.commit, diag: RH_BUILD.diag } : 'web', t: G.t, hud4: document.body.classList.contains('hud4') }));
    ok(s.v === V && s.tag.includes(V) && (!diag || s.build.diag === true) && s.t > t1 && !p.errs.length && !bad.length,
      `${tag}: VERSION ${s.v}, menu "${s.tag}", ${JSON.stringify(s.build)}, HUD 4 ${s.hud4}, clock ${t1.toFixed(1)} -> ${s.t.toFixed(1)} s${p.errs.length ? '; errors: ' + p.errs.slice(0, 2).join(' | ') : ''}${bad.length ? '; failed requests: ' + bad.slice(0, 5).join(', ') : ''}`);
    await ctx.close();
  }
  S.stop(); await b.close(); await W.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
