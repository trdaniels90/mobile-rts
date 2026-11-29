'use strict';
// Red Alert 2 style vehicles and imported voxel models (looks only, both modes).
//
// VOX_STYLE 'ra2' (Settings > Graphics, "Vehicles", kept in localStorage rh-vox; ?vox=ra2 / ?vox=classic in the address
// wins): every vehicle (cls 'veh') is drawn by renderVoxRA2 instead of voxel.js renderVox. RA2's voxel look, made here
// (nothing copied): one high light, normals snapped to a small fixed set (RA2_NORMALS directions) so the facets read as
// broad flat planes, light in RA2_BANDS steps and colours on a 6-bit-per-channel palette, hard pixel edges (no
// supersampling) and no dark rim (voxel.js downsample darkens the silhouette: the "outline"). The hull's cast shadow on
// the ground also takes in the turret, set on it at its pivot. Tank guns are cut from their turrets (splitTurret) and
// drawn on their own (barrelSprite), so the hull, turret and barrel turn and move apart: the barrel recoils along itself
// while the turret barely moves, and an imported model's barrel can be pitched.
//
// Imported models (VOX_IMPORTS, src/voxmodels.js, written by tools/import-voxels.js from voxels/<name>/model.json: VXL with
// HVA, or MagicaVoxel .vox): a unit type's hull, turret and barrel drawn from them instead of models.js, in either style.
// The palette's remap range (RA2's 16-31 by default) takes the side's colours, so faction and team colours work as for
// every other model.
//
// Nothing in models.js or voxel.js is changed (tools/bake-sprites.js --check hashes them): the functions they share as
// globals (renderVox, facingSprite, hullSprite, turretSprite, turretZ) are wrapped here. RA2 pictures are kept under keys
// starting '%', so the baked classic sheets are untouched; they are rendered while playing (sprite budget, art.js warm-up).
/* global VIEW, VIEW_VK, SHADOW_DX, SHADOW_DY, M_GLOW, M_GLASS, M_METAL, M_ROUGH, M_MATTE, VModel, surfaceOf, hash3, mkCanvas,
   model, modelCache, FACINGS, BURNT, GLR, VOX_IMPORTS, renderVox, facingSprite, hullSprite, turretSprite, turretZ, tankTurret,
   mgModel, apcTurret, btrTurret, shipTurret, rgbInt */

let VOX_STYLE = (() => {
  const q = typeof location !== 'undefined' ? (location.search.match(/[?&]vox=(ra2|classic)\b/) || [])[1] : null;
  if (q) return q;
  try { return localStorage.getItem('rh-vox') === 'ra2' ? 'ra2' : 'classic'; } catch (_) { return 'classic'; }
})();
function setVoxStyle(s) { VOX_STYLE = s === 'ra2' ? 'ra2' : 'classic'; try { localStorage.setItem('rh-vox', VOX_STYLE); } catch (_) {} }

const RA2_NORMALS = 244, RA2_BANDS = 14;
const RA2_LIGHT = (() => { const v = [-0.5, 0.38, 0.78], l = Math.hypot(...v); return v.map((x) => x / l); })();   // (view space: x right, y toward the camera, z up)
const RA2_HALF = (() => { const e = VIEW.elev, v = [RA2_LIGHT[0], RA2_LIGHT[1] + Math.cos(e), RA2_LIGHT[2] + Math.sin(e)], l = Math.hypot(...v); return v.map((x) => x / l); })();
const RA2_AMB = 0.5, RA2_DIF = 0.6;
// The fixed set of directions a voxel's normal is snapped to: spread evenly over the sphere (a Fibonacci spiral).
const RA2_NSET = (() => {
  const a = new Float32Array(RA2_NORMALS * 3), g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < RA2_NORMALS; i++) {
    const z = 1 - (2 * i + 1) / RA2_NORMALS, r = Math.sqrt(1 - z * z), t = g * i;
    a[i * 3] = Math.cos(t) * r; a[i * 3 + 1] = Math.sin(t) * r; a[i * 3 + 2] = z;
  }
  return a;
})();

