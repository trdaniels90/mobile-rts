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
  const RS = 48, PC = Math.round(RIM * CELL / RS);   // the rim's mesh: a point every RS px (PC of them), coarser than inside
  const CH = 48;                // the ground is drawn in squares of CH x CH quads, each culled when off screen
  const FOV = 34;
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Quality: one look on every device, lighter work on phones (shadow map size, resolution scale, particle budget).
  const Q = touch ? { shadow: 1024, scale: 0.8, parts: 1400, strStep: 2 } : { shadow: 2048, scale: 1, parts: 4000, strStep: 1 };
  const qs = typeof location !== 'undefined' ? location.search + location.hash : '';
  if (/r3dq=low/.test(qs)) Object.assign(Q, { shadow: 1024, scale: 0.7, parts: 1200, strStep: 2 });
  if (/r3dq=high/.test(qs)) Object.assign(Q, { shadow: 2048, scale: 1, parts: 4000, strStep: 1 });
  if (/r3dq=noshadow/.test(qs)) Object.assign(Q, { shadow: 0, scale: 0.7, parts: 1200, strStep: 2 });   // the governor's floor, pinned
  // One setting pinned for measuring a single step (r3d/tools/bench.js): ?r3dscale=0.7, ?r3dshadow=512 (0: none)
  const qScale = qs.match(/r3dscale=([\d.]+)/), qShadow = qs.match(/r3dshadow=(\d+)/);
  if (qScale) Q.scale = +qScale[1];
  if (qShadow) Q.shadow = +qShadow[1];
  // Holding 30 fps: unless the quality is pinned, a slow device steps down (resolution, then shadows, then particles) and
  // steps back up, in the reverse order, when it has headroom again (govern(), each frame). Q0 is where it starts and the
  // most it returns to.
  const PINNED = /r3dq=|r3dscale=|r3dshadow=/.test(qs), Q0 = Object.assign({}, Q);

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
    // distance (px) into the road from its edge, and out from it (marksTex: wheel ruts, broken shoulders, spilled gravel)
    const rIn = new Float32Array(n * n), rOut = new Float32Array(n * n), road = (c) => roadD(c) || isBridgeCell(c), off = (c) => !road(c);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(WORLD - 0.01, i * STEP), y = Math.min(WORLD - 0.01, j * STEP), k = j * n + i;
      rIn[k] = depthIn(x, y, road); rOut[k] = depthIn(x, y, off);
    }
    // distance (px) out onto the land from the river's water (marksTex: the bank's strip of gravel, rock, riprap and wet soil)
    const wOut = new Float32Array(n * n), land = (c) => !water(c) && !isBridgeCell(c);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(WORLD - 0.01, i * STEP), y = Math.min(WORLD - 0.01, j * STEP);
      wOut[j * n + i] = depthIn(x, y, land);
    }
    H = { n, cT, cU, rs, rIn, rOut, wOut };
  }
  const lat = (A, x, y) => {   // bilinear on the STEP lattice
    const n = H.n, fx = Math.max(0, Math.min(n - 1.001, x / STEP)), fy = Math.max(0, Math.min(n - 1.001, y / STEP));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * n + i;
    return (A[k] + (A[k + 1] - A[k]) * u) * (1 - v) + (A[k + n] + (A[k + n + 1] - A[k + n]) * u) * v;
  };
  const inside = (x, y) => x >= 0 && y >= 0 && x < WORLD && y < WORLD;
  // The 3D ground's height (the formula the mesh is sampled from; between its points the mesh is flat triangles: meshY).
  function groundY(x, y) {
    const cx = Math.max(0, Math.min(WORLD - 1, x)), cy = Math.max(0, Math.min(WORLD - 1, y));
    return hgtAt(cx, cy) * VS - lat(H.cT, cx, cy) + lat(H.rs, cx, cy);
  }
  // The ground as drawn: the height on the mesh's own triangles (buildGround: a point every STEP inside the map, the diagonal
  // of each square alternating), so units stand on and taps land on the very surface on screen.
  let GW = null;   // the ground's mesh data (buildGround)
  function meshY(x, y) {
    if (!GW) return groundY(x, y);
    const n0 = H.n, fx = Math.max(0, Math.min(n0 - 1.0001, x / STEP)), fy = Math.max(0, Math.min(n0 - 1.0001, y / STEP));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, I = i + PC, J = j + PC, n = GW.n, Y = GW.ys, k = J * n + I;
    const a = Y[k], b = Y[k + 1], c = Y[k + n], d = Y[k + n + 1];
    if ((I + J) % 2) return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return v >= u ? a + (d - c) * u + (c - a) * v : a + (b - a) * u + (d - b) * v;
  }
  // Bridge decks: one rectangle per bridge, the bridge's own cells (G.terr 5, not ford). The same rectangle is the deck drawn
  // (buildBridges), where units stand on the deck (unitY) and what a tap meets (pickY, its parapets included).
  const PARA = 2.4, PARA_H = 2.8;   // a parapet's width at the deck's edge and its top over the deck
  let DECKS = [];
  function buildDecks() {
    DECKS = [];
    const done = new Uint8Array(NCELLS);
    for (let c0 = 0; c0 < NCELLS; c0++) {
      if (done[c0] || !isBridgeCell(c0)) continue;
      let x0 = MAP, y0 = MAP, x1 = -1, y1 = -1;
      const st = [c0]; done[c0] = 1;
      while (st.length) {
        const c = st.pop(), cx = c % MAP, cy = (c / MAP) | 0;
        x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy);
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(cx + i, cy + j)) { const k = idx(cx + i, cy + j); if (!done[k] && isBridgeCell(k)) { done[k] = 1; st.push(k); } }
      }
      // the road runs the way whose ends are land
      const my = (y0 + y1) >> 1, mx = (x0 + x1) >> 1, land = (cx, cy) => inMap(cx, cy) && G.terr[idx(cx, cy)] !== 4;
      const ax = land(x0 - 1, my) && land(x1 + 1, my) ? 'x' : land(mx, y0 - 1) && land(mx, y1 + 1) ? 'y' : (x1 - x0 >= y1 - y0 ? 'x' : 'y');
      DECKS.push({ x0: x0 * CELL, y0: y0 * CELL, x1: (x1 + 1) * CELL, y1: (y1 + 1) * CELL, ax });
    }
  }
  // The road as drawn: the map's road cells, and each bridge's approaches: where a road ends short of a deck (the map's road
  // stops at the top of the bank), a band the deck's width from the deck's end to the nearest road cell beyond it, so the
  // compacted road and its gravel run right onto both abutments. Drawing only: the battle's ground is unchanged.
  let APPR = null;
  function buildApproaches() {
    APPR = new Uint8Array(NCELLS);
    for (const d of DECKS) {
      const ax = d.ax === 'x', hw = (ax ? d.y1 - d.y0 : d.x1 - d.x0) / 2, mid = ax ? (d.y0 + d.y1) / 2 : (d.x0 + d.x1) / 2;
      for (const s of [-1, 1]) {
        const e = ax ? (s < 0 ? d.x0 : d.x1) : (s < 0 ? d.y0 : d.y1), E = ax ? [e, mid] : [mid, e];
        // the nearest road cell out beyond this end (within 16 cells), else straight on 4 cells
        let T = null, best = Infinity;
        for (let c = 0; c < NCELLS; c++) {
          if (G.terr[c] !== 1) continue;
          const px = (cellX(c) + 0.5) * CELL, py = (cellY(c) + 0.5) * CELL, out = ((ax ? px : py) - e) * s;
          if (out <= 0) continue;
          const dd = Math.hypot(px - E[0], py - E[1]);
          if (dd < best && dd < 16 * CELL) { best = dd; T = [px, py]; }
        }
        if (!T) T = ax ? [e + s * 4 * CELL, mid] : [mid, e + s * 4 * CELL];
        const vx = T[0] - E[0], vy = T[1] - E[1], L = Math.hypot(vx, vy) || 1;
        for (let c = 0; c < NCELLS; c++) {
          if (G.terr[c] === 4 || isBridgeCell(c)) continue;
          const px = (cellX(c) + 0.5) * CELL, py = (cellY(c) + 0.5) * CELL;
          const t = Math.max(0, Math.min(1, ((px - E[0]) * vx + (py - E[1]) * vy) / (L * L)));
          if (((ax ? px : py) - e) * s < 0) continue;
          if (Math.hypot(px - (E[0] + vx * t), py - (E[1] + vy * t)) <= hw) APPR[c] = 1;
        }
      }
    }
  }
  const roadD = (c) => G.terr[c] === 1 || (APPR && APPR[c] === 1);
  const deckOf = (x, y) => { for (const d of DECKS) if (x >= d.x0 && x < d.x1 && y >= d.y0 && y < d.y1) return d; return null; };
  // Where a unit on the ground stands: the deck on a bridge, else the ground as drawn less the river's channel where only the
  // 3D ground has it (none outside the river: there the two are the same).
  function unitY(x, y) {
    if (deckOf(x, y)) return DECK;
    return meshY(x, y) + lat(H.cT, x, y) - lat(H.cU, x, y);
  }
  // What a tap meets, as drawn: a bridge's deck (or the top of its parapets), the water's surface where the water mesh lies
  // over ground below it, else the ground's triangles.
  let WCOV = null;   // cells the water mesh covers (buildWater)
  function pickY(x, y) {
    if (!inside(x, y)) return groundY(x, y);
    const d = deckOf(x, y);
    if (d) { const e = d.ax === 'x' ? Math.min(y - d.y0, d.y1 - y) : Math.min(x - d.x0, d.x1 - x); return e < PARA ? DECK + PARA_H : DECK; }
    const m = meshY(x, y);
    return WCOV && WCOV[cellOfPos(x, y)] ? Math.max(m, WL) : m;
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
    sun.castShadow = !!Q.shadow;
    sun.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512);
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
    NOISE.needsUpdate = true; NOISE.__shared = true;
    return NOISE;
  }
  // Shared materials
  // keep(x): x (a material or texture, or an object of them) lives across battles: buildWorld's teardown never disposes it
  function keep(x) {
    if (x && (x.isMaterial || x.isTexture)) x.__shared = true;
    else if (x) for (const v of Object.values(x)) if (v && (v.isMaterial || v.isTexture)) v.__shared = true;
    return x;
  }
  // a battle's scene taken down: its geometries, materials, textures (the ground's marks, the bridge's road...) and instance
  // buffers released, all but the shared caches (__shared)
  function disposeWorld(root) {
    const done = new Set();
    const tex = (t) => { if (t && t.isTexture && !t.__shared && !done.has(t)) { done.add(t); t.dispose(); } };
    const mat = (m) => {
      if (!m || m.__shared || done.has(m)) return;
      done.add(m);
      for (const v of Object.values(m)) tex(v);
      (m.userData.textures || []).forEach(tex);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) tex(u && u.value);
      m.dispose();
    };
    root.traverse((o) => {
      if (o.geometry && !o.geometry.__shared && !done.has(o.geometry)) { done.add(o.geometry); o.geometry.dispose(); }
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(mat);
      if (o.isInstancedMesh) o.dispose();
    });
    return done.size;
  }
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
    M = keep({ detail, vox, burnt, glow, puff, blob, scorch });
    return M;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The ground
  // ---------------------------------------------------------------------------------------------------------------
  const COL = {
    grass: rgbOf('#8c8a4e'), grass2: rgbOf('#6f7740'), dry: rgbOf('#a99760'), dirt: rgbOf('#9a7150'), dirt2: rgbOf('#80583c'),
    rock: rgbOf('#9a5a3c'), rock2: rgbOf('#6e3e2a'), rockHi: rgbOf('#b8805a'), bed: rgbOf('#5a4a36'), wood: rgbOf('#5b6234'),
    ore: rgbOf('#7a6234'), sand: rgbOf('#b49a6c'), gravel: rgbOf('#9a9080'), wet: rgbOf('#4e4234'),
  };
  function groundColour(x, y, gy, slope) {
    // the cell under a jittered point (so borders between kinds of ground are ragged, not on the grid)
    const jx = x + (vnoise(x / 30, y / 30, 41) - 0.5) * 22, jy = y + (vnoise(x / 30, y / 30, 43) - 0.5) * 22;
    const c = inside(jx, jy) ? cellOfPos(jx, jy) : -1;
    const t = c >= 0 ? G.terr[c] : 0;
    const n = fbm(x / 160, y / 160, 7), m = fbm(x / 45, y / 45, 9);
    let col = mixc(COL.grass, COL.dry, S((n - 0.35) * 2.2));
    col = mixc(col, COL.grass2, S((m - 0.6) * 3) * 0.6);
    if (t === 1 || (c >= 0 && APPR && APPR[c])) col = mixc(COL.dirt, COL.dirt2, m);
    else if (t === 2) col = mixc(COL.wood, COL.grass2, m);
    if (c >= 0 && G.ore[c] > 0) col = mixc(col, COL.ore, 0.65);
    // along the river's edge, a ragged strip of the land turned to the bank: gravel and patches of bare rock, dark wet soil
    // right at the water (marksTex adds the stones and riprap over it)
    const wo = H && H.wOut ? lat(H.wOut, Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y))) : 0;
    if (wo > 0 && gy > -1) {
      const strip = S(1 - wo / (11 + 15 * vnoise(x / 26, y / 26, 107)));
      const stone = mixc(COL.gravel, mixc(COL.rock, COL.rock2, m), S((fbm(x / 38, y / 38, 96) - 0.5) * 4));
      col = mixc(col, stone, strip * 0.8);
      col = mixc(col, COL.wet, S(1 - wo / 7) * 0.7);
    }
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
  // Marks on the ground finer than its mesh (a point every STEP): over the whole map, a colour to multiply it by (0.5 =
  // unchanged). On the roads, two pairs of wheel ruts worn in, a paler crown between, broken shoulders of gravel spilling
  // off the edge; on the banks, gravel and a dark wet line at the water's edge.
  function marksTex(ys, gn) {
    const R = 1024, k = WORLD / R;
    // each road cell's local axis: the principal direction and middle of the road cells within 2 cells of it, so the ruts
    // follow the road round its bends
    const axisOf = new Array(NCELLS);
    for (let c = 0; c < NCELLS; c++) {
      if (!roadD(c)) continue;
      let n = 0, mx = 0, my = 0; const pts = [];
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = cellX(c) + i, y = cellY(c) + j; if (inMap(x, y) && roadD(idx(x, y))) { pts.push([x + 0.5, y + 0.5]); mx += x + 0.5; my += y + 0.5; n++; } }
      mx /= n; my /= n;
      let A = 0, B = 0, D = 0; for (const [x, y] of pts) { A += (x - mx) ** 2; B += (x - mx) * (y - my); D += (y - my) ** 2; }
      const th = 0.5 * Math.atan2(2 * B, A - D);
      axisOf[c] = { cx: mx * CELL, cy: my * CELL, nx: -Math.sin(th), ny: Math.cos(th) };
    }
    const t = canvasTex(R, R, (g) => {
      const img = g.createImageData(R, R), d = img.data;
      for (let ty = 0; ty < R; ty++) for (let tx = 0; tx < R; tx++) {
        const x = (tx + 0.5) * k, y = (ty + 0.5) * k, o = (ty * R + tx) * 4;
        let r = 1, gg = 1, b = 1;
        if (tx > 1 && ty > 1 && tx < R - 2 && ty < R - 2) {
          const din = lat(H.rIn, x, y), dout = lat(H.rOut, x, y), nz = hash(tx, ty, 91), nz2 = vnoise(x / 6, y / 6, 92);
          if (din > 0) {
            const ax = axisOf[cellOfPos(x, y)];
            let rut = 0, crown = 0;
            if (ax) {   // wheel ruts each way of the road's axis, fading out toward its edges, never quite uniform: each wanders on
              // its own, comes and goes in depth, breaks off for a stretch, widens; a faint third set some of the way; potholes
              const w = vnoise(x / 40, y / 40, 93) * 3 - 1.5, sd = (x - ax.cx) * ax.nx + (y - ax.cy) * ax.ny + w, a = Math.abs(sd);
              const al = x * ax.ny - y * ax.nx, side = sd < 0 ? 0 : 1;   // (along the road: continuous from cell to cell)
              const one = (off, i) => {
                const o = off + (vnoise(al / 46, i * 3.1 + side, 101) - 0.5) * 5, wd = 2 + 1.4 * vnoise(al / 22, i + side * 5, 102);
                const deep = (0.55 + 0.6 * vnoise(al / 30, i * 7 + side, 103)) * S((vnoise(al / 70, i * 5 + side * 3, 104) - 0.22) * 5);
                return S(1 - Math.abs(a - o) / wd) * deep;
              };
              rut = Math.max(one(7, 1), one(21, 2), 0.45 * one(30, 3) * S((vnoise(al / 90, side, 105) - 0.45) * 6)) * S((din - 5) / 7);
              crown = S(1 - Math.abs(a - 14) / 4) * 0.05 * S((din - 5) / 7);
              rut += S((vnoise(x / 4.5, y / 4.5, 106) - 0.8) * 9) * S((din - 8) / 6) * 0.6;   // potholes
            }
            let m = 1 - rut * (0.3 + 0.12 * nz2) + crown;
            const sh = S(1 - din / 7) * (nz2 > 0.45 ? 1 : 0.4);   // the shoulder, broken up
            m = m * (1 - sh) + sh * (nz > 0.7 ? 1.18 : nz < 0.18 ? 0.7 : 1.04);
            r = gg = b = m;
            if (sh > 0.3) { r *= 0.97; b *= 0.94; }
          } else if (dout > 0 && dout < 9) {   // gravel spilled off the edge
            const sp = S(1 - dout / 9) * (nz2 > 0.5 ? 1 : 0.35);
            const m = nz > 0.82 ? 1.2 : nz < 0.1 ? 0.72 : 1;
            r = gg = b = 1 + (m - 1) * sp;
          }
          // the banks: gravel below the bank's top, a wet dark line just over the water
          // the banks, blended: gravel over the upper bank, patches of bare rock with its layers, riprap (laid stones, dark
          // joints) at the bridge's abutments, dark wet soil in a band over the water, and a wet line at its edge
          const gy = meshY(x, y), wo = lat(H.wOut, x, y);
          // (the bank's slope, and a strip of the land along the top of it, ragged, a little under a cell wide)
          const top = wo > 0 && gy > -1 ? S(1 - wo / (10 + 14 * vnoise(x / 26, y / 26, 107))) : 0;
          if ((gy < 3 && gy > -DEEP + 2 && WCOV && WCOV[cellOfPos(x, y)]) || top > 0) {
            const bank = Math.max(top, gy < 3 ? S((3 - gy) / 4) * S((gy + DEEP - 2) / 6) : 0);
            const m = nz > 0.75 ? 1.22 : nz < 0.15 ? 0.68 : nz2 > 0.55 ? 1.06 : 0.92;
            // riprap: within 3 cells of an abutment's end
            let rip = 0;
            for (const dk of DECKS) {
              const ax2 = dk.ax === 'x', u = ax2 ? x : y, v = ax2 ? y : x, e0 = ax2 ? dk.x0 : dk.y0, e1 = ax2 ? dk.x1 : dk.y1, v0 = ax2 ? dk.y0 : dk.x0, v1 = ax2 ? dk.y1 : dk.x1;
              const du = Math.min(Math.abs(u - e0), Math.abs(u - e1)), dv = Math.max(0, v0 - 36 - v, v - v1 - 36);
              rip = Math.max(rip, S(1 - du / 66) * S(1 - dv / 20));
            }
            const rock = S((fbm(x / 38, y / 38, 96) - 0.46) * 5) * S((gy - WL - 1.5) / 3) * (1 - rip);
            let gm = 1 + (m - 1) * (1 - rock) * (1 - rip);
            let tr = 0.97, tg = 0.96, tb = 0.93;
            if (rock > 0) {   // bare rock: grey-red, in layers
              const lay = 0.9 + 0.16 * Math.sin(gy * 1.4 + fbm(x / 18, y / 18, 97) * 3);
              gm = gm * (1 - rock) + rock * lay * (nz > 0.8 ? 1.12 : 1); tr = tr * (1 - rock) + rock * 1.04; tg = tg * (1 - rock) + rock * 0.95; tb = tb * (1 - rock) + rock * 0.92;
            }
            if (rip > 0) {   // laid stones: a cell pattern, each stone its own shade, dark joints between
              const fx = x / 5.5, fy = y / 5.5, ix = Math.floor(fx), iy = Math.floor(fy);
              let f1 = 9, f2 = 9, id = 0;
              for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
                const hx = hash(ix + i, iy + j, 98), hy = hash(ix + i, iy + j, 99), dd = Math.hypot(ix + i + hx - fx, iy + j + hy - fy);
                if (dd < f1) { f2 = f1; f1 = dd; id = hash(ix + i, iy + j, 100); } else if (dd < f2) f2 = dd;
              }
              const st = (0.86 + 0.32 * id) * (1 - 0.45 * S(1 - (f2 - f1) / 0.22));
              gm = gm * (1 - rip) + rip * st; tr = tr * (1 - rip) + rip * 1.0; tg = tg * (1 - rip) + rip * 0.98; tb = tb * (1 - rip) + rip * 0.95;
            }
            r *= 1 + (gm * tr - 1) * bank; gg *= 1 + (gm * tg - 1) * bank; b *= 1 + (gm * tb - 1) * bank;
            const soil = Math.max(S(1 - (gy - WL) / 3.6) * S((gy - WL + 0.5) / 1), top * S(1 - wo / 7)) * (1 - rip * 0.6);   // wet soil just over the water and along its edge
            r *= 1 - soil * 0.2; gg *= 1 - soil * 0.25; b *= 1 - soil * 0.3;
            const wet = S(1 - Math.abs(gy - WL - 0.9) / 1.6);
            r *= 1 - wet * 0.32; gg *= 1 - wet * 0.3; b *= 1 - wet * 0.26;
          }
        }
        d[o] = Math.min(255, r * 128); d[o + 1] = Math.min(255, gg * 128); d[o + 2] = Math.min(255, b * 128); d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }, false);
    t.flipY = false;   // (row 0 is the map's north edge, as uv 0)
    t.anisotropy = 4;
    return t;
  }
  function buildGround() {
    // One grid: a point every STEP inside the map, every RS over the rim past its edge (fading into haze), so the two meet
    // without cracks. xs: the grid's coordinates (the same both ways).
    const n0 = H.n, n = n0 + 2 * PC, xs = new Float32Array(n);
    for (let i = 0; i < n; i++) xs[i] = i < PC ? -(PC - i) * RS : i < PC + n0 ? (i - PC) * STEP : WORLD + (i - PC - n0 + 1) * RS;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    const ys = new Float32Array(n * n);
    const height = (i, j) => {
      const x = xs[i], y = xs[j];
      const out = Math.max(0, -x, x - WORLD, -y, y - WORLD);   // px past the map's edge
      const ex = Math.max(0, Math.min(WORLD, x)), ey = Math.max(0, Math.min(WORLD, y));
      let gy = groundY(ex, ey);
      if (out > 0) gy = gy * (1 - S(out / (RIM * CELL * 0.6))) + (fbm(x / 90, y / 90, 31) - 0.4) * 50 * S(out / (RIM * CELL));
      return gy;
    };
    const colour = (i, j) => {
      const k = j * n + i, x = xs[i], y = xs[j], i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1);
      const dx = (ys[j * n + i1] - ys[j * n + i0]) / (xs[i1] - xs[i0]), dy = (ys[j1 * n + i] - ys[j0 * n + i]) / (xs[j1] - xs[j0]);
      const out = Math.max(0, -x, x - WORLD, -y, y - WORLD);
      let c = groundColour(Math.max(0, Math.min(WORLD - 1, x)), Math.max(0, Math.min(WORLD - 1, y)), ys[k], Math.hypot(dx, dy));
      if (out > 0) c = mixc(c, mixc(COL.dry, COL.dirt2, fbm(x / 70, y / 70, 33)), S(out / 150));
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, gy = height(i, j);
      ys[k] = gy;
      pos[k * 3] = xs[i]; pos[k * 3 + 1] = gy; pos[k * 3 + 2] = xs[j];
      uv[k * 2] = xs[i] / 96; uv[k * 2 + 1] = xs[j] / 96;
    }
    GW = { n, ys };   // (meshY, for groundColour's road and bank marks)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) colour(i, j);
    const quad = (out, m, i, j) => {   // the two triangles of the square at (i, j), the diagonal alternating (meshY)
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if ((i + j) % 2) { out[m] = a; out[m + 1] = c; out[m + 2] = b; out[m + 3] = b; out[m + 4] = c; out[m + 5] = d; }
      else { out[m] = a; out[m + 1] = c; out[m + 2] = d; out[m + 3] = a; out[m + 4] = d; out[m + 5] = b; }
    };
    const aPos = new T3.BufferAttribute(pos, 3), aCol = new T3.BufferAttribute(col, 3), aUv = new T3.BufferAttribute(uv, 2);
    const nor = new Float32Array(n * n * 3), aNor = new T3.BufferAttribute(nor, 3);
    {   // normals of the whole grid once (each chunk shares these attributes)
      const all = new Uint32Array((n - 1) * (n - 1) * 6); let m = 0;
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { quad(all, m, i, j); m += 6; }
      const g = new T3.BufferGeometry(); g.setAttribute('position', aPos); g.setIndex(new T3.BufferAttribute(all, 1)); g.computeVertexNormals();
      nor.set(g.attributes.normal.array);
    }
    const mat = new T3.MeshLambertMaterial({ vertexColors: true, map: materials().detail });
    const marks = marksTex(ys, n);
    mat.userData.textures = [marks];   // (given to the shader in onBeforeCompile: disposeWorld finds it here)
    // the detail texture twice, at two scales and turned, so it never shows its repeat; then the map's marks (marksTex)
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMarks = { value: marks };
      sh.fragmentShader = 'uniform sampler2D uMarks;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec4 d1 = texture2D(map, vMapUv);
        vec4 d2 = texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.29 + vec2(0.37, 0.11));
        vec4 d3 = texture2D(map, mat2(0.6, 0.8, -0.8, 0.6) * vMapUv * 2.7);
        diffuseColor.rgb *= (d1.rgb * 0.45 + d2.rgb * 0.35 + d3.rgb * 0.2) * 1.12;
        diffuseColor.rgb *= texture2D(uMarks, vMapUv * ${(96 / WORLD).toFixed(6)}).rgb * 2.0;`);
    };
    // drawn in chunks of CH x CH squares (the same attributes, an index and a bounding sphere each), so the ones off screen
    // are skipped (three.js frustum culling)
    const mesh = new T3.Group(), chunks = [];
    for (let cj = 0; cj < n - 1; cj += CH) for (let ci = 0; ci < n - 1; ci += CH) {
      const w = Math.min(CH, n - 1 - ci), h = Math.min(CH, n - 1 - cj), idxA = new Uint16Array(w * h * 6);
      let m = 0, lo = Infinity, hi = -Infinity;
      for (let j = cj; j < cj + h; j++) for (let i = ci; i < ci + w; i++) { quad(idxA, m, i, j); m += 6; }
      for (let j = cj; j <= cj + h; j++) for (let i = ci; i <= ci + w; i++) { lo = Math.min(lo, ys[j * n + i]); hi = Math.max(hi, ys[j * n + i]); }
      const g = new T3.BufferGeometry();
      g.setAttribute('position', aPos); g.setAttribute('normal', aNor); g.setAttribute('color', aCol); g.setAttribute('uv', aUv);
      g.setIndex(new T3.BufferAttribute(idxA, 1));
      const x0 = xs[ci], x1 = xs[ci + w], z0 = xs[cj], z1 = xs[cj + h];
      g.boundingBox = new T3.Box3(new T3.Vector3(x0, lo - 40, z0), new T3.Vector3(x1, hi + 40, z1));   // (room for craters)
      g.boundingSphere = g.boundingBox.getBoundingSphere(new T3.Sphere());
      const o = new T3.Mesh(g, mat);
      o.receiveShadow = true; o.matrixAutoUpdate = false;
      mesh.add(o); chunks.push(o);
    }
    mesh.matrixAutoUpdate = false;
    // The shroud (never uncovered ground): a coarser grid than the ground's (a point every 2 STEP inside the map, the rim's
    // points past it), raised over the highest drawn ground round each point, black, see-through where uncovered
    // (shroudUpdate). Its edge is soft over about a cell, so the coarser grid does not show.
    const sn0 = (n0 - 1) / 2 + 1, sn = sn0 + 2 * PC, sxs = new Float32Array(sn), sMap = new Int32Array(sn);   // sMap: its column in the ground's grid
    for (let i = 0; i < sn; i++) { sMap[i] = i < PC ? i : i < PC + sn0 ? PC + (i - PC) * 2 : PC + n0 - 1 + (i - PC - sn0 + 1); sxs[i] = xs[sMap[i]]; }
    const sBase = new Float32Array(sn * sn), sPos = new Float32Array(sn * sn * 3), sA = new Float32Array(sn * sn);
    const shroudBase = () => {   // the highest drawn ground within a coarse step of each point
      for (let j = 0; j < sn; j++) for (let i = 0; i < sn; i++) {
        const I = sMap[i], J = sMap[j]; let h = -Infinity;
        for (let b = Math.max(0, J - 2); b <= Math.min(n - 1, J + 2); b++) for (let a = Math.max(0, I - 2); a <= Math.min(n - 1, I + 2); a++) h = Math.max(h, ys[b * n + a]);
        const k = j * sn + i;
        sBase[k] = Math.max(h, WL); sPos[k * 3] = sxs[i]; sPos[k * 3 + 2] = sxs[j];
      }
    };
    shroudBase();
    const sGeo = new T3.BufferGeometry();
    sGeo.setAttribute('position', new T3.BufferAttribute(sPos, 3));
    sGeo.setAttribute('alpha', new T3.BufferAttribute(sA, 1));
    const sIdx = new Uint16Array((sn - 1) * (sn - 1) * 6);
    sGeo.setIndex(new T3.BufferAttribute(sIdx, 1));
    const sMat = new T3.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, vA); }',
    });
    const shroud = new T3.Mesh(sGeo, sMat);
    shroud.renderOrder = 5; shroud.matrixAutoUpdate = false; shroud.frustumCulled = false;
    GW = { mesh, chunks, shroud, n, xs, ys, sn, sxs, sBase, shroudBase, sPos, sA, sIdx, pos, aPos, aNor, aCol, nor, height, colour, quad };
    return GW;
  }
  // A crater dug or filled (world.js digCrater / fillCraters change hgtAt): the ground's mesh follows there, so units,
  // clicks (pickY) and the drawn ground keep agreeing; so does the water's depth over it (where it shows: buildWater).
  // Heights, then colours (slope) and normals one point wider.
  const dugQ = [];
  function groundDug() {
    const gw = world.ground, { n, ys, pos, height, colour, nor } = gw;
    let I0 = n, I1 = -1, J0 = n, J1 = -1;
    while (dugQ.length) {
      const [x, y, r] = dugQ.shift();
      const i0 = Math.max(1, Math.floor((x - r) / STEP) + PC - 1), i1 = Math.min(n - 2, Math.ceil((x + r) / STEP) + PC + 1);
      const j0 = Math.max(1, Math.floor((y - r) / STEP) + PC - 1), j1 = Math.min(n - 2, Math.ceil((y + r) / STEP) + PC + 1);
      I0 = Math.min(I0, i0); I1 = Math.max(I1, i1); J0 = Math.min(J0, j0); J1 = Math.max(J1, j1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, gy = height(i, j), d = gy - ys[k];
        ys[k] = gy; pos[k * 3 + 1] = gy;
      }
      for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) {
        colour(i, j);
        const k = j * n + i;
        const dx = (ys[k + 1] - ys[k - 1]) / 2, dz = (ys[k + n] - ys[k - n]) / 2;
        const l = Math.hypot(dx, STEP, dz);
        nor[k * 3] = -dx / l; nor[k * 3 + 1] = STEP / l; nor[k * 3 + 2] = -dz / l;
      }
    }
    gw.aPos.needsUpdate = true; gw.aCol.needsUpdate = true; gw.aNor.needsUpdate = true;
    gw.shroudBase(); G.shroudDirty3 = true; gw.lo = null; world.wallSig = '~';   // (walls and gates stand on the new ground: syncWalls)   // (the shroud over the new ground; rayGround's height range again)
    // the water over the changed ground: its depth there (it shows where the ground is under the water's surface)
    const wm = world.water, wk = wm.userData.k, dep = wm.geometry.attributes.depth;
    let ch = false;
    for (let v = 0; v < wk.length; v++) {
      const k = wk[v], i = k % n, j = (k / n) | 0;
      if (i < I0 - 1 || i > I1 + 1 || j < J0 - 1 || j > J1 + 1) continue;
      dep.array[v] = WL - ys[k]; ch = true;
    }
    if (ch) dep.needsUpdate = true;
    stats.dug = (stats.dug || 0) + 1;
  }
  // The shroud follows G.seen (cells uncovered). Soft at its edge (about a cell), raised over what it hides.
  let shroudSig = -1;
  function shroudUpdate(force) {
    const gw = world.ground;
    if (!force && !G.shroudDirty3 && shroudSig === G.seen) return;
    G.shroudDirty3 = false; shroudSig = G.seen;
    stats.shroudBuilds = (stats.shroudBuilds || 0) + 1;
    const { sn: n, sxs: xs, sBase, sPos, sA } = gw, seen = G.seen;
    const cov = (cx, cy) => (inMap(cx, cy) ? (seen[idx(cx, cy)] ? 0 : 1) : 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = xs[i], y = xs[j], k = j * n + i;
      // the four cells round this point, softened over their middles
      const fx = x / CELL - 0.5, fy = y / CELL - 0.5, cx = Math.floor(fx), cy = Math.floor(fy), u = fx - cx, v = fy - cy;
      let a = (cov(cx, cy) * (1 - u) + cov(cx + 1, cy) * u) * (1 - v) + (cov(cx, cy + 1) * (1 - u) + cov(cx + 1, cy + 1) * u) * v;
      if (x < 0 || y < 0 || x > WORLD || y > WORLD) a = Math.max(a, cov(Math.max(0, Math.min(MAP - 1, Math.floor(x / CELL))), Math.max(0, Math.min(MAP - 1, Math.floor(y / CELL)))));
      a = S(a * 1.4 - 0.1);
      sA[k] = a;
      sPos[k * 3 + 1] = sBase[k] + 0.8 + a * 70;
    }
    // draw only the quads that still cover something (most of them once a battle has uncovered the map: none)
    const sidx = gw.sIdx; let m = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (sA[a] < 0.004 && sA[b] < 0.004 && sA[c] < 0.004 && sA[d] < 0.004) continue;
      sidx[m++] = a; sidx[m++] = c; sidx[m++] = b; sidx[m++] = b; sidx[m++] = c; sidx[m++] = d;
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
  // the cells the water mesh covers: every water, ford and bridge cell and one round them
  function waterCover() {
    const wet = new Uint8Array(NCELLS), cover = new Uint8Array(NCELLS);
    for (let c = 0; c < NCELLS; c++) if (G.terr[c] >= 4 || (G.ford && G.ford[c])) wet[c] = 1;
    for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
      let near = false;
      for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) if (inMap(cx + i, cy + j) && wet[idx(cx + i, cy + j)]) { near = true; break; }
      if (near) cover[idx(cx, cy)] = 1;
    }
    return cover;
  }
  function buildWater() {
    // On the ground's own grid points (a point every STEP: CELL / 3), with the ground's triangles, so its depth (the water's
    // surface less the ground as drawn) is 0 exactly where the drawn ground comes out of the water; pickY takes the water's
    // surface where it lies over the ground (WCOV, the cells it covers).
    const gw = GW, n = gw.n, sub = CELL / STEP, at = new Map(), ks = [], pos = [], depth = [], index = [];
    const vert = (I, J) => {
      const k = J * n + I;
      let v = at.get(k);
      if (v === undefined) { v = ks.length; at.set(k, v); ks.push(k); pos.push(gw.xs[I], WL, gw.xs[J]); depth.push(WL - gw.ys[k]); }
      return v;
    };
    for (let cy = 0; cy < MAP; cy++) for (let cx = 0; cx < MAP; cx++) {
      if (!WCOV[idx(cx, cy)]) continue;
      for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
        const I = PC + cx * sub + i, J = PC + cy * sub + j, a = vert(I, J), b = vert(I + 1, J), c = vert(I, J + 1), d = vert(I + 1, J + 1);
        if ((I + J) % 2) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
      }
    }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    geo.setAttribute('depth', new T3.Float32BufferAttribute(depth, 1));
    geo.setIndex(index);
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
          float foam = (1.0 - smoothstep(0.2, 2.5, vD)) * smoothstep(0.35, 0.65, f + 0.25 * sin(uT * 1.7 + p.x * 0.07));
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
    mesh.userData.k = Int32Array.from(ks);   // each point's place in the ground's grid (groundDug)
    return mesh;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Bridges: on each deck rectangle (DECKS: the bridge's cells, so the deck drawn is where units drive and taps land), a
  // concrete slab with a worn road and parapets, on steel girders and piers, its abutments down into the channel's banks with
  // wing walls running back into them. Merged into one mesh per material; the sun's shadow map gets a few plain boxes.
  // ---------------------------------------------------------------------------------------------------------------
  function roadTex() {   // the deck's road: concrete gone grey-brown, two worn wheel lanes each way, cracks and patches
    return canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#7a756c'; g.fillRect(0, 0, w, h);
      const img = g.getImageData(0, 0, w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4, v = y / h, nz = (hash(x, y, 5) - 0.5) * 18 + (vnoise(x / 9, y / 9, 6) - 0.5) * 22;
        const lane = Math.max(...[0.2, 0.32, 0.68, 0.8].map((c) => S(1 - Math.abs(v - c) / 0.07))) * (0.75 + 0.5 * vnoise(x / 30, y / 4, 8));
        const edge = S(1 - Math.min(v, 1 - v) / 0.1);   // grime along the parapets
        const d = nz - lane * 24 - edge * 16;
        img.data[k] += d; img.data[k + 1] += d * 0.97; img.data[k + 2] += d * 0.9;
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = 'rgba(40,36,32,0.55)'; g.lineWidth = 1;
      for (let i = 0; i < 9; i++) {   // cracks
        let x = hash(i, 1, 70) * w, y = hash(i, 2, 70) * h; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (hash(i, k, 71) - 0.3) * 22; y += (hash(i, k, 72) - 0.5) * 16; g.lineTo(x, y); }
        g.stroke();
      }
      g.fillStyle = 'rgba(52,50,47,0.5)';   // patched holes
      for (let i = 0; i < 4; i++) g.fillRect(hash(i, 3, 73) * w, hash(i, 4, 73) * h * 0.8, 10 + hash(i, 5, 73) * 18, 6 + hash(i, 6, 73) * 8);
      g.fillStyle = 'rgba(226,214,160,0.7)';   // the middle line, worn
      for (let x = 4; x < w; x += 32) for (let k = 0; k < 18; k++) if (hash(x, k, 74) > 0.25) g.fillRect(x + k, h / 2 - 1, 1, 2);
    }, true);
  }
  const PICKBOX = [];   // every box of the bridges as drawn (s2w: a tap meets them exactly)
  function buildBridges() {
    const grp = new T3.Group();
    PICKBOX.length = 0;
    const conc = new T3.MeshLambertMaterial({ color: srgb('#a29a8e'), map: materials().detail });
    const road = new T3.MeshLambertMaterial({ color: srgb('#ffffff'), map: roadTex() });
    const steel = new T3.MeshLambertMaterial({ color: srgb('#6b4a38') });
    const lists = { conc: [], road: [], steel: [], shadow: [] }, m4 = new T3.Matrix4(), q = new T3.Quaternion(), e3 = new T3.Euler();
    for (const d of DECKS) {
      const along = d.ax === 'x', L = along ? d.x1 - d.x0 : d.y1 - d.y0, Wd = along ? d.y1 - d.y0 : d.x1 - d.x0, hl = L / 2, hw = Wd / 2;
      const cx = (d.x0 + d.x1) / 2, cz = (d.y0 + d.y1) / 2, rot = along ? 0 : -Math.PI / 2;
      // a box in the bridge's own frame (x along the road, z across), turned by ry about y
      const box = (list, w, h, dd, x, y, z, ry = 0) => {
        const g = new T3.BoxGeometry(w, h, dd).toNonIndexed();
        e3.set(0, rot + ry, 0); q.setFromEuler(e3);
        const lx = x * Math.cos(rot) + z * Math.sin(rot), lz = -x * Math.sin(rot) + z * Math.cos(rot);
        if (list !== lists.shadow) PICKBOX.push({ x: cx + lx, y, z: cz + lz, hx: w / 2, hy: h / 2, hz: dd / 2, a: rot + ry });   // (s2w)
        m4.compose(new T3.Vector3(cx + lx, y, cz + lz), q, new T3.Vector3(1, 1, 1));
        g.applyMatrix4(m4); list.push(g);
      };
      const top = DECK - 0.3;   // the slab's top (the road on it is 0.3 thick: its top is the deck, DECK)
      box(lists.conc, L, 3, Wd, 0, top - 1.5, 0);                                    // the slab
      box(lists.road, L, 0.3, Wd - 2 * PARA, 0, DECK - 0.15, 0);                    // the road
      for (const s of [-1, 1]) {
        box(lists.conc, L, PARA_H + 0.3, PARA, 0, top + (PARA_H + 0.3) / 2, s * (hw - PARA / 2));   // parapets (top DECK + PARA_H)
        box(lists.steel, L, 3.4, 1.8, 0, top - 4.7, s * (hw - 7));                     // girders
        box(lists.steel, L, 2.2, 1.4, 0, top - 4.1, s * (hw - 20));
      }
      // piers down to the river's bed
      for (const f of [-0.2, 0.2]) {
        box(lists.conc, 6, DEEP + 4, Wd - 6, f * L, top - 3 - (DEEP + 4) / 2, 0);
        box(lists.conc, 10, 2.4, Wd - 2, f * L, -DEEP + 1.2, 0);
      }
      // abutments under the deck's ends, down the channel's banks, a little wider than the deck (set into the banks), and
      // wing walls angled back into the bank on either side (their tops just under the ground)
      for (const s of [-1, 1]) {
        box(lists.conc, 9, DEEP + 2, Wd, s * (hl - 4.5), top - 3 - (DEEP + 2) / 2 + 1.5, 0);
        for (const t of [-1, 1]) box(lists.conc, 2.8, DEEP, 20, s * (hl - 1.2), -0.4 - DEEP / 2, t * (hw + 12), s * t * 0.32);
      }
      // the sun's shadows: the slab with its parapets and the piers, as plain boxes
      box(lists.shadow, L, PARA_H + 3.3, Wd, 0, top - 3 + (PARA_H + 3.3) / 2, 0);
      for (const f of [-0.2, 0.2]) box(lists.shadow, 6, DEEP, Wd - 6, f * L, top - 3 - DEEP / 2, 0);
    }
    for (const [k, mat] of [['conc', conc], ['road', road], ['steel', steel]]) {
      if (!lists[k].length) continue;
      const o = new T3.Mesh(mergeFlat(lists[k]), mat); o.receiveShadow = true; o.castShadow = false; o.matrixAutoUpdate = false; grp.add(o);
    }
    if (lists.shadow.length) { const o = new T3.Mesh(mergeFlat(lists.shadow), conc); o.castShadow = true; o.layers.set(1); o.matrixAutoUpdate = false; grp.add(o); }
    grp.matrixAutoUpdate = false;
    return grp;
  }
  function mergeFlat(list) {   // non-indexed geometries with position, normal and uv, into one
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); }
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T3.BufferAttribute(nor, 3)); geo.setAttribute('uv', new T3.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    return geo;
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
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), s = new T3.Vector3(), p = new T3.Vector3(), col = new T3.Color();
    // in blocks of 16 x 16 cells, each its own instanced mesh with its own bounds, so blocks off screen are skipped
    const blocks = new Map();
    for (const sp of spots) { const k = Math.floor(sp[0] / (16 * CELL)) + ',' + Math.floor(sp[1] / (16 * CELL)); if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(sp); }
    for (const list of blocks.values()) {
      const trees = new T3.InstancedMesh(tg, tm, list.length);
      list.forEach(([x, y, sc, h], i) => {
        p.set(x, meshY(x, y) - 1, y); q.setFromAxisAngle(new T3.Vector3(0, 1, 0), h * 6.28); s.set(sc, sc * (0.9 + h * 0.3), sc);
        m4.compose(p, q, s); trees.setMatrixAt(i, m4);
        col.setRGB(0.85 + h * 0.3, 0.85 + h * 0.2, 0.8 + (1 - h) * 0.2); trees.setColorAt(i, col);
      });
      trees.castShadow = true; trees.receiveShadow = true;
      trees.computeBoundingSphere(); trees.boundingSphere.radius += 30;
      grp.add(trees);
    }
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
    // stones on the river's banks, down to the waterline (not on the ford, the roads or a deck), and riprap heaped where
    // the bridge's abutments meet the banks
    const stones = [];
    for (let c = 0; c < NCELLS; c++) if (WCOV[c] && G.terr[c] !== 1 && !(G.ford && G.ford[c]) && !isBridgeCell(c)) {
      const cx = cellX(c), cy = cellY(c);
      for (let k = 0; k < 4; k++) {
        const x = (cx + hash(cx, cy, 30 + k)) * CELL, y = (cy + hash(cx, cy, 40 + k)) * CELL, gy = meshY(x, y);
        if (gy > -0.8 || gy < WL - 2.5 || deckOf(x, y) || (G.ford && G.ford[cellOfPos(x, y)]) || hash(cx, cy, 70 + k) < 0.45) continue;
        stones.push([x, y, 1.8 + hash(cx, cy, 50 + k) * 2.4, hash(cx, cy, 60 + k)]);
      }
    }
    for (const d of DECKS) for (let k = 0; k < 28; k++) {
      const along = d.ax === 'x', end = k % 2 ? 1 : 0, side = (k >> 1) % 2 ? 1 : -1, h = hash(k, d.x0, 77), h2 = hash(k, d.y0, 78);
      const a = along ? (end ? d.x1 - 6 - h * 14 : d.x0 + 6 + h * 14) : (end ? d.y1 - 6 - h * 14 : d.y0 + 6 + h * 14);
      const b = side > 0 ? (along ? d.y1 : d.x1) + 1 + h2 * 9 : (along ? d.y0 : d.x0) - 1 - h2 * 9;
      const x = along ? a : b, y = along ? b : a;
      if (meshY(x, y) > 1.5) continue;
      stones.push([x, y, 2.4 + h2 * 3, h]);
    }
    const sm = new T3.MeshLambertMaterial({ color: srgb('#a39684'), flatShading: true, map: materials().detail });
    const st = new T3.InstancedMesh(rg, sm, Math.max(1, stones.length));
    stones.forEach(([x, y, r, h], i) => {
      p.set(x, meshY(x, y) - r * 0.25, y); q.setFromEuler(new T3.Euler(h * 5, h * 11, h * 3)); s.set(r * (1 + h * 0.5), r * (0.55 + h * 0.3), r * (0.8 + h * 0.4));
      m4.compose(p, q, s); st.setMatrixAt(i, m4);
      col.setRGB(0.8 + h * 0.35, 0.8 + h * 0.3, 0.78 + h * 0.3); st.setColorAt(i, col);
    });
    st.count = stones.length; st.castShadow = true; st.receiveShadow = true;
    grp.add(st);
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
    if (d.draw === 'tank' && typeof R3D_MODELS !== 'undefined' && R3D_MODELS[d.type]) {   // a model from Blender (blenderTank)
      blenderTank(o, d, pal, model('T' + key, () => tankHull(pal, d.size)));
      o.pal = pal;
      return o;
    } else if (d.draw === 'tank') {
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
  // A tank modelled in Blender (r3d/models/<type>.js, from tools/blender/htank_game.py): hull, turret and guns, the paint in
  // each side's colours (main, light and dark panels) and the rest in fixed colours, darkened by the ambient occlusion baked
  // in Blender (the ground included: darker where it meets the ground). Sized to the voxel hull's length, so it fills the
  // same footprint; flat-shaded facets.
  const KIND_COL = { track: '#2e2a25', steel: '#605b54', gun: '#2f312c', canvas: '#73694a', white: '#e6e1d6', redtip: '#c4281f' };
  function blenderGeo(type, part, pal, scale) {
    const key = 'B' + type + part + pal.key + scale.toFixed(4);
    let g = geoCache.get(key);
    if (g) return g;
    const M = R3D_MODELS[type], P = M.parts[part], dec = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    const p16 = new Int16Array(dec(P.p).buffer), kind = dec(P.m), ao = dec(P.ao), n = kind.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const cols = M.kinds.map((k) => srgb(k === 'paint' ? pal.main : k === 'paint_light' ? pal.light : k === 'paint_dark' ? pal.dark : KIND_COL[k] || '#777'));
    for (let i = 0; i < n; i++) {
      pos[i * 3] = p16[i * 3] / 100 * scale; pos[i * 3 + 1] = p16[i * 3 + 1] / 100 * scale; pos[i * 3 + 2] = p16[i * 3 + 2] / 100 * scale;
      const c = cols[kind[i]], a = ao[i] / 255, k = 0.42 + 0.58 * a;
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
    }
    g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('color', new T3.BufferAttribute(col, 3));
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    g.__shared = true;
    geoCache.set(key, g);
    return g;
  }
  function blenderTank(o, d, pal, voxHull) {
    const M = R3D_MODELS[d.type];
    if (!M.len) {   // the Blender hull's length (its own units)
      const p16 = new Int16Array(Uint8Array.from(atob(M.parts.hull.p), (c) => c.charCodeAt(0)).buffer);
      let lo = Infinity, hi = -Infinity; for (let i = 0; i < p16.length; i += 3) { lo = Math.min(lo, p16[i]); hi = Math.max(hi, p16[i]); }
      M.len = (hi - lo) / 100;
    }
    const vb = voxGeo('T' + d.type + pal.key, voxHull).boundingBox, scale = (vb.max.x - vb.min.x) / M.len;
    const [px, py, pz] = M.pivot;
    o.body.add(vmesh(blenderGeo(d.type, 'hull', pal, scale)));
    o.turret = new T3.Group(); o.turret.position.set(px * scale, py * scale, pz * scale);
    o.turret.add(vmesh(blenderGeo(d.type, 'turret', pal, scale)));
    o.barrel = new T3.Group(); o.barrel.add(vmesh(blenderGeo(d.type, 'guns', pal, scale))); o.turret.add(o.barrel);
    o.tip.set(16.4 * scale, 1.9 * scale, 0);
    o.tips = d.size && d.size.twin ? [2.6 * scale, -2.6 * scale] : null;   // twin guns: the shots alternate
    o.body.add(o.turret);
    o.h = Math.max(10, 9.5 * scale + 2);
    o.blender = true;
  }
  function infGeo(e, pal, frame) {
    const k = `I${e.type}${pal.key}${frame}`;
    return voxGeo(k, model(k, () => infModel(pal, e.faction, e.type, frame)));
  }
  const shared = {};   // geometries and materials many objects use (never disposed)
  // Structures drawn baked (VOX3.bake): the Power Plant first, the most common structure (r3d/README.md "Structures baked").
  // ?r3dbake=0 draws them as voxels again (to compare).
  // (?r3dbake=all: every structure baked, to measure what that would save)
  const BAKED = new Set(/r3dbake=0/.test(qs) ? [] : /r3dbake=all/.test(qs) ? Object.keys(STRUCTURES) : ['power']);
  const bakeCache = new Map();
  function bakedOf(key, src) {
    let b = bakeCache.get(key);
    if (b) return b;
    const m = VOX3.bake(src), p = VOX3.bake(src, { cell: 4 });
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', new T3.BufferAttribute(m.nor, 3));
    geo.setAttribute('uv', new T3.BufferAttribute(m.uv, 2));
    geo.setIndex(new T3.BufferAttribute(m.idx, 1));
    geo.computeBoundingBox(); geo.computeBoundingSphere(); geo.__shared = true;
    const pg = new T3.BufferGeometry();
    pg.setAttribute('position', new T3.BufferAttribute(p.pos, 3));
    pg.setAttribute('normal', new T3.BufferAttribute(p.nor, 3));
    pg.setAttribute('color', new T3.BufferAttribute(new Float32Array(p.pos.length).fill(0.5), 3));
    pg.setIndex(new T3.BufferAttribute(p.idx, 1));
    pg.computeBoundingBox(); pg.computeBoundingSphere(); pg.__shared = true;
    const tex = new T3.DataTexture(m.tex.data, m.tex.w, m.tex.h, T3.RGBAFormat);
    tex.colorSpace = T3.SRGBColorSpace; tex.magFilter = T3.NearestFilter; tex.minFilter = T3.LinearFilter; tex.generateMipmaps = false;
    tex.flipY = false; tex.needsUpdate = true;
    const mat = new T3.MeshLambertMaterial({ map: tex }); tex.__shared = mat.__shared = true;
    b = { geo, prox: pg, mat, tris: m.tris };
    bakeCache.set(key, b);
    return b;
  }
  function makeBuilding(e) {
    const pal = palOf(e), root = new T3.Group(), body = new T3.Group();
    root.add(body);
    const key = 'S' + e.type + pal.key;
    const src = model(key, () => STRUCTURES[e.type](pal, e.faction));
    // drawn at full detail, but cast into the shadow map by a coarser copy (layer 1: the sun's shadow camera only); a baked
    // type (BAKED) as its heightfield with the voxels' colours in a texture, and a block-heightfield shadow proxy
    let full, prox;
    if (BAKED.has(e.type)) {
      const b = bakedOf(key, src);
      full = new T3.Mesh(b.geo, b.mat); full.receiveShadow = true;
      prox = new T3.Mesh(b.prox, materials().vox);
    } else {
      full = vmesh(voxGeo(key + ':' + Q.strStep, src, { quant: 6, step: Q.strStep }));
      prox = new T3.Mesh(voxGeo(key + ':' + Q.strStep * 2, src, { quant: 6, step: Q.strStep * 2 }), materials().vox);
    }
    full.castShadow = false; body.add(full);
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
    const foot = new T3.Mesh(shared.box || (shared.box = Object.assign(new T3.BoxGeometry(1, 1, 1), { __shared: true })), shared.footMat || (shared.footMat = keep(new T3.MeshLambertMaterial({ color: srgb('#7c766c'), map: materials().detail }))));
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
  // the effects' own random numbers (mulberry32), never Math.random: the battle draws from Math.random, so a change to
  // an effect must not change the battle (a seeded benchmark or a replay plays out the same whatever is drawn)
  let rndS = 0x2545F491;
  const rnd = () => { rndS = (rndS + 0x6D2B79F5) >>> 0; let t = rndS; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
  // A gun's shot: a brief, hard flash at the muzzle (gone in about 0.06 s) with a tongue of fire out along the barrel, a
  // flash of light on the ground, then smoke that hangs at the muzzle and drifts off over two or three seconds.
  // The flash at the muzzle: small and short (about two frames at 30 fps), just ahead of the barrel's end so it does not
  // wash over the turret, with a brief light on the ground; the shell's hit and its hanging dust finish the shot.
  function muzzleFlash(p, dir, big) {
    const k = big ? 1.15 : 0.75, f = 3.5 * k;
    spawn({ x: p.x + dir.x * f, y: p.y + dir.y * f, z: p.z + dir.z * f, s0: 7 * k, s1: 10 * k, life: 0.045, c0: [2.2, 1.85, 1.2], a0: 1, add: true });
    for (let i = 1; i <= 2; i++) spawn({ x: p.x + dir.x * (f + 4 * i * k), y: p.y + dir.y * (f + 4 * i * k), z: p.z + dir.z * (f + 4 * i * k), s0: (6 - i * 1.5) * k, s1: (7.5 - i * 1.8) * k, life: 0.035 + i * 0.008, c0: [2.0, 1.3, 0.5], a0: 0.9, add: true });
    for (let i = 0; i < (big ? 5 : 2); i++) spawn({ x: p.x + dir.x * (f + 2), y: p.y, z: p.z + dir.z * (f + 2), vx: dir.x * (14 + rnd() * 26) + (rnd() - 0.5) * 10, vy: 3 + rnd() * 5, vz: dir.z * (14 + rnd() * 26) + (rnd() - 0.5) * 10,
      drag: 2.2, s0: 4 * k, s1: (13 + rnd() * 7) * k, life: (big ? 1.6 : 1) + rnd(), c0: [0.72, 0.7, 0.66], c1: [0.55, 0.53, 0.5], a0: big ? 0.42 : 0.35, t: -0.03 - rnd() * 0.05 });
    if (big) flashLight(p.x + dir.x * (f + 4), p.y + 1, p.z + dir.z * (f + 4), 0.8, 30, 0.1);
  }
  // A shell's hit, unlike a blast: a white flash, sparks, earth thrown up (or, on armour, sparks and a black puff), then
  // dust that hangs over the spot for a few seconds.
  function impactFx(x, y, z, onArmour) {
    spawn({ x, y: y + 2, z, s0: 9, s1: 17, life: 0.07, c0: [2.6, 2.3, 1.8], a0: 1, add: true });
    spawn({ x, y: y + 3, z, s0: 5, s1: 11, life: 0.22, c0: FIRE[0], c1: FIRE[2], cK: 1.5, a0: 0.9, add: true });
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.28, sp = 30 + rnd() * 60;
      spawn({ x, y: y + 2, z, vx: Math.cos(a) * sp, vy: 25 + rnd() * 55, vz: Math.sin(a) * sp, grav: 220, floor: y - 3, s0: 1.4, s1: 0.6, life: 0.28 + rnd() * 0.2, c0: [2.2, 1.6, 0.8], a0: 1, add: true });
    }
    if (onArmour) {
      for (let i = 0; i < 3; i++) spawn({ x: x + (rnd() - 0.5) * 4, y: y + 3, z: z + (rnd() - 0.5) * 4, vx: (rnd() - 0.5) * 8, vy: 9 + rnd() * 8, vz: (rnd() - 0.5) * 8, drag: 0.9,
        s0: 5, s1: 16 + rnd() * 8, life: 1.6 + rnd() * 1.2, c0: [0.13, 0.12, 0.11], c1: [0.36, 0.34, 0.32], a0: 0.7, t: 0.05 });
      flashLight(x, y + 6, z, 0.9, 40);
      return;
    }
    for (let i = 0; i < 7; i++) {   // clods of earth
      const a = rnd() * 6.28, sp = 14 + rnd() * 30;
      spawn({ x, y: y + 1, z, vx: Math.cos(a) * sp, vy: 45 + rnd() * 50, vz: Math.sin(a) * sp, grav: 180, floor: y - 1, drag: 0.3, s0: 1.8, s1: 1.4, life: 0.8 + rnd() * 0.5, c0: [0.24, 0.17, 0.11], a0: 1, a1: 1, fixed: true });
    }
    for (let i = 0; i < 4; i++) spawn({ x: x + (rnd() - 0.5) * 3, y: y + 2, z: z + (rnd() - 0.5) * 3, vx: (rnd() - 0.5) * 10, vy: 26 + rnd() * 22, vz: (rnd() - 0.5) * 10, drag: 3,   // the spray of earth
      s0: 4, s1: 12, life: 0.7 + rnd() * 0.3, c0: [0.42, 0.3, 0.2], a0: 0.8 });
    for (let i = 0; i < 6; i++) {   // the dust that hangs there afterwards, drifting and spreading as it thins
      const a = rnd() * 6.28, sp = 5 + rnd() * 10;
      spawn({ x, y: y + 2, z, vx: Math.cos(a) * sp, vy: 2.5 + rnd() * 4.5, vz: Math.sin(a) * sp, drag: 1.0, s0: 7, s1: 26 + rnd() * 14, life: 3.2 + rnd() * 2, c0: [0.6, 0.47, 0.35], c1: [0.66, 0.58, 0.48], a0: 0.4, t: 0.08 + rnd() * 0.14 });
    }
    flashLight(x, y + 6, z, 1, 45);
  }
  function dust(x, y, z, k, wet) {
    if (wet) spawn({ x, y: WL + 0.5, z, vx: (rnd() - 0.5) * 10, vy: 6 + rnd() * 6, vz: (rnd() - 0.5) * 10, drag: 2.5, s0: 3, s1: 9, life: 0.6, c0: [0.85, 0.88, 0.85], a0: 0.6 * k });
    else spawn({ x, y: y + 1.5, z, vx: (rnd() - 0.5) * 8, vy: 3 + rnd() * 5, vz: (rnd() - 0.5) * 8, drag: 1.6, s0: 4, s1: 14 + rnd() * 6, life: 1.1 + rnd() * 0.7, c0: [0.66, 0.5, 0.36], a0: 0.32 * k });
  }
  // a few short-lived lights for blasts and big guns
  const LIGHTS = [];
  function flashLight(x, y, z, power, range, life) {
    let l = LIGHTS.find((o) => o.t >= o.life) || LIGHTS.reduce((a, b) => (a && a.t / a.life > b.t / b.life ? a : b), null);
    if (!l) return;
    l.t = 0; l.life = life || 0.22; l.p = power; l.light.position.set(x, y, z); l.light.distance = range;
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
    if (world) { scene.remove(world.root); world.disposed = disposeWorld(world.root); }
    SCORCH.length = 0; parts.length = 0; dugQ.length = 0;
    GW = null; WCOV = null;
    buildDecks();
    buildApproaches();
    buildHeights();
    WCOV = waterCover();
    const root = new T3.Group();
    const ground = buildGround();
    root.add(ground.mesh); root.add(ground.shroud);
    const water = buildWater();
    root.add(water);
    const bridges = buildBridges();
    root.add(bridges);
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
    const units = new T3.Group(); root.add(units);   // the batched units and structures (batchUnits)
    scene.add(root);
    const walls = new T3.Group(); root.add(walls);   // walls and gates (syncWalls)
    world = { G, root, units, walls, wallSig: '', gateOpen: new Map(), batches: new Map(), ground, water, bridges, scen, bbAdd, bbAlpha, str, blobs, rings, ghost, objs: new Map(), wrecks: [], later: [], seenFx: new WeakSet(), shots: new WeakMap(), ghostKey: '' };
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
  // The camera exactly as the last frame was drawn (screen shake included), and the view it was drawn for: a tap on that
  // frame is read through it. (If ui.js has moved the view since, the camera is placed again, holding its height.)
  const drawn = { cam: null, x: NaN, y: NaN, z: NaN, W: 0, H: 0 };
  let shakeOff = 0;   // how far the screen shake moved the camera for the frame drawn last
  function s2w(sx, sy, cam, W, H) {
    if (!world) return null;
    let c = camera;
    if (drawn.cam && cam.x === drawn.x && cam.y === drawn.y && cam.z === drawn.z && W === drawn.W && H === drawn.H) c = drawn.cam;
    else placeCamera(cam, W, H, 'hold');   // (a tap must not advance the camera's easing)
    _ray.setFromCamera(new T3.Vector2(sx / W * 2 - 1, 1 - sy / H * 2), c);
    const o = _ray.ray.origin, d = _ray.ray.direction;
    // The first thing drawn along the ray: the ground's triangles, the bridges' boxes, the water where it shows.
    // Land or water, for a tap: the water's surface (WL) is drawn over every square of a water-covered cell (WCOV), on the
    // ground's own triangles, and shows exactly where the drawn ground lies below it (depth WL - meshY > 0; the depth test
    // hides it elsewhere). So a tap lands on the water wherever the drawn depth there is above 0, and on the ground
    // otherwise. Shallow water and foam count as water: foam is only colour on that same surface (it covers depths 0 to
    // 2.5), and the faint shallows are still the surface on screen. A crater dug at the shore makes the new hollow water
    // (its depth is updated, groundDug), and filling it makes it land again. The battle's own idea of land (the ford is
    // passable ground) is unchanged: this decides only which drawn surface a tap's ray meets, so the point under it.
    let t = rayGround(o, d), water = false;
    for (const b of PICKBOX) t = Math.min(t, rayBox(o, d, b));
    if (d.y < 0) {
      const tw = (WL - o.y) / d.y, x = o.x + d.x * tw, y = o.z + d.z * tw;
      if (tw < t && inside(x, y) && WCOV[cellOfPos(x, y)] && meshY(x, y) < WL) { t = tw; water = true; }
    }
    // Nothing drawn under the tap (past the rim, the sky): where the ray meets the map's base level, marked off the map
    if (t === Infinity) { const k = d.y < 0 ? -o.y / d.y : 1e4; return { x: o.x + d.x * k, y: o.z + d.z * k, off: true }; }
    // On the decorative rim's triangles: a real point, but outside the playable map (ui.js resolveTap gives no order there)
    const px = o.x + d.x * t, py = o.z + d.z * t;
    if (!inside(px, py)) return { x: px, y: py, off: true };
    return water ? { x: px, y: py, water } : { x: px, y: py };
  }
  function rayTri(o, d, ax, ay, az, bx, by, bz, cx, cy, cz) {   // Moller-Trumbore; Infinity if missed
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return Infinity;
    const inv = 1 / det, tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) * inv;
    if (u < -1e-7 || u > 1 + 1e-7) return Infinity;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
    if (v < -1e-7 || u + v > 1 + 1e-7) return Infinity;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return t >= 0 ? t : Infinity;
  }
  // The ray against every drawn triangle of the ground, the decorative rim included: square by square along its path (a grid
  // walk over the grid's own coordinates, STEP inside the map and RS over the rim), from where it comes down under the
  // highest ground to where it is under the lowest. Returns the distance along the ray, Infinity if it meets none.
  function rayGround(o, d) {
    if (!GW || d.y >= 0) return Infinity;
    if (!GW.lo) { let lo = Infinity, hi = -Infinity; for (const v of GW.ys) { lo = Math.min(lo, v); hi = Math.max(hi, v); } GW.lo = lo; GW.hi = hi; }
    const n = GW.n, Y = GW.ys, xs = GW.xs, X0 = xs[0], X1 = xs[n - 1];
    let t0 = Math.max(0, (GW.hi + 1 - o.y) / d.y), t1 = (GW.lo - 1 - o.y) / d.y;
    // (clip to the grid's square)
    for (const [p, q] of [[o.x, d.x], [o.z, d.z]]) {
      if (Math.abs(q) < 1e-12) { if (p < X0 || p > X1) return Infinity; continue; }
      let ta = (X0 - p) / q, tb = (X1 - p) / q;
      if (ta > tb) { const z = ta; ta = tb; tb = z; }
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 > t1) return Infinity;
    const cellAt = (v) => { let lo = 0, hi = n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (xs[m] <= v) lo = m; else hi = m - 1; } return lo; };
    const ts = t0 + 1e-6 * Math.max(1, t1 - t0);
    let I = cellAt(o.x + d.x * ts), J = cellAt(o.z + d.z * ts);
    const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1;
    const nextX = () => (d.x ? ((si > 0 ? xs[I + 1] : xs[I]) - o.x) / d.x : Infinity);
    const nextZ = () => (d.z ? ((sj > 0 ? xs[J + 1] : xs[J]) - o.z) / d.z : Infinity);
    let tx = nextX(), tz = nextZ(), tc = t0;
    for (let it = 0; it < 8000 && tc <= t1; it++) {
      const k = J * n + I, x0 = xs[I], x1 = xs[I + 1], z0 = xs[J], z1 = xs[J + 1];
      const a = Y[k], b = Y[k + 1], c = Y[k + n], e = Y[k + n + 1];
      let t;
      if ((I + J) % 2) t = Math.min(rayTri(o, d, x0, a, z0, x0, c, z1, x1, b, z0), rayTri(o, d, x1, b, z0, x0, c, z1, x1, e, z1));
      else t = Math.min(rayTri(o, d, x0, a, z0, x0, c, z1, x1, e, z1), rayTri(o, d, x0, a, z0, x1, e, z1, x1, b, z0));
      if (t < Infinity) return t;
      if (tx < tz) { tc = tx; I += si; if (I < 0 || I > n - 2) return Infinity; tx = nextX(); }
      else { tc = tz; J += sj; if (J < 0 || J > n - 2) return Infinity; tz = nextZ(); }
    }
    return Infinity;
  }
  function rayBox(o, d, b) {   // a box turned by b.a about the up axis; Infinity if missed
    const c = Math.cos(b.a), s = Math.sin(b.a), ox = o.x - b.x, oz = o.z - b.z;
    // into the box's own frame (three.js turns by +a about y: x' = x cos a + z sin a, z' = -x sin a + z cos a; this undoes it)
    const lo = [ox * c - oz * s, o.y - b.y, ox * s + oz * c], ld = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], hs = [b.hx, b.hy, b.hz];
    let tn = -Infinity, tf = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(ld[k]) < 1e-12) { if (Math.abs(lo[k]) > hs[k]) return Infinity; continue; }
      let ta = (-hs[k] - lo[k]) / ld[k], tb = (hs[k] - lo[k]) / ld[k];
      if (ta > tb) { const q = ta; ta = tb; tb = q; }
      tn = Math.max(tn, ta); tf = Math.min(tf, tb);
      if (tn > tf) return Infinity;
    }
    return tf < 0 ? Infinity : Math.max(0, tn);
  }
  // A unit's spot on the view plane, raised by h (ui.js unitSpot), and a structure's box there (ui.js bldBox).
  function unitSpot(e, h) {
    const y = unitBaseY(e) + (h || 0) + (e.cls === 'inf' ? 4 : 5);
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
      const owner = e.team + '/' + e.faction;
      if (o && o.owner !== owner) { objs.delete(e.id); o = null; }   // captured: rebuild in the new owner's colours and faction model
      if (!o) {
        try { o = e.kind === 'bld' ? makeBuilding(e) : makeUnit(e); } catch (err) { console.warn('r3d model', e.type, err); continue; }
        o.owner = owner; o.shots = e.shots || 0; o.recoil = 0; o.tilt = new T3.Quaternion(); o.px = e.x; o.py = e.y; o.dustT = 0;
        o.rad = e.kind === 'bld' ? Math.max(e.w, e.h) * CELL * 0.75 + o.h : (o.len || 16) + 10;
        objs.set(e.id, o);   // (a rig, not in the scene: batchUnits draws its meshes)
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
      else if (e.kind === 'bld' && nBlob < 600 && !e.def.wall) {   // under a structure too: dark where it meets the ground
        m4.makeScale(e.w * CELL * 1.25, 1, e.h * CELL * 1.25).setPosition((e.cx + e.w / 2) * CELL, o.root.position.y + 0.35, (e.cy + e.h / 2) * CELL);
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
      const e = o.e;
      if (!e.alive && e.hp <= 0) death(o, e);
    }
    blobs.count = nBlob; blobs.instanceMatrix.needsUpdate = true;
    rings.count = nRing; rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    stats.units = objs.size;
  }
  // Units and structures are drawn batched: every mesh of every rig on screen (or just off it, for shadows) goes into one
  // instanced mesh per geometry and material (a type's hull in one side's colours, its turret, ...), its place copied from
  // the rig, so each part still moves and turns on its own. A few dozen draw calls however big the battle.
  const _frus = new T3.Frustum(), _sph = new T3.Sphere(), _pm = new T3.Matrix4();
  function batchUnits() {
    const B = world.batches;
    for (const b of B.values()) b.n = 0;
    _frus.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let drawn = 0;
    for (const o of world.objs.values()) {
      _sph.center.copy(o.root.position); _sph.radius = o.rad + 60;   // (60: a shadow falling into view from just off it)
      o.inView = _frus.intersectsSphere(_sph);
      if (!o.inView) continue;
      drawn++;
      if (!o.meshes) { o.meshes = []; o.root.traverse((m) => { if (m.isMesh) o.meshes.push(m); }); }
      for (const m of o.meshes) {
        const key = m.geometry.id + '|' + m.material.id + '|' + m.layers.mask + '|' + (m.castShadow ? 1 : 0);
        let b = B.get(key);
        if (!b || b.n >= b.cap) b = growBatch(B, key, m, b);
        m.matrixWorld.toArray(b.im.instanceMatrix.array, b.n * 16);
        b.n++;
      }
    }
    for (const b of B.values()) { b.im.count = b.n; b.im.visible = b.n > 0; if (b.n) b.im.instanceMatrix.needsUpdate = true; }
    stats.batches = B.size; stats.drawnUnits = drawn;
  }
  function growBatch(B, key, m, old) {
    const cap = old ? old.cap * 2 : 8, im = new T3.InstancedMesh(m.geometry, m.material, cap);
    im.instanceMatrix.setUsage(T3.DynamicDrawUsage);
    im.castShadow = m.castShadow; im.receiveShadow = m.receiveShadow; im.layers.mask = m.layers.mask; im.frustumCulled = false; im.matrixAutoUpdate = false;
    if (old) { im.instanceMatrix.array.set(old.im.instanceMatrix.array); world.units.remove(old.im); old.im.dispose(); }
    world.units.add(im);
    const b = { im, cap, n: old ? old.n : 0 };
    B.set(key, b);
    return b;
  }
  // The height a unit is drawn at (an aircraft in flight over the water's surface or the ground); picking uses the same
  // (a ship floats at the water's surface, its keel a little under it; a submerged submarine just below it; never on the
  // riverbed or a bridge's deck)
  const NAVAL_DRAFT = 1.5, SUB_DEPTH = 11;   // (a submerged Submarine: the tip of its tower just shows)
  function unitBaseY(e) {
    if (e.def && e.def.naval) return WL - (e.def.sub && !e.exposed ? SUB_DEPTH : NAVAL_DRAFT);
    const gy = unitY(e.x, e.y);
    return e.cls === 'air' && isAirborne(e) ? Math.max(gy, WL) + (e.alt || 0) * 1.4 : gy;
  }
  function syncUnit(o, e, dt) {
    const air = e.cls === 'air' && isAirborne(e);
    const gy = unitY(e.x, e.y);
    o.root.position.set(e.x, unitBaseY(e), e.y);
    // yaw, then lean with the ground under the vehicle (eased)
    const yaw = -(e.face || 0);
    if (e.def && e.def.naval) {   // level on the water, rocking a little
      const t = (G.t || 0) + (e.id || 0) * 1.7;
      o.root.rotation.set(Math.sin(t * 1.3) * 0.025, yaw, Math.sin(t * 0.9) * 0.02, 'YXZ');
    } else if (!air && e.cls !== 'inf') {
      const L = o.len * 0.45, c = Math.cos(e.face || 0), s = Math.sin(e.face || 0);
      // (on a deck, a corner over its edge stays on the deck: the parapets hold the hull level)
      const onDeck = !!deckOf(e.x, e.y), uy = (x, y) => (onDeck && !deckOf(x, y) ? DECK : unitY(x, y));
      const f = uy(e.x + c * L, e.y + s * L), b = uy(e.x - c * L, e.y - s * L), l = uy(e.x + s * L * 0.8, e.y - c * L * 0.8), r = uy(e.x - s * L * 0.8, e.y + c * L * 0.8);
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
      o.shots = e.shots || 0; o.recoilT = 0;
      o.root.updateMatrixWorld();
      fireFx(o, e);
    }
    // the shot: the gun snaps back at once and runs out again over about 0.4 s; the hull rocks back on its suspension
    if (o.recoilT !== undefined && o.recoilT < 1.2) {
      o.recoilT += dt;
      const t = o.recoilT, k = t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) / 0.11);
      if (o.barrel) o.barrel.position.x = -k * (e.def.size && e.def.size.heavy ? 3.4 : 2.6);
      if (o.turret && !o.blender) o.turret.position.x = -k * 0.7;
      if (e.cls !== 'inf' && !air) o.body.rotation.z = Math.sin(t * 17) * Math.exp(-t * 5.5) * 0.045;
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
        const c = cellOfPos(e.x, e.y), wet = G.ford && G.ford[c], deck = !!deckOf(e.x, e.y);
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
    _p.copy(o.tip);
    if (o.tips) _p.z = o.tips[(o.shots || 0) % 2];   // twin guns: each in turn
    src.localToWorld(_p);
    _d.set(1, 0, 0).applyQuaternion((o.turret || o.body).getWorldQuaternion(_q2)).normalize();
    const big = w.proj === 'shell' || w.proj === 'artyshell';
    muzzleFlash(_p, _d, big);
    if (big && e.cls !== 'inf') {   // the blast kicks dust off the ground under the muzzle and round the hull
      const gx = _p.x - _d.x * 2, gz = _p.z - _d.z * 2, gy = unitY(gx, gz);
      for (let i = 0; i < 7; i++) {
        const a = Math.atan2(_d.z, _d.x) + (rnd() - 0.5) * 2.6, sp = 18 + rnd() * 26;
        spawn({ x: gx, y: gy + 1.5, z: gz, vx: Math.cos(a) * sp, vy: 2 + rnd() * 4, vz: Math.sin(a) * sp, drag: 2.4, s0: 4, s1: 15 + rnd() * 8, life: 1.3 + rnd() * 1.1, c0: [0.66, 0.52, 0.38], a0: 0.34 });
      }
    }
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
      const t = performance.now();   // (a chain of blasts, 110 ms apart; drawn from draw's queue, never a timer: see draw)
      for (let i = 0; i < 4 + s * 2; i++) world.later.push([t + i * 110, () => explosion((e.cx + rnd() * e.w) * CELL, y + rnd() * o.h * 0.6, (e.cy + rnd() * e.h) * CELL, 12 + rnd() * 8)]);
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
          if (!seen.has(fx)) {
            seen.add(fx);
            if ((fx.size || 8) <= 7 && !fx.debris) impactFx(fx.x, gh(fx.x, fx.y) + lift, fx.y, lift > 0);   // a shell's hit (world.js impact)
            else explosion(fx.x, gh(fx.x, fx.y) + lift, fx.y, fx.size || 8, { scorch: !lift });
          }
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
    // shells, rockets, artillery in flight: a hot core and a short trail behind it. A direct shot's height runs in a
    // straight line from the gun to its target (its height over that line, projH, as the battle has it), never the ground
    // under it: over the river that is the riverbed. A ship fires from the water's surface; a torpedo runs just under it.
    const shotBase = (e, x, y) => !e || e.kind !== 'unit' ? unitY(x, y)
      : e.def.naval ? WL - (e.def.sub && !e.exposed ? SUB_DEPTH : 0)
      : e.cls === 'air' && isAirborne(e) ? Math.max(unitY(x, y), WL) : unitY(x, y);
    for (const p of G.projectiles) {
      if (p.delay > 0) continue;
      let gx, gy, h;
      if (p.kind === 'lob' || p.kind === 'grenade') { gx = p.gx === undefined ? p.x : p.gx; gy = p.gy === undefined ? p.y : p.gy; h = gy - p.y; }
      else if (p.kind === 'bomb') { gx = p.tx; gy = p.ty; h = p.ty - p.y; }
      else { h = projH(p); gx = p.x; gy = p.y + h; }
      if (!(gy >= 0) || !(gx >= 0)) continue;
      let base = unitY(gx, gy);
      if (p.x0 !== undefined && p.kind !== 'lob' && p.kind !== 'grenade' && p.kind !== 'bomb') {
        const t = p.target && p.target.alive !== false ? p.target : null, sx = p.x0, sy = p.y0 + (p.h0 || 0);
        const d0 = Math.hypot(gx - sx, gy - sy), d1 = t ? Math.hypot(t.x - gx, t.y - gy) : 0, k = d0 + d1 > 0 ? d0 / (d0 + d1) : 1;
        base = shotBase(p.from, sx, sy) * (1 - k) + (t ? shotBase(t, t.x, t.y) : unitY(gx, gy)) * k;
      }
      const y = p.kind === 'torpedo' ? WL - 1.2 : base + h * (p.kind === 'lob' ? 1.6 : 1) + 4;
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
    // a line of wall being dragged out (ui.js): the cells it would take, green where a piece can stand
    let wcells = null;
    if (pl && pl.wall && WALLS[pl.wall] && pl.ax !== undefined) {
      const team = G.teams[G.me], blds = buildingsOf(team.id);
      wcells = wallLine(pl.wall, pl.ax, pl.ay, pl.bx, pl.by).map((c) => [c, WALLS[pl.wall].gate ? gateCellOk(team, c, blds) : wallOk(team, c, blds)]);
    }
    const key = wcells ? 'w' + wcells.map(([c, ok]) => c + (ok ? '+' : '-')).join(',')
      : pl && pl.type && BUILD_DEFS[pl.type] && pl.cx !== undefined ? `${pl.type}:${pl.cx}:${pl.cy}:${pl.ok}` : '';
    if (key === world.ghostKey) return;
    world.ghostKey = key;
    while (g.children.length) g.remove(g.children[0]);
    if (!key) return;
    if (!ghostMat.ok) {
      ghostMat.ok = keep(new T3.MeshBasicMaterial({ color: srgb('#4cff6a'), transparent: true, opacity: 0.4, depthWrite: false }));
      ghostMat.bad = keep(new T3.MeshBasicMaterial({ color: srgb('#ff4a3a'), transparent: true, opacity: 0.45, depthWrite: false }));
    }
    const cellQ = (x, y, ok) => {
      const q = new T3.Mesh(shared.cellQuad || (shared.cellQuad = Object.assign(new T3.PlaneGeometry(CELL - 2, CELL - 2).rotateX(-Math.PI / 2), { __shared: true })), ok ? ghostMat.ok : ghostMat.bad);
      q.position.set(x, pickY(x, y) + 0.7, y); g.add(q);
    };
    if (wcells) { for (const [c, ok] of wcells) cellQ((cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL, ok); return; }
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
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) cellQ((pl.cx + i + 0.5) * CELL, (pl.cy + j + 0.5) * CELL, pl.ok);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Walls and gates (world.js placeWalls: G.wall, G.wallTeam, G.wallHp; not entities): a post in each cell and a length of
  // wall to each neighbour it joins (as ui.js's mask: the four sides, and corners where no side joins), boxes in one
  // instanced mesh coloured per box. A gate: posts at its ends, and a barrier in its owner's colour that sinks while one of
  // its side is beside it. Rebuilt only when what shows changes (a piece built, hurt, destroyed, uncovered, a gate moving).
  // ---------------------------------------------------------------------------------------------------------------
  const WALL_LOOK = { 1: ['#b5a27a', 9, 10], 2: ['#55504a', 6, 2.2], 3: ['#a8a69e', 15, 8] };   // colour, height, thickness
  const _wc = new T3.Color(), _wm = new T3.Matrix4(), _wq = new T3.Quaternion(), _ws = new T3.Vector3(), _wp = new T3.Vector3();
  function syncWalls(dt) {
    if (!G.wall || (!G.wallN && !world.wallSig)) return;
    const near = (cs, t) => {   // one of the gate's side beside it (as ui.js)
      const xs = cs.map(cellX), ys = cs.map(cellY);
      const x0 = Math.min(...xs) * CELL - 22, y0 = Math.min(...ys) * CELL - 22, x1 = (Math.max(...xs) + 1) * CELL + 22, y1 = (Math.max(...ys) + 1) * CELL + 22;
      return G.entities.some((e) => e.alive && e.kind === 'unit' && !isAirborne(e) && e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1 && alliedSides(e.team, t));
    };
    const shown = [];
    let sig = '';
    if (G.wallN) for (let c = 0; c < NCELLS; c++) {
      const id = G.wall[c];
      if (!id || !G.seen[c]) continue;
      const d = WALL_BY_ID[id];
      let open = 0;
      if (d.gate && id !== 6) {
        const want = near(gateCells(c), G.wallTeam[c]) ? 1 : 0;
        const v0 = world.gateOpen.get(c) || 0, v = want > v0 ? Math.min(1, v0 + dt / 0.35) : Math.max(0, v0 - dt / 0.35);
        world.gateOpen.set(c, v); open = Math.round(v * 6) / 6;
      }
      const hurt = G.wallHp[c] < d.hp / 2;
      shown.push([c, id, open, hurt]);
      sig += c + ':' + id + ':' + G.wallTeam[c] + ':' + open + (hurt ? 'h' : '') + ',';
    }
    if (sig === world.wallSig) return;
    world.wallSig = sig;
    const g = world.walls;
    while (g.children.length) { const m = g.children[0]; g.remove(m); m.dispose && m.dispose(); }
    if (!shown.length) return;
    const boxes = [];   // [x, y (base), z, length, height, thickness, angle, colour]
    const at = (c) => [(cellX(c) + 0.5) * CELL, (cellY(c) + 0.5) * CELL];
    const isWall = (x, y) => inMap(x, y) && G.wall[idx(x, y)] > 0;
    for (const [c, id, open, hurt] of shown) {
      const d = WALL_BY_ID[id], cx = cellX(c), cy = cellY(c), [x, y] = at(c), tm = G.teams[G.wallTeam[c]];
      const k = hurt ? 0.65 : 1, base = unitY(x, y);
      if (d.gate) {
        const team = tm ? tm.pal.main : '#888';
        if (id === 6) { boxes.push([x, base, y, 8, 18, 8, 0, '#d8b024', k]); continue; }
        // the barrier across the gate's middle cell, along its line, sinking as it opens
        // (three.js turns +a about y from +x toward -z, the battle's -y: 7 steps +x +y, 8 steps -x +y; world.js gateStep)
        const ang = id === 4 ? 0 : id === 5 ? Math.PI / 2 : id === 7 ? -Math.PI / 4 : Math.PI / 4, len = id >= 7 ? CELL * 1.41 + 4 : CELL + 4;
        boxes.push([x, base - open * 9, y, len, 10, 5, ang, team, k]);
        boxes.push([x, base - open * 9 + 10, y, len, 1.6, 5.4, ang, '#d8b024', k]);
        continue;
      }
      const [col, h, th] = WALL_LOOK[id] || WALL_LOOK[3];
      boxes.push([x, base, y, th + 1, h + (id === 2 ? 1.5 : 0.8), th + 1, 0, col, k]);   // the post
      // lengths of wall to the east, south, south-east and south-west neighbours (each pair once), corners only where no side joins
      // (and to a gate's end on any side: the gate draws no wall of its own)
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!isWall(nx, ny)) continue;
        const nid = G.wall[idx(nx, ny)], nd = WALL_BY_ID[nid];
        if ((dy < 0 || (dy === 0 && dx < 0)) && nid !== 6) continue;
        if (dx && dy && (isWall(nx, cy) || isWall(cx, ny))) continue;
        if (nd.gate && nid !== 6 && !(dx && dy && gateDiag(idx(nx, ny)) === dx * dy) && (dx && dy)) continue;
        const [x2, y2] = at(idx(nx, ny)), mx = (x + x2) / 2, my = (y + y2) / 2, len = Math.hypot(x2 - x, y2 - y);
        const b2 = Math.min(base, unitY(x2, y2));
        boxes.push([mx, b2, my, len, h + Math.abs(base - unitY(x2, y2)) * 0.5, th, Math.atan2(-(y2 - y), x2 - x), col, k]);
      }
    }
    const geo = shared.wallBox || (shared.wallBox = Object.assign(new T3.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), { __shared: true }));
    const mat = shared.wallMat || (shared.wallMat = keep(new T3.MeshLambertMaterial({ color: 0xffffff, map: materials().detail })));
    const im = new T3.InstancedMesh(geo, mat, boxes.length);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    boxes.forEach(([x, y, z, l, h, t, a, col, k], i) => {
      _wq.setFromAxisAngle(up, a); _ws.set(l, h + 4, t); _wp.set(x, y - 4, z);   // (sunk 4 into the ground, for slopes)
      im.setMatrixAt(i, _wm.compose(_wp, _wq, _ws));
      im.setColorAt(i, _wc.set(srgb(col)).multiplyScalar(k));
    });
    g.add(im);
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
    placeMarks(ctx);
    if (STATS_ON) statsBox(ctx, st);
  }
  // A power's target, a guard order's reach or a rally point being placed (G.place; ui.js drawPlacement does this in 2D):
  // drawn on the overlay, each point projected from the drawn ground (or the water's surface) so it lies on what is seen
  function placeMarks(ctx) {
    const p = G.place;
    world.placeMark = null;
    if (!p || p.x === undefined || !(p.rally || p.power || p.guard)) return;
    const S = (x, z, lift = 0.6) => toScreen(x, Math.max(pickY(x, z), WL) + lift, z);
    const line = (pts) => { ctx.beginPath(); pts.forEach(([x, z], i) => { const [sx, sy] = S(x, z); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.stroke(); };
    const seg = (ax, az, bx, bz, n) => Array.from({ length: n + 1 }, (_, i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    ctx.lineWidth = 1.5;
    if (p.rally) {
      const b = p.rally, ex = cellX(b.exitCell) * CELL + CELL / 2, ey = cellY(b.exitCell) * CELL + CELL / 2;
      ctx.strokeStyle = 'rgba(94,224,96,0.9)'; ctx.setLineDash([5, 4]);
      line(seg(ex, ey, p.x, p.y, Math.max(2, Math.ceil(Math.hypot(p.x - ex, p.y - ey) / 12)))); ctx.setLineDash([]);
      const [fx, fy] = S(p.x, p.y, 0);
      ctx.fillStyle = '#5ee060'; ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx, fy - 14); ctx.lineTo(fx + 8, fy - 11); ctx.lineTo(fx, fy - 8); ctx.fill();
      world.placeMark = { kind: 'rally', at: [fx, fy] };
      return;
    }
    const r = p.guard ? Math.max(...p.guard.filter((u) => u.alive).map(guardReach), CELL) : p.power === 'spy' ? POWERS.spy.reveal * CELL : p.power === 'cas' ? POWERS.cas.r : p.power === 'para' || p.power === 'assault' ? 40 : 60;
    ctx.strokeStyle = p.guard ? '#5ee060' : '#ff5a4a';
    ctx.setLineDash([6, 4]);
    const circ = Array.from({ length: 65 }, (_, i) => [p.x + Math.cos(i / 64 * 6.2832) * r, p.y + Math.sin(i / 64 * 6.2832) * r]);
    line(circ);
    ctx.setLineDash([]);
    line(seg(p.x - 10, p.y, p.x + 10, p.y, 4)); line(seg(p.x, p.y - 10, p.x, p.y + 10, 4));
    world.placeMark = { kind: p.guard ? 'guard' : p.power, r, at: S(p.x, p.y, 0).slice(0, 2), pts: circ.map(([x, z]) => S(x, z).slice(0, 2)) };
  }
  const STATS_ON = /r3dstats/.test(qs);
  // frame intervals over the last 2 s (paused battles, hidden tabs and hitches over 250 ms are left out)
  // The governor. Every 2 s (20 frames at least) it looks at the frames since:
  //  - slow (under 28 fps on average): one step down: render scale -0.1 to 0.6, then the shadow map halved to 512, then no
  //    shadow map (the contact shadows stay), then fewer particles. Each step is kept on a stack, to be undone in reverse.
  //  - headroom: either well over 30 fps (over 52: a 60 Hz screen with time to spare), or, at a 30 fps cap (a phone in low
  //    power mode, a 30 Hz display), frames on time (under 3% of them over 36 ms) with the draw's own work under 45% of the
  //    frame. After `wait` such windows in a row (3 at first: 6 s) the last step down is undone.
  //  - a step up that is followed within two windows by a slow one was a failed try: it is stepped down again and the
  //    wait before the next try triples (up to 150 windows: 5 minutes), so a scene that is just too heavy for a tier does not
  //    bounce between it and the one below. A try that holds halves the wait again (to 3).
  const gov = { n: 0, sum: 0, t0: 0, miss: 0, busy: 0, good: 0, level: 0, wait: 3, trial: 0, steps: [], log: [] };
  function govStepDown() {
    if (Q.scale > 0.61) { gov.steps.push(['scale', Q.scale]); Q.scale = Math.max(0.6, +(Q.scale - 0.1).toFixed(2)); }
    else if (Q.shadow > 512) { gov.steps.push(['shadow', Q.shadow]); setShadow(Q.shadow >> 1); }
    else if (Q.shadow) { gov.steps.push(['shadow', Q.shadow]); setShadow(0); }   // no shadow map at all: the contact shadows under units and structures stay
    else if (Q.parts > 600) { gov.steps.push(['parts', Q.parts]); Q.parts = Math.max(600, Math.round(Q.parts * 0.7)); }
    else return false;
    gov.level++;
    return true;
  }
  function govStepUp() {
    const st = gov.steps.pop();
    if (!st) return false;
    if (st[0] === 'scale') Q.scale = st[1]; else if (st[0] === 'shadow') setShadow(st[1]); else Q.parts = st[1];
    gov.level--;
    return true;
  }
  // gap: this frame's interval (ms); busy: the last draw's own time (ms)
  function govern(now, gap, busy) {
    if (PINNED || G.paused || !(gap > 0) || gap > 250) return;
    gov.n++; gov.sum += gap; gov.busy += busy || 0; if (gap > 36) gov.miss++;
    if (!gov.t0) gov.t0 = now;
    if (now - gov.t0 < 2000 || gov.n < 20) return;
    const avg = gov.sum / gov.n, fps = 1000 / avg, miss = gov.miss / gov.n, busyAvg = gov.busy / gov.n;
    gov.n = 0; gov.sum = 0; gov.miss = 0; gov.busy = 0; gov.t0 = now;
    if (fps < 28) {
      gov.good = 0;
      if (gov.trial > 0) { gov.wait = Math.min(150, gov.wait * 3); gov.trial = 0; }   // the last step up did not hold
      if (govStepDown()) gov.log.push([now, gov.level]);
      return;
    }
    if (gov.trial > 0 && --gov.trial === 0) gov.wait = Math.max(3, gov.wait >> 1);   // it held
    const room = fps > 52 || (miss < 0.03 && busyAvg < 0.45 * avg);
    if (!room) { gov.good = 0; return; }
    if (++gov.good >= gov.wait && gov.level > 0) {
      gov.good = 0;
      if (govStepUp()) { gov.trial = 2; gov.log.push([now, gov.level]); }
    }
  }
  // the sun's shadow map at this size, or none (0: every material's shader is rebuilt once, without shadow lookups)
  function setShadow(size) {
    Q.shadow = size;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    if (size) sun.shadow.mapSize.set(size, size);
    sun.castShadow = !!size;
  }
  const fpsWin = [];
  function statsBox(ctx, st) {
    const fps = fpsWin.length > 1 ? (fpsWin.length - 1) / ((fpsWin[fpsWin.length - 1] - fpsWin[0]) / 1000) : 0;
    const lines = [`3D ${fps.toFixed(0)} fps  draw ${stats.ms.toFixed(1)} ms`, `calls ${stats.calls}  tris ${(stats.tris / 1000).toFixed(0)}k`, `units+blds ${stats.units}  parts ${stats.parts}`, `px ${renderer.getPixelRatio().toFixed(2)}  shadow ${Q.shadow || 'off'}  q-${gov.level}${PINNED ? ' pinned' : ''}`];
    ctx.font = '11px monospace'; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(4, 4, 190, lines.length * 13 + 6);
    ctx.fillStyle = '#cfe'; lines.forEach((l, i) => ctx.fillText(l, 8, 17 + i * 13));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // draw: ui.js calls this instead of its own draw(), with what it needs of its closure
  // ---------------------------------------------------------------------------------------------------------------
  // while the 3D view draws, Math.random is the effects' own generator (three.js takes object ids from Math.random too),
  // so drawing never moves the battle's random numbers
  // (the same around everything ui.js calls: picking and spots can build three.js objects too, see iso below)
  function iso(f) {
    return function (...a) {
      const mr = Math.random;
      if (mr === rnd) return f.apply(this, a);
      Math.random = rnd;
      try { return f.apply(this, a); } finally { Math.random = mr; }
    };
  }
  const draw = iso(draw1);
  function draw1(st) {
    const t0 = performance.now();
    if (!init()) return false;
    if (!G) return true;
    if (!world || world.G !== G) buildWorld();
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (lastT || now)) / 1000)) * (G.paused ? 0 : 1);
    govern(now, now - (lastT || now), stats.ms);
    lastT = now;
    fpsWin.push(now); while (fpsWin.length > 60) fpsWin.shift();
    const { cam, W, H, DPR, canvas, shake } = st;
    const cv = renderer.domElement;
    const pr = Math.min(DPR, touch ? 2 : 3) * Q.scale;
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    const sz = renderer.getSize(new T3.Vector2());
    if (sz.x !== W || sz.y !== H) { renderer.setSize(W, H, false); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    if (dugQ.length) groundDug();
    if (world.later.length) { const due = world.later.filter((l) => l[0] <= now); world.later = world.later.filter((l) => l[0] > now); due.forEach((l) => l[1]()); }
    if (G.shroudDirty) { G.shroudDirty = false; G.shroudDirty3 = true; }   // (ui.js's 2D draw, which clears it, does not run)
    shroudUpdate(false);
    oreUpdate(now);
    placeCamera(cam, W, H, true);
    shakeOff = 0;
    if (shake > 0.3) { const ox = (rnd() - 0.5) * shake * 0.8, oy = (rnd() - 0.5) * shake * 0.8; camera.position.x += ox; camera.position.y += oy; camera.updateMatrixWorld(); shakeOff = Math.hypot(ox, oy); }
    if (!drawn.cam) drawn.cam = camera.clone();
    drawn.cam.copy(camera); drawn.cam.updateMatrixWorld(); drawn.cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    Object.assign(drawn, { x: cam.x, y: cam.y, z: cam.z, W, H });
    world.bbAdd.clear(); world.bbAlpha.clear(); world.str.clear();
    syncEntities(dt, now);
    batchUnits();
    syncEffects(dt);
    stepParts(dt);
    stepWrecks(dt);
    syncGhost();
    syncWalls(dt);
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

  const api = {
    on: true, draw, s2w, unitSpot, groundSpot, bldBox,
    ready: () => ready && !!world && world.G === G,
    stats, groundY, unitY, pickY, meshY, toScreen, viewOf,
    decks: () => DECKS, shakeOff: () => shakeOff, drawnView: () => ({ W: drawn.W, H: drawn.H }), quality: () => ({ level: gov.level, scale: Q.scale, shadow: Q.shadow, parts: Q.parts, pinned: PINNED }),
    // (check.js: the governor fed n made-up frames, each [interval ms, draw ms] = frame(i, tier), from a fresh start; returns
    // the tier after each frame and when it changed. The settings are put back as they were after.)
    govTest(frame, n) {
      const fresh = () => { Object.assign(gov, { n: 0, sum: 0, t0: 0, miss: 0, busy: 0, good: 0, level: 0, wait: 3, trial: 0, steps: [], log: [] }); Q.scale = Q0.scale; Q.parts = Q0.parts; if (Q.shadow !== Q0.shadow) setShadow(Q0.shadow); };
      fresh();
      const tiers = [], was = G.paused; G.paused = false;
      let t = 1000;
      for (let i = 0; i < n; i++) { const [gap, busy] = frame(i, gov.level); t += gap; govern(t, gap, busy); tiers.push(gov.level); }
      const out = { tiers, t, log: gov.log.map(([a, l]) => [+((a - 1000) / 1000).toFixed(1), l]), wait: gov.wait, Q: { scale: Q.scale, shadow: Q.shadow, parts: Q.parts } };
      G.paused = was; fresh();
      return out;
    },
    // the triangles each kind of unit and structure on screen submits: [how many, main pass, shadow pass]
    trisByType() {
      if (!world) return null;
      const out = {}, tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
      for (const o of world.objs.values()) {
        if (!o.inView) continue;
        const r = out[o.e.type] || (out[o.e.type] = [0, 0, 0]);
        r[0]++;
        o.root.traverse((m) => { if (!m.isMesh) return; const t = tri(m.geometry); if (m.layers.mask & 1) r[1] += t; if (m.castShadow && Q.shadow) r[2] += t; });
      }
      return Object.fromEntries(Object.entries(out).sort((a, b) => b[1][1] + b[1][2] - a[1][1] - a[1][2]));
    },
    countTris() {
      if (!world) return null;
      const r = renderer, measure = () => { r.info.reset(); r.render(scene, camera); return [r.info.render.calls, r.info.render.triangles]; };
      const parts = { ground: [world.ground.mesh], shroud: [world.ground.shroud], water: [world.water], bridges: [world.bridges], scenery: [world.scen.grp],
        units: [world.units], particles: [world.bbAdd.mesh, world.bbAlpha.mesh, world.str.mesh], marks: [world.blobs, world.rings] };
      const all = measure(), out = { all };
      for (const [k, list] of Object.entries(parts)) {
        const was = list.map((o) => o.visible); list.forEach((o) => { o.visible = false; });
        const m = measure(); list.forEach((o, i) => { o.visible = was[i]; });
        out[k] = [all[0] - m[0], all[1] - m[1]];
      }
      return out;
    },
    get camera() { return camera; }, get scene() { return scene; }, get world() { return world; },
    memory: () => renderer ? { ...renderer.info.memory, programs: renderer.info.programs ? renderer.info.programs.length : 0, baked: bakeCache.size } : null,
  };
  // every function ui.js or a tool calls runs with the effects' generator as Math.random, so nothing the 3D view does
  // (three.js object ids included) moves the battle's random numbers
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(api))) if (typeof d.value === 'function' && k !== 'draw') api[k] = iso(d.value);
  return api;
})();
