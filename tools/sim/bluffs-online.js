const { chromium, devices } = require('playwright');
// Copper Bluffs in the browser (emulated phones): node tools/sim/bluffs-online.js <repo>
//  1 Online 1 v 1: a test game server in this process (REBELS_TEST=1, as server-rebels.js), two phones host and join, the
//    host picks Copper Bluffs by its card in the lobby; the guest's lobby shows it, and the server and both phones build
//    the same map (the layout fingerprint below), for Rebels v Soviets and Allies v Rebels. The server records the battle
//    with the map in the replay header.
//  2 Save and load: a skirmish on Copper Bluffs saved to the device (IndexedDB), a battle on another map started, then
//    the save loaded: Copper Bluffs again, same fingerprint and side.
//  3 Replay: the skirmish's own recording finished and played back: the replay battle is Copper Bluffs, same fingerprint.
(async () => {
  const root = require('path').resolve(process.argv[2]);
  const PORT = 18495;
  process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0'; process.env.REBELS_TEST = '1';
  const { rooms } = require(root + '/server/server.js');
  let fails = 0;
  const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
  const b = await chromium.launch();
  const FINGER = `(() => { const hash = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= Math.round(a[i] * 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
    return [G.mapId, MAP, hash(G.terr), hash(G.block), hash(G.cliff), hash(G.hgt), hash(G.ore), hash(G.gem || []), G.road ? G.road.length : 0,
      JSON.stringify(G.bridges.map((b) => [b.a.x, b.a.y, b.b.x, b.b.y]))].join('|'); })()`;
  const finger = (P) => P.evaluate(FINGER);
  const open = async (tag, q) => {
    const p = await (await b.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
    p.tag = tag; p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?' + q);
    return p;
  };
  const close = async (...ps) => { for (const p of ps) await p.context().close().catch(() => {}); };

  console.log('1 Online');
  for (const [hf, gf] of [['rebels', 'soviets'], ['allies', 'rebels']]) {
    const tag = `host ${hf} v guest ${gf}`;
    const q = 'server=' + encodeURIComponent('ws://localhost:' + PORT) + '&rebels=1';
    const A = await open('host', q), B = await open('guest', q);
    for (const P of [A, B]) await P.tap('#onlineBtn');
    await A.tap('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 20000 });
    const code = await A.evaluate(() => Net.lobby.code);
    await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
    await B.tap(`[data-on=joinroom][data-v="${code}"]`);
    await A.waitForSelector('[data-on=start]', { timeout: 20000 });
    await B.waitForFunction(() => Net.lobby && Net.lobby.mine === 1, null, { timeout: 20000 });
    // The host taps the Copper Bluffs card (the lobby's map list).
    const card = await A.$('[data-map=bluffs]');
    if (card) { await card.scrollIntoViewIfNeeded(); await card.click(); } else await A.evaluate(() => Net.setMap('bluffs'));
    ok(!!card, `${tag}: the lobby lists a Copper Bluffs card`);
    await B.waitForFunction(() => (Net.lobby.host && Net.lobby.host.map) === 'bluffs' || (Net.lobby.map === 'bluffs'), null, { timeout: 10000 }).catch(() => {});
    const gm = await B.evaluate(() => (Net.lobby.host && Net.lobby.host.map) || Net.lobby.map);
    ok(gm === 'bluffs', `${tag}: the guest's lobby shows Copper Bluffs (${gm})`);
    for (const [P, s, f] of [[A, 0, hf], [B, 1, gf]]) {
      await P.selectOption(`[data-on-sel=faction][data-slot="${s}"]`, f).catch(() => {});
      await P.waitForFunction(([s, f]) => Net.lobby.slots[s].faction === f, [s, f], { timeout: 10000 }).catch(() => {});
    }
    await A.tap('[data-on=start]');
    for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G && G.entities.length > 0 && G.t > 1, null, { timeout: 90000 });
    const R = rooms.get(code), S = R.G;
    const fs = [await finger(A), await finger(B)];
    // The server's world, fingerprinted the same way.
    const hash = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= Math.round(a[i] * 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
    const fsv = [S.mapId, Math.round(Math.sqrt(S.terr.length)), hash(S.terr), hash(S.block), hash(S.cliff), hash(S.hgt), hash(S.ore), hash(S.gem || []), S.road ? S.road.length : 0,
      JSON.stringify(S.bridges.map((x) => [x.a.x, x.a.y, x.b.x, x.b.y]))].join('|');
    console.log('    host   ' + fs[0] + '\n    guest  ' + fs[1] + '\n    server ' + fsv);
    // Ore is harvested from the start on the server, so compare the layout without the ore column for the server.
    const noOre = (s) => s.split('|').filter((_, i) => i !== 6).join('|');
    ok(fs[0].startsWith('bluffs|120|') && fs[0] === fs[1], `${tag}: host and guest load the same Copper Bluffs`);
    ok(noOre(fsv) === noOre(fs[0]), `${tag}: the server built the same map`);
    const sides = [await A.evaluate(() => G.teams.map((t) => t.faction).join(' v ')), await B.evaluate(() => [G.me, G.teams.map((t) => t.faction).join(' v ')])];
    ok(sides[0] === `${hf} v ${gf}` && sides[1][0] === 1 && sides[1][1] === sides[0], `${tag}: sides as chosen (${sides[0]}, guest is side ${sides[1][0]})`);
    ok(R.map === 'bluffs' && !!R.rec, `${tag}: the server records the battle with map ${R.map}`);
    ok(!A.errs.length && !B.errs.length, `${tag}: no page errors ${JSON.stringify([...A.errs, ...B.errs].slice(0, 2))}`);
    await close(A, B);
  }

  console.log('2 Save and load, 3 Replay (skirmish, 2D drawing for speed)');
  {
    const P = await open('skirmish', 'gl=off&side=1');
    await P.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await P.evaluate(() => { __ps.mapId = 'bluffs'; __ps.startGame(11, [{ faction: 'soviets', ally: 0, ai: true, diff: 'easy' }, { faction: 'rebels', ally: 1, ai: false }]);
      document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); });
    await P.waitForFunction(() => G && G.mapId && G.t > 0.5, null, { timeout: 90000 });
    const f0 = await finger(P), me0 = await P.evaluate(() => [G.me, Replay.recording]);
    console.log('    battle ' + f0 + ' me ' + me0[0] + ' recording ' + me0[1]);
    ok(f0.startsWith('bluffs|'), 'the skirmish is on Copper Bluffs');
    await P.evaluate(() => { G.speed = 4; });
    await P.waitForFunction(() => G.t > 20, null, { timeout: 180000 }).catch(() => {});
    // Save to the device, start a battle elsewhere, load.
    const f1 = await finger(P);
    const saved = await P.evaluate(async () => { const r = await SaveGame.save({ faction: G.teams[G.me].faction, diffKey: 'easy', cam: null }, 'auto'); return !!r; });
    await P.evaluate(() => { __ps.mapId = 'river'; __ps.startGame(3, [{ faction: 'soviets', ally: 0, ai: true, diff: 'easy' }, { faction: 'allies', ally: 1, ai: false }]); });
    await P.waitForFunction(() => G && G.mapId === 'river', null, { timeout: 60000 });
    const loaded = await P.evaluate(async () => { const r = await SaveGame.load(); return r ? { map: G.mapId, me: G.me } : null; });
    const f2 = await finger(P);
    ok(saved && loaded && loaded.map === 'bluffs' && loaded.me === 1 && f2 === f1, `save and load: the saved battle loads as Copper Bluffs, side ${loaded && loaded.me}, same layout and ore (${f2 === f1})`);

    // Replay: a fresh battle on Copper Bluffs, recorded, finished, played back.
    await P.evaluate(() => { __ps.mapId = 'bluffs'; __ps.startGame(12, [{ faction: 'soviets', ally: 0, ai: true, diff: 'easy' }, { faction: 'rebels', ally: 1, ai: false }]); Replay.start('skirmish'); G.speed = 4; });   // (as ui.js startMission)
    await P.waitForFunction(() => G && G.mapId === 'bluffs' && G.t > 15 && Replay.recording, null, { timeout: 180000 }).catch(() => {});
    const f3 = await finger(P);
    const rec = await P.evaluate(async () => { await Replay.finish(); const k = Replay.kept; if (k && k.pending) await k.pending; return Replay.kept && Replay.kept.parts ? { n: Replay.kept.parts.length, map: Replay.kept.meta.map } : null; });
    ok(rec && rec.map === 'bluffs', `the recording's header names Copper Bluffs (${JSON.stringify(rec)})`);
    await P.evaluate(async () => { const k = Replay.kept; await Replay.openChunks(k.parts, { map: k.meta.map }); });
    await P.waitForFunction(() => Replay.playing && !Replay.busy && G && G.mapId, null, { timeout: 60000 }).catch(() => {});
    const f4 = await finger(P);
    console.log('    played ' + f4);
    const noOre = (s) => s.split('|').filter((_, i) => i !== 6).join('|');
    ok(f4.startsWith('bluffs|') && noOre(f4) === noOre(f3), 'the replay plays back on Copper Bluffs, the same layout');
    ok(!P.errs.length, `no page errors ${JSON.stringify(P.errs.slice(0, 3))}`);
    await close(P);
  }
  await b.close();
  console.log(fails ? 'FAIL' : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
