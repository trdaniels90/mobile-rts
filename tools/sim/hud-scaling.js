// The PC HUD's display scaling matrix (Phase 2.12): Windows display scaling (a CSS viewport of pixels / scale at that device
// pixel ratio) kept apart from the game's own Interface scale (Options: Auto, 100%, 125%, 150%; ui.js hudScale, Option C).
//   node tools/sim/hud-scaling.js <repo> <out dir> [--hud r4|r3] [--configs id,id] [--factions a,b] [--scales auto,100]
//                                  [--port N] [--shots all|key|none]
// Served over http (the portraits need it), WebGL as the browser gives it, every screen a fresh browser context at its own
// deviceScaleFactor, with screen = the viewport (a maximised window: Auto reads the screen).
// Per screen configuration and faction, one battle in the state the owner asked for:
//   - extended build lists: every structure of the faction that has room on the map, every General Rank choice taken (a superset
//     of any real game: more cards than a player can have), the faction's late tech;
//   - support powers available (every power ready);
//   - populated queues (structure, defence, infantry, vehicles, aircraft);
//   - maximum unit limits (every unit with a `max` at its limit: its card refuses);
//   - a mixed selection (one of every unit type the faction has, ordered, so RELEASE applies).
// Then, for each Interface scale (the setting applied as Options does: hudScale and the saved key):
//   - per tab: complete rows of cards in view (whole cards inside the grid's visible box at the top), all rows, card size, grid
//     height, the support powers row's height; every card scrolled into view and the topmost element at its centre (a click there
//     reaches it);
//   - real input on the longest tab: the mouse wheel over the grid until the final card is wholly in view, a real click on it
//     (the click lands on that card; production or the limit message follows); back to the top with the wheel; the sidebar's
//     down arrow clicked until the final card is wholly in view and clicked again;
//   - every sidebar button and support power, a Barracks' commands and the mixed selection's commands (RELEASE enabled) on
//     screen and not covered;
//   - an actual-size screenshot (the page at its deviceScaleFactor: 1280x720 at 1.5 is 1920x1080 pixels).
// The first wheel of each battle: the moment the loading card is gone, one wheel over the grid (first-wheel.js has the full test).
// Acceptance (owner, Phase 2.12): native 1920x1080 (CSS, DPR 1) keeps 3 complete rows at every internal scale, 150% included, on
// every tab with 3 rows or more; 1280x720 CSS at DPR 1.5 (a 1080p screen at Windows 150%) may have 2 complete rows if every card
// and command is reachable; the larger configurations (1440p, 4K, native or Windows-scaled) keep 3 or more. 1536x864 at 1.25
// (1080p at Windows 125%) and 1366x768 at 1 (a laptop) are measured and reported, their rows not judged (no owner criterion):
// reachability is.
// Writes <out>/matrix.json, matrix.csv, matrix.md and <out>/shots/*.png. Prints ok/BAD lines; ends PASS or FAIL.
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const argv = process.argv.slice(2), root = path.resolve(argv[0] || '.'), out = path.resolve(argv[1] || 'hud-scaling-out');
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const HUD = opt('hud', 'r4'), PORT = +opt('port', 0), SHOTS = opt('shots', 'key');
const CONFIGS = [
  // id, what it is, CSS width, height, DPR, rows criterion (3, 2 or null = reported only)
  ['n1080', 'native 1080p (1920x1080 at Windows 100%)', 1920, 1080, 1, 3],
  ['w720', '1080p screen at Windows 150%', 1280, 720, 1.5, 2],
  ['w864', '1080p screen at Windows 125%', 1536, 864, 1.25, null],
  ['l768', '1366x768 laptop at Windows 100%', 1366, 768, 1, null],
  ['n1440', 'native 1440p (2560x1440 at Windows 100%)', 2560, 1440, 1, 3],
  ['w1152', '1440p screen at Windows 125%', 2048, 1152, 1.25, 3],
  ['w1728', '4K screen at Windows 125%', 3072, 1728, 1.25, 3],
  ['w4k150', '4K screen at Windows 150%', 2560, 1440, 1.5, 3],
  ['n4k', 'native 4K (3840x2160 at Windows 100%)', 3840, 2160, 1, 3],
].filter((c) => !opt('configs') || opt('configs').split(',').includes(c[0]));
const FACS = (opt('factions') || 'allies,soviets,rebels').split(',');
const SCALES = HUD === 'r4' ? (opt('scales') || 'auto,100,125,150').split(',') : ['auto'];   // (the older HUDs have no Interface scale)
const TABS = ['build', 'defense', 'infantry', 'vehicles'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
let ok = true;
const check = (good, msg) => { ok = ok && good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };

// The battle's state (runs in the page).
function setup(fac) {
  const team = G.teams[G.me]; team.credits = 99999;
  let cy = buildingsOf(G.me).find((e) => e.type === 'cy');
  if (!cy) { const m = G.entities.find((e) => e.team === G.me && e.alive && e.def && e.def.deploys === 'cy'); m.alive = false; cy = addBuilding('cy', team, Math.floor(m.x / CELL) - 1, Math.floor(m.y / CELL) - 1); cy.buildT = 1; }
  // every General Rank choice (a superset: the longest lists a faction can show)
  const g = genOf(team); g.rank = 5; for (const n of genTree(team)) g.spent[n.id] = Math.max(1, g.spent[n.id] || 0);
  const mine = (k) => { const d = BUILD_DEFS[k]; return d && d.cost > 0 && !d.wall && !d.hidden && (!d.factions || d.factions.includes(team.faction)); };
  const plan = ['power', 'power', 'power', 'power', ...Object.keys(BUILD_DEFS).filter((k) => mine(k) && k !== 'power' && k !== 'cy')];
  const placed = [], skipped = [];
  for (const t of plan) { if (!mine(t)) continue; const at = __ps.aiFindSpot(team, t); if (!at) { skipped.push(t); continue; } const e = addBuilding(t, team, at.cx, at.cy); if (e) { e.buildT = 1; placed.push(t); } else skipped.push(t); }
  for (const k of Object.keys(team.powers || {})) team.powers[k] = 0;
  for (const t of G.teams) { t.isAI = false; t.auto = false; }
  for (const f of G.fog) if (f && f.fill) f.fill(1); G.shroudDirty = true;
  // maximum unit limits: every unit with a max, at its limit
  const atMax = [];
  for (const k of Object.keys(UNIT_DEFS)) { const d = UNIT_DEFS[k]; if (!d.max || !(d.factions || []).includes(team.faction) || !available(team, k)) continue; const n = unitMax(team, k); if (!isFinite(n)) continue; for (let i = 0; i < n; i++) addUnit(k, team, cy.x - 200 + i * 18, cy.y - 160); atMax.push(k + ' x' + n); }
  // a mixed selection: one of each unit type the faction can make (not ships, not limited ones), and two of the first tank; ordered
  const kinds = Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(team.faction) && !UNIT_DEFS[k].naval && !UNIT_DEFS[k].scripted && !UNIT_DEFS[k].max && UNIT_DEFS[k].cost > 0);
  const sel = []; kinds.forEach((k, i) => { const u = addUnit(k, team, cy.x + 140 + (i % 6) * 26, cy.y + 120 + Math.floor(i / 6) * 26); if (u) sel.push(u); });
  const tank = kinds.find((k) => UNIT_DEFS[k].cls === 'veh' && UNIT_DEFS[k].weapon); if (tank) sel.push(addUnit(tank, team, cy.x + 120, cy.y + 100));
  // populated queues (the producers exist now)
  const q = [];
  for (const k of kinds) { const d = UNIT_DEFS[k]; if (!available(team, k)) continue; const cat = catOf(k); if ((team.queues[cat] || []).length >= 3) continue; const r = __ps.startProduction(team, k); if (r !== 'place' && r !== 'busy' && r !== 'full' && r !== 'limit') q.push(k); }
  const st = Object.keys(BUILD_DEFS).find((k) => mine(k) && catOf(k) === 'structure' && available(team, k)), df = Object.keys(BUILD_DEFS).find((k) => mine(k) && catOf(k) === 'defense' && available(team, k));
  for (const k of [st, df]) if (k) { __ps.startProduction(team, k); q.push(k); }
  G.paused = false;
  window.__mix = sel.filter((u) => u && u.alive);
  return { placed: placed.length, skipped, atMax, queued: q.length, mixed: window.__mix.length, powers: Object.keys(team.powers || {}).length };
}