let RA2_PASS = false, RA2_SHX = null;
const vehRA2 = (d) => VOX_STYLE === 'ra2' && !!d && d.cls === 'veh';
const voxImport = (d) => (d && typeof VOX_IMPORTS !== 'undefined' && VOX_IMPORTS[d.type]) || null;

// A model's surface with its normals snapped to RA2_NSET and its ambient occlusion halved (RA2 voxels are lit by their
// normal alone): a stand-in with the fields renderVoxRA2 and gl.js nrmPic read (x0, y0, w, h, d, py, surf).
const ra2Q = new WeakMap();
function ra2Model(m) {
  let q = ra2Q.get(m);
  if (q) return q;
  const s = m.surf || (m.surf = surfaceOf(m)), n = s.n, nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), ao = new Float32Array(n);
  const look = m._look || null, sharp = look && look.sharp;
  // sharp (an import's look): each voxel's normal from its 26 neighbours only, not softened over two voxels, so a bevel's
  // voxels face out at 45 degrees and catch the light as a bright edge instead of blending into the faces beside them.
  const full = (x, y, z) => z < 0 || m.get(x, y, z) >= 0;
  for (let i = 0; i < n; i++) {
    let vx = s.nx[i], vy = s.ny[i], vz = s.nz[i];
    if (sharp) {
      let ax = 0, ay = 0, az = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy || dz) && !full(s.xs[i] + dx, s.ys[i] + dy, s.zs[i] + dz)) { const l = Math.hypot(dx, dy, dz); ax += dx / l; ay += dy / l; az += dz / l; }
      }
      const l = Math.hypot(ax, ay, az);
      if (l > 0.01) { vx = ax / l; vy = ay / l; vz = az / l; }
    }
    let best = -2, b = 0;
    for (let j = 0; j < RA2_NORMALS; j++) { const d = vx * RA2_NSET[j * 3] + vy * RA2_NSET[j * 3 + 1] + vz * RA2_NSET[j * 3 + 2]; if (d > best) { best = d; b = j; } }
    nx[i] = RA2_NSET[b * 3]; ny[i] = RA2_NSET[b * 3 + 1]; nz[i] = RA2_NSET[b * 3 + 2];
    ao[i] = 1 - (1 - s.ao[i]) * 0.5;
  }
  q = { x0: m.x0, y0: m.y0, w: m.w, h: m.h, d: m.d, py: m.py || 0, look, surf: { n, xs: s.xs, ys: s.ys, zs: s.zs, nx, ny, nz, col: s.col, mat: s.mat, ao } };
  ra2Q.set(m, q);
  return q;
}

