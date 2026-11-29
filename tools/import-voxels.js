'use strict';
// Imports custom vehicle models into the game: reads every voxels/<name>/model.json and writes src/voxmodels.js
// (VOX_IMPORTS), which src/vxl.js draws the named unit types from instead of their models in models.js.
//   node tools/import-voxels.js <repo>          write src/voxmodels.js
//   node tools/import-voxels.js <repo> --check  exit 1 if src/voxmodels.js is not what the folders make
// model.json (see voxels/README.md):
//   { "unit": "htank",                          the unit type (data.js UNIT_DEFS) it draws
//     "hull": "htank.vxl", "turret": "htanktur.vxl", "barrel": "htankbarl.vxl",   .vxl or .vox ("file.vox#1": its second model)
//     "hva": { "hull": "htank.hva" },           per part, optional (else <file>.hva next to it, if there is one)
//     "palette": "unit.pal",                    optional (else the VXL's own, or for .vox its RGBA chunk)
//     "remap": [16, 31],                        palette indices that take the side's colours (default 16-31 for VXL)
//     "remapBy": "colour",                      their shade from the painted colour's brightness (default: from the index, as RA2)
//     "pivots": { "hull": [x, y, z], "turret": [..], "turretGun": [..], "barrel": [..] }   .vox parts' attachment points
//     "glow": [], "matte": false,               palette indices that glow; everything matte instead of metal
//     "fit": true, "scale": 1,                  fit: scaled to the unit's length in data.js; else scale
//     "rotate": 0, "flipY": false,              turn the model (degrees about the vertical) so its front is +x
//     "turretX": 0, "turretZ": null,            the turret's pivot ahead of the middle, and its height (default: where it sits)
//     "pitch": 0 }                              the barrel raised, in degrees
const fs = require('fs'), path = require('path');
const F = require('./voxel-formats.js');
//   --dir <folder> --out <file>: read and write elsewhere (tools/sim/vxl-test.js)
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const root = args[0], flag = args.includes('--check') ? '--check' : null;
if (!root) { console.log('usage: node tools/import-voxels.js <repo> [--check]'); process.exit(2); }
const dir = opt('--dir') || path.join(root, 'voxels'), out = opt('--out') || path.join(root, 'src/voxmodels.js');

