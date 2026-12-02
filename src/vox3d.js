'use strict';
// Vehicles as real 3D models (branch claude/ra2-models; owner: "Draw all vehicles as real 3D models"). With the WebGL renderer,
// a ground vehicle is drawn from its voxel model rather than a picture: its surface voxels (voxel.js surfaceOf: position, smooth
// normal, ambient occlusion, colour, material) uploaded once per model, then splatted as lit points by gl.js (R.vox) with the
// same sun, materials and colours as renderVox, depth-tested against the ground. The hull is turned to its heading and tilted to
// the slope under it (art.js driveFx), the turret turned on top at its own height; nothing is pre-rendered, so slopes, turrets
// and every facing are exact. Models are built at VOX3D_D small voxels per world pixel with the HD bake's builder (a copy of
// tools/hd-vox.js's model class, swapped in only while a model is built), then dressed as the HD sheets are (models.js model()).
// Off with ?vox3d=0 (and whenever WebGL is off): the pictures as before.
const VOX3D = { on: !/[?&]vox3d=0\b/.test(typeof location !== 'undefined' ? location.search : ''), D: 2 };
let VOX3D_CLASS = null;
function vox3dClass(D) {
  if (VOX3D_CLASS && VOX3D_CLASS.D === D) return VOX3D_CLASS;
  const Base = VModel;
  class HdModel extends Base {
    constructor(x0, y0, x1, y1, d) {
      super(0, 0, 1, 1, 1);
      this.vd = D;
      this.x0 = Math.floor(x0) * D; this.y0 = Math.floor(y0) * D;
      this.w = (Math.ceil(x1) - Math.floor(x0)) * D; this.h = (Math.ceil(y1) - Math.floor(y0)) * D; this.d = Math.ceil(d) * D;
      this.col = new Int32Array(this.w * this.h * this.d).fill(-1); this.mat = new Uint8Array(this.w * this.h * this.d);
    }
    // (py: a turret built off its centre line by a fraction of a design voxel; renderVox reads it in voxels)
    get py() { return this._py || 0; }
    set py(v) { this._py = v * D; }
    fi(X, Y, Z) {
      X -= this.x0; Y -= this.y0;
      if (X < 0 || Y < 0 || Z < 0 || X >= this.w || Y >= this.h || Z >= this.d) return -1;
      return (Z * this.h + Y) * this.w + X;
    }
    idx(x, y, z) { const h = D >> 1; return this.fi(Math.floor(x) * D + h, Math.floor(y) * D + h, Math.floor(z) * D + h); }
    fill(X0, Y0, Z0, X1, Y1, Z1, c, m, test) {
      c = c === null ? -1 : rgbInt(c);
      for (let Z = Math.max(0, Z0); Z < Z1; Z++) for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) {
        if (test && !test((X + 0.5) / D, (Y + 0.5) / D, (Z + 0.5) / D)) continue;
        const i = this.fi(X, Y, Z);
        if (i >= 0) { this.col[i] = c; this.mat[i] = m || 0; }
      }
    }
    set(x, y, z, c, m) { const X = Math.floor(x) * D, Y = Math.floor(y) * D, Z = Math.floor(z) * D; this.fill(X, Y, Z, X + D, Y + D, Z + D, c, m); }
    get(x, y, z) { const i = this.idx(x, y, z); return i < 0 ? -1 : this.col[i]; }
    box(x0, y0, z0, x1, y1, z1, c, m) { this.fill(Math.floor(x0) * D, Math.floor(y0) * D, Math.floor(z0) * D, Math.ceil(x1) * D, Math.ceil(y1) * D, Math.ceil(z1) * D, c, m); }
    cylZ(cx, cy, z0, z1, r, c, m) {
      this.fill(Math.floor((cx - r) * D), Math.floor((cy - r) * D), Math.floor(z0) * D, Math.ceil((cx + r) * D), Math.ceil((cy + r) * D), Math.ceil(z1) * D, c, m,
        (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
    }
    cylX(x0, x1, cy, cz, r, c, m) {
      this.fill(Math.floor(x0) * D, Math.floor((cy - r) * D), Math.floor(Math.max(0, cz - r) * D), Math.ceil(x1) * D, Math.ceil((cy + r) * D), Math.ceil((cz + r) * D), c, m,
        (x, y, z) => (y - cy) ** 2 + (z - cz) ** 2 <= r * r);
    }
    cylY(y0, y1, cx, cz, r, c, m) {
      this.fill(Math.floor((cx - r) * D), Math.floor(y0) * D, Math.floor(Math.max(0, cz - r) * D), Math.ceil((cx + r) * D), Math.ceil(y1) * D, Math.ceil((cz + r) * D), c, m,
        (x, y, z) => (x - cx) ** 2 + (z - cz) ** 2 <= r * r);
    }
    ellipsoid(cx, cy, cz, rx, ry, rz, c, m) {
      this.fill(Math.floor((cx - rx) * D), Math.floor((cy - ry) * D), Math.floor(Math.max(0, cz - rz) * D), Math.ceil((cx + rx) * D), Math.ceil((cy + ry) * D), Math.ceil((cz + rz) * D), c, m,
        (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1);
    }
    // A line (aerials, cables, barrels pointing up): as thick as a design voxel, as before, but smooth along its length.
    line(x0, y0, z0, x1, y1, z1, c, m) {
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)) * 2 * D) + 1, h = D >> 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n, X = Math.floor((Math.floor(x0 + (x1 - x0) * t) + 0.5) * D), Y = Math.floor((Math.floor(y0 + (y1 - y0) * t) + 0.5) * D);
        const Z = Math.floor((z0 + (z1 - z0) * t) * D);
        this.fill(X - h, Y - h, Z - h, X + h, Y + h, Z + h, c, m);
      }
    }
    // paint and paintTop call fn with design-voxel coordinates (patterns such as stripes keep their size).
    paint(x0, y0, z0, x1, y1, z1, fn) {
      for (let Z = Math.max(0, Math.floor(z0) * D); Z < Math.ceil(z1) * D; Z++) for (let Y = Math.floor(y0) * D; Y < Math.ceil(y1) * D; Y++) for (let X = Math.floor(x0) * D; X < Math.ceil(x1) * D; X++) {
        const i = this.fi(X, Y, Z);
        if (i < 0 || this.col[i] < 0) continue;
        const v = fn(Math.floor(X / D), Math.floor(Y / D), Math.floor(Z / D), this.col[i]);
        if (v !== undefined && v !== null) this.col[i] = rgbInt(v);
      }
    }
    paintTop(x0, y0, x1, y1, fn) {
      for (let Y = Math.floor(y0) * D; Y < Math.ceil(y1) * D; Y++) for (let X = Math.floor(x0) * D; X < Math.ceil(x1) * D; X++) for (let Z = this.d - 1; Z >= 0; Z--) {
        const i = this.fi(X, Y, Z);
        if (i < 0 || this.col[i] < 0) continue;
        const v = fn(Math.floor(X / D), Math.floor(Y / D), Math.floor(Z / D), this.col[i]);
        if (v !== undefined && v !== null) this.col[i] = rgbInt(v);
        break;
      }
    }
  }
  HdModel.D = D;
  return (VOX3D_CLASS = HdModel);
}
// The model for a sprite key and builder, at VOX3D.D: VModel is the fine class only while it is built (and dressed by model()).
const VOX3D_SURF = new Map();
function vox3dModel(key, build) {
  const k = key + '~3d';
  let s = VOX3D_SURF.get(k);
  if (s) return s;
  const keep = VModel;
  try { VModel = vox3dClass(VOX3D.D); s = model(k, build); } finally { VModel = keep; }
  const sf = surfaceOf(s), n = sf.n, D = s.vd || 1;
  // (positions in world px from the model's origin, the voxel's middle; z up)
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (sf.xs[i] + 0.5) / D; pos[i * 3 + 1] = (sf.ys[i] + 0.5) / D; pos[i * 3 + 2] = (sf.zs[i] + 0.5) / D;
    nrm[i * 3] = sf.nx[i]; nrm[i * 3 + 1] = sf.ny[i]; nrm[i * 3 + 2] = sf.nz[i];
    const c = sf.col[i];
    col[i * 4] = ((c >> 16) & 255) / 255; col[i * 4 + 1] = ((c >> 8) & 255) / 255; col[i * 4 + 2] = (c & 255) / 255;
    col[i * 4 + 3] = sf.mat[i] + sf.ao[i] * 0.1;   // (material in the whole part, ambient occlusion x 0.1 in the fraction)
  }
  modelCache.delete(k);   // (the surface is all that is kept)
  s = { n, pos, nrm, col, D, gl: null };
  VOX3D_SURF.set(k, s);
  return s;
}
// Standing ground detail (branch claude/ra2-models; owner: "Do 1, 2 and 3" for the ground): small grass tufts, shrubs and
// stones as real 3D voxel models, scattered over open grass and rough ground by a hash of the cell (the same every frame and
// every battle on that map), each turned its own way and set on the hill under it. All of those on screen go to gl.js as one
// R.vox record, depth-tested like the vehicles, so a tank in front hides them and they hide the ground behind them. WebGL
// only (and ?props=0 for none); not on cells with ore, structures, rock, water or roads.
const PROPS = { on: /[?&]props=1\b/.test(typeof location !== 'undefined' ? location.search : '') };   // (off unless ?props=1: the owner's reference picture, 2026-11-28, has an even grass with none)
function propRand(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296); }
function propModel(kind, v, snow) {
  return vox3dModel('gprop:' + kind + v + (snow ? 's' : ''), () => {
    const r = propRand(kind.charCodeAt(0) * 977 + v * 131 + (snow ? 7 : 0)), M = vox3dClass(VOX3D.D);
    const cl = (x) => Math.max(0, Math.min(255, Math.round(x))), hex = (c) => (cl(c[0]) << 16) | (cl(c[1]) << 8) | cl(c[2]);
    const mixA = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mix = (a, b, t) => hex(mixA(a, b, t));
    let m;
    if (kind === 'tuft') {   // a clump of blades leaning out from the middle, dark at the root, light at the tips
      m = new M(-5, -5, 5, 5, 7);
      const lo = snow ? [92, 84, 62] : [58, 78, 28], hi = snow ? [196, 182, 140] : [150, 162, 64], n = 9 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, lean = 0.5 + r() * 1.8, h = 2.2 + r() * 2.4, bx = Math.cos(a) * r() * 1.2, by = Math.sin(a) * r() * 1.2;
        const steps = Math.ceil(h * VOX3D.D * 1.5), tip = mixA(hi, [255, 236, 150], r() * 0.25);
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, x = bx + Math.cos(a) * lean * t * t, y = by + Math.sin(a) * lean * t * t, z = h * t;
          const X = Math.floor(x * VOX3D.D), Y = Math.floor(y * VOX3D.D), Z = Math.floor(z * VOX3D.D);
          m.fill(X, Y, Z, X + 1, Y + 1, Z + 1, mix(lo, tip, t), 0);
        }
      }
    } else if (kind === 'shrub') {   // a low rounded bush of a few lumps, darker underneath
      m = new M(-6, -6, 6, 6, 7);
      const base = snow ? [58, 70, 52] : [48, 74, 30], top = snow ? [226, 232, 238] : [104, 132, 48];
      for (let i = 0; i < 4; i++) {
        const a = r() * Math.PI * 2, d = i ? 1.6 + r() * 1.2 : 0, rr = i ? 1.7 + r() * 0.8 : 2.6;
        m.ellipsoid(Math.cos(a) * d, Math.sin(a) * d, rr * 0.75, rr, rr, rr * 0.85, hex(base), 4);
      }
      m.paint(-6, -6, 0, 6, 6, 7, (x, y, z, c) => { const n = r(), t = Math.min(1, z / 4.2) * (0.6 + n * 0.5); return n > 0.93 ? mix(base, [30, 40, 20], 0.6) : mix(base, top, t); });
    } else {   // a stone: a squashed lump, grey brown, lighter on top, half sunk
      m = new M(-4, -4, 4, 4, 4);
      const rx = 1.6 + r() * 1.4, ry = 1.2 + r() * 1.1, rz = 1.1 + r() * 0.8, c0 = snow ? [104, 104, 108] : [112, 102, 88], c1 = snow ? [236, 240, 246] : [176, 166, 148];
      m.ellipsoid(0, 0, 0.2, rx, ry, rz, hex(c0), 4);
      if (r() > 0.4) m.ellipsoid(rx * 0.7, -ry * 0.5, 0.1, rx * 0.55, ry * 0.6, rz * 0.7, hex(c0), 4);
      m.paint(-4, -4, 0, 4, 4, 4, (x, y, z) => { const n = r(); return mix(c0, c1, Math.min(1, z / (rz * 1.2)) * (0.7 + n * 0.3) * (snow && z > rz * 0.6 ? 1.3 : 1)); });
    }
    m.ra2 = true; m.dressed = true;
    return m;
  });
}
const PROP_N = { tuft: 4, shrub: 3, stone: 3 };
// The props in world box (x0, y0)-(x1, y1) that show (keep(x, y)), drawn through g.vox. Up to PROP_MAX of them; none
// when the view is so far out that they would be specks.
const PROP_MAX = 1400;
function groundProps(g, x0, y0, x1, y1, keep, zoom) {
  if (!PROPS.on || typeof g.vox !== 'function' || !VOX3D.on || !G || !G.terr || zoom < 0.9) return;
  const snow = typeof snowy === 'function' && snowy(), parts = [];
  const cx0 = Math.max(0, Math.floor(x0 / CELL)), cy0 = Math.max(0, Math.floor(y0 / CELL)), cx1 = Math.min(MAP - 1, Math.floor(x1 / CELL)), cy1 = Math.min(MAP - 1, Math.floor(y1 / CELL));
  for (let cy = cy0; cy <= cy1 && parts.length < PROP_MAX; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = cy * MAP + cx, t = G.terr[c];
    if (t > 1 || G.block[c] || G.bld[c] || (G.ore && G.ore[c]) || !G.seen[c] || (G.wall && G.wall[c])) continue;
    const r = propRand(c * 2654435761 + 12345), n0 = r();
    const n = n0 < 0.55 ? 0 : n0 < 0.88 ? 1 : n0 < 0.97 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const x = (cx + 0.1 + r() * 0.8) * CELL, y = (cy + 0.1 + r() * 0.8) * CELL, k = r();
      if (!keep(x, y)) continue;
      const kind = t === 1 ? (k < 0.55 ? 'stone' : k < 0.85 ? 'tuft' : 'shrub') : (k < 0.72 ? 'tuft' : k < 0.88 ? 'shrub' : 'stone');
      const s = propModel(kind, Math.floor(r() * PROP_N[kind]), snow);
      parts.push({ s, x, y, z: kind === 'stone' ? -0.4 : -0.15, lift: typeof gLift === 'function' ? gLift(x, y) : 0, yaw: r() * 6.283 });
    }
  }
  if (parts.length) g.vox({ x: 0, y: 0, face: 0, lift: 0, pitch: 0, roll: 0, parts, noOutline: true });
}
