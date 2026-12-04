'use strict';
// Pre-rendered vehicles (looks only, both modes): the Red Horizon vehicle art standard (docs/vehicle-art-template.md).
// Vehicles modelled in Blender and rendered offline (tools/blender/: rh_vehicle.py, a vehicle's script, pack.py) into
// vehicles/<type>/: 32 facings each of hull, turret and gun (or guns: the Heavy Tank's two, manifest `guns`), their ground
// shadows, a team-colour mask and a lighting map
// (gl.js normal map), at R pixels a game px (4). The voxel renderer stays: any vehicle not listed here, or while its sheets
// load, or with ?veh=voxel (localStorage rh-veh 'voxel'), or where pictures cannot be fetched (a page opened from a file,
// the server), is drawn as before.
//
// Drawn through the same globals the voxel vehicles use (wrapped here, after vxl.js): hullSprite, turretSprite,
// barrelSprite (art.js draws the gun apart, recoiling along itself, in front of or behind the turret by its facing) and
// turretOffset; and through hooks for drawing only: vehTurretZ (where art.js puts the turret: the pictures are centred zc
// game px above the turret's pivot), vehMuzzle (art.js's muzzle flash at the gun's real end) and vehShotFix (ui.js: the
// shot leaving the drawn muzzle). The simulation is not touched: turretZ, world.js's muzzle and the server are as before.
//
// Sizes: a frame is made at the frame's own pixels per game px (art.js FRAME_RS, set by gl.js: 4 zoomed in, 2 at a phone's
// usual zoom with the adaptive frame, 1 for the 2D way): at 4 the masters' own pixels, at 2 and 1 the packer's levels
// (made once from the masters), never shrunk again here, so nothing shimmers or softens. Standard: docs/vehicle-art-template.md. Every frame's offset from its pivot is a whole game px (pack.py), so turning never jitters.
// Team colours: the masters are in their own faction's colours (manifest `native`: the Medium Tank the Allies' royal blue,
// the Heavy Tank the Soviets' red), used as they are for that faction's main colours; any other side's colours are put in
// through the mask, keeping the shading (the masters' light and dark mapped onto the side's own ramp). Wrecks: charred
// from the same pictures.
/* global hullSprite, turretSprite, barrelSprite, turretOffset, turretZ, BURNT, mkCanvas, HEADLESS, GLR, rgbInt, toView */