// renderVox's projection and painter's order, with RA2's light, one sample per pixel (hard edges) and no darkened rim.
// The picture's size and offsets are those renderVox gives, so gl.js works out the same normal map for it.
// opts.shx: { q, dx, dz } another model (the turret) whose voxels also cast the shadow, moved dx forward and dz up.
const q6 = (v) => { v = v < 0 ? 0 : v > 255 ? 255 : v | 0; return (v & 0xfc) | (v >> 6); };
function renderVoxRA2(m, angle, opts) {
  opts = opts || {};
  const s = m.surf, scale = opts.scale || 1, F = VIEW.F, VKk = VIEW_VK;
  angle += VIEW.rot;
  const ca = Math.cos(angle), sa = Math.sin(angle), ext = 0.5 * (Math.abs(ca) + Math.abs(sa)), n = s.n;
  const px = new Float32Array(n), py = new Float32Array(n);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const cx = s.xs[i] + 0.5, cy = s.ys[i] + 0.5 + (m.py || 0), xr = cx * ca - cy * sa, yr = (cx * sa + cy * ca) * F, z = s.zs[i];
    px[i] = xr; py[i] = yr;
    minX = Math.min(minX, xr - ext); maxX = Math.max(maxX, xr + ext);
    minY = Math.min(minY, yr - ext * F - (z + 1) * VKk); maxY = Math.max(maxY, yr + ext * F - z * VKk);
  }
  minX = Math.floor(minX); minY = Math.floor(minY);
  const W = Math.max(1, Math.ceil((maxX - minX) * scale) + 1), H = Math.max(1, Math.ceil((maxY - minY) * scale) + 1);
  const buf = new Uint32Array(W * H), order = new Uint32Array(n), key = new Float64Array(n);
  for (let i = 0; i < n; i++) { order[i] = i; key[i] = py[i] / F * VKk + s.zs[i] * F; }
  order.sort((a, b) => key[a] - key[b]);
  const LK = m.look || {}, tint = opts.tint;
  let L = RA2_LIGHT, Hh = RA2_HALF;
  if (LK.light) {   // (an import's own light direction, view space; its half vector with the camera for the highlights)
    const l = Math.hypot(...LK.light), e = VIEW.elev; L = LK.light.map((v) => v / l);
    const hv = [L[0], L[1] + Math.cos(e), L[2] + Math.sin(e)], hl = Math.hypot(...hv); Hh = hv.map((v) => v / hl);
  }
  // (an import's look, model.json: ambient, diffuse, metal highlight strength and tightness, shadow length)
  const AMB = LK.amb !== undefined ? LK.amb : RA2_AMB, DIF = LK.dif !== undefined ? LK.dif : RA2_DIF, SPK = LK.spec !== undefined ? LK.spec : 0.3, SPP = LK.shine || 28, SHK = LK.shadow || 1;
  // A pixel is a voxel's when its middle falls inside the voxel's footprint: exact edges, no fattening.
  const lo = (v) => Math.max(0, Math.ceil(v * scale - 0.5)), hi = (v, M) => Math.min(M, Math.floor(v * scale - 0.5) + 1);
  for (let k = 0; k < n; k++) {
    const i = order[k], z = s.zs[i], mt = s.mat[i];
    const nxr = s.nx[i] * ca - s.ny[i] * sa, nyr = s.nx[i] * sa + s.ny[i] * ca, nzr = s.nz[i];
    let lum, spec = 0;
    if (mt === M_GLOW) lum = 1.15;
    else {
      const dif = Math.max(0, nxr * L[0] + nyr * L[1] + nzr * L[2]), nh = Math.max(0, nxr * Hh[0] + nyr * Hh[1] + nzr * Hh[2]);
      lum = (AMB + DIF * dif) * s.ao[i];
      if (mt === M_METAL) spec = Math.pow(nh, SPP) * SPK;   // (tight: it catches bevels and edges turned to the light, not every flat top)
      else if (mt === M_GLASS) { spec = Math.pow(nh, 20) * 0.8; lum *= 0.85; }
      else if (mt === M_MATTE) spec = Math.pow(nh, 6) * 0.05;
      else if (mt === M_ROUGH) lum *= 0.9 + hash3(s.xs[i], s.ys[i], z) * 0.2;
      lum = Math.round(lum * RA2_BANDS) / RA2_BANDS; spec = Math.round(spec * RA2_BANDS) / RA2_BANDS;
    }
    const c = s.col[i];
    let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    if (tint) { r *= tint[0]; g *= tint[1]; b *= tint[2]; }
    const pix = (255 << 24) | (q6(b * lum + spec * 255) << 16) | (q6(g * lum + spec * 255) << 8) | q6(r * lum + spec * 255);
    const x0 = lo(px[i] - ext - minX), x1 = hi(px[i] + ext - minX, W);
    const y0 = lo(py[i] - ext * F - (z + 1) * VKk - minY), y1 = hi(py[i] + ext * F - z * VKk - minY, H);
    for (let yy = y0; yy < y1; yy++) { const row = yy * W; for (let xx = x0; xx < x1; xx++) buf[row + xx] = pix; }
  }
  const img = mkCanvas(W, H), g2 = img.getContext('2d'), id = g2.createImageData(W, H);
  new Uint32Array(id.data.buffer).set(buf);
  g2.putImageData(id, 0, 0);
  const fit = opts.fit ? scale : 1;
  const out = { img, ox: minX * fit, oy: minY * fit };
  img._ox = out.ox; img._oy = out.oy;
  if (opts.shadow !== false) {
    // The cast shadow: every voxel dropped along the sun onto the ground (the scene's sun, voxel.js LIGHT, so it falls
    // the same way as the structures' and trees'), hard edged.
    const pts = [];
    const drop = (S, dx, dz, mpy) => {
      for (let i = 0; i < S.n; i++) {
        const cx = S.xs[i] + 0.5 + dx, cy = S.ys[i] + 0.5 + mpy, z = S.zs[i] + dz + 0.5;
        pts.push((cx * ca - cy * sa) + z * SHADOW_DX * SHK, (cx * sa + cy * ca) * F + z * SHADOW_DY * F * SHK);
      }
    };
    drop(s, 0, 0, m.py || 0);
    if (opts.shx) drop(opts.shx.q.surf, opts.shx.dx, opts.shx.dz, opts.shx.q.py || 0);
    let sx0 = Infinity, sy0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) { sx0 = Math.min(sx0, pts[i] - ext); sx1 = Math.max(sx1, pts[i] + ext); sy0 = Math.min(sy0, pts[i + 1] - ext); sy1 = Math.max(sy1, pts[i + 1] + ext); }
    sx0 = Math.floor(sx0); sy0 = Math.floor(sy0);
    const SW = Math.max(1, Math.ceil((sx1 - sx0) * scale) + 1), SH = Math.max(1, Math.ceil((sy1 - sy0) * scale) + 1);
    const sc = mkCanvas(SW, SH), sg = sc.getContext('2d'), sd = sg.createImageData(SW, SH), D = sd.data;
    for (let i = 0; i < pts.length; i += 2) {
      const x0 = lo(pts[i] - ext - 0.2 - sx0), x1 = hi(pts[i] + ext + 0.2 - sx0, SW), y0 = lo(pts[i + 1] - ext - 0.2 - sy0), y1 = hi(pts[i + 1] + ext + 0.2 - sy0, SH);
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) D[(yy * SW + xx) * 4 + 3] = 255;
    }
    sg.putImageData(sd, 0, 0);
    out.sh = sc; out.sox = sx0 * fit; out.soy = sy0 * fit; sc._ox = out.sox; sc._oy = out.soy;
    sc._crisp = true;   // (art.js HD: kept hard edged, not blurred)
  }
  return out;
}

