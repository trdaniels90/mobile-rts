// The release candidate under its real next version (Phase 2.11): a scratch copy of the candidate whose src/version.js has the new
// RELEASES entry (e.g. 2026.12.20), against a copy of the public release (2026.12.18). Everything runs on 127.0.0.1: local web hosts,
// the trees' own game servers in child processes, a local stand-in for Supabase Realtime (lib/release-env.js); every page can reach
// only 127.0.0.1 and the script fails if anything else was asked for. Nothing is published. Sections (--only a,b,...):
//   remote    git: origin/main and the Windows app's release tags are still the public release, nothing newer (fetch only)
//   update    a returning player: the public web copy installed with its service worker, a battle played (sprites and ground cached)
//             and saved with 8 Snipers; the host swaps to the candidate at the same address: the menu offers the update, the new
//             worker takes over, the old cache is deleted, the new version and What's New's NEW badge show, changed files arrive,
//             cached art stays, portraits are kept as they are used, the old save continues (Snipers kept, a 6th refused), offline
//             the candidate starts from its cache
//   online    candidate client + candidate server: a battle through the server; candidate client + public server and public client +
//             candidate server: refused with the "different version" text and the phone-to-phone form, hosting falls back to a code
//   p2p       ?server=off: two candidate pages meet with a room code (Realtime stand-in) and play phone to phone over WebRTC; a public
//             client and a candidate client are told "Your friend has a different version"
//   package   the 115 portraits and manifest (hashes) in the served web copy, in the owner build's folder layout (single file with
//             portraits/ beside it, also --diag) and in the desktop copy (desktop/scripts/prep.js); battles start in each, reporting
//             the version; portraits missing (manifest refused) and one portrait file missing
//   saves     tools/sim/sniper-migration.js on the candidate with --from trees (2026.12.18, 2026.12.17.3, p2.9)
// node tools/sim/release-version.js --cand <candidate tree> --old <public release tree> [--repo <git repo>] [--from name=root ...]
//   [--port 18580] [--only update,online] [--tools <tree with tools/sim>]           Ends PASS or FAIL. About 10 minutes.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const E = require('./lib/release-env.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CAND = path.resolve(arg('cand')), OLD = path.resolve(arg('old')), REPO = path.resolve(arg('repo', path.join(__dirname, '../..')));
const TOOLS = path.resolve(arg('tools', path.join(__dirname, '../..'))), PORT = +arg('port', 18580);
const ONLY = (arg('only', 'remote,update,online,p2p,package,saves')).split(',');
const FROM = []; for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === '--from') FROM.push(process.argv[++i]);
const CV = E.version(CAND), OV = E.version(OLD);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return c; };
const say = (m) => console.log('     ' + m);
const head = (m) => console.log(`\n== ${m}  [${new Date().toISOString()}]`);
const cmpV = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); } return 0; };
const git = (...a) => cp.execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-relver-'));
console.log(`candidate tree ${CAND}: VERSION ${CV} (commit ${cp.execFileSync('git', ['-C', CAND, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()}, version.js edited only in this copy)`);
console.log(`public tree    ${OLD}: VERSION ${OV} (commit ${cp.execFileSync('git', ['-C', OLD, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()})`);
const SIDES = [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'easy' }];

// A page of the game: its errors kept, the splash gone.
async function open(ctx, url, tag) {
  const p = await ctx.newPage(); p.errs = []; p.tag = tag;
  p.on('pageerror', (e) => p.errs.push(tag + ': ' + String(e).slice(0, 160)));
  await p.goto(url, { timeout: 120000 });
  await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps && __ps.startGame, null, { timeout: 120000 });
  await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  return p;
}
// A skirmish on this page (a computer: the round 4 HUD in the candidate).
async function battle(p) {
  await p.evaluate((s) => { __ps.startGame(11, s); document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); }, SIDES);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return G && G.entities.length && (!d || d.hidden || getComputedStyle(d).display === 'none'); }, null, { timeout: 240000 });
  await p.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m && typeof deployFob === 'function') deployFob(m); });
  await p.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy' && e.buildT >= 1), null, { timeout: 120000 }).catch(() => {});
}
const report = (p) => p.evaluate(() => ({ v: VERSION, tag: (document.getElementById('versionTag') || {}).textContent || '', build: window.RH_BUILD ? 'single-file' : 'web' }));