const RHVeh = (() => {
  const TYPES = ['mtank', 'htank', 'ltank', 'mammoth', 'ranger', 'apc', 'btr', 'harv'];   // (the Heavy Tank: twin guns, masters in Soviet red; the Light Tank: turret well behind the middle; the Mammoth: twin guns fired together, missile pods; the Ranger: a machine gun on a roof mount, its tracers from the drawn gun (vehTracerFrom); the Allied APC: the same on a shielded roof mount; the Soviet btr: eight wheels, a faceted roof mount, masters in Soviet red; the Ore Truck: no turret or gun, the ore an
  // overlay layer over the one hull sheet while loaded; docs/NOTES.md)
  // Types with a package per faction (the unit's gameplay shared, its art not): the Ore Truck, the Allies' six-wheeled truck in
  // vehicles/harv/ and the Soviets' tracked truck in vehicles/harv_sov/. A unit (or wreck) of such a type without a faction is
  // drawn the voxel way.
  const VAR = { harv: { allies: 'harv', soviets: 'harv_sov' } };
  const BASE = { harv_sov: 'harv' };   // (a package's unit type)
  const PACKS = [...TYPES, 'harv_sov'];
  const keyOf = (u) => (VAR[u.def.type] ? VAR[u.def.type][u.faction] : u.def.type);   // the unit's package
  const q = typeof location !== 'undefined' ? location.search : '';
  let pref = 'sprite';
  try { if (typeof localStorage !== 'undefined' && localStorage.getItem('rh-veh') === 'voxel') pref = 'voxel'; } catch (_) {}
  if (/[?&]veh=voxel\b/.test(q)) pref = 'voxel';
  if (/[?&]veh=sprite\b/.test(q)) pref = 'sprite';
  // How the 2 and 1 px a game px frames are made (?vehfilter=, for comparing): 'sheet' (default) the packer's own, made once
  // from the masters with Lanczos and a light sharpening (pack.py); 'smooth' the masters shrunk here by the canvas; 'nearest'
  // the masters' every 2nd or 4th pixel.
  let filter = ((q.match(/[?&]vehfilter=(sheet|smooth|nearest)\b/) || [])[1]) || 'sheet';
  const can = () => typeof location !== 'undefined' && /^(https?|app):$/.test(location.protocol)
    && typeof createImageBitmap === 'function' && typeof fetch === 'function' && !(typeof HEADLESS !== 'undefined' && HEADLESS);
  // Memory: a type keeps its sheets as the fetched files (blobs, about 0.8 MB for the Medium Tank). They are decoded (about
  // 8.4 MB) only to make a set of frames (one side's colours at one size: all 32 facings of hull, turret and gun, with lighting
  // maps and shadows), then closed. The sets the game will want are made at once after loading (the Allies' colours and
  // wrecks, at HD's 2 px a game px and at 1, which the 2D way uses: also after WebGL's context is lost); another side's
  // colours, met in a battle, decode the sheets again for a moment (that side's tanks drawn as voxels meanwhile). Frames are
  // canvases, so WebGL can upload them again whenever it needs to; nothing is let go while it can still be drawn.
  const V = {};
  const R = { loads: {}, frames: 0, bytes: 0, masters: 0, decodes: 0, releases: 0, sets: 0 };
  async function load(type) {
    if (V[type] || !can()) return;
    const t0 = performance.now();
    const man = await fetch('vehicles/' + type + '/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!man) return;
    const blob = async (name) => { const r = await fetch('vehicles/' + type + '/' + man.sheets[name] + '?h=' + man.hash); if (!r.ok) throw new Error(name); return r.blob(); };
    const names = Object.keys(man.sheets), blobs = {};
    (await Promise.all(names.map(blob))).forEach((b, i) => { blobs[names[i]] = b; });
    const v = { type, man, blobs, bmp: null, decoding: null, sets: new Set(), want: new Map(), pals: new Map(), ramp: null };
    await decode(v);
    const levels = typeof HD !== 'undefined' && HD.on ? [...new Set([Math.min(HD.FK || 2, man.R), ...(typeof GLR !== 'undefined' && GLR.frs === 'auto' ? [2] : []), 1])] : [1];   // (?frs=auto: 2 as well)   // (the HD frame's size, and 1 for the 2D way)
    const nat = man.native || 'allies';
    for (const k of levels) { buildSet(v, palFor(nat), k); buildSet(v, BURNT, k); }
    if (v.bmp.cameo) {   // the build-menu picture, in its faction's colours and a teammate's two (drawVar 1, 2)
      v.cameos = new Map();
      const keep = typeof drawVar !== 'undefined' ? drawVar : 0;
      try { for (const dv of [0, 1, 2]) { drawVar = dv; v.cameos.set(nat + dv, cameoPic(v, palFor(nat))); } } finally { drawVar = keep; }
    }
    release(v);
    V[type] = v;
    if (v.cameos && typeof document !== 'undefined') {   // a sidebar already showing the voxel picture: the new one in its place
      const t = typeof G !== 'undefined' && G && G.teams && G.teams[G.me];
      if (t) for (const img of document.querySelectorAll('.cameo[data-type="' + (BASE[type] || type) + '"] img')) { const u = cameoOf(BASE[type] || type, t.faction, t.variant); if (u) img.src = u; }
    }
    R.loads[type] = Math.round(performance.now() - t0);
  }
  const L = {};   // each package's loading (settled whether it loaded or not)
  const loadAll = () => { for (const t of PACKS) if (!L[t] || (!V[t] && L[t].done)) { const p = load(t).catch((e) => { R.failed = (R.failed || []).concat(t); console.warn('vehicle sheets', t, e); }); L[t] = p; p.then(() => { p.done = true; }); } };
  if (pref === 'sprite') loadAll();
  async function decode(v) {
    if (v.bmp) return;
    if (!v.decoding) {
      const names = Object.keys(v.blobs);
      v.decoding = Promise.all(names.map((n) => createImageBitmap(v.blobs[n]))).then((bs) => {
        v.bmp = {}; names.forEach((n, i) => { v.bmp[n] = bs[i]; }); v.decoding = null; R.decodes++;
        R.masters += bs.reduce((a, b) => a + b.width * b.height * 4, 0);
      });
    }
    return v.decoding;
  }
  function release(v) {
    if (!v.bmp) return;
    for (const b of Object.values(v.bmp)) { R.masters -= b.width * b.height * 4; if (b.close) b.close(); }
    v.bmp = null; v.pals.clear(); R.releases++;
  }
  // Frames asked for while the sheets were closed: decode, make every set wanted, close again.
  function fetchSets(v) {
    if (v.decoding || v.pending) return;
    v.pending = true;
    decode(v).then(() => { for (const [, w] of v.want) buildSet(v, w.pal, w.k); v.want.clear(); release(v); v.pending = false; })
      .catch((e) => { v.pending = false; console.warn('vehicle sheets', v.type, e); });
  }
  // V13 Phase 3 (loading stability): a battle's colours made while the loading card is up. Without this, every side not in a
  // package's own colours (the Allies' tanks in a teammate's green, a second Soviet side...) had its frames made on the main
  // thread in the battle's first seconds, a package's sheets decoded and recoloured at a time (frame -> fetchSets): stalls just
  // after the card closed. Here: each package of a faction in the battle, once its files are in, is decoded once and every side's
  // set made at the levels load() makes, yielding between sets so the card keeps moving; then closed again. A package that does
  // not load is skipped (its units drawn the voxel way, as before), so this always finishes. ui.js waits for it (prepReady).
  const PREP = { want: 0, done: 0, skipped: 0, ms: 0, made: 0, build: 0, state: 'idle', id: 0 };
  const yieldNow = () => new Promise((r) => setTimeout(r, 0));
  async function prepare(teams) {
    const id = ++PREP.id;
    Object.assign(PREP, { want: 0, done: 0, skipped: 0, ms: 0, made: 0, build: 0, state: 'busy' });
    const t0 = performance.now();
    if (pref !== 'sprite' || !can() || !teams) { PREP.state = 'done'; return; }
    loadAll();
    const sides = teams.map((tm) => ({ f: tm.faction, v: tm.variant | 0 }));
    const types = PACKS.filter((t) => { const b = BASE[t] || t, d = typeof UNIT_DEFS !== 'undefined' && UNIT_DEFS[b];
      return sides.some((sd) => (VAR[b] ? VAR[b][sd.f] === t : !d || !d.factions || d.factions.includes(sd.f))); });
    PREP.want = types.length;
    for (const t of types) {
      try { await L[t]; } catch (_) {}
      if (id !== PREP.id) return;   // (another battle began meanwhile)
      const v = V[t];
      if (!v) { PREP.skipped++; PREP.done++; continue; }
      const d = typeof UNIT_DEFS !== 'undefined' && UNIT_DEFS[BASE[t] || t];
      const levels = [Math.min(level(), v.man.R)];   // (the size frame() will ask for now: WebGL's frame resolution, 1 for the 2D way; another size, after a zoom, is made then as before)
      const jobs = [];
      for (const sd of sides) {
        if (VAR[BASE[t] || t] ? VAR[BASE[t] || t][sd.f] !== t : d && d.factions && !d.factions.includes(sd.f)) continue;
        const keep = typeof drawVar !== 'undefined' ? drawVar : 0;
        let pal; try { drawVar = sd.v; pal = palFor(sd.f); } finally { drawVar = keep; }
        for (const k of levels) { const sk = palKey(v, pal) + pal.key + '@' + k + filter; if (!v.sets.has(sk) && !jobs.some((j) => j.sk === sk)) jobs.push({ sk, pal, k }); }
      }
      if (jobs.length) {
        v.pending = true;   // (fetchSets keeps off meanwhile)
        try {
          await decode(v);
          for (const j of jobs) { const b0 = performance.now(); if (!v.sets.has(j.sk)) { buildSet(v, j.pal, j.k); PREP.made++; PREP.build += performance.now() - b0; } await yieldNow(); if (!v.bmp) await decode(v); }
          for (const [, w] of v.want) buildSet(v, w.pal, w.k); v.want.clear();
        } catch (e) { console.warn('vehicle sets', t, e); PREP.skipped++; }
        release(v); v.pending = false;
      }
      PREP.done++;
    }
    if (id === PREP.id) { PREP.ms = Math.round(performance.now() - t0); PREP.state = 'done'; }
  }
  const active = (d) => pref === 'sprite' && !!(d && V[d.type]);
  const activeFor = (u) => pref === 'sprite' && !!(u.def && V[keyOf(u)]);
  // The blue's light-to-dark range in the masters (team-coloured pixels only), for putting other sides' colours in.
  function rampOf(v) {
    if (v.ramp) return v.ramp;
    const c = pixels(v.bmp.color).data, m = pixels(v.bmp.mask).data, hist = new Uint32Array(256);
    let n = 0;
    for (let i = 0; i < c.length; i += 4) if (m[i] > 200 && c[i + 3] > 200) { hist[Math.round(c[i] * 0.299 + c[i + 1] * 0.587 + c[i + 2] * 0.114)]++; n++; }
    const at = (f) => { let s = 0; for (let j = 0; j < 256; j++) { s += hist[j]; if (s >= n * f) return j; } return 255; };
    return (v.ramp = [at(0.04), at(0.97)]);
  }
  // A side's colour at t (0 darkest .. 1 lightest), along its palette.
  function palAt(pal, t) {
    const st = [[0, pal.deep || pal.dark], [0.35, pal.dark], [0.7, pal.main], [1, pal.light]];
    let j = 0; while (j < st.length - 2 && t > st[j + 1][0]) j++;
    const [ta, ca] = st[j], [tb, cb] = st[j + 1], f = Math.max(0, Math.min(1, (t - ta) / (tb - ta))), A = rgbInt(ca), B = rgbInt(cb);
    return [0, 8, 16].map((sh) => Math.round(((A >> (16 - sh)) & 255) * (1 - f) + ((B >> (16 - sh)) & 255) * f));
  }
  // The team-colour mask at a colour sheet's size (the packer's smaller sheets keep the masters' layout, scaled).
  function maskAt(v, W, H, k) {
    const m = v.bmp.mask;
    if (W === m.width) return pixels(m);
    const c = mkCanvas(W, H), g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(m, 0, 0, m.width * k / v.man.R, m.height * k / v.man.R); return g.getImageData(0, 0, W, H);
  }
  function pixels(bmp) { const c = mkCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, bmp.width, bmp.height); }
  // A side drawn from the masters as they are: the faction they are rendered in (its main colours and their campaign keys).
  const native = (v, pal) => { const n = v.man.native || 'allies'; return pal.key === n || pal.key.startsWith(n + 'c'); };
  const palKey = (v, pal) => (pal === BURNT ? '#burnt' : native(v, pal) ? '#native' : pal.key);
  const gunsOf = (v) => (v.man.guns ? v.man.guns.map((g) => g.layer) : ['barrel']);
  // The colour sheet for a side, while the masters are open: as they are (the Allies), the side's colours put in, or charred.
  function sheetFor(v, pal, k) {
    const lv = filter === 'sheet' && k < v.man.R && v.bmp['color_' + k], key = palKey(v, pal) + (lv ? '@' + k : '');
    let s = v.pals.get(key);
    if (s) return s;
    const src = lv || v.bmp.color;
    if (palKey(v, pal) === '#native') s = src;
    else {
      const W = src.width, H = src.height, out = mkCanvas(W, H), g = out.getContext('2d'), id = pixels(src), d = id.data;
      if (palKey(v, pal) === '#burnt') {
        for (let i = 0; i < d.length; i += 4) {   // soot: dark, with a little warmth left in the lights
          const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114, k = 0.32;
          d[i] = Math.min(255, l * k + 10); d[i + 1] = Math.min(255, l * k * 0.92 + 8); d[i + 2] = Math.min(255, l * k * 0.85 + 6);
        }
      } else {
        const m = maskAt(v, W, H, k).data, [lo, hi] = rampOf(v);
        for (let i = 0; i < d.length; i += 4) {
          const a = m[i] / 255;
          if (!a || !d[i + 3]) continue;
          const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114, c = palAt(pal, Math.max(0, Math.min(1, (l - lo) / Math.max(1, hi - lo))));
          d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
        }
      }
      g.putImageData(id, 0, 0); s = out;
    }
    v.pals.set(key, s);
    return s;
  }
  // The build-menu picture: art.js makeCameo's backdrop at 4 times its 64 x 48 (the sidebar shows it larger than that on most
  // screens), the vehicle from the packer's cameo (rendered at makeCameo's view), in the side's colours through its mask.
  function cameoPic(v, pal) {
    const K = 4, W = 64 * K, H = 48 * K, c = mkCanvas(W, H), g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#26313b'); grd.addColorStop(0.5, '#46525c'); grd.addColorStop(0.52, '#4c5530'); grd.addColorStop(1, '#262c16');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const src = v.bmp.cameo, pc = mkCanvas(src.width, src.height), pg = pc.getContext('2d'); pg.drawImage(src, 0, 0);
    if (!native(v, pal)) {
      const id = pg.getImageData(0, 0, pc.width, pc.height), d = id.data, m = pixels(v.bmp.cameo_mask).data, hist = new Uint32Array(256);
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (m[i] > 200 && d[i + 3] > 200) { hist[Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114)]++; n++; }
      const at = (f) => { let sum = 0; for (let j = 0; j < 256; j++) { sum += hist[j]; if (sum >= n * f) return j; } return 255; }, lo = at(0.04), hi = at(0.97);
      for (let i = 0; i < d.length; i += 4) {
        const a = m[i] / 255; if (!a || !d[i + 3]) continue;
        const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114, col = palAt(pal, Math.max(0, Math.min(1, (l - lo) / Math.max(1, hi - lo))));
        d[i] += (col[0] - d[i]) * a; d[i + 1] += (col[1] - d[i + 1]) * a; d[i + 2] += (col[2] - d[i + 2]) * a;
      }
      pg.putImageData(id, 0, 0);
    }
    const w = W * 0.92, h = src.height * w / src.width;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(pc, (W - w) / 2, (H - h) / 2 + 3 * K, w, h);
    return c.toDataURL();
  }
  function cameoOf(type, faction, variant) {
    const v = V[VAR[type] ? VAR[type][faction] : type];
    const nat = v && (v.man.native || 'allies');
    if (pref !== 'sprite' || !v || !v.cameos || faction !== nat) return null;
    return v.cameos.get(nat + (variant | 0)) || null;
  }
  // (the frame's pixels per game px: art.js FRAME_RS, 2 while WebGL draws an HD frame, else 1; the view is drawn at zoom 1
  // and the frame scaled to the screen, so more is never seen)
  // (8x masters later: the frame's own level up to 8, the masters' R as the most; levels the sheets lack are made from them)
  const level = () => { const p = typeof FRAME_LVL_RS !== 'undefined' && FRAME_LVL_RS ? FRAME_LVL_RS : typeof FRAME_RS !== 'undefined' ? FRAME_RS : 1; return p > 4 ? 8 : p > 2 ? 4 : p > 1 ? 2 : 1; };
  // A frame [x, y, w, h, ox, oy] of a sheet at k pixels a game px: a canvas with the game's sprite fields.
  function cut(sheet, f, k, smooth, M) {
    const w = Math.max(1, Math.round(f[2] * k / M)), h = Math.max(1, Math.round(f[3] * k / M)), c = mkCanvas(w, h), g = c.getContext('2d');
    g.imageSmoothingEnabled = smooth; if (smooth) g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, f[0], f[1], f[2], f[3], 0, 0, w, h);
    c._k = k; c._ox = f[4]; c._oy = f[5];
    return c;
  }
  const cache = new Map();
  // One set: every facing of every part for a side's colours at k pixels a game px (the masters must be open).
  function buildSet(v, pal, k) {
    const sk = palKey(v, pal) + pal.key + '@' + k + filter;
    if (v.sets.has(sk)) return;
    const M = v.man.R, sheet = sheetFor(v, pal, k), fr = v.man.frames, n = v.man.facings, burnt = pal === BURNT, put = (key, s) => {
      for (const c of [s.img, s.img._nrm, s.sh, s.gsh]) if (c) R.bytes += c.width * c.height * 4;
      cache.set(key, s); R.frames++;
    };
    for (let i = 0; i < n; i++) {
      const parts = fr.turret ? (burnt ? ['hull', 'turret+barrel'] : ['hull', 'turret', ...gunsOf(v)]) : ['hull'];   // (no turret or gun: the Ore Truck)
      if (fr.heap) parts.push('hull+heap');   // (the Ore Truck loaded: the hull with the ore overlay laid on, one picture)
      for (const part of parts) {
        let s;
        if (part === 'hull+heap') {   // the hull frame with the overlay on it (same centre: the unit's ground point), and their lighting maps
          const a = fr.hull[i], b = fr.heap[i], sk2 = sheet.width === v.man.size[0] ? 1 : k / M;
          const x0 = Math.min(a[4], b[4]), y0 = Math.min(a[5], b[5]), x1 = Math.max(a[4] + a[2] / M, b[4] + b[2] / M), y1 = Math.max(a[5] + a[3] / M, b[5] + b[3] / M);
          const c = mkCanvas(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)), g = c.getContext('2d');
          g.imageSmoothingEnabled = k < M && filter !== 'nearest'; if (g.imageSmoothingEnabled) g.imageSmoothingQuality = 'high';
          for (const f of [a, b]) g.drawImage(sheet, f[0] * sk2, f[1] * sk2, f[2] * sk2, f[3] * sk2, (f[4] - x0) * k, (f[5] - y0) * k, f[2] * k / M, f[3] * k / M);
          c._k = k; c._ox = x0; c._oy = y0;
          if (!burnt) {
            const n = mkCanvas(c.width, c.height), gn = n.getContext('2d'); gn.imageSmoothingEnabled = false;
            for (const f of [a, b]) gn.drawImage(v.bmp.normal, f[0], f[1], f[2], f[3], (f[4] - x0) * k, (f[5] - y0) * k, f[2] * k / M, f[3] * k / M);
            n._k = k; n._ox = x0; n._oy = y0; c._nrm = n;
          }
          s = { img: c, ox: x0, oy: y0 };
          const sf = v.man.shadows.hull && v.man.shadows.hull[i];
          if (sf && !burnt) { const sh = cut(v.bmp.shadow, sf, k, k < M, M); sh._shade = true; sh._a = 0.8; s.sh = sh; s.sox = sf[4]; s.soy = sf[5]; }
        } else if (part === 'turret+barrel') {   // a wreck's turret, its gun (or guns) on
          const a = fr.turret[i], bs = gunsOf(v).map((gk) => fr[gk][i]), all = [a, ...bs];
          const x0 = Math.min(...all.map((f) => f[4])), y0 = Math.min(...all.map((f) => f[5]));
          const x1 = Math.max(...all.map((f) => f[4] + f[2] / M)), y1 = Math.max(...all.map((f) => f[5] + f[3] / M));
          const c = mkCanvas(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)), g = c.getContext('2d');
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
          const ang = i * Math.PI * 2 / n, front = toView(Math.cos(ang), Math.sin(ang))[1] > 0;
          const sk2 = sheet.width === v.man.size[0] ? 1 : k / M;   // (a smaller sheet: its frames at k already)
          for (const f of front ? [a, ...bs] : [...bs, a]) g.drawImage(sheet, f[0] * sk2, f[1] * sk2, f[2] * sk2, f[3] * sk2, (f[4] - x0) * k, (f[5] - y0) * k, f[2] * k / M, f[3] * k / M);
          c._k = k; c._ox = x0; c._oy = y0;
          s = { img: c, ox: x0, oy: y0 };
        } else {
          const f = fr[part][i], img = sheet.width === v.man.size[0] ? cut(sheet, f, k, k < M && filter !== 'nearest', M) : cut(sheet, f.map((x, j) => (j < 4 ? x * k / M : x)), k, false, k);
          if (!burnt) img._nrm = cut(v.bmp.normal, f, k, false, M);   // (gl.js lighting map; the 2D way does not use it)
          s = { img, ox: f[4], oy: f[5] };
          const sf = v.man.shadows[part] && v.man.shadows[part][i];
          if (sf && !burnt) {
            const sh = cut(v.bmp.shadow, sf, k, k < M, M);
            sh._shade = true; sh._a = 0.8;   // (alpha in the picture is the shadow's darkness: art.js blit draws it at 0.8)
            if (part.startsWith('barrel')) { s.gsh = sh; s.gsox = sf[4]; s.gsoy = sf[5]; }   // (a gun's: drawn under the hull by art.js)
            else { s.sh = sh; s.sox = sf[4]; s.soy = sf[5]; }
          }
        }
        put(v.type + part + '#' + i + '|' + sk, s);   // ('#': 'barrel' facing 20 and 'barrel2' facing 0 were one key)
      }
    }
    v.sets.add(sk); R.sets++;
    if (sheet !== v.bmp.color && !Object.values(v.bmp).includes(sheet)) v.pals.delete(palKey(v, pal) + (sheet.width === v.man.size[0] ? '' : '@' + k));   // (a recoloured sheet is not kept)
  }
  // part: 'hull' | 'turret' | 'barrel' (| 'barrel2'...) | 'turret+barrel'; i: facing. null: not made yet (the caller draws the voxel one).
  // d: a unit's def (its type's one package) or a package name (keyOf).
  function frame(d, part, i, pal) {
    const t = typeof d === 'string' ? d : d.type;
    const v = V[t], k = Math.min(level(), v.man.R), sk = palKey(v, pal) + pal.key + '@' + k + filter, key = t + part + '#' + i + '|' + sk;
    const s = cache.get(key);
    if (s) return s;
    if (v.sets.has(sk)) return null;
    if (v.bmp && !v.decoding) { buildSet(v, pal, k); return cache.get(key) || null; }
    v.want.set(sk, { pal, k }); fetchSets(v);
    return null;
  }
  const idx = (v, a) => { const n = v.man.facings; return ((Math.round(a / (Math.PI * 2) * n) % n) + n) % n; };
  const tf = (u) => (u.tface !== undefined ? u.tface : u.face);
  return {
    R, active, activeFor, frame, TYPES,
    get pref() { return pref; },
    setPref(p) { pref = p === 'voxel' ? 'voxel' : 'sprite'; try { localStorage.setItem('rh-veh', pref); } catch (_) {} if (pref === 'sprite') loadAll(); },
    ready: (t) => !!V[t],
    prepare, PREP,
    prepReady: () => PREP.state !== 'busy',
    prepProgress: () => (PREP.state !== 'busy' ? 1 : PREP.want ? PREP.done / PREP.want : 0),
    // (the Ore Truck: its ore overlay on while it carries over 30% of its capacity, as models.js's voxel truck)
    hull: (u, pal) => { const t = keyOf(u), v = V[t]; return frame(t, v.man.frames.heap && (u.load || 0) > u.def.capacity * 0.3 ? 'hull+heap' : 'hull', idx(v, u.face), pal); },
    turret: (u, pal) => { const t = keyOf(u), v = V[t]; return v.man.frames.turret ? frame(t, pal === BURNT ? 'turret+barrel' : 'turret', idx(v, tf(u)), pal) : null; },
    barrel: (u, pal) => { const t = keyOf(u), v = V[t]; return pal === BURNT || !v.man.frames.barrel ? null : frame(t, 'barrel', idx(v, tf(u)), pal); },
    has: (u, part) => !!V[keyOf(u)].man.frames[part],
    pack: keyOf,
    // A vehicle with more than one gun layer: [{ s: its frame, side: world.js's src.barrel for it }], or null (one gun, or
    // a gun not made yet: then the caller draws the one gun as usual).
    guns: (u, pal) => {
      const t = keyOf(u), v = V[t]; if (pal === BURNT || !v.man.guns) return null;
      const out = [];
      for (const g of v.man.guns) { const s = frame(t, g.layer, idx(v, tf(u)), pal); if (!s) return null; out.push({ s, side: g.side }); }
      return out;
    },
    man: (t) => V[t] && V[t].man,
    cameo: cameoOf,
    // (perf.js, tests) what is held: decoded masters, frames, the fetched files
    memory: () => ({ masters: R.masters, frames: R.bytes, files: Object.values(V).reduce((a, v) => a + Object.values(v.blobs).reduce((x, b) => x + b.size, 0), 0), sets: R.sets }),
  };
})();

