'use strict';
// Heavier structures (look test, proposal item 8; LOOK.structs, ?lookoff=structs shows the earlier ones). Drawing only,
// both modes: the same ids, footprints, sizes and hit areas, only the voxel models change. Owner, 2026-11-19: "Let's get
// away from our toy structures look. Really look at how Tiberian Sun and Red Alert 2 look for their structures."
// Principles (studied from screenshots of those games; nothing copied, every design here is our own):
//  - squat, wide and layered: a stepped plinth, battered (sloping) lower walls, set-back upper storeys, buttresses;
//  - real materials: weathered concrete with pour lines and panel joints, plated and riveted steel, ribbed (corrugated)
//    sheet, tar roofs; grime at the foot, rain streaks under every top edge, rust on steel;
//  - small detail at the right scale: pipes with flanges, vents, ladders, railings, antennas, floodlights, hazard stripes;
//  - the team colour as stripes, bands and plates, never whole roofs; a darker, muted palette with strong form shading;
//  - each role still readable at a glance (the yard's crane and gate, the plant's stacks, the refinery's silo and bay,
//    the barracks' door and sandbags, the factory's big door and saw-tooth roof).
// The redesigned types are in TS_MODELS; every other structure gets the weathering pass only (tsWeather, stage 1).
// Anchors kept from the earlier models (other code draws over them): the yard's crane mast and pivot (models.js SPINNERS,
// CRANE_HOOK), the War Factory's door opening (factoryDoor: x 20-52, front y 44-46, z 1-16), the power plants' and
// refineries' stack tops (models.js plantStacks: world.js smoke), flag poles (art.js FLAG_SPOTS), the Soviet banner rods
// (models.js BANNERS) and the refinery's truck bay. Window glass stays M_GLASS and beacons M_GLOW (look.js structLamps,
// lookfx.js aliveSpots read them); the team colour comes from the palette as before.
// Baked sprites: the sheets in sprites/ were baked from the earlier models, so while LOOK.structs is on, baked pictures
// of every structure are refused (spriteCache2.set below) and the models here are rendered instead.
(() => {
  const q = typeof location !== 'undefined' ? location.search : '';
  const on = !/[?&]look=off\b/.test(q), off = (q.match(/[?&]lookoff=([a-z,]+)/) || [, ''])[1].split(',');
  LOOK.structs = on && !off.includes('structs');
})();

const TSC = {
  conc: '#948e80', concL: '#a6a092', concD: '#787266', seam: '#5c5951', grime: '#3f3a31', tar: '#3a3a36', tarD: '#2f2f2b',
  steel: '#5f6566', steelL: '#7a8180', steelD: '#454a4b', rivet: '#8c9291', rust: '#6d4429', rustD: '#4a2f1e',
  olive: '#4c5235', oliveD: '#3a3f28', pipe: '#53585a', glass: '#24343e', glassL: '#3b5563', hazard: '#b8902a', black: '#1d1d1a',
  pad: '#4b4a44', padD: '#3d3c37', paint: '#a8a294', lamp: '#ffd890', red: '#ff3a28',
};
const tsMix = (a, b, k) => mixHex(a, b, Math.max(0, Math.min(1, k)));

// ---- The kit ----------------------------------------------------------------------------------------------------------
// Weathered concrete: pour lines every 6 up, panel joints every `jx` along, speckle.
function tsConc(m, x0, y0, z0, x1, y1, z1, col, jx) {
  col = col || TSC.conc; jx = jx || 10;
  m.box(x0, y0, z0, x1, y1, z1, col, M_ROUGH);
  const L = tsMix(col, '#ffffff', 0.1), D = tsMix(col, '#000000', 0.18);
  m.paint(x0, y0, z0, x1, y1, z1, (x, y, z) => {
    if ((z - z0) % 6 === 5) return D;
    if ((x - x0) % jx === 0 && x > x0 || (y - y0) % jx === 0 && y > y0) return D;
    const n = hash3(x, y, z);
    if (n > 0.9) return L;
    if (n < 0.07) return D;
  });
}
// Battered (sloping) skirt round a block's foot: h high, leaning out d voxels at the ground.
function tsBatter(m, x0, y0, x1, y1, z0, h, d, col) {
  for (let i = 0; i < h; i++) {
    const o = Math.round(d * (1 - (i + 0.5) / h));
    tsConc(m, x0 - o, y0 - o, z0 + i, x1 + o, y1 + o, z0 + i + 1, col || TSC.concD);
  }
}
// A stepped plinth (foundation pad): a low outer step, the pad, a dark edge.
function tsPlinth(m, x0, y0, x1, y1, h) {
  h = h || 2;
  m.box(x0, y0, 0, x1, y1, 1, TSC.padD, M_ROUGH);
  m.box(x0 + 1, y0 + 1, 1, x1 - 1, y1 - 1, h, TSC.pad, M_ROUGH);
  m.paintTop(x0, y0, x1, y1, (x, y) => {
    const n = hash3(x, y, 31);
    if ((x - x0) % 12 === 0 || (y - y0) % 12 === 0) return TSC.padD;
    if (n > 0.93) return '#5a5850';
    if (n < 0.05) return '#2f2e2a';   // oil
  });
}
// Plated, riveted steel: panels 8 x 5 with seams and a rivet at each crossing.
function tsPlate(m, x0, y0, z0, x1, y1, z1, col) {
  col = col || TSC.steel;
  m.box(x0, y0, z0, x1, y1, z1, col, M_METAL);
  const D = tsMix(col, '#000000', 0.25), R = tsMix(col, '#ffffff', 0.22);
  m.paint(x0, y0, z0, x1, y1, z1, (x, y, z) => {
    const sx = (x - x0) % 8 === 0 && x > x0, sy = (y - y0) % 8 === 0 && y > y0, sz = (z - z0) % 5 === 4;
    if ((sx || sy) && sz) return R;
    if (sx || sy || sz) return D;
  });
}
// Ribbed (corrugated) sheet: ribs every 2 along x (axis 'x') or y.
function tsRibbed(m, x0, y0, z0, x1, y1, z1, col, axis) {
  col = col || TSC.steel;
  m.box(x0, y0, z0, x1, y1, z1, col, M_METAL);
  const D = tsMix(col, '#000000', 0.22);
  m.paint(x0, y0, z0, x1, y1, z1, (x, y) => ((axis === 'y' ? y : x) % 2 ? D : undefined));
}
// A band in the side's colour round a block (z0..z1), with a dark line under it.
function tsBand(m, x0, y0, x1, y1, z0, z1, pal) {
  for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (x !== x0 && y !== y0 && x !== x1 - 1 && y !== y1 - 1) continue;
    if (m.get(x, y, z) >= 0) m.set(x, y, z, z === z0 ? pal.dark : pal.main, M_METAL);
  }
}
// Two stripes in the side's colour along a roof (top voxels), `w` wide, `in` in from the long edges.
function tsRoofStripes(m, x0, y0, x1, y1, pal, w, inset, alongY) {
  w = w || 2; inset = inset || 2;
  m.paintTop(x0, y0, x1, y1, (x, y) => {
    const a = alongY ? x - x0 : y - y0, n = alongY ? x1 - x0 : y1 - y0;
    return (a >= inset && a < inset + w) || (a >= n - inset - w && a < n - inset) ? pal.main : undefined;
  });
}
// Hazard stripes (diagonal yellow and black).
function tsHazard(m, x0, y0, z0, x1, y1, z1) {
  m.box(x0, y0, z0, x1, y1, z1, TSC.hazard, M_MATTE);
  m.paint(x0, y0, z0, x1, y1, z1, (x, y, z) => (((x + y + z) >> 1) % 2 ? TSC.black : undefined));
}
// Pipes with flanges every 6.
function tsPipeX(m, x0, x1, y, z, r, col) { m.cylX(x0, x1, y, z, r, col || TSC.pipe, M_METAL); for (let x = x0 + 3; x < x1; x += 6) m.cylX(x, x + 1, y, z, r + 0.6, TSC.steelD, M_METAL); }
function tsPipeY(m, y0, y1, x, z, r, col) { m.cylY(y0, y1, x, z, r, col || TSC.pipe, M_METAL); for (let y = y0 + 3; y < y1; y += 6) m.cylY(y, y + 1, x, z, r + 0.6, TSC.steelD, M_METAL); }
function tsPipeZ(m, x, y, z0, z1, r, col) { m.cylZ(x, y, z0, z1, r, col || TSC.pipe, M_METAL); for (let z = z0 + 3; z < z1; z += 6) m.cylZ(x, y, z, z + 1, r + 0.6, TSC.steelD, M_METAL); }
// A railing along a roof edge (posts every 3, a top rail).
function tsRail(m, x0, y0, x1, y1, z) {
  const c = TSC.steelD;
  for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) {
    if (x !== x0 && y !== y0 && x !== x1 - 1 && y !== y1 - 1) continue;
    m.set(x, y, z + 2, c, M_METAL);
    if ((x + y) % 4 === 0) m.set(x, y, z + 1, c, M_METAL);
  }
}
// A ladder up a face: face 'y' (on the front, at row y) or 'x' (on the east side, at column x).
function tsLadder(m, x, y, z0, z1, face) {
  for (let z = z0; z < z1; z++) {
    if (face === 'x') { m.set(x, y, z, TSC.steelL, M_METAL); m.set(x, y + 2, z, TSC.steelL, M_METAL); if (z % 2 === 0) m.set(x, y + 1, z, TSC.steelD, M_METAL); }
    else { m.set(x, y, z, TSC.steelL, M_METAL); m.set(x + 2, y, z, TSC.steelL, M_METAL); if (z % 2 === 0) m.set(x + 1, y, z, TSC.steelD, M_METAL); }
  }
}
// A louvred vent box on a roof.
function tsVent(m, x0, y0, z, w, d, h) {
  tsPlate(m, x0, y0, z, x0 + w, y0 + d, z + h, TSC.steelD);
  m.paint(x0, y0, z, x0 + w, y0 + d, z + h, (x, y, zz) => ((zz - z) % 2 === 0 && zz < z + h - 1 ? TSC.black : undefined));
  m.box(x0 - 1, y0 - 1, z + h, x0 + w + 1, y0 + d + 1, z + h + 1, TSC.steel, M_METAL);
}
// A roof fan housing: a squat drum with a dark grille.
function tsFan(m, x, y, z, r) {
  m.cylZ(x, y, z, z + 3, r, TSC.steel, M_METAL);
  m.cylZ(x, y, z + 2, z + 3, r - 1, TSC.black, M_METAL);
  m.paint(x - r, y - r, z + 2, x + r, y + r, z + 3, (xx, yy) => ((xx + yy) % 3 === 0 ? TSC.steelD : undefined));
}
// A mast with a red beacon on top (look.js structLamps puts its blinking light on the highest points).
function tsMast(m, x, y, z0, z1) {
  m.line(x, y, z0, x, y, z1, TSC.steelL, M_METAL);
  for (let z = z0 + 3; z < z1 - 1; z += 4) m.set(x + 1, y, z, TSC.steelL, M_METAL);
  m.set(x, y, z1, TSC.red, M_GLOW);
}
// A floodlight on a bracket, facing the camera's side.
function tsFlood(m, x, y, z) {
  m.box(x, y, z, x + 2, y + 2, z + 2, TSC.steelD, M_METAL);
  m.set(x + 1, y + 1, z, TSC.lamp, M_GLOW);
}
// Windows: a row of slits on the front (row y) or east face (column x), M_GLASS.
function tsWinY(m, x0, x1, y, z0, z1, step) { for (let x = x0; x < x1; x += step || 4) m.box(x, y, z0, Math.min(x1, x + (step || 4) - 1), y + 1, z1, TSC.glass, M_GLASS); }
function tsWinX(m, x, y0, y1, z0, z1, step) { for (let y = y0; y < y1; y += step || 4) m.box(x, y, z0, x + 1, Math.min(y1, y + (step || 4) - 1), z1, TSC.glass, M_GLASS); }
// Sandbags (darker and rougher than the old ones).
function tsSandbags(m, x0, y0, x1, y1, h, ring) {
  const inRing = (x, y) => !ring || x < x0 + 3 || y < y0 + 3 || x >= x1 - 3 || y >= y1 - 3;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (inRing(x, y)) m.box(x, y, 0, x + 1, y + 1, h, '#8a7a58', M_ROUGH);
  m.paint(x0, y0, 0, x1, y1, h, (x, y, z) => (((x + (z % 2) * 2) % 4 === 0 || (y + (z % 2) * 2) % 4 === 0) ? '#6a5d42' : hash3(x, y, z) > 0.85 ? '#9a8a66' : undefined));
}
// A sloped armour roof (hip): from the block's edge in to a ridge, h high.
function tsHipRoof(m, x0, y0, x1, y1, z, h, col) {
  for (let i = 0; i < h; i++) {
    const a = x0 + i, b = y0 + i, c = x1 - i, d = y1 - i;
    if (c <= a || d <= b) break;
    tsPlate(m, a, b, z + i, c, d, z + i + 1, col);
  }
}

// ---- Weathering, applied to every structure model at the end -----------------------------------------------------------
// Muted (a little less saturation, a little darker; the old near-white walls toned down to concrete), mud at the foot,
// rain streaks under top edges on the faces the camera sees, rust specks on steel, and a fine speckle.
function tsWeather(m, strong) {
  const W = m.w, H = m.h, D = m.d, top = topOf(m), col = m.col, mat = m.mat;
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? -1 : col[(z * H + y) * W + x]);
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (z * H + y) * W + x, c = col[i];
    if (c < 0 || mat[i] === M_GLOW || mat[i] === M_GLASS) continue;
    let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const lum = 0.3 * r + 0.59 * g + 0.11 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    let k = 0.97;
    if (lum > 165 && mx - mn < 40) k *= strong ? 0.74 : 0.86;   // whitewash toned down to weathered concrete
    const sat = strong ? 0.8 : 0.88;
    r = lum + (r - lum) * sat; g = lum + (g - lum) * sat; b = lum + (b - lum) * sat;
    const side = at(x + 1, y, z) < 0 || at(x, y + 1, z) < 0 || at(x - 1, y, z) < 0 || at(x, y - 1, z) < 0;
    const wx = x + m.x0, wy = y + m.y0;
    k *= 1 + (hash3(wx, wy, z * 7 + 3) - 0.5) * 0.08;
    if (side && z >= 1 && z <= 4) k *= 0.72 + 0.07 * (z - 1);   // mud and grime at the foot
    if (side) {
      const t = top[y * W + x], h = hash3(wx * 3 + wy, 0, 91);
      if (h > 0.62 && t - z < 12 && t - z > 0) k *= 1 - 0.16 * (1 - (t - z) / 12) * (h - 0.62) / 0.38 * 2;   // rain streaks
    }
    if (mat[i] === M_METAL && hash3(wx, wy, z + 50) > 0.93) { r = r * 0.6 + 109 * 0.4; g = g * 0.6 + 68 * 0.4; b = b * 0.6 + 41 * 0.4; }   // rust
    col[i] = (Math.max(0, Math.min(255, Math.round(r * k))) << 16) | (Math.max(0, Math.min(255, Math.round(g * k))) << 8) | Math.max(0, Math.min(255, Math.round(b * k)));
  }
  return m;
}