(async () => {
  const b = await chromium.launch(E.LAUNCH);
  const rt = E.realtime();
  const refusedAll = [];
  const context = async (opt = {}, br = b) => { const ctx = await br.newContext(Object.assign({ viewport: { width: 1600, height: 900 } }, opt)); refusedAll.push(await E.isolate(ctx, rt)); return ctx; };

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('remote')) {
    head('remote: is the public release still ' + OV + '?');
    const lsr = git('ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0];
    git('fetch', 'origin', 'main', '--tags', '--quiet');
    const om = git('rev-parse', 'origin/main');
    const omv = /v:\s*'([\d.]+)'/.exec(git('show', 'origin/main:src/version.js'))[1];
    say(`git ls-remote origin main: ${lsr}; origin/main after fetch: ${om}; its src/version.js: ${omv}`);
    ok(lsr === om && omv === OV, `origin/main (${lsr.slice(0, 8)}) is the public release ${OV}`);
    ok(cmpV(CV, omv) > 0, `candidate ${CV} is newer than origin/main's ${omv}`);
    const tags = git('ls-remote', '--tags', 'origin').split('\n').map((l) => l.split('refs/tags/')[1]).filter((t) => t && /^v\d+\.\d+\.\d+$/.test(t));
    const top = tags.sort((x, y) => cmpV(x.slice(1), y.slice(1))).pop();
    const appV = (v) => { const m = /(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/.exec(v); return `${+m[1]}.${+m[2] * 100 + +m[3]}.${+(m[4] || 0)}`; };   // (desktop/scripts/game-files.js appVersion)
    say(`newest Windows app release tag on origin: ${top} (${git('ls-remote', 'origin', 'refs/tags/' + top).split(/\s+/)[0].slice(0, 8)}); the candidate's app version would be ${appV(CV)}`);
    ok(top === 'v' + appV(OV) && cmpV(appV(CV), top.slice(1)) > 0, `no Windows app release newer than ${OV} (${top}); ${appV(CV)} would be the next`);
    const heads = git('ls-remote', '--heads', 'origin').split('\n').length;
    say(`(origin has ${heads} branches; only main is released)`);
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('update')) {
    head(`update: a returning player of the public web copy (${OV}) when the candidate (${CV}) goes up at the same address`);
    const W = E.web(PORT); W.root = OLD; await W.listen();
    const ctx = await context();
    const p = await open(ctx, W.base + '?server=off', 'web');
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 60000 }).catch(() => {});
    if (!await p.evaluate(() => !!navigator.serviceWorker.controller)) { await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 }); }
    const r0 = await report(p);
    say(`before: page reports VERSION ${r0.v}, menu "${r0.tag}"`);
    ok(r0.v === OV, `the installed copy runs ${OV}`);
    await p.click('#newsBtn').catch(() => {}); await p.waitForTimeout(500);
    await p.evaluate(() => { try { localStorage.setItem('ps-news-seen', VERSION); } catch (_) {} });   // (they read the last notes)
    // A battle in the old copy: its sprites, ground and so on are cached by its worker as they load.
    await battle(p);
    const save = await p.evaluate(async () => {
      const A = G.teams[G.me]; genXp(A, 80); spendPoint(A, 'sniper'); A.credits = Math.max(A.credits, 20000);
      const cy = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      for (const t of ['power', 'barracks']) { let done = false; for (let d = 3; d < 30 && !done; d++) for (let dy = -d; dy <= d && !done; dy++) for (let dx = -d; dx <= d && !done; dx++) if (canPlace(A, t, cy.cx + dx, cy.cy + dy, 0)) { addBuilding(t, A, cy.cx + dx, cy.cy + dy).buildT = 1; done = true; } }
      updatePower();
      for (let i = 0; i < 8; i++) { const c = nearestFreeCell(cellOfPos(cy.x + 60 + (i % 4) * 22, cy.y + 90 + Math.floor(i / 4) * 22), 10), q = cellCenter(c); addUnit('sniper', A, q.x, q.y); }
      for (let i = 0; i < 60; i++) update(1 / 30);
      await SaveGame.save({ faction: A.faction, diffKey: 'easy', cam: { x: __ps.cam.x, y: __ps.cam.y, z: __ps.cam.z, view: VIEW.rot }, match: null });
      const m = await SaveGame.info();
      return { t: Math.round(m.t * 10) / 10, snipers: G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'sniper').map((e) => e.id).sort((x, y) => x - y), n: G.entities.length, meta: m && m.version };
    });
    say(`the ${OV} battle saved at ${save.t} s with ${save.snipers.length} Snipers (save made by version ${save.meta})`);
    await p.waitForTimeout(3000);
    const oldCache = 'red-horizon-' + OV, newCache = 'red-horizon-' + CV;
    const k1 = await p.evaluate(() => caches.keys());
    const cached1 = await p.evaluate((c) => caches.open(c).then((x) => x.keys()).then((r) => r.map((q) => new URL(q.url).pathname.slice(1))), oldCache);
    say(`caches before: ${JSON.stringify(k1)}; ${cached1.length} entries in ${oldCache}`);
    ok(k1.includes(oldCache) && cached1.some((u) => /^sprites\//.test(u)) && cached1.some((u) => /^grounds/.test(u)), `the old copy has its cache with sprites and ground (${cached1.filter((u) => /^sprites\//.test(u)).length} sprites, ${cached1.filter((u) => /^grounds/.test(u)).length} ground files)`);
    // The new release goes up.
    W.root = CAND;
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const offered = await p.waitForFunction(() => !document.getElementById('updateBtn').hidden, null, { timeout: 30000 }).then(() => true).catch(() => false);
    ok(offered, `the open ${OV} copy notices the new version and offers the restart (Update button shown)`);
    const t0 = Date.now();
    await Promise.all([p.waitForNavigation({ timeout: 120000 }), p.evaluate(() => document.getElementById('updateBtn').click())]);
    await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps, null, { timeout: 120000 });
    let k2 = null; for (let i = 0; i < 90; i++) { k2 = await p.evaluate(() => caches.keys()); if (k2.length === 1 && k2[0] === newCache) break; await p.waitForTimeout(1000); }
    const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: r && r.active && r.active.state, waiting: !!(r && r.waiting), ctl: !!navigator.serviceWorker.controller }; });
    say(`after the restart (${Math.round((Date.now() - t0) / 1000)} s): caches ${JSON.stringify(k2)}, worker ${JSON.stringify(sw)}`);
    ok(k2.length === 1 && k2[0] === newCache, `the new worker activated: ${newCache} only, ${oldCache} deleted`);
    // The page may still have been loaded under the old worker: a second start is under the new one.
    await p.reload(); await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps, null, { timeout: 120000 });
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    const r1 = await p.evaluate(() => ({ v: VERSION, tag: document.getElementById('versionTag').textContent, news: document.getElementById('newsBtn').classList.contains('has-news'), seen: localStorage.getItem('ps-news-seen'), ctlUrl: navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL }));
    say(`after: page reports VERSION ${r1.v}, menu "${r1.tag}", What's New has-news ${r1.news} (last read ${r1.seen})`);
    ok(r1.v === CV && r1.tag.includes(CV), `the candidate ${CV} runs and the menu shows it`);
    ok(r1.news && r1.seen === OV, `What's New carries the NEW badge (notes last read: ${r1.seen})`);
    // Files the old cache held that changed in the candidate: what the player has now is the candidate's.
    const changed = cached1.filter((u) => u && fs.existsSync(path.join(OLD, u)) && fs.existsSync(path.join(CAND, u)) && E.sha256File(path.join(OLD, u)) !== E.sha256File(path.join(CAND, u)));
    const art = cached1.filter((u) => /^(sprites|grounds|grounds-hd|normals|cliffs|cliffs-hd|textures|pics|tpack)\//.test(u.split('?')[0]));
    const check = await p.evaluate(async ([list, c]) => { const out = {}; const C = await caches.open(c);
      for (const u of list) { const h = await C.match(u, { ignoreSearch: true }); const r = h || await fetch(u); const buf = await r.arrayBuffer(); const d = await crypto.subtle.digest('SHA-256', buf); out[u] = { cached: !!h, sha: [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('') }; }
      return out; }, [changed.concat(art.map((u) => u.split('?')[0])), newCache]);
    const bad = changed.filter((u) => check[u].sha !== E.sha256File(path.join(CAND, u.split('?')[0])));
    say(`${changed.length} cached files changed in the candidate: ${changed.join(', ')}`);
    ok(changed.length > 0 && !bad.length, `every changed file the old cache held is now the candidate's (by SHA-256)${bad.length ? ': stale ' + bad.join(', ') : ''}`);
    const artBad = art.filter((u) => check[u.split('?')[0]].sha !== E.sha256File(path.join(CAND, u.split('?')[0])));
    const artCached = art.filter((u) => check[u.split('?')[0]].cached).length;
    ok(!artBad.length, `the ${art.length} art files cached by ${OV} (sprites, ground, normals...) match the candidate's (${artCached} already in the new cache)${artBad.length ? ': differ ' + artBad.slice(0, 4).join(', ') : ''}`);
    // A battle in the candidate: portraits fetched and kept in the new cache.
    await battle(p);
    await p.evaluate(() => { __ps.setTab('build'); }); await p.waitForTimeout(4000);
    const pc = await p.evaluate((c) => caches.open(c).then((x) => x.keys()).then((r) => r.map((q) => new URL(q.url).pathname).filter((u) => /\/portraits\//.test(u))), newCache);
    const shown = await p.evaluate(() => [...document.querySelectorAll('#tabGrid .cameo img')].filter((x) => /portraits\//.test(x.currentSrc || x.src) && x.naturalWidth > 0).length);
    ok(pc.includes('/portraits/manifest.json') && pc.length > 10 && shown > 0, `portraits used in the candidate's battle are kept in ${newCache} (${pc.length} files incl. manifest; ${shown} cards show one)`);
    // The 2026.12.18 save continues in the candidate.
    const cont = await p.evaluate(async () => { const r = await __ps.continueMission('auto'); await new Promise((res) => setTimeout(res, 1500)); const A = G.teams[G.me];
      return { r, t: Math.round(G.t * 10) / 10, bk: G.entities.some((e) => e.alive && e.team === G.me && e.type === 'barracks'), snipers: G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'sniper').map((e) => e.id).sort((x, y) => x - y), sixth: startProduction(A, 'sniper'), v: VERSION }; });
    say(`Continue in ${cont.v}: ${JSON.stringify(cont)}`);
    ok(cont.r && cont.snipers.join() === save.snipers.join() && Math.abs(cont.t - save.t) < 3, `the ${OV} autosave continues in ${cont.v}: the same ${cont.snipers.length} Snipers (over the limit of 5, all kept), at ${cont.t} s`);
    ok(cont.sixth === 'limit', `with 8 alive a new Sniper is refused (${cont.sixth})`);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 120000 }).catch(() => {});
    const t1 = await p.evaluate(() => G.t); await p.waitForTimeout(8000); const t2 = await p.evaluate(() => G.t);
    if (!(t2 > t1 + 2)) say('(not advancing: ' + JSON.stringify(await p.evaluate(() => ({ paused: G.paused, over: G.over, menu: !document.getElementById('menu').hidden, hidden: document.hidden, boot: !!G.boot }))) + ')');
    ok(t2 > t1 + 2, `the continued battle plays on (${t1.toFixed(1)} -> ${t2.toFixed(1)} s)`);
    // Offline: the candidate from its cache.
    await ctx.setOffline(true);
    await p.reload().catch(() => {}); const off = await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps && VERSION, null, { timeout: 60000 }).then((h) => h.jsonValue()).catch(() => null);
    ok(off === CV, `offline, the copy starts from the new cache and reports ${off}`);
    await ctx.setOffline(false);
    ok(!p.errs.length, `no page errors${p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''}`);
    await ctx.close(); await W.close();
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  let SC = null, SO = null;
  const servers = async () => {
    if (SC) return;
    SC = await E.gameServer(CAND, PORT + 10, path.join(tmp, 'server-cand.log'));
    SO = await E.gameServer(OLD, PORT + 11, path.join(tmp, 'server-old.log'));
    say(`candidate server: "${SC.line.trim()}" health ${JSON.stringify(SC.health)}`);
    say(`public server:    "${SO.line.trim()}" health ${JSON.stringify(SO.health)}`);
  };
  const WC = E.web(PORT + 1), WO = E.web(PORT + 2); WC.root = CAND; WO.root = OLD;
  if (ONLY.some((x) => ['online', 'p2p', 'package'].includes(x))) { await WC.listen(); await WO.listen(); }
  const onlinePage = async (W, q, tag, br) => { const ctx = await context({ viewport: { width: 1280, height: 720 } }, br); const p = await open(ctx, W.base + 'index.html?' + q, tag); p.ctx = ctx; await p.click('#onlineBtn'); return p; };

  if (ONLY.includes('online')) {
    head('online: clients and game servers of each version');
    await servers();
    ok(SC.health.version === CV && SO.health.version === OV, `the servers report ${SC.health.version} and ${SO.health.version}`);
    // Candidate client + candidate server.
    const A = await onlinePage(WC, 'server=' + encodeURIComponent(SC.url), 'cand-A'), B = await onlinePage(WC, 'server=' + encodeURIComponent(SC.url), 'cand-B');
    await A.click('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 30000 });
    const code = await A.evaluate(() => Net.lobby.code);
    await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
    await A.waitForSelector('[data-on=start]', { timeout: 20000 });
    say(`lobby ready at Start: ${JSON.stringify(await startWhenReady(A, 60000))}`);
    for (const P of [A, B]) await P.waitForFunction(() => Net.role && G && G.entities.length > 0 && G.t > 1, null, { timeout: 180000 });
    const ga = await A.evaluate(() => ({ v: VERSION, via: Net.lobby.via, me: G.me, t: G.t })), gb = await B.evaluate(() => ({ v: VERSION, via: Net.lobby.via, me: G.me, t: G.t }));
    await A.waitForTimeout(5000);
    const gb2 = await B.evaluate(() => G.t);
    say(`room ${code}: A ${JSON.stringify(ga)}; B ${JSON.stringify(gb)}; server ${SC.health.version}`);
    ok(ga.v === CV && gb.v === CV && ga.via === 'server' && gb.via === 'server' && ga.me !== gb.me && gb2 > gb.t + 2, `${CV} client + ${CV} server: the battle runs through the server (B's clock ${gb.t.toFixed(1)} -> ${gb2.toFixed(1)} s)`);
    ok(!A.errs.length && !B.errs.length, `no page errors${A.errs.concat(B.errs).slice(0, 2).join(' | ')}`);
    await A.ctx.close(); await B.ctx.close();
    // Mismatches.
    for (const [W, S, cv, sv] of [[WC, SO, CV, OV], [WO, SC, OV, CV]]) {
      const p = await onlinePage(W, 'server=' + encodeURIComponent(S.url), cv + '-vs-' + sv);
      const msg = await p.waitForFunction(() => (document.body.innerText.match(/[^\n]*different version[^\n]*/) || [null])[0], null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
      const form = await p.evaluate(() => !!document.querySelector('#onCode'));
      const pv = await p.evaluate(() => VERSION);
      say(`client ${pv} -> server ${S.health.version}: "${msg}"`);
      ok(pv === cv && !!msg && form, `${cv} client + ${sv} server: refused, says "different version", the phone-to-phone code form is offered`);
      await p.click('[data-on=host]');
      const h = await p.waitForFunction(() => Net.lobby && Net.lobby.via === 'p2p' && Net.lobby.code, null, { timeout: 30000 }).then(() => p.evaluate(() => ({ via: Net.lobby.via, code: Net.lobby.code, text: (document.body.innerText.match(/[^\n]*phone to phone[^\n]*/) || [''])[0] }))).catch(() => null);
      say(`Host a game: ${JSON.stringify(h)}`);
      ok(h && h.via === 'p2p' && /^[A-Z]{4}$/.test(h.code), `${cv} client hosting with a ${sv} server: the server refuses (version) and the game is hosted phone to phone with code ${h && h.code}`);
      ok(!p.errs.length, `no page errors${p.errs.slice(0, 2).join(' | ')}`);
      await p.ctx.close();
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('p2p')) {
    head('p2p: phone to phone (?server=off), signalling through the local Realtime stand-in, WebRTC between two pages');
    // (the guest in a browser of its own, as a second phone: each has its own GPU process, which software rendering needs here)
    const b2 = await chromium.launch(E.LAUNCH);
    const pair = async (WH, WG, tagH, tagG) => {
      const H = await onlinePage(WH, 'server=off', tagH), Gp = await onlinePage(WG, 'server=off', tagG, b2);
      await H.click('[data-on=host]');
      await H.waitForFunction(() => Net.lobby && Net.lobby.via === 'p2p' && Net.lobby.code, null, { timeout: 30000 });
      const code = await H.evaluate(() => Net.lobby.code);
      await Gp.waitForSelector('#onCode', { timeout: 30000 }); await Gp.fill('#onCode', code); await Gp.press('#onCode', 'Enter');
      return { H, Gp, code };
    };
    const j0 = rt.joins;
    const { H, Gp, code } = await pair(WC, WC, 'p2p-host', 'p2p-guest');
    const conn = await H.waitForFunction(() => Net.lobby && Net.lobby.connected && Net.lobby.guest, null, { timeout: 60000 }).then(() => true).catch(() => false);
    ok(conn, `${CV} host and ${CV} guest connect phone to phone with code ${code} (Realtime stand-in: ${rt.joins - j0} joins, ${rt.msgs} messages relayed)`);
    if (conn) {
      await H.waitForSelector('[data-on=start]', { timeout: 30000 }); await H.waitForTimeout(1500);
      say(`lobby ready at Start: ${JSON.stringify(await startWhenReady(H, 60000, true))}`);   // (the lobby is redrawn as downloads progress: a DOM click, not a mouse one)
      const ran = await Promise.all([H, Gp].map((P) => P.waitForFunction(() => Net.role && G && G.entities.length > 0 && G.t > 1, null, { timeout: 180000 }).then(() => true).catch(() => false)));
      const h = await H.evaluate(() => ({ v: VERSION, via: Net.lobby.via, role: Net.role, me: G.me, t: G.t })), g = await Gp.evaluate(() => ({ v: VERSION, via: Net.lobby.via, role: Net.role, me: G.me, t: G.t }));
      await H.waitForTimeout(15000); const g2 = await Gp.evaluate(() => G.t), h2 = await H.evaluate(() => ({ t: G.t, vis: document.visibilityState, waiting: Net.waiting, boot: !!G.boot, menu: !document.getElementById('menu').hidden, paused: G.paused }));
      const fps = await H.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / 3); }; requestAnimationFrame(f); }));
      say(`host ${JSON.stringify(h)} -> ${JSON.stringify(h2)}; guest ${JSON.stringify(g)} -> ${g2.toFixed(1)} s (15 s later); host page ${fps.toFixed(1)} frames/s here (software rendering on a loaded machine: the battle's clock follows the frames)`);
      ok(ran.every(Boolean) && h.via === 'p2p' && h.v === CV && g.v === CV && h.me !== g.me && h2.t > h.t + 1 && g2 > g.t + 1 && Math.abs(h2.t - g2) < 2 && !h2.waiting, `phone to phone: the battle starts and runs on both pages, the guest following the host (no game server)`);
    }
    ok(!H.errs.length && !Gp.errs.length, `no page errors${H.errs.concat(Gp.errs).slice(0, 2).join(' | ')}`);
    await H.ctx.close(); await Gp.ctx.close();
    for (const [WH, WG, hv, gv] of [[WO, WC, OV, CV], [WC, WO, CV, OV]]) {
      const x = await pair(WH, WG, 'p2p-' + hv, 'p2p-' + gv);
      const msg = await x.Gp.waitForFunction(() => (document.body.innerText.match(/[^\n]*different version[^\n]*/) || [null])[0], null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
      say(`${hv} host, ${gv} guest: "${msg}"`);
      ok(!!msg && /friend/.test(msg), `${hv} host, ${gv} guest, phone to phone: the guest is told its friend has a different version`);
      await x.H.ctx.close(); await x.Gp.ctx.close();
    }
    await b2.close();
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('package')) {
    head('package: portraits and the version in every build');
    const man = JSON.parse(fs.readFileSync(path.join(CAND, 'portraits/manifest.json'), 'utf8'));
    const files = [...new Set(Object.values(man.items).map((e) => e.file))].sort();
    const want = Object.fromEntries(files.map((f) => [f, E.sha256File(path.join(CAND, 'portraits', f))]));
    const mansha = E.sha256File(path.join(CAND, 'portraits/manifest.json'));
    const committed = cp.execFileSync('git', ['-C', CAND, 'ls-files', 'portraits'], { encoding: 'utf8' }).split('\n').filter((f) => /\.webp$/.test(f)).length;
    say(`manifest: ${Object.keys(man.items).length} entries naming ${files.length} files; ${committed} .webp committed under portraits/; manifest sha256 ${mansha.slice(0, 16)}`);
    ok(files.length === 115 && committed === 115, `115 portrait files named by the manifest and in the tree (${files.length}, ${committed})`);
    const cmp = (dir) => { const miss = [], diff = []; for (const f of files) { const q = path.join(dir, f); if (!fs.existsSync(q)) miss.push(f); else if (E.sha256File(q) !== want[f]) diff.push(f); }
      const m = fs.existsSync(path.join(dir, 'manifest.json')) && E.sha256File(path.join(dir, 'manifest.json')) === mansha; return { miss, diff, m }; };
    // The served web copy.
    {
      const got = {}; for (const f of files.concat(['manifest.json'])) { const r = await fetch(WC.base + 'portraits/' + f); got[f] = r.ok ? E.sha(Buffer.from(await r.arrayBuffer())) : null; }
      const bad = files.filter((f) => got[f] !== want[f]);
      ok(!bad.length && got['manifest.json'] === mansha, `web copy: all 115 portraits and the manifest served with the same SHA-256${bad.length ? ' (bad ' + bad.slice(0, 3).join() + ')' : ''}`);
    }
    // The owner build and the diagnostics build, in the artifact's folder layout: index.html with portraits/<path> beside it
    // (the other asset folders as published with earlier releases: linked from the tree).
    const builds = {};
    for (const kind of ['owner', 'diag']) {
      const dir = path.join(tmp, 'artifact-' + kind); fs.mkdirSync(dir);
      cp.execFileSync('python3', [path.join(CAND, 'scripts/build-single-file.py'), path.join(dir, 'index.html')].concat(kind === 'diag' ? ['--diag'] : []), { stdio: 'ignore' });
      fs.cpSync(path.join(CAND, 'portraits'), path.join(dir, 'portraits'), { recursive: true });
      for (const d of fs.readdirSync(CAND)) if (!fs.existsSync(path.join(dir, d)) && fs.statSync(path.join(CAND, d)).isDirectory() && !/^(\.|portraits$|server$|desktop$|tools$|docs$|art$)/.test(d)) fs.symlinkSync(path.join(CAND, d), path.join(dir, d));
      const c = cmp(path.join(dir, 'portraits'));
      const st = fs.statSync(path.join(dir, 'index.html'));
      builds[kind] = { dir, size: st.size, sha: E.sha256File(path.join(dir, 'index.html')) };
      ok(!c.miss.length && !c.diff.length && c.m, `${kind} build folder: index.html (${st.size} bytes, sha256 ${builds[kind].sha.slice(0, 16)}) with all 115 portraits and the manifest, same SHA-256`);
    }
    // Desktop: the copy the Windows and Mac apps package (desktop/scripts/prep.js, in the scratch tree).
    const dg = path.join(CAND, 'desktop/game');
    const prepOut = cp.execFileSync(process.execPath, [path.join(CAND, 'desktop/scripts/prep.js')], { cwd: path.join(CAND, 'desktop'), encoding: 'utf8' }).trim();
    const dpkg = JSON.parse(fs.readFileSync(path.join(CAND, 'desktop/package.json'), 'utf8'));
    cp.execFileSync('git', ['-C', CAND, 'checkout', '--', 'desktop/package.json']);   // (prep.js writes the app version into it: the scratch copy is put back)
    const dc = cmp(path.join(dg, 'portraits'));
    say(`desktop prep: "${prepOut}"; game/src/version.js VERSION ${E.version(dg)}; app version ${dpkg.version}`);
    ok(E.version(dg) === CV && dpkg.version === `2026.${12 * 100 + +CV.split('.')[2]}.${+(CV.split('.')[3] || 0)}`, `desktop copy carries ${CV} (app version ${dpkg.version})`);
    ok(!dc.miss.length && !dc.diff.length && dc.m, `desktop copy: all 115 portraits and the manifest, same SHA-256`);
    // Each starts a battle and reports the candidate version (the desktop copy served as the app's app:// scheme serves it).
    const WA = E.web(PORT + 3); await WA.listen();
    const run = async (root, tag, opt = {}) => {
      WA.root = root; WA.block = opt.block || null;
      const ctx = await context({ serviceWorkers: 'block' }); const p = await open(ctx, WA.base + 'index.html', tag); const got = [];
      p.on('response', (r) => { if (/\/portraits\/.+\.webp/.test(r.url()) && r.ok()) got.push(r.url()); });
      await battle(p); await p.evaluate(() => { __ps.setTab('build'); }); await p.waitForTimeout(3500);
      const st = await p.evaluate(() => ({ v: VERSION, build: window.RH_BUILD ? 'single-file' : 'web', diag: !!(window.RH_BUILD && RH_BUILD.diag), commit: window.RH_BUILD ? RH_BUILD.commit : '', imgs: [...document.querySelectorAll('#tabGrid .cameo img')].map((x) => ({ src: (x.currentSrc || x.src).replace(location.origin, ''), w: x.naturalWidth })) }));
      st.got = got.length; st.errs = p.errs; await ctx.close(); return st;
    };
    for (const [root, tag] of [[builds.owner.dir, 'owner build'], [builds.diag.dir, 'diagnostics build'], [dg, 'desktop copy']]) {
      const s = await run(root, tag);
      const pics = s.imgs.filter((x) => /portraits\//.test(x.src));
      say(`${tag}: VERSION ${s.v} (${s.build}${s.commit ? ', commit ' + s.commit : ''}, diag ${s.diag}); ${s.got} portraits loaded; ${pics.length} of ${s.imgs.length} structure cards show one`);
      ok(s.v === CV && s.diag === (tag === 'diagnostics build') && s.got > 0 && pics.length > 0 && pics.every((x) => x.w > 0) && !s.errs.length, `${tag}: a battle starts on ${s.v}, portraits shown${s.errs.length ? ': ' + s.errs[0] : ''}`);
    }
    // Missing portraits: the whole folder (manifest refused), then one picture the manifest names.
    const all = await run(builds.owner.dir, 'no portraits', { block: (u) => /^\/portraits\//.test(u) });
    ok(all.v === CV && all.got === 0 && all.imgs.length > 0 && all.imgs.every((x) => !/portraits\//.test(x.src) && x.w > 0) && !all.errs.length, `portraits/ missing: ${all.imgs.length} structure cards all show the production pictures, no errors`);
    const first = await run(builds.owner.dir, 'probe');
    const one = (first.imgs.find((x) => /portraits\//.test(x.src)) || {}).src;
    if (one) {
      const f = one.split('?')[0];
      const s = await run(builds.owner.dir, 'one missing', { block: (u) => u === f });
      const card = s.imgs.find((x) => x.src.split('?')[0] === f), others = s.imgs.filter((x) => x.src.split('?')[0] !== f);
      say(`one portrait missing (${f}): its card shows ${card ? card.src + ' width ' + card.w : 'another picture'}; the other ${others.length} cards fine: ${others.every((x) => x.w > 0)}`);
      ok(!s.errs.length && others.every((x) => x.w > 0), `one portrait file missing: the battle runs, no errors, the other cards unaffected`);
      ok(!card || card.w > 0, `one portrait file missing: its card falls back to a picture (${card ? 'the <img> stays on the missing portrait, ' + (card.w ? 'shown' : 'blank (no per-picture fallback)') : 'production picture'})`);
    }
    await WA.close();
    fs.rmSync(dg, { recursive: true, force: true });
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('saves')) {
    head(`saves: older games' saves in the candidate ${CV} (tools/sim/sniper-migration.js)`);
    const vs = FROM.map((f) => f.split('=')).map(([n, r]) => `${n}=${E.version(path.resolve(r))}`);
    say(`candidate ${CV}; older trees: ${vs.join(', ')}`);
    const r = cp.spawnSync(process.execPath, [path.join(TOOLS, 'tools/sim/sniper-migration.js'), CAND].concat(...FROM.map((f) => ['--from', f])), { encoding: 'utf8', timeout: 1800000 });
    process.stdout.write(r.stdout.split('\n').map((l) => '   | ' + l).join('\n') + '\n'); if (r.stderr) process.stdout.write(r.stderr.slice(-2000));
    ok(r.status === 0 && /\nPASS\s*$/.test(r.stdout), `sniper-migration.js on ${CV} with ${FROM.length} older trees: exit ${r.status}`);
  }

  if (SC) { SC.stop(); SO.stop(); for (const n of ['server-cand.log', 'server-old.log']) { say(`--- ${n}`); process.stdout.write(fs.readFileSync(path.join(tmp, n), 'utf8').split('\n').slice(0, 30).map((l) => '   | ' + l).join('\n') + '\n'); } }
  const refused = [].concat(...refusedAll);
  const hosts = {}; for (const u of refused) { const h = u.startsWith('ws ') ? 'ws ' + u.split('/')[2] : u.split('/')[2]; hosts[h] = (hosts[h] || 0) + 1; }
  say(`isolation: pages could reach only 127.0.0.1; refused by the test: ${JSON.stringify(hosts)}`);
  ok(!Object.keys(hosts).some((h) => /fly\.dev/.test(h)), 'no page tried the public game server');
  await b.close(); try { await WC.close(); await WO.close(); } catch (_) {}
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${fails ? `FAIL (${fails})` : 'PASS'}  [${new Date().toISOString()}]`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });

// Start, pressed only when the lobby is ready (Phase 2.15 A2, as rollback-rehearsal.js in 2.14 A1): the readiness check and the click
// happen in one task on the page (a timer, so a busy page never blocks the test), and what the lobby held at that moment is returned.
// Server lobby: connected, the server's ready (both players seated) and Start enabled. Phone to phone: connected with a guest.
async function startWhenReady(P, ms, p2p) {
  await P.evaluate((p2p) => {
    window.__rhStart = null; const t0 = performance.now();
    const tick = () => {
      const L = typeof Net !== 'undefined' && Net.lobby, b = document.querySelector('[data-on=start]:not([disabled])'), any = document.querySelector('[data-on=start]');
      const ready = !!L && (p2p ? !!(L.connected && L.guest) : !!(L.via === 'server' && L.connected && L.ready));
      if (!(ready && b)) { window.__rhStartLast = { via: L && L.via, connected: !!(L && L.connected), ready: !!(L && L.ready), guest: !!(L && L.guest), start: any ? (any.disabled ? 'disabled' : 'enabled') : 'none' }; setTimeout(tick, 50); return; }
      const st = { via: L.via, ready: !!L.ready, players: L.players, slots: (L.slots || []).map((x) => (x.ai ? 'ai' : x.name ? 'player' : 'open') + ':' + x.faction).join(', '), waitedMs: Math.round(performance.now() - t0) };
      b.click(); window.__rhStart = st;
    };
    setTimeout(tick, 0);
  }, !!p2p);
  try { await P.waitForFunction(() => window.__rhStart, null, { timeout: ms }); }
  catch (e) { throw new Error(`Start: the lobby never became ready in ${ms} ms; last seen ${JSON.stringify(await P.evaluate(() => window.__rhStartLast).catch(() => null))}`); }
  return P.evaluate(() => window.__rhStart);
}
