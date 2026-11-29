'use strict';
// Voxel model files, read and written in Node (tools/import-voxels.js, tools/export-vxl.js, tools/sim/vxl-test.js):
//  - VXL with HVA: the voxel format of Tiberian Sun and Red Alert 2 (a model is one or more sections, "limbs", each a
//    grid of voxels holding a palette index and a normal index; the HVA holds each limb's placement per frame). Laid out
//    as the community's documentation of the format describes it (ModEnc, OpenRA's VxlReader / HvaReader).
//  - .pal: 256 RGB colours, 768 bytes (6-bit VGA values, 0-63, or 8-bit).
//  - MagicaVoxel .vox: SIZE / XYZI models and an RGBA palette (index i uses palette entry i - 1); read and written.
// Normals in a VXL are indices into the game's own table of directions; they are not read (the game works normals out
// from the model's shape) and are written as 0, so an editor's "auto normals" should be run on an exported model before
// it goes into another game.

const VXL_MAGIC = 'Voxel Animation';

function readVXL(buf) {
  const b = Buffer.from(buf);
  if (b.toString('latin1', 0, 15) !== VXL_MAGIC) throw new Error('not a VXL file');
  const limbN = b.readUInt32LE(20), bodySize = b.readUInt32LE(28);
  const palette = [];
  for (let i = 0; i < 256; i++) palette.push([b[34 + i * 3], b[35 + i * 3], b[36 + i * 3]]);
  const remap = [b[32], b[33]];
  const body = 802 + 28 * limbN, tail = body + bodySize, limbs = [];
  for (let l = 0; l < limbN; l++) {
    const h = 802 + 28 * l, t = tail + 92 * l;
    const name = b.toString('latin1', h, h + 16).replace(/\0.*$/s, '');
    const spanStart = b.readUInt32LE(t), spanEnd = b.readUInt32LE(t + 4), spanData = b.readUInt32LE(t + 8), scale = b.readFloatLE(t + 12);
    const transform = []; for (let i = 0; i < 12; i++) transform.push(b.readFloatLE(t + 16 + i * 4));
    const bounds = []; for (let i = 0; i < 6; i++) bounds.push(b.readFloatLE(t + 64 + i * 4));
    const size = [b[t + 88], b[t + 89], b[t + 90]], normalType = b[t + 91];
    const voxels = [];   // [x, y, z, colour, normal]
    const [sx, sy, sz] = size, data = body + spanData;
    for (let i = 0; i < sx * sy; i++) {
      const start = b.readInt32LE(body + spanStart + i * 4);
      if (start === -1) continue;
      const x = i % sx, y = Math.floor(i / sx);
      let p = data + start, z = 0, guard = 0;
      do {
        z += b[p++];
        const n = b[p++];
        for (let j = 0; j < n; j++) { voxels.push([x, y, z, b[p], b[p + 1]]); p += 2; z++; }
        p++;   // (the count again)
      } while (z < sz && ++guard < 512);
    }
    limbs.push({ name, scale, transform, bounds, size, normalType, voxels, spanEnd });
  }
  return { limbs, palette, remap };
}

