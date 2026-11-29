'use strict';
// Pre-rendered vehicles (looks only, both modes): the Red Horizon vehicle art standard (docs/vehicle-art-template.md).
// Vehicles modelled in Blender and rendered offline (tools/blender/: rh_vehicle.py, a vehicle's script, pack.py) into
// vehicles/<type>/: 32 facings each of hull, turret and gun, their ground shadows, a team-colour mask and a lighting map
// (gl.js normal map), at R pixels a game px (4). The voxel renderer stays: any vehicle not listed here, or while its sheets
// load, or with ?veh=voxel (localStorage rh-veh 'voxel'), or where pictures cannot be fetched (a page opened from a file,
// the server), is drawn as before.
//
// Drawn through the same globals the voxel vehicles use (wrapped here, after vxl.js): hullSprite, turretSprite,
// barrelSprite (art.js draws the gun apart, recoiling along itself, in front of or behind the turret by its facing),
// turretOffset and turretZ (where art.js puts the turret: the pictures are centred zc game px above the turret's pivot),
// and vehMuzzle (art.js's muzzle flash at the gun's real end). The simulation is not touched: world.js's muzzle and the
// game server are as before.
//
// Sizes: a frame is made from the master pictures at the frame's own pixels per game px (art.js FRAME_RS: 2 with HD
// graphics, else 1), made smooth from the 4x masters (not every other pixel), so nothing shimmers. Every frame's offset from its pivot is a whole game px (pack.py), so turning never jitters.
// Team colours: the masters are in the Allies' royal blue; any other side's colours are put in through the mask, keeping
// the shading (the blue's light and dark mapped onto the side's own ramp). Wrecks: charred from the same pictures.
/* global hullSprite, turretSprite, barrelSprite, turretOffset, turretZ, BURNT, mkCanvas, HEADLESS, GLR, rgbInt, toView */

