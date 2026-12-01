const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
// Replays at 5 and at 2 snapshots a second, side by side in time: one AI battle recorded both ways at once (rounds every
// 0.1 s as the game server does, one recorder taking every 2nd, the other every 5th), then each played back by hand,
// 1/30 s a frame, and made into an MP4:
//   current: 5 a second, eased as an online copy (as replays played before 2026.12.01.2)
//   new:     2 a second, straight from each snapshot's place to the next (net.js replayLerp)
//   node tools/look/replay-compare.js <url of the game> <out dir> [seconds]
(async () => {
  const [url, out, secs = '10'] = process.argv.slice(2), S = +secs;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { let s = 3; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); });
  await p.route(/fonts|supabase/, (r) => r.abort());
  console.error('loading');
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#startBtn');
  const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
  await go(); await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 500 });
  await p.waitForTimeout(2000);
  console.error('battle');
  // the battle, then the two recordings of the same seconds
  const rec = await p.evaluate((S) => {
    Replay.stop();
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    for (let i = 0; i < 9 * 60 * 30; i++) __ps.update(1 / 30);
    const us = () => G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls !== 'air');
    let bb = null;
    for (const u of us()) { let n = 0; for (const w of us()) if (Math.hypot(w.x - u.x, w.y - u.y) < 200) n += (w.moving ? 2 : 0) + (w.team !== u.team ? 3 : 0); if (!bb || n > bb.n) bb = { n, x: u.x, y: u.y }; }
    // a fight to watch: the other side's soldiers (12) and tanks (3) set down 110 px from the most-crowded group of
    // this side's, facing it, and 2 s run so they close in before the recording starts
    const mine = us().filter((u) => u.team === G.me);
    let fc = null; for (const u of mine) { let n = 0; for (const w of mine) if (Math.hypot(w.x - u.x, w.y - u.y) < 150) n++; if (!fc || n > fc.n) fc = { n, x: u.x, y: u.y }; }
    const near = (x, y) => { for (let r = 0; r < 60; r += 4) for (let a = 0; a < 6.28; a += 0.5) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (passableAt(X, Y)) return [X, Y]; } return null; };
    const foe = us().filter((u) => u.team !== G.me), fi = foe.filter((u) => u.cls === 'inf').slice(0, 12), fv = foe.filter((u) => u.cls !== 'inf').slice(0, 3);
    fi.concat(fv).forEach((u, j) => { const P = near(fc.x + 110 + (j % 4) * 13, fc.y - 30 + Math.floor(j / 4) * 14); if (P) { u.x = P[0]; u.y = P[1]; u.path = null; u.face = u.tface = Math.PI; } });
    for (let i = 0; i < 60; i++) __ps.update(1 / 30);
    bb = { x: fc.x + 55, y: fc.y };
    NetCore.hook(); NetCore.hosting = true;
    const P5 = NetCore.peer(G.me, true), P2 = NetCore.peer(G.me, true);
    for (const P of [P5, P2]) { P.watch = true; P.all = true; }
    P5.every = 2; P2.every = 5;
    const sides = G.teams.map((t) => ({ faction: t.faction, ally: t.ally, ai: true, diff: t.diffKey || G.diffKey }));
    const head = JSON.stringify({ k: 'rh-replay', v: VERSION, t0: Math.round(G.t * 100) / 100, mode: '1v1', map: G.mapId, seed: G.seed, sides });
    const A = [head], B = [head], t0 = G.t;
    for (let i = 0; i <= S * 30 + 3; i++) {
      __ps.update(1 / 30);
      if (i % 3 === 0) NetCore.snapshots([P5, P2], (P, s) => (P === P5 ? A : B).push(typeof s === 'string' ? s : JSON.stringify(s)));
    }
    NetCore.hosting = false;
    const rest = (L) => L.slice(2).reduce((n, x) => n + x.length, 0);   // (after the header and the first, whole snapshot)
    return { restA: rest(A), restB: rest(B), a: A.join('\n'), b: B.join('\n'), t0, focus: bb, sizeA: A.join('\n').length, sizeB: B.join('\n').length, snapsA: A.length - 1, snapsB: B.length - 1 };
  }, S);
  console.error('recorded', rec.snapsA, rec.snapsB);
  const res = { sizes: { five: rec.sizeA, two: rec.sizeB, ratio: +(rec.sizeA / rec.sizeB).toFixed(2), afterFirstSnapshot: { five: rec.restA, two: rec.restB, ratio: +(rec.restA / rec.restB).toFixed(2) } }, snaps: { five: rec.snapsA, two: rec.snapsB } };
  for (const [name, text, linear] of [['current-5-per-second', rec.a, false], ['new-2-per-second', rec.b, true]]) {
    // (held from the start: the game's own loop draws but does not move it; this script moves it 1/30 s a frame)
    await p.evaluate(([text, linear, f]) => { if (!window.__step) { window.__step = Replay.step; Replay.step = () => {}; } Replay.openText(text); Replay.linear = linear; window.__f = f; }, [text, linear, rec.focus]);
    console.error('opened', name);
    await p.waitForTimeout(4000);
    await p.evaluate(() => __step(1 / 30));   // (the first snapshot: the game centres the view on it; the camera is set after)
    await p.waitForTimeout(500);
    await p.evaluate(() => { const c = __ps.cam; c.z = 2.5; const [X, Y] = toView(__f.x, __f.y); c.x = X - (innerWidth - 200) / 2 / c.z; c.y = Y - innerHeight / 2 / c.z; });
    await p.waitForTimeout(3000);
    // the replay moved on by hand, 1/30 s a frame (the game's own loop still draws, but no longer moves it)
    const dir = `${out}/${name}`; fs.mkdirSync(dir, { recursive: true });
    for (let f = 0; f < S * 30; f++) {
      await p.evaluate(() => { __step(1 / 30); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
      if (f % 60 === 0) console.error('frame', f);
      await p.screenshot({ path: `${dir}/f${String(f).padStart(4, '0')}.png`, clip: { x: 0, y: 30, width: 750, height: 500 } });
    }
    await p.evaluate(() => { Replay.step = window.__step; window.__step = null; });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/f%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', `${out}/${name}.mp4`]);
  }
  console.log(JSON.stringify({ res, errs: errs.slice(0, 3) }));
  await b.close();
})();
