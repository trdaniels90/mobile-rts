// Dynamic fog R2 in the browser (2026-12-21, private evidence): the game server in this process, two pages meet through it and
// start a battle (Allies against Soviets); page B is the observer, page A the side it scouts. Each scene is shot on both pages at
// the same moment, and B's page is filmed. Then the fades are timed on B's own drawing (__ps.fogCell, read-only).
//   node tools/sim/fog-r2-ui.js <repo> <out dir> [--dpr 2]      TEST_PORT (18491); run it inside netjail (ns) with no-public.js
// Scenes: 1 A's base in B's live sight; 2 B's scout leaves (mid-fade at 0.25 s, then remembered); 3 out of B's sight A loses a
// Power Plant, its yard is damaged and a tank comes (A sees all of it, B nothing of it); 4 B selects the remembered Power Plant
// (LAST SEEN) and orders its tanks onto it: they go to the spot and fire at nothing until they see it; 5 B looks again.
// Fades on B: unexplored to live, live to remembered, remembered to live, and a reversal mid-fade; each should take 0.5 s.
// Checks are printed ok / BAD and end PASS or FAIL; the shots and the film are the evidence.
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const E = require('./lib/release-env.js');
(async () => {
  const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
  const DPR = +((process.argv.find((a, i) => process.argv[i - 1] === '--dpr')) || 2);
  fs.mkdirSync(out, { recursive: true });
  const PORT = process.env.TEST_PORT || '18491';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const b = await chromium.launch(E.LAUNCH);
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  const refused = {};
  const open = async (tag, film) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR }, film ? { recordVideo: { dir: out, size: { width: 1280, height: 720 } } } : {}));
    refused[tag] = await E.isolate(ctx);
    const p = await E.openGame(ctx, 'file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:' + PORT), tag);
    await p.click('#onlineBtn');
    return p;
  };
  const A = await open('A', false), B = await open('B', true);
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.click('[data-on=start]');
  for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0, null, { timeout: 120000 });
  for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
  for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 60000 });
  for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy' && e.buildT >= 1), null, { timeout: 60000 }).catch(() => {});
  const sa = await A.evaluate(() => G.me), sb = await B.evaluate(() => G.me);
  const run = (s) => R().run(s), wait = (ms) => A.waitForTimeout(ms);
  const shot = async (n) => { await Promise.all([A.screenshot({ path: path.join(out, n + '-A.png') }), B.screenshot({ path: path.join(out, n + '-B.png') })]); console.log('shot', n); };
  // The scene, made on the server: A gets a Power Plant and a Refinery beside its yard (built); B a scout (tough) and three tanks home.
  const sc = run(`(() => { const cyA = G.entities.find((e) => e.alive && e.team === ${sa} && e.type === 'cy'), cyB = G.entities.find((e) => e.alive && e.team === ${sb} && e.type === 'cy');
    const spot = (type, d) => { for (let r = d; r < 20; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[${sa}], type, cyA.cx + i, cyA.cy + j, 1)) return [cyA.cx + i, cyA.cy + j]; };
    const put = (type, d) => { const p = spot(type, d); const x = addBuilding(type, G.teams[${sa}], p[0], p[1]); x.buildT = 1; return x; };
    const pw = put('power', 4), rf = put('refinery', 6);
    const mk = (type, side, x, y) => { const c = nearestFreeCell(cellOfPos(x, y), 10), p = cellCenter(c), u = addUnit(type, G.teams[side], p.x, p.y); u.hp = u.maxHp = 1e6; setGuard(u, u.x, u.y); return u; };
    const home = { x: cyB.x + 120, y: cyB.y + 120 };
    const scout = mk('ltank', ${sb}, home.x, home.y), tanks = [0, 1, 2].map((i) => mk('mtank', ${sb}, home.x + 40 + i * 30, home.y + 40));
    for (const u of tanks.concat(scout)) u.cstance = 'holdfire';
    const look = { x: (cyA.x + pw.x + rf.x) / 3, y: (cyA.y + pw.y + rf.y) / 3 + 20 };
    return { look, cyA: cyA.id, cyB: cyB.id, pw: pw.id, rf: rf.id, scout: scout.id, tanks: tanks.map((u) => u.id), home, A: { x: cyA.x, y: cyA.y }, pwAt: { x: pw.x, y: pw.y } }; })()`);
  const put = (id, x, y) => run(`(() => { const u = G.byId.get(${id}); const c = nearestFreeCell(cellOfPos(${x}, ${y}), 10), p = cellCenter(c); u.x = p.x; u.y = p.y; u.dest = null; u.path = null; setGuard(u, u.x, u.y); })()`);
  const view = async (x, y) => { for (const P of [A, B]) await P.evaluate(([x, y]) => __ps.centerOn(x, y), [x, y]); };
  const cell = (x, y) => run(`cellOfPos(${x}, ${y})`);
  await view(sc.A.x, sc.A.y + 40);
  // Fade sampler on B's page: one cell's drawn darkness at every frame for ms milliseconds.
  const sample = (c, ms) => B.evaluate(([c, ms]) => new Promise((res) => { const L = [], t0 = performance.now(); const f = () => { const t = performance.now() - t0; L.push([Math.round(t), Math.round(__ps.fogCell(c))]); if (t < ms) requestAnimationFrame(f); else res(L); }; requestAnimationFrame(f); }), [c, ms]);
  // How long a change took: from the last frame at the old level to the first frame at the new one (both within a frame).
  const took = (L, from, to) => { let a = -1, z = -1; for (let i = 0; i < L.length; i++) { if (a < 0 && Math.abs(L[i][1] - from) > 2) a = i ? L[i - 1][0] : L[i][0]; if (a >= 0 && Math.abs(L[i][1] - to) <= 1) { z = L[i][0]; break; } } return a < 0 || z < 0 ? null : (z - a) / 1000; };
  const fades = {};
  // 0 Unexplored to live: the scout drives into ground B has never seen (A's base), sampled at the Power Plant's cell.
  const cPw = cell(sc.pwAt.x, sc.pwAt.y);
  const s0 = sample(cPw, 4000); await wait(150);
  put(sc.scout, sc.look.x, sc.look.y);
  fades.unexploredToLive = await s0;
  await wait(1500);
  // 1 In sight.
  const inS1 = run(`(() => { const L = liveSight(${sb}); return [${sc.pw}, ${sc.rf}, ${sc.cyA}].map((id) => bldLive(L, G.byId.get(id))); })()`);
  console.log('server: in B\'s live sight (pw, rf, yard)', JSON.stringify(inS1), JSON.stringify(run(`[${sc.pw}, ${sc.rf}, ${sc.cyA}, ${sc.scout}].map((id) => { const e = G.byId.get(id); return [e.type, Math.round(e.x), Math.round(e.y), e.cx, e.cy, e.def.sight]; })`)));
  const inB1 = await B.evaluate((s) => ({ pw: !!G.byId.get(s.pw), cy: !!G.byId.get(s.cyA), foes: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team !== G.me).length }), sc);
  check(inB1.pw && inB1.cy, `1 in sight: B's copy has A's yard and Power Plant (${JSON.stringify(inB1)})`);
  await shot('1-in-sight');
  // 2 The scout leaves: mid-fade, then remembered.
  const s1 = sample(cPw, 1500); await wait(100);
  put(sc.scout, sc.home.x, sc.home.y); await wait(250);
  await B.screenshot({ path: path.join(out, '2a-leaving-mid-fade-B.png') });
  fades.liveToRemembered = await s1;
  await wait(1200); await shot('2-remembered');
  const marksNear = (P) => P.evaluate((s) => (G.marks || []).filter((m) => m && m[2] && Math.hypot(m[2][0] - s.pwAt.x, m[2][1] - s.pwAt.y) < CELL * 4).length, sc);
  const mkPre = await marksNear(B);
  // 3 Out of B's sight: A's Power Plant destroyed, its yard damaged, a tank of A's by its base.
  run(`(() => { kill(G.byId.get(${sc.pw}), null); const cy = G.byId.get(${sc.cyA}); cy.hp = Math.round(cy.maxHp * 0.35); const c = nearestFreeCell(cellOfPos(${sc.A.x + 100}, ${sc.A.y + 60}), 10), p = cellCenter(c); globalThis.__aTank = addUnit('mtank', G.teams[${sa}], p.x, p.y).id; })()`);
  await wait(1800);
  const inB3 = await B.evaluate((s) => { const r = G.byId.get(s.pw), cy = G.byId.get(s.cyA); return { pw: !!r && r.alive, ghost: !!(r && r.ghost), cyHp: cy ? Math.round(cy.hp / cy.maxHp * 100) : null, foes: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team !== G.me).length }; }, sc);
  const inA3 = await A.evaluate((s) => ({ pw: !!(G.byId.get(s.pw) && G.byId.get(s.pw).alive), cyHp: Math.round(G.byId.get(s.cyA).hp / G.byId.get(s.cyA).maxHp * 100) }), sc);
  check(inB3.pw && inB3.cyHp === 100 && inB3.foes === 0 && !inA3.pw && inA3.cyHp === 35, `3 changed out of B's sight: B still has the Power Plant standing and the yard as last seen (${JSON.stringify(inB3)}); A has it gone and the yard at 35% (${JSON.stringify(inA3)})`);
  await shot('3-changed-out-of-sight');
  // 3b B's connection drops and it rejoins (a real reconnect through the server, then a full resync): still nothing of it.
  const mk0 = await marksNear(B), rs0 = await B.evaluate(() => Net.test.resyncs);
  await B.evaluate(() => Net.test.drop());
  await B.waitForFunction((n) => Net.test.resyncs > n && !Net.waiting, rs0, { timeout: 60000 }).catch(() => {});
  await wait(1500);
  const inB3b = await B.evaluate((s) => { const r = G.byId.get(s.pw), cy = G.byId.get(s.cyA); return { resyncs: Net.test.resyncs, pw: !!r && r.alive, cyHp: cy ? Math.round(cy.hp / cy.maxHp * 100) : null, foes: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team !== G.me).length }; }, sc);
  const mk1 = await marksNear(B);
  const seatWait = (() => { const r = R(); const seat = (r.seats || []).find((s) => s && s.side === sb) || null; const P = seat && seat.peer; return P && P.markWait ? P.markWait.length : -1; })();
  check(inB3b.resyncs > rs0 && inB3b.pw && inB3b.cyHp === 100 && inB3b.foes === 0 && mk0 === mkPre && mk1 === mkPre && seatWait > 0, `3b B drops and rejoins (resyncs ${rs0} → ${inB3b.resyncs}): its copy still has the Power Plant standing, the yard as last seen and no tank (${JSON.stringify(inB3b)}); no marks of the Power Plant's end on it (near it: ${mkPre} before, ${mk0} after, ${mk1} after the rejoin; ${seatWait} waiting for it on the server, kept across the reconnect)`);
  // 4 B selects the remembered Power Plant and orders its tanks onto it.
  await B.evaluate((s) => { const r = G.byId.get(s.pw); __ps.centerOn(r.x, r.y); }, sc); await wait(400);
  const at = await B.evaluate((s) => { const r = G.byId.get(s.pw), p = __ps.w2s(r.x, r.y), f = document.getElementById('game').getBoundingClientRect(); return { x: p.x + f.left, y: p.y + f.top }; }, sc);
  await B.mouse.click(at.x, at.y); await wait(500);
  const sel = { at, sel: await B.evaluate(() => (G.selection || []).map((e) => e.type + ' ' + e.id)) }; await B.screenshot({ path: path.join(out, '4a-remembered-selected-B.png') });
  const nameEl = () => B.evaluate(() => { const c = document.querySelector('#cmdSheet .cs-sub, .cs-sub'), n = document.getElementById('selName'); return [(c ? c.textContent : '') + ' | ' + (n ? n.textContent : ''), (G.selection || []).map((e) => e.type)]; });
  const selTxt = (await nameEl())[0];
  check(/LAST SEEN/.test(selTxt), `4 B selects the remembered Power Plant: its name line reads LAST SEEN (${JSON.stringify(selTxt)}; ${JSON.stringify(sel)})`);
  const shots0 = run(`(() => { globalThis.__shots = 0; if (!globalThis.__fw) { globalThis.__fw = fireWeapon; fireWeapon = function (src, w, tg) { if (src && src.team === ${sb} && tg && (tg.ghost || tg.id === ${sc.pw})) __shots++; return __fw.apply(this, arguments); }; } return 0; })()`);
  await B.evaluate((s) => { commandAttack(s.tanks.map((id) => G.byId.get(id)), G.byId.get(s.pw)); for (const id of s.tanks) G.byId.get(id).cstance = undefined; }, sc);
  run(`(${JSON.stringify(sc.tanks)}).forEach((id) => { const u = G.byId.get(id); delete u.cstance; })`);
  await wait(800);
  const o4 = run(`(${JSON.stringify(sc.tanks)}).map((id) => { const u = G.byId.get(id); return [u.order.type, u.order.target ? (u.order.target.ghost ? 'remembered' : 'real') : null]; })`);
  check(o4.every((o) => o[0] === 'attack' && o[1] === 'remembered'), `4 the server takes B's order on the remembered structure: ${JSON.stringify(o4)}`);
  await view(sc.home.x + 200, sc.home.y); await wait(4000); await B.screenshot({ path: path.join(out, '4b-tanks-on-their-way-B.png') });
  let o5 = null;
  for (let i = 0; i < 90; i++) { await wait(1000); o5 = run(`(${JSON.stringify(sc.tanks)}).map((id) => { const u = G.byId.get(id); return [u.order.type, Math.round(Math.hypot(u.x - ${sc.pwAt.x}, u.y - ${sc.pwAt.y}) / CELL)]; })`); if (o5.every((o) => o[0] !== 'attack')) break; }
  const shotsN = run('__shots');
  check(o5.every((o) => o[0] !== 'attack') && shotsN === 0, `4 they reach it, find it gone and the order ends, without one shot at it or its memory (${JSON.stringify(o5)}, ${shotsN} shots)`);
  // 4c B selects A's yard, standing but out of its sight: LAST SEEN on its name; it must go once the yard is in sight again (5).
  for (const id of sc.tanks) put(id, sc.home.x, sc.home.y); await wait(1500);   // (the tanks that went to the Power Plant's spot see the yard: home first)
  const yardLive4c = run(`bldLive(liveSight(${sb}), G.byId.get(${sc.cyA}))`);
  await B.evaluate((s) => { const r = G.byId.get(s.cyA); __ps.centerOn(r.x, r.y); }, sc); await wait(400);
  const atY = await B.evaluate((s) => { const r = G.byId.get(s.cyA), p = __ps.w2s(r.x, r.y), f = document.getElementById('game').getBoundingClientRect(); return { x: p.x + f.left, y: p.y + f.top }; }, sc);
  await B.mouse.click(atY.x, atY.y); await wait(500);
  const yardTxt0 = await nameEl();
  check(!yardLive4c && /LAST SEEN/.test(yardTxt0[0]) && yardTxt0[1].includes('cy'), `4c B selects A's yard out of its sight (in sight: ${yardLive4c}): its name line reads LAST SEEN (${JSON.stringify(yardTxt0)})`);
  // 5 B looks again (its scout back by the base): the Power Plant forgotten, the yard as it is.
  put(sc.scout, sc.look.x, sc.look.y); await view(sc.A.x, sc.A.y + 40); await wait(1800);
  const yardTxt1 = await nameEl();
  check(yardTxt1[1].includes('cy') && !/LAST SEEN/.test(yardTxt1[0]) && /\w/.test(yardTxt1[0]), `5 the yard, still selected, in B's sight again: LAST SEEN gone from its name line (${JSON.stringify(yardTxt1)})`);
  const inB5 = await B.evaluate((s) => { const r = G.byId.get(s.pw), cy = G.byId.get(s.cyA); return { pw: !!(r && r.alive), cyHp: cy ? Math.round(cy.hp / cy.maxHp * 100) : null }; }, sc);
  check(!inB5.pw && inB5.cyHp !== null && inB5.cyHp < 50, `5 B looks again: the Power Plant gone from its copy, the yard as it is (${JSON.stringify(inB5)})`);
  const mk5 = await marksNear(B);
  check(mk5 > mk1, `5 once B looks, the marks of the Power Plant's end made out of its sight reach it (near it: ${mk1} → ${mk5})`);
  await shot('5-looked-again');
  // Fades: remembered to live, and a reversal (leaving, then back 0.2 s later).
  const cRf = await B.evaluate((s) => { const r = G.byId.get(s.rf); return r ? cellOfPos(r.x, r.y) : -1; }, sc);
  for (const id of sc.tanks) put(id, sc.home.x, sc.home.y);
  put(sc.scout, sc.home.x, sc.home.y); await wait(1500);
  const s2 = sample(cRf, 1500); await wait(100); put(sc.scout, sc.look.x, sc.look.y); fades.rememberedToLive = await s2; await wait(800);
  // Reversal: the scout leaves and is sent back the moment the guest's own drawing begins to darken the cell. The guest learns of
  // each move a round trip later (the server's tick and snapshot: about 0.4 s here), so the return can arrive after the fade is
  // done; such a try shows no reversal and another is made (up to 4), each reported.
  const dimV = await B.evaluate(() => Math.round(255 * FOG_DIM)), tries = [];
  for (let k = 0; k < 4; k++) {
    const s3 = sample(cRf, 2200); await wait(100); put(sc.scout, sc.home.x, sc.home.y);
    for (let i = 0; i < 60; i++) { const v = await B.evaluate((c) => __ps.fogCell(c), cRf); if (v > 0) break; await wait(25); }
    put(sc.scout, sc.look.x, sc.look.y); const L = await s3; tries.push(L); fades.reversal = L;
    if (Math.max(...L.map((v) => v[1])) < dimV) break;
    await wait(800);
  }
  fades.reversalTries = tries.map((L) => Math.max(...L.map((v) => v[1])));
  const dim = await B.evaluate(() => Math.round(255 * FOG_DIM));
  const T = { unexploredToLive: took(fades.unexploredToLive, 255, 0), liveToRemembered: took(fades.liveToRemembered, 0, dim), rememberedToLive: took(fades.rememberedToLive, dim, 0) };
  const rv = fades.reversal, peak = Math.max(...rv.map((v) => v[1])), back = rv.length && rv[rv.length - 1][1];
  const fps = (L) => (L.length / (L[L.length - 1][0] / 1000)).toFixed(0);
  console.log('fade times (s)', JSON.stringify(T), 'frames/s on B', fps(fades.liveToRemembered));
  // (measured from the last frame drawn at the old level to the first at the new: the true time T reads between T and T + 2 frames.
  // So 0.5 s reads 0.5 to 0.5 + 2 frames, and a 0.2 s fade (R1's for the dim level) could not read 0.45 or more.)
  const frameS = (L) => (L[L.length - 1][0] - L[0][0]) / 1000 / Math.max(1, L.length - 1);
  const inBand = (k) => T[k] !== null && T[k] >= 0.45 && T[k] <= 0.5 + 2 * frameS(fades[k]) + 0.05;
  check(Object.keys(T).every(inBand), `fades on the guest each take 0.5 s to within the frames drawn (${Object.entries(T).map(([k, v]) => `${k} ${v} (band 0.45-${(0.55 + 2 * frameS(fades[k])).toFixed(2)})`).join(', ')}; a frame is about ${Math.round(frameS(fades.liveToRemembered) * 1000)} ms here)`);
  const steps = rv.slice(1).map((v, i) => [Math.abs(v[1] - rv[i][1]), (v[0] - rv[i][0]) / 1000]), jump = steps.find(([d, t]) => d > dim * (t / 0.5) * 1.6 + 2);
  check(peak > 5 && peak < dim && back === 0 && !jump, `a reversal mid-fade turns from where it is drawn (rose to ${peak} of ${dim}, then back to ${back}; no step faster than the fade's own rate allows for its frame: ${jump ? 'a jump of ' + jump[0] + ' in ' + Math.round(jump[1] * 1000) + ' ms' : 'none'}; tries' peaks ${JSON.stringify(fades.reversalTries)})`);
  fs.writeFileSync(path.join(out, 'fades.json'), JSON.stringify({ dim, times: T, samples: fades }, null, 1));
  const errs = A.errs.concat(B.errs), srvErr = (R().errors || []).length;
  check(!errs.length && !srvErr, `no page errors (${JSON.stringify(errs.slice(0, 3))}) and none on the server (${srvErr})`);
  const offOk = (L) => L.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
  check(offOk(refused.A) && offOk(refused.B), `nothing left this machine: the only requests off it were the web fonts, refused (${refused.A.length + refused.B.length})`);
  const vid = await B.video().path(); await B.context().close(); await A.context().close(); await b.close();
  fs.renameSync(vid, path.join(out, 'guest-B.webm'));
  console.log(bad ? `FAIL (${bad})` : 'PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
