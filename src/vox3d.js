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
