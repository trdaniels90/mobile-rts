// Battlefield aftermath and Smart Area Attack: a staged battle at the bridge on Copper Bluffs, in the browser (Playwright),
// measured the same way on any checkout, so a baseline commit and the candidate can be compared with identical settings.
//   node tools/sim/aftermath-perf.js <repo> <units> <seconds> [out.json] [shots-prefix] [query]
// <units>: the total on the field (half a side), kept topped up: every 6 s each side gets back what it lost, so the fight
// keeps grinding at the bridge (the prolonged case: repeated destruction in one place). Both sides attack-move through each
// other across the bridge. AI off, the whole map explored. 1366 x 768 at scale 1, the camera on the bridge at zoom 2.
// Records: frame gaps (requestAnimationFrame: average fps, p50, p95, p99, worst), the simulation step's cost (update wrapped),
// WebGL draw calls a frame, JS heap, casualties, and what the battle leaves: ground marks by kind (G.marks), live effects by
// kind (G.effects), aftermath items (G.aftermath, the candidate only). EMULATED: headless Chromium draws WebGL in software
// (SwiftShader), so absolute numbers are far below a real GPU; compare runs with each other only.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [root0, nArg = '100', secArg = '60', outFile, shots, query = ''] = process.argv.slice(2);
  const root = require('path').resolve(root0), N = +nArg, SEC = +secArg;
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.__dc = 0;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
      if (!C) continue;
      for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const o = C.prototype[f]; if (!o) continue;
        C.prototype[f] = function (...a) { window.__dc++; return o.apply(this, a); };
      }
    }
  });
  if (process.env.SCENE) await ctx.addInitScript((sc) => { window.__scene = sc; }, process.env.SCENE);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html' + (query ? '?' + query : ''));
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  // FACTIONS=rebels,soviets: who fights (default: the menu's pick, Allies v Soviets).
  await p.evaluate((fs) => { __ps.mapId = 'bluffs'; if (fs) { const [a, b] = fs.split(','); __ps.startGame(11, [{ faction: a, ally: 0, ai: false }, { faction: b, ally: 1, ai: true, diff: 'normal' }]); } else __ps.startGame(11); document.getElementById('menu').hidden = true; }, process.env.FACTIONS || '');
  await p.waitForTimeout(3000);
  const setup = await p.evaluate((N) => {
    for (const t of G.teams) { t.isAI = false; t.auto = false; }
    for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me];
    for (const e of G.entities) if (e.kind === 'bld') { e.hp = e.maxHp = 1e9; }
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    const br = G.bridges[0], mx = (br.a.x + br.b.x) / 2, my = (br.a.y + br.b.y) / 2;
    const ux = (br.b.x - br.a.x), uy = (br.b.y - br.a.y), L = Math.hypot(ux, uy), dx = ux / L, dy = uy / L;
    // SCENE=land: the two armies meet on open ground on the far bank instead (bodies and wrecks stay on land, not the bridge).
    const LAND = window.__scene === 'land', lx = br.b.x + dx * 330, ly = br.b.y + dy * 330;
    const side = (s) => LAND ? { x: lx + (s ? 1 : -1) * dy * 200, y: ly - (s ? 1 : -1) * dx * 200, to: { x: lx - (s ? 1 : -1) * dy * 260, y: ly + (s ? 1 : -1) * dx * 260 } } : s === 0 ? { x: br.a.x - dx * 160, y: br.a.y - dy * 160, to: { x: br.b.x + dx * 200, y: br.b.y + dy * 200 } }
      : { x: br.b.x + dx * 160, y: br.b.y + dy * 160, to: { x: br.a.x - dx * 200, y: br.a.y - dy * 200 } };
    const KINDS = { allies: ['mtank', 'rifle', 'rifle', 'rocket', 'ltank', 'rifle', 'grenadier', 'ranger', 'arty', 'rifle'],
      soviets: ['htank', 'rifle', 'rifle', 'rocket', 'htank', 'rifle', 'flamer', 'grenadier', 'v2rl', 'rifle'],
      rebels: ['skirm', 'militia', 'militia', 'rcrew', 'scrapjaw', 'militia', 'militia', 'mortar', 'militia', 'rcrew'] };
    const ok = (t) => UNIT_DEFS[t] ? t : 'rifle';
    let k = [0, 0];
    window.__spawn = (s, n) => {
      const team = G.teams[s], sp = side(s), list = KINDS[team.faction] || KINDS.allies, out = [];
      for (let i = 0; i < n; i++) {
        const j = k[s]++, col = j % 10, row = Math.floor(j / 10) % 8;
        const x = sp.x + (-dy) * (col - 4.5) * 14 - dx * row * 14 * (s ? -1 : 1), y = sp.y + dx * (col - 4.5) * 14 - dy * row * 14 * (s ? -1 : 1);
        const c = cellOfPos(x, y);
        const u = addUnit(ok(list[j % list.length]), team, passableAt(x, y) ? x : sp.x, passableAt(x, y) ? y : sp.y);
        out.push(u);
      }
      commandAttackMove(out, sp.to.x, sp.to.y);
      return out;
    };
    window.__want = N / 2;
    __spawn(0, N / 2); __spawn(1, N / 2);
    __ps.cam.z = 2; if (LAND) __ps.centerOn(lx, ly); else __ps.centerOn(mx, my);
    window.__kills = 0; window.__sim = [];
    const up = window.update;
    window.update = function (dt) { const t0 = performance.now(); const r = up(dt); window.__sim.push(performance.now() - t0); return r; };
    return { factions: G.teams.map((t) => t.faction), bridge: [Math.round(mx), Math.round(my)] };
  }, N);
  // Game time is run forward in the page between measurements (update called directly, as the frame loop does, so the
  // container's slow software drawing does not set the pace): <seconds> of battle, topped up every 6 s, measured for 2 s of
  // real frames every 15 s of battle; then everyone is taken off the field and 240 s pass, measured every 60 s (cleanup).
  const ff = (sec, fight) => p.evaluate(({ sec, fight }) => {
    const t1 = performance.now();
    for (let i = 0; i < sec * 30; i++) {
      update(1 / 30);
      if (fight && i % 180 === 0) for (const s of [0, 1]) { const have = unitsOf(s).filter((u) => u.alive).length; if (have < __want) __spawn(s, Math.min(60, __want - have)); }
    }
    return performance.now() - t1;
  }, { sec, fight });
  const frames = [], dcs = [], snaps = [];
  const measure = async (tag) => {
    const m = await p.evaluate(() => new Promise((res) => {
      const d = [], dc = []; let last = performance.now(), lastDc = window.__dc; const end = last + 2000;
      const f = (now) => { d.push(now - last); dc.push(window.__dc - lastDc); last = now; lastDc = window.__dc; if (now < end) requestAnimationFrame(f); else res({ d, dc }); };
      requestAnimationFrame(f);
    }));
    const snap = await p.evaluate(() => {
      const marks = {}; for (const mk of G.marks || []) marks[mk[1]] = (marks[mk[1]] || 0) + 1;
      const fx = {}; for (const e of G.effects) fx[e.type] = (fx[e.type] || 0) + 1;
      const am = {}; for (const a of G.aftermath || []) am[a.k] = (am[a.k] || 0) + 1;
      return { t: Math.round(G.t), units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, lost: G.teams.map((t) => t.stats.lost),
        marks, nMarks: (G.marks || []).length, fx, nFx: G.effects.length, am, nAm: (G.aftermath || []).length, nRetiring: (G.aftermath || []).filter((a) => a.retired).length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
    });
    const fr = m.d.slice(1), q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * f))].toFixed(1); };
    snap.tag = tag; snap.fps = +(1000 * fr.length / fr.reduce((x, y) => x + y, 0)).toFixed(1); snap.p95 = q(fr, 0.95); snap.dc = Math.round(m.dc.slice(1).reduce((x, y) => x + y, 0) / fr.length);
    if (tag !== 'quiet') { frames.push(...fr); dcs.push(...m.dc.slice(1)); }
    snaps.push(snap);
    if (shots) await p.screenshot({ path: `${shots}-${String(snap.t).padStart(4, '0')}.png` });
    return snap;
  };
  await measure('fight');
  let ffMs = 0;
  for (let t = 0; t < SEC; t += 15) { ffMs += await ff(15, true); await measure('fight'); }
  await p.evaluate(() => { for (const e of G.entities) if (e.kind === 'unit' && e.alive) { e.alive = false; } });
  for (let t = 0; t < 240; t += 60) { await ff(60, false); await measure('quiet'); }
  // the aftermath a while after: everyone stops; 0 s, then the field is left alone (the candidate's items fade)
  const sim = await p.evaluate(() => window.__sim.slice());
  const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * f))].toFixed(2); };
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const res = {
    units: N, seconds: SEC, query, setup,
    fps: +(1000 / avg(frames)).toFixed(1), p50: q(frames, 0.5), p95: q(frames, 0.95), p99: q(frames, 0.99), worst: +Math.max(...frames).toFixed(1),
    sim: { avg: +avg(sim).toFixed(2), p95: q(sim, 0.95), p99: q(sim, 0.99), worst: +Math.max(...sim).toFixed(1), steps: sim.length },
    drawCalls: { avg: Math.round(avg(dcs)), p95: q(dcs, 0.95) },
    peak: snaps.reduce((m, x) => (x.nMarks + x.nAm > m.nMarks + m.nAm ? x : m)), after: snaps[snaps.length - 1], errors: errs.slice(0, 5),
  };
  console.log(JSON.stringify(res));
  if (outFile) fs.writeFileSync(outFile, JSON.stringify({ res, snaps }, null, 1));
  await b.close();
})();
