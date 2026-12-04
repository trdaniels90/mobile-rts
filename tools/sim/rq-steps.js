// V13 HD quality recovery (2026-12-04): the candidate's frame stages and way back up (gl.js frameTick, R.rq steps and
// recover), driven in a real Copper Bluffs battle on an emulated iPhone by feeding the frame time the rules see (GLR.testMs):
// slow, then smooth, then slow again soon after a step up (the wait back up must double), then smooth. Prints the stage
// log and checks it. The repo's files are handed to the page by Playwright itself (no server).
//   node tools/sim/rq-steps.js <repo>
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const serve = (r) => { const f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
  return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' } }); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'], serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev|googleapis/, (r) => r.abort()); await p.route(/^http:\/\/rh\.test\//, serve);
  await p.goto('http://rh.test/index.html?diag=1&rq=cand&fixres=1'); await p.waitForTimeout(2500);   // (fixres: the canvas held, so only the frame's stages move)
  await p.$eval('#startBtn', (e) => e.click()); await p.$eval('#maps [data-map="bluffs"]', (e) => e.click()); await p.$eval('#maps [data-map-go]', (e) => e.click());
  await p.waitForFunction(() => typeof GLR !== 'undefined' && GLR.loadInfo && G && G.t > 21, null, { timeout: 1200000, polling: 500 });
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0);
  const phase = async (ms, secs, name) => { await p.evaluate((v) => { GLR.testMs = v; }, ms); const end = Date.now() + secs * 1000;
    while (Date.now() < end) { await p.waitForTimeout(2000); const s = await p.evaluate(() => [GLR.rsK, GLR.rs, !!GLR.rsDown, GLR.lite]); console.log(`${at()} s ${name}: stage x${s[0]} frame ${s[1].toFixed(2)} down ${s[2]} lite ${s[3]}`); } };
  await phase(60, 52, 'slow');      // (10 s a stage: x0.75, x0.5, x0.35, then the floor)
  await phase(30, 46, 'smooth');    // (20 s a stage back up)
  await phase(60, 14, 'slow');      // (soon after a step up: down again, and the next wait up doubles to 40 s)
  await phase(30, 50, 'smooth');
  const log = await p.evaluate(() => GLR.rsLog);
  console.log(JSON.stringify(log)); console.log('errors', errs.length, errs.slice(0, 3));
  const downs = log.filter((e) => e.why === 'down').map((e) => e.k).join(',');
  const ok = /^0\.75,0\.5,0\.35,0/.test(downs) && log.some((e) => e.why === 'up') && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL', 'downs', downs);
  await b.close();
})();
