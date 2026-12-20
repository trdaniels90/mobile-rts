// The PC HUD's release audit (Phase 2.9, 2026-12-19): node tools/sim/pc-hud-audit.js <repo>
// 1. The portraits: every manifest entry's file exists and is final; every unit and structure a faction can make has its own
//    portrait (none falls back to another faction's or to the old cameo).
// 2. In the browser (?hud=r4), per faction: every card of every production tab shows its portrait, loaded.
// 3. Interface scale: the setting kept over a reload; Auto by screen and Windows display scaling (device pixel ratio) and by
//    browser zoom; recalculated on a window resize (as full screen does); the sidebar held to 22% of the width above 100%.
// Ends PASS or FAIL.
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const root = path.resolve(process.argv[2] || '.');
let fails = 0, passes = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (ok) passes++; else fails++; };

// 1. The manifest against the game's own lists
{
  console.log('\n== 1. Portraits ==');
  const M = JSON.parse(fs.readFileSync(path.join(root, 'portraits/manifest.json'), 'utf8')), items = M.items;
  const missing = Object.values(items).filter((e) => !fs.existsSync(path.join(root, 'portraits', e.file)));
  const notFinal = Object.entries(items).filter(([, e]) => e.src && e.src !== 'final').map(([k, e]) => k + ':' + e.src);
  check(!missing.length, `every manifest entry's file exists (${Object.keys(items).length} entries${missing.length ? '; missing ' + missing.map((e) => e.file).join(', ') : ''})`);
  check(!notFinal.length, `every entry is final art${notFinal.length ? ': not ' + notFinal.join(', ') : ''}`);
  const headless = require(root + '/server/headless.js'), ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const need = JSON.parse(run(`JSON.stringify((() => { const o = {}; for (const f of ['allies', 'soviets', 'rebels']) {
      const u = Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(f) && !UNIT_DEFS[k].scripted && UNIT_DEFS[k].cost > 0 && (!UNIT_DEFS[k].gen || (GEN_TREE[f] || []).some((n) => n.unit === k)));   // (a General Rank unit only while its choice is in the tree: the Scout Marksman left it, Phase 2.6)
      const b = Object.keys(BUILD_DEFS).filter((k) => (BUILD_DEFS[k].factions || ['allies', 'soviets', 'rebels']).includes(f) && BUILD_DEFS[k].cost > 0 && !BUILD_DEFS[k].wall && !BUILD_DEFS[k].hidden);
      o[f] = u.concat(b); } return o; })())`));
  check(run(`!(GEN_TREE.allies || []).some((n) => n.unit === 'marksman') && !UNIT_DEFS.marksman`) && !items['allies/marksman'], 'the Scout Marksman is removed: not in the Allied tree, no unit, off the portrait roster (Phase 2.4/2.6; removed from the game in 2026.12.18, kept removed by the owner for release candidate 2.10)');
  let total = 0;
  for (const f of Object.keys(need)) {
    const own = need[f].filter((k) => items[f + '/' + k]), shared = need[f].filter((k) => !items[f + '/' + k] && items['any/' + k]), none = need[f].filter((k) => !items[f + '/' + k] && !items['any/' + k]);
    total += own.length + shared.length;
    check(!none.length, `${f}: ${need[f].length} buildable types, ${own.length} with their own portrait${shared.length ? ', ' + shared.length + ' shared (any/)' : ''}${none.length ? '; NONE for ' + none.join(', ') : ''}`);
  }
  const finals = Object.keys(items).filter((k) => !/-tile$/.test(k)).length;
  console.log(`  roster: ${finals} portraits (plus ${Object.keys(items).length - finals} close crops for tiles); buildable types covered ${total}`);
  check(finals === 96, `the roster: 96 portraits (${finals})`);
}