// ---- A turret's gun cut from it ----------------------------------------------------------------------------------
// The gun is the thin part at the front: from the front back, while each slice across the model (y, z) holds at most
// 30% of the fullest slice. body: the turret without it; barrel: the gun alone, in the same frame (so both are drawn at
// the turret's spot); pivot: where the gun leaves the turret (x) and its middle height (z), for pitching it.
function cloneModel(m) {
  const c = Object.create(Object.getPrototypeOf(m));
  Object.assign(c, m);
  c.col = m.col.slice(); c.mat = m.mat.slice(); c.surf = null;
  return c;
}
function splitTurret(m) {
  const { w, h, d } = m, A = new Int32Array(w);
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m.col[(z * h + y) * w + x] >= 0) A[x]++;
  let max = 0; for (let x = 0; x < w; x++) max = Math.max(max, A[x]);
  let xb = w; while (xb > 0 && A[xb - 1] <= max * 0.3) xb--;
  let len = 0; for (let x = xb; x < w; x++) if (A[x]) len++;
  const vd = m.vd || 1;   // (tools/hd-vox.js: a fine model has vd small voxels to a design voxel)
  if (!max || len < 3 * vd || xb + m.x0 <= 0) return null;
  const body = cloneModel(m), barrel = cloneModel(m);
  let zs = 0, zn = 0;
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (z * h + y) * w + x;
    if (x >= xb) { body.col[i] = -1; if (m.col[i] >= 0) { zs += z; zn++; } } else barrel.col[i] = -1;
  }
  return { body, barrel, pivot: [xb + m.x0, zn ? zs / zn + 0.5 : d / 2] };
}
const splitCache = new Map();
// The cut of a unit type's turret (tank guns only: not the Tesla coil's, the SAM's launcher or a gun shorter than 6).
function turretSplit(d, pal) {
  const s = d.size;
  if (d.draw !== 'tank' || !s || !(s.barrel >= 6) || s.tesla || s.sam) return null;
  const k = 't' + d.type + pal.key;
  if (!splitCache.has(k)) splitCache.set(k, splitTurret(model(k, () => tankTurret(pal, s))));
  return splitCache.get(k);
}
// A gun raised by a (radians) about its pivot (x forward, z up), sampled backwards so it has no holes.
function pitchModel(src, a, pv) {
  const c = Math.cos(a), sn = Math.sin(a), [px, pz] = pv;
  let x0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const X of [src.x0, src.x0 + src.w]) for (const Z of [0, src.d]) {
    const x = px + (X - px) * c - (Z - pz) * sn, z = pz + (X - px) * sn + (Z - pz) * c;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
  }
  if (src.vd) return src;   // (a fine model: not pitched in the bake)
  const m = new VModel(Math.floor(x0), src.y0, Math.ceil(x1), src.y0 + src.h, Math.ceil(z1) + 1);
  m.py = src.py;
  for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const X = m.x0 + x + 0.5 - px, Z = z + 0.5 - pz;
    const sx = Math.floor(px + X * c + Z * sn), sz = Math.floor(pz - X * sn + Z * c), si = src.idx(sx, src.y0 + y, sz);
    if (si < 0 || src.col[si] < 0) continue;
    const di = (z * m.h + y) * m.w + x;
    m.col[di] = src.col[si]; m.mat[di] = src.mat[si];
  }
  return m;
}

