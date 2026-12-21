// Interface scale transparency (Phase 2.13, owner): node tools/sim/hud-scale-label.js <repo> <out> [--port N] [--configs n1080,w720]
//   [--shots none]
// The Options label shows the effective scale where the screen holds the factor below the setting ("150% · 120% effective"; tooltip "150% requested, 120% effective: limited by this window's height"),
// and ui.js hudScaleInfo() reports { requested, requestedK, effective, limitedBy, hud4, css, dpr }. Three variables kept apart:
//   - Windows display scaling: the CSS viewport and DPR the browser is given (screen = viewport: a maximised window);
//   - the browser's DPR alone: the same CSS size at another DPR (1920x1080 at 1, 1.5 and 2);
//   - the game's Interface scale (Auto, 100, 125, 150), set as Options does.
// Per configuration, one late battle (hud-scaling.js's setup: every structure, every General Rank choice, full queues) and per scale:
// --hk, hudScaleInfo, the label, and the card size on the longest tab, checked against the Phase 2.12 matrix
// (p212 hud evidence hud4-scaling-matrix.md: factors and card sizes, which this phase must not change) where the configuration was
// in it, else against the factor formula (mirror of ui.js hudScaleCalc, as pc-hud-audit uses). Then: the label follows a resize with
// Options open, a change of DPR alone (CDP Emulation, same CSS size) and a click on the button; phones and HUD3 show no button;
// actual-size screenshots of Options and of the battle at 150%. Writes <out>/label-matrix.json/.md and <out>/shots. Ends PASS or FAIL.
'use strict';
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), http = require('http');
const argv = process.argv.slice(2), root = path.resolve(argv[0] || '.'), out = path.resolve(argv[1] || 'hud-scale-label-out');
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const PORT = +opt('port', process.env.TEST_PORT || 0), SHOTS = opt('shots', 'key');
// id, what, CSS w, h, DPR, Phase 2.12 expectations per scale [hk, cardWxH] (null: the configuration was not in that matrix)
const P212 = {
  n1080: { auto: [1, '123x96'], 100: [1, '123x96'], 125: [1.2, '153x118'], 150: [1.2, '153x118'] },
  w720: { auto: [1, '103x81'], 100: [1, '103x81'], 125: [1, '103x81'], 150: [1, '103x81'] },
  w864: { auto: [1, '103x81'], 100: [1, '103x81'], 125: [1.108, '117x91'], 150: [1.108, '117x91'] },
  n1440: { auto: [1, '174x133'], 100: [1, '174x133'], 125: [1.2, '214x163'], 150: [1.2, '214x163'] },
  w1152: { auto: [1, '133x103'], 100: [1, '133x103'], 125: [1.2, '166x127'], 150: [1.2, '166x127'] },
  w1728: { auto: [1, '182x139'], 100: [1, '182x139'], 125: [1.25, '235x178'], 150: [1.372, '260x197'] },
  w4k150: { auto: [1, '174x133'], 100: [1, '174x133'], 125: [1.2, '214x163'], 150: [1.2, '214x163'] },
  n4k: { auto: [1.25, '235x178'], 100: [1, '182x139'], 125: [1.25, '235x178'], 150: [1.5, '287x217'] },
};
const CONFIGS = [
  ['n1080', '1080p, Windows 100%', 1920, 1080, 1],
  ['w864', '1080p, Windows 125%', 1536, 864, 1.25],
  ['w720', '1080p, Windows 150%', 1280, 720, 1.5],
  ['n1440', '1440p, Windows 100%', 2560, 1440, 1],
  ['w1152', '1440p, Windows 125%', 2048, 1152, 1.25],
  ['n4k', '4K, Windows 100%', 3840, 2160, 1],
  ['w1728', '4K, Windows 125%', 3072, 1728, 1.25],
  ['w4k150', '4K, Windows 150%', 2560, 1440, 1.5],
  ['w4k200', '4K, Windows 200% (DPR alone: 1920x1080 CSS at 2)', 1920, 1080, 2],
  ['d1080x15', 'DPR alone: 1920x1080 CSS at 1.5 (2880x1620)', 1920, 1080, 1.5],
  ['n1024', '5:4 monitor, 1280x1024 at Windows 100% (the 22% width rule)', 1280, 1024, 1],
].filter((c) => !opt('configs') || opt('configs').split(',').includes(c[0]));
const SCALES = ['auto', '100', '125', '150'];
const SHOT_CFG = ['n1080', 'n1440', 'n4k', 'w720'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
let ok = true;
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
// The factor formula, written out apart from ui.js (as pc-hud-audit's expK): asked k, window w x h.
const expK = (k, w, h) => { if (k <= 1) return k; const sbw = Math.min(420, Math.max(262, 0.28 * h)), hu = Math.min(1.4, Math.max(0.86, 0.000926 * h)), rel = Math.max(sbw / (0.28 * h), hu / (0.000926 * h)); return Math.round(Math.max(1, Math.min(k, 0.22 * w / sbw, 1.2 / rel)) * 1000) / 1000; };
const expBy = (k, w, h) => { if (k <= 1) return null; const sbw = Math.min(420, Math.max(262, 0.28 * h)), hu = Math.min(1.4, Math.max(0.86, 0.000926 * h)), rel = Math.max(sbw / (0.28 * h), hu / (0.000926 * h)), W = 0.22 * w / sbw, T = 1.2 / rel, o = Math.max(1, Math.min(k, W, T)); return o < k ? (W <= T ? 'width' : 'height') : null; };
const autoK = (w, h, dpr) => (Math.max(h, w * 9 / 16) * dpr >= 2000 && dpr < 1.2 ? 1.25 : 1);   // (screen = viewport)
const wantLabel = (sc, req, eff) => { const R = Math.round(req * 100), E = Math.round(eff * 100);
  if (R !== E) return 'Interface scale: ' + (sc === 'auto' ? 'Auto ' : '') + `${R}% · ${E}% effective`;
  return 'Interface scale: ' + (sc === 'auto' ? `Auto (${R}%)` : sc + '%') + (sc === '125' ? ' (recommended for 4K)' : ''); };
const wantTitle = (req, eff, by) => { const R = Math.round(req * 100), E = Math.round(eff * 100); return R === E ? '' : `${R}% requested, ${E}% effective: limited by this window's ${by}`; };

(async () => {
  fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
  const src = fs.readFileSync(path.join(root, 'tools/sim/hud-scaling.js'), 'utf8'), setupSrc = src.slice(src.indexOf('function setup(fac)'), src.indexOf('(async () => {'));
  const srv = http.createServer((rq, r) => { const f = path.join(root, decodeURIComponent(rq.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const b = await chromium.launch();
  const open = async (o) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: o.w, height: o.h }, screen: { width: o.sw || o.w, height: o.sh || o.h }, deviceScaleFactor: o.dpr }, o.ctx || {}));
    await ctx.route(/fonts\.(googleapis|gstatic)|supabase\.co|fly\.dev/, (r) => r.abort());
    if (o.init) await ctx.addInitScript(o.init);
    if (o.scale) await ctx.addInitScript((v) => { if (!sessionStorage.getItem('set')) { localStorage.setItem('rh-hud-scale', v); sessionStorage.setItem('set', '1'); } }, o.scale);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(base + (o.q || '')); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 120000 });
    return { p, ctx };
  };
  const read = (p) => p.evaluate(() => { const bt = document.getElementById('hudScaleBtn'), r = bt.getBoundingClientRect();
    const pan = document.getElementById('panBtn').getBoundingClientRect();
    return { hk: getComputedStyle(document.documentElement).getPropertyValue('--hk').trim() || '-', info: window.hudScaleInfo(), label: bt.textContent, title: bt.title, hidden: bt.hidden, btnH: Math.round(r.height), btnW: Math.round(r.width), panH: Math.round(pan.height) }; });
  const optionsOpen = (p) => p.evaluate(() => { const m = document.getElementById('menu'); m.hidden = false; const v = document.querySelector('#menu button[data-view="options"]'); v.click(); });
  const rows = [];

  for (const [id, what, w, h, dpr] of CONFIGS) {
    const want = P212[id];
    // ---- Options at 150% from the start menu (actual size) ----
    {
      const { p, ctx } = await open({ w, h, dpr, scale: '150' });
      await optionsOpen(p); await p.waitForTimeout(600);
      const s = await read(p);
      if (SHOTS !== 'none' && SHOT_CFG.includes(id)) {
        await p.evaluate(() => document.getElementById('hudScaleBtn').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(out, 'shots', `options-${id}-${w}x${h}@${dpr}-150.png`) });
        const bb = await p.evaluate(() => { const r = document.getElementById('hudScaleBtn').getBoundingClientRect(), q = document.getElementById('hudScaleStatus').getBoundingClientRect(); return { x: Math.max(0, r.left - 40), y: Math.max(0, r.top - 40), width: Math.min(innerWidth - Math.max(0, r.left - 40), r.width + 80), height: Math.min(innerHeight - Math.max(0, r.top - 40), q.bottom - r.top + 80) }; });
        await p.screenshot({ path: path.join(out, 'shots', `options-${id}-${w}x${h}@${dpr}-150-crop.png`), clip: bb });
      }
      check(!s.hidden && s.label === wantLabel('150', 1.5, s.info.effective) && s.title === wantTitle(1.5, s.info.effective, s.info.limitedBy) && s.btnH === s.panH, `${id} ${what}: Options at 150% (menu, before a battle) reads "${s.label}", tooltip "${s.title}"; button ${s.btnW}x${s.btnH} px, one line like Scroll speed's (${s.panH} px): ${s.btnH === s.panH}; info ${JSON.stringify(s.info)}`);
      await ctx.close();
    }
    // ---- one battle, every scale ----
    const { p, ctx } = await open({ w, h, dpr, scale: 'auto' });
    await p.evaluate(() => { __ps.startGame(7, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'easy' }]); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.waitForTimeout(300);
    await p.evaluate(`(${setupSrc.trim()})('allies')`);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden || getComputedStyle(d).display === 'none'; }, null, { timeout: 180000 });
    await p.waitForTimeout(1500);
    const counts = {};
    for (const t of ['build', 'defense', 'infantry', 'vehicles']) { await p.evaluate((t) => __ps.setTab(t), t); await p.waitForFunction((t) => __ps.tab === t && document.querySelectorAll('#tabGrid .cameo').length > 0, t, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(250); counts[t] = await p.evaluate(() => document.querySelectorAll('#tabGrid .cameo').length); }
    const longTab = Object.entries(counts).sort((a, c) => c[1] - a[1])[0][0];
    await p.evaluate((t) => __ps.setTab(t), longTab); await p.waitForTimeout(500);
    for (const sc of SCALES) {
      await p.evaluate((sc) => { localStorage.setItem('rh-hud-scale', sc); __ps.setHudScale(sc); __ps.syncMenu(); }, sc);
      await p.waitForTimeout(800);
      const s = await read(p);
      const card = await p.evaluate(() => { const c = document.querySelector('#tabGrid .cameo').getBoundingClientRect(); return Math.round(c.width) + 'x' + Math.round(c.height); });
      const reqK = sc === 'auto' ? autoK(w, h, dpr) : +sc / 100, eK = expK(reqK, w, h);
      const i = s.info, hk = +s.hk || 1;
      const ref = want ? want[sc] : null;
      const factorOk = Math.abs(hk - i.effective) < 1e-9 && Math.abs(i.effective - eK) < 1e-9 && (!ref || Math.abs(hk - ref[0]) < 1e-9);
      const cardOk = !ref || card === ref[1];
      const lim = i.effective < i.requestedK - 1e-9;
      const infoOk = i.hud4 === true && i.requested === (sc === 'auto' ? 'auto' : +sc / 100) && Math.abs(i.requestedK - reqK) < 1e-9 && i.css.w === w && i.css.h === h && Math.abs(i.dpr - dpr) < 1e-9 && (lim ? (i.limitedBy === 'width' || i.limitedBy === 'height') : i.limitedBy === null) && i.limitedBy === expBy(reqK, w, h);
      const labelOk = s.label === wantLabel(sc, reqK, i.effective) && s.title === wantTitle(reqK, i.effective, i.limitedBy);
      const row = { config: id, what, css: `${w}x${h}`, dpr, physical: `${Math.round(w * dpr)}x${Math.round(h * dpr)}`, scale: sc, hk: s.hk, info: i, label: s.label, card, longTab, p212: ref ? { hk: ref[0], card: ref[1] } : null, formulaK: eK, factorOk, cardOk, infoOk, labelOk };
      rows.push(row);
      check(factorOk && cardOk && infoOk && labelOk, `${id} ${w}x${h}@${dpr} scale ${sc}: --hk ${s.hk} (formula ${eK}${ref ? ', Phase 2.12 ' + ref[0] : ''}), card ${card}${ref ? ' (Phase 2.12 ' + ref[1] + ')' : ''}, limitedBy ${i.limitedBy}, label "${s.label}"`);
      if (sc === '150' && SHOTS !== 'none' && SHOT_CFG.includes(id)) await p.screenshot({ path: path.join(out, 'shots', `battle-${id}-${w}x${h}@${dpr}-150.png`) });
    }
    check(!p.errs.length, `${id}: no page errors${p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''}`);
    await ctx.close();
  }

  // ---- live updates ----
  console.log('\n== live updates ==');
  {
    const { p, ctx } = await open({ w: 1920, h: 1080, dpr: 1, scale: '150' });
    await optionsOpen(p); await p.waitForTimeout(500);
    const a = await read(p);
    await p.setViewportSize({ width: 3840, height: 2160 }); await p.waitForTimeout(700);
    const c = await read(p);
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(700);
    const d = await read(p);
    check(a.label === 'Interface scale: 150% · 120% effective' && a.title === "150% requested, 120% effective: limited by this window's height" && c.title === '' && c.label === 'Interface scale: 150%' && c.info.effective === 1.5 && d.label === a.label,
      `resize with Options open: 1920x1080 "${a.label}" -> 3840x2160 "${c.label}" (k ${c.info.effective}) -> 1920x1080 "${d.label}"`);
    // a real click on the button: 150 -> auto -> 100 -> 125 -> 150
    const seq = [];
    for (let n = 0; n < 4; n++) { await p.click('#hudScaleBtn'); await p.waitForTimeout(300); const s = await read(p); seq.push(`${s.info.requested}: "${s.label}" k ${s.hk}`); }
    check(seq[0].startsWith('auto: "Interface scale: Auto (100%)"') && seq[1].startsWith('1: "Interface scale: 100%"') && seq[2].startsWith('1.25: "Interface scale: 125% · 120% effective"') && seq[3].startsWith('1.5: "Interface scale: 150% · 120% effective"'),
      `the button, clicked (1920x1080 at 1): ${seq.join('; ')}`);
    check(!p.errs.length, 'no page errors (resize/click)');
    await ctx.close();
  }
  {
    // DPR alone (same CSS size 3840x2160, screen the same): Auto is 125% at DPR 1 and 100% at 1.5; CDP changes only the ratio.
    // Headless Chromium applies the new ratio (devicePixelRatio and the resolution media queries answer it) but dispatches neither
    // the media query's change event nor a resize for an emulated change (measured: tools probe in the Phase 2.13 evidence). So the
    // test keeps the game's own resolution query (matchMedia wrapped before load) and, where no event came, dispatches 'change' on
    // it itself, as a real screen change would: what is checked is that the game's listener applies the new ratio and re-arms.
    const { p, ctx } = await open({ w: 3840, h: 2160, dpr: 1, scale: 'auto', init: () => { const mm = window.matchMedia.bind(window); window.__resMq = []; window.matchMedia = (q) => { const m = mm(q); if (/resolution/.test(q)) window.__resMq.push(m); return m; }; } });
    await p.evaluate(() => { window.__rz = 0; addEventListener('resize', () => window.__rz++); });
    await optionsOpen(p); await p.waitForTimeout(500);
    const a = await read(p);
    const cdp = await ctx.newCDPSession(p);
    const setDpr = async (r) => {
      const n0 = await p.evaluate(() => window.__resMq.length), hk0 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hk').trim());
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 3840, height: 2160, deviceScaleFactor: r, mobile: false, screenWidth: 3840, screenHeight: 2160 });
      await p.waitForTimeout(800);
      const natural = await p.evaluate((n0) => window.__resMq.length > n0, n0), rz = await p.evaluate(() => window.__rz);
      if (!natural) await p.evaluate(() => window.__resMq[window.__resMq.length - 1].dispatchEvent(new Event('change')));
      await p.waitForTimeout(500);
      const s = await read(p), mqs = await p.evaluate(() => window.__resMq.length);
      return { s, natural, rz, rearmed: mqs > n0, hk0 };
    };
    const c = await setDpr(1.5), d = await setDpr(1);
    check(a.label === 'Interface scale: Auto (125%)' && a.hk === '1.25' && c.s.info.dpr === 1.5 && c.s.label === 'Interface scale: Auto (100%)' && c.s.hk === '1' && c.rearmed && d.s.label === a.label && d.s.hk === '1.25' && d.rearmed,
      `DPR alone at 3840x2160 CSS: DPR 1 "${a.label}" k ${a.hk} -> DPR 1.5 "${c.s.label}" k ${c.s.hk} -> DPR 1 "${d.s.label}" k ${d.s.hk}; listener re-armed ${c.rearmed}/${d.rearmed}; change event ${c.natural ? 'fired by the browser' : 'dispatched by the test (headless emulation fires none)'}; resize events ${d.rz}`);
    check(!p.errs.length, 'no page errors (DPR)');
    await ctx.close();
  }
  {
    // a 1920x1080 window on a 4K screen at 100%: Auto asks 125% (screen and DPR), the window holds it (the Auto wording)
    const { p, ctx } = await open({ w: 1920, h: 1080, dpr: 1, sw: 3840, sh: 2160, scale: 'auto' });
    await optionsOpen(p); await p.waitForTimeout(500);
    const e = await read(p);
    if (SHOTS !== 'none') { const bb = await p.evaluate(() => { const r = document.getElementById('hudScaleBtn').getBoundingClientRect(); return { x: r.left - 40, y: r.top - 40, width: r.width + 80, height: r.height + 80 }; }); await p.screenshot({ path: path.join(out, 'shots', 'options-auto-4kscreen-1920x1080window-crop.png'), clip: bb }); }
    check(e.label === `Interface scale: Auto 125% · ${Math.round(e.info.effective * 100)}% effective` && e.info.effective < 1.25 && e.info.limitedBy && e.btnH === e.panH, `Auto on a 4K screen (3840x2160 at 1) in a 1920x1080 window: "${e.label}", tooltip "${e.title}" (k ${e.hk}, limitedBy ${e.info.limitedBy}; one line ${e.btnH === e.panH})`);
    await ctx.close();
  }
  // ---- phones and HUD3: no button, nothing applied ----
  console.log('\n== phones and HUD3 ==');
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)|supabase\.co|fly\.dev/, (r) => r.abort());
    await ctx.addInitScript(() => localStorage.setItem('rh-hud-scale', '150'));
    const p = await ctx.newPage(); await p.goto(base); await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 120000 });
    await optionsOpen(p); await p.waitForTimeout(500);
    const s = await read(p);
    check(s.hidden && s.info.hud4 === false && s.info.effective === 1 && s.hk === '-' && s.label === 'Interface scale: 150%', `phone 390x844 at 3: button hidden (${s.hidden}), label as before Phase 2.13 ("${s.label}"), --hk unset, info ${JSON.stringify(s.info)}`);
    await ctx.close();
  }
  {
    const { p, ctx } = await open({ w: 1920, h: 1080, dpr: 1, scale: '150', q: '?hud=r3' });
    await optionsOpen(p); await p.waitForTimeout(500);
    const s = await read(p);
    check(s.hidden && s.info.hud4 === false && s.hk === '-', `HUD3 (?hud=r3) 1920x1080: button hidden (${s.hidden}), --hk unset (${s.hk}): the setting does not apply there`);
    await ctx.close();
  }

  await b.close(); srv.close();
  fs.writeFileSync(path.join(out, 'label-matrix.json'), JSON.stringify(rows, null, 1));
  const H = ['config', 'what', 'css', 'dpr', 'physical', 'scale', 'requested', 'requestedK', 'effective (--hk)', 'limitedBy', 'label', 'card', 'Phase 2.12 hk/card', 'same as 2.12'];
  const md = ['| ' + H.join(' | ') + ' |', '|' + H.map(() => '---').join('|') + '|', ...rows.map((r) => '| ' + [r.config, r.what, r.css, r.dpr, r.physical, r.scale, r.info.requested, r.info.requestedK, r.hk, r.info.limitedBy || '-', r.label, r.card, r.p212 ? r.p212.hk + ' / ' + r.p212.card : 'not in 2.12 (formula ' + r.formulaK + ')', r.p212 ? (r.factorOk && r.cardOk ? 'yes' : 'NO') : 'n/a'].join(' | ') + ' |')];
  fs.writeFileSync(path.join(out, 'label-matrix.md'), md.join('\n') + '\n');
  console.log(`matrix: ${rows.length} rows, ${rows.filter((r) => r.factorOk && r.cardOk && r.infoOk && r.labelOk).length} pass`);
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
