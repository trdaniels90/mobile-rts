'use strict';
// The ground textures' address (the terrain pack's textures are textures/ itself since 2026-11-29).
const texUrl = (f) => 'textures/' + f + '.webp';
// The WebGL renderer (branch claude/webgl; plan: plans/webgl-renderer.md). Drawing only: rules, saves and online play do not
// change. ?gl=off (or no WebGL2, or a lost context) draws everything the 2D way as before.
// Stage 1: the ground. The tiles makeGround paints (art.js, G.ground.gl) are textures, laid on a mesh over the world grid
// lifted by the raised ground (look.js gLift, craters left out as there), every GL_STEP world px, with depth so a hill hides
// the ground behind it. The wrecks layer ('d') and the look's soft patches (look.js patchPic, soft-light) are mixed in by the
// shader. The result is put into the 2D view canvas as its ground (ui.js draw), so everything drawn after it is unchanged.
const GLR = (() => {
  const q = typeof location !== 'undefined' ? location.search : '';
  // WebGL is the only way the game draws for players (owner, 2026-11-22: "remove the option to toggle webgl. I want that to
  // be the only option always"): the menu's switch and the rh-gl preference are gone, and a crash no longer switches it off.
  // The crash guard still notes one: rh-gl-live is set while WebGL draws on a visible page and cleared when the page is
  // hidden or closed, so finding it set at launch means the page died drawing (R.crashed, R.crashedAt for the match report).
  // The 2D way is kept only underneath: for a device with no WebGL2 or a lost context (else a black screen), and ?gl=off
  // for comparing the two in development (tools/look/gl-compare.js).
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} return null; };
  let crashed = false;
  if (typeof document !== 'undefined') {
    if (ls('rh-gl') !== null) ls('rh-gl', null);   // (an old "WebGL graphics: off" choice, or a crash's switch-off)
    if (ls('rh-gl-live') === '1') { crashed = true; ls('rh-gl-crash', String(Date.now())); ls('rh-gl-live', null); }
  }
  const R = { on: typeof document !== 'undefined' && !/[?&]gl=off\b/.test(q), ground: () => false, frames: 0, crashed };
  R.crashedAt = () => +ls('rh-gl-crash') || 0;
  let live = false;
  const unlive = () => { if (live) { live = false; ls('rh-gl-live', null); } };
  if (typeof document !== 'undefined') {
    addEventListener('pagehide', unlive);
    document.addEventListener('visibilitychange', () => { if (document.hidden) unlive(); });
  }
  const note = (w) => { try { if (typeof Report !== 'undefined' && Report.crumb) Report.crumb('gl ' + w); } catch (_) {} };   // (the black box, report.js)
  // WebGL stopping mid-game (a lost context, as after a graphics driver reset, or a stage throwing): R.lost for the match
  // report (report.js frameStats `glLost`): the first loss's reason, game time and match, and how many. The page draws the
  // 2D way from then on (`failed`), so the report's `gl` (GLR.on, what was asked for) cannot show it.
  const lose = (why) => {
    try {
      if (!R.lost) R.lost = { why: String(why).slice(0, 80), t: typeof G === 'object' && G ? Math.round(G.t) : null,
        match: typeof Report !== 'undefined' ? Report.matchId || null : null, n: 0 };
      R.lost.n++;
    } catch (_) {}
  };
  R.markLive = () => { if (!live && !document.hidden) { live = true; ls('rh-gl-live', '1'); } };
  // ?gl=stats (stage 5, for measuring on a phone; with ?gl=off too): frames a second, the draw's CPU time a frame (art.js
  // drawParts, summed), which way the frame was drawn, and WebGL's quads and draw calls, twice a second in a corner.
  // (#glstats too: a claude.ai artifact passes only the address's #name to the page. A button switches the same battle
  // between WebGL and the 2D way, GLR.paused, to compare on one phone.)
  // V11 Phase 2: ?diag=1 opens it too, with more for testing on a phone or tablet (R.diag(): the frame's resolution and the memory
  // of its framebuffers, atlas pages, own textures, ground tiles and the resource tiles; frame-time spikes; texture uploads;
  // lost WebGL contexts), also kept in window.RH_DIAG for a test script.
  const GLDIAG = /[?&]diag=1\b/.test(q) || (typeof location !== 'undefined' && /diag/.test(location.hash)) || (typeof window !== 'undefined' && (!!window.RH_DIAG_BUILD || !!(window.RH_BUILD && window.RH_BUILD.diag)));   // (RH_DIAG_BUILD: set only by a private diagnostic build's page)   // (#diag: a claude.ai artifact passes only the address's #name)
  R.resChanges = 0;
  R.ctxLost = 0;
  // V13 HD quality recovery (2026-12-04, private diagnostics; nothing changes in production unless a mode is picked): the
  // rendering-quality policy, switchable live in the same battle (?diag=1 test controls, or ?rq=<mode> in the address).
  //  prod: today's adaptive rules. f1, f2, n3: the canvas held at 1, 2 or 3 px a CSS px (the device's own at most) and the
  //  frame never stepped down (forced, for comparing). cand: the improved adaptive candidate, its parts switchable one by one:
  //   smooth: a frame smaller than the screen put on it smoothly (linear), not in blocks (nearest);
  //   lvl: the vehicles' pictures chosen from the frame's full scale, not the stepped-down one;
  //   steps: the frame stepped down in stages (x0.75, x0.5, x0.35 of its scale, then 1 px a game px: today's emergency floor,
  //   kept as the last stage), not at once to 1;
  //   recover: stepped back up after sustained smooth frames, the wait doubling when it falls back soon after (hysteresis);
  //   top3: a 3x phone's canvas at 3 px a CSS px at the top of the automatic steps (then 2, 1.5, 1), as ?mdpr=3;
  //   lite30: the lighter light (R.lite) judged against the frame-rate cap, so a phone held at 30 fps keeps its full light;
  //   recon: magnified pictures reconstructed with a clamped Catmull-Rom (cubic) filter instead of bilinear.
  R.RQ_MODES = { prod: {}, f1: { dpr: 1, hold: 1 }, f2: { dpr: 2, hold: 1 }, n3: { dpr: 3, hold: 1 }, cand: { smooth: 1, lvl: 1, steps: 1, recover: 1, lite30: 1 } };
  R.RQ_PARTS = ['smooth', 'lvl', 'steps', 'recover', 'top3', 'lite30', 'recon'];
  R.rq = { mode: 'prod', dpr: 0, hold: 0 }; for (const k of R.RQ_PARTS) R.rq[k] = 0;
  R.rqLog = [];   // (each mode's figures, kept when the next is picked: the comparison)
  R.rqSet = (mode, parts) => {
    if (R.rqLog && R.spikes && R.rqT0 != null) {
      const sp = R.spikes(), d = R.diag ? R.diag() : null;
      if (sp.frames > 30) R.rqLog.push({ mode: R.rqName(), sec: +((performance.now() - R.rqT0) / 1000).toFixed(0), fps: sp.fps, p50: sp.p50, p95: sp.p95, p99: sp.p99, max: sp.max, over100: sp.over100, over250: sp.over250,
        gpuMB: d ? d.gpuMB : null, uploads: d ? d.up : null, resChanges: R.resChanges, ctxLost: R.ctxLost, frame: d ? [d.frame.w, d.frame.h, d.frame.rs] : null, dpr: d ? d.frame.dpr : null, rsDown: R.rsDown, lite: !!R.lite, lvl: typeof FRAME_LVL_RS !== 'undefined' ? FRAME_LVL_RS : null });
      if (R.rqLog.length > 24) R.rqLog.shift();
    }
    const M = R.RQ_MODES[mode] ? mode : 'prod', base = R.RQ_MODES[M];
    R.rq = Object.assign({ mode: M, dpr: 0, hold: 0 }, Object.fromEntries(R.RQ_PARTS.map((k) => [k, 0])), base, parts || {});
    if (typeof window !== 'undefined') { window.RH_RQ = R.rq; window.RH_DPR = R.rq.dpr || null; if (window.__rhResReset) window.__rhResReset(); }
    R.rsDown = null; R.rsK = 1; if (R.rqReset) R.rqReset();
    if (R.resetStats) R.resetStats(); R.rqT0 = performance.now();
  };
  R.rqName = () => { const on = R.RQ_PARTS.filter((k) => R.rq[k]); return R.rq.mode + (on.length || R.rq.mode === 'cand' ? '[' + on.join(',') + ']' : ''); };
  R.rsK = 1; R.rsFull = 1; R.rqT0 = null;
  const spk = { iv: [], all: [], last: 0, s50: 0, s100: 0, s250: 0, max: 0, t0: 0, n: 0, ph: {}, worst: [] };
  R.resetStats = () => { Object.assign(spk, { iv: [], all: [], last: 0, s50: 0, s100: 0, s250: 0, max: 0, t0: 0, n: 0, ph: {}, worst: [] }); R.resChanges = 0; R.ctxLost = 0; R.atlEmptied = 0; R.atlFull = 0; R.ownEvicted = 0; R.statsT0 = performance.now(); if (R.up) for (const k in R.up) R.up[k] = 0; };
  if (/[?&]gl=stats\b/.test(q) || GLDIAG || /[?&]glstats\b/.test(q) || (typeof location !== 'undefined' && /glstats/.test(location.hash)) || (typeof GL_STATS !== 'undefined' && GL_STATS)) {
    const T = ['gnd', 'tsh', 'crag', 'list', 'tree', 'bld', 'unit', 'misc', 'edge', 'fx', 'air', 'gpu', 'bars', 'blit', 'night', 'wthr'];
    let box = null, n = 0, ms = 0, worst = 0, t0 = performance.now();
    const tick = () => {
      requestAnimationFrame(tick);
      { const t = performance.now(); if (document.hidden) spk.last = 0; else if (spk.last) { const d = t - spk.last; spk.iv.push(d); if (spk.iv.length > 240) spk.iv.shift(); spk.all.push(d); if (spk.all.length > 20000) spk.all.shift(); spk.n++; if (!spk.t0) spk.t0 = spk.last; if (d > 50) spk.s50++; if (d > 100) spk.s100++; if (d > 250) spk.s250++; spk.max = Math.max(spk.max, d); if (d > 50) stallNote(d); } spk.last = t; }
      if (typeof drawParts !== 'object' || typeof document === 'undefined') return;
      let d = 0; for (const k of T) d += drawParts[k] || 0;
      n++; ms += d; worst = Math.max(worst, d);
      const now = performance.now();
      if (now - t0 < 500) return;
      if (!box) {
        const w = document.createElement('div'); w.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(var(--ts, 0px) + 4px);z-index:99;display:flex;gap:6px;align-items:center;pointer-events:none';
        box = document.createElement('div'); box.style.cssText = 'font:11px/1.3 monospace;color:#cfe;background:rgba(0,0,0,0.6);padding:2px 5px;white-space:pre';
        w.appendChild(box);
        if (R.on) {
          const b = document.createElement('button'); b.textContent = '2D / WebGL';
          b.style.cssText = 'pointer-events:auto;font:12px monospace;min-height:32px;padding:0 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
          b.addEventListener('click', (e) => { e.stopPropagation(); R.paused = !R.paused; });
          w.appendChild(b);
        }
        if (GLDIAG) {   // (V11: live controls for testing on a device; the renderer's only: the Phase 3 colour and lighting are the address's ?v11p3)
          w.style.flexDirection = 'column'; w.style.alignItems = 'center'; w.style.maxWidth = '96vw';
          const panel = document.createElement('div'); panel.style.cssText = 'display:none;flex-direction:column;gap:3px;align-items:stretch';
          const tg = document.createElement('button'); tg.textContent = 'test controls'; tg.style.cssText = 'pointer-events:auto;font:12px monospace;min-height:28px;padding:0 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
          tg.addEventListener('click', (e) => { e.stopPropagation(); panel.style.display = panel.style.display === 'none' ? 'flex' : 'none'; });
          w.appendChild(tg); w.appendChild(panel);
          const row = (label, opts, get, set) => {
            const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:4px;align-items:center;flex-wrap:wrap;pointer-events:auto;font:11px monospace;color:#cfe;background:rgba(0,0,0,0.55);padding:2px 4px';
            r.appendChild(Object.assign(document.createElement('span'), { textContent: label }));
            const bs = opts.map(([t, v]) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'font:12px monospace;min-height:30px;padding:0 9px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
              b.addEventListener('click', (e) => { e.stopPropagation(); set(v); paint(); }); r.appendChild(b); return [b, v]; });
            const paint = () => { for (const [b, v] of bs) b.style.background = String(get()) === String(v) ? '#2a7' : '#345'; };
            paint(); setInterval(paint, 1000); panel.appendChild(r);
          };
          row('renderer', [['V10', 'v10'], ['V11', 'v11'], ['V11 old cap', 'cap']], () => (R.v11force === false ? 'v10' : R.v11cap ? 'cap' : 'v11'),
            (v) => { R.v11force = v === 'v10' ? false : null; R.v11cap = v === 'cap' ? 2 : 0; });
          // V13 HD quality recovery: the rendering-quality modes, the candidate's parts one by one, the frame rate, and the tests
          row('quality', [['prod', 'prod'], ['1x', 'f1'], ['2x', 'f2'], ['3x', 'n3'], ['cand', 'cand']], () => R.rq.mode, (v) => R.rqSet(v));
          { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:4px;align-items:center;flex-wrap:wrap;pointer-events:auto;font:11px monospace;color:#cfe;background:rgba(0,0,0,0.55);padding:2px 4px';
            r.appendChild(Object.assign(document.createElement('span'), { textContent: 'parts' }));
            const bs = R.RQ_PARTS.map((k) => { const b = document.createElement('button'); b.textContent = k; b.style.cssText = 'font:12px monospace;min-height:30px;padding:0 7px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
              b.addEventListener('click', (e) => { e.stopPropagation(); const parts = {}; for (const j of R.RQ_PARTS) parts[j] = R.rq[j]; parts[k] = parts[k] ? 0 : 1; R.rqSet(R.rq.mode === 'prod' || R.rq.mode === 'cand' ? R.rq.mode : 'cand', parts); paint(); });
              r.appendChild(b); return [b, k]; });
            const paint = () => { for (const [b, k] of bs) b.style.background = R.rq[k] ? '#2a7' : '#345'; };
            paint(); setInterval(paint, 1000); panel.appendChild(r); }
          row('fps', [['30', 30], ['60', 60]], () => (window.__rhFpsGet ? window.__rhFpsGet() : 60), (v) => { if (window.__rhFps) window.__rhFps(v === 60); });
          row('test', [['large battle', 'fight'], ['emergency now', 'down'], ['log mode', 'log']], () => '',
            (v) => { if (v === 'fight' && window.__rhTestFight) window.__rhTestFight(); if (v === 'down' && R.forceDown) R.forceDown(); if (v === 'log') R.rqSet(R.rq.mode, Object.fromEntries(R.RQ_PARTS.map((k) => [k, R.rq[k]]))); });
          row('resolution', [['auto', 'auto'], ['DPR 1', 1], ['DPR 1.5', 1.5], ['DPR 2', 2]], () => (window.RH_DPR || 'auto'),
            (v) => { window.RH_DPR = v === 'auto' ? null : v; if (window.__rhLayout) window.__rhLayout(); });
          // (V13 Phase 1: the battlefield proportions candidate against today's, live in the battle: art.js V13, ui.js __v13Zoom)
          if (typeof V13 === 'object') {
            const zoomNow = () => { if (typeof window.__v13Zoom === 'function') window.__v13Zoom(); };
            row('V13', [['original', 'original'], ['115%', 'v13'], ['120%', 'v13alt']], () => V13.name, (v) => { V13.set(v); zoomNow(); });
            row('vehicles', [['100%', 1], ['115%', 1.15], ['120%', 1.2]], () => V13.veh, (v) => { V13.veh = v; });
            row('infantry', [['mode', 'null'], ['85%', 0.85], ['100%', 1]], () => (V13.inf == null ? 'null' : V13.inf), (v) => { V13.inf = v === 'null' ? null : v; });
            row('tracks', [['original', 'o'], ['V13', 'v']], () => (V13.trackRGB ? 'v' : 'o'), (v) => { const P = V13.PROFILES[v === 'v' ? 'v13' : 'original']; V13.trackA = P.trackA; V13.trackW = P.trackW; V13.trackRGB = P.trackRGB; });
            row('zoom', [['original', 0], ['V13', 1]], () => (V13.zoom ? 1 : 0), (v) => { V13.zoom = !!v; zoomNow(); });
          }
          row('', [['HD ' + (typeof HD !== 'undefined' && HD.on ? 'on: turn off' : 'off: turn on') + ' (reloads)', 'hd'], ['reset stats', 'reset'], ['copy stats', 'copy']], () => '',
            (v) => {
              if (v === 'hd') { ls('rh-hd', typeof HD !== 'undefined' && HD.on ? '0' : '1'); location.reload(); }
              if (v === 'reset') R.resetStats();
              if (v === 'copy') { const t = JSON.stringify(R.diag(), null, 1); if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => prompt('Stats', t)); else prompt('Stats', t); }
            });
        }
        document.body.appendChild(w);
      }
      box.textContent = `${(n * 1000 / (now - t0)).toFixed(0)} fps  draw ${(ms / n).toFixed(1)} ms (worst ${worst.toFixed(1)})\n${R.on && R.lit ? `WebGL ${R.quads || 0} quads ${R.calls || 0} calls` : '2D way'}`
        + (GLDIAG && R.diag ? '\n' + diagText(R.diag()) : '')
        + (GLDIAG ? `\nquality ${R.rqName()}  frame x${(R.rsK || 0).toFixed(2)}${R.rsDown ? ' DOWN' : ''}  vehicles ${typeof FRAME_LVL_RS !== 'undefined' && FRAME_LVL_RS ? FRAME_LVL_RS.toFixed(1) : (typeof FRAME_RS !== 'undefined' ? FRAME_RS.toFixed(1) : '-')}  light ${R.lite ? 'lite' : 'full'}  fps cap ${window.__rhFpsGet ? window.__rhFpsGet() : '-'}`
          + R.rqLog.slice(-4).map((e) => `\n  ${e.mode} ${e.sec}s: ${e.fps} fps p95 ${e.p95} p99 ${e.p99} >250 ${e.over250} GPU ${e.gpuMB} MB res ${e.resChanges} lost ${e.ctxLost}`).join('') : '');
      n = 0; ms = 0; worst = 0; t0 = now;
    };
    requestAnimationFrame(tick);
  }
  // (frame gaps since the page opened or the last Reset: the average frames a second, the median, p95, p99 and worst gap; recent:
  // the last 240 frames)
  // V12 Phase 2B (diagnostics only): stalls over 50 / 100 / 250 ms counted by phase (menu, loading, battle, paused, over:
  // ui.js GLR.phase), and the 12 worst kept with their phase, game time, map and minute of the session, so a device test can
  // tell a stall while loading from one in play.
  function stallNote(d) {
    const p = R.phase || 'menu', b = spk.ph[p] || (spk.ph[p] = [0, 0, 0]);
    b[0]++; if (d > 100) b[1]++; if (d > 250) b[2]++;
    const w = spk.worst;
    if (w.length < 12 || d > w[w.length - 1].ms) {
      w.push({ ms: Math.round(d), phase: p, gameT: typeof G !== 'undefined' && G ? Math.round(G.t) : null, map: typeof G !== 'undefined' && G ? G.mapId : null, min: +(performance.now() / 60000).toFixed(2) });
      w.sort((x, y) => y.ms - x.ms); if (w.length > 12) w.length = 12;
    }
  }
  R.spikes = () => { const a = spk.all.slice().sort((x, y) => x - y), r = spk.iv.slice().sort((x, y) => x - y), at = (A, f) => +(A[Math.min(A.length - 1, Math.floor(A.length * f))] || 0).toFixed(1);
    return { fps: spk.n && spk.last > spk.t0 ? +(spk.n * 1000 / (spk.last - spk.t0)).toFixed(1) : 0, frames: spk.n, p50: at(a, 0.5), p95: at(a, 0.95), p99: at(a, 0.99), max: +spk.max.toFixed(0), recentP95: at(r, 0.95), over50: spk.s50, over100: spk.s100, over250: spk.s250, byPhase: JSON.parse(JSON.stringify(spk.ph)), worst: spk.worst.slice() }; };
  function diagText(d) {
    return `frame ${d.frame.w}x${d.frame.h} @${d.frame.rs} (DPR ${d.frame.dpr}, zoom ${d.frame.zoom}) ${d.frame.v11 ? 'V11 ' + d.frame.filter + (d.frame.oneToOne ? ' 1:1' : '') : 'classic'}\n`
      + `MB fb ${d.mem.framebuffers} atlas ${d.mem.atlas} own ${d.mem.own} ground ${d.mem.ground} res ${d.mem.resources} (${d.res.tier ? 'tier ' + d.res.tier : 'full'})\n`
      + `avg ${d.spikes.fps} fps  p95 ${d.spikes.p95} p99 ${d.spikes.p99} max ${d.spikes.max} ms  >50 ${d.spikes.over50} >100 ${d.spikes.over100} >250 ${d.spikes.over250}\n`
      + `stalls >50/>100/>250 by phase: ${Object.entries(d.spikes.byPhase || {}).map(([k, v]) => k + ' ' + v.join('/')).join(', ') || 'none'}; worst ${(d.spikes.worst || []).slice(0, 3).map((w) => w.ms + ' ms ' + w.phase + (w.gameT != null ? ' t' + w.gameT : '')).join(', ') || '-'}\n`
      + `uploads ${d.up.atlas}/${d.up.own}/${d.up.ground}  allocs fb ${d.up.fb} tex ${d.up.created} res tiles ${d.mem.resTiles || 0} (made ${d.mem.resBuilt || 0}, evicted ${d.mem.resEvicted || 0})  res changes ${d.resChanges}  lost ${d.ctxLost}  renderer ${d.renderer}  DPR mode ${d.dprMode}`
      + (d.heapMB ? `  heap ${d.heapMB} MB` : '') + '\n'
      + `atlas pages ${d.mem.atlasPages}/${d.atlasMax}  emptied ${d.atlEmptied} full ${d.atlFull}  own textures ${d.mem.ownTextures} (evicted ${d.ownEvicted})  est. GPU ${d.gpuMB} MB\n`
      + `load ${d.load ? (d.load.ms / 1000).toFixed(1) + ' s' + (d.load.full ? '' : ' (timed out)') : '-'}  session ${d.sessionMin} min  since reset ${d.statsMin} min  map ${d.map}`;
  }
  { const m = /[?&]rq=(\w+)/.exec(q), parts = {}; for (const k of R.RQ_PARTS) if (new RegExp('[?&]rq_' + k + '=1\\b').test(q)) parts[k] = 1;
    if (m || Object.keys(parts).length) { R.rq = Object.assign({ mode: 'prod', dpr: 0, hold: 0 }, Object.fromEntries(R.RQ_PARTS.map((k) => [k, 0])), R.RQ_MODES[m && R.RQ_MODES[m[1]] ? m[1] : 'prod'], parts); R.rq.mode = m && R.RQ_MODES[m[1]] ? m[1] : 'prod';
      if (typeof window !== 'undefined') { window.RH_RQ = R.rq; if (R.rq.dpr) window.RH_DPR = R.rq.dpr; } } }
  if (!R.on) return R;
  const GL_STEP = 16, TEX_MAX = 140;
  // HD graphics (art.js HD): the frame (the scene, its depth and normals, the lit frame) is RS times the view's size, so the
  // HD sprites' pixels show. Everything is still placed in view pixels (uSize stays the view's size): only the
  // framebuffers and viewports are RS times larger, and the light pass works its view position back (uRS).
  let RS = typeof HD !== 'undefined' && HD.on ? HD.FK || HD.K : 1;   // (art.js HD.FK: 4 since 2026-11-29; the ground's own HD.K stays 2)
  R.rs = RS; R.rsDown = null;   // (main 2026-12-02: rsDown, the frame stepped down for the rest of a battle when the GPU cannot keep up: frameTick)
  // Adaptive frame (RA2 build; the default since 2026-11-30, after the owner's 1 v 1 on a phone stood frozen some 20 s at the
  // start: the fixed 4x frame, four times the screen's pixels at a phone's usual zoom, kept frames slow, so the loading card
  // waited its full SETTLE_MAX; ?frs=fixed for the fixed frame, to compare): the frame at 2 px a view px while the
  // screen shows 2 or fewer (a phone at its usual zoom: the frame then is the screen's own size, nothing stretched or
  // shrunk on the way), at HD.FK when zoomed in further. The pictures stay the HD ones: the vehicles' 2x frames are their
  // masters made smaller once offline (pack.py), the structures' HD sheets are 2x anyway.
  R.frs = typeof HD !== 'undefined' && HD.on && typeof location !== 'undefined' && !/[?&]frs=fixed\b/.test(location.search) ? 'auto' : 'fixed';
  const frsPick = () => {
    if (R.frs !== 'auto') return;
    const c = typeof document !== 'undefined' && document.getElementById('game'), z = typeof window !== 'undefined' && window.__ps && window.__ps.cam ? window.__ps.cam.z : 1;
    const k = c && c.style.width ? z * c.width / parseFloat(c.style.width) : 4;
    R.rs = RS = k <= 2.001 ? 2 : HD.FK;
  };
  const RS0 = typeof HD !== 'undefined' && HD.on ? HD.K : 1;   // (V11: HD on; the frame itself follows RS)
  // V11 Phase 2 (owner, 2026-12-01; Copper Bluffs, MAPS `hdV11`, with HD on; ?v11p2=0 for the frame as before): the frame is
  // the drawing buffer's own size, RS = the screen's pixels a view pixel (zoom x devicePixelRatio, as ui.js sets R.screenK),
  // not HD.K: it no longer grows as the camera zooms out, and is put on the screen 1:1. The pictures are sampled from atlas
  // pages padded and extruded by ATL_PAD px, with mipmaps (R.v11filter 'mip'; 'linear' or 'nearest' to compare, ?v11filter=).
  const V11_OFF = /[?&]v11p2=0\b/.test(q), V11F = /[?&]v11filter=(nearest|linear|mip)\b/.exec(q), V11CAP = /[?&]v11cap=([\d.]+)/.exec(q);
  R.v11cap = V11CAP ? +V11CAP[1] : 0;   // (?v11cap=2, for measuring on a device: the frame no finer than 2 px a view px when zoomed in, as before; 0: none)
  R.v11filter = V11F ? V11F[1] : 'mip';
  R.screenK = 0;
  R.v11 = false;   // (this frame: the screen-sized frame and its sampling in use)
  R.up = { atlas: 0, own: 0, mips: 0, ground: 0, created: 0, fb: 0 };   // (texture uploads and creations, for the diagnostics)
  R.v11force = null;   // (tests: false draws this map as before, without reloading)
  const v11Want = () => !V11_OFF && R.v11force !== false && RS0 > 1 && typeof G !== 'undefined' && G && typeof MAPS !== 'undefined' && !!(MAPS[validMap(G.mapId)] || {}).hdV11;
  const fpx = (v) => Math.max(1, Math.round(v * RS));   // (frame px from view px)
  let FW = 1, FH = 1, cv = null, gl = null, P = null, loc = null, failed = false;
  const VS = `#version 300 es
in vec2 aP; in float aD; in vec2 aW; in vec2 aN; uniform vec2 uCam, uSize; out vec2 vW; out vec2 vN;
void main() { vec2 s = (aP - uCam) / uSize * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, aD, 1.0); vW = aW; vN = aN; }`;
  const FS = `#version 300 es
precision highp float; in vec2 vW; in vec2 vN; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
uniform sampler2D uT, uD, uLow, uPatch, uPv; uniform vec2 uT0, uS0, uSS; uniform float uTile, uWorld, uLowOnly, uPatchK, uPatchS, uPvOn, uPvS, uFade, uRes;
uniform sampler2D uWa, uWb; uniform float uWater, uWm, uWet, uRain, uTime, uSnowy;
uniform highp sampler2DArray uDet; uniform float uDetK, uDetSnow; uniform sampler2D uGrassT, uDirtT, uRockyT, uCellT, uDryT, uGRockT, uSandT, uWaterT; uniform float uGrassK, uTimeG, uV6, uV7, uV8, uV11;
float vno(vec2 p);
const float GRASS_GAIN = ${TERRAIN_TUNE.grassGain.toFixed(3)};   // (the grass texture's brightness, apart from the colour grade: art.js TERRAIN_TUNE)
const float GRASS_VAR = ${TERRAIN_TUNE.grassVar.toFixed(3)};
const float GRASS_DETAIL = ${TERRAIN_TUNE.grassDetail.toFixed(3)};   // (structural pass: small tufts and patches, and a third layer against the repeat)   // (slow, irregular light and yellower drifts in it, never brown)
// Photo detail (textures/ground-detail.webp, CC0 photos from Poly Haven, each layer's colour averaging mid grey): the
// painted ground multiplied by the photo of what it looks like it is (grass, earth, sand, snow, picked by its colour),
// at two scales turned against each other so the repeat does not show.
vec3 detail(vec3 c, vec2 w) {
  if (uDetK <= 0.0 && uGrassK <= 0.0) return c;
  vec4 cellV8 = uV8 > 0.5 ? texture(uCellT, w / uWorld) : vec4(0.0);   // (V8: green, tracks; blue, ramps)
  float lum = dot(c, vec3(0.3, 0.59, 0.11)), sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float sn = max(smoothstep(0.5, 0.7, lum) * (1.0 - smoothstep(0.07, 0.16, sat)), uDetSnow * smoothstep(0.35, 0.55, lum));
  float gr = smoothstep(-0.03, 0.03, c.g - c.r) * (1.0 - sn), sa = smoothstep(0.42, 0.58, lum) * (1.0 - sn) * (1.0 - gr);
  float di = max(0.0, 1.0 - sn - gr - sa);
  // (concrete: a grey with next to no colour, Copper Bluffs' pads, is left as painted, not taken for earth or grass)
  float co = (1.0 - smoothstep(0.05, 0.09, sat)) * (1.0 - sn);   // (V2: wide enough for the pads' weathered grey)
  gr *= 1.0 - co; sa *= 1.0 - co; di *= 1.0 - co;
  // (not water: its blue, deep in the painted colour, read as grass and the pond came out as a meadow)
  float wet = smoothstep(0.0, 0.06, c.b - max(c.r, c.g) * 0.8);
  gr *= 1.0 - wet; sa *= 1.0 - wet; di *= 1.0 - wet; sn *= 1.0 - wet;
  vec2 a = w / 72.0, b = mat2(0.8, -0.6, 0.6, 0.8) * w / 181.0 + 0.37;
  vec3 d = vec3(0.0);
  if (gr > 0.01) d += gr * mix(texture(uDet, vec3(a, 0.0)).rgb, texture(uDet, vec3(b, 0.0)).rgb, 0.4);
  if (di > 0.01) d += di * mix(texture(uDet, vec3(a, 1.0)).rgb, texture(uDet, vec3(b, 1.0)).rgb, 0.4);
  if (sa > 0.01) d += sa * mix(texture(uDet, vec3(a, 2.0)).rgb, texture(uDet, vec3(b, 2.0)).rgb, 0.4);
  if (sn > 0.01) d += sn * mix(texture(uDet, vec3(a, 3.0)).rgb, texture(uDet, vec3(b, 3.0)).rgb, 0.4);
  d += vec3(0.502) * max(0.0, 1.0 - sn - gr - sa - di);   // (water and anything else none of the four: left as painted)
  d = mix(vec3(dot(d, vec3(0.333))), d, 0.5);   // (mostly its light and shade: the painted colour stays the map's)
  vec3 r = c * mix(vec3(1.0), d * 1.992, uDetK);
  // The owner's painted grass (textures/grass-pic.webp, from their own reference picture): it takes the place of the painted
  // grass, with the painted ground's light and shade (hills, worn edges, patches) kept on it.
  if (uGrassK > 0.0 && gr > 0.01) {
    vec3 t = mix(texture(uGrassT, w / 60.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 137.0 + 0.31).rgb, 0.25);   // (the owner's grass tile, 2026-11-29)
    // (V8 Phase 1, Copper Bluffs: the tile larger on the ground (96 px a repeat, not 60: at play zoom a 60 px repeat put ~7
    // texels on each screen pixel, so its blades were averaged into a carpet), and its two turned copies switched between
    // in patches instead of averaged (an average halves the blades' contrast))
    if (uV8 > 1.5) t = mix(texture(uGrassT, w / 192.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 233.0 + 0.31).rgb, smoothstep(0.44, 0.56, vno(w / 300.0 + 2.9)));   // (V8 Phase 2: the supplied tile, 8 cells a repeat as drawn for)
    else if (uV8 > 0.5) t = mix(texture(uGrassT, w / 96.0).rgb, texture(uGrassT, mat2(0.8, -0.6, 0.6, 0.8) * w / 121.0 + 0.31).rgb, smoothstep(0.44, 0.56, vno(w / 150.0 + 2.9)));
    float sh = clamp(lum / 0.40, 0.8, 1.2);   // (narrow: the reference picture's grass is even)
    // the owner's map picture (2026-11-28): a clear green, not olive (its grass averages (87, 100, 25)), in broad patches of
    // lighter yellow-green meadow and deeper green, a few hundred px across
    float mv = vno(w / 190.0) * 0.6 + vno(w / 75.0 + 7.3) * 0.4;
    // (the owner's textures, 2026-11-29: green grass, dry grass in broad patches through it, and here and there grass with stones)
    vec3 dry = texture(uDryT, w / 64.0 + 0.17).rgb, gro = texture(uGRockT, w / 70.0 + 0.41).rgb;
    if (uV8 < 1.5) t = mix(t, dry, smoothstep(0.6, 0.82, mv) * (uV8 > 0.5 ? 0.22 * (1.0 - cellV8.b) : 0.6));   // (V2: dry patches fewer and fainter: less brown; V8: fainter still, none on the ramps)
    if (uV8 > 1.5) {   // (V8 Phase 2: the dry-grass slot holds the worn grass: on the ramps, beside the tracks (uCellT green, the grass
      // pixels there) and in a few soft patches; the stony-grass slot holds the track earth, so no stony patches here)
      vec3 worn = texture(uDryT, w / 176.0 + 0.17).rgb;
      t = mix(t, worn, clamp(max(max(cellV8.b * 0.38, cellV8.g * 0.45), smoothstep(0.66, 0.86, mv) * 0.25), 0.0, 0.5));
    } else
    t = mix(t, gro, smoothstep(0.74, 0.86, vno(w / 260.0 + 3.7) * 0.7 + vno(w / 90.0 + 1.9) * 0.3));
    if (GRASS_DETAIL > 0.0 && uV8 < 0.5) {   // (a third, turned layer of the tile breaks its 60 px repeat; small, zero-mean tufts, darker clumps and sunlit blades)
      t = mix(t, texture(uGrassT, mat2(-0.47, 0.88, -0.88, -0.47) * w / 97.0 + 0.53).rgb, 0.22 * GRASS_DETAIL);
      float tf = vno(w / 7.0 + 1.7), cl = vno(w / 19.0 + 4.2);
      t *= 1.0 + ((tf - 0.5) * 0.16 + (smoothstep(0.62, 0.8, cl) - 0.18) * -0.18 + (smoothstep(0.7, 0.85, vno(w / 4.0)) - 0.15) * 0.12) * GRASS_DETAIL;
    }
    if (uV8 > 0.5) {   // (V8: small clumps a few pixels across on screen: darker tufts and sunlit tips, in two sizes, from the ground's own
      // position (no texture), with a slow change in how dense they are; and a touch richer green, less yellow)
      float c1 = vno(w / 2.6 + 0.7), c2 = vno(w / 5.5 + 4.1), dens = 0.6 + 0.4 * vno(w / 64.0 + 8.3);
      t *= 1.0 + ((smoothstep(0.58, 0.82, c1) - 0.2) * 0.1 - (smoothstep(0.6, 0.86, c2) - 0.18) * 0.2) * dens * (uV8 > 1.5 ? 0.4 : 1.0);   // (Phase 2: the tile has its own clumps)
      t *= uV8 > 1.5 ? vec3(0.99, 0.97, 1.4) : vec3(0.97, 1.01, 0.86);   // (Phase 2: the supplied grass has little blue (17 of 34 asked): a little back)
      t = mix(t, t * vec3(0.93, 0.98, 0.95), cellV8.b * 0.8);   // (the ramps: no sunny yellow)
      if (uV8 > 2.5) {   // (Phase 3: broad, soft meadow light and shade, a few hundred px across; the darker drifts a deeper green, the
        // lighter not yellower; about even on average)
        float mv8 = vno(w / 430.0 + 1.3) * 0.6 + vno(w / 180.0 + 6.1) * 0.4;
        t *= 1.0 + (mv8 - 0.5) * 0.18;
        t = mix(t, t * vec3(0.93, 1.0, 0.9), smoothstep(0.5, 0.3, mv8) * 0.6);
      }
    }
    t *= GRASS_GAIN;   // (the grass's own brightness, apart from the grade)
    if (uV11 > 0.5) {   // (V11 Phase 3, Copper Bluffs: the grass a warm olive, not lime: a little less saturated, green down and red up;
      // richer midtones (a gentle curve about the grass's middle) and more of the painted shade kept (sh below), so the baked shade
      // under woods, rocks and crag feet reads as depth)
      float lt = dot(t, vec3(0.3, 0.59, 0.11));
      t = mix(vec3(lt), t, 0.88) * vec3(1.045, 0.955, 1.02);
      t = 0.36 + (t - 0.36) * 1.1;
    }
    t *= 1.0 + (vno(w / 170.0) - 0.5) * GRASS_VAR * 2.0 + (vno(w / 47.0 + 5.1) - 0.5) * GRASS_VAR;
    t = mix(t, t * vec3(1.06, 1.04, 0.84), smoothstep(0.55, 0.85, vno(w / 230.0 + 2.3)) * GRASS_VAR * 3.0);
    // (V7 Phase 1, Copper Bluffs only: low growth painted in a deep green no grass has (green over red above about 1.6;
    // grass reaches 1.43) keeps more of its painted light and shade, so shrubs, the forest floor and contact shadows show
    // through the grass texture: darker below, lit on top, a deeper green)
    if (uV7 > 0.5) { float lv = smoothstep(1.45, 1.62, c.g / max(c.r, 0.02)) * (1.0 - wet); sh = mix(sh, clamp(lum / 0.40, 0.38, 1.4), lv); t *= mix(vec3(1.0), vec3(0.8, 0.97, 0.7), lv); }
    if (uV8 > 0.5) sh = min(sh, mix(1.2, 1.06, cellV8.b));   // (V8: the lit side of a ramp not bleached)
    if (uV11 > 0.5) sh = min(sh, clamp(lum / 0.40, 0.66, 1.2));   // (V11 Phase 3: darker painted shade comes through)
    r = mix(r, t * sh, gr * uGrassK);
  }
  // bare earth and sand: a photo of a trodden path (textures/dirt-pic.webp, Poly Haven CC0) in the map picture's tan, pebbles
  // and a few tufts in it, instead of the painted earth's smooth colour
  if (uGrassK > 0.0 && di + sa > 0.01) {
    vec3 t = mix(texture(uDirtT, w / 64.0).rgb, texture(uSandT, w / 64.0 + 0.29).rgb, sa / max(di + sa, 1e-3));   // (the owner's dirt and sand, 2026-11-29)
    float sh = clamp(lum / 0.50, 0.75, 1.25);
    if (uV8 > 0.5) {   // (V8: on the tracks (uCellT green) and ramps (blue): the earth, never the bright sand; a muted brown-ochre, and
      // more of the painted light kept, so the faint ruts and the grass creeping in show)
      float rdk = max(cellV8.g, cellV8.b);
      vec3 dt = uV8 > 1.5 ? mix(texture(uGRockT, w / 144.0).rgb, texture(uGRockT, mat2(0.8, -0.6, 0.6, 0.8) * w / 173.0 + 0.4).rgb, smoothstep(0.44, 0.56, vno(w / 260.0 + 5.3))) * (uV8 > 2.5 ? vec3(1.3, 1.44, 1.38) : vec3(1.2, 1.31, 1.3))   // (Phase 3: toward the target's (160, 133, 65))   // (V8 Phase 2: the supplied track earth, 6 cells a repeat)
        : mix(texture(uDirtT, w / 72.0).rgb, texture(uSandT, mat2(0.8, -0.6, 0.6, 0.8) * w / 90.0 + 0.4).rgb, 0.5) * vec3(1.06, 1.17, 0.96);   // (the dirt tile alone is red-brown: half the sand's ochre in it, less blue)
      t = mix(t, dt, rdk);
      sh = mix(sh, clamp(lum / 0.5, 0.55, 1.16), rdk);
    }
    r = mix(r, t * sh, (di + sa) * uGrassK);
    if (uV8 > 1.5) r = mix(r, texture(uDryT, w / 176.0 + 0.17).rgb * GRASS_GAIN * vec3(0.99, 0.97, 1.4) * clamp(lum / 0.42, 0.8, 1.06), (uV8 > 2.5 ? max(cellV8.b, cellV8.a) : cellV8.b) * (1.0 - cellV8.g) * (uV8 > 2.5 ? 0.72 : 0.6) * (di + sa) * uGrassK);   // (Phase 3: also the sandy patches a few cells from a crag's foot (uCellT alpha); the foot itself, its scree and talus, as they are)   // (V8 Phase 2: bare patches on a ramp (not its track) mostly the worn grass: a grassy slope, a little worn)
  }
  // open water: the owner's water texture, drifting slowly, with the painted water's light and dark (deep, shallow) kept
  if (uGrassK > 0.0 && wet > 0.01) {
    vec2 q = w / 90.0 + vec2(uTimeG * 0.006, uTimeG * 0.0025);
    vec3 t = mix(texture(uWaterT, q).rgb, texture(uWaterT, mat2(0.8, -0.6, 0.6, 0.8) * w / 133.0 - vec2(uTimeG * 0.004, 0.0)).rgb, 0.35);
    if (uV6 > 1.5 && uV6 < 2.5) {   // (V6 Phase 2: the repeat and drift damped toward the texture's own mean (its smallest mip), with a third, still, turned layer at another scale, so no repeat lines up)
      vec3 tm = textureLod(uWaterT, w / 90.0, 9.0).rgb, t3 = texture(uWaterT, mat2(0.6, 0.8, -0.8, 0.6) * w / 211.0 + 0.17).rgb;
      t = tm + (t - tm) * 0.45 + (t3 - tm) * 0.2;
    }
    r = mix(r, t * (uV6 > 2.5 ? 1.0 : 1.25) * clamp(lum / 0.3, 0.8, 1.25), wet * uGrassK * smoothstep(0.08, 0.3, c.b - c.r));
    if (uV6 > 2.5) r = mix(r, r * vec3(1.78, 1.37, 1.23) * (1.0 + (vno(w / 41.0 + vec2(uTimeG * 0.03, uTimeG * 0.012)) - 0.5) * 0.05 + (vno(w / 13.0 - vec2(uTimeG * 0.02, 0.0)) - 0.5) * 0.02), wet * smoothstep(0.08, 0.3, c.b - c.r));   // (only real water: "wet" alone also took neutral grey (concrete) and the crags' cool stone, and tinted them; V6 Phase 4 fix)   // (the supplied tile: calibrated so it shows on screen as its own colour (the light and the scene's grade darken and cool water: measured 30,49,78 for a 54,67,96 tile), only the soft ripples)
    else if (uV6 > 0.5) {   // (V6: the target's muted slate blue: less saturated, a touch warmer; measured (38,60,96) -> about (53,65,94))
      vec3 sl = mix(r, vec3(dot(r, vec3(0.3, 0.59, 0.11))), 0.32) * vec3(1.27, 1.16, 1.18);
      if (uV6 > 1.5) {   // (Phase 2: softer, broader ripples; the texture itself damped where it is sampled, above)
        sl *= 1.0 + (vno(w / 41.0 + vec2(uTimeG * 0.03, uTimeG * 0.012)) - 0.5) * 0.05 + (vno(w / 13.0 - vec2(uTimeG * 0.02, 0.0)) - 0.5) * 0.02;
      } else sl *= 1.0 + (vno(w / 23.0 + vec2(uTimeG * 0.05, uTimeG * 0.02)) - 0.5) * 0.06;   // (slow, faint ripples of light)
      r = mix(r, sl, wet * smoothstep(0.08, 0.3, c.b - c.r));   // (only real water: V6 Phase 4 fix, as above)
    }   // (the owner's second water tile, 2026-11-29, is already the deep navy of their map picture: lifted only a little; the first was darker, 2.1)
  }
  // rocky ground round the rock outcrops (uCellT: a texel a cell, 1 on loose rock cells), its edge ragged
  if (uGrassK > 0.0) {
    float rk = smoothstep(0.3, 0.6, texture(uCellT, w / uWorld).r + (vno(w / 9.0) - 0.5) * 0.35 + (vno(w / 3.5) - 0.5) * 0.12) * (1.0 - wet);
    if (rk > 0.01) r = mix(r, texture(uRockyT, w / 52.0).rgb * clamp(lum / 0.42, 0.8, 1.2), rk * uGrassK);
  }
  return r;
}
// (a hash with no sin(): sin of large numbers loses precision on GPUs and the noise turned to speckle far into the map)
float hsh(vec2 p) { vec3 q = fract(vec3(mod(p, 4096.0).xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vno(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), u.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), u.x), u.y); }
// Rain on standing water: rings spreading from drops, a few per cell of a 9 px grid (two grids, offset), each its own time.
float rings(vec2 p) {
  float r = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 g = p / 9.0 + float(k) * vec2(0.37, 0.61), id = floor(g), f = fract(g) - 0.5 - (vec2(hsh(id), hsh(id + 7.0)) - 0.5) * 0.5;
    float t = fract(uTime * (0.7 + hsh(id + 3.0) * 0.6) + hsh(id + 5.0)), d = length(f * vec2(1.0, 1.35));
    r += smoothstep(0.05, 0.0, abs(d - t * 0.48)) * (1.0 - t) * step(hsh(id + 11.0), 0.25 + uRain * 0.6);
  }
  return r;
}
// The rain's water on the ground (look.js flowing water: depth, how much runs and which way, per cell, smoothed between
// cells): wet ground darker and a little glossy, pools whose edges follow the water (a little noise, no stamped shapes)
// reflecting the overcast sky with rings from the rain, and where water runs its surface sliding downhill (a flow map:
// two layers of ripple noise moving along the flow, blended so neither jumps back).
vec3 water(vec3 c, vec2 w) {
  vec4 a = mix(texture(uWa, w / uWorld), texture(uWb, w / uWorld), uWm);
  float depth = a.r * 2.0, flux = a.g; vec2 dir = a.ba * 2.0 - 1.0;
  float wetL = uWet * (0.6 + 0.4 * smoothstep(0.02, 0.18, depth + flux * 0.25));
  c *= 1.0 - 0.24 * wetL; c = mix(c, c * vec3(0.93, 0.97, 1.03), wetL * 0.6);   // soaked: darker, a little cooler
  float e = depth + (vno(w / 6.0) - 0.5) * 0.12 + (vno(w / 2.2) - 0.5) * 0.05 + (hsh(floor(w)) - 0.5) * 0.012;
  float pool = smoothstep(0.205, 0.222, e), rim = smoothstep(0.16, 0.205, e) * (1.0 - pool), shore = pool * (1.0 - smoothstep(0.222, 0.245, e));
  vec3 sky = uSnowy > 0.5 ? vec3(0.62, 0.68, 0.76) : vec3(0.5, 0.58, 0.64);
  // running water: ripple noise carried along the flow
  // Running water, in the flow's own frame (along it, across it): each of the four nearest cells' patterns with that cell's
  // own direction, blended (a direction smoothed between cells, turning every pixel, scrambled the pattern into speckle).
  ivec2 N = textureSize(uWa, 0); float cp = uWorld / float(N.x);
  vec2 cf = w / cp - 0.5, fw = fract(cf); ivec2 i0 = ivec2(floor(cf));
  float ph = fract(uTime * 0.45), ph2 = fract(uTime * 0.45 + 0.5), sp = 10.0 + flux * 16.0, run = 0.0, riv = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1), ci = clamp(i0 + o, ivec2(0), N - 1);
    vec4 tq = mix(texelFetch(uWa, ci, 0), texelFetch(uWb, ci, 0), uWm);
    vec2 d = tq.ba * 2.0 - 1.0; d = length(d) > 0.01 ? normalize(d) : vec2(0.0, 1.0);
    vec2 pp = vec2(-d.y, d.x); float al = dot(w, d), ac = dot(w, pp);
    float wk = (o.x == 1 ? fw.x : 1.0 - fw.x) * (o.y == 1 ? fw.y : 1.0 - fw.y);
    float n1 = vno(vec2((al - ph * sp) / 5.0, ac / 1.3) + 3.1), n2 = vno(vec2((al - ph2 * sp) / 5.0, ac / 1.3) + 9.7);
    run += mix(n1, n2, abs(2.0 * ph - 1.0)) * wk;
    riv += vno(vec2(ac / 3.0, al / 14.0) + vno(w / 9.0) * 1.5) * wk;
  }
  float runK = smoothstep(0.3, 0.75, flux) * wetL;
  // the pool: dark (the ground dimly under it) with the grey sky's sheen drifting over it, a thin bright line at its edge
  float sheen = 0.45 + 0.55 * smoothstep(0.25, 0.85, vno(w / 15.0 + vec2(uTime * 0.02, 0.0)));
  vec3 wcol = mix(vec3(0.17, 0.22, 0.25), c, 0.22) + sky * 0.34 * sheen;
  float rr = rings(w) * uRain;
  wcol += vec3(0.75, 0.82, 0.88) * (rr * 0.32 + smoothstep(0.62, 0.8, run) * runK * 0.2);
  c = mix(c, c * 0.66, rim);   // the soaked mud round it
  c = mix(c, wcol, pool);
  c += sky * shore * 0.35;
  // water running down a slope: a glossy film along its way (edges broken by noise), with the moving shimmer on it
  // rivulets: narrow lines of water along the flow, wandering (noise across the flow, stretched along it), more of them
  // and wider where more runs
  float film = runK * (1.0 - pool) * smoothstep(0.73 - flux * 0.15, 0.81 - flux * 0.12, riv);
  c = mix(c, c * 0.62 + sky * 0.2, film);
  c += vec3(0.72, 0.8, 0.87) * smoothstep(0.55, 0.8, run) * film * 0.55;
  return c;
}
float sl(float b, float s) { float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b); }
void main() {
  vec2 uv = (vW - uT0) / uTile;
  if (uRes > 0.5) {   // (stage 6: the compressed sheet, uT, with the tile's overlay of marks, uD, premultiplied)
    vec3 b = texture(uT, (vW - uS0) / uSS).rgb; vec4 v = texture(uD, uv);
    vec3 g = detail(b, vW) * (1.0 - v.a) + v.rgb; if (uWater > 0.5) g = water(g, vW);
    o = vec4(g, 1.0); o1 = vec4(vN * 0.5 + 0.5, 0.0, 1.0); return;
  }
  // The stand-in for a tile not uploaded yet: the blurred preview where it is done, else a pixel a cell; a tile just in
  // fades in over it (uFade 0 to 1) rather than popping in.
  vec4 lo = uPvOn > 0.5 ? texture(uPv, vW / uPvS) : texture(uLow, vW / uWorld);
  vec4 c = uLowOnly > 0.5 ? lo : texture(uT, uv);
  vec4 d = texture(uD, uv); c.rgb = mix(c.rgb, d.rgb, d.a * (1.0 - uLowOnly));
  if (uLowOnly < 0.5 && uFade < 1.0) c.rgb = mix(lo.rgb, c.rgb, uFade);
  if (uPatchK > 0.0) { vec4 p = texture(uPatch, vW / uPatchS); vec3 s = vec3(sl(c.r, p.r), sl(c.g, p.g), sl(c.b, p.b)); c.rgb = mix(c.rgb, s, p.a * uPatchK); }
  c.rgb = mix(c.rgb, detail(c.rgb, vW), 1.0 - d.a * (1.0 - uLowOnly));   // (not under the marks of battle)
  if (uWater > 0.5 && uLowOnly < 0.5) c.rgb = water(c.rgb, vW);
  o = vec4(c.rgb, 1.0); o1 = vec4(vN * 0.5 + 0.5, 0.0, 1.0);   // (o1: the normals' layer; the ground's from the hills (stage 5): flat ground (0, 0) is lit as 2D)
}`;
  function init() {
    // Stage 5: the WebGL canvas is on the page, under the 2D one (#game), the size of the screen: the frame is drawn
    // into it (R.present) instead of being copied into the 2D view, which keeps only the HUD bits, the shroud and the
    // placement grid (on a transparent view and screen).
    cv = document.createElement('canvas'); cv.id = 'gl';
    cv.style.cssText = 'position:fixed;left:0;top:var(--ts);display:none;pointer-events:none';
    const game = document.getElementById('game'); if (game && game.parentNode) game.parentNode.insertBefore(cv, game);
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) { failed = true; return false; }
    // What the GPU was handed since the last frame report (report.js noteFrame takes and empties it): the iPhone froze
    // 3-4 s a few times at the start of a battle with the game's own code taking ~3 ms, so the stall is in the
    // graphics process; these say which kind of work came just before it. tx/txMB: textures made and their size,
    // up/upMB: uploads, pg: programs linked, fb: framebuffers and renderbuffers made, bl: blend states first used.
    R.ev = { tx: 0, txMB: 0, up: 0, upMB: 0, pg: 0, fb: 0, bl: 0 };
    try {
      const ev = R.ev, MB = 1 / 1048576, blSeen = new Set();
      const size = (a) => { const s = a[a.length - 1]; return s && (s.width || s.videoWidth) ? (s.width || s.videoWidth) * (s.height || s.videoHeight) * 4 : s && s.byteLength ? s.byteLength : 0; };
      const wrap = (k, f) => { const o = gl[k].bind(gl); gl[k] = function () { try { f(arguments); } catch (_) {} return o.apply(null, arguments); }; };
      wrap('texStorage2D', (a) => { ev.tx++; ev.txMB += a[3] * a[4] * 4 * MB; });
      wrap('texImage2D', (a) => { ev.up++; ev.upMB += (a.length >= 9 ? a[3] * a[4] * 4 : size(a)) * MB; });
      wrap('texSubImage2D', (a) => { ev.up++; ev.upMB += (a.length >= 9 ? a[4] * a[5] * 4 : size(a)) * MB; });
      wrap('linkProgram', () => { ev.pg++; });
      wrap('createFramebuffer', () => { ev.fb++; });
      wrap('renderbufferStorage', () => { ev.fb++; });
      wrap('blendFunc', (a) => { const k = a[0] + ':' + a[1]; if (!blSeen.has(k)) { blSeen.add(k); ev.bl++; } });
      wrap('blendFuncSeparate', (a) => { const k = a.join(':'); if (!blSeen.has(k)) { blSeen.add(k); ev.bl++; } });
    } catch (_) {}
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); R.gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 160); } catch (_) {}
    cv.addEventListener('webglcontextrestored', () => note('context restored'));
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; R.ctxLost++; unlive(); note('context lost'); lose('context lost'); });   // (handled: the 2D way carries on)
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P = gl.createProgram(); gl.attachShader(P, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(P, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P);
    loc = {};
    for (const n of ['uCam', 'uSize', 'uT', 'uD', 'uLow', 'uPatch', 'uT0', 'uTile', 'uWorld', 'uLowOnly', 'uPatchK', 'uPatchS', 'uPv', 'uPvOn', 'uPvS', 'uFade', 'uRes', 'uS0', 'uSS',
      'uWa', 'uWb', 'uWater', 'uWm', 'uWet', 'uRain', 'uTime', 'uSnowy', 'uDet', 'uDetK', 'uDetSnow', 'uGrassT', 'uDirtT', 'uRockyT', 'uCellT', 'uDryT', 'uGRockT', 'uSandT', 'uWaterT', 'uTimeG', 'uGrassK', 'uV6', 'uV7', 'uV8', 'uV11']) loc[n] = gl.getUniformLocation(P, n);
    for (const n of ['aP', 'aD', 'aW', 'aN']) loc[n] = gl.getAttribLocation(P, n);
    gl.uniform1i(loc.uT, 0); gl.uniform1i(loc.uD, 1); gl.uniform1i(loc.uLow, 2); gl.uniform1i(loc.uPatch, 3); gl.uniform1i(loc.uPv, 4); gl.uniform1i(loc.uWa, 5); gl.uniform1i(loc.uWb, 6); gl.uniform1i(loc.uDet, 7); gl.uniform1i(loc.uGrassT, 8); gl.uniform1i(loc.uDirtT, 9); gl.uniform1i(loc.uRockyT, 10); gl.uniform1i(loc.uCellT, 11); gl.uniform1i(loc.uDryT, 12); gl.uniform1i(loc.uGRockT, 13); gl.uniform1i(loc.uSandT, 14); gl.uniform1i(loc.uWaterT, 15);
    R.buf = gl.createBuffer(); R.ibuf = gl.createBuffer();
    R.none = texFrom(null);
    return true;
  }
  function linSampler() {
    if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    return R.linS;
  }
  function texFrom(src, repeat) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, repeat ? gl.LINEAR : gl.NEAREST);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }
  // Per battle: tile textures (k -> { t: the tile object uploaded, ver, g, d }), each tile's mesh, the stand-in.
  let S = null;
  function state() {
    if (!S || S.G !== G || S.ground !== G.ground) {
      if (S) { for (const e of S.tex.values()) { gl.deleteTexture(e.g); if (e.d) gl.deleteTexture(e.d); } if (S.low) gl.deleteTexture(S.low); if (S.pv) gl.deleteTexture(S.pv); for (const m of S.mesh.values()) { gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } }
      if (S) { const old = S.res; if (old && old.state !== 'off') { old.state = 'off'; resFree(old); } }
      S = { G, ground: G.ground, tex: new Map(), mesh: new Map(), low: null, lowSrc: null, patch: null, pv: null, pvN: 0, pvAt: 0, pvSrc: null, frame: 0 };
      try { resStart(); } catch (err) { S.res = { state: 'off' }; note('resident off: ' + (err && err.message)); }
    }
    return S;
  }
  // The mesh of one tile: (X, Y) on the view plane lifted by the raised ground, depth, world (x, y); and its triangles.
  function meshOf(k, A) {
    let m = S.mesh.get(k);
    if (m) return m;
    const [x0, y0] = A.at(k), T = A.T, N = Math.ceil(Math.min(T, WORLD - x0) / GL_STEP), M = Math.ceil(Math.min(T, WORLD - y0) / GL_STEP);
    const v = new Float32Array((N + 1) * (M + 1) * 7), D = 2 * WORLD, E = GL_STEP / 2, lift = (x, y) => (typeof gLift === 'function' ? gLift(x, y, true) : 0);
    let o = 0;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const x = Math.min(x0 + i * GL_STEP, WORLD, x0 + T), y = Math.min(y0 + j * GL_STEP, WORLD, y0 + T), L = typeof gLift === 'function' ? gLift(x, y, true) : 0, [X, Y] = toView(x, y);
      v[o++] = X; v[o++] = Y - L; v[o++] = 1 - 2 * (x * VIEW.s + y * VIEW.c + 64) / (D + 128); v[o++] = x; v[o++] = y;
      // (stage 5) The surface's direction from the drawn height (view px up; world units of height: / VK), turned with the
      // view as the pictures' normal maps are (x right, y toward the camera): x and y kept, the shader works out z.
      const hx = (lift(x + E, y) - lift(x - E, y)) / (2 * E * VK), hy = (lift(x, y + E) - lift(x, y - E)) / (2 * E * VK), nl = Math.hypot(hx, hy, 1);
      const nx = -hx / nl, ny = -hy / nl;
      v[o++] = nx * VIEW.c - ny * VIEW.s; v[o++] = nx * VIEW.s + ny * VIEW.c;
    }
    const ix = new Uint16Array(N * M * 6);
    o = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; ix[o++] = a; ix[o++] = b; ix[o++] = c; ix[o++] = b; ix[o++] = d; ix[o++] = c; }
    // Each tile's mesh in buffers of its own, uploaded once (2026.11.20.5): re-sending every tile's mesh every frame
    // (bufferData STREAM_DRAW, tens a frame) grew the page's memory about 6 MB a second; on a tester's RTX 5080 at 115
    // frames a second the Windows app's page crashed some 40 s into each battle.
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    m = { vb, ib, n: ix.length };
    S.mesh.set(k, m);
    return m;
  }
  function upload(k, t, A) {
    let e = S.tex.get(k);
    if (e && e.t === t && e.ver === t.ver && !!e.d === !!t.d) { e.used = S.frame; return e; }
    if (!e) {
      if (S.tex.size >= (GROUND_ROOMY ? Math.max(TEX_MAX, A.n * A.n) : Math.round(TEX_MAX / ((G.ground.K || 1) ** 2)))) {   // the least recently drawn let go (a phone with HD ground: a quarter as many, each four times the size; a computer keeps every tile)
        let old = null; for (const [kk, x] of S.tex) if (!old || x.used < old[1].used) old = [kk, x];
        gl.deleteTexture(old[1].g); if (old[1].d) gl.deleteTexture(old[1].d); S.tex.delete(old[0]);
      }
      e = { g: texFrom(t.g), d: t.d ? texFrom(t.d) : null, born: 0 };
      R.up.ground++; R.up.created++;
      S.tex.set(k, e);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, e.g); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.g); R.up.ground++;
      if (t.d) { if (!e.d) e.d = texFrom(t.d); else { gl.bindTexture(gl.TEXTURE_2D, e.d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.d); } }
    }
    e.t = t; e.ver = t.ver; e.used = S.frame;
    return e;
  }
  // The rain's water (look.js flowTick: rainS.flow) as two small textures, a cell a texel (R: depth / 2, G: how much runs,
  // log scale, BA: which way), the step before and the last one, mixed by how far the next step has come (uWm), so the water
  // changes smoothly between steps. R.waterOn: drawn this frame (look.js then leaves out its 2D puddles and runnels).
  let WT = null;
  function waterBind() {
    const Fw = typeof flowForGl === 'function' ? flowForGl() : null;
    R.waterOn = !!Fw;
    gl.uniform1f(loc.uWater, Fw ? 1 : 0);
    if (!Fw) return;
    const { F, S } = Fw, n = MAP;
    if (!WT || WT.n !== n || WT.F !== F) {
      if (WT) { gl.deleteTexture(WT.a); gl.deleteTexture(WT.b); }
      const mkT = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      WT = { n, F, a: mkT(), b: mkT(), ver: -1, at: 0, px: new Uint8Array(n * n * 4) };
    }
    gl.activeTexture(gl.TEXTURE5);
    if (WT.ver !== F.ver) {   // a new step: the last becomes the one before, this one goes in
      const t = WT.a; WT.a = WT.b; WT.b = t;
      const px = WT.px, W = F.W, Q = F.Q, qx = F.qx, qy = F.qy;
      for (let c = 0, o = 0; c < n * n; c++, o += 4) {
        const l = Math.hypot(qx[c], qy[c]) || 1;
        px[o] = Math.min(255, W[c] * 127.5); px[o + 1] = Math.max(0, Math.min(255, (Math.log10(Q[c] + 1e-6) + 2.6) / 1.6 * 255));   // (0.0025 a second: none; 0.1: full)
        px[o + 2] = (qx[c] / l * 0.5 + 0.5) * 255; px[o + 3] = (qy[c] / l * 0.5 + 0.5) * 255;
      }
      gl.bindTexture(gl.TEXTURE_2D, WT.b); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (WT.ver < 0) { gl.bindTexture(gl.TEXTURE_2D, WT.a); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      WT.ver = F.ver; WT.at = G.t;
    }
    gl.bindTexture(gl.TEXTURE_2D, WT.a); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, WT.b);
    gl.uniform1f(loc.uWm, Math.max(0, Math.min(1, (G.t - WT.at) / F.dt)));
    gl.uniform1f(loc.uWet, S.wet); gl.uniform1f(loc.uRain, S.L); gl.uniform1f(loc.uTime, G.t % 1000); gl.uniform1f(loc.uSnowy, 0);
  }
  // The hills' hollows and crests in the light pass (uHollow: strength, 0 off; uHollowR: how far apart, view px). ?hollow=k
  const HOLLOW = { k: +(new URLSearchParams(location.search).get('hollow') || 0),   // (off: the owner's reference picture, 2026-11-28; ?hollow=3.5 to see it)
    r: +(new URLSearchParams(location.search).get('hollowr') || 16) };
  // The photo detail (FS detail()): four 256 px layers stacked in one picture, loaded once, mipmapped and repeating;
  // strength 0 until it is in (and with ?det=0).
  const DET = R.det = { k: +(new URLSearchParams(location.search).get('det') || 0.75), grass: !/[?&]grass=0\b/.test(location.search) };
  function detBind() {
    if (!DET.t) {
      DET.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
      if (DET.k > 0 && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')   // (fetched like the baked files: not from file://, where it would taint the canvas)
        fetch('textures/ground-detail.webp').then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.img = im; }).catch(() => {});
    }
    if (DET.img && !DET.up) {
      DET.up = true; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
      try { gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, DET.img.width, DET.img.width, DET.img.height / DET.img.width, 0, gl.RGBA, gl.UNSIGNED_BYTE, DET.img); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
      catch (err) { DET.k = 0; note('detail off: ' + (err && err.message)); }
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, DET.t);
    // the owner's painted grass (detail() above): not on winter or fen maps; ?grass=0 for the painted ground's own
    if (!DET.gt) {
      DET.gt = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 64, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('grass-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.gImg = im; }).catch(() => {});
      DET.dt = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([157, 130, 63, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('dirt-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.dImg = im; }).catch(() => {});
    }
    if (DET.dImg && !DET.dUp) {
      DET.dUp = true; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.dImg); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);   // (the owner's seamless dirt, 2026-11-29)
    }
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, DET.dt);
    // the owner's rocky ground (textures/rocky-pic.webp) and the map of loose rock cells it goes on
    if (!DET.rt) {
      DET.rt = gl.createTexture(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([113, 99, 65, 255]));
      if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
        fetch(texUrl('rocky-pic')).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) DET.rImg = im; }).catch(() => {});
    }
    if (DET.rImg && !DET.rUp) {
      DET.rUp = true; gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.rImg); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, DET.rt);
    const ck = G && G.terr ? G.mapId + ':' + NCELLS + ':' + G.terr.length + ':' + (typeof tpackV8For === 'function' && tpackV8For(G.mapId)) : '';
    if (DET.ck !== ck) {
      DET.ck = ck; if (!DET.ct) DET.ct = gl.createTexture();
      const px = new Uint8Array(NCELLS * 4);
      if (G && G.terr) for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 3 && !(G.cliff && G.cliff[c])) {   // (the cell, and a skirt of rubble round it on open ground)
        const x = c % MAP, y = (c / MAP) | 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const X = x + i, Y = y + j, k = Y * MAP + X; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP || G.terr[k] >= 4) continue;
          const v = i || j ? (Math.max(Math.abs(i), Math.abs(j)) === 1 ? 170 : 0) : 255;   // (V2: a narrower rubble skirt: less brown) if (v > px[k * 4]) { px[k * 4] = v; px[k * 4 + 3] = 255; }
        }
      }
      gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, DET.ct);
      if (G && G.terr && typeof tpackV8For === 'function' && tpackV8For(G.mapId)) {   // (V8: green, the cells a track runs through and their
        // neighbours (fading); blue, the ramps: sloping cells that are not crags. Unused channels, so no new texture)
        for (const line of G.road || []) for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6) || 1;
          for (let k = 0; k <= n; k++) {
            const x = (a.x + (b.x - a.x) * k / n) / CELL, y = (a.y + (b.y - a.y) * k / n) / CELL;
            for (let j = -2; j <= 2; j++) for (let i2 = -2; i2 <= 2; i2++) {
              const X = Math.floor(x) + i2, Y = Math.floor(y) + j; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP) continue;
              const d = Math.hypot(X + 0.5 - x, Y + 0.5 - y), v = Math.round(255 * Math.max(0, Math.min(1, (1.9 - d) / 1.1)));
              const q = (Y * MAP + X) * 4; if (v > px[q + 1]) { px[q + 1] = v; px[q + 3] = 255; }
            }
          }
        }
        if (typeof tpackV8P3 === 'function' && tpackV8P3(G.mapId) && G.cliff) {   // (Phase 3, alpha: 2-5 cells from a crag, not next to it)
          const dmin = new Uint8Array(NCELLS).fill(9);
          for (let c = 0; c < NCELLS; c++) if (G.cliff[c]) { const x = c % MAP, y = (c / MAP) | 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= MAP || Y >= MAP) continue; const k = Y * MAP + X, d = Math.max(Math.abs(i), Math.abs(j)); if (d < dmin[k]) dmin[k] = d; } }
          for (let c = 0; c < NCELLS; c++) px[c * 4 + 3] = G.terr[c] < 4 && !G.cliff[c] ? (dmin[c] === 2 ? 200 : dmin[c] >= 3 && dmin[c] <= 5 ? 255 : 0) : 0;
        }
        if (G.hgt) for (let y = 1; y < MAP - 1; y++) for (let x = 1; x < MAP - 1; x++) {
          const c = y * MAP + x; if (G.terr[c] >= 4 || G.cliff && (G.cliff[c] || G.cliff[c + 1] || G.cliff[c - 1] || G.cliff[c + MAP] || G.cliff[c - MAP])) continue;   // (not by a crag: the jump is not a ramp)
          const sl = Math.max(Math.abs(G.hgt[c + 1] - G.hgt[c - 1]), Math.abs(G.hgt[c + MAP] - G.hgt[c - MAP]));
          const v = Math.round(255 * Math.max(0, Math.min(1, (sl - 1.5) / 4))); if (v) { px[c * 4 + 2] = v; px[c * 4 + 3] = 255; }
        }
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, DET.ct);
    // more of the owner's ground textures (2026-11-29): dry grass, grass with stones, sand, water; each seamless, repeating
    if (!DET.more) {
      DET.more = [['drygrass-pic', 12, [150, 140, 60]], ['grassrock-pic', 13, [110, 110, 50]], ['sand-pic', 14, [180, 130, 70]], ['water-pic', 15, [20, 50, 80]]].map(([f, u, c0]) => {
        const e = { u, t: gl.createTexture(), img: null, up: false };
        gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, e.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...c0, 255]));
        if (DET.grass && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function')
          fetch(texUrl(f)).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).then((im) => { if (im) e.img = im; }).catch(() => {});
        return e;
      });
    }
    for (const e of DET.more) {
      gl.activeTexture(gl.TEXTURE0 + e.u); gl.bindTexture(gl.TEXTURE_2D, e.t);
      if (e.img && !e.up) {
        e.up = true;
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, e.img); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      }
    }
    gl.uniform1f(loc.uTimeG, G ? G.t % 10000 : 0);
    if (DET.gImg && !DET.gUp) {
      DET.gUp = true; gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, DET.gImg); gl.generateMipmap(gl.TEXTURE_2D); }
      catch (err) { DET.grass = false; note('grass off: ' + (err && err.message)); }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
    const themed = typeof G !== 'undefined' && G && typeof mapTheme === 'function' && (mapTheme(G.mapId) === 'snow' || mapTheme(G.mapId) === 'marsh');
    gl.uniform1f(loc.uGrassK, DET.gUp && DET.grass && !themed ? 1 : 0);
    {   // (V8 Phase 1, Copper Bluffs: the grass and earth textures filtered anisotropically: the ground is seen squashed 2:1 and
      // turned, so a plain mipmap blurs it across)
      const v8 = typeof G !== 'undefined' && G && typeof tpackV8For === 'function' && tpackV8For(G.mapId);
      gl.uniform1f(loc.uV8, v8 ? 1 : 0);
      const AN = DET.anExt === undefined ? (DET.anExt = gl.getExtension('EXT_texture_filter_anisotropic')) : DET.anExt;
      const anQ = /[?&]aniso=(\d+)/.exec(location.search), want = v8 && AN ? Math.max(1, Math.min(anQ ? +anQ[1] : 8, gl.getParameter(AN.MAX_TEXTURE_MAX_ANISOTROPY_EXT))) : 1;   // (?aniso=N to try another level; 1 for none)
      const ver = want + ':' + (DET.more ? DET.more.filter((e) => e.up).length : 0) + ':' + !!DET.gUp + ':' + !!DET.dUp;
      if (AN && DET.anVer !== ver) {
        DET.anVer = ver;
        for (const [u, t] of [[8, DET.gt], [9, DET.dt], ...(DET.more || []).filter((e) => e.u !== 15).map((e) => [e.u, e.t])]) if (t) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameterf(gl.TEXTURE_2D, AN.TEXTURE_MAX_ANISOTROPY_EXT, want); }
        gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, DET.gt);
      }
    }
    gl.uniform1f(loc.uV11, typeof G !== 'undefined' && G && typeof tpackV11P3 === 'function' && tpackV11P3(G.mapId) ? 1 : 0);   // (V11 Phase 3: the grass's grade)
    gl.uniform1f(loc.uV7, typeof G !== 'undefined' && G && typeof tpackV7For === 'function' && tpackV7For(G.mapId) ? 1 : 0);   // (V7: low growth kept through the grass texture)
    gl.uniform1f(loc.uV6, typeof G !== 'undefined' && G && typeof tpackV6For === 'function' && tpackV6For(G.mapId) ? (DET.w6 ? 3 : tpackV6P2(G.mapId) ? 2 : 1) : 0);   // (3: the supplied water tile, already the target's slate: not graded again)   // (V6: slate water; 2: Phase 2)
    {   // (V6 Phase 2: the supplied water tile, on a map with the V6 package, in the water texture's own slot (15); the usual one back elsewhere)
      const want = typeof G !== 'undefined' && G && typeof tpackV6ArtFor === 'function' && tpackV6ArtFor(G.mapId) && tpackV6Has('water'), we = DET.more && DET.more[3];
      if (we && !!want !== !!DET.w6) {
        gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, we.t);
        try {
          if (want) { const W6 = TPACK_V6.water; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, W6.w, W6.h, 0, gl.RGB, gl.UNSIGNED_BYTE, tpackDec(W6.b64)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
          else if (we.img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, we.img);
          gl.generateMipmap(gl.TEXTURE_2D);
        } catch (_) {}
        DET.w6 = !!want;
      }
    }
    {   // (V8 Phase 2: the supplied ground tiles on Copper Bluffs, in slots that are there already: the grass in the grass slot (8),
      // the worn grass in the dry-grass slot (12), the track earth in the stony-grass slot (13). The dirt slot (9) is left as it
      // is, as every bare earth on the map (the shores too) is drawn with it. Fetched only for the map; the usual ones put back
      // elsewhere. uV8 2 once they are in.)
      const want = typeof G !== 'undefined' && G && typeof tpackV8P2 === 'function' && tpackV8P2(G.mapId);
      if (want && !DET.v8img && !DET.v8load && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function') {
        DET.v8load = true;
        Promise.all(['grass', 'worn', 'road'].map((f) => fetch('textures/v8/' + f + '.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error(f)))).then((b) => createImageBitmap(b))))
          .then((ims) => { DET.v8img = ims; }).catch(() => {});
      }
      const on = !!(want && DET.v8img), olds = [DET.gImg, DET.more && DET.more[0].img, DET.more && DET.more[1].img];
      if (on !== !!DET.v8on && DET.gUp && DET.more && (on || olds.every(Boolean))) {
        const T = [[8, DET.gt], [12, DET.more[0].t], [13, DET.more[1].t]];
        T.forEach(([u, t], i) => {
          gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
          try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, on ? DET.v8img[i] : olds[i]); gl.generateMipmap(gl.TEXTURE_2D); } catch (_) {}
        });
        DET.v8on = on;
      }
      if (DET.v8on) gl.uniform1f(loc.uV8, typeof tpackV8P3 === 'function' && tpackV8P3(G.mapId) ? 3 : 2);   // (3: Phase 3's finish)
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.uniform1f(loc.uDetK, DET.up ? DET.k : 0); gl.uniform1f(loc.uDetSnow, typeof snowy === 'function' && snowy() ? 1 : 0);
  }
  // Draws the ground of world box (sx, sy, sw, sh) into the 2D view canvas v (VW x VH, top left (vx, vy) on the view
  // plane). False when WebGL cannot: the caller draws it the 2D way.
  R.ground = (v, vx, vy, VW, VH, sx, sy, sw, sh) => {
    R.lit = false; R.waterOn = false;   // (set again by listEnd when this frame's light pass ran; by waterBind when the water is drawn)
    if (typeof FRAME_RS !== 'undefined') FRAME_RS = 1;   // (the 2D way, unless WebGL draws this frame)
    if (typeof FRAME_LVL_RS !== 'undefined') FRAME_LVL_RS = 0;
    if (failed || R.paused || !G || !G.ground || !G.ground.gl) return false;   // (paused: tools draw a frame the 2D way to compare)
    R.v11 = v11Want() && R.screenK > 0;
    RS = R.v11 ? Math.max(0.25, Math.min(R.v11cap || 8, R.screenK)) : (typeof HD !== 'undefined' && HD.on ? HD.FK || HD.K : 1); R.rs = RS;   // (V11 maps: the screen's own scale; others: the RA2 build's frame, HD.FK, and its adaptive pick below)
    try {
      if (!gl && !init()) return false;
      try { gpuBegin(); } catch (_) { tq = false; }
      state(); S.frame++; R.frames++;
      if (rsG !== G) { rsG = G; RS = R.rs = RS0; R.rsDown = null; R.rsK = 1; fSlow = 0; R.rqReset(); }   // (a new battle starts at the frame HD asked for)
      // Pictures with a texture of their own (spriteTex) let it go once not drawn for TEX_IDLE ms. The game drops and
      // makes again tree blocks, crags and the like to save memory; their textures were kept for ever (a phone's 3 v 3
      // battle ran out of memory after some 17 minutes, 2026-11-21). One drawn again later is simply uploaded again.
      const tNow = performance.now();
      if (R.frames % 60 === 0) for (const [img, e] of texOf) if (tNow - e.used > TEX_IDLE) { gl.deleteTexture(e.t); texOf.delete(img); R.ownEvicted = (R.ownEvicted || 0) + 1; }
      if (atlWipe && atl && atl.length) { atlWipe = false; let a = 0; for (let i = 1; i < atl.length; i++) if (atl[i].born < atl[a].born) a = i; emptyAtlas(atl[a]); }
      const A = G.ground.gl;
      try { resTick(A); } catch (err) { resOff(S.res, 'tick: ' + (err && err.message)); }
      const R6 = S.res && S.res.state === 'ready' ? S.res : null;
      if (!R.v11) frsPick();   // (the RA2 build's adaptive frame; a V11 map's frame is already the screen's size)
      R.rsFull = RS;   // (the frame's scale before any step-down: V13 recovery's lvl)
      if (R.rsDown && RS > 1) R.rs = RS = R.rq.steps ? Math.min(RS, Math.max(1, RS * R.rsK)) : 1;   // (main: stepped down for this battle; V12 Phase 2: over the adaptive and V11 frames too; V13 cand steps: in stages)
      FW = VW; FH = VH;   // (the frame's size: the view's)
      sceneFb(fpx(VW), fpx(VH));   // (stage 4: into the scene's framebuffer, colour and normals; the light pass draws it into the canvas)
      if (typeof FRAME_RS !== 'undefined') FRAME_RS = RS;
      if (typeof FRAME_LVL_RS !== 'undefined') FRAME_LVL_RS = R.rq.lvl ? R.rsFull : RS;   // (rhveh's vehicle level)
      gl.viewport(0, 0, fpx(VW), fpx(VH)); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(P);
      if (RS > 1 || R.v11) { const ls = linSampler(); gl.bindSampler(0, ls); gl.bindSampler(1, ls); }   // (HD: the ground's tiles sampled smoothly, not in blocks; unbound after R.ground; V11: at any scale)
      gl.uniform2f(loc.uCam, vx, vy); gl.uniform2f(loc.uSize, VW, VH); gl.uniform1f(loc.uTile, A.T); gl.uniform1f(loc.uWorld, WORLD);
      waterBind(); detBind();
      // The stand-in (a pixel a cell) for tiles not painted yet; the look's soft patches.
      const low = A.low();
      if (S.lowSrc !== low) { if (S.low) gl.deleteTexture(S.low); S.low = texFrom(low); S.lowSrc = low; gl.bindTexture(gl.TEXTURE_2D, S.low); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, S.low);
      const pk = typeof LOOK !== 'undefined' && LOOK.ground && typeof patchPic !== 'undefined' && patchPic && typeof lookPatchTile !== 'function' ? 1 : 0;   // (look.js lookPatchTile: the patches are painted into the tiles now)
      if (pk && !S.patch) S.patch = texFrom(patchPic, true);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, pk ? S.patch : R.none);
      gl.uniform1f(loc.uPatchK, pk); gl.uniform1f(loc.uPatchS, pk ? patchPic.width * 12 : 1);
      // The preview as the stand-in (art.js makeGround: a quarter size, filled in as the workers paint it or from the
      // baked file): uploaded again when more of it is done, at most twice a second (it is a few MB), and once complete.
      const pv = A.preview && A.preview(), pvN = pv ? A.pvN() : 0, now = performance.now();
      gl.activeTexture(gl.TEXTURE4);   // (texFrom binds to the active unit: not the ones bound above)
      if (pv && pvN !== S.pvN && (pvN === A.n * A.n || now - S.pvAt > 500 || !S.pv)) {
        if (!S.pv || S.pvSrc !== pv) {
          if (S.pv) gl.deleteTexture(S.pv);
          S.pv = texFrom(pv); S.pvSrc = pv;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          S.pvShown = new Uint8Array(A.n * A.n);
        } else { gl.bindTexture(gl.TEXTURE_2D, S.pv); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pv); }
        for (let k = 0; k < A.n * A.n; k++) if (A.pvHas(k)) S.pvShown[k] = 1;   // (the preview's tiles in this upload)
        S.pvN = pvN; S.pvAt = now;
      }
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, S.pv || R.none);
      gl.uniform1f(loc.uPvS, pv ? pv.width * A.PV : 1);
      gl.enableVertexAttribArray(loc.aP); gl.enableVertexAttribArray(loc.aD); gl.enableVertexAttribArray(loc.aW); gl.enableVertexAttribArray(loc.aN);
      gl.uniform1f(loc.uRes, R6 ? 1 : 0);
      if (R6) {   // (stage 6: every tile from the compressed sheets, with its overlay of marks)
        gl.uniform1f(loc.uLowOnly, 0); gl.uniform1f(loc.uFade, 1); gl.uniform1f(loc.uPvOn, 0);
        for (const k of A.tilesIn(sx, sy, sw, sh)) {
          const m = meshOf(k, A), [x0, y0] = A.at(k), i = Math.floor(y0 / R6.SH) * R6.per + Math.floor(x0 / R6.SH), d = R6.dims[i], ov = R6.over.get(k);
          gl.uniform2f(loc.uT0, x0, y0); gl.uniform2f(loc.uS0, d[0], d[1]); gl.uniform2f(loc.uSS, d[2], d[3]);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ov ? ov.t : R.none);
          gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
          gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(loc.aD, 1, gl.FLOAT, false, 28, 8); gl.vertexAttribPointer(loc.aW, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(loc.aN, 2, gl.FLOAT, false, 28, 20);
          gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
        }
        return true;
      }
      let up = 0;
      R.gPop = 0;   // (tiles on screen this frame still a stand-in or fading in: tests)
      for (const k of A.tilesIn(sx, sy, sw, sh)) {
        const t = A.tile(k), m = meshOf(k, A), [x0, y0] = A.at(k);
        let e = null;
        if (t && (up < 6 || S.tex.has(k))) {   // (a few new uploads a frame)
          const had = S.tex.get(k); e = upload(k, t, A);
          if (!had || had.ver !== t.ver) up++;
          if (!had && S.frame > 2) e.born = now;   // (new on screen: fades in over the stand-in; not the first frames, behind the card)
        }
        // How far in: from this upload, or from art.js finishing the tile where a stand-in was on screen.
        let fade = 1;
        if (e) {
          const a = e.born ? (now - e.born) / A.fade : 1, b = t.born ? (now - t.born) / A.fade : 1;
          fade = Math.max(0, Math.min(1, a, b));
          if (a >= 1) e.born = 0;
        }
        if (!e || fade < 1) R.gPop++;
        gl.uniform2f(loc.uT0, x0, y0); gl.uniform1f(loc.uLowOnly, e ? 0 : 1); gl.uniform1f(loc.uFade, fade);
        gl.uniform1f(loc.uPvOn, S.pv && S.pvShown && S.pvShown[k] ? 1 : 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e ? e.g : R.none);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e && e.d ? e.d : R.none);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
        gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(loc.aD, 1, gl.FLOAT, false, 28, 8); gl.vertexAttribPointer(loc.aW, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(loc.aN, 2, gl.FLOAT, false, 28, 20);
        gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      }
      // Tiles painted just off screen are uploaded ahead (with what is left of this frame's few), so scrolling finds them
      // on the GPU instead of fading them in at the edge.
      if (up < 6) {
        const T = A.T;
        for (const k of A.tilesIn(sx - T, sy - T, sw + 2 * T, sh + 2 * T)) {
          if (up >= 6) break;
          const t = A.tile(k);
          if (t && !S.tex.has(k)) { upload(k, t, A); up++; }
        }
      }
      // A computer (GROUND_ROOMY) keeps every tile on the GPU: the painted ones not uploaded yet go up in the background, two a
      // frame, so a radar jump finds the whole ground there (owner, HD ground on Frostlight: "ground detail popping in").
      if (GROUND_ROOMY && S.tex.size < A.n * A.n) {
        const N = A.n * A.n;
        for (let i = 0, put = 0; i < N && put < 2; i++) {
          const k = S.fill = ((S.fill || 0) + 1) % N, t = A.tile(k);
          if (t && !S.tex.has(k)) { upload(k, t, A); put++; }
        }
      }
      return true;   // (kept in the GL canvas: listBegin records what is drawn over it, listEnd puts the frame into v once)
    } catch (err) { failed = true; lose('ground: ' + (err && err.message)); console.warn('WebGL ground off:', err); note('ground off: ' + (err && err.message)); return false; }
  };
  if (RS0 > 1) {   // (HD: the ground's smooth sampler let go, so the pictures drawn next on those units keep their own)
    const ground0 = R.ground;
    R.ground = (...a) => { const r = ground0(...a); if (gl && R.linS) { try { gl.bindSampler(0, null); gl.bindSampler(1, null); } catch (_) {} } return r; };
  }
  // ---- Stage 6: the whole ground on the GPU, compressed (phones; owner, 2026-11-21: "I don't want any loading in while
  // jumping") ---------------------------------------------------------------------------------------------------------
  // A battle on a baked map loads every ground sheet while the Loading card is up, compresses it to ETC2 (etcEncode, in
  // workers: about a quarter of the memory, read directly by the GPU) and keeps it for the whole battle, so no ground ever
  // loads in. art.js's tiles, sheets and preview are then let go (G.ground.release). The marks of battle (scorches,
  // craters, wrecks, bodies) are drawn into overlays, one RGBA texture per 256 px tile that has some, over the
  // compressed ground; once a tile has had no new mark for RES_FOLD_IDLE ms (or more than RES_OVER_MAX are open) its overlay is folded into the compressed
  // ground (drawn together, read back, compressed again, put in place) and let go, so the marks' memory does not grow
  // with the battle. Phones only (not GROUND_ROOMY); ?gl=resident on any device, ?gl=noresident off. Anything failing
  // turns it off for the battle and the ground is drawn as before. The compressed sheets are baked (tools/bake-etc.js,
  // grounds/<map>/<i>.etc, manifest `etc`), so a phone only loads them; without a current bake it compresses them itself
  // and keeps them in the browser's cache (RES_CACHE), so a later battle on the same map loads them at once.
  // Computers (GROUND_ROOMY) keep the sheets as they are (RGBA: Frostlight's whole ground ~110 MB of graphics memory, nothing
  // to compress, folds drawn straight into the sheet): their 140-tile limit (TEX_MAX) was thrashing fully zoomed out on a
  // 2560 px screen (~170 tiles in view: owner, 2026-11-21, "22 fps and tons of pop in" on an RTX 5080).
  const RES = !/[?&]gl=noresident\b/.test(q);
  const RES_RGBA = (typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY) || /[?&]gl=rgba\b/.test(q);
  const RES_FOLD_IDLE = 2000, RES_OVER_MAX = 32, RES_FOLDS = 2, RES_CACHE = 'rh-etc-1';
  let etcExt, resPool = null, PM = null, PF = null, locM = null, locF = null, resQuad = null;
  // ETC1-style blocks (valid ETC2 RGB8): rgba pixels (w x h, multiples of 4) to 8-byte blocks, row by row. For each
  // block both splits (left|right, top/bottom), the halves' average colours as bases (differential when they are close,
  // else individual), and for each half the best of the modifier tables near its spread. About 37 dB on the ground.
  function etcEncode(px, w, h) {
    const TB = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
    const out = new Uint8Array((w >> 2) * (h >> 2) * 8);
    const R = new Int32Array(16), Gc = new Int32Array(16), B = new Int32Array(16);
    // best table and indices for pixels idx (8 of them) around base colour (r, g, b): [err, table, indices(8)]
    const MODS = new Int32Array(32); for (let t = 0; t < 8; t++) { MODS[t * 4] = TB[t][0]; MODS[t * 4 + 1] = TB[t][1]; MODS[t * 4 + 2] = -TB[t][0]; MODS[t * 4 + 3] = -TB[t][1]; }
    const sub = (idx, r, g, b, res) => {
      let best = 1e18, bt = 0;
      const tmp = res.tmp;
      // Only the tables near the spread of the pixels round the base (the large step closest to the furthest pixel).
      let sp = 0; for (let q = 0; q < 8; q++) { const p = idx[q], l = Math.abs((R[p] - r) * 2 + (Gc[p] - g) * 4 + (B[p] - b)) / 7; if (l > sp) sp = l; }
      let tc = 0; while (tc < 7 && TB[tc][1] < sp) tc++;
      const t0 = tc > 0 ? tc - 1 : 0, t1 = tc < 7 ? tc + 1 : 7;
      for (let t = t0; t <= t1; t++) {
        let err = 0;
        for (let q = 0; q < 8; q++) {
          const p = idx[q], pr = R[p], pg = Gc[p], pb = B[p]; let be = 1e9, bi = 0;
          for (let i = 0; i < 4; i++) {
            const d = MODS[t * 4 + i];
            let vr = r + d, vg = g + d, vb = b + d;
            vr = vr < 0 ? 0 : vr > 255 ? 255 : vr; vg = vg < 0 ? 0 : vg > 255 ? 255 : vg; vb = vb < 0 ? 0 : vb > 255 ? 255 : vb;
            const dr = vr - pr, dg = vg - pg, db = vb - pb, e = dr * dr * 2 + dg * dg * 4 + db * db;
            if (e < be) { be = e; bi = i; }
          }
          err += be; tmp[q] = bi; if (err >= best) break;
        }
        if (err < best) { best = err; bt = t; res.idx.set(tmp); }
      }
      res.err = best; res.t = bt; return best;
    };
    const SUBS = [[new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]), new Uint8Array([8, 9, 10, 11, 12, 13, 14, 15])], [new Uint8Array([0, 1, 4, 5, 8, 9, 12, 13]), new Uint8Array([2, 3, 6, 7, 10, 11, 14, 15])]];   // p = x*4 + y: flip 0 left|right, flip 1 top/bottom
    const ra = { idx: new Uint8Array(8), tmp: new Uint8Array(8), err: 0, t: 0 }, rb = { idx: new Uint8Array(8), tmp: new Uint8Array(8), err: 0, t: 0 };
    const bytes = new Uint8Array(8), A0 = new Float64Array(3), A1 = new Float64Array(3), Q0 = new Int32Array(3), Q1 = new Int32Array(3), C0 = new Int32Array(3), C1 = new Int32Array(3);
    const avg = (idx, A) => { let r = 0, g = 0, b = 0; for (let q = 0; q < 8; q++) { const p = idx[q]; r += R[p]; g += Gc[p]; b += B[p]; } A[0] = r / 8; A[1] = g / 8; A[2] = b / 8; };
    let o = 0;
    for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const i = ((by + y) * w + bx + x) * 4, p = x * 4 + y; R[p] = px[i]; Gc[p] = px[i + 1]; B[p] = px[i + 2]; }
      let bestErr = 1e18;
      for (let flip = 0; flip < 2; flip++) {
        const s0 = SUBS[flip][0], s1 = SUBS[flip][1];
        avg(s0, A0); avg(s1, A1);
        let ok = true;
        for (let i = 0; i < 3; i++) { Q0[i] = Math.round(A0[i] * 31 / 255); Q1[i] = Math.round(A1[i] * 31 / 255); const d = Q1[i] - Q0[i]; if (d < -4 || d > 3) ok = false; }
        const diff = ok ? 1 : 0;
        if (diff) for (let i = 0; i < 3; i++) { C0[i] = (Q0[i] << 3) | (Q0[i] >> 2); C1[i] = (Q1[i] << 3) | (Q1[i] >> 2); }
        else for (let i = 0; i < 3; i++) { Q0[i] = Math.round(A0[i] * 15 / 255); Q1[i] = Math.round(A1[i] * 15 / 255); C0[i] = Q0[i] * 17; C1[i] = Q1[i] * 17; }
        const err = sub(s0, C0[0], C0[1], C0[2], ra) + (bestErr < 1e18 ? 0 : 0) + sub(s1, C1[0], C1[1], C1[2], rb);
        if (err < bestErr) {
          bestErr = err;
          for (let i = 0; i < 3; i++) bytes[i] = diff ? (Q0[i] << 3) | ((Q1[i] - Q0[i]) & 7) : (Q0[i] << 4) | Q1[i];
          bytes[3] = (ra.t << 5) | (rb.t << 2) | (diff << 1) | flip;
          let msb = 0, lsb = 0;
          for (let q = 0; q < 8; q++) { let p = s0[q], v = ra.idx[q]; if (v & 2) msb |= 1 << p; if (v & 1) lsb |= 1 << p; p = s1[q]; v = rb.idx[q]; if (v & 2) msb |= 1 << p; if (v & 1) lsb |= 1 << p; }
          bytes[4] = msb >> 8; bytes[5] = msb & 255; bytes[6] = lsb >> 8; bytes[7] = lsb & 255;
        }
      }
      out.set(bytes, o); o += 8;
    }
    return out;
  }
  function resWorkers() {
    if (resPool) return resPool;
    const src = etcEncode.toString() + '\nonmessage = (e) => { const d = etcEncode(new Uint8Array(e.data.px), e.data.w, e.data.h); postMessage({ id: e.data.id, d }, [d.buffer]); };';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    resPool = { ws: [], jobs: new Map(), id: 0, next: 0 };
    for (let i = 0; i < n; i++) {
      const w = new Worker(url);
      w.onmessage = (e) => { const j = resPool.jobs.get(e.data.id); resPool.jobs.delete(e.data.id); if (j) j[0](e.data.d); };
      w.onerror = (e) => { for (const j of resPool.jobs.values()) j[1](new Error('etc worker: ' + (e.message || 'failed'))); resPool.jobs.clear(); };
      resPool.ws.push(w);
    }
    return resPool;
  }
  const etcAsync = (px, w, h) => new Promise((ok, no) => { const P = resWorkers(), id = ++P.id; P.jobs.set(id, [ok, no]); P.ws[P.next++ % P.ws.length].postMessage({ id, px: px.buffer, w, h }, [px.buffer]); });
  function resFree(R6) {
    if (!R6 || !gl) return;
    for (const t of R6.sheets || []) if (t) gl.deleteTexture(t);
    for (const ov of (R6.over || new Map()).values()) { gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); }
    if (R6.mtex) gl.deleteTexture(R6.mtex);
    if (R6.ftex) { gl.deleteTexture(R6.ftex); gl.deleteFramebuffer(R6.ffb); }
    R6.sheets = []; R6.over = new Map(); R6.mtex = null; R6.ftex = null;
  }
  function resOff(R6, why) {
    if (R6.state === 'off') return;
    R6.state = 'off'; resFree(R6);
    if (R6.g && R6.g.ground) R6.g.ground.resident = false;
    note('resident off: ' + why);
  }
  function resStart() {
    const src = G.ground.src;
    S.res = { state: 'off' };
    if (!RES || !src || typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') return;
    if (etcExt === undefined) etcExt = gl.getExtension('WEBGL_compressed_texture_etc') || null;
    const rgba = RES_RGBA, k = src.k || 1;
    if (!etcExt && !rgba) return;
    if (k > 1 && rgba) return;   // (V13 Phase 2 pilot: a computer keeps HD baked ground in tiles; RGBA at 2x would be four times the sheets)
    const per = src.per, SH = src.SH, total = per * per, g = G, id = validMap(G.mapId);
    const R6 = S.res = { state: 'building', rgba, g, per, SH, total, k, done: 0, sheets: new Array(total), dims: new Array(total), over: new Map(), markAt: 0, redo: [], folding: 0, lastFold: 0, t0: performance.now() };
    const key = (i) => new URL('etc/' + (k > 1 ? 'hd' + k + '/' : '') + id + '/' + i + '.etc' + src.q, location.href).href;
    let cache = null;
    const one = async (i) => {
      // (k: the sheet's pixels per world pixel, the HD pilot's 2; w, h its world size, w4, h4 its pixels to whole blocks)
      const sx = (i % per) * SH, sy = Math.floor(i / per) * SH, ww = Math.min(SH, WORLD - sx), hh = Math.min(SH, WORLD - sy), w = ww * k, h = hh * k, w4 = (w + 3) & ~3, h4 = (h + 3) & ~3;
      let data = null;
      // Baked (tools/bake-etc.js): the sheet already compressed, so the phone need not do it (20-30 s on every core on the
      // large maps: the owner's iPhone got hot and was killed, 2026-11-29). Else this phone's cache, else compressed here.
      if (src.etc && !rgba) try { const r = await fetch(src.dir + i + '.etc' + src.q); if (r.ok) data = new Uint8Array(await r.arrayBuffer()); } catch (_) {}
      if (!data && cache && !rgba) try { const r = await cache.match(key(i)); if (r) data = new Uint8Array(await r.arrayBuffer()); } catch (_) {}
      if (!data || data.length !== (w4 >> 2) * (h4 >> 2) * 8) {
        const r = await fetch(src.dir + i + '.webp' + src.q);
        if (!r.ok) throw new Error('sheet ' + i + ' ' + r.status);
        const bmp = await createImageBitmap(await r.blob());
        if (R6.state !== 'building') return;
        const c = mkCanvas(w4, h4), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
        if (w4 > w) x.drawImage(c, w - 1, 0, 1, h, w, 0, w4 - w, h);   // (the edge carried on to whole blocks)
        if (h4 > h) x.drawImage(c, 0, h - 1, w4, 1, 0, h, w4, h4 - h);
        if (!src.dressed && typeof lookDressRegion === 'function' && LOOK.dress && G === g) { x.save(); x.scale(k, k); lookDressRegion(x, sx, sy, ww, hh); x.restore(); }
        if (rgba) {   // (computers: the sheet as it is)
          if (R6.state !== 'building' || failed || !gl) return;
          const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w4, h4);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); c.width = c.height = 0;
          R6.sheets[i] = t; R6.dims[i] = [sx, sy, w4 / k, h4 / k]; R6.done++; R6.bytes = (R6.bytes || 0) + w4 * h4 * 4;
          return;
        }
        const px = x.getImageData(0, 0, w4, h4).data; c.width = c.height = 0;
        data = await etcAsync(new Uint8Array(px.buffer), w4, h4);
        if (cache) try { await cache.put(key(i), new Response(data.slice())); } catch (_) {}
      }
      if (R6.state !== 'building' || failed || !gl) return;
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.compressedTexImage2D(gl.TEXTURE_2D, 0, etcExt.COMPRESSED_RGB8_ETC2, w4, h4, 0, data);
      R6.sheets[i] = t; R6.dims[i] = [sx, sy, w4 / k, h4 / k]; R6.done++; R6.bytes = (R6.bytes || 0) + data.length;   // (dims in world px: the shader's uS0, uSS)
    };
    (async () => {
      if (!rgba && !src.etc) resWorkers();   // (baked: workers only if a mark is folded in later, etcAsync)
      try { if (src.dressed && typeof caches !== 'undefined') cache = await caches.open(RES_CACHE); } catch (_) { cache = null; }
      let next = 0;
      const lane = async () => { while (next < total && R6.state === 'building') await one(next++); };
      await Promise.all(Array.from({ length: rgba ? 4 : src.etc ? 2 : resPool.ws.length + 1 }, lane));   // (baked: 2 at a time, to leave the battle's connection room)
      if (R6.state === 'building') { R6.state = 'marks'; R6.ms = Math.round(performance.now() - R6.t0); note('resident ' + R6.ms + ' ms'); }
    })().catch((e) => resOff(R6, (e && e.message) || String(e)));
  }
  // The small programs: a picture laid into an overlay (premultiplied: the overlay is too), and a tile's compressed
  // ground with its overlay drawn together (to fold it in).
  function resPrograms() {
    if (PM) return;
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const link = (vs, fs, u) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aQ'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const l = {}; for (const n of u) l[n] = gl.getUniformLocation(p, n); return [p, l]; };
    [PM, locM] = link(`#version 300 es
in vec2 aQ; uniform vec4 uR; uniform vec2 uUV; uniform float uT; out vec2 vUV;
void main() { gl_Position = vec4((uR.xy + aQ * uR.zw) / uT * 2.0 - 1.0, 0.0, 1.0); vUV = aQ * uUV; }`, `#version 300 es
precision mediump float; in vec2 vUV; uniform sampler2D uM; out vec4 o; void main() { o = texture(uM, vUV); }`, ['uR', 'uUV', 'uT', 'uM']);
    [PF, locF] = link(`#version 300 es
in vec2 aQ; void main() { gl_Position = vec4(aQ * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision mediump float; uniform sampler2D uB, uO; uniform ivec2 uOff; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 b = texelFetch(uB, p + uOff, 0), v = texelFetch(uO, p, 0); o = vec4(b.rgb * (1.0 - v.a) + v.rgb, 1.0); }`, ['uB', 'uO', 'uOff']);
    resQuad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  }
  function resOverlay(R6, k, T) {
    let ov = R6.over.get(k);
    if (ov) return ov;
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, T, T); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    ov = { t, f, last: 0, marks: [] }; R6.over.set(k, ov);
    return ov;
  }
  // Mark i drawn into the overlays of the tiles it reaches (only tile `only`, when one is given: after a fold).
  function resMark(R6, A, i, only) {
    const m = G.marks[i];
    if (!m) return;
    const T = A.T, k = R6.k || 1, TK = T * k, bx = Math.floor(m[3]), by = Math.floor(m[4]), w = Math.ceil(m[5]) - bx + 1, h = Math.ceil(m[6]) - by + 1;   // (overlays at the sheets' k: marks as sharp as on live HD ground)
    const tx0 = Math.max(0, Math.floor(bx / T)), ty0 = Math.max(0, Math.floor(by / T)), tx1 = Math.min(A.n - 1, Math.floor((bx + w - 1) / T)), ty1 = Math.min(A.n - 1, Math.floor((by + h - 1) / T));
    if (tx1 < tx0 || ty1 < ty0) return;
    const c = G.ground.markCanvas(m);
    if (!R6.mtex) { R6.mtex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const now = performance.now();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const kk = ty * A.n + tx;
      if (only !== undefined && kk !== only) continue;
      const ov = resOverlay(R6, kk, TK);
      gl.useProgram(PM); gl.bindFramebuffer(gl.FRAMEBUFFER, ov.f); gl.viewport(0, 0, TK, TK);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.mtex); gl.uniform1i(locM.uM, 0);
      gl.uniform4f(locM.uR, (bx - tx * T) * k, (by - ty * T) * k, w * k, h * k); gl.uniform2f(locM.uUV, w * k / c.width, h * k / c.height); gl.uniform1f(locM.uT, TK);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ov.last = now; ov.marks.push(i);
    }
  }
  // Tile k's overlay folded into the compressed ground: drawn together, read back, compressed (a worker), put in place.
  function resFold(R6, A, k, ov) {
    const T = A.T, K6 = R6.k || 1, [x0, y0] = A.at(k), i = Math.floor(y0 / R6.SH) * R6.per + Math.floor(x0 / R6.SH), d = R6.dims[i];
    const w4 = (Math.min(T, WORLD - x0) * K6 + 3) & ~3, h4 = (Math.min(T, WORLD - y0) * K6 + 3) & ~3, ox = (x0 - d[0]) * K6, oy = (y0 - d[1]) * K6;   // (in the sheet's pixels)
    if (!R6.ftex) {
      R6.ftex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.ftex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T * K6, T * K6);
      R6.ffb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, R6.ffb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R6.ftex, 0);
    }
    gl.useProgram(PF); gl.bindFramebuffer(gl.FRAMEBUFFER, R6.ffb); gl.viewport(0, 0, w4, h4); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]); gl.uniform1i(locF.uB, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ov.t); gl.uniform1i(locF.uO, 1);
    gl.uniform2i(locF.uOff, ox, oy);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (R6.rgba) {   // (computers: copied straight into the sheet, at once)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, ox, oy, 0, 0, w4, h4);
      gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); R6.over.delete(k); R6.folds = (R6.folds || 0) + 1;
      return;
    }
    const px = new Uint8Array(w4 * h4 * 4); gl.readPixels(0, 0, w4, h4, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const snap = ov.marks.length;
    R6.folding++; ov.folding = true;
    etcAsync(px, w4, h4).then((data) => {
      R6.folding--; ov.folding = false; R6.folds = (R6.folds || 0) + 1;
      if ((R6.state !== 'ready' && R6.state !== 'marks') || failed || !gl || R6.over.get(k) !== ov) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R6.sheets[i]);
      gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, ox, oy, w4, h4, etcExt.COMPRESSED_RGB8_ETC2, data);
      const rest = ov.marks.slice(snap);
      gl.deleteTexture(ov.t); gl.deleteFramebuffer(ov.f); R6.over.delete(k);
      for (const j of rest) R6.redo.push([j, k]);   // (marks that came while it was being folded: drawn again)
    }).catch((e) => resOff(R6, 'fold: ' + ((e && e.message) || e)));
  }
  // Once a frame (from R.ground, before the scene): new marks into the overlays, and a fold now and then.
  function resTick(A) {
    const R6 = S.res;
    if (!R6 || (R6.state !== 'marks' && R6.state !== 'ready')) return;
    resPrograms();
    const t0 = performance.now(), budget = R6.state === 'marks' ? 40 : 4;
    // The marks already made (a continued battle can have thousands): gathered per tile, and each tile's drawn into its
    // overlay and folded in at once, a few tiles at a time, behind the Loading card (not hundreds of overlays at once).
    if (R6.state === 'marks' && !R6.backlog) {
      const T = A.T, by = new Map();
      for (let i = 0; i < G.marks.length; i++) {
        const m = G.marks[i]; if (!m) continue;
        const bx = Math.floor(m[3]), bY = Math.floor(m[4]), x1 = Math.ceil(m[5]), y1 = Math.ceil(m[6]);
        for (let ty = Math.max(0, Math.floor(bY / T)); ty <= Math.min(A.n - 1, Math.floor(y1 / T)); ty++) for (let tx = Math.max(0, Math.floor(bx / T)); tx <= Math.min(A.n - 1, Math.floor(x1 / T)); tx++) {
          const k = ty * A.n + tx; let l = by.get(k); if (!l) by.set(k, l = []); l.push(i);
        }
      }
      R6.backlog = [...by]; R6.markAt = G.marks.length;
    }
    const work = R6.redo.length || R6.markAt < G.marks.length || (R6.backlog && R6.backlog.length) || (R6.folding < RES_FOLDS && (R6.rgba || t0 - R6.lastFold > 100) && R6.over.size);
    if (!work) { if (R6.state === 'marks' && !R6.folding) resReady(R6); return; }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    while (R6.backlog && R6.backlog.length && R6.folding < 3 && performance.now() - t0 < budget) {
      const [k, l] = R6.backlog.shift();
      for (const i of l) resMark(R6, A, i, k);
      const ov = R6.over.get(k); if (ov) { gl.disable(gl.BLEND); resFold(R6, A, k, ov); gl.enable(gl.BLEND); gl.useProgram(PM); gl.bindBuffer(gl.ARRAY_BUFFER, resQuad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    }
    while (R6.redo.length && performance.now() - t0 < budget) { const [j, k] = R6.redo.shift(); resMark(R6, A, j, k); }
    while (R6.markAt < G.marks.length && performance.now() - t0 < budget) resMark(R6, A, R6.markAt++);
    // A fold every 100 ms at most, two at a time: the overlay touched longest ago, once it has been quiet RES_FOLD_IDLE ms,
    // or at once while there are more than RES_OVER_MAX (a big battle marking the ground everywhere).
    for (let f = 0; f < (R6.rgba ? 4 : 1) && R6.folding < RES_FOLDS && (R6.rgba || t0 - R6.lastFold > 100); f++) {
      let pick = null;
      for (const [k, ov] of R6.over) if (!ov.folding && (!pick || ov.last < pick[1].last)) pick = [k, ov];
      if (!pick || !(t0 - pick[1].last > RES_FOLD_IDLE || R6.over.size > RES_OVER_MAX / ((R6.k || 1) * (R6.k || 1)))) break;   // (HD pilot: overlays 4x the memory, a quarter as many open)
      R6.lastFold = t0; resFold(R6, A, pick[0], pick[1]);
      gl.enable(gl.BLEND);
    }
    gl.disable(gl.BLEND); gl.disableVertexAttribArray(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (R6.state === 'marks' && R6.markAt >= G.marks.length && !R6.redo.length && !(R6.backlog && R6.backlog.length) && !R6.folding) resReady(R6);
  }
  function resReady(R6) {
    R6.state = 'ready';
    for (const e of S.tex.values()) { gl.deleteTexture(e.g); if (e.d) gl.deleteTexture(e.d); }
    S.tex.clear();
    if (S.pv) { gl.deleteTexture(S.pv); S.pv = null; S.pvSrc = null; }
    G.ground.release();
  }
  // For ui.js: 'building' (the Loading card waits for it), 'ready' (art.js's tiles are not wanted), or null (as before).
  R.resident = () => {
    const R6 = S && S.G === G && G && S.ground === G.ground ? S.res : null;
    if (failed || R.paused) { if (G && G.ground && G.ground.resident) G.ground.resident = false; return null; }   // (the 2D way: art.js's tiles again)
    if (!R6) return RES && G && G.ground && G.ground.src && R.on ? 'building' : null;
    if (R6.state === 'ready' && !G.ground.resident) G.ground.release();   // (back from the 2D way: its tiles let go again)
    return R6.state === 'ready' ? 'ready' : R6.state === 'building' || R6.state === 'marks' ? 'building' : null;
  };
  R.resProgress = () => { const R6 = S && S.res; return R6 && R6.total ? (R6.done + (R6.state === 'ready' ? 1 : 0)) / (R6.total + 1) : 0; };
  R.resStats = () => { const R6 = S && S.res; return R6 ? { state: R6.state, done: R6.done, total: R6.total, ms: R6.ms, over: R6.over ? R6.over.size : 0, folds: R6.folds || 0, marks: R6.markAt } : null; };
  // ---- Stage 2: the sorted list's pictures (units, structures, trees, cliffs, walls, houses, props...) ------------------
  // listBegin(v) gives a stand-in for the view canvas: its drawImage calls are recorded as quads (worked out exactly as
  // art.js uprightCtx draws them: an upright picture at its rounded anchor, anything else through the transform), and
  // everything else it is asked to draw (pixels, lines, text) goes to a 2D layer of the same size. listDepth(d) sets the
  // depth (a viewDepth) of what follows, set before each thing in the list from its sort key plus a margin so its own
  // lower edge is not cut by the ground just in front of it. listEnd(v) draws the quads in order over the ground (tested
  // against its depth, not writing their own: the list's order decides between them), then puts them and the layer into v.
  const VS2 = `#version 300 es
in vec2 aP; in vec2 aUV; in float aD; in float aA; in vec3 aC; uniform vec2 uSize; out vec2 vUV; out float vA; out vec3 vC;
void main() { vec2 s = aP / uSize * 2.0 - 1.0; gl_Position = vec4(s.x, -s.y, aD, 1.0); vUV = aUV; vA = aA; vC = aC; }`;
  const FS2 = `#version 300 es
precision mediump float; in highp vec2 vUV; in float vA; in vec3 vC; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
uniform sampler2D uTex, uNrm; uniform float uShowN, uHasN, uOver;
uniform vec4 uU; uniform float uUEdge, uProbe, uRecon; uniform vec3 uTeamC[8];
// V13 cand recon: a magnified picture reconstructed with Catmull-Rom (9 bilinear taps at level 0), clamped to the four texels
// round the point (the bilinear footprint), so it can never overshoot into a halo: fine detail kept, not sharpened.
vec4 cubic(highp vec2 tx) {
  highp vec2 sz = vec2(textureSize(uTex, 0)), t1 = floor(tx - 0.5) + 0.5; vec2 f = tx - t1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2; highp vec2 a = (t1 - 1.0) / sz, d = (t1 + 2.0) / sz, m = (t1 + w2 / w12) / sz;
  vec4 r = (textureLod(uTex, vec2(a.x, a.y), 0.0) * w0.x + textureLod(uTex, vec2(m.x, a.y), 0.0) * w12.x + textureLod(uTex, vec2(d.x, a.y), 0.0) * w3.x) * w0.y
    + (textureLod(uTex, vec2(a.x, m.y), 0.0) * w0.x + textureLod(uTex, vec2(m.x, m.y), 0.0) * w12.x + textureLod(uTex, vec2(d.x, m.y), 0.0) * w3.x) * w12.y
    + (textureLod(uTex, vec2(a.x, d.y), 0.0) * w0.x + textureLod(uTex, vec2(m.x, d.y), 0.0) * w12.x + textureLod(uTex, vec2(d.x, d.y), 0.0) * w3.x) * w3.y;
  ivec2 i0 = ivec2(floor(tx - 0.5));
  vec4 q0 = texelFetch(uTex, i0, 0), q1 = texelFetch(uTex, i0 + ivec2(1, 0), 0), q2 = texelFetch(uTex, i0 + ivec2(0, 1), 0), q3 = texelFetch(uTex, i0 + ivec2(1, 1), 0);
  return clamp(r, min(min(q0, q1), min(q2, q3)), max(max(q0, q1), max(q2, q3)));
}
bool mag(vec4 t) { return t.a > 0.99 && t.r > 0.99 && t.g < 0.01 && t.b > 0.99; }   // (?gl=ringprobe's stand-in neighbour)
// (vUV highp: an atlas is 2048 texels a side, past what mediump, 16-bit on iPhones, can address exactly)
void main() {
  vec4 c = texture(uTex, vUV), nn = texture(uNrm, vUV);
  highp vec2 tsz = vec2(textureSize(uTex, 0)), tx = vUV * tsz, fw = fwidth(tx);   // (outside any branch: derivatives)
  if (uRecon > 0.5 && max(fw.x, fw.y) < 0.98 && c.a > 0.004) c = cubic(tx);   // (only where magnified, inside a picture)
  bool has = uHasN > 0.5 && nn.a > 0.5;   // (alpha 0 in the normal atlas: no normal map there)
  if (uShowN > 0.5) { vec3 n = has ? nn.rgb : vec3(0.25); c = vec4(n * c.a, c.a); }   // (?gl=normals: the normal maps)
  vec3 k = vC;
  if (vC.r < 0.0) {   // a unit's own picture (art.js UNITVIS): vC.g its team's index, vC.b flags: 1 edge, 2 sharp, 4 no colour work
    k = vec3(1.0);
    int fl = int(vC.b + 0.5);
    vec3 tc = uTeamC[int(vC.g + 0.5)];
    bool leak = mag(c), leakS = false, leakE = false;
    if ((fl & 2) != 0) {   // drawn larger (a soldier at P.inf): sharp bilinear, crisp texels with a one-pixel blend between them
      highp vec2 sc = max(vec2(1.0), 1.0 / max(fw, vec2(1e-4))), p = tx - 0.5, f = clamp((fract(p) - 0.5) * sc + 0.5, 0.0, 1.0);
      ivec2 i0 = ivec2(floor(p));
      vec4 t0 = texelFetch(uTex, i0, 0), t1 = texelFetch(uTex, i0 + ivec2(1, 0), 0), t2 = texelFetch(uTex, i0 + ivec2(0, 1), 0), t3 = texelFetch(uTex, i0 + ivec2(1, 1), 0);
      leakS = mag(t0) || mag(t1) || mag(t2) || mag(t3);
      c = mix(mix(t0, t1, f.x), mix(t2, t3, f.x), f.y);
    }
    if ((fl & 4) != 0) {}
    else if (c.a < 0.02) {   // outside it: the edge, where a pixel beside is solid (the quad is one texel bigger all round)
      if ((fl & 1) != 0 && uUEdge > 0.0) {
        vec2 t = 1.0 / tsz;
        vec4 e0 = texture(uTex, vUV + vec2(t.x, 0.0)), e1 = texture(uTex, vUV - vec2(t.x, 0.0)), e2 = texture(uTex, vUV + vec2(0.0, t.y)), e3 = texture(uTex, vUV - vec2(0.0, t.y));
        leakE = mag(e0) || mag(e1) || mag(e2) || mag(e3);
        float n = max(max(e0.a, e1.a), max(e2.a, e3.a));
        float e = step(0.5, n) * uUEdge; c = vec4(tc * e, e); has = false;
      }
    } else {   // uU: x lift (1: none), y team colour's saturation, z team colour's brightness
      vec3 p = c.rgb / c.a; float l = dot(p, vec3(0.299, 0.587, 0.114)); vec3 ch = p - l, th = tc - dot(tc, vec3(0.299, 0.587, 0.114));
      float w = smoothstep(0.6, 0.92, dot(ch, th) / max(1e-4, length(ch) * length(th))) * smoothstep(0.025, 0.1, length(ch));   // (how much this pixel is the team's colour)
      p = l + ch * (1.0 + uU.y * w); p *= 1.0 + uU.z * w;
      p = clamp(p, 0.0, 1.0); p = p * uU.x / (1.0 + (uU.x - 1.0) * p);   // (darks and middles up by about uU.x, whites stay white: the detail kept)
      c.rgb = p * c.a;
    }
    if (uProbe > 0.5) { o = leak || leakS || leakE ? vec4(leak ? 1.0 : 0.0, leakS ? 1.0 : 0.0, leakE ? 1.0 : 0.0, 1.0) : vec4(0.0, 0.0, 0.0, c.a); o1 = vec4(0.0); return; }   // (?gl=ringprobe: red, green, blue = the own, sharp or edge reads hit the stand-in)
  }
  o = vec4(c.rgb * k, c.a) * vA;   // (vC: a solid rectangle's colour on the white pixel; 1 for pictures)
  // Stage 4: the normals' layer (premultiplied like the colour; rgb 0: no normal, lit flat). Only pictures laid over
  // what is under them write it; added, multiplied and screened ones leave it as it is.
  o1 = uOver > 0.5 ? vec4(has ? nn.rgb : vec3(0.0), 1.0) * (c.a * vA) : vec4(0.0);
}`;
  let P2 = null, loc2 = null, layer = null, lctx = null, rec = null, depth = 0, texOf = new Map(), vbuf2 = null;
  function init2() {
    const mk = (t, src) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P2 = gl.createProgram(); gl.attachShader(P2, mk(gl.VERTEX_SHADER, VS2)); gl.attachShader(P2, mk(gl.FRAGMENT_SHADER, FS2)); gl.linkProgram(P2);
    if (!gl.getProgramParameter(P2, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P2));
    loc2 = {}; for (const n of ['uSize', 'uTex', 'uNrm', 'uShowN', 'uHasN', 'uOver', 'uU', 'uUEdge', 'uTeamC', 'uProbe', 'uRecon']) loc2[n] = gl.getUniformLocation(P2, n); for (const n of ['aP', 'aUV', 'aD', 'aA', 'aC']) loc2[n] = gl.getAttribLocation(P2, n);
    vbuf2 = gl.createBuffer();
    layer = mkCanvas(64, 64); lctx = uprightCtx(layer.getContext('2d'));
  }
  function spriteTex(img) {
    let e = texOf.get(img);
    const w = img.width, h = img.height;
    if (e) e.used = performance.now();
    if (e && e.w === w && e.h === h && e.ver === img._ver) return e.t;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const t = e ? e.t : gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (R.v11 && R.v11filter === 'mip') { gl.generateMipmap(gl.TEXTURE_2D); mipTex.add(t); R.up.mips++; } else mipTex.delete(t);   // (V11: its levels too)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.up.own++; if (!e) R.up.created++;
    texOf.set(img, { t, w, h, ver: img._ver, used: performance.now() });   // (_ver: a picture that changes, drawn again into its texture when it has)
    return t;
  }
  // ---- Stage 2b: atlases and normal maps -----------------------------------------------------------------------
  // Pictures up to PIC_MAX px a side are packed into ATL_N textures of ATL px (shelf by shelf, uploaded into place with
  // texSubImage2D); when all are full, the least recently drawn one is emptied. Each atlas has a twin of the same layout
  // for normal maps: a picture's normal map (red, green: its surface's direction turned with the view; blue: height) is
  // worked out from its voxel model (nrmPic, the same projection as voxel.js renderVox) when first drawn, at most NRM_MS
  // ms a frame, and put at the same spot. Larger pictures keep a texture of their own (spriteTex).
  const ATL = 2048, ATL_N = typeof GROUND_ROOMY !== 'undefined' && !GROUND_ROOMY ? 2 : 3, PIC_MAX = 400, NRM_MS = 3, TEX_IDLE = 10000;   // (phones: 2 pages, 33.5 MB less: owner, 2026-11-21)
  const SHOW_N = /[?&]gl=normals\b/.test(q);
  let atl = null, nrmSpend = 0, atlWipe = false;
  // V11 Phase 2: the pages' layout. Padded (ATL_PAD px, the picture's edge carried out into it, so smooth sampling never takes
  // a neighbour's colour), with ATL_LV mip levels each picture writes for itself (its padded box on whole multiples of 4, so
  // its level 1 and 2 boxes are exact: no page-wide mipmap pass when a picture is added). R.v11 off: 1 px apart, one level,
  // as before. A change of layout empties the pages (atlEpoch: a picture's old spot no longer counts).
  let ATL_PAD = 1, ATL_LV = 1, atlEpoch = 0;
  const mipTex = new WeakSet();   // (textures with their mip levels filled)
  const padCv = [null, null, null];
  function atlLayout() {
    const f = R.v11 ? R.v11filter : 'nearest', pad = f === 'nearest' ? 1 : 2, lv = f === 'mip' ? 2 : 1;   // (2 levels: the most a picture is shrunk is about 2.3x (HD pictures at a frame scale of 0.88); padding 2 keeps level 1 clean)
    if (pad === ATL_PAD && lv === ATL_LV) return;
    if (atl) for (const A of atl) if (A) { gl.deleteTexture(A.t); gl.deleteTexture(A.n); }
    atl = null; ATL_PAD = pad; ATL_LV = lv; atlEpoch++;
  }
  // The picture in a padded box (level 0) and its smaller levels, each made from the one before (canvas smoothing 'high').
  function padLevels(img) {
    const P = ATL_PAD, w = img.width, h = img.height, A = (1 << ATL_LV) - 1, W = (w + 2 * P + A) & ~A, H = (h + 2 * P + A) & ~A, out = [];
    const c = padCv[0] || (padCv[0] = document.createElement('canvas')); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(img, P, P);
    g.drawImage(img, 0, 0, 1, h, 0, P, P, h); g.drawImage(img, w - 1, 0, 1, h, P + w, P, W - P - w, h);
    g.drawImage(img, 0, 0, w, 1, P, 0, w, P); g.drawImage(img, 0, h - 1, w, 1, P, P + h, w, H - P - h);
    g.drawImage(img, 0, 0, 1, 1, 0, 0, P, P); g.drawImage(img, w - 1, 0, 1, 1, P + w, 0, W - P - w, P);
    g.drawImage(img, 0, h - 1, 1, 1, 0, P + h, P, H - P - h); g.drawImage(img, w - 1, h - 1, 1, 1, P + w, P + h, W - P - w, H - P - h);
    out.push(c);
    for (let l = 1; l < ATL_LV; l++) {
      const prev = out[l - 1], d = padCv[l] || (padCv[l] = document.createElement('canvas'));
      d.width = Math.max(1, prev.width >> 1); d.height = Math.max(1, prev.height >> 1);
      const dg = d.getContext('2d'); dg.imageSmoothingEnabled = true; dg.imageSmoothingQuality = 'high'; dg.drawImage(prev, 0, 0, d.width, d.height);
      out.push(d);
    }
    return out;
  }
  function atlUpload(t, x, y, img, one) {   // (x, y: the picture's own top left; its padded box starts ATL_PAD before; one: level 0 only, the normal maps)
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (ATL_PAD === 1) gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else { const L = padLevels(img); L.forEach((c, l) => { if (!l || !one) gl.texSubImage2D(gl.TEXTURE_2D, l, (x - ATL_PAD) >> l, (y - ATL_PAD) >> l, gl.RGBA, gl.UNSIGNED_BYTE, c); }); }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.up.atlas++;
  }
  const whiteAt = new WeakMap();   // texture -> the uv of its white pixel (atlases): coloured shapes drawn from it join the pictures' runs
  const place = new WeakMap();
  function atlasFor(img) {
    if (img.width > PIC_MAX || img.height > PIC_MAX || img._own) return null;   // (_own: changes often or is stretched smooth: a texture of its own)
    atlLayout();
    if (!atl) atl = [];
    let e = place.get(img);
    if (e && e.ep === atlEpoch && atl[e.a] && atl[e.a].gen === e.gen && e.w === img.width && e.h === img.height) { atl[e.a].used = S.frame; return e; }
    const P = ATL_PAD, AL = (1 << ATL_LV) - 1, w = P === 1 ? img.width : (img.width + 2 * P + AL) & ~AL, h = P === 1 ? img.height : (img.height + 2 * P + AL) & ~AL;   // (padded: the whole box, on whole multiples of 2 ^ (levels - 1))
    let a = atl.findIndex((A) => A && fits(A, w, h));
    if (a < 0 && atl.length < ATL_N) { a = atl.length; atl.push(newAtlas()); }
    if (a < 0) {   // all full: empty the one drawn least lately (its pictures go in again as they are drawn)
      a = 0; for (let i = 1; i < atl.length; i++) if (atl[i].used < atl[a].used) a = i;
      // (all in use this very frame: draw this one on its own, and empty the page filled longest ago at the next frame's
      // start, atlWipe; before, once every page was full and drawn from each frame, none was ever emptied again and every
      // new picture got a texture of its own for the rest of the battle)
      if (atl[a].used === S.frame) { R.atlFull = (R.atlFull || 0) + 1; atlWipe = true; return null; }
      emptyAtlas(atl[a]);
    }
    const A = atl[a], sh = A.sh;
    if (P === 1) {   // (classic layout: 2 px apart with the ring round each picture cleared, main's unit-visibility rule)
      if (sh.x + w > ATL - 2) { sh.y += sh.h + GAP; sh.x = 0; sh.h = 0; }   // (ATL - 2: the last column keeps a white pixel, for coloured shapes in the same run)
      e = { a, gen: A.gen, ep: atlEpoch, x: sh.x, y: sh.y, w, h, n: false };
      sh.x += w + GAP; sh.h = Math.max(sh.h, h);   // (2 px apart: a unit's edge reads one texel past its own)
      gl.bindTexture(gl.TEXTURE_2D, A.t);
      clearRing(e.x, e.y, w, h);   // (the gap round it emptied: a page used again keeps old pixels there, and units' edges read it)
      if (RING_PROBE && R.probeOn) probeRing(e.x, e.y, w, h);
    } else {   // (V11: the padded box on whole multiples of the levels' step, its edge carried out into the padding; the picture inside it)
      if (sh.x + w > ATL - 4) { sh.y += sh.h; sh.x = 0; sh.h = 0; }
      e = { a, gen: A.gen, ep: atlEpoch, x: sh.x + P, y: sh.y + P, w: img.width, h: img.height, n: false };
      sh.x += w; sh.h = Math.max(sh.h, h);
    }
    atlUpload(A.t, e.x, e.y, img);
    A.used = S.frame; place.set(img, e);
    return e;
  }
  // ?gl=ringprobe (a test only, tools/look/unit-vis.js probe): pictures 5 px apart, and solid magenta painted 3 texels out
  // from each, just past the clear ring, standing in for a neighbour. Sampling that stays in the ring draws a frame the
  // same as without it; any texel read from past it shows.
  const RING_PROBE = /[?&]gl=ringprobe\b/.test(q), GAP = RING_PROBE ? 5 : 2;
  let mag = null;
  R.probeOn = RING_PROBE;
  // (the test turns the magenta on and off on one paused frame: every page wiped and emptied, so the same pictures are
  // placed again at the same spots, with or without it)
  R.probeSet = (on) => {
    R.probeOn = !!on;
    if (!atl) return;
    const z = new Uint8Array(ATL * 64 * 4);
    for (const A of atl) { gl.bindTexture(gl.TEXTURE_2D, A.t); for (let y = 0; y < ATL; y += 64) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, ATL - 1, 64, gl.RGBA, gl.UNSIGNED_BYTE, z); emptyAtlas(A); }
  };
  const PD = /[?&]probed=2\b/.test(q) ? 2 : 3;   // (probed=2: the positive control, magenta inside the ring: it must show)
  function probeRing(x, y, w, h) {
    if (!mag) { mag = new Uint8Array((ATL + 8) * 4); for (let i = 0; i < mag.length; i += 4) { mag[i] = 255; mag[i + 1] = 0; mag[i + 2] = 255; mag[i + 3] = 255; } }
    const x0 = Math.max(0, x - PD), x1 = Math.min(ATL - 1, x + w + PD);
    for (const yy of [y - PD, y + h + PD - 1]) if (yy >= 0 && yy < ATL) gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, yy, x1 - x0, 1, gl.RGBA, gl.UNSIGNED_BYTE, mag);
    for (const xx of [x - PD, x + w + PD - 1]) if (xx >= 0 && xx < ATL - 1) { const y0 = Math.max(0, y - PD), y1 = Math.min(ATL, y + h + PD); gl.texSubImage2D(gl.TEXTURE_2D, 0, xx, y0, 1, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, mag); }
  }
  let zeros = null;   // (transparent pixels for two rows of PIC_MAX + 4, made once)
  function clearRing(x, y, w, h) {   // the two texels all round a picture just placed (a unit's edge reads them)
    if (!zeros) zeros = new Uint8Array((PIC_MAX + 4) * 2 * 4);
    const x0 = Math.max(0, x - 2), x1 = Math.min(ATL - 1, x + w + 2), y0 = Math.max(0, y - 2), y1 = Math.min(ATL, y + h + 2);
    const row = (yy) => { const a = Math.max(0, yy), b = Math.min(ATL, yy + 2); if (b > a) gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, a, x1 - x0, b - a, gl.RGBA, gl.UNSIGNED_BYTE, zeros); };
    const col = (xx) => { const a = Math.max(0, xx), b = Math.min(ATL - 1, xx + 2); if (b > a) for (let yy = y0; yy < y1; yy += PIC_MAX + 4) { const n = Math.min(PIC_MAX + 4, y1 - yy); gl.texSubImage2D(gl.TEXTURE_2D, 0, a, yy, b - a, n, gl.RGBA, gl.UNSIGNED_BYTE, zeros); } };
    row(y - 2); row(y + h); col(x - 2); col(x + w);
  }
  // Glitch report (diagnostics build: DIAG > Report glitch). R.capture() resolves after the next whole frame with: the frame
  // as drawn (read back from the canvas), every atlas page (the rows in use), the eviction log, and a check of every
  // picture that frame drew from an atlas: its copy there against the picture itself (alpha at a grid of points), so a
  // picture shown from a spot another picture has since taken is named. Nothing is gathered until it is asked for.
  let capWant = null, capImgs = null, capReady = null;
  if (/[?&]gl=test\b/.test(q)) R.testScribble = (img) => {   // (tests only: blank a picture's atlas copy, as an overwrite would; the report must name it)
    const e = place.get(img); if (!e || !atl[e.a]) return false;
    gl.bindTexture(gl.TEXTURE_2D, atl[e.a].t); gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(e.w * e.h * 4)); return true;
  };
  R.capture = () => new Promise((resolve, reject) => { capWant = { resolve, reject }; capImgs = null; capReady = null; });
  // (2026-12-02: made light for phones. The first version read both 2048 px pages whole, kept a display copy of each and made
  // a canvas and an image of that size for its JPEG, some 80 MB at once: on the owner's iPhone, already at its limit in a 3 v 3,
  // tapping Report glitch got the page killed. Now nothing over a few MB is held: the frame halved when big, each page read
  // 64 rows at a time into one buffer and kept as a quarter-size preview, and each picture checked by reading its own rectangle.)
  const jpegOf = (w, h, fill, q) => { const c = mkCanvas(w, h), x = c.getContext('2d'), d = x.createImageData(w, h); fill(d.data); x.putImageData(d, 0, 0); const u = c.toDataURL('image/jpeg', q); c.width = c.height = 1; return u; };
  const PV = 4, STRIP = 64;
  function capture(imgs) {
    const out = { frame: null, pages: [], log: R.atlLog.slice(), checked: 0, mismatches: [], houses: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, st = W > 800 ? 2 : 1, fw = Math.floor(W / st), fh = Math.floor(H / st);
    let fp = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, fp);
    out.frame = { w: W, h: H, jpeg: jpegOf(fw, fh, (d) => { for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const i = ((H - 1 - y * st) * W + x * st) * 4, o = (y * fw + x) * 4; d[o] = fp[i]; d[o + 1] = fp[i + 1]; d[o + 2] = fp[i + 2]; d[o + 3] = 255; } }, 0.8) };
    fp = null;
    const fb = gl.createFramebuffer(), buf = new Uint8Array(ATL * STRIP * 4);
    for (let a = 0; a < (atl ? atl.length : 0); a++) {   // each page as a quarter-size preview, over a grey check so empty and black differ
      const A = atl[a], rows = Math.min(ATL, A.sh.y + A.sh.h + 2), pw = ATL / PV, ph = Math.max(1, Math.ceil(rows / PV));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.t, 0);
      const jpeg = jpegOf(pw, ph, (d) => {
        for (let y0 = 0; y0 < rows; y0 += STRIP) {
          const n = Math.min(STRIP, rows - y0);
          gl.readPixels(0, y0, ATL, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          for (let yy = (PV - (y0 % PV)) % PV; yy < n; yy += PV) {
            const oy = (y0 + yy) / PV; if (oy >= ph) break;
            for (let ox = 0; ox < pw; ox++) {
              const i = (yy * ATL + ox * PV) * 4, al = buf[i + 3], bg = ((ox >> 1) + (oy >> 1)) & 1 ? 70 : 110, o = (oy * pw + ox) * 4, k = (255 - al) / 255;
              d[o] = buf[i] + bg * k; d[o + 1] = buf[i + 1] + bg * k; d[o + 2] = buf[i + 2] + bg * k; d[o + 3] = 255;
            }
          }
        }
      }, 0.75);
      out.pages.push({ page: a, gen: A.gen, rows, scale: 1 / PV, jpeg });
    }
    const sc = mkCanvas(8, 8), sx = sc.getContext('2d', { willReadFrequently: true });
    let rect = new Uint8Array(4), boundPage = -1;
    const check = (img, label) => {
      const e = place.get(img);
      if (!e) return { where: 'own texture or not drawn' };
      const A = atl[e.a], live = A && A.gen === e.gen;
      if (!live) return { where: 'page ' + e.a + ' (evicted since)', stale: true };
      if (boundPage !== e.a) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, A.t, 0); boundPage = e.a; }
      if (rect.length < e.w * e.h * 4) rect = new Uint8Array(e.w * e.h * 4);
      gl.readPixels(e.x, e.y, e.w, e.h, gl.RGBA, gl.UNSIGNED_BYTE, rect);   // (this picture's spot only: rows in the order they were put in)
      if (sc.width < img.width || sc.height < img.height) { sc.width = Math.max(sc.width, img.width); sc.height = Math.max(sc.height, img.height); }
      sx.clearRect(0, 0, img.width, img.height); sx.drawImage(img, 0, 0);
      const src = sx.getImageData(0, 0, img.width, img.height).data;
      let n = 0, bad = 0;
      for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 6; gx++) {
        const x = Math.min(img.width - 1, Math.floor((gx + 0.5) * img.width / 6)), y = Math.min(img.height - 1, Math.floor((gy + 0.5) * img.height / 6));
        const a1 = src[(y * img.width + x) * 4 + 3], a2 = rect[(y * e.w + x) * 4 + 3];
        n++; if (Math.abs(a1 - a2) > 40) bad++;
      }
      out.checked++;
      const r = { where: 'page ' + e.a + ' at ' + e.x + ',' + e.y + ' (' + e.w + 'x' + e.h + ')', badPoints: bad + '/' + n };
      if (bad > n * 0.2) out.mismatches.length < 40 && out.mismatches.push(Object.assign({ label, key: (img._vox && (img._vox.mkey || null)) || null }, r));
      return r;
    };
    let k = 0;
    for (const img of imgs) { if (k++ > 2500) break; try { check(img, null); } catch (_) {} }
    if (typeof housePics === 'function') for (const h of housePics()) { try { out.houses.push(Object.assign({ id: h.id, type: h.type, held: h.n, team: h.team, stage: h.stage, hp: h.hp, size: h.img.width + 'x' + h.img.height }, check(h.img, 'house ' + h.id))); } catch (_) {} }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    sc.width = sc.height = 1;
    return out;
  }
  // (every page emptied, for the diagnostics build's glitch report: when, which page, how full it was)
  R.atlLog = [];
  function emptyAtlas(A) {
    R.atlLog.push({ frame: R.frames, gt: typeof G !== 'undefined' && G ? Math.round(G.t * 10) / 10 : null, page: atl ? atl.indexOf(A) : -1, gen: A.gen, rowsUsed: A.sh.y + A.sh.h, wipe: !!atlWipe });
    if (R.atlLog.length > 60) R.atlLog.shift();
    if (typeof DIAG !== 'undefined' && DIAG.event) DIAG.event('atlas-evict', 'page ' + (atl ? atl.indexOf(A) : -1) + ' at ' + (typeof G !== 'undefined' && G ? Math.round(G.t) : '?') + ' s');
    emptyAtlas0(A);
  }
  function emptyAtlas0(A) { A.gen++; A.sh = { x: 0, y: 0, h: 0 }; A.born = R.frames; R.atlEmptied = (R.atlEmptied || 0) + 1; }
  function fits(A, w, h) { const sh = A.sh, m = ATL_PAD === 1 ? 2 : 4, g = ATL_PAD === 1 ? GAP : 0; return (sh.x + w <= ATL - m && sh.y + Math.max(sh.h, h) <= ATL) || (sh.y + sh.h + g + h <= ATL && w <= ATL - m); }
  function newAtlas() {
    const mk = (nrm) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const lv = nrm ? 1 : ATL_LV; gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA8, ATL, ATL); if (lv > 1) mipTex.add(t); R.up.created++;   // (the normal maps: one level, sampled smoothly)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const A = { t: mk(), n: mk(true), gen: 0, used: 0, born: R.frames, sh: { x: 0, y: 0, h: 0 } };
    gl.bindTexture(gl.TEXTURE_2D, A.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, ATL - 1, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));   // (the white pixel)
    whiteAt.set(A.t, [(ATL - 0.5) / ATL, 0.5 / ATL]);
    return A;
  }
  // A picture's normal map, from its voxel model: voxel.js renderVox's projection and painter's order, kept per pixel as
  // the surface's direction and height instead of a lit colour (null: not from a model, or it would not line up).
  function nrmPic(img) {
    const V = img._vox;
    if (!V || typeof renderVox !== 'function') return null;
    const m = V.m || model(V.mkey, V.build), s = m.surf || (m.surf = surfaceOf(m)), opts = V.opts || {};
    let angle = V.angle;
    const scale = opts.scale || 1, SS = SUPER * scale;
    if (!opts.flat) angle += VIEW.rot;
    const F = opts.flat ? 1 : VIEW.F, VKk = opts.flat ? FLAT_VK : VIEW_VK, ca = Math.cos(angle), sa = Math.sin(angle), ext = 0.5 * (Math.abs(ca) + Math.abs(sa)), n = s.n;
    const px = new Float32Array(n), py = new Float32Array(n);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const cx = s.xs[i] + 0.5, cy = s.ys[i] + 0.5 + (m.py || 0), xr = cx * ca - cy * sa, yr = (cx * sa + cy * ca) * F, z = s.zs[i];
      px[i] = xr; py[i] = yr;
      minX = Math.min(minX, xr - ext); maxX = Math.max(maxX, xr + ext); minY = Math.min(minY, yr - ext * F - (z + 1) * VKk); maxY = Math.max(maxY, yr + ext * F - z * VKk);
    }
    minX = Math.floor(minX); minY = Math.floor(minY);
    const W = Math.max(1, Math.ceil((maxX - minX) * scale) + 1), H = Math.max(1, Math.ceil((maxY - minY) * scale) + 1);
    if (W !== img.width || H !== img.height) return null;
    const BW = W * SUPER, BH = H * SUPER, buf = new Uint32Array(BW * BH), order = new Uint32Array(n), key = new Float64Array(n);
    for (let i = 0; i < n; i++) { order[i] = i; key[i] = py[i] / F * VKk + s.zs[i] * F; }
    order.sort((p, q2) => key[p] - key[q2]);
    for (let k = 0; k < n; k++) {
      const i = order[k], z = s.zs[i], nxr = s.nx[i] * ca - s.ny[i] * sa, nyr = s.nx[i] * sa + s.ny[i] * ca;
      const pix = (255 << 24) | ((typeof M_GLOW !== 'undefined' && s.mat[i] === M_GLOW ? 1 : Math.min(255, Math.max(2, Math.round((z + 0.5) * 3)))) << 16)   // (blue: height, 2 and up; 1: a glowing part, which the sun does not light) | (Math.round((nyr * 0.5 + 0.5) * 255) << 8) | Math.round((nxr * 0.5 + 0.5) * 255);
      const x0 = Math.floor((px[i] - ext - minX) * SS), x1 = Math.ceil((px[i] + ext - minX) * SS);
      const y0 = Math.floor((py[i] - ext * F - (z + 1) * VKk - minY) * SS), y1 = Math.ceil((py[i] + ext * F - z * VKk - minY) * SS);
      for (let yy = Math.max(0, y0); yy < Math.min(BH, y1); yy++) { const row = yy * BW; for (let xx = Math.max(0, x0); xx < Math.min(BW, x1); xx++) buf[row + xx] = pix; }
    }
    const c = mkCanvas(W, H), d = c.getContext('2d').createImageData(W, H), D = d.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // the middle sample of each pixel (crisp: directions are not averaged)
      const p = buf[(y * SUPER + (SUPER >> 1)) * BW + x * SUPER + (SUPER >> 1)] || buf[(y * SUPER) * BW + x * SUPER];
      if (!p) continue;
      const o = (y * W + x) * 4; D[o] = p & 255; D[o + 1] = (p >> 8) & 255; D[o + 2] = (p >> 16) & 255; D[o + 3] = 255;
    }
    c.getContext('2d').putImageData(d, 0, 0);
    return c;
  }
  R.nrmPic = nrmPic;   // (tools/bake-normals.js)
  function withNormal(img, e) {
    if (e.n || nrmSpend > NRM_MS) return;
    const t0 = performance.now(), c = img._nrm !== undefined ? img._nrm : (img._nrm = nrmPic(img));
    nrmSpend += performance.now() - t0;
    e.n = true;
    if (!c) { e.none = true; if (img._vox) R.nrmMismatch = (R.nrmMismatch || 0) + 1; else if (!img._shade) R.nrmNone = (R.nrmNone || 0) + 1; return; }   // (counts: a model's picture that did not line up; a picture not from a model)
    if (ATL_PAD === 1) { gl.bindTexture(gl.TEXTURE_2D, atl[e.a].n); gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, gl.RGBA, gl.UNSIGNED_BYTE, c); }
    else atlUpload(atl[e.a].n, e.x, e.y, c, true);   // (V11: padded, at the colour's spot)
    R.normals = (R.normals || 0) + 1;
  }
  // Which picture each sprite came from (models.js sprite, wrapped here: models.js and voxel.js are not changed, as the
  // baked sprites' check hashes them), so its normal map can be worked out later; baked sprites get it when first asked for.
  if (typeof renderVox === 'function') {   // every voxel picture: its model, facing and options
    const origR = renderVox;
    renderVox = function (m, angle, opts) { const out = origR(m, angle, opts); if (out && out.img && !(opts && opts.normal)) { out.img._vox = { m, angle, opts }; if (out.sh) out.sh._shade = true; } return out; };   // (_shade: a cast shadow, flat: no normal map)
  }
  if (typeof sprite === 'function') {
    const orig = sprite;
    sprite = function (mkey, build, angle, fkey, opts) {
      const s2 = orig(mkey, build, angle, fkey, opts);
      if (s2 && s2.img && !s2.img._vox && !(s2.img._k > 1)) {   // (an HD picture not rendered here: its normals come baked, normals-hd/, or none)
        const flat = FLAT_PASS, k = (flat ? mkey + '~flat' : mkey) + '|' + fkey;
        if (spriteCache2.get(k) === s2) s2.img._vox = { mkey: flat ? mkey + '~flat' : mkey, build, angle, opts: flat ? Object.assign({}, opts, { flat: true }) : opts };
      }
      return s2;
    };
  }
  // Bits that are not pictures (pixels, lines, paths, text, unusual blends) are drawn on the 2D layer and, before the next
  // picture or the next thing in the list, cut out of it at the box they cover into a per-frame atlas (ATLAS px squares),
  // as a quad of their own in the same order: so a flag behind a unit no longer shows through it.
  const ATLAS = 1024, BLENDS = { 'source-over': 0, lighter: 1, multiply: 2, screen: 3 };
  let atlases = [], shelf = null, dirty = null, pathBox = null;
  const grow = (b, x, y, r) => { if (!b) return [x - r, y - r, x + r, y + r]; b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); return b; };
  // The stand-in's transform, read from the canvas once until it is changed through the stand-in (getTransform makes a new
  // matrix each time: it was a good part of the cost of recording each unit).
  let mCache = null;
  const curM = () => mCache || (mCache = lctx.getTransform());
  const tp = (x, y) => { const m = curM(); return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; };
  const rnd = (v) => (RS !== 1 ? Math.round(v * RS) / RS : Math.round(v));   // (a picture's spot: whole pixels of the frame)
  const scl = () => { const m = curM(); return Math.hypot(m.a, m.b) + Math.hypot(m.c, m.d); };
  // (stage 3) The blend the bits are drawn with: when it changes between two WebGL does, what is on the layer is cut out
  // first and drawn with its own (a glow drawn 'lighter' adds, as in 2D); other blends act on the layer as it is.
  let dirtyOp = 'source-over';
  // A fill style that is one colour: [r, g, b, a] in 0..1 (the canvas gives it back as #rrggbb or rgba(...)), else null.
  let clipped = false, segs = [], segOk = true, last = null, softN = 0, subs = [], curved = false, shut = false;
  // A whole ellipse (centre, radii, turn, start and end angles) as a new subpath of 24 sides, if it starts one; else false.
  function whole(x, y, rx, ry, rot, a0, a1) {
    if (!(Math.abs(a1 - a0) >= Math.PI * 2 - 1e-6) || !(rx > 0 && ry > 0)) return false;
    const L = subs[subs.length - 1];
    if (L && (L.length > 2 || shut)) return false;   // (joined to what came before)
    if (L) subs.pop();
    const P = [], c = Math.cos(rot || 0), sn = Math.sin(rot || 0), N = 24;
    for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, ex = Math.cos(t) * rx, ey = Math.sin(t) * ry; P.push(...tp(x + ex * c - ey * sn, y + ex * sn + ey * c)); }
    P.ring = true;   // (a closed outline: stroke() draws it as lines too)
    subs.push(P); shut = true; last = null;
    return true;
  }
  // A polygon (screen px, x y x y...) that turns one way only (a triangle fan fills it exactly).
  const convex = (P) => {
    const n = P.length / 2; if (n < 3) return false;
    let sg = 0;
    for (let i = 0; i < n; i++) {
      const ax = P[2 * i], ay = P[2 * i + 1], bx = P[(2 * i + 2) % P.length], by = P[(2 * i + 3) % P.length], cx = P[(2 * i + 4) % P.length], cy = P[(2 * i + 5) % P.length];
      const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      if (Math.abs(cr) < 1e-6) continue;
      if (!sg) sg = Math.sign(cr); else if (Math.sign(cr) !== sg) return false;
    }
    return sg !== 0;
  }; const clipStack = [], solids = new Map(), softPool = [];
  function solid(fs) {
    if (typeof fs !== 'string') return null;
    let c = solids.get(fs);
    if (c === undefined) {
      let m;
      if (fs[0] === '#' && fs.length === 7) c = [parseInt(fs.slice(1, 3), 16) / 255, parseInt(fs.slice(3, 5), 16) / 255, parseInt(fs.slice(5, 7), 16) / 255, 1];
      else if ((m = fs.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/))) c = [m[1] / 255, m[2] / 255, m[3] / 255, m[4] === undefined ? 1 : +m[4]];
      else c = null;
      if (solids.size > 4000) solids.clear();
      solids.set(fs, c);
    }
    return c;
  }
  const mark = (b) => {
    if (!b) return;
    const op = lctx.globalCompositeOperation;
    if (BLENDS[op] === undefined) R.unsupported[op] = (R.unsupported[op] || 0) + 1;
    else if (op !== dirtyOp) { if (dirty) flush(); dirtyOp = op; }
    dirty = dirty ? grow(grow(dirty, b[0], b[1], 0), b[2], b[3], 0) : b.slice();
  };
  function atlasSpot(w, h) {
    if (w > ATLAS - 2 || h > ATLAS) return null;
    if (!shelf || shelf.x + w > ATLAS - 2) { if (shelf) { shelf.y += shelf.h; shelf.x = 0; shelf.h = 0; } }
    if (!shelf || shelf.y + h > ATLAS) {
      const i = shelf ? shelf.i + 1 : 0;
      if (!atlases[i]) atlases[i] = { c: mkCanvas(ATLAS, ATLAS), t: null };
      const ac = atlases[i].c.getContext('2d'); ac.clearRect(0, 0, ATLAS, atlases[i].h || ATLAS); ac.fillStyle = '#fff'; ac.fillRect(ATLAS - 1, 0, 1, 1); atlases[i].used = true; atlases[i].h = 1;   // (top right: a white pixel, see whiteAt)
      shelf = { i, x: 0, y: 0, h: 0 };
    }
    const at = { i: shelf.i, x: shelf.x, y: shelf.y };
    shelf.x += w + 1; shelf.h = Math.max(shelf.h, h + 1);
    atlases[shelf.i].h = Math.max(atlases[shelf.i].h || 0, shelf.y + h + 1);   // (how far down it is used: only that is uploaded)
    return at;
  }
  function flush() {
    if (!dirty) return;
    flush1();
  }
  function flush1() {
    const W = layer.width, H = layer.height, x0 = Math.max(0, Math.floor(dirty[0]) - 1), y0 = Math.max(0, Math.floor(dirty[1]) - 1);
    const x1 = Math.min(W, Math.ceil(dirty[2]) + 1), y1 = Math.min(H, Math.ceil(dirty[3]) + 1), w = x1 - x0, h = y1 - y0;
    dirty = null;
    if (w <= 0 || h <= 0) return;
    const raw = layer.getContext('2d'), PC = 512;   // (a big box in pieces)
    for (let py = y0; py < y1; py += PC) for (let px = x0; px < x1; px += PC) {
      const pw = Math.min(PC, x1 - px), ph = Math.min(PC, y1 - py), at = atlasSpot(pw, ph);
      if (!at) continue;
      atlases[at.i].c.getContext('2d').drawImage(layer, px, py, pw, ph, at.x, at.y, pw, ph);
      rec.push({ atlas: at.i, q: [px, py, px + pw, py, px, py + ph, px + pw, py + ph], u0: at.x / ATLAS, v0: at.y / ATLAS, u1: (at.x + pw) / ATLAS, v1: (at.y + ph) / ATLAS, a: 1, b: BLENDS[dirtyOp] || 0, d: depth });
      R.bits = (R.bits || 0) + 1;
    }
    const m = raw.getTransform(); raw.setTransform(1, 0, 0, 1, 0, 0); raw.clearRect(x0, y0, w, h); raw.setTransform(m);
  }
  R.unsupported = {};
  R.listBegin = (v, over) => {
    if (failed || !gl) return null;
    if (!over) R.lit = false;
    try { if (!P2) init2(); } catch (err) { failed = true; lose('list: ' + (err && err.message)); console.warn('WebGL list off:', err); note('list off: ' + (err && err.message)); return null; }
    if (layer.width !== FW || layer.height !== FH) { layer.width = FW; layer.height = FH; lctx = uprightCtx(layer.getContext('2d')); }
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height);
    if (over) { lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.upright = false; } else { lctx.setTransform(v.getTransform()); lctx.upright = v.upright; }   // (over: screen px of the canvas) lctx.imageSmoothingEnabled = false; lctx.globalAlpha = 1; lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = '#000'; lctx.strokeStyle = '#000'; lctx.lineWidth = 1;
    R.ufxOk = !over; R.ufx = null;   // (art.js marks units' pictures only while the list is recorded here)
    rec = []; dirty = null; dirtyOp = 'source-over'; pathBox = null; shelf = null; depth = -1; if (!over) { R.bits = 0; softN = 0; }
    for (const a of atlases) a.used = false;
    const draw = (img, ...a) => {
      if (!img || !img.width || !img.height || (img.complete === false)) return;
      // (K: an HD picture's pixels per world pixel (art.js hdArgs): sizes and the source rectangle in world pixels, its
      // texture coordinates in its own)
      const K = img._k > 1 ? img._k : 1, IW = img.width / K, IH = img.height / K;
      const n = a.length, j = n === 8 ? 4 : 0, dx = a[j], dy = a[j + 1];
      const w = n === 2 ? IW : a[j + 2], h = n === 2 ? IH : a[j + 3];
      const sx = n === 8 ? a[0] : 0, sy = n === 8 ? a[1] : 0, sw = n === 8 ? a[2] : IW, sh = n === 8 ? a[3] : IH;
      const m = curM(), sprite = img._ox !== undefined;
      let q;
      if (!sprite && !lctx.upright) {
        const P = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
        q = [...P(dx, dy), ...P(dx + w, dy), ...P(dx, dy + h), ...P(dx + w, dy + h)];
      } else {
        const ax = sprite ? dx - img._ox - sx : dx + w / 2, ay = sprite ? dy - img._oy - sy : dy + h / 2;
        const X = rnd(m.a * ax + m.c * ay + m.e + dx - ax), Y = rnd(m.b * ax + m.d * ay + m.f + dy - ay);
        q = [X, Y, X + w, Y, X, Y + h, X + w, Y + h];
        // (V12 Phase 2, slope riding ?vtilt=1: art.js blit draws a vehicle's layers through one vertical shear about the hull's
        // spot, y' = b x + d y + f with x kept. The canvas shears each picture; here the four corners are sheared the same
        // way, so hull, turret and gun stay together instead of each only moving by the shear at its own anchor.)
        if (sprite && lctx.upright === false && m.a === 1 && m.c === 0 && m.e === 0 && (m.b !== 0 || m.d !== 1)) {
          const sy = (x, y) => m.b * x + m.d * y + m.f;
          q = [dx, sy(dx, dy), dx + w, sy(dx + w, dy), dx, sy(dx, dy + h), dx + w, sy(dx + w, dy + h)];
        }
      }
      const op = lctx.globalCompositeOperation, b = BLENDS[op];
      if (b === undefined) {   // a blend WebGL is not asked to do: drawn on the layer, cut out in order like the other bits
        mark([Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]), Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])]);
        lctx.drawImage(img, ...a);
        return;
      }
      flush();
      rec.push({ img, x: R.ufx, q, u0: sx / IW, v0: sy / IH, u1: (sx + sw) / IW, v1: (sy + sh) / IH, a: lctx.globalAlpha, b, d: depth, s: lctx.imageSmoothingEnabled && (Math.abs(w) !== sw || Math.abs(h) !== sh) ? 1 : 0 });   // (s: stretched with smoothing on, as the haze past the edge: sampled smooth)
    };
    // The canvas's own drawImage (trees, with their sway's shear): through the transform as it is, no upright anchor.
    const rawDraw = function (img, ...a) { const up = lctx.upright, ox = img._ox; lctx.upright = false; if (ox !== undefined) img._ox = undefined; try { draw(img, ...a); } finally { lctx.upright = up; if (ox !== undefined) img._ox = ox; } };
    // What a drawing call covers on the layer (screen px), so it can be cut out.
    const lw = () => (lctx.lineWidth || 1) * scl() / 2 + 2;
    const hooks = {
      // A vehicle drawn as a 3D model (vox3d.js): recorded in order with the pictures, drawn by voxPass in drawRec.
      vox: (o) => { flush(); const m = curM(); rec.push({ vox: o, M: [m.a, m.b, m.c, m.d, m.e, m.f], d: depth }); R.voxN = (R.voxN || 0) + 1; return true; },
      beginPath() { pathBox = null; segs = []; segOk = true; last = null; subs = []; curved = false; shut = false; lctx.beginPath(); },
      closePath() { const P = subs[subs.length - 1]; if (P && last && P.length >= 4) { segs.push(last[0], last[1], P[0], P[1]); last = [P[0], P[1]]; } else segOk = false; lctx.closePath(); },
      moveTo(x, y) { const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, 0); last = [X, Y]; subs.push([X, Y]); shut = false; lctx.moveTo(x, y); },
      lineTo(x, y) { if (shut) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, 0); if (last) segs.push(last[0], last[1], X, Y); else segOk = false; last = [X, Y]; if (subs.length) subs[subs.length - 1].push(X, Y); else subs.push([X, Y]); lctx.lineTo(x, y); },
      quadraticCurveTo(a, b, x, y) { segOk = false; curved = true; for (const [p, q] of [[a, b], [x, y]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.quadraticCurveTo(a, b, x, y); },
      bezierCurveTo(a, b, c, d, x, y) { segOk = false; curved = true; for (const [p, q] of [[a, b], [c, d], [x, y]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.bezierCurveTo(a, b, c, d, x, y); },
      // (stage 5) A whole circle or ellipse begun on its own (after beginPath or moveTo) is a convex polygon for fill();
      // a part of one is a curve (the layer).
      arc(x, y, r, ...k) { segOk = false; if (!whole(x, y, r, r, 0, k[0], k[1])) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, r * scl()); lctx.arc(x, y, r, ...k); },
      ellipse(x, y, rx, ry, ...k) { segOk = false; if (!whole(x, y, rx, ry, k[0], k[1], k[2])) curved = true; const [X, Y] = tp(x, y); pathBox = grow(pathBox, X, Y, Math.max(rx, ry) * scl()); lctx.ellipse(x, y, rx, ry, ...k); },
      rect(x, y, w, h) { segOk = false; { const P = []; for (const [p2, q2] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) P.push(...tp(p2, q2)); subs.push(P); last = null; } for (const [p, q] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p, q); pathBox = grow(pathBox, X, Y, 0); } lctx.rect(x, y, w, h); },
      fill(...a) {
        // (stage 5) Straight-sided shapes, each convex (walls' faces, prisms, flags), in one colour and a blend WebGL does,
        // not clipped: WebGL triangles in their place in the order, not a cut-out.
        const C = (!a.length || a[0] === 'nonzero') && !curved && subs.length && !clipped ? solid(lctx.fillStyle) : null, b = BLENDS[lctx.globalCompositeOperation];
        if (C && b !== undefined && subs.every(convex)) {
          flush();
          const al = lctx.globalAlpha * C[3];
          for (const P of subs) for (let i = 2; i + 3 < P.length; i += 2) rec.push({ q: [P[0], P[1], P[i], P[i + 1], P[i + 2], P[i + 3], P[i + 2], P[i + 3]], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C });
          R.polys = (R.polys || 0) + subs.length;
          return;
        }
        mark(pathBox && [pathBox[0] - 1, pathBox[1] - 1, pathBox[2] + 1, pathBox[3] + 1]); lctx.fill(...a);
      },
      stroke(...a) {
        // (stage 5) Straight lines only, in one colour and a blend WebGL does, not clipped (rain, cables, rally lines):
        // each a thin coloured quad, not a cut-out of the box round them all (rain's was the whole view, every frame).
        // Whole circles and ellipses (whole(): rings of blasts, the fountains' ripples, the walls' stones) as their 24 sides,
        // not a cut-out of the layer: they were most of the layer's area in a big battle zoomed out (2026-11-22).
        if (!a.length && !segOk && !curved && !clipped && subs.length && subs.every((P) => P.ring)) {
          segs = []; for (const P of subs) { const n = P.length; for (let i = 0; i < n; i += 2) segs.push(P[i], P[i + 1], P[(i + 2) % n], P[(i + 3) % n]); }
          segOk = true;
        }
        const C = !a.length && segOk && !clipped && segs.length ? solid(lctx.strokeStyle) : null, b = BLENDS[lctx.globalCompositeOperation];
        const hw = Math.max(0.5, (lctx.lineWidth || 1) * scl() / 4);   // (half the width)
        if (C && b !== undefined && segs.length <= 16000 && !lctx.getLineDash().length) {
          flush();
          const hw2 = hw, al = lctx.globalAlpha * C[3];   // (scl: the sum of both axes' scales)
          for (let i = 0; i < segs.length; i += 4) {
            const x0 = segs[i], y0 = segs[i + 1], x1 = segs[i + 2], y1 = segs[i + 3], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * hw, ny = (x1 - x0) / L * hw;
            rec.push({ q: [x0 + nx, y0 + ny, x1 + nx, y1 + ny, x0 - nx, y0 - ny, x1 - nx, y1 - ny], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C });
          }
          // Thick lines: their joins and round caps as small round fans, square caps carried on by half the width.
          if (hw > 1.5) {
            const cap = lctx.lineCap, fan = (cx, cy) => { const N = 10; for (let i = 0; i < N; i++) { const t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2; rec.push({ q: [cx, cy, cx + Math.cos(t0) * hw, cy + Math.sin(t0) * hw, cx + Math.cos(t1) * hw, cy + Math.sin(t1) * hw, cx + Math.cos(t1) * hw, cy + Math.sin(t1) * hw], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C }); } };
            for (let i = 0; i < segs.length; i += 4) {
              const joinedBefore = i > 0 && segs[i] === segs[i - 2] && segs[i + 1] === segs[i - 1], joinedAfter = i + 4 < segs.length && segs[i + 2] === segs[i + 4] && segs[i + 3] === segs[i + 5];
              if (joinedAfter) fan(segs[i + 2], segs[i + 3]);
              if (cap === 'round') { if (!joinedBefore) fan(segs[i], segs[i + 1]); if (!joinedAfter) fan(segs[i + 2], segs[i + 3]); }
              else if (cap === 'square') { const x0 = segs[i], y0 = segs[i + 1], x1 = segs[i + 2], y1 = segs[i + 3], L = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / L * hw, dy = (y1 - y0) / L * hw, nx = -dy, ny = dx;
                if (!joinedBefore) rec.push({ q: [x0 - dx + nx, y0 - dy + ny, x0 + nx, y0 + ny, x0 - dx - nx, y0 - dy - ny, x0 - nx, y0 - ny], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C });
                if (!joinedAfter) rec.push({ q: [x1 + nx, y1 + ny, x1 + dx + nx, y1 + dy + ny, x1 - nx, y1 - ny, x1 + dx - nx, y1 + dy - ny], u0: 0, v0: 0, u1: 1, v1: 1, a: al, b, d: depth, col: C }); }
            }
          }
          R.lines = (R.lines || 0) + segs.length / 4;
          return;
        }
        const r = lw(); mark(pathBox && [pathBox[0] - r, pathBox[1] - r, pathBox[2] + r, pathBox[3] + r]); lctx.stroke(...a); },
      // (stage 5) A solid rectangle in a blend WebGL does, not clipped: a coloured quad of its own in the order (no cut-out).
      fillRect(x, y, w, h) {
        const C = clipped ? null : solid(lctx.fillStyle), b = BLENDS[lctx.globalCompositeOperation];
        if (C && b !== undefined && w && h) {
          flush();
          let q;
          if (lctx.upright) { const m = curM(), cx = x + w / 2, cy = y + h / 2, X = m.a * cx + m.c * cy + m.e, Y = m.b * cx + m.d * cy + m.f, hw = Math.abs(w) / 2, hh = Math.abs(h) / 2; q = [X - hw, Y - hh, X + hw, Y - hh, X - hw, Y + hh, X + hw, Y + hh]; }
          else q = [...tp(x, y), ...tp(x + w, y), ...tp(x, y + h), ...tp(x + w, y + h)];
          rec.push({ q, u0: 0, v0: 0, u1: 1, v1: 1, a: lctx.globalAlpha * C[3], b, d: depth, col: C });
          R.rects = (R.rects || 0) + 1;
          return;
        }
        // A big fill with a gradient (a storm's darkening, a haze) or a soft pattern (the rain's sweeping sheets, art.js
        // drawWeather: a full screen cut out and uploaded every frame was ~3 million px a frame on a PC): drawn at a quarter
        // size into a canvas of its own and stretched up smoothly as one picture, not cut out of the layer at full size.
        const G2 = lctx.fillStyle;
        const soft = (typeof CanvasGradient !== 'undefined' && G2 instanceof CanvasGradient) || (typeof CanvasPattern !== 'undefined' && G2 instanceof CanvasPattern);
        if (!clipped && !lctx.upright && b !== undefined && soft && Math.abs(w * h) * scl() * scl() / 4 > 40000) {
          let bx = null; for (const [p2, q2] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p2, q2); bx = grow(bx, X, Y, 0); }
          const X0 = Math.max(0, Math.floor(bx[0])), Y0 = Math.max(0, Math.floor(bx[1])), X1 = Math.min(layer.width, Math.ceil(bx[2])), Y1 = Math.min(layer.height, Math.ceil(bx[3]));
          if (X1 <= X0 || Y1 <= Y0) return;
          flush();
          const Q = 4, cw = Math.ceil((X1 - X0) / Q), ch = Math.ceil((Y1 - Y0) / Q);
          const c = softPool[softN] || (softPool[softN] = mkCanvas(cw, ch)); softN++;
          if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
          const g = c.getContext('2d'), m = curM();
          g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
          g.setTransform(m.a / Q, m.b / Q, m.c / Q, m.d / Q, (m.e - X0) / Q, (m.f - Y0) / Q); g.fillStyle = G2; g.fillRect(x, y, w, h);
          c._ver = (c._ver || 0) + 1; c._own = true;
          rec.push({ img: c, q: [X0, Y0, X1, Y0, X0, Y1, X1, Y1], u0: 0, v0: 0, u1: (X1 - X0) / Q / cw, v1: (Y1 - Y0) / Q / ch, a: lctx.globalAlpha, b, d: depth, s: 1 });
          R.softFills = (R.softFills || 0) + 1;
          return;
        }
        box4(x, y, w, h, 1); lctx.fillRect(x, y, w, h);
      },
      save() { clipStack.push(clipped); lctx.save(); },
      restore() { clipped = clipStack.length ? clipStack.pop() : false; mCache = null; lctx.restore(); },
      // (setTransform with six numbers and translate keep the cached matrix themselves: reading it back from the canvas
      // made a new matrix at nearly every picture drawn, a few ms a frame zoomed out over a big battle)
      setTransform(a, b, c, d, e, f) {
        if (arguments.length === 6) { mCache = { a, b, c, d, e, f }; lctx.setTransform(a, b, c, d, e, f); }
        else if (arguments.length === 1 && a && typeof a.a === 'number') { mCache = { a: a.a, b: a.b, c: a.c, d: a.d, e: a.e, f: a.f }; lctx.setTransform(a); }   // (a matrix put back: onHill, drawCliff)
        else { mCache = null; lctx.setTransform(...arguments); }
      },
      resetTransform() { mCache = null; lctx.resetTransform(); },
      transform(...a) { mCache = null; lctx.transform(...a); },
      translate(x, y) { const m = mCache; if (m) mCache = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e + m.a * x + m.c * y, f: m.f + m.b * x + m.d * y }; lctx.translate(x, y); },
      scale(x, y) { mCache = null; lctx.scale(x, y); },
      rotate(a) { mCache = null; lctx.rotate(a); },
      clip(...a) { clipped = true; lctx.clip(...a); },
      strokeRect(x, y, w, h) { box4(x, y, w, h, lw()); lctx.strokeRect(x, y, w, h); },
      fillText(t, x, y, ...k) { const wd = lctx.measureText(t).width, f = parseFloat(lctx.font) || 12, m = curM(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; mark([X - wd - 4, Y - f * 1.5, X + wd + 4, Y + f]); lctx.fillText(t, x, y, ...k); },
      strokeText(t, x, y, ...k) { const wd = lctx.measureText(t).width, f = parseFloat(lctx.font) || 12, m = curM(), X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; mark([X - wd - 6, Y - f * 1.5, X + wd + 6, Y + f]); lctx.strokeText(t, x, y, ...k); },
      putImageData() { R.unsupported.putImageData = 1; },
    };
    function box4(x, y, w, h, r) {
      if (lctx.upright) { const m = curM(), cx = x + w / 2, cy = y + h / 2, X = m.a * cx + m.c * cy + m.e, Y = m.b * cx + m.d * cy + m.f; mark([X - Math.abs(w) / 2 - r, Y - Math.abs(h) / 2 - r, X + Math.abs(w) / 2 + r, Y + Math.abs(h) / 2 + r]); return; }
      let b = null; for (const [p, q] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { const [X, Y] = tp(p, q); b = grow(b, X, Y, r); } mark(b);
    }
    const bound = new Map();   // (the canvas's own methods, bound once a frame, not at every call)
    clipped = false; clipStack.length = 0; mCache = null; segs = []; segOk = true; subs = []; curved = false; last = null;
    return new Proxy(lctx, {
      get(t, k) { if (k === 'drawImage') return draw; if (k === '_rawDraw') return rawDraw; if (hooks[k]) return hooks[k]; const x = t[k]; if (typeof x !== 'function') return x; let f = bound.get(k); if (!f) bound.set(k, f = x.bind(t)); return f; },
      set(t, k, val) { t[k] = val; return true; },
    });
  };
  // The depth of what follows: a viewDepth (tested against the ground), or null: drawn over the ground wherever it is
  // (marks on the ground drawn before the list: tracks, shadows, fog).
  R.listDepth = (d) => { if (!rec) return; flush(); depth = d === null ? -1 : 1 - 2 * (d + 64) / (2 * WORLD + 128); };
  // Draws the recorded quads (into the bound framebuffer: the scene's, tested against the ground's depth; or the canvas,
  // without depth, for what goes over the light pass).
  // ---- 3D vehicles (vox3d.js) -------------------------------------------------------------------------------------
  // Each surface voxel a lit square point: placed by the part's turn and offset (a turret), the hull's tilt (pitch: nose up,
  // roll: right side up), its heading, the ground's lift, the view; lit as voxel.js renderVox lights a voxel (0.5 + 0.68 x
  // the sun, ambient occlusion, metal and glass highlights, glow), in the light's frame (turned by the view's rotation); its
  // depth that of the ground point under it, a little toward the camera for its height, so hills in front hide it and its own
  // nearer voxels hide its farther ones.
  const VSV = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec4 aCol;