const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
(async () => {
  const { chromium } = require('playwright');
  const srv = http.createServer((rq, r) => { const f = path.join(root, decodeURIComponent(rq.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/index.html?hud=r4';
  const src = fs.readFileSync(path.join(root, 'tools/sim/pc-hud-review.js'), 'utf8'), setupSrc = src.slice(src.indexOf('function setup(arg)'), src.indexOf('async function open('));
  const b = await chromium.launch();
  const page = async (o = {}) => {
    const ctx = await b.newContext({ viewport: { width: o.w || 1920, height: o.h || 1080 }, deviceScaleFactor: o.dpr || 1, screen: { width: o.sw || o.w || 1920, height: o.sh || o.h || 1080 } });
    await ctx.route(/fonts\.|supabase\.co|fly\.dev/, (r) => r.abort());
    if (o.scale) await ctx.addInitScript((v) => { if (!sessionStorage.getItem('set')) { localStorage.setItem('rh-hud-scale', v); sessionStorage.setItem('set', '1'); } }, o.scale);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
    await p.goto(url); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    return { p, ctx };
  };
  const state = (p) => p.evaluate(() => { const sb = document.getElementById('sidebar'); return { hk: +getComputedStyle(document.documentElement).getPropertyValue('--hk') || 1, sbw: sb ? Math.round(sb.getBoundingClientRect().width) : 0, w: innerWidth, h: innerHeight, label: (document.getElementById('hudScaleBtn') || {}).textContent || '' }; });
  const battle = async (p, fac) => { await p.evaluate((fac) => { __ps.startGame(7, [{ faction: fac, ally: 0, ai: false }, { faction: fac === 'soviets' ? 'allies' : 'soviets', ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); }, fac);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 120000 }); await p.evaluate(new Function('fac', setupSrc + '; return setup({ fac });'), fac); await p.waitForTimeout(1500); };

  // 2. Every card of every tab, each faction
  console.log('\n== 2. Cards in the browser ==');
  for (const fac of ['allies', 'soviets', 'rebels']) {
    const { p, ctx } = await page();
    await battle(p, fac);
    const r = { cards: 0, bad: [] };
    for (const tab of ['build', 'defense', 'infantry', 'vehicles']) {
      await p.evaluate((t) => __ps.setTab(t), tab); await p.waitForTimeout(1200);
      const o = await p.evaluate(async (fac) => { const g = document.getElementById('tabGrid'), out = []; g.scrollTop = 0; await new Promise((r) => setTimeout(r, 100));
        for (const c of g.querySelectorAll('.cameo')) { const im = c.querySelector('img'), t = c.dataset.type || ''; if (/^(pw|as|wl):/.test(t)) continue;
          if (im && !im.complete) await new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 3000); });
          const ok = !!im && /portraits\//.test(im.getAttribute('src') || '') && (im.getAttribute('src').includes(fac + '/') || im.getAttribute('src').includes('any/')) && im.naturalWidth > 0;
          out.push([t, ok, im ? (im.getAttribute('src') || '').slice(0, 40) : '']); } return out; }, fac);
      r.cards += o.length; for (const x of o) if (!x[1]) r.bad.push(tab + ':' + x[0] + ' ' + x[2]);
    }
    check(r.cards > 10 && !r.bad.length && !p.errs.length, `${fac}: ${r.cards} cards, each its own faction's portrait, loaded${r.bad.length ? '; wrong: ' + r.bad.join(', ') : ''}${p.errs.length ? '; page errors ' + p.errs.slice(0, 2).join(' | ') : ''}`);
    await ctx.close();
  }

  // 3. Interface scale
  console.log('\n== 3. Interface scale ==');
  {
    // (Phase 2.12: on a 1080p or 1440p window the factor now also stops where three complete rows of cards would no longer fit,
    // ui.js SB_TALL, 1.2 there; so the reload check is made on a 4K window, where 150% and 125% are both had in full, and the
    // resize sequence is checked against the two limits: expK mirrors ui.js hudScaleK.)
    const expK = (k, w, h) => { const sbw = Math.min(420, Math.max(262, 0.28 * h)), hu = Math.min(1.4, Math.max(0.86, 0.000926 * h)), rel = Math.max(sbw / (0.28 * h), hu / (0.000926 * h)); return Math.max(1, Math.min(k, 0.22 * w / sbw, rel <= 1.2 ? 1.2 / rel : Infinity)); };
    const { p, ctx } = await page({ scale: '150', w: 3840, h: 2160 });
    const s1 = await state(p);
    await p.evaluate(() => { localStorage.setItem('rh-hud-scale', '125'); }); await p.reload(); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    const s2 = await state(p);
    check(s1.hk > 1.3 && /150%/.test(s1.label) && Math.abs(s2.hk - 1.25) < 0.01 && /125%/.test(s2.label), `the setting is kept over a reload (150%: k ${s1.hk}, then 125% set and reloaded: k ${s2.hk}, "${s2.label}")`);
    await battle(p, 'allies');
    const seq = [];
    for (const [w, h] of [[1920, 1080], [2560, 1440], [1280, 720], [3840, 2160], [1920, 1080]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); seq.push(Object.assign({ at: w + 'x' + h }, await state(p))); }
    check(seq.every((s) => (s.sbw <= Math.ceil(0.22 * s.w) + 1 || s.hk <= 1) && Math.abs(s.hk - Math.round(expK(1.25, s.w, s.h) * 1000) / 1000) < 0.002) && seq[0].hk === seq[4].hk && seq[3].hk === 1.25 && seq[1].hk < 1.25 && seq[2].hk < 1.25,
      `recalculated on every resize, full screen included (125%): ${seq.map((s) => `${s.at} k ${s.hk} sidebar ${s.sbw}px (${Math.round(s.sbw / s.w * 100)}%)`).join('; ')}`);
    check(!p.errs.length, 'no page errors');
    await ctx.close();
  }
  for (const [lbl, o, want] of [['1080p screen, Windows 100%', { w: 1920, h: 1080, dpr: 1 }, 1], ['1440p screen, Windows 100%', { w: 2560, h: 1440, dpr: 1 }, 1], ['4K screen, Windows 100%', { w: 3840, h: 2160, dpr: 1 }, 1.25],
    ['4K screen, Windows 150% (2560x1440 at 1.5)', { w: 2560, h: 1440, dpr: 1.5 }, 1], ['4K screen, Windows 125% (3072x1728 at 1.25)', { w: 3072, h: 1728, dpr: 1.25 }, 1],
    ['1080p screen, browser zoom 125% (1536x864 at 1.25)', { w: 1536, h: 864, sw: 1536, sh: 864, dpr: 1.25 }, 1]]) {
    const { p, ctx } = await page(Object.assign({ scale: 'auto' }, o));
    const s = await state(p);
    check(Math.abs(s.hk - want) < 0.01 && new RegExp('Auto \\(' + Math.round(want * 100) + '%\\)').test(s.label), `Auto, ${lbl}: k ${s.hk} ("${s.label}"), expected ${want}`);
    await ctx.close();
  }
  console.log(`\n${passes} passed, ${fails} failed`);
  console.log(fails ? 'FAIL' : 'PASS');
  await b.close(); process.exit(fails ? 1 : 0);
})();
