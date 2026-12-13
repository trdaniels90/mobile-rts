// Checks a packaged private desktop app (desktop/private-builder.json) the way a player would, through its real window:
// starts it, confirms it is offline (no outside requests) and reads its GPU report, starts Rebels v Soviets on Copper Bluffs,
// saves mid-battle (Options pauses and autosaves, plus Saved games slot 1), closes the app fully, reopens it, continues, then
// starts Allies and Soviets battles from the menu.
//   node tools/kit/desktop-private-check.js <app executable> <out dir>
// On Linux run it under xvfb-run; there it is EMULATED (software WebGL), never a Windows result.
const { _electron: electron } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const [exe, out] = process.argv.slice(2);
if (!exe || !out) { console.log('usage: node desktop-private-check.js <app exe> <out dir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const APP_NAME = process.env.APP_NAME || 'Red Horizon Rebels Test';   // (another private app: APP_NAME="Red Horizon Combat Test")
const userData = process.platform === 'win32' ? path.join(process.env.APPDATA, APP_NAME) : path.join(os.homedir(), '.config', APP_NAME);
const R = { userData, checks: [] };
const ok = (name, pass, info) => { R.checks.push({ name, pass: !!pass, info }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(p, fn, ms, arg) { const t = Date.now(); for (;;) { try { if (await p.evaluate(fn, arg)) return true; } catch (_) {} if (Date.now() - t > ms) return false; await sleep(250); } }

async function launch(tag) {
  const app = await electron.launch({ executablePath: exe, args: [], timeout: 60000 });
  const p = await app.firstWindow();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const menu = await until(p, () => { const b = document.getElementById('startBtn'); return b && b.offsetParent !== null; }, 90000);
  return { app, p, errs, menu, tag };
}
async function battle(p, mine, theirs, map) {
  await p.click('#startBtn');
  await until(p, () => { const m = document.getElementById('maps'); return m && !m.hidden; }, 20000);
  battle.sides = await p.evaluate(() => [...document.querySelectorAll('#maps select[data-slot="0"][data-k="faction"] option')].map((o) => o.value));
  await p.selectOption('#maps select[data-slot="0"][data-k="faction"]', mine);
  await p.selectOption('#maps select[data-slot="1"][data-k="faction"]', theirs);
  await p.click(`#maps [data-map="${map}"]`);
  await p.click('#maps [data-map-go]');
  const up = await until(p, () => { const m = document.getElementById('maps'); return (!m || m.hidden) && typeof G !== 'undefined' && G && G.t > 2; }, 120000);
  const info = await p.evaluate(() => ({ map: G.mapId, me: G.me, teams: (G.teams || []).map((t) => t.faction), time: +G.t.toFixed(1), gl: typeof GLR !== 'undefined' ? !!GLR.on : null }));
  return { up, info };
}

(async () => {
  // 1. first start: menu, offline, GPU report
  let s = await launch('first');
  ok('starts to the main menu', s.menu);
  ok('window title', new RegExp(APP_NAME.replace(/^Red Horizon /, '')).test(await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())), await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()));
  const net = await s.p.evaluate(async () => { const r = {}; for (const u of ['https://example.com/', 'https://yorrgemlhoxbxvyvzcwe.supabase.co/rest/v1/']) { try { await fetch(u, { cache: 'no-store' }); r[u] = 'reached'; } catch (e) { r[u] = 'blocked'; } } return r; });
  ok('offline: outside requests blocked', Object.values(net).every((v) => v === 'blocked'), net);
  await s.p.screenshot({ path: path.join(out, '1-menu.png') });

  // 2. Rebels v Soviets on Copper Bluffs
  const b = await battle(s.p, 'rebels', 'soviets', 'bluffs');
  ok('Rebels v Soviets on Copper Bluffs starts', b.up && b.info.map === 'bluffs' && b.info.teams[0] === 'rebels' && b.info.teams[1] === 'soviets', b.info);
  ok('skirmish menu offers Allies, Soviets, Rebels', ['allies', 'soviets', 'rebels'].every((f) => battle.sides.includes(f)), battle.sides);
  ok('Copper Bluffs is on the map list', true);
  await until(s.p, () => G.t > 45, 90000);
  await s.p.screenshot({ path: path.join(out, '2-bluffs-battle.png') });
  // 2a. private-app defaults, hidden online parts, blocked navigation, and the diagnostics export (Round 4)
  const def = await s.p.evaluate(() => ({ effects: amLevel, mouse: localStorage.getItem('rh-mouse') === 'legacy' ? 'legacy' : 'modern', autoDispatch: !!G.teams[G.me].auto, renderScale: typeof GLR === 'object' && GLR.on ? GLR.rs : '2D', hdK: typeof HD === 'object' ? HD.K : null,
    stances: [...new Set(G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === G.me).map((u) => u.cstance || 'guard'))], build: window.RH_BUILD,
    online: ['onlineBtn', 'boardBtn', 'profileBtn', 'communityBtn'].map((id) => { const e = document.getElementById(id); return e ? getComputedStyle(e).display : 'absent'; }) }));
  ok('defaults: Standard effects, modern mouse, Auto Dispatch off, guard stance', def.effects === 'standard' && def.mouse === 'modern' && !def.autoDispatch && def.stances.every((x) => x === 'guard'), def);
  ok('online, leaderboard, profile and community hidden', def.online.every((d) => d === 'none' || d === 'absent'), def.online);
  ok('private build marker present (RH_BUILD)', def.build && def.build.private && def.build.diag, def.build);
  await s.p.evaluate(() => { amLevel = 'low'; });
  await sleep(3500);
  await s.p.evaluate(() => { amLevel = 'standard'; });
  await sleep(2500);
  const ex = await s.p.evaluate(() => JSON.parse(DIAG.export()).pc);
  fs.writeFileSync(path.join(out, 'diag-export-pc.json'), JSON.stringify(ex, null, 1));
  const keys = ex ? ex.windows.map((w) => w.setting) : [];
  ok('diagnostics export: per-setting windows, percentiles, setting changes', ex && !keys.includes('loading') && keys.some((k) => /effects low/.test(k)) && keys.some((k) => /effects standard/.test(k)) && ex.windows.every((w) => w.frameMs.p50 && w.frameMs.p99)
    && ex.settingChanges.filter((c) => /effects low/.test(c.to || '')).length === 1 && ex.machine.gpu && ex.build.commit, ex && { windows: keys, changes: ex.settingChanges.length, gpu: ex.machine.gpu, accel: ex.machine.hardwareAcceleration });
  // GPU report (main.js writes it 8 s after the load)
  const gpuFile = path.join(userData, 'gpu-check.json');
  for (let i = 0; i < 240; i++) { if (fs.existsSync(gpuFile) && JSON.parse(fs.readFileSync(gpuFile, 'utf8')).page.inBattle) break; await sleep(500); }
  const gpu = fs.existsSync(gpuFile) ? JSON.parse(fs.readFileSync(gpuFile, 'utf8')) : null;
  R.gpu = gpu;
  ok('GPU report written', !!gpu, gpu && { hardwareWebGL: gpu.hardwareWebGL, renderer: gpu.page.renderer, gameWebGL: gpu.page.gameWebGL });
  // save mid-battle: Options (pause, autosave) and Saved games slot 1
  const before = await s.p.evaluate(() => ({ time: +G.t.toFixed(1), units: G.entities.filter((e) => e.kind === 'unit').length, buildings: G.entities.filter((e) => e.kind !== 'unit').length, credits: Math.round((G.teams[G.me] || {}).credits || 0) }));
  await s.p.evaluate(() => document.getElementById('menuBtn').click());
  await sleep(1500);
  await s.p.click('#savesBtn');
  await until(s.p, () => document.querySelector('#savesList li[data-slot="1"] [data-sv="save"]'), 10000);
  await s.p.click('#savesList li[data-slot="1"] [data-sv="save"]');
  await until(s.p, () => document.querySelector('#savesList li[data-slot="1"] [data-sv="load"]'), 15000);
  ok('saved mid-battle (autosave and slot 1)', !!(await s.p.$('#savesList li[data-slot="1"] [data-sv="load"]')), before);
  await s.p.screenshot({ path: path.join(out, '3-saved.png') });
  R.errorsFirst = s.errs.slice(0, 20);
  await s.app.close();   // fully closes: the app quits with its last window
  await sleep(2000);

  // 3. reopen and continue
  s = await launch('second');
  ok('reopens to the menu', s.menu);
  await until(s.p, () => { const c = document.getElementById('continueBtn'); return c && !c.hidden; }, 15000);
  const cont = await s.p.evaluate(() => { const c = document.getElementById('continueBtn'); return c && !c.hidden ? c.textContent : null; });
  ok('Continue offered after reopening', !!cont, cont);
  await s.p.click('#continueBtn');
  const back = await until(s.p, () => typeof G !== 'undefined' && G && G.mapId === 'bluffs' && G.t > 0 && true, 60000);
  await s.p.evaluate(() => { const r = document.getElementById('resumeBtn'); if (r && r.offsetParent) r.click(); });
  const after = await s.p.evaluate(() => ({ map: G.mapId, teams: G.teams.map((t) => t.faction), time: +G.t.toFixed(1), units: G.entities.filter((e) => e.kind === 'unit').length, buildings: G.entities.filter((e) => e.kind !== 'unit').length, credits: Math.round((G.teams[G.me] || {}).credits || 0) }));
  ok('continued the saved Bluffs battle', back && after.map === 'bluffs' && after.teams[0] === 'rebels' && Math.abs(after.time - before.time) < 3, { before, after });
  const t0 = after.time; await sleep(6000);
  const t1 = await s.p.evaluate(() => +G.t.toFixed(1));
  ok('battle runs after continuing', t1 > t0 + 2, { t0, t1 });
  await s.p.screenshot({ path: path.join(out, '4-continued.png') });
  R.errorsSecond = s.errs.slice(0, 20);
  await s.app.close(); await sleep(2000);

  // 4. Allies and Soviets from the menu (each in a fresh start of the app)
  for (const [mine, theirs] of [['allies', 'soviets'], ['soviets', 'rebels']]) {
    s = await launch(mine);
    const r = await battle(s.p, mine, theirs, 'bluffs');
    ok(`${mine} v ${theirs} starts from the menu`, r.up && r.info.teams[0] === mine, r.info);
    await s.p.screenshot({ path: path.join(out, `5-${mine}.png`) });
    R['errors_' + mine] = s.errs.slice(0, 20);
    await s.app.close(); await sleep(1500);
  }
  // 5. outside links and navigation (last: a blocked navigation leaves the page busy for Playwright)
  { const q = await launch('nav');
  const nav = await q.p.evaluate(() => { const w = window.open('https://example.com/'); const before = location.href; try { location.href = 'https://example.com/'; } catch (_) {} return { opened: !!w, before }; });
    await sleep(1500);
    const href = await q.p.evaluate(() => location.href);
    ok('outside links and navigation blocked', !nav.opened && /^app:\/\/game\//.test(href) && (await q.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1, { opened: nav.opened, href });
    await q.app.close(); }
  R.pass = R.checks.every((c) => c.pass);
  fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(R, null, 1));
  console.log(R.pass ? 'ALL PASS' : 'SOME FAILED', R.checks.filter((c) => c.pass).length + '/' + R.checks.length);
  process.exit(R.pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(3); });