// limbs: [{ name, size: [w, h, d], bounds?, scale?, voxels: [[x, y, z, colour, normal?]] }]; palette: 256 [r, g, b] (8-bit).
function writeVXL(limbs, palette) {
  const bodies = [], tails = [];
  let bodySize = 0;
  for (const L of limbs) {
    const [sx, sy, sz] = L.size;
    if (sx > 255 || sy > 255 || sz > 255) throw new Error(`limb ${L.name} is over 255 voxels a side`);
    const cols = new Map();
    for (const v of L.voxels) { const k = v[1] * sx + v[0]; if (!cols.has(k)) cols.set(k, []); cols.get(k).push(v); }
    const starts = Buffer.alloc(sx * sy * 4), ends = Buffer.alloc(sx * sy * 4), parts = [];
    let off = 0;
    for (let i = 0; i < sx * sy; i++) {
      const c = cols.get(i);
      if (!c) { starts.writeInt32LE(-1, i * 4); ends.writeInt32LE(-1, i * 4); continue; }
      c.sort((a, b) => a[2] - b[2]);
      const bytes = [];
      let z = 0;
      for (let j = 0; j < c.length;) {
        let k = j; while (k + 1 < c.length && c[k + 1][2] === c[k][2] + 1) k++;
        const n = k - j + 1;
        bytes.push(c[j][2] - z, n);
        for (let q = j; q <= k; q++) bytes.push(c[q][3], c[q][4] || 0);
        bytes.push(n);
        z = c[k][2] + 1; j = k + 1;
      }
      if (z < sz) bytes.push(sz - z, 0, 0);   // (the rest of the column, empty)
      starts.writeInt32LE(off, i * 4); ends.writeInt32LE(off + bytes.length - 1, i * 4);
      parts.push(Buffer.from(bytes)); off += bytes.length;
    }
    const data = Buffer.concat(parts);
    const spanStart = bodySize, spanEnd = bodySize + starts.length, spanData = spanEnd + ends.length;
    bodies.push(starts, ends, data);
    bodySize += starts.length + ends.length + data.length;
    const t = Buffer.alloc(92);
    t.writeUInt32LE(spanStart, 0); t.writeUInt32LE(spanEnd, 4); t.writeUInt32LE(spanData, 8);
    t.writeFloatLE(L.scale || 1 / 12, 12);
    [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0].forEach((v, i) => t.writeFloatLE(v, 16 + i * 4));
    const bd = L.bounds || [-sx / 2, -sy / 2, 0, sx / 2, sy / 2, sz];
    bd.forEach((v, i) => t.writeFloatLE(v, 64 + i * 4));
    t[88] = sx; t[89] = sy; t[90] = sz; t[91] = 4;   // (4: Red Alert 2's set of normals)
    tails.push(t);
  }
  const head = Buffer.alloc(802 + 28 * limbs.length);
  head.write(VXL_MAGIC, 0, 'latin1');
  head.writeUInt32LE(1, 16); head.writeUInt32LE(limbs.length, 20); head.writeUInt32LE(limbs.length, 24); head.writeUInt32LE(bodySize, 28);
  head[32] = 16; head[33] = 31;
  for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) head[34 + i * 3 + c] = (palette[i] || [0, 0, 0])[c] >> 2;   // (6-bit, as the games keep it)
  limbs.forEach((L, l) => { const h = 802 + 28 * l; head.write(L.name.slice(0, 15), h, 'latin1'); head.writeUInt32LE(l, h + 16); head.writeUInt32LE(1, h + 20); head.writeUInt32LE(0, h + 24); });
  return Buffer.concat([head, ...bodies, ...tails]);
}

// frames[f][limb] = 12 numbers, a 3 x 4 matrix row by row (rotation, then translation in the last column).
function readHVA(buf) {
  const b = Buffer.from(buf), frameN = b.readUInt32LE(16), limbN = b.readUInt32LE(20), names = [];
  for (let i = 0; i < limbN; i++) names.push(b.toString('latin1', 24 + i * 16, 40 + i * 16).replace(/\0.*$/s, ''));
  const frames = [];
  let p = 24 + limbN * 16;
  for (let f = 0; f < frameN; f++) {
    const fr = [];
    for (let l = 0; l < limbN; l++) { const m = []; for (let i = 0; i < 12; i++) { m.push(b.readFloatLE(p)); p += 4; } fr.push(m); }
    frames.push(fr);
  }
  return { names, frames };
}
function writeHVA(name, limbNames, frames) {
  frames = frames || [limbNames.map(() => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])];
  const b = Buffer.alloc(24 + limbNames.length * 16 + frames.length * limbNames.length * 48);
  b.write(name.slice(0, 15), 0, 'latin1'); b.writeUInt32LE(frames.length, 16); b.writeUInt32LE(limbNames.length, 20);
  limbNames.forEach((n, i) => b.write(n.slice(0, 15), 24 + i * 16, 'latin1'));
  let p = 24 + limbNames.length * 16;
  for (const fr of frames) for (const m of fr) for (const v of m) { b.writeFloatLE(v, p); p += 4; }
  return b;
}

