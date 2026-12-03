// Motion smoothness online (diagnostics): the game server runs in this process, two desktop pages join a battle through it
// (both are its guests, as in every server battle), a tank of side 0 drives screen-right on the server, and page A records
// where it is drawn each frame (ui.js ?motion probe, the browser's own frames). Then the same drive in a local skirmish on
// a third page, for comparison. Prints with tools/sim/motion-stats.js.
// node tools/sim/motion-online.js <repo> <out.json> [query for page A, e.g. glide=lin] (needs npm install in server/)
const { chromium } = require('playwright');
(async () => {
  const [root, OUT, QA = ''] = process.argv.slice(2);   // QA: extra address query for page A (e.g. glide=lin)
  process.env.PORT = '18472'; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const b = await chromium.launch();
  const open = async (q) => {
    const p = await (await b.newContext({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 720) }, deviceScaleFactor: 1 })).newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?motion&' + q);
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    return p;
  };
  const A = await open('server=' + encodeURIComponent('ws://localhost:18472') + (QA ? '&' + QA : '')), B = await open('server=' + encodeURIComponent('ws://localhost:18472'));
  for (const P of [A, B]) await P.click('#onlineBtn');
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await B.click(`[data-on=joinroom][data-v="${code}"]`);
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.click('[data-on=start]');
  await A.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && !G.boot, null, { timeout: 60000 });
  await A.waitForTimeout(6000);   // (the Loading card)
  const me = await A.evaluate(() => G.me);
  // A tank on the server's battle, in the middle; page A looks at it.
  const drive = `const team = G.teams[${me}], tt = team.faction === 'soviets' ? 'htank' : 'mtank', vx = VIEW.c, vy = -VIEW.s;
    const x0 = WORLD / 2 - vx * CELL * 6, y0 = WORLD / 2 - vy * CELL * 6; const u = addUnit(tt, team, x0, y0); u.face = Math.atan2(vy, vx);
    commandMove([u], x0 + vx * CELL * 14, y0 + vy * CELL * 14); globalThis.__uid = u.id;`;
  R().run(drive);
  const uid = R().G.entities[R().G.entities.length - 1].id;
  await A.waitForFunction((id) => G.byId.get(id), uid, { timeout: 5000 });
  await A.evaluate((id) => { const c = document.getElementById('game'), cam = __ps.cam, [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / cam.z / 2; cam.y = Y - c.clientHeight / cam.z / 2; __motion.track(G.byId.get(id)); __motion.clear(); }, uid);
  await A.waitForTimeout(4000);
  const online = await A.evaluate(() => __motion.rows);
  const env = await A.evaluate(() => ({ role: Net.role, z: __ps.cam.z, dpr: devicePixelRatio }));
  // The same drive in a local skirmish (this page's own battle, real frames).
  const L = await open('');
  await L.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) t.isAI = false; });
  await L.waitForTimeout(8000);
  await L.evaluate(`(() => { ${drive.replace('${me}', 'G.me').replace(/G\.teams\[\d+\]/, 'G.teams[G.me]')} const c = document.getElementById('game'), cam = __ps.cam, [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / cam.z / 2; cam.y = Y - c.clientHeight / cam.z / 2; __motion.track(u); __motion.clear(); })()`);
  await L.waitForTimeout(4000);
  const local = await L.evaluate(() => __motion.rows);
  require('fs').writeFileSync(OUT, JSON.stringify({ env: { ...env, clock: 'real', hz: 'real (headless, software WebGL)' }, scenes: { online, local }, errs: [...A.errs, ...L.errs] }));
  console.log('online', online.length, 'local', local.length, 'errs', A.errs.concat(L.errs).slice(0, 3));
  await b.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