// ---- The redesigned models ---------------------------------------------------------------------------------------------
// A Soviet cooling tower (branch claude/ra2-models): a hyperbolic concrete shell from radius rb at the ground to a throat and
// out a little to rt at its open top (z top: the stack's smoke point, models.js plantStacks), banded in red and white near the
// top, rain-streaked, a dark opening, struts at its foot.
function sovCooling(m, cx, cy, top, rb, rt, K) {
  const throat = rt * 0.86, zt = top * 0.78;
  const R = (z) => (z < zt ? throat + (rb - throat) * Math.pow(1 - z / zt, 1.7) : throat + (rt - throat) * ((z - zt) / (top - zt)));
  vfill(m, cx - rb - 1, cy - rb - 1, 1.6, cx + rb + 1, cy + rb + 1, top, K.conc, M_ROUGH, (x, y, z) => { const d = Math.hypot(x - cx, y - cy), r = R(z); return d < r && d > r - 1.1; });
  vpaint(m, cx - rb - 1.5, cy - rb - 1.5, 1.6, cx + rb + 1.5, cy + rb + 1.5, top, (x, y, z) => {
    if (z > top - 4.5 && z < top - 3) return K.red;
    if (z > top - 3 && z < top - 1.5) return K.concL;
    if (z > top - 1.5 && z < top - 0.3) return K.red;
    if ((z % 2.6) < 0.12) return K.concD;
    const a = Math.atan2(y - cy, x - cx), st = hash3(Math.floor(a * 18), 0, 7);
    if (st > 0.72 && z > top - 14 - st * 8) return K.joint;   // rain streaks
    return hash3(Math.floor(x * 3), Math.floor(y * 3), Math.floor(z * 3)) > 0.86 ? K.concL : undefined;
  }, true);
  vfill(m, cx - rt, cy - rt, top - 0.4, cx + rt, cy + rt, top, '#1a1918', M_MATTE, (x, y) => Math.hypot(x - cx, y - cy) < R(top) - 1.1);
  for (let k = 0; k < 12; k++) {   // struts round the foot
    const a = k * Math.PI / 6, x = cx + Math.cos(a) * (rb - 0.4), y = cy + Math.sin(a) * (rb - 0.4);
    vfill(m, x - 0.45, y - 0.45, 0, x + 0.45, y + 0.45, 2.2, K.concD, M_ROUGH);
  }
  vfill(m, cx - rb - 0.6, cy - rb - 0.6, 0, cx + rb + 0.6, cy + rb + 0.6, 0.8, K.base, M_ROUGH, (x, y) => Math.hypot(x - cx, y - cy) < rb + 0.6);
}
// A transformer yard: a fence, finned transformers, insulator pylons strung with wire.
function sovTransformers(m, x0, y0, x1, y1, K) {
  vfill(m, x0, y0, 0.6, x1, y1, 1.1, '#6d6a62', M_ROUGH);
  for (let x = x0; x <= x1; x += 2) for (const y of [y0, y1]) vfill(m, x - 0.1, y - 0.1, 1, x + 0.1, y + 0.1, 3.4, '#4a4e50', M_METAL);
  for (let y = y0; y <= y1; y += 2) for (const x of [x0, x1]) vfill(m, x - 0.1, y - 0.1, 1, x + 0.1, y + 0.1, 3.4, '#4a4e50', M_METAL);
  for (const [x, y] of [[x0, y0], [x0, y1], [x1, y0]]) vfill(m, Math.min(x, x1) - 0.05, Math.min(y, y1) - 0.05, 3.1, Math.max(x, x1 === x ? x : x1) + 0.05, Math.max(y, y) + 0.05, 3.25, '#4a4e50', M_METAL);
  vfill(m, x0, y1 - 0.05, 3.1, x1, y1 + 0.05, 3.25, '#4a4e50', M_METAL); vfill(m, x1 - 0.05, y0, 3.1, x1 + 0.05, y1, 3.25, '#4a4e50', M_METAL);
  const n = Math.max(1, Math.floor((x1 - x0 - 2) / 5));
  for (let i = 0; i < n; i++) {
    const cx = x0 + 3 + i * 5, cy = (y0 + y1) / 2;
    vfill(m, cx - 1.6, cy - 1.3, 1.1, cx + 1.6, cy + 1.3, 4.4, '#5e6a5a', M_METAL);
    vpaint(m, cx - 1.7, cy - 1.4, 1.1, cx + 1.7, cy + 1.4, 4.4, (x, y, z) => (((x + 20) % 0.6) < 0.25 && z < 4 ? '#46523f' : undefined), true);
    for (const dx of [-0.9, 0, 0.9]) { vcyl(m, 'z', 4.4, 6.4, cx + dx, cy, 0.22, '#d8d2c2', M_MATTE); for (let z = 4.8; z < 6.3; z += 0.4) vcyl(m, 'z', z, z + 0.15, cx + dx, cy, 0.36, '#c4bca8', M_MATTE); }
  }
}
// The Soviet monumental kit (branch claude/ra2-models): colours, the hammer and sickle, the star, a concrete block with a red
// band and parapet, rows of windows with pilasters. Shared by the Soviet Barracks and Construction Yard.
function sovKit(m, pal) {
  const conc = '#c4beae', concD = '#a29c8b', concL = '#d2ccbc', base = '#8f8979', joint = '#aaa494';
  const red = pal.main, redD = pal.dark, gold = '#e6b83a', goldD = '#a87c1c', glass = '#2a3a46', lit = '#cdb46c', iron = '#33383a';
  // a hammer and sickle, R across: (dx, dz) from its middle, on a face (dz up)
  const hammerSickle = (dx, dz, R) => {
    const u = dx / R, v = dz / R;
    const ru = u - 0.05, rv = v - 0.08, r = Math.hypot(ru, rv), a = Math.atan2(rv, ru);
    const blade = r > 0.48 && r < 0.76 - 0.12 * Math.max(0, Math.sin(a + 0.6)) && !(a > -1.25 && a < -0.05);   // the sickle's crescent, open to the lower right
    const grip = Math.abs((u + v) / Math.SQRT2 + 0.86) < 0.09 && Math.abs((u - v) / Math.SQRT2 - 0.12) < 0.2;  // its handle, lower left
    const shaftD = Math.abs((u - v) / Math.SQRT2), along = (u + v) / Math.SQRT2;
    const shaft = shaftD < 0.13 && along > -0.95 && along < 0.55;                                               // the hammer's shaft
    const head = Math.abs(along - 0.58) < 0.18 && Math.abs((v - u) / Math.SQRT2) < 0.38;                    // its head, across the top
    return blade || grip || shaft || head;
  };
  const star5 = (dx, dz, R) => { const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx) - Math.PI / 2, k = Math.abs(((a / (Math.PI * 2 / 5)) % 1 + 1) % 1 - 0.5) * 2; return r < R * (0.4 + 0.6 * k * k); };
  // a block: concrete, a dark plinth course, panel joints, a red band and a cornice at the top, a parapet
  const block = (x0, y0, x1, y1, h) => {
    vfill(m, x0, y0, 1, x1, y1, h, conc, M_ROUGH);
    vpaint(m, x0 - 0.1, y0 - 0.1, 1, x1 + 0.1, y1 + 0.1, h, (x, y, z) => {
      if (z < 2.6) return base;
      if (z > h - 2.6 && z < h - 1.1) return z < h - 2.3 ? redD : red;
      if (z >= h - 1.1) return concL;
      if ((z % 3) < 0.14) return joint;
      const n = hash3(Math.floor(x * 4), Math.floor(y * 4), Math.floor(z * 4)), n2 = hash3(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 3) + 9);
      return n > 0.82 ? concL : n < 0.18 ? concD : n2 > 0.75 ? joint : undefined;   // grain and stains (no large flat faces)
    }, true);
    vfill(m, x0 - 0.4, y0 - 0.4, h, x1 + 0.4, y1 + 0.4, h + 1, concL, M_ROUGH, (x, y) => x < x0 + 0.6 || x > x1 - 0.6 || y < y0 + 0.6 || y > y1 - 0.6);
    vfill(m, x0 + 0.6, y0 + 0.6, h, x1 - 0.6, y1 - 0.6, h + 0.2, '#6d6a62', M_ROUGH);
  };
  // windows on the front (y = yf) between x0..x1, at storeys z, pilasters between them
  const winsS = (x0, x1, yf, zs) => {
    for (let x = x0; x + 2.2 <= x1; x += 3.4) {
      vfill(m, x - 0.6, yf - 0.2, 2.6, x, yf + 0.5, zs[zs.length - 1] + 3.6, concL, M_ROUGH);   // pilaster
      for (const z of zs) {
        const on = hash3(Math.round(x * 3), Math.round(z), 11) > 0.7;
        vfill(m, x + 0.4, yf - 0.4, z, x + 2.6, yf + 0.2, z + 3, on ? lit : glass, on ? M_GLOW : M_GLASS);
        vfill(m, x + 1.42, yf - 0.4, z, x + 1.58, yf + 0.3, z + 3, iron, M_METAL);
        vfill(m, x + 0.3, yf - 0.4, z - 0.3, x + 2.7, yf + 0.45, z, concL, M_ROUGH);   // sill
      }
    }
  };
  const winsE = (y0, y1, xf, zs) => {
    for (let y = y0; y + 2.2 <= y1; y += 3.4) {
      vfill(m, xf - 0.2, y - 0.6, 2.6, xf + 0.5, y, zs[zs.length - 1] + 3.6, concL, M_ROUGH);
      for (const z of zs) {
        const on = hash3(Math.round(y * 3), Math.round(z), 13) > 0.7;
        vfill(m, xf - 0.4, y + 0.4, z, xf + 0.2, y + 2.6, z + 3, on ? lit : glass, on ? M_GLOW : M_GLASS);
        vfill(m, xf - 0.4, y + 1.42, z, xf + 0.3, y + 1.58, z + 3, iron, M_METAL);
        vfill(m, xf - 0.4, y + 0.3, z - 0.3, xf + 0.45, y + 2.7, z, concL, M_ROUGH);
      }
    }
  };
  return { conc, concD, concL, base, joint, red, redD, gold, goldD, glass, lit, iron, hammerSickle, star5, block, winsS, winsE };
}
const TS_MODELS = {
  // Allied Construction Yard: a heavy assembly hall on a stepped pad, battered walls with buttresses, a ribbed gantry
  // housing on its roof, a control block with a slanted window band at the east end, the tower crane, a hazard-marked
  // apron in front of a recessed armoured gate.
  cy_allies(pal, cameo) {
    const m = new VModel(-2, -2, 76, 76, 48);
    tsPlinth(m, 0, 0, 72, 72, 2);
    m.paintTop(24, 56, 48, 71, (x, y) => ((y - 56) % 5 < 2 && (x + y) % 6 < 3 ? TSC.hazard : (y - 56) % 5 < 2 ? TSC.black : undefined));
    tsBatter(m, 4, 8, 58, 52, 2, 5, 3);
    tsConc(m, 4, 8, 7, 58, 52, 19);
    for (const x of [8, 18, 54]) tsBatter(m, x, 50, x + 3, 53, 2, 14, 2, TSC.concD);   // buttresses on the front
    tsBand(m, 4, 8, 58, 52, 15, 18, pal);
    m.box(3, 7, 19, 59, 53, 20, TSC.concD, M_ROUGH);                                      // roof slab and lip
    m.box(5, 9, 20, 57, 51, 21, TSC.tar, M_ROUGH);
    m.paintTop(5, 9, 57, 51, (x, y) => (hash3(x, y, 4) > 0.85 ? TSC.tarD : undefined));
    tsRibbed(m, 14, 14, 21, 46, 40, 27, TSC.steel, 'x');                                   // gantry housing
    m.box(13, 13, 27, 47, 41, 28, TSC.steelD, M_METAL);
    tsBand(m, 14, 14, 46, 40, 24, 27, pal);
    tsRoofStripes(m, 13, 13, 47, 41, pal, 2, 3);
    tsVent(m, 8, 12, 21, 4, 6, 3); tsVent(m, 49, 42, 21, 5, 5, 3);
    tsFan(m, 52, 16, 21, 3.5);
    tsPipeX(m, 6, 56, 47, 22.5, 1.2);
    // The gate: recessed, armoured slats, hazard jambs, a heavy lintel
    m.clear(22, 49, 3, 50, 53, 16);
    m.box(22, 49, 3, 50, 50, 16, TSC.steelD, M_METAL);
    m.paint(22, 49, 3, 50, 50, 16, (x, y, z) => (z % 2 ? TSC.black : (x - 22) % 7 === 0 ? TSC.steel : undefined));
    tsHazard(m, 20, 50, 2, 22, 54, 17); tsHazard(m, 50, 50, 2, 52, 54, 17);
    tsPlate(m, 19, 50, 16, 53, 54, 19, TSC.steelD);
    m.box(28, 53, 17, 44, 54, 18, pal.main, M_METAL);
    // Control block at the east end
    tsBatter(m, 58, 16, 70, 52, 2, 4, 2);
    tsConc(m, 58, 16, 6, 70, 52, 26);
    for (let z = 20; z < 24; z++) m.box(58, 51 - (z - 20), z, 70, 52 - (z - 20), z + 1, TSC.glass, M_GLASS);   // slanted window band (front)
    m.box(69, 20, 20, 70, 48, 24, TSC.glass, M_GLASS);                                    // and round the east side
    m.paint(58, 16, 20, 70, 52, 24, (x, y, z) => (m.mat[m.idx(x, y, z)] === M_GLASS && (x % 4 === 0 || y % 4 === 0) ? TSC.steelD : undefined));
    tsBand(m, 58, 16, 70, 52, 12, 15, pal);
    m.box(57, 15, 26, 71, 53, 27, TSC.concD, M_ROUGH);
    tsRail(m, 58, 16, 70, 52, 26);
    tsMast(m, 66, 46, 27, 38);
    tsLadder(m, 70, 36, 3, 26, 'x');
    tsFlood(m, 59, 52, 18); tsFlood(m, 5, 52, 15);
    // Tower crane: a braced mast (models.js SPINNERS.cy turns the jib round (66, 9.5) at 42)
    tsPlate(m, 62, 6, 1, 70, 14, 4, TSC.concD);
    for (const [dx, dy] of [[0, 0], [3, 0], [0, 3], [3, 3]]) m.line(64 + dx * 0.67, 8 + dy * 0.67, 4, 64 + dx * 0.67, 8 + dy * 0.67, 44, TSC.hazard, M_METAL);
    for (let z = 5; z < 43; z += 3) { m.line(64, 8, z, 66, 8, z + 2, '#8a6c12', M_METAL); m.line(64, 10, z + 2, 66, 10, z, '#8a6c12', M_METAL); m.line(66, 8, z + 1, 66, 10, z + 3, '#8a6c12', M_METAL); }
    m.box(63, 7, 41, 68, 12, 42, TSC.steelD, M_METAL);
    if (cameo) { towerJib(m, 66, 9.5, 42, false); m.line(32, 9.5, 41, 32, 9.5, 22, C.black); m.box(30, 8, 20, 34, 11, 22, C.gun, M_METAL); }
    return tsWeather(m);
  },
  // Soviet Construction Yard in the barracks' monumental style (branch claude/ra2-models, owner: "Keep going with the RA2
  // upgrade"; our own design): a long two-storey concrete hall with pilasters, window bands and red bands under its parapets;
  // a tall stepped command tower at the back left with a red panel bearing a gold hammer and sickle and a gold star on top; the
  // great gate (x 22-50, y 50-54, z 3-14) under a deep lintel with a red plate and hammer and sickle, hazard jambs; a workshop
  // annex at the back right under the lattice crane (pivot (64, 3.5) at 43: models.js SPINNERS, CRANE_HOOK), banner rods at the
  // old places (bannersV 'cy'), pipework, floodlights, the apron's hazard bars.
  cy_soviets(pal, cameo) {
    const m = new VModel(-2, -2, 76, 76, 60);
    const { conc, concD, concL, red, redD, gold, goldD, glass, lit, iron, hammerSickle, star5, block, winsS, winsE } = sovKit(m, pal);
    tsPlinth(m, 0, 0, 72, 72, 2);
    m.paintTop(24, 57, 48, 71, (x, y) => ((y - 57) % 5 < 2 ? ((x >> 1) % 2 ? TSC.hazard : TSC.black) : undefined));
    block(4, 26, 68, 54, 18);                                     // the main hall
    block(46, 6, 68, 26, 14);                                     // the workshop annex, back right
    block(4, 8, 30, 26, 22);                                      // the base of the tower block, back left
    winsS(5, 21, 54, [4, 10]); winsS(52, 67, 54, [4, 10]);
    winsE(28, 53, 68, [4, 10]); winsE(8, 25, 68, [4]);
    // the command tower: stepped, a red panel with a gold hammer and sickle on its front, a gold star on top
    block(8, 12, 26, 30, 36);
    vfill(m, 10, 14, 37, 24, 28, 42, conc, M_ROUGH); vfill(m, 9.6, 13.6, 42, 24.4, 28.4, 43, concL, M_ROUGH);
    vpaint(m, 9.9, 13.9, 37, 24.1, 28.1, 42, (x, y, z) => (z < 37.4 ? redD : z > 39.6 && z < 40.6 ? red : undefined), true);
    vfill(m, 12.5, 30, 22.5, 21.5, 30.9, 33.5, red, M_METAL);
    vfill(m, 12.2, 30, 22.2, 21.8, 30.7, 33.8, goldD, M_METAL, (x, y, z) => x < 12.5 || x > 21.5 || z < 22.5 || z > 33.5);
    vpaint(m, 12.5, 30.6, 22.5, 21.5, 31.1, 33.5, (x, y, z) => (hammerSickle(x - 17, z - 28, 4) ? gold : undefined), true);
    winsE(14, 29, 26, [24, 29]);
    vcyl(m, 'z', 43, 45.5, 17, 21, 0.6, goldD, M_METAL);
    vfill(m, 13.5, 20.6, 45.5, 20.5, 21.4, 52.5, gold, M_METAL, (x, y, z) => star5(x - 17, z - 49, 3.5));
    vfill(m, 13.5, 20.5, 45.5, 20.5, 21.5, 52.5, goldD, M_METAL, (x, y, z) => star5(x - 17, z - 49, 3.75) && !star5(x - 17, z - 49, 3.5));
    // the great gate: a deep frame, the door, hazard jambs, a lintel with a red plate and a gold hammer and sickle
    m.clear(22, 50, 3, 50, 55, 14);
    vfill(m, 22, 50, 3, 50, 51, 14, TSC.oliveD, M_METAL);
    vpaint(m, 22, 49.9, 3, 50, 51.1, 14, (x, y, z) => (((z - 3) % 1.2) < 0.25 ? TSC.olive : ((x - 22) % 7) < 0.25 ? TSC.steelD : undefined), true);
    tsHazard(m, 20, 51, 2, 22, 55, 15); tsHazard(m, 50, 51, 2, 52, 55, 15);
    vfill(m, 19, 51, 14, 53, 55, 17.6, concL, M_ROUGH);
    vfill(m, 31, 54.8, 14.2, 41, 55.5, 17.4, red, M_METAL);
    vpaint(m, 31, 55.2, 14.2, 41, 55.7, 17.4, (x, y, z) => (hammerSickle(x - 36, z - 15.8, 1.5) ? gold : undefined), true);
    for (const x of [18, 54]) { vcyl(m, 'y', 54, 55.6, x, 13, 0.5, iron, M_METAL); vcyl(m, 'y', 55.6, 55.9, x, 13, 0.4, '#ffe3a0', M_GLOW); }
    bannersV(m, 'cy');
    // roof clutter, pipework, floodlights
    for (const [x, y] of [[40, 32], [56, 34], [62, 46], [52, 12], [60, 18]]) { vfill(m, x - 1.4, y - 1, (y < 26 ? 14 : 18) + 0.2, x + 1.4, y + 1, (y < 26 ? 14 : 18) + 1.6, '#8d918f', M_METAL); vcyl(m, 'z', (y < 26 ? 14 : 18) + 1.6, (y < 26 ? 14 : 18) + 1.8, x - 0.5, y, 0.7, iron, M_METAL); }
    tsPipeX(m, 30, 68, 25.5, 15, 1.1);
    tsPipeZ(m, 69, 40, 3, 18, 1.2);
    tsFlood(m, 5, 54, 17); tsFlood(m, 66, 54, 17);
    // the lattice crane (SPINNERS.cy soviets: pivot (64, 3.5) at 43)
    tsPlate(m, 60, 0, 1, 68, 7, 4, TSC.concD);
    latticeV(m, 63, 2, 4, 44, TSC.hazard);
    if (cameo) { towerJib(m, 64, 3.5, 43, true); m.line(36, 3.5, 42, 36, 3.5, 26, C.black); m.box(34, 2, 24, 38, 5, 26, C.gun, M_METAL); }
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3.5, 0.85, '#6a5d4a');
  },
  // Soviet Power Plant (branch claude/ra2-models; our own design in the barracks' monumental style): a great cooling tower
  // whose open top is the smoke point (models.js plantStacks soviets power: (14, 14) at 39), a turbine hall with window
  // bands and a red panel bearing a gold hammer and sickle, a control block, a transformer yard, pipes from hall to tower.
  power_soviets(pal) {
    const m = new VModel(-2, -2, 50, 50, 44);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, red, gold, goldD, iron } = K;
    tsPlinth(m, 0, 0, 48, 48, 1);
    block(25, 5, 45, 28, 15);                     // turbine hall, back right
    block(4, 28, 20, 45, 11);                     // control block, front left
    winsE(7, 27, 45, [4, 9]); winsS(5, 19, 45, [4]); winsE(29, 44, 20, [4]);
    vfill(m, 29, 28, 5, 41, 28.8, 13, red, M_METAL);
    vfill(m, 28.7, 28, 4.7, 41.3, 28.5, 13.3, goldD, M_METAL, (x, y, z) => x < 29 || x > 41 || z < 5 || z > 13);
    vpaint(m, 29, 28.5, 5, 41, 29, 13, (x, y, z) => (hammerSickle(x - 35, z - 9, 3.4) ? gold : undefined), true);
    sovCooling(m, 14, 14, 39, 10, 6.6, K);
    tsPipeX(m, 22, 26, 14, 6, 1.1); tsPipeX(m, 22, 26, 19, 4, 0.9);
    sovTransformers(m, 23, 32, 45, 45, K);
    vcyl(m, 'z', 15, 24, 42, 8, 0.2, iron, M_METAL); vfill(m, 41.6, 7.6, 24, 42.4, 8.4, 24.5, '#ff3a28', M_GLOW);
    tsFlood(m, 4, 45, 10);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.85, '#6a5d4a');
  },
  // Soviet Advanced Power Plant (our own design, as the Power Plant): two cooling towers whose tops are the smoke points
  // (plantStacks soviets apower: (16, 18) and (46, 18) at 39), a long turbine hall in front with a stepped central block and a
  // red panel bearing a gold hammer and sickle, a gold star above it, a transformer yard, pipes.
  apower_soviets(pal) {
    const m = new VModel(-2, -2, 74, 74, 48);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, star5, red, gold, goldD, iron, conc, concL } = K;
    tsPlinth(m, 0, 0, 72, 72, 2);
    sovCooling(m, 16, 18, 39, 11, 7.2, K);
    sovCooling(m, 46, 18, 39, 11, 7.2, K);
    block(4, 36, 68, 58, 15);                     // turbine hall
    block(26, 32, 46, 60, 22);                    // central block, raised
    winsS(5, 25, 58, [4, 9]); winsS(47, 67, 58, [4, 9]); winsE(37, 57, 68, [4, 9]);
    vfill(m, 30, 60, 8, 42, 60.8, 19, red, M_METAL);
    vfill(m, 29.7, 60, 7.7, 42.3, 60.5, 19.3, goldD, M_METAL, (x, y, z) => x < 30 || x > 42 || z < 8 || z > 19);
    vpaint(m, 30, 60.5, 8, 42, 61, 19, (x, y, z) => (hammerSickle(x - 36, z - 13.5, 4.2) ? gold : undefined), true);
    vcyl(m, 'z', 22.2, 24, 36, 46, 0.5, goldD, M_METAL);
    vfill(m, 33, 45.6, 24, 39, 46.4, 30, gold, M_METAL, (x, y, z) => star5(x - 36, z - 27, 3));
    for (const cx of [16, 46]) { tsPipeY(m, 28, 36, cx, 6, 1.3); tsPipeY(m, 28, 36, cx + 4, 4, 1); }
    sovTransformers(m, 52, 4, 70, 30, K);
    for (const x of [6, 66]) { vcyl(m, 'z', 15, 26, x, 40, 0.2, iron, M_METAL); vfill(m, x - 0.4, 39.6, 26, x + 0.4, 40.4, 26.5, '#ff3a28', M_GLOW); }
    tsFlood(m, 4, 58, 14); tsFlood(m, 67, 58, 14);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3.5, 0.85, '#6a5d4a');
  },
  // Soviet Ore Refinery (branch claude/ra2-models; our own design in the monumental style): a processing hall with window
  // bands and a red panel bearing a gold hammer and sickle; the truck bay in front of its middle (trucks dock at the cell
  // below the middle) under a hopper and a conveyor up into the hall, hazard-striped; two banded stacks whose tops are the
  // smoke points (models.js plantStacks soviets refinery: (54, 12) at 51 and (66, 14) at 43); a gas flare burning at the
  // back left (the old flare's spot, 5, 6, up to 56); round ore silos; a glinting heap of ore; banner rods (bannersV).
  refinery_soviets(pal) {
    const m = new VModel(-2, -2, 74, 50, 58);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, red, redD, gold, goldD, iron, conc, concD, concL } = K;
    tsPlinth(m, 0, 0, 72, 48, 2);
    block(3, 6, 48, 34, 17);                       // the processing hall
    winsS(4, 22, 34, [4, 10]); winsE(8, 33, 48, [4, 10]);
    vfill(m, 4.5, 34, 4, 12.5, 34.8, 13, red, M_METAL);
    vfill(m, 4.2, 34, 3.7, 12.8, 34.5, 13.3, goldD, M_METAL, (x, y, z) => x < 4.5 || x > 12.5 || z < 4 || z > 13);
    vpaint(m, 4.5, 34.5, 4, 12.5, 35, 13, (x, y, z) => (hammerSickle(x - 8.5, z - 8.5, 3.4) ? gold : undefined), true);
    // the truck bay: a hazard-striped pad, a hopper on legs over it, a conveyor up into the hall
    vpaint(m, 24, 34, 1.5, 48, 48, 2.2, (x, y) => (((x + y) % 2.4) < 1.2 ? TSC.hazard : TSC.black), true);
    for (const [x, y] of [[29, 37], [41, 37], [29, 45], [41, 45]]) vfill(m, x - 0.5, y - 0.5, 2, x + 0.5, y + 0.5, 12, iron, M_METAL);
    vfill(m, 28, 36, 12, 42, 46, 16, concD, M_METAL, (x, y, z) => Math.abs(x - 35) < 3 + (z - 12) * 1.1 && Math.abs(y - 41) < 2 + (z - 12) * 0.9);
    vpaint(m, 27, 35, 12, 43, 47, 16, (x, y, z) => (z > 15.4 ? red : ((x + 20) % 1.5) < 0.25 ? iron : undefined), true);
    for (let t = 0; t <= 1; t += 0.02) { const y = 36 - t * 6, z = 16 + t * 4; vfill(m, 33.5, y - 0.5, z - 0.5, 36.5, y + 0.5, z + 0.5, '#5a6062', M_METAL); }
    // two smoke stacks, banded red and white (tops at the smoke points)
    for (const [x, y, h, r] of [[54, 12, 51, 2.8], [66, 14, 43, 2.4]]) {
      vcyl(m, 'z', 2, h, x, y, r, conc, M_ROUGH);
      vpaint(m, x - r - 0.5, y - r - 0.5, 2, x + r + 0.5, y + r + 0.5, h, (xx, yy, z) => (z > h - 9 ? (Math.floor((h - z) / 1.8) % 2 ? concL : red) : (z % 2.6) < 0.15 ? concD : undefined), true);
      vcyl(m, 'z', h - 0.6, h, x, y, r - 0.7, '#151413', M_MATTE);
      for (let z = 6; z < h - 2; z += 0.9) vfill(m, x - 0.45, y + r - 0.1, z, x + 0.45, y + r + 0.5, z + 0.18, iron, M_METAL);
    }
    // round ore silos with conical tops, linked to the hall by a gantry
    for (const [x, y] of [[57, 26], [65, 26]]) {
      vcyl(m, 'z', 2, 16, x, y, 3.6, '#8f9496', M_METAL);
      vpaint(m, x - 4, y - 4, 2, x + 4, y + 4, 16, (xx, yy, z) => ((z % 3) < 0.25 ? '#6c7173' : z > 12 && z < 13.5 ? red : undefined), true);
      vfill(m, x - 3.6, y - 3.6, 16, x + 3.6, y + 3.6, 19, '#7c8183', M_METAL, (xx, yy, z) => Math.hypot(xx - x, yy - y) < 3.6 - (z - 16) * 1.1);
    }
    vfill(m, 48, 25, 14, 62, 27, 15, iron, M_METAL);
    // a heap of ore at the front right, glinting
    vfill(m, 54, 34, 1.5, 72, 48, 7, '#b58a24', M_ROUGH, (x, y, z) => ((x - 63) / 8.5) ** 2 + ((y - 41.5) / 6.2) ** 2 + ((z - 1.5) / 5.2) ** 2 < 1);
    vpaint(m, 54, 34, 1.5, 72, 48, 7, (x, y, z) => { const n = hash3(Math.floor(x * 3), Math.floor(y * 3), Math.floor(z * 3)); return n > 0.9 ? '#f4d468' : n < 0.25 ? '#8e6a18' : undefined; }, true);
    // the gas flare at the back left, burning
    vcyl(m, 'z', 17, 50, 5, 6, 0.6, iron, M_METAL);
    vcyl(m, 'z', 50, 51, 5, 6, 1, '#3a3a36', M_METAL);
    vfill(m, 3.4, 4.4, 51, 6.6, 7.6, 56, '#ff8a2a', M_GLOW, (x, y, z) => Math.hypot(x - 5, y - 6) < 1.5 * (1 - (z - 51) / 6));
    vfill(m, 4.2, 5.2, 51, 5.8, 6.8, 55, '#ffe08a', M_GLOW, (x, y, z) => Math.hypot(x - 5, y - 6) < 0.8 * (1 - (z - 51) / 5));
    bannersV(m, 'refinery');
    tsFlood(m, 23, 34, 14); tsFlood(m, 48, 34, 14);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3.5, 0.85, '#6a5d4a');
  },
  // Soviet Radar Dome (our own design, monumental style): a concrete command block with window bands and a red hammer-and-sickle
  // panel; the radar dish turns on its pedestal at (22, 28) on top (models.js SPINNERS dome: pivot at 18); a banded lattice mast.
  dome_soviets(pal, cameo) {
    const m = new VModel(-2, -2, 50, 50, 50);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, red, gold, goldD, iron } = K;
    tsPlinth(m, 0, 0, 48, 48, 1);
    block(4, 12, 44, 44, 12);
    winsS(5, 26, 44, [4]); winsE(14, 43, 44, [4]);
    vfill(m, 29, 44, 3, 41, 44.8, 10, red, M_METAL);
    vfill(m, 28.7, 44, 2.7, 41.3, 44.5, 10.3, goldD, M_METAL, (x, y, z) => x < 29 || x > 41 || z < 3 || z > 10);
    vpaint(m, 29, 44.5, 3, 41, 45, 10, (x, y, z) => (hammerSickle(x - 35, z - 6.5, 3) ? gold : undefined), true);
    vcyl(m, 'z', 12, 16.5, 22, 28, 4.2, K.conc, M_ROUGH);
    vcyl(m, 'z', 16.5, 18, 22, 28, 3, '#5a6062', M_METAL);
    vpaint(m, 17, 23, 15, 27, 33, 16.5, () => red, true);
    if (cameo) radarDish(m, 22, 28, 18);
    latticeV(m, 38, 16, 13, 42, '#7d8284');
    m.paint(37, 15, 13, 42, 20, 42, (x, y, z) => (Math.floor(z / 4) % 2 ? red : '#e8e4da'));
    vfill(m, 38.6, 16.6, 42, 39.6, 17.6, 43, '#ff3a28', M_GLOW);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.85, '#6a5d4a');
  },
  // Soviet Outpost (our own design): a squat concrete command post ringed with sandbags, a red hammer-and-sickle panel, a radio
  // mast with a beacon, the flag pole at (38, 10) (art.js drawFlag), ammo crates.
  outpost_soviets(pal) {
    const m = new VModel(-2, -2, 50, 50, 32);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, red, gold, goldD } = K;
    tsPlinth(m, 0, 0, 48, 48, 1);
    tsSandbags(m, 2, 2, 46, 46, 3, true);
    block(10, 14, 34, 34, 11);
    winsS(11, 20, 34, [4]); winsE(16, 33, 34, [4]);
    vfill(m, 22, 34, 3, 32, 34.8, 9.5, red, M_METAL);
    vfill(m, 21.7, 34, 2.7, 32.3, 34.5, 9.8, goldD, M_METAL, (x, y, z) => x < 22 || x > 32 || z < 3 || z > 9.5);
    vpaint(m, 22, 34.5, 3, 32, 35, 9.5, (x, y, z) => (hammerSickle(x - 27, z - 6.2, 2.8) ? gold : undefined), true);
    latticeV(m, 13, 16, 12, 27, '#7d8284');
    vfill(m, 13.6, 16.6, 27, 14.6, 17.6, 28, '#ff3a28', M_GLOW);
    m.line(38, 10, 1, 38, 10, 24, C.steel, M_METAL);
    for (const [x, y] of [[40, 34], [6, 38]]) { vfill(m, x, y, 1, x + 4, y + 3, 4, '#4f5634', M_ROUGH); vfill(m, x, y + 2.95, 1.6, x + 4, y + 3.05, 2, '#2c301e', M_ROUGH); }
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.85, '#6a5d4a');
  },
  // Soviet Service Depot (our own design): a repair hall with a wide door to the pad in front (x 24-48, y 38-40, up to 15), a red
  // gantry crane over the door, a parts store, a fuel tank and a control booth; red bands and a hammer-and-sickle panel.
  depot_soviets(pal) {
    const m = new VModel(-2, -2, 74, 50, 38);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, red, redD, gold, goldD, iron, conc } = K;
    tsPlinth(m, 0, 0, 72, 48, 1);
    block(14, 4, 58, 40, 18);
    winsE(8, 37, 58, [4, 10]);
    m.clear(24, 38, 1, 48, 41, 15);
    vfill(m, 24, 38, 1, 48, 38.6, 15, '#2a2826', M_MATTE);
    vpaint(m, 24, 37.9, 1, 48, 38.7, 15, (x, y, z) => ((z % 1.5) < 0.2 ? '#3a3834' : undefined), true);
    tsHazard(m, 21, 38, 1, 24, 41, 16); tsHazard(m, 48, 38, 1, 51, 41, 16);
    vfill(m, 26, 40, 15.4, 46, 40.8, 17.6, red, M_METAL);
    vpaint(m, 26, 40.4, 15.4, 46, 41, 17.6, (x, y, z) => (hammerSickle(x - 36, z - 16.5, 1.1) ? gold : undefined), true);
    for (const x of [18, 54]) vfill(m, x, 40, 1, x + 2, 42, 28, iron, M_METAL);
    vfill(m, 18, 40, 28, 56, 43, 30, red, M_METAL);
    vpaint(m, 18, 40, 28, 56, 43.1, 30, (x, y, z) => (((x + z) % 1.6) < 0.25 ? redD : undefined), true);
    vfill(m, 35.5, 41, 22, 36.5, 42, 28, '#1a1a18', M_METAL); vfill(m, 34, 40, 20, 38, 43, 22, '#8a8f91', M_METAL);
    block(2, 4, 12, 20, 9);
    for (const [x, y] of [[3, 24], [3, 31], [8, 27]]) { vfill(m, x, y, 1, x + 4, y + 4, 5, '#4f5634', M_ROUGH); vfill(m, x, y + 3.95, 2, x + 4, y + 4.05, 2.4, '#2c301e', M_ROUGH); }
    vcyl(m, 'z', 1, 14, 65, 12, 5, '#9aa0a2', M_METAL);
    vpaint(m, 59, 6, 1, 71, 18, 14, (x, y, z) => (z > 9 && z < 11 ? red : (z % 3) < 0.2 ? '#7a8082' : undefined), true);
    block(62, 26, 70, 40, 12);
    vfill(m, 63, 39.6, 6, 69, 40.3, 9, K.lit, M_GLOW);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3.5, 0.85, '#6a5d4a');
  },
  // Soviet Airfield (our own design): the apron with its markings and the four parking stands (world.js AIRFIELD_SPOTS) left
  // open; on the west side a control tower (sovKit block with a glazed cab, a red hammer-and-sickle panel, a beacon mast) and a
  // hardened aircraft shelter of ribbed concrete with a red band and a gold star over its doors.
  airfield_soviets(pal) {
    const m = new VModel(-2, -2, 98, 74, 40);
    const K = sovKit(m, pal), { block, winsS, winsE, hammerSickle, star5, red, gold, goldD, iron, conc, concD, concL } = K;
    m.box(0, 0, 0, 96, 72, 1, '#5a5a54', M_ROUGH);
    m.paintTop(0, 0, 96, 72, (x, y) => airfieldMarks(x, y, true));
    block(2, 2, 20, 22, 17);
    vfill(m, 3, 3, 17, 19, 21, 22.5, '#2a3a46', M_GLASS);
    vpaint(m, 2.9, 2.9, 17, 19.1, 21.1, 22.5, (x, y, z) => (((x + y) % 2.4) < 0.3 || z > 22 ? '#3a3f41' : z > 20 ? '#6f93a6' : undefined), true);
    vfill(m, 2, 2, 22.5, 20, 22, 23.5, concL, M_ROUGH);
    vfill(m, 6, 22, 5, 16, 22.8, 14, red, M_METAL);
    vpaint(m, 6, 22.4, 5, 16, 23, 14, (x, y, z) => (hammerSickle(x - 11, z - 9.5, 3.6) ? gold : undefined), true);
    vcyl(m, 'z', 23.5, 32, 5, 5, 0.2, iron, M_METAL); vfill(m, 4.6, 4.6, 32, 5.4, 5.4, 32.5, '#ff3a28', M_GLOW);
    for (let y = 28; y < 68; y += 0.5) {   // the shelter: a ribbed concrete vault
      const h = Math.sqrt(Math.max(0, 400 - (y + 0.25 - 48) ** 2)) * 0.8;
      if (h > 0.4) vfill(m, 2, y, 1, 24, y + 0.5, 1 + h, conc, M_ROUGH);
    }
    vpaint(m, 1.5, 27.5, 1, 24.5, 68.5, 18, (x, y, z) => (((y + 20) % 2) < 0.3 ? concD : z > 12 && z < 13.6 ? red : undefined), true);
    vfill(m, 23, 34, 1, 24.2, 62, 11, '#2a2c2e', M_METAL);
    vpaint(m, 22.9, 34, 1, 24.3, 62, 11, (x, y, z) => (((y - 34) % 3.5) < 0.3 ? '#4a4e50' : undefined), true);
    vfill(m, 24, 44, 11.6, 24.8, 52, 17, red, M_METAL);
    vpaint(m, 24.3, 44, 11.6, 25, 52, 17, (x, y, z) => (star5(y - 48, z - 14.3, 2.2) ? gold : undefined), true);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 2.5, 0.75, '#6a5d4a');
  },
  // Soviet Tech Center (branch claude/ra2-models): the grand institute (models.js SOVIET.tech) with the monumental set's mark: a
  // red pediment over the portico bearing a gold hammer and sickle, red bands on the two towers, beacons.
  tech_soviets(pal) {
    const m = SOVIET.tech(pal);
    const K = sovKit(m, pal), { hammerSickle, red, redD, gold, goldD } = K;
    vfill(m, 28, 64.5, 17, 44, 67.5, 24, red, M_METAL, (x, y, z) => z - 17 < 7 - Math.abs(x - 36) * 0.85);
    vfill(m, 27.6, 64.2, 16.8, 44.4, 67.2, 17.4, goldD, M_METAL);
    vpaint(m, 28, 67, 17, 44, 67.8, 24, (x, y, z) => (hammerSickle(x - 36, z - 19.6, 2.4) ? gold : undefined), true);
    for (const x0 of [5, 51]) vpaint(m, x0 - 0.2, 7.8, 27, x0 + 16.2, 34.2, 29.2, (x, y, z, c, mt) => (mt === M_GLASS ? undefined : z < 27.6 ? redD : red), true);
    for (const x of [13, 59]) { vfill(m, x - 0.4, 20, 35, x + 0.4, 21, 38, '#3a3f41', M_METAL); vfill(m, x - 0.4, 20, 38, x + 0.4, 21, 38.6, '#ff3a28', M_GLOW); }
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.6, '#6a5d4a');
  },
  // Soviet Helicopter Base (branch claude/ra2-models): the four pads as before (models.js helipad, soviets: pads centred at 24 and
  // 72), and in the middle a monumental control post: a concrete block with a glazed cab, a red hammer-and-sickle panel, a mast.
  helipad_soviets(pal) {
    const m = STRUCTURES_SHARED.helipad(pal, 'soviets');
    const K = sovKit(m, pal), { block, hammerSickle, red, gold, goldD, iron } = K;
    m.clear(40, 40, 1, 56, 56, 40);
    block(40, 40, 56, 56, 12);
    vfill(m, 41, 41, 12, 55, 55, 16, '#2a3a46', M_GLASS);
    vpaint(m, 40.9, 40.9, 12, 55.1, 55.1, 16, (x, y, z) => (((x + y) % 2.4) < 0.3 || z > 15.5 ? '#3a3f41' : z > 14.4 ? '#6f93a6' : undefined), true);
    vfill(m, 40, 40, 16, 56, 56, 17, K.concL, M_ROUGH);
    vfill(m, 43, 56, 3, 53, 56.8, 10.5, red, M_METAL);
    vpaint(m, 43, 56.4, 3, 53, 57, 10.5, (x, y, z) => (hammerSickle(x - 48, z - 6.8, 2.9) ? gold : undefined), true);
    vcyl(m, 'z', 17, 26, 44, 44, 0.22, iron, M_METAL); vfill(m, 43.6, 43.6, 26, 44.4, 44.4, 26.5, '#ff3a28', M_GLOW);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 2.5, 0.7, '#6a5d4a');
  },
  // Soviet Tesla Coil (our own design): a concrete plinth with red bands and a hammer-and-sickle plaque, insulated legs, and the coil
  // tower: a steel column wound with copper rings, widening discs, a glowing sphere at the bolt's point (world.js: (12, 35) at 50).
  tesla_soviets(pal) {
    const m = new VModel(-2, -2, 26, 50, 58);
    const K = sovKit(m, pal), { hammerSickle, red, redD, gold, conc, concD, concL, iron } = K;
    tsPlinth(m, 0, 0, 24, 48, 1);
    vfill(m, 3, 26, 1, 21, 44, 6, conc, M_ROUGH, (x, y, z) => Math.abs(x - 12) < 9 - (z - 1) * 0.4 && Math.abs(y - 35) < 9 - (z - 1) * 0.4);
    vpaint(m, 2.5, 25.5, 1, 21.5, 44.5, 6, (x, y, z) => (z > 4 && z < 5 ? red : (z % 1.6) < 0.15 ? concD : undefined), true);
    for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {   // insulated legs to the column
      for (let t = 0; t <= 1; t += 0.05) { const x = 12 + dx * (1 - t * 0.7), y = 35 + dy * (1 - t * 0.7), z = 6 + t * 12; vfill(m, x - 0.5, y - 0.5, z - 0.5, x + 0.5, y + 0.5, z + 0.5, iron, M_METAL); }
      vcyl(m, 'z', 6, 8, 12 + dx, 35 + dy, 0.8, '#d8d2c2', M_MATTE);
    }
    vcyl(m, 'z', 6, 46, 12, 35, 1.6, '#4a4e52', M_METAL);
    for (let z = 10; z < 44; z += 1.3) vcyl(m, 'z', z, z + 0.55, 12, 35, 2.4 + (z - 10) * 0.03, '#b8743e', M_METAL);   // copper windings
    for (const [z, r] of [[18, 4.2], [30, 5], [42, 5.8]]) { vcyl(m, 'z', z, z + 0.7, 12, 35, r, '#8a9092', M_METAL); vcyl(m, 'z', z + 0.7, z + 1, 12, 35, r - 0.5, '#5a6062', M_METAL); }
    vfill(m, 8.6, 31.6, 46.4, 15.4, 38.4, 53.6, '#bfe6ff', M_GLOW, (x, y, z) => (x - 12) ** 2 + (y - 35) ** 2 + (z - 50) ** 2 < 3.3 * 3.3);
    vfill(m, 9.6, 32.6, 47.4, 14.4, 37.4, 52.6, '#f0fbff', M_GLOW, (x, y, z) => (x - 12) ** 2 + (y - 35) ** 2 + (z - 50) ** 2 < 2.2 * 2.2);
    // behind the coil (the footprint's back cell, owner: "come up with your own design"): its capacitor bank. Three tall
    // glass-cased capacitors with glowing blue cores in a red-banded steel cradle, capped, cabled down into the coil's plinth.
    vfill(m, 3, 3, 1, 21, 21, 2.6, concD, M_ROUGH);
    vfill(m, 4, 4, 2.6, 20, 20, 4.2, conc, M_ROUGH);
    vpaint(m, 3.5, 3.5, 2.6, 20.5, 20.5, 4.2, (x, y, z) => (z > 3.4 ? red : undefined), true);
    for (const [cx, cy] of [[7.5, 9], [16.5, 9], [12, 15.5]]) {
      vcyl(m, 'z', 4.2, 5.2, cx, cy, 2.6, '#4a4e52', M_METAL);                                   // its base
      vcyl(m, 'z', 5.2, 16, cx, cy, 1.6, '#8fdcff', M_GLOW);                                     // the glowing core
      vcyl(m, 'z', 5.2, 16, cx, cy, 0.8, '#e6f8ff', M_GLOW);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, x = cx + Math.cos(a) * 2.05, y = cy + Math.sin(a) * 2.05; vfill(m, x - 0.22, y - 0.22, 5.2, x + 0.22, y + 0.22, 16, '#3a3f41', M_METAL); }   // an open steel cage
      for (const z of [7.5, 10.5, 13.5]) vfill(m, cx - 2.3, cy - 2.3, z, cx + 2.3, cy + 2.3, z + 0.35, '#3a3f41', M_METAL, (x, y) => { const d = Math.hypot(x - cx, y - cy); return d > 1.85 && d < 2.3; });   // its hoops
      vcyl(m, 'z', 16, 17, cx, cy, 2.4, '#5a6062', M_METAL);                                     // cap
      vcyl(m, 'z', 17, 18.4, cx, cy, 0.5, '#d8d2c2', M_MATTE);                                   // insulator
      for (let z = 17.3; z < 18.3; z += 0.35) vcyl(m, 'z', z, z + 0.14, cx, cy, 0.8, '#c4bca8', M_MATTE);
    }
    for (const [cx, cy] of [[7.5, 9], [16.5, 9], [12, 15.5]]) {   // heavy cables from each cap, arcing down to the coil's plinth
      for (let t = 0; t <= 1; t += 0.025) {
        const x = cx + (12 - cx) * t, y = cy + (27 - cy) * t, z = 18.4 + (6 - 18.4) * t + Math.sin(t * Math.PI) * 2.2;
        vfill(m, x - 0.35, y - 0.35, z - 0.35, x + 0.35, y + 0.35, z + 0.35, '#1e1e1c', M_ROUGH);
      }
    }
    vfill(m, 4, 4, 4.2, 4.6, 20, 10, iron, M_METAL); vfill(m, 19.4, 4, 4.2, 20, 20, 10, iron, M_METAL);   // the cradle's frame
    vfill(m, 4, 4, 9.6, 20, 4.6, 10, iron, M_METAL); vfill(m, 4, 19.4, 9.6, 20, 20, 10, iron, M_METAL);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.8, '#6a5d4a');
  },
  // Soviet Flame Tower (our own design; redone at the owner's request): a round armoured concrete tower with a flared base, firing
  // slits and red bands, up to an armoured collar under the head's ring at (12, 13) and 25 (models.js HEADS ftur); two
  // pressurised fuel tanks on legs behind it, their fuel lines spiralling up the tower to the collar; hazard bands at the foot, a
  // ladder, a hammer-and-sickle plaque, a pressure gauge cabinet.
  ftur_soviets(pal) {
    const m = new VModel(-2, -2, 26, 26, 28);
    const K = sovKit(m, pal), { hammerSickle, red, redD, gold, conc, concD, concL, iron } = K;
    tsPlinth(m, 0, 0, 24, 24, 1);
    const R = (z) => (z < 4 ? 7.2 - z * 0.45 : 5.4 + Math.max(0, z - 21) * 0.15);   // flared base, a slightly wider collar
    vfill(m, 4, 5, 1, 20, 21, 25, conc, M_ROUGH, (x, y, z) => Math.hypot(x - 12, y - 13) < R(z));
    vpaint(m, 4, 5, 1, 20, 21, 25, (x, y, z) => {
      if (z < 2.4) return (((Math.atan2(y - 13, x - 12) + 7) * 4) % 2) < 1 ? TSC.hazard : TSC.black;
      if ((z > 9 && z < 10.4) || (z > 20.6 && z < 22.4)) return red;
      if (z > 22.4) return '#5a6062';                                                         // the armoured collar
      if (z > 13 && z < 15 && (((Math.atan2(y - 13, x - 12) + 7) * 6 / Math.PI) % 1) < 0.22) return '#141414';   // firing slits
      return (z % 2.2) < 0.15 ? concD : hash3(Math.floor(x * 3), Math.floor(y * 3), Math.floor(z * 3)) > 0.88 ? concL : undefined;
    }, true);
    vrivets(m, 6.4, 13, 23.6, 17.6, 13, 23.6, 1.4, '#8a9092', 0.18);
    for (const [cx, cy] of [[5, 4], [19, 4]]) {   // two fuel tanks on legs, behind the tower
      vfill(m, cx - 3.4, cy - 3.4, 4, cx + 3.4, cy + 3.4, 11, '#8a7a44', M_METAL, (x, y, z) => (x - cx) ** 2 + (y - cy) ** 2 + ((z - 7.5) * 0.95) ** 2 < 3.3 ** 2);
      vpaint(m, cx - 3.5, cy - 3.5, 4, cx + 3.5, cy + 3.5, 11, (x, y, z) => (Math.abs(z - 7.5) < 0.35 ? red : Math.abs(z - 7.5) < 0.7 ? redD : undefined), true);
      for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) vfill(m, cx + dx - 0.25, cy + dy - 0.25, 1, cx + dx + 0.25, cy + dy + 0.25, 5.4, iron, M_METAL);
      vcyl(m, 'z', 10.8, 11.6, cx, cy, 0.6, iron, M_METAL);
      // its fuel line: across to the tower, then spiralling up to the collar
      for (let t = 0; t <= 1; t += 0.01) {
        const a0 = Math.atan2(cy - 13, cx - 12), a = a0 + t * Math.PI * 1.2 * (cx < 12 ? 1 : -1), r = 6.2 + 0.4 * Math.max(0, 1 - t * 4);
        const x = 12 + Math.cos(a) * r, y = 13 + Math.sin(a) * r, z = 6 + t * 16.5;
        vfill(m, x - 0.32, y - 0.32, z - 0.32, x + 0.32, y + 0.32, z + 0.32, '#3d4244', M_METAL);
      }
    }
    for (let z = 2.4; z < 22; z += 0.9) vfill(m, 17.6, 12.4, z, 18.2, 13.6, z + 0.18, '#9aa0a2', M_METAL);   // ladder rungs
    vfill(m, 17.7, 12.3, 2.4, 17.9, 12.5, 22.4, '#9aa0a2', M_METAL); vfill(m, 17.7, 13.5, 2.4, 17.9, 13.7, 22.4, '#9aa0a2', M_METAL);
    vfill(m, 18.5, 18.5, 1, 21.5, 21, 5, '#5a6062', M_METAL);                                             // gauge cabinet
    vcyl(m, 'y', 20.9, 21.2, 20, 3.6, 0.7, '#e8e4da', M_MATTE); vfill(m, 19.9, 21.1, 3.5, 20.6, 21.3, 3.7, red, M_MATTE);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3, 0.8, '#6a5d4a');
  },
  // Soviet SAM Site (our own design): a sunken concrete revetment for the launcher at (24, 12), height 3 (models.js HEADS sam), its
  // walls banded red, sandbags round the rim, a radar on a mast, a missile reload rack.
  sam_soviets(pal) {
    const m = new VModel(-2, -2, 50, 26, 20);
    const K = sovKit(m, pal), { hammerSickle, red, gold, conc, concD, concL, iron } = K;
    tsPlinth(m, 0, 0, 48, 24, 1);
    vfill(m, 14, 2, 1, 34, 22, 4, conc, M_ROUGH, (x, y, z) => Math.hypot(x - 24, (y - 12) * 1) > 7.5);
    vpaint(m, 13.5, 1.5, 1, 34.5, 22.5, 4, (x, y, z) => (z > 2.8 ? red : undefined), true);
    vfill(m, 18, 6, 1, 30, 18, 3, concD, M_ROUGH, (x, y) => Math.hypot(x - 24, y - 12) < 7.5);
    tsSandbags(m, 13, 1, 35, 23, 2, true);
    vcyl(m, 'z', 1, 14, 6, 6, 0.4, iron, M_METAL);
    vfill(m, 3, 5, 14, 9, 7, 17, '#7d8284', M_METAL, (x, y, z) => Math.abs(z - 15.5) > (Math.abs(x - 6) - 3) * -0.5);
    vfill(m, 5.6, 5.6, 17, 6.4, 6.4, 17.5, '#ff3a28', M_GLOW);
    for (let k = 0; k < 3; k++) { vcyl(m, 'x', 38, 46, 6 + k * 2.2, 2.2, 0.8, '#c8c4b8', M_METAL); vfill(m, 45.5, 5.4 + k * 2.2, 1.4, 46.6, 6.6 + k * 2.2, 3, red, M_METAL); }
    vfill(m, 4, 16, 1, 10, 22, 5, conc, M_ROUGH); vpaint(m, 3.9, 15.9, 3.6, 10.1, 22.1, 4.4, () => red, true);   // a small ammunition bunker
    vfill(m, 37, 4, 1, 47, 13, 1.4, iron, M_METAL);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 2.5, 0.8, '#6a5d4a');
  },
  // Allied Power Plant: a squat turbine hall with a battered base and a ribbed roof, two fan housings, a tall stack at
  // (38, 12) and a short one at (9, 10) (world.js smoke), and a fenced transformer yard with finned transformers.
  power_allies(pal) {
    const m = new VModel(-2, -2, 50, 50, 46);
    tsPlinth(m, 0, 0, 48, 48, 2);
    tsBatter(m, 3, 18, 30, 44, 2, 4, 2);
    tsConc(m, 3, 18, 6, 30, 44, 17);
    tsBand(m, 3, 18, 30, 44, 13, 16, pal);
    tsWinY(m, 5, 28, 43, 8, 11, 4);
    m.clear(13, 42, 2, 18, 44, 10); m.box(13, 43, 2, 18, 44, 10, TSC.steelD, M_METAL);   // door
    tsHazard(m, 12, 43, 2, 13, 44, 10); tsHazard(m, 18, 43, 2, 19, 44, 10);
    m.box(2, 17, 17, 31, 45, 18, TSC.concD, M_ROUGH);
    for (let i = 0; i < 4; i++) tsRibbed(m, 3 + i, 18, 18 + i, 30 - i, 44, 19 + i, TSC.steel, 'y');   // low ribbed roof
    tsFan(m, 10, 31, 22, 3.5); tsFan(m, 22, 31, 22, 3.5);
    tsPipeY(m, 6, 18, 16, 12, 1.4);                                                      // flue to the small stack's base
    // Stacks: concrete, banded near the top, ladders, a dark mouth
    const stack = (x, y, h, r) => {
      tsBatter(m, x - r - 1, y - r - 1, x + r + 1, y + r + 1, 2, 3, 1.5);
      for (let z = 5; z < h; z++) m.cylZ(x, y, z, z + 1, r * (1 - 0.12 * (z - 5) / (h - 5)), z % 6 === 0 ? TSC.concD : TSC.conc, M_ROUGH);
      m.cylZ(x, y, h - 8, h - 6, r * 0.9 + 0.5, pal.main, M_METAL);
      m.cylZ(x, y, h - 2, h, r * 0.88 + 0.4, TSC.steelD, M_METAL);
      m.cylZ(x, y, h - 2, h, r * 0.88 - 1, null);
      m.cylZ(x, y, h - 3, h - 2, r * 0.88 - 1, TSC.black, M_ROUGH);
      for (let z = 6; z < h - 3; z++) if (z % 2 === 0) m.set(Math.round(x + r * 0.85), y, z, TSC.steelL, M_METAL);
    };
    stack(38, 12, 43, 4.4); stack(9, 10, 31, 3.2);
    tsPipeX(m, 13, 34, 12, 8, 1.5);
    // Transformer yard: two finned boxes, insulators, a fence
    for (const [x, y] of [[33, 26], [33, 36]]) {
      tsPlate(m, x, y, 2, x + 10, y + 7, 9, TSC.olive);
      m.paint(x, y, 2, x + 10, y + 7, 9, (xx, yy, z) => (yy === y + 6 && xx % 2 ? TSC.oliveD : undefined));
      for (const dx of [2, 5, 8]) { m.line(x + dx, y + 3, 9, x + dx, y + 3, 13, TSC.paint, M_MATTE); m.set(x + dx, y + 3, 13, TSC.steelL, M_METAL); }
    }
    for (let x = 31; x < 47; x++) for (const y of [24, 46]) { m.set(x, y, 2, TSC.steelD, M_METAL); if (x % 3 === 0) m.box(x, y, 2, x + 1, y + 1, 7, TSC.steelD, M_METAL); m.set(x, y, 6, TSC.steelD, M_METAL); }
    for (let y = 24; y < 47; y++) { m.set(46, y, 2, TSC.steelD, M_METAL); if (y % 3 === 0) m.box(46, y, 2, 47, y + 1, 7, TSC.steelD, M_METAL); m.set(46, y, 6, TSC.steelD, M_METAL); }
    m.line(38, 29, 13, 28, 30, 18, TSC.black); m.line(38, 39, 13, 28, 38, 18, TSC.black);    // cables to the hall
    tsFlood(m, 4, 43, 13);
    return tsWeather(m);
  },
  // Allied Ore Refinery: a heavy processing hall (battered concrete, ribbed roof, team band) with the truck bay open to
  // the south, a big riveted storage silo in a steel cradle, two steel stacks at the old places (56, 10) and (67, 19),
  // a hopper and conveyor over the ore heap, pipe racks.
  refinery_allies(pal) {
    const m = new VModel(-2, -2, 74, 50, 56);
    tsPlinth(m, 0, 0, 72, 48, 2);
    // Stacks: riveted steel, rust at the foot, team band, platform rings, guy lines
    const stack = (x, y, h, r) => {
      tsPlate(m, x - r - 2, y - r - 2, 2, x + r + 2, y + r + 2, 6, TSC.concD);
      for (let z = 6; z < h; z++) m.cylZ(x, y, z, z + 1, r, z % 5 === 0 ? TSC.steelD : z < 14 ? tsMix(TSC.steel, TSC.rust, 0.5) : TSC.steel, M_METAL);
      m.cylZ(x, y, h - 9, h - 6, r + 0.4, pal.main, M_METAL);
      m.cylZ(x, y, 24, 25, r + 2, TSC.steelD, M_METAL);
      m.cylZ(x, y, h - 1, h, r + 0.5, TSC.black, M_METAL); m.cylZ(x, y, h - 1, h, r - 1, null);
    };
    stack(56, 10, 50, 3.6); stack(67, 19, 45, 3.2);
    // Silo in a cradle
    m.cylZ(22, 13, 2, 8, 10, TSC.concD, M_ROUGH);
    for (let z = 8; z < 34; z++) m.cylZ(22, 13, z, z + 1, 9, z % 6 === 0 ? TSC.steelD : TSC.steel, M_METAL);
    m.ellipsoid(22, 13, 34, 9, 9, 4, TSC.steel, M_METAL);
    m.paint(13, 4, 8, 32, 23, 34, (x, y, z) => (Math.abs(Math.atan2(y - 13, x - 22) * 6 % 1) < 0.08 ? TSC.steelD : undefined));
    m.cylZ(22, 13, 26, 29, 9.4, pal.main, M_METAL);
    for (const [dx, dy] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) m.box(22 + dx - 0.5, 13 + dy - 0.5, 2, 22 + dx + 1, 13 + dy + 1, 30, TSC.steelD, M_METAL);
    m.cylZ(22, 13, 37, 40, 2, TSC.steelD, M_METAL); tsMast(m, 22, 13, 40, 48);
    tsLadder(m, 31, 12, 8, 34, 'x');
    // Pipe rack from the silo to the stacks
    for (const x of [34, 44]) m.box(x, 9, 2, x + 1, 11, 12, TSC.steelD, M_METAL);
    tsPipeX(m, 30, 54, 10, 12, 1.4); tsPipeX(m, 30, 66, 13, 9, 1.2);
    tsPipeY(m, 13, 21, 64, 9, 1.2);
    // Processing hall at the front
    tsBatter(m, 3, 25, 53, 44, 2, 4, 2);
    tsConc(m, 3, 25, 6, 53, 44, 15);
    tsBand(m, 3, 25, 53, 44, 11, 14, pal);
    m.box(2, 24, 15, 54, 45, 16, TSC.concD, M_ROUGH);
    for (let i = 0; i < 4; i++) tsRibbed(m, 4, 26 + i, 16 + i, 52, 43 - i, 17 + i, TSC.steel, 'x');
    tsWinY(m, 4, 22, 43, 7, 10, 4); tsWinY(m, 47, 53, 43, 7, 10, 4);
    tsRoofStripes(m, 4, 26, 52, 44, pal, 2, 1, true);
    tsVent(m, 8, 30, 20, 5, 4, 2); tsFan(m, 44, 34, 20, 3);
    // Truck bay (x 24-44), open to the south
    m.clear(24, 40, 2, 44, 46, 12);
    m.box(24, 40, 2, 44, 41, 12, TSC.black, M_MATTE);
    m.box(24, 41, 1, 44, 46, 2, TSC.padD, M_ROUGH);
    tsHazard(m, 22, 42, 2, 24, 46, 13); tsHazard(m, 44, 42, 2, 46, 46, 13);
    tsPlate(m, 21, 42, 12, 47, 46, 15, TSC.steelD);
    m.box(23, 45, 1, 45, 48, 2, TSC.hazard, M_MATTE);
    m.paint(23, 45, 1, 45, 48, 2, (x) => ((x >> 1) % 2 ? TSC.black : undefined));
    // Hopper and conveyor over the ore heap
    m.ellipsoid(62, 38, 2, 8, 7, 6, '#b48a1c', M_ROUGH);
    m.paintTop(54, 31, 70, 45, (x, y) => (hash3(x, y, 21) > 0.7 ? '#d2a62a' : hash3(x, y, 22) < 0.3 ? '#7a5c10' : undefined));
    for (const [x, y] of [[56, 28], [66, 28]]) m.box(x, y, 2, x + 1, y + 1, 18, TSC.steelD, M_METAL);
    tsPlate(m, 55, 25, 16, 68, 31, 22, TSC.olive);
    for (let i = 0; i < 4; i++) m.box(57 + i, 31, 15 - i * 2, 66 - i, 32, 17 - i * 2, TSC.olive, M_METAL);
    m.line(55, 28, 19, 53, 30, 16, TSC.steelD, M_METAL); m.line(55, 27, 19, 53, 29, 16, TSC.steelD, M_METAL);
    m.box(3, 46, 2, 4, 47, 22, C.steel, M_METAL);   // flag pole (art.js FLAG_SPOTS)
    tsFlood(m, 4, 43, 13);
    return tsWeather(m);
  },
  // Allied Barracks: a squat, half-sunk concrete blockhouse with a hipped armour roof, firing slits, a heavy door with a
  // team-colour plate, a sandbagged parade yard in front, vents, an antenna and the flag pole at (44, 3).
  barracks_allies(pal) {
    const m = new VModel(-2, -2, 54, 50, 34);
    tsPlinth(m, 0, 0, 48, 48, 1);
    tsSandbags(m, 2, 36, 46, 47, 3, true);
    m.clear(20, 43, 0, 28, 47, 4); m.box(20, 43, 0, 28, 47, 1, TSC.pad, M_ROUGH);
    tsBatter(m, 5, 6, 43, 34, 1, 6, 3);
    tsConc(m, 5, 6, 7, 43, 34, 15);
    tsBand(m, 5, 6, 43, 34, 12, 15, pal);
    m.box(4, 5, 15, 44, 35, 16, TSC.concD, M_ROUGH);
    tsHipRoof(m, 5, 6, 43, 34, 16, 6, TSC.steel);
    tsWinY(m, 7, 18, 33, 9, 10, 4); tsWinY(m, 31, 42, 33, 9, 10, 4); tsWinX(m, 42, 9, 31, 9, 10, 4);
    // the door: a porch block sticking out, a steel door, the team plate over it
    tsConc(m, 18, 33, 1, 30, 37, 13);
    m.box(17, 32, 13, 31, 38, 14, TSC.concD, M_ROUGH);
    m.box(21, 36, 1, 27, 37, 10, TSC.steelD, M_METAL);
    m.paint(21, 36, 1, 27, 37, 10, (x, y, z) => (z % 3 === 0 || x === 24 ? TSC.black : undefined));
    m.box(20, 36, 10, 28, 37, 12, pal.main, M_METAL);
    tsFlood(m, 18, 37, 11); tsFlood(m, 29, 37, 11);
    tsVent(m, 12, 12, 19, 4, 4, 2); tsVent(m, 32, 12, 19, 4, 4, 2);
    tsMast(m, 10, 9, 16, 30);
    m.box(44, 3, 1, 45, 4, 30, C.steel, M_METAL);   // flag pole (art.js FLAG_SPOTS)
    for (const [x, y] of [[4, 40], [40, 39]]) tsPlate(m, x, y, 1, x + 4, y + 3, 4, TSC.olive);   // crates
    return tsWeather(m);
  },
  // Soviet Barracks, our own design (owner, 2026-11-28, after several tries: "Redo it with your own design"): a military academy
  // in a monumental style: symmetrical, light concrete, flat roofs behind parapets. A stepped tower over the entrance crowned by
  // a gold star, a gold hammer and sickle on a red panel on its front (owner: "Needs a hammer and sickle"); two-storey wings either side with pilasters and bands of windows (some lit); a rear block; red bands under
  // the parapets and red banners on the tower; a recessed portal up a flight of steps (the door at the old place: x 19-29,
  // y 42-44, z 1-10), a gold star plate over it, lamp posts at the steps. Banner rods at the old place (y 43, z 16).
  barracks_soviets(pal) {
    const m = new VModel(-2, -2, 54, 50, 54);
    const K = sovKit(m, pal), { conc, concD, concL, base, joint, red, redD, gold, goldD, glass, lit, iron, hammerSickle, star5, block, winsS, winsE } = K;
    tsPlinth(m, 0, 0, 48, 48, 1);
    block(7, 4, 41, 14, 20);                     // the rear block, taller
    block(3, 13, 19, 41, 15);                    // west wing
    block(29, 13, 45, 41, 15);                   // east wing
    winsS(4.5, 18.5, 41, [4, 9]); winsS(30.5, 44.5, 41, [4, 9]);
    winsE(15, 40.5, 45, [4, 9]);
    winsS(20, 28, 14, [10, 14.5]);
    // the tower over the entrance: stepped, red banners on its front, a gold star on top
    block(17, 26, 31, 42, 28);
    vfill(m, 18.4, 27.4, 29, 29.6, 40.6, 33, conc, M_ROUGH); vfill(m, 18, 27, 33, 30, 41, 34, concL, M_ROUGH);
    vpaint(m, 18.3, 27.3, 29, 29.7, 40.7, 33, (x, y, z) => (z < 29.4 ? redD : z > 31.4 && z < 32.4 ? red : undefined), true);
    vfill(m, 20.5, 30.5, 34, 27.5, 37.5, 37, conc, M_ROUGH); vfill(m, 20.1, 30.1, 37, 27.9, 37.9, 37.8, concL, M_ROUGH);
    vcyl(m, 'z', 37.8, 40, 24, 34, 0.5, goldD, M_METAL);
    vfill(m, 21, 33.6, 40, 27, 34.4, 46, gold, M_METAL, (x, y, z) => star5(x - 24, z - 43, 3));        // the standing star
    vfill(m, 21, 33.5, 40, 27, 34.5, 46, goldD, M_METAL, (x, y, z) => star5(x - 24, z - 43, 3.25) && !star5(x - 24, z - 43, 3));
    for (const x of [18.6, 27.4]) {   // red banners hanging down the tower's front, a gold star on each
      vfill(m, x, 41.9, 11, x + 2.2, 42.5, 25.5, red, M_MATTE, (xx, y, z) => z > 11.6 || Math.abs(xx - x - 1) > (11.6 - z) * 1.6);
      vpaint(m, x, 42.3, 11, x + 2, 42.7, 22.5, (xx, y, z) => (hammerSickle(xx - x - 1, z - 20, 0.95) ? gold : undefined), true);
    }
    vfill(m, 19.6, 41.6, 17.4, 28.4, 42.5, 25.2, red, M_METAL);                                                    // a red panel with a gold hammer and sickle
    vfill(m, 19.3, 41.6, 17.1, 28.7, 42.3, 25.5, goldD, M_METAL, (x, y, z) => x < 19.6 || x > 28.4 || z < 17.4 || z > 25.2);
    vpaint(m, 19.6, 42.2, 17.4, 28.4, 42.7, 25.2, (x, y, z) => (hammerSickle(x - 24, z - 21.3, 3.7) ? gold : undefined), true);
    // the portal: a deep recess, the door, a gold star plate over it, steps down to the apron, lamp posts
    m.clear(19, 39, 1, 29, 43, 13);
    vfill(m, 19, 39, 1, 29, 39.6, 13, '#2c2a26', M_MATTE);
    vfill(m, 19, 39.4, 2.6, 29, 40.4, 13, concD, M_ROUGH, (x, y, z) => Math.abs(x - 24) > 3.6 || z > 10.4);   // the recess's walls
    vfill(m, 20.4, 40, 2.6, 27.6, 40.6, 10.2, '#5b3a26', M_MATTE);                                            // the door
    vpaint(m, 20.4, 39.9, 2.6, 27.6, 40.7, 10.2, (x, y, z) => (Math.abs(x - 24) < 0.14 || ((z - 2.6) % 1.9) < 0.16 ? '#3e2718' : undefined), true);
    for (const x of [23.1, 24.9]) vfill(m, x - 0.2, 40.5, 6, x + 0.2, 40.8, 6.5, gold, M_METAL);
    vfill(m, 19, 42, 10.4, 29, 43.2, 13, concL, M_ROUGH);                                                       // the lintel
    vfill(m, 21.6, 42.9, 10.6, 26.4, 43.6, 12.8, red, M_METAL);
    vpaint(m, 21.6, 43.3, 10.6, 26.4, 43.8, 12.8, (x, y, z) => (hammerSickle(x - 24, z - 11.7, 1.05) ? gold : undefined), true);
    for (let k = 0; k < 4; k++) vfill(m, 18.5 - k * 0.5, 41.8 + k * 0.9, 1, 29.5 + k * 0.5, 42.8 + k * 0.9, 2.6 - k * 0.4, k % 2 ? concL : conc, M_ROUGH);   // steps
    for (const x of [16.6, 31.4]) {
      vcyl(m, 'z', 1, 7.5, x, 45.5, 0.22, iron, M_METAL);
      vfill(m, x - 0.6, 45, 7.5, x + 0.6, 46, 8.6, lit, M_GLOW);
      vfill(m, x - 0.75, 44.85, 8.6, x + 0.75, 46.15, 8.9, iron, M_METAL);
    }
    bannersV(m, 'barracks');
    // roof clutter on the wings, a flag mast on the rear block
    for (const [x, y] of [[8, 20], [12, 32], [36, 22], [40, 33]]) {
      vfill(m, x - 1.3, y - 1, 15.2, x + 1.3, y + 1, 16.4, '#8d918f', M_METAL);
      vcyl(m, 'z', 16.4, 16.6, x - 0.4, y, 0.65, iron, M_METAL);
    }
    vcyl(m, 'z', 21, 32, 38, 7, 0.2, iron, M_METAL);
    vfill(m, 37.4, 6.4, 31.6, 38.6, 7.6, 32.1, '#ff3a28', M_GLOW);
    m.ra2 = true; m.dressed = true;
    return vweather(m, 3.5, 0.85, '#6a5d4a');
  },
  // Allied War Factory: a big hall with a saw-tooth roof (glazed steps facing south), concrete walls with pilasters,
  // a team band, the big door (x 20-52, art.js rolls it up: factoryDoor) in an armoured frame with hazard jambs, an
  // office annex on the east end, a travelling crane rail and two exhaust stacks on the roof.
  factory_allies(pal) {
    const m = new VModel(-2, -2, 74, 50, 40);
    tsPlinth(m, 0, 0, 72, 48, 2);
    tsBatter(m, 2, 3, 70, 44, 2, 4, 2);
    tsConc(m, 2, 3, 6, 70, 45, 20, TSC.conc, 12);
    for (let x = 2; x < 70; x += 12) tsConc(m, x, 44, 2, x + 2, 46, 21, TSC.concD);        // pilasters
    tsBand(m, 2, 3, 70, 45, 17, 20, pal);
    m.box(1, 2, 20, 71, 46, 21, TSC.concD, M_ROUGH);
    for (let k = 0; k < 4; k++) {                                                          // saw-tooth roof
      const y0 = 4 + k * 10;
      for (let y = y0; y < y0 + 10 && y < 45; y++) tsRibbed(m, 3, y, 21, 69, y + 1, 21 + Math.round((y - y0) * 0.6), '#4f5455', 'x');
      m.box(3, y0 + 9, 23, 69, y0 + 10, 27, TSC.glass, M_GLASS);
      m.paint(3, y0 + 9, 23, 69, y0 + 10, 27, (x, y, z) => (x % 4 === 0 || z === 26 ? TSC.steelD : undefined));
    }
    tsRail(m, 2, 3, 70, 45, 21);
    // the door (x 20-52, y 44-46, z 1-16) in an armoured frame
    m.clear(20, 43, 1, 52, 47, 16);
    m.box(20, 44, 1, 52, 45, 16, '#34342f', M_METAL);
    m.paint(20, 44, 1, 52, 45, 16, (x, y, z) => (z % 2 ? '#26261f' : undefined));
    tsHazard(m, 18, 44, 2, 20, 47, 17); tsHazard(m, 52, 44, 2, 54, 47, 17);
    tsPlate(m, 17, 44, 16, 55, 47, 19, TSC.steelD);
    m.box(26, 46, 16, 46, 47, 18, pal.main, M_METAL);
    m.box(20, 46, 0, 52, 48, 1, TSC.padD, M_ROUGH);
    // office annex, east end
    tsConc(m, 56, 30, 2, 70, 44, 14);
    tsWinY(m, 57, 70, 43, 8, 11, 3); tsWinX(m, 69, 31, 43, 8, 11, 3);
    tsBand(m, 56, 30, 70, 44, 5, 6, pal);
    // stacks and a crane rail on the roof
    for (const [x, y, h] of [[62, 9, 36], [66, 9, 34]]) { tsPipeZ(m, x, y, 24, h, 1.8, TSC.steel); m.cylZ(x, y, h - 1, h, 2.2, TSC.black, M_METAL); }
    tsVent(m, 10, 6, 27, 4, 3, 2); tsVent(m, 40, 16, 27, 4, 3, 2); tsFan(m, 26, 36, 25, 2.5);
    tsLadder(m, 70, 8, 3, 21, 'x');
    tsFlood(m, 3, 45, 17); tsFlood(m, 55, 47, 18);
    return tsWeather(m);
  },
  // Soviet War Factory at Red Alert 2 detail (2026-11-28; owner: "try to get exactly to Red Alert 2's detail"), built with
  // the fine kit (models.js vfill and friends, a quarter pixel in HD graphics). The same massive hall as before (the TS
  // design): precast concrete walls on a brick base course with pilasters, a red band, a corrugated barrel-vault roof
  // (ribs, arched trusses, a glazed ridge, rust, turbine vents, a catwalk), the big door (x 20-52, y 44-46, z 1-16:
  // art.js rolls it up, models.js factoryDoor) in an I-beam frame with fine hazard stripes, lamps and beacons, a star
  // plate over it, banner rods (y 45, z 22), lit factory windows with mullions, a round window in the east gable, a pipe
  // run with valves and a transformer on the east side, two banded stacks (60, 8) and (66, 8), chevrons on the apron.
  factory_soviets(pal) {
    const m = new VModel(-2, -2, 74, 50, 44);
    const conc = '#827e73', concL = '#948f83', concD = '#6a675e', joint = '#55524b', brick = '#7a3b2c', brickL = '#8e4a37', mortar = '#a59d8c';
    const red = pal.main, redD = pal.dark, steel = TSC.steel, steelD = TSC.steelD, steelL = TSC.steelL;
    // the plinth: a concrete apron with kerbs, joints, oil, and chevrons leading out of the door
    tsPlinth(m, 0, 0, 72, 48, 2);
    vpaint(m, 18, 46, 1, 54, 48, 2.1, (x, y) => {
      const c = Math.abs(x - 36) < 15 && ((Math.floor(Math.abs(x - 36) * 0.5 - (y - 46) * 0.9) % 2 + 2) % 2 === 0);
      return c ? (Math.abs(x - 36) < 1.5 ? undefined : TSC.hazard) : undefined;
    }, true);
    // the walls: a brick base course, precast panels above, pilasters, a band in the side's colour, a cornice
    vfill(m, 1.5, 3.5, 2, 70.5, 46.5, 7, brick, M_ROUGH);
    vpaint(m, 1, 3, 2, 71, 47, 7, (x, y, z) => {
      const row = Math.floor((z - 2) / 0.5), off = row % 2 ? 0.5 : 0, u = (x + y + off) % 1;
      if ((z - 2) % 0.5 < 0.13 || u < 0.13) return mortar;
      if (hash3(Math.floor(x + y + off), row, 5) > 0.7) return brickL;
    }, true);
    vfill(m, 2, 4, 7, 70, 46, 22, conc, M_ROUGH);
    vpaint(m, 1, 3, 7, 71, 47, 22, (x, y, z) => {
      const along = Math.abs(y - 46) < 0.3 || Math.abs(y - 4) < 0.3 ? x : y;
      if (Math.abs((z - 7) % 5) < 0.14 || Math.abs((along % 6)) < 0.14) return joint;   // panel joints
      const n = hash3(Math.floor(x * 2), Math.floor(y * 2), Math.floor(z * 2));
      if (n > 0.93) return concL; if (n < 0.05) return concD;
    }, true);
    for (const x of [2, 14, 56, 68]) {
      vfill(m, x, 44, 2, x + 2, 47, 23, concD, M_ROUGH);
      vfill(m, x - 0.25, 43.75, 22.5, x + 2.25, 47.25, 23.5, concL, M_ROUGH);
    }
    for (const y of [4, 16, 28, 40]) vfill(m, 70, y, 2, 71, y + 2, 22.5, concD, M_ROUGH);   // east-side pilasters
    vfill(m, 1.6, 3.6, 18, 70.4, 46.4, 21, red, M_METAL);
    vfill(m, 1.6, 3.6, 18, 70.4, 46.4, 18.4, redD, M_METAL);
    vpaint(m, 1, 3, 19.2, 71, 47, 19.7, () => C.white, true);
    vfill(m, 1, 3, 22, 71, 47, 23, '#66635a', M_ROUGH);
    // factory windows: steel-framed panes, some lit, under the band on the front and the east side
    const pane = (u, z) => (hash3(Math.floor(u), z < 13 ? 0 : 1, 7) > 0.7 ? '#d8bd72' : Math.abs(z - 15.4) < 0.4 || Math.abs(z - 12.4) < 0.4 ? TSC.glassL : TSC.glass);   // whole panes: a few lit, a lighter top
    for (const [x0, x1] of [[4, 13.6], [57, 67.6]]) vfill(m, x0, 46, 10, x1, 46.3, 16, TSC.glass, M_GLASS);
    vpaint(m, 3.5, 45.9, 10, 68, 46.4, 16, (x, y, z) => (((x + 20) % 1.6) < 0.3 || Math.abs(z - 13) < 0.15 ? steelD : pane(x / 1.6, z)), true);
    for (const y0 of [6, 30]) { vfill(m, 70, y0, 10, 70.3, y0 + 10, 16, TSC.glass, M_GLASS); vpaint(m, 69.9, y0, 10, 70.4, y0 + 10, 16, (x, y, z) => (((y + 20) % 1.6) < 0.3 || Math.abs(z - 13) < 0.15 ? steelD : pane(y / 1.6, z)), true); }
    // the roof: a corrugated barrel vault with arched trusses, rust, a glazed ridge and a catwalk
    const vault = (y) => Math.sqrt(Math.max(0, 21 * 21 - (y - 25) ** 2)) * 0.42;
    vfill(m, 4, 4.5, 23, 68, 45.5, 33, TSC.rust, M_METAL, (x, y, z) => z - 23 <= vault(y));
    vpaint(m, 4, 4, 23, 68, 46, 33, (x, y, z) => {
      if (Math.abs(x - 36) < 1.2 && z > 31) return undefined;
      if (((x - 4) % 8) < 0.5) return steelD;                                       // trusses
      const rib = ((y + 20) % 0.75) < 0.3, rust = hash3(Math.floor(x / 3), Math.floor(y / 2), 9) > 0.62;
      if (rust) return rib ? '#5a3220' : '#8a5634';
      return rib ? TSC.rustD : '#7a6650';
    }, true);
    vfill(m, 4, 22.8, 31.5, 68, 27.2, 33.6, TSC.glass, M_GLASS, (x, y, z) => z - 23 <= vault(y) + 0.9);
    vpaint(m, 4, 22, 31, 68, 28, 34, (x, y, z, c, mt) => (mt === M_GLASS && ((x + 20) % 2) < 0.35 ? steelD : undefined), true);
    for (const x of [4, 67]) vfill(m, x, 4.5, 23, x + 1, 45.5, 34, concD, M_ROUGH, (xx, y, z) => z - 23 <= vault(y) + 0.8);   // gable copings
    for (let x = 6; x < 66; x += 2) vfill(m, x, 20.5, 32.6, x + 0.25, 20.75, 34, steelL, M_METAL);   // catwalk rail posts
    vfill(m, 5, 20.3, 33.6, 66, 20.8, 33.9, steelL, M_METAL);
    vfill(m, 5, 18.6, 32, 66, 20.6, 32.4, steelD, M_METAL);
    for (const [x, y] of [[12, 12], [28, 12], [44, 12], [12, 37], [28, 37], [52, 37]]) {     // turbine vents
      const z = 23 + vault(y) - 0.4;
      vcyl(m, 'z', z, z + 1.2, x, y, 1.3, steel, M_METAL);
      vfill(m, x - 1.5, y - 1.5, z + 1.2, x + 1.5, y + 1.5, z + 2.6, steelL, M_METAL, (xx, yy, zz) => ((xx - x) ** 2 + (yy - y) ** 2) / 2.2 + ((zz - z - 1.2) / 1.4) ** 2 <= 1 && ((Math.atan2(yy - y, xx - x) + 7) % 0.7) < 0.45);
    }
    // the east gable: a round window with a star, a ladder
    vfill(m, 70.8, 18, 25, 71.3, 32, 39, steel, M_METAL, (x, y, z) => (y - 25) ** 2 + (z - 31) ** 2 <= 16);
    vfill(m, 71, 18, 25, 71.6, 32, 39, TSC.glassL, M_GLASS, (x, y, z) => (y - 25) ** 2 + (z - 31) ** 2 <= 10.2);
    vpaint(m, 71, 21, 27, 72, 29, 35, (x, y, z) => { const r = Math.hypot(y - 25, z - 31), a = Math.atan2(z - 31, y - 25) - Math.PI / 2, k = Math.abs(((a / (Math.PI * 2 / 5)) % 1 + 1) % 1 - 0.5) * 2; return r < 2.6 * (0.4 + 0.6 * k * k) ? red : undefined; }, true);
    tsLadder(m, 71, 42, 3, 23, 'x');
    // the big door: slatted, in an I-beam frame with fine hazard stripes, lamps, beacons, and a star plate above it
    m.clear(20, 43, 1, 52, 47, 16);
    vfill(m, 20, 44, 1, 52, 45, 16, TSC.oliveD, M_METAL);
    vpaint(m, 20, 44, 1, 52, 45.2, 16, (x, y, z) => (((z - 1) % 1) < 0.5 ? TSC.olive : ((z - 1) % 1) < 0.62 ? '#2c301e' : undefined), true);
    for (const x0 of [18, 52]) {
      vfill(m, x0, 44, 1, x0 + 2, 47, 17, steelD, M_METAL);
      vpaint(m, x0, 46.5, 1, x0 + 2, 47.1, 17, (x, y, z) => (((x + z) % 1) < 0.5 ? TSC.hazard : TSC.black), true);
      vrivets(m, x0 + 1, 47.05, 2, x0 + 1, 47.05, 16, 1.5, steelL, 0.2);
    }
    vfill(m, 17, 44, 16, 55, 47.2, 21.5, steelD, M_METAL);
    vpaint(m, 17, 47, 16, 55, 47.3, 17, (x, y, z) => (((x + z) % 1) < 0.5 ? TSC.hazard : TSC.black), true);
    vrivets(m, 17.6, 47.25, 20.9, 54.4, 47.25, 20.9, 1.4, steelL, 0.2);
    vfill(m, 29, 47.2, 16.8, 43, 47.7, 21, redD, M_METAL);
    vpaint(m, 29, 47.4, 16.8, 43, 48, 21, (x, y, z) => { const dx = x - 36, dz = z - 18.9, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx) - Math.PI / 2, k = Math.abs(((a / (Math.PI * 2 / 5)) % 1 + 1) % 1 - 0.5) * 2; return r < 2.1 * (0.4 + 0.6 * k * k) ? C.yellow : r < 2.4 * (0.4 + 0.6 * k * k) ? '#7a5a10' : undefined; }, true);
    for (const x of [21, 50]) { vfill(m, x, 47, 21.5, x + 1, 47.8, 22.5, steel, M_METAL); vcyl(m, 'z', 22.5, 23.3, x + 0.5, 47.4, 0.42, '#ff8a2a', M_GLOW); }   // beacons
    for (const x of [24, 47]) { vfill(m, x, 47, 16.4, x + 1.2, 48, 17.2, steel, M_METAL); vfill(m, x + 0.1, 47.95, 16.5, x + 1.1, 48.1, 17, '#fff0c0', M_GLOW); }   // door lamps
    vfill(m, 20, 46, 0, 52, 48, 1, TSC.padD, M_ROUGH);
    bannersV(m, 'factory');
    // stacks: concrete, banded red and white near the top, ladder rings, dark caps
    for (const [x, y, h, r] of [[60, 8, 42, 2.8], [66, 8, 39, 2.4]]) {
      stackV(m, x, y, 23, h, r, pal);
      for (let z = 25; z < h - 15; z += 3) vcyl(m, 'z', z, z + 0.3, x, y, r + 0.25, concD, M_ROUGH);
      for (let z = 24; z < h - 1; z += 0.8) vfill(m, x - 0.5, y - r - 0.7, z, x + 0.5, y - r + 0.1, z + 0.22, steelL, M_METAL);
    }
    // a pipe run along the east wall with flanges and valve wheels, into the ground; a transformer on its pad
    vcyl(m, 'y', 5, 44, 71.6, 8, 0.8, TSC.pipe, M_METAL);
    for (let y = 7; y < 44; y += 4) vcyl(m, 'y', y, y + 0.4, 71.6, 8, 1.15, steelD, M_METAL);
    vcyl(m, 'z', 1, 8, 71.6, 44, 0.8, TSC.pipe, M_METAL);
    for (const y of [14, 34]) { vcyl(m, 'x', 72.4, 72.8, y, 8, 0.9, TSC.red, M_METAL); vcyl(m, 'x', 72.2, 72.8, y, 8, 0.4, TSC.red, M_METAL); }
    vfill(m, 61, 2.5, 22.8, 66, 6, 26, steelD, M_METAL);
    for (const x of [62, 64]) { vcyl(m, 'z', 26, 27.6, x, 4.2, 0.4, '#8b6b4a', M_MATTE); vcyl(m, 'z', 27.6, 28, x, 4.2, 0.55, '#8b6b4a', M_MATTE); }
    tsFlood(m, 3, 47, 19); tsFlood(m, 67, 47, 19);
    m.ra2 = true;
    return vweather(m, 5, 0.75, '#6a5d4a');
  },
};
// ---- The Allied set (branch claude/ra2-models; owner, 2026-11-28: "redesign every building. They gotta look distinct") -----
// Our own designs after the way Red Alert 2's Allies read (nothing copied): clean, modern and well kept, a NATO base. Warm
// white panel walls with rounded corners, blue-grey roofs with a pale cornice, ribbon windows of blue glass, a band of the
// side's colour under the eaves, domes, dishes and masts, light concrete aprons, almost no wear. The Soviets are the
// opposite (sovKit: heavy, dark, riveted, grimy). The places the game uses are kept: the yard's crane mast (SPINNERS.cy),
// flag poles (art.js FLAG_SPOTS), the War Factory's door (models.js factoryDoor: x 20-52, y 44-46, z 1-16), the
// Helicopter Base's pads (world.js HELIBASE_SPOTS), the Airfield's stands (AIRFIELD_SPOTS) and the turrets' mounts (HEADS).
function alKit(m, pal) {
  const K = { wall: '#d2d0c8', wallS: '#b4b1a8', wallL: '#e4e2dc', roof: '#8794a0', roofD: '#6c7884', roofL: '#a9b4be',
    glass: '#30506a', glassL: '#7fa3bd', metal: '#a3abb1', metalD: '#5d666d', dark: '#2b3034', apron: '#bdb9ae', apronD: '#a39f94',
    asphalt: '#45494c', blue: pal.main, blueD: pal.dark || mixHex(pal.main, '#000000', 0.3), lamp: '#ffe6a8', paint: '#eeeeea', yellow: '#d8b030' };
  const rc = (x0, y0, x1, y1, r) => (x, y) => {
    const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  // a light concrete apron, slabs of a slightly different tone, a darker kerb
  const apron = (x0, y0, x1, y1, h = 1.5, c = K.apron) => {
    vfill(m, x0, y0, 0, x1, y1, h, c, M_ROUGH);
    vpaint(m, x0, y0, 0, x1, y1, h, (x, y) => (x < x0 + 0.8 || y < y0 + 0.8 || x > x1 - 0.8 || y > y1 - 0.8 ? K.apronD
      : (x % 8) < 0.25 || (y % 8) < 0.25 ? mixHex(c, '#000000', 0.08) : hash3(Math.floor(x / 8), Math.floor(y / 8), 3) > 0.6 ? mixHex(c, '#ffffff', 0.05) : undefined), true);
  };
  // a block: white panel walls with rounded corners (r), seams every 4 up and 6 along, the side's colour under the eaves,
  // a pale cornice and a flat blue-grey roof
  const block = (x0, y0, x1, y1, z0, h, r = 2, o = {}) => {
    vfill(m, x0, y0, z0, x1, y1, h, o.wall || K.wall, M_MATTE, rc(x0, y0, x1, y1, r));
    vpaint(m, x0 - 0.1, y0 - 0.1, z0, x1 + 0.1, y1 + 0.1, h, (x, y, z) => {
      if (z < z0 + 0.7) return K.wallS;
      if (!o.noBand && z > h - 2.2 && z < h - 1.1) return K.blue;
      if (((z - z0) % 4) < 0.2) return K.wallS;
      if (((x + y) % 6 + 6) % 6 < 0.2) return K.wallS;
    }, true);
    const inner = rc(x0 + 0.7, y0 + 0.7, x1 - 0.7, y1 - 0.7, Math.max(0.5, r - 0.7));
    vfill(m, x0 - 0.3, y0 - 0.3, h, x1 + 0.3, y1 + 0.3, h + 1, K.wallL, M_MATTE, (x, y) => rc(x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3, r + 0.3)(x, y) && !inner(x, y));
    if (!o.noRoof) vfill(m, x0 + 0.7, y0 + 0.7, h, x1 - 0.7, y1 - 0.7, h + 0.5, o.roof || K.roof, M_MATTE, inner);
  };
  // ribbon windows round the front (+y) and east (+x) faces of a block, mullions every 2.4
  const ribbon = (x0, y0, x1, y1, z0, z1, faces = 'se') => {
    const f = (u) => (x, y, z, c, mt, i) => { m.mat[i] = M_GLASS; return (u(x, y) % 2.4) < 0.3 ? K.metalD : z > z1 - 0.5 ? K.glassL : K.glass; };
    if (faces.includes('s')) vpaint(m, x0 + 0.5, y1 - 0.6, z0, x1 - 0.5, y1 + 0.2, z1, f((x) => x), true);
    if (faces.includes('e')) vpaint(m, x1 - 0.6, y0 + 0.5, z0, x1 + 0.2, y1 - 0.5, z1, f((x, y) => y), true);
  };
  // a dome (half a sphere) with two pale seams and a small cap
  const dome = (cx, cy, z, r, c = K.wall) => {
    vfill(m, cx - r, cy - r, z, cx + r, cy + r, z + r, c, M_MATTE, (x, y, zz) => (x - cx) ** 2 + (y - cy) ** 2 + (zz - z) ** 2 <= r * r);
    vpaint(m, cx - r, cy - r, z, cx + r, cy + r, z + r, (x, y, zz) => (Math.abs(zz - z - r * 0.42) < 0.22 || Math.abs(zz - z - r * 0.75) < 0.2 ? K.wallS : undefined), true);
    vcyl(m, 'z', z + r - 0.3, z + r + 0.4, cx, cy, Math.max(0.8, r * 0.18), K.metal, M_METAL);
  };
  // a round tank or silo with a band of the side's colour near the top and a domed head
  const silo = (cx, cy, z0, z1, r) => {
    vcyl(m, 'z', z0, z1, cx, cy, r, K.wall, M_MATTE);
    vpaint(m, cx - r - 0.2, cy - r - 0.2, z0, cx + r + 0.2, cy + r + 0.2, z1, (x, y, z) => (z > z1 - 3 && z < z1 - 1.8 ? K.blue : ((z - z0) % 4) < 0.2 ? K.wallS : undefined), true);
    dome(cx, cy, z1, r);
  };
  // a dish on a short post, facing south-east and up
  const dish = (cx, cy, z, r) => {
    vcyl(m, 'z', z, z + 2, cx, cy, 0.35, K.metalD, M_METAL);
    const n = [0.5, 0.5, 0.71], c = [cx, cy, z + 2 + r * 0.55];
    vfill(m, cx - r - 1, cy - r - 1, z + 1, cx + r + 1, cy + r + 1, z + 2 + r * 1.3, K.wallL, M_METAL, (x, y, zz) => {
      const p = [x - c[0], y - c[1], zz - c[2]], d = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
      const q2 = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - d * d;
      return q2 <= r * r && Math.abs(d - q2 / (4 * r)) < 0.35;
    });
    vcyl(m, 'z', c[2] - 0.3, c[2] + 0.9, cx + 0.6, cy + 0.6, 0.25, K.metalD, M_METAL);
  };
  const lamp = (x, y, z, c = K.lamp) => vfill(m, x - 0.3, y - 0.3, z, x + 0.3, y + 0.3, z + 0.5, c, M_GLOW);
  const pole = (x, y, z0, z1) => { vcyl(m, 'z', z0, z1, x, y, 0.28, K.metal, M_METAL); vcyl(m, 'z', z1 - 0.1, z1 + 0.35, x, y, 0.4, K.wallL, M_METAL); };
  const mast = (x, y, z0, z1) => { vcyl(m, 'z', z0, z1, x, y, 0.25, K.metalD, M_METAL); for (let z = z0 + 2; z < z1 - 1; z += 3) vfill(m, x - 0.9, y - 0.12, z, x + 0.9, y + 0.12, z + 0.25, K.metal, M_METAL); lamp(x, y, z1, '#ff5a40'); };
  // a box on a roof: an air handler with a grille, or a fan in a round housing
  const unit = (x, y, z, fan) => {
    if (fan) { vcyl(m, 'z', z, z + 1.2, x, y, 1.6, K.metal, M_METAL); vcyl(m, 'z', z + 1.1, z + 1.3, x, y, 1.2, K.dark, M_METAL); }
    else { vfill(m, x - 1.8, y - 1.2, z, x + 1.8, y + 1.2, z + 1.4, K.metal, M_METAL); vpaint(m, x - 1.8, y - 1.2, z, x + 1.8, y + 1.2, z + 1.4, (xx, yy, zz) => (zz < z + 1.2 && (xx % 0.6) < 0.25 ? K.metalD : undefined), true); }
  };
  // a roller door on the front face (y = yf) from x0 to x1, z up to z1, in a frame of the side's colour
  const door = (x0, x1, yf, z1) => {
    vfill(m, x0, yf - 1, 1.5, x1, yf - 0.2, z1, K.metal, M_METAL);
    vpaint(m, x0, yf - 1, 1.5, x1, yf, z1, (x, y, z) => ((z % 1) < 0.25 ? K.metalD : undefined), true);
    vfill(m, x0 - 1.2, yf - 1, 1.5, x0, yf + 0.4, z1 + 1, K.blue, M_MATTE); vfill(m, x1, yf - 1, 1.5, x1 + 1.2, yf + 0.4, z1 + 1, K.blue, M_MATTE);
    vfill(m, x0 - 1.2, yf - 1, z1, x1 + 1.2, yf + 0.4, z1 + 1.2, K.blue, M_MATTE);
  };
  // painted marks on the ground (a test on x, y): on the apron's top
  const mark = (x0, y0, x1, y1, h, test, c = K.paint) => vfill(m, x0, y0, h - 0.25, x1, y1, h + 0.05, c, M_MATTE, (x, y) => test(x, y));
  const finish = () => { m.ra2 = true; m.dressed = true; return vweather(m, 3, 0.5, '#7d7262'); };
  // the Allied star: white, five points, in a blue disc (dx, dy from its middle, R its radius), for painting
  const star = (dx, dy, R) => { const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI / 2, k = Math.abs(((a / (Math.PI * 2 / 5)) % 1 + 1) % 1 - 0.5) * 2; return r < R * 0.8 * (0.42 + 0.58 * k * k); };
  const roundelTop = (cx, cy, R, z0, z1) => vpaint(m, cx - R, cy - R, z0, cx + R, cy + R, z1, (x, y) => { const d = Math.hypot(x - cx, y - cy); return d > R ? undefined : star(x - cx, y - cy, R * 0.9) ? K.wallL : d > R - 0.6 ? K.blueD : K.blue; }, true);
  // a sign: a blue board on two legs with a white star, facing the front
  const sign = (x, y, z, w) => { vfill(m, x - w / 2, y, z + 1, x + w / 2, y + 0.5, z + 1 + w * 0.7, K.blue, M_METAL); vpaint(m, x - w / 2, y + 0.3, z + 1, x + w / 2, y + 0.6, z + 1 + w * 0.7, (xx, yy, zz) => (star(xx - x, zz - z - 1 - w * 0.35, w * 0.3) ? K.wallL : undefined), true); for (const s0 of [-1, 1]) vfill(m, x + s0 * w * 0.35 - 0.2, y + 0.1, z, x + s0 * w * 0.35 + 0.2, y + 0.4, z + 1, K.metalD, M_METAL); };
  const crate = (x, y, z, w, d, h, c = '#8a6a44') => { vfill(m, x, y, z, x + w, y + d, z + h, c, M_ROUGH); vpaint(m, x, y, z, x + w, y + d, z + h, (xx, yy, zz) => ((zz - z) < 0.3 || (zz - z) > h - 0.3 || Math.abs(xx - x - w / 2) < 0.15 || Math.abs(yy - y - d / 2) < 0.15 ? '#5a4428' : undefined), true); };
  const hazard = (x0, y0, z0, x1, y1, z1) => vpaint(m, x0, y0, z0, x1, y1, z1, (x, y, z) => ((((x + y + z) / 1.2) % 2 + 2) % 2 < 1 ? K.yellow : '#1d1d1a'), true);
  // a low concrete wall with a coping, blue panels every so often
  const wall = (x0, y0, x1, y1, h) => { vfill(m, x0, y0, 1.5, x1, y1, h, K.wall, M_ROUGH); vfill(m, x0 - 0.2, y0 - 0.2, h, x1 + 0.2, y1 + 0.2, h + 0.4, K.wallL, M_ROUGH); vpaint(m, x0, y0, 2.5, x1, y1, h - 0.6, (x, y) => ((((x + y) % 10) + 10) % 10 < 2.2 ? K.blue : ((x + y) % 2.5) < 0.2 ? K.wallS : undefined), true); };
  return { K, rc, apron, block, ribbon, dome, silo, dish, lamp, pole, mast, unit, door, mark, finish, star, roundelTop, sign, crate, hazard, wall };
}
Object.assign(TS_MODELS, {
  // Construction Yard, after the owner's own reference picture (made with ChatGPT, 2026-11-28; credited in CREDITS.md), built
  // in our voxels: a fenced concrete compound; an arched hangar in the middle with a white star in a blue roundel on its
  // roof and an open door under a hazard-striped header facing the yard; a control tower at the back left with a slanted
  // glass cab ringed in blue, a dish, antennas and the flag (art.js FLAG_SPOTS cy); two fuel tanks banded blue at the
  // front left; the crane block at the back right carrying the blue slewing crane (models.js alliedJib, SPINNERS.cy: pivot
  // (60, 17) at 17); an office at the front right; an asphalt yard with yellow lines, crates, star signs, low walls.
  cy_allies(pal, cameo) {
    const m = new VModel(-2, -2, 76, 76, 48), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 72);
    vfill(m, 24, 44, 1.5, 68, 70, 1.9, K.asphalt, M_ROUGH);
    A.mark(24, 44, 68, 70, 1.9, (x, y) => Math.abs(x - 24.6) < 0.4 || Math.abs(y - 69.4) < 0.4 || (Math.abs(x - 46) < 0.35 && y > 52) || (Math.abs(y - 52) < 0.35 && x > 46), K.yellow);
    A.mark(50, 56, 64, 66, 1.9, (x, y) => Math.abs(x - 50.4) < 0.35 || Math.abs(x - 63.6) < 0.35 || Math.abs(y - 56.4) < 0.35 || Math.abs(y - 65.6) < 0.35 || Math.abs((x - 50) - (y - 56) * 1.4) < 0.4, K.yellow);
    // perimeter walls: along the back, down the east side, a stretch at the front
    A.wall(30, 1, 50, 3, 4.5); A.wall(69, 32, 71, 70, 4.5); A.wall(40, 70, 62, 71.5, 3.6);
    // the hangar: walls x 22-50, y 14-44, an arched roof along y, a blue rim round its front arch, the door
    A.block(22, 14, 50, 44, 1.5, 11, 1, { noRoof: true });
    const arch = (x, z, out) => z - 11 <= (7.5 + out) * Math.sqrt(Math.max(0, 1 - ((x - 36) / (14.4 + out)) ** 2));
    vfill(m, 21.6, 13.6, 11, 50.4, 44.4, 19.5, K.wall, M_MATTE, (x, y, z) => arch(x, z, 0));
    vpaint(m, 21.6, 13.6, 11, 50.4, 44.4, 20, (x, y, z) => ((y % 3) < 0.25 ? K.wallS : undefined), true);
    vfill(m, 21.2, 43.4, 9, 50.8, 45, 20, K.blue, M_METAL, (x, y, z) => arch(x, z, 0.8) && !arch(x, z, -0.6));
    vfill(m, 21.2, 13, 9, 50.8, 14.6, 20, K.blue, M_METAL, (x, y, z) => arch(x, z, 0.8) && !arch(x, z, -0.6));
    A.roundelTop(36, 29, 6.5, 15, 20);
    vfill(m, 26, 36, 1.5, 46, 44.6, 10.5, null);
    vfill(m, 26, 36, 1.5, 46, 36.6, 10.5, '#141516', M_MATTE); vfill(m, 26, 36, 1.5, 46, 44, 1.9, '#26282a', M_ROUGH);
    vfill(m, 26, 43.2, 8.6, 46, 44.6, 10.5, K.yellow, M_METAL); A.hazard(26, 43, 8.6, 46, 44.8, 10.5);
    for (const x of [24.4, 46]) { vfill(m, x, 43.2, 1.5, x + 1.6, 45.2, 8.6, K.blue, M_METAL); A.hazard(x, 44.9, 1.5, x + 1.6, 45.3, 4); }
    // the control tower: a concrete shaft with blue bands, a slanted glass cab ringed in blue, a roof with a dish, antennas, the flag
    A.block(6, 20, 22, 38, 1.5, 17, 2);
    vpaint(m, 5.8, 19.8, 4, 22.2, 38.2, 5.4, () => K.blue, true);
    const oct = (r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [14 + r * Math.cos((k + 0.5) * Math.PI / 4), 29 + r * Math.sin((k + 0.5) * Math.PI / 4) * 1.1]);
    vprism(m, oct(8.4), oct(9.8), 18, 23.5, K.glass, M_GLASS);
    vpaint(m, 3, 17, 18, 25, 41, 23.5, (x, y, z, c, mt, i) => { const a = Math.atan2((y - 29) / 1.1, x - 14); return Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) > 0.42 || z > 22.9 ? K.blueD : z > 22.3 ? K.glassL : undefined; }, true);
    vprism(m, oct(9.4), oct(10.4), 17, 18, K.blue, M_METAL);
    vprism(m, oct(10.2), oct(10.6), 23.5, 24.6, K.blue, M_METAL);
    vprism(m, oct(9.6), oct(8.6), 24.6, 25.4, K.wall, M_MATTE);
    A.dish(11, 26, 25.4, 3.6);
    for (const [x, y, h] of [[17, 24, 40], [18.6, 25.6, 37]]) A.mast(x, y, 25.4, h);
    A.pole(17, 35, 25.4, 40);
    // fuel tanks at the front left, blue gear behind them
    for (const [x, y, h] of [[9, 51, 13], [20, 57, 12.5]]) {
      vcyl(m, 'z', 1.5, h, x, y, 5.6, '#c9ccd0', M_METAL);
      vpaint(m, x - 5.8, y - 5.8, 1.5, x + 5.8, y + 5.8, h, (xx, yy, z) => (z > h * 0.45 && z < h * 0.45 + 2 ? K.blue : ((z - 1.5) % 3) < 0.2 ? '#a5a9ad' : undefined), true);
      vprism(m, [[x - 5.6, y - 5.6], [x + 5.6, y - 5.6], [x + 5.6, y + 5.6], [x - 5.6, y + 5.6]], [[x - 0.6, y - 0.6], [x + 0.6, y - 0.6], [x + 0.6, y + 0.6], [x - 0.6, y + 0.6]], h, h + 2.6, '#c9ccd0', M_METAL);
      vfill(m, x - 5.8, y - 5.8, h, x + 5.8, y + 5.8, h + 2.7, null, 0, (xx, yy) => Math.hypot(xx - x, yy - y) > 5.6);
    }
    vfill(m, 3, 40, 1.5, 9, 45, 6, K.blue, M_METAL); vfill(m, 10, 41, 1.5, 15, 45, 7.5, K.blue, M_METAL); A.unit(12.5, 43, 7.5);
    A.wall(1, 44, 3, 66, 4);
    // the crane block at the back right, the office at the front right
    A.block(52, 6, 68, 28, 1.5, 15, 1); A.ribbon(52, 6, 68, 28, 8, 11, 'e');
    vfill(m, 56, 27.6, 1.5, 60, 28.4, 7, K.blue, M_METAL);
    vfill(m, 55, 12, 15.5, 65, 22, 16.5, K.metalD, M_METAL);
    A.block(50, 30, 64, 44, 1.5, 10, 1); A.ribbon(50, 30, 64, 44, 5, 8);
    vfill(m, 52, 43.6, 1.5, 55, 44.4, 6, K.blue, M_METAL);
    // crates, signs, lamps
    A.crate(30, 4, 1.5, 6, 4, 4); A.crate(37, 4.5, 1.5, 4, 3.5, 3); A.crate(52, 66, 1.9, 3, 3, 2.5, K.blue); A.crate(8, 64, 1.5, 5, 4, 3.5); A.crate(56, 33, 10.5, 3, 3, 2);
    A.sign(48, 49, 1.9, 4.5); A.sign(64, 63, 1.9, 4.2);
    for (const [x, y, z] of [[23.6, 45.6, 9], [48.5, 45.6, 9], [67.5, 28.6, 13]]) A.lamp(x, y, z);
    if (cameo) { alliedJib(m, 60, 17, 17); m.line(38, 17, 30, 38, 17, 22, C.black); m.box(36, 15, 20, 40, 18, 22, C.gun, M_METAL); }
    return A.finish();
  },
  // Power Plant: two white reactor domes on drums, a turbine hall in front with a glass ribbon, a slim vent stack (its top
  // the vapour point: models.js plantStacks), pipes from the domes to the hall, a transformer pen.
  power_allies(pal) {
    const m = new VModel(-2, -2, 50, 50, 36), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 48, 48);
    for (const x of [13, 33]) { vcyl(m, 'z', 1.5, 7, x, 14, 9, K.wall, M_MATTE); vpaint(m, x - 9.2, 4.8, 1.5, x + 9.2, 23.2, 7, (xx, yy, z) => (z > 5 && z < 6.2 ? K.blue : z < 2.2 ? K.wallS : undefined), true); A.dome(x, 14, 7, 8.6); }
    A.block(4, 26, 44, 44, 1.5, 11, 2); A.ribbon(4, 26, 44, 44, 5.5, 8.5);
    for (const x of [13, 33]) vcyl(m, 'y', 22, 27, x, 5, 1, K.metal, M_METAL);
    vcyl(m, 'z', 1.5, 20, 43, 9, 1.6, K.wall, M_MATTE);
    vpaint(m, 41, 7, 16, 45, 11, 20, () => K.blue, true); vcyl(m, 'z', 19.6, 20.5, 43, 9, 1.9, K.metalD, M_METAL); vcyl(m, 'z', 19.7, 20.6, 43, 9, 1.1, K.dark, M_METAL);
    vfill(m, 2, 30, 1.5, 4, 42, 5, K.metalD, M_METAL);   // a transformer by the west wall
    A.unit(14, 34, 11); A.unit(32, 36, 11, true);
    return A.finish();
  },
  // Advanced Power Plant: three reactor domes in a row behind a long turbine hall, a cooling block with fans at the east end.
  apower_allies(pal) {
    const m = new VModel(-2, -2, 74, 74, 40), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 72);
    for (const x of [13, 33]) { vcyl(m, 'z', 1.5, 8, x, 18, 10, K.wall, M_MATTE); vpaint(m, x - 10.2, 7.8, 1.5, x + 10.2, 28.2, 8, (xx, yy, z) => (z > 6 && z < 7.2 ? K.blue : z < 2.2 ? K.wallS : undefined), true); A.dome(x, 18, 8, 9.6); }
    A.block(46, 6, 68, 32, 1.5, 12, 3, { roof: K.roofD });
    for (const [x, y] of [[52, 13], [61, 13], [52, 24], [61, 24]]) A.unit(x, y, 12.5, true);
    A.block(4, 38, 68, 66, 1.5, 13, 3); A.ribbon(4, 38, 68, 66, 7, 10.5);
    for (const x of [13, 33]) vcyl(m, 'y', 26, 39, x, 6, 1.2, K.metal, M_METAL);
    vcyl(m, 'z', 1.5, 24, 66, 35, 1.8, K.wall, M_MATTE); vpaint(m, 64, 33, 20, 68, 37, 24, () => K.blue, true); vcyl(m, 'z', 23.6, 24.5, 66, 35, 2.1, K.metalD, M_METAL);
    A.unit(18, 50, 13); A.unit(34, 56, 13, true); A.unit(52, 48, 13);
    return A.finish();
  },
  // Outpost: a low rounded command post behind blast walls, a dish and a radio mast on its roof, the flag (FLAG_SPOTS).
  outpost_allies(pal) {
    const m = new VModel(-2, -2, 50, 50, 30), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 48, 48);
    A.block(8, 14, 40, 40, 1.5, 10, 5); A.ribbon(8, 14, 40, 40, 6, 7.6);
    for (const [x0, y0, x1, y1] of [[3, 43, 20, 46], [28, 43, 45, 46], [43, 18, 46, 40]]) A.block(x0, y0, x1, y1, 1.5, 4.5, 1, { noBand: true, roof: K.wallL });
    A.dish(18, 24, 11, 3); A.mast(32, 20, 11, 22);
    A.pole(39, 10.5, 1.5, 22);
    return A.finish();
  },
  // Ore Refinery: a processing hall, two tall silos with domed heads (their tops the vapour points: plantStacks), the ore
  // hopper and its conveyor at the front right, the flag (FLAG_SPOTS).
  refinery_allies(pal) {
    const m = new VModel(-2, -2, 74, 50, 44), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 48);
    A.block(4, 6, 40, 40, 1.5, 14, 3); A.ribbon(4, 6, 40, 40, 8, 11);
    A.silo(52, 12, 1.5, 30, 6); A.silo(64, 22, 1.5, 24, 5);
    vprism(m, [[46, 32], [68, 32], [68, 46], [46, 46]], [[44, 30], [70, 30], [70, 47], [44, 47]], 1.5, 7, K.roof, M_METAL);
    vfill(m, 47, 33, 5.5, 67, 45, 7.2, null);
    vfill(m, 47, 33, 4, 67, 45, 5.5, K.dark, M_ROUGH);
    vfill(m, 40, 30, 9, 47, 34, 10.5, K.metal, M_METAL); vfill(m, 40.5, 30.5, 10.5, 46.5, 33.5, 11, K.metalD, M_METAL);
    A.unit(14, 18, 14); A.unit(28, 28, 14, true);
    A.pole(4, 46.5, 1.5, 22);
    return A.finish();
  },
  // Barracks: a two-storey block with ribbon windows, a glass entrance porch, a small dish on the roof, the flag (FLAG_SPOTS).
  barracks_allies(pal) {
    const m = new VModel(-2, -2, 50, 50, 40), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 48, 48);
    A.block(5, 6, 41, 34, 1.5, 16, 3); A.ribbon(5, 6, 41, 34, 5, 8); A.ribbon(5, 6, 41, 34, 11, 14);
    A.block(15, 33, 31, 41, 1.5, 6.5, 1);
    vfill(m, 18, 40.6, 1.5, 28, 41.2, 5, K.glass, M_GLASS); vfill(m, 22.8, 40.5, 1.5, 23.2, 41.3, 5, K.metalD, M_METAL);
    A.dish(12, 13, 17, 2.6); A.unit(30, 20, 17);
    A.lamp(14.5, 41.4, 5); A.lamp(31.5, 41.4, 5);
    A.pole(45, 3.5, 1.5, 30);
    return A.finish();
  },
  // War Factory: a great hangar under a curved roof with skylights, the vehicle door on its front (x 20-52: factoryDoor rolls
  // it up), an office block with ribbon windows at the east end.
  factory_allies(pal) {
    const m = new VModel(-2, -2, 74, 50, 40), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 48);
    A.block(4, 6, 56, 44, 1.5, 16, 3, { noRoof: true });
    vfill(m, 4.5, 6.5, 16, 55.5, 43.5, 23, K.roof, M_MATTE, (x, y, z) => z - 16 <= 6.5 * Math.sqrt(Math.max(0, 1 - ((y - 25) / 18.6) ** 2)));
    vpaint(m, 4.5, 6.5, 16, 55.5, 43.5, 24, (x, y, z, c, mt, i) => {
      if (Math.abs(y - 25) < 2.2 && x > 8 && x < 52) { m.mat[i] = M_GLASS; return (x % 4) < 0.4 ? K.metalD : K.glassL; }   // the skylight along the ridge
      return (x % 4) < 0.3 ? K.roofL : undefined;   // ribs
    }, true);
    vfill(m, 20, 42, 1.5, 52, 44.5, 16, K.metal, M_METAL);
    vpaint(m, 20, 42, 1.5, 52, 44.6, 16, (x, y, z) => ((z % 2) < 0.5 ? K.metalD : undefined), true);
    vfill(m, 18.6, 43, 1.5, 20, 45.4, 17.4, K.blue, M_MATTE); vfill(m, 52, 43, 1.5, 53.4, 45.4, 17.4, K.blue, M_MATTE); vfill(m, 18.6, 43, 16, 53.4, 45.4, 17.4, K.blue, M_MATTE);
    A.mark(20, 45.5, 52, 48, 1.5, (x) => ((x - 20) % 4) < 2, K.yellow);
    A.block(56, 10, 70, 44, 1.5, 12, 2); A.ribbon(56, 10, 70, 44, 6, 9.5);
    A.unit(63, 18, 12.5, true); A.unit(63, 34, 12.5);
    for (const x of [3.5, 55]) A.lamp(x, 44.6, 13);
    return A.finish();
  },
  // Helicopter Base: four pads (HELIBASE_SPOTS: 24 px from the middle each way), each a dark disc with a white ring and H and
  // blue lights; a small round control post with a glass top and a mast in the middle.
  helipad_allies(pal) {
    const m = new VModel(-2, -2, 98, 98, 30), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 96, 96);
    for (const [cx, cy] of [[24, 24], [72, 24], [24, 72], [72, 72]]) {
      vfill(m, cx - 14, cy - 14, 1.5, cx + 14, cy + 14, 2, K.asphalt, M_ROUGH, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= 196);
      A.mark(cx - 14, cy - 14, cx + 14, cy + 14, 2, (x, y) => { const d = Math.hypot(x - cx, y - cy), u = Math.abs(x - cx), v = Math.abs(y - cy); return (d > 11.8 && d < 12.8) || (v < 5 && (Math.abs(u - 3.8) < 0.8 || (u < 3.8 && v < 0.8))); });
      for (const a of [0.8, 2.4, 3.9, 5.5]) A.lamp(cx + Math.cos(a) * 13.4, cy + Math.sin(a) * 13.4, 2, '#7fb4ff');
    }
    vcyl(m, 'z', 1.5, 8, 48, 48, 6, K.wall, M_MATTE);
    vpaint(m, 41.8, 41.8, 1.5, 54.2, 54.2, 8, (x, y, z) => (z > 4 && z < 7 ? K.glass : z < 2.2 ? K.wallS : undefined), true);
    vcyl(m, 'z', 8, 9, 48, 48, 6.6, K.wallL, M_MATTE); vcyl(m, 'z', 9, 9.4, 48, 48, 5.8, K.roof, M_MATTE);
    A.mast(48, 48, 9.4, 17);
    return A.finish();
  },
  // Service Depot: a deck vehicles drive onto (low: STRUCT_FLAT) under a white gantry with a repair arm, a small control booth.
  depot_allies(pal) {
    const m = new VModel(-2, -2, 74, 50, 30), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 48);
    vfill(m, 16, 8, 1.5, 58, 42, 2.2, K.roofD, M_METAL);
    vpaint(m, 16, 8, 1.5, 58, 42, 2.3, (x, y) => (x < 17 || x > 57 || y < 9 || y > 41 ? K.yellow : ((x + y) % 3) < 0.25 ? K.metalD : undefined), true);
    A.mark(16, 43, 58, 47, 1.5, (x, y) => ((x - y * 0.6) % 6 + 6) % 6 < 2.4, K.blue);
    for (const x of [14, 57]) A.block(x, 22, x + 3, 27, 1.5, 15, 1, { noBand: true });
    A.block(14, 22, 60, 27, 13, 15.5, 1);
    vfill(m, 34, 23.4, 7, 38, 25.6, 13, K.metalD, M_METAL); vfill(m, 33, 22.8, 6, 39, 26.2, 7.2, K.yellow, M_METAL); A.lamp(36, 24.5, 5.6, '#9ad0ff');
    A.block(2, 2, 14, 14, 1.5, 8, 2); A.ribbon(2, 2, 14, 14, 4.5, 6.8);
    return A.finish();
  },
  // Radar Dome: a white radome with facet seams on a rounded base with a ribbon of windows, a small dish and mast at its side.
  dome_allies(pal) {
    const m = new VModel(-2, -2, 50, 50, 40), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 48, 48);
    A.block(6, 6, 42, 42, 1.5, 8, 5); A.ribbon(6, 6, 42, 42, 3.5, 6);
    const cz = 15, R = 12.5;
    vfill(m, 24 - R, 24 - R, 8.5, 24 + R, 24 + R, cz + R, K.wallL, M_MATTE, (x, y, z) => (x - 24) ** 2 + (y - 24) ** 2 + (z - cz) ** 2 <= R * R);
    vpaint(m, 24 - R - 1, 24 - R - 1, 8.5, 24 + R + 1, 24 + R + 1, cz + R + 1, (x, y, z) => {
      const lat = Math.asin(Math.max(-1, Math.min(1, (z - cz) / R))), lon = Math.atan2(y - 24, x - 24), band = Math.floor(lat / 0.3);
      if (Math.abs(lat / 0.3 - Math.round(lat / 0.3)) < 0.09) return K.wallS;
      const step = Math.PI / (6 - Math.min(4, band)), off = (band % 2) * step / 2;
      if (Math.abs(((lon + off) / step) - Math.round((lon + off) / step)) * step * R * Math.cos(lat) < 0.22) return K.wallS;
    }, true);
    A.dish(40, 10, 8.5, 3); A.mast(8, 38, 8.5, 18);
    return A.finish();
  },
  // Airfield: a control tower (a white shaft, a glass cab) and a hangar on the west side (x < 28), the apron's asphalt with four
  // stands (AIRFIELD_SPOTS), lead-in lines and a dashed centre line.
  airfield_allies(pal) {
    const m = new VModel(-2, -2, 98, 74, 34), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 96, 72);
    vfill(m, 28, 2, 1.5, 95, 70, 2, K.asphalt, M_ROUGH);
    for (const [sx, sy] of [[40, 16], [74, 16], [40, 52], [74, 52]]) A.mark(sx - 10, sy - 10, sx + 10, sy + 10, 2, (x, y) => { const d = Math.hypot(x - sx, y - sy); return (d > 8.4 && d < 9.2) || (Math.abs(y - sy) < 0.4 && Math.abs(x - sx) < 6); }, K.yellow);
    A.mark(30, 33.4, 95, 34.6, 2, (x) => (x % 6) < 3.5);
    A.block(4, 4, 18, 18, 1.5, 6, 2);
    vcyl(m, 'z', 6, 22, 11, 11, 3.4, K.wall, M_MATTE); vpaint(m, 7, 7, 6, 15, 15, 22, (x, y, z) => (((z - 6) % 4) < 0.2 ? K.wallS : z > 19.6 && z < 20.8 ? K.blue : undefined), true);
    vcyl(m, 'z', 22, 25.5, 11, 11, 5.2, K.glass, M_GLASS); vpaint(m, 5.5, 5.5, 22, 16.5, 16.5, 25.5, (x, y, z) => (Math.abs(Math.atan2(y - 11, x - 11) % 0.6) < 0.08 ? K.metalD : z > 25 ? K.glassL : undefined), true);
    vcyl(m, 'z', 25.5, 26.5, 11, 11, 5.8, K.wallL, M_MATTE); vcyl(m, 'z', 26.5, 27, 11, 11, 4.5, K.roof, M_MATTE);
    A.mast(11, 11, 27, 32);
    A.block(2, 26, 26, 68, 1.5, 11, 2, { noRoof: true });
    vfill(m, 2.5, 26.5, 11, 25.5, 67.5, 16, K.roof, M_MATTE, (x, y, z) => z - 11 <= 4.6 * Math.sqrt(Math.max(0, 1 - ((x - 14) / 11.6) ** 2)));
    vpaint(m, 2.5, 26.5, 11, 25.5, 67.5, 16.5, (x, y) => ((y % 4) < 0.3 ? K.roofL : undefined), true);
    vfill(m, 25.2, 32, 1.5, 26.4, 62, 9.5, K.metal, M_METAL); vpaint(m, 25, 32, 1.5, 26.6, 62, 9.5, (x, y, z) => ((z % 1.2) < 0.3 ? K.metalD : undefined), true);
    return A.finish();
  },
  // Tech Center: a broad laboratory under a great ribbed glass dome, an antenna row and a dish on its east roof, a glazed
  // entrance wing in front.
  tech_allies(pal) {
    const m = new VModel(-2, -2, 74, 74, 48), A = alKit(m, pal), K = A.K;
    A.apron(0, 0, 72, 72);
    A.block(6, 8, 66, 50, 1.5, 12, 4); A.ribbon(6, 8, 66, 50, 5, 9);
    const cx = 30, cy = 28, R = 14;
    vfill(m, cx - R, cy - R, 12.5, cx + R, cy + R, 12.5 + R, K.glassL, M_GLASS, (x, y, z) => { const d = (x - cx) ** 2 + (y - cy) ** 2 + (z - 12.5) ** 2; return d <= R * R && d >= (R - 0.9) ** 2; });
    vpaint(m, cx - R, cy - R, 12.5, cx + R, cy + R, 12.5 + R, (x, y, z, c, mt, i) => {
      const a = Math.atan2(y - cy, x - cx), rib = Math.abs(((a / (Math.PI / 6)) % 1 + 1) % 1 - 0.5) > 0.44 || Math.abs((z - 12.5) % 3.5) < 0.3;
      if (rib) { m.mat[i] = M_METAL; return K.wallL; }
      return z > 22 ? '#a9c6dc' : undefined;
    }, true);
    vcyl(m, 'z', 12.5, 14, cx, cy, R + 0.8, K.wallL, M_MATTE, (x, y) => true);
    for (const [x, y] of [[58, 14], [61, 20], [58, 26]]) A.mast(x, y, 12.5, 26);
    A.dish(56, 40, 12.5, 4);
    A.block(14, 50, 42, 64, 1.5, 7, 2);
    vfill(m, 18, 63.4, 1.5, 38, 64.2, 5.6, K.glass, M_GLASS);
    vpaint(m, 18, 63.3, 1.5, 38, 64.3, 5.6, (x, y, z) => ((x % 2.5) < 0.3 ? K.metalD : undefined), true);
    for (const x of [13.5, 42.5]) A.lamp(x, 64.4, 6);
    return A.finish();
  },
  // Gun Turret's base (its head: HEADS.turret at (12, 12, 6)): a low rounded drum of white concrete, a blue band, a steel ring.
  turret_allies(pal) {
    const m = new VModel(-2, -2, 26, 26, 12), A = alKit(m, pal), K = A.K;
    A.apron(1, 1, 23, 23, 1);
    A.block(3, 3, 21, 21, 1, 5, 6, { noRoof: true });
    vfill(m, 3.7, 3.7, 5, 20.3, 20.3, 5.5, K.roof, M_MATTE);
    vcyl(m, 'z', 5, 6, 12, 12, 6.5, K.metalD, M_METAL);
    return A.finish();
  },
  // AA Gun's mount (HEADS.aagun at (12, 12, 1)): a round pad inside a low blast ring, open to the front.
  aagun_allies(pal) {
    const m = new VModel(-2, -2, 26, 26, 8), A = alKit(m, pal), K = A.K;
    vcyl(m, 'z', 0, 1, 12, 12, 11, K.apron, M_ROUGH);
    vfill(m, 0.5, 0.5, 1, 23.5, 23.5, 3, K.wall, M_MATTE, (x, y) => { const d = Math.hypot(x - 12, y - 12); return d > 9.6 && d < 11.2 && !(y > 18 && Math.abs(x - 12) < 4); });
    vpaint(m, 0.5, 0.5, 1, 23.5, 23.5, 3, (x, y, z) => (z > 1.8 && z < 2.4 ? K.blue : undefined), true);
    A.mark(2, 2, 22, 22, 1, (x, y) => { const d = Math.hypot(x - 12, y - 12); return d > 6.5 && d < 7.1; }, K.yellow);
    return A.finish();
  },
  // Pillbox: a rounded white bunker, a dark firing slit round its front and east, a blue band, a low cupola.
  pillbox_allies(pal) {
    const m = new VModel(-2, -2, 26, 26, 14), A = alKit(m, pal), K = A.K;
    A.apron(1, 1, 23, 23, 1);
    A.block(3, 3, 21, 21, 1, 7, 6, { roof: K.wallL });
    vpaint(m, 2.5, 2.5, 4, 21.5, 21.5, 5.2, (x, y, z) => (x > 13 || y > 13 ? K.dark : undefined), true);
    A.dome(12, 12, 7.5, 3.4);
    return A.finish();
  },
});

