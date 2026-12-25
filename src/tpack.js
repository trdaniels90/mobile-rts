'use strict';
// The terrain pack (owner, 2026-11-29: a Red Horizon terrain prototype made to the game's spec, built by
// tools/tpack/build.py; made the standard look the same day, "It should be the standard going forward"; notes: "Terrain
// pack" in docs/NOTES.md). Its ground textures, trees and rocks are the game's own files now (textures/, pics/trees.webp,
// pics/rocks.webp; the earlier ones are in backup/assets-2026-11-29/). Here: the trees' and rocks' tables, and the cliff face.
// Elsewhere, marked TPACK.on: rocky banks and narrow tracks (art.js groundPixels), faint foam (look.js drawWater) and the
// grade (look.js TPACK_MOOD).

// The trees' and rocks' tables (tpack/defs.json): [x, w, h, ox, oy] at 4 px a screen px, set over models.js TREE_PICS and
// ROCK_PICS before their pictures load (here, not there: the sprite bake hashes models.js).
const TPACK_DEFS = {
  trees: [[0, 165, 211, -15.28, -42.61], [167, 135, 173, -12.53, -34.94], [304, 190, 243, -17.57, -49.0], [496, 183, 217, -16.44, -44.0], [681, 150, 178, -13.48, -36.08], [833, 210, 250, -18.91, -50.6], [1045, 159, 198, -14.13, -39.83], [1206, 130, 162, -11.59, -32.66], [1338, 183, 228, -16.25, -45.8], [1523, 157, 211, -13.43, -42.61], [1682, 129, 173, -11.01, -34.94], [1813, 181, 243, -15.44, -49.0], [1996, 157, 193, -11.81, -38.91], [2155, 129, 158, -9.68, -31.91], [2286, 181, 222, -13.58, -44.75], [2469, 232, 222, -20.15, -44.93], [2703, 197, 189, -17.13, -38.19], [2902, 250, 209, -17.6, -42.15], [3154, 212, 178, -14.96, -35.83], [3368, 165, 202, -14.36, -40.76], [3535, 135, 166, -11.78, -33.42], [3672, 190, 232, -16.51, -46.87], [3864, 191, 191, -17.14, -38.44], [4057, 162, 162, -14.57, -32.67], [4221, 165, 211, -15.28, -42.61], [4388, 135, 173, -12.53, -34.94], [4525, 190, 243, -17.57, -49.0], [4717, 183, 217, -16.44, -44.0], [4902, 150, 178, -13.48, -36.08], [5054, 210, 250, -18.91, -50.6], [5266, 159, 198, -14.13, -39.83], [5427, 130, 162, -11.59, -32.66], [5559, 183, 228, -16.25, -45.8], [5744, 157, 211, -13.43, -42.61], [5903, 129, 173, -11.01, -34.94], [6034, 181, 243, -15.44, -49.0]],
  pine: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 19, 20, 21, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35], tree: [15, 16, 17, 18, 22, 23],
  rocks: [[0, 243, 175, -31.11, -41.32], [245, 236, 141, -22.75, -32.96], [483, 180, 110, -21.12, -25.54], [665, 102, 59, -13.0, -13.46], [769, 106, 65, -12.3, -14.86], [877, 80, 43, -7.43, -9.29]],
};
Object.assign(TREE_PICS, { items: TPACK_DEFS.trees, tree: TPACK_DEFS.tree, pine: TPACK_DEFS.pine });
ROCK_PICS.items = TPACK_DEFS.rocks;

// The cliff face (tpack/cliff.js, 470 x 96 RGB) put into CLIFF_TEX (src/cliffpic.js), which look.js cliffRock3D reads.
(() => {
  const s = atob(TPACK_CLIFF.b64), d = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i);
  Object.assign(CLIFF_TEX, { w: TPACK_CLIFF.w, h: TPACK_CLIFF.h, d });
})();

// Every tree in the tables gets its own sprite (2026-11-29: each V2 pine at three sizes, each leafy tree at two), not only
// as many as models.js buildScenery makes (6 and 5): art.js groundPainter calls this after buildScenery. The tune
// (art.js TERRAIN_TUNE canopyW): each canopy drawn narrower, about its trunk.
function tpackNarrow(s) {
  const f = TERRAIN_TUNE.canopyW;
  if (f === 1 || !s.img || s.narrow) return s;
  const c = mkCanvas(Math.max(1, Math.round(s.img.width * f)), s.img.height), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(s.img, 0, 0, c.width, c.height);
  if (s.img._k) c._k = s.img._k;
  return Object.assign(s, { img: c, ox: s.ox * f, narrow: true });
}
function tpackScenery() {
  for (const [arr, list] of [[scenery.trees, TREE_PICS.tree], [scenery.pines, TREE_PICS.pine]]) {
    if (!arr.length) continue;
    const base = arr.length;
    while (arr.length < list.length) arr.push(Object.assign({}, arr[arr.length % base]));
    if (treePicImg) arr.forEach((s, i) => { delete s.narrow; tpackNarrow(Object.assign(s, treePicSprite(list[i % list.length]))); });
  }
  if (!treePicImg) setTimeout(tpackScenery, 500);   // (the pictures not in yet: again when they are)
  else if (typeof treeBlocks !== 'undefined') treeBlocks = null;
}
// A tree's size class for the tune's groups (art.js groundPainter): 0 small, 1 middle, 2 big. The tables hold each pine at
// 1, 0.82 and 1.15 of its size and each leafy tree at 1 and 0.85, in that order (tools/tpack/tree_sizes.py).
const tpackTreeClass = (pine, j) => (pine ? [1, 0, 2][j % 3] : [1, 0][j % 2]);
// A rock pile turned the other way (the tune's banks and cliff feet: ui.js draws rockpic items with flip so).
const tpackFlipCache = new Map();
function tpackRockFlip(v, sc) {
  const s = rockSprite(v, sc), key = v + ':' + sc + ':' + (s.img && s.img.width);
  let f = tpackFlipCache.get(key);
  if (f) return f;
  if (!s.img) return s;
  const c = mkCanvas(s.img.width, s.img.height), g = c.getContext('2d');
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(s.img, 0, 0);
  const k = s.img._k || 1; if (s.img._k) c._k = s.img._k;
  f = { img: c, ox: -(s.ox + s.img.width / k), oy: s.oy };
  if (s.img.width > 1 && rockPicImg) tpackFlipCache.set(key, f);
  return f;
}

// The V4 cliff face (tpack/cliff_v4.js; owner, 2026-11-29: a test on Copper Bluffs first, MAPS `cliffTex: 'v4'`; ?cliffv4=0
// for the pack's face there too). look.js cliffLookFor calls this each battle, so the crags (in play and in the bake) of a
// map with cliffTex 'v4' wear it and every other map the pack's face. Returns whether it is V4 (its shading is in the
// picture, so cliffRock3D lights its blocks more gently).
const CLIFF_PACK_TEX = { w: CLIFF_TEX.w, h: CLIFF_TEX.h, d: CLIFF_TEX.d };
let CLIFF_V4 = null;
function tpackCliffFor(id) {
  const want = MAPS[validMap(id)].cliffTex === 'v4' && typeof TPACK_CLIFF_V4 !== 'undefined' && !(typeof location !== 'undefined' && /[?&]cliffv4=0\b/.test(location.search));
  if (want && !CLIFF_V4) { const s = atob(TPACK_CLIFF_V4.b64), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); CLIFF_V4 = { w: TPACK_CLIFF_V4.w, h: TPACK_CLIFF_V4.h, d }; }
  Object.assign(CLIFF_TEX, want ? CLIFF_V4 : CLIFF_PACK_TEX);
  return want;
}

// V5 cliff geometry (owner, 2026-11-29: Phase 1 on Copper Bluffs only, MAPS `cliffV5`; ?v5=0 for V4 as it was). look.js
// cliffLookFor asks this each battle. The colour: the V5 unlit band (TPACK_CLIFF_V5, when it comes) as it is, else V4 with
// its painted light and shade mostly taken out (CLIFF_TEX_FLAT: each texel pulled toward its blurred neighbourhood), so the
// geometry's own light is not laid over painted light. The relief (TPACK_RELIEF_V5, greyscale, the band's size) when it
// comes: look.js cliffRock3D sets the face in or out by it.
const V5_OFF = typeof location !== 'undefined' && /[?&]v5=0\b/.test(location.search);
const tpackV5For = (id) => !!MAPS[validMap(id)].cliffV5 && !V5_OFF;
// Phase 2 (2026-11-30: the V5 artwork, tpack/cliff_v5.js; ?v5p2=0 for Phase 1, V4 de-lit): the unlit colour band, the
// relief, the rim strip (CLIFF_RIM) and the scree tile (tpackScree, for art.js groundPixels).
const V5P2_OFF = typeof location !== 'undefined' && /[?&]v5p2=0\b/.test(location.search);
const tpackV5P2 = (id) => tpackV5For(id) && !V5P2_OFF;
// Phase 3 (2026-11-30: fractured planes, stepped ledges, Phase 1's gullies with the relief, grey-violet and pale stone,
// a broken rim, clustered talus; ?v5p3=0 for Phase 2)
const V5P3_OFF = typeof location !== 'undefined' && /[?&]v5p3=0\b/.test(location.search);
const tpackV5P3 = (id) => tpackV5P2(id) && !V5P3_OFF;
// Phase 4 (2026-11-30: final polish: warmer copper and ochre, grey-violet only as a hint, irregular fractures through the
// blocks, deeper crevices against lit faces; ?v5p4=0 for Phase 3)
const V5P4_OFF = typeof location !== 'undefined' && /[?&]v5p4=0\b/.test(location.search);
const tpackV5P4 = (id) => tpackV5P3(id) && !V5P4_OFF;
// The V5 artwork (tpack/cliff_v5.js, about 720 KB) is loaded only for a map that uses it (Phase 3): look.js cliffLookFor and
// art.js newGround ask for it; cliffsReady holds the loading card until it is in; the ground and crags are made again then.
const tpackV5Ready = () => typeof TPACK_CLIFF_V5 !== 'undefined';
let tpackV5P = null;
function tpackV5Load() {
  if (tpackV5Ready()) return Promise.resolve();
  if (!tpackV5P) tpackV5P = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'tpack/cliff_v5.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }).catch(() => {});
  return tpackV5P;
}
const tpackDec = (b64) => { const s = atob(b64), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return d; };
let CLIFF_TEX_FLAT = null, CLIFF_RELIEF = null, CLIFF_RIM = null, CLIFF_V5D = null, SCREE_V5 = null;
const tpackScree = () => (!tpackV5Ready() ? null : SCREE_V5 || (SCREE_V5 = { w: TPACK_SCREE_V5.w, h: TPACK_SCREE_V5.h, d: tpackDec(TPACK_SCREE_V5.b64) }));
function tpackV5Tex(p2) {   // after tpackCliffFor: the band in CLIFF_TEX made ready for V5
  const dec = tpackDec;
  CLIFF_RELIEF = CLIFF_RIM = null;
  if (p2) {
    if (!CLIFF_V5D) CLIFF_V5D = { col: dec(TPACK_CLIFF_V5.b64), rel: dec(TPACK_RELIEF_V5.b64), rim: dec(TPACK_RIM_V5.b64) };
    Object.assign(CLIFF_TEX, { w: TPACK_CLIFF_V5.w, h: TPACK_CLIFF_V5.h, d: CLIFF_V5D.col, unlit: true });
    CLIFF_RELIEF = { w: TPACK_RELIEF_V5.w, h: TPACK_RELIEF_V5.h, ch: TPACK_RELIEF_V5.ch || 3, d: CLIFF_V5D.rel };
    CLIFF_RIM = { w: TPACK_RIM_V5.w, h: TPACK_RIM_V5.h, d: CLIFF_V5D.rim };
    return;
  }
  {   // (Phase 1: V4, de-lit)
    const T = CLIFF_TEX;
    if (!CLIFF_TEX_FLAT || CLIFF_TEX_FLAT.src !== T.d) {
      const w = T.w, h = T.h, d = T.d, out = new Uint8Array(d.length), R = 6;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
        let a = 0, n = 0;
        for (let j = -R; j <= R; j += 2) for (let i = -R; i <= R; i += 2) { const yy = Math.max(0, Math.min(h - 1, y + j)), xx = (x + i + w) % w; a += d[(yy * w + xx) * 3 + k]; n++; }
        const q = (y * w + x) * 3 + k; out[q] = Math.max(0, Math.min(255, a / n + (d[q] - a / n) * 0.42));   // (42% of its own light and shade kept: the grain and strata)
      }
      CLIFF_TEX_FLAT = { src: d, d: out };
    }
    Object.assign(CLIFF_TEX, { d: CLIFF_TEX_FLAT.d, unlit: false });
  }
}