// ---- Imported models (VOX_IMPORTS) -------------------------------------------------------------------------------
const b64 = (s) => (typeof atob === 'function' ? Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)) : new Uint8Array(Buffer.from(s, 'base64')));
// The side's colours along the remap range: brightest first, as RA2 orders its remap colours.
function remapColour(pal, t) {
  const st = [[0, pal.light], [0.35, pal.main], [0.7, pal.dark], [1, pal.deep || pal.dark]];
  let j = 0; while (j < st.length - 2 && t > st[j + 1][0]) j++;
  const [ta, ca] = st[j], [tb, cb] = st[j + 1], f = Math.max(0, Math.min(1, (t - ta) / (tb - ta))), A = rgbInt(ca), B = rgbInt(cb);
  const ch = (sh) => Math.round(((A >> sh) & 255) * (1 - f) + ((B >> sh) & 255) * f);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
// remapBy 'colour' (model.json): a team-coloured voxel takes the step of the side's ramp as bright as the colour it was
// painted in, so the artist's own light and dark panels stay light and dark (instead of RA2's rule: by its index alone).
const lumOf = (c) => ((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114;
const rampCache = new Map();
function remapByLum(pal, c) {
  let r = rampCache.get(pal);
  if (!r) { r = []; for (let i = 0; i <= 32; i++) { const q = remapColour(pal, i / 32); r.push([lumOf(q), q]); } rampCache.set(pal, r); }
  const L = lumOf(c); let best = r[0];
  for (const e of r) if (Math.abs(e[0] - L) < Math.abs(best[0] - L)) best = e;
  return best[1];
}
// How much an import is scaled: to the unit's length (fit), or its own scale. The model keeps every voxel of its files
// and is rendered at this scale (renderVox opts.scale, fit: offsets in world pixels), as the soldiers are (INF_SCALE):
// fine detail survives being drawn smaller instead of being merged away voxel by voxel.
const importK = (imp, d) => (imp.fit && d && d.size && d.size.len && imp.len ? d.size.len / imp.len : imp.scale || 1);
// part2: another part put in the same model (a wreck's turret with its gun).
function importModel(imp, part, pal, d, part2) {
  const secs = part2 ? [imp[part], imp[part2]] : [imp[part]], k = 1;
  const [r0, r1] = imp.remap || [-1, -1], glow = new Set(imp.glow || []);
  const native = !!(imp.native && imp.native.includes(pal.key));   // (model.json "native": side colours that keep the painted ones: the Allies' royal blue)
  const kf = (a) => Math.floor(a * k + 1e-6), kc = (a) => Math.max(kf(a) + 1, Math.floor((a + 1) * k + 1e-6));
  const X0 = Math.min(...secs.map((c) => c.x0)), Y0 = Math.min(...secs.map((c) => c.y0));
  const X1 = Math.max(...secs.map((c) => c.x0 + c.w - 1)), Y1 = Math.max(...secs.map((c) => c.y0 + c.h - 1)), D = Math.max(...secs.map((c) => c.d - 1));
  const m = new VModel(kf(X0), kf(Y0), kc(X1), kc(Y1), kc(D));
  for (const sec of secs) for (let i = 0, v = b64(sec.v); i + 3 < v.length; i += 4) {
    const x = sec.x0 + v[i], y = sec.y0 + v[i + 1], z = v[i + 2], ci = v[i + 3];
    const team = ci >= r0 && ci <= r1 && !native, col = !team ? imp.pal[ci] | 0 : imp.remapBy === 'colour' ? remapByLum(pal, imp.pal[ci] | 0) : remapColour(pal, r1 > r0 ? (ci - r0) / (r1 - r0) : 0.4);
    m.box(kf(x), kf(y), kf(z), kc(x), kc(y), kc(z), col, glow.has(ci) ? M_GLOW : imp.matte ? M_MATTE : M_METAL);
  }
  fillSealed(m);
  if (imp.look) m._look = imp.look;   // (renderVoxRA2 / ra2Model: this model's own light, normals and shadow)
  return m;
}
// The import stores a model's shell (tools/import-voxels.js): every empty voxel that cannot be reached from outside the
// model's box is filled again (its colour is never seen), so the surface's normals are those of the solid model.
function fillSealed(m) {
  const { w, h, d } = m, n = w * h * d, out = new Uint8Array(n), q = new Int32Array(n);
  let qh = 0, qt = 0;
  const push = (i) => { if (!out[i] && m.col[i] < 0) { out[i] = 1; q[qt++] = i; } };
  for (let z = 0; z < d; z++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!x || !y || x === w - 1 || y === h - 1 || z === d - 1) push((z * h + y) * w + x);
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = ((i / w) | 0) % h, z = (i / (w * h)) | 0;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w); if (z > 0) push(i - w * h); if (z < d - 1) push(i + w * h);
  }
  for (let i = 0; i < n; i++) if (!out[i] && m.col[i] < 0) { m.col[i] = 0x404040; m.mat[i] = M_MATTE; }
}
const importBarrelPivot = new Map();
function importPivot(imp, pal, d, m) {
  const k = d.type + pal.key;
  if (!importBarrelPivot.has(k)) {
    let x0 = Infinity, zs = 0, zn = 0;
    for (let z = 0; z < m.d; z++) for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.col[(z * m.h + y) * m.w + x] >= 0) { x0 = Math.min(x0, x + m.x0); zs += z; zn++; }
    importBarrelPivot.set(k, [x0, zn ? zs / zn + 0.5 : 0]);
  }
  return importBarrelPivot.get(k);
}

