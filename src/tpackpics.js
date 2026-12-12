'use strict';
// Copper Bluffs' trees and rock piles (this private build; from claude/ra2-terrain-integration 18d672b, models.js ROCK_PICS and
// rockSprite, TREE_PICS and treePicSprite, with art.js's re-cut tables; tpack.js sets its own over them): the owner's rock sheet (ChatGPT, 2026-11-28/29; credited in CREDITS.md),
// pics/rocks.webp cut by tools/pics/cut-sheet.py ([x, w, h, ox, oy] from the pile's front foot, view px, 4 px a view px).
// Only the terrain pack's maps stand rock piles upright in the list (art.js groundPainter `upright`); every other map keeps
// its voxel rocks painted into the ground. Here, not in models.js: the sprite bake hashes that file. Fetched when a battle
// on such a map first draws one (?pics=0: the voxel rock).
const ROCK_PIC_ON = typeof location !== 'undefined' && !/[?&]pics=0\b/.test(location.search) && /^(https?|app):$/.test(location.protocol) && typeof createImageBitmap === 'function';
const ROCK_PICS = { items: [[0, 252, 174, -19.64, -29.24], [254, 255, 163, -22.58, -26.29], [511, 246, 186, -20.62, -32.62], [759, 164, 161, -30.0, -26.29], [925, 264, 193, -26.84, -33.27], [1191, 243, 158, -14.51, -25.85], [1436, 241, 191, -17.13, -34.04], [1679, 169, 168, -28.42, -27.49]] };
let rockPicImg = null;
const rockPicCache = new Map();
let rockPicWant = false;
const rockPicFetch = () => { if (rockPicWant || !ROCK_PIC_ON) return; rockPicWant = true; fetch('pics/rocks.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error('rocks')))).then((b) => createImageBitmap(b)).then((im) => { rockPicImg = im; }).catch(() => {}); };
function rockSprite(v, sc) {
  const key = v + ':' + sc + ':' + !!rockPicImg;
  let s = rockPicCache.get(key);
  if (s) return s;
  if (!rockPicImg) {
    rockPicFetch();
    if (!scenery.rocksUp) scenery.rocksUp = [0, 1, 2, 3, 4].map((i) => renderVox(rockModel(i * 53 + 7), 0));
    return scenery.rocksUp[v % 5];
  }
  const [x, w, h, ox, oy] = ROCK_PICS.items[v % ROCK_PICS.items.length], K = 4;
  const c = mkCanvas(Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(h * sc))), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(rockPicImg, x, 0, w, h, 0, 0, c.width, c.height);
  c._k = K;
  const objW = w / K / 1.6;   // (the box holds the pile and its shadow to the right)
  s = { img: c, ox: ox * sc, oy: (oy + objW * 0.25) * sc };
  rockPicCache.set(key, s);
  return s;
}
ROCK_PICS.items = [[0,253,90,-14.07,-20.97],[255,212,81,-14.07,-17.03],[469,199,79,-15.48,-18.16],[670,164,66,-10.41,-11.96],[836,125,64,-6.9,-10.56],[963,127,62,-11.68,-9.01]];

// The owner's painted trees (ChatGPT, 2026-11-28; CREDITS.md): pics/trees.webp, the source of the terrain pack's V7 woods
// (tpack.js tpackV7Sprite) until its own vegetation strip is in.
const TREE_PICS = { items: [[0, 160, 213, -13.48, -44.0], [162, 172, 183, -14.89, -36.04], [336, 156, 180, -13.76, -35.95], [494, 119, 138, -11.61, -27.52], [615, 119, 169, -10.58, -35.39], [736, 131, 203, -17.04, -39.41], [869, 155, 161, -12.26, -31.46], [1026, 177, 167, -15.73, -34.08], [1205, 149, 169, -13.39, -33.51], [1356, 161, 142, -14.14, -26.31], [1519, 149, 209, -13.67, -45.87], [1670, 79, 144, -10.67, -29.11]], tree: [1, 3, 5, 7, 9], pine: [0, 2, 4, 6, 8, 10, 11] };
let treePicImg = null;
// (fetched when a battle on a terrain-pack map lays its woods: art.js groundPainter; never swapped into other maps' trees)
let treePicWant = false;
const treePicFetch = () => { if (treePicWant || !ROCK_PIC_ON) return; treePicWant = true; fetch('pics/trees.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error('trees')))).then((b) => createImageBitmap(b)).then((im) => { treePicImg = im; }).catch(() => {}); };
function treePicSprite(j) {
  const [x, w, h, ox, oy] = TREE_PICS.items[j], hd = typeof HD !== 'undefined' && HD.on, kt = hd ? HD.K : 1;
  const c = mkCanvas(Math.max(1, Math.round(w / 4 * kt)), Math.max(1, Math.round(h / 4 * kt))), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(treePicImg, x, 0, w, h, 0, 0, c.width, c.height);
  if (hd) c._k = kt;
  const sh = mkCanvas(1, 1);
  return { img: c, ox, oy, sh, sox: 0, soy: 0, pic: true };
}