// The V5 boulders (pics/boulders-v5.webp, tools/tpack/v5_phase2.py; [x, w, h, ox, oy] from the front foot, screen px, 4 px a
// screen px): on Copper Bluffs with Phase 2, at the cliffs' feet and on their rims (art.js groundPainter, ui.js draws
// rockpic items with b5 through this). Until the picture is in, the rock piles stand there instead.
const BOULDER_V5 = [[0, 245, 145, -21.45, -29.98], [247, 227, 103, -22.22, -21.45], [476, 229, 145, -18.35, -29.72], [707, 234, 131, -20.93, -27.13], [943, 248, 131, -23.26, -27.13], [1193, 232, 131, -25.58, -27.13], [1427, 232, 103, -24.03, -21.19], [1661, 237, 146, -23.26, -29.98]];
let boulderImg = null;
const boulderCache = new Map();
if (typeof PIC_ON !== 'undefined' && PIC_ON) fetch('pics/boulders-v5.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error('boulders')))).then((b) => createImageBitmap(b)).then((im) => { boulderImg = im; }).catch(() => {});
function tpackBoulder(v, sc, flip) {
  if (!boulderImg) return flip && typeof tpackRockFlip === 'function' ? tpackRockFlip(v, sc) : rockSprite(v, sc);
  if (typeof V9_DISP !== 'undefined' && V9_DISP) sc = tpackV9Q(sc);   // (V9: display size, sizes in steps of 0.05)
  const key = v + ':' + sc + ':' + !!flip + (typeof V9_DISP !== 'undefined' && V9_DISP ? ':d' : '');
  let s = boulderCache.get(key + (typeof V9_P3 !== 'undefined' && V9_P3 ? ':3' : ''));
  if (s) return s;
  const [x, w, h, ox, oy] = BOULDER_V5[v % BOULDER_V5.length], K = 4;
  if (typeof V9_DISP !== 'undefined' && V9_DISP) { s = { img: tpackDisp(boulderImg, x, w, h, sc, flip), ox: flip ? -(w / K * sc) - ox * sc : ox * sc, oy: oy * sc }; if (V9_P3) tpackV5Harmonize(s.img); boulderCache.set(key + (V9_P3 ? ':3' : ''), s); return s; }
  const c = mkCanvas(Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(h * sc))), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(boulderImg, x, 0, w, h, 0, 0, c.width, c.height);
  c._k = K;
  s = flip ? { img: c, ox: -(ox * sc + w / K * sc) + 0, oy: oy * sc } : { img: c, ox: ox * sc, oy: oy * sc };
  if (flip) s.ox = -(w / K * sc) - ox * sc;
  boulderCache.set(key, s);
  return s;
}

// V6 Phase 1, shorelines and water (owner, 2026-11-30; Copper Bluffs only, MAPS `shoreV6`; ?v6=0 for before): a warm rocky
// embankment of sandstone slabs, stones, pebbles and gravel (art.js groundPixels, extra.v6), the V5 boulders on the banks
// instead of the grey piles (art.js groundPainter), slate water (gl.js uV6), quieter crests and foam (look.js drawWater),
// and dirt aprons where the tracks meet the bridges.
const V6_OFF = typeof location !== 'undefined' && /[?&]v6=0\b/.test(location.search);
const tpackV6For = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].shoreV6) && !V6_OFF;

// V6 Phase 2 (2026-11-30: irregular ochre embankments, a wet glossy edge, quieter water, stone abutments; ?v6p2=0 for Phase 1)
const V6P2_OFF = typeof location !== 'undefined' && /[?&]v6p2=0\b/.test(location.search);
const tpackV6P2 = (id) => tpackV6For(id) && !V6P2_OFF;
// The V6 asset package (when supplied: tools/tpack/v6_art.py writes tpack/v6_art.js, TPACK_V6 = { shore, water: { w, h, b64 },
// boulders: [[x, w, h, ox, oy], ...] in pics/boulders-v6.webp, abut: [[x, w, h, ox, oy], ...] in pics/abut-v6.webp }) is
// loaded only for a map with `v6Art: true` (like the V5 artwork: cliffsReady waits; ?v6art=0 leaves it out). Until then the
// current artwork is used.
const V6ART_OFF = typeof location !== 'undefined' && /[?&]v6art=0\b/.test(location.search);
const tpackV6ArtFor = (id) => tpackV6P2(id) && !!MAPS[validMap(id)].v6Art && !V6ART_OFF;
const tpackV6ArtReady = () => typeof TPACK_V6 !== 'undefined';
let tpackV6P = null, SHORE6 = null, v6Pics = { boulders: null, abut: null };
function tpackV6Load() {
  if (tpackV6ArtReady()) return Promise.resolve();
  if (!tpackV6P) tpackV6P = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'tpack/v6_art.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); })
    .then(() => { if (typeof PIC_ON !== 'undefined' && PIC_ON) for (const k of ['boulders', 'abut']) if (TPACK_V6[k]) fetch('pics/' + k + '-v6.webp').then((r) => r.blob()).then((b) => createImageBitmap(b)).then((im) => { v6Pics[k] = im; }).catch(() => {}); })
    .catch(() => {});
  return tpackV6P;
}
const tpackShore6 = () => (!tpackV6ArtReady() || !TPACK_V6.shore ? null : SHORE6 || (SHORE6 = { w: TPACK_V6.shore.w, h: TPACK_V6.shore.h, d: tpackDec(TPACK_V6.shore.b64) }));
// A V6 sprite (a shore boulder or an abutment) as tpackBoulder makes the V5 boulders; null until its picture is in
const v6Cache = new Map();
function tpackV6Sprite(kind, v, sc, flip) {
  const im = v6Pics[kind], list = tpackV6ArtReady() && TPACK_V6[kind];
  if (!im || !list) return null;
  if (typeof V9_DISP !== 'undefined' && V9_DISP) sc = tpackV9Q(sc);   // (V9: display size, sizes in steps of 0.05)
  const key = kind + v + ':' + sc + ':' + !!flip + (typeof V9_DISP !== 'undefined' && V9_DISP ? ':d' : '');
  let s = v6Cache.get(key);
  if (s) return s;
  if (typeof V9_DISP !== 'undefined' && V9_DISP) { const [x, w, h, ox, oy] = list[v % list.length]; s = { img: tpackDisp(im, x, w, h, sc, flip), ox: flip ? -(w / 4 * sc) - ox * sc : ox * sc, oy: oy * sc }; v6Cache.set(key, s); return s; }
  const [x, w, h, ox, oy] = list[v % list.length], K = 4, c = mkCanvas(Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(h * sc))), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(im, x, 0, w, h, 0, 0, c.width, c.height); c._k = K;
  s = { img: c, ox: flip ? -(w / K * sc) - ox * sc : ox * sc, oy: oy * sc };
  v6Cache.set(key, s);
  return s;
}

// V6 Phase 3 (2026-11-30, the V6 package): each part on its own for testing (?v6shore=0, ?v6water=0, ?v6boulders=0, ?v6abut=0)
const V6PART = (k) => !(typeof location !== 'undefined' && new RegExp('[?&]v6' + k + '=0\\b').test(location.search));
const tpackV6Has = (k) => tpackV6ArtReady() && !!TPACK_V6[k] && V6PART({ shore: 'shore', water: 'water', boulders: 'boulders', abutDecal: 'abut' }[k])
  && !(k === 'water' && !V6P4_OFF && !(typeof location !== 'undefined' && /[?&]v6water=1\b/.test(location.search)));   // (Phase 4: Phase 2's water unless ?v6water=1)

// V6 Phase 4 (2026-11-30: regression fixes and shore polish; ?v6p4=0 for Phase 3). The water: Phase 2's (graded from the
// usual tile) was smoother and closer to the target than the supplied tile at gameplay zoom, so it is the default;
// ?v6water=1 brings the supplied tile back.
const V6P4_OFF = typeof location !== 'undefined' && /[?&]v6p4=0\b/.test(location.search);
const tpackV6P4 = (id) => tpackV6P2(id) && !V6P4_OFF;

// V7 Phase 1: vegetation and forest composition (owner, 2026-11-30; Copper Bluffs only, MAPS `vegV7`; ?v7=0 for V6 Phase 4's
// woods). Looks only: the woods cells block exactly as before; only where the trees stand in them, their sizes and kinds
// change (art.js groundPainter, V7), and low growth (shrubs, tufts, the forest floor, contact shadows) is painted into the
// ground (no texture slot, no cost a frame, always under the units). Notes: "V7 Phase 1" in docs/NOTES.md.
const V7_OFF = typeof location !== 'undefined' && /[?&]v7=0\b/.test(location.search);
const tpackV7For = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].vegV7) && !V7_OFF;
// The vegetation kinds the renderer takes (VEG_V7.kinds). Each is a list of sprite sources: today the V2 trees (TREE_PICS
// items, at a scale), a later supplied atlas (pics/veg-v7.webp with tpack/veg-v7.json, see the notes) by name. Kinds that
// stand (pine, spruce, broadleaf, sapling) go in the woods as trees (they sway, burn and sort with the units); low kinds
// (bush, tuft) are painted into the ground (never in front of a unit, never in pathfinding).
const VEG_V7 = {
  stand: ['pine', 'spruce', 'broadleaf', 'sapling'], low: ['bush', 'tuft'],
  // [TREE_PICS item, scale]: the V2 pines (each pine at 1, 0.82, 1.15 in the tables), the leafy trees, saplings (the
  // small pines and leafy trees at 0.62 of their small size: smaller, never stretched)
  kinds: null,
};
function tpackV7Kinds() {
  if (VEG_V7.kinds) return VEG_V7.kinds;
  const P = TREE_PICS.pine, T = TREE_PICS.tree, by = (list, cls, n) => list.filter((j, i) => (n === 3 ? [1, 0, 2][i % 3] : [1, 0][i % 2]) === cls);
  return (VEG_V7.kinds = {
    pine: { big: by(P, 2, 3).map((j) => [j, 1]), mid: by(P, 1, 3).map((j) => [j, 1]), small: by(P, 0, 3).map((j) => [j, 1]) },
    broadleaf: { big: by(T, 1, 2).map((j) => [j, 1.08]), mid: by(T, 1, 2).map((j) => [j, 0.94]), small: by(T, 0, 2).map((j) => [j, 0.9]) },
    sapling: { pine: by(P, 0, 3).map((j) => [j, 0.62]), broadleaf: by(T, 0, 2).map((j) => [j, 0.6]) },
  });
}
// A tree sprite for V7: made from the 4x strip in one resample (the canopy's narrowing and the scale together; before it was
// drawn twice, which softened it), the foliage graded first: a little more contrast about its own mean, lit tops lifted and
// a light unsharp mask (the target's trees read crisp at play zoom). Kept per (item, scale); filled in when the strip comes.
const tpackFenFor = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].fenGround);
let TPACK_FEN = false;
function tpackFenSet(on) { TPACK_FEN = !!on; }
// Fen foliage (MAPS `fenGround`): tones the sunny V7 trees, saplings, bushes and tufts down to dark, muted olive suited to
// Heron Fen (dull: a weathered olive-brown variant for dying trees). Trunks are darkened/dampened; painted shadows stay.
function tpackFenFoliage(c, dull) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const r = d[p], gg = d[p + 1], b = d[p + 2], l = r * 0.3 + gg * 0.59 + b * 0.11;
    if (l < 8) continue;
    if (gg < r * 0.92) { d[p] = r * 0.86; d[p + 1] = gg * 0.88; d[p + 2] = b * 0.9; continue; }
    const lit = Math.min(1, Math.max(0, (l - 75) / 100)), sat = dull ? 0.34 : 0.48, k = (dull ? 0.74 : 0.79) + 0.14 * lit;
    const R = (l + (r - l) * sat) * (dull ? 1.04 : 0.98), G2 = (l + (gg - l) * sat) * (dull ? 0.85 : 0.89), B = (l + (b - l) * sat) * 0.72;
    d[p] = Math.min(255, R * k); d[p + 1] = Math.min(255, G2 * k); d[p + 2] = Math.min(255, B * k);
  }
  g.putImageData(id, 0, 0);
}
// Weathered dead bare tree derived from an existing burnt-tree sprite (grey-brown damp deadwood instead of black charcoal).
const fenDeadCache = new WeakMap();
function tpackFenDead(burnt) {
  if (!burnt || !burnt.img) return burnt;
  let out = fenDeadCache.get(burnt);
  if (out) return out;
  const src = burnt.img, c = mkCanvas(src.width, src.height), g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const l = d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11;
    const t = Math.min(1, l / 90);
    d[p] = Math.min(255, 44 + t * 50); d[p + 1] = Math.min(255, 42 + t * 44); d[p + 2] = Math.min(255, 36 + t * 34);
  }
  g.putImageData(id, 0, 0);
  if (src._k) c._k = src._k;
  out = Object.assign({}, burnt, { img: c });
  fenDeadCache.set(burnt, out);
  return out;
}
// Damp fen rock: cooler, darker, mossy slate tone instead of dry sunny Copper Bluffs sandstone.
function tpackFenRock(c) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const r = d[p], gg = d[p + 1], b = d[p + 2], l = r * 0.3 + gg * 0.59 + b * 0.11;
    if (l < 8) continue;
    const lit = Math.min(1, Math.max(0, (l - 90) / 110)), k = 0.66 + 0.14 * lit, moss = gg > r * 1.04;
    const sat = moss ? 0.55 : 0.42;
    const R = (l + (r - l) * sat) * (moss ? 0.94 : 0.88), G2 = (l + (gg - l) * sat) * (moss ? 0.92 : 0.94), B = (l + (b - l) * sat) * (moss ? 0.72 : 0.92);
    d[p] = Math.min(255, R * k); d[p + 1] = Math.min(255, G2 * k); d[p + 2] = Math.min(255, B * k);
  }
  g.putImageData(id, 0, 0);
}
// Fen woods & rocks post-pass (called from art.js newGround for MAPS `fenGround` only): adds a scattering of bare/dull dead
// trees in the fen's woods, and removes upright boulders from causeways/roads/ramps/jetties/shallows while converting kept
// cliff-foot and off-path bank rocks to damp V9 rocks (or flat stone clusters under units).
function tpackFenTrees(g) {
  const trees = g && g.ground && g.ground.trees;
  if (!trees || !trees.length) return;
  for (const tr of trees) {
    let h = Math.imul(Math.round(tr.x), 374761393) ^ Math.imul(Math.round(tr.y), 668265263) ^ 0x4f3e2d1c;
    h = Math.imul(h ^ (h >>> 13), 1274126177); const u = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    const cx = Math.max(0, Math.min(MAP - 1, Math.floor(tr.x / CELL))), cy = Math.max(0, Math.min(MAP - 1, Math.floor(tr.y / CELL)));
    const low = !g.hgt || g.hgt[cy * MAP + cx] < 12;
    if (u < (low ? 0.16 : 0.06) && tr.burnt) { tr.s = tpackFenDead(tr.burnt); continue; }
    if (u < (low ? 0.38 : 0.2) && tr.s) {
      if (tr.s.v7a) tr.s = tpackV7ArtSprite(tr.s.v7a[0], tr.s.v7a[1], tr.s, true);
      else if (tr.s.v7) tr.s = tpackV7Sprite(tr.s.v7[0], tr.s.v7[1], tr.s, true);
    }
  }
}
function tpackFenRocks(g) {
  const rocks = g && g.ground && g.ground.rocks;
  if (!rocks || !rocks.length) return;
  const low = g.ground.low ? (g.ground.low = g.ground.low.filter((e) => !e.fen)) : (g.ground.low = []), terr = g.terr, cliff = g.cliff, ford = g.ford;
  const nearPath = (cx, cy) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= MAP || y >= MAP) continue;
      const c = y * MAP + x;
      if (terr[c] === 1 || terr[c] === 5 || (ford && ford[c])) return true;
    }
    return false;
  };
  const nearCliff = (cx, cy) => {
    if (!cliff) return false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = cx + i, y = cy + j; if (x >= 0 && y >= 0 && x < MAP && y < MAP && cliff[y * MAP + x]) return true;
    }
    return false;
  };
  const medPool = [25, 27, 6, 7, 9, 10], flatPool = [15, 16, 17, 18, 19, 20, 21, 22];
  const kept = [];
  for (const r of rocks) {
    if (r.v9) { kept.push(r); continue; }
    const cx = Math.floor(r.x / CELL), cy = Math.floor(r.y / CELL);
    if (cx < 0 || cy < 0 || cx >= MAP || cy >= MAP) continue;
    let h = Math.imul(Math.round(r.x * 3), 374761393) ^ Math.imul(Math.round(r.y * 3), 668265263) ^ 0x6b2c1a9d;
    h = Math.imul(h ^ (h >>> 13), 1274126177); const u = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    if (nearPath(cx, cy)) continue;   // never put upright boulders on/next to mud causeways, ramps, roads, lanes, jetties or shallows
    const onCliff = nearCliff(cx, cy);
    if (onCliff) {
      if (u < 0.72) {
        const v = medPool[Math.floor(u * 97) % medPool.length], sc = tpackV9Q(0.35 + (r.sc || 0.4) * 0.45);
        kept.push({ kind: 'rockpic', v9: true, v, sc, x: r.x, y: r.y });
        low.push({ kind: 'shade', x: r.x, y: r.y, w: 27 * sc * 0.8, c: true, fen: 1 });
      }
      continue;
    }
    // Off-path grass/water bank: mostly flat stones under units, a few small mossy rocks tucked on the bank edge
    if (u < 0.22) {
      const v = medPool[Math.floor(u * 53) % 2], sc = tpackV9Q(0.32 + u * 0.75);
      kept.push({ kind: 'rockpic', v9: true, v, sc, x: r.x, y: r.y });
      low.push({ kind: 'shade', x: r.x, y: r.y, w: 27 * sc * 0.75, c: true, fen: 1 });
    } else if (u < 0.58 && terr[cy * MAP + cx] === 0) {
      low.push({ kind: 'stone', i: flatPool[Math.floor(u * 131) % flatPool.length], sc: tpackV9Q(0.55 + (u - 0.22) * 0.8), x: r.x, y: r.y, fen: 1 });
    }
  }
  g.ground.rocks = kept;
  if (low.length) low.sort((a, b) => a.y - b.y || a.x - b.x);
}
const V7_SPR = new Map();
function tpackV7Sprite(j, sc, fallback, dull) {
  const fen = TPACK_FEN, deep = V7_DEEP && TREE_PICS.pine.includes(j), key = j + ':' + sc + (deep ? ':d' : '') + (V11_TONE ? ':t' : '') + (fen ? (dull ? ':f2' : ':f') : '');
  let s = V7_SPR.get(key);
  if (!s) { s = Object.assign({}, fallback); s.v7 = [j, sc]; s.deep = deep; s.fen = fen ? (dull ? 2 : 1) : 0; s.tone = V11_TONE ? (TREE_PICS.pine.includes(j) ? 2 : 1) : 0; V7_SPR.set(key, s); }
  if (treePicImg && !s.v7done) tpackV7Fill(s);
  return s;
}
function tpackV7Fill(s) {
  const [j, sc] = s.v7, [x, w, h, ox, oy] = TREE_PICS.items[j], hd = typeof HD !== 'undefined' && HD.on, kt = hd ? HD.K : 1;
  const f = TERRAIN_TUNE.canopyW > 0.85 ? TERRAIN_TUNE.canopyW : 0.86;   // (V7: canopies 86% as wide, from 80%: less squeezed)
  const src = mkCanvas(w, h), sg = src.getContext('2d');
  sg.drawImage(treePicImg, x, 0, w, h, 0, 0, w, h);
  const id = sg.getImageData(0, 0, w, h), d = id.data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11);
  // the blur for the unsharp mask (a 7 px box at 4x, about 2 px on screen at HD), over opaque texels only
  const B = new Float32Array(w * h), N = new Float32Array(w * h), R = 3;
  for (let y = 0; y < h; y++) for (let x2 = 0; x2 < w; x2++) {
    let a = 0, n = 0;
    for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy += 1) for (let xx = Math.max(0, x2 - R); xx <= Math.min(w - 1, x2 + R); xx += 2) { const q = yy * w + xx; if (d[q * 4 + 3] > 200) { a += L[q]; n++; } }
    B[y * w + x2] = n ? a / n : L[y * w + x2]; N[y * w + x2] = n;
  }
  for (let i = 0; i < w * h; i++) {
    const p = i * 4; if (d[p + 3] < 200) continue;   // (the painted shadow and the edges as they are)
    const l = L[i], m = B[i], tall = 1 - Math.floor(i / w) / h;   // (tall: 1 at the crown's top, for its lit tops)
    let t = l + (l - m) * 0.18;   // unsharp
    t = 128 + (t - 128) * 1.08 + (t > m ? 6 * tall : 0);   // contrast, lit tops
    const k = Math.max(0.4, Math.min(1.6, t / Math.max(8, l)));
    for (let c = 0; c < 3; c++) d[p + c] = Math.max(0, Math.min(255, d[p + c] * k));
  }
  sg.putImageData(id, 0, 0);
  const c = mkCanvas(Math.max(1, Math.round(w / 4 * kt * sc * f)), Math.max(1, Math.round(h / 4 * kt * sc))), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h, 0, 0, c.width, c.height);
  if (hd) c._k = kt;
  if (s.deep) tpackV7DeepGreen(c);
  if (s.tone) tpackV11Tone(c, s.tone === 2);   // (V11 Phase 3)
  if (s.fen) tpackFenFoliage(c, s.fen === 2);
  Object.assign(s, { img: c, ox: ox * sc * f, oy: oy * sc, sh: mkCanvas(1, 1), sox: 0, soy: 0, pic: true, narrow: true, v7done: true });
}
function tpackV7Refill() {   // (the strip came after the woods were laid: every V7 sprite filled, the far view's blocks made again)
  if (!treePicImg) { setTimeout(tpackV7Refill, 500); return; }
  for (const s of V7_SPR.values()) if (!s.v7done) tpackV7Fill(s);
  if (typeof treeBlocks !== 'undefined') treeBlocks = null;
}