// The render options of an import's pictures (shadow false: turrets and guns, whose shadow is in the hull's).
// detail (model.json): the pictures hold more pixels per game pixel (art.js _k, drawn at their game size) so a fine model is
// not shrunk below what the screen shows: `detail` with HD graphics on (a frame of about 4 pixels per game pixel at the
// usual zoom), half that without. Rendered in play (not baked; bake-sprites.js skips _det pictures).
const importDetail = (imp) => (imp.detail ? Math.max(1, typeof HD !== 'undefined' && HD.on ? imp.detail : imp.detail / 2) : 0);
function importOpts(imp, d, shadow) {
  const k = importK(imp, d), D = importDetail(imp), o = D ? { det: D, detScale: k * D } : k === 1 ? {} : { scale: k, fit: true };
  if (shadow === false) o.shadow = false;
  return o;
}

// ---- The wrapped drawing functions -------------------------------------------------------------------------------
// The model a unit's turret is drawn from, its forward offset on the hull and its height (as art.js places it): for the
// hull's shadow. null: no turret.
function turretShadowOf(u, pal) {
  const d = u.def, imp = voxImport(d);
  if (pal === BURNT) return null;
  let m = null;
  if (imp) { if (imp.turret) m = model('x' + d.type + pal.key, () => importModel(imp, 'turret', pal, d)); }
  else if (d.draw === 'tank') m = model('t' + d.type + pal.key, () => tankTurret(pal, d.size));
  else if (d.draw === 'jeep') m = model('m' + pal.key, () => mgModel(pal));
  else if (d.draw === 'apc') m = model('q' + d.type + pal.key + 0, () => (d.type === 'btr' ? btrTurret(pal, 0) : apcTurret(pal, 0)));
  else if (d.draw === 'ship' && d.size.tur) m = model('n' + d.type + pal.key, () => shipTurret(pal, d.type));
  if (!m) return null;
  if (imp) return { q: ra2Model(m), dx: imp.turretX || 0, dz: imp.turretZ || 0 };   // (in the import's own voxels, as its hull is)
  return { q: ra2Model(m), dx: turretOffset(u, d.draw === 'jeep' ? -3 : d.draw === 'apc' ? 0 : d.draw === 'ship' ? d.size.fwd || 0 : -1), dz: turretZ(d) || 0 };
}
// art.js: how far forward of the unit's middle its turret turns (off: the usual one for its kind).
function turretOffset(u, off) { const imp = voxImport(u.def); return imp && imp.turret ? (imp.turretX || 0) * importK(imp, u.def) : off; }

