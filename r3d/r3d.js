'use strict';
// Red Horizon 3D prototype: the battlefield drawn in real-time 3D with Three.js (r3d/vendor/three.min.js), in place of
// ui.js draw(). Drawing only: the battle (world.js), the computer (ai.js), input, the sidebar, saves and replays are the
// game's own. ui.js calls in here at a few points marked "R3D": draw, the screen-to-ground point (s2w), the screen spots
// of units and structures (tap picking, drag boxes), and the loading card. Notes: r3d/README.md.
//
// World to 3D: world (x, y) on the ground -> three (X = x, Z = y), height up the Y axis, all in world pixels (24 a cell).
// Heights: the battle's own (world.js hgtAt, 0..30 px) shown VS times taller, plus what only the 3D ground has: the river
// cut into a channel under its water (its bed well below the banks), the ford a shallow dip, the crags' rock standing up.
// Units stand on `unitY`: the same ground less the parts only the 3D ground has where they can drive (no channel under a
// bridge: the deck; the ford's dip: yes, they wade through it). Clicks find the ground with `pickY` (the deck on a
// bridge, the water's surface on water), so the cell a tap lands in is the cell the battle uses.
const R3D = (() => {
  if (typeof R3D_ON === 'undefined' || !R3D_ON) return { on: false };
  const T3 = THREE;
  // The 2D renderer's WebGL stages stand down (they would bake the 2D ground for nothing).
  if (typeof GLR === 'object' && GLR) { GLR.on = false; GLR.paused = true; }
  const VS = 2.0;               // the ground's heights shown this many times taller
  const WL = -4;                // the water's surface
  const DEEP = 24, SHALLOW = 6; // the river's bed below the banks; the ford's
  const CRAG = 30;              // crags stand this high over the ground
  const DECK = 0.6;             // a bridge's deck over the banks
  const STEP = 8;               // the ground's mesh: a point every STEP world px
  const RIM = 14;               // cells of ground past the map's edge, fading into haze
  const FOV = 34;
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Quality: one look on every device, lighter work on phones (shadow map size, resolution scale, particle budget).
  const Q = touch ? { shadow: 1024, scale: 0.8, parts: 1400, strStep: 2 } : { shadow: 2048, scale: 1, parts: 4000, strStep: 1 };
  const qs = typeof location !== 'undefined' ? location.search + location.hash : '';
  if (/r3dq=low/.test(qs)) Object.assign(Q, { shadow: 1024, scale: 0.7, parts: 1200, strStep: 2 });
  if (/r3dq=high/.test(qs)) Object.assign(Q, { shadow: 2048, scale: 1, parts: 4000, strStep: 1 });
  // Holding 30 fps: unless ?r3dq= pins the quality, a slow device steps down (resolution, then shadows, then particles)
  // and a fast one steps the resolution back up (govern(), each frame). Q0 is where it starts and the most it returns to.
  const PINNED = /r3dq=/.test(qs), Q0 = Object.assign({}, Q);

  let renderer = null, scene, camera, sun, hemi, ready = false, world = null;   // world: what is built for the current G
  const stats = { ms: 0, calls: 0, tris: 0, parts: 0, units: 0, fps: 0 };

  // ---------------------------------------------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------------------------------------------
  const S = (a) => { a = Math.max(0, Math.min(1, a)); return a * a * (3 - 2 * a); };
  const hash = (i, j, k = 0) => { let v = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 77, 1442695041); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y), u = S(x - i), v = S(y - j);
    const a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
  const fbm = (x, y, k) => vnoise(x, y, k) * 0.55 + vnoise(x * 2.1, y * 2.1, k + 9) * 0.3 + vnoise(x * 4.3, y * 4.3, k + 19) * 0.15;
  const srgb = (hex) => new T3.Color().setStyle(hex, T3.SRGBColorSpace);
  const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const rgbOf = (hex) => { const c = srgb(hex); return [c.r, c.g, c.b]; };
  function canvasTex(w, h, fn, srgbTex) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new T3.CanvasTexture(c);
    if (srgbTex) t.colorSpace = T3.SRGBColorSpace;
    return t;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Heights (built per battle: buildHeights)
  // ---------------------------------------------------------------------------------------------------------------
  let H = null;   // { n, carveT, carveU, raise, bridge (cell flags) }
  const isBridgeCell = (c) => G.terr[c] === 5 && !(G.ford && G.ford[c]);
  function buildHeights() {
    const n = Math.round(WORLD / STEP) + 1, cT = new Float32Array(n * n), cU = new Float32Array(n * n), rs = new Float32Array(n * n);
    const ford = G.ford || new Uint8Array(NCELLS), cliff = G.cliff || new Uint8Array(NCELLS);
    const water = (c) => G.terr[c] === 4 && !ford[c];
    // Distance (px) from (x, y), inside cell set `inSet`, to the nearest cell outside it (within R cells); 0 outside the set.
    const R = 2;
    const depthIn = (x, y, inSet) => {
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      const c0 = inMap(cx, cy) ? idx(cx, cy) : -1;
      if (c0 < 0 || !inSet(c0)) return 0;
      let best = (R + 1) * CELL;
      for (let j = cy - R; j <= cy + R; j++) for (let i = cx - R; i <= cx + R; i++) {
        if (inMap(i, j) && inSet(idx(i, j))) continue;
        const dx = Math.max(i * CELL - x, 0, x - (i + 1) * CELL), dy = Math.max(j * CELL - y, 0, y - (j + 1) * CELL);
        best = Math.min(best, Math.hypot(dx, dy));
      }
      return best;
    };
    const deepT = (c) => water(c) || isBridgeCell(c), shalT = (c) => deepT(c) || !!ford[c];
    const deepU = water, shalU = (c) => water(c) || !!ford[c];
    const crag = (c) => !!cliff[c];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(WORLD - 0.01, i * STEP), y = Math.min(WORLD - 0.01, j * STEP), k = j * n + i;
      cT[k] = Math.max(DEEP * S(depthIn(x, y, deepT) / 18), SHALLOW * S(depthIn(x, y, shalT) / 9));
      cU[k] = Math.max(DEEP * S(depthIn(x, y, deepU) / 18), SHALLOW * S(depthIn(x, y, shalU) / 9));
      const dc = depthIn(x, y, crag);
      rs[k] = dc > 0 ? CRAG * (0.55 + 0.6 * fbm(x / 40, y / 40, 3)) * S(dc / 16) : 0;
    }
    H = { n, cT, cU, rs };
  }
  const lat = (A, x, y) => {   // bilinear on the STEP lattice
    const n = H.n, fx = Math.max(0, Math.min(n - 1.001, x / STEP)), fy = Math.max(0, Math.min(n - 1.001, y / STEP));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * n + i;
    return (A[k] + (A[k + 1] - A[k]) * u) * (1 - v) + (A[k + n] + (A[k + n + 1] - A[k + n]) * u) * v;
  };
  const inside = (x, y) => x >= 0 && y >= 0 && x < WORLD && y < WORLD;
  // The 3D ground's height.
  function groundY(x, y) {
    const cx = Math.max(0, Math.min(WORLD - 1, x)), cy = Math.max(0, Math.min(WORLD - 1, y));
    return hgtAt(cx, cy) * VS - lat(H.cT, cx, cy) + lat(H.rs, cx, cy);
  }
  // Where a unit on the ground stands.
  function unitY(x, y) {
    const c = cellOfPos(x, y);
    if (isBridgeCell(c)) return DECK;
    return hgtAt(x, y) * VS - lat(H.cU, x, y);
  }
  // What a tap meets: the deck on a bridge, the water's surface over water, else the ground.
  function pickY(x, y) {
    if (!inside(x, y)) return groundY(x, y);
    const c = cellOfPos(x, y);
    if (isBridgeCell(c)) return DECK;
    return Math.max(groundY(x, y), G.terr[c] === 4 || (G.ford && G.ford[c]) ? WL : -1e9);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Set-up
  // ---------------------------------------------------------------------------------------------------------------
  function init() {
    if (renderer) return true;
    const cv = document.createElement('canvas');
    cv.id = 'r3d';
    cv.style.cssText = 'position:fixed;left:0;top:var(--ts);display:block;pointer-events:none';
    const game = document.getElementById('game');
    game.parentNode.insertBefore(cv, game);
    try {
      renderer = new T3.WebGLRenderer({ canvas: cv, antialias: !touch, powerPreference: 'high-performance', stencil: false });
    } catch (e) { console.error('r3d', e); return false; }
    renderer.outputColorSpace = T3.SRGBColorSpace;
    renderer.toneMapping = T3.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T3.PCFShadowMap;
    renderer.info.autoReset = false;
    scene = new T3.Scene();
    const haze = srgb('#b9a78e');
    scene.background = haze;
    scene.fog = new T3.Fog(haze, 900, 3200);
    camera = new T3.PerspectiveCamera(FOV, 1, 8, 6000);
    hemi = new T3.HemisphereLight(srgb('#c8d4e8'), srgb('#6a4a30'), 0.95);
    scene.add(hemi);
    sun = new T3.DirectionalLight(srgb('#ffe8c8'), 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(Q.shadow, Q.shadow);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.6;
    sun.shadow.camera.layers.enable(1);
    scene.add(sun); scene.add(sun.target);
    addEventListener('webglcontextlost', () => { ready = false; });
    // craters: world.js tells the 2D look (lookfx.js lookDug) where the ground changed; the 3D ground listens there too
    const look = window.lookDug;
    window.lookDug = function (x, y, r) { if (world) dugQ.push([x, y, r]); return typeof look === 'function' ? look.apply(this, arguments) : undefined; };
    return true;
  }
  // The sun: from the west-north-west, 50 degrees up (shadows fall toward the camera's right and a little toward it).
  const SUN_DIR = new T3.Vector3(-0.62, 0.92, -0.38).normalize();

  // A tileable noise (red, green: two smooth fields; blue: a finer one), for the water's ripples and foam.
  let NOISE = null;
  function noiseTex() {
    if (NOISE) return NOISE;
    const w = 128, data = new Uint8Array(w * w * 4);
    const tile = (x, y, s, k) => { // value noise that wraps every w px at scale s
      const P = w / s, fx = x / s, fy = y / s, i = Math.floor(fx), j = Math.floor(fy), u = S(fx - i), v = S(fy - j);
      const hh = (a, b) => hash(((a % P) + P) % P, ((b % P) + P) % P, k);
      return (hh(i, j) + (hh(i + 1, j) - hh(i, j)) * u) * (1 - v) + (hh(i, j + 1) + (hh(i + 1, j + 1) - hh(i, j + 1)) * u) * v; };
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (tile(x, y, 16, 1) * 0.65 + tile(x, y, 8, 2) * 0.35) * 255;
      data[i + 1] = (tile(x, y, 16, 3) * 0.65 + tile(x, y, 8, 4) * 0.35) * 255;
      data[i + 2] = (tile(x, y, 8, 5) * 0.5 + tile(x, y, 4, 6) * 0.5) * 255;
      data[i + 3] = 255;
    }
    NOISE = new T3.DataTexture(data, w, w, T3.RGBAFormat);
    NOISE.wrapS = NOISE.wrapT = T3.RepeatWrapping; NOISE.magFilter = T3.LinearFilter; NOISE.minFilter = T3.LinearMipmapLinearFilter; NOISE.generateMipmaps = true;
    NOISE.needsUpdate = true;
    return NOISE;
  }
  // Shared materials
  let M = null;
  function materials() {
    if (M) return M;
    const detail = canvasTex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        // tileable: noise on a torus
        const a = x / w * Math.PI * 2, b = y / h * Math.PI * 2;
        const n = fbm(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + Math.cos(b) * 3, 1) * 0.6 + vnoise(Math.sin(b) * 9 + x * 0.02, Math.cos(b) * 9, 5) * 0.4;
        const grain = hash(x, y, 3), blade = hash(x >> 1, y >> 2, 4);
        const v = 0.62 + n * 0.5 + (grain - 0.5) * 0.26 + (blade > 0.82 ? 0.12 : blade < 0.12 ? -0.14 : 0);
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v * 230)); img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    detail.wrapS = detail.wrapT = T3.RepeatWrapping;
    detail.anisotropy = 4;
    const vox = new T3.MeshLambertMaterial({ vertexColors: true });
    const burnt = new T3.MeshLambertMaterial({ color: srgb('#2b2723') });
    const glow = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const puff = canvasTex(128, 128, (g, w) => {
      const img = g.createImageData(w, w);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / w * 2 - 1, r = Math.hypot(dx, dy);
        const n = fbm(x / 14, y / 14, 11);
        const a = Math.max(0, 1 - r * (1.05 + (0.5 - n) * 0.9)) ** 1.4;
        const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 200 + n * 55; img.data[i + 3] = a * 255;
      }
      g.putImageData(img, 0, 0);
    });
    const blob = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const scorch = canvasTex(128, 128, (g, w) => {
      const img = g.createImageData(w, w);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / w * 2 - 1, r = Math.hypot(dx, dy), n = fbm(x / 10, y / 10, 21);
        const a = Math.max(0, Math.min(1, (1 - r * (1 + (0.5 - n) * 0.8)) * 1.8));
        const i = (y * w + x) * 4; img.data[i] = 20 + n * 25; img.data[i + 1] = 17 + n * 20; img.data[i + 2] = 14 + n * 15; img.data[i + 3] = a * 215;
      }
      g.putImageData(img, 0, 0);
    }, true);
    M = { detail, vox, burnt, glow, puff, blob, scorch };
    return M;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The ground
  // ---------------------------------------------------------------------------------------------------------------
  const COL = {
    grass: rgbOf('#8c8a4e'), grass2: rgbOf('#6f7740'), dry: rgbOf('#a99760'), dirt: rgbOf('#9a7150'), dirt2: rgbOf('#80583c'),
    rock: rgbOf('#9a5a3c'), rock2: rgbOf('#6e3e2a'), rockHi: rgbOf('#b8805a'), bed: rgbOf('#5a4a36'), wood: rgbOf('#5b6234'),
    ore: rgbOf('#7a6234'), sand: rgbOf('#b49a6c'),
  };
  function groundColour(x, y, gy, slope) {
    // the cell under a jittered point (so borders between kinds of ground are ragged, not on the grid)
    const jx = x + (vnoise(x / 30, y / 30, 41) - 0.5) * 22, jy = y + (vnoise(x / 30, y / 30, 43) - 0.5) * 22;
    const c = inside(jx, jy) ? cellOfPos(jx, jy) : -1;
    const t = c >= 0 ? G.terr[c] : 0;
    const n = fbm(x / 160, y / 160, 7), m = fbm(x / 45, y / 45, 9);
    let col = mixc(COL.grass, COL.dry, S((n - 0.35) * 2.2));
    col = mixc(col, COL.grass2, S((m - 0.6) * 3) * 0.6);
    if (t === 1) col = mixc(COL.dirt, COL.dirt2, m);
    else if (t === 2) col = mixc(COL.wood, COL.grass2, m);
    if (c >= 0 && G.ore[c] > 0) col = mixc(col, COL.ore, 0.65);
    // banks and beds
    if (gy < -1) col = mixc(col, COL.bed, S((-gy - 1) / 5));
    else if (gy < 3 && c >= 0 && (G.terr[c] === 4 || (G.ford && G.ford[c]))) col = mixc(col, COL.sand, 0.6);
    // rock: steep slopes and crags, red copper strata
    const rk = Math.max(S((slope - 0.55) * 2.2), c >= 0 && G.cliff && G.cliff[c] ? 1 : 0);
    if (rk > 0) {
      const strata = 0.5 + 0.5 * Math.sin(gy * 0.55 + fbm(x / 20, y / 20, 13) * 4);
      col = mixc(col, mixc(mixc(COL.rock, COL.rock2, strata), COL.rockHi, S((m - 0.55) * 3) * 0.5), rk);
    }
    // a little lighter on the heights
    const lift = Math.max(0, Math.min(1, gy / 60)) * 0.08;
    return [col[0] * (1 + lift), col[1] * (1 + lift), col[2] * (1 + lift * 0.6)];
  }
  function buildGround() {
    const n0 = H.n, P = RIM * CELL / STEP, n = n0 + 2 * P;   // with the rim past the map's edge
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    const ys = new Float32Array(n * n);
    const height = (i, j) => {
      const x = (i - P) * STEP, y = (j - P) * STEP;
      const out = Math.max(0, -x, x - WORLD, -y, y - WORLD);   // px past the map's edge
      const ex = Math.max(0, Math.min(WORLD, x)), ey = Math.max(0, Math.min(WORLD, y));
      let gy = groundY(ex, ey);
      if (out > 0) gy = gy * (1 - S(out / (RIM * CELL * 0.6))) + (fbm(x / 90, y / 90, 31) - 0.4) * 50 * S(out / (RIM * CELL));
      return gy;
    };
    const colour = (i, j) => {
      const k = j * n + i, x = (i - P) * STEP, y = (j - P) * STEP;
      const dx = (ys[j * n + Math.min(n - 1, i + 1)] - ys[j * n + Math.max(0, i - 1)]) / (2 * STEP), dy = (ys[Math.min(n - 1, j + 1) * n + i] - ys[Math.max(0, j - 1) * n + i]) / (2 * STEP);
      const out = Math.max(0, -x, x - WORLD, -y, y - WORLD);
      let c = groundColour(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)), ys[k], Math.hypot(dx, dy));
      if (out > 0) c = mixc(c, mixc(COL.dry, COL.dirt2, fbm(x / 70, y / 70, 33)), S(out / 150));
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i - P) * STEP, y = (j - P) * STEP, k = j * n + i, gy = height(i, j);
      ys[k] = gy;
      pos[k * 3] = x; pos[k * 3 + 1] = gy; pos[k * 3 + 2] = y;
      uv[k * 2] = x / 96; uv[k * 2 + 1] = y / 96;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) colour(i, j);
    const index = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if ((i + j) % 2) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
    }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T3.BufferAttribute(col, 3));
    geo.setAttribute('uv', new T3.BufferAttribute(uv, 2));
    geo.setIndex(new T3.BufferAttribute(n * n > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    geo.computeVertexNormals();
    const mat = new T3.MeshLambertMaterial({ vertexColors: true, map: materials().detail });
    // the detail texture twice, at two scales and turned, so it never shows its repeat
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        vec4 d1 = texture2D(map, vMapUv);
        vec4 d2 = texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.29 + vec2(0.37, 0.11));
        vec4 d3 = texture2D(map, mat2(0.6, 0.8, -0.8, 0.6) * vMapUv * 2.7);
        diffuseColor.rgb *= (d1.rgb * 0.45 + d2.rgb * 0.35 + d3.rgb * 0.2) * 1.12;`);
    };
    const mesh = new T3.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    // The shroud (never uncovered ground): the same mesh raised and black, see-through where uncovered (shroudUpdate).
    const sPos = new Float32Array(pos), sA = new Float32Array(n * n);
    const sGeo = new T3.BufferGeometry();
    sGeo.setAttribute('position', new T3.BufferAttribute(sPos, 3));
    sGeo.setAttribute('alpha', new T3.BufferAttribute(sA, 1));
    const sIdx = new Uint32Array((n - 1) * (n - 1) * 6);
    sGeo.setIndex(new T3.BufferAttribute(sIdx, 1));
    const sMat = new T3.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, vA); }',
    });
    const shroud = new T3.Mesh(sGeo, sMat);
    shroud.renderOrder = 5; shroud.matrixAutoUpdate = false; shroud.frustumCulled = false;
    return { mesh, shroud, n, P, ys, sPos, sA, sIdx, pos, height, colour };
  }
  // A crater dug or filled (world.js digCrater / fillCraters change hgtAt): the ground's mesh follows there, so units,
  // clicks (pickY) and the drawn ground keep agreeing. Heights, then colours (slope) and normals one point wider.
  const dugQ = [];
  function groundDug() {
    const gw = world.ground, { n, P, ys, pos, sPos, height, colour } = gw, geo = gw.mesh.geometry, nor = geo.attributes.normal.array;
    while (dugQ.length) {
      const [x, y, r] = dugQ.shift();
      const i0 = Math.max(0, Math.floor((x - r) / STEP) + P - 1), i1 = Math.min(n - 1, Math.ceil((x + r) / STEP) + P + 1);
      const j0 = Math.max(0, Math.floor((y - r) / STEP) + P - 1), j1 = Math.min(n - 1, Math.ceil((y + r) / STEP) + P + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, gy = height(i, j), d = gy - ys[k];
        ys[k] = gy; pos[k * 3 + 1] = gy; sPos[k * 3 + 1] += d;
      }
      for (let j = Math.max(0, j0 - 1); j <= Math.min(n - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(n - 1, i1 + 1); i++) {
        colour(i, j);
        const k = j * n + i;
        const dx = (ys[j * n + Math.min(n - 1, i + 1)] - ys[j * n + Math.max(0, i - 1)]) / 2, dz = (ys[Math.min(n - 1, j + 1) * n + i] - ys[Math.max(0, j - 1) * n + i]) / 2;
        const l = Math.hypot(dx, STEP, dz);
        nor[k * 3] = -dx / l; nor[k * 3 + 1] = STEP / l; nor[k * 3 + 2] = -dz / l;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    gw.shroud.geometry.attributes.position.needsUpdate = true;
  }
  // The shroud follows G.seen (cells uncovered). Soft at its edge (about a cell), raised over what it hides.
  let shroudSig = -1;
  function shroudUpdate(force) {
    const gw = world.ground;
    if (!force && !G.shroudDirty3 && shroudSig === G.seen) return;
    G.shroudDirty3 = false; shroudSig = G.seen;
    stats.shroudBuilds = (stats.shroudBuilds || 0) + 1;
    const { n, P, ys, sPos, sA } = gw, seen = G.seen;
    const cov = (cx, cy) => (inMap(cx, cy) ? (seen[idx(cx, cy)] ? 0 : 1) : 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i - P) * STEP, y = (j - P) * STEP, k = j * n + i;
      // the four cells round this point, softened over their middles
      const fx = x / CELL - 0.5, fy = y / CELL - 0.5, cx = Math.floor(fx), cy = Math.floor(fy), u = fx - cx, v = fy - cy;
      let a = (cov(cx, cy) * (1 - u) + cov(cx + 1, cy) * u) * (1 - v) + (cov(cx, cy + 1) * (1 - u) + cov(cx + 1, cy + 1) * u) * v;
      if (x < 0 || y < 0 || x > WORLD || y > WORLD) a = Math.max(a, cov(Math.max(0, Math.min(MAP - 1, Math.floor(x / CELL))), Math.max(0, Math.min(MAP - 1, Math.floor(y / CELL)))));
      a = S(a * 1.4 - 0.1);
      sA[k] = a;
      sPos[k * 3 + 1] = Math.max(ys[k], WL) + 0.8 + a * 70;
    }
    // draw only the quads that still cover something (most of them once a battle has uncovered the map: none)
    const sidx = gw.sIdx; let m = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (sA[a] < 0.004 && sA[b] < 0.004 && sA[c] < 0.004 && sA[d] < 0.004) continue;
      if ((i + j) % 2) { sidx[m++] = a; sidx[m++] = c; sidx[m++] = b; sidx[m++] = b; sidx[m++] = c; sidx[m++] = d; }
      else { sidx[m++] = a; sidx[m++] = c; sidx[m++] = d; sidx[m++] = a; sidx[m++] = d; sidx[m++] = b; }
    }
    gw.shroud.geometry.index.needsUpdate = true;
    gw.shroud.geometry.setDrawRange(0, m);
    gw.shroud.visible = m > 0;
    gw.shroud.geometry.attributes.position.needsUpdate = true;
    gw.shroud.geometry.attributes.alpha.needsUpdate = true;
    gw.shroud.geometry.computeBoundingSphere();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Water: over every water, ford and bridge cell (and one round them), moving waves and shore foam in its shader.
  // ---------------------------------------------------------------------------------------------------------------
  function buildWater() {
    const wet = new Uint8Array(NCELLS);
    for (let c = 0; c < NCELLS; c++) if (G.terr[c] >= 4 || (G.ford && G.ford[c])) wet[c] = 1;
    const pos = [], depth = [], index = [];
    const sub = 3, s = CELL / sub;
    for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
      let near = false;
      for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) if (inMap(cx + i, cy + j) && wet[idx(cx + i, cy + j)]) { near = true; break; }
      if (!near) continue;
      const base = pos.length / 3;
      for (let j = 0; j <= sub; j++) for (let i = 0; i <= sub; i++) {
        const x = cx * CELL + i * s, y = cy * CELL + j * s;
        pos.push(x, WL, y); depth.push(WL - groundY(x, y));
      }
      for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
        const a = base + j * (sub + 1) + i, b = a + 1, c = a + sub + 1, d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    geo.setAttribute('depth', new T3.Float32BufferAttribute(depth, 1));
    geo.setIndex(index.length / 3 > 65535 ? index : index);
    const uniforms = T3.UniformsUtils.merge([T3.UniformsLib.fog, { uT: { value: 0 }, uSun: { value: SUN_DIR.clone() }, uNoise: { value: null },
      uDeep: { value: srgb('#24403c') }, uShallow: { value: srgb('#5f6e50') }, uSky: { value: srgb('#b8b6a8') } }]);
    uniforms.uNoise.value = noiseTex();
    const mat = new T3.ShaderMaterial({
      uniforms, transparent: true, fog: true, depthWrite: false,
      vertexShader: `attribute float depth; varying float vD; varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){ vD = depth; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uT; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform sampler2D uNoise; varying float vD; varying vec3 vW;
        #include <fog_pars_fragment>
        void main(){
          vec2 p = vW.xz;
          // two layers of ripples drifting different ways (a tileable noise's slopes), and slow swells
          vec2 n1 = texture2D(uNoise, p / 150.0 + vec2(uT * 0.020, uT * 0.012)).rg - 0.5;
          vec2 n2 = texture2D(uNoise, p / 61.0 + vec2(-uT * 0.031, uT * 0.024)).rg - 0.5;
          vec2 g = n1 * 0.35 + n2 * 0.25 + vec2(sin(p.x * 0.05 + uT * 1.1), cos(p.y * 0.06 - uT * 0.9)) * 0.08;
          vec3 N = normalize(vec3(g.x, 1.0, g.y));
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
          float dk = clamp(vD / 16.0, 0.0, 1.0);
          vec3 col = mix(uShallow, uDeep, dk);
          col = mix(col, uSky, clamp(fres * 0.5, 0.0, 0.3));
          vec3 Hh = normalize(uSun + V);
          vec2 n3 = texture2D(uNoise, p / 17.0 + vec2(uT * 0.06, uT * 0.045)).rg - 0.5;
          vec3 Ns = normalize(vec3(g.x + n3.x * 0.22, 1.0, g.y + n3.y * 0.22));
          // a faint sheen where the ripples face the sun, and small sparse glints
          col += vec3(1.0, 0.9, 0.72) * (pow(max(dot(N, Hh), 0.0), 200.0) * 0.05
            + pow(max(dot(Ns, Hh), 0.0), 600.0) * 0.5 * smoothstep(0.62, 0.8, texture2D(uNoise, p / 7.0 + vec2(uT * 0.11, -uT * 0.07)).b));
          // foam at the water's edge and over the ford, moving
          float f = texture2D(uNoise, p / 23.0 + vec2(uT * 0.05, -uT * 0.03)).b;
          float foam = smoothstep(2.5, 0.2, vD) * smoothstep(0.35, 0.65, f + 0.25 * sin(uT * 1.7 + p.x * 0.07));
          col = mix(col, vec3(0.86, 0.84, 0.78), foam * 0.75);
          float a = mix(0.62, 0.92, dk) * smoothstep(-0.3, 0.8, vD);
          gl_FragColor = vec4(col, max(a, foam * 0.8));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const mesh = new T3.Mesh(geo, mat);
    mesh.renderOrder = 2; mesh.matrixAutoUpdate = false;
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Bridges (G.bridges: each from a to b, w wide): a concrete deck with parapets on steel girders and piers.
  // ---------------------------------------------------------------------------------------------------------------
  function buildBridges() {
    const grp = new T3.Group();
    const conc = new T3.MeshLambertMaterial({ color: srgb('#9a948a'), map: materials().detail });
    const deckM = new T3.MeshLambertMaterial({ color: srgb('#5d5a54'), map: materials().detail });
    const steel = new T3.MeshLambertMaterial({ color: srgb('#6b4a38') });
    const line = new T3.MeshLambertMaterial({ color: srgb('#d8cfa0') });
    const box = (w, h, d, m, x, y, z, parent) => { const o = new T3.Mesh(new T3.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
    for (const b of G.bridges || []) {
      const dx = b.b.x - b.a.x, dy = b.b.y - b.a.y, L = Math.hypot(dx, dy) + CELL * 1.2, ang = Math.atan2(dy, dx);
      const g = new T3.Group();
      g.position.set((b.a.x + b.b.x) / 2, 0, (b.a.y + b.b.y) / 2);
      g.rotation.y = -ang;
      const W = b.w - 4;
      box(L, 4, W, conc, 0, DECK - 2.6, 0, g);               // the slab
      box(L, 0.3, W - 6, deckM, 0, DECK - 0.5, 0, g);        // the road on it
      for (let i = -L / 2 + 6; i < L / 2 - 6; i += 10) box(5, 0.32, 0.8, line, i, DECK - 0.33, 0, g);   // the middle line
      for (const s of [-1, 1]) {
        box(L, 3.2, 2.4, conc, 0, DECK + 1.2, s * (W / 2 - 1.2), g);             // parapets
        box(L, 3, 1.6, steel, 0, DECK - 6, s * (W / 2 - 6), g);                  // girders
        for (let i = -L / 2 + 10; i <= L / 2 - 10; i += 9) box(1.2, 1.6, 1.2, conc, i, DECK + 3.4, s * (W / 2 - 1.2), g);   // posts
      }
      // piers down to the river's bed, and the abutments at either end
      for (const f of [-0.18, 0.18]) {
        const px = f * L;
        box(6, DEEP + 6, W - 8, conc, px, DECK - 4 - (DEEP + 6) / 2, 0, g);
        box(9, 2, W - 4, conc, px, -DEEP + 1, 0, g);
      }
      for (const s of [-1, 1]) box(8, DEEP, W + 4, conc, s * (L / 2 - 2), DECK - 2.6 - DEEP / 2, 0, g);
      grp.add(g);
    }
    grp.traverse((o) => { o.matrixAutoUpdate = true; });
    return grp;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Scenery: trees on woods cells, crag boulders, ore (instanced)
  // ---------------------------------------------------------------------------------------------------------------
  function treeGeometry() {
    const parts = [];
    const add = (g, hex, y) => { g.translate(0, y, 0); const c = srgb(hex), n = g.attributes.position.count, cols = new Float32Array(n * 3); for (let i = 0; i < n; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; } g.setAttribute('color', new T3.BufferAttribute(cols, 3)); parts.push(g.toNonIndexed()); };
    add(new T3.CylinderGeometry(1.2, 1.8, 10, 6), '#5a3f28', 5);
    add(new T3.ConeGeometry(9, 14, 7), '#3e5a2c', 14);
    add(new T3.ConeGeometry(7, 12, 7), '#4a6a34', 21);
    add(new T3.ConeGeometry(4.6, 10, 7), '#55773c', 27);
    return mergeGeos(parts);
  }
  function mergeGeos(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) { g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T3.BufferAttribute(nor, 3)); geo.setAttribute('color', new T3.BufferAttribute(col, 3));
    return geo;
  }
  function buildScenery() {
    const grp = new T3.Group();
    // trees
    const spots = [];
    for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 2) {
      const cx = cellX(c), cy = cellY(c), n = 1 + (hash(cx, cy, 1) < 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++) spots.push([(cx + 0.2 + hash(cx, cy, 2 + k) * 0.6) * CELL, (cy + 0.2 + hash(cx, cy, 5 + k) * 0.6) * CELL, 0.75 + hash(cx, cy, 8 + k) * 0.55, hash(cx, cy, 11 + k)]);
    }
    const tg = treeGeometry(), tm = new T3.MeshLambertMaterial({ vertexColors: true });
    const trees = new T3.InstancedMesh(tg, tm, Math.max(1, spots.length));
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), s = new T3.Vector3(), p = new T3.Vector3(), col = new T3.Color();
    spots.forEach(([x, y, sc, h], i) => {
      p.set(x, groundY(x, y) - 1, y); q.setFromAxisAngle(new T3.Vector3(0, 1, 0), h * 6.28); s.set(sc, sc * (0.9 + h * 0.3), sc);
      m4.compose(p, q, s); trees.setMatrixAt(i, m4);
      col.setRGB(0.85 + h * 0.3, 0.85 + h * 0.2, 0.8 + (1 - h) * 0.2); trees.setColorAt(i, col);
    });
    trees.count = spots.length; trees.castShadow = true; trees.receiveShadow = true;
    grp.add(trees);
    // boulders on the crags
    const rocks = [];
    for (let c = 0; c < NCELLS; c++) if (G.cliff && G.cliff[c]) {
      const cx = cellX(c), cy = cellY(c);
      if (hash(cx, cy, 21) < 0.55) rocks.push([(cx + 0.5 + (hash(cx, cy, 22) - 0.5) * 0.6) * CELL, (cy + 0.5 + (hash(cx, cy, 23) - 0.5) * 0.6) * CELL, 6 + hash(cx, cy, 24) * 9, hash(cx, cy, 25)]);
    }
    const rg = new T3.DodecahedronGeometry(1, 0);
    const rm = new T3.MeshLambertMaterial({ color: srgb('#8a4c32'), flatShading: true, map: materials().detail });
    const rk = new T3.InstancedMesh(rg, rm, Math.max(1, rocks.length));
    rocks.forEach(([x, y, r, h], i) => {
      p.set(x, groundY(x, y) - r * 0.3, y); q.setFromEuler(new T3.Euler(h * 3, h * 7, h * 5)); s.set(r * (1 + h * 0.6), r * (0.6 + h * 0.5), r);
      m4.compose(p, q, s); rk.setMatrixAt(i, m4);
      col.setRGB(0.8 + h * 0.4, 0.8 + h * 0.3, 0.8 + h * 0.2); rk.setColorAt(i, col);
    });
    rk.count = rocks.length; rk.castShadow = true; rk.receiveShadow = true;
    grp.add(rk);
    // ore: copper-gold nuggets on every ore cell, sized by what is left (oreUpdate)
    const og = new T3.OctahedronGeometry(1, 0);
    og.scale(1, 1.4, 1);
    const om = new T3.MeshLambertMaterial({ color: srgb('#e0a040'), emissive: srgb('#5a2a08'), flatShading: true });
    const ore = new T3.InstancedMesh(og, om, NCELLS * 2 > 20000 ? 20000 : NCELLS * 2);
    ore.castShadow = true;
    grp.add(ore);
    return { grp, ore };
  }
  let oreSig = -1, oreAt = 0;
  function oreUpdate(now) {
    if (now - oreAt < 1000 && oreSig >= 0) return;
    oreAt = now;
    let sig = 0; for (let c = 0; c < NCELLS; c++) if (G.ore[c]) sig = (sig * 31 + c * 7 + (G.ore[c] >> 5)) | 0;
    if (sig === oreSig) return;
    oreSig = sig;
    const ore = world.scen.ore, m4 = new T3.Matrix4(), q = new T3.Quaternion(), s = new T3.Vector3(), p = new T3.Vector3(), col = new T3.Color();
    let i = 0;
    for (let c = 0; c < NCELLS && i < ore.instanceMatrix.count - 2; c++) {
      const v = G.ore[c];
      if (!v) continue;
      const cx = cellX(c), cy = cellY(c), k = Math.min(1, v / 500), gem = G.gem[c];
      const n = v > 140 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const x = (cx + 0.2 + hash(cx, cy, 31 + j) * 0.6) * CELL, y = (cy + 0.2 + hash(cx, cy, 33 + j) * 0.6) * CELL, r = 2.2 + k * 3.2 + hash(cx, cy, 35 + j) * 1.5;
        p.set(x, groundY(x, y) + r * 0.4, y); q.setFromEuler(new T3.Euler(hash(cx, cy, 37) * 0.6, hash(cx, cy, 38 + j) * 6, 0)); s.set(r, r, r);
        m4.compose(p, q, s); ore.setMatrixAt(i, m4);
        if (gem) col.setRGB(0.6, 0.9, 1.3); else col.setRGB(1, 0.9 + hash(cx, cy, 39) * 0.2, 0.85);
        ore.setColorAt(i, col);
        i++;
      }
    }
    ore.count = i;
    ore.instanceMatrix.needsUpdate = true;
    if (ore.instanceColor) ore.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Models: the game's voxel models as meshes (r3d/vox.js), one geometry per model key, shared
  // ---------------------------------------------------------------------------------------------------------------
  const geoCache = new Map();
  function voxGeo(key, src, opts) {
    let g = geoCache.get(key);
    if (g) return g;
    const m = VOX3.mesh(src, opts || { quant: 6 });
    g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new T3.BufferAttribute(m.nor, 3));
    g.setAttribute('color', new T3.BufferAttribute(m.col, 3));
    g.setIndex(new T3.BufferAttribute(m.idx, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    g.__shared = true;   // cached for every battle: never disposed with a battle's scene
    geoCache.set(key, g);
    return g;
  }
  const vmesh = (geo, mat) => { const o = new T3.Mesh(geo, mat || materials().vox); o.castShadow = true; o.receiveShadow = true; return o; };
  const palOf = (e) => { drawVar = (G.teams[e.team] && G.teams[e.team].variant) | 0; return palFor(e.faction || (G.teams[e.team] && G.teams[e.team].faction) || 'allies'); };

  // A unit's look: { root (on the ground), body (tilted with the ground), turret, barrel, tip (the muzzle, in the barrel's
  // space), h (height for bars), len }
  function makeUnit(e) {
    const d = e.def, pal = palOf(e), key = d.type + pal.key;
    const root = new T3.Group(), body = new T3.Group();
    root.add(body);
    const o = { e, root, body, turret: null, barrel: null, tip: new T3.Vector3(10, 0, 0), h: 14, len: (d.size && d.size.len) || 16, kind: 'unit' };
    let hullSrc = null, hullKey = null;
    if (d.draw === 'tank') {
      hullKey = 'T' + key; hullSrc = model(hullKey, () => tankHull(pal, d.size));
      const tk = 't' + key, ts = model(tk, () => tankTurret(pal, d.size)), r = (d.size.tur || 5) + 0.5;
      const [tb, br] = VOX3.split(ts, (x, y, z) => x >= r && Math.abs(y + 0.5) < 3.5);
      o.turret = new T3.Group(); o.turret.position.y = turretZ(d);
      o.turret.add(vmesh(voxGeo(tk + ':b', tb)));
      o.barrel = new T3.Group(); o.barrel.add(vmesh(voxGeo(tk + ':g', br))); o.turret.add(o.barrel);
      o.tip.set(r + (d.size.barrel || 8) + 1, 2.5, 0);
      body.add(o.turret);
    } else if (d.draw === 'jeep' || d.draw === 'apc') {
      hullKey = (d.draw === 'jeep' ? 'J' : 'Q') + key;
      hullSrc = model(hullKey, () => (d.draw === 'jeep' ? jeepModel(pal) : d.type === 'btr' ? btrHull(pal) : apcHull(pal)));
      const tk = (d.draw === 'jeep' ? 'm' + pal.key : 'q' + d.type + pal.key + '0');
      const ts = model(tk, () => (d.draw === 'jeep' ? mgModel(pal) : d.type === 'btr' ? btrTurret(pal, 0) : apcTurret(pal, 0)));
      o.turret = new T3.Group(); o.turret.position.y = turretZ(d);
      o.barrel = new T3.Group(); o.barrel.add(vmesh(voxGeo(tk, ts))); o.turret.add(o.barrel);
      o.tip.set(9, 2, 0);
      body.add(o.turret);
    } else if (d.draw === 'harv') { hullKey = 'V' + key + 'false'; hullSrc = model(hullKey, () => harvModel(pal, false)); }
    else if (d.draw === 'mcv') { hullKey = 'M' + key; hullSrc = model(hullKey, () => mcvModel(pal)); }
    else if (d.draw === 'fob') { hullKey = 'F' + key; hullSrc = model(hullKey, () => fobModel(pal)); }
    else if (d.draw === 'arty') { hullKey = 'R' + key; hullSrc = model(hullKey, () => artyModel(pal)); o.tip.set(18, 9, 0); }
    else if (d.draw === 'v2') { hullKey = 'W' + key + 'true0'; hullSrc = model(hullKey, () => v2Model(pal, true, 0)); }
    else if (d.draw === 'ship') { hullKey = 'N' + key; hullSrc = model(hullKey, () => shipModel(pal, d.type)); }
    else if (d.cls === 'air') { const ab = airBuild(e, pal); hullKey = ab[0]; hullSrc = model(ab[0], ab[1]); o.air = true; }
    if (d.cls === 'inf') {
      o.inf = true; o.frames = new Map(); o.h = 14; o.len = 6;
      o.infMesh = vmesh(infGeo(e, pal, 0)); o.infMesh.scale.setScalar(INF_SCALE); body.add(o.infMesh); o.frame = 0;
      o.tip.set(10, 9, 0);
    } else if (hullSrc) {
      const hm = vmesh(voxGeo(hullKey, hullSrc));
      body.add(hm);
      o.h = Math.max(10, (hullSrc.d || 10) + 2);
    } else body.add(vmesh(new T3.BoxGeometry(14, 8, 10)));
    o.pal = pal;
    return o;
  }
  function infGeo(e, pal, frame) {
    const k = `I${e.type}${pal.key}${frame}`;
    return voxGeo(k, model(k, () => infModel(pal, e.faction, e.type, frame)));
  }
  const shared = {};   // geometries and materials many objects use (never disposed)
  function makeBuilding(e) {
    const pal = palOf(e), root = new T3.Group(), body = new T3.Group();
    root.add(body);
    const key = 'S' + e.type + pal.key;
    const src = model(key, () => STRUCTURES[e.type](pal, e.faction));
    // drawn at full detail, but cast into the shadow map by a coarser copy (layer 1: the sun's shadow camera only)
    const full = vmesh(voxGeo(key + ':' + Q.strStep, src, { quant: 6, step: Q.strStep }));
    full.castShadow = false; body.add(full);
    const prox = new T3.Mesh(voxGeo(key + ':' + Q.strStep * 2, src, { quant: 6, step: Q.strStep * 2 }), materials().vox);
    prox.castShadow = true; prox.layers.set(1); body.add(prox);
    const o = { e, root, body, kind: 'bld', h: (src.d || 30), head: null };
    const head = typeof HEADS !== 'undefined' && HEADS[e.type];
    if (head) {
      const hk = 'H' + e.type + pal.key, hs = model(hk, () => head[0](pal));
      o.head = new T3.Group(); o.head.position.set(head[1], head[3], head[2]);
      o.head.add(vmesh(voxGeo(hk, hs)));
      body.add(o.head);
      o.tip = new T3.Vector3(14, 3, 0);
    }
    // a footing down to the ground on sloping ground
    const w = e.w * CELL, h = e.h * CELL;
    const foot = new T3.Mesh(shared.box || (shared.box = Object.assign(new T3.BoxGeometry(1, 1, 1), { __shared: true })), shared.footMat || (shared.footMat = new T3.MeshLambertMaterial({ color: srgb('#7c766c'), map: materials().detail })));
    foot.scale.set(w - 2, 30, h - 2); foot.position.set(w / 2, -15 + 0.4, h / 2); foot.receiveShadow = true;
    body.add(foot);
    return o;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Particles: billboards (soft glow added, or smoke and dust blended) and streaks (tracers, shell trails, bolts).
  // ---------------------------------------------------------------------------------------------------------------
  function billboards(max, tex, additive) {
    const geo = new T3.InstancedBufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const P = new Float32Array(max * 4), Cc = new Float32Array(max * 4);   // xyz size, rgba
    const aP = new T3.InstancedBufferAttribute(P, 4).setUsage(T3.DynamicDrawUsage), aC = new T3.InstancedBufferAttribute(Cc, 4).setUsage(T3.DynamicDrawUsage);
    geo.setAttribute('iP', aP); geo.setAttribute('iC', aC);
    const mat = new T3.ShaderMaterial({
      uniforms: Object.assign({ map: { value: tex } }, T3.UniformsLib.fog), transparent: true, depthWrite: false, fog: true,
      blending: additive ? T3.AdditiveBlending : T3.NormalBlending,
      vertexShader: `attribute vec4 iP; attribute vec4 iC; varying vec4 vC; varying vec2 vUv;
        #include <fog_pars_vertex>
        void main(){ vC = iC; vUv = position.xy + 0.5;
          float r = iC.a < 0.0 ? 0.0 : fract(iP.x * 0.013 + iP.z * 0.007) * 6.283;
          vec2 q = vec2(cos(r) * position.x - sin(r) * position.y, sin(r) * position.x + cos(r) * position.y);
          vec4 mvPosition = modelViewMatrix * vec4(iP.xyz, 1.0); mvPosition.xy += q * iP.w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC; varying vec2 vUv;
        #include <fog_pars_fragment>
        void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(vC.rgb * t.rgb, abs(vC.a) * t.a);
          #include <colorspace_fragment>
          #include <fog_fragment>
          ${additive ? 'gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a = 1.0;' : ''}
        }`,
    });
    const mesh = new T3.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = additive ? 8 : 7;
    let n = 0;
    return {
      mesh, get n() { return n; },
      clear() { n = 0; },
      add(x, y, z, size, r, g, b, a) { if (n >= max) return; const i = n * 4; P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = size; Cc[i] = r; Cc[i + 1] = g; Cc[i + 2] = b; Cc[i + 3] = a; n++; },
      done() { geo.instanceCount = n; aP.needsUpdate = true; aC.needsUpdate = true; aP.addUpdateRange && (aP.clearUpdateRanges(), aP.addUpdateRange(0, n * 4)); aC.addUpdateRange && (aC.clearUpdateRanges(), aC.addUpdateRange(0, n * 4)); },
    };
  }
  function streaks(max) {
    const geo = new T3.InstancedBufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(max * 4), B = new Float32Array(max * 4), Cc = new Float32Array(max * 4);
    const aA = new T3.InstancedBufferAttribute(A, 4).setUsage(T3.DynamicDrawUsage), aB = new T3.InstancedBufferAttribute(B, 4).setUsage(T3.DynamicDrawUsage), aC = new T3.InstancedBufferAttribute(Cc, 4).setUsage(T3.DynamicDrawUsage);
    geo.setAttribute('iA', aA); geo.setAttribute('iB', aB); geo.setAttribute('iC', aC);
    const mat = new T3.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      vertexShader: `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec4 vC; varying vec2 vUv;
        void main(){ vC = iC; vUv = position.xy;
          vec4 a = modelViewMatrix * vec4(iA.xyz, 1.0), b = modelViewMatrix * vec4(iB.xyz, 1.0);
          vec4 pa = projectionMatrix * a, pb = projectionMatrix * b;
          vec2 sa = pa.xy / pa.w, sb = pb.xy / pb.w, dir = normalize(sb - sa + 1e-5);
          vec4 p = mix(a, b, position.x);
          float w = mix(iA.w, iB.w, position.x);
          vec3 side = normalize(cross(normalize(b.xyz - a.xyz + 1e-4), vec3(0.0, 0.0, 1.0)));
          p.xyz += side * position.y * w;
          gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vUv;
        void main(){ float across = 1.0 - abs(vUv.y * 2.0); float a = vC.a * across * across * (0.25 + 0.75 * vUv.x);
          gl_FragColor = vec4(vC.rgb * a, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T3.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 9;
    let n = 0;
    return {
      mesh, get n() { return n; },
      clear() { n = 0; },
      add(ax, ay, az, bx, by, bz, wa, wb, r, g, b, a) { if (n >= max) return; const i = n * 4; A[i] = ax; A[i + 1] = ay; A[i + 2] = az; A[i + 3] = wa; B[i] = bx; B[i + 1] = by; B[i + 2] = bz; B[i + 3] = wb; Cc[i] = r; Cc[i + 1] = g; Cc[i + 2] = b; Cc[i + 3] = a; n++; },
      done() { geo.instanceCount = n; aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = true; },
    };
  }
  // The 3D view's own particles (not in G: not saved, not sent online): each { x, y, z, vx, vy, vz, t, life, s0, s1,
  // c0, c1 (rgb), a0, a1, add (glow), drag, grav, rise }
  const parts = [];
  const spawn = (o) => { if (parts.length < Q.parts) parts.push(Object.assign({ t: 0, vx: 0, vy: 0, vz: 0, drag: 0, grav: 0, a1: 0 }, o)); };
  const FIRE = [[1.6, 1.25, 0.7], [1.3, 0.55, 0.15], [0.45, 0.12, 0.04]];
  function stepParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      if (p.t < 0) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grav && p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
    }
  }
  function drawParts(bbAdd, bbAlpha) {
    for (const p of parts) {
      if (p.t < 0) continue;
      const k = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k), a = p.a0 + (p.a1 - p.a0) * k;
      let c = p.c0;
      if (p.c1) c = mixc(p.c0, p.c1, Math.min(1, k * (p.cK || 1)));
      (p.add ? bbAdd : bbAlpha).add(p.x, p.y, p.z, s, c[0], c[1], c[2], p.fixed ? -a : a);
    }
  }
  // Effects --------------------------------------------------------------------------------------------------------
  const rnd = Math.random;
  function explosion(x, y, z, size, opts = {}) {
    const k = size / 10;
    spawn({ x, y: y + 2, z, s0: 10 * k, s1: 34 * k, life: 0.16, c0: [2, 1.7, 1.2], a0: 1, add: true });   // the flash
    for (let i = 0; i < 6 + k * 6; i++) {   // the fireball
      const a = rnd() * 6.28, sp = (12 + rnd() * 26) * k;
      spawn({ x: x + Math.cos(a) * 2 * k, y: y + 2 + rnd() * 4 * k, z: z + Math.sin(a) * 2 * k, vx: Math.cos(a) * sp, vy: (8 + rnd() * 22) * k, vz: Math.sin(a) * sp, drag: 3.5,
        s0: (5 + rnd() * 4) * k, s1: (12 + rnd() * 8) * k, life: 0.45 + rnd() * 0.35, c0: FIRE[0], c1: FIRE[2], cK: 1.3, a0: 1, add: true, t: -rnd() * 0.06 });
    }
    for (let i = 0; i < 4 + k * 5; i++) {   // smoke rolling up after it
      const a = rnd() * 6.28, sp = (6 + rnd() * 12) * k;
      spawn({ x: x + Math.cos(a) * 3 * k, y: y + 4 * k, z: z + Math.sin(a) * 3 * k, vx: Math.cos(a) * sp, vy: (10 + rnd() * 14) * k, vz: Math.sin(a) * sp, drag: 1.4,
        s0: 8 * k, s1: (22 + rnd() * 14) * k, life: 1.8 + rnd() * 1.6, c0: [0.16, 0.14, 0.12], c1: [0.42, 0.38, 0.34], a0: 0.75, t: 0.12 + rnd() * 0.15 });
    }
    if (opts.debris !== false) for (let i = 0; i < 5 + k * 4; i++) {   // bits thrown out
      const a = rnd() * 6.28, sp = (25 + rnd() * 45) * k;
      spawn({ x, y: y + 3, z, vx: Math.cos(a) * sp, vy: (30 + rnd() * 50) * Math.sqrt(k), vz: Math.sin(a) * sp, grav: 160, floor: y - 2, drag: 0.4,
        s0: 1.6 * Math.sqrt(k), s1: 1.4, life: 0.9 + rnd() * 0.5, c0: [1.4, 0.7, 0.25], c1: [0.1, 0.08, 0.06], cK: 3, a0: 1, a1: 1, add: false, fixed: true });
    }
    if (opts.dust !== false) for (let i = 0; i < 4 + k * 3; i++) {   // ground dust
      const a = rnd() * 6.28, sp = (20 + rnd() * 20) * k;
      spawn({ x, y: y + 1, z, vx: Math.cos(a) * sp, vy: 2 + rnd() * 6, vz: Math.sin(a) * sp, drag: 2.2, s0: 6 * k, s1: 20 * k, life: 1.2 + rnd() * 0.8, c0: [0.62, 0.46, 0.33], a0: 0.55 });
    }
    flashLight(x, y + 8 * k, z, 1.6 * Math.min(3, k), 60 * Math.min(3, k));
    if (opts.scorch !== false && size >= 8) scorchMark(x, z, 10 * k + 6);
  }
  function muzzleFlash(p, dir, big) {
    const k = big ? 1.4 : 0.8;
    spawn({ x: p.x, y: p.y, z: p.z, s0: 9 * k, s1: 14 * k, life: 0.07, c0: [2, 1.6, 0.9], a0: 1, add: true });
    spawn({ x: p.x + dir.x * 5 * k, y: p.y + dir.y * 5 * k, z: p.z + dir.z * 5 * k, s0: 6 * k, s1: 10 * k, life: 0.06, c0: [2, 1.3, 0.5], a0: 0.9, add: true });
    for (let i = 0; i < (big ? 4 : 2); i++) spawn({ x: p.x, y: p.y, z: p.z, vx: dir.x * (20 + rnd() * 30) + (rnd() - 0.5) * 8, vy: 4 + rnd() * 6, vz: dir.z * (20 + rnd() * 30) + (rnd() - 0.5) * 8,
      drag: 2.5, s0: 4 * k, s1: 14 * k, life: 0.9 + rnd() * 0.8, c0: [0.75, 0.72, 0.68], a0: 0.45, t: -0.02 });
    if (big) flashLight(p.x, p.y + 3, p.z, 1.1, 45);
  }
  function dust(x, y, z, k, wet) {
    if (wet) spawn({ x, y: WL + 0.5, z, vx: (rnd() - 0.5) * 10, vy: 6 + rnd() * 6, vz: (rnd() - 0.5) * 10, drag: 2.5, s0: 3, s1: 9, life: 0.6, c0: [0.85, 0.88, 0.85], a0: 0.6 * k });
    else spawn({ x, y: y + 1.5, z, vx: (rnd() - 0.5) * 8, vy: 3 + rnd() * 5, vz: (rnd() - 0.5) * 8, drag: 1.6, s0: 4, s1: 14 + rnd() * 6, life: 1.1 + rnd() * 0.7, c0: [0.66, 0.5, 0.36], a0: 0.32 * k });
  }
  // a few short-lived lights for blasts and big guns
  const LIGHTS = [];
  function flashLight(x, y, z, power, range) {
    let l = LIGHTS.find((o) => o.t >= o.life) || LIGHTS.reduce((a, b) => (a && a.t / a.life > b.t / b.life ? a : b), null);
    if (!l) return;
    l.t = 0; l.life = 0.22; l.p = power; l.light.position.set(x, y, z); l.light.distance = range;
  }
  // scorch marks on the ground (a few dozen, the oldest goes)
  const SCORCH = [];
  function scorchMark(x, z, r) {
    if (!world) return;
    let m = SCORCH.length >= 40 ? SCORCH.shift() : null;
    if (!m) { m = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshLambertMaterial({ map: materials().scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; world.root.add(m); }
    m.position.set(x, groundY(x, z) + 0.5, z); m.scale.set(r * 2, r * 2, 1); m.rotation.z = rnd() * 6.28;
    SCORCH.push(m);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // A battle's scene
  // ---------------------------------------------------------------------------------------------------------------
  function buildWorld() {
    if (world) { scene.remove(world.root); world.root.traverse((o) => { if (o.geometry && !o.geometry.__shared) o.geometry.dispose(); }); }
    SCORCH.length = 0; parts.length = 0; dugQ.length = 0;
    buildHeights();
    const root = new T3.Group();
    const ground = buildGround();
    root.add(ground.mesh); root.add(ground.shroud);
    root.add(buildWater());
    root.add(buildBridges());
    const scen = buildScenery();
    root.add(scen.grp);
    const bbAdd = billboards(Q.parts, materials().glow, true), bbAlpha = billboards(Q.parts, materials().puff, false), str = streaks(600);
    root.add(bbAdd.mesh); root.add(bbAlpha.mesh); root.add(str.mesh);
    // blob shadows under units (contact shadows, with the sun's shadow map)
    const blobs = new T3.InstancedMesh(new T3.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: materials().blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 600);
    blobs.renderOrder = 1; blobs.frustumCulled = false;
    root.add(blobs);
    // selection rings and markers
    const ringGeo = new T3.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    const rings = new T3.InstancedMesh(ringGeo, new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), 400);
    rings.renderOrder = 6; rings.frustumCulled = false; rings.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(400 * 3), 3);
    root.add(rings);
    for (let i = 0; i < 4; i++) { const light = new T3.PointLight(srgb('#ffb060'), 0, 60, 1.6); root.add(light); LIGHTS[i] = { light, t: 1, life: 1, p: 0 }; }
    const ghost = new T3.Group(); root.add(ghost);
    scene.add(root);
    world = { G, root, ground, scen, bbAdd, bbAlpha, str, blobs, rings, ghost, objs: new Map(), wrecks: [], seenFx: new WeakSet(), shots: new WeakMap(), ghostKey: '' };
    oreSig = -1; shroudSig = -1;
    shroudUpdate(true);
    oreUpdate(performance.now());
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The camera: from ui.js's view (cam.x, cam.y on the view plane, cam.z zoom; W x H CSS px)
  // ---------------------------------------------------------------------------------------------------------------
  let camGY = null;
  const camState = { x: 0, y: 0, z: 1, W: 1, H: 1 };
  function placeCamera(cam, W, H, smooth) {
    camState.x = cam.x; camState.y = cam.y; camState.z = cam.z; camState.W = W; camState.H = H;
    const [tx, ty] = fromView(cam.x + W / cam.z / 2, cam.y + H / cam.z / 2);
    // the ground's height under the middle of the screen, eased (the camera rides over hills, not up every bump)
    let gy = 0;
    if (H && world) { let s = 0, n = 0; for (const [ox, oy] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) { s += Math.max(WL, unitY(Math.max(0, Math.min(WORLD - 1, tx + ox)), Math.max(0, Math.min(WORLD - 1, ty + oy)))); n++; } gy = s / n; }
    // smooth: true eases toward it (once per drawn frame), 'hold' keeps the height the last frame was drawn at (picking),
    // false snaps to it
    camGY = camGY === null || !smooth ? gy : smooth === 'hold' ? camGY : camGY + (gy - camGY) * 0.08;
    const D = H / (2 * Math.tan(FOV * Math.PI / 360) * cam.z);
    const cp = Math.cos(R3D_PITCH), sp = Math.sin(R3D_PITCH);
    camera.aspect = W / H;
    camera.position.set(tx + VIEW.s * cp * D, camGY + sp * D, ty + VIEW.c * cp * D);
    camera.lookAt(tx, camGY, ty);
    camera.near = Math.max(4, D * 0.2); camera.far = D * 5 + 1500;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    scene.fog.near = D * 1.15; scene.fog.far = D * 3.6;
    // the sun's shadow box round what the camera shows
    const R = Math.min(1400, D * 1.25 * Math.max(1, W / H) + 120);
    sun.position.set(tx + SUN_DIR.x * 900, camGY + SUN_DIR.y * 900, ty + SUN_DIR.z * 900);
    sun.target.position.set(tx, camGY, ty); sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera;
    // snap to shadow texels, so edges do not crawl as the camera pans
    sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 100; sc.far = 2200; sc.updateProjectionMatrix();
    return { tx, ty, D };
  }
  const _v = new T3.Vector3();
  function toScreen(x, h, y) { _v.set(x, h, y).project(camera); return [(_v.x + 1) / 2 * camState.W, (1 - _v.y) / 2 * camState.H, _v.z]; }
  // screen (CSS px) -> the view plane, as ui.js's units: the 3D camera's screen at zoom cam.z
  const viewOf = (sx, sy) => [camState.x + sx / camState.z, camState.y + sy / camState.z];
  const _ray = new T3.Raycaster();
  function s2w(sx, sy, cam, W, H) {
    if (!world) return null;
    placeCamera(cam, W, H, 'hold');   // the camera as drawn (a tap must not advance its easing)
    _ray.setFromCamera(new T3.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), camera);
    const o = _ray.ray.origin, d = _ray.ray.direction;
    // march down the ray until it is under the ground (pickY), then halve the step to the crossing
    let t = 0, prev = 0, hit = false;
    const above = (tt) => { const x = o.x + d.x * tt, y = o.z + d.z * tt; return o.y + d.y * tt - pickY(x, y); };
    for (let i = 0; i < 400; i++) { t += 6 + t * 0.004; if (above(t) <= 0) { hit = true; break; } prev = t; }
    if (!hit) { const k = -o.y / d.y; return { x: o.x + d.x * k, y: o.z + d.z * k }; }
    let lo = prev, hi = t;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (above(m) > 0) lo = m; else hi = m; }
    return { x: o.x + d.x * hi, y: o.z + d.z * hi };
  }
  // A unit's spot on the view plane, raised by h (ui.js unitSpot), and a structure's box there (ui.js bldBox).
  function unitSpot(e, h) {
    const y = (e.cls === 'air' ? unitY(e.x, e.y) + (e.alt || 0) : unitY(e.x, e.y)) + (h || 0) + (e.cls === 'inf' ? 4 : 5);
    const [sx, sy] = toScreen(e.x, y, e.y);
    return viewOf(sx, sy);
  }
  function groundSpot(x, y) { const [sx, sy] = toScreen(x, pickY(x, y), y); return viewOf(sx, sy); }
  function bldBox(e) {
    const o = world && world.objs.get(e.id), top = o ? o.h * 0.8 : 30, base = o ? o.root.position.y : unitY(e.x, e.y);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of [[e.cx, e.cy], [e.cx + e.w, e.cy], [e.cx, e.cy + e.h], [e.cx + e.w, e.cy + e.h]]) for (const h of [base, base + top]) {
      const [sx, sy] = toScreen(x * CELL, h, y * CELL), [vx, vy] = viewOf(sx, sy);
      x0 = Math.min(x0, vx); y0 = Math.min(y0, vy); x1 = Math.max(x1, vx); y1 = Math.max(y1, vy);
    }
    return [x0, y0, x1, y1];
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Each frame: the scene follows G
  // ---------------------------------------------------------------------------------------------------------------
  const up = new T3.Vector3(0, 1, 0), _n = new T3.Vector3(), _q = new T3.Quaternion(), _q2 = new T3.Quaternion(), _p = new T3.Vector3(), _d = new T3.Vector3();
  const SEL_COL = new T3.Color();
  let lastT = 0;
  function visible(e) {
    if (e.inHouse) return false;
    if (alliedSides(e.team, G.me)) return true;
    if (camoHidden(e, G.me)) return false;
    if (e.kind === 'bld') return !!(G.seen[idx(e.cx, e.cy)] || G.seen[idx(e.cx + e.w - 1, e.cy + e.h - 1)]);
    return !!G.seen[cellOfPos(e.x, e.y)];
  }
  function syncEntities(dt, now) {
    const objs = world.objs, live = new Set();
    let nBlob = 0, nRing = 0;
    const blobs = world.blobs, rings = world.rings, m4 = new T3.Matrix4();
    const sel = new Set(G.selection || []);
    const ring = (x, y, z, r, c, a) => { if (nRing >= 400) return; m4.makeScale(r, 1, r).setPosition(x, y, z); rings.setMatrixAt(nRing, m4); SEL_COL.setRGB(c[0] * a, c[1] * a, c[2] * a); rings.setColorAt(nRing, SEL_COL); nRing++; };
    for (const e of G.entities) {
      if (!e.alive || (e.def && e.def.scripted && e.cls !== 'air') || !visible(e)) continue;
      if (e.kind !== 'unit' && e.kind !== 'bld') continue;
      let o = objs.get(e.id);
      if (!o) {
        try { o = e.kind === 'bld' ? makeBuilding(e) : makeUnit(e); } catch (err) { console.warn('r3d model', e.type, err); continue; }
        o.shots = e.shots || 0; o.recoil = 0; o.tilt = new T3.Quaternion(); o.px = e.x; o.py = e.y; o.dustT = 0;
        objs.set(e.id, o); world.root.add(o.root);
      }
      live.add(e.id);
      o.e = e; o.seenT = now;
      if (e.kind === 'bld') syncBuilding(o, e, dt);
      else syncUnit(o, e, dt);
      // contact shadow
      if (e.kind === 'unit' && e.cls !== 'air' && nBlob < 600) {
        const r = (e.def.r || 6) * (e.cls === 'inf' ? 1.3 : 2.1);
        m4.makeScale(r * 1.2, 1, r).premultiply(new T3.Matrix4().makeRotationY(-(e.face || 0))).setPosition(e.x, o.root.position.y + 0.35, e.y);
        blobs.setMatrixAt(nBlob++, m4);
      }
      if (sel.has(e)) {
        const c = e.team === G.me ? [0.35, 1, 0.4] : hostile(e.team, G.me) ? [1, 0.3, 0.25] : [1, 0.9, 0.3];
        if (e.kind === 'unit') ring(e.x, o.root.position.y + 0.6, e.y, (e.def.r || 6) + 4, c, 1);
        else ring(e.x, o.root.position.y + 0.8, e.y, Math.max(e.w, e.h) * CELL * 0.62, c, 1);
      }
    }
    // order markers (ui.js confirmMark: ordMove, ordAtk; touch: ring)
    for (const fx of G.effects) {
      if (fx.type !== 'ordMove' && fx.type !== 'ordAtk' && fx.type !== 'ring') continue;
      const k = fx.t / fx.life, atk = fx.type === 'ordAtk' || (fx.type === 'ring' && fx.color === '#ff4a3a');
      ring(fx.x, pickY(fx.x, fx.y) + 0.8, fx.y, (atk ? fx.r || 12 : 10) * (1.2 - k * 0.6), atk ? [1, 0.3, 0.2] : [0.3, 1, 0.35], 1 - k);
    }
    // gone: died (wreck and blast) or out of sight
    for (const [id, o] of objs) {
      if (live.has(id)) continue;
      objs.delete(id);
      world.root.remove(o.root);
      const e = o.e;
      if (!e.alive && e.hp <= 0) death(o, e);
    }
    blobs.count = nBlob; blobs.instanceMatrix.needsUpdate = true;
    rings.count = nRing; rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    stats.units = objs.size;
  }
  function syncUnit(o, e, dt) {
    const air = e.cls === 'air' && isAirborne(e);
    const gy = unitY(e.x, e.y);
    o.root.position.set(e.x, air ? Math.max(gy, WL) + (e.alt || 0) * 1.4 : gy, e.y);
    // yaw, then lean with the ground under the vehicle (eased)
    const yaw = -(e.face || 0);
    if (!air && e.cls !== 'inf') {
      const L = o.len * 0.45, c = Math.cos(e.face || 0), s = Math.sin(e.face || 0);
      const f = unitY(e.x + c * L, e.y + s * L), b = unitY(e.x - c * L, e.y - s * L), l = unitY(e.x + s * L * 0.8, e.y - c * L * 0.8), r = unitY(e.x - s * L * 0.8, e.y + c * L * 0.8);
      const pitch = Math.atan2(f - b, 2 * L), roll = Math.atan2(l - r, 1.6 * L);
      _q.setFromEuler(new T3.Euler(roll * 0.9, yaw, pitch, 'YXZ'));
      o.tilt.slerp(_q, Math.min(1, dt * 10));
      o.root.quaternion.copy(o.tilt);
      o.root.position.y = (f + b + l + r) / 4 * 0.5 + gy * 0.5;
    } else if (air) {
      _q.setFromEuler(new T3.Euler(0, yaw, -(e.pitch || 0)));
      o.root.quaternion.copy(_q);
    } else o.root.rotation.set(0, yaw, 0);
    // turret and recoil
    if (o.turret) o.turret.rotation.y = -((e.tface !== undefined ? e.tface : e.face) - (e.face || 0));
    if ((e.shots || 0) !== o.shots) {
      o.shots = e.shots || 0; o.recoil = 1;
      fireFx(o, e);
    }
    if (o.recoil > 0) {
      o.recoil = Math.max(0, o.recoil - dt / 0.28);
      const k = o.recoil * o.recoil;
      if (o.barrel) o.barrel.position.x = -k * (e.def.size && e.def.size.heavy ? 3.2 : 2.4);
      if (o.turret) o.turret.position.x = -k * 0.7;
    }
    // soldiers: the walk and the aim (the game's own poses)
    if (o.inf) {
      const fr = e.fireT > 0 ? 7 : e.moving ? WALK[Math.floor((e.anim || 0) / 2.5) % 4] : e.stance === 'prone' ? 5 : 0;
      if (fr !== o.frame) { o.frame = fr; try { o.infMesh.geometry = infGeo(e, o.pal, fr); } catch (_) {} }
    }
    // dust behind moving vehicles, splashes in the ford
    const mv = Math.hypot(e.x - o.px, e.y - o.py);
    o.px = e.x; o.py = e.y;
    if (!air && e.cls !== 'inf' && mv > 0.05 && mv < 20 && dt > 0) {
      o.dustT -= mv;
      if (o.dustT <= 0) {
        o.dustT = 5;
        const c = cellOfPos(e.x, e.y), wet = G.ford && G.ford[c], deck = isBridgeCell(c);
        if (!deck) {
          const bx = e.x - Math.cos(e.face) * o.len * 0.5, by = e.y - Math.sin(e.face) * o.len * 0.5;
          dust(bx, o.root.position.y, by, Math.min(1.6, mv / dt / 50), wet);
        }
      }
    } else if (e.cls === 'inf' && mv > 0.05 && G.ford && G.ford[cellOfPos(e.x, e.y)] && rnd() < 0.15) dust(e.x, 0, e.y, 0.6, true);
    o.root.updateMatrixWorld();
  }
  function fireFx(o, e) {
    const w = e.def.weapon;
    if (!w || w.proj === 'tesla') return;
    const src = o.barrel || o.body;
    _p.copy(o.tip); src.localToWorld(_p);
    _d.set(1, 0, 0).applyQuaternion((o.turret || o.body).getWorldQuaternion(_q2)).normalize();
    const big = w.proj === 'shell' || w.proj === 'artyshell';
    muzzleFlash(_p, _d, big);
    if (big && e.cls !== 'inf') { for (let i = 0; i < 3; i++) dust(e.x + (rnd() - 0.5) * 16, o.root.position.y, e.y + (rnd() - 0.5) * 16, 1.2, false); }
  }
  function syncBuilding(o, e, dt) {
    const base = Math.max(...[[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85], [0.5, 0.5]].map(([u, v]) => unitY((e.cx + e.w * u) * CELL, (e.cy + e.h * v) * CELL)));
    o.root.position.set(e.cx * CELL, base, e.cy * CELL);
    const b = Math.max(0.02, Math.min(1, e.buildT === undefined ? 1 : e.buildT));
    o.body.scale.set(1, b, 1);
    if (e.sellT > 0) o.body.scale.y = Math.max(0.02, 1 - e.sellT);
    if (o.head) o.head.rotation.y = -(e.tface || 0);
    if ((e.shots || 0) !== o.shots) {
      o.shots = e.shots || 0;
      if (o.head && e.def.weapon && e.def.weapon.proj !== 'tesla') { _p.copy(o.tip); o.head.updateMatrixWorld(); o.head.localToWorld(_p); _d.set(Math.cos(e.tface || 0), 0, Math.sin(e.tface || 0)); muzzleFlash(_p, _d, true); }
    }
    // smoke and fire from a damaged structure
    const f = e.hp / e.maxHp;
    if (f < 0.6 && rnd() < dt * (f < 0.3 ? 9 : 4)) {
      const x = (e.cx + 0.2 + rnd() * 0.6 * e.w) * CELL, y = (e.cy + 0.2 + rnd() * 0.6 * e.h) * CELL, h = base + o.h * (0.4 + rnd() * 0.4);
      spawn({ x, y: h, z: y, vx: 4, vy: 14 + rnd() * 8, vz: 2, drag: 0.6, s0: 6, s1: 26 + rnd() * 10, life: 3 + rnd() * 2, c0: [0.12, 0.11, 0.1], c1: [0.3, 0.28, 0.26], a0: f < 0.3 ? 0.6 : 0.4 });
      if (f < 0.3) spawn({ x, y: h - 2, z: y, vy: 10, s0: 7, s1: 3, life: 0.5, c0: FIRE[0], c1: FIRE[1], a0: 0.9, add: true });
    }
    o.root.updateMatrixWorld();
  }
  // A unit or structure destroyed: its blast, and for a vehicle a burnt wreck left smoking a while.
  function death(o, e) {
    const x = e.x, z = e.y, y = o.root.position.y;
    if (e.kind === 'bld') {
      const s = Math.max(e.w, e.h);
      for (let i = 0; i < 4 + s * 2; i++) setTimeout(() => world && explosion((e.cx + rnd() * e.w) * CELL, y + rnd() * o.h * 0.6, (e.cy + rnd() * e.h) * CELL, 12 + rnd() * 8), i * 110);
      const rub = new T3.Group();
      for (let i = 0; i < 10 + s * 5; i++) {
        const r = 4 + rnd() * 8, m = new T3.Mesh(shared.rock || (shared.rock = Object.assign(new T3.DodecahedronGeometry(1, 0), { __shared: true })), materials().burnt);
        m.scale.setScalar(r);
        m.position.set((e.cx + 0.1 + rnd() * 0.8 * e.w) * CELL, y + r * 0.2, (e.cy + 0.1 + rnd() * 0.8 * e.h) * CELL); m.scale.y = r * 0.5; m.rotation.set(rnd() * 3, rnd() * 3, 0);
        m.castShadow = m.receiveShadow = true; rub.add(m);
      }
      world.root.add(rub);
      world.wrecks.push({ o: rub, t: 0, life: 90, smoke: 25, x: e.x, z: e.y, y: y + 4, r: s * CELL * 0.4 });
      scorchMark(e.x, e.y, s * CELL * 0.8);
      return;
    }
    if (e.cls === 'inf') {
      spawn({ x, y: y + 4, z, s0: 4, s1: 8, life: 0.35, c0: [0.5, 0.15, 0.1], a0: 0.5 });
      return;
    }
    explosion(x, y + 4, z, e.cls === 'air' ? 16 : 14);
    if (e.cls === 'air') return;
    // the wreck: the vehicle's own shape, burnt, a little askew and sunk
    const wreck = o.root.clone(true);
    wreck.traverse((m) => { if (m.isMesh) { m.material = materials().burnt; m.castShadow = true; } });
    wreck.position.y -= 1.2;
    wreck.rotation.z += (rnd() - 0.5) * 0.12; wreck.rotation.x += (rnd() - 0.5) * 0.12;
    if (o.turret) { const t = wreck.children[0] && wreck.children[0].children.find((c) => c.isGroup); if (t) { t.rotation.y += (rnd() - 0.5) * 1.4; t.rotation.z = (rnd() - 0.5) * 0.4; } }
    world.root.add(wreck);
    world.wrecks.push({ o: wreck, t: 0, life: 60, smoke: 20, x, z, y: y + 6, r: 6 });
  }
  function stepWrecks(dt) {
    const W = world.wrecks;
    for (let i = W.length - 1; i >= 0; i--) {
      const w = W[i];
      w.t += dt;
      if (w.t < w.smoke && rnd() < dt * (w.t < 4 ? 14 : 5)) {
        spawn({ x: w.x + (rnd() - 0.5) * w.r, y: w.y, z: w.z + (rnd() - 0.5) * w.r, vx: 5, vy: 12 + rnd() * 8, vz: 2, drag: 0.5, s0: 5, s1: 24 + rnd() * 10, life: 3 + rnd() * 2, c0: [0.1, 0.09, 0.08], c1: [0.32, 0.3, 0.28], a0: w.t < 6 ? 0.6 : 0.35 });
        if (w.t < 6 && rnd() < 0.5) spawn({ x: w.x + (rnd() - 0.5) * w.r, y: w.y - 2, z: w.z + (rnd() - 0.5) * w.r, vy: 10, s0: 6, s1: 2, life: 0.45, c0: FIRE[0], c1: FIRE[1], a0: 0.9, add: true });
      }
      if (w.t > w.life - 3) w.o.position.y -= dt * 4;   // sinks away at the end
      if (w.t >= w.life) { world.root.remove(w.o); W.splice(i, 1); }
    }
  }
  // The battle's own effects (G.effects, G.projectiles) as 3D ones: new blasts and smoke become particles once; tracers,
  // bolts and shells are drawn as they are each frame. (The battle folds a height into y: ground y = y, height = lift.)
  function syncEffects(dt) {
    const seen = world.seenFx, str = world.str;
    const gh = (x, y) => Math.max(pickY(x, y), WL);
    for (const fx of G.effects) {
      if (fx.t < 0) continue;
      const lift = fx.lift || 0;
      switch (fx.type) {
        case 'expl':
          if (!seen.has(fx)) { seen.add(fx); explosion(fx.x, gh(fx.x, fx.y) + lift, fx.y, fx.size || 8, { scorch: !lift }); }
          break;
        case 'smoke':
          if (!seen.has(fx)) {
            seen.add(fx);
            const light = fx.color === '#c9c7c0' || fx.color === '#e6e4de' || fx.color === '#9a968c';
            const c = rgbOf(fx.color || '#555');
            spawn({ x: fx.x, y: gh(fx.x, fx.y) + lift, z: fx.y, vx: (fx.vx || 0) * 0.7, vy: Math.max(3, -(fx.vy || -6)), vz: (fx.vy || 0) * 0.25, drag: fx.drag || 0.8,
              s0: (fx.r || 3) * 1.6, s1: (fx.r || 3) * (light ? 3.2 : 4.2), life: fx.life * 1.15, c0: [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9], a0: (fx.alpha || 0.55) * (light ? 0.45 : 0.85), t: Math.min(0, fx.t) });
          }
          break;
        case 'spark':
          if (!seen.has(fx)) {
            seen.add(fx);
            const y = gh(fx.x, fx.y) + lift;
            spawn({ x: fx.x, y, z: fx.y, s0: 5, s1: 2, life: 0.1, c0: [2, 1.7, 1], a0: 1, add: true });
            for (let i = 0; i < 3; i++) spawn({ x: fx.x, y, z: fx.y, vx: (rnd() - 0.5) * 70, vy: 20 + rnd() * 40, vz: (rnd() - 0.5) * 70, grav: 200, floor: y - 10, s0: 1.2, s1: 0.6, life: 0.3, c0: [2, 1.4, 0.6], a0: 1, add: true });
            if (!lift) dust(fx.x, y, fx.y, 0.8, false);
          }
          break;
        case 'flakburst':
          if (!seen.has(fx)) { seen.add(fx); explosion(fx.x, gh(fx.x, fx.y) + 40 + (fx.h || 0), fx.y, 5, { debris: false, dust: false, scorch: false }); }
          break;
        case 'fire': {
          if (rnd() < dt * 12) spawn({ x: fx.x + (rnd() - 0.5) * 4, y: gh(fx.x, fx.y) + lift + 1, z: fx.y + (rnd() - 0.5) * 4, vy: 12 + rnd() * 10, drag: 0.5, s0: 5 * (fx.s || 1), s1: 2, life: 0.5, c0: FIRE[0], c1: FIRE[1], a0: 0.9, add: true });
          break;
        }
        case 'tracer': {
          const k = fx.t / fx.life, h0 = fx.h0 || 0, h2 = fx.h2 || 0;
          const ax = fx.x, az = fx.y + h0, bx = fx.x2, bz = fx.y2 + h2;
          const ay = unitY(ax, az) + h0 + 3, by = unitY(bx, bz) + h2 + 3;
          const s0 = Math.max(0, k * 1.6 - 0.6), s1 = Math.min(1, k * 1.6 + 0.2);
          str.add(ax + (bx - ax) * s0, ay + (by - ay) * s0, az + (bz - az) * s0, ax + (bx - ax) * s1, ay + (by - ay) * s1, az + (bz - az) * s1, 0.5, 0.9, 1.8, 1.5, 0.8, 1 - k * 0.5);
          break;
        }
        case 'tesla': {
          const h0 = fx.h0 || 0, h2 = fx.h2 || 0, ax = fx.x, az = fx.y + h0, bx = fx.x2, bz = fx.y2 + h2;
          const ay = unitY(ax, az) + h0 + 6, by = unitY(bx, bz) + h2 + 4, a = 1 - fx.t / fx.life * 0.6;
          for (let pass = 0; pass < 2; pass++) {
            let px = ax, py = ay, pz = az;
            for (let i = 1; i <= 8; i++) {
              const t = i / 8, j = i === 8 ? 0 : 7;
              const nx = ax + (bx - ax) * t + (rnd() - 0.5) * j, ny = ay + (by - ay) * t + (rnd() - 0.5) * j, nz = az + (bz - az) * t + (rnd() - 0.5) * j;
              str.add(px, py, pz, nx, ny, nz, pass ? 1 : 3, pass ? 1 : 3, pass ? 1.6 : 0.4, pass ? 1.7 : 0.6, 2, a);
              px = nx; py = ny; pz = nz;
            }
          }
          break;
        }
      }
    }
    // shells, rockets, artillery in flight: a hot core and a short trail behind it
    for (const p of G.projectiles) {
      if (p.delay > 0) continue;
      let gx, gy, h;
      if (p.kind === 'lob' || p.kind === 'grenade') { gx = p.gx === undefined ? p.x : p.gx; gy = p.gy === undefined ? p.y : p.gy; h = gy - p.y; }
      else if (p.kind === 'bomb') { gx = p.tx; gy = p.ty; h = p.ty - p.y; }
      else { h = projH(p); gx = p.x; gy = p.y + h; }
      if (!(gy >= 0) || !(gx >= 0)) continue;
      const y = unitY(gx, gy) + h * (p.kind === 'lob' ? 1.6 : 1) + 4;
      const last = world.shots.get(p);
      world.shots.set(p, [gx, y, gy]);
      const hot = p.kind === 'shell' || p.kind === 'cannon' ? [1.9, 1.4, 0.8] : p.kind === 'fireball' ? [2, 0.8, 0.2] : [1.8, 1.2, 0.6];
      world.bbAdd.add(gx, y, gy, p.kind === 'bullet' ? 2.5 : p.kind === 'lob' ? 6 : 4.5, hot[0], hot[1], hot[2], 1);
      if (last) {
        const dx = gx - last[0], dy = y - last[1], dz = gy - last[2], L = Math.hypot(dx, dy, dz);
        if (L > 0.1 && L < 120) {
          const k = Math.min(1, 26 / L);
          str.add(gx - dx * k * 1.2, y - dy * k * 1.2, gy - dz * k * 1.2, gx, y, gy, 0.3, 1.6, hot[0] * 0.8, hot[1] * 0.7, hot[2] * 0.6, 0.9);
        }
        if ((p.kind === 'rocket' || p.kind === 'missile' || p.kind === 'lob') && rnd() < 0.7) spawn({ x: gx, y, z: gy, vy: 2, drag: 1, s0: 2.5, s1: 9, life: 0.9, c0: [0.78, 0.76, 0.72], a0: 0.45 });
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Placement: the structure being placed, see-through, green where it fits and red where it does not
  // ---------------------------------------------------------------------------------------------------------------
  const ghostMat = { ok: null, bad: null };
  function syncGhost() {
    const pl = G.place, g = world.ghost;
    const key = pl && pl.type && BUILD_DEFS[pl.type] && pl.cx !== undefined ? `${pl.type}:${pl.cx}:${pl.cy}:${pl.ok}` : '';
    if (key === world.ghostKey) return;
    world.ghostKey = key;
    while (g.children.length) g.remove(g.children[0]);
    if (!key) return;
    if (!ghostMat.ok) {
      ghostMat.ok = new T3.MeshBasicMaterial({ color: srgb('#4cff6a'), transparent: true, opacity: 0.4, depthWrite: false });
      ghostMat.bad = new T3.MeshBasicMaterial({ color: srgb('#ff4a3a'), transparent: true, opacity: 0.45, depthWrite: false });
    }
    const d = BUILD_DEFS[pl.type], team = G.teams[G.me];
    const fake = { type: pl.type, team: G.me, faction: team.faction, cx: pl.cx, cy: pl.cy, w: d.w, h: d.h, x: (pl.cx + d.w / 2) * CELL, y: (pl.cy + d.h / 2) * CELL, hp: 1, maxHp: 1, buildT: 1, def: d };
    try {
      const o = makeBuilding(fake);
      o.root.traverse((m) => { if (m.isMesh) { m.material = pl.ok ? ghostMat.ok : ghostMat.bad; m.castShadow = false; } });
      syncBuilding(o, fake, 0);
      o.root.position.y += 0.3;
      g.add(o.root);
    } catch (_) {}
    // the footprint, cell by cell
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
      const x = (pl.cx + i + 0.5) * CELL, y = (pl.cy + j + 0.5) * CELL;
      const q = new T3.Mesh(shared.cellQuad || (shared.cellQuad = Object.assign(new T3.PlaneGeometry(CELL - 2, CELL - 2).rotateX(-Math.PI / 2), { __shared: true })), pl.ok ? ghostMat.ok : ghostMat.bad);
      q.position.set(x, pickY(x, y) + 0.7, y);
      g.add(q);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The overlay (ui.js's 2D canvas, cleared over the 3D one): health bars, the drag box
  // ---------------------------------------------------------------------------------------------------------------
  function overlay(ctx, st) {
    const { DPR, gesture } = st;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const sel = new Set(G.selection || []);
    for (const o of world.objs.values()) {
      const e = o.e;
      const show = sel.has(e) || (e.hp < e.maxHp && (e.team === G.me || G.t - (e.hitT || -99) < 3));
      if (!show || e.kind === 'bld' && e.buildT < 1 && !sel.has(e)) continue;
      const top = o.root.position.y + (e.kind === 'bld' ? o.h * 0.9 + 6 : o.h * (o.inf ? INF_SCALE : 1) + 6);
      const [sx, sy, sz] = toScreen(e.x, top, e.y);
      if (sz > 1) continue;
      const w = e.kind === 'bld' ? Math.max(24, e.w * 14 * camState.z) : Math.max(14, (e.def.r || 6) * 2.4 * camState.z), f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 4);
      ctx.fillStyle = f > 0.5 ? '#4ccf4a' : f > 0.25 ? '#e8c22a' : '#e2412f';
      ctx.fillRect(sx - w / 2, sy, w * f, 2);
    }
    if (gesture && gesture.type === 'box' && gesture.moved) {
      ctx.strokeStyle = '#f2f2ea'; ctx.lineWidth = 1;
      ctx.strokeRect(Math.min(gesture.sx, gesture.ex) + 0.5, Math.min(gesture.sy, gesture.ey) + 0.5, Math.abs(gesture.ex - gesture.sx), Math.abs(gesture.ey - gesture.sy));
    } else if (gesture && gesture.type === 'box' && gesture.held) {
      ctx.strokeStyle = '#f2f2ea'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gesture.sx, gesture.sy, 24, 0, 7); ctx.stroke();
    }
    if (STATS_ON) statsBox(ctx, st);
  }
  const STATS_ON = /r3dstats/.test(qs);
  // frame intervals over the last 2 s (paused battles, hidden tabs and hitches over 250 ms are left out)
  const gov = { n: 0, sum: 0, t0: 0, good: 0, level: 0 };
  function govern(now, gap) {
    if (PINNED || G.paused || !(gap > 0) || gap > 250) return;
    gov.n++; gov.sum += gap;
    if (!gov.t0) gov.t0 = now;
    if (now - gov.t0 < 2000 || gov.n < 20) return;
    const fps = 1000 / (gov.sum / gov.n);
    gov.n = 0; gov.sum = 0; gov.t0 = now;
    if (fps < 28) {
      gov.good = 0;
      if (Q.scale > 0.61) Q.scale = Math.max(0.6, +(Q.scale - 0.1).toFixed(2));
      else if (Q.shadow > 512) { Q.shadow >>= 1; sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      else if (Q.parts > 600) Q.parts = Math.max(600, Math.round(Q.parts * 0.7));
      else return;
      gov.level++;
    } else if (fps > 52 && ++gov.good >= 5 && Q.scale < Q0.scale) { gov.good = 0; Q.scale = Math.min(Q0.scale, +(Q.scale + 0.1).toFixed(2)); gov.level--; }
  }
  const fpsWin = [];
  function statsBox(ctx, st) {
    const fps = fpsWin.length > 1 ? (fpsWin.length - 1) / ((fpsWin[fpsWin.length - 1] - fpsWin[0]) / 1000) : 0;
    const lines = [`3D ${fps.toFixed(0)} fps  draw ${stats.ms.toFixed(1)} ms`, `calls ${stats.calls}  tris ${(stats.tris / 1000).toFixed(0)}k`, `units+blds ${stats.units}  parts ${stats.parts}`, `px ${renderer.getPixelRatio().toFixed(2)}  shadow ${Q.shadow}  q-${gov.level}${PINNED ? ' pinned' : ''}`];
    ctx.font = '11px monospace'; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(4, 4, 190, lines.length * 13 + 6);
    ctx.fillStyle = '#cfe'; lines.forEach((l, i) => ctx.fillText(l, 8, 17 + i * 13));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // draw: ui.js calls this instead of its own draw(), with what it needs of its closure
  // ---------------------------------------------------------------------------------------------------------------
  function draw(st) {
    const t0 = performance.now();
    if (!init()) return false;
    if (!G) return true;
    if (!world || world.G !== G) buildWorld();
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (lastT || now)) / 1000)) * (G.paused ? 0 : 1);
    govern(now, now - (lastT || now));
    lastT = now;
    fpsWin.push(now); while (fpsWin.length > 60) fpsWin.shift();
    const { cam, W, H, DPR, canvas, shake } = st;
    const cv = renderer.domElement;
    const pr = Math.min(DPR, touch ? 2 : 3) * Q.scale;
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    const sz = renderer.getSize(new T3.Vector2());
    if (sz.x !== W || sz.y !== H) { renderer.setSize(W, H, false); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    if (dugQ.length) groundDug();
    if (G.shroudDirty) { G.shroudDirty = false; G.shroudDirty3 = true; }   // (ui.js's 2D draw, which clears it, does not run)
    shroudUpdate(false);
    oreUpdate(now);
    placeCamera(cam, W, H, true);
    if (shake > 0.3) { camera.position.x += (rnd() - 0.5) * shake * 0.8; camera.position.y += (rnd() - 0.5) * shake * 0.8; camera.updateMatrixWorld(); }
    world.bbAdd.clear(); world.bbAlpha.clear(); world.str.clear();
    syncEntities(dt, now);
    syncEffects(dt);
    stepParts(dt);
    stepWrecks(dt);
    syncGhost();
    for (const l of LIGHTS) { l.t += dt; l.light.intensity = l.t < l.life ? l.p * 4000 * (1 - l.t / l.life) : 0; }
    drawParts(world.bbAdd, world.bbAlpha);
    world.bbAdd.done(); world.bbAlpha.done(); world.str.done();
    stats.parts = parts.length;
    world.root.children.forEach((c) => { if (c.material && c.material.uniforms && c.material.uniforms.uT) c.material.uniforms.uT.value = now / 1000; });
    renderer.info.reset();
    renderer.render(scene, camera);
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    overlay(canvas.getContext('2d'), st);
    stats.ms = performance.now() - t0;
    ready = true;
    return true;
  }

  return {
    on: true, draw, s2w, unitSpot, groundSpot, bldBox,
    ready: () => ready && !!world && world.G === G,
    stats, groundY, unitY, pickY, toScreen,
    get camera() { return camera; }, get scene() { return scene; }, get world() { return world; },
  };
})();
