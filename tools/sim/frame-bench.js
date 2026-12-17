// Frame benchmark headless (owner, 2026-12-16; docs/NOTES.md "Faster drawing for the wide view"): diag.js DiagZoom in Chromium with
// HD graphics on. Software rendering (SwiftShader): compare runs of this tool with each other only, never with real hardware.
//   node tools/sim/frame-bench.js <repo> <out dir> <mode> [--size 2560x1440] [--dpr 1.5] [--zooms 0,1,2,3] [--rounds 1] [--win 6] [--tag x]
//  run      the whole benchmark (DiagZoom.start): <out>/bench-<tag>.json
//  profile  the battle made once, then per zoom one window with Chrome's CPU profiler on (1 ms samples): self time by function
//           and by file, garbage collection, idle; <out>/profile-<tag>-z<i>.json (+ .cpuprofile for DevTools)
//  shots    per zoom the snapshot put back, the battle held, 3 frames drawn, a screenshot: <out>/shot-<tag>-z<i>.png (compare two
//           builds' shots: the same battle at the same moment, so a missing sprite or a wrong order shows as a difference)
//  --reuse  load <out>/scene.json from an earlier run instead of running the battle on (made by every run that runs it on)
//  ab       per zoom one held moment drawn new / old / new / old (GLR.opt on, off, on, off): <out>/ab-<tag>-z<i>-*.png, for tools/sim/frame-diff.py
//  parts    one switch at a time (--opts a,b): base and candidate blocks alternated on a held moment, the drawing's parts
//  retain   memory kept by the caches: the battle run on with the camera panned, heap after full collections (--steps, --off)
//  video    the snapshot at one zoom (--zooms, first), the battle stepped 1/30 s a frame: <out>/video-<tag>.mp4 (30 fps of game time)
// zooms: 0 the old widest (z 2 at 1440p), 1 15% farther, 2 25%, 3 35%.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { execFileSync } = require('child_process');
const [root0, out0, mode] = process.argv.slice(2); const root = path.resolve(root0), out = path.resolve(out0); fs.mkdirSync(out, { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const [W, H] = arg('size', '2560x1440').split('x').map(Number), DPR = +arg('dpr', '1.5'), zooms = arg('zooms', '0,1,2,3').split(',').map(Number);
const rounds = +arg('rounds', '1'), win = +arg('win', '6'), tag = arg('tag', 'x'), frames = +arg('frames', '90');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('fb')) { sessionStorage.setItem('fb', '1'); localStorage.setItem('rh-hd', '1'); localStorage.removeItem('rh-wide'); } } catch (_) {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  // (--http: the repo served on localhost, as a hosted page: the baked ground and other fetched files load, as on Taylor's PC;
  // a file page paints the ground in workers and uploads its preview twice a second while it does)
  let base = 'file://' + root;
  if (process.argv.includes('--http')) {
    const http = require('http'), T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
    const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref(); base = 'http://127.0.0.1:' + srv.address().port;
  }
  await p.goto(base + '/index.html?debug=1&start=mcv'   /* (the real start, as a hosted page: a file page gets the old start, world.js, and another battle) */);
  await p.waitForFunction(() => window.__ps && __ps.startGame && typeof DiagZoom === 'object', null, { timeout: 60000 });
  await wait(3000);
  const t0 = Date.now(), log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`);
  if (mode === 'run') {
    const sf = path.join(out, 'scene.json'), scene = process.argv.includes('--reuse') && fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null;
    const r = await p.evaluate((o) => DiagZoom.start(o), { noFull: true, rounds, win, zooms, scene });
    fs.writeFileSync(path.join(out, `bench-${tag}.json`), JSON.stringify(r));
    console.log(await p.evaluate(() => DiagZoom.text));
  } else {
    // (--reuse: the scene kept in <out>/scene.json by an earlier run: the battle is only simulation state, so builds that change
    // the drawing alone can share it, and the battle is not run on again)
    const sf = path.join(out, 'scene.json'), reuse = process.argv.includes('--reuse') && fs.existsSync(sf);
    if (reuse) await p.evaluate((sc) => DiagZoom.prepare({ scene: sc }), JSON.parse(fs.readFileSync(sf, 'utf8')));
    else { await p.evaluate(() => DiagZoom.prepare()); fs.writeFileSync(sf, JSON.stringify(await p.evaluate(() => DiagZoom.scene))); }
    log('battle ready' + (reuse ? ' (kept scene)' : '') + ': ' + JSON.stringify(await p.evaluate(() => DiagZoom.scene.sig)));
    // (the game's own resolution held at the full step: at a software frame a second it steps down mid-test, ui.js autoRes, and
    // every picture after it differs; DiagZoom.start holds it itself in the 'run' mode)
    // (the ground painted first: a map with no baked ground (A Bridge Too Far) is painted in workers after the load, and its
    // preview uploaded again twice a second until done; on a real GPU that is over within seconds, in software it is minutes)
    log('ground: ' + JSON.stringify(await p.evaluate(async () => { const A = G.ground.gl, t0 = performance.now(); while (A.pvN && A.pvN() < A.n * A.n && performance.now() - t0 < 300000) await new Promise((r) => setTimeout(r, 500)); return { pv: A.pvN && A.pvN(), of: A.n * A.n, s: Math.round((performance.now() - t0) / 1000) }; })));
    log('resolution held: ' + JSON.stringify(await p.evaluate(() => { __ps.holdRes(true); return DiagZoom.resolution(); })));
    if (mode === 'profile') {
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
      for (const zi of zooms) {
        await p.evaluate((zi) => { DiagZoom.restoreLook(zi); return DiagZoom.warm(); }, zi);
        // (--hold: the moment held and 20 frames drawn first, so the profile is the steady drawing alone, no sprites being made)
        if (process.argv.includes('--hold')) await p.evaluate(() => { DiagZoom.hold(true); return new Promise((r) => { let k = 0; const f = () => (++k >= 20 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); });
        await cdp.send('Profiler.start');
        const F = await p.evaluate((w) => DiagZoom.measure(w).then((F) => DiagZoom.summary([F])), win);
        const { profile } = await cdp.send('Profiler.stop');
        fs.writeFileSync(path.join(out, `profile-${tag}-z${zi}.cpuprofile`), JSON.stringify(profile));
        // self time by function and by file
        const dt = new Map(); profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + (profile.timeDeltas[i] || 0)));
        const byFn = new Map(), byFile = new Map(); let total = 0;
        for (const n of profile.nodes) {
          const us = dt.get(n.id) || 0; if (!us) continue; total += us;
          const cf = n.callFrame, file = cf.url ? cf.url.split('/').pop() : cf.functionName || '(native)';
          const k = `${cf.functionName || '(anon)'} ${file}:${cf.lineNumber + 1}`;
          byFn.set(k, (byFn.get(k) || 0) + us); byFile.set(file, (byFile.get(file) || 0) + us);
        }
        const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1000).toFixed(1), +((v / total) * 100).toFixed(1)]);
        const res = { zoom: zi, frames: F.frames, fps: F.fps, ms: F.ms, main: F.main, parts: F.parts, heap: F.heap, totalMs: +(total / 1000).toFixed(0), byFile: top(byFile, 25), byFn: top(byFn, 60) };
        await p.evaluate(() => DiagZoom.hold(false));
        fs.writeFileSync(path.join(out, `profile-${tag}-z${zi}.json`), JSON.stringify(res, null, 1));
        log(`z${zi}: ${F.frames} frames, ${F.fps} fps, main ${JSON.stringify(F.main)}`);
      }
    } else if (mode === 'ab') {
      // (--opts keep,tree: only those switched off for the old pictures; the others stay on)
      const onlyOpts = arg('opts', '') ? arg('opts', '').split(',') : [];
      // The same held moment drawn with the new drawing (GLR.opt on), the old (off), and the new again, per zoom: <out>/ab-<tag>-z<i>-{new,old,new2,old2}.png.
      // tools/sim/frame-diff.py compares them (new against new2 is the noise floor: what changes between two frames anyway).
      for (const zi of zooms) {
        await p.evaluate((zi) => { DiagZoom.restoreLook(zi); return DiagZoom.warm(); }, zi);
        await p.evaluate(() => DiagZoom.hold(true));
        // (--moments m: m held moments 2 game seconds apart, the battle drawn frame by frame in between (tracks are laid as
        // frames are drawn), so kept drawings that change over time are compared too: <tag>m<i>)
        const moments = +arg('moments', 1);
        for (let mi = 0; mi < moments; mi++) {
        if (mi) await p.evaluate(async () => { for (let i = 0; i < 60; i++) { DiagZoom.step(1); await new Promise((r) => requestAnimationFrame(r)); } });
        const mtag = moments > 1 ? tag + 'm' + mi : tag;
        for (const [nm, on] of [['new', true], ['old', false], ['old2', false], ['new2', true]]) {
          await p.evaluate(([on, only, fixed]) => { for (const k in GLR.opt) GLR.opt[k] = (on || (only.length > 0 && !only.includes(k))) && !fixed.includes(k); return new Promise((r) => { let n = 0; const f = () => (++n >= 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); }, [on, onlyOpts, arg('fixed-off', '') ? arg('fixed-off', '').split(',') : []]);   // (--fixed-off a,b: off in all four)
          await p.screenshot({ path: path.join(out, `ab-${mtag}-z${zi}-${nm}.png`) });
        }
        }
        await p.evaluate(() => { for (const k in GLR.opt) GLR.opt[k] = true; });
        log('ab z' + zi + ' kept quads ' + (await p.evaluate(() => GLR.kept)));
      }
    } else if (mode === 'alloc') {
      // Where the JS heap is allocated while the moment is held (CDP sampling heap profiler, every 32 KB): MB a frame by
      // function, with the drawing as now (and with --off, as before). <out>/alloc-<tag>-z<i>.json
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('HeapProfiler.enable');
      for (const zi of zooms) {
        await p.evaluate(([zi, off]) => { if (off) for (const k in GLR.opt) GLR.opt[k] = false; DiagZoom.restoreLook(zi); return DiagZoom.warm().then(() => DiagZoom.hold(true)); }, [zi, process.argv.includes('--off')]);
        await cdp.send('HeapProfiler.startSampling', { samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
        const nf = +arg('frames', 20);
        await p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), nf);
        const { profile } = await cdp.send('HeapProfiler.stopSampling');
        const by = new Map(); let total = 0;
        const walk = (n, st) => { const cf = n.callFrame, k = `${cf.functionName || '(anon)'} ${(cf.url || '').split('/').pop()}:${cf.lineNumber + 1}`, path = st.concat(k);
          if (n.selfSize) { total += n.selfSize; const key = path.slice(-3).reverse().join(' < '); by.set(key, (by.get(key) || 0) + n.selfSize); }
          for (const c of n.children || []) walk(c, path); };
        walk(profile.head, []);
        const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [+(v / nf / 1048576).toFixed(3), k]);
        fs.writeFileSync(path.join(out, `alloc-${tag}-z${zi}.json`), JSON.stringify({ frames: nf, mbPerFrame: +(total / nf / 1048576).toFixed(2), top }, null, 1));
        log(`alloc z${zi}: ${(total / nf / 1048576).toFixed(2)} MB a frame`);
        await p.evaluate(() => { for (const k in GLR.opt) GLR.opt[k] = true; DiagZoom.hold(false); });
      }
    } else if (mode === 'retain') {
      // Memory kept by the drawing caches (Taylor, 2026-12-16: less churn must not hide a growing cache). The battle runs on
      // (--steps game seconds, 1 s a drawn frame) with the camera panned round the map, caches on (and with --off, off); every
      // 20 frames a full collection (CDP) and the heap left, plus the caches' sizes: <out>/retain-<tag>.json
      const cdp = await ctx.newCDPSession(p); await cdp.send('HeapProfiler.enable');
      const off = process.argv.includes('--off'), steps = +arg('steps', 300), pts = [];
      await p.evaluate(([off]) => { if (off) for (const k in GLR.opt) GLR.opt[k] = false; DiagZoom.restoreLook(2); return DiagZoom.warm(); }, [off]);
      // (--trace-from n: from step n to the end, the sampling heap profiler on, objects collected left out: what was made then and is
      // still held at the end, by function: <out>/retain-<tag>-held.json)
      const traceFrom = +arg('trace-from', -1);
      if (process.argv.includes('--noreplay')) log('replay recording stopped: ' + await p.evaluate(() => { const was = Replay.recording; Replay.stop(); return was; }));   // (is the battle's own recording what grows?)
      for (let i = 0; i <= steps; i++) {
        if (i === traceFrom) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 65536 });
        await p.evaluate((i) => { DiagZoom.step(30); const c = __ps.cam, a = i / 40; c.x = Math.max(0, c.x + Math.cos(a) * 60); c.y = Math.max(0, c.y + Math.sin(a) * 40); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, i);
        if (i % 20 === 0) {
          await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
          const m = await p.evaluate(() => ({ t: Math.round(G.t || 0), heap: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), ents: G.entities.length, pool: GLR.cacheSizes ? GLR.cacheSizes().pool : 0, kept: GLR.kept || 0, cash: typeof CASH_PICS === 'object' ? CASH_PICS.size : 0 }));
          try { const u = await cdp.send('Runtime.getHeapUsage'); m.v8 = +(u.usedSize / 1048576).toFixed(1); m.buffers = +((u.backingStorageSize || 0) / 1048576).toFixed(1); m.dom = +((u.embedderHeapUsedSize || 0) / 1048576).toFixed(1); } catch (_) {}   // (V8's objects, ArrayBuffers' storage, the DOM's heap)
          pts.push(m); log('retain ' + JSON.stringify(m));
        }
      }
      fs.writeFileSync(path.join(out, `retain-${tag}.json`), JSON.stringify({ off, steps, pts }, null, 1));
      if (traceFrom >= 0) {
        await cdp.send('HeapProfiler.collectGarbage');
        const { profile } = await cdp.send('HeapProfiler.stopSampling');
        const by = new Map(); let total = 0;
        const walk = (n, st) => { const cf = n.callFrame, k = `${cf.functionName || '(anon)'} ${(cf.url || '').split('/').pop()}:${cf.lineNumber + 1}`, pa = st.concat(k);
          if (n.selfSize) { total += n.selfSize; const key = pa.slice(-4).reverse().join(' < '); by.set(key, (by.get(key) || 0) + n.selfSize); }
          for (const c of n.children || []) walk(c, pa); };
        walk(profile.head, []);
        const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => [+(v / 1048576).toFixed(2), k]);
        fs.writeFileSync(path.join(out, `retain-${tag}-held.json`), JSON.stringify({ mb: +(total / 1048576).toFixed(1), top }, null, 1));
        log('held since step ' + traceFrom + ': ' + (total / 1048576).toFixed(1) + ' MB; ' + top.slice(0, 6).map((x) => x[0] + ' ' + x[1]).join(' | '));
      }
    } else if (mode === 'parts') {
      // One switch at a time (Taylor, 2026-12-16: each optimisation measurable on its own): the moment held, blocks of --frames
      // frames with the GLR.opt switches in --opts off (base) and on (cand), alternating base cand cand base ..., the first 2
      // frames of each block dropped; the drawing's parts (ui.js lap) and the main thread's drawing ms, mean per frame.
      // (--opts a,b/c: groups split by '/', each measured on its own in turn)
      const groups = arg('opts', '').split('/').map((g) => g.split(',').filter(Boolean)), nf = +arg('frames', 8), blocks = +arg('blocks', 4), res = {};
      for (const only of groups) for (const zi of zooms) {
        await p.evaluate((zi) => { DiagZoom.restoreLook(zi); return DiagZoom.warm().then(() => DiagZoom.hold(true)); }, zi);
        const rk = only.join(',') + ' z' + zi;
        res[rk] = await p.evaluate(async ([only, nf, blocks]) => {
          const acc = { base: { n: 0, p: {}, draw: 0 }, cand: { n: 0, p: {}, draw: 0 } };
          const of = DIAG.frame; let cur = null, skip = 0;
          DIAG.frame = function (t, upd, drw, oth) { if (cur && skip-- <= 0) { const A = acc[cur]; A.n++; A.draw += drw || 0; for (const k in drawParts) if (typeof drawParts[k] === 'number') A.p[k] = (A.p[k] || 0) + drawParts[k]; } return of.apply(this, arguments); };
          const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
          try {
            for (let b = 0; b < blocks * 2; b++) {
              const m = [0, 3].includes(b % 4) ? 'base' : 'cand';
              for (const k of only) GLR.opt[k] = m === 'cand';
              cur = null; await frames(2); cur = m; skip = 0; await frames(nf);
            }
          } finally { DIAG.frame = of; for (const k of only) GLR.opt[k] = true; }
          const o = {}; for (const m of ['base', 'cand']) { const A = acc[m]; o[m] = { n: A.n, draw: +(A.draw / A.n).toFixed(2), parts: Object.fromEntries(Object.entries(A.p).map(([k, v]) => [k, +(v / A.n).toFixed(2)]).filter(([, v]) => v >= 0.05)) }; }
          return o;
        }, [only, nf, blocks]);
        await p.evaluate(() => DiagZoom.hold(false));
        const B = res[rk].base, C = res[rk].cand, d = Object.keys({ ...B.parts, ...C.parts }).map((k) => [k, ((C.parts[k] || 0) - (B.parts[k] || 0)).toFixed(2)]).filter(([, v]) => Math.abs(v) >= 0.1);
        log(`parts z${zi} (${only.join(',')} off -> on, ${B.n}/${C.n} frames): draw ${B.draw} -> ${C.draw} ms; ${d.map(([k, v]) => k + ' ' + v).join(', ')}`);
      }
      fs.writeFileSync(path.join(out, `parts-${tag}.json`), JSON.stringify(res, null, 1));
    } else if (mode === 'probe') {
      // --probe <file.js>: the file is the body of an async function run in the page once per zoom, after the warm-up; its
      // result is printed (e.g. GLR.bitLog = []; await a frame; return GLR.bitLog).
      const body = fs.readFileSync(arg('probe', ''), 'utf8');
      for (const zi of zooms) {
        await p.evaluate((zi) => { DiagZoom.restoreLook(zi); return DiagZoom.warm(); }, zi);
        log('probe z' + zi + ': ' + JSON.stringify(await p.evaluate(`(async () => { ${body} })()`)));
      }
    } else if (mode === 'shots') {
      for (const zi of zooms) {
        await p.evaluate((zi) => { DiagZoom.restoreLook(zi); DiagZoom.hold(true); }, zi);
        // (--probe <file.js> here: run in the page after the restore, before the picture, e.g. to place units for a lineup)
        if (arg('probe', '')) log('probe z' + zi + ': ' + JSON.stringify(await p.evaluate(`(async () => { ${fs.readFileSync(arg('probe', ''), 'utf8')} })()`)));
        await p.evaluate(() => new Promise((r) => { let k = 0; const f = () => (++k >= 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
        await wait(800);
        await p.screenshot({ path: path.join(out, `shot-${tag}-z${zi}.png`) });
        log('shot z' + zi);
      }
    } else if (mode === 'video') {
      const zi = zooms[0], dir = path.join(out, `video-${tag}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
      // (--off: the drawing as before the 2026-12-16 speed-ups, gl.js R.opt all off: the 'before' footage)
      // (--off-opts a,b: only those switched off, e.g. one round's)
      await p.evaluate(([zi, off, only]) => { if (off) for (const k in GLR.opt) if (!only.length || only.includes(k)) GLR.opt[k] = false; DiagZoom.restoreLook(zi); DiagZoom.hold(true); }, [zi, process.argv.includes('--off') || !!arg('off-opts', ''), arg('off-opts', '') ? arg('off-opts', '').split(',') : []]); await wait(1500);
      // (--move: the camera pans and the zoom sweeps from 35% out to the old widest and back while the battle runs, the same path
      // in every run, so a before and an after clip can be compared frame by frame: tools/sim/frame-diff-video.py)
      const move = process.argv.includes('--move');
      const c0 = move ? await p.evaluate((zi) => { const c = __ps.cam, g = document.getElementById('game'); return { x: c.x + g.clientWidth / c.z / 2, y: c.y + g.clientHeight / c.z / 2, z: c.z, zw: c.z / DiagZoom.ZS[zi][1] }; }, zi) : null;
      for (let i = 0; i < frames; i++) {
        if (move) await p.evaluate(([c0, i, n]) => { const c = __ps.cam, g = document.getElementById('game'), u = i / n, zw = c0.zw, zn = c0.zw / 1.35;   // (35% farther to the old widest)
          c.z = zn + (zw - zn) * (0.5 - 0.5 * Math.cos(u * Math.PI * 2)); const cx = c0.x + 260 * Math.sin(u * Math.PI * 2), cy = c0.y + 140 * u; c.x = cx - g.clientWidth / c.z / 2; c.y = cy - g.clientHeight / c.z / 2; }, [c0, i, frames]);
        await p.evaluate(() => { DiagZoom.step(1); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
        await p.screenshot({ path: path.join(dir, String(i).padStart(3, '0') + '.png'), type: 'png' });
      }
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '30', '-i', path.join(dir, '%03d.png'), '-vf', 'scale=1920:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', path.join(out, `video-${tag}.mp4`)]);
      if (process.argv.includes('--keep')) log('frames kept in ' + dir); else fs.rmSync(dir, { recursive: true, force: true });
      log('video done');
    }
  }
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 5).join(' | ') : 'no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