(async () => {
  fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
  const srv = http.createServer((rq, r) => { const f = path.join(root, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html' + (HUD === 'r4' ? '' : '?hud=' + HUD);
  const b = await chromium.launch();
  const rows = [], firstWheels = [];
  let ci = 0;
  for (const [id, what, vw, vh, dpr, need] of CONFIGS) for (const [fi, fac] of FACS.entries()) {
    const first = SCALES[(ci + fi) % SCALES.length];
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, screen: { width: vw, height: vh }, deviceScaleFactor: dpr });
    await ctx.route(/fonts\.(googleapis|gstatic)|supabase\.co|fly\.dev/, (r) => r.abort());
    await ctx.addInitScript((v) => { try { localStorage.setItem('rh-hud-scale', v); } catch (_) {} }, first);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 90000 });
    await p.evaluate((fac) => { __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: fac === 'soviets' ? 'allies' : 'soviets', ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); }, fac);
    await p.waitForTimeout(300);
    const S = await p.evaluate(`(${setup.toString()})(${JSON.stringify(fac)})`);
    // (No tab switch before the first wheel: the battle's own first tab, as a player has it. A tab switched by script while the card is
    // up is applied at the HUD's next tick, every 6 frames, which on a loaded software-rendered machine can come after the card has
    // gone: the new tab's grid then starts at its own scroll position and a wheel given to the old grid is undone. That was this
    // test's own doing in its first version, not a player's path. Rebuilds of the grid during the wheel are counted.)
    await p.evaluate(() => { G.selection = []; window.__rb = 0; new MutationObserver(() => window.__rb++).observe(document.getElementById('tabGrid'), { childList: true }); });
    // ---- the first wheel, the moment the loading card is gone ----
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 120000, polling: 50 });
    const pre = await p.evaluate(() => { const g = document.getElementById('tabGrid'), r = g.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + Math.min(r.height / 2, 150), top = document.elementFromPoint(x, y);
      return { x, y, over: g.scrollHeight - g.clientHeight, z: __ps.cam.z, onGrid: !!top && g.contains(top), tab: __ps.tab, rb: __rb }; });
    await p.mouse.move(pre.x, pre.y); await p.mouse.wheel(0, 200); await p.waitForTimeout(600);
    const post = await p.evaluate(() => ({ top: Math.round(document.getElementById('tabGrid').scrollTop), z: __ps.cam.z, rb: __rb }));
    // (not scrolled after 0.6 s: late or lost? Watched 3 s more, no further input; a late scroll is reported as such and still fails)
    if (pre.over > 0 && !post.top) post.late = await p.evaluate(async () => { const g = document.getElementById('tabGrid'); for (let i = 0; i < 30; i++) { if (g.scrollTop > 0) return Math.round(performance.now()) && i * 100 + 100; await new Promise((r) => setTimeout(r, 100)); } return null; });
    const fw = { config: id, fac, scale: first, tab: pre.tab, overflow: pre.over, onGrid: pre.onGrid, scrolled: post.top, zoomed: post.z !== pre.z, rebuilds: post.rb - pre.rb, late: post.late, ok: pre.onGrid && (pre.over <= 0 || post.top > 0) && post.z === pre.z };
    firstWheels.push(fw);
    check(fw.ok, `${id} ${fac} (Interface scale ${first} at load, ${pre.tab} tab): the first wheel over the grid as the loading card goes scrolls it (${post.top} px of ${pre.over}${fw.rebuilds ? `; the grid rebuilt ${fw.rebuilds} times meanwhile` : ''}${post.late !== undefined ? (post.late ? `; it scrolled ${post.late} ms later` : '; still not scrolled 3 s later') : ''}) and does not zoom the battlefield`);
    await p.waitForTimeout(1200);
    const tabCards = {};
    for (const t of TABS) { await p.evaluate((t) => __ps.setTab(t), t); await p.waitForFunction((t) => __ps.tab === t && document.querySelectorAll('#tabGrid .cameo').length > 0, t, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(250); tabCards[t] = await p.evaluate(() => document.querySelectorAll('#tabGrid .cameo').length); }
    const longTab = Object.entries(tabCards).sort((a, b2) => b2[1] - a[1])[0][0];
    for (const sc of SCALES) {
      const tag = `${id} ${vw}x${vh}@${dpr} ${fac} scale ${sc}`;
      await p.evaluate((sc) => { try { localStorage.setItem('rh-hud-scale', sc); } catch (_) {} if (__ps.setHudScale) __ps.setHudScale(sc); }, sc);
      await p.waitForTimeout(700);
      const K = await p.evaluate(() => { const sb = document.getElementById('sidebar').getBoundingClientRect(); return { hk: getComputedStyle(document.documentElement).getPropertyValue('--hk') || '-', sbw: Math.round(sb.width), hud4: document.body.classList.contains('hud4') }; });
      const per = {};
      for (const t of TABS) {
        await p.evaluate((t) => __ps.setTab(t), t);
        await p.waitForFunction((t) => __ps.tab === t && document.querySelectorAll('#tabGrid .cameo').length > 0, t, { timeout: 15000 }).catch(() => {});
        await p.waitForTimeout(300);
        per[t] = await p.evaluate(() => {
          const g = document.getElementById('tabGrid'); g.scrollTop = 0;
          const gr = g.getBoundingClientRect(), top = gr.top + g.clientTop, bot = top + g.clientHeight, cards = [...g.querySelectorAll('.cameo')];
          const inside = (r, y0, y1) => r.top >= y0 - 1 && r.bottom <= y1 + 1;
          const rowsAll = new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top + g.scrollTop)));
          const full = new Set(cards.filter((c) => inside(c.getBoundingClientRect(), top, bot)).map((c) => Math.round(c.getBoundingClientRect().top)));
          const c0 = cards[0] ? cards[0].getBoundingClientRect() : { width: 0, height: 0 };
          const unreachable = [];
          for (const c of cards) {
            c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            const r = c.getBoundingClientRect(), gr2 = g.getBoundingClientRect(), t0 = gr2.top + g.clientTop, t1 = t0 + g.clientHeight, hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            if (!(inside(r, t0, t1) && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.top >= -1 && hit && (hit === c || c.contains(hit)))) unreachable.push(c.dataset.type + (hit && hit !== c && !c.contains(hit) ? ' covered by ' + (hit.id || hit.className || hit.tagName) : ' not wholly in view'));
          }
          g.scrollTop = 0;
          const pr = document.getElementById('powerRow');
          return { cards: cards.length, rows: rowsAll.size, full: full.size, cardW: Math.round(c0.width), cardH: Math.round(c0.height), gridH: g.clientHeight, powH: pr && !pr.hidden ? Math.round(pr.getBoundingClientRect().height) : 0, pow: pr ? pr.querySelectorAll('.cameo').length : 0, unreachable };
        });
      }
      // ---- real input on the longest tab ----
      await p.evaluate((t) => __ps.setTab(t), longTab); await p.waitForTimeout(500);
      await p.evaluate(() => { window.__sp = []; if (!window.__spOn) { window.__spOn = 1; const o = window.startProduction; window.startProduction = function (t, k) { const r = o.apply(this, arguments); window.__sp.push([k, r]); return r; }; } });   // (a card's click calls the global startProduction: its answer, whatever it is, shows the click worked)
      await p.evaluate(() => { window.__clk = []; if (!window.__clkOn) { window.__clkOn = 1; document.addEventListener('click', (e) => { const c = e.target.closest && e.target.closest('.cameo'); window.__clk.push(c ? c.dataset.type : (e.target.id || e.target.className || e.target.tagName)); }, true); } });
      const lastInView = () => p.evaluate(() => { const g = document.getElementById('tabGrid'), cs = [...g.querySelectorAll('.cameo')], l = cs[cs.length - 1], r = l.getBoundingClientRect(), gr = g.getBoundingClientRect(), t0 = gr.top + g.clientTop;
        return { type: l.dataset.type, inView: r.top >= t0 - 1 && r.bottom <= t0 + g.clientHeight + 1, x: r.left + r.width / 2, y: r.top + r.height / 2, top: g.scrollTop }; });
      const qsig = () => p.evaluate(() => { const t = G.teams[G.me]; return JSON.stringify([Object.fromEntries(Object.entries(t.queues).map(([k, v]) => [k, Array.isArray(v) ? v.length : v ? v.type : null])), G.place ? 1 : 0]); });
      const gb = await p.evaluate(() => { const r = document.getElementById('tabGrid').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + Math.min(60, r.height / 2) }; });
      await p.mouse.move(gb.x, gb.y);
      let L = await lastInView(), wheels = 0;
      while (!L.inView && wheels < 40) { await p.mouse.wheel(0, 120); wheels++; await p.waitForTimeout(150); L = await lastInView(); }
      await p.waitForTimeout(300); L = await lastInView();
      await p.evaluate(() => { window.__sp = []; }); let q0 = await qsig(); await p.mouse.click(L.x, L.y); await p.waitForTimeout(250);
      let clk = await p.evaluate(() => window.__clk.slice()), q1 = await qsig(), sp = await p.evaluate(() => window.__sp.slice());
      const answer = (type) => { const a = sp.find(([k]) => k === type); return a ? String(a[1]) : null; };
      const wheelRes = { wheels, reached: L.inView, clicked: clk.includes(L.type), changed: q0 !== q1, answer: answer(L.type) };
      await p.keyboard.press('Escape'); await p.mouse.click(5, 5, { button: 'right' }).catch(() => {});   // (placing called off, if the last card was a structure)
      // back to the top with the wheel, then the arrows
      await p.mouse.move(gb.x, gb.y); for (let i = 0; i < 40 && (await lastInView()).top > 0; i++) { await p.mouse.wheel(0, -200); await p.waitForTimeout(120); }
      const backTop = (await lastInView()).top;
      const down = await p.evaluate(() => { const d = [...document.querySelectorAll('.sb-arrows [data-scroll]')].find((x) => +x.dataset.dir > 0 && x.offsetParent); if (!d) return null; const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      let arrows = 0; L = await lastInView();
      while (down && !L.inView && arrows < 30) { await p.mouse.click(down.x, down.y); arrows++; await p.waitForTimeout(450); L = await lastInView(); }
      await p.evaluate(() => { window.__clk = []; window.__sp = []; }); q0 = await qsig(); await p.mouse.click(L.x, L.y); await p.waitForTimeout(250);
      clk = await p.evaluate(() => window.__clk.slice()); q1 = await qsig(); sp = await p.evaluate(() => window.__sp.slice());
      const arrowRes = { arrows, reached: L.inView, clicked: clk.includes(L.type), changed: q0 !== q1, answer: answer(L.type), backTop };
      await p.keyboard.press('Escape');
      const lastAtLimit = await p.evaluate((t) => { const d = UNIT_DEFS[t]; return !!(d && d.max) || !available(G.teams[G.me], t); }, L.type).catch(() => false);
      // ---- commands ----
      const reach = (sel) => p.evaluate((sel) => {
        const bad = [], seen = [];
        for (const e of document.querySelectorAll(sel)) {
          const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.hidden || getComputedStyle(e).visibility === 'hidden') continue;
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), name = e.dataset.act || e.id || e.dataset.tab || e.dataset.type || (e.textContent || '').trim().slice(0, 12);
          seen.push(name + (e.disabled ? '(off)' : ''));
          if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || !hit || !(hit === e || e.contains(hit))) { const h = hit && hit.closest('button'); bad.push(name + (hit && hit !== e && !e.contains(hit) ? ' covered by ' + (h ? h.dataset.act || h.id : hit.id || hit.className) : ' off screen')); }
        }
        return { seen, bad };
      }, sel);
      const side = await reach('#sidebar button:not(#tabGrid .cameo), #powerRow .cameo');
      await p.evaluate(() => { G.selection = [buildingsOf(G.me).find((e) => e.type === 'barracks' || e.type === 'factory')].filter(Boolean); });
      await p.waitForFunction(() => document.querySelector('#cmdStrip:not([hidden]) button[data-act="rally"]'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(300);
      const bld = await reach('#cmdStrip button');
      await p.evaluate(() => { const us = window.__mix.filter((u) => u.alive); G.selection = us; const cy = buildingsOf(G.me).find((e) => e.type === 'cy') || us[0]; commandMove(us, cy.x + 200, cy.y + 260); });
      await p.waitForFunction(() => document.querySelector('#cmdStrip:not([hidden]) button[data-act="stop"]'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(1300);
      const mix = await reach('#cmdStrip button');
      const relOn = await p.evaluate(() => { const r = document.querySelector('#cmdStrip button[data-act="release"]'); return r ? !r.disabled : null; });
      const shotName = `${HUD}-${id}-${fac}-${sc}.png`;
      if (SHOTS === 'all' || (SHOTS === 'key' && (fac === 'soviets' || id === 'n1080' || id === 'w720'))) await p.screenshot({ path: path.join(out, 'shots', shotName) });
      // RELEASE with the real mouse (the mixed selection was ordered, so it can be released: every releasable unit handed back),
      // then one fresh unit nobody ordered: RELEASE shown, disabled and still not covered.
      const relAt = await p.evaluate(() => { const r = document.querySelector('#cmdStrip button[data-act="release"]'); if (!r || r.disabled) return null; const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, n: window.__mix.filter((u) => u.alive && releasable(u)).length }; });
      let relWorks = null;
      if (relAt) { await p.mouse.move(relAt.x, relAt.y); await p.mouse.click(relAt.x, relAt.y); await p.waitForTimeout(400); relWorks = { before: relAt.n, after: await p.evaluate(() => window.__mix.filter((u) => u.alive && releasable(u)).length) }; }
      await p.evaluate(() => { const t = G.teams[G.me], m = window.__mix.find((u) => u.alive && u.cls === 'veh' && u.def.weapon) || window.__mix[0], u = addUnit(m.type, t, m.x + 30, m.y + 30); G.selection = [u]; });
      await p.waitForFunction(() => document.querySelector('#cmdStrip:not([hidden]) button[data-act="release"]:disabled'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(1300);
      const single = await reach('#cmdStrip button');
      const relOff = await p.evaluate(() => { const r = document.querySelector('#cmdStrip button[data-act="release"]'); if (!r) return null; const b = r.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { disabled: r.disabled, uncovered: !!hit && (hit === r || r.contains(hit)) }; });
      if (SHOTS !== 'none' && HUD !== 'r4' && fac === FACS[0]) await p.screenshot({ path: path.join(out, 'shots', `${HUD}-${id}-${fac}-${sc}-release-off.png`) });
      await p.evaluate(() => { G.selection = []; });
      // ---- judgement ----
      const rowsOk = need === null ? null : TABS.every((t) => per[t].full >= Math.min(per[t].rows, need));
      const unr = TABS.flatMap((t) => per[t].unreachable.map((u) => t + ':' + u));
      const cmdBad = [...side.bad.map((x) => 'sidebar ' + x), ...bld.bad.map((x) => 'building ' + x), ...mix.bad.map((x) => 'mixed ' + x), ...single.bad.map((x) => 'single ' + x)];
      const relOk = relOn === true && !!relWorks && relWorks.before > 0 && relWorks.after === 0 && !!relOff && relOff.disabled && relOff.uncovered;
      const inputOk = wheelRes.reached && wheelRes.clicked && arrowRes.reached && arrowRes.clicked && wheelRes.answer !== null && arrowRes.answer !== null && backTop === 0;
      const row = { hud: HUD, config: id, what, css: `${vw}x${vh}`, dpr, physical: `${Math.round(vw * dpr)}x${Math.round(vh * dpr)}`, faction: fac, scale: sc, hk: K.hk.trim(), sidebarW: K.sbw,
        cardW: per[longTab].cardW, cardH: per[longTab].cardH, gridH: per[longTab].gridH, powH: per[longTab].powH, powers: per[longTab].pow,
        rows: Object.fromEntries(TABS.map((t) => [t, `${per[t].full}/${per[t].rows}`])), cards: Object.fromEntries(TABS.map((t) => [t, per[t].cards])), longTab,
        need, rowsOk, unreachable: unr, cmdBad, release: relOn, releaseClick: relWorks, releaseOff: relOff, wheel: wheelRes, arrow: arrowRes, lastAtLimit, inputOk, mixedN: S.mixed, atMax: S.atMax, shot: fs.existsSync(path.join(out, 'shots', shotName)) ? shotName : '' };
      row.pass = rowsOk !== false && !unr.length && !cmdBad.length && inputOk && relOk;
      rows.push(row);
      check(rowsOk !== false, `${tag} (--hk ${row.hk}, sidebar ${K.sbw} px, cards ${row.cardW}x${row.cardH}): complete rows ${TABS.map((t) => t + ' ' + row.rows[t]).join(', ')}; grid ${row.gridH} px, powers row ${row.powH} px${need === null ? ' (reported only)' : `; needs ${need} where a tab has that many`}`);
      check(!unr.length, `${tag}: every card of every tab (${TABS.map((t) => per[t].cards).join('+')}) scrolled into view and clickable${unr.length ? ' (not: ' + unr.join(', ') + ')' : ''}`);
      check(inputOk, `${tag}: real input on ${longTab}: final card ${L.type} reached by ${wheelRes.wheels} wheel steps (${wheelRes.reached}), clicked (${wheelRes.clicked}; the game answered ${wheelRes.answer}${wheelRes.changed ? ', queues changed' : ''}); back to the top by wheel (${backTop}); ${arrowRes.arrows} down-arrow clicks (${arrowRes.reached}), clicked (${arrowRes.clicked}; ${arrowRes.answer})`);
      check(!cmdBad.length, `${tag}: commands on screen and not covered: sidebar ${side.seen.length}, building ${bld.seen.length}, mixed selection of ${S.mixed} ${mix.seen.length}, one unit ${single.seen.length}${cmdBad.length ? ' (not: ' + cmdBad.join(', ') + ')' : ''}`);
      check(relOk, `${tag}: RELEASE enabled for the ordered mixed selection (${relOn}), a real click releases them (${relWorks ? relWorks.before + ' -> ' + relWorks.after : 'not clicked'}); for one unit nobody ordered it is disabled (${relOff && relOff.disabled}) and not covered (${relOff && relOff.uncovered})`);
    }
    if (errs.length) check(false, `${id} ${fac}: page errors ${errs.slice(0, 3).join(' | ')}`);
    console.log(`  state ${id} ${fac}: ${JSON.stringify(S)}; cards per tab ${JSON.stringify(tabCards)}`);
    await ctx.close();
    ci++;
  }
  await b.close(); srv.close();
  // ---- the matrix ----
  fs.writeFileSync(path.join(out, 'matrix.json'), JSON.stringify({ hud: HUD, rows, firstWheels }, null, 1));
  const H = ['hud', 'config', 'css', 'dpr', 'physical', 'faction', 'scale', 'hk', 'sidebarW', 'cardW', 'cardH', 'gridH', 'powH', 'build', 'defense', 'infantry', 'vehicles', 'longTab', 'need', 'rowsOk', 'allCardsReachable', 'commandsOk', 'release', 'wheelSteps', 'arrowClicks', 'inputOk', 'pass', 'shot'];
  const cells = (r) => [r.hud, r.config, r.css, r.dpr, r.physical, r.faction, r.scale, r.hk, r.sidebarW, r.cardW, r.cardH, r.gridH, r.powH, ...TABS.map((t) => r.rows[t]), r.longTab, r.need === null ? 'reported' : r.need, r.rowsOk === null ? 'n/a' : r.rowsOk ? 'PASS' : 'FAIL', r.unreachable.length ? 'FAIL' : 'PASS', r.cmdBad.length ? 'FAIL' : 'PASS', (r.release ? 'on' : 'NO') + (r.releaseClick ? ` ${r.releaseClick.before}->${r.releaseClick.after}` : ' noclick') + (r.releaseOff ? (r.releaseOff.disabled && r.releaseOff.uncovered ? ' off-ok' : ' off-BAD') : ' off-missing'), r.wheel.wheels, r.arrow.arrows, r.inputOk ? 'PASS' : 'FAIL', r.pass ? 'PASS' : 'FAIL', r.shot];
  fs.writeFileSync(path.join(out, 'matrix.csv'), [H.join(','), ...rows.map((r) => cells(r).map((c) => /[,"]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(','))].join('\n') + '\n');
  const md = ['| ' + H.join(' | ') + ' |', '|' + H.map(() => '---').join('|') + '|', ...rows.map((r) => '| ' + cells(r).join(' | ') + ' |')];
  md.push('', 'Rows: complete rows in view / all rows of the tab, at the top of the grid. need: complete rows required where the tab has that many (owner, Phase 2.12); "reported": no criterion.', '',
    'First wheel after load: ' + firstWheels.map((f) => `${f.config} ${f.fac} ${f.scale}: ${f.ok ? 'ok' : 'FAIL'} (${f.scrolled}/${f.overflow})`).join('; '));
  fs.writeFileSync(path.join(out, 'matrix.md'), md.join('\n') + '\n');
  console.log(`matrix: ${rows.length} rows, ${rows.filter((r) => r.pass).length} pass, ${rows.filter((r) => !r.pass).length} fail; first wheels ${firstWheels.filter((f) => f.ok).length}/${firstWheels.length}`);
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