// V7 Phase 2: the supplied vegetation artwork (owner, 2026-11-30: Red_Horizon_V7_Vegetation_Pack, 36 pieces; built by
// tools/tpack/v7_art.py (spruce_01 and spruce_03 left out: ragged, their shadows clipped) into pics/veg-v7.webp and tpack/veg-v7.json; Copper Bluffs only, MAPS `vegArt`; ?v7p2=0 for Phase 1).
// Fetched only for its map. Each kind can be left out to test it alone or keep V2 where the new art is worse:
// ?v7cat=pine,spruce,broadleaf,sapling,bush,grass (the kinds on; all by default), or window.V7_CATS (tests).
const V7P2_OFF = typeof location !== 'undefined' && /[?&]v7p2=0\b/.test(location.search);
const tpackV7P2 = (id) => tpackV7For(id) && !!MAPS[validMap(id)].vegArt && !V7P2_OFF;
const V7_CATS_URL = typeof location !== 'undefined' && /[?&]v7cat=([a-z,]*)/.exec(location.search);
// (by default every kind but the pines: tested one by one on 2026-11-30, the supplied pines came out lighter, yellower and
// thinner than the V2 pines and the target's dark full ones, so the V2 pines stay; ?v7cat=pine,... to see them)
const tpackV7Cat = (k) => { const L = (typeof window !== 'undefined' && window.V7_CATS) || (V7_CATS_URL ? V7_CATS_URL[1].split(',') : null); return L ? L.includes(k) : k !== 'pine'; };
let V7ART = null, V7ART_P = null;
function tpackV7ArtLoad() {
  if (V7ART_P) return V7ART_P;
  return (V7ART_P = Promise.all([fetch('tpack/veg-v7.json').then((r) => r.json()), fetch('pics/veg-v7.webp').then((r) => r.blob()).then((b) => createImageBitmap(b))])
    .then(([t, img]) => { V7ART = { t, img }; for (const s of V7A_SPR.values()) tpackV7ArtFill(s); if (typeof treeBlocks !== 'undefined') treeBlocks = null; lowVegReset(); return V7ART; })
    .catch(() => null));
}
// A sprite of piece i of the strip at sc of its size: one resample from 4x, no grade, no narrowing (the art is drawn for the
// game's view and light). Until the strip is in, it is the fallback (a V2 tree); filled when it comes.
const V7A_SPR = new Map();
function tpackV7ArtSprite(i, sc, fallback, dull) {
  const fen = TPACK_FEN, deep = V7_DEEP && tpackV7Kind('spruce').includes(i), key = i + ':' + sc + (deep ? ':d' : '') + (V11_TONE ? ':t' : '') + (fen ? (dull ? ':f2' : ':f') : '');
  let s = V7A_SPR.get(key);
  if (!s) { s = Object.assign({}, fallback || { img: mkCanvas(1, 1), ox: 0, oy: 0 }); s.v7a = [i, sc]; s.deep = deep; s.fen = fen ? (dull ? 2 : 1) : 0; s.tone = V11_TONE ? (tpackV7Kind('spruce').includes(i) || tpackV7Kind('pine').includes(i) ? 2 : tpackV7Kind('broadleaf').includes(i) || tpackV7Kind('sapling').includes(i) ? 1 : 0) : 0; V7A_SPR.set(key, s); }
  if (V7ART && !s.v7done) tpackV7ArtFill(s);
  return s;
}
function tpackV7ArtFill(s) {
  const [i, sc] = s.v7a, [x, w, h, ox, oy] = V7ART.t.items[i], hd = typeof HD !== 'undefined' && HD.on, kt = hd ? HD.K : 1;
  const c = mkCanvas(Math.max(1, Math.round(w / 4 * kt * sc)), Math.max(1, Math.round(h / 4 * kt * sc))), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(V7ART.img, x, 0, w, h, 0, 0, c.width, c.height);
  if (hd) c._k = kt;
  if (s.deep) tpackV7DeepGreen(c);
  if (s.tone) tpackV11Tone(c, s.tone === 2);   // (V11 Phase 3)
  if (s.fen) tpackFenFoliage(c, s.fen === 2);
  Object.assign(s, { img: c, ox: ox * sc, oy: oy * sc, sh: mkCanvas(1, 1), sox: 0, soy: 0, pic: true, narrow: true, v7done: true });
}
// The pieces of a kind (indexes into the strip), from the table when it is in, else from the build's known order.
const V7_KIND_N = { pine: 4, spruce: 2, broadleaf: 6, sapling: 6, bush: 8, grass: 8 };
const tpackV7Kind = (k) => { if (V7ART) return V7ART.t.kinds[k] || []; let o = 0; for (const [n, c] of Object.entries(V7_KIND_N)) { if (n === k) return Array.from({ length: c }, (_, j) => o + j); o += c; } return []; };

// V7 Phase 3: forest composition and polish (owner, 2026-11-30; Copper Bluffs; ?v7p3=0 for Phase 2). The mix asked for (of
// the trees that are not saplings: V2 pines, V7 spruces 02 and 04, V7 broadleaf), and the conifers' deeper green.
const V7P3_OFF = typeof location !== 'undefined' && /[?&]v7p3=0\b/.test(location.search);
const tpackV7P3 = (id) => tpackV7P2(id) && !V7P3_OFF;
const TPACK_V7_MIX = { pine: 0.65, spruce: 0.2, broadleaf: 0.15 };
let V7_DEEP = false;
function tpackV7Deep(on) { V7_DEEP = !!on; }
// A deeper, richer conifer green: less red and blue, a little more saturation about each texel's own light, a touch darker;
// lit texels keep more of their light so the needles still catch it. Applied to the sprite's pixels once when it is made.
function tpackV7DeepGreen(c) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const r = d[p], gg = d[p + 1], b = d[p + 2], l = r * 0.3 + gg * 0.59 + b * 0.11;
    if (gg < r * 0.9 || l < 6) continue;   // (trunks and the painted shadow as they are)
    const lit = Math.min(1, Math.max(0, (l - 70) / 90)), k = 0.9 + 0.08 * lit;
    const R = l + (r * 0.8 - l) * 1.15, G2 = l + (gg * 0.97 - l) * 1.15, B = l + (b * 0.82 - l) * 1.15;
    d[p] = Math.max(0, Math.min(255, R * k)); d[p + 1] = Math.max(0, Math.min(255, G2 * k)); d[p + 2] = Math.max(0, Math.min(255, B * k));
  }
  g.putImageData(id, 0, 0);
}