// The wrapped drawing functions: a listed vehicle whose frames are made is drawn from them; otherwise the voxel way.
if (typeof hullSprite === 'function') {
  const orig = hullSprite;
  hullSprite = function (u, pal) { return (RHVeh.activeFor(u) && RHVeh.hull(u, pal)) || orig(u, pal); };
}
if (typeof turretSprite === 'function') {
  const orig = turretSprite;
  turretSprite = function (u, pal) { return (RHVeh.activeFor(u) && RHVeh.turret(u, pal)) || orig(u, pal); };
}
{
  const orig = typeof barrelSprite === 'function' ? barrelSprite : null;
  // eslint-disable-next-line no-global-assign
  barrelSprite = function (u, pal) {
    if (RHVeh.activeFor(u)) { if (pal === BURNT) return null; const s = RHVeh.barrel(u, pal); if (s) return s; }   // (a wreck's gun is on its turret)
    return orig ? orig(u, pal) : null;
  };
}
{
  const orig = typeof turretOffset === 'function' ? turretOffset : null;
  // eslint-disable-next-line no-global-assign
  turretOffset = function (u, off) { return RHVeh.active(u.def) ? RHVeh.man(u.def.type).turret.off : orig ? orig(u, off) : off; };
}
if (typeof cameoURL === 'function') {
  const orig = cameoURL;
  // eslint-disable-next-line no-global-assign
  cameoURL = function (type, faction, variant) { return RHVeh.cameo(type, faction, variant) || orig(type, faction, variant); };
}
// art.js: the height the turret pictures are centred at (data.js size.tz), for drawing only. turretZ itself is not wrapped:
// world.js uses it for the muzzle (the shot's start), which stays exactly as before.
function vehTurretZ(u) { return RHVeh.active(u.def) ? RHVeh.man(u.def.type).turret.zc : null; }
// ui.js drawShot: a pre-rendered vehicle's shot leaves the gun's drawn end and eases onto its simulated path over its first 30
// game px (the simulation's muzzle, world.js, is data.js's: 3.5 game px back along the Medium Tank's longer gun and lower).
// Drawing only: the shot's own fields are not touched. [dx, dy, dh] in world px (ground point and height), or null.
const vehShotOff = new WeakMap();
function vehShotFix(p, gx, gy) {
  let f = vehShotOff.get(p);
  if (f === undefined) {
    const u = p.from;
    f = null;
    if (u && u.def && u.def.size && RHVeh.active(u.def) && p.kind !== 'fireball' && p.h0 !== undefined) {
      const m = RHVeh.man(u.def.type), s = u.def.size, simLen = s.tur ? s.tur + s.barrel : 8, d = m.muzzle.len - simLen, t = u.tface !== undefined ? u.tface : u.face;
      // A staggered twin (world.js: the shot leaves src.barrel x 2 game px to the side): from the drawn gun's own side.
      let sd = m.muzzle.side && u.def.weapon && u.def.weapon.stagger && u.barrel ? (m.muzzle.side - 2) * u.barrel : 0;
      // Twin guns fired together (the Mammoth; world.js: the pair 2 game px either side, the left 0.1 s later): from the gun on
      // the shell's own side (the sign of its offset across the gun line).
      if (m.muzzle.side && u.def.weapon && u.def.weapon.twin && !u.def.weapon.stagger && p.kind === 'shell') sd = (m.muzzle.side - 2) * (Math.sin(t) * (p.x - p.x0) - Math.cos(t) * (p.y - p.y0) < 0 ? -1 : 1);
      const pod = p.kind === 'rocket' && VEH_PODS[u.type];   // (a rocket: from a missile pod's launch face, the pods in turn)
      if (pod) {
        const dl = pod.len - simLen, ps = podSideOf(p) * pod.side;
        f = [Math.cos(u.face) * m.turret.off + Math.cos(t) * dl + Math.sin(t) * ps, Math.sin(u.face) * m.turret.off + Math.sin(t) * dl - Math.cos(t) * ps, (m.turret.zc + pod.lift - turretZ(u.def) - 1.5) * VK];
      } else f = [Math.cos(u.face) * m.turret.off + Math.cos(t) * d + Math.sin(t) * sd, Math.sin(u.face) * m.turret.off + Math.sin(t) * d - Math.cos(t) * sd, (m.turret.zc + m.muzzle.lift - turretZ(u.def) - 1.5) * VK];
    }
    if (f) { const u2 = p.from, t2 = u2.tface !== undefined ? u2.tface : u2.face, sl = u2.def.size.tur ? u2.def.size.tur + u2.def.size.barrel : 8; f.B = [Math.cos(t2) * sl, Math.sin(t2) * sl, (turretZ(u2.def) + 1.5) * VK]; f.K = typeof unitVisK === 'function' ? unitVisK(u2) : 1; }
    vehShotOff.set(p, f);
  }
  if (!f) return null;
  const w = Math.max(0, 1 - Math.hypot(gx - p.x0, gy - (p.y0 + p.h0)) / 30);
  // (V13: a vehicle drawn K times its size: its gun's drawn end is K times as far from its spot; B, the simulation's muzzle
  // from the unit's spot: the shell leaves K f + (K - 1) B from where the simulation launched it)
  const K = f.K || 1, dx = K * f[0] + (K - 1) * f.B[0], dy = K * f[1] + (K - 1) * f.B[1], dz = K * f[2] + (K - 1) * f.B[2];
  return w > 0 ? [dx * w, dy * w, dz * w] : null;
}
// art.js: a bullet's tracer (world.js: an effect from the simulation's muzzle, data.js's 8 game px out and turretZ + 1.5 up)
// drawn from a pre-rendered machine gun's drawn end instead. Drawing only: the shooter is found once, by its simulated muzzle
// (the tracer's start), among the pre-rendered units with a bullet weapon, and the answer kept on the effect ([ground x,
// ground y, height] in world px, or null: drawn as before, e.g. an online copy whose unit has moved on since the shot).
function vehTracerFrom(fx) {
  if (fx._vt !== undefined) return fx._vt;
  fx._vt = null;
  if (typeof muzzle !== 'function' || typeof G === 'undefined' || !G) return null;
  for (const u of G.entities) {
    if (u.kind !== 'unit' || !u.alive || !u.def || !u.def.weapon || u.def.weapon.proj !== 'bullet' || !RHVeh.active(u.def)) continue;
    const s = muzzle(u);
    if (Math.abs(s.x - fx.x) > 1.5 || Math.abs(s.y - fx.y) > 1.5 || Math.abs((s.h || 0) - (fx.h0 || 0)) > 0.5) continue;
    const m = RHVeh.man(u.def.type), t = u.tface !== undefined ? u.tface : u.face;
    const K = typeof unitVisK === 'function' ? unitVisK(u) : 1;   // (V13: the drawn gun K times as far out)
    fx._vt = [u.x + K * (Math.cos(u.face) * m.turret.off + Math.cos(t) * m.muzzle.len), u.y + K * (Math.sin(u.face) * m.turret.off + Math.sin(t) * m.muzzle.len),
      K * (m.turret.zc + m.muzzle.lift) * VK];
    break;
  }
  return fx._vt;
}
// art.js: the muzzle flash at the gun's real end: { len: game px out from the turret's pivot, lift: game px above the
// turret pictures' centre, side: (twin guns) game px from the turret's middle line to each gun }, or null (the usual from
// data.js).
function vehMuzzle(u) { return RHVeh.active(u.def) ? RHVeh.man(u.def.type).muzzle : null; }
// The Mammoth's missile pods, drawing only (the simulation's rockets, data.js weapon2, leave from world.js's muzzle as before):
// where they are on the pre-rendered turret, { len: game px forward of the turret's pivot to the pods' launch faces, side: to
// each pod's middle, lift: above the turret pictures' centre } (tools/blender/mammoth_hd.py: faces at x 13, y +-34, z 42.2
// design units; zc 4).
const VEH_PODS = { mammoth: { len: 3.25, side: 8.5, lift: 6.55 } };
// Which pod a rocket leaves from: the two take turns by the unit's shot count when the rocket is first drawn (kept per rocket;
// an online copy works it out again from its own count).
const vehPodSide = new WeakMap();
const podSideOf = (p) => { let s = vehPodSide.get(p); if (s === undefined) { s = ((p.from.shots | 0) % 2) ? 1 : -1; vehPodSide.set(p, s); } return s; };
// art.js: what a pre-rendered vehicle with pods last fired, from its own projectiles still near where they left (launched in
// the last 0.3 s: the recoil's time), on a host and on an online copy alike (both hold the projectiles): null for any other
// vehicle; else { rocket: the pod side of a fresh rocket or 0, only: a rocket and no fresh shell (no cannon kick or flash) }.
const vehFreshMemo = { t: -1, g: null, m: new Map() };
function vehPodShot(u) {
  if (!VEH_PODS[u.type] || !RHVeh.active(u.def)) return null;
  const M = vehFreshMemo;
  if (M.t !== G.t || M.g !== G) {
    M.t = G.t; M.g = G; M.m.clear();
    for (const p of G.projectiles) {
      const f = p.from; if (!f || !VEH_PODS[f.type] || p.x0 === undefined) continue;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > (p.speed || 400) * 0.3 + 3) continue;
      let r = M.m.get(f); if (!r) M.m.set(f, (r = { rocket: 0, shell: false }));
      if (p.kind === 'rocket') r.rocket = podSideOf(p); else r.shell = true;
    }
  }
  const r = M.m.get(u);
  return r ? { rocket: r.rocket, only: !!r.rocket && !r.shell, pod: VEH_PODS[u.type] } : { rocket: 0, only: false, pod: VEH_PODS[u.type] };
}
// art.js: a pre-rendered vehicle's gun layers when it has more than one (the Heavy Tank's twin): [{ s, side }], each
// recoiling on its own; null otherwise.
function vehGuns(u, pal) { return RHVeh.active(u.def) ? RHVeh.guns(u, pal) : null; }
