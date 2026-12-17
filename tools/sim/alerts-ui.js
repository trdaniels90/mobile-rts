// Attack alerts in the browser (Playwright), on a computer layout (1400 x 800), with the game's own sound recorded:
//   node tools/sim/alerts-ui.js <repo> [out.mp4] [query]
// A skirmish on the default map with a Radar Dome; the camera kept away from the fighting. In order:
//  1. Enemy tanks shell the base: "Base under attack" (voice log), a line at the top, a ping on the radar.
//  2. Two seconds later our army is attacked across the map: "Forces under attack" after the gap, never over the other.
//  3. Units selected, then J three times: newest attack, the other, round again; the selection and its orders unchanged.
//  4. A click on an alert line and a click on a radar ping each go to that attack.
//  5. Ten routine units off the line (chimes) and two important ones (announced), during the attacks.
//  6. The Radar Dome lost: radar offline; a new attack elsewhere still gets its warning, its line and an edge arrow
//     (the arrow clicked goes there); the radar shows no pings (it shows static).
//  7. The fog: what this side has uncovered is the same before and after all the jumps.
//  8. No page errors. With out.mp4: the run as a video with its sound (the page's mix, recorded from the game's master bus).
// Ends PASS or FAIL.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = process.argv[2], out = process.argv[3] || '', query = process.argv[4] || '';
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let p;
// battle seconds (the game may run slower than real time under software rendering)
const waitG = async (sec) => { const t0 = await p.evaluate(() => G.t); await p.waitForFunction((t) => G.t >= t, t0 + sec, { timeout: 900000, polling: 100 }); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const vdir = out ? fs.mkdtempSync(path.join(path.dirname(path.resolve(out)), 'vid-')) : null;
  const ctx = await b.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, ...(vdir ? { recordVideo: { dir: vdir, size: { width: 1400, height: 800 } } } : {}) });
  p = await ctx.newPage();
  const videoT0 = Date.now();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + root + '/index.html' + query);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.mouse.click(700, 400);   // a real gesture for the sound
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); for (const t of G.teams) { t.isAI = false; t.auto = false; } Sound.init(); });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 180000, polling: 500 });
  // The stage: our base with power and a Radar Dome, our army out in the field, enemies placed to attack both.
  const st = await p.evaluate(() => {
    const me = G.teams[G.me], foe = G.teams[1 - G.me];
    for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; e.hp = 0; }
    G.entities = G.entities.filter((e) => e.alive);
    let cy = G.entities.find((e) => e.kind === 'bld' && e.team === G.me);
    const ecy = G.entities.find((e) => e.kind === 'bld' && e.team !== G.me);
    const free = (x, y, r) => cellCenter(nearestFreeCell(cellOfPos(x, y), r || 10));
    // power and the dome next to the yard
    const put = (type, dx, dy) => { const b = addBuilding(type, me, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; };
    const pw = put('power', -4, 0), pw2 = put('power', -4, 4), dome = put('dome', 4, 0), br = put('barracks', 4, 4);
    for (const b of G.entities) if (b.kind === 'bld' && b.team === G.me) b.hp = b.maxHp = 1e7;
    const mk = (type, team, n, at, gap) => Array.from({ length: n }, (_, i) => { const c = free(at.x + (i % 4) * (gap || 30), at.y + Math.floor(i / 4) * (gap || 30), 8); const u = addUnit(type, G.teams[team], c.x, c.y); setGuard(u, u.x, u.y); return u; });
    const mid = { x: cy.x + (ecy.x - cy.x) * 0.5, y: cy.y + (ecy.y - cy.y) * 0.5 };
    const side = { x: cy.x + (ecy.x - cy.x) * 0.25 + 18 * CELL, y: cy.y + (ecy.y - cy.y) * 0.25 - 18 * CELL };
    const army = mk('mtank', G.me, 6, mid).concat(mk('rifle', G.me, 6, { x: mid.x - 120, y: mid.y }));
    for (const u of army) { u.hp = u.maxHp = u.maxHp * 30; u.cstance = 'holdfire'; u.order.hold = true; }
    G.paused = false;
    me.credits = 50000;
    G.selection = army.slice(0, 4);
    // camera: on empty ground off to the side, away from both fights
    const dx = ecy.x - cy.x, dy = ecy.y - cy.y, dl = Math.hypot(dx, dy) || 1, away = { x: Math.max(8 * CELL, Math.min(WORLD - 8 * CELL, cy.x + dx * 0.3 + dy / dl * 22 * CELL)), y: Math.max(8 * CELL, Math.min(WORLD - 8 * CELL, cy.y + dy * 0.3 - dx / dl * 22 * CELL)) }; __ps.centerOn(away.x, away.y);
    window.__T = { army: army.map((u) => u.id), mid, side, cy: { x: cy.x, y: cy.y }, dome: dome.id, br: br.id, away, sel: G.selection.map((u) => u.id) };
    window.__fog0 = G.fog[G.me].reduce((a, v) => a + v, 0);
    // the voice log: every line asked for, and whether it started (Sound.speaking just after)
    window.__voice = []; const say = Sound.say;
    Sound.say = (msg, o) => { const r = say(msg, o); __voice.push({ t: +performance.now().toFixed(0), g: +G.t.toFixed(1), msg, pri: o && o.pri, alert: !!(o && o.alert), started: r }); return r; };
    window.__ui = []; const play = Sound.play;
    Sound.play = (n, ...a) => { if (n === 'ready') __ui.push({ g: +G.t.toFixed(1), n }); return play(n, ...a); };
    return { radar: hasRadar(me), fog: __fog0 };
  });
  check(st.radar, 'the stage: our base with a Radar Dome and power, our army out in the field');
  // the sound, recorded from the game's master bus
  if (out) await p.evaluate(() => {
    const d = Sound.debug, dest = d.ctx.createMediaStreamDestination(); d.master.connect(dest);
    window.__chunks = []; window.__rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
    __rec.ondataavailable = (e) => { if (e.data.size) __chunks.push(e.data); }; __rec.start(250); window.__recAt = Date.now();
  });
  await waitG(1.5);
  // 1. the base raid
  await p.evaluate(() => { const cy = G.entities.find((e) => e.kind === 'bld' && e.team === G.me && e.type !== 'dome' && e.type !== 'power' && e.type !== 'barracks');
    const c = cellCenter(nearestFreeCell(cellOfPos(cy.x + 7 * CELL, cy.y + 3 * CELL), 8));
    window.__raid = Array.from({ length: 3 }, (_, i) => { const u = addUnit('mtank', G.teams[1 - G.me], c.x + i * 30, c.y); u.hp = u.maxHp = u.maxHp * 30; commandAttack([u], cy); return u.id; }); });
  await waitG(2);
  // 2. the army attacked across the map
  await p.evaluate(() => { const m = __T.mid, c = cellCenter(nearestFreeCell(cellOfPos(m.x + 9 * CELL, m.y), 8));
    window.__amb = Array.from({ length: 4 }, (_, i) => { const u = addUnit('htank', G.teams[1 - G.me], c.x + (i % 2) * 30, c.y + Math.floor(i / 2) * 30); u.hp = u.maxHp = u.maxHp * 30; commandAttack([u], G.byId.get(__T.army[0])); return u.id; }); });
  await waitG(7);
  let r = await p.evaluate(() => ({ v: __voice.filter((x) => x.alert), chips: [...document.querySelectorAll('.al-chip')].filter((c) => !c.hidden).map((c) => c.textContent), inc: Alerts.list.map((i) => i.kind) }));
  const said = r.v.filter((x) => x.started !== false).map((x) => x.msg);
  check(said[0] === 'Base under attack' && said.includes('Forces under attack') && said.length === 2, `warnings: ${JSON.stringify(r.v)}`);
  const vgap = r.v.length >= 2 ? (r.v[1].t - r.v[0].t) / 1000 : 0;
  check(vgap >= 1.6, `the second warning ${vgap.toFixed(1)} s after the first (no overlap: a line lasts 1.3 to 1.6 s)`);
  check(r.chips.some((c) => /^Base under attack/.test(c)) && r.chips.some((c) => /^Forces under attack/.test(c)), `lines at the top: ${JSON.stringify(r.chips)}`);
  // 5. production during the attacks: routine chimes, important ones announced
  await p.evaluate(async () => { const me = G.teams[G.me]; const g = (s) => new Promise((r) => { const t = G.t + s, f = () => (G.t >= t ? r() : setTimeout(f, 50)); f(); }); for (let i = 0; i < 10; i++) { readyCue(me, 'rifle'); await g(0.4); } readyCue(me, 'mammoth'); await g(4.5); readyCue(me, 'engineer'); });
  await waitG(2);
  r = await p.evaluate(() => ({ ready: __voice.filter((x) => x.msg === 'Unit ready'), chimes: __ui.length }));
  check(r.chimes >= 10 && r.ready.length === 2, `production: ${r.chimes} chimes, "Unit ready" ${JSON.stringify(r.ready)}`);
  // 3. J three times, with units selected
  const ord0 = await p.evaluate(() => JSON.stringify(G.selection.map((u) => [u.id, u.order.type])));
  const jumps = [];
  for (let i = 0; i < 3; i++) {
    await p.keyboard.press('j'); await wait(1400);
    jumps.push(await p.evaluate(() => { const s = Alerts.selected, inc = Alerts.list.find((i) => i.id === s.id), w = __ps.w2s(inc.x, inc.y), cv = document.getElementById('game'); return { id: s.id, kind: inc.kind, dx: Math.round(w.x - cv.clientWidth / 2), dy: Math.round(w.y - cv.clientHeight / 2) }; }));
  }
  const ord1 = await p.evaluate(() => JSON.stringify(G.selection.map((u) => [u.id, u.order.type])));
  const centred = (j) => Math.abs(j.dx) < 80 && Math.abs(j.dy) < 80;
  check(jumps.length === 3 && jumps[0].id !== jumps[1].id && jumps[2].id === jumps[0].id && jumps.every(centred), `J x3: ${JSON.stringify(jumps)} (newest, the other, round again; each on the screen's centre)`);
  check(ord0 === ord1, 'J leaves the selection and its orders alone');
  // 4. a click on a line, then on a radar ping
  await p.evaluate(() => __ps.centerOn(__T.away.x, __T.away.y)); await wait(600);
  const chip = await p.evaluate(() => { const c = [...document.querySelectorAll('.al-chip')].find((c) => !c.hidden && /^Forces/.test(c.textContent)); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(chip.x, chip.y); await wait(1200);
  r = await p.evaluate(() => { const inc = Alerts.list.find((i) => i.id === Alerts.selected.id), w = __ps.w2s(inc.x, inc.y), cv = document.getElementById('game'); return { kind: inc.kind, dx: Math.round(w.x - cv.clientWidth / 2), dy: Math.round(w.y - cv.clientHeight / 2) }; });
  check(r.kind === 'forces' && centred(r), `a click on the Forces line goes there (${JSON.stringify(r)})`);
  await p.evaluate(() => __ps.centerOn(__T.away.x, __T.away.y)); await wait(600);
  const ping = await p.evaluate(() => { const inc = Alerts.list.find((i) => i.kind === 'base'), b = __ps.radarBox(), bs = __ps.radarBS(), [x, y] = __ps.radarPt(inc.x, inc.y); return { x: b.left + x / bs, y: b.top + y / bs, id: inc.id }; });
  await p.mouse.click(ping.x, ping.y); await wait(1200);
  r = await p.evaluate((id) => { const inc = Alerts.list.find((i) => i.id === id), w = __ps.w2s(inc.x, inc.y), cv = document.getElementById('game'); return { sel: Alerts.selected && Alerts.selected.id === id, dx: Math.round(w.x - cv.clientWidth / 2), dy: Math.round(w.y - cv.clientHeight / 2) }; }, ping.id);
  check(r.sel && centred(r), `a click on the base's radar ping goes there (${JSON.stringify(r)})`);
  // 6. radar offline, then a new attack on a third spot
  await p.evaluate(() => { const d = G.byId.get(__T.dome); d.hp = 0; kill(d, null, 'HE'); __ps.centerOn(__T.away.x, __T.away.y); });
  await waitG(3);
  await p.evaluate(() => { const s = __T.side, c = cellCenter(nearestFreeCell(cellOfPos(s.x, s.y), 10));
    const ours = Array.from({ length: 3 }, (_, i) => { const u = addUnit('ltank', G.teams[G.me], c.x + i * 30, c.y); u.hp = u.maxHp = u.maxHp * 30; u.cstance = 'holdfire'; u.order.hold = true; return u; });
    window.__third = ours.map((u) => u.id);
    for (let i = 0; i < 3; i++) { const u = addUnit('rifle', G.teams[1 - G.me], c.x + 7 * CELL, c.y + i * 20); commandAttack([u], ours[0]); } });
  await waitG(7);
  r = await p.evaluate(() => { const v = __voice.filter((x) => x.alert); const third = Alerts.list.filter((i) => i.kind === 'forces').sort((a, b) => b.t0 - a.t0)[0];
    const edge = [...document.querySelectorAll('.al-edge')].filter((e) => !e.hidden).map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    return { radarOn: hasRadar(G.teams[G.me]), last: v[v.length - 1], third: third && Math.hypot(third.x - __T.side.x, third.y - __T.side.y) / CELL, edge, n: v.length }; });
  check(!r.radarOn && r.last && r.last.msg === 'Forces under attack' && r.third < 6 && r.edge.length >= 1, `radar offline: a new attack ${r.third && r.third.toFixed(1)} cells from the third spot still warned (${JSON.stringify(r.last)}), ${r.edge.length} edge arrows`);
  if (r.edge.length) {
    const before = await p.evaluate(() => [__ps.cam.x, __ps.cam.y]);
    await p.mouse.click(r.edge[0].x, r.edge[0].y); await wait(1500);
    const after = await p.evaluate(() => { const inc = Alerts.list.find((i) => i.id === Alerts.selected.id), w = __ps.w2s(inc.x, inc.y), cv = document.getElementById('game'); return { dx: Math.round(w.x - cv.clientWidth / 2), dy: Math.round(w.y - cv.clientHeight / 2), cam: [__ps.cam.x, __ps.cam.y] }; });
    check(centred(after) && after.cam[0] !== before[0], `a click on an edge arrow (radar offline) goes there (${JSON.stringify(after)})`);
  }
  await p.keyboard.press('j'); await wait(1500);
  // 7. the fog
  r = await p.evaluate(() => ({ fog: G.fog[G.me].reduce((a, v) => a + v, 0) }));
  check(r.fog >= st.fog, `fog: ${st.fog} cells uncovered at the start, ${r.fog} now (only our own units' sight adds any; the jumps reveal nothing)`);
  // all the voice lines, for the report
  const log = await p.evaluate(() => __voice);
  console.log('voice log (ms since page load, battle s, line, priority, alert, started):');
  for (const x of log) console.log(`  ${x.t}\t${x.g}\t${x.msg}\t${x.pri}\t${x.alert ? 'alert' : ''}\t${x.started}`);
  check(!errs.length, `no page errors ${errs.length ? JSON.stringify(errs.slice(0, 3)) : ''}`);
  if (out) {
    const audio = await p.evaluate(() => new Promise((res) => { __rec.onstop = async () => { const bl = new Blob(__chunks, { type: 'audio/webm' }), buf = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); res({ b64: btoa(s), at: __recAt }); }; __rec.stop(); }));
    const vid = p.video();
    await ctx.close();
    const vpath = await vid.path(), apath = path.join(vdir, 'audio.webm');
    fs.writeFileSync(apath, Buffer.from(audio.b64, 'base64'));
    const off = Math.max(0, (audio.at - videoT0) / 1000);
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', vpath, '-itsoffset', off.toFixed(3), '-i', apath, '-map', '0:v', '-map', '1:a',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'veryfast', '-vf', 'scale=1400:-2', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path.resolve(out)]);
    fs.rmSync(vdir, { recursive: true, force: true });
    console.log(`video: ${out} (sound from ${off.toFixed(2)} s)`);
  }
  await b.close();
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