// V8 Phase 1: grass and dirt tracks (owner, 2026-11-30; Copper Bluffs only, MAPS `groundV8`; ?v8=0 for V7 Phase 3's ground).
// gl.js (uV8: the grass tile's repeat and blending, small clumps, the tracks' and ramps' earth, anisotropic filtering;
// uCellT green and blue: tracks and ramps), art.js (the tracks painted), look.js (no puddle ovals). Notes: "V8 Phase 1".
const V8_OFF = typeof location !== 'undefined' && /[?&]v8=0\b/.test(location.search);
const tpackV8For = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].groundV8) && !V8_OFF;
// V8 Phase 2: the supplied ground tiles (V8_ground_asset_pack, built by tools/tpack/v8_art.py into textures/v8/; MAPS
// `groundV8Art`; ?v8p2=0 for Phase 1's ground on the usual tiles). gl.js swaps them in.
const V8P2_OFF = typeof location !== 'undefined' && /[?&]v8p2=0\b/.test(location.search);
const tpackV8P2 = (id) => tpackV8For(id) && !!MAPS[validMap(id)].groundV8Art && !V8P2_OFF;
// V8 Phase 3: the ground's finish (owner, 2026-11-30; Copper Bluffs; ?v8p3=0 for Phase 2): broad meadow light and shade, the
// tracks wider with wandering, branching ruts and more grass, worn junctions, the sandy patches by the crags' feet greened.
const V8P3_OFF = typeof location !== 'undefined' && /[?&]v8p3=0\b/.test(location.search);
const tpackV8P3 = (id) => tpackV8P2(id) && !V8P3_OFF;

// V9 Phase 2: rocks (owner, 2026-11-30: Red_Horizon_V9_Rock_Asset_Pack, built by tools/tpack/v9_art.py into pics/rocks-v9.webp
// and tpack/rocks-v9.json; Copper Bluffs only, MAPS `rockV9`; ?v9=0 for V8 Phase 3's rocks). Fetched only for its map. Kinds:
// L large, M medium, F formations, S small flat clusters, ML / MM mossy large / medium, R riverbank; each can be left out to
// test it alone: ?v9cat=L,M,... or window.V9_CATS (by default all but R: see the notes). Rock sprites on this map are made
// at their display size (HD.K px a view px, one resample from the 4x strip) with sizes in steps of 0.05, not kept at 4x and
// shrunk by the GPU as they are drawn (no mipmaps there: speckle).
const V9_OFF = typeof location !== 'undefined' && /[?&]v9=0\b/.test(location.search);
const tpackV9For = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].rockV9) && !V9_OFF;
const V9_CATS_URL = typeof location !== 'undefined' && /[?&]v9cat=([A-Za-z,]*)/.exec(location.search);
const tpackV9Cat = (k) => { const L = (typeof window !== 'undefined' && window.V9_CATS) || (V9_CATS_URL ? V9_CATS_URL[1].split(',') : null); return L ? L.includes(k) : k !== 'R'; };
const V9_CAT_N = { L: 5, M: 7, F: 3, S: 8, ML: 2, MM: 3, R: 4 };   // (the built strip's order, until its table is in)
const tpackV9Kind = (k) => { if (V9ART) return V9ART.t.cats[k] || []; let o = 0; for (const [n, c] of Object.entries(V9_CAT_N)) { if (n === k) return Array.from({ length: c }, (_, j) => o + j); o += c; } return []; };
let V9ART = null, V9ART_P = null, V9_DISP = false;
const tpackV9Q = (sc) => Math.max(0.05, Math.round(sc * 20) / 20);   // (sizes in steps of 0.05: rocks share sprites)
function tpackV9Load() {
  if (V9ART_P) return V9ART_P;
  const pic = (f) => fetch(f).then((r) => r.blob()).then((b) => createImageBitmap(b)), js = (f) => fetch(f).then((r) => r.json());
  return (V9ART_P = Promise.all([js('tpack/rocks-v9.json'), pic('pics/rocks-v9.webp'), V9_P4 ? js('tpack/rocks-v9f.json') : null, V9_P4 ? pic('pics/rocks-v9f.webp') : null])
    .then(([t, img, tf, imgf]) => { V9ART = { t, img, tf, imgf }; if (Object.values(V9_P3_POOL).flat(2).some((v) => Number.isInteger(v) && v > 0 && !V9_P3_KEEP.includes(t.names[v]) && !(v === 1)) && typeof console !== 'undefined') console.warn('rocks-v9: the Phase 3 pool does not match the strip'); if (typeof lowVegReset === 'function') lowVegReset(); return V9ART; }).catch(() => null));
}
// A picture cut from a 4x strip at its display size: one resample, HD.K (or 1) px a view px, _k set so it is drawn at its size.
function tpackDisp(img, x, w, h, sc, flip) {
  const kt = typeof HD !== 'undefined' && HD.on ? HD.K : 1, c = mkCanvas(Math.max(1, Math.round(w / 4 * sc * kt)), Math.max(1, Math.round(h / 4 * sc * kt))), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (flip) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(img, x, 0, w, h, 0, 0, c.width, c.height);
  c._k = kt;
  return c;
}
const v9Cache = new Map();
function tpackV9Sprite(i, sc) {
  if (!V9ART) return null;
  sc = tpackV9Q(sc);
  const fen = TPACK_FEN, key = i + ':' + sc + (V9_P3 ? ':3' : '') + (fen ? ':f' : '');
  let s = v9Cache.get(key);
  if (s) return s;
  const F = i >= 1000;   // (V9 Phase 4: the replacement pieces, numbered from 1000)
  if (F && !V9ART.tf) return null;
  const [x, w, h, ox, oy] = F ? V9ART.tf.items[i - 1000] : V9ART.t.items[i];
  s = { img: tpackDisp(F ? V9ART.imgf : V9ART.img, x, w, h, sc, false), ox: ox * sc, oy: oy * sc };
  if (V9_P3) tpackV9Contrast(s.img);   // (Phase 3)
  if (fen) tpackFenRock(s.img);
  v9Cache.set(key, s);
  return s;
}

// V9 Phase 3: rock composition and polish (owner, 2026-11-30; Copper Bluffs; ?v9p3=0 for Phase 2). The pieces kept after a
// stricter look (no holes, torn or cut-off silhouettes, thin leaning slabs or spires); the large boulders: L02, and the
// solid mediums drawn larger (1.3-1.45: their 4x source is still larger than the HD sprite, so nothing is enlarged past it);
// a little more contrast between lit and shaded faces; the V5 sandstone boulders a little toward the V9 grey-beige.
const V9P3_OFF = typeof location !== 'undefined' && /[?&]v9p3=0\b/.test(location.search);
const tpackV9P3 = (id) => tpackV9For(id) && !V9P3_OFF;
const V9_P3_KEEP = ['L02', 'M02', 'M03', 'M06', 'M07', 'F02', 'S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'ML03', 'MM01', 'MM03'];
let V9_P3 = false;
// (Phase 3: the kept pieces of each kind, by their place in the strip (tpack/rocks-v9.json names, checked when it loads);
// 'BIG' the large boulders [piece, scale])
const V9_P3_POOL = {"BIG": [[1, 1], [6, 1.38], [7, 1.38], [9, 1.38], [10, 1.38]], "M": [6, 7, 9, 10], "F": [13], "S": [15, 16, 17, 18, 19, 20, 21, 22], "ML": [24], "MM": [25, 27]};
const tpackV9Pool = (cat) => (V9_P4 && V9_P4_POOL[cat]) || V9_P3_POOL[cat] || [];
// Lit faces a little lighter, shaded ones a little darker (about the rock's own middle tone); the brightest held under 212;
// the cast shadow and the edges as they are. Once per sprite.
function tpackV9Contrast(c) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 220) continue;
    const l = d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11;
    if (l < 55) continue;
    let t = 128 + (l - 128) * 1.18;
    if (t > 196) t = 196 + (t - 196) * 0.45;
    const k = t / l;
    d[p] = Math.min(255, d[p] * k); d[p + 1] = Math.min(255, d[p + 1] * k); d[p + 2] = Math.min(255, d[p + 2] * k);
  }
  g.putImageData(id, 0, 0);
}
// The V5 sandstone boulders a third of the way toward the V9 grey-beige (their light and shade kept).
function tpackV5Harmonize(c) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const l = d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11, T = [l * 1.06, l * 0.98, l * 0.82];
    for (let k = 0; k < 3; k++) d[p + k] = Math.min(255, d[p + k] + (T[k] - d[p + k]) * 0.35);
  }
  g.putImageData(id, 0, 0);
}

// V9 Phase 4: the final replacement rocks (owner, 2026-12-01: Red_Horizon_V9_Final_Rock_Pack, built by tools/tpack/v9f_art.py
// into pics/rocks-v9f.webp and tpack/rocks-v9f.json; R08 rejected; ?v9p4=0 for Phase 3). Pieces numbered 1000 + their place in
// that strip: L07, L08, L09, R07 (rounded, inland), ML04, F05, F06, F07. The large boulders are now L02 and the four new ones
// (the solid mediums go back to being mediums); the mossy large ML03 and ML04; the formations F02 and the three new.
const V9P4_OFF = typeof location !== 'undefined' && /[?&]v9p4=0\b/.test(location.search);
const tpackV9P4 = (id) => tpackV9P3(id) && !V9P4_OFF;
let V9_P4 = false;
const V9_P4_POOL = { BIG: [[1, 1], [1000, 1], [1001, 1], [1002, 1], [1003, 1]], ML: [24, 1004], F: [13, 1005, 1006, 1007] };