// Every structure not redesigned yet (the Soviet Power Plant and Refinery among them) gets the weathering pass, strong.
const lookStructs = (() => {
  const types = new Set(Object.keys(STRUCTURES)), atLoad = LOOK.structs;
  for (const type of types) {
    const old = STRUCTURES[type];
    STRUCTURES[type] = (pal, faction, cameo) => {
      if (!LOOK.structs) return old(pal, faction, cameo);
      const own = TS_MODELS[type + '_' + (faction === 'soviets' ? 'soviets' : 'allies')];
      return own ? own(pal, cameo) : tsWeather(old(pal, faction, cameo), true);
    };
  }
  const isS = (k) => k[0] === 'S' && [...types].some((t) => k.startsWith('S' + t) && /^(allies|soviets)/.test(k.slice(1 + t.length)));
  // The baked sheets hold the earlier structures: while the look's are on (from the start), refuse those pictures.
  if (atLoad) {
    const set0 = spriteCache2.set.bind(spriteCache2), any0 = spriteAny.set.bind(spriteAny);
    // (HD sheets baked with these models, manifest `structs`, are kept: tools/bake-sprites.js --hd)
    const baked = (k, v) => v && v.img && typeof ImageBitmap !== 'undefined' && v.img instanceof ImageBitmap && isS(k)
      && !(v.img._k > 1 && SpriteSheets.manifest && SpriteSheets.manifest.structs);
    spriteCache2.set = (k, v) => (baked(k, v) ? spriteCache2 : set0(k, v));
    spriteAny.set = (k, v) => (baked(k, v) ? spriteAny : any0(k, v));
  }
  // Switching in a running page (recorders): each state keeps its own models and sprites, swapped in and out.
  const stash = { true: null, false: null };
  function set(on) {
    if (LOOK.structs === on) return;
    const out = [];
    for (const M of [spriteCache2, spriteAny, modelCache]) { const e = []; for (const [k, v] of M) if (isS(k)) e.push([k, v]); for (const [k] of e) M.delete(k); out.push(e); }
    stash[LOOK.structs] = out;
    const back = stash[on];
    if (back) [spriteCache2, spriteAny, modelCache].forEach((M, i) => { for (const [k, v] of back[i]) M.set(k, v); });
    LOOK.structs = on;
    for (const c of [typeof lampCache !== 'undefined' && lampCache, typeof aliveCache !== 'undefined' && aliveCache, dmgSpotCache]) if (c) c.clear();
  }
  return { set };
})();