// 768 bytes; 6-bit values (all 0-63) are widened to 8-bit.
function readPAL(buf) {
  const b = Buffer.from(buf), six = b.subarray(0, 768).every((v) => v < 64), out = [];
  for (let i = 0; i < 256; i++) out.push([0, 1, 2].map((c) => (six ? (b[i * 3 + c] << 2) | (b[i * 3 + c] >> 4) : b[i * 3 + c])));
  return out;
}
function writePAL(palette) { const b = Buffer.alloc(768); for (let i = 0; i < 256; i++) for (let c = 0; c < 3; c++) b[i * 3 + c] = (palette[i] || [0, 0, 0])[c] >> 2; return b; }

function readVOX(buf) {
  const b = Buffer.from(buf);
  if (b.toString('latin1', 0, 4) !== 'VOX ') throw new Error('not a MagicaVoxel file');
  const models = [];
  let palette = null, size = null;
  const walk = (p, end) => {
    while (p + 12 <= end) {
      const id = b.toString('latin1', p, p + 4), n = b.readUInt32LE(p + 4), kids = b.readUInt32LE(p + 8), c = p + 12;
      if (id === 'SIZE') size = [b.readUInt32LE(c), b.readUInt32LE(c + 4), b.readUInt32LE(c + 8)];
      else if (id === 'XYZI') {
        const k = b.readUInt32LE(c), voxels = [];
        for (let i = 0; i < k; i++) voxels.push([b[c + 4 + i * 4], b[c + 5 + i * 4], b[c + 6 + i * 4], b[c + 7 + i * 4]]);
        models.push({ size, voxels });
      } else if (id === 'RGBA') {
        palette = [[0, 0, 0]];
        for (let i = 0; i < 255; i++) palette.push([b[c + i * 4], b[c + i * 4 + 1], b[c + i * 4 + 2]]);
      }
      if (kids) walk(c + n, c + n + kids);
      p = c + n + kids;
    }
  };
  walk(8, b.length);
  if (!palette) { palette = [[0, 0, 0]]; for (let i = 1; i < 256; i++) { const v = 40 + Math.round(i * 200 / 255); palette.push([v, v, v]); } }   // (no palette in the file: greys)
  return { models, palette };
}

// models: [{ size: [x, y, z], voxels: [[x, y, z, colour 1-255]] }]; palette: as readVOX gives it (index i is palette[i]).
function writeVOX(models, palette) {
  const chunk = (id, content, kids) => { const h = Buffer.alloc(12); h.write(id, 0, 'latin1'); h.writeUInt32LE(content.length, 4); h.writeUInt32LE(kids ? kids.length : 0, 8); return Buffer.concat([h, content, kids || Buffer.alloc(0)]); };
  const parts = [];
  for (const m of models) {
    const sz = Buffer.alloc(12); m.size.forEach((v, i) => sz.writeUInt32LE(v, i * 4)); parts.push(chunk('SIZE', sz));
    const xyzi = Buffer.alloc(4 + m.voxels.length * 4); xyzi.writeUInt32LE(m.voxels.length, 0);
    m.voxels.forEach((v, i) => { for (let k = 0; k < 4; k++) xyzi[4 + i * 4 + k] = v[k]; });
    parts.push(chunk('XYZI', xyzi));
  }
  const rgba = Buffer.alloc(1024);
  for (let i = 0; i < 255; i++) { const c = palette[i + 1] || [0, 0, 0]; rgba[i * 4] = c[0]; rgba[i * 4 + 1] = c[1]; rgba[i * 4 + 2] = c[2]; rgba[i * 4 + 3] = 255; }
  parts.push(chunk('RGBA', rgba));
  const head = Buffer.alloc(8); head.write('VOX ', 0, 'latin1'); head.writeUInt32LE(150, 4);
  return Buffer.concat([head, chunk('MAIN', Buffer.alloc(0), Buffer.concat(parts))]);
}

// A default palette for VXL files that carry none (all black): greys, with RA2's remap range (16-31) a red ramp.
function defaultPalette() {
  const p = [];
  for (let i = 0; i < 256; i++) { const v = Math.round(i * 255 / 255); p.push([v, v, v]); }
  for (let i = 16; i < 32; i++) { const t = 1 - (i - 16) / 15; p[i] = [Math.round(60 + 195 * t), Math.round(20 + 60 * t * t), Math.round(20 + 50 * t * t)]; }
  return p;
}

module.exports = { readVXL, writeVXL, readHVA, writeHVA, readPAL, writePAL, readVOX, writeVOX, defaultPalette };