// V10 Phase 2: gold ore and gems from individual pieces (owner, 2026-12-01: Red_Horizon_V10_Resource_Asset_Pack, built by
// tools/tpack/v10_art.py into pics/res-v10.webp and tpack/res-v10.json; Copper Bluffs only, MAPS `resV10`; ?v10=0 for V9
// Phase 4's field pictures). Looks only: the ore in a cell, its stage thresholds (art.js drawOre: 190 / 120 / 60), harvesting
// and regrowth are untouched.
// Each cell gets its own arrangement from a hash of its place (no shared 8 x 8 pattern): gold 2 large, 4 medium and 4-6 small
// nuggets (10-12); gems a cluster (2-3), 2 large and 2-3 medium (6-8 gems), colours mixed. Every piece has a fixed rank; stage
// 3, 2, 1 and 0 keep the pieces ranked in the first 100%, 80%, 55% and 30%, so pieces keep their places as a cell is mined and
// come back in the same order as it regrows. A cell's tile (the pieces, back to front, each on a soft engine shadow) is made
// at display size (HD.K px a view px, one resample from the 4x strip) only for the stage it is at, in an LRU cache bounded by
// memory (V10_BUDGET), at most V10_MS ms of making a frame (the old picture stands in meanwhile).
const V10_OFF = typeof location !== 'undefined' && /[?&]v10=0\b/.test(location.search);
const tpackV10For = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].resV10) && !V10_OFF;
const V10_KEEP = [0.3, 0.55, 0.8, 1], V10_MS = 6;
// (pieces drawn at these sizes of the spec's: at full size 11 nuggets or 7 gems covered the cell and hid its grass; the
// target's fields show grass between them)
const V10_SC = { gold: 0.78, gem: 0.82 };
let V10_BUDGET = (typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY ? 24 : 8) * 1048576;   // (bytes of tiles kept: a computer, a phone)
const V10_TILE = { ox: -24, oy: -18, w: 48, h: 50 };   // (view px from the cell's north corner: the diamond and room above and to the sides)
let V10ART = null, V10ART_P = null, v10Frame = { t: 0, ms: 0 };
const v10Cache = new Map(), v10Lay = new Map();
let v10Bytes = 0, v10Peak = 0;   // (v10Peak: the most tiles one frame has drawn lately)
function tpackV10Load() {
  if (V10ART_P) return V10ART_P;
  return (V10ART_P = Promise.all([fetch('tpack/res-v10.json').then((r) => r.json()), fetch('pics/res-v10.webp').then((r) => r.blob()).then((b) => createImageBitmap(b))])
    .then(([t, img]) => {
      if (V10_P3) { V10ART = { t, img: tpackV10P3Strip(t, img) }; return V10ART; }
      // the gold a little brighter and yellower (it drew a dull orange mustard, (205, 162, 52), against the target's
      // (215, 196, 62) on screen): green lifted most, lit texels most; once, on a copy of the strip
      const c = mkCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const gold = [...t.cats.gold_large, ...t.cats.gold_medium, ...t.cats.gold_small], x1 = Math.max(...gold.map((i) => t.items[i][0] + t.items[i][1]));
      const id = g.getImageData(0, 0, x1, img.height), d = id.data;
      for (let p = 0; p < d.length; p += 4) {
        if (!d[p + 3]) continue;
        const l = (d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11) / 255, k = 0.85 + 0.35 * l;
        d[p] = Math.min(255, d[p] * 1.03 * k); d[p + 1] = Math.min(255, d[p + 1] * 1.15 * k); d[p + 2] = Math.min(255, d[p + 2] * 0.95 * k);
      }
      g.putImageData(id, 0, 0);
      V10ART = { t, img: c }; return V10ART; }).catch(() => null));
}
// V10 Phase 3 (owner, 2026-12-01; ?v10p3=0 for Phase 2): gold 7-9 nuggets a cell, more varied in size, its colour remapped
// by light (lit faces pale gold, shaded ones a deeper ochre) rather than lifted evenly; gems a little less saturated, more
// contrast between lit and shaded facets, drawn smaller (V10_GEM3: 0.85 of Phase 2's, tested against 0.8).
const V10_P3 = !(typeof location !== 'undefined' && /[?&]v10p3=0\b/.test(location.search));
let V10_GEM3 = typeof location !== 'undefined' && /[?&]v10gem=(\d+)/.exec(location.search) ? +/[?&]v10gem=(\d+)/.exec(location.search)[1] / 100 : 0.85;
function tpackV10P3Strip(t, img) {
  const c = mkCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, img.width, img.height), d = id.data, W = img.width;
  const goldCol = new Uint8Array(W), gemCol = new Uint8Array(W);
  for (const i of [...t.cats.gold_large, ...t.cats.gold_medium, ...t.cats.gold_small]) goldCol.fill(1, t.items[i][0], t.items[i][0] + t.items[i][1]);
  for (const i of [...t.cats.gem_large, ...t.cats.gem_medium, ...t.cats.gem_cluster]) gemCol.fill(1, t.items[i][0], t.items[i][0] + t.items[i][1]);
  // gold: by its own light (0 shade .. 1 lit) along deep ochre -> ochre -> gold -> pale gold
  const G = [[0, [96, 62, 10]], [0.32, [168, 118, 18]], [0.6, [226, 188, 38]], [0.82, [246, 224, 72]], [1, [252, 242, 140]]];   // (yellow gold, deep ochre shade, pale-gold peaks; the target's lit nuggets (245, 228, 84))
  const ramp = (u) => { for (let k = 1; k < G.length; k++) if (u <= G[k][0]) { const [a, A] = G[k - 1], [b, B] = G[k], f = (u - a) / (b - a); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]; } return G[G.length - 1][1]; };
  for (let p = 0; p < d.length; p += 4) {
    if (!d[p + 3]) continue;
    const x = (p >> 2) % W, l = d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11;
    if (goldCol[x]) { const u = Math.max(0, Math.min(1, (l - 95) / 105)), q = ramp(u); d[p] = q[0]; d[p + 1] = q[1]; d[p + 2] = q[2]; }
    else if (gemCol[x]) {   // saturation 0.85 about the texel's grey, then contrast 1.35 about the gem's middle tone
      for (let k = 0; k < 3; k++) { let v = l + (d[p + k] - l) * 0.85; v = 118 + (v - 118) * 1.35 + (l - 118) * 0.1; d[p + k] = Math.max(0, Math.min(255, v)); }
    }
  }
  g.putImageData(id, 0, 0);
  return c;
}
function v10Hash(a, b, c) { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
// A cell's pieces: [piece, x, y (view px from its north corner), rank], ranks 0..n-1 (removed from the highest first).
function tpackV10Layout(gem, cx, cy) {
  const key = (gem ? 'g' : 'o') + cx + ',' + cy + (V10_P3 ? ':3:' + V10_GEM3 : '');
  let L = v10Lay.get(key);
  if (L) return L;
  const T = V10ART.t, r = rng(v10Hash(cx, cy, gem ? 77 : 31)), pick = (cat) => T.cats[cat][Math.floor(r() * T.cats[cat].length)];
  const want = V10_P3 && !gem ? ['gold_large', ...(r() < 0.5 ? ['gold_large'] : ['gold_medium']), 'gold_medium', 'gold_medium', ...(r() < 0.35 ? ['gold_medium'] : []), 'gold_small', 'gold_small', 'gold_small', ...(r() < 0.3 ? ['gold_small'] : [])]   // (Phase 3: 7-9 nuggets)
    : gem ? ['gem_cluster', 'gem_large', 'gem_large', 'gem_medium', 'gem_medium', ...(r() < 0.5 ? ['gem_medium'] : [])]
    : ['gold_large', 'gold_large', 'gold_medium', 'gold_medium', 'gold_medium', 'gold_medium', 'gold_small', 'gold_small', 'gold_small', 'gold_small', ...(r() < 0.6 ? ['gold_small'] : []), ...(r() < 0.3 ? ['gold_small'] : [])];
  const VC = VIEW.c, VS = VIEW.s, VF = VIEW.F, out = [];
  for (const cat of want) {   // large first, so they find room; each kept clear of the others by most of their width
    const vs = V10_P3 ? (gem ? V10_GEM3 * (0.92 + r() * 0.16) : 0.78 + r() * 0.4) : 1;   // (Phase 3: more size variation, the mean about kept (0.98))
    const i = pick(cat), w = T.items[i][1] / 4 * (gem ? V10_SC.gem : V10_SC.gold) * vs;
    let best = null, bd = -Infinity;
    for (let k = 0; k < 14; k++) {
      const dx = 3 + r() * 18, dy = 3 + r() * 18, x = dx * VC - dy * VS, y = (dx * VS + dy * VC) * VF;
      let d = 1e9; for (const p of out) d = Math.min(d, Math.hypot(p[1] - x, (p[2] - y) * 1.6) - (p[4] + w) * 0.42);
      if (d > 0) { best = [i, x, y, 0, w, vs]; break; }
      if (d > bd) { bd = d; best = [i, x, y, 0, w, vs]; }
    }
    out.push(best);
  }
  const order = out.map((_, j) => j); for (let j = order.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [order[j], order[k]] = [order[k], order[j]]; }
  order.forEach((j, rank) => { out[j][3] = rank; });
  out.sort((a, b) => a[2] - b[2]);   // back to front
  v10Lay.set(key, out);
  return out;
}
// How many pieces stage lv keeps of n (at least 1).
const tpackV10Kept = (n, lv) => Math.max(1, Math.round(n * V10_KEEP[lv]));
let v10Shadow = null, v10FenGlow = null;
// Fen gems (MAPS `fenGround`): V10's small saturated gems fade into Heron Fen's night and mist. On fen maps only (cached
// under `:f`), lift crystal luminance/pale speculars and add a soft cool glow underneath so gem fields read at normal zoom.
function tpackFenGemFinish(c, g, L, keep) {
  const id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 24) continue;
    const r = d[p], gg = d[p + 1], b = d[p + 2], mx = Math.max(r, gg, b);
    // Keep the dark ground shadow (low alpha/very dark) untouched; lift gem crystal pixels toward bright luminous facets.
    if (d[p + 3] < 160 && mx < 40) continue;
    const l = r * 0.3 + gg * 0.59 + b * 0.11, peak = Math.max(0, (l - 95) / 140);
    // Pull dark/saturated crystal facets up strongly toward pale luminous tints so they cut through night grading and mist.
    d[p] = Math.min(255, 86 + r * 0.72 + peak * 60);
    d[p + 1] = Math.min(255, 90 + gg * 0.72 + peak * 62);
    d[p + 2] = Math.min(255, 106 + b * 0.74 + peak * 66);
  }
  g.putImageData(id, 0, 0);
  if (!v10FenGlow) {
    v10FenGlow = mkCanvas(48, 32);
    const sg = v10FenGlow.getContext('2d'), gr = sg.createRadialGradient(24, 16, 0, 24, 16, 22);
    gr.addColorStop(0, 'rgba(218,228,255,0.48)');
    gr.addColorStop(0.5, 'rgba(195,212,255,0.22)');
    gr.addColorStop(1, 'rgba(180,200,255,0)');
    sg.fillStyle = gr; sg.fillRect(0, 0, 48, 32);
  }
  g.save();
  g.globalCompositeOperation = 'destination-over';
  for (const [, x, y, rank, w] of L) if (rank < keep) g.drawImage(v10FenGlow, x - w * 0.85, y - w * 0.65, w * 1.7, w * 1.15);
  g.restore();
}
function tpackV10Cell(gem, lv, cx, cy) {
  if (V10_V11) return tpackV10Cell11(gem, lv, cx, cy);
  if (!V10ART) { tpackV10Load(); return null; }
  const fen = !!(gem && TPACK_FEN);
  const key = (gem ? 'g' : 'o') + cx + ',' + cy + ':' + lv + (V10_P3 ? ':3:' + V10_GEM3 : '') + (fen ? ':f' : '');
  let s = v10Cache.get(key);
  const now = performance.now();
  if (Math.abs(now - v10Frame.t) > 12) { v10Peak = Math.max(v10Peak * 0.999, v10Frame.n || 0); v10Frame = { t: now, ms: 0, id: (v10Frame.id || 0) + 1, n: 0 }; }
  if (s) { v10Cache.delete(key); v10Cache.set(key, s); if (s.used !== v10Frame.id) v10Frame.n++; s.used = v10Frame.id; return s; }   // (most recently used last)
  if (v10Frame.ms > V10_MS) return null;
  const t0 = performance.now(), T = V10ART.t, L = tpackV10Layout(gem, cx, cy), keep = tpackV10Kept(L.length, lv);
  const kt = typeof HD !== 'undefined' && HD.on ? HD.K : 1, c = mkCanvas(V10_TILE.w * kt, V10_TILE.h * kt), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.scale(kt, kt); g.translate(-V10_TILE.ox, -V10_TILE.oy);
  if (!v10Shadow) { v10Shadow = mkCanvas(32, 16); const sg = v10Shadow.getContext('2d'), gr = sg.createRadialGradient(16, 8, 0, 16, 8, 15); gr.addColorStop(0, 'rgba(14,16,4,0.5)'); gr.addColorStop(0.6, 'rgba(14,16,4,0.26)'); gr.addColorStop(1, 'rgba(14,16,4,0)'); sg.setTransform(1, 0, 0, 0.5, 0, 4); sg.fillStyle = gr; sg.fillRect(0, 0, 32, 32); }
  if (!fen) for (const [i, x, y, rank, w] of L) if (rank < keep) g.drawImage(v10Shadow, x - w * 0.42 + w * 0.12, y - w * 0.16 + w * 0.06, w * 0.95, w * 0.42);   // (shadows first, a touch down and right)
  const sc = gem ? V10_SC.gem * (fen ? 1.15 : 1) : V10_SC.gold;
  for (const [i, x, y, rank, , vs] of L) if (rank < keep) { const [sx, w, h, ox, oy] = T.items[i], k = sc * (vs || 1); g.drawImage(V10ART.img, sx, 0, w, h, x + ox * k, y + oy * k, w / 4 * k, h / 4 * k); }
  if (fen) tpackFenGemFinish(c, g, L, keep);
  c._k = kt;
  s = { img: c, ox: V10_TILE.ox, oy: V10_TILE.oy, pic: true };
  s.used = v10Frame.id; v10Frame.n++; v10Cache.set(key, s); v10Bytes += c.width * c.height * 4;
  const budget = Math.max(V10_BUDGET, v10Peak * 1.25 * c.width * c.height * 4);   // (never less than the tiles a frame shows, with room: no rebuilding while scrolling a wide view)
  // (the least recently used let go past the budget, but never a tile drawn this frame: a tablet zoomed out sees every ore cell
  // of the map at once, more than a phone's budget holds, and letting those go made them again every frame)
  for (const [k, v] of v10Cache) { if (v10Bytes <= budget) break; if (v.used === v10Frame.id) continue; v10Cache.delete(k); v10Bytes -= v.img.width * v.img.height * 4; }
  v10Frame.ms += performance.now() - t0;
  return s;
}