if (typeof renderVox === 'function') {
  const orig = renderVox;
  renderVox = function (m, angle, opts) {
    if (opts && opts.det && !opts.flat && !opts.normal) {   // (an import with detail: its own pixels per game pixel, whatever HD asked for)
      const D = opts.det, o = Object.assign({}, opts, { scale: opts.detScale, fit: true, crisp: false });
      const shx = RA2_PASS && RA2_SHX && RA2_SHX();
      if (shx) o.shx = shx;
      const out = RA2_PASS ? renderVoxRA2(ra2Model(m), angle, o) : orig(m, angle, o);
      if (RA2_PASS && typeof GLR !== 'undefined' && GLR.on) { out.img._vox = { m: ra2Model(m), angle, opts: o }; if (out.sh) out.sh._shade = true; }
      out.ox /= D; out.oy /= D; out.img._ox = out.ox; out.img._oy = out.oy; out.img._k = D; out.img._det = true;
      if (out.sh) { out.sox /= D; out.soy /= D; out.sh._ox = out.sox; out.sh._oy = out.soy; out.sh._k = D; }
      return out;
    }
    if (!RA2_PASS || (opts && (opts.flat || opts.normal))) return orig(m, angle, opts);
    const shx = RA2_SHX && RA2_SHX(), q = ra2Model(m), o = shx ? Object.assign({}, opts, { shx }) : opts, out = renderVoxRA2(q, angle, o);
    if (typeof GLR !== 'undefined' && GLR.on) { out.img._vox = { m: q, angle, opts }; if (out.sh) out.sh._shade = true; }   // (gl.js: its normal map, from the snapped normals)
    return out;
  };
}
if (typeof facingSprite === 'function') {
  const orig = facingSprite;
  facingSprite = function (mkey, build, angle, n, opts) {
    if (!RA2_PASS) return orig(mkey, build, angle, n, opts);
    const k = '%' + mkey;
    if (!modelCache.has(k)) modelCache.set(k, model(mkey, build));   // (the classic picture's model, shared)
    return orig(k, build, angle, n, opts);
  };
}
// Runs fn with the RA2 pass set for this unit's kind (and the hull's shadow taking in what shx() gives, worked out only
// if a picture is rendered).
function voxPass(d, shx, fn) {
  const was = RA2_PASS, wsh = RA2_SHX;
  RA2_PASS = vehRA2(d); RA2_SHX = RA2_PASS ? shx : null;
  try { return fn(); } finally { RA2_PASS = was; RA2_SHX = wsh; }
}
if (typeof hullSprite === 'function') {
  const orig = hullSprite;
  hullSprite = function (u, pal) {
    const d = u.def, imp = voxImport(d);
    if (!imp && !vehRA2(d)) return orig(u, pal);
    return voxPass(d, () => turretShadowOf(u, pal), () => (imp ? facingSprite('X' + d.type + pal.key, () => importModel(imp, 'hull', pal, d), u.face, FACINGS, importOpts(imp, d)) : orig(u, pal)));
  };
}
if (typeof turretSprite === 'function') {
  const orig = turretSprite;
  turretSprite = function (u, pal) {
    const d = u.def, imp = voxImport(d);
    if (!imp && !vehRA2(d)) return orig(u, pal);
    return voxPass(d, null, () => {
      if (imp) {
        if (!imp.turret || u.tface === undefined) return null;
        if (pal === BURNT && imp.barrel) return facingSprite('x' + d.type + pal.key + '+b', () => importModel(imp, 'turret', pal, d, 'barrel'), u.tface, FACINGS, importOpts(imp, d, false));   // (a wreck: its gun on)
        return facingSprite('x' + d.type + pal.key, () => importModel(imp, 'turret', pal, d), u.tface, FACINGS, importOpts(imp, d, false));
      }
      const sp = pal !== BURNT && turretSplit(d, pal);   // (wrecks and blown-off turrets keep their guns on)
      return sp ? facingSprite('t' + d.type + pal.key + '~nb', () => sp.body, u.tface, FACINGS, { shadow: false }) : orig(u, pal);
    });
  };
}
if (typeof turretZ === 'function') {
  const orig = turretZ;
  turretZ = function (d) { const imp = voxImport(d); return imp && imp.turret ? (imp.turretZ || 0) * importK(imp, d) : orig(d); };
}
// A gun drawn apart from its turret (art.js drawUnitBody), or null: RA2 vehicles' cut guns and imported barrels.
// Pitched up by barrelPitch(u) in steps of PITCH_STEP.
const PITCH_STEP = 5 * Math.PI / 180;
function barrelPitch(u) { const imp = voxImport(u.def); return u.bpitch !== undefined ? u.bpitch : imp && imp.pitch ? imp.pitch * Math.PI / 180 : 0; }
function barrelSprite(u, pal) {
  const d = u.def, imp = voxImport(d);
  if ((!imp && !vehRA2(d)) || u.tface === undefined || pal === BURNT) return null;
  let key, base, pivot;
  if (imp) {
    if (!imp.barrel || !imp.turret) return null;
    key = 'y' + d.type + pal.key;
    base = () => model(key, () => importModel(imp, 'barrel', pal, d));
    pivot = () => importPivot(imp, pal, d, base());
  } else {
    const sp = turretSplit(d, pal);
    if (!sp) return null;
    key = 't' + d.type + pal.key + '~b'; base = () => sp.barrel; pivot = () => sp.pivot;
  }
  const st = Math.max(0, Math.min(12, Math.round(barrelPitch(u) / PITCH_STEP))), o = imp ? importOpts(imp, d, false) : { shadow: false };
  return voxPass(d, null, () => (st ? facingSprite(key + '^' + st, () => pitchModel(base(), st * PITCH_STEP, pivot()), u.tface, FACINGS, o)
    : facingSprite(key, base, u.tface, FACINGS, o)));
}
