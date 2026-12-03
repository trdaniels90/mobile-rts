// Runs one in-game motion test link (ui.js #motiontest...) in headless Chromium on the browser's own frames, prints the card
// and the slowest frames (gap, update and draw ms, steps), and writes the probe's rows to out.json if given.
// (BASE=http://localhost:8123 to load over http, where the baked sprite sheets are used; a file: page renders them live)
// node tools/sim/motion-card.js <repo> <hash, e.g. motiontest-late> [width=1280] [height=720] [dpr=1] [out.json]
const { chromium } = require('playwright');
const [root, HASH, W = '1280', H = '720', DPR = '1', OUT = ''] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co/, (r) => r.abort());
  const t0 = Date.now();
  await p.goto((process.env.BASE || 'file://' + root) + '/index.html#' + HASH);
  await p.waitForFunction(() => [...document.querySelectorAll('div')].some((d) => /^Red Horizon motion test/.test(d.textContent) && /Done:/.test(d.textContent)), null, { timeout: 900000, polling: 1000 });
  const card = await p.evaluate(() => [...document.querySelectorAll('div')].find((d) => /^Red Horizon motion test/.test(d.textContent)).firstChild.textContent);
  const rows = await p.evaluate(() => window.__motion.rows.map((r) => ({ t: r.t, gap: r.gap, upd: r.upd, drw: r.drw, steps: r.steps, gpu: r.gpu, frs: r.frs })));
  console.log(card);
  console.log(`\n(run ${((Date.now() - t0) / 1000).toFixed(0)} s) slowest fight frames: ` + rows.slice(3).sort((a, b) => b.gap - a.gap).slice(0, 8).map((r) => `gap ${r.gap.toFixed(0)} upd ${r.upd.toFixed(1)} drw ${r.drw.toFixed(1)} steps ${r.steps}`).join(' | '));
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  if (OUT) require('fs').writeFileSync(OUT, JSON.stringify({ hash: HASH, card, rows }));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