uniform vec2 uSize; uniform vec4 uM; uniform vec2 uMt; uniform vec2 uUp; uniform float uVK, uLift, uPt, uWorld;
uniform vec2 uPos, uYaw, uTilt, uRot; uniform vec4 uPart; uniform vec3 uLight, uHalf; uniform float uOut, uOutW;
out vec3 vC;
vec3 tiltV(vec3 p) {
  float cp = cos(uTilt.x), sp = sin(uTilt.x), cr = cos(uTilt.y), sr = sin(uTilt.y);
  p = vec3(p.x * cp - p.z * sp, p.y, p.x * sp + p.z * cp);
  return vec3(p.x, p.y * cr - p.z * sr, p.y * sr + p.z * cr);
}
void main() {
  float cw = cos(uPart.w), sw = sin(uPart.w);
  vec3 p = vec3(aPos.x * cw - aPos.y * sw, aPos.x * sw + aPos.y * cw, aPos.z) + uPart.xyz;
  vec3 n = vec3(aNrm.x * cw - aNrm.y * sw, aNrm.x * sw + aNrm.y * cw, aNrm.z);
  p = tiltV(p); n = tiltV(n);
  vec2 d = vec2(p.x * uYaw.x - p.y * uYaw.y, p.x * uYaw.y + p.y * uYaw.x);
  vec2 nw = vec2(n.x * uYaw.x - n.y * uYaw.y, n.x * uYaw.y + n.y * uYaw.x);
  vec2 W = uPos + d + uUp * (p.z * uVK + uLift);
  vec2 L = vec2(uM.x * W.x + uM.z * W.y + uMt.x, uM.y * W.x + uM.w * W.y + uMt.y);
  vec2 s = L / uSize * 2.0 - 1.0;
  float vd = (uPos.x + d.x) * uRot.y + (uPos.y + d.y) * uRot.x + p.z * 0.6;
  gl_Position = vec4(s.x, -s.y, 1.0 - 2.0 * (vd + 64.0) / (2.0 * uWorld + 128.0), 1.0);
  gl_PointSize = uPt;
  vec3 nl = vec3(nw.x * uRot.x - nw.y * uRot.y, nw.x * uRot.y + nw.y * uRot.x, n.z);
  float mt = floor(aCol.a + 0.001), ao = (aCol.a - mt) * 10.0;
  float dif = max(0.0, dot(nl, uLight)), nh = max(0.0, dot(nl, uHalf)), lum = (0.5 + 0.68 * dif) * ao, spec = 0.0;
  if (mt > 2.5 && mt < 3.5) { lum = 1.15; }
  else if (mt > 0.5 && mt < 1.5) spec = pow(nh, 14.0) * 0.4;
  else if (mt > 1.5 && mt < 2.5) { spec = pow(nh, 22.0) * 0.9; lum *= 0.85; }
  else if (mt < 0.5) spec = pow(nh, 8.0) * 0.06;
  vC = min(vec3(1.0), aCol.rgb * lum + spec);
  // The outline pass (RA2's dark edges): the same points a little bigger, dark, a little farther back, drawn first; the
  // model drawn over them leaves only a thin dark rim round its outline.
  if (uOut > 0.5) { gl_PointSize = uPt + uOutW; gl_Position.z += 0.0015; vC = vec3(0.07, 0.06, 0.05); }
}`;
  const FSV = `#version 300 es
