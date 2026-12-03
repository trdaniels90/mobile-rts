// WebGL lost mid-battle is reported (gl.js lose, report.js frameStats glLost): serves the game from a fake host so reports are on,
// starts a skirmish, loses the WebGL context (WEBGL_lose_context), quits and reads match_end's frames. node tools/look/gl-lost.js <repo>
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const repo = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const bodies = [];
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'rh.test') { const f = path.join(repo, decodeURIComponent(u.pathname)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.fulfill({ status: 404 }); }
    if (/supabase/.test(u.hostname)) { const d = r.request().postData(); if (d) bodies.push([u.pathname, d]); return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); }
    return r.abort();
  });
  await p.goto('http://rh.test/index.html'); await p.waitForTimeout(1000);
  await p.click('#startBtn'); await p.click('#maps [data-map]'); await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && GLR.frames > 5, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  const before = await p.evaluate(() => ({ id: Report.matchId, lost: GLR.lost || null, t: G.t }));
  await p.evaluate(() => { for (let i = 0; i < 300; i++) __ps.update(1 / 30); const c = [...document.querySelectorAll('canvas')].map((c) => c.getContext('webgl2')).find(Boolean); c.getExtension('WEBGL_lose_context').loseContext(); });
  await p.waitForTimeout(2000);
  const after = await p.evaluate(() => ({ lost: GLR.lost || null, ready: GLR.ready(), t: G.t }));
  await p.evaluate(() => Report.quit()); await p.waitForTimeout(500);
  const rep = bodies.filter(([u, d]) => /match_end/.test(u)).map(([u, d]) => { const j = JSON.parse(d); const f = (j.p_stats || {}).frames || {}; return { gl: f.gl, glLost: f.glLost }; });
  await p.screenshot({ path: '/tmp/gl-lost.png' });
  console.log(JSON.stringify({ before, after, rep, errs: errs.slice(0, 3) }));
  await b.close();
})();