// V11 Phase 2 (2026-12-01; ?v11p2=0 for V10 Phase 3's cache): the resource tiles with a hard memory ceiling (V10_CEIL: 16 MB on a
// phone or tablet, 32 MB on a computer), made at a lower resolution when the tiles a frame shows would not fit at full HD (1x,
// then 0.5x: only when zoomed far out over large fields, where a tile is a few screen px), so the cache never has to let go of
// a tile still on screen. A tile not made yet stands in with the same cell's tile at another stage or resolution, never the old
// field pictures (no longer loaded on this map: art.js); the battle's tiles are made while the Loading card shows
// (tpackV10Prebuild, tpackV10Ready). Placement, depletion and regrowth as before.
const V10_V11 = !(typeof location !== 'undefined' && /[?&]v11p2=0\b/.test(location.search));
let V10_CEIL = (typeof GROUND_ROOMY !== 'undefined' && GROUND_ROOMY ? 32 : 16) * 1048576;
let v10Tier = 0, v10Pre = null, v10Stats = { built: 0, stand: 0, generic: 0, evicted: 0, peakMB: 0 }, v10Marked = false;
const v10Generic = new Map();   // (one shared tile a kind, stage and resolution: what a cell shows until its own is made)
// ui.js calls this at the start of each frame (a frame is not "12 ms since the last tile": making many tiles takes longer than that)
function tpackV10NewFrame() {
  v10Marked = true;
  v10Peak = Math.max(v10Peak * 0.995, v10Frame.n || 0); v10Frame = { t: performance.now(), ms: 0, id: (v10Frame.id || 0) + 1, n: 0 };
  const K = typeof HD !== 'undefined' && HD.on ? HD.K : 1, fit = (kt) => v10Peak * 1.15 * v10TileBytes(kt) <= V10_CEIL;
  v10Tier = fit(K) ? 0 : K > 1 && fit(1) ? 1 : 2;
}
const v10KT = () => { const K = typeof HD !== 'undefined' && HD.on ? HD.K : 1; return [K, 1, 0.5].filter((k) => k <= K)[Math.min(v10Tier, K > 1 ? 2 : 1)]; };
const v10TileBytes = (kt) => Math.round(V10_TILE.w * kt) * Math.round(V10_TILE.h * kt) * 4;
function v10Make(gem, lv, cx, cy, kt, fen) {
  const T = V10ART.t, L = tpackV10Layout(gem, cx, cy), keep = tpackV10Kept(L.length, lv);
  const c = mkCanvas(Math.max(1, Math.round(V10_TILE.w * kt)), Math.max(1, Math.round(V10_TILE.h * kt))), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.scale(c.width / V10_TILE.w, c.height / V10_TILE.h); g.translate(-V10_TILE.ox, -V10_TILE.oy);
  if (!v10Shadow) { v10Shadow = mkCanvas(32, 16); const sg = v10Shadow.getContext('2d'), gr = sg.createRadialGradient(16, 8, 0, 16, 8, 15); gr.addColorStop(0, 'rgba(14,16,4,0.5)'); gr.addColorStop(0.6, 'rgba(14,16,4,0.26)'); gr.addColorStop(1, 'rgba(14,16,4,0)'); sg.setTransform(1, 0, 0, 0.5, 0, 4); sg.fillStyle = gr; sg.fillRect(0, 0, 32, 32); }
  if (!(gem && fen)) for (const [i, x, y, rank, w] of L) if (rank < keep) g.drawImage(v10Shadow, x - w * 0.42 + w * 0.12, y - w * 0.16 + w * 0.06, w * 0.95, w * 0.42);
  const sc = gem ? V10_SC.gem * (fen ? 1.15 : 1) : V10_SC.gold;
  for (const [i, x, y, rank, , vs] of L) if (rank < keep) { const [sx, w, h, ox, oy] = T.items[i], k = sc * (vs || 1); g.drawImage(V10ART.img, sx, 0, w, h, x + ox * k, y + oy * k, w / 4 * k, h / 4 * k); }
  if (gem && fen) tpackFenGemFinish(c, g, L, keep);
  c._k = c.width / V10_TILE.w;
  v10Stats.built++;
  return { img: c, ox: V10_TILE.ox, oy: V10_TILE.oy, pic: true, used: -1 };
}
function v10Put(key, s) {
  v10Cache.set(key, s); v10Bytes += s.img.width * s.img.height * 4;
  for (const [k, v] of v10Cache) {   // (past the ceiling the least recently used go, never a tile on screen this frame: the tier keeps those within it)
    if (v10Bytes <= V10_CEIL) break;
    if (v.used === v10Frame.id) continue;
    v10Cache.delete(k); v10Bytes -= v.img.width * v.img.height * 4; v10Stats.evicted++;
  }
  v10Stats.peakMB = Math.max(v10Stats.peakMB, v10Bytes / 1048576);
}
function tpackV10Cell11(gem, lv, cx, cy) {
  if (!V10ART) { tpackV10Load(); return null; }
  if (!v10Marked && Math.abs(performance.now() - v10Frame.t) > 12) tpackV10NewFrame();   // (no draw loop marking frames: a test)
  const fen = !!(gem && TPACK_FEN), fTag = fen ? ':f' : '';
  const kt = v10KT(), base = (gem ? 'g' : 'o') + cx + ',' + cy + ':', key = base + lv + ':' + kt + fTag;
  let s = v10Cache.get(key);
  if (s) { v10Cache.delete(key); v10Cache.set(key, s); if (s.used !== v10Frame.id) v10Frame.n++; s.used = v10Frame.id; return s; }
  if (v10Frame.ms > V10_MS) {   // over this frame's making time: the same cell at another stage or resolution stands in, else a shared tile of its kind
    v10Frame.n++;   // (it is still wanted: counted, so the tier knows)
    for (const l of [lv, lv + 1, lv - 1, lv + 2, lv - 2, lv + 3, lv - 3]) for (const k2 of [kt, 2, 1, 0.5]) { const o = v10Cache.get(base + l + ':' + k2 + fTag); if (o) { v10Stats.stand++; o.used = v10Frame.id; return o; } }
    const gk = (gem ? 'g' : 'o') + lv + ':' + kt + fTag;
    let gt = v10Generic.get(gk); if (!gt) v10Generic.set(gk, gt = v10Make(gem, lv, 7 + lv, 11, kt, fen));
    v10Stats.generic++;
    return gt;
  }
  const t0 = performance.now();
  s = v10Make(gem, lv, cx, cy, kt, fen); s.used = v10Frame.id; v10Frame.n++;
  v10Put(key, s);
  v10Frame.ms += performance.now() - t0;
  return s;
}
// The battle's resource tiles made before it shows (art.js newGround starts it; ui.js's Loading card waits for tpackV10Ready):
// a few ms at a time, every ore cell at its stage, up to the ceiling.
function tpackV10Prebuild(g) {
  if (!V10_V11 || !g || typeof tpackV10For !== 'function' || !tpackV10For(g.mapId)) return;
  const fenMap = tpackFenFor(g.mapId);
  v10Pre = { g, done: false }; v10Generic.clear();
  const run = () => {
    if (v10Pre.g !== g) return;
    if (!V10ART) { tpackV10Load().then(() => setTimeout(run, 0)); return; }
    if (!v10Pre.cells) { v10Pre.cells = []; for (let c = 0; c < g.ore.length; c++) if (g.ore[c] > 0) v10Pre.cells.push(c); v10Pre.i = 0; }
    const t0 = performance.now(), kt = v10KT();
    while (v10Pre.i < v10Pre.cells.length && performance.now() - t0 < 8) {
      const c = v10Pre.cells[v10Pre.i++], o = g.ore[c], lv = o >= 190 ? 3 : o >= 120 ? 2 : o >= 60 ? 1 : 0, gem = !!g.gem[c], fen = !!(gem && fenMap), cx = c % MAP, cy = Math.floor(c / MAP), key = (gem ? 'g' : 'o') + cx + ',' + cy + ':' + lv + ':' + kt + (fen ? ':f' : '');
      if (v10Bytes + v10TileBytes(kt) > V10_CEIL * 0.8) { v10Pre.i = v10Pre.cells.length; break; }
      if (!v10Cache.has(key)) v10Put(key, v10Make(gem, lv, cx, cy, kt, fen));
    }
    if (v10Pre.i < v10Pre.cells.length) setTimeout(run, 0); else v10Pre.done = true;
  };
  run();
}
const tpackV10Ready = () => !V10_V11 || typeof G === 'undefined' || !G || typeof tpackV10For !== 'function' || !tpackV10For(G.mapId) || !!(v10Pre && v10Pre.g === G && v10Pre.done);
const tpackV10Diag = () => ({ tiles: v10Cache.size, MB: +(v10Bytes / 1048576).toFixed(2), peakMB: +v10Stats.peakMB.toFixed(2), ceilMB: V10_CEIL / 1048576, tier: v10Tier, built: v10Stats.built, standIns: v10Stats.stand, sharedStandIns: v10Stats.generic, evicted: v10Stats.evicted, visiblePeak: Math.round(v10Peak) });

// V11 Phase 3: lighting, colour and depth (owner, 2026-12-01; Copper Bluffs, MAPS `hdV11`; ?v11p3=0 for Phase 2's; independent of
// the renderer's ?v11p2). Environment only: the grass graded in the ground shader (gl.js uV11), the conifers and broadleaf
// toned once per sprite (below), the static shade baked into the ground (art.js shadeTile); units, buildings, team colours,
// the interface and the light pass are not touched.
const V11P3_OFF = typeof location !== 'undefined' && /[?&]v11p3=0\b/.test(location.search);
const tpackV11P3 = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].hdV11) && !V11P3_OFF;
let V11_TONE = false;   // (set by art.js groundPainter for the map in play: the trees' tone)
// Conifers a deeper, richer olive (less lime: green down a little, red up a little), the lit needles kept; broadleaf a lighter
// olive, staying brighter than the conifers. Applied to a sprite's pixels once (trunks and painted shadows left).
function tpackV11Tone(c, conifer) {
  const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let p = 0; p < d.length; p += 4) {
    if (d[p + 3] < 8) continue;
    const r = d[p], gg = d[p + 1], b = d[p + 2], l = r * 0.3 + gg * 0.59 + b * 0.11;
    if (gg < r * 0.95 || l < 10) continue;
    const lit = Math.min(1, Math.max(0, (l - 80) / 100)), k = conifer ? 0.88 + 0.1 * lit : 0.96 + 0.06 * lit;
    d[p] = Math.min(255, r * (conifer ? 1.08 : 1.05) * k); d[p + 1] = Math.min(255, gg * (conifer ? 0.95 : 0.97) * k); d[p + 2] = Math.min(255, b * (conifer ? 0.98 : 0.95) * k);
  }
  g.putImageData(id, 0, 0);
}

// V11 Phase 4A: the modular HD bridge (owner, 2026-12-01; the owner's ChatGPT pack Red_Horizon_V11_HD_Bridge_Pack, credited
// in CREDITS.md; docs/v11-bridge-production-spec.md). Copper Bluffs only, MAPS `bridgeV11`; ?v11bridge=0 for the old picture.
// tools/pics/pack-bridge-v11.py packs the modules' layers, each cut to its visible box, into pics/bridge-v11-{x,y}.webp (4x zoom
// 1; about 4 MB decoded each) and tpack/bridge-v11.json (each module's canvas, origin and length, and its layers' parts).
// A straight bridge of whole cells is put together once
// (START, MID / MID-P alternating, END) at 2 px a view pixel: `under` (supports, shadow, deck, far parapet: drawn where the old
// picture was, under the units) and the near parapet cut into strips 6 world px long, each sorted into the drawing list at
// the near edge's depth (ui.js), so units on the deck pass behind it and units in front of it stay in front.
const V11B_OFF = typeof location !== 'undefined' && /[?&]v11bridge=0\b/.test(location.search);
const tpackV11BridgeFor = (id) => !!(MAPS[validMap(id)] && MAPS[validMap(id)].bridgeV11) && !V11B_OFF;
let V11B = null, V11B_P = null, V11B_FAIL = false;
// V11 Phase 4B (owner, 2026-12-01): the pack's revision 2 (same geometry and canvases; new materials), bridge-v11r2;
// ?v11bridge2=0 for revision 1 (Phase 4A) exactly.
// V11 Phase 4C: revision 3 (bridge-v11r3: taller parapets, deeper fascia, lit piers, continuous asphalt); ?v11bridge3=0 for
// Phase 4B (revision 2) exactly.
const V11B_Q = typeof location !== 'undefined' ? location.search : '';
// V11 bridge revision 4, Gate 3 (owner, 2026-12-01): the approved Blender model (Gate 2C; tools/blender/bridge-v11r4.py,
// maps/designs/sheets/bridge-v11-rev4c-blender/, packed as bridge-v11r4) is the bridge; ?v11bridge4=0 gives revision 3.
const V11B_NAME = /[?&]v11bridge2=0\b/.test(V11B_Q) ? 'bridge-v11' : /[?&]v11bridge3=0\b/.test(V11B_Q) ? 'bridge-v11r2'
  : /[?&]v11bridge4=0\b/.test(V11B_Q) ? 'bridge-v11r3' : 'bridge-v11r4';
const V11B_SHADOW_FIRST = V11B_NAME === 'bridge-v11r3' || V11B_NAME === 'bridge-v11r4';   // (the shadow under the supports: it darkens the water, not the piers)
const v11bCache = new WeakMap();
// Native-scale box faces, like the steel model: a 5.6-unit fascia,
// independent 12-unit post bays and two flanged silver beams. Rasterize
// directly into the near/far sprite layers at the deck's projection.
function bridgeGuard(g, point, near, length, half, K, step = Infinity) {
  const edge = (near ? 1 : -1) * (half - 1.8);
  const P = (x, v, z) => {
    const p = point(x, edge + v);
    p[1] -= z * VK * K;
    return p;
  };
  function face(color, a, b, c, d) {
    g.fillStyle = color; g.beginPath(); g.moveTo(...a);
    g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath(); g.fill();
  }
  function box(x, y, w, bottom, top, side, cap, end) {
    const a = P(x, w, top), b = P(y, w, top), c = P(y, -w, top);
    // A single outline per face avoids seams where a beam bends up the ramps.
    if (y - x > step) {
      const strip = (colour, v, z) => {
        g.fillStyle = colour; g.beginPath(); g.moveTo(...a);
        for (let t = x + step; t < y; t += step) g.lineTo(...P(t, w, top));
        g.lineTo(...b); g.lineTo(...P(y, v, z));
        for (let t = x + Math.floor((y - x) / step) * step; t >= x; t -= step) g.lineTo(...P(t, v, z));
        g.closePath(); g.fill();
      };
      strip(side, w, bottom);
      face(end, b, c, P(y, -w, bottom), P(y, w, bottom));
      strip(cap, -w, top);
      return;
    }
    face(side, a, b, P(y, w, bottom), P(x, w, bottom));
    face(end, b, c, P(y, -w, bottom), P(y, w, bottom));
    face(cap, a, b, c, P(x, -w, top));
  }
  const lo = 13, hi = length - lo;
  if (near) {
    box(lo, hi, 2, -5.6, 0, '#515967', '#abb2b9', '#343943');
    box(lo, hi, 2.2, -5.9, -5.1, '#272f39', '#757e87', '#333b45');
    for (let x = lo + 6; x < hi - 1; x += 12)
      box(x, x + 1, 2.15, -5.1, -0.4, '#89919a', '#adb2b6', '#373f4c');
  }
  box(lo, hi, 2.1, 0, 1.3, '#636d79', '#bfc4c6', '#474e57');
  for (let x = lo + 3; x < hi; x += 12) {
    box(x - 1.4, x + 1.4, 1.6, 1, 2, '#39414a', '#909ba4', '#303944');
    box(x - 1, x + 1, 1, 2, 8.9, '#596777', '#dde0e1', '#35404d');
  }
  for (const z of [3.0, 7.6]) {
    box(lo, hi, 1.1, z, z + 1.45, '#78838e', '#dfe4e6', '#495260');
    box(lo, hi, 1.23, z - 0.45, z, '#343e48', '#aeb9c4', '#384351');
  }
  for (const x of [lo, hi - 2.5])
    box(x, x + 2.5, 1.8, 1, 9.6, '#8e99a3', '#edf0eb', '#414956');
}

const v11bConcept = id => {
  const m = MAPS[validMap(id)];
  return !!(m && m.bridgeConcept && !m.custom);
};
const v11bName = id => v11bConcept(id) ? 'bridge-v11r4' : V11B_NAME;
const v11bBatches = new WeakMap();
let v11bBatch = null;
const v11bOk = () => !!V11B && !!G && V11B.batch === v11bBatches.get(G.bridges) && V11B.batch.mapId === G.mapId;

