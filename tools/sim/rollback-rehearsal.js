// Rollback rehearsal (Phase 2.11): the previous public release's code under a version HIGHER than the candidate's, every artifact built
// from that one tree, all on 127.0.0.1 (lib/release-env.js), nothing published. --rollback is a scratch copy of the previous release
// (git worktree add <dir> release-2026.12.18) with a new first RELEASES entry (e.g. 2026.12.20.1, "Rollback to 2026.12.18"); --cand
// the candidate under its release version (2026.12.20). Sections (--only a,b,...):
//   builds    from the rollback tree: the web copy (served), the owner build (single file), the diagnostics build (--diag), the desktop
//             copy (desktop/scripts/prep.js) and the game server: each started and asked its version; all must be the rollback version,
//             the desktop app version above the candidate's; the built files kept in --out with their SHA-256
//   online    rollback client + rollback server: a battle; candidate client + rollback server and rollback client + candidate server:
//             refused ("different version"), the phone-to-phone form offered
//   update    a candidate web copy installed (service worker), a battle saved with 5 Snipers; the host swaps to the rollback tree: the
//             update is offered, the rollback version's cache replaces the candidate's, the save continues
//   saves     candidate-made saves (headless): Snipers at the limit, over it, at the limit with one queued, mid-research, Rebel
//             soldiers underground in the Tunnel Network; each loaded by the rollback tree's code, compared, then played on 3 minutes
//   prior     the previous release's kept artifacts (--prev: a folder, e.g. the 2026.12.18 single-file build) hashed before and after:
//             untouched; the previous release's own tree (--old) still reports its version
// node tools/sim/rollback-rehearsal.js --rollback <tree> --cand <tree> --prev <folder> --out <folder> [--old <tree>] [--port 18584]
//   [--only builds,saves]          Ends PASS or FAIL.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), vm = require('vm');
const E = require('./lib/release-env.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const RB = path.resolve(arg('rollback')), CAND = path.resolve(arg('cand')), PREV = path.resolve(arg('prev')), OUT = path.resolve(arg('out'));
const OLD = arg('old') ? path.resolve(arg('old')) : null, PORT = +arg('port', 18584);
const ONLY = arg('only', 'prior,builds,online,update,saves,prior2').split(',');
const RV = E.version(RB), CV = E.version(CAND);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return c; };
const say = (m) => console.log('     ' + m);
const head = (m) => console.log(`\n== ${m}  [${new Date().toISOString()}]`);
const cmpV = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); } return 0; };
const rev = (t) => cp.execFileSync('git', ['-C', t, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const dirty = (t) => cp.execFileSync('git', ['-C', t, 'status', '--porcelain', '--untracked-files=no', '--', 'src', 'server', 'index.html', 'sw.js'], { encoding: 'utf8' }).trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-rollback-'));
fs.mkdirSync(OUT, { recursive: true });
console.log(`rollback tree  ${RB}: VERSION ${RV}, commit ${rev(RB)}; changed from that commit: ${dirty(RB).replace(/\n/g, '; ') || 'nothing'}`);
console.log(`candidate tree ${CAND}: VERSION ${CV}, commit ${rev(CAND)}; changed: ${dirty(CAND).replace(/\n/g, '; ') || 'nothing'}`);
const hashDir = (d) => Object.fromEntries(fs.readdirSync(d).sort().map((f) => [f, E.sha256File(path.join(d, f))]));

(async () => {
  ok(cmpV(RV, CV) > 0, `the rollback version ${RV} is higher than the candidate's ${CV}`);
  // ---------------------------------------------------------------------------------------------------------------------------
  let prior = null;
  if (ONLY.includes('prior')) {
    head('prior: the previous release\'s kept artifacts');
    prior = hashDir(PREV);
    for (const [f, h] of Object.entries(prior)) { const st = fs.statSync(path.join(PREV, f)); const v = (/v:\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(PREV, f), 'utf8')) || [])[1]; say(`${f}: ${st.size} bytes, sha256 ${h}, first RELEASES entry ${v}, modified ${st.mtime.toISOString()}`); }
    fs.writeFileSync(path.join(OUT, 'prior-sha256.txt'), Object.entries(prior).map(([f, h]) => `${h}  ${path.join(PREV, f)}`).join('\n') + '\n');
  }

  const b = await chromium.launch(E.LAUNCH), rt = E.realtime(), refusedAll = [];
  const context = async (opt = {}) => { const ctx = await b.newContext(Object.assign({ viewport: { width: 1600, height: 900 } }, opt)); refusedAll.push(await E.isolate(ctx, rt)); return ctx; };
  let SR = null, SC = null;
  const servers = async () => {
    if (SR) return;
    SR = await E.gameServer(RB, PORT + 10, path.join(OUT, 'server-rollback.log'));
    SC = await E.gameServer(CAND, PORT + 11, path.join(OUT, 'server-candidate.log'));
    say(`rollback server:  "${SR.line.trim()}" health ${JSON.stringify(SR.health)}`);
    say(`candidate server: "${SC.line.trim()}" health ${JSON.stringify(SC.health)}`);
  };
  const WA = E.web(PORT + 3); await WA.listen();

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('builds')) {
    head(`builds: every artifact from the rollback tree reports ${RV}`);
    const art = path.join(OUT, 'artifacts'); fs.rmSync(art, { recursive: true, force: true }); fs.mkdirSync(art);
    const owner = path.join(art, `index-${RV}.html`), diag = path.join(art, `diag-${RV}.html`);
    cp.execFileSync('python3', [path.join(RB, 'scripts/build-single-file.py'), owner], { stdio: 'ignore' });
    cp.execFileSync('python3', [path.join(RB, 'scripts/build-single-file.py'), diag, '--diag'], { stdio: 'ignore' });
    for (const f of [owner, diag]) { const s = fs.readFileSync(f, 'utf8'); say(`${path.basename(f)}: ${s.length} bytes, sha256 ${E.sha256File(f)}, first RELEASES entry ${(/v:\s*'([\d.]+)'/.exec(s) || [])[1]}`); }
    // The desktop copy (desktop/scripts/prep.js writes desktop/game and the app version into desktop/package.json; put back after).
    const prepOut = cp.execFileSync(process.execPath, [path.join(RB, 'desktop/scripts/prep.js')], { cwd: path.join(RB, 'desktop'), encoding: 'utf8' }).trim();
    const appV = JSON.parse(fs.readFileSync(path.join(RB, 'desktop/package.json'), 'utf8')).version;
    cp.execFileSync('git', ['-C', RB, 'checkout', '--', 'desktop/package.json']);
    const cappV = (() => { const m = /(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/.exec(CV); return `${+m[1]}.${+m[2] * 100 + +m[3]}.${+(m[4] || 0)}`; })();
    const dg = path.join(RB, 'desktop/game');
    say(`desktop prep: "${prepOut}"; game/src/version.js ${E.version(dg)}; the candidate's app would be ${cappV}`);
    ok(E.version(dg) === RV && cmpV(appV, cappV) > 0, `desktop copy: ${E.version(dg)}, app version ${appV} above the candidate's ${cappV} (electron-updater only moves up)`);
    const mf = path.join(art, `desktop-game-files-${RV}.txt`);
    const list = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q); else list.push(path.relative(dg, q)); } }; walk(dg);
    fs.writeFileSync(mf, list.sort().map((f) => `${E.sha256File(path.join(dg, f))}  ${f}`).join('\n') + '\n');
    say(`desktop copy: ${list.length} files (list with SHA-256 in ${mf})`);
    await servers();
    ok(SR.health.version === RV && SR.line.includes(RV), `game server from the rollback tree reports ${SR.health.version}`);
    // Start each: the owner build and the diagnostics build in the artifact's layout (asset folders beside them), the desktop copy as
    // its app:// scheme serves it, the web copy as Pages serves it.
    const lay = (file) => { const d = fs.mkdtempSync(path.join(tmp, 'lay-')); fs.copyFileSync(file, path.join(d, 'index.html'));
      for (const x of fs.readdirSync(RB)) if (!fs.existsSync(path.join(d, x)) && fs.statSync(path.join(RB, x)).isDirectory() && !/^(\.|server$|desktop$|tools$|docs$|art$)/.test(x)) fs.symlinkSync(path.join(RB, x), path.join(d, x)); return d; };
    for (const [root, tag, sw] of [[lay(owner), 'owner build', 'block'], [lay(diag), 'diagnostics build', 'block'], [dg, 'desktop copy', 'block'], [RB, 'web copy', 'allow']]) {
      WA.root = root;
      const ctx = await context({ serviceWorkers: sw }); const p = await E.openGame(ctx, WA.base + 'index.html?server=' + encodeURIComponent(SR.url), tag);
      await E.skirmish(p); const t1 = await p.evaluate(() => G.t); await p.waitForTimeout(4000);
      const s = await p.evaluate(() => ({ v: VERSION, tag: document.getElementById('versionTag').textContent, build: window.RH_BUILD ? JSON.stringify({ commit: RH_BUILD.commit, diag: RH_BUILD.diag }) : 'web', t: G.t }));
      say(`${tag}: VERSION ${s.v}, menu "${s.tag}", ${s.build}; battle clock ${t1.toFixed(1)} -> ${s.t.toFixed(1)} s`);
      ok(s.v === RV && s.tag.includes(RV) && (tag !== 'diagnostics build' || /"diag":true/.test(s.build)) && s.t > t1 && !p.errs.length, `${tag}: runs ${s.v}, a battle starts${p.errs.length ? ': ' + p.errs[0] : ''}`);
      await ctx.close();
    }
    fs.rmSync(dg, { recursive: true, force: true });
    fs.writeFileSync(path.join(art, 'SHA256SUMS'), fs.readdirSync(art).filter((f) => f !== 'SHA256SUMS').map((f) => `${E.sha256File(path.join(art, f))}  ${f}`).join('\n') + '\n');
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  const WR = E.web(PORT + 1), WC = E.web(PORT + 2); WR.root = RB; WC.root = CAND; await WR.listen(); await WC.listen();
  const onlinePage = async (W, q, tag) => { const ctx = await context({ viewport: { width: 1280, height: 720 } }); const p = await E.openGame(ctx, W.base + 'index.html?' + q, tag); p.ctx = ctx; await p.click('#onlineBtn'); return p; };
  if (ONLY.includes('online')) {
    head('online: the rollback server and clients of each version');
    await servers();
    const A = await onlinePage(WR, 'server=' + encodeURIComponent(SR.url), 'rb-A'), B = await onlinePage(WR, 'server=' + encodeURIComponent(SR.url), 'rb-B');
    await A.click('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 30000 });
    const code = await A.evaluate(() => Net.lobby.code);
    await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
    // (Phase 2.14: the Start button is drawn, disabled, before the guest is seated; a DOM click on it then does nothing (net.js
    // startBattle sends 'go' only once the server says the room is ready) and the battle never began: both pages stayed on the menu's
    // G, me:0 and t:0. The click now waits for the server's ready lobby with both players seated, and its state is printed.)
    await A.waitForFunction(() => Net.lobby && Net.lobby.ready && !!document.querySelector('[data-on=start]:not([disabled])'), null, { timeout: 60000 });
    const seated = await A.evaluate(() => (Net.lobby.slots || []).map((x) => (x.ai ? 'ai' : x.name ? 'player' : 'open') + ':' + x.faction).join(', '));
    await B.waitForFunction(() => Net.lobby && Net.lobby.connected && Net.lobby.me === 'guest', null, { timeout: 20000 });
    say(`lobby ready before Start: ${seated}; guest connected`);
    await A.evaluate(() => document.querySelector('[data-on=start]').click());
    const ran = await Promise.all([A, B].map((P) => P.waitForFunction(() => Net.role && G && G.entities.length > 0 && G.t > 1, null, { timeout: 180000 }).then(() => true).catch(() => false)));
    const ga = await A.evaluate(() => ({ v: VERSION, via: Net.lobby.via, me: G.me, t: G.t })), gb = await B.evaluate(() => ({ v: VERSION, via: Net.lobby.via, me: G.me, t: G.t }));
    await A.waitForTimeout(6000); const gb2 = await B.evaluate(() => G.t);
    say(`room ${code}: A ${JSON.stringify(ga)}; B ${JSON.stringify(gb)} -> ${gb2.toFixed(1)} s; server ${SR.health.version}`);
    ok(ran.every(Boolean) && ga.v === RV && gb.v === RV && ga.via === 'server' && gb2 > gb.t + 1, `${RV} clients + ${RV} server: the battle runs through the server`);
    await A.ctx.close(); await B.ctx.close();
    for (const [W, S, cv, sv] of [[WC, SR, CV, RV], [WR, SC, RV, CV]]) {
      const p = await onlinePage(W, 'server=' + encodeURIComponent(S.url), cv + '-vs-' + sv);
      const msg = await p.waitForFunction(() => (document.body.innerText.match(/[^\n]*different version[^\n]*/) || [null])[0], null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
      const pv = await p.evaluate(() => VERSION), form = await p.evaluate(() => !!document.querySelector('#onCode'));
      say(`client ${pv} -> server ${S.health.version}: "${msg}"`);
      ok(pv === cv && !!msg && form, `${cv} client + ${sv} server: refused ("different version"), phone to phone offered`);
      await p.ctx.close();
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('update')) {
    head(`update: a candidate (${CV}) web copy when the rollback (${RV}) goes up at the same address`);
    const W = E.web(PORT); W.root = CAND; await W.listen();
    const ctx = await context(); const p = await E.openGame(ctx, W.base + '?server=off', 'web');
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 60000 }).catch(() => {});
    if (!await p.evaluate(() => !!navigator.serviceWorker.controller)) { await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 }); }
    await p.evaluate(() => { try { localStorage.setItem('ps-news-seen', VERSION); } catch (_) {} });
    say(`before: VERSION ${await p.evaluate(() => VERSION)}`);
    await E.skirmish(p);
    const save = await p.evaluate(async () => {
      const A = G.teams[G.me]; genXp(A, 80); spendPoint(A, 'sniper'); A.credits = Math.max(A.credits, 20000);
      const cy = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      for (const t of ['power', 'barracks']) { let done = false; for (let d = 3; d < 30 && !done; d++) for (let dy = -d; dy <= d && !done; dy++) for (let dx = -d; dx <= d && !done; dx++) if (canPlace(A, t, cy.cx + dx, cy.cy + dy, 0)) { addBuilding(t, A, cy.cx + dx, cy.cy + dy).buildT = 1; done = true; } }
      updatePower();
      for (let i = 0; i < 5; i++) { const c = nearestFreeCell(cellOfPos(cy.x + 60 + (i % 4) * 22, cy.y + 90 + Math.floor(i / 4) * 22), 10), q = cellCenter(c); addUnit('sniper', A, q.x, q.y); }
      const sixth = startProduction(A, 'sniper');
      await SaveGame.save({ faction: A.faction, diffKey: 'easy', cam: { x: __ps.cam.x, y: __ps.cam.y, z: __ps.cam.z, view: VIEW.rot }, match: null });
      const m = await SaveGame.info();
      return { t: Math.round(m.t * 10) / 10, v: m.version, sixth, snipers: G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'sniper').map((e) => e.id).sort((x, y) => x - y) };
    });
    say(`candidate battle saved by ${save.v} at ${save.t} s: ${save.snipers.length} Snipers, a 6th refused in the candidate (${save.sixth})`);
    await p.waitForTimeout(2500);
    const k1 = await p.evaluate(() => caches.keys());
    W.root = RB;
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    ok(await p.waitForFunction(() => !document.getElementById('updateBtn').hidden, null, { timeout: 30000 }).then(() => true).catch(() => false), `the open ${CV} copy offers the update to ${RV}`);
    await Promise.all([p.waitForNavigation({ timeout: 120000 }), p.evaluate(() => document.getElementById('updateBtn').click())]);
    await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps, null, { timeout: 120000 });
    let k2 = null; for (let i = 0; i < 90; i++) { k2 = await p.evaluate(() => caches.keys()); if (k2.length === 1 && k2[0] === 'red-horizon-' + RV) break; await p.waitForTimeout(1000); }
    await p.reload(); await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps, null, { timeout: 120000 });
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    const r1 = await p.evaluate(() => ({ v: VERSION, tag: document.getElementById('versionTag').textContent, news: document.getElementById('newsBtn').classList.contains('has-news') }));
    say(`caches ${JSON.stringify(k1)} -> ${JSON.stringify(k2)}; after: VERSION ${r1.v}, menu "${r1.tag}", What's New badge ${r1.news}`);
    ok(k2.length === 1 && k2[0] === 'red-horizon-' + RV && r1.v === RV && r1.tag.includes(RV) && r1.news, `the rollback ${RV} replaces the candidate's cache and runs, What's New marked new`);
    const cont = await p.evaluate(async () => { const r = await __ps.continueMission('auto'); return { r, t: Math.round(G.t * 10) / 10, v: VERSION, snipers: G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'sniper').map((e) => e.id).sort((x, y) => x - y) }; });
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 120000 }).catch(() => {});
    const t1 = await p.evaluate(() => G.t); await p.waitForTimeout(8000); const t2 = await p.evaluate(() => G.t);
    say(`Continue in ${cont.v}: ${JSON.stringify(cont)}; clock ${t1.toFixed(1)} -> ${t2.toFixed(1)} s`);
    ok(cont.r && cont.snipers.join() === save.snipers.join() && Math.abs(cont.t - save.t) < 3 && t2 > t1 + 1, `the candidate's autosave continues in ${cont.v} with the same ${cont.snipers.length} Snipers and plays on`);
    ok(!p.errs.length, `no page errors${p.errs.length ? ': ' + p.errs.slice(0, 2).join(' | ') : ''}`);
    await ctx.close(); await W.close();
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('saves')) {
    head(`saves: candidate (${CV}) saves loaded by the rollback (${RV}) and played on`);
    const load = (r) => { const ctx = require(path.join(r, 'server/headless.js')).load(); return (s) => vm.runInContext(s, ctx); };
    const SETUP = `var place = (team, type, near, far) => { const cy = near || buildingsOf(team.id).find((b) => b.type === 'cy'); for (let d = far || 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(team, type, cy.cx + dx, cy.cy + dy, 0)) { const b = addBuilding(type, team, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; } return null; };
      for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
      for (const t of G.teams) for (const b of ['power', 'power', 'barracks', 'refinery', 'power', 'power']) place(t, b); updatePower();
      var A = G.teams[0], bk = buildingsOf(0).find((b) => b.type === 'barracks' || b.type === 'tent');
      var put = (type, n, at) => { const o = at || bk; const r = []; for (let i = 0; i < n; i++) { const c = nearestFreeCell(cellOfPos(o.x - 60 + (i % 4) * 22, o.y + 90 + Math.floor(i / 4) * 22), 12), p = cellCenter(c); const u = addUnit(type, A, p.x, p.y); setGuard(u, u.x, u.y); r.push(u); } return r; };
      0`;
    // What is compared: every live thing (id, type, side, health, place), money, General points and choices, research, queues, networks.
    const PRINT = `JSON.stringify({ t: Math.round(G.t * 100) / 100, ents: G.entities.filter((e) => e.alive).map((e) => [e.id, e.type, e.team, Math.round(e.hp), Math.round(e.x), Math.round(e.y)]).sort((a, b) => a[0] - b[0]),
      teams: G.teams.map((t) => ({ c: Math.round(t.credits), up: Object.keys(t.upgrades || {}).filter((k) => t.upgrades[k]).sort(), gen: t.gen ? JSON.stringify(t.gen) : null,
        labs: typeof labsOf === 'function' ? JSON.stringify(labsOf(t)) : null, q: Object.fromEntries(Object.entries(t.queues || {}).map(([k, v]) => [k, (v || []).map((x) => x.type + ':' + Math.round((x.progress || 0) * 100))])),
        net: t.route && t.route.net ? t.route.net.map((r) => [r.id != null ? r.id : (r.u && r.u.id), r.type, r.go]) : [] })) })`;
    const cases = [
      { name: 'Snipers at the limit (5 alive)', world: `newWorld('allies', 'normal', 9)`, make: `genXp(A, 80); spendPoint(A, 'sniper'); put('sniper', 5); 0`,
        after: (r, s0) => ok(r(`G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper').length`) >= 5, '  the 5 Snipers alive after 3 minutes') },
      { name: 'Snipers over the limit (8 alive, from an older save)', world: `newWorld('allies', 'normal', 9)`, make: `genXp(A, 80); spendPoint(A, 'sniper'); put('sniper', 8); 0`,
        after: (r) => ok(r(`G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper').length`) >= 8, '  the 8 Snipers alive after 3 minutes') },
      { name: 'Snipers at the limit with one queued (4 alive + 1 in training)', world: `newWorld('allies', 'normal', 9)`, make: `genXp(A, 80); spendPoint(A, 'sniper'); put('sniper', 4); var w = startProduction(A, 'sniper'); for (let i = 0; i < 20; i++) update(0.25); String(w)`,
        after: (r) => ok(r(`G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper').length`) === 5, '  the queued Sniper came out in the rollback (5 alive)') },
      { name: 'research under way', world: `newWorld('allies', 'normal', 9)`,
        make: `(() => { const ids = Object.keys(UPGRADES).filter((k) => (UPGRADES[k].factions || []).includes('allies')); for (const id of ids) { const u = UPGRADES[id]; for (const q of (u.req || []).concat([u.at])) if (!buildingsOf(0).some((b) => b.type === q)) place(A, q, null, 4); updatePower(); const w = startResearch(A, id); if (w === null) { for (let i = 0; i < 40; i++) update(0.25); var RID = id; return id + ' ' + JSON.stringify(labsOf(A)); } } return 'none: ' + ids.join(); })()`,
        after: (r, s0, made) => { const id = made.split(' ')[0]; ok(r(`!!(G.teams[0].upgrades || {})['${id}']`), `  the research (${id}) finished in the rollback`); } },
      { name: 'Rebel soldiers underground in the Tunnel Network', world: `newWorld('rebels', 'normal', 9)`,
        make: `(() => { const T1 = place(A, 'route', null, 6), T2 = place(A, 'route', null, 14); for (const T of [T1, T2]) T.def = Object.assign({}, T.def, { weapon: null });
          const us = put('militia', 6, T1); commandRoute(us, T1, T2.id); let n = 0; for (let i = 0; i < 400; i++) { update(1 / 30); n = A.route && A.route.net ? A.route.net.length : 0; if (n === 6) break; }
          var TUN = { T1: T1.id, T2: T2.id, us: us.map((u) => u.id) }; return 'underground ' + n + ' ' + JSON.stringify(TUN); })()`,
        // (a soldier leaving the network is a new unit with a new id, in every version: so they are counted, not looked up by id)
        after: (r, s0, made) => { const T = JSON.parse(made.slice(made.indexOf('{'))); const before = s0.ents.filter((e) => e[1] === 'militia' && e[2] === 0).length;
          const all = r(`G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'militia').length`), near = r(`(() => { const T2 = G.byId.get(${T.T2}); return G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'militia' && Math.hypot(e.x - T2.x, e.y - T2.y) < CELL * 6).length; })()`);
          const net = r(`G.teams[0].route && G.teams[0].route.net ? G.teams[0].route.net.length : 0`);
          ok(all === before + 6 && near >= 6 && net === 0, `  the 6 soldiers came out at the destination tunnel in the rollback (${all} militia = ${before} above ground + 6; ${near} by the far tunnel; ${net} underground)`); } },
    ];
    for (const c of cases) {
      const run = load(CAND); run(c.world); run(SETUP);
      const made = String(run(c.make)); const s0 = JSON.parse(run(PRINT));
      const json = run(`JSON.stringify({ st: SaveGame.freeze(G), size: MAP, v: VERSION })`);
      fs.writeFileSync(path.join(OUT, 'save-' + c.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.json'), json);
      const rb = load(RB); let err = null;
      try { rb(`var __s = ${json}; SaveGame.adopt(__s.st, __s.size); 0`); } catch (e) { err = String(e).slice(0, 200); }
      say(`-- ${c.name}: made by ${run('VERSION')} (${made.slice(0, 140)}), loaded by ${rb('VERSION')}`);
      if (!ok(!err, `${c.name}: the ${CV} save loads in ${RV}${err ? ': ' + err : ''}`)) continue;
      const s1 = JSON.parse(rb(PRINT));
      const diffs = [];
      if (s1.ents.length !== s0.ents.length) diffs.push(`entities ${s0.ents.length} -> ${s1.ents.length}`);
      for (let i = 0; i < Math.min(s0.ents.length, s1.ents.length); i++) if (s0.ents[i].join() !== s1.ents[i].join()) { diffs.push(`${s0.ents[i].join('/')} -> ${s1.ents[i].join('/')}`); if (diffs.length > 4) break; }
      s0.teams.forEach((t, i) => { const u = s1.teams[i]; for (const k of ['c', 'gen', 'labs', 'net']) if (JSON.stringify(t[k]) !== JSON.stringify(u[k])) diffs.push(`side ${i} ${k}: ${JSON.stringify(t[k]).slice(0, 120)} -> ${JSON.stringify(u[k]).slice(0, 120)}`);
        if (t.up.join() !== u.up.join()) diffs.push(`side ${i} upgrades ${t.up} -> ${u.up}`); if (JSON.stringify(t.q) !== JSON.stringify(u.q)) diffs.push(`side ${i} queues ${JSON.stringify(t.q)} -> ${JSON.stringify(u.q)}`); });
      ok(!diffs.length && s0.t === s1.t, `${c.name}: identical after loading (${s1.ents.length} things, money, General, research, queues, tunnels; clock ${s1.t} s)${diffs.length ? ': ' + diffs.join('; ') : ''}`);
      let perr = null; try { rb(`for (let i = 0; i < 720; i++) update(0.25); 0`); } catch (e) { perr = String(e).slice(0, 200); }
      const t2 = perr ? null : rb('G.t');
      ok(!perr && t2 > s1.t + 170, `${c.name}: plays on in ${RV} for 3 minutes (clock ${s1.t} -> ${t2 && t2.toFixed(1)} s)${perr ? ': ' + perr : ''}`);
      if (!perr) c.after(rb, s0, made);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (SR) { SR.stop(); SC.stop(); }
  const hosts = {}; for (const u of [].concat(...refusedAll)) { const h = u.startsWith('ws ') ? 'ws ' + u.split('/')[2] : u.split('/')[2]; hosts[h] = (hosts[h] || 0) + 1; }
  say(`isolation: pages could reach only 127.0.0.1; refused by the test: ${JSON.stringify(hosts)}`);
  ok(!Object.keys(hosts).some((h) => /fly\.dev/.test(h)), 'no page tried the public game server');
  await b.close(); await WA.close(); await WR.close(); await WC.close();
  if (ONLY.includes('prior2') && prior) {
    head('prior: the kept artifacts after the rehearsal');
    const after = hashDir(PREV);
    ok(JSON.stringify(after) === JSON.stringify(prior), `${PREV} untouched: ${Object.keys(after).length} file(s), the same SHA-256 (${Object.values(after).map((h) => h.slice(0, 16)).join(', ')})`);
    if (OLD) { const v = E.version(OLD); ok(v === (/v:\s*'([\d.]+)'/.exec(fs.readFileSync(path.join(PREV, Object.keys(after)[0]), 'utf8')) || [])[1] && !dirty(OLD), `the previous release's tree ${OLD} (${rev(OLD).slice(0, 8)}) unchanged and still ${v}, the same as the kept build`); }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${fails ? `FAIL (${fails})` : 'PASS'}  [${new Date().toISOString()}]`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
