// Replay sound A/B at 1x, one battle (owner, 2026-12-03: "the sound jump is really obvious, you can tell there are snapshots").
// A 2 v 2 skirmish, every side a computer, runs fast to a busy moment; then it is recorded two ways at once from the same
// snapshots (NetCore, as the game server records): NEW, chunks at 10 a second with each sound's time (`et`), and OLD, one file
// at 2 a second without times (replays before 2026.12.04). The battle runs on at 1x for CLIP seconds, filmed (the game canvas)
// with its sound; then the same seconds are filmed again played back: NEW (sounds at their times), OLD as the released game
// plays it (each snapshot's sounds at once: 'burst') and OLD with the sounds spread over each half second ('spread').
// Every sound played is logged (match time, name), so each replay's sounds are matched with the battle's: how many, and how
// far off in time. Writes <out dir>/{live,new,old-spread,old-burst}/ (audio.webm, screencast frames, sync.json) and timing.json; tools/look/replay-audio-mp4.py
// makes the MP4s. Serve the repo (python3 -m http.server 8765), then
//   node tools/look/replay-audio-ab.js <out dir> [busy minute] [clip seconds] [map] [seed]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [out, BUSY = '9', CLIP = '40', map = 'village', seed = '11'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase|fonts/, (r) => r.abort());
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  await p.mouse.click(5, 300);   // (sound starts on a click)
  // The battle, fast to the busy minute; the place with the most fighting is where the camera stays
  const where = await p.evaluate(([map, seed, busy]) => {
    __ps.mapId = map;
    __ps.startGame(+seed, Array.from({ length: 4 }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: true, diff: 'normal' })));
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    document.getElementById('menu').hidden = true; G.paused = false;   // (the battle on screen, not the menu)
    for (let i = 0; i < busy * 60 * 30; i++) __ps.update(1 / 30);
    // then on, 10 s at a time, until a fight: the unit with the most enemies within 10 cells (at least 6)
    let best = null, bn = -1;
    for (let tries = 0; tries < 60 && bn < 6; tries++) {
      if (tries) for (let i = 0; i < 300; i++) __ps.update(1 / 30);
      const us = G.entities.filter((e) => e.alive && e.kind === 'unit');
      best = null; bn = -1;
      for (const u of us) { let n = 0; for (const v of us) if (G.teams[v.team].ally !== G.teams[u.team].ally && Math.hypot(v.x - u.x, v.y - u.y) < 10 * CELL) n++; if (n > bn) { bn = n; best = u; } }
    }
    return { x: best.x, y: best.y, near: bn, t: G.t };
  }, [map, seed, BUSY]);
  // Both recorders on the same snapshots; a log of every sound played; a film of the canvas with the game's sound
  await p.evaluate(() => {
    window.__ab = { newText: [[]], oldText: [], log: [] };
    const mk = (times, every) => { const P = NetCore.peer(0, true); P.watch = true; P.all = true; if (times) P.times = true; if (every) P.every = every; return P; };
    const head = (extra) => JSON.stringify(Object.assign({ k: 'rh-replay', v: VERSION, mode: 'skirmish', map: G.mapId, seed: G.seed, sides: G.teams.map((t) => ({ faction: t.faction, ally: t.ally, ai: true, diff: 'normal', name: null })), t0: Math.round(G.t * 100) / 100 }, extra));
    const T0 = Math.round(G.t * 100) / 100;
    let Pn = mk(true), Po = mk(false, 5), next = G.t, k = 0, nextChunk = T0 + 60;
    __ab.T0 = T0; __ab.newText[0].push(head({ T0, chunk: 0, cs: 60 })); __ab.oldText.push(head({}));
    NetCore.hook(); NetCore.hosting = true;
    __ab.tick = () => {
      if (!__ab.rec || G.t + 1e-6 < next) return;
      next += 0.1; if (next < G.t) next = G.t + 0.1;
      if (G.t >= nextChunk) { k++; nextChunk += 60; Pn = mk(true); __ab.newText[k] = [head({ T0, chunk: k, cs: 60 })]; }
      NetCore.snapshots([Pn, Po], (P, s) => (P === Pn ? __ab.newText[k] : __ab.oldText).push(JSON.stringify(s)));
    };
    __ab.rec = true;
    const play = Sound.play;
    Sound.play = function (name, ...a) { if (__ab.logging) __ab.log.push([Replay.playing ? Replay.clock : G.t, name]); return play.call(this, name, ...a); };
    __ab.film = () => {
      const ac = Sound.debug.ctx, dest = ac.createMediaStreamDestination();
      Sound.debug.master.connect(dest);
      const mr = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' }), parts = [];
      let wall0 = null;
      mr.onstart = () => { wall0 = Date.now() / 1000; };
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.start(1000);
      return () => new Promise((res) => { mr.onstop = async () => { Sound.debug.master.disconnect(dest); const u = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res({ a: btoa(s), wall0 }); }; mr.stop(); });
    };
    (function loop() { __ab.tick(); requestAnimationFrame(loop); })();
  });
  // Film: Chrome's screencast (frames with their wall times; the canvas itself gives a recorder no frames when headless)
  const cdp = await p.context().newCDPSession(p);
  let frames = null;
  cdp.on('Page.screencastFrame', (f) => { if (frames) frames.push([f.metadata.timestamp, Buffer.from(f.data, 'base64')]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const shoot = async () => { frames = []; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }); };
  const cut = async () => { await cdp.send('Page.stopScreencast'); const f = frames; frames = null; return f; };
  const save = (name, r, f) => {
    const dir = path.join(out, name); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'audio.webm'), Buffer.from(r.a, 'base64'));
    let list = '';
    f.forEach(([t, buf], i) => { fs.writeFileSync(path.join(dir, i + '.jpg'), buf); const d = i + 1 < f.length ? f[i + 1][0] - t : 0.04; list += `file '${i}.jpg'\nduration ${d.toFixed(4)}\n`; });
    fs.writeFileSync(path.join(dir, 'frames.txt'), list);
    fs.writeFileSync(path.join(dir, 'sync.json'), JSON.stringify({ audioWall0: r.wall0, videoWall0: f.length ? f[0][0] : null, frames: f.length }));
  };
  const cam = async () => p.evaluate((w) => { document.getElementById('menu').hidden = true; __ps.cam.z = 1.4; UIBridge.lookAt(w.x, w.y); }, where);
  await cam();
  // 1. the battle itself, at 1x: two seconds in, then CLIP seconds filmed
  await p.waitForFunction((t) => G.t >= t, where.t + 3, { timeout: 60000, polling: 50 });
  await shoot();
  const A = await p.evaluate(() => { __ab.logging = true; __ab.stopFilm = __ab.film(); return G.t; });
  await p.waitForFunction(([a, c]) => G.t >= a + c, [A, +CLIP], { timeout: CLIP * 4000, polling: 50 });
  const live = await p.evaluate(async () => { __ab.logging = false; const v = await __ab.stopFilm(); return Object.assign(v, { end: G.t, log: __ab.log.splice(0) }); });
  save('live', live, await cut());
  // (a few seconds more recorded, so the replays reach the clip's end)
  await p.waitForFunction((t) => G.t >= t, A + +CLIP + 3, { timeout: 60000, polling: 50 });
  await p.evaluate(() => { __ab.rec = false; G.hold = true; });
  // 2. the replays of the same seconds
  const film = async (name, open, mode) => {
    await p.evaluate(async ([open, mode]) => {
      const gz = async (lines) => new Response(new Blob([lines.join('\n') + '\n']).stream().pipeThrough(new CompressionStream('gzip'))).blob();
      Replay.sounds = mode;
      if (open === 'new') await Replay.openChunks(await Promise.all(__ab.newText.map(gz)), { duration_s: 999 });
      else await Replay.openText(__ab.oldText.join('\n') + '\n');
    }, [open, mode]);
    await p.waitForFunction(() => Replay.playing && !Replay.busy, null, { timeout: 120000, polling: 100 });
    await p.evaluate((A) => { Replay.setPaused(true); return Replay.seek(A - Replay.index.t0); }, A);
    await p.waitForFunction(() => !Replay.busy, null, { timeout: 120000, polling: 100 });
    await cam(); await p.waitForTimeout(1500);
    await shoot();
    await p.evaluate(() => { __ab.logging = true; __ab.stopFilm = __ab.film(); Replay.setPaused(false); });
    await p.waitForFunction(([a, c]) => Replay.clock >= a + c, [A, +CLIP], { timeout: CLIP * 4000, polling: 50 });
    const r = await p.evaluate(async () => { __ab.logging = false; Replay.setPaused(true); const v = await __ab.stopFilm(); return Object.assign(v, { log: __ab.log.splice(0), mem: Replay.mem }); });
    save(name, r, await cut());
    await p.evaluate(() => Replay.leave());
    return r;
  };
  const runs = { new: await film('new', 'new', 'auto'), 'old-spread': await film('old-spread', 'old', 'spread'), 'old-burst': await film('old-burst', 'old', 'burst') };
  // Timing: each replay's sounds matched with the battle's, by name, in order
  const by = (log) => { const m = new Map(); for (const [t, n] of log) { if (!m.has(n)) m.set(n, []); m.get(n).push(t); } return m; };
  const L = by(live.log), q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(3) : null; };
  const count = (log) => { const c = {}; for (const [, n] of log) c[n] = (c[n] || 0) + 1; return c; };
  const timing = { clipStart: +A.toFixed(2), clip: +CLIP, camera: where, liveSounds: live.log.length, liveNames: count(live.log) };
  for (const [k, r] of Object.entries(runs)) {
    const R = by(r.log), err = [];
    for (const [n, ts] of L) {
      const rs = (R.get(n) || []).slice(), used = new Set();
      for (const t of ts) { let bi = -1, bd = 1; rs.forEach((x, i) => { if (!used.has(i) && Math.abs(x - t) < bd) { bd = Math.abs(x - t); bi = i; } }); if (bi >= 0) { used.add(bi); err.push(bd); } }
    }
    // bunching: the most sounds started within any 50 ms
    const ts = r.log.map((x) => x[0]).sort((a, b) => a - b); let peak = 0;
    for (let i = 0, j = 0; i < ts.length; i++) { while (ts[i] - ts[j] > 0.05) j++; peak = Math.max(peak, i - j + 1); }
    timing[k] = { sounds: r.log.length, matched: err.length, medianErrS: q(err, 0.5), p90ErrS: q(err, 0.9), maxErrS: q(err, 1), mostIn50ms: peak, mem: r.mem, names: count(r.log) };
  }
  { const ts = live.log.map((x) => x[0]).sort((a, b) => a - b); let peak = 0; for (let i = 0, j = 0; i < ts.length; i++) { while (ts[i] - ts[j] > 0.05) j++; peak = Math.max(peak, i - j + 1); } timing.liveMostIn50ms = peak; }
  timing.errs = errs.slice(0, 3);
  fs.writeFileSync(path.join(out, 'timing.json'), JSON.stringify(timing, null, 1));
  console.log(JSON.stringify(timing, null, 1));
  await b.close();
})();