const RHVeh = (() => {
  const TYPES = ['mtank'];
  const q = typeof location !== 'undefined' ? location.search : '';
  let pref = 'sprite';
  try { if (typeof localStorage !== 'undefined' && localStorage.getItem('rh-veh') === 'voxel') pref = 'voxel'; } catch (_) {}
  if (/[?&]veh=voxel\b/.test(q)) pref = 'voxel';
  if (/[?&]veh=sprite\b/.test(q)) pref = 'sprite';
  const ok = () => pref === 'sprite' && typeof location !== 'undefined' && /^(https?|app):$/.test(location.protocol)
    && typeof createImageBitmap === 'function' && typeof fetch === 'function' && !(typeof HEADLESS !== 'undefined' && HEADLESS);
  const V = {};            // type -> { man, sheets: { color, mask, normal, shadow } (canvases), pals: Map }
  const LEVELS = [1, 2, 4];
  const R = { loads: {}, frames: 0, bytes: 0 };   // (bytes: the frames' pictures made so far, RGBA, for the benchmark)

  async function load(type) {
    const t0 = performance.now();
    const man = await fetch('vehicles/' + type + '/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!man) return;
    const pic = async (name) => {
      const r = await fetch('vehicles/' + type + '/' + man.sheets[name] + '?h=' + man.hash);
      if (!r.ok) throw new Error(name);
      return createImageBitmap(await r.blob());   // (decoded once, kept off the script's heap)
    };
    const [color, mask, normal, shadow] = await Promise.all(['color', 'mask', 'normal', 'shadow'].map(pic));
    V[type] = { man, sheets: { color, mask, normal, shadow }, pals: new Map(), ramp: null };
    R.loads[type] = Math.round(performance.now() - t0);
  }
  if (ok()) for (const t of TYPES) load(t).catch((e) => console.warn('vehicle sheets', t, e));

  const active = (d) => !!(d && V[d.type]);
  // The blue's light-to-dark range in the masters (team-coloured pixels only), for putting other sides' colours in.
  function rampOf(v) {
    if (v.ramp) return v.ramp;
    const { color, mask } = v.sheets, c = pixels(color).data, m = pixels(mask).data, hist = new Uint32Array(256);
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
  function pixels(bmp) { const c = mkCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, bmp.width, bmp.height); }
  const native = (pal) => pal.key === 'allies' || /^alliesc/.test(pal.key);
  // The colour sheet for a side: the masters as they are (the Allies), the side's colours put in, or charred (a wreck).
  function sheetFor(v, pal) {
    const key = pal === BURNT ? '#burnt' : native(pal) ? '#native' : pal.key;
    let s = v.pals.get(key);
    if (s) return s;
    const src = v.sheets.color;
    if (key === '#native') s = src;
    else {
      const W = src.width, H = src.height, out = mkCanvas(W, H), g = out.getContext('2d'), id = pixels(src), d = id.data;
      if (key === '#burnt') {
        for (let i = 0; i < d.length; i += 4) {   // soot: dark, with a little warmth left in the lights
          const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114, k = 0.32;
          d[i] = Math.min(255, l * k + 10); d[i + 1] = Math.min(255, l * k * 0.92 + 8); d[i + 2] = Math.min(255, l * k * 0.85 + 6);
        }
      } else {
        const m = pixels(v.sheets.mask).data, [lo, hi] = rampOf(v);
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
  // (the frame's pixels per game px: art.js FRAME_RS, 2 while WebGL draws an HD frame, else 1; the view is drawn at zoom 1
  // and the frame scaled to the screen, so more is never seen)
  const level = () => { const p = typeof FRAME_RS !== 'undefined' ? FRAME_RS : 1; for (const k of LEVELS) if (k >= p) return k; return 4; };
  // A frame [x, y, w, h, ox, oy] of a sheet at k pixels a game px: a canvas with the game's sprite fields.
  function cut(sheet, f, k, smooth, M) {
    const w = Math.max(1, Math.round(f[2] * k / M)), h = Math.max(1, Math.round(f[3] * k / M)), c = mkCanvas(w, h), g = c.getContext('2d');
    g.imageSmoothingEnabled = smooth; if (smooth) g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, f[0], f[1], f[2], f[3], 0, 0, w, h);
    c._k = k; c._ox = f[4]; c._oy = f[5];
    return c;
  }
  const cache = new Map();
  // part: 'hull' | 'turret' | 'barrel' | 'turret+barrel' (a wreck's turret, its gun on); i: facing.
  function frame(d, part, i, pal) {
    const v = V[d.type], k = level(), key = d.type + part + i + (pal === BURNT ? '#b' : pal.key) + '@' + k;
    let s = cache.get(key);
    if (s) return s;
    const M = v.man.R, sheet = sheetFor(v, pal), fr = v.man.frames;
    if (part === 'turret+barrel') {
      const a = fr.turret[i], b = fr.barrel[i], x0 = Math.min(a[4], b[4]), y0 = Math.min(a[5], b[5]);
      const x1 = Math.max(a[4] + a[2] / M, b[4] + b[2] / M), y1 = Math.max(a[5] + a[3] / M, b[5] + b[3] / M);
      const c = mkCanvas(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)), g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const ang = i * Math.PI * 2 / v.man.facings, front = toView(Math.cos(ang), Math.sin(ang))[1] > 0;
      for (const f of front ? [a, b] : [b, a]) g.drawImage(sheet, f[0], f[1], f[2], f[3], (f[4] - x0) * k, (f[5] - y0) * k, f[2] * k / M, f[3] * k / M);
      c._k = k; c._ox = x0; c._oy = y0;
      s = { img: c, ox: x0, oy: y0 };
    } else {
      const f = fr[part][i], img = cut(sheet, f, k, k < M, M);
      if (typeof GLR !== 'undefined' && GLR.on && pal !== BURNT) img._nrm = cut(v.sheets.normal, f, k, false, M);   // (gl.js lighting map)
      s = { img, ox: f[4], oy: f[5] };
      const sf = v.man.shadows[part] && v.man.shadows[part][i];
      if (sf && pal !== BURNT) {
        const sh = cut(v.sheets.shadow, sf, k, k < M, M);
        sh._shade = true; sh._a = 0.8;   // (alpha in the picture is the shadow's darkness: art.js blit draws it at 0.8)
        if (part === 'barrel') { s.gsh = sh; s.gsox = sf[4]; s.gsoy = sf[5]; }   // (the gun's: drawn under the hull by art.js)
        else { s.sh = sh; s.sox = sf[4]; s.soy = sf[5]; }
      }
    }
    for (const c of [s.img, s.img._nrm, s.sh, s.gsh]) if (c) R.bytes += c.width * c.height * 4;
    cache.set(key, s); R.frames++;
    if (cache.size > 3000) cache.delete(cache.keys().next().value);
    return s;
  }
  const idx = (v, a) => { const n = v.man.facings; return ((Math.round(a / (Math.PI * 2) * n) % n) + n) % n; };
  return {
    R, active, frame, get pref() { return pref; }, TYPES,
    ready: (t) => !!V[t],
    hull: (u, pal) => frame(u.def, 'hull', idx(V[u.def.type], u.face), pal),
    turret: (u, pal) => frame(u.def, pal === BURNT ? 'turret+barrel' : 'turret', idx(V[u.def.type], u.tface !== undefined ? u.tface : u.face), pal),
    barrel: (u, pal) => (pal === BURNT ? null : frame(u.def, 'barrel', idx(V[u.def.type], u.tface !== undefined ? u.tface : u.face), pal)),
    man: (t) => V[t] && V[t].man,
  };
})();

if (typeof hullSprite === 'function') {
  const orig = hullSprite;
  hullSprite = function (u, pal) { return RHVeh.active(u.def) ? RHVeh.hull(u, pal) : orig(u, pal); };
}
if (typeof turretSprite === 'function') {
  const orig = turretSprite;
  turretSprite = function (u, pal) { return RHVeh.active(u.def) ? RHVeh.turret(u, pal) : orig(u, pal); };
}
{
  const orig = typeof barrelSprite === 'function' ? barrelSprite : null;
  // eslint-disable-next-line no-global-assign
  barrelSprite = function (u, pal) { return RHVeh.active(u.def) ? RHVeh.barrel(u, pal) : orig ? orig(u, pal) : null; };
}
{
  const orig = typeof turretOffset === 'function' ? turretOffset : null;
  // eslint-disable-next-line no-global-assign
  turretOffset = function (u, off) { return RHVeh.active(u.def) ? RHVeh.man(u.def.type).turret.off : orig ? orig(u, off) : off; };
}
if (typeof turretZ === 'function') {
  const orig = turretZ;
  turretZ = function (d) { return RHVeh.active(d) ? RHVeh.man(d.type).turret.zc : orig(d); };   // (the height the pictures are centred at: data.js size.tz)
}
// art.js: the muzzle flash at the gun's real end: { len: game px out from the turret's pivot, lift: game px above the
// turret pictures' centre }, or null (the usual from data.js).
function vehMuzzle(u) { return RHVeh.active(u.def) ? RHVeh.man(u.def.type).muzzle : null; }