async function prepareBridgeBatch(batch, pack, bridges) {
  for (const b of bridges) {
    // Let the Loading card paint between spans. A later battle supersedes us.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (batch !== v11bBatch) break;
    buildV11Bridge(b, pack, batch.mapId);
  }
  // Stubs and debris sample the finished road, so release both decoded
  // sheets (about 8 MB) once all crossings have been assembled.
  for (const bitmap of [...Object.values(pack.img), ...Object.values(pack.imgEnds)]) bitmap.close();
  batch.pending = false;
}
function tpackV11BridgeLoad(g) {
  const world = g || G, mapId = world.mapId;
  if (v11bBatch && v11bBatches.get(world.bridges) === v11bBatch && v11bBatch.mapId === mapId) return V11B_P;
  const NM = v11bName(mapId);
  const batch = v11bBatch = { mapId, pending: v11bConcept(mapId) };
  v11bBatches.set(world.bridges, batch);
  V11B = null; V11B_FAIL = false;
  const sheet = (r) => fetch('pics/' + NM + '-' + r + '.webp').then((x) => (x.ok ? x.blob() : Promise.reject(new Error('bridge-v11')))).then((b) => createImageBitmap(b));
  const runs = [...new Set((world.bridges || []).map((b) => (Math.abs(b.a.y - b.b.y) < 0.5 ? 'x' : 'y')))];
  return (V11B_P = fetch('tpack/' + NM + '.json').then((r) => r.json())
    .then((t) => {
      // (revision 4: a run's END variants are in a sheet of their own, fetched only if a bridge on this map needs one)
      const endsFor = new Set((world.bridges || []).filter((b) => { const ax = Math.abs(b.a.y - b.b.y) < 0.5, n = Math.round((ax ? Math.abs(b.b.x - b.a.x) : Math.abs(b.b.y - b.a.y)) / CELL), ph = (36 + CELL * (n - 2)) % 96, R = t.runs[ax ? 'x' : 'y'];
        return ph !== 12 && R && R['end-p' + ph]; }).map((b) => (Math.abs(b.a.y - b.b.y) < 0.5 ? 'x' : 'y')));
      return Promise.all([...runs.map((r) => sheet(r).then((im) => ['m', r, im])), ...[...endsFor].map((r) => sheet(r + '-ends').then((im) => ['e', r, im]))])
        .then(async l => {
          if (batch !== v11bBatch) {
            for (const [, , bitmap] of l) bitmap.close();
            return null;
          }
          const pack = V11B = { t, img: {}, imgEnds: {}, batch };
          for (const [k, r, im] of l) (k === 'm' ? pack.img : pack.imgEnds)[r] = im;
          if (batch.pending) await prepareBridgeBatch(batch, pack, world.bridges);
          return pack;
        });
    })
    .catch(() => { if (batch === v11bBatch) { V11B = null; V11B_FAIL = true; } return null; }));
}
const tpackV11BridgeReady = () => !(typeof G !== 'undefined' && G && tpackV11BridgeFor(G.mapId)) || (v11bOk() && !v11bBatch.pending) || V11B_FAIL;
// The modules of a bridge n cells long: START, n - 2 middles (MID, MID-P alternating; variants 1, 1, 2, 2, ...), END.
function tpackV11BridgeSeq(n) {
  const s = ['start'];
  for (let i = 0; i < n - 2; i++) s.push((i % 2 ? 'midp' : 'mid') + (((i >> 1) % 2) + 1));
  return s.concat('end');
}
const v11bStats = { built: 0, bytes: 0, ms: 0 };
function tpackV11Bridge(b) {
  if (!v11bOk()) {
    if (!v11bBatch || v11bBatch.mapId !== G.mapId || v11bBatches.get(G.bridges) !== v11bBatch) tpackV11BridgeLoad(G);
    return null;
  }
  if (v11bBatch.pending) return v11bCache.get(b) || null;
  return buildV11Bridge(b, V11B, G.mapId);
}
function buildV11Bridge(b, pack, mapId) {
  let sp = v11bCache.get(b);
  if (sp !== undefined) return sp;
  const t0 = performance.now();
  const alongX = Math.abs(b.a.y - b.b.y) < 0.5, alongY = Math.abs(b.a.x - b.b.x) < 0.5, run = alongX ? 'x' : 'y';
  const L = alongX ? Math.abs(b.b.x - b.a.x) : Math.abs(b.b.y - b.a.y), n = Math.round(L / CELL), T = pack.t, R = T.runs[run], img = pack.img[run];
  sp = null;
  // (supported: straight bridges of whole cells, 2 or more, at least the native artwork width; others keep the
  // old picture)
  if ((alongX || alongY) && img && R && n >= 2 && Math.abs(n * CELL - L) < 0.5 && b.w > 80.6) {
    const a0 = alongX ? (b.a.x < b.b.x ? b.a : b.b) : (b.a.y < b.b.y ? b.a : b.b), E = CELL * 0.5, W = 81.6;
    // Keep the native centre module and overlap two side modules. The three
    // opted-in layouts all fit within three widths including the curb overlap.
    const concept = v11bConcept(mapId), offset = (b.w - W) / 2;
    const offs = concept ? [-offset, 0, offset] : [0];
    const at = alongX ? { x: a0.x - E, y: a0.y } : { x: a0.x, y: a0.y - E };   // (the START module's origin: the outer end of its slab)
    const S = 1 / T.scale, K = 2, wv = (u, v) => (alongX ? toView(u, v) : toView(v, u));   // (view px from `at`, zoom 1)
    const seq = tpackV11BridgeSeq(n), mods = [];
    // (revision 4: its materials repeat every 4 cells, and its END was rendered for one place in that repeat; for other lengths
    // the END rendered at the matching place, end-p36 / end-p60 / end-p84, so its join is exact too)
    const ph = (36 + CELL * (n - 2)) % 96;
    if (ph !== 12 && R['end-p' + ph] && pack.imgEnds && pack.imgEnds[run]) seq[seq.length - 1] = 'end-p' + ph;
    let u = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [li, off] of offs.entries()) {
      u = 0;
      for (const m of seq) {
        const info = R[m], [X, Y] = wv(u, off);
        const x0 = X - info.ox * S, y0 = Y - info.oy * S;
        mods.push({ m, info, x0, y0, li, u }); minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x0 + info.w * S); maxY = Math.max(maxY, y0 + info.h * S);
        u += info.len;
      }
    }
    const noApron = MAPS[validMap(mapId)].bridgeApron === false;
    const APRON = concept ? (noApron ? 12 : 34) : 0;
    if (APRON) for (const uu of [-(APRON), u + (APRON)]) for (const vv of [offs[0] - W / 2 - 6, offs[offs.length - 1] + W / 2 + 6]) {
      const [X, Y] = wv(uu, vv); minX = Math.min(minX, X); minY = Math.min(minY, Y); maxX = Math.max(maxX, X); maxY = Math.max(maxY, Y);
    }
    const cw = Math.ceil((maxX - minX) * K), ch = Math.ceil((maxY - minY) * K);
    // The reference has one weathered centre stripe across the full roadway.
    // Replace each outside tile's paint with adjacent asphalt, without scaling.
    const finishRoad = (g) => {
      const r = rng(Math.round(b.a.x * 13 + b.a.y * 29 + b.b.x * 3 + b.b.y * 5));
      const [ax, ay] = wv(1, 0), [bx, by] = wv(0, 1), half = b.w / 2;
      const road = () => g.setTransform(ax * K, ay * K, bx * K, by * K, -minX * K, -minY * K);
      for (const off of [offs[0], offs[2]]) {
        g.save(); road();
        g.beginPath(); g.rect(14, off - 4, u - 28, 8); g.clip();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(g.canvas, Math.round(bx * 10 * K), Math.round(by * 10 * K));
        g.restore();
      }
      g.save(); road();
      for (let x = 14; x < u - 14; x++) {
        if ((x - 14) % 18 < 16) {
          g.fillStyle = r() < 0.18 ? '#ba925599' : '#e4bc6bbf';
          g.fillRect(x, -1.2, 1.15, 2.1 + r() * 0.55);
        }
      }
      for (const side of [-1, 1]) {
        g.fillStyle = '#e1d8b55c';
        g.fillRect(14, side * (half - 10), u - 28, 1);
        for (let i = 0; i < u; i++) {
          g.fillStyle = r() < 0.5 ? '#17181b16' : '#cab69212';
          g.fillRect(14 + r() * (u - 44), side * (6 + r() * (half - 18)), 3 + r() * 13, 0.8);
        }
      }
      // A continuous alpha field for the entire approach. Vary the boundary
      // smoothly across the road, never erasing individual rows into shadow.
      const depth = noApron ? 12 : 34, width = Math.ceil(b.w) + 12;
      const mask = mkCanvas(depth + 32, width), mg = mask.getContext('2d');
      const pixels = mg.createImageData(mask.width, width);
      for (const end of [0, 1]) {
        g.save();
        if (end) { g.translate(u, 0); g.scale(-1, 1); }
        const phase = r() * 6.28;
        if (!noApron) {
          // Worn concrete at the abutment, with dust spilling over its lip.
          g.fillStyle = '#b7b3a4'; g.fillRect(0, -half, 13, b.w);
          for (let v = -half; v < half; v += 13) {
            g.fillStyle = '#706f6c99'; g.fillRect(0, v, 13, 0.65);
            g.fillStyle = '#e6dfc880'; g.fillRect(0, v + 0.65, 13, 0.6);
          }
          const dust = g.createLinearGradient(-depth, 0, 30, 0);
          dust.addColorStop(0, '#b99457'); dust.addColorStop(0.48, '#c2a065dc');
          dust.addColorStop(0.72, '#c8ae794d'); dust.addColorStop(1, '#c8ae7900');
          g.fillStyle = dust; g.fillRect(-depth, -half, depth + 30, b.w);
          for (let i = 0; i < b.w * 6; i++) {
            const x = r() * (depth + 26) - depth, v = (r() - 0.5) * b.w;
            g.fillStyle = r() < 0.5 ? '#51432f4d' : '#ffedc863';
            g.fillRect(x, v, 0.6 + r() * 2, 0.5 + r());
          }
        }
        for (let j = 0; j < width; j++) {
          const v = j - width / 2;
          const noise = Math.sin(v * 0.17 + phase) + 0.46 * Math.sin(v * 0.39) + 0.19 * Math.cos(v * 0.81);
          const start = noApron ? 5 + noise : -29 + noise * 4;
          for (let i = 0; i < mask.width; i++) {
            const x = i - depth;
            const t = Math.min(1, Math.max(0, (x - start) / (noApron ? 14 : 36)));
            const edge = Math.max(0, Math.min(1, (half - Math.abs(v) + 1) / 10));
            const shoulder = noApron ? 1 : edge + (1 - edge) * Math.min(1, Math.max(0, x / 12));
            pixels.data[(j * mask.width + i) * 4 + 3] = 255 * (1 - t * t * (3 - 2 * t) * shoulder);
          }
        }
        mg.putImageData(pixels, 0, 0);
        g.globalCompositeOperation = 'destination-out';
        g.drawImage(mask, -depth, -width / 2);
        g.restore();
      }
      g.restore();
    };
    const layer = (lays, lane) => {   // (lane: that one's parts alone; else both, far to near)
      const c = mkCanvas(cw, ch), g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const P0 = (uu, vv) => { const [X, Y] = wv(uu, vv); return [(X - minX) * K, (Y - minY) * K]; };
      for (const L2 of lays) {
        if (concept && (L2 === 'railnear' || L2 === 'railfar')) {
          bridgeGuard(g, P0, L2 === 'railnear', u, b.w / 2, K);
          continue;
        }
        for (const [li] of offs.entries()) if (lane === undefined || lane === li) {
          if (concept) {
            // No shadow or pier ink under the feathered ends. The deck clips
            // overlap by a pixel so antialiasing cannot leave a hairline gap.
            const deck = L2 === 'deck', inset = deck ? 0 : 16;
            const va = !deck || li === 0 ? -999 : offs[li] - offset / 2 - 0.5;
            const vb = !deck || li === 2 ? 999 : offs[li] + offset / 2 + 0.5;
            g.save(); g.beginPath(); g.moveTo(...P0(inset, va)); g.lineTo(...P0(u - inset, va));
            g.lineTo(...P0(u - inset, vb)); g.lineTo(...P0(inset, vb)); g.closePath(); g.clip();
          }
          for (const q of mods) {
          const pt = q.info.parts[L2]; if (!pt || q.li !== li) continue;
          const [sx, sy, w, h, dx, dy] = pt;
          g.drawImage(q.info.sheet === 'ends' ? pack.imgEnds[run] : img, sx, sy, w, h, (q.x0 + dx * S - minX) * K, (q.y0 + dy * S - minY) * K, w * S * K, h * S * K);
          }
          if (concept) g.restore();
        }
        if (concept && L2 === 'deck') finishRoad(g);
      }
      c._k = K; return c;
    };
    // (revision 3: the shadow under the supports, so it darkens the water and not the piers' lit faces; it covers them all at
    // about 44%)
    const under = layer(concept || V11B_SHADOW_FIRST ? ['shadow', 'supports', 'deck', 'railfar'] : ['supports', 'shadow', 'deck', 'railfar']);
    // The near parapet in strips 6 world px long, cut on the screen's columns along its near edge (v = off + W/2 - 1).
    const strips = [], STEP = 6, total = u;
    for (const [li, off] of offs.entries()) {
      if (li < offs.length - 1) continue;   // (side by side: only the near one's)
      const near = layer(['railnear'], li), colAt = (uu) => (wv(uu, off + W / 2 - 1)[0] - minX) * K;
      for (let s0 = 0; s0 < total; s0 += STEP) {
        const s1 = Math.min(total, s0 + STEP);
        let c0 = Math.round(Math.min(colAt(s0), colAt(s1))), c1 = Math.round(Math.max(colAt(s0), colAt(s1)));
        if (s0 === 0) { if (alongX) c0 = 0; else c1 = cw; }   // (the first and last strips take the parapets' end blocks to the canvas edge)
        if (s1 >= total) { if (alongX) c1 = cw; else c0 = 0; }
        if (c1 <= c0) continue;
        // Keep only the narrow band occupied by each foreground rail.
        const row = t => (wv(t, off + W / 2)[1] - minY) * K;
        const y0 = concept ? Math.max(0, Math.floor(row(s0) - 18 * K)) : 0;
        const y1 = concept ? Math.min(ch, Math.ceil(row(s1) + 12 * K)) : ch;
        const c = mkCanvas(c1 - c0, y1 - y0);
        c.getContext('2d').drawImage(near, c0, y0, c.width, c.height, 0, 0, c.width, c.height); c._k = K;
        // (its place in the list: the near edge a cell past its far end, so a unit standing against the parapet, whose picture
        // reaches over the strips beside it, is drawn before them too; V11 Phase 4B: at its own far end a tank hard against
        // the parapet was drawn over the strips to its left)
        const kd = V11B_NAME === 'bridge-v11' ? 0 : CELL;   // (?v11bridge2=0: Phase 4A's place exactly)
        const [kx, ky] = alongX ? [at.x + s1 + kd, at.y + off + W / 2] : [at.x + off + W / 2, at.y + s1 + kd];
        strips.push({ kind: 'brail', x: kx, y: ky, sp: { img: c, ox: minX + c0 / K, oy: minY + y0 / K }, at });
      }
    }
    // (contributor's change by JGFortanelli: the bridge destroyed (a span down, world.js breakSpan): a stub of deck left at
    // each end, broken off on a ragged line across it, and slabs of deck and parapet lying tilted in the water between, half
    // under it. Made the first time it is wanted; ui.js draws it in place of the bridge.)
    let ruinPic = null;
    const ruin = () => {
      if (ruinPic) return ruinPic;
      const r = rng(Math.round(b.a.x * 31 + b.a.y * 17 + b.b.x * 7 + b.b.y));
      const c = mkCanvas(cw, ch), stubs = mkCanvas(cw, ch); let g = stubs.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const full = concept ? under : layer(V11B_SHADOW_FIRST ? ['shadow', 'supports', 'deck', 'railfar', 'railnear'] : ['supports', 'shadow', 'deck', 'railfar', 'railnear']);
      const P = (uu, vv) => { const [X, Y] = wv(uu, vv); return [(X - minX) * K, (Y - minY) * K]; };
      const v0 = offs[0] - W / 2 - 4, v1 = offs[offs.length - 1] + W / 2 + 4;
      // The stubs: each end up to a ragged edge (cut in the ground plane, the clip raised to take in the parapets above it).
      const reaches = [];
      for (const end of [0, 1]) {
        const reach = CELL * 0.5 + total * (0.1 + r() * 0.08), edge = [];
        for (let vv = v0; vv <= v1 + 0.1; vv += 5) edge.push([vv, reach + (r() - 0.5) * CELL * 0.9]);
        const U = (uu) => (end ? total - uu : uu); reaches.push(reach + CELL * 0.5);
        g.save(); g.beginPath();
        for (let lift = 0; lift <= 16 * K; lift += 2 * K) {
          const pts = [P(U(-CELL), v0), ...edge.map(([vv, uu]) => P(U(uu), vv)), P(U(-CELL), v1)];
          g.moveTo(pts[0][0], pts[0][1] - lift); for (const q of pts.slice(1)) g.lineTo(q[0], q[1] - lift); g.closePath();
        }
        g.clip('nonzero'); g.drawImage(full, 0, 0);
        if (concept) for (const { sp } of strips)
          g.drawImage(sp.img, Math.round((sp.ox - minX) * K), Math.round((sp.oy - minY) * K));
        g.restore();
        // A dark broken edge of rubble along the break.
        g.fillStyle = 'rgba(40, 38, 36, 0.6)';
        for (const [vv, uu] of edge) if (r() < 0.6) { const q = P(U(uu), vv); g.fillRect(q[0] - K, q[1] - 2 * K, (1 + r() * 2) * K, (1 + r() * 2) * K); }
      }
      // Wreckage in the water: pieces of the deck's middle modules (and of its parapets), each a broken part of one, tilted,
      // sunk to the water's level and half under it.
      g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const mids = mods.filter((q) => q.u > reaches[0] && q.u + q.info.len < total - reaches[1]);
      const nPieces = Math.max(4, Math.round(total / CELL * offs.length * 0.45));
      for (let i = 0; i < nPieces && mids.length; i++) {
        const q = mids[(r() * mids.length) | 0], rail = !concept && i % 3 === 2, part = q.info.parts[rail ? (r() < 0.5 ? 'railfar' : 'railnear') : 'deck'];
        if (!part) continue;
        const [sx, sy, w, h, dx, dy] = part, fw = w * (rail ? 0.5 + r() * 0.4 : 0.35 + r() * 0.35), fh = h * (rail ? 0.9 : 0.35 + r() * 0.35);
        const fx = sx + r() * (w - fw), fy = sy + r() * (h - fh);
        const pw = Math.ceil(fw * S * K) + 4, ph = Math.ceil(fh * S * K) + 4, pc = mkCanvas(pw, ph), pg = pc.getContext('2d');
        if (concept) {
          // Cut a fractured slab from this module's position on the cached road.
          const px = (q.x0 + (dx + fx - sx) * S - minX) * K;
          const py = (q.y0 + (dy + fy - sy) * S - minY) * K;
          pg.beginPath(); pg.moveTo(2, ph * 0.3); pg.lineTo(pw * 0.58, 2);
          pg.lineTo(pw - 2, ph * 0.4); pg.lineTo(pw * 0.7, ph - 2);
          pg.lineTo(pw * 0.22, ph * 0.83); pg.closePath(); pg.clip();
          pg.drawImage(under, px, py, pw - 4, ph - 4, 2, 2, pw - 4, ph - 4);
        } else pg.drawImage(q.info.sheet === 'ends' ? pack.imgEnds[run] : img, fx, fy, fw, fh, 2, 2, fw * S * K, fh * S * K);
        // Bake the submerged slab's shading into the pixels, including on iOS.
        pg.globalCompositeOperation = 'source-atop';
        pg.fillStyle = 'rgba(0,0,0,0.2)'; pg.fillRect(0, 0, pw, ph);
        const wg = pg.createLinearGradient(0, ph * 0.3, 0, ph); wg.addColorStop(0, 'rgba(30, 52, 84, 0)'); wg.addColorStop(0.6, 'rgba(30, 52, 84, 0.35)'); wg.addColorStop(1, 'rgba(28, 50, 82, 0.85)');
        pg.fillStyle = wg; pg.fillRect(0, 0, pw, ph);
        // where: under where it was, along the bridge and across it, dropped from the deck's height to the water
        const cx = (q.x0 + (dx + (fx - sx) + fw / 2) * S - minX) * K, cy = (q.y0 + (dy + (fy - sy) + fh / 2) * S - minY) * K + (14 + r() * 8) * K;
        g.save(); g.translate(cx + (r() - 0.5) * 14 * K, cy); g.rotate((r() - 0.5) * (rail ? 0.9 : 0.5));
        g.drawImage(pc, -pw / 2, -ph / 2);
        g.fillStyle = 'rgba(225, 235, 245, 0.6)';   // (foam where it meets the water)
        for (let k = 0; k < 6; k++) g.fillRect(-pw / 2 + r() * pw, ph * (0.05 + r() * 0.3), 1.5 * K, 1 * K);
        g.restore();
      }
      g.drawImage(stubs, 0, 0);
      c._k = K;
      return (ruinPic = { img: c, ox: minX, oy: minY });
    };
    sp = { under: { img: under, ox: minX, oy: minY }, strips, at, seq, ruin };
    v11bStats.built++; v11bStats.bytes += 4 * (cw * ch + strips.reduce((n, r) => n + r.sp.img.width * r.sp.img.height, 0)); v11bStats.ms += performance.now() - t0;
  }
  v11bCache.set(b, sp);
  return sp;
}

