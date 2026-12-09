// Round 11: the Rebels lost the Pillbox. A battle saved or recorded before that can still hold a Rebel Pillbox, and an older
// Rocket Emplacement with no crew. In the page (PC size): the Rebels' build menu has no Pillbox; a Rebel Pillbox put down as an old
// save would hold it draws and still fires; after save and continue (freeze/adopt) it is still there; an uncrewed emplacement
// from before round 11 gets its three Rocket Crews on the first step; and the battle's replay plays back with the Pillbox in it.
// node tools/sim/rebel-pillbox-old.js <repo> [outdir for screenshots]
const { chromium } = require('playwright');
const [root, out] = process.argv.slice(2);
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.route(/fonts|supabase|fly\.dev|fly\.io/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(1200);
  await p.click('#startBtn'); await p.waitForTimeout(600);
  await p.selectOption('#maps select[data-slot="0"][data-k="faction"]', 'rebels');
  await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 2 && document.getElementById('maps').hidden, null, { timeout: 90000 });
  const r1 = await p.evaluate(() => {
    G.teams.forEach((t) => { t.isAI = false; t.auto = false; }); for (const f of G.fog) f.fill(1); G.shroudDirty = true;
    const me = G.teams[G.me], cy = buildingsOf(G.me).find((x) => x.type === 'cy');
    me.credits = 10000;
    addBuilding('barracks', me, cy.cx + 4, cy.cy).buildT = 1;
    const menu = Object.keys(BUILD_DEFS).filter((k) => available(me, k));
    const put = (type) => { for (let r = 2; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (canPlace(me, type, cy.cx + dx, cy.cy + dy, 0)) { const q = addBuilding(type, me, cy.cx + dx, cy.cy + dy); q.buildT = 1; return q; } };
    window.__pb = put('pillbox'); window.__re = put('remp');
    UIBridge.lookAt(__pb.x, __pb.y);
    return { menu, pillboxOffered: menu.includes('pillbox'), rempOffered: menu.includes('remp'), pb: [__pb.faction, __pb.team, __pb.def.camo] };
  });
  ok(!r1.pillboxOffered && r1.rempOffered, `Rebel build menu: no Pillbox, Rocket Emplacement offered (${r1.menu.join(', ')})`);
  const tab = await p.evaluate(() => [...document.querySelectorAll('#sidebar .tab, #sidebar button')].map((x) => x.textContent.trim()).filter(Boolean).join('|'));
  ok(!/pillbox/i.test(tab), 'no Pillbox in the sidebar');
  await p.waitForTimeout(1500);
  if (out) await p.screenshot({ path: out + '/old-rebel-pillbox-live.png' });
  const r2 = await p.evaluate(async () => {
    const pb = __pb, re = __re;
    for (const u of G.entities.filter((u) => u.inHouse === re)) { u.alive = false; u.inHouse = null; }   // as before round 11: no crew
    re.manned = false; G.entities = G.entities.filter((e) => e.alive);
    const crew0 = G.entities.filter((u) => u.alive && u.inHouse === re).length;
    for (let i = 0; i < 30; i++) update(1 / 30);
    const crew1 = G.entities.filter((u) => u.alive && u.inHouse === re).length;
    const foe = G.teams.find((t) => t.id !== G.me), a = addUnit('rifle', foe, pb.x + 60, pb.y + 10);
    a.def = Object.assign({}, a.def, { weapon: null, speed: 0 }); setGuard(a, a.x, a.y);
    for (let i = 0; i < 20 * 30 && a.alive; i++) update(1 / 30);
    const fired = !a.alive;
    const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP);
    const pb2 = G.entities.find((e) => e.alive && e.type === 'pillbox' && e.team === G.me), re2 = G.entities.find((e) => e.alive && e.type === 'remp' && e.team === G.me);
    window.__pb = pb2;
    Replay.start('skirmish');   // (as Continue does, ui.js: the rest of the battle is recorded)
    for (let i = 0; i < 60; i++) update(1 / 30);
    return { crew0, crew1, fired, afterLoad: !!pb2 && pb2.faction === 'rebels', crewAfterLoad: re2 ? G.entities.filter((u) => u.alive && u.inHouse === re2).length : -1 };
  });
  ok(r2.crew0 === 0 && r2.crew1 === 3, `an uncrewed Rocket Emplacement from an older save is manned on the first steps (${r2.crew0} then ${r2.crew1})`);
  ok(r2.fired, 'the old Rebel Pillbox still fires (Rifleman down)');
  ok(r2.afterLoad && r2.crewAfterLoad === 3, 'save and continue: the Rebel Pillbox and the crewed emplacement are still there');
  await p.evaluate(() => UIBridge.lookAt(__pb.x, __pb.y)); await p.waitForTimeout(1200);
  if (out) await p.screenshot({ path: out + '/old-rebel-pillbox-after-load.png' });
  // The replay of this battle.
  const rec = await p.evaluate(async () => { await Replay.finish(); const k = Replay.kept; if (k && k.pending) await k.pending; return Replay.kept && Replay.kept.parts ? Replay.kept.parts.length : 0; });
  if (rec) {
    await p.evaluate(async () => { const k = Replay.kept; await Replay.openChunks(k.parts, { map: k.meta.map }); });
    await p.waitForFunction(() => Replay.playing && !Replay.busy && G && G.entities && G.entities.length, null, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const r3 = await p.evaluate(() => { const pb = G.entities.find((e) => e.alive && e.type === 'pillbox'); if (pb) UIBridge.lookAt(pb.x, pb.y); return pb ? pb.faction : null; });
    await p.waitForTimeout(1200);
    if (out) await p.screenshot({ path: out + '/old-rebel-pillbox-replay.png' });
    ok(r3 === 'rebels', `the replay plays back with the Rebel Pillbox in it (${r3})`);
  } else ok(false, 'a replay was recorded');
  ok(!errs.length, `no page errors ${JSON.stringify(errs.slice(0, 3))}`);
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