// One part's voxels as [x, y, z, colour] in the model's frame, with the palette it came with.
// raw: a .vox part left in its file's own coordinates (placed by model.json "pivots").
function loadPart(base, file, hvaFile, cfg, raw) {
  const [name, sub] = file.split('#'), p = path.join(base, name), buf = fs.readFileSync(p), vox = [];
  let palette = null, unit = 1, centre = [0, 0];
  if (/\.vox$/i.test(name)) {
    const v = F.readVOX(buf), mdl = v.models[sub ? +sub : 0];
    if (!mdl) throw new Error(`${file}: no model ${sub || 0}`);
    palette = v.palette;
    const [sx, sy] = mdl.size, cx = raw ? 0 : Math.floor(sx / 2), cy = raw ? 0 : Math.floor(sy / 2);
    for (const [x, y, z, c] of mdl.voxels) vox.push([x - cx, y - cy, z, c]);   // (MagicaVoxel models are centred)
    centre = [Math.floor(sx / 2), Math.floor(sy / 2)];
  } else {
    const v = F.readVXL(buf);
    if (v.palette.some((c) => c[0] || c[1] || c[2])) palette = v.palette.map((c) => c.map((x) => (x << 2) | (x >> 4)));
    let hva = null;
    const hp = hvaFile ? path.join(base, hvaFile) : p.replace(/\.vxl$/i, '.hva');
    if (fs.existsSync(hp)) hva = F.readHVA(fs.readFileSync(hp));
    v.limbs.forEach((L, li) => {
      if (sub && L.name !== sub) return;
      const det = [0, 1, 2].map((a) => (L.bounds[a + 3] - L.bounds[a]) / L.size[a]);
      if (li === 0) unit = det[0] || 1;
      const m = hva && hva.frames[0] && hva.frames[0][li] ? hva.frames[0][li] : L.transform;
      const T = [m[3] * L.scale * det[0], m[7] * L.scale * det[1], m[11] * L.scale * det[2]];   // (the placement's offset, as OpenRA reads it)
      for (const [x, y, z, c] of L.voxels) {
        const q = [L.bounds[0] + (x + 0.5) * det[0], L.bounds[1] + (y + 0.5) * det[1], L.bounds[2] + (z + 0.5) * det[2]];
        const w = [0, 1, 2].map((r) => m[r * 4] * q[0] + m[r * 4 + 1] * q[1] + m[r * 4 + 2] * q[2] + T[r]);
        vox.push([w[0] / unit, w[1] / unit, w[2] / unit, c].map((a, i) => (i < 3 ? Math.floor(a) : a)));
      }
    });
  }
  const turn = (((cfg.rotate || 0) % 360) + 360) % 360;
  for (const v of vox) {
    if (cfg.flipY) v[1] = -v[1] - 1;
    for (let r = 0; r < turn / 90; r++) { const x = v[0]; v[0] = -v[1] - 1; v[1] = x; }
  }
  return { vox, palette, vxl: !/\.vox$/i.test(name), centre };
}
// A part as stored: its corner, size and voxels relative to the corner, base64 (x, y, z, colour bytes).
// Voxels shut in on all six sides are left out (the game fills a model's sealed inside back in: vxl.js importModel), so a
// solid model is stored as its shell.
function pack(vox) {
  const filled = new Set(vox.map((v) => `${v[0]},${v[1]},${v[2]}`));
  const shut = (x, y, z) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, b, c]) => filled.has(`${x + a},${y + b},${z + c}`));
  vox = vox.filter((v) => !shut(v[0], v[1], v[2]));
  const x0 = Math.min(...vox.map((v) => v[0])), y0 = Math.min(...vox.map((v) => v[1]));
  const w = Math.max(...vox.map((v) => v[0])) - x0 + 1, h = Math.max(...vox.map((v) => v[1])) - y0 + 1, d = Math.max(...vox.map((v) => v[2])) + 1;
  if (w > 255 || h > 255 || d > 255) throw new Error('a part is over 255 voxels a side');
  const seen = new Set(), bytes = [];
  for (const [x, y, z, c] of vox) {
    if (z < 0) continue;
    const k = `${x},${y},${z}`; if (seen.has(k)) continue; seen.add(k);
    bytes.push(x - x0, y - y0, z, c);
  }
  return { x0, y0, w, h, d, v: Buffer.from(bytes).toString('base64') };
}
function importOne(name) {
  const base = path.join(dir, name);
  let cfg = JSON.parse(fs.readFileSync(path.join(base, 'model.json'), 'utf8'));
  if (!cfg.unit || !cfg.hull) throw new Error(`voxels/${name}/model.json needs "unit" and "hull"`);
  const parts = {}, P = cfg.pivots;
  if (P && (cfg.rotate || cfg.flipY)) throw new Error(`voxels/${name}: "pivots" are in the files' own coordinates; turn the files instead of using rotate / flipY`);
  for (const k of ['hull', 'turret', 'barrel']) if (cfg[k]) parts[k] = loadPart(base, cfg[k], cfg.hva && cfg.hva[k], cfg, !!P && k !== 'hull');
  // "pivots" (.vox parts, which do not record where they sit on each other), each in its own file's voxel coordinates:
  // hull: where the turret turns on the hull; turret: the turret's own turning point; turretGun: where the barrel
  // attaches on the turret; barrel: the barrel's own attachment point. The turret must turn on the hull's centre line.
  if (P && parts.turret) {
    const H = [P.hull[0] - parts.hull.centre[0], P.hull[1] - parts.hull.centre[1], P.hull[2]], T = P.turret;
    if (H[1] !== 0) throw new Error(`voxels/${name}: the turret pivot is ${H[1]} off the hull's centre line`);
    for (const v of parts.turret.vox) for (let a = 0; a < 3; a++) v[a] += H[a] - T[a];
    if (parts.barrel) { const A = P.turretGun, B = P.barrel; for (const v of parts.barrel.vox) for (let a = 0; a < 3; a++) v[a] += H[a] + A[a] - T[a] - B[a]; }
    cfg = Object.assign({}, cfg, { turretX: H[0] });
  }
  let palette = cfg.palette ? F.readPAL(fs.readFileSync(path.join(base, cfg.palette))) : (parts.hull.palette || F.defaultPalette());
  const hull = parts.hull.vox, zh = Math.min(...hull.map((v) => v[2]));
  for (const v of hull) v[2] -= zh;
  const e = { src: path.basename(dir) + '/' + name, fit: cfg.fit !== false, scale: cfg.scale || 1, remap: cfg.remap || (parts.hull.vxl ? [16, 31] : null), glow: cfg.glow || [], matte: !!cfg.matte, pitch: cfg.pitch || 0 };
  if (cfg.remapBy === 'colour') e.remapBy = 'colour';
  if (cfg.detail) e.detail = cfg.detail;
  if (cfg.native) e.native = cfg.native;
  if (cfg.look) e.look = cfg.look;
  e.hull = pack(hull);
  e.len = e.hull.w;
  if (parts.turret) {
    const tx = cfg.turretX || 0, gun = parts.turret.vox.concat(parts.barrel ? parts.barrel.vox : []), zb = Math.min(...gun.map((v) => v[2]));
    for (const v of gun) { v[0] -= tx; v[2] -= zb; }
    e.turretX = tx; e.turretZ = cfg.turretZ !== undefined && cfg.turretZ !== null ? cfg.turretZ : zb - zh;
    e.turret = pack(parts.turret.vox);
    if (parts.barrel) e.barrel = pack(parts.barrel.vox);
  }
  e.pal = palette.map(([r, g, b]) => (r << 16) | (g << 8) | b);
  return [cfg.unit, e];
}

const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'model.json'))).sort() : [];
const entries = names.map(importOne);
let text = `'use strict';
// Imported vehicle models (src/vxl.js draws these unit types from them). Written by tools/import-voxels.js from
// voxels/*/model.json: do not edit by hand; change the files there and run it again.
const VOX_IMPORTS = {
`;
for (const [unit, e] of entries) text += `  ${JSON.stringify(unit)}: ${JSON.stringify(e)},\n`;
text += '};\n';
if (flag === '--check') {
  const ok = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text;
  console.log(ok ? 'voxmodels.js up to date' : 'voxmodels.js STALE: run node tools/import-voxels.js <repo>');
  process.exit(ok ? 0 : 1);
}
fs.writeFileSync(out, text);
console.log(`src/voxmodels.js: ${entries.length} model(s)${entries.length ? ': ' + entries.map((e) => e[0] + ' (' + e[1].src + ')').join(', ') : ''}`);