// (contributor's change by JGFortanelli, Rivergate City, MAPS `quays`: looks only) Stone quay walls along a river, so its water reads
// as lying lower than the streets: on each bank whose edge faces the viewer (land to the west or north of the water) a wall face
// `quays` world units tall is drawn over the water's edge (dressed blocks, a pale coping, a dark wet foot with weed); on the far
// edges a thin shade on the water under the bank. The water, the heights and every rule are as before (water is height 0 to the
// game); the walls are pictures over the ground, in chunks of 16 cells, drawn before the bridges (ui.js).
const quayCache = new WeakMap();
function tpackQuays() {
  const m = G && MAPS[validMap(G.mapId)];
  if (!m || !m.quays || /[?&]quays=0\b/.test(typeof location !== 'undefined' ? location.search : '')) return null;
  let out = quayCache.get(G);
  if (out) return out;
  const H = m.quays * VK, K = 2, CH = 16, water = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && G.terr[y * MAP + x] >= 4;
  const groups = new Map();
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
    if (water(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP || !water(nx, ny)) continue;
      // the edge between them, in world px, from A to B
      const ex = dx > 0 ? x + 1 : dx < 0 ? x : null, ey = dy > 0 ? y + 1 : dy < 0 ? y : null;
      const A = ex !== null ? [ex * CELL, y * CELL] : [x * CELL, ey * CELL], B = ex !== null ? [ex * CELL, (y + 1) * CELL] : [(x + 1) * CELL, ey * CELL];
      const k = ((x / CH) | 0) + ',' + ((y / CH) | 0);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ A, B, face: dx * VIEW.s + dy * VIEW.c > 0, x, y });
    }
  }
  out = [];
  const rnd = (a, b) => { let v = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  for (const [k, edges] of groups) {
    const [gx, gy] = k.split(',').map(Number), at = { x: gx * CH * CELL, y: gy * CH * CELL };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const V = (p) => toView(p[0] - at.x, p[1] - at.y);
    for (const e of edges) for (const p of [e.A, e.B]) { const [X, Y] = V(p); minX = Math.min(minX, X - 2); maxX = Math.max(maxX, X + 2); minY = Math.min(minY, Y - 6); maxY = Math.max(maxY, Y + H + 6); }
    const c = mkCanvas(Math.ceil((maxX - minX) * K), Math.ceil((maxY - minY) * K)), g = c.getContext('2d');
    const P = (p, dz) => { const [X, Y] = V(p); return [(X - minX) * K, (Y - minY + (dz || 0)) * K]; };
    const quad = (a, b, d, e2) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...d); g.lineTo(...e2); g.closePath(); };
    // the far banks' shade first (on the water just past the edge), then the walls
    for (const e of edges) if (!e.face) {
      // (the water lies above this edge on the screen: the bank's lip hides its near strip, so a dark band up from the edge)
      const a = P(e.A), b = P(e.B), my = Math.min(a[1], b[1]), gr = g.createLinearGradient(0, my + 0.5 * K, 0, my - 4 * K);
      gr.addColorStop(0, 'rgba(14, 22, 34, 0.6)'); gr.addColorStop(1, 'rgba(14, 22, 34, 0)');
      g.fillStyle = gr; quad([a[0], a[1] + 0.5 * K], [b[0], b[1] + 0.5 * K], [b[0], b[1] - 4 * K], [a[0], a[1] - 4 * K]); g.fill();
      g.fillStyle = 'rgb(176, 170, 158)'; quad([a[0], a[1] - 0.6 * K], [b[0], b[1] - 0.6 * K], [b[0], b[1] + 0.6 * K], [a[0], a[1] + 0.6 * K]); g.fill();   // (its coping)
    }
    for (const e of edges) if (e.face) {
      const len = Math.hypot(e.B[0] - e.A[0], e.B[1] - e.A[1]), n = Math.round(len / 6), lerp = (t) => [e.A[0] + (e.B[0] - e.A[0]) * t, e.A[1] + (e.B[1] - e.A[1]) * t];
      const lit = e.A[0] === e.B[0] ? 1 : 0.86;   // (faces turned east a little brighter than those turned south)
      for (const row of [0, 1]) for (let i = 0; i < n; i++) {   // two courses of blocks, the upper offset half a block
        const sh = row ? 0.5 : 0, t0 = Math.max(0, (i - sh) / n), t1 = Math.min(1, (i + 1 - sh) / n), z0 = row ? H * 0.5 : 0, z1 = row ? H : H * 0.5;
        const r = rnd(e.x * 7 + i + row * 101, e.y * 13 + (e.face ? 1 : 0)), tone = (138 + r * 30) * lit;
        g.fillStyle = `rgb(${tone | 0}, ${(tone * 0.97) | 0}, ${(tone * 0.9) | 0})`;
        quad(P(lerp(t0), z0), P(lerp(t1), z0), P(lerp(t1), z1), P(lerp(t0), z1)); g.fill();
      }
      g.strokeStyle = 'rgba(40, 38, 34, 0.6)'; g.lineWidth = 0.5 * K;   // joints
      for (let i = 0; i <= n; i++) for (const row of [0, 1]) { const t = Math.min(1, Math.max(0, (i - (row ? 0.5 : 0)) / n)), z0 = row ? H * 0.5 : 0, z1 = row ? H : H * 0.5; g.beginPath(); g.moveTo(...P(lerp(t), z0)); g.lineTo(...P(lerp(t), z1)); g.stroke(); }
      g.beginPath(); g.moveTo(...P(e.A, H * 0.5)); g.lineTo(...P(e.B, H * 0.5)); g.stroke();
      // shading down the face, the wet foot with weed, the coping along the top, and a dark line where the water meets it
      let gr = g.createLinearGradient(0, P(e.A)[1], 0, P(e.A, H)[1]);
      gr.addColorStop(0, 'rgba(0, 0, 0, 0)'); gr.addColorStop(0.6, 'rgba(10, 14, 18, 0.1)'); gr.addColorStop(0.8, 'rgba(40, 48, 32, 0.45)'); gr.addColorStop(1, 'rgba(24, 30, 22, 0.75)');
      g.fillStyle = gr; quad(P(e.A), P(e.B), P(e.B, H), P(e.A, H)); g.fill();
      g.fillStyle = 'rgb(176, 170, 158)'; quad(P(e.A, -0.6), P(e.B, -0.6), P(e.B, 1.1), P(e.A, 1.1)); g.fill();
      g.fillStyle = 'rgba(60, 56, 50, 0.7)'; quad(P(e.A, 1.1), P(e.B, 1.1), P(e.B, 1.6), P(e.A, 1.6)); g.fill();
      g.fillStyle = 'rgba(200, 214, 224, 0.35)'; quad(P(e.A, H - 0.4), P(e.B, H - 0.4), P(e.B, H + 0.5), P(e.A, H + 0.5)); g.fill();   // (the water lapping)
      gr = g.createLinearGradient(0, P(e.A, H)[1], 0, P(e.A, H + 5)[1]);   // (its shadow on the water)
      gr.addColorStop(0, 'rgba(12, 20, 32, 0.45)'); gr.addColorStop(1, 'rgba(12, 20, 32, 0)');
      g.fillStyle = gr; quad(P(e.A, H + 0.5), P(e.B, H + 0.5), P(e.B, H + 5), P(e.A, H + 5)); g.fill();
    }
    c._k = K;
    out.push({ at, img: c, ox: minX, oy: minY });
  }
  quayCache.set(G, out);
  return out;
}
