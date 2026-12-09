'use strict';
// Red Horizon 3D prototype: the game's own voxel models (models.js, VModel: 1 voxel = 1 world pixel, z up) turned into
// triangle meshes. Only faces between a solid voxel and an empty one are kept, each corner darkened by the classic voxel
// ambient occlusion (how many of the three voxels round it, in front of the face, are solid), and neighbouring faces of the
// same colour and shading merged into one rectangle (greedy meshing). Plain data out (positions, normals, colours as
// typed arrays), so this file runs in Node too (r3d/test-vox.js counts triangles).
//
// Space: voxel (x, y, z) -> mesh (X = x, Y = z, Z = y), the same swap the renderer uses for the world (world x, y on the
// ground, height up). Colours are sRGB in the model; out linear (the renderer's lighting works in linear light).
//
// opts.step: n > 1 merges n x n x n blocks into one voxel first (the most common colour wins): fewer faces for big
// structures. opts.quant: colour channels rounded to multiples of this (fewer distinct colours, longer merges).
const VOX3 = (() => {
  const AO = [0.52, 0.7, 0.86, 1];
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

  function downsample(m, n, quant) {
    const W = Math.ceil(m.w / n), H = Math.ceil(m.h / n), D = Math.ceil(m.d / n), col = new Int32Array(W * H * D).fill(-1);
    const votes = new Map();
    for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      votes.clear(); let solid = 0, best = -1, bn = 0;
      for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const X = x * n + i, Y = y * n + j, Z = z * n + k;
        if (X >= m.w || Y >= m.h || Z >= m.d) continue;
        const c = m.col[(Z * m.h + Y) * m.w + X];
        if (c < 0) continue;
        solid++;
        const q = quantize(c, quant), v = (votes.get(q) || 0) + 1; votes.set(q, v);
        if (v > bn) { bn = v; best = q; }
      }
      // (a block counts as solid when at least a quarter of it is: thin parts such as rails and barrels survive)
      if (solid * 4 >= n * n * n || (solid && z * n < 2)) col[(z * H + y) * W + x] = best;
    }
    return { w: W, h: H, d: D, col, x0: m.x0 / n, y0: m.y0 / n, scale: n };
  }
  function quantize(c, q) {
    if (!q || q <= 1) return c;
    const r = Math.min(255, Math.round(((c >> 16) & 255) / q) * q), g = Math.min(255, Math.round(((c >> 8) & 255) / q) * q), b = Math.min(255, Math.round((c & 255) / q) * q);
    return (r << 16) | (g << 8) | b;
  }

  // dirs: [axis of the normal, sign, u axis, v axis]
  const DIRS = [[0, 1, 1, 2], [0, -1, 1, 2], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1]];

  function mesh(src, opts = {}) {
    const m = opts.step > 1 ? downsample(src, opts.step, opts.quant) : { w: src.w, h: src.h, d: src.d, col: opts.quant ? src.col.map((c) => (c < 0 ? c : quantize(c, opts.quant))) : src.col, x0: src.x0, y0: src.y0, scale: 1 };
    const dim = [m.w, m.h, m.d], S = m.scale;
    const solid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.h && z < m.d && m.col[(z * m.h + y) * m.w + x] >= 0;
    const pos = [], nor = [], colr = [], idx = [];
    const p = [0, 0, 0], q = [0, 0, 0];
    for (const [ax, sg, ua, va] of DIRS) {
      const U = dim[ua], V = dim[va];
      const key = new Float64Array(U * V);   // (colour << 8 | ao) + 1; 0: no face
      for (let s = 0; s < dim[ax]; s++) {
        key.fill(0);
        for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) {
          p[ax] = s; p[ua] = u; p[va] = v;
          const c = m.col[(p[2] * m.h + p[1]) * m.w + p[0]];
          if (c < 0) continue;
          q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; q[ax] += sg;
          if (solid(q[0], q[1], q[2])) continue;
          // ambient occlusion at the face's four corners (u-,v-), (u+,v-), (u+,v+), (u-,v+), from the layer in front of it
          let ao = 0;
          for (let k = 0; k < 4; k++) {
            const du = k === 1 || k === 2 ? 1 : -1, dv = k >= 2 ? 1 : -1;
            const a = [q[0], q[1], q[2]]; a[ua] += du; const s1 = solid(a[0], a[1], a[2]) ? 1 : 0;
            const b = [q[0], q[1], q[2]]; b[va] += dv; const s2 = solid(b[0], b[1], b[2]) ? 1 : 0;
            const cc = [q[0], q[1], q[2]]; cc[ua] += du; cc[va] += dv; const s3 = solid(cc[0], cc[1], cc[2]) ? 1 : 0;
            ao |= (s1 && s2 ? 0 : 3 - s1 - s2 - s3) << (k * 2);
          }
          key[v * U + u] = c * 256 + ao + 1;
        }
        // greedy: grow each unmerged face along u, then along v while the whole row matches
        for (let v = 0; v < V; v++) for (let u = 0; u < U;) {
          const k = key[v * U + u];
          if (!k) { u++; continue; }
          let wU = 1; while (u + wU < U && key[v * U + u + wU] === k) wU++;
          let wV = 1;
          grow: while (v + wV < V) { for (let i = 0; i < wU; i++) if (key[(v + wV) * U + u + i] !== k) break grow; wV++; }
          for (let j = 0; j < wV; j++) for (let i = 0; i < wU; i++) key[(v + j) * U + u + i] = 0;
          const raw = k - 1, ao = raw % 256, c = (raw - ao) / 256;
          emit(ax, sg, ua, va, s, u, v, wU, wV, c, ao);
          u += wU;
        }
      }
    }
    function emit(ax, sg, ua, va, s, u, v, wU, wV, c, ao) {
      const base = pos.length / 3, plane = sg > 0 ? s + 1 : s;
      const cs = [[u, v], [u + wU, v], [u + wU, v + wV], [u, v + wV]];
      const r = lin[(c >> 16) & 255], g = lin[(c >> 8) & 255], b = lin[c & 255];
      for (let k = 0; k < 4; k++) {
        const P = [0, 0, 0]; P[ax] = plane; P[ua] = cs[k][0]; P[va] = cs[k][1];
        // model (x, y, z) -> mesh (X, Y, Z) = (x, z, y), in world pixels, from the model's own origin
        pos.push((P[0] + m.x0) * S, P[2] * S, (P[1] + m.y0) * S);
        const n = [0, 0, 0]; n[ax] = sg; nor.push(n[0], n[2], n[1]);
        const a = AO[(ao >> (k * 2)) & 3]; colr.push(r * a, g * a, b * a);
      }
      // winding: counter-clockwise seen from outside, in mesh space (the swap is a mirror, so check rather than assume)
      const A = pos.slice(base * 3, base * 3 + 3), B = pos.slice(base * 3 + 3, base * 3 + 6), Cc = pos.slice(base * 3 + 6, base * 3 + 9);
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]];
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const N = nor.slice(base * 3, base * 3 + 3), ok = cr[0] * N[0] + cr[1] * N[1] + cr[2] * N[2] > 0;
      // split along the diagonal that keeps the occlusion smooth
      const a0 = (ao & 3) + ((ao >> 4) & 3), a1 = ((ao >> 2) & 3) + ((ao >> 6) & 3);
      const tris = a0 >= a1 ? [[0, 1, 2], [0, 2, 3]] : [[1, 2, 3], [1, 3, 0]];
      for (const [i, j, k] of tris) ok ? idx.push(base + i, base + j, base + k) : idx.push(base + i, base + k, base + j);
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(colr), idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), tris: idx.length / 3 };
  }
  // A model split in two by a test on each voxel (model coordinates): for a turret's barrel, which recoils on its own.
  function split(src, test) {
    const a = { x0: src.x0, y0: src.y0, w: src.w, h: src.h, d: src.d, col: new Int32Array(src.col.length).fill(-1) }, b = { ...a, col: new Int32Array(src.col.length).fill(-1) };
    for (let z = 0; z < src.d; z++) for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const i = (z * src.h + y) * src.w + x, c = src.col[i];
      if (c < 0) continue;
      (test(x + src.x0, y + src.y0, z) ? b : a).col[i] = c;
    }
    return [a, b];
  }
  // A structure baked for drawing at a distance: its shape as a heightfield (each column of voxels to its top), the flat tops
  // of equal height merged into rectangles and the walls between columns of different height merged into long strips, and
  // every face's own voxel colours (with a little occlusion) packed into one texture, a texel a voxel. So the roofline and
  // walls stay where they were and the colour detail (team-colour panels, windows, stripes) stays exact, from far fewer
  // triangles than a face per colour run. Overhangs are filled down to the ground (seen from above, the same shape).
  // opts.cell: n > 1 takes the tallest of each n x n block of columns and no texture: the cheap shadow proxy.
  function bake(m, opts = {}) {
    const n = opts.cell || 1, W = Math.ceil(m.w / n), Hh = Math.ceil(m.h / n), tex = n === 1;
    const at = (x, y, z) => (x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.h && z < m.d ? m.col[(z * m.h + y) * m.w + x] : -1);
    const top = new Int32Array(W * Hh);   // the column's height (voxels; 0: empty)
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      for (let z = m.d - 1; z >= 0; z--) if (at(x, y, z) >= 0) { const k = Math.floor(y / n) * W + Math.floor(x / n); top[k] = Math.max(top[k], z + 1); break; }
    }
    const H = (x, y) => (x < 0 || y < 0 || x >= W || y >= Hh ? 0 : top[y * W + x]);
    const quads = [];   // [kind, a, b, c, d, e] see below
    // tops: equal heights merged (greedy)
    const used = new Uint8Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W;) {
      const h = top[y * W + x];
      if (!h || used[y * W + x]) { x++; continue; }
      let wU = 1; while (x + wU < W && !used[y * W + x + wU] && top[y * W + x + wU] === h) wU++;
      let wV = 1;
      grow: while (y + wV < Hh) { for (let i = 0; i < wU; i++) if (used[(y + wV) * W + x + i] || top[(y + wV) * W + x + i] !== h) break grow; wV++; }
      for (let j = 0; j < wV; j++) for (let i = 0; i < wU; i++) used[(y + j) * W + x + i] = 1;
      quads.push(['top', x, y, wU, wV, h]);
      x += wU;
    }
    // walls: on each line between columns, runs of the same (low, high, facing) merged
    for (let b = 0; b <= W; b++) for (let y = 0; y < Hh;) {
      const ha = H(b - 1, y), hb = H(b, y);
      if (ha === hb) { y++; continue; }
      let r = 1; while (y + r < Hh && H(b - 1, y + r) === ha && H(b, y + r) === hb) r++;
      quads.push(['x', b, y, r, Math.min(ha, hb), Math.max(ha, hb), ha > hb ? 1 : -1]);
      y += r;
    }
    for (let b = 0; b <= Hh; b++) for (let x = 0; x < W;) {
      const ha = H(x, b - 1), hb = H(x, b);
      if (ha === hb) { x++; continue; }
      let r = 1; while (x + r < W && H(x + r, b - 1) === ha && H(x + r, b) === hb) r++;
      quads.push(['y', b, x, r, Math.min(ha, hb), Math.max(ha, hb), ha > hb ? 1 : -1]);
      x += r;
    }
    // the texture: a rectangle of texels for each face (1 texel of border, copied from its edge), packed in shelves
    let TW = 0, TH = 0, rects = [];
    if (tex) {
      const sizes = quads.map((q) => (q[0] === 'top' ? [q[3], q[4]] : [q[3], q[5] - q[4]]));
      const area = sizes.reduce((s, [a, b]) => s + (a + 2) * (b + 2), 0);
      TW = 64; while (TW * TW < area * 1.4) TW *= 2;
      let sx = 0, sy = 0, sh = 0;
      const order = sizes.map((_, i) => i).sort((i, j) => sizes[j][1] - sizes[i][1]);
      rects = new Array(quads.length);
      for (const i of order) {
        const [a, b] = sizes[i];
        if (sx + a + 2 > TW) { sx = 0; sy += sh; sh = 0; }
        rects[i] = [sx + 1, sy + 1]; sx += a + 2; sh = Math.max(sh, b + 2);
      }
      TH = sy + sh;
    }
    const data = tex ? new Uint8Array(TW * TH * 4) : null;
    // the colour on a face at voxel (x, y, z): that voxel's, or where the column is hollow there, the nearest one above it
    const colAt = (x, y, z) => { for (let k = z; k < m.d; k++) { const c = at(x, y, k); if (c >= 0) return c; } for (let k = z - 1; k >= 0; k--) { const c = at(x, y, k); if (c >= 0) return c; } return 0x808080; };
    const put = (tx, ty, c, a) => { const o = (ty * TW + tx) * 4; data[o] = ((c >> 16) & 255) * a; data[o + 1] = ((c >> 8) & 255) * a; data[o + 2] = (c & 255) * a; data[o + 3] = 255; };
    const pos = [], nor = [], uv = [], idx = [], S = m.scale || 1;
    const P = (x, y, z) => [(x + m.x0) * S, z * S, (y + m.y0) * S];   // model (x, y, z) -> mesh (x, z, y), as mesh()
    const quad = (c4, N, uvs) => {
      const base = pos.length / 3;
      for (let k = 0; k < 4; k++) { pos.push(...c4[k]); nor.push(...N); if (tex) uv.push(uvs[k][0] / TW, uvs[k][1] / TH); }
      const A = c4[0], B = c4[1], C = c4[2], e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cr[0] * N[0] + cr[1] * N[1] + cr[2] * N[2] > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    quads.forEach((q, i) => {
      const [ox, oy] = tex ? rects[i] : [0, 0];
      if (q[0] === 'top') {
        const [, x, y, wU, wV, h] = q;
        if (tex) for (let j = -1; j <= wV; j++) for (let k = -1; k <= wU; k++) {
          const X = x + Math.min(wU - 1, Math.max(0, k)), Y = y + Math.min(wV - 1, Math.max(0, j));
          let occ = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && at(X + dx, Y + dy, h) >= 0) occ++;
          put(ox + k, oy + j, colAt(X, Y, h - 1), 1 - 0.07 * occ);
        }
        quad([P(x * n, y * n, h), P((x + wU) * n, y * n, h), P((x + wU) * n, (y + wV) * n, h), P(x * n, (y + wV) * n, h)], [0, 1, 0],
          [[ox, oy], [ox + wU, oy], [ox + wU, oy + wV], [ox, oy + wV]]);
        // the shadow proxy is closed underneath: a shadow map draws a material's back faces, and without a floor the
        // block's only back faces from the sun are its far walls (an outline for a shadow)
        if (!tex) quad([P(x * n, y * n, 0), P((x + wU) * n, y * n, 0), P((x + wU) * n, (y + wV) * n, 0), P(x * n, (y + wV) * n, 0)], [0, -1, 0]);
      } else {
        const [ax, b, s0, r, lo, hi, sg] = q, hgt = hi - lo;
        // the solid side's column: b - 1 facing +, b facing -
        if (tex) for (let j = -1; j <= hgt; j++) for (let k = -1; k <= r; k++) {
          const t = s0 + Math.min(r - 1, Math.max(0, k)), z = lo + Math.min(hgt - 1, Math.max(0, j)), c0 = sg > 0 ? b - 1 : b;
          // (what shows looking straight in at that height: the first solid voxel from the face inward; else the column's)
          let c = -1;
          for (let d = 0; d < (ax === 'x' ? m.w : m.h) && c < 0; d++) { const e = c0 - sg * d; c = ax === 'x' ? at(e, t, z) : at(t, e, z); }
          const [X, Y] = ax === 'x' ? [c0, t] : [t, c0];
          put(ox + k, oy + j, c >= 0 ? c : colAt(X, Y, z), z === lo ? 0.8 : z === lo + 1 ? 0.9 : 1);   // (darker where it meets the roof or ground below)
        }
        const c4 = ax === 'x'
          ? [P(b * n, s0 * n, lo), P(b * n, (s0 + r) * n, lo), P(b * n, (s0 + r) * n, hi), P(b * n, s0 * n, hi)]
          : [P(s0 * n, b * n, lo), P((s0 + r) * n, b * n, lo), P((s0 + r) * n, b * n, hi), P(s0 * n, b * n, hi)];
        const N = ax === 'x' ? [sg, 0, 0] : [0, 0, sg];
        quad(c4, N, [[ox, oy], [ox + r, oy], [ox + r, oy + hgt], [ox, oy + hgt]]);
      }
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: tex ? new Float32Array(uv) : null, idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
      tris: idx.length / 3, tex: tex ? { w: TW, h: TH, data } : null };
  }
  return { mesh, split, lin, bake };
})();
if (typeof module !== 'undefined') module.exports = VOX3;
