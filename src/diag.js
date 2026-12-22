'use strict';
// Remote diagnostics (branch claude/diagnostics; owner, 2026-11-30: "prioritize diagnosing the iPhone freezing issues").
// Off unless asked for: the diagnostics build (window.RH_BUILD.diag, scripts/build-single-file.py --diag: the owner's private
// artifact), or ?debug=1 in a developer's own copy (localhost or a file). Players' builds can never turn it on. Off, it costs nothing:
// DIAG.on is false and every flag is false, so the game's few `DIAG.x` checks fall through.
//
// On, it keeps a diagnostic session (a random id each page load) and every SNAP_MS uploads a snapshot: frame times and
// stalls, the simulation's parts (world.js update), drawing (art.js drawParts, gl.js calls and quads), counts (units,
// projectiles, effects, trees), memory (MEASURED only where the browser tells it: performance.memory on Chrome; Safari
// tells nothing, so everything else is an ESTIMATE from what the game asked for: canvas backing stores, WebGL textures,
// renderbuffers and buffers, decoded images, audio buffers), errors, WebGL context loss, visibility and recent events.
// A worker heartbeat (a second thread) notes when the page's main thread stops answering, kept in IndexedDB, so the next
// launch can tell "the main thread hung, then the page died" from "the page was killed while it still ran".
// Uploads go to the diagnostics artifact's own database (claude.use('db'), private to the owner), and are queued on the
// device (localStorage rh-diag-q) when that is not there, to be sent at the next launch.
//
// Isolation flags (Phase 2): set in the DIAG panel (kept in rh-diag, applied at the reload) or in the address (#a=1&b=2
// in an artifact, which passes only the #part). Each is listed in FLAGS with exactly what it changes.
const DIAG = (() => {
  const OFF = { on: false, flags: {}, sim: null, frame() {}, event() {}, battle() {}, stage() {} };
  const FLAGS = {
    // [label, what it does, kind]
    noveg: ['No vegetation', 'Trees (and the woods past the map edge) not drawn; still block movement as before', 'draw'],
    noshadow: ['No shadows', 'Tree shadows and cast unit/structure shadows off (WebGL shadow pictures skipped)', 'draw'],
    nofx: ['No particles', 'Effects, smoke, fire, debris and blasts not drawn (the simulation still runs them)', 'draw'],
    noaudio: ['No audio', 'The AudioContext is never made: no sound at all', 'sound'],
    noai: ['No AI', 'Computer sides do not think or send waves (aiThink, launchGroups skipped). Test only', 'sim'],
    nopath: ['No pathfinding', 'Routes are straight lines to the goal (findPath skipped). Test only: units hit walls', 'sim'],
    fps30: ['30 FPS cap', 'Draws at most 30 frames a second everywhere (menus, PC too)', 'draw'],
    fps60: ['60 FPS', 'Phones draw every frame (the game\'s own 60 setting)', 'draw'],
    dpr1: ['DPR cap 1', 'Screen buffer at 1 pixel per CSS pixel', 'res'],
    dpr15: ['DPR cap 1.5', 'Screen buffer at most 1.5 pixels per CSS pixel', 'res'],
    hdk2: ['Frame 2x', 'HD frame at 2 px a game px instead of up to 4 (?hdk=2): lower render resolution', 'res'],
    frsfixed: ['Fixed 4x frame', 'The fixed 4x frame from before 927fc0e (?frs=fixed): heavier', 'res'],
    hdground0: ['1x ground', 'Ground textures at 1x (?hdground=0): baked ground and the compressed GPU ground come back', 'tex'],
    hd0: ['Legacy assets', 'HD off (?hd=0): 1x sprites, 1x frame, 1x baked ground; the pre-RA2 asset set', 'tex'],
    vehvoxel: ['Voxel vehicles', 'Pre-rendered vehicle sheets off, the voxel renderer instead (?veh=voxel)', 'tex'],
    glnores: ['No resident ground', 'The whole-ground compressed GPU texture off (?gl=noresident)', 'tex'],
    gloff: ['No WebGL', 'The 2D canvas way (?gl=off); HD off with it', 'tex'],
    lookoff: ['TS look off', 'The whole Tiberian Sun look off (?look=off): lighting, hills, water, smoke', 'tex'],
    rm1: ['Remaster prototype', 'Terrain, unit sheet and sidebar of the remaster prototype (?remaster=1): ground painted live', 'tex'],
    rmunits: ['Remaster units', 'Only the remaster prototype\'s small unit sheet (?remaster=units): Medium Tank, Rifleman, Yard, Refinery', 'tex'],
  };
  // The flags that are the game's own address switches: added to location.search before the other scripts read it.
  const URLMAP = { hdk2: 'hdk=2', frsfixed: 'frs=fixed', hdground0: 'hdground=0', hd0: 'hd=0', vehvoxel: 'veh=voxel', glnores: 'gl=noresident', gloff: 'gl=off', lookoff: 'look=off', rm1: 'remaster=1', rmunits: 'remaster=units' };
  if (typeof window === 'undefined' || typeof document === 'undefined') return OFF;
  try {
    const q = (location.search || '') + '&' + String(location.hash || '').replace(/^#/, '');
    const qs = new URLSearchParams(q.replace(/^\?/, ''));
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('rh-diag') || '{}') || {}; } catch (_) {}
    const B = window.RH_BUILD || {};
    // Only the owner (2026-11-30: "only i should have access to the diagnostics build"): on in the diagnostics build (a private
    // artifact, --diag) and in a developer's own copy (localhost or a file) with ?debug=1. A player's build (GitHub Pages, the
    // Windows app, the owner's normal and RA2 artifacts) never turns it on: ?debug=1 and a stored switch are ignored there.
    let dev = false;
    try { dev = location.protocol === 'file:' || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(location.hostname); } catch (_) {}
    let on = !!B.diag || (dev && (!!saved.on || qs.get('debug') === '1'));
    if (dev && qs.get('debug') === '0') on = false;
    if (!on) return OFF;
    const flags = {};
    for (const k in FLAGS) if ((saved.flags && saved.flags[k]) || qs.get(k) === '1') flags[k] = true;
    // The game's own switches, put into the address for this load (its scripts read location.search).
    const add = Object.keys(URLMAP).filter((k) => flags[k]).map((k) => URLMAP[k]);
    let urlApplied = null;
    if (add.length) {
      try {
        const s = (location.search ? location.search + '&' : '?') + add.join('&');
        history.replaceState(history.state, '', location.pathname + s + location.hash);
        urlApplied = location.search.includes(add[0]);
      } catch (e) { urlApplied = false; }
    }
    return makeDiag(flags, FLAGS, urlApplied, B, saved);
  } catch (e) {
    try { console.error('diag', e); } catch (_) {}
    return OFF;
  }

  function makeDiag(flags, FLAG_INFO, urlApplied, BUILD, saved) {
    const T0 = Date.now(), now = () => performance.now();
    const uuid = () => { try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (_) {} return 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36); };
    const sid = uuid().slice(0, 18).replace(/-/g, '');
    const SNAP_MS = 10000, Q_MAX = 60;
    const r1 = (v) => Math.round(v * 10) / 10, MB = (b) => Math.round(b / 104857.6) / 10;
    const D = { on: true, flags, sid, sim: null, info: FLAG_INFO, urlApplied };
    // ---------------- events ----------------
    let evNew = [], evAll = [];
    const gt = () => { try { return typeof G !== 'undefined' && G ? Math.round(G.t * 10) / 10 : null; } catch (_) { return null; } };
    function event(kind, data) {
      const e = { ms: Math.round(now()), gt: gt(), k: kind };
      if (data !== undefined) e.d = typeof data === 'string' ? data.slice(0, 200) : data;
      evNew.push(e); evAll.push(e);
      if (evNew.length > 120) evNew.splice(0, evNew.length - 120);
      if (evAll.length > 60) evAll.shift();
    }
    D.event = event;
    // ---------------- errors ----------------
    let errNew = [], errN = 0;
    const errKeys = new Map();
    function err(where, e) {
      try {
        const msg = String((e && e.message) || e).slice(0, 240);
        const key = where + '|' + msg;
        errN++;
        if (errKeys.has(key)) { errKeys.set(key, errKeys.get(key) + 1); return; }
        errKeys.set(key, 1);
        if (errKeys.size > 80) return;
        errNew.push({ ms: Math.round(now()), gt: gt(), where, msg, stack: String((e && e.stack) || '').split('\n').slice(0, 8).join(' | ').slice(0, 900) });
        event('error', where + ': ' + msg);
      } catch (_) {}
    }
    addEventListener('error', (ev) => err(ev.filename && /\.(js|html)/.test(ev.filename) ? 'window' : 'resource', ev.error || ev.message || (ev.target && ev.target.src) || 'error'), true);
    addEventListener('unhandledrejection', (ev) => err('promise', ev.reason));
    D.err = err;
    // ---------------- device ----------------
    function device() {
      const n = navigator, s = screen || {}, vv = window.visualViewport;
      const o = { ua: n.userAgent, platform: n.platform, lang: n.language, cores: n.hardwareConcurrency || null, deviceMemoryGB: n.deviceMemory || null,
        touch: n.maxTouchPoints || 0, screen: [s.width, s.height], avail: [s.availWidth, s.availHeight], dpr: devicePixelRatio || 1,
        inner: [innerWidth, innerHeight], vv: vv ? [Math.round(vv.width), Math.round(vv.height), r1(vv.scale)] : null,
        standalone: !!(n.standalone || (matchMedia && matchMedia('(display-mode: standalone)').matches)), iframe: window.top !== window,
        origin: location.origin, wasm: typeof WebAssembly === 'object', offscreen: typeof OffscreenCanvas === 'function', weakref: typeof WeakRef === 'function',
        storage: null, gl: null };
      try { if (n.storage && n.storage.estimate) n.storage.estimate().then((e) => { o.storage = { usageMB: MB(e.usage || 0), quotaMB: MB(e.quota || 0) }; }).catch(() => {}); } catch (_) {}
      try {
        const c = document.createElement('canvas'); c.__diagProbe = true; const g = c.getContext('webgl2') || c.getContext('webgl');
        if (g) {
          const dbg = g.getExtension('WEBGL_debug_renderer_info');
          o.gl = { v: g instanceof (window.WebGL2RenderingContext || Object) ? 2 : 1, renderer: dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER),
            vendor: dbg ? g.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR), maxTex: g.getParameter(g.MAX_TEXTURE_SIZE),
            maxRb: g.getParameter(g.MAX_RENDERBUFFER_SIZE), maxView: Array.from(g.getParameter(g.MAX_VIEWPORT_DIMS) || []),
            etc: !!g.getExtension('WEBGL_compressed_texture_etc'), astc: !!g.getExtension('WEBGL_compressed_texture_astc'), timer: !!g.getExtension('EXT_disjoint_timer_query_webgl2') };
          const lose = g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
        }
        c.width = c.height = 0;
      } catch (_) {}
      return o;
    }
    // ---------------- memory estimates: hooks ----------------
    // Canvases: every canvas the page makes is remembered weakly; a snapshot adds up the live ones' width x height x 4.
    // "Live" means not yet collected by the garbage collector: a dropped canvas counts until then (as it does for Safari's
    // own canvas memory limit, which is why it is worth watching).
    const M = { cvMade: 0, cvFreed: 0, cvNull: 0, cvRefs: new Set(), imgRefs: new Set(), imgMade: 0, imgFreed: 0, bmpMade: 0, bmpBytes: 0, bmpClosed: 0,
      texBytes: 0, texN: 0, texMade: 0, texDel: 0, rbBytes: 0, rbN: 0, bufBytes: 0, bufN: 0, fbN: 0, upBytes: 0, upN: 0, readPx: 0, readPxMs: 0, finishN: 0, syncWaitMs: 0,
      ctxLost: 0, ctxRestored: 0, glCtx: 0, ctx2d: 0, acMade: 0, srcMade: 0, srcLive: 0, oscMade: 0, decN: 0, decBytes: 0, bufAudioBytes: 0, workerMade: 0 };
    D.mem = M;
    const WR = typeof WeakRef === 'function', FR = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry((k) => { if (k === 'c') M.cvFreed++; else if (k === 'i') M.imgFreed++; }) : null;
    const keep = (set, o, k) => { if (WR) { set.add(new WeakRef(o)); if (FR) FR.register(o, k); } };
    try {
      const ce = Document.prototype.createElement;
      Document.prototype.createElement = function (tag, o) {
        const el = ce.call(this, tag, o);
        try { const t = String(tag).toLowerCase(); if (t === 'canvas') { M.cvMade++; keep(M.cvRefs, el, 'c'); } else if (t === 'img') { M.imgMade++; keep(M.imgRefs, el, 'i'); } } catch (_) {}
        return el;
      };
      if (typeof OffscreenCanvas === 'function') {
        const OC = OffscreenCanvas;
        const W = function OffscreenCanvas(w, h) { const c = new OC(w, h); M.cvMade++; keep(M.cvRefs, c, 'c'); return c; };
        W.prototype = OC.prototype; window.OffscreenCanvas = W;
      }
      const OI = window.Image;
      const I = function Image(w, h) { const i = arguments.length ? new OI(w, h) : new OI(); M.imgMade++; keep(M.imgRefs, i, 'i'); return i; };
      I.prototype = OI.prototype; window.Image = I;
      if (typeof createImageBitmap === 'function') {
        const cib = window.createImageBitmap;
        window.createImageBitmap = function () { return cib.apply(this, arguments).then((b) => { M.bmpMade++; M.bmpBytes += b.width * b.height * 4; return b; }); };
        const close = ImageBitmap.prototype.close;
        ImageBitmap.prototype.close = function () { M.bmpClosed++; M.bmpBytes -= this.width * this.height * 4; return close.call(this); };
      }
      const gc = HTMLCanvasElement.prototype.getContext;
      const onCtx = (cv, type, ctx) => {
        if (!ctx) { M.cvNull++; err('canvas', new Error('getContext(' + type + ') returned null on a ' + cv.width + 'x' + cv.height + ' canvas (canvas memory or area limit?)')); return; }
        if (/webgl/.test(type)) {
          if (!cv.__diagGl && !cv.__diagProbe) {
            cv.__diagGl = true; M.glCtx++;
            event('glctx', type + ' ' + cv.width + 'x' + cv.height);
            cv.addEventListener('webglcontextlost', () => { M.ctxLost++; event('gl-lost', cv.width + 'x' + cv.height); err('webgl', new Error('webglcontextlost')); flush(true); });
            cv.addEventListener('webglcontextrestored', () => { M.ctxRestored++; event('gl-restored'); });
          }
        } else if (type === '2d' && !cv.__diag2d) { cv.__diag2d = true; M.ctx2d++; }
      };
      HTMLCanvasElement.prototype.getContext = function (type, o) { const c = gc.call(this, type, o); try { onCtx(this, type, c); } catch (_) {} return c; };
      if (typeof OffscreenCanvas === 'function' && OffscreenCanvas.prototype.getContext) {
        const ogc = OffscreenCanvas.prototype.getContext;
        OffscreenCanvas.prototype.getContext = function (type, o) { const c = ogc.call(this, type, o); try { onCtx(this, type, c); } catch (_) {} return c; };
      }
      hookGL(window.WebGL2RenderingContext); hookGL(window.WebGLRenderingContext);
      hookAudio(window.AudioContext); if (window.webkitAudioContext && window.webkitAudioContext !== window.AudioContext) hookAudio(window.webkitAudioContext);
      if (typeof Worker === 'function') { const OW = Worker; const Wk = function Worker(u, o) { M.workerMade++; return new OW(u, o); }; Wk.prototype = OW.prototype; window.Worker = Wk; }
    } catch (e) { err('diag-hooks', e); }
    // WebGL: bytes the game asked the GPU to hold. Per context: the bound texture of each unit, so texImage2D can be put
    // down to a texture; deleteTexture takes it off. Uploads (bytes a second) and GPU-sync calls (readPixels, finish,
    // clientWaitSync) are counted, since a sync stalls the main thread until the GPU is done.
    function bpp(fmt, type, gl) {
      const T = { 0x1401: 1, 0x1403: 2, 0x1405: 4, 0x1406: 4, 0x140b: 2, 0x8d61: 2, 0x8363: 2, 0x8033: 2, 0x8034: 2, 0x84fa: 4 };   // UNSIGNED_BYTE, SHORT, INT, FLOAT, HALF, HALF_OES, 565, 4444, 5551, 24_8
      const C = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1902: 1, 0x84f9: 1, 0x8d94: 4, 0x8228: 2 };
      const IF = { 0x8058: 4, 0x8051: 3, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x8c43: 4, 0x81a5: 2, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8d48: 1, 0x8c3a: 4, 0x8f97: 4 };
      if (IF[fmt]) return IF[fmt];
      return (C[fmt] || 4) * (T[type] || 1) / (type === 0x8363 || type === 0x8033 || type === 0x8034 ? 2 : 1) || 4;
    }
    function hookGL(Ctx) {
      if (!Ctx) return;
      const P = Ctx.prototype, st = new WeakMap(), info = new WeakMap(), rb = new WeakMap(), bufs = new WeakMap();
      const S = (g) => { let s = st.get(g); if (!s) st.set(g, s = { unit: 0, tex: {}, rb: null, buf: {} }); return s; };
      const wrap = (name, fn) => { const o = P[name]; if (typeof o !== 'function') return; P[name] = function () { return fn.call(this, o, arguments); }; };
      wrap('createTexture', function (o, a) { const t = o.apply(this, a); if (t) { M.texN++; M.texMade++; info.set(t, { bytes: 0, lv: {} }); } return t; });
      wrap('deleteTexture', function (o, a) { const t = a[0], i = t && info.get(t); if (i) { M.texBytes -= i.bytes; M.texN--; M.texDel++; info.delete(t); } return o.apply(this, a); });
      wrap('activeTexture', function (o, a) { S(this).unit = a[0]; return o.apply(this, a); });
      wrap('bindTexture', function (o, a) { S(this).tex[S(this).unit + ':' + a[0]] = a[1]; return o.apply(this, a); });
      const setLv = (g, target, level, bytes) => {
        const s = S(g), tgt = target >= 0x8515 && target <= 0x851a ? 0x8513 : target;   // (cube faces: the cube map)
        const t = s.tex[s.unit + ':' + tgt], i = t && info.get(t);
        if (!i) return;
        const key = target + ':' + level, old = i.lv[key] || 0;
        i.lv[key] = bytes; i.bytes += bytes - old; M.texBytes += bytes - old;
      };
      const dims = (src) => src ? [src.videoWidth || src.naturalWidth || src.codedWidth || src.width || 0, src.videoHeight || src.naturalHeight || src.codedHeight || src.height || 0] : [0, 0];
      wrap('texImage2D', function (o, a) {
        try {
          let w, h, b;
          if (a.length >= 8) { w = a[3]; h = a[4]; b = bpp(a[2], a[7], this); } else { [w, h] = dims(a[5]); b = bpp(a[2], a[4], this); }
          const n = w * h * b; setLv(this, a[0], a[1], n); M.upBytes += n; M.upN++;
        } catch (_) {}
        return o.apply(this, a);
      });
      wrap('texSubImage2D', function (o, a) {
        try { let w, h; if (a.length >= 8) { w = a[4]; h = a[5]; } else [w, h] = dims(a[6]); M.upBytes += w * h * 4; M.upN++; } catch (_) {}
        return o.apply(this, a);
      });
      wrap('compressedTexImage2D', function (o, a) {
        try { const d = a[6], n = d && d.byteLength !== undefined ? d.byteLength : (typeof d === 'number' ? d : a[3] * a[4]); setLv(this, a[0], a[1], n); M.upBytes += n; M.upN++; } catch (_) {}
        return o.apply(this, a);
      });
      wrap('texStorage2D', function (o, a) {
        try { let n = 0, w = a[3], h = a[4]; const b = bpp(a[2]); for (let l = 0; l < a[1]; l++) { n += w * h * b; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } setLv(this, a[0], 'all', n); } catch (_) {}
        return o.apply(this, a);
      });
      wrap('texStorage3D', function (o, a) {
        try { let n = 0, w = a[3], h = a[4]; const b = bpp(a[2]); for (let l = 0; l < a[1]; l++) { n += w * h * a[5] * b; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } setLv(this, a[0], 'all', n); } catch (_) {}
        return o.apply(this, a);
      });
      wrap('createRenderbuffer', function (o, a) { const r = o.apply(this, a); if (r) { M.rbN++; rb.set(r, 0); } return r; });
      wrap('bindRenderbuffer', function (o, a) { S(this).rb = a[1]; return o.apply(this, a); });
      const rbSet = (g, bytes) => { const r = S(g).rb; if (!r || !rb.has(r)) return; M.rbBytes += bytes - rb.get(r); rb.set(r, bytes); };
      wrap('renderbufferStorage', function (o, a) { try { rbSet(this, a[2] * a[3] * bpp(a[1])); } catch (_) {} return o.apply(this, a); });
      wrap('renderbufferStorageMultisample', function (o, a) { try { rbSet(this, a[3] * a[4] * bpp(a[2]) * Math.max(1, a[1])); } catch (_) {} return o.apply(this, a); });
      wrap('deleteRenderbuffer', function (o, a) { const r = a[0]; if (r && rb.has(r)) { M.rbBytes -= rb.get(r); rb.delete(r); M.rbN--; } return o.apply(this, a); });
      wrap('createFramebuffer', function (o, a) { M.fbN++; return o.apply(this, a); });
      wrap('deleteFramebuffer', function (o, a) { if (a[0]) M.fbN--; return o.apply(this, a); });
      wrap('createBuffer', function (o, a) { const b = o.apply(this, a); if (b) { M.bufN++; bufs.set(b, 0); } return b; });
      wrap('bindBuffer', function (o, a) { S(this).buf[a[0]] = a[1]; return o.apply(this, a); });
      wrap('bufferData', function (o, a) {
        try { const b = S(this).buf[a[0]]; if (b && bufs.has(b)) { const n = typeof a[1] === 'number' ? a[1] : (a[1] && a[1].byteLength) || 0; M.bufBytes += n - bufs.get(b); bufs.set(b, n); M.upBytes += n; } } catch (_) {}
        return o.apply(this, a);
      });
      wrap('deleteBuffer', function (o, a) { const b = a[0]; if (b && bufs.has(b)) { M.bufBytes -= bufs.get(b); bufs.delete(b); M.bufN--; } return o.apply(this, a); });
      wrap('readPixels', function (o, a) { const t = now(); try { return o.apply(this, a); } finally { M.readPx++; M.readPxMs += now() - t; } });
      wrap('finish', function (o, a) { const t = now(); try { return o.apply(this, a); } finally { M.finishN++; M.syncWaitMs += now() - t; } });
      wrap('clientWaitSync', function (o, a) { const t = now(); try { return o.apply(this, a); } finally { M.syncWaitMs += now() - t; } });
    }
    function hookAudio(AC) {
      if (!AC) return;
      const P = AC.prototype;
      if (flags.noaudio) {   // (Isolation: no AudioContext at all; audio.js checks for one and stays silent)
        try { window.AudioContext = undefined; window.webkitAudioContext = undefined; } catch (_) {}
        return;
      }
      const wrap = (name, fn) => { const o = P[name]; if (typeof o !== 'function') return; P[name] = function () { return fn.call(this, o, arguments); }; };
      wrap('createBufferSource', function (o, a) {
        const s = o.apply(this, a); M.srcMade++; M.srcLive++;
        try { let done = false; const end = () => { if (!done) { done = true; M.srcLive--; } }; s.addEventListener('ended', end); } catch (_) {}
        return s;
      });
      wrap('createOscillator', function (o, a) { M.oscMade++; return o.apply(this, a); });
      wrap('createBuffer', function (o, a) { try { M.bufAudioBytes += a[0] * a[1] * 4; } catch (_) {} return o.apply(this, a); });
      wrap('decodeAudioData', function (o, a) {
        const p = o.apply(this, a);
        const count = (b) => { if (b) { M.decN++; M.decBytes += b.length * b.numberOfChannels * 4; } return b; };
        if (p && p.then) return p.then(count);
        return p;
      });
      try { const AC0 = AC; const Wrap = function AudioContext(o) { M.acMade++; event('audioctx'); return o ? new AC0(o) : new AC0(); }; Wrap.prototype = AC0.prototype; if (window.AudioContext === AC0) window.AudioContext = Wrap; if (window.webkitAudioContext === AC0) window.webkitAudioContext = Wrap; } catch (_) {}
    }
    function canvasEst() {
      let n = 0, bytes = 0, zero = 0, big = null;
      const buckets = { lt1: 0, lt4: 0, lt16: 0, ge16: 0 };   // MB each
      for (const r of M.cvRefs) {
        const c = r.deref();
        if (!c) { M.cvRefs.delete(r); continue; }
        const px = (c.width | 0) * (c.height | 0);
        if (!px) { zero++; continue; }
        n++; const b = px * 4; bytes += b;
        const mb = b / 1048576; if (mb < 1) buckets.lt1++; else if (mb < 4) buckets.lt4++; else if (mb < 16) buckets.lt16++; else buckets.ge16++;
        if (!big || px > big[0] * big[1]) big = [c.width, c.height];
      }
      let imgN = 0, imgBytes = 0;
      for (const r of M.imgRefs) {
        const i = r.deref();
        if (!i) { M.imgRefs.delete(r); continue; }
        if (i.complete && i.naturalWidth) { imgN++; imgBytes += i.naturalWidth * i.naturalHeight * 4; }
      }
      return { live: n, zeroed: zero, MB: MB(bytes), buckets, biggest: big, imgLive: imgN, imgMB: MB(imgBytes) };
    }
    // ---------------- frames ----------------
    // From the game's own frame (ui.js frame calls DIAG.frame with what it measured) and from our own rAF (every frame the
    // browser gives, so a stall is seen even if the game skips frames).
    const F = { n: 0, sum: 0, max: 0, o33: 0, o50: 0, o100: 0, o250: 0, o1000: 0, hist: [], upd: 0, updMax: 0, drw: 0, drwMax: 0, oth: 0, othMax: 0, gn: 0, raf: 0, rafMax: 0 };
    let stalls = [], lastRaf = 0, lastFrameAt = 0, lastFrameInfo = null, curPhase = 'boot';
    // Main-thread timer ticks (every 100 ms): during a frame gap, ticks that still ran mean the main thread was free and only
    // frames were not delivered (the GPU or compositor behind); no ticks mean the main thread itself was blocked.
    const ticks = new Float64Array(64); let tickI = 0;
    setInterval(() => { ticks[tickI++ & 63] = now(); }, 100);
    const ticksIn = (a, b) => { let n = 0; for (let i = 0; i < 64; i++) if (ticks[i] > a && ticks[i] < b) n++; return n; };
    function rafTick(t) {
      requestAnimationFrame(rafTick);
      if (lastRaf && !document.hidden) {
        const gap = t - lastRaf;
        F.n++; F.sum += gap; if (gap > F.max) F.max = gap;
        if (gap > 33.4) F.o33++; if (gap > 50) F.o50++; if (gap > 100) F.o100++; if (gap > 250) F.o250++; if (gap > 1000) F.o1000++;
        if (F.hist.length < 1200) F.hist.push(Math.round(gap));   // (a 10 s window at 120 fps; p99 needs them all)
        if (gap > 250) {
          const tk = ticksIn(lastRaf + 150, t - 50), want = Math.min(63, Math.floor((gap - 200) / 100));
          const s = { ms: Math.round(t), gap: Math.round(gap), gt: gt(), phase: curPhase, last: lastFrameInfo, at: new Date().toISOString().slice(11, 19),
            timerTicks: tk, timerExpected: want, mainThread: want <= 0 ? '?' : tk >= want * 0.6 ? 'FREE (frames held back: GPU/compositor)' : tk === 0 ? 'BLOCKED' : 'partly blocked' };
          stalls.push(s); if (stalls.length > 40) stalls.shift();
          event('stall', s.gap + ' ms (' + curPhase + ', main thread ' + s.mainThread + ')');
          if (gap > 2000) flush(true);
        }
      }
      lastRaf = t;
    }
    requestAnimationFrame(rafTick);
    document.addEventListener('visibilitychange', () => { lastRaf = 0; });
    // ui.js frame: upd/drw/oth ms of this frame, its state ('load', 'pause', or null for play).
    D.frame = (t, upd, drw, oth, state) => {
      F.gn++; F.upd += upd; F.drw += drw; F.oth += oth;
      if (upd > F.updMax) F.updMax = upd; if (drw > F.drwMax) F.drwMax = drw; if (oth > F.othMax) F.othMax = oth;
      curPhase = state || (typeof G !== 'undefined' && G && G.over ? 'over' : 'play');
      lastFrameInfo = [Math.round(upd), Math.round(drw), Math.round(oth)];
      lastFrameAt = t;
    };
    // ---------------- simulation parts (world.js update adds to these) ----------------
    const SIM = { steps: 0, all: 0, max: 0, grid: 0, units: 0, sep: 0, proj: 0, path: 0, pathN: 0, prod: 0, ai: 0, aiMax: 0, eff: 0, other: 0 };
    D.sim = SIM;
    // ---------------- worker heartbeat ----------------
    let wk = null, wkOk = false, wkMsg = [];
    const HB_DB = 'rh-diag', HB_STORE = 'hb';
    try {
      const code = `let sid=null,mainAt=0,hidden=false,stallFrom=0,maxGap=0,db=null,lastPut=0;
const open=()=>{try{const r=indexedDB.open('${HB_DB}',1);r.onupgradeneeded=()=>r.result.createObjectStore('${HB_STORE}');r.onsuccess=()=>{db=r.result};}catch(e){}};open();
const put=(o)=>{try{if(!db)return;const tx=db.transaction('${HB_STORE}','readwrite');tx.objectStore('${HB_STORE}').put(o,'last');}catch(e){}};
onmessage=(e)=>{const d=e.data||{};const t=Date.now();if(d.sid)sid=d.sid;if('hidden' in d)hidden=d.hidden;
 if(d.ping){if(mainAt&&!hidden){const g=t-mainAt;if(g>maxGap)maxGap=g;if(stallFrom){postMessage({stall:t-stallFrom,from:stallFrom});stallFrom=0;}}mainAt=t;}
 if(d.bye){put({sid,workerAt:t,mainAt,hidden,stallFrom:0,bye:true});}};
setInterval(()=>{const t=Date.now();if(!sid)return;if(!hidden&&mainAt&&t-mainAt>1000&&!stallFrom)stallFrom=mainAt;
 if(t-lastPut>=500){lastPut=t;put({sid,workerAt:t,mainAt,hidden,stallFrom,stallMs:stallFrom?t-stallFrom:0,maxGap});}},250);`;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      wk = new Worker(url);
      wk.onmessage = (e) => { wkOk = true; const d = e.data || {}; if (d.stall) { wkMsg.push({ stallMs: d.stall, at: new Date(d.from).toISOString().slice(11, 19) }); event('worker-stall', d.stall + ' ms main thread silent'); } };
      wk.onerror = (e) => { err('worker', e.message || 'worker error'); wk = null; };
      wk.postMessage({ sid, hidden: document.hidden });
      setInterval(() => { if (wk) wk.postMessage({ ping: 1 }); }, 250);
      wkOk = true;
    } catch (e) { wk = null; err('worker-start', e); }
    // The previous session on this device: did it end cleanly? (Read at launch from the worker's IndexedDB record and the
    // main thread's own alive mark in localStorage.)
    let postmortem = null;
    function readPrev() {
      return new Promise((res) => {
        let alive = null;
        try { alive = JSON.parse(localStorage.getItem('rh-diag-alive') || 'null'); } catch (_) {}
        const done = (hb) => {
          if (!alive && !hb) return res(null);
          const p = { sid: (alive && alive.sid) || (hb && hb.sid), alive, hb };
          const clean = (alive && alive.bye) || (hb && hb.bye);
          const hidden = (alive && alive.hidden) || (hb && hb.hidden);
          if (clean) p.verdict = 'ended cleanly (page closed or hidden normally)';
          else if (hidden) p.verdict = 'ended while in the background (iOS suspends or discards hidden pages: not a freeze by itself)';
          else if (hb && hb.mainAt && hb.workerAt - hb.mainAt > 2000) p.verdict = 'MAIN THREAD HUNG: the worker kept running ' + Math.round((hb.workerAt - hb.mainAt) / 1000) + ' s after the main thread went silent, then the page died (watchdog kill, or closed by the player)';
          else if (hb) p.verdict = 'KILLED WHILE RUNNING: main thread and worker stopped together (process terminated: likely memory (jetsam) or a WebContent crash; or the app was swiped away)';
          else p.verdict = 'ended without a clean exit (no worker record to tell a hang from a kill)';
          if (alive && hb) p.lastMainBeforeDeathS = Math.round(((hb.workerAt || 0) - (alive.at || 0)) / 1000);
          res(p);
        };
        try {
          const r = indexedDB.open(HB_DB, 1);
          r.onupgradeneeded = () => r.result.createObjectStore(HB_STORE);
          r.onerror = () => done(null);
          r.onsuccess = () => { try { const g = r.result.transaction(HB_STORE).objectStore(HB_STORE).get('last'); g.onsuccess = () => done(g.result || null); g.onerror = () => done(null); } catch (_) { done(null); } };
          setTimeout(() => done(null), 3000);
        } catch (_) { done(null); }
      });
    }
    // ---------------- game state ----------------
    let battle = null;
    D.battle = (what) => {
      try {
        if (typeof G === 'undefined' || !G) return;
        battle = { what, map: G.mapId, mapName: (typeof MAPS !== 'undefined' && MAPS[G.mapId] && MAPS[G.mapId].name) || null, custom: !!(MAPS[G.mapId] && MAPS[G.mapId].custom), seed: G.seed, size: typeof MAP !== 'undefined' ? MAP : null,
          sides: G.teams.map((t) => ({ f: t.faction, ai: !!t.isAI, d: t.diff || t.difficulty || null })), me: G.me, spectate: !!G.spectate, diff: G.diffKey || null, pvp: !!G.pvp, weather: G.weather ? G.weather.kind : null };
        event('battle', battle);
        sessionDoc.battles = (sessionDoc.battles || []).concat([{ ...battle, ms: Math.round(now()) }]).slice(-10);
        dirtySession = true;
      } catch (e) { err('diag-battle', e); }
    };
    D.stage = (s) => { event('stress', s); stressStage = s; };
    let stressStage = null;
    function counts() {
      if (typeof G === 'undefined' || !G || !G.entities) return null;
      let units = 0, bld = 0, air = 0, inf = 0, veh = 0, other = 0;
      for (const e of G.entities) {
        if (!e.alive) continue;
        if (e.kind === 'unit') { units++; if (e.cls === 'air') air++; else if (e.cls === 'inf') inf++; else veh++; }
        else if (e.kind === 'bld') bld++; else other++;
      }
      const fxBy = {};
      for (const f of G.effects || []) fxBy[f.type] = (fxBy[f.type] || 0) + 1;
      const top = Object.entries(fxBy).sort((a, b) => b[1] - a[1]).slice(0, 6);
      return { t: Math.round(G.t), units, inf, veh, air, bld, other, ents: G.entities.length, proj: (G.projectiles || []).length, fx: (G.effects || []).length, fxTop: Object.fromEntries(top),
        smokes: (G.smokes || []).length, trees: G.ground && G.ground.trees ? G.ground.trees.length : null, pathQ: (G.pathQueue || []).length, paused: !!G.paused, over: !!G.over, speed: G.speed || 1,
        groundTiles: G.ground ? { made: G.ground.made || 0, missing: G.ground.missing || 0 } : null };
    }
    function renderInfo() {
      const o = {};
      try {
        if (typeof drawParts === 'object') o.lastParts = Object.fromEntries(Object.entries(drawParts).filter(([, v]) => v).map(([k, v]) => [k, r1(v)]));
        if (typeof GLR === 'object' && GLR) {
          o.gl = { on: !!GLR.on, lit: !!GLR.lit, calls: GLR.calls || 0, quads: GLR.quads || 0, liteN: GLR.liteN || 0, vf: GLR.vf || null, rs: GLR.rs || null, frs: GLR.frs || null, crashedBefore: !!GLR.crashed };
          if (GLR.targets) { const t = GLR.targets(); o.gl.frame = t.frame; o.gl.targetsMB = MB(t.total || 0); }
          if (GLR.resident) o.gl.resident = GLR.resident();
        }
        const c = document.getElementById('game');
        if (c) o.canvas = [c.width, c.height, c.style.width];
        if (typeof FRAME_RS !== 'undefined') o.frameRS = FRAME_RS;
        if (typeof HD === 'object') o.hd = { on: HD.on, ground: HD.ground, FK: HD.FK };
        if (typeof RHVeh !== 'undefined' && RHVeh.memory) { const m = RHVeh.memory(); o.rhveh = { framesMB: MB(m.frames || 0), filesMB: MB(m.files || 0), mastersMB: MB(m.masters || 0) }; }
        if (typeof SpriteSheets !== 'undefined' && SpriteSheets.pending !== undefined) o.sheetsPending = SpriteSheets.pending;
        // The audit's suspects (see docs/diagnostics.md): ground tile canvases, WebGL's picture textures and atlases,
        // the sprite cache (ImageBitmaps of the baked sheets are counted by the createImageBitmap hook too).
        if (typeof G !== 'undefined' && G && G.ground && G.ground.diag) o.ground = G.ground.diag();
        if (typeof G !== 'undefined' && G && G.ground) o.groundResident = !!G.ground.resident;
        if (typeof GLR === 'object' && GLR && GLR.diag) o.glCache = GLR.diag();
        if (typeof spriteCache2 !== 'undefined') o.spriteCache = spriteCache2.size;
      } catch (e) { o.err = String(e); }
      return o;
    }
    function audioInfo() {
      const o = { flagOff: !!flags.noaudio, ctxMade: M.acMade, srcMade: M.srcMade, srcLive: M.srcLive, osc: M.oscMade, decoded: M.decN, decodedMB: MB(M.decBytes), createdBufMB: MB(M.bufAudioBytes) };
      try { if (typeof Sound !== 'undefined' && Sound.debug) { const d = Sound.debug; o.state = d.ctx ? d.ctx.state : null; o.rate = d.ctx ? d.ctx.sampleRate : null; o.musicClips = d.musicClips; } } catch (_) {}
      return o;
    }
    // ---------------- snapshots ----------------
    let seq = 0, prevSnapAt = now(), prevUp = { b: 0, n: 0 }, sessionDoc = null, dirtySession = true;
    const prevM = { cvMade: 0, imgMade: 0, texMade: 0, texDel: 0, srcMade: 0 };
    function snapshot(reason) {
      const t = now(), span = (t - prevSnapAt) / 1000; prevSnapAt = t;
      const pm = performance.memory;
      const fr = F.n ? { frames: F.n, fps: r1(F.n / Math.max(0.001, F.sum / 1000)), meanMs: r1(F.sum / F.n), maxMs: Math.round(F.max), over33: F.o33, over50: F.o50, over100: F.o100, over250: F.o250, over1000: F.o1000,
        p95: (() => { const h = F.hist.slice().sort((a, b) => a - b); return h.length ? h[Math.floor(h.length * 0.95)] : null; })(),
        p99: (() => { const h = F.hist.slice().sort((a, b) => a - b); return h.length ? h[Math.min(h.length - 1, Math.floor(h.length * 0.99))] : null; })(),
        game: F.gn ? { frames: F.gn, updMs: r1(F.upd / F.gn), updMax: Math.round(F.updMax), drawMs: r1(F.drw / F.gn), drawMax: Math.round(F.drwMax), otherMs: r1(F.oth / F.gn), otherMax: Math.round(F.othMax) } : null } : null;
      const sim = SIM.steps ? { steps: SIM.steps, ms: r1(SIM.all / SIM.steps), max: Math.round(SIM.max), grid: r1(SIM.grid / SIM.steps), units: r1(SIM.units / SIM.steps), collide: r1(SIM.sep / SIM.steps), proj: r1(SIM.proj / SIM.steps),
        path: r1(SIM.path / SIM.steps), pathsFound: SIM.pathN, prod: r1(SIM.prod / SIM.steps), ai: r1(SIM.ai / SIM.steps), aiMax: Math.round(SIM.aiMax), effects: r1(SIM.eff / SIM.steps), other: r1(SIM.other / SIM.steps) } : null;
      const cv = canvasEst();
      const s = {
        sid, seq: seq++, reason, ms: Math.round(t), wall: Date.now(), iso: new Date().toISOString(), span: r1(span), vis: document.hidden ? 'hidden' : 'visible', phase: curPhase, stress: stressStage,
        frames: fr, stalls, workerStalls: wkMsg, sim, game: counts(), render: renderInfo(), audio: audioInfo(),
        // unit visibility (art.js UNITVIS) in force over this window: the panel takes a snapshot at each switch
        unitVis: typeof UNITVIS === 'object' ? { mode: UNITVIS.mode, inf: UNITVIS.P.inf, lum: UNITVIS.P.lum, sat: UNITVIS.P.sat, tlum: UNITVIS.P.tlum, edge: UNITVIS.P.edge, ell: UNITVIS.P.ell } : null,
        mem: {
          measured: pm ? { heapMB: MB(pm.usedJSHeapSize), totalMB: MB(pm.totalJSHeapSize), limitMB: MB(pm.jsHeapSizeLimit) } : 'not exposed by this browser',
          estimated: { canvas: cv, canvasMade: M.cvMade - prevM.cvMade, canvasMadeTotal: M.cvMade, canvasCollected: M.cvFreed, getContextNull: M.cvNull, imgMade: M.imgMade - prevM.imgMade, imgCollected: M.imgFreed,
            bitmaps: { made: M.bmpMade, closed: M.bmpClosed, MB: MB(M.bmpBytes) },
            gpu: { texMB: MB(M.texBytes), tex: M.texN, texMade: M.texMade - prevM.texMade, texDeleted: M.texDel - prevM.texDel, rbMB: MB(M.rbBytes), rb: M.rbN, bufMB: MB(M.bufBytes), buf: M.bufN, fb: M.fbN,
              uploadMBps: r1((M.upBytes - prevUp.b) / 1048576 / Math.max(0.001, span)), uploads: M.upN - prevUp.n, readPixels: M.readPx, readPixelsMs: Math.round(M.readPxMs), syncWaitMs: Math.round(M.syncWaitMs), contexts: M.glCtx, lost: M.ctxLost, restored: M.ctxRestored },
            totalMB: r1(cv.MB + cv.imgMB + MB(M.texBytes) + MB(M.rbBytes) + MB(M.bufBytes) + MB(M.bmpBytes) + MB(M.decBytes)),
            note: 'Estimates from what the game asked for, not measured: Safari does not report memory. Canvas/image MB count objects not yet garbage-collected; GPU MB is the textures/buffers requested.' } },
        errors: errNew, errorCount: errN, events: evNew, worker: wk ? (wkOk ? 'running' : 'started') : 'unavailable',
      };
      prevUp.b = M.upBytes; prevUp.n = M.upN;
      prevM.cvMade = M.cvMade; prevM.imgMade = M.imgMade; prevM.texMade = M.texMade; prevM.texDel = M.texDel; prevM.srcMade = M.srcMade;
      for (const k in F) F[k] = Array.isArray(F[k]) ? [] : 0;
      if (D.pc) D.pc.simTake(true);
      for (const k in SIM) SIM[k] = 0;
      stalls = []; wkMsg = []; errNew = []; evNew = [];
      last = s;
      return s;
    }
    let last = null;
    D.last = () => last;
    // ---------------- upload ----------------
    // The diagnostics artifact's database when the page runs in it (claude.use('db')); otherwise the queue on the device.
    let db = null, dbState = 'waiting', queue = [], sending = false, sent = 0, failed = 0;
    try { queue = JSON.parse(localStorage.getItem('rh-diag-q') || '[]') || []; } catch (_) { queue = []; }
    const saveQ = () => { try { let q = queue.slice(-Q_MAX); let j = JSON.stringify(q); while (j.length > 1500000 && q.length > 1) { q = q.slice(1); j = JSON.stringify(q); } localStorage.setItem('rh-diag-q', j); } catch (_) {} };
    try {
      // (a private offline preview, build-single-file.py --offline: nothing leaves the device, not even to the artifact's own
      // database; Export and Save to file only)
      if (window.RH_BUILD && window.RH_BUILD.offline) dbState = 'offline preview: kept on the device, use Export or Save to file';
      else if (window.claude && typeof window.claude.use === 'function') {
        window.claude.use('db').then((d) => { db = d; dbState = d ? 'connected' : 'unavailable (signed out or not granted)'; event('db', dbState); pump(); }).catch((e) => { dbState = 'error: ' + e; });
      } else dbState = 'no endpoint here (not the diagnostics artifact): kept on the device, use Export';
    } catch (e) { dbState = 'error: ' + e; }
    function put(path, data) { return db.doc(path).set(JSON.parse(JSON.stringify(data))); }
    async function pump() {
      if (!db || sending) return;
      sending = true;
      try {
        if (dirtySession && sessionDoc) { dirtySession = false; sessionDoc.updated = new Date().toISOString(); sessionDoc.snaps = seq; await put('sessions/' + sid, sessionDoc); }
        while (queue.length) {
          const s = queue[0];
          try { await put(s.kind === 'glitch' ? 'glitches/' + s.doc.id : s.kind === 'pm' ? 'postmortems/' + s.data.sid : 'snaps/' + s.sid + '-' + String(s.seq).padStart(5, '0'), s.kind === 'glitch' ? s.doc : s.kind === 'pm' ? s.data : s); sent++; queue.shift(); }
          catch (e) { failed++; event('upload-failed', String(e).slice(0, 120)); if (String(e).includes('arge') || failed % 5 === 0) queue.shift(); break; }
        }
      } catch (e) { err('diag-upload', e); }
      sending = false;
      saveQ();
    }
    function flush(urgent) {
      try {
        const s = snapshot(urgent ? 'urgent' : 'timer');
        queue.push(s); if (queue.length > Q_MAX) queue.splice(0, queue.length - Q_MAX);
        saveQ(); pump();
      } catch (e) { err('diag-snap', e); }
    }
    D.flush = () => flush(true);
    // Glitch report (DIAG > Report glitch): gl.js R.capture (the frame, every atlas page, evictions, each picture drawn
    // checked against its atlas copy, the houses in view), with the last snapshot, to glitches/<sid>-<n>; the pictures
    // in pieces of 200 KB to glitchimg/<sid>-<n>-<name>-<i> (a document has a size limit).
    let glitchN = 0;
    D.glitch = async (note) => {
      if (typeof GLR !== 'object' || !GLR.capture || !GLR.on) throw new Error('needs WebGL drawing');
      const cap = await GLR.capture(), id = sid + '-' + (++glitchN), imgs = [];
      const send = async (name, url) => { const parts = Math.ceil(url.length / 200000); for (let i = 0; i < parts; i++) await put('glitchimg/' + id + '-' + name + '-' + i, { id, name, i, parts, data: url.slice(i * 200000, (i + 1) * 200000) }); imgs.push({ name, parts }); };
      flush(true);
      const doc = { id, sid, at: new Date().toISOString(), note: note || null, gt: typeof G !== 'undefined' && G ? Math.round(G.t) : null, battle, unitVis: typeof UNITVIS === 'object' ? { mode: UNITVIS.mode, inf: UNITVIS.P.inf } : null,
        cam: typeof __ps === 'object' ? { x: Math.round(__ps.cam.x), y: Math.round(__ps.cam.y), z: __ps.cam.z } : null, frame: { w: cap.frame.w, h: cap.frame.h }, pages: cap.pages.map((p) => ({ page: p.page, gen: p.gen, rows: p.rows })),
        evictions: cap.log, picturesChecked: cap.checked, mismatches: cap.mismatches, houses: cap.houses, glCache: GLR.diag ? GLR.diag() : null, last: last ? { seq: last.seq, frames: last.frames, game: last.game } : null, images: imgs };
      if (!db) { queue.push({ kind: 'glitch', doc }); saveQ(); return { id, queued: true, mismatches: cap.mismatches.length, checked: cap.checked }; }
      await send('frame', cap.frame.jpeg);
      for (const p of cap.pages) await send('page' + p.page, p.jpeg);
      await put('glitches/' + id, doc);
      event('glitch', id + ': ' + cap.mismatches.length + ' of ' + cap.checked + ' pictures wrong in the atlas');
      return { id, mismatches: cap.mismatches.length, checked: cap.checked, houses: cap.houses.length };
    };
    setInterval(() => { if (!document.hidden) flush(false); }, SNAP_MS);
    // Alive mark, every second: what the next launch reads if this page dies.
    const alive = (bye) => { try { localStorage.setItem('rh-diag-alive', JSON.stringify({ sid, at: Date.now(), hidden: document.hidden, bye: !!bye, gt: gt(), phase: curPhase, stress: stressStage, lastFrameAgoMs: Math.round(now() - lastFrameAt), lastFrame: lastFrameInfo, battle, est: last ? last.mem.estimated.totalMB : null, units: last && last.game ? last.game.units : null })); } catch (_) {} };
    setInterval(() => alive(false), 1000);
    // ---------------- lifecycle events ----------------
    document.addEventListener('visibilitychange', () => { event(document.hidden ? 'hidden' : 'visible'); if (wk) wk.postMessage({ hidden: document.hidden }); alive(false); if (document.hidden) flush(true); });
    addEventListener('pagehide', (e) => { event('pagehide', e.persisted ? 'bfcache' : 'unload'); alive(true); if (wk) wk.postMessage({ bye: 1, hidden: true }); flush(true); });
    addEventListener('pageshow', (e) => event('pageshow', e.persisted ? 'from bfcache' : 'load'));
    addEventListener('focus', () => event('focus'));
    addEventListener('blur', () => event('blur'));
    addEventListener('resize', () => event('resize', innerWidth + 'x' + innerHeight + ' dpr ' + devicePixelRatio));
    addEventListener('orientationchange', () => event('orientation'));
    document.addEventListener('freeze', () => event('freeze (page lifecycle)'));
    document.addEventListener('resume', () => event('resume (page lifecycle)'));
    addEventListener('online', () => event('online')); addEventListener('offline', () => event('offline'));
    // ---------------- the session ----------------
    const settings = {};
    try { for (const k of ['rh-full60', 'rh-perf', 'rh-hd', 'rh-hd-ground', 'ps-sfx', 'ps-music']) settings[k] = localStorage.getItem(k); } catch (_) {}
    setTimeout(() => {
      sessionDoc = { sid, started: new Date(T0).toISOString(), build: { version: typeof VERSION === 'string' ? VERSION : null, commit: BUILD.commit || null, branch: BUILD.branch || null, built: BUILD.built || null, diagBuild: !!BUILD.diag },
        flags: Object.keys(flags), urlSwitches: location.search, urlApplied, device: device(), settings, db: dbState };
      dirtySession = true;
      readPrev().then((p) => {
        postmortem = p;
        if (p && p.sid && p.sid !== sid) { sessionDoc.previous = { sid: p.sid, verdict: p.verdict }; event('previous-session', p.verdict); queue.unshift({ kind: 'pm', data: { ...p, readBy: sid, readAt: new Date().toISOString() } }); }
        try { localStorage.removeItem('rh-diag-alive'); } catch (_) {}
        alive(false); flush(false);
      });
    }, 0);
    // Report.crumb (the game's black box) feeds the event list; Report.oops the errors (patched once report.js is in).
    const patchReport = () => {
      if (typeof Report === 'undefined' || Report.__diag) return typeof Report !== 'undefined';
      try {
        const c = Report.crumb, o = Report.oops;
        Report.crumb = function (w) { event('crumb', String(w)); return c.apply(this, arguments); };
        Report.oops = function (where, e) { err('game:' + where, e); return o.apply(this, arguments); };
        Report.__diag = true;
      } catch (e) { err('diag-patch', e); }
      return true;
    };
    const pr = setInterval(() => { if (patchReport()) clearInterval(pr); }, 50);
    // ---------------- the panel ----------------
    D.status = () => ({ sid, db: dbState, queue: queue.length, sent, failed, worker: wk ? 'on' : 'off', flags: Object.keys(flags) });
    // ---------------- private PC test app (RH_BUILD.private): performance windows per setting ----------------
    // Read only: it watches frames, the simulation's own timings and a few counts, and never changes the game. Frame gaps go
    // into 1 ms bins (exact p50/p95/p99 without keeping every frame), one window per effects level, render scale and window
    // size, so Low, Standard and High after the same battle are never mixed. Every setting change is logged with its time.
    if (window.RH_BUILD && window.RH_BUILD.private) D.pc = (() => {
      const W = {}, changes = [], orders = [], up = { n: 0, ms: 0, max: 0, over2: 0, over8: 0 };
      const started = Date.now();
      const gv = (f) => { try { return f(); } catch (_) { return undefined; } };
      const keyOf = () => typeof amLevel !== 'string' ? 'loading' : 'effects ' + gv(() => amLevel) + ' | scale ' + gv(() => (GLR.on ? GLR.rs : '2D')) + ' | ' + innerWidth + 'x' + innerHeight;
      const win = (k) => W[k] || (W[k] = { key: k, from: new Date().toISOString(), seconds: 0, frames: 0, sum: 0, bins: new Uint32Array(256), worst: [], stalls: 0,
        gfr: 0, upd: 0, updMax: 0, drw: 0, drwMax: 0, steps: 0, sim: 0, simMax: 0, path: 0, pathN: 0, calls: 0, callsN: 0, callsMax: 0,
        peak: { units: 0, effects: 0, aftermath: 0, scars: 0, marks: 0, projectiles: 0 } });
      let cur = keyOf(), w = win(cur), lt = 0, pend = null;
      const other = () => ({ mouse: gv(() => localStorage.getItem('rh-mouse') === 'legacy' ? 'legacy' : 'modern'), autoDispatch: gv(() => !!G.teams[G.me].auto), hdPref: gv(() => HD.pref), gl: gv(() => !!GLR.on), map: gv(() => G.mapId) });
      let last = other();
      const seen = {}; for (const k in SIM) seen[k] = 0;
      function simTake(reset) {   // (the simulation's time since the last take, into the window in force)
        w.steps += SIM.steps - seen.steps; w.sim += SIM.all - seen.all; w.path += SIM.path - seen.path; w.pathN += SIM.pathN - seen.pathN;
        if (SIM.max > w.simMax) w.simMax = SIM.max;
        for (const k in SIM) seen[k] = reset ? 0 : SIM[k];
      }
      function frame(t) {
        requestAnimationFrame(frame);
        if (lt && !document.hidden) {
          const g = t - lt; w.frames++; w.sum += g; w.bins[Math.min(255, Math.floor(g))]++;
          if (g > 250) w.stalls++;
          if (w.worst.length < 5 || g > w.worst[4][0]) { w.worst.push([Math.round(g), new Date().toISOString().slice(11, 19)]); w.worst.sort((a, b) => b[0] - a[0]); w.worst.length = Math.min(5, w.worst.length); }
          if (pend) { pend.nextFrameMs = Math.round(g); pend = null; }   // (the frame that carried a Smart Area Attack order: an input stall shows here)
        }
        lt = t;
      }
      requestAnimationFrame(frame);
      document.addEventListener('visibilitychange', () => { lt = 0; });
      const df = D.frame;
      D.frame = function (t, upd, drw) { w.gfr++; w.upd += upd; w.drw += drw; if (upd > w.updMax) w.updMax = upd; if (drw > w.drwMax) w.drwMax = drw; return df.apply(this, arguments); };
      let wrapped = false;
      const wrapSaa = () => {
        if (wrapped || typeof commandAreaAttack !== 'function' || typeof saaManage !== 'function') return;
        wrapped = true;
        const o = commandAreaAttack, m = saaManage;
        window.commandAreaAttack = function (units, targets) {
          const t = performance.now();
          try { return o.apply(this, arguments); } finally {
            const r = { at: new Date().toISOString().slice(11, 19), units: (units || []).length, targets: (targets || []).length, ms: +(performance.now() - t).toFixed(2), nextFrameMs: null };
            orders.push(r); if (orders.length > 60) orders.shift(); pend = r;
          }
        };
        window.saaManage = function () { const t = performance.now(); try { return m.apply(this, arguments); } finally { const d = performance.now() - t; up.n++; up.ms += d; if (d > up.max) up.max = d; if (d > 2) up.over2++; if (d > 8) up.over8++; } };
      };
      setInterval(() => {
        wrapSaa();
        w.seconds++;
        const k = keyOf();
        if (k !== cur) { simTake(false); if (cur !== 'loading') changes.push({ at: new Date().toISOString(), gameTime: gv(() => Math.round(G.t)), setting: 'window', from: cur, to: k }); event('pc-window', k); cur = k; w = win(k); }
        const o = other();
        for (const n in o) if (o[n] !== last[n] && last[n] !== undefined && o[n] !== undefined) { changes.push({ at: new Date().toISOString(), gameTime: gv(() => Math.round(G.t)), setting: n, from: last[n], to: o[n] }); event('pc-setting', n + ' ' + o[n]); }
        last = o;
        const c = gv(() => GLR.calls); if (c != null) { w.calls += c; w.callsN++; if (c > w.callsMax) w.callsMax = c; }
        if (typeof G === 'object' && G) {
          const P = w.peak, mx = (n, v) => { if (v > P[n]) P[n] = v; };
          let un = 0; for (const e of G.entities || []) if (e.alive && e.kind === 'unit') un++; mx('units', un); mx('effects', (G.effects || []).length); mx('marks', (G.marks || []).length); mx('projectiles', (G.projectiles || []).length);
          let a = 0, sc = 0; for (const x of G.aftermath || []) { a++; if (x.k === 'scar' || x.k === 'pit') sc++; } mx('aftermath', a); mx('scars', sc);
        }
      }, 1000);
      const pct = (b, n, q) => { let want = Math.ceil(n * q), s = 0; for (let i = 0; i < 256; i++) { s += b[i]; if (s >= want) return i === 255 ? '255+' : i + 1; } return null; };
      function report() {
        simTake(false);
        const ua = navigator.userAgent, d = gv(() => device()) || {}, gl = d.gl || {};
        const os = /Windows NT 10\.0/.test(ua) ? 'Windows 10 or 11' : (/Windows NT [\d.]+/.exec(ua) || /Mac OS X [\d_]+/.exec(ua) || /Linux[^;)]*/.exec(ua) || ['?'])[0];
        const soft = /swiftshader|llvmpipe|basic render|software/i.test(gl.renderer || '');
        const windows = Object.values(W).filter((x) => x.frames && x.key !== 'loading').map((x) => ({ setting: x.key, firstSeen: x.from, seconds: x.seconds, frames: x.frames,
          avgFps: +(x.frames / Math.max(0.001, x.sum / 1000)).toFixed(1), frameMs: { mean: +(x.sum / x.frames).toFixed(2), p50: pct(x.bins, x.frames, 0.5), p95: pct(x.bins, x.frames, 0.95), p99: pct(x.bins, x.frames, 0.99) },
          worstFrames: x.worst, stallsOver250ms: x.stalls, over33ms: x.bins.slice(34).reduce((a, b) => a + b, 0),
          gameFrame: x.gfr ? { updateMs: +(x.upd / x.gfr).toFixed(2), updateMax: Math.round(x.updMax), drawMs: +(x.drw / x.gfr).toFixed(2), drawMax: Math.round(x.drwMax) } : null,
          sim: x.steps ? { steps: x.steps, msPerStep: +(x.sim / x.steps).toFixed(2), worstStep: Math.round(x.simMax), pathMsPerStep: +(x.path / x.steps).toFixed(3), pathsFound: x.pathN } : null,
          drawCalls: x.callsN ? { avg: Math.round(x.calls / x.callsN), max: x.callsMax } : null, peaks: x.peak }));
        return {
          build: { app: window.RH_BUILD.private, appVersion: window.RH_BUILD.app, version: window.RH_BUILD.version, game: gv(() => VERSION), commit: window.RH_BUILD.commit },
          machine: { os, ua, cores: d.cores, gpu: gl.renderer || 'no WebGL', gpuVendor: gl.vendor, graphicsApi: gl.v ? 'WebGL ' + gl.v + (/Direct3D11|D3D11/i.test(gl.renderer || '') ? ' (ANGLE, Direct3D 11)' : /Vulkan/i.test(gl.renderer || '') ? ' (ANGLE, Vulkan)' : '') : 'none',
            hardwareAcceleration: gl.renderer ? (soft ? 'NO (software rendering)' : 'yes') : 'unknown', screen: d.screen, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio || 1,
            renderScale: gv(() => (GLR.on ? GLR.rs : '2D')), canvas: gv(() => { const c = document.getElementById('game'); return [c.width, c.height]; }),
            frameLimit: 'none set by the game: frames follow the display (vsync); a 60/120/144 Hz screen caps the frame rate there' },
          settingsNow: Object.assign({ effects: gv(() => amLevel) }, last),
          startedAt: new Date(started).toISOString(), exportedAt: new Date().toISOString(),
          windows, settingChanges: changes,
          smartAreaAttack: { orders, upkeep: { passes: up.n, avgMs: up.n ? +(up.ms / up.n).toFixed(3) : null, worstMs: +up.max.toFixed(2), over2ms: up.over2, over8ms: up.over8 },
            note: 'ms = the order itself (initial assignment); nextFrameMs = the gap to the next frame (an input stall shows as a long one). Upkeep = the quarter-second reassignment pass.' },
          memory: performance.memory ? { heapMB: MB(performance.memory.usedJSHeapSize), limitMB: MB(performance.memory.jsHeapSizeLimit) } : 'not exposed',
          aftermath: gv(() => amStats()),
          errors: { count: errN }, note: 'Diagnostics only read the game; they change nothing in it. Software-rendered or other-machine numbers are not comparable with these.' };
      }
      return { simTake, report };
    })();
    D.export = () => JSON.stringify({ session: sessionDoc, postmortem, pc: D.pc ? D.pc.report() : undefined, snaps: queue.filter((s) => !s.kind) }, null, 1);
    D.setFlags = (f, keepOn = true) => { try { localStorage.setItem('rh-diag', JSON.stringify({ on: keepOn, flags: f })); } catch (_) {} };
    D.savedFlags = () => (saved && saved.flags) || {};
    D.device = device; D.errCount = () => errN;   // (for the private PC app's readout, drawn by panel())
    setTimeout(() => { try { panel(D); } catch (e) { err('diag-panel', e); } }, 500);
    return D;
  }

  function panel(D) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = 'DIAG';
    btn.style.cssText = 'position:fixed;right:4px;top:calc(env(safe-area-inset-top, 0px) + 4px);z-index:10000;font:bold 11px monospace;padding:6px 8px;color:#fff;background:rgba(160,20,20,0.85);border:1px solid #fbb;border-radius:4px';
    const hud = document.createElement('div');
    hud.style.cssText = 'position:fixed;left:4px;bottom:calc(env(safe-area-inset-bottom, 0px) + 4px);z-index:9999;pointer-events:none;font:10px/1.3 monospace;color:#dfe;background:rgba(0,0,0,0.6);padding:2px 5px;white-space:pre;border-radius:3px';
    let hudOn = true;
    try { hudOn = localStorage.getItem('rh-diag-hud') !== '0'; } catch (_) {}
    const box = document.createElement('div');
    box.hidden = true;
    box.style.cssText = 'position:fixed;inset:calc(env(safe-area-inset-top, 0px) + 36px) 6px auto 6px;max-height:80vh;overflow:auto;z-index:10001;font:12px/1.4 -apple-system,system-ui,sans-serif;color:#eee;background:rgba(20,22,26,0.96);border:1px solid #c55;border-radius:6px;padding:10px';
    document.body.append(btn, hud, box);
    const fl = Object.assign({}, D.flags);
    const say = (m) => { const p = document.createElement('p'); p.style.color = '#ff9'; p.textContent = m; box.append(p); };
    const draw = () => {
      const st = D.status(), gr = { draw: 'Drawing', res: 'Resolution', tex: 'Assets and terrain versions', sim: 'Simulation (test only)', sound: 'Sound' };
      let h = `<b>Red Horizon diagnostics</b><br><small>Session <code>${st.sid}</code><br>Upload: ${st.db}<br>Sent ${st.sent}, waiting ${st.queue}, failed ${st.failed}. Worker heartbeat: ${st.worker}.</small>`;
      h += '<p style="margin:8px 0 4px"><b>Isolation flags</b> <small>(applied after reload; one at a time is best)</small></p>';
      for (const g of Object.keys(gr)) {
        h += `<div style="margin:6px 0 2px;color:#f99">${gr[g]}</div>`;
        for (const [k, [label, what, kind]] of Object.entries(D.info)) if (kind === g) h += `<label style="display:block;margin:3px 0"><input type="checkbox" data-f="${k}" ${fl[k] ? 'checked' : ''}> ${label} <small style="color:#aaa">${what}</small></label>`;
      }
      h += '<p><b>Seen something drawn wrong?</b><br><small>Keep it on screen, then tap: the screen, the picture atlases and a check of every picture are sent.</small><br><button data-a="glitch" style="background:#a33">Report glitch</button></p>';
      h += '<p><button data-a="apply">Apply flags and reload</button> <button data-a="clear">Clear flags</button></p>';
      if (typeof UNITVIS === 'object') {   // live, mid-battle: no reload (a snapshot closes the window before each switch)
        const on = (b) => (b ? ' style="outline:2px solid #ff0"' : '');
        h += `<p style="margin:8px 0 4px"><b>Unit visibility</b> <small>(switches at once; each switch starts a new measuring window)</small></p><p>`;
        if (!UNITVIS.supported()) h += '<small style="color:#f99">Enhanced and Competitive are unavailable with these graphics (no WebGL 2 drawing): units are drawn Classic.</small><br>';
        for (const m of ['classic', 'enhanced', 'competitive']) h += `<button data-uv="${m}"${on(UNITVIS.mode === m)}>${m[0].toUpperCase() + m.slice(1)}</button> `;
        h += '<br><small>Experiments, this battle only (the approved kinds: 115%, TC2, no rings)</small><br>';
        for (const k of [1, 1.1, 1.15, 1.2]) h += `<button data-inf="${k}"${on(UNITVIS.P.inf === k)}>${Math.round(k * 100)}%</button> `;
        h += '<br>';
        for (const [k, sat, tl] of [['D colour', 0.45, 0.15], ['TC1', 0.75, 0.25], ['TC2', 1.05, 0.35]]) h += `<button data-tc="${sat},${tl}"${on(UNITVIS.P.sat === sat)}>${k}</button> `;
        h += `<button data-ell="1"${on(UNITVIS.P.ell > 0)}>Ground rings</button>`;
        h += '</p>';
      }
      h += '<p><b>Frame benchmark</b> (PC wide view)<br><small>The same Hard 2 v 2 on A Bridge Too Far on every computer (run on to 19:10), the camera on its biggest army at the old widest zoom, 15%, 25% and 35% farther, in turns (6 s each, 3 rounds, the battle put back each time), each with the drawing as before the 2026-12-16 speed-ups and as now: frame times, 1% lows, where the main thread\'s time goes, GPU time, memory. It switches to full screen first (Esc leaves). Takes 6-9 minutes. Results upload with the diagnostics and show here.</small><br><button data-a="zoombench">Start frame benchmark</button>' + (DiagZoom.text ? '<br><small style="white-space:pre">' + DiagZoom.text + '</small>' : '') + '</p>'
        + '<p><b>PC HUD benchmark</b> (release candidate)<br><small>For each faction a fresh late battle (about 310 units fighting): the fight, the camera moving, rapid selection, the largest mixed selection, full production queues; then the interface scales 100/125/150%, three restarts and the menu. Frame times, 1% lows, stalls, selection response, portrait decoding and memory. Full screen (Esc leaves). About 4 minutes; leave the mouse still.</small><br><button data-a="hudbench">Start PC HUD benchmark</button>' + (DiagHud.running ? ' <button data-a="hudcancel">Cancel</button>' : '') + (DiagHud.text ? ' <button data-a="hudcopy">Copy results</button><br><small style="white-space:pre">' + DiagHud.text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</small>' : DiagHud.note ? '<br><small>' + DiagHud.note + '</small>' : '') + '</p>'
        + '<p><b>PC HUD benchmark: extended</b> (about ' + DiagHudX.minutes + ' minutes; press F11 for full screen first)<br><small>Measures this computer (GPU, browser, refresh rate), then reloads itself: a cold load, then the same scenes under HUD 4 (portraits) and HUD 3: for each faction 30 s each of a large late battle, the camera panning across the map, rapid selection, the largest mixed selection (infantry, vehicles, aircraft) and full production queues; six restarts switching faction; memory. Leave the mouse and keys alone (a Cancel button sits bottom right). The results open by themselves at the end. Click test: 20 s of your own clicks, for the measured presentation latency.</small><br><button data-a="hudxbench">Start extended benchmark</button> <button data-a="hudxclick">Click test (20 s)</button>' + (DiagHudX.text ? ' <button data-a="hudxcopy">Copy report</button> <button data-a="hudxjson">Download JSON</button> <button data-a="hudxcsv">Download CSV</button> <button data-a="hudxshow">Show</button>' : '') + (DiagHudX.note ? '<br><small>' + DiagHudX.note + '</small>' : '') + '</p>'
        + '<p><b>Late battle (PC gameplay check)</b><br><small>The benchmark\'s battle at 19:10 (Hard 2 v 2, A Bridge Too Far, about 350 units), yours to play as the Rebels at 25% farther (z 1.60); the wheel goes out once more to 35% (z 1.48). Takes a minute or two to set up the first time.</small><br><button data-a="zoomplay">Play late battle</button></p>'
        + '<p><b>Compare builds</b><br><small>The same benchmark in each build listed with this one (the original drawing, Round 2, Round 3), one after another in the order A B C C B A, each from a fresh load, full screen. About 15 minutes; a Cancel button sits in the bottom right corner. Results upload with the diagnostics.</small><br><button data-a="zoomcmp">Compare builds</button>' + (DiagZoom.running ? ' <button data-a="zoomcancel">Cancel</button>' : '') + (DiagZoom.cmpText ? '<br><small style="white-space:pre">' + DiagZoom.cmpText + '</small>' : '') + '</p>';
      h += '<p><b>Per-phase profiler</b> ' + (D.prof ? '<b style="color:#9f9">ON</b>' : 'off') + '<br><small>Times each part of every frame (simulation, pathfinding and AI, fog, terrain, units, infantry, structures, effects, sidebar, radar, style and layout), counts WebGL draw calls and uploads, reads the GPU timer where the browser has one, frame pacing, long frames and the internal resolution. It reloads the page with <code>?diagprof=1</code>; with it on, every benchmark scene gets a profile in the report. It adds a little overhead: compare FPS with a run without it.</small><br><button data-a="prof">' + (D.prof ? 'Turn profiler off (reload)' : 'Turn profiler on (reload)') + '</button>' + (D.prof ? ' <button data-a="prof10">Profile the battle 10 s</button>' : '') + '</p>';
      h += '<p><b>Stress test</b><br><small>AI against AI on Copper Bluffs (if this device has it, else the map named), units added every 45 s: 10, 20, 40, 60, 80, 100 a side. Leave it running about 5 minutes.</small><br><button data-a="stress">Start stress test</button></p>';
      h += '<p>' + (window.RH_BUILD && window.RH_BUILD.offline ? '' : '<button data-a="flush">Upload now</button> ') + '<button data-a="hud">HUD on/off</button> <button data-a="export">Export (copy)</button>' + (window.RH_BUILD && (window.RH_BUILD.private || window.RH_BUILD.offline) ? ' <button data-a="save">Save to file</button>' : '') + ' <button data-a="close">Close</button></p>';
      h += '<p><button data-a="off">Turn diagnostics off on this device</button></p>';
      box.innerHTML = h;
      for (const b of box.querySelectorAll('button')) b.style.cssText = 'font:13px sans-serif;padding:6px 10px;margin:2px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
    };
    btn.addEventListener('click', (e) => { e.stopPropagation(); box.hidden = !box.hidden; if (!box.hidden) draw(); });
    box.addEventListener('click', (e) => {
      e.stopPropagation();
      const cb = e.target.closest('[data-f]');
      if (cb) { fl[cb.dataset.f] = cb.checked; if (cb.checked && cb.dataset.f === 'fps30') fl.fps60 = false; if (cb.checked && cb.dataset.f === 'fps60') fl.fps30 = false; return; }
      const uv = e.target.closest('[data-uv],[data-inf],[data-tc],[data-ell]');
      if (uv && typeof UNITVIS === 'object') {
        D.flush();   // (the window so far, in the old setting)
        if (uv.dataset.uv) UNITVIS.set(uv.dataset.uv);
        else if (uv.dataset.inf) UNITVIS.setInf(+uv.dataset.inf);
        else if (uv.dataset.ell) UNITVIS.P.ell = UNITVIS.P.ell > 0 ? 0 : 0.7;
        else if (UNITVIS.mode !== 'classic') { const [a, b] = uv.dataset.tc.split(',').map(Number); UNITVIS.P.sat = a; UNITVIS.P.tlum = b; }   // (this battle only)
        D.event('unitvis', UNITVIS.mode + ' inf ' + UNITVIS.P.inf);
        draw(); return;
      }
      const a = e.target.closest('[data-a]'); if (!a) return;
      const k = a.dataset.a;
      if (k === 'apply' || k === 'clear') { const f = k === 'clear' ? {} : Object.fromEntries(Object.entries(fl).filter(([, v]) => v)); D.setFlags(f); D.event('flags-set', Object.keys(f).join(',')); D.flush(); setTimeout(() => { location.hash = ''; location.reload(); }, 600); }
      else if (k === 'stress') { box.hidden = true; DiagStress.start(); }
      else if (k === 'zoombench') { box.hidden = true; DiagZoom.start(); }
      else if (k === 'zoomplay') { box.hidden = true; DiagZoom.play(); }
      else if (k === 'hudbench') { box.hidden = true; DiagHud.start().then(() => { box.hidden = false; draw(); }); }
      else if (k === 'hudcancel') { DiagHud.cancel(); }
      else if (k === 'hudxbench') { box.hidden = true; DiagHudX.start(); }
      else if (k === 'hudxclick') { box.hidden = true; DiagHudX.clickTest().then(() => { box.hidden = false; draw(); }); }
      else if (k === 'hudxcopy') { DiagHudX.copy().then(() => say('Report copied')).catch(() => { const ta = document.createElement('textarea'); ta.value = DiagHudX.text; ta.style.cssText = 'width:100%;height:240px;font:11px monospace'; box.append(ta); ta.select(); }); }
      else if (k === 'hudxjson') DiagHudX.download('json');
      else if (k === 'hudxcsv') DiagHudX.download('csv');
      else if (k === 'hudxshow') { box.hidden = true; DiagHudX.show(); }
      else if (k === 'hudcopy') { const t = DiagHud.text; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => say('Results copied: paste them to Claude')).catch(() => { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'width:100%;height:240px;font:11px monospace'; box.append(ta); ta.select(); }); }
      else if (k === 'zoomcmp') { box.hidden = true; DiagZoom.compare(); }
      else if (k === 'zoomcancel') { DiagZoom.cancel(); }
      else if (k === 'glitch') {
        box.hidden = true;   // (the panel off the screen before the frame is captured)
        say('Capturing...');
        setTimeout(() => D.glitch().then((r) => { box.hidden = false; say(r.queued ? 'Saved on this device (no connection): sent later.' : `Sent (${r.id}): ${r.checked} pictures checked, ${r.mismatches} wrong in the atlas, ${r.houses} houses in view.`); }).catch((e) => { box.hidden = false; say('Report failed: ' + ((e && e.message) || e)); }), 50);
      }
      else if (k === 'flush') { D.flush(); setTimeout(draw, 1500); }
      else if (k === 'hud') { hudOn = !hudOn; try { localStorage.setItem('rh-diag-hud', hudOn ? '1' : '0'); } catch (_) {} }
      else if (k === 'export') { const t = D.export(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => say('Copied ' + Math.round(t.length / 1024) + ' KB')).catch(() => { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'width:100%;height:200px'; box.append(ta); ta.select(); }); }
      else if (k === 'save') { const t = D.export(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'red-horizon-diag-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json'; document.body.append(a); a.click(); a.remove(); say('Saved ' + Math.round(t.length / 1024) + ' KB (Downloads)'); }
      else if (k === 'prof') { const q = new URLSearchParams(location.search); if (D.prof) q.delete('diagprof'); else q.set('diagprof', '1'); const qs = q.toString(); location.replace(location.pathname + (qs ? '?' + qs : '') + location.hash.replace(/(^#|&)diagprof=1/, '')); }
      else if (k === 'prof10' && D.prof) { box.hidden = true; D.prof.live(10).then((o) => { box.hidden = false; const t = D.prof.text(o) + '\n' + JSON.stringify(o); const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'width:100%;height:240px;font:11px monospace'; box.append(ta); ta.select(); try { navigator.clipboard.writeText(t).then(() => say('Profile copied')).catch(() => {}); } catch (_) {} }); }
      else if (k === 'close') box.hidden = true;
      else if (k === 'off') { try { localStorage.setItem('rh-diag', JSON.stringify({ on: false })); } catch (_) {} say('Diagnostics off after reload (the diagnostics build keeps it on).'); }
    });
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) { box.addEventListener(ev, (e) => e.stopPropagation()); btn.addEventListener(ev, (e) => e.stopPropagation()); }
    // The HUD: twice a second, from the last snapshot and the live counters.
    // Smart Area Attack timing (private PC test app only): the order itself and its quarter-second upkeep, timed from outside.
    const SAA = { n: 0, last: 0, max: 0, mMax: 0, done: false };
    const saaWrap = () => {
      if (SAA.done || typeof commandAreaAttack !== 'function' || typeof saaManage !== 'function') return;
      SAA.done = true;
      const o = commandAreaAttack, m = saaManage;
      window.commandAreaAttack = function () { const t = performance.now(); try { return o.apply(this, arguments); } finally { SAA.last = performance.now() - t; SAA.max = Math.max(SAA.max, SAA.last); SAA.n++; } };
      window.saaManage = function () { const t = performance.now(); try { return m.apply(this, arguments); } finally { SAA.mMax = Math.max(SAA.mMax, performance.now() - t); } };
    };
    let n = 0, sum = 0, worst = 0, t0 = performance.now(), lt = 0;
    const tick = (t) => {
      requestAnimationFrame(tick);
      if (lt) { const g = t - lt; n++; sum += g; worst = Math.max(worst, g); }
      lt = t;
      if (t - t0 < 500) return;
      hud.hidden = !hudOn;
      if (hudOn && n) {
        const s = D.last(), m = D.mem, st = D.status();
        const lines = [`${Math.round(n * 1000 / (t - t0))} fps  ${(sum / n).toFixed(1)} ms  worst ${Math.round(worst)}`];
        if (s && s.game) lines.push(`units ${s.game.units} proj ${s.game.proj} fx ${s.game.fx} pathQ ${s.game.pathQ}`);
        lines.push(`est GPU tex ${(m.texBytes / 1048576).toFixed(0)} MB rb ${(m.rbBytes / 1048576).toFixed(0)} MB  canvas ${s ? s.mem.estimated.canvas.MB : '?'} MB`);
        if (DiagStress.note && DiagStress.running) lines.push(DiagStress.note);
        if (DiagZoom.note) lines.push(DiagZoom.note);
        if (DiagHudX.running && DiagHudX.note) lines.push(DiagHudX.note);
        if (typeof UNITVIS === 'object') lines.push(`units look ${UNITVIS.mode} inf ${Math.round(UNITVIS.P.inf * 100)}%  calls ${typeof GLR === 'object' ? GLR.calls : '?'}`);
        // (private PC test app, RH_BUILD.private: the build, what draws it, the simulation's cost, the aftermath and Smart Area Attack)
        const B = window.RH_BUILD || {};
        if (B.private) {
          saaWrap();
          const c = document.getElementById('game'), gl = SAA.gl || (SAA.gl = (D.device() || {}).gl || {}), live = typeof GLR === 'object' && GLR.on;
          lines.unshift(`${B.private} ${B.app ? 'app ' + B.app + ' ' : ''}game ${B.version || (typeof VERSION === 'string' ? VERSION : '')} ${(B.commit || '').slice(0, 8)}`);
          lines.push(`${String(gl.renderer || 'no WebGL').slice(0, 70)}${live === false ? ' (2D)' : ''}`);
          lines.push(`window ${innerWidth}x${innerHeight} dpr ${(devicePixelRatio || 1).toFixed(2)} frame ${c ? c.width + 'x' + c.height : '?'} zoom ${typeof __ps === 'object' && __ps.cam ? __ps.cam.z.toFixed(2) : '?'}`);
          const SM = D.sim; if (SM && SM.steps) lines.push(`sim ${(SM.all / SM.steps).toFixed(2)} ms a step, worst ${SM.max.toFixed(1)}`);
          if (typeof G === 'object' && G) {
            const am = {}; let nA = 0; for (const a of G.aftermath || []) { nA++; am[a.k] = (am[a.k] || 0) + 1; }
            lines.push(`aftermath ${typeof amLevel === 'string' ? amLevel : '?'} ${nA}: ${Object.keys(am).map((k) => k + ' ' + am[k]).join(' ') || 'none'}`);
            lines.push(`marks ${(G.marks || []).length} effects ${(G.effects || []).length}`);
            lines.push(`SAA engagements ${Object.keys(G.saa || {}).length}  order ${SAA.n ? SAA.last.toFixed(2) + ' ms (worst ' + SAA.max.toFixed(2) + ', ' + SAA.n + ')' : 'none yet'}  upkeep worst ${SAA.mMax.toFixed(2)} ms`);
          }
          lines.push(`errors ${D.errCount()}`);
        }
        lines.push(`up ${st.sent} q ${st.queue}${st.flags.length ? '  flags ' + st.flags.join(',') : ''}`);
        hud.textContent = lines.join('\n');
      }
      t0 = t; n = sum = worst = 0;
    };
    requestAnimationFrame(tick);
  }
})();
// ---------------- Per-phase profiler (Phase 2.13; diagnostics only; OFF unless the address has diagprof=1) ----------------
// ?diagprof=1 (or #diagprof=1 in an artifact, which passes only the # part), in the diagnostics build or a developer's own copy
// with diagnostics on. Without it DiagProf is null, DIAG.prof is undefined and nothing below runs: no wrapper, no observer, no
// timer; the benchmarks behave and report exactly as before (tools/sim/diag-prof.js checks this). With it, every frame records:
//  - the main thread's JS by phase: the simulation (world.js update, DIAG.sim: grid, units, collision, projectiles, path queue,
//    production, AI and timers, effects) and, timed from outside by wrapping the game's global functions, findPath, processPaths,
//    aiThink, launchGroups and revealAround (the fog of war); the drawing (art.js drawParts: ground, crags, tree shadows, lists
//    and sort, trees, structures, units, effects, bars/labels/shroud, the WebGL hand-over and light pass) and, wrapped, drawUnit
//    split into infantry, vehicles and aircraft and by faction, drawStructure, drawTree, drawFoundation; the sidebar and the
//    radar (ui.js hudCost); sprites made this frame (models.js spriteMs); then a forced style and layout read (the DOM work of
//    this frame, done here instead of a moment later by the browser: the total is unchanged)
//  - WebGL draw calls and texture and buffer uploads (count and bytes), counted by wrapping the context's draw* / tex* calls
//  - the GPU's time per frame where the browser has EXT_disjoint_timer_query_webgl2 (gl.js R.gpuMs, the latest reading, a few
//    frames late); 'unavailable' otherwise, never guessed
//  - CPU against GPU: the frame's main-thread JS against the frame interval, and the GPU time against it
//  - frame pacing: each interval in display refreshes (the refresh period estimated from the lightest frames seen)
//  - long frames: PerformanceObserver long-animation-frame (style/layout time, the scripts that ran) and longtask; garbage
//    collection seen as falls of performance.memory (Chrome; coarse unless Chrome runs with --enable-precise-memory-info)
//  - portraits: decode() calls and how long they took to resolve, the portrait MB held
//  - the internal resolution: the game canvas and the WebGL drawing buffer in device pixels, the game's own DPR (autoRes may step
//    it down), gl.js render scale, lighter light and HD frame, the HUD's effective scale; kept apart from the CSS size and the
//    browser's devicePixelRatio (= Windows display scaling x browser zoom: a page cannot tell those two apart)
// begin()/end() make one window (DiagHud's frames() calls them, so each benchmark scene gets a .prof); live(s) profiles s seconds.
// The wrappers cost time themselves: calib() measures one timed call and end() reports the estimated overhead per frame.
const DiagProf = (() => {
  try {
    if (typeof DIAG === 'undefined' || !DIAG.on || typeof window === 'undefined') return null;
    const qs = new URLSearchParams(((location.search || '') + '&' + String(location.hash || '').replace(/^#/, '')).replace(/^\?/, ''));
    if (qs.get('diagprof') !== '1') return null;
  } catch (_) { return null; }
  const now = () => performance.now(), r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10), r2 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
  const pct = (s, q) => (s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const P = { on: true, version: 1 };
  // ---- per-frame accumulators: filled between two ui.js frames, taken at DIAG.frame ----
  const fn = {};   // name -> ms this frame (wrapped functions)
  const fnN = {};  // name -> calls this frame
  let glDraw = 0, glBind = 0, glInst = 0, glTexN = 0, glTexB = 0, glTexBig = 0, glBufN = 0, glBufB = 0, decN = 0, timedCalls = 0;
  const decMs = [];
  // ---- the window being recorded ----
  let W = null;
  function fresh(label) {
    return { label: label || null, t0: now(), gaps: [], cpu: [], gpu: [], late: [], layout: [], sum: {}, n: 0, dims: {}, loaf: [], lt: { n: 0, ms: 0 }, heap: [], gcN: 0, gcMB: 0,
      calls: [], up: [], upB: [], upK: {}, spk: [], prevF: null, bufB: [], timed: 0, ents0: ents(), pic0: picMB(), dec: { n: 0, ms: [] }, atl0: atlNow() };
  }
  const add = (o, k, v) => { if (v) o[k] = (o[k] || 0) + v; };
  // ---- the game's global functions, wrapped once the game has loaded (classic scripts: their top-level functions are properties
  // of the window, so every caller, in any script, goes through the wrapper) ----
  let wrapped = false;
  function wrapAll() {
    if (wrapped || typeof G === 'undefined') return;
    wrapped = true;
    const timed = (name, key) => {
      const o = window[name]; if (typeof o !== 'function' || o.__prof) return;
      const w = function () { const t = now(); try { return o.apply(this, arguments); } finally { fn[key] = (fn[key] || 0) + now() - t; fnN[key] = (fnN[key] || 0) + 1; timedCalls++; } };
      w.__prof = true; window[name] = w;
    };
    for (const [n, k] of [['findPath', 'sim.findPath'], ['processPaths', 'sim.pathQueue'], ['aiThink', 'sim.aiThink'], ['launchGroups', 'sim.launchGroups'], ['revealAround', 'sim.fog'],
      ['drawStructure', 'draw.structure'], ['drawTree', 'draw.tree'], ['drawFoundation', 'draw.foundation'], ['drawWater', 'draw.water'], ['lookSmoke', 'draw.smoke'],
      ['lookFxOver', 'draw.fxOver'], ['shadowBlocks', 'draw.treeShadowBlocks'], ['treeShadows', 'draw.treeShadows']]) timed(n, k);
    const du = window.drawUnit;
    if (typeof du === 'function' && !du.__prof) {
      const w = function (g, u) {
        const t = now();
        try { return du.apply(this, arguments); } finally {
          const d = now() - t, c = u && u.cls ? (u.cls === 'inf' ? 'inf' : u.cls === 'air' ? 'air' : 'veh') : 'other', f = (u && u.faction) || '?';
          fn['draw.unit.' + c] = (fn['draw.unit.' + c] || 0) + d; fnN['draw.unit.' + c] = (fnN['draw.unit.' + c] || 0) + 1;
          fn['draw.fac.' + f] = (fn['draw.fac.' + f] || 0) + d; fnN['draw.fac.' + f] = (fnN['draw.fac.' + f] || 0) + 1; timedCalls++;
        }
      };
      w.__prof = true; window.drawUnit = w;
    }
  }
  // ---- WebGL: draw calls and uploads, counted (not timed) ----
  function hookGL(Ctx) {
    if (!Ctx) return;
    const Pr = Ctx.prototype;
    const cnt = (name, f) => { const o = Pr[name]; if (typeof o !== 'function') return; Pr[name] = function () { try { f(arguments); } catch (_) {} return o.apply(this, arguments); }; };
    for (const n of ['drawArrays', 'drawElements', 'drawRangeElements']) cnt(n, () => { glDraw++; });
    cnt('bindTexture', () => { glBind++; });
    for (const n of ['drawArraysInstanced', 'drawElementsInstanced', 'drawArraysInstancedANGLE', 'drawElementsInstancedANGLE']) cnt(n, () => { glDraw++; glInst++; });
    const tex = (b, kind, w, h) => { glTexN++; glTexB += b; if (b >= 1048576) glTexBig++; if (traceMin && w * h >= traceMin) traceUp(kind + ' ' + w + 'x' + h); if (W) { const k = kind + ' ' + (w == null ? '?' : w + 'x' + h); const u = W.upK[k] || (W.upK[k] = [0, 0]); u[0]++; u[1] += b; } };
    const wh = (a, i) => { const s = a[i]; return s ? [s.videoWidth || s.naturalWidth || s.codedWidth || s.width || 0, s.videoHeight || s.naturalHeight || s.codedHeight || s.height || 0] : [0, 0]; };
    cnt('texImage2D', (a) => { const [w, h] = a.length >= 8 ? [a[3], a[4]] : wh(a, 5); tex(w * h * 4, 'image', w, h); });
    cnt('texSubImage2D', (a) => { const [w, h] = a.length >= 8 ? [a[4], a[5]] : wh(a, 6); tex(w * h * 4, 'sub', w, h); });
    cnt('texImage3D', (a) => tex(a[3] * a[4] * a[5] * 4, 'image3d', a[3], a[4]));
    cnt('texSubImage3D', (a) => tex(a[5] * a[6] * a[7] * 4, 'sub3d', a[5], a[6]));
    cnt('compressedTexImage2D', (a) => tex(a[6] && a[6].byteLength || 0, 'compressed', a[3], a[4]));
    cnt('compressedTexSubImage2D', (a) => tex(a[7] && a[7].byteLength || 0, 'compressedSub', a[4], a[5]));
    cnt('bufferData', (a) => { glBufN++; glBufB += typeof a[1] === 'number' ? a[1] : (a[1] && a[1].byteLength) || 0; });
    cnt('bufferSubData', (a) => { glBufN++; glBufB += (a[2] && a[2].byteLength) || 0; });
  }
  hookGL(window.WebGL2RenderingContext); hookGL(window.WebGLRenderingContext);
  // (P.trace(minPx): where uploads of at least minPx pixels come from, by call stack; P.traceTake() returns and clears. For finding
  // which picture is re-uploaded every frame; costs a stack trace per such upload, so only while asked for)
  let traceMin = 0; const traceRec = {};
  function traceUp(k) { const st = String(new Error().stack || '').split('\n').slice(3, 8).map((l) => l.trim().replace(/^at /, '').replace(/\(?(https?|file|app):\/\/[^)]*\/([^/)]+)\)?/, '$2')).join(' < '); const key = k + ' | ' + st; traceRec[key] = (traceRec[key] || 0) + 1; }
  P.trace = (minPx) => { traceMin = minPx || 65536; };
  P.traceTake = () => { traceMin = 0; const o = Object.assign({}, traceRec); for (const k in traceRec) delete traceRec[k]; return o; };
  // ---- portraits: HTMLImageElement.decode() calls and their time to resolve (decoding runs off the main thread) ----
  try {
    const od = HTMLImageElement.prototype.decode;
    if (typeof od === 'function') HTMLImageElement.prototype.decode = function () { const t = now(); decN++; const p = od.apply(this, arguments); p.then(() => decMs.push(now() - t), () => {}); return p; };
  } catch (_) {}
  // ---- long frames and long tasks ----
  const LOAF = [];
  try {
    const sup = (PerformanceObserver.supportedEntryTypes || []);
    P.loafSupported = sup.includes('long-animation-frame'); P.longtaskSupported = sup.includes('longtask');
    if (P.loafSupported) new PerformanceObserver((l) => { for (const e of l.getEntries()) {
      const sc = (e.scripts || []).map((s) => ({ fn: s.sourceFunctionName || '', inv: s.invoker || '', ms: Math.round(s.duration), fsl: Math.round(s.forcedStyleAndLayoutDuration || 0) })).sort((a, b) => b.ms - a.ms).slice(0, 3);
      const rec = { at: Math.round(e.startTime), ms: Math.round(e.duration), block: Math.round(e.blockingDuration || 0), styleLayout: e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : null,
        render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : null, scripts: sc };
      if (W && W.loaf.length < 40) W.loaf.push(rec); LOAF.push(rec); if (LOAF.length > 40) LOAF.shift();
    } }).observe({ type: 'long-animation-frame', buffered: false });
    if (P.longtaskSupported) new PerformanceObserver((l) => { for (const e of l.getEntries()) if (W) { W.lt.n++; W.lt.ms += e.duration; } }).observe({ type: 'longtask', buffered: false });
  } catch (_) {}
  // ---- the refresh period: the lowest median of 30-frame blocks seen this session (menus and light scenes run at the display's rate) ----
  let blk = [], period = null, lastT = 0;
  // ---- helpers read at each frame ----
  function ents() {
    try {
      if (typeof G === 'undefined' || !G || !G.entities) return null;
      const o = { units: 0, inf: 0, veh: 0, air: 0, bld: 0, fx: (G.effects || []).length, proj: (G.projectiles || []).length, byFac: {} };
      for (const e of G.entities) { if (!e.alive) continue; if (e.kind === 'unit') { o.units++; o[e.cls === 'inf' ? 'inf' : e.cls === 'air' ? 'air' : 'veh']++; const f = e.faction || '?'; o.byFac[f] = (o.byFac[f] || 0) + 1; } else if (e.kind === 'bld') o.bld++; }
      return o;
    } catch (_) { return null; }
  }
  // gl.js's picture atlases: pictures drawn with a texture of their own because every page was in use (R.atlFull), pages emptied
  function atlNow() { try { if (typeof GLR !== 'object' || !GLR) return null; const d = GLR.diag ? GLR.diag() : {}; return { full: GLR.atlFull || 0, emptied: d.atlEmptied || 0, ownTex: d.texOf || 0, ownTexMB: d.texOfMB || 0, pages: d.atlPages || 0 }; } catch (_) { return null; } }
  function picMB() { try { return window.__ps && __ps.portraits ? r1(__ps.portraits.decoded / 1048576) : null; } catch (_) { return null; } }
  function hudInfo() {
    const o = {};
    try {
      const b = document.body.classList; o.hud = b.contains('hud4') ? 'r4' : b.contains('hud2') ? 'r3' : 'old';
      if (typeof hudScaleInfo === 'function') o.info = hudScaleInfo();
      else if (window.__ps && typeof __ps.hudScaleInfo === 'function') o.info = __ps.hudScaleInfo();
      o.setting = window.__ps ? __ps.hudScale : null;
      o.k = (getComputedStyle(document.documentElement).getPropertyValue('--hk') || '').trim() || null;   // (the factor applied: HUD 4 only)
      const s = document.getElementById('sidebar'); o.sidebarPx = s ? Math.round(s.getBoundingClientRect().width) : null;
    } catch (_) {}
    return o;
  }
  function resKey() {
    const gc = document.getElementById('game'), glc = document.getElementById('gl');
    const cssW = gc ? parseFloat(gc.style.width) || gc.clientWidth : 0;
    let k = (gc ? gc.width + 'x' + gc.height : '-') + ' (game DPR ' + (gc && cssW ? r2(gc.width / cssW) : '-') + ')';
    if (glc) k += ' gl ' + glc.width + 'x' + glc.height;
    if (typeof GLR === 'object' && GLR) {
      k += ' rs ' + GLR.rs + (GLR.frs != null ? ' frs ' + GLR.frs : '') + (GLR.lite ? ' LITE' : '');
      try { if (GLR.targets) { const t = GLR.targets(); if (t && t.frame) k += ' frame ' + (Array.isArray(t.frame) ? t.frame.join('x') : JSON.stringify(t.frame)); } } catch (_) {}
    }
    return k;
  }
  // ---- the frame tick (DIAG.frame, wrapped) ----
  let prevSim = null, prevHud = null;
  function simDelta() {
    const S = DIAG.sim; if (!S) return null;
    const cur = { steps: S.steps, all: S.all, grid: S.grid, units: S.units, sep: S.sep, proj: S.proj, path: S.path, prod: S.prod, ai: S.ai, eff: S.eff, other: S.other };
    let d = cur;
    if (prevSim && cur.steps >= prevSim.steps) { d = {}; for (const k in cur) d[k] = cur[k] - prevSim[k]; }   // (diag.js snapshot() zeroes DIAG.sim every 10 s: then the whole is new)
    prevSim = cur; return d;
  }
  function hudDelta() {
    const h = window.__ps && __ps.hudCost; if (!h) return null;
    const cur = { ms: h.ms || 0, radar: h.radar || 0 };
    const d = prevHud ? { sidebar: cur.ms - prevHud.ms, radar: cur.radar - prevHud.radar } : { sidebar: 0, radar: 0 };
    prevHud = cur; return d;
  }
  let sbEl = null;
  function tick(t, upd, drw, oth, state) {
    wrapAll();
    const tIn = now();
    // the DOM's style and layout for this frame, forced here (otherwise the browser does it just after, before painting)
    let lay = 0;
    try { if (!sbEl || !sbEl.isConnected) sbEl = document.getElementById('sidebar'); const a = now(); if (sbEl) sbEl.getBoundingClientRect(); lay = now() - a; } catch (_) {}
    const sim = simDelta(), hud = hudDelta();
    const gap = lastT ? t - lastT : null; lastT = t;
    if (gap != null && gap > 0 && gap < 250 && !document.hidden) {
      blk.push(gap); if (blk.length >= 30) { const s = blk.slice().sort((a, b) => a - b), m = s[15]; if (period == null || m < period) period = m; blk = []; }
    }
    if (W && gap != null && state == null) {   // (battle frames only: not loading or paused)
      const w = W; w.n++;
      w.gaps.push(gap);
      const cpu = (upd || 0) + (drw || 0) + (oth || 0) + lay; w.cpu.push(cpu); w.layout.push(lay);
      w.late.push(Math.max(0, tIn - t - (upd || 0) - (drw || 0) - (oth || 0)));
      add(w.sum, 'upd', upd); add(w.sum, 'drw', drw); add(w.sum, 'oth', oth);
      if (sim) for (const k in sim) add(w.sum, 'sim.' + k, sim[k]);
      if (hud) { add(w.sum, 'hud.sidebar', hud.sidebar); add(w.sum, 'hud.radar', hud.radar); if (hud.sidebar > (w.sbMax || 0)) w.sbMax = hud.sidebar; if (hud.radar > (w.rdMax || 0)) w.rdMax = hud.radar; }
      if (typeof drawParts === 'object') for (const k in drawParts) add(w.sum, 'dp.' + k, drawParts[k]);
      for (const k in fn) { add(w.sum, 'fn.' + k, fn[k]); add(w.sum, 'fnN.' + k, fnN[k]); }
      if (typeof spriteMs === 'number') { add(w.sum, 'sprite.ms', spriteMs); add(w.sum, 'sprite.n', spriteN); }
      w.calls.push(glDraw); add(w.sum, 'gl.inst', glInst); add(w.sum, 'gl.bind', glBind); w.up.push(glTexN); w.upB.push(glTexB); add(w.sum, 'gl.texBig', glTexBig); add(w.sum, 'gl.bufN', glBufN); w.bufB.push(glBufB);
      if (typeof GLR === 'object' && GLR) { add(w.sum, 'gl.gameCalls', GLR.calls || 0); add(w.sum, 'gl.quads', GLR.quads || 0); if (GLR.gpuMs != null) w.gpu.push(GLR.gpuMs); }
      if (performance.memory) { const h = performance.memory.usedJSHeapSize / 1048576, p = w.heap.length ? w.heap[w.heap.length - 1] : null; w.heap.push(h); if (p != null && p - h > 1) { w.gcN++; w.gcMB += p - h; } }
      const dk = resKey(); w.dims[dk] = (w.dims[dk] || 0) + 1;
      // slow frames (the 1% lows): this frame's parts kept when its interval is 1.8x the window's running mean and over 20 ms. The
      // interval ends at this frame's start, so the previous frame's parts (prevF) are kept beside it: either can hold the cause.
      const curF = { upd: r1(upd), drw: r1(drw), oth: r1(oth), lay: r1(lay), sb: hud ? r1(hud.sidebar) : null, spr: typeof spriteMs === 'number' ? r1(spriteMs) : null, up: glTexN, upMB: r2(glTexB / 1048576), calls: glDraw,
        gpu: typeof GLR === 'object' && GLR && GLR.gpuMs != null ? r1(GLR.gpuMs) : null, heapD: w.heap.length > 1 ? r1(w.heap[w.heap.length - 1] - w.heap[w.heap.length - 2]) : null };
      const runMean = w.gaps.reduce((a, b) => a + b, 0) / w.gaps.length;
      if (w.n > 5 && gap > 20 && gap > 1.8 * runMean) { w.spk.push({ gap: r1(gap), prev: w.prevF, cur: curF }); if (w.spk.length > 60) { w.spk.sort((a, b) => b.gap - a.gap); w.spk.length = 30; } }
      w.prevF = curF;
      w.timed += timedCalls;
      w.dec.n += decN; while (decMs.length) w.dec.ms.push(decMs.shift());
    }
    for (const k in fn) { fn[k] = 0; fnN[k] = 0; }
    glDraw = glBind = glInst = glTexN = glTexB = glTexBig = glBufN = glBufB = 0; decN = 0; timedCalls = 0;
    if (!W) decMs.length = 0;
  }
  // DIAG.frame is wrapped once here; DiagZoom's measure() wraps over it for its windows and puts it back.
  const of = DIAG.frame;
  DIAG.frame = function (t, upd, drw, oth, state) { try { tick(t, upd, drw, oth, state); } catch (e) { DIAG.err && DIAG.err('diagprof', e); } return of.apply(this, arguments); };
  // The cost of one timed wrapper call (two performance.now and the bookkeeping), for the overhead estimate.
  let callUs = null;
  function calib() {
    if (callUs != null) return callUs;
    const f = function () {}; let acc = 0; const N = 20000, t0 = now();
    for (let i = 0; i < N; i++) { const t = now(); try { f(); } finally { acc += now() - t; } }
    return (callUs = r2((now() - t0) / N * 1000));
  }
  P.begin = (label) => { calib(); W = fresh(label); };
  P.end = () => { const w = W; W = null; return w ? summary(w) : null; };
  P.live = (s) => new Promise((res) => { P.begin('live ' + s + ' s'); setTimeout(() => res(P.end()), s * 1000); });
  P.period = () => period;
  function summary(w) {
    const n = w.n || 1, per = (k) => r2((w.sum[k] || 0) / n), gs = w.gaps.slice().sort((a, b) => a - b), mean = avg(w.gaps);
    const o = { label: w.label, frames: w.n, seconds: r1((now() - w.t0) / 1000) };
    if (!w.n) return o;
    o.frame = { avgMs: r2(mean), p50: r1(pct(gs, 0.5)), p95: r1(pct(gs, 0.95)), p99: r1(pct(gs, 0.99)), max: r1(gs[gs.length - 1]) };
    // main thread: the game's own frame (update + drawing + the rest) and the forced style/layout; what is left of the interval is
    // outside this page's frame JS (the browser before our callback, compositing, GPU waits, vsync, other tasks)
    const cs = w.cpu.slice().sort((a, b) => a - b), cpuAvg = avg(w.cpu);
    o.main = { jsAvg: r2(cpuAvg), jsP95: r1(pct(cs, 0.95)), sim: per('upd'), draw: per('drw'), hudAndRest: per('oth'), styleLayout: r2(avg(w.layout)), beforeFrame: r2(avg(w.late)), outside: r2(mean - cpuAvg - avg(w.late)) };
    o.sim = { steps: r2((w.sum['sim.steps'] || 0) / n), perFrame: { all: per('sim.all'), grid: per('sim.grid'), units: per('sim.units'), collide: per('sim.sep'), proj: per('sim.proj'), pathQueue: per('sim.path'), prod: per('sim.prod'), aiTimersFog: per('sim.ai'), effects: per('sim.eff'), other: per('sim.other') },
      wrapped: { findPath: per('fn.sim.findPath'), findPathCalls: per('fnN.sim.findPath'), processPaths: per('fn.sim.pathQueue'), aiThink: per('fn.sim.aiThink'), launchGroups: per('fn.sim.launchGroups'), fog: per('fn.sim.fog') } };
    const dp = {}; if (typeof drawParts === 'object') for (const k in drawParts) { const v = per('dp.' + k); if (v) dp[k] = v; }
    o.drawParts = dp;
    const units = {}, fac = {};
    for (const c of ['inf', 'veh', 'air', 'other']) if (w.sum['fn.draw.unit.' + c]) units[c] = { ms: per('fn.draw.unit.' + c), drawn: r1((w.sum['fnN.draw.unit.' + c] || 0) / n) };
    for (const k in w.sum) { const m = /^fn\.draw\.fac\.(.+)$/.exec(k); if (m) fac[m[1]] = { ms: per(k), drawn: r1((w.sum['fnN.draw.fac.' + m[1]] || 0) / n) }; }
    o.draw = { units, byFaction: fac, structure: { ms: per('fn.draw.structure'), drawn: r1((w.sum['fnN.draw.structure'] || 0) / n) }, foundation: per('fn.draw.foundation'), tree: { ms: per('fn.draw.tree'), drawn: r1((w.sum['fnN.draw.tree'] || 0) / n) },
      water: per('fn.draw.water'), smoke: per('fn.draw.smoke'), fxOver: per('fn.draw.fxOver'), treeShadows: r2(per('fn.draw.treeShadowBlocks') + per('fn.draw.treeShadows')),
      spritesMade: { ms: per('sprite.ms'), n: per('sprite.n') }, note: 'drawUnit and drawStructure include their shadows and the WebGL recording; the GPU work is not in these' };
    o.hud = { sidebar: per('hud.sidebar'), sidebarMax: r1(w.sbMax || 0), radar: per('hud.radar'), radarMax: r1(w.rdMax || 0) };
    const cl = w.calls.slice().sort((a, b) => a - b), ub = w.upB.slice().sort((a, b) => a - b);
    o.gl = { drawCalls: r1(avg(w.calls)), drawCallsP95: pct(cl, 0.95), instanced: r1((w.sum['gl.inst'] || 0) / n), gameCalls: r1((w.sum['gl.gameCalls'] || 0) / n), quads: Math.round((w.sum['gl.quads'] || 0) / n),
      texUploads: r2(avg(w.up)), texUploadMB: r2(avg(w.upB) / 1048576), texUploadMBp95: r2(pct(ub, 0.95) / 1048576), framesWithUpload: Math.round(w.up.filter((x) => x > 0).length / n * 100), bigUploads1MB: (w.sum['gl.texBig'] || 0),
      textureBinds: r1((w.sum['gl.bind'] || 0) / n), atlas: (() => { const a = w.atl0, b = atlNow(); return a && b ? { ownTextureDraws: b.full - a.full, pagesEmptied: b.emptied - a.emptied, ownTextures: b.ownTex, ownTexturesMB: b.ownTexMB, pages: b.pages } : null; })(),
      bufUploads: r1((w.sum['gl.bufN'] || 0) / n), bufMB: r2(avg(w.bufB) / 1048576),
      uploadsBySize: Object.entries(w.upK).sort((a, b) => b[1][1] - a[1][1]).slice(0, 6).map(([k, v]) => k + ': ' + r2(v[0] / n) + '/frame, ' + r2(v[1] / n / 1048576) + ' MB/frame') };
    if (w.gpu.length) { const g = w.gpu.slice().sort((a, b) => a - b); o.gpu = { timer: 'EXT_disjoint_timer_query_webgl2', avgMs: r2(avg(w.gpu)), p50: r1(pct(g, 0.5)), p95: r1(pct(g, 0.95)), samples: w.gpu.length }; }
    else o.gpu = { timer: 'unavailable (no EXT_disjoint_timer_query_webgl2 or no reading yet): GPU time not measured' };
    // CPU against GPU, frame by frame: main-thread-bound when the frame's JS fills 85% of its interval; GPU-bound (timer only) when
    // the GPU's time does; otherwise neither (vsync, the compositor or something outside the page)
    let mb = 0, gb = 0;
    const gAvg = w.gpu.length ? avg(w.gpu) : null;
    for (let i = 0; i < w.gaps.length; i++) { if (w.cpu[i] >= 0.85 * w.gaps[i]) mb++; else if (gAvg != null && gAvg >= 0.85 * w.gaps[i]) gb++; }
    o.bound = { mainThreadPct: Math.round(mb / n * 100), gpuPct: gAvg == null ? null : Math.round(gb / n * 100), neitherPct: Math.round((n - mb - gb) / n * 100),
      note: gAvg == null ? 'no GPU timer: GPU-bound cannot be told from vsync or compositor waits' : 'GPU per frame from the timer (its window average against each interval)' };
    if (period) {
      const h = { 1: 0, 2: 0, 3: 0, 4: 0, '5+': 0 };
      for (const g of w.gaps) { const k = Math.max(1, Math.round(g / period)); h[k >= 5 ? '5+' : k]++; }
      for (const k in h) h[k] = Math.round(h[k] / n * 100);
      o.pacing = { refreshHz: r1(1000 / period), periodMs: r2(period), refreshesPerFramePct: h, note: 'refresh estimated from the lightest frames seen this session' };
    } else o.pacing = { refreshHz: null, note: 'not estimated yet' };
    o.longFrames = { loaf: P.loafSupported ? w.loaf.length : 'unsupported', loafTop: w.loaf.slice().sort((a, b) => b.ms - a.ms).slice(0, 3), longtasks: P.longtaskSupported ? w.lt.n : 'unsupported', longtaskMs: Math.round(w.lt.ms),
      gcFalls: performance.memory ? w.gcN : 'no performance.memory', gcFallMB: r1(w.gcMB), heapMB: w.heap.length ? r1(w.heap[w.heap.length - 1]) : null };
    o.slowFrames = w.spk.slice().sort((a, b) => b.gap - a.gap).slice(0, 8);
    o.portraits = { decodeCalls: w.dec.n, decodeResolveMsP50: r1(pct(w.dec.ms.slice().sort((a, b) => a - b), 0.5)), heldMB0: w.pic0, heldMB: picMB() };
    o.counts = { onScreen: { units: r1((w.sum['dp.nUnit'] || 0) / n), structures: r1((w.sum['dp.nBld'] || 0) / n), trees: r1((w.sum['dp.nTree'] || 0) / n), effects: r1((w.sum['dp.nFx'] || 0) / n) }, start: w.ents0, end: ents() };
    o.resolution = { css: innerWidth + 'x' + innerHeight, devicePixelRatio: devicePixelRatio || 1, screen: screen.width + 'x' + screen.height, physicalEstimate: Math.round(screen.width * (devicePixelRatio || 1)) + 'x' + Math.round(screen.height * (devicePixelRatio || 1)),
      internal: Object.entries(w.dims).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' (' + Math.round(v / n * 100) + '% of frames)'), hud: hudInfo(),
      note: 'devicePixelRatio = Windows display scaling x browser zoom (not separable in a page); internal = the game canvas and WebGL buffer in device px' };
    // (Phase 2.14: the run's conditions in one place, read at the end of the window: the display refresh (estimated, above), the
    // framebuffer actually drawn into, whether GPU timing exists in this browser at all, the game's automatic resolution step and
    // the lighting step. Read only; nothing here changes the game.)
    o.state = (() => {
      const st = {};
      try {
        const gc = document.getElementById('game'), glc = document.getElementById('gl'), cssW = gc ? parseFloat(gc.style.width) || gc.clientWidth : 0;
        const gameDpr = gc && cssW ? r2(gc.width / cssW) : null, native = devicePixelRatio || 1;
        let ctx = null; try { ctx = glc && (glc.getContext('webgl2') || glc.getContext('webgl')); } catch (_) {}
        st.refreshHz = o.pacing && o.pacing.refreshHz != null ? o.pacing.refreshHz : null;
        st.framebuffer = { game: gc ? gc.width + 'x' + gc.height : null, glCanvas: glc ? glc.width + 'x' + glc.height : null, glDrawingBuffer: ctx ? ctx.drawingBufferWidth + 'x' + ctx.drawingBufferHeight : null };
        const exts = ctx && ctx.getSupportedExtensions ? ctx.getSupportedExtensions() || [] : [];
        st.gpuTiming = { available: exts.includes('EXT_disjoint_timer_query_webgl2'), readings: w.gpu.length };
        st.autoRes = { nativeDpr: native, gameDpr, lowered: gameDpr != null && gameDpr < Math.min(native, 3) - 0.01 };
        st.lighting = typeof GLR === 'object' && GLR ? { lite: !!GLR.lite, liteSwitches: GLR.liteN || 0, lightScale: GLR.lightScale != null ? GLR.lightScale : null, renderScale: GLR.rs != null ? GLR.rs : null, frameStep: GLR.frs != null ? GLR.frs : null } : { webgl: false };
      } catch (e) { st.error = String(e).slice(0, 80); }
      return st;
    })();
    const callsPerFrame = w.timed / n;
    o.overhead = { timedCallsPerFrame: Math.round(callsPerFrame), usPerCall: callUs, estMsPerFrame: r2(callsPerFrame * (callUs || 0) / 1000), styleLayoutForced: true };
    return o;
  }
  // One-line text per window (the benchmark reports add these under each scene when the profiler is on)
  P.text = (o, pad) => {
    if (!o || !o.frame) return '';
    pad = pad || '';
    const m = o.main, s = o.sim, d = o.drawParts, u = o.draw.units, f = (v) => (v == null ? '-' : v);
    const L = [];
    L.push(`${pad}profile: frame ${o.frame.avgMs} ms (p95 ${o.frame.p95}); main-thread JS ${m.jsAvg} ms = sim ${m.sim} + draw ${m.draw} + hud/rest ${m.hudAndRest} + style/layout ${m.styleLayout}; before frame ${m.beforeFrame}; outside JS ${m.outside}`);
    L.push(`${pad}  sim/step-sum: grid ${s.perFrame.grid} units ${s.perFrame.units} collide ${s.perFrame.collide} proj ${s.perFrame.proj} pathQ ${s.perFrame.pathQueue} (findPath ${s.wrapped.findPath}, ${s.wrapped.findPathCalls}/frame) prod ${s.perFrame.prod} ai+timers ${s.perFrame.aiTimersFog} (aiThink ${s.wrapped.aiThink}, groups ${s.wrapped.launchGroups}, fog ${s.wrapped.fog}) fx ${s.perFrame.effects}; ${s.steps} steps/frame`);
    L.push(`${pad}  draw: ` + Object.entries(d).filter(([k]) => !/^n[A-Z]/.test(k)).map(([k, v]) => k + ' ' + v).join(' ') + ` | units inf ${u.inf ? u.inf.ms + '/' + u.inf.drawn : '-'} veh ${u.veh ? u.veh.ms + '/' + u.veh.drawn : '-'} air ${u.air ? u.air.ms + '/' + u.air.drawn : '-'} (ms/drawn)` +
      ` | by faction ${Object.entries(o.draw.byFaction).map(([k, v]) => k + ' ' + v.ms + '/' + v.drawn).join(' ')} | structures ${o.draw.structure.ms}/${o.draw.structure.drawn} | water ${o.draw.water} smoke ${o.draw.smoke} fx-over ${o.draw.fxOver} tree shadows ${o.draw.treeShadows} | sprites made ${o.draw.spritesMade.ms} ms (${o.draw.spritesMade.n}) | hud sidebar ${o.hud.sidebar} (max ${o.hud.sidebarMax}) radar ${o.hud.radar} (max ${o.hud.radarMax})`);
    L.push(`${pad}  gl: ${o.gl.drawCalls} draw calls/frame (p95 ${o.gl.drawCallsP95}), ${o.gl.textureBinds} texture binds, ${o.gl.quads} quads; atlas ${o.gl.atlas ? 'pages emptied ' + o.gl.atlas.pagesEmptied + ', own-texture draws ' + o.gl.atlas.ownTextureDraws + ', own textures ' + o.gl.atlas.ownTextures : '-'}; tex uploads ${o.gl.texUploads}/frame ${o.gl.texUploadMB} MB (p95 ${o.gl.texUploadMBp95}, ${o.gl.framesWithUpload}% of frames, ${o.gl.bigUploads1MB} over 1 MB); buffers ${o.gl.bufMB} MB/frame; biggest: ${(o.gl.uploadsBySize || []).slice(0, 3).join('; ')}; GPU ${o.gpu.avgMs != null ? o.gpu.avgMs + ' ms (p95 ' + o.gpu.p95 + ')' : 'timer unavailable'}`);
    L.push(`${pad}  bound: main thread ${o.bound.mainThreadPct}% GPU ${f(o.bound.gpuPct)}% neither ${o.bound.neitherPct}%; pacing ${o.pacing.refreshHz ? '@' + o.pacing.refreshHz + ' Hz ' + Object.entries(o.pacing.refreshesPerFramePct).map(([k, v]) => k + 'x ' + v + '%').join(' ') : 'n/a'}; slow frames ${o.slowFrames.length ? o.slowFrames.slice(0, 3).map((x) => x.gap + 'ms[js ' + r1(x.prev ? x.prev.upd + x.prev.drw + x.prev.oth : 0) + '/' + r1(x.cur.upd + x.cur.drw + x.cur.oth) + (x.prev && x.prev.spr ? ' spr ' + x.prev.spr : '') + (x.prev && x.prev.heapD < -1 ? ' gc' : '') + ']').join(' ') : 'none'}; long frames ${o.longFrames.loaf}, long tasks ${o.longFrames.longtasks}, heap falls ${o.longFrames.gcFalls}; overhead ~${o.overhead.estMsPerFrame} ms/frame`);
    const h = o.resolution.hud || {};
    { const S = o.state || {}, fb = S.framebuffer || {}, au = S.autoRes || {}, li = S.lighting || {};
      L.push(`${pad}  conditions: refresh ${S.refreshHz != null ? S.refreshHz + ' Hz' : 'not estimated'}; framebuffer game ${fb.game} gl ${fb.glCanvas} buffer ${fb.glDrawingBuffer}; GPU timing ${S.gpuTiming ? (S.gpuTiming.available ? 'available (' + S.gpuTiming.readings + ' readings)' : 'not available in this browser') : '-'}; auto-resolution ${au.lowered ? 'LOWERED' : 'full'} (game DPR ${au.gameDpr} of ${au.nativeDpr}); lighting ${li.webgl === false ? 'no WebGL' : (li.lite ? 'LITE' : 'full') + ' (light scale ' + li.lightScale + ', switches ' + li.liteSwitches + ', render scale ' + li.renderScale + (li.frameStep != null ? ', frame step ' + li.frameStep : '') + ')'}`); }
    L.push(`${pad}  resolution: CSS ${o.resolution.css} DPR ${o.resolution.devicePixelRatio}; internal ${o.resolution.internal.join('; ')}; HUD ${h.hud} setting ${f(h.setting)} factor ${f(h.k)} sidebar ${f(h.sidebarPx)} px${h.info ? ' ' + JSON.stringify(h.info) : ''}; on screen: ${o.counts.onScreen.units} units ${o.counts.onScreen.structures} structures ${o.counts.onScreen.trees} trees ${o.counts.onScreen.effects} fx`);
    return L.join('\n');
  };
  DIAG.prof = P;
  try { DIAG.event('diagprof', 'per-phase profiler on'); } catch (_) {}
  return P;
})();

// The stress test (Phase 2): a repeatable AI-against-AI battle with more and more units fighting in the middle.
// Copper Bluffs is looked for among this device's maps (a map made in the editor is kept on the device only); without it
// the test says so and uses A Bridge Too Far. Seed fixed (STRESS_SEED) so every run is the same battle.
const DiagStress = (() => {
  const STRESS_SEED = 424242, STAGE_S = 45, ADD = [10, 20, 40, 60, 80, 100];
  const MIX = { allies: ['mtank', 'rifle', 'rocket', 'ltank', 'arty'], soviets: ['htank', 'rifle', 'grenadier', 'v2rl', 'htank'] };
  let run = null;
  function findMap() {
    if (typeof MAPS === 'undefined') return null;
    for (const id in MAPS) if (MAPS[id] && /copper\s*bluffs?/i.test(MAPS[id].name || id)) return id;
    return null;
  }
  function spawnWave(n) {
    const sides = G.teams.filter((t) => !t.out);
    for (const t of sides) {
      const foe = G.teams.find((o) => o.id !== t.id && (o.id % 2) !== (t.id % 2)) || G.teams.find((o) => o.id !== t.id);
      if (!foe) continue;
      const sx = (t.start.cx + 0.5) * CELL, sy = (t.start.cy + 0.5) * CELL, fx = (foe.start.cx + 0.5) * CELL, fy = (foe.start.cy + 0.5) * CELL;
      // gather point: a third of the way towards the enemy, so the fight meets in the middle
      const gx = sx + (fx - sx) * 0.3, gy = sy + (fy - sy) * 0.3, made = [];
      const mix = MIX[t.faction] || MIX.allies;
      for (let i = 0; i < n; i++) {
        const type = mix[i % mix.length];
        if (!UNIT_DEFS[type]) continue;
        const a = (i / n) * Math.PI * 2, r = CELL * (2 + (i % 5));
        let c = cellOfPos(gx + Math.cos(a) * r, gy + Math.sin(a) * r);
        if (typeof nearestFreeCell === 'function' && !freeCell(c)) c = nearestFreeCell(c, 12);
        if (c < 0 || c === undefined || c === null) continue;
        made.push(addUnit(type, t, (cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL));
      }
      const us = made.filter(Boolean);
      if (us.length && typeof commandAttackMove === 'function') commandAttackMove(us, fx, fy);
    }
  }
  function tick() {
    if (!run || typeof G === 'undefined' || !G || G !== run.g) { if (run) DIAG.stage('stress ended (battle changed)'); run = null; return; }
    const k = Math.floor(G.t / STAGE_S);
    if (k > run.k && run.k < ADD.length - 1) {
      run.k = Math.min(k, ADD.length - 1);
      spawnWave(ADD[run.k]);
      DIAG.stage({ stage: run.k + 1, added: ADD[run.k], gt: Math.round(G.t) });
      DIAG.flush();
    }
    setTimeout(tick, 1000);
  }
  function start() {
    try {
      const id = findMap();
      DiagStress.note = id ? 'Stress test on ' + MAPS[id].name : 'Copper Bluffs not on this device: stress test on A Bridge Too Far';
      if (!id) DIAG.event('stress-note', 'Copper Bluffs is not among this device\'s maps (maps made in the editor stay on the device where they were made: export it there and import it here in the Map editor). Using A Bridge Too Far for now.');
      const ps = window.__ps;
      ps.diagStart(id || 'bridge', STRESS_SEED);
      run = { g: G, k: -1, map: id || 'bridge' };
      DIAG.battle('stress');
      DIAG.stage({ stage: 0, map: id || 'bridge', found: !!id, seed: STRESS_SEED });
      run.k = 0; spawnWave(ADD[0]); DIAG.stage({ stage: 1, added: ADD[0], gt: 0 });
      setTimeout(tick, 1000);
    } catch (e) { DIAG.err && DIAG.err('stress', e); }
  }
  return { start, get running() { return !!run; } };
})();
// Frame benchmark (owner, 2026-12-16; grew out of the zoom test of 2026-12-15): one repeatable late battle measured at the PC wide
// view's zooms, frame by frame, with where each frame's main-thread time went. Also run headless by tools/sim/frame-bench.js
// (software rendering: compare runs with each other only, never with real hardware).
// - The battle: seed 20261215 on A Bridge Too Far, Rebels and Allies against Soviets and Allies, all Hard computer players. Run on
//   to SNAP_T in fixed steps with Math.random seeded and the path search's clock pinned (clockFix), so every computer makes the
//   same battle (Z.scene.sig says so: compare it between runs). The game's own loop takes no steps meanwhile.
// - Each window: the battle put back to that moment (SaveGame.revive into the same G: ground, renderer and caches kept), the camera
//   on the same spot (the densest army at that moment) at one zoom, WARM_S to settle, then WIN_S measured while the battle plays on
//   (seeded, so it plays out the same in every window). Zooms in turns, ROUNDS times.
// - Per frame (from ui.js frame via DIAG.frame): the gap between frames, the simulation (update), the drawing (art.js drawParts by
//   part, 'sort' the depth sort, 'gpu' handing the list to WebGL), the rest of the frame's script (sidebar, radar, cursor), the GPU's
//   own time (gl.js timer query: from the ground pass to the end of R.present, the battlefield only: not the page's own 2D canvas
//   nor the browser putting the page on the screen) and the JS heap (coarse in Chrome; its drops are garbage collections).
// DiagZoom.result holds the last result; DIAG.event('frame-bench').
const DiagZoom = (() => {
  const SEED = 20261215, SNAP_T = 1150, WIN_S = 6, WARM_S = 1.5, ROUNDS = 3;
  const ZS = [['old widest', 1], ['15% farther', 1 / 1.15], ['25% farther', 1 / 1.25], ['35% farther', 1 / 1.35]];
  const SIDES = [{ faction: 'rebels', ally: 0, ai: true, diff: 'hard' }, { faction: 'soviets', ally: 1, ai: true, diff: 'hard' }, { faction: 'allies', ally: 0, ai: true, diff: 'hard' }, { faction: 'allies', ally: 1, ai: true, diff: 'hard' }];
  const SPIKE = 18;   // (ms: a gap past two refreshes of a 120 Hz screen (16.7) and its timing jitter (up to 0.3 ms): a real missed refresh)
  const PARTS = ['gnd', 'low', 'tsh', 'crag', 'list', 'sort', 'tree', 'bld', 'unit', 'misc', 'edge', 'fx', 'air', 'gpu', 'bars', 'blit', 'night', 'wthr', 'gRes', 'gFill', 'gCall', 'gLit'];   // (g...: parts of gpu and bars, gl.js drawRec, drawQuads, lightPass)
  const Z = { note: '', text: '', result: null, running: false, scene: null, ZS, start, prepare, restoreLook, measure, summary, warm: () => warm(), resolution: () => resolution(), hold: (h) => { hold = h; }, step: (n = 1) => { for (let i = 0; i < n; i++) step(1 / 30); } };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The battle's own random numbers while the benchmark runs (the drawing keeps Math.random: it does not change the battle).
  let rs = SEED, upd0 = null, hold = false;
  const rnd = () => { let t = (rs = (rs + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const step = (dt) => { const mr = Math.random, cf = clockFix; Math.random = rnd; clockFix = 0; try { return upd0(dt); } finally { Math.random = mr; clockFix = cf; } };
  function hook() {   // (ui.js frame calls the global update: while hooked, its steps are seeded too, or held)
    if (upd0) return;
    upd0 = window.update;
    window.update = (dt) => (hold ? undefined : step(dt));
  }
  function unhook() { if (upd0) window.update = upd0; upd0 = null; hold = false; }
  function densest() {
    const us = G.entities.filter((e) => e.alive && e.kind === 'unit' && !e.def.harvester && e.cls !== 'air');
    let best = us[0], bn = -1;
    for (const u of us) { let n = 0; for (const v of us) if (Math.abs(v.x - u.x) < 240 && Math.abs(v.y - u.y) < 240) n++; if (n > bn) { bn = n; best = u; } }
    return best ? { x: Math.round(best.x), y: Math.round(best.y), n: bn } : { x: WORLD / 2, y: WORLD / 2, n: 0 };
  }
  function sig() {   // (the battle at the snapshot: the same numbers on every computer)
    let a = 0, b = 0;
    for (const e of G.entities) if (e.alive) { a = (a + Math.round(e.x) * 7 + Math.round(e.y) * 13 + (e.hp | 0)) % 1000000007; b++; }
    return { t: Math.round(G.t * 30), alive: b, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, blds: G.entities.filter((e) => e.alive && e.kind === 'bld').length, h: a };
  }
  function look(at, z) {
    const cam = __ps.cam, c = document.getElementById('game');
    cam.z = z; const [X, Y] = toView(at.x, at.y); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2;
  }
  function resolution() {
    const gc = document.getElementById('game'), gl = document.getElementById('gl'), f = __ps.field;
    return { css: [innerWidth, innerHeight], dpr: devicePixelRatio || 1, screen: [screen.width, screen.height], full: !!document.fullscreenElement,
      field: [f.W, f.H], gameDpr: __ps.dpr, gameCanvas: gc ? [gc.width, gc.height] : null, glCanvas: gl ? [gl.width, gl.height] : null,
      rs: typeof GLR === 'object' && GLR ? GLR.rs : null, frameRS: typeof FRAME_RS !== 'undefined' ? FRAME_RS : null, hd: typeof HD === 'object' ? { on: HD.on, K: HD.K } : null };
  }
  // The battle made and run on to SNAP_T, then kept (Z.scene).
  // (o.scene: a scene kept from an earlier run, tools/sim/frame-bench.js --reuse: the battle is not run on again)
  async function prepare(o = {}) {
    hook(); hold = true; rs = SEED;
    const mr = Math.random; Math.random = rnd;
    try { __ps.diagStart('bridge', SEED, SIDES); } finally { Math.random = mr; }
    DIAG.battle && DIAG.battle('frame-bench');
    if (o.scene) { Z.scene = o.scene; restoreLook(0); hold = true; await wait(3000); for (let i = 0; i < 100 && typeof GLR === 'object' && GLR.resident && GLR.resident() === 'building'; i++) await wait(200); return Z.scene; }
    const g = G;
    while (G === g && G.t < SNAP_T) {
      const t1 = performance.now();
      while (performance.now() - t1 < 500 && G.t < SNAP_T) step(1 / 30);
      Z.note = `Frame benchmark: running the battle on ${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')} of ${Math.floor(SNAP_T / 60)}:${String(SNAP_T % 60).padStart(2, '0')}`;
      await wait(16);
    }
    if (G !== g) throw new Error('the battle changed');
    for (let i = 0; i < 100 && typeof GLR === 'object' && GLR.resident && GLR.resident() === 'building'; i++) await wait(200);
    Z.scene = { snap: SaveGame.freeze(G), rs, size: MAP, at: densest(), sig: sig() };
    return Z.scene;
  }
  // The battle put back to the snapshot (in the same G: the ground, the renderer and its caches stay) and the camera on it.
  function restoreLook(zi) {
    const S = Z.scene, g = SaveGame.revive(S.snap, S.size);
    for (const k of Object.keys(g)) if (k !== 'ground' && k !== 'tctx' && k !== 'dctx') G[k] = g[k];
    G.grid = null; G.spectate = true; G.seen = G.fog[G.me]; G.shroudDirty = true;
    // (round 6, 2026-12-17: the vehicles' tracks start again from none in every window. look.js keeps them per G, and G stays
    // the same object, so each window kept the last one's, with times ahead of the clock put back: they never faded and were
    // never kept (tracksKept: only past seconds), and the crags read about 1 ms more in every window but a run's first, which
    // depended on which zoom came first: Taylor's round 6 Compare builds)
    if (typeof lookTracks !== 'undefined') lookTracks = null;
    rs = S.rs; hold = false;
    look(S.at, +(__ps.zoom.oldMin() * ZS[zi][1]).toFixed(3));
    return __ps.cam.z;
  }
  // The PC gameplay check (Taylor, 2026-12-17: "inspect it in motion at z=1.60 and z=1.48, including camera panning and a late-game
  // battle"): the benchmark's battle at 19:10, the camera on its biggest army at 25% farther (z 1.60 at 1440p), handed over to the
  // player as the Rebels (side 0: their computer player off, fog of war on, everything selectable); the ally and both enemies play on.
  // The wheel goes on to 35% (z 1.48). Not measured and not seeded: an ordinary battle from there.
  async function play() {
    if (Z.running) return;
    if (!__ps.zoom.wide()) { Z.note = 'Late battle: turn HD graphics and Wide view on first (Options), on a computer'; return; }
    Z.running = true;
    try {
      // (the saved battle, bench/scene.json, as Compare builds uses: fast-forwarding here gives another battle on each computer, and
      // on Taylor's PC (2026-12-17, the first try) one that ended at 17:50, so the hand-over came after the end: paused and over)
      try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) { await el.requestFullscreen().catch(() => {}); await wait(1000); } } catch (_) {}
      let scene = Z.scene;
      if (!scene) { Z.note = 'Late battle: loading the battle'; try { const r = await fetch('bench/scene.json', { cache: 'no-store' }); if (r.ok) scene = await r.json(); } catch (_) { scene = null; } }
      await prepare(scene ? { scene } : {});
      restoreLook(2); unhook();
      G.over = null; G.paused = false;
      G.spectate = false; G.me = 0; G.teams[0].isAI = false; G.teams[0].auto = false; G.speed = 1;
      if (typeof setViewer === 'function') setViewer(0);
      G.seen = G.fog[0]; G.shroudDirty = true; document.body.classList.remove('spectate');
      DIAG.event && DIAG.event('late-battle', { z: __ps.cam.z, res: resolution(), from: scene ? 'file' : 'run', sig: Z.scene && Z.scene.sig });
      Z.note = 'Late battle: you are the Rebels at z ' + __ps.cam.z.toFixed(2) + ' (wheel out once more for 35%)';
    } catch (e) { Z.note = 'Late battle stopped: ' + (e && e.message); DIAG.err && DIAG.err('late-battle', e); }
    finally { Z.running = false; }
  }
  Z.play = play;
  // Settling after a restore: WARM_S and at least 30 frames (pictures of the restored wrecks and bodies are made again in the
  // first frames; a slow software renderer shows only a few frames in WARM_S).
  const warm = () => new Promise((r) => { const t0 = performance.now(); let n = 0; const f = () => (++n >= 30 && performance.now() - t0 >= WARM_S * 1000 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const pct = (b, q) => (b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0);
  // One window of frames (ui.js frame -> DIAG.frame: gap, update, drawing, the rest of the script; drawParts; GPU; heap).
  function measure(s) {
    return new Promise((res) => {
      const F = { gap: [], upd: [], drw: [], oth: [], late: [], gpu: [], calls: [], quads: [], heap: [], dims: {}, parts: Object.fromEntries(PARTS.map((k) => [k, 0])), tr: [], spk: [] };
      // (trace, 2026-12-17, Taylor: "investigate the remaining frames over 16.7 ms using frame-time traces": every frame's gap and
      // its parts; a gap is the time from the previous frame's start to this one's, so the work that made it long is the previous
      // frame's (pv): for every gap over SPIKE ms both frames' drawing parts are kept)
      let pv = null;
      const gc = document.getElementById('game'), glc = document.getElementById('gl');
      const of = DIAG.frame; let last = 0, t0 = 0;
      DIAG.frame = function (t, upd, drw, oth) {
        if (!t0) t0 = t;
        else {
          F.gap.push(t - last); F.upd.push(upd || 0); F.drw.push(drw || 0); F.oth.push(oth || 0);
          // (late: from the frame's start (the rAF time) to the game's own work, less that work: the browser's own work in this frame
          // before the game's code ran (input, timers, collections). The rest of the interval after the game's code (idle below):
          // the browser putting the frame on the screen and waiting for the next one, which JS cannot tell apart.)
          F.late.push(Math.max(0, performance.now() - t - (upd || 0) - (drw || 0) - (oth || 0)));
          if (typeof drawParts === 'object') for (const k of PARTS) F.parts[k] += drawParts[k] || 0;
          if (typeof GLR === 'object' && GLR) { if (GLR.gpuMs != null) F.gpu.push(GLR.gpuMs); F.calls.push(GLR.calls || 0); F.quads.push(GLR.quads || 0); }
          if (performance.memory) F.heap.push(performance.memory.usedJSHeapSize / 1048576);
          // (the canvases' backing size at every frame: game and WebGL, and the render scale: one key per frame, counted)
          const dk = (gc ? gc.width + 'x' + gc.height : '-') + ' gl ' + (glc ? glc.width + 'x' + glc.height : '-') + ' rs ' + (typeof GLR === 'object' && GLR ? GLR.rs + (GLR.lite ? ' lite' : '') : '-');   // (lite: gl.js's lighter light, held off while measuring)
          F.dims[dk] = (F.dims[dk] || 0) + 1;
          const r1 = (v) => Math.round((v || 0) * 10) / 10, g1 = t - last, hp = F.heap.length > 1 ? F.heap[F.heap.length - 1] - F.heap[F.heap.length - 2] : 0;
          const cur = { upd: r1(upd), drw: r1(drw), oth: r1(oth), late: r1(F.late[F.late.length - 1]), gpu: typeof GLR === 'object' && GLR && GLR.gpuMs != null ? r1(GLR.gpuMs) : null, heapD: r1(hp),
            parts: typeof drawParts === 'object' ? Object.fromEntries(PARTS.filter((k) => (drawParts[k] || 0) >= 0.3).map((k) => [k, r1(drawParts[k])])) : null,
            t: r1(t - t0), G: typeof G === 'object' && G ? { units: G.units ? G.units.length : null, fx: G.effects ? G.effects.length : null } : null };
          F.tr.push([r1(g1), cur.upd, cur.drw, cur.oth, cur.late, cur.gpu, cur.heapD]);
          if (g1 > SPIKE && F.spk.length < 60) F.spk.push({ i: F.tr.length - 1, gap: r1(g1), prev: pv, cur });
          pv = cur;
        }
        last = t;
        if (t - t0 >= s * 1000) { DIAG.frame = of; res(F); }
        return of.apply(this, arguments);
      };
    });
  }
  // Frames of one zoom (from one or more windows) summed up.
  function summary(Fs) {
    const cat = (k) => [].concat(...Fs.map((F) => F[k])), gap = cat('gap'), n = gap.length || 1, srt = gap.slice().sort((a, b) => a - b);
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), r2 = (v) => (v == null ? null : +v.toFixed(2)), sum = avg(gap) * n;
    const worst = srt.slice(Math.floor(srt.length * 0.99));
    const over = (ms) => +((gap.filter((g) => g > ms).length / n) * 100).toFixed(1);
    const parts = {}; for (const k of PARTS) { const v = Fs.reduce((p, F) => p + F.parts[k], 0) / n; if (v >= 0.005) parts[k] = r2(v); }
    const heaps = Fs.map((F) => F.heap), drops = heaps.reduce((p, h) => p + h.filter((v, i) => i && h[i - 1] - v > 1).length, 0);
    const grow = heaps.reduce((p, h) => p + h.reduce((q, v, i) => q + (i && v > h[i - 1] ? v - h[i - 1] : 0), 0), 0);
    return { frames: gap.length, fps: r2(1000 / avg(gap)), low1: r2(1000 / pct(srt, 0.99)), low1avg: r2(1000 / avg(worst)),
      ms: { avg: r2(avg(gap)), p50: r2(pct(srt, 0.5)), p90: r2(pct(srt, 0.9)), p95: r2(pct(srt, 0.95)), p99: r2(pct(srt, 0.99)), p999: r2(pct(srt, 0.999)), max: r2(srt[srt.length - 1] || 0) },
      over: { '16.7': over(16.7), '20': over(20), '25': over(25), '33.3': over(33.3), '50': over(50) },
      main: { sim: r2(avg(cat('upd'))), draw: r2(avg(cat('drw'))), rest: r2(avg(cat('oth'))), outside: r2(avg(gap) - avg(cat('upd')) - avg(cat('drw')) - avg(cat('oth'))),
        late: r2(avg(cat('late'))), idle: r2(avg(gap) - avg(cat('upd')) - avg(cat('drw')) - avg(cat('oth')) - avg(cat('late'))) },
      parts, gpuMs: r2(avg(cat('gpu'))), gpuP95: r2(pct(cat('gpu').sort((a, b) => a - b), 0.95)), calls: Math.round(avg(cat('calls')) || 0), quads: Math.round(avg(cat('quads')) || 0),
      // (growMBs is the allocation rate: every rise of the heap between frames added up, a second; the collections take it back.
      // floor: the lowest heap in the first and in the last third of each window, averaged: what stays, start and end)
      heap: { min: r2(Math.min(...cat('heap'))), max: r2(Math.max(...cat('heap'))), drops, growMBs: r2(grow / (sum / 1000)), allocMBs: r2(grow / (sum / 1000)),
        floor: (() => { const fl = heaps.filter((h) => h.length >= 6).map((h) => { const k = Math.floor(h.length / 3); return [Math.min(...h.slice(0, k)), Math.min(...h.slice(-k))]; }); return fl.length ? [r2(avg(fl.map((x) => x[0]))), r2(avg(fl.map((x) => x[1])))] : null; })() },
      dims: Fs.reduce((o, F) => { for (const k in F.dims || {}) o[k] = (o[k] || 0) + F.dims[k]; return o; }, {}),
      gaps: gap.map((g) => Math.round(g * 10) / 10),
      // (per frame [gap, sim, drawing, rest, browser-before, GPU, heap change] and the slow frames with their parts, see measure)
      trace: Fs.map((F) => F.tr), spikes: [].concat(...Fs.map((F, w) => F.spk.map((x) => Object.assign({ w }, x)))) };
  }
  async function start(o = {}) {
    if (Z.running) return;
    if (!__ps.zoom.wide()) { Z.text = 'The frame benchmark needs HD graphics and Wide view on (Options), on a computer.'; Z.note = 'Frame benchmark: turn HD graphics and Wide view on first'; return; }
    Z.running = true; Z.result = null; Z.text = ''; Z.cancelReq = false;
    // Full screen first (called from the button's click, which the artifact frame needs for it): in the claude.ai panel the game
    // is only part of the screen, and the cost depends on how much battlefield is drawn. A refusal still runs, and says so.
    let fsAsk = null;
    try { const el = document.documentElement; if (!o.noFull && !document.fullscreenElement && el.requestFullscreen) fsAsk = el.requestFullscreen().then(() => true, () => false); } catch (_) { fsAsk = null; }
    try {
      if (fsAsk) { await fsAsk; await wait(1500); }
      // The scene: the battle saved at 19:10 (bench/scene.json beside the page, made headless by tools/sim/frame-bench.js), so every
      // computer draws exactly the same moment; run on here only without it (fast-forwarding on each computer gave a different
      // battle on Taylor's PC from the headless one, 2026-12-16).
      // (the game's own resolution held at the full step while it measures: ui.js lowers it when frames are slow, and did during
      // Taylor's second run, so its windows were drawn at different resolutions)
      if (__ps.holdRes) __ps.holdRes(true);
      let scene = o.scene || null;
      if (!scene) { Z.note = 'Frame benchmark: loading the battle'; try { const r = await fetch('bench/scene.json', { cache: 'no-store' }); if (r.ok) scene = await r.json(); } catch (_) { scene = null; } }
      Z.sceneFrom = o.scene ? 'given' : scene ? 'file' : 'run';
      await prepare({ scene });
      // Each zoom with the drawing as before the 2026-12-16 speed-ups (gl.js R.opt all off) and with them, in turns: matched
      // before and after in one run on the same computer (o.ab === false: only as the game draws now).
      const rounds = o.rounds || ROUNDS, win = o.win || WIN_S, zis0 = o.zooms || ZS.map((_, i) => i);
      const opt = typeof GLR === 'object' && GLR && GLR.opt, modes = opt && o.ab !== false ? ['before', 'after'] : [null];
      const zis = [], mds = []; for (const zi of zis0) for (const md of modes) { zis.push(zi); mds.push(md); }
      const setOpt = (on) => { if (opt) for (const k in opt) opt[k] = on; };
      const got = zis.map(() => []), zr = [];
      let order = 0;
      // (a first window not measured: pictures, sprites and textures made after loading are not counted in the first zoom)
      Z.note = 'Frame benchmark: warming up'; restoreLook(zis[(o.offset || 0) % zis.length]); await warm(); await wait(3000);
      try {
        for (let r = 0; r < rounds; r++) for (let j = 0; j < zis.length; j++) {
          const i = (j + r * modes.length + r + (o.offset || 0)) % zis.length, zi = zis[i];
          if (mds[i]) setOpt(mds[i] !== 'before');   // (no modes, a build compared: its switches as the page set them, ?off=)
          Z.note = `Frame benchmark: round ${r + 1} of ${rounds}, ${ZS[zi][0]}${mds[i] ? ', ' + mds[i] : ''}`;
          zr[i] = restoreLook(zi); await warm();
          if (Z.cancelReq) throw new Error('cancelled');
          const F = await measure(win); F.dpr = __ps.dpr; F.at = order++; got[i].push(F);
        }
      } finally { setOpt(true); }
      hold = true;
      const res = resolution();
      Z.result = { v: 3, sceneFrom: Z.sceneFrom, seed: SEED, snapT: SNAP_T, sig: Z.scene.sig, at: Z.scene.at, win, rounds, res, gpu: ((DIAG.device && DIAG.device()) || {}).gl ? DIAG.device().gl.renderer : null,
        rows: zis.map((zi, i) => ({ zoom: ZS[zi][0], z: +zr[i].toFixed(3), drawing: mds[i], ...summary(got[i]), perWindow: got[i].map((F) => { const s = summary([F]); return { at: F.at, fps: s.fps, low1: s.low1, p99: s.ms.p99, dpr: F.dpr, dims: s.dims, heapMin: s.heap.min, heapMax: s.heap.max }; }) })) };
      const R = Z.result.rows;
      Z.text = `Frame benchmark ${res.css[0]}x${res.css[1]} dpr ${res.dpr}, ${res.full ? 'full screen' : 'NOT full screen'}, canvas ${res.glCanvas && res.glCanvas.join('x')}, render scale ${res.rs}; battle ${Z.scene.sig.units} units, sig ${Z.scene.sig.h}:\n` +
        R.map((r) => `${r.zoom.padEnd(12)} z ${r.z.toFixed(2)} ${(r.drawing || '').padEnd(6)}  ${r.fps} fps  1% low ${r.low1}  p50/p95/p99 ${r.ms.p50}/${r.ms.p95}/${r.ms.p99} ms  >16.7ms ${r.over['16.7']}%  sim ${r.main.sim}  draw ${r.main.draw}  rest ${r.main.rest}  GPU ${r.gpuMs ?? '?'} ms`).join('\n');
      DIAG.event && DIAG.event('frame-bench', Z.result); DIAG.flush && DIAG.flush();
      Z.note = 'Frame benchmark done: open DIAG for the results';
    } catch (e) { Z.note = 'Frame benchmark stopped: ' + (e && e.message); DIAG.err && DIAG.err('frame-bench', e); }
    finally { unhook(); if (__ps.holdRes) __ps.holdRes(false); Z.running = false; }
    return Z.result;
  }
  // ---- Comparing builds (2026-12-16) ----
  // bench/versions.json beside the page: [{ id, file, commit, note }], each file a diagnostics build of that commit with this
  // benchmark (tools/sim/bench-versions.py). compare(): full screen, then each build in turn in a frame filling the screen, in the
  // order A B C, then C B A, each a run of the benchmark of its own (the saved battle, 1 round, the zooms' order moved on each
  // time, resolution held), its result posted back here. All kept as the 'frame-compare' event, with a table per build and zoom
  // from all its frames.
  let cmpFrame = null;
  const cmpKill = () => { if (cmpFrame) { const f = cmpFrame; cmpFrame = null; f.remove(); f.dispatchEvent(new Event('killed')); } };
  Z.cancel = () => { Z.cancelReq = true; cmpKill(); };
  async function compare() {
    if (Z.running) return;
    Z.running = true; Z.cancelReq = false; Z.cmp = null; Z.cmpText = '';
    let stop = null;
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) { try { await el.requestFullscreen(); await wait(1500); } catch (_) {} }
      const V = await (await fetch('bench/versions.json', { cache: 'no-store' })).json();
      const sched = V.concat(V.slice().reverse()), runs = [];
      stop = document.createElement('button'); stop.textContent = 'Cancel'; stop.style.cssText = 'position:fixed;right:4px;bottom:4px;z-index:2147483647;font:11px sans-serif;opacity:0.6';
      stop.onclick = () => Z.cancel(); document.body.append(stop);
      for (let k = 0; k < sched.length; k++) {
        if (Z.cancelReq) throw new Error('cancelled');
        const v = sched[k]; Z.note = `Comparing builds: ${k + 1} of ${sched.length} (${v.id})`;
        const fr = cmpFrame = document.createElement('iframe');
        fr.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;z-index:2147483646;background:#000';
        const got = new Promise((res) => {
          const done = (d) => { removeEventListener('message', f); clearTimeout(tm); res(d); };
          const f = (ev) => { if (ev.source === fr.contentWindow && ev.data && ev.data.vbench) done(ev.data); };
          const tm = setTimeout(() => done({ error: 'timeout' }), 12 * 60000);
          addEventListener('message', f); fr.addEventListener('killed', () => done({ error: 'cancelled' }));
        });
        fr.src = v.file + '?vbench=' + encodeURIComponent(v.id) + '&offset=' + k + (v.off && v.off.length ? '&off=' + v.off.join(',') : '');   // (off: gl.js R.opt switches turned off in that run: one change at a time)
        document.body.append(fr);
        const r = await got; cmpKill();
        runs.push({ id: v.id, commit: v.commit, k, result: r.result || null, error: r.error || null });
        await wait(2000);
      }
      Z.cmp = { v: 1, at: new Date().toISOString(), res: resolution(), versions: V, runs, table: cmpTable(V, runs) };
      Z.cmpText = Z.cmp.table.text;
      DIAG.event && DIAG.event('frame-compare', Z.cmp); DIAG.flush && DIAG.flush();
      Z.note = 'Build comparison done: open DIAG for the results';
    } catch (e) { Z.note = 'Build comparison stopped: ' + (e && e.message); DIAG.err && DIAG.err('frame-compare', e); }
    finally { cmpKill(); if (stop) stop.remove(); Z.running = false; }
    return Z.cmp;
  }
  // Per build and zoom, from all its runs' frames: fps, 1% low, percentiles, frames over 16.7 ms, drawing and simulation ms,
  // heap, the canvases' sizes seen, and each run's fps (the spread).
  function cmpTable(V, runs) {
    const rows = [];
    for (const v of V) for (const [zn] of ZS) {
      const rs = runs.filter((r) => r.id === v.id && r.result).map((r) => r.result.rows.find((x) => x.zoom === zn)).filter(Boolean);
      if (!rs.length) continue;
      const gap = [].concat(...rs.map((x) => x.gaps)).sort((a, b) => a - b), n = gap.length, avg = gap.reduce((a, b) => a + b, 0) / n;
      const w = (f) => +(rs.reduce((p, x) => p + f(x) * x.frames, 0) / rs.reduce((p, x) => p + x.frames, 0)).toFixed(2);
      const dims = {}; for (const x of rs) for (const k in x.dims || {}) dims[k] = (dims[k] || 0) + x.dims[k];
      rows.push({ id: v.id, commit: v.commit, zoom: zn, frames: n, fps: +(1000 / avg).toFixed(2), low1: +(1000 / pct(gap, 0.99)).toFixed(2),
        ms: { avg: +avg.toFixed(2), p50: pct(gap, 0.5), p95: pct(gap, 0.95), p99: pct(gap, 0.99), max: gap[n - 1] }, over167: +(gap.filter((g) => g > 16.7).length / n * 100).toFixed(1), over18: +(gap.filter((g) => g > SPIKE).length / n * 100).toFixed(1),
        draw: w((x) => x.main.draw), sim: w((x) => x.main.sim), heapMin: Math.min(...rs.map((x) => x.heap.min)), heapMax: Math.max(...rs.map((x) => x.heap.max)), growMBs: w((x) => x.heap.growMBs),
        rest: w((x) => x.main.rest), late: w((x) => x.main.late || 0), idle: w((x) => x.main.idle || 0), allocMBs: w((x) => x.heap.growMBs), floor: rs.map((x) => x.heap.floor || null),
        parts: (() => { const o = {}; for (const x of rs) for (const k in x.parts || {}) o[k] = (o[k] || 0) + x.parts[k] * x.frames; const nf = rs.reduce((p, x) => p + x.frames, 0); for (const k in o) o[k] = +(o[k] / nf).toFixed(2); return o; })(),
        dims, runFps: rs.map((x) => x.fps) });
    }
    const text = rows.map((r) => `${r.id.padEnd(10)} ${r.zoom.padEnd(12)} ${r.fps} fps  1% low ${r.low1}  p50/p95/p99 ${r.ms.p50}/${r.ms.p95}/${r.ms.p99}  >16.7 ${r.over167}% (missed refresh ${r.over18}%)  draw ${r.draw}  sim ${r.sim}  rest ${r.rest}  browser-before ${r.late}  after-JS ${r.idle}  alloc ${r.allocMBs} MB/s  runs ${r.runFps.join('/')}  ${Object.keys(r.dims).join(', ')}`).join('\n');
    return { rows, text };
  }
  Z.compare = compare;
  // A build in the comparison's frame (?vbench=id): runs the benchmark once loaded and posts its result to the page above.
  if (typeof location !== 'undefined' && /[?&]vbench=/.test(location.search)) {
    const id = decodeURIComponent((/[?&]vbench=([^&]*)/.exec(location.search) || [])[1] || ''), offset = +((/[?&]offset=(\d+)/.exec(location.search) || [])[1] || 0);
    (async () => {
      for (let i = 0; i < 900 && !(window.__ps && __ps.zoom && document.readyState === 'complete'); i++) await wait(100);
      await wait(2000);
      let result = null, error = null;
      const off = (/[?&]off=([^&]*)/.exec(location.search) || [])[1];
      if (off && typeof GLR === 'object' && GLR && GLR.opt) for (const k of decodeURIComponent(off).split(',')) if (k in GLR.opt) GLR.opt[k] = false;
      try { result = await start({ noFull: true, rounds: 1, ab: false, offset }); if (result && off) result.off = decodeURIComponent(off); if (!result) error = Z.note || Z.text || 'no result'; } catch (e) { error = String((e && e.message) || e); }
      try { parent.postMessage({ vbench: id, result, error }, '*'); } catch (_) {}
    })();
  }
  return Z;
})();
// PC HUD benchmark (Phase 2.9, 2026-12-19; private, the diagnostics build only): the release candidate's PC HUD (the 96 portraits,
// Option C interface scale) measured on the owner's own computer, with a summary to copy. For each faction in turn (a fresh battle
// each time: a faction change and a restart), a staged late battle (own base; some 160 units of the player's against 150 of the
// enemy's, fighting), then 6 s windows: the fight with nothing selected, the camera moving all the time, rapid selection changes,
// the largest mixed selection, every production queue full. Then the interface scales 100/125/150% (the fight and rapid selection),
// three more restarts (load time, memory after each), and the menu (memory kept after leaving). Per window: average FPS, 1% low,
// frame time p50/p95/p99, frames over 33 and 50 ms, stalls over 100 ms. Selection response: the sidebar's own script time in the
// frame after a change, and the time from the change to the next frame. Portraits: time to decode a faction's set, memory held.
// The JS heap where the browser gives it (Chrome, Edge). Software rendering (no GPU) is reported as such: not a real result.
const DiagHud = (() => {
  const WIN = 6, WARM = 1, FACS = ['allies', 'soviets', 'rebels'], FOE = { allies: 'soviets', soviets: 'rebels', rebels: 'allies' };
  const H = { running: false, note: '', text: '', result: null, start, summary: null, cancel: () => { H.stop = true; }, battle: (f, s) => battle(f, s) };   // (battle: tests)
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), raf = () => new Promise((r) => requestAnimationFrame(r));
  const pct = (b, q) => (b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0), r1 = (v) => Math.round(v * 10) / 10;
  const heap = () => (performance.memory ? r1(performance.memory.usedJSHeapSize / 1048576) : null);
  // The heap's floor: its lowest over s seconds (the browser collects garbage when it likes, and cannot be made to here: the lowest
  // reading is the nearest to what is really kept).
  const floor = async (s) => { if (!performance.memory) return null; let m = Infinity; const t0 = performance.now(); while (performance.now() - t0 < s * 1000) { m = Math.min(m, performance.memory.usedJSHeapSize); await wait(100); } return r1(m / 1048576); };
  function gpu() {
    try { const c = document.createElement('canvas'), g = c.getContext('webgl'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g ? g.getParameter(g.RENDERER) : 'no WebGL'; } catch (_) { return 'unknown'; }
  }
  // Frames for s seconds (each a gap between animation frames); each(t) runs every frame (camera, selection).
  async function frames(s, each) {
    const P = DIAG.prof; if (P) P.begin();   // (the per-phase profiler, DiagProf: only with ?diagprof=1)
    const gaps = []; let last = 0; const t0 = performance.now();
    while (performance.now() - t0 < s * 1000) { const t = await raf(); if (last) gaps.push(t - last); last = t; if (each) each(t - t0); if (H.stop) break; }
    const g = gaps.slice().sort((a, b) => a - b), avg = g.reduce((a, b) => a + b, 0) / (g.length || 1);
    const res = { n: g.length, fps: r1(1000 / avg), low1: r1(1000 / (g.slice(Math.floor(g.length * 0.99)).reduce((a, b) => a + b, 0) / Math.max(1, g.length - Math.floor(g.length * 0.99)))),
      p50: r1(pct(g, 0.5)), p95: r1(pct(g, 0.95)), p99: r1(pct(g, 0.99)), max: r1(g[g.length - 1] || 0), o33: g.filter((x) => x > 33.4).length, o50: g.filter((x) => x > 50).length, stalls: g.filter((x) => x > 100).length, heap: heap() };
    if (P) res.prof = P.end();   // (?diagprof=1 only: the window's per-phase profile)
    return res;
  }
  // The battle on screen: the loading card (ui.js, shown after 120 ms when the art is not ready) has come and gone, or never came
  // within 1.5 s.
  async function loaded() { let seen = false; const t0 = performance.now();
    for (let i = 0; i < 2400; i++) { const d = document.getElementById('deploying'), up = !!d && !d.hidden; if (up) seen = true; else if ((seen || performance.now() - t0 > 1500) && G && !G.paused) return; await wait(50); } }
  // A fresh battle as fac (the player), staged late: base, armies fighting, the enemy's base known.
  // o (extended mode only; the quick benchmark passes none): { mine, theirs, air } army sizes and aircraft added to ours.
  async function battle(fac, seed, o) {
    const t0 = performance.now(), ps = window.__ps;
    ps.startGame(seed, [{ faction: fac, ally: 0, ai: false }, { faction: FOE[fac], ally: 1, ai: true, diff: 'hard' }]);
    const menu = document.getElementById('menu'); if (menu) menu.hidden = true;
    const held = ps.portraits.held[fac] || [], tDec0 = performance.now();
    const dec = Promise.all(held.map((im) => (im.decode ? im.decode().catch(() => {}) : null))).then(() => performance.now() - tDec0);
    await loaded();
    const tLoad = performance.now() - t0;
    const team = G.teams[G.me], foe = G.teams.find((t) => t.id !== G.me);
    team.credits = 60000; G.teams.forEach((t) => (t.isAI = t.id !== G.me)); team.auto = false;
    let cy = buildingsOf(G.me).find((e) => e.type === 'cy');
    if (!cy) { const m = G.entities.find((e) => e.team === G.me && e.alive && e.def && e.def.deploys === 'cy'); if (m) { m.alive = false; cy = addBuilding('cy', team, Math.floor(m.x / CELL) - 1, Math.floor(m.y / CELL) - 1); cy.buildT = 1; } }
    for (const t of ['power', 'power', 'power', 'power', 'barracks', 'refinery', 'factory', 'dome', 'helipad', 'airfield', 'tech', 'ops', 'depot', 'route']) {
      if (!BUILD_DEFS[t] || ((BUILD_DEFS[t].factions || []).length && !BUILD_DEFS[t].factions.includes(team.faction))) continue;
      const at = ps.aiFindSpot(team, t); if (!at) continue; const e = addBuilding(t, team, at.cx, at.cy); if (e) e.buildT = 1;
    }
    const kinds = (tm, cls) => Object.keys(UNIT_DEFS).filter((k) => (UNIT_DEFS[k].factions || []).includes(tm.faction) && !UNIT_DEFS[k].naval && UNIT_DEFS[k].cls === cls && !UNIT_DEFS[k].harvester && !UNIT_DEFS[k].deploys && UNIT_DEFS[k].weapon && !UNIT_DEFS[k].scripted);
    const army = (tm, n, x0, y0) => { const ty = kinds(tm, 'inf').slice(0, 6).concat(kinds(tm, 'veh').slice(0, 6)), out = [];
      for (let i = 0; i < n; i++) { let c = cellOfPos(x0 + (i % 16) * 22, y0 + Math.floor(i / 16) * 22); if (!freeCell(c) && typeof nearestFreeCell === 'function') c = nearestFreeCell(c, 10); if (c < 0) continue;
        const u = addUnit(ty[i % ty.length], tm, (cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL); u.rank = i % 7 === 0 ? 2 : i % 5 === 0 ? 1 : 0; out.push(u); } return out; };
    const mx = (cy.x + WORLD / 2) / 2, my = (cy.y + WORLD / 2) / 2, ang = Math.atan2(WORLD / 2 - cy.y, WORLD / 2 - cy.x);
    const mine = army(team, o ? o.mine : 160, mx - 170, my - 80), theirs = army(foe, o ? o.theirs : 150, mx + Math.cos(ang) * 420 - 170, my + Math.sin(ang) * 420 - 80);
    if (o && o.air) { const ak = kinds(team, 'air'); for (let i = 0; i < o.air && ak.length; i++) { const u = addUnit(ak[i % ak.length], team, mx - 170 + (i % 8) * 30, my - 140 - Math.floor(i / 8) * 30); if (u) mine.push(u); } }
    if (typeof commandAttackMove === 'function') { commandAttackMove(theirs, mx, my); commandAttackMove(mine.slice(0, 80), mx + Math.cos(ang) * 300, my + Math.sin(ang) * 300); }
    for (const f of G.fog) if (f && f.fill) f.fill(1); G.shroudDirty = true;
    ps.centerOn(mx + Math.cos(ang) * 150, my + Math.sin(ang) * 150);
    const decMs = await Promise.race([dec, wait(15000).then(() => null)]);
    return { tLoad: Math.round(tLoad), decMs: decMs == null ? null : Math.round(decMs), mine, team, at: { x: mx + Math.cos(ang) * 150, y: my + Math.sin(ang) * 150 } };
  }
  // Selection changes: each one, the sidebar's script time over the next two frames and the time until the second (the change shown).
  async function rapid(list, n) {
    const hc = window.__ps.hudCost, hud = [], resp = [];
    for (let i = 0; i < n && !H.stop; i++) {
      const k = 1 + ((i * 37) % Math.min(list.length, 40)), pick = list.filter((u, j) => u.alive && (j + i) % 3 && j < k * 3).slice(0, k);
      const ms0 = hc.ms, t0 = performance.now(); G.selection = pick.length ? pick : [list[i % list.length]];
      await raf(); await raf(); resp.push(performance.now() - t0); hud.push(hc.ms - ms0);   // (two frames: the sidebar is redrawn on the first or, when it skipped that one, the next)
      await wait(60);
    }
    const s = (a) => a.slice().sort((x, y) => x - y);
    return { n: resp.length, sidebarP50: r1(pct(s(hud), 0.5)), sidebarP95: r1(pct(s(hud), 0.95)), nextFrameP50: r1(pct(s(resp), 0.5)), nextFrameP95: r1(pct(s(resp), 0.95)) };
  }
  function fillQueues(team) {
    const ps = window.__ps;
    for (const t of ps.stripTypes(team, 'R').filter((k) => UNIT_DEFS[k])) for (let i = 0; i < 5; i++) ps.startProduction(team, t);
    for (const t of ps.stripTypes(team, 'L').filter((k) => BUILD_DEFS[k])) { ps.startProduction(team, t); break; }
  }
  async function scenes(B, label, out) {
    const ps = window.__ps, at = B.at, z0 = ps.cam.z;
    const look = () => { ps.cam.z = z0; ps.centerOn(at.x, at.y); };
    look(); G.selection = []; ps.setTab('build'); await wait(WARM * 1000);
    out.push(Object.assign({ scene: label + ' fight' }, await frames(WIN)));
    out.push(Object.assign({ scene: label + ' camera moving' }, await frames(WIN, (t) => { const a = t / 1000 * 0.9; ps.centerOn(at.x + Math.cos(a) * 520, at.y + Math.sin(a) * 340); })));
    look(); await wait(WARM * 1000);
    let sel = null;
    const fr = frames(WIN); sel = await rapid(B.mine, 40); const rf = await fr;
    out.push(Object.assign({ scene: label + ' rapid selection', sel }, rf));
    G.selection = B.mine.filter((u) => u.alive); await wait(WARM * 1000);
    out.push(Object.assign({ scene: label + ` max mixed selection (${G.selection.length})` }, await frames(WIN)));
    fillQueues(B.team); ps.setTab('vehicles'); await wait(WARM * 1000);
    out.push(Object.assign({ scene: label + ' full queues' }, await frames(WIN)));
    G.selection = []; ps.setTab('build');
  }
  function format(R) {
    const L = [];
    L.push(`Red Horizon PC HUD benchmark  ${R.version}  ${R.when}`);
    L.push(`Screen ${R.screen}  window ${R.window}  devicePixelRatio ${R.dpr}  ${R.full ? 'full screen' : 'not full screen'}  scale setting ${R.scaleSetting}`);
    L.push(`GPU: ${R.gpu}${R.software ? '   ** SOFTWARE RENDERING: these numbers are not real hardware performance **' : ''}`);
    L.push(`Browser: ${R.ua}`);
    if (R.windows.some((w) => w.prof)) L.push('PER-PHASE PROFILER ON (?diagprof=1): it adds its own overhead; FPS from a run without it is the reference');
    L.push('');
    L.push('scene                                         fps   1%low  p50   p95   p99   >33ms >50ms stalls>100ms  heapMB');
    for (const w of R.windows) L.push(`${w.scene.padEnd(44)} ${String(w.fps).padStart(5)} ${String(w.low1).padStart(6)} ${String(w.p50).padStart(5)} ${String(w.p95).padStart(5)} ${String(w.p99).padStart(5)} ${String(w.o33).padStart(5)} ${String(w.o50).padStart(5)} ${String(w.stalls).padStart(6)}       ${w.heap == null ? '-' : w.heap}`
      + (w.sel ? `\n${''.padEnd(46)}selection: sidebar script ${w.sel.sidebarP50}/${w.sel.sidebarP95} ms (p50/p95), change shown after ${w.sel.nextFrameP50}/${w.sel.nextFrameP95} ms` : '')
      + (w.prof && typeof DiagProf === 'object' && DiagProf ? '\n' + DiagProf.text(w.prof, ''.padEnd(4)) : ''));   // (?diagprof=1 only)
    L.push('');
    for (const f of R.factions) L.push(`${f.fac.padEnd(8)} battle ready in ${f.tLoad} ms; its ${f.pics} portraits decoded in ${f.decMs == null ? '?' : f.decMs} ms; portraits held ${f.portraitMB} MB; heap ${f.heap == null ? '-' : f.heap} MB`);
    L.push(`restarts (load time / lowest heap over 5 s / portraits held): ${R.restarts.map((r) => `${r.tLoad} ms / heap ${r.heap == null ? '-' : r.heap} MB / portraits ${r.portraitMB} MB`).join(';  ')}`);
    L.push(`after leaving to the menu: lowest heap over 8 s ${R.menu.heap == null ? '-' : R.menu.heap} MB, portraits held ${R.menu.portraitMB} MB (${R.menu.warm.join(', ') || 'none'})`);
    L.push(`errors during the run: ${R.errors}`);
    return L.join('\n');
  }
  async function start() {
    if (H.running) return;
    H.running = true; H.stop = false; H.note = 'PC HUD benchmark: starting';
    const ps = window.__ps; let errors = 0; const onErr = () => errors++;
    window.addEventListener('error', onErr);
    try {
      try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) { await el.requestFullscreen().catch(() => {}); await wait(1200); } } catch (_) {}
      const scale0 = ps.hudScale, g = gpu();
      const R = { version: typeof VERSION !== 'undefined' ? VERSION : '?', when: new Date().toISOString().slice(0, 16).replace('T', ' '), screen: `${screen.width}x${screen.height}`, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio || 1,
        full: !!document.fullscreenElement, scaleSetting: scale0, gpu: g, software: /swiftshader|llvmpipe|software|basic render/i.test(g), ua: navigator.userAgent, windows: [], factions: [], restarts: [], menu: null };
      for (let i = 0; i < FACS.length && !H.stop; i++) {
        const fac = FACS[i]; H.note = `PC HUD benchmark: ${fac} (${i + 1} of 3)`;
        const B = await battle(fac, 20261219 + i);
        R.factions.push({ fac, tLoad: B.tLoad, decMs: B.decMs, pics: (ps.portraits.held[fac] || []).length, portraitMB: r1(ps.portraits.decoded / 1048576), heap: heap() });
        await scenes(B, fac, R.windows);
      }
      for (const s of ['100', '125', '150']) {
        if (H.stop) break;
        H.note = `PC HUD benchmark: interface scale ${s}%`; ps.setHudScale(s); await wait(1500);
        const B = { at: { x: ps.cam.x, y: ps.cam.y }, mine: unitsOf(G.me) };
        const fr = frames(WIN); const sel = await rapid(B.mine, 40); const f = await fr;
        R.windows.push(Object.assign({ scene: `scale ${s}% (sidebar ${Math.round(document.getElementById('sidebar') ? document.getElementById('sidebar').getBoundingClientRect().width : 0)} px) selection`, sel }, f));
      }
      ps.setHudScale(scale0);
      for (let i = 0; i < 3 && !H.stop; i++) {
        H.note = `PC HUD benchmark: restart ${i + 1} of 3`;
        const t0 = performance.now(); ps.startGame(424242 + i, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'hard' }]);
        await loaded(); const tl = Math.round(performance.now() - t0);
        R.restarts.push({ tLoad: tl, heap: await floor(5), portraitMB: r1(ps.portraits.decoded / 1048576) });
      }
      H.note = 'PC HUD benchmark: back to the menu';
      ps.startGame(); { const m = document.getElementById('menu'); if (m) m.hidden = false; } await wait(1000);   // (as the Quit button: a backdrop battle behind the menu)
      R.menu = { heap: await floor(8), portraitMB: r1(ps.portraits.decoded / 1048576), warm: [...ps.portraits.warm] };
      R.errors = errors;
      H.result = R; H.text = format(R); H.note = 'PC HUD benchmark done: DIAG > Copy results';
      DIAG.event && DIAG.event('pc-hud-bench', R); DIAG.flush && DIAG.flush();
      return R;
    } catch (e) { H.note = 'PC HUD benchmark stopped: ' + (e && e.message); DIAG.err && DIAG.err('pc-hud-bench', e); return null; }
    finally { window.removeEventListener('error', onErr); H.running = false; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (_) {} }
  }
  H.lib = { frames: (s, each) => frames(s, each), battle: (f, s, o) => battle(f, s, o), loaded: () => loaded(), fillQueues: (t) => fillQueues(t), gpu: () => gpu(), heap: () => heap(), floor: (s) => floor(s), wait, raf, pct, r1, FOE };   // (DiagHudX, the extended mode)
  return H;
})();
// ---------------- PC HUD benchmark, extended mode (Phase 2.10; diagnostics build only) ----------------
// The owner's Windows PC (private package, tools/windows-diag/). Over about 25 minutes, with reloads in between (results kept in
// sessionStorage 'rh-hudx'; the last full result in localStorage 'rh-hudx-last'):
//   1. this page: the environment (GPU by WebGL and WebGPU, browser, screen, window, devicePixelRatio, interface scale, the rAF
//      rate, i.e. the display refresh / vsync cap), then a reload with every same-origin asset address made unique (a COLD load:
//      the HTTP cache cannot answer; Cache Storage cleared too), its load times and the first battle's;
//   2. a reload with HUD round 4 (?hud=r4): the WARM load, then the scene set;
//   3. a reload with HUD round 3 (?hud=r3): the same scene set, same seeds;
//   4. a reload back to the address it started from: the report, side by side.
// The scene set: for each faction a staged late battle (about 220 of ours with aircraft against 200), 30 s each of the fight, the
// camera panning across the map, rapid selection (a new selection every 100-250 ms, a structure now and then), the largest mixed
// selection and full production queues (every tab shown in turn); then six restarts switching faction (load time, heap floor,
// portraits held) and the menu. ?diagquick=1 (tests only) makes every window 2 s.
// Latency: the scripted selections give an ESTIMATED next-frame latency (selection change to the second animation frame after it,
// by when the sidebar has been redrawn and the frame committed; not when it reached the screen). MEASURED presentation latency
// comes only from real input (the browser's Event Timing: input to the next paint), so it is the separate click test.
const DiagHudX = (() => {
  const KEY = 'rh-hudx', LAST = 'rh-hudx-last', QT = /[?&]diagquick=1\b/.test(location.search);
  const SCENE = QT ? 2 : 30, WARMS = QT ? 0.3 : 2, FACS = ['allies', 'soviets', 'rebels'], SEED = 20261220;
  const X = { running: false, note: '', text: '', result: null, start, cancel, download, copy, clickTest, quickTest: QT, minutes: QT ? 3 : 27 };
  const L = () => DiagHud.lib, wait = (ms) => new Promise((r) => setTimeout(r, ms)), raf = () => new Promise((r) => requestAnimationFrame(r));
  const r1 = (v) => Math.round(v * 10) / 10, MB = (b) => (b == null ? null : r1(b / 1048576));
  const sortN = (a) => a.slice().sort((x, y) => x - y), pct = (b, q) => (b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : null);
  let plan = null;
  try { plan = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (_) {}
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(plan)); } catch (_) {} };
  try { const j = localStorage.getItem(LAST); if (j) { X.result = JSON.parse(j); X.text = format(X.result); } } catch (_) {}
  const step = () => (plan && plan.active ? plan.steps[plan.i] : null);
  // A cold load: every same-origin asset address this page asks for (pictures, fetches) gets ?rhcold=<nonce>, so the HTTP cache
  // has none of them. (Pictures written into the HUD's HTML repeat addresses already fetched; those were fetched cold first.)
  if (DIAG.on && step() && step().cold) {
    const nonce = plan.nonce, cold = (u) => { try { if (typeof u !== 'string' || !u || /^(data|blob|about):/.test(u)) return u; const a = new URL(u, location.href); if (a.origin !== location.origin) return u; a.searchParams.set('rhcold', nonce); return a.href; } catch (_) { return u; } };
    try { const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: d.enumerable, get() { return d.get.call(this); }, set(v) { d.set.call(this, cold(v)); } }); } catch (_) {}
    try { const f = window.fetch; window.fetch = function (u, o) { return f.call(this, typeof u === 'string' ? cold(u) : u, o); }; } catch (_) {}
    try { const op = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u) { arguments[1] = cold(u); return op.apply(this, arguments); }; } catch (_) {}
  }
  if (DIAG.on && step()) try { performance.setResourceTimingBufferSize(20000); } catch (_) {}
  // Real input, whenever it comes (Event Timing: duration = input to the next paint after its handlers, 8 ms steps, only events of
  // 16 ms or more are reported; interactions counted by our own listener, so the rest are known to be under 16 ms).
  const ET = { list: [], n: 0, on: false };
  try {
    if (DIAG.on && typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('event')) {
      new PerformanceObserver((l) => { if (ET.on) for (const e of l.getEntries()) if (e.interactionId) ET.list.push({ id: e.interactionId, name: e.name, dur: e.duration, delay: e.processingStart - e.startTime, proc: e.processingEnd - e.processingStart }); }).observe({ type: 'event', durationThreshold: 16, buffered: false });
      for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, (e) => { if (ET.on && e.isTrusted) ET.n++; }, true);
    }
  } catch (_) {}
  const etSummary = () => {
    const by = new Map(); for (const e of ET.list) { const k = e.name; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    const per = new Map(); for (const e of ET.list) per.set(e.id, Math.max(per.get(e.id) || 0, e.dur));   // (an interaction: its longest event, as INP counts it)
    const d = sortN([...per.values()]);
    return { method: 'PerformanceEventTiming: input to the next paint per interaction (its longest event), 8 ms granularity; the browser reports only those of 16 ms or more', interactions: ET.n, over16: d.length,
      p50: d.length ? pct(d, 0.5) : null, p95: d.length ? pct(d, 0.95) : null, max: d.length ? d[d.length - 1] : null,
      byEvent: [...by].map(([k, a]) => ({ event: k, n: a.length, p95: pct(sortN(a.map((e) => e.dur)), 0.95), delayP95: r1(pct(sortN(a.map((e) => e.delay)), 0.95)), procP95: r1(pct(sortN(a.map((e) => e.proc)), 0.95)) })) };
  };
  // ---- the environment ----
  async function env() {
    const E = { version: typeof VERSION !== 'undefined' ? VERSION : '?', build: window.RH_BUILD ? { commit: RH_BUILD.commit, branch: RH_BUILD.branch, built: RH_BUILD.built } : null, when: new Date().toISOString(),
      screen: `${screen.width}x${screen.height}`, avail: `${screen.availWidth}x${screen.availHeight}`, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio || 1,
      physical: `${Math.round(screen.width * (devicePixelRatio || 1))}x${Math.round(screen.height * (devicePixelRatio || 1))}`,
      fullscreen: !!document.fullscreenElement || (innerWidth >= screen.width - 1 && innerHeight >= screen.height - 1),
      cores: navigator.hardwareConcurrency || null, deviceMemory: navigator.deviceMemory || null, crossOriginIsolated: !!window.crossOriginIsolated, protocol: location.protocol };
    E.windowsScale = Math.round((devicePixelRatio || 1) * 100) + '% (devicePixelRatio; includes browser zoom)';
    try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info');
      E.webgl = g ? { renderer: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER), vendor: x ? g.getParameter(x.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR), version: g.getParameter(g.VERSION), maxTexture: g.getParameter(g.MAX_TEXTURE_SIZE) } : null;
      const lc = g && g.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); } catch (_) { E.webgl = null; }
    E.webgpu = null;
    try { if (navigator.gpu) { const a = await Promise.race([navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), wait(4000).then(() => null)]);
      if (a) { let i = a.info || null; if (!i && a.requestAdapterInfo) i = await a.requestAdapterInfo().catch(() => null); E.webgpu = { vendor: i && i.vendor, architecture: i && i.architecture, device: i && i.device, description: i && i.description, fallback: !!(a.isFallbackAdapter || (i && i.isFallbackAdapter)) }; } else E.webgpu = { none: true }; } } catch (_) {}
    E.browser = navigator.userAgent;
    try { if (navigator.userAgentData) { const h = await navigator.userAgentData.getHighEntropyValues(['fullVersionList', 'platformVersion', 'architecture', 'bitness']);
      E.browserName = (h.fullVersionList || navigator.userAgentData.brands || []).filter((b) => !/not.a.brand/i.test(b.brand)).map((b) => b.brand + ' ' + b.version).join(', ');
      E.platform = `${navigator.userAgentData.platform} ${h.platformVersion || ''} ${h.architecture || ''} ${h.bitness ? h.bitness + '-bit' : ''}`.trim(); } } catch (_) {}
    if (!E.browserName) { const m = navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|Version)\/([\d.]+)/); E.browserName = m ? (m[1] === 'Edg' ? 'Edge' : m[1] === 'Version' ? 'Safari' : m[1]) + ' ' + m[2] : '?'; }
    const r = E.webgl ? E.webgl.renderer + ' ' + E.webgl.vendor : '';
    E.software = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic|mesa offscreen/i.test(r) || !!(E.webgpu && E.webgpu.fallback) || !E.webgl;
    E.gpu = E.webgl ? E.webgl.renderer : 'no WebGL';
    // The display's refresh as the browser paces animation frames (vsync): 2 s of rAF gaps at the menu.
    const gaps = []; let last = 0; const t0 = performance.now();
    while (performance.now() - t0 < (QT ? 800 : 2000)) { const t = await raf(); if (last) gaps.push(t - last); last = t; }
    const g = sortN(gaps), med = pct(g, 0.5) || 16.7, p10 = pct(g, 0.1) || med;
    const common = [30, 50, 60, 75, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 300, 360, 480, 500], hz = 1000 / med, near = common.find((c) => Math.abs(c - hz) / c < 0.04);
    E.refresh = { medianMs: r1(med), estimateHz: r1(hz), nearest: near || null, ceilingHz: r1(1000 / p10), frames: gaps.length,
      note: 'estimated from requestAnimationFrame at the menu: browsers pace frames to the display (vsync), so this is the frame-rate limit; the game adds no cap on a computer' + (DIAG.flags && DIAG.flags.fps30 ? ' (EXCEPT: the 30 FPS cap flag is ON)' : '') };
    E.frameLimit = `${near || r1(hz)} FPS (browser vsync cap; measured rAF ceiling ${r1(1000 / p10)} FPS)` + (DIAG.flags && DIAG.flags.fps30 ? '; DIAG 30 FPS cap flag ON' : '');
    E.flags = Object.keys(DIAG.flags || {}).filter((k) => DIAG.flags[k]);
    return E;
  }
  function hudNow() {
    const ps = window.__ps, b = document.body.classList;
    return { hud: b.contains('hud4') ? 'r4' : b.contains('hud2') ? 'r3' : 'old', scaleSetting: ps ? ps.hudScale : null,
      scaleK: (getComputedStyle(document.documentElement).getPropertyValue('--hk') || '').trim() || null, gl: typeof GLR === 'object' && !!GLR,
      sidebarPx: (() => { const s = document.getElementById('sidebar'); return s ? Math.round(s.getBoundingClientRect().width) : null; })(), window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio || 1 };
  }
  // Load times of this page: navigation, the menu ready (the loading screen gone), and what came from the network or a cache.
  function loads(tReady) {
    const n = performance.getEntriesByType('navigation')[0] || {}, rs = performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin));
    // (Phase 2.12) fromNetwork counts every request that reached the server, including revalidations: a cached file checked with the
    // server and answered "304 Not Modified" (the manifests are always checked: cache 'no-cache'). Chrome and Edge report those with
    // transferSize = the headers only (300) and the cached body's encodedBodySize, so they are told apart here: downloaded (a body came
    // over the network) and revalidated (headers only, the body from the HTTP cache).
    const net = rs.filter((e) => e.transferSize > 0), cache = rs.filter((e) => e.transferSize === 0 && (e.decodedBodySize > 0 || e.encodedBodySize > 0)), por = rs.filter((e) => /\/portraits\//.test(e.name));
    const reval = net.filter((e) => e.encodedBodySize > 0 && e.transferSize <= 1024 && e.transferSize < e.encodedBodySize + 300);
    return { pageMs: Math.round(n.responseEnd || 0), domReadyMs: Math.round(n.domContentLoadedEventEnd || 0), loadEventMs: Math.round(n.loadEventEnd || 0), menuReadyMs: tReady == null ? null : Math.round(tReady),
      requests: rs.length, fromNetwork: net.length, downloaded: net.length - reval.length, revalidated: reval.length, fromCache: cache.length, networkMB: MB(net.reduce((a, e) => a + e.transferSize, 0)), bodyMB: MB(rs.reduce((a, e) => a + (e.decodedBodySize || 0), 0)),
      portraits: { requests: por.length, fromNetwork: por.filter((e) => e.transferSize > 0).length, fetchMsP50: por.length ? Math.round(pct(sortN(por.map((e) => e.duration)), 0.5)) : null, fetchMsMax: por.length ? Math.round(Math.max(...por.map((e) => e.duration))) : null } };
  }
  async function menuReady() {
    for (let i = 0; i < 1200; i++) { const s = document.getElementById('splash'); if (window.__ps && (!s || s.classList.contains('gone')) && typeof G !== 'undefined' && G) return performance.now(); await wait(50); }
    return null;
  }
  async function uaMemory() {
    if (!(window.crossOriginIsolated && performance.measureUserAgentSpecificMemory)) return { method: 'n/a (needs a cross-origin isolated page in Chrome or Edge)' };
    try { const m = await Promise.race([performance.measureUserAgentSpecificMemory(), wait(QT ? 6000 : 30000).then(() => null)]); return m ? { method: 'measureUserAgentSpecificMemory', MB: MB(m.bytes) } : { method: 'measureUserAgentSpecificMemory (timed out)' }; } catch (e) { return { method: 'n/a (measureUserAgentSpecificMemory not available in this browser)' }; }
  }
  const memNow = () => (performance.memory ? { usedMB: MB(performance.memory.usedJSHeapSize), totalMB: MB(performance.memory.totalJSHeapSize), limitMB: MB(performance.memory.jsHeapSizeLimit) } : null);
  // Selection changes every 100-250 ms for s seconds: the sidebar's script time and the ESTIMATED next-frame latency of each.
  async function rapidFor(list, s) {
    const ps = window.__ps, hc = ps.hudCost, hud = [], resp = [], first = [], t0 = performance.now();
    const blds = G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === G.me);
    for (let i = 0; performance.now() - t0 < s * 1000 && !DiagHud.stop; i++) {
      const live = list.filter((u) => u.alive);
      let pick; if (i % 6 === 5 && blds.length) pick = [blds[i % blds.length]];   // (a structure: selected on its own in this game)
      else { const k = 1 + ((i * 37) % Math.max(1, Math.min(live.length, 60))); pick = live.filter((u, j) => (j + i) % 3 && j < k * 3).slice(0, k); if (!pick.length && live.length) pick = [live[i % live.length]]; }
      const ms0 = hc.ms, ta = performance.now(); G.selection = pick;
      await raf(); first.push(performance.now() - ta); await raf(); resp.push(performance.now() - ta); hud.push(hc.ms - ms0);
      await wait(100 + ((i * 53) % 151) - Math.min(100, performance.now() - ta));
    }
    const s1 = sortN(hud), s2 = sortN(resp), s3 = sortN(first);
    return { n: resp.length, sidebarP50: r1(pct(s1, 0.5)), sidebarP95: r1(pct(s1, 0.95)), nextFrameP50: r1(pct(s2, 0.5)), nextFrameP95: r1(pct(s2, 0.95)), nextFrameMax: r1(s2[s2.length - 1] || 0), firstFrameP50: r1(pct(s3, 0.5)) };
  }
  async function sceneSet(hud, out) {
    const ps = window.__ps, lib = L();
    for (let i = 0; i < FACS.length && !DiagHud.stop; i++) {
      const fac = FACS[i]; X.note = `Extended benchmark (HUD ${hud === 'r4' ? 4 : 3}): ${fac}, setting up`; X.save();
      const B = await lib.battle(fac, SEED + i, { mine: 200, theirs: 200, air: 16 });
      out.factions.push({ fac, tLoad: B.tLoad, decMs: B.decMs, pics: (ps.portraits.held[fac] || []).length, portraitMB: r1(ps.portraits.decoded / 1048576), heap: lib.heap(), units: G.entities.filter((e) => e.alive && e.kind === 'unit').length });
      const at = B.at, z0 = ps.cam.z, look = () => { ps.cam.z = z0; ps.centerOn(at.x, at.y); };
      const win = async (scene, fn) => { X.note = `Extended benchmark (HUD ${hud === 'r4' ? 4 : 3}): ${fac}, ${scene}`; const r = await fn(); out.windows.push(Object.assign({ hud, fac, scene, seconds: SCENE }, r)); };
      look(); G.selection = []; ps.setTab('build'); await wait(WARMS * 1000);
      await win('large battle', () => lib.frames(SCENE));
      await win('camera across the map', () => lib.frames(SCENE, (t) => { const a = t / 1000 * (QT ? 2 : 0.35); ps.centerOn(WORLD * (0.5 + 0.4 * Math.sin(a)), WORLD * (0.5 + 0.4 * Math.sin(a * 1.31 + 1))); }));
      look(); await wait(WARMS * 1000);
      await win('rapid selection', async () => { const fr = lib.frames(SCENE), sel = await rapidFor(B.mine, SCENE); return Object.assign({ sel }, await fr); });
      G.selection = B.mine.filter((u) => u.alive); await wait(WARMS * 1000);
      const mix = { inf: 0, veh: 0, air: 0 }; for (const u of G.selection) mix[u.cls] = (mix[u.cls] || 0) + 1; const noAir = !Object.keys(UNIT_DEFS).some((k) => UNIT_DEFS[k].cls === 'air' && !UNIT_DEFS[k].scripted && (UNIT_DEFS[k].factions || []).includes(fac));
      await win(`max mixed selection`, async () => Object.assign({ mix: `${G.selection.length} (${mix.inf} infantry, ${mix.veh} vehicles, ${mix.air} aircraft${noAir ? ': this faction makes none' : ''})` }, await lib.frames(SCENE)));
      lib.fillQueues(B.team);
      for (const t of ps.stripTypes(B.team, 'L').filter((k) => BUILD_DEFS[k])) ps.startProduction(B.team, t);
      G.selection = []; const tabs = ['build', 'defense', 'infantry', 'vehicles']; ps.setTab(tabs[0]); await wait(WARMS * 1000);
      await win('full queues (every tab)', () => lib.frames(SCENE, (t) => ps.setTab(tabs[Math.min(3, Math.floor(t / (SCENE * 250)))])));
      G.selection = []; ps.setTab('build');
    }
    // Restarts, switching faction each time: load, the heap's floor, portraits held.
    const order = QT ? ['allies', 'rebels'] : ['allies', 'soviets', 'rebels', 'allies', 'soviets', 'rebels'];
    for (let i = 0; i < order.length && !DiagHud.stop; i++) {
      const fac = order[i]; X.note = `Extended benchmark (HUD ${hud === 'r4' ? 4 : 3}): restart ${i + 1} of ${order.length} (${fac})`;
      const t0 = performance.now(); ps.startGame(424242 + i, [{ faction: fac, ally: 0, ai: false }, { faction: L().FOE[fac], ally: 1, ai: true, diff: 'hard' }]);
      { const m = document.getElementById('menu'); if (m) m.hidden = true; }
      await lib.loaded(); const tl = Math.round(performance.now() - t0);
      out.restarts.push({ fac, tLoad: tl, heap: await lib.floor(QT ? 1 : 4), portraitMB: r1(ps.portraits.decoded / 1048576) });
    }
    ps.startGame(); { const m = document.getElementById('menu'); if (m) m.hidden = false; } await wait(1000);
    out.menu = { heap: await lib.floor(QT ? 1 : 6), portraitMB: r1(ps.portraits.decoded / 1048576) };
    out.mem = memNow(); out.uaMem = await uaMemory();
  }
  // ---- the run, across reloads ----
  function go(extra) {   // (reload into the next step: its HUD in the address, the test switch kept)
    const st = step(), q = new URLSearchParams(plan.search.replace(/^\?/, '')); q.delete('rhcold');
    if (st && st.hud) q.set('hud', st.hud);
    const s = q.toString(); X.save(); setTimeout(() => location.replace(location.pathname + (s ? '?' + s : '') + (extra || '')), 300);
  }
  X.save = () => { if (plan) { plan.note = X.note; save(); } };
  async function start() {
    if (X.running || DiagHud.running) return;
    X.running = true; DiagHud.stop = false; X.note = 'Extended benchmark: measuring this computer';
    const E = await env();
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (_) {}
    plan = { active: true, v: 1, i: 0, nonce: Math.random().toString(36).slice(2, 10), search: location.search, env: E, startHud: hudNow(), t0: Date.now(),
      steps: [{ k: 'cold', hud: 'r4', cold: true }, { k: 'prime', hud: 'r4' }, { k: 'run', hud: 'r4' }, { k: 'run', hud: 'r3' }, { k: 'done' }], loads: {}, huds: {}, errors: {} };
    go();
  }
  function cancel() { DiagHud.stop = true; if (plan) { plan.active = false; plan.cancelled = true; save(); } X.note = 'Extended benchmark cancelled'; try { sessionStorage.removeItem(KEY); } catch (_) {} }
  async function resume() {
    const st = step(); if (!st) return;
    X.running = true; DiagHud.stop = false; let errors = 0; const onErr = () => errors++;
    addEventListener('error', onErr); addEventListener('unhandledrejection', onErr);
    const stop = document.createElement('button'); stop.textContent = 'Cancel benchmark'; stop.style.cssText = 'position:fixed;right:4px;bottom:4px;z-index:2147483647;font:11px sans-serif;opacity:0.6';
    stop.onclick = () => { cancel(); stop.remove(); location.replace(location.pathname + plan.search); };
    try {
      const tReady = await menuReady(); if (!plan.active) return;
      document.body.append(stop);
      ET.on = true;
      if (st.k === 'cold' || st.k === 'run') {
        await wait(QT ? 300 : 1500);
        const key = st.k === 'cold' ? 'cold' : 'warm-' + st.hud, ld = loads(tReady), h = hudNow();
        // the first battle: the same in every step (Allies, the first seed), its load timed
        X.note = `Extended benchmark: ${key} load, first battle`;
        const B = await L().battle('allies', SEED, { mine: 200, theirs: 200, air: 16 });
        plan.loads[key] = Object.assign({ hud: h.hud, battleMs: B.tLoad, portraitDecodeMs: B.decMs, portraitsHeld: (window.__ps.portraits.held.allies || []).length }, ld, { afterBattle: loads(tReady) });
        if (st.k === 'run') {
          const out = plan.huds[st.hud] = { hud: hudNow(), windows: [], factions: [], restarts: [], menu: null };
          save(); await sceneSet(st.hud, out);
        }
      }
      // (Phase 2.11) The warm-up: the cold load fetched every asset under a unique address, so the normal addresses were not in
      // the HTTP cache yet and the first "warm" load fetched the battle's pictures from the network (seen in the package test:
      // 54 network requests cold, 55 "warm"). This step loads the same first battle under the normal addresses, unmeasured, so
      // the warm loads that follow are warm.
      if (st.k === 'prime') {
        await wait(QT ? 300 : 1500);
        X.note = 'Extended benchmark: warming the HTTP cache (not measured)';
        await L().battle('allies', SEED, { mine: 200, theirs: 200, air: 16 });
      }
      if (st.k === 'done') {
        ET.on = false;
        const R = { kind: 'pc-hud-bench-extended', v: 1, quickTest: QT, env: plan.env, startHud: plan.startHud, endHud: hudNow(), loads: plan.loads, huds: plan.huds, errors: plan.errors, latency: plan.latency || null,
          minutes: r1((Date.now() - plan.t0) / 60000), order: 'cold (HUD 4), an unmeasured warm-up, then HUD 4, then HUD 3' };
        plan.active = false; save(); try { sessionStorage.removeItem(KEY); } catch (_) {}
        X.result = R; X.text = format(R); try { localStorage.setItem(LAST, JSON.stringify(R)); } catch (_) {}
        X.note = 'Extended benchmark done: DIAG > Copy / Download';
        DIAG.event && DIAG.event('pc-hud-bench-extended', R); DIAG.flush && DIAG.flush();
        stop.remove(); X.running = false; show(); return;
      }
      if (DiagHud.stop || !plan.active) return;
      plan.errors[st.k + (st.hud ? '-' + st.hud : '')] = errors;
      const lat = etSummary(); if (lat.interactions) plan.latency = lat;   // (someone touched it: kept, and the report says so)
      plan.i++; go();
    } catch (e) {
      X.note = 'Extended benchmark stopped: ' + (e && e.message); plan.active = false; plan.error = String(e && e.stack || e); save();
      DIAG.err && DIAG.err('pc-hud-bench-extended', e); X.running = false; stop.remove();
    } finally { removeEventListener('error', onErr); removeEventListener('unhandledrejection', onErr); }
  }
  // ---- measured presentation latency: the click test (real input only) ----
  async function clickTest(secs) {
    if (X.running) return null;
    X.running = true; ET.list = []; ET.n = 0;
    const s = secs || (QT ? 3 : 20), ban = document.createElement('div');
    ban.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2147483647;font:bold 14px sans-serif;color:#fff;background:rgba(150,20,20,.9);padding:6px 12px;border-radius:4px;pointer-events:none';
    try {
      X.note = 'Click test: setting up'; await L().battle('allies', SEED, { mine: 200, theirs: 200, air: 16 });
      document.body.append(ban); ET.on = true;
      for (let t = s; t > 0; t--) { ban.textContent = `Click test: click and drag-select your units, use group keys, for ${t} s`; await wait(1000); }
      ET.on = false; ban.remove();
      const lat = etSummary();
      if (X.result) { X.result.latency = lat; X.text = format(X.result); try { localStorage.setItem(LAST, JSON.stringify(X.result)); } catch (_) {} }
      else { X.result = { kind: 'click-test', env: await env(), latency: lat, huds: {}, loads: {} }; X.text = format(X.result); }
      X.note = 'Click test done'; return lat;
    } finally { ET.on = false; ban.remove(); X.running = false; }
  }
  // ---- the report ----
  const f = (v, w) => String(v == null ? '-' : v).padStart(w);
  function format(R) {
    const E = R.env || {}, T = [];
    if (E.software) T.push('*** SOFTWARE RENDERING (' + E.gpu + '): THESE NUMBERS ARE NOT REAL GAMING-HARDWARE PERFORMANCE ***', '');
    if (R.quickTest) T.push('*** TEST RUN (?diagquick=1: 2 s windows): not a benchmark ***', '');
    T.push(`Red Horizon PC HUD benchmark, EXTENDED  ${E.version || ''}  ${(E.when || '').slice(0, 16).replace('T', ' ')}  (${R.minutes == null ? '?' : R.minutes} min)`);
    if (E.build) T.push(`Build ${E.build.commit} (${E.build.branch}) built ${E.build.built}`);
    T.push(`GPU (WebGL): ${E.webgl ? E.webgl.renderer + ' / ' + E.webgl.vendor : 'none'}`);
    T.push(`GPU (WebGPU): ${!E.webgpu ? 'not available' : E.webgpu.none ? 'no adapter' : [E.webgpu.vendor, E.webgpu.architecture, E.webgpu.device, E.webgpu.description].filter(Boolean).join(' / ') + (E.webgpu.fallback ? ' (FALLBACK adapter: software)' : '')}`);
    T.push(`Rendering: ${E.software ? 'SOFTWARE' : 'hardware'}`);
    T.push(`Browser: ${E.browserName || '?'}${E.platform ? '  on ' + E.platform : ''}`);
    T.push(`Screen ${E.screen} (x DPR = ${E.physical} physical)  window ${E.window}  devicePixelRatio ${E.dpr} = Windows scale ${E.windowsScale}  ${E.fullscreen ? 'full screen' : 'NOT full screen (press F11)'}`);
    if (E.refresh) T.push(`Display refresh (estimate): ${E.refresh.estimateHz} Hz${E.refresh.nearest ? ` (~${E.refresh.nearest} Hz)` : ''}; frame-rate limit: ${E.frameLimit}`);
    T.push(`CPU threads ${E.cores || '?'}, deviceMemory ${E.deviceMemory || '?'} GB, cross-origin isolated ${E.crossOriginIsolated ? 'yes' : 'no'}${E.flags && E.flags.length ? ', DIAG flags ON: ' + E.flags.join(',') : ''}`);
    const hs = Object.keys(R.huds || {});
    for (const k of hs) { const h = R.huds[k].hud || {}; T.push(`HUD ${k === 'r4' ? '4 (portraits)' : '3'}: in-game interface scale setting ${h.scaleSetting} (factor ${h.scaleK || '-'}), sidebar ${h.sidebarPx} px, renderer ${h.gl ? 'WebGL' : '2D canvas'}`); }
    const Ls = R.loads || {};
    if (Object.keys(Ls).length) {
      T.push('', 'LOADING                 page   DOM ready  menu ready  first battle  portraits decoded   requests: downloaded/revalidated/cache  network MB');
      for (const [k, l] of Object.entries(Ls)) { const a = l.afterBattle || l; T.push(`${k.padEnd(20)} ${f(l.pageMs, 6)} ${f(l.domReadyMs, 10)} ${f(l.menuReadyMs, 11)} ${f(l.battleMs, 13)} ${f(l.portraitDecodeMs == null ? null : l.portraitDecodeMs + ' (' + l.portraitsHeld + ')', 18)}   ${f((a.downloaded == null ? a.fromNetwork : a.downloaded) + '/' + (a.revalidated == null ? '-' : a.revalidated) + '/' + a.fromCache, 34)} ${f(a.networkMB, 11)}`); }
      T.push('(ms from navigation start; cold = every asset address unique so the HTTP cache cannot answer, Cache Storage cleared; the OS file cache and GPU shader cache may still be warm: restart Windows for a truly cold start;',
        ' revalidated = a cached file checked with the server, "304 Not Modified", headers only: the manifests are always checked)');
    }
    const W = (k) => ((R.huds[k] || {}).windows || []);
    if (hs.length) {
      T.push('', ('SCENES (each ' + (W(hs[0])[0] ? W(hs[0])[0].seconds : '?') + ' s; frame times in ms)').padEnd(36) + ' HUD avgFPS 1%low   p50   p95   p99   max >33ms >50ms >100ms heapMB');
      const keys = []; for (const k of hs) for (const w of W(k)) { const id = w.fac + ' ' + w.scene; if (!keys.includes(id)) keys.push(id); }
      for (const id of keys) for (const k of hs) { const w = W(k).find((x) => x.fac + ' ' + x.scene === id); if (!w) continue;
        T.push(`${(k === hs[0] ? id : '').padEnd(36)} ${k === 'r4' ? '  4' : '  3'} ${f(w.fps, 6)} ${f(w.low1, 5)} ${f(w.p50, 5)} ${f(w.p95, 5)} ${f(w.p99, 5)} ${f(w.max, 5)} ${f(w.o33, 5)} ${f(w.o50, 5)} ${f(w.stalls, 5)} ${f(w.heap, 6)}`
          + (w.mix ? `   selected ${w.mix}` : '') + (w.sel ? `\n${''.padEnd(41)}selection changes ${w.sel.n}: sidebar script p50/p95 ${w.sel.sidebarP50}/${w.sel.sidebarP95} ms; ESTIMATED next-frame latency p50/p95/max ${w.sel.nextFrameP50}/${w.sel.nextFrameP95}/${w.sel.nextFrameMax} ms` : '')); }
      if (hs.length > 1) {
        T.push('', 'HUD 4 against HUD 3 (same scenes, same seeds): average over all scenes');
        for (const k of hs) { const w = W(k), av = (p) => r1(w.reduce((a, x) => a + (x[p] || 0), 0) / (w.length || 1)), sm = (p) => w.reduce((a, x) => a + (x[p] || 0), 0), sel = w.filter((x) => x.sel);
          T.push(`  HUD ${k === 'r4' ? 4 : 3}: avg FPS ${av('fps')}, 1% low ${av('low1')}, p99 ${av('p99')} ms; frames >33 ms ${sm('o33')}, >50 ms ${sm('o50')}, stalls >100 ms ${sm('stalls')}; sidebar script p95 ${sel.length ? r1(Math.max(...sel.map((x) => x.sel.sidebarP95))) : '-'} ms (worst scene)`); }
      }
      for (const k of hs) { const H = R.huds[k];
        T.push('', `HUD ${k === 'r4' ? 4 : 3}: battles ready in ${H.factions.map((x) => `${x.fac} ${x.tLoad} ms (portraits ${x.decMs == null ? '-' : x.decMs + ' ms, ' + x.pics + ' pictures, ' + x.portraitMB + ' MB held'}; ${x.units} units)`).join('; ')}`);
        T.push(`  restarts with faction switching (load / heap floor / portraits held): ${H.restarts.map((r) => `${r.fac} ${r.tLoad} ms / ${r.heap == null ? '-' : r.heap + ' MB'} / ${r.portraitMB} MB`).join('; ')}`);
        const hp = H.restarts.map((r) => r.heap).filter((v) => v != null); if (hp.length > 1) T.push(`  heap floor change over the restarts: ${r1(hp[hp.length - 1] - hp[0])} MB (first ${hp[0]}, last ${hp[hp.length - 1]})`);
        T.push(`  menu afterwards: heap floor ${H.menu && H.menu.heap != null ? H.menu.heap + ' MB' : '-'}, portraits held ${H.menu ? H.menu.portraitMB : '-'} MB; JS heap ${H.mem ? `${H.mem.usedMB} used / ${H.mem.totalMB} total / ${H.mem.limitMB} limit MB (performance.memory)` : 'n/a (performance.memory: Chrome/Edge only)'}; whole page ${H.uaMem && H.uaMem.MB != null ? H.uaMem.MB + ' MB (' + H.uaMem.method + ')' : (H.uaMem ? H.uaMem.method : 'n/a')}`);
      }
    }
    T.push('', 'LATENCY');
    T.push('  Estimated next-frame latency: the scripted selection changes above (change -> second animation frame, when the sidebar has been redrawn; NOT when it reached the screen).');
    const lt = R.latency;
    if (lt && lt.interactions) T.push(`  MEASURED presentation latency (${lt.method}): ${lt.interactions} interactions, ${lt.over16} took 16 ms or more` + (lt.over16 ? `; of those p50 ${lt.p50} / p95 ${lt.p95} / max ${lt.max} ms` : ' (all of them under 16 ms)') + (lt.byEvent.length ? '; ' + lt.byEvent.map((b) => `${b.event} n ${b.n} p95 ${b.p95} (input delay p95 ${b.delayP95}, handlers p95 ${b.procP95})`).join('; ') : ''));
    else T.push('  MEASURED presentation latency: not measured (only real clicks and keys can be measured: run the Click test).');
    const er = R.errors || {}; T.push('', `Errors during the run: ${Object.keys(er).length ? Object.entries(er).map(([k, v]) => k + ' ' + v).join(', ') : 'none recorded'}`);
    // (?diagprof=1 only: each scene's per-phase profile, DiagProf; absent otherwise, so the report is unchanged)
    const pw = []; for (const k of Object.keys(R.huds || {})) for (const w of R.huds[k].windows || []) if (w.prof && typeof DiagProf === 'object' && DiagProf) pw.push(`HUD ${k === 'r4' ? 4 : 3} ${w.fac} ${w.scene}\n` + DiagProf.text(w.prof, '  '));
    if (pw.length) T.push('', 'PER-PHASE PROFILE (?diagprof=1: the profiler adds its own overhead; FPS from a run without it is the reference)', ...pw);
    return T.join('\n');
  }
  function csv(R) {
    const E = R.env || {}, cols = ['hud', 'faction', 'scene', 'seconds', 'frames', 'avg_fps', 'low1_fps', 'p50_ms', 'p95_ms', 'p99_ms', 'max_ms', 'over33', 'over50', 'stalls_over100', 'heap_mb', 'sel_changes', 'sidebar_p50_ms', 'sidebar_p95_ms', 'est_next_frame_p50_ms', 'est_next_frame_p95_ms', 'est_next_frame_max_ms', 'selected',
      'version', 'gpu', 'software', 'browser', 'screen', 'window', 'dpr', 'refresh_hz', 'scale_setting'];
    const q = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v)), rows = [cols.join(',')];
    for (const k of Object.keys(R.huds || {})) for (const w of R.huds[k].windows) {
      const s = w.sel || {};
      rows.push([k, w.fac, w.scene, w.seconds, w.n, w.fps, w.low1, w.p50, w.p95, w.p99, w.max, w.o33, w.o50, w.stalls, w.heap, s.n, s.sidebarP50, s.sidebarP95, s.nextFrameP50, s.nextFrameP95, s.nextFrameMax, w.mix,
        E.version, E.gpu, E.software ? 'SOFTWARE' : 'hardware', E.browserName, E.screen, E.window, E.dpr, E.refresh && E.refresh.estimateHz, (R.huds[k].hud || {}).scaleSetting].map(q).join(','));
    }
    return rows.join('\r\n') + '\r\n';
  }
  function download(kind) {
    const R = X.result; if (!R) return;
    const E = R.env || {}, name = `red-horizon-hud-bench-${(E.when || new Date().toISOString()).slice(0, 16).replace(/[:T]/g, '-')}-${E.screen || ''}@${E.dpr || ''}`;
    const one = (data, ext, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name + '.' + ext; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    if (kind !== 'csv') one(JSON.stringify(R, null, 1), 'json', 'application/json');
    if (kind !== 'json') one(csv(R), 'csv', 'text/csv');
  }
  function copy() { return navigator.clipboard ? navigator.clipboard.writeText(X.text) : Promise.reject(new Error('no clipboard')); }
  // The results on screen at the end (the DIAG panel shows them too).
  function show() {
    const o = document.createElement('div'); o.id = 'rhHudxOut';
    o.style.cssText = 'position:fixed;inset:20px;z-index:2147483647;background:rgba(14,16,20,.97);border:1px solid #c55;border-radius:6px;padding:10px;display:flex;flex-direction:column;gap:6px;font:13px sans-serif;color:#eee';
    o.innerHTML = '<b>Red Horizon: extended PC HUD benchmark results</b><textarea readonly style="flex:1;font:11px/1.3 monospace;white-space:pre;background:#000;color:#dfe"></textarea><div><button data-k="copy">Copy report</button> <button data-k="json">Download JSON</button> <button data-k="csv">Download CSV</button> <button data-k="close">Close</button> <span></span></div>';
    o.querySelector('textarea').value = X.text;
    for (const b of o.querySelectorAll('button')) b.style.cssText = 'font:13px sans-serif;padding:6px 10px;color:#fff;background:#345;border:1px solid #8ab;border-radius:4px';
    o.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.stopPropagation(); const k = b.dataset.k, msg = o.querySelector('span');
      if (k === 'copy') copy().then(() => { msg.textContent = 'Copied'; }).catch(() => { const t = o.querySelector('textarea'); t.focus(); t.select(); msg.textContent = 'Press Ctrl+C'; });
      else if (k === 'close') o.remove(); else download(k); });
    for (const ev of ['pointerdown', 'mousedown', 'wheel', 'keydown']) o.addEventListener(ev, (e) => e.stopPropagation());
    document.body.append(o);
  }
  X.csv = csv; X.format = format; X.show = show;
  if (DIAG.on && step()) {
    const go2 = () => resume();
    if (document.readyState === 'complete') setTimeout(go2, 0); else addEventListener('load', go2, { once: true });
  }
  return X;
})();