precision mediump float; in vec3 vC; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
void main() { o = vec4(vC, 1.0); o1 = vec4(0.0, 0.0, 0.0, 1.0); }`;
  let P3v = null, loc3v = null;
  function voxPass(r, useDepth) {
    const o = r.vox;
    if (!P3v) {
      const mk = (t, src) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
      P3v = gl.createProgram(); gl.attachShader(P3v, mk(gl.VERTEX_SHADER, VSV)); gl.attachShader(P3v, mk(gl.FRAGMENT_SHADER, FSV)); gl.linkProgram(P3v);
      if (!gl.getProgramParameter(P3v, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P3v));
      loc3v = {}; for (const n of ['uSize', 'uM', 'uMt', 'uUp', 'uVK', 'uLift', 'uPt', 'uWorld', 'uPos', 'uYaw', 'uTilt', 'uRot', 'uPart', 'uLight', 'uHalf', 'uOut', 'uOutW']) loc3v[n] = gl.getUniformLocation(P3v, n);
      for (const n of ['aPos', 'aNrm', 'aCol']) loc3v[n] = gl.getAttribLocation(P3v, n);
    }
    gl.useProgram(P3v);
    if (useDepth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); }
    gl.depthMask(true); gl.disable(gl.BLEND);
    const M = r.M, up = fromView(0, -1), sc = Math.max(Math.hypot(M[0], M[1]), Math.hypot(M[2], M[3]), Math.hypot(M[0] * up[0] + M[2] * up[1], M[1] * up[0] + M[3] * up[1]) * VK);
    gl.uniform2f(loc3v.uSize, FW, FH); gl.uniform4f(loc3v.uM, M[0], M[1], M[2], M[3]); gl.uniform2f(loc3v.uMt, M[4], M[5]);
    gl.uniform2f(loc3v.uUp, up[0], up[1]); gl.uniform1f(loc3v.uVK, VK); gl.uniform1f(loc3v.uLift, o.lift || 0); gl.uniform1f(loc3v.uWorld, WORLD);
    gl.uniform2f(loc3v.uPos, o.x, o.y); gl.uniform2f(loc3v.uYaw, Math.cos(o.face), Math.sin(o.face)); gl.uniform2f(loc3v.uTilt, o.pitch || 0, o.roll || 0);
    gl.uniform2f(loc3v.uRot, VIEW.c, VIEW.s); gl.uniform3f(loc3v.uLight, LIGHT[0], LIGHT[1], LIGHT[2]); gl.uniform3f(loc3v.uHalf, HALF[0], HALF[1], HALF[2]);
    gl.uniform1f(loc3v.uOutW, 2 * RS);
    for (let pass = o.noOutline ? 1 : 0; pass < 2; pass++) for (const part of o.parts) {
      const S = part.s;
      if (!S.gl) {   // (uploaded once per model)
        S.gl = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, S.gl);
        const f = new Float32Array(S.n * 10);
        for (let i = 0; i < S.n; i++) { f.set(S.pos.subarray(i * 3, i * 3 + 3), i * 10); f.set(S.nrm.subarray(i * 3, i * 3 + 3), i * 10 + 3); f.set(S.col.subarray(i * 4, i * 4 + 4), i * 10 + 6); }
        gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, S.gl);
      gl.enableVertexAttribArray(loc3v.aPos); gl.vertexAttribPointer(loc3v.aPos, 3, gl.FLOAT, false, 40, 0);
      gl.enableVertexAttribArray(loc3v.aNrm); gl.vertexAttribPointer(loc3v.aNrm, 3, gl.FLOAT, false, 40, 12);
      gl.enableVertexAttribArray(loc3v.aCol); gl.vertexAttribPointer(loc3v.aCol, 4, gl.FLOAT, false, 40, 24);
      gl.uniform4f(loc3v.uPart, part.x || 0, part.y || 0, part.z || 0, part.yaw || 0); if (part.lift !== undefined) gl.uniform1f(loc3v.uLift, (o.lift || 0) + part.lift);
      gl.uniform1f(loc3v.uPt, Math.max(1.5, sc * RS / S.D * 1.9));   // (big enough to close the gaps between voxels seen at an angle)
      gl.uniform1f(loc3v.uOut, pass ? 0 : 1);
      gl.drawArrays(gl.POINTS, 0, S.n);
      R.voxPts = (R.voxPts || 0) + S.n;
    }
    for (const n of ['aPos', 'aNrm', 'aCol']) gl.disableVertexAttribArray(loc3v[n]);
    gl.depthMask(false); gl.enable(gl.BLEND);
    if (!useDepth) gl.disable(gl.DEPTH_TEST);
  }
  function drawRec(useDepth) {
    gl.useProgram(P2); gl.viewport(0, 0, fpx(FW), fpx(FH));
    if (useDepth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false); gl.enable(gl.BLEND);
    gl.uniform2f(loc2.uSize, FW, FH); gl.uniform1i(loc2.uTex, 0); gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const a of atlases) if (a.used) {   // this frame's bits, uploaded once
      if (!a.t) { a.t = gl.createTexture(); whiteAt.set(a.t, [(ATLAS - 0.5) / ATLAS, 0.5 / ATLAS]); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, ATLAS, ATLAS); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      const uh = Math.min(ATLAS, a.h || ATLAS);   // (stage 5: only the rows in use, not the whole 1024 px square)
      gl.bindTexture(gl.TEXTURE_2D, a.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ATLAS, uh, gl.RGBA, gl.UNSIGNED_BYTE, a.c);
      R.bitRows = (R.bitRows || 0) + uh;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    nrmSpend = 0;
    // Where each quad's picture is: an atlas (with its normal map), a texture of its own, or this frame's bits.
    let prev = null;
    if (useDepth) R.ufxTeams = [0, 0, 0, 0, 0, 0, 0, 0];   // (units' own pictures drawn this frame, by team: tests)
    for (const r of rec) {
      if (r.x && useDepth && !(r.x.edge & 4)) R.ufxTeams[r.x.team & 7]++;
      if (r.col && prev && whiteAt.has(prev.tex) && !prev.s) { const w2 = whiteAt.get(prev.tex); r.tex = prev.tex; r.ntex = prev.ntex; r.u0 = r.u1 = w2[0]; r.v0 = r.v1 = w2[1]; prev = r; continue; }
      prev = r;
      if (r.atlas !== undefined) { r.tex = atlases[r.atlas].t; continue; }
      if (r.col) { if (!R.white) { R.white = texFrom(null); gl.bindTexture(gl.TEXTURE_2D, R.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); } r.tex = R.white; continue; }
      const e = atlasFor(r.img);
      if (capImgs && e) capImgs.add(r.img);
      if (e) {
        withNormal(r.img, e);
        const iw = r.img.width, ih = r.img.height;
        r.tex = atl[e.a].t; r.ntex = atl[e.a].n;
        r.u0 = (e.x + r.u0 * iw) / ATL; r.u1 = (e.x + r.u1 * iw) / ATL; r.v0 = (e.y + r.v0 * ih) / ATL; r.v1 = (e.y + r.v1 * ih) / ATL;
        const Q = r.q;
        if (r.x && (r.x.edge & 1) && Q[1] === Q[3] && Q[0] === Q[4] && r.u1 > r.u0) {   // a unit's edge: one texel more all round (atlasFor keeps that ring clear)
          const dx = (Q[2] - Q[0]) / ((r.u1 - r.u0) * ATL), dy = (Q[5] - Q[1]) / ((r.v1 - r.v0) * ATL);
          r.q = [Q[0] - dx, Q[1] - dy, Q[2] + dx, Q[3] - dy, Q[4] - dx, Q[5] + dy, Q[6] + dx, Q[7] + dy];
          // (the texture range grows by 1/32 texel less than the quad, so a pixel centre lying exactly on the quad's edge still
          // reads inside the clear ring: ?gl=ringprobe found one 3 texels out, HD at zoom 1, before this)
          const G1 = (1 - 1 / 32) / ATL;
          r.u0 -= G1; r.u1 += G1; r.v0 -= G1; r.v1 += G1;
        }
      } else { r.tex = spriteTex(r.img); if (r.x && (r.x.edge & 1)) { const f = r.x.edge & 6, i = r.x.team * 8 + f; r.x = UFX_NOEDGE[i] || (UFX_NOEDGE[i] = { team: r.x.team, edge: f }); } }   // (a texture of its own: nothing clear round it)
    }
    if (useDepth) unitUniforms();
    const calls = drawQuads(rec, true);
    gl.bindSampler(0, null);
    R.calls += calls; R.quads += rec.length;
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }
  // Unit visibility (art.js UNITVIS): set once a frame. Night: the lift is raised so that where no light falls, what the
  // night's darkness leaves of a unit is at least P.night of its daytime brightness (at most 2.2x).
  const UFX_NOEDGE = [], teamC = new Float32Array(24);
  function unitUniforms() {
    const P = typeof UNITVIS !== 'undefined' ? UNITVIS.P : null;
    if (!P) return;
    let lift = P.lum;
    if (P.night > 0 && typeof dayNight === 'function' && G) {
      const n = dayNight(G.t).night, A = n > 0 && typeof nightStyle === 'function' ? nightStyle().a * n : 0;
      if (A > 0) lift = Math.max(lift, Math.min(2.2, P.night / Math.max(0.05, 1 - A)));
    }
    gl.uniform4f(loc2.uU, lift, P.sat, P.tlum, 0); gl.uniform1f(loc2.uUEdge, P.edge); gl.uniform1f(loc2.uProbe, RING_PROBE ? 1 : 0); gl.uniform1f(loc2.uRecon, R.rq.recon && R.v11 ? 1 : 0);
    if (G && G.teams) for (let i = 0; i < 8; i++) { const t = G.teams[i], c = t && t.pal ? t.pal.light : '#ffffff', v = parseInt(c.slice(1), 16); teamC[i * 3] = (v >> 16) / 255; teamC[i * 3 + 1] = ((v >> 8) & 255) / 255; teamC[i * 3 + 2] = (v & 255) / 255; }
    gl.uniform3fv(loc2.uTeamC, teamC);
  }
  // Quads ({ q, u0..v1, d, a, b, tex, ntex, s }) in runs of the same texture, blend and sampling; P2 in use. Returns the calls.
  const VQ = 54;   // floats a quad: 6 corners of position, uv, depth, alpha, colour
  let qbuf = new Float32Array(VQ * 512);
  let vcap = 0;   // (floats vbuf2 holds)
  function drawQuads(list, normals) {
    if (qbuf.length < list.length * VQ) qbuf = new Float32Array(Math.ceil(list.length * 1.5) * VQ);   // (kept from frame to frame)
    const f = qbuf;
    let o = 0;
    for (let j = 0, n = list.length; j < n; j++) {   // (written out in full: a closure per quad cost a good part of this loop)
      const r = list[j], Q = r.q, d = r.d, a = r.a, C = r.col, X = r.x, cr = C ? C[0] : X ? -1 : 1, cg = C ? C[1] : X ? Math.min(7, X.team) : 1, cb = C ? C[2] : X ? X.edge : 1;
      const u0 = r.u0, v0 = r.v0, u1 = r.u1, v1 = r.v1;
      f[o] = Q[0]; f[o + 1] = Q[1]; f[o + 2] = u0; f[o + 3] = v0; f[o + 4] = d; f[o + 5] = a; f[o + 6] = cr; f[o + 7] = cg; f[o + 8] = cb;
      f[o + 9] = Q[2]; f[o + 10] = Q[3]; f[o + 11] = u1; f[o + 12] = v0; f[o + 13] = d; f[o + 14] = a; f[o + 15] = cr; f[o + 16] = cg; f[o + 17] = cb;
      f[o + 18] = Q[4]; f[o + 19] = Q[5]; f[o + 20] = u0; f[o + 21] = v1; f[o + 22] = d; f[o + 23] = a; f[o + 24] = cr; f[o + 25] = cg; f[o + 26] = cb;
      f[o + 27] = Q[2]; f[o + 28] = Q[3]; f[o + 29] = u1; f[o + 30] = v0; f[o + 31] = d; f[o + 32] = a; f[o + 33] = cr; f[o + 34] = cg; f[o + 35] = cb;
      f[o + 36] = Q[6]; f[o + 37] = Q[7]; f[o + 38] = u1; f[o + 39] = v1; f[o + 40] = d; f[o + 41] = a; f[o + 42] = cr; f[o + 43] = cg; f[o + 44] = cb;
      f[o + 45] = Q[4]; f[o + 46] = Q[5]; f[o + 47] = u0; f[o + 48] = v1; f[o + 49] = d; f[o + 50] = a; f[o + 51] = cr; f[o + 52] = cg; f[o + 53] = cb;
      o += 54;
    }
    // (the buffer's storage made once and grown, filled with bufferSubData: making it again every call, several times a
    // frame, grew the page's memory; see meshOf)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf2);
    if (vcap < o) { vcap = Math.max(o, f.length); gl.bufferData(gl.ARRAY_BUFFER, vcap * 4, gl.DYNAMIC_DRAW); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f, 0, o);
    for (const n of ['aP', 'aUV', 'aD', 'aA', 'aC']) gl.enableVertexAttribArray(loc2[n]);
    gl.vertexAttribPointer(loc2.aP, 2, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(loc2.aUV, 2, gl.FLOAT, false, 36, 8); gl.vertexAttribPointer(loc2.aD, 1, gl.FLOAT, false, 36, 16); gl.vertexAttribPointer(loc2.aA, 1, gl.FLOAT, false, 36, 20); gl.vertexAttribPointer(loc2.aC, 3, gl.FLOAT, false, 36, 24);
    gl.uniform1i(loc2.uNrm, 1); gl.uniform1f(loc2.uShowN, normals && SHOW_N ? 1 : 0);
    if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    const BF = [[gl.ONE, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE], [gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA], [gl.ONE, gl.ONE_MINUS_SRC_COLOR]];
    let start = 0, calls = 0;
    // Each piece of state set only when it changes from the run before (a few hundred runs a frame in a big battle; most
    // of them differ only in the texture).
    let cS = -1, cB = -2, cO = -1, cN, cHN = -1, cT, cS1 = -1;
    // (the sampler of a run: as before, smooth only where the picture is stretched with smoothing on; V11: 'linear' smooth for
    // every picture, 'mip' smooth from the mip levels where the texture has them (atlas pages, own textures), else smooth)
    const V11S = R.v11 && R.v11filter !== 'nearest';
    if (V11S && R.v11filter === 'mip' && !R.mipS) { R.mipS = gl.createSampler(); gl.samplerParameteri(R.mipS, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.samplerParameteri(R.mipS, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.samplerParameteri(R.mipS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.mipS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    const sampOf = (t, smooth) => (!V11S ? (smooth ? R.linS : null) : R.v11filter === 'mip' && mipTex.has(t) ? R.mipS : R.linS);
    for (let i = 1; i <= list.length; i++) {   // runs of the same texture and blend in one call
      const a = list[start], r = list[i];
      if (r && r.tex === a.tex && r.b === a.b && r.ntex === a.ntex && (r.s | 0) === (a.s | 0)) continue;
      const s1 = a.s ? 1 : 0, ov = a.b === 0 && normals ? 1 : 0, nt = (normals && a.ntex) || R.none, hn = normals && a.ntex ? 1 : 0;
      const sp = sampOf(a.tex, s1); if (sp !== cS) { gl.bindSampler(0, sp); cS = sp; }
      if (V11S) { const sp1 = sampOf(nt, 1); if (sp1 !== cS1) { gl.bindSampler(1, sp1); cS1 = sp1; } }
      if (a.b >= 0 && a.b !== cB) { gl.blendFunc(BF[a.b][0], BF[a.b][1]); cB = a.b; }   // (-1: the blend set by the caller)
      if (ov !== cO) { gl.uniform1f(loc2.uOver, ov); cO = ov; }
      if (nt !== cN) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, nt); gl.activeTexture(gl.TEXTURE0); cN = nt; }
      if (hn !== cHN) { gl.uniform1f(loc2.uHasN, hn); cHN = hn; }
      if (a.tex !== cT) { gl.bindTexture(gl.TEXTURE_2D, a.tex); cT = a.tex; }
      gl.drawArrays(gl.TRIANGLES, start * 6, (i - start) * 6); calls++;
      start = i;
    }
    gl.bindSampler(0, null); if (V11S) gl.bindSampler(1, null);
    return calls;
  }
  // ---- Stage 4: the light pass -------------------------------------------------------------------------------------
  // The ground and the pictures are drawn into the scene's framebuffer: its colour, and a second layer with the pictures'
  // normals (from the normal atlases; none on the ground and on pictures not from a voxel model). The light pass then
  // draws the scene into the canvas lit as the 2D renderer lit the screen after it (look.js drawLook: the map's mood,
  // the low sun's gradient, haze, cloud shadows, the shade with holes where things glow, the glow, the pools, the
  // vignette; art.js drawNight: dusk's amber, the darkness with holes, the warm light), from the same light lists
  // (lookDayLights, nightLights), splatted into half-size buffers with the same pictures as in 2D:
  //   0 holes (red: drawLook's shade, green: the night's darkness: each light takes its share away, as destination-out),
  //   1 glow (MAX: each spot as bright as its brightest light, so overlapping blasts never pile up into white: owner),
  //   2 the night's warm light (added), 3 the pools' colour by day (screened).
  // New with WebGL: where a picture has a normal map, its side facing a light gets more of it and its far side less: the
  // light's direction at a pixel is read from the slope of the light buffers (brighter toward the light), and the light
  // it gets is scaled by how much the surface faces that way (GLR.nrmK: how strongly; 0 lights flat, as 2D; ?gl=flatlight). Defences give off no light (the lists).
  // Then what goes over the light (lamps, beacons, navigation lights, searchlights, the pools by night, the storm's
  // darkening, rain and snow, lightning) is recorded through the same stand-in (L.over) and drawn on top.
  R.nrmK = /[?&]gl=flatlight\b/.test(q) ? 0 : 0.85;
  R.nightSpr = +((q.match(/[?&]nightspr=([0-9.]+)/) || [])[1] || 1); R.nightMul = /[?&]nightmul=1\b/.test(q) ? 1 : 0;   // (night study: FS3)
  let SC = null, LB = null, P3 = null, loc3 = null, tri = null, cloudT = null;
  function sceneFb(w, h) {
    if (!SC || SC.w !== w || SC.h !== h) {
      if (SC) { gl.deleteTexture(SC.c); gl.deleteTexture(SC.n); gl.deleteRenderbuffer(SC.d); gl.deleteFramebuffer(SC.f); }
      const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      SC = { w, h, c: mk(), n: mk(), d: gl.createRenderbuffer(), f: gl.createFramebuffer() }; R.up.fb++;
      gl.bindRenderbuffer(gl.RENDERBUFFER, SC.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, SC.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, SC.c, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, SC.n, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, SC.d);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, SC.f); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  function lightBufs(w, h) {
    if (LB && LB.w === w && LB.h === h) return LB;
    if (LB) for (const b of LB.b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
    R.up.fb++; LB = { w, h, b: [0, 1, 2, 3].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);   // (stretched up smoothly, as in 2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f };
    }) };
    return LB;
  }
  const VS3 = `#version 300 es
in vec2 aQ; void main() { gl_Position = vec4(aQ, 0.0, 1.0); }`;
  const FS3 = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D uScene, uNrm, uSh, uGlow, uWarm, uPool, uCloud;
uniform vec2 uSize, uOrg, uCam, uScr, uHalf;
uniform float uLook, uSat, uGlowK, uCloudK, uWarmK, uNight, uT, uNrmK;
uniform float uSunK, uSunSt, uGroundSt, uHD, uHS, uAmb, uRS, uHollow, uHollowR; uniform vec3 uBakeL, uSunL, uSunC; uniform vec2 uRot, uSunG;
uniform vec3 uGrade; uniform vec4 uNightC; uniform vec4 uSun, uShade, uHaze, uTint, uVig;
uniform vec2 uNightSpr;   // (the night study: ?nightspr, ?nightmul)
float sl(float b, float s) { float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b); }
float lightAt(vec2 uv) { vec4 h = texture(uSh, uv); return (1.0 - h.r) + (1.0 - h.g) + dot(texture(uGlow, uv).rgb + texture(uWarm, uv).rgb, vec3(0.333)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize, P = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uRS;   // (P: view pixels)
  vec3 c = texture(uScene, uv).rgb;
  float nf = 1.0;   // how much this pixel's surface faces the light here (1: flat, as 2D)
  vec4 nn = texture(uNrm, uv);
  if (uSunK > 0.0 && nn.a > 0.5 && nn.r + nn.g > 0.01) {   // (rg 0: a picture with no normal map, left as it is)   // (stage 5) the sun where it is now, not where the pictures and the ground were lit from
    vec2 sq = nn.rg / nn.a * 2.0 - 1.0; float bz = nn.b / nn.a; vec3 sn = vec3(sq, sqrt(max(0.0, 1.0 - dot(sq, sq))));
    if (bz < 0.5 / 255.0) {   // the ground: art.js groundPixels' hill shading, from its slope (the drawn one, back to the world's axes)
      vec2 nw = vec2(sn.x * uRot.x + sn.y * uRot.y, -sn.x * uRot.y + sn.y * uRot.x), gr = -nw / (max(sn.z, 0.2) * uHD);
      float lo = -0.45 - 0.12 * (uHS - 1.0), hi = 0.4 + 0.1 * (uHS - 1.0);
      float l0 = clamp(dot(gr, vec2(0.937, -0.351)) * 4.2 * uHS, lo, hi), l1 = clamp(dot(gr, uSunG) * 4.2 * uHS * uGroundSt, lo, hi);
      c *= (1.0 + l1 * (l1 > 0.0 ? uSunC : vec3(1.0))) / (1.0 + l0);
      // The hills' shape (RA2 look): how the slope bends here, from the ground's normals a little way off on each side.
      // Hollows, valley floors and the feet of slopes (the normals turning toward each other) in a soft shade, as the sky
      // reaches less of them; crests and ridges (turning apart) a touch brighter. Only between ground pixels.
      if (uHollow > 0.0) {
        vec2 e = uHollowR * uRS / uSize;
        vec4 a = texture(uNrm, uv + vec2(e.x, 0.0)), b = texture(uNrm, uv - vec2(e.x, 0.0)), u2 = texture(uNrm, uv + vec2(0.0, e.y)), d2 = texture(uNrm, uv - vec2(0.0, e.y));
        if (a.a > 0.5 && b.a > 0.5 && u2.a > 0.5 && d2.a > 0.5 && a.b + b.b + u2.b + d2.b < 0.002) {
          float nx = (a.r / a.a - b.r / b.a) * 2.0, ny = (d2.g / d2.a - u2.g / u2.a) * 2.0;   // (y: toward the camera, down the screen)
          float dv = nx + ny;
          c *= 1.0 + clamp(dv * uHollow, -0.3, 0.1) * (dv < 0.0 ? 1.0 : 0.6);
        }
      }
    } else if (bz > 1.5 / 255.0) {   // a voxel picture: voxel.js renderVox's light (0.5 + 0.68 x the sun on it), new over old
      c *= (uAmb + 0.68 * uSunSt * max(0.0, dot(sn, uSunL)) * uSunC) / (0.5 + 0.68 * max(0.0, dot(sn, uBakeL)));
    }
    c = min(c, 1.0);
  }
  vec2 nxy = nn.a > 0.5 ? nn.rg / nn.a * 2.0 - 1.0 : vec2(0.0);
  if (uNrmK > 0.0 && nn.a > 0.5 && nn.r + nn.g > 0.01 && dot(nxy, nxy) > 0.0004) {   // (flat ground and tops: lit as 2D, no lookups)
    vec3 n = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
    vec2 d = 2.0 / uHalf;
    vec2 g = vec2(lightAt(uv + vec2(d.x, 0.0)) - lightAt(uv - vec2(d.x, 0.0)), lightAt(uv - vec2(0.0, d.y)) - lightAt(uv + vec2(0.0, d.y)));   // (x right, y toward the camera: down the view)
    // Sides facing the light brighter, sides turned away darker, as much as the light has a clear direction here (the
    // slope's steepness) and less on tops (facing up): on average as bright as 2D, so the pictures keep their colours.
    bool ground = nn.b < 0.002 * nn.a;   // (blue: the pictures' height, 2/255 and up, or 1/255 a glowing part; the ground's 0)
    float m = length(g), w = m > 1e-4 ? smoothstep(0.0, 0.05, m) * (ground ? 1.0 : 1.0 - 0.6 * n.z) : 0.0;
    float f = m > 1e-4 ? dot(n.xy, g / m) : 0.0;
    if (ground) f = clamp(f * 3.0, -1.0, 1.0);   // (the hills are gentle: their slopes facing a light catch it as a wall would)
    nf = 1.0 + uNrmK * w * (f > 0.0 ? 0.75 * f : 0.3 * f);   // (turned away: only a little darker, so a blast's glow is not lost on what stands round it)
  }
  vec2 s = (P + uOrg - uCam) / uScr;   // where on the screen (0..1)
  if (uLook > 0.5) {   // look.js drawLook
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), uSat);
    c *= uGrade;
    vec2 D = vec2(0.8, 1.2) * uScr; float t = clamp(dot(s * uScr, D) / dot(D, D), 0.0, 1.0);
    vec4 sg = t < 0.45 ? vec4(uSun.rgb, uSun.a * (1.0 - t / 0.45)) : vec4(uShade.rgb, uShade.a * (t - 0.45) / 0.55);
    c = mix(c, vec3(sl(c.r, sg.r), sl(c.g, sg.g), sl(c.b, sg.b)), sg.a);
    if (uHaze.a > 0.005) { float a = uHaze.a * mix(1.0, 0.35, clamp(s.y, 0.0, 1.0)); c = mix(c, c + uHaze.rgb - c * uHaze.rgb, a); }
    if (uCloudK > 0.0) { vec2 X = P + uOrg; c = mix(c, c * texture(uCloud, vec2((X.x - uT * 9.0) / 7.0, (X.y - uT * 3.5) / 5.25) / 256.0).rgb, uCloudK); }
    float lit = clamp((1.0 - texture(uSh, uv).r) * nf, 0.0, 1.0);
    c = mix(c, uTint.rgb, uTint.a * (1.0 - lit));
    c = min(c + texture(uGlow, uv).rgb * uGlowK * nf, 1.0);
    vec3 pl = min(texture(uPool, uv).rgb * nf, 1.0); c = c + pl - c * pl;
    vec2 q = (s - 0.5) * uScr; float r0 = min(uScr.x, uScr.y) * 0.35, r1 = length(uScr) * 0.6;
    c = mix(c, uVig.rgb, uVig.a * clamp((length(q) - r0) / (r1 - r0), 0.0, 1.0));
  }
  if (uWarmK > 0.0) c = mix(c, c * vec3(1.0, 0.6667, 0.4314), uWarmK);   // art.js drawNight: dusk and dawn
  // spr: a unit's or structure's picture here (one with a normal map: its blue is its height, 2/255 and up; the ground's 0,
  // pictures without normals (effects, the HUD) rg 0). Kept in the lit frame's alpha for present's filter (R.vf).
  float spr = nn.a > 0.5 && nn.r + nn.g > 0.01 && nn.b > 1.5 / 255.0 * nn.a ? 1.0 : 0.0;
  if (uNight > 0.0) {
    float lit = clamp((1.0 - texture(uSh, uv).g) * nf, 0.0, 1.0), na = uNightC.a * uNight * (1.0 - lit);
    // (night readability study, developers only: ?nightspr=<share> darkens pictures by that share of the ground's darkness;
    // ?nightmul=1 darkens them by multiplying toward the night's colour, which keeps their own contrast, not by mixing
    // toward it, which flattens it. Both off: the night as it is.)
    if (spr > 0.5) na *= uNightSpr.x;
    if (spr > 0.5 && uNightSpr.y > 0.5) c *= mix(vec3(1.0), uNightC.rgb / max(max(uNightC.r, uNightC.g), uNightC.b), na) * (1.0 - 0.55 * na);
    else c = mix(c, uNightC.rgb, na);
    c = min(c + texture(uWarm, uv).rgb * nf, 1.0);
  }
  o = vec4(clamp(c, 0.0, 1.0), spr);
}`;
  function init3() {
    const mk = (t, src) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    P3 = gl.createProgram(); gl.attachShader(P3, mk(gl.VERTEX_SHADER, VS3)); gl.attachShader(P3, mk(gl.FRAGMENT_SHADER, FS3)); gl.linkProgram(P3);
    if (!gl.getProgramParameter(P3, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P3));
    loc3 = { aQ: gl.getAttribLocation(P3, 'aQ') };
    for (const n of ['uScene', 'uNrm', 'uSh', 'uGlow', 'uWarm', 'uPool', 'uCloud', 'uSize', 'uRS', 'uOrg', 'uCam', 'uScr', 'uHalf', 'uLook', 'uSat', 'uGlowK', 'uCloudK', 'uWarmK', 'uNight', 'uT', 'uNrmK', 'uGrade', 'uSun', 'uShade', 'uHaze', 'uTint', 'uVig', 'uSunK', 'uSunSt', 'uGroundSt', 'uHD', 'uHS', 'uBakeL', 'uSunL', 'uRot', 'uSunG', 'uAmb', 'uSunC', 'uNightC', 'uHollow', 'uHollowR']) loc3[n] = gl.getUniformLocation(P3, n);
    tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }
  // Soft pictures (lights) into a light buffer: [picture, view x, view y, w, h, alpha]; the blend set by the caller.
  function splat(list, L, hw, hh, sc) {
    if (!list.length) return;
    const quads = [];
    for (const [img, x, y, w, h, a] of list) {
      const X = (x - L.vx) * sc, Y = (y - L.vy) * sc, W2 = w * sc, H2 = h * sc;
      if (X > hw || Y > hh || X + W2 < 0 || Y + H2 < 0 || a <= 0) continue;
      quads.push({ q: [X, Y, X + W2, Y, X, Y + H2, X + W2, Y + H2], u0: 0, v0: 0, u1: 1, v1: 1, d: 0, a: Math.min(1, a), b: -1, tex: spriteTex(img), s: 1 });
    }
    const by = new Map(); for (const r of quads) { const l = by.get(r.tex); if (l) l.push(r); else by.set(r.tex, [r]); }   // (every blend used here is order-free: grouped by picture)
    quads.length = 0; for (const l of by.values()) quads.push(...l);
    gl.uniform2f(loc2.uSize, hw, hh);
    R.lightQuads += quads.length;
    if (quads.length) R.calls += drawQuads(quads, false);
  }
  // (stage 5) The sun over the day on the maps with day and night (art.js dayNight's day: DAY_LEN, DAY_START): it comes
  // round from one side in the morning to the other in the evening (up to SUN_SWING radians either side of where the
  // pictures and the hills were lit from, at noon: no change then, and never so far that the cast shadows, which stay
  // where they were baked, look wrong), lower and so raking at dawn and dusk; at night only a moon from the baked side.
  // Maps without day and night keep the baked sun (no change). ?gl=nosun: off.
  const SUN_SWING = 1.2, MOON = 0.45;
  R.sun = !/[?&]gl=nosun\b/.test(q);
  function sunNow(t) {
    const p = dayPhase(t), h = Math.sin((p - 0.25) * Math.PI * 2);
    const day = Math.max(0, Math.min(1, (h + 0.05) / 0.35)), sm = day * day * (3 - 2 * day);
    const th = Math.max(-SUN_SWING, Math.min(SUN_SWING, (p - 0.5) * 4)) * sm, e = Math.max(0, Math.min(1, h)) * sm + (1 - sm);
    const ct = Math.cos(th), st2 = Math.sin(th), lx = LIGHT[0] * ct - LIGHT[1] * st2, ly = LIGHT[0] * st2 + LIGHT[1] * ct;
    const k = 1 + (1 - e) * 2, ll = Math.hypot(lx * k, ly * k, LIGHT[2]);   // (low sun: more of it from the side)
    const gx = 0.937 * ct - (-0.351) * st2, gy = 0.937 * st2 + (-0.351) * ct;
    const low = (1 - e) * sm;   // (a low sun: less light from the sky round it, and warmer)
    return { l: [lx * k / ll, ly * k / ll, LIGHT[2] / ll], g: [gx, gy], st: sm + (1 - sm) * MOON, gst: (sm * (1 + (1 - e) * 0.8)) + (1 - sm) * MOON, th, e,
      amb: 0.5 - 0.1 * low, col: [1 + 0.1 * low, 1 - 0.03 * low, 1 - 0.16 * low] };
  }
  R.sunNow = sunNow;
  function lightPass(L) {
    if (!P3) init3();
    const W = FW, H = FH, LS = R.lightScale = R.lite ? 0.25 : 0.5, hw = Math.max(1, Math.round(W * LS)), hh = Math.max(1, Math.round(H * LS)), B = lightBufs(hw, hh);
    const dnMap = !!(L && G && typeof MAPS !== 'undefined' && MAPS[validMap(G.mapId)].daynight), DN = dnMap ? dayNight(G.t) : { night: 0, warm: 0 };
    const look = !!(L && typeof LOOK !== 'undefined' && LOOK.light && (!dnMap || LOOK.mood) && typeof lookDayLights === 'function');
    const nightArg = dnMap ? DN.night : undefined, dn = nightArg === undefined ? 1 : 1 - nightArg, nightOn = !!L && dnMap && DN.night >= 0.01;
    const M = look ? lookMood(G.t) : null, dayL = look ? lookDayLights(L.vx, L.vy, W, H, nightArg) : [], nL = nightOn ? nightLights(L.vx, L.vy, W, H, DN.night) : [];
    R.lights = dayL.length + nL.length; R.lightQuads = 0;
    gl.useProgram(P2); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.viewport(0, 0, hw, hh);
    const Lp = look ? lookPics : null, sc = 0.5 * hw / Math.max(1, W / 2);
    const to = (i, r, g2, b2, a2) => { gl.bindFramebuffer(gl.FRAMEBUFFER, B.b[i].f); gl.clearColor(r, g2, b2, a2); gl.clear(gl.COLOR_BUFFER_BIT); };
    // 0: holes (red: drawLook's shade; green: the night), each light keeping (1 - its share): dst x (1 - src alpha)
    to(0, 1, 1, 1, 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, false, false, false);
    splat(dayL.map(([x, y, r, a, , f]) => [Lp.hole, x - r, y - r * f, r * 2, r * 2 * f, a]), L, hw, hh, sc);
    gl.colorMask(false, true, false, false);
    if (nightOn) { const lp = nightLightPic(); splat(nL.map(([x, y, r, a]) => [lp, x - r, y - r, r * 2, r * 2, Math.min(1, a * (0.92 + Math.random() * 0.08))]), L, hw, hh, sc); }
    gl.colorMask(true, true, true, true);
    // 1: the glow, each spot as bright as its brightest light
    to(1, 0, 0, 0, 0); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    splat(dayL.map(([x, y, r, a, col, f]) => { const rr = col[0] === 'p' ? r : r * 0.75; return [Lp[col], x - rr, y - rr * f, rr * 2, rr * 2 * f, a]; }), L, hw, hh, sc);
    gl.blendEquation(gl.FUNC_ADD);
    // 2: the night's warm light, added
    to(2, 0, 0, 0, 0); gl.blendFunc(gl.ONE, gl.ONE);
    if (nightOn) { const gp = (typeof lampGlowPic !== 'undefined' && lampGlowPic) || nightLightPic(); splat(nL.filter((l) => l[4]).map(([x, y, r, a]) => [gp, x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2, Math.min(1, 0.12 * nightStyle().glow * a * DN.night)]), L, hw, hh, sc); }
    // 3: the pools' colour by day, screened
    to(3, 0, 0, 0, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    splat(dayL.filter((l) => l[4][0] === 'p').map(([x, y, r, a, col, f]) => [Lp[col], x - r, y - r * f, r * 2, r * 2 * f, a * POOL_DAY]), L, hw, hh, sc);
    // The scene, lit, into the canvas.
    litFb(fpx(W), fpx(H)); gl.viewport(0, 0, fpx(W), fpx(H)); gl.disable(gl.BLEND);
    gl.useProgram(P3);
    const bind = (u, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc3[u], i); };
    if (look && !cloudT && typeof cloudShadowPic === 'function') cloudT = texFrom(cloudShadowPic(), true);
    bind('uScene', SC.c, 0); bind('uNrm', SC.n, 1); bind('uSh', B.b[0].t, 2); bind('uGlow', B.b[1].t, 3); bind('uWarm', B.b[2].t, 4); bind('uPool', B.b[3].t, 5); bind('uCloud', cloudT || R.none, 6);
    gl.uniform2f(loc3.uSize, fpx(W), fpx(H)); gl.uniform1f(loc3.uRS, RS); gl.uniform2f(loc3.uHalf, hw, hh);
    gl.uniform2f(loc3.uOrg, L ? L.vx : 0, L ? L.vy : 0); gl.uniform2f(loc3.uCam, L ? L.cam[0] : 0, L ? L.cam[1] : 0); gl.uniform2f(loc3.uScr, L ? L.sw : W, L ? L.sh : H);
    gl.uniform1f(loc3.uLook, look ? 1 : 0); gl.uniform1f(loc3.uT, G ? G.t : 0); gl.uniform1f(loc3.uNrmK, L && !R.lite ? R.nrmK : 0);
    const SUN = L && dnMap && R.sun ? sunNow(G.t) : null;
    gl.uniform1f(loc3.uSunK, SUN ? 1 : 0);
    if (SUN) {
      gl.uniform1f(loc3.uSunSt, SUN.st); gl.uniform1f(loc3.uGroundSt, SUN.gst); gl.uniform3f(loc3.uBakeL, ...LIGHT); gl.uniform3f(loc3.uSunL, ...SUN.l);
      gl.uniform2f(loc3.uSunG, ...SUN.g); gl.uniform2f(loc3.uRot, VIEW.c, VIEW.s); gl.uniform1f(loc3.uAmb, SUN.amb); gl.uniform3f(loc3.uSunC, ...SUN.col);
      if (typeof hillDrawSync === 'function') hillDrawSync(); gl.uniform1f(loc3.uHD, typeof HILL_DRAW !== 'undefined' ? HILL_DRAW : 1); gl.uniform1f(loc3.uHollow, HOLLOW.k); gl.uniform1f(loc3.uHollowR, HOLLOW.r); gl.uniform1f(loc3.uHS, typeof HILL_SHADE !== 'undefined' ? HILL_SHADE : 1);
    }
    gl.uniform1f(loc3.uWarmK, L && DN.warm > 0.01 ? 0.32 * DN.warm : 0); gl.uniform1f(loc3.uNight, nightOn ? DN.night : 0);
    { const NS = nightStyle(); gl.uniform4f(loc3.uNightC, NS.c[0] / 255, NS.c[1] / 255, NS.c[2] / 255, NS.a); if (!('uNightSpr' in loc3)) loc3.uNightSpr = gl.getUniformLocation(P3, 'uNightSpr'); gl.uniform2f(loc3.uNightSpr, R.nightSpr, R.nightMul); }
    if (look) {
      const c4 = (c, m) => [c[0] / 255, c[1] / 255, c[2] / 255, c[3] * m];
      gl.uniform1f(loc3.uSat, M.sat * (M.sat < 0 ? 1 : dn)); gl.uniform3f(loc3.uGrade, ...M.grade.map((c) => Math.round(255 - (255 - c) * dn) / 255));
      gl.uniform4f(loc3.uSun, ...c4(M.sun, dn)); gl.uniform4f(loc3.uShade, ...c4(M.shade, dn)); gl.uniform4f(loc3.uHaze, ...c4(M.haze, dn));
      gl.uniform4f(loc3.uTint, ...c4(M.tint, dn)); gl.uniform4f(loc3.uVig, ...c4(M.vig, dn));
      gl.uniform1f(loc3.uGlowK, 0.3 * (0.5 + 0.5 * dn)); const ck = dn * (M.cloud === undefined ? 1 : M.cloud); gl.uniform1f(loc3.uCloudK, ck > 0.02 ? ck : 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.enableVertexAttribArray(loc3.aQ); gl.vertexAttribPointer(loc3.aQ, 2, gl.FLOAT, false, 8, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); R.calls++;
    gl.activeTexture(gl.TEXTURE0);
  }
  // The lit frame (the view's size), then put on the screen by present.
  let LIT = null, P4 = null, loc4 = null;
  function litFb(w, h) {
    if (!LIT || LIT.w !== w || LIT.h !== h) {
      if (LIT) { gl.deleteTexture(LIT.t); gl.deleteFramebuffer(LIT.f); }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      LIT = { w, h, t, f }; R.up.fb++;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, LIT.f);
  }
  const VS4 = `#version 300 es
in vec2 aQ; uniform vec4 uRect; uniform vec2 uScreen; out vec2 vUV;
void main() { vec2 p = uRect.xy + aQ * uRect.zw; vUV = vec2(aQ.x, 1.0 - aQ.y); gl_Position = vec4(p.x / uScreen.x * 2.0 - 1.0, 1.0 - p.y / uScreen.y * 2.0, 0.0, 1.0); }`;
  // The filter of this last stretch (RA2 build, owner 2026-11-29: "sharper hybrid texture filtering that preserves fine
  // sprite details without excessive pixelation or shimmering ... Do not globally sharpen the terrain or UI"), R.vf:
  //  'hybrid' (default with HD): the frame's alpha marks the pictures of units and structures (the light pass). Made
  //    larger (zoomed in past the frame's own pixels): those are drawn "sharp bilinear", each frame pixel flat with a
  //    one-screen-pixel blend to the next (crisp, no stair steps, no shimmer as the camera moves); everything else smooth,
  //    as before. Made smaller (the usual zoom on a phone or a computer): everything averaged over the screen pixel's
  //    whole footprint (a box from four smooth taps: no skipped frame pixels, no shimmer), and the pictures given back
  //    the contrast the averaging takes (a light unsharp mask against the four neighbouring footprints, held within their
  //    range so no halo goes past what is there; uSharp, ?vfs=). The ground and the HUD are not sharpened.
  //  'linear': one smooth tap (as before; ?vf=linear), 'nearest': blocks (?vf=nearest), both for comparing.
  // With the legacy 1x frame (?hd=0) nothing changes (smooth only zoomed out, as the 2D way).
  R.vf = ((q.match(/[?&]vf=(hybrid|linear|nearest)\b/) || [])[1]) || 'hybrid';
  R.vfs = +((q.match(/[?&]vfs=([0-9.]+)/) || [])[1] || 0.5);
  const FS4 = `#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uLit; uniform vec2 uTS; uniform float uK, uMode, uSharp;
vec4 at(vec2 p) { return texture(uLit, p / uTS); }   // (p: frame px; the smooth sampler is bound)
vec4 box(vec2 p, float h) { return 0.25 * (at(p + vec2(-h, -h)) + at(p + vec2(h, -h)) + at(p + vec2(-h, h)) + at(p + vec2(h, h))); }
void main() {
  if (uMode < 0.5) { o = texture(uLit, vUV); return; }
  vec2 p = vUV * uTS;
  if (uMode > 1.5) { o = texelFetch(uLit, ivec2(clamp(p, vec2(0.0), uTS - 1.0)), 0); return; }
  float spr = texelFetch(uLit, ivec2(clamp(p, vec2(0.0), uTS - 1.0)), 0).a;
  if (uK >= 1.0) {
    if (spr < 0.5) { o = at(p); return; }
    vec2 f = p - 0.5, i = floor(f), t = clamp((f - i - 0.5) * uK + 0.5, 0.0, 1.0);
    o = at(i + 0.5 + t); return;
  }
  float fp = 1.0 / uK, h = 0.25 * fp;
  vec4 c = box(p, h);
  if (spr > 0.5 && uSharp > 0.0) {
    vec4 a = box(p + vec2(fp, 0.0), h), b = box(p - vec2(fp, 0.0), h), d = box(p + vec2(0.0, fp), h), e = box(p - vec2(0.0, fp), h);
    vec3 lo = min(min(min(a.rgb, b.rgb), min(d.rgb, e.rgb)), c.rgb), hi = max(max(max(a.rgb, b.rgb), max(d.rgb, e.rgb)), c.rgb);
    c.rgb = clamp(c.rgb + uSharp * (c.rgb - 0.25 * (a.rgb + b.rgb + d.rgb + e.rgb)), lo, hi);
  }
  o = c;
}`;
  // The lit frame onto the screen (ui.js, where the 2D way puts the view on the screen): its rectangle on the canvas (x,
  // y, w, h in canvas px, the camera's offset and shake included), smoothed when zoomed out, as the 2D way. The page's
  // canvas (#game) is cleared over it and keeps the HUD bits.
  R.present = (game, x, y, w, h, smooth) => {
    if (failed || !LIT) return false;
    try {
      if (!P4) {
        const mk = (t, src) => { const sh = gl.createShader(t); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
        P4 = gl.createProgram(); gl.attachShader(P4, mk(gl.VERTEX_SHADER, VS4)); gl.attachShader(P4, mk(gl.FRAGMENT_SHADER, FS4)); gl.linkProgram(P4);
        if (!gl.getProgramParameter(P4, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P4));
        loc4 = { aQ: gl.getAttribLocation(P4, 'aQ') };
        for (const n of ['uRect', 'uScreen', 'uLit', 'uTS', 'uK', 'uMode', 'uSharp']) loc4[n] = gl.getUniformLocation(P4, n);
        R.unit = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, R.unit); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
      }
      if (cv.width !== game.width || cv.height !== game.height) { cv.width = game.width; cv.height = game.height; }
      if (cv.style.width !== game.style.width || cv.style.height !== game.style.height) { cv.style.width = game.style.width; cv.style.height = game.style.height; }
      if (cv.style.display) cv.style.display = '';
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(P4);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, LIT.t); gl.uniform1i(loc4.uLit, 0);
      if (!R.linS) { R.linS = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(R.linS, k, gl.LINEAR); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(R.linS, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      const one = R.v11 && Math.abs(w - LIT.w) <= 1 && Math.abs(h - LIT.h) <= 1;   // (V11: the frame is the screen's size: 1:1, no filtering)
      if (one) { w = LIT.w; h = LIT.h; }
      gl.bindSampler(0, !one && (smooth || RS > 1 || R.rq.smooth) ? R.linS : null);   // (V13 cand smooth: a stepped-down frame too)   // (HD: the frame is finer than the view; always smooth)
      R.present11 = one;
      gl.uniform4f(loc4.uRect, x, y, w, h); gl.uniform2f(loc4.uScreen, cv.width, cv.height);
      gl.uniform2f(loc4.uTS, LIT.w, LIT.h); gl.uniform1f(loc4.uK, w / LIT.w); gl.uniform1f(loc4.uSharp, R.vfs);
      gl.uniform1f(loc4.uMode, RS > 1 ? (R.vf === 'hybrid' ? 1 : R.vf === 'nearest' ? 2 : 0) : 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, R.unit); gl.enableVertexAttribArray(loc4.aQ); gl.vertexAttribPointer(loc4.aQ, 2, gl.FLOAT, false, 8, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6); R.calls++;
      gl.bindSampler(0, null); sync('wPres');
      if (capReady && capWant) { const w = capWant, imgs = capReady; capWant = null; capReady = null; try { w.resolve(capture(imgs)); } catch (err) { w.reject(err); } }
      try { gpuEnd(); } catch (_) {}
      if (!live) note('drawing ' + cv.width + 'x' + cv.height);
      R.markLive();
      return true;
    } catch (err) { failed = true; lose('present: ' + (err && err.message)); console.warn('WebGL present off:', err); note('present off: ' + (err && err.message)); return false; }
  };
  // The probe (ui.js sets R.probe while the Deploying card is up and for a few seconds after): wait for the GPU after
  // each stage (a 1-pixel read makes the page wait until everything handed over so far is done) and add the ms waited to
  // R.ev (wPre: work from before this frame's drawing, wFlush: the per-frame atlas and picture uploads, wScene: the
  // ground and everything on it, wLight: the light pass, wOver: weather and HUD over the light, wPres: onto the screen).
  // A freeze that shows in none of them happened after the frame was handed over (putting it on the screen).
  const px1 = new Uint8Array(4);
  // The GPU's own time for a frame (match reports, report.js): a timer query from R.ground to the end of R.present, where
  // the browser offers one (EXT_disjoint_timer_query_webgl2; most computers, rarely phones). Read a few frames later,
  // when it is ready: R.gpuMs, the latest frame's ms (null where there is no timer). Results from a frame the GPU was
  // interrupted in (disjoint) are dropped.
  let tq = null, tqOn = null; const tqWait = [];
  R.gpuMs = null;
  function gpuBegin() {
    if (tq === null) tq = gl.getExtension('EXT_disjoint_timer_query_webgl2') || false;
    if (!tq) return;
    if (tqOn) gpuEnd();
    for (let i = 0; i < tqWait.length; i++) {
      const q = tqWait[i];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
      const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
      if (!disjoint) R.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q); tqWait.splice(i--, 1);
    }
    if (tqWait.length > 6) return;   // (none read back for a while: skip this frame)
    tqOn = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, tqOn);
  }
  function gpuEnd() { if (!tqOn) return; gl.endQuery(tq.TIME_ELAPSED_EXT); tqWait.push(tqOn); tqOn = null; }
  function sync(k) {
    if (!R.probe || !R.ev) return;
    const a = performance.now();
    try { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); } catch (_) {}
    R.ev[k || 'wPre'] = (R.ev[k || 'wPre'] || 0) + performance.now() - a;
  }
  R.hide = () => { if (cv && !cv.style.display) cv.style.display = 'none'; };   // (a frame drawn the 2D way: the page's canvas covers it all)
  // Lighter light when frames run slow (owner, 2026-11-24, after slow minutes on a desktop: 27 ms frames in the hand-over
  // with little on screen, so the GPU falling behind): R.lite draws the light buffers at a quarter of the frame (instead of
  // a half) and leaves out the sides lit by the normal maps (16 texture reads a pixel). On when frames average over
  // LITE_ON ms for LITE_IN s, off again after LITE_OUT s under LITE_OFF ms; going back in soon after leaving doubles the
  // next wait out (up to 4 minutes), so it does not switch back and forth. ?gl=full: never; ?gl=lite: always.
  const LITE_ON = 24, LITE_OFF = 18, LITE_IN = 2, LITE_OUT = 8;
  const liteQ = /[?&]gl=(full|lite)\b/.exec(q);
  R.lite = !!liteQ && liteQ[1] === 'lite'; R.liteN = 0;
  let liteAt = 0, liteEma = 16, liteSince = 0, liteOut = LITE_OUT, liteLeft = -1e9;
  function liteTick(now) {
    const gap = liteAt ? now - liteAt : 16; liteAt = now;
    if (R.testMs != null) liteEma = R.testMs;   // (tests only, tools/sim/rq-steps.js: the frame time the rules see)
    else { if (liteQ || gap > 250) return; liteEma += (gap - liteEma) * 0.1; }   // (a pause or the app put away: not a slow frame)
    const cap = R.rq.lite30 && typeof window !== 'undefined' && window.__rhFrameCap ? window.__rhFrameCap() : 0;   // (V13 cand lite30: 33 ms while a phone is held at 30 fps)
    const want = R.lite ? liteEma < (cap ? cap * 1.1 : LITE_OFF) : liteEma > (cap ? cap * 1.45 : LITE_ON);
    if (!want) { liteSince = now; return; }
    if (now - liteSince < (R.lite ? liteOut : LITE_IN) * 1000) return;
    R.lite = !R.lite; liteSince = now;
    if (R.lite) { R.liteN++; liteOut = now - liteLeft < 60000 ? Math.min(240, liteOut * 2) : LITE_OUT; } else liteLeft = now;
  }
  // The HD frame steps down when the GPU cannot keep up (owner, 2026-12-02: older work PCs with no graphics card of their
  // own fell to 10-17 fps late in co-op battles with HD on, the GPU at 25-40 ms a frame, against 6-10 ms on the same kind of
  // PC with HD off). With the light already lighter (R.lite), frames still averaging over FR_SLOW ms and, where the browser
  // times the GPU, the GPU over FR_GPU ms, for FR_IN s: RS goes to 1 (a quarter of the pixels) for the rest of the battle.
  // The HD pictures stay (drawn at 1x, still smooth); the next battle starts at HD's frame again. Phones have no GPU timer
  // and run at 30 fps: FR_SLOW_NT (under about 22 fps) for them. Not in a battle's first FR_START s. ?gl=full: never.
  const FR_SLOW = 30, FR_SLOW_NT = 45, FR_GPU = 18, FR_IN = 10, FR_START = 20;
  let rsG = null, fSlow = 0, gpuEma = 0;
  // V13 cand: the stages (R.rq.steps) and the way back up (R.rq.recover): after FR_UP s of frames comfortably under the slow
  // mark (no lighter light; under FR_OK_NT ms a frame, or the GPU timer under FR_GPU_OK), one stage up; falling back within
  // FR_BACK s of a step up doubles the next wait (at most FR_UP_MAX s), so it settles rather than flipping.
  const RS_STEPS = [1, 0.75, 0.5, 0.35, 0], FR_OK_NT = 38, FR_OK = 22, FR_GPU_OK = 11, FR_UP = 20, FR_UP_MAX = 300, FR_BACK = 30;
  let fGood = 0, upWait = FR_UP, upAt = -1e9;
  R.rsLog = [];
  R.rqReset = () => { fGood = 0; upWait = FR_UP; upAt = -1e9; R.rsLog = []; };
  const rsNote = (k, why) => { R.rsK = k; R.rsLog.push({ t: G ? Math.round(G.t) : 0, k, why, ms: +liteEma.toFixed(1) }); if (R.rsLog.length > 30) R.rsLog.shift(); };
  R.forceDown = () => {   // (tests: the emergency step-down now, as frameTick makes it after FR_IN s of slow frames)
    const i = RS_STEPS.indexOf(R.rsK);
    if (R.rq.steps) rsNote(RS_STEPS[Math.min(RS_STEPS.length - 1, i + 1)], 'forced'); else rsNote(0, 'forced');
    R.rsDown = { t: G ? Math.round(G.t) : 0, gpu: +gpuEma.toFixed(1), ms: +liteEma.toFixed(1), forced: true };
  };
  function frameTick(now) {
    if (liteQ || R.rq.hold) return;   // (?gl=full; V13 forced modes: held)
    if (R.gpuMs != null) gpuEma += (R.gpuMs - gpuEma) * 0.05;
    if (!G || G.t < FR_START || G.paused) { fSlow = now; fGood = now; return; }   // (loading and the first seconds run slow anyway)
    if (R.rq.recover && R.rsDown) {
      const good = !R.lite || R.rq.lite30 ? (R.gpuMs != null ? liteEma < FR_OK && gpuEma < FR_GPU_OK : liteEma < FR_OK_NT) : false;
      if (!good || !fGood) fGood = now;
      else if (now - fGood > upWait * 1000) {
        const i = RS_STEPS.indexOf(R.rsK), k = R.rq.steps && i > 0 ? RS_STEPS[i - 1] : 1;
        rsNote(k, 'up'); if (k >= 1) R.rsDown = null; fGood = now; upAt = now; fSlow = now;
        return;
      }
    }
    if (RS <= 1) { fSlow = now; return; }
    const slow = R.lite && (R.gpuMs != null ? liteEma > FR_SLOW && gpuEma > FR_GPU : liteEma > FR_SLOW_NT);
    if (!slow) { fSlow = now; return; }
    if (!fSlow) fSlow = now;
    if (now - fSlow < FR_IN * 1000) return;
    fSlow = now; fGood = now;
    if (R.rq.recover && now - upAt < FR_BACK * 1000) upWait = Math.min(FR_UP_MAX, upWait * 2);
    if (R.rq.steps) { const i = RS_STEPS.indexOf(R.rsK); rsNote(RS_STEPS[Math.min(RS_STEPS.length - 1, Math.max(0, i) + 1)], 'down'); } else rsNote(0, 'down');
    R.rs = RS = R.rq.steps ? Math.max(1, R.rsFull * R.rsK) : 1;
    R.rsDown = { t: G ? Math.round(G.t) : 0, gpu: +gpuEma.toFixed(1), ms: +liteEma.toFixed(1), k: R.rsK };
    try { if (typeof UIBridge === 'object' && UIBridge.tip) UIBridge.tip('Graphics lowered to keep the battle smooth'); } catch (_) {}
  }
  R.listEnd = (v, L) => {
    if (!rec) return;
    try {
      liteTick(performance.now()); frameTick(performance.now());
      R.calls = 0; R.quads = 0; R.bitRows = 0; R.ufxOk = false;
      sync(null);
      const t0 = performance.now();
      flush(); sync('wFlush');
      sceneFb(fpx(FW), fpx(FH)); drawRec(true); sync('wScene');
      const t1 = performance.now();
      lightPass(L || null); sync('wLight');
      const t2 = performance.now();
      R.overQuads = 0;
      if (L && L.over) {   // what goes over the light, recorded the same way, drawn into the lit frame without depth
        const g = R.listBegin(v, true);
        if (g) { L.over(g); flush(); const n = R.quads; gl.colorMask(true, true, true, false); try { drawRec(false); } finally { gl.colorMask(true, true, true, true); } R.overQuads = R.quads - n; }   // (alpha: the sprite mask, left as the light pass made it)
        sync('wOver');
      }
      R.lit = true;   // (ui.js clears the view for the HUD bits and calls present)
      if (capWant && capImgs) { capReady = capImgs; capImgs = null; }   // (captured once present has put the frame on the canvas)
      else if (capWant && !capReady) capImgs = new Set();   // (the next frame's pictures are gathered, then it is captured)
      R.ms = { rec: t1 - t0, light: t2 - t1, over: performance.now() - t2 };   // (CPU time of each part; the GPU's runs after)
    } catch (err) { failed = true; lose('list: ' + (err && err.message)); console.warn('WebGL list off:', err); note('list off: ' + (err && err.message)); }
    rec = null;
  };
  R.off = () => { failed = true; };
  // The render targets' memory now (bytes, perf.js and tests): the scene (colour, normals, depth: 4 bytes a pixel each), the
  // light buffers, the lit frame and the screen's canvas. Textures (atlases, the ground) are not counted here.
  R.targets = () => {
    const sc = SC ? SC.w * SC.h * 12 : 0, lb = LB ? LB.w * LB.h * 4 * LB.b.length : 0, lit = LIT ? LIT.w * LIT.h * 4 : 0, scr = cv ? cv.width * cv.height * 4 : 0;
    return { scene: sc, light: lb, lit, screen: scr, total: sc + lb + lit + scr, frame: SC ? [SC.w, SC.h] : null };
  };
  // diag.js (diagnostics only): what WebGL keeps for the battle: textures by kind, the bits atlases, ground tiles on the GPU.
  // (V12 Phase 2: main's figures, merged into R.diag below with the renderer panel's, so diag.js snapshots carry both)
  R.diagCache = () => {
    let texN = 0, texPx = 0, big = 0;
    for (const t of texOf.values()) { texN++; const w = (t.w || 0) * (t.h || 0); texPx += w; if (w > big) big = w; }
    return { texOf: texN, texOfMB: Math.round(texPx * 4 / 1048576), texOfBiggestMP: Math.round(big / 1e5) / 10, atlases: atlases.length, atlPages: atl ? atl.length : 0, atlEmptied: R.atlEmptied || 0, groundTex: S && S.tex ? S.tex.size : 0, failed: !!failed };
  };
  R.ready = () => !failed && !R.paused && !!G && !!G.ground && !!G.ground.gl;   // (this frame will be drawn by WebGL, as far as can be told before)
  // V11 Phase 2 diagnostics (R.diag, ?diag=1): sizes from the objects themselves; memory is what the textures hold (RGBA8 4
  // bytes a pixel, mip levels a third more), not a measure of the browser's own use (it cannot be read).
  R.diag = () => {
    const MB = (b) => +(b / 1048576).toFixed(1), mipK = (lv) => [1, 1, 1.25, 1.3125][lv] || 1.333;
    const fb = (SC ? SC.w * SC.h * 12 : 0) + (LIT ? LIT.w * LIT.h * 4 : 0) + (LB ? LB.w * LB.h * 16 : 0);
    const pages = atl ? atl.filter(Boolean).length : 0, atlasB = pages * ATL * ATL * 4 * (mipK(ATL_LV) + 1);   // (colour with its levels, normals one level)
    let own = 0; for (const e of texOf.values()) own += e.w * e.h * 4 * (mipTex.has(e.t) ? 1.333 : 1);
    let gnd = 0; if (S && G && G.ground && G.ground.gl) { const T = G.ground.gl.T * (G.ground.K || 1); for (const e of S.tex.values()) gnd += T * T * 4 * (e.d ? 2 : 1); }
    const res = typeof tpackV10Diag === 'function' ? tpackV10Diag() : { MB: 0, tier: 0 };
    // (stage 6: the whole ground resident on the GPU, compressed on phones, and its overlays of marks; V13 Phase 2 pilot)
    const R6 = S && S.res && S.res.state !== 'off' ? S.res : null, resGnd = R6 ? (R6.bytes || 0) + [...R6.over.values()].length * Math.pow(256 * (R6.k || 1), 2) * 4 : 0;
    const d = {
      frame: { w: SC ? SC.w : 0, h: SC ? SC.h : 0, canvas: cv ? [cv.width, cv.height] : null, rs: +RS.toFixed(2), dpr: R.dprNow || 1, zoom: R.zoomNow ? +R.zoomNow.toFixed(2) : null, v11: R.v11, filter: R.v11filter, oneToOne: !!R.present11 },
      mem: { framebuffers: MB(fb), atlas: MB(atlasB), atlasPages: pages, atlasLevels: ATL_LV, own: MB(own), ownTextures: texOf.size, ground: MB(gnd), groundTiles: S ? S.tex.size : 0, groundResident: MB(resGnd), residentState: R6 ? R6.state : 'off', residentK: R6 ? R6.k || 1 : null, resources: res.MB, resTiles: res.tiles, resBuilt: res.built, resEvicted: res.evicted },
      res, spikes: R.spikes(), up: Object.assign({}, R.up), ctxLost: R.ctxLost, calls: R.calls || 0, quads: R.quads || 0, resChanges: R.resChanges,
      renderer: (R.v11force === false ? 'V10' : R.v11cap ? 'V11 cap ' + R.v11cap : 'V11') + (R.v11 ? '' : ' (classic frame)'), dprMode: (typeof window !== 'undefined' && window.RH_DPR) || 'auto', hd: typeof HD !== 'undefined' && HD.on,
      ua: typeof navigator !== 'undefined' ? navigator.userAgent : '', screen: typeof screen !== 'undefined' ? [screen.width, screen.height, typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1] : null,
      heapMB: typeof performance !== 'undefined' && performance.memory ? MB(performance.memory.usedJSHeapSize) : null,
      // (V12 Phase 1: atlas page limit for this device, page emptyings (a page cleared to make room: its pictures upload again
      // when next drawn), frames with every page in use, own textures let go when idle, the GPU memory these add up to, the
      // battle's loading time and how long the page and the stats have been running)
      atlasMax: ATL_N, atlEmptied: R.atlEmptied || 0, atlFull: R.atlFull || 0, ownEvicted: R.ownEvicted || 0, roomy: typeof GROUND_ROOMY !== 'undefined' ? GROUND_ROOMY : null,
      gpuMB: +(MB(fb) + MB(atlasB) + MB(own) + MB(gnd) + MB(resGnd) + (res.MB || 0)).toFixed(1),
      rq: Object.assign({ name: R.rqName() }, R.rq), rsK: R.rsK, rsFull: +(R.rsFull || 0).toFixed(2), rsLog: (R.rsLog || []).slice(), rqLog: R.rqLog.slice(), lite: !!R.lite, lvlRS: typeof FRAME_LVL_RS !== 'undefined' ? FRAME_LVL_RS : null,
      load: R.loadInfo || null, map: typeof G !== 'undefined' && G ? G.mapId : null,
      v13: typeof V13 === 'object' ? { name: V13.name, veh: V13.veh, inf: V13.inf, trackA: V13.trackA, trackW: V13.trackW, zoom: V13.zoom } : null,
      sessionMin: +(performance.now() / 60000).toFixed(1), statsMin: +((performance.now() - (R.statsT0 || 0)) / 60000).toFixed(1),
    };
    try { Object.assign(d, R.diagCache()); } catch (_) {}   // (main's: texOf, texOfMB, texOfBiggestMP, atlases, atlPages, groundTex, failed)
    if (typeof window !== 'undefined') window.RH_DIAG = d;
    return d;
  };
  return R;
})();

